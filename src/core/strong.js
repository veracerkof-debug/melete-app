// Номера Стронга в текстах MyBible — чистые функции без DOM и базы (13.12.2026).
// Разметка: слово, сразу за ним <S>976</S> (бывает «G976», «0976», несколько подряд: слово<S>976</S><S>1078</S>).
// Здесь: разбор запроса («G976», «h7225», «976»), номера и слова в стихе, подсветка слова, сводка «как переводится»
// и накопитель результатов обхода по книгам (src/core/strongsearch.js). Разбор терпим к мусору и незакрытым тегам.
import { BOOKS } from './bible.js';

const WORD = /[\p{L}\p{M}][\p{L}\p{M}'’-]*/gu;
const unesc = (s) => String(s).replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
export const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Ветхий Завет — H (еврейский), Новый — G (греческий)
export const preOf = (code, fixed = '') => fixed || ((BOOKS.find((b) => b.code === code) || {}).nt ? 'G' : 'H');
export const OT_CODES = BOOKS.filter((b) => !b.nt).map((b) => b.code);
export const NT_CODES = BOOKS.filter((b) => b.nt).map((b) => b.code);
export const booksFor = (pre) => (pre === 'G' ? NT_CODES : pre === 'H' ? OT_CODES : BOOKS.map((b) => b.code));

// Содержимое тега <S>: «976», «G976», «0976», «H07225a» → { pre, n, sfx } или null
export function parseTag(body, defPre = '') {
  const m = /^\s*([GHgh]?)\s*0*(\d{1,5})\s*([a-z]?)\s*$/.exec(unesc(String(body ?? '')));
  return m && +m[2] > 0 ? { pre: (m[1] ? m[1].toUpperCase() : defPre), n: +m[2], sfx: m[3] || '' } : null;
}

// Запрос человека: «G976», «h 7225», «#976», «976» (без буквы — оба Завета: pre = '') → { pre, n, key } или null
export function parseQuery(q) {
  const m = /^\s*#?\s*([GHgh]?)\s*0*(\d{1,5})\s*$/.exec(String(q ?? ''));
  if (!m || !+m[2]) return null;
  const pre = m[1] ? m[1].toUpperCase() : '';
  return { pre, n: +m[2], key: (pre || '') + +m[2] };
}
export const keyLabel = (pre, n) => (pre || '') + n;
// Номер из data-s разметки («G976») → запрос
export const queryOfKey = (s) => parseQuery(s);

// Все теги стиха со словом перед ними: [{ pre, n, word }]; pre — явный или по Завету книги.
// Несколько номеров подряд относятся к одному слову; слово — последнее слово текста перед тегом
export function tagsOf(raw, defPre = '') {
  const out = [];
  let last = '';
  const re = /<S>([\s\S]*?)<\/S>|<[^>]*>|([^<]+)/gi;
  let m;
  while ((m = re.exec(String(raw ?? '')))) {
    if (m[1] != null) {
      const p = parseTag(m[1], defPre);
      if (p) out.push({ pre: p.pre, n: p.n, word: last });
    } else if (m[2] != null) {
      const ws = unesc(m[2]).match(WORD);
      if (ws) last = ws[ws.length - 1];
    }
  }
  return out;
}

// Попадает ли тег под запрос: номер тот же, а буква — явная в запросе и в теге (или Завет книги)
export const tagIs = (tag, q, bookPre) => tag.n === q.n && (!q.pre || (tag.pre || bookPre) === q.pre);

// Стихи книги, где может быть номер (грубый отбор в SQL: «976</S>» — верно и для 1976, точный разбор — в tagsOf)
export const likeOf = (n) => '%' + n + '</S>%';

// Стих как простой текст с выделенным словом(ами) номера q: <mark>…</mark>; разметка, сноски и теги отброшены
export function markHTML(raw, q, bookPre, esc = escHtml) {
  const segs = [];
  const re = /<S>([\s\S]*?)<\/S>|<(f|n|h|m)>[\s\S]*?<\/\2>|<(?:br|pb)\s*\/?>|<[^>]*>|([^<]+)/gi;
  let m;
  while ((m = re.exec(String(raw ?? '')))) {
    if (m[1] != null) {
      const p = parseTag(m[1], bookPre);
      if (p && tagIs(p, q, bookPre)) {
        // слово — последнее в предыдущем куске текста (несколько номеров подряд — то же слово)
        const k = segs.length - 1;
        if (k >= 0 && !segs[k].hit) {
          const t = segs[k].t, ws = [...t.matchAll(WORD)], w = ws[ws.length - 1];
          if (w) { segs.splice(k, 1, { t: t.slice(0, w.index) }, { t: w[0], hit: true }, { t: t.slice(w.index + w[0].length) }); }
        }
      }
    } else if (m[3] != null) segs.push({ t: unesc(m[3]) });
    else if (/^<(?:br|pb)/i.test(m[0])) segs.push({ t: ' ' });
  }
  return segs.map((s) => (s.hit ? '<mark>' + esc(s.t) + '</mark>' : esc(s.t))).join('').replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
}

// Накопитель обхода: стихи, число вхождений, по книгам, слова-переводы (по источникам). Строки хранятся с потолком —
// счётчики идут дальше, чем кладутся строки (слабые устройства: память не растёт без границы)
export function createTally(q, { keep = 4000 } = {}) {
  const t = { q, rows: [], verses: 0, tags: 0, byBook: new Map(), words: new Map(), lemmas: new Map(), truncated: false };
  t.add = (src, code, ch, v, raw, bookPre, { isOrig = false } = {}) => {
    const mine = tagsOf(raw, bookPre).filter((x) => tagIs(x, q, bookPre));
    if (!mine.length) return false;
    t.verses++; t.tags += mine.length;
    const b = t.byBook.get(code) || t.byBook.set(code, { verses: 0, tags: 0 }).get(code);
    b.verses++; b.tags += mine.length;
    const into = isOrig ? t.lemmas : t.words;
    mine.forEach((x) => {
      const w = isOrig ? x.word : x.word.toLowerCase();
      if (!w) return;
      into.set(w, (into.get(w) || 0) + 1);
    });
    if (t.rows.length < keep) t.rows.push({ src, code, ch, v, raw, bookPre });
    else t.truncated = true;
    return true;
  };
  return t;
}
// Слова по убыванию частоты: [{ w, n }]
export const topWords = (map, k = 12) => [...map.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, k).map(([w, n]) => ({ w, n }));
// Вхождения по Заветам: { ot, nt }
export function bySplit(tally) {
  let ot = 0, nt = 0;
  tally.byBook.forEach((b, code) => { if (OT_CODES.includes(code)) ot += b.tags; else nt += b.tags; });
  return { ot, nt };
}
