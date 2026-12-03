// Вид «Дорожки» для мультитрека (набор из N дорожек одной песни, слово автора 03.12.2026) — по образцу студии: горизонтальные полосы
// с волной каждой дорожки, общая шкала времени, один бегунок. Слева у полосы шапка: значок класса, название, M, S, панорама, громкость.
// Дорожки нельзя двигать, резать и править — только громкость, выкл, solo, панорама, наборы и перемотка; можно добавить одну дорожку
// («+ дорожка») и удалить добавленную. Melete — не DAW (CLAUDE.md, шестой принцип).
// Состояние — в настройках: st().pmix[id][part] (громкость 0…1,5; 0 — выкл), st().ppan[id][part] (−1…+1), st().psolo[id] (ключи дорожек),
// st().pmtm[id] (общая громкость), st().mtpresets ([{ n, on: [cls…] }], общие для всех мультитреков). Чистая логика — наверху (tests/mtmix.test.js).
import './mtmix.css';
import { onHold, holdMenu } from '../../ui/hold.js';
import { pinch } from '../../ui/gestures.js';
import { promptName } from '../../ui/presets.js';
import { classify, smartName, slugOf, uid, baseName, mimeOf } from '../../core/multitrack.js';

/* ---------- адаптер к движку (src/audio/bufferplayer.js, stretchplayer.js, mtcore.js) — все вызовы движка только здесь ---------- */
const ENGINE = {
  // итоговые громкости дорожек (выкл и solo уже учтены), плавно — на стороне движка
  gains: (eng, g) => eng.setMix(g),
  // панорама дорожек { part: −1…+1 }
  pans: (eng, p) => { if (typeof eng.setPan === 'function') eng.setPan(p); },
  // { full, total, loading: 0…1 (1 — готово), errors: { part: 'причина' } } или null
  status: (eng) => (eng && typeof eng.mtStatus === 'function' ? eng.mtStatus() : null),
};

/* ---------- чистая логика ---------- */
export const CLS = ['drums', 'bass', 'guitar', 'keys', 'vocals', 'choir', 'strings', 'click', 'guide', 'other'];
const ALIAS = { piano: 'keys', vox: 'vocals', vocal: 'vocals', gtr: 'guitar', perc: 'drums', synth: 'keys', fx: 'other' };
export const clsOf = (r) => { const c = r && r.stem && r.stem.cls; return CLS.includes(c) ? c : ALIAS[c] || 'other'; };
export const isMtSet = (rows) => !!rows && rows.length > 0 && rows.every((r) => r.stem && r.stem.mode === 'mt');
// Порядок классов в наборе — как в core/multitrack.js (клик и гид сверху, вокал и хор снизу)
const RANK = { click: 0, guide: 1, drums: 2, bass: 3, keys: 4, guitar: 5, strings: 6, vocals: 7, choir: 8, other: 9 };

// Быстрые наборы работают по классам, не по названиям. off — какие классы выключить; on — оставить только эти
export const PRESETS = [
  { id: 'all', off: [] },
  { id: 'noGtr', off: ['guitar'] },
  { id: 'noVox', off: ['vocals'] },
  { id: 'clickGuide', on: ['click', 'guide'] },
  { id: 'rhythm', on: ['drums', 'bass', 'click'] },
];
const has = (p, cls) => (p.on ? p.on.includes(cls) : !(p.off || []).includes(cls));
// Громкости после набора: слышимым — прежняя громкость (если была выключена — 100 %), остальным — 0. rows — [{ part, cls }]
export function applyPreset(rows, mix, preset, prev = {}) {
  const o = {};
  rows.forEach((r) => {
    const cur = mix[r.part] == null ? 1 : mix[r.part];
    o[r.part] = has(preset, r.cls) ? (cur > 0 ? cur : prev[r.part] || 1) : 0;
  });
  return o;
}
// Эффективная слышимость: solo (если есть) оставляет только свои дорожки; общая громкость — множитель
export function audibleGains(rows, mix, solo = [], master = 1) {
  const o = {}, one = solo.length > 0;
  rows.forEach((r) => {
    const v = mix[r.part] == null ? 1 : mix[r.part];
    o[r.part] = one && !solo.includes(r.part) ? 0 : Math.round(Math.max(0, Math.min(2.25, v * master)) * 100) / 100;
  });
  return o;
}
export const audibleClasses = (rows, mix, solo = []) => { const g = audibleGains(rows, mix, solo); return CLS.filter((c) => rows.some((r) => r.cls === c && g[r.part] > 0)); };
export const normPan = (v) => { v = Math.max(-1, Math.min(1, Math.round((+v || 0) * 100) / 100)); return Math.abs(v) < 0.04 ? 0 : v; };
export const soloToggle = (solo, k) => (solo.includes(k) ? solo.filter((x) => x !== k) : [...solo, k]);
export const soloOnly = (solo, k) => (solo.length === 1 && solo[0] === k ? [] : [k]);
// Столбики волны: n штук по максимуму пиков в своём отрезке (пики 0…1; их число и n могут быть любыми)
export function miniPeaks(peaks, n = 22) {
  if (!peaks || !peaks.length || n < 1) return [];
  const out = [], step = peaks.length / n;
  for (let i = 0; i < n; i++) { let m = 0; for (let j = Math.floor(i * step); j < Math.max(Math.floor(i * step) + 1, Math.floor((i + 1) * step)) && j < peaks.length; j++) m = Math.max(m, peaks[j] || 0); out.push(Math.round(m * 100) / 100); }
  return out;
}
export const volFromDrag = (start, dy, span = 150) => Math.max(0, Math.min(1.5, Math.round((start - dy / span * 1.5) * 100) / 100)); // вверх (dy < 0) — громче
// Подходит ли файл набору: длина в пределах ±tol секунд
export const fitsLength = (dur, setDur, tol = 2) => !(setDur > 0) || !(dur > 0) || Math.abs(dur - setDur) <= tol;
// Место новой дорожки в наборе: после последней дорожки того же или более раннего класса (порядок — дробным числом, остальные не трогаем)
export function insertOrder(rows, cls) {
  const r = RANK[cls] ?? 9;
  if (!rows.length) return 0;
  let best = null;
  rows.forEach((x) => { if ((RANK[clsOf(x.rec || x)] ?? 9) <= r && (best == null || (x.stem || x.rec.stem).order >= best)) best = (x.stem || x.rec.stem).order || 0; });
  if (best == null) return Math.min(...rows.map((x) => (x.stem || x.rec.stem).order || 0)) - 0.5;
  return best + 0.5;
}
export function uniqueSlug(parts, label) {
  let slug = slugOf(label), k = 2;
  while (parts.includes('mt-' + slug)) slug = slugOf(label) + '-' + k++;
  return 'mt-' + slug;
}
// Шаг делений шкалы времени: самый мелкий из ряда, при котором деления не ближе minPx друг к другу
export function tickStep(dur, widthPx, minPx = 54) {
  const steps = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
  for (const s of steps) if ((s / Math.max(dur, 1)) * widthPx >= minPx) return s;
  return steps[steps.length - 1];
}
export const fmtClock = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const pctOf = (v) => Math.round(v * 100);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- значки классов (линии, цвет — от класса через токены) ---------- */
const IC = {
  drums: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="8" rx="8" ry="3"/><path d="M4 8v8c0 1.7 3.6 3 8 3s8-1.3 8-3V8M3 3l6 4M21 3l-6 4"/></svg>',
  bass: '<svg viewBox="0 0 24 24"><path d="M15 3l6 6-9 9a4 4 0 1 1-5.7-5.7z"/><path d="M14 7l3 3"/></svg>',
  guitar: '<svg viewBox="0 0 24 24"><path d="M19 3l2 2-7 7"/><path d="M12 10a4 4 0 0 0-5.5 1.5A3.5 3.5 0 0 0 4 15a4 4 0 1 0 6 4 3.5 3.5 0 0 0 3.5-2.5A4 4 0 0 0 15 11z"/></svg>',
  keys: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v8M12 5v8M16 5v8M8 19v-6M12 19v-6M16 19v-6"/></svg>',
  vocals: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6"/></svg>',
  choir: '<svg viewBox="0 0 24 24"><circle cx="8" cy="8" r="2.6"/><circle cx="16" cy="8" r="2.6"/><path d="M3 20c0-3.3 2.2-5.5 5-5.5s5 2.2 5 5.5M11 20c0-3.3 2.2-5.5 5-5.5s5 2.2 5 5.5"/></svg>',
  strings: '<svg viewBox="0 0 24 24"><path d="M6 20c-2-5-1-12 4-15 2 3 4 5 4 9 0 3-2 5-4 6"/><path d="M4 21 20 3M9 15l4 1"/></svg>',
  click: '<svg viewBox="0 0 24 24"><path d="M9 3h6l3 16H6z"/><path d="M12 14 17 6M5 19h14"/></svg>',
  guide: '<svg viewBox="0 0 24 24"><path d="M4 12h3l2-6 3 12 3-8 2 4h3"/></svg>',
  other: '<svg viewBox="0 0 24 24"><path d="M4 12h3l2-5 3 10 3-7 2 4h3"/></svg>',
};
const I = {
  warn: '<svg viewBox="0 0 24 24"><path d="M12 4 3 20h18z"/><path d="M12 10v4M12 17v.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
};

const ZMAX = 4, ZMIN = 1, LONG = 'audio/*,.mp3,.wav,.flac,.m4a,.ogg,.opus,.aac';

/* ---------- вид ---------- */
// deps: { ctx: () => ctx, st, cur, rows(t) → записи дорожек, mixSet(t,k,v), mixVal(t,k), apply(t) — сохранить и отправить в движок, eng: () => движок,
//         pos() → секунды, dur() → секунды, seek(s), analyze(blob) → { dur, peaks, pkv }, reload(t) — перезагрузить дорожки в движок, libList(t) → записи медиатеки }
export function createMt(deps) {
  const C = () => deps.ctx(), esc = (s) => C().ui.esc(s), tr = (k, p) => C().t(k, p);
  const st = () => deps.st();
  const ofRows = (t) => deps.rows(t).map((r) => ({ part: r.stem.part, cls: clsOf(r), rec: r }));
  const panOf = (t, k) => { const v = ((st().ppan || {})[t.id] || {})[k]; return v == null ? 0 : v; };
  const soloOf = (t) => { const parts = deps.rows(t).map((r) => r.stem.part); return (((st().psolo || {})[t.id]) || []).filter((k) => parts.includes(k)); };
  const masterOf = (t) => { const v = (st().pmtm || {})[t.id]; return v == null ? 1 : v; };
  const mixMap = (t) => { const o = {}; deps.rows(t).forEach((r) => { o[r.stem.part] = deps.mixVal(t, r.stem.part); }); return o; };
  const label = (r) => r.stem.label || tr('mt.cls.' + clsOf(r));
  const saveSolo = (t, arr) => { const all = st().psolo || (st().psolo = {}); if (arr.length) all[t.id] = arr; else delete all[t.id]; };
  const savePan = (t, k, v) => { const all = st().ppan || (st().ppan = {}), m = all[t.id] || (all[t.id] = {}); v = normPan(v); if (v === 0) delete m[k]; else m[k] = v; if (!Object.keys(m).length) delete all[t.id]; };
  const saveMaster = (t, v) => { const all = st().pmtm || (st().pmtm = {}); v = clamp(Math.round(v * 100) / 100, 0, 1.5); if (v === 1) delete all[t.id]; else all[t.id] = v; };
  const customs = () => (Array.isArray(st().mtpresets) ? st().mtpresets : []);
  const log = (m, l) => C().log('мультитрек: ' + m, l);
  const MUTED = {}; // громкость до выключения — для возврата кнопкой M
  const V = { zoom: 1, sx: 0, sy: 0, root: null, ro: null, last: -1, hw: 0, ww: 0, dur: 0, q: [], qb: false, redrawT: 0 };
  const LOGGED = new Set();

  const isMt = (t) => !!t && deps.rows(t).length > 0;
  const gains = (t) => audibleGains(ofRows(t), mixMap(t), soloOf(t), masterOf(t));
  const pans = (t) => { const o = {}; deps.rows(t).forEach((r) => { o[r.stem.part] = panOf(t, r.stem.part); }); return o; };
  function applyEngine(eng, t) {
    if (!eng || !t) return;
    try { ENGINE.gains(eng, gains(t)); ENGINE.pans(eng, pans(t)); } catch (e) { log('движок не принял микшер: ' + (e && e.message), 'w'); }
  }

  /* ----- разметка ----- */
  function presetsHTML() {
    const chips = PRESETS.map((p) => '<button class="chip mtp" data-mtp="' + p.id + '">' + esc(tr('mt.p.' + p.id)) + '</button>').join('') +
      customs().map((p, i) => '<button class="chip mtp mtpc" data-mtpc="' + i + '">' + esc(p.n) + '</button>').join('') +
      '<button class="chip mtp mtpadd" data-mtpadd aria-label="' + esc(tr('mt.addTitle')) + '">+ ' + esc(tr('mt.add')) + '</button>';
    return '<div class="mtpre hscroll" role="group" aria-label="' + esc(tr('mt.presets')) + '">' + chips + '</div>';
  }
  function laneHTML(t, r, size) {
    const k = r.part, v = deps.mixVal(t, k), s = soloOf(t), nm = label(r.rec), added = !!r.rec.stem.added, ek = esc(k);
    return '<div class="mtrow mtlane' + (added ? ' add' : '') + '" data-mt="' + ek + '" data-cls="' + r.cls + '">' +
      '<div class="mthd">' +
      '<span class="mtic" aria-hidden="true">' + (IC[r.cls] || IC.other) + '</span>' +
      '<button class="mtnm" data-mtnm="' + ek + '" aria-haspopup="dialog" aria-label="' + esc(tr('mt.trackOpts', { name: nm })) + '"><span class="mtnt">' + esc(nm) + '</span><i class="mtwarn" aria-hidden="true">' + I.warn + '</i></button>' +
      '<span class="mtmsb"><button class="mtb mtm" data-mtm="' + ek + '" aria-pressed="' + (v === 0) + '" aria-label="' + esc(tr(v === 0 ? 'mt.unmute' : 'mt.mute', { name: nm })) + '">M</button>' +
      '<button class="mtb mts" data-mts="' + ek + '" aria-pressed="' + s.includes(k) + '" aria-label="' + esc(tr(s.includes(k) ? 'mt.unsolo' : 'mt.solo', { name: nm })) + '">S</button></span>' +
      '</div>' +
      '<div class="mtwv" data-mtwv="' + ek + '"><canvas aria-hidden="true"></canvas></div></div>';
  }
  // size: 'full' (всё), 'half' (волны ниже, без панорамы)
  function html(t, size = 'full') {
    const rows = ofRows(t);
    return '<div class="mtmix ' + (size === 'full' ? 'full' : 'half') + '" data-mtmix="' + esc(t.id) + '"><div class="mtbar">' + presetsHTML() +
      '<button class="ic mtadd" data-mtadd aria-label="' + esc(tr('mt.addTrack')) + '" title="' + esc(tr('mt.addTrack')) + '">' + I.plus + '</button></div>' +
      '<div class="mtbox" data-mtbox><div class="mtin" data-mtin><div class="mtrul" data-mtrul><span class="mtrh"></span><div class="mtrt" data-mtrt></div></div>' +
      rows.map((r) => laneHTML(t, r, size)).join('') + '<i class="mtph" data-mtph aria-hidden="true"></i></div></div>' +
      '<div class="mtstat l2" data-mtstat role="status" aria-live="polite"></div></div>';
  }
  // quarter / strip: только наборы и общая громкость
  function compactHTML(t) {
    const m = masterOf(t);
    return '<div class="mtmix mini" data-mtmix="' + esc(t.id) + '">' + presetsHTML() + '<label class="mtmaster"><span class="mtmi" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/></svg></span><input type="range" min="0" max="150" step="5" value="' + pctOf(m) + '" data-mtmaster aria-label="' + esc(tr('mt.master')) + '"></label></div>';
  }

  /* ----- волны: рисуются один раз на полосу (и при смене масштаба, размера или темы), не по кадрам ----- */
  const dpr = () => Math.min(2, window.devicePixelRatio || 1);
  function drawWave(lane, rec) {
    const wv = lane.querySelector('.mtwv'), cv = wv && wv.querySelector('canvas');
    if (!cv) return;
    const w = Math.max(1, Math.round(wv.clientWidth)), h = Math.max(1, Math.round(wv.clientHeight)), d = dpr();
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const g = cv.getContext('2d'); if (!g) return;
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    const n = Math.max(8, Math.floor(w / 3)), bars = miniPeaks(rec.peaks, n), mid = h / 2;
    g.strokeStyle = getComputedStyle(wv).color; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath();
    if (!bars.length) { g.moveTo(2, mid); g.lineTo(w - 2, mid); } else bars.forEach((b, i) => { const a = Math.max(0.6, b * (h / 2 - 3)), x = 1.5 + i * (w - 3) / n; g.moveTo(x, mid - a); g.lineTo(x, mid + a); });
    g.stroke();
  }
  const drawAll = (root, t) => { const rows = deps.rows(t); root.querySelectorAll('.mtlane').forEach((ln) => { const r = rows.find((x) => x.stem.part === ln.dataset.mt); if (r) drawWave(ln, r); }); };
  // дорожка без пиков — посчитать лениво по одной и сохранить (волна появляется по мере готовности)
  async function lazyPeaks(root, t) {
    for (const r of deps.rows(t)) if (!r.peaks) V.q.push(r);
    if (V.qb) return; V.qb = true;
    try {
      while (V.q.length) {
        const r = V.q.shift(); if (r.peaks) continue;
        const t0 = performance.now();
        try { const a = await deps.analyze(r.blob); r.peaks = a.peaks; r.pkv = a.pkv; if (!r.dur) r.dur = a.dur; log('волна дорожки «' + label(r) + '» посчитана за ' + Math.round(performance.now() - t0) + ' мс'); }
        catch (e) { r.peaks = []; log('волна дорожки «' + label(r) + '» не посчитана: ' + (e && e.message), 'w'); }
        try { C().files.save(r); } catch { /* */ }
        const cur = V.root, ln = cur && cur.isConnected && cur.querySelector('.mtlane[data-mt="' + CSS.escape(r.stem.part) + '"]');
        if (ln) drawWave(ln, r);
      }
    } finally { V.qb = false; }
  }
  function ruler(root) {
    const rt = root.querySelector('[data-mtrt]'); if (!rt) return;
    const d = V.dur || deps.dur() || 0, W = V.ww * V.zoom;
    if (!(d > 0) || !(W > 0)) { rt.innerHTML = ''; return; }
    const step = tickStep(d, W);
    let h = '';
    for (let s = 0; s < d; s += step) h += '<span style="left:' + (s / d * W).toFixed(1) + 'px">' + fmtClock(s) + '</span>';
    rt.innerHTML = h;
  }
  function measure(root) {
    const box = root.querySelector('[data-mtbox]'), hd = root.querySelector('.mthd');
    V.hw = hd ? hd.offsetWidth : 0;
    V.ww = Math.max(40, (box ? box.clientWidth : 0) - V.hw);
    const inn = root.querySelector('[data-mtin]'); if (inn) inn.style.width = V.zoom > 1 ? Math.round(V.hw + V.ww * V.zoom) + 'px' : '';
    const mw = root.querySelector('.mtwv'); if (mw) V.ww = mw.clientWidth / V.zoom || V.ww;
  }
  // вызывается после каждой перерисовки окна плеера (index.js: render): рисует волны, шкалу, возвращает прокрутку
  function mount(host) {
    const root = host && host.querySelector('[data-mtmix]:not(.mini)'), t = deps.cur();
    if (!root || !t || !root.querySelector('[data-mtbox]')) { if (V.ro) { V.ro.disconnect(); V.ro = null; } V.root = null; return; }
    V.root = root; V.last = -1; V.dur = Math.max(deps.dur() || 0, t.dur || 0, ...deps.rows(t).map((r) => r.dur || 0));
    const box = root.querySelector('[data-mtbox]');
    measure(root); ruler(root); drawAll(root, t); refresh(root, t); refreshStatus(root);
    box.scrollTop = V.sy; box.scrollLeft = V.sx;
    box.addEventListener('scroll', () => { V.sx = box.scrollLeft; V.sy = box.scrollTop; }, { passive: true });
    if (V.ro) V.ro.disconnect();
    if (window.ResizeObserver) { let first = true; V.ro = new ResizeObserver(() => { if (first) { first = false; return; } redraw(true); }); V.ro.observe(box); }
    lazyPeaks(root, t);
    tickPlay(true);
  }
  function redraw(withMeasure) {
    clearTimeout(V.redrawT);
    V.redrawT = setTimeout(() => { const r = V.root, t = deps.cur(); if (!r || !r.isConnected || !t) return; if (withMeasure) measure(r); ruler(r); drawAll(r, t); tickPlay(true); }, 120);
  }

  /* ----- обновление без перерисовки ----- */
  function refresh(root, t) {
    if (!t) return;
    const g = gains(t), s = soloOf(t), rows = deps.rows(t);
    root.querySelectorAll('.mtlane').forEach((row) => {
      const k = row.dataset.mt, v = deps.mixVal(t, k), rec = rows.find((r) => r.stem.part === k), nm = label(rec || { stem: {} });
      const vv = row.querySelector('[data-mtv]'), fd = row.querySelector('[data-mtfd]'), pan = row.querySelector('[data-mtpan]'), m = row.querySelector('[data-mtm]'), so = row.querySelector('[data-mts]');
      if (vv) vv.textContent = pctOf(v);
      if (fd) { fd.firstElementChild.style.height = (v / 1.5 * 100) + '%'; fd.setAttribute('aria-valuenow', pctOf(v)); }
      if (pan) { const p = panOf(t, k); pan.querySelector('i').style.left = ((p + 1) * 50) + '%'; pan.setAttribute('aria-valuenow', Math.round(p * 100)); }
      if (m) { m.setAttribute('aria-pressed', v === 0); m.setAttribute('aria-label', tr(v === 0 ? 'mt.unmute' : 'mt.mute', { name: nm })); }
      if (so) { so.setAttribute('aria-pressed', s.includes(k)); so.setAttribute('aria-label', tr(s.includes(k) ? 'mt.unsolo' : 'mt.solo', { name: nm })); }
      row.classList.toggle('mu', v === 0);
      row.classList.toggle('sl', s.includes(k));
      row.classList.toggle('sil', g[k] === 0 && v !== 0); // молчит из-за чужого solo
    });
    const ms = root.querySelector('[data-mtmaster]');
    if (ms && root.ownerDocument.activeElement !== ms) ms.value = pctOf(masterOf(t));
  }
  function refreshStatus(root) {
    const t = deps.cur(), box = root.querySelector('[data-mtstat]');
    if (!t || !isMt(t)) return;
    const s = ENGINE.status(deps.eng());
    const errs = (s && s.errors) || {};
    root.querySelectorAll('.mtlane').forEach((row) => { const e = errs[row.dataset.mt]; row.classList.toggle('err', !!e); row.dataset.why = e ? String(e) : ''; if (e && !LOGGED.has(row.dataset.mt + e)) { LOGGED.add(row.dataset.mt + e); log('дорожка «' + row.dataset.mt + '» не загрузилась: ' + e, 'w'); } });
    if (!box) return;
    let txt = '';
    if (s && s.loading != null && s.loading < 1) txt = tr('mt.loading', { p: Math.round(s.loading * 100) });
    else if (s && s.total && s.full < s.total) txt = tr('mt.quality', { x: s.full, n: s.total });
    if (box.textContent !== txt) box.textContent = txt;
  }
  // бегунок: один элемент, только transform; не чаще 30 раз в секунду (вызов из интервала); при увеличении шкала идёт за ним
  function tickPlay(force) {
    const r = V.root; if (!r || !r.isConnected) return;
    const ph = r.querySelector('[data-mtph]'), d = V.dur || deps.dur() || 0; if (!ph || !(d > 0)) return;
    const pos = deps.pos();
    if (!force && pos === V.last) return;
    V.last = pos;
    const W = V.ww * V.zoom, x = V.hw + clamp(pos / d, 0, 1) * W;
    ph.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)';
    if (V.zoom > 1 && !V.seeking) { const box = r.querySelector('[data-mtbox]'), vis = box.clientWidth; if (x - box.scrollLeft > vis - 24 || x - box.scrollLeft < V.hw + 4) box.scrollLeft = Math.max(0, x - V.hw - V.ww * 0.3); }
  }

  /* ----- действия ----- */
  function setVol(t, k, v) { deps.mixSet(t, k, v); deps.apply(t); }
  function doPreset(t, p, name) {
    const rows = ofRows(t), mix = mixMap(t);
    const o = applyPreset(rows, mix, p, MUTED[t.id] || {});
    rows.forEach((r) => { if (mix[r.part] === 0 && o[r.part] === 0) return; if (o[r.part] === 0 && mix[r.part] > 0) (MUTED[t.id] ??= {})[r.part] = mix[r.part]; deps.mixSet(t, r.part, o[r.part]); });
    saveSolo(t, []);
    deps.apply(t);
    log('набор «' + name + '»: слышно ' + rows.filter((r) => o[r.part] > 0).length + ' из ' + rows.length);
  }
  const reBar = () => { const r = V.root; if (r) { const bar = r.querySelector('.mtpre'); if (bar) bar.outerHTML = presetsHTML(); } };
  function addCustom(t) {
    const rows = ofRows(t), on = audibleClasses(rows, mixMap(t), soloOf(t));
    promptName(tr('mt.addTitle'), '', (n) => {
      const L = customs().filter((p) => p.n !== n); L.push({ n, on }); st().mtpresets = L;
      deps.apply(t); C().ui.toast(tr('mt.saved', { name: n })); log('свой набор «' + n + '»: ' + on.join(', '));
      reBar();
    });
  }
  function toggleMute(t, k) {
    const v = deps.mixVal(t, k);
    if (v === 0) deps.mixSet(t, k, (MUTED[t.id] || {})[k] || 1); else { (MUTED[t.id] ??= {})[k] = v; deps.mixSet(t, k, 0); }
    deps.apply(t);
  }

  /* ----- «+ дорожка»: подходящий по длине файл; запись по тому же контракту, пометка stem.added ----- */
  async function addTrack(t, blob, rawName, from) {
    const rows = deps.rows(t), t0 = performance.now();
    let a;
    try { a = await deps.analyze(blob); } catch (e) { log('добавление дорожки «' + rawName + '»: не раскодирован (' + (blob.size || 0) + ' байт, ' + (blob.type || '?') + '): ' + (e && e.message), 'w'); C().ui.toast(tr('mt.addFail')); return false; }
    const setDur = t.dur || Math.max(0, ...rows.map((r) => r.dur || 0)), ok = fitsLength(a.dur, setDur);
    if (!ok) {
      const yes = await C().ui.confirm(tr('mt.lenTitle'), tr('mt.lenText', { d: fmtClock(a.dur), s: fmtClock(setDur) }), tr('mt.addAnyway'));
      log('длина «' + rawName + '» ' + a.dur.toFixed(1) + ' с, набора ' + setDur.toFixed(1) + ' с — вопрос, ответ: ' + (yes ? 'добавить' : 'отмена'));
      if (!yes) return false;
    }
    const lab = smartName(rawName), c = classify(lab), part = uniqueSlug(rows.map((r) => r.stem.part), lab);
    const rec = { id: uid(), name: lab, kind: 'audio', songs: t.songs || [], created: Date.now(), blob, type: blob.type || mimeOf(rawName), size: blob.size, video: false, dur: a.dur, peaks: a.peaks, pkv: a.pkv,
      stem: { src: t.id, part, mode: 'mt', mt: true, label: lab, cls: c.cls, order: insertOrder(ofRows(t), c.cls), orig: baseName(rawName), added: true } };
    if (c.pan != null) rec.stem.pan = c.pan;
    if (t.folder) rec.folder = t.folder;
    if (!(await C().files.add(rec))) { log('добавление дорожки «' + lab + '»: не сохранилась в базу (' + rec.size + ' байт)', 'e'); C().ui.toast(tr('mt.addFail')); return false; }
    t.mt = { ...(t.mt || {}), n: rows.length + 1 }; try { C().files.save(t); } catch { /* */ }
    log('добавлена дорожка «' + lab + '» (' + c.cls + '), способ ' + from + ', ' + rec.size + ' байт, ' + a.dur.toFixed(1) + ' с, ' + Math.round(performance.now() - t0) + ' мс');
    C().ui.toast(tr('mt.added', { name: lab }));
    deps.reload(t);
    return true;
  }
  async function removeTrack(t, rec) {
    if (!rec.stem.added) return; // исходные дорожки набора отсюда не удаляются
    if (!(await C().ui.confirm(tr('mt.delTitle'), tr('mt.delText', { name: label(rec) }), tr('mt.delYes')))) return;
    const k = rec.stem.part;
    await C().files.remove(rec.id);
    for (const key of ['pmix', 'ppan']) { const m = (st()[key] || {})[t.id]; if (m) delete m[k]; }
    saveSolo(t, soloOf(t).filter((x) => x !== k));
    t.mt = { ...(t.mt || {}), n: Math.max(1, deps.rows(t).length - 1) }; try { C().files.save(t); } catch { /* */ }
    log('убрана добавленная дорожка «' + label(rec) + '»');
    deps.reload(t);
  }
  function pickLib(t) {
    const { ui } = C();
    const list = deps.libList(t).slice(0, 200);
    ui.sheet(() => ui.snav(tr('mt.fromLib')) + '<div class="group">' + (list.length ? list.map((r) => '<button class="cell act" data-mtpick="' + esc(r.id) + '"><span class="grow">' + esc(String(r.name || '').replace(/\.[a-z0-9]{2,5}$/i, '')) + '</span><span class="val">' + (r.dur ? fmtClock(r.dur) : '') + '</span></button>').join('') : '<div class="cellcol"><span class="l2">' + esc(tr('mt.noLib')) + '</span></div>') + '</div>',
    (el, sh) => el.addEventListener('click', (e) => { const b = e.target.closest('[data-mtpick]'); if (!b) return; const r = C().files.get(b.dataset.mtpick); sh.close(); if (r && r.blob) addTrack(t, r.blob, r.name, 'медиатека'); }));
  }
  let fileInput = null;
  function pickFile(t) {
    if (!fileInput) {
      fileInput = document.createElement('input'); fileInput.type = 'file'; fileInput.accept = LONG; fileInput.hidden = true; fileInput.setAttribute('data-mtfile', '');
      fileInput.addEventListener('change', async () => { const f = fileInput.files && fileInput.files[0], cur = deps.cur(); fileInput.value = ''; if (f && cur) await addTrack(cur, f, f.name, 'файл'); });
      document.body.appendChild(fileInput);
    }
    fileInput.click();
  }
  function addMenu(t, anchor) {
    holdMenu(anchor, [{ label: tr('mt.fromFile'), run: () => pickFile(t) }, { label: tr('mt.fromLib'), run: () => pickLib(t) }], tr('mt.addTrack'));
  }

  // Название — поле, как в студии: нажатие открывает шторку этой дорожки (громкость, панорама, «только эта», сброс, у добавленной — убрать)
  function laneSheet(t, k) {
    const { ui } = C(), rec = deps.rows(t).find((x) => x.stem.part === k); if (!rec) return;
    const body = () => ui.snav(label(rec)) + '<div class="group">' +
      '<div class="cellcol"><span>' + esc(tr('mt.volume')) + ' <b class="num" data-sv>' + pctOf(deps.mixVal(t, k)) + '</b></span><input type="range" min="0" max="150" step="1" value="' + pctOf(deps.mixVal(t, k)) + '" data-sheetvol aria-label="' + esc(tr('mt.vol', { name: label(rec) })) + '"></div>' +
      '<div class="cellcol"><span>' + esc(tr('mt.panning')) + ' <b class="num" data-sp>' + Math.round(panOf(t, k) * 100) + '</b></span><input type="range" min="-100" max="100" step="1" value="' + Math.round(panOf(t, k) * 100) + '" data-sheetpan aria-label="' + esc(tr('mt.pan', { name: label(rec) })) + '"></div></div>' +
      '<div class="group"><button class="cell act" data-sheetonly>' + esc(tr('mt.only')) + '</button><button class="cell act" data-sheetreset>' + esc(tr('mt.reset')) + '</button>' +
      (rec.stem.added ? '<button class="cell act danger" data-sheetdel>' + esc(tr('mt.delTrack')) + '</button>' : '') + '</div>';
    ui.sheet(body, (el, sh) => {
      const upd = () => { const r = V.root; if (r) refresh(r, t); };
      const sync = () => { const v = el.querySelector('[data-sheetvol]'), p = el.querySelector('[data-sheetpan]'); if (v) { v.value = pctOf(deps.mixVal(t, k)); el.querySelector('[data-sv]').textContent = v.value; } if (p) { p.value = Math.round(panOf(t, k) * 100); el.querySelector('[data-sp]').textContent = p.value; } };
      el.addEventListener('input', (e) => {
        const v = e.target.closest('[data-sheetvol]'), p = e.target.closest('[data-sheetpan]');
        if (v) { setVol(t, k, clamp(+v.value / 100, 0, 1.5)); el.querySelector('[data-sv]').textContent = v.value; upd(); }
        else if (p) { savePan(t, k, +p.value / 100); deps.apply(t); el.querySelector('[data-sp]').textContent = p.value; upd(); }
      });
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-sheetonly]')) { saveSolo(t, soloOnly(soloOf(t), k)); deps.apply(t); upd(); sh.close(); }
        else if (e.target.closest('[data-sheetreset]')) { deps.mixSet(t, k, 1); savePan(t, k, 0); deps.apply(t); upd(); sync(); }
        else if (e.target.closest('[data-sheetdel]')) { sh.close(); removeTrack(t, rec); }
      });
    });
  }

  /* ----- привязка событий к хосту плеера (один раз) ----- */
  function bind(host) {
    if (host.__mt) return () => {}; host.__mt = true;
    const offs = [], on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
    const root = () => host.querySelector('[data-mtmix]');
    deps.root = root;
    const upd = (t) => { const r = root(); if (r) refresh(r, t); };
    on(host, 'click', (e) => {
      const t = deps.cur(); if (!t || !e.target.closest('[data-mtmix]')) return;
      const b = e.target.closest('[data-mtp],[data-mtpc],[data-mtpadd],[data-mtm],[data-mts],[data-mtnm],[data-mtadd]'); if (!b) return;
      const d = b.dataset;
      if (d.mtp) { doPreset(t, PRESETS.find((p) => p.id === d.mtp), d.mtp); upd(t); }
      else if (d.mtpc != null) { const p = customs()[+d.mtpc]; if (p) { doPreset(t, p, p.n); upd(t); } }
      else if (d.mtpadd != null) addCustom(t);
      else if (d.mtadd != null) addMenu(t, b);
      else if (d.mtm) { toggleMute(t, d.mtm); upd(t); }
      else if (d.mts) { saveSolo(t, soloToggle(soloOf(t), d.mts)); deps.apply(t); upd(t); }
      else if (d.mtnm) {
        const row = b.closest('.mtlane'), r = deps.rows(t).find((x) => x.stem.part === d.mtnm);
        if (row && row.classList.contains('err')) { C().ui.toast(tr('mt.err', { name: label(r), why: row.dataset.why || '?' })); log('причина показана: ' + d.mtnm + ' — ' + row.dataset.why, 'w'); }
        else if (r) laneSheet(t, d.mtnm);
      }
    });
    on(host, 'input', (e) => { const t = deps.cur(), m = e.target.closest('[data-mtmaster]'); if (t && m) { saveMaster(t, +m.value / 100); deps.apply(t); upd(t); } });
    // удержание названия — «только эта» (solo одной дорожки); удержание своего набора — удалить
    onHold(host, '.mtnm', (el) => { const t = deps.cur(); if (!t) return; saveSolo(t, soloOnly(soloOf(t), el.dataset.mtnm)); deps.apply(t); upd(t); });
    onHold(host, '.mtpc', (el) => {
      const t = deps.cur(), i = +el.dataset.mtpc, p = customs()[i]; if (!p || !t) return;
      holdMenu(el, [{ label: tr('mt.delPreset'), danger: true, run: () => { st().mtpresets = customs().filter((_, j) => j !== i); deps.apply(t); reBar(); log('набор «' + p.n + '» удалён'); } }], p.n);
    });
    // двойное касание: громкость — 100 %, панорама — центр, шкала — масштаб 1×
    let last = { el: null, at: 0 };
    on(host, 'pointerup', (e) => {
      const el = e.target.closest && e.target.closest('.mtfd, .mtpan, .mtrul'); if (!el) return;
      const now = performance.now(), key = el.closest('.mtlane') || el, t = deps.cur();
      if (last.el === key && last.k === el && now - last.at < 320 && t) {
        if (el.classList.contains('mtrul')) { if (V.zoom !== 1) { V.zoom = 1; applyZoom(false); } }
        else { const k = el.closest('.mtlane').dataset.mt; if (el.classList.contains('mtpan')) savePan(t, k, 0); else deps.mixSet(t, k, 1); deps.apply(t); upd(t); }
        last = { el: null, at: 0 };
      } else last = { el: key, k: el, at: now };
    });
    // громкость — смахивание вверх-вниз по ручке громкости шапки (относительно места касания, без скачка); панорама — вдоль полоски
    let drag = null;
    on(host, 'pointerdown', (e) => {
      const t = deps.cur(); if (!t || e.button > 0) return;
      const fd = e.target.closest('.mtfd'), pn = e.target.closest('.mtpan'), wv = e.target.closest('.mtwv');
      if (fd) { const k = fd.closest('.mtlane').dataset.mt; drag = { type: 'v', k, y0: e.clientY, v0: deps.mixVal(t, k), id: e.pointerId, moved: false, el: fd }; fd.setPointerCapture && fd.setPointerCapture(e.pointerId); }
      else if (pn) { const k = pn.closest('.mtlane').dataset.mt; drag = { type: 'p', k, id: e.pointerId, el: pn }; pn.setPointerCapture && pn.setPointerCapture(e.pointerId); movePan(t, e); }
      else if (wv) { drag = { type: 'w', id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, at: 0, el: wv }; V.seeking = true; }
    });
    const seekAt = (wv, x) => { const r = wv.getBoundingClientRect(), d = V.dur || deps.dur() || 0; if (d > 0) { deps.seek(clamp((x - r.left) / r.width, 0, 1) * d); tickPlay(true); } };
    const movePan = (t, e) => { const r = drag.el.getBoundingClientRect(); let v = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1); if (Math.abs(v) < 0.08) v = 0; savePan(t, drag.k, v); deps.apply(t); upd(t); };
    on(host, 'pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const t = deps.cur(); if (!t) return;
      if (drag.type === 'v') { const dy = e.clientY - drag.y0; if (!drag.moved && Math.abs(dy) < 5) return; drag.moved = true; setVol(t, drag.k, volFromDrag(drag.v0, dy, 110)); upd(t); }
      else if (drag.type === 'p') movePan(t, e);
      else if (drag.type === 'w') {
        if (!drag.moved && Math.abs(e.clientX - drag.x0) > 6 && Math.abs(e.clientX - drag.x0) > Math.abs(e.clientY - drag.y0)) { drag.moved = true; try { drag.el.setPointerCapture(e.pointerId); } catch { /* */ } }
        if (drag.moved && performance.now() - drag.at > 40) { drag.at = performance.now(); seekAt(drag.el, e.clientX); } // перемотка живьём, не чаще 25 раз в секунду
      }
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.type === 'w') { V.seeking = false; if (e.type === 'pointerup' && (drag.moved || (Math.abs(e.clientX - drag.x0) < 8 && Math.abs(e.clientY - drag.y0) < 8))) seekAt(drag.el, e.clientX); }
      drag = null;
    };
    on(host, 'pointerup', end); on(host, 'pointercancel', end);
    // с клавиатуры: стрелки у ручек громкости и панорамы
    on(host, 'keydown', (e) => {
      const el = e.target.closest && e.target.closest('.mtfd, .mtpan'), t = deps.cur(); if (!el || !t) return;
      const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
      e.preventDefault();
      const k = el.closest('.mtlane').dataset.mt;
      if (el.classList.contains('mtpan')) savePan(t, k, panOf(t, k) + d * 0.1); else deps.mixSet(t, k, deps.mixVal(t, k) + d * 0.05);
      deps.apply(t); upd(t);
    });
    // масштаб шкалы: щипок двумя пальцами по волнам (gestures.js: pinch); двойное касание шкалы — вернуть 1×
    function applyZoom(live) {
      const r = V.root; if (!r) return;
      const box = r.querySelector('[data-mtbox]'), inn = r.querySelector('[data-mtin]');
      const mid = box ? (box.scrollLeft + box.clientWidth / 2 - V.hw) / Math.max(1, V.ww * (V.zoomWas || 1)) : 0;
      V.zoomWas = V.zoom;
      inn.style.width = V.zoom > 1 ? Math.round(V.hw + V.ww * V.zoom) + 'px' : '';
      if (box) box.scrollLeft = Math.max(0, V.hw + mid * V.ww * V.zoom - box.clientWidth / 2 - V.hw);
      if (!live) { ruler(r); drawAll(r, deps.cur()); tickPlay(true); } else tickPlay(true);
    }
    offs.push(pinch(host, { get: () => Math.round(V.zoom * 100), set: (v, live) => { V.zoom = clamp(v / 100, ZMIN, ZMAX); applyZoom(live); }, min: ZMIN * 100, max: ZMAX * 100, ok: (e) => !!(e.target.closest && e.target.closest('.mtbox')) }));
    // сводка качества и ошибок — раз в секунду; бегунок — 30 раз в секунду, пока вид открыт
    const iv = setInterval(() => { const r = root(); if (r && !document.hidden) refreshStatus(r); }, 1000);
    const pv = setInterval(() => { if (V.root && !document.hidden) tickPlay(false); }, 33);
    // смена темы, палитры, режима «Стекло» — волны перерисовываются (цвет берётся из стиля)
    let mo = null;
    if (window.MutationObserver) { mo = new MutationObserver(() => redraw(false)); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-glass', 'data-palette', 'data-gmode'] }); }
    offs.push(() => { clearInterval(iv); clearInterval(pv); if (mo) mo.disconnect(); if (V.ro) V.ro.disconnect(); });
    return () => { offs.forEach((f) => f()); host.__mt = false; };
  }

  return { isMt, html, compactHTML, refresh, refreshStatus, bind, mount, gains, applyEngine };
}
