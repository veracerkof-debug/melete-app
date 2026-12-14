// Библиотека песен: разделы списка (А–Я или по тегам), полоса букв, цвета края карточки, вид списка.
// Чистые функции без DOM — их проверяют юнит-тесты (tests/songgroups.test.js); показ — screens/songs.js, жесты полосы — screens/songrail.js.
const tagOf = (L, id) => L.tags.find((x) => x.id === id); // без импорта library.js: тот берёт отсюда порядок названий

export const NUM_KEY = '#', LAT_KEY = 'A–Z', NONE_KEY = '_none';
export const RU_LETTERS = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЭЮЯ'.split('');
const CYR_FOLD = { Ё: 'Е', Й: 'И', Қ: 'К', Ғ: 'Г', Ҳ: 'Х', Ў: 'У' }; // узбекская кириллица и «Ё/Й» — к близкой букве полосы
const RU_SET = new Set(RU_LETTERS);

// Ключ раздела по названию: русская буква, «A–Z» для латиницы (в конец), «#» для цифр и всего остального
export function letterOf(title) {
  const m = /[\p{L}\p{N}]/u.exec(String(title || ''));
  if (!m) return NUM_KEY;
  const ch = m[0].toUpperCase();
  if (/\p{N}/u.test(ch)) return NUM_KEY;
  if (CYR_FOLD[ch]) return CYR_FOLD[ch];
  if (RU_SET.has(ch)) return ch;
  const base = ch.normalize('NFD')[0];
  if (/[A-Z]/.test(base)) return LAT_KEY;
  if (CYR_FOLD[base]) return CYR_FOLD[base];
  return RU_SET.has(base) ? base : NUM_KEY;
}
const rank = (k) => (k === NUM_KEY ? 0 : k === LAT_KEY ? 2 : 1);

// Порядок названий: цифры и прочее, затем кириллица, латиница — в конце
export const titleCmp = (locale) => (a, b) => {
  const ka = letterOf(a.title), kb = letterOf(b.title);
  return rank(ka) - rank(kb) || String(a.title).localeCompare(String(b.title), locale);
};

// Полоса букв: «#» (если есть), 29 русских, «A–Z» в конце
export const alphaRail = () => [NUM_KEY, ...RU_LETTERS, LAT_KEY];

// Первый известный тег песни (раздел в виде «по тегам»)
export const firstTag = (L, s) => { for (const id of s.tags || []) { const x = tagOf(L, id); if (x) return x; } return null; };

// Цвета края карточки: по цвету на тег (не больше трёх); без тега — нейтральный
export const edgeColors = (L, s) => {
  const c = (s.tags || []).map((id) => tagOf(L, id)).filter(Boolean).slice(0, 3).map((x) => x.color);
  return c.length ? c : ['var(--l3)'];
};

// list — [{ s, st }] (как у listSongs); mode 'az' | 'tags'.
// → { groups: [{ key, title, color, items }], rail: [{ key, label, color, has }] }
export function songGroups(list, mode, L, locale = 'ru') {
  const cmp = titleCmp(locale), sorted = list.slice().sort((a, b) => cmp(a.s, b.s));
  if (mode === 'tags') {
    const by = new Map();
    for (const x of sorted) { const g = firstTag(L, x.s), k = g ? g.id : NONE_KEY; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
    const groups = [];
    for (const g of L.tags) if (by.has(g.id)) groups.push({ key: g.id, title: g.name, color: g.color, items: by.get(g.id) });
    if (by.has(NONE_KEY)) groups.push({ key: NONE_KEY, title: '', color: '', items: by.get(NONE_KEY) });
    return { groups, rail: groups.map((g) => ({ key: g.key, label: g.key === NONE_KEY ? '·' : Array.from(g.title).slice(0, 2).join(''), title: g.title, color: g.color || '', has: true })) };
  }
  const by = new Map();
  for (const x of sorted) { const k = letterOf(x.s.title); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  const groups = [...by.keys()].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0)).map((k) => ({ key: k, title: k, color: '', items: by.get(k) }));
  return { groups, rail: alphaRail().filter((k) => k !== NUM_KEY || by.has(NUM_KEY)).map((k) => ({ key: k, label: k, color: '', has: by.has(k) })) };
}

// Ближайший раздел, который есть, к позиции пальца на полосе (frac 0…1); null — разделов нет
export function nearestKey(rail, frac) {
  if (!rail.length) return null;
  const i = Math.max(0, Math.min(rail.length - 1, Math.floor(frac * rail.length)));
  for (let d = 0; d < rail.length; d++) for (const j of [i - d, i + d]) if (j >= 0 && j < rail.length && rail[j].has) return rail[j].key;
  return null;
}

// Вид списка (settings.songsView): группировка и что показывать в строке; запоминается
export const VIEW_DEF = { mode: 'az', bars: true, key: true, min: false };
export function songsView(settings) {
  const v = (settings && settings.songsView) || {};
  return { mode: v.mode === 'tags' ? 'tags' : 'az', bars: v.bars !== false, key: v.key !== false, min: v.min === true };
}
export function setSongsView(store, patch) {
  const st = store.state.settings;
  st.songsView = { ...songsView(st), ...patch };
  store.settingsChanged();
}
