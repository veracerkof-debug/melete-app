// Лики (слово автора 01.12.2026): готовые упражнения для гитары отдельно от теории — «паук», секвенции по гамме, арпеджио.
// Показан только сам лик: табулатура с бегущей отметкой. Темп общий с метрономом; если метроном идёт — лик входит на ближайшей доле.
// Логика — src/music/licks.js (чистые функции), здесь — экран и звук.
import './licks.css';
import ru from './i18n/ru.json';
import uz from './i18n/uz.json';
import en from './i18n/en.json';
import meta from './meta.js';
import { buildLick, defaultPos, SPIDER, SEQS, ARPS, SCALE_IDS, MAX_POS } from '../../music/licks.js';
import { after, cancel } from '../../audio/clock.js';

const NOTE = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const CATS = ['spider', 'seq', 'arp'];
const MINUS = '<svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg>', PLUS = '<svg viewBox="0 0 24 24"><path d="M6 12h12M12 6v12"/></svg>';
// Упражнения по уровню (слово автора 01.12.2026): сразу предлагается то, что нужно уровню профиля; прошлый выбор остаётся открытым,
// остальное — по кнопке «Другие упражнения»
const LEVELS = ['beginner', 'amateur', 'advanced', 'pro'];
const PRESETS = {
  beginner: [{ cat: 'spider', perm: '1234', bpm: 60 }, { cat: 'seq', seq: 'three', type: 'pmin', root: 9, bpm: 60 }, { cat: 'arp', arp: 'up', type: 'major', root: 0, deg: 0, bpm: 60 }],
  amateur: [{ cat: 'spider', perm: '1324', bpm: 80 }, { cat: 'seq', seq: 'four', type: 'major', root: 0, bpm: 80 }, { cat: 'seq', seq: 'third', type: 'minor', root: 9, bpm: 80 }, { cat: 'arp', arp: 'updown', type: 'major', root: 7, deg: 0, bpm: 80 }],
  advanced: [{ cat: 'spider', perm: '1423', bpm: 100 }, { cat: 'seq', seq: 'p1324', type: 'dorian', root: 2, bpm: 100 }, { cat: 'arp', arp: 'p1353', type: 'minor', root: 9, deg: 0, sev: true, bpm: 100 }, { cat: 'seq', seq: 'fourth', type: 'harm', root: 9, bpm: 100 }],
  pro: [{ cat: 'seq', seq: 'p1423', type: 'dorian', root: 2, bpm: 120 }, { cat: 'arp', arp: 'p1325', type: 'minor', root: 9, deg: 0, sev: true, bpm: 140 }, { cat: 'spider', perm: '2143', bpm: 140 }, { cat: 'seq', seq: 'fourth', type: 'harm', root: 4, bpm: 130 }],
};
const DX = 30, PAD = 22, LH = 22; // шаг нот, поле слева, расстояние между струнами

let host = null, ctx = null, size = 'full', ev = [], playing = false, gen = 0, cur = -1, timers = [], offBeat = null;

const st = () => ctx.store.all();
const cat = () => (CATS.includes(st().cat) ? st().cat : 'spider');
const root = () => (Number.isInteger(st().root) ? st().root : 9);
const type = () => (SCALE_IDS.includes(st().type) ? st().type : 'minor');
const sub = () => ([1, 2, 4].includes(st().sub) ? st().sub : 2);
const perm = () => (SPIDER.includes(st().perm) ? st().perm : SPIDER[0]);
const metro = () => ctx.audio.metro;
const bpm = () => Math.round((metro() && metro().cfg && metro().cfg.bpm) || 80);
const posOf = () => (st().pos != null && st().posRoot === root() + ':' + cat() ? st().pos : cat() === 'spider' ? (st().spos ?? 5) : defaultPos(root()));

function lick() {
  const c = cat();
  return buildLick(c, { perm: perm(), id: c === 'seq' ? st().seq : st().arp, root: root(), type: type(), pos: posOf(), deg: st().deg || 0, sev: !!st().sev });
}
const lvl = () => (LEVELS.includes(st().lvl) ? st().lvl : ctx.profile && LEVELS.includes(ctx.profile.level) ? ctx.profile.level : 'amateur');
function presetName(p) {
  const { t } = ctx, key = NOTE[p.root ?? 0] + ' ' + (p.type ? t('sc.' + p.type).toLowerCase() : '');
  if (p.cat === 'spider') return t('title.spider', { perm: p.perm.split('').join('-') });
  if (p.cat === 'seq') return t('title.seq', { key, pat: t('seq.' + p.seq) });
  return t('title.arp', { key, chord: ROMAN[p.deg || 0] + (p.sev ? '7' : ''), pat: t('arp.' + p.arp) });
}
const isOn = (p) => cat() === p.cat && (p.cat === 'spider' ? perm() === p.perm : (p.root === root() && p.type === type() && (p.cat === 'seq' ? seqId() === p.seq : arpId() === p.arp && (st().deg || 0) === (p.deg || 0) && !!st().sev === !!p.sev)));
function recHTML() {
  const { t, ui } = ctx, L = lvl();
  return '<div class="lkrec"><div class="lkrl">' + ui.esc(t('byLevel', { level: t('lvl.' + L) })) + '</div><div class="chips nowrap">' +
    PRESETS[L].map((p, i) => chip('data-x="preset" data-v="' + i + '"', ui.esc(presetName(p)), isOn(p))).join('') + '</div>' +
    '<button class="link lkmore" data-x="more" aria-expanded="' + !!st().more + '">' + ui.esc(t(st().more ? 'lessEx' : 'moreEx')) + '</button>' +
    (st().more ? '<div class="chips nowrap">' + LEVELS.map((k) => chip('data-x="lvl" data-v="' + k + '"', ui.esc(t('lvl.' + k)), k === L)).join('') + '</div>' : '') + '</div>';
}
const seqId = () => (SEQS.some((x) => x.id === st().seq) ? st().seq : SEQS[0].id);
const arpId = () => (ARPS.some((x) => x.id === st().arp) ? st().arp : ARPS[0].id);

/* ---------- табулатура ---------- */
function tabHTML() {
  const { t } = ctx, W = PAD * 2 + ev.length * DX, H = LH * 5 + 28 + (cat() === 'spider' ? 14 : 0), y = (s) => 14 + (s - 1) * LH;
  let s = '<svg class="lktab" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + ctx.ui.esc(t('tabAria', { n: ev.length })) + '">';
  for (let k = 1; k <= 6; k++) s += '<line class="lkstr" x1="4" x2="' + (W - 4) + '" y1="' + y(k) + '" y2="' + y(k) + '"/>';
  ev.forEach((e, i) => {
    const x = PAD + i * DX + DX / 2, on = i === cur;
    s += '<g class="lkn' + (on ? ' on' : '') + '" data-i="' + i + '"><rect x="' + (x - 11) + '" y="' + (y(e.s) - 10) + '" width="22" height="20" rx="6"/><text x="' + x + '" y="' + (y(e.s) + 5) + '" text-anchor="middle">' + e.f + '</text></g>';
    if (e.fing) s += '<text class="lkf" x="' + x + '" y="' + (y(6) + 22) + '" text-anchor="middle">' + e.fing + '</text>';
  });
  return s + '</svg>';
}

const chip = (attr, label, on) => '<button class="chip' + (on ? ' on' : '') + '" ' + attr + ' aria-pressed="' + !!on + '">' + label + '</button>';

function titleText() {
  const { t } = ctx, key = NOTE[root()] + ' ' + t('sc.' + type()).toLowerCase();
  if (cat() === 'spider') return t('title.spider', { perm: perm().split('').join('-') });
  if (cat() === 'seq') return t('title.seq', { key, pat: t('seq.' + seqId()) });
  return t('title.arp', { key, chord: ROMAN[st().deg || 0] + (st().sev ? '7' : ''), pat: t('arp.' + arpId()) });
}

function controls() {
  const { t, ui } = ctx, I = ui.icons, c = cat(), p = posOf();
  const cats = '<div class="lkcats" role="tablist">' + CATS.map((k) => '<button class="lkcat' + (k === c ? ' on' : '') + '" data-x="cat" data-v="' + k + '" role="tab" aria-selected="' + (k === c) + '">' + t('cat.' + k) + '</button>').join('') + '</div>';
  let sel = '';
  if (c === 'spider') sel = '<div class="chips nowrap">' + SPIDER.map((x) => chip('data-x="perm" data-v="' + x + '"', x.split('').join('-'), x === perm())).join('') + '</div>';
  else {
    sel = '<div class="chips nowrap lkroots">' + NOTE.map((n, i) => chip('data-x="root" data-v="' + i + '"', n, i === root())).join('') + '</div>' +
      '<div class="chips nowrap">' + SCALE_IDS.map((k) => chip('data-x="type" data-v="' + k + '"', t('sc.' + k), k === type())).join('') + '</div>';
    if (c === 'seq') sel += '<div class="chips nowrap">' + SEQS.map((q) => chip('data-x="seq" data-v="' + q.id + '"', t('seq.' + q.id), q.id === seqId())).join('') + '</div>';
    else sel += '<div class="chips nowrap">' + ROMAN.slice(0, SCALE_IDS && ['pmin', 'blues'].includes(type()) ? 5 : 7).map((r, i) => chip('data-x="deg" data-v="' + i + '"', r, i === (st().deg || 0))).join('') + chip('data-x="sev"', t('sev'), !!st().sev) + '</div>' +
      '<div class="chips nowrap">' + ARPS.map((a) => chip('data-x="arp" data-v="' + a.id + '"', t('arp.' + a.id), a.id === arpId())).join('') + '</div>';
  }
  const posRow = '<div class="lkpos"><button class="ic sm" data-x="pos" data-d="-1" aria-label="' + ui.esc(t('posDown')) + '">' + I.left + '</button><span class="lkposv num">' + (p === 0 ? t('posOpen') : t('posN', { n: p })) + '</span><button class="ic sm" data-x="pos" data-d="1" aria-label="' + ui.esc(t('posUp')) + '">' + I.right + '</button></div>';
  return cats + '<div class="lksel">' + sel + '</div>' + posRow;
}

function transport() {
  const { t, ui } = ctx, I = ui.icons, subs = { 1: 'sub1', 2: 'sub2', 4: 'sub4' };
  return '<div class="lktr"><div class="agrp"><button class="ic sm" data-x="tempo" data-d="-5" aria-label="' + ui.esc(t('slower')) + '">' + MINUS + '</button><span class="lkbpm num" id="lkbpm">' + bpm() + '</span><button class="ic sm" data-x="tempo" data-d="5" aria-label="' + ui.esc(t('faster')) + '">' + PLUS + '</button></div>' +
    '<button class="bigplay lkplay" data-x="play" id="lkplay" aria-label="' + ui.esc(t(playing ? 'stop' : 'play')) + '">' + (playing ? I.stop : I.play) + '</button>' +
    '<button class="ic txt sm" data-x="sub" aria-label="' + ui.esc(t('subCycle', { v: t(subs[sub()]) })) + '" title="' + ui.esc(t(subs[sub()])) + '">' + ({ 1: '♩', 2: '♪', 4: '♬' }[sub()]) + '</button></div>';
}

function render() {
  if (!host) return;
  ev = lick();
  const { t } = ctx, big = size !== 'strip';
  if (size === 'strip') {
    host.innerHTML = '<div class="srow2 lkstrip"><span class="lkname">' + ctx.ui.esc(titleText()) + '</span><span class="lkbpm num">' + bpm() + '</span>' + ctx.ui.icb('data-x="play"', playing ? ctx.ui.icons.stop : ctx.ui.icons.play, t(playing ? 'stop' : 'play'), 'sm') + '</div>';
    return;
  }
  host.innerHTML = '<div class="lk ' + size + '">' + recHTML() + (st().more ? controls() : '') + '<div class="lkname2">' + ctx.ui.esc(titleText()) + (cat() === 'spider' && big ? '<small>' + ctx.ui.esc(t('fingers')) + '</small>' : '') + '</div><div class="lkscroll" id="lkscroll">' + tabHTML() + '</div>' + transport() + '</div>';
}

/* ---------- звук ---------- */
function clearTimers() { timers.forEach((id) => cancel(id)); timers = []; if (offBeat) { try { offBeat(); } catch { /* */ } offBeat = null; } }
function mark(i) {
  cur = i;
  const g = host && host.querySelector('.lkn.on'); if (g) g.classList.remove('on');
  const n = host && host.querySelector('.lkn[data-i="' + i + '"]');
  if (n) {
    n.classList.add('on');
    const sc = host.querySelector('#lkscroll');
    if (sc) { const x = PAD + i * DX + DX / 2; if (x < sc.scrollLeft + 40 || x > sc.scrollLeft + sc.clientWidth - 60) sc.scrollLeft = Math.max(0, x - sc.clientWidth / 3); }
  }
}
function pass(g) {
  if (!playing || g !== gen) return;
  const step = 60 / bpm() / sub();
  ev.forEach((e, i) => {
    timers.push(after(i * step * 1000, () => { if (g !== gen) return; mark(i); ctx.audio.playNote(e.m, { bus: 'piano', dur: Math.max(0.12, step * 0.92), preset: 'piano' }); }));
  });
  timers.push(after(ev.length * step * 1000, () => { if (g === gen) { if (st().loop === false) stop(); else { clearTimers(); pass(g); } } }));
}
function begin(g) { if (g === gen && playing) pass(g); }
function play() {
  if (!ctx.audio.unlock()) return;
  ev = lick();
  if (!ev.length) return;
  clearTimers();
  playing = true;
  const g = ++gen;
  // метроном идёт — войти на ближайшей доле, иначе сразу
  const m = metro();
  if (m && m.running && m.onBeat) {
    let done = false;
    offBeat = m.onBeat((b) => { if (done) return; done = true; const off = offBeat; offBeat = null; try { off && off(); } catch { /* */ } timers.push(after(Math.max(0, b.ms), () => begin(g))); });
    timers.push(after(3000, () => { if (!done && g === gen) { done = true; begin(g); } }));
  } else begin(g);
  ctx.log('лик: ' + titleText() + ', нот ' + ev.length + ', ' + bpm() + ' bpm, ' + (m && m.running ? 'вход на доле' : 'сразу'));
  render();
}
function stop() {
  playing = false; gen++; cur = -1;
  clearTimers();
  render();
}
function setTempo(d) {
  const m = metro(), v = Math.max(30, Math.min(300, bpm() + d));
  if (m && m.setBpm) m.setBpm(v); else if (m && m.cfg) m.cfg.bpm = v;
  const el = host && host.querySelector('#lkbpm'); if (el) el.textContent = v;
  if (m && m.cfg && ctx.audio.save) { try { ctx.audio.save(); } catch { /* */ } }
}

function onClick(e) {
  const b = e.target.closest('[data-x]');
  if (!b) return;
  const x = b.dataset.x, v = b.dataset.v, S = st();
  const keep = () => { ctx.store.save(); if (playing) { const g = gen; clearTimers(); ev = lick(); gen = g; pass(g); } render(); };
  if (x === 'play') { if (playing) stop(); else play(); return; }
  if (x === 'tempo') { setTempo(+b.dataset.d); return; }
  if (x === 'sub') { S.sub = { 1: 2, 2: 4, 4: 1 }[sub()]; keep(); return; }
  if (x === 'more') { S.more = !S.more; keep(); return; }
  if (x === 'lvl') { S.lvl = v; S.more = true; keep(); return; }
  if (x === 'preset') {
    const q = PRESETS[lvl()][+v]; if (!q) return;
    S.cat = q.cat; if (q.perm) S.perm = q.perm; if (q.seq) S.seq = q.seq; if (q.arp) S.arp = q.arp; if (q.type) S.type = q.type;
    if (q.root != null) { S.root = q.root; S.pos = null; } S.deg = q.deg || 0; S.sev = !!q.sev;
    setTempo(q.bpm - bpm()); keep(); return;
  }
  if (x === 'cat') S.cat = v;
  else if (x === 'perm') S.perm = v;
  else if (x === 'root') { S.root = +v; S.pos = null; }
  else if (x === 'type') { S.type = v; S.pos = null; if (S.deg >= 5 && ['pmin', 'blues'].includes(v)) S.deg = 0; }
  else if (x === 'seq') S.seq = v;
  else if (x === 'arp') S.arp = v;
  else if (x === 'deg') S.deg = +v;
  else if (x === 'sev') S.sev = !S.sev;
  else if (x === 'pos') {
    const p = Math.max(cat() === 'spider' ? 1 : 0, Math.min(MAX_POS, posOf() + +b.dataset.d));
    if (cat() === 'spider') S.spos = p; else { S.pos = p; S.posRoot = root() + ':' + cat(); }
  }
  keep();
}

export default {
  ...meta,
  i18n: { ru, uz, en },
  status: (c) => c.t('cat.' + (['spider', 'seq', 'arp'].includes(c.store.get('cat', 'spider')) ? c.store.get('cat', 'spider') : 'spider')),
  mount(el, c, sz) { host = el; ctx = c; size = sz; host.addEventListener('click', onClick); render(); },
  resize(sz) { size = sz; render(); },
  unmount() { stop(); if (host) host.removeEventListener('click', onClick); host = null; },
};
