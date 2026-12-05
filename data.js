/* MisGastos — Motor de Datos Local, Fórmulas Financieras y Puente Nativo Android */
(function () {
  const STORAGE_KEY = "nomade_mono_v8";

  const CURRENCIES = {
    COP: { code: "COP", locale: "es-CO", decimals: 0, label: "Peso Colombiano (COP)" },
    USD: { code: "USD", locale: "en-US", decimals: 2, label: "Dólar Estadounidense (USD)" },
    MXN: { code: "MXN", locale: "es-MX", decimals: 2, label: "Peso Mexicano (MXN)" },
    EUR: { code: "EUR", locale: "es-ES", decimals: 2, label: "Euro (EUR)" },
    PEN: { code: "PEN", locale: "es-PE", decimals: 2, label: "Sol Peruano (PEN)" },
    CLP: { code: "CLP", locale: "es-CL", decimals: 0, label: "Peso Chileno (CLP)" },
    ARS: { code: "ARS", locale: "es-AR", decimals: 0, label: "Peso Argentino (ARS)" }
  };

  const COLOMBIAN_BANKS = [
    "Nu",
    "Lulo Bank",
    "Bancolombia",
    "Davivienda",
    "Banco de Bogotá",
    "Nequi",
    "Daviplata",
    "Otro"
  ];

  const SUGGESTED_EA_RATES = {
    "Nu": 11.0,
    "Lulo Bank": 13.0,
    "Bancolombia": 0.05,
    "Davivienda": 1.0,
    "Banco de Bogotá": 0.5,
    "Nequi": 0.0,
    "Daviplata": 0.0,
    "Otro": 0.0
  };

  const CARD_COLORS = [
    { label: "Dorado Bronce", value: "#9a5b13" },
    { label: "Esmeralda", value: "#0e6b50" },
    { label: "Violeta Nu", value: "#5b21b6" },
    { label: "Azul Zafiro", value: "#1d4ed8" },
    { label: "Carmesí", value: "#9f1239" },
    { label: "Petróleo", value: "#0e7490" },
    { label: "Terracota", value: "#c2410c" },
    { label: "Antracita", value: "#1e2430" }
  ];

  const INCOME_CATEGORIES = [
    { value: "salary", label: "Salario / Nómina" },
    { value: "freelance", label: "Freelance / Honorarios" },
    { value: "investment", label: "Inversión / Rendimientos" },
    { value: "business", label: "Negocio / Ventas" },
    { value: "other", label: "Otro" }
  ];

  const INCOME_FREQUENCIES = [
    { value: "monthly", label: "Mensual" },
    { value: "biweekly", label: "Quincenal" },
    { value: "weekly", label: "Semanal" },
    { value: "quarterly", label: "Trimestral" },
    { value: "annual", label: "Anual" },
    { value: "one-time", label: "Único" }
  ];

  const FINANCIAL_TIPS = [
    {
      kind: "tip",
      title: "Estrategia de los 45 días en tarjetas",
      body: "Realiza tus compras importantes justo el día después de la fecha de corte de tu tarjeta: ganarás entre 40 y 45 días de financiación a 0% de interés pagando a 1 sola cuota."
    },
    {
      kind: "tip",
      title: "Regla 50 / 30 / 20 adaptada",
      body: "Destina máximo el 50% de tus ingresos netos a gastos esenciales, 30% a estilo de vida y reserva al menos el 20% en cuentas de alto rendimiento E.A. o abono a deudas."
    },
    {
      kind: "motivation",
      title: "El interés compuesto juega a tu favor",
      body: "Mantener tu fondo de emergencia en bolsillos de alta rentabilidad (11%–13% E.A.) protege tu liquidez frente a la inflación sin perder disponibilidad inmediata."
    },
    {
      kind: "tip",
      title: "Abonos extraordinarios a capital",
      body: "En préstamos con sistema de amortización francés, los primeros meses pagan más intereses. Un abono extra al inicio reduce drásticamente el costo financiero total."
    }
  ];

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function getTodayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function getCurrentMonthISO() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  }

  function shiftMonthISO(ym, delta) {
    const [y, m] = ym.split("-").map(Number);
    const dt = new Date(y, m - 1 + delta, 1);
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}`;
  }

  function daysInMonth(year, monthIndex0) {
    return new Date(year, monthIndex0 + 1, 0).getDate();
  }

  function buildDefaultCategories() {
    return [
      { id: 1, name: "Alimentación", color: "#f4f4f5", icon: "utensils", parentId: null },
      { id: 2, name: "Mercado", color: "#d4d4d8", icon: "cart", parentId: 1 },
      { id: 3, name: "Restaurantes y Café", color: "#a1a1aa", icon: "coffee", parentId: 1 },
      { id: 4, name: "Vivienda y Servicios", color: "#d4d4d8", icon: "home", parentId: null },
      { id: 5, name: "Arriendo / Cuota", color: "#a1a1aa", icon: "home", parentId: 4 },
      { id: 6, name: "Servicios e Internet", color: "#71717a", icon: "zap", parentId: 4 },
      { id: 7, name: "Transporte", color: "#a1a1aa", icon: "car", parentId: null },
      { id: 8, name: "Salud y Bienestar", color: "#71717a", icon: "heart", parentId: null },
      { id: 9, name: "Entretenimiento", color: "#52525b", icon: "film", parentId: null },
      { id: 10, name: "Compras y Tecnología", color: "#d4d4d8", icon: "bag", parentId: null },
      { id: 11, name: "Educación", color: "#71717a", icon: "book", parentId: null }
    ];
  }

  function remapColorimetric(_hex, idx = 0) {
    const palette = ["#f4f4f5", "#d4d4d8", "#a1a1aa", "#71717a", "#52525b", "#3f3f46"];
    return palette[Math.abs(Number(idx) || 0) % palette.length];
  }

  function defaultSettings() {
    return {
      currency: "COP",
      theme: "dark",
      paletteVersion: "mono_v8",
      viewMode: "mobile",
      userName: "Nómade",
      reminderTimes: ["09:00", "14:00", "20:00"],
      enableExpenseReminders: false,
      enableFinancialTips: false,
      enableCardAlerts: false
    };
  }

  function buildSeedDatabase() {
    if (typeof window !== "undefined" && window.__REPLIT_SEED_DB__) {
      return normalizeReplitDump(window.__REPLIT_SEED_DB__);
    }
    return {
      settings: defaultSettings(),
      readNotificationIds: [],
      categories: buildDefaultCategories(),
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
      nextId: 500
    };
  }

  function normalizeReplitDump(raw) {
    if (!raw || typeof raw !== "object") return null;
    const defSettings = defaultSettings();
    const defCats = buildDefaultCategories();
    const pick = (a, b) => (Array.isArray(raw[a]) ? raw[a] : Array.isArray(raw[b]) ? raw[b] : []);

    const categories = pick("categories", "categories").map((c, i) => ({
      id: Number(c.id ?? i + 1),
      name: String(c.name ?? "Categoría"),
      color: remapColorimetric(c.color, i),
      icon: String(c.icon ?? "tag"),
      parentId: c.parentId ?? c.parent_id ?? null
    }));

    const distinctCardColors = CARD_COLORS.map((x) => x.value);
    const usedCardColors = new Set();
    const creditCards = pick("creditCards", "credit_cards").map((c, i) => {
      let chosen = distinctCardColors[i % distinctCardColors.length];
      if (usedCardColors.has(chosen)) {
        chosen = distinctCardColors.find((col) => !usedCardColors.has(col)) || chosen;
      }
      usedCardColors.add(chosen);
      return {
        id: Number(c.id ?? i + 1),
        name: String(c.name ?? "Tarjeta"),
        bank: String(c.bank ?? "Otro"),
        cutoffDay: Number(c.cutoffDay ?? c.cutoff_day ?? 15),
        paymentDay: Number(c.paymentDay ?? c.payment_day ?? 2),
        color: chosen
      };
    });

    const expenses = pick("expenses", "expenses").map((e, i) => ({
      id: Number(e.id ?? i + 1),
      amount: Number(e.amount ?? 0),
      personalAmount: e.personalAmount != null ? Number(e.personalAmount) : (e.personal_amount != null ? Number(e.personal_amount) : null),
      description: String(e.description ?? "Gasto"),
      categoryId: Number(e.categoryId ?? e.category_id ?? (categories[0]?.id || 1)),
      date: String(e.date ?? getTodayISO()).slice(0, 10),
      paymentMethod: String(e.paymentMethod ?? e.payment_method ?? "cash"),
      creditCardId: e.creditCardId ?? e.credit_card_id ?? null,
      bank: e.bank ?? null,
      sourceTag: e.sourceTag ?? e.source_tag ?? null
    }));

    const budgets = pick("budgets", "budgets").map((b, i) => ({
      id: Number(b.id ?? i + 1),
      month: String(b.month ?? getCurrentMonthISO()).slice(0, 7),
      categoryId: Number(b.categoryId ?? b.category_id ?? 1),
      amount: Number(b.amount ?? 0)
    }));

    const debts = pick("debts", "debts").map((d, i) => ({
      id: Number(d.id ?? i + 1),
      name: String(d.name ?? "Préstamo"),
      principal: Number(d.principal ?? 0),
      monthlyRate: Number(d.monthlyRate ?? d.monthly_rate ?? 0),
      termMonths: Number(d.termMonths ?? d.term_months ?? 12),
      startDate: String(d.startDate ?? d.start_date ?? getTodayISO()).slice(0, 10),
      description: String(d.description ?? "")
    }));

    const debtPayments = pick("debtPayments", "debt_payments").map((p, i) => ({
      id: Number(p.id ?? i + 1),
      debtId: Number(p.debtId ?? p.debt_id ?? 1),
      amount: Number(p.amount ?? 0),
      paymentDate: String(p.paymentDate ?? p.payment_date ?? getTodayISO()).slice(0, 10),
      notes: String(p.notes ?? "")
    }));

    const savingsAccounts = pick("savingsAccounts", "savings_accounts").map((a, i) => ({
      id: Number(a.id ?? i + 1),
      name: String(a.name ?? "Cuenta"),
      institution: String(a.institution ?? "Nu"),
      annualRate: Number(a.annualRate ?? a.annual_rate ?? 0),
      balance: Number(a.balance ?? a.initialBalance ?? 0),
      color: remapColorimetric(a.color, i),
      notes: String(a.notes ?? "")
    }));

    const savingsGoals = pick("savingsGoals", "savings_goals").map((g, i) => ({
      id: Number(g.id ?? i + 1),
      name: String(g.name ?? "Meta"),
      accountId: g.accountId ?? g.account_id ?? null,
      targetAmount: g.targetAmount ?? g.target_amount ?? null,
      currentAmount: Number(g.currentAmount ?? g.current_amount ?? 0),
      deadline: String(g.deadline ?? ""),
      color: remapColorimetric(g.color, i),
      notes: String(g.notes ?? "")
    }));

    const savingsTransactions = pick("savingsTransactions", "savings_transactions").map((t, i) => ({
      id: Number(t.id ?? i + 1),
      accountId: Number(t.accountId ?? t.account_id ?? 1),
      goalId: t.goalId ?? t.goal_id ?? null,
      type: String(t.type ?? "deposit"),
      amount: Number(t.amount ?? 0),
      date: String(t.date ?? getTodayISO()).slice(0, 10),
      notes: String(t.notes ?? "")
    }));

    const incomeSources = pick("incomeSources", "income_sources").map((s, i) => ({
      id: Number(s.id ?? i + 1),
      name: String(s.name ?? "Fuente"),
      category: String(s.category ?? "salary"),
      expectedAmount: s.expectedAmount ?? s.expected_amount ?? null,
      frequency: String(s.frequency ?? "monthly"),
      color: remapColorimetric(s.color, i),
      isActive: s.isActive ?? s.is_active ?? true,
      notes: String(s.notes ?? "")
    }));

    const incomeEntries = pick("incomeEntries", "income_entries").map((e, i) => ({
      id: Number(e.id ?? i + 1),
      sourceId: Number(e.sourceId ?? e.source_id ?? 1),
      amount: Number(e.amount ?? 0),
      date: String(e.date ?? getTodayISO()).slice(0, 10),
      notes: String(e.notes ?? "")
    }));

    return {
      settings: { ...defSettings, ...(raw.settings || {}), theme: "dark", paletteVersion: "mono_v8" },
      readNotificationIds: Array.isArray(raw.readNotificationIds) ? raw.readNotificationIds : [],
      categories: categories.length ? categories : defCats,
      creditCards,
      expenses,
      budgets,
      debts,
      debtPayments,
      savingsAccounts,
      savingsGoals,
      savingsTransactions,
      incomeSources,
      incomeEntries,
      nextId: Number(raw.nextId || 2000)
    };
  }

  function migrateToMonoTheme(parsed) {
    if (!parsed || typeof parsed !== "object") return parsed;
    if (!parsed.settings) parsed.settings = defaultSettings();
    if (parsed.settings.paletteVersion !== "mono_v8") {
      parsed.settings = { ...defaultSettings(), ...parsed.settings, theme: "dark", paletteVersion: "mono_v8" };
      if (Array.isArray(parsed.categories)) {
        parsed.categories = parsed.categories.map((c, i) => ({ ...c, color: remapColorimetric(c.color, i) }));
      }
      if (Array.isArray(parsed.savingsAccounts)) {
        parsed.savingsAccounts = parsed.savingsAccounts.map((a, i) => ({ ...a, color: remapColorimetric(a.color, i) }));
      }
      if (Array.isArray(parsed.savingsGoals)) {
        parsed.savingsGoals = parsed.savingsGoals.map((g, i) => ({ ...g, color: remapColorimetric(g.color, i) }));
      }
      if (Array.isArray(parsed.incomeSources)) {
        parsed.incomeSources = parsed.incomeSources.map((s, i) => ({ ...s, color: remapColorimetric(s.color, i) }));
      }
      saveDB(parsed);
    }
    return parsed;
  }

  function getActiveStorageKey() {
    try {
      if (typeof window !== "undefined" && window.NomadeCloud && typeof window.NomadeCloud.getActiveUserId === "function") {
        const uid = window.NomadeCloud.getActiveUserId();
        if (uid) return `nomade_u_${uid}_db_v2`;
      }
      const localUid = typeof sessionStorage !== "undefined" ? sessionStorage.getItem("nomade_local_uid") : null;
      if (localUid) return `nomade_u_${localUid}_db_v2`;
    } catch (_) {}
    return STORAGE_KEY;
  }

  function buildCleanEmptyDatabase() {
    return {
      settings: defaultSettings(),
      readNotificationIds: [],
      categories: buildDefaultCategories(),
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
      autoCaptureLog: [],
      nextId: 500
    };
  }

  function loadDB() {
    const activeKey = getActiveStorageKey();
    const isMultiUserScoped = activeKey !== STORAGE_KEY;

    try {
      const raw = localStorage.getItem(activeKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.settings && Array.isArray(parsed.expenses)) {
          return migrateToMonoTheme(parsed);
        }
      }
    } catch (_) {}

    if (!isMultiUserScoped) {
      try {
        if (typeof window.MisGastosNative !== "undefined" && window.MisGastosNative.loadSqliteGraph) {
          const sqlJson = window.MisGastosNative.loadSqliteGraph();
          if (sqlJson) {
            const parsedSql = JSON.parse(sqlJson);
            if (parsedSql && Array.isArray(parsedSql.categories)) {
              return migrateToMonoTheme(parsedSql);
            }
          }
        }
      } catch (_) {}
    }

    const fresh = isMultiUserScoped ? buildCleanEmptyDatabase() : buildSeedDatabase();
    saveDB(fresh, { skipCloud: true });
    return fresh;
  }

  function saveDB(db, opts) {
    const activeKey = getActiveStorageKey();
    const serialized = JSON.stringify(db);
    try {
      if (typeof window.MisGastosNative !== "undefined" && window.MisGastosNative.saveSqliteGraph) {
        window.MisGastosNative.saveSqliteGraph(serialized);
      }
    } catch (_) {}
    try {
      localStorage.setItem(activeKey, serialized);
    } catch (_) {}
    if ((!opts || !opts.skipCloud) && typeof window !== "undefined" && window.NomadeCloud && typeof window.NomadeCloud.schedulePush === "function") {
      window.NomadeCloud.schedulePush(db);
    }
  }

  function allocId(db) {
    db.nextId = (db.nextId || 500) + 1;
    return db.nextId;
  }

  function formatMoney(amount, currencyCode) {
    const cfg = CURRENCIES[currencyCode] || CURRENCIES.COP;
    const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
    return new Intl.NumberFormat(cfg.locale, {
      style: "currency",
      currency: cfg.code,
      minimumFractionDigits: cfg.decimals,
      maximumFractionDigits: cfg.decimals
    }).format(safe);
  }

  // Sistema de Amortización Francés (idéntico a G_e y W_e de MisGastos)
  function calcAmortization(principal, monthlyRatePct, termMonths, startDateISO) {
    const P = Number(principal) || 0;
    const r = (Number(monthlyRatePct) || 0) / 100;
    const n = Math.max(1, parseInt(termMonths, 10) || 1);
    const cuota = r === 0 ? P / n : (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    const schedule = [];
    let balance = P;
    const baseDate = startDateISO ? new Date(startDateISO + "T00:00:00") : new Date();

    for (let i = 1; i <= n; i++) {
      const d = new Date(baseDate.getFullYear(), baseDate.getMonth() + (i - 1), baseDate.getDate());
      const dateStr = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
      const beginBalance = balance;
      const interest = r === 0 ? 0 : beginBalance * r;
      const capital = cuota - interest;
      balance = Math.max(0, beginBalance - capital);
      schedule.push({
        period: i,
        date: dateStr,
        beginBalance,
        payment: cuota,
        principal: capital,
        interest,
        endBalance: balance
      });
    }

    const totalPayable = cuota * n;
    const totalInterest = Math.max(0, totalPayable - P);
    return { cuota, totalPayable, totalInterest, schedule };
  }

  function calcDebtProgress(debt, payments) {
    const { cuota, totalPayable, totalInterest, schedule } = calcAmortization(
      debt.principal,
      debt.monthlyRate,
      debt.termMonths,
      debt.startDate
    );
    const paidTotal = payments.reduce((acc, p) => acc + Number(p.amount || 0), 0);
    let coveredPeriods = schedule.length;
    let cum = 0;
    for (let i = 0; i < schedule.length; i++) {
      cum += schedule[i].payment;
      if (paidTotal < cum - 0.01) {
        coveredPeriods = i;
        break;
      }
    }
    const remainingBalance =
      coveredPeriods >= schedule.length
        ? 0
        : schedule[coveredPeriods]?.beginBalance ?? debt.principal;
    const pct = totalPayable > 0 ? Math.min(100, (paidTotal / totalPayable) * 100) : 100;
    return {
      cuota,
      totalPayable,
      totalInterest,
      schedule,
      paidTotal,
      coveredPeriods,
      remainingBalance,
      pct,
      isPaidOff: coveredPeriods >= schedule.length
    };
  }

  // Estrategia de 45 Días en Tarjetas de Crédito (idéntica a ff / W9 de MisGastos)
  function calcCardCycle(card, refDate = new Date()) {
    const y = refDate.getFullYear();
    const m = refDate.getMonth();
    const todayDay = refDate.getDate();

    // Determinar el último corte ocurrido o próximo corte relevante
    const cutoffDayClamped = Math.min(card.cutoffDay, daysInMonth(y, m));
    const cutoffDate = new Date(y, m, cutoffDayClamped);

    const nextMonthOffset = card.paymentDay <= card.cutoffDay ? 1 : 0;
    const payYear = m + nextMonthOffset > 11 ? y + 1 : y;
    const payMonth = (m + nextMonthOffset) % 12;
    const payDayClamped = Math.min(card.paymentDay, daysInMonth(payYear, payMonth));
    const paymentDate = new Date(payYear, payMonth, payDayClamped);

    const reminderDate = new Date(paymentDate);
    reminderDate.setDate(reminderDate.getDate() - 5);

    const windowStart = new Date(cutoffDate);
    windowStart.setDate(windowStart.getDate() + 1);
    const windowEnd = new Date(cutoffDate);
    windowEnd.setDate(windowEnd.getDate() + 10);

    // Si compras después del corte, el pago salta un ciclo completo
    const nextCyclePayMonth = (payMonth + 1) % 12;
    const nextCyclePayYear = payMonth + 1 > 11 ? payYear + 1 : payYear;
    const nextCyclePayDate = new Date(
      nextCyclePayYear,
      nextCyclePayMonth,
      Math.min(card.paymentDay, daysInMonth(nextCyclePayYear, nextCyclePayMonth))
    );

    const maxFreeDays = Math.round((nextCyclePayDate.getTime() - windowStart.getTime()) / 86400000);

    // Días gratis si compras HOY
    const targetPayForToday = todayDay > card.cutoffDay ? nextCyclePayDate : paymentDate;
    const freeDaysToday = Math.max(1, Math.round((targetPayForToday.getTime() - refDate.getTime()) / 86400000));
    const daysUntilPayment = Math.ceil((paymentDate.getTime() - refDate.getTime()) / 86400000);

    return {
      cutoffDate,
      paymentDate,
      reminderDate,
      windowStart,
      windowEnd,
      maxFreeDays,
      freeDaysToday,
      daysUntilPayment,
      isOptimalToday: todayDay > card.cutoffDay && todayDay <= card.cutoffDay + 10,
      cycleLabel: nextMonthOffset === 1 ? "mes siguiente" : "mismo mes"
    };
  }

  // Jerarquía de categorías: incluye subcategorías al sumar presupuesto de una categoría padre
  function getCategoryTreeIds(categories, rootCategoryId) {
    const ids = new Set([Number(rootCategoryId)]);
    categories.forEach((c) => {
      if (Number(c.parentId) === Number(rootCategoryId)) ids.add(Number(c.id));
    });
    return ids;
  }

  // Fuentes compatibles con captura inteligente (Google Wallet + Bancos)
  const AUTO_CAPTURE_SOURCES = [
    { pkg: "auto", label: "Detectar automáticamente", kind: "auto", bank: "Banco" },
    { pkg: "Google Wallet", label: "Google Wallet", kind: "wallet", bank: "Google Wallet" },
    { pkg: "Davivienda", label: "Davivienda", kind: "bank", bank: "Davivienda" },
    { pkg: "Nu", label: "Nu", kind: "bank", bank: "Nu" },
    { pkg: "Bancolombia", label: "Bancolombia", kind: "bank", bank: "Bancolombia" },
    { pkg: "Nequi", label: "Nequi", kind: "bank", bank: "Nequi" },
    { pkg: "Daviplata", label: "Daviplata", kind: "bank", bank: "Daviplata" },
    { pkg: "Lulo Bank", label: "Lulo Bank", kind: "bank", bank: "Lulo Bank" },
    { pkg: "Banco de Bogotá", label: "Banco de Bogotá", kind: "bank", bank: "Banco de Bogotá" },
    { pkg: "BBVA", label: "BBVA", kind: "bank", bank: "BBVA" },
    { pkg: "RappiPay", label: "RappiPay", kind: "bank", bank: "RappiPay" }
  ];

  const AUTO_CAPTURE_SAMPLES = [
    {
      id: "wallet-juanvaldez",
      label: "Google Wallet · Café",
      pkg: "Google Wallet",
      title: "Juan Valdez Café",
      body: "$ 24.500 · Mastercard •••• 1234 · Pago sin contacto"
    },
    {
      id: "davivienda-dup",
      label: "Davivienda · Mismo pago (antiduplicado)",
      pkg: "Davivienda",
      title: "Compra aprobada Davivienda",
      body: "Compra aprobada por $24.500 en JUAN VALDEZ CAFE con tu tarjeta terminada en 1234"
    },
    {
      id: "nu-exito",
      label: "Nu · Supermercado *9012",
      pkg: "Nu",
      title: "Compra aprobada Nu",
      body: "Compraste $118.400 en EXITO COLOMBIA con tu tarjeta *9012"
    },
    {
      id: "wallet-uber",
      label: "Google Wallet · Uber *5678",
      pkg: "Google Wallet",
      title: "Uber Trip",
      body: "Pagaste $19.800 con Visa •••• 5678"
    },
    {
      id: "nequi-d1",
      label: "Nequi · Tiendas D1",
      pkg: "Nequi",
      title: "Pago exitoso Nequi",
      body: "Pagaste $46.200 a TIENDAS D1 desde tu disponible"
    }
  ];

  function normText(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }

  function parseLocalizedNumberJS(raw) {
    const cleaned = String(raw || "").replace(/\s+/g, "");
    const hasDot = cleaned.includes(".");
    const hasComma = cleaned.includes(",");
    let norm = cleaned;
    if (hasDot && hasComma) {
      norm = cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
    } else if (hasDot) {
      const parts = cleaned.split(".");
      norm = (parts.length > 2 || (parts.length === 2 && parts[1].length === 3))
        ? cleaned.replace(/\./g, "")
        : cleaned;
    } else if (hasComma) {
      const parts = cleaned.split(",");
      norm = (parts.length > 2 || (parts.length === 2 && parts[1].length === 3))
        ? cleaned.replace(/,/g, "")
        : cleaned.replace(",", ".");
    }
    const v = Number(norm);
    return Number.isFinite(v) && v > 0 ? v : null;
  }

  function parseTransactionNotification(sourceHint, rawTitle, rawBody) {
    const title = String(rawTitle || "").trim();
    const body = String(rawBody || "").trim();
    const combined = [title, body].filter(Boolean).join(" — ");
    const norm = normText(combined);
    const hintNorm = normText(sourceHint);

    const ignoreList = [
      "codigo de verificacion", "codigo de seguridad", "clave dinamica", "otp",
      "tu codigo es", "rechazad", "declinad", "fallid", "fondos insuficientes",
      "cupo insuficiente", "promocion", "descuento de hasta", "aprovecha"
    ];
    if (ignoreList.some((w) => norm.includes(w))) return null;

    const amtMatch = combined.match(/(?:COP\s*\$?|USD\s*\$?|US\$|\$)\s*([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,][0-9]{1,2})?|[0-9]+(?:[.,][0-9]{1,2})?)|([0-9]{1,3}(?:[.,][0-9]{3})+)\s*(?:COP|pesos)/i);
    if (!amtMatch) return null;
    const amount = parseLocalizedNumberJS(amtMatch[1] || amtMatch[2]);
    if (!amount) return null;

    const isWallet = hintNorm.includes("wallet") || norm.includes("google wallet") || norm.includes("billetera de google") || norm.includes("sin contacto");
    const incomeWords = ["recibiste", "te transfirieron", "te envio", "abono recibido", "consignacion recibida", "reembolso", "devolucion"];
    const expenseWords = ["compra", "compraste", "pago", "pagaste", "pagado", "consumo", "cargo", "debito", "retiro", "transferiste", "enviaste", "aprobada", "aprobado", "sin contacto", "wallet", "billetera", "spent", "paid", "purchase", "comprobante", "factura", "valor"];
    const isIncome = incomeWords.some((w) => norm.includes(w));
    const isExpense = expenseWords.some((w) => norm.includes(w)) || isWallet || combined.includes("$");
    if (!isIncome && !isExpense) return null;

    const kind = (isIncome && !norm.includes("pagaste") && !norm.includes("compraste")) ? "income" : "expense";
    const cardMatch = combined.match(/(?:terminad[ao]\s+en|finalizad[ao]\s+en|tarjeta(?:\s+de\s+cr[eé]dito)?|mastercard|visa|amex|t\.?\s*cred\.?|\*{1,4}|•{2,4}|x{2,4}|#)\s*[*•xX\-]*\s*(\d{4})\b/i);
    const cardLast4 = cardMatch ? cardMatch[1] : null;
    const hintsCreditCard = Boolean(cardLast4) || /(tarjeta|mastercard|visa|amex|credito|wallet|billetera|sin contacto)/.test(norm);

    let detectedBank = (sourceHint && hintNorm !== "auto") ? sourceHint : (isWallet ? "Google Wallet" : "Banco");
    if (norm.includes("davivienda")) detectedBank = "Davivienda";
    else if (norm.includes("daviplata")) detectedBank = "Daviplata";
    else if (norm.includes("bancolombia")) detectedBank = "Bancolombia";
    else if (norm.includes("nequi")) detectedBank = "Nequi";
    else if (norm.includes("lulo")) detectedBank = "Lulo Bank";
    else if (norm.includes("banco de bogota")) detectedBank = "Banco de Bogotá";
    else if (norm.includes("rappipay") || norm.includes("rappicard")) detectedBank = "RappiPay";
    else if (norm.includes("bbva")) detectedBank = "BBVA";
    else if (/\bnu\b|nubank/.test(norm)) detectedBank = "Nu";

    const sourceLabel = (isWallet && (!sourceHint || hintNorm === "auto" || hintNorm.includes("wallet")))
      ? "Google Wallet"
      : (sourceHint && hintNorm !== "auto") ? sourceHint : detectedBank;

    let merchant = "";
    const mPatterns = [
      /\b(?:en|at)\s+([A-Za-z0-9ÁÉÍÓÚÑáéíóúñ&.\-'/ ]{2,46}?)(?=\s+(?:con|por|el\s+\d|tarjeta|desde|usando|aprob|saldo|valor|\$|cop\b|•|\*)|[.,;\n]|$)/i,
      /\b(?:pagaste|enviaste|transferiste)\s+(?:COP\s*)?\$?\s*[0-9.,]+\s+a\s+([A-Za-z0-9ÁÉÍÓÚÑáéíóúñ&.\-'/ ]{2,46}?)(?=\s+(?:con|por|el\s+\d|desde|saldo|aprob)|[.,;\n]|$)/i,
      /\b(?:comercio|establecimiento|destino)\s*[:\-]\s*([A-Za-z0-9ÁÉÍÓÚÑáéíóúñ&.\-'/ ]{2,46}?)(?=[.,;\n]|$)/i
    ];
    for (const target of [body, title]) {
      if (merchant) break;
      for (const rx of mPatterns) {
        const m = target.match(rx);
        if (m && m[1] && m[1].trim().length >= 2) {
          merchant = m[1].trim();
          break;
        }
      }
    }
    if (!merchant && title && !title.includes("$") && !/^(google wallet|compra aprobada|pago exitoso|davivienda|bancolombia|nu\b|nequi|comprobante)/i.test(normText(title))) {
      merchant = title;
    }
    if (!merchant) merchant = `Compra (${sourceLabel})`;
    if (merchant === merchant.toUpperCase() && merchant.length >= 3) {
      merchant = merchant.toLowerCase().split(/\s+/).map((w) => (w.length <= 2 && ["de", "la", "el", "y", "en"].includes(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
    }

    return {
      kind,
      amount,
      merchant,
      sourcePackage: normText(sourceLabel).replace(/[^a-z0-9]+/g, "_"),
      sourceLabel,
      detectedBank,
      cardLast4,
      hintsCreditCard,
      isWallet
    };
  }

  function matchCategoryForMerchant(merchant, categories) {
    const norm = normText(merchant);
    const rules = [
      [["juan valdez", "starbucks", "crepes", "wok", "mcdonald", "burger", "kfc", "domino", "frisby", "corral", "rappi", "restaurante", "cafe", "pizza", "sushi", "tostao", "oma"], ["restaurante", "alimentacion", "estilos de vida"]],
      [["exito", "carulla", "d1", "tiendas d1", "ara ", "jumbo", "olimpica", "pricesmart", "makro", "supermercado", "mercado", "fruver"], ["alimentacion", "mercado", "hogar"]],
      [["netflix", "spotify", "disney", "hbo", "amazon prime", "apple.com", "google one", "youtube", "chatgpt", "openai", "icloud"], ["suscripciones", "ocio", "estilos de vida"]],
      [["smart fit", "bodytech", "gym", "gimnasio"], ["gym", "cuidado personal", "estilos de vida"]],
      [["barber", "peluquer", "salon"], ["barberia", "cuidado personal"]],
      [["parking", "parqueadero", "estacionamiento"], ["parqueaderos", "transporte"]],
      [["uber", "didi", "cabify", "indrive", "terpel", "primax", "gasolina", "peaje", "avianca", "latam"], ["transporte"]],
      [["farmatodo", "cruz verde", "drogueria", "la rebaja", "locatel"], ["medicamentos", "salud"]],
      [["claro", "movistar", "tigo", "wom"], ["telefono", "servicios", "hogar"]],
      [["epm", "enel", "codensa", "vanti", "acueducto", "etb", "homecenter"], ["servicios", "hogar"]],
      [["cine colombia", "cinemark", "steam", "playstation", "xbox"], ["ocio", "entretenimiento", "estilos de vida"]]
    ];
    for (const [kws, targets] of rules) {
      if (kws.some((k) => norm.includes(k))) {
        for (const t of targets) {
          const hit = categories.find((c) => normText(c.name).includes(t));
          if (hit) return hit;
        }
      }
    }
    return categories.find((c) => normText(c.name).includes("varios"))
      || categories.find((c) => normText(c.name).includes("otros"))
      || categories[0]
      || { id: 1, name: "Varios" };
  }

  function applySingleWebAutoCapture(db, parsed, prefs, nowMs) {
    if (!Array.isArray(db.autoCaptureLog)) db.autoCaptureLog = [];
    const tsIso = new Date(nowMs).toISOString().slice(0, 19);
    const dateIso = getTodayISO();
    const dedupEnabled = prefs?.dedup120s !== false;

    const matchedCat = matchCategoryForMerchant(parsed.merchant, db.categories || []);
    let matchedCard = null;
    if (parsed.cardLast4) {
      matchedCard = (db.creditCards || []).find((c) => String(c.name).includes(parsed.cardLast4)) || null;
    }
    if (!matchedCard && parsed.hintsCreditCard) {
      matchedCard = (db.creditCards || []).find((c) => normText(c.bank) === normText(parsed.detectedBank)) || null;
    }
    const paymentMethod = (matchedCard || parsed.hintsCreditCard) ? "card" : "cash";
    const finalBank = matchedCard ? matchedCard.bank : parsed.detectedBank;

    if (parsed.kind === "income") {
      const logEntry = {
        id: allocId(db), timestampMs: nowMs, timestamp: tsIso, sourcePackage: parsed.sourcePackage,
        sourceLabel: parsed.sourceLabel, amount: parsed.amount, merchant: parsed.merchant,
        cardLast4: parsed.cardLast4, matchedCardName: null, categoryName: "Ingreso detectado",
        paymentMethod, status: "ignored_income", expenseId: null
      };
      db.autoCaptureLog.unshift(logEntry);
      return { ok: true, status: "ignored_income", ...logEntry };
    }

    if (dedupEnabled) {
      const dup = db.autoCaptureLog.find(
        (l) => l.status === "recorded" && Math.abs(nowMs - (l.timestampMs || 0)) <= 120000 && Math.abs(Number(l.amount) - parsed.amount) <= 1
      );
      if (dup) {
        if (dup.expenseId && matchedCard) {
          const ex = (db.expenses || []).find((e) => Number(e.id) === Number(dup.expenseId));
          if (ex && !ex.creditCardId) {
            ex.paymentMethod = "card";
            ex.creditCardId = matchedCard.id;
            ex.bank = finalBank;
            ex.sourceTag = `${dup.sourceLabel} + ${parsed.sourceLabel}`;
          }
        }
        const mergedLog = {
          id: allocId(db), timestampMs: nowMs, timestamp: tsIso, sourcePackage: parsed.sourcePackage,
          sourceLabel: parsed.sourceLabel, amount: parsed.amount, merchant: parsed.merchant,
          cardLast4: parsed.cardLast4, matchedCardName: matchedCard ? matchedCard.name : null,
          categoryName: matchedCat.name, paymentMethod, status: "merged", expenseId: dup.expenseId,
          mergedWith: dup.sourceLabel
        };
        db.autoCaptureLog.unshift(mergedLog);
        return { ok: true, status: "merged", ...mergedLog };
      }
    }

    const expId = allocId(db);
    db.expenses.unshift({
      id: expId,
      amount: parsed.amount,
      personalAmount: parsed.amount,
      description: parsed.merchant,
      categoryId: matchedCat.id,
      date: dateIso,
      paymentMethod,
      creditCardId: matchedCard ? matchedCard.id : null,
      bank: finalBank,
      sourceTag: parsed.sourceLabel
    });

    const logEntry = {
      id: allocId(db), timestampMs: nowMs, timestamp: tsIso, sourcePackage: parsed.sourcePackage,
      sourceLabel: parsed.sourceLabel, amount: parsed.amount, merchant: parsed.merchant,
      cardLast4: parsed.cardLast4, matchedCardName: matchedCard ? matchedCard.name : null,
      categoryName: matchedCat.name, paymentMethod, status: "recorded", expenseId: expId
    };
    db.autoCaptureLog.unshift(logEntry);
    return {
      ok: true,
      status: "recorded",
      expenseId: expId,
      date: dateIso,
      categoryId: matchedCat.id,
      categoryName: matchedCat.name,
      matchedCardName: matchedCard ? matchedCard.name : null,
      bank: finalBank,
      ...logEntry
    };
  }

  function applyWebAutoCapture(db, sourceHint, title, body, prefs) {
    const lines = String(body || "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length >= 6);
    if (lines.length > 1) {
      const parsedList = lines.map((l) => parseTransactionNotification(sourceHint, "", l)).filter(Boolean);
      if (parsedList.length > 1) {
        const baseMs = Date.now();
        let recorded = 0;
        let merged = 0;
        let amount = 0;
        parsedList.forEach((p, idx) => {
          const r = applySingleWebAutoCapture(db, p, prefs, baseMs + idx * 50);
          if (r.status === "recorded") { recorded++; amount += r.amount; }
          else if (r.status === "merged") merged++;
        });
        return { ok: true, status: "batch", recorded, merged, amount };
      }
    }
    const parsed = parseTransactionNotification(sourceHint, title, body);
    if (!parsed) {
      return { ok: false, reason: "No se detectó un gasto válido (o fue filtrado por seguridad anti-OTP/promoción)." };
    }
    return applySingleWebAutoCapture(db, parsed, prefs, Date.now());
  }

  // Puente Nativo Android + Fallback Web
  const NativeBridge = {
    isAndroid() {
      return typeof window.MisGastosNative !== "undefined";
    },
    haptic(kind = "light") {
      try {
        if (this.isAndroid() && window.MisGastosNative.haptic) {
          window.MisGastosNative.haptic(kind);
        }
      } catch (_) {}
    },
    syncTheme(isDark) {
      try {
        if (this.isAndroid() && window.MisGastosNative.setSystemTheme) {
          window.MisGastosNative.setSystemTheme(Boolean(isDark));
        }
      } catch (_) {}
    },
    getAutoCaptureStatus(db) {
      try {
        if (this.isAndroid() && window.MisGastosNative.getAutoCaptureStatus) {
          return JSON.parse(window.MisGastosNative.getAutoCaptureStatus());
        }
      } catch (_) {}
      const prefs = (db && db.settings && db.settings.autoCapturePrefs) || {
        enabled: true, googleWallet: true, banks: true, dedup120s: true, detectOtherBanks: false
      };
      return {
        supported: false,
        shareTargetReady: false,
        androidApi: 0,
        prefs,
        logs: (db && Array.isArray(db.autoCaptureLog)) ? db.autoCaptureLog : []
      };
    },
    setAutoCapturePrefs(prefs) {
      try {
        if (this.isAndroid() && window.MisGastosNative.setAutoCapturePrefs) {
          return window.MisGastosNative.setAutoCapturePrefs(JSON.stringify(prefs));
        }
      } catch (_) {}
      return true;
    },
    async readClipboardText() {
      try {
        if (this.isAndroid() && window.MisGastosNative.readClipboardText) {
          return String(window.MisGastosNative.readClipboardText() || "");
        }
      } catch (_) {}
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          return String(await navigator.clipboard.readText() || "");
        }
      } catch (_) {}
      return "";
    },
    consumePendingIntentPayload() {
      try {
        if (this.isAndroid() && window.MisGastosNative.consumePendingIntentPayload) {
          const raw = window.MisGastosNative.consumePendingIntentPayload();
          return raw ? JSON.parse(raw) : null;
        }
      } catch (_) {}
      return null;
    },
    testAutoCaptureNotification(sourceHint, title, body) {
      try {
        if (this.isAndroid() && window.MisGastosNative.testAutoCaptureNotification) {
          return JSON.parse(window.MisGastosNative.testAutoCaptureNotification(sourceHint, title, body));
        }
      } catch (_) {}
      return null;
    },
    undoAutoCapturedExpense(logId, expenseId) {
      try {
        if (this.isAndroid() && window.MisGastosNative.undoAutoCapturedExpense) {
          return window.MisGastosNative.undoAutoCapturedExpense(Number(logId || 0), Number(expenseId || 0));
        }
      } catch (_) {}
      return false;
    },
    exportFile(filename, content, mimeType = "text/csv;charset=utf-8") {
      if (this.isAndroid() && window.MisGastosNative.exportFile) {
        const ok = window.MisGastosNative.exportFile(filename, content, mimeType);
        if (ok) return true;
      }
      // Fallback descarga en navegador
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 250);
      return true;
    },
    notify(title, body) {
      if (this.isAndroid() && window.MisGastosNative.showNotification) {
        return window.MisGastosNative.showNotification(title, body);
      }
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification(title, { body });
        return true;
      }
      return false;
    }
  };

  window.MisGastosData = {
    CURRENCIES,
    COLOMBIAN_BANKS,
    SUGGESTED_EA_RATES,
    CARD_COLORS,
    INCOME_CATEGORIES,
    INCOME_FREQUENCIES,
    FINANCIAL_TIPS,
    AUTO_CAPTURE_SOURCES,
    AUTO_CAPTURE_SAMPLES,
    getTodayISO,
    getCurrentMonthISO,
    shiftMonthISO,
    daysInMonth,
    buildDefaultCategories,
    buildSeedDatabase,
    normalizeReplitDump,
    loadDB,
    saveDB,
    allocId,
    formatMoney,
    calcAmortization,
    calcDebtProgress,
    calcCardCycle,
    getCategoryTreeIds,
    parseTransactionNotification,
    applyWebAutoCapture,
    NativeBridge
  };
})();
