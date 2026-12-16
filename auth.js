/* ============================================================================
 * NÓMADE v2.0.0 — Acceso Comercial Multiusuario (Correo/Contraseña + Gmail OAuth)
 * Aislamiento de sesión por usuario + Consentimiento de Protección de Datos
 * ============================================================================ */
(function () {
  const LOCAL_AUTH_KEY = "nomade_web_auth_v2";
  const PBKDF2_ITERS = 120000;
  const MAX_FAILS = 5;
  const LOCK_MS = 30000;

  let unlocked = false;
  let activeMode = "login"; // login | register | recover

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isCloudMode() {
    return Boolean(window.NomadeCloud && window.NomadeCloud.isCloudConfigured());
  }

  function hasNativeAuth() {
    return typeof window.MisGastosNative !== "undefined" &&
      typeof window.MisGastosNative.getAuthStatus === "function";
  }

  async function webPbkdf2Hex(password, saltHex) {
    const enc = new TextEncoder();
    const keyMat = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
    const saltBytes = new Uint8Array(saltHex.match(/.{1,2}/g).map((b) => parseInt(b, 16)));
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations: PBKDF2_ITERS },
      keyMat,
      256
    );
    return Array.from(new Uint8Array(bits)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  function loadLocalUsers() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LOCAL_AUTH_KEY) || "null");
      if (parsed && typeof parsed === "object" && parsed.users) return parsed;
    } catch (_) {}
    return { users: {}, failed: 0, lockedUntilMs: 0 };
  }

  function saveLocalUsers(store) {
    localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(store));
  }

  async function localRegister(email, password, fullName, acceptedPrivacy) {
    if (!acceptedPrivacy) return { ok: false, message: "Debes aceptar la Política de Privacidad y los Términos de Uso." };
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) return { ok: false, message: "Ingresa un correo electrónico válido." };
    if (String(password || "").length < 8) return { ok: false, message: "La contraseña debe tener mínimo 8 caracteres." };
    const store = loadLocalUsers();
    if (store.users[cleanEmail]) return { ok: false, message: "Ya existe una cuenta registrada con ese correo." };
    const saltBytes = crypto.getRandomValues(new Uint8Array(16));
    const saltHex = Array.from(saltBytes).map((b) => b.toString(16).padStart(2, "0")).join("");
    const hash = await webPbkdf2Hex(password, saltHex);
    const localUid = "local_" + saltHex.slice(0, 12);
    store.users[cleanEmail] = {
      id: localUid,
      email: cleanEmail,
      fullName: String(fullName || "").trim(),
      saltHex,
      hash,
      privacyAcceptedAt: new Date().toISOString()
    };
    saveLocalUsers(store);
    sessionStorage.setItem("nomade_local_uid", localUid);
    return { ok: true, message: "Cuenta creada con protección local PBKDF2-SHA256." };
  }

  async function localLogin(email, password) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const store = loadLocalUsers();
    const now = Date.now();
    if (store.lockedUntilMs > now) {
      const secs = Math.max(1, Math.ceil((store.lockedUntilMs - now) / 1000));
      return { ok: false, message: `Demasiados intentos. Intenta nuevamente en ${secs}s.` };
    }
    const u = store.users[cleanEmail];
    if (!u) return { ok: false, message: "No encontramos una cuenta con ese correo. Crea una en la pestaña Crear cuenta." };
    const hash = await webPbkdf2Hex(password, u.saltHex);
    if (hash === u.hash) {
      store.failed = 0;
      store.lockedUntilMs = 0;
      saveLocalUsers(store);
      sessionStorage.setItem("nomade_local_uid", u.id);
      return { ok: true, message: "Acceso concedido." };
    }
    store.failed = (store.failed || 0) + 1;
    if (store.failed >= MAX_FAILS) {
      store.lockedUntilMs = now + LOCK_MS;
      store.failed = 0;
      saveLocalUsers(store);
      return { ok: false, message: "Acceso bloqueado por 30 segundos tras 5 intentos fallidos." };
    }
    saveLocalUsers(store);
    return { ok: false, message: `Contraseña incorrecta. Te quedan ${MAX_FAILS - store.failed} intentos.` };
  }

  function unlockApp(initialCloudSync) {
    unlocked = true;
    const gate = document.getElementById("auth-gate");
    const shell = document.getElementById("app-shell");
    if (gate) gate.style.display = "none";
    if (shell) shell.style.display = "flex";
    if (typeof window.__reloadNomadeForCurrentUser === "function") {
      window.__reloadNomadeForCurrentUser(Boolean(initialCloudSync));
    }
  }

  function lockApp() {
    unlocked = false;
    activeMode = "login";
    const gate = document.getElementById("auth-gate");
    const shell = document.getElementById("app-shell");
    if (shell) shell.style.display = "none";
    if (gate) gate.style.display = "flex";
    renderAuthGate();
  }

  window.__nomadeLockSession = lockApp;

  function setAuthMessage(text, isError) {
    const el = document.getElementById("auth-msg");
    if (!el) return;
    el.textContent = text;
    el.className = "auth-msg " + (isError ? "err" : "ok");
    el.style.display = text ? "block" : "none";
  }

  // Callback nativo desde Chrome Custom Tab en Android (com.misgastos.finanzas://auth-callback#access_token=...)
  window.__onNativeOAuthCallback = async function (callbackUrl) {
    if (typeof window.__dismissNomadeIntroImmediate === "function") {
      window.__dismissNomadeIntroImmediate();
    }
    try {
      if (!window.NomadeCloud) return;
      const sess = await window.NomadeCloud.handleOAuthCallback(callbackUrl);
      if (sess) {
        setAuthMessage(`Sesión iniciada con Google (${sess.user.email}).`, false);
        setTimeout(() => unlockApp(true), 160);
      }
    } catch (err) {
      setAuthMessage(err.message || "No se pudo completar el inicio con Google.", true);
    }
  };

  window.__onGoogleAuthResult = function (raw) {
    try {
      const res = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (res.ok) {
        setAuthMessage(res.message || "Sesión iniciada con Google.", false);
        setTimeout(() => unlockApp(true), 200);
      } else {
        setAuthMessage(res.message || "No se pudo completar el inicio con Google.", true);
      }
    } catch (_) {
      setAuthMessage("Error procesando la respuesta de Google.", true);
    }
  };

  function googleButtonSvg() {
    return `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.3 30.4 0 24 0 14.6 0 6.5 5.4 2.6 13.3l8 6.2C12.5 13.7 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.9 7.2l7.6 5.9c4.4-4.1 7.1-10.1 7.1-17.6z"/><path fill="#FBBC05" d="M10.6 28.5c-.5-1.5-.8-3-.8-4.5s.3-3 .8-4.5l-8-6.2C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.7l8-6.2z"/><path fill="#34A853" d="M24 48c6.4 0 11.9-2.1 15.8-5.8l-7.6-5.9c-2.1 1.4-4.9 2.2-8.2 2.2-6.2 0-11.5-4.2-13.4-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z"/></svg>`;
  }

  function renderAuthGate() {
    const gate = document.getElementById("auth-gate");
    if (!gate || unlocked) return;
    const cloudOn = isCloudMode();
    const isReg = activeMode === "register";
    const isRec = activeMode === "recover";

    gate.innerHTML = `
      <div class="auth-card">
        <div class="auth-brand">
          <div class="auth-logo-badge" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 120 120"><path d="M24 88 L44 40 C48 30 58 30 62 40 L72 74 C76 84 86 84 90 74 L100 32" fill="none" stroke="#F4F4F5" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
          <div>
            <div class="auth-brand-title">NÓMADE</div>
            <div class="auth-brand-sub">Control Personal 360° · Cuenta Privada</div>
          </div>
        </div>

        <div class="auth-tabs" role="tablist">
          <button type="button" class="auth-tab ${activeMode === "login" ? "active" : ""}" data-auth-mode="login">Iniciar sesión</button>
          <button type="button" class="auth-tab ${activeMode === "register" ? "active" : ""}" data-auth-mode="register">Crear cuenta</button>
        </div>

        <h1 class="auth-heading">${isRec ? "Recuperar contraseña" : (isReg ? "Crea tu cuenta privada" : "Bienvenido de vuelta")}</h1>
        <p class="auth-desc">
          ${isRec
            ? "Ingresa tu correo electrónico y te enviaremos un enlace seguro para restablecer tu clave."
            : (isReg
              ? "Cada cuenta cuenta con espacio financiero 100% aislado para Web, Android y iPhone."
              : "Accede con tu correo y contraseña o continúa con tu cuenta de Google (Gmail).")}
        </p>

        <div id="auth-msg" class="auth-msg" style="display:none;"></div>

        <form id="auth-form" class="auth-form" autocomplete="on">
          ${isReg ? `
            <label class="auth-field">
              <span>Nombre completo</span>
              <input id="auth-name" type="text" required minlength="2" placeholder="Ej. Camila Gómez" autocomplete="name" />
            </label>
          ` : ""}

          <label class="auth-field">
            <span>Correo electrónico</span>
            <input id="auth-email" type="email" required placeholder="tu.correo@gmail.com" autocomplete="email" />
          </label>

          ${!isRec ? `
            <label class="auth-field">
              <span>Contraseña ${isReg ? "(mínimo 8 caracteres)" : ""}</span>
              <input id="auth-pass" type="password" required minlength="8" placeholder="••••••••" autocomplete="${isReg ? "new-password" : "current-password"}" />
            </label>
          ` : ""}

          ${isReg ? `
            <label class="auth-field">
              <span>Confirmar contraseña</span>
              <input id="auth-pass2" type="password" required minlength="8" placeholder="••••••••" autocomplete="new-password" />
            </label>
            <label class="auth-consent">
              <input id="auth-privacy" type="checkbox" required />
              <span>Acepto la <button type="button" class="auth-link-inline" id="auth-open-privacy">Política de Privacidad y Términos de Uso</button> (protección de datos personales).</span>
            </label>
          ` : ""}

          <button type="submit" class="auth-submit-btn" id="auth-submit-btn">
            ${isRec ? "Enviar enlace de recuperación" : (isReg ? "Crear mi cuenta" : "Iniciar sesión")}
          </button>
        </form>

        ${!isRec ? `
          <div class="auth-links-row">
            ${!isReg ? `<button type="button" class="auth-link-inline" data-auth-mode="recover">¿Olvidaste tu contraseña?</button>` : `<span></span>`}
          </div>

          <div class="auth-divider"><span>o continúa con Gmail</span></div>

          <button type="button" id="btn-google-signin" class="auth-google-btn">
            ${googleButtonSvg()}
            <span>Continuar con Google</span>
          </button>
        ` : `
          <div class="auth-links-row" style="margin-top:12px;">
            <button type="button" class="auth-link-inline" data-auth-mode="login">← Volver a iniciar sesión</button>
          </div>
        `}

        <div class="auth-foot-note">
          🔒 Datos aislados por usuario (RLS) · Cifrado HTTPS/AES-256 · ${cloudOn ? "Nube sincronizada Web, iOS y Android" : "Modo vista previa local (listo para conectar Supabase en Paso B)"}
        </div>
      </div>
    `;

    gate.querySelectorAll("[data-auth-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeMode = btn.getAttribute("data-auth-mode") || "login";
        renderAuthGate();
      });
    });

    const privBtn = document.getElementById("auth-open-privacy");
    if (privBtn && window.NomadeCloud) {
      privBtn.addEventListener("click", () => window.NomadeCloud.openPrivacyModal());
    }

    document.getElementById("auth-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const submitBtn = document.getElementById("auth-submit-btn");
      const email = document.getElementById("auth-email").value;

      if (submitBtn) submitBtn.disabled = true;
      try {
        if (isRec) {
          if (!cloudOn) {
            setAuthMessage("La recuperación por correo se activa al conectar tu proyecto Supabase (Paso B).", true);
            return;
          }
          const res = await window.NomadeCloud.requestPasswordReset(email);
          setAuthMessage(res.message, false);
          return;
        }

        const pass = document.getElementById("auth-pass").value;
        if (isReg) {
          const fullName = document.getElementById("auth-name").value;
          const pass2 = document.getElementById("auth-pass2").value;
          const accepted = document.getElementById("auth-privacy").checked;
          if (pass !== pass2) {
            setAuthMessage("Las contraseñas no coinciden.", true);
            return;
          }
          if (cloudOn) {
            const res = await window.NomadeCloud.signUp(email, pass, fullName, accepted);
            if (res.needsConfirmation) {
              setAuthMessage(res.message, false);
              activeMode = "login";
              setTimeout(renderAuthGate, 1800);
            } else {
              setAuthMessage("Cuenta creada. Sincronizando tu espacio privado...", false);
              setTimeout(() => unlockApp(true), 180);
            }
          } else {
            const res = await localRegister(email, pass, fullName, accepted);
            if (res.ok) {
              setAuthMessage(res.message, false);
              setTimeout(() => unlockApp(false), 160);
            } else {
              setAuthMessage(res.message, true);
            }
          }
        } else {
          if (cloudOn) {
            await window.NomadeCloud.signIn(email, pass);
            setAuthMessage("Sesión iniciada. Cargando tus registros...", false);
            setTimeout(() => unlockApp(true), 140);
          } else {
            const res = await localLogin(email, pass);
            if (res.ok) {
              setAuthMessage(res.message, false);
              setTimeout(() => unlockApp(false), 140);
            } else {
              setAuthMessage(res.message, true);
            }
          }
        }
      } catch (err) {
        setAuthMessage(err.message || "Error de autenticación.", true);
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    const gBtn = document.getElementById("btn-google-signin");
    if (gBtn) {
      gBtn.addEventListener("click", async () => {
        if (cloudOn) {
          gBtn.disabled = true;
          try {
            await window.NomadeCloud.signInWithGoogle();
          } catch (err) {
            setAuthMessage(err.message, true);
          } finally {
            gBtn.disabled = false;
          }
        } else if (hasNativeAuth()) {
          window.MisGastosNative.requestGoogleSignIn();
        } else {
          setAuthMessage(
            "El botón Continuar con Google (Gmail OAuth) queda activo automáticamente al conectar Supabase.",
            true
          );
        }
      });
    }
  }

  async function bootAuth() {
    const lockBtn = document.getElementById("btn-lock-session");
    if (lockBtn && !lockBtn.dataset.bound) {
      lockBtn.dataset.bound = "1";
      lockBtn.addEventListener("click", async () => {
        if (isCloudMode() && window.NomadeCloud) {
          await window.NomadeCloud.signOut();
        } else {
          sessionStorage.removeItem("nomade_local_uid");
        }
        lockApp();
      });
    }

    // 1. Procesar retorno de Google OAuth en Web (hash #access_token=...)
    if (isCloudMode() && window.location.hash && window.location.hash.includes("access_token=")) {
      try {
        const sess = await window.NomadeCloud.handleOAuthCallback(window.location.hash);
        if (sess) {
          unlockApp(true);
          return;
        }
      } catch (_) {}
    }

    // 2. Si ya hay sesión válida en Supabase, entrar directo y sincronizar registros
    if (isCloudMode() && window.NomadeCloud.getSession()) {
      unlockApp(true);
      return;
    }

    renderAuthGate();
  }

  window.addEventListener("hashchange", async () => {
    if (isCloudMode() && window.location.hash && window.location.hash.includes("access_token=")) {
      try {
        const sess = await window.NomadeCloud.handleOAuthCallback(window.location.hash);
        if (sess) unlockApp(true);
      } catch (err) {
        setAuthMessage(err.message || "Error al iniciar sesión con Google.", true);
      }
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootAuth);
  } else {
    bootAuth();
  }
})();
