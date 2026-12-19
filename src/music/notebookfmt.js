// «Блокнот»: оформление текста внутри блока — чистые функции без DOM (лист без зависимостей; Markdown — notebookmd.js).
// Оформление хранится прямо в тексте блока компактными парными маркерами (как Markdown, без отдельных диапазонов — правка текста их не сдвигает):
//   **жирный**   _курсив_   ++подчёркнутый++   ~~зачёркнутый~~   ==выделение==, ==g:зелёное==, ==b:синее==, ==r:красное==   [текст](https://адрес)
// Маркер открывает не пробел и закрывается не после пробела; непарные маркеры остаются обычным текстом, поэтому старые записи читаются без потерь.
// Ссылки на песни/записи/страницы/сет-листы ([[s:…]], [[r:…]], [[p:…]], [[l:…]]) и [[Название]] внутри оформления остаются целыми.

const MASK_A = '\uE000', MASK_B = '\uE001';
const REF_ALL = /\[\[[sprl]:[^|\]\[]+\|[^\]\[]*\]\]|\[\[[^[\]|\n]{1,120}\]\]/g; // ссылки и не привязанные [[Название]]
const PAT = [
  { k: 'a', re: /\[([^\[\]\n]+)\]\((https?:\/\/[^\s()]+)\)/ },
  { k: 'b', re: /\*\*(?=\S)([\s\S]*?\S)\*\*/ },
  { k: 's', re: /~~(?=\S)([\s\S]*?\S)~~/ },
  { k: 'u', re: /\+\+(?=\S)([\s\S]*?\S)\+\+/ },
  { k: 'h', re: /==(?:([ygbr]):)?(?=\S)([\s\S]*?\S)==/ },
  { k: 'i', re: /(?<![\p{L}\p{N}_])_(?=[^\s_])([\s\S]*?[^\s_])_(?![\p{L}\p{N}_])/u },
];
export const HL_COLORS = ['y', 'g', 'b', 'r'];

// Текст блока → куски с оформлением: [{ t, b?, i?, u?, s?, h?: 'y'|'g'|'b'|'r', href? }]
export function parseInline(text) {
  const raw = String(text || '');
  if (!/[*_+~=\[]/.test(raw)) return raw ? [{ t: raw }] : []; // быстрый путь: в тексте нет ни одного маркера
  const refs = [];
  const masked = String(text || '').replace(/[\uE000\uE001]/g, '').replace(REF_ALL, (m) => { refs.push(m); return MASK_A + (refs.length - 1) + MASK_B; });
  const out = [];
  const push = (t, fmt) => {
    if (!t) return;
    const last = out.at(-1);
    if (last && JSON.stringify({ ...last, t: 0 }) === JSON.stringify({ ...fmt, t: 0 })) last.t += t; else out.push({ t, ...fmt });
  };
  const walk = (s, fmt, depth) => {
    let pos = 0;
    while (pos < s.length) {
      let best = null;
      if (depth < 6) for (const p of PAT) {
        const re = new RegExp(p.re.source, p.re.flags.includes('u') ? 'gu' : 'g');
        re.lastIndex = pos;
        const m = re.exec(s);
        if (m && (!best || m.index < best.m.index)) best = { k: p.k, m };
      }
      if (!best) { push(s.slice(pos), fmt); return; }
      const { k, m } = best;
      push(s.slice(pos, m.index), fmt);
      if (k === 'a') walk(m[1], { ...fmt, href: m[2] }, depth + 1);
      else if (k === 'h') walk(m[2], { ...fmt, h: m[1] || 'y' }, depth + 1);
      else walk(m[1], { ...fmt, [k]: true }, depth + 1);
      pos = m.index + m[0].length;
    }
  };
  walk(masked, {}, 0);
  return out.map((r) => ({ ...r, t: r.t.replace(/\uE000(\d+)\uE001/g, (x, i) => refs[+i] || '') }));
}
// Текст без маркеров оформления (для поиска, превью, аккордов)
export const stripMarks = (text) => parseInline(text).map((r) => r.t).join('');
export const hasMarks = (text) => parseInline(text).some((r) => r.b || r.i || r.u || r.s || r.h || r.href);

/* ---------- маркеры у выделения ---------- */

const OPEN = { b: '**', i: '_', u: '++', s: '~~', hy: '==', hg: '==g:', hb: '==b:', hr: '==r:' };
const CLOSE = { b: '**', i: '_', u: '++', s: '~~', hy: '==', hg: '==', hb: '==', hr: '==' };
export const MARKS = Object.keys(OPEN);

// Уже ли выделение [s, e) обёрнуто этим маркером (внутри выделения или вплотную снаружи): → 'in' | 'out' | null
export function markState(value, s, e, mark) {
  const o = OPEN[mark], c = CLOSE[mark];
  if (!o || e <= s) return null;
  const sel = value.slice(s, e);
  if (sel.length >= o.length + c.length + 1 && sel.startsWith(o) && sel.endsWith(c)) return 'in';
  if (s >= o.length && value.slice(s - o.length, s) === o && value.slice(e, e + c.length) === c) return 'out';
  return null;
}
// Включить/выключить оформление у выделения → { value, s, e } (s, e — новое выделение); пробелы по краям остаются снаружи маркеров
export function toggleMark(value, s, e, mark) {
  const o = OPEN[mark], c = CLOSE[mark];
  value = String(value || '');
  if (!o || e <= s) return { value, s, e };
  const st = markState(value, s, e, mark);
  if (st === 'in') { const inner = value.slice(s + o.length, e - c.length); return { value: value.slice(0, s) + inner + value.slice(e), s, e: s + inner.length }; }
  if (st === 'out') return { value: value.slice(0, s - o.length) + value.slice(s, e) + value.slice(e + c.length), s: s - o.length, e: e - o.length };
  let a = s, b = e;
  while (a < b && /\s/.test(value[a])) a++;
  while (b > a && /\s/.test(value[b - 1])) b--;
  if (b <= a) return { value, s, e };
  // другой цвет выделения заменяется, а не накладывается
  const sel = value.slice(a, b);
  const inner = mark[0] === 'h' ? sel.replace(/^==(?:[gbr]:)?([\s\S]*?)==$/, '$1') : sel;
  return { value: value.slice(0, a) + o + inner + c + value.slice(b), s: a + o.length, e: a + o.length + inner.length };
}
// Обернуть выделение ссылкой на сайт; пустой адрес снимает ссылку. Адрес — только http/https
export function setLink(value, s, e, url) {
  value = String(value || '');
  const u = String(url || '').trim();
  const sel = value.slice(s, e), m = /^\[([^\]]*)\]\((https?:\/\/[^\s)]*)\)$/.exec(sel);
  const label = m ? m[1] : sel;
  if (!u) return { value: value.slice(0, s) + label + value.slice(e), s, e: s + label.length };
  const href = /^https?:\/\//i.test(u) ? u : 'https://' + u;
  if (/[\s()]/.test(href)) return null;
  const out = '[' + (label.replace(/[[\]]/g, '') || href) + '](' + href + ')';
  return { value: value.slice(0, s) + out + value.slice(e), s, e: s + out.length };
}
