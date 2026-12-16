// Библия (церковный режим): Синодальный перевод (66 книг) и модули MyBible (*.SQLite3). Текст главы занимает окно целиком; вверху — одна узкая
// полоса: соседние главы, книга и глава (выбор — шторкой), размер шрифта. В конце главы — «Прочитано»
// (отметка идёт в план чтения, ядро: ctx.bible) и переход к следующей главе.
// Текст и список книг — src/core/bible.js, планы и отметки — src/core/reading.js (в ядре: их видят главная и календарь).
// В «Минимале» — изучение по логике MyBible (study.js): номера Стронга, комментарии, сноски, ссылки, подзаголовки и жесты.
import { shortName } from './trname.js';
import { Capacitor } from '@capacitor/core';
import './bible.css';
import ru from './i18n/ru.json';
import uz from './i18n/uz.json';
import en from './i18n/en.json';
import el from './i18n/el.json';
import { BOOKS, ALL, bookOf, loadBook, chKey, parseKey, refText } from '../../core/bible.js';
import { pureEnter, pureLeave } from '../../core/pure.js';
import { refOf, quoteText } from './quote.js';
import { parseRef, numberingFor, mapRef, mapChapter, pairRows, chaptersFor, refLabel, EN_PS } from '../../core/bibleref.js';
import { COLORS } from '../../core/biblemarks.js';
// изучение (study.js с разбором модулей) загружается лениво — только в «Минимале»
let S = null;
const study = async () => (S ||= await import('./study.js'));

// Переводы: встроенный Синодальный и модули MyBible (*.SQLite3), сохранённые на устройстве (ctx.files, вид 'bible')
const SYN = { id: 'synodal', short: 'RST', lang: 'ru', numbering: 'ru', has: () => true, chapters: (c) => bookOf(c).chapters, book: loadBook, name: (c) => bookOf(c).name, abbr: (c) => bookOf(c).abbr };
const opened = new Map(); // id → модуль MyBible (держится открытым, пока выбран)
async function providerOf(id, keep = '') {
  if (id === 'synodal' || !ctx.files.get(id)) return SYN;
  if (!opened.has(id)) {
    const rec = ctx.files.get(id), { openModule, abbrOf } = await import('../../core/mybible-study.js');
    const m = await openModule(new Uint8Array(await rec.blob.arrayBuffer()), rec.meta && rec.meta.file || rec.name);
    if (m.type !== 'bible') { m.close(); throw new Error('not a Bible module'); }
    opened.forEach((x, k) => { if (k !== id && k !== keep) { x.close(); opened.delete(k); } }); // в памяти — один модуль (два — при параллельном чтении)
    const cache = new Map();
    // главы книги строками (обычный вид); сырые стихи с тегами — для изучения
    const book = (c) => { if (!cache.has(c)) cache.set(c, Array.from({ length: m.books[c] || 0 }, (_, i) => m.raw(c, i + 1).map((r) => m.plain(r.t)))); return Promise.resolve(cache.get(c)); };
    opened.set(id, { id, short: shortOf(rec), has: (c) => !!m.books[c], chapters: (c) => m.books[c] || 0, book, name: (c) => m.names[c] || bookOf(c).name,
      abbr: (c) => m.shorts[c] || bookOf(c).abbr, close: () => { cache.clear(); m.close(); },
      raw: (c, ch) => m.raw(c, ch), notes: (c, ch, v) => m.notes(c, ch, v), plain: m.plain, stories: (c, ch) => m.stories(c, ch), strong: m.strong, prefix: m.prefix,
      lang: m.lang, numbering: m.numbering, orig: m.orig, books: m.books, strongHits: (c, n) => m.strongHits(c, n),
      abbr0: rec.meta && rec.meta.file ? abbrOf(rec.meta.file) : null, title0: m.title }); // сокращение модуля — по нему сноски находят свой перевод
  }
  return opened.get(id);
}
const isBible = (r) => !r.meta || !r.meta.type || r.meta.type === 'bible'; // старые записи — без типа
const shortOf = (rec) => shortName(rec); // RST, NRT 14… (trname.js); кнопка перевода внизу и подпись в цитате

import meta, { ICON } from './meta.js';
const I = {
  minus: '<svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M6 12h12M12 6v12"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7M6 9.5V20h4.5v-5h3v5H18V9.5"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  together: '<svg viewBox="0 0 24 24"><circle cx="8.5" cy="8" r="3"/><circle cx="16.5" cy="8" r="3"/><path d="M3 19c0-3 2.4-5 5.5-5s5.5 2 5.5 5M13 14.2c.9-.4 1.6-.5 2.5-.5 3 0 5.5 2 5.5 5.3"/></svg>',
  unfull: '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/></svg>',
  del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
const FS_MIN = 14, FS_MAX = 30;

let host = null, ctx = null, size = 'full', cur = { code: 'GEN', ch: 1 }, verses = null, failed = false, onClick = null, scrollT = 0, P = SYN;
// изучение: стихи главы ({ v, t } или строки) и метки модулей
const NO_MARKS = { comm: [], xref: new Map(), subs: new Map(), stories: new Map() };
let rows = null, marks = NO_MARKS, livePx = 0;
let pure = false, sel = null; // полный экран; выбранные стихи (Set) или null
// параллельное чтение: второй перевод и строки главы { rows: [{ v, b: [{ ch, v, t }] }], chs, miss }; справочная таблица нумерации
let P2 = null, par = null, numTbl, ro = null;
const waiting = []; // места, где Библия была открыта раньше (см. mount)

const fs = () => ctx.store.get('fs', 18);
const isRead = () => ctx.bible.isRead(chKey(cur.code, cur.ch));
// соседняя глава; книги, которых нет в выбранном переводе, пропускаются
const step = (d) => { for (let i = ALL.indexOf(chKey(cur.code, cur.ch)) + d; i >= 0 && i < ALL.length; i += d) { const k = parseKey(ALL[i]); if (P.has(k.code) && k.ch <= P.chapters(k.code)) return k; } return null; };

function barHTML() {
  const { t, ui } = ctx, small = size === 'strip' || size === 'quarter';
  // в экране чтения вместо вкладок (shell.js: html.tabfree) — кнопка выхода на главную; в окне-инструменте у окна свой выход
  const exit = host && host.classList.contains('btab') ? ui.icb('data-x="bexit"', I.home, t('exit'), 'sm') : '';
  return '<div class="bbar">' + exit + '<button class="bpick" data-x="bpick" aria-label="' + ui.esc(t('pick')) + '">' + ui.esc((small ? P.abbr(cur.code) : P.name(cur.code)) + ' ' + cur.ch) + '</button>' +
    (small ? '' : '<button class="btr' + (P2 ? ' two' : '') + '" data-x="btr" aria-label="' + ui.esc(t('tr')) + '">' + ui.esc(P.short + (P2 ? ' | ' + P2.short : '')) + '</button>' + (ctx.together ? ui.icb('data-x="btogether"', I.together, t('together'), 'sm') : '') + '<span class="bgrow"></span>' + ui.icb('data-x="bsearch"', I.search, t('search'), 'sm') +
      ui.icb('data-x="bpure"', I.full, t('pure'), 'sm')) +
    '<button class="ic sm bmark' + (isRead() ? ' on' : '') + '" data-x="bmark" aria-pressed="' + isRead() + '" aria-label="' + ui.esc(t(isRead() ? 'unmark' : 'markRead')) + '">' + I.check + '</button></div>';
}

function textHTML() {
  const { t, ui } = ctx;
  if (failed) return '<p class="bfail l2">' + t('loadFail') + '</p>';
  if (!verses) return '<div class="bload">' + ui.loader('book', P.name(cur.code) + ' ' + cur.ch) + '</div>';
  const n = step(1);
  return '<h2 class="bhead">' + ui.esc(P.name(cur.code)) + ' <span>' + cur.ch + '</span></h2>' +
    (S && P2 ? parHTML() : S ? '<div class="bverses">' + S.chapterHTML(ctx, P, cur, rows || verses, marks) + '</div>' :
      '<p class="bverses">' + verses.map((v, i) => '<span class="bv" data-v="' + (i + 1) + '"><sup>' + (i + 1) + '</sup>' + ui.esc(v) + ' </span>').join('') + '</p>') +
    '<div class="bend">' + (isRead() ? '<button class="btn bdone" data-x="bmark">' + I.check + '<span>' + t('read') + '</span></button>' : '<button class="btn fill" data-x="bmark">' + t('read') + '</button>') +
    (n ? '<button class="btn" data-x="bnext">' + ui.esc(t('nextCh', { ref: P.abbr(n.code) + ' ' + n.ch })) + '</button>' : '') + '</div>';
}

/* ---------- параллельное чтение (14.12.2026) ---------- */
// Два перевода: на широком окне — колонками, на узком — стих под стихом; строки — по стихам основного перевода, поэтому
// прокрутка общая. Номера второго перевода пересчитываются, если нумерация разная (Псалмы: core/bibleref.js)
const aList = () => (rows ? rows.map((r) => r.v) : verses.map((_, i) => i + 1));
const rowA = (v) => (rows ? rows.find((r) => r.v === v) : verses[v - 1]);
function parHTML() {
  const { ui, t } = ctx;
  const head = '<div class="bparh"><span>' + ui.esc(P.short) + '</span><span>' + ui.esc(P2.short + (par && par.chs ? ' · ' + P2.abbr(cur.code) + ' ' + par.chs.join('–') : '')) + '</span></div>';
  if (!par) return head + '<div class="bverses">' + S.chapterHTML(ctx, P, cur, rows || verses, marks) + '</div>';
  return head + '<div class="bpar">' + aList().map((v, i) => {
    const r = par.rows ? par.rows[i] : null;
    const b = par.miss ? (i ? '' : '<span class="bv2 l3">' + ui.esc(t('par.noBook')) + '</span>') : r ? r.b.map((x) => '<span class="bv2" data-v2="' + x.ch + ':' + x.v + '"><sup>' + (par.chs.length > 1 ? x.ch + ':' : '') + x.v + '</sup>' + ui.esc(x.t) + ' </span>').join('') : '';
    return '<div class="bprow"><div class="bpa">' + S.verseHTML(ctx, P, cur, rowA(v), v, marks) + '</div><div class="bpb">' + b + '</div></div>';
  }).join('') + '</div>';
}
// Справочная таблица en↔ru из модуля ReferenceData (если подключён) — точнее встроенного правила для Псалмов
function numTable() {
  if (numTbl !== undefined) return Promise.resolve(numTbl);
  if (!S || !ctx.files.list('bible').some((r) => r.meta && r.meta.type === 'reference')) return Promise.resolve((numTbl = null));
  return S.auxModules(ctx).then((a) => (numTbl = (a.ref.find((x) => x.hasNumbering) || { numberingTable: () => null }).numberingTable()), (e) => { ctx.logErr(e); return (numTbl = null); });
}
async function loadPar(code, ch) {
  par = null;
  if (!P2 || !host || !verses) return;
  const p = P, p2 = P2, t0 = performance.now();
  const stale = () => !host || P !== p || P2 !== p2 || cur.code !== code || cur.ch !== ch;
  if (!p2.has(code)) { par = { miss: true }; render(); return; }
  try {
    const tbl = await numTable(), na = numberingFor(p), nb = numberingFor(p2), list = aList(), nA = verses.length;
    const chs = chaptersFor(ch, list, (v) => mapRef(na, nb, code, ch, v, { table: tbl })).filter((c) => c >= 1 && c <= p2.chapters(code));
    const book = await p2.book(code);
    if (stale()) return;
    const bCounts = {};
    chs.forEach((c) => { bCounts[c] = (book[c - 1] || []).length; });
    const n = code === 'PSA' && chs.length === 1 ? (na === 'ru' ? { ru: nA, en: bCounts[chs[0]] } : { ru: bCounts[chs[0]], en: nA }) : {};
    const pr = pairRows(ch, list, (v) => mapRef(na, nb, code, ch, v, { table: tbl, n }), (c, v) => mapRef(nb, na, code, c, v, { table: tbl, n }), bCounts);
    par = { chs, rows: pr.map((r) => ({ v: r.v, b: r.b.map((x) => ({ ...x, t: (book[x.ch - 1] || [])[x.v - 1] || '' })) })) };
    render();
    ctx.log('параллельно: ' + p.short + ' (' + na + ') + ' + p2.short + ' (' + nb + '), ' + code + ' ' + ch + ' → ' + chs.join(',') + (tbl ? ', по справочной таблице' : '') + ', ' + Math.round(performance.now() - t0) + ' мс');
  } catch (e) { ctx.logErr(e); ctx.log('параллельно: второй перевод не открылся (' + p2.short + ', ' + code + ' ' + ch + '): ' + ((e && e.message) || e), 'w'); if (!stale()) { par = { miss: true }; render(); } }
}
async function setTr2(id) {
  if (!id || id === P.id) { P2 = null; par = null; ctx.store.set('tr2', ''); ctx.log('параллельно: выключено'); render(); return; }
  try { P2 = await providerOf(id, P.id); ctx.store.set('tr2', P2.id); ctx.log('параллельно: второй перевод ' + P2.short); }
  catch (e) { ctx.logErr(e); ctx.ui.toast(ctx.t('trFail')); P2 = null; ctx.store.set('tr2', ''); }
  render();
  loadPar(cur.code, cur.ch);
}
const wideNow = () => !!host && host.clientWidth >= 600;

/* ---------- закладки (14.12.2026): место хранится в синодальной нумерации (biblemarks.js) ---------- */
const toRu = (code, ch, v) => mapRef(numberingFor(P), 'ru', code, ch, v, { table: numTbl || null }) || { ch, v };
// закладка на месте, которого нет в нумерации перевода (надписание псалма у английского) — null; в списке тогда — начало главы
const fromRu = (m) => mapRef('ru', numberingFor(P), m.code, m.ch, m.v, { table: numTbl || null });
const placeOf = (m) => fromRu(m) || { ch: mapChapter('ru', numberingFor(P), m.code, m.ch, { table: numTbl || null }).ch, v: 1 };
const markHere = (v) => { const r = toRu(cur.code, cur.ch, v); return ctx.bible.marks().find((m) => m.code === cur.code && m.ch === r.ch && m.v === r.v) || null; };
function paintMarks() {
  if (!host || !ctx.bible.marks) return;
  const here = new Map();
  ctx.bible.marks().forEach((m) => { if (m.code !== cur.code) return; const l = fromRu(m); if (l && l.ch === cur.ch) here.set(l.v, m); });
  host.querySelectorAll('.bv[data-v]').forEach((b) => { const m = here.get(+b.dataset.v); COLORS.forEach((c) => b.classList.toggle('bmk-' + c, !!m && m.c === c)); b.classList.toggle('bmk', !!m); });
}
function markSheet(v) {
  const { t, ui } = ctx, r = toRu(cur.code, cur.ch, v);
  let m = markHere(v), note = 0, inp = null;
  if (!m) { m = ctx.bible.putMark({ code: cur.code, ch: r.ch, v: r.v, c: ctx.store.get('mkc', COLORS[0]), t: verseText(v) }); ctx.log('закладка: ' + cur.code + ' ' + r.ch + ':' + r.v + ' (' + P.short + ' ' + cur.ch + ':' + v + ')'); paintMarks(); }
  if (!m) return;
  const save = (patch) => { m = ctx.bible.putMark({ code: m.code, ch: m.ch, v: m.v, ...patch }) || m; paintMarks(); };
  ui.sheet(() => ui.snav(P.abbr(cur.code) + ' ' + cur.ch + ':' + v) + '<p class="bmtext">' + ui.esc(verseText(v)) + '</p>' +
    '<div class="bmkcs" role="group" aria-label="' + ui.esc(t('mk.color')) + '">' + COLORS.map((c) => '<button class="bmkc bmk-' + c + '" data-mc="' + c + '" aria-pressed="' + (m.c === c) + '" aria-label="' + ui.esc(t('mk.c.' + c)) + '"></button>').join('') + '</div>' +
    '<input class="bmkn" type="text" maxlength="200" autocomplete="off" enterkeyhint="done" aria-label="' + ui.esc(t('mk.note')) + '" placeholder="' + ui.esc(t('mk.notePh')) + '" value="' + ui.esc(m.note || '') + '">' +
    '<div class="group"><button class="cell act danger" data-mkdel>' + t('mk.del') + '</button></div>', (el, api) => {
    inp = el.querySelector('.bmkn');
    inp.addEventListener('input', () => { clearTimeout(note); note = setTimeout(() => save({ note: inp.value }), 400); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); });
    el.addEventListener('click', (e) => {
      const c = e.target.closest('[data-mc]');
      if (c) { save({ c: c.dataset.mc }); ctx.store.set('mkc', c.dataset.mc); el.querySelectorAll('[data-mc]').forEach((x) => x.setAttribute('aria-pressed', x === c)); return; }
      if (e.target.closest('[data-mkdel]')) { clearTimeout(note); note = -1; ctx.bible.removeMark(m.id); ctx.log('закладка убрана: ' + m.code + ' ' + m.ch + ':' + m.v); paintMarks(); api.close(); ctx.ui.toast(t('mk.removed')); }
    });
  }, { onClose: () => { if (note === -1 || !ctx) return; clearTimeout(note); if (inp && inp.value.trim() !== (m.note || '')) save({ note: inp.value }); } }); // заметка, не успевшая сохраниться
}
// Список закладок — в шторке поиска, пока поле пустое
function marksHTML() {
  const { t, ui } = ctx, list = ctx.bible.marks ? ctx.bible.marks() : [];
  if (!list.length) return '<p class="ftr">' + ui.esc(t('mk.empty')) + '</p>';
  return '<div class="hdr">' + ui.esc(t('mk.title')) + '</div><div class="group">' + list.map((m) => {
    const has = P.has(m.code), l = has ? placeOf(m) : m, ref = (has ? P.abbr(m.code) : bookOf(m.code).abbr) + ' ' + l.ch + ':' + l.v;
    return '<div class="cell"><button class="grow bmrow" data-mk="' + ui.esc(m.id) + '"><i class="bmdot bmk-' + m.c + '"></i><span><b>' + ui.esc(ref) + '</b> <span class="l2">' + ui.esc(m.note || m.t) + '</span></span></button>' +
      ui.icb('data-mkx="' + ui.esc(m.id) + '"', I.del, t('mk.del'), 'sm') + '</div>';
  }).join('') + '</div>';
}

function render() {
  if (!host) return;
  const y = host.querySelector('.btext') ? host.querySelector('.btext').scrollTop : 0;
  // полоса — внизу (под большой палец) или вверху (настройка «Кнопки вверху»)
  const top = ctx.store.get('barTop', false), bar = sel ? selHTML() : pure ? ctx.ui.icb('data-x="bunpure"', I.unfull, ctx.t('unpure'), 'sm bunpure') : barHTML();
  host.innerHTML = '<div class="bwrap study ' + size + (pure ? ' bpure' : '') + (sel ? ' bselm' : '') + (top ? ' btop' : '') + (P2 ? ' bpar2' + (wideNow() ? ' bwide' : '') : '') + '" style="--bfs:' + fs() + 'px">' +
    (top ? bar : '') + (size === 'strip' ? '' : '<div class="btext">' + textHTML() + '</div>') + (top ? '' : bar) + '</div>';
  const tx = host.querySelector('.btext');
  if (tx) {
    tx.scrollTop = y;
    tx.addEventListener('scroll', () => { clearTimeout(scrollT); scrollT = setTimeout(() => ctx && ctx.bible.setPos({ ...cur, y: tx.scrollTop }), 400); }, { passive: true });
    if (S && verses) gestures(tx);
  }
  paintMarks();
}

/* ---------- изучение («Минимал») ---------- */
// Переход по ссылке: глава, стих подсвечивается; mode 'comm' — сразу комментарий к стиху
function nav(code, ch, v, mode, v2 = 0) {
  if (!P.has(code)) { ctx.ui.toast(ctx.t('st.noBook')); return; }
  if (code === cur.code && ch === cur.ch && verses) { if (!v) { const tx = host && host.querySelector('.btext'); if (tx) tx.scrollTop = 0; } flash(v, v2); if (mode === 'comm') S.commentary(ctx, P, code, ch, v, nav); return; }
  open(code, ch, 0, { v, mode, v2 });
}
// подсветить стих (или стихи v…v2) и прокрутить к нему
function flash(v, v2 = 0) {
  const el = v && host && host.querySelector('.bv[data-v="' + v + '"]');
  if (!el) return;
  el.scrollIntoView({ block: 'center' });
  const all = [el];
  for (let k = v + 1; k <= v2; k++) { const x = host.querySelector('.bv[data-v="' + k + '"]'); if (x) all.push(x); }
  all.forEach((x) => x.classList.add('flash'));
  setTimeout(() => all.forEach((x) => x.classList.remove('flash')), 1600);
}
const verseText = (v) => { const r = rows && rows.find((x) => x.v === v); return r ? (P.plain ? P.plain(r.t) : r.t) : (verses && verses[v - 1]) || ''; };
// Жест на слове (слово автора 13.12.2026): двойное касание (умолчание) | удержание | выключен
const wordMode = () => ctx.store.get('wordGesture', 'double');
const wordActs = () => ({ search: (w) => searchSheet(w), follow: (h) => S.follow(ctx, h, nav) });
let wordUsed = false;
const W = () => { wordUsed = true; return import('./word.js'); };
function gestures(tx) {
  tx.addEventListener('contextmenu', (e) => e.preventDefault());
  S.bindGestures(tx, {
    mode: wordMode,
    word: (w) => { if (P2 && !w.v) return; W().then((m) => m.wordSheet(ctx, P, nav, w, wordActs()), (e) => { ctx.log('слово: шторка не загрузилась (' + ((e && e.message) || e) + ')', 'e'); ctx.ui.toast(ctx.t('loadFail')); }); }, // второй перевод (параллельно) — без шторки «Слово»
    lexicon: (s) => S.lexicon(ctx, s, nav, { ...wordActs(), how: 'касание номера' }),
    morph: (m) => S.morph(ctx, m, nav),
    comm: (v) => S.commentary(ctx, P, cur.code, cur.ch, v, nav),
    xref: (v) => S.xrefs(ctx, P, cur.code, cur.ch, v, marks.xref.get(v) || [], nav),
    foot: (v, m, ft) => S.footnote(ctx, P, cur.code, cur.ch, v, m, nav, ft, ((rows && rows.find((x) => x.v === v)) || {}).t || ''),
    menu: (v) => {
      const raw = ((rows && rows.find((x) => x.v === v)) || {}).t || '';
      S.verseMenu(ctx, P, cur, v, verseText(v), marks, nav, { copy: () => copyVerses([v]), share: () => shareVerses([v]), select: () => selStart(v),
        mark: () => markSheet(v), markLabel: ctx.t(markHere(v) ? 'mk.edit' : 'mk.add'),
        words: /<S>/i.test(raw) ? () => W().then((m) => m.verseWords(ctx, P, nav, cur.code, raw, wordActs())) : null });
    },
    tap: (e) => { if (!sel) return false; const b = e.target.closest('.bv'); if (b) selToggle(+b.dataset.v); return true; },
    link: (href) => S.follow(ctx, href, nav),
    step: (d) => { if (sel) return; const n = step(d); if (n) open(n.code, n.ch); },
    fs: () => fs(),
    pure: (on) => setPure(on),
    font: (px, done) => {
      if (px != null) { livePx = Math.max(FS_MIN, Math.min(FS_MAX, Math.round(px))); host.querySelector('.bwrap').style.setProperty('--bfs', livePx + 'px'); }
      if (done && livePx) { ctx.store.set('fs', livePx); livePx = 0; }
    },
  });
}
// Метки главы из вспомогательных модулей — после текста, затем перерисовка на том же месте
function loadMarks(code, ch) {
  if (!S || (!S.auxCount(ctx) && !P.stories)) return Promise.resolve();
  const p = P;
  return S.chapterMarks(ctx, P, code, ch).then((x) => {
    if (!host || cur.code !== code || cur.ch !== ch || P !== p) return;
    marks = x;
    render();
  }, (e) => ctx && ctx.logErr(e));
}

// Открыть главу; y — где был текст (при возвращении к прочитанному месту)
function open(code, ch, y = 0, go = null) {
  if (!P.has(code)) { const f = BOOKS.find((b) => P.has(b.code)); if (!f) return; code = f.code; ch = 1; y = 0; } // нет книги в переводе — первая, что есть
  if (ch > P.chapters(code)) { ch = P.chapters(code); y = 0; }
  cur = { code, ch };
  if (S) S.setCurrent(P);
  verses = null; rows = null; marks = NO_MARKS; failed = false; sel = null; par = null;
  ctx.bible.setPos({ code, ch, y });
  render();
  const p = P;
  p.book(code).then((book) => {
    if (!host || cur.code !== code || cur.ch !== ch || P !== p) return;
    verses = book[ch - 1] || [];
    if (P.raw) rows = P.raw(code, ch);
    render();
    const tx = host.querySelector('.btext');
    if (tx) { tx.scrollTop = y; tx.classList.add('bnew'); setTimeout(() => tx.classList.remove('bnew'), 450); } // новая глава проявляется
    loadMarks(code, ch).then(() => loadPar(code, ch)).then(() => {
      if (!go || !host || cur.code !== code || cur.ch !== ch) return;
      flash(go.v, go.v2);
      if (go.mode === 'comm') S.commentary(ctx, P, code, ch, go.v, nav);
    });
  }, (e) => { ctx && ctx.logErr(e); failed = true; render(); });
}

// Шторка выбора: книги (с долей прочитанного) → главы (прочитанные отмечены)
function pickSheet() {
  const { t, ui } = ctx;
  let book = null, part = !!(bookOf(cur.code) || {}).nt; // вкладка — Завет текущей книги
  // Заветы — вкладками: одна сетка без прокрутки
  const tabs = () => ui.seg('btest', [['ot', t('ot')], ['nt', t('nt')]], part ? 'nt' : 'ot', t('pick'));
  const books = (nt) => '<div class="bgrid">' + BOOKS.filter((b) => b.nt === nt).map((b) => {
    const r = ctx.bible.readIn(b.code) / b.chapters, has = P.has(b.code);
    return '<button class="bbook' + (b.code === cur.code ? ' cur' : '') + '" data-bk="' + b.code + '" style="--r:' + (r * 100).toFixed(1) + '%" aria-label="' + ui.esc(P.name(b.code)) + '"' + (has ? '' : ' disabled') + '>' + ui.esc(P.abbr(b.code)) + '</button>';
  }).join('') + '</div>';
  const chapters = (b) => '<div class="hdr">' + ui.esc(P.name(b.code)) + '</div><div class="bgrid ch">' + Array.from({ length: P.chapters(b.code) }, (_, k) => k + 1).map((c) =>
    '<button class="bch' + (ctx.bible.isRead(chKey(b.code, c)) ? ' read' : '') + (b.code === cur.code && c === cur.ch ? ' cur' : '') + '" data-ch="' + c + '" aria-label="' + ui.esc(t('chOf', { n: c })) + '">' + c + '</button>').join('') + '</div>';
  const api = ui.sheet(() => ui.snav(book ? P.name(book) : t('pick')) + (book ? chapters(bookOf(book)) : tabs() + books(part)), (el) => {
    el.addEventListener('click', (e) => {
      const sg = e.target.closest('[data-seg="btest"] [data-v]');
      if (sg) { part = sg.dataset.v === 'nt'; api.update(); return; }
      const bk = e.target.closest('[data-bk]'), c = e.target.closest('[data-ch]');
      if (bk) { const b = bookOf(bk.dataset.bk); if (P.chapters(b.code) === 1) { api.close(); open(b.code, 1); } else { book = b.code; api.update(); } }
      else if (c) { api.close(); open(book, +c.dataset.ch); }
    });
  });
}

// Переводы: Синодальный и модули MyBible; добавить — файл .SQLite3, удалить — крестик.
// В «Минимале» — ещё словари, комментарии, ссылки, подзаголовки и что показывать в тексте
const AUX = [['dictionary', 'secDict'], ['wordforms', 'secForms'], ['commentaries', 'secComm'], ['crossreferences', 'secXref'], ['subheadings', 'secSubs'], ['plan', 'secPlan'], ['reference', 'secRef']];
function trSheet() {
  const { t, ui } = ctx;
  const cur0 = () => ctx.store.get('tr', 'synodal');
  const mb = (r) => (r.size / 1048576).toFixed(1);
  const row = (id, title, sub, del) => '<div class="cell"><button class="grow btrrow" data-tr="' + id + '"><span>' + (cur0() === id ? '✓ ' : '') + ui.esc(title) + '</span><span class="st l2" style="display:block;font-size:12.5px">' + ui.esc(sub) + '</span></button>' +
    (del ? ui.icb('data-trdel="' + id + '"', I.del, t('trDel'), 'sm') : '') + '</div>';
  const auxRow = (r) => '<div class="cell"><span class="grow"><span>' + ui.esc(r.name) + '</span><span class="st l2" style="display:block;font-size:12.5px">' + ui.esc(t('modSub', { abbr: r.meta.abbr || '', mb: mb(r) }) + (r.meta.lang ? ' · ' + r.meta.lang : '') + (r.meta.type === 'plan' && r.meta.count ? ' · ' + t('modSubPlan', { n: r.meta.count }) : '')) + '</span></span>' +
    ui.icb('data-moddel="' + r.id + '"', I.del, t('modDel'), 'sm') + '</div>';
  const studyHTML = () => {
    if (!S) return '';
    const pf = S.prefs(ctx), all = ctx.files.list('bible');
    return AUX.map(([type, key]) => { const l = all.filter((r) => r.meta && r.meta.type === type); return l.length ? '<div class="hdr">' + t(key) + '</div><div class="group">' + l.map(auxRow).join('') + '</div>' : ''; }).join('') +
      '<div class="hdr">' + t('st.show') + '</div><div class="group">' + [['strong', 'st.strong'], ['comm', 'st.comm'], ['xref', 'st.xref'], ['subs', 'st.subs']].map(([k, l]) =>
        '<div class="cell"><span class="grow">' + t(l) + '</span>' + ui.sw('stp-' + k, pf[k], t(l)) + '</div>').join('') + '</div>' +
      '<div class="hdr">' + t('wg.title') + '</div><div class="group"><div class="cellcol">' + ui.seg('bwg', [['double', t('wg.double')], ['long', t('wg.long')], ['off', t('wg.off')]], wordMode(), t('wg.title')) + '</div></div>';
  };
  // второй перевод рядом (параллельное чтение): «Нет» и установленные переводы, кроме основного
  const parHTML2 = () => {
    const list = [['synodal', t('trSyn')], ...ctx.files.list('bible').filter(isBible).map((r) => [r.id, trShort(r) || r.name])].filter(([id]) => id !== cur0());
    if (!list.length) return '';
    const on = ctx.store.get('tr2', '') || '';
    return '<div class="hdr">' + t('par.title') + '</div><div class="group">' + [['', t('par.off')], ...list].map(([id, title]) =>
      '<div class="cell"><button class="grow btrrow" data-tr2="' + id + '" aria-pressed="' + (on === id) + '"><span>' + (on === id ? '✓ ' : '') + ui.esc(title) + '</span></button></div>').join('') + '</div>';
  };
  const api = ui.sheet(() => ui.snav(t('tr')) + '<div class="group">' + row('synodal', t('trSyn'), t('trSynSub'), false) +
    ctx.files.list('bible').filter(isBible).map((r) => row(r.id, trShort(r) || r.name, t('trSub', { n: r.meta ? r.meta.count : '?', mb: mb(r) }) + (r.meta && r.meta.lang ? ' · ' + r.meta.lang : ''), true)).join('') + '</div>' +
    parHTML2() + studyHTML() +
    '<div class="hdr">' + t('view') + '</div><div class="group"><div class="cell"><span class="grow">' + t('barTop') + '</span>' + ui.sw('bartop', ctx.store.get('barTop', false), t('barTop')) + '</div></div>' +
    '<button class="btn" data-tradd style="width:100%;margin-top:14px">' + t('trAdd') + '</button><p class="ftr">' + t('trHintStudy') + '</p>', (el) => {
    el.addEventListener('click', async (e) => {
      const p2 = e.target.closest('[data-tr2]');
      if (p2) { await setTr2(p2.dataset.tr2); api.update(); return; }
      const r = e.target.closest('[data-tr]'), d = e.target.closest('[data-trdel]'), md = e.target.closest('[data-moddel]'), add = e.target.closest('[data-tradd]'), wg = e.target.closest('[data-seg="bwg"] [data-v]');
      if (wg) { ctx.store.set('wordGesture', wg.dataset.v); ctx.log('жест на слове: ' + wg.dataset.v); api.update(); return; }
      if (r) { await switchTr(r.dataset.tr); api.close(); }
      else if (d) {
        if (!(await ui.confirm(t('trDelQ'), t('trDelText'), t('trDel')))) return;
        if (cur0() === d.dataset.trdel) await switchTr('synodal');
        if (ctx.store.get('tr2', '') === d.dataset.trdel) await setTr2('');
        const o = opened.get(d.dataset.trdel); if (o) { o.close(); opened.delete(d.dataset.trdel); }
        ctx.files.remove(d.dataset.trdel);
        api.update();
      } else if (md) {
        if (!(await ui.confirm(t('modDelQ'), t('modDelText'), t('modDel')))) return;
        S && S.closeAux();
        W().then((m) => m.closeForms()).catch(() => {});
        if ((ctx.files.get(md.dataset.moddel) || { meta: {} }).meta.type === 'plan') ctx.bible.removeTablePlan(md.dataset.moddel); // план из модуля уходит из планов чтения
        ctx.files.remove(md.dataset.moddel);
        api.update();
        reopen();
      } else if (add) addModule(() => api.update());
    });
    el.addEventListener('change', (e) => {
      if (e.target.dataset.sw === 'bartop') { ctx.store.set('barTop', e.target.checked); render(); return; }
      const k = (e.target.dataset.sw || '').replace(/^stp-/, '');
      if (!e.target.dataset.sw || k === e.target.dataset.sw) return;
      ctx.store.set('study', { ...prefs(ctx), [k]: e.target.checked });
      reopen();
    });
  });
}
// перерисовать главу на том же месте (метки модулей — заново)
const reopen = () => { numTbl = undefined; const tx = host && host.querySelector('.btext'); open(cur.code, cur.ch, tx ? tx.scrollTop : 0); };

async function switchTr(id) {
  try { P = await providerOf(id, P2 && P2.id !== id ? P2.id : ''); ctx.store.set('tr', P.id); ctx.log('перевод: ' + P.short); }
  catch (e) { ctx.logErr(e); ctx.ui.toast(ctx.t('trFail')); P = SYN; ctx.store.set('tr', 'synodal'); }
  if (P2 && P2.id === P.id) { P2 = null; ctx.store.set('tr2', ''); } // тот же перевод рядом — не нужен
  open(cur.code, cur.ch);
}

// Добавить модули MyBible (можно сразу несколько): тип по таблицам (перевод — есть стихи книг канона; в «Минимале» —
// и словари, комментарии, ссылки, подзаголовки) → сохранение на устройстве → первый добавленный перевод выбирается сразу
async function addOne(f) {
  const { openModule } = await import('../../core/mybible-study.js'), { bookCount } = await import('../../core/mybible.js');
  const t0 = performance.now();
  let m;
  try { m = await openModule(new Uint8Array(await f.arrayBuffer()), f.name); }
  catch (e) { ctx.log('модуль «' + f.name + '» не открылся (' + (f.size / 1048576).toFixed(1) + ' МБ): ' + ((e && (e.reason || e.message)) || e), 'w'); throw Object.assign(e, { reason: e && e.reason === 'unknown' ? 'unsupported' : 'notbible' }); }
  const bible = m.type === 'bible', count = bible ? bookCount({ books: m.books }) : 0;
  // план чтения: дни считаются сразу (файл плана хранится для списка модулей; сам план — в планах чтения)
  let table = null;
  if (m.type === 'plan') { try { table = m.table(); } catch (e) { m.close(); ctx.log('план «' + f.name + '» не прочитан: ' + ((e && e.message) || e), 'w'); throw Object.assign(e, { reason: 'notbible' }); } }
  const planName = m.type === 'plan' ? m.titleIn(ctx.lang()) : '', info = m.info;
  const strong = !!m.strong, orig = !!m.orig, mtype = m.type, title = m.title, abbr = m.abbr;
  m.close();
  if (bible && !count) throw Object.assign(new Error('no canonical books'), { reason: 'nobooks' });
  if (table && !table.some((d) => d.length)) throw Object.assign(new Error('empty plan'), { reason: 'emptyplan' });
  const meta = { type: mtype, abbr, file: f.name, lang: info.language || '', count: bible ? count : table ? table.length : 0, strong, orig };
  const rec = { id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind: 'bible', name: planName || title, size: f.size, type: 'application/x-sqlite3', created: Date.now(), blob: f, meta, songs: [] };
  if (!(await ctx.files.add(rec))) throw Object.assign(new Error('not saved'), { reason: 'notsaved' });
  if (ctx.files.reread) await ctx.files.reread(rec);
  if (table) ctx.bible.addTablePlan({ name: planName, days: table, fid: rec.id });
  ctx.log('модуль MyBible (' + mtype + '): ' + rec.name + (bible ? ', книг ' + count + (strong ? ', с номерами Стронга' : '') : '') + (table ? ', дней плана ' + table.length : '') + ', ' + (f.size / 1048576).toFixed(1) + ' МБ, ' + Math.round(performance.now() - t0) + ' мс');
  return rec;
}
// .zip → файлы .SQLite3 внутри; имя без русских букв (бывает «.SQLite3») — по имени архива («Стронг.dictionary.zip»)
async function unzipModules(files) {
  const out = [];
  for (const f of files) {
    if (!/\.zip$/i.test(f.name)) { out.push(f); continue; }
    const { unzipSync } = await import('fflate');
    const z = unzipSync(new Uint8Array(await f.arrayBuffer()), { filter: (e) => /\.sqlite3?$/i.test(e.name) });
    const base = safeDecode(f.name).replace(/\.zip$/i, '').replace(/\.sqlite3?$/i, '');
    for (const [name, u8] of Object.entries(z)) out.push(new File([u8], zipEntryName(name, base), { type: 'application/x-sqlite3' }));
  }
  return out;
}
const safeDecode = (n) => { try { return decodeURIComponent(n); } catch { return n; } };
export const zipEntryName = (name, base) => { const n = String(name).split('/').pop(); return /^\.sqlite3?$/i.test(n) || !n.replace(/\.sqlite3?$/i, '').trim() ? base + '.SQLite3' : n; };
const ERR = { notbible: 'trNotBible', nobooks: 'trNoBooks', notsaved: 'trNotSaved', unsupported: 'trUnsupported', emptyplan: 'trEmptyPlan' };
function addModule(done) {
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  // на Android без фильтра: у файла .SQLite3 нет своего типа, система показывает его серым и выбрать нельзя (отчёт 22.11.2026,
  // модуль НРП 2023). Подходит ли файл, проверяет addOne по содержимому
  if (!Capacitor.isNativePlatform()) input.accept = '.SQLite3,.sqlite3,.sqlite,.db,.zip';
  input.addEventListener('change', async () => {
    let list = [...input.files];
    if (!list.length) return;
    // архивы .zip (так модули скачиваются с сайтов MyBible) — раскрыть: внутри один или несколько .SQLite3
    try { list = await unzipModules(list); } catch (e) { ctx.logErr(e); }
    ctx.ui.toast(ctx.t('trReading'));
    const added = [], failed = [];
    for (const f of list) {
      try { added.push(await addOne(f)); }
      catch (e) { ctx.logErr(e); failed.push({ name: f.name, reason: e && e.reason }); }
      if (!ctx) return; // Библию закрыли, пока читались файлы
    }
    const tr = added.find((r) => r.meta.type === 'bible');
    if (added.some((r) => r.meta.type !== 'bible')) { S && S.closeAux(); W().then((m) => m.closeForms()).catch(() => {}); }
    if (tr) await switchTr(tr.id); else if (added.length) reopen();
    // итог: один файл — как раньше; несколько — сколько подключено и что не подошло
    if (list.length === 1) ctx.ui.toast(failed.length ? ctx.t(ERR[failed[0].reason] || 'trFail') : tr ? ctx.t('modAdded', { name: tr.name }) : added[0].meta.type === 'plan' ? ctx.t('modPlan', { name: added[0].name }) : ctx.t('modAdded', { name: added[0].name }));
    else ctx.ui.toast(ctx.t('modAddedN', { n: added.length, all: list.length }) + (failed.length ? ' · ' + ctx.t('modSkipped', { list: failed.map((x) => x.name).join(', ') }) : ''));
    done();
  });
  input.click();
}

/* ---------- полный экран ---------- */
// Только текст главы на весь экран (вкладка внизу и полоса прячутся); выход — кнопка в углу, «Назад», Esc
const pureKey = (e) => { if (e.key === 'Escape' && !document.querySelector('#sheetLayer .scrim')) setPure(false); };
async function setPure(on) {
  if (pure === on || !ctx) return;
  pure = on;
  document.documentElement.classList.toggle('bible-pure', on);
  if (on) { pureEnter(() => setPure(false)); document.addEventListener('keydown', pureKey); ctx.ui.toast(ctx.t('pureHint')); }
  else { pureLeave(); document.removeEventListener('keydown', pureKey); }
  render();
}

/* ---------- выбор стихов: копировать и отправить с ссылкой и переводом ---------- */
function selHTML() {
  const { t, ui } = ctx, n = sel.size;
  return '<div class="bbar bsel">' + ui.icb('data-x="bsel0"', I.del, t('selDone'), 'sm') + '<span class="bseln">' + ui.esc(n ? t('selN', { n, ref: refOf([...sel]) }) : t('selHint')) + '</span><span class="bgrow"></span>' +
    (n ? ui.icb('data-x="bselcopy"', I.copy, t('copy'), 'sm') + ui.icb('data-x="bselshare"', I.share, t('share'), 'sm') : '') + '</div>';
}
function selStart(v) { sel = new Set([v]); render(); paintSel(); }
function selToggle(v) {
  if (sel.has(v)) sel.delete(v); else sel.add(v);
  const bar = host.querySelector('.bsel');
  if (bar) bar.outerHTML = selHTML();
  paintSel();
}
const paintSel = () => host && host.querySelectorAll('.bv').forEach((b) => b.classList.toggle('sel', !!sel && sel.has(+b.dataset.v)));
// Перевод называется сокращением (RST, NRT 23…), без «Синодальный» и «Новый русский» (слово автора 27.11.2026): сокращение из модуля MyBible, иначе имя файла
const trShort = shortName; // trname.js: RST, NRT 23…
const trName = () => (P === SYN ? ctx.t('trSyn') : trShort(ctx.files.get(P.id)) || P.short);
const quote = (vs) => quoteText(vs, verseText, P.name(cur.code) + ' ' + cur.ch, trName());
async function copyVerses(vs) {
  if (!vs.length) return;
  try {
    await navigator.clipboard.writeText(quote(vs));
    ctx.ui.toast(ctx.t(vs.length > 1 ? 'copiedN' : 'st.copied', { n: vs.length }));
    ctx.log('скопировано стихов: ' + vs.length);
    if (sel) { sel = null; render(); }
  } catch { ctx.ui.toast(ctx.t('st.copyFail')); }
}
async function shareVerses(vs) {
  if (!vs.length) return;
  try {
    const r = await ctx.sendText(quote(vs), P.name(cur.code) + ' ' + cur.ch);
    if (r === 'copied') ctx.ui.toast(ctx.t('st.copied'));
    if (sel && r !== 'cancel') { sel = null; render(); }
  } catch (e) { ctx.logErr(e); ctx.ui.toast(ctx.t('shareFail')); }
}

/* ---------- переход по ссылке (14.12.2026) ---------- */
// Номера ссылки — в нумерации её языка (русские и узбекские названия — синодальная, английские — западная);
// пересчёт в нумерацию выбранного перевода — core/bibleref.js. how — способ (Enter, касание) для журнала
async function goRef(r, q, how) {
  const t0 = performance.now(), to = numberingFor(P);
  let ch = r.ch, v = r.v1, v2 = r.v2;
  try {
    if (r.numbering !== to) {
      const tbl = await numTable();
      if (v) {
        let n = {};
        if (r.code === 'PSA' && r.numbering === 'en' && P.has('PSA')) { const c0 = mapRef('en', to, 'PSA', r.ch, v, { table: tbl }); if (c0) { const bk = await P.book('PSA'); n = { ru: (bk[c0.ch - 1] || []).length, en: EN_PS[r.ch - 1] }; } }
        const a = mapRef(r.numbering, to, r.code, r.ch, v, { table: tbl, n }), b = v2 ? mapRef(r.numbering, to, r.code, r.ch, v2, { table: tbl, n }) : null;
        if (a) { ch = a.ch; v = a.v; v2 = b && b.ch === a.ch ? b.v : 0; } else { const c = mapChapter(r.numbering, to, r.code, r.ch, { table: tbl }); ch = c.ch; v = c.v; v2 = 0; }
      } else { const c = mapChapter(r.numbering, to, r.code, r.ch, { table: tbl }); ch = c.ch; v = c.v; }
    }
  } catch (e) { ctx.logErr(e); }
  ctx.log('переход по ссылке «' + q + '» (' + how + ', ' + r.lang + ', нумерация ' + r.numbering + ') → ' + r.code + ' ' + ch + (v ? ':' + v + (v2 ? '-' + v2 : '') : '') + ' в ' + P.short + ' (' + to + '), ' + Math.round(performance.now() - t0) + ' мс');
  if (!P.has(r.code)) { ctx.ui.toast(ctx.t('st.noBook')); return; }
  nav(r.code, Math.min(ch, P.chapters(r.code)), v, null, v2);
}

/* ---------- поиск по всей Библии (выбранный перевод) ---------- */
// В одном поле: слово или фраза (с формами слова, если подключён модуль словоформ языка перевода: «замужней» находит «замужний»)
// и номер Стронга («G976», «H7225», «976»): по номеру открывается список вхождений по всем размеченным модулям
const MAXHITS = 300;
function searchSheet(prefill = '') {
  const { t, ui } = ctx, esc = ui.esc;
  let scope = ctx.store.get('bscope', 'all'), token = 0, deb = 0;
  const q0 = prefill || ctx.store.get('bq', '');
  const scopes = [['all', t('sAll')], ['ot', t('ot')], ['nt', t('nt')], ['book', P.abbr(cur.code)]];
  ui.sheet(() => ui.snav(t('search')) + '<input class="bsq" type="search" enterkeyhint="search" autocomplete="off" aria-label="' + esc(t('search')) + '" placeholder="' + esc(t('sPh')) + '" value="' + esc(q0) + '">' +
    ui.seg('bscope', scopes, scope, t('search')) + '<div class="bsst l2" aria-live="polite"></div><div class="bsres"></div>', (el, api) => {
    const inp = el.querySelector('.bsq'), res = el.querySelector('.bsres'), st = el.querySelector('.bsst');
    const run = async (explicit = false) => {
      const q = inp.value.trim(), my = ++token;
      ctx.store.set('bq', q);
      res.innerHTML = ''; st.textContent = '';
      if (!q) { res.innerHTML = marksHTML(); return; } // пустое поле — закладки
      // ссылка («Ин 3:16», «Psalm 23»): строка «Перейти»; Enter — сразу переход
      const ref = parseRef(q);
      if (ref) {
        res.innerHTML = '<div class="group"><button class="cell act bgo" data-go>' + esc(t('go', { ref: refLabel(P.has(ref.code) ? P.abbr(ref.code) : bookOf(ref.code).abbr, ref) })) + '</button></div>';
        if (explicit) { api.close(); goRef(ref, q, 'Enter'); }
        return;
      }
      // номер Стронга: кнопка под полем; Enter — сразу список
      const sq = (await import('../../core/strong.js')).parseQuery(q);
      if (my !== token) return;
      if (sq) {
        const key = (sq.pre || '') + sq.n;
        res.innerHTML = '<div class="group"><button class="cell act" data-strongq>' + esc(t('s.strong', { k: key })) + '</button></div>';
        if (explicit) { api.close(); (await W()).strongSheet(ctx, P, nav, sq, { ...wordActs(), how: 'поиск' }); }
        return;
      }
      if (q.length < 2) return;
      const t0 = performance.now(), list = BOOKS.filter((b) => P.has(b.code) && (scope === 'all' || (scope === 'nt' ? b.nt : scope === 'ot' ? !b.nt : b.code === cur.code)));
      st.textContent = t('sBusy');
      let forms = null;
      try { forms = await (await W()).wordformsFor(ctx, P.lang); } catch (e) { ctx.log('поиск: словоформы не открылись (' + ((e && e.message) || e) + ')', 'w'); }
      const { queryRegex, hitSnippet } = await import('../../core/wordforms.js');
      const re = queryRegex(q, forms);
      if (!re || my !== token) { if (!re) st.textContent = t('sNone'); return; }
      let hits = 0, html = '';
      const said = () => t('sFound', { n: hits }) + (hits >= MAXHITS ? ' · ' + t('sMore') : '');
      for (const b of list) {
        let book;
        try { book = await P.book(b.code); } catch (e) { ctx.logErr(e); continue; }
        if (my !== token || !el.isConnected) return;
        book.forEach((ch, ci) => ch.forEach((v, vi) => {
          if (hits >= MAXHITS) return;
          const h = hitSnippet(v, re, esc);
          if (h == null) return;
          hits++;
          html += '<button class="cell bshit" data-r="' + b.code + ':' + (ci + 1) + ':' + (vi + 1) + '"><span class="grow"><b>' + esc(P.abbr(b.code) + ' ' + (ci + 1) + ':' + (vi + 1)) + '</b> ' + h + '</span></button>';
        }));
        res.innerHTML = html ? '<div class="group">' + html + '</div>' : '';
        st.textContent = said();
        if (hits >= MAXHITS) break;
        await new Promise((r) => setTimeout(r, 0)); // экран дышит между книгами
      }
      if (my === token) { st.textContent = hits ? said() : t('sNone'); ctx.log('поиск по Библии: найдено ' + hits + ', форм слова: ' + (forms ? 'да' : 'нет') + ', книг ' + list.length + ', ' + Math.round(performance.now() - t0) + ' мс'); }
    };
    inp.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(run, 450); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(deb); run(true); inp.blur(); } });
    el.addEventListener('click', async (e) => {
      const sg = e.target.closest('[data-seg="bscope"] [data-v]');
      if (sg) { scope = sg.dataset.v; ctx.store.set('bscope', scope); el.querySelectorAll('[data-seg="bscope"] [data-v]').forEach((x) => x.setAttribute('aria-pressed', x === sg)); run(); return; }
      if (e.target.closest('[data-strongq]')) { run(true); return; }
      if (e.target.closest('[data-go]')) { const ref = parseRef(inp.value.trim()); if (ref) { api.close(); goRef(ref, inp.value.trim(), 'касание'); } return; }
      const mk = e.target.closest('[data-mk]'), mx = e.target.closest('[data-mkx]');
      if (mx) { ctx.bible.removeMark(mx.dataset.mkx); ctx.log('закладка убрана из списка'); paintMarks(); res.innerHTML = marksHTML(); return; }
      if (mk) { const m = ctx.bible.marks().find((x) => x.id === mk.dataset.mk); if (!m) return; api.close(); const l = P.has(m.code) ? placeOf(m) : m; ctx.log('закладка: переход ' + m.code + ' ' + l.ch + ':' + l.v); nav(m.code, l.ch, l.v); return; }
      const h = e.target.closest('[data-r]');
      if (h) { const [code, ch, v] = h.dataset.r.split(':'); api.close(); nav(code, +ch, +v); }
    });
    if (q0) run(); else { res.innerHTML = marksHTML(); if (!ctx.bible.marks || !ctx.bible.marks().length) setTimeout(() => inp.focus(), 250); }
  });
}

function bind() {
  onClick = (e) => {
    const x = e.target.closest('[data-x]');
    if (!x) return;
    const a = x.dataset.x;
    if (a === 'bprev' || a === 'bnext') { const n = step(a === 'bnext' ? 1 : -1); if (n) open(n.code, n.ch); }
    else if (a === 'bpick') pickSheet();
    else if (a === 'bsearch') searchSheet();
    else if (a === 'bpure') setPure(true);
    else if (a === 'bunpure') setPure(false);
    else if (a === 'bsel0') { sel = null; render(); }
    else if (a === 'bselcopy') copyVerses([...sel]);
    else if (a === 'bselshare') shareVerses([...sel]);
    else if (a === 'btr') trSheet();
    else if (a === 'btogether') ctx.openTool('together'); // совместное чтение — часть Библии
    else if (a === 'bmark') { const k = chKey(cur.code, cur.ch), on = !ctx.bible.isRead(k); ctx.bible.mark(k, on); ctx.log('прочитано ' + k + ': ' + on); render(); }
  };
  host.addEventListener('click', onClick);
}

export default {
  ...meta,
  status(c) { const p = c.bible.pos(); return p ? refText([chKey(p.code, p.ch)]) : c.t('name'); },
  mount(el, c, sz = 'full') {
    if (ro) { ro.disconnect(); ro = null; }
    // Библия уже открыта в другом месте (вкладка внизу, а теперь — окно сессии): то место ждёт и вернётся после закрытия этого
    if (host && host !== el && host.isConnected) { if (onClick) host.removeEventListener('click', onClick); clearTimeout(scrollT); waiting.push({ el: host, c: ctx, sz: size }); }
    host = el; ctx = c; size = sz;
    bind();
    const p = ctx.bible.pos() || { code: 'GEN', ch: 1, y: 0 };
    const go = () => open(bookOf(p.code) ? p.code : 'GEN', p.ch || 1, p.y || 0);
    const tr2 = ctx.store.get('tr2', '');
    (ctx.files.ready || Promise.resolve()).then(() => study()).then(() => providerOf(ctx.store.get('tr', 'synodal'), tr2)).then((x) => { P = x; }, (e) => { ctx.logErr(e); P = SYN; })
      // второй перевод рядом (параллельное чтение) — если был выбран и он не основной
      .then(() => (tr2 && tr2 !== P.id && (tr2 === 'synodal' || ctx.files.get(tr2)) ? providerOf(tr2, P.id).then((x) => { P2 = x; }, (e) => { ctx.logErr(e); ctx.log('параллельно: второй перевод не открылся, выключено', 'w'); ctx.store.set('tr2', ''); }) : null))
      .then(() => { if (host) go(); });
    // ширина окна: колонки (широкое) или стих под стихом (узкое) — без перерисовки
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(() => { const w = host && host.querySelector('.bwrap.bpar2'); if (w) w.classList.toggle('bwide', wideNow()); }); ro.observe(el); }
  },
  resize(sz) { size = sz; render(); },
  unmount(el) {
    // закрывается место, которое ждёт (Библия сейчас открыта в другом) — просто забыть его
    if (el && host && el !== host) { const i = waiting.findIndex((w) => w.el === el); if (i >= 0) waiting.splice(i, 1); return; }
    clearTimeout(scrollT);
    if (pure) setPure(false);
    sel = null;
    if (ro) { ro.disconnect(); ro = null; }
    P2 = null; par = null; numTbl = undefined;
    opened.forEach((x) => x.close()); opened.clear(); P = SYN; S && S.closeAux(); if (wordUsed) W().then((m) => m.closeForms()).catch(() => {}); // модули MyBible в памяти — только пока Библия открыта
    if (host && onClick) host.removeEventListener('click', onClick);
    host = null; ctx = null; verses = null; rows = null; marks = NO_MARKS;
    const w = waiting.pop();
    if (w && w.el.isConnected) this.mount(w.el, w.c, w.sz);
  },
};
