// Настройки ядра: цель недели, дни практики, тема, функции (вкл/выкл).
import { applySecStyle } from './secstyle.js';
import { setBare, setMascotGender } from '../i18n/index.js';
import { setMascotLook } from '../ui/mascot.js';
import { watchMarks } from '../ui/marks.js';
import { refractSupported, setRefractStrength, setRefractWish } from '../ui/liquidglass.js';
import { wallApply, wallStrip, effTheme } from './wallpaper.js';
import { studentAllows } from './student.js';
import { accentVars, paintTools, hueColor, ACCENT_HUE, forcedText, bgVars, SURFACES } from './palettes.js';

// Функции ядра, которые можно выключить (модули выключаются так же — по id); данные при этом сохраняются
export const CORE_FEATURES = ['streak', 'mastery', 'quote'];

// Режим «Только инструменты»: без учёта времени, статистики, званий, значков и уведомлений — только инструменты,
// песни и календарь. Уже записанные данные не удаляются и вернутся, если режим выключить
export const toolsOnly = (settings) => !!settings.toolsOnly;

// В режиме «Только инструменты» функции ядра (ударный режим, значок мастерства) выключены
// Модули церковного режима (settings.church) — видны только в нём
export const CHURCH_MODULES = ['bible', 'together'];
export const isOn = (settings, id) => !((settings.off || {})[id]) && !(settings.toolsOnly && CORE_FEATURES.includes(id)) && !(CHURCH_MODULES.includes(id) && !settings.church) && studentAllows(settings, id);

export function setFeature(store, id, on) {
  const st = store.state.settings, off = st.off || (st.off = {});
  if (on) delete off[id];
  else off[id] = true;
  store.settingsChanged();
}

export const GOAL_MIN = 30, GOAL_MAX = 3000;

export function changeGoal(store, deltaMin) {
  const st = store.state.settings;
  st.goalMin = Math.max(GOAL_MIN, Math.min(GOAL_MAX, st.goalMin + deltaMin));
  st.configured = true;
  store.settingsChanged();
}

export function toggleDay(store, i) {
  const st = store.state.settings;
  st.days[i] = st.days[i] ? 0 : 1;
  st.configured = true;
  store.settingsChanged();
}

export const THEMES = ['system', 'light', 'dark', 'paper', 'oled'];

// Палитра стала спокойнее: прежние яркие системные цвета → приглушённые (метки, категории, события календаря,
// сохранённые раньше). Один раз: все строки-цвета в данных, совпадающие с прежними, заменяются
export const CALM = {
  '#FF3B30': '#A75750', '#FF9500': '#9C7242', '#FFCC00': '#AE934D', '#34C759': '#5F8568', '#00C7BE': '#4A8681',
  '#30B0C7': '#548591', '#007AFF': '#567198', '#5856D6': '#646493', '#AF52DE': '#866B9D', '#FF2D55': '#A95E72',
  '#32ADE6': '#5988A7', '#FF9F0A': '#BC9361', '#FF453A': '#B96E65',
};
export function calmMigrate(state) {
  if (state.settings.calmColors) return false;
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (typeof v === 'string' && v.length === 7 && v[0] === '#') { const c = CALM[v.toUpperCase()]; if (c) o[k] = c; }
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(state);
  state.settings.calmColors = true;
  return true;
}

export const ACCENTS = [['orange', '#9C7242'], ['red', '#A75750'], ['pink', '#A95E72'], ['purple', '#866B9D'],
  ['indigo', '#646493'], ['blue', '#567198'], ['teal', '#4A8681'], ['green', '#5F8568'], ['graphite', '#8E8E93']];

// Тема и акцент на <html>. Приложение бесплатное: все темы и акценты доступны всем
// Стиль интерфейса «Минимал» (эксперимент): только чёрный, белый и оттенки серого; темы — светлая и тёмная,
// акцента нет («Бумага» показывается светлой, OLED — тёмной)
// 30.11.2026 (слово автора): «Минимал» убран у пользователей, код, стили и строки оставлены («docs/minimal-mode.md»); вернуть — MONO_AVAILABLE = true
export const MONO_AVAILABLE = false;
export const UI_STYLES = MONO_AVAILABLE ? ['default', 'mono'] : ['default'];
// У кого «Минимал» был включён — возвращается обычный вид (остальные настройки не трогаются)
export const dropMono = (settings) => { if (!MONO_AVAILABLE && settings && settings.uiStyle === 'mono') settings.uiStyle = 'default'; return settings; };
export const isMono = (settings) => MONO_AVAILABLE && settings.uiStyle === 'mono';
// Маскот: 'm' — Мелетий (по умолчанию), 'f' — Мелета, 'none' — без маскота
export const mascotOf = (settings) => (['m', 'f', 'none'].includes(settings && settings.mascot) ? settings.mascot : 'm');

/* ---------- масштаб интерфейса ---------- */
// Размер всех элементов: 'auto' (по короткой стороне экрана) или число от SCALE_MIN до SCALE_MAX.
// Делается через ширину области просмотра (meta viewport): шире область — мельче элементы, уже — крупнее;
// раскладка, касания и холсты работают как обычно (на Android нужен useWideViewPort — MainActivity).
export const SCALE_MIN = 0.7, SCALE_MAX = 1.4, SCALE_STEP = 0.05;
// Авто (слово автора 25.11.2026: «в целом на 10 % мельче»): на экране помещается больше — абзац и схема не уходят за экран.
// Маленькие телефоны — 80 %, обычные — 90 %, планшеты — 100 %; вручную от 70 до 140 % (Оформление → Размер интерфейса).
// Ширина раскладки считается по видимой области (без полосы кнопок навигации) и пересчитывается — экран не «едет»
// 26.11.2026: умолчание — 105 % (так автор смотрит и проверяет все экраны); совсем маленькие экраны — 90 %
export const autoScale = (short) => (deskOn() ? deskAutoScale() : short < 340 ? 0.9 : 1.05);
// Компьютер (html.desk, слово автора 01.12.2026: «масштабирование обязательно»): метатег viewport там не действует, поэтому масштаб — CSS zoom
// на корне (Chromium/WebView2, WebKitGTK: раскладка идёт по видимой ширине / масштаб). Авто: обычный экран — 100 %, очень большой — крупнее.
export const DESK_SCALE_MAX = 2;
const deskOn = () => typeof document !== 'undefined' && document.documentElement.classList.contains('desk');
export const deskAutoScale = (w = typeof window !== 'undefined' ? window.innerWidth : 1440) => (w >= 3200 ? 1.5 : w >= 2500 ? 1.25 : 1);
export const scaleMax = () => (deskOn() ? DESK_SCALE_MAX : SCALE_MAX);
// ширина раскладки компьютера в CSS-пикселях и ступень: xs < 820, s < 1180, m < 1500, l — шире (CSS: html[data-dw="…"])
export const deskTier = (w) => (w < 820 ? 'xs' : w < 1180 ? 's' : w < 1500 ? 'm' : 'l');
export const screenShort = () => (typeof screen !== 'undefined' ? Math.min(screen.width, screen.height) : 390);
export function uiScale(settings, short = screenShort()) {
  const s = +settings.uiScale;
  return s >= SCALE_MIN - 1e-9 && s <= scaleMax() + 1e-9 ? s : autoScale(short);
}
// Ширина раскладки при масштабе s: ширина экрана в CSS-пикселях, делённая на s
export const layoutWidth = (deviceWidth, s) => Math.round(deviceWidth / s);
export function applyScale(settings) {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector('meta[name="viewport"]');
  if (!meta) return;
  const s = uiScale(settings);
  if (deskOn()) return applyDeskScale(settings, s, meta);
  if (document.documentElement.style.zoom) { document.documentElement.style.zoom = ''; document.documentElement.removeAttribute('data-dw'); }
  // ширина — видимой области (без полосы кнопок навигации; в горизонтальном положении она сбоку), а не всего экрана:
  // иначе раскладка шире окна и «едет»; outerWidth от масштаба страницы не зависит
  const land = matchMedia('(orientation: landscape)').matches, scr = land ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  const w = outerWidth > 0 ? Math.min(outerWidth, scr) : scr;
  // ширина раскладки и масштаб страницы задаются вместе (и закрепляются): иначе Android WebView оставляет масштаб 1,
  // и широкая раскладка вылезает за экран, а узкая — не растягивается
  const k = String(+s.toFixed(3));
  const want = Math.abs(s - 1) < 1e-3 ? 'width=device-width, initial-scale=1, viewport-fit=cover'
    : 'width=' + layoutWidth(w, s) + ', initial-scale=' + k + ', minimum-scale=' + k + ', maximum-scale=' + k + ', viewport-fit=cover';
  if (meta.content !== want) meta.content = want;
  document.documentElement.style.setProperty('--uiscale', s);
  applyScale.last = settings;
  if (!applyScale.bound) {
    applyScale.bound = true;
    let rt = 0;
    const again = () => { clearTimeout(rt); rt = setTimeout(() => applyScale(applyScale.last), 200); };
    addEventListener('orientationchange', again);
    addEventListener('melete:desk', again); // окно стало шире 1024 с мышью — масштаб компьютера
    // панели системы появились или скрылись, окно телефона поменяло размер — ширина заново
    addEventListener('resize', () => { if (Math.abs(uiScale(applyScale.last) - 1) > 1e-3) again(); });
  }
}

function applyDeskScale(settings, s, meta) {
  const de = document.documentElement;
  if (meta.content !== 'width=device-width, initial-scale=1, viewport-fit=cover') meta.content = 'width=device-width, initial-scale=1, viewport-fit=cover';
  const z = Math.abs(s - 1) < 1e-3 ? '' : String(+s.toFixed(3));
  if (de.style.zoom !== z) de.style.zoom = z;
  de.style.setProperty('--uiscale', s);
  de.setAttribute('data-dw', deskTier(Math.round(window.innerWidth / s)));
  applyScale.last = settings;
  if (!applyDeskScale.bound) {
    applyDeskScale.bound = true;
    let rt = 0;
    const again = () => { clearTimeout(rt); rt = setTimeout(() => applyScale(applyScale.last), 80); };
    addEventListener('resize', again);
    addEventListener('melete:desk', again);
  }
}

const BG_KEYS = ['--bg', '--cell', '--ink', '--l2', '--l3', '--sep', '--fill', '--fill2', '--bar'];
// Подписи под значками (разбор 27.11.2026): по умолчанию есть, а у «Профи» выключены; свой выбор сильнее
// «Жидкое стекло» (settings.glass, по умолчанию выключено; не в «Минимале»): парящие панели с размытием и светом по кромке над мягким
// фоном из цветов выбранной палитры. Три цвета фона — акцент и два оттенка той же палитры (--g1..--g3, styles/glass.css).
export const glassOn = (settings) => !!(settings && settings.glass) && !isMono(settings);
function applyGlass(settings, de) {
  if (!glassOn(settings)) { de.removeAttribute('data-glass'); de.removeAttribute('data-lg'); ['--g1', '--g2', '--g3', '--g4'].forEach((k) => de.style.removeProperty(k)); wallStrip(de); return; }
  de.setAttribute('data-glass', '');
  // Преломление кромки (ui/liquidglass.js): только Chromium, не на слабом телефоне, не после авто-отката
  setRefractStrength(settings.glassRefStrength); setRefractWish(settings.glassRefract); // желание человека — для повторной попытки после отката по кадрам
  if (RIM_ON && settings.glassRefract !== false && refractSupported() && !de.classList.contains('lite')) de.setAttribute('data-lg', ''); else de.removeAttribute('data-lg');
  const a = ACCENT_HUE[settings.accent] || 'orange', i = Math.max(0, HUES_ORDER.indexOf(a)), n = HUES_ORDER.length;
  [a, HUES_ORDER[(i + 3) % n], HUES_ORDER[(i + 9) % n], HUES_ORDER[(i + 6) % n]].forEach((h, k) => de.style.setProperty('--g' + (k + 1), hueColor(settings, h)));
  // Обои (core/wallpaper.js): режим стекла всегда, картинка — только если есть; без обоев база не открывается
  wallApply(settings, de, () => { if (applyTheme.last && applyTheme.last[0] === settings) applyTheme(settings, de); });
}
const HUES_ORDER = ['orange', 'red', 'pink', 'purple', 'indigo', 'blue', 'cyan', 'teal', 'mint', 'green', 'yellow', 'brown'];
export const capsOn = (settings) => (settings.iconCaps == null ? !(settings.profile && settings.profile.level === 'pro') : !!settings.iconCaps);
// Кромка по обоям (кольцо, «Преломление кромки») отложена в архив по слову автора 02.12.2026: не работает как задумано. Движок и тесты на месте, UI скрыт; вернуть — RIM_ON = true и строка в panel.js (docs/archive/glass-rim.md)
export const RIM_ON = false;
export function applyTheme(settings, de = document.documentElement) {
  dropMono(settings);
  applyTheme.last = [settings, de];
  if (!applyTheme.bound && typeof matchMedia === 'function') { applyTheme.bound = true; try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(...applyTheme.last)); } catch { /* старый WebView */ } }
  if (isMono(settings)) de.setAttribute('data-style', 'mono');
  else de.removeAttribute('data-style');
  applyGlass(settings, de);
  // Обои задают схему: тёмные — тёмная, светлые — светлая, что бы ни было выбрано (settings.theme не меняется; без обоев — как выбрано)
  const wt = glassOn(settings) ? effTheme(settings, de.hasAttribute('data-wall') ? de.getAttribute('data-wall-lum') : null) : null;
  const t = wt || settings.theme;
  if (wt) de.setAttribute('data-theme', wt);
  else if (t === 'system' || !THEMES.includes(t)) de.removeAttribute('data-theme');
  else de.setAttribute('data-theme', t);
  if (capsOn(settings)) de.removeAttribute('data-caps'); else de.setAttribute('data-caps', 'off');
  // Маскот: Мелета или Мелетий — строки (i18n) и лицо (ui/mascot.js)
  setMascotGender(mascotOf(settings)); setMascotLook(mascotOf(settings));
  // «Минимал» без текста: значки, графика и цифры (i18n: setBare)
  const bare = isMono(settings) && !!settings.monoBare;
  setBare(bare);
  if (bare) de.setAttribute('data-bare', ''); else de.removeAttribute('data-bare');
  if (typeof document !== 'undefined' && document.body) watchMarks(isMono(settings));
  applyScale(settings);
  applySecStyle(settings, de);
  // палитра: инструменты и акцент (в «Минимал» — без цвета)
  paintTools(settings);
  // фон темы — чтобы текст акцентом читался на нём (светлая, «Бумага», тёмная, OLED, «система», свой фон)
  const sysDark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches, bgv0 = wt ? null : bgVars(settings.ownBg);
  const tk = bgv0 ? (bgv0.dark ? 'dark' : 'light') : t === 'dark' || t === 'oled' || t === 'paper' ? t : (t === 'light' ? 'light' : sysDark ? 'dark' : 'light');
  const surf = bgv0 ? [bgv0.vars['--bg'], bgv0.vars['--cell']] : SURFACES[tk];
  const vars = isMono(settings) ? null : accentVars(settings, { dark: tk === 'dark' || tk === 'oled', surfaces: surf }), keys = ['--tint', '--tint-text', '--on-tint', '--red'];
  keys.forEach((k) => { if (!vars || !(k in vars)) de.style.removeProperty(k); });
  if (vars) Object.entries(vars).forEach(([k, v]) => de.style.setProperty(k, v));
  // свой фон (settings.ownBg): все цвета поверхности — из него; тёмный фон — тёмная схема (не в «Минимале»)
  const bv = isMono(settings) || wt ? null : bgVars(settings.ownBg);
  BG_KEYS.forEach((k) => de.style.removeProperty(k));
  if (bv) { Object.entries(bv.vars).forEach(([k, v]) => de.style.setProperty(k, v)); de.style.colorScheme = bv.dark ? 'dark' : 'light'; de.setAttribute('data-ownbg', bv.dark ? 'dark' : 'light'); }
  else { de.style.removeProperty('color-scheme'); de.removeAttribute('data-ownbg'); }
  // выбранный цвет текста на цветном — и для элементов со своим белым текстом (календарь, значки)
  const f = forcedText();
  if (f && !isMono(settings)) de.style.setProperty('--on-fixed', f); else de.style.removeProperty('--on-fixed');
}

// Цвет кружка акцента в выбранной палитре
export const accentColor = (settings, k) => hueColor(settings, ACCENT_HUE[k] || 'orange');

export function setTheme(store, theme) {
  store.state.settings.theme = theme;
  store.settingsChanged();
}

/* ---------- вкладки ---------- */

export const DEFAULT_TABS = ['notebook', 'library', 'home', 'tools', 'train']; // пять экранов (слово автора 12.12.2026): панель фиксирована, порядок не настраивается
// Календарь — не вкладка (слово автора 21.11.2026): открывается строкой на главной; из панели и порядка его убирают
const NOT_TAB = ['calendar', 'bible']; // календарь и Библия — строкой на главной, не вкладкой (слово автора 12.12.2026)
// Где появляется новая вкладка: «Библия» (церковный режим) — в середине, сразу после «Песен»
const TAB_AFTER = { bible: 'library' };
// «Слух» и «Ритм» стали главами одного инструмента «Слух и ритм» (06.11.2026): прежние места (вкладки, быстрый доступ,
// порядок инструментов и панели занятия) переходят к нему; выключены были оба — выключен и он (главы — снова включены)
// Слово автора 08.11.2026: снова два инструмента. Где стоял «Слух и ритм» (вкладки, быстрый доступ, порядок, панель
// занятия) — там «Слух» и «Ритм» рядом; выключенный — выключены оба
export function trainSplit(st) {
  if (st.trainSplit) return false;
  st.trainSplit = true;
  const swap = (a) => { if (!Array.isArray(a)) return a; const out = []; a.forEach((x) => (x === 'train' ? ['ear', 'beat'] : [x]).forEach((y) => { if (!out.includes(y)) out.push(y); })); return out; };
  ['tabs', 'tabsOff', 'tabMods', 'quick', 'dockOrder'].forEach((k) => { if (Array.isArray(st[k])) st[k] = swap(st[k]); });
  if (st.toolsTab) ['order', 'off'].forEach((k) => { if (Array.isArray(st.toolsTab[k])) st.toolsTab[k] = swap(st.toolsTab[k]); });
  const off = st.off || {};
  if (off.train) { off.ear = true; off.beat = true; delete off.train; }
  return true;
}

// Инструменты, сделанные вкладкой (settings.tabMods), пропадали из «Инструментов» и веера, а внизу не появлялись: панель
// закреплена с 12.12.2026. Один раз (14.12.2026) возвращаем их на место. Ключ tabMods не удаляется: его читают старые копии
export function tabModsBack(st) {
  if (st.tabModsBack) return false;
  st.tabModsBack = true;
  if (!Array.isArray(st.tabMods) || !st.tabMods.length) return false;
  st.tabMods = [];
  return true;
}

// Раньше «Библия» вставала в конец; один раз переносим её в середину (дальше порядок — как задал человек)
export function tabsMigrate(settings) {
  const t = settings.tabs;
  if (settings.tabsBibleMid || !Array.isArray(t)) { settings.tabsBibleMid = true; return false; }
  settings.tabsBibleMid = true;
  const i = t.indexOf('bible'), j = t.indexOf('library');
  if (i < 0 || i !== t.length - 1 || j < 0) return true;
  t.splice(i, 1); t.splice(j + 1, 0, 'bible');
  return true;
}

// Видимые вкладки по порядку. settings.tabs — порядок видимых, settings.tabsOff — убранные.
// Вкладка, которой нет ни там, ни там (новая в обновлении), появляется в конце (у «Библии» — после «Песен»).
// Хотя бы одна остаётся всегда.
export function visibleTabs(settings, known) {
  // панель фиксирована: пять экранов в заданном порядке (12.12.2026); прежние настройки порядка и «убранных» вкладок больше не действуют
  const list = DEFAULT_TABS.filter((k) => known.includes(k));
  return list.length ? list : [known[0]];
}
// Вкладки, которые нельзя убрать с нижней панели
export const FIXED_TABS = ['notebook', 'library', 'home', 'tools', 'train'];

export const hiddenTabs = (settings, known) => known.filter((k) => !NOT_TAB.includes(k) && !visibleTabs(settings, known).includes(k));

// Действия на экране «Вкладки»: 'up' — выше, 'off' — убрать, 'on' — вернуть в конец
// Новый порядок видимых вкладок (перетаскивание в «Вкладках»): только те, что уже видны
export function orderTabs(store, known, ids) {
  const st = store.state.settings, vis = visibleTabs(st, known);
  const next = ids.filter((k) => vis.includes(k)).concat(vis.filter((k) => !ids.includes(k)));
  if (next.join() === vis.join()) return false;
  st.tabs = next;
  store.settingsChanged();
  return true;
}

// Инструмент → вкладка и обратно (settings.tabMods). → 'ok' | 'has' | 'max'
export const TABS_MAX = 10;
export function makeTab(store, id, known) {
  const st = store.state.settings, mods = st.tabMods || [];
  if (mods.includes(id)) return 'has';
  const vis = visibleTabs(st, known);
  if (vis.length >= TABS_MAX) return 'max';
  st.tabMods = [...mods, id];
  st.tabs = [...vis, id];
  st.tabsOff = (st.tabsOff || []).filter((k) => k !== id);
  store.settingsChanged();
  return 'ok';
}
export function unmakeTab(store, id) {
  const st = store.state.settings;
  if (!(st.tabMods || []).includes(id)) return false;
  st.tabMods = st.tabMods.filter((k) => k !== id);
  st.tabs = (st.tabs || DEFAULT_TABS).filter((k) => k !== id);
  st.tabsOff = (st.tabsOff || []).filter((k) => k !== id);
  store.settingsChanged();
  return true;
}

// Перенос жестом (режим правки): вещь — вкладкой на место at (страница ядра, «Студия», «Библия» или любой инструмент)
// → 'ok' | 'max'; вкладку — в «Инструменты» → true, если перенесена
export function placeTab(store, known, id, at, page = false) {
  const st = store.state.settings, vis = visibleTabs(st, known), i = vis.indexOf(id);
  if (i < 0 && vis.length >= TABS_MAX) return 'max';
  if (i >= 0) vis.splice(i, 1);
  vis.splice(Math.max(0, Math.min(vis.length, at == null ? vis.length : at)), 0, id);
  if (!page && !known.includes(id)) st.tabMods = [...(st.tabMods || []), id]; // инструмент — вкладкой
  st.tabs = vis;
  st.tabsOff = (st.tabsOff || []).filter((k) => k !== id);
  store.settingsChanged();
  return 'ok';
}
export function tabToTools(store, known, id) {
  if (FIXED_TABS.includes(id)) return false;
  if ((store.state.settings.tabMods || []).includes(id)) return unmakeTab(store, id);
  return editTabs(store, known, id, 'off');
}

export function editTabs(store, known, id, action) {
  const st = store.state.settings, vis = visibleTabs(st, known), off = new Set(st.tabsOff || []);
  const i = vis.indexOf(id);
  if (action === 'up' && i > 0) [vis[i - 1], vis[i]] = [vis[i], vis[i - 1]];
  else if (action === 'off' && i >= 0 && vis.length > 1 && !FIXED_TABS.includes(id)) { vis.splice(i, 1); off.add(id); }
  else if (action === 'on' && i < 0) { if (vis.length >= TABS_MAX) return false; vis.push(id); off.delete(id); }
  else return false;
  st.tabs = vis;
  st.tabsOff = [...off];
  store.settingsChanged();
  return true;
}
