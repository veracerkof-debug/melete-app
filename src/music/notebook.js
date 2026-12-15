// «Блокнот» (src/modules/notebook): чистая логика без DOM — страницы и блоки, дерево страниц, ссылки на песни, записи и страницы,
// аккорды и даты в тексте, быстрый поиск, шаблоны страниц, команды «/». Оформление текста — notebookfmt.js, Markdown — notebookmd.js.
// Хранение — settings.notebook (ctx.data(), попадает в резервную копию и ходит между устройствами: mergeNotebooks).
import { rankKeys, keyLabel, CH } from './transpose.js';
import { dayStart, uid } from '../core/time.js';
import { stripMarks } from './notebookfmt.js';

// p — абзац, h — заголовок (lv 1–3), li/ol — списки, todo — задача, quote — цитата, callout — выноска, hr — разделитель, code — код,
// toggle — сворачиваемый блок (дети — следующие блоки глубже него), table — таблица, sub — подстраницы, chords — строки аккордов, link — карточка-ссылка,
// setlist — живой сет-лист (sl — id события, snap — последний увиденный состав), media — звук, видео или фото заметки (запись медиатеки: text — [[r:id|имя]], mk — вид)
export const BLOCK_TYPES = ['p', 'h', 'li', 'ol', 'todo', 'quote', 'callout', 'hr', 'code', 'toggle', 'table', 'sub', 'chords', 'link', 'setlist', 'media'];
export const MEDIA_KINDS = ['audio', 'video', 'photo'];
export const TEXT_TYPES = ['p', 'h', 'li', 'ol', 'todo', 'quote', 'callout', 'code', 'toggle', 'chords']; // блоки с текстовым полем
export const PLAIN_TYPES = ['code', 'chords']; // без оформления и ссылок внутри строки (моноширинный текст как есть)
export const LIMITS = { pages: 500, blocks: 2000, text: 8000, title: 120, depth: 4, rows: 40, cols: 12, cell: 400, icon: 8, setlist: 200 };

const str = (v, max) => String(v == null ? '' : v).slice(0, max);

/* ---------- страницы и блоки ---------- */

const REF_ONE = /^\[\[([sprl]):([^|\]\[]+)\|([^\]\[]*)\]\]$/;
function normRows(rows) {
  let r = Array.isArray(rows) ? rows.filter(Array.isArray).slice(0, LIMITS.rows) : [];
  if (!r.length) r = [['', ''], ['', ''], ['', '']];
  const w = Math.max(1, Math.min(LIMITS.cols, Math.max(...r.map((x) => x.length))));
  return r.map((x) => Array.from({ length: w }, (_, c) => str(x[c], LIMITS.cell)));
}
// Снимок сет-листа (на случай удаления и для прежних версий): название, дата, песни с тональностью
export function normSnap(s) {
  const o = s && typeof s === 'object' ? s : {};
  const songs = (Array.isArray(o.songs) ? o.songs : []).filter((x) => x && typeof x === 'object').slice(0, LIMITS.setlist)
    .map((x) => ({ id: str(x.id, 40), title: str(x.title, LIMITS.title), ...(x.key ? { key: str(x.key, 12) } : {}) }));
  return { title: str(o.title, LIMITS.title), start: Math.max(0, +o.start || 0), songs };
}
// Текст блока-сет-листа для поиска, предпросмотра и прежних версий приложения (они показывают его абзацем)
export const snapText = (snap) => [snap.title, snap.songs.map((x, i) => (i + 1) + '. ' + x.title + (x.key ? ' (' + x.key + ')' : '')).join(' · ')].filter(Boolean).join(': ').slice(0, LIMITS.text);
// Блок из сохранённых данных: неизвестный тип — абзац, текст — строка; «выполнено» только у задачи, строки — только у таблицы
export function normalizeBlock(b, i = 0) {
  if (!b || typeof b !== 'object') return null;
  let t = BLOCK_TYPES.includes(b.t) ? b.t : 'p';
  let text = t === 'table' || t === 'hr' || t === 'sub' ? '' : str(b.text, LIMITS.text);
  if (t === 'link' && !REF_ONE.test(text)) t = 'p';
  if (t === 'media' && !(REF_ONE.test(text) && text.startsWith('[[r:'))) t = 'p'; // без записи — обычный абзац с тем, что было
  if (t === 'setlist' && !str(b.sl, 40)) t = 'p';
  const out = { id: str(b.id, 40) || 'b' + i + uid(), t, text };
  if (t === 'media') out.mk = MEDIA_KINDS.includes(b.mk) ? b.mk : 'audio';
  if (t === 'setlist') { out.sl = str(b.sl, 40); out.snap = normSnap(b.snap); if (!text) out.text = snapText(out.snap); }
  if (t === 'h') { const lv = Math.max(1, Math.min(3, Math.floor(+b.lv) || 1)); if (lv > 1) out.lv = lv; }
  const d = Math.max(0, Math.min(LIMITS.depth, Math.floor(+b.d) || 0));
  if (d) out.d = d;
  if (t === 'todo') out.done = !!b.done;
  if (t === 'toggle' && b.open) out.open = true;
  if (t === 'table') out.rows = normRows(b.rows);
  return out;
}
export const newBlock = (t = 'p', text = '', extra = {}) => normalizeBlock({ id: 'b' + uid(), t, text, ...(t === 'toggle' ? { open: true } : {}), ...extra });
export const cloneBlock = (b) => ({ ...JSON.parse(JSON.stringify(b)), id: 'b' + uid() });

// Глубина блока не больше глубины предыдущего + 1 (первый — 0); меняет блоки на месте
export function fixDepth(blocks) {
  let prev = -1;
  blocks.forEach((b) => {
    const d = Math.max(0, Math.min(LIMITS.depth, prev + 1, b.d || 0));
    if (d) b.d = d; else delete b.d;
    prev = d;
  });
  return blocks;
}
// Конец поддерева блока i (не включая): следующие блоки глубже него — его дети
export function subtreeEnd(blocks, i) {
  const d = blocks[i].d || 0;
  let j = i + 1;
  while (j < blocks.length && (blocks[j].d || 0) > d) j++;
  return j;
}
// Скрытые свёрнутыми блоками-«toggle»: Set id
export function hiddenIds(blocks) {
  const out = new Set();
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.t === 'toggle' && !b.open) { const e = subtreeEnd(blocks, i); for (let j = i + 1; j < e; j++) out.add(blocks[j].id); i = e - 1; }
  }
  return out;
}
// Номера нумерованного списка: Map id → n (сбрасывается любым другим блоком на том же уровне и выходом на уровень выше)
export function olNumbers(blocks) {
  const c = [], out = new Map();
  blocks.forEach((b) => {
    const d = b.d || 0;
    c.length = d + 1;
    if (b.t === 'ol') { c[d] = (c[d] || 0) + 1; out.set(b.id, c[d]); } else c[d] = 0;
  });
  return out;
}
// Сдвинуть блок i (вместе с детьми) на соседнее место: dir -1 вверх, +1 вниз; → новый индекс или -1
export function moveBlock(blocks, i, dir) {
  const e = subtreeEnd(blocks, i), d = blocks[i].d || 0;
  if (dir < 0) {
    let j = i - 1;
    while (j > 0 && (blocks[j].d || 0) > d) j--;
    if (i === 0 || j < 0) return -1;
    blocks.splice(j, 0, ...blocks.splice(i, e - i));
    fixDepth(blocks);
    return j;
  }
  if (e >= blocks.length) return -1;
  const e2 = subtreeEnd(blocks, e), n = e2 - e;
  blocks.splice(i, 0, ...blocks.splice(e, n));
  fixDepth(blocks);
  return i + n;
}
// Текст блока без разметки ссылок и оформления; у таблицы — все ячейки
export function blockText(b) {
  if (b.t === 'table') return (b.rows || []).map((r) => r.join(' ')).join(' ');
  if (b.t === 'hr' || b.t === 'sub') return '';
  if (b.t === 'setlist') return snapText(b.snap || normSnap(null));
  return PLAIN_TYPES.includes(b.t) ? plain(b.text) : stripMarks(plain(b.text));
}

// ord — свой порядок среди соседей по дереву (по умолчанию — время создания: старые данные читаются без миграции)
const pageShape = (id, title, blocks, createdAt, updatedAt, parent, icon, pinned, ord) => ({ id, title, blocks, createdAt, updatedAt, ...(parent ? { parent } : {}), ...(icon ? { icon } : {}), ...(pinned ? { pinned: true } : {}), ...(Number.isFinite(ord) ? { ord } : {}) });
export function newPage(title = '', blocks = null, now = Date.now(), extra = {}) {
  const p = extra.parent ? str(extra.parent, 40) : '';
  return pageShape('n' + uid(), str(title, LIMITS.title), blocks && blocks.length ? blocks : [newBlock('p')], now, now, p, str(extra.icon, LIMITS.icon), !!extra.pinned);
}
export function normalizePage(p) {
  if (!p || typeof p !== 'object' || !p.id) return null;
  const seen = new Set(), blocks = [];
  (Array.isArray(p.blocks) ? p.blocks : []).slice(0, LIMITS.blocks).forEach((b, i) => {
    const x = normalizeBlock(b, i);
    if (!x) return;
    if (seen.has(x.id)) x.id += '_' + i;
    seen.add(x.id); blocks.push(x);
  });
  if (!blocks.length) blocks.push(newBlock('p'));
  fixDepth(blocks);
  const created = +p.createdAt || +p.updatedAt || 0, id = str(p.id, 40), parent = str(p.parent, 40);
  return pageShape(id, str(p.title, LIMITS.title), blocks, created, +p.updatedAt || created, parent && parent !== id ? parent : '', str(p.icon, LIMITS.icon), !!(p.pinned || p.fav), p.ord == null || p.ord === '' ? NaN : +p.ord);
}
// Разорвать циклы «родитель — потомок»: у страницы с наименьшим id в цикле родитель снимается (одинаково на любом устройстве)
function breakCycles(map) {
  for (let guard = 0; guard < map.size + 1; guard++) {
    let broke = false;
    for (const id of [...map.keys()].sort()) {
      const path = [];
      let cur = map.get(id);
      while (cur && cur.parent && map.has(cur.parent) && !path.includes(cur.id)) { path.push(cur.id); cur = map.get(cur.parent); }
      if (cur && path.includes(cur.id)) {
        const loop = path.slice(path.indexOf(cur.id)), low = loop.slice().sort()[0], p = map.get(low);
        delete p.parent; broke = true; break;
      }
    }
    if (!broke) return;
  }
}
// Данные блокнота целиком: { pages, gone } — повторы по id схлопываются (побеждает новее), лишнее обрезается.
// gone — метки удалённых страниц { id: время }: удаление доходит до другого устройства при обмене; страница, правленная позже метки, остаётся.
// Родитель, которого нет среди страниц, не стирается (страница показывается корневой): он может прийти с другого устройства позже.
export function normalizeNotebook(raw) {
  const m = new Map(), gone = {};
  if (raw && raw.gone && typeof raw.gone === 'object') for (const [id, ts] of Object.entries(raw.gone)) if (+ts > 0) gone[String(id).slice(0, 40)] = +ts;
  (raw && Array.isArray(raw.pages) ? raw.pages : []).forEach((p) => {
    const x = normalizePage(p);
    if (!x) return;
    const c = m.get(x.id);
    if (!c || x.updatedAt > c.updatedAt || (x.updatedAt === c.updatedAt && JSON.stringify(x) > JSON.stringify(c))) m.set(x.id, x); // при равном времени — одинаково на обеих сторонах
  });
  for (const [id, x] of [...m]) if (gone[id] >= x.updatedAt) m.delete(id);
  breakCycles(m);
  const keep = Object.entries(gone).sort((a, b) => b[1] - a[1]).slice(0, LIMITS.pages * 4);
  return { pages: [...m.values()].sort((a, b) => b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : 1)).slice(0, LIMITS.pages), gone: Object.fromEntries(keep) };
}
// Слияние двух устройств: страницы по id (новее побеждает целиком — с родителем, значком, закреплением), метки удаления объединяются (позднейшая)
export function mergeNotebooks(a, b) {
  const x = normalizeNotebook(a), y = normalizeNotebook(b), gone = { ...x.gone };
  for (const [id, ts] of Object.entries(y.gone)) gone[id] = Math.max(gone[id] || 0, ts);
  return normalizeNotebook({ pages: [...x.pages, ...y.pages], gone });
}
// Страницы: закреплённые первыми, затем по свежести правки; у равных — по названию
export const sortPages = (pages) => pages.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt - a.updatedAt || a.title.localeCompare(b.title));

/* ---------- дерево страниц ---------- */

// Место страницы среди соседей: свой порядок (ord), иначе время создания
export const ordOf = (p) => (Number.isFinite(p.ord) ? p.ord : +p.createdAt || 0);
const byOrd = (a, b) => ordOf(a) - ordOf(b) || a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1);
// Дети и корни: родитель, которого нет, считается отсутствующим; порядок — свой (ord) или по созданию (дерево не «прыгает» от правок)
export function treeIndex(pages) {
  const ids = new Set(pages.map((p) => p.id)), kids = new Map(), roots = [];
  pages.forEach((p) => {
    if (p.parent && p.parent !== p.id && ids.has(p.parent)) { if (!kids.has(p.parent)) kids.set(p.parent, []); kids.get(p.parent).push(p); } else roots.push(p);
  });
  kids.forEach((l) => l.sort(byOrd)); roots.sort(byOrd);
  return { kids, roots, kidsOf: (id) => kids.get(id) || [] };
}
export const childrenOf = (pages, id) => treeIndex(pages).kidsOf(id);
// Цепочка предков от корня до родителя (без самой страницы) — хлебные крошки
export function ancestors(pages, id) {
  const by = new Map(pages.map((p) => [p.id, p])), out = [], seen = new Set([id]);
  let p = by.get(id);
  while (p && p.parent && by.has(p.parent) && !seen.has(p.parent)) { p = by.get(p.parent); seen.add(p.id); out.unshift(p); }
  return out;
}
export function descendantIds(pages, id) {
  const idx = treeIndex(pages), out = [], st = [id];
  while (st.length) { const c = st.pop(); idx.kidsOf(c).forEach((k) => { out.push(k.id); st.push(k.id); }); }
  return out;
}
// Можно ли перенести страницу под parent (null — в корень): не в себя и не в своих потомков
export const canMove = (pages, id, parent) => !parent || (parent !== id && !descendantIds(pages, id).includes(parent) && pages.some((p) => p.id === parent));
export function movePage(nb, id, parent, now = Date.now()) {
  const p = nb.pages.find((x) => x.id === id);
  if (!p || !canMove(nb.pages, id, parent) || (p.parent || null) === (parent || null)) return false;
  if (parent) p.parent = parent; else delete p.parent;
  p.updatedAt = now;
  return true;
}
// Свой порядок (moveSibling, treeOrder), живой сет-лист и блок записи — в notebookmedia.js: этот файл грузится на старте (слияние устройств)
// Строки дерева для боковой колонки: [{ p, depth, kids, open }]; open — множество раскрытых id
export function treeRows(pages, open) {
  const idx = treeIndex(pages), out = [];
  const walk = (list, depth) => list.forEach((p) => {
    const k = idx.kidsOf(p.id), o = open.has(p.id) && k.length > 0;
    out.push({ p, depth, kids: k.length, open: o });
    if (o) walk(k, depth + 1);
  });
  walk(sortPinnedRoots(idx.roots), 0);
  return out;
}
export const sortPinnedRoots = (roots) => roots.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
// Удалить страницу вместе с подстраницами; метки gone у каждой (слияние устройств); → число удалённых
export function removeTree(nb, id, now = Date.now()) {
  const ids = new Set([id, ...descendantIds(nb.pages, id)]);
  const n = nb.pages.filter((p) => ids.has(p.id)).length;
  if (!n) return 0;
  nb.pages = nb.pages.filter((p) => !ids.has(p.id));
  const gone = { ...(nb.gone || {}) };
  ids.forEach((x) => { gone[x] = now; });
  nb.gone = gone;
  return n;
}
// Копия страницы вместе с подстраницами рядом с оригиналом; → новая корневая страница копии или null (лимит)
export function duplicateTree(nb, id, { suffix = '', now = Date.now() } = {}) {
  const ids = [id, ...descendantIds(nb.pages, id)], src = ids.map((i) => nb.pages.find((p) => p.id === i)).filter(Boolean);
  if (!src.length || nb.pages.length + src.length > LIMITS.pages) return null;
  const map = new Map(src.map((p) => [p.id, 'n' + uid()])), made = [];
  src.forEach((p, k) => {
    const copy = normalizePage({ ...JSON.parse(JSON.stringify(p)), id: map.get(p.id), parent: p.id === id ? p.parent : map.get(p.parent), createdAt: now + k, updatedAt: now, pinned: false,
      title: p.id === id && p.title.trim() ? p.title + ' ' + suffix : p.title, blocks: p.blocks.map((b) => ({ ...cloneBlock(b) })) });
    made.push(copy);
  });
  nb.pages.push(...made);
  return made[0];
}
// Страницы, ссылающиеся на страницу id: [{ page, block, n, snippet }] — первый блок со ссылкой, число ссылок, отрывок текста вокруг первой.
// Ссылка — по id ([[p:id|…]]); ещё не привязанная [[Название]] считается ссылкой, если название совпадает с названием страницы (без регистра).
export function backlinks(pages, id) {
  const target = pages.find((p) => p.id === id), name = target ? normTitle(target.title) : '', out = [];
  pages.forEach((p) => {
    if (p.id === id) return;
    let first = null, n = 0;
    p.blocks.forEach((b) => {
      if (!b.text || PLAIN_TYPES.includes(b.t)) return;
      const k = linksIn(b.text).filter((r) => (r.kind === 'p' && r.id === id) || (r.kind === 'w' && name && normTitle(r.title) === name)).length;
      if (k && !first) first = b;
      n += k;
    });
    if (first) out.push({ page: p, block: first, n, snippet: snippetOf(first.text) });
  });
  return out.sort((a, b) => b.page.updatedAt - a.page.updatedAt);
}
// Отрывок блока для «Упоминается в»: текст без разметки, не длиннее n знаков
export const snippetOf = (text, n = 90) => { const t = stripMarks(plain(text)).replace(WIKI, (m, x) => x.trim()).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
// Сравнение названий для [[Название]]: без регистра, ё = е, лишние пробелы схлопнуты
export const normTitle = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

/* ---------- ссылки в тексте ----------
   Ссылка хранится по id, название рядом — только подпись-кэш (живое название берётся при показе и правке, поэтому переименование ссылок не ломает):
   [[s:<id>|Название]] — песня, [[r:<id>|Название]] — запись медиатеки, [[p:<id>|Название]] — страница блокнота, [[l:<id>|Название]] — сет-лист (событие календаря с песнями).
   [[Название]] без вида и id — ещё не привязанная ссылка (набрана руками): при выходе из правки привязывается к странице/песне/сет-листу с таким названием,
   иначе остаётся текстом и показывается чипом «создать страницу». */

const REF = /\[\[([sprl]):([^|\]\[]+)\|([^\]\[]*)\]\]/g;
const WIKI = /\[\[([^[\]|\n]{1,120})\]\]/g; // [[Название]] — не привязанная ссылка
const ANY = /\[\[([sprl]):([^|\]\[]+)\|([^\]\[]*)\]\]|\[\[([^[\]|\n]{1,120})\]\]/g;
const cleanTitle = (s) => String(s || '').replace(/[[\]|]/g, ' ').replace(/\s+/g, ' ').trim();
export const REF_KINDS = ['s', 'r', 'p', 'l'];
export const encodeRef = (kind, id, title) => '[[' + (REF_KINDS.includes(kind) ? kind : 's') + ':' + String(id).replace(/[|[\]]/g, '') + '|' + cleanTitle(title) + ']]';
// Текст без разметки ссылок (поиск, заголовок): остаются названия
export const plain = (text) => String(text || '').replace(REF, (m, k, id, title) => title);

// Текст для правки: ссылки видны как [[Название]] (живое название — nameOf(вид, id) → строка или null, иначе подпись-кэш);
// map — название → ссылка на время правки блока; два разных объекта с одним названием различаются « 2», « 3».
export function editView(text, nameOf = null) {
  const map = {};
  const edit = String(text || '').replace(REF, (m, k, id, title) => {
    const live = nameOf ? nameOf(k, id) : null, base = cleanTitle(live != null && live !== '' ? live : title) || cleanTitle(title) || '?';
    let l = base, n = 1;
    while (map[l] && map[l] !== m) l = base + ' ' + (++n);
    map[l] = m;
    return '[[' + l + ']]';
  });
  return { edit, map };
}
export const refMap = (text, nameOf = null) => editView(text, nameOf).map;
export const toEdit = (text, nameOf = null) => editView(text, nameOf).edit;
// Правка → текст с ссылками: [[Название]] из map — прежняя ссылка; иначе resolve(название) → ссылка или '' (тогда остаётся текстом)
export function fromEdit(edit, map = {}, resolve = null) {
  return String(edit || '').replace(/\[\[([^[\]|\n]+)\]\]/g, (m, title) => map[title] || (resolve && resolve(title.trim())) || m);
}
// Ссылки блока: [{ kind: 's'|'r'|'p'|'l', id, title }]
export const refsOf = (text) => [...String(text || '').matchAll(REF)].map((m) => ({ kind: m[1], id: m[2], title: m[3] }));
// Ссылки блока вместе с не привязанными: [{ kind: 's'|'r'|'p'|'l'|'w', id?, title }] (w — [[Название]])
export const linksIn = (text) => [...String(text || '').matchAll(ANY)].map((m) => (m[1] ? { kind: m[1], id: m[2], title: m[3] } : { kind: 'w', title: m[4].trim() }));
// Привязка [[Название]] по названию: страницы (кроме self), потом песни, потом сет-листы — точное совпадение без регистра
export function titleResolver({ pages = [], songs = [], setlists = [], self = null } = {}) {
  const idx = new Map();
  const add = (kind, id, title) => { const k = normTitle(title); if (k && !idx.has(k)) idx.set(k, encodeRef(kind, id, title)); };
  pages.forEach((p) => { if (p.id !== self) add('p', p.id, p.title); });
  songs.forEach((s) => add('s', s.id, s.title));
  setlists.forEach((l) => add('l', l.id, l.title));
  return (title) => idx.get(normTitle(title)) || '';
}
// Переименование: подпись-кэш у ссылок на объект (kind, id) во всех страницах → число изменённых блоков.
// Время правки страниц не трогается: подпись не данные (показ берёт живое название), а метка времени при обмене устройств
// перебила бы настоящую правку той же страницы на другом устройстве.
export function renameRefs(pages, kind, id, title) {
  const tok = encodeRef(kind, id, title), head = '[[' + kind + ':' + id + '|';
  let n = 0;
  pages.forEach((p) => p.blocks.forEach((b) => {
    if (!b.text || !b.text.includes(head)) return;
    const next = b.text.replace(REF, (m, k, i) => (k === kind && i === id ? tok : m));
    if (next !== b.text) { b.text = next; n++; }
  }));
  return n;
}

/* ---------- даты ---------- */

const WORDS = { today: 0, сегодня: 0, bugun: 0, tomorrow: 1, завтра: 1, ertaga: 1, послезавтра: 2, indinga: 2 };
const NL = '(?<![\\p{L}\\d.])', NR = '(?![\\p{L}\\d])';
const TIME = '(?:\\s+(?:в|at|soat)\\s+|\\s+)(\\d{1,2}):(\\d{2})';
const DATE_RE = new RegExp(
  NL + '(?:(сегодня|завтра|послезавтра|today|tomorrow|bugun|ertaga|indinga)|(\\d{4})-(\\d{2})-(\\d{2})|(\\d{1,2})[./](\\d{1,2})(?:[./](\\d{4}|\\d{2}))?(?![\\d]|[./]\\d))' + '(?:' + TIME + ')?' + NR, 'giu');

const validDay = (y, m, d) => { const x = new Date(y, m - 1, d); return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d; };
// Даты в тексте: [{ index, length, text, ts (мс; день или день со временем), allDay }]. «15.12» без года — ближайшее будущее
export function parseDates(text, now = Date.now()) {
  const out = [], s = String(text || ''), today = dayStart(now);
  DATE_RE.lastIndex = 0;
  let m;
  while ((m = DATE_RE.exec(s))) {
    let base = null;
    if (m[1]) { const k = WORDS[m[1].toLowerCase()]; const d = new Date(today); d.setDate(d.getDate() + k); base = d.getTime(); }
    else if (m[2]) { if (validDay(+m[2], +m[3], +m[4])) base = new Date(+m[2], +m[3] - 1, +m[4]).getTime(); }
    else {
      const d = +m[5], mo = +m[6];
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
        if (m[7]) { const y = m[7].length === 2 ? 2000 + +m[7] : +m[7]; if (validDay(y, mo, d)) base = new Date(y, mo - 1, d).getTime(); }
        else {
          const y = new Date(now).getFullYear();
          if (validDay(y, mo, d)) { base = new Date(y, mo - 1, d).getTime(); if (base < today) base = validDay(y + 1, mo, d) ? new Date(y + 1, mo - 1, d).getTime() : null; }
        }
      }
    }
    if (base == null) continue;
    let ts = base, allDay = true;
    if (m[8] != null && +m[8] < 24 && +m[9] < 60) { ts = base + (+m[8] * 60 + +m[9]) * 60000; allDay = false; }
    out.push({ index: m.index, length: m[0].length, text: m[0], ts, allDay });
  }
  return out;
}

/* ---------- аккорды ---------- */

const ROOT = '[A-G](?:#|b|♯|♭)?';
const CHORD_RE = new RegExp('^' + ROOT + '(?:maj|min|dim|aug|m|M|sus|add|°|ø|\\+|-)?(?:(?:maj|add|sus|b|#|♯|♭|\\+|-)?\\d{1,2})*(?:sus)?(?:\\/' + ROOT + ')?$');
const SEP = /^(?:[|/\-–—]+|[x×]\d+|\d+[x×])$/i;
// Слово «Am» в английском тексте — местоимение с глаголом; «A», «C» — буквы: такие считаются аккордом только в строке аккордов
const bare = (tok) => tok.length === 1 || tok === 'Am';
export const isChord = (tok) => CHORD_RE.test(tok) && CH.test(tok);

// Слово с обрамлением: «(Am7),» → pre «(», core «Am7», post «),»
function wrap(tok) { const m = /^([([]*)(.*?)([)\],.;:!?]*)$/.exec(tok); return m ? [m[1], m[2], m[3]] : ['', tok, '']; }

// Строка из аккордов («Am F C G», «| Am7 | D/F# |», «Куплет: Am F C G»)
export function isChordLine(text) {
  const toks = String(text || '').split(/\s+/).filter(Boolean).map((x) => wrap(x)[1]).filter((x) => x);
  if (!toks.length) return false;
  const ch = toks.filter((x) => isChord(x)).length, seps = toks.filter((x) => SEP.test(x)).length;
  if (!ch) return false;
  return ch + seps === toks.length || (ch >= 2 && ch / toks.length >= 0.5);
}
// Аккорды в тексте: [{ index, length, text }]; одиночные буквы и «Am» — только в строке аккордов
export function findChords(text, isLine = null) {
  const s = String(text || ''), line = isLine == null ? isChordLine(s) : isLine, out = [], re = /\S+/g;
  let m;
  while ((m = re.exec(s))) {
    const [pre, core] = wrap(m[0]);
    if (!core || !isChord(core) || (bare(core) && !line)) continue;
    out.push({ index: m.index + pre.length, length: core.length, text: core });
  }
  return out;
}

// Тональности, в которых аккорды укладываются: первая — вероятнейшая; [{ pc, minor, label, fit }]
export function keysFor(chords, n = 3) {
  const list = (chords || []).filter((c) => isChord(c));
  if (!list.length) return [];
  return rankKeys(list).slice(0, n).map((r) => ({ pc: r.pc, minor: r.minor, fit: r.fit, label: keyLabel({ pc: r.pc, minor: r.minor, sharp: r.sharp }) }));
}

// Роль одного аккорда в популярных тональностях: «Am — vi в C, ii в G, iii в F»; [{ key, roman }]
const KEYS_POP = [[0, 'C'], [7, 'G'], [5, 'F'], [2, 'D'], [10, 'B♭'], [9, 'A'], [3, 'E♭'], [4, 'E']];
const DEG = [['I', 'maj'], null, ['ii', 'min'], null, ['iii', 'min'], ['IV', 'maj'], null, ['V', 'maj'], null, ['vi', 'min'], null, ['vii°', 'dim']];
export function chordRoles(chord, n = 4) {
  const m = CH.exec(String(chord || '')), root = m && /^[A-G]/.test(m[2]) ? m[2] : null;
  if (!root) return [];
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[root[0]], acc = [...root.slice(1)].reduce((a, c) => a + (c === '#' || c === '♯' ? 1 : c === 'b' || c === '♭' ? -1 : 0), 0);
  const pc = (base + acc + 12) % 12, q = m[3] || '';
  const kind = /^(dim|°|ø)/.test(q) ? 'dim' : /^(m(?!aj)|min|-)/.test(q) ? 'min' : 'maj';
  const out = [];
  KEYS_POP.forEach(([tonic, name]) => {
    const d = DEG[(pc - tonic + 12) % 12];
    if (d && d[1] === kind) out.push({ key: name, roman: d[0] });
  });
  return out.slice(0, n);
}

/* ---------- разбор текста блока на части для показа ---------- */

const KIND = { s: 'song', r: 'rec', p: 'page', l: 'set' };
// Строка аккордов решается по всей строке без ссылок, дат и оформления («Am F C G завтра в 18:30» — аккорды)
export function lineOf(text, now = Date.now()) {
  let flat = stripMarks(plain(text));
  parseDates(flat, now).reverse().forEach((d) => { flat = flat.slice(0, d.index) + flat.slice(d.index + d.length); });
  return isChordLine(flat);
}
// → [{ k: 'text'|'song'|'rec'|'page'|'set'|'wiki'|'chord'|'date', v, id?, ts?, allDay? }] (wiki — не привязанная [[Название]]); line — готовый ответ lineOf (когда текст разобран на куски оформления)
export function segments(text, now = Date.now(), line = null) {
  const s = String(text || ''), out = [];
  const isLine = line == null ? lineOf(s, now) : line;
  const flush = (piece) => {
    if (!piece) return;
    const found = [...parseDates(piece, now).map((d) => ({ ...d, k: 'date' })), ...findChords(piece, isLine).map((c) => ({ ...c, k: 'chord' }))].sort((a, b) => a.index - b.index);
    let pos = 0;
    found.forEach((f) => {
      if (f.index < pos) return;
      if (f.index > pos) out.push({ k: 'text', v: piece.slice(pos, f.index) });
      out.push(f.k === 'date' ? { k: 'date', v: f.text, ts: f.ts, allDay: f.allDay } : { k: 'chord', v: f.text });
      pos = f.index + f.length;
    });
    if (pos < piece.length) out.push({ k: 'text', v: piece.slice(pos) });
  };
  let pos = 0, m;
  ANY.lastIndex = 0;
  while ((m = ANY.exec(s))) {
    flush(s.slice(pos, m.index));
    out.push(m[1] ? { k: KIND[m[1]], id: m[2], v: m[3] } : { k: 'wiki', v: m[4].trim() });
    pos = m.index + m[0].length;
  }
  flush(s.slice(pos));
  return out;
}

// Аккорды блока целиком (для подсказки тональности строки)
export const chordsOf = (text, now = Date.now()) => segments(text, now).filter((x) => x.k === 'chord').map((x) => x.v);

/* ---------- поиск ---------- */

// Нечёткое совпадение: подстрока лучше разрозненных букв по порядку → { score, idx } (idx — позиции совпавших букв) или null
export function fuzzy(q, s) {
  const n = String(q || '').toLowerCase().trim(), h = String(s || '').toLowerCase();
  if (!n || !h) return null;
  const at = h.indexOf(n);
  if (at >= 0) {
    const start = at === 0 || /[\s\-_.,:;/([]/.test(h[at - 1]);
    return { score: 100 + (start ? 30 : 0) - Math.min(40, at) + (n.length === h.length ? 40 : 0), idx: Array.from({ length: n.length }, (_, i) => at + i) };
  }
  if (n.length > 12 || n.length < 2) return null;
  const idx = [];
  let pos = 0, run = 0, score = 40;
  for (const ch of n) {
    if (ch === ' ') continue;
    const f = h.indexOf(ch, pos);
    if (f < 0) return null;
    run = f === pos && idx.length ? run + 1 : 0;
    score += 3 + run * 4 + (f === 0 || /[\s\-_.,:;/([]/.test(h[f - 1]) ? 6 : 0);
    idx.push(f); pos = f + 1;
  }
  if (idx.at(-1) - idx[0] + 1 > n.length * 2 + 3) return null;
  return { score: score - Math.min(30, idx[0]), idx };
}
// Быстрый переключатель: по названию (нечётко) и по тексту страниц → [{ page, score, hits (позиции в названии), snippet, sHit: [от, до] }]
export function quickSearch(pages, q, limit = 40) {
  const n = String(q || '').trim().toLowerCase();
  if (!n) return [];
  const out = [];
  pages.forEach((p) => {
    const title = titleOf(p), tf = fuzzy(n, title);
    let snippet = '', sHit = null, score = tf ? tf.score + 60 : 0;
    if (!tf || (p.title.trim() && tf.score < 100)) {
      for (const b of p.blocks) {
        const t = blockText(b), i = t.toLowerCase().indexOf(n);
        if (i < 0) continue;
        const from = Math.max(0, i - 24), cut = (from > 0 ? '…' : '') + t.slice(from, i + n.length + 70).replace(/\s+/g, ' ') + (i + n.length + 70 < t.length ? '…' : '');
        snippet = cut; sHit = [i - from + (from > 0 ? 1 : 0), i - from + (from > 0 ? 1 : 0) + n.length];
        if (!score) score = 20;
        break;
      }
    }
    if (score) out.push({ page: p, score: score + (p.pinned ? 3 : 0), hits: tf ? tf.idx : [], snippet, sHit });
  });
  return out.sort((a, b) => b.score - a.score || b.page.updatedAt - a.page.updatedAt).slice(0, limit);
}
export function searchPages(pages, q) {
  const n = String(q || '').trim().toLowerCase();
  if (!n) return pages;
  return pages.filter((p) => p.title.toLowerCase().includes(n) || p.blocks.some((b) => blockText(b).toLowerCase().includes(n)));
}
// Блоки страницы, содержащие запрос (поиск внутри страницы): индексы
export function findInPage(page, q) {
  const n = String(q || '').trim().toLowerCase();
  return n ? page.blocks.map((b, i) => (blockText(b).toLowerCase().includes(n) ? i : -1)).filter((i) => i >= 0) : [];
}
// Строка-подпись страницы в списке: первые слова текста
export function preview(page, n = 90) {
  const t = page.blocks.map((b) => blockText(b).trim()).filter(Boolean).join(' · ');
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}
// Заголовок страницы для показа: название, иначе первая строка, иначе пусто (подпись подставит экран)
export const titleOf = (page) => page.title.trim() || (page.blocks.map((b) => blockText(b).trim()).find(Boolean) || '').slice(0, 60);
export const doneCount = (page) => { const t = page.blocks.filter((b) => b.t === 'todo'); return { done: t.filter((b) => b.done).length, total: t.length }; };

/* ---------- шаблоны ---------- */

// Блоки шаблона описаны ключами строк модуля: [тип, ключ] — tr(ключ) даёт подпись; без ключа — пустой блок
export const TEMPLATES = {
  blank: { title: null, blocks: [['p']] },
  rehearsal: { title: 'tpl.rehearsal', blocks: [['h', 'sec.warm'], ['p'], ['h', 'sec.songs'], ['li'], ['h', 'sec.review'], ['p'], ['h', 'sec.result'], ['todo']] },
  practice: { title: 'tpl.practice', blocks: [['h', 'sec.goal'], ['p'], ['h', 'sec.warm'], ['p'], ['h', 'sec.material'], ['li'], ['h', 'sec.result'], ['todo']] },
  lesson: { title: 'tpl.lesson', blocks: [['h', 'sec.goal'], ['p'], ['h', 'sec.plan'], ['ol'], ['h', 'sec.material'], ['li'], ['h', 'sec.homework'], ['todo'], ['h', 'sec.notes'], ['p']] },
  songnote: { title: 'tpl.songnote', blocks: [['h', 'sec.about'], ['p'], ['h', 'sec.keytempo'], ['p'], ['h', 'sec.chords'], ['chords'], ['h', 'sec.hard'], ['li'], ['h', 'sec.notes'], ['p']] },
  service: { title: 'tpl.service', church: true, blocks: [['h', 'sec.greet'], ['p'], ['h', 'sec.praise'], ['li'], ['h', 'sec.word'], ['p'], ['h', 'sec.prayer'], ['p'], ['h', 'sec.songs'], ['li']] },
  setlist: { title: 'tpl.setlist', event: true, blocks: [] }, // собирается из песен события календаря: setlistPage
};
// Какие шаблоны доступны: «Служение» — только в церковном режиме, «Сет-лист» — когда в календаре есть событие с песнями
export const templateIds = (church, hasEvents = false) => Object.keys(TEMPLATES).filter((id) => (!TEMPLATES[id].church || church) && (!TEMPLATES[id].event || hasEvents));
export function fromTemplate(id, tr, now = Date.now(), extra = {}) {
  const tpl = TEMPLATES[id] || TEMPLATES.blank;
  return newPage(tpl.title ? tr(tpl.title) : '', tpl.blocks.map(([t, k]) => newBlock(t, k ? tr(k) : '')), now, extra);
}
// Блоки шаблона для вставки в текущую страницу
export const templateBlocks = (id, tr) => (TEMPLATES[id] || TEMPLATES.blank).blocks.map(([t, k]) => newBlock(t, k ? tr(k) : ''));
// Сет-лист из события календаря: ev { title, start }, songs [{ id, title, key?, bpm? }] в порядке события; when — подпись даты
export function setlistPage(ev, songs, tr, when = '', now = Date.now(), extra = {}) {
  const row = (s) => newBlock('ol', encodeRef('s', s.id, s.title) + [s.key ? ' · ' + s.key : '', s.bpm ? ' · ' + s.bpm : ''].join(''));
  const blocks = [newBlock('h', tr('sec.setlist')), ...songs.map(row), newBlock('h', tr('sec.notes')), newBlock('p')];
  if (when) blocks.splice(1, 0, newBlock('p', when));
  return newPage(String(ev.title || '').trim() || tr('tpl.setlist'), blocks, now, extra);
}

/* ---------- команды «/» и быстрый набор ---------- */

// «сет-лист» — одна команда (15.12.2026): шторка «Живой / Копия / Ссылка»; прежняя команда 'set' (только ссылка) убрана
export const COMMANDS = ['h', 'h2', 'h3', 'li', 'ol', 'todo', 'quote', 'callout', 'hr', 'code', 'toggle', 'table', 'sub', 'chords', 'page', 'card', 'song', 'rec', 'setlist', 'voice', 'camera', 'date', 'tpl'];
// Строка вида «/зап» целиком в блоке → запрос команды (без «/»), иначе null
export const commandQuery = (text) => { const m = /^\/(\S*)$/.exec(String(text || '')); return m ? m[1].toLowerCase() : null; };
// Команды, подходящие запросу: tr(ключ) — слово команды; совпадение по началу слова или по латинскому коду
export const matchCommands = (q, tr) => COMMANDS.filter((c) => !q || c.startsWith(q) || tr('cmd.' + c).toLowerCase().startsWith(q) || tr('cmd.' + c + '.alias').toLowerCase().split(/[\s,]+/).some((a) => a && a.startsWith(q)));
// Набранное в начале пустого блока превращает его в другой («# » — заголовок, «- » — список, «1. » — нумерованный, «[] » — задача, «> » — цитата, «```» — код)
export function mdShortcut(text) {
  const s = String(text || '');
  const h = /^(#{1,3}) $/.exec(s);
  if (h) return { t: 'h', lv: h[1].length };
  if (/^[-*•] $/.test(s)) return { t: 'li' };
  if (/^\d{1,2}[.)] $/.test(s)) return { t: 'ol' };
  if (/^\[ ?\] $/.test(s)) return { t: 'todo' };
  if (s === '> ') return { t: 'quote' };
  if (s === '```') return { t: 'code' };
  return null;
}

// Открыл ли набор «[[» выбор ссылки: каретка стоит сразу после «[[»
export const openedRef = (text, caret) => String(text || '').slice(Math.max(0, caret - 2), caret) === '[[';
