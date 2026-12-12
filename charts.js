/* NÓMADE v2.2.0 — Gráficos Dinámicos Interactivos (Monocromo Arquitectónico + CSP-Safe) */
(function () {
  const ICONS = {
    dashboard: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>`,
    expenses: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M14 8H8"/><path d="M16 12H8"/><path d="M13 16H8"/></svg>`,
    budgets: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>`,
    annual: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    debts: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/></svg>`,
    cards: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>`,
    categories: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2H2v10l9.29 9.29a1 1 0 0 0 1.42 0l8.58-8.58a1 1 0 0 0 0-1.42L12 2Z"/><path d="M7 7h.01"/></svg>`,
    savings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2Z"/><path d="M2 9v1c0 1.1.9 2 2 2h1"/></svg>`,
    income: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>`,
    bell: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
    menu: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>`,
    plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`,
    download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    chevLeft: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`,
    chevRight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`,
    close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    radar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/></svg>`,
    zap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`
  };

  // Paleta Monocroma Arquitectónica (Negro, Grafito y Escala de Grises)
  const SOBER_PALETTE = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"];
  const SHORT_MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

  function escHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function compactAxisValue(v) {
    const abs = Math.abs(v);
    const sign = v < 0 ? "−" : "";
    if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
    if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(0)}k`;
    return `${sign}$${Math.round(abs)}`;
  }

  function formatShortMonth(ym) {
    const m = Number(String(ym || "").slice(5, 7)) - 1;
    return SHORT_MONTHS[m] || ym;
  }

  function formatMonthYear(ym) {
    const parts = String(ym || "").split("-");
    if (parts.length < 2) return String(ym || "");
    const m = Number(parts[1]) - 1;
    return `${SHORT_MONTHS[m] || parts[1]} ${parts[0]}`;
  }

  // ===== 1. TENDENCIA DINÁMICA SUAVE (3M / 6M / 12M + GASTOS / INGRESOS / BALANCE) =====
  function renderDynamicTrendChart(series, opts) {
    const cfg = opts || {};
    const metric = cfg.metric || "gastos";
    const activeMonth = cfg.activeMonth || "";
    const fmt = cfg.fmt || ((n) => compactAxisValue(n));
    const metricLabel = metric === "ingresos" ? "Ingresos" : (metric === "balance" ? "Balance Neto" : "Gastos");

    if (!series || series.length === 0 || series.every((d) => Number(d[metric] ?? d.total ?? 0) === 0)) {
      return `<div class="empty-state"><p>No hay movimientos suficientes en este rango.</p></div>`;
    }

    const W = 520;
    const H = 220;
    const padL = 52;
    const padR = 16;
    const padT = 18;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const vals = series.map((s) => Number(s[metric] ?? s.total ?? 0));
    const minVal = Math.min(0, ...vals);
    const maxVal = Math.max(1, ...vals) * 1.15;
    const span = Math.max(1, maxVal - minVal);
    const baseY = padT + plotH;

    const pts = series.map((s, idx) => {
      const val = Number(s[metric] ?? s.total ?? 0);
      const prevVal = idx > 0 ? Number(series[idx - 1][metric] ?? series[idx - 1].total ?? 0) : null;
      return {
        x: padL + (series.length === 1 ? plotW / 2 : (idx / (series.length - 1)) * plotW),
        y: padT + plotH - ((val - minVal) / span) * plotH,
        val,
        prevVal,
        month: s.month
      };
    });

    // Curva Bezier suave
    let linePath = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      linePath += ` C${cx},${p0.y.toFixed(1)} ${cx},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
    }
    const zeroY = padT + plotH - ((0 - minVal) / span) * plotH;
    const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${zeroY.toFixed(1)} L${pts[0].x.toFixed(1)},${zeroY.toFixed(1)} Z`;

    const ticks = [0, 0.5, 1].map((t) => {
      const val = minVal + span * t;
      const y = padT + plotH - t * plotH;
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3"/>
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="var(--text-muted)">${compactAxisValue(val)}</text>
      `;
    }).join("");

    const hitW = Math.max(22, plotW / Math.max(1, pts.length));
    const pointsHtml = pts.map((p, idx) => {
      const isCur = p.month === activeMonth || (idx === pts.length - 1 && !activeMonth);
      const deltaPct = p.prevVal !== null && p.prevVal !== 0
        ? (((p.val - p.prevVal) / Math.abs(p.prevVal)) * 100).toFixed(1)
        : "";
      const xPct = ((p.x / W) * 100).toFixed(2);
      const yPct = ((p.y / H) * 100).toFixed(2);
      return `
        <g class="dyn-trend-pt"
           data-month="${escHtml(p.month)}"
           data-title="${escHtml(formatMonthYear(p.month))} · ${escHtml(metricLabel)}"
           data-value="${escHtml(fmt(p.val))}"
           data-delta="${escHtml(deltaPct)}"
           data-x="${p.x.toFixed(1)}"
           data-xpct="${xPct}"
           data-ypct="${yPct}"
           style="cursor:pointer;">
          <rect x="${(p.x - hitW / 2).toFixed(1)}" y="${padT}" width="${hitW.toFixed(1)}" height="${plotH + 22}" fill="transparent"/>
          <circle class="dyn-pt-ring" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="10" fill="var(--chart-1)" opacity="0"/>
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isCur ? "4.9" : "3.3"}" fill="var(--surface)" stroke="${isCur ? "var(--chart-1)" : "var(--chart-2)"}" stroke-width="2.2"/>
          <text x="${p.x.toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="${pts.length > 8 ? "9.5" : "10.5"}" font-weight="${isCur ? "700" : "500"}" fill="${isCur ? "var(--text)" : "var(--text-muted)"}">${formatShortMonth(p.month)}</text>
        </g>
      `;
    }).join("");

    return `
      <div class="chart-box" data-chart-kind="trend">
        <div class="chart-tooltip"></div>
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;overflow:visible;">
          <defs>
            <linearGradient id="monoTrendGradDyn" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--chart-1)" stop-opacity="0.22"/>
              <stop offset="100%" stop-color="var(--chart-1)" stop-opacity="0.0"/>
            </linearGradient>
          </defs>
          ${ticks}
          ${minVal < 0 ? `<line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${W - padR}" y2="${zeroY.toFixed(1)}" stroke="var(--border-strong)" stroke-width="1"/>` : ""}
          <line class="dyn-crosshair" x1="0" y1="${padT}" x2="0" y2="${baseY}" stroke="var(--border-strong)" stroke-dasharray="3 3" opacity="0"/>
          <path d="${areaPath}" fill="url(#monoTrendGradDyn)"/>
          <path d="${linePath}" fill="none" stroke="var(--chart-1)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="svg-draw-line"/>
          ${pointsHtml}
        </svg>
      </div>
    `;
  }

  function renderTrendAreaChart(series, opts) {
    return renderDynamicTrendChart(series, opts);
  }

  // ===== 2. DONUT INTERACTIVO POR CATEGORÍA CON FOCO EN VIVO =====
  function renderInteractiveCategoryDonut(items, fmt) {
    const total = (items || []).reduce((acc, i) => acc + Number(i.total || 0), 0);
    if (!items || !items.length || total <= 0) {
      return `<div class="empty-state"><p>No hay gastos registrados este mes.</p></div>`;
    }
    const R = 56;
    const C = 2 * Math.PI * R;
    let offset = 0;

    const topItems = items.slice(0, 6).map((it, idx) => ({
      ...it,
      tone: SOBER_PALETTE[idx % SOBER_PALETTE.length],
      pct: Math.round((Number(it.total) / total) * 100)
    }));

    const slices = topItems.map((item, idx) => {
      const frac = Number(item.total) / total;
      const len = Math.max(0, frac * C - 2.6);
      const dash = `${len.toFixed(2)} ${(C - len).toFixed(2)}`;
      const rot = (offset / C) * 360 - 90;
      offset += frac * C;
      return `
        <circle class="donut-slice"
                pointer-events="stroke"
                data-donut-idx="${idx}"
                data-name="${escHtml(item.name)}"
                data-pct="${item.pct}%"
                data-val="${escHtml(compactAxisValue(item.total))}"
                data-full="${escHtml(fmt(item.total))}"
                cx="78" cy="78" r="${R}"
                fill="none"
                stroke="${item.tone}"
                stroke-width="15"
                stroke-dasharray="${dash}"
                transform="rotate(${rot.toFixed(2)} 78 78)"/>
      `;
    }).join("");

    const legend = topItems.map((item, idx) => `
      <div class="legend-row"
           data-donut-idx="${idx}"
           data-name="${escHtml(item.name)}"
           data-pct="${item.pct}%"
           data-val="${escHtml(compactAxisValue(item.total))}"
           data-full="${escHtml(fmt(item.total))}">
        <span style="display:flex;align-items:center;gap:8px;min-width:0;">
          <span style="width:8px;height:8px;border-radius:2px;background:${item.tone};flex-shrink:0;"></span>
          <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:${idx === 0 ? "700" : "500"};color:${idx === 0 ? "var(--text)" : "var(--text-secondary)"};">${escHtml(item.name)}</span>
        </span>
        <span class="tabular" style="font-weight:700;color:${idx === 0 ? "var(--text)" : "var(--text-secondary)"};flex-shrink:0;">${item.pct}% · ${escHtml(fmt(item.total))}</span>
      </div>
    `).join("");

    return `
      <div class="donut-interactive" data-chart-kind="donut" data-default-pct="100%" data-default-val="${escHtml(compactAxisValue(total))}">
        <div class="donut-flex">
          <svg viewBox="0 0 156 156" style="width:148px;height:148px;flex-shrink:0;">
            <circle cx="78" cy="78" r="${R}" fill="none" stroke="var(--bg-subtle)" stroke-width="15"/>
            ${slices}
            <text class="donut-center-top" pointer-events="none" x="78" y="75" text-anchor="middle" font-size="18" font-weight="800" fill="var(--text)">100%</text>
            <text class="donut-center-sub" pointer-events="none" x="78" y="93" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--text-muted)">${escHtml(compactAxisValue(total))}</text>
          </svg>
          <div class="donut-legend">${legend}</div>
        </div>
      </div>
    `;
  }

  function renderCategoryDonut(items, fmt) {
    return renderInteractiveCategoryDonut(items, fmt);
  }

  // ===== 3. RITMO DIARIO ACUMULADO VS PRESUPUESTO (BURN-RATE PACING) =====
  function renderDailyBurnRateChart(dailyPts, budgetTarget, totalDays, fmt) {
    if (!dailyPts || !dailyPts.length || dailyPts.every((p) => p.cum === 0)) {
      return `<div class="empty-state"><p>Registra gastos este mes para ver tu curva diaria acumulada.</p></div>`;
    }

    const W = 500;
    const H = 205;
    const padL = 50;
    const padR = 14;
    const padT = 16;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxCum = dailyPts[dailyPts.length - 1].cum;
    const target = Number(budgetTarget) > 0 ? Number(budgetTarget) : Math.max(maxCum * 1.15, 1);
    const maxV = Math.max(target, maxCum, 1) * 1.12;

    const xOf = (d) => padL + ((d - 1) / Math.max(1, totalDays - 1)) * plotW;
    const yOf = (v) => padT + plotH - (v / maxV) * plotH;

    const realPath = dailyPts.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(p.day).toFixed(1)},${yOf(p.cum).toFixed(1)}`).join(" ");
    const idealPath = `M${xOf(1).toFixed(1)},${yOf(target / totalDays).toFixed(1)} L${xOf(totalDays).toFixed(1)},${yOf(target).toFixed(1)}`;

    const ticks = [0, 0.5, 1].map((t) => {
      const y = padT + plotH - t * plotH;
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3"/>
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--text-muted)">${compactAxisValue(maxV * t)}</text>
      `;
    }).join("");

    const dayMarks = [1, 8, 15, 22, totalDays].filter((v, i, a) => a.indexOf(v) === i);
    const hits = dailyPts.map((p, idx) => {
      const idealAtDay = (target / totalDays) * p.day;
      const diff = idealAtDay - p.cum;
      const x = xOf(p.day);
      const y = yOf(p.cum);
      return `
        <g class="dyn-burn-pt"
           data-day="${p.day}"
           data-dayspend="${escHtml(fmt(p.daySpend))}"
           data-cum="${escHtml(fmt(p.cum))}"
           data-diff="${diff >= 0 ? `Margen a favor: +${escHtml(fmt(diff))}` : `Sobre el ritmo: ${escHtml(fmt(Math.abs(diff)))}`}"
           data-ahead="${diff >= 0 ? "1" : "0"}"
           data-xpct="${((x / W) * 100).toFixed(2)}"
           data-ypct="${((y / H) * 100).toFixed(2)}"
           style="cursor:pointer;">
          <rect x="${(x - 7).toFixed(1)}" y="${padT}" width="14" height="${plotH}" fill="transparent"/>
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${idx === dailyPts.length - 1 ? "4.5" : "2.4"}" fill="var(--surface)" stroke="var(--chart-1)" stroke-width="2"/>
        </g>
      `;
    }).join("");

    return `
      <div class="chart-box" data-chart-kind="burn">
        <div class="chart-tooltip"></div>
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;overflow:visible;">
          ${ticks}
          <path d="${idealPath}" fill="none" stroke="var(--text-muted)" stroke-width="1.6" stroke-dasharray="5 5"/>
          <path d="${realPath}" fill="none" stroke="var(--chart-1)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="svg-draw-line"/>
          ${dayMarks.map((d) => `<text x="${xOf(d).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="var(--text-muted)">Día ${d}</text>`).join("")}
          ${hits}
        </svg>
      </div>
    `;
  }

  // ===== 4. COMPARATIVA INTERACTIVA INGRESOS VS GASTOS + TASA DE AHORRO =====
  function renderInteractiveIncomeVsExpenseBars(series, fmt) {
    if (!series || !series.length) {
      return `<div class="empty-state"><p>Sin historial disponible.</p></div>`;
    }
    const formatVal = fmt || ((n) => compactAxisValue(n));
    const W = 540;
    const H = 205;
    const padL = 50;
    const padR = 12;
    const padT = 16;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxVal = Math.max(1, ...series.flatMap((s) => [Number(s.ingresos || 0), Number(s.gastos || 0)])) * 1.15;

    const groupW = plotW / series.length;
    const barW = Math.min(16, (groupW - 14) / 2);
    const baseY = padT + plotH;

    const grid = [0, 0.5, 1].map((t) => {
      const y = padT + plotH - t * plotH;
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3"/>
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="var(--text-muted)">${compactAxisValue(maxVal * t)}</text>
      `;
    }).join("");

    const groups = series.map((s, idx) => {
      const cx = padL + idx * groupW + groupW / 2;
      const inc = Number(s.ingresos || 0);
      const exp = Number(s.gastos || 0);
      const bal = inc - exp;
      const savPct = inc > 0 ? ((bal / inc) * 100).toFixed(1) : "0.0";
      const hIn = (inc / maxVal) * plotH;
      const hEx = (exp / maxVal) * plotH;

      return `
        <g class="dyn-bar-grp"
           data-month="${escHtml(formatMonthYear(s.month))}"
           data-inc="${escHtml(formatVal(inc))}"
           data-exp="${escHtml(formatVal(exp))}"
           data-bal="${escHtml(formatVal(bal))}"
           data-pos="${bal >= 0 ? "1" : "0"}"
           data-rate="${savPct}"
           data-xpct="${((cx / W) * 100).toFixed(2)}"
           style="cursor:pointer;">
          <rect class="dyn-bar-bg" x="${(cx - groupW / 2 + 4).toFixed(1)}" y="${padT}" width="${Math.max(12, groupW - 8).toFixed(1)}" height="${plotH + 22}" rx="6" fill="transparent"/>
          <rect class="svg-bar-grow" x="${(cx - barW - 1.5).toFixed(1)}" y="${(baseY - hIn).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, hIn).toFixed(1)}" rx="3" fill="var(--chart-1)"/>
          <rect class="svg-bar-grow" x="${(cx + 1.5).toFixed(1)}" y="${(baseY - hEx).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, hEx).toFixed(1)}" rx="3" fill="var(--chart-4)"/>
          <text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${formatShortMonth(s.month)}</text>
        </g>
      `;
    }).join("");

    return `
      <div class="chart-box" data-chart-kind="bars">
        <div class="chart-tooltip"></div>
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;overflow:visible;">
          ${grid}
          ${groups}
        </svg>
        <div style="display:flex;justify-content:center;gap:18px;font-size:12px;color:var(--text-secondary);margin-top:6px;">
          <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:2px;background:var(--chart-1);"></span>Ingresos</span>
          <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:2px;background:var(--chart-4);"></span>Gastos</span>
        </div>
      </div>
    `;
  }

  function renderIncomeVsExpenseBars(series, fmt) {
    return renderInteractiveIncomeVsExpenseBars(series, fmt);
  }

  // ===== 5. CURVA DE COBERTURA MENSUAL DE TARJETAS (DÍAS 1–31) =====
  function renderCardCoverageChart(dayWinners, selectedDay, fmtDate) {
    if (!dayWinners || !dayWinners.length) return "";
    const W = 500;
    const H = 195;
    const padL = 36;
    const padR = 12;
    const padT = 16;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const totalDays = dayWinners.length;
    const maxD = Math.max(52, ...dayWinners.map((w) => w.freeDays + 2));
    const bw = Math.max(6, plotW / totalDays - 3);
    const baseY = padT + plotH;
    const y35 = padT + plotH - (35 / maxD) * plotH;
    const labelDays = [1, 5, 10, 15, 20, 25, totalDays];

    const bars = dayWinners.map((w, i) => {
      const x = padL + (i / totalDays) * plotW + 1.5;
      const h = (w.freeDays / maxD) * plotH;
      const fill = w.zone === "opt" ? "var(--strat-ok)" : (w.zone === "warn" ? "var(--strat-warn)" : "var(--strat-bad)");
      const isSel = Number(w.day) === Number(selectedDay);
      const xPct = ((padL + ((i + 0.5) / totalDays) * plotW) / W) * 100;
      const payLabel = fmtDate ? fmtDate(w.payDate) : "";
      return `
        <g class="dyn-cov-bar"
           data-day="${w.day}"
           data-card="${escHtml(w.card.name)}"
           data-days="${w.freeDays}"
           data-pay="${escHtml(payLabel)}"
           data-xpct="${xPct.toFixed(2)}"
           style="cursor:pointer;">
          <rect x="${x.toFixed(1)}" y="${(baseY - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(4, h).toFixed(1)}" rx="2.5"
                fill="${fill}" opacity="${isSel ? "1" : "0.72"}"
                stroke="${isSel ? "var(--text)" : "none"}" stroke-width="${isSel ? "1.6" : "0"}"/>
          ${labelDays.includes(w.day) ? `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="9.5" font-weight="${isSel ? "700" : "500"}" fill="${isSel ? "var(--text)" : "var(--text-muted)"}">${w.day}</text>` : ""}
        </g>
      `;
    }).join("");

    return `
      <div class="chart-box" data-chart-kind="coverage">
        <div class="chart-tooltip"></div>
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;overflow:visible;">
          <line x1="${padL}" y1="${y35.toFixed(1)}" x2="${W - padR}" y2="${y35.toFixed(1)}" stroke="var(--strat-ok)" stroke-dasharray="4 4" opacity="0.55"/>
          <text x="${padL - 5}" y="${(y35 + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--strat-ok)">35d</text>
          <text x="${padL - 5}" y="${(padT + 6).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--text-muted)">50d</text>
          ${bars}
        </svg>
      </div>
    `;
  }

  // ===== 6. COMPARATIVA ANUAL (SE MANTIENE PARA MÓDULO ANUAL) =====
  function renderAnnualComparisonBars(months, year) {
    const W = 580;
    const H = 200;
    const padL = 48;
    const padR = 12;
    const padT = 16;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxVal = Math.max(1, ...months.flatMap((m) => [m.total, m.prevTotal])) * 1.15;
    const groupW = plotW / 12;
    const barW = Math.min(11, (groupW - 8) / 2);

    const grid = [0, 0.5, 1].map((t) => {
      const y = padT + plotH - t * plotH;
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3"/>
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="var(--text-muted)">${compactAxisValue(maxVal * t)}</text>
      `;
    }).join("");

    const bars = months.map((m, i) => {
      const cx = padL + i * groupW + groupW / 2;
      const hCur = (m.total / maxVal) * plotH;
      const hPrev = (m.prevTotal / maxVal) * plotH;
      const baseY = padT + plotH;
      return `
        <rect class="svg-bar-grow" x="${(cx - barW - 1).toFixed(1)}" y="${(baseY - hCur).toFixed(1)}" width="${barW.toFixed(1)}" height="${hCur.toFixed(1)}" rx="2.5" fill="var(--chart-1)"/>
        <rect class="svg-bar-grow" x="${(cx + 1).toFixed(1)}" y="${(baseY - hPrev).toFixed(1)}" width="${barW.toFixed(1)}" height="${hPrev.toFixed(1)}" rx="2.5" fill="var(--chart-4)"/>
        <text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${SHORT_MONTHS[i]}</text>
      `;
    }).join("");

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
        ${grid}
        ${bars}
      </svg>
      <div style="display:flex;justify-content:center;gap:16px;font-size:12px;color:var(--text-secondary);margin-top:6px;">
        <span style="display:inline-flex;align-items:center;gap:5px;"><span style="width:8px;height:8px;border-radius:2px;background:var(--chart-1);"></span>${year}</span>
        <span style="display:inline-flex;align-items:center;gap:5px;"><span style="width:8px;height:8px;border-radius:2px;background:var(--chart-4);"></span>${year - 1}</span>
      </div>
    `;
  }

  // ===== INTERACTIVIDAD CSP-SAFE (HOVER + TOQUE MÓVIL) =====
  function clampPct(p) {
    return Math.max(24, Math.min(72, Number(p) || 50));
  }

  function bindInteractiveCharts(rootEl, handlers) {
    if (!rootEl) return;
    const h = handlers || {};

    // 1. Tendencia dinámica
    rootEl.querySelectorAll('[data-chart-kind="trend"]').forEach((box) => {
      const tt = box.querySelector(".chart-tooltip");
      const ch = box.querySelector(".dyn-crosshair");
      if (!tt) return;
      box.querySelectorAll(".dyn-trend-pt").forEach((g) => {
        const show = () => {
          if (ch) {
            ch.setAttribute("x1", g.dataset.x);
            ch.setAttribute("x2", g.dataset.x);
            ch.setAttribute("opacity", "1");
          }
          const ring = g.querySelector(".dyn-pt-ring");
          if (ring) ring.setAttribute("opacity", "0.14");
          const d = g.dataset.delta;
          const deltaHtml = d !== ""
            ? `<div style="font-size:10.5px;color:#a1a1aa;">${Number(d) >= 0 ? "▲ +" : "▼ "}${d}% vs mes previo</div>`
            : "";
          tt.innerHTML = `<div style="font-weight:700;margin-bottom:2px;">${escHtml(g.dataset.title)}</div><div class="tabular" style="font-size:13px;font-weight:800;">${escHtml(g.dataset.value)}</div>${deltaHtml}`;
          tt.style.left = `${clampPct(g.dataset.xpct)}%`;
          tt.style.top = `${Math.max(20, Number(g.dataset.ypct || 35))}%`;
          tt.classList.add("show");
        };
        const hide = () => {
          if (ch) ch.setAttribute("opacity", "0");
          const ring = g.querySelector(".dyn-pt-ring");
          if (ring) ring.setAttribute("opacity", "0");
          tt.classList.remove("show");
        };
        g.addEventListener("mouseenter", show);
        g.addEventListener("mouseleave", hide);
        g.addEventListener("click", () => {
          show();
          if (typeof h.onSelectMonth === "function" && g.dataset.month) {
            h.onSelectMonth(g.dataset.month);
          }
        });
      });
    });

    // 2. Donut interactivo
    rootEl.querySelectorAll('[data-chart-kind="donut"]').forEach((wrap) => {
      const topTxt = wrap.querySelector(".donut-center-top");
      const subTxt = wrap.querySelector(".donut-center-sub");
      const badgeEl = rootEl.querySelector("#dash-donut-badge");
      const slices = Array.from(wrap.querySelectorAll(".donut-slice"));
      const rows = Array.from(wrap.querySelectorAll(".legend-row"));
      let pinnedIdx = null;

      function applyFocus(idx) {
        if (idx === null) {
          slices.forEach((s) => { s.setAttribute("stroke-width", "15"); s.style.opacity = "1"; });
          rows.forEach((r) => { r.classList.remove("active"); r.style.opacity = "1"; });
          if (topTxt) topTxt.textContent = wrap.dataset.defaultPct || "100%";
          if (subTxt) subTxt.textContent = wrap.dataset.defaultVal || "";
          if (badgeEl) badgeEl.textContent = "Todas";
          return;
        }
        const target = slices[idx] || rows[idx];
        slices.forEach((s, i) => {
          s.setAttribute("stroke-width", i === idx ? "19" : "15");
          s.style.opacity = i === idx ? "1" : "0.32";
        });
        rows.forEach((r, i) => {
          r.classList.toggle("active", i === idx);
          r.style.opacity = i === idx ? "1" : "0.45";
        });
        if (target) {
          if (topTxt) topTxt.textContent = target.dataset.pct || "";
          if (subTxt) subTxt.textContent = target.dataset.val || "";
          if (badgeEl) badgeEl.textContent = target.dataset.name || "Todas";
        }
      }

      [...slices, ...rows].forEach((el) => {
        const idx = Number(el.dataset.donutIdx);
        el.addEventListener("mouseenter", () => applyFocus(idx));
        el.addEventListener("click", () => {
          pinnedIdx = pinnedIdx === idx ? null : idx;
          applyFocus(pinnedIdx);
        });
      });
      wrap.addEventListener("mouseleave", () => applyFocus(pinnedIdx));
    });

    // 3. Burn-Rate diario
    rootEl.querySelectorAll('[data-chart-kind="burn"]').forEach((box) => {
      const tt = box.querySelector(".chart-tooltip");
      if (!tt) return;
      box.querySelectorAll(".dyn-burn-pt").forEach((g) => {
        const show = () => {
          const ok = g.dataset.ahead === "1";
          tt.innerHTML = `<div style="font-weight:700;">Día ${escHtml(g.dataset.day)} · Hoy: ${escHtml(g.dataset.dayspend)}</div><div class="tabular">Acumulado: <strong>${escHtml(g.dataset.cum)}</strong></div><div style="font-size:10.5px;color:${ok ? "#34d399" : "#fbbf24"};">${escHtml(g.dataset.diff)}</div>`;
          tt.style.left = `${clampPct(g.dataset.xpct)}%`;
          tt.style.top = `${Math.max(22, Number(g.dataset.ypct || 35))}%`;
          tt.classList.add("show");
        };
        g.addEventListener("mouseenter", show);
        g.addEventListener("click", show);
        g.addEventListener("mouseleave", () => tt.classList.remove("show"));
      });
    });

    // 4. Barras Ingresos vs Gastos
    rootEl.querySelectorAll('[data-chart-kind="bars"]').forEach((box) => {
      const tt = box.querySelector(".chart-tooltip");
      if (!tt) return;
      box.querySelectorAll(".dyn-bar-grp").forEach((g) => {
        const show = () => {
          const bg = g.querySelector(".dyn-bar-bg");
          if (bg) bg.setAttribute("fill", "rgba(161,161,170,0.09)");
          const pos = g.dataset.pos === "1";
          tt.innerHTML = `<div style="font-weight:700;margin-bottom:2px;">${escHtml(g.dataset.month)}</div><div class="tabular">Ingresos: <strong>${escHtml(g.dataset.inc)}</strong></div><div class="tabular">Gastos: <strong>${escHtml(g.dataset.exp)}</strong></div><div class="tabular" style="color:${pos ? "#34d399" : "#f87171"};">${pos ? "Superávit" : "Déficit"}: ${escHtml(g.dataset.bal)} (${escHtml(g.dataset.rate)}%)</div>`;
          tt.style.left = `${clampPct(g.dataset.xpct)}%`;
          tt.style.top = "30%";
          tt.classList.add("show");
        };
        const hide = () => {
          const bg = g.querySelector(".dyn-bar-bg");
          if (bg) bg.setAttribute("fill", "transparent");
          tt.classList.remove("show");
        };
        g.addEventListener("mouseenter", show);
        g.addEventListener("click", show);
        g.addEventListener("mouseleave", hide);
      });
    });

    // 5. Curva de cobertura de tarjetas 1–31
    rootEl.querySelectorAll('[data-chart-kind="coverage"]').forEach((box) => {
      const tt = box.querySelector(".chart-tooltip");
      if (!tt) return;
      box.querySelectorAll(".dyn-cov-bar").forEach((g) => {
        const show = () => {
          tt.innerHTML = `<strong>Día ${escHtml(g.dataset.day)}</strong> · ${escHtml(g.dataset.card)}<br/><strong>${escHtml(g.dataset.days)} días gratis</strong> (pagas ${escHtml(g.dataset.pay)})`;
          tt.style.left = `${clampPct(g.dataset.xpct)}%`;
          tt.style.top = "26%";
          tt.classList.add("show");
        };
        g.addEventListener("mouseenter", show);
        g.addEventListener("mouseleave", () => tt.classList.remove("show"));
        g.addEventListener("click", () => {
          if (typeof h.onSelectSimDay === "function" && g.dataset.day) {
            h.onSelectSimDay(Number(g.dataset.day));
          }
        });
      });
    });
  }

  window.MisGastosCharts = {
    ICONS,
    SHORT_MONTHS,
    renderTrendAreaChart,
    renderDynamicTrendChart,
    renderCategoryDonut,
    renderInteractiveCategoryDonut,
    renderDailyBurnRateChart,
    renderIncomeVsExpenseBars,
    renderInteractiveIncomeVsExpenseBars,
    renderCardCoverageChart,
    renderAnnualComparisonBars,
    bindInteractiveCharts
  };
})();
