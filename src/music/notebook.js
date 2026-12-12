// «Блокнот» (src/modules/notebook): чистая логика без DOM — страницы и блоки, ссылки на песни и записи, аккорды и даты в тексте,
// подсказка тональности, шаблоны страниц. Хранение — settings.notebook (ctx.data(), попадает в резервную копию).
import { rankKeys, keyLabel, CH } from './transpose.js';
import { dayStart, uid } from '../core/time.js';

export const BLOCK_TYPES = ['p', 'h', 'li', 'todo'];
export const LIMITS = { pages: 500, blocks: 400, text: 8000, title: 120 };

const str = (v, max) => String(v == null ? '' : v).slice(0, max);

/* ---------- страницы и блоки ---------- */

export const newBlock = (t = 'p', text = '', extra = {}) => ({ id: 'b' + uid(), t: BLOCK_TYPES.includes(t) ? t : 'p', text: str(text, LIMITS.text), ...(t === 'todo' ? { done: false } : {}), ...extra });
export function newPage(title = '', blocks = null, now = Date.now()) {
  return { id: 'n' + uid(), title: str(title, LIMITS.title), blocks: blocks && blocks.length ? blocks : [newBlock('p')], createdAt: now, updatedAt: now };
}

// Блок из сохранённых данных: неизвестный тип — абзац, текст — строка; «выполнено» только у задачи
export function normalizeBlock(b, i = 0) {
  if (!b || typeof b !== 'object') return null;
  const t = BLOCK_TYPES.includes(b.t) ? b.t : 'p', out = { id: str(b.id, 40) || 'b' + i + uid(), t, text: str(b.text, LIMITS.text) };
  if (t === 'todo') out.done = !!b.done;
  return out;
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
  const created = +p.createdAt || +p.updatedAt || 0;
  return { id: str(p.id, 40), title: str(p.title, LIMITS.title), blocks, createdAt: created, updatedAt: +p.updatedAt || created };
}
// Данные блокнота целиком: { pages, gone } — повторы по id схлопываются (побеждает новее), лишнее обрезается.
// gone — метки удалённых страниц { id: время }: удаление доходит до другого устройства при обмене; страница, правленная позже метки, остаётся.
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
  const keep = Object.entries(gone).sort((a, b) => b[1] - a[1]).slice(0, LIMITS.pages);
  return { pages: [...m.values()].sort((a, b) => b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : 1)).slice(0, LIMITS.pages), gone: Object.fromEntries(keep) };
}
// Слияние двух устройств: страницы по id (новее побеждает), метки удаления объединяются (позднейшая)
export function mergeNotebooks(a, b) {
  const x = normalizeNotebook(a), y = normalizeNotebook(b), gone = { ...x.gone };
  for (const [id, ts] of Object.entries(y.gone)) gone[id] = Math.max(gone[id] || 0, ts);
  return normalizeNotebook({ pages: [...x.pages, ...y.pages], gone });
}
// Страницы по свежести правки; у равных — по названию
export const sortPages = (pages) => pages.slice().sort((a, b) => b.updatedAt - a.updatedAt || a.title.localeCompare(b.title));

/* ---------- ссылки в тексте: [[s:<id>|Название]] — песня, [[r:<id>|Название]] — запись медиатеки ---------- */

const REF = /\[\[([sr]):([^|\]\[]+)\|([^\]\[]*)\]\]/g;
const cleanTitle = (s) => String(s || '').replace(/[[\]|]/g, ' ').replace(/\s+/g, ' ').trim();
export const encodeRef = (kind, id, title) => '[[' + (kind === 'r' ? 'r' : 's') + ':' + String(id).replace(/[|[\]]/g, '') + '|' + cleanTitle(title) + ']]';
// Текст без разметки ссылок (поиск, заголовок): остаются названия
export const plain = (text) => String(text || '').replace(REF, (m, k, id, title) => title);

// Для правки ссылки показываются как [[Название]]; соответствие название → ссылка хранится на время правки блока
export function refMap(text) {
  const map = {};
  String(text || '').replace(REF, (m, k, id, title) => { map[title] = m; return m; });
  return map;
}
export const toEdit = (text) => String(text || '').replace(REF, (m, k, id, title) => '[[' + title + ']]');
export function fromEdit(edit, map = {}) {
  return String(edit || '').replace(/\[\[([^[\]|]+)\]\]/g, (m, title) => map[title] || m);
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

// → [{ k: 'text'|'song'|'rec'|'chord'|'date', v, id?, ts?, allDay? }]
export function segments(text, now = Date.now()) {
  const s = String(text || ''), out = [];
  // строка аккордов решается по всей строке, без ссылок и дат («Am F C G завтра в 18:30» — аккорды)
  let flat = plain(s);
  parseDates(flat, now).reverse().forEach((d) => { flat = flat.slice(0, d.index) + flat.slice(d.index + d.length); });
  const line = isChordLine(flat);
  const flush = (piece) => {
    if (!piece) return;
    const found = [...parseDates(piece, now).map((d) => ({ ...d, k: 'date' })), ...findChords(piece, line).map((c) => ({ ...c, k: 'chord' }))].sort((a, b) => a.index - b.index);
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
  REF.lastIndex = 0;
  while ((m = REF.exec(s))) {
    // аккорды ищем в целой строке без ссылок, чтобы «Am F C» после чипа не потеряли соседей
    flush(s.slice(pos, m.index));
    out.push({ k: m[1] === 'r' ? 'rec' : 'song', id: m[2], v: m[3] });
    pos = m.index + m[0].length;
  }
  flush(s.slice(pos));
  return out;
}

// Аккорды блока целиком (для подсказки тональности строки)
export const chordsOf = (text, now = Date.now()) => segments(text, now).filter((x) => x.k === 'chord').map((x) => x.v);

/* ---------- поиск ---------- */

export function searchPages(pages, q) {
  const n = String(q || '').trim().toLowerCase();
  if (!n) return pages;
  return pages.filter((p) => p.title.toLowerCase().includes(n) || p.blocks.some((b) => plain(b.text).toLowerCase().includes(n)));
}
// Строка-подпись страницы в списке: первые слова текста
export function preview(page, n = 90) {
  const t = page.blocks.map((b) => plain(b.text).trim()).filter(Boolean).join(' · ');
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}
// Заголовок страницы для показа: название, иначе первая строка, иначе пусто (подпись подставит экран)
export const titleOf = (page) => page.title.trim() || (page.blocks.map((b) => plain(b.text).trim()).find(Boolean) || '').slice(0, 60);
export const doneCount = (page) => { const t = page.blocks.filter((b) => b.t === 'todo'); return { done: t.filter((b) => b.done).length, total: t.length }; };

/* ---------- шаблоны ---------- */

// Блоки шаблона описаны ключами строк модуля: [тип, ключ] — tr(ключ) даёт подпись; без ключа — пустой блок
export const TEMPLATES = {
  blank: { title: null, blocks: [['p']] },
  rehearsal: { title: 'tpl.rehearsal', blocks: [['h', 'sec.warm'], ['p'], ['h', 'sec.songs'], ['li'], ['h', 'sec.review'], ['p'], ['h', 'sec.result'], ['todo']] },
  practice: { title: 'tpl.practice', blocks: [['h', 'sec.goal'], ['p'], ['h', 'sec.warm'], ['p'], ['h', 'sec.material'], ['li'], ['h', 'sec.result'], ['todo']] },
  service: { title: 'tpl.service', church: true, blocks: [['h', 'sec.greet'], ['p'], ['h', 'sec.praise'], ['li'], ['h', 'sec.word'], ['p'], ['h', 'sec.prayer'], ['p'], ['h', 'sec.songs'], ['li']] },
};
// Какие шаблоны доступны: «Служение» — только в церковном режиме
export const templateIds = (church) => Object.keys(TEMPLATES).filter((id) => !TEMPLATES[id].church || church);
export function fromTemplate(id, tr, now = Date.now()) {
  const tpl = TEMPLATES[id] || TEMPLATES.blank;
  return newPage(tpl.title ? tr(tpl.title) : '', tpl.blocks.map(([t, k]) => newBlock(t, k ? tr(k) : '')), now);
}
// Блоки шаблона для вставки в текущую страницу
export const templateBlocks = (id, tr) => (TEMPLATES[id] || TEMPLATES.blank).blocks.map(([t, k]) => newBlock(t, k ? tr(k) : ''));

/* ---------- команды «/» ---------- */

export const COMMANDS = ['h', 'li', 'todo', 'song', 'rec', 'date', 'tpl'];
// Строка вида «/зап» целиком в блоке → запрос команды (без «/»), иначе null
export const commandQuery = (text) => { const m = /^\/(\S*)$/.exec(String(text || '')); return m ? m[1].toLowerCase() : null; };
// Команды, подходящие запросу: tr(ключ) — слово команды; совпадение по началу слова или по латинскому коду
export const matchCommands = (q, tr) => COMMANDS.filter((c) => !q || c.startsWith(q) || tr('cmd.' + c).toLowerCase().startsWith(q) || tr('cmd.' + c + '.alias').toLowerCase().split(/[\s,]+/).some((a) => a && a.startsWith(q)));

// Открыл ли набор «[[» выбор песни: каретка стоит сразу после «[[»
export const openedRef = (text, caret) => String(text || '').slice(Math.max(0, caret - 2), caret) === '[[';
