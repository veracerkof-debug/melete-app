// Слова и словоформы — чистые функции без DOM и базы (13.12.2026). Словарь словоформ MyBible (*.dictionary с таблицей
// words: standard_form, variation) даёт: слово в тексте → стандартная форма (для статьи словаря) и стандартная форма →
// все её формы (для поиска: «замужней» находит «замужний»). Регистр, ударения (U+0301) и ё/е при сравнении не важны.
// Что не нашлось в словаре — ищется как набрано (по части слова), как и раньше.

// Свёртка для сравнения: нижний регистр, ё → е, без знаков ударения. map[i] — где символ i свёрнутой строки в исходной
export function fold(s) {
  s = String(s ?? '');
  let text = '';
  const map = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i], k = c.charCodeAt(0);
    if (k >= 0x300 && k <= 0x36f) continue; // ударение и прочие знаки над буквой
    let x = c.toLowerCase();
    if (x.length > 1) x = c;
    if (x === 'ё') x = 'е';
    text += x; map.push(i);
  }
  map.push(s.length);
  return { text, map };
}
export const foldWord = (w) => fold(w).text;

const WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu;
export const wordsOf = (q) => (String(q ?? '').match(WORD) || []);

// Слово под пальцем → очищенное слово (без пунктуации по краям, дефис внутри остаётся)
export const cleanWord = (w) => String(w ?? '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

// Варианты слова для запроса к словарю: как есть, нижний регистр, с заглавной (имена собственные хранятся с заглавной)
export function variants(word) {
  const w = cleanWord(word), lo = w.toLowerCase(), cap = lo.charAt(0).toUpperCase() + lo.slice(1);
  const noAcc = fold(w).text;
  return [...new Set([w, lo, cap, noAcc])].filter(Boolean);
}

// Стандартная форма как её пишет словарь: «*замужний» → «замужний» (звёздочка — служебная пометка)
export const stdOf = (s) => String(s ?? '').replace(/^\*+/, '').trim();

const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Все формы слова: сама форма, стандартные формы и их словоформы (из модуля словоформ); mod может быть null
export function formsOf(mod, word, cap = 300) {
  const w = foldWord(word), out = new Set(w ? [w] : []);
  if (!mod || !w) return [...out];
  let std = [];
  try { std = mod.standard(word) || []; } catch { return [...out]; }
  std.forEach((s) => {
    out.add(foldWord(s));
    try { (mod.variations(s) || []).forEach((x) => { if (out.size < cap) out.add(foldWord(x)); }); } catch { /* форма не прочиталась — остальные есть */ }
  });
  return [...out].filter(Boolean);
}

// Запрос → регулярное выражение для стихов (по свёрнутому тексту) или null. Каждое слово запроса: как набрано (кусок слова)
// или любая из его форм целым словом. Слова — через любые знаки между ними: «возлюбил Бог мир»
export function queryRegex(q, mod = null) {
  const ws = wordsOf(foldWord(q));
  if (!ws.length) return null;
  const alts = ws.map((w) => {
    const forms = formsOf(mod, w).filter((f) => f !== w);
    const lit = reEsc(w);
    return forms.length ? '(?:' + lit + '|(?<![\\p{L}\\p{N}])(?:' + forms.map(reEsc).join('|') + ')(?![\\p{L}\\p{N}]))' : lit;
  });
  try { return new RegExp(alts.join('[^\\p{L}\\p{N}]+'), 'u'); } catch { return null; }
}

// Стих + регулярное выражение → фрагмент HTML вокруг совпадения с <mark> (или null). esc — экранирование
export function hitSnippet(v, re, esc) {
  const text = String(v ?? '');
  // быстрый путь (почти все стихи): без ударений и ё индексы свёрнутой строки совпадают с исходной; полная свёртка — только когда нужна
  const lo = text.toLowerCase(), plain = lo.length === text.length && !/[\u0300-\u036fёЁ]/.test(text);
  const f = plain ? { text: lo, map: null } : fold(text), m = re.exec(f.text);
  if (!m) return null;
  const i = f.map ? f.map[m.index] : m.index, j = (f.map ? f.map[m.index + m[0].length] : m.index + m[0].length) ?? text.length;
  const a = Math.max(0, i - 60), z = Math.min(text.length, j + 120);
  return (a ? '…' : '') + esc(text.slice(a, i)) + '<mark>' + esc(text.slice(i, j)) + '</mark>' + esc(text.slice(j, z)) + (z < text.length ? '…' : '');
}
