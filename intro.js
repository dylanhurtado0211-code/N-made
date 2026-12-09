/* ============================================================================
 * NÓMADE v2.1.0 — Portada de Entrada Cinematográfica (Telón Vertical)
 * Automática (2.2s) con toque para continuar + omisión en callbacks OAuth
 * ============================================================================ */
(function () {
  var el = document.getElementById("nomade-intro");
  if (!el) return;

  var hash = String(window.location.hash || "");
  var isOAuthReturn = hash.indexOf("access_token=") !== -1 || hash.indexOf("error=") !== -1;

  var dismissed = false;
  var autoTimer = null;
  var cleanupTimer = null;

  function removeImmediately() {
    dismissed = true;
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    if (cleanupTimer) { clearTimeout(cleanupTimer); cleanupTimer = null; }
    document.body.classList.remove("intro-active");
    document.body.classList.add("intro-revealed");
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function dismissWithCurtain() {
    if (dismissed) return;
    dismissed = true;
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    el.classList.add("intro-exiting");
    document.body.classList.remove("intro-active");
    document.body.classList.add("intro-revealed");

    var cleaned = false;
    function finish() {
      if (cleaned) return;
      cleaned = true;
      if (cleanupTimer) { clearTimeout(cleanupTimer); cleanupTimer = null; }
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }

    el.addEventListener("transitionend", function (ev) {
      if (ev.target === el) finish();
    });
    cleanupTimer = setTimeout(finish, 900);
  }

  window.__dismissNomadeIntroImmediate = removeImmediately;
  window.__dismissNomadeIntro = dismissWithCurtain;

  if (isOAuthReturn) {
    removeImmediately();
    return;
  }

  document.body.classList.add("intro-active");

  var prefersReduced = Boolean(
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  el.addEventListener("click", dismissWithCurtain);
  document.addEventListener("keydown", function onKey(ev) {
    if (dismissed) {
      document.removeEventListener("keydown", onKey);
      return;
    }
    if (ev.key === "Enter" || ev.key === " " || ev.key === "Escape") {
      document.removeEventListener("keydown", onKey);
      dismissWithCurtain();
    }
  });

  autoTimer = setTimeout(dismissWithCurtain, prefersReduced ? 650 : 2250);
})();
