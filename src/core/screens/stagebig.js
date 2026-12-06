// Большой вид блоков сцены (слово автора 29.11.2026): блоку дали место — он показывает больше функций.
// Что на какой ступени — таблица tiersOf в src/ui/bigview.js; здесь только разметка и действия этих элементов.
// Звук не создаётся заново: все правки — параметры существующих узлов (пэд, плеер, метроном, движок звуков), плавно и сразу.
// Контекст c даёт экран сцены: { app, audio, S, t, esc, tier(id), render, safe, toast, setBpm, goTo, item, curBpm, … }
import { has } from '../../ui/bigview.js';
import { SOUNDS, CHORD_SET, LAYERS, normalizeDrone, applyFactory, markEdit, layerVolOf } from '../../audio/drone.js';
import { tempoName } from '../../audio/metronome.js';
import { KITS as DRUM_KITS } from '../../audio/stagepads.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pct = (v) => Math.round(v * 100);
// слайдер ряда: подпись, ползунок, значение; data-bgr — ключ действия
const rg = (c, key, label, v, min, max, step, show) => '<label class="sgpfs"><span>' + c.esc(label) + '</span><input type="range" class="sgrng" data-bgr="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '" aria-label="' + c.esc(label) + '"><b class="num">' + (show ? show(v) : pct(v)) + '</b></label>';
const chip = (c, act, on, label, aria) => '<button class="sgchip' + (on ? ' on' : '') + '" data-bg="' + c.esc(act) + '" aria-pressed="' + !!on + '"' + (aria ? ' aria-label="' + c.esc(aria) + '"' : '') + '>' + c.esc(label) + '</button>';
const sec = (c, s) => s ? '<div class="bgx">' + s + '</div>' : '';
const drone = (c) => normalizeDrone(c.app.device.drone);

/* ---------- «Пэд: управление» — все ручки пэда сразу ---------- */
export function padfxBig(c) {
  const tr = c.tier('padfx'), d = drone(c), P = (id) => has('stage', 'padfx', id, tr);
  // основное — всегда: тембр, яркость, эхо; остальное (затухание, слои, созвучие, ширина, зал) — под «Ещё», по умолчанию закрыто
  let h = '', more = '';
  if (P('sound')) h += '<div class="sgpfc" role="group" aria-label="' + c.esc(c.t('big.timbre')) + '">' + Object.keys(SOUNDS).map((k) => chip(c, 'snd:' + k, d.sound === k, c.t('big.snd.' + k))).join('') + '</div>';
  if (P('tone')) {
    h += rg(c, 'p:bright', c.t('big.k.bright'), d.bright, 0, 1, 0.01) + rg(c, 'p:rev', c.t('big.k.rev'), d.rev, 0, 1, 0.01);
    more += rg(c, 'p:fade', c.t('big.k.fade'), d.fade, 0.5, 10, 0.1, (v) => c.t('big.sec', { n: (Math.round(v * 10) / 10).toString().replace('.', ',') }));
  }
  if (P('shimmer')) more += rg(c, 'p:shimmer', c.t('big.k.shimmer'), d.shimmer, 0, 1, 0.01);
  if (P('layers')) more += LAYERS.map((o) => rg(c, 'p:lv' + o, c.t('big.k.lv' + o), layerVolOf(d, o), 0, 1, 0.01)).join('');
  if (P('chord')) more += '<div class="sgpfc bgsc" role="group" aria-label="' + c.esc(c.t('big.chord')) + '">' + CHORD_SET.map((k) => chip(c, 'chd:' + k, d.chord === k, c.t('big.ch.' + k))).join('') + '</div>';
  if (P('color')) more += rg(c, 'p:move', c.t('big.k.move'), d.move, 0, 1, 0.01) + rg(c, 'p:width', c.t('big.k.width'), d.width, 0, 1, 0.01);
  if (P('hall')) {
    more += rg(c, 'p:hall', c.t('big.k.hall'), d.hall, 0, 1, 0.01) + rg(c, 'p:air', c.t('big.k.air'), d.air, 0, 1, 0.01);
    const fx = c.audio.mixer.fx && c.audio.mixer.fx('drone');
    if (fx && fx.trem > 0) more += rg(c, 'p:wave', c.t('big.k.wave'), fx.trem, 0.05, 1, 0.05);
  }
  if (more) {
    const open = !!c.S.padMore;
    h += '<button class="sgchip bgmore' + (open ? ' on' : '') + '" data-bg="pmore" aria-expanded="' + open + '">' + c.esc(c.t(open ? 'big.less' : 'big.more')) + '</button>';
    if (open) h += '<div class="bgmorebox">' + more + '</div>';
  }
  return h;
}

/* ---------- клавиши фона: подписи, октавы, созвучие ---------- */
export function keysBig(c) {
  const tr = c.tier('keys'), d = drone(c), K = (id) => has('stage', 'keys', id, tr);
  let h = '', reg = '';
  // регистры пэда — один сегментный ряд, виден на любой ступени (слово автора 06.12.2026): низ, середина, верх — как у классического инструмента
  reg = '<div class="sgpfc sgseg" role="group" aria-label="' + c.esc(c.t('big.octaves')) + '">' + LAYERS.map((o) => chip(c, 'oct:' + o, d.layers && d.layers[o], c.t('big.reg.' + o))).join('') + '</div>';
  if (K('chord')) h += '<div class="sgpfc" role="group" aria-label="' + c.esc(c.t('big.chord')) + '">' + CHORD_SET.map((k) => chip(c, 'chd:' + k, d.chord === k, c.t('big.ch.' + k))).join('') + '</div>';
  return reg + sec(c, h); // ряд регистров — вне .bgx: он есть на любой ступени
}
export const keyLabelsOn = (c) => has('stage', 'keys', 'labels', c.tier('keys'));

/* ---------- метроном: шаг 5, название темпа, темпы песен, ряд готовых ---------- */
const BPM_PRESETS = [60, 80, 100, 120, 140, 160];
export function tempoBig(c) {
  const tr = c.tier('tempo'), T = (id) => has('stage', 'tempo', id, tr), bpm = Math.round(c.curBpm());
  let h = '';
  if (T('step5')) h += '<button class="sgic txt" data-sgbpm="-5" aria-label="' + c.esc(c.t('stage.bpm') + ' −5') + '">−5</button>' + (T('name') ? '<span class="bgname">' + c.esc(tempoName(bpm)) + '</span>' : '') + '<button class="sgic txt" data-sgbpm="5" aria-label="' + c.esc(c.t('stage.bpm') + ' +5') + '">+5</button>';
  if (T('songs')) {
    const seen = new Set();
    const ch = c.songBpms().filter((x) => (seen.has(x.bpm) ? false : (seen.add(x.bpm), true))).slice(0, 5).map((x) => chip(c, 'bpm:' + x.bpm, bpm === x.bpm, x.bpm + ' · ' + x.title, c.t('big.songBpm', { title: x.title, n: x.bpm })));
    if (ch.length) h += '<div class="sgpfc bgsc" role="group" aria-label="' + c.esc(c.t('big.songTempos')) + '">' + ch.join('') + '</div>';
  }
  if (T('presets')) h += '<div class="sgpfc bgsc" role="group" aria-label="' + c.esc(c.t('big.presets')) + '">' + BPM_PRESETS.map((v) => chip(c, 'bpm:' + v, bpm === v, String(v))).join('') + '</div>';
  return sec(c, h);
}

/* ---------- перемотка минусовки: метки и петля A–B ---------- */
export const marksOf = (c) => {
  const x = c.item(), r = x && x.it.track && c.app.files ? c.app.files.get(x.it.track) : null;
  return (r && Array.isArray(r.marks) ? r.marks : []).filter((m) => m && Number.isFinite(+m.t) && +m.t >= 0).map((m, i) => ({ t: +m.t, name: String(m.name || '').slice(0, 24) || '#' + (i + 1) })).sort((a, b) => a.t - b.t);
};
export const seekTicks = (c) => {
  const tr = c.S.track;
  if (!has('stage', 'seek', 'marks', c.tier('seek')) || !tr || !(tr.duration > 0)) return '';
  return marksOf(c).filter((m) => m.t <= tr.duration).map((m) => '<u class="sgmk" style="left:' + Math.round(m.t / tr.duration * 1000) / 10 + '%"></u>').join('');
};
export function seekBig(c) {
  const tr = c.tier('seek'), S = c.S, Q = (id) => has('stage', 'seek', id, tr), x = c.item();
  if (!x || !x.it.track) return '';
  const lp = S.loop && S.loop.sid === x.s.id ? S.loop : null, f = c.fmtDur;
  let h = '';
  if (Q('loop')) {
    h += '<div class="sgpfc" role="group" aria-label="' + c.esc(c.t('big.loop')) + '">' +
      chip(c, 'la', lp && lp.a != null, 'A' + (lp && lp.a != null ? ' ' + f(lp.a) : ''), c.t('big.loopA')) + chip(c, 'lb', lp && lp.b != null, 'B' + (lp && lp.b != null ? ' ' + f(lp.b) : ''), c.t('big.loopB')) +
      chip(c, 'lo', lp && lp.on, '↻ ' + c.t('big.loop'), c.t('big.loop')) + (lp ? chip(c, 'lx', false, '×', c.t('big.loopClear')) : '') + '</div>';
  }
  if (Q('skip')) h += '<div class="sgpfc" role="group">' + chip(c, 'sk:-10', false, '−10 ' + c.t('big.s'), c.t('big.back10')) + chip(c, 'sk:10', false, '+10 ' + c.t('big.s'), c.t('big.fwd10')) + '</div>';
  if (Q('marks')) {
    const ms = marksOf(c);
    if (ms.length) h += '<div class="sgpfc bgsc" role="group" aria-label="' + c.esc(c.t('big.marks')) + '">' + ms.map((m) => chip(c, 'mk:' + m.t, S.track && Math.abs(S.track.currentTime - m.t) < 1, m.name + ' ' + f(m.t))).join('') + '</div>';
  }
  return sec(c, h);
}
// петля: пока включена, проверка каждые 100 мс (минусовка возвращается на A, дойдя до B); плавных узлов нет — это только currentTime элемента
export function loopSync(c) {
  const S = c.S, on = !!(S.loop && S.loop.on && S.loop.a != null && S.loop.b != null);
  if (!on) { if (S.loopT) { clearInterval(S.loopT); S.loopT = 0; } return; }
  if (S.loopT) return;
  S.loopT = setInterval(() => {
    const lp = S.loop, tr = S.track, x = c.item();
    if (!lp || !lp.on || !x || x.s.id !== lp.sid) { loopSync(c); return; }
    if (!tr) return;
    try { if (tr.currentTime >= lp.b || tr.ended) { tr.currentTime = lp.a; if (tr.paused && S.playing) tr.play().catch(() => {}); S.startedAt = performance.now() - lp.a * 1000; } } catch { /* элемент ещё не готов */ }
  }, 100);
}

/* ---------- плеер: перемотка, громкость, петля, скорость ---------- */
const RATES = [0.75, 0.9, 1, 1.1];
export function playerBig(c) {
  const S = c.S, tr = c.tier('player'), Q = (id) => has('stage', 'player', id, tr);
  if (!S.pl || !S.pl.el) return '';
  const el = S.pl.el, rate = S.plRate || 1;
  let h = '';
  if (Q('skip')) h += '<div class="sgpfc" role="group">' + chip(c, 'pls:-10', false, '−10 ' + c.t('big.s'), c.t('big.back10')) + chip(c, 'pls:10', false, '+10 ' + c.t('big.s'), c.t('big.fwd10')) + '</div>';
  if (Q('loop')) h += '<div class="sgpfc" role="group">' + chip(c, 'pll', el.loop, '↻ ' + c.t('big.repeat'), c.t('big.repeat')) + '</div>';
  if (Q('rate')) h += '<div class="sgpfc" role="group" aria-label="' + c.esc(c.t('big.rate')) + '">' + RATES.map((r) => chip(c, 'plr:' + r, rate === r, '×' + String(r).replace('.', ','))).join('') + '</div>';
  if (Q('vol')) h += rg(c, 'pl:vol', c.t('big.plVol'), c.mixVal('player'), 0, 100, 1, (v) => v);
  return sec(c, h);
}

/* ---------- кнопки-чипы: все пункты ---------- */
export function chipsBig(c, chipFn) {
  const tr = c.tier('chips'), Q = (id) => has('stage', 'chips', id, tr), S = c.S, free = !c.item();
  return (Q('view') && !free ? chipFn('view', S.view === 'list', c.t('big.c.list')) : '') + (Q('pad') ? chipFn('pad', c.droneOn(), c.t('big.c.pad')) : '') +
    (Q('player') ? chipFn('player', !!(S.pl && S.pl.el && !S.pl.el.paused), c.t('big.c.player')) : '') + (Q('pads') ? chipFn('pads', false, c.t('big.c.pads')) : '') + (Q('mix') ? chipFn('mix', false, c.t('stage.mix')) : '');
}

/* ---------- главный блок: прошлая и следующая песня, таймер ---------- */
export function mainBig(c, I) {
  const tr = c.tier('main'), Q = (id) => has('stage', 'main', id, tr), L = c.list(), x = c.item();
  if (!x || L.length < 1 || !(Q('next') || Q('timer'))) return '';
  const next = L[c.S.i + 1], prev = L[c.S.i - 1];
  let h = '<button class="sgic" data-bg="pv"' + (prev ? '' : ' disabled') + ' aria-label="' + c.esc(c.t('big.prev')) + '">' + I.prev + '</button>';
  if (Q('timer')) h += '<span class="bgtimer num" data-bgtimer role="timer" aria-label="' + c.esc(c.t('big.timer')) + '">' + c.fmtDur(c.elapsed()) + '</span>';
  h += '<span class="bgpos num">' + (c.S.i + 1) + '/' + L.length + '</span>';
  h += next ? '<button class="bgnx" data-bg="nx" aria-label="' + c.esc(c.t('stage.next', { title: next.title })) + '"><b>' + c.esc(c.t('stage.next', { title: next.title })) + '</b>' + (Q('meta') && c.nextMeta() ? '<small>' + c.esc(c.nextMeta()) + '</small>' : '') + '</button>' : '<span class="bgnx last">' + c.esc(c.t('big.lastSong')) + '</span>';
  h += '<button class="sgic" data-bg="nx"' + (next ? '' : ' disabled') + ' aria-label="' + c.esc(c.t('big.nextSong')) + '">' + I.next + '</button>';
  return '<div class="bgx bgmain">' + h + '</div>';
}
export const timerPaint = (c) => { const e = c.S.el && c.S.el.querySelector('[data-bgtimer]'); if (e) { const s = c.fmtDur(c.elapsed()); if (e.textContent !== s) e.textContent = s; } };

/* ---------- драм-пэды и звуки: набор ударных и три ручки ---------- */
export function padsBig(c, hasSynth) {
  const tr = c.tier('pads'), Q = (id) => has('stage', 'pads', id, tr), S = c.S;
  let h = '';
  if (Q('kit') && hasSynth) h += '<div class="sgpfc" role="group" aria-label="' + c.esc(c.t('stage.kit')) + '">' + DRUM_KITS.map((k) => chip(c, 'kit:' + k, S.kit === k, c.t('stage.kit.' + k))).join('') + '</div>';
  if (Q('fx') && hasSynth) h += rg(c, 'v:vel', c.t('stage.vel'), Math.round(S.vel * 100), 5, 100, 1, (v) => v) + rg(c, 'v:space', c.t('stage.space'), Math.round(S.space * 100), 0, 100, 1, (v) => v) + rg(c, 'v:echo', c.t('stage.echo'), Math.round(S.echo * 100), 0, 100, 1, (v) => v);
  return sec(c, h);
}

/* ---------- полоса запуска: все громкости по отдельности ---------- */
const MIXK = ['metro', 'pad', 'sounds', 'media'];
export function barBig(c) {
  if (!has('stage', 'bar', 'mixer', c.tier('bar'))) return '';
  return '<div class="bgx bgmix" role="group" aria-label="' + c.esc(c.t('stage.vol')) + '">' + MIXK.map((k) => rg(c, 'm:' + k, c.t('stage.k.' + k), c.knobVal(k), 0, 100, 1, (v) => v)).join('') + '</div>';
}

/* ---------- действия ---------- */
// клик: true — обработан
export function bigClick(c, b) {
  const a = b.dataset.bg, S = c.S, app = c.app, audio = c.audio;
  if (!a) return false;
  const [k, v] = a.split(':'), d = drone(c);
  const retune = () => { if (c.droneOn()) c.safe('pad', () => audio.drone.retune()); }; // смена тембра или слоёв — быстрый кроссфейд 0,4 с, без паузы
  const save = () => { if (app.saveDevice) app.saveDevice(); };
  if (k === 'snd') { if (!(v in SOUNDS)) return true; d.preset = null; d.sound = v; applyFactory(d, v); save(); retune(); c.render(); }
  else if (k === 'chd') { if (!CHORD_SET.includes(v)) return true; d.chord = v; d.fifth = v !== 'root'; save(); if (c.droneOn()) c.safe('pad', () => audio.drone.swap()); c.render(); }
  else if (k === 'oct') {
    const o = +v, L = d.layers || (d.layers = { 2: false, 3: true, 4: false });
    if (L[o] && LAYERS.filter((y) => L[y]).length === 1) { c.toast(c.t('big.needOct')); return true; } // хотя бы один слой должен звучать
    L[o] = !L[o]; d.preset = null; save(); retune(); c.render();
  }
  else if (k === 'bpm') c.setBpm(+v);
  else if (k === 'la' || k === 'lb' || k === 'lo' || k === 'lx') {
    const x = c.item(); if (!x || !S.track) { if (k !== 'lx') c.toast(c.t('big.needTrack')); return true; }
    const lp = S.loop && S.loop.sid === x.s.id ? S.loop : (S.loop = { sid: x.s.id, a: null, b: null, on: false }), t0 = S.track.currentTime;
    if (k === 'la') { lp.a = t0; if (lp.b != null && lp.b <= lp.a + 0.5) lp.b = null; }
    else if (k === 'lb') { if (lp.a == null) lp.a = 0; if (t0 > lp.a + 0.5) lp.b = t0; else c.toast(c.t('big.loopOrder')); }
    else if (k === 'lo') { if (lp.a == null || lp.b == null) { c.toast(c.t('big.loopNeed')); return true; } lp.on = !lp.on; }
    else S.loop = null;
    loopSync(c); c.render();
  }
  else if (k === 'sk') { if (S.track && S.track.duration > 0) { S.track.currentTime = clamp(S.track.currentTime + +v, 0, S.track.duration); S.startedAt = performance.now() - S.track.currentTime * 1000; } }
  else if (k === 'mk') { if (S.track && S.track.duration > 0) { S.track.currentTime = clamp(+v, 0, S.track.duration); S.startedAt = performance.now() - S.track.currentTime * 1000; c.render(); } }
  else if (k === 'pls') { const el = S.pl && S.pl.el; if (el && el.duration > 0) el.currentTime = clamp(el.currentTime + +v, 0, el.duration); }
  else if (k === 'pll') { const el = S.pl && S.pl.el; if (el) { el.loop = !el.loop; c.render(); } }
  else if (k === 'plr') { S.plRate = +v; const el = S.pl && S.pl.el; if (el) { try { el.preservesPitch = true; el.playbackRate = S.plRate; } catch { /* */ } } c.render(); }
  else if (k === 'kit') { S.kit = v; c.saveDrums(); if (S.eng) S.eng.setKit(S.kit); c.render(); }
  else if (k === 'pmore') { S.padMore = !S.padMore; c.render(); }
  else if (k === 'nx') c.goTo(S.i + 1);
  else if (k === 'pv') c.goTo(S.i - 1);
  else return false;
  return true;
}
// ползунок на ходу: true — обработан (подпись обновляется, звук — параметром)
export function bigInput(c, e) {
  const r = e.target.closest && e.target.closest('[data-bgr]');
  if (!r) return false;
  const [k, id] = r.dataset.bgr.split(':'), v = +r.value, S = c.S, audio = c.audio, d = drone(c), o = r.parentElement && r.parentElement.querySelector('b');
  let txt = String(Math.round(v));
  if (k === 'p') {
    if (/^lv\d$/.test(id)) { (d.layerVol ||= {})[id.slice(2)] = v; markEdit(d, 'layerVol'); } else { d[id] = v; if (['bright', 'move', 'width', 'fade', 'rev', 'hall', 'shimmer'].includes(id)) markEdit(d, id); }
    d.preset = null;
    if (id === 'rev') c.safe('pad', () => audio.drone.setReverb(v));
    else if (id === 'hall') c.safe('pad', () => audio.drone.setHall(v));
    else if (id === 'wave') { c.safe('pad', () => audio.mixer.setFx('drone', { trem: v })); d.wave = v; }
    else if (id !== 'fade') c.safe('pad', () => audio.drone.live()); // яркость, подвижность, ширина, шимер, слои — на ходу параметрами
    txt = id === 'fade' ? c.t('big.sec', { n: (Math.round(v * 10) / 10).toString().replace('.', ',') }) : String(pct(v));
  } else if (k === 'v') {
    if (id === 'vel') { S.vel = Math.max(0.05, v / 100); c.saveDrums(); if (S.eng) S.eng.setVel(S.vel); }
    else if (id === 'space') { S.space = v / 100; c.sset('space', S.space); if (S.eng) S.eng.setSpace(S.space); }
    else { S.echo = v / 100; c.sset('echo', S.echo); if (S.eng) S.eng.setEcho(S.echo); }
  } else if (k === 'm') c.knobSet(id, v);
  else if (k === 'pl') { c.mixSet().player = v; c.mixApply('player'); }
  if (o) o.textContent = txt;
  return true;
}
// отпустили ползунок — запомнить (устройство и настройки)
export function bigChange(c, e) {
  const r = e.target.closest && e.target.closest('[data-bgr]');
  if (!r) return false;
  const k = r.dataset.bgr.split(':')[0];
  if (k === 'p' && c.app.saveDevice) c.app.saveDevice();
  else c.app.store.save();
  return true;
}
