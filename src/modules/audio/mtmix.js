// Вид «Дорожки» для мультитрека (набор из N дорожек одной песни, слово автора 03.12.2026): строки с классом, названием,
// уровнем, громкостью, M/S и панорамой; быстрые наборы по классам; сводка «x из N дорожек в полном качестве».
// Состояние — в настройках: st().pmix[id][part] (громкость 0…1,5; 0 — выкл), st().ppan[id][part] (−1…+1), st().psolo[id] (ключи дорожек),
// st().pmtm[id] (общая громкость), st().mtpresets ([{ n, on: [cls…] }], общие для всех мультитреков). Чистая логика — наверху (tests/mtmix.test.js).
import './mtmix.css';
import { onHold, holdMenu } from '../../ui/hold.js';
import { promptName } from '../../ui/presets.js';

/* ---------- адаптер к движку (src/audio/bufferplayer.js, stretchplayer.js) — все вызовы движка только здесь ---------- */
const ENGINE = {
  // итоговые громкости дорожек (выкл и solo уже учтены), плавно — на стороне движка
  gains: (eng, g) => eng.setMix(g),
  // панорама дорожек { part: −1…+1 }
  pans: (eng, p) => { if (typeof eng.setPan === 'function') eng.setPan(p); },
  // { full: сколько дорожек в полном качестве, total, loading: 0…1 (1 — готово), errors: { part: 'причина' } } или null
  status: (eng) => (eng && typeof eng.mtStatus === 'function' ? eng.mtStatus() : null),
};

/* ---------- чистая логика ---------- */
export const CLS = ['drums', 'bass', 'guitar', 'keys', 'vocals', 'strings', 'click', 'guide', 'other'];
const ALIAS = { piano: 'keys', vox: 'vocals', vocal: 'vocals', gtr: 'guitar', perc: 'drums', synth: 'keys', fx: 'other' };
export const clsOf = (r) => { const c = r && r.stem && r.stem.cls; return CLS.includes(c) ? c : ALIAS[c] || 'other'; };
export const isMtSet = (rows) => !!rows && rows.length > 0 && rows.every((r) => r.stem && r.stem.mode === 'mt');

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
// Какие классы слышно сейчас — для «+ свой»
export const audibleClasses = (rows, mix, solo = []) => { const g = audibleGains(rows, mix, solo); return CLS.filter((c) => rows.some((r) => r.cls === c && g[r.part] > 0)); };
export const normPan = (v) => { v = Math.max(-1, Math.min(1, Math.round((+v || 0) * 100) / 100)); return Math.abs(v) < 0.04 ? 0 : v; };
export const soloToggle = (solo, k) => (solo.includes(k) ? solo.filter((x) => x !== k) : [...solo, k]);
export const soloOnly = (solo, k) => (solo.length === 1 && solo[0] === k ? [] : [k]);
// Мини-уровень из пиков записи (rec.peaks, 0…1): n столбиков по максимуму в своём отрезке
export function miniPeaks(peaks, n = 22) {
  if (!peaks || !peaks.length) return [];
  const out = [], step = peaks.length / n;
  for (let i = 0; i < n; i++) { let m = 0; for (let j = Math.floor(i * step); j < Math.max(Math.floor(i * step) + 1, Math.floor((i + 1) * step)) && j < peaks.length; j++) m = Math.max(m, peaks[j] || 0); out.push(Math.round(m * 100) / 100); }
  return out;
}
export const volFromDrag = (start, dy, span = 150) => Math.max(0, Math.min(1.5, Math.round((start - dy / span * 1.5) * 100) / 100)); // вверх (dy < 0) — громче
const pctOf = (v) => Math.round(v * 100);

/* ---------- значки классов (линии, цвет — от класса через токены) ---------- */
const IC = {
  drums: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="8" rx="8" ry="3"/><path d="M4 8v8c0 1.7 3.6 3 8 3s8-1.3 8-3V8M3 3l6 4M21 3l-6 4"/></svg>',
  bass: '<svg viewBox="0 0 24 24"><path d="M15 3l6 6-9 9a4 4 0 1 1-5.7-5.7z"/><path d="M14 7l3 3"/></svg>',
  guitar: '<svg viewBox="0 0 24 24"><path d="M19 3l2 2-7 7"/><path d="M12 10a4 4 0 0 0-5.5 1.5A3.5 3.5 0 0 0 4 15a4 4 0 1 0 6 4 3.5 3.5 0 0 0 3.5-2.5A4 4 0 0 0 15 11z"/></svg>',
  keys: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v8M12 5v8M16 5v8M8 19v-6M12 19v-6M16 19v-6"/></svg>',
  vocals: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6"/></svg>',
  strings: '<svg viewBox="0 0 24 24"><path d="M6 20c-2-5-1-12 4-15 2 3 4 5 4 9 0 3-2 5-4 6"/><path d="M4 21 20 3M9 15l4 1"/></svg>',
  click: '<svg viewBox="0 0 24 24"><path d="M9 3h6l3 16H6z"/><path d="M12 14 17 6M5 19h14"/></svg>',
  guide: '<svg viewBox="0 0 24 24"><path d="M4 12h3l2-6 3 12 3-8 2 4h3"/></svg>',
  other: '<svg viewBox="0 0 24 24"><path d="M4 12h3l2-5 3 10 3-7 2 4h3"/></svg>',
};
const I = {
  vol: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 4 3 20h18z"/><path d="M12 10v4M12 17v.5"/></svg>',
};

/* ---------- вид ---------- */
// deps: { ctx: () => ctx, st, cur, rows(t) → записи дорожек, mixSet(t,k,v), mixVal(t,k), apply(t) — сохранить и отправить в движок, eng: () => движок }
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
  const saveMaster = (t, v) => { const all = st().pmtm || (st().pmtm = {}); v = Math.max(0, Math.min(1.5, Math.round(v * 100) / 100)); if (v === 1) delete all[t.id]; else all[t.id] = v; };
  const customs = () => (Array.isArray(st().mtpresets) ? st().mtpresets : []);
  const log = (m, l) => C().log('мультитрек: ' + m, l);
  const MUTED = {}; // громкость до выключения — для возврата кнопкой M

  const isMt = (t) => !!t && deps.rows(t).length > 0;
  // итоговые громкости в движок
  const gains = (t) => audibleGains(ofRows(t), mixMap(t), soloOf(t), masterOf(t));
  const pans = (t) => { const o = {}; deps.rows(t).forEach((r) => { o[r.stem.part] = panOf(t, r.stem.part); }); return o; };
  function applyEngine(eng, t) {
    if (!eng || !t) return;
    try { ENGINE.gains(eng, gains(t)); ENGINE.pans(eng, pans(t)); } catch (e) { log('движок не принял микшер: ' + (e && e.message), 'w'); }
  }

  function presetsHTML() {
    const chips = PRESETS.map((p) => '<button class="chip mtp" data-mtp="' + p.id + '">' + esc(tr('mt.p.' + p.id)) + '</button>').join('') +
      customs().map((p, i) => '<button class="chip mtp mtpc" data-mtpc="' + i + '">' + esc(p.n) + '</button>').join('') +
      '<button class="chip mtp mtpadd" data-mtpadd aria-label="' + esc(tr('mt.addTitle')) + '">+ ' + esc(tr('mt.add')) + '</button>';
    return '<div class="mtpre hscroll" role="group" aria-label="' + esc(tr('mt.presets')) + '">' + chips + '</div>';
  }
  function rowHTML(t, r, size) {
    const k = r.part, v = deps.mixVal(t, k), p = panOf(t, k), s = soloOf(t), nm = label(r.rec), full = size === 'full';
    const pk = miniPeaks(r.rec.peaks);
    const bars = pk.length ? pk.map((h, i) => { const x = 2 + i * 3, y = Math.max(0.8, h * 6.5); return 'M' + x + ' ' + (7 - y).toFixed(1) + 'V' + (7 + y).toFixed(1); }).join('') : 'M2 7H64';
    return '<div class="mtrow" data-mt="' + esc(k) + '" data-cls="' + r.cls + '">' +
      '<span class="mtic" aria-hidden="true">' + (IC[r.cls] || IC.other) + '</span>' +
      '<button class="mtnm" data-mtnm="' + esc(k) + '"><span class="mtnt">' + esc(nm) + '</span><i class="mtwarn" aria-hidden="true">' + I.warn + '</i></button>' +
      '<span class="mtlv" data-mtlv="' + esc(k) + '" aria-hidden="true"><svg viewBox="0 0 66 14" preserveAspectRatio="none"><path d="' + bars + '"/></svg></span>' +
      '<b class="mtv num" data-mtv="' + esc(k) + '">' + pctOf(v) + '</b>' +
      '<button class="ic sm plain mtb mtm" data-mtm="' + esc(k) + '" aria-pressed="' + (v === 0) + '" aria-label="' + esc(tr(v === 0 ? 'mt.unmute' : 'mt.mute', { name: nm })) + '">M</button>' +
      '<button class="ic sm plain mtb mts" data-mts="' + esc(k) + '" aria-pressed="' + s.includes(k) + '" aria-label="' + esc(tr(s.includes(k) ? 'mt.unsolo' : 'mt.solo', { name: nm })) + '">S</button>' +
      '<input class="mtvol" type="range" min="0" max="150" step="5" value="' + pctOf(v) + '" data-mtvol="' + esc(k) + '" aria-label="' + esc(tr('mt.vol', { name: nm })) + '">' +
      (full ? '<label class="mtpanw"><span aria-hidden="true">' + esc(tr('mt.panL')) + '</span><input class="mtpan" type="range" min="-100" max="100" step="5" value="' + Math.round(p * 100) + '" data-mtpan="' + esc(k) + '" aria-label="' + esc(tr('mt.pan', { name: nm })) + '"><span aria-hidden="true">' + esc(tr('mt.panR')) + '</span></label>' : '') +
      '</div>';
  }
  const statHTML = () => '<div class="mtstat l2" data-mtstat role="status" aria-live="polite"></div>';
  // size: 'full' (всё), 'half' (без панорамы)
  function html(t, size = 'full') {
    const rows = ofRows(t);
    return '<div class="mtmix ' + (size === 'full' ? 'full' : 'half') + '" data-mtmix="' + esc(t.id) + '">' + presetsHTML() + '<div class="mtlist">' + rows.map((r) => rowHTML(t, r, size)).join('') + '</div>' + statHTML() +
      '<p class="mthint l2">' + esc(tr('mt.hint')) + '</p></div>';
  }
  // quarter / strip: только наборы и общая громкость
  function compactHTML(t) {
    const m = masterOf(t);
    return '<div class="mtmix mini" data-mtmix="' + esc(t.id) + '">' + presetsHTML() + '<label class="mtmaster"><span class="mtmi" aria-hidden="true">' + I.vol + '</span><input type="range" min="0" max="150" step="5" value="' + pctOf(m) + '" data-mtmaster aria-label="' + esc(tr('mt.master')) + '"></label></div>';
  }

  /* ---------- обновление без перерисовки ---------- */
  function refresh(root, t) {
    if (!t) return;
    const g = gains(t), s = soloOf(t);
    root.querySelectorAll('.mtrow').forEach((row) => {
      const k = row.dataset.mt, v = deps.mixVal(t, k), nm = label(deps.rows(t).find((r) => r.stem.part === k) || { stem: {} });
      const vv = row.querySelector('[data-mtv]'), vol = row.querySelector('[data-mtvol]'), pan = row.querySelector('[data-mtpan]'), m = row.querySelector('[data-mtm]'), so = row.querySelector('[data-mts]');
      if (vv) vv.textContent = pctOf(v);
      if (vol && root.ownerDocument.activeElement !== vol) vol.value = pctOf(v);
      if (pan && root.ownerDocument.activeElement !== pan) pan.value = Math.round(panOf(t, k) * 100);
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
    root.querySelectorAll('.mtrow').forEach((row) => { const e = errs[row.dataset.mt]; row.classList.toggle('err', !!e); row.dataset.why = e ? String(e) : ''; if (e && !LOGGED.has(row.dataset.mt + e)) { LOGGED.add(row.dataset.mt + e); log('дорожка «' + row.dataset.mt + '» не загрузилась: ' + e, 'w'); } });
    if (!box) return;
    let txt = '';
    if (s && s.loading != null && s.loading < 1) txt = tr('mt.loading', { p: Math.round(s.loading * 100) });
    else if (s && s.total && s.full < s.total) txt = tr('mt.quality', { x: s.full, n: s.total });
    if (box.textContent !== txt) box.textContent = txt;
  }
  const LOGGED = new Set();

  /* ---------- действия ---------- */
  function setVol(t, k, v) { deps.mixSet(t, k, v); deps.apply(t); }
  function doPreset(t, p, name) {
    const rows = ofRows(t), mix = mixMap(t);
    const o = applyPreset(rows, mix, p, MUTED[t.id] || {});
    rows.forEach((r) => { if (mix[r.part] === 0 && o[r.part] === 0) return; if (o[r.part] === 0 && mix[r.part] > 0) (MUTED[t.id] ??= {})[r.part] = mix[r.part]; deps.mixSet(t, r.part, o[r.part]); });
    saveSolo(t, []);
    deps.apply(t);
    log('набор «' + name + '»: слышно ' + rows.filter((r) => o[r.part] > 0).length + ' из ' + rows.length + ', ' + deps.rows(t).length + ' дорожек');
  }
  function addCustom(t) {
    const rows = ofRows(t), on = audibleClasses(rows, mixMap(t), soloOf(t));
    promptName(tr('mt.addTitle'), '', (n) => {
      const L = customs().filter((p) => p.n !== n); L.push({ n, on }); st().mtpresets = L;
      deps.apply(t); C().ui.toast(tr('mt.saved', { name: n })); log('свой набор «' + n + '»: ' + on.join(', '));
      const root = deps.root(); if (root) { const bar = root.querySelector('.mtpre'); if (bar) bar.outerHTML = presetsHTML(); }
    });
  }
  function toggleMute(t, k) {
    const v = deps.mixVal(t, k);
    if (v === 0) deps.mixSet(t, k, (MUTED[t.id] || {})[k] || 1); else { (MUTED[t.id] ??= {})[k] = v; deps.mixSet(t, k, 0); }
    deps.apply(t);
  }

  // привязка событий к хосту плеера (один раз)
  function bind(host) {
    if (host.__mt) return () => {}; host.__mt = true;
    const offs = [], on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
    const root = () => host.querySelector('[data-mtmix]');
    deps.root = root;
    const upd = (t) => { const r = root(); if (r) refresh(r, t); };
    on(host, 'click', (e) => {
      const t = deps.cur(); if (!t || !e.target.closest('[data-mtmix]')) return;
      const b = e.target.closest('[data-mtp],[data-mtpc],[data-mtpadd],[data-mtm],[data-mts],[data-mtnm]'); if (!b) return;
      const d = b.dataset;
      if (d.mtp) { doPreset(t, PRESETS.find((p) => p.id === d.mtp), d.mtp); upd(t); }
      else if (d.mtpc != null) { const p = customs()[+d.mtpc]; if (p) { doPreset(t, p, p.n); upd(t); } }
      else if (d.mtpadd != null) addCustom(t);
      else if (d.mtm) { toggleMute(t, d.mtm); upd(t); }
      else if (d.mts) { saveSolo(t, soloToggle(soloOf(t), d.mts)); deps.apply(t); upd(t); }
      else if (d.mtnm) { const row = b.closest('.mtrow'); if (row && row.classList.contains('err')) { const r = deps.rows(t).find((x) => x.stem.part === d.mtnm); C().ui.toast(tr('mt.err', { name: label(r), why: row.dataset.why || '?' })); log('причина показана: ' + d.mtnm + ' — ' + row.dataset.why, 'w'); } }
    });
    on(host, 'input', (e) => {
      const t = deps.cur(); if (!t) return;
      const v = e.target.closest('[data-mtvol]'), p = e.target.closest('[data-mtpan]'), m = e.target.closest('[data-mtmaster]');
      if (v) { setVol(t, v.dataset.mtvol, +v.value / 100); upd(t); }
      else if (p) { savePan(t, p.dataset.mtpan, +p.value / 100); deps.apply(t); upd(t); }
      else if (m) { saveMaster(t, +m.value / 100); deps.apply(t); upd(t); }
    });
    // удержание названия — «только эта» (solo одной дорожки); удержание своего набора — удалить
    onHold(host, '.mtnm', (el) => { const t = deps.cur(); if (!t) return; saveSolo(t, soloOnly(soloOf(t), el.dataset.mtnm)); deps.apply(t); upd(t); });
    onHold(host, '.mtpc', (el) => {
      const t = deps.cur(), i = +el.dataset.mtpc, p = customs()[i]; if (!p || !t) return;
      holdMenu(el, [{ label: tr('mt.delPreset'), danger: true, run: () => { st().mtpresets = customs().filter((_, j) => j !== i); deps.apply(t); const r = root(); if (r) { const bar = r.querySelector('.mtpre'); if (bar) bar.outerHTML = presetsHTML(); } log('набор «' + p.n + '» удалён'); } }], p.n);
    });
    // двойное касание: громкость, панорама, полоска — вернуть (100 % и центр)
    let last = { el: null, at: 0 };
    on(host, 'pointerup', (e) => {
      const el = e.target.closest && e.target.closest('.mtlv, .mtv, .mtvol, .mtpan'); if (!el) return;
      const now = performance.now(), row = el.closest('.mtrow'), t = deps.cur();
      if (last.el === row && now - last.at < 320 && t && row) {
        const k = row.dataset.mt;
        if (el.classList.contains('mtpan')) savePan(t, k, 0); else deps.mixSet(t, k, 1);
        deps.apply(t); upd(t); last = { el: null, at: 0 };
      } else last = { el: row, at: now };
    });
    // смахивание вверх-вниз по полоске уровня — громкость; страница при этом не прокручивается (touch-action: none у полоски)
    let drag = null;
    on(host, 'pointerdown', (e) => {
      const lv = e.target.closest && e.target.closest('.mtlv'), t = deps.cur(); if (!lv || !t || e.button > 0) return;
      const k = lv.dataset.mtlv; drag = { k, y0: e.clientY, v0: deps.mixVal(t, k), id: e.pointerId, moved: false };
      try { lv.setPointerCapture(e.pointerId); } catch { /* */ }
    });
    on(host, 'pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const t = deps.cur(), dy = e.clientY - drag.y0; if (!t || (!drag.moved && Math.abs(dy) < 6)) return;
      drag.moved = true; setVol(t, drag.k, volFromDrag(drag.v0, dy)); upd(t);
    });
    const end = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
    on(host, 'pointerup', end); on(host, 'pointercancel', end);
    // сводка качества и ошибок дорожек — раз в секунду, пока вид открыт
    const iv = setInterval(() => { const r = root(); if (r && !document.hidden) refreshStatus(r); }, 1000);
    offs.push(() => clearInterval(iv));
    return () => { offs.forEach((f) => f()); host.__mt = false; };
  }

  return { isMt, html, compactHTML, refresh, refreshStatus, bind, gains, applyEngine };
}
