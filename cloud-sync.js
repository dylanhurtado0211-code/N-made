/* ============================================================================
 * NÓMADE v3.0.0 — Motor Automático Multidispositivo (Web · Android APK · iPhone)
 * Cola explícita por registro (cero pérdida) + Pull paralelo + 401 auto-refresh
 * Aislamiento por user_id + Monetización lista (inactiva) + Ley 1581 / AES-256
 * ============================================================================ */
(function () {
  const SESSION_KEY = "nomade_auth_session_v2";
  const SNAP_PREFIX = "nomade_sync_snap_v2_";
  const CURSOR_PREFIX = "nomade_sync_cursor_v2_";
  const PENDING_PREFIX = "nomade_sync_pending_v2_";
  const DIRTY_PREFIX = "nomade_dirty_v3_";
  const SUB_PREFIX = "nomade_sub_v2_";
  const IOS_DISMISS_KEY = "nomade_ios_install_dismissed_v1";

  let pushTimer = null;
  let livePollTimer = null;
  let isSyncing = false;
  let queuedSync = null;
  let lastResumeSyncAt = 0;
  let refreshInFlight = null;
  let lastErrorToastAt = 0;
  let syncState = {
    status: "local", // local | connected | syncing | synced | offline | error
    message: "Modo local",
    lastSyncAt: null,
    lastPulled: 0,
    lastPushed: 0
  };

  function getCfg() {
    const c = window.NOMADE_CONFIG || {};
    const sb = c.supabase || {};
    const url = String(sb.url || "").trim().replace(/\/+$/, "");
    const anonKey = String(sb.anonKey || "").trim();
    const billing = c.billing || { enabled: false, enforceLimits: false, provider: "none", plans: {} };
    return {
      appVersion: c.appVersion || "3.0.0",
      privacyVersion: c.privacyVersion || "2026-12-05",
      termsVersion: c.termsVersion || "2026-12-05",
      androidOAuthRedirect: c.androidOAuthRedirect || "com.misgastos.finanzas://auth-callback",
      url,
      anonKey,
      billing
    };
  }

  function isCloudConfigured() {
    const cfg = getCfg();
    if (!cfg.url || !cfg.anonKey) return false;
    try {
      const u = new URL(cfg.url);
      return u.protocol === "https:" && (u.hostname.endsWith(".supabase.co") || u.hostname.endsWith(".supabase.in"));
    } catch (_) {
      return false;
    }
  }

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function detectDeviceLabel() {
    if (window.MisGastosNative) return "Android APK";
    const ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod/i.test(ua)) return window.navigator.standalone ? "iPhone PWA" : "Safari iOS";
    if (/Android/i.test(ua)) return "Web Móvil Android";
    return "Web Escritorio";
  }

  function notifySyncToast(msg, isError) {
    if (typeof window.__nomadeShowSyncToast !== "function" || !msg) return;
    if (isError) {
      const now = Date.now();
      if (now - lastErrorToastAt < 12000) return;
      lastErrorToastAt = now;
    }
    window.__nomadeShowSyncToast(msg);
  }

  // ===== Sesión Multiusuario =====
  function getSession() {
    try {
      const s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
      return s && s.access_token && s.user && s.user.id ? s : null;
    } catch (_) {
      return null;
    }
  }

  function getActiveUserId() {
    const s = getSession();
    return s && s.user ? s.user.id : null;
  }

  function saveSession(raw) {
    if (!raw || !raw.access_token || !raw.user?.id) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    const expiresIn = Number(raw.expires_in || 3600);
    const wrapped = {
      access_token: raw.access_token,
      refresh_token: raw.refresh_token || "",
      expires_at: raw.expires_at || Math.floor(Date.now() / 1000) + expiresIn,
      user: {
        id: String(raw.user.id),
        email: String(raw.user.email || ""),
        fullName: String(raw.user.user_metadata?.full_name || raw.user.user_metadata?.name || "")
      }
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(wrapped));
    return wrapped;
  }

  function updateStatus(status, message, lastSyncAt) {
    syncState.status = status;
    if (message) syncState.message = message;
    if (lastSyncAt) syncState.lastSyncAt = lastSyncAt;
    const btn = document.getElementById("btn-cloud-sync");
    if (btn) {
      btn.setAttribute("data-cloud-status", syncState.status);
      btn.title = `Mi Cuenta y Nube · ${syncState.message}`;
      const dot = btn.querySelector(".cloud-dot");
      if (dot) dot.className = `cloud-dot ${syncState.status}`;
    }
  }

  async function sbFetch(path, options) {
    const cfg = getCfg();
    if (!isCloudConfigured()) {
      throw new Error("El servicio en la nube aún no está conectado (pendiente Paso B).");
    }
    const headers = {
      apikey: cfg.anonKey,
      "Content-Type": "application/json",
      ...(options && options.headers ? options.headers : {})
    };
    const res = await fetch(`${cfg.url}${path}`, { ...options, headers });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (_) {
      data = { raw: text };
    }
    if (!res.ok) {
      const msg = data?.msg || data?.error_description || data?.message || data?.error || `Error HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      err.code = data?.code || "";
      throw err;
    }
    return data;
  }

  async function forceRefreshSession() {
    if (refreshInFlight) return refreshInFlight;
    const sess = getSession();
    if (!sess || !sess.refresh_token) return null;
    refreshInFlight = (async () => {
      try {
        const refreshed = await sbFetch("/auth/v1/token?grant_type=refresh_token", {
          method: "POST",
          body: JSON.stringify({ refresh_token: sess.refresh_token })
        });
        if (refreshed && refreshed.access_token) {
          return saveSession(refreshed);
        }
        return null;
      } catch (_) {
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
    return refreshInFlight;
  }

  async function ensureFreshSession() {
    const sess = getSession();
    if (!sess) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (sess.expires_at && sess.expires_at - nowSec > 90) return sess;
    const refreshed = await forceRefreshSession();
    return refreshed || sess;
  }

  // Petición autenticada con reintento automático único si el JWT expiró (HTTP 401)
  async function authFetch(path, options) {
    let sess = await ensureFreshSession();
    if (!sess) {
      const err = new Error("Inicia sesión para sincronizar tus datos.");
      err.status = 401;
      throw err;
    }
    const runWith = (token) => sbFetch(path, {
      ...options,
      headers: {
        ...(options && options.headers ? options.headers : {}),
        Authorization: `Bearer ${token}`
      }
    });

    try {
      return await runWith(sess.access_token);
    } catch (err) {
      if (err && (err.status === 401 || String(err.message || "").toLowerCase().includes("jwt"))) {
        const refreshed = await forceRefreshSession();
        if (refreshed && refreshed.access_token) {
          return await runWith(refreshed.access_token);
        }
        const expErr = new Error("Tu sesión expiró. Toca Mi Cuenta → Cerrar sesión y vuelve a entrar con Google para sincronizar (tus datos locales están a salvo).");
        expErr.status = 401;
        expErr.sessionExpired = true;
        throw expErr;
      }
      throw err;
    }
  }

  // ===== Autenticación Comercial (Correo/Contraseña + Google OAuth + Recuperación) =====
  async function signUp(email, password, fullName, acceptedPrivacy) {
    if (!acceptedPrivacy) throw new Error("Debes aceptar la Política de Privacidad y los Términos de Uso.");
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) throw new Error("Ingresa un correo electrónico válido.");
    if (!password || password.length < 8) throw new Error("La contraseña debe tener mínimo 8 caracteres.");

    const cfg = getCfg();
    const data = await sbFetch("/auth/v1/signup", {
      method: "POST",
      body: JSON.stringify({
        email: cleanEmail,
        password,
        data: {
          full_name: String(fullName || "").trim(),
          privacy_accepted_at: new Date().toISOString(),
          privacy_version: cfg.privacyVersion,
          terms_version: cfg.termsVersion
        }
      })
    });

    if (data && data.access_token && data.user) {
      saveSession(data);
      updateStatus("connected", `Conectado · ${cleanEmail}`);
      return { ok: true, needsConfirmation: false, email: cleanEmail };
    }
    return {
      ok: true,
      needsConfirmation: true,
      email: cleanEmail,
      message: "Cuenta creada. Revisa tu correo para confirmar tu dirección y luego inicia sesión."
    };
  }

  async function signIn(email, password) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail || !password) throw new Error("Ingresa tu correo y contraseña.");
    const data = await sbFetch("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({ email: cleanEmail, password })
    });
    if (!data || !data.access_token || !data.user) {
      throw new Error("Credenciales inválidas.");
    }
    const sess = saveSession(data);
    updateStatus("connected", `Conectado · ${sess.user.email}`);
    return { ok: true, session: sess };
  }

  async function requestPasswordReset(email) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) throw new Error("Ingresa tu correo electrónico para recuperar la contraseña.");
    const redirectTo = window.MisGastosNative
      ? getCfg().androidOAuthRedirect
      : `${window.location.origin}${window.location.pathname}`;
    await sbFetch(`/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
      method: "POST",
      body: JSON.stringify({ email: cleanEmail })
    });
    return { ok: true, message: "Te enviamos un enlace de recuperación a tu correo electrónico." };
  }

  async function signInWithGoogle() {
    if (!isCloudConfigured()) {
      throw new Error("El inicio con Google (Gmail) se activa al conectar Supabase.");
    }
    try {
      const settings = await sbFetch("/auth/v1/settings", { method: "GET" });
      if (settings && settings.external && settings.external.google === false) {
        throw new Error("El inicio con Google (Gmail) aún no está activado en Supabase. Ingresa con correo y contraseña o activa el proveedor Google en Authentication → Providers.");
      }
    } catch (err) {
      if (err && err.message && err.message.includes("aún no está activado")) throw err;
    }
    const cfg = getCfg();
    const isAndroid = Boolean(window.MisGastosNative && typeof window.MisGastosNative.launchOAuthUrl === "function");
    const redirectTo = isAndroid
      ? cfg.androidOAuthRedirect
      : `${window.location.origin}${window.location.pathname}`;
    const oauthUrl = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;
    if (isAndroid) {
      window.MisGastosNative.launchOAuthUrl(oauthUrl);
    } else {
      window.location.assign(oauthUrl);
    }
  }

  async function handleOAuthCallback(urlOrHash) {
    const raw = String(urlOrHash || window.location.hash || "");
    const hashIdx = raw.indexOf("#");
    const fragment = hashIdx >= 0 ? raw.slice(hashIdx + 1) : raw;
    if (!fragment.includes("access_token=")) return null;

    const params = new URLSearchParams(fragment);
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token") || "";
    const expiresIn = Number(params.get("expires_in") || 3600);
    if (!accessToken) return null;

    const user = await sbFetch("/auth/v1/user", {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!user || !user.id) throw new Error("No se pudo verificar la cuenta de Google.");

    const sess = saveSession({
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: expiresIn,
      user
    });
    try {
      if (window.history && window.history.replaceState && window.location.hash) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      }
    } catch (_) {}
    updateStatus("connected", `Conectado · ${sess.user.email}`);
    return sess;
  }

  function wipeAllLocalUserCaches() {
    try {
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if (
          k === "misgastos_pro_db_v3" ||
          k.startsWith("nomade_u_") ||
          k.startsWith(SNAP_PREFIX) ||
          k.startsWith(CURSOR_PREFIX) ||
          k.startsWith(PENDING_PREFIX) ||
          k.startsWith(DIRTY_PREFIX) ||
          k.startsWith(SUB_PREFIX)
        ) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch (_) {}
    try {
      if (window.MisGastosNative && typeof window.MisGastosNative.clearLocalSessionData === "function") {
        window.MisGastosNative.clearLocalSessionData();
      }
    } catch (_) {}
  }

  async function signOut() {
    const sess = getSession();
    if (sess && isCloudConfigured() && navigator.onLine) {
      sbFetch("/auth/v1/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${sess.access_token}` }
      }).catch(() => {});
    }
    if (pushTimer) clearTimeout(pushTimer);
    saveSession(null);
    wipeAllLocalUserCaches();
    updateStatus("local", "Sesión cerrada y caché local limpia");
  }

  async function deleteAccountPermanently() {
    await authFetch("/rest/v1/rpc/delete_my_account", {
      method: "POST",
      body: JSON.stringify({})
    });
    if (pushTimer) clearTimeout(pushTimer);
    saveSession(null);
    wipeAllLocalUserCaches();
    updateStatus("local", "Cuenta y datos eliminados permanentemente");
    return true;
  }

  // ===== Planes y Monetización (configuración lista; pasarela desactivada) =====
  function getSubscription() {
    const uid = getActiveUserId() || "local";
    try {
      const cached = JSON.parse(localStorage.getItem(SUB_PREFIX + uid) || "null");
      if (cached && cached.plan) return cached;
    } catch (_) {}
    return { plan: "free", status: "active", billing_provider: "none", current_period_end: null };
  }

  function saveSubscriptionCache(sub) {
    const uid = getActiveUserId() || "local";
    if (!sub) return;
    try {
      localStorage.setItem(SUB_PREFIX + uid, JSON.stringify(sub));
    } catch (_) {}
  }

  function getPlanLimits() {
    const cfg = getCfg();
    const sub = getSubscription();
    const planKey = sub.status === "active" || sub.status === "trialing" ? sub.plan : "free";
    return (cfg.billing.plans && cfg.billing.plans[planKey]) || {
      label: "Plan Gratis",
      badge: "Gratis",
      maxCreditCards: 999,
      maxBudgetsPerMonth: 999
    };
  }

  function canUseFeature(featureKey, currentCount) {
    const cfg = getCfg();
    if (!cfg.billing.enabled || !cfg.billing.enforceLimits) return { allowed: true };
    const lim = getPlanLimits();
    if (featureKey === "add_card" && Number(currentCount || 0) >= Number(lim.maxCreditCards || 2)) {
      return { allowed: false, reason: `El ${lim.label} permite hasta ${lim.maxCreditCards} tarjetas.` };
    }
    if (featureKey === "add_budget" && Number(currentCount || 0) >= Number(lim.maxBudgetsPerMonth || 6)) {
      return { allowed: false, reason: `El ${lim.label} permite hasta ${lim.maxBudgetsPerMonth} presupuestos al mes.` };
    }
    return { allowed: true };
  }

  // ===== Mapeo Bidireccional de 12 Tablas (Sincronización Registro por Registro) =====
  const TABLE_DEFS = [
    {
      table: "categories",
      dbKey: "categories",
      toRow: (r, uid, nowIso) => ({
        user_id: uid,
        id: Number(r.id),
        name: String(r.name || "Categoría"),
        color: String(r.color || "#a1a1aa"),
        icon: String(r.icon || "tag"),
        parent_id: r.parentId != null ? Number(r.parentId) : null,
        updated_at: nowIso,
        deleted_at: null
      }),
      fromRow: (row) => ({
        id: Number(row.id),
        name: String(row.name || "Categoría"),
        color: String(row.color || "#a1a1aa"),
        icon: String(row.icon || "tag"),
        parentId: row.parent_id != null ? Number(row.parent_id) : null
      })
    },
    {
      table: "credit_cards",
      dbKey: "creditCards",
      toRow: (r, uid, nowIso) => ({
        user_id: uid,
        id: Number(r.id),
        name: String(r.name || "Tarjeta"),
        bank: String(r.bank || "Otro"),
        cutoff_day: Number(r.cutoffDay || 15),
        payment_day: Number(r.paymentDay || 2),
        color: String(r.color || "#6366f1"),
        updated_at: nowIso,
        deleted_at: null
      }),
      fromRow: (row) => ({
        id: Number(row.id),
        name: String(row.name || "Tarjeta"),
        bank: String(row.bank || "Otro"),
        cutoffDay: Number(row.cutoff_day || 15),
        paymentDay: Number(row.payment_day || 2),
        color: String(row.color || "#6366f1")
      })
    },
    {
      table: "expenses",
      dbKey: "expenses",
      toRow: (r, uid, nowIso) => ({
        user_id: uid,
        id: Number(r.id),
        amount: Number(r.amount || 0),
        personal_amount: r.personalAmount != null ? Number(r.personalAmount) : null,
        description: String(r.description || "Gasto"),
        category_id: Number(r.categoryId || 1),
        expense_date: String(r.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
        payment_method: String(r.paymentMethod || "cash"),
        credit_card_id: r.creditCardId != null ? Number(r.creditCardId) : null,
        bank: r.bank || null,
        source_tag: r.sourceTag || null,
        updated_at: nowIso,
        deleted_at: null
      }),
      fromRow: (row) => ({
        id: Number(row.id),
        amount: Number(row.amount || 0),
        personalAmount: row.personal_amount != null ? Number(row.personal_amount) : null,
        description: String(row.description || "Gasto"),
        categoryId: Number(row.category_id || 1),
        date: String(row.expense_date || "").slice(0, 10),
        paymentMethod: String(row.payment_method || "cash"),
        creditCardId: row.credit_card_id != null ? Number(row.credit_card_id) : null,
        bank: row.bank || null,
        sourceTag: row.source_tag || null
      })
    },
    {
      table: "budgets",
      dbKey: "budgets",
      toRow: (r, uid, nowIso) => ({
        user_id: uid,
        id: Number(r.id),
        month: String(r.month || "").slice(0, 7),
        category_id: Number(r.categoryId || 1),
        amount: Number(r.amount || 0),
        updated_at: nowIso,
        deleted_at: null
      }),
      fromRow: (row) => ({
        id: Number(row.id),
        month: String(row.month || "").slice(0, 7),
        categoryId: Number(row.category_id || 1),
        amount: Number(row.amount || 0)
      })
    },
    {
      table: "debts",
      dbKey: "debts",
      toRow: (r, uid, nowIso) => ({
        user_id: uid,
        id: Number(r.id),
        name: String(r.name || "Préstamo"),
        principal: Number(r.principal || 0),
        monthly_rate: Number(r.monthlyRate || 0),
        term_months: Number(r.termMonths || 12),
        start_date: String(r.startDate || "").slice(0, 10),
        description: String(r.description || ""),
        updated_at: nowIso,
        deleted_at: null
      }),
      fromRow: (row) => ({
        id: Number(row.id),
        name: String(row.name || "Préstamo"),
        principal: Number(row.principal || 0),
        monthlyRate: Number(row.monthly_rate || 0),
        termMonths: Number(row.term_months || 12),
        startDate: String(row.start_date || "").slice(0, 10),
        description: String(row.description || "")
      })
    },
    {
      table: "debt_payments",
      dbKey: "debtPayments",
      toRow: (r, uid, nowIso) => ({
        user_id: uid,
        id: Number(r.id),
        debt_id: Number(r.debtId || 1),
        amount: Number(r.amount || 0),
        payment_date: String(r.paymentDate || "").slice(0, 10),
        notes: String(r.notes || ""),
        updated_at: nowIso,
        deleted_at: null
      }),
      fromRow: (row) => ({
        id: Number(row.id),
        debtId: Number(row.debt_id || 1),
        amount: Number(row.amount || 0),
        paymentDate: String(row.payment_date || "").slice(0, 10),
        notes: String(row.notes || "")
      })
    },
    {
      table: "savings_accounts",
      dbKey: "savingsAccounts",
      toRow: (r, uid, nowIso) => ({
        user_id: uid,
        id: Number(r.id),
        name: String(r.name || "Cuenta"),
        institution: String(r.institution || ""),
        annual_rate: Number(r.annualRate || 0),
        balance: Number(r.balance || 0),
        color: String(r.color || "#a1a1aa"),
        notes: String(r.notes || ""),
        updated_at: nowIso,
        deleted_at: null
      }),
      fromRow: (row) => ({
        id: Number(row.id),
        name: String(row.name || "Cuenta"),
        institution: String(row.institution || ""),
        annualRate: Number(row.annual_rate || 0),
        balance: Number(row.balance || 0),
        color: String(row.color || "#a1a1aa"),
        notes: String(row.notes || "")
      })
    },
    {
      table: "savings_goals",
      dbKey: "savingsGoals",
      toRow: (r, uid, nowIso) => ({
        user_id: uid,
        id: Number(r.id),
        name: String(r.name || "Meta"),
        account_id: r.accountId != null ? Number(r.accountId) : null,
        target_amount: Number(r.targetAmount || 0),
        current_amount: Number(r.currentAmount || 0),
        deadline: r.deadline || null,
        color: String(r.color || "#a1a1aa"),
        notes: String(r.notes || ""),
        updated_at: nowIso,
        deleted_at: null
      }),
      fromRow: (row) => ({
        id: Number(row.id),
        name: String(row.name || "Meta"),
        accountId: row.account_id != null ? Number(row.account_id) : null,
        targetAmount: Number(row.target_amount || 0),
        currentAmount: Number(row.current_amount || 0),
        deadline: row.deadline || null,
        color: String(row.color || "#a1a1aa"),
        notes: String(row.notes || "")
      })
    },
    {
      table: "savings_transactions",
      dbKey: "savingsTransactions",
      toRow: (r, uid, nowIso) => ({
        user_id: uid,
        id: Number(r.id),
        account_id: Number(r.accountId || 1),
        goal_id: r.goalId != null ? Number(r.goalId) : null,
        tx_type: String(r.type || "deposit"),
        amount: Number(r.amount || 0),
        tx_date: String(r.date || "").slice(0, 10),
        notes: String(r.notes || ""),
        updated_at: nowIso,
        deleted_at: null
      }),
      fromRow: (row) => ({
        id: Number(row.id),
        accountId: Number(row.account_id || 1),
        goalId: row.goal_id != null ? Number(row.goal_id) : null,
        type: String(row.tx_type || "deposit"),
        amount: Number(row.amount || 0),
        date: String(row.tx_date || "").slice(0, 10),
        notes: String(row.notes || "")
      })
    },
    {
      table: "income_sources",
      dbKey: "incomeSources",
      toRow: (r, uid, nowIso) => ({
        user_id: uid,
        id: Number(r.id),
        name: String(r.name || "Ingreso"),
        category: String(r.category || "salary"),
        expected_amount: Number(r.expectedAmount || 0),
        frequency: String(r.frequency || "monthly"),
        day_of_month: r.dayOfMonth != null ? Number(r.dayOfMonth) : null,
        color: String(r.color || "#a1a1aa"),
        is_active: r.isActive !== false,
        notes: String(r.notes || ""),
        updated_at: nowIso,
        deleted_at: null
      }),
      fromRow: (row) => ({
        id: Number(row.id),
        name: String(row.name || "Ingreso"),
        category: String(row.category || "salary"),
        expectedAmount: Number(row.expected_amount || 0),
        frequency: String(row.frequency || "monthly"),
        dayOfMonth: row.day_of_month != null ? Number(row.day_of_month) : null,
        color: String(row.color || "#a1a1aa"),
        isActive: row.is_active !== false,
        notes: String(row.notes || "")
      })
    },
    {
      table: "income_entries",
      dbKey: "incomeEntries",
      toRow: (r, uid, nowIso) => ({
        user_id: uid,
        id: Number(r.id),
        source_id: Number(r.sourceId || 1),
        amount: Number(r.amount || 0),
        entry_date: String(r.date || "").slice(0, 10),
        notes: String(r.notes || ""),
        updated_at: nowIso,
        deleted_at: null
      }),
      fromRow: (row) => ({
        id: Number(row.id),
        sourceId: Number(row.source_id || 1),
        amount: Number(row.amount || 0),
        date: String(row.entry_date || "").slice(0, 10),
        notes: String(row.notes || "")
      })
    },
    {
      table: "auto_capture_log",
      dbKey: "autoCaptureLog",
      toRow: (r, uid, nowIso) => ({
        user_id: uid,
        id: Number(r.id),
        timestamp_ms: Number(r.timestampMs || Date.now()),
        timestamp_iso: String(r.timestampIso || nowIso),
        source_package: String(r.sourcePackage || ""),
        source_label: String(r.sourceLabel || ""),
        amount: Number(r.amount || 0),
        merchant: String(r.merchant || ""),
        card_last4: r.cardLast4 || null,
        matched_card_name: r.matchedCardName || null,
        category_name: String(r.categoryName || ""),
        payment_method: String(r.paymentMethod || "cash"),
        status: String(r.status || "recorded"),
        expense_id: r.expenseId != null ? Number(r.expenseId) : null,
        updated_at: nowIso,
        deleted_at: null
      }),
      fromRow: (row) => ({
        id: Number(row.id),
        timestampMs: Number(row.timestamp_ms || 0),
        timestampIso: String(row.timestamp_iso || ""),
        sourcePackage: String(row.source_package || ""),
        sourceLabel: String(row.source_label || ""),
        amount: Number(row.amount || 0),
        merchant: String(row.merchant || ""),
        cardLast4: row.card_last4 || null,
        matchedCardName: row.matched_card_name || null,
        categoryName: String(row.category_name || ""),
        paymentMethod: String(row.payment_method || "cash"),
        status: String(row.status || "recorded"),
        expenseId: row.expense_id != null ? Number(row.expense_id) : null
      })
    }
  ];

  // ===== Cola Explícita de Cambios Locales por Registro (Cero Pérdida / Sin Falsos Borrados) =====
  function emptyDirtyQueue() {
    return { upserts: {}, deletes: {}, profileDirtyAt: "" };
  }

  function loadDirtyQueue(uid) {
    if (!uid) return emptyDirtyQueue();
    try {
      const parsed = JSON.parse(localStorage.getItem(DIRTY_PREFIX + uid) || "null");
      if (parsed && typeof parsed === "object") {
        const legacyProfile = parsed.profileDirty === true ? "legacy" : "";
        return {
          upserts: parsed.upserts && typeof parsed.upserts === "object" ? parsed.upserts : {},
          deletes: parsed.deletes && typeof parsed.deletes === "object" ? parsed.deletes : {},
          profileDirtyAt: String(parsed.profileDirtyAt || legacyProfile || "")
        };
      }
    } catch (_) {}
    return emptyDirtyQueue();
  }

  function saveDirtyQueue(uid, q) {
    if (!uid) return;
    try {
      localStorage.setItem(DIRTY_PREFIX + uid, JSON.stringify(q));
      const count = countDirtyItems(q);
      if (count > 0 || q.profileDirtyAt) {
        localStorage.setItem(PENDING_PREFIX + uid, String(count || 1));
      } else {
        localStorage.removeItem(PENDING_PREFIX + uid);
      }
    } catch (_) {}
  }

  function countDirtyItems(q) {
    if (!q) return 0;
    let total = 0;
    Object.values(q.upserts || {}).forEach((m) => { total += Object.keys(m || {}).length; });
    Object.values(q.deletes || {}).forEach((m) => { total += Object.keys(m || {}).length; });
    return total;
  }

  function getPendingCount() {
    const uid = getActiveUserId();
    if (!uid) return 0;
    const q = loadDirtyQueue(uid);
    return countDirtyItems(q) + (q.profileDirtyAt ? 1 : 0);
  }

  function clearSentDirtyTable(uid, table, sentUpMap, sentDelMap) {
    const latest = loadDirtyQueue(uid);
    const up = latest.upserts[table];
    if (up && sentUpMap) {
      Object.entries(sentUpMap).forEach(([idStr, ts]) => {
        if (up[idStr] === ts) delete up[idStr];
      });
      if (Object.keys(up).length === 0) delete latest.upserts[table];
    }
    const del = latest.deletes[table];
    if (del && sentDelMap) {
      Object.entries(sentDelMap).forEach(([idStr, delTs]) => {
        if (del[idStr] && del[idStr].deletedAt === delTs) delete del[idStr];
      });
      if (Object.keys(del).length === 0) delete latest.deletes[table];
    }
    saveDirtyQueue(uid, latest);
  }

  function clearSentProfileDirty(uid, sentAt) {
    const latest = loadDirtyQueue(uid);
    if (latest.profileDirtyAt === sentAt) {
      latest.profileDirtyAt = "";
      saveDirtyQueue(uid, latest);
    }
  }

  function recordLocalMutations(prevDb, nextDb, markAllDirty) {
    const uid = getActiveUserId();
    if (!uid || !nextDb || typeof nextDb !== "object") return;
    const q = loadDirtyQueue(uid);
    const nowIso = new Date().toISOString();

    for (const def of TABLE_DEFS) {
      const prevList = Array.isArray(prevDb && prevDb[def.dbKey]) ? prevDb[def.dbKey] : [];
      const nextList = Array.isArray(nextDb[def.dbKey]) ? nextDb[def.dbKey] : [];
      const prevMap = new Map();
      const nextMap = new Map();

      prevList.forEach((it) => { if (it && it.id != null) prevMap.set(String(it.id), it); });
      nextList.forEach((it) => { if (it && it.id != null) nextMap.set(String(it.id), it); });

      if (!q.upserts[def.table]) q.upserts[def.table] = {};
      if (!q.deletes[def.table]) q.deletes[def.table] = {};

      nextMap.forEach((item, idStr) => {
        const prevItem = prevMap.get(idStr);
        const prevNorm = prevItem ? def.fromRow(def.toRow(prevItem, uid, "")) : null;
        const nextNorm = def.fromRow(def.toRow(item, uid, ""));
        if (markAllDirty || !prevNorm || JSON.stringify(prevNorm) !== JSON.stringify(nextNorm)) {
          q.upserts[def.table][idStr] = nowIso;
          delete q.deletes[def.table][idStr];
        }
      });

      prevMap.forEach((prevItem, idStr) => {
        if (!nextMap.has(idStr)) {
          q.deletes[def.table][idStr] = { deletedAt: nowIso, item: prevItem };
          delete q.upserts[def.table][idStr];
        }
      });

      if (Object.keys(q.upserts[def.table]).length === 0) delete q.upserts[def.table];
      if (Object.keys(q.deletes[def.table]).length === 0) delete q.deletes[def.table];
    }

    const buildProfileSig = (obj) => JSON.stringify({
      currency: obj?.settings?.currency,
      theme: obj?.settings?.theme,
      autoCapturePrefs: packExtendedMeta(obj),
      readNotificationIds: obj?.readNotificationIds
    });
    if (markAllDirty || buildProfileSig(prevDb) !== buildProfileSig(nextDb)) {
      q.profileDirtyAt = nowIso;
    }

    saveDirtyQueue(uid, q);
  }

  function packExtendedMeta(dbObj) {
    const rawPrefs = (dbObj && dbObj.settings && dbObj.settings.autoCapturePrefs) || {};
    const basePrefs = {
      enabled: rawPrefs.enabled !== false,
      googleWallet: rawPrefs.googleWallet !== false,
      banks: rawPrefs.banks !== false,
      dedup120s: rawPrefs.dedup120s !== false,
      detectOtherBanks: Boolean(rawPrefs.detectOtherBanks)
    };
    const cardExtras = {};
    (Array.isArray(dbObj?.creditCards) ? dbObj.creditCards : []).forEach((c) => {
      const lim = Number(c.creditLimit || 0);
      const fee = Number(c.handlingFee || 0);
      if (c && c.id != null && (lim > 0 || fee > 0)) {
        cardExtras[String(c.id)] = { creditLimit: lim, handlingFee: fee };
      }
    });
    const expenseInstallments = {};
    (Array.isArray(dbObj?.expenses) ? dbObj.expenses : []).forEach((e) => {
      const inst = Math.max(1, parseInt(e?.installments || 1, 10) || 1);
      if (e && e.id != null && inst > 1) {
        expenseInstallments[String(e.id)] = inst;
      }
    });
    const recurringItems = Array.isArray(dbObj?.recurringItems) ? dbObj.recurringItems : [];
    const uiPrefs = {
      enableCardAlerts: dbObj?.settings?.enableCardAlerts !== false,
      enableFinancialTips: dbObj?.settings?.enableFinancialTips !== false
    };
    const lifeOS = (typeof window !== "undefined" && window.MisGastosData && typeof window.MisGastosData.normalizeLifeOS === "function")
      ? window.MisGastosData.normalizeLifeOS(dbObj?.lifeOS)
      : (dbObj?.lifeOS || null);
    return {
      ...basePrefs,
      __nomadeMeta: {
        v: 2,
        recurringItems,
        cardExtras,
        expenseInstallments,
        uiPrefs,
        lifeOS
      }
    };
  }

  async function pushDirtyMutations(dbObj, opts) {
    const sess = await ensureFreshSession();
    if (!sess) return { pushedCount: 0, deletedCount: 0 };
    const uid = sess.user.id;
    const q = loadDirtyQueue(uid);
    const keepalive = Boolean(opts && opts.keepalive);
    const seedIfEmpty = Boolean(opts && opts.seedInitialCategories);
    const nowIso = new Date().toISOString();
    let pushedCount = 0;
    let deletedCount = 0;

    const tasks = [];

    for (const def of TABLE_DEFS) {
      const dirtyUp = { ...(q.upserts[def.table] || {}) };
      const dirtyDel = { ...(q.deletes[def.table] || {}) };
      const upIds = Object.keys(dirtyUp);
      const delIds = Object.keys(dirtyDel);
      if (upIds.length === 0 && delIds.length === 0 && !(seedIfEmpty && def.table === "categories")) {
        continue;
      }

      const curMap = new Map();
      (Array.isArray(dbObj[def.dbKey]) ? dbObj[def.dbKey] : []).forEach((it) => {
        if (it && it.id != null) curMap.set(String(it.id), it);
      });

      const batch = [];
      const seen = new Set();
      const sentUpMap = {};
      const sentDelMap = {};

      if (seedIfEmpty && def.table === "categories" && upIds.length === 0) {
        curMap.forEach((item, idStr) => {
          seen.add(idStr);
          batch.push(def.toRow(item, uid, nowIso));
        });
      } else {
        upIds.forEach((idStr) => {
          sentUpMap[idStr] = dirtyUp[idStr];
          const item = curMap.get(idStr);
          if (item && !seen.has(idStr)) {
            seen.add(idStr);
            batch.push(def.toRow(item, uid, nowIso));
          }
        });
      }

      let tableDelCount = 0;
      delIds.forEach((idStr) => {
        const entry = dirtyDel[idStr];
        if (!entry) return;
        sentDelMap[idStr] = entry.deletedAt;
        if (seen.has(idStr)) return;
        if (entry.item) {
          seen.add(idStr);
          const row = def.toRow(entry.item, uid, nowIso);
          row.deleted_at = entry.deletedAt || nowIso;
          batch.push(row);
          tableDelCount++;
        }
      });

      if (batch.length === 0) {
        clearSentDirtyTable(uid, def.table, sentUpMap, sentDelMap);
        continue;
      }

      tasks.push(
        authFetch(`/rest/v1/${def.table}?on_conflict=user_id,id`, {
          method: "POST",
          keepalive,
          headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify(batch)
        }).then(() => {
          pushedCount += batch.length - tableDelCount;
          deletedCount += tableDelCount;
          clearSentDirtyTable(uid, def.table, sentUpMap, sentDelMap);
        })
      );
    }

    if (q.profileDirtyAt || seedIfEmpty) {
      const sentProfileAt = q.profileDirtyAt;
      tasks.push(
        authFetch(`/rest/v1/profiles?on_conflict=user_id`, {
          method: "POST",
          keepalive,
          headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({
            user_id: uid,
            email: sess.user.email,
            full_name: sess.user.fullName || "",
            currency: dbObj.settings?.currency || "COP",
            theme: dbObj.settings?.theme || "dark",
            auto_capture_prefs: packExtendedMeta(dbObj),
            read_notification_ids: dbObj.readNotificationIds || [],
            next_id: Number(dbObj.nextId || 500),
            updated_at: nowIso
          })
        }).then(() => {
          if (sentProfileAt) clearSentProfileDirty(uid, sentProfileAt);
        })
      );
    }

    if (tasks.length > 0) {
      const settled = await Promise.allSettled(tasks);
      const firstRejected = settled.find((r) => r.status === "rejected");
      if (firstRejected) throw firstRejected.reason;
    }

    return { pushedCount, deletedCount, syncedAt: nowIso };
  }

  // Descarga paralela completa de las 12 tablas + perfil + suscripción (inmune a desfase de relojes y sin race conditions)
  async function pullFromCloud(fallbackDbObj) {
    const sess = await ensureFreshSession();
    if (!sess) return { changed: false, pulledChanges: 0, totalRemoteRows: 0, orphanedCount: 0 };
    const uid = sess.user.id;

    // 1. Descargar primero toda la nube en paralelo (antes de clonar el estado local vivo)
    const [subRes, profRes, ...tableResults] = await Promise.all([
      authFetch(`/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(uid)}&select=plan,status,billing_provider,current_period_end`, { method: "GET" }).catch(() => null),
      authFetch(`/rest/v1/profiles?user_id=eq.${encodeURIComponent(uid)}&select=*`, { method: "GET" }).catch(() => null),
      ...TABLE_DEFS.map((def) =>
        authFetch(`/rest/v1/${def.table}?user_id=eq.${encodeURIComponent(uid)}&order=id.asc`, { method: "GET" })
      )
    ]);

    if (Array.isArray(subRes) && subRes[0]) {
      saveSubscriptionCache(subRes[0]);
    }

    // 2. Mezcla 100% síncrona sobre la base viva actual + cola dirty vigente (cero pérdida si el usuario editó en paralelo)
    const liveDb = (typeof window.__getNomadeDatabase === "function" ? window.__getNomadeDatabase() : null) || fallbackDbObj;
    const nextDb = JSON.parse(JSON.stringify(liveDb));
    const dirty = loadDirtyQueue(uid);

    let changed = false;
    let pulledChanges = 0;
    let totalRemoteRows = 0;
    let orphanedCount = 0;
    let maxUpdatedAt = "";
    const orphanNow = new Date().toISOString();

    const hasAnyLocalUserData =
      (Array.isArray(nextDb.expenses) && nextDb.expenses.length > 0) ||
      (Array.isArray(nextDb.budgets) && nextDb.budgets.length > 0) ||
      (Array.isArray(nextDb.creditCards) && nextDb.creditCards.length > 0) ||
      (Array.isArray(nextDb.incomeEntries) && nextDb.incomeEntries.length > 0) ||
      (Array.isArray(nextDb.debts) && nextDb.debts.length > 0) ||
      (Array.isArray(nextDb.savingsAccounts) && nextDb.savingsAccounts.length > 0);

    let remoteMeta = null;
    if (Array.isArray(profRes) && profRes[0] && !dirty.profileDirtyAt) {
      const p = profRes[0];
      if (!nextDb.settings) nextDb.settings = {};
      if (p.currency && nextDb.settings.currency !== p.currency) { nextDb.settings.currency = p.currency; changed = true; }
      if (p.theme && nextDb.settings.theme !== p.theme) { nextDb.settings.theme = p.theme; changed = true; }
      if (p.auto_capture_prefs && typeof p.auto_capture_prefs === "object") {
        const { __nomadeMeta, ...cleanPrefs } = p.auto_capture_prefs;
        if (__nomadeMeta && typeof __nomadeMeta === "object") {
          remoteMeta = __nomadeMeta;
          if (Array.isArray(__nomadeMeta.recurringItems) && JSON.stringify(nextDb.recurringItems || []) !== JSON.stringify(__nomadeMeta.recurringItems)) {
            nextDb.recurringItems = __nomadeMeta.recurringItems;
            changed = true;
            pulledChanges++;
          }
          if (__nomadeMeta.uiPrefs && typeof __nomadeMeta.uiPrefs === "object") {
            const nextCardAl = __nomadeMeta.uiPrefs.enableCardAlerts !== false;
            const nextTips = __nomadeMeta.uiPrefs.enableFinancialTips !== false;
            if (nextDb.settings.enableCardAlerts !== nextCardAl) { nextDb.settings.enableCardAlerts = nextCardAl; changed = true; }
            if (nextDb.settings.enableFinancialTips !== nextTips) { nextDb.settings.enableFinancialTips = nextTips; changed = true; }
          }
          if (__nomadeMeta.lifeOS && typeof __nomadeMeta.lifeOS === "object") {
            const normLife = (typeof window !== "undefined" && window.MisGastosData && typeof window.MisGastosData.normalizeLifeOS === "function")
              ? window.MisGastosData.normalizeLifeOS(__nomadeMeta.lifeOS)
              : __nomadeMeta.lifeOS;
            const curLife = (typeof window !== "undefined" && window.MisGastosData && typeof window.MisGastosData.normalizeLifeOS === "function")
              ? window.MisGastosData.normalizeLifeOS(nextDb.lifeOS)
              : (nextDb.lifeOS || {});
            if (JSON.stringify(curLife) !== JSON.stringify(normLife)) {
              nextDb.lifeOS = normLife;
              changed = true;
              pulledChanges++;
            }
          } else {
            const localLife = nextDb.lifeOS;
            const hasLocalLife = localLife && (
              (Array.isArray(localLife.tasks) && localLife.tasks.length > 0) ||
              (Array.isArray(localLife.habits) && localLife.habits.length > 0) ||
              (Array.isArray(localLife.fitTemplates) && localLife.fitTemplates.length > 0) ||
              (localLife.fitSchedule && Object.keys(localLife.fitSchedule).length > 0)
            );
            if (hasLocalLife) {
              dirty.profileDirtyAt = orphanNow;
              orphanedCount++;
            }
          }
        }
        if (JSON.stringify(nextDb.settings.autoCapturePrefs || {}) !== JSON.stringify(cleanPrefs)) {
          nextDb.settings.autoCapturePrefs = cleanPrefs;
          changed = true;
        }
      }
      if (Array.isArray(p.read_notification_ids) && JSON.stringify(nextDb.readNotificationIds) !== JSON.stringify(p.read_notification_ids)) {
        nextDb.readNotificationIds = p.read_notification_ids;
        changed = true;
      }
      if (p.next_id && Number(p.next_id) > Number(nextDb.nextId || 500)) {
        nextDb.nextId = Number(p.next_id);
      }
    }

    TABLE_DEFS.forEach((def, idx) => {
      const rows = Array.isArray(tableResults[idx]) ? tableResults[idx] : [];
      const dirtyUp = dirty.upserts[def.table] || {};
      const dirtyDel = dirty.deletes[def.table] || {};
      const localList = Array.isArray(nextDb[def.dbKey]) ? nextDb[def.dbKey] : [];

      const remoteIds = new Set();
      rows.forEach((r) => {
        totalRemoteRows++;
        remoteIds.add(Number(r.id));
      });

      // En un dispositivo limpio sin datos propios, reemplazar categorías plantilla por las reales de la nube
      const isFreshDefaultCats =
        def.table === "categories" &&
        !hasAnyLocalUserData &&
        Object.keys(dirtyUp).length === 0 &&
        Object.keys(dirtyDel).length === 0 &&
        rows.some((r) => !r.deleted_at);

      const byId = new Map();
      if (!isFreshDefaultCats) {
        localList.forEach((item) => {
          if (item && item.id != null) byId.set(Number(item.id), item);
        });
      } else {
        changed = true;
      }

      // Recuperar registros locales antiguos (pre-v2.2.1) que nunca subieron a Supabase (ausentes en nube incluso como borrados)
      if (!isFreshDefaultCats && (def.table !== "categories" || hasAnyLocalUserData)) {
        localList.forEach((item) => {
          if (!item || item.id == null) return;
          const rid = Number(item.id);
          const idStr = String(rid);
          if (!remoteIds.has(rid) && !dirtyUp[idStr] && !dirtyDel[idStr]) {
            if (!dirty.upserts[def.table]) dirty.upserts[def.table] = {};
            dirty.upserts[def.table][idStr] = orphanNow;
            orphanedCount++;
          }
        });
      }

      rows.forEach((row) => {
        if (row.updated_at && (!maxUpdatedAt || row.updated_at > maxUpdatedAt)) {
          maxUpdatedAt = row.updated_at;
        }
        const rid = Number(row.id);
        const idStr = String(rid);
        // Nunca sobrescribir un registro con cambio local aún pendiente por subir
        if (dirtyUp[idStr] || dirtyDel[idStr]) return;

        if (row.deleted_at) {
          if (byId.delete(rid)) {
            changed = true;
            pulledChanges++;
          }
        } else {
          const mapped = def.fromRow(row);
          const prev = byId.get(rid);
          // Preservar campos extendidos (cupo/cuota manejo/cuotas de compra) sincronizados vía __nomadeMeta
          if (def.table === "credit_cards") {
            const ex = remoteMeta?.cardExtras?.[idStr];
            mapped.creditLimit = ex ? Number(ex.creditLimit || 0) : Number(prev?.creditLimit || 0);
            mapped.handlingFee = ex ? Number(ex.handlingFee || 0) : Number(prev?.handlingFee || 0);
          } else if (def.table === "expenses") {
            const inst = remoteMeta?.expenseInstallments?.[idStr];
            mapped.installments = inst ? Math.max(1, Number(inst)) : Math.max(1, Number(prev?.installments || 1));
          }
          const prevNorm = prev ? def.fromRow(def.toRow(prev, uid, "")) : null;
          if (prevNorm && def.table === "credit_cards") {
            prevNorm.creditLimit = Number(prev?.creditLimit || 0);
            prevNorm.handlingFee = Number(prev?.handlingFee || 0);
          } else if (prevNorm && def.table === "expenses") {
            prevNorm.installments = Math.max(1, Number(prev?.installments || 1));
          }
          if (!prevNorm || JSON.stringify(prevNorm) !== JSON.stringify(mapped)) {
            byId.set(rid, mapped);
            changed = true;
            pulledChanges++;
          }
          if (rid >= Number(nextDb.nextId || 500)) nextDb.nextId = rid + 1;
        }
      });

      nextDb[def.dbKey] = Array.from(byId.values());
    });

    if (orphanedCount > 0) {
      saveDirtyQueue(uid, dirty);
    }

    if (maxUpdatedAt) {
      try { localStorage.setItem(CURSOR_PREFIX + uid, maxUpdatedAt); } catch (_) {}
    }

    return {
      changed,
      pulledChanges,
      totalRemoteRows,
      orphanedCount,
      db: nextDb,
      syncedAt: maxUpdatedAt || new Date().toISOString()
    };
  }

  async function syncRecords(localDb, opts) {
    const o = opts || {};
    if (!isCloudConfigured()) {
      updateStatus("local", "Modo local (conecta Supabase)");
      return { ok: false, localOnly: true };
    }
    const sess = getSession();
    if (!sess) return { ok: false, reason: "no_session" };
    if (!navigator.onLine) {
      updateStatus("offline", "Sin conexión · cambios guardados en cola");
      return { ok: false, offline: true };
    }
    if (isSyncing) {
      queuedSync = { opts: { ...o, silent: o.silent && (!queuedSync || queuedSync.opts.silent) } };
      return { ok: true, queued: true };
    }

    isSyncing = true;
    const isSilent = Boolean(o.silent);
    if (!isSilent) {
      updateStatus("syncing", "Sincronizando con la nube...");
    }

    try {
      let workingDb = localDb || (typeof window.__getNomadeDatabase === "function" ? window.__getNomadeDatabase() : null);
      if (!workingDb) return { ok: false, reason: "no_db" };

      // 1. Subir ÚNICAMENTE cambios explícitos en la cola local (nunca sobrescribe con datos viejos)
      let pushed = await pushDirtyMutations(workingDb, { keepalive: Boolean(o.keepalive) });

      // 2. Descarga paralela completa desde Supabase (inmune a desfase de relojes)
      const pulled = await pullFromCloud(workingDb);

      if (pulled.changed && pulled.db) {
        workingDb = pulled.db;
        if (typeof window.__applyCloudDatabase === "function") {
          window.__applyCloudDatabase(workingDb, {
            fromCloud: true,
            pulledChanges: pulled.pulledChanges,
            initialLogin: Boolean(o.initialLogin),
            silent: isSilent
          });
        }
      }

      // 3. Subir registros locales huérfanos (recuperación pre-v2.2.1) o inicializar cuenta nueva vacía
      if (pulled.orphanedCount > 0 || (o.initialLogin && pulled.totalRemoteRows === 0)) {
        const latestDb = typeof window.__getNomadeDatabase === "function" ? window.__getNomadeDatabase() : workingDb;
        const extra = await pushDirtyMutations(latestDb, {
          seedInitialCategories: Boolean(o.initialLogin && pulled.totalRemoteRows === 0)
        });
        pushed.pushedCount += extra.pushedCount;
        pushed.deletedCount += extra.deletedCount;
      }

      const ts = new Date().toISOString();
      syncState.lastPushed = pushed.pushedCount + pushed.deletedCount;
      syncState.lastPulled = pulled.pulledChanges;
      updateStatus("synced", `Sincronizado (${detectDeviceLabel()})`, ts);

      return {
        ok: true,
        pushed: pushed.pushedCount,
        deleted: pushed.deletedCount,
        pulledChanges: pulled.pulledChanges,
        totalRemoteRows: pulled.totalRemoteRows,
        syncedAt: ts
      };
    } catch (err) {
      const msg = (err && err.message) ? err.message : "Error de sincronización";
      updateStatus("error", msg);
      if (!isSilent || (err && err.sessionExpired)) {
        notifySyncToast(msg, true);
      }
      throw err;
    } finally {
      isSyncing = false;
      if (queuedSync) {
        const next = queuedSync;
        queuedSync = null;
        const latestDb = typeof window.__getNomadeDatabase === "function" ? window.__getNomadeDatabase() : localDb;
        setTimeout(() => {
          syncRecords(latestDb, next.opts).catch(() => {});
        }, 80);
      }
    }
  }

  function schedulePush(dbObj) {
    if (!isCloudConfigured() || !getSession()) return;
    if (!navigator.onLine) {
      updateStatus("offline", "Sin conexión · cambios en cola local");
      return;
    }
    updateStatus("syncing", "Guardando en la nube...");
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushTimer = null;
      const latest = typeof window.__getNomadeDatabase === "function" ? window.__getNomadeDatabase() : dbObj;
      syncRecords(latest, { initialLogin: false, silent: false }).catch(() => {});
    }, 350);
  }

  function flushPendingSync(useKeepalive) {
    if (!isCloudConfigured() || !getSession() || !navigator.onLine) return;
    if (getPendingCount() <= 0) return;
    if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
    const latest = typeof window.__getNomadeDatabase === "function" ? window.__getNomadeDatabase() : null;
    if (!latest) return;
    pushDirtyMutations(latest, { keepalive: Boolean(useKeepalive) }).catch(() => {});
  }

  function triggerResumeSync(forceNow) {
    if (!isCloudConfigured() || !getSession() || !navigator.onLine) return;
    const now = Date.now();
    if (!forceNow && now - lastResumeSyncAt < 3000) return;
    lastResumeSyncAt = now;
    const latest = typeof window.__getNomadeDatabase === "function" ? window.__getNomadeDatabase() : null;
    if (!latest) return;
    syncRecords(latest, { initialLogin: false, silent: true }).catch(() => {});
  }

  // ===== Respaldo Cifrado AES-256-GCM + PBKDF2-SHA256 =====
  function bytesToB64(bytes) {
    let bin = "";
    const arr = new Uint8Array(bytes);
    for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    return btoa(bin);
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deriveAesKey(passphrase, salt) {
    const enc = new TextEncoder();
    const mat = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 150000, hash: "SHA-256" },
      mat,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function exportEncryptedBackup(dbObj, passphrase) {
    if (!passphrase || passphrase.length < 6) {
      throw new Error("Usa una contraseña de al menos 6 caracteres para cifrar el respaldo.");
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(passphrase, salt);
    const plain = new TextEncoder().encode(JSON.stringify(dbObj));
    const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain);
    return JSON.stringify(
      {
        format: "nomade-encrypted-vault-v1",
        kdf: "PBKDF2-SHA256-150000",
        cipher: "AES-256-GCM",
        exportedAt: new Date().toISOString(),
        device: detectDeviceLabel(),
        salt: bytesToB64(salt),
        iv: bytesToB64(iv),
        data: bytesToB64(cipher)
      },
      null,
      2
    );
  }

  async function importEncryptedBackup(rawText, passphrase) {
    const parsed = JSON.parse(String(rawText || ""));
    if (parsed && parsed.format === "nomade-encrypted-vault-v1") {
      if (!passphrase) throw new Error("Ingresa la contraseña con la que cifraste este respaldo.");
      const key = await deriveAesKey(passphrase, b64ToBytes(parsed.salt));
      try {
        const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64ToBytes(parsed.iv) }, key, b64ToBytes(parsed.data));
        return JSON.parse(new TextDecoder().decode(plainBuf));
      } catch (_) {
        throw new Error("Contraseña incorrecta o archivo dañado.");
      }
    }
    if (parsed && Array.isArray(parsed.expenses) && Array.isArray(parsed.categories)) return parsed;
    throw new Error("El archivo no es un respaldo válido de Nómade.");
  }

  // ===== Política de Privacidad y Términos (Ley 1581 / Habeas Data) =====
  function openPrivacyModal() {
    const existing = document.getElementById("privacy-legal-overlay");
    if (existing) existing.remove();
    const wrap = document.createElement("div");
    wrap.id = "privacy-legal-overlay";
    wrap.className = "modal-backdrop";
    wrap.style.zIndex = "9999";
    wrap.innerHTML = `
      <div class="modal-sheet cloud-modal" role="dialog" aria-modal="true" aria-label="Política de Privacidad y Términos de Uso">
        <div class="modal-head">
          <div>
            <h2 class="modal-title">Política de Privacidad y Términos</h2>
            <div class="card-sub">Protección de Datos Personales · Versión ${esc(getCfg().privacyVersion)}</div>
          </div>
          <button type="button" class="btn btn-ghost btn-icon" id="priv-close">✕</button>
        </div>
        <div class="text-xs text-muted" style="display:flex;flex-direction:column;gap:10px;line-height:1.6;">
          <p><strong style="color:var(--text);">1. Aislamiento estricto por usuario:</strong> Toda tu información financiera (gastos, ingresos, presupuestos, tarjetas, deudas y ahorros) se almacena separada por identificador único de usuario (<code>user_id</code>) con seguridad a nivel de fila (<strong>Row Level Security</strong>). Ningún otro usuario puede ver ni modificar tus registros.</p>
          <p><strong style="color:var(--text);">2. Cifrado y privacidad:</strong> Las comunicaciones se cifran mediante HTTPS/TLS y el almacenamiento en nube usa cifrado AES-256 en reposo. Las contraseñas se protegen con hash criptográfico irreversible. Nómade no vende ni comparte tus datos financieros con terceros ni anunciantes.</p>
          <p><strong style="color:var(--text);">3. Equipos compartidos:</strong> Al cerrar sesión, Nómade limpia la caché local de este dispositivo para proteger tu privacidad frente a otras personas.</p>
          <p><strong style="color:var(--text);">4. Tus derechos (Habeas Data / Ley 1581):</strong> En cualquier momento puedes consultar, exportar en archivo cifrado o eliminar permanentemente tu cuenta y todos tus datos desde <strong>Mi Cuenta → Protección de Datos</strong>.</p>
        </div>
        <div style="margin-top:14px;display:flex;justify-content:flex-end;">
          <button type="button" class="btn btn-primary btn-sm" id="priv-ok">Entendido</button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    document.getElementById("priv-close").onclick = close;
    document.getElementById("priv-ok").onclick = close;
    wrap.onclick = (e) => { if (e.target === wrap) close(); };
  }

  // ===== Banner discreto de instalación PWA para iOS Safari =====
  function renderIosInstallBannerIfNeeded() {
    if (window.MisGastosNative) return;
    if (localStorage.getItem(IOS_DISMISS_KEY) === "1") return;
    const ua = navigator.userAgent || "";
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isStandalone = window.navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
    if (!isIos || isStandalone) return;
    if (document.getElementById("ios-pwa-banner")) return;

    const banner = document.createElement("div");
    banner.id = "ios-pwa-banner";
    banner.className = "ios-pwa-banner";
    banner.innerHTML = `
      <div class="ios-pwa-text">
        <strong>Instala Nómade en tu iPhone</strong>
        <span>Toca <strong>Compartir</strong> en Safari y luego <strong>Agregar a pantalla de inicio</strong>.</span>
      </div>
      <button type="button" class="btn btn-ghost btn-sm" id="ios-pwa-close">Entendido</button>
    `;
    const mainCol = document.querySelector(".content-column");
    if (mainCol) mainCol.insertBefore(banner, mainCol.querySelector("main"));
    const closeBtn = document.getElementById("ios-pwa-close");
    if (closeBtn) {
      closeBtn.onclick = () => {
        localStorage.setItem(IOS_DISMISS_KEY, "1");
        banner.remove();
      };
    }
  }

  // ===== Modal Comercial "Mi Cuenta, Plan y Protección de Datos" =====
  function openModal(getCurrentDb, notifyToast) {
    const root = document.getElementById("modal-root");
    if (!root) return;

    function renderModal(feedbackMsg, isError) {
      const cfg = getCfg();
      const cloudReady = isCloudConfigured();
      const sess = getSession();
      const sub = getSubscription();
      const planInfo = getPlanLimits();
      const curDb = (typeof getCurrentDb === "function" ? getCurrentDb() : null) || {};
      const pendingCount = getPendingCount();
      const lastTxt = syncState.lastSyncAt
        ? new Date(syncState.lastSyncAt).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })
        : "Automática al iniciar";
      const statsTxt = `${(curDb.expenses || []).length} gastos · ${(curDb.budgets || []).length} presupuestos · ${(curDb.incomeEntries || []).length} ingresos · ${(curDb.creditCards || []).length} tarjetas`;

      root.innerHTML = `
        <div class="modal-backdrop" id="cloud-modal-backdrop">
          <div class="modal-sheet cloud-modal" role="dialog" aria-modal="true" aria-label="Mi Cuenta, Privacidad y Plan">
            <div class="modal-head">
              <div>
                <h2 class="modal-title">Mi Cuenta y Protección de Datos</h2>
                <div class="card-sub">Web · iPhone (iOS) · Android · Sincronización automática v${esc(cfg.appVersion)}</div>
              </div>
              <button type="button" class="btn btn-ghost btn-icon" id="cloud-close-btn" aria-label="Cerrar">✕</button>
            </div>

            ${feedbackMsg ? `<div class="auth-msg ${isError ? "err" : "ok"}" style="margin-bottom:12px;">${esc(feedbackMsg)}</div>` : ""}

            <div class="cloud-status-box">
              <div class="flex items-center gap-2">
                <span class="cloud-dot ${esc(syncState.status)}"></span>
                <div>
                  <div class="font-bold" style="font-size:13px;">
                    ${sess ? esc(sess.user.fullName || sess.user.email) : (cloudReady ? "Sin sesión en la nube" : "Modo Local (Listo para Paso B)")}
                  </div>
                  <div class="text-xs text-muted">
                    ${sess ? `${esc(sess.user.email)} · ${esc(syncState.message)} · ${esc(lastTxt)}` : esc(syncState.message)}
                  </div>
                  ${sess ? `<div class="text-xs text-muted" style="margin-top:3px;">${esc(statsTxt)}${pendingCount > 0 ? ` · <strong>${pendingCount} pendiente${pendingCount === 1 ? "" : "s"} por subir</strong>` : " · Sincronización en tiempo real activa"}</div>` : ""}
                </div>
              </div>
              ${sess ? `<button type="button" class="btn btn-primary btn-sm" id="cloud-sync-now-btn">Sincronizar</button>` : ""}
            </div>

            <div class="cloud-section">
              <div class="cloud-section-title">Mi Plan y Suscripción</div>
              <div class="cloud-status-box" style="margin-bottom:0;">
                <div>
                  <div class="font-bold" style="font-size:13px;">${esc(planInfo.label)} <span class="auto-tag">${esc(sub.status === "active" ? "Activo" : sub.status)}</span></div>
                  <div class="text-xs text-muted">
                    ${cfg.billing.enabled
                      ? "Facturación gestionada de forma segura por el servidor."
                      : "Acceso completo habilitado · La pasarela de pagos aún no está activada."}
                  </div>
                </div>
              </div>
            </div>

            <div class="cloud-section">
              <div class="cloud-section-title">Portabilidad y Respaldo Cifrado (AES-256)</div>
              <div class="text-xs text-muted" style="margin-bottom:10px;">Exporta o importa una copia privada de tus registros financieros con tu propia clave de cifrado.</div>
              <div class="form-row-2">
                <input class="input" id="vault-pass" type="password" placeholder="Clave de cifrado (mín. 6)" />
                <div class="flex items-center gap-2">
                  <button type="button" class="btn btn-secondary btn-sm" id="vault-export-btn" style="flex:1;height:40px;">Exportar</button>
                  <label class="btn btn-ghost btn-sm" style="cursor:pointer;flex:1;height:40px;justify-content:center;">
                    Importar
                    <input type="file" id="vault-import-input" accept=".json,application/json" style="display:none;" />
                  </label>
                </div>
              </div>
            </div>

            <div class="cloud-section">
              <div class="cloud-section-title">Privacidad y Control de Cuenta (Ley 1581)</div>
              <div class="flex items-center gap-2" style="flex-wrap:wrap;">
                <button type="button" class="btn btn-ghost btn-sm" id="btn-open-privacy">Política de Privacidad</button>
                <button type="button" class="btn btn-secondary btn-sm" id="btn-secure-logout">Cerrar sesión y limpiar equipo</button>
              </div>
              ${sess ? `
                <details class="cloud-sql-details" style="margin-top:10px;">
                  <summary>Eliminar mi cuenta y todos mis datos permanentemente</summary>
                  <div class="text-xs text-muted" style="margin:8px 0;">Esta acción borra tu usuario y todos tus registros de forma irreversible en el servidor y este dispositivo. Escribe <strong>ELIMINAR</strong> para confirmar:</div>
                  <div class="form-row-2">
                    <input class="input" id="delete-confirm-input" type="text" placeholder="Escribe ELIMINAR" />
                    <button type="button" class="btn btn-secondary btn-sm" id="btn-delete-account" style="height:40px;">Confirmar eliminación</button>
                  </div>
                </details>
              ` : ""}
            </div>
          </div>
        </div>
      `;

      const close = () => { root.innerHTML = ""; };
      document.getElementById("cloud-close-btn").onclick = close;
      document.getElementById("cloud-modal-backdrop").onclick = (ev) => {
        if (ev.target.id === "cloud-modal-backdrop") close();
      };

      const syncBtn = document.getElementById("cloud-sync-now-btn");
      if (syncBtn) {
        syncBtn.onclick = async () => {
          syncBtn.disabled = true;
          syncBtn.textContent = "Sincronizando...";
          try {
            const res = await syncRecords(getCurrentDb(), { forceFull: true, silent: false });
            const up = (res.pushed || 0) + (res.deleted || 0);
            const down = res.pulledChanges || 0;
            const summary = (up === 0 && down === 0)
              ? "Sincronización completada · Todos tus dispositivos están al día."
              : `Sincronización completada · ↓ ${down} recibidos · ↑ ${up} subidos.`;
            renderModal(summary, false);
          } catch (err) {
            renderModal(err.message || "Error al sincronizar.", true);
          }
        };
      }

      document.getElementById("btn-open-privacy").onclick = () => openPrivacyModal();

      document.getElementById("btn-secure-logout").onclick = async () => {
        await signOut();
        close();
        if (typeof window.__nomadeLockSession === "function") window.__nomadeLockSession();
      };

      const delBtn = document.getElementById("btn-delete-account");
      if (delBtn) {
        delBtn.onclick = async () => {
          const val = (document.getElementById("delete-confirm-input")?.value || "").trim().toUpperCase();
          if (val !== "ELIMINAR") {
            renderModal("Debes escribir ELIMINAR en mayúsculas para confirmar el borrado.", true);
            return;
          }
          try {
            await deleteAccountPermanently();
            close();
            if (typeof window.__nomadeLockSession === "function") window.__nomadeLockSession();
            if (notifyToast) notifyToast("Cuenta y datos eliminados permanentemente.");
          } catch (err) {
            renderModal(err.message || "No se pudo eliminar la cuenta.", true);
          }
        };
      }

      document.getElementById("vault-export-btn").onclick = async () => {
        const pass = document.getElementById("vault-pass")?.value || "";
        try {
          const encrypted = await exportEncryptedBackup(getCurrentDb(), pass);
          const filename = `Nomade_Respaldo_Cifrado_${new Date().toISOString().slice(0, 10)}.json`;
          if (window.MisGastosData?.NativeBridge) {
            window.MisGastosData.NativeBridge.exportFile(filename, encrypted, "application/json");
          }
          renderModal("Respaldo cifrado AES-256 exportado correctamente.", false);
        } catch (err) {
          renderModal(err.message, true);
        }
      };

      const impInput = document.getElementById("vault-import-input");
      if (impInput) {
        impInput.onchange = async () => {
          const file = impInput.files && impInput.files[0];
          if (!file) return;
          const pass = document.getElementById("vault-pass")?.value || "";
          try {
            const restored = await importEncryptedBackup(await file.text(), pass);
            if (typeof window.__applyCloudDatabase === "function") {
              window.__applyCloudDatabase(restored, { pushAfterImport: true, markAllDirty: true });
            }
            renderModal("Respaldo importado y sincronizándose automáticamente con la nube.", false);
          } catch (err) {
            renderModal(err.message, true);
          } finally {
            impInput.value = "";
          }
        };
      }
    }

    renderModal("", false);
  }

  function startLivePolling() {
    if (livePollTimer) return;
    livePollTimer = setInterval(() => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      if (!isCloudConfigured() || !getSession() || isSyncing) return;
      const latest = typeof window.__getNomadeDatabase === "function" ? window.__getNomadeDatabase() : null;
      if (!latest) return;
      syncRecords(latest, { initialLogin: false, silent: true }).catch(() => {});
    }, 20000);
  }

  function init() {
    const sess = getSession();
    if (isCloudConfigured() && sess) {
      updateStatus(navigator.onLine ? "connected" : "offline", navigator.onLine ? `Conectado · ${sess.user.email}` : "Sin conexión");
    } else if (isCloudConfigured()) {
      updateStatus("local", "Inicia sesión para sincronizar");
    } else {
      updateStatus("local", "Modo local · listo para conectar Supabase");
    }
    renderIosInstallBannerIfNeeded();
    startLivePolling();
  }

  window.addEventListener("online", () => {
    triggerResumeSync(true);
  });

  window.addEventListener("offline", () => {
    if (getSession()) updateStatus("offline", "Sin conexión · cambios locales en cola");
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flushPendingSync(true);
    } else if (document.visibilityState === "visible") {
      triggerResumeSync(false);
    }
  });

  window.addEventListener("focus", () => {
    triggerResumeSync(false);
  });

  window.addEventListener("pagehide", () => {
    flushPendingSync(true);
  });

  window.__onAppResumeSync = () => {
    triggerResumeSync(true);
  };

  document.addEventListener("DOMContentLoaded", init);

  window.NomadeCloud = {
    isCloudConfigured,
    getConfig: getCfg,
    getSession,
    getActiveUserId,
    signUp,
    signIn,
    signInWithGoogle,
    requestPasswordReset,
    handleOAuthCallback,
    signOut,
    deleteAccountPermanently,
    recordLocalMutations,
    getPendingCount,
    flushPendingSync,
    triggerResumeSync,
    syncRecords,
    syncNow: (dbObj) => syncRecords(dbObj, { forceFull: true, silent: false }),
    schedulePush,
    wipeAllLocalUserCaches,
    exportEncryptedBackup,
    importEncryptedBackup,
    openPrivacyModal,
    openModal,
    getStatus: () => ({ ...syncState }),
    init
  };

  window.NomadePlans = {
    getSubscription,
    getPlanLimits,
    canUseFeature
  };
})();
