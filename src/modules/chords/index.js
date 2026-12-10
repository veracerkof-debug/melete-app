// «Аккорды» — тренажёр для начинающих гитаристов (слово автора 10.12.2026). Уроки по уровням: открытые аккорды → чистота (арпеджио,
// струна за струной) → смена под метроном → баррэ → подвижные формы; «Свободно» — любой аккорд без счёта; «Песни» — круг аккордов
// песни из медиатеки под метроном. Игру слушает микрофон (спектр аккорда, высота каждой ноты арпеджио): видно, какая струна
// не звучит. Нет микрофона — кнопка «Сыграл» без проверки. Логика без DOM — src/music/chordtrain.js; путь уроков — music/course.js.
import meta from './meta.js';
import './chords.css';
import { CHORD_COURSE, planOf, shapeFor, labelOf, checkChord, createHold, arpNotes, createArp, songChords, uniqueChords, barOk, isBarre } from '../../music/chordtrain.js';
import { notesOf } from '../../music/guitarchords.js';
import { normalizeProg, findLesson, chapterOf, nextLesson, recordLesson } from '../../music/course.js';
import { courseHTML, lessonBarHTML, resultHTML, modeSeg } from '../../ui/course.js';
import { chordSVG } from '../../ui/chorddia.js';
import { yin } from '../../audio/pitch.js';

let host = null, ctx = null, size = 'full', S = null;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const st = () => ctx.store.all();
const prog = () => { const p = normalizeProg(st().course || (st().course = {})); if (!p.pl) p.pl = 1; return p; }; // проверки уровня здесь нет: путь по порядку, открыть можно любой урок
const lname = (id) => ctx.t('ls.' + id), cname = (id) => ctx.t('lch.' + id);
const view = () => (['course', 'free', 'songs'].includes(st().view) ? st().view : 'course');
const TICK = 50;

// Аккорды «Свободно»
const FREE_OPEN = ['Em', 'Am', 'E', 'A', 'D', 'C', 'G', 'Dm', 'E7', 'A7', 'D7', 'Em7', 'Am7', 'Cadd9'];
const FREE_BARRE = ['F-mini', 'F', 'Bm', 'B♭', 'Fm', 'B', 'C#m', 'F#m', 'G#m', 'Gm'];

/* ---------- главный экран ---------- */

function homeHTML() {
  const { t } = ctx, v = view();
  const seg = '<div class="seg crsmode" role="group" data-seg="cview" aria-label="' + esc(t('view')) + '">' +
    ['course', 'free', 'songs'].map((k) => '<button type="button" data-v="' + k + '" aria-pressed="' + (v === k) + '">' + esc(t('v.' + k)) + '</button>').join('') + '</div>';
  let body = '';
  if (v === 'course') body = courseHTML({ course: CHORD_COURSE, p: prog(), t, esc, title: lname, chTitle: cname, now: Date.now(), book: false });
  else if (v === 'free') body = freeHTML();
  else body = songsHTML();
  return '<div class="chwrap">' + seg + body + '</div>';
}
function freeHTML() {
  const { t } = ctx, s = st(), cur = s.free || 'Em', mode = s.fmode === 'arp' ? 'arp' : 'chord';
  const chips = (list) => list.map((c) => '<button class="chchip' + (c === cur ? ' on' : '') + '" data-x="fpick" data-v="' + esc(c) + '" aria-pressed="' + (c === cur) + '">' + esc(labelOf(c)) + (c.endsWith('-mini') ? '<small>' + esc(t('mini')) + '</small>' : '') + '</button>').join('');
  const fr = shapeFor(cur);
  return '<div class="chfree"><div class="chdia">' + (fr ? chordSVG(fr) : '') + '</div>' +
    '<div class="chgrp"><div class="bgey l">' + esc(t('grp.open')) + '</div><div class="chchips">' + chips(FREE_OPEN) + '</div></div>' +
    '<div class="chgrp"><div class="bgey l">' + esc(t('grp.barre')) + '</div><div class="chchips">' + chips(FREE_BARRE) + '</div></div>' +
    '<div class="seg" role="group" data-seg="fmode" aria-label="' + esc(t('mode')) + '"><button type="button" data-v="chord" aria-pressed="' + (mode === 'chord') + '">' + esc(t('m.chord')) + '</button>' +
    '<button type="button" data-v="arp" aria-pressed="' + (mode === 'arp') + '">' + esc(t('m.arp')) + '</button></div>' +
    '<button class="btn fill block" data-x="fgo">' + esc(t('play')) + '</button></div>';
}
function songList() {
  const out = [];
  (ctx.songs ? ctx.songs() : []).forEach((s) => { if (!s.text) return; const full = ctx.song ? ctx.song(s.id) : null; const ch = full ? songChords(full.notes) : []; if (ch.length) out.push({ id: s.id, title: s.title, bpm: s.bpm || 0, chords: ch }); });
  return out;
}
function songsHTML() {
  const { t } = ctx, L = songList(), add = '<button class="btn fill block" data-x="newsong">' + esc(t('song.new')) + '</button>';
  if (!L.length) return add + '<p class="l2 chempty">' + esc(t('songs.none')) + '</p>';
  return add + '<div class="chsongs">' + L.map((s) => '<button class="chsong" data-x="song" data-id="' + esc(s.id) + '"><b>' + esc(s.title) + '</b><span class="l2">' + esc(uniqueChords(s.chords).join(' · ')) + '</span></button>').join('') + '</div>';
}

/* ---------- занятие ---------- */

const frOf = (c) => shapeFor(c) || [];
function targetOf() { const c = S.plan[S.i]; return { chord: c, frets: frOf(c) }; }

function practiceHTML() {
  const { t } = ctx, tg = targetOf(), last = S.last || {};
  const mark = last.state === 'missing' ? last.missing : [];
  const head = S.kind === 'lesson'
    ? lessonBarHTML({ t, esc, name: lname(S.lesson.id), i: S.i, n: S.plan.length, review: false })
    : '<div class="crslb"><span class="crslbn">' + esc(S.title || t('name')) + '</span>' + (S.free ? '<span class="num">' + S.okCount + '</span>' : '<span class="num">' + Math.min(S.i + 1, S.plan.length) + '/' + S.plan.length + '</span>') +
      '<button class="ic sm crsx" data-x="stop" aria-label="' + esc(t('stop')) + '"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>';
  const next = S.mode === 'change' && S.plan[S.i + 1] ? '<div class="chnext l2">' + esc(t('next', { c: labelOf(S.plan[S.i + 1]) })) + '</div>' : '';
  const strs = S.mode === 'arp' ? arpDots() : '';
  const barreHint = isBarre(tg.chord) || tg.chord.endsWith('-mini') ? '<p class="chhint l2">' + esc(t('hint.barre')) + '</p>' : '';
  return head + '<div class="chprac" data-mode="' + S.mode + '">' +
    '<div class="chname num" data-chname>' + esc(labelOf(tg.chord)) + (tg.chord.endsWith('-mini') ? '<small>' + esc(t('mini')) + '</small>' : '') + '</div>' + next +
    '<div class="chdia">' + chordSVG(tg.frets, { mark }) + '</div>' + strs +
    '<div class="chstat" data-chstat role="status" aria-live="polite">' + esc(statusText()) + '</div>' + barreHint +
    (S.mode === 'change' ? '<div class="chbeats" data-chbeats aria-hidden="true">' + Array.from({ length: 4 }, (_, i) => '<i></i>').join('') + '</div>' : '') +
    '<div class="chbtns"><button class="btn" data-x="listen">' + esc(t('listen')) + '</button>' +
    (S.manual ? '<button class="btn fill" data-x="manual">' + esc(t('played')) + '</button>' : '') +
    (S.mode !== 'change' ? '<button class="btn" data-x="skip">' + esc(t('skip')) + '</button>' : '') +
    (S.mode === 'change' ? '<span class="chbpm"><button class="ic sm" data-x="bpm" data-d="-5" aria-label="' + esc(t('slower')) + '">−</button><b class="num" data-chbpm>' + Math.round(S.bpm) + '</b><button class="ic sm" data-x="bpm" data-d="5" aria-label="' + esc(t('faster')) + '">+</button></span>' : '') +
    '</div></div>';
}
function arpDots() {
  const nn = arpNotes(frOf(S.plan[S.i])), done = S.arp ? S.arp.index : 0;
  return '<div class="charp" data-charp>' + nn.map((n, i) => '<i class="' + (i < done ? 'ok' : i === done ? 'cur' : '') + '"><b>' + n.str + '</b></i>').join('') + '</div>';
}
function statusText() {
  const { t } = ctx;
  if (S.flash) return t('s.ok');
  if (S.manual) return t('s.manual');
  if (S.counting) return t('s.count');
  const r = S.last;
  if (S.mode === 'arp') { if (S.arpWrong) return t('s.wrongNote'); return t('s.arp'); }
  if (!r || r.state === 'quiet') return t('s.listen');
  if (r.state === 'missing') return t(r.missing.length > 1 ? 's.missingN' : 's.missing', { n: r.missing.slice().sort((a, b) => b - a).join(', ') });
  if (r.state === 'extra') return t('s.extra');
  return t('s.ok');
}
function paint() {
  if (!S || !host) return;
  const q = (sel) => host.querySelector(sel), stt = q('[data-chstat]');
  if (stt) stt.textContent = statusText();
  const dia = q('.chdia');
  if (dia && S.mode !== 'arp') { const tg = targetOf(), mark = S.last && S.last.state === 'missing' ? S.last.missing : []; const key = tg.chord + '|' + mark.join(','); if (dia.dataset.k !== key) { dia.dataset.k = key; dia.innerHTML = chordSVG(tg.frets, { mark }); } }
  const ar = q('[data-charp]'); if (ar) ar.outerHTML = arpDots();
  const el = q('.chprac'); if (el) el.classList.toggle('good', !!S.flash);
  if (S.mode === 'change') host.querySelectorAll('[data-chbeats] i').forEach((i, k) => i.classList.toggle('on', k === S.beat));
}

/* ---------- микрофон и слежение ---------- */

async function micOpen() {
  try {
    const m = await ctx.mic.request();
    const an = m.analyser;
    if (an) { an.fftSize = 16384; an.smoothingTimeConstant = 0.35; an.minDecibels = -110; }
    S.mic = m; S.spec = an ? new Float32Array(an.frequencyBinCount) : null; S.binHz = an ? m.sampleRate / an.fftSize : 0;
    ctx.log('микрофон открыт: ' + m.sampleRate + ' Гц, окно ' + (an ? an.fftSize : 0));
  } catch (e) {
    S.manual = true;
    ctx.log('микрофона нет (' + ((e && e.reason) || e) + ') — «Сыграл» без проверки', 'w');
    ctx.ui.toast(ctx.t(e && e.reason === 'denied' ? 'micDenied' : e && e.reason === 'busy' ? 'micBusy' : 'micNone'));
  }
}
function startTimer() { clearInterval(S.timer); S.timer = setInterval(tick, TICK); }
function tick() {
  if (!S || S.flash || S.done) return;
  const now = performance.now();
  if (S.deadline && now > S.deadline && S.mode !== 'change') { fail('time'); return; }
  if (S.manual || !S.mic) return;
  if (S.mode === 'arp') {
    const hz = yin(S.mic.read(), S.mic.sampleRate, 0.006), ev = S.arp.push(hz);
    if (ev.event === 'ok' || ev.event === 'done') { S.arpWrong = false; if (S.arp.done) { succeed(); return; } paint(); }
    else if (ev.event === 'wrong') { S.arpWrong = true; paint(); }
    return;
  }
  if (!S.spec) return;
  S.mic.analyser.getFloatFrequencyData(S.spec);
  const tg = targetOf(), r = checkChord(S.spec, S.binHz, tg.frets);
  if (S.mode === 'change') { S.last = r; if (S.frames) S.frames.push({ beat: S.beat, ok: r.state === 'ok' }); if (!S.counting) paintStatusOnly(); return; }
  const was = S.last && S.last.state + (S.last.missing || []).join();
  S.last = r;
  if (S.hold.push(r)) { succeed(); return; }
  if (was !== r.state + r.missing.join()) paint();
}
function paintStatusOnly() { const el = host && host.querySelector('[data-chstat]'); if (el) el.textContent = statusText(); }

function armTarget() {
  const tg = targetOf();
  S.last = null; S.arpWrong = false; S.flash = false;
  S.hold = createHold(4);
  S.arp = S.mode === 'arp' ? createArp(arpNotes(tg.frets)) : null;
  S.deadline = S.sec ? performance.now() + S.sec * 1000 : 0;
}
function succeed() {
  if (!S || S.flash) return;
  S.flash = true; S.ok[S.i] = true; S.okCount++;
  const me = S; // таймер принадлежит этому занятию: закрыли и начали другое — он ничего не делает
  if (S.free) { paint(); setTimeout(() => { if (S === me) { armTarget(); render(); } }, 900); return; }
  paint(); setTimeout(() => { if (S === me) advance(); }, 900);
}
function fail(why) {
  if (!S || S.flash) return;
  S.ok[S.i] = false; ctx.log('аккорд не засчитан: ' + S.plan[S.i] + ' · ' + why + (S.last ? ' · ' + S.last.state : ''));
  advance();
}
function advance() {
  if (!S) return;
  S.flash = false; S.i++;
  if (S.i >= S.plan.length) { finish(); return; }
  armTarget(); render();
}
function stopMic() { if (S && S.mic) { try { S.mic.stop(); } catch { /* */ } S.mic = null; } }
function cleanup() {
  if (!S) return;
  clearInterval(S.timer);
  if (S.offBeat) { try { S.offBeat(); } catch { /* */ } S.offBeat = null; }
  if (S.mode === 'change') { const M = ctx.audio.metro; try { if (M.running) M.stop(); if (S.bpm0) M.cfg.bpm = S.bpm0; } catch { /* */ } }
  stopMic();
}
function stopPractice() { cleanup(); S = null; }

function finish() {
  cleanup();
  const n = S.plan.length, ok = S.ok.filter(Boolean).length, score = n ? ok / n : 1;
  S.done = { score, ok, n };
  if (S.kind === 'lesson') { recordLesson(prog(), S.lesson.id, score, Date.now()); ctx.store.save(); }
  ctx.log('занятие: ' + (S.lesson ? S.lesson.id : S.kind) + ' · ' + ok + '/' + n + (S.manual ? ' · без микрофона' : ''));
  render();
}
function resultScreen() {
  const { t } = ctx, d = S.done, l = S.lesson, nx = l ? nextLesson(CHORD_COURSE, prog()) : null;
  const html = resultHTML({ t, esc, name: l ? lname(l.id) : S.title, score: d.score, next: nx && nx.id !== l.id ? nx.id : null, nextName: nx ? lname(nx.id) : '', book: null });
  return '<div class="chwrap">' + html + '</div>';
}

/* ---------- запуск ---------- */

async function start(o) {
  stopPractice();
  const mode = o.mode, plan = o.plan;
  S = { kind: o.kind, lesson: o.lesson || null, title: o.title || '', mode, plan, i: 0, ok: [], okCount: 0, sec: o.sec || 0, bpm: o.bpm || 70, free: !!o.free, manual: false, flash: false, done: null, beat: 0, frames: null };
  armTarget();
  render();
  await micOpen();
  if (!S) { return; }
  armTarget(); render();
  if (mode === 'change') startChange();
  startTimer();
}
// Смена под метроном: перед первым тактом — такт-приготовление; в начале каждого такта подводится итог прошлого и называется аккорд
function startChange() {
  const M = ctx.audio.metro;
  S.bpm0 = M.cfg.bpm; M.cfg.bpm = S.bpm;
  S.counting = true; S.i = 0; S.frames = [];
  const beats = () => M.cfg.num || 4, me = S;
  S.offBeat = M.onBeat(({ b, ms }) => setTimeout(() => {
    if (S !== me || S.done) return;
    S.beat = b;
    if (b === 0) {
      if (S.counting) { S.counting = false; }
      else {
        const ok = S.manual ? true : barOk(S.frames, beats());
        S.ok[S.i] = ok; S.i++;
        if (S.i >= S.plan.length) { finish(); return; }
      }
      S.frames = []; S.last = null; render();
    }
    paint();
  }, Math.max(0, ms || 0)));
  if (!M.running) M.start();
}

function render() {
  if (!host) return;
  if (S && S.done) { host.innerHTML = resultScreen(); return; }
  host.innerHTML = S ? practiceHTML() : homeHTML();
  host.classList.toggle('chlive', !!S);
}

function lessonStart(id) {
  const l = findLesson(CHORD_COURSE, id); if (!l) return;
  start({ kind: 'lesson', lesson: l, mode: l.mode, plan: planOf(l), sec: l.sec, bpm: l.bpm });
}

// Своя песня: название, круг аккордов (один аккорд — один такт), темп. Сохраняется в обычную библиотеку (её можно отправить ученикам файлом .melete)
function newSong() {
  const { t } = ctx, f = { title: '', chords: '', bpm: 90 };
  const body = () => ctx.ui.snav(t('song.new'), { right: '<button class="link b r" data-close>' + esc(t('close')) + '</button>' }) +
    '<div class="group"><label class="cell"><span class="grow">' + esc(t('song.title')) + '</span><input class="inp" data-f="title" value="' + esc(f.title) + '" maxlength="80"></label>' +
    '<label class="cellcol"><span>' + esc(t('song.chords')) + '</span><textarea class="inp" data-f="chords" rows="3" placeholder="E E C#m C#m A B">' + esc(f.chords) + '</textarea></label>' +
    '<p class="ftr">' + esc(t('song.chordsHint')) + '</p>' +
    '<label class="cell"><span class="grow">' + esc(t('song.bpm')) + '</span><input class="inp num" data-f="bpm" type="number" min="30" max="220" value="' + f.bpm + '"></label></div>' +
    '<div class="group"><button class="cell act" data-save><span class="grow">' + esc(t('song.save')) + '</span></button></div>';
  ctx.ui.sheet(body, (el, sh) => {
    el.addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.f; if (k) f[k] = e.target.value; });
    el.addEventListener('click', (e) => {
      if (!e.target.closest('[data-save]')) return;
      const ch = songChords(f.chords);
      if (!f.title.trim() || !ch.length) { ctx.ui.toast(t('song.bad')); return; }
      ctx.addSong({ title: f.title, notes: ch.join(' '), bpm: Math.max(30, Math.min(220, +f.bpm || 90)) });
      ctx.log('своя песня: ' + ch.length + ' тактов, ' + uniqueChords(ch).length + ' аккордов');
      sh.close(); render();
    });
  });
}

/* ---------- события ---------- */

function onClick(e) {
  const b = e.target.closest('[data-x], [data-seg] [data-v]');
  if (!b) return;
  const seg = b.closest('[data-seg]');
  if (seg && !b.dataset.x) {
    if (seg.dataset.seg === 'cview') { st().view = b.dataset.v; ctx.store.save(); render(); }
    else if (seg.dataset.seg === 'fmode') { st().fmode = b.dataset.v; ctx.store.save(); render(); }
    return;
  }
  const x = b.dataset.x, v = b.dataset.v;
  switch (x) {
    case 'lgo': lessonStart(v); break;
    case 'lagain': if (S && S.lesson) lessonStart(S.lesson.id); else if (S) start({ kind: S.kind, mode: S.mode, plan: S.plan, title: S.title, bpm: S.bpm, free: S.free }); break;
    case 'lhome': case 'stop': stopPractice(); render(); break;
    case 'lskip': st().course = { ...(st().course || {}), pl: Date.now() }; ctx.store.save(); render(); break;
    case 'lplace': st().course = { ...(st().course || {}), pl: Date.now() }; ctx.store.save(); render(); break; // проверки уровня здесь нет — путь по порядку
    case 'lrev': { const l = nextLesson(CHORD_COURSE, prog()); if (l) lessonStart(l.id); break; }
    case 'fpick': st().free = v; ctx.store.save(); render(); break;
    case 'fgo': { const c = st().free || 'Em'; start({ kind: 'free', mode: st().fmode === 'arp' ? 'arp' : 'chord', plan: [c], free: true, title: ctx.t('v.free') }); break; }
    case 'song': {
      const s = songList().find((q) => q.id === b.dataset.id); if (!s) break;
      start({ kind: 'song', mode: 'change', plan: s.chords, title: s.title, bpm: s.bpm || 70 });
      break;
    }
    case 'newsong': newSong(); break;
    case 'listen': if (S) { const ms = notesOf(targetOf().frets).filter((m) => m != null); ctx.audio.playChord(ms, { dur: 1.6 }); } break;
    case 'skip': fail('skip'); break;
    case 'manual': if (S && S.mode === 'arp') { S.arp = null; } succeed(); break;
    case 'bpm': if (S) { S.bpm = Math.max(30, Math.min(200, S.bpm + +b.dataset.d)); ctx.audio.metro.cfg.bpm = S.bpm; const el = host.querySelector('[data-chbpm]'); if (el) el.textContent = Math.round(S.bpm); } break;
    default:
  }
}

export default {
  ...meta,
  status: (c) => { const p = normalizeProg(c.store.get('course', {})), n = Object.values(p.done || {}).filter((d) => d.best >= 0.8).length; return n ? c.t('status', { n }) : c.t('statusNew'); },
  mount(el, c, sz) { host = el; ctx = c; size = sz; host.classList.add('chmod'); host.addEventListener('click', onClick); render(); },
  resize(sz) { size = sz; host && host.setAttribute('data-size', sz); render(); },
  unmount() { stopPractice(); if (host) { host.removeEventListener('click', onClick); host.classList.remove('chmod', 'chlive'); } host = null; ctx = null; },
};
