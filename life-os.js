/* ============================================================================
 * NÓMADE v3.0.0 — Sistema Personal 360° (Pulso 360°, Tareas, Hábitos, Vida Fitness)
 * - 100% CSP-safe (cero inline onclick/onchange)
 * - Sincronización automática multidispositivo vía db.lifeOS (__nomadeMeta v2)
 * - Paletas: Negro Puro + Ámbar/Arena (Tareas/Hábitos) + Salvia Botánico (Fitness)
 * - Cero imágenes de ejercicios; 100% personalizable por cada usuario
 * ============================================================================ */
(function () {
  const MONTHS_FULL = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
  ];
  const MONTHS_ES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const WEEKDAYS_FULL = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
  const SHORT_DOW = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const DOW_LETTERS = ["D", "L", "M", "X", "J", "V", "S"];
  const PRIO_WEIGHT = { alta: 3, media: 2, baja: 1 };
  const PRIO_LABELS = { alta: "Alta", media: "Media", baja: "Baja" };

  const IDEAS_OPTIONAL = [
    { type: "pesas", name: "Press de Banca Plano", sets: 3, w: 50, r: 10 },
    { type: "pesas", name: "Remo con Mancuerna", sets: 3, w: 20, r: 10 },
    { type: "pesas", name: "Sentadilla Libre", sets: 4, w: 60, r: 8 },
    { type: "pesas", name: "Peso Muerto Rumano", sets: 3, w: 55, r: 10 },
    { type: "corporal", name: "Flexiones de Pecho", sets: 3, r: 15 },
    { type: "corporal", name: "Dominadas o Plancha", sets: 3, r: 12 },
    { type: "cardio", name: "Trote / Carrera Continua", mins: 30, meta: "5 km suaves" }
  ];

  function pad2(n) { return String(n).padStart(2, "0"); }
  function toISO(y, m0, d) { return `${y}-${pad2(m0 + 1)}-${pad2(d)}`; }
  function localDateISO(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return toISO(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }
  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
  }
  function fmtDateLabel(iso) {
    if (!iso) return "";
    const today = localDateISO(0);
    if (iso === today) return "Hoy";
    if (iso === localDateISO(1)) return "Mañana";
    if (iso === localDateISO(-1)) return "Ayer";
    const parts = String(iso).split("-").map(Number);
    if (parts.length !== 3) return iso;
    return `${parts[2]} ${MONTHS_ES[(parts[1] || 1) - 1] || ""}`;
  }
  function fmtLongDate(iso) {
    const [y, m, d] = String(iso || localDateISO(0)).split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return `${WEEKDAYS_FULL[dt.getDay()]} ${d} de ${MONTHS_FULL[(m || 1) - 1] || ""}`;
  }
  function getLast7DaysMeta() {
    const out = [];
    for (let off = -6; off <= 0; off++) {
      const dt = new Date();
      dt.setDate(dt.getDate() + off);
      const iso = toISO(dt.getFullYear(), dt.getMonth(), dt.getDate());
      const dow = dt.getDay();
      out.push({
        iso,
        shortLabel: off === 0 ? "Hoy" : SHORT_DOW[dow],
        letter: off === 0 ? "H" : DOW_LETTERS[dow],
        isToday: off === 0
      });
    }
    return out;
  }
  function calcHabitStreak(habit) {
    const map = (habit && habit.completedDates) || {};
    const today = localDateISO(0);
    let offset = map[today] ? 0 : -1;
    let streak = 0;
    for (let i = 0; i < 365; i++) {
      const iso = localDateISO(offset - i);
      if (map[iso]) streak++;
      else break;
    }
    return streak;
  }

  function ensureLifeOS(db) {
    const D = window.MisGastosData;
    if (!db.lifeOS || typeof db.lifeOS !== "object") {
      db.lifeOS = D && typeof D.defaultLifeOS === "function"
        ? D.defaultLifeOS()
        : { tasks: [], habits: [], pomodoro: { date: "", count: 0 }, fitGroups: [], fitTemplates: [], fitSchedule: {} };
    }
    const lo = db.lifeOS;
    if (!Array.isArray(lo.tasks)) lo.tasks = [];
    if (!Array.isArray(lo.habits)) lo.habits = [];
    if (!lo.pomodoro || typeof lo.pomodoro !== "object") lo.pomodoro = { date: "", count: 0 };
    if (!Array.isArray(lo.fitGroups)) lo.fitGroups = [];
    if (!Array.isArray(lo.fitTemplates)) lo.fitTemplates = [];
    if (!lo.fitSchedule || typeof lo.fitSchedule !== "object") lo.fitSchedule = {};
    return lo;
  }

  function getTodayPomodoroCount(lo) {
    const today = localDateISO(0);
    if (lo.pomodoro && lo.pomodoro.date === today) {
      return Number(lo.pomodoro.count || 0);
    }
    return 0;
  }

  function incrementTodayPomodoro(db) {
    const lo = ensureLifeOS(db);
    const today = localDateISO(0);
    if (lo.pomodoro.date !== today) {
      lo.pomodoro = { date: today, count: 1 };
    } else {
      lo.pomodoro.count = Math.min(20, Number(lo.pomodoro.count || 0) + 1);
    }
  }

  function daysDiffISO(isoA, isoB) {
    if (!isoA || !isoB) return 0;
    const a = new Date(isoA + "T00:00:00");
    const b = new Date(isoB + "T00:00:00");
    return Math.round((a - b) / 86400000);
  }

  function getTaskDateBadge(t, todayIso) {
    if (!t.date) return { text: "Sin fecha", cls: "" };
    if (t.date === todayIso) return { text: "Hoy", cls: "today-tag" };
    const diff = daysDiffISO(t.date, todayIso);
    if (diff < 0 && !t.done) {
      return { text: `Atrasada · ${Math.abs(diff)}d`, cls: "overdue-tag" };
    }
    const [y, m, d] = t.date.split("-").map(Number);
    const curY = Number(todayIso.slice(0, 4));
    const yr = y && y !== curY ? ` ${y}` : "";
    return { text: `${d} ${MONTHS_ES[(m || 1) - 1] || ""}${yr}`, cls: diff > 0 ? "future-tag" : "" };
  }

  // ---- IMPORTADOR NATIVO OFFLINE DE EXCEL (.xlsx) Y CSV SIN LIBRERÍAS EXTERNAS ----
  async function unzipXlsxEntries(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    // Buscar firma EOCD (0x06054b50) desde el final
    let eocdOffset = -1;
    const minOff = Math.max(0, bytes.length - 65558);
    for (let i = bytes.length - 22; i >= minOff; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset < 0) throw new Error("Archivo .xlsx no válido");
    const cdCount = view.getUint16(eocdOffset + 10, true);
    let cdOffset = view.getUint32(eocdOffset + 16, true);
    const dec = new TextDecoder("utf-8");
    const files = {};

    for (let idx = 0; idx < cdCount; idx++) {
      if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
      const method = view.getUint16(cdOffset + 10, true);
      const compSize = view.getUint32(cdOffset + 20, true);
      const nameLen = view.getUint16(cdOffset + 28, true);
      const extraLen = view.getUint16(cdOffset + 30, true);
      const commentLen = view.getUint16(cdOffset + 32, true);
      const localOffset = view.getUint32(cdOffset + 42, true);
      const name = dec.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
      cdOffset += 46 + nameLen + extraLen + commentLen;

      if (!name.endsWith(".xml") && !name.endsWith(".rels")) continue;
      if (view.getUint32(localOffset, true) !== 0x04034b50) continue;
      const lNameLen = view.getUint16(localOffset + 26, true);
      const lExtraLen = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + lNameLen + lExtraLen;
      const compressed = bytes.subarray(dataStart, dataStart + compSize);

      if (method === 0) {
        files[name] = dec.decode(compressed);
      } else if (method === 8) {
        if (typeof DecompressionStream === "undefined") {
          throw new Error("Este navegador no soporta descompresión nativa de .xlsx; guarda como .csv");
        }
        const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        const rawBuf = await new Response(stream).arrayBuffer();
        files[name] = dec.decode(rawBuf);
      }
    }
    return files;
  }

  function excelSerialToISO(num) {
    if (!Number.isFinite(num) || num < 25000 || num > 80000) return "";
    const ms = Date.UTC(1899, 11, 30) + Math.round(num) * 86400000;
    const dt = new Date(ms);
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  }

  function parseAnyDateValue(raw) {
    if (raw === null || raw === undefined || raw === "") return "";
    if (typeof raw === "number") return excelSerialToISO(raw);
    const s = String(raw).trim();
    if (!s) return "";
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmy) return `${dmy[3]}-${pad2(Number(dmy[2]))}-${pad2(Number(dmy[1]))}`;
    if (/^\d{5}(\.\d+)?$/.test(s)) return excelSerialToISO(Number(s));
    return "";
  }

  function normalizePrioValue(raw) {
    const s = String(raw || "").trim().toLowerCase();
    if (s.startsWith("alt") || s === "high" || s === "1") return "alta";
    if (s.startsWith("baj") || s === "low" || s === "3") return "baja";
    return "media";
  }

  function splitTitleAndNotes(rawText) {
    const lines = String(rawText || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return { title: "", notes: "" };
    let title = lines[0];
    let notes = "";
    if (lines.length > 1) {
      title = title.replace(/:\s*$/, "").trim();
      notes = lines.slice(1).map((l) => l.replace(/^-\s*/, "• ")).join("\n");
    }
    return { title, notes };
  }

  async function parseTasksFromXlsx(arrayBuffer) {
    const xmlMap = await unzipXlsxEntries(arrayBuffer);
    const parser = new DOMParser();

    // 1. Shared Strings
    const sst = [];
    if (xmlMap["xl/sharedStrings.xml"]) {
      const sDoc = parser.parseFromString(xmlMap["xl/sharedStrings.xml"], "text/xml");
      const sis = sDoc.getElementsByTagName("si");
      for (let i = 0; i < sis.length; i++) {
        const ts = sis[i].getElementsByTagName("t");
        let joined = "";
        for (let j = 0; j < ts.length; j++) joined += ts[j].textContent || "";
        sst.push(joined);
      }
    }

    // 2. Date style indices
    const dateStyles = new Set();
    if (xmlMap["xl/styles.xml"]) {
      const stDoc = parser.parseFromString(xmlMap["xl/styles.xml"], "text/xml");
      const customFmts = {};
      const nfs = stDoc.getElementsByTagName("numFmt");
      for (let i = 0; i < nfs.length; i++) {
        const id = Number(nfs[i].getAttribute("numFmtId") || 0);
        customFmts[id] = String(nfs[i].getAttribute("formatCode") || "").toLowerCase();
      }
      const cellXfs = stDoc.getElementsByTagName("cellXfs")[0];
      if (cellXfs) {
        const xfs = cellXfs.getElementsByTagName("xf");
        for (let i = 0; i < xfs.length; i++) {
          const nfid = Number(xfs[i].getAttribute("numFmtId") || 0);
          const fmt = customFmts[nfid] || "";
          if ((nfid >= 14 && nfid <= 22) || (nfid >= 45 && nfid <= 47) || /yy|dd|mm/.test(fmt)) {
            dateStyles.add(i);
          }
        }
      }
    }

    // 3. Sheets list
    const relMap = {};
    if (xmlMap["xl/_rels/workbook.xml.rels"]) {
      const rDoc = parser.parseFromString(xmlMap["xl/_rels/workbook.xml.rels"], "text/xml");
      const rels = rDoc.getElementsByTagName("Relationship");
      for (let i = 0; i < rels.length; i++) {
        relMap[rels[i].getAttribute("Id")] = rels[i].getAttribute("Target");
      }
    }
    const sheets = [];
    if (xmlMap["xl/workbook.xml"]) {
      const wbDoc = parser.parseFromString(xmlMap["xl/workbook.xml"], "text/xml");
      const shEls = wbDoc.getElementsByTagName("sheet");
      for (let i = 0; i < shEls.length; i++) {
        const sName = shEls[i].getAttribute("name") || `Sheet${i + 1}`;
        const rid = shEls[i].getAttribute("r:id") || shEls[i].getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
        const target = "xl/" + String(relMap[rid] || "").replace(/^\/+/, "");
        if (xmlMap[target]) sheets.push({ name: sName, xml: xmlMap[target] });
      }
    }
    if (!sheets.length) return [];

    // Priorizar PROGRAMADOR si existe (evita leer fórmulas vacías de ORGANIZADOR)
    const progSheet = sheets.find((s) => s.name.toUpperCase().includes("PROGRAMADOR"));
    const targetSheets = progSheet ? [progSheet] : sheets;

    const extracted = [];
    for (const sh of targetSheets) {
      const doc = parser.parseFromString(sh.xml, "text/xml");
      const rows = doc.getElementsByTagName("row");
      let currentArea = "laboral";
      let colMap = { check: "B", title: "C", prio: "E", date: "F", status: "G", area: "" };

      for (let r = 0; r < rows.length; r++) {
        const cEls = rows[r].getElementsByTagName("c");
        const cells = {};
        for (let j = 0; j < cEls.length; j++) {
          const c = cEls[j];
          const ref = c.getAttribute("r") || "";
          const col = ref.replace(/\d+/g, "");
          const t = c.getAttribute("t") || "";
          const sIdx = Number(c.getAttribute("s") || -1);
          const vEl = c.getElementsByTagName("v")[0];
          const isEl = c.getElementsByTagName("is")[0];
          let val = "";
          if (t === "s" && vEl) {
            val = sst[Number(vEl.textContent)] ?? "";
          } else if (t === "inlineStr" && isEl) {
            const ts = isEl.getElementsByTagName("t");
            let joined = "";
            for (let k = 0; k < ts.length; k++) joined += ts[k].textContent || "";
            val = joined;
          } else if (t === "b" && vEl) {
            val = vEl.textContent === "1";
          } else if (vEl && vEl.textContent !== "") {
            const num = Number(vEl.textContent);
            if (!Number.isNaN(num)) {
              val = dateStyles.has(sIdx) && num > 25000 ? excelSerialToISO(num) : num;
            } else {
              val = vEl.textContent;
            }
          }
          if (val !== "" && val !== null && val !== undefined) cells[col] = val;
        }

        const allVals = Object.values(cells).map((v) => String(v).trim());
        const rowJoin = allVals.join(" ").toUpperCase();
        if (!allVals.length) continue;

        // Detectar cambio de sección PERSONALES / LABORALES
        if (allVals.length <= 2 && rowJoin.includes("TAREAS") && rowJoin.includes("PERSONAL") && !rowJoin.includes("LABORAL")) {
          currentArea = "personal";
          continue;
        }
        if (allVals.length <= 2 && rowJoin.includes("TAREAS") && rowJoin.includes("LABORAL") && !rowJoin.includes("PERSONAL")) {
          currentArea = "laboral";
          continue;
        }

        // Detectar fila de encabezados
        const headerEntry = Object.entries(cells).find(([, v]) => String(v).trim().toLowerCase() === "tarea" || String(v).trim().toLowerCase() === "título" || String(v).trim().toLowerCase() === "titulo");
        if (headerEntry) {
          colMap = { check: "", title: headerEntry[0], prio: "", date: "", status: "", area: "" };
          Object.entries(cells).forEach(([col, v]) => {
            if (col === colMap.title) return;
            const lv = String(v).trim().toLowerCase();
            if (lv.includes("verif") || lv.includes("check")) colMap.check = col;
            else if (lv.includes("prior")) colMap.prio = col;
            else if (lv.includes("fecha")) colMap.date = col;
            else if (lv.includes("estado")) colMap.status = col;
            else if (lv === "tipo" || lv === "área" || lv === "area") colMap.area = col;
          });
          continue;
        }

        const rawTitle = cells[colMap.title];
        if (rawTitle === undefined || rawTitle === null || typeof rawTitle === "boolean" || typeof rawTitle === "number") continue;
        const titleStr = String(rawTitle).trim();
        if (!titleStr) continue;
        const upTitle = titleStr.toUpperCase();
        if (upTitle.includes("PROGRAMADOR DE TAREAS") || upTitle.includes("ORGANIZADOR DE TAREAS") || upTitle.startsWith("TOTAL ") || upTitle === "PARA HOY") continue;

        const { title, notes } = splitTitleAndNotes(titleStr);
        if (!title) continue;

        let area = currentArea;
        if (colMap.area && cells[colMap.area]) {
          const av = String(cells[colMap.area]).toLowerCase();
          if (av.includes("pers")) area = "personal";
          else if (av.includes("lab")) area = "laboral";
        }
        const priority = normalizePrioValue(colMap.prio ? cells[colMap.prio] : "media");
        const date = parseAnyDateValue(colMap.date ? cells[colMap.date] : "");
        const chkVal = colMap.check ? cells[colMap.check] : false;
        const stVal = String(colMap.status ? cells[colMap.status] || "" : "").toLowerCase();
        const done = chkVal === true || String(chkVal).toLowerCase() === "true" || stVal.includes("complet") || stVal.includes("hech");

        extracted.push({ title, notes, area, priority, date, done });
      }
    }
    return extracted;
  }

  function parseTasksFromCsv(text) {
    const lines = String(text || "").split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return [];
    const sep = lines[0].includes(";") ? ";" : ",";
    const parseLine = (line) => {
      const out = [];
      let cur = "";
      let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') { inQ = !inQ; continue; }
        if (ch === sep && !inQ) { out.push(cur.trim()); cur = ""; continue; }
        cur += ch;
      }
      out.push(cur.trim());
      return out;
    };
    const headers = parseLine(lines[0]).map((h) => h.toLowerCase());
    const idxTitle = headers.findIndex((h) => h.includes("tarea") || h.includes("título") || h.includes("titulo") || h.includes("desc"));
    const idxArea = headers.findIndex((h, idx) => idx !== idxTitle && (h === "tipo" || h === "área" || h === "area"));
    const idxPrio = headers.findIndex((h) => h.includes("prior"));
    const idxDate = headers.findIndex((h) => h.includes("fecha"));
    const idxDone = headers.findIndex((h) => h.includes("estado") || h.includes("verif"));
    const startRow = idxTitle >= 0 ? 1 : 0;
    const tCol = idxTitle >= 0 ? idxTitle : 0;
    const out = [];
    for (let i = startRow; i < lines.length; i++) {
      const cols = parseLine(lines[i]);
      const raw = cols[tCol];
      if (!raw) continue;
      const { title, notes } = splitTitleAndNotes(raw);
      if (!title) continue;
      const areaRaw = idxArea >= 0 ? String(cols[idxArea] || "").toLowerCase() : "";
      const area = areaRaw.includes("pers") ? "personal" : "laboral";
      const priority = normalizePrioValue(idxPrio >= 0 ? cols[idxPrio] : "media");
      const date = parseAnyDateValue(idxDate >= 0 ? cols[idxDate] : "");
      const doneRaw = idxDone >= 0 ? String(cols[idxDone] || "").toLowerCase() : "";
      const done = doneRaw === "true" || doneRaw.includes("complet") || doneRaw.includes("hech");
      out.push({ title, notes, area, priority, date, done });
    }
    return out;
  }

  // Estado de UI efímero (persiste entre re-renders sin ensuciar la base)
  const nowInit = new Date();
  const ui = {
    calYear: nowInit.getFullYear(),
    calMonth: nowInit.getMonth(),
    selectedDate: localDateISO(0),
    draftName: "",
    draftType: "pesas",
    draftGroups: [],
    draftItems: [],
    repeatDaysByTpl: {},
    restLeft: 90,
    restTimer: null,
    taskMode: "executor", // executor ("Enfoque Diario") | planner ("Agenda de Tareas")
    plannerFilter: "all", // all | overdue | hoy | futuro | nodate | done
    plannerSearch: "",
    taskComposerOpen: false,
    taskMobArea: "all", // all | laboral | personal (usado automáticamente en celular <=780px)
    pomoTotal: 25 * 60,
    pomoLeft: 25 * 60,
    pomoRunning: false,
    pomoTimer: null,
    pomoActiveTaskId: null,
    pomoPhaseText: 'Pulsa "▶ Enfoque" en cualquier tarea o inicia libre',
    ccSimDay: null, // null = Hoy real
    habitChartLabel: "Toca un día"
  };

  let lastCtx = null;

  function updatePomoDOMOnly() {
    const clk = document.getElementById("los-pomo-clock");
    const arc = document.getElementById("los-pomo-arc");
    const bar = document.getElementById("los-pomo-bar");
    const phase = document.getElementById("los-pomo-phase");
    const btnStart = document.getElementById("los-btn-pomo-start");
    if (clk) clk.textContent = fmtTime(ui.pomoLeft);
    const ratio = ui.pomoTotal ? ui.pomoLeft / ui.pomoTotal : 1;
    if (arc) arc.setAttribute("stroke-dashoffset", String((175.9 * (1 - ratio)).toFixed(1)));
    if (bar) bar.style.width = `${Math.round(ratio * 100)}%`;
    if (phase) phase.textContent = ui.pomoPhaseText;
    if (btnStart) btnStart.textContent = ui.pomoRunning ? "Pausar" : (ui.pomoLeft === 0 ? "Nuevo" : "Iniciar");
  }

  function startPomodoroTimer(ctx, taskId) {
    lastCtx = ctx;
    if (taskId !== undefined && taskId !== null) {
      ui.pomoActiveTaskId = Number(taskId);
      ui.pomoLeft = ui.pomoTotal;
    } else if (ui.pomoLeft <= 0) {
      ui.pomoLeft = ui.pomoTotal;
    }
    clearInterval(ui.pomoTimer);
    ui.pomoRunning = true;
    ui.pomoPhaseText = "Enfoque activo...";
    ui.pomoTimer = setInterval(() => {
      ui.pomoLeft--;
      if (ui.pomoLeft <= 0) {
        clearInterval(ui.pomoTimer);
        ui.pomoTimer = null;
        ui.pomoRunning = false;
        ui.pomoLeft = 0;
        ui.pomoPhaseText = "¡Bloque completado!";
        if (lastCtx) {
          incrementTodayPomodoro(lastCtx.db);
          lastCtx.persist();
          lastCtx.showToast("✓ Bloque Pomodoro completado");
          lastCtx.renderAll();
          return;
        }
      }
      updatePomoDOMOnly();
    }, 1000);
    ctx.renderAll();
  }

  function pausePomodoroTimer() {
    clearInterval(ui.pomoTimer);
    ui.pomoTimer = null;
    ui.pomoRunning = false;
    ui.pomoPhaseText = "En pausa";
    updatePomoDOMOnly();
  }

  function startRestTimer(sec) {
    clearInterval(ui.restTimer);
    ui.restLeft = Math.max(5, Number(sec) || 90);
    const el = document.getElementById("los-rest-clock");
    if (el) el.textContent = fmtTime(ui.restLeft);
    ui.restTimer = setInterval(() => {
      ui.restLeft--;
      const clk = document.getElementById("los-rest-clock");
      if (ui.restLeft <= 0) {
        clearInterval(ui.restTimer);
        ui.restTimer = null;
        ui.restLeft = 0;
        if (clk) clk.textContent = "¡Listo!";
        return;
      }
      if (clk) clk.textContent = fmtTime(ui.restLeft);
    }, 1000);
  }

  // ================== MÉTRICAS Y CONTADORES GLOBALES ==================
  function computeMetrics(db, activeMonth) {
    const D = window.MisGastosData;
    const lo = ensureLifeOS(db);
    const today = localDateISO(0);

    // 1. Tareas (solo tareas con fecha <= hoy cuentan en Enfoque Diario; sin fecha van a Agenda)
    const todayTasks = lo.tasks.filter((t) => Boolean(t.date) && t.date <= today);
    const todayTasksDone = todayTasks.filter((t) => t.done).length;
    const taskPct = todayTasks.length ? Math.round((todayTasksDone / todayTasks.length) * 100) : 0;

    // 2. Hábitos
    const habitsTotal = lo.habits.length;
    const habitsDoneToday = lo.habits.filter((h) => Boolean(h.completedDates && h.completedDates[today])).length;
    const habitsPct = habitsTotal ? Math.round((habitsDoneToday / habitsTotal) * 100) : 0;

    let tasksHabitsScore = 0;
    if (todayTasks.length && habitsTotal) {
      tasksHabitsScore = Math.round(taskPct * 0.55 + habitsPct * 0.45);
    } else if (todayTasks.length) {
      tasksHabitsScore = taskPct;
    } else if (habitsTotal) {
      tasksHabitsScore = habitsPct;
    }

    // 3. Fitness del mes visible
    const daysInMonth = new Date(ui.calYear, ui.calMonth + 1, 0).getDate();
    let fitPlanned = 0;
    let fitDone = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const e = lo.fitSchedule[toISO(ui.calYear, ui.calMonth, d)];
      if (e) {
        fitPlanned++;
        if (e.completed) fitDone++;
      }
    }
    const fitPct = fitPlanned ? Math.round((fitDone / fitPlanned) * 100) : 0;

    // 4. Finanzas reales
    const ym = activeMonth || (D ? D.getCurrentMonthISO() : today.slice(0, 7));
    const nw = D && typeof D.calcNetWorthAndHealth === "function"
      ? D.calcNetWorthAndHealth(db, ym)
      : { healthScore: 0, netWorth: 0 };
    const finScore = Math.max(0, Math.min(100, Math.round(Number(nw.healthScore || 0))));

    // Score global Pulso 360° (pondera los pilares activos o los 3 juntos)
    const pulsoScore = Math.min(
      100,
      Math.round(finScore * 0.34 + tasksHabitsScore * 0.38 + fitPct * 0.28)
    );

    return {
      today,
      todayTasks,
      todayTasksDone,
      taskPct,
      habitsTotal,
      habitsDoneToday,
      habitsPct,
      tasksHabitsScore,
      fitPlanned,
      fitDone,
      fitPct,
      finScore,
      nw,
      pulsoScore,
      pomoToday: getTodayPomodoroCount(lo),
      tplCount: lo.fitTemplates.length,
      groupsCount: lo.fitGroups.length
    };
  }

  function getSidebarCounts(db, activeMonth) {
    const m = computeMetrics(db, activeMonth);
    return {
      pulsoScore: m.pulsoScore,
      taskPct: `${m.taskPct}%`,
      habitsRatio: `${m.habitsDoneToday}/${m.habitsTotal}`,
      calRatio: `${m.fitDone}/${m.fitPlanned}`,
      tplCount: String(m.tplCount)
    };
  }

  // Helper de utilización real por tarjeta de crédito en el mes en curso
  function calcCardUtilizationPct(db, card, ym) {
    const limit = Number(card.creditLimit || 0);
    if (limit <= 0) return null;
    const spent = (db.expenses || [])
      .filter((e) => Number(e.creditCardId) === Number(card.id) && String(e.date || "").startsWith(ym))
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    return Math.min(999, Math.round((spent / limit) * 100));
  }

  // ================== 1. PULSO 360° (DASHBOARD GENERAL) ==================
  function renderPulso360View(ctx) {
    const D = window.MisGastosData;
    const db = ctx.db;
    const lo = ensureLifeOS(db);
    const m = computeMetrics(db, ctx.month);
    const fmt = ctx.fmt;

    // Datos reales de Finanzas del mes activo
    const monthExp = (db.expenses || [])
      .filter((e) => e.date && e.date.startsWith(ctx.month))
      .reduce((s, e) => s + Number(e.personalAmount ?? e.amount), 0);
    const monthInc = (db.incomeEntries || [])
      .filter((en) => en.date && en.date.startsWith(ctx.month))
      .reduce((s, en) => s + Number(en.amount || 0), 0);
    const disponible = monthInc - monthExp;
    const budgetStats = ctx.getBudgetStats ? ctx.getBudgetStats(ctx.month) : { totalBudgeted: 0, totalSpent: 0, pct: 0 };
    const budgetPct = Math.round(budgetStats.pct || 0);

    // Estrategia real de 45 Días con las tarjetas reales del usuario
    const now = new Date();
    const simYear = now.getFullYear();
    const simMonth0 = now.getMonth();
    const dimNow = new Date(simYear, simMonth0 + 1, 0).getDate();
    const realTodayDay = now.getDate();
    const simDay = ui.ccSimDay ? Math.min(dimNow, Math.max(1, Number(ui.ccSimDay))) : realTodayDay;
    const cards = Array.isArray(db.creditCards) ? db.creditCards : [];
    const portfolio = D && typeof D.analyzeCardPortfolio === "function"
      ? D.analyzeCardPortfolio(cards, simYear, simMonth0, simDay)
      : { evals: [], best: null, soonCutoff: null };

    const win = portfolio.best;
    const curYm = toISO(simYear, simMonth0, 1).slice(0, 7);
    const fmtPayShort = (dt) => {
      if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) return "—";
      return `${dt.getDate()} ${MONTHS_ES[dt.getMonth()] || ""}`;
    };

    // Botones rápidos de simulación (Hoy + dos días estratégicos derivados de tus cortes)
    const quickDays = [];
    if (cards.length > 0) {
      const uniqueCutNext = Array.from(new Set(cards.map((c) => ((Number(c.cutoffDay) || 15) % dimNow) + 1)));
      uniqueCutNext.forEach((d) => {
        if (d !== realTodayDay && quickDays.length < 2) quickDays.push(d);
      });
    }
    if (quickDays.length < 2) {
      [6, 21].forEach((d) => {
        if (d !== realTodayDay && !quickDays.includes(d) && quickDays.length < 2) quickDays.push(d);
      });
    }

    let card45HTML = "";
    if (!win) {
      card45HTML = `
        <div class="los-card45">
          <div class="los-mini-cc">
            <div class="los-row-between">
              <div class="los-cc-chip"></div>
              <span class="los-cc-badge">ESTRATEGIA 45 DÍAS</span>
            </div>
            <div style="margin-top:14px;">
              <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#b4b4be;font-weight:700;">Sin tarjetas registradas</div>
              <div style="font-size:17px;font-weight:800;margin-top:2px;">Agrega tus tarjetas</div>
            </div>
            <div style="margin-top:12px;font-size:11.5px;color:#b4b4be;">Calcularemos tu mejor día de compra a 0% interés.</div>
          </div>
          <div class="los-stack-sm">
            <div class="los-eyebrow plat">Estrategia de 45 Días · Tarjeta a Usar Hoy</div>
            <div style="font-size:18px;font-weight:800;">Activa el motor de plazo máximo sin intereses</div>
            <p style="margin:0;font-size:12.5px;color:var(--los-ink-2);">Registra la fecha de corte y fecha límite de pago de tus tarjetas en Finanzas para ver aquí cada mañana cuál te da hasta 45 días de plazo a 1 cuota.</p>
            <div style="padding-top:6px;">
              <button type="button" class="los-btn-soft" style="border-color:rgba(228,228,231,0.32);" data-nav="cards">Configurar mis tarjetas en Finanzas →</button>
            </div>
          </div>
        </div>`;
    } else {
      const winUtil = calcCardUtilizationPct(db, win.card, curYm);
      const winPay = fmtPayShort(win.payDate);
      const isOpt = win.freeDays >= 38;
      const utilNote = winUtil !== null ? ` · uso ${winUtil}%` : "";
      const waitTip = portfolio.soonCutoff
        ? `Tip experto: si puedes esperar ${portfolio.soonCutoff.waitDaysNeeded} día(s), ${portfolio.soonCutoff.card.name} te dará ${portfolio.soonCutoff.maxCycleDays} días.`
        : "Calculado automáticamente con el corte y pago reales de tus tarjetas en Finanzas.";

      card45HTML = `
        <div class="los-card45">
          <div class="los-mini-cc">
            <div class="los-row-between">
              <div class="los-cc-chip"></div>
              <span class="los-cc-badge">${isOpt ? `USAR · ${win.freeDays} DÍAS` : "MEJOR OPCIÓN"}</span>
            </div>
            <div style="margin-top:14px;">
              <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#b4b4be;font-weight:700;">${esc(win.card.bank || "Tarjeta de crédito")}</div>
              <div style="font-size:18px;font-weight:800;letter-spacing:-0.02em;margin-top:2px;">${esc(win.card.name)}</div>
            </div>
            <div class="los-row-between" style="margin-top:14px;font-size:11.5px;color:#b4b4be;">
              <span>Corte día ${win.card.cutoffDay}</span>
              <span style="color:#f4f4f5;font-weight:800;">Pago: ${esc(winPay)}</span>
            </div>
          </div>

          <div class="los-stack-sm">
            <div class="los-row-between">
              <div>
                <div class="los-eyebrow plat">Estrategia de 45 Días · Tarjeta a Usar ${ui.ccSimDay ? `(Día ${simDay})` : "Hoy"}</div>
                <div class="los-row-wrap" style="gap:10px;margin-top:4px;align-items:baseline;">
                  <span style="font-size:25px;font-weight:800;letter-spacing:-0.03em;" class="tabular">${win.freeDays} días de plazo</span>
                  <span style="font-size:12.5px;color:var(--los-ink-2);">sin intereses a 1 cuota (pagas el ${esc(winPay)}${esc(utilNote)})</span>
                </div>
              </div>
              <div class="los-row-wrap" style="gap:5px;">
                <span style="font-size:11px;color:var(--los-ink-3);">Simular:</span>
                <button type="button" class="los-btn-soft los-sim-pill" data-los-cc-day="today" data-active="${!ui.ccSimDay}">Hoy</button>
                ${quickDays.map((qd) => `<button type="button" class="los-btn-soft los-sim-pill" data-los-cc-day="${qd}" data-active="${ui.ccSimDay === qd}">Día ${qd}</button>`).join("")}
              </div>
            </div>

            <div class="los-stack-sm" style="gap:6px;margin-top:4px;">
              ${portfolio.evals.slice(0, 4).map((ev, idx) => {
                const payTxt = fmtPayShort(ev.payDate);
                const statusTxt = idx === 0 ? "· Óptima" : (ev.freeDays <= 22 ? "· Evitar hoy" : "");
                const statusColor = idx === 0 ? "var(--los-fit-mint)" : (ev.freeDays <= 22 ? "var(--los-amber)" : "var(--los-ink-2)");
                return `
                  <div class="los-cc-rank-row ${idx === 0 ? "winner" : ""}">
                    <div class="los-row-wrap" style="gap:8px;">
                      <strong style="color:${idx === 0 ? "var(--los-ink)" : "var(--los-ink-2)"}">${idx === 0 ? "★ " : ""}${esc(ev.card.name)}</strong>
                      <span style="font-size:11px;color:var(--los-ink-3);">Corte día ${ev.card.cutoffDay} · Pago ${esc(payTxt)}</span>
                    </div>
                    <span class="tabular" style="font-weight:800;color:${statusColor};">${ev.freeDays} días ${statusTxt}</span>
                  </div>`;
              }).join("")}
            </div>

            <div class="los-row-between" style="padding-top:4px;">
              <span style="font-size:11.5px;color:var(--los-ink-3);">${esc(waitTip)}</span>
              <button type="button" class="los-btn-soft" style="padding:5px 12px;font-size:11.5px;border-color:rgba(228,228,231,0.28);" data-nav="cards">Ver estrategia en Tarjetas →</button>
            </div>
          </div>
        </div>`;
    }

    // Gráfica Semanal Combinada (7 días calendario reales)
    const last7 = getLast7DaysMeta();
    const colW = 700 / 7;
    const weeklyBarsSVG = last7.map((d, i) => {
      const cx = Math.round(i * colW + colW / 2);
      let habPct = 0;
      if (m.habitsTotal > 0) {
        const doneCount = lo.habits.filter((h) => Boolean(h.completedDates && h.completedDates[d.iso])).length;
        habPct = Math.round((doneCount / m.habitsTotal) * 100);
      } else {
        const dayTasks = lo.tasks.filter((t) => t.date === d.iso);
        if (dayTasks.length) {
          habPct = Math.round((dayTasks.filter((t) => t.done).length / dayTasks.length) * 100);
        }
      }
      const calEntry = lo.fitSchedule[d.iso];
      const fitVal = calEntry ? (calEntry.completed ? 100 : 45) : 12;
      const h1 = Math.max(10, Math.round((habPct / 100) * 108));
      const h2 = Math.max(10, Math.round((fitVal / 100) * 108));
      return `
        <g>
          <rect x="${cx - 22}" y="${132 - h1}" width="18" height="${h1}" rx="7" fill="${d.isToday ? "#f3c376" : "#e88b3a"}" fill-opacity="0.92"/>
          <rect x="${cx + 4}" y="${132 - h2}" width="18" height="${h2}" rx="7" fill="${fitVal >= 90 ? "#10b981" : "#147353"}" fill-opacity="0.95"/>
          <text x="${cx}" y="154" text-anchor="middle" fill="${d.isToday ? "currentColor" : "#6c7280"}" font-size="11.5" font-weight="700">${esc(d.shortLabel)}</text>
        </g>`;
    }).join("");

    // Tareas y Fitness de hoy
    const wToday = m.todayTasks.filter((t) => t.area === "laboral");
    const pToday = m.todayTasks.filter((t) => t.area === "personal");
    const fitToday = lo.fitSchedule[m.today];

    const bestCardShort = win ? `${win.card.name} (${win.freeDays}d)` : "Sin tarjetas";

    return `
      <div class="los-wrap los-stack-lg">
        <!-- 1. HERO EJECUTIVO PULSO 360° -->
        <div class="los-hero pulso-hero">
          <div class="los-row-between" style="align-items:center;gap:24px;">
            <div style="flex:1;min-width:230px;">
              <div class="los-eyebrow plat">Dashboard General · ${esc(fmtLongDate(m.today))}</div>
              <h1 class="los-display">Pulso 360°</h1>
              <p class="los-subtitle">Resumen vivo de toda tu aplicación: <strong>Finanzas</strong>, <strong>Tareas y Hábitos</strong> y <strong>Vida Fitness</strong> en un solo tablero.</p>
              <div class="los-metric-strip" style="margin-top:18px;">
                <div>
                  <div class="los-metric-val tabular">${m.finScore}<span style="font-size:15px;color:var(--los-ink-3);">/100</span></div>
                  <div class="los-metric-lbl">Salud Financiera</div>
                </div>
                <div>
                  <div class="los-metric-val tabular" style="color:var(--los-amber);">${m.taskPct}%</div>
                  <div class="los-metric-lbl">Enfoque Diario (${m.todayTasksDone}/${m.todayTasks.length})</div>
                </div>
                <div>
                  <div class="los-metric-val tabular" style="color:var(--los-fit-emerald);">${m.fitPct}%</div>
                  <div class="los-metric-lbl">Calendario Mes (${m.fitDone}/${m.fitPlanned})</div>
                </div>
              </div>
            </div>

            <!-- Anillo Concéntrico de 3 Pilares -->
            <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;">
              <svg width="154" height="154" viewBox="0 0 154 154" aria-label="Anillo general Pulso 360">
                <circle cx="77" cy="77" r="64" fill="none" stroke="var(--los-ring-track)" stroke-width="9.5"/>
                <circle cx="77" cy="77" r="64" fill="none" stroke="var(--los-ring-fin)" stroke-width="9.5"
                  stroke-linecap="round" stroke-dasharray="402.1" stroke-dashoffset="${(402.1 * (1 - m.finScore / 100)).toFixed(1)}" transform="rotate(-90 77 77)"/>
                <circle cx="77" cy="77" r="50" fill="none" stroke="var(--los-ring-track)" stroke-width="9.5"/>
                <circle cx="77" cy="77" r="50" fill="none" stroke="var(--los-amber)" stroke-width="9.5"
                  stroke-linecap="round" stroke-dasharray="314.1" stroke-dashoffset="${(314.1 * (1 - m.tasksHabitsScore / 100)).toFixed(1)}" transform="rotate(-90 77 77)"/>
                <circle cx="77" cy="77" r="36" fill="none" stroke="var(--los-ring-track)" stroke-width="9.5"/>
                <circle cx="77" cy="77" r="36" fill="none" stroke="var(--los-fit-emerald)" stroke-width="9.5"
                  stroke-linecap="round" stroke-dasharray="226.2" stroke-dashoffset="${(226.2 * (1 - m.fitPct / 100)).toFixed(1)}" transform="rotate(-90 77 77)"/>
                <text id="los-pulso-score" x="77" y="76" text-anchor="middle" fill="var(--los-ink)" font-size="24" font-weight="800" class="tabular">${m.pulsoScore}</text>
                <text x="77" y="90" text-anchor="middle" fill="var(--los-ink-3)" font-size="7.5" font-weight="800" letter-spacing="0.06em">PULSO 360°</text>
              </svg>
              <div class="los-stack-sm" style="font-size:12px;">
                <div class="los-row-wrap" style="gap:7px;"><span class="los-dot" style="background:var(--los-ring-fin)"></span><span><strong>Finanzas</strong> · ${m.finScore}%</span></div>
                <div class="los-row-wrap" style="gap:7px;"><span class="los-dot" style="background:var(--los-amber)"></span><span><strong>Tareas y Hábitos</strong> · ${m.tasksHabitsScore}%</span></div>
                <div class="los-row-wrap" style="gap:7px;"><span class="los-dot" style="background:var(--los-fit-emerald)"></span><span><strong>Vida Fitness</strong> · ${m.fitPct}%</span></div>
              </div>
            </div>
          </div>
        </div>

        <!-- 2. LOS 3 PILARES EN UN VISTAZO -->
        <div class="los-grid-3">
          <div class="los-pillar-card p-fin">
            <div class="los-stack-sm">
              <div class="los-row-between">
                <span class="los-eyebrow plat">Finanzas</span>
                <span class="los-date-pill">Salud ${m.finScore}/100</span>
              </div>
              <div style="font-size:22px;font-weight:800;letter-spacing:-0.03em;" class="tabular">${disponible >= 0 ? "" : "−"}${fmt(Math.abs(disponible))}</div>
              <div style="font-size:12px;color:var(--los-ink-2);">Balance del mes · Patrimonio ${fmt(m.nw.netWorth || 0)}</div>
              <div class="los-bar-track-neutral" style="margin-top:4px;"><div class="los-bar-fill-plat" style="width:${Math.min(100, budgetPct)}%"></div></div>
              <div style="font-size:11.5px;color:var(--los-ink-3);">Presupuesto: ${budgetPct}% · Mejor tarjeta: <strong style="color:var(--los-ink);">${esc(bestCardShort)}</strong></div>
            </div>
            <button type="button" class="los-btn-soft" style="width:100%;border-color:rgba(228,228,231,0.28);" data-nav="dashboard">Abrir Finanzas →</button>
          </div>

          <div class="los-pillar-card p-tasks">
            <div class="los-stack-sm">
              <div class="los-row-between">
                <span class="los-eyebrow">Tareas y Hábitos</span>
                <span class="los-date-pill today-tag">Hábitos ${m.habitsDoneToday}/${m.habitsTotal}</span>
              </div>
              <div style="font-size:22px;font-weight:800;letter-spacing:-0.03em;color:var(--los-sand);" class="tabular">${m.todayTasksDone} / ${m.todayTasks.length} hoy</div>
              <div style="font-size:12px;color:var(--los-ink-2);">Laboral ${wToday.filter((x) => x.done).length}/${wToday.length} · Personal ${pToday.filter((x) => x.done).length}/${pToday.length} · ${m.pomoToday} Pomodoros</div>
              <div class="los-bar-track-neutral" style="margin-top:4px;"><div class="los-bar-fill-amber" style="width:${m.taskPct}%"></div></div>
              <div style="font-size:11.5px;color:var(--los-ink-3);">${lo.tasks.length} tareas totales en Agenda de Tareas</div>
            </div>
            <div class="los-row-wrap" style="gap:8px;">
              <button type="button" class="los-btn-amber" style="flex:1;padding:8px 12px;" data-nav="tasks">Tareas →</button>
              <button type="button" class="los-btn-soft" style="flex:1;padding:8px 12px;border-color:rgba(243,195,118,0.3);color:var(--los-sand);" data-nav="habits">Hábitos →</button>
            </div>
          </div>

          <div class="los-pillar-card p-fit">
            <div class="los-stack-sm">
              <div class="los-row-between">
                <span class="los-eyebrow fit-mint">Vida Fitness</span>
                <span class="los-day-tag tabular">${m.fitDone} / ${m.fitPlanned} mes</span>
              </div>
              <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">${fitToday ? esc(fitToday.name) : "Día de descanso"}</div>
              <div style="font-size:12px;color:var(--los-fit-mint);">${fitToday ? (fitToday.completed ? "✓ Entreno de hoy completado" : `Programado hoy · ${esc((fitToday.groups || []).join(" · ") || "Tu plan")}`) : "Sin entreno programado hoy"}</div>
              <div class="los-bar-track-fit" style="height:8px;margin-top:4px;"><div class="los-bar-fill-fit" style="width:${m.fitPct}%"></div></div>
              <div style="font-size:11.5px;color:var(--los-ink-2);">${m.tplCount} entrenos propios · ${m.groupsCount} grupos</div>
            </div>
            <div class="los-row-wrap" style="gap:8px;">
              <button type="button" class="los-btn-fit" style="flex:1;padding:8px 12px;" data-nav="fit-calendar">Calendario →</button>
              <button type="button" class="los-btn-soft" style="flex:1;padding:8px 12px;border-color:var(--los-fit-forest-border);color:var(--los-fit-mint);" data-nav="fit-workouts">Entrenos →</button>
            </div>
          </div>
        </div>

        <!-- 2B. TARJETA RECOMENDADA HOY (ESTRATEGIA 45 DÍAS) -->
        ${card45HTML}

        <!-- 3. GRÁFICA GENERAL SEMANAL COMBINADA -->
        <div class="los-panel los-stack-md">
          <div class="los-row-between">
            <div>
              <div class="los-eyebrow plat">Rendimiento Semanal Combinado</div>
              <h2 style="margin:3px 0 0;font-size:16px;font-weight:800;">Tu ritmo integral de los últimos 7 días</h2>
            </div>
            <div class="los-row-wrap" style="font-size:11.5px;color:var(--los-ink-2);gap:14px;">
              <span class="los-row-wrap" style="gap:6px;"><span class="los-dot" style="background:var(--los-amber)"></span>Hábitos y Tareas</span>
              <span class="los-row-wrap" style="gap:6px;"><span class="los-dot" style="background:var(--los-fit-emerald)"></span>Entrenos Fitness</span>
            </div>
          </div>
          <svg viewBox="0 0 700 165" style="width:100%;height:auto;overflow:visible;">${weeklyBarsSVG}</svg>
        </div>

        <!-- 4. ACCIÓN RÁPIDA EN VIVO DESDE PULSO 360° -->
        <div class="los-grid-2">
          <div class="los-panel los-stack-sm">
            <div class="los-row-between">
              <div>
                <div class="los-eyebrow">Enfoque Diario</div>
                <h2 style="margin:2px 0 0;font-size:15.5px;font-weight:800;">Pendientes de hoy (marca ✓ aquí)</h2>
              </div>
              <button type="button" class="los-btn-soft" data-nav="tasks">Ver todos →</button>
            </div>
            <div class="los-stack-sm">
              ${m.todayTasks.length ? m.todayTasks.slice(0, 6).map((t) => {
                const prioCls = t.priority === "alta" ? "prio-alta" : t.priority === "baja" ? "prio-baja" : "prio-media";
                return `
                  <div class="los-task-row">
                    <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
                      <button type="button" class="los-task-check ${t.area === "laboral" ? "work" : "pers"}" data-los-toggle-task="${t.id}" data-done="${t.done}">${t.done ? "✓" : ""}</button>
                      <span class="los-task-title ${t.done ? "done" : ""}">${esc(t.title)}</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                      <span class="los-prio-pill ${prioCls}">${PRIO_LABELS[t.priority] || "Media"}</span>
                      <span class="los-date-pill">${t.area === "laboral" ? "Laboral" : "Personal"}</span>
                    </div>
                  </div>`;
              }).join("") : `<div style="font-size:12.5px;color:var(--los-ink-3);padding:12px;">Sin tareas para hoy. <button type="button" class="los-link-btn" data-nav="tasks">Agregar en Tareas →</button></div>`}
            </div>
          </div>

          <div class="los-panel los-stack-sm">
            <div class="los-row-between">
              <div>
                <div class="los-eyebrow sand">Hábitos de Hoy</div>
                <h2 style="margin:2px 0 0;font-size:15.5px;font-weight:800;">Consistencia diaria en 1 toque</h2>
              </div>
              <button type="button" class="los-btn-soft" data-nav="habits">Ver rachas →</button>
            </div>
            <div class="los-stack-sm">
              ${lo.habits.length ? lo.habits.slice(0, 6).map((h) => {
                const on = Boolean(h.completedDates && h.completedDates[m.today]);
                return `
                  <div class="los-task-row">
                    <div>
                      <div style="font-weight:700;font-size:13px;">${esc(h.name)}</div>
                      <div style="font-size:11.5px;color:var(--los-ink-2);">${esc(h.cat)} · Racha <strong style="color:var(--los-sand)" class="tabular">${calcHabitStreak(h)} d</strong></div>
                    </div>
                    <button type="button" class="los-btn-soft ${on ? "is-amber-on" : ""}" data-los-hab-toggle="${esc(h.id)}:${m.today}">${on ? "✓ Listo" : "Marcar"}</button>
                  </div>`;
              }).join("") : `<div style="font-size:12.5px;color:var(--los-ink-3);padding:12px;">Aún no creas hábitos. <button type="button" class="los-link-btn" data-nav="habits">Crear tu primer hábito →</button></div>`}
            </div>
          </div>
        </div>
      </div>`;
  }

  // ================== 2. TAREAS (ENFOQUE DIARIO + AGENDA DE TAREAS) ==================
  function renderTasksView(ctx) {
    const db = ctx.db;
    const lo = ensureLifeOS(db);
    const today = localDateISO(0);

    const allTasks = lo.tasks;
    const focusPool = allTasks.filter((t) => Boolean(t.date) && t.date <= today); // Hoy + Atrasadas
    const overdueList = allTasks.filter((t) => !t.done && Boolean(t.date) && t.date < today);
    const todayExactList = allTasks.filter((t) => t.date === today);
    const futureList = allTasks.filter((t) => !t.done && Boolean(t.date) && t.date > today);
    const noDateList = allTasks.filter((t) => !t.done && !t.date);
    const doneAllCount = allTasks.filter((t) => t.done).length;

    const isExec = ui.taskMode === "executor";
    const metricPool = isExec && focusPool.length > 0 ? focusPool : allTasks;
    const poolDone = metricPool.filter((t) => t.done).length;
    const pctRing = metricPool.length ? Math.round((poolDone / metricPool.length) * 100) : 0;

    const wPool = metricPool.filter((t) => t.area === "laboral");
    const pctWork = wPool.length ? Math.round((wPool.filter((t) => t.done).length / wPool.length) * 100) : 0;
    const pPool = metricPool.filter((t) => t.area === "personal");
    const pctPers = pPool.length ? Math.round((pPool.filter((t) => t.done).length / pPool.length) * 100) : 0;

    let list = isExec ? focusPool.slice() : allTasks.slice();
    if (ui.plannerFilter === "overdue") list = list.filter((t) => !t.done && Boolean(t.date) && t.date < today);
    else if (ui.plannerFilter === "hoy") list = list.filter((t) => t.date === today);
    else if (ui.plannerFilter === "futuro") list = list.filter((t) => !t.done && Boolean(t.date) && t.date > today);
    else if (ui.plannerFilter === "nodate") list = list.filter((t) => !t.done && !t.date);
    else if (ui.plannerFilter === "done") list = list.filter((t) => t.done);

    if (ui.plannerSearch.trim()) {
      const q = ui.plannerSearch.trim().toLowerCase();
      list = list.filter((t) =>
        String(t.title || "").toLowerCase().includes(q) ||
        String(t.notes || "").toLowerCase().includes(q)
      );
    }

    const sortFn = (a, b) =>
      Number(a.done) - Number(b.done) ||
      (PRIO_WEIGHT[b.priority] || 2) - (PRIO_WEIGHT[a.priority] || 2) ||
      (a.date || "9999-99-99").localeCompare(b.date || "9999-99-99");

    const workList = list.filter((t) => t.area === "laboral").sort(sortFn);
    const persList = list.filter((t) => t.area === "personal").sort(sortFn);

    const pomoToday = getTodayPomodoroCount(lo);
    const pomoRatio = ui.pomoTotal ? ui.pomoLeft / ui.pomoTotal : 1;
    const activeTask = allTasks.find((x) => Number(x.id) === Number(ui.pomoActiveTaskId) && !x.done);
    const activePresetMin = Math.round(ui.pomoTotal / 60);

    const renderCard = (t) => {
      const dbadge = getTaskDateBadge(t, today);
      const isFocusing = Number(ui.pomoActiveTaskId) === Number(t.id) && !t.done;
      const prioCls = t.priority === "alta" ? "prio-alta" : t.priority === "baja" ? "prio-baja" : "prio-media";
      const moveBtn = !t.done
        ? (t.date !== today
            ? `<button type="button" class="los-btn-mini" data-los-set-date="${t.id}:today">↑ Hoy</button>`
            : `<button type="button" class="los-btn-mini" data-los-set-date="${t.id}:tomorrow">→ Mañana</button>`)
        : "";

      return `
        <article class="los-task-card ${isFocusing ? "in-focus" : ""} ${t.done ? "is-done" : ""}">
          <div class="los-task-top">
            <button type="button" class="los-task-check ${t.area === "laboral" ? "work" : "pers"}" data-los-toggle-task="${t.id}" data-done="${t.done}" aria-label="Marcar completada">${t.done ? "✓" : ""}</button>
            <div class="los-task-body">
              <div class="los-task-title ${t.done ? "done" : ""}">${esc(t.title)}</div>
              ${t.notes ? `<div class="los-task-notes">${esc(t.notes)}</div>` : ""}
            </div>
          </div>
          <div class="los-task-foot">
            <div class="los-row-wrap" style="gap:5px;">
              <span class="los-prio-pill ${prioCls}">${PRIO_LABELS[t.priority] || "Media"}</span>
              <span class="los-date-pill ${dbadge.cls}">${esc(dbadge.text)}</span>
            </div>
            <div class="los-task-acts">
              ${!t.done ? `<button type="button" class="los-btn-focus-task" data-los-focus-task="${t.id}" data-focusing="${isFocusing && ui.pomoRunning}">${isFocusing && ui.pomoRunning ? "● En enfoque" : "▶ Enfoque"}</button>` : ""}
              ${moveBtn}
              <button type="button" class="los-btn-mini" data-los-del-task="${t.id}" aria-label="Eliminar tarea">✕</button>
            </div>
          </div>
        </article>`;
    };

    const mobHideWork = ui.taskMobArea === "personal" ? "los-mob-hide" : "";
    const mobHidePers = ui.taskMobArea === "laboral" ? "los-mob-hide" : "";

    return `
      <div class="los-wrap los-tasks-v31">
        <!-- 1. HERO COMPACTO CON ANILLO CONCÉNTRICO Y 4 KPIs -->
        <section class="los-t-hero">
          <div class="los-t-hero-top">
            <div style="min-width:0;flex:1;">
              <div class="los-eyebrow">Tareas · Ámbar y Arena</div>
              <h1 class="los-display">Tareas</h1>
              <p class="los-subtitle">Enfócate en lo importante del día o gestiona toda tu agenda con prioridades, notas y Pomodoro.</p>
            </div>
            <svg width="88" height="88" viewBox="0 0 100 100" style="flex-shrink:0;" aria-label="Cumplimiento de tareas">
              <circle cx="50" cy="50" r="40" fill="none" stroke="var(--los-ring-track)" stroke-width="8.5"/>
              <circle cx="50" cy="50" r="40" fill="none" stroke="var(--los-amber)" stroke-width="8.5"
                stroke-linecap="round" stroke-dasharray="251.3" stroke-dashoffset="${(251.3 * (1 - pctWork / 100)).toFixed(1)}" transform="rotate(-90 50 50)"/>
              <circle cx="50" cy="50" r="29" fill="none" stroke="var(--los-ring-track)" stroke-width="7.5"/>
              <circle cx="50" cy="50" r="29" fill="none" stroke="var(--los-sand)" stroke-width="7.5"
                stroke-linecap="round" stroke-dasharray="182.2" stroke-dashoffset="${(182.2 * (1 - pctPers / 100)).toFixed(1)}" transform="rotate(-90 50 50)"/>
              <text x="50" y="54" text-anchor="middle" fill="var(--los-ink)" font-size="17" font-weight="800" class="tabular">${pctRing}%</text>
            </svg>
          </div>
          <div class="los-kpi-grid">
            <div class="los-kpi-chip"><div class="los-kpi-num tabular">${allTasks.length}</div><div class="los-kpi-lbl">Total tareas</div></div>
            <div class="los-kpi-chip ${overdueList.length ? "is-alert" : ""}"><div class="los-kpi-num tabular" style="color:${overdueList.length ? "var(--los-overdue)" : "var(--los-ink)"}">${overdueList.length}</div><div class="los-kpi-lbl">Atrasadas</div></div>
            <div class="los-kpi-chip"><div class="los-kpi-num tabular" style="color:var(--los-sand)">${todayExactList.length}</div><div class="los-kpi-lbl">Para hoy</div></div>
            <div class="los-kpi-chip"><div class="los-kpi-num tabular" style="color:var(--los-fit-emerald)">${doneAllCount}</div><div class="los-kpi-lbl">Completadas</div></div>
          </div>
        </section>

        <!-- 2. TEMPORIZADOR POMODORO HORIZONTAL COMPACTO (DEBAJO DEL HERO, SIN DESPLEGABLE) -->
        <section id="los-pomo-banner" class="los-pomo-compact">
          <div class="los-pomo-dial-compact">
            <svg width="68" height="68" viewBox="0 0 68 68">
              <circle cx="34" cy="34" r="28" fill="none" stroke="var(--los-ring-track)" stroke-width="5.5"/>
              <circle id="los-pomo-arc" cx="34" cy="34" r="28" fill="none" stroke="var(--los-amber)" stroke-width="5.5"
                stroke-linecap="round" stroke-dasharray="175.9" stroke-dashoffset="${(175.9 * (1 - pomoRatio)).toFixed(1)}" transform="rotate(-90 34 34)"/>
            </svg>
            <span id="los-pomo-clock" class="los-pomo-clock-compact tabular">${fmtTime(ui.pomoLeft)}</span>
          </div>
          <div class="los-pomo-mid">
            <div class="los-row-between" style="gap:6px;">
              <span class="los-eyebrow sand">Pomodoro</span>
              <div class="los-row-wrap" style="gap:6px;">
                <span style="font-size:11px;color:var(--los-ink-3);">Bloques hoy:</span>
                <div class="los-pomo-dots">
                  ${[0, 1, 2, 3].map((i) => `<span class="los-pomo-dot ${i < pomoToday ? "filled" : ""}"></span>`).join("")}
                </div>
              </div>
            </div>
            <div class="los-pomo-bar-track"><div id="los-pomo-bar" class="los-pomo-bar-fill" style="width:${Math.round(pomoRatio * 100)}%"></div></div>
            <div class="los-row-between los-pomo-subrow" style="gap:6px;">
              <span id="los-pomo-phase" class="los-pomo-status-txt" style="color:${activeTask ? "var(--los-sand)" : "var(--los-ink-2)"};">
                ${activeTask ? `● Enfoque: ${esc(activeTask.title)}` : esc(ui.pomoPhaseText)}
              </span>
              <div class="los-row-wrap" style="gap:4px;">
                ${[25, 50, 15, 5].map((mins) => `
                  <button type="button" class="los-pomo-preset" data-los-pomo-mode="${mins}" data-active="${activePresetMin === mins}">
                    ${mins === 5 ? "5m desc" : `${mins}m`}
                  </button>`).join("")}
              </div>
            </div>
          </div>
          <div class="los-pomo-acts">
            <button id="los-btn-pomo-start" type="button" class="los-btn-amber" data-los-pomo-act="toggle">${ui.pomoRunning ? "Pausar" : (ui.pomoLeft === 0 ? "Nuevo" : "Iniciar")}</button>
            <button type="button" class="los-btn-soft" data-los-pomo-act="reset">Reiniciar</button>
            <button type="button" class="los-btn-soft" data-los-pomo-act="finish">✓ Cerrar</button>
          </div>
        </section>

        <!-- 3. TABS ENFOQUE DIARIO / AGENDA DE TAREAS + NUEVA TAREA + IMPORTAR EXCEL -->
        <div class="los-row-between los-tasks-bar">
          <div class="los-mode-switch" role="tablist">
            <button type="button" class="los-mode-tab" data-los-task-mode="executor" data-active="${isExec}">
              <span>Enfoque Diario</span><span class="los-mode-badge tabular">${focusPool.length}</span>
            </button>
            <button type="button" class="los-mode-tab" data-los-task-mode="planner" data-active="${!isExec}">
              <span>Agenda de Tareas</span><span class="los-mode-badge tabular">${allTasks.length}</span>
            </button>
          </div>
          <div class="los-row-wrap los-tasks-cta-row">
            <button type="button" class="los-btn-amber" data-los-toggle-composer="1">${ui.taskComposerOpen ? "✕ Cerrar" : "+ Nueva tarea"}</button>
            <label class="los-btn-soft los-import-lbl" for="los-import-tasks-input" title="Importar tareas desde Excel (.xlsx) o CSV">↑ Importar .xlsx</label>
            <input id="los-import-tasks-input" type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" style="display:none;" />
          </div>
        </div>

        <!-- BANNER INTELIGENTE DE ATRASADAS -->
        ${overdueList.length > 0 ? `
          <div class="los-overdue-banner">
            <span><strong>${overdueList.length} ${overdueList.length === 1 ? "tarea atrasada" : "tareas atrasadas"}</strong> pendientes de reprogramar.</span>
            <button type="button" class="los-btn-soft los-overdue-btn" data-los-reschedule-overdue="1">Traer todas a Hoy →</button>
          </div>` : ""}

        <!-- FORMULARIO DESPLEGABLE (OCULTO POR DEFECTO PARA PRIORIZAR LECTURA INMEDIATA) -->
        ${ui.taskComposerOpen ? `
          <form id="los-form-task" class="los-composer">
            <div class="los-field-group">
              <label class="los-field-lbl amber-lbl" for="los-inp-task">Descripción de la tarea</label>
              <input id="los-inp-task" class="los-input-pill" type="text" placeholder="Ej: Enviar informe financiero, verificar manifiestos..." required />
            </div>
            <div class="los-field-group">
              <label class="los-field-lbl amber-lbl" for="los-inp-notes">Detalle o sub-puntos (opcional)</label>
              <textarea id="los-inp-notes" class="los-input-pill" rows="2" placeholder="Ej: • Revisión casilleros&#10;• Planeación"></textarea>
            </div>
            <div class="los-composer-grid">
              <div class="los-field-group">
                <label class="los-field-lbl amber-lbl" for="los-inp-area">Tipo</label>
                <select id="los-inp-area" class="los-input-pill">
                  <option value="laboral" selected>Laboral</option>
                  <option value="personal">Personal</option>
                </select>
              </div>
              <div class="los-field-group">
                <label class="los-field-lbl amber-lbl" for="los-inp-priority">Prioridad</label>
                <select id="los-inp-priority" class="los-input-pill">
                  <option value="alta">Alta</option>
                  <option value="media" selected>Media</option>
                  <option value="baja">Baja</option>
                </select>
              </div>
              <div class="los-field-group">
                <label class="los-field-lbl amber-lbl" for="los-inp-date">Fecha (opcional)</label>
                <input id="los-inp-date" class="los-input-pill tabular" type="date" value="${today}" />
              </div>
            </div>
            <div class="los-row-between">
              <span style="font-size:11.5px;color:var(--los-ink-3);">Puedes dejar la fecha vacía si es un pendiente abierto sin día fijo.</span>
              <button type="submit" class="los-btn-amber">+ Guardar tarea</button>
            </div>
          </form>` : ""}

        <!-- BUSCADOR + FILTROS DESLIZABLES POR ESTADO (SIN CATEGORÍAS) -->
        <input id="los-inp-planner-search" class="los-input-pill" style="width:100%;" type="search" value="${esc(ui.plannerSearch)}" placeholder="Buscar tarea, nota o palabra clave..." />

        <div class="los-filter-scroll">
          <button type="button" class="los-chip-flt" data-los-plan-filter="all" data-active="${ui.plannerFilter === "all"}">Todas (${isExec ? focusPool.length : allTasks.length})</button>
          <button type="button" class="los-chip-flt" data-los-plan-filter="overdue" data-active="${ui.plannerFilter === "overdue"}">Atrasadas (${overdueList.length})</button>
          <button type="button" class="los-chip-flt" data-los-plan-filter="hoy" data-active="${ui.plannerFilter === "hoy"}">Hoy (${todayExactList.length})</button>
          ${!isExec ? `<button type="button" class="los-chip-flt" data-los-plan-filter="futuro" data-active="${ui.plannerFilter === "futuro"}">Futuras (${futureList.length})</button>` : ""}
          ${!isExec ? `<button type="button" class="los-chip-flt" data-los-plan-filter="nodate" data-active="${ui.plannerFilter === "nodate"}">Sin fecha (${noDateList.length})</button>` : ""}
          <button type="button" class="los-chip-flt" data-los-plan-filter="done" data-active="${ui.plannerFilter === "done"}">Completadas (${doneAllCount})</button>
        </div>

        <!-- PESTAÑAS RÁPIDAS AUTOMÁTICAS EN CELULAR (OCULTAS EN COMPUTADOR) -->
        <div class="los-area-tabs-mob">
          <button type="button" class="los-area-tab-btn" data-los-mob-area="all" data-active="${ui.taskMobArea === "all"}">Todas (${workList.length + persList.length})</button>
          <button type="button" class="los-area-tab-btn" data-los-mob-area="laboral" data-active="${ui.taskMobArea === "laboral"}">Laboral (${workList.length})</button>
          <button type="button" class="los-area-tab-btn" data-los-mob-area="personal" data-active="${ui.taskMobArea === "personal"}">Personal (${persList.length})</button>
        </div>

        <!-- DOS CUADROS DIFERENCIADOS: TAREAS LABORALES Y TAREAS PERSONALES -->
        <div class="los-tasks-grid">
          <section class="los-box-laboral ${mobHideWork}">
            <div class="los-box-header">
              <div class="los-box-title"><span class="los-dot" style="background:var(--los-amber);width:10px;height:10px;"></span><span style="color:var(--los-amber)">Tareas Laborales</span></div>
              <span class="los-pill-count tabular">${workList.filter((t) => t.done).length}/${workList.length}</span>
            </div>
            <div class="los-stack-sm">
              ${workList.length ? workList.map(renderCard).join("") : `<div style="font-size:12.5px;color:var(--los-ink-3);padding:16px;text-align:center;">Sin tareas laborales aquí.</div>`}
            </div>
          </section>

          <section class="los-box-personal ${mobHidePers}">
            <div class="los-box-header">
              <div class="los-box-title"><span class="los-dot" style="background:var(--los-sand);width:10px;height:10px;"></span><span style="color:var(--los-sand)">Tareas Personales</span></div>
              <span class="los-pill-count tabular">${persList.filter((t) => t.done).length}/${persList.length}</span>
            </div>
            <div class="los-stack-sm">
              ${persList.length ? persList.map(renderCard).join("") : `<div style="font-size:12.5px;color:var(--los-ink-3);padding:16px;text-align:center;">Sin tareas personales aquí.</div>`}
            </div>
          </section>
        </div>
      </div>`;
  }

  // ================== 3. HÁBITOS ==================
  function renderHabitsView(ctx) {
    const db = ctx.db;
    const lo = ensureLifeOS(db);
    const last7 = getLast7DaysMeta();
    const today = last7[6].iso;
    const total = lo.habits.length;
    const todayDone = lo.habits.filter((h) => Boolean(h.completedDates && h.completedDates[today])).length;

    let hits = 0;
    let bestStreak = 0;
    let bestName = "Mejor racha";
    lo.habits.forEach((h) => {
      last7.forEach((d) => { if (h.completedDates && h.completedDates[d.iso]) hits++; });
      const st = calcHabitStreak(h);
      if (st > bestStreak) { bestStreak = st; bestName = h.name; }
    });
    const weekPct = total ? Math.round((hits / (total * 7)) * 100) : 0;

    // Curva semanal interactiva SVG
    const dayPcts = last7.map((d) =>
      total ? Math.round((lo.habits.filter((h) => Boolean(h.completedDates && h.completedDates[d.iso])).length / total) * 100) : 0
    );
    const xs = [18, 72, 126, 180, 234, 288, 342];
    const ys = dayPcts.map((p) => Math.round(108 - (p / 100) * 86));
    let lineD = `M ${xs[0]} ${ys[0]}`;
    for (let i = 1; i < xs.length; i++) {
      const cx = (xs[i - 1] + xs[i]) / 2;
      lineD += ` C ${cx} ${ys[i - 1]}, ${cx} ${ys[i]}, ${xs[i]} ${ys[i]}`;
    }
    const areaD = `${lineD} L ${xs[6]} 116 L ${xs[0]} 116 Z`;
    const curveSVG = `
      <defs>
        <linearGradient id="losHabArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#e88b3a" stop-opacity="0.38"/>
          <stop offset="100%" stop-color="#e88b3a" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <path d="${areaD}" fill="url(#losHabArea)"/>
      <path d="${lineD}" fill="none" stroke="#e88b3a" stroke-width="3.2" stroke-linecap="round"/>
      ${xs.map((x, i) => `
        <g style="cursor:pointer" data-los-chart-day="${esc(last7[i].shortLabel)}:${dayPcts[i]}">
          <circle cx="${x}" cy="${ys[i]}" r="${i === 6 ? 6 : 4.5}" fill="${i === 6 ? "#f3c376" : "#e88b3a"}" stroke="#0a0a0c" stroke-width="2"/>
          <text x="${x}" y="131" text-anchor="middle" fill="${i === 6 ? "#f3c376" : "#6c7280"}" font-size="10.5" font-weight="700">${esc(last7[i].shortLabel)}</text>
        </g>`).join("")}`;

    return `
      <div class="los-wrap los-stack-lg">
        <div class="los-hero amber-hero">
          <div class="los-grid-asym" style="align-items:center;">
            <div class="los-stack-md">
              <div>
                <div class="los-eyebrow sand">Constancia Diaria</div>
                <h1 class="los-display">Hábitos</h1>
                <p class="los-subtitle">Marca cada hábito en 1 toque y sigue tu curva semanal de constancia.</p>
              </div>
              <div class="los-metric-strip">
                <div><div class="los-metric-val tabular" style="color:var(--los-amber)">${todayDone} / ${total}</div><div class="los-metric-lbl">Cumplidos hoy</div></div>
                <div><div class="los-metric-val tabular" style="color:var(--los-sand)">${weekPct}%</div><div class="los-metric-lbl">Últimos 7 días</div></div>
                <div><div class="los-metric-val tabular">${bestStreak} d</div><div class="los-metric-lbl">${esc(bestName)}</div></div>
              </div>
            </div>
            <div class="los-chart-box">
              <div class="los-row-between" style="margin-bottom:8px;">
                <span style="font-size:12px;font-weight:700;color:var(--los-ink-2);">Tendencia semanal</span>
                <span id="los-chart-hover-label" style="font-size:11.5px;color:var(--los-sand);font-weight:700;">${esc(ui.habitChartLabel)}</span>
              </div>
              <svg viewBox="0 0 360 135" style="width:100%;height:auto;overflow:visible;">${curveSVG}</svg>
            </div>
          </div>
        </div>

        <form id="los-form-habit" class="los-panel los-row-wrap" style="padding:14px 16px;gap:10px;">
          <input id="los-inp-habit" class="los-input-pill" style="flex:1;min-width:200px;" type="text" placeholder="Nuevo hábito (ej: 20 min de lectura, 2.5 L de agua, registrar gastos)..." required />
          <select id="los-inp-habit-cat" class="los-input-pill">
            <option value="Salud">Salud</option>
            <option value="Personal" selected>Personal</option>
            <option value="Laboral">Laboral</option>
            <option value="Finanzas">Finanzas</option>
          </select>
          <button type="submit" class="los-btn-amber">+ Agregar hábito</button>
        </form>

        <div class="los-stack-md">
          ${lo.habits.length ? lo.habits.map((h) => {
            const onToday = Boolean(h.completedDates && h.completedDates[today]);
            const streak = calcHabitStreak(h);
            const weekCount = last7.filter((d) => Boolean(h.completedDates && h.completedDates[d.iso])).length;
            return `
              <div class="los-habit-card ${onToday ? "completed-today" : ""}">
                <div style="display:flex;align-items:center;gap:14px;min-width:0;">
                  <button type="button" class="los-habit-tap" data-los-hab-toggle="${esc(h.id)}:${today}" data-on="${onToday}">${onToday ? "✓" : "○"}</button>
                  <div style="min-width:0;">
                    <div style="font-size:15px;font-weight:800;">${esc(h.name)}</div>
                    <div class="los-row-wrap" style="gap:8px;margin-top:3px;font-size:12px;color:var(--los-ink-2);">
                      <span class="los-date-pill">${esc(h.cat)}</span>
                      <span>Racha: <strong style="color:var(--los-sand)" class="tabular">${streak} d</strong></span>
                      <span>Semana: <strong class="tabular">${weekCount}/7</strong></span>
                    </div>
                  </div>
                </div>
                <div class="los-day-bubbles">
                  ${last7.map((d) => {
                    const isOn = Boolean(h.completedDates && h.completedDates[d.iso]);
                    return `<button type="button" class="los-day-bubble" title="${esc(fmtDateLabel(d.iso))}" data-los-hab-toggle="${esc(h.id)}:${d.iso}" data-on="${isOn}">${esc(d.letter)}</button>`;
                  }).join("")}
                  <button type="button" class="los-icon-act" data-los-del-habit="${esc(h.id)}" aria-label="Eliminar hábito">✕</button>
                </div>
              </div>`;
          }).join("") : `
            <div class="los-panel" style="text-align:center;padding:30px 20px;">
              <div style="font-size:15px;font-weight:800;">Construye tu rutina diaria</div>
              <p style="margin:6px 0 0;font-size:13px;color:var(--los-ink-2);">Agrega arriba tus hábitos diarios (Salud, Personal, Laboral o Finanzas) y márcalos cada día en 1 toque.</p>
            </div>`}
        </div>
      </div>`;
  }

  // ================== 4. VIDA FITNESS — CALENDARIO MENSUAL ==================
  function renderFitCalendarView(ctx) {
    const db = ctx.db;
    const lo = ensureLifeOS(db);
    const today = localDateISO(0);
    const y = ui.calYear;
    const m0 = ui.calMonth;
    const daysInMonth = new Date(y, m0 + 1, 0).getDate();
    const firstDowJs = new Date(y, m0, 1).getDay();
    const leadingBlanks = (firstDowJs + 6) % 7;

    let monthPlanned = 0;
    let monthDone = 0;
    let cellsHtml = "";
    for (let b = 0; b < leadingBlanks; b++) {
      cellsHtml += `<div class="los-cal-cell empty"></div>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toISO(y, m0, d);
      const entry = lo.fitSchedule[iso];
      if (entry) {
        monthPlanned++;
        if (entry.completed) monthDone++;
      }
      const isToday = iso === today;
      const isSel = iso === ui.selectedDate;
      const cls = [
        "los-cal-cell",
        entry ? (entry.completed ? "is-done" : "has-plan") : "",
        isSel ? "is-selected" : ""
      ].filter(Boolean).join(" ");
      cellsHtml += `
        <button type="button" class="${cls}" data-los-cal-day="${iso}">
          <div class="los-cal-day-top">
            <span class="${isToday ? "los-cal-today-num" : ""} tabular">${d}</span>
            ${entry && entry.completed ? `<span style="color:var(--los-fit-emerald);font-size:12px;">✓</span>` : ""}
          </div>
          ${entry
            ? `<span class="los-cal-pill" title="${esc(entry.name)}">${esc(entry.name)}</span><span class="los-cal-dot-mob"></span>`
            : `<span style="font-size:10px;color:var(--los-ink-3);">—</span>`
          }
        </button>`;
    }

    // Panel del día seleccionado
    const selIso = ui.selectedDate;
    const entry = lo.fitSchedule[selIso];
    let dayPanelHtml = "";

    if (!entry) {
      dayPanelHtml = `
        <div class="los-row-between">
          <div>
            <div class="los-eyebrow fit-mint">${esc(fmtLongDate(selIso))}</div>
            <h2 style="margin:4px 0 0;font-size:19px;font-weight:800;">Sin entreno programado este día</h2>
            <p style="margin:4px 0 0;font-size:12.5px;color:var(--los-ink-2);">Elige uno de <strong>tus entrenos propios</strong> para asignarlo a esta fecha, o crea uno nuevo.</p>
          </div>
          <button type="button" class="los-btn-soft" style="border-color:var(--los-fit-forest-border);color:var(--los-fit-mint);" data-nav="fit-workouts">+ Crear nuevo entreno</button>
        </div>
        ${lo.fitTemplates.length ? `
          <div class="los-grid-2" style="gap:10px;">
            ${lo.fitTemplates.map((t) => `
              <div class="los-rec-item">
                <div>
                  <div style="font-weight:800;font-size:13.5px;">${esc(t.name)}</div>
                  <div style="font-size:11.5px;color:var(--los-fit-mint);">${esc((t.groups || []).join(" · ") || "Entreno propio")} · <span style="color:var(--los-ink-2)">${t.items.length} ejercicios</span></div>
                </div>
                <button type="button" class="los-btn-fit" style="padding:7px 13px;font-size:12px;" data-los-assign-tpl="${esc(t.id)}">Programar aquí</button>
              </div>`).join("")}
          </div>` : `
          <div class="los-rec-item" style="justify-content:space-between;">
            <div>
              <div style="font-weight:800;font-size:14px;">Aún no has creado tus entrenos propios</div>
              <div style="font-size:12px;color:var(--los-ink-2);">Define tus grupos musculares y arma tu primera rutina en 1 minuto (sin imágenes, 100% a tu manera).</div>
            </div>
            <button type="button" class="los-btn-fit" data-nav="fit-workouts">Crear mi primer entreno →</button>
          </div>`}`;
    } else {
      let doneUnits = 0;
      let totalUnits = 0;
      let tonnage = 0;
      entry.items.forEach((it) => {
        if (it.type === "cardio") {
          totalUnits++;
          if (it.done) doneUnits++;
        } else {
          (it.sets || []).forEach((s) => {
            totalUnits++;
            if (s.done) {
              doneUnits++;
              if (it.type === "pesas") tonnage += (Number(s.w) || 0) * (Number(s.r) || 0);
            }
          });
        }
      });

      dayPanelHtml = `
        <div class="los-row-between">
          <div>
            <div class="los-row-wrap" style="gap:8px;">
              <span class="los-eyebrow fit-mint">${esc(fmtLongDate(selIso))}</span>
              ${(entry.groups || []).map((g) => `<span class="los-day-tag">${esc(g)}</span>`).join("")}
            </div>
            <h2 style="margin:6px 0 0;font-size:21px;font-weight:800;">${esc(entry.name)}</h2>
          </div>
          <div class="los-row-wrap" style="gap:8px;">
            ${lo.fitTemplates.length ? `
              <select id="los-sel-swap-tpl" class="los-input-pill fit-inp" style="font-size:12px;padding:7px 10px;">
                <option value="">Cambiar por otro entreno...</option>
                ${lo.fitTemplates.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("")}
              </select>` : ""}
            <button type="button" class="los-btn-soft" data-los-clear-day="${selIso}">Quitar de este día</button>
          </div>
        </div>

        <div class="los-row-between los-fit-strip">
          <div class="los-row-wrap" style="gap:20px;">
            <div>
              <div style="font-size:10px;text-transform:uppercase;color:var(--los-fit-mint);font-weight:800;">Progreso</div>
              <div style="font-size:17px;font-weight:800;" class="tabular">${doneUnits} / ${totalUnits}</div>
            </div>
            ${tonnage > 0 || entry.items.some((x) => x.type === "pesas") ? `
              <div>
                <div style="font-size:10px;text-transform:uppercase;color:var(--los-fit-mint);font-weight:800;">Tonelaje</div>
                <div style="font-size:17px;font-weight:800;color:var(--los-fit-emerald);" class="tabular">${Math.round(tonnage).toLocaleString("es-CO")} kg</div>
              </div>` : ""}
          </div>
          <div class="los-row-wrap" style="gap:8px;">
            <span id="los-rest-clock" class="los-rest-pill tabular">${fmtTime(ui.restLeft)}</span>
            <button type="button" class="los-btn-soft" style="padding:4px 10px;font-size:11px;" data-los-rest="60">60s</button>
            <button type="button" class="los-btn-soft" style="padding:4px 10px;font-size:11px;" data-los-rest="90">90s</button>
            <button type="button" class="los-btn-soft" style="padding:4px 10px;font-size:11px;" data-los-rest="120">120s</button>
          </div>
        </div>

        <div class="los-stack-md">
          ${entry.items.map((it, iIdx) => {
            if (it.type === "cardio") {
              return `
                <div class="los-activity-card">
                  <h3 style="margin:0;font-size:16px;font-weight:800;">${esc(it.name)}</h3>
                  <div class="los-cardio-grid">
                    <div>
                      <div class="los-field-lbl" style="margin-bottom:5px;">Duración (min)</div>
                      <div class="los-stepper">
                        <button type="button" class="los-step-btn" data-los-c-step="${iIdx}:-5">−</button>
                        <span class="los-step-val tabular">${it.mins} min</span>
                        <button type="button" class="los-step-btn" data-los-c-step="${iIdx}:5">+</button>
                      </div>
                    </div>
                    <div>
                      <div class="los-field-lbl" style="margin-bottom:4px;">Meta</div>
                      <div style="font-weight:700;">${esc(it.meta || "Ritmo libre")}</div>
                    </div>
                    <div>
                      <div class="los-field-lbl" style="margin-bottom:5px;">Estado</div>
                      <button type="button" class="los-set-check-btn" style="min-width:110px;" data-los-c-done="${iIdx}" data-done="${Boolean(it.done)}">${it.done ? "✓ Hecho" : "Marcar ✓"}</button>
                    </div>
                  </div>
                </div>`;
            }
            if (it.type === "corporal") {
              return `
                <div class="los-activity-card">
                  <div class="los-row-between">
                    <h3 style="margin:0;font-size:16px;font-weight:800;">${esc(it.name)}</h3>
                    <button type="button" class="los-btn-soft" style="border-color:var(--los-fit-forest-border);color:var(--los-fit-mint);" data-los-add-set="${iIdx}">+ Serie</button>
                  </div>
                  <div class="los-stack-sm">
                    <div class="los-set-headers cols-3"><span>Serie</span><span>Repeticiones</span><span style="text-align:center;">Estado</span></div>
                    ${(it.sets || []).map((s, sIdx) => `
                      <div class="los-set-row cols-3 ${s.done ? "done-set" : ""}">
                        <div><div class="los-mob-only-lbl">Serie</div><strong class="tabular">#${sIdx + 1}</strong></div>
                        <div><div class="los-mob-only-lbl">Repeticiones</div><div class="los-stepper"><button type="button" class="los-step-btn" data-los-cal-step="${iIdx}:${sIdx}:r:-1">−</button><span class="los-step-val tabular">${s.r}</span><button type="button" class="los-step-btn" data-los-cal-step="${iIdx}:${sIdx}:r:1">+</button></div></div>
                        <div><div class="los-mob-only-lbl">Estado</div><button type="button" class="los-set-check-btn" data-los-cal-done="${iIdx}:${sIdx}" data-done="${Boolean(s.done)}">${s.done ? "✓ Lista" : "Marcar"}</button></div>
                      </div>`).join("")}
                  </div>
                </div>`;
            }
            return `
              <div class="los-activity-card">
                <div class="los-row-between">
                  <h3 style="margin:0;font-size:16px;font-weight:800;">${esc(it.name)}</h3>
                  <button type="button" class="los-btn-soft" style="border-color:var(--los-fit-forest-border);color:var(--los-fit-mint);" data-los-add-set="${iIdx}">+ Serie</button>
                </div>
                <div class="los-stack-sm">
                  <div class="los-set-headers"><span>Serie</span><span>Peso (kg)</span><span>Repeticiones</span><span style="text-align:center;">Estado</span></div>
                  ${(it.sets || []).map((s, sIdx) => `
                    <div class="los-set-row ${s.done ? "done-set" : ""}">
                      <div><div class="los-mob-only-lbl">Serie</div><strong class="tabular">#${sIdx + 1}</strong></div>
                      <div><div class="los-mob-only-lbl">Peso (kg)</div><div class="los-stepper"><button type="button" class="los-step-btn" data-los-cal-step="${iIdx}:${sIdx}:w:-2.5">−</button><span class="los-step-val tabular">${s.w} kg</span><button type="button" class="los-step-btn" data-los-cal-step="${iIdx}:${sIdx}:w:2.5">+</button></div></div>
                      <div><div class="los-mob-only-lbl">Repeticiones</div><div class="los-stepper"><button type="button" class="los-step-btn" data-los-cal-step="${iIdx}:${sIdx}:r:-1">−</button><span class="los-step-val tabular">${s.r}</span><button type="button" class="los-step-btn" data-los-cal-step="${iIdx}:${sIdx}:r:1">+</button></div></div>
                      <div><div class="los-mob-only-lbl">Estado</div><button type="button" class="los-set-check-btn" data-los-cal-done="${iIdx}:${sIdx}" data-done="${Boolean(s.done)}">${s.done ? "✓ Lista" : "Marcar"}</button></div>
                    </div>`).join("")}
                </div>
              </div>`;
          }).join("")}
        </div>

        <div class="los-row-between" style="padding-top:4px;">
          <span style="font-size:12px;color:var(--los-ink-2);">Al completar, el día se ilumina en verde esmeralda en tu calendario mensual.</span>
          <button type="button" class="los-btn-fit" data-los-toggle-day-complete="${selIso}">
            ${entry.completed ? "✓ Día Completado (Desmarcar)" : "✓ Marcar Entreno Completado"}
          </button>
        </div>`;
    }

    return `
      <div class="los-wrap los-stack-lg">
        <div class="los-hero fit-hero">
          <div class="los-row-between" style="align-items:center;">
            <div>
              <div class="los-eyebrow fit-mint">Vida Fitness · Salvia Botánico</div>
              <h1 class="los-display">Calendario de Entrenos</h1>
              <p class="los-subtitle">Visualiza todo tu mes, toca cualquier día para programar uno de <strong>tus entrenos propios</strong> y registra tus sesiones.</p>
            </div>
            <div class="los-row-wrap" style="gap:16px;">
              <div class="los-fit-kpi-box">
                <div style="font-size:10px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:var(--los-fit-mint);">Este Mes</div>
                <div style="font-size:20px;font-weight:800;color:var(--los-fit-emerald);" class="tabular">${monthDone} / ${monthPlanned}</div>
              </div>
              <button type="button" class="los-btn-fit" data-nav="fit-workouts">+ Crear / Editar Mis Entrenos</button>
            </div>
          </div>
        </div>

        <div class="los-panel-fit los-stack-md">
          <div class="los-row-between">
            <div class="los-row-wrap" style="gap:10px;">
              <button type="button" class="los-btn-soft" data-los-cal-nav="prev" aria-label="Mes anterior">◀</button>
              <h2 style="margin:0;font-size:19px;font-weight:800;text-transform:capitalize;min-width:170px;text-align:center;">${esc(MONTHS_FULL[m0])} ${y}</h2>
              <button type="button" class="los-btn-soft" data-los-cal-nav="next" aria-label="Mes siguiente">▶</button>
              <button type="button" class="los-btn-soft" style="border-color:var(--los-fit-forest-border);color:var(--los-fit-mint);" data-los-cal-nav="today">Hoy</button>
            </div>
            <div class="los-row-wrap" style="font-size:11.5px;color:var(--los-ink-2);gap:14px;">
              <span class="los-row-wrap" style="gap:5px;"><span class="los-dot" style="background:var(--los-fit-forest-border)"></span>Programado</span>
              <span class="los-row-wrap" style="gap:5px;"><span class="los-dot" style="background:var(--los-fit-emerald)"></span>Completado ✓</span>
              <span class="los-row-wrap" style="gap:5px;"><span class="los-dot" style="background:var(--los-fit-mint)"></span>Hoy</span>
            </div>
          </div>

          <div class="los-cal-weekdays">
            <span>Lun</span><span>Mar</span><span>Mié</span><span>Jue</span><span>Vie</span><span>Sáb</span><span>Dom</span>
          </div>
          <div class="los-cal-grid">${cellsHtml}</div>
        </div>

        <div class="los-panel-fit los-stack-md">${dayPanelHtml}</div>
      </div>`;
  }

  // ================== 5. VIDA FITNESS — MIS ENTRENOS Y GRUPOS ==================
  function renderFitWorkoutsView(ctx) {
    const db = ctx.db;
    const lo = ensureLifeOS(db);
    const wkBtns = [
      { d: 1, l: "L" }, { d: 2, l: "M" }, { d: 3, l: "X" },
      { d: 4, l: "J" }, { d: 5, l: "V" }, { d: 6, l: "S" }, { d: 0, l: "D" }
    ];

    return `
      <div class="los-wrap los-stack-lg">
        <div class="los-hero fit-hero">
          <div class="los-row-between">
            <div>
              <div class="los-eyebrow fit-mint">100 % Personalizable · Sin Imágenes</div>
              <h1 class="los-display">Mis Entrenos y Grupos</h1>
              <p class="los-subtitle">Crea tus propios grupos musculares y tus propios entrenos. Luego prográmalos en días puntuales o repite días de la semana en todo el mes.</p>
            </div>
            <button type="button" class="los-btn-fit" data-nav="fit-calendar">← Ver Calendario del Mes</button>
          </div>
        </div>

        <!-- Paso 1: Tus Grupos Musculares / Enfoques Propios -->
        <div class="los-panel-fit los-stack-sm">
          <div class="los-row-between">
            <div>
              <div class="los-eyebrow fit-mint">Paso 1 · Tus Grupos o Categorías</div>
              <h2 style="margin:3px 0 0;font-size:16px;font-weight:800;">Grupos musculares / enfoques que tú trabajas</h2>
            </div>
            <form id="los-form-new-group" class="los-row-wrap" style="gap:8px;">
              <input id="los-inp-new-group" class="los-input-pill fit-inp" style="min-width:190px;" type="text" placeholder="Ej: Glúteo, Natación, Boxeo..." required />
              <button type="submit" class="los-btn-fit" style="padding:8px 14px;">+ Crear grupo</button>
            </form>
          </div>
          <div class="los-row-wrap" style="margin-top:4px;">
            ${lo.fitGroups.length ? lo.fitGroups.map((g) => `
              <span class="los-day-tag" style="display:inline-flex;align-items:center;gap:6px;padding:5px 11px;font-size:12px;">
                <span>${esc(g)}</span>
                <button type="button" style="border:none;background:transparent;color:var(--los-fit-mint);cursor:pointer;font-weight:800;padding:0;" data-los-del-group="${esc(g)}" title="Eliminar grupo">×</button>
              </span>`).join("") : `<span style="font-size:12px;color:var(--los-ink-3);">Sin grupos aún. Crea arriba el primero.</span>`}
          </div>
        </div>

        <!-- Paso 2: Entrenos Creados + Constructor -->
        <div class="los-grid-asym">
          <div class="los-stack-md">
            <div class="los-row-between">
              <h2 style="margin:0;font-size:17px;font-weight:800;">Tus Entrenos Creados</h2>
              <span style="font-size:12px;color:var(--los-fit-mint);font-weight:700;">${lo.fitTemplates.length} entrenos creados</span>
            </div>
            <div class="los-stack-md">
              ${lo.fitTemplates.length ? lo.fitTemplates.map((t) => {
                const picked = ui.repeatDaysByTpl[t.id] || [];
                return `
                  <div class="los-panel-fit los-stack-md">
                    <div class="los-row-between">
                      <div>
                        <div class="los-row-wrap" style="gap:6px;">
                          ${(t.groups || []).map((g) => `<span class="los-day-tag">${esc(g)}</span>`).join("")}
                        </div>
                        <h3 style="margin:6px 0 0;font-size:17px;font-weight:800;">${esc(t.name)}</h3>
                      </div>
                      <button type="button" class="los-icon-act" data-los-del-tpl="${esc(t.id)}" title="Eliminar entreno">✕</button>
                    </div>

                    <div class="los-stack-sm">
                      ${(t.items || []).map((it) => `
                        <div class="los-ex-summary los-stack-sm">
                          <strong style="font-size:13.5px;">${esc(it.name)}</strong>
                          <div class="los-ex-meta-grid">
                            ${it.type === "cardio"
                              ? `<div class="los-ex-meta-box"><div class="los-ex-meta-sub">Tipo</div><div class="los-ex-meta-val">Tiempo</div></div>
                                 <div class="los-ex-meta-box"><div class="los-ex-meta-sub">Duración</div><div class="los-ex-meta-val tabular">${it.mins} min</div></div>
                                 <div class="los-ex-meta-box"><div class="los-ex-meta-sub">Meta</div><div class="los-ex-meta-val">${esc(it.meta || "Libre")}</div></div>`
                              : it.type === "corporal"
                                ? `<div class="los-ex-meta-box"><div class="los-ex-meta-sub">Tipo</div><div class="los-ex-meta-val">Corporal</div></div>
                                   <div class="los-ex-meta-box"><div class="los-ex-meta-sub">Series</div><div class="los-ex-meta-val tabular">${(it.sets || []).length}</div></div>
                                   <div class="los-ex-meta-box"><div class="los-ex-meta-sub">Repeticiones</div><div class="los-ex-meta-val tabular">${it.sets?.[0]?.r ?? 12}</div></div>`
                                : `<div class="los-ex-meta-box"><div class="los-ex-meta-sub">Series</div><div class="los-ex-meta-val tabular">${(it.sets || []).length}</div></div>
                                   <div class="los-ex-meta-box"><div class="los-ex-meta-sub">Peso</div><div class="los-ex-meta-val tabular">${it.sets?.[0]?.w ?? 0} kg</div></div>
                                   <div class="los-ex-meta-box"><div class="los-ex-meta-sub">Repeticiones</div><div class="los-ex-meta-val tabular">${it.sets?.[0]?.r ?? 10}</div></div>`}
                          </div>
                        </div>`).join("")}
                    </div>

                    <div class="los-fit-repeat-box los-stack-sm">
                      <div style="font-size:11px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:var(--los-fit-mint);">Programar en el calendario de ${esc(MONTHS_FULL[ui.calMonth])}</div>
                      <div class="los-row-between">
                        <div class="los-row-wrap" style="gap:5px;">
                          ${wkBtns.map((w) => {
                            const on = picked.includes(w.d);
                            return `<button type="button" class="los-day-bubble ${on ? "fit-on" : ""}" style="width:28px;height:28px;" data-los-pick-repeat="${esc(t.id)}:${w.d}">${w.l}</button>`;
                          }).join("")}
                        </div>
                        <button type="button" class="los-btn-fit" style="padding:6px 14px;font-size:11.5px;" data-los-apply-month="${esc(t.id)}">Aplicar al mes →</button>
                      </div>
                    </div>
                  </div>`;
              }).join("") : `
                <div class="los-panel-fit" style="text-align:center;padding:28px 20px;">
                  <div style="font-size:15px;font-weight:800;">Crea tu primer entreno a tu medida</div>
                  <p style="margin:6px 0 0;font-size:12.5px;color:var(--los-ink-2);">Usa el formulario de la derecha para definir nombre, grupos y ejercicios. Después podrás aplicarlo a cualquier día o semana del mes en 1 toque.</p>
                </div>`}
            </div>
          </div>

          <!-- Constructor de Nuevo Entreno Propio -->
          <div class="los-panel-fit-soft los-stack-md">
            <div>
              <div class="los-eyebrow fit-em">Paso 2 · Nuevo Entreno</div>
              <h2 style="margin:4px 0 0;font-size:17px;font-weight:800;">Crear un entreno propio</h2>
              <p style="margin:4px 0 0;font-size:12px;color:var(--los-ink-2);">Ponle el nombre que tú usas, selecciona tus grupos y agrega tus ejercicios (o toma alguna sugerencia opcional).</p>
            </div>

            <form id="los-form-new-template" class="los-stack-md">
              <div class="los-field-group">
                <label class="los-field-lbl" for="los-tpl-name">Nombre del entreno</label>
                <input id="los-tpl-name" class="los-input-pill fit-inp" type="text" value="${esc(ui.draftName)}" placeholder="Ej: Pecho y Tríceps, Pierna Pesada, Cardio 5K..." required />
              </div>

              <div class="los-field-group">
                <span class="los-field-lbl">Grupos que trabaja este entreno (toca para elegir)</span>
                <div class="los-row-wrap">
                  ${lo.fitGroups.map((g) => {
                    const on = ui.draftGroups.includes(g);
                    return `<button type="button" class="los-btn-soft fit-choice" data-los-toggle-draft-group="${esc(g)}" data-active="${on}">${on ? "✓ " : "+ "}${esc(g)}</button>`;
                  }).join("")}
                </div>
              </div>

              <div class="los-fit-builder-box los-stack-sm">
                <div class="los-row-between">
                  <span style="font-size:11.5px;font-weight:800;color:var(--los-fit-mint);">EJERCICIOS DEL ENTRENO</span>
                  <div class="los-row-wrap" style="gap:4px;">
                    <button type="button" class="los-btn-soft fit-choice-bright" style="padding:3px 9px;font-size:11px;" data-los-draft-type="pesas" data-active="${ui.draftType === "pesas"}">Pesas</button>
                    <button type="button" class="los-btn-soft fit-choice-bright" style="padding:3px 9px;font-size:11px;" data-los-draft-type="corporal" data-active="${ui.draftType === "corporal"}">Corporal</button>
                    <button type="button" class="los-btn-soft fit-choice-bright" style="padding:3px 9px;font-size:11px;" data-los-draft-type="cardio" data-active="${ui.draftType === "cardio"}">Tiempo</button>
                  </div>
                </div>

                <div class="los-field-group">
                  <label class="los-field-lbl" for="los-draft-ex-name">Ejercicio o actividad</label>
                  <input id="los-draft-ex-name" class="los-input-pill fit-inp" type="text" placeholder="Ej: Press Banca, Sentadilla, Trote..." />
                </div>

                ${ui.draftType === "pesas" ? `
                  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
                    <div class="los-field-group"><label class="los-field-lbl" for="los-draft-p-sets">Series</label><input id="los-draft-p-sets" class="los-input-pill fit-inp tabular" type="number" min="1" max="12" value="3" /></div>
                    <div class="los-field-group"><label class="los-field-lbl" for="los-draft-p-w">Peso (kg)</label><input id="los-draft-p-w" class="los-input-pill fit-inp tabular" type="number" step="0.5" min="0" value="40" /></div>
                    <div class="los-field-group"><label class="los-field-lbl" for="los-draft-p-r">Repeticiones</label><input id="los-draft-p-r" class="los-input-pill fit-inp tabular" type="number" min="1" max="50" value="10" /></div>
                  </div>` : ui.draftType === "corporal" ? `
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                    <div class="los-field-group"><label class="los-field-lbl" for="los-draft-c-sets">Series</label><input id="los-draft-c-sets" class="los-input-pill fit-inp tabular" type="number" min="1" max="12" value="3" /></div>
                    <div class="los-field-group"><label class="los-field-lbl" for="los-draft-c-r">Repeticiones</label><input id="los-draft-c-r" class="los-input-pill fit-inp tabular" type="number" min="1" max="100" value="15" /></div>
                  </div>` : `
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                    <div class="los-field-group"><label class="los-field-lbl" for="los-draft-k-mins">Duración (min)</label><input id="los-draft-k-mins" class="los-input-pill fit-inp tabular" type="number" min="1" max="240" value="30" /></div>
                    <div class="los-field-group"><label class="los-field-lbl" for="los-draft-k-meta">Meta / Distancia</label><input id="los-draft-k-meta" class="los-input-pill fit-inp" type="text" placeholder="Ej: 5 km" /></div>
                  </div>`}

                <button id="los-btn-add-draft-ex" type="button" class="los-btn-soft" style="border-color:var(--los-fit-emerald);color:var(--los-fit-mint);align-self:flex-start;">+ Añadir ejercicio al entreno</button>

                <div class="los-stack-sm">
                  ${ui.draftItems.length ? ui.draftItems.map((it, idx) => `
                    <div class="los-rec-item" style="padding:8px 12px;">
                      <span style="font-size:12.5px;font-weight:700;">${esc(it.name)} · <span style="color:var(--los-fit-mint)">${it.type === "cardio" ? `${it.mins} min` : it.type === "corporal" ? `${it.sets.length}×${it.sets[0].r}` : `${it.sets.length}×${it.sets[0].r} · ${it.sets[0].w} kg`}</span></span>
                      <button type="button" class="los-icon-act" data-los-del-draft-ex="${idx}">✕</button>
                    </div>`).join("") : `<div style="font-size:11.5px;color:var(--los-ink-3);">Agrega al menos 1 ejercicio arriba para guardar tu entreno.</div>`}
                </div>
              </div>

              <details class="los-ideas-details">
                <summary style="font-size:12px;font-weight:700;color:var(--los-fit-mint);cursor:pointer;">Ideas opcionales de ejercicios (no obligatorios)</summary>
                <div class="los-stack-sm" style="margin-top:10px;">
                  ${IDEAS_OPTIONAL.map((idea) => `
                    <div class="los-rec-item" style="padding:8px 11px;">
                      <span style="font-size:12px;"><strong>${esc(idea.name)}</strong> <span style="color:var(--los-ink-2)">(${idea.type === "cardio" ? `${idea.mins} min` : `${idea.sets}×${idea.r}`})</span></span>
                      <button type="button" class="los-btn-soft" style="padding:3px 9px;font-size:11px;color:var(--los-fit-mint);border-color:var(--los-fit-emerald);" data-los-add-idea="${esc(idea.name)}">+ Usar</button>
                    </div>`).join("")}
                </div>
              </details>

              <button type="submit" class="los-btn-fit" style="width:100%;">Guardar Mi Entreno</button>
            </form>
          </div>
        </div>
      </div>`;
  }

  // ================== EVENTOS DELEGADOS (100% CSP-SAFE) ==================
  function bindViewEvents(mainEl, ctx) {
    lastCtx = ctx;
    const db = ctx.db;
    const lo = ensureLifeOS(db);

    // 1. Formularios
    const formTask = mainEl.querySelector("#los-form-task");
    if (formTask) {
      formTask.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const titleEl = mainEl.querySelector("#los-inp-task");
        const notesEl = mainEl.querySelector("#los-inp-notes");
        const areaEl = mainEl.querySelector("#los-inp-area");
        const dateEl = mainEl.querySelector("#los-inp-date");
        const prioEl = mainEl.querySelector("#los-inp-priority");
        const title = String(titleEl?.value || "").trim();
        if (!title) return;
        const notes = String(notesEl?.value || "").trim();
        const rawDate = String(dateEl?.value || "").trim();
        const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : "";
        const D = window.MisGastosData;
        const id = D && typeof D.allocId === "function" ? D.allocId(db) : Date.now();
        lo.tasks.push({
          id,
          title,
          notes,
          area: areaEl?.value === "personal" ? "personal" : "laboral",
          date,
          priority: ["alta", "media", "baja"].includes(prioEl?.value) ? prioEl.value : "media",
          done: false
        });
        ui.taskComposerOpen = false;
        if (!date) ui.taskMode = "planner";
        ctx.persist();
        ctx.showToast("Tarea guardada");
        ctx.renderAll();
      });
    }

    const importTasksInp = mainEl.querySelector("#los-import-tasks-input");
    if (importTasksInp) {
      importTasksInp.addEventListener("change", async (ev) => {
        const file = ev.target.files?.[0];
        if (!file) return;
        try {
          const fname = String(file.name || "");
          let imported = [];
          if (fname.toLowerCase().endsWith(".xlsx")) {
            const buf = await file.arrayBuffer();
            imported = await parseTasksFromXlsx(buf);
          } else {
            const txt = await file.text();
            imported = parseTasksFromCsv(txt);
          }
          if (!imported.length) {
            ctx.showToast("No se encontraron tareas válidas en el archivo");
            ev.target.value = "";
            return;
          }
          const existingKeys = new Set(
            lo.tasks.map((t) => `${t.area}|${String(t.title || "").trim().toLowerCase()}`)
          );
          const D = window.MisGastosData;
          let added = 0;
          let skipped = 0;
          imported.forEach((it) => {
            const key = `${it.area}|${it.title.toLowerCase()}`;
            if (existingKeys.has(key)) {
              skipped++;
              return;
            }
            existingKeys.add(key);
            const id = D && typeof D.allocId === "function" ? D.allocId(db) : (Date.now() + added);
            lo.tasks.push({
              id,
              title: it.title,
              notes: it.notes || "",
              area: it.area,
              date: it.date || "",
              priority: it.priority || "media",
              done: Boolean(it.done)
            });
            added++;
          });
          if (added > 0) {
            ui.taskMode = "planner";
            ui.plannerFilter = "all";
            ctx.persist();
            const extra = skipped > 0 ? ` (${skipped} ya existían)` : "";
            ctx.showToast(`✓ ${added} ${added === 1 ? "tarea importada" : "tareas importadas"} de ${fname}${extra}`);
            ctx.renderAll();
          } else {
            ctx.showToast(`Todas las tareas de ${fname} ya estaban cargadas`);
          }
        } catch (err) {
          ctx.showToast(err?.message || "No se pudo leer el archivo Excel/CSV");
        }
        ev.target.value = "";
      });
    }

    const plannerSearchInp = mainEl.querySelector("#los-inp-planner-search");
    if (plannerSearchInp) {
      plannerSearchInp.addEventListener("input", (e) => {
        ui.plannerSearch = e.target.value;
        const pos = e.target.selectionStart;
        ctx.renderAll();
        const next = document.getElementById("los-inp-planner-search");
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      });
    }

    const formHabit = mainEl.querySelector("#los-form-habit");
    if (formHabit) {
      formHabit.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const nameEl = mainEl.querySelector("#los-inp-habit");
        const catEl = mainEl.querySelector("#los-inp-habit-cat");
        const name = String(nameEl?.value || "").trim();
        if (!name) return;
        lo.habits.push({
          id: `hab_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          name,
          cat: catEl?.value || "Personal",
          completedDates: {}
        });
        ctx.persist();
        ctx.showToast("Hábito agregado");
        ctx.renderAll();
      });
    }

    const formNewGroup = mainEl.querySelector("#los-form-new-group");
    if (formNewGroup) {
      formNewGroup.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const inp = mainEl.querySelector("#los-inp-new-group");
        const val = String(inp?.value || "").trim();
        if (!val) return;
        if (!lo.fitGroups.some((g) => g.toLowerCase() === val.toLowerCase())) {
          lo.fitGroups.push(val);
          ctx.persist();
          ctx.showToast(`Grupo "${val}" creado`);
        } else {
          ctx.showToast("Ese grupo ya existe");
        }
        ctx.renderAll();
      });
    }

    const tplNameInp = mainEl.querySelector("#los-tpl-name");
    if (tplNameInp) {
      tplNameInp.addEventListener("input", (e) => {
        ui.draftName = e.target.value;
      });
    }

    const btnAddDraftEx = mainEl.querySelector("#los-btn-add-draft-ex");
    if (btnAddDraftEx) {
      btnAddDraftEx.addEventListener("click", () => {
        const nameEl = mainEl.querySelector("#los-draft-ex-name");
        const name = String(nameEl?.value || "").trim();
        if (!name) {
          ctx.showToast("Escribe el nombre del ejercicio");
          if (nameEl) nameEl.focus();
          return;
        }
        if (ui.draftType === "cardio") {
          const mins = Math.max(1, Number(mainEl.querySelector("#los-draft-k-mins")?.value || 30));
          const meta = String(mainEl.querySelector("#los-draft-k-meta")?.value || "").trim();
          ui.draftItems.push({ type: "cardio", name, mins, meta, done: false });
        } else if (ui.draftType === "corporal") {
          const sets = Math.max(1, Math.min(12, Number(mainEl.querySelector("#los-draft-c-sets")?.value || 3)));
          const r = Math.max(1, Number(mainEl.querySelector("#los-draft-c-r")?.value || 15));
          ui.draftItems.push({ type: "corporal", name, sets: Array.from({ length: sets }, () => ({ r, done: false })) });
        } else {
          const sets = Math.max(1, Math.min(12, Number(mainEl.querySelector("#los-draft-p-sets")?.value || 3)));
          const w = Math.max(0, Number(mainEl.querySelector("#los-draft-p-w")?.value || 0));
          const r = Math.max(1, Number(mainEl.querySelector("#los-draft-p-r")?.value || 10));
          ui.draftItems.push({ type: "pesas", name, sets: Array.from({ length: sets }, () => ({ w, r, done: false })) });
        }
        ctx.renderAll();
      });
    }

    const formNewTpl = mainEl.querySelector("#los-form-new-template");
    if (formNewTpl) {
      formNewTpl.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const name = String(mainEl.querySelector("#los-tpl-name")?.value || ui.draftName || "").trim();
        if (!name) return;
        // Si escribió un ejercicio sin pulsar "+", lo añadimos automáticamente para cero fricción
        const pendingEx = String(mainEl.querySelector("#los-draft-ex-name")?.value || "").trim();
        if (pendingEx) {
          if (ui.draftType === "cardio") {
            const mins = Math.max(1, Number(mainEl.querySelector("#los-draft-k-mins")?.value || 30));
            const meta = String(mainEl.querySelector("#los-draft-k-meta")?.value || "").trim();
            ui.draftItems.push({ type: "cardio", name: pendingEx, mins, meta, done: false });
          } else if (ui.draftType === "corporal") {
            const sets = Math.max(1, Math.min(12, Number(mainEl.querySelector("#los-draft-c-sets")?.value || 3)));
            const r = Math.max(1, Number(mainEl.querySelector("#los-draft-c-r")?.value || 15));
            ui.draftItems.push({ type: "corporal", name: pendingEx, sets: Array.from({ length: sets }, () => ({ r, done: false })) });
          } else {
            const sets = Math.max(1, Math.min(12, Number(mainEl.querySelector("#los-draft-p-sets")?.value || 3)));
            const w = Math.max(0, Number(mainEl.querySelector("#los-draft-p-w")?.value || 0));
            const r = Math.max(1, Number(mainEl.querySelector("#los-draft-p-r")?.value || 10));
            ui.draftItems.push({ type: "pesas", name: pendingEx, sets: Array.from({ length: sets }, () => ({ w, r, done: false })) });
          }
        }
        if (ui.draftItems.length === 0) {
          ctx.showToast("Añade al menos 1 ejercicio al entreno");
          return;
        }
        lo.fitTemplates.push({
          id: `tpl_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          name,
          groups: ui.draftGroups.length ? [...ui.draftGroups] : (lo.fitGroups[0] ? [lo.fitGroups[0]] : ["General"]),
          items: deepClone(ui.draftItems)
        });
        ui.draftName = "";
        ui.draftItems = [];
        ui.draftGroups = [];
        ctx.persist();
        ctx.showToast(`Entreno "${name}" guardado`);
        ctx.renderAll();
      });
    }

    const swapSel = mainEl.querySelector("#los-sel-swap-tpl");
    if (swapSel) {
      swapSel.addEventListener("change", (e) => {
        const tid = e.target.value;
        if (!tid) return;
        const tpl = lo.fitTemplates.find((t) => t.id === tid);
        if (tpl) {
          lo.fitSchedule[ui.selectedDate] = {
            templateId: tpl.id,
            name: tpl.name,
            groups: [...(tpl.groups || [])],
            completed: false,
            items: deepClone(tpl.items || [])
          };
          ctx.persist();
          ctx.showToast(`Cambiado a "${tpl.name}"`);
          ctx.renderAll();
        }
      });
    }

    // 2. Delegación unificada de clics dentro de #main-view
    if (mainEl.__losClickHandler) {
      mainEl.removeEventListener("click", mainEl.__losClickHandler);
    }
    mainEl.__losClickHandler = (ev) => {
      const target = ev.target;

      // Simulador rápido de día en tarjeta 45 días (Pulso 360°)
      const ccDay = target.closest("[data-los-cc-day]");
      if (ccDay) {
        const val = ccDay.getAttribute("data-los-cc-day");
        ui.ccSimDay = val === "today" ? null : Number(val);
        ctx.renderAll();
        return;
      }

      // Tareas: Tabs, Filtros, Composer, Atrasadas, Área móvil, Check, Enfoque, Mover fecha, Borrar con Deshacer
      const tMode = target.closest("[data-los-task-mode]");
      if (tMode) {
        ui.taskMode = tMode.getAttribute("data-los-task-mode");
        ui.plannerFilter = "all";
        ctx.renderAll();
        return;
      }
      const togComp = target.closest("[data-los-toggle-composer]");
      if (togComp) {
        ui.taskComposerOpen = !ui.taskComposerOpen;
        ctx.renderAll();
        if (ui.taskComposerOpen) {
          const inp = document.getElementById("los-inp-task");
          if (inp) inp.focus();
        }
        return;
      }
      const reschBtn = target.closest("[data-los-reschedule-overdue]");
      if (reschBtn) {
        const today = localDateISO(0);
        let moved = 0;
        lo.tasks.forEach((t) => {
          if (!t.done && Boolean(t.date) && t.date < today) {
            t.date = today;
            moved++;
          }
        });
        if (moved > 0) {
          ctx.persist();
          ctx.showToast(`✓ ${moved} ${moved === 1 ? "tarea movida" : "tareas movidas"} a Hoy`);
          ctx.renderAll();
        }
        return;
      }
      const mobAreaBtn = target.closest("[data-los-mob-area]");
      if (mobAreaBtn) {
        ui.taskMobArea = mobAreaBtn.getAttribute("data-los-mob-area") || "all";
        ctx.renderAll();
        return;
      }
      const pFlt = target.closest("[data-los-plan-filter]");
      if (pFlt) {
        ui.plannerFilter = pFlt.getAttribute("data-los-plan-filter");
        ctx.renderAll();
        return;
      }
      const focusTask = target.closest("[data-los-focus-task]");
      if (focusTask) {
        startPomodoroTimer(ctx, Number(focusTask.getAttribute("data-los-focus-task")));
        const banner = document.getElementById("los-pomo-banner");
        if (banner) banner.scrollIntoView({ behavior: "smooth", block: "nearest" });
        return;
      }
      const togTask = target.closest("[data-los-toggle-task]");
      if (togTask) {
        const id = Number(togTask.getAttribute("data-los-toggle-task"));
        const t = lo.tasks.find((x) => Number(x.id) === id);
        if (t) {
          t.done = !t.done;
          ctx.persist();
          ctx.renderAll();
        }
        return;
      }
      const setDate = target.closest("[data-los-set-date]");
      if (setDate) {
        const [idStr, dest] = setDate.getAttribute("data-los-set-date").split(":");
        const t = lo.tasks.find((x) => Number(x.id) === Number(idStr));
        if (t) {
          t.date = dest === "today" ? localDateISO(0) : localDateISO(1);
          ctx.persist();
          ctx.showToast(dest === "today" ? "Movida a Enfoque Diario (Hoy)" : "Movida para mañana");
          ctx.renderAll();
        }
        return;
      }
      const delTask = target.closest("[data-los-del-task]");
      if (delTask) {
        const id = Number(delTask.getAttribute("data-los-del-task"));
        const idx = lo.tasks.findIndex((x) => Number(x.id) === id);
        if (idx >= 0) {
          const snapshot = deepClone(lo.tasks[idx]);
          lo.tasks.splice(idx, 1);
          if (Number(ui.pomoActiveTaskId) === id) ui.pomoActiveTaskId = null;
          ctx.persist();
          ctx.showUndoToast(`Tarea "${snapshot.title}" eliminada`, () => {
            ensureLifeOS(ctx.db).tasks.splice(Math.min(idx, ensureLifeOS(ctx.db).tasks.length), 0, snapshot);
            ctx.persist();
            ctx.renderAll();
          });
          ctx.renderAll();
        }
        return;
      }

      // Pomodoro: Presets y Controles
      const pomoMode = target.closest("[data-los-pomo-mode]");
      if (pomoMode) {
        clearInterval(ui.pomoTimer);
        ui.pomoTimer = null;
        ui.pomoRunning = false;
        const mins = Number(pomoMode.getAttribute("data-los-pomo-mode") || 25);
        ui.pomoTotal = mins * 60;
        ui.pomoLeft = mins * 60;
        ui.pomoPhaseText = mins === 5 ? "Descanso corto" : `Bloque de ${mins} min`;
        ctx.renderAll();
        return;
      }
      const pomoAct = target.closest("[data-los-pomo-act]");
      if (pomoAct) {
        const act = pomoAct.getAttribute("data-los-pomo-act");
        if (act === "toggle") {
          if (ui.pomoRunning) {
            pausePomodoroTimer();
            ctx.renderAll();
          } else {
            startPomodoroTimer(ctx);
          }
        } else if (act === "reset") {
          clearInterval(ui.pomoTimer);
          ui.pomoTimer = null;
          ui.pomoRunning = false;
          ui.pomoLeft = ui.pomoTotal;
          ui.pomoPhaseText = 'Oprime "Enfoque" en una tarea o inicia libre';
          ctx.renderAll();
        } else if (act === "finish") {
          clearInterval(ui.pomoTimer);
          ui.pomoTimer = null;
          ui.pomoRunning = false;
          ui.pomoLeft = ui.pomoTotal;
          ui.pomoPhaseText = "¡Bloque cerrado!";
          incrementTodayPomodoro(db);
          ctx.persist();
          ctx.showToast("✓ Bloque Pomodoro registrado");
          ctx.renderAll();
        }
        return;
      }

      // Hábitos: Toggle fecha, Gráfico interactivo, Borrar con Deshacer
      const habTog = target.closest("[data-los-hab-toggle]");
      if (habTog) {
        const raw = habTog.getAttribute("data-los-hab-toggle");
        const sepIdx = raw.lastIndexOf(":");
        const hid = raw.slice(0, sepIdx);
        const iso = raw.slice(sepIdx + 1);
        const h = lo.habits.find((x) => x.id === hid);
        if (h) {
          if (!h.completedDates) h.completedDates = {};
          if (h.completedDates[iso]) delete h.completedDates[iso];
          else h.completedDates[iso] = true;
          ctx.persist();
          ctx.renderAll();
        }
        return;
      }
      const delHab = target.closest("[data-los-del-habit]");
      if (delHab) {
        const hid = delHab.getAttribute("data-los-del-habit");
        const idx = lo.habits.findIndex((x) => x.id === hid);
        if (idx >= 0) {
          const snapshot = deepClone(lo.habits[idx]);
          lo.habits.splice(idx, 1);
          ctx.persist();
          ctx.showUndoToast(`Hábito "${snapshot.name}" eliminado`, () => {
            ensureLifeOS(ctx.db).habits.splice(Math.min(idx, ensureLifeOS(ctx.db).habits.length), 0, snapshot);
            ctx.persist();
            ctx.renderAll();
          });
          ctx.renderAll();
        }
        return;
      }
      const chartDay = target.closest("[data-los-chart-day]");
      if (chartDay) {
        const [lbl, pct] = chartDay.getAttribute("data-los-chart-day").split(":");
        ui.habitChartLabel = `${lbl}: ${pct}% cumplidos`;
        const el = document.getElementById("los-chart-hover-label");
        if (el) el.textContent = ui.habitChartLabel;
        return;
      }

      // Fitness Calendario Mensual
      const calNav = target.closest("[data-los-cal-nav]");
      if (calNav) {
        const dir = calNav.getAttribute("data-los-cal-nav");
        if (dir === "prev") {
          ui.calMonth--;
          if (ui.calMonth < 0) { ui.calMonth = 11; ui.calYear--; }
        } else if (dir === "next") {
          ui.calMonth++;
          if (ui.calMonth > 11) { ui.calMonth = 0; ui.calYear++; }
        } else if (dir === "today") {
          const n = new Date();
          ui.calYear = n.getFullYear();
          ui.calMonth = n.getMonth();
          ui.selectedDate = localDateISO(0);
        }
        ctx.renderAll();
        return;
      }
      const calDay = target.closest("[data-los-cal-day]");
      if (calDay) {
        ui.selectedDate = calDay.getAttribute("data-los-cal-day");
        ctx.renderAll();
        return;
      }
      const assignTpl = target.closest("[data-los-assign-tpl]");
      if (assignTpl) {
        const tid = assignTpl.getAttribute("data-los-assign-tpl");
        const tpl = lo.fitTemplates.find((t) => t.id === tid);
        if (tpl) {
          lo.fitSchedule[ui.selectedDate] = {
            templateId: tpl.id,
            name: tpl.name,
            groups: [...(tpl.groups || [])],
            completed: false,
            items: deepClone(tpl.items || [])
          };
          ctx.persist();
          ctx.showToast(`"${tpl.name}" programado`);
          ctx.renderAll();
        }
        return;
      }
      const clearDay = target.closest("[data-los-clear-day]");
      if (clearDay) {
        const iso = clearDay.getAttribute("data-los-clear-day");
        const snapshot = lo.fitSchedule[iso] ? deepClone(lo.fitSchedule[iso]) : null;
        if (snapshot) {
          delete lo.fitSchedule[iso];
          ctx.persist();
          ctx.showUndoToast(`Entreno "${snapshot.name}" quitado del día`, () => {
            ensureLifeOS(ctx.db).fitSchedule[iso] = snapshot;
            ctx.persist();
            ctx.renderAll();
          });
          ctx.renderAll();
        }
        return;
      }
      const togComplete = target.closest("[data-los-toggle-day-complete]");
      if (togComplete) {
        const iso = togComplete.getAttribute("data-los-toggle-day-complete");
        const entry = lo.fitSchedule[iso];
        if (entry) {
          entry.completed = !entry.completed;
          ctx.persist();
          ctx.showToast(entry.completed ? "✓ Entreno completado" : "Entreno marcado como pendiente");
          ctx.renderAll();
        }
        return;
      }
      const calStep = target.closest("[data-los-cal-step]");
      if (calStep) {
        const [iIdx, sIdx, key, delta] = calStep.getAttribute("data-los-cal-step").split(":");
        const entry = lo.fitSchedule[ui.selectedDate];
        const s = entry?.items?.[Number(iIdx)]?.sets?.[Number(sIdx)];
        if (s) {
          s[key] = Math.max(key === "r" ? 1 : 0, Number((Number(s[key] || 0) + Number(delta)).toFixed(1)));
          ctx.persist();
          ctx.renderAll();
        }
        return;
      }
      const calDone = target.closest("[data-los-cal-done]");
      if (calDone) {
        const [iIdx, sIdx] = calDone.getAttribute("data-los-cal-done").split(":");
        const entry = lo.fitSchedule[ui.selectedDate];
        const s = entry?.items?.[Number(iIdx)]?.sets?.[Number(sIdx)];
        if (s) {
          s.done = !s.done;
          if (s.done) startRestTimer(90);
          ctx.persist();
          ctx.renderAll();
        }
        return;
      }
      const addSet = target.closest("[data-los-add-set]");
      if (addSet) {
        const it = lo.fitSchedule[ui.selectedDate]?.items?.[Number(addSet.getAttribute("data-los-add-set"))];
        if (it && Array.isArray(it.sets)) {
          const last = it.sets[it.sets.length - 1] || { w: 20, r: 10 };
          it.sets.push(it.type === "pesas" ? { w: last.w, r: last.r, done: false } : { r: last.r, done: false });
          ctx.persist();
          ctx.renderAll();
        }
        return;
      }
      const cStep = target.closest("[data-los-c-step]");
      if (cStep) {
        const [iIdx, delta] = cStep.getAttribute("data-los-c-step").split(":");
        const it = lo.fitSchedule[ui.selectedDate]?.items?.[Number(iIdx)];
        if (it) {
          it.mins = Math.max(5, (Number(it.mins) || 0) + Number(delta));
          ctx.persist();
          ctx.renderAll();
        }
        return;
      }
      const cDone = target.closest("[data-los-c-done]");
      if (cDone) {
        const it = lo.fitSchedule[ui.selectedDate]?.items?.[Number(cDone.getAttribute("data-los-c-done"))];
        if (it) {
          it.done = !it.done;
          ctx.persist();
          ctx.renderAll();
        }
        return;
      }
      const restBtn = target.closest("[data-los-rest]");
      if (restBtn) {
        startRestTimer(Number(restBtn.getAttribute("data-los-rest")));
        return;
      }

      // Mis Entrenos y Grupos
      const delGroup = target.closest("[data-los-del-group]");
      if (delGroup) {
        const g = delGroup.getAttribute("data-los-del-group");
        const idx = lo.fitGroups.indexOf(g);
        if (idx >= 0) {
          lo.fitGroups.splice(idx, 1);
          ui.draftGroups = ui.draftGroups.filter((x) => x !== g);
          ctx.persist();
          ctx.showUndoToast(`Grupo "${g}" eliminado`, () => {
            const cur = ensureLifeOS(ctx.db).fitGroups;
            if (!cur.includes(g)) cur.splice(Math.min(idx, cur.length), 0, g);
            ctx.persist();
            ctx.renderAll();
          });
          ctx.renderAll();
        }
        return;
      }
      const togDraftGrp = target.closest("[data-los-toggle-draft-group]");
      if (togDraftGrp) {
        const g = togDraftGrp.getAttribute("data-los-toggle-draft-group");
        ui.draftGroups = ui.draftGroups.includes(g) ? ui.draftGroups.filter((x) => x !== g) : [...ui.draftGroups, g];
        ctx.renderAll();
        return;
      }
      const dType = target.closest("[data-los-draft-type]");
      if (dType) {
        ui.draftType = dType.getAttribute("data-los-draft-type");
        ctx.renderAll();
        return;
      }
      const delDraftEx = target.closest("[data-los-del-draft-ex]");
      if (delDraftEx) {
        ui.draftItems.splice(Number(delDraftEx.getAttribute("data-los-del-draft-ex")), 1);
        ctx.renderAll();
        return;
      }
      const addIdea = target.closest("[data-los-add-idea]");
      if (addIdea) {
        const idea = IDEAS_OPTIONAL.find((x) => x.name === addIdea.getAttribute("data-los-add-idea"));
        if (idea) {
          if (idea.type === "cardio") ui.draftItems.push({ type: "cardio", name: idea.name, mins: idea.mins, meta: idea.meta, done: false });
          else if (idea.type === "corporal") ui.draftItems.push({ type: "corporal", name: idea.name, sets: Array.from({ length: idea.sets }, () => ({ r: idea.r, done: false })) });
          else ui.draftItems.push({ type: "pesas", name: idea.name, sets: Array.from({ length: idea.sets }, () => ({ w: idea.w, r: idea.r, done: false })) });
          ctx.showToast(`"${idea.name}" añadido al borrador`);
          ctx.renderAll();
        }
        return;
      }
      const delTpl = target.closest("[data-los-del-tpl]");
      if (delTpl) {
        const tid = delTpl.getAttribute("data-los-del-tpl");
        const idx = lo.fitTemplates.findIndex((t) => t.id === tid);
        if (idx >= 0) {
          const snapshot = deepClone(lo.fitTemplates[idx]);
          lo.fitTemplates.splice(idx, 1);
          ctx.persist();
          ctx.showUndoToast(`Entreno "${snapshot.name}" eliminado`, () => {
            ensureLifeOS(ctx.db).fitTemplates.splice(Math.min(idx, ensureLifeOS(ctx.db).fitTemplates.length), 0, snapshot);
            ctx.persist();
            ctx.renderAll();
          });
          ctx.renderAll();
        }
        return;
      }
      const pickRep = target.closest("[data-los-pick-repeat]");
      if (pickRep) {
        const raw = pickRep.getAttribute("data-los-pick-repeat");
        const sep = raw.lastIndexOf(":");
        const tid = raw.slice(0, sep);
        const dow = Number(raw.slice(sep + 1));
        const cur = ui.repeatDaysByTpl[tid] || [];
        ui.repeatDaysByTpl[tid] = cur.includes(dow) ? cur.filter((x) => x !== dow) : [...cur, dow];
        ctx.renderAll();
        return;
      }
      const applyM = target.closest("[data-los-apply-month]");
      if (applyM) {
        const tid = applyM.getAttribute("data-los-apply-month");
        const tpl = lo.fitTemplates.find((t) => t.id === tid);
        const dows = ui.repeatDaysByTpl[tid] || [];
        if (!tpl) return;
        if (!dows.length) {
          ctx.showToast("Selecciona primero al menos un día de la semana (L M X J V S D)");
          return;
        }
        const daysInM = new Date(ui.calYear, ui.calMonth + 1, 0).getDate();
        let added = 0;
        for (let d = 1; d <= daysInM; d++) {
          const dt = new Date(ui.calYear, ui.calMonth, d);
          if (dows.includes(dt.getDay())) {
            const iso = toISO(ui.calYear, ui.calMonth, d);
            lo.fitSchedule[iso] = {
              templateId: tpl.id,
              name: tpl.name,
              groups: [...(tpl.groups || [])],
              completed: Boolean(lo.fitSchedule[iso]?.completed && lo.fitSchedule[iso]?.templateId === tpl.id),
              items: deepClone(tpl.items || [])
            };
            added++;
          }
        }
        ctx.persist();
        ctx.showToast(`"${tpl.name}" programado en ${added} días de ${MONTHS_FULL[ui.calMonth]}`);
        ctx.navigate("fit-calendar");
        return;
      }
    };
    mainEl.addEventListener("click", mainEl.__losClickHandler);
  }

  // Integración en búsqueda global
  function getGlobalSearchHits(db, qLower) {
    const lo = ensureLifeOS(db);
    const hits = [];
    lo.tasks.forEach((t) => {
      if (String(t.title || "").toLowerCase().includes(qLower) || String(t.notes || "").toLowerCase().includes(qLower)) {
        hits.push({
          kind: "Tarea",
          title: t.title,
          sub: `${t.area === "laboral" ? "Laboral" : "Personal"} · ${PRIO_LABELS[t.priority] || "Media"} · ${t.date ? fmtDateLabel(t.date) : "Sin fecha"}`,
          amount: t.done ? "✓ Lista" : "Pendiente",
          route: "tasks",
          month: ""
        });
      }
    });
    lo.habits.forEach((h) => {
      if (String(h.name || "").toLowerCase().includes(qLower) || String(h.cat || "").toLowerCase().includes(qLower)) {
        hits.push({
          kind: "Hábito",
          title: h.name,
          sub: `${h.cat} · Racha ${calcHabitStreak(h)} d`,
          amount: "Hábitos",
          route: "habits",
          month: ""
        });
      }
    });
    lo.fitTemplates.forEach((t) => {
      if (String(t.name || "").toLowerCase().includes(qLower) || (t.groups || []).some((g) => g.toLowerCase().includes(qLower))) {
        hits.push({
          kind: "Entreno",
          title: t.name,
          sub: `${(t.groups || []).join(" · ")} · ${(t.items || []).length} ejercicios`,
          amount: "Fitness",
          route: "fit-workouts",
          month: ""
        });
      }
    });
    return hits;
  }

  window.NomadeLifeOS = {
    getSidebarCounts,
    renderPulso360View,
    renderTasksView,
    renderHabitsView,
    renderFitCalendarView,
    renderFitWorkoutsView,
    bindViewEvents,
    getGlobalSearchHits
  };
})();
