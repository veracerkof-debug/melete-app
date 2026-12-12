// Блокнот музыканта (версия 1, без нейросети): страницы-карточки, редактор блоков (абзац, заголовок, список, задача),
// ссылки на песни и записи, аккорды с подсказкой тональности, даты с кнопкой «В календарь», команды «/», шаблоны.
// Данные — ctx.data() (settings.notebook.pages, в резервной копии); логика без DOM — src/music/notebook.js.
// Надёжность: текст пишется в данные на каждое нажатие, на диск уходит через 350 мс, а при уходе со страницы,
// сворачивании и закрытии — сразу (flush); сбой записи — в журнал и сообщение, текст остаётся на экране.
import './notebook.css';
import meta from './meta.js';
import { onHold, holdMenu, dragSort } from '../../ui/hold.js';
import {
  normalizeNotebook, newBlock, newPage, sortPages, searchPages, preview, titleOf, doneCount, plain, encodeRef, refMap, toEdit, fromEdit,
  segments, keysFor, chordRoles, fromTemplate, templateBlocks, templateIds, commandQuery, matchCommands, openedRef, BLOCK_TYPES,
} from '../../music/notebook.js';

const SAVE_MS = 350;
const TYPE_GLYPH = { p: '¶', h: 'H', li: '•', todo: '☑' };
const I = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.4" style="fill:currentColor;stroke:none"/><circle cx="12" cy="12" r="1.4" style="fill:currentColor;stroke:none"/><circle cx="18.5" cy="12" r="1.4" style="fill:currentColor;stroke:none"/></svg>',
  check: '<svg viewBox="0 0 16 16"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>',
  song: '<svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
  rec: '<svg viewBox="0 0 24 24"><path d="M5 10v4M9 7v10M13 4v16M17 8v8M21 11v2"/></svg>',
  date: '<svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
  cmd: '<svg viewBox="0 0 24 24"><path d="M15.5 4L8.5 20"/></svg>',
  kb: '<svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7"/></svg>',
};

let host = null, root = null, ctx = null, size = 'full', offs = [], timer = 0, dirty = false;
let view = 'list', pid = null, q = '', ed = null, pend = null;

const esc = (s) => ctx.ui.esc(s);
const T = (k, v) => ctx.t(k, v);
const data = () => ctx.data();
const pages = () => data().pages;
const pageById = (id) => pages().find((p) => p.id === id) || null;
const cur = () => (pid ? pageById(pid) : null);
const blockOf = (id) => { const p = cur(); return p ? p.blocks.find((b) => b.id === id) || null : null; };

/* ---------- запись ---------- */

function flush() {
  clearTimeout(timer); timer = 0;
  if (!dirty) return;
  try { ctx.saveData(); dirty = false; }
  catch (e) { ctx.log('блокнот: запись не удалась (' + (e && (e.name || e.message) || e) + ')', 'e'); ctx.ui.toast(T('cal.fail')); }
}
function changed(p = cur()) {
  if (p) p.updatedAt = Date.now();
  dirty = true;
  clearTimeout(timer);
  timer = setTimeout(flush, SAVE_MS);
}
const onHide = () => { if (document.visibilityState !== 'visible') flush(); };

/* ---------- список ---------- */

function cardHTML(p) {
  const { done, total } = doneCount(p), pv = preview(p), title = titleOf(p) || T('untitled');
  const badge = total ? '<span class="nbcr' + (done === total ? '' : ' off') + '">' + esc(T('tasks', { done, total })) + '</span>' : '';
  return '<div class="nbc" role="button" tabindex="0" data-open="' + esc(p.id) + '"><div class="nbct"><b>' + esc(title) + '</b>' + (pv ? '<span>' + esc(pv) + '</span>' : '') + '</div>' + badge + '</div>';
}
function listBody() {
  const all = pages();
  if (!all.length) return templateIds(ctx.church).map((id) => '<div class="nbc" role="button" tabindex="0" data-tpl="' + id + '"><div class="nbct"><b>' + esc(tplName(id)) + '</b></div></div>').join('');
  const list = searchPages(sortPages(all), q);
  return list.length ? list.map(cardHTML).join('') : '<div class="nbnone">' + esc(T('noMatch')) + '</div>';
}
const tplName = (id) => (id === 'blank' ? T('tpl.blank') : T('tpl.' + id));

function renderList() {
  root.dataset.view = 'list';
  root.innerHTML = '<div class="nbhead"><label class="nbsearch"><input type="search" data-f="q" value="' + esc(q) + '" placeholder="' + esc(T('search')) + '" aria-label="' + esc(T('search')) + '" enterkeyhint="search" autocomplete="off"></label>' +
    ctx.ui.icb('data-x="new"', I.plus, T('new')) + '</div><div class="nbl" data-list>' + listBody() + '</div>';
}
function refreshList() { const l = root.querySelector('[data-list]'); if (l) l.innerHTML = listBody(); }

/* ---------- страница ---------- */

function markerHTML(b) {
  if (b.t === 'todo') return '<button type="button" class="nbck" data-ck="' + esc(b.id) + '" aria-pressed="' + !!b.done + '" aria-label="' + esc(T('todo.done')) + '">' + (b.done ? I.check : '') + '</button>';
  if (b.t === 'li') return '<span class="nbbul" aria-hidden="true">•</span>';
  return '';
}
const iconChip = (kind, id, title, gone) => '<button type="button" class="nbchip' + (gone ? ' gone' : '') + '" data-' + kind + '="' + esc(id) + '">' + (kind === 'song' ? I.song : I.rec) + '<span>' + esc(title) + '</span></button>';
const songById = (id) => ctx.songs().find((s) => s.id === id) || null;
const recById = (id) => { try { return ctx.files.get(id) || null; } catch { return null; } };

function viewHTML(b) {
  const segs = segments(b.text);
  let h = segs.map((s) => {
    if (s.k === 'song') { const so = songById(s.id); return iconChip('song', s.id, so ? so.title : s.v, !so); }
    if (s.k === 'rec') { const r = recById(s.id); return iconChip('rec', s.id, r && r.name ? r.name : s.v, !r); }
    if (s.k === 'chord') return '<span class="nbch" role="button" tabindex="0" data-chord="' + esc(s.v) + '">' + esc(s.v) + '</span>';
    if (s.k === 'date') return '<button type="button" class="nbdate" data-date="' + s.ts + '" data-allday="' + (s.allDay ? 1 : 0) + '">' + esc(s.v) + '</button>';
    return esc(s.v);
  }).join('');
  const ch = segs.filter((x) => x.k === 'chord').map((x) => x.v);
  if (ch.length >= 2) {
    const ks = keysFor(ch);
    if (ks.length) h += '<button type="button" class="nbkey" data-keys="' + esc(ks.map((k) => k.label).join(' · ')) + '">' + esc(ks[0].label) + '</button>';
  }
  return '<div class="nbv" data-v="' + esc(b.id) + '">' + h + '</div>';
}
const areaHTML = (b) => '<textarea class="nbt" rows="1" data-t="' + esc(b.id) + '" aria-label="' + esc(T('blockPh')) + '" enterkeyhint="enter" autocapitalize="sentences">' + esc(toEdit(b.text)) + '</textarea>';
const blockX = (b) => (ed && ed.id === b.id ? areaHTML(b) : viewHTML(b));
const blockHTML = (b) => '<div class="nbb ' + b.t + (b.done ? ' done' : '') + '" data-b="' + esc(b.id) + '"><div class="nbm">' + markerHTML(b) + '</div><div class="nbx">' + blockX(b) + '</div></div>';

function renderPage() {
  const p = cur();
  if (!p) { view = 'list'; renderList(); return; }
  root.dataset.view = 'page';
  root.innerHTML = '<div class="nbtop">' + ctx.ui.icb('data-x="back"', I.back, T('back')) +
    '<input class="nbtitle" data-f="title" value="' + esc(p.title) + '" placeholder="' + esc(T('titlePh')) + '" aria-label="' + esc(T('titlePh')) + '" maxlength="120" enterkeyhint="next" autocomplete="off">' +
    ctx.ui.icb('data-x="more"', I.more, T('more')) + '</div>' +
    '<div class="nbsc" data-sc>' + p.blocks.map(blockHTML).join('') + '</div>' +
    '<div class="nbcmd" data-cmdbar hidden></div>' +
    '<div class="nbbar" role="toolbar">' +
    '<button type="button" class="nbtype" data-bar="type" aria-label="' + esc(T('type.p')) + '"></button>' +
    ['song', 'rec', 'date', 'cmd'].map((k) => '<button type="button" data-bar="' + k + '" aria-label="' + esc(T('bar.' + k)) + '">' + I[k] + '</button>').join('') +
    '<button type="button" data-bar="del" aria-label="' + esc(T('del.block')) + '">' + I.trash + '</button>' +
    '<button type="button" data-bar="kb" aria-label="' + esc(T('bar.kb')) + '">' + I.kb + '</button></div>';
  syncTypeBtn();
  autosizeAll();
}
function syncTypeBtn() {
  const btn = root.querySelector('[data-bar="type"]');
  if (!btn) return;
  const b = ed && blockOf(ed.id), t = b ? b.t : 'p';
  btn.textContent = TYPE_GLYPH[t];
  btn.setAttribute('aria-label', T('type.' + t));
}

// Перерисовать список блоков, сохранив прокрутку; активный блок получает поле ввода
function renderBlocks() {
  const p = cur(), sc = root.querySelector('[data-sc]');
  if (!p || !sc) return;
  const y = sc.scrollTop;
  sc.innerHTML = p.blocks.map(blockHTML).join('');
  sc.scrollTop = y;
  autosizeAll(); syncTypeBtn();
}
function renderOne(id) {
  const b = blockOf(id), el = root.querySelector('[data-b="' + CSS.escape(id) + '"]');
  if (!b || !el) return;
  el.className = 'nbb ' + b.t + (b.done ? ' done' : '');
  el.querySelector('.nbm').innerHTML = markerHTML(b);
  el.querySelector('.nbx').innerHTML = blockX(b);
  autosizeAll();
}
function autosize(ta) { if (!ta) return; ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; }
const autosizeAll = () => root.querySelectorAll('.nbt').forEach(autosize);
const areaOf = (id) => root.querySelector('.nbt[data-t="' + CSS.escape(id) + '"]');

// Сделать блок рабочим: поле ввода, каретка (caret — позиция в тексте правки; null — в конец)
function activate(id, caret = null) {
  const prev = ed && ed.id !== id ? ed.id : null;
  const b = blockOf(id);
  if (!b) return;
  ed = { id, map: refMap(b.text) };
  if (prev) renderOne(prev);
  renderOne(id);
  const ta = areaOf(id);
  if (ta) {
    ta.focus({ preventScroll: true });
    const at = caret == null ? ta.value.length : Math.max(0, Math.min(ta.value.length, caret));
    try { ta.setSelectionRange(at, at); } catch { /* поле ещё не готово */ }
    try { ta.scrollIntoView({ block: 'nearest' }); } catch { /* */ }
  }
  syncTypeBtn(); showCmd(null);
}

/* ---------- ввод ---------- */

function syncText(ta) {
  const b = blockOf(ta.dataset.t);
  if (!b) return;
  b.text = fromEdit(ta.value, ed && ed.id === b.id ? ed.map : refMap(b.text));
  changed();
}
function showCmd(qv) {
  const bar = root.querySelector('[data-cmdbar]');
  if (!bar) return;
  const list = qv == null ? [] : matchCommands(qv, T).filter((c) => c !== 'tpl' || templateIds(ctx.church).length);
  bar.hidden = !list.length;
  bar.innerHTML = list.map((c) => '<button type="button" data-cmd="' + c + '">' + esc(T('cmd.' + c)) + '</button>').join('');
}
function onInput(e) {
  const f = e.target.dataset && e.target.dataset.f;
  if (f === 'q') { q = e.target.value; refreshList(); return; }
  if (f === 'title') { const p = cur(); if (p) { p.title = e.target.value.slice(0, 120); changed(p); } return; }
  const ta = e.target.closest && e.target.closest('.nbt');
  if (!ta) return;
  autosize(ta);
  syncText(ta);
  const caret = ta.selectionStart;
  if (e.inputType && e.inputType.startsWith('insert') && openedRef(ta.value, caret)) { openPicker('s', { replace: 2, at: caret }); return; }
  showCmd(commandQuery(ta.value));
}

function splitAt(ta) {
  const b = blockOf(ta.dataset.t), p = cur();
  if (!b || !p) return;
  const val = ta.value, s = ta.selectionStart, en = ta.selectionEnd, map = ed.map;
  if ((b.t === 'li' || b.t === 'todo') && !val.trim()) { b.t = 'p'; delete b.done; changed(); renderOne(b.id); activate(b.id); return; }
  const first = fromEdit(val.slice(0, s), map), rest = fromEdit(val.slice(en), map);
  b.text = first;
  const nb = newBlock(b.t === 'h' ? 'p' : b.t, rest);
  p.blocks.splice(p.blocks.indexOf(b) + 1, 0, nb);
  changed(); renderBlocks(); activate(nb.id, 0);
}
function backAtStart(ta) {
  const b = blockOf(ta.dataset.t), p = cur();
  if (!b || !p) return false;
  if (b.t !== 'p') { b.t = 'p'; delete b.done; changed(); renderOne(b.id); activate(b.id, 0); return true; }
  const i = p.blocks.indexOf(b);
  if (i <= 0) return false;
  const prev = p.blocks[i - 1], at = toEdit(prev.text).length;
  prev.text += fromEdit(ta.value, ed.map);
  p.blocks.splice(i, 1);
  ed = null; changed(); renderBlocks(); activate(prev.id, at);
  return true;
}
function onKey(e) {
  const ta = e.target.closest && e.target.closest('.nbt');
  if (!ta) return;
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    const first = root.querySelector('[data-cmdbar] [data-cmd]');
    if (first && !root.querySelector('[data-cmdbar]').hidden) { runCmd(first.dataset.cmd); return; }
    splitAt(ta);
  } else if (e.key === 'Backspace' && ta.selectionStart === 0 && ta.selectionEnd === 0) {
    if (backAtStart(ta)) e.preventDefault();
  }
}

/* ---------- команды «/» и вставки ---------- */

function setType(b, t) {
  if (!BLOCK_TYPES.includes(t)) return;
  b.t = t;
  if (t === 'todo') b.done = !!b.done; else delete b.done;
}
function runCmd(c) {
  const b = ed && blockOf(ed.id);
  if (!b) return;
  b.text = ''; ed.map = {};
  if (c === 'h' || c === 'li' || c === 'todo') { setType(b, c); changed(); renderOne(b.id); activate(b.id); return; }
  changed(); renderOne(b.id); activate(b.id);
  if (c === 'song') openPicker('s', { replace: 0, at: 0 });
  else if (c === 'rec') openPicker('r', { replace: 0, at: 0 });
  else if (c === 'date') insertText(todayText());
  else if (c === 'tpl') templateSheet('insert');
}
const todayText = () => { const d = new Date(); return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0'); };

// Вставить текст в позицию каретки активного блока (pend — где она была, когда открылась шторка)
function insertText(txt, at = null, replace = 0) {
  const b = ed && blockOf(ed.id), ta = b && areaOf(b.id);
  if (!b || !ta) return;
  const pos = at == null ? ta.selectionStart : at, val = ta.value, start = Math.max(0, pos - replace);
  ta.value = val.slice(0, start) + txt + val.slice(pos);
  syncText(ta); autosize(ta);
  ta.focus({ preventScroll: true });
  const c = start + txt.length;
  try { ta.setSelectionRange(c, c); } catch { /* */ }
}
function insertRef(kind, id, title) {
  const b = ed && blockOf(ed.id);
  if (!b) return;
  let label = String(title || '').replace(/[[\]|]/g, ' ').replace(/\s+/g, ' ').trim() || (kind === 'r' ? T('pick.rec') : T('pick.song')), n = 1;
  const tok = encodeRef(kind, id, label);
  while (ed.map[label] && ed.map[label] !== tok) label = String(title).trim() + ' ' + (++n); // два разных с одним названием
  ed.map[label] = encodeRef(kind, id, label);
  const p = pend || { at: null, replace: 0 };
  insertText('[[' + label + ']] ', p.at, p.replace);
  pend = null;
}

/* ---------- шторки ---------- */

function pickRows(items, qv) {
  const n = qv.trim().toLowerCase(), list = n ? items.filter((x) => (x.title + ' ' + (x.sub || '')).toLowerCase().includes(n)) : items;
  return list.slice(0, 200).map((x) => '<div class="nbc" role="button" tabindex="0" data-pick="' + esc(x.id) + '"><div class="nbct"><b>' + esc(x.title) + '</b>' + (x.sub ? '<span>' + esc(x.sub) + '</span>' : '') + '</div></div>').join('');
}
function pickSheet(title, items, empty, onPick) {
  if (!items.length) { ctx.ui.toast(empty); pend = null; return; }
  ctx.ui.sheet(() => ctx.ui.snav(title) + '<div class="nbpick"><input type="search" data-q placeholder="' + esc(T('pick.search')) + '" aria-label="' + esc(T('pick.search')) + '" autocomplete="off"><div class="nbl" data-pl>' + pickRows(items, '') + '</div></div>', (el, sh) => {
    const pl = el.querySelector('[data-pl]');
    el.querySelector('[data-q]').addEventListener('input', (e) => { pl.innerHTML = pickRows(items, e.target.value); });
    el.addEventListener('click', (e) => { const r = e.target.closest('[data-pick]'); if (!r) return; sh.close(); onPick(items.find((x) => x.id === r.dataset.pick)); });
  }, { onClose: () => { const ta = ed && areaOf(ed.id); if (ta) setTimeout(() => ta.focus({ preventScroll: true }), 30); } });
}
function openPicker(kind, p = { replace: 0, at: null }) {
  if (!ed) { const pg = cur(); if (!pg) return; activate(pg.blocks.at(-1).id); }
  const ta = areaOf(ed.id);
  pend = { replace: p.replace, at: p.at != null ? p.at : ta ? ta.selectionStart : null };
  if (kind === 's') {
    pickSheet(T('pick.song'), ctx.songs().map((s) => ({ id: s.id, title: s.title, sub: s.artist || '' })), T('pick.noSongs'), (x) => insertRef('s', x.id, x.title));
  } else {
    let recs = [];
    try { recs = ctx.files.list('audio').filter((r) => r && r.id && r.name); } catch (e) { ctx.log('блокнот: список записей не прочитан (' + (e && e.message || e) + ')', 'w'); }
    pickSheet(T('pick.rec'), recs.map((r) => ({ id: r.id, title: r.name, sub: '' })), T('pick.noRecs'), (x) => insertRef('r', x.id, x.title));
  }
}

function askName(initial, onSave) {
  ctx.ui.sheet(() => ctx.ui.snav(T('renameTitle')) + '<div class="nbpick"><input data-nm value="' + esc(initial) + '" maxlength="120" aria-label="' + esc(T('renameTitle')) + '" autocomplete="off"><button type="button" class="nbbtn" data-save>' + esc(T('save')) + '</button></div>', (el, sh) => {
    const inp = el.querySelector('[data-nm]');
    const go = () => { sh.close(); onSave(inp.value.trim()); };
    el.querySelector('[data-save]').addEventListener('click', go);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    setTimeout(() => { inp.focus(); inp.select(); }, 60);
  });
}

function templateSheet(mode) {
  const ids = templateIds(ctx.church);
  ctx.ui.sheet(() => ctx.ui.snav(T('tpl.title')) + '<div class="nbpick"><div class="nbl">' + ids.map((id) => '<div class="nbc" role="button" tabindex="0" data-pick="' + id + '"><div class="nbct"><b>' + esc(tplName(id)) + '</b></div></div>').join('') + '</div></div>', (el, sh) => {
    el.addEventListener('click', (e) => {
      const r = e.target.closest('[data-pick]');
      if (!r) return;
      sh.close();
      if (mode === 'new') createPage(r.dataset.pick, 'шторка'); else insertTemplate(r.dataset.pick);
    });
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
  ed = null; changed(); renderPage();
  ctx.log('блокнот: шаблон «' + id + '» вставлен в страницу, блоков ' + p.blocks.length);
}

function dateSheet(ts, allDay, blockId) {
  const b = blockOf(blockId), lang = ctx.lang(), d = new Date(+ts);
  const when = d.toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) + (allDay ? ' · ' + T('cal.allDay') : ' · ' + d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }));
  const base = b ? plain(b.text).trim() : '';
  const title = (base || titleOf(cur() || { title: '', blocks: [] }) || T('untitled')).slice(0, 80);
  ctx.ui.sheet(() => ctx.ui.snav(T('cal.add')) + '<div class="nbpick"><div class="nbwhen">' + esc(when) + '</div><input data-ev value="' + esc(title) + '" maxlength="120" aria-label="' + esc(T('cal.eventTitle')) + '" autocomplete="off"><button type="button" class="nbbtn" data-save>' + esc(T('cal.add')) + '</button></div>', (el, sh) => {
    el.querySelector('[data-save]').addEventListener('click', () => {
      const id = ctx.calendar ? ctx.calendar.add({ title: el.querySelector('[data-ev]').value.trim() || title, start: +ts, allDay: !!allDay, note: '' }) : null;
      sh.close();
      if (id) { ctx.ui.toast(T('cal.done')); ctx.log('блокнот: дата → календарь (' + (allDay ? 'весь день' : 'со временем') + ')'); }
      else { ctx.ui.toast(T('cal.fail')); ctx.log('блокнот: событие не добавлено (нет календаря или ошибка записи)', 'w'); }
    });
  });
}

/* ---------- страницы: создать, переименовать, удалить, открыть ---------- */

function createPage(tpl = 'blank', via = 'кнопка') {
  try {
    const p = tpl === 'blank' ? newPage('') : fromTemplate(tpl, T);
    pages().unshift(p);
    pid = p.id; view = 'page'; ed = null; dirty = true; flush();
    renderPage();
    ctx.log('блокнот: страница создана (способ: ' + via + ', шаблон: ' + tpl + '), всего ' + pages().length);
    if (tpl === 'blank') setTimeout(() => { const t = root && root.querySelector('[data-f="title"]'); if (t) t.focus(); }, 30);
  } catch (e) { ctx.logErr(e); ctx.ui.toast(T('cal.fail')); }
}
function removePage(p) {
  ctx.ui.confirm(T('del.title'), T('del.text', { name: titleOf(p) || T('untitled') }), T('delete')).then((yes) => {
    if (!yes) return;
    const i = pages().findIndex((x) => x.id === p.id);
    if (i < 0) return;
    pages().splice(i, 1);
    data().gone = { ...(data().gone || {}), [p.id]: Date.now() }; // метка удаления: до другого устройства дойдёт при обмене
    dirty = true; flush();
    if (pid === p.id) { pid = null; view = 'list'; ed = null; }
    if (view === 'list') renderList();
    ctx.log('блокнот: страница удалена, осталось ' + pages().length);
  });
}
function openPage(id) { pid = id; view = 'page'; ed = null; renderPage(); }
function toList() { flush(); view = 'list'; pid = null; ed = null; pend = null; renderList(); }

/* ---------- касания ---------- */

function openSong(id) {
  if (!songById(id)) { ctx.ui.toast(T('song.gone')); return; }
  flush();
  try { ctx.playSong(id); ctx.log('блокнот: песня открыта по ссылке'); } catch (e) { ctx.logErr(e); }
}
function openRec(id) {
  if (!recById(id)) { ctx.ui.toast(T('rec.gone')); return; }
  flush();
  const last = (ctx.peek('audio') || {}).last || {};
  ctx.openIn('audio', { last: { ...last, free: id } });
  ctx.log('блокнот: запись открыта по ссылке');
}
function chordTip(c) {
  const r = chordRoles(c);
  ctx.ui.toast(r.length ? T('chord.roles', { c, roles: r.map((x) => T('chord.role', x)).join(' · ') }) : T('chord.none', { c }));
}

function onClick(e) {
  const g = (s) => e.target.closest(s);
  let el;
  if ((el = g('[data-x]'))) {
    const x = el.dataset.x;
    if (x === 'new') { if (templateIds(ctx.church).length > 1) templateSheet('new'); else createPage('blank'); }
    else if (x === 'back') toList();
    else if (x === 'more') moreSheet();
    return;
  }
  if ((el = g('[data-open]'))) { openPage(el.dataset.open); return; }
  if ((el = g('[data-tpl]'))) { createPage(el.dataset.tpl, 'пустой список'); return; }
  if ((el = g('[data-ck]'))) { const b = blockOf(el.dataset.ck); if (b) { b.done = !b.done; changed(); renderOne(b.id); } return; }
  if ((el = g('[data-song]'))) { openSong(el.dataset.song); return; }
  if ((el = g('[data-rec]'))) { openRec(el.dataset.rec); return; }
  if ((el = g('[data-chord]'))) { chordTip(el.dataset.chord); return; }
  if ((el = g('[data-keys]'))) { ctx.ui.toast(T('key.hint', { keys: el.dataset.keys })); return; }
  if ((el = g('[data-date]'))) { const bb = g('[data-b]'); dateSheet(el.dataset.date, el.dataset.allday === '1', bb && bb.dataset.b); return; }
  if ((el = g('[data-cmd]'))) { runCmd(el.dataset.cmd); return; }
  if ((el = g('[data-bar]'))) { barAct(el.dataset.bar); return; }
  if ((el = g('.nbx')) && !g('.nbt')) { const bb = g('[data-b]'); if (bb) activate(bb.dataset.b); return; }
  if (g('[data-sc]') && e.target.matches('[data-sc]')) { // пустое место под блоками — продолжить писать
    const p = cur();
    if (!p) return;
    const last = p.blocks.at(-1);
    if (last.text.trim() || last.t === 'h') { const nb = newBlock('p'); p.blocks.push(nb); changed(); renderBlocks(); activate(nb.id); } else activate(last.id);
  }
}
function moreSheet() {
  const p = cur();
  if (!p) return;
  ctx.ui.sheet(() => ctx.ui.snav(titleOf(p) || T('untitled')) + '<div class="nbpick"><div class="nbl">' +
    '<div class="nbc" role="button" tabindex="0" data-m="tpl"><div class="nbct"><b>' + esc(T('tpl.title')) + '</b></div></div>' +
    '<div class="nbc" role="button" tabindex="0" data-m="del"><div class="nbct"><b>' + esc(T('delete')) + '</b></div></div></div></div>', (el, sh) => {
    el.addEventListener('click', (e) => {
      const m = e.target.closest('[data-m]');
      if (!m) return;
      sh.close();
      if (m.dataset.m === 'tpl') templateSheet('insert'); else removePage(p);
    });
  });
}
function barAct(k) {
  const p = cur();
  if (!p) return;
  if (k === 'kb') { const a = document.activeElement; if (a && a.blur) a.blur(); return; }
  if (!ed) activate(p.blocks.at(-1).id);
  const b = blockOf(ed.id);
  if (!b) return;
  if (k === 'type') {
    const next = BLOCK_TYPES[(BLOCK_TYPES.indexOf(b.t) + 1) % BLOCK_TYPES.length];
    setType(b, next); changed(); renderOne(b.id); activate(b.id, (areaOf(b.id) || {}).selectionStart);
  } else if (k === 'song') openPicker('s', { replace: 0, at: null });
  else if (k === 'rec') openPicker('r', { replace: 0, at: null });
  else if (k === 'date') insertText(todayText() + ' ');
  else if (k === 'cmd') { const ta = areaOf(b.id); if (ta && !ta.value) { ta.value = '/'; syncText(ta); } showCmd(ta && commandQuery(ta.value) != null ? commandQuery(ta.value) : ''); }
  else if (k === 'del') {
    const i = p.blocks.indexOf(b);
    if (p.blocks.length > 1) { p.blocks.splice(i, 1); ed = null; changed(); renderBlocks(); const n = p.blocks[Math.min(i, p.blocks.length - 1)]; activate(n.id); }
    else { b.text = ''; setType(b, 'p'); ed.map = {}; changed(); renderOne(b.id); activate(b.id); }
    ctx.log('блокнот: блок удалён, в странице ' + p.blocks.length);
  }
}

// Панель действий не отнимает фокус у поля — клавиатура остаётся
function onPointerDown(e) { if (e.target.closest('.nbbar, [data-cmdbar], [data-ck]')) e.preventDefault(); }

function mount_(h, c, sz) {
  host = h; ctx = c; size = sz;
  try { data().pages = normalizeNotebook(data()).pages; }
  catch (e) { ctx.log('блокнот: данные не прочитаны, начат пустой блокнот (' + (e && e.message || e) + ')', 'e'); data().pages = []; }
  view = 'list'; pid = null; q = ''; ed = null; pend = null; dirty = false;
  host.innerHTML = '';
  root = document.createElement('div');
  root.className = 'nb';
  root.dataset.sz = size;
  host.appendChild(root);
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('keydown', onKey);
  root.addEventListener('pointerdown', onPointerDown);
  onHold(root, '.nbc[data-open]', (el) => {
    const p = pageById(el.dataset.open);
    if (!p) return;
    holdMenu(el, [
      { label: T('rename'), run: () => askName(p.title, (name) => { p.title = name.slice(0, 120); changed(p); flush(); refreshList(); }) },
      { label: T('delete'), danger: true, run: () => removePage(p) },
    ], titleOf(p) || T('untitled'));
  });
  // порядок блоков: удержать маркер слева и вести (docs/gestures.md)
  const off = dragSort(root, '.nbb', 'data-b', {
    only: (e) => !!(e.target && e.target.closest && e.target.closest('.nbm')),
    onDrop: (ids) => {
      const p = cur();
      if (!p) return;
      const by = new Map(p.blocks.map((b) => [b.id, b])), ord = ids.map((i) => by.get(i)).filter(Boolean);
      if (ord.length === p.blocks.length) { p.blocks = ord; changed(); }
      renderBlocks();
    },
  });
  if (typeof off === 'function') offs.push(off);
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', flush);
  renderList();
  ctx.log('блокнот: открыт, страниц ' + pages().length + ', размер ' + size);
}

export default {
  ...meta,
  status: (c) => c.tn('pages', (c.data().pages || []).length),
  mount: mount_,
  resize(sz) { size = sz; if (root) root.dataset.sz = sz; },
  unmount() {
    flush();
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', flush);
    offs.forEach((f) => { try { f(); } catch { /* */ } }); offs = [];
    if (root) root.remove();
    root = null; host = null; ed = null; pend = null;
  },
};
