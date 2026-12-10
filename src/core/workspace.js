import { MERGE } from './mergemap.js';
// Рабочее пространство сессии: раскладка окон и что в каком окне. Логика без DOM.
// Раскладка: 'F' — весь экран, иначе две буквы — верхняя и нижняя половины: H — половина, Q — две четверти,
// S — две полосы. В окне — инструмент; метроном, тюнер, пианино и пэды — каждый в своём окне
// (в старых версиях метроном с тюнером и пианино с пэдами делили окно — группы rhythm и keys).
// Хранится на устройстве: tools.wsMap[ключ сессии] — { layout, panes, focus, sub, ratio, rt, rb }.
// Перенесено из legacy/practice.html (LMAP, lsizes, lpos, WS, wsFix, halves, setLayout, closePane, addPane, dropTool, sizeOf).

export const LMAP = { L1: 'F', L2: 'HH', L12: 'HQ', L21: 'QH', L4: 'QQ' };
// С 29.11.2026 раскладок две: весь экран и два окна (DECISIONS «Экран занятия»). «Большое и полоска» — те же два окна с границей
// на месте полоски (snapFracs); четверти и полосы из прежних версий приводятся к двум окнам (normLayout)
export const LAYOUTS = ['F', 'HH'];
export const DEFAULT_PANES = ['metro', 'tuner', 'piano', 'drone', 'theory', 'audio', 'notes'];
export const START_PANES = ['notes', 'metro', 'audio'];
// Окна старых версий прототипа
const LEGACY = { circle: 'theory', scales: 'theory' };
// Бывшие общие окна: в окне остаётся тот инструмент, что был в нём открыт; второй получает своё окно
const SPLIT = { rhythm: 'metro', keys: 'piano' };
const clone = (o) => JSON.parse(JSON.stringify(o));

export function lsizes(l) {
  if (LMAP[l]) l = LMAP[l];
  if (l === 'F') return ['full'];
  const m = { H: ['half'], Q: ['quarter', 'quarter'], S: ['strip', 'strip'] };
  return m[l[0]].concat(m[l[1]]);
}

// Положение окон в сетке 4×2 (для схем в шторке «Расположение»)
export function lpos(l) {
  if (LMAP[l]) l = LMAP[l];
  if (l === 'F') return ['1/1/5/3'];
  const p = [];
  [[0, l[0]], [2, l[1]]].forEach(([r, k]) => {
    if (k === 'H') p.push(r + 1 + '/1/' + (r + 3) + '/3');
    else if (k === 'Q') { p.push(r + 1 + '/1/' + (r + 3) + '/2'); p.push(r + 1 + '/2/' + (r + 3) + '/3'); }
    else { p.push(r + 1 + '/1/' + (r + 2) + '/3'); p.push(r + 2 + '/1/' + (r + 3) + '/3'); }
  });
  return p;
}

export const wsKey = (a) => (!a ? 'free' : a.type === 'song' ? 'song:' + a.songId : a.type === 'tool' ? 'tool:' + a.tool : 'free');

// Раскладка для сессии a; новая берётся из свободной практики. desk — компьютер (ui/desk.js): первая раскладка —
// два окна рядом, метроном и табы с нотами (на большом экране одно окно на всю ширину пустует)
// Что открыть при входе в песню (слова автора 05.12 и 10.12.2026): текст — приоритетный и один, на весь экран; метроном — в одно нажатие, а не «на всякий случай».
// mode: auto (текст и аккорды, табы — ноты; нет текста, но есть запись — медиатека; иначе тоже ноты — текст можно добавить сразу), notes, audio, metro,
// both (как раньше: ноты и метроном в двух окнах). has — { media, text, tabs, bpm }. null — раскладка по умолчанию (HH: ноты, метроном, записи) — только для 'both'
export const SONG_OPEN = ['auto', 'notes', 'audio', 'metro', 'both'];
export function songStart(mode, has = {}) {
  const m = SONG_OPEN.includes(mode) ? mode : 'auto';
  if (m === 'both') return null;
  const one = (id) => ({ layout: 'F', ratio: 0.6, panes: [id].concat(START_PANES.concat(DEFAULT_PANES).filter((x, i, a) => x !== id && a.indexOf(x) === i)), focus: 0 });
  if (m !== 'auto') return one(m);
  if (has.text || has.tabs) return one('notes');
  if (has.media) return one('audio');
  return one('notes');
}

export function getWS(device, a, { desk = false, start = null } = {}) {
  device.wsMap ??= {};
  const k = wsKey(a);
  let w = device.wsMap[k];
  if (!w) {
    if (k.startsWith('tool:')) w = { layout: 'F', panes: [a.tool], focus: 0 };
    else {
      // занятие с песней всегда открывается с набором (слово автора 02.12.2026): материалы — текст и аккорды — и метроном в двух окнах, медиатека рядом
      // (в ленте и третьей в списке); раскладка свободной практики к песням не переносится. Свободная практика и прочее — своя раскладка человека, если была
      const base = k.startsWith('song:') ? null : device.wsMap.free || device.ws;
      w = start && k.startsWith('song:') ? clone(start) : base ? clone(base) : { layout: 'HH', ratio: 0.6, panes: START_PANES.concat(DEFAULT_PANES.filter((x) => !START_PANES.includes(x))), focus: 0 };
    }
    device.wsMap[k] = w;
  }
  if (LMAP[w.layout]) w.layout = LMAP[w.layout];
  normLayout(w);
  if (!w.sub) w.sub = {};
  if (!w.ratio) w.ratio = 0.5;
  return w;
}

// Минимальный размер окна инструмента (слово автора 14.11.2026: в слишком малое окно инструмент не пускаем).
// Порядок: полоса < четверть < половина < весь экран; minOf(id) — meta.minSize инструмента, нет — любой размер
const RANK = { strip: 0, quarter: 1, half: 2, full: 3 };
export const fits = (min, slot) => (RANK[min] ?? 0) <= RANK[slot];
// Окна, где инструмент меньше допустимого
export function tooSmall(w, minOf) {
  return lsizes(w.layout).map((s, i) => (fits(minOf(w.panes[i]), s) ? -1 : i)).filter((i) => i >= 0);
}
// Расставить инструменты по окнам так, чтобы каждому хватало места: слишком большой меняется местами с тем, кому
// это окно подходит (сначала с видимым — на ближайшее достаточное окно, потом со скрытым). false — не вышло, раскладка не меняется
export function settle(w, minOf) {
  const sz = lsizes(w.layout), n = sz.length, snap = w.panes.slice(), f0 = w.focus;
  for (let g = 0; g < 8; g++) {
    const bad = tooSmall(w, minOf);
    if (!bad.length) return true;
    const i = bad[0], mi = minOf(w.panes[i]);
    let j = -1;
    for (let k = 0; k < n; k++) if (k !== i && fits(minOf(w.panes[k]), sz[i]) && fits(mi, sz[k]) && (j < 0 || RANK[sz[k]] < RANK[sz[j]])) j = k;
    if (j < 0) for (let k = n; k < w.panes.length; k++) if (fits(minOf(w.panes[k]), sz[i])) { j = k; break; }
    if (j < 0) { w.panes = snap; w.focus = f0; return false; }
    swapPanes(w, i, j);
    if (w.focus === i && j < n) w.focus = j;
  }
  w.panes = snap; w.focus = f0;
  return false;
}

// Окна — только включённые инструменты (all), без повторов; не хватает — добавить
export function fixWS(w, all, a, minOf = null) {
  const grp = (x) => { const g = MERGE[x]; if (!g) return x; (w.sub ||= {})[g] = x; return g; }; // отдел объединённого инструмента → группа с этим отделом
  if (a && a.type === 'tool') { w.layout = 'F'; w.panes = [grp(a.tool)]; w.focus = 0; return w; }
  normLayout(w);
  w.panes = w.panes.map((x) => grp(SPLIT[x] ? (w.sub && w.sub[x]) || SPLIT[x] : LEGACY[x] || x)).filter((x, i, arr) => all.includes(x) && arr.indexOf(x) === i);
  all.forEach((x) => { if (!w.panes.includes(x)) w.panes.push(x); });
  const n = lsizes(w.layout).length;
  while (w.panes.length < n) w.panes.push(all[0]);
  if (w.focus >= n) w.focus = 0;
  // сохранённая раскладка со слишком малым окном (старая версия, другой инструмент): переставить, иначе — весь экран
  if (minOf && !settle(w, minOf)) {
    const sz = lsizes(w.layout), big = w.panes.slice(0, n).sort((x, y) => (RANK[minOf(y)] ?? 0) - (RANK[minOf(x)] ?? 0))[0];
    if (sz.length > 1) setLayout(w, 'F', [big]);
  }
  return w;
}

export const visible = (w) => w.panes.slice(0, lsizes(w.layout).length);

export function halves(w) {
  if (w.layout === 'F') return null;
  const tc = w.layout[0] === 'H' ? 1 : 2, bc = w.layout[1] === 'H' ? 1 : 2;
  return { t: w.layout[0], b: w.layout[1], tc, top: w.panes.slice(0, tc), bot: w.panes.slice(tc, tc + bc), rest: w.panes.slice(tc + bc) };
}

// Старая раскладка (четверти, полосы, три-четыре окна) → два окна: первое окно верхней половины и первое нижней;
// остальные инструменты остаются в списке, их место в «Ещё»
export function normLayout(w) {
  if (LAYOUTS.includes(w.layout)) return w;
  const H = typeof w.layout === 'string' && w.layout.length === 2 ? halves(w) : null;
  if (!H) { w.layout = 'F'; return w; }
  const vis = [H.top[0], H.bot[0]].filter((x) => x !== undefined);
  w.panes = vis.concat(w.panes.filter((x) => !vis.includes(x)));
  w.layout = vis.length > 1 ? 'HH' : 'F';
  w.focus = 0;
  delete w.rt; delete w.rb;
  return w;
}

// Высота полоски инструмента, px (макет 29.11.2026): метроном, диктофон, плеер и таймер — тонкая; дрону нужны клавиши
const STRIP_H = { metro: 84, voice: 84, audio: 84, timer: 84, tuner: 100, looper: 110, drone: 130 };
export const stripH = (id) => STRIP_H[id] || 100;

// Места границы между двумя окнами (доля высоты верхнего): пополам; полоска снизу, если нижний инструмент так умеет;
// полоска сверху — если верхний. total — высота рабочего пространства, px. Остальных мест нет (слово автора 29.11.2026)
export function snapFracs(w, total, minOf = () => null) {
  const out = [0.5];
  if (w.layout !== 'HH' || !total) return out;
  const [top, bot] = [w.panes[0], w.panes[1]];
  if (fits(minOf(bot), 'strip')) out.push(Math.max(0.5, 1 - stripH(bot) / total));
  if (fits(minOf(top), 'strip')) out.push(Math.min(0.5, stripH(top) / total));
  return out.sort((a, b) => a - b);
}
export const snapTo = (fracs, f) => fracs.reduce((best, x) => (Math.abs(x - f) < Math.abs(best - f) ? x : best), fracs[0]);

export function setLayout(w, layout, vis) {
  const rest = w.panes.filter((x) => !vis.includes(x));
  w.layout = layout;
  w.panes = vis.concat(rest);
  if (w.focus >= vis.length) w.focus = 0;
}

// Закрыть окно i: соседнее занимает место
export function closePane(w, i) {
  const H = halves(w);
  if (!H) return;
  const isTop = i < H.tc, arr = isTop ? H.top : H.bot, other = isTop ? H.bot : H.top;
  if (arr.length === 2) {
    const keep = arr.filter((_, k) => k !== (isTop ? i : i - H.tc));
    if (isTop) setLayout(w, 'H' + H.b, keep.concat(H.bot));
    else setLayout(w, H.t + 'H', H.top.concat(keep));
  } else if (other.length === 1) setLayout(w, 'F', other);
  else setLayout(w, 'HH', other);
}

export function swapHalves(w) {
  const H = halves(w);
  if (H) setLayout(w, H.b + H.t, H.bot.concat(H.top));
}

// Поставить инструмент в окно в фокусе (если он уже на экране — окна меняются местами)
export function assign(w, id) {
  const i = w.focus, old = w.panes[i];
  if (old === id) return -1;
  const j = w.panes.indexOf(id);
  if (j >= 0) w.panes[j] = old;
  w.panes[i] = id;
  return i;
}

export function swapPanes(w, a, b) {
  [w.panes[a], w.panes[b]] = [w.panes[b], w.panes[a]];
}

// Бросить инструмент id на окно i в зону zone ('center' | 'top' | 'bottom' | 'left' | 'right').
// Возвращает индекс нового окна (для анимации) или -1
export function dropTool(w, id, i, zone) {
  const sz = lsizes(w.layout), vis = w.panes.slice(0, sz.length);
  if (vis.includes(id)) {
    const j = vis.indexOf(id);
    if (j === i) return -1;
    swapPanes(w, i, j);
    return i;
  }
  // Два окна: бросок на уже поделённый экран заменяет инструмент в окне; на весь экран — делит его надвое
  if (zone === 'center' || sz[i] !== 'full') { w.focus = i; return assign(w, id); }
  const first = zone === 'top' || zone === 'left', old = vis[0];
  setLayout(w, 'HH', first ? [id, old] : [old, id]);
  return first ? 0 : 1;
}

// Добавить окно снизу или справа от окна i — с первым инструментом, которого нет на экране.
// Возвращает индекс нового окна; null — все инструменты уже на экране
export function addPane(w, i, mode) {
  const vis = visible(w), nt = w.panes.find((x) => !vis.includes(x));
  if (!nt) return null;
  return dropTool(w, nt, i, mode);
}

// Сколько кнопок помещается в окне так, чтобы попасть пальцем и не перепутать (слово автора 14.11.2026): по площади.
// 1/8 экрана телефона — одна, четверть — одна-две, половина — несколько, больше — всё. Окно получает data-fit,
// инструмент по нему прячет лишнее (CSS: .pane[data-fit="1"] …)
// Площадь — не всё: низкая полоса во всю ширину (телефон на боку, 880×180) по площади «половина», а по высоте в ней
// помещается один ряд — короткая сторона ограничивает так же
export const fitOf = (w, h) => {
  const a = w * h, m = Math.min(w, h);
  let f = a < 50000 ? 1 : a < 120000 ? 2 : a < 200000 ? 4 : 9;
  if (m < 110) f = 1; else if (m < 210) f = Math.min(f, 2);
  return f;
};

// Размер окна по его пикселям (W×H — всё рабочее пространство)
export function sizeOf(layout, w, h, W, H) {
  if (!W || !w || !h) return null;
  if (layout === 'F') return 'full';
  if (h < 175) return 'strip';
  if (w >= W * 0.9 && h >= H * 0.66) return 'full';
  if (w < W * 0.66) return h >= H * 0.66 ? 'half' : 'quarter';
  return 'half';
}

// Перетаскивание границы: долю за пределами 10–90 % — закрыть половину; иначе 14–86 %
export const clampFrac = (f) => Math.max(0.14, Math.min(0.86, f));
