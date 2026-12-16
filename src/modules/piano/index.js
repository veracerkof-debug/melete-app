// Пианино: 5–15 белых клавиш, октавы, педаль (Sustain → Hold → выкл), два ряда, поворот всего экрана,
// панель звука — всегда сверху над клавишами (в двух рядах и маленьких окнах — шторкой).
// Поворот: кнопка поворачивает весь экран инструмента вместе с надписями (телефон держат горизонтально);
// сторону подсказывает наклон телефона — повернули как удобно, и при выключенном автоповороте положение остаётся.
// Перенесено из legacy/practice.html (pianoHTML, pianoAfter, kbHTML, обработчики клавиш, pianoSheet).
import { bleed } from '../../ui/bleed.js'; // клавиатура до краёв окна
import './piano.css';
import ru from './i18n/ru.json';
import uz from './i18n/uz.json';
import en from './i18n/en.json';
import el from './i18n/el.json';
import { pianoPatch, pianoLayer, PRESETS } from '../../audio/synth.js';
import { synBody, synBind, synthSheet } from './synth-panel.js';
import { kbHTML, lastWhite } from '../../ui/keyboard.js';
import { mName } from '../../music/notes.js';
import { voiceLines } from '../../ui/voicelines.js';
import { onHold } from '../../ui/hold.js';

import meta, { ICON } from './meta.js';
const I = {
  minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  wave: '<svg viewBox="0 0 24 24"><path d="M3 12c2-5 4-5 6 0s4 5 6 0 4-5 6 0"/></svg>',
  dual: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4" width="17" height="7" rx="1.5"/><rect x="3.5" y="13" width="17" height="7" rx="1.5"/></svg>',
  rot: '<svg viewBox="0 0 24 24"><rect x="7" y="3.5" width="10" height="17" rx="2"/><path d="M20.5 8.5a6 6 0 0 1-3 5.2M3.5 15.5a6 6 0 0 1 3-5.2"/></svg>',
  lines: '<svg viewBox="0 0 24 24"><path d="M4 20V13c0-3 3-3 3-6V4M12 20v-5c0-2 4-3 4-6V4M20 20V4"/></svg>',
};

let host = null, ctx = null, size = 'full', ro = null, unbindSyn = () => {}, unsubShared = () => {};
// педаль: 0 — выкл, 1 — Sustain (отпущенная нота звучит долгим хвостом, как с педалью пианино), 2 — Hold (нота держится)
const PEDAL = ['off', 'sus', 'hold'];
const offs = [], ptr = new Map(), hold = { mode: 0, k: new Map() };
// MIDI: ноты с клавиатуры и из записи (id → { key, m }) и сколько раз подсвечена клавиша
const mi = new Map(), lit = new Map();
let lastW = 0; // ширина окна при последней отрисовке: на компьютере от неё число клавиш
let lastFit = 0; // сколько белых клавиш помещалось в окно при последней отрисовке

const P = () => ctx.store.all();
const rotated = () => false; // поворачивается весь экран (rotate ниже), клавиатура внутри окна — нет
// линии голосов над клавишами (src/ui/voicelines.js) — отдельный режим, включается кнопкой (слово автора 04.11: графика
// и ручки на телефоне вместе не помещаются): вместо панели звука — линии, ручки — шторкой по кнопке «Звук»
const linesOn = () => !!P().vl && size !== 'strip';
// панель эффектов — кроме двух рядов и режима линий; на низком окне (телефон на боку) — нет: крутилки сжимали клавиши
// в полоску (слово автора 14.11.2026), звук тогда — кнопкой «Звук» в шторке
const TALL = 400;
const tall = () => !host || !host.clientHeight || host.clientHeight >= TALL;
// Панель ручек — по кнопке, не по умолчанию (слово автора 18.11.2026: клавиатура — вся рабочая поверхность, ручки её съедали)
const panelOn = () => size === 'full' && !!P().panel && !P().dual && !linesOn() && tall();
let lastTall = true;
let vl = null;

/* ---------- разметка ---------- */

function view() {
  const { t, ui } = ctx, p = P(), m0 = 12 * (p.oct + 1), full = size === 'full', rot = rotated(), dual = full && p.dual;
  const hl = ctx.shared.get('highlight');
  const pk = (attrs, icon, lab, on, cap) => '<button class="pk' + (on ? ' on' : '') + '" ' + attrs + ' aria-label="' + lab + '" title="' + lab + '"' + (cap ? ' data-cap="' + cap + '"' : '') +
    (on != null ? ' aria-pressed="' + !!on + '"' : '') + '>' + icon + '</button>';
  // компьютер, широкое окно: клавиш столько, сколько помещается (≈ 58 px на белую), но не меньше выбранного —
  // на клавиатуре компьютера две с половиной октавы, их видно целиком
  const wpx = host ? host.clientWidth : 0;
  lastW = wpx;
  // узкое окно (четверть, полоса): клавиш столько, сколько помещается целиком (≥ 30 px на белую) — иначе часть уезжала
  // за край под прокрутку, которую на клавиатуре пальцем не сделать
  const fit = wpx > 0 && !rot ? Math.max(5, Math.floor((wpx - 28) / 30)) : 99;
  lastFit = fit; lastTall = tall();
  const nw = ctx.desk && ctx.desk() && wpx > 900 ? Math.max(p.size, Math.min(29, Math.floor(wpx / 58))) : Math.min(p.size, fit);
  const bar = '<div class="pbar"><div class="pgrp">' + pk('data-step="poct" data-d="-1"', '‹', t('octDown')) + '<span class="num pval">' + mName(m0) + '–' +
    mName(lastWhite(m0, nw)) + '</span>' + pk('data-step="poct" data-d="1"', '›', t('octUp')) + '</div><div class="pgrp">' +
    pk('data-step="pkeys" data-d="-1"', I.minus, t('keysLess')) + pk('data-step="pkeys" data-d="1"', I.plus, t('keysMore')) +
    // «Звук» — всегда (раньше при панели ручек кнопка пропадала, и выключить панель было нечем); нажата, когда ручки на экране
    pk('data-x="psound"', I.wave, t('sound'), full ? panelOn() : null) +
    (full ? '<button class="pk txt2' + (hold.mode ? ' on' : '') + '" data-x="phold" aria-pressed="' + !!hold.mode + '" aria-label="' + ui.esc(t('pedal.' + PEDAL[hold.mode])) + '" title="' + ui.esc(t('pedal.' + PEDAL[hold.mode])) + '">' + '<i class="bareic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 20h12M9 20l2-12h2l2 12" style="fill:none;stroke:currentColor;stroke-width:2"/>' + (hold.mode === 2 ? '<circle cx="12" cy="5" r="2" style="fill:currentColor"/>' : '') + '</svg></i><span class="bt">' + t('pedal.bt' + hold.mode) + '</span></button>' +
      pk('data-x="pdual"', I.dual, t('dual'), !!p.dual) + pk('data-x="prot"', I.rot, t('rotate'), !!p.rot) : '') + (size !== 'strip' ? pk('data-x="plines"', I.lines, t('lines'), linesOn()) : '') + '</div></div>';
  const hlBtn = hl ? '<button class="pk txt on hlp" data-x="hloff" aria-label="' + t('hlOff') + '">' + ui.esc(hl.label) + ' ×</button>' : '';
  const kb = (m) => kbHTML(m, nw, hl ? hl.pcs : null, hl ? hl.root : null, ctx.keyLabel);
  const syn = panelOn() ? '<div class="psyn">' + synBody(ctx, true) + '</div>' : '';
  // строка кнопок (октава, клавиш, Hold…) — на своём месте, над клавишами (слово автора 06.11.2026: её не трогать)
  const inner = '<div class="pwrap' + (syn ? ' wsyn' : '') + '">' + syn + hlBtn + bar +
    (linesOn() ? '<canvas class="pvl" aria-hidden="true"></canvas>' : '') + '<div class="kbs">' + (syn || linesOn() ? '' : '<div class="lastnote num" id="lastnote" aria-live="polite"></div>') + (dual ? kb(m0 + 12) : '') + kb(m0) + '</div></div>';
  return rot ? '<div class="protbox"><div class="prot' + (p.rotDir === 'l' ? ' l' : '') + '">' + inner + '</div></div>' : inner;
}

// Высота клавиш по размеру окна (прототип: pianoAfter)
function layout() {
  if (!host) return;
  const box = host.querySelector('.protbox') || host, cs = getComputedStyle(host);
  let W = box.clientWidth, H = box.clientHeight;
  if (box === host) { W -= parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight); H -= parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom); }
  if (!W || !H) return;
  const rot = host.querySelector('.prot');
  if (rot) { rot.style.width = H + 'px'; rot.style.height = W + 'px'; [W, H] = [H, W]; }
  const kbs = [...host.querySelectorAll('.pwrap .kb')];
  if (!kbs.length) return;
  // клавиатура — до краёв окна: поля рамки сессии (по бокам и снизу) возвращаются ей; в полосе клавиши и так рядом с ‹ ›
  const kbsEl = host.querySelector('.kbs'), padB = size === 'strip' || rot ? 0 : bleedPad();
  if (kbsEl && !rot && size !== 'strip') { bleed(kbsEl); W = kbsEl.clientWidth || W; H += padB; }
  const n = parseInt(kbs[0].style.getPropertyValue('--n'), 10) || 8, bar = host.querySelector('.pbar'), hl = host.querySelector('.hlp');
  // полный экран: клавиши — на всю высоту (две клавиатуры — пополам), без панели и полей
  if (host.closest('.tview.pure, .pfull')) { kbs.forEach((k) => (k.style.height = Math.floor(H / kbs.length) + 'px')); markHeld(); return; }
  const cvl = host.querySelector('.pvl');
  const side = size === 'strip'; // полоса: октава ‹ › — сбоку от клавиш, не над ними
  const used = (bar && !side ? bar.offsetHeight + 8 : 0) + (hl && !side ? hl.offsetHeight + 6 : 0) + (side ? 4 : 24), avail = (H - used) / kbs.length - (kbs.length > 1 ? 8 : 0);
  const ps = host.querySelector('.psyn');
  // в малых окнах сессии клавиши выше (до 7 ширин, как настоящие ≈ 6,4): иначе узкое окно оставляет пустую половину
  let kh = Math.round(Math.max(Math.min(96, avail), Math.min((W / n) * (size === 'full' ? 5.2 : 7), avail, 340)));
  // клавиши на всю свободную высоту окна (последняя нота — прозрачной надписью поверх клавиш, касания проходят сквозь)
  if (size === 'full' && !host.querySelector('.psyn, .pvl')) kh = Math.round(Math.max(96, avail)); // низкая полоса — клавиши по её высоте, не выше (иначе уезжали за верх)
  // с панелью эффектов — клавиши ровно в нижней половине, панель занимает всё, что выше
  if (ps) kh = Math.round(Math.max(96, Math.min((W / n) * 6, (H - used) * 0.5)));
  // режим линий — как с панелью: клавиши в нижней части, всё, что выше, — линии (не меньше 60 px)
  if (cvl) {
    kh = Math.round(Math.max(96, Math.min((W / n) * 6, (H - used - 60 * (kbs.length > 1 ? 1 : 1)) / kbs.length - (kbs.length > 1 ? 8 : 0), (H - used) * (kbs.length > 1 ? 0.33 : 0.5))));
    cvl.style.height = Math.max(60, Math.floor(H - used - kh * kbs.length - (kbs.length > 1 ? 8 : 0) - 4)) + 'px';
  }
  kbs.forEach((k) => (k.style.height = kh + 'px'));
  markHeld();
  linesLayout();
}

// x середины клавиши m над холстом (дробная высота — между соседними клавишами); нижний ряд при двух рядах
let keyX = new Map();
function linesLayout() {
  const cv = host && host.querySelector('.pvl');
  if (!cv) { if (vl) { vl.destroy(); vl = null; } return; }
  const r = cv.getBoundingClientRect(), kb = [...host.querySelectorAll('.kbs .kb')].pop();
  keyX = new Map();
  if (kb) kb.querySelectorAll('[data-m]').forEach((k) => { const b = k.getBoundingClientRect(); keyX.set(+k.dataset.m, b.left + b.width / 2 - r.left); });
  const xOf = (m) => {
    const a = Math.floor(m), f = m - a, x0 = keyX.get(a), x1 = keyX.get(a + 1);
    if (x0 == null) { const ks = [...keyX.keys()]; if (!ks.length) return 0; const lo = Math.min(...ks), hi = Math.max(...ks); return m < lo ? -8 : m > hi ? r.width + 8 : 0; }
    return x1 == null || !f ? x0 : x0 + (x1 - x0) * f;
  };
  if (!vl || vl.cv !== cv) { if (vl) vl.destroy(); vl = voiceLines(cv, { dir: 'up', span: 2.6, xOf, width: 2.6 }); vl.cv = cv; }
  else { vl.set('xOf', xOf); vl.layout(); }
}
const vOn = (id, m, v) => { if (vl) vl.on(id, m, v); };
const vOff = (id) => { if (vl) vl.off(id); };

function bleedPad() { const pane = host && host.closest('.pane'); return pane ? Math.max(0, Math.round(parseFloat(getComputedStyle(pane).paddingBottom) || 0)) : 0; }

function markHeld() {
  host.querySelectorAll('.kb [data-m]').forEach((k) => { k.classList.toggle('held', hold.k.has(+k.dataset.m)); if (lit.has(+k.dataset.m)) k.classList.add('down'); });
}

function render() {
  if (!host) return;
  unbindSyn();
  unbindSyn = () => {};
  host.innerHTML = view();
  const ps = host.querySelector('.psyn');
  if (ps) unbindSyn = synBind(ctx, ps, true, { rerender: () => { ps.innerHTML = synBody(ctx, true); } });
  requestAnimationFrame(layout);
}

/* ---------- клавиши ---------- */

function showNote(m) {
  const ln = host && host.querySelector('#lastnote');
  if (ln) ln.textContent = mName(m);
}

// Выразительность по высоте пальца на клавише: где коснулись — «как сыграно» (0,5); вверх — ярче и громче, вниз — мягче (synth.expr)
const exprOf = (el, y0, y) => { const r = el.getBoundingClientRect(); return r.height > 0 ? 0.5 + (y0 - y) / (r.height * 0.6) : 0.5; };

function noteOn(k, pid) {
  const m = +k.dataset.m, key = 'p' + pid + '_' + m + '_' + performance.now();
  k.classList.add('down');
  ctx.audio.synth.on(m, key, { bus: 'piano' });
  showNote(m);
  ctx.midi.ev({ k: 'on', id: key, m, v: 0.8 });
  vOn(key, m, 0.8);
  return key;
}

function noteOff(p) {
  p.el.classList.remove('down');
  ctx.audio.synth.off(p.key);
  ctx.midi.ev({ k: 'off', id: p.key });
  vOff(p.key);
}

/* ---------- MIDI: клавиатура и воспроизведение записи ---------- */

function light(m, d) {
  const n = Math.max(0, (lit.get(m) || 0) + d);
  if (n) lit.set(m, n); else lit.delete(m);
  const k = host && host.querySelector('.kb [data-m="' + m + '"]');
  if (k) k.classList.toggle('down', n > 0);
}
function midiIn(e) {
  if (!ctx) return;
  const syn = ctx.audio.synth;
  if (e.k === 'on') {
    if (!ctx.audio.unlock()) return;
    const m = Math.max(0, Math.min(127, Math.round(e.m))), key = 'mi' + e.id;
    if (mi.has(e.id)) { syn.off(mi.get(e.id).key, true); light(mi.get(e.id).m, -1); vOff(mi.get(e.id).key); }
    syn.on(m, key, { bus: 'piano', vel: e.v });
    mi.set(e.id, { key, m });
    vOn(key, m, e.v);
    light(m, 1);
    showNote(m);
  } else if (e.k === 'off') {
    const v = mi.get(e.id);
    if (!v) return;
    mi.delete(e.id);
    if (e.r) syn.release(v.key); else syn.off(v.key);
    light(v.m, -1);
    vOff(v.key);
  }
}
function midiStop() {
  if (!ctx) return;
  mi.forEach((v) => { ctx.audio.synth.off(v.key); light(v.m, -1); vOff(v.key); });
  mi.clear();
}

// Sustain → Hold → выкл. Из Hold — удержанные ноты отпускаются долгим хвостом
function holdToggle() {
  hold.mode = (hold.mode + 1) % PEDAL.length;
  if (hold.mode !== 2) { hold.k.forEach((key) => { ctx.audio.synth.release(key); ctx.midi.ev({ k: 'off', id: key, r: true }); vOff(key); }); hold.k.clear(); }
  ctx.midi.ev({ k: 'ped', v: hold.mode === 1 ? 1 : 0 });
  ctx.ui.toast(ctx.t('pedal.' + PEDAL[hold.mode]));
}

function bind() {
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const syn = ctx.audio.synth;

  on(host, 'pointerdown', (e) => {
    const k = e.target.closest('.kb [data-m]');
    if (!k) return;
    e.preventDefault();
    if (!ctx.audio.unlock()) { ctx.ui.toast(ctx.t('noAudio')); return; }
    if (hold.mode === 2) { // Hold: нажатие включает ноту, повторное — выключает
      const m = +k.dataset.m;
      if (hold.k.has(m)) { syn.off(hold.k.get(m)); ctx.midi.ev({ k: 'off', id: hold.k.get(m) }); vOff(hold.k.get(m)); hold.k.delete(m); k.classList.remove('held'); }
      else { const key = 'ph' + m + '_' + Date.now(); syn.on(m, key, { hold: true, bus: 'piano' }); hold.k.set(m, key); k.classList.add('held'); showNote(m); ctx.midi.ev({ k: 'on', id: key, m, v: 0.8 }); vOn(key, m, 0.8); }
      return;
    }
    ptr.set(e.pointerId, { el: k, key: noteOn(k, e.pointerId), y0: e.clientY, ex: 0.5 });
  });
  // Скольжение пальцем по клавишам
  on(window, 'pointermove', (e) => {
    const p = ptr.get(e.pointerId);
    if (!p) return;
    const el = document.elementFromPoint(e.clientX, e.clientY), k = el && el.closest ? el.closest('.kb [data-m]') : null;
    if (k && k !== p.el && host.contains(k)) { noteOff(p); ptr.set(e.pointerId, { el: k, key: noteOn(k, e.pointerId), y0: e.clientY, ex: 0.5 }); return; }
    // тот же палец на той же клавише: вверх — ярче и громче, вниз — тише; шаг не чаще заметной разницы
    if (p.y0 != null && hold.mode !== 2) {
      const x = Math.max(0, Math.min(1, exprOf(p.el, p.y0, e.clientY)));
      if (Math.abs(x - p.ex) >= 0.03) { p.ex = x; syn.expr(p.key, x); }
    }
  });
  // Sustain: отпущенная клавиша не глушится — звук уходит долгим хвостом
  const up = (e) => {
    const p = ptr.get(e.pointerId);
    if (p) { if (hold.mode === 1) { p.el.classList.remove('down'); syn.release(p.key); ctx.midi.ev({ k: 'off', id: p.key, r: true }); vOff(p.key); } else noteOff(p); ptr.delete(e.pointerId); }
    // страховка (отчёт автора 06.11.2026: нота звучала бесконечно без Hold): пальцев на клавишах нет, педали нет —
    // ни одна нота касания не звучит; сработала — в журнал, чтобы найти, откуда нота
    if (!ptr.size && !hold.mode && syn.offWhere) { const n = syn.offWhere((k) => /^p\d/.test(k)); if (n) ctx.log('страховка: отпущено нот касания — ' + n, 'w'); }
  };
  on(window, 'pointerup', up);
  on(window, 'pointercancel', up);
  // Приложение ушло в фон или потеряло фокус при нажатой клавише (звонок, шторка, жест системы): pointerup не придёт — все ноты касания
  // отпускаются сами (отчёт автора 21.11.2026: нота не затихала)
  const dropAll = () => {
    ptr.forEach((p) => { p.el.classList.remove('down'); syn.off(p.key); ctx.midi.ev({ k: 'off', id: p.key }); vOff(p.key); });
    ptr.clear();
  };
  on(document, 'visibilitychange', () => { if (document.hidden) dropAll(); });
  on(window, 'blur', dropAll);

  // удержать «Звук» — панель ручек над клавишами (и обратно); по умолчанию клавиатура занимает всё окно
  onHold(host, '[data-x="psound"]', () => { const p = P(); p.panel = !p.panel; ctx.store.save(); render(); });
  on(host, 'click', (e) => {
    const st = e.target.closest('[data-step]');
    const p = P();
    if (st) {
      const d = +st.dataset.d;
      if (st.dataset.step === 'poct') p.oct = Math.max(0, Math.min(7, p.oct + d));
      else p.size = Math.max(5, Math.min(15, p.size + d));
      ctx.store.save();
      render();
      return;
    }
    const x = e.target.closest('[data-x]');
    if (!x) return;
    const a = x.dataset.x;
    if (a === 'psound') synthSheet(ctx, undefined, size === 'full' ? { on: () => !!P().panel, set: (v) => { P().panel = v; ctx.store.save(); render(); } } : null);
    else if (a === 'phold') { holdToggle(); render(); }
    else if (a === 'pdual') { p.dual = !p.dual; ctx.store.save(); render(); }
    else if (a === 'plines') { p.vl = !linesOn(); ctx.store.save(); render(); }
    // Поворот — только по кнопке: выкл → вправо → влево → выкл (сам по наклону телефона больше не переворачивается)
    else if (a === 'prot') {
      if (!p.rot) { p.rot = true; p.rotDir = 'r'; } else if (p.rotDir !== 'l') p.rotDir = 'l'; else p.rot = false;
      ctx.store.save(); render(); dispatchEvent(new Event('melete:rot'));
      ctx.ui.toast(ctx.t(p.rot ? (p.rotDir === 'l' ? 'rotL' : 'rotR') : 'rotOff'));
    }
    else if (a === 'hloff') ctx.shared.set('highlight', null);
  });
}

export default {
  ...meta,
  // MIDI: запись игры, воспроизведение в самом пианино, MIDI-клавиатура (src/core/midi.js)
  midiIn, midiStop,
  onPure() { requestAnimationFrame(layout); },
  // Поворот: весь экран инструмента (и сессии) поворачивается, пока пианино в окне; если экран уже
  // горизонтальный (автоповорот телефона), поворачивать нечего
  rotate: (c) => { const p = c.store.all(); return p.rot && innerHeight > innerWidth ? (p.rotDir === 'l' ? 'l' : 'r') : null; },
  status(c) {
    const p = c.store.all(), nm = (s) => s.name || c.t('pre.' + (PRESETS[s.preset] ? s.preset : 'piano')), L = pianoLayer(p);
    const sound = nm(pianoPatch(p)) + (L ? ' + ' + nm(L) : '');
    return c.t('status', { range: mName(12 * (p.oct + 1)), sound });
  },
  mount(el, c, sz = 'full') {
    host = el; ctx = c; size = sz;
    if (ctx.audio.synth.preload) ctx.audio.synth.preload(); // записи рояля — заранее, пока смотрят на клавиши
    render();
    bind();
    // ширина сильно изменилась (окно компьютера растянули) — клавиш стало больше или меньше: перерисовать
    ro = new ResizeObserver(() => { const w = host ? host.clientWidth : 0, fit = w > 0 ? Math.max(5, Math.floor((w - 28) / 30)) : 99; if (host && ((ctx.desk && ctx.desk() && Math.abs(w - lastW) > 58) || (Math.min(P().size, fit) !== Math.min(P().size, lastFit) && !rotated()) || tall() !== lastTall)) render(); else layout(); });
    ro.observe(host);
    unsubShared = ctx.shared.subscribe((k) => { if (k === 'highlight') render(); });
    // подписи клавиш компьютера: сменилась октава (↑ ↓) или режим компьютера — перерисовать клавиши
    const re = () => render();
    window.addEventListener('melete:qwerty', re); window.addEventListener('melete:desk', re);
    offs.push(() => { window.removeEventListener('melete:qwerty', re); window.removeEventListener('melete:desk', re); });
  },
  resize(sz) { size = sz; render(); },
  unmount() {
    ro && ro.disconnect();
    unsubShared();
    unbindSyn();
    offs.splice(0).forEach((f) => f());
    ptr.forEach((p) => ctx.audio.synth.off(p.key));
    ptr.clear();
    midiStop(); // ноты с MIDI-клавиатуры не остаются звучать
    if (vl) { vl.destroy(); vl = null; }
    // Hold переживает закрытие окна: удержанные ноты звучат, пока занимаются другим инструментом
    // (выключить — кнопкой Hold, когда пианино снова открыто, или звуком пианино в микшере)
    host = null;
  },
};
