/* MisGastos — Controlador Principal de Interfaz, Navegación y 10 Módulos Financieros */
(function () {
  const D = window.MisGastosData;
  const C = window.MisGastosCharts;
  const { ICONS } = C;

  const LIFE_OS_ROUTES = [
    { id: "pulso360", label: "Pulso 360°", eyebrow: "Dashboard General", pillar: "pulso" },
    { id: "tasks", label: "Tareas", eyebrow: "Enfoque Diario y Agenda", pillar: "tasks" },
    { id: "habits", label: "Hábitos", eyebrow: "Constancia Diaria", pillar: "tasks" },
    { id: "fit-calendar", label: "Calendario de Entrenos", eyebrow: "Vida Fitness", pillar: "fitness" },
    { id: "fit-workouts", label: "Mis Entrenos y Grupos", eyebrow: "Vida Fitness", pillar: "fitness" }
  ];

  const NAV_ITEMS = [
    { id: "dashboard", label: "Dashboard", eyebrow: "Panel Principal", icon: ICONS.dashboard },
    { id: "expenses", label: "Gastos", eyebrow: "Movimientos", icon: ICONS.expenses },
    { id: "budgets", label: "Presupuestos", eyebrow: "Planificación", icon: ICONS.budgets },
    { id: "annual", label: "Anual", eyebrow: "Reporte", icon: ICONS.annual },
    { id: "debts", label: "Deudas", eyebrow: "Obligaciones", icon: ICONS.debts },
    { id: "cards", label: "Tarjetas", eyebrow: "Estrategia de Plazo Máximo", icon: ICONS.cards },
    { id: "categories", label: "Categorías", eyebrow: "Organización", icon: ICONS.categories },
    { id: "savings", label: "Ahorros", eyebrow: "Patrimonio", icon: ICONS.savings },
    { id: "income", label: "Ingresos", eyebrow: "Entradas", icon: ICONS.income },
    { id: "tracking", label: "Seguimiento", eyebrow: "Google Wallet y Bancos", icon: ICONS.radar }
  ];

  let db = D.loadDB();
  const initialMonth =
    (db.expenses && db.expenses.length > 0
      ? [...db.expenses].sort((a, b) => b.date.localeCompare(a.date))[0].date.slice(0, 7)
      : D.getCurrentMonthISO());
  let state = {
    route: "pulso360",
    openPillars: { tasks: true, fitness: true, finance: true },
    month: initialMonth,
    year: Number(initialMonth.slice(0, 4)),
    drawerOpen: false,
    viewMode: db.settings.viewMode || (window.innerWidth >= 900 ? "desktop" : "mobile"),
    modal: null,
    expenseSearch: "",
    expenseCategoryFilter: "all",
    expenseMethodFilter: "all",
    expenseCardFilter: "all",
    expenseDateFrom: "",
    expenseDateTo: "",
    expandedAmortDebtIds: {},
    debtStrategyMode: "avalanche",
    debtExtraMonthly: 300000,
    globalSearchQuery: "",
    dashTrendRange: 6,
    dashTrendMetric: "gastos",
    cardSimDay: new Date().getDate(),
    cardSimAmount: 2500000,
    cardSimRate: null,
    cardGuideOpen: false
  };

  function getEffectiveSimRate() {
    if (state.cardSimRate !== null && Number.isFinite(Number(state.cardSimRate))) {
      return Number(state.cardSimRate);
    }
    const rates = (db.savingsAccounts || [])
      .map((a) => Number(a.annualRate || 0))
      .filter((r) => Number.isFinite(r) && r > 0);
    return rates.length ? Math.max(...rates) : 11;
  }

  function formatJsDateShort(dt) {
    if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) return "";
    return `${dt.getDate()} ${C.SHORT_MONTHS[dt.getMonth()] || ""}`;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmt(val) {
    return D.formatMoney(val, db.settings.currency);
  }

  function formatMonthLabel(ym) {
    const [y, m] = ym.split("-").map(Number);
    const dt = new Date(y, m - 1, 1);
    return dt.toLocaleDateString("es-CO", { month: "long", year: "numeric" });
  }

  function formatDateShort(iso) {
    if (!iso) return "";
    const dt = new Date(iso + "T00:00:00");
    return dt.toLocaleDateString("es-CO", { day: "numeric", month: "short" });
  }

  function showToast(msg) {
    const wrap = document.getElementById("toast-container");
    if (!wrap) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 2600);
  }

  function showUndoToast(msg, onUndo) {
    const wrap = document.getElementById("toast-container");
    if (!wrap) return;
    const el = document.createElement("div");
    el.className = "toast";
    const span = document.createElement("span");
    span.textContent = msg;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "toast-undo-btn";
    btn.textContent = "Deshacer";
    let undone = false;
    const timer = setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 5200);
    btn.addEventListener("click", () => {
      if (undone) return;
      undone = true;
      clearTimeout(timer);
      if (el.parentNode) el.parentNode.removeChild(el);
      if (typeof onUndo === "function") onUndo();
      showToast("Acción deshecha y restaurada");
    });
    el.appendChild(span);
    el.appendChild(btn);
    wrap.appendChild(el);
  }

  function openConfirmModal({ title, body, confirmLabel, onConfirm }) {
    state.modal = {
      type: "confirm",
      data: {
        title: title || "Confirmar eliminación",
        body: body || "¿Estás seguro de realizar esta acción?",
        confirmLabel: confirmLabel || "Sí, eliminar",
        onConfirm
      }
    };
    renderModal();
  }

  function applyTheme() {
    const isDark = db.settings.theme !== "light";
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", isDark ? "#09090B" : "#F1F1F3");
    const btnTheme = document.getElementById("btn-quick-theme");
    if (btnTheme) {
      btnTheme.innerHTML = isDark
        ? '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>'
        : '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
    }
    D.NativeBridge.syncTheme(isDark);
  }

  function persist(opts) {
    D.saveDB(db, opts);
  }

  // Generación dinámica de bandeja de recordatorios y alertas reales
  function buildNotificationsList() {
    const items = [];
    const curMonth = state.month;

    if (db.settings.enableCardAlerts) {
      db.creditCards.forEach((card) => {
        const cyc = D.calcCardCycle(card, new Date());
        if (cyc.daysUntilPayment >= 0 && cyc.daysUntilPayment <= 7) {
          items.push({
            id: `card-due-${card.id}-${curMonth}`,
            kind: "alert",
            badge: "Pago próximo",
            badgeClass: "badge-warning",
            title: `${card.name} (${card.bank}) vence en ${cyc.daysUntilPayment} día(s)`,
            body: `Fecha límite día ${card.paymentDay}. Paga el total para mantener 0% de intereses.`
          });
        }
        if (cyc.isOptimalToday) {
          items.push({
            id: `card-opt-${card.id}-${curMonth}`,
            kind: "strategy",
            badge: "Estrategia 45 días",
            badgeClass: "badge-success",
            title: `Ventana óptima activa en ${card.name}`,
            body: `Ya pasó tu corte del día ${card.cutoffDay}. Comprando hoy obtienes ${cyc.freeDaysToday} días sin intereses.`
          });
        }
      });
    }

    // Presupuestos cerca o sobre el límite
    const monthBudgets = getEnrichedBudgets(curMonth);
    monthBudgets.forEach((b) => {
      if (b.pct >= 80) {
        items.push({
          id: `budget-warn-${b.id}-${curMonth}`,
          kind: "budget",
          badge: b.pct > 100 ? "Excedido" : "Cerca del límite",
          badgeClass: b.pct > 100 ? "badge-danger" : "badge-warning",
          title: `Presupuesto de ${b.categoryName}: ${b.pct.toFixed(0)}% usado`,
          body: b.pct > 100
            ? `Has superado el límite de ${fmt(b.amount)} por ${fmt(b.spent - b.amount)}.`
            : `Te quedan disponibles ${fmt(b.remaining)} de ${fmt(b.amount)}.`
        });
      }
    });

    if (db.settings.enableFinancialTips) {
      D.FINANCIAL_TIPS.forEach((t, idx) => {
        items.push({
          id: `tip-${idx}`,
          kind: t.kind,
          badge: t.kind === "motivation" ? "Motivación" : "Educación financiera",
          badgeClass: "badge-primary",
          title: t.title,
          body: t.body
        });
      });
    }

    const readSet = new Set(db.readNotificationIds || []);
    return items.map((it) => ({ ...it, unread: !readSet.has(it.id) }));
  }

  function getCategoryById(id) {
    return db.categories.find((c) => Number(c.id) === Number(id)) || {
      id: 0,
      name: "Sin categoría",
      color: "#64748b",
      parentId: null
    };
  }

  function getRootCategory(catId) {
    const c = getCategoryById(catId);
    if (c.parentId) return getCategoryById(c.parentId);
    return c;
  }

  function getMonthExpenses(ym) {
    return db.expenses
      .filter((e) => e.date && e.date.startsWith(ym))
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  }

  function getEnrichedBudgets(ym) {
    const monthExp = getMonthExpenses(ym);
    return db.budgets
      .filter((b) => b.month === ym)
      .map((b) => {
        const cat = getCategoryById(b.categoryId);
        const treeIds = D.getCategoryTreeIds(db.categories, b.categoryId);
        const spent = monthExp
          .filter((e) => treeIds.has(Number(e.categoryId)))
          .reduce((acc, e) => acc + Number(e.personalAmount ?? e.amount), 0);
        const remaining = Math.max(0, b.amount - spent);
        const pct = b.amount > 0 ? (spent / b.amount) * 100 : 0;
        return {
          ...b,
          categoryName: cat.name,
          categoryColor: cat.color,
          spent,
          remaining,
          pct
        };
      });
  }

  // Deduplica gastos si el usuario presupuestó tanto categoría padre como subcategoría (evita doble conteo)
  function getDeduplicatedBudgetSpent(ym, budgetsList) {
    const budgets = budgetsList || getEnrichedBudgets(ym);
    if (budgets.length === 0) return 0;
    const monthExp = getMonthExpenses(ym);
    const coveredIds = new Set();
    budgets.forEach((b) => {
      const treeIds = D.getCategoryTreeIds(db.categories, b.categoryId);
      monthExp.forEach((e) => {
        if (treeIds.has(Number(e.categoryId))) coveredIds.add(e.id);
      });
    });
    return monthExp
      .filter((e) => coveredIds.has(e.id))
      .reduce((acc, e) => acc + Number(e.personalAmount ?? e.amount), 0);
  }

  // Hook global para el botón físico "Atrás" de Android (MainActivity.kt)
  window.__handleAndroidBack = function () {
    const privOverlay = document.getElementById("privacy-legal-overlay");
    if (privOverlay) {
      privOverlay.remove();
      return true;
    }
    const cloudBackdrop = document.getElementById("cloud-modal-backdrop");
    if (cloudBackdrop) {
      const root = document.getElementById("modal-root");
      if (root) root.innerHTML = "";
      return true;
    }
    if (state.modal) {
      state.modal = null;
      renderModal();
      return true;
    }
    if (state.drawerOpen) {
      state.drawerOpen = false;
      renderShellState();
      return true;
    }
    if (state.route !== "pulso360") {
      navigate("pulso360");
      return true;
    }
    return false;
  };

  // Hooks nativos sin permisos restringidos: Compartir → Nómade y accesos directos del ícono
  window.__onSharedTransactionText = function (rawJson) {
    try {
      const payload = typeof rawJson === "string" ? JSON.parse(rawJson) : rawJson;
      if (payload && (payload.body || payload.title)) {
        state.route = "tracking";
        runAutoCaptureSimulation("auto", payload.title || "", payload.body || "");
      }
    } catch (_) {}
  };

  window.__onShortcutAction = function (actionName) {
    if (actionName === "tracking") {
      navigate("tracking");
    } else if (actionName === "new_expense") {
      state.modal = { type: "expense", data: {} };
      renderModal();
    }
  };

  function getRoutePillar(routeId) {
    const loRoute = LIFE_OS_ROUTES.find((r) => r.id === routeId);
    if (loRoute) return loRoute.pillar;
    return "finance";
  }

  function navigate(routeId) {
    state.route = routeId;
    const p = getRoutePillar(routeId);
    if (p && p !== "pulso" && state.openPillars) {
      state.openPillars[p] = true;
    }
    state.drawerOpen = false;
    D.NativeBridge.haptic("light");
    renderAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderPeriodPicker() {
    return `
      <div class="period-picker">
        <button type="button" data-action="prev-month" aria-label="Mes anterior">${ICONS.chevLeft}</button>
        <span class="period-label">${esc(formatMonthLabel(state.month))}</span>
        <button type="button" data-action="next-month" aria-label="Mes siguiente">${ICONS.chevRight}</button>
      </div>
    `;
  }

  // ==================== 1. DASHBOARD (PANEL PRINCIPAL DINÁMICO) ====================
  function renderDashboardView() {
    const curExp = getMonthExpenses(state.month);
    const prevMonth = D.shiftMonthISO(state.month, -1);
    const prevExp = getMonthExpenses(prevMonth);

    const totalMonth = curExp.reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);
    const totalPrevMonth = prevExp.reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);

    const [yr, mo] = state.month.split("-").map(Number);
    const totalDaysInMonth = D.daysInMonth(yr, mo - 1);
    const isCurrentRealMonth = state.month === D.getCurrentMonthISO();
    const elapsedDays = isCurrentRealMonth ? Math.max(1, Math.min(totalDaysInMonth, new Date().getDate())) : totalDaysInMonth;
    const avgDaily = totalMonth / elapsedDays;
    const projectedMonthClose = isCurrentRealMonth ? avgDaily * totalDaysInMonth : totalMonth;

    // Agrupar por categoría raíz
    const catTotalsMap = new Map();
    curExp.forEach((e) => {
      const root = getRootCategory(e.categoryId);
      const prev = catTotalsMap.get(root.id) || { id: root.id, name: root.name, color: root.color, total: 0 };
      prev.total += Number(e.personalAmount ?? e.amount);
      catTotalsMap.set(root.id, prev);
    });
    const catBreakdown = Array.from(catTotalsMap.values()).sort((a, b) => b.total - a.total);
    const topCat = catBreakdown[0] || null;

    // Presupuestos del mes (sin doble conteo padre + subcategoría)
    const budgets = getEnrichedBudgets(state.month);
    const totalBudgeted = budgets.reduce((s, b) => s + b.amount, 0);
    const totalBudgetSpent = getDeduplicatedBudgetSpent(state.month, budgets);
    const budgetPct = totalBudgeted > 0 ? Math.min(100, (totalBudgetSpent / totalBudgeted) * 100) : 0;
    const nw = D.calcNetWorthAndHealth(db, state.month);
    const recurringList = (db.recurringItems || []).filter((r) => r.active !== false);
    const recurringExpTotal = recurringList.filter((r) => r.kind !== "income").reduce((s, r) => s + Number(r.amount || 0), 0);
    const healthDashOffset = (201 - (201 * nw.healthScore) / 100).toFixed(1);
    const healthStroke = nw.healthClass === "ok" ? "var(--strat-ok)" : (nw.healthClass === "warn" ? "var(--strat-warn)" : "var(--strat-bad)");

    // Series últimos 12 meses (soporta 3M / 6M / 12M + Gastos / Ingresos / Balance)
    const twelveMonths = [];
    for (let i = 11; i >= 0; i--) {
      const ym = D.shiftMonthISO(state.month, -i);
      const mExp = getMonthExpenses(ym).reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);
      const mInc = db.incomeEntries
        .filter((en) => en.date && en.date.startsWith(ym))
        .reduce((s, en) => s + Number(en.amount), 0);
      twelveMonths.push({
        month: ym,
        total: mExp,
        ingresos: mInc,
        gastos: mExp,
        balance: mInc - mExp
      });
    }
    const trendRange = [3, 6, 12].includes(Number(state.dashTrendRange)) ? Number(state.dashTrendRange) : 6;
    const trendSeries = twelveMonths.slice(-trendRange);
    const sixMonths = twelveMonths.slice(-6);

    // Serie diaria acumulada (Ritmo Diario vs Presupuesto)
    const dailyMap = new Array(totalDaysInMonth + 1).fill(0);
    curExp.forEach((e) => {
      const d = Number(String(e.date || "").slice(8, 10));
      if (d >= 1 && d <= totalDaysInMonth) {
        dailyMap[d] += Number(e.personalAmount ?? e.amount);
      }
    });
    const dailyPts = [];
    let runningCum = 0;
    for (let d = 1; d <= elapsedDays; d++) {
      runningCum += dailyMap[d];
      dailyPts.push({ day: d, daySpend: dailyMap[d], cum: runningCum });
    }
    const burnTarget = totalBudgeted > 0 ? totalBudgeted : (totalPrevMonth > 0 ? totalPrevMonth : Math.max(totalMonth, 1));
    const idealAtElapsed = (burnTarget / totalDaysInMonth) * elapsedDays;
    const burnOnTrack = runningCum <= idealAtElapsed * 1.05;

    const currentBalanceObj = twelveMonths[twelveMonths.length - 1];
    const hasSurplus = currentBalanceObj.balance >= 0;
    const savingsRatePct = currentBalanceObj.ingresos > 0
      ? ((currentBalanceObj.balance / currentBalanceObj.ingresos) * 100).toFixed(1)
      : null;
    const totalSavings = db.savingsAccounts.reduce((s, a) => s + Number(a.balance), 0);

    const remainingDebt = db.debts.reduce((sum, d) => {
      const st = D.calcDebtProgress(d, db.debtPayments.filter((p) => Number(p.debtId) === Number(d.id)));
      return sum + st.remainingBalance;
    }, 0);

    const diffVsPrev = totalMonth - totalPrevMonth;
    const diffPct = totalPrevMonth > 0 ? ((Math.abs(diffVsPrev) / totalPrevMonth) * 100).toFixed(1) : null;
    const diffLabel = totalPrevMonth > 0
      ? `${diffVsPrev <= 0 ? "▼" : "▲"} ${diffPct}% vs. mes anterior (${fmt(totalPrevMonth)})`
      : "Sin gastos el mes anterior";

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Panel Principal</p>
          <h1 class="page-title">Dashboard</h1>
        </div>
        <div class="header-controls">
          ${renderPeriodPicker()}
          <button type="button" class="btn btn-primary" data-action="open-expense-modal">${ICONS.plus} Nuevo Gasto</button>
        </div>
      </div>

      <!-- Panel Monolítico Principal: Diseño Arquitectónico Negro y Grises -->
      <div class="mono-hero">
        <div class="mono-hero-top">
          <div>
            <div class="mono-hero-eyebrow">Flujo del Mes · Gastos Personales</div>
            <div class="mono-hero-amount tabular">${fmt(totalMonth)}</div>
            <div class="mono-hero-meta">${esc(diffLabel)}</div>
          </div>
          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;">
            <span class="mono-hero-pill ${hasSurplus ? "surplus" : "deficit"}">
              ${hasSurplus ? `▲ Superávit +${fmt(currentBalanceObj.balance)}` : `▼ Déficit −${fmt(Math.abs(currentBalanceObj.balance))}`}
            </span>
            ${savingsRatePct !== null ? `<span style="font-size:11px;color:var(--hero-muted);">Tasa de ahorro: ${savingsRatePct}%</span>` : ""}
          </div>
        </div>

        <div class="mono-hero-strip">
          <div class="mono-hero-cell">
            <div class="mono-hero-cell-label">Ingresos del Mes</div>
            <div class="mono-hero-cell-val tabular">${fmt(currentBalanceObj.ingresos)}</div>
            <div class="mono-hero-cell-sub">Recibido</div>
          </div>
          <div class="mono-hero-cell">
            <div class="mono-hero-cell-label">Patrimonio Ahorros</div>
            <div class="mono-hero-cell-val tabular">${fmt(totalSavings)}</div>
            <div class="mono-hero-cell-sub">${db.savingsAccounts.length} cuentas activas</div>
          </div>
          <div class="mono-hero-cell">
            <div class="mono-hero-cell-label">${totalBudgeted > 0 ? "Presupuesto Mensual" : "Proyección de Cierre"}</div>
            <div class="mono-hero-cell-val tabular">${totalBudgeted > 0 ? fmt(totalBudgetSpent) : fmt(projectedMonthClose)}</div>
            <div class="mono-hero-cell-sub">
              ${totalBudgeted > 0
                ? (totalBudgetSpent > totalBudgeted
                    ? `Excedido por ${fmt(totalBudgetSpent - totalBudgeted)}`
                    : `${(100 - budgetPct).toFixed(0)}% libre de ${fmt(totalBudgeted)}`)
                : `Ritmo actual a ${totalDaysInMonth} días`}
            </div>
            ${totalBudgeted > 0 ? `<div class="mono-hero-bar"><div class="mono-hero-bar-fill" style="width:${budgetPct.toFixed(1)}%;"></div></div>` : ""}
          </div>
        </div>
      </div>

      <!-- Patrimonio Neto + Puntaje de Salud Financiera (0–100) -->
      <div class="nw-health-grid">
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
            <div>
              <div class="kpi-label">Patrimonio Neto Estimado</div>
              <div class="tabular" style="font-size:24px;font-weight:800;margin-top:4px;color:${nw.netWorth >= 0 ? "var(--text)" : "var(--danger)"};">${nw.netWorth < 0 ? "−" : ""}${fmt(Math.abs(nw.netWorth))}</div>
              <div class="card-caption">Ahorros − Deudas vigentes − Saldo tarjetas del mes</div>
            </div>
            <span class="strat-badge ${nw.netWorth >= 0 ? "ok" : "warn"}">${nw.netWorth >= 0 ? "Positivo" : "En recuperación"}</span>
          </div>
          <div class="nw-mini-grid">
            <div class="nw-mini-cell">
              <div class="nw-mini-label">Activos (Ahorros)</div>
              <div class="nw-mini-val tabular text-success">${fmt(nw.assets)}</div>
            </div>
            <div class="nw-mini-cell">
              <div class="nw-mini-label">Deudas Vigentes</div>
              <div class="nw-mini-val tabular ${nw.debtLiabilities > 0 ? "text-danger" : ""}">${nw.debtLiabilities > 0 ? "−" : ""}${fmt(nw.debtLiabilities)}</div>
            </div>
            <div class="nw-mini-cell">
              <div class="nw-mini-label">Tarjetas (Mes)</div>
              <div class="nw-mini-val tabular ${nw.cardLiabilities > 0 ? "text-warning" : ""}">${nw.cardLiabilities > 0 ? "−" : ""}${fmt(nw.cardLiabilities)}</div>
            </div>
          </div>
        </div>

        <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span class="kpi-label">Salud Financiera</span>
            <span class="strat-badge ${nw.healthClass}">${nw.healthLabel} · ${nw.healthScore}/100</span>
          </div>
          <div class="health-row">
            <svg width="74" height="74" viewBox="0 0 80 80" style="flex-shrink:0;" aria-label="Puntaje de salud financiera ${nw.healthScore} de 100">
              <circle cx="40" cy="40" r="32" fill="none" stroke="var(--border)" stroke-width="8" />
              <circle cx="40" cy="40" r="32" fill="none" stroke="${healthStroke}" stroke-width="8" stroke-linecap="round" stroke-dasharray="201" stroke-dashoffset="${healthDashOffset}" transform="rotate(-90 40 40)" />
              <text x="40" y="45" text-anchor="middle" fill="var(--text)" font-size="18" font-weight="800">${nw.healthScore}</text>
            </svg>
            <div class="health-bars">
              <div class="health-bar-line"><span class="text-muted">Tasa ahorro</span><strong class="tabular">${nw.savingsPts}/35</strong></div>
              <div class="health-bar-line"><span class="text-muted">Presupuestos</span><strong class="tabular">${nw.budgetPts}/35</strong></div>
              <div class="health-bar-line"><span class="text-muted">Endeudamiento</span><strong class="tabular">${nw.debtPts}/30</strong></div>
            </div>
          </div>
          <div class="card-caption" style="margin:0;">Evaluación automática con tus cifras reales del mes.</div>
        </div>
      </div>

      <!-- Compromisos Fijos y Suscripciones Recurrentes (1 toque) -->
      <div class="card" style="margin-bottom:12px;">
        <div class="card-header" style="flex-wrap:wrap;gap:8px;">
          <div>
            <h3 class="card-title">Compromisos Fijos y Suscripciones</h3>
            <p class="card-caption">${recurringList.length > 0 ? `Fijos mensuales: ${fmt(recurringExpTotal)} · Registra en 1 toque cada mes` : "Agrega arriendo, internet, streaming o salario una sola vez"}</p>
          </div>
          <button type="button" class="btn btn-outline btn-sm" data-action="open-recurring-modal">${ICONS.plus} Nuevo recurrente</button>
        </div>
        ${recurringList.length === 0 ? `
          <div style="font-size:12.5px;color:var(--text-muted);padding:4px 0 2px;">Aún no tienes pagos o ingresos fijos programados. Crea uno para registrar tus meses en 1 toque.</div>
        ` : `
          <div class="list-divide">
            ${recurringList.map((r) => {
              const applied = r.lastAppliedMonth === state.month;
              const isInc = r.kind === "income";
              return `
                <div class="item-row" style="padding:8px 0;">
                  <div style="min-width:0;">
                    <p class="item-title">${esc(r.name)} <span class="badge badge-neutral" style="margin-left:4px;">Día ${Number(r.dayOfMonth || 1)}</span></p>
                    <p class="item-sub">${isInc ? "Ingreso fijo mensual" : (r.paymentMethod === "card" ? "Gasto fijo · Tarjeta" : "Gasto fijo · Efectivo")}</p>
                  </div>
                  <div class="item-right" style="gap:6px;">
                    <span class="tabular ${isInc ? "amount-income" : "amount-expense"}">${isInc ? "+" : ""}${fmt(r.amount)}</span>
                    <button type="button" class="btn ${applied ? "btn-outline" : "btn-primary"} btn-sm" data-action="apply-recurring" data-id="${r.id}" ${applied ? "disabled" : ""}>
                      ${applied ? "✓ Registrado" : "+ Registrar"}
                    </button>
                    <button type="button" class="btn btn-ghost btn-icon" style="width:28px;height:28px;min-height:28px;" data-action="edit-recurring" data-id="${r.id}" aria-label="Editar recurrente">${ICONS.edit}</button>
                    <button type="button" class="btn btn-ghost btn-icon text-danger" style="width:28px;height:28px;min-height:28px;" data-action="delete-recurring" data-id="${r.id}" aria-label="Eliminar recurrente">${ICONS.trash}</button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `}
      </div>

      ${(() => {
        const st = D.NativeBridge.getAutoCaptureStatus(db);
        const recordedCount = (st.logs || []).filter((l) => l.status === "recorded").length;
        return `
          <div class="track-banner-mini">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              <span class="track-dot live"></span>
              <div style="min-width:0;">
                <div style="font-size:12.5px;font-weight:700;color:var(--text);">
                  Captura rápida · Google Wallet y Bancos
                </div>
                <div style="font-size:11px;color:var(--text-muted);">
                  Comparte o pega alertas/comprobantes para registrar al instante · ${recordedCount} ${recordedCount === 1 ? "captura" : "capturas"}
                </div>
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" data-action="paste-clipboard-capture">${ICONS.zap} Pegar alerta</button>
              <button type="button" class="btn btn-outline btn-sm" data-nav="tracking">Abrir →</button>
            </div>
          </div>
        `;
      })()}

      <div class="grid-kpis">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Promedio Diario</span>
            <span class="kpi-icon">${ICONS.annual}</span>
          </div>
          <div class="kpi-value tabular">${fmt(avgDaily)}</div>
          <div class="kpi-meta">${elapsedDays} días del mes</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Cat. Principal</span>
            <span class="kpi-icon">${ICONS.categories}</span>
          </div>
          <div class="kpi-value" style="font-size:16px;">${topCat ? esc(topCat.name) : "N/A"}</div>
          <div class="kpi-meta tabular" style="color:var(--text-secondary);font-weight:700;">${topCat ? fmt(topCat.total) : fmt(0)}</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Transacciones</span>
            <span class="kpi-icon">${ICONS.expenses}</span>
          </div>
          <div class="kpi-value tabular">${curExp.length}</div>
          <div class="kpi-meta">Gastos registrados</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Saldo Deudas</span>
            <span class="kpi-icon">${ICONS.debts}</span>
          </div>
          <div class="kpi-value tabular">${fmt(remainingDebt)}</div>
          <div class="kpi-meta">${db.debts.length} ${db.debts.length === 1 ? "préstamo activo" : "préstamos activos"}</div>
        </div>
      </div>

      <!-- Fila 1 de Gráficas Dinámicas -->
      <div class="grid-charts">
        <div class="card">
          <div class="card-header" style="flex-wrap:wrap;gap:8px;">
            <div>
              <h3 class="card-title">Tendencia Dinámica de Flujo</h3>
              <p class="card-caption">Toca un punto para inspeccionar o cambiar de mes</p>
            </div>
            <div class="chart-controls-row">
              <div class="seg-group" role="group" aria-label="Métrica de tendencia">
                <button type="button" class="seg-btn ${state.dashTrendMetric === "gastos" ? "active" : ""}" data-action="dash-metric" data-val="gastos">Gastos</button>
                <button type="button" class="seg-btn ${state.dashTrendMetric === "ingresos" ? "active" : ""}" data-action="dash-metric" data-val="ingresos">Ingresos</button>
                <button type="button" class="seg-btn ${state.dashTrendMetric === "balance" ? "active" : ""}" data-action="dash-metric" data-val="balance">Balance</button>
              </div>
              <div class="seg-group" role="group" aria-label="Rango de meses">
                <button type="button" class="seg-btn ${trendRange === 3 ? "active" : ""}" data-action="dash-range" data-val="3">3M</button>
                <button type="button" class="seg-btn ${trendRange === 6 ? "active" : ""}" data-action="dash-range" data-val="6">6M</button>
                <button type="button" class="seg-btn ${trendRange === 12 ? "active" : ""}" data-action="dash-range" data-val="12">12M</button>
              </div>
            </div>
          </div>
          ${C.renderDynamicTrendChart(trendSeries, { metric: state.dashTrendMetric, activeMonth: state.month, fmt })}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Distribución Interactiva</h3>
              <p class="card-caption">Toca o pasa el cursor por cada categoría</p>
            </div>
            <span id="dash-donut-badge" class="strat-badge mono">Todas</span>
          </div>
          ${C.renderInteractiveCategoryDonut(catBreakdown, fmt)}
        </div>
      </div>

      <!-- Fila 2 de Gráficas Dinámicas -->
      <div class="grid-2" style="margin-bottom:12px;">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Ritmo Diario Acumulado</h3>
              <p class="card-caption">${totalBudgeted > 0 ? "Línea sólida = gasto real · Punteada = presupuesto" : "Curva diaria acumulada vs ritmo objetivo"}</p>
            </div>
            ${runningCum > 0 ? `<span class="strat-badge ${burnOnTrack ? "ok" : "warn"}">${burnOnTrack ? "▼ Ritmo saludable" : "▲ Ritmo acelerado"}</span>` : ""}
          </div>
          ${C.renderDailyBurnRateChart(dailyPts, totalBudgeted > 0 ? totalBudgeted : burnTarget, totalDaysInMonth, fmt)}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Ingresos vs. Gastos</h3>
              <p class="card-caption">Toca cada mes para ver superávit y % ahorro</p>
            </div>
            <span class="badge ${hasSurplus ? "badge-success" : "badge-danger"}">
              ${hasSurplus ? "▲ Superávit este mes" : "▼ Déficit este mes"}
            </span>
          </div>
          ${C.renderInteractiveIncomeVsExpenseBars(sixMonths, fmt)}
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Presupuestos del Mes</h3>
              <p class="card-caption">${budgets.length} activos</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-nav="budgets">Ver todos →</button>
          </div>
          ${budgets.length === 0 ? `<div class="empty-state"><p>Sin presupuestos configurados.</p><button class="btn btn-outline btn-sm" data-nav="budgets">Configurar</button></div>` : `
            <div class="stack">
              ${budgets.slice(0, 4).map((b) => `
                <div>
                  <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:5px;">
                    <span style="font-weight:600;">${esc(b.categoryName)}</span>
                    <span class="tabular" style="color:var(--text-secondary);">${fmt(b.spent)} / ${fmt(b.amount)}</span>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill" style="width:${Math.min(100, b.pct).toFixed(1)}%;background:${b.pct > 100 ? "var(--text-muted)" : "var(--accent)"};"></div>
                  </div>
                </div>
              `).join("")}
            </div>
          `}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Últimos Gastos</h3>
              <p class="card-caption">Movimientos recientes del mes</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-nav="expenses">Ver todos →</button>
          </div>
          ${curExp.length === 0 ? `<div class="empty-state"><p>No hay gastos en este mes.</p></div>` : `
            <div class="list-divide">
              ${curExp.slice(0, 5).map((e) => {
                const cat = getCategoryById(e.categoryId);
                const autoBadge = e.sourceTag ? ` <span class="auto-tag">${ICONS.zap} ${esc(e.sourceTag)}</span>` : "";
                return `
                  <div class="item-row">
                    <div class="item-left">
                      <span class="cat-dot">${esc(cat.name.slice(0, 2).toUpperCase())}</span>
                      <div style="min-width:0;">
                        <p class="item-title">${esc(e.description)}${autoBadge}</p>
                        <p class="item-sub">${esc(cat.name)} · ${formatDateShort(e.date)} · ${e.paymentMethod === "card" ? `Tarjeta ${esc(e.bank || "")}` : "Efectivo"}</p>
                      </div>
                    </div>
                    <div class="item-right">
                      <span class="amount-expense tabular">${fmt(e.personalAmount ?? e.amount)}</span>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          `}
        </div>
      </div>
    `;
  }

  // ==================== 2. GASTOS ====================
  function renderExpensesView() {
    const allMonth = getMonthExpenses(state.month);
    const hasCustomDateRange = Boolean(state.expenseDateFrom || state.expenseDateTo);
    const sourceList = hasCustomDateRange
      ? [...db.expenses].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || b.id - a.id)
      : allMonth;

    const filtered = sourceList.filter((e) => {
      if (state.expenseDateFrom && String(e.date || "") < state.expenseDateFrom) return false;
      if (state.expenseDateTo && String(e.date || "") > state.expenseDateTo) return false;
      if (state.expenseSearch) {
        const q = state.expenseSearch.toLowerCase();
        const cat = getCategoryById(e.categoryId);
        const bank = String(e.bank || "").toLowerCase();
        if (!String(e.description || "").toLowerCase().includes(q) && !cat.name.toLowerCase().includes(q) && !bank.includes(q)) return false;
      }
      if (state.expenseCategoryFilter !== "all") {
        const treeIds = D.getCategoryTreeIds(db.categories, Number(state.expenseCategoryFilter));
        if (!treeIds.has(Number(e.categoryId))) return false;
      }
      if (state.expenseMethodFilter !== "all" && e.paymentMethod !== state.expenseMethodFilter) {
        return false;
      }
      if (state.expenseCardFilter !== "all") {
        if (String(e.creditCardId || "") !== String(state.expenseCardFilter)) return false;
      }
      return true;
    });

    const filteredTotal = filtered.reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);
    const hasAnyFilter = Boolean(
      state.expenseSearch ||
      state.expenseCategoryFilter !== "all" ||
      state.expenseMethodFilter !== "all" ||
      state.expenseCardFilter !== "all" ||
      state.expenseDateFrom ||
      state.expenseDateTo
    );

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Movimientos</p>
          <h1 class="page-title">Control de Gastos</h1>
          <p class="page-subtitle">${filtered.length} transacciones · Subtotal filtrado: <strong>${fmt(filteredTotal)}</strong></p>
        </div>
        <div class="header-controls">
          ${renderPeriodPicker()}
          <button type="button" class="btn btn-outline btn-sm" data-action="export-csv">${ICONS.download} CSV</button>
          <button type="button" class="btn btn-primary" data-action="open-expense-modal">${ICONS.plus} Agregar</button>
        </div>
      </div>

      <div class="filter-bar-advanced">
        <input type="search" class="input" id="exp-search-input" placeholder="Buscar comercio, categoría o banco..." value="${esc(state.expenseSearch)}"/>
        <select class="select" id="exp-cat-filter">
          <option value="all">Todas las categorías</option>
          ${db.categories.map((c) => `<option value="${c.id}" ${String(state.expenseCategoryFilter) === String(c.id) ? "selected" : ""}>${c.parentId ? "↳ " : ""}${esc(c.name)}</option>`).join("")}
        </select>
        <select class="select" id="exp-method-filter">
          <option value="all" ${state.expenseMethodFilter === "all" ? "selected" : ""}>Todos los medios</option>
          <option value="cash" ${state.expenseMethodFilter === "cash" ? "selected" : ""}>Efectivo / Débito</option>
          <option value="card" ${state.expenseMethodFilter === "card" ? "selected" : ""}>Tarjeta de crédito</option>
        </select>
        <select class="select" id="exp-card-filter">
          <option value="all">Todas las tarjetas</option>
          ${db.creditCards.map((c) => `<option value="${c.id}" ${String(state.expenseCardFilter) === String(c.id) ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
        </select>
      </div>
      <div class="filter-bar-dates">
        <span class="text-xs text-muted">Rango de fechas:</span>
        <input type="date" class="input" id="exp-date-from" value="${esc(state.expenseDateFrom)}" style="width:auto;min-height:34px;padding:4px 8px;font-size:12px;" aria-label="Fecha desde"/>
        <span class="text-xs text-muted">a</span>
        <input type="date" class="input" id="exp-date-to" value="${esc(state.expenseDateTo)}" style="width:auto;min-height:34px;padding:4px 8px;font-size:12px;" aria-label="Fecha hasta"/>
        ${hasAnyFilter ? `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-exp-filters">Limpiar filtros</button>` : ""}
      </div>

      <div class="card">
        ${filtered.length === 0 ? `
          <div class="empty-state">
            <p>No se encontraron gastos con estos filtros${hasCustomDateRange ? " en el rango seleccionado" : ` en ${esc(formatMonthLabel(state.month))}`}.</p>
            <button type="button" class="btn btn-primary btn-sm" data-action="open-expense-modal">${ICONS.plus} Registrar gasto</button>
          </div>
        ` : `
          <div class="list-divide">
            ${filtered.map((e) => {
              const cat = getCategoryById(e.categoryId);
              const sharedNote = e.personalAmount != null && Number(e.personalAmount) !== Number(e.amount)
                ? `<span class="badge badge-neutral">Total factura: ${fmt(e.amount)}</span>`
                : "";
              const instCount = Math.max(1, Number(e.installments || 1));
              const instBadge = e.paymentMethod === "card" && instCount > 1
                ? `<span class="badge badge-warning">${instCount} cuotas (${fmt(e.amount / instCount)}/mes)</span>`
                : "";
              const autoBadge = e.sourceTag ? ` <span class="auto-tag">${ICONS.zap} ${esc(e.sourceTag)}</span>` : "";
              return `
                <div class="item-row">
                  <div class="item-left">
                    <span class="cat-dot">${esc(cat.name.slice(0, 2).toUpperCase())}</span>
                    <div style="min-width:0;">
                      <p class="item-title">${esc(e.description)}${autoBadge}</p>
                      <p class="item-sub">
                        <span>${esc(cat.name)}</span> ·
                        <span>${formatDateShort(e.date)}</span> ·
                        <span>${e.paymentMethod === "card" ? `💳 ${esc(e.bank || "Tarjeta")}` : "💵 Efectivo"}</span>
                        ${instBadge}
                        ${sharedNote}
                      </p>
                    </div>
                  </div>
                  <div class="item-right">
                    <span class="amount-expense tabular">${fmt(e.personalAmount ?? e.amount)}</span>
                    <button type="button" class="btn btn-ghost btn-icon" data-action="edit-expense" data-id="${e.id}" aria-label="Editar">${ICONS.edit}</button>
                    <button type="button" class="btn btn-ghost btn-icon text-danger" data-action="delete-expense" data-id="${e.id}" aria-label="Eliminar">${ICONS.trash}</button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `}
      </div>
    `;
  }

  // ==================== 3. PRESUPUESTOS ====================
  function renderBudgetsView() {
    const budgets = getEnrichedBudgets(state.month);
    const totalLimit = budgets.reduce((s, b) => s + b.amount, 0);
    // Deduplicado: evita contar doble si existe presupuesto en categoría padre y subcategoría
    const totalBudgetSpent = getDeduplicatedBudgetSpent(state.month, budgets);
    const monthExp = getMonthExpenses(state.month);
    const totalMonthSpent = monthExp.reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);
    const unbudgetedSpent = Math.max(0, totalMonthSpent - totalBudgetSpent);
    const overallPct = totalLimit > 0 ? (totalBudgetSpent / totalLimit) * 100 : 0;

    // Gasto real por categoría principal en el mes activo (para presupuestar en 1 toque)
    const budgetedCatIds = new Set(budgets.map((b) => Number(b.categoryId)));
    const catTotalsMap = new Map();
    monthExp.forEach((e) => {
      const cat = getCategoryById(e.categoryId);
      const topId = cat && cat.parentId ? Number(cat.parentId) : Number(e.categoryId);
      const topCat = getCategoryById(topId) || cat || { id: topId, name: "Sin categoría", color: "#71717a" };
      if (!catTotalsMap.has(topCat.id)) {
        catTotalsMap.set(topCat.id, { id: topCat.id, name: topCat.name, color: topCat.color, spent: 0, count: 0 });
      }
      const entry = catTotalsMap.get(topCat.id);
      entry.spent += Number(e.personalAmount ?? e.amount);
      entry.count += 1;
    });
    const unbudgetedActuals = Array.from(catTotalsMap.values())
      .filter((c) => !budgetedCatIds.has(Number(c.id)))
      .sort((a, b) => b.spent - a.spent);

    const progressStatusText =
      totalLimit === 0
        ? "Sin presupuesto definido para este mes; crea al menos uno para medir tu avance."
        : totalBudgetSpent > totalLimit
          ? `Presupuesto excedido por ${fmt(totalBudgetSpent - totalLimit)}${unbudgetedSpent > 0 ? ` · Además hay ${fmt(unbudgetedSpent)} sin presupuesto asignado` : ""}`
          : `Disponible en categorías presupuestadas: ${fmt(totalLimit - totalBudgetSpent)}${unbudgetedSpent > 0 ? ` · Gastos fuera de presupuesto: ${fmt(unbudgetedSpent)}` : ""}`;

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Planificación</p>
          <h1 class="page-title">Presupuestos</h1>
          <p class="page-subtitle">Controla cuánto puedes gastar por categoría</p>
        </div>
        <div class="header-controls">
          ${renderPeriodPicker()}
          <button type="button" class="btn btn-outline btn-sm" data-action="duplicate-budgets">${ICONS.copy} Duplicar mes anterior</button>
          <button type="button" class="btn btn-primary" data-action="open-budget-modal">${ICONS.plus} Nuevo Presupuesto</button>
        </div>
      </div>

      <div class="card budget-progress-banner">
        <div class="card-header" style="margin-bottom:10px;">
          <div>
            <h3 class="card-title" style="text-transform:capitalize;">Ejecución del presupuesto · ${esc(formatMonthLabel(state.month))}</h3>
          </div>
          ${totalLimit > 0 ? `<span class="badge ${totalBudgetSpent > totalLimit ? "badge-danger" : overallPct >= 80 ? "badge-warning" : "badge-success"}">${overallPct.toFixed(0)}% usado</span>` : ""}
        </div>
        <div style="display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:8px;">
          <span class="text-muted" style="font-size:13px;">Ejecutado en categorías presupuestadas</span>
          <span class="tabular" style="font-size:15px;font-weight:800;color:var(--text);">
            ${fmt(totalLimit > 0 ? totalBudgetSpent : totalMonthSpent)}
            ${totalLimit > 0 ? `<span style="font-weight:500;color:var(--text-muted);font-size:13px;"> / ${fmt(totalLimit)} presupuestados</span>` : ""}
          </span>
        </div>
        <div class="progress-track" style="height:10px;margin-bottom:8px;">
          <div class="progress-fill" style="width:${Math.min(100, overallPct).toFixed(1)}%;background:${totalLimit > 0 && totalBudgetSpent > totalLimit ? "var(--danger)" : overallPct >= 80 ? "var(--warning)" : "var(--accent)"};"></div>
        </div>
        <p style="margin:0;font-size:12px;color:var(--text-muted);">${progressStatusText}</p>
      </div>

      <div class="grid-kpis-3">
        <div class="kpi-card">
          <span class="kpi-label">Presupuestado</span>
          <div class="kpi-value tabular">${fmt(totalLimit)}</div>
          <div class="kpi-meta">${budgets.length} categorías</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Ejecutado</span>
          <div class="kpi-value tabular">${fmt(totalBudgetSpent)}</div>
          <div class="kpi-meta">${totalLimit > 0 ? ((totalBudgetSpent / totalLimit) * 100).toFixed(0) : 0}% usado</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Disponible</span>
          <div class="kpi-value tabular ${totalBudgetSpent > totalLimit ? "text-danger" : "text-success"}">${fmt(Math.max(0, totalLimit - totalBudgetSpent))}</div>
          <div class="kpi-meta">${totalBudgetSpent > totalLimit ? `Exceso ${fmt(totalBudgetSpent - totalLimit)}` : "Dentro de meta"}</div>
        </div>
      </div>

      ${budgets.length === 0 ? `
        <div class="card empty-state">
          <p style="font-weight:700;color:var(--text);margin-bottom:4px;">Sin presupuestos para este mes</p>
          <p style="margin-top:0;">Crea uno para empezar a controlar tus gastos por categoría.</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="open-budget-modal">${ICONS.plus} Crear presupuesto</button>
        </div>
      ` : `
        <div class="grid-2">
          ${budgets.map((b) => {
            const over = b.spent > b.amount;
            const near = !over && b.pct >= 80;
            return `
              <div class="card" style="${over ? "border-style:dashed;border-color:var(--border-strong);" : ""}">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:10px;">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span style="width:9px;height:9px;border-radius:50%;background:var(--accent);opacity:${over ? "0.45" : "0.85"};"></span>
                      <strong style="font-size:15px;">${esc(b.categoryName)}</strong>
                    </div>
                    <p class="card-caption tabular" style="margin-top:3px;">${fmt(b.spent)} / ${fmt(b.amount)}</p>
                  </div>
                  <div style="display:flex;gap:4px;">
                    <button type="button" class="btn btn-ghost btn-icon" data-action="edit-budget" data-id="${b.id}">${ICONS.edit}</button>
                    <button type="button" class="btn btn-ghost btn-icon text-danger" data-action="delete-budget" data-id="${b.id}">${ICONS.trash}</button>
                  </div>
                </div>
                <div class="progress-track" style="margin-bottom:8px;">
                  <div class="progress-fill" style="width:${Math.min(100, b.pct).toFixed(1)}%;background:${over ? "var(--text-muted)" : near ? "var(--text-secondary)" : "var(--accent)"};"></div>
                </div>
                <div style="display:flex;justify-content:space-between;font-size:12px;">
                  <span class="${over ? "text-danger" : near ? "text-warning" : "text-muted"}">
                    ${over ? `⚠️ Excedido por ${fmt(b.spent - b.amount)}` : `Disponible: ${fmt(b.remaining)} · ${b.pct.toFixed(0)}% usado`}
                  </span>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `}

      ${unbudgetedActuals.length > 0 ? `
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Gasto actual por categoría (sin presupuesto asignado)</h3>
              <p class="card-caption">Toca "Presupuestar" para definir un tope mensual con base en tus gastos reales</p>
            </div>
          </div>
          <div class="tx-list">
            ${unbudgetedActuals.map((c) => `
              <div class="tx-row">
                <div class="tx-left">
                  <span style="width:9px;height:9px;border-radius:50%;background:var(--text-muted);flex-shrink:0;"></span>
                  <div class="tx-info">
                    <div class="tx-title">${esc(c.name)}</div>
                    <div class="tx-sub">${c.count} ${c.count === 1 ? "movimiento" : "movimientos"} · ${fmt(c.spent)} en el mes</div>
                  </div>
                </div>
                <button type="button" class="btn btn-outline btn-sm" data-action="quick-budget" data-cat-id="${c.id}" data-amount="${Math.ceil(c.spent / 50000) * 50000}">+ Presupuestar</button>
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}
    `;
  }

  // ==================== 4. RESUMEN ANUAL ====================
  function renderAnnualView() {
    const yr = state.year;
    const prevYr = yr - 1;
    const monthsData = [];

    for (let m = 1; m <= 12; m++) {
      const ym = `${yr}-${String(m).padStart(2, "0")}`;
      const prevYm = `${prevYr}-${String(m).padStart(2, "0")}`;
      const mExps = getMonthExpenses(ym);
      const pExps = getMonthExpenses(prevYm);
      const mIncs = (db.incomeEntries || []).filter((en) => en.date && String(en.date).startsWith(ym));
      const total = mExps.reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);
      const prevTotal = pExps.reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);
      const incomeTotal = mIncs.reduce((s, en) => s + Number(en.amount || 0), 0);
      const net = incomeTotal - total;
      const savRate = incomeTotal > 0 ? (net / incomeTotal) * 100 : null;
      monthsData.push({
        monthNum: m,
        ym,
        name: new Date(yr, m - 1, 1).toLocaleDateString("es-CO", { month: "long" }),
        total,
        prevTotal,
        incomeTotal,
        net,
        savRate,
        count: mExps.length
      });
    }

    const yearTotal = monthsData.reduce((s, m) => s + m.total, 0);
    const yearIncome = monthsData.reduce((s, m) => s + m.incomeTotal, 0);
    const yearNet = yearIncome - yearTotal;
    const yearSavRate = yearIncome > 0 ? ((yearNet / yearIncome) * 100).toFixed(1) : null;
    const prevYearTotal = monthsData.reduce((s, m) => s + m.prevTotal, 0);
    const yearCount = monthsData.reduce((s, m) => s + m.count, 0);
    const activeMonthsCount = monthsData.filter((m) => m.total > 0 || m.incomeTotal > 0).length;
    const activeAvgMonthly = activeMonthsCount > 0 ? yearTotal / activeMonthsCount : 0;
    const topMonth = [...monthsData].sort((a, b) => b.total - a.total)[0];

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Reporte Anual Completo</p>
          <h1 class="page-title">Resumen Anual ${yr}</h1>
          <p class="page-subtitle">Ingresos, gastos, ahorro neto y comparativa vs. ${prevYr}</p>
        </div>
        <div class="header-controls">
          <div class="period-picker">
            <button type="button" data-action="prev-year">${ICONS.chevLeft}</button>
            <span class="period-label" style="min-width:74px;">${yr}</span>
            <button type="button" data-action="next-year">${ICONS.chevRight}</button>
          </div>
          <button type="button" class="btn btn-outline btn-sm" data-action="export-annual-csv">${ICONS.download} Excel (.csv)</button>
          <button type="button" class="btn btn-primary btn-sm" data-action="print-annual-pdf">Imprimir / PDF</button>
        </div>
      </div>

      <div class="grid-kpis">
        <div class="kpi-card">
          <span class="kpi-label">Ingresos ${yr}</span>
          <div class="kpi-value tabular text-success">${fmt(yearIncome)}</div>
          <div class="kpi-meta">${activeMonthsCount} ${activeMonthsCount === 1 ? "mes activo" : "meses activos"}</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Gastos ${yr}</span>
          <div class="kpi-value tabular">${fmt(yearTotal)}</div>
          <div class="kpi-meta">${yearCount} movimientos · ${prevYr}: ${fmt(prevYearTotal)}</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Ahorro Neto ${yr}</span>
          <div class="kpi-value tabular ${yearNet >= 0 ? "text-success" : "text-danger"}">${yearNet >= 0 ? "+" : "−"}${fmt(Math.abs(yearNet))}</div>
          <div class="kpi-meta">${yearSavRate !== null ? `Tasa ahorro anual: ${yearSavRate}%` : "Registra ingresos para tasa %"}</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Promedio Mensual Real</span>
          <div class="kpi-value tabular">${fmt(activeAvgMonthly)}</div>
          <div class="kpi-meta">${activeMonthsCount > 0 ? `Base ${activeMonthsCount} ${activeMonthsCount === 1 ? "mes" : "meses"} con actividad` : "Sin actividad aún"}${topMonth && topMonth.total > 0 ? ` · Pico: ${esc(topMonth.name)}` : ""}</div>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px;">
        <div class="card-header">
          <h3 class="card-title">Gasto Mensual ${yr} vs ${prevYr}</h3>
        </div>
        ${C.renderAnnualComparisonBars(monthsData, yr)}
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Desglose Mensual Completo (${yr})</h3>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Mes</th>
                <th class="text-right">Ingresos</th>
                <th class="text-right">Gastos ${yr}</th>
                <th class="text-right">Balance</th>
                <th class="text-right">Ahorro %</th>
                <th class="text-right">vs ${prevYr}</th>
              </tr>
            </thead>
            <tbody>
              ${monthsData.map((m) => {
                const pct = m.prevTotal > 0 ? ((m.total - m.prevTotal) / m.prevTotal) * 100 : null;
                return `
                  <tr>
                    <td style="text-transform:capitalize;font-weight:600;">${esc(m.name)}</td>
                    <td class="text-right tabular text-success">${m.incomeTotal > 0 ? fmt(m.incomeTotal) : "—"}</td>
                    <td class="text-right tabular" style="font-weight:700;">${m.total > 0 ? fmt(m.total) : "—"}</td>
                    <td class="text-right tabular ${m.net >= 0 ? "text-success" : "text-danger"}">${(m.incomeTotal > 0 || m.total > 0) ? `${m.net >= 0 ? "+" : "−"}${fmt(Math.abs(m.net))}` : "—"}</td>
                    <td class="text-right tabular text-muted">${m.savRate !== null ? `${m.savRate.toFixed(0)}%` : "—"}</td>
                    <td class="text-right tabular ${pct == null ? "text-muted" : pct > 0 ? "text-danger" : "text-success"}">
                      ${pct == null ? "—" : `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`}
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // ==================== 5. DEUDAS Y AMORTIZACIÓN ====================
  function renderDebtsView() {
    const enriched = db.debts.map((d) => {
      const payments = db.debtPayments
        .filter((p) => Number(p.debtId) === Number(d.id))
        .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
      return { debt: d, payments, stats: D.calcDebtProgress(d, payments) };
    });

    const totalRemaining = enriched.reduce((s, x) => s + x.stats.remainingBalance, 0);
    const totalMonthlyCuota = enriched.filter((x) => !x.stats.isPaidOff).reduce((s, x) => s + x.stats.cuota, 0);
    const stratMode = state.debtStrategyMode === "snowball" ? "snowball" : "avalanche";
    const extraMo = Math.max(0, Number(state.debtExtraMonthly || 0));
    const strat = D.simulateDebtPayoffStrategy(db.debts, db.debtPayments, extraMo, stratMode);

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Obligaciones y Estrategia</p>
          <h1 class="page-title">Deudas y Préstamos</h1>
          <p class="page-subtitle">Abonos exactos a capital, tabla francesa y estrategia Avalancha vs. Bola de Nieve</p>
        </div>
        <div class="header-controls">
          <button type="button" class="btn btn-primary" data-action="open-debt-modal">${ICONS.plus} Nuevo Préstamo</button>
        </div>
      </div>

      <div class="grid-kpis-3">
        <div class="kpi-card">
          <span class="kpi-label">Saldo Pendiente Real</span>
          <div class="kpi-value tabular">${fmt(totalRemaining)}</div>
          <div class="kpi-meta">${enriched.length} préstamos</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Cuota Mensual</span>
          <div class="kpi-value tabular">${fmt(totalMonthlyCuota)}</div>
          <div class="kpi-meta">Compromiso fijo</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Total Abonado</span>
          <div class="kpi-value tabular text-success">${fmt(enriched.reduce((s, x) => s + x.stats.paidTotal, 0))}</div>
          <div class="kpi-meta">Pagos históricos</div>
        </div>
      </div>

      ${strat.ordered.length > 0 ? `
        <div class="debt-strat-panel">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
            <div>
              <div class="kpi-label">Estrategia Experta de Cancelación</div>
              <h3 class="card-title" style="margin-top:2px;">Avalancha vs. Bola de Nieve + Simulador de Abono Extra</h3>
            </div>
            <div class="seg-group" role="group" aria-label="Método de pago de deudas">
              <button type="button" class="seg-btn ${stratMode === "avalanche" ? "active" : ""}" data-action="debt-strategy-mode" data-val="avalanche">Avalancha (Menor interés)</button>
              <button type="button" class="seg-btn ${stratMode === "snowball" ? "active" : ""}" data-action="debt-strategy-mode" data-val="snowball">Bola de Nieve (Más rápida)</button>
            </div>
          </div>

          <div class="debt-sim-box">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;margin-bottom:6px;gap:8px;">
              <label for="debt-extra-slider" style="font-weight:700;">Abono extraordinario mensual a capital:</label>
              <strong id="debt-extra-val" class="tabular">${fmt(extraMo)} / mes</strong>
            </div>
            <input type="range" id="debt-extra-slider" min="0" max="2000000" step="50000" value="${extraMo}" style="width:100%;accent-color:var(--accent);" aria-label="Abono extra mensual"/>
            <div class="debt-sim-kpis">
              <div class="debt-sim-kpi">
                <div class="nw-mini-label">Intereses que ahorras</div>
                <div id="debt-sim-int" class="nw-mini-val tabular text-success">${fmt(strat.interestSaved)}</div>
              </div>
              <div class="debt-sim-kpi">
                <div class="nw-mini-label">Tiempo ahorrado</div>
                <div id="debt-sim-mo" class="nw-mini-val tabular">${strat.monthsSaved > 0 ? `${strat.monthsSaved} ${strat.monthsSaved === 1 ? "mes" : "meses"} antes` : `${strat.monthsWithExtra} meses totales`}</div>
              </div>
              <div class="debt-sim-kpi">
                <div class="nw-mini-label">Prioridad #1 recomendada</div>
                <div id="debt-sim-top" class="nw-mini-val" style="font-size:13px;">${strat.topDebt ? `${esc(strat.topDebt.name)} (${strat.topDebt.monthlyRate}%)` : "—"}</div>
              </div>
            </div>
          </div>

          <div class="list-divide" style="margin-top:10px;">
            ${strat.ordered.map((it) => `
              <div class="item-row" style="padding:8px 0;">
                <div class="item-left">
                  <span class="cat-dot">#${it.priority}</span>
                  <div>
                    <div class="item-title">${esc(it.name)} <span class="badge badge-neutral">${it.monthlyRate}% mensual</span></div>
                    <div class="item-sub">Cuota ${fmt(it.cuota)}${it.priority === 1 && extraMo > 0 ? ` + ${fmt(extraMo)} extra` : ""} · Libre en ~${it.payoffMonth} ${it.payoffMonth === 1 ? "mes" : "meses"}</div>
                  </div>
                </div>
                <strong class="tabular">${fmt(it.balance)}</strong>
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}

      ${enriched.length === 0 ? `
        <div class="card empty-state">
          <p>Agrega un préstamo para calcular su tabla de amortización y registrar pagos.</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="open-debt-modal">${ICONS.plus} Agregar préstamo</button>
        </div>
      ` : `
        <div class="stack">
          ${enriched.map(({ debt, payments, stats }) => {
            const showTable = Boolean(state.expandedAmortDebtIds[debt.id]);
            return `
              <div class="card">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:12px;">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <h3 style="margin:0;font-size:17px;font-weight:800;">${esc(debt.name)}</h3>
                      ${stats.isPaidOff ? `<span class="badge badge-success">${ICONS.check} Saldada</span>` : ""}
                      <span class="badge badge-neutral">${debt.monthlyRate}% mensual · ${debt.termMonths} meses</span>
                      ${stats.interestSaved > 1000 ? `<span class="badge badge-success">Ahorro intereses: ${fmt(stats.interestSaved)}</span>` : ""}
                    </div>
                    ${debt.description ? `<p class="card-caption">${esc(debt.description)}</p>` : ""}
                  </div>
                  <div style="display:flex;gap:4px;">
                    <button type="button" class="btn btn-outline btn-sm" data-action="open-debt-payment-modal" data-id="${debt.id}">${ICONS.plus} Abono</button>
                    <button type="button" class="btn btn-ghost btn-icon" data-action="edit-debt" data-id="${debt.id}">${ICONS.edit}</button>
                    <button type="button" class="btn btn-ghost btn-icon text-danger" data-action="delete-debt" data-id="${debt.id}">${ICONS.trash}</button>
                  </div>
                </div>

                <div class="grid-kpis" style="margin-bottom:10px;">
                  <div style="background:var(--bg-subtle);padding:10px;border-radius:10px;">
                    <div class="kpi-label">Capital Inicial</div>
                    <div class="tabular" style="font-weight:800;margin-top:3px;">${fmt(debt.principal)}</div>
                  </div>
                  <div style="background:var(--bg-subtle);padding:10px;border-radius:10px;">
                    <div class="kpi-label">Cuota Fija</div>
                    <div class="tabular text-primary" style="font-weight:800;margin-top:3px;">${fmt(stats.cuota)}</div>
                  </div>
                  <div style="background:var(--bg-subtle);padding:10px;border-radius:10px;">
                    <div class="kpi-label">Saldo Real</div>
                    <div class="tabular" style="font-weight:800;margin-top:3px;">${fmt(stats.remainingBalance)}</div>
                  </div>
                  <div style="background:var(--bg-subtle);padding:10px;border-radius:10px;">
                    <div class="kpi-label">Meses Restantes</div>
                    <div class="tabular text-warning" style="font-weight:800;margin-top:3px;">${stats.isPaidOff ? "0 (Saldada)" : `${stats.remainingMonths} meses`}</div>
                  </div>
                </div>

                <div class="progress-track" style="margin-bottom:6px;">
                  <div class="progress-fill" style="width:${stats.pct.toFixed(1)}%;background:var(--accent);"></div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--text-secondary);flex-wrap:wrap;gap:6px;">
                  <span>Capital pagado: <strong>${stats.pct.toFixed(1)}%</strong> · Total abonado: ${fmt(stats.paidTotal)}</span>
                  <button type="button" class="btn btn-ghost btn-sm" data-action="toggle-amort" data-id="${debt.id}">
                    ${showTable ? "Ocultar amortización ▲" : "Ver tabla de amortización ▼"}
                  </button>
                </div>

                ${payments.length > 0 ? `
                  <div style="margin-top:12px;border-top:1px solid var(--border);padding-top:10px;">
                    <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:6px;">PAGOS REGISTRADOS (${payments.length})</div>
                    <div class="list-divide">
                      ${payments.slice(0, 8).map((p) => `
                        <div class="item-row" style="padding:7px 0;">
                          <span style="font-size:13px;">${formatDateShort(p.paymentDate)} ${p.notes ? `· <span class="text-muted">${esc(p.notes)}</span>` : ""}</span>
                          <span style="display:inline-flex;align-items:center;gap:4px;">
                            <strong class="tabular text-success">${fmt(p.amount)}</strong>
                            <button type="button" class="btn btn-ghost btn-icon" style="width:28px;height:28px;min-height:28px;" data-action="edit-debt-payment" data-id="${p.id}" aria-label="Editar abono">${ICONS.edit}</button>
                            <button type="button" class="btn btn-ghost btn-icon text-danger" style="width:28px;height:28px;min-height:28px;" data-action="delete-debt-payment" data-id="${p.id}" aria-label="Eliminar abono">${ICONS.trash}</button>
                          </span>
                        </div>
                      `).join("")}
                    </div>
                  </div>
                ` : ""}

                ${showTable ? `
                  <div class="table-wrap" style="margin-top:12px;border-top:1px solid var(--border);padding-top:10px;max-height:280px;overflow-y:auto;">
                    <table class="data-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Fecha</th>
                          <th class="text-right">Cuota</th>
                          <th class="text-right">Capital</th>
                          <th class="text-right">Interés</th>
                          <th class="text-right">Saldo</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${stats.schedule.map((row) => `
                          <tr style="${row.period <= stats.coveredPeriods ? "opacity:0.55;" : ""}">
                            <td>${row.period}</td>
                            <td>${formatDateShort(row.date)}</td>
                            <td class="text-right tabular">${fmt(row.payment)}</td>
                            <td class="text-right tabular text-success">${fmt(row.principal)}</td>
                            <td class="text-right tabular text-warning">${fmt(row.interest)}</td>
                            <td class="text-right tabular">${fmt(row.endBalance)}</td>
                          </tr>
                        `).join("")}
                      </tbody>
                    </table>
                  </div>
                ` : ""}
              </div>
            `;
          }).join("")}
        </div>
      `}
    `;
  }

  // ==================== 6. TARJETAS DE CRÉDITO — ESTRATEGIA EXPERTO 40 AÑOS ====================
  function renderCardsView() {
    const curMonthExp = getMonthExpenses(state.month);
    const [yr, mo] = state.month.split("-").map(Number);
    const totalDays = D.daysInMonth(yr, mo - 1);
    const firstDowMonday0 = (new Date(yr, mo - 1, 1).getDay() + 6) % 7;
    const todayISO = D.getTodayISO();
    const simDay = Math.min(totalDays, Math.max(1, Number(state.cardSimDay) || new Date().getDate()));
    state.cardSimDay = simDay;
    const simRate = getEffectiveSimRate();
    const simAmount = Math.max(0, Number(state.cardSimAmount || 0));
    const monthNameCap = formatMonthLabel(state.month);

    if (db.creditCards.length === 0) {
      return `
        <div class="page-header">
          <div>
            <p class="page-eyebrow">Estrategia Bancaria · Máximo Plazo a 0% Interés</p>
            <h1 class="page-title">Tarjetas de Crédito</h1>
            <p class="page-subtitle">Motor de arbitraje de plazos: elige siempre la tarjeta que te da entre 38 y 50 días gratis a 1 cuota</p>
          </div>
          <div class="header-controls">
            ${renderPeriodPicker()}
            <button type="button" class="btn btn-primary" data-action="open-card-modal">${ICONS.plus} Nueva Tarjeta</button>
          </div>
        </div>
        <div class="card empty-state">
          <p>Agrega tus tarjetas (con día de corte y fecha límite de pago) para activar el asesor de máximo plazo, el simulador de liquidez y el calendario estratégico.</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="open-card-modal">${ICONS.plus} Agregar tarjeta</button>
        </div>
      `;
    }

    const portfolio = D.analyzeCardPortfolio(db.creditCards, yr, mo - 1, simDay);
    const { best, worst, gainDays, soonCutoff, evals, dayWinners, avgDays, weakDays, score, maxGap, tightPair, recommendedCutoffDay, sortedCutoffs } = portfolio;
    const arb = D.calcFloatArbitrage(simAmount, best.freeDays, simRate);

    const advBadgeCls = best.freeDays >= 40 ? "ok" : (best.freeDays >= 30 ? "warn" : "bad");
    const advBadgeTxt = best.freeDays >= 40
      ? "★ VENTANA ÓPTIMA DE LIQUIDEZ"
      : (best.freeDays >= 30 ? "● PLAZO MODERADO DISPONIBLE" : "⚠ ZONA ROJA · CONVIENE APLAZAR");

    let waitTipHtml = "";
    if (soonCutoff) {
      const targetDay = ((simDay - 1 + soonCutoff.waitDaysNeeded) % totalDays) + 1;
      waitTipHtml = `<strong>💡 Jugada Maestra de Espera:</strong> Si tu compra puede esperar <strong>${soonCutoff.waitDaysNeeded} ${soonCutoff.waitDaysNeeded === 1 ? "día" : "días"}</strong> (al día ${targetDay}), con <strong>${esc(soonCutoff.card.name)}</strong> pasas de ${best.freeDays} días a <strong>${soonCutoff.maxCycleDays} días gratis (+${soonCutoff.maxCycleDays - best.freeDays} días)</strong>.`;
    } else if (best.isCutoffTrap) {
      waitTipHtml = `<strong>⚠ Alerta de Día de Corte:</strong> Esta tarjeta está a ${best.daysToCutoff} ${best.daysToCutoff === 1 ? "día" : "días"} del corte; si aplazas compras grandes hasta el día siguiente al corte (día ${best.card.cutoffDay}), saltas un ciclo completo.`;
    } else {
      waitTipHtml = `<strong>✓ Ejecución recomendada:</strong> Compra a <strong>1 cuota</strong> con ${esc(best.card.name)}, aparta el monto en tu cuenta rentable y programa el pago el <strong>${formatJsDateShort(best.paymentBufferDate)}</strong> (T−2 días hábiles).`;
    }

    const diagScoreCls = score >= 85 ? "ok" : (score >= 65 ? "warn" : "bad");
    const diagScoreLbl = score >= 85 ? "Óptimo" : (score >= 65 ? "Mejorable" : "Solapado");

    const diagInsights = [];
    if (db.creditCards.length === 1) {
      const only = sortedCutoffs[0];
      const idealSecond = ((Number(only.cutoffDay) + 14) % 28) + 1;
      diagInsights.push(`<div class="diag-box"><strong>Solo 1 tarjeta registrada:</strong> Tu plazo varía entre <strong>${Math.min(...dayWinners.map((w) => w.freeDays))}</strong> y <strong>${Math.max(...dayWinners.map((w) => w.freeDays))} días</strong> según la fecha del mes (${weakDays.length} días bajo 30d).</div>`);
      diagInsights.push(`<div class="diag-box ok"><strong>✦ Consejo del Experto:</strong> Si en el futuro sumas una segunda tarjeta con corte cerca del <strong>día ${idealSecond}</strong> (15 días separada de tu corte día ${only.cutoffDay}), eliminarás las zonas rojas todo el mes.</div>`);
    } else if (tightPair) {
      diagInsights.push(`<div class="diag-box bad"><strong>⚠ Cortes solapados:</strong> ${esc(tightPair.a.name)} (día ${tightPair.a.cutoffDay}) y ${esc(tightPair.b.name)} (día ${tightPair.b.cutoffDay}) están a solo <strong>${tightPair.diff} días</strong>. Esto te deja <strong>${weakDays.length} días del mes</strong> con menos de 30 días de plazo.</div>`);
      diagInsights.push(`<div class="diag-box"><strong>✦ Recomendación del Experto:</strong> Solicita al banco cambiar el corte de <strong>${esc(tightPair.b.name)}</strong> hacia el <strong>día ${recommendedCutoffDay}</strong> para espaciar tu escalera de cortes y superar los 40 días de plazo promedio.</div>`);
    } else {
      const postCutDays = sortedCutoffs.map((c) => (Number(c.cutoffDay) % totalDays) + 1).join(", ");
      diagInsights.push(`<div class="diag-box ok"><strong>✓ Escalera equilibrada:</strong> Tus ${db.creditCards.length} tarjetas están espaciadas con brecha máxima de <strong>${maxGap} días</strong>. Cobertura promedio de <strong>${avgDays.toFixed(1)} días gratis</strong> (${weakDays.length} días bajo 30d).</div>`);
      diagInsights.push(`<div class="diag-box"><strong>✦ Estrategia de rotación:</strong> Cambia de tarjeta el día siguiente a cada corte (días <strong>${postCutDays}</strong>) para mantener siempre el máximo plazo a 0% interés.</div>`);
    }

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Estrategia Bancaria · Máximo Plazo a 0% Interés</p>
          <h1 class="page-title">Tarjetas de Crédito</h1>
          <p class="page-subtitle">Motor de arbitraje de plazos: elige siempre la tarjeta que te da entre 38 y 50 días gratis a 1 cuota</p>
        </div>
        <div class="header-controls">
          ${renderPeriodPicker()}
          <button type="button" class="btn btn-primary" data-action="open-card-modal">${ICONS.plus} Nueva Tarjeta</button>
        </div>
      </div>

      <!-- 1. ASESOR EN TIEMPO REAL + SIMULADOR DE COMPRA Y FLOAT -->
      <div class="cc-strat-hero">
        <div style="min-width:0;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="strat-badge ${advBadgeCls}">${advBadgeTxt}</span>
            <span style="font-size:11.5px;color:var(--hero-muted);">Compra planeada: Día ${simDay} · ${esc(monthNameCap)}</span>
          </div>
          <h2 class="cc-strat-headline">Usa ${esc(best.card.name)} → ${best.freeDays} días a 0% interés</h2>
          <p class="cc-strat-sub">
            Corta el <strong>${formatJsDateShort(best.stmtCutoffDate)}</strong> y pagas hasta el <strong>${formatJsDateShort(best.payDate)}</strong>${gainDays > 0 ? ` — ganas <strong>+${gainDays} días adicionales de plazo</strong> frente a ${esc(worst.card.name)} (${worst.freeDays}d).` : "."}
          </p>
          <div class="cc-wait-tip">${waitTipHtml}</div>
        </div>

        <div class="cc-sim-panel">
          <div class="cc-sim-title">Simulador de Compra y Float</div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
              <span style="color:#b4b4be;">Día planeado de compra</span>
              <strong id="card-sim-day-val" class="tabular">Día ${simDay}</strong>
            </div>
            <input type="range" id="card-sim-day" min="1" max="${totalDays}" value="${simDay}" class="cc-sim-slider" aria-label="Día planeado de compra" />
          </div>
          <div class="cc-sim-grid">
            <div>
              <label for="card-sim-amount" style="display:block;font-size:10.5px;color:#8e8e98;margin-bottom:3px;">Monto compra</label>
              <input type="number" id="card-sim-amount" value="${simAmount}" step="100000" min="0" class="cc-sim-input tabular" />
            </div>
            <div>
              <label for="card-sim-rate" style="display:block;font-size:10.5px;color:#8e8e98;margin-bottom:3px;">Cuenta rentable (% E.A.)</label>
              <input type="number" id="card-sim-rate" value="${simRate}" step="0.5" min="0" max="30" class="cc-sim-input tabular" />
            </div>
          </div>
          <div class="cc-sim-profit-row">
            <span style="color:#a1a1aa;">Ganancia por liquidez (float):</span>
            <strong id="card-sim-profit-val" class="tabular" style="color:var(--strat-ok);font-size:14px;">+${fmt(arb.floatProfit)}</strong>
          </div>
          <div id="card-sim-installment-warn" style="font-size:11px;color:#8e8e98;margin-top:4px;line-height:1.4;">
            A 1 cuota pagando total = ${fmt(0)} interés · A 12 cuotas (~26% E.A.) pagarías ${fmt(arb.lostInterest12)} al banco.
          </div>
        </div>
      </div>

      <!-- 2. RANKING DE TUS TARJETAS PARA EL DÍA SIMULADO -->
      <div class="grid-2" style="margin-bottom:14px;">
        ${evals.map((ev, rank) => {
          const card = ev.card;
          const isWin = rank === 0;
          const isBad = ev.zone === "bad";
          const spentThisMonth = curMonthExp
            .filter((e) => Number(e.creditCardId) === Number(card.id))
            .reduce((s, e) => s + Number(e.amount), 0);
          const cardColor = card.color || D.CARD_COLORS[0].value;
          const statusLine = isWin
            ? `🥇 #1 Recomendada el día ${simDay} · ${ev.freeDays} días gratis`
            : (isBad
                ? `⛔ Evitar hoy (corta en ${ev.daysToCutoff}d) · ${ev.freeDays}d`
                : `Opción #${rank + 1} · ${ev.freeDays} días gratis`);
          return `
            <div class="cc-plastic ${isWin ? "winner" : ""} ${isBad ? "danger-zone" : ""}" style="--card-bg:${esc(cardColor)};">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                <div style="min-width:0;">
                  <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;opacity:0.86;">${esc(card.bank)}</div>
                  <div style="font-size:19px;font-weight:800;margin-top:2px;">${esc(card.name)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
                  <span class="strat-badge ${isWin ? "ok" : (isBad ? "bad" : "warn")}">${ev.freeDays}d gratis</span>
                  <button type="button" class="btn btn-icon" style="background:rgba(255,255,255,0.18);color:#fff;width:30px;height:30px;min-height:30px;" data-action="edit-card" data-id="${card.id}" aria-label="Editar tarjeta">${ICONS.edit}</button>
                  <button type="button" class="btn btn-icon" style="background:rgba(255,255,255,0.18);color:#fff;width:30px;height:30px;min-height:30px;" data-action="delete-card" data-id="${card.id}" aria-label="Eliminar tarjeta">${ICONS.trash}</button>
                </div>
              </div>

              <div class="cc-metrics">
                <div class="cc-metric-box">
                  <div class="cc-metric-label">Corte</div>
                  <div class="cc-metric-val">Día ${card.cutoffDay}</div>
                </div>
                <div class="cc-metric-box">
                  <div class="cc-metric-label">Pagas hasta</div>
                  <div class="cc-metric-val">${formatJsDateShort(ev.payDate)}</div>
                </div>
                <div class="cc-metric-box">
                  <div class="cc-metric-label">Gasto del mes</div>
                  <div class="cc-metric-val tabular">${fmt(spentThisMonth)}</div>
                </div>
              </div>

              <div class="cc-strategy-banner">
                <span>${statusLine}</span>
                <span style="font-weight:800;white-space:nowrap;">Máx: ${ev.maxCycleDays}d</span>
              </div>

              ${(() => {
                const lim = Number(card.creditLimit || 0);
                const fee = Number(card.handlingFee || 0);
                if (lim <= 0 && fee <= 0) return "";
                const utilPct = lim > 0 ? Math.min(100, (spentThisMonth / lim) * 100) : 0;
                const utilCls = utilPct <= 30 ? "ok" : (utilPct <= 50 ? "warn" : "bad");
                const utilNote = utilPct <= 30 ? "Óptimo (<30%)" : (utilPct <= 50 ? "Moderado" : "Alto · afecta puntaje");
                return `
                  <div class="cc-util-bar-wrap">
                    ${lim > 0 ? `
                      <div style="display:flex;justify-content:space-between;font-size:11px;opacity:0.92;">
                        <span>Utilización cupo (${fmt(lim)})</span>
                        <strong class="tabular">${utilPct.toFixed(0)}% · ${utilNote}</strong>
                      </div>
                      <div class="cc-util-track"><div class="cc-util-fill ${utilCls}" style="width:${utilPct.toFixed(1)}%;"></div></div>
                    ` : ""}
                    ${fee > 0 ? `<div style="font-size:11px;opacity:0.92;margin-top:3px;">⚠ Cuota de manejo: <strong class="tabular">${fmt(fee)}/mes</strong> (${fmt(fee * 12)}/año)</div>` : ""}
                  </div>
                `;
              })()}
            </div>
          `;
        }).join("")}
      </div>

      ${(() => {
        const proj = D.calcInstallmentProjection(db, state.month, 6);
        const hasAny = proj.months.some((m) => m.total > 0);
        if (!hasAny) return "";
        const maxVal = Math.max(...proj.months.map((m) => m.total), 1);
        return `
          <div class="card" style="margin-bottom:14px;">
            <div class="card-header" style="flex-wrap:wrap;gap:8px;">
              <div>
                <h3 class="card-title">Proyección de Compras a Cuotas (Próximos 6 Meses)</h3>
                <p class="card-caption">Compromiso mensual automático de tus compras diferidas a 2+ cuotas</p>
              </div>
              <span class="strat-badge warn">Saldo en cuotas: ${fmt(proj.totalActiveInstallmentBalance)}</span>
            </div>
            <div class="stack" style="gap:9px;">
              ${proj.months.map((m) => `
                <div>
                  <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px;">
                    <span style="text-transform:capitalize;"><strong>${esc(formatMonthLabel(m.month))}</strong> · <span class="text-muted">${m.count} ${m.count === 1 ? "compra activa" : "compras activas"}</span></span>
                    <strong class="tabular">${fmt(m.total)}</strong>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill" style="width:${((m.total / maxVal) * 100).toFixed(1)}%;background:var(--accent);"></div>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      })()}

      <!-- 3. CURVA DE COBERTURA DE 31 DÍAS + DIAGNÓSTICO DE ESCALERA DE CORTES -->
      <div class="grid-2" style="margin-bottom:14px;">
        <div class="card">
          <div class="card-header" style="flex-wrap:wrap;gap:8px;">
            <div>
              <h3 class="card-title">Curva de Cobertura Mensual (Días 1–${totalDays})</h3>
              <p class="card-caption">Toca una barra para simular ese día de compra</p>
            </div>
            <span class="strat-badge ${weakDays.length === 0 ? "ok" : "warn"}">Prom: ${avgDays.toFixed(1)}d · ${weakDays.length}d &lt;30d</span>
          </div>
          ${C.renderCardCoverageChart(dayWinners, simDay, formatJsDateShort)}
        </div>

        <div class="card">
          <div class="card-header" style="flex-wrap:wrap;gap:8px;">
            <div>
              <h3 class="card-title">Diagnóstico de Escalera de Cortes</h3>
              <p class="card-caption">Evaluación automática de separación entre tus tarjetas</p>
            </div>
            <span class="strat-badge ${diagScoreCls}">${diagScoreLbl} · ${score}/100</span>
          </div>
          <div class="stack" style="gap:8px;">
            ${diagInsights.join("")}
          </div>
        </div>
      </div>

      <!-- 4. CALENDARIO ESTRATÉGICO SEMÁFORO INTERACTIVO -->
      <div class="card" style="margin-bottom:14px;">
        <div class="card-header" style="flex-wrap:wrap;gap:8px;">
          <div>
            <h3 class="card-title">Calendario Estratégico de Compras · ${esc(monthNameCap)}</h3>
            <p class="card-caption">Toca cualquier día para ver la tarjeta ganadora · ● Corte · ◆ Límite de pago</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <span class="strat-badge ok">● Óptimo 40+d</span>
            <span class="strat-badge warn">● Moderado 28–39d</span>
            <span class="strat-badge bad">● Zona Roja &lt;28d</span>
          </div>
        </div>
        <div class="cal-grid">
          ${["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => `<div class="cal-dow">${d}</div>`).join("")}
          ${Array.from({ length: firstDowMonday0 }).map(() => `<div></div>`).join("")}
          ${dayWinners.map((w) => {
            const iso = `${state.month}-${String(w.day).padStart(2, "0")}`;
            const hasCutoff = db.creditCards.some((c) => Number(c.cutoffDay) === w.day);
            const hasPay = db.creditCards.some((c) => Number(c.paymentDay) === w.day);
            const shortCard = String(w.card.name || "").split(" ")[0];
            const tag = hasCutoff ? "● Corte" : (hasPay ? "◆ Pago" : shortCard);
            return `
              <button type="button"
                      class="cal-day strat-day zone-${w.zone} ${iso === todayISO ? "today" : ""} ${w.day === simDay ? "selected-sim" : ""}"
                      data-action="cal-sim-day"
                      data-val="${w.day}"
                      title="Día ${w.day}: ${esc(w.card.name)} (${w.freeDays} días gratis)">
                <div class="cal-day-top">
                  <span class="tabular" style="font-weight:800;font-size:11.5px;">${w.day}</span>
                  <span class="cal-day-free tabular">${w.freeDays}d</span>
                </div>
                <div class="cal-day-tag">${esc(tag)}</div>
              </button>
            `;
          }).join("")}
        </div>
      </div>

      <!-- 5. MANUAL COLAPSABLE DEL EXPERTO: 5 REGLAS DE ORO -->
      <div class="card">
        <button type="button" class="expert-accordion-btn" data-action="toggle-card-guide" aria-expanded="${state.cardGuideOpen ? "true" : "false"}">
          <div>
            <div style="font-size:10.5px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:var(--text-muted);">Manual Estratégico · 40 Años en Tarjetas de Crédito</div>
            <div style="font-size:15px;font-weight:800;margin-top:2px;">Las 5 Reglas de Oro para Maximizar tu Plazo a 0% Interés</div>
          </div>
          <span class="strat-badge mono">${state.cardGuideOpen ? "Ocultar ▲" : "Ver guía ▼"}</span>
        </button>
        ${state.cardGuideOpen ? `
          <div class="expert-rules-grid">
            <div class="expert-rule-item">
              <strong class="rule-title">1. Regla del Día +1 (Nunca el día del corte)</strong>
              Evita compras grandes <strong>48 horas antes y el mismo día del corte</strong>: por compensación bancaria pueden caer en el cierre actual y reducir tu plazo de ~48 días a ~17 días. Compra desde el <strong>día siguiente al corte</strong>.
            </div>
            <div class="expert-rule-item">
              <strong class="rule-title">2. Escalera de Cortes cada 10–15 días</strong>
              Espaciando cortes entre tus tarjetas (ej. días 5, 15 y 25) eliminas los días muertos del mes y mantienes siempre una ventana activa de <strong>38 a 50 días gratis</strong>. En Colombia puedes pedir cambio de fecha de corte al banco.
            </div>
            <div class="expert-rule-item">
              <strong class="rule-title">3. 1 Cuota + Pago Total = 0% Real</strong>
              El financiamiento gratuito de 45–50 días <strong>solo aplica a 1 cuota</strong> pagando el 100% del extracto antes de la fecha límite. Diferir a cuotas activa intereses corrientes cercanos a la tasa de usura (~25–29% E.A.).
            </div>
            <div class="expert-rule-item">
              <strong class="rule-title">4. Arbitraje de Liquidez (Float)</strong>
              Apenas hagas una compra a 1 cuota, aparta ese dinero en tu <strong>cuenta de ahorros rentable</strong> (ej. ${simRate}% E.A.). Durante 45 días el banco te financia gratis mientras tu capital genera rendimientos.
            </div>
            <div class="expert-rule-item">
              <strong class="rule-title">5. Pago T−2 Días Hábiles y Cupo &lt;30%</strong>
              Paga <strong>2 días hábiles antes</strong> de la fecha límite para evitar atrasos ACH/PSE en festivos y mantén el saldo reportado por debajo del <strong>30% del cupo</strong> para fortalecer tu puntaje crediticio.
            </div>
          </div>
        ` : ""}
      </div>
    `;
  }

  // ==================== 7. CATEGORÍAS ====================
  function renderCategoriesView() {
    const curExp = getMonthExpenses(state.month);
    const roots = db.categories.filter((c) => !c.parentId);

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Organización</p>
          <h1 class="page-title">Categorías y Subcategorías</h1>
          <p class="page-subtitle">${roots.length} principales · ${db.categories.length - roots.length} subcategorías</p>
        </div>
        <div class="header-controls">
          <button type="button" class="btn btn-outline btn-sm" data-action="seed-categories">Cargar predeterminadas</button>
          <button type="button" class="btn btn-primary" data-action="open-category-modal">${ICONS.plus} Nueva Categoría</button>
        </div>
      </div>

      <div class="stack">
        ${roots.map((root) => {
          const subs = db.categories.filter((c) => Number(c.parentId) === Number(root.id));
          const treeIds = D.getCategoryTreeIds(db.categories, root.id);
          const rootSpent = curExp
            .filter((e) => treeIds.has(Number(e.categoryId)))
            .reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);

          return `
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                <div style="display:flex;align-items:center;gap:10px;">
                  <span class="cat-dot">${esc(root.name.slice(0, 2).toUpperCase())}</span>
                  <div>
                    <strong style="font-size:15px;">${esc(root.name)}</strong>
                    <div class="card-caption">${subs.length} subcategorías · Mes actual: <span class="tabular">${fmt(rootSpent)}</span></div>
                  </div>
                </div>
                <div style="display:flex;gap:4px;">
                  <button type="button" class="btn btn-outline btn-sm" data-action="open-subcat-modal" data-parent="${root.id}">${ICONS.plus} Sub</button>
                  <button type="button" class="btn btn-ghost btn-icon" data-action="edit-category" data-id="${root.id}">${ICONS.edit}</button>
                  <button type="button" class="btn btn-ghost btn-icon text-danger" data-action="delete-category" data-id="${root.id}">${ICONS.trash}</button>
                </div>
              </div>
              ${subs.length > 0 ? `
                <div class="list-divide" style="margin-top:10px;padding-left:18px;border-left:2px solid var(--border);">
                  ${subs.map((sub) => {
                    const subSpent = curExp
                      .filter((e) => Number(e.categoryId) === Number(sub.id))
                      .reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);
                    return `
                      <div class="item-row" style="padding:8px 0;">
                        <span style="display:flex;align-items:center;gap:8px;font-size:13.5px;">
                          <span style="width:7px;height:7px;border-radius:50%;background:var(--text-muted);"></span>
                          ${esc(sub.name)}
                        </span>
                        <span style="display:inline-flex;align-items:center;gap:6px;">
                          <span class="tabular text-muted" style="font-size:12.5px;">${fmt(subSpent)}</span>
                          <button type="button" class="btn btn-ghost btn-icon" style="width:28px;height:28px;min-height:28px;" data-action="edit-category" data-id="${sub.id}">${ICONS.edit}</button>
                          <button type="button" class="btn btn-ghost btn-icon text-danger" style="width:28px;height:28px;min-height:28px;" data-action="delete-category" data-id="${sub.id}">${ICONS.trash}</button>
                        </span>
                      </div>
                    `;
                  }).join("")}
                </div>
              ` : ""}
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  // ==================== 8. AHORROS Y PATRIMONIO ====================
  function renderSavingsView() {
    const totalBalance = db.savingsAccounts.reduce((s, a) => s + Number(a.balance), 0);
    const projectedAnnualYield = db.savingsAccounts.reduce(
      (s, a) => s + Number(a.balance) * (Number(a.annualRate || 0) / 100),
      0
    );
    const totalDeposits = db.savingsTransactions
      .filter((t) => t.type === "deposit")
      .reduce((s, t) => s + Number(t.amount), 0);

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Patrimonio</p>
          <h1 class="page-title">Ahorros y Metas</h1>
          <p class="page-subtitle">${db.savingsAccounts.length} cuentas remuneradas · ${db.savingsGoals.length} metas</p>
        </div>
        <div class="header-controls">
          <button type="button" class="btn btn-outline btn-sm" data-action="open-savings-tx-modal">${ICONS.plus} Movimiento</button>
          <button type="button" class="btn btn-outline btn-sm" data-action="open-savings-goal-modal">${ICONS.plus} Meta</button>
          <button type="button" class="btn btn-primary" data-action="open-savings-acc-modal">${ICONS.plus} Cuenta</button>
        </div>
      </div>

      <div class="grid-kpis">
        <div class="kpi-card">
          <span class="kpi-label">Patrimonio Total</span>
          <div class="kpi-value tabular">${fmt(totalBalance)}</div>
          <div class="kpi-meta">${db.savingsAccounts.length} cuentas activas</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Proyección 12 Meses</span>
          <div class="kpi-value tabular text-success">+${fmt(projectedAnnualYield)}</div>
          <div class="kpi-meta">Rendimiento E.A. estimado</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Total Depósitos</span>
          <div class="kpi-value tabular">${fmt(totalDeposits)}</div>
          <div class="kpi-meta">Aportes acumulados</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">En 1 Año Tendrás</span>
          <div class="kpi-value tabular">${fmt(totalBalance + projectedAnnualYield)}</div>
          <div class="kpi-meta">Capital + interés compuesto</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Cuentas y Bolsillos Rentables</h3>
          </div>
          ${db.savingsAccounts.length === 0 ? `<div class="empty-state"><p>Crea tu primera cuenta de ahorro (Nu, Lulo Bank, Bancolombia...).</p></div>` : `
            <div class="list-divide">
              ${db.savingsAccounts.map((acc) => {
                const yrGain = Number(acc.balance) * (Number(acc.annualRate || 0) / 100);
                return `
                  <div class="item-row">
                    <div class="item-left">
                      <span class="cat-dot">${esc(acc.institution.slice(0, 2).toUpperCase())}</span>
                      <div>
                        <p class="item-title">${esc(acc.name)}</p>
                        <p class="item-sub">${esc(acc.institution)} · <span class="badge badge-success">${acc.annualRate}% E.A.</span> · +${fmt(yrGain)}/año</p>
                      </div>
                    </div>
                    <div class="item-right">
                      <span class="amount-income tabular" style="color:var(--text);">${fmt(acc.balance)}</span>
                      <button type="button" class="btn btn-ghost btn-icon" data-action="edit-savings-acc" data-id="${acc.id}">${ICONS.edit}</button>
                      <button type="button" class="btn btn-ghost btn-icon text-danger" data-action="delete-savings-acc" data-id="${acc.id}">${ICONS.trash}</button>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          `}
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Metas de Ahorro</h3>
          </div>
          ${db.savingsGoals.length === 0 ? `<div class="empty-state"><p>No tienes metas de ahorro aún.</p></div>` : `
            <div class="stack">
              ${db.savingsGoals.map((g) => {
                const pct = g.targetAmount ? Math.min(100, (g.currentAmount / g.targetAmount) * 100) : 100;
                const acc = db.savingsAccounts.find((a) => Number(a.id) === Number(g.accountId));
                return `
                  <div style="border:1px solid var(--border);border-radius:12px;padding:12px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                      <strong style="font-size:14.5px;">${esc(g.name)}</strong>
                      <div style="display:flex;align-items:center;gap:4px;">
                        ${g.targetAmount && pct >= 100 ? `<span class="badge badge-success">¡Meta alcanzada!</span>` : ""}
                        <button type="button" class="btn btn-ghost btn-icon" style="width:28px;height:28px;min-height:28px;" data-action="edit-savings-goal" data-id="${g.id}" aria-label="Editar meta">${ICONS.edit}</button>
                        <button type="button" class="btn btn-ghost btn-icon text-danger" style="width:28px;height:28px;min-height:28px;" data-action="delete-savings-goal" data-id="${g.id}" aria-label="Eliminar meta">${ICONS.trash}</button>
                      </div>
                    </div>
                    <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:6px;">
                      <span class="tabular" style="font-weight:700;color:var(--text);">${fmt(g.currentAmount)}</span>
                      <span class="tabular text-muted">${g.targetAmount ? `de ${fmt(g.targetAmount)} (${pct.toFixed(0)}%)` : "Sin límite"}</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill" style="width:${pct.toFixed(1)}%;background:var(--accent);"></div>
                    </div>
                    <div style="font-size:11.5px;color:var(--text-muted);margin-top:6px;">
                      ${acc ? `Cuenta: ${esc(acc.name)}` : "Sin cuenta vinculada"} ${g.deadline ? `· Meta: ${formatDateShort(g.deadline)}` : ""}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          `}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Movimientos Recientes de Ahorro</h3>
        </div>
        ${db.savingsTransactions.length === 0 ? `<div class="empty-state"><p>Sin depósitos ni retiros registrados.</p></div>` : `
          <div class="list-divide">
            ${[...db.savingsTransactions].reverse().slice(0, 15).map((tx) => {
              const acc = db.savingsAccounts.find((a) => Number(a.id) === Number(tx.accountId));
              return `
                <div class="item-row">
                  <div>
                    <p class="item-title">${esc(tx.notes || (tx.type === "deposit" ? "Depósito" : "Retiro"))}</p>
                    <p class="item-sub">${acc ? esc(acc.name) : "Cuenta"} · ${formatDateShort(tx.date)}</p>
                  </div>
                  <div class="item-right">
                    <span class="tabular ${tx.type === "deposit" ? "text-success" : "text-danger"}" style="font-weight:700;">
                      ${tx.type === "deposit" ? "+" : "−"}${fmt(tx.amount)}
                    </span>
                    <button type="button" class="btn btn-ghost btn-icon text-danger" style="width:28px;height:28px;min-height:28px;" data-action="delete-savings-tx" data-id="${tx.id}" title="Revertir y eliminar movimiento" aria-label="Revertir movimiento">${ICONS.trash}</button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `}
      </div>
    `;
  }

  // ==================== 9. INGRESOS ====================
  function renderIncomeView() {
    const monthEntries = db.incomeEntries
      .filter((e) => e.date && e.date.startsWith(state.month))
      .sort((a, b) => b.date.localeCompare(a.date));
    const freqLabelMap = Object.fromEntries((D.INCOME_FREQUENCIES || []).map((f) => [f.value, f.label]));
    const expectedMonthly = db.incomeSources
      .filter((s) => s.isActive)
      .reduce((acc, s) => acc + D.normalizeIncomeMonthly(s.expectedAmount, s.frequency), 0);
    const receivedMonth = monthEntries.reduce((acc, e) => acc + Number(e.amount), 0);
    const historicalTotal = db.incomeEntries.reduce((acc, e) => acc + Number(e.amount), 0);
    const pending = Math.max(0, expectedMonthly - receivedMonth);
    const surplus = Math.max(0, receivedMonth - expectedMonthly);

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Entradas</p>
          <h1 class="page-title">Fuentes e Ingresos</h1>
          <p class="page-subtitle">${db.incomeSources.length} fuentes · ${db.incomeEntries.length} registros históricos</p>
        </div>
        <div class="header-controls">
          ${renderPeriodPicker()}
          <button type="button" class="btn btn-outline btn-sm" data-action="open-income-source-modal">${ICONS.plus} Fuente</button>
          <button type="button" class="btn btn-primary" data-action="open-income-entry-modal">${ICONS.plus} Registrar Ingreso</button>
        </div>
      </div>

      <div class="grid-kpis">
        <div class="kpi-card">
          <span class="kpi-label">Esperado Mensual</span>
          <div class="kpi-value tabular">${fmt(expectedMonthly)}</div>
          <div class="kpi-meta">${db.incomeSources.filter((s) => s.isActive).length} fuentes (ajustado por frecuencia)</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Recibido en el Mes</span>
          <div class="kpi-value tabular text-success">${fmt(receivedMonth)}</div>
          <div class="kpi-meta">${monthEntries.length} abonos</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">${surplus > 0 ? "Excedente del Mes" : "Falta por Ingresar"}</span>
          <div class="kpi-value tabular ${surplus > 0 ? "text-success" : "text-warning"}">${surplus > 0 ? `+${fmt(surplus)}` : fmt(pending)}</div>
          <div class="kpi-meta">${expectedMonthly > 0 ? `${Math.min(100, (receivedMonth / expectedMonthly) * 100).toFixed(0)}% cumplido` : "Sin meta"}</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Total Histórico</span>
          <div class="kpi-value tabular">${fmt(historicalTotal)}</div>
          <div class="kpi-meta">${db.incomeEntries.length} registros</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Avance por Fuente</h3>
          </div>
          ${db.incomeSources.length === 0 ? `<div class="empty-state"><p>Crea una fuente de ingreso (Nómina, Freelance, Negocio).</p></div>` : `
            <div class="stack">
              ${db.incomeSources.map((src) => {
                const rec = monthEntries
                  .filter((e) => Number(e.sourceId) === Number(src.id))
                  .reduce((s, e) => s + Number(e.amount), 0);
                const exp = D.normalizeIncomeMonthly(src.expectedAmount, src.frequency);
                const pct = exp > 0 ? Math.min(100, (rec / exp) * 100) : 100;
                const fLbl = freqLabelMap[src.frequency] || "Mensual";
                return `
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;gap:6px;">
                      <span style="font-weight:600;font-size:14px;">${esc(src.name)} <span class="badge badge-neutral" style="font-size:10px;padding:1px 6px;">${esc(fLbl)}</span></span>
                      <span style="display:inline-flex;align-items:center;gap:4px;">
                        <span class="tabular" style="font-size:13px;"><strong class="text-success">${fmt(rec)}</strong>${exp > 0 ? ` / ${fmt(exp)}` : ""}</span>
                        <button type="button" class="btn btn-ghost btn-icon" style="width:26px;height:26px;min-height:26px;" data-action="edit-income-source" data-id="${src.id}" aria-label="Editar fuente">${ICONS.edit}</button>
                        <button type="button" class="btn btn-ghost btn-icon text-danger" style="width:26px;height:26px;min-height:26px;" data-action="delete-income-source" data-id="${src.id}" aria-label="Eliminar fuente">${ICONS.trash}</button>
                      </span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill" style="width:${pct.toFixed(1)}%;background:var(--accent);"></div>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          `}
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Ingresos Recibidos en el Mes</h3>
          </div>
          ${monthEntries.length === 0 ? `<div class="empty-state"><p>Sin ingresos registrados en este mes.</p></div>` : `
            <div class="list-divide">
              ${monthEntries.map((en) => {
                const src = db.incomeSources.find((s) => Number(s.id) === Number(en.sourceId));
                return `
                  <div class="item-row">
                    <div>
                      <p class="item-title">${esc(src ? src.name : "Ingreso")}</p>
                      <p class="item-sub">${formatDateShort(en.date)} ${en.notes ? `· ${esc(en.notes)}` : ""}</p>
                    </div>
                    <div class="item-right">
                      <span class="amount-income tabular">+${fmt(en.amount)}</span>
                      <button type="button" class="btn btn-ghost btn-icon" data-action="edit-income-entry" data-id="${en.id}" aria-label="Editar ingreso">${ICONS.edit}</button>
                      <button type="button" class="btn btn-ghost btn-icon text-danger" data-action="delete-income-entry" data-id="${en.id}" aria-label="Eliminar ingreso">${ICONS.trash}</button>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          `}
        </div>
      </div>
    `;
  }

  // ==================== 10. SEGUIMIENTO Y CAPTURA INTELIGENTE (GOOGLE WALLET + BANCOS) ====================
  function renderTrackingView() {
    const status = D.NativeBridge.getAutoCaptureStatus(db);
    const prefs = status.prefs || { enabled: true, googleWallet: true, banks: true, dedup120s: true };
    const logs = Array.isArray(status.logs) ? status.logs : [];
    const recordedLogs = logs.filter((l) => l.status === "recorded");
    const mergedLogs = logs.filter((l) => l.status === "merged");
    const totalCaptured = recordedLogs.reduce((s, l) => s + Number(l.amount || 0), 0);

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Google Wallet y Bancos</p>
          <h1 class="page-title">Seguimiento y Captura</h1>
          <p class="page-subtitle">Registra comprobantes, alertas bancarias y pagos de Google Wallet sin permisos riesgosos</p>
        </div>
      </div>

      <div class="track-status-card">
        <div style="display:flex;align-items:flex-start;gap:12px;flex:1;min-width:220px;">
          <span class="track-dot live" style="margin-top:6px;"></span>
          <div>
            <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;color:var(--hero-muted);">
              ACTIVO · CERO PERMISOS RESTRINGIDOS · 100% OFFLINE
            </div>
            <div style="font-size:17px;font-weight:800;color:#ffffff;margin-top:3px;">Motor de Captura Inteligente listo</div>
            <p style="margin:5px 0 0;font-size:12px;color:var(--hero-muted);line-height:1.45;">
              Comparte cualquier comprobante hacia <strong>Nómade</strong> o copia tus alertas de Google Wallet / bancos y pégalas en 1 toque. Extrae monto, comercio, tarjeta (*1234, *5678, *9012) y categoría al instante.
            </p>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="btn btn-primary" data-action="paste-clipboard-capture">
            ${ICONS.zap} Pegar del portapapeles
          </button>
          <label class="btn btn-outline" style="background:rgba(255,255,255,0.06);border-color:rgba(255,255,255,0.18);color:#ffffff;cursor:pointer;">
            ${ICONS.download} Importar .txt / .csv
            <input type="file" id="track-file-input" accept=".txt,.csv,text/plain,text/csv" style="display:none;" />
          </label>
        </div>
      </div>

      <div class="grid-kpis-3">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Gastos Capturados</span>
            <span class="kpi-icon">${ICONS.zap}</span>
          </div>
          <div class="kpi-value tabular">${recordedLogs.length}</div>
          <div class="kpi-meta">${fmt(totalCaptured)} registrados</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Duplicados Evitados</span>
            <span class="kpi-icon">${ICONS.check}</span>
          </div>
          <div class="kpi-value tabular">${mergedLogs.length}</div>
          <div class="kpi-meta">Fusión Wallet + Banco (120 s)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Tarjetas Vinculadas</span>
            <span class="kpi-icon">${ICONS.cards}</span>
          </div>
          <div class="kpi-value tabular">${db.creditCards.length}</div>
          <div class="kpi-meta">Asociación por últimos 4 dígitos</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="stack">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">3 Formas Rápidas y Seguras en Android</h3>
                <p class="card-caption">Compatible con Google Play Protect · Sin permisos bloqueados</p>
              </div>
            </div>
            <div class="list-divide">
              <div class="item-row" style="align-items:flex-start;">
                <div class="item-left" style="align-items:flex-start;">
                  <span class="cat-dot">01</span>
                  <div>
                    <div class="item-title">Compartir → Registrar gasto en Nómade</div>
                    <div class="item-sub">Desde el comprobante o mensaje de Davivienda, Nu, Nequi, Bancolombia o Google Wallet, toca <strong>Compartir</strong> y elige <strong>Nómade</strong>.</div>
                  </div>
                </div>
              </div>
              <div class="item-row" style="align-items:flex-start;">
                <div class="item-left" style="align-items:flex-start;">
                  <span class="cat-dot">02</span>
                  <div>
                    <div class="item-title">Pegar en 1 toque (individual o en lote)</div>
                    <div class="item-sub">Copia una o varias alertas SMS/correo/billetera y toca <strong>Pegar del portapapeles</strong>. También puedes mantener presionado el ícono de Nómade → <em>Captura rápida</em>.</div>
                  </div>
                </div>
              </div>
              <div class="item-row" style="align-items:flex-start;">
                <div class="item-left" style="align-items:flex-start;">
                  <span class="cat-dot">03</span>
                  <div>
                    <div class="item-title">Importar extracto o listado (.txt / .csv)</div>
                    <div class="item-sub">Carga varias transacciones de golpe; Nómade filtra códigos OTP, promociones e ingresos, y fusiona duplicados Wallet + Banco.</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="switch-row" style="border-top:1px solid var(--border);margin-top:6px;">
              <div>
                <div style="font-weight:700;font-size:13px;">Antiduplicado Wallet + Banco (120 s)</div>
                <div class="card-caption">Fusiona avisos repetidos del mismo valor en 1 solo gasto</div>
              </div>
              <button type="button" class="switch-btn ${prefs.dedup120s !== false ? "on" : ""}" data-action="toggle-track-pref" data-pref="dedup120s" aria-label="Antiduplicado"></button>
            </div>

            <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);">
              <div class="kpi-label" style="margin-bottom:8px;">Bancos y Billeteras Reconocidos</div>
              <div class="track-chip-row">
                ${D.AUTO_CAPTURE_SOURCES.filter((s) => s.kind !== "auto").map((s) => `
                  <span class="track-chip active">${esc(s.label)}</span>
                `).join("")}
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Asociación Automática de Tarjetas</h3>
                <p class="card-caption">Detecta los últimos 4 dígitos en la alerta y asigna la tarjeta</p>
              </div>
            </div>
            ${db.creditCards.length === 0 ? `<div class="empty-state"><p>Agrega tus tarjetas en la sección Tarjetas para asociarlas automáticamente.</p></div>` : `
              <div class="list-divide">
                ${db.creditCards.map((c) => {
                  const m4 = String(c.name).match(/(\d{4})/);
                  return `
                    <div class="item-row" style="padding:8px 0;">
                      <div class="item-left">
                        <span style="width:10px;height:10px;border-radius:50%;background:${esc(c.color || "#71717a")};flex-shrink:0;"></span>
                        <div>
                          <div class="item-title">${esc(c.name)}</div>
                          <div class="item-sub">${esc(c.bank)} · Corte día ${c.cutoffDay}</div>
                        </div>
                      </div>
                      <span class="badge badge-neutral">${m4 ? `Terminada en •${m4[1]}` : `Por banco (${esc(c.bank)})`}</span>
                    </div>
                  `;
                }).join("")}
              </div>
            `}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Pegar Alerta, Comprobante o Bloque de Gastos</h3>
              <p class="card-caption">Pega una o varias líneas de notificaciones (una por línea) o toca un ejemplo para probar</p>
            </div>
          </div>

          <div class="track-chip-row" style="margin-bottom:12px;">
            ${D.AUTO_CAPTURE_SAMPLES.map((sp) => `
              <button type="button" class="track-sample-btn" data-action="run-track-sample" data-sample-id="${esc(sp.id)}">
                ${ICONS.zap} ${esc(sp.label)}
              </button>
            `).join("")}
          </div>

          <form id="track-test-form" class="form-grid" style="gap:10px;">
            <div class="form-row-2">
              <div class="field">
                <label>Fuente (opcional)</label>
                <select class="select" name="sourcePkg">
                  ${D.AUTO_CAPTURE_SOURCES.map((s) => `<option value="${esc(s.pkg)}">${esc(s.label)}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label>Comercio / Título (opcional)</label>
                <input type="text" class="input" name="title" placeholder="Ej. Juan Valdez Café" />
              </div>
            </div>
            <div class="field">
              <label>Texto de notificación o comprobante (soporta varias líneas) *</label>
              <textarea class="textarea" name="body" rows="4" required placeholder="Ej. Compra aprobada por $38.500 en CREPES con tarjeta *1234&#10;O pega varias alertas de tu banco / Google Wallet (una por línea)..."></textarea>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" data-action="paste-clipboard-capture">Pegar portapapeles</button>
              <button type="submit" class="btn btn-primary btn-sm">${ICONS.zap} Procesar y registrar</button>
            </div>
          </form>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Historial de Capturas</h3>
            <p class="card-caption">Últimos movimientos detectados y registrados en Gastos</p>
          </div>
          <span class="badge badge-neutral">${logs.length} eventos</span>
        </div>

        ${logs.length === 0 ? `
          <div class="empty-state">
            <p style="margin:0 0 4px;font-weight:700;color:var(--text);">Aún no hay capturas registradas</p>
            <p style="margin:0;">Comparte un comprobante hacia Nómade, pega tus alertas arriba o toca un ejemplo para ver la detección automática.</p>
          </div>
        ` : `
          <div class="list-divide">
            ${logs.map((l) => {
              const statusLabel =
                l.status === "recorded" ? "Registrado"
                  : l.status === "merged" ? "Fusionado (sin duplicar)"
                    : l.status === "ignored_income" ? "Ingreso omitido"
                      : "Deshecho";
              const badgeCls =
                l.status === "recorded" ? "badge-success"
                  : l.status === "merged" ? "badge-neutral"
                    : "badge-warning";
              return `
                <div class="item-row">
                  <div class="item-left">
                    <span class="cat-dot">${esc(String(l.sourceLabel || "AU").slice(0, 2).toUpperCase())}</span>
                    <div style="min-width:0;">
                      <p class="item-title">
                        ${esc(l.merchant)}
                        <span class="auto-tag">${ICONS.zap} ${esc(l.sourceLabel)}</span>
                      </p>
                      <p class="item-sub">
                        <span class="badge ${badgeCls}" style="padding:1px 7px;font-size:10px;">${statusLabel}</span>
                        ${l.categoryName ? ` · ${esc(l.categoryName)}` : ""}
                        ${l.matchedCardName ? ` · 💳 ${esc(l.matchedCardName)}` : l.cardLast4 ? ` · Tarjeta •${esc(l.cardLast4)}` : ""}
                        ${l.timestamp ? ` · ${esc(String(l.timestamp).replace("T", " ").slice(5, 16))}` : ""}
                      </p>
                    </div>
                  </div>
                  <div class="item-right">
                    <span class="amount-expense tabular">${fmt(l.amount)}</span>
                    ${l.status === "recorded" && l.expenseId ? `
                      <button type="button" class="btn btn-outline btn-sm" data-action="undo-auto-expense" data-log-id="${l.id}" data-expense-id="${l.expenseId}">Deshacer</button>
                    ` : ""}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `}
      </div>
    `;
  }

  // ==================== 11. RECORDATORIOS Y CONFIGURACIÓN ====================
  function renderNotificationsView() {
    const list = buildNotificationsList();
    const unreadCount = list.filter((x) => x.unread).length;

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Centro de Avisos y Preferencias</p>
          <h1 class="page-title">Recordatorios y Ajustes</h1>
        </div>
        <div class="header-controls">
          ${unreadCount > 0 ? `<button type="button" class="btn btn-outline btn-sm" data-action="mark-all-read">Marcar todo leído (${unreadCount})</button>` : ""}
          <button type="button" class="btn btn-primary btn-sm" data-action="test-native-notification">${ICONS.bell} Probar aviso</button>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Bandeja Inteligente</h3>
              <p class="card-caption">Alertas de tarjetas, presupuestos y educación financiera</p>
            </div>
          </div>
          <div class="list-divide">
            ${list.map((item) => `
              <div class="item-row" style="align-items:flex-start;opacity:${item.unread ? "1" : "0.68"};">
                <div style="flex:1;">
                  <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
                    <span class="badge ${item.badgeClass}">${esc(item.badge)}</span>
                    ${item.unread ? `<span style="width:7px;height:7px;border-radius:50%;background:var(--accent);"></span>` : ""}
                  </div>
                  <p class="item-title" style="white-space:normal;">${esc(item.title)}</p>
                  <p class="item-sub" style="margin-top:4px;">${esc(item.body)}</p>
                </div>
              </div>
            `).join("")}
          </div>
        </div>

        <div class="stack">
          <div class="card">
            <h3 class="card-title" style="margin-bottom:12px;">Preferencias de la Aplicación</h3>
            <div class="field" style="margin-bottom:12px;">
              <label>Moneda Principal</label>
              <select class="select" id="settings-currency">
                ${Object.values(D.CURRENCIES).map((c) => `<option value="${c.code}" ${db.settings.currency === c.code ? "selected" : ""}>${esc(c.label)}</option>`).join("")}
              </select>
            </div>

            <div class="switch-row">
              <div>
                <div style="font-weight:600;font-size:14px;">Modo Oscuro</div>
                <div class="card-caption">Adapta la interfaz y la barra de estado Android</div>
              </div>
              <button type="button" class="switch-btn ${db.settings.theme === "dark" ? "on" : ""}" data-action="toggle-theme" aria-label="Alternar modo oscuro"></button>
            </div>

            <div class="switch-row">
              <div>
                <div style="font-weight:600;font-size:14px;">Alertas de Tarjetas y Estrategia 45 Días</div>
                <div class="card-caption">Aviso 5 días antes de la fecha límite de pago</div>
              </div>
              <button type="button" class="switch-btn ${db.settings.enableCardAlerts ? "on" : ""}" data-action="toggle-card-alerts"></button>
            </div>

            <div class="switch-row">
              <div>
                <div style="font-weight:600;font-size:14px;">Señales de Conocimiento</div>
                <div class="card-caption">Cápsulas estratégicas en tu centro de señales</div>
              </div>
              <button type="button" class="switch-btn ${db.settings.enableFinancialTips ? "on" : ""}" data-action="toggle-tips"></button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ==================== MODALES DE CREACIÓN Y EDICIÓN ====================
  function renderModal() {
    const host = document.getElementById("modal-root");
    if (!host) return;
    if (!state.modal) {
      host.innerHTML = "";
      return;
    }

    const { type, data = {} } = state.modal;
    let title = "";
    let bodyHTML = "";

    if (type === "expense") {
      const editing = data.editing || null;
      const method = data.paymentMethod || (editing ? editing.paymentMethod : "cash");
      const selectedCardId = data.creditCardId !== undefined ? data.creditCardId : (editing?.creditCardId || db.creditCards[0]?.id || "");
      const activeCard = db.creditCards.find((c) => String(c.id) === String(selectedCardId));
      const cardHint = activeCard ? D.calcCardCycle(activeCard, new Date()) : null;
      const curInstallments = Math.max(1, Number(data.installments || editing?.installments || 1));

      title = editing ? "Editar Gasto" : "Nuevo Gasto";
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="form-row-2">
            <div class="field">
              <label>Monto Total (${db.settings.currency}) *</label>
              <input type="number" class="input" name="amount" step="any" min="1" required value="${editing ? editing.amount : (data.amount || "")}" placeholder="Ej. 85000"/>
            </div>
            <div class="field">
              <label>Tu Aporte Personal (opcional)</label>
              <input type="number" class="input" name="personalAmount" step="any" min="0" value="${editing && editing.personalAmount !== editing.amount ? editing.personalAmount : ""}" placeholder="Igual al total"/>
            </div>
          </div>
          <div class="field">
            <label>Descripción *</label>
            <input type="text" class="input" name="description" required value="${esc(editing ? editing.description : (data.description || ""))}" placeholder="Ej. Almuerzo, Mercado, Uber..."/>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Categoría *</label>
              <select class="select" name="categoryId" required>
                ${db.categories.map((c) => `<option value="${c.id}" ${Number(editing?.categoryId || data.categoryId || db.categories[0]?.id || 1) === Number(c.id) ? "selected" : ""}>${c.parentId ? "↳ " : ""}${esc(c.name)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Fecha *</label>
              <input type="date" class="input" name="date" required value="${editing ? editing.date : (data.date || D.getTodayISO())}"/>
            </div>
          </div>
          <div class="field">
            <label>Método de Pago</label>
            <div class="segmented">
              <button type="button" class="${method === "cash" ? "active" : ""}" data-modal-method="cash">💵 Efectivo / Débito</button>
              <button type="button" class="${method === "card" ? "active" : ""}" data-modal-method="card">💳 Tarjeta de Crédito</button>
            </div>
          </div>
          ${method === "card" ? `
            <div class="form-row-2">
              <div class="field">
                <label>Tarjeta Utilizada</label>
                ${db.creditCards.length > 0 ? `
                  <select class="select" name="creditCardId" id="modal-card-select">
                    ${db.creditCards.map((c) => `<option value="${c.id}" ${String(selectedCardId) === String(c.id) ? "selected" : ""}>${esc(c.name)} (${esc(c.bank)} · Corte día ${c.cutoffDay})</option>`).join("")}
                  </select>
                ` : `
                  <select class="select" name="bank">
                    ${D.COLOMBIAN_BANKS.map((b) => `<option value="${esc(b)}">${esc(b)}</option>`).join("")}
                  </select>
                `}
              </div>
              <div class="field">
                <label>Número de Cuotas</label>
                <input type="number" class="input" name="installments" min="1" max="36" value="${curInstallments}"/>
              </div>
            </div>
            ${cardHint ? `<div class="card-caption text-success" style="margin-top:-4px;">✨ A 1 cuota con ${esc(activeCard.name)} obtienes <strong>${cardHint.freeDaysToday} días a 0% interés</strong>. Si difieres a 2+ cuotas, Nómade proyectará el pago mensual en Tarjetas.</div>` : ""}
          ` : ""}
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">${editing ? "Guardar Cambios" : "Registrar Gasto"}</button>
          </div>
        </form>
      `;
    } else if (type === "budget") {
      const editing = data.editing || null;
      const roots = db.categories.filter((c) => !c.parentId);
      title = editing ? "Editar Presupuesto" : "Nuevo Presupuesto Mensual";
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="field">
            <label>Categoría Principal *</label>
            <select class="select" name="categoryId" ${editing ? "disabled" : ""} required>
              ${roots.map((c) => `<option value="${c.id}" ${Number(editing?.categoryId) === Number(c.id) ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label>Monto Límite para ${esc(formatMonthLabel(state.month))} *</label>
            <input type="number" class="input" name="amount" min="1" step="any" required value="${editing ? editing.amount : ""}" placeholder="Ej. 900000"/>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">Guardar Presupuesto</button>
          </div>
        </form>
      `;
    } else if (type === "card") {
      const editing = data.editing || null;
      const usedColors = new Set(db.creditCards.map((c) => String(c.color || "").toLowerCase()));
      const nextUnused = (D.CARD_COLORS.find((c) => !usedColors.has(c.value.toLowerCase())) || D.CARD_COLORS[0]).value;
      const selColor = data.color || editing?.color || nextUnused;
      title = editing ? "Editar Tarjeta" : "Nueva Tarjeta de Crédito";
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="form-row-2">
            <div class="field">
              <label>Nombre de la Tarjeta *</label>
              <input type="text" class="input" name="name" required value="${esc(editing?.name || data.name || "")}" placeholder="Ej. Nu Morada"/>
            </div>
            <div class="field">
              <label>Entidad / Banco *</label>
              <select class="select" name="bank">
                ${D.COLOMBIAN_BANKS.map((b) => `<option value="${esc(b)}" ${(editing?.bank || data.bank) === b ? "selected" : ""}>${esc(b)}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Día de Corte (1–31) *</label>
              <input type="number" class="input" name="cutoffDay" min="1" max="31" required value="${editing?.cutoffDay || data.cutoffDay || 15}"/>
            </div>
            <div class="field">
              <label>Día Límite de Pago (1–31) *</label>
              <input type="number" class="input" name="paymentDay" min="1" max="31" required value="${editing?.paymentDay || data.paymentDay || 2}"/>
            </div>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Cupo Total (opcional)</label>
              <input type="number" class="input" name="creditLimit" min="0" step="any" value="${editing?.creditLimit ? editing.creditLimit : ""}" placeholder="Ej. 8000000"/>
            </div>
            <div class="field">
              <label>Cuota de Manejo / Mes (opcional)</label>
              <input type="number" class="input" name="handlingFee" min="0" step="any" value="${editing?.handlingFee ? editing.handlingFee : ""}" placeholder="0 si es exenta"/>
            </div>
          </div>
          <div class="field">
            <label>Color de Tarjeta</label>
            <input type="hidden" name="color" value="${esc(selColor)}"/>
            <div class="color-swatches">
              ${D.CARD_COLORS.map((c) => `<button type="button" class="swatch-btn ${selColor === c.value ? "selected" : ""}" style="background:${c.value};" data-swatch="${c.value}" title="${esc(c.label)}"></button>`).join("")}
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">${editing ? "Actualizar" : "Agregar Tarjeta"}</button>
          </div>
        </form>
      `;
    } else if (type === "debt") {
      const editing = data.editing || null;
      title = editing ? "Editar Préstamo" : "Nuevo Préstamo / Deuda";
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="field">
            <label>Nombre de la Obligación *</label>
            <input type="text" class="input" name="name" required value="${esc(editing?.name || "")}" placeholder="Ej. Crédito Vehículo, Tarjeta Bancolombia"/>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Monto Principal *</label>
              <input type="number" class="input" name="principal" min="1" step="any" required value="${editing?.principal || ""}" placeholder="Ej. 12000000"/>
            </div>
            <div class="field">
              <label>Tasa Mensual (%) *</label>
              <input type="number" class="input" name="monthlyRate" min="0" max="20" step="0.01" required value="${editing?.monthlyRate ?? 1.4}" placeholder="Ej. 1.35"/>
            </div>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Plazo (meses) *</label>
              <input type="number" class="input" name="termMonths" min="1" max="360" required value="${editing?.termMonths || 24}"/>
            </div>
            <div class="field">
              <label>Fecha de Inicio *</label>
              <input type="date" class="input" name="startDate" required value="${editing?.startDate || D.getTodayISO()}"/>
            </div>
          </div>
          <div class="field">
            <label>Descripción (opcional)</label>
            <input type="text" class="input" name="description" value="${esc(editing?.description || "")}" placeholder="Notas del préstamo..."/>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">${editing ? "Guardar Cambios" : "Registrar Deuda"}</button>
          </div>
        </form>
      `;
    } else if (type === "debt-payment") {
      const editing = data.editing || null;
      const targetDebtId = editing ? editing.debtId : data.debtId;
      const debt = db.debts.find((d) => Number(d.id) === Number(targetDebtId));
      const prog = debt ? D.calcDebtProgress(debt, db.debtPayments.filter((p) => Number(p.debtId) === Number(debt.id))) : null;
      title = editing ? `Editar Abono — ${debt ? debt.name : ""}` : `Registrar Abono — ${debt ? debt.name : ""}`;
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="field">
            <label>Monto del Pago *</label>
            <input type="number" class="input" name="amount" min="1" step="any" required value="${editing ? editing.amount : (prog ? Math.round(prog.cuota) : "")}"/>
          </div>
          <div class="field">
            <label>Fecha de Pago *</label>
            <input type="date" class="input" name="paymentDate" required value="${editing ? editing.paymentDate : D.getTodayISO()}"/>
          </div>
          <div class="field">
            <label>Nota (opcional)</label>
            <input type="text" class="input" name="notes" value="${esc(editing?.notes || "")}" placeholder="Ej. Cuota mensual o abono extra a capital"/>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">${editing ? "Guardar Cambios" : "Registrar Pago"}</button>
          </div>
        </form>
      `;
    } else if (type === "category") {
      const editing = data.editing || null;
      const parentId = data.parentId !== undefined ? data.parentId : (editing?.parentId || "");
      const selColor = data.color || editing?.color || "#a1a1aa";
      const roots = db.categories.filter((c) => !c.parentId && Number(c.id) !== Number(editing?.id));
      title = editing ? "Editar Categoría" : (parentId ? "Nueva Subcategoría" : "Nueva Categoría");
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="field">
            <label>Nombre *</label>
            <input type="text" class="input" name="name" required value="${esc(editing?.name || data.name || "")}" placeholder="Ej. Mascotas, Gimnasio..."/>
          </div>
          <div class="field">
            <label>Categoría Principal (opcional)</label>
            <select class="select" name="parentId">
              <option value="">Sin padre — es categoría principal</option>
              ${roots.map((r) => `<option value="${r.id}" ${String(parentId) === String(r.id) ? "selected" : ""}>${esc(r.name)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label>Tono</label>
            <input type="hidden" name="color" value="${esc(selColor)}"/>
            <div class="color-swatches">
              ${["#f4f4f5", "#d4d4d8", "#a1a1aa", "#71717a", "#52525b", "#3f3f46", "#27272a", "#18181b"].map((col) => `
                <button type="button" class="swatch-btn ${selColor === col ? "selected" : ""}" style="background:${col};border:1px solid var(--border-strong);" data-swatch="${col}"></button>
              `).join("")}
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">Guardar</button>
          </div>
        </form>
      `;
    } else if (type === "savings-acc") {
      const editing = data.editing || null;
      const inst = data.institution || editing?.institution || "Nu";
      const rate = data.annualRate !== undefined ? data.annualRate : (editing ? editing.annualRate : D.SUGGESTED_EA_RATES[inst]);
      const selColor = data.color || editing?.color || "#a1a1aa";
      title = editing ? "Editar Cuenta de Ahorro" : "Nueva Cuenta de Ahorro";
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="field">
            <label>Nombre de la Cuenta / Cajita *</label>
            <input type="text" class="input" name="name" required value="${esc(editing?.name || data.name || "")}" placeholder="Ej. Cajita Fondo Emergencia"/>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Entidad *</label>
              <select class="select" name="institution" id="modal-sav-inst">
                ${D.COLOMBIAN_BANKS.map((b) => `<option value="${esc(b)}" ${inst === b ? "selected" : ""}>${esc(b)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Tasa Anual E.A. (%) *</label>
              <input type="number" class="input" name="annualRate" id="modal-sav-rate" step="0.01" min="0" max="100" value="${rate}"/>
            </div>
          </div>
          <div class="field">
            <label>${editing ? "Saldo Actual" : "Saldo Inicial"} *</label>
            <input type="number" class="input" name="balance" step="any" min="0" required value="${editing ? editing.balance : (data.balance || 0)}"/>
          </div>
          <div class="field">
            <label>Tono</label>
            <input type="hidden" name="color" value="${esc(selColor)}"/>
            <div class="color-swatches">
              ${["#f4f4f5", "#d4d4d8", "#a1a1aa", "#71717a", "#52525b", "#3f3f46", "#27272a", "#18181b"].map((col) => `<button type="button" class="swatch-btn ${selColor === col ? "selected" : ""}" style="background:${col};border:1px solid var(--border-strong);" data-swatch="${col}"></button>`).join("")}
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">${editing ? "Actualizar" : "Crear Cuenta"}</button>
          </div>
        </form>
      `;
    } else if (type === "savings-goal") {
      const editing = data.editing || null;
      title = editing ? "Editar Meta de Ahorro" : "Nueva Meta de Ahorro";
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="field">
            <label>Nombre de la Meta *</label>
            <input type="text" class="input" name="name" required value="${esc(editing?.name || "")}" placeholder="Ej. Vacaciones, Cuota Inicial..."/>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Monto Objetivo (opcional)</label>
              <input type="number" class="input" name="targetAmount" min="0" step="any" value="${editing?.targetAmount || ""}" placeholder="Sin límite"/>
            </div>
            <div class="field">
              <label>${editing ? "Ahorrado Actual" : "Ahorrado Inicial"}</label>
              <input type="number" class="input" name="currentAmount" min="0" step="any" value="${editing ? editing.currentAmount : 0}"/>
            </div>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Cuenta Vinculada</label>
              <select class="select" name="accountId">
                <option value="">Sin cuenta específica</option>
                ${db.savingsAccounts.map((a) => `<option value="${a.id}" ${String(editing?.accountId || "") === String(a.id) ? "selected" : ""}>${esc(a.name)} (${esc(a.institution)})</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Fecha Límite (opcional)</label>
              <input type="date" class="input" name="deadline" value="${esc(editing?.deadline || "")}"/>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">${editing ? "Guardar Cambios" : "Crear Meta"}</button>
          </div>
        </form>
      `;
    } else if (type === "savings-tx") {
      title = "Registrar Movimiento de Ahorro";
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="form-row-2">
            <div class="field">
              <label>Tipo *</label>
              <select class="select" name="txType">
                <option value="deposit">Depósito (+)</option>
                <option value="withdrawal">Retiro (−)</option>
              </select>
            </div>
            <div class="field">
              <label>Monto *</label>
              <input type="number" class="input" name="amount" min="1" step="any" required placeholder="Ej. 300000"/>
            </div>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Cuenta de Ahorro *</label>
              <select class="select" name="accountId" required>
                ${db.savingsAccounts.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Abonar también a Meta</label>
              <select class="select" name="goalId">
                <option value="">Ninguna</option>
                ${db.savingsGoals.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Fecha *</label>
              <input type="date" class="input" name="date" required value="${D.getTodayISO()}"/>
            </div>
            <div class="field">
              <label>Nota</label>
              <input type="text" class="input" name="notes" placeholder="Ej. Ahorro quincena"/>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">Guardar Movimiento</button>
          </div>
        </form>
      `;
    } else if (type === "income-source") {
      const editing = data.editing || null;
      title = editing ? "Editar Fuente de Ingreso" : "Nueva Fuente de Ingreso";
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="field">
            <label>Nombre de la Fuente *</label>
            <input type="text" class="input" name="name" required value="${esc(editing?.name || "")}" placeholder="Ej. Nómina Empresa, Consultoría..."/>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Categoría</label>
              <select class="select" name="category">
                ${D.INCOME_CATEGORIES.map((c) => `<option value="${c.value}" ${(editing?.category || "salary") === c.value ? "selected" : ""}>${esc(c.label)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Frecuencia</label>
              <select class="select" name="frequency">
                ${D.INCOME_FREQUENCIES.map((f) => `<option value="${f.value}" ${(editing?.frequency || "monthly") === f.value ? "selected" : ""}>${esc(f.label)}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="field">
            <label>Monto Esperado por Periodo (según frecuencia)</label>
            <input type="number" class="input" name="expectedAmount" min="0" step="any" value="${editing?.expectedAmount || ""}" placeholder="Ej. 2250000 si es quincenal"/>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">${editing ? "Guardar Cambios" : "Crear Fuente"}</button>
          </div>
        </form>
      `;
    } else if (type === "income-entry") {
      const editing = data.editing || null;
      title = editing ? "Editar Ingreso Recibido" : "Registrar Ingreso Recibido";
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="field">
            <label>Fuente de Ingreso *</label>
            <select class="select" name="sourceId" required>
              ${db.incomeSources.map((s) => `<option value="${s.id}" ${Number(editing?.sourceId) === Number(s.id) ? "selected" : ""}>${esc(s.name)}</option>`).join("")}
            </select>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Monto Recibido *</label>
              <input type="number" class="input" name="amount" min="1" step="any" required value="${editing ? editing.amount : ""}" placeholder="Ej. 2400000"/>
            </div>
            <div class="field">
              <label>Fecha *</label>
              <input type="date" class="input" name="date" required value="${editing ? editing.date : D.getTodayISO()}"/>
            </div>
          </div>
          <div class="field">
            <label>Notas (opcional)</label>
            <input type="text" class="input" name="notes" value="${esc(editing?.notes || "")}" placeholder="Ej. Pago primera quincena"/>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">${editing ? "Guardar Cambios" : "Registrar Ingreso"}</button>
          </div>
        </form>
      `;
    } else if (type === "recurring") {
      const editing = data.editing || null;
      const rKind = data.kind || editing?.kind || "expense";
      title = editing ? "Editar Compromiso Recurrente" : "Nuevo Compromiso Fijo / Suscripción";
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="field">
            <label>Tipo</label>
            <div class="segmented">
              <button type="button" class="${rKind === "expense" ? "active" : ""}" data-modal-rec-kind="expense">Gasto Fijo</button>
              <button type="button" class="${rKind === "income" ? "active" : ""}" data-modal-rec-kind="income">Ingreso Fijo</button>
            </div>
          </div>
          <div class="field">
            <label>Nombre *</label>
            <input type="text" class="input" name="name" required value="${esc(data.name ?? editing?.name ?? "")}" placeholder="Ej. Arriendo, Internet, Netflix, Nómina..."/>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Monto Mensual (${db.settings.currency}) *</label>
              <input type="number" class="input" name="amount" min="1" step="any" required value="${data.amount ?? editing?.amount ?? ""}" placeholder="Ej. 1200000"/>
            </div>
            <div class="field">
              <label>Día del Mes (1–31) *</label>
              <input type="number" class="input" name="dayOfMonth" min="1" max="31" required value="${data.dayOfMonth ?? editing?.dayOfMonth ?? 1}"/>
            </div>
          </div>
          ${rKind === "expense" ? `
            <div class="form-row-2">
              <div class="field">
                <label>Categoría *</label>
                <select class="select" name="categoryId" required>
                  ${db.categories.map((c) => `<option value="${c.id}" ${Number(editing?.categoryId || db.categories[0]?.id || 1) === Number(c.id) ? "selected" : ""}>${c.parentId ? "↳ " : ""}${esc(c.name)}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label>Medio de Pago</label>
                <select class="select" name="paymentMethod">
                  <option value="cash" ${(editing?.paymentMethod || "cash") === "cash" ? "selected" : ""}>Efectivo / Débito</option>
                  <option value="card" ${editing?.paymentMethod === "card" ? "selected" : ""}>Tarjeta de Crédito</option>
                </select>
              </div>
            </div>
            ${db.creditCards.length > 0 ? `
              <div class="field">
                <label>Tarjeta (si aplica)</label>
                <select class="select" name="creditCardId">
                  <option value="">Ninguna / Efectivo</option>
                  ${db.creditCards.map((c) => `<option value="${c.id}" ${String(editing?.creditCardId || "") === String(c.id) ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
                </select>
              </div>
            ` : ""}
          ` : `
            <div class="field">
              <label>Fuente de Ingreso</label>
              <select class="select" name="sourceId">
                ${db.incomeSources.length > 0
                  ? db.incomeSources.map((s) => `<option value="${s.id}" ${Number(editing?.sourceId) === Number(s.id) ? "selected" : ""}>${esc(s.name)}</option>`).join("")
                  : `<option value="">Se creará fuente automática</option>`}
              </select>
            </div>
          `}
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">${editing ? "Guardar Cambios" : "Guardar Recurrente"}</button>
          </div>
        </form>
      `;
    } else if (type === "confirm") {
      title = data.title || "Confirmar acción";
      bodyHTML = `
        <div class="confirm-danger-box">${esc(data.body || "")}</div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
          <button type="button" class="btn btn-primary" style="background:var(--danger);border-color:var(--danger);color:#fff;" data-action="confirm-danger-ok">${esc(data.confirmLabel || "Confirmar")}</button>
        </div>
      `;
    } else if (type === "global-search") {
      title = "Búsqueda Global en Nómade";
      const q = String(state.globalSearchQuery || "").trim().toLowerCase();
      const hits = [];
      if (q.length >= 1) {
        (db.expenses || []).forEach((e) => {
          const cat = getCategoryById(e.categoryId);
          if (String(e.description || "").toLowerCase().includes(q) || cat.name.toLowerCase().includes(q) || String(e.bank || "").toLowerCase().includes(q)) {
            hits.push({ kind: "Gasto", title: e.description, sub: `${cat.name} · ${e.date}`, amount: `−${fmt(e.personalAmount ?? e.amount)}`, route: "expenses", month: String(e.date || "").slice(0, 7) });
          }
        });
        (db.incomeEntries || []).forEach((en) => {
          const src = db.incomeSources.find((s) => Number(s.id) === Number(en.sourceId));
          if (String(src?.name || "").toLowerCase().includes(q) || String(en.notes || "").toLowerCase().includes(q)) {
            hits.push({ kind: "Ingreso", title: src ? src.name : "Ingreso", sub: `${en.date}${en.notes ? ` · ${en.notes}` : ""}`, amount: `+${fmt(en.amount)}`, route: "income", month: String(en.date || "").slice(0, 7) });
          }
        });
        (db.creditCards || []).forEach((c) => {
          if (String(c.name || "").toLowerCase().includes(q) || String(c.bank || "").toLowerCase().includes(q)) {
            hits.push({ kind: "Tarjeta", title: c.name, sub: `${c.bank} · Corte día ${c.cutoffDay}`, amount: c.creditLimit ? `Cupo ${fmt(c.creditLimit)}` : "", route: "cards", month: "" });
          }
        });
        (db.debts || []).forEach((d) => {
          if (String(d.name || "").toLowerCase().includes(q) || String(d.description || "").toLowerCase().includes(q)) {
            hits.push({ kind: "Préstamo", title: d.name, sub: `${d.monthlyRate}% mensual · ${d.termMonths}m`, amount: fmt(d.principal), route: "debts", month: "" });
          }
        });
        (db.savingsAccounts || []).forEach((a) => {
          if (String(a.name || "").toLowerCase().includes(q) || String(a.institution || "").toLowerCase().includes(q)) {
            hits.push({ kind: "Ahorro", title: a.name, sub: `${a.institution} · ${a.annualRate}% E.A.`, amount: fmt(a.balance), route: "savings", month: "" });
          }
        });
        (db.recurringItems || []).forEach((r) => {
          if (String(r.name || "").toLowerCase().includes(q)) {
            hits.push({ kind: "Recurrente", title: r.name, sub: `Día ${r.dayOfMonth} · ${r.kind === "income" ? "Ingreso" : "Gasto"}`, amount: fmt(r.amount), route: "dashboard", month: "" });
          }
        });
        if (window.NomadeLifeOS && typeof window.NomadeLifeOS.getGlobalSearchHits === "function") {
          hits.push(...window.NomadeLifeOS.getGlobalSearchHits(db, q));
        }
      }
      bodyHTML = `
        <div class="field">
          <input type="search" class="input" id="global-search-input" value="${esc(state.globalSearchQuery)}" placeholder="Busca gastos, tareas, hábitos, entrenos, tarjetas, deudas..." autofocus/>
        </div>
        <div class="global-search-results">
          ${!q ? `<div class="empty-state" style="padding:18px 8px;"><p>Escribe una palabra (ej. mercado, Nu, pierna, informe, arriendo) para saltar directo al registro.</p></div>`
            : hits.length === 0 ? `<div class="empty-state" style="padding:18px 8px;"><p>Sin resultados para "${esc(state.globalSearchQuery)}".</p></div>`
            : `<div class="list-divide">${hits.slice(0, 20).map((h) => `
              <button type="button" class="item-row" style="width:100%;background:transparent;border:none;text-align:left;cursor:pointer;color:var(--text);" data-action="jump-search-hit" data-route="${esc(h.route)}" data-month="${esc(h.month)}">
                <div>
                  <p class="item-title"><span class="badge badge-neutral" style="margin-right:6px;">${esc(h.kind)}</span>${esc(h.title)}</p>
                  <p class="item-sub">${esc(h.sub)}</p>
                </div>
                <strong class="tabular">${esc(h.amount)}</strong>
              </button>
            `).join("")}</div>`}
        </div>
      `;
    }

    host.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-sheet">
          <div class="modal-head">
            <h2 class="modal-title">${esc(title)}</h2>
            <button type="button" class="btn btn-ghost btn-icon" data-action="close-modal">${ICONS.close}</button>
          </div>
          ${bodyHTML}
        </div>
      </div>
    `;

    bindModalEvents();
  }

  function bindModalEvents() {
    const form = document.getElementById("modal-form");
    const backdrop = document.getElementById("modal-backdrop");
    if (backdrop) {
      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop) {
          state.modal = null;
          renderModal();
        }
      });
    }

    const gSearch = document.getElementById("global-search-input");
    if (gSearch) {
      gSearch.addEventListener("input", (e) => {
        state.globalSearchQuery = e.target.value;
        const pos = e.target.selectionStart;
        renderModal();
        const next = document.getElementById("global-search-input");
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      });
    }

    document.querySelectorAll("[data-modal-rec-kind]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!form) return;
        const fd = new FormData(form);
        state.modal.data = {
          ...state.modal.data,
          name: fd.get("name"),
          amount: fd.get("amount"),
          dayOfMonth: fd.get("dayOfMonth"),
          kind: btn.getAttribute("data-modal-rec-kind")
        };
        renderModal();
      });
    });

    document.querySelectorAll("[data-modal-method]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!form) return;
        const fd = new FormData(form);
        state.modal.data = {
          ...state.modal.data,
          amount: fd.get("amount"),
          description: fd.get("description"),
          categoryId: fd.get("categoryId"),
          date: fd.get("date"),
          installments: fd.get("installments") || 1,
          paymentMethod: btn.getAttribute("data-modal-method")
        };
        renderModal();
      });
    });

    const cardSel = document.getElementById("modal-card-select");
    if (cardSel && form) {
      cardSel.addEventListener("change", () => {
        const fd = new FormData(form);
        state.modal.data = {
          ...state.modal.data,
          amount: fd.get("amount"),
          description: fd.get("description"),
          categoryId: fd.get("categoryId"),
          date: fd.get("date"),
          installments: fd.get("installments") || 1,
          paymentMethod: "card",
          creditCardId: cardSel.value
        };
        renderModal();
      });
    }

    const savInst = document.getElementById("modal-sav-inst");
    const savRate = document.getElementById("modal-sav-rate");
    if (savInst && savRate) {
      savInst.addEventListener("change", () => {
        const suggested = D.SUGGESTED_EA_RATES[savInst.value];
        if (suggested !== undefined) savRate.value = suggested;
      });
    }

    document.querySelectorAll("[data-swatch]").forEach((sw) => {
      sw.addEventListener("click", () => {
        const color = sw.getAttribute("data-swatch");
        const hidden = form?.querySelector('input[name="color"]');
        if (hidden) hidden.value = color;
        document.querySelectorAll("[data-swatch]").forEach((b) => b.classList.remove("selected"));
        sw.classList.add("selected");
      });
    });

    if (form) {
      form.addEventListener("submit", (ev) => {
        ev.preventDefault();
        handleModalSubmit(new FormData(form));
      });
    }
  }

  function handleModalSubmit(fd) {
    const { type, data = {} } = state.modal;

    if (type === "expense") {
      const amount = Number(fd.get("amount"));
      if (!Number.isFinite(amount) || amount <= 0) {
        showToast("Ingresa un monto mayor a 0");
        return;
      }
      const rawPersonal = fd.get("personalAmount");
      const personalAmount = rawPersonal !== "" && rawPersonal != null ? Number(rawPersonal) : amount;
      if (!Number.isFinite(personalAmount) || personalAmount < 0 || personalAmount > amount) {
        showToast("El aporte personal debe estar entre 0 y el monto total");
        return;
      }
      const method = data.paymentMethod || (data.editing ? data.editing.paymentMethod : "cash");
      let creditCardId = null;
      let bank = null;
      let installments = 1;
      if (method === "card") {
        installments = Math.min(36, Math.max(1, parseInt(fd.get("installments") || "1", 10) || 1));
        if (fd.get("creditCardId")) {
          creditCardId = Number(fd.get("creditCardId"));
          const cardObj = db.creditCards.find((c) => Number(c.id) === creditCardId);
          bank = cardObj ? cardObj.bank : null;
        } else {
          bank = fd.get("bank") || "Otro";
        }
      }

      const payload = {
        amount,
        personalAmount,
        description: String(fd.get("description")).trim(),
        categoryId: Number(fd.get("categoryId")) || (db.categories[0]?.id || 1),
        date: String(fd.get("date")),
        paymentMethod: method,
        creditCardId,
        bank,
        installments
      };

      if (data.editing) {
        db.expenses = db.expenses.map((e) => (e.id === data.editing.id ? { ...e, ...payload } : e));
        showToast("Gasto actualizado");
      } else {
        db.expenses.push({ id: D.allocId(db), ...payload });
        state.month = payload.date.slice(0, 7);
        state.year = Number(payload.date.slice(0, 4)) || state.year;
        showToast("Gasto registrado");
      }
    } else if (type === "budget") {
      const amount = Number(fd.get("amount"));
      if (!Number.isFinite(amount) || amount <= 0) {
        showToast("El límite del presupuesto debe ser mayor a 0");
        return;
      }
      if (data.editing) {
        db.budgets = db.budgets.map((b) => (b.id === data.editing.id ? { ...b, amount } : b));
      } else {
        const catId = Number(fd.get("categoryId"));
        const existing = db.budgets.find((b) => b.month === state.month && Number(b.categoryId) === catId);
        if (existing) {
          existing.amount = amount;
        } else {
          db.budgets.push({ id: D.allocId(db), month: state.month, categoryId: catId, amount });
        }
      }
      showToast("Presupuesto guardado");
    } else if (type === "card") {
      const payload = {
        name: String(fd.get("name")).trim(),
        bank: String(fd.get("bank")),
        cutoffDay: Math.min(31, Math.max(1, Number(fd.get("cutoffDay")))),
        paymentDay: Math.min(31, Math.max(1, Number(fd.get("paymentDay")))),
        creditLimit: Math.max(0, Number(fd.get("creditLimit") || 0)),
        handlingFee: Math.max(0, Number(fd.get("handlingFee") || 0)),
        color: String(fd.get("color") || "#6366f1")
      };
      if (data.editing) {
        db.creditCards = db.creditCards.map((c) => (c.id === data.editing.id ? { ...c, ...payload } : c));
      } else {
        db.creditCards.push({ id: D.allocId(db), ...payload });
      }
      showToast("Tarjeta guardada");
    } else if (type === "debt") {
      const principal = Number(fd.get("principal"));
      const monthlyRate = Number(fd.get("monthlyRate"));
      const termMonths = parseInt(fd.get("termMonths"), 10);
      if (!Number.isFinite(principal) || principal <= 0 || !Number.isFinite(monthlyRate) || monthlyRate < 0 || !Number.isFinite(termMonths) || termMonths < 1) {
        showToast("Verifica monto, tasa (>= 0) y plazo (>= 1 mes)");
        return;
      }
      const payload = {
        name: String(fd.get("name")).trim(),
        principal,
        monthlyRate,
        termMonths,
        startDate: String(fd.get("startDate")),
        description: String(fd.get("description") || "").trim()
      };
      if (data.editing) {
        db.debts = db.debts.map((d) => (d.id === data.editing.id ? { ...d, ...payload } : d));
      } else {
        db.debts.push({ id: D.allocId(db), ...payload });
      }
      showToast("Préstamo guardado");
    } else if (type === "debt-payment") {
      const amount = Number(fd.get("amount"));
      if (!Number.isFinite(amount) || amount <= 0) {
        showToast("El monto del abono debe ser mayor a 0");
        return;
      }
      const payload = {
        amount,
        paymentDate: String(fd.get("paymentDate")),
        notes: String(fd.get("notes") || "").trim()
      };
      if (data.editing) {
        db.debtPayments = db.debtPayments.map((p) => (Number(p.id) === Number(data.editing.id) ? { ...p, ...payload } : p));
        showToast("Abono actualizado y saldo recalculado");
      } else {
        db.debtPayments.push({ id: D.allocId(db), debtId: Number(data.debtId), ...payload });
        showToast("Abono registrado y saldo actualizado");
      }
    } else if (type === "category") {
      const payload = {
        name: String(fd.get("name")).trim(),
        parentId: fd.get("parentId") ? Number(fd.get("parentId")) : null,
        color: String(fd.get("color") || "#a1a1aa"),
        icon: "tag"
      };
      if (data.editing) {
        db.categories = db.categories.map((c) => (c.id === data.editing.id ? { ...c, ...payload } : c));
      } else {
        db.categories.push({ id: D.allocId(db), ...payload });
      }
      showToast("Categoría guardada");
    } else if (type === "savings-acc") {
      const payload = {
        name: String(fd.get("name")).trim(),
        institution: String(fd.get("institution")),
        annualRate: Math.max(0, Number(fd.get("annualRate") || 0)),
        balance: Math.max(0, Number(fd.get("balance") || 0)),
        color: String(fd.get("color") || "#a1a1aa")
      };
      if (data.editing) {
        db.savingsAccounts = db.savingsAccounts.map((a) => (a.id === data.editing.id ? { ...a, ...payload } : a));
      } else {
        db.savingsAccounts.push({ id: D.allocId(db), ...payload });
      }
      showToast("Cuenta de ahorro guardada");
    } else if (type === "savings-goal") {
      const payload = {
        name: String(fd.get("name")).trim(),
        targetAmount: fd.get("targetAmount") ? Math.max(0, Number(fd.get("targetAmount"))) : null,
        currentAmount: Math.max(0, Number(fd.get("currentAmount") || 0)),
        accountId: fd.get("accountId") ? Number(fd.get("accountId")) : null,
        deadline: String(fd.get("deadline") || ""),
        color: "#a1a1aa"
      };
      if (data.editing) {
        db.savingsGoals = db.savingsGoals.map((g) => (Number(g.id) === Number(data.editing.id) ? { ...g, ...payload } : g));
        showToast("Meta actualizada");
      } else {
        db.savingsGoals.push({ id: D.allocId(db), ...payload });
        showToast("Meta creada");
      }
    } else if (type === "savings-tx") {
      const txType = String(fd.get("txType"));
      const amt = Number(fd.get("amount"));
      if (!Number.isFinite(amt) || amt <= 0) {
        showToast("El monto debe ser mayor a 0");
        return;
      }
      const accId = Number(fd.get("accountId"));
      const goalId = fd.get("goalId") ? Number(fd.get("goalId")) : null;
      const sign = txType === "deposit" ? 1 : -1;

      db.savingsAccounts = db.savingsAccounts.map((a) =>
        Number(a.id) === accId ? { ...a, balance: Math.max(0, Number(a.balance) + sign * amt) } : a
      );
      if (goalId) {
        db.savingsGoals = db.savingsGoals.map((g) =>
          Number(g.id) === goalId ? { ...g, currentAmount: Math.max(0, Number(g.currentAmount) + sign * amt) } : g
        );
      }
      db.savingsTransactions.push({
        id: D.allocId(db),
        accountId: accId,
        goalId,
        type: txType,
        amount: amt,
        date: String(fd.get("date")),
        notes: String(fd.get("notes") || "").trim()
      });
      showToast("Movimiento aplicado");
    } else if (type === "income-source") {
      const payload = {
        name: String(fd.get("name")).trim(),
        category: String(fd.get("category")),
        frequency: String(fd.get("frequency")),
        expectedAmount: fd.get("expectedAmount") ? Math.max(0, Number(fd.get("expectedAmount"))) : null,
        color: "#a1a1aa",
        isActive: true
      };
      if (data.editing) {
        db.incomeSources = db.incomeSources.map((s) => (Number(s.id) === Number(data.editing.id) ? { ...s, ...payload } : s));
        showToast("Fuente actualizada");
      } else {
        db.incomeSources.push({ id: D.allocId(db), ...payload });
        showToast("Fuente creada");
      }
    } else if (type === "income-entry") {
      const amount = Number(fd.get("amount"));
      if (!Number.isFinite(amount) || amount <= 0) {
        showToast("El monto recibido debe ser mayor a 0");
        return;
      }
      const dateStr = String(fd.get("date"));
      const payload = {
        sourceId: Number(fd.get("sourceId")),
        amount,
        date: dateStr,
        notes: String(fd.get("notes") || "").trim()
      };
      if (data.editing) {
        db.incomeEntries = db.incomeEntries.map((en) => (Number(en.id) === Number(data.editing.id) ? { ...en, ...payload } : en));
        showToast("Ingreso actualizado");
      } else {
        db.incomeEntries.push({ id: D.allocId(db), ...payload });
        state.month = dateStr.slice(0, 7);
        state.year = Number(dateStr.slice(0, 4)) || state.year;
        showToast("Ingreso registrado");
      }
    } else if (type === "recurring") {
      const amount = Number(fd.get("amount"));
      if (!Number.isFinite(amount) || amount <= 0) {
        showToast("El monto debe ser mayor a 0");
        return;
      }
      const rKind = data.kind || data.editing?.kind || "expense";
      const payload = {
        name: String(fd.get("name")).trim(),
        kind: rKind,
        amount,
        dayOfMonth: Math.min(31, Math.max(1, parseInt(fd.get("dayOfMonth") || "1", 10) || 1)),
        categoryId: rKind === "expense" ? Number(fd.get("categoryId") || db.categories[0]?.id || 1) : null,
        paymentMethod: rKind === "expense" ? String(fd.get("paymentMethod") || "cash") : "cash",
        creditCardId: rKind === "expense" && fd.get("creditCardId") ? Number(fd.get("creditCardId")) : null,
        sourceId: rKind === "income" && fd.get("sourceId") ? Number(fd.get("sourceId")) : null,
        active: true,
        lastAppliedMonth: data.editing?.lastAppliedMonth || ""
      };
      if (!Array.isArray(db.recurringItems)) db.recurringItems = [];
      if (data.editing) {
        db.recurringItems = db.recurringItems.map((r) => (Number(r.id) === Number(data.editing.id) ? { ...r, ...payload } : r));
        showToast("Compromiso fijo actualizado");
      } else {
        db.recurringItems.push({ id: D.allocId(db), ...payload });
        showToast("Compromiso fijo guardado");
      }
    }

    D.NativeBridge.haptic("confirm");
    persist();
    state.modal = null;
    renderAll();
  }

  // ==================== EXPORTACIÓN CSV / EXCEL ====================
  function exportCurrentMonthCSV() {
    const rows = getMonthExpenses(state.month);
    const header = ["Fecha", "Descripcion", "Categoria", "MetodoPago", "Banco", "Cuotas", "MontoTotal", "AportePersonal", "Moneda"];
    const lines = [header.join(",")];
    rows.forEach((e) => {
      const cat = getCategoryById(e.categoryId);
      const cols = [
        e.date,
        `"${String(e.description).replace(/"/g, '""')}"`,
        `"${String(cat.name).replace(/"/g, '""')}"`,
        e.paymentMethod === "card" ? "Tarjeta" : "Efectivo",
        `"${String(e.bank || "").replace(/"/g, '""')}"`,
        Math.max(1, Number(e.installments || 1)),
        e.amount,
        e.personalAmount ?? e.amount,
        db.settings.currency
      ];
      lines.push(cols.join(","));
    });
    D.NativeBridge.exportFile(`Nomade_${state.month}.csv`, "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8");
    showToast("CSV generado para Excel");
  }

  function exportAnnualCSV() {
    const yr = state.year;
    const header = ["Mes", "Ingresos", "Gastos", "BalanceNeto", "TasaAhorroPct", "Movimientos", "Moneda"];
    const lines = [header.join(",")];
    for (let m = 1; m <= 12; m++) {
      const ym = `${yr}-${String(m).padStart(2, "0")}`;
      const mExps = getMonthExpenses(ym);
      const mIncs = (db.incomeEntries || []).filter((en) => en.date && String(en.date).startsWith(ym));
      const g = mExps.reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);
      const i = mIncs.reduce((s, en) => s + Number(en.amount || 0), 0);
      const net = i - g;
      const rate = i > 0 ? ((net / i) * 100).toFixed(1) : "0.0";
      lines.push([ym, i, g, net, rate, mExps.length, db.settings.currency].join(","));
    }
    D.NativeBridge.exportFile(`Nomade_Resumen_Anual_${yr}.csv`, "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8");
    showToast(`Reporte anual ${yr} exportado para Excel`);
  }

  // ==================== RENDERIZADO GLOBAL Y EVENTOS ====================
  function renderShellState() {
    const loRoute = LIFE_OS_ROUTES.find((r) => r.id === state.route);
    const finRoute = NAV_ITEMS.find((n) => n.id === state.route);
    const activeLabel = loRoute ? loRoute.label : (finRoute ? finRoute.label : "Pulso 360°");

    const sectionEl = document.getElementById("topbar-section-label");
    if (sectionEl) sectionEl.textContent = activeLabel;

    const pillarTheme = loRoute ? loRoute.pillar : "finance";
    document.body.setAttribute("data-pillar-theme", pillarTheme);

    const counts = (window.NomadeLifeOS && typeof window.NomadeLifeOS.getSidebarCounts === "function")
      ? window.NomadeLifeOS.getSidebarCounts(db, state.month)
      : { pulsoScore: 0, taskPct: "0%", habitsRatio: "0/0", calRatio: "0/0", tplCount: "0" };

    const openTasks = state.openPillars?.tasks !== false;
    const openFitness = state.openPillars?.fitness !== false;
    const openFinance = state.openPillars?.finance !== false;

    const finItemsHTML = NAV_ITEMS.map((item) => `
      <button type="button" class="nav-item ${state.route === item.id ? "active" : ""}" data-nav="${item.id}" title="${esc(item.label)}">
        ${item.icon}
        <span class="nav-label">${esc(item.label)}</span>
      </button>
    `).join("");

    const navHTML = `
      <button type="button" class="nav-pill-top ${state.route === "pulso360" ? "active" : ""}" data-nav="pulso360" title="Pulso 360°">
        <span>◎ Pulso 360°</span>
        <span class="nav-pill-count tabular">${counts.pulsoScore}</span>
      </button>

      <div class="nav-pillar">
        <button type="button" class="nav-pillar-head" data-pillar-toggle="tasks" aria-expanded="${openTasks}">
          <span class="nav-pillar-head-left">
            <span class="nav-pillar-dot" style="background:#e88b3a"></span>
            <span>Tareas y Hábitos</span>
          </span>
          <span class="nav-pillar-chev">▸</span>
        </button>
        <div class="nav-pillar-items ${openTasks ? "" : "is-collapsed"}">
          <button type="button" class="nav-sub-item amber-nav ${state.route === "tasks" ? "active" : ""}" data-nav="tasks" title="Tareas">
            <span>Tareas</span>
            <span class="nav-pill-count tabular">${esc(counts.taskPct)}</span>
          </button>
          <button type="button" class="nav-sub-item amber-nav ${state.route === "habits" ? "active" : ""}" data-nav="habits" title="Hábitos">
            <span>Hábitos</span>
            <span class="nav-pill-count tabular">${esc(counts.habitsRatio)}</span>
          </button>
        </div>
      </div>

      <div class="nav-pillar fit-pillar">
        <button type="button" class="nav-pillar-head" data-pillar-toggle="fitness" aria-expanded="${openFitness}">
          <span class="nav-pillar-head-left">
            <span class="nav-pillar-dot" style="background:#10b981"></span>
            <span style="color:#86efac">Vida Fitness</span>
          </span>
          <span class="nav-pillar-chev">▸</span>
        </button>
        <div class="nav-pillar-items ${openFitness ? "" : "is-collapsed"}">
          <button type="button" class="nav-sub-item fit-nav ${state.route === "fit-calendar" ? "active" : ""}" data-nav="fit-calendar" title="Calendario de Entrenos">
            <span>Calendario de Entrenos</span>
            <span class="nav-pill-count tabular">${esc(counts.calRatio)}</span>
          </button>
          <button type="button" class="nav-sub-item fit-nav ${state.route === "fit-workouts" ? "active" : ""}" data-nav="fit-workouts" title="Mis Entrenos y Grupos">
            <span>Mis Entrenos y Grupos</span>
            <span class="nav-pill-count tabular">${esc(counts.tplCount)}</span>
          </button>
        </div>
      </div>

      <div class="nav-pillar">
        <button type="button" class="nav-pillar-head" data-pillar-toggle="finance" aria-expanded="${openFinance}">
          <span class="nav-pillar-head-left">
            <span class="nav-pillar-dot" style="background:#e4e4e7"></span>
            <span>Finanzas</span>
          </span>
          <span class="nav-pillar-chev">▸</span>
        </button>
        <div class="nav-pillar-items ${openFinance ? "" : "is-collapsed"}">
          ${finItemsHTML}
        </div>
      </div>
    `;

    const leftNav = document.getElementById("left-nav-list");
    if (leftNav) leftNav.innerHTML = navHTML;

    const leftRail = document.getElementById("left-rail");
    if (leftRail) leftRail.classList.toggle("expanded", state.drawerOpen);

    const railBackdrop = document.getElementById("rail-backdrop");
    if (railBackdrop) railBackdrop.classList.toggle("open", state.drawerOpen);
  }

  function renderMainView() {
    const main = document.getElementById("main-view");
    if (!main) return;
    const LO = window.NomadeLifeOS;
    const losCtx = {
      db,
      month: state.month,
      fmt,
      persist,
      renderAll,
      navigate,
      showToast,
      showUndoToast,
      getBudgetStats: (ym) => {
        const budgets = getEnrichedBudgets(ym);
        const totalBudgeted = budgets.reduce((s, b) => s + b.amount, 0);
        const totalSpent = getDeduplicatedBudgetSpent(ym, budgets);
        return {
          totalBudgeted,
          totalSpent,
          pct: totalBudgeted > 0 ? Math.min(100, (totalSpent / totalBudgeted) * 100) : 0
        };
      }
    };

    let isLifeOSRoute = false;
    switch (state.route) {
      case "pulso360":
        main.innerHTML = LO ? LO.renderPulso360View(losCtx) : renderDashboardView();
        isLifeOSRoute = Boolean(LO);
        break;
      case "tasks":
        main.innerHTML = LO ? LO.renderTasksView(losCtx) : renderDashboardView();
        isLifeOSRoute = Boolean(LO);
        break;
      case "habits":
        main.innerHTML = LO ? LO.renderHabitsView(losCtx) : renderDashboardView();
        isLifeOSRoute = Boolean(LO);
        break;
      case "fit-calendar":
        main.innerHTML = LO ? LO.renderFitCalendarView(losCtx) : renderDashboardView();
        isLifeOSRoute = Boolean(LO);
        break;
      case "fit-workouts":
        main.innerHTML = LO ? LO.renderFitWorkoutsView(losCtx) : renderDashboardView();
        isLifeOSRoute = Boolean(LO);
        break;
      case "dashboard": main.innerHTML = renderDashboardView(); break;
      case "expenses": main.innerHTML = renderExpensesView(); break;
      case "budgets": main.innerHTML = renderBudgetsView(); break;
      case "annual": main.innerHTML = renderAnnualView(); break;
      case "debts": main.innerHTML = renderDebtsView(); break;
      case "cards": main.innerHTML = renderCardsView(); break;
      case "categories": main.innerHTML = renderCategoriesView(); break;
      case "savings": main.innerHTML = renderSavingsView(); break;
      case "income": main.innerHTML = renderIncomeView(); break;
      case "tracking": main.innerHTML = renderTrackingView(); break;
      default:
        main.innerHTML = LO ? LO.renderPulso360View(losCtx) : renderDashboardView();
        isLifeOSRoute = Boolean(LO);
    }

    if (isLifeOSRoute && LO && typeof LO.bindViewEvents === "function") {
      LO.bindViewEvents(main, losCtx);
      return;
    }

    if (typeof C.bindInteractiveCharts === "function") {
      C.bindInteractiveCharts(main, {
        onSelectMonth: (ym) => {
          if (ym && ym !== state.month) {
            state.month = ym;
            state.year = Number(ym.slice(0, 4));
            renderMainView();
          }
        },
        onSelectSimDay: (day) => {
          if (Number.isFinite(day)) {
            state.cardSimDay = day;
            renderMainView();
          }
        }
      });
    }

    // Simulador de Tarjetas: actualización fluida sin perder foco al escribir monto/tasa
    const simDaySlider = document.getElementById("card-sim-day");
    if (simDaySlider) {
      simDaySlider.addEventListener("input", (e) => {
        state.cardSimDay = Number(e.target.value || 1);
        const dayLbl = document.getElementById("card-sim-day-val");
        if (dayLbl) dayLbl.textContent = `Día ${state.cardSimDay}`;
      });
      simDaySlider.addEventListener("change", (e) => {
        state.cardSimDay = Number(e.target.value || 1);
        renderMainView();
      });
    }

    const updateFloatReadoutOnly = () => {
      const [yr, mo] = state.month.split("-").map(Number);
      const port = D.analyzeCardPortfolio(db.creditCards, yr, mo - 1, state.cardSimDay);
      if (!port.best) return;
      const arb = D.calcFloatArbitrage(state.cardSimAmount, port.best.freeDays, getEffectiveSimRate());
      const pEl = document.getElementById("card-sim-profit-val");
      if (pEl) pEl.textContent = `+${fmt(arb.floatProfit)}`;
      const wEl = document.getElementById("card-sim-installment-warn");
      if (wEl) {
        wEl.textContent = `A 1 cuota pagando total = ${fmt(0)} interés · A 12 cuotas (~26% E.A.) pagarías ${fmt(arb.lostInterest12)} al banco.`;
      }
    };

    const simAmountInput = document.getElementById("card-sim-amount");
    if (simAmountInput) {
      simAmountInput.addEventListener("input", (e) => {
        state.cardSimAmount = Math.max(0, Number(e.target.value || 0));
        updateFloatReadoutOnly();
      });
    }

    const simRateInput = document.getElementById("card-sim-rate");
    if (simRateInput) {
      simRateInput.addEventListener("input", (e) => {
        const val = e.target.value;
        state.cardSimRate = val === "" ? 0 : Math.max(0, Number(val));
        updateFloatReadoutOnly();
      });
    }

    const trackTestForm = document.getElementById("track-test-form");
    if (trackTestForm) {
      trackTestForm.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const fd = new FormData(trackTestForm);
        runAutoCaptureSimulation(
          String(fd.get("sourcePkg") || "auto"),
          String(fd.get("title") || ""),
          String(fd.get("body") || "")
        );
      });
    }

    // Inputs reactivos de filtros y ajustes
    const searchInput = document.getElementById("exp-search-input");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        state.expenseSearch = e.target.value;
        const pos = e.target.selectionStart;
        renderMainView();
        const next = document.getElementById("exp-search-input");
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      });
    }
    const catFilter = document.getElementById("exp-cat-filter");
    if (catFilter) {
      catFilter.addEventListener("change", (e) => {
        state.expenseCategoryFilter = e.target.value;
        renderMainView();
      });
    }
    const methodFilter = document.getElementById("exp-method-filter");
    if (methodFilter) {
      methodFilter.addEventListener("change", (e) => {
        state.expenseMethodFilter = e.target.value;
        renderMainView();
      });
    }
    const cardFilter = document.getElementById("exp-card-filter");
    if (cardFilter) {
      cardFilter.addEventListener("change", (e) => {
        state.expenseCardFilter = e.target.value;
        renderMainView();
      });
    }
    const dateFromInput = document.getElementById("exp-date-from");
    if (dateFromInput) {
      dateFromInput.addEventListener("change", (e) => {
        state.expenseDateFrom = e.target.value;
        renderMainView();
      });
    }
    const dateToInput = document.getElementById("exp-date-to");
    if (dateToInput) {
      dateToInput.addEventListener("change", (e) => {
        state.expenseDateTo = e.target.value;
        renderMainView();
      });
    }
    const debtExtraSlider = document.getElementById("debt-extra-slider");
    if (debtExtraSlider) {
      debtExtraSlider.addEventListener("input", (e) => {
        state.debtExtraMonthly = Math.max(0, Number(e.target.value || 0));
        const valEl = document.getElementById("debt-extra-val");
        if (valEl) valEl.textContent = `${fmt(state.debtExtraMonthly)} / mes`;
        const sim = D.simulateDebtPayoffStrategy(db.debts, db.debtPayments, state.debtExtraMonthly, state.debtStrategyMode);
        const intEl = document.getElementById("debt-sim-int");
        const moEl = document.getElementById("debt-sim-mo");
        if (intEl) intEl.textContent = fmt(sim.interestSaved);
        if (moEl) moEl.textContent = sim.monthsSaved > 0 ? `${sim.monthsSaved} ${sim.monthsSaved === 1 ? "mes" : "meses"} antes` : `${sim.monthsWithExtra} meses totales`;
      });
      debtExtraSlider.addEventListener("change", (e) => {
        state.debtExtraMonthly = Math.max(0, Number(e.target.value || 0));
        renderMainView();
      });
    }
    const currSelect = document.getElementById("settings-currency");
    if (currSelect) {
      currSelect.addEventListener("change", (e) => {
        db.settings.currency = e.target.value;
        persist();
        showToast(`Moneda cambiada a ${db.settings.currency}`);
        renderAll();
      });
    }
    const importInput = document.getElementById("import-json-input");
    if (importInput) {
      importInput.addEventListener("change", (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result));
            const normalized = D.normalizeReplitDump ? D.normalizeReplitDump(parsed) : parsed;
            if (normalized && Array.isArray(normalized.expenses) && Array.isArray(normalized.categories)) {
              db = normalized;
              persist({ markAllDirty: true });
              applyTheme();
              renderAll();
              showToast("Respaldo importado y sincronizándose con la nube");
            } else {
              showToast("Archivo JSON no válido");
            }
          } catch (_) {
            showToast("Error al leer el respaldo");
          }
        };
        reader.readAsText(file);
      });
    }
    const trackFileInput = document.getElementById("track-file-input");
    if (trackFileInput) {
      trackFileInput.addEventListener("change", (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const text = String(reader.result || "").trim();
          if (!text) {
            showToast("El archivo está vacío");
            return;
          }
          runAutoCaptureSimulation("auto", "", text);
        };
        reader.readAsText(file);
      });
    }
  }

  function runAutoCaptureSimulation(sourceHint, title, body) {
    // Fix #1: aplicar siempre sobre el espacio activo multiusuario (Web + Android APK) para persistir en localStorage, SQLite y Supabase
    const st = D.NativeBridge.getAutoCaptureStatus(db);
    const res = D.applyWebAutoCapture(db, sourceHint, title, body, st.prefs);

    if (!res || !res.ok) {
      showToast(res?.reason || "No se detectó un gasto válido");
      return;
    }

    persist();
    D.NativeBridge.haptic("confirm");
    if (res.status === "batch") {
      const extra = res.merged > 0 ? ` · ${res.merged} duplicados fusionados` : "";
      showToast(`⚡ Lote procesado: ${res.recorded} gastos (${fmt(res.amount)})${extra}`);
    } else if (res.status === "recorded") {
      showToast(`⚡ Registrado y sincronizando: ${fmt(res.amount)} · ${res.merchant} (${res.categoryName || "Varios"})`);
    } else if (res.status === "merged") {
      showToast(`⚡ Duplicado evitado: fusionado con ${res.mergedWith || "registro previo"}`);
    } else if (res.status === "ignored_income") {
      showToast(`Ingreso detectado (${fmt(res.amount)}): omitido en gastos`);
    } else {
      showToast("Notificación ya procesada anteriormente");
    }
    renderAll();
  }

  function renderAll() {
    renderShellState();
    renderMainView();
    renderModal();
  }

  // Delegación central de clics
  document.addEventListener("click", (ev) => {
    const pillarEl = ev.target.closest("[data-pillar-toggle]");
    if (pillarEl) {
      const pKey = pillarEl.getAttribute("data-pillar-toggle");
      if (pKey && state.openPillars) {
        state.openPillars[pKey] = state.openPillars[pKey] === false;
        renderShellState();
      }
      return;
    }

    const navEl = ev.target.closest("[data-nav]");
    if (navEl) {
      navigate(navEl.getAttribute("data-nav"));
      return;
    }

    const actEl = ev.target.closest("[data-action]");
    if (!actEl) return;
    const action = actEl.getAttribute("data-action");
    const id = Number(actEl.getAttribute("data-id"));

    switch (action) {
      case "toggle-drawer":
        state.drawerOpen = !state.drawerOpen;
        renderShellState();
        break;
      case "open-global-search":
        state.globalSearchQuery = "";
        state.modal = { type: "global-search", data: {} };
        renderModal();
        break;
      case "jump-search-hit": {
        const targetRoute = actEl.getAttribute("data-route") || "dashboard";
        const targetMonth = actEl.getAttribute("data-month") || "";
        if (/^\d{4}-\d{2}$/.test(targetMonth)) {
          state.month = targetMonth;
          state.year = Number(targetMonth.slice(0, 4));
        }
        state.modal = null;
        state.route = targetRoute;
        renderAll();
        break;
      }
      case "confirm-danger-ok": {
        const fn = state.modal?.data?.onConfirm;
        state.modal = null;
        if (typeof fn === "function") fn();
        renderAll();
        break;
      }
      case "clear-exp-filters":
        state.expenseSearch = "";
        state.expenseCategoryFilter = "all";
        state.expenseMethodFilter = "all";
        state.expenseCardFilter = "all";
        state.expenseDateFrom = "";
        state.expenseDateTo = "";
        renderMainView();
        break;
      case "export-annual-csv":
        exportAnnualCSV();
        break;
      case "print-annual-pdf":
        window.print();
        break;
      case "debt-strategy-mode": {
        const mode = actEl.getAttribute("data-val") === "snowball" ? "snowball" : "avalanche";
        state.debtStrategyMode = mode;
        renderMainView();
        break;
      }
      case "open-recurring-modal":
        state.modal = { type: "recurring", data: {} };
        renderModal();
        break;
      case "edit-recurring": {
        const rec = (db.recurringItems || []).find((r) => Number(r.id) === id);
        if (rec) {
          state.modal = { type: "recurring", data: { editing: rec, kind: rec.kind } };
          renderModal();
        }
        break;
      }
      case "apply-recurring": {
        const rec = (db.recurringItems || []).find((r) => Number(r.id) === id);
        if (!rec || rec.lastAppliedMonth === state.month) break;
        const [yr, mo] = state.month.split("-").map(Number);
        const dayClamped = Math.min(D.daysInMonth(yr, mo - 1), Math.max(1, Number(rec.dayOfMonth || 1)));
        const dateISO = `${state.month}-${String(dayClamped).padStart(2, "0")}`;
        if (rec.kind === "income") {
          let srcId = rec.sourceId;
          if (!srcId || !db.incomeSources.some((s) => Number(s.id) === Number(srcId))) {
            const existingSrc = db.incomeSources.find((s) => s.name.toLowerCase() === rec.name.toLowerCase());
            if (existingSrc) {
              srcId = existingSrc.id;
            } else {
              srcId = D.allocId(db);
              db.incomeSources.push({
                id: srcId,
                name: rec.name,
                category: "salary",
                frequency: "monthly",
                expectedAmount: rec.amount,
                color: "#a1a1aa",
                isActive: true
              });
            }
          }
          db.incomeEntries.push({
            id: D.allocId(db),
            sourceId: Number(srcId),
            amount: Number(rec.amount),
            date: dateISO,
            notes: "Ingreso recurrente"
          });
        } else {
          const cardObj = rec.creditCardId ? db.creditCards.find((c) => Number(c.id) === Number(rec.creditCardId)) : null;
          db.expenses.push({
            id: D.allocId(db),
            amount: Number(rec.amount),
            personalAmount: Number(rec.amount),
            description: rec.name,
            categoryId: Number(rec.categoryId || db.categories[0]?.id || 1),
            date: dateISO,
            paymentMethod: rec.paymentMethod === "card" ? "card" : "cash",
            creditCardId: rec.paymentMethod === "card" && cardObj ? cardObj.id : null,
            bank: rec.paymentMethod === "card" && cardObj ? cardObj.bank : null,
            installments: 1
          });
        }
        rec.lastAppliedMonth = state.month;
        persist();
        renderAll();
        showToast(`✓ "${rec.name}" registrado en ${formatMonthLabel(state.month)}`);
        break;
      }
      case "delete-recurring": {
        const snapshot = (db.recurringItems || []).find((r) => Number(r.id) === id);
        if (!snapshot) break;
        db.recurringItems = (db.recurringItems || []).filter((r) => Number(r.id) !== id);
        persist();
        renderAll();
        showUndoToast(`Compromiso "${snapshot.name}" eliminado`, () => {
          db.recurringItems = [...(db.recurringItems || []), snapshot];
          persist();
          renderAll();
        });
        break;
      }
      case "set-view": {
        const mode = actEl.getAttribute("data-view-mode") === "desktop" ? "desktop" : "mobile";
        state.viewMode = mode;
        state.drawerOpen = false;
        db.settings.viewMode = mode;
        persist();
        renderShellState();
        showToast(mode === "desktop" ? "Vista Computador activada" : "Vista Móvil activada");
        break;
      }
      case "quick-budget": {
        const catId = Number(actEl.getAttribute("data-cat-id"));
        const suggested = Number(actEl.getAttribute("data-amount")) || 0;
        state.modal = { type: "budget", data: { editing: { categoryId: catId, amount: suggested, month: state.month } } };
        renderModal();
        break;
      }
      case "set-card-color": {
        const card = db.creditCards.find((c) => Number(c.id) === id);
        const newColor = actEl.getAttribute("data-color");
        if (card && newColor) {
          card.color = newColor;
          persist();
          renderMainView();
          showToast(`Color actualizado en ${card.name}`);
        }
        break;
      }
      case "prev-month":
        state.month = D.shiftMonthISO(state.month, -1);
        state.year = Number(state.month.slice(0, 4));
        renderMainView();
        break;
      case "next-month":
        state.month = D.shiftMonthISO(state.month, 1);
        state.year = Number(state.month.slice(0, 4));
        renderMainView();
        break;
      case "prev-year":
        state.year -= 1;
        renderMainView();
        break;
      case "next-year":
        state.year += 1;
        renderMainView();
        break;
      case "close-modal":
        state.modal = null;
        renderModal();
        break;
      case "open-expense-modal":
        state.modal = { type: "expense", data: {} };
        renderModal();
        break;
      case "edit-expense": {
        const exp = db.expenses.find((e) => Number(e.id) === id);
        if (exp) {
          state.modal = { type: "expense", data: { editing: exp } };
          renderModal();
        }
        break;
      }
      case "delete-expense": {
        const removed = db.expenses.find((e) => Number(e.id) === id);
        if (!removed) break;
        db.expenses = db.expenses.filter((e) => Number(e.id) !== id);
        persist();
        renderAll();
        showUndoToast(`Gasto "${removed.description}" eliminado`, () => {
          db.expenses.push(removed);
          persist();
          renderAll();
        });
        break;
      }
      case "export-csv":
        exportCurrentMonthCSV();
        break;
      case "open-budget-modal":
        state.modal = { type: "budget", data: {} };
        renderModal();
        break;
      case "edit-budget": {
        const b = db.budgets.find((x) => Number(x.id) === id);
        if (b) {
          state.modal = { type: "budget", data: { editing: b } };
          renderModal();
        }
        break;
      }
      case "delete-budget": {
        const removed = db.budgets.find((x) => Number(x.id) === id);
        if (!removed) break;
        db.budgets = db.budgets.filter((x) => Number(x.id) !== id);
        persist();
        renderAll();
        showUndoToast("Presupuesto eliminado", () => {
          db.budgets.push(removed);
          persist();
          renderAll();
        });
        break;
      }
      case "duplicate-budgets": {
        const prevYm = D.shiftMonthISO(state.month, -1);
        const prevList = db.budgets.filter((b) => b.month === prevYm);
        if (prevList.length === 0) {
          showToast(`No hay presupuestos guardados en ${formatMonthLabel(prevYm)}`);
          break;
        }
        let copied = 0;
        prevList.forEach((pb) => {
          const exists = db.budgets.some((cb) => cb.month === state.month && Number(cb.categoryId) === Number(pb.categoryId));
          if (!exists) {
            db.budgets.push({ id: D.allocId(db), month: state.month, categoryId: pb.categoryId, amount: pb.amount });
            copied++;
          }
        });
        persist();
        renderAll();
        showToast(copied > 0 ? `Se copiaron ${copied} presupuestos de ${formatMonthLabel(prevYm)}` : "Ya existen esos presupuestos en este mes");
        break;
      }
      case "open-card-modal":
        state.modal = { type: "card", data: {} };
        renderModal();
        break;
      case "edit-card": {
        const card = db.creditCards.find((c) => Number(c.id) === id);
        if (card) {
          state.modal = { type: "card", data: { editing: card } };
          renderModal();
        }
        break;
      }
      case "delete-card": {
        const card = db.creditCards.find((c) => Number(c.id) === id);
        if (!card) break;
        const linkedCount = db.expenses.filter((e) => Number(e.creditCardId) === id).length;
        openConfirmModal({
          title: `Eliminar tarjeta "${card.name}"`,
          body: linkedCount > 0
            ? `Esta tarjeta tiene ${linkedCount} gastos históricos asociados. Los gastos se conservarán, pero quedarán desvinculados de esta tarjeta.`
            : "¿Confirmas que deseas eliminar esta tarjeta de crédito en todos tus dispositivos?",
          confirmLabel: "Eliminar tarjeta",
          onConfirm: () => {
            db.creditCards = db.creditCards.filter((c) => Number(c.id) !== id);
            db.expenses = db.expenses.map((e) => (Number(e.creditCardId) === id ? { ...e, creditCardId: null } : e));
            db.recurringItems = (db.recurringItems || []).map((r) => (Number(r.creditCardId) === id ? { ...r, creditCardId: null } : r));
            persist();
            showToast("Tarjeta eliminada");
          }
        });
        break;
      }
      case "open-debt-modal":
        state.modal = { type: "debt", data: {} };
        renderModal();
        break;
      case "edit-debt": {
        const debt = db.debts.find((d) => Number(d.id) === id);
        if (debt) {
          state.modal = { type: "debt", data: { editing: debt } };
          renderModal();
        }
        break;
      }
      case "delete-debt": {
        const debt = db.debts.find((d) => Number(d.id) === id);
        if (!debt) break;
        const payCount = db.debtPayments.filter((p) => Number(p.debtId) === id).length;
        openConfirmModal({
          title: `Eliminar préstamo "${debt.name}"`,
          body: `Esta acción eliminará el préstamo${payCount > 0 ? ` junto con sus ${payCount} abonos históricos` : ""} en todos tus dispositivos.`,
          confirmLabel: "Sí, eliminar préstamo",
          onConfirm: () => {
            db.debts = db.debts.filter((d) => Number(d.id) !== id);
            db.debtPayments = db.debtPayments.filter((p) => Number(p.debtId) !== id);
            persist();
            showToast("Préstamo eliminado");
          }
        });
        break;
      }
      case "open-debt-payment-modal":
        state.modal = { type: "debt-payment", data: { debtId: id } };
        renderModal();
        break;
      case "edit-debt-payment": {
        const pay = db.debtPayments.find((p) => Number(p.id) === id);
        if (pay) {
          state.modal = { type: "debt-payment", data: { editing: pay, debtId: pay.debtId } };
          renderModal();
        }
        break;
      }
      case "delete-debt-payment": {
        const removed = db.debtPayments.find((p) => Number(p.id) === id);
        if (!removed) break;
        db.debtPayments = db.debtPayments.filter((p) => Number(p.id) !== id);
        persist();
        renderAll();
        showUndoToast("Abono eliminado y saldo recalculado", () => {
          db.debtPayments.push(removed);
          persist();
          renderAll();
        });
        break;
      }
      case "toggle-amort":
        state.expandedAmortDebtIds[id] = !state.expandedAmortDebtIds[id];
        renderMainView();
        break;
      case "open-category-modal":
        state.modal = { type: "category", data: {} };
        renderModal();
        break;
      case "open-subcat-modal":
        state.modal = { type: "category", data: { parentId: Number(actEl.getAttribute("data-parent")) } };
        renderModal();
        break;
      case "edit-category": {
        const cat = db.categories.find((c) => Number(c.id) === id);
        if (cat) {
          state.modal = { type: "category", data: { editing: cat } };
          renderModal();
        }
        break;
      }
      case "delete-category": {
        const usedInExp = db.expenses.some((e) => Number(e.categoryId) === id);
        const usedInBud = db.budgets.some((b) => Number(b.categoryId) === id);
        const usedInRec = (db.recurringItems || []).some((r) => Number(r.categoryId) === id);
        if (usedInExp || usedInBud || usedInRec) {
          showToast("No puedes eliminar una categoría con gastos, presupuestos o recurrentes asociados");
          return;
        }
        db.categories = db.categories
          .filter((c) => Number(c.id) !== id)
          .map((c) => (Number(c.parentId) === id ? { ...c, parentId: null } : c));
        persist();
        renderAll();
        showToast("Categoría eliminada");
        break;
      }
      case "seed-categories":
        D.buildDefaultCategories().forEach((def) => {
          if (!db.categories.some((c) => c.name.toLowerCase() === def.name.toLowerCase())) {
            db.categories.push({ ...def, id: D.allocId(db), parentId: null });
          }
        });
        persist();
        renderAll();
        showToast("Categorías predeterminadas cargadas");
        break;
      case "open-savings-acc-modal":
        state.modal = { type: "savings-acc", data: {} };
        renderModal();
        break;
      case "edit-savings-acc": {
        const acc = db.savingsAccounts.find((a) => Number(a.id) === id);
        if (acc) {
          state.modal = { type: "savings-acc", data: { editing: acc } };
          renderModal();
        }
        break;
      }
      case "delete-savings-acc": {
        const acc = db.savingsAccounts.find((a) => Number(a.id) === id);
        if (!acc) break;
        openConfirmModal({
          title: `Eliminar cuenta "${acc.name}"`,
          body: "Se eliminará la cuenta de ahorro y se desvinculará de las metas asociadas.",
          confirmLabel: "Eliminar cuenta",
          onConfirm: () => {
            db.savingsAccounts = db.savingsAccounts.filter((a) => Number(a.id) !== id);
            db.savingsGoals = db.savingsGoals.map((g) => (Number(g.accountId) === id ? { ...g, accountId: null } : g));
            persist();
            showToast("Cuenta eliminada");
          }
        });
        break;
      }
      case "open-savings-goal-modal":
        state.modal = { type: "savings-goal", data: {} };
        renderModal();
        break;
      case "edit-savings-goal": {
        const goal = db.savingsGoals.find((g) => Number(g.id) === id);
        if (goal) {
          state.modal = { type: "savings-goal", data: { editing: goal } };
          renderModal();
        }
        break;
      }
      case "delete-savings-goal": {
        const goal = db.savingsGoals.find((g) => Number(g.id) === id);
        if (!goal) break;
        openConfirmModal({
          title: `Eliminar meta "${goal.name}"`,
          body: "Se eliminará el seguimiento de esta meta (el saldo de tus cuentas de ahorro no se verá afectado).",
          confirmLabel: "Eliminar meta",
          onConfirm: () => {
            db.savingsGoals = db.savingsGoals.filter((g) => Number(g.id) !== id);
            persist();
            showToast("Meta eliminada");
          }
        });
        break;
      }
      case "open-savings-tx-modal":
        if (db.savingsAccounts.length === 0) {
          showToast("Primero crea una cuenta de ahorro");
          return;
        }
        state.modal = { type: "savings-tx", data: {} };
        renderModal();
        break;
      case "delete-savings-tx": {
        const tx = db.savingsTransactions.find((t) => Number(t.id) === id);
        if (!tx) break;
        const reverseSign = tx.type === "deposit" ? -1 : 1;
        const amt = Number(tx.amount || 0);
        db.savingsTransactions = db.savingsTransactions.filter((t) => Number(t.id) !== id);
        db.savingsAccounts = db.savingsAccounts.map((a) =>
          Number(a.id) === Number(tx.accountId) ? { ...a, balance: Math.max(0, Number(a.balance) + reverseSign * amt) } : a
        );
        if (tx.goalId) {
          db.savingsGoals = db.savingsGoals.map((g) =>
            Number(g.id) === Number(tx.goalId) ? { ...g, currentAmount: Math.max(0, Number(g.currentAmount) + reverseSign * amt) } : g
          );
        }
        persist();
        renderAll();
        showUndoToast("Movimiento revertido y saldo ajustado", () => {
          db.savingsTransactions.push(tx);
          db.savingsAccounts = db.savingsAccounts.map((a) =>
            Number(a.id) === Number(tx.accountId) ? { ...a, balance: Math.max(0, Number(a.balance) - reverseSign * amt) } : a
          );
          if (tx.goalId) {
            db.savingsGoals = db.savingsGoals.map((g) =>
              Number(g.id) === Number(tx.goalId) ? { ...g, currentAmount: Math.max(0, Number(g.currentAmount) - reverseSign * amt) } : g
            );
          }
          persist();
          renderAll();
        });
        break;
      }
      case "open-income-source-modal":
        state.modal = { type: "income-source", data: {} };
        renderModal();
        break;
      case "edit-income-source": {
        const src = db.incomeSources.find((s) => Number(s.id) === id);
        if (src) {
          state.modal = { type: "income-source", data: { editing: src } };
          renderModal();
        }
        break;
      }
      case "delete-income-source": {
        const src = db.incomeSources.find((s) => Number(s.id) === id);
        if (!src) break;
        const entryCount = db.incomeEntries.filter((e) => Number(e.sourceId) === id).length;
        openConfirmModal({
          title: `Eliminar fuente "${src.name}"`,
          body: `Esta acción eliminará la fuente${entryCount > 0 ? ` y sus ${entryCount} registros históricos de ingresos` : ""} en todos tus dispositivos.`,
          confirmLabel: "Sí, eliminar fuente",
          onConfirm: () => {
            db.incomeSources = db.incomeSources.filter((s) => Number(s.id) !== id);
            db.incomeEntries = db.incomeEntries.filter((e) => Number(e.sourceId) !== id);
            persist();
            showToast("Fuente eliminada");
          }
        });
        break;
      }
      case "open-income-entry-modal":
        if (db.incomeSources.length === 0) {
          showToast("Primero crea una fuente de ingreso");
          return;
        }
        state.modal = { type: "income-entry", data: {} };
        renderModal();
        break;
      case "edit-income-entry": {
        const en = db.incomeEntries.find((e) => Number(e.id) === id);
        if (en) {
          state.modal = { type: "income-entry", data: { editing: en } };
          renderModal();
        }
        break;
      }
      case "delete-income-entry": {
        const removed = db.incomeEntries.find((e) => Number(e.id) === id);
        if (!removed) break;
        db.incomeEntries = db.incomeEntries.filter((e) => Number(e.id) !== id);
        persist();
        renderAll();
        showUndoToast("Registro de ingreso eliminado", () => {
          db.incomeEntries.push(removed);
          persist();
          renderAll();
        });
        break;
      }
      case "toggle-theme":
        db.settings.theme = db.settings.theme === "dark" ? "light" : "dark";
        persist();
        applyTheme();
        renderAll();
        break;
      case "toggle-card-alerts":
        db.settings.enableCardAlerts = !db.settings.enableCardAlerts;
        persist();
        renderAll();
        break;
      case "toggle-tips":
        db.settings.enableFinancialTips = !db.settings.enableFinancialTips;
        persist();
        renderAll();
        break;
      case "mark-all-read":
        db.readNotificationIds = buildNotificationsList().map((n) => n.id);
        persist();
        renderAll();
        showToast("Bandeja marcada como leída");
        break;
      case "test-native-notification": {
        const sent = D.NativeBridge.notify(
          "Nómade — Control Financiero",
          "Recuerda registrar tus gastos de hoy y aprovechar la ventana de 45 días en tus tarjetas."
        );
        showToast(sent ? "Notificación enviada al dispositivo" : "🔔 Aviso activo en bandeja inteligente (Nómade)");
        break;
      }
      case "export-backup-json":
        D.NativeBridge.exportFile(
          `Nomade_Backup_${D.getTodayISO()}.json`,
          JSON.stringify(db, null, 2),
          "application/json"
        );
        showToast("Respaldo JSON exportado");
        break;
      case "clear-all-data":
      case "restore-demo":
        openConfirmModal({
          title: "Vaciar todos los datos financieros",
          body: "Se eliminarán todos tus gastos, presupuestos, tarjetas, préstamos, ahorros, ingresos y recurrentes en este equipo y en la nube. Exporta un respaldo antes si deseas conservarlos.",
          confirmLabel: "Sí, vaciar todo",
          onConfirm: () => {
            db = {
              ...D.buildSeedDatabase(),
              lifeOS: db.lifeOS || D.defaultLifeOS(),
              expenses: [],
              budgets: [],
              creditCards: [],
              debts: [],
              debtPayments: [],
              savingsAccounts: [],
              savingsGoals: [],
              savingsTransactions: [],
              incomeSources: [],
              incomeEntries: [],
              recurringItems: []
            };
            persist();
            showToast("Datos vaciados — listo para empezar de cero");
          }
        });
        break;
      case "dash-range": {
        const nextRange = Number(actEl.getAttribute("data-val"));
        if ([3, 6, 12].includes(nextRange)) {
          state.dashTrendRange = nextRange;
          renderMainView();
        }
        break;
      }
      case "dash-metric": {
        const nextMetric = String(actEl.getAttribute("data-val") || "gastos");
        if (["gastos", "ingresos", "balance"].includes(nextMetric)) {
          state.dashTrendMetric = nextMetric;
          renderMainView();
        }
        break;
      }
      case "cal-sim-day": {
        const nextDay = Number(actEl.getAttribute("data-val"));
        if (Number.isFinite(nextDay) && nextDay >= 1 && nextDay <= 31) {
          state.cardSimDay = nextDay;
          renderMainView();
        }
        break;
      }
      case "toggle-card-guide":
        state.cardGuideOpen = !state.cardGuideOpen;
        renderMainView();
        break;
      case "paste-clipboard-capture": {
        D.NativeBridge.readClipboardText().then((clipText) => {
          const clean = String(clipText || "").trim();
          if (!clean) {
            showToast("Copia primero una alerta de Google Wallet o banco, o pégala en el cuadro");
            if (state.route !== "tracking") navigate("tracking");
            return;
          }
          if (state.route !== "tracking") state.route = "tracking";
          runAutoCaptureSimulation("auto", "", clean);
        });
        break;
      }
      case "toggle-track-pref": {
        const key = actEl.getAttribute("data-pref");
        if (!key) break;
        const st = D.NativeBridge.getAutoCaptureStatus(db);
        const nextPrefs = {
          enabled: true,
          googleWallet: true,
          banks: true,
          dedup120s: true,
          detectOtherBanks: false,
          ...(st.prefs || {})
        };
        nextPrefs[key] = !nextPrefs[key];
        db.settings.autoCapturePrefs = nextPrefs;
        D.NativeBridge.setAutoCapturePrefs(nextPrefs);
        persist();
        D.NativeBridge.haptic("light");
        renderAll();
        break;
      }
      case "run-track-sample": {
        const sid = actEl.getAttribute("data-sample-id");
        const sp = (D.AUTO_CAPTURE_SAMPLES || []).find((x) => x.id === sid);
        if (sp) {
          runAutoCaptureSimulation(sp.pkg, sp.title, sp.body);
        }
        break;
      }
      case "undo-auto-expense": {
        // Fix #1: deshacer siempre sobre la base activa multiusuario para sincronizar con Supabase en Android y Web
        const logId = Number(actEl.getAttribute("data-log-id") || 0);
        const expId = Number(actEl.getAttribute("data-expense-id") || 0);
        db.expenses = (db.expenses || []).filter((e) => Number(e.id) !== expId);
        db.autoCaptureLog = (db.autoCaptureLog || []).map((l) =>
          Number(l.id) === logId ? { ...l, status: "undone" } : l
        );
        persist();
        renderAll();
        showToast("Gasto automático deshecho");
        break;
      }
      case "open-cloud-sync":
        if (window.NomadeCloud && typeof window.NomadeCloud.openModal === "function") {
          window.NomadeCloud.openModal(() => db, showToast);
        }
        break;
    }
  });

  function findLatestActiveMonth(targetDb) {
    const months = [];
    (targetDb.expenses || []).forEach((e) => { if (e && e.date) months.push(String(e.date).slice(0, 7)); });
    (targetDb.incomeEntries || []).forEach((i) => { if (i && i.date) months.push(String(i.date).slice(0, 7)); });
    (targetDb.budgets || []).forEach((b) => { if (b && b.month) months.push(String(b.month).slice(0, 7)); });
    const valid = months.filter((m) => /^\d{4}-\d{2}$/.test(m));
    if (!valid.length) return D.getCurrentMonthISO();
    valid.sort((a, b) => b.localeCompare(a));
    return valid[0];
  }

  function hasMonthData(targetDb, ym) {
    return (targetDb.expenses || []).some((e) => String(e.date || "").startsWith(ym)) ||
      (targetDb.incomeEntries || []).some((i) => String(i.date || "").startsWith(ym)) ||
      (targetDb.budgets || []).some((b) => String(b.month || "").startsWith(ym));
  }

  window.__nomadeShowSyncToast = showToast;
  window.__getNomadeDatabase = () => db;
  window.__applyCloudDatabase = (nextDb, opts) => {
    if (!nextDb || typeof nextDb !== "object") return;
    const o = opts || {};
    const isModern = Array.isArray(nextDb.categories) && Array.isArray(nextDb.expenses) && nextDb.settings;
    const resolvedDb = isModern ? nextDb : (D.normalizeReplitDump ? (D.normalizeReplitDump(nextDb) || nextDb) : nextDb);
    const normalizedLifeOS = typeof D.normalizeLifeOS === "function" ? D.normalizeLifeOS(resolvedDb.lifeOS) : resolvedDb.lifeOS;
    if (nextDb._cloudUpdatedAt) resolvedDb._cloudUpdatedAt = nextDb._cloudUpdatedAt;
    if (db && typeof db === "object" && db !== resolvedDb) {
      const prevLifeOS = db.lifeOS && typeof db.lifeOS === "object" ? db.lifeOS : null;
      Object.keys(db).forEach((k) => {
        if (!(k in resolvedDb)) delete db[k];
      });
      Object.assign(db, resolvedDb);
      if (prevLifeOS && normalizedLifeOS && typeof normalizedLifeOS === "object") {
        Object.keys(prevLifeOS).forEach((k) => {
          if (!(k in normalizedLifeOS)) delete prevLifeOS[k];
        });
        Object.assign(prevLifeOS, normalizedLifeOS);
        db.lifeOS = prevLifeOS;
      } else if (normalizedLifeOS) {
        db.lifeOS = normalizedLifeOS;
      }
    } else {
      db = resolvedDb;
      if (normalizedLifeOS) db.lifeOS = normalizedLifeOS;
    }
    D.saveDB(db, {
      skipCloud: !o.pushAfterImport,
      markAllDirty: Boolean(o.markAllDirty || o.pushAfterImport)
    });
    if (o.fromCloud && !hasMonthData(db, state.month)) {
      const latest = findLatestActiveMonth(db);
      if (hasMonthData(db, latest)) {
        state.month = latest;
        state.year = Number(latest.slice(0, 4));
      }
    }
    applyTheme();
    const mainEl = document.getElementById("main-view");
    const activeEl = document.activeElement;
    const isEditingFormInMain = Boolean(
      o.fromCloud &&
      mainEl && (
        (activeEl && mainEl.contains(activeEl) && /^(INPUT|TEXTAREA|SELECT)$/.test(activeEl.tagName)) ||
        Array.from(mainEl.querySelectorAll("form input[type='text'], form textarea"))
          .some((el) => String(el.value || "").trim().length > 0)
      )
    );
    if (isEditingFormInMain) {
      renderShellState();
      renderModal();
      if (!mainEl.__pendingCloudRefresh) {
        mainEl.__pendingCloudRefresh = true;
        mainEl.addEventListener("focusout", () => {
          setTimeout(() => {
            if (!mainEl.__pendingCloudRefresh) return;
            const nowAct = document.activeElement;
            const stillEditing = Boolean(
              (nowAct && mainEl.contains(nowAct) && /^(INPUT|TEXTAREA|SELECT)$/.test(nowAct.tagName)) ||
              Array.from(mainEl.querySelectorAll("form input[type='text'], form textarea"))
                .some((el) => String(el.value || "").trim().length > 0)
            );
            if (!stillEditing) {
              mainEl.__pendingCloudRefresh = false;
              renderAll();
            }
          }, 220);
        }, { once: true });
      }
    } else {
      if (mainEl) mainEl.__pendingCloudRefresh = false;
      renderAll();
    }
    if (o.fromCloud && o.pulledChanges > 0 && !o.initialLogin) {
      const n = Number(o.pulledChanges);
      showToast(`Nube sincronizada · ${n} ${n === 1 ? "cambio actualizado" : "cambios actualizados"}`);
    }
  };

  window.__reloadNomadeForCurrentUser = (doInitialCloudSync) => {
    db = D.loadDB();
    const curYm = D.getCurrentMonthISO();
    const activeMonth = hasMonthData(db, curYm) ? curYm : findLatestActiveMonth(db);
    state.month = activeMonth;
    state.year = Number(activeMonth.slice(0, 4));
    applyTheme();
    renderAll();
    if (doInitialCloudSync && window.NomadeCloud && window.NomadeCloud.isCloudConfigured() && window.NomadeCloud.getSession() && navigator.onLine) {
      window.NomadeCloud.syncRecords(db, { initialLogin: true }).catch(() => {});
    }
  };

  // Inicialización al cargar DOM (incluye comprobantes compartidos y retorno OAuth nativo en Android)
  document.addEventListener("DOMContentLoaded", () => {
    applyTheme();
    renderAll();
    const pending = D.NativeBridge.consumePendingIntentPayload();
    if (pending) {
      if ((pending.oauthCallback || pending.shortcut || pending.shared) && typeof window.__dismissNomadeIntroImmediate === "function") {
        window.__dismissNomadeIntroImmediate();
      }
      if (pending.oauthCallback && typeof window.__onNativeOAuthCallback === "function") {
        window.__onNativeOAuthCallback(pending.oauthCallback);
      }
      if (pending.shortcut) window.__onShortcutAction(pending.shortcut);
      if (pending.shared) window.__onSharedTransactionText(pending.shared);
    }
  });
})();
