/* KAIROS — Gráficos Ejecutivos Sobrios con Foco de Alta Visibilidad */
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

  function compactAxisValue(v) {
    const abs = Math.abs(v);
    if (abs >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
    if (abs >= 1e3) return `$${(v / 1e3).toFixed(0)}k`;
    return `$${Math.round(v)}`;
  }

  function formatShortMonth(ym) {
    const m = Number(ym.slice(5, 7)) - 1;
    return SHORT_MONTHS[m] || ym;
  }

  function renderTrendAreaChart(series) {
    if (!series || series.length === 0 || series.every((d) => d.total === 0)) {
      return `<div class="empty-state"><p>No hay datos suficientes</p></div>`;
    }
    const W = 500;
    const H = 195;
    const padL = 48;
    const padR = 14;
    const padT = 16;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxVal = Math.max(...series.map((s) => s.total), 1) * 1.15;

    const pts = series.map((s, idx) => ({
      x: padL + (series.length === 1 ? plotW / 2 : (idx / (series.length - 1)) * plotW),
      y: padT + plotH - (s.total / maxVal) * plotH,
      ...s
    }));

    const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${padT + plotH} L${pts[0].x.toFixed(1)},${padT + plotH} Z`;

    const ticks = [0, 0.5, 1].map((t) => {
      const val = maxVal * t;
      const y = padT + plotH - t * plotH;
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3"/>
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="var(--text-muted)">${compactAxisValue(val)}</text>
      `;
    }).join("");

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
        <defs>
          <linearGradient id="monoTrendGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--chart-1)" stop-opacity="0.18"/>
            <stop offset="100%" stop-color="var(--chart-1)" stop-opacity="0.0"/>
          </linearGradient>
        </defs>
        ${ticks}
        <path d="${areaPath}" fill="url(#monoTrendGrad)"/>
        <path d="${linePath}" fill="none" stroke="var(--chart-1)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        ${pts.map((p, idx) => `
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${idx === pts.length - 1 ? "4.8" : "3.2"}" fill="var(--surface)" stroke="${idx === pts.length - 1 ? "var(--chart-1)" : "var(--chart-2)"}" stroke-width="2.2"/>
          <text x="${p.x.toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${formatShortMonth(p.month)}</text>
        `).join("")}
      </svg>
    `;
  }

  function renderCategoryDonut(items, fmt) {
    const total = items.reduce((acc, i) => acc + i.total, 0);
    if (!items.length || total <= 0) {
      return `<div class="empty-state"><p>No hay gastos este mes</p></div>`;
    }
    const R = 54;
    const C = 2 * Math.PI * R;
    let offset = 0;

    const mapped = items.map((it, idx) => ({
      ...it,
      tone: SOBER_PALETTE[idx % SOBER_PALETTE.length]
    }));

    const slices = mapped.map((item) => {
      const frac = item.total / total;
      const len = Math.max(0, frac * C - 2.2);
      const dash = `${len.toFixed(2)} ${(C - len).toFixed(2)}`;
      const rot = (offset / C) * 360 - 90;
      offset += frac * C;
      return `<circle cx="74" cy="74" r="${R}" fill="none" stroke="${item.tone}" stroke-width="15" stroke-dasharray="${dash}" transform="rotate(${rot.toFixed(2)} 74 74)"/>`;
    }).join("");

    const legend = mapped.slice(0, 5).map((item, idx) => {
      const pct = ((item.total / total) * 100).toFixed(0);
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;">
          <span style="display:flex;align-items:center;gap:7px;min-width:0;">
            <span style="width:8px;height:8px;border-radius:2px;background:${item.tone};flex-shrink:0;"></span>
            <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:${idx === 0 ? "700" : "500"};color:${idx === 0 ? "var(--text)" : "var(--text-secondary)"};">${item.name}</span>
          </span>
          <span class="tabular" style="font-weight:700;color:${idx === 0 ? "var(--text)" : "var(--text-secondary)"};flex-shrink:0;">${pct}% · ${fmt(item.total)}</span>
        </div>
      `;
    }).join("");

    return `
      <div style="display:flex;flex-direction:column;gap:12px;align-items:center;">
        <svg viewBox="0 0 148 148" style="width:142px;height:142px;flex-shrink:0;">
          <circle cx="74" cy="74" r="${R}" fill="none" stroke="var(--bg-subtle)" stroke-width="15"/>
          ${slices}
          <text x="74" y="72" text-anchor="middle" font-size="17" font-weight="800" fill="var(--text)">100%</text>
          <text x="74" y="88" text-anchor="middle" font-size="10" fill="var(--text-muted)">Total</text>
        </svg>
        <div style="width:100%;display:flex;flex-direction:column;gap:6px;">
          ${legend}
        </div>
      </div>
    `;
  }

  function renderIncomeVsExpenseBars(series) {
    if (!series || !series.length) {
      return `<div class="empty-state"><p>Sin historial disponible.</p></div>`;
    }
    const W = 540;
    const H = 200;
    const padL = 48;
    const padR = 12;
    const padT = 16;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxVal = Math.max(1, ...series.flatMap((s) => [s.ingresos, s.gastos])) * 1.15;

    const groupW = plotW / series.length;
    const barW = Math.min(15, (groupW - 14) / 2);

    const grid = [0, 0.5, 1].map((t) => {
      const y = padT + plotH - t * plotH;
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3"/>
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="var(--text-muted)">${compactAxisValue(maxVal * t)}</text>
      `;
    }).join("");

    const groups = series.map((s, idx) => {
      const cx = padL + idx * groupW + groupW / 2;
      const hIn = (s.ingresos / maxVal) * plotH;
      const hEx = (s.gastos / maxVal) * plotH;
      const baseY = padT + plotH;

      return `
        <rect x="${(cx - barW - 1.5).toFixed(1)}" y="${(baseY - hIn).toFixed(1)}" width="${barW.toFixed(1)}" height="${hIn.toFixed(1)}" rx="3" fill="var(--chart-1)"/>
        <rect x="${(cx + 1.5).toFixed(1)}" y="${(baseY - hEx).toFixed(1)}" width="${barW.toFixed(1)}" height="${hEx.toFixed(1)}" rx="3" fill="var(--chart-4)"/>
        <text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${formatShortMonth(s.month)}</text>
      `;
    }).join("");

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
        ${grid}
        ${groups}
      </svg>
      <div style="display:flex;justify-content:center;gap:18px;font-size:12px;color:var(--text-secondary);margin-top:6px;">
        <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:2px;background:var(--chart-1);"></span>Ingresos</span>
        <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:2px;background:var(--chart-4);"></span>Gastos</span>
      </div>
    `;
  }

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
        <rect x="${(cx - barW - 1).toFixed(1)}" y="${(baseY - hCur).toFixed(1)}" width="${barW.toFixed(1)}" height="${hCur.toFixed(1)}" rx="2.5" fill="var(--chart-1)"/>
        <rect x="${(cx + 1).toFixed(1)}" y="${(baseY - hPrev).toFixed(1)}" width="${barW.toFixed(1)}" height="${hPrev.toFixed(1)}" rx="2.5" fill="var(--chart-4)"/>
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

  window.MisGastosCharts = {
    ICONS,
    SHORT_MONTHS,
    renderTrendAreaChart,
    renderCategoryDonut,
    renderIncomeVsExpenseBars,
    renderAnnualComparisonBars
  };
})();
