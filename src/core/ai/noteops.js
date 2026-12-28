// Блокнот для нейросети (одобрено 16.12.2026, «Блокнот: ИИ»; сделано 28.12.2026). Чтение: список страниц и текст открытой страницы по блокам.
// Правка — предложением (блок ```melete-note), применяет человек; «Отменить» возвращает страницу, если её после этого не правили руками.
// Удалять страницы нейросеть не может; блоки со своими данными (сет-лист, запись, карточка-ссылка, подстраницы) не заменяются. Без DOM и сети.
import { newPage, fixDepth, removeTree, titleOf, titleResolver, toEdit, blockText, TEXT_TYPES, LIMITS } from '../../music/notebook.js';
import { fromMarkdown } from '../../music/notebookmd.js';

export const NOTE_MAX = { ops: 20, md: 20000, pages: 150, chars: 12000 };
const EDITABLE = [...TEXT_TYPES, 'table', 'hr'];
const id = (v) => (typeof v === 'string' ? v.trim().slice(0, 40) : '');
const line = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
const md = (v) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').slice(0, NOTE_MAX.md) : '');
const one = (v) => String(v == null ? '' : v).replace(/[\r\n|]+/g, ' ').trim();
const copy = (x) => JSON.parse(JSON.stringify(x));
const nbOf = (st) => { const nb = st && st.notebook; return nb && Array.isArray(nb.pages) ? nb : null; };

// Правка от модели → очищенная или null
export function cleanNoteOp(o) {
  if (!o || typeof o !== 'object') return null;
  if (o.op === 'page') { const f = { op: 'page', title: line(o.title, LIMITS.title), md: md(o.md) }; if (id(o.parent)) f.parent = id(o.parent); return f.title || f.md.trim() ? f : null; }
  const ref = id(o.ref); if (!ref) return null;
  if (o.op === 'add') { const f = { op: 'add', ref, md: md(o.md) }; if (id(o.after)) f.after = id(o.after); return f.md.trim() ? f : null; }
  if (o.op === 'set') { const b = id(o.block); return b && typeof o.md === 'string' ? { op: 'set', ref, block: b, md: md(o.md) } : null; }
  if (o.op === 'title') { const v = line(o.title, LIMITS.title); return v ? { op: 'title', ref, title: v } : null; }
  return null;
}

const cut = (s, n = 70) => { const x = one(String(s == null ? '' : s).replace(/^\s*```\w*\s*$/gm, '').replace(/^\s*(#{1,6}\s+|[-*+]\s+\[( |x)\]\s+|[-*+]\s+|>\s?)/gim, '· ').replace(/\*\*/g, '')).replace(/^· /, ''); return x.length > n ? x.slice(0, n - 1) + '…' : x; };
export function describeNotes(ops, st) {
  const nb = nbOf(st) || { pages: [] }, page = (r) => nb.pages.find((p) => p.id === r), nm = (r) => { const p = page(r); return p ? '«' + (titleOf(p) || 'без названия') + '»' : '? ' + r; };
  return (ops || []).map((o) => {
    if (o.op === 'page') return '+ страница «' + (o.title || cut(o.md, 40)) + '»' + (o.parent ? ' в ' + nm(o.parent) : '') + (o.md.trim() ? ': ' + cut(o.md) : '');
    if (o.op === 'add') return nm(o.ref) + ' + ' + cut(o.md);
    if (o.op === 'title') return nm(o.ref) + ' → «' + o.title + '»';
    const p = page(o.ref), b = p && p.blocks.find((x) => x.id === o.block), was = b ? cut(rawText(b), 40) : '? ' + o.block;
    return nm(o.ref) + ': «' + was + '»' + (o.md.trim() ? ' → «' + cut(o.md) + '»' : ' — убрать');
  });
}

// → { n, prev: { made: [{ id, at }], pages: [{ at, page }] } }; at — метка правки: по ней видно, трогал ли страницу человек после
export function applyNoteOps(st, ops, songs = [], now = Date.now()) {
  const nb = nbOf(st) || (st.notebook = { pages: [], gone: {} }), before = new Map(), made = new Set(); let n = 0;
  // title — название страницы, если оно задано отдельно: «# Заголовок» в начале куска иначе считался бы названием и терялся
  const parse = (text, self, title = '') => {
    const o = { resolve: titleResolver({ pages: nb.pages, songs: songs.filter((s) => !s.deleted && !s.archived), self }) }, r = fromMarkdown(text, o);
    return r.title && title !== null && r.title !== title ? { title: r.title, blocks: fromMarkdown('#' + text.trimStart(), o).blocks } : r;
  };
  for (const o of ops || []) {
    if (o.op === 'page') {
      if (nb.pages.length >= LIMITS.pages) continue;
      const r = parse(o.md, null, o.title || null), p = newPage(o.title || r.title, r.blocks, now, o.parent && nb.pages.some((x) => x.id === o.parent) ? { parent: o.parent } : {});
      fixDepth(p.blocks); nb.pages.push(p); made.add(p.id); n++; continue;
    }
    const p = nb.pages.find((x) => x.id === o.ref); if (!p) continue;
    const snap = copy(p); let ok = false;
    if (o.op === 'title') { ok = p.title !== o.title; p.title = o.title; }
    else {
      const r = parse(o.md, p.id), key = o.op === 'set' ? o.block : o.after, i = key ? p.blocks.findIndex((b) => b.id === key) : -1;
      if (key && i < 0) continue; // блока уже нет: место неизвестно — правка пропускается, а не ложится куда попало
      if (o.op === 'set' && !EDITABLE.includes(p.blocks[i].t)) continue;
      const add = r.blocks;
      if (o.op === 'add' && !add.length) continue;
      if (p.blocks.length + add.length > LIMITS.blocks) continue;
      const d = o.op === 'set' ? p.blocks[i].d || 0 : 0;
      if (d) add.forEach((b) => { b.d = Math.min(LIMITS.depth, (b.d || 0) + d); });
      const blank = o.op === 'add' && !key && p.blocks.length === 1 && p.blocks[0].t === 'p' && !p.blocks[0].text.trim();
      if (o.op === 'set') p.blocks.splice(i, 1, ...add); else if (blank) p.blocks = add; else p.blocks.splice(key ? i + 1 : p.blocks.length, 0, ...add);
      if (!p.blocks.length) p.blocks = newPage('', null, now).blocks;
      fixDepth(p.blocks); ok = true;
    }
    if (!ok) continue;
    if (!made.has(p.id) && !before.has(p.id)) before.set(p.id, snap);
    p.updatedAt = now; n++;
  }
  return { n, prev: { made: [...made].map((x) => ({ id: x, at: now })), pages: [...before.values()].map((page) => ({ at: now, page })) } };
}
// Откат: страница, которую человек правил после, остаётся как есть (его работа важнее). → сколько страниц вернулось
export function undoNoteOps(st, prev, now = Date.now()) {
  const nb = nbOf(st); if (!nb || !prev) return 0;
  let n = 0;
  (prev.pages || []).forEach(({ at, page }) => {
    const p = nb.pages.find((x) => x.id === page.id); if (!p || p.updatedAt !== at) return;
    Object.keys(p).forEach((k) => delete p[k]); Object.assign(p, copy(page), { updatedAt: Math.max(now, at + 1) }); n++;
  });
  // созданные — с конца; страница с чужими подстраницами остаётся
  (prev.made || []).slice().reverse().forEach(({ id: pid, at }) => {
    const p = nb.pages.find((x) => x.id === pid); if (!p || p.updatedAt !== at || nb.pages.some((x) => x.parent === pid)) return;
    if (removeTree(nb, pid, Math.max(now, at + 1))) n++;
  });
  return n;
}

const day = (ts) => (ts ? new Date(ts).toISOString().slice(0, 10) : '');
const mark = (b) => (b.t === 'h' ? 'h' + (b.lv || 1) : b.t === 'todo' ? (b.done ? 'todo[x]' : 'todo[ ]') : b.t);
// Текст блока как его видит человек при правке: ссылки — [[Название]], таблица — строками
function rawText(b) { return b.t === 'table' ? (b.rows || []).map((r) => r.map((c) => toEdit(c)).join(' | ')).join('\n') : b.t === 'setlist' ? blockText(b) : toEdit(b.text || ''); }
export function noteText(nb, pid) {
  const p = nb && (nb.pages || []).find((x) => x.id === pid); if (!p) return 'Страницы с таким id нет.';
  let used = 0; const out = [];
  for (const b of p.blocks) {
    const s = [b.id, '  '.repeat(b.d || 0) + mark(b), rawText(b).replace(/\n/g, ' ⏎ ')].join(' | ');
    if (out.length && used + s.length > NOTE_MAX.chars) { out.push('… (дальше обрезано: блоков всего ' + p.blocks.length + ')'); break; }
    out.push(s); used += s.length;
  }
  return 'СТРАНИЦА ' + p.id + ' «' + one(titleOf(p)) + '»: id блока | вид | текст (⏎ — перенос строки)\n' + out.join('\n');
}
export function notesContext(nb, focus = '') {
  const all = ((nb && nb.pages) || []).slice().sort((a, b) => b.updatedAt - a.updatedAt), L = all.slice(0, NOTE_MAX.pages);
  if (!all.length) return 'БЛОКНОТ: страниц пока нет.';
  return 'БЛОКНОТ: id | название | внутри страницы | правка\n' + L.map((p) => [p.id, one(titleOf(p)) || '(без названия)', p.parent || '', day(p.updatedAt)].join(' | ')).join('\n') +
    (all.length > L.length ? '\n(показаны последние ' + L.length + ' из ' + all.length + ')' : '') + (focus && all.some((p) => p.id === focus) ? '\n\nСейчас открыта ' + noteText(nb, focus) : '');
}
export const NOTE_PROMPT = [
  'Блокнот: предлагай правки блоком ```melete-note — массив операций (до ' + NOTE_MAX.ops + '), текст — Markdown строкой JSON (переносы — \\n): заголовки ##, списки -, нумерация 1., задачи - [ ], таблицы, ```chords для аккордов; [[Название]] — ссылка на страницу или песню.',
  '{"op":"add","ref":"<id страницы>","md":"…","after":"<id блока>"} — дописать (без after — в конец); {"op":"set","ref":"<id страницы>","block":"<id блока>","md":"…"} — заменить один блок (пустой md — убрать); {"op":"title","ref":"<id>","title":"…"}; {"op":"page","title":"…","md":"…","parent":"<id>"} — новая страница.',
  'Меняй только то, о чём просят. Блоки setlist, media, link и sub не заменяй. Удалить страницу нельзя.',
].join('\n');
