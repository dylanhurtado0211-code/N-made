/* MisGastos — Controlador Principal de Interfaz, Navegación y 10 Módulos Financieros */
(function () {
  const D = window.MisGastosData;
  const C = window.MisGastosCharts;
  const { ICONS } = C;

  const NAV_ITEMS = [
    { id: "dashboard", label: "Resumen", eyebrow: "Panel Principal", icon: ICONS.dashboard },
    { id: "expenses", label: "Gastos", eyebrow: "Movimientos", icon: ICONS.expenses },
    { id: "budgets", label: "Presupuestos", eyebrow: "Planificación", icon: ICONS.budgets },
    { id: "annual", label: "Anual", eyebrow: "Reporte", icon: ICONS.annual },
    { id: "debts", label: "Deudas", eyebrow: "Obligaciones", icon: ICONS.debts },
    { id: "cards", label: "Tarjetas", eyebrow: "Estrategia 45 Días", icon: ICONS.cards },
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
    route: "dashboard",
    month: initialMonth,
    year: Number(initialMonth.slice(0, 4)),
    drawerOpen: false,
    viewMode: db.settings.viewMode || (window.innerWidth >= 900 ? "desktop" : "mobile"),
    modal: null,
    expenseSearch: "",
    expenseCategoryFilter: "all",
    expenseMethodFilter: "all",
    expandedAmortDebtIds: {}
  };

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
    }, 2400);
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

  function persist() {
    D.saveDB(db);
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

  // Hook global para el botón físico "Atrás" de Android (MainActivity.kt)
  window.__handleAndroidBack = function () {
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
    if (state.route !== "dashboard") {
      navigate("dashboard");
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

  function navigate(routeId) {
    state.route = routeId;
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

  // ==================== 1. DASHBOARD (RESUMEN) ====================
  function renderDashboardView() {
    const curExp = getMonthExpenses(state.month);
    const prevMonth = D.shiftMonthISO(state.month, -1);
    const prevExp = getMonthExpenses(prevMonth);

    const totalMonth = curExp.reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);
    const totalPrevMonth = prevExp.reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);

    const [yr, mo] = state.month.split("-").map(Number);
    const isCurrentRealMonth = state.month === D.getCurrentMonthISO();
    const elapsedDays = isCurrentRealMonth ? Math.max(1, new Date().getDate()) : D.daysInMonth(yr, mo - 1);
    const avgDaily = totalMonth / elapsedDays;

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

    // Presupuestos del mes
    const budgets = getEnrichedBudgets(state.month);
    const totalBudgeted = budgets.reduce((s, b) => s + b.amount, 0);
    const totalBudgetSpent = budgets.reduce((s, b) => s + b.spent, 0);
    const budgetPct = totalBudgeted > 0 ? Math.min(100, (totalBudgetSpent / totalBudgeted) * 100) : 0;

    // Series últimos 6 meses (Tendencia + Ingresos vs Gastos)
    const sixMonths = [];
    for (let i = 5; i >= 0; i--) {
      const ym = D.shiftMonthISO(state.month, -i);
      const mExp = getMonthExpenses(ym).reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);
      const mInc = db.incomeEntries
        .filter((en) => en.date && en.date.startsWith(ym))
        .reduce((s, en) => s + Number(en.amount), 0);
      sixMonths.push({
        month: ym,
        total: mExp,
        ingresos: mInc,
        gastos: mExp,
        balance: mInc - mExp
      });
    }

    const currentBalanceObj = sixMonths[sixMonths.length - 1];
    const hasSurplus = currentBalanceObj.balance >= 0;
    const totalSavings = db.savingsAccounts.reduce((s, a) => s + Number(a.balance), 0);

    const remainingDebt = db.debts.reduce((sum, d) => {
      const st = D.calcDebtProgress(d, db.debtPayments.filter((p) => Number(p.debtId) === Number(d.id)));
      return sum + st.remainingBalance;
    }, 0);

    const diffVsPrev = totalMonth - totalPrevMonth;
    const diffLabel = totalPrevMonth > 0
      ? `${diffVsPrev <= 0 ? "▼" : "▲"} vs. mes anterior (${fmt(totalPrevMonth)})`
      : "Sin gastos el mes anterior";

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Panel Principal</p>
          <h1 class="page-title">Resumen</h1>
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
          <span class="mono-hero-pill ${hasSurplus ? "surplus" : "deficit"}">
            ${hasSurplus ? `▲ Superávit +${fmt(currentBalanceObj.balance)}` : `▼ Déficit −${fmt(Math.abs(currentBalanceObj.balance))}`}
          </span>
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
            <div class="mono-hero-cell-label">Presupuesto Mensual</div>
            <div class="mono-hero-cell-val tabular">${totalBudgeted > 0 ? fmt(totalBudgetSpent) : "Sin tope"}</div>
            <div class="mono-hero-cell-sub">
              ${totalBudgeted > 0
                ? (totalBudgetSpent > totalBudgeted
                    ? `Excedido por ${fmt(totalBudgetSpent - totalBudgeted)}`
                    : `${(100 - budgetPct).toFixed(0)}% libre de ${fmt(totalBudgeted)}`)
                : "Configura en Presupuestos"}
            </div>
            ${totalBudgeted > 0 ? `<div class="mono-hero-bar"><div class="mono-hero-bar-fill" style="width:${budgetPct.toFixed(1)}%;"></div></div>` : ""}
          </div>
        </div>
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
          <div class="kpi-meta">${db.debts.length} préstamo activo</div>
        </div>
      </div>

      <div class="grid-charts">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Tendencia de Gastos</h3>
              <p class="card-caption">Últimos 6 meses</p>
            </div>
          </div>
          ${C.renderTrendAreaChart(sixMonths)}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Distribución</h3>
              <p class="card-caption">Gasto por categoría principal</p>
            </div>
          </div>
          ${C.renderCategoryDonut(catBreakdown, fmt)}
        </div>
      </div>

      <div class="card" style="margin-bottom:12px;">
        <div class="card-header">
          <div>
            <h3 class="card-title">Ingresos vs Gastos</h3>
            <p class="card-caption">Últimos 6 meses</p>
          </div>
          <span class="badge ${hasSurplus ? "badge-success" : "badge-danger"}">
            ${hasSurplus ? "▲ Superávit este mes" : "▼ Déficit este mes"}
          </span>
        </div>
        ${C.renderIncomeVsExpenseBars(sixMonths)}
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
    const filtered = allMonth.filter((e) => {
      if (state.expenseSearch) {
        const q = state.expenseSearch.toLowerCase();
        const cat = getCategoryById(e.categoryId);
        if (!e.description.toLowerCase().includes(q) && !cat.name.toLowerCase().includes(q)) return false;
      }
      if (state.expenseCategoryFilter !== "all") {
        const treeIds = D.getCategoryTreeIds(db.categories, Number(state.expenseCategoryFilter));
        if (!treeIds.has(Number(e.categoryId))) return false;
      }
      if (state.expenseMethodFilter !== "all" && e.paymentMethod !== state.expenseMethodFilter) {
        return false;
      }
      return true;
    });

    const filteredTotal = filtered.reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Movimientos</p>
          <h1 class="page-title">Control de Gastos</h1>
          <p class="page-subtitle">${filtered.length} transacciones · Total personal: <strong>${fmt(filteredTotal)}</strong></p>
        </div>
        <div class="header-controls">
          ${renderPeriodPicker()}
          <button type="button" class="btn btn-outline btn-sm" data-action="export-csv">${ICONS.download} CSV</button>
          <button type="button" class="btn btn-primary" data-action="open-expense-modal">${ICONS.plus} Agregar</button>
        </div>
      </div>

      <div class="filter-bar">
        <input type="search" class="input" id="exp-search-input" placeholder="Buscar por descripción o categoría..." value="${esc(state.expenseSearch)}"/>
        <select class="select" id="exp-cat-filter">
          <option value="all">Todas las categorías</option>
          ${db.categories.map((c) => `<option value="${c.id}" ${String(state.expenseCategoryFilter) === String(c.id) ? "selected" : ""}>${c.parentId ? "↳ " : ""}${esc(c.name)}</option>`).join("")}
        </select>
        <select class="select" id="exp-method-filter" style="max-width:180px;">
          <option value="all" ${state.expenseMethodFilter === "all" ? "selected" : ""}>Todos los medios</option>
          <option value="cash" ${state.expenseMethodFilter === "cash" ? "selected" : ""}>Efectivo / Débito</option>
          <option value="card" ${state.expenseMethodFilter === "card" ? "selected" : ""}>Tarjeta de crédito</option>
        </select>
      </div>

      <div class="card">
        ${filtered.length === 0 ? `
          <div class="empty-state">
            <p>No se encontraron gastos con estos filtros en ${esc(formatMonthLabel(state.month))}.</p>
            <button type="button" class="btn btn-primary btn-sm" data-action="open-expense-modal">${ICONS.plus} Registrar gasto</button>
          </div>
        ` : `
          <div class="list-divide">
            ${filtered.map((e) => {
              const cat = getCategoryById(e.categoryId);
              const sharedNote = e.personalAmount != null && Number(e.personalAmount) !== Number(e.amount)
                ? `<span class="badge badge-neutral">Total factura: ${fmt(e.amount)}</span>`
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
    const totalBudgetSpent = budgets.reduce((s, b) => s + b.spent, 0);
    const monthExp = getMonthExpenses(state.month);
    const totalMonthSpent = monthExp.reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);
    const overallPct = totalLimit > 0 ? (totalMonthSpent / totalLimit) * 100 : 0;
    const prevMonth = D.shiftMonthISO(state.month, -1);
    const prevBudgets = db.budgets.filter((b) => b.month === prevMonth);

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
        ? "Sin presupuesto definido para este mes; la barra necesita un presupuesto para medir el avance."
        : totalBudgetSpent > totalLimit
          ? `Presupuesto excedido por ${fmt(totalBudgetSpent - totalLimit)} · Solo se descuentan gastos de categorías presupuestadas`
          : `Disponible en el presupuesto: ${fmt(totalLimit - totalBudgetSpent)} · Los gastos sin presupuesto no reducen este saldo`;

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
            <h3 class="card-title" style="text-transform:capitalize;">Progreso de gastos · ${esc(formatMonthLabel(state.month))}</h3>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:8px;">
          <span class="text-muted" style="font-size:13px;">Todos los gastos del mes</span>
          <span class="tabular" style="font-size:15px;font-weight:800;color:var(--text);">
            ${fmt(totalMonthSpent)}
            ${totalLimit > 0 ? `<span style="font-weight:500;color:var(--text-muted);font-size:13px;"> / ${fmt(totalLimit)} presupuestados</span>` : ""}
          </span>
        </div>
        <div class="progress-track" style="height:10px;margin-bottom:8px;">
          <div class="progress-fill" style="width:${Math.min(100, overallPct).toFixed(1)}%;background:${totalLimit > 0 && totalMonthSpent > totalLimit ? "var(--text-muted)" : overallPct >= 80 ? "var(--text-secondary)" : "var(--accent)"};"></div>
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
      const ym = `${yr}-${ String(m).padStart(2, "0") }`;
      const prevYm = `${prevYr}-${ String(m).padStart(2, "0") }`;
      const mExps = getMonthExpenses(ym);
      const pExps = getMonthExpenses(prevYm);
      const total = mExps.reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);
      const prevTotal = pExps.reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);
      monthsData.push({
        monthNum: m,
        name: new Date(yr, m - 1, 1).toLocaleDateString("es-CO", { month: "long" }),
        total,
        prevTotal,
        count: mExps.length
      });
    }

    const yearTotal = monthsData.reduce((s, m) => s + m.total, 0);
    const prevYearTotal = monthsData.reduce((s, m) => s + m.prevTotal, 0);
    const yearCount = monthsData.reduce((s, m) => s + m.count, 0);
    const topMonth = [...monthsData].sort((a, b) => b.total - a.total)[0];

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Reporte</p>
          <h1 class="page-title">Resumen Anual ${yr}</h1>
        </div>
        <div class="header-controls">
          <div class="period-picker">
            <button type="button" data-action="prev-year">${ICONS.chevLeft}</button>
            <span class="period-label" style="min-width:74px;">${yr}</span>
            <button type="button" data-action="next-year">${ICONS.chevRight}</button>
          </div>
        </div>
      </div>

      <div class="grid-kpis">
        <div class="kpi-card">
          <span class="kpi-label">Total del Año</span>
          <div class="kpi-value tabular">${fmt(yearTotal)}</div>
          <div class="kpi-meta">${yearCount} transacciones</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Promedio Mensual</span>
          <div class="kpi-value tabular">${fmt(yearTotal / 12)}</div>
          <div class="kpi-meta">Base 12 meses</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Mes Más Alto</span>
          <div class="kpi-value" style="text-transform:capitalize;font-size:18px;">${topMonth && topMonth.total > 0 ? esc(topMonth.name) : "—"}</div>
          <div class="kpi-meta tabular">${topMonth ? fmt(topMonth.total) : fmt(0)}</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Total ${prevYr}</span>
          <div class="kpi-value tabular">${fmt(prevYearTotal)}</div>
          <div class="kpi-meta">Comparativa anual</div>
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
          <h3 class="card-title">Desglose por Mes</h3>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Mes</th>
                <th class="text-right">${yr}</th>
                <th class="text-right">${prevYr}</th>
                <th class="text-right">Variación</th>
                <th class="text-right">Gastos</th>
              </tr>
            </thead>
            <tbody>
              ${monthsData.map((m) => {
                const pct = m.prevTotal > 0 ? ((m.total - m.prevTotal) / m.prevTotal) * 100 : null;
                return `
                  <tr>
                    <td style="text-transform:capitalize;font-weight:600;">${esc(m.name)}</td>
                    <td class="text-right tabular" style="font-weight:700;">${fmt(m.total)}</td>
                    <td class="text-right tabular text-muted">${fmt(m.prevTotal)}</td>
                    <td class="text-right tabular ${pct == null ? "text-muted" : pct > 0 ? "text-danger" : "text-success"}">
                      ${pct == null ? "—" : `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`}
                    </td>
                    <td class="text-right tabular text-muted">${m.count || "—"}</td>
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

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Obligaciones</p>
          <h1 class="page-title">Deudas y Préstamos</h1>
          <p class="page-subtitle">Registra pagos y consulta tu tabla de amortización francesa</p>
        </div>
        <div class="header-controls">
          <button type="button" class="btn btn-primary" data-action="open-debt-modal">${ICONS.plus} Nuevo Préstamo</button>
        </div>
      </div>

      <div class="grid-kpis-3">
        <div class="kpi-card">
          <span class="kpi-label">Saldo Pendiente</span>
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
                    <div class="kpi-label">Saldo Actual</div>
                    <div class="tabular" style="font-weight:800;margin-top:3px;">${fmt(stats.remainingBalance)}</div>
                  </div>
                  <div style="background:var(--bg-subtle);padding:10px;border-radius:10px;">
                    <div class="kpi-label">Total Intereses</div>
                    <div class="tabular text-warning" style="font-weight:800;margin-top:3px;">${fmt(stats.totalInterest)}</div>
                  </div>
                </div>

                <div class="progress-track" style="margin-bottom:6px;">
                  <div class="progress-fill" style="width:${stats.pct.toFixed(1)}%;background:var(--accent);"></div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--text-secondary);">
                  <span>Cuotas cubiertas: <strong>${stats.coveredPeriods} de ${debt.termMonths}</strong> · Pagado: ${fmt(stats.paidTotal)}</span>
                  <button type="button" class="btn btn-ghost btn-sm" data-action="toggle-amort" data-id="${debt.id}">
                    ${showTable ? "Ocultar amortización ▲" : "Ver tabla de amortización ▼"}
                  </button>
                </div>

                ${payments.length > 0 ? `
                  <div style="margin-top:12px;border-top:1px solid var(--border);padding-top:10px;">
                    <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:6px;">PAGOS REGISTRADOS (${payments.length})</div>
                    <div class="list-divide">
                      ${payments.slice(0, 5).map((p) => `
                        <div class="item-row" style="padding:7px 0;">
                          <span style="font-size:13px;">${formatDateShort(p.paymentDate)} ${p.notes ? `· <span class="text-muted">${esc(p.notes)}</span>` : ""}</span>
                          <span style="display:inline-flex;align-items:center;gap:6px;">
                            <strong class="tabular text-success">${fmt(p.amount)}</strong>
                            <button type="button" class="btn btn-ghost btn-icon text-danger" style="width:28px;height:28px;min-height:28px;" data-action="delete-debt-payment" data-id="${p.id}">${ICONS.trash}</button>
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

  // ==================== 6. TARJETAS DE CRÉDITO Y ESTRATEGIA 45 DÍAS ====================
  function renderCardsView() {
    const curMonthExp = getMonthExpenses(state.month);
    const [yr, mo] = state.month.split("-").map(Number);
    const totalDays = D.daysInMonth(yr, mo - 1);
    const firstDowMonday0 = (new Date(yr, mo - 1, 1).getDay() + 6) % 7;
    const todayISO = D.getTodayISO();

    return `
      <div class="page-header">
        <div>
          <p class="page-eyebrow">Estrategia 45 Días</p>
          <h1 class="page-title">Tarjetas de Crédito</h1>
          <p class="page-subtitle">Gestiona tus cortes, pagos y ventana óptima de compras a 0% interés</p>
        </div>
        <div class="header-controls">
          ${renderPeriodPicker()}
          <button type="button" class="btn btn-primary" data-action="open-card-modal">${ICONS.plus} Nueva Tarjeta</button>
        </div>
      </div>

      ${db.creditCards.length === 0 ? `
        <div class="card empty-state">
          <p>Agrega tus tarjetas para ver el calendario de pagos y la estrategia de 45 días.</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="open-card-modal">${ICONS.plus} Agregar tarjeta</button>
        </div>
      ` : `
        <div class="grid-2">
          ${db.creditCards.map((card) => {
            const cyc = D.calcCardCycle(card, new Date());
            const spentThisMonth = curMonthExp
              .filter((e) => Number(e.creditCardId) === Number(card.id))
              .reduce((s, e) => s + Number(e.amount), 0);
            const cardColor = card.color || D.CARD_COLORS[0].value;
            return `
              <div class="cc-plastic" style="--card-bg:${esc(cardColor)};">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;">
                  <div>
                    <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;opacity:0.88;">${esc(card.bank)}</div>
                    <div style="font-size:19px;font-weight:800;margin-top:2px;">${esc(card.name)}</div>
                  </div>
                  <div style="display:flex;gap:4px;">
                    <button type="button" class="btn btn-icon" style="background:rgba(255,255,255,0.18);color:#fff;width:32px;height:32px;min-height:32px;" data-action="edit-card" data-id="${card.id}">${ICONS.edit}</button>
                    <button type="button" class="btn btn-icon" style="background:rgba(255,255,255,0.18);color:#fff;width:32px;height:32px;min-height:32px;" data-action="delete-card" data-id="${card.id}">${ICONS.trash}</button>
                  </div>
                </div>

                <div class="cc-metrics">
                  <div class="cc-metric-box">
                    <div class="cc-metric-label">Corte</div>
                    <div class="cc-metric-val">Día ${card.cutoffDay}</div>
                  </div>
                  <div class="cc-metric-box">
                    <div class="cc-metric-label">Pago (${cyc.cycleLabel})</div>
                    <div class="cc-metric-val">Día ${card.paymentDay}</div>
                  </div>
                  <div class="cc-metric-box">
                    <div class="cc-metric-label">Gasto del mes</div>
                    <div class="cc-metric-val tabular">${fmt(spentThisMonth)}</div>
                  </div>
                </div>

                <div class="cc-strategy-banner">
                  <span>✨ Compra después del día ${card.cutoffDay} → <strong>hasta ${cyc.maxFreeDays} días gratis</strong></span>
                  <span style="font-weight:800;white-space:nowrap;">Hoy: ${cyc.freeDaysToday}d</span>
                </div>
              </div>
            `;
          }).join("")}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Calendario de Cortes, Pagos y Ventana Óptima</h3>
              <p class="card-caption">Resaltado = ventana óptima post-corte · Puntos = corte (●) y límite de pago (◆)</p>
            </div>
          </div>
          <div class="cal-grid">
            ${["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => `<div class="cal-dow">${d}</div>`).join("")}
            ${Array.from({ length: firstDowMonday0 }).map(() => `<div></div>`).join("")}
            ${Array.from({ length: totalDays }).map((_, idx) => {
              const day = idx + 1;
              const iso = `${state.month}-${String(day).padStart(2, "0")}`;
              const isOptimal = db.creditCards.some((c) => day > c.cutoffDay && day <= c.cutoffDay + 5);
              const markers = db.creditCards.flatMap((c) => {
                const list = [];
                if (c.cutoffDay === day) list.push(`<span class="cal-dot" style="background:${c.color};" title="Corte ${esc(c.name)}"></span>`);
                if (c.paymentDay === day) list.push(`<span class="cal-dot" style="background:var(--text);border-radius:1px;" title="Pago ${esc(c.name)}"></span>`);
                return list;
              }).join("");
              return `
                <div class="cal-day ${isOptimal ? "optimal" : ""} ${iso === todayISO ? "today" : ""}">
                  <span>${day}</span>
                  <div class="cal-dots">${markers}</div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `}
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
                        <button type="button" class="btn btn-ghost btn-icon" style="width:28px;height:28px;min-height:28px;" data-action="delete-savings-goal" data-id="${g.id}">${ICONS.trash}</button>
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
            ${[...db.savingsTransactions].reverse().slice(0, 12).map((tx) => {
              const acc = db.savingsAccounts.find((a) => Number(a.id) === Number(tx.accountId));
              return `
                <div class="item-row">
                  <div>
                    <p class="item-title">${esc(tx.notes || (tx.type === "deposit" ? "Depósito" : "Retiro"))}</p>
                    <p class="item-sub">${acc ? esc(acc.name) : "Cuenta"} · ${formatDateShort(tx.date)}</p>
                  </div>
                  <span class="tabular ${tx.type === "deposit" ? "text-success" : "text-danger"}" style="font-weight:700;">
                    ${tx.type === "deposit" ? "+" : "−"}${fmt(tx.amount)}
                  </span>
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
    const expectedMonthly = db.incomeSources
      .filter((s) => s.isActive)
      .reduce((acc, s) => acc + Number(s.expectedAmount || 0), 0);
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
          <div class="kpi-meta">${db.incomeSources.filter((s) => s.isActive).length} fuentes activas</div>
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
                const exp = Number(src.expectedAmount || 0);
                const pct = exp > 0 ? Math.min(100, (rec / exp) * 100) : 100;
                return `
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
                      <span style="font-weight:600;font-size:14px;">${esc(src.name)}</span>
                      <span style="display:inline-flex;align-items:center;gap:6px;">
                        <span class="tabular" style="font-size:13px;"><strong class="text-success">${fmt(rec)}</strong>${exp > 0 ? ` / ${fmt(exp)}` : ""}</span>
                        <button type="button" class="btn btn-ghost btn-icon text-danger" style="width:26px;height:26px;min-height:26px;" data-action="delete-income-source" data-id="${src.id}">${ICONS.trash}</button>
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
                      <button type="button" class="btn btn-ghost btn-icon text-danger" data-action="delete-income-entry" data-id="${en.id}">${ICONS.trash}</button>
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
                ${db.categories.map((c) => `<option value="${c.id}" ${Number(editing?.categoryId || data.categoryId || 1) === Number(c.id) ? "selected" : ""}>${c.parentId ? "↳ " : ""}${esc(c.name)}</option>`).join("")}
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
            <div class="field">
              <label>Tarjeta Utilizada</label>
              ${db.creditCards.length > 0 ? `
                <select class="select" name="creditCardId" id="modal-card-select">
                  ${db.creditCards.map((c) => `<option value="${c.id}" ${String(selectedCardId) === String(c.id) ? "selected" : ""}>${esc(c.name)} (${esc(c.bank)} · Corte día ${c.cutoffDay})</option>`).join("")}
                </select>
                ${cardHint ? `<div class="card-caption text-success" style="margin-top:5px;">✨ Comprando hoy con ${esc(activeCard.name)} tienes <strong>${cardHint.freeDaysToday} días sin intereses</strong>.</div>` : ""}
              ` : `
                <select class="select" name="bank">
                  ${D.COLOMBIAN_BANKS.map((b) => `<option value="${esc(b)}">${esc(b)}</option>`).join("")}
                </select>
              `}
            </div>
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
      const debt = db.debts.find((d) => Number(d.id) === Number(data.debtId));
      const prog = debt ? D.calcDebtProgress(debt, db.debtPayments.filter((p) => Number(p.debtId) === Number(debt.id))) : null;
      title = `Registrar Abono — ${debt ? debt.name : ""}`;
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="field">
            <label>Monto del Pago *</label>
            <input type="number" class="input" name="amount" min="1" step="any" required value="${prog ? Math.round(prog.cuota) : ""}"/>
          </div>
          <div class="field">
            <label>Fecha de Pago *</label>
            <input type="date" class="input" name="paymentDate" required value="${D.getTodayISO()}"/>
          </div>
          <div class="field">
            <label>Nota (opcional)</label>
            <input type="text" class="input" name="notes" placeholder="Ej. Cuota mensual o abono extra"/>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">Registrar Pago</button>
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
      title = "Nueva Meta de Ahorro";
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="field">
            <label>Nombre de la Meta *</label>
            <input type="text" class="input" name="name" required placeholder="Ej. Vacaciones, Cuota Inicial..."/>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Monto Objetivo (opcional)</label>
              <input type="number" class="input" name="targetAmount" min="0" step="any" placeholder="Sin límite"/>
            </div>
            <div class="field">
              <label>Ahorrado Inicial</label>
              <input type="number" class="input" name="currentAmount" min="0" step="any" value="0"/>
            </div>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Cuenta Vinculada</label>
              <select class="select" name="accountId">
                <option value="">Sin cuenta específica</option>
                ${db.savingsAccounts.map((a) => `<option value="${a.id}">${esc(a.name)} (${esc(a.institution)})</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Fecha Límite (opcional)</label>
              <input type="date" class="input" name="deadline"/>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">Crear Meta</button>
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
      title = "Nueva Fuente de Ingreso";
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="field">
            <label>Nombre de la Fuente *</label>
            <input type="text" class="input" name="name" required placeholder="Ej. Nómina Empresa, Consultoría..."/>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Categoría</label>
              <select class="select" name="category">
                ${D.INCOME_CATEGORIES.map((c) => `<option value="${c.value}">${esc(c.label)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Frecuencia</label>
              <select class="select" name="frequency">
                ${D.INCOME_FREQUENCIES.map((f) => `<option value="${f.value}">${esc(f.label)}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="field">
            <label>Monto Mensual Esperado (opcional)</label>
            <input type="number" class="input" name="expectedAmount" min="0" step="any" placeholder="Ej. 4500000"/>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">Crear Fuente</button>
          </div>
        </form>
      `;
    } else if (type === "income-entry") {
      title = "Registrar Ingreso Recibido";
      bodyHTML = `
        <form id="modal-form" class="form-grid">
          <div class="field">
            <label>Fuente de Ingreso *</label>
            <select class="select" name="sourceId" required>
              ${db.incomeSources.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("")}
            </select>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label>Monto Recibido *</label>
              <input type="number" class="input" name="amount" min="1" step="any" required placeholder="Ej. 2400000"/>
            </div>
            <div class="field">
              <label>Fecha *</label>
              <input type="date" class="input" name="date" required value="${D.getTodayISO()}"/>
            </div>
          </div>
          <div class="field">
            <label>Notas (opcional)</label>
            <input type="text" class="input" name="notes" placeholder="Ej. Pago primera quincena"/>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-outline" data-action="close-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">Registrar Ingreso</button>
          </div>
        </form>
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
      const rawPersonal = fd.get("personalAmount");
      const personalAmount = rawPersonal ? Number(rawPersonal) : amount;
      const method = data.paymentMethod || (data.editing ? data.editing.paymentMethod : "cash");
      let creditCardId = null;
      let bank = null;
      if (method === "card") {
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
        categoryId: Number(fd.get("categoryId")),
        date: String(fd.get("date")),
        paymentMethod: method,
        creditCardId,
        bank
      };

      if (data.editing) {
        db.expenses = db.expenses.map((e) => (e.id === data.editing.id ? { ...e, ...payload } : e));
        showToast("Gasto actualizado");
      } else {
        db.expenses.push({ id: D.allocId(db), ...payload });
        state.month = payload.date.slice(0, 7);
        showToast("Gasto registrado");
      }
    } else if (type === "budget") {
      const amount = Number(fd.get("amount"));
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
        color: String(fd.get("color") || "#6366f1")
      };
      if (data.editing) {
        db.creditCards = db.creditCards.map((c) => (c.id === data.editing.id ? { ...c, ...payload } : c));
      } else {
        db.creditCards.push({ id: D.allocId(db), ...payload });
      }
      showToast("Tarjeta guardada");
    } else if (type === "debt") {
      const payload = {
        name: String(fd.get("name")).trim(),
        principal: Number(fd.get("principal")),
        monthlyRate: Number(fd.get("monthlyRate")),
        termMonths: Number(fd.get("termMonths")),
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
      db.debtPayments.push({
        id: D.allocId(db),
        debtId: Number(data.debtId),
        amount: Number(fd.get("amount")),
        paymentDate: String(fd.get("paymentDate")),
        notes: String(fd.get("notes") || "").trim()
      });
      showToast("Abono registrado");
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
        annualRate: Number(fd.get("annualRate") || 0),
        balance: Number(fd.get("balance") || 0),
        color: String(fd.get("color") || "#a1a1aa")
      };
      if (data.editing) {
        db.savingsAccounts = db.savingsAccounts.map((a) => (a.id === data.editing.id ? { ...a, ...payload } : a));
      } else {
        db.savingsAccounts.push({ id: D.allocId(db), ...payload });
      }
      showToast("Cuenta de ahorro guardada");
    } else if (type === "savings-goal") {
      db.savingsGoals.push({
        id: D.allocId(db),
        name: String(fd.get("name")).trim(),
        targetAmount: fd.get("targetAmount") ? Number(fd.get("targetAmount")) : null,
        currentAmount: Number(fd.get("currentAmount") || 0),
        accountId: fd.get("accountId") ? Number(fd.get("accountId")) : null,
        deadline: String(fd.get("deadline") || ""),
        color: "#a1a1aa"
      });
      showToast("Meta creada");
    } else if (type === "savings-tx") {
      const txType = String(fd.get("txType"));
      const amt = Number(fd.get("amount"));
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
      db.incomeSources.push({
        id: D.allocId(db),
        name: String(fd.get("name")).trim(),
        category: String(fd.get("category")),
        frequency: String(fd.get("frequency")),
        expectedAmount: fd.get("expectedAmount") ? Number(fd.get("expectedAmount")) : null,
        color: "#a1a1aa",
        isActive: true
      });
      showToast("Fuente creada");
    } else if (type === "income-entry") {
      const dateStr = String(fd.get("date"));
      db.incomeEntries.push({
        id: D.allocId(db),
        sourceId: Number(fd.get("sourceId")),
        amount: Number(fd.get("amount")),
        date: dateStr,
        notes: String(fd.get("notes") || "").trim()
      });
      state.month = dateStr.slice(0, 7);
      showToast("Ingreso registrado");
    }

    D.NativeBridge.haptic("confirm");
    persist();
    state.modal = null;
    renderAll();
  }

  // ==================== EXPORTACIÓN CSV / JSON ====================
  function exportCurrentMonthCSV() {
    const rows = getMonthExpenses(state.month);
    const header = ["Fecha", "Descripcion", "Categoria", "MetodoPago", "Banco", "MontoTotal", "AportePersonal", "Moneda"];
    const lines = [header.join(",")];
    rows.forEach((e) => {
      const cat = getCategoryById(e.categoryId);
      const cols = [
        e.date,
        `"${String(e.description).replace(/"/g, '""')}"`,
        `"${String(cat.name).replace(/"/g, '""')}"`,
        e.paymentMethod === "card" ? "Tarjeta" : "Efectivo",
        `"${String(e.bank || "").replace(/"/g, '""')}"`,
        e.amount,
        e.personalAmount ?? e.amount,
        db.settings.currency
      ];
      lines.push(cols.join(","));
    });
    D.NativeBridge.exportFile(`Nomade_${state.month}.csv`, lines.join("\n"), "text/csv;charset=utf-8");
    showToast("CSV generado");
  }

  // ==================== RENDERIZADO GLOBAL Y EVENTOS ====================
  function renderShellState() {
    const activeItem = NAV_ITEMS.find((n) => n.id === state.route) || NAV_ITEMS[0];

    const sectionEl = document.getElementById("topbar-section-label");
    if (sectionEl) sectionEl.textContent = activeItem.label;

    const navHTML = NAV_ITEMS.map((item) => `
      <button type="button" class="nav-item ${state.route === item.id ? "active" : ""}" data-nav="${item.id}" title="${esc(item.label)}">
        ${item.icon}
        <span class="nav-label">${esc(item.label)}</span>
      </button>
    `).join("");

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
    switch (state.route) {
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
      default: main.innerHTML = renderDashboardView();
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
              persist();
              applyTheme();
              renderAll();
              showToast("Respaldo importado correctamente");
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
    let res = null;
    if (D.NativeBridge.isAndroid()) {
      res = D.NativeBridge.testAutoCaptureNotification(sourceHint, title, body);
      db = D.loadDB();
    } else {
      const st = D.NativeBridge.getAutoCaptureStatus(db);
      res = D.applyWebAutoCapture(db, sourceHint, title, body, st.prefs);
      persist();
    }

    if (!res || !res.ok) {
      showToast(res?.reason || "No se detectó un gasto válido");
      return;
    }

    D.NativeBridge.haptic("confirm");
    if (res.status === "batch") {
      const extra = res.merged > 0 ? ` · ${res.merged} duplicados fusionados` : "";
      showToast(`⚡ Lote procesado: ${res.recorded} gastos (${fmt(res.amount)})${extra}`);
    } else if (res.status === "recorded") {
      showToast(`⚡ Registrado: ${fmt(res.amount)} · ${res.merchant} (${res.categoryName || "Varios"})`);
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
        renderMainView();
        break;
      case "next-month":
        state.month = D.shiftMonthISO(state.month, 1);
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
      case "delete-expense":
        db.expenses = db.expenses.filter((e) => Number(e.id) !== id);
        persist();
        renderAll();
        showToast("Gasto eliminado");
        break;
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
      case "delete-budget":
        db.budgets = db.budgets.filter((x) => Number(x.id) !== id);
        persist();
        renderAll();
        showToast("Presupuesto eliminado");
        break;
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
      case "delete-card":
        db.creditCards = db.creditCards.filter((c) => Number(c.id) !== id);
        persist();
        renderAll();
        showToast("Tarjeta eliminada");
        break;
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
      case "delete-debt":
        db.debts = db.debts.filter((d) => Number(d.id) !== id);
        db.debtPayments = db.debtPayments.filter((p) => Number(p.debtId) !== id);
        persist();
        renderAll();
        showToast("Préstamo eliminado");
        break;
      case "open-debt-payment-modal":
        state.modal = { type: "debt-payment", data: { debtId: id } };
        renderModal();
        break;
      case "delete-debt-payment":
        db.debtPayments = db.debtPayments.filter((p) => Number(p.id) !== id);
        persist();
        renderAll();
        showToast("Pago eliminado y saldo recalculado");
        break;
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
        const used = db.expenses.some((e) => Number(e.categoryId) === id);
        if (used) {
          showToast("Solo puedes eliminar categorías sin gastos asociados");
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
      case "delete-savings-acc":
        db.savingsAccounts = db.savingsAccounts.filter((a) => Number(a.id) !== id);
        persist();
        renderAll();
        showToast("Cuenta eliminada");
        break;
      case "open-savings-goal-modal":
        state.modal = { type: "savings-goal", data: {} };
        renderModal();
        break;
      case "delete-savings-goal":
        db.savingsGoals = db.savingsGoals.filter((g) => Number(g.id) !== id);
        persist();
        renderAll();
        showToast("Meta eliminada");
        break;
      case "open-savings-tx-modal":
        if (db.savingsAccounts.length === 0) {
          showToast("Primero crea una cuenta de ahorro");
          return;
        }
        state.modal = { type: "savings-tx", data: {} };
        renderModal();
        break;
      case "open-income-source-modal":
        state.modal = { type: "income-source", data: {} };
        renderModal();
        break;
      case "delete-income-source":
        db.incomeSources = db.incomeSources.filter((s) => Number(s.id) !== id);
        db.incomeEntries = db.incomeEntries.filter((e) => Number(e.sourceId) !== id);
        persist();
        renderAll();
        showToast("Fuente eliminada");
        break;
      case "open-income-entry-modal":
        if (db.incomeSources.length === 0) {
          showToast("Primero crea una fuente de ingreso");
          return;
        }
        state.modal = { type: "income-entry", data: {} };
        renderModal();
        break;
      case "delete-income-entry":
        db.incomeEntries = db.incomeEntries.filter((e) => Number(e.id) !== id);
        persist();
        renderAll();
        showToast("Registro eliminado");
        break;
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
        showToast(sent ? "Notificación enviada al dispositivo" : "Aviso simulado en bandeja (concede permiso en Android)");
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
      case "restore-demo":
        db = D.buildSeedDatabase();
        persist();
        applyTheme();
        renderAll();
        showToast("Datos de ejemplo restaurados");
        break;
      case "clear-all-data":
        db = {
          ...D.buildSeedDatabase(),
          expenses: [],
          budgets: [],
          creditCards: [],
          debts: [],
          debtPayments: [],
          savingsAccounts: [],
          savingsGoals: [],
          savingsTransactions: [],
          incomeSources: [],
          incomeEntries: []
        };
        persist();
        renderAll();
        showToast("Datos vaciados — listo para empezar de cero");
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
        const logId = Number(actEl.getAttribute("data-log-id") || 0);
        const expId = Number(actEl.getAttribute("data-expense-id") || 0);
        if (D.NativeBridge.isAndroid()) {
          D.NativeBridge.undoAutoCapturedExpense(logId, expId);
          db = D.loadDB();
        } else {
          db.expenses = (db.expenses || []).filter((e) => Number(e.id) !== expId);
          db.autoCaptureLog = (db.autoCaptureLog || []).map((l) =>
            Number(l.id) === logId ? { ...l, status: "undone" } : l
          );
          persist();
        }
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

  window.__getNomadeDatabase = () => db;
  window.__applyCloudDatabase = (nextDb, opts) => {
    if (!nextDb || typeof nextDb !== "object") return;
    const isModern = Array.isArray(nextDb.categories) && Array.isArray(nextDb.expenses) && nextDb.settings;
    db = isModern ? nextDb : (D.normalizeReplitDump ? (D.normalizeReplitDump(nextDb) || nextDb) : nextDb);
    if (nextDb._cloudUpdatedAt) db._cloudUpdatedAt = nextDb._cloudUpdatedAt;
    D.saveDB(db, { skipCloud: !(opts && opts.pushAfterImport) });
    applyTheme();
    renderAll();
  };

  window.__reloadNomadeForCurrentUser = (doInitialCloudSync) => {
    db = D.loadDB();
    const latestMonth = (db.expenses && db.expenses.length > 0)
      ? [...db.expenses].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))[0].date.slice(0, 7)
      : D.getCurrentMonthISO();
    state.month = latestMonth;
    state.year = Number(latestMonth.slice(0, 4));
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
