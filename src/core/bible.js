// Библия: список книг (Синодальный перевод, 66 книг, синодальный порядок — соборные послания после Деяний),
// ссылки «Быт 1:1», загрузка текста книги. Текст — public/bible/synodal/<КОД>.json (build/bible-import.mjs),
// без сети: файлы лежат в приложении. Псалмы — в синодальной нумерации (по Септуагинте).

// [код eBible, название, сокращение, глав]
const RAW = [
  ['GEN', 'Бытие', 'Быт', 50], ['EXO', 'Исход', 'Исх', 40], ['LEV', 'Левит', 'Лев', 27], ['NUM', 'Числа', 'Чис', 36],
  ['DEU', 'Второзаконие', 'Втор', 34], ['JOS', 'Иисус Навин', 'Нав', 24], ['JDG', 'Судьи', 'Суд', 21], ['RUT', 'Руфь', 'Руф', 4],
  ['1SA', '1 Царств', '1Цар', 31], ['2SA', '2 Царств', '2Цар', 24], ['1KI', '3 Царств', '3Цар', 22], ['2KI', '4 Царств', '4Цар', 25],
  ['1CH', '1 Паралипоменон', '1Пар', 29], ['2CH', '2 Паралипоменон', '2Пар', 36], ['EZR', 'Ездра', 'Езд', 10], ['NEH', 'Неемия', 'Неем', 13],
  ['EST', 'Есфирь', 'Есф', 10], ['JOB', 'Иов', 'Иов', 42], ['PSA', 'Псалтирь', 'Пс', 150], ['PRO', 'Притчи', 'Притч', 31],
  ['ECC', 'Екклесиаст', 'Еккл', 12], ['SOL', 'Песнь песней', 'Песн', 8], ['ISA', 'Исаия', 'Ис', 66], ['JER', 'Иеремия', 'Иер', 52],
  ['LAM', 'Плач Иеремии', 'Плач', 5], ['EZE', 'Иезекииль', 'Иез', 48], ['DAN', 'Даниил', 'Дан', 12], ['HOS', 'Осия', 'Ос', 14],
  ['JOE', 'Иоиль', 'Иоил', 3], ['AMO', 'Амос', 'Ам', 9], ['OBA', 'Авдий', 'Авд', 1], ['JON', 'Иона', 'Ион', 4],
  ['MIC', 'Михей', 'Мих', 7], ['NAH', 'Наум', 'Наум', 3], ['HAB', 'Аввакум', 'Авв', 3], ['ZEP', 'Софония', 'Соф', 3],
  ['HAG', 'Аггей', 'Агг', 2], ['ZEC', 'Захария', 'Зах', 14], ['MAL', 'Малахия', 'Мал', 4],
  ['MAT', 'От Матфея', 'Мф', 28], ['MAR', 'От Марка', 'Мк', 16], ['LUK', 'От Луки', 'Лк', 24], ['JOH', 'От Иоанна', 'Ин', 21],
  ['ACT', 'Деяния', 'Деян', 28], ['JAM', 'Иакова', 'Иак', 5], ['1PE', '1 Петра', '1Пет', 5], ['2PE', '2 Петра', '2Пет', 3],
  ['1JO', '1 Иоанна', '1Ин', 5], ['2JO', '2 Иоанна', '2Ин', 1], ['3JO', '3 Иоанна', '3Ин', 1], ['JUD', 'Иуды', 'Иуд', 1],
  ['ROM', 'Римлянам', 'Рим', 16], ['1CO', '1 Коринфянам', '1Кор', 16], ['2CO', '2 Коринфянам', '2Кор', 13], ['GAL', 'Галатам', 'Гал', 6],
  ['EPH', 'Ефесянам', 'Еф', 6], ['PHI', 'Филиппийцам', 'Флп', 4], ['COL', 'Колоссянам', 'Кол', 4], ['1TH', '1 Фессалоникийцам', '1Фес', 5],
  ['2TH', '2 Фессалоникийцам', '2Фес', 3], ['1TI', '1 Тимофею', '1Тим', 6], ['2TI', '2 Тимофею', '2Тим', 4], ['TIT', 'Титу', 'Тит', 3],
  ['PHM', 'Филимону', 'Флм', 1], ['HEB', 'Евреям', 'Евр', 13], ['REV', 'Откровение', 'Откр', 22],
];
export const BOOKS = RAW.map(([code, name, abbr, chapters], i) => ({ code, name, abbr, chapters, nt: i >= 39, i }));
export const bookOf = (code) => BOOKS.find((b) => b.code === code) || null;
export const TOTAL_CHAPTERS = BOOKS.reduce((n, b) => n + b.chapters, 0); // 1189

// Все главы по порядку: ['GEN.1', 'GEN.2', …]
export const ALL = BOOKS.flatMap((b) => Array.from({ length: b.chapters }, (_, k) => b.code + '.' + (k + 1)));
export const chKey = (code, ch) => code + '.' + ch;
export const parseKey = (k) => { const [code, c] = String(k).split('.'); return { code, ch: +c }; };

// «Быт 1–3», «Пс 1», «Мф 5 — Мк 2» — список глав одной строкой (подряд идущие главы одной книги — диапазоном)
export function refText(keys) {
  const parts = [];
  keys.map(parseKey).forEach(({ code, ch }) => {
    const last = parts.at(-1);
    if (last && last.code === code && last.to === ch - 1) last.to = ch;
    else parts.push({ code, from: ch, to: ch });
  });
  return parts.map((p) => { const b = bookOf(p.code); return (b ? b.abbr : p.code) + ' ' + (p.from === p.to ? p.from : p.from + '–' + p.to); }).join('; ');
}

// Текст книги (кэш в памяти): массив глав, глава — массив стихов
const cache = new Map();
export function loadBook(code) {
  if (!cache.has(code)) {
    const url = new URL('bible/synodal/' + code + '.json', document.baseURI).href;
    cache.set(code, fetch(url).then((r) => { if (!r.ok) throw new Error('bible ' + code + ' ' + r.status); return r.json(); }).catch((e) => { cache.delete(code); throw e; }));
  }
  return cache.get(code);
}

// Отрывок: книга, глава, стихи v1…v2 (без стихов — вся глава) → { ref: «Ин 3:16–21», text: «16 …\n17 …» }; verses — стихи главы по порядку
export function passage(code, ch, v1, v2, verses) {
  const b = bookOf(code), n = (verses || []).length;
  if (!b || !n) return null;
  const a = v1 ? Math.max(1, Math.min(n, v1)) : 1, z = v1 ? Math.max(a, Math.min(n, v2 || v1)) : n;
  const whole = !v1 || (a === 1 && z === n);
  const text = [];
  for (let i = a; i <= z; i++) text.push(i + ' ' + String(verses[i - 1] || '').trim());
  return { ref: b.abbr + ' ' + ch + (whole && !v1 ? '' : ':' + a + (z > a ? '–' + z : '')), text: text.join('\n'), from: a, to: z, n };
}

// Номера книг MyBible: 10 — Бытие … 460 — Малахия, 470 — Матфей … 730 — Откровение (порядок протестантский, с промежутками
// для второканонических). Здесь, а не в mybible.js, чтобы ссылки и нумерация (bibleref.js, mybible-ref.js) не тянули SQLite
const NUMS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 190, 220, 230, 240, 250, 260, 290, 300, 310, 330, 340, 350,
  360, 370, 380, 390, 400, 410, 420, 430, 440, 450, 460, 470, 480, 490, 500, 510, 520, 530, 540, 550, 560, 570, 580, 590, 600, 610, 620,
  630, 640, 650, 660, 670, 680, 690, 700, 710, 720, 730];
const ORDER = ['GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST', 'JOB', 'PSA', 'PRO',
  'ECC', 'SOL', 'ISA', 'JER', 'LAM', 'EZE', 'DAN', 'HOS', 'JOE', 'AMO', 'OBA', 'JON', 'MIC', 'NAH', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL',
  'MAT', 'MAR', 'LUK', 'JOH', 'ACT', 'ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHI', 'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM', 'HEB',
  'JAM', '1PE', '2PE', '1JO', '2JO', '3JO', 'JUD', 'REV'];
export const NUM_OF = Object.fromEntries(ORDER.map((c, i) => [c, NUMS[i]]));
export const CODE_OF = Object.fromEntries(ORDER.map((c, i) => [NUMS[i], c]));
