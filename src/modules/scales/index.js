// «Гаммы» — помощник по гаммам для гитаристов (слово автора 10.12.2026). Гриф показывает ТОЛЬКО следующую нужную ноту (и палец),
// а не всю гамму: хроматика с 5-го лада (5, 6, 7, 8 на 6-й струне, затем на 5-й и так до 1-й, вверх и вниз), мажор, минор. Два
// способа: «Ждать ноту» (без спешки — следующая зажигается, когда сыграна нужная) и «Под метроном» (нота на долю или на полдоли).
// Играемое слушает микрофон (высота каждой ноты). Нет микрофона — «Сыграл». Логика — src/music/scaletrain.js; уроки — music/course.js.
import meta from './meta.js';
import './scales.css';
import { SCALE_COURSE, chromaticPath, scalePath, pathOf, fingerOf, baseFret, viewOf, stepHeard, noteName, NAMES } from '../../music/scaletrain.js';
import { createArp } from '../../music/chordtrain.js';
import { normalizeProg, findLesson, nextLesson, recordLesson } from '../../music/course.js';
import { courseHTML, lessonBarHTML, resultHTML } from '../../ui/course.js';
import { fretSVG } from '../../ui/fretsvg.js';
import { yin } from '../../audio/pitch.js';

let host = null, ctx = null, size = 'full', S = null;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const st = () => ctx.store.all();
const prog = () => { const p = normalizeProg(st().course || (st().course = {})); if (!p.pl) p.pl = 1; return p; };
const view = () => (st().view === 'free' ? 'free' : 'course');
const lname = (id) => { const l = findLesson(SCALE_COURSE, id); return l ? ctx.t('ls.' + id) : id; };
const cname = (id) => ctx.t('lch.' + id);
const TICK = 40;

/* ---------- главный экран ---------- */

function homeHTML() {
  const { t } = ctx, v = view();
  const seg = '<div class="seg crsmode" role="group" data-seg="sview" aria-label="' + esc(t('view')) + '">' + ['course', 'free'].map((k) => '<button type="button" data-v="' + k + '" aria-pressed="' + (v === k) + '">' + esc(t('v.' + k)) + '</button>').join('') + '</div>';
  return '<div class="scwrap">' + seg + (v === 'course' ? courseHTML({ course: SCALE_COURSE, p: prog(), t, esc, title: lname, chTitle: cname, now: Date.now(), book: false }) : freeHTML()) + '</div>';
}
function conf() { const s = st(); return { kind: ['chrom', 'major', 'minor'].includes(s.kind) ? s.kind : 'chrom', root: Number.isInteger(s.root) ? s.root : 0, dir: ['up', 'down', 'updown'].includes(s.dir) ? s.dir : 'updown', mode: s.mode === 'metro' ? 'metro' : 'free', bpm: s.bpm || 60, sub: s.sub === 2 ? 2 : 1, start: s.start || 5 }; }
function freeHTML() {
  const { t } = ctx, c = conf();
  const chips = (key, list, cur, label) => '<div class="scrow">' + list.map((k) => '<button class="scchip' + (k === cur ? ' on' : '') + '" data-x="set" data-k="' + key + '" data-v="' + k + '" aria-pressed="' + (k === cur) + '">' + esc(label(k)) + '</button>').join('') + '</div>';
  return '<div class="scfree">' +
    chips('kind', ['chrom', 'major', 'minor'], c.kind, (k) => t('k.' + k)) +
    (c.kind === 'chrom' ? chips('start', [1, 3, 5, 7, 9, 12], c.start, (k) => t('start', { n: k })) : '<div class="bgey l">' + esc(t('root')) + '</div>' + chips('root', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], c.root, (k) => NAMES[k])) +
    '<div class="bgey l">' + esc(t('dir')) + '</div>' + chips('dir', ['up', 'down', 'updown'], c.dir, (k) => t('d.' + k)) +
    '<div class="bgey l">' + esc(t('how')) + '</div>' + chips('mode', ['free', 'metro'], c.mode, (k) => t('h.' + k)) +
    (c.mode === 'metro' ? '<div class="scrow"><span class="scbpm"><button class="ic sm" data-x="fbpm" data-d="-5" aria-label="' + esc(t('slower')) + '">−</button><b class="num">' + c.bpm + '</b><button class="ic sm" data-x="fbpm" data-d="5" aria-label="' + esc(t('faster')) + '">+</button></span>' +
      chips('sub', [1, 2], c.sub, (k) => t('sub.' + k)).replace('<div class="scrow">', '<div class="scrow" style="margin-left:auto">') + '</div>' : '') +
    '<button class="btn fill block" data-x="fgo">' + esc(t('play')) + '</button></div>';
}

/* ---------- занятие ---------- */

const cur = () => S.path[S.i];
function practiceHTML() {
  const { t } = ctx, c = cur(), base = baseFret(S.path), next = S.path[S.i + 1] || null;
  const head = S.kind === 'lesson'
    ? lessonBarHTML({ t, esc, name: lname(S.lesson.id), i: S.i, n: S.path.length, review: false })
    : '<div class="crslb"><span class="crslbn">' + esc(S.title) + '</span><span class="num">' + Math.min(S.i + 1, S.path.length) + '/' + S.path.length + '</span><button class="ic sm crsx" data-x="stop" aria-label="' + esc(t('stop')) + '"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button><i class="crslbbar" style="--p:' + (S.path.length ? S.i / S.path.length : 0) + '"></i></div>';
  const fin = fingerOf(c.fret, base);
  return head + '<div class="scprac"><div class="scname num" data-scname>' + esc(noteName(c.midi)) + '<small data-scpos>' + esc(posText()) + '</small></div>' +
    '<div class="scfb" data-scfb>' + fretSVG({ view: S.view, cur: c, next: S.hints ? next : null, done: S.path.slice(Math.max(0, S.i - 3), S.i), finger: S.chrom ? fin : 0, label: noteName(c.midi) }) + '</div>' +
    '<div class="scstat" data-scstat role="status" aria-live="polite">' + esc(statusText()) + '</div>' +
    (S.mode === 'metro' ? '<div class="scbeats" data-scbeats aria-hidden="true">' + [0, 1, 2, 3].map(() => '<i></i>').join('') + '</div>' : '') +
    '<div class="scbtns"><button class="btn" data-x="listen">' + esc(t('listen')) + '</button>' + (S.manual && S.mode === 'free' ? '<button class="btn fill" data-x="manual">' + esc(t('played')) + '</button>' : '') +
    (S.mode === 'free' ? '<button class="btn" data-x="skip">' + esc(t('skip')) + '</button>' : '<span class="scbpm"><button class="ic sm" data-x="bpm" data-d="-5" aria-label="' + esc(t('slower')) + '">−</button><b class="num" data-scbpm>' + Math.round(S.bpm) + '</b><button class="ic sm" data-x="bpm" data-d="5" aria-label="' + esc(t('faster')) + '">+</button></span>') + '</div></div>';
}
const posText = () => ctx.t('pos', { s: cur().str, f: cur().fret });
function statusText() {
  const { t } = ctx;
  if (S.flash) return t('s.ok');
  if (S.manual) return t('s.manual');
  if (S.counting) return t('s.count');
  if (S.heardWrong != null) return t('s.heard', { n: noteName(S.heardWrong) });
  return S.mode === 'metro' ? t('s.follow') : t('s.listen');
}
function paint() {
  if (!S || !host) return;
  const q = (s) => host.querySelector(s), c = cur();
  const stt = q('[data-scstat]'); if (stt) stt.textContent = statusText();
  const nm = q('[data-scname]'); if (nm) nm.firstChild.nodeValue = noteName(c.midi), q('[data-scpos]').textContent = posText();
  const fb = q('[data-scfb]'); if (fb) fb.innerHTML = fretSVG({ view: S.view, cur: c, next: S.hints ? S.path[S.i + 1] || null : null, done: S.path.slice(Math.max(0, S.i - 3), S.i), finger: S.chrom ? fingerOf(c.fret, baseFret(S.path)) : 0, label: noteName(c.midi) });
  const bar = q('.crslbbar'); if (bar) bar.style.setProperty('--p', S.path.length ? S.i / S.path.length : 0);
  const num = q('.crslb .num'); if (num) num.textContent = Math.min(S.i + 1, S.path.length) + '/' + S.path.length;
  const pr = q('.scprac'); if (pr) pr.classList.toggle('good', !!S.flash);
  if (S.mode === 'metro') host.querySelectorAll('[data-scbeats] i').forEach((i, k) => i.classList.toggle('on', k === S.beat));
}

/* ---------- микрофон и слежение ---------- */

async function micOpen() {
  try { S.mic = await ctx.mic.request(); ctx.log('микрофон открыт: ' + S.mic.sampleRate + ' Гц'); }
  catch (e) { S.manual = true; ctx.log('микрофона нет (' + ((e && e.reason) || e) + ') — без проверки', 'w'); ctx.ui.toast(ctx.t(e && e.reason === 'denied' ? 'micDenied' : e && e.reason === 'busy' ? 'micBusy' : 'micNone')); }
}
function armStep() { S.flash = false; S.heardWrong = null; S.tracker = createArp([{ midi: cur().midi }]); }
function tick() {
  if (!S || S.flash || S.done || S.manual || !S.mic) return;
  const hz = yin(S.mic.read(), S.mic.sampleRate, 0.006);
  if (S.mode === 'metro') { if (S.frames) S.frames.push(hz); return; }
  const ev = S.tracker.push(hz);
  if (ev.event === 'ok' || ev.event === 'done') { stepOk(); return; }
  if (ev.event === 'wrong') { S.heardWrong = ev.midi; paint(); }
}
function stepOk() {
  if (!S || S.flash) return;
  S.flash = true; S.ok[S.i] = true; paint();
  const me = S;
  setTimeout(() => { if (S !== me) return; S.flash = false; nextStep(); }, 260);
}
function nextStep() {
  S.i++;
  if (S.i >= S.path.length) { finish(); return; }
  armStep(); paint();
}
function skip() { if (!S) return; S.ok[S.i] = false; nextStep(); }

// «Под метроном»: после такта-приготовления нота зажигается на каждую долю (или полдоли); итог прошлой ноты подводится при смене
function startMetro() {
  const M = ctx.audio.metro;
  S.bpm0 = M.cfg.bpm; M.cfg.bpm = S.bpm; S.counting = true; S.frames = []; S.started = false;
  const beatMs = () => 60000 / M.cfg.bpm, me = S;
  const step = () => {
    if (S !== me || S.done) return;
    if (S.started) { S.ok[S.i] = S.manual ? true : stepHeard(S.frames, cur().midi, 2); S.i++; if (S.i >= S.path.length) { finish(); return; } } else S.started = true;
    S.frames = []; S.heardWrong = null; paint();
  };
  S.offBeat = M.onBeat(({ b, ms }) => setTimeout(() => {
    if (S !== me || S.done) return;
    S.beat = b;
    if (S.counting) { if (b === 0) { S.counting = false; step(); if (S.sub === 2) setTimeout(step, beatMs() / 2); } else paintBeats(); return; }
    step(); if (S.sub === 2) setTimeout(step, beatMs() / 2);
    paintBeats();
  }, Math.max(0, ms || 0)));
  if (!M.running) M.start();
}
function paintBeats() { if (host) host.querySelectorAll('[data-scbeats] i').forEach((i, k) => i.classList.toggle('on', k === S.beat)); }

function cleanup() {
  if (!S) return;
  clearInterval(S.timer);
  if (S.offBeat) { try { S.offBeat(); } catch { /* */ } S.offBeat = null; }
  if (S.mode === 'metro') { const M = ctx.audio.metro; try { if (M.running) M.stop(); if (S.bpm0) M.cfg.bpm = S.bpm0; } catch { /* */ } }
  if (S.mic) { try { S.mic.stop(); } catch { /* */ } S.mic = null; }
}
function stopPractice() { cleanup(); S = null; }
function finish() {
  cleanup();
  const n = S.path.length, ok = S.ok.filter(Boolean).length, score = n ? ok / n : 1;
  S.done = { score, ok, n };
  if (S.kind === 'lesson') { recordLesson(prog(), S.lesson.id, score, Date.now()); ctx.store.save(); }
  ctx.log('гамма: ' + (S.lesson ? S.lesson.id : S.title) + ' · ' + ok + '/' + n + (S.manual ? ' · без микрофона' : ''));
  render();
}
function resultScreen() {
  const { t } = ctx, d = S.done, l = S.lesson, nx = l ? nextLesson(SCALE_COURSE, prog()) : null;
  return '<div class="scwrap">' + resultHTML({ t, esc, name: l ? lname(l.id) : S.title, score: d.score, next: nx && nx.id !== l.id ? nx.id : null, nextName: nx ? lname(nx.id) : '', book: null }) + '</div>';
}

async function start(o) {
  stopPractice();
  const path = o.path;
  S = { kind: o.kind, lesson: o.lesson || null, title: o.title || '', path, mode: o.mode, bpm: o.bpm || 60, sub: o.sub === 2 ? 2 : 1, i: 0, ok: [], manual: false, flash: false, done: null, beat: 0, chrom: !!o.chrom, hints: st().hints !== false, view: viewOf(path), frames: null };
  armStep(); render();
  await micOpen();
  if (!S) return;
  armStep(); render();
  if (S.mode === 'metro') startMetro();
  clearInterval(S.timer); S.timer = setInterval(tick, TICK);
}
function lessonStart(id) {
  const l = findLesson(SCALE_COURSE, id); if (!l) return;
  start({ kind: 'lesson', lesson: l, path: pathOf(l), mode: l.mode, bpm: l.bpm, sub: l.sub, chrom: l.kind === 'chrom' });
}
function freeStart() {
  const c = conf(), path = c.kind === 'chrom' ? chromaticPath({ start: c.start, dir: c.dir }) : scalePath({ root: c.root, type: c.kind, dir: c.dir });
  start({ kind: 'free', path, mode: c.mode, bpm: c.bpm, sub: c.sub, chrom: c.kind === 'chrom', title: c.kind === 'chrom' ? ctx.t('k.chrom') : NAMES[c.root] + ' ' + ctx.t('k.' + c.kind) });
}

function render() {
  if (!host) return;
  host.innerHTML = S ? (S.done ? resultScreen() : practiceHTML()) : homeHTML();
  host.classList.toggle('sclive', !!S);
}

function onClick(e) {
  const b = e.target.closest('[data-x], [data-seg] [data-v]');
  if (!b) return;
  const seg = b.closest('[data-seg]');
  if (seg && !b.dataset.x) { st().view = b.dataset.v; ctx.store.save(); render(); return; }
  const x = b.dataset.x, v = b.dataset.v;
  switch (x) {
    case 'lgo': lessonStart(v); break;
    case 'lagain': if (S && S.lesson) lessonStart(S.lesson.id); else if (S) freeStart(); break;
    case 'lhome': case 'stop': stopPractice(); render(); break;
    case 'lskip': case 'lplace': case 'lrev': { const l = nextLesson(SCALE_COURSE, prog()); if (x === 'lrev' && l) lessonStart(l.id); else render(); break; }
    case 'set': { const k = b.dataset.k; st()[k] = /^\d+$/.test(v) ? +v : v; ctx.store.save(); render(); break; }
    case 'fbpm': st().bpm = Math.max(30, Math.min(200, (st().bpm || 60) + +b.dataset.d)); ctx.store.save(); render(); break;
    case 'fgo': freeStart(); break;
    case 'listen': if (S) ctx.audio.playNote(cur().midi, { dur: 1.2 }); break;
    case 'skip': skip(); break;
    case 'manual': stepOk(); break;
    case 'bpm': if (S) { S.bpm = Math.max(30, Math.min(200, S.bpm + +b.dataset.d)); ctx.audio.metro.cfg.bpm = S.bpm; const el = host.querySelector('[data-scbpm]'); if (el) el.textContent = Math.round(S.bpm); } break;
    default:
  }
}

export default {
  ...meta,
  status: (c) => { const p = normalizeProg(c.store.get('course', {})), n = Object.values(p.done || {}).filter((d) => d.best >= 0.8).length; return n ? c.t('status', { n }) : c.t('statusNew'); },
  mount(el, c, sz) { host = el; ctx = c; size = sz; host.classList.add('scmod'); host.setAttribute('data-size', sz); host.addEventListener('click', onClick); render(); },
  resize(sz) { size = sz; host && host.setAttribute('data-size', sz); render(); },
  unmount() { stopPractice(); if (host) { host.removeEventListener('click', onClick); host.classList.remove('scmod', 'sclive'); } host = null; ctx = null; },
};
