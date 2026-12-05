/* ============================================================================
 * NÓMADE v2.0.0 — Motor Multiusuario (Supabase Auth + Gmail OAuth)
 * Sincronización Registro por Registro (12 tablas + profiles + subscriptions)
 * Aislamiento por user_id + Monetización lista (inactiva) + Ley 1581 / AES-256
 * ============================================================================ */
(function () {
  const SESSION_KEY = "nomade_auth_session_v2";
  const SNAP_PREFIX = "nomade_sync_snap_v2_";
  const CURSOR_PREFIX = "nomade_sync_cursor_v2_";
  const PENDING_PREFIX = "nomade_sync_pending_v2_";
  const SUB_PREFIX = "nomade_sub_v2_";
  const IOS_DISMISS_KEY = "nomade_ios_install_dismissed_v1";

  let pushTimer = null;
  let isSyncing = false;
  let syncState = {
    status: "local", // local | connected | syncing | synced | offline | error
    message: "Modo local",
    lastSyncAt: null
  };

  function getCfg() {
    const c = window.NOMADE_CONFIG || {};
    const sb = c.supabase || {};
    const url = String(sb.url || "").trim().replace(/\/+$/, "");
    const anonKey = String(sb.anonKey || "").trim();
    const billing = c.billing || { enabled: false, enforceLimits: false, provider: "none", plans: {} };
    return {
      appVersion: c.appVersion || "2.0.0",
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
      throw new Error(msg);
    }
    return data;
  }

  async function ensureFreshSession() {
    const sess = getSession();
    if (!sess) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (sess.expires_at && sess.expires_at - nowSec > 90) return sess;
    if (!sess.refresh_token) return sess;
    try {
      const refreshed = await sbFetch("/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        body: JSON.stringify({ refresh_token: sess.refresh_token })
      });
      if (refreshed && refreshed.access_token) return saveSession(refreshed);
    } catch (_) {}
    return sess;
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
    const sess = await ensureFreshSession();
    if (!sess) throw new Error("Debes iniciar sesión para eliminar tu cuenta.");
    await sbFetch("/rest/v1/rpc/delete_my_account", {
      method: "POST",
      headers: { Authorization: `Bearer ${sess.access_token}` },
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

  function loadSnap(uid) {
    try {
      return JSON.parse(localStorage.getItem(SNAP_PREFIX + uid) || "{}") || {};
    } catch (_) {
      return {};
    }
  }

  function saveSnap(uid, snap) {
    try {
      localStorage.setItem(SNAP_PREFIX + uid, JSON.stringify(snap));
    } catch (_) {}
  }

  function buildSnapFromDb(dbObj) {
    const snap = {};
    TABLE_DEFS.forEach(({ table, dbKey }) => {
      const map = {};
      const list = Array.isArray(dbObj[dbKey]) ? dbObj[dbKey] : [];
      list.forEach((item) => {
        if (item && item.id != null) map[String(item.id)] = JSON.stringify(item);
      });
      snap[table] = map;
    });
    return snap;
  }

  async function pushRecordDiffs(dbObj) {
    const sess = await ensureFreshSession();
    if (!sess) return { pushedCount: 0, deletedCount: 0 };
    const uid = sess.user.id;
    const prevSnap = loadSnap(uid);
    const nextSnap = {};
    const nowIso = new Date().toISOString();
    let pushedCount = 0;
    let deletedCount = 0;

    for (const def of TABLE_DEFS) {
      const prevMap = prevSnap[def.table] || {};
      const curList = Array.isArray(dbObj[def.dbKey]) ? dbObj[def.dbKey] : [];
      const curMap = {};
      const upserts = [];

      curList.forEach((item) => {
        if (!item || item.id == null) return;
        const idStr = String(item.id);
        const sig = JSON.stringify(item);
        curMap[idStr] = sig;
        if (prevMap[idStr] !== sig) {
          upserts.push(def.toRow(item, uid, nowIso));
        }
      });

      // Tombstones for records deleted locally since last sync
      const deletedIds = Object.keys(prevMap).filter((idStr) => !(idStr in curMap));
      deletedIds.forEach((idStr) => {
        try {
          const oldItem = JSON.parse(prevMap[idStr]);
          const row = def.toRow(oldItem, uid, nowIso);
          row.deleted_at = nowIso;
          upserts.push(row);
          deletedCount++;
        } catch (_) {}
      });

      if (upserts.length > 0) {
        await sbFetch(`/rest/v1/${def.table}?on_conflict=user_id,id`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${sess.access_token}`,
            Prefer: "resolution=merge-duplicates,return=minimal"
          },
          body: JSON.stringify(upserts)
        });
        pushedCount += upserts.length - deletedIds.length;
      }
      nextSnap[def.table] = curMap;
    }

    // Sync profile settings (currency, theme, next_id, prefs)
    await sbFetch(`/rest/v1/profiles?on_conflict=user_id`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sess.access_token}`,
        Prefer: "resolution=merge-duplicates,return=minimal"
      },
      body: JSON.stringify({
        user_id: uid,
        email: sess.user.email,
        full_name: sess.user.fullName || "",
        currency: dbObj.settings?.currency || "COP",
        theme: dbObj.settings?.theme || "dark",
        auto_capture_prefs: dbObj.settings?.autoCapturePrefs || { enabled: true, googleWallet: true, banks: true, dedup120s: true },
        read_notification_ids: dbObj.readNotificationIds || [],
        next_id: Number(dbObj.nextId || 500),
        updated_at: nowIso
      })
    });

    saveSnap(uid, nextSnap);
    localStorage.removeItem(PENDING_PREFIX + uid);
    return { pushedCount, deletedCount, syncedAt: nowIso };
  }

  async function pullRecordDeltas(dbObj, forceFull) {
    const sess = await ensureFreshSession();
    if (!sess) return { changed: false, pulledCount: 0 };
    const uid = sess.user.id;
    const cursorKey = CURSOR_PREFIX + uid;
    const cursor = forceFull ? "" : (localStorage.getItem(cursorKey) || "");
    const headers = { Authorization: `Bearer ${sess.access_token}` };

    let changed = false;
    let pulledCount = 0;
    let maxUpdatedAt = cursor;
    const nextDb = JSON.parse(JSON.stringify(dbObj));

    // 1. Read subscription status (server-controlled)
    try {
      const subRows = await sbFetch(`/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(uid)}&select=plan,status,billing_provider,current_period_end`, {
        method: "GET",
        headers
      });
      if (Array.isArray(subRows) && subRows[0]) {
        saveSubscriptionCache(subRows[0]);
      }
    } catch (_) {}

    // 2. Pull profile settings
    try {
      const profRows = await sbFetch(`/rest/v1/profiles?user_id=eq.${encodeURIComponent(uid)}&select=*`, {
        method: "GET",
        headers
      });
      if (Array.isArray(profRows) && profRows[0]) {
        const p = profRows[0];
        if (p.currency) nextDb.settings.currency = p.currency;
        if (p.theme) nextDb.settings.theme = p.theme;
        if (p.auto_capture_prefs) nextDb.settings.autoCapturePrefs = p.auto_capture_prefs;
        if (Array.isArray(p.read_notification_ids)) nextDb.readNotificationIds = p.read_notification_ids;
        if (p.next_id && Number(p.next_id) > Number(nextDb.nextId || 500)) nextDb.nextId = Number(p.next_id);
      }
    } catch (_) {}

    // 3. Pull delta rows per table & merge cleanly by record ID
    for (const def of TABLE_DEFS) {
      const filter = cursor
        ? `user_id=eq.${encodeURIComponent(uid)}&updated_at=gt.${encodeURIComponent(cursor)}&order=id.asc`
        : `user_id=eq.${encodeURIComponent(uid)}&order=id.asc`;
      const rows = await sbFetch(`/rest/v1/${def.table}?${filter}`, { method: "GET", headers });
      if (!Array.isArray(rows) || rows.length === 0) continue;

      const byId = new Map();
      (Array.isArray(nextDb[def.dbKey]) ? nextDb[def.dbKey] : []).forEach((item) => {
        if (item && item.id != null) byId.set(Number(item.id), item);
      });

      rows.forEach((row) => {
        if (row.updated_at && (!maxUpdatedAt || row.updated_at > maxUpdatedAt)) {
          maxUpdatedAt = row.updated_at;
        }
        const rid = Number(row.id);
        if (row.deleted_at) {
          if (byId.delete(rid)) changed = true;
        } else {
          const mapped = def.fromRow(row);
          const prev = byId.get(rid);
          if (!prev || JSON.stringify(prev) !== JSON.stringify(mapped)) {
            byId.set(rid, mapped);
            changed = true;
          }
          if (rid >= Number(nextDb.nextId || 500)) nextDb.nextId = rid + 1;
        }
        pulledCount++;
      });

      nextDb[def.dbKey] = Array.from(byId.values());
    }

    if (maxUpdatedAt) localStorage.setItem(cursorKey, maxUpdatedAt);
    saveSnap(uid, buildSnapFromDb(nextDb));
    return { changed, pulledCount, db: nextDb, syncedAt: maxUpdatedAt || new Date().toISOString() };
  }

  async function syncRecords(localDb, opts) {
    if (!isCloudConfigured()) {
      updateStatus("local", "Modo local (conecta Supabase en Paso B)");
      return { ok: false, localOnly: true };
    }
    const sess = await ensureFreshSession();
    if (!sess) return { ok: false, reason: "no_session" };
    if (!navigator.onLine) {
      localStorage.setItem(PENDING_PREFIX + sess.user.id, "1");
      updateStatus("offline", "Sin conexión · cambios en cola local");
      return { ok: false, offline: true };
    }
    if (isSyncing) return { ok: true, skipped: true };
    isSyncing = true;
    updateStatus("syncing", "Sincronizando registros...");
    try {
      const uid = sess.user.id;
      const isInitialLogin = Boolean(opts && opts.initialLogin);
      let workingDb = localDb;
      let pushed = { pushedCount: 0, deletedCount: 0 };

      // On fresh login on a new device, pull remote first so existing cloud data is loaded before pushing defaults
      if (isInitialLogin) {
        const pulled = await pullRecordDeltas(workingDb, true);
        if (pulled.changed && pulled.db) {
          workingDb = pulled.db;
          if (typeof window.__applyCloudDatabase === "function") {
            window.__applyCloudDatabase(workingDb);
          }
        }
        // If account is brand new in cloud (0 remote categories), push initial clean default categories
        if (pulled.pulledCount === 0) {
          pushed = await pushRecordDiffs(workingDb);
        }
      } else {
        pushed = await pushRecordDiffs(workingDb);
        const pulled = await pullRecordDeltas(workingDb, Boolean(opts && opts.forceFull));
        if (pulled.changed && pulled.db) {
          workingDb = pulled.db;
          if (typeof window.__applyCloudDatabase === "function") {
            window.__applyCloudDatabase(workingDb);
          }
        }
      }

      const ts = new Date().toISOString();
      updateStatus("synced", `Sincronizado (${detectDeviceLabel()})`, ts);
      return { ok: true, pushed: pushed.pushedCount, deleted: pushed.deletedCount, syncedAt: ts };
    } catch (err) {
      updateStatus("error", err.message || "Error de sincronización");
      throw err;
    } finally {
      isSyncing = false;
    }
  }

  function schedulePush(dbObj) {
    if (!isCloudConfigured()) return;
    const sess = getSession();
    if (!sess) return;
    localStorage.setItem(PENDING_PREFIX + sess.user.id, "1");
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      syncRecords(dbObj, { initialLogin: false }).catch(() => {});
    }, 1200);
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
      const lastTxt = syncState.lastSyncAt
        ? new Date(syncState.lastSyncAt).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })
        : "Al iniciar sesión";

      root.innerHTML = `
        <div class="modal-backdrop" id="cloud-modal-backdrop">
          <div class="modal-sheet cloud-modal" role="dialog" aria-modal="true" aria-label="Mi Cuenta, Privacidad y Plan">
            <div class="modal-head">
              <div>
                <h2 class="modal-title">Mi Cuenta y Protección de Datos</h2>
                <div class="card-sub">Web · iPhone (iOS) · Android · Sincronización por registro</div>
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
          try {
            const res = await syncRecords(getCurrentDb(), { forceFull: true });
            renderModal(`Sincronización completada (${res.pushed || 0} cambios subidos).`, false);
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
              window.__applyCloudDatabase(restored, { pushAfterImport: true });
            }
            renderModal("Respaldo importado y aplicado a tu cuenta.", false);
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
  }

  window.addEventListener("online", () => {
    if (isCloudConfigured() && getSession() && typeof window.__getNomadeDatabase === "function") {
      syncRecords(window.__getNomadeDatabase(), { initialLogin: false }).catch(() => {});
    }
  });

  window.addEventListener("offline", () => {
    if (getSession()) updateStatus("offline", "Sin conexión · cambios locales en cola");
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && isCloudConfigured() && getSession() && navigator.onLine && typeof window.__getNomadeDatabase === "function") {
      syncRecords(window.__getNomadeDatabase(), { initialLogin: false }).catch(() => {});
    }
  });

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
    syncRecords,
    syncNow: (dbObj) => syncRecords(dbObj, { forceFull: true }),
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
