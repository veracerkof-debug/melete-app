// «Сегодня»: цель недели, дни, кнопка практики, быстрый доступ к инструментам, недавние песни; ударный режим.
// Перенесено из legacy/practice.html (homeHTML, quickList, quickEdit, streakPill, streakSheet).
import { t, tn, getLang, hasMascot } from '../../i18n/index.js';
import { warmPending } from '../warmplan.js';
import { esc, sheet, snav, toast, sw, seg } from '../../ui/index.js';
import { goalRing, FLAME } from '../../ui/cards.js';
import { fmtDur } from '../format.js';
import { weekData, weekCats, CAT_KEYS, songStatsMap, streakInfo, weekPlan } from '../stats.js';
import { GEMS, gemOf } from '../mastery.js';
import { gemSec, levelUpOffer } from '../profile.js';
import { gemCanvas, mountGems } from '../../ui/gem3d.js';
import { trackMode } from '../session.js';
import { isOn } from '../settings.js';
import { weekday, dayKey } from '../time.js';
import { modules, moduleById } from '../../modules/index.js';
import { studyCard, studyStepRows } from './study.js';
import { updSlot } from './update.js';
import { homeBeginnerHTML } from './homebeg.js';

// Помодоро — кнопкой рядом с профилем (слово автора 06.11.2026); идёт — кольцо с минутами
// Лицо маскота рядом с таймером (слово автора 25.11.2026): касание открывает чат с нейросетью (если ИИ на этом устройстве доступен; не подключён —
// сразу настройки нейросети). Настроение лица — как у маскота на главной
function aiBtn(app) {
  const st = app.store.state.settings;
  if (!app.ai || !app.ai.avail || st.toolsOnly) return '';
  if (((st.profile || {}).level) === 'beginner') return ''; // новичку чат не нужен (слово автора 25.11.2026)
  const face = hasMascot() ? mascotSVG(moodNow(app), { size: 30, ring: false }) : '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 6h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6l-4 3.5V17H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/></svg>';
  return '<button class="hai" data-act="aichat" aria-label="' + esc(t(app.ai.ready() ? 'ai.open' : 'ai.setup')) + '">' + face + '</button>';
}
// Кнопки рядом с профилем: таймер и чат с нейросетью
const EDIT_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19l1-4 9.5-9.5a2 2 0 0 1 3 3L9 18z"/></svg>';
// Маленькая кнопка «Правка экрана» сверху (слово автора 29.11.2026): блоки главной — порядок, размер, убрать; жест удержания остаётся
const editBtn = (app) => (app.store.state.settings.toolsOnly || app.store.state.settings.uiStyle === 'mono' ? '' : '<button class="hpomo hedit' + (EDIT ? ' on' : '') + '" data-act="homeedit" aria-label="' + esc(t('lay.edit')) + '" title="' + esc(t('lay.edit')) + '">' + EDIT_IC + '</button>');
// Шапка как в старом iOS (разбор экранов, 14.12.2026): справа два разных значка вместо трёх одинаковых кружков — лицо маскота (чат)
// и «⋯» (правка экрана, помодоро). Идущий помодоро остаётся на виду кольцом с минутами — его касание открывает таймер
const MORE_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18.5" cy="12" r="1.7"/></svg>';
const canEdit = (app) => !app.store.state.settings.toolsOnly && app.store.state.settings.uiStyle !== 'mono';
const canPomo = (app) => { const st = app.store.state.settings; return !!moduleById('timer') && isOn(st, 'timer') && !st.toolsOnly; };
const moreBtn = (app) => (EDIT ? editBtn(app) : canEdit(app) || canPomo(app) ? '<button class="hpomo hmore" data-act="homemore" aria-haspopup="menu" aria-label="' + esc(t('home.more')) + '" title="' + esc(t('home.more')) + '">' + MORE_IC + '</button>' : '');
const leftBtns = (app) => (app.pomodoro && app.pomodoro.active() ? pomoBtn(app) : '') + aiBtn(app) + moreBtn(app);
// Помодоро и чат — справа в шапке (слово автора 25.11.2026: не рядом с профилем); профиль слева, логотип по центру
const headRight = (app) => '<div class="tbr">' + leftBtns(app) + '</div>';
// Меню «⋯» в шапке главной: «Правка экрана» и «Помодоро»
export function homeMoreMenu(app, btn, { edit, pomo }) {
  const items = [];
  if (canEdit(app)) items.push({ icon: EDIT_IC, label: t('lay.edit'), run: edit });
  if (canPomo(app)) items.push({ icon: moduleById('timer').icon, label: t('ses.pomo'), run: pomo });
  if (items.length) holdMenu(btn, items, t('home.more'));
}

function pomoBtn(app) {
  const st = app.store.state.settings, po = app.pomodoro, m = moduleById('timer');
  if (!m || !isOn(st, 'timer') || st.toolsOnly) return '';
  const on = po && po.active();
  return '<button class="hpomo' + (on ? ' on' : '') + '" data-act="pomo" aria-label="' + esc(t('ses.pomo')) + '">' + m.icon + (on ? '<span class="num">' + Math.ceil(po.rem() / 60) + '</span>' : '') + '</button>';
}
import { moduleName } from '../modules.js';
import { isAbsorbed, repOf, toolLabel } from '../groups.js';
import { topbar, weekdays, relDay, PLAY, IC, STAGE_IC, tabIds, TAB_MODULES, isPage, pageName, TAB_ICONS } from './common.js';
import { logoHTML } from '../../ui/logo.js';
import { stoneView, wear, stoneKm, stoneSeed, roundness } from '../../ui/stone.js';
import { nextEventsHTML, todayEvents } from './calendar.js';
import { goalOf, setGoal, clearGoal, goalDone, suggestGoal } from '../todaygoal.js';
import { refText, bookOf } from '../bible.js';
import { nextOf, readCount, weekChapters, CHAPTERS } from '../reading.js';
import { quoteAt, dayIndex, setsOf, SCRIPTURE } from '../quotes.js';
import { pleaLine } from '../remindtexts.js';
import { remindOf } from '../reminders.js';
import { moodOf } from '../mascot.js';
import { mascotSVG } from '../../ui/mascot.js';
import { holdMenu, sortable } from '../../ui/hold.js';
import { toolsTab, setToolsTab } from './tools.js';
import { showHelp } from '../help.js';
import { homeworkCard } from './studentpage.js';
import { classCard } from './classpage.js';

// Тренажёр слуха временно убран (вернётся на этапе 2) — вместо него пэды
export const QUICK_DEF = ['metro', 'notes', 'audio', 'voice']; // слово автора 30.11.2026: метроном, материалы, медиатека, диктофон; до пяти. «Ещё» нет: остальное — вкладка «Инструменты»
export const QUICK_MAX = 8; // до восьми любимых: столько лепестков в первом уровне веера (ui/fan.js)
export const FAN_DEF = ['metro', 'tuner', 'drone', 'voice', 'piano', 'notes', 'audio', 'theory']; // умолчание веера, если любимых меньше восьми
// Веер вместо быстрого доступа на главной (слово автора 12.12.2026); настройка settings.radial — выключить: вернётся ряд значков
export const radialOn = (st) => st.radial !== false;
const QUICK_BEGINNER = ['metro', 'tuner', 'book']; // новичку — три кнопки (слово автора 25.11.2026)

// Объединённые инструменты (groups.js): старый id отдела («beat») в списке заменяется представителем группы («ear»), повторов нет
const beginnerOf = (st) => ((st.profile || {}).level) === 'beginner';
export const quickList = (st) => {
  const out = [];
  (st.quick || (beginnerOf(st) ? QUICK_BEGINNER : QUICK_DEF)).forEach((id) => {
    let m = moduleById(id);
    if (!m) return;
    if (isAbsorbed(st, m)) m = repOf(st, m);
    if (isOn(st, m.id) && !m.tab && !m.inner && !(st.tabMods || []).includes(m.id) && !out.includes(m.id)) out.push(m.id);
  });
  return out.slice(0, QUICK_MAX);
};

// Оттенок кружка дня по доле дневной нормы (норма — цель недели на число плановых дней): 1 — меньше 40 %, 2 — до 80 %,
// 3 — норма. Нет цели — всегда 3 (как было: просто «занимались»). Без давления: короткий день — светлый, а не пустой
export function dayTone(sec, daily) {
  if (!(sec > 0)) return 0;
  if (!(daily > 0)) return 3;
  const f = sec / daily;
  return f >= 0.8 ? 3 : f >= 0.4 ? 2 : 1;
}
const CHK = '<svg class="dck" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2L18.5 8"/></svg>';

export function streakPill(app, extra = '') {
  const st = app.store.state.settings;
  if (!isOn(st, 'streak')) return '';
  const s = streakInfo(app.store.sessions(), st);
  if (!s.weeks && !extra) return '';
  return '<button class="spill' + (s.atRisk ? ' risk' : '') + '" data-act="streak"' + (extra ? ' style="margin-top:6px"' : '') + ' aria-label="' + esc(t('streak.aria', { n: tn('streak.weeks', s.weeks) })) + '">' +
    FLAME + '<b class="num">' + s.weeks + '</b><span>' + esc(tn('streak.weeksWord', s.weeks) + extra) + '</span></button>';
}

/* ---------- блоки главной: порядок, размер, что показывать (settings.home) ---------- */
// Долгое нажатие на блок — меню у блока (меньше, больше, выше, ниже, убрать); всё вместе — «Профиль → Главный экран»
export const HOME_BLOCKS = ['first', 'voice', 'week', 'bible', 'today', 'study', 'start', 'quick', 'league', 'reading', 'events', 'songs']; // «Библия» — под панелью дня, «Повторить» убрано (слово автора 13.12.2026)
export const HOME_SIZES = ['s', 'm', 'l']; // прежние три ступени читаются как масштаб; ручка в правке пишет число
const ZMIN = 0.7, ZMAX = 1.4, ZSTEP = { s: 0.86, m: 1, l: 1.16 };
export const clampZoom = (v) => Math.min(ZMAX, Math.max(ZMIN, Math.round(v * 100) / 100));
export const zoomOf = (v) => (typeof v === 'number' && Number.isFinite(v) ? clampZoom(v) : ZSTEP[v] || 1);
export function homeLayout(st) {
  const h = st.home || {}, order = (h.order || []).filter((k) => HOME_BLOCKS.includes(k));
  // один раз (раскладка версии < 3): виджет Библии — сразу под панелью дня, у кого он был ниже
  if (!(h.v >= 3) && order.includes('bible') && order.includes('week')) { order.splice(order.indexOf('bible'), 1); order.splice(order.indexOf('week') + 1, 0, 'bible'); }
  // новые блоки — на своё место по умолчанию
  HOME_BLOCKS.forEach((k, i) => { if (!order.includes(k)) order.splice(Math.min(i, order.length), 0, k); });
  // по умолчанию маскот на главной молчит: он — в уведомлениях (решение автора); включить — «Главный экран»
  // панель «Сегодня» (галочки дня) по умолчанию убрана у всех (слово автора 05.12.2026: давит, «будто ничего не сделал»); вернуть — в правке главной.
  // Раскладка версии < 2 (до этого решения) читается так же: «Сегодня» убрана, остальное как было
  const off = new Set((h.off || (beginnerOf(st) ? ['voice', 'league', 'events', 'reading'] : ['voice'])).filter((k) => HOME_BLOCKS.includes(k)));
  if (!(h.v >= 2)) off.add('today');
  return { order, off, size: h.size || {} };
}
export function setHomeLayout(st, L) {
  st.home = { v: 3, order: L.order.slice(), off: [...L.off], size: Object.fromEntries(Object.entries(L.size).filter(([k, v]) => HOME_BLOCKS.includes(k) && (typeof v === 'number' ? Math.abs(zoomOf(v) - 1) >= 0.03 : v !== 'm'))) };
}
// Правка главной прямо на ней (как рабочий стол телефона): удержание любого блока — режим правки; у каждого блока —
// меньше, больше, убрать; блоки переставляются пальцем, щипок двумя пальцами — размер; внизу — убранные блоки
// (касание возвращает), сверху — «Как было» и «Готово». Отдельного экрана настроек главной нет (решение автора)
let EDIT = false, SEL = null; // SEL — поднятый блок: ему внизу панель «Убрать / размер / Готово»
export const homeEditing = () => EDIT;
export const setHomeEdit = (on) => { EDIT = !!on; if (!EDIT) SEL = null; };
// Темп к цели (компьютер, слово автора 27.11.2026): полоса «сейчас → цель» у песни на главной; на телефоне скрыта (CSS desk.css)
const tempoPb = (s) => (s.targetBpm > 0 && s.currentBpm > 0 ? '<span class="hpg" aria-hidden="true"><span class="hpb"><i style="width:' + Math.max(4, Math.min(100, Math.round((s.currentBpm / s.targetBpm) * 100))) + '%"></i></span><small class="num">' + s.currentBpm + ' → ' + s.targetBpm + '</small></span>' : '');
const blocks = (st, parts) => {
  const L = homeLayout(st), zm = (k) => zoomOf(L.size[k]), sz = (k) => (HOME_SIZES.includes(L.size[k]) ? L.size[k] : 'm');
  // размер блока: ступень — классом hb-s/hb-l (как было), число — прямо в zoom; --hz нужна ручкам, чтобы не масштабироваться вместе с блоком
  const attr = (k) => (typeof L.size[k] === 'number' ? ' hb-n" style="zoom:' + zm(k) + ';--hz:' + zm(k) : ' hb-' + sz(k) + (zm(k) !== 1 ? '" style="--hz:' + zm(k) : ''));
  const shown = L.order.filter((k) => !L.off.has(k) && parts[k]).map((k) => '<section class="hblk' + attr(k) + (EDIT && SEL === k ? ' hb-up' : '') + '" data-hb="' + k + '">' + parts[k] + '</section>').join('');
  if (!EDIT) return shown;
  const hidden = L.order.filter((k) => L.off.has(k) && parts[k]);
  // правка (слово автора 30.11.2026, «поднять блок»): блоки целые, ничем не закрыты; нажать блок — он поднимается, остальные тускнеют,
  // внизу панель выбранного блока: «Убрать», размер (мал., сред., бол.), «Готово». Перенос — удержанием и движением, щипок — размер
  const zs = SEL ? zm(SEL) : 1, cur = zs < 0.93 ? 's' : zs > 1.08 ? 'l' : 'm';
  const seg = (k, lb) => '<button data-hbe="size-' + k + ':' + SEL + '" aria-pressed="' + (cur === k) + '">' + esc(t(lb)) + '</button>';
  return '<div class="hbedit' + (SEL ? ' sel' : '') + '"><span>' + esc(t('hb.editHint')) + '</span><button class="btn sm" data-hbe="reset">' + esc(t('hb.reset')) + '</button><button class="btn sm fill" data-hbe="done">' + esc(t('hb.done')) + '</button></div>' + shown +
    (hidden.length ? '<div class="hbtray"><div class="hdr">' + esc(t('hb.hiddenList')) + '</div>' + hidden.map((k) => '<button class="lchip pick" data-hbe="show:' + k + '">＋ ' + esc(t('hb.' + k)) + '</button>').join('') + '</div>' : '') +
    (SEL ? '<div class="hbsheet" role="group" aria-label="' + esc(t('hb.' + SEL)) + '"><span class="hbnm">' + esc(t('hb.' + SEL)) + '</span><button class="hbrm" data-hbe="hide:' + SEL + '">' + esc(t('hb.remove')) + '</button><div class="hbseg" role="group" aria-label="' + esc(t('hb.size')) + '">' + seg('s', 'hb.sizeS') + seg('m', 'hb.sizeM') + seg('l', 'hb.sizeL') + '</div><button class="btn fill hbok" data-hbe="done">' + esc(t('hb.done')) + '</button></div><div class="hbpad" aria-hidden="true"></div>' : '');
};
// Масштаб блока ручкой (shell.js): число 0,7–1,4; около единицы — как по умолчанию
export function homeSetZoom(app, id, z) {
  const st = app.store.state.settings, L = homeLayout(st);
  if (!HOME_BLOCKS.includes(id)) return;
  L.size[id] = clampZoom(z);
  setHomeLayout(st, L);
  app.store.settingsChanged();
}
export function homeZoomOf(app, id) { return zoomOf(homeLayout(app.store.state.settings).size[id]); }
// Действие правки: 'smaller:week' | 'bigger:…' | 'hide:…' | 'show:…' | 'done' → true, если что-то изменилось
export function homeEditAct(app, a) {
  const st = app.store.state.settings, L = homeLayout(st), [op, id] = a.split(':');
  if (op === 'done') { EDIT = false; SEL = null; return true; }
  if (op === 'sel') { SEL = SEL === id ? null : id; return true; }
  if (op === 'reset') { delete st.home; app.store.settingsChanged(); return true; }
  if (op === 'smaller') L.size[id] = clampZoom(zoomOf(L.size[id]) - 0.1);
  else if (op === 'bigger') L.size[id] = clampZoom(zoomOf(L.size[id]) + 0.1);
  else if (op === 'hide') { L.off.add(id); if (SEL === id) SEL = null; }
  else if (op.startsWith('size-')) L.size[id] = ZSTEP[op.slice(5)] || 1;
  else if (op === 'show') L.off.delete(id);
  else return false;
  setHomeLayout(st, L);
  app.store.settingsChanged();
  return true;
}

/* ---------- «Минимал» (эксперимент): та же главная, но только текст, линии и оттенки серого ---------- */

// Значки «Минимала»: календарь, «Студия», «Библия», инструменты-вкладки и все инструменты из «Инструментов»;
// «Песни» — своя страница внизу. Порядок — settings.monoGrid (новое — в конец)
export function monoItems(st) {
  const T = toolsTab(st), mods = (st.tabMods || []).filter((id) => moduleById(id) && isOn(st, id));
  const tabMods2 = ['bible'].filter((id) => isOn(st, id) && moduleById(id));
  const all = [...new Set(['calendar', ...tabMods2, ...mods, ...T.shown])].filter((id) => id !== 'library');
  const ord = (st.monoGrid || []).filter((id) => all.includes(id));
  return ord.concat(all.filter((id) => !ord.includes(id)));
}

const ARROW = '<svg viewBox="0 0 12 12" class="mtri" aria-hidden="true"><path d="M3.5 2l5 4-5 4z"/></svg>';
const greet = (h) => t(h < 5 ? 'mono.night' : h < 12 ? 'mono.morning' : h < 18 ? 'mono.day' : h < 23 ? 'mono.evening' : 'mono.night');
// Церковный режим: чтение дня по плану — главы, сколько прочитано, «Читать» открывает Библию на первой непрочитанной
function readingCard(app, mono = false) {
  const st = app.store.state.settings;
  if (!st.church || !app.bible) return '';
  const r = app.bible.today();
  // план не выбран (или закончился) — приглашение выбрать готовый или свой
  if (!r) return '<button class="' + (mono ? 'mread' : 'hread') + '" data-pp="bible"><span class="hrt">' + t('read.title') + '</span><span class="hrr">' + t('read.noPlan') + '</span><span class="hrs">' + t('read.pick') + '</span></button>';
  const all = r.done === r.keys.length, next = nextOf(app.bible.st(), r);
  // по норме (readnorm.js): без «дня N из M»; минуты — по занятиям в Библии; свободное чтение — без списка глав
  const nm = r.norm, status = nm ? (r.kind === 'min' ? t('read.normMin', { done: r.min, n: r.n }) : r.status.todayDone ? t('read.done') : t('read.progress', { done: r.status.today, n: r.n })) : all ? t('read.done') : t('read.progress', { done: r.done, n: r.keys.length });
  if (!mono) {
    const pos = app.bible.pos(), b = pos && bookOf(pos.code), last = b ? b.name + ' ' + (pos.ch || 1) : '', min = r.kind === 'min';
    const v = nm ? (min ? r.min : r.status.today) : r.done, n = nm ? r.n : r.keys.length;
    return bibleCard(app, { key: next || (b ? pos.code + '.' + (pos.ch || 1) : ''), head: t('read.today') + (nm ? '' : ' · ' + t('read.day', { d: r.day, n: r.days })), main: r.keys.length ? refText(r.keys) : last || t('read.free'),
      sub: r.keys.length || !last ? status : t('read.free') + ' · ' + status, v, n, min });
  }
  return '<button class="' + (mono ? 'mread' : 'hread') + '" data-act="bible" data-key="' + (next || '') + '"><span class="hrt">' + t('read.today') + (nm ? '' : ' · ' + t('read.day', { d: r.day, n: r.days })) + '</span>' +
    '<span class="hrr">' + esc(r.keys.length ? refText(r.keys) : t('read.free')) + '</span><span class="hrs">' + status + '</span></button>'; // без полосы прогресса (слово автора 13.12.2026): ход — словами «N из M»
}

// Карточка Библии (слово автора 02.01.2027: «информативнее, побольше, инфографика»): слева кольцо — сколько сделано сегодня, в середине место
// и состояние, справа главы по дням недели, внизу — вся Библия полосой. v из n — ход дня; n нет — в кольце доля всей Библии
function bibleCard(app, { key = '', head, main, sub, v = 0, n = 0, min = false, verse = false }) {
  const b = app.bible.st(), all = readCount(b), pct = all / CHAPTERS * 100, week = weekChapters(b), top = Math.max(1, ...week), today = weekday(Date.now()), WD = weekdays();
  const p = n ? Math.min(1, v / n) : pct / 100, done = n > 0 && v >= n, pctT = (pct > 0 && pct < 10 ? pct.toFixed(1).replace('.', getLang() === 'en' ? '.' : ',') : Math.round(pct)) + ' %';
  const ring = '<span class="hbr' + (done ? ' ok' : '') + '" aria-hidden="true"><svg viewBox="0 0 48 48"><circle class="rt" cx="24" cy="24" r="20"/>' + (p > 0 ? '<circle class="rv" cx="24" cy="24" r="20" pathLength="100" stroke-dasharray="' + Math.max(2, p * 100).toFixed(1) + ' 100"/>' : '') + '</svg><b class="num">' + (done ? '✓' : n ? v + '/' + n : pctT) + '</b>' + (min && !done ? '<i>' + esc(t('read.minShort')) + '</i>' : '') + '</span>';
  const bars = '<span class="hbw" role="img" aria-label="' + esc(t('read.weekAria', { n: week.reduce((a, x) => a + x, 0) })) + '">' + week.map((x, i) => '<span class="' + (i === today ? 'now' : '') + (x ? ' on' : '') + '"><i style="height:' + (x ? Math.max(18, Math.round(x / top * 100)) : 0) + '%"></i><em>' + esc(WD[i].charAt(0)) + '</em></span>').join('') + '</span>';
  return '<button class="hread hbib" data-act="bible"' + (key ? ' data-key="' + esc(key) + '"' : '') + '>' + ring +
    '<span class="hbt"><span class="hrt">' + esc(head) + '</span><span class="hrr' + (verse ? ' bwv' : '') + '">' + esc(main) + '</span><span class="hrs">' + esc(sub) + '</span></span>' + bars +
    '<span class="hbf"><span class="hbp" aria-hidden="true"><i style="width:' + Math.max(all ? 1 : 0, pct).toFixed(2) + '%"></i></span><span>' + esc(t('read.total', { n: all, all: CHAPTERS })) + (n ? ' · ' + pctT : '') + '</span></span></button>';
}

// Виджет Библии на главной (церковный режим; слово автора 13.12.2026): одна карточка по ситуации.
// Есть план и чтение дня не закончено — план (главы, сколько прочитано); иначе последнее прочитанное место; иначе стих дня.
// Касание открывает Библию в нужном месте.
function bibleWidget(app) {
  const st = app.store.state.settings;
  if (!st.church || !isOn(st, 'bible') || !app.bible) return '';
  const r = app.bible.today(), nm = r && r.norm;
  const planDone = r ? (nm ? (r.kind === 'min' ? r.min >= r.n : !!(r.status && r.status.todayDone)) : r.done === r.keys.length) : false;
  if (r && !planDone) return readingCard(app, false);
  const pos = app.bible.pos(), b = pos && bookOf(pos.code);
  if (!r && b) return bibleCard(app, { key: pos.code + '.' + (pos.ch || 1), head: t('bw.last'), main: b.name + ' ' + (pos.ch || 1), sub: t('bw.resume') });
  const q = quoteAt(dayIndex(), getLang(), ['bible'], []), at = (SCRIPTURE.find((x) => x.ru === q.text || x.en === q.text || x.uz === q.text) || {}).at || '', m = at.split(' ');
  if (!q.text) return '<button class="brow" data-act="bible">' + (TAB_ICONS.bible || '') + '<span>' + esc(t('nav.bible')) + '</span></button>';
  return bibleCard(app, { key: m[0] ? m[0] + '.' + (+m[1] || 1) : '', head: r ? t('bw.done') : t('bw.verse'), main: q.text, sub: q.ref || '', verse: true, ...(r ? { v: 1, n: 1 } : {}) });
}
// Мелета (маскот) и слово дня из выбранных наборов (история музыканта, слова мастеров, стих, цитатник) — одно на день.
// Лицо — по состоянию занятий (src/core/mascot.js); касание — реакция (src/ui/mascot.js), слово не меняется
function moodNow(app) {
  const st = app.store.state.settings, po = app.pomodoro;
  return moodOf({ active: !!app.active, pomoBreak: !!(po && po.active() && po.phase !== 'work'), weekSec: weekData(app.store.sessions()).total,
    goalSec: st.toolsOnly ? 0 : weekPlan(st).goal, days: weekPlan(st).days, sessions: app.store.sessions(), mode: remindOf(st).mode });
}
// Навязчивая Мелета: в день практики, пока не занимались, — строка-просьба, к вечеру сильнее
function pleaHTML(app, cls) {
  const st = app.store.state.settings, now = new Date(), h = now.getHours();
  if (remindOf(st).mode !== 'pushy' || app.active || !weekPlan(st).days[weekday(now.getTime())] || h < 8 || h >= 23) return '';
  if (app.store.sessions().some((x) => dayKey(x.start) === dayKey(now.getTime()))) return '';
  return '<b class="' + cls + '">' + esc(pleaLine(h, getLang())) + '</b>';
}
// На главной говорит только маскот — одной репликой: приветствие по времени суток и имени и слово дня.
// Без маскота — та же реплика, без лица
function quoteHTML(app, mono) {
  const st = app.store.state.settings, now = new Date(), name = st.profile && st.profile.name;
  const hello = greet(now.getHours()) + (name ? ', ' + name : '');
  const q = isOn(st, 'quote') ? quoteAt(dayIndex(), getLang(), setsOf(st), st.quoteBooks || []) : {};
  return '<div class="' + (mono ? 'mvo' : 'hvoice') + (hasMascot() ? '' : ' nomascot') + '" aria-live="polite">' + (hasMascot() ? '<button class="mascotb" ' + (app.ai && app.ai.ready() ? 'data-act="aichat"' : 'data-mascot') + ' aria-label="' + esc(t(app.ai && app.ai.ready() ? 'ai.open' : 'mascot.aria')) + '">' + mascotSVG(moodNow(app), { size: mono ? 52 : 56, ring: !mono }) + '</button>' : '') +
    '<p class="' + (mono ? 'mquote' : 'hquote') + '">' + pleaHTML(app, 'mplea') + esc(hello) + (q.text ? '. ' + esc(q.text) : '!') + (q.ref ? '<span class="qref">' + esc(q.ref) + '</span>' : '') + '</p></div>';
}
// «Минимал»: только самое нужное — у раздела нет заголовка, остаются действия (справа)
const mhead = (title, actions = '') => (actions ? '<div class="mhd"><span class="mact">' + actions + '</span></div>' : '');

function homeMonoHTML(app) {
  const st = app.store.state.settings, plain = !!st.toolsOnly, P = {};
  P.voice = '<div class="mvoice">' + quoteHTML(app, true) + '</div>';
  if (!plain) {
    const w = weekData(app.store.sessions()), wp = weekPlan(st), goal = wp.goal, p = w.total / Math.max(1, goal), today = weekday(Date.now()), WD = weekdays();
    P.week = '<button class="mweek" data-pp="' + (st.configured ? 'stats' : 'week') + '"><span class="mbig num' + (trackMode(st) === 'strict' ? ' goldshine' : '') + '">' + fmtDur(w.total) + '</span>' +
      '<span class="mof num">/ ' + fmtDur(goal) + '</span></button><div class="mline"><i style="width:' + Math.min(100, p * 100) + '%"></i></div>' +
      '<div class="mdays">' + WD.map((d, i) => '<span class="' + (w.per[i] > 0 ? 'done' : wp.off[i] ? 'off' : wp.days[i] ? 'plan' : 'rest') + (i === today ? ' today' : '') + '">' + d + '</span>').join('') + '</div>' +
      (wp.now ? '<p class="moff">' + esc(offText(wp.now)) + '</p>' : '');
    if (isOn(st, 'mastery')) {
      // «Минимал»: лиг нет — только камень с дороги, который с часами занятий круглеет (src/ui/stone.js)
      const all = app.store.sessions(), sec = leagueHours(app) * 3600;
      P.league = '<div class="mstone"><canvas data-stone="home" role="button" tabindex="0" aria-label="' + esc(t('stone.title') + ', ' + fmtDur(sec)) + '"></canvas>' +
        '<div class="mstxt"><span class="msval num">' + fmtDur(sec) + '</span></div></div>' +
        (isOn(st, 'streak') && streakInfo(all, st).weeks ? '<div class="mtags"><button data-act="streak">' + esc(tn('streak.weeks', streakInfo(all, st).weeks)) + '</button></div>' : '');
    }
  }
  P.reading = readingCard(app, true);
  P.study = studyCard(app);
  P.start = '<button class="mcta" data-act="free"><i class="bareic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg></i><span>' + t(plain ? (app.active && app.sounding() ? 'home.wsResume' : 'home.ws') : app.active && app.sounding() ? 'home.resume' : 'home.start') + '</span></button>';
  // всё приложение — значками на одной странице, без подписей (решение автора 28.10.2026): календарь, студия, Библия,
  // все инструменты; порядок — удержать и перенести (settings.monoGrid), название — в подсказке и для чтения с экрана
  P.quick = '<div class="mtools mall">' + monoItems(st).map((id) => {
    const page = isPage(id), m = page ? null : moduleById(id), name = page ? pageName(id) : moduleName(m);
    return '<button data-open-tool="' + id + '" aria-label="' + esc(name) + '" title="' + esc(name) + '"><span class="mcirc">' + (page ? TAB_ICONS[id] : m.icon) + '</span></button>';
  }).join('') + '</div>';
  P.events = nextEventsHTML(app);
  const songs = app.store.songs();
  const sm = songStatsMap(app.store.sessions()), rec = songs.map((s) => ({ s, st: sm.of(s.id) })).sort((a, b) => (b.st.last || b.s.createdAt) - (a.st.last || a.s.createdAt)).slice(0, 6);
  P.songs = mhead(t('home.continue'), '<button class="mbtn" data-act="addSong" aria-label="' + esc(t('home.firstSong')) + '">' + IC.plus + '</button><button class="mbtn" data-tab="library" aria-label="' + esc(t('home.allSongs')) + '">' + ARROW + '</button>') +
    (rec.length ? '<div class="mlist">' + rec.map(({ s, st: ss }) => '<div class="mrow"><button data-song="' + s.id + '"><span class="mt">' + esc(s.title) + '</span>' +
    (!plain && ss.total ? '<span class="mm num">' + fmtDur(ss.total) + '</span>' : s.artist ? '<span class="mm">' + esc(s.artist) + '</span>' : '') + '</button>' +
    '<button class="mplay" data-play="' + s.id + '" aria-label="' + esc(t('home.playSong', { title: s.title })) + '">' + ARROW + '</button></div>').join('') + '</div>'
    : '');
  return '<div class="mono-home">' + topbar(logoHTML() + headRight(app), '') + blocks(st, P) + '</div>';
}

// Перерыв по расписанию: «Перерыв до 20 нояб.» (или своё название перерыва)
function offText(o) {
  const [y, m, d] = o.to.split('-').map(Number), loc = getLang() === 'uz' ? 'uz-Latn' : getLang();
  return t('home.offTill', { title: o.title || t('plan.break'), d: new Date(y, m - 1, d).toLocaleDateString(loc, { day: 'numeric', month: 'short' }) });
}


// До цели — коротко, чтобы влезло в кольцо: «5 ч», «40 мин», «4:30»
function shortDur(sec) {
  const m = Math.max(0, Math.ceil(sec / 60)), h = Math.floor(m / 60), r = m % 60;
  return h && r ? h + ':' + String(r).padStart(2, '0') : h ? t('time.h', { n: h }) : t('time.m', { n: r });
}

function firstHTML() {
  const go = (open, name, sub, cls = '') => '<button class="hfb' + cls + '" ' + open + '><b>' + esc(t(name)) + '</b><small>' + esc(t(sub)) + '</small></button>';
  return '<div class="hfirst"><div class="hfey">' + esc(t('first.eyebrow')) + '</div><h2 class="hfh">' + esc(t('first.title')) + '</h2><p class="hfp">' + esc(t('first.text')) + '</p>' +
    '<div class="hfgo">' + go('data-open-tool="tuner"', 'first.tuner', 'first.tunerSub', ' main') + go('data-open-tool="metro"', 'first.metro', 'first.metroSub') + go('data-act="addSong"', 'first.song', 'first.songSub') + go('data-open-tool="ear"', 'first.ear', 'first.earSub') + '</div>' +
    '<button class="link hfskip" data-act="firsthide">' + esc(t('first.hide')) + '</button></div>';
}
// День недели (слово автора 30.11.2026): кольцо делится цветами видов занятий (песни, техника, слух и ритм, чтение) по доле дневной нормы,
// под кольцом — минуты; пустой день — пунктир, не плановый — как прежде
const dayMin = (sec) => { const m = Math.round(sec / 60); return !m ? '' : m < 60 ? String(m) : Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
function dayCell(name, i, sec, cat, daily, todayCls, state, title) {
  let arcs = '';
  if (sec > 0) {
    const r = 12, c = 2 * Math.PI * r, base = Math.max(daily, sec * 0.3, 1);
    let off = 0;
    CAT_KEYS.forEach((k) => { const v = cat[k] || 0; if (!v) return; const len = Math.min(v / base, 1 - off / c) * c; arcs += '<circle class="wc wc-' + k + '" cx="16" cy="16" r="' + r + '" stroke-dasharray="' + Math.max(len - 1, 0.1).toFixed(1) + ' ' + c.toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 16 16)"/>'; off += len; });
  }
  const full = sec > 0 && daily > 0 && sec >= daily;
  return '<span class="day wk ' + state + todayCls + '" title="' + esc(title) + '"><span class="d"><svg viewBox="0 0 32 32" aria-hidden="true"><circle class="wb" cx="16" cy="16" r="12"/>' + arcs + '</svg>' + (full ? '<i class="wfull">' + CHK + '</i>' : '') + '</span>' + name + '<span class="wm num">' + dayMin(sec) + '</span></span>';
}
export function homeHTML(app) {
  if (app.store.state.settings.uiStyle === 'mono') return homeMonoHTML(app);
  // новичку — своя главная: один урок, время, четыре кнопки, неделя (макет 28.11.2026); правка блоков ему не нужна
  if (beginnerOf(app.store.state.settings) && !app.store.state.settings.toolsOnly && !EDIT) return homeBeginnerHTML(app);
  const st = app.store.state.settings, w = weekData(app.store.sessions()), wp = weekPlan(st), goal = wp.goal, p = w.total / Math.max(1, goal);
  const today = weekday(Date.now()), plan = wp.days, WD = weekdays(), P = {};
  // «Только инструменты»: без недели, цели и лиги — сразу рабочее место и инструменты
  const plain = !!st.toolsOnly;
  P.voice = quoteHTML(app, false);
  // лига — вторым кольцом в той же плитке (решение автора 28.10.2026): путь до следующего самоцвета, камень внутри;
  // в правке главной — отдельным блоком, чтобы его можно было убрать или переставить
  // и в правке главной камень остаётся там, где он живёт, — кольцом в плитке недели (слово автора 14.11.2026); убрать его —
  // крестик на самом кольце; убранный камень лежит в «Убрано» и возвращается касанием
  const gemIn = !plain && isOn(st, 'mastery') && !homeLayout(st).off.has('league');
  const daily = wp.goal / Math.max(1, plan.filter(Boolean).length), cats = weekCats(app.store.sessions());
  const dayGoal = goalOf(st, app.store.songs()), dayDone = dayGoal ? goalDone(app.store.sessions(), dayGoal.id) : false; // цель дня (произведение), не путать с целью недели goal
  // Виджет недели — одна кликабельная карточка (слово автора 25.11.2026): кольцо — дни и цель, числа и дни — статистика,
  // камень — свой экран. Подписи «Настроить…» нет; строка остаётся только при перерыве и пока неделя не настроена
  const ringLabel = t('home.ringAria', { p: Math.round(p * 100) });
  if (!plain) P.week = '<div class="hcard hweek' + (gemIn ? ' hwgem' : '') + '"><div class="hrow"><button class="hrb" data-pp="week" aria-label="' + esc(t('home.ringOpen')) + '">' + goalRing(p, true, ringLabel, { cap: t('home.goalCap'), v: p >= 1 ? '✓' : Math.round(p * 100) + ' %' }) + '</button><div class="htxt"><button class="htb" data-pp="stats" aria-label="' + esc(t('home.stats')) + '"><span class="l2 hwl">' + t('home.week') +
    '</span><span class="big num' + (trackMode(st) === 'strict' ? ' goldshine' : '') + '">' + fmtDur(w.total) + '</span><span class="l2 hwl">' + t('home.of', { goal: fmtDur(goal) }) + (p > 1 ? t('home.over') : p >= 1 ? t('home.met') : '') + '</span></button>' +
    streakPill(app) + '</div>' + (gemIn ? gemRing(app) : '') + '</div>' +
    '<button class="days hdays" data-pp="stats" aria-label="' + esc(t('home.stats')) + '">' + WD.map((d, i) => dayCell(d, i, w.per[i], cats[i], daily, i === today ? ' today' : '', w.per[i] > 0 ? 'done' : wp.off[i] ? 'off' : plan[i] ? 'plan' : 'rest',
      w.per[i] ? fmtDur(w.per[i]) : wp.off[i] ? offText(wp.off[i]) : plan[i] ? t('home.dayPlan') : t('home.dayRest'))).join('') + '</button>' +
    (wp.now ? '<button class="hlink" data-pp="stats">' + esc(offText(wp.now)) + ' ›</button>' : '') + '</div>';
  // Карточка недели — одна цель касания (разбор экранов, 14.12.2026): вся карточка открывает экран «Неделя» (weekSheet), где
  // собраны цель и дни, статистика, камень, ударный режим и календарь. Внутренние кнопки остаются для вида, но касание
  // и клавиатура идут в одну кнопку поверх карточки. В правке главной — как было (там касания блоков всё равно не работают)
  if (!plain && !EDIT) {
    P.week = P.week.replace(/<button (?![^>]*data-hbe)/g, '<button tabindex="-1" aria-hidden="true" ').replace(/role="button" tabindex="0"/g, 'aria-hidden="true"')
      .replace(/<\/div>$/, '<button class="hwgo" data-act="week" aria-label="' + esc(t('wk.aria', { t: fmtDur(w.total), g: fmtDur(goal) })) + '"><i aria-hidden="true">›</i></button></div>');
    P.week = P.week.replace('class="hcard hweek', 'class="hcard hweek hweek1');
    // событие сегодня — одна строка под неделей, она же вход в календарь
    const ev = todayEvents(app);
    if (ev.length) P.week += '<button class="htodayev" data-tab="calendar" aria-label="' + esc(t('cal.title') + ': ' + t('home.todayEv', { time: ev[0].time, title: ev[0].title })) + '"><span class="hteic" aria-hidden="true">◷</span><span class="grow">' +
      esc(t('home.todayEv', { time: ev[0].time, title: ev[0].title })) + '</span>' + (ev.length > 1 ? '<i class="hcalmore">+' + (ev.length - 1) + '</i>' : '') + '<i class="hcgo" aria-hidden="true">›</i></button>';
  }
  P.league = gemIn ? '' : gemRow(app);
  P.reading = ''; // чтение дня — строка виджета «Сегодня» (P.study), слово автора 30.11.2026
  P.today = plain ? '' : courseHTML(app, dayGoal, dayDone); // виджет «Сегодня» — отдельный блок, по умолчанию убран
  P.study = homeworkCard(app) + classCard(app); // у ученика — «Домашка» от учителя, у учителя — сводка по ученикам // учёба: учебник, слух, ритм — часы в неделю
  // Главная кнопка — свободная практика (слово автора 25.11.2026); есть цель на сегодня и она не сыграна — «Начать «название»», рядом
  // маленькая «Свободно»; рядом всегда «Сцена». Отдельной полосы «Сцена» нет
  const PL = '<i class="bareic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg></i>';
  const live = !!app.active && !!app.sounding(); // занятие на виду — только пока что-то звучит; свёрнутое молчит
  const goalGo = !plain && dayGoal && !dayDone && !live;
  const warmNow = !plain && !live && !!warmPending(st); // идёт занятие, разогрев ещё не предлагали: вместо «Свободной практики» — «Разогрев»
  P.start = '<div class="hstart">' + (goalGo
    ? '<button class="hcta" data-play="' + dayGoal.id + '">' + PL + '<span>' + esc(t('home.startSong', { title: dayGoal.title })) + '</span></button><button class="hfree" data-act="free">' + esc(t(warmNow ? 'home.warm' : 'home.freeSmall')) + '</button>'
    : '<button class="hcta" data-act="free">' + PL + '<span>' + t(plain ? (live ? 'home.wsResume' : 'home.ws') : live ? 'home.resume' : warmNow ? 'home.warm' : 'home.freeStart') + '</span></button>') +
    '<button class="hstage" data-act="stage">' + STAGE_IC + '<span>' + t('stage.btn') + '</span></button></div>';
  const q = quickList(st);
  // Быстрый доступ — только значки, без заголовка и «Изменить» (слово автора 25.11.2026); правка — удержанием значка (toolHoldMenu)
  // ряд из четырёх-пяти инструментов, один тон, подпись под значком; последняя кнопка — «Ещё» (вкладка «Инструменты»)
  P.quick = radialOn(st) ? '' : '<div class="qgrid qgrid2" style="--n:' + Math.max(1, q.length) + '">' + q.map((id) => { const m = moduleById(id), nm = toolLabel(st, m); return '<button class="qbtn" data-open-tool="' + id + '" aria-label="' + esc(nm) + '" title="' + esc(nm) + '" style="--c:' + m.color + ';--on:' + (m.on || '#fff') + '"><span class="qic">' + m.icon + '</span><span class="qlb">' + esc(nm) + '</span></button>'; }).join('') + '</div>';
  P.bible = bibleWidget(app); // «Библия» под панелью дня: чтение по плану, последнее место или стих дня (слово автора 13.12.2026)
  P.events = ''; // события дня — в панели «Сегодня» внутри карточки недели (слово автора 25.11.2026: отдельной строки календаря нет)
  const songs = app.store.songs();
  const sm = songStatsMap(app.store.sessions()), rec = songs.map((s) => ({ s, st: sm.of(s.id) })).sort((a, b) => (b.st.last || b.s.createdAt) - (a.st.last || a.s.createdAt)).slice(0, 4);
  // Песни — плоский список в стиле списка сцены, без панелей (слово автора 25.11.2026): кнопка «играть» слева, название, пометка, тональность и темп справа
  P.songs = '<div class="hhdr hsm"><span>' + t(rec.length ? 'home.continue' : 'songs.title') + '</span>' + (songs.length > 4 ? '<button class="link" data-tab="library">' + t('home.allSongs') + '</button>' : '') + '</div>' +
    (!rec.length ? '<button class="hfirst" data-act="addSong"><span class="hfic" aria-hidden="true">' + IC.plus + '</span><span class="grow"><b>' + t('home.firstSong') + '</b><span class="l2">' + t('home.firstSongSub') + '</span></span></button>'
    : '<div class="hsl">' + rec.map(({ s, st: ss }) => {
      const sub = plain ? s.artist || '' : ss.last ? relDay(ss.last) + ', ' + fmtDur(ss.total) : t('home.notPlayed');
      const meta = [s.key || '', s.targetBpm || s.currentBpm || ''].filter(Boolean).join(' · ');
      // строка песни — одна цель (разбор экранов, 14.12.2026): касание — занятие с песней, удержание — то же меню, что в «Песнях»
      return '<div class="hsr hsr1"><button class="hsrb" data-song="' + s.id + '" aria-label="' + esc(t('home.playSong', { title: s.title })) + '"><span class="g"><b>' + esc(s.title) +
        '</b><small>' + esc(sub) + '</small></span>' + tempoPb(s) + (meta ? '<span class="m num">' + esc(meta) + '</span>' : '') + '</button></div>';
    }).join('') + '</div>');
  // «Первое занятие за минуту» (разбор 27.11.2026): пока занятий не было — один вопрос о цели вместо россыпи кнопок;
  // выбор открывает нужный инструмент. После первого занятия и по «Скрыть» блока нет
  P.first = !plain && !st.firstHide && !app.store.sessions().length ? firstHTML() : '';
  return topbar(logoHTML() + headRight(app), '') + '<div class="hlist">' + updSlot(app) + levelUpHTML(app) + blocks(st, P) + '</div>';
}

// Виджет «Сегодня» — сегодняшнее расписание одним блоком (слово автора 30.11.2026): цель дня, события из календаря, учебник и тренажёры,
// чтение дня. Кольцо слева — сколько шагов дня сделано (шаги: цель дня, строки учебника и тренажёров с недельной целью, чтение).
// Касание строки открывает своё: цель — выбор произведения, событие — календарь, строка — инструмент, чтение — Библию
const BOOK_IC = '<svg viewBox="0 0 24 24"><path d="M4 5.5C7 4.5 9.5 5 12 7c2.5-2 5-2.5 8-1.5V19c-3-1-5.5-.5-8 1.5C9.5 18.5 7 18 4 19V5.5zM12 7v13.5"/></svg>';
function readingRow(app) {
  const st = app.store.state.settings;
  if (!st.church || !app.bible) return null;
  const r = app.bible.today();
  if (!r) return { html: '<button class="hcrow" data-pp="bible"><span class="hcchk" aria-hidden="true"></span><span class="hcic" aria-hidden="true">' + BOOK_IC + '</span><span class="grow"><b>' + t('read.title') + '</b><span class="hsub">' + t('read.noPlan') + '</span></span><u class="hcgo">' + t('read.pick') + ' ›</u></button>', done: false, count: false };
  const nm = r.norm, all = r.done === r.keys.length, next = nextOf(app.bible.st(), r);
  const ok = nm ? (r.kind === 'min' ? r.min >= r.n : !!r.status.todayDone) : all;
  const status = nm ? (r.kind === 'min' ? t('read.normMin', { done: r.min, n: r.n }) : ok ? t('read.done') : t('read.progress', { done: r.status.today, n: r.n })) : all ? t('read.done') : t('read.progress', { done: r.done, n: r.keys.length });
  return { html: '<button class="hcrow' + (ok ? ' ok' : '') + '" data-act="bible" data-key="' + (next || '') + '"><span class="hcchk" aria-hidden="true">' + (ok ? '✓' : '') + '</span><span class="hcic" aria-hidden="true">' + BOOK_IC + '</span><span class="grow"><b>' + t('read.today') + ' · ' + esc(r.keys.length ? refText(r.keys) : t('read.free')) + '</b><span class="hsub">' + status + '</span></span></button>', done: ok, count: true };
}
function courseHTML(app, goal, gdone) {
  const sug = goal ? null : suggestGoal(app.store.state.songs, app.store.state.sessions);
  const ev = todayEvents(app), lang = getLang() === 'uz' ? 'uz-Latn' : getLang(), day = new Date().toLocaleDateString(lang, { weekday: 'long' });
  const stu = studyStepRows(app), rd = readingRow(app);
  let done = stu.done, total = stu.total;
  if (goal) { total++; if (gdone) done++; }
  if (rd && rd.count) { total++; if (rd.done) done++; }
  const goalRow = goal
    ? '<button class="hcrow' + (gdone ? ' ok' : '') + '" data-act="goal"><span class="hcchk" aria-hidden="true">' + (gdone ? '✓' : '') + '</span><span class="hcic" aria-hidden="true">★</span><span class="grow"><b>' + esc(t(gdone ? 'home.goalDone' : 'home.goalIs', { title: goal.title })) + '</b></span><i class="hcgo" aria-hidden="true">›</i></button>'
    : '<button class="hcrow" data-act="goal"><span class="hcchk" aria-hidden="true"></span><span class="hcic" aria-hidden="true">★</span><span class="grow"><b>' + esc(t('home.goalNone')) + '</b></span><u class="hcgo">' + esc(t('home.goalPick')) + ' ›</u></button>' +
      (sug ? '<button class="hcrow sug" data-act="goalsug" data-song="' + esc(sug.id) + '"><span class="hcchk" aria-hidden="true"></span><span class="hcic" aria-hidden="true"></span><span class="grow"><b>' + esc(t('home.goalSug', { title: sug.title })) + '</b></span><u class="hcgo">' + esc(t('home.goalTake')) + ' ›</u></button>' : '');
  const evRows = ev.slice(0, 3).map((e) => '<button class="hcrow ev" data-tab="calendar"><span class="hcchk" aria-hidden="true"></span><em class="num hct">' + esc(e.time) + '</em><span class="grow"><b>' + esc(e.title) + '</b></span></button>').join('') +
    (ev.length > 3 ? '<span class="htmore">' + esc(t('home.moreEv', { n: ev.length - 3 })) + '</span>' : '');
  const r = 20, c = 2 * Math.PI * r;
  const ring = total ? '<svg class="hcring" viewBox="0 0 48 48" role="img" aria-label="' + done + ' / ' + total + '"><circle cx="24" cy="24" r="' + r + '" class="b"/><circle cx="24" cy="24" r="' + r + '" class="f" stroke-dasharray="' + (c * done / total).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 24 24)"/><text x="24" y="28" text-anchor="middle">' + done + '/' + total + '</text></svg>' : '';
  return '<div class="hcourse"><div class="hcdh">' + ring + '<button class="hcdt" data-tab="calendar" aria-label="' + esc(t('cal.title')) + '"><b>' + esc(t('home.today')) + '</b><span>' + esc(day) + '</span></button><button class="hsset" data-act="studyset" aria-label="' + esc(t('study.hours')) + '">⋯</button></div>' +
    goalRow + evRows + stu.html + (rd ? rd.html : '') + '</div>';
}

// Выбор цели на день: свои песни, недавние первыми; «Убрать цель»
export function goalSheet(app, done = () => {}) {
  const st = app.store.state.settings, songs = app.store.songs(), sm = songStatsMap(app.store.sessions()), cur = goalOf(st, songs);
  const list = songs.map((s) => ({ s, last: sm.of(s.id).last || s.createdAt || 0 })).sort((a, b) => b.last - a.last);
  const api = sheet(() => snav(t('home.goalTitle')) + (list.length
    ? '<div class="group">' + list.map(({ s }) => '<button class="cell" data-goal="' + s.id + '"><span class="grow" style="text-align:left"><b>' + esc(s.title) + '</b>' + (s.artist ? '<span class="bksub">' + esc(s.artist) + '</span>' : '') + '</span>' + (cur && cur.id === s.id ? '<span class="num">✓</span>' : '') + '</button>').join('') + '</div>'
    : '<p class="ftr">' + esc(t('home.goalEmpty')) + '</p>') +
    (cur ? '<div class="group" style="margin-top:12px"><button class="cell act danger center" data-goal="">' + esc(t('home.goalClear')) + '</button></div>' : ''),
  (el) => el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-goal]'); if (!b) return;
    if (b.dataset.goal) setGoal(st, b.dataset.goal); else clearGoal(st);
    app.store.settingsChanged(); api.close(); done();
  }));
}

// Одно предложение повысить уровень (слово автора 25.11.2026): без давления, «Не сейчас» больше не спрашивает про этот уровень
function levelUpHTML(app) {
  const st = app.store.state.settings, want = levelUpOffer(st, app.store.sessions());
  if (!want) return '';
  return '<div class="hcard hlvl"><div class="grow"><b>' + esc(t('lvlup.title', { lv: t('level.' + want) })) + '</b><div class="l2">' + t('lvlup.text') + '</div></div>' +
    '<div class="hlvlb"><button class="btn fill" data-act="lvlup" data-v="' + want + '">' + t('lvlup.yes') + '</button><button class="link" data-act="lvlno" data-v="' + want + '">' + t('lvlup.no') + '</button></div></div>';
}

// Долгое нажатие на инструмент (главная — быстрый доступ, вкладка «Инструменты»): меню у кнопки —
// открыть, сдвинуть левее/правее, убрать с главной или добавить, вся панель, инструкция
const HI = {
  open: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  left: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M8 12h8"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M8 12h8M12 8v8"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 7h10M4 12h16M4 17h7"/><circle cx="17" cy="7" r="2"/><circle cx="14" cy="17" r="2"/></svg>',
  help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.5M12 16.8v.2"/></svg>',
};
export function toolHoldMenu(app, btn, rerender, open) {
  const st = app.store.state.settings, id = btn.dataset.openTool, m = moduleById(id);
  if (isPage(id)) { pageHoldMenu(app, btn, rerender); return; }
  if (!m) return;
  if (btn.closest('.mall')) { holdMenu(btn, [{ icon: HI.open, label: t('hold.open'), run: () => open(id) }, { icon: HI.help, label: t('hold.help'), run: () => showHelp(app, m) }], moduleName(m)); return; } // «Минимал»: порядок — переносом
  const onHome = !!btn.closest('.qgrid'), vis = quickList(st), i = vis.indexOf(id), inQuick = i >= 0;
  const save = (q) => { st.quick = q; app.store.settingsChanged(); rerender(); };
  // меню плитки — четыре строки (разбор экранов 14.12.2026): «Открыть», «В веер» / «Убрать из веера», «Инструкция», «Скрыть».
  // Порядок — переносом (удержать и вести), на главной ещё «Вся панель»; выключить инструмент совсем — «Настройки → Модули и функции»
  // (прежние «Левее», «Правее» и красное «Выключить инструмент» рядом с «Убрать из списка» убраны)
  const items = [{ icon: HI.open, label: t('hold.open'), run: () => open(id) }];
  if (inQuick) items.push({ icon: HI.minus, label: t('hold.unquick'), danger: onHome, run: () => save((st.quick || QUICK_DEF).filter((x) => x !== id)) });
  else items.push({ icon: HI.plus, label: t('hold.quick'), run: () => { if (vis.length >= QUICK_MAX) { toast(t('quick.max', { max: QUICK_MAX })); return; } save((st.quick || QUICK_DEF).concat(id)); toast(t('hold.added')); } });
  if (onHome) items.push({ icon: HI.edit, label: t('hold.edit'), run: () => quickEdit(app, rerender) });
  items.push({ icon: HI.help, label: t('hold.help'), run: () => showHelp(app, m) });
  // вкладка «Инструменты»: «Скрыть» — убрать из списка (вернуть — внизу вкладки, как прежде)
  if (!onHome) {
    const T = toolsTab(st);
    items.push({ icon: HI.minus, label: t('tools.hide'), danger: true, run: () => { T.off.add(id); setToolsTab(st, T); app.store.settingsChanged(); rerender(); toast(t('tools.hiddenToast')); } });
  }
  holdMenu(btn, items, moduleName(m));
}

// Страница ядра («Песни», «Календарь») карточкой в «Инструментах» или значком «Минимала»: открыть, левее, правее
function pageHoldMenu(app, btn, rerender) {
  const st = app.store.state.settings, id = btn.dataset.openTool, T = toolsTab(st), j = T.shown.indexOf(id);
  const tmove = (d) => { const a = T.order.indexOf(id), b = T.order.indexOf(T.shown[j + d]); [T.order[a], T.order[b]] = [T.order[b], T.order[a]]; setToolsTab(st, T); app.store.settingsChanged(); rerender(); };
  const items = [{ icon: HI.open, label: t('hold.open'), run: () => app.go(id) }];
  if (btn.closest('.mall')) { holdMenu(btn, items, pageName(id)); return; }
  if (j > 0) items.push({ icon: HI.left, label: t('hold.left'), run: () => tmove(-1) });
  if (j >= 0 && j < T.shown.length - 1) items.push({ icon: HI.right, label: t('hold.right'), run: () => tmove(1) });
  holdMenu(btn, items, pageName(id));
}

// Быстрый доступ: до 8 инструментов, порядок — перетаскиванием по удержанию или стрелкой
export function quickEdit(app, rerender) {
  const st = app.store.state.settings, sel = () => (st.quick || QUICK_DEF).slice();
  const row = (id, on, i) => {
    const m = moduleById(id);
    return '<div class="cell"' + (on ? ' data-q-row="' + id + '"' : '') + '><span class="ticon" style="--tc:' + m.color + ';--on:' + (m.on || '#fff') + '">' + m.icon + '</span><span class="grow">' + esc(toolLabel(st, m)) + '</span>' +
      (on ? (i > 0 ? '<button class="ic sm plain" data-qu="' + id + '" aria-label="' + t('quick.up') + '">' + IC.up + '</button>' : '') +
        '<button class="ic sm plain" data-qr="' + id + '" aria-label="' + t('quick.remove') + '" style="color:var(--red)">' + IC.minus + '</button>'
        : '<button class="ic sm plain" data-qa="' + id + '" aria-label="' + t('quick.add') + '" style="color:var(--ok)">' + IC.plus + '</button>') + '</div>';
  };
  const body = () => {
    const q = sel().filter((id) => isOn(st, id) && moduleById(id) && !moduleById(id).tab && !moduleById(id).inner), rest = modules.filter((m) => !m.tab && !m.inner && !isAbsorbed(st, m)).map((m) => m.id).filter((id) => isOn(st, id) && !q.includes(id));
    return snav(t('home.quick')) + '<div class="hdr" style="margin-top:4px">' + t('quick.onHome', { n: q.length, max: QUICK_MAX }) + '</div><div class="group">' +
      (q.length ? q.map((id, i) => row(id, true, i)).join('') : '<div class="cell l2">' + t('quick.empty') + '</div>') + '</div>' +
      (rest.length ? '<div class="hdr">' + t('quick.canAdd') + '</div><div class="group">' + rest.map((id) => row(id, false)).join('') + '</div>' : '') +
      '<div class="group" style="margin-top:12px"><div class="cell"><span class="grow">' + esc(t('fan.on')) + '</span>' + sw('fanon', radialOn(st), t('fan.on')) + '</div>' + (radialOn(st) ? '<div class="cellcol"><span>' + esc(t('fan.sens')) + '</span><div style="margin-top:8px">' + seg('fansens', [['low', t('fan.sens.low')], ['mid', t('fan.sens.mid')], ['high', t('fan.sens.high')]], st.fanSens || 'mid', t('fan.sens')) + '</div></div>' : '') + '</div>';
  };
  sheet(body, (el, sh) => {
    // удержать строку и вести вверх-вниз — новый порядок (выключенные инструменты — на своих местах в конце)
    sortable(el, '[data-q-row]', 'data-q-row', (ids) => { st.quick = ids.concat(sel().filter((x) => !ids.includes(x))); app.store.settingsChanged(); sh.update(); rerender(); });
    el.addEventListener('change', (e) => { if (e.target.dataset.sw === 'fanon') { st.radial = e.target.checked; app.store.settingsChanged(); rerender(); sh.update(); } });
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-seg="fansens"] [data-v]'); if (b) { st.fanSens = b.dataset.v; app.store.settingsChanged(); sh.update(); } });
    el.addEventListener('click', (e) => {
      const g = (s) => e.target.closest(s);
      let b, q = sel();
      if ((b = g('[data-qa]'))) { if (q.length >= QUICK_MAX) { toast(t('quick.max', { max: QUICK_MAX })); return; } q.push(b.dataset.qa); }
      else if ((b = g('[data-qr]'))) q = q.filter((x) => x !== b.dataset.qr);
      else if ((b = g('[data-qu]'))) { const i = q.indexOf(b.dataset.qu); if (i > 0) [q[i - 1], q[i]] = [q[i], q[i - 1]]; }
      else return;
      st.quick = q;
      app.store.settingsChanged();
      sh.update();
      rerender();
    });
  });
}

// Экран «Неделя» (разбор экранов, 14.12.2026; как «Активность» в iOS): то, что раньше открывалось касанием разных частей
// карточки недели, — одним списком. Настройки занятия сюда не попадают
export function weekSheet(app) {
  const st = app.store.state.settings, w = weekData(app.store.sessions()), wp = weekPlan(st), plan = wp.days.filter(Boolean).length, done = w.per.filter((x) => x > 0).length;
  const WD = weekdays(), dname = WD.filter((d, i) => wp.days[i]).join(', ');
  const s = isOn(st, 'streak') ? streakInfo(app.store.sessions(), st) : null, gem = isOn(st, 'mastery') && !homeLayout(st).off.has('league');
  const ev = todayEvents(app);
  const cell = (k, name, sub) => '<button class="cell" data-wk="' + k + '"><span class="grow">' + esc(name) + (sub ? '<span class="psub">' + esc(sub) + '</span>' : '') + '</span><span class="val" aria-hidden="true">›</span></button>';
  const api = sheet(() => snav(t('wk.title')) +
    '<div class="wkhero"><div class="num wkbig">' + esc(fmtDur(w.total) + ' ' + t('home.of', { goal: fmtDur(wp.goal) })) + '</div>' +
    (plan ? '<div class="l2">' + esc(t('wk.days', { d: done, n: plan })) + '</div>' : '') + '</div>' +
    '<div class="group">' + cell('goal', t('wk.goal'), fmtDur(wp.goal) + (dname ? ' · ' + dname : '')) + cell('stats', t('wk.stats'), t('wk.statsSub')) + '</div>' +
    (gem || s ? '<div class="hdr">' + esc(t('wk.awards')) + '</div><div class="group">' + (gem ? cell('stone', t('stone.title'), fmtDur(leagueHours(app) * 3600)) : '') + (s ? cell('streak', t('streak.title'), tn('streak.weeks', s.weeks)) : '') + '</div>' : '') +
    '<div class="hdr">' + esc(t('home.today')) + '</div><div class="group">' + cell('cal', t('cal.title'), ev.length ? ev.map((e) => e.time + ' ' + e.title).join(' · ') : t('wk.calNone')) + '</div>');
  if (!api || !api.el) return;
  api.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-wk]');
    if (!b) return;
    const k = b.dataset.wk;
    api.close();
    if (k === 'goal' && app.openPanel) app.openPanel('week');
    else if (k === 'stats' && app.openPanel) app.openPanel('stats');
    else if (k === 'stone') stoneSheet(app);
    else if (k === 'streak') streakSheet(app);
    else if (k === 'cal' && app.go) app.go('calendar');
  });
}

export function streakSheet(app) {
  const st = app.store.state.settings, s = streakInfo(app.store.sessions(), st), goal = st.goalMin * 60;
  sheet(() => snav(t('streak.title')) +
    '<div class="shero2">' + FLAME + '<div class="num sbig">' + s.weeks + '</div><div class="l2">' + t('streak.inRow', { w: tn('streak.weeksWord', s.weeks) }) + '</div></div>' +
    '<div class="tiles num" style="margin-top:14px"><div class="tile"><b>' + s.best + '</b><span>' + t('streak.best') + '</span></div><div class="tile"><b>' + s.days + '</b><span>' +
    t('streak.daysPlan', { d: tn('streak.daysWord', s.days) }) + '</span></div><div class="tile"><b>' + t(s.curMet ? 'streak.yes' : 'streak.notYet') + '</b><span>' + t('streak.thisWeek') + '</span></div></div>' +
    '<div class="card"><div class="ch"><span>' + t('streak.12w') + '</span><span>' + t('streak.goal', { goal: fmtDur(goal) }) + '</span></div><div class="swk">' +
    s.met.map((m, i) => '<i class="' + (m ? 'on' : '') + (i === 11 ? ' cur' : '') + '" title="' + fmtDur(s.wt[i]) + '"><b style="height:' + Math.min(100, goal ? (s.wt[i] / goal) * 100 : 0) + '%"></b></i>').join('') + '</div></div>' +
    '<p class="ftr">' + (s.atRisk ? t('streak.atRisk') + ' ' : '') + t('streak.hint') + '</p>');
}

/* ---------- значок мастерства ---------- */

const hoursText = (h) => fmtDur(h * 3600);

const fmtNum = (h) => new Intl.NumberFormat(getLang() === 'en' ? 'en' : 'ru').format(h);
const bar = (frac, c = '') => '<div class="gbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(frac * 100) + '"' + (c ? ' style="--bc:' + c + '"' : '') + '><i style="width:' + frac * 100 + '%"></i></div>';

// Часы лиги и камня: только практика в приложении
const leagueHours = (app) => gemSec(app.store.sessions()) / 3600;

/* ---------- камень (режим «Минимал»: вместо лиг) ---------- */

// Путь камня: до километра — метры (десятками), до 10 км — с десятой, дальше — целые
export function kmText(hours) {
  const km = stoneKm(hours), nf = (n, d = 0) => new Intl.NumberFormat(getLang() === 'en' ? 'en' : 'ru', { maximumFractionDigits: d }).format(n);
  return km < 1 ? t('stone.m', { n: nf(Math.round(km * 100) * 10) }) : t('stone.km', { n: nf(km, km < 10 ? 1 : 0) });
}

// Оживить камни на экране после отрисовки (холсты с data-stone="home"); size — главная или профиль
export function mountStones(app, root) {
  const st = app.store.state.settings, h = leagueHours(app);
  mountGems(root, stoneSeed(st)); // камни лиг (обычный вид)
  root.querySelectorAll('canvas[data-stone="home"]').forEach((c) => {
    const v = stoneView(c, { seed: stoneSeed(st), hours: h, detail: 3, key: 'home', onTap: () => stoneSheet(app) });
    c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); stoneSheet(app); } });
  });
}

// Камень во весь экран: крутить, рассматривать; «Каким был» — тот же камень без единого часа
export function stoneSheet(app) {
  const st = app.store.state.settings, hrs = leagueHours(app), sec = hrs * 3600, wr = wear(hrs);
  const pct = (x) => Math.round(x * 100) + '%';
  const api = sheet(() => snav(t('stone.title')) +
    '<div class="stonefull"><canvas data-stone="full" aria-label="' + esc(t('stone.title')) + '"></canvas></div>' +
    '<div class="seg stseg" role="group" aria-label="' + esc(t('stone.title')) + '"><button data-stv="now" aria-pressed="true">' + t('stone.now') + '</button><button data-stv="then" aria-pressed="false">' + t('stone.then') + '</button></div>' +
    '<div class="tiles num" style="margin-top:14px"><div class="tile"><b>' + fmtDur(sec) + '</b><span>' + t('stone.hours') + '</span></div><div class="tile"><b>' + pct(wr.edges) + '</b><span>' + t('stone.edges') +
    '</span></div><div class="tile"><b>' + pct(roundness(wr)) + '</b><span>' + t('stone.form') + '</span></div></div>' +
    '<div class="stkm"><b class="num">' + esc(kmText(hrs)) + '</b><span>' + t('stone.path') + '</span></div>' +
    '<p class="ftr">' + t('stone.text') + '</p>');
  const root = api.el;
  const cv = root.querySelector('canvas[data-stone="full"]');
  if (!cv) return;
  const v = stoneView(cv, { seed: stoneSeed(st), hours: hrs, detail: 4, key: 'home' });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-stv]');
    if (!b) return;
    root.querySelectorAll('[data-stv]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    v.setHours(b.dataset.stv === 'then' ? 0 : hrs);
  });
}

// Камень под карточкой недели (слово автора 06.11.2026: камень из «Минимала» вместо самоцветов и в «Классике»): часы в приложении
function gemRow(app) {
  const st = app.store.state.settings;
  if (!isOn(st, 'mastery')) return '';
  const sec = leagueHours(app) * 3600;
  return '<div class="gemrow gstonerow"><canvas data-stone="home" role="button" tabindex="0" aria-label="' + esc(t('stone.title') + ', ' + fmtDur(sec)) + '"></canvas>' +
    '<span class="gtxt"><b>' + esc(t('stone.title')) + '</b><span class="l2 num">' + (sec >= 60 ? fmtDur(sec) : '') + '</span></span></div>';
}

// До следующей лиги — коротко: «ещё 9 ч», меньше часа — «ещё 40 мин»
const leftShort = (h) => (h >= 1 ? t('time.h', { n: Math.round(h) }) : t('time.m', { n: Math.max(1, Math.ceil(h * 60)) }));
// Камень в плитке недели: крутится пальцем, касание — во весь экран
function gemRing(app) {
  const sec = leagueHours(app) * 3600;
  return '<div class="hgring hgstone"><canvas data-stone="home" role="button" tabindex="0" aria-label="' + esc(t('stone.title') + ', ' + fmtDur(sec)) + '"></canvas>' +
    '<span class="hgname">' + esc(t('stone.title')) + '</span>' + (sec >= 60 ? '<span class="hgleft num">' + esc(fmtDur(sec)) + '</span>' : '') +
    (EDIT ? '<button class="hbgx" data-hbe="hide:league" aria-label="' + esc(t('hb.hide') + ': ' + t('hb.league')) + '">×</button>' : '') + '</div>';
}

export function gemSheet(app) {
  stoneSheet(app); return; // самоцветы-лиги заменены камнем (06.11.2026); ниже — прежний вид, не показывается
  const hrs = leagueHours(app), total = hrs * 3600, g = gemOf(hrs);
  // камни — объёмные, крутятся сами и пальцем (src/ui/gem3d.js); в списке вращается только текущий
  const api = sheet(() => snav(t('gem.title')) +
    '<div class="gemhero">' + gemCanvas(g.gem.id, g.frac, 180, t('gem.' + g.gem.id)) + '<div class="gname">' + t('gem.' + g.gem.id) + '</div><div class="l2 num">' + t('gem.total', { total: fmtDur(total) }) + '</div>' +
    (g.next ? bar(g.frac) + '<div class="l2" style="font-size:13px">' +
      t('gem.toNext', { name: t('gem.' + g.next.id), left: hoursText(g.left) }) + '</div>' : '<div class="l2" style="font-size:13px">' + t('gem.top') + '</div>') + '</div>' +
    '<div class="group">' + GEMS.map((x, i) => '<div class="cell gemli' + (i > g.i ? ' locked' : '') + (i === g.i ? ' cur' : '') + '">' + gemCanvas(x.id, i < g.i ? 1 : i === g.i ? g.frac : 0, 48, '', i === g.i) +
      '<span class="grow">' + t('gem.' + x.id) + (x.id === 'obsidian' ? '<span class="st l2" style="display:block;font-size:12px">' + t('gem.pro') + '</span>' : '') + '</span><span class="val num">' + t('gem.from', { h: fmtNum(x.h) }) + '</span></div>').join('') + '</div>' +
    '<p class="ftr">' + t('gem.hint') + '</p>');
  if (api && api.el) mountGems(api.el, stoneSeed(app.store.state.settings));
}

// Новая лига — одно короткое сообщение (выключается в «Уведомлениях»). Номер последней показанной лиги —
// settings.leagueSeen; в первый раз запоминается молча
export function leagueCheck(app) {
  const st = app.store.state.settings;
  if (!st.profile || st.toolsOnly || st.uiStyle === 'mono') return; // в «Минимале» лиг нет — только камень
  const g = gemOf(gemSec(app.store.sessions()) / 3600);
  if (st.leagueSeen == null || g.i < st.leagueSeen) { st.leagueSeen = g.i; app.store.settingsChanged(); return; }
  if (g.i === st.leagueSeen) return;
  st.leagueSeen = g.i;
  app.store.settingsChanged();
  if (st.rankNote !== false && isOn(st, 'mastery')) toast(t('gem.new', { name: t('gem.' + g.gem.id) }));
}

// Справка о названии: в церковном режиме — стих из Писания с адресом (решение автора), без него — значение слова и муза
const VERSE_GR = 'Ταῦτα <b>μελέτα</b>, ἐν τούτοις ἴσθι, ἵνα σου ἡ προκοπὴ φανερὰ ᾖ πᾶσιν.';
// В переводе слово, соответствующее μελέτα, отмечено **так** — выделяется жирным
const boldMarks = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
export function nameSheet(church = false) {
  sheet(() => snav(t('name.title')) +
    '<div class="namehero">' + logoHTML() + '<div class="tr">' + esc(t('name.tr')) + '</div></div>' +
    (church ? '<div class="group"><div class="cellcol"><p class="nameq" lang="grc">' + VERSE_GR + '</p>' +
      (t('name.verse') ? '<p style="margin:0 0 6px">' + boldMarks(t('name.verse')) + '</p>' : '') + '<div class="nameref">' + esc(t('name.ref')) + '</div></div></div>'
      : '<div class="group"><div class="cellcol"><p style="margin:0 0 6px">' + boldMarks(t('name.secDef')) + '</p><div class="nameref">' + esc(t('name.secRef')) + '</div></div></div>'));
}
