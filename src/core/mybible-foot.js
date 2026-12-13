// Сноски MyBible — чистые функции без DOM и базы (13.12.2026): что считать меткой, что — текстом сноски внутри стиха,
// как подобрать таблицу заметок внутри самого модуля и в каком порядке искать содержимое сноски.
// Порядок поиска: (а) текст внутри стиха (<f>[1] текст</f>) → (б) таблицы самого модуля (footnotes, notes, commentaries)
// → (в) внешний модуль сносок к переводу (*.commentaries.SQLite3 с is_footnotes) → иначе «нет текста этой сноски».
// Ничего не скачивается: только то, что лежит на устройстве. Разбор терпимый: незакрытые и вложенные теги не роняют.

const unesc = (s) => String(s).replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

// Метка без скобок и пробелов — для сравнения: «[146]», «146», « [ 146 ] » — одна и та же
export const normMarker = (m) => String(m ?? '').replace(/[\s[\]()]/g, '').toLowerCase();

// Тело <f>…</f> → { marker, text }: метка и (если есть) текст сноски. «[1]» — только метка; «[1] Иначе: …» — метка и текст;
// «Или: …» без метки — текст с меткой «*». Метка — «[…]» до 8 знаков, звёздочки и кресты, число целиком.
export function splitFootBody(body) {
  const b = unesc(String(body ?? '')).trim();
  if (!b) return { marker: '', text: '' };
  const m = /^(\[[^\]\s]{1,8}\]|[*†‡§]+)\s*([\s\S]*)$/.exec(b);
  if (m) return { marker: m[1], text: m[2].trim() };
  if (/^\d{1,4}[.)]?$/.test(b) || b.length <= 3) return { marker: b, text: '' };
  return { marker: '*', text: b };
}

// Теги, которые не нужны в тексте сноски: номера Стронга и морфология (остальные — <i>, <x> и т. п. — разберёт sanitizeHTML)
const stripNoise = (s) => String(s).replace(/<(S|m)>[\s\S]*?<\/\1>/gi, '').replace(/<\/?(J|t)>/gi, '').replace(/<(br|pb)\s*\/?>/gi, '<br>');

// Содержимое <f> как есть (с вложенными тегами) → { marker, text }: без Стронга и морфологии, оставлены только <i>, <b>, <em>, <x>
export const splitFootInner = (inner) => {
  const s = splitFootBody(stripNoise(String(inner ?? '')).replace(/<[^>]*>/g, (x) => (/^<\/?(i|b|em|x|br)\b/i.test(x) ? x : '')));
  return { marker: s.marker, text: s.text };
};

// Все сноски со своим текстом, встроенные в стих: [{ marker, text }] (метки без текста — не входят)
export function embeddedFootnotes(raw) {
  const out = [];
  try {
    const re = /<f>([\s\S]*?)<\/f>/gi;
    let m;
    while ((m = re.exec(String(raw || '')))) {
      const s = splitFootInner(m[1]);
      if (s.text) out.push(s);
    }
  } catch { /* разметка чужая: что не разобрали — пропускаем */ }
  return out;
}

// Таблицы с заметками внутри самого модуля: подбор колонок. cols — имена колонок таблицы (любой регистр).
// → { book, chapter, verse, verseTo, text, marker } (имена колонок; marker/verseTo может не быть) или null, если таблица не подходит
const COL = {
  book: ['book_number', 'book', 'book_id'],
  chapter: ['chapter', 'chapter_number', 'chapter_number_from', 'chapter_id'],
  verse: ['verse', 'verse_number', 'verse_number_from', 'verse_id', 'verse_from'],
  verseTo: ['verse_number_to', 'verse_to', 'verse_end'],
  text: ['text', 'note', 'footnote', 'content', 'comment', 'data'],
  marker: ['marker', 'label', 'mark', 'note_marker', 'footnote_marker'],
};
export const NOTE_TABLES = ['footnotes', 'notes', 'commentaries'];
export function pickNoteSchema(cols) {
  const have = new Map((cols || []).map((c) => [String(c).toLowerCase(), String(c)]));
  const pick = (k) => { const n = COL[k].find((c) => have.has(c)); return n ? have.get(n) : null; };
  const s = { book: pick('book'), chapter: pick('chapter'), verse: pick('verse'), verseTo: pick('verseTo'), text: pick('text'), marker: pick('marker') };
  return s.book && s.chapter && s.verse && s.text ? s : null;
}
const q = (c) => '"' + String(c).replace(/"/g, '""') + '"'; // имя колонки — из PRAGMA, но на всякий случай в кавычках
// SQL выборки заметок к стиху по схеме: параметры [книга, глава, стих]
export function noteSQL(table, s) {
  const to = s.verseTo ? ' OR (' + q(s.verse) + ' <= ? AND COALESCE(' + q(s.verseTo) + ', ' + q(s.verse) + ') >= ?)' : '';
  return 'SELECT ' + (s.marker ? q(s.marker) : "''") + ' AS mk, ' + q(s.text) + ' AS tx FROM ' + q(table) + ' WHERE ' + q(s.book) + ' = ? AND ' + q(s.chapter) + ' = ? AND (' + q(s.verse) + ' = ?' + to + ')' +
    ' LIMIT 40';
}
export const noteArgs = (s, book, ch, v) => (s.verseTo ? [book, ch, v, v, v] : [book, ch, v]);

// Записи [{ marker, text }] → подходящие метке: сначала с той же меткой, иначе записи без метки (одна сноска к стиху)
export function byMarker(list, marker) {
  const l = (list || []).filter((r) => r && String(r.text ?? '').trim());
  const k = normMarker(marker), exact = l.filter((r) => r.marker && normMarker(r.marker) === k);
  return exact.length ? exact : l.filter((r) => !r.marker);
}

// Порядок поиска. src — { embedded, own, external }: каждая — функция, возвращающая [{ marker, text }] (вызывается, только
// если раньше не нашлось). Ошибка источника не роняет поиск: onWarn(источник, ошибка) и дальше.
// → { source: 'embedded' | 'own' | 'external' | null, items }
export function findFootnote(marker, src, onWarn = () => {}) {
  for (const name of ['embedded', 'own', 'external']) {
    if (typeof src[name] !== 'function') continue;
    try {
      const items = byMarker(src[name](), marker);
      if (items.length) return { source: name, items };
    } catch (e) { onWarn(name, e); }
  }
  return { source: null, items: [] };
}
