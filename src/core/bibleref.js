// Библия: ссылки и нумерация — чистые функции без DOM (14.12.2026, «и всё остальное тоже делай»).
// (1) Разбор ссылки, набранной человеком: «Ин 3:16», «Иоанна 3:16-18», «Jn 3:16», «Psalm 23», «Пс 22», «1 Кор 13:4–7»,
//     «Zabur 22», «Yuhanno 3:16» — книги на русском, английском и узбекском, полностью и сокращённо.
// (2) Нумерация Псалмов: синодальная (по Септуагинте; русские и узбекские переводы) и западная (по еврейскому тексту;
//     английские). Главы расходятся на единицу почти везде (Пс 22 = Ps 23), Пс 9 = Ps 9–10, Пс 113 = Ps 114–115,
//     Пс 114–115 = Ps 116, Пс 146–147 = Ps 147; стихи — на один-два в псалмах с надписанием (Пс 50:3 = Ps 51:1).
//     Справочный модуль MyBible (en_ru_numbering), если подключён, точнее — тогда считаем по нему (mybible-ref.js: convertRef).
// (3) Строки параллельного чтения: стих одного перевода — стихи другого (с учётом нумерации). Правило — docs/tech/modules.md.
import { bookOf, NUM_OF } from './bible.js';
import { convertRef } from './mybible-ref.js';

/* ---------- названия книг ---------- */
// [код, номер перед названием (0 — нет), язык, названия через «|»]. Сравнение — без регистра, ё/е, точек, пробелов и апострофов;
// «От», «Послание к», «Книга» в начале отбрасываются. Узбекские — по «Muqaddas Kitob» (1–4 Shohlar — как 1–4 Царств).
const RAW = [
  ['GEN', 0, 'ru', 'Бытие|Быт|Бытия'], ['GEN', 0, 'en', 'Genesis|Gen|Ge|Gn'], ['GEN', 0, 'uz', 'Ibtido|Ibt'],
  ['EXO', 0, 'ru', 'Исход|Исх'], ['EXO', 0, 'en', 'Exodus|Exod|Exo|Ex'], ['EXO', 0, 'uz', 'Chiqish|Chiq'],
  ['LEV', 0, 'ru', 'Левит|Лев'], ['LEV', 0, 'en', 'Leviticus|Lev|Le|Lv'], ['LEV', 0, 'uz', 'Levilar'],
  ['NUM', 0, 'ru', 'Числа|Чис|Чисел'], ['NUM', 0, 'en', 'Numbers|Num|Nu|Nm|Nb'], ['NUM', 0, 'uz', 'Sahroda|Sah'],
  ['DEU', 0, 'ru', 'Второзаконие|Втор'], ['DEU', 0, 'en', 'Deuteronomy|Deut|Deu|Dt'], ['DEU', 0, 'uz', 'Qonunlar|Qon'],
  ['JOS', 0, 'ru', 'Иисус Навин|Иисуса Навина|Навин|Нав'], ['JOS', 0, 'en', 'Joshua|Josh|Jos|Jsh'], ['JOS', 0, 'uz', 'Yoshua|Yosh'],
  ['JDG', 0, 'ru', 'Судьи|Судей|Суд'], ['JDG', 0, 'en', 'Judges|Judg|Jdg|Jg|Jdgs'], ['JDG', 0, 'uz', 'Hakamlar|Hak'],
  ['RUT', 0, 'ru', 'Руфь|Руфи|Руф'], ['RUT', 0, 'en', 'Ruth|Rth|Ru'], ['RUT', 0, 'uz', 'Rut'],
  ['1SA', 1, 'ru', 'Царств|Цар|Самуила'], ['1SA', 1, 'en', 'Samuel|Sam|Sa|Sm'], ['1SA', 1, 'uz', 'Shohlar|Shoh|Shomuil|Shom'],
  ['2SA', 2, 'ru', 'Царств|Цар|Самуила'], ['2SA', 2, 'en', 'Samuel|Sam|Sa|Sm'], ['2SA', 2, 'uz', 'Shohlar|Shoh|Shomuil|Shom'],
  ['1KI', 3, 'ru', 'Царств|Цар'], ['1KI', 1, 'ru', 'Царей'], ['1KI', 1, 'en', 'Kings|Kgs|Ki|Kin'], ['1KI', 3, 'uz', 'Shohlar|Shoh'],
  ['2KI', 4, 'ru', 'Царств|Цар'], ['2KI', 2, 'ru', 'Царей'], ['2KI', 2, 'en', 'Kings|Kgs|Ki|Kin'], ['2KI', 4, 'uz', 'Shohlar|Shoh'],
  ['1CH', 1, 'ru', 'Паралипоменон|Пар|Хроник|Хроники|Хр'], ['1CH', 1, 'en', 'Chronicles|Chron|Chr|Ch'], ['1CH', 1, 'uz', 'Solnomalar|Sol'],
  ['2CH', 2, 'ru', 'Паралипоменон|Пар|Хроник|Хроники|Хр'], ['2CH', 2, 'en', 'Chronicles|Chron|Chr|Ch'], ['2CH', 2, 'uz', 'Solnomalar|Sol'],
  ['EZR', 0, 'ru', 'Ездра|Ездры|Езд|Ездр'], ['EZR', 0, 'en', 'Ezra|Ezr'], ['EZR', 0, 'uz', 'Ezra'],
  ['NEH', 0, 'ru', 'Неемия|Неемии|Неем'], ['NEH', 0, 'en', 'Nehemiah|Neh|Ne'], ['NEH', 0, 'uz', 'Naximiyo|Nehemiyo|Nax'],
  ['EST', 0, 'ru', 'Есфирь|Есфири|Есф'], ['EST', 0, 'en', 'Esther|Esth|Est|Es'], ['EST', 0, 'uz', 'Ester'],
  ['JOB', 0, 'ru', 'Иов|Иова'], ['JOB', 0, 'en', 'Job|Jb'], ['JOB', 0, 'uz', 'Ayub|Ayu'],
  ['PSA', 0, 'ru', 'Псалтирь|Псалтырь|Псалом|Псалмы|Псалом Давида|Пс|Псал'], ['PSA', 0, 'en', 'Psalms|Psalm|Ps|Psa|Pss|Psm'], ['PSA', 0, 'uz', 'Zabur|Zab'],
  ['PRO', 0, 'ru', 'Притчи|Притч|Прит|Притчей'], ['PRO', 0, 'en', 'Proverbs|Prov|Pro|Prv|Pr'], ['PRO', 0, 'uz', 'Hikmatlar|Hik'],
  ['ECC', 0, 'ru', 'Екклесиаст|Екклесиаста|Экклезиаст|Еккл|Екк'], ['ECC', 0, 'en', 'Ecclesiastes|Eccl|Ecc|Ec|Qoh'], ['ECC', 0, 'uz', 'Voiz'],
  ['SOL', 0, 'ru', 'Песнь песней|Песня песней|Песн'], ['SOL', 0, 'en', 'Song of Songs|Song of Solomon|Song|Sng|SoS|Canticles'], ['SOL', 0, 'uz', 'Qoʻshiqlar qoʻshigʻi|Qoʻshiqlar|Qoʻsh'],
  ['ISA', 0, 'ru', 'Исаия|Исаии|Исайя|Ис'], ['ISA', 0, 'en', 'Isaiah|Isa|Is'], ['ISA', 0, 'uz', 'Ishayo|Ish'],
  ['JER', 0, 'ru', 'Иеремия|Иеремии|Иер'], ['JER', 0, 'en', 'Jeremiah|Jer|Je|Jr'], ['JER', 0, 'uz', 'Yeremiyo|Yer'],
  ['LAM', 0, 'ru', 'Плач Иеремии|Плач'], ['LAM', 0, 'en', 'Lamentations|Lam|La'], ['LAM', 0, 'uz', 'Marsiyalar|Yeremiyoning marsiyalari|Mars'],
  ['EZE', 0, 'ru', 'Иезекииль|Иезекииля|Иез'], ['EZE', 0, 'en', 'Ezekiel|Ezek|Eze|Ezk'], ['EZE', 0, 'uz', 'Hizqiyo|Hiz'],
  ['DAN', 0, 'ru', 'Даниил|Даниила|Дан'], ['DAN', 0, 'en', 'Daniel|Dan|Da|Dn'], ['DAN', 0, 'uz', 'Doniyor|Don'],
  ['HOS', 0, 'ru', 'Осия|Осии|Ос'], ['HOS', 0, 'en', 'Hosea|Hos|Ho'], ['HOS', 0, 'uz', 'Hoshiya|Hosh'],
  ['JOE', 0, 'ru', 'Иоиль|Иоиля|Иоил'], ['JOE', 0, 'en', 'Joel|Jl|Joe'], ['JOE', 0, 'uz', 'Yoʻel'],
  ['AMO', 0, 'ru', 'Амос|Амоса|Ам'], ['AMO', 0, 'en', 'Amos|Am'], ['AMO', 0, 'uz', 'Amos'],
  ['OBA', 0, 'ru', 'Авдий|Авдия|Авд'], ['OBA', 0, 'en', 'Obadiah|Obad|Ob'], ['OBA', 0, 'uz', 'Obodiyo|Obod'],
  ['JON', 0, 'ru', 'Иона|Ионы|Ион'], ['JON', 0, 'en', 'Jonah|Jon|Jnh'], ['JON', 0, 'uz', 'Yunus|Yun'],
  ['MIC', 0, 'ru', 'Михей|Михея|Мих'], ['MIC', 0, 'en', 'Micah|Mic|Mc'], ['MIC', 0, 'uz', 'Mixo|Mikoh|Mix'],
  ['NAH', 0, 'ru', 'Наум|Наума'], ['NAH', 0, 'en', 'Nahum|Nah|Na'], ['NAH', 0, 'uz', 'Nahum'],
  ['HAB', 0, 'ru', 'Аввакум|Аввакума|Авв'], ['HAB', 0, 'en', 'Habakkuk|Hab|Hb'], ['HAB', 0, 'uz', 'Habaqquq|Hab'],
  ['ZEP', 0, 'ru', 'Софония|Софонии|Соф'], ['ZEP', 0, 'en', 'Zephaniah|Zeph|Zep|Zp'], ['ZEP', 0, 'uz', 'Zafaniyo|Zaf'],
  ['HAG', 0, 'ru', 'Аггей|Аггея|Агг'], ['HAG', 0, 'en', 'Haggai|Hag|Hg'], ['HAG', 0, 'uz', 'Hagay|Xagay|Hag'],
  ['ZEC', 0, 'ru', 'Захария|Захарии|Зах'], ['ZEC', 0, 'en', 'Zechariah|Zech|Zec|Zc'], ['ZEC', 0, 'uz', 'Zakariyo|Zak'],
  ['MAL', 0, 'ru', 'Малахия|Малахии|Мал'], ['MAL', 0, 'en', 'Malachi|Mal|Ml'], ['MAL', 0, 'uz', 'Malaki|Mal'],
  ['MAT', 0, 'ru', 'Матфея|Матфей|Матф|Мф|Мт'], ['MAT', 0, 'en', 'Matthew|Matt|Mat|Mt'], ['MAT', 0, 'uz', 'Matto|Mat'],
  ['MAR', 0, 'ru', 'Марка|Марк|Мар|Мк'], ['MAR', 0, 'en', 'Mark|Mrk|Mar|Mk|Mr'], ['MAR', 0, 'uz', 'Mark|Mk'],
  ['LUK', 0, 'ru', 'Луки|Лука|Лук|Лк'], ['LUK', 0, 'en', 'Luke|Luk|Lk'], ['LUK', 0, 'uz', 'Luqo|Luq'],
  ['JOH', 0, 'ru', 'Иоанна|Иоанн|Иоан|Ин'], ['JOH', 0, 'en', 'John|Joh|Jhn|Jn'], ['JOH', 0, 'uz', 'Yuhanno|Yuh'],
  ['ACT', 0, 'ru', 'Деяния|Деяния апостолов|Деян'], ['ACT', 0, 'en', 'Acts|Act|Ac'], ['ACT', 0, 'uz', 'Havoriylar|Hav'],
  ['JAM', 0, 'ru', 'Иакова|Иаков|Иак'], ['JAM', 0, 'en', 'James|Jas|Jm|Jam'], ['JAM', 0, 'uz', 'Yoqub|Yoq'],
  ['1PE', 1, 'ru', 'Петра|Петр|Пет|Петр'], ['1PE', 1, 'en', 'Peter|Pet|Pe|Pt'], ['1PE', 1, 'uz', 'Butrus|But'],
  ['2PE', 2, 'ru', 'Петра|Петр|Пет'], ['2PE', 2, 'en', 'Peter|Pet|Pe|Pt'], ['2PE', 2, 'uz', 'Butrus|But'],
  ['1JO', 1, 'ru', 'Иоанна|Иоанн|Иоан|Ин'], ['1JO', 1, 'en', 'John|Joh|Jhn|Jn|Jo'], ['1JO', 1, 'uz', 'Yuhanno|Yuh'],
  ['2JO', 2, 'ru', 'Иоанна|Иоанн|Иоан|Ин'], ['2JO', 2, 'en', 'John|Joh|Jhn|Jn|Jo'], ['2JO', 2, 'uz', 'Yuhanno|Yuh'],
  ['3JO', 3, 'ru', 'Иоанна|Иоанн|Иоан|Ин'], ['3JO', 3, 'en', 'John|Joh|Jhn|Jn|Jo'], ['3JO', 3, 'uz', 'Yuhanno|Yuh'],
  ['JUD', 0, 'ru', 'Иуды|Иуда|Иуд'], ['JUD', 0, 'en', 'Jude|Jud|Jd'], ['JUD', 0, 'uz', 'Yahudo|Yah'],
  ['ROM', 0, 'ru', 'Римлянам|Рим'], ['ROM', 0, 'en', 'Romans|Rom|Ro|Rm'], ['ROM', 0, 'uz', 'Rimliklar|Rim'],
  ['1CO', 1, 'ru', 'Коринфянам|Кор'], ['1CO', 1, 'en', 'Corinthians|Cor|Co'], ['1CO', 1, 'uz', 'Korinfliklar|Kor'],
  ['2CO', 2, 'ru', 'Коринфянам|Кор'], ['2CO', 2, 'en', 'Corinthians|Cor|Co'], ['2CO', 2, 'uz', 'Korinfliklar|Kor'],
  ['GAL', 0, 'ru', 'Галатам|Гал'], ['GAL', 0, 'en', 'Galatians|Gal|Ga'], ['GAL', 0, 'uz', 'Galatiyaliklar|Gal'],
  ['EPH', 0, 'ru', 'Ефесянам|Еф|Ефес'], ['EPH', 0, 'en', 'Ephesians|Eph|Ephes'], ['EPH', 0, 'uz', 'Efesliklar|Ef'],
  ['PHI', 0, 'ru', 'Филиппийцам|Флп|Фил'], ['PHI', 0, 'en', 'Philippians|Phil|Php|Pp'], ['PHI', 0, 'uz', 'Filippiliklar|Fil'],
  ['COL', 0, 'ru', 'Колоссянам|Кол'], ['COL', 0, 'en', 'Colossians|Col'], ['COL', 0, 'uz', 'Kolosaliklar|Kol'],
  ['1TH', 1, 'ru', 'Фессалоникийцам|Фес'], ['1TH', 1, 'en', 'Thessalonians|Thess|Thes|Th'], ['1TH', 1, 'uz', 'Salonikaliklar|Sal'],
  ['2TH', 2, 'ru', 'Фессалоникийцам|Фес'], ['2TH', 2, 'en', 'Thessalonians|Thess|Thes|Th'], ['2TH', 2, 'uz', 'Salonikaliklar|Sal'],
  ['1TI', 1, 'ru', 'Тимофею|Тим'], ['1TI', 1, 'en', 'Timothy|Tim|Ti'], ['1TI', 1, 'uz', 'Timoʻtiy|Tim'],
  ['2TI', 2, 'ru', 'Тимофею|Тим'], ['2TI', 2, 'en', 'Timothy|Tim|Ti'], ['2TI', 2, 'uz', 'Timoʻtiy|Tim'],
  ['TIT', 0, 'ru', 'Титу|Тит'], ['TIT', 0, 'en', 'Titus|Tit'], ['TIT', 0, 'uz', 'Titus'],
  ['PHM', 0, 'ru', 'Филимону|Флм'], ['PHM', 0, 'en', 'Philemon|Philem|Phlm|Phm|Pm'], ['PHM', 0, 'uz', 'Filimon|Flm'],
  ['HEB', 0, 'ru', 'Евреям|Евр'], ['HEB', 0, 'en', 'Hebrews|Heb'], ['HEB', 0, 'uz', 'Ibroniylar|Ibr'],
  ['REV', 0, 'ru', 'Откровение|Апокалипсис|Откр|Отк'], ['REV', 0, 'en', 'Revelation|Revelations|Rev|Re|Rv|Apocalypse'], ['REV', 0, 'uz', 'Vahiy|Vah'],
];

// Без регистра, ё/е, апострофов и точек; «От», «Послание к», «Книга», «The Gospel of»… в начале — отбрасываются; пробелы убираются
const PREFIX = /^(?:евангелие\s+от|послание\s+к|послание|от|книга|кн|the\s+gospel\s+of|gospel\s+of|the\s+book\s+of|book\s+of|epistle\s+to\s+the|epistle\s+to|the)\s+/;
export const bookKey = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[ʻʼ'’`‘]/g, '').replace(/\./g, ' ').replace(/\s+/g, ' ').trim().replace(PREFIX, '').replace(/[^\p{L}]/gu, '');

// Указатель: «номер|ключ» → { code, lang } (повтор одного ключа у одной книги в разных языках — один раз, первым языком)
export const NAMES = new Map();
RAW.forEach(([code, num, lang, names]) => names.split('|').forEach((n) => { const k = num + '|' + bookKey(n); if (!NAMES.has(k)) NAMES.set(k, { code, lang }); }));
// Для проверки (тесты): ключи, указывающие на разные книги — должно быть пусто
export function nameClashes() {
  const seen = new Map(), out = [];
  RAW.forEach(([code, num, , names]) => names.split('|').forEach((n) => { const k = num + '|' + bookKey(n), was = seen.get(k); if (was && was !== code) out.push(k + ': ' + was + '/' + code); seen.set(k, was || code); }));
  return out;
}

// Книга по названию: точное совпадение, иначе однозначное начало названия (не короче двух букв). → { code, lang } | null
export function findBook(num, name) {
  const k = bookKey(name);
  if (!k) return null;
  const hit = NAMES.get(num + '|' + k);
  if (hit) return hit;
  if (k.length < 2) return null;
  let found = null;
  for (const [key, v] of NAMES) {
    const [n, nk] = key.split('|');
    if (+n !== num || !nk.startsWith(k)) continue;
    if (found && found.code !== v.code) return null; // начало подходит к разным книгам — не угадываем
    found ||= v;
  }
  return found;
}

const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4 };
// «1», «1-е», «1-я», «I», «II», «1st» перед названием
const REF = /^\s*(?:([1-4])\s*(?:-?\s*(?:е|я|ое|ая|й|ий|st|nd|rd|th)(?=[\s.]))?\s*|(i{1,3}|iv)[\s.]+)?([\p{L}ʻʼ'’`‘][\p{L}ʻʼ'’`‘.\s]*?)\.?\s*(\d{1,3})(?:\s*(?:[:,]|\.(?=\s*\d))\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?|\s*[-–—]\s*(\d{1,3}))?\s*$/iu;

// Ссылка → { code, ch, ch2, v1, v2, lang ('ru'|'en'|'uz'), numbering ('ru'|'en') } или null.
// Номера глав — в нумерации языка названия (русские и узбекские — синодальная, английские — западная).
// Книга из одной главы с одним числом — это стих («Иуд 3», «Jude 3»). Глава вне книги — null.
export function parseRef(input) {
  const s = String(input || '').replace(/ /g, ' ').trim();
  if (!s || s.length > 60) return null;
  const m = REF.exec(s);
  if (!m) return null;
  const num = m[1] ? +m[1] : m[2] ? ROMAN[m[2].toLowerCase()] : 0;
  const b = findBook(num, m[3]);
  if (!b) return null;
  const book = bookOf(b.code);
  let ch = +m[4], v1 = m[5] ? +m[5] : 0, v2 = m[6] ? +m[6] : 0, ch2 = m[7] ? +m[7] : 0;
  if (book.chapters === 1 && !v1 && ch > 1 && !ch2) { v1 = ch; ch = 1; }
  if (ch < 1 || ch > book.chapters) return null;
  if (ch2 && (ch2 <= ch || ch2 > book.chapters)) ch2 = 0;
  if (v2 && v2 <= v1) v2 = 0;
  if (m[5] && !v1) return null; // «Ин 3:0»
  return { code: b.code, ch, ch2, v1, v2, lang: b.lang, numbering: b.lang === 'en' ? 'en' : 'ru' };
}

/* ---------- нумерация перевода ---------- */
// Языки, где Псалтирь по традиции нумеруется по Септуагинте (синодальная). Модуль может сказать сам (info.russian_numbering)
const RU_LANGS = new Set(['ru', 'uk', 'be', 'uz', 'kk', 'ky', 'tg', 'tt', 'cu', 'ba', 'cv', 'sah', 'os']);
// Нумерация перевода: P.numbering ('ru'|'en' — из модуля или встроенного) или по языку; неизвестно — 'en'
export function numberingFor(P) {
  if (P && (P.numbering === 'ru' || P.numbering === 'en')) return P.numbering;
  const l = String((P && P.lang) || '').toLowerCase().split(/[-_]/)[0];
  return RU_LANGS.has(l) ? 'ru' : 'en';
}

/* ---------- Псалмы: синодальная ↔ западная ---------- */
// Надписание — отдельный стих (или два) в еврейском счёте и в синодальном переводе, у английских переводов стиха нет.
// Номера — по западному счёту. Пс 9 (Ps 9) — учтён отдельно (разделённый псалом).
const T1 = new Set([3, 4, 5, 6, 7, 8, 12, 13, 18, 19, 20, 21, 22, 30, 31, 34, 36, 38, 39, 40, 41, 42, 44, 45, 46, 47, 48, 49, 53, 55, 56, 57, 58, 59, 61, 62, 63, 64, 65, 67, 68, 69, 70, 75, 76, 77, 80, 81, 83, 84, 85, 88, 89, 92, 102, 108, 140, 142]);
const T2 = new Set([51, 52, 54, 60]);
// Ps 13: в еврейском счёте последние два стиха — один (6 = 5–6), число стихов одинаковое, но надписание есть
const KEEP_TITLE = new Set([13]);
// Число стихов в Псалмах по западному счёту (KJV/WEB) — когда у перевода надписание слито с первым стихом (у встроенного
// Синодального так Пс 141 = Ps 142), сдвиг считается по числу стихов
export const EN_PS = [6, 12, 8, 8, 12, 10, 17, 9, 20, 18, 7, 8, 6, 7, 5, 11, 15, 50, 14, 9, 13, 31, 6, 10, 22, 12, 14, 9, 11, 12, 24, 11, 22, 22, 28, 12, 40, 22, 13, 17, 13, 11, 5, 26, 17, 11, 9, 14, 20, 23, 19, 9, 6, 7, 23, 13, 11, 11, 17, 12, 8, 12, 11, 10, 13, 20, 7, 35, 36, 5, 24, 20, 28, 23, 10, 12, 20, 72, 13, 19, 16, 8, 18, 12, 13, 17, 7, 18, 52, 17, 16, 15, 5, 23, 11, 13, 12, 9, 9, 5, 8, 28, 22, 35, 45, 48, 43, 13, 31, 7, 10, 10, 9, 8, 18, 19, 2, 29, 176, 7, 8, 9, 4, 8, 5, 6, 5, 6, 8, 8, 3, 18, 3, 3, 21, 26, 9, 8, 24, 13, 10, 7, 12, 15, 21, 10, 20, 14, 9, 6];

// Сколько стихов-надписаний у синодального псалма перед первым стихом западного (en — номер по западному счёту).
// nRu, nEn — число стихов этих глав, если известно: надписание, слитое с первым стихом, — сдвига нет
export function titleShift(en, nRu, nEn) {
  const t = T2.has(en) ? 2 : T1.has(en) ? 1 : 0;
  if (!t || KEEP_TITLE.has(en) || !nRu) return t;
  const d = nRu - (nEn || EN_PS[en - 1]);
  return d >= 0 && d < t ? d : t;
}

// Глава синодальная → западная (без стихов): разделённые — первая часть
export function psRuToEnCh(ch) { return ch <= 8 ? ch : ch === 9 ? 9 : ch <= 112 ? ch + 1 : ch === 113 ? 114 : ch <= 115 ? 116 : ch <= 145 ? ch + 1 : ch <= 147 ? 147 : ch; }
export function psEnToRuCh(ch) { return ch <= 8 ? ch : ch <= 10 ? 9 : ch <= 113 ? ch - 1 : ch <= 115 ? 113 : ch === 116 ? 114 : ch <= 146 ? ch - 1 : ch === 147 ? 146 : ch; }

// Стих синодальной Псалтири → западный { ch, v }; надписание без пары — null. n — { ru, en }: число стихов (если известно)
export function psRuToEn(ch, v, n = {}) {
  if (ch === 9) return v <= 21 ? (v - 1 >= 1 ? { ch: 9, v: v - 1 } : null) : { ch: 10, v: v - 21 };
  if (ch === 113) return v <= 8 ? { ch: 114, v } : { ch: 115, v: v - 8 };
  if (ch === 114) return { ch: 116, v };
  if (ch === 115) return { ch: 116, v: v + 9 };
  if (ch === 146) return { ch: 147, v };
  if (ch === 147) return { ch: 147, v: v + 11 };
  const en = psRuToEnCh(ch), t = titleShift(en, n.ru, n.en);
  return v - t >= 1 ? { ch: en, v: v - t } : null;
}
// Стих западной Псалтири → синодальный { ch, v }
export function psEnToRu(ch, v, n = {}) {
  if (ch === 9) return { ch: 9, v: v + 1 };
  if (ch === 10) return { ch: 9, v: v + 21 };
  if (ch === 114) return { ch: 113, v };
  if (ch === 115) return { ch: 113, v: v + 8 };
  if (ch === 116) return v <= 9 ? { ch: 114, v } : { ch: 115, v: v - 9 };
  if (ch === 147) return v <= 11 ? { ch: 146, v } : { ch: 147, v: v - 11 };
  return { ch: psEnToRuCh(ch), v: v + titleShift(ch, n.ru, n.en) };
}

// Есть ли в справочной таблице записи этой книги в этом направлении (иначе — встроенное правило для Псалмов)
const hasBook = new WeakMap();
function tableHas(table, from, code) {
  if (!table) return false;
  let s = hasBook.get(table);
  if (!s) { s = new Set(); ['E2R', 'R2E'].forEach((d) => (table[d] || new Map()).forEach((_, k) => s.add(d + k.split('|')[0]))); hasBook.set(table, s); }
  return s.has((from === 'en' ? 'E2R' : 'R2E') + NUM_OF[code]);
}

// Место из нумерации from в нумерацию to ('ru'|'en'): справочная таблица MyBible, если в ней есть эта книга; иначе
// для Псалмов — встроенное правило; остальные книги — то же место. Стиха нет в другой нумерации — null.
// n — { ru, en }: число стихов глав (уточняет сдвиг надписаний), необязательно
export function mapRef(from, to, code, ch, v, { table = null, n = {} } = {}) {
  if (!from || !to || from === to) return { ch, v };
  if (tableHas(table, from, code)) return convertRef(table, from, to, code, ch, v);
  if (code !== 'PSA') return { ch, v };
  return from === 'ru' ? psRuToEn(ch, v, n) : psEnToRu(ch, v, n);
}
// Начало главы в другой нумерации: { ch, v } — v > 1, если глава начинается внутри другой (Ps 10 → Пс 9:22), иначе 0
export function mapChapter(from, to, code, ch, { table = null } = {}) {
  if (!from || !to || from === to || (code !== 'PSA' && !tableHas(table, from, code))) return { ch, v: 0 };
  if (tableHas(table, from, code)) { const r = convertRef(table, from, to, code, ch, 1) || convertRef(table, from, to, code, ch, 2); return r ? { ch: r.ch, v: r.v > 2 ? r.v : 0 } : { ch, v: 0 }; }
  if (from === 'en') { const r = psEnToRu(ch, 1); return { ch: r.ch, v: [10, 115, 116].includes(ch) && r.v > 2 ? r.v : 0 }; }
  const r = psRuToEn(ch, ch === 9 ? 2 : 1) || { ch: psRuToEnCh(ch), v: 1 };
  return { ch: r.ch, v: [115, 147].includes(ch) ? r.v : 0 };
}

/* ---------- параллельное чтение ---------- */
// Строки «стих A — стихи B» для главы ch перевода A. nA — стихов в главе A (или список номеров стихов A); ab(v) → { ch, v } | null — место стиха A в нумерации B;
// ba(ch, v) → { ch, v } | null — обратно; bCounts — { глава B: стихов }. Стих B, на который не попал ни один стих A
// (в B стих разделён иначе), — пристраивается к строке ближайшего предыдущего стиха той же главы B, если он относится к главе ch A.
// → [{ v, b: [{ ch, v }] }]
const listOf = (nA) => (Array.isArray(nA) ? nA : Array.from({ length: Math.max(0, nA | 0) }, (_, i) => i + 1));
export function pairRows(ch, nA, ab, ba, bCounts) {
  const rows = [];
  const used = new Map(); // «гл:ст» B → индекс строки
  for (const v of listOf(nA)) {
    const r = { v, b: [] }, loc = ab(v);
    if (loc && bCounts[loc.ch] && loc.v >= 1 && loc.v <= bCounts[loc.ch] && !used.has(loc.ch + ':' + loc.v)) { r.b.push({ ch: loc.ch, v: loc.v }); used.set(loc.ch + ':' + loc.v, rows.length); }
    rows.push(r);
  }
  if (!rows.length) return rows;
  Object.keys(bCounts).map(Number).sort((x, y) => x - y).forEach((bc) => {
    for (let u = 1; u <= bCounts[bc]; u++) {
      if (used.has(bc + ':' + u)) continue;
      const back = ba(bc, u);
      if (!back || back.ch !== ch) continue; // стих другой главы A (Ps 116:10 при Пс 114)
      let at = -1;
      for (let w = u - 1; w >= 1 && at < 0; w--) if (used.has(bc + ':' + w)) at = used.get(bc + ':' + w);
      if (at < 0) { const nx = [...used.entries()].filter(([k]) => k.startsWith(bc + ':')).map(([, i]) => i); at = nx.length ? Math.min(...nx) : rows.length - 1; }
      rows[at].b.push({ ch: bc, v: u });
      used.set(bc + ':' + u, at);
    }
  });
  rows.forEach((r) => r.b.sort((x, y) => x.ch - y.ch || x.v - y.v));
  return rows;
}

// Главы B, нужные для главы ch перевода A (обычно одна; Пс 9 → Ps 9 и 10)
export function chaptersFor(ch, nA, ab) {
  const s = new Set();
  for (const v of listOf(nA)) { const l = ab(v); if (l) s.add(l.ch); }
  if (!s.size) s.add(ch);
  return [...s].sort((x, y) => x - y);
}

// Подпись ссылки «Пс 22:1–3» по книге и номерам (сокращение — из перевода или синодальное)
export const refLabel = (abbr, r) => abbr + ' ' + r.ch + (r.v1 ? ':' + r.v1 + (r.v2 ? '–' + r.v2 : '') : r.ch2 ? '–' + r.ch2 : '');
