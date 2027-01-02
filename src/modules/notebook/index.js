// Блокнот музыканта: страницы в дереве (подстраницы, хлебные крошки, боковая колонка, быстрый переключатель, история переходов),
// блоки (абзац, заголовки, списки, задачи, цитата, выноска, код, сворачиваемый, таблица, подстраницы, аккорды, карточка-ссылка),
// оформление текста, ссылки [[…]] на страницы/песни/сет-листы/записи (по id, название живое), обратные ссылки, граф связей (graph.js), шаблоны, экспорт и импорт Markdown, режим чтения.
// блоки (абзац, заголовки, списки, задачи, цитата, выноска, код, сворачиваемый, таблица, подстраницы, аккорды, карточка-ссылка, живой сет-лист,
// звук, видео и фото заметки — файлы в медиатеке), свой порядок страниц,
// оформление текста, ссылки на песни/записи/страницы, обратные ссылки, шаблоны, экспорт и импорт Markdown, режим чтения.
// Данные — ctx.data() (settings.notebook, в резервной копии и в обмене между устройствами); логика без DOM — src/music/notebook*.js.
// Надёжность: текст пишется в данные на каждое нажатие, на диск уходит через 350 мс, а при уходе со страницы, сворачивании
// и закрытии — сразу (flush); сбой записи — в журнал и сообщение, текст остаётся на экране. Перерисовывается только изменённый блок.
import './notebook.css';
import meta from './meta.js';
import { I, EMOJI } from './icons.js';
import { onHold, holdMenu, dragSort } from '../../ui/hold.js';
import { swipe, pinch } from '../../ui/gestures.js';
import {
  normalizeNotebook, newBlock, newPage, sortPages, searchPages, preview, titleOf, doneCount, plain, encodeRef, refMap, toEdit, fromEdit, segments, keysFor, chordRoles,
  fromTemplate, templateBlocks, templateIds, commandQuery, matchCommands, openedRef, mdShortcut, BLOCK_TYPES, TEXT_TYPES, PLAIN_TYPES, LIMITS, normalizeBlock,
  fixDepth, subtreeEnd, hiddenIds, olNumbers, moveBlock, cloneBlock, ancestors, descendantIds, canMove, movePage, treeRows, treeIndex, removeTree, duplicateTree,
  backlinks, quickSearch, findInPage, setlistPage, lineOf, findChords, blockText, titleResolver, renameRefs, normTitle,
} from '../../music/notebook.js';
import { graphModel } from '../../music/notebookgraph.js';
import { mountGraph } from './graph.js';
import { setlistBlock, refreshSnap, mediaBlock, mediaId, mediaUses, moveSibling, treeOrder } from '../../music/notebookmedia.js';
import { parseInline, toggleMark, setLink } from '../../music/notebookfmt.js';
import { loneRef, toMarkdown, toText, fromMarkdown, looksLikeMarkdown, listText, setlistLines } from '../../music/notebookmd.js';
import { songAddSheet } from './addsong.js';
import mediaRu from './i18n/media.ru.json';
import mediaUz from './i18n/media.uz.json';
import mediaEn from './i18n/media.en.json';

// Строки вставки (сет-лист, звук, видео, фото) и своего порядка — с самим модулем, не в стартовой загрузке (meta.js грузится при запуске;
// храповик размера старта — tests/bundle.test.js): дописываются в словари модуля, имеющиеся строки не трогаются
for (const [l, d] of [['ru', mediaRu], ['uz', mediaUz], ['en', mediaEn]]) {
  const to = meta.i18n[l] || (meta.i18n[l] = {});
  for (const k of Object.keys(d)) if (!(k in to)) to[k] = d[k];
}

const SAVE_MS = 350;
const STEPS = [0.9, 1, 1.3]; // размер текста: три ступени (средняя — обычный размер; в режиме чтения — на ступень крупнее)
const GLYPH = { p: '¶', h: 'H', li: '•', ol: '1.', todo: '☑', quote: '❝', callout: 'i', hr: '—', code: '</>', toggle: '▸', table: '▦', sub: '▤', chords: '♯', link: '⧉', setlist: '♫', media: '●' };
const OWN_TYPES = ['setlist', 'media']; // блоки со своей ссылкой (сет-лист, запись): превращение в другой тип не стирает их, а добавляет новый блок следом
const TYPE_ITEMS = [['p'], ['h', 1], ['h', 2], ['h', 3], ['li'], ['ol'], ['todo'], ['quote'], ['callout'], ['toggle'], ['code'], ['chords'], ['table'], ['hr'], ['sub'], ['card']];
const HL = ['y', 'g', 'b', 'r'];

let host = null, root = null, main = null, side = null, ctx = null, size = 'full', offs = [], timer = 0, dirty = false, sideRaf = 0, ro = null;
let view = 'list', pid = null, q = '', ed = null, pend = null, tcell = null;
let hist = [null], hi = 0, openSet = new Set(), recent = [], fs = 1, read = false, find = null, sideOpen = false, wide = false;
let gv = { folder: null, near: false, ext: true, focus: null, back: null }, gctl = null, renamed = new Set(); // экран «Связи»; переименованные страницы (подписи ссылок — при записи)
let order = 'recent', urls = new Map(), voice = null, fileAt = null; // порядок списка ('recent' | 'own'); адреса фото; идущая запись звука; куда лягут файлы с камеры

const esc = (s) => ctx.ui.esc(s);
const T = (k, v) => ctx.t(k, v);
const data = () => ctx.data();
const pages = () => data().pages;
const pageById = (id) => pages().find((p) => p.id === id) || null;
const cur = () => (pid ? pageById(pid) : null);
const blockOf = (id) => { const p = cur(); return p ? p.blocks.find((b) => b.id === id) || null : null; };
const songById = (id) => ctx.songs().find((s) => s.id === id) || null;
const recById = (id) => { try { return ctx.files.get(id) || null; } catch { return null; } };
const setlists = () => { try { return ctx.setlists.list() || []; } catch (e) { log('сет-листы не прочитаны (' + (e && e.message || e) + ')', 'w'); return []; } };
const setById = (id) => setlists().find((l) => l.id === id) || null;
const pageByTitle = (t) => { const n = normTitle(t); return n ? pages().find((p) => normTitle(p.title) === n) || null : null; };
const label = (p) => titleOf(p) || T('untitled');
const isText = (b) => TEXT_TYPES.includes(b.t);
const log = (m, l) => ctx.log('блокнот: ' + m, l);
const store = (k, d) => { try { return ctx.store.get(k, d); } catch { return d; } };
const keep = (k, v) => { try { ctx.store.set(k, v); } catch (e) { log('настройка «' + k + '» не записана (' + (e && e.message || e) + ')', 'w'); } };
// Живое название объекта ссылки (переименование не ломает ссылки: они по id) → строка или null (объекта нет — останется подпись-кэш)
function nameOf(kind, id) {
  if (kind === 'p') { const pg = pageById(id); return pg ? label(pg) : null; }
  if (kind === 's') { const so = songById(id); return so ? so.title : null; }
  if (kind === 'l') { const l = setById(id); return l ? l.title || T('untitled') : null; }
  if (kind === 'r') { const r = recById(id); return r && r.name ? r.name : null; }
  return null;
}
const toEditL = (text) => toEdit(text, nameOf);
// Правка блока → текст: [[Название]], набранное руками, привязывается к странице/песне/сет-листу с таким названием (код и аккорды — как есть)
function fromEditB(b, value, map) {
  if (PLAIN_TYPES.includes(b.t)) return fromEdit(value, map);
  let R = null;
  return fromEdit(value, map, (t) => (R || (R = titleResolver({ pages: pages(), songs: ctx.songs(), setlists: setlists(), self: pid })))(t));
}

/* ---------- запись ---------- */

function flush() {
  clearTimeout(timer); timer = 0;
  if (renamed.size) { // подписи ссылок на переименованные страницы (показ и так живой; подпись нужна поиску, экспорту и другим устройствам)
    renamed.forEach((id) => { const pg = pageById(id); if (pg && pg.title.trim()) { const n = renameRefs(pages(), 'p', id, pg.title); if (n) { dirty = true; log('переименование: подписи ссылок обновлены в блоках: ' + n); } } });
    renamed.clear();
  }
  if (!dirty) return;
  try { ctx.saveData(); dirty = false; }
  catch (e) { log('запись не удалась (' + (e && (e.name || e.message) || e) + ')', 'e'); ctx.ui.toast(T('save.fail')); }
}
function changed(p = cur()) {
  if (p) p.updatedAt = Date.now();
  dirty = true;
  clearTimeout(timer);
  timer = setTimeout(flush, SAVE_MS);
}
// Записать без отметки правки страницы (обновился снимок живого сет-листа — это не правка человека, страница не «всплывает» в списке)
function soon() { dirty = true; clearTimeout(timer); timer = setTimeout(flush, SAVE_MS); }
const onHide = () => { if (document.visibilityState !== 'visible') flush(); };
const sideSoon = () => { if (!sideRaf) sideRaf = requestAnimationFrame(() => { sideRaf = 0; if (side) side.innerHTML = sideHTML(); }); };

/* ---------- значки, чипы, части текста ---------- */

const pageIcon = (p) => (p && p.icon ? '<span class="nbem">' + esc(p.icon) + '</span>' : '<span class="nbpi">' + I.page + '</span>');
// span, а не button: кнопка не переносится по строкам вместе с текстом и рвала абзац
const iconChip = (kind, id, title, gone, icon) => '<span role="button" tabindex="0" class="nbchip ' + kind + (gone ? ' gone' : '') + '" data-' + kind + '="' + esc(id) + '">' + (icon || I[kind === 'song' ? 'song' : kind === 'rec' ? 'rec' : 'page']) + '<span>' + esc(title) + '</span></span>';
function segHTML(s) {
  if (s.k === 'song') { const so = songById(s.id); return iconChip('song', s.id, so ? so.title : s.v, !so); }
  if (s.k === 'rec') { const r = recById(s.id); return iconChip('rec', s.id, r && r.name ? r.name : s.v, !r); }
  if (s.k === 'page') { const pg = pageById(s.id); return iconChip('page', s.id, pg ? label(pg) : s.v, !pg, pg && pg.icon ? '<span class="nbem">' + esc(pg.icon) + '</span>' : ''); }
  if (s.k === 'set') { const l = setById(s.id); return iconChip('set', s.id, l ? l.title || T('untitled') : s.v, !l, I.set); }
  if (s.k === 'wiki') { // [[Название]] без привязки: есть страница с таким названием — ссылка на неё, нет — чип «создать страницу»
    const pg = pageByTitle(s.v);
    if (pg) return iconChip('page', pg.id, label(pg), false, pg.icon ? '<span class="nbem">' + esc(pg.icon) + '</span>' : '');
    return '<button type="button" class="nbchip wiki" data-wiki="' + esc(s.v) + '" aria-label="' + esc(T('wiki.create', { name: s.v })) + '">' + I.plus + '<span>' + esc(s.v) + '</span></button>';
  }
  if (s.k === 'chord') return '<span class="nbch" role="button" tabindex="0" data-chord="' + esc(s.v) + '">' + esc(s.v) + '</span>';
  if (s.k === 'date') return '<button type="button" class="nbdate" data-date="' + s.ts + '" data-allday="' + (s.allDay ? 1 : 0) + '">' + esc(s.v) + '</button>';
  return esc(s.v);
}
function runHTML(r, line, now) {
  let h = segments(r.t, now, line).map(segHTML).join('');
  if (r.u) h = '<u>' + h + '</u>';
  if (r.s) h = '<s>' + h + '</s>';
  if (r.i) h = '<em>' + h + '</em>';
  if (r.b) h = '<b>' + h + '</b>';
  if (r.h) h = '<mark class="hl hl-' + r.h + '">' + h + '</mark>';
  if (r.href) h = '<a class="nblk" href="' + esc(r.href) + '" target="_blank" rel="noopener noreferrer" data-ext>' + h + '</a>';
  return h;
}
function inlineHTML(text, now = Date.now()) {
  const line = lineOf(text, now), runs = parseInline(text);
  let h = runs.map((r) => runHTML(r, line, now)).join('');
  const ch = runs.flatMap((r) => segments(r.t, now, line).filter((x) => x.k === 'chord').map((x) => x.v));
  if (ch.length >= 2) {
    const ks = keysFor(ch);
    if (ks.length) h += '<button type="button" class="nbkey" data-keys="' + esc(ks.map((k) => k.label).join(' · ')) + '">' + esc(ks[0].label) + '</button>';
  }
  return h;
}
function chordsHTML(text) {
  return String(text || '').split('\n').map((ln) => {
    let h = '', pos = 0;
    findChords(ln, true).forEach((c) => { h += esc(ln.slice(pos, c.index)) + '<span class="nbch" role="button" tabindex="0" data-chord="' + esc(c.text) + '">' + esc(c.text) + '</span>'; pos = c.index + c.length; });
    return h + esc(ln.slice(pos));
  }).join('\n');
}

/* ---------- боковая колонка ---------- */

function trow(p, depth, kids, isOpen, flat) {
  const { done, total } = doneCount(p);
  return '<div class="nbtr' + (p.id === pid ? ' cur' : '') + '" role="treeitem" tabindex="0" data-open="' + esc(p.id) + '" style="--dp:' + depth + '"' + (kids ? ' aria-expanded="' + !!isOpen + '"' : '') + '>' +
    (flat ? '<span class="nbtgs"></span>' : '<button type="button" class="nbtg' + (isOpen ? ' on' : '') + (kids ? '' : ' none') + '" data-ex="' + esc(p.id) + '" aria-label="' + esc(T('side.expand')) + '">' + I.chev + '</button>') +
    pageIcon(p) + '<span class="nbtt">' + esc(label(p)) + '</span>' + (total && done < total ? '<span class="nbtn">' + (total - done) + '</span>' : '') +
    '<button type="button" class="nbta" data-add="' + esc(p.id) + '" aria-label="' + esc(T('sub.new')) + '">' + I.plus + '</button></div>';
}
function sideHTML() {
  const all = pages(), pinned = sortPages(all.filter((p) => p.pinned)), rec = recent.filter((id) => id !== pid).map(pageById).filter(Boolean).slice(0, 5);
  const sec = (k, body) => (body ? '<div class="nbsec">' + esc(T(k)) + '</div>' + body : '');
  const rows = treeRows(all, openSet);
  return '<div class="nbsh"><button type="button" class="nbsq" data-x="switch">' + I.search + '<span>' + esc(T('switch.ph')) + '</span></button>' + ctx.ui.icb('data-x="new"', I.plus, T('new')) + '</div>' +
    '<div class="nbsl" role="tree">' + sec('side.fav', pinned.map((p) => trow(p, 0, 0, false, true)).join('')) + sec('side.recent', rec.map((p) => trow(p, 0, 0, false, true)).join('')) +
    '<div class="nbsec">' + esc(T('side.pages')) + '</div>' + (rows.length ? rows.map((r) => trow(r.p, r.depth, r.kids, r.open, false)).join('') : '<div class="nbnone">' + esc(T('side.none')) + '</div>') + '</div>';
}
function applySide() { root.classList.toggle('sideopen', sideOpen && !wide); root.dataset.wide = wide ? '1' : '0'; }
function expandTo(id) {
  let ch = false;
  ancestors(pages(), id).forEach((a) => { if (!openSet.has(a.id)) { openSet.add(a.id); ch = true; } });
  if (ch) keep('exp', [...openSet].slice(-300));
}
function touchRecent(id) {
  recent = [id, ...recent.filter((x) => x !== id)].slice(0, 12);
  keep('recent', recent);
}

/* ---------- главная (список страниц) ---------- */

const pathOf = (p) => ancestors(pages(), p.id).map(label).join(' › ');
function cardHTML(p) {
  const { done, total } = doneCount(p), pv = preview(p), path = pathOf(p);
  const badge = total ? '<span class="nbcr' + (done === total ? '' : ' off') + '">' + esc(T('tasks', { done, total })) + '</span>' : '';
  const sub = [path, pv].filter(Boolean).join(' · ');
  return '<div class="nbc" role="button" tabindex="0" data-open="' + esc(p.id) + '">' + pageIcon(p) + '<div class="nbct"><b>' + esc(label(p)) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>' + (p.pinned ? '<span class="nbpn">' + I.pin + '</span>' : '') + badge + '</div>';
}
const tplName = (id) => (id === 'blank' ? T('tpl.blank') : T('tpl.' + id));
const hasEvents = () => { try { return ctx.calendar.upcoming().length > 0; } catch { return false; } };
function listBody() {
  const all = pages();
  if (!all.length) return templateIds(ctx.church, hasEvents()).map((id) => '<div class="nbc" role="button" tabindex="0" data-tpl="' + id + '"><div class="nbct"><b>' + esc(tplName(id)) + '</b></div></div>').join('');
  const list = searchPages(order === 'own' ? treeOrder(all) : sortPages(all), q);
  if (!list.length) return '<div class="nbnone">' + esc(T('noMatch')) + '</div>';
  // страницы — скруглёнными группами со строками через тонкую линию (16.12.2026); закреплённые — своей группой сверху
  const grp = (ps) => '<div class="nbgrp">' + ps.map(cardHTML).join('') + '</div>', sec = (k) => '<div class="nbsec">' + esc(T(k)) + '</div>';
  const pin = q || order === 'own' ? [] : list.filter((p) => p.pinned), rest = pin.length ? list.filter((p) => !p.pinned) : list;
  return (pin.length ? sec('side.fav') + grp(pin) + (rest.length ? sec('side.pages') : '') : '') + (rest.length ? grp(rest) : '');
}
function renderList() {
  root.dataset.view = 'list';
  // шапка (16.12.2026): «Блокнот N» крупно, справа порядок, связи и «+»; ниже — поиск во всю ширину
  const n = pages().length;
  main.innerHTML = '<div class="nbhead"><div class="nbhrow">' + ctx.ui.icb('data-x="side"', I.menu, T('side.open'), 'nbmenu') + '<div class="nbht"><span>' + esc(T('name')) + '</span>' + (n ? '<b class="num">' + n + '</b>' : '') + '</div>' +
    (n > 1 ? ctx.ui.icb('data-x="order" aria-pressed="' + (order === 'own') + '"', I.sort, T(order === 'own' ? 'order.own' : 'order.recent'), 'nbord' + (order === 'own' ? ' on' : '')) : '') +
    ctx.ui.icb('data-x="graph"', I.graph, T('graph.title')) + ctx.ui.icb('data-x="new"', I.plus, T('new'), 'nbplus') + '</div>' +
    (n ? '<label class="nbsearch">' + I.search + '<input type="search" data-f="q" value="' + esc(q) + '" placeholder="' + esc(T('search')) + '" aria-label="' + esc(T('search')) + '" enterkeyhint="search" autocomplete="off"></label>' : '') + '</div><div class="nbl" data-list>' + listBody() + '</div>';
}
function refreshList() { const l = root.querySelector('[data-list]'); if (l) l.innerHTML = listBody(); }

/* ---------- страница: верх, крошки, заголовок ---------- */

function crumbsHTML(p) {
  const anc = ancestors(pages(), p.id);
  const btn = (id, html, cls = '') => '<button type="button" class="nbcr0 ' + cls + '" data-nbgo="' + esc(id || '') + '">' + html + '</button>';
  const sepH = '<span class="nbsep" aria-hidden="true">›</span>';
  let parts = anc.map((a) => btn(a.id, esc(label(a))));
  if (anc.length > 2) parts = [btn(anc[anc.length - 3].id, '…'), parts[parts.length - 2], parts[parts.length - 1]];
  return '<nav class="nbcrumbs" aria-label="' + esc(T('crumbs')) + '"><button type="button" class="nbcr0 home" data-nbgo="" aria-label="' + esc(T('home')) + '">' + I.home + '</button>' +
    parts.map((x) => sepH + x).join('') + sepH + '<span class="nbcc" data-cc>' + esc(label(p)) + '</span></nav>';
}
function topHTML(p) {
  const back = hi > 0, fwd = hi < hist.length - 1;
  return '<div class="nbtop">' + ctx.ui.icb('data-x="side"', I.menu, T('side.open'), 'nbmenu') +
    (back ? ctx.ui.icb('data-x="back"', I.back, T('nav.back'), 'nbhb') : '') + (fwd ? ctx.ui.icb('data-x="fwd"', I.fwd, T('nav.fwd'), 'nbhb') : '') + crumbsHTML(p) +
    (read ? ctx.ui.icb('data-x="read"', I.pen, T('read.off')) : ctx.ui.icb('data-x="switch"', I.search, T('switch.title')) + ctx.ui.icb('data-x="more"', I.more, T('more'))) + '</div>';
}
function progHTML(p) {
  const { done, total } = doneCount(p);
  return total ? '<span class="nbprog' + (done === total ? ' all' : '') + '" data-prog><span class="nbpt"><i style="width:' + Math.round(done / total * 100) + '%"></i></span><b>' + esc(T('tasks', { done, total })) + '</b></span>' : '<span data-prog></span>';
}
function headHTML(p) {
  return '<div class="nbhd' + (p.icon ? ' em' : '') + '"><button type="button" class="nbic" data-x="icon" aria-label="' + esc(T('icon.title')) + '">' + pageIcon(p) + '</button>' +
    '<input class="nbtitle" data-f="title" value="' + esc(p.title) + '" placeholder="' + esc(T('titlePh')) + '" aria-label="' + esc(T('titlePh')) + '" maxlength="' + LIMITS.title + '" enterkeyhint="next" autocomplete="off"' + (read ? ' readonly' : '') + '></div>' + progHTML(p);
}

/* ---------- блоки: разметка ---------- */

function markerHTML(b, num) {
  if (b.t === 'todo') return '<button type="button" class="nbck" data-ck="' + esc(b.id) + '" aria-pressed="' + !!b.done + '" aria-label="' + esc(T('todo.done')) + '">' + (b.done ? I.check : '') + '</button>';
  if (b.t === 'li') return '<span class="nbbul" aria-hidden="true">' + ['•', '◦', '▪'][(b.d || 0) % 3] + '</span>';
  if (b.t === 'ol') return '<span class="nbnum" aria-hidden="true">' + (num || 1) + '.</span>';
  if (b.t === 'toggle') return '<button type="button" class="nbtgl' + (b.open ? ' on' : '') + '" data-tg="' + esc(b.id) + '" aria-expanded="' + !!b.open + '" aria-label="' + esc(T('toggle.fold')) + '">' + I.chev + '</button>';
  return '';
}
function tableHTML(b) {
  const rows = b.rows || [];
  return '<div class="nbtbl" data-tbl="' + esc(b.id) + '"><div class="nbtw"><table><tbody>' + rows.map((r, ri) => '<tr' + (ri === 0 ? ' class="hd"' : '') + '>' + r.map((c, ci) =>
    '<td><input data-tc="' + ri + ':' + ci + '" value="' + esc(c) + '" aria-label="' + esc(T('table.cell', { r: ri + 1, c: ci + 1 })) + '" autocomplete="off"' + (read ? ' readonly' : '') + '></td>').join('') + '</tr>').join('') + '</tbody></table></div>' +
    '<div class="nbtctl" data-tctl>' + [['addr', 'table.addRow'], ['addc', 'table.addCol'], ['delr', 'table.delRow'], ['delc', 'table.delCol']].map(([k, l]) => '<button type="button" data-tb="' + k + '">' + esc(T(l)) + '</button>').join('') + '</div></div>';
}
function subsHTML(p, forBlock = true) {
  const kids = treeIndex(pages()).kidsOf(p.id);
  return '<div class="nbsubs">' + kids.map((k) => '<div class="nbc" role="button" tabindex="0" data-open="' + esc(k.id) + '">' + pageIcon(k) + '<div class="nbct"><b>' + esc(label(k)) + '</b>' + (preview(k, 70) ? '<span>' + esc(preview(k, 70)) + '</span>' : '') + '</div></div>').join('') +
    (read || !forBlock ? '' : '<button type="button" class="nbadd" data-x="newsub">' + I.plus + '<span>' + esc(T('sub.new')) + '</span></button>') + '</div>';
}
// Все вставки заметки — один вид карточки: значок в плашке, название до двух строк, подпись, справа главное (тональность). tail — приписка
// после ссылки («· Am»): у песни это тональность, в которой её играют здесь
function cardLinkHTML(b, tail = '') {
  const s = segments(b.text)[0];
  if (!s) return '';
  const kind = s.k === 'song' ? 'song' : s.k === 'rec' ? 'rec' : s.k === 'set' ? 'set' : 'page';
  let title = s.v, gone = false, sub = T('kind.' + kind), right = tail, ic = '';
  if (kind === 'song') { const so = songById(s.id); gone = !so; if (so) { title = so.title; sub = so.artist || ''; right = tail || so.key || ''; } }
  else if (kind === 'rec') { const r = recById(s.id); gone = !r; if (r && r.name) { title = r.name.replace(/\.[a-z0-9]{2,4}$/i, ''); if (r.dur) right = tail || fmtSec(r.dur); } }
  else if (kind === 'set') { const l = setById(s.id); gone = !l; if (l) { title = l.title || T('untitled'); sub = ctx.tn('songsN', l.n || 0); } }
  else { const pg = pageById(s.id); gone = !pg; if (pg) { title = label(pg); if (pg.icon) ic = '<span class="nbem">' + esc(pg.icon) + '</span>'; } }
  return '<button type="button" class="nbc nbcard ' + kind + (gone ? ' gone' : '') + '" data-' + kind + '="' + esc(s.id) + '">' + (ic || I[kind]) + '<div class="nbct"><b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>' + (right ? '<span class="nbcx">' + esc(right) + '</span>' : '') + '</button>';
}
const LONE_IN = ['p', 'li', 'ol', 'todo'];
// Живой сет-лист: состав берётся из сет-листа при каждом показе (песни, тональности пункта); снимок обновляется тихо — на случай удаления
// сет-листа и для прежних версий приложения. Удалён — показывается последний снимок с пометкой «удалён».
const slGet = (id) => { try { return ctx.setlists ? ctx.setlists.get(id) : null; } catch (e) { log('сет-лист не прочитан (' + (e && e.message || e) + ')', 'w'); return null; } };
function setlistHTML(b) {
  const sl = slGet(b.sl), gone = !sl;
  if (sl && refreshSnap(b, sl)) soon();
  const sn = b.snap, lang = ctx.lang();
  let when = '';
  if (sn.start) { try { when = new Date(sn.start).toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'long' }); } catch { /* */ } }
  const sub = [when, ctx.tn('songsN', sn.songs.length)].filter(Boolean).join(' · ');
  return '<div class="nbc nbset' + (gone ? ' gone' : '') + '" role="button" tabindex="0" data-sl="' + esc(b.sl) + '">' +
    '<div class="nbseth">' + I.setlist + '<div class="nbct"><b>' + esc(sn.title || T('tpl.setlist')) + '</b><span>' + esc(sub) + '</span></div>' +
    (gone ? '<span class="nbsetx">' + esc(T('sl.gone')) + '</span>' : '<span class="nbsetx live" role="img" aria-label="' + esc(T('sl.live')) + '" title="' + esc(T('sl.live')) + '">' + I.link + '</span>') + '</div>' +
    (sn.songs.length ? '<ol class="nbsets">' + sn.songs.map((x) => '<li><span>' + esc(x.title) + '</span>' + (x.key ? '<i>' + esc(x.key) + '</i>' : '') + '</li>').join('') + '</ol>' : '') + '</div>';
}
// Звук, видео, фото заметки: файл — в медиатеке (IndexedDB), блок ссылается на него. Фото показывается сразу; звук и видео открываются в медиатеке
const fmtSec = (sec) => { const v = Math.max(0, Math.round(+sec || 0)); return Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0'); };
function urlOf(r) {
  if (urls.has(r.id)) return urls.get(r.id);
  let u = '';
  try { u = URL.createObjectURL(r.blob); } catch (e) { log('фото не показано (' + (e && e.message || e) + ')', 'w'); }
  if (u) urls.set(r.id, u);
  return u;
}
function mediaHTML(b) {
  const id = mediaId(b), r = id ? recById(id) : null, name = (r && r.name ? r.name.replace(/\.[a-z0-9]{2,4}$/i, '') : plain(b.text)) || T('media.' + b.mk);
  if (b.mk === 'photo' && r && r.blob) {
    const u = urlOf(r);
    if (u) return '<div class="nbc nbph" role="button" tabindex="0" data-mph="' + esc(id) + '"><img src="' + esc(u) + '" alt="' + esc(name) + '" loading="lazy" decoding="async"></div>';
  }
  const ic = b.mk === 'photo' ? I.photo : b.mk === 'video' ? I.video : I.mic;
  const sub = r ? [T('media.' + b.mk), r.dur ? fmtSec(r.dur) : ''].filter(Boolean).join(' · ') : T(b.mk === 'photo' ? 'media.gonePhoto' : 'media.gone');
  return '<div class="nbc nbmed' + (r ? '' : ' gone') + '" role="button" tabindex="0" data-mrec="' + esc(id) + '" data-mk="' + esc(b.mk) + '">' + ic + '<div class="nbct"><b>' + esc(name) + '</b><span>' + esc(sub) + '</span></div>' + (r && b.mk !== 'photo' ? '<span class="nbmp">' + I.play + '</span>' : '') + '</div>';
}
function viewHTML(b, p) {
  switch (b.t) {
    case 'hr': return '<div class="nbv nbhr" data-v="' + esc(b.id) + '"><hr></div>';
    case 'sub': return '<div class="nbv" data-v="' + esc(b.id) + '">' + subsHTML(p) + '</div>';
    case 'table': return tableHTML(b);
    case 'link': return '<div class="nbv" data-v="' + esc(b.id) + '">' + cardLinkHTML(b) + '</div>';
    case 'setlist': return '<div class="nbv" data-v="' + esc(b.id) + '">' + setlistHTML(b) + '</div>';
    case 'media': return '<div class="nbv" data-v="' + esc(b.id) + '">' + mediaHTML(b) + '</div>';
    case 'code': return '<pre class="nbv nbcode" data-v="' + esc(b.id) + '">' + esc(b.text) + '</pre><button type="button" class="nbcp" data-copy="' + esc(b.id) + '" aria-label="' + esc(T('copy')) + '">' + I.copy + '</button>';
    case 'chords': return '<pre class="nbv nbchl" data-v="' + esc(b.id) + '">' + chordsHTML(b.text) + '</pre>';
    default: { const one = LONE_IN.includes(b.t) ? loneRef(b.text) : null; return '<div class="nbv' + (one ? ' lone' : '') + '" data-v="' + esc(b.id) + '">' + (one ? cardLinkHTML(one, one.tail) : inlineHTML(b.text)) + '</div>'; }
  }
}
const areaHTML = (b) => '<textarea class="nbt' + (PLAIN_TYPES.includes(b.t) ? ' mono' : '') + '" rows="1" data-t="' + esc(b.id) + '" aria-label="' + esc(T('blockPh')) + '" enterkeyhint="enter"' + (PLAIN_TYPES.includes(b.t) ? ' spellcheck="false" autocapitalize="off"' : ' autocapitalize="sentences"') + '>' + esc(toEditL(b.text)) + '</textarea>';
const blockX = (b, p) => (ed && ed.id === b.id && isText(b) ? areaHTML(b) : viewHTML(b, p));
const blockCls = (b) => 'nbb ' + b.t + (b.t === 'h' ? ' h' + (b.lv || 1) : '') + (b.done ? ' done' : '') + (b.t === 'toggle' && b.open ? ' open' : '') + (ed && ed.id === b.id && !isText(b) ? ' sel' : '') + (find && find.hits.includes(b.id) ? ' hit' + (find.hits[find.i] === b.id ? ' hitcur' : '') : '');
function blockHTML(b, p, nums) {
  return '<div class="' + blockCls(b) + '" data-b="' + esc(b.id) + '" style="--d:' + (b.d || 0) + '"><div class="nbm">' + markerHTML(b, nums && nums.get(b.id)) + '</div><div class="nbx">' + blockX(b, p) + '</div></div>';
}
function blocksHTML(p) {
  const hid = hiddenIds(p.blocks), nums = olNumbers(p.blocks);
  return p.blocks.filter((b) => !hid.has(b.id)).map((b) => blockHTML(b, p, nums)).join('');
}
function tailHTML(p) {
  const back = backlinks(pages(), p.id), kids = treeIndex(pages()).kidsOf(p.id);
  let h = '';
  if (kids.length && !p.blocks.some((b) => b.t === 'sub')) h += '<div class="nbsec">' + esc(T('sub.title')) + '</div>' + subsHTML(p, false);
  if (back.length) h += '<div class="nbsec">' + esc(T('back.title')) + ' · ' + back.length + '</div><div class="nbsubs" data-backs>' + back.map((x) => '<div class="nbc" role="button" tabindex="0" data-open="' + esc(x.page.id) + '">' + pageIcon(x.page) + '<div class="nbct"><b>' + esc(label(x.page)) + '</b><span>' + esc(x.snippet || pathOf(x.page) || preview(x.page, 70)) + '</span></div>' + (x.n > 1 ? '<span class="nbcr off">×' + x.n + '</span>' : '') + '</div>').join('') + '</div>';
  return h ? '<div class="nbtail">' + h + '</div>' : '';
}
const findHTML = () => (find ? '<div class="nbfind"><input data-f="find" type="search" value="' + esc(find.q) + '" placeholder="' + esc(T('find.ph')) + '" aria-label="' + esc(T('find.ph')) + '" autocomplete="off"><span class="nbfn" data-fcount></span>' +
  ctx.ui.icb('data-x="fprev"', I.up, T('find.prev')) + ctx.ui.icb('data-x="fnext"', I.down, T('find.next')) + ctx.ui.icb('data-x="fclose"', I.close, T('find.close')) + '</div>' : '');
function barHTML() {
  const b = (k, ic, l, cls = '') => '<button type="button" class="' + cls + '" data-bar="' + k + '" aria-label="' + esc(l) + '">' + ic + '</button>';
  const fmt = [b('b', '<b>B</b>', T('fmt.b')), b('i', '<em>I</em>', T('fmt.i')), b('u', '<u>U</u>', T('fmt.u')), b('s', '<s>S</s>', T('fmt.s')),
    ...HL.map((c) => b('h' + c, '<i class="nbdot hl-' + c + '"></i>', T('fmt.h.' + c))), b('a', I.link, T('fmt.link')), b('fx', I.close, T('fmt.done'))].join('');
  return '<div class="nbbar" role="toolbar" data-bar-box data-mode="edit"><div class="nbbe">' +
    b('type', '', T('type.p'), 'nbtype') + b('add', I.plus, T('ins.title')) + b('out', I.outdent, T('indent.out')) + b('in', I.indent, T('indent.in')) + b('ref', '<span class="nbbr">[[</span>', T('bar.ref')) + b('cmd', I.cmd, T('bar.cmd')) + b('date', I.date, T('bar.date')) +
    b('more', I.more, T('more.block')) + b('kb', I.kb, T('bar.kb')) + '</div><div class="nbbf">' + fmt + '</div></div>';
}

function renderPage() {
  const p = cur();
  if (!p) { view = 'list'; pid = null; renderList(); return; }
  root.dataset.view = 'page';
  main.innerHTML = topHTML(p) + findHTML() + '<div class="nbsc" data-sc>' + headHTML(p) + '<div class="nbblocks" data-blocks>' + blocksHTML(p) + '</div>' + tailHTML(p) + '</div>' +
    (read ? '' : '<div class="nbcmd" data-cmdbar hidden></div>' + barHTML());
  root.dataset.read = read ? '1' : '0';
  applyFs(); syncTypeBtn(); autosizeAll(); updFind();
}
// html.tabfree — общий признак оболочки «нижних вкладок нет»; nbdoc — чтобы оболочка не сняла его при своей перерисовке (shell.js)
function tabsOff(on) {
  const h = document.documentElement;
  h.classList.toggle('nbdoc', on);
  h.classList.toggle('tabfree', on && !h.classList.contains('desk'));
}
function render() {
  tabsOff(view === 'page' && !!cur()); // открыт документ — нижняя полоса вкладок убрана (место — тексту); список — с вкладками
  applySide();
  side.innerHTML = sideHTML();
  if (view !== 'graph') dropGraph();
  if (view === 'graph') renderGraph();
  else if (view === 'page' && cur()) renderPage(); else { view = 'list'; pid = null; renderList(); }
}

/* ---------- экран «Связи»: граф ссылок между страницами (модель и раскладка — music/notebookgraph.js, рисование и жесты — graph.js) ---------- */

function openGraph(focus = null) {
  flush();
  gv.back = view === 'graph' ? gv.back : { view, pid };
  gv.focus = focus && pageById(focus) ? focus : null;
  if (!gv.focus) gv.near = false;
  if (gv.folder && !pageById(gv.folder)) gv.folder = null;
  view = 'graph'; ed = null; pend = null; find = null; sideOpen = false;
  log('экран «Связи» открыт (' + (focus ? 'из страницы' : 'из списка') + '), страниц ' + pages().length);
  render();
}
function graphData() {
  let songs = [];
  try { songs = ctx.songs(); } catch (e) { log('песни для графа не прочитаны (' + (e && e.message || e) + ')', 'w'); }
  return graphModel(pages(), { songs, setlists: setlists(), folder: gv.folder, ext: gv.ext, focus: gv.focus, near: gv.near && !!gv.focus });
}
function gchip(x, on, text, dis = false) {
  return '<button type="button" class="nbgch' + (on ? ' on' : '') + '" data-x="' + x + '" aria-pressed="' + !!on + '"' + (dis ? ' disabled' : '') + '>' + esc(text) + '</button>';
}
function graphBar() {
  const fp = gv.folder && pageById(gv.folder);
  return gchip('gfolder', !!fp, fp ? label(fp) : T('graph.all')) + gchip('gnear', gv.near, T('graph.near'), !gv.focus) + gchip('gext', gv.ext, T('graph.ext'));
}
function renderGraph() {
  root.dataset.view = 'graph';
  const fp = gv.focus && pageById(gv.focus);
  main.innerHTML = '<div class="nbtop">' + ctx.ui.icb('data-x="gback"', I.back, T('nav.back'), 'nbhb') + '<span class="nbgt">' + esc(T('graph.title')) + (fp ? ' · ' + esc(label(fp)) : '') + '</span>' +
    ctx.ui.icb('data-x="gfit"', I.fit, T('graph.fit')) + '</div><div class="nbgbar" data-gbar>' + graphBar() + '</div>' +
    '<div class="nbgraph" data-graph role="img" aria-label="' + esc(T('graph.title')) + '"></div><div class="nbgsr" data-gsr></div>';
  const box = root.querySelector('[data-graph]');
  if (gctl) { try { gctl.destroy(); } catch { /* */ } }
  gctl = mountGraph(box, { onTap: graphTap, log: (m) => log(m) });
  updGraph();
}
function updGraph() {
  if (!gctl) return;
  const bar = root.querySelector('[data-gbar]');
  if (bar) bar.innerHTML = graphBar();
  const m = graphData();
  gctl.set(m, gv.focus ? 'p:' + gv.focus : null);
  const box = root.querySelector('[data-graph]');
  if (box) box.setAttribute('aria-label', T('graph.aria', { n: m.nodes.length, e: m.edges.length }));
  // список узлов для чтения с экрана и клавиатуры (на экране не виден)
  const sr = root.querySelector('[data-gsr]');
  if (sr) sr.innerHTML = m.nodes.length ? m.nodes.map((n) => '<button type="button" data-gnode="' + esc(n.key) + '">' + esc((n.title || T('untitled')) + ' · ' + T('kind.' + n.kind) + ' · ' + T('graph.links', { n: n.deg })) + '</button>').join('') : '';
  if (box) box.dataset.msg = m.nodes.length ? '' : T('graph.empty');
}
function graphTap(n) {
  if (!n) return;
  if (n.kind === 'page') nav(n.id);
  else if (n.kind === 'song') openSong(n.id);
  else if (n.kind === 'set') openSetlist(n.id);
}
function dropGraph() { if (gctl) { try { gctl.destroy(); } catch { /* */ } gctl = null; } }
function graphBack() {
  const b = gv.back || { view: 'list', pid: null };
  gv.back = null;
  view = b.view === 'page' && b.pid && pageById(b.pid) ? 'page' : 'list';
  pid = view === 'page' ? b.pid : null;
  render();
}
function folderSheet() {
  const rows = [{ id: '', label: T('graph.all'), icon: I.home, on: !gv.folder }];
  treeRows(pages(), new Set(pages().map((x) => x.id))).forEach((r) => { if (r.kids) rows.push({ id: r.p.id, label: ' '.repeat(r.depth) + label(r.p), sub: T('graph.sub', { n: descendantIds(pages(), r.p.id).length }), icon: pageIcon(r.p), on: gv.folder === r.p.id }); });
  if (rows.length === 1) { ctx.ui.toast(T('graph.noFolders')); return; }
  listSheet(T('graph.folder'), rows, (id) => { gv.folder = id || null; log('граф: папка ' + (id ? 'выбрана' : 'снята')); updGraph(); });
}
function syncTypeBtn() {
  // панель ввода — только пока блок правится (разбор экранов 14.12.2026: она рисовалась всегда и давала «стопку панелей внизу»;
  // как в «Заметках» iOS — над клавиатурой во время набора, в чтении внизу только вкладки и «Сейчас»)
  if (root) root.dataset.editing = ed ? '1' : '0';
  const btn = root.querySelector('[data-bar="type"]');
  if (!btn) return;
  const b = ed && blockOf(ed.id), t = b ? b.t : 'p';
  btn.textContent = t === 'h' ? 'H' + (b.lv || 1) : GLYPH[t];
  btn.setAttribute('aria-label', T('type.' + t));
}

// Перерисовать список блоков, сохранив прокрутку; активный блок получает поле ввода
function renderBlocks() {
  const p = cur(), box = root.querySelector('[data-blocks]'), sc = root.querySelector('[data-sc]');
  if (!p || !box) return;
  const y = sc.scrollTop;
  box.innerHTML = blocksHTML(p);
  sc.scrollTop = y;
  autosizeAll(); syncTypeBtn(); refreshProg();
}
function renderOne(id) {
  const p = cur(), b = blockOf(id), el = root.querySelector('[data-b="' + CSS.escape(id) + '"]');
  if (!b || !el) return;
  el.className = blockCls(b);
  el.style.setProperty('--d', b.d || 0);
  el.querySelector('.nbm').innerHTML = markerHTML(b, olNumbers(p.blocks).get(b.id));
  el.querySelector('.nbx').innerHTML = blockX(b, p);
  autosizeAll();
}
function refreshProg() { const p = cur(), el = root.querySelector('[data-prog]'); if (p && el) el.outerHTML = progHTML(p); }
function autosize(ta) { // высота по тексту; прокрутка страницы не сбивается (сжатие поля на миг укорачивало страницу — и её кидало вверх)
  if (!ta) return;
  const sc = ta.closest('[data-sc]'), y = sc ? sc.scrollTop : 0;
  ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px';
  if (sc && sc.scrollTop !== y) sc.scrollTop = y;
}
const autosizeAll = () => root.querySelectorAll('.nbt').forEach(autosize);
const areaOf = (id) => root.querySelector('.nbt[data-t="' + CSS.escape(id) + '"]');
function applyFs() { root.style.setProperty('--nbfs', STEPS[read ? Math.min(2, fs + 1) : fs]); }

// Закончить ввод: поле закрывается, блок показывается разобранным (чипы, аккорды, оформление), клавиатура скрывается
function deactivate() {
  const a = document.activeElement;
  if (a && a.blur) a.blur();
  const id = ed && ed.id;
  ed = null; pend = null;
  if (id) renderOne(id);
  showCmd(null); syncTypeBtn(); onSel();
}
// Сделать блок рабочим: поле ввода (текстовые блоки) или выделение (разделитель, таблица, карточка); caret — позиция в тексте правки; null — в конец
function activate(id, caret = null) {
  const prev = ed && ed.id !== id ? ed.id : null;
  const b = blockOf(id);
  if (!b || read) return;
  ed = { id, map: refMap(b.text, nameOf) };
  if (prev) renderOne(prev);
  if (b.t === 'table') { const f = root.querySelector('[data-b="' + CSS.escape(id) + '"] [data-tc]'); if (f) f.focus({ preventScroll: true }); syncTypeBtn(); showCmd(null); return; }
  renderOne(id);
  const ta = areaOf(id);
  if (ta) {
    ta.focus({ preventScroll: true });
    const at = caret == null ? ta.value.length : Math.max(0, Math.min(ta.value.length, caret));
    try { ta.setSelectionRange(at, at); } catch { /* поле ещё не готово */ }
    try { ta.scrollIntoView({ block: 'nearest' }); } catch { /* */ }
  } else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  syncTypeBtn(); showCmd(null); onSel();
}

/* ---------- ввод ---------- */

function syncText(ta) {
  const b = blockOf(ta.dataset.t);
  if (!b) return;
  b.text = fromEditB(b, ta.value, ed && ed.id === b.id ? ed.map : refMap(b.text, nameOf));
  changed();
}
function showCmd(qv) {
  const bar = root.querySelector('[data-cmdbar]');
  if (!bar) return;
  const list = qv == null ? [] : matchCommands(qv, T).filter((c) => c !== 'tpl' || templateIds(ctx.church, hasEvents()).length);
  bar.hidden = !list.length;
  bar.innerHTML = list.map((c) => '<button type="button" data-cmd="' + c + '">' + esc(T('cmd.' + c)) + '</button>').join('');
}
function onInput(e) {
  const t = e.target, f = t.dataset && t.dataset.f;
  if (f === 'q') { q = t.value; refreshList(); return; }
  if (f === 'title') {
    const p = cur();
    if (p) { p.title = t.value.slice(0, LIMITS.title); renamed.add(p.id); changed(p); const cc = root.querySelector('[data-cc]'); if (cc) cc.textContent = label(p); sideSoon(); }
    return;
  }
  if (f === 'find') { find.q = t.value; runFind(true); return; }
  if (t.dataset && t.dataset.tc) { cellInput(t); return; }
  const ta = t.closest && t.closest('.nbt');
  if (!ta) return;
  const b = blockOf(ta.dataset.t);
  if (b && b.t === 'p' && e.inputType && e.inputType.startsWith('insert')) { // «# », «- », «1. »… в начале блока
    const sc = mdShortcut(ta.value);
    if (sc) { setType(b, sc.t, sc.lv || 1); b.text = ''; ed.map = {}; changed(); renderOne(b.id); activate(b.id); return; }
  }
  autosize(ta);
  syncText(ta);
  const caret = ta.selectionStart;
  if (b && !PLAIN_TYPES.includes(b.t) && e.inputType && e.inputType.startsWith('insert') && openedRef(ta.value, caret)) { openPicker(['p', 's', 'l', 'r'], { replace: 2, at: caret }); return; }
  showCmd(b && !PLAIN_TYPES.includes(b.t) ? commandQuery(ta.value) : null);
}

const prevVisible = (p, i) => { const hid = hiddenIds(p.blocks); let j = i - 1; while (j >= 0 && hid.has(p.blocks[j].id)) j--; return j; };
const nextVisible = (p, i) => { const hid = hiddenIds(p.blocks); let j = i + 1; while (j < p.blocks.length && hid.has(p.blocks[j].id)) j++; return j < p.blocks.length ? j : -1; };

function splitAt(ta) {
  const b = blockOf(ta.dataset.t), p = cur();
  if (!b || !p) return;
  const val = ta.value, s = ta.selectionStart, en = ta.selectionEnd, map = ed.map, i = p.blocks.indexOf(b), d = b.d || 0;
  if (PLAIN_TYPES.includes(b.t)) { // код и аккорды: Enter — новая строка; второй Enter на пустой последней строке — выход
    if (s === val.length && en === val.length && val.endsWith('\n')) {
      b.text = val.replace(/\n+$/, ''); const nb = newBlock('p', '', d ? { d } : {}); p.blocks.splice(i + 1, 0, nb); changed(); renderOne(b.id); renderBlocks(); activate(nb.id, 0);
    } else { insertText('\n', null, 0, true); }
    return;
  }
  if (['li', 'ol', 'todo'].includes(b.t) && !val.trim()) {
    if (d > 0) { b.d = d - 1; if (!b.d) delete b.d; fixDepth(p.blocks); } else { setType(b, 'p'); }
    changed(); renderBlocks(); activate(b.id); return;
  }
  b.text = fromEditB(b, val.slice(0, s), map);
  const rest = fromEditB(b, val.slice(en), map);
  let t = b.t, nd = d, at = i + 1;
  if (t === 'h' || t === 'quote' || t === 'callout') t = 'p';
  if (t === 'toggle') { t = 'p'; if (b.open) nd = d + 1; else at = subtreeEnd(p.blocks, i); }
  const nb = newBlock(t, rest, nd ? { d: nd } : {});
  p.blocks.splice(at, 0, nb);
  fixDepth(p.blocks);
  changed(); renderBlocks(); activate(nb.id, 0);
}
function backAtStart(ta) {
  const b = blockOf(ta.dataset.t), p = cur();
  if (!b || !p) return false;
  if (b.t !== 'p') { setType(b, 'p'); changed(); renderOne(b.id); activate(b.id, 0); return true; }
  if (b.d) { b.d--; if (!b.d) delete b.d; fixDepth(p.blocks); changed(); renderBlocks(); activate(b.id, 0); return true; }
  const i = p.blocks.indexOf(b), j = prevVisible(p, i);
  if (j < 0) return false;
  const prev = p.blocks[j];
  if (!isText(prev)) {
    if (ta.value) return false; // перед ним картинка/таблица: непустой текст не склеиваем
    p.blocks.splice(i, 1); ed = null; changed(); renderBlocks(); activate(prev.id); return true;
  }
  const at = toEditL(prev.text).length;
  prev.text += fromEditB(prev, ta.value, ed.map);
  p.blocks.splice(i, 1);
  ed = null; changed(); renderBlocks(); activate(prev.id, at);
  return true;
}
function moveCaret(ta, dir) {
  const p = cur(), b = blockOf(ta.dataset.t);
  if (!p || !b) return false;
  const i = p.blocks.indexOf(b), j = dir < 0 ? prevVisible(p, i) : nextVisible(p, i);
  if (j < 0) return false;
  const t = p.blocks[j];
  if (!isText(t)) { activate(t.id); return true; }
  activate(t.id, dir < 0 ? toEditL(t.text).length : 0);
  return true;
}
function indentBlock(b, dir) {
  const p = cur();
  if (!p || !b) return;
  const i = p.blocks.indexOf(b), maxD = i === 0 ? 0 : Math.min(LIMITS.depth, (p.blocks[i - 1].d || 0) + 1), d = Math.max(0, Math.min(maxD, (b.d || 0) + dir));
  if (d === (b.d || 0)) return;
  if (d) b.d = d; else delete b.d;
  fixDepth(p.blocks); changed();
  renderBlocks();
  if (isText(b)) activate(b.id, (areaOf(b.id) || {}).selectionStart); else activate(b.id);
}
function onKey(e) {
  if (e.target.dataset && e.target.dataset.f === 'title' && e.key === 'Enter') { e.preventDefault(); const p = cur(); if (p) activate(p.blocks[0].id, 0); return; }
  if (e.target.dataset && e.target.dataset.f === 'find' && e.key === 'Enter') { e.preventDefault(); stepFind(e.shiftKey ? -1 : 1); return; }
  if (e.target.dataset && e.target.dataset.tc) { cellKey(e); return; }
  const ta = e.target.closest && e.target.closest('.nbt');
  if (!ta) return;
  const b = blockOf(ta.dataset.t);
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    const first = root.querySelector('[data-cmdbar] [data-cmd]');
    if (first && !root.querySelector('[data-cmdbar]').hidden) { runCmd(first.dataset.cmd); return; }
    splitAt(ta);
  } else if (e.key === 'Backspace' && ta.selectionStart === 0 && ta.selectionEnd === 0) {
    if (backAtStart(ta)) e.preventDefault();
  } else if (e.key === 'Tab' && b) {
    e.preventDefault();
    if (PLAIN_TYPES.includes(b.t) && !e.shiftKey) insertText('  ', null, 0, true); else indentBlock(b, e.shiftKey ? -1 : 1);
  } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.shiftKey && !e.altKey && !e.isComposing) {
    const v = ta.value, c = ta.selectionStart;
    if (ta.selectionEnd === c && ((e.key === 'ArrowUp' && !v.slice(0, c).includes('\n') && ta.scrollHeight <= ta.clientHeight + 24 && c === 0) || (e.key === 'ArrowDown' && c === v.length))) { if (moveCaret(ta, e.key === 'ArrowUp' ? -1 : 1)) e.preventDefault(); }
  }
}
function onPaste(e) {
  const ta = e.target.closest && e.target.closest('.nbt');
  if (!ta) return;
  const txt = (e.clipboardData && e.clipboardData.getData('text/plain')) || '';
  const b = blockOf(ta.dataset.t);
  if (!b || PLAIN_TYPES.includes(b.t) || !looksLikeMarkdown(txt)) return;
  e.preventDefault();
  importMarkdown(txt, 'вставка');
}

/* ---------- таблица ---------- */

function cellInput(inp) {
  const bb = inp.closest('[data-b]'), b = bb && blockOf(bb.dataset.b);
  if (!b || !b.rows) return;
  const [r, c] = inp.dataset.tc.split(':').map(Number);
  if (!b.rows[r] || b.rows[r][c] == null) return;
  b.rows[r][c] = inp.value.slice(0, LIMITS.cell);
  changed();
}
function focusCell(id, r, c) {
  const el = root.querySelector('[data-b="' + CSS.escape(id) + '"] [data-tc="' + r + ':' + c + '"]');
  if (el) { el.focus({ preventScroll: true }); try { el.select(); } catch { /* */ } }
}
function cellKey(e) {
  const inp = e.target, bb = inp.closest('[data-b]'), b = bb && blockOf(bb.dataset.b);
  if (!b || !b.rows) return;
  const [r, c] = inp.dataset.tc.split(':').map(Number), R = b.rows.length, C = b.rows[0].length;
  let nr = r, nc = c;
  if (e.key === 'Enter') { e.preventDefault(); nr = r + 1; } else if (e.key === 'Tab') { e.preventDefault(); nc = c + (e.shiftKey ? -1 : 1); if (nc >= C) { nc = 0; nr++; } if (nc < 0) { nc = C - 1; nr--; } }
  else if (e.key === 'ArrowDown') { e.preventDefault(); nr++; } else if (e.key === 'ArrowUp') { e.preventDefault(); nr--; } else return;
  if (nr >= R) { if (e.key === 'Enter' || e.key === 'Tab') { tableOp(b, 'addr'); nr = R; } else return; }
  if (nr < 0) return;
  focusCell(b.id, nr, nc);
}
function tableOp(b, k) {
  const rows = b.rows, tc = tcell && tcell.id === b.id ? tcell : { r: rows.length - 1, c: rows[0].length - 1 };
  if (k === 'addr') { if (rows.length >= LIMITS.rows) return; rows.splice(tc.r + 1, 0, rows[0].map(() => '')); tc.r++; }
  else if (k === 'addc') { if (rows[0].length >= LIMITS.cols) return; rows.forEach((r) => r.splice(tc.c + 1, 0, '')); tc.c++; }
  else if (k === 'delr') { if (rows.length <= 1) return; rows.splice(tc.r, 1); tc.r = Math.min(tc.r, rows.length - 1); }
  else if (k === 'delc') { if (rows[0].length <= 1) return; rows.forEach((r) => r.splice(tc.c, 1)); tc.c = Math.min(tc.c, rows[0].length - 1); }
  changed(); tcell = { id: b.id, r: tc.r, c: tc.c };
  const el = root.querySelector('[data-b="' + CSS.escape(b.id) + '"] .nbx');
  if (el) { el.innerHTML = tableHTML(b); focusCell(b.id, tc.r, tc.c); }
}

/* ---------- типы блоков, команды «/», вставки ---------- */

function setType(b, t, lv = 1) {
  if (!BLOCK_TYPES.includes(t)) return;
  b.t = t;
  if (t === 'todo') b.done = !!b.done; else delete b.done;
  if (t === 'h' && lv > 1) b.lv = lv; else delete b.lv;
  if (t === 'toggle') b.open = b.open !== false; else delete b.open;
  if (t === 'table') { if (!b.rows) b.rows = normalizeBlock({ t: 'table' }).rows; } else delete b.rows;
  if (t === 'table' || t === 'hr' || t === 'sub') b.text = '';
}
// Превратить блок: «пустые» виды (таблица, разделитель, подстраницы) не стирают текст — идут новым блоком следом
function convert(b, t, lv = 1) {
  const p = cur();
  if (!p || !b) return;
  if (b.t === 'table' && b.rows.some((r) => r.some((c) => c.trim()))) { ctx.ui.toast(T('table.keep')); return; }
  if (OWN_TYPES.includes(b.t)) { // сет-лист и запись не стираются: новый блок — следом
    const nb = newBlock(t, '', { ...(b.d ? { d: b.d } : {}), ...(t === 'h' && lv > 1 ? { lv } : {}) });
    p.blocks.splice(p.blocks.indexOf(b) + 1, 0, nb);
    changed(); ed = null; renderBlocks(); activate(nb.id); return;
  }
  if (['table', 'hr', 'sub'].includes(t) && b.text.trim()) {
    const nb = newBlock(t, '', b.d ? { d: b.d } : {});
    p.blocks.splice(subtreeEnd(p.blocks, p.blocks.indexOf(b)), 0, nb);
    changed(); renderBlocks(); activate(nb.id); return;
  }
  setType(b, t, lv);
  if (['hr', 'sub', 'table'].includes(t) && p.blocks.at(-1) === b) { const nb = newBlock('p'); p.blocks.push(nb); }
  changed(); ed = ed && ed.id === b.id ? { id: b.id, map: {} } : ed;
  renderBlocks(); activate(b.id);
}
function runCmd(c) {
  const b = ed && blockOf(ed.id);
  if (!b) return;
  b.text = ''; if (ed) ed.map = {};
  if (c === 'h' || c === 'h2' || c === 'h3') { convert(b, 'h', c === 'h' ? 1 : +c[1]); return; }
  if (['li', 'ol', 'todo', 'quote', 'callout', 'hr', 'code', 'toggle', 'table', 'sub', 'chords'].includes(c)) { convert(b, c); return; }
  changed(); renderOne(b.id); activate(b.id);
  if (c === 'song') openSongAdd('команда /', 0);
  else if (c === 'rec') openPicker(['r'], { replace: 0, at: 0 });
  else if (c === 'page') openPicker(['p'], { replace: 0, at: 0 });
  else if (c === 'card') openPicker(['p', 's', 'l', 'r'], { replace: 0, at: 0, card: true });
  else if (c === 'date') insertText(todayText());
  else if (c === 'tpl') templateSheet('insert');
  else if (c === 'setlist') setlistPick();
  else if (c === 'voice') recordVoice();
  else if (c === 'camera') cameraSheet();
}
const todayText = () => { const d = new Date(); return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0'); };

// Вставить текст в позицию каретки активного блока (pend — где она была, когда открылась шторка)
function insertText(txt, at = null, replace = 0, grow = false) {
  const b = ed && blockOf(ed.id), ta = b && areaOf(b.id);
  if (!b || !ta) return;
  const pos = at == null ? ta.selectionStart : at, val = ta.value, start = Math.max(0, pos - replace);
  ta.value = val.slice(0, start) + txt + val.slice(grow ? ta.selectionEnd : pos);
  syncText(ta); autosize(ta);
  ta.focus({ preventScroll: true });
  const c = start + txt.length;
  try { ta.setSelectionRange(c, c); } catch { /* */ }
}
// tail — подпись после ссылки строкой (« · Am» у песни с тональностью, как в сет-листе-копии)
function insertRef(kind, id, title, card = false, tail = '') {
  const b = ed && blockOf(ed.id);
  if (!b) return;
  const lab = String(title || '').replace(/[[\]|]/g, ' ').replace(/\s+/g, ' ').trim() || T(kind === 'r' ? 'pick.rec' : kind === 'p' ? 'pick.page' : kind === 'l' ? 'pick.set' : 'pick.song');
  if (card) { // карточка-ссылка отдельным блоком
    const p = cur(), tok = encodeRef(kind, id, lab);
    if (b.text.trim() || !isText(b)) { const nb = newBlock('link', tok); p.blocks.splice(subtreeEnd(p.blocks, p.blocks.indexOf(b)), 0, nb); } else { b.t = 'link'; b.text = tok; delete b.done; delete b.lv; delete b.open; }
    changed(); ed = null; renderBlocks(); pend = null; log('карточка-ссылка добавлена (' + kind + ')'); return;
  }
  let l = lab, n = 1;
  const tok = encodeRef(kind, id, l);
  while (ed.map[l] && ed.map[l] !== tok) l = lab + ' ' + (++n); // два разных с одним названием
  ed.map[l] = encodeRef(kind, id, l);
  const pe = pend || { at: null, replace: 0 };
  insertText('[[' + l + ']]' + (tail ? ' · ' + tail : '') + ' ', pe.at, pe.replace);
  pend = null;
}

/* ---------- оформление выделенного текста ---------- */

const selOf = () => { const ta = document.activeElement; return ta && ta.classList && ta.classList.contains('nbt') && ta.selectionEnd > ta.selectionStart ? ta : null; };
function onSel() {
  const box = root && root.querySelector('[data-bar-box]');
  if (!box) return;
  const ta = selOf(), b = ta && blockOf(ta.dataset.t);
  box.dataset.mode = ta && b && !PLAIN_TYPES.includes(b.t) ? 'fmt' : 'edit';
}
function applyMark(mark) {
  const ta = selOf();
  if (!ta) return;
  const r = toggleMark(ta.value, ta.selectionStart, ta.selectionEnd, mark);
  ta.value = r.value; syncText(ta); autosize(ta);
  try { ta.setSelectionRange(r.s, r.e); } catch { /* */ }
  ta.focus({ preventScroll: true });
}
function linkSheet() {
  const ta = selOf();
  if (!ta) return;
  const s = ta.selectionStart, e = ta.selectionEnd, m = /^\[[^\]]*\]\((https?:\/\/[^\s)]*)\)$/.exec(ta.value.slice(s, e));
  askText(T('fmt.link'), m ? m[1] : 'https://', T('save'), (url) => {
    const r = setLink(ta.value, s, e, url);
    if (!r) { ctx.ui.toast(T('link.bad')); log('адрес ссылки отклонён', 'w'); return; }
    ta.value = r.value; syncText(ta); autosize(ta);
    try { ta.setSelectionRange(r.s, r.e); } catch { /* */ }
    ta.focus({ preventScroll: true });
  }, 'url');
}

/* ---------- шторки ---------- */

function listSheet(title, rows, onPick, extra = '') {
  ctx.ui.sheet(() => ctx.ui.snav(title) + '<div class="nbpick"><div class="nbl">' + rows.map((r) => '<div class="nbc' + (r.on ? ' on' : '') + (r.danger ? ' dng' : '') + '" role="button" tabindex="0" data-m="' + esc(r.id) + '">' + (r.icon || '') + '<div class="nbct"><b>' + esc(r.label) + '</b>' + (r.sub ? '<span>' + esc(r.sub) + '</span>' : '') + '</div></div>').join('') + '</div>' + extra + '</div>', (el, sh) => {
    el.addEventListener('click', (e) => {
      const m = e.target.closest('[data-m]');
      if (!m) return;
      sh.close();
      onPick(m.dataset.m);
    });
  });
}
function pickRows(items, qv, create = false) {
  const n = qv.trim().toLowerCase(), list = n ? items.filter((x) => (x.title + ' ' + (x.sub || '')).toLowerCase().includes(n)) : items;
  // «Новая страница „…“»: набранного названия нет среди страниц — создать её и сослаться (как в Obsidian)
  const mk = create && n && !items.some((x) => x.kind === 'p' && normTitle(x.title) === normTitle(qv)) ? '<div class="nbc nbnew" role="button" tabindex="0" data-pick="" data-k="new">' + I.plus + '<div class="nbct"><b>' + esc(T('pick.newPage', { name: qv.trim().slice(0, LIMITS.title) })) + '</b></div></div>' : '';
  return mk + list.slice(0, 200).map((x) => '<div class="nbc" role="button" tabindex="0" data-pick="' + esc(x.id) + '" data-k="' + x.kind + '">' + (x.icon || '') + '<div class="nbct"><b>' + esc(x.title) + '</b>' + (x.sub ? '<span>' + esc(x.sub) + '</span>' : '') + '</div></div>').join('');
}
function pickSheet(title, items, empty, onPick, create = null) {
  if (!items.length && !create) { ctx.ui.toast(empty); pend = null; return; }
  ctx.ui.sheet(() => ctx.ui.snav(title) + '<div class="nbpick"><input type="search" data-q placeholder="' + esc(T(create ? 'pick.searchNew' : 'pick.search')) + '" aria-label="' + esc(T('pick.search')) + '" enterkeyhint="go" autocomplete="off"><div class="nbl" data-pl>' + (items.length ? pickRows(items, '') : '<div class="nbnone">' + esc(empty) + '</div>') + '</div></div>', (el, sh) => {
    const pl = el.querySelector('[data-pl]'), inp = el.querySelector('[data-q]');
    const choose = (r) => { sh.close(); if (r.dataset.k === 'new') create(inp.value.trim()); else onPick(items.find((x) => x.id === r.dataset.pick && x.kind === r.dataset.k)); };
    inp.addEventListener('input', () => { pl.innerHTML = pickRows(items, inp.value, !!create); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); const f = pl.querySelector('[data-pick]'); if (f) choose(f); } });
    el.addEventListener('click', (e) => { const r = e.target.closest('[data-pick]'); if (r) choose(r); });
  }, { onClose: () => { const ta = ed && areaOf(ed.id); if (ta) setTimeout(() => ta.focus({ preventScroll: true }), 30); } });
}
// Выбор ссылки: страницы, песни, сет-листы, записи (kinds — какие виды показать); со страницами — и «Новая страница „…“» по набранному
function openPicker(kinds, p = { replace: 0, at: null }) {
  if (!ed) { const pg = cur(); if (!pg) return; activate(pg.blocks.at(-1).id); }
  const ta = ed && areaOf(ed.id);
  pend = { replace: p.replace, at: p.at != null ? p.at : ta ? ta.selectionStart : null, card: !!p.card };
  let items = [];
  if (kinds.includes('p')) items.push(...sortPages(pages().filter((x) => x.id !== pid)).map((x) => ({ kind: 'p', id: x.id, title: label(x), sub: pathOf(x) || T('kind.page'), icon: pageIcon(x) })));
  if (kinds.includes('s')) items.push(...ctx.songs().map((s) => ({ kind: 's', id: s.id, title: s.title, sub: s.artist || T('kind.song'), icon: I.song })));
  if (kinds.includes('l')) items.push(...setlists().map((l) => ({ kind: 'l', id: l.id, title: l.title || T('untitled'), sub: T('kind.set') + ' · ' + ctx.tn('songsN', l.n || 0), icon: I.set })));
  if (kinds.includes('r')) {
    try { items.push(...ctx.files.list('audio').filter((r) => r && r.id && r.name).map((r) => ({ kind: 'r', id: r.id, title: r.name, sub: T('kind.rec'), icon: I.rec }))); } catch (e) { log('список записей не прочитан (' + (e && e.message || e) + ')', 'w'); }
  }
  const only = kinds.length === 1 ? kinds[0] : null;
  const card = pend.card;
  const create = kinds.includes('p') ? (name) => { const pg = quickPage(name); if (pg) insertRef('p', pg.id, label(pg), card); else pend = null; } : null;
  pickSheet(T(only === 's' ? 'pick.song' : only === 'r' ? 'pick.rec' : only === 'p' ? 'pick.page' : only === 'l' ? 'pick.set' : 'pick.any'), items, T(only === 's' ? 'pick.noSongs' : only === 'r' ? 'pick.noRecs' : only === 'p' ? 'pick.noPages' : only === 'l' ? 'pick.noSets' : 'pick.none'), (x) => insertRef(x.kind, x.id, x.title, card), create);
}
// «Песня» (макет 13.12.2026): шторка «Из библиотеки / Вручную» с панелью тональности (addsong.js); в текст — ссылка и « · тональность»
function openSongAdd(via, at = null) {
  if (!ed) { const pg = cur(); if (!pg) return; activate(pg.blocks.at(-1).id); }
  const ta = ed && areaOf(ed.id);
  pend = { replace: 0, at: at != null ? at : ta ? ta.selectionStart : null, card: false };
  songAddSheet({ ctx, T, esc, log, I, via, onPick: (s, key) => insertRef('s', s.id, s.title, false, key),
    onClose: () => { const a = ed && areaOf(ed.id); if (a) setTimeout(() => a.focus({ preventScroll: true }), 30); } });
}
// Новая страница по названию из ссылки — без перехода на неё (корневая; перенести — меню страницы) → страница или null
function quickPage(name, via = 'выбор ссылки') {
  const title = String(name || '').replace(/[[\]|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LIMITS.title);
  if (!title) return null;
  if (pages().length >= LIMITS.pages) { ctx.ui.toast(T('limit.pages')); log('лимит страниц достигнут (' + LIMITS.pages + ')', 'w'); return null; }
  const pg = newPage(title, null, Date.now());
  pages().unshift(pg);
  dirty = true; flush(); sideSoon();
  log('страница создана из ссылки (способ: ' + via + '), всего ' + pages().length);
  return pg;
}
// Касание чипа [[Название]] без страницы: создать её, привязать такие ссылки текущей страницы к ней и открыть
function wikiCreate(title) {
  const ex = pageByTitle(title);
  const pg = ex || quickPage(title, 'чип [[Название]]');
  if (!pg) return;
  const p = cur();
  if (p) {
    const tok = encodeRef('p', pg.id, pg.title), want = normTitle(title);
    let n = 0;
    p.blocks.forEach((b) => { if (b.text && !PLAIN_TYPES.includes(b.t)) { const nx = b.text.replace(/\[\[([^[\]|\n]{1,120})\]\]/g, (m, t) => (normTitle(t) === want ? (n++, tok) : m)); b.text = nx; } });
    if (n) { changed(p); flush(); }
  }
  nav(pg.id);
}

function askText(title, initial, btn, onSave, mode = 'text') {
  ctx.ui.sheet(() => ctx.ui.snav(title) + '<div class="nbpick"><input data-nm value="' + esc(initial) + '" maxlength="' + (mode === 'url' ? 500 : LIMITS.title) + '" aria-label="' + esc(title) + '"' + (mode === 'url' ? ' type="url" inputmode="url" autocapitalize="off"' : '') + ' autocomplete="off"><button type="button" class="nbbtn" data-save>' + esc(btn) + '</button></div>', (el, sh) => {
    const inp = el.querySelector('[data-nm]');
    const go = () => { sh.close(); onSave(inp.value.trim()); };
    el.querySelector('[data-save]').addEventListener('click', go);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    setTimeout(() => { inp.focus(); inp.select(); }, 60);
  });
}
const askName = (initial, onSave) => askText(T('renameTitle'), initial, T('save'), onSave);

function templateSheet(mode, parent = null) {
  const ids = templateIds(ctx.church, hasEvents());
  listSheet(T('tpl.title'), ids.map((id) => ({ id, label: tplName(id) })), (id) => {
    if (id === 'setlist') { setlistSheet(mode, parent); return; }
    if (mode === 'new') createPage(id, 'шторка', parent); else insertTemplate(id);
  });
}
function setlistSheet(mode, parent) {
  let evs = [];
  try { evs = ctx.calendar.upcoming(); } catch (e) { log('события календаря не прочитаны (' + (e && e.message || e) + ')', 'w'); }
  if (!evs.length) { ctx.ui.toast(T('setlist.none')); return; }
  const lang = ctx.lang(), when = (e) => new Date(e.start).toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'long' }) + (e.allDay ? '' : ' · ' + new Date(e.start).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }));
  listSheet(T('setlist.pick'), evs.map((e) => ({ id: e.id + '@' + e.start, label: e.title || T('untitled'), sub: when(e) + ' · ' + ctx.tn('songsN', e.songs.length) })), (key) => {
    const ev = evs.find((e) => e.id + '@' + e.start === key);
    if (!ev) return;
    const by = new Map(ctx.songs().map((s) => [s.id, s])), songs = ev.songs.map((id) => by.get(id)).filter(Boolean).map((s) => ({ id: s.id, title: s.title, key: s.key, bpm: s.bpm }));
    const pg = setlistPage(ev, songs, T, when(ev), Date.now(), parent ? { parent } : {});
    if (mode === 'insert') { const cp = cur(); if (cp) { cp.blocks.push(...pg.blocks); fixDepth(cp.blocks); changed(); ed = null; renderPage(); } } else addPage(pg, 'сет-лист');
    log('сет-лист из события: песен ' + songs.length + ' из ' + ev.songs.length);
  });
}
function insertTemplate(id) {
  const p = cur(), b = ed && blockOf(ed.id);
  if (!p) return;
  const blocks = templateBlocks(id, T);
  let at = b ? p.blocks.indexOf(b) + 1 : p.blocks.length;
  if (b && !b.text.trim() && b.t === 'p') { p.blocks.splice(p.blocks.indexOf(b), 1); at--; } // пустой абзац заменяется шаблоном
  p.blocks.splice(at, 0, ...blocks);
  if (!p.title.trim() && id !== 'blank') p.title = tplName(id);
  ed = null; changed(); renderPage(); sideSoon();
  log('шаблон «' + id + '» вставлен в страницу, блоков ' + p.blocks.length);
}

/* ---------- вставка: живой сет-лист, звук, видео, фото ---------- */

// Куда ляжет вставка: страница и блок в момент нажатия (запись и камера возвращаются позже — человек мог уйти на другую страницу)
const anchorNow = () => ({ pid, bid: ed ? ed.id : null });
// Вставить блоки после блока-якоря (пустой абзац заменяется); в конце страницы остаётся абзац — писать дальше
function placeBlocks(nbs, at0 = anchorNow(), via = '') {
  const p = at0.pid ? pageById(at0.pid) : cur();
  if (!p || !nbs.length) return false;
  if (p.blocks.length + nbs.length > LIMITS.blocks) { ctx.ui.toast(T('limit.blocks')); log('вставка не поместилась (' + via + ')', 'w'); return false; }
  const b = at0.bid ? p.blocks.find((x) => x.id === at0.bid) : null;
  let at = b ? subtreeEnd(p.blocks, p.blocks.indexOf(b)) : p.blocks.length;
  if (b && isText(b) && b.t === 'p' && !b.text.trim()) { const i = p.blocks.indexOf(b); p.blocks.splice(i, 1); at = i; }
  p.blocks.splice(at, 0, ...nbs);
  if (!isText(p.blocks.at(-1))) p.blocks.push(newBlock('p'));
  fixDepth(p.blocks);
  changed(p); flush();
  if (root && p.id === pid && view === 'page') { if (ed && !p.blocks.some((x) => x.id === ed.id)) ed = null; renderBlocks(); }
  if (via) log(via + ' → в страницу');
  return true;
}
// Шторка «Вставить» (кнопка «+» на панели): песня с тональностью, сет-лист, звук, видео и фото, карточка-ссылка
function insertSheet() {
  const rows = [
    { id: 'song', label: T('pick.song'), icon: I.song },
    { id: 'setlist', label: T('ins.setlist'), icon: I.setlist },
    { id: 'voice', label: T('ins.voice'), icon: I.mic },
    { id: 'camera', label: T('ins.camera'), icon: I.photo },
    { id: 'card', label: T('type.card'), icon: I.card },
  ];
  listSheet(T('ins.title'), rows, (k) => {
    if (k === 'song') openSongAdd('меню «Вставить»');
    else if (k === 'setlist') setlistPick();
    else if (k === 'voice') recordVoice();
    else if (k === 'camera') cameraSheet();
    else if (k === 'card') openPicker(['p', 's', 'r'], { replace: 0, at: null, card: true });
  });
}
// Выбор сет-листа: «Живой» (по умолчанию — ссылка, состав всегда свежий) или «Копия» (снимок: заголовок и песни списком, как раньше)
function setlistPick() {
  let list = [];
  try { list = ctx.setlists ? ctx.setlists.list().filter((x) => x.n > 0) : []; } catch (e) { log('список сет-листов не прочитан (' + (e && e.message || e) + ')', 'w'); }
  if (!list.length) { ctx.ui.toast(T('setlist.none')); return; }
  const at0 = anchorNow(), lang = ctx.lang(), edId = ed && ed.id, ta0 = edId && areaOf(edId), caret = ta0 ? ta0.selectionStart : null;
  let mode = 'live';
  const when = (x) => { try { return x.start ? new Date(x.start).toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'long' }) : ''; } catch { return ''; } };
  ctx.ui.sheet(() => ctx.ui.snav(T('ins.setlist')) + '<div class="nbpick">' + ctx.ui.seg('slmode', [['live', esc(T('sl.live'))], ['copy', esc(T('sl.copy'))], ['link', esc(T('sl.link'))]], mode, T('sl.mode')) +
    '<div class="nbl">' + list.map((x) => '<div class="nbc" role="button" tabindex="0" data-m="' + esc(x.id) + '">' + I.setlist + '<div class="nbct"><b>' + esc(x.title || T('tpl.setlist')) + '</b><span>' + esc([when(x), ctx.tn('songsN', x.n)].filter(Boolean).join(' · ')) + '</span></div></div>').join('') + '</div></div>', (el, sh) => {
    el.addEventListener('click', (e) => {
      const v = e.target.closest('[data-seg="slmode"] [data-v]');
      if (v) { mode = v.dataset.v; el.querySelectorAll('[data-seg="slmode"] [data-v]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === mode))); return; }
      const m = e.target.closest('[data-m]');
      if (!m) return;
      sh.close();
      if (mode === 'link') insertSetLink(m.dataset.m, edId, caret);
      else insertSetlist(m.dataset.m, mode, at0);
    });
  });
}
// «Ссылка»: сет-лист чипом [[Название]] в строке (раньше — отдельная команда «/сет-лист», 15.12.2026 сведена в одну)
function insertSetLink(id, edId, caret) {
  const l = setById(id);
  if (!l) { ctx.ui.toast(T('sl.gone')); return; }
  const same = ed && ed.id === edId && blockOf(edId);
  if (!same) { const pg = cur(); if (!pg) return; activate(edId && blockOf(edId) ? edId : pg.blocks.at(-1).id); }
  pend = { replace: 0, at: same ? caret : null, card: false };
  insertRef('l', id, l.title || T('untitled'));
}
function insertSetlist(id, mode, at0 = anchorNow()) {
  const sl = slGet(id);
  if (!sl) { ctx.ui.toast(T('sl.gone')); return; }
  if (mode === 'copy') {
    const lang = ctx.lang(), when = sl.start ? new Date(sl.start).toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'long' }) : '';
    const pg = setlistPage({ title: sl.title }, sl.items.map((x) => ({ id: x.songId, title: x.title, key: x.key, bpm: x.bpm })), T, when);
    placeBlocks(pg.blocks, at0, 'сет-лист копией: песен ' + sl.items.length);
  } else placeBlocks([setlistBlock(sl)], at0, 'живой сет-лист: песен ' + sl.items.length);
}
function openSetlistBlock(id) {
  if (!slGet(id)) { ctx.ui.toast(T('sl.goneTap')); log('живой сет-лист: сет-лист удалён, показан снимок'); return; }
  flush();
  if (!ctx.openSetlist) return;
  log('живой сет-лист открыт по касанию');
  ctx.openSetlist(id, { onClose: () => { if (root && view === 'page') renderBlocks(); } }).catch((e) => { ctx.logErr(e); ctx.ui.toast(T('sl.openFail')); });
}

// Записать звук прямо в заметку — общей записью приложения (только микрофон): куски сразу на диск, оборванная запись восстанавливается
// при следующем запуске; готовая — в медиатеку с пометкой «из заметки» (nb), блок ссылается на неё
async function recordVoice() {
  const R = ctx.recorder;
  if (!R) { ctx.ui.toast(T('voice.unsupported')); log('запись звука: записи нет в этой сборке', 'w'); return; }
  if (voice || R.active) { ctx.ui.toast(T('voice.taken')); log('запись звука: идёт другая запись', 'w'); return; }
  const at0 = anchorNow(), t0 = performance.now();
  flush();
  voice = { at0, done: false, sh: null, timer: 0 };
  const res = await R.start({ tool: T('name'), only: 'mic', extra: { nb: at0.pid || '', noAuto: true } });
  log('запись звука: старт (способ: ' + (at0.bid ? 'панель' : 'меню') + ') → ' + res + ' за ' + Math.round(performance.now() - t0) + ' мс');
  if (res !== 'ok') {
    if (R.active) { try { await R.stop(); } catch (e) { ctx.logErr(e); } } // микрофон не дали — без звука приложения писать нечего
    voice = null;
    ctx.ui.toast(T({ busy: 'voice.busy', taken: 'voice.taken', mic: 'voice.mic', nosound: 'voice.nosound', unsupported: 'voice.unsupported' }[res] || 'voice.fail'));
    return;
  }
  const v = voice;
  const tick = (el) => {
    const st = R.state, tm = el.querySelector('[data-vtm]'), lv = el.querySelector('[data-vlv]');
    if (tm && st) tm.textContent = fmtSec((Date.now() - st.t0) / 1000);
    if (lv) lv.style.width = Math.max(0, Math.min(100, ((R.meter() + 60) / 60) * 100)) + '%';
  };
  v.sh = ctx.ui.sheet(() => ctx.ui.snav(T('ins.voice')) + '<div class="nbpick nbvrec"><div class="nbvtm num" data-vtm>0:00</div><div class="nbvlv" aria-hidden="true"><i data-vlv></i></div>' +
    '<button type="button" class="nbbtn nbvstop" data-vstop>' + I.stop + '<span>' + esc(T('voice.stop')) + '</span></button></div>', (el) => {
    el.querySelector('[data-vstop]').addEventListener('click', () => finishVoice('кнопка'));
    v.timer = setInterval(() => tick(el), 120);
  }, { onClose: () => finishVoice('шторка закрыта') });
}
async function finishVoice(how) {
  const v = voice;
  if (!v || v.done) return;
  v.done = true;
  clearInterval(v.timer);
  try { if (v.sh) v.sh.close(); } catch { /* уже */ }
  let rec = null;
  try { rec = await ctx.recorder.stop(); } catch (e) { ctx.logErr(e); }
  voice = null;
  if (!rec) { const why = ctx.recorder.lastFail === 'short' ? 'short' : 'save'; ctx.ui.toast(T(why === 'short' ? 'voice.short' : 'voice.saveFail')); log('запись звука: не сохранена (код ' + why + (why === 'short' ? ', короче секунды' : ', база не приняла или куски не прочитались') + '), ' + how, 'w'); return; }
  log('запись звука: сохранена в медиатеку (' + Math.round(rec.dur || 0) + ' с, ' + Math.round((rec.size || 0) / 1024) + ' КБ, ' + (rec.type || '?') + '), ' + how);
  if (placeBlocks([mediaBlock(rec, 'audio')], v.at0, 'запись звука')) ctx.ui.toast(T('voice.saved'));
}

// Видео и фото — камерой телефона (выбор файла с capture: на Android открывается камера) или из галереи; файл — в медиатеку
function cameraSheet() {
  const at0 = anchorNow();
  listSheet(T('ins.camera'), [
    { id: 'photo', label: T('cam.photo'), icon: I.photo },
    { id: 'video', label: T('cam.video'), icon: I.video },
    { id: 'file', label: T('cam.file'), icon: I.page },
  ], (k) => pickFile(k, at0)); // выбор файла — в том же касании (иначе система не откроет камеру)
}
function pickFile(kind, at0) {
  const inp = root && root.querySelector('[data-nbfile]');
  if (!inp) return;
  inp.accept = kind === 'photo' ? 'image/*' : kind === 'video' ? 'video/*' : 'image/*,video/*,audio/*';
  if (kind === 'file') inp.removeAttribute('capture'); else inp.setAttribute('capture', 'environment');
  inp.value = '';
  fileAt = { ...at0, how: kind };
  log('камера: выбор файла (' + kind + ')');
  try { inp.click(); } catch (e) { log('выбор файла не открылся (' + (e && e.message || e) + ')', 'w'); ctx.ui.toast(T('media.fail')); }
}
async function onFile(e) {
  const inp = e.target, f = inp.files && inp.files[0];
  const at0 = fileAt || { ...anchorNow(), how: 'файл' };
  fileAt = null;
  if (!f) return;
  try { await addMediaFile(f, at0); } finally { inp.value = ''; }
}
const IMG = /\.(jpe?g|png|webp|heic|heif|gif|avif)$/i, VID = /\.(mp4|m4v|mov|webm|3gp|mkv|ogv)$/i, AUD = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i;
async function addMediaFile(f, at0) {
  const t0 = performance.now(), type = f.type || '';
  const mk = /^image\//.test(type) || IMG.test(f.name) ? 'photo' : /^video\//.test(type) || VID.test(f.name) ? 'video' : /^audio\//.test(type) || AUD.test(f.name) ? 'audio' : '';
  if (!mk) { ctx.ui.toast(T('media.bad')); log('камера: файл не подошёл (' + (type || 'тип неизвестен') + ', ' + Math.round(f.size / 1024) + ' КБ)', 'w'); return; }
  const now = Date.now(), ext = (/\.([a-z0-9]{2,5})$/i.exec(f.name) || [])[1] || (type.split('/')[1] || '').replace('jpeg', 'jpg').replace('quicktime', 'mov');
  let d = '';
  try { d = new Date(now).toLocaleString(ctx.lang(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { d = new Date(now).toISOString().slice(0, 16); }
  const rec = { id: 'nb' + now.toString(36) + Math.random().toString(36).slice(2, 5), name: T('media.' + mk) + ' — ' + d + (ext ? '.' + ext.toLowerCase() : ''), size: f.size, type: type || (mk === 'photo' ? 'image/jpeg' : mk === 'video' ? 'video/mp4' : 'audio/mpeg'),
    songs: [], created: now, blob: f, kind: mk === 'photo' ? 'photo' : 'audio', ...(mk === 'video' ? { video: true } : {}), nb: at0.pid || '', noAuto: true, rtool: T('name') };
  let ok = false;
  try { ok = (await ctx.files.add(rec)) !== false; } catch (e) { ctx.logErr(e); }
  if (!ok) { ctx.ui.toast(T('media.fail')); log('камера: файл не сохранён (' + mk + ', ' + Math.round(f.size / 1024) + ' КБ' + (rec.unsaved ? ', нет места' : '') + ')', 'e'); return; }
  try { await ctx.files.reread(rec); } catch { /* остаётся выбранный файл */ } // выбранный на Android файл (content://) — заменить копией из базы
  log('камера: ' + mk + ' сохранено в медиатеку (способ: ' + at0.how + ', ' + type + ', ' + Math.round(f.size / 1024) + ' КБ, ' + Math.round(performance.now() - t0) + ' мс)');
  placeBlocks([mediaBlock(rec, mk)], at0, mk === 'photo' ? 'фото' : mk === 'video' ? 'видео' : 'звук из файла');
}
// Фото на весь экран (касание фото в заметке)
function photoView(id) {
  const r = recById(id);
  if (!r || !r.blob) { ctx.ui.toast(T('media.gonePhoto')); return; }
  const u = urlOf(r);
  ctx.ui.sheet(() => ctx.ui.snav(r.name.replace(/\.[a-z0-9]{2,5}$/i, '')) + '<div class="nbpick nbphv"><img src="' + esc(u) + '" alt="' + esc(r.name) + '"></div>', () => {});
  log('фото открыто');
}
// Удалить блок записи: файл без вопроса не удаляется. Запись упомянута ещё где-то в блокноте или её нет — уходит только блок
function delMedia(b) {
  const id = mediaId(b), r = id ? recById(id) : null, others = id ? mediaUses(pages(), id, b.id) : 0;
  if (!r || others) { dropBlock(b); log('блок записи удалён, запись ' + (r ? 'упомянута ещё ' + others + ' раз — оставлена' : 'уже не в медиатеке')); return; }
  const photo = b.mk === 'photo';
  listSheet(T(photo ? 'media.delPhoto' : 'media.delAsk'), [
    { id: 'block', label: T('media.delBlock'), sub: T(photo ? 'media.keepPhoto' : 'media.keepRec') },
    { id: 'both', label: T(photo ? 'media.delBothPhoto' : 'media.delBoth'), sub: T('media.trash'), danger: true },
  ], async (k) => {
    if (k === 'both') {
      try { await ctx.files.trash([id]); log('блок и ' + (photo ? 'фото' : 'запись') + ' удалены (запись — в корзину медиатеки)'); }
      catch (e) { ctx.logErr(e); ctx.ui.toast(T('media.fail')); return; }
      const u = urls.get(id); if (u) { try { URL.revokeObjectURL(u); } catch { /* */ } urls.delete(id); }
    } else log('блок записи удалён, запись оставлена в медиатеке');
    dropBlock(b);
  });
}

function dateSheet(ts, allDay, blockId) {
  const b = blockOf(blockId), lang = ctx.lang(), d = new Date(+ts);
  const when = d.toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) + (allDay ? ' · ' + T('cal.allDay') : ' · ' + d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }));
  const base = b ? blockText(b).trim() : '';
  const title = (base || titleOf(cur() || { title: '', blocks: [] }) || T('untitled')).slice(0, 80);
  ctx.ui.sheet(() => ctx.ui.snav(T('cal.add')) + '<div class="nbpick"><div class="nbwhen">' + esc(when) + '</div><input data-ev value="' + esc(title) + '" maxlength="120" aria-label="' + esc(T('cal.eventTitle')) + '" autocomplete="off"><button type="button" class="nbbtn" data-save>' + esc(T('cal.add')) + '</button></div>', (el, sh) => {
    el.querySelector('[data-save]').addEventListener('click', () => {
      const id = ctx.calendar ? ctx.calendar.add({ title: el.querySelector('[data-ev]').value.trim() || title, start: +ts, allDay: !!allDay, note: '' }) : null;
      sh.close();
      if (id) { ctx.ui.toast(T('cal.done')); log('дата → календарь (' + (allDay ? 'весь день' : 'со временем') + ')'); }
      else { ctx.ui.toast(T('cal.fail')); log('событие не добавлено (нет календаря или ошибка записи)', 'w'); }
    });
  });
}

/* ---------- быстрый переключатель ---------- */

const hlText = (s, idx) => { const set = new Set(idx || []); return [...String(s)].map((ch, i) => (set.has(i) ? '<mark>' + esc(ch) + '</mark>' : esc(ch))).join(''); };
function switchRows(qv) {
  const n = qv.trim();
  let list;
  if (!n) {
    const rec = recent.map(pageById).filter(Boolean), pin = pages().filter((p) => p.pinned && !rec.includes(p));
    list = [...rec, ...pin, ...sortPages(pages()).filter((p) => !rec.includes(p) && !p.pinned)].slice(0, 30).map((p) => ({ page: p, hits: [], snippet: '', sHit: null }));
  } else list = quickSearch(pages(), n);
  if (!list.length) return '<div class="nbnone">' + esc(T('noMatch')) + '</div>';
  return list.map((r) => {
    const title = label(r.page), sub = r.snippet ? hlRange(r.snippet, r.sHit) : esc(pathOf(r.page) || preview(r.page, 70));
    return '<div class="nbc" role="button" tabindex="0" data-pick="' + esc(r.page.id) + '">' + pageIcon(r.page) + '<div class="nbct"><b>' + (r.hits.length && title === r.page.title.trim() ? hlText(title, r.hits) : esc(title)) + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</div></div>';
  }).join('');
}
const hlRange = (s, r) => (r ? esc(s.slice(0, r[0])) + '<mark>' + esc(s.slice(r[0], r[1])) + '</mark>' + esc(s.slice(r[1])) : esc(s));
function switchSheet() {
  if (!pages().length) { ctx.ui.toast(T('side.none')); return; }
  log('быстрый переключатель открыт, страниц ' + pages().length);
  ctx.ui.sheet(() => ctx.ui.snav(T('switch.title')) + '<div class="nbpick"><input type="search" data-q placeholder="' + esc(T('switch.ph')) + '" aria-label="' + esc(T('switch.ph')) + '" autocomplete="off"><div class="nbl" data-pl>' + switchRows('') + '</div></div>', (el, sh) => {
    const pl = el.querySelector('[data-pl]'), inp = el.querySelector('[data-q]');
    inp.addEventListener('input', () => { pl.innerHTML = switchRows(inp.value); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const f = pl.querySelector('[data-pick]'); if (f) { sh.close(); nav(f.dataset.pick); } } });
    el.addEventListener('click', (e) => { const r = e.target.closest('[data-pick]'); if (!r) return; sh.close(); nav(r.dataset.pick); });
    setTimeout(() => inp.focus(), 80);
  });
}

/* ---------- поиск на странице ---------- */

function openFind() {
  if (!cur()) return;
  find = { q: '', hits: [], i: 0 };
  renderPage();
  const inp = root.querySelector('[data-f="find"]');
  if (inp) inp.focus();
}
function runFind(reset) {
  const p = cur();
  if (!p || !find) return;
  find.hits = findInPage(p, find.q).map((i) => p.blocks[i].id);
  if (reset) find.i = 0;
  if (find.hits.length && find.i >= find.hits.length) find.i = 0;
  root.querySelectorAll('.nbb.hit').forEach((el) => el.classList.remove('hit', 'hitcur'));
  find.hits.forEach((id, k) => { const el = root.querySelector('[data-b="' + CSS.escape(id) + '"]'); if (el) el.classList.add('hit', ...(k === find.i ? ['hitcur'] : [])); });
  updFind(true);
}
function updFind(scroll = false) {
  const c = root.querySelector('[data-fcount]');
  if (!c || !find) return;
  c.textContent = find.q.trim() ? (find.hits.length ? (find.i + 1) + '/' + find.hits.length : '0') : '';
  const el = find.hits.length ? root.querySelector('[data-b="' + CSS.escape(find.hits[find.i]) + '"]') : null;
  if (el && scroll) { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { /* */ } }
}
function stepFind(d) {
  if (!find || !find.hits.length) return;
  find.i = (find.i + d + find.hits.length) % find.hits.length;
  runFind(false);
}
function closeFind() { find = null; renderPage(); }

/* ---------- страницы: создать, переименовать, перенести, удалить, открыть ---------- */

function addPage(p, via) {
  if (pages().length >= LIMITS.pages) { ctx.ui.toast(T('limit.pages')); log('лимит страниц достигнут (' + LIMITS.pages + ')', 'w'); return null; }
  try {
    pages().unshift(p);
    dirty = true; flush();
    if (p.parent) { openSet.add(p.parent); keep('exp', [...openSet].slice(-300)); }
    nav(p.id);
    log('страница создана (способ: ' + via + (p.parent ? ', подстраница' : '') + '), всего ' + pages().length);
    return p;
  } catch (e) { ctx.logErr(e); ctx.ui.toast(T('save.fail')); return null; }
}
function createPage(tpl = 'blank', via = 'кнопка', parent = null) {
  const extra = parent ? { parent } : {};
  const p = tpl === 'blank' ? newPage('', null, Date.now(), extra) : fromTemplate(tpl, T, Date.now(), extra);
  if (addPage(p, via) && tpl === 'blank') setTimeout(() => { const t = root && root.querySelector('[data-f="title"]'); if (t) t.focus(); }, 30);
}
function newPageFlow() { templateSheet('new'); }
function removePage(p) {
  const n = descendantIds(pages(), p.id).length;
  ctx.ui.confirm(T('del.title'), n ? T('del.text.n', { name: label(p), n }) : T('del.text', { name: label(p) }), T('delete')).then((yes) => {
    if (!yes) return;
    const parent = p.parent && pageById(p.parent) ? p.parent : null, cnt = removeTree(data(), p.id);
    if (!cnt) return;
    dirty = true; flush();
    recent = recent.filter((x) => pageById(x)); keep('recent', recent);
    hist = hist.filter((x, i) => !x || pageById(x) || i === 0); hi = Math.min(hi, hist.length - 1);
    if (pid && !pageById(pid)) { nav(parent, false); } else if (view === 'list') renderList();
    side.innerHTML = sideHTML();
    log('страница удалена вместе с подстраницами: ' + cnt + ', осталось ' + pages().length);
  });
}
function duplicatePage(p) {
  const c = duplicateTree(data(), p.id, { suffix: T('copy.suffix'), now: Date.now() });
  if (!c) { ctx.ui.toast(T('limit.pages')); log('копия не создана: лимит страниц', 'w'); return; }
  dirty = true; flush();
  log('страница скопирована, всего ' + pages().length);
  nav(c.id);
}
function moveSheet(p) {
  const rows = [{ id: '', label: T('move.root'), icon: I.home, on: !p.parent }];
  treeRows(pages(), new Set(pages().map((x) => x.id))).forEach((r) => {
    if (r.p.id === p.id || !canMove(pages(), p.id, r.p.id)) return;
    rows.push({ id: r.p.id, label: ' '.repeat(r.depth) + label(r.p), icon: pageIcon(r.p), on: p.parent === r.p.id });
  });
  listSheet(T('move.title'), rows, (id) => {
    if (movePage(data(), p.id, id || null, Date.now())) {
      dirty = true; flush(); if (id) { openSet.add(id); keep('exp', [...openSet].slice(-300)); }
      log('страница перенесена ' + (id ? 'в другую страницу' : 'в корень'));
      render();
    }
  });
}
function iconSheet(p) {
  ctx.ui.sheet(() => ctx.ui.snav(T('icon.title')) + '<div class="nbpick"><div class="nbgrid"><button type="button" data-ic="" class="' + (p.icon ? '' : 'on') + '" aria-label="' + esc(T('icon.none')) + '">' + I.page + '</button>' +
    EMOJI.map((e) => '<button type="button" data-ic="' + e + '" class="' + (p.icon === e ? 'on' : '') + '">' + e + '</button>').join('') + '</div></div>', (el, sh) => {
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ic]');
      if (!b) return;
      sh.close();
      if (b.dataset.ic) p.icon = b.dataset.ic; else delete p.icon;
      changed(p); flush(); render();
    });
  });
}
// Свой порядок: «Выше» / «Ниже» в меню удержания страницы — среди соседей по дереву; список переходит на «Свой порядок»
function movePageOrder(p, dir) {
  if (!moveSibling(data(), p.id, dir, Date.now())) { ctx.ui.toast(T(dir < 0 ? 'order.top' : 'order.bottom')); return; }
  dirty = true; flush();
  if (order !== 'own') { order = 'own'; keep('order', order); ctx.ui.toast(T('order.on')); }
  log('порядок страниц: ' + (dir < 0 ? 'выше' : 'ниже') + (p.parent ? ' (подстраница)' : ''));
  render();
}
function setOrder(o) {
  order = o === 'own' ? 'own' : 'recent'; keep('order', order);
  ctx.ui.toast(T(order === 'own' ? 'order.on' : 'order.off'));
  log('порядок списка: ' + (order === 'own' ? 'свой' : 'по правке'));
  render();
}
function pinPage(p) { if (p.pinned) delete p.pinned; else p.pinned = true; changed(p); flush(); render(); log(p.pinned ? 'страница закреплена' : 'закрепление снято'); }

function pageItems(p) {
  return [
    { label: T(p.pinned ? 'unpin' : 'pin'), icon: I.pin, run: () => pinPage(p) },
    { label: T('sub.new'), icon: I.plus, run: () => createPage('blank', 'меню', p.id) },
    { label: T('rename'), icon: I.pen, run: () => askName(p.title, (name) => { p.title = name.slice(0, LIMITS.title); renamed.add(p.id); changed(p); flush(); render(); }) },
    { label: T('icon.title'), icon: I.note, run: () => iconSheet(p) },
    { label: T('order.up'), icon: I.up, run: () => movePageOrder(p, -1) },
    { label: T('order.down'), icon: I.down, run: () => movePageOrder(p, 1) },
    { label: T('move.title'), icon: I.folder, run: () => moveSheet(p) },
    { label: T('duplicate'), icon: I.copy, run: () => duplicatePage(p) },
    { label: T('delete'), icon: I.trash, danger: true, run: () => removePage(p) },
  ];
}
function nav(id, push = true) {
  if (id && !pageById(id)) { ctx.ui.toast(T('page.gone')); log('переход к удалённой странице', 'w'); return; }
  flush();
  if (push && (hist[hi] || null) !== (id || null)) { hist.length = hi + 1; hist.push(id || null); if (hist.length > 60) hist.shift(); hi = hist.length - 1; }
  pid = id || null; view = pid ? 'page' : 'list'; ed = null; pend = null; find = null; tcell = null; sideOpen = false;
  if (pid) { touchRecent(pid); expandTo(pid); keep('last', pid); }
  render();
  const sc = root.querySelector('[data-sc]');
  if (sc) sc.scrollTop = 0;
}
function histStep(d) {
  for (let k = hi + d; k >= 0 && k < hist.length; k += d) {
    if (!hist[k] || pageById(hist[k])) { hi = k; nav(hist[k] || null, false); return; }
  }
}
// Справка по знакам: какие символы в начале строки и в тексте дают заголовок, список, жирный и т. д.
function keysSheet() {
  const sec = (k, rows) => '<div class="nbsec">' + esc(T(k)) + '</div>' + rows.map((r) => '<div class="nbkeyrow">' + esc(T('keys.' + r)) + '</div>').join('');
  ctx.ui.sheet(() => ctx.ui.snav(T('keys.title')) + '<div class="nbpick">' +
    sec('keys.s1', ['h', 'li', 'ol', 'todo', 'quote', 'code', 'hint']) + sec('keys.s2', ['b', 'i', 'u', 'st', 'hl', 'lnk']) + sec('keys.s3', ['sl', 'ref', 'ch']) + '</div>', () => {});
  log('справка по знакам открыта');
}
function moreSheet() {
  const p = cur();
  if (!p) return;
  const rows = [
    ...(ctx.ai ? [{ id: 'ai', label: T('ai'), icon: I.ai }] : []),
    { id: 'read', label: T('read.on'), icon: I.read },
    { id: 'find', label: T('find.title'), icon: I.search },
    { id: 'tpl', label: T('tpl.title'), icon: I.note },
    { id: 'imp', label: T('md.import'), icon: I.page },
    { id: 'md', label: T('share.md'), icon: I.share },
    { id: 'txt', label: T('share.txt'), icon: I.share },
    { id: 'copylist', label: T('copy.list'), icon: I.copy },
    { id: 'graph', label: T('graph.show'), icon: I.graph },
    { id: 'keys', label: T('keys.row'), icon: I.page },
    ...pageItems(p).map((it, i) => ({ id: 'p' + i, label: it.label, icon: it.icon, danger: it.danger, run: it.run })),
  ];
  const sizes = '<div class="nbfsr" role="group" aria-label="' + esc(T('fs.title')) + '"><span>' + esc(T('fs.title')) + '</span>' + STEPS.map((s, i) => '<button type="button" data-fs="' + i + '" class="' + (fs === i ? 'on' : '') + '" style="font-size:' + (14 + i * 4) + 'px" aria-label="' + esc(T('fs.' + i)) + '">A</button>').join('') + '</div>';
  ctx.ui.sheet(() => ctx.ui.snav(label(p)) + '<div class="nbpick"><div class="nbl">' + sizes + rows.map((r) => '<div class="nbc' + (r.danger ? ' dng' : '') + '" role="button" tabindex="0" data-m="' + r.id + '">' + (r.icon || '') + '<div class="nbct"><b>' + esc(r.label) + '</b></div></div>').join('') + '</div></div>', (el, sh) => {
    el.addEventListener('click', (e) => {
      const f = e.target.closest('[data-fs]');
      if (f) { fs = +f.dataset.fs; keep('fs', fs); applyFs(); sh.update(); return; }
      const m = e.target.closest('[data-m]');
      if (!m) return;
      sh.close();
      const k = m.dataset.m;
      if (k === 'ai') openAi(p);
      else if (k === 'read') setRead(true);
      else if (k === 'find') openFind();
      else if (k === 'tpl') templateSheet('insert');
      else if (k === 'imp') importSheet();
      else if (k === 'md' || k === 'txt') shareAs(p, k);
      else if (k === 'copylist') copyList(p);
      else if (k === 'graph') openGraph(p.id);
      else if (k === 'keys') keysSheet();
      else rows.find((r) => r.id === k).run();
    });
  });
}
// Помощник: чат видит открытую страницу; правки — предложением, применяет человек (core/ai/noteops.js)
function openAi(p) {
  ed = null; flush(); renderPage();
  log('помощник открыт, блоков ' + p.blocks.length);
  Promise.resolve(ctx.ai.open({ note: p.id })).catch((e) => { log('помощник не открылся (' + (e && e.message || e) + ')', 'e'); ctx.ui.toast(T('ai.fail')); });
}
// Чат изменил страницы (или отменил): показать как есть; открытой страницы больше нет — к списку
function onAiChange() {
  if (!root) return;
  if (pid && !pageById(pid)) { hist = [null]; hi = 0; nav(null, false); } else { ed = null; render(); }
  side.innerHTML = sideHTML();
  log('страницы изменены из чата');
}
function setRead(on) {
  read = on; ed = null; find = null;
  renderPage();
  log(on ? 'режим чтения включён' : 'режим чтения выключен');
}

/* ---------- экспорт и импорт ---------- */

const fileName = (p, ext) => (label(p).replace(/[\\/:*?"<>|\n\r]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'notebook') + '.' + ext;
async function shareAs(p, kind) {
  try {
    const txt = kind === 'md' ? toMarkdown(p, { pages: pages(), untitled: T('untitled') }) : toText(p, { untitled: T('untitled') });
    flush();
    await ctx.sendFile(new TextEncoder().encode(txt), fileName(p, kind === 'md' ? 'md' : 'txt'), label(p), kind === 'md' ? 'text/markdown' : 'text/plain');
    log('страница отправлена (' + kind + ', ' + txt.length + ' знаков, блоков ' + p.blocks.length + ')');
  } catch (e) { log('отправка страницы не удалась (' + kind + '): ' + (e && (e.name || e.message) || e), 'e'); ctx.ui.toast(T('share.fail')); }
}
function importSheet() {
  ctx.ui.sheet(() => ctx.ui.snav(T('md.import')) + '<div class="nbpick"><textarea class="nbimp" data-imp rows="8" placeholder="' + esc(T('md.ph')) + '" aria-label="' + esc(T('md.import')) + '"></textarea><button type="button" class="nbbtn" data-save>' + esc(T('md.insert')) + '</button></div>', (el, sh) => {
    const ta = el.querySelector('[data-imp]');
    el.querySelector('[data-save]').addEventListener('click', () => { const v = ta.value; sh.close(); if (v.trim()) importMarkdown(v, 'шторка'); });
    setTimeout(() => ta.focus(), 80);
  });
}
function importMarkdown(text, via) {
  const p = cur();
  if (!p) return;
  try {
    const byTitle = new Map(pages().map((x) => [x.title.trim().toLowerCase(), x]));
    const r = fromMarkdown(text, { resolve: (name) => { const x = byTitle.get(name.toLowerCase()); return x ? encodeRef('p', x.id, x.title) : ''; } });
    if (!r.blocks.length) { ctx.ui.toast(T('md.empty')); return; }
    if (p.blocks.length + r.blocks.length > LIMITS.blocks) { ctx.ui.toast(T('limit.blocks')); log('вставка не поместилась: ' + r.blocks.length + ' блоков', 'w'); return; }
    const b = ed && blockOf(ed.id);
    let at = b ? subtreeEnd(p.blocks, p.blocks.indexOf(b)) : p.blocks.length;
    if (b && isText(b) && !b.text.trim() && b.t === 'p') { const i = p.blocks.indexOf(b); p.blocks.splice(i, 1); at = i; }
    p.blocks.splice(at, 0, ...r.blocks);
    if (!p.title.trim() && r.title) p.title = r.title.slice(0, LIMITS.title);
    fixDepth(p.blocks);
    ed = null; changed(); flush(); renderPage(); sideSoon();
    log('Markdown вставлен (' + via + '): блоков ' + r.blocks.length);
  } catch (e) { log('Markdown не разобран (' + (e && e.message || e) + ')', 'e'); ctx.ui.toast(T('md.fail')); }
}
// «Скопировать текстом» (слово автора 20.12.2026): песни по порядку «Название — тональность», заметки как есть — для мессенджера
const songName = (id) => { const s = songById(id); return s && s.title ? s.title : null; };
function copyList(p, blk = null) {
  flush();
  let txt = '';
  try { txt = blk ? setlistLines(blk.snap, songName).join('\n') : listText(p, { untitled: T('untitled'), nameOf: songName }); } catch (e) { log('список текстом не собран (' + (e && e.message || e) + ')', 'e'); ctx.ui.toast(T('copy.fail')); return; }
  if (!txt.trim()) { ctx.ui.toast(T('copy.empty')); log('список текстом: копировать нечего (' + (blk ? 'сет-лист' : 'страница') + ')', 'w'); return; }
  log('список текстом: ' + (blk ? 'живой сет-лист' : 'страница') + ', строк ' + txt.split('\n').length);
  copyText(txt);
}
async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); ctx.ui.toast(T('copied')); log('текст скопирован (' + txt.length + ' знаков)'); return; } catch (e) { log('буфер обмена недоступен, запасной путь (' + (e && e.name || e) + ')', 'w'); }
  try {
    const t = document.createElement('textarea'); t.value = txt; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select();
    const ok = document.execCommand('copy'); t.remove();
    ctx.ui.toast(T(ok ? 'copied' : 'copy.fail'));
  } catch (e2) { ctx.ui.toast(T('copy.fail')); log('копирование не удалось (' + (e2 && e2.message || e2) + ')', 'e'); }
}

/* ---------- касания ---------- */

function openSong(id) {
  if (!songById(id)) { ctx.ui.toast(T('song.gone')); return; }
  flush();
  try { ctx.playSong(id); log('песня открыта по ссылке'); } catch (e) { ctx.logErr(e); }
}
function openRec(id) {
  if (!recById(id)) { ctx.ui.toast(T('rec.gone')); return; }
  flush();
  const last = (ctx.peek('audio') || {}).last || {};
  ctx.openIn('audio', { last: { ...last, free: id } });
  log('запись открыта по ссылке');
}
function openSetlist(id) {
  if (!setById(id)) { ctx.ui.toast(T('set.gone')); return; }
  flush();
  try { ctx.openStage(id); log('сет-лист открыт по ссылке'); } catch (e) { ctx.logErr(e); }
}
function chordTip(c) {
  const r = chordRoles(c);
  ctx.ui.toast(r.length ? T('chord.roles', { c, roles: r.map((x) => T('chord.role', x)).join(' · ') }) : T('chord.none', { c }));
}
function typeSheet() {
  const b = ed && blockOf(ed.id);
  if (!b) { const p = cur(); if (!p) return; activate(p.blocks.at(-1).id); return typeSheet(); }
  const rows = TYPE_ITEMS.map(([t, lv]) => ({ id: t + (lv || ''), label: T(t === 'h' ? 'type.h' + lv : 'type.' + t), icon: '<span class="nbgl">' + (t === 'h' ? 'H' + lv : t === 'card' ? '⧉' : GLYPH[t]) + '</span>', on: t === b.t && (t !== 'h' || (b.lv || 1) === lv) }));
  listSheet(T('type.title'), rows, (id) => {
    if (id === 'card') { openPicker(['p', 's', 'l', 'r'], { replace: 0, at: null, card: true }); return; }
    const it = TYPE_ITEMS.find(([t, lv]) => t + (lv || '') === id);
    if (it) convert(b, it[0], it[1] || 1);
  });
}
function blockSheet() {
  const p = cur(), b = ed && blockOf(ed.id);
  if (!p || !b) return;
  const i = p.blocks.indexOf(b);
  const rows = [
    { id: 'type', label: T('type.title'), icon: '<span class="nbgl">' + (b.t === 'h' ? 'H' + (b.lv || 1) : GLYPH[b.t]) + '</span>' },
    { id: 'dup', label: T('duplicate'), icon: I.copy }, { id: 'up', label: T('block.up'), icon: I.up }, { id: 'down', label: T('block.down'), icon: I.down },
    ...(b.t === 'code' || b.t === 'chords' ? [{ id: 'copy', label: T('copy'), icon: I.copy }] : []),
    ...(b.t === 'setlist' ? [{ id: 'copylist', label: T('copy.list'), icon: I.copy }] : []),
    { id: 'del', label: T('del.block'), icon: I.trash, danger: true },
  ];
  listSheet(T('more.block'), rows, (k) => {
    if (k === 'type') typeSheet();
    else if (k === 'dup') { const e = subtreeEnd(p.blocks, i), cl = p.blocks.slice(i, e).map(cloneBlock); p.blocks.splice(e, 0, ...cl); changed(); ed = null; renderBlocks(); activate(cl[0].id); log('блок скопирован'); }
    else if (k === 'up' || k === 'down') { const j = moveBlock(p.blocks, i, k === 'up' ? -1 : 1); if (j >= 0) { changed(); renderBlocks(); activate(b.id); } }
    else if (k === 'copy') copyText(plain(b.text));
    else if (k === 'copylist') copyList(p, b);
    else if (k === 'del') delBlock(b);
  });
}
function delBlock(b) {
  if (b && b.t === 'media') { delMedia(b); return; }
  dropBlock(b);
}
function dropBlock(b) {
  const p = cur();
  if (!p) return;
  const i = p.blocks.indexOf(b);
  if (i < 0) return;
  if (p.blocks.length > 1) {
    const e = b.t === 'toggle' && !b.open ? subtreeEnd(p.blocks, i) : i + 1;
    p.blocks.splice(i, e - i); fixDepth(p.blocks);
    ed = null; changed(); renderBlocks(); const n = p.blocks[Math.min(i, p.blocks.length - 1)]; activate(n.id);
  } else { b.text = ''; setType(b, 'p'); delete b.d; ed = { id: b.id, map: {} }; changed(); renderBlocks(); activate(b.id); }
  log('блок удалён, в странице ' + p.blocks.length);
}

function onClick(e) {
  const g = (s) => e.target.closest(s);
  let el;
  if (g('a.nblk')) { log('внешняя ссылка открыта по касанию'); return; }
  if ((el = g('[data-x]'))) {
    const x = el.dataset.x;
    if (x === 'new') newPageFlow();
    else if (x === 'side') { sideOpen = !sideOpen; applySide(); }
    else if (x === 'back') histStep(-1);
    else if (x === 'fwd') histStep(1);
    else if (x === 'more') moreSheet();
    else if (x === 'switch') switchSheet();
    else if (x === 'read') setRead(false);
    else if (x === 'icon') { const p = cur(); if (p && !read) iconSheet(p); }
    else if (x === 'newsub') { const p = cur(); if (p) createPage('blank', 'блок «подстраницы»', p.id); }
    else if (x === 'order') setOrder(order === 'own' ? 'recent' : 'own');
    else if (x === 'fprev') stepFind(-1);
    else if (x === 'fnext') stepFind(1);
    else if (x === 'fclose') closeFind();
    else if (x === 'graph') openGraph(null);
    else if (x === 'gback') graphBack();
    else if (x === 'gfit') { if (gctl) gctl.fit(); }
    else if (x === 'gfolder') folderSheet();
    else if (x === 'gnear') { if (gv.focus) { gv.near = !gv.near; updGraph(); } }
    else if (x === 'gext') { gv.ext = !gv.ext; updGraph(); }
    return;
  }
  if (g('.nbscrim')) { sideOpen = false; applySide(); return; }
  if ((el = g('[data-nbgo]'))) { nav(el.dataset.nbgo || null); return; }
  if ((el = g('[data-ex]'))) { const id = el.dataset.ex; if (openSet.has(id)) openSet.delete(id); else openSet.add(id); keep('exp', [...openSet].slice(-300)); side.innerHTML = sideHTML(); return; }
  if ((el = g('[data-add]'))) { createPage('blank', 'боковая колонка', el.dataset.add); return; }
  if ((el = g('[data-open]'))) { nav(el.dataset.open); return; }
  if ((el = g('[data-gnode]'))) { const [k0, ...rest] = el.dataset.gnode.split(':'); graphTap({ kind: k0 === 'p' ? 'page' : k0 === 's' ? 'song' : 'set', id: rest.join(':') }); return; }
  if ((el = g('[data-tpl]'))) { if (el.dataset.tpl === 'setlist') setlistSheet('new', null); else createPage(el.dataset.tpl, 'пустой список'); return; }
  if ((el = g('[data-ck]'))) { const b = blockOf(el.dataset.ck); if (b) { b.done = !b.done; changed(); renderOne(b.id); refreshProg(); } return; }
  if ((el = g('[data-tg]'))) { const b = blockOf(el.dataset.tg); if (b) { b.open = !b.open; changed(); renderBlocks(); } return; }
  if ((el = g('[data-copy]'))) { const b = blockOf(el.dataset.copy); if (b) copyText(plain(b.text)); return; }
  if ((el = g('[data-sl]'))) { openSetlistBlock(el.dataset.sl); return; }
  if ((el = g('[data-mph]'))) { photoView(el.dataset.mph); return; }
  if ((el = g('[data-mrec]'))) { if (el.dataset.mk === 'photo') photoView(el.dataset.mrec); else openRec(el.dataset.mrec); return; }
  if ((el = g('[data-song]'))) { openSong(el.dataset.song); return; }
  if ((el = g('[data-rec]'))) { openRec(el.dataset.rec); return; }
  if ((el = g('[data-page]'))) { nav(el.dataset.page); return; }
  if ((el = g('[data-set]'))) { openSetlist(el.dataset.set); return; }
  if ((el = g('[data-wiki]'))) { if (!read || pageByTitle(el.dataset.wiki)) wikiCreate(el.dataset.wiki); return; }
  if ((el = g('[data-chord]'))) { chordTip(el.dataset.chord); return; }
  if ((el = g('[data-keys]'))) { ctx.ui.toast(T('key.hint', { keys: el.dataset.keys })); return; }
  if ((el = g('[data-date]'))) { const bb = g('[data-b]'); dateSheet(el.dataset.date, el.dataset.allday === '1', bb && bb.dataset.b); return; }
  if ((el = g('[data-cmd]'))) { runCmd(el.dataset.cmd); return; }
  if ((el = g('[data-tb]'))) { const bb = g('[data-b]'), b = bb && blockOf(bb.dataset.b); if (b && b.rows) tableOp(b, el.dataset.tb); return; }
  if ((el = g('[data-bar]'))) { barAct(el.dataset.bar); return; }
  if ((el = g('.nbm')) && !g('.nbck, .nbtgl')) { const bb = g('[data-b]'); if (bb && !read) { const b = blockOf(bb.dataset.b); if (b && !isText(b)) activate(bb.dataset.b); else if (b) activate(bb.dataset.b); } return; }
  if (g('.nbx') && !g('.nbt, [data-tc], .nbtctl')) { const bb = g('[data-b]'); if (bb && !read) activate(bb.dataset.b); return; }
  if (g('[data-sc]') && e.target.matches('[data-sc], .nbtail, [data-blocks]') && !read) { // пустое место под блоками — продолжить писать
    const p = cur();
    if (!p) return;
    const last = p.blocks.at(-1);
    if ((last.text.trim() || last.t === 'h' || !isText(last)) ) { const nb = newBlock('p'); p.blocks.push(nb); changed(); renderBlocks(); activate(nb.id); } else activate(last.id);
  }
}
function barAct(k) {
  const p = cur();
  if (!p) return;
  if (k === 'kb') { deactivate(); return; }
  if (!ed) activate(p.blocks.at(-1).id);
  const b = blockOf(ed.id);
  if (!b) return;
  if (['b', 'i', 'u', 's', 'hy', 'hg', 'hb', 'hr'].includes(k)) { applyMark(k); return; }
  if (k === 'a') { linkSheet(); return; }
  if (k === 'fx') { const ta = areaOf(b.id); if (ta) { try { ta.setSelectionRange(ta.selectionEnd, ta.selectionEnd); } catch { /* */ } onSel(); } return; }
  if (k === 'type') typeSheet();
  else if (k === 'in') indentBlock(b, 1);
  else if (k === 'out') indentBlock(b, -1);
  else if (k === 'ref') openPicker(['p', 's', 'l', 'r'], { replace: 0, at: null });
  else if (k === 'date') insertText(todayText() + ' ');
  else if (k === 'cmd') { const ta = areaOf(b.id); if (ta && !ta.value) { ta.value = '/'; syncText(ta); } showCmd(ta && commandQuery(ta.value) != null ? commandQuery(ta.value) : ''); }
  else if (k === 'more') blockSheet();
  else if (k === 'add') insertSheet();
}

// Панель действий не отнимает фокус у поля — клавиатура остаётся
function onPointerDown(e) { if (e.target.closest('.nbbar, [data-cmdbar], [data-ck], .nbtctl, .nbcp')) e.preventDefault(); }
function onFocusIn(e) {
  const c = e.target.dataset && e.target.dataset.tc;
  if (!c) return;
  const bb = e.target.closest('[data-b]');
  if (!bb) return;
  const [r, col] = c.split(':').map(Number), prev = ed && ed.id !== bb.dataset.b ? ed.id : null;
  tcell = { id: bb.dataset.b, r, c: col };
  if (!ed || ed.id !== bb.dataset.b) { ed = { id: bb.dataset.b, map: {} }; if (prev) renderOne(prev); syncTypeBtn(); showCmd(null); }
}
function onDocKey(e) {
  if (!root || !root.isConnected || !root.offsetParent) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); switchSheet(); }
}

function onResize() {
  const w = root.clientWidth >= 720;
  if (w !== wide) { wide = w; applySide(); }
}

function mount_(h, c, sz) {
  host = h; ctx = c; size = sz;
  try {
    const nb = normalizeNotebook(data());
    data().pages = nb.pages;
    if (Object.keys(nb.gone).length) data().gone = nb.gone;
  } catch (e) { log('данные не прочитаны, начат пустой блокнот (' + (e && e.message || e) + ')', 'e'); data().pages = []; }
  view = 'list'; pid = null; q = ''; ed = null; pend = null; tcell = null; dirty = false; find = null; read = false; sideOpen = false; hist = [null]; hi = 0;
  gv = { folder: null, near: false, ext: true, focus: null, back: null }; gctl = null; renamed = new Set();
  const arr = (k) => { const v = store(k, []); return Array.isArray(v) ? v : []; };
  openSet = new Set(arr('exp')); recent = arr('recent').filter((id) => typeof id === 'string' && pageById(id)); fs = Math.max(0, Math.min(2, +store('fs', 1) || 0));
  order = store('order', 'recent') === 'own' ? 'own' : 'recent'; urls = new Map(); voice = null; fileAt = null;
  host.innerHTML = '';
  root = document.createElement('div');
  root.className = 'nb';
  root.dataset.sz = size;
  root.innerHTML = '<aside class="nbside" data-side aria-label="' + esc(T('side.title')) + '"></aside><div class="nbscrim"></div><div class="nbmain" data-main></div>' +
    '<input type="file" data-nbfile hidden aria-hidden="true" tabindex="-1">'; // камера и галерея для заметки (cameraSheet)
  host.appendChild(root);
  side = root.querySelector('[data-side]'); main = root.querySelector('[data-main]');
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('keydown', onKey);
  root.addEventListener('paste', onPaste);
  root.addEventListener('pointerdown', onPointerDown);
  root.addEventListener('focusin', onFocusIn);
  root.querySelector('[data-nbfile]').addEventListener('change', onFile);
  document.addEventListener('selectionchange', onSel);
  document.addEventListener('keydown', onDocKey);
  // удержание страницы (в списке, дереве, подстраницах) — меню; удержание маркера блока и ведение — порядок
  onHold(root, '[data-open]', (el) => {
    const p = pageById(el.dataset.open);
    if (!p) return;
    const items = pageItems(p);
    items.splice(items.length - 1, 0, { label: T('graph.show'), icon: I.graph, run: () => openGraph(p.id) }); // «Показать на графе» — перед «Удалить»
    holdMenu(el, items, label(p));
  });
  // удержание карточки — править строку, место, убрать (касание карточки открывает песню, запись, страницу)
  onHold(root, '.nbx .nbcard', (el) => {
    const bb = el.closest('[data-b]'), b = bb && blockOf(bb.dataset.b), p = cur(); if (!b || !p || read) return;
    const mv = (d) => { const j = moveBlock(p.blocks, p.blocks.indexOf(b), d); if (j >= 0) { ed = null; changed(); renderBlocks(); log('карточка переставлена'); } };
    holdMenu(el, [...(isText(b) ? [{ label: T('card.edit'), icon: I.pen, run: () => activate(b.id) }] : []), { label: T('block.up'), icon: I.up, run: () => mv(-1) }, { label: T('block.down'), icon: I.down, run: () => mv(1) },
      { label: T('del.block'), icon: I.trash, danger: true, run: () => delBlock(b) }], el.querySelector('b').textContent);
  });
  // удержание живого сет-листа — «Скопировать текстом»
  onHold(root, '[data-sl]', (el) => {
    const p = cur(), b = p && p.blocks.find((x) => x.t === 'setlist' && x.sl === el.dataset.sl);
    if (!b) return;
    holdMenu(el, [{ label: T('copy.list'), icon: I.copy, run: () => copyList(p, b) }], (b.snap && b.snap.title) || T('tpl.setlist'));
  });
  const off = dragSort(root, '.nbb', 'data-b', {
    only: (e) => !!(e.target && e.target.closest && e.target.closest('.nbm')) && !read,
    onDrop: (ids) => {
      const p = cur();
      if (!p) return;
      const hid = hiddenIds(p.blocks), units = new Map();
      let lastVis = null;
      p.blocks.forEach((b) => { if (!hid.has(b.id)) { lastVis = b.id; units.set(b.id, [b]); } else if (lastVis) units.get(lastVis).push(b); });
      const out = [];
      ids.forEach((id) => { const u = units.get(id); if (u) { out.push(...u); units.delete(id); } });
      units.forEach((u) => out.push(...u));
      if (out.length === p.blocks.length) { p.blocks = fixDepth(out); changed(); log('порядок блоков изменён'); }
      renderBlocks();
    },
  });
  if (typeof off === 'function') offs.push(off);
  // История переходов: смахнуть по полосе крошек вправо — назад, влево — вперёд (docs/gestures.md)
  offs.push(swipe(root, { right: () => histStep(-1), left: () => histStep(1), min: 80, ok: (e) => !!(e.target.closest && e.target.closest('.nbcrumbs')) }));
  // Размер текста: щипок двумя пальцами по странице, на деле — ближайшая из трёх ступеней
  offs.push(pinch(root, {
    get: () => Math.round(16 * STEPS[fs]), min: 12, max: 32,
    ok: (e) => !!(e.target.closest && e.target.closest('[data-sc]')),
    set: (v, live) => {
      if (live) { root.style.setProperty('--nbfs', v / 16); return; }
      const cur0 = parseFloat(root.style.getPropertyValue('--nbfs')) || STEPS[fs];
      fs = STEPS.reduce((best, s, i) => (Math.abs(s - cur0) < Math.abs(STEPS[best] - cur0) ? i : best), 0);
      keep('fs', fs); applyFs();
    },
  }));
  if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(onResize); ro.observe(root); }
  wide = root.clientWidth >= 720;
  render();
  log('открыт, страниц ' + pages().length + ', размер ' + size + (wide ? ', колонка' : ''));
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', flush);
  if (ctx.ai && ctx.ai.notesHook) ctx.ai.notesHook(onAiChange);
}

export default {
  ...meta,
  status: (c) => c.tn('pages', (c.data().pages || []).length),
  mount: mount_,
  resize(sz) { size = sz; if (root) { root.dataset.sz = sz; onResize(); } },
  unmount() {
    tabsOff(false);
    if (ctx.ai && ctx.ai.notesHook) ctx.ai.notesHook(null);
    if (voice) finishVoice('блокнот закрыт'); // запись не теряется: сохраняется в медиатеку и встаёт в заметку
    flush();
    urls.forEach((u) => { try { URL.revokeObjectURL(u); } catch { /* */ } }); urls = new Map();
    document.removeEventListener('visibilitychange', onHide);
    document.removeEventListener('selectionchange', onSel);
    document.removeEventListener('keydown', onDocKey);
    window.removeEventListener('pagehide', flush);
    if (ro) { try { ro.disconnect(); } catch { /* */ } ro = null; }
    dropGraph();
    cancelAnimationFrame(sideRaf); sideRaf = 0;
    offs.forEach((f) => { try { f(); } catch { /* */ } }); offs = [];
    if (root) root.remove();
    root = null; main = null; side = null; host = null; ed = null; pend = null; find = null; tcell = null;
  },
};
