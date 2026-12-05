/* ============================================================================
 * NÓMADE v2.0.0 — Configuración Comercial Centralizada (Web, iOS PWA y Android)
 * ============================================================================
 * Paso B: completa únicamente `url` y `anonKey` (clave pública) de tu proyecto Supabase.
 * NUNCA escribas aquí la clave privada `service_role`.
 */
window.NOMADE_CONFIG = {
  appVersion: "2.0.0",
  privacyVersion: "2026-12-05",
  termsVersion: "2026-12-05",
  androidOAuthRedirect: "com.misgastos.finanzas://auth-callback",
  supabase: {
    url: "https://cfjxwbwlmuwmwqiazubx.supabase.co",
    anonKey: "sb_publishable_C5_1FR7EQYmfG41DQZJzfQ_AIvw-ZBe"
  },
  /* Configuración de monetización lista (pasarela de pagos desactivada por ahora) */
  billing: {
    enabled: false,
    enforceLimits: false,
    provider: "none", // Futuro: "wompi" | "mercadopago" | "stripe"
    checkoutUrl: "",
    currency: "COP",
    monthlyPriceCop: 14900,
    yearlyPriceCop: 129000,
    plans: {
      free: {
        label: "Plan Gratis",
        badge: "Gratis",
        maxCreditCards: 2,
        maxBudgetsPerMonth: 6,
        allowAnnualReport: true,
        allowAmortization: true,
        allowSmartCapture: true,
        allowMultiDeviceSync: true
      },
      pro: {
        label: "Plan Pro",
        badge: "Pro",
        maxCreditCards: 999,
        maxBudgetsPerMonth: 999,
        allowAnnualReport: true,
        allowAmortization: true,
        allowSmartCapture: true,
        allowMultiDeviceSync: true
      },
      lifetime: {
        label: "Plan Vitalicio",
        badge: "Vitalicio",
        maxCreditCards: 999,
        maxBudgetsPerMonth: 999,
        allowAnnualReport: true,
        allowAmortization: true,
        allowSmartCapture: true,
        allowMultiDeviceSync: true
      }
    }
  }
};
