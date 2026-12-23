// Профиль и настройки (полноэкранная панель): статистика, неделя и цель, оформление, данные, функции;
// чат в Telegram, правовые тексты, соглашение при первом запуске.
// Перенесено из legacy/practice.html (panelRoot, renderPanel, PPAGES, weekHTML, lookHTML, dataHTML, featHTML, statsHTML,
// barsSVG, hbars, legalSheet, doExport, импорт копии).
import { pickField } from '../../ui/datepick.js';
import { Capacitor } from '@capacitor/core';
import { isDesktop } from '../desktop.js';
import { gdriveHTML, gdriveAct, gdriveShown } from './gdrivepage.js';
import { log, logErr } from '../log.js';
import { updateSheet, variantsSheet } from './update.js';
import { DEV, VARIANTS } from '../variants.js';
import { t, tn, getLang, LANGS, LANG_NAMES, loadLang } from '../../i18n/index.js';
import { foldHints, closeHint, esc, seg, sheet, snav, toast, confirm, leave, icons } from '../../ui/index.js';
// Переключатель видов с видимой подписью над ним (21.11.2026: безымянные «Выкл/4/6» в «Звуке» были непонятны)
const lseg = (n, items, v, label) => '<div class="segttl">' + esc(label) + '</div>' + seg(n, items, v, label);
import { autoMode, autoAna, autoHq, autoPower, autoLyr, pcStems } from '../autostems.js';
import { fullStems } from '../../audio/stems.js';
import { sortable } from '../../ui/hold.js';
import { isDesk } from '../../ui/desk.js';
import { goalRing, FLAME } from '../../ui/cards.js';
import { refractSupported, refractStatus } from '../../ui/liquidglass.js';
import { normStrength } from '../../ui/glassutil.js';
import { wallState, wallChoose, wallSet, wallClear, wallTune, wallRec, normGlass, DIM_MAX, BLUR_MAX } from '../wallpaper.js';
import { fmtDur } from '../format.js';
import { dayKey, weekday, weekStart } from '../time.js';
import {
  weekData, weekPlan, streakInfo, heatmap, weeklyTotals, monthSplit, totalTime, byTool, bySong, bySongField, byFreeTag, strictTime,
} from '../stats.js';
import { MONO_AVAILABLE, CORE_FEATURES, CHURCH_MODULES, isOn, setFeature, ACCENTS, accentColor, applyTheme, RIM_ON, capsOn, applyScale, uiScale, autoScale, screenShort, layoutWidth, SCALE_MIN, scaleMax, SCALE_STEP } from '../settings.js';
import { scaleOf } from '../library.js';
import { demoLeft, addDemo, removeDemo } from '../demo.js';
import { isBackup } from '../store.js';
import { exportSheet, importSheet } from './backupsheet.js';
import { playerAvailable, bgCtl, canOverlay, askOverlay } from '../player.js';
import { remindFormHTML, meleteHTML, bindMelete, mountMelete } from './melete.js';
import { planHTML, bindPlan, mountPlan, planSummary } from './plan.js';
import { setsOf, QSETS, qsetsFor } from '../quotes.js';
const QUOTE_IC = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M10 7H6a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h2v1.5A1.5 1.5 0 0 1 6.5 18H6v2h.5A3.5 3.5 0 0 0 10 16.5zm10 0h-4a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h2v1.5a1.5 1.5 0 0 1-1.5 1.5H16v2h.5a3.5 3.5 0 0 0 3.5-3.5z"/></svg>';
import { PALETTE_IDS, PALETTES, SPECIAL_PALETTES, ownPalette, OWN_DEFAULT, isHex, hueColor, onColor, TEXT_MODES, CATEGORIES, CATEGORY_HUE, categoryOf } from '../palettes.js';
import { modules, moduleById, skippedModules } from '../../modules/index.js';
import { packsHTML, bindPacks } from './packs.js';
import { moduleName } from '../modules.js';
import { AVATAR, CHEV, IC, tabIds, TAB_ICONS, TAB_MODULES, tabIcon, weekdays, mBadge } from './common.js';
import { TOS_VER, legalLang, tosChanged } from '../legal.js';
import { bgAvailable, bgStatus, bgRows, bindBg } from '../background.js';
import { guardAvailable } from '../guard.js';
import { displayAvailable, refreshMode, displayInfo } from '../display.js';
import { helpOf, showHelp, resetHelp, coreHelp, coreTopic, CORE_TOPICS } from '../help.js';
import { freeTagName, trackMode } from '../session.js';
import { dockGroups } from './session.js';
import { INSTRUMENTS, PRIOR_MAX, LEVELS, gemSec, saveProfile, newProfile, switchLevel } from '../profile.js';
import { APP_ICON_IDS, appIconSVG } from '../../ui/appicons.js';
import { iconOf, setAppIcon } from '../appicon.js';
import { mountStones, quickEdit, radialOn } from './home.js';
import { problemOf } from '../integrity.js';
import { APP_VERSION } from '../report.js';
import { PLAN_IDS, dayKeyOf } from '../reading.js';
import { planSheet } from './bibleplan.js';
import { setlistsOf } from '../guest.js';
import { WEB, SHOWCASE } from '../platform.js';
import { studentHTML, studentClick } from './studentpage.js';
import { classHTML, classClick } from './classpage.js';
import { normHTML, normClick, normChange } from './bibleread.js';
import { aiHTML, aiClick, aiChange } from './aipage.js';
import { sigSettingsHTML, sigMount, sigClick, sigChange } from './sigsettings.js';
import { studentOn } from '../student.js';
import { qrHTML } from './qrscan.js';
import { cmix } from '../../ui/cmix.js';

// Значки страниц — оттенки палитры (settings.palette)
const iconBg = (st, hue) => '--tc:' + hueColor(st, hue);
const PAGES = {
  me: ['graphite', '<svg viewBox="0 0 24 24"><circle cx="12" cy="9" r="3.6"/><path d="M5 19.5c1.4-3.2 4-4.6 7-4.6s5.6 1.4 7 4.6"/></svg>'],
  feat: ['graphite', '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="6"/><circle cx="15" cy="12" r="3.5"/></svg>'],
  homes: ['graphite', '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="5" rx="1.6"/><rect x="4" y="11" width="7" height="9" rx="1.6"/><rect x="13" y="11" width="7" height="9" rx="1.6"/></svg>'],
  tabs: ['graphite', '<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 15.5h17M9.2 15.5v4M14.8 15.5v4"/></svg>'],
  fan: ['graphite', '<svg viewBox="0 0 24 24"><path d="M12 20V12M12 12 6.3 6.3M12 12h-8M12 12l5.7-5.7M12 12h8M12 12V4"/><circle cx="12" cy="12" r="1.6"/></svg>'],
  stats: ['orange', '<svg viewBox="0 0 24 24"><path d="M5 20v-6M10 20V9M15 20v-8M20 20V5"/></svg>'],
  week: ['orange', '<svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M9 3.5v4M15 3.5v4"/></svg>'],
  sess: ['orange', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M10 8.6v6.8l5.4-3.4z"/></svg>'],
  mascot: ['purple', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M7.5 10q2.2-2.6 4.5 0q2.3-2.6 4.5 0M10.6 11.6v2.4q1.4 1 2.8 0v-2.4M12 15v1.6M9.5 17.2q2.5 1.4 5 0"/></svg>'],
  notif: ['orange', '<svg viewBox="0 0 24 24"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>'],
  look: ['graphite', '<svg class="ic-look" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" style="fill:currentColor"/></svg>'],
  help: ['blue', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.6M12 16.8v.2"/></svg>'],
  gdrive: ['blue', '<svg viewBox="0 0 24 24"><path d="M8.2 4h7.6l5 8.7-3.8 6.6H7l-3.8-6.6zM8.2 4l5 8.7h7.6M3.2 12.7h10M13.2 12.7L9.4 19.3"/></svg>'],
  link: ['blue', '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="13" height="9.5" rx="1.6"/><path d="M6 18h6M9 14.5V18"/><rect x="16.5" y="8" width="5" height="10" rx="1.4"/></svg>'],
  sound: ['teal', '<svg viewBox="0 0 24 24"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/></svg>'],
  bible: ['brown', '<svg viewBox="0 0 24 24"><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19M12 6.5v6M9.5 8.8h5"/></svg>'],
  ai: ['purple', '<svg viewBox="0 0 24 24"><path d="M12 3.5l1.7 4.3 4.3 1.7-4.3 1.7L12 15.5l-1.7-4.3L6 9.5l4.3-1.7z"/><path d="M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>'],
  class: ['blue', '<svg viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3"/><circle cx="17" cy="10" r="2.4"/><path d="M3.5 19c.5-3 2.6-4.5 5.5-4.5s5 1.5 5.5 4.5M15 15.2c2.4-.3 4.7.7 5.5 3.4"/></svg>'],
  student: ['blue', '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>'],
  data: ['graphite', '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="6" rx="7" ry="2.6"/><path d="M5 6v12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6M5 12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6"/></svg>'],
};
// Карта настроек как «Настройки» iOS (разбор экранов 14.12.2026; прежняя — решение автора 06.11.2026): сверху строка профиля («Обо мне»),
// дальше группы с заголовками — Занятия · Экран · Звук и устройства · Помощник · Данные и копии (без заголовка) · Помощь; ниже — обновление и «О Melete».
// «Вкладки» в корне нет: панель фиксирована (12.12.2026). «Главная и веер» (ключ tabs) — в группе «Экран», как в разборе экранов 14.12.2026
// («Сначала починить»: настройки веера иначе недоступны); при слиянии 14.12 строка выпала из корня — вернута 20.12.2026
const PAGE_GROUPS = [['practice', ['week', 'sess', 'notif', 'stats', 'student', 'class']], ['screen', ['look', 'tabs', 'feat', 'bible']], ['sounddev', ['sound', 'link', 'gdrive']], ['helper', ['mascot', 'ai']], ['data', ['data']], ['help', ['help']]];
// Страницы, которых нет в режиме «Только инструменты»
const PLAIN_HIDE = ['stats', 'notif', 'mascot'];
// Ученик под блокировкой: страницы, через которые её можно обойти (данные и копии, модули, вкладки, связь)
const STUDENT_HIDE = ['data', 'feat', 'tabs', 'link', 'bible', 'class', 'ai'];
// «Сообщить о проблеме» — лист со строчками журнала
const BUG = '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 14h7M9 17h4"/></svg>';
// Чат тестеров и обсуждения (Telegram) — открывается только по нажатию, в браузере или приложении Telegram
const STONE_IC = '<svg viewBox="0 0 24 24"><path d="M5 15.5c-.6-3.4 1.6-7 5.2-8.2 3.7-1.2 7.6.3 8.6 3.4 1 3.2-1.2 6.6-4.9 7.7-3.8 1.1-8.3.4-8.9-2.9z"/></svg>';
const VAR_IC = '<svg viewBox="0 0 24 24"><path d="M6 4v6M6 14v6M12 4v2M12 10v10M18 4v10M18 18v2"/><circle cx="6" cy="12" r="2"/><circle cx="12" cy="8" r="2"/><circle cx="18" cy="16" r="2"/></svg>';
const UPD_IC = '<svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/></svg>';
const PLANE = '<svg viewBox="0 0 24 24"><path d="M21 4 3 11.2l6.3 2.3L18 7.5l-6.8 7.4V20l3.4-3.6 4 3L21 4z"/></svg>';
const VERSION = APP_VERSION;

/* ---------- статистика ---------- */

function barsSVG(vals, labels, goalLine, hl, aria) {
  const W = 320, H = 120, n = vals.length, bw = Math.min(30, (W - 8 * (n - 1)) / n), gap = (W - n * bw) / (n - 1);
  const top = Math.max(...vals, goalLine || 0, 1);
  let s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + (H + 18) + '" role="img" aria-label="' + esc(aria) + '">';
  for (let i = 0; i <= 2; i++) { const y = H - ((H - 6) * i) / 2; s += '<line x1="0" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="var(--sep)"/>'; }
  if (goalLine) { const gy = H - (goalLine / top) * (H - 6); s += '<line x1="0" x2="' + W + '" y1="' + gy + '" y2="' + gy + '" stroke="var(--l2)" stroke-dasharray="3 4"/>'; }
  vals.forEach((v, i) => {
    const bh = v ? Math.max(4, (v / top) * (H - 6)) : 0, x = i * (bw + gap);
    s += '<rect x="' + x + '" y="' + (H - bh) + '" width="' + bw + '" height="' + bh + '" rx="' + Math.min(5, bw / 2) + '" fill="' + (hl === undefined || hl === i ? 'var(--tint)' : 'var(--l3)') + '"/><text x="' + (x + bw / 2) + '" y="' + (H + 15) + '" text-anchor="middle">' + esc(labels[i]) + '</text>';
  });
  return s + '</svg>';
}

const hbars = (arr) => {
  const mx = Math.max(...arr.map((x) => x.v), 1);
  return '<div style="margin-top:6px">' + arr.map((x) => '<div class="hrow"><span class="n">' + esc(x.n) + '</span><span class="hb"><i style="width:' + (x.v / mx) * 100 + '%"></i></span><span class="num l2" style="font-size:14px">' + fmtDur(x.v) + '</span></div>').join('') + '</div>';
};
const card = (title, right, body) => '<div class="card"><div class="ch"><span>' + title + '</span><span>' + right + '</span></div>' + body + '</div>';
const ddmm = (ts) => { const d = new Date(ts); return d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0'); };

function statsHTML(app) {
  const all = app.store.sessions(), st = app.store.state.settings, now = Date.now();
  let h = '<div class="large">' + t('stats.title') + '</div>';
  if (!all.length) return h + unverCard(app) + '<div class="empty"><b>' + t('stats.emptyTitle') + '</b>' + t('stats.emptyText') + '<br><button class="btn fill" data-go="home">' + t('stats.toPractice') + '</button></div>';
  const w = weekData(all, now), m = monthSplit(all, now), wp = weekPlan(st, now), goal = wp.goal, pw = w.total / Math.max(1, goal), sk = streakInfo(all, st, now);
  h += '<div class="tiles num"><div class="tile"><b>' + fmtDur(w.total) + '</b><span>' + t('stats.week') + '</span></div><div class="tile"><b>' + fmtDur(m.total) + '</b><span>' + t('stats.month') +
    '</span></div><div class="tile"><b>' + fmtDur(totalTime(all)) + '</b><span>' + t('stats.total') + '</span></div></div><div class="sgrid">';
  h += card(t('stats.thisWeek'), t('streak.goal', { goal: fmtDur(goal) }), '<div class="wkhead">' + goalRing(pw, true, t('home.ringAria', { p: Math.round(pw * 100) })) + '<div><div class="cv num" style="margin:0">' + fmtDur(w.total) +
    '</div><div class="l2" style="font-size:14px">' + (pw > 1 ? t('stats.over', { p: Math.round((pw - 1) * 100) }) : pw >= 1 ? t('stats.met') : t('stats.left', { d: fmtDur(goal - w.total) })) + '</div>' +
    (isOn(st, 'streak') ? '<button class="spill" data-act="streak" style="margin-top:6px">' + FLAME + '<b class="num">' + sk.weeks + '</b><span>' + esc(t('streak.inRowShort', { w: tn('streak.weeksWord', sk.weeks) })) + '</span></button>' : '') +
    '</div></div>' + barsSVG(w.per, weekdays(), goal / Math.max(1, wp.days.filter(Boolean).length), weekday(now), t('stats.byDayAria')) +
    '<button class="cell act trbtn" data-teacher>' + t('tr.open') + '</button>');
  // Строгие часы — только при включённом экране; всегда золотые
  const sAll = strictTime(all), sWeek = strictTime(all, weekStart(now)), tot = totalTime(all);
  if (sAll || trackMode(st) === 'strict') {
    h += card('<span class="gold">' + t('track.strictCard') + '</span>', t('track.mode.' + trackMode(st)),
      '<div class="cv num gold">' + fmtDur(sAll) + '</div><div class="l2" style="font-size:14px">' + t('track.strictWeek', { d: fmtDur(sWeek), p: tot ? Math.round((sAll / tot) * 100) : 0 }) + '</div>' +
      '<div class="split"><i style="width:' + (tot ? (sAll / tot) * 100 : 0) + '%;background:var(--gold)"></i><i style="flex:1;background:var(--l3)"></i></div>' +
      '<div class="legend"><span><i style="background:var(--gold)"></i>' + t('track.strict', { d: fmtDur(sAll) }) + '</span><span><i style="background:var(--l3)"></i>' + t('track.normal', { d: fmtDur(tot - sAll) }) + '</span></div>');
  }
  const hm = heatmap(all, now), loc = getLang() === 'en' ? 'en-GB' : getLang() === 'uz' ? 'uz-Latn' : 'ru-RU';
  h += card(t('stats.12w'), tn('stats.activeDays', hm.active), '<div class="heat" role="img" aria-label="' + t('stats.heatAria') + '">' + hm.cells.map((c) =>
    '<i title="' + esc(new Date(c.t).toLocaleDateString(loc) + ': ' + (c.v ? fmtDur(c.v) : t('stats.none'))) + '" style="' + (c.future ? 'opacity:.35;' : '') +
    (c.v ? 'background:' + cmix('var(--tint)', Math.round(c.level * 100), 'var(--fill)') : '') + '"></i>').join('') + '</div>');
  const wk = weeklyTotals(all, now);
  h += card(t('stats.byWeek'), t('stats.avg', { d: fmtDur(wk.avg) }), barsSVG(wk.weeks.map((x) => x.v), wk.weeks.map((x) => ddmm(x.a)), goal, 7, t('stats.byWeekAria')));
  const pc = (v) => (m.total ? (v / m.total) * 100 : 0);
  h += card(t('stats.thisMonth'), fmtDur(m.total), '<div class="split"><i style="width:' + pc(m.free) + '%;background:var(--ink)"></i><i style="width:' + pc(m.songs) + '%;background:var(--tint)"></i><i style="flex:1;background:#646493"></i></div>' +
    '<div class="legend"><span><i style="background:var(--ink)"></i>' + t('stats.free', { d: fmtDur(m.free) }) + '</span><span><i style="background:var(--tint)"></i>' + t('stats.songs', { d: fmtDur(m.songs) }) +
    '</span><span><i style="background:#646493"></i>' + t('stats.tools', { d: fmtDur(m.tool) }) + '</span></div>');
  // Модуль могли выключить или убрать — тогда название из строк ядра (tool.<id>), иначе id
  const toolName = (id) => (moduleById(id) ? moduleName(moduleById(id)) : t('tool.' + id) !== 'tool.' + id ? t('tool.' + id) : id);
  const tools = byTool(all).map((x) => ({ n: toolName(x.n), v: x.v }));
  if (tools.length) h += card(t('stats.toolsTitle'), t('stats.total'), hbars(tools));
  const songs = app.store.songs(), byS = bySong(all, songs).map((x) => ({ n: songs.find((s) => s.id === x.n).title, v: x.v }));
  if (byS.length) h += card(t('stats.songsTitle'), t('stats.byTime'), hbars(byS));
  const g = bySongField(all, songs, 'genre').map((x) => ({ n: x.n || t('stats.noGenre'), v: x.v }));
  if (g.length) h += card(t('stats.genres'), '', hbars(g));
  const d = bySongField(all, songs, 'difficulty').map((x) => ({ n: x.n ? t('diff.' + x.n) : '—', v: x.v }));
  if (d.length) h += card(t('stats.difficulty'), '', hbars(d));
  const tags = byFreeTag(all).map((x) => ({ n: x.n ? freeTagName(x.n) : t('stats.noTag'), v: x.v }));
  if (tags.length) h += card(t('stats.freeTitle'), t('stats.byTag'), hbars(tags));
  // Прогресс темпа песен (компьютер, макет DStats): сейчас → цель, без серий и сравнения с другими
  const tp = songs.filter((s) => +s.targetBpm > 0 && +s.currentBpm > 0).slice(0, 6);
  if (tp.length) h += '<div class="card cdtempo"><div class="ch"><span>' + t('stats.tempo') + '</span><span></span></div>' + tp.map((s) => { const p = Math.min(100, Math.round((s.currentBpm / s.targetBpm) * 100));
    return '<div class="tprow"><span class="tpk">' + esc((s.title || '?').trim().charAt(0).toUpperCase()) + '</span><span class="tpt"><b>' + esc(s.title) + '</b><small class="num">' + s.currentBpm + ' → ' + s.targetBpm + ' bpm</small></span><span class="tpc' + (p >= 100 ? ' ok' : '') + ' num">' + (p >= 100 ? t('stats.tempoGoal') : p + '%') + '</span></div>'; }).join('') + '</div>';
  return h + '</div>' + unverCard(app);
}

// Неподтверждённые записи (src/core/integrity.js): в статистику не идут, видны только здесь
function unverCard(app) {
  const bad = app.store.unverified();
  if (!bad.length) return '';
  return '<button class="group" data-act="unver" style="display:block;width:100%;text-align:left;margin-top:14px"><div class="cell"><span class="grow">' + t('unver.title') +
    '</span><span class="val num">' + bad.length + ' · ' + fmtDur(totalTime(bad)) + '</span>' + CHEV + '</div></button><p class="ftr">' + t('unver.hint') + '</p>';
}

export function unverifiedSheet(app) {
  const bad = app.store.unverified().slice().sort((a, b) => b.start - a.start), songs = app.store.songs();
  const loc = getLang() === 'en' ? 'en-GB' : getLang() === 'uz' ? 'uz-Latn' : 'ru-RU';
  const what = (r) => (r.songId && songs.find((s) => s.id === r.songId) ? songs.find((s) => s.id === r.songId).title
    : r.tool ? (moduleById(r.tool) ? moduleName(moduleById(r.tool)) : r.tool) : t('ses.free'));
  const when = (r) => { try { return new Date(r.start).toLocaleString(loc, { dateStyle: 'medium', timeStyle: 'short' }); } catch { return '—'; } };
  sheet(() => snav(t('unver.title')) + '<p class="ftr" style="margin-top:0">' + t('unver.text') + '</p>' +
    '<div class="group">' + bad.slice(0, 300).map((r) => '<div class="cell"><span class="grow"><b style="font-weight:500">' + esc(what(r)) + '</b><br><span class="l2" style="font-size:13px">' +
      esc(when(r)) + ' · ' + t('unver.why.' + (problemOf(r) || 'day')) + '</span></span><span class="val num">' + fmtDur(r.dur || 0) + '</span></div>').join('') + '</div>');
}

export { freeTagName };

/* ---------- страницы настроек ---------- */

const psw = (key, on, label) => '<label class="sw"><input type="checkbox" data-psw="' + key + '"' + (on ? ' checked' : '') + ' aria-label="' + esc(label) + '"><i></i></label>';

// Обо мне: имя, инструменты, уровень, опыт до приложения (то же, что при регистрации)
function meHTML(app) {
  const p = { ...newProfile(), ...(app.store.state.settings.profile || {}) };
  const chip = (attr, on, label) => '<button class="lchip pick mech' + (on ? ' on' : '') + '" ' + attr + ' aria-pressed="' + on + '" style="--c:var(--tint);--t:var(--on-tint)">' + esc(label) + '</button>';
  return '<div class="large">' + t('page.me') + '</div>' +
    '<div class="group"><label class="cell"><span class="grow">' + t('ob.name') + '</span><input class="inp" data-me="name" maxlength="40" placeholder="' + t('ob.namePh') + '" aria-label="' + t('ob.name') + '" value="' + esc(p.name) + '"></label></div>' +
    '<div class="hdr">' + t('ob.instTitle') + '</div><div class="group"><div class="cellcol"><div class="pickrow">' + INSTRUMENTS.map((k) => chip('data-meinst="' + k + '"', p.instruments.includes(k), t('inst.' + k))).join('') + '</div></div></div>' +
    // уровень — только при регистрации: он настраивает инструменты, а не значится в профиле (решение автора)
    '<div class="hdr">' + t('me.mode') + '</div><div class="group"><div class="cellcol">' + seg('melevel', LEVELS.map((l) => [l, t('level.' + l)]), p.level, t('me.mode')) + '<div class="segcap">' + t('me.modeHint') + '</div></div></div>' +
    '<div class="hdr">' + t('ob.expTitle') + '</div><div class="group"><label class="cell"><span class="grow">' + t('ob.hours') + '</span><input class="inp num" data-me="priorHours" type="number" inputmode="numeric" min="0" max="' + PRIOR_MAX + '" placeholder="0" aria-label="' + t('ob.hours') + '" value="' + (p.priorHours || '') + '"></label></div>' +
    '<p class="ftr">' + t('me.hint') + '</p>' +
    // свои песни, сборники цитат, профиль — файлом (его может собрать нейросеть по инструкции)
    '<div class="hdr">' + t('me.own') + '</div><div class="group"><button class="cell act" data-aidoc>' + t('ai.title') + '</button>' +
    '<button class="cell act" data-loadfile>' + t('ai.load') + '</button></div><p class="ftr">' + t('me.ownHint') + '</p>';
}

function weekHTML(app) {
  const st = app.store.state.settings, WD = weekdays();
  // порядок значков занятия — здесь, а не на бывшей странице «Вкладки» (14.12.2026)
  // расписание занятий — единственное место для дней и времени, наверху (слово автора 11.11.2026; screens/plan.js)
  // Порядок по смыслу (слово автора 21.11.2026) сохранён; с 14.12.2026 страница поделена надвое (разбор экранов, «Настройки как в iOS»):
  // «Неделя и цель» — расписание и цель, перерывы, функции недели (серии, камень, слово дня); всё о ходе занятия — страница «Занятие» (sessHTML)
  return '<div class="large">' + t('page.week') + '</div>' + planHTML(app) +
    '<div class="hdr">' + t('brk.title') + '</div><div class="group"><div class="cellcol">' + seg('brk', [['0', t('brk.off')], ['45', '45'], ['50', '50'], ['60', '60'], ['90', '90']], String(st.breakMin === 0 ? 0 : +st.breakMin || 50), t('brk.title')) + '</div></div>' +
    // в режиме «Только инструменты» функции ядра (ударный режим, значок) и так выключены — переключатели не нужны
    (st.toolsOnly ? '' : '<div class="hdr">' + t('feat.core') + '</div><div class="group">' + CORE_FEATURES.map((k) => featRow(st, k, k === 'mastery' ? STONE_IC : k === 'quote' ? QUOTE_IC : FLAME, k === 'mastery' ? '#646493' : k === 'quote' ? '#5E7E6A' : '#9C7242', t('feat.' + k), t('feat.about.' + k))).join('') + '</div>');
}

// «Занятие» (14.12.2026, выделено из «Недели»): как идёт занятие — учёт в инструментах, таймер, разминка, вид, учёт времени,
// с чего открывается песня, тихий вид и порядок значков панели занятия (перенесён со страницы «Вкладки»). Порядок — прежний.
// «Только инструменты» — режим всего приложения, он в «Инструментах и режимах»; ученику под блокировкой та страница закрыта — ему строка остаётся здесь
function sessHTML(app) {
  const st = app.store.state.settings;
  return '<div class="large">' + t('page.sess') + '</div>' +
    '<div class="group">' +
    '<div class="cell"><span class="grow">' + t('week.autoTrack') + '</span>' + psw('autoTrack', st.autoTrack !== false, t('week.autoTrack')) + '</div>' +
    '<div class="cell"><span class="grow">' + t('week.showClock') + '</span>' + psw('showClock', st.showClock !== false, t('week.showClock')) + '</div>' +
    (studentOn(st) ? '<div class="cell"><span class="grow">' + t('feat.toolsOnly') + '</span>' + psw('toolsOnly', !!st.toolsOnly, t('feat.toolsOnly')) + '</div>' : '') +
    '<div class="cell"><span class="grow">' + t('warm.set') + '</span>' + psw('warmUp', st.warmUp !== false, t('warm.set')) + '</div>' +
    '<div class="cell"><span class="grow">' + t('solid.title') + '</span>' + psw('solidView', st.solidView !== false, t('solid.title')) + '</div></div>' +
    '<div class="hdr">' + t('track.title') + '</div><div class="group"><div class="cellcol">' + seg('track', [['normal', t('track.mode.normal')], ['strict', t('track.mode.strict')]], trackMode(st), t('track.title')) + '</div>' +
    '<div class="cell"><span class="grow">' + t('presence.title') + '</span>' + psw('micPresence', !!st.micPresence, t('presence.title')) + '</div></div>' +
    '<div class="hdr">' + t('sopen.title') + '</div><div class="group"><div class="cellcol">' + seg('sopen', [['auto', t('sopen.auto')], ['notes', t('sopen.notes')], ['audio', t('sopen.audio')], ['metro', t('sopen.metro')], ['both', t('sopen.both')]], st.songOpen || 'auto', t('sopen.title')) + '<div class="segcap">' + t('sopen.hint') + '</div></div></div>' +
    '<div class="hdr">' + t('calm.title') + '</div><div class="group"><div class="cellcol">' + seg('calm', [['0', t('brk.off')], ['30', '30'], ['45', '45'], ['60', '60'], ['120', '120']], String(st.calmView === false ? 0 : +st.calmSec || 45), t('calm.title')) + '</div></div>' +
    dockHTML(st);
}

// Звук (своя страница по карте 06.11.2026): буфер, ресурсы, движок, реверберация, нагрузка; дорожки и разбор записей
// Режим звука — карточки с двумя шкалами (слово автора 22.11.2026: настройки — картинкой); выбор — тот же data-seg / data-v
function cardSeg(name, items, cur, label, gl) {
  return '<div class="segttl">' + esc(label) + '</div><div class="scards n' + items.length + '" role="group" data-seg="' + name + '" aria-label="' + esc(label) + '">' +
    items.map(([v, n, a, b]) => '<button type="button" class="scard" data-v="' + v + '" aria-pressed="' + (String(cur) === String(v)) + '"><span class="sct">' + esc(n) + '</span>' +
      '<span class="scg"><em>' + esc(gl[0]) + '</em><i style="--a:' + a + '%"></i></span><span class="scg"><em>' + esc(gl[1]) + '</em><i style="--a:' + b + '%"></i></span></button>').join('') + '</div>';
}
// Выход звука: «Авто» или любое устройство (наушники, колонка, USB-карта); весь звук приложения, метроном вместе с ним
async function outSheet(app, done) {
  const O = app.audio.outputs; let list = await O.list();
  if (!list.length || list.every((d) => /^#\d+$/.test(d.label))) { try { const m = await app.audio.openMic(''); m.stop(); list = await O.list(); } catch { /* без разрешения — только «Авто» */ } }
  const row = (id, name) => '<button class="cell act" data-od="' + esc(id) + '" aria-pressed="' + (O.id === id) + '"><span class="grow">' + esc(name) + '</span>' + (O.id === id ? '<span class="l2">✓</span>' : '') + '</button>';
  const sh = sheet(() => snav(t('snd.out')) + '<div class="group">' + row('', t('snd.outAuto')) + list.map((d) => row(d.id, d.label)).join('') + '</div><div class="group"><button class="cell act" data-odp>' + esc(t('prof.title')) + '</button></div>', (el) => {
    el.addEventListener('click', async (e) => {
      if (e.target.closest('[data-odp]')) { sh.close(); import('./profiles.js').then((m) => m.profilesSheet(app, done)); return; }
      const b = e.target.closest('[data-od]'); if (!b) return;
      const ok = await O.set(b.dataset.od);
      if (!ok && b.dataset.od) toast(t('snd.outFail')); else done();
      sh.close();
    });
  });
}
function soundHTML(app) {
  const st = app.store.state.settings;
  const ld = app.audio.load, lv = ld && ld.ready ? Math.min(1, ld.value) : 0;
  return '<div class="large">' + t('page.sound') + '</div>' +
    // нагрузка звука — живая полоса всегда сверху (слово автора 22.11.2026: показания не прячем, они нужны сразу); число и цвет обновляются раз в секунду
    '<div class="hdr">' + t('snd.load') + '</div><div class="group"><div class="cell sndld"><span class="sndbar" role="img" aria-label="' + esc(t('snd.load')) + '"><i data-sndbar data-lvl="' + (ld && ld.ready ? ld.level : '') + '" style="width:' + Math.round(lv * 100) + '%"></i></span><span class="val num" data-sndload style="color:var(--ink)">' + (ld && ld.ready ? Math.round(ld.value * 100) + ' %' : '–') + '</span></div></div>' +
    '<p class="ftr">' + t('snd.loadHint') + '</p>' +
    (Capacitor.isNativePlatform() ? '<div class="group"><button class="cell act" data-act="usbdiag">' + t('usb.open') + '</button></div>' : '') +
    // звук: буфер (задержка против треска) и режим ресурсов (полный / экономный для слабых телефонов) — src/audio/perf.js
    '<div class="hdr">' + t('snd.title') + '</div><div class="group"><div class="cellcol">' + cardSeg('sndmode', [['fast', t('snd.fast'), 18, 35], ['bal', t('snd.bal'), 50, 65], ['smooth', t('snd.smooth'), 85, 95]], app.audio.mixer.state.mode, t('snd.mode'), [t('snd.g.lat'), t('snd.g.safe')]) + '</div>' +
    '<div class="cellcol">' + cardSeg('sndperf', [['full', t('snd.full'), 95, 90], ['eco', t('snd.eco'), 55, 40]], app.audio.mixer.state.perf, t('snd.perf'), [t('snd.g.qual'), t('snd.g.cpu')]) + '</div>' +
    '<div class="cellcol">' + lseg('devmode', [['auto', t('dev.auto')], ['normal', t('dev.normal')], ['eco', t('dev.eco')]], app.devmode ? app.devmode.mode : 'auto', t('dev.title')) + '<div class="segcap">' + (app.devmode && app.devmode.mode === 'auto' && app.devmode.weak ? t('dev.autoWeak') : t('dev.hint')) + '</div></div>' +
    '<div class="cellcol">' + lseg('sndengine', [['wl', t('snd.wl')], ['nodes', t('snd.nodes')]], app.audio.mixer.engine, t('snd.engine')) + '<div class="segcap">' + t('snd.engineHint') + '</div></div>' +
    '<div class="cellcol">' + lseg('sndverb', [['light', t('snd.verbLight')], ['conv', t('snd.verbConv')]], app.audio.mixer.verb, t('snd.verb')) + '<div class="segcap">' + t('snd.verbHint') + '</div></div>' +
    '<div class="cellcol">' + lseg('sndalgo', [['melete', 'Melete'], ['galactic', 'Galactic'], ['verbity', 'Verbity']], app.audio.mixer.verbAlgo, t('snd.algo')) + '<div class="segcap">' + t('snd.algoHint') + '</div></div></div>' +
    '<p class="ftr">' + t('snd.hint') + '</p>' +
    '<div class="group">' + (app.audio.outputs && app.audio.outputs.supported() ? '<button class="cell act" data-act="sndout"><span class="grow">' + t('snd.out') + '</span><span class="val l2" data-sndoutn>' + esc(app.audio.outputs.id ? t('snd.outSel') : t('snd.outAuto')) + '</span></button>' : '') +
    '<button class="cell act" data-act="sndprof"><span class="grow">' + t('prof.title') + '</span><span class="val l2">' + t('prof.sub') + '</span></button></div>' +
    (app.audio.outputs && app.audio.outputs.supported() ? '' : '') +
    '<div class="group"><button class="cell act" data-act="sndscn"><span class="grow">' + t('scn.title') + '</span><span class="val l2">' + t('scn.sub') + '</span></button></div>' +
    // сигнал без звука (вспышка, фонарик, вибрация) — общий для метронома и сцены (разбор экранов 14.12.2026; раньше — в ⚙ метронома)
    sigSettingsHTML(app) +
    '';
}

// Строка функции с переключателем (data-feat) — «Неделя и цель», «Модули и функции»
function featRow(st, id, icon, color, name, about) {
  return '<div class="cell"><span class="ticon" style="--tc:' + color + ';--on:' + onColor(color) + '">' + icon + '</span><span class="grow"><span>' + esc(name) + '</span>' +
    (about ? '<span class="st l2" style="display:block;font-size:13px">' + esc(about) + '</span>' : '') + '</span>' +
    '<label class="sw"><input type="checkbox" data-feat="' + id + '"' + (isOn(st, id) ? ' checked' : '') + ' aria-label="' + esc(name) + '"><i></i></label></div>';
}

// «Библия» (церковный режим): план чтения, кнопки вверху или внизу; переводы — в самой Библии
function bibleHTML(app) {
  const st = app.store.state.settings, top = !!((app.device.bible || {}).barTop);
  return '<div class="large">' + t('page.bible') + '</div>' +
    '<div class="group"><label class="cellcol"><span>' + t('church.plan') + '</span><select class="sortsel" data-bplan style="width:100%;margin-top:8px;text-align:left" aria-label="' + esc(t('church.plan')) + '">' +
      ['none', ...PLAN_IDS].map((k) => '<option value="' + k + '"' + (((st.bible && st.bible.plan) || 'none') === k ? ' selected' : '') + '>' + t('plan.' + k) + '</option>').join('') +
      // свои планы — тем же списком
      ((st.bible && st.bible.custom) || []).map((c) => '<option value="' + esc(c.id) + '"' + (st.bible.plan === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></label>' +
      (st.bible && st.bible.plan ? '<button class="cell act" data-brestart>' + t('church.restart') + '</button>' : '') +
      (st.bible && st.bible.plan && String(st.bible.plan).startsWith('c') ? '<button class="cell act" data-bplanedit>' + t('bplan.edit') + '</button>' : '') +
      '<button class="cell act" data-bplannew>' + t('bplan.new') + '</button>' + '</div>' +
    '<div class="group"><div class="cell"><span class="grow">' + t('church.remind') + '</span>' + psw('brem', !!(st.bible && st.bible.remind && st.bible.remind.on), t('church.remind')) + '</div>' +
      (st.bible && st.bible.remind && st.bible.remind.on ? '<div class="cell"><span class="grow">' + t('church.remindAt') + '</span>' + pickField('time', { value: st.bible.remind.time || '07:30', aria: t('church.remindAt'), attrs: 'data-bremt', nat: 'inp num', step: 15 }) + '</div>' : '') + '</div>' +
    normHTML(app) +
    '<p class="ftr">' + t('church.hintOn') + (st.bible && st.bible.start ? ' ' + t('church.since', { d: st.bible.start.split('-').reverse().join('.') }) : '') + '</p>' +
    '<div class="hdr">' + t('bset.view') + '</div><div class="group"><div class="cell"><span class="grow">' + t('bset.barTop') + '</span><label class="sw"><input type="checkbox" data-bbartop' + (top ? ' checked' : '') + ' aria-label="' + esc(t('bset.barTop')) + '"><i></i></label></div></div>' +
    '';
}

// Уведомления: каждое выключается раз и навсегда
// Маскот (Мелетий, Мелета или без маскота): характер, напоминания, тамагочи, слова дня — свой раздел (решение автора)
function mascotHTML(app) {
  const st = app.store.state.settings;
  const MIC = { askIdle: ['#5E7E6A', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>'], noSoundNote: ['#B0614E', '<svg viewBox="0 0 24 24"><path d="M5 9.5v5h3.5L13 18V6L8.5 9.5z"/><path d="M16 9l5 6M21 9l-5 6"/></svg>'], rankNote: ['#646493', '<svg viewBox="0 0 24 24"><path d="M7 4h10l3.5 5L12 20 3.5 9z"/><path d="M3.5 9h17"/></svg>'] };
  const row = (k, on) => '<div class="cell"><span class="ticon" style="--tc:' + MIC[k][0] + '">' + MIC[k][1] + '</span><span class="grow">' + t('notif.' + k) + '<span class="psub">' + t('notif.' + k + '.hint') + '</span></span>' + psw(k, on, t('notif.' + k)) + '</div>';
  return '<div class="large">' + t('page.mascot') + '</div>' + meleteHTML(st, { remind: false }) +
    // наборы слов Мелеты (слово дня и напоминания)
    (!st.toolsOnly && isOn(st, 'quote') ? '<div class="hdr">' + t('qset.title') + '</div><div class="group">' + qsetsFor(st).map((k) => '<label class="cell"><span class="grow">' + t('qset.' + k) + '</span>' +
      '<input type="checkbox" data-qset="' + k + '"' + (setsOf(st).includes(k) ? ' checked' : '') + ' style="width:22px;height:22px"></label>').join('') +
      // свои сборники (из файла): включить, удалить
      (st.quoteBooks || []).map((b) => '<div class="cell"><span class="grow"><span>' + esc(b.title) + '</span><span class="st l2" style="display:block;font-size:13px">' + tn('share.nq', b.items.length) + '</span></span>' +
        '<button class="ic sm" data-qdel="' + esc(b.id) + '" aria-label="' + esc(t('qset.del') + ': ' + b.title) + '">' + IC.minus + '</button>' +
        '<input type="checkbox" data-qset="own:' + esc(b.id) + '"' + (setsOf(st).includes('own:' + b.id) ? ' checked' : '') + ' style="width:22px;height:22px;margin-left:10px" aria-label="' + esc(b.title) + '"></div>').join('') +
      '<button class="cell act" data-aidoc>' + t('qset.make') + '</button></div>' : '') +
    '<div class="hdr">' + t('rem.inApp') + '</div><div class="group">' +
    row('askIdle', st.askIdle !== false) + row('noSoundNote', st.noSoundNote !== false) + row('rankNote', st.rankNote !== false) + '</div>';
}

function notifHTML(app) {
  const st = app.store.state.settings;
  return '<div class="large">' + t('page.notif') + '</div>' + remindFormHTML(st, { plan: planSummary(st) });
}

// Размер интерфейса: «Авто» или −/+ с шагом 5 %; предпросмотр главной и инструментов — телефон или планшет
function sizeHTML(app) {
  const st = app.store.state.settings, s = uiScale(st), pct = Math.round(s * 100);
  // предпросмотр — этого устройства (выбора «телефон / планшет» нет: всё подстраивается само, слово автора 06.11.2026)
  const dev = screenShort() < 600 ? 'phone' : 'tablet';
  return '<div class="hdr">' + t('look.size') + '</div><div class="group"><div class="cellcol">' +
    '<div class="szrow"><button class="ic sm" data-uisz="-1" aria-label="' + esc(t('look.smaller')) + '"' + (s <= SCALE_MIN + 1e-6 ? ' disabled' : '') + '>' + IC.minus + '</button>' +
    '<b class="num szval">' + pct + '%</b>' +
    '<button class="ic sm" data-uisz="1" aria-label="' + esc(t('look.bigger')) + '"' + (s >= scaleMax() - 1e-6 ? ' disabled' : '') + '>' + IC.plus + '</button>' +
    (document.documentElement.classList.contains('desk') ? '<button class="chip" data-uisz="auto">' + t('look.auto') + '</button>' : '') + '</div>' +
    '<div class="szprev" data-szprev="' + dev + '"><figure><div class="szfr"></div><figcaption>' + t('look.prevHome') + '</figcaption></figure>' +
    '<figure><div class="szfr"></div><figcaption>' + t('look.prevTools') + '</figcaption></figure></div></div></div>' +
    '<p class="ftr">' + t('look.sizeHint') + (document.documentElement.classList.contains('desk') ? ' ' + t('look.deskKeys') : '') + '</p>';
}
// Нарисовать предпросмотр: раскладка шириной (ширина экрана / масштаб), уменьшенная до рамки
function mountSizePreview(app, root) {
  const box = root.querySelector('[data-szprev]');
  if (!box || !app.preview) return;
  const dev = box.dataset.szprev, short = screenShort(), base = dev === 'tablet' ? 820 : (short < 600 ? short : 390), h = dev === 'tablet' ? 1180 : base * 2.1;
  const st = app.store.state.settings, s = +st.uiScale ? uiScale(st) : autoScale(base), L = layoutWidth(base, s), tabsH = app.preview.tabs();
  box.querySelectorAll('.szfr').forEach((fr, i) => {
    const W = fr.clientWidth || 140, k = W / L, H = Math.round(h / s);
    fr.style.height = Math.min(Math.round(H * k), 190) + 'px'; // показывается верх экрана — размер виден, страница не растягивается (слово автора 21.11.2026: всё на одном экране)
    fr.innerHTML = '<div class="szin" style="width:' + L + 'px;height:' + H + 'px;transform:scale(' + k + ')"><main class="wrap"></main>' +
      '<nav class="tabbar"><div class="in" style="grid-template-columns:repeat(' + ((tabsH.match(/class="tab"/g) || [1]).length) + ',1fr)">' + tabsH + '</div></nav></div>';
    try { (i ? app.preview.tools : app.preview.home)(fr.querySelector('main')); } catch { /* предпросмотр необязателен */ }
  });
}

// Палитры: полоска оттенков (как будут выглядеть инструменты) и название
const PAL_SHOW = ['orange', 'red', 'yellow', 'green', 'mint', 'cyan', 'blue', 'indigo', 'purple', 'pink'];
function paletteHTML(st) {
  const cur = st.palette === 'own' ? 'own' : PALETTES[st.palette] ? st.palette : 'classic';
  const sw = (P) => '<span class="palrow">' + PAL_SHOW.map((h) => '<i style="background:' + P[h] + '"></i>').join('') + '</span>';
  const tile = (k, P, name) => '<button class="pal' + (cur === k ? ' on' : '') + '" data-pal="' + k + '" aria-pressed="' + (cur === k) + '">' + sw(P) + '<span class="paln">' + esc(name) + '</span></button>';
  const main = isHex(st.ownMain) ? st.ownMain : OWN_DEFAULT, bg = isHex(st.ownBg) ? st.ownBg : null;
  // все палитры — одной сеткой (и «Лунный свет»); свой цвет — широкая плитка с двумя кружками: основной и фон
  return '<div class="hdr">' + t('pal.title') + '</div><div class="pals" role="group" aria-label="' + esc(t('pal.title')) + '">' +
    [...PALETTE_IDS, ...SPECIAL_PALETTES].map((k) => tile(k, PALETTES[k], t('pal.' + k))).join('') +
    '<div class="pal wide ownp' + (cur === 'own' ? ' on' : '') + '" data-pal="own" role="button" tabindex="0" aria-pressed="' + (cur === 'own') + '">' + sw(ownPalette(main)) +
    '<span class="ownrow"><span class="paln">' + t('pal.own') + '</span>' +
    '<label class="owsw"><input type="color" class="owncol" data-owncolor="main" value="' + main.toLowerCase() + '" aria-label="' + esc(t('own.main')) + '"><span>' + t('own.main') + '</span></label>' +
    '<label class="owsw"><input type="color" class="owncol" data-owncolor="bg" value="' + (bg || '#f3f2ee').toLowerCase() + '" aria-label="' + esc(t('own.bg')) + '"><span>' + t('own.bg') + '</span></label>' +
    (bg ? '<button class="owx" data-ownbgreset aria-label="' + esc(t('own.bgReset')) + '">✕</button>' : '') + '</span></div>' +
    '</div>' +
    // цвет текста и значков на цветных кнопках, метках, событиях
    '<div class="hdr">' + t('ontext.title') + '</div><div class="group"><div class="cellcol">' +
    seg('ontext', TEXT_MODES.map((k) => [k, t('ontext.' + k)]), TEXT_MODES.includes(st.onText) ? st.onText : 'auto', t('ontext.title')) +
    '<div class="segcap">' + t('ontext.hint') + '</div></div></div>';
}

// «Оформление» разбито по смыслу на три вкладки (слово автора 22.11.2026: сжать и разбить): вид · цвета · ещё
let lookTab = 'view';
import { begPanelOn, begWeekHTML, begMoreHTML, mountBegWeek } from './begpanel.js';
let bgAll = false; // новичок: «Настройки» из «Ещё» открывают полный список (до закрытия панели)
// У новичка редкие страницы — группой «Дополнительно» внизу списка (слово автора 25.11.2026 — короткий список; кнопка «Ещё» убрана 14.12.2026)
const BEGINNER_MORE = ['tabs', 'sess', 'data', 'notif', 'mascot', 'bible', 'ai', 'class', 'link'];
// Тема и стиль — мини-экраны (слово автора 22.11.2026: настройки — картинкой, не только переключателем); выбор — тот же st.theme
const THEME_VIEWS = {
  system: null,
  light: { bg: '#F3F2EE', cell: '#FFFFFF', ink: '#161514' },
  dark: { bg: '#000000', cell: '#1C1C1E', ink: '#FFFFFF' },
  paper: { bg: '#F4EFE6', cell: '#FBF8F2', ink: '#2B2620' },
  oled: { bg: '#000000', cell: '#0E0E10', ink: '#FFFFFF' },
};
function themeCards(st) {
  const mini = (v) => '<span class="thv" style="background:' + v.bg + '"><i class="thb" style="background:' + v.ink + '"></i><i class="thc" style="background:' + v.cell + '"><b style="background:' + v.ink + '"></b><b style="background:' + v.ink + '"></b></i><i class="thd"></i></span>';
  const half = '<span class="thv thsys"><span style="background:' + THEME_VIEWS.light.bg + '"><i class="thb" style="background:' + THEME_VIEWS.light.ink + '"></i><i class="thc" style="background:' + THEME_VIEWS.light.cell + '"></i></span><span style="background:' + THEME_VIEWS.dark.bg + '"><i class="thb" style="background:' + THEME_VIEWS.dark.ink + '"></i><i class="thc" style="background:' + THEME_VIEWS.dark.cell + '"></i></span></span>';
  const names = { system: t('look.auto'), light: t('look.light'), dark: t('look.dark'), paper: t('look.paper'), oled: 'OLED' };
  const cur = st.theme || 'system', mono = st.uiStyle === 'mono';
  const card = (k, attr) => '<button type="button" class="thcard' + (cur === k ? ' on' : '') + '" ' + attr + ' aria-pressed="' + (cur === k) + '" aria-label="' + esc(names[k]) + '">' + (THEME_VIEWS[k] ? mini(THEME_VIEWS[k]) : half) + '<span class="thn">' + esc(names[k]) + '</span></button>';
  return '<div class="hdr">' + t('look.theme') + '</div><div class="thgrid" role="group" aria-label="' + esc(t('look.theme')) + '" data-seg="theme">' +
    ['system', 'light', 'dark'].map((k) => card(k, 'data-v="' + k + '"')).join('') + '</div>' +
    (mono ? '' : '<div class="hdr">' + t('look.style') + '</div><div class="thgrid two">' + ['paper', 'oled'].map((k) => card(k, 'data-skin="' + k + '"')).join('') + '</div>');
}

// Блок «Авто»: слева название и статус подбора по обоям, справа выключатель; отдельная пилюля «Сбросить на авто» — только при ручной настройке
function wallAutoRow(st, w, g) {
  const r = w.an ? wallRec(st) : null; if (!r) return '';
  const on = st.glassWallAuto !== false, tuned = st.glassWallTuned !== false || !on;
  const txt = !tuned ? t('wall.auto.on', { d: g.dim, b: g.blur }) : t('wall.auto.user', { d: r.dimRec, b: r.blurRec });
  return '<div class="cell wauto" data-wallauto-row><span class="grow">' + t('wall.auto') + '<small class="wsub" data-wallauto-st>' + esc(txt) + '</small></span>' +
    '<label class="sw"><input type="checkbox" data-psw="glassWallAuto"' + (on ? ' checked' : '') + ' aria-label="' + esc(t('wall.auto')) + '"><i></i></label></div>' +
    (tuned ? '<div class="cell wautob"><button type="button" class="lchip pick wreset" data-wallauto>' + t('wall.auto.reset') + '</button></div>' : '');
}

// «Жидкое стекло»: вид стекла и свои обои (core/wallpaper.js). Картинка — только на этом устройстве
function wallHTML(st) {
  const w = wallState(), g = normGlass(st, w.busy), has = w.has, ar = (k) => ' aria-label="' + esc(t(k)) + '"';
  const sl = (k, v, max, label) => '<label class="cell"><span class="grow">' + t(label) + '</span><input type="range" class="range" data-wallsl="' + k + '" min="0" max="' + max + '" step="1" value="' + v + '"' + ar(label) + '><b class="num" data-wallslv="' + k + '">' + v + (k === 'blur' ? ' px' : ' %') + '</b></label>';
  return '<div class="group"><div class="cellcol">' + seg('glmode', [['clear', t('glassm.clear')], ['frost', t('glassm.frost')]], g.mode, t('glassm.title')) + '</div></div>' +
    '<div class="group"><div class="cell"><span class="wallth" role="img"' + ar('wall.thumb') + ' style="flex:none;width:56px;height:56px;border-radius:14px;background:var(--fill) ' + (has ? 'url(&quot;' + w.url + '&quot;) center/cover' : '') + ';box-shadow:inset 0 0 0 1px var(--sep)"></span>' +
    '<span class="grow">' + t('wall.title') + '</span><button class="lchip pick" data-wallpick>' + t(has ? 'wall.change' : 'wall.pick') + '</button>' + (has || w.flag ? '<button class="lchip pick" data-wallclear>' + t('wall.clear') + '</button>' : '') + '</div>' +
    (has ? sl('dim', g.dim, DIM_MAX, 'wall.dim') + sl('blur', g.blur, BLUR_MAX, 'wall.blur') + wallAutoRow(st, w, g) : '') + '</div><p class="ftr">' + t('wall.hint') + (has ? ' ' + t('wall.theme') : '') + '</p>';
}

// Строка состояния преломления (правило 15): «работает · N эл.» / «выключена — причина»; движок публикует событие melete:glass,
// экран обновляет строку сам: сразу после отрисовки (движок мог ещё не стартовать) и через 0,6 и 1,2 с
const GL_WHY = { glass: 'glassr.why.glass', lite: 'glassr.why.lite', calm: 'glassr.why.calm', switch: 'glassr.why.switch', nowall: 'glassr.why.nowall', starting: 'glassr.why.starting', weak: 'glassr.why.weak', error: 'glassr.why.error', unsupported: 'glassr.why.unsupported' };
function glassRefStatus() {
  const r = refractStatus();
  if (r.on) return esc(t('glassr.on', { n: r.rings, c: r.cssN }));
  const k = GL_WHY[r.code];
  return esc(t('glassr.off', { why: k ? t(k) + (r.code === 'error' && r.reason ? ' (' + r.reason + ')' : '') : r.reason }));
}
function glassRefPaint() { const el = document.querySelector('[data-glref-st]'); if (el) { const h = glassRefStatus(); if (el.innerHTML !== h) el.innerHTML = h; } }
let glassRefT = [];
function glassRefSoon() { glassRefT.forEach(clearTimeout); glassRefT = [60, 700, 1300].map((ms) => setTimeout(glassRefPaint, ms)); }
if (typeof document !== 'undefined') document.addEventListener('melete:glass', glassRefPaint);

function lookHTML(app) {
  const st = app.store.state.settings; glassRefSoon();
  const monoLang = st.uiStyle === 'mono' && st.monoLang !== false, isMono = st.uiStyle === 'mono';
  const tabs = isMono ? ['view', 'more'] : ['view', 'color', 'more'], cur = tabs.includes(lookTab) ? lookTab : 'view';
  const viewP = (monoLang ? '' :
    '<div class="hdr">' + t('look.lang') + '</div><div class="group"><div class="cellcol"><div class="seg uc" role="group" aria-label="' + t('look.lang') + '">' +
    LANGS.map((k) => '<button data-lang="' + k + '" lang="' + k + '" aria-pressed="' + (getLang() === k) + '">' + LANG_NAMES[k] + '</button>').join('') + '</div></div></div>') +
    sizeHTML(app) +
    '<div class="group"><div class="cell"><span class="grow">' + t('caps.title') + '</span>' + psw('iconCaps', capsOn(st), t('caps.title')) + '</div></div>' +
    (isMono ? '' : '<div class="group"><div class="cell"><span class="grow">' + t('glass.title') + '</span>' + psw('glass', !!st.glass, t('glass.title')) + '</div></div>' +
      (st.glass && RIM_ON ? '<div class="group"><div class="cell"><span class="grow">' + t('glassr.title') + '<small class="wsub" data-glref-st>' + glassRefStatus() + '</small></span>' + psw('glassRefract', st.glassRefract !== false, t('glassr.title')) + '</div>' + (st.glassRefract !== false ? '<div class="cellcol">' + seg('glref', [['soft', t('glassr.soft')], ['normal', t('glassr.normal')], ['strong', t('glassr.strong')]], normStrength(st.glassRefStrength), t('glassr.strength')) + '</div>' : '') + '</div>' : '') + (st.glass ? wallHTML(st) : '')) +
    themeCards(st) +
        (!MONO_AVAILABLE ? '' : '<div class="hdr">' + t('mono.title') + '</div><div class="group"><div class="cellcol">' + seg('uistyle', [['default', t('mono.default')], ['mono', t('mono.name')]], st.uiStyle === 'mono' ? 'mono' : 'default', t('mono.title')) +
    '<div class="segcap">' + t('mono.hint') + '</div></div></div>') +
    (MONO_AVAILABLE && st.uiStyle === 'mono' ? '<div class="group" style="margin-top:10px"><div class="cell"><span class="grow">' + t('mono.lang') + '</span>' + psw('monoLang', st.monoLang !== false, t('mono.lang')) + '</div></div><p class="ftr">' + t('mono.langHint') + '</p>' +
      // без текста: значки, графика и цифры на рабочих экранах; настройки и диалоги — с текстом
      '<div class="group"><div class="cell"><span class="grow">' + t('mono.bare') + '</span>' + psw('monoBare', !!st.monoBare, t('mono.bare')) + '</div></div>' : '') +
    '';
  const colorP = isMono ? '' : paletteHTML(st) +
    '<div class="hdr">' + t('look.accent') + '</div><div class="group"><div class="cellcol"><div class="swgrid">' + ACCENTS.map(([k]) =>
      '<button class="swc' + ((st.accent || 'orange') === k ? ' on' : '') + '" data-acc="' + k + '" aria-pressed="' + ((st.accent || 'orange') === k) + '" style="background:' + accentColor(st, k) + '" aria-label="' + esc(t('look.accentAria', { c: t('accent.' + k) })) + '"></button>').join('') + '</div></div></div>';
  const moreP =     // иконка приложения: Мелета, Мелетий, музыкальные значки
    '<div class="hdr">' + t('icon.title') + '</div><div class="icgrid" role="group" aria-label="' + esc(t('icon.title')) + '">' + APP_ICON_IDS.map((k) => '<button type="button" class="icopt' + (iconOf(st) === k ? ' on' : '') + '" data-appicon="' + k + '" aria-pressed="' + (iconOf(st) === k) + '" aria-label="' + esc(t('icon.' + k)) + '">' +
      appIconSVG(k, { size: 54 }) + '<span>' + t('icon.' + k) + '</span></button>').join('') + '</div><p class="ftr">' + t('icon.hint') + '</p>' +
        // стихи разделов — в обоих видах, только в церковном режиме
    (st.church ? '<div class="group" style="margin-top:16px"><button class="cell act" data-verses>' + t('verses.title') + '</button></div>' : '') +
        (displayAvailable() ? '<div class="hdr">' + t('hirefresh.title') + '</div><div class="group"><div class="cellcol">' + seg('hirefresh', [['auto', t('hirefresh.auto')], ['60', t('hirefresh.s60')]], refreshMode(st), t('hirefresh.title')) + '<div class="segcap">' + t('hirefresh.hint') + (displayInfo() && displayInfo().hz ? ' ' + t('hirefresh.now', { hz: displayInfo().hz }) : '') + '</div></div></div>' : '') +
        '<div class="hdr">' + t('look.scale') + '</div><div class="group"><div class="cellcol">' + seg('scale', [['5', '1–5'], ['10', '1–10'], ['100', '%']], String(scaleOf(st)), t('look.scale')) + '</div><div class="cell center" style="gap:12px">' +
    [20, 60, 100].map((p) => mBadge(p, st)).join('') + '</div></div>';
  return '<div class="large">' + t('look.title') + '</div>' +
    '<div class="seg lktabs" role="tablist" aria-label="' + esc(t('look.title')) + '">' + tabs.map((k) => '<button data-lktab="' + k + '" role="tab" aria-selected="' + (cur === k) + '" aria-pressed="' + (cur === k) + '">' + esc(t('look.tab.' + k)) + '</button>').join('') + '</div>' +
    (cur === 'view' ? viewP : cur === 'color' ? colorP : moreP);
}

// Папка Melete (Android): выбрать, синхронизировать, восстановить данные из папки
function folderHTML(app) {
  const F = app.folder;
  if (WEB) return ''; // папки Melete в браузере нет — раздела тоже
  if (!F || !F.available) return '<div class="hdr">' + t('fold.title') + '</div><p class="ftr" style="margin-top:0">' + t('fold.webOnly') + '</p>';
  const s = F.state;
  return '<div class="hdr">' + t('fold.title') + '</div><div class="group">' +
    '<div class="cell"><span class="grow"><span>' + (s.ok ? esc(s.name || t('fold.chosen')) : t('fold.none')) + '</span>' +
    (s.ok ? '<span class="st l2" style="display:block;font-size:13px">' + (F.busy ? t('fold.busy') : F.last ? t('fold.last', { t: new Date(F.last).toLocaleTimeString(getLang(), { hour: '2-digit', minute: '2-digit' }) }) : t('fold.ready')) + '</span>' : '') + '</span></div>' +
    '<button class="cell act" data-fold="pick">' + t(s.ok ? 'fold.change' : 'fold.pick') + '</button>' +
    (s.ok ? '<button class="cell act" data-fold="sync">' + t('fold.sync') + '</button><button class="cell act" data-fold="restore">' + t('fold.restore') + '</button><button class="cell act danger" data-fold="forget">' + t('fold.forget') + '</button>' : '') +
    '</div><p class="ftr">' + t('fold.hint') + '</p>' + (s.ok ? copiesHTML() : '');
}
// Приём файлов с телефона по протоколу LocalSend (Windows): переключатель, адреса компьютера, как слать с телефона
function localSendHTML(app) {
  const L = app.localSend;
  if (!L || !L.available) return '';
  if (WEB) return '';
  if (!(app.folder && app.folder.state.ok)) return '<div class="hdr">' + t('ls.title') + '</div><p class="ftr" style="margin-top:0">' + t('ls.needFolder') + '</p>';
  const on = L.enabled() && L.state.on;
  return '<div class="hdr">' + t('ls.title') + '</div><div class="group"><div class="cell"><span class="grow">' + t('ls.sw') + (on ? '<span class="bksub">' + esc(L.state.alias) + ' · ' + esc(L.state.ips.join(', ')) + ':53317</span>' : '') + '</span>' + psw('localSend', L.enabled(), t('ls.sw')) + '</div></div><p class="ftr">' + t('ls.hint') + '</p>';
}

// Копии с подписью в папке (Data/Backups): дата, время и кто сохранил; касание — загрузить (слиянием)
let copies = null;
const loadCopies = (app, done) => { const F = app.folder; if (!F || !F.state.ok || !F.backups) return; F.backups().then((l) => { copies = l; done(); }).catch(() => {}); };
function copiesHTML() {
  if (!copies) return '';
  const row = (f) => { const m = /^Melete (\d{4})-(\d\d)-(\d\d) (\d\d)-(\d\d)(?: — (.*?))?(?: \(\d+\))?\.json$/i.exec(f.name);
    const when = m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).toLocaleString(getLang() === 'uz' ? 'uz-Latn' : getLang(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : f.name;
    return '<button class="cell" data-bk="' + esc(f.name) + '"><span class="grow"><span>' + esc(when) + '</span><span class="st l2" style="display:block;font-size:13px">' + esc(m && m[6] ? m[6] : t('bk.noName')) +
      ' · ' + Math.max(1, Math.round((f.size || 0) / 1024)) + ' KB</span></span>' + icons.chev + '</button>'; };
  return '<div class="hdr">' + t('bk.title') + '</div><div class="group">' + (copies.length ? copies.map(row).join('') : '<div class="cell"><span class="grow l2">' + t('bk.none') + '</span></div>') + '</div><p class="ftr">' + t('bk.hint') + '</p>';
}

// Копии на устройстве (snapshots.js): суточные и перед обновлением; касание — загрузить (выбор частей)
let snaps = null;
const loadSnaps = (app, done) => { if (!app.snapshots) return; app.snapshots.list().then((l) => { snaps = l; done(); }).catch(() => { snaps = []; }); };
function snapsHTML() {
  if (!snaps || !snaps.length) return '';
  const fmt = (at) => new Date(at).toLocaleString(getLang() === 'uz' ? 'uz-Latn' : getLang(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  return '<div class="hdr">' + t('snap.title') + '</div><div class="group">' + snaps.map((x) => '<button class="cell" data-snap="' + esc(x.id) + '"><span class="grow"><span>' + esc(fmt(x.at)) + '</span><span class="st l2" style="display:block;font-size:13px">' +
    esc(x.kind === 'update' ? t('snap.update') : t('snap.day')) + ' · ' + Math.max(1, Math.round((x.size || 0) / 1024)) + ' KB</span></span>' + icons.chev + '</button>').join('') + '</div><p class="ftr">' + t('snap.hint') + '</p>';
}

// Данные — картинкой: сколько занятий и песен, сколько места занято (полоса; оценка браузера или системы подгружается после показа)
function dataSummary(app) {
  const n = app.store.sessions().length, sg = app.store.songs().length;
  return '<div class="dsum"><div class="dstiles num"><div class="tile"><b>' + n + '</b><span>' + t('data.sum.sessions') + '</span></div><div class="tile"><b>' + sg + '</b><span>' + t('data.sum.songs') + '</span></div></div>' +
    '<div class="dsdisk" data-dsdisk hidden><div class="dshead"><span>' + t('data.sum.disk') + '</span><b class="num" data-dsval></b></div><i class="dsbar" data-dsbar style="--f:0%"></i></div></div>';
}
function fillStorage(root) {
  const box = root.querySelector('[data-dsdisk]'); if (!box || !navigator.storage || !navigator.storage.estimate) return;
  navigator.storage.estimate().then((e) => {
    if (!e || !e.quota || !box.isConnected) return;
    const mb = (b) => (b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' ' + t('data.sum.gb') : Math.max(1, Math.round(b / 1048576)) + ' ' + t('data.sum.mb'));
    box.querySelector('[data-dsval]').textContent = t('data.sum.of', { u: mb(e.usage || 0), q: mb(e.quota) });
    box.querySelector('[data-dsbar]').style.setProperty('--f', Math.max(1.5, Math.min(100, ((e.usage || 0) / e.quota) * 100)).toFixed(1) + '%');
    box.hidden = false;
  }).catch(() => { /* оценки нет — полоса не показывается */ });
}
function dataHTML(app) {
  const demo = demoLeft(app);
  return '<div class="large">' + t('data.title') + '</div>' + dataSummary(app) + '<div class="group"><button class="cell act" data-act="export">' + t('data.export') + '</button><button class="cell act" data-act="import">' + t('data.import') + '</button></div>' +
    '<p class="ftr">' + t('data.hint') + '</p>' +
    folderHTML(app) +
    snapsHTML() +
    // демо-набор: песни, табулатуры, ноты, записи и события — показать, как всё устроено; убирается одной кнопкой
    // демо-набор ставится при регистрации; здесь — только убрать (решение автора)
    (demo ? '<div class="hdr">' + t('demo.title') + '</div><div class="group"><button class="cell act danger" data-act="demo">' + t('demo.remove') + '</button></div>' +
    '' : '') +
    '<div class="group" style="margin-top:28px"><button class="cell danger center" data-act="reset">' + t('data.reset') + '</button></div>';
}

// «Телефон и компьютер» — всё, что их связывает, в одном месте: подключение и синхронизация, ансамбль, раздача песен
// в сети и приём файлов (LocalSend)
const linkAvail = (app) => !!((app.syncSrv && app.syncSrv.avail) || Capacitor.isNativePlatform() || (DEV && app.output));
// «Вывод» (Melete DEV, слово автора 18.11.2026): куда уходит звук — та же шторка, что в сессии. Режимы «Пульт» и «Синхронизация базы»
// у каждого сопряжённого устройства — переключатели ниже (core/linkmode.js, хранение в melete.sync); здесь только вход в шторку
// Работа компьютера (слово автора 26.11.2026): дорожки, разбор записи, текст — считает компьютер; телефон сам не делит (src/core/autostems.js). Раздел «Связь»
function pcWorkHTML(app) {
  const st = app.store.state.settings;
  return (WEB ? '' : (
    '<div class="hdr">' + t('auto.pcTitle') + '</div><div class="group">' + (isDesktop() && app.jobs && app.jobs.supported() ? '<div class="cellcol">' + lseg('autostems', [['off', t('auto.off')], ['6', t('auto.allStems')]], autoMode(st) === 'off' ? 'off' : '6', t('auto.stems')) + '<div class="segcap">' + t(isDesktop() ? 'auto.stemsHint' : 'auto.stemsHintPhone') + '</div></div>' + (isDesktop() ? '' : '<div class="cellcol">' + lseg('pcstems', [['off', t('auto.off')], ['6', t('auto.allStems')]], pcStems(st) === 'off' ? 'off' : '6', t('auto.pcStems')) + '<div class="segcap">' + t('auto.pcStemsHint') + '</div></div>') + '<div class="cell"><span class="grow">' + t('auto.hq') + '<span class="bksub">' + t(isDesktop() ? 'auto.hqHintPc' : 'auto.hqHintAsk') + '</span></span>' + psw('autoHq', autoHq(st), t('auto.hq')) + '</div>' +
      '<div class="cellcol">' + lseg('autopower', [['charge', t('auto.powerCharge')], ['always', t('auto.powerAlways')]], autoPower(st), t('auto.power')) + '<div class="segcap">' + t('auto.powerHint') + '</div></div>' : '') +
    '<div class="cell"><span class="grow">' + t('auto.ana') + '</span>' + psw('autoAna', autoAna(st), t('auto.ana')) + '</div>' +
    (app.jobs && app.jobs.lyricsSupported() ? '<div class="cell"><span class="grow">' + t('auto.lyr') + '<span class="bksub">' + t('auto.lyrHint') + '</span></span>' + psw('autoLyr', autoLyr(st), t('auto.lyr')) + '</div>' : '') + '</div>' ));
}
// Страница «Устройства» (screens/devices.js): список устройств, мастер подключения, «Другие способы» — старые блоки раздач и работы компьютера
// Код страницы большой и нужен редко — грузится при первом открытии настроек, а не при запуске (размер старта, 15.12.2026)
let DEVS = null, devsWait = null;
function loadDevs(then) {
  if (DEVS) return;
  if (!devsWait) devsWait = import('./devices.js').then((m) => { DEVS = m; }).catch((e) => { devsWait = null; log('panel', 'страница «Устройства» не загрузилась: ' + ((e && e.message) || e), 'w'); });
  if (then) devsWait.then(() => { if (DEVS) then(); });
}
function linkHTML(app) {
  if (!DEVS) return '<div class="large">' + t('page.link') + '</div>';
  return DEVS.devicesHTML(app, { sections: { guest: () => guestHTML(app), localSend: () => localSendHTML(app), pcWork: () => pcWorkHTML(app), deskBg: () => deskBgHTML(app) } });
}

// Компьютер в фоне (DEV, deskbg.js): значок в области уведомлений, закрытие крестиком — в значок. По умолчанию выключено
function deskBgHTML(app) {
  const B = app.deskBg;
  if (!B || !B.avail) return '';
  const on = app.store.state.settings.deskBg === true;
  return '<div class="hdr">' + t('bg.title') + '</div><div class="group"><div class="cell"><span class="grow">' + t('bg.sw') + '</span>' + psw('deskBg', on, t('bg.sw')) + '</div></div>' +
    '<p class="ftr">' + (B.err === 'tray' ? '<b class="danger">' + t('bg.err') + '</b><br>' : '') + t('bg.hint') + (on ? '<br><b>' + t('bg.warn') + '</b>' : '') + '</p>';
}
// Раздача в своей сети (src/core/guest.js, docs/guest-web.md): гости открывают песни в браузере телефона.
// Открытая — вбил адрес, и внутри; закрытая — только по QR-коду и с подтверждением здесь. Ведёт хозяин, можно передать гостю
function guestHTML(app) {
  const G = app.guest;
  if (!G || !G.avail) return '';
  const c = G.cfg, on = G.status.on, sets = setlistsOf(app.store.state), url = G.url(c.mode === 'closed');
  const guests = on ? G.guests() : [];
  return '<div class="hdr">' + t('gs.title') + '</div><div class="group"><div class="cell"><span class="grow">' + t('gs.on') + '</span>' + psw('guestOn', on, t('gs.on')) + '</div>' +
    '<div class="cellcol">' + seg('gmode', [['open', t('gs.open')], ['closed', t('gs.closed')]], c.mode, t('gs.mode')) + '<div class="segcap">' + t(c.mode === 'closed' ? 'gs.closedHint' : 'gs.openHint') + '</div></div>' +
    '<div class="cellcol">' + seg('gscope', [['all', t('gs.all')], ['set', t('gs.set')]], c.scope, t('gs.what')) +
      (c.scope === 'set' ? (sets.length ? '<select class="inp" data-gset aria-label="' + esc(t('gs.set')) + '">' + sets.map((x) => '<option value="' + esc(x.id) + '"' + (x.id === c.set ? ' selected' : '') + '>' + esc((x.title || t('gs.set')) + (x.at ? ' · ' + new Date(x.at).toLocaleDateString() : '') + ' · ' + x.n) + '</option>').join('') + '</select>' : '<div class="segcap">' + t('gs.noSets') + '</div>') : '') + '</div>' +
    '<div class="cell"><span class="grow">' + t('gs.audio') + '<span class="bksub">' + t('gs.audioHint') + '</span></span>' + psw('guestAudio', c.audio, t('gs.audio')) + '</div>' +
    (on ? '<div class="cellcol gsqr"><div class="gsqrimg" data-qr="' + esc(url) + '">' + qrHTML(url) + '</div><b class="num sybig">' + esc(url.replace(/\?t=.*$/, '').replace(/\/$/, '')) + '</b><span class="l2">' + t(c.mode === 'closed' ? 'gs.qrOnly' : 'gs.addr') + '</span></div>' +
      '<div class="cell"><span class="grow">' + t('gs.leader') + '<span class="psub">' + esc(G.leader === 'host' ? t('gs.host') : ((guests.find((x) => x.lead) || {}).name || '')) + '</span></span>' + (G.leader !== 'host' ? '<button class="link" data-act="glead" data-k="host">' + t('gs.takeBack') + '</button>' : '') + '</div>' +
      guests.map((x) => '<div class="cell"><span class="grow">' + esc(x.name) + '<span class="psub">' + t(x.ok ? (x.lead ? 'gs.leading' : 'gs.in') : 'gs.asks') + '</span></span>' +
        (x.ok ? (x.lead ? '' : '<button class="link" data-act="glead" data-k="' + esc(x.id) + '">' + t('gs.giveLead') + '</button>') + '<button class="link danger" data-act="gkick" data-k="' + esc(x.id) + '">' + t('gs.kick') + '</button>'
          : '<button class="link" data-act="gok" data-k="' + esc(x.id) + '">' + t('gs.allow') + '</button><button class="link danger" data-act="gno" data-k="' + esc(x.id) + '">' + t('gs.deny') + '</button>') + '</div>').join('') : '') +
    '</div><p class="ftr">' + t('gs.hint') + '</p>';
}

// Все инструкции: механизмы приложения и инструменты; «Показывать все снова»
function helpHTML(app) {
  const st = app.store.state.settings, never = st.helpSeen || {};
  const row = (key, icon, color, name, id) => '<button class="cell" data-hshow="' + esc(key) + '"><span class="ticon" style="--tc:' + color + ';--on:' + onColor(color) + '">' + icon + '</span><span class="grow">' + esc(name) +
    (never[id] ? '<span class="psub">' + t('help.never') + '</span>' : '') + '</span>' + CHEV + '</button>';
  const core = CORE_TOPICS.filter((k) => !st.toolsOnly || ['folder', 'share', 'owndata'].includes(k)).map((k) => { const tp = coreTopic(k); return row('core:' + k, tp.icon, tp.color, tp.name, tp.id); });
  const mods = modules.filter((m) => !m.tab && helpOf(m) && (!CHURCH_MODULES.includes(m.id) || st.church)).map((m) => row(m.id, m.icon, m.color || '#8E8E93', moduleName(m), m.id));
  return '<div class="large">' + t('page.help') + '</div>' +
    '<div class="group"><div class="cell"><span class="grow">' + t('help.offTitle') + '</span>' + psw('helpOn', !st.helpOff, t('help.offTitle')) + '</div></div><p class="ftr">' + t('help.offHint') + '</p>' +
    '<div class="hdr">' + t('help.listCore') + '</div><div class="group">' + core.join('') + '</div>' +
    '<div class="hdr">' + t('help.listTools') + '</div><div class="group">' + mods.join('') + '</div>' +
    '<div class="group" style="margin-top:12px"><button class="cell act" data-helpreset>' + t('help.all') + '</button></div>';
}

// Модули (встроенные и личные из src/modules-local) и функции ядра: включить и выключить
const theoryFind = (st) => (st.theory || {}).find === true;
// Все инструменты переключателями (плотные строки) — с 14.12.2026 прямо на странице «Инструменты и режимы» (была вложенная «Модули и инструменты»)
function modsList(app) {
  const st = app.store.state.settings, lang = getLang();
  const row = (id, icon, color, name, about, extra = '', help = false) => '<div class="cell"><span class="ticon" style="--tc:' + color + ';--on:' + onColor(color) + '">' + icon + '</span><span class="grow"><span' + (help ? ' class="hqt" data-help="' + id + '"' : '') + '>' + esc(name) + extra +
    '</span>' + (about ? '<span class="st l2" style="display:block;font-size:12px">' + esc(about) + '</span>' : '') + '</span>' +
    '<label class="sw"><input type="checkbox" data-feat="' + id + '"' + (isOn(st, id) ? ' checked' : '') + ' aria-label="' + esc(name) + '"><i></i></label></div>';
  const aboutOf = (m) => (m.i18n?.[lang]?.about ?? m.i18n?.ru?.about ?? (m.about && (m.about[lang] || m.about.ru)) ?? '');
  return '<div class="modsp">' +
    // по категориям: цвет раздела — из системы цветов
    CATEGORIES.map((cat) => {
      const list = modules.filter((m) => (!CHURCH_MODULES.includes(m.id) || st.church) && !m.partOf && (m.local ? 'util' : categoryOf(m.id)) === cat);
      if (!list.length) return '';
      return '<div class="hdr featcat"><i class="catdot" style="background:' + hueColor(st, CATEGORY_HUE[cat]) + '"></i>' + t('feat.cat.' + cat) + '</div><div class="group">' +
        list.map((m) => row(m.id, m.icon, m.color || '#8E8E93', moduleName(m), aboutOf(m), m.local ? ' <span class="lchip sm off">' + t('feat.local') + '</span>' : '', !!helpOf(m))).join('') + '</div>';
    }).join('') +
    // определитель аккордов и гамм в «Теории»: выключен по умолчанию (слово автора 06.11.2026)
    (isOn(st, 'theory') ? '<div class="group" style="margin-top:12px"><div class="cell"><span class="grow"><span>' + t('feat.theoryFind') + '</span><span class="st l2" style="display:block;font-size:13px">' +
      t('feat.theoryFind.about') + '</span></span><label class="sw"><input type="checkbox" data-thfind' + (theoryFind(st) ? ' checked' : '') + ' aria-label="' + esc(t('feat.theoryFind')) + '"><i></i></label></div></div>' : '') +
    '</div>';
}
function featHTML(app) {
  const st = app.store.state.settings;
  return '<div class="large">' + t('feat.title') + '</div>' +
    // режимы всего приложения: «Только инструменты» (перенесён из «Недели», 14.12.2026) и церковный (Библия и чтения дня)
    '<div class="hdr">' + t('feat.modes') + '</div><div class="group">' +
    '<div class="cell"><span class="grow">' + t('feat.toolsOnly') + '</span>' + psw('toolsOnly', !!st.toolsOnly, t('feat.toolsOnly')) + '</div>' +
    '<div class="cell"><span class="grow">' + t('church.title') + '</span>' + psw('church', !!st.church, t('church.title')) + '</div>' +
'</div>' +
    '<p class="ftr">' + t(st.church ? 'church.hintOn' : 'church.hint') + (st.church && st.bible && st.bible.start ? ' ' + t('church.since', { d: st.bible.start.split('-').reverse().join('.') }) : '') + '</p>' +
    // инструменты — переключателями тут же, по разделам (слово автора 26.11.2026: одним экраном; 14.12.2026: без вложенной страницы); выключить можно и удержанием на главной
    modsList(app) +
    // пакеты моделей (полный рояль, вокал телефона): скачать один раз, удалить (src/core/packs.js)
    packsHTML() +
    // работа в фоне (Android): разрешения — батарея, уведомления, настройки приложения
    (bgAvailable() ? '<div class="hdr">' + t('bg.feat') + '</div><div data-bgbox><p class="ftr" style="margin-top:0">' + t('bg.featHint') + '</p>' + bgRows(null) + '</div>' : '') +
    // управление звуком вне приложения: шторка, плавающая кнопка, всплывающее окно (Android, src/core/player.js)
    (playerAvailable() ? (() => { const c = bgCtl(st), row = (k) => '<div class="cell"><span class="grow"><span>' + t('pl.' + k) + '</span><span class="st l2" style="display:block;font-size:13px">' + t('pl.' + k + '.about') + '</span></span>' +
      '<label class="sw"><input type="checkbox" data-bgctl="' + k + '"' + (c[k] ? ' checked' : '') + ' aria-label="' + esc(t('pl.' + k)) + '"><i></i></label></div>';
      return '<div class="hdr">' + t('pl.hdr') + '</div><div class="group">' + ['float'].map(row).join('') + '</div><p class="ftr">' + t('pl.hint') + '</p>'; })() : '') +
    // экран не гаснет, пока приложение открыто (src/core/screenon.js), — по умолчанию включено
    '<div class="hdr">' + t('scr.hdr') + '</div><div class="group"><div class="cell"><span class="grow">' + t('scr.on') + '</span><label class="sw"><input type="checkbox" data-psw="screenOn"' + (st.screenOn === true ? ' checked' : '') + ' aria-label="' + esc(t('scr.on')) + '"><i></i></label></div></div>' +
    // защита игры от снимка экрана тремя пальцами (Android)
    (guardAvailable() ? '<div class="hdr">' + t('guard.hdr') + '</div><div class="group"><div class="cell"><span class="grow">' + t('guard.on') + '</span><label class="sw"><input type="checkbox" data-psw="guardShots"' + (st.guardShots !== false ? ' checked' : '') + ' aria-label="' + esc(t('guard.on')) + '"><i></i></label></div></div><p class="ftr">' + t('guard.hint') + '</p>' : '') +
    '<p class="ftr">' + t('feat.own') + '</p>' +
    (skippedModules.length ? '<p class="ftr" style="color:var(--red)">' + esc(t('feat.skipped', { list: skippedModules.map((x) => x.path.split('/').slice(-2, -1)[0] + ' (' + x.err + ')').join(', ') })) + '</p>' : '');
}

// Вкладки внизу: порядок и состав. С 12.12.2026 панель фиксирована и порядок вкладок не действует; с 14.12.2026 страницы нет в корне настроек,
// её единственная рабочая настройка — порядок значков панели занятия (dockHTML) — на странице «Занятие». Код страницы оставлен до решения автора

const GRIP_IC = '<svg viewBox="0 0 24 24"><path d="M5 9h14M5 15h14"/></svg>';
// «Главная и веер» (14.12.2026; раньше здесь были «Вкладки», но панель внизу закреплена с 12.12.2026): веер инструментов,
// его чувствительность и любимые (быстрый доступ). Раньше всё это открывалось только удержанием значка в ряду быстрого доступа,
// а при включённом веере (по умолчанию) этот ряд не рисуется. Порядок значков занятия — на странице «Занятие»
function tabsHTML(app) {
  const st = app.store.state.settings, on = radialOn(st);
  return '<div class="large">' + t('page.tabs') + '</div>' +
    '<div class="group"><div class="cell"><span class="grow">' + esc(t('fan.on')) + '</span>' + psw('radial', on, t('fan.on')) + '</div>' +
    (on ? '<div class="cellcol"><span>' + esc(t('fan.sens')) + '</span><div style="margin-top:8px">' + seg('fansens', [['low', t('fan.sens.low')], ['mid', t('fan.sens.mid')], ['high', t('fan.sens.high')]], st.fanSens || 'mid', t('fan.sens')) + '</div></div>' : '') + '</div>' +
    (on ? '<p class="ftr">' + esc(t('fan.hint')) + '</p>' : '') +
    '<div class="group"><button class="cell" data-quickedit><span class="grow">' + esc(t(on ? 'fan.favs' : 'home.quick')) + '<span class="psub">' + esc(t('fan.favsSub')) + '</span></span>' + CHEV + '</button></div>';
}

// Порядок значков нижней панели занятия по умолчанию (у песни может быть свой — удержание значка на панели); страница «Занятие»
function dockHTML(st) {
  const list = dockGroups(st);
  return '<div class="hdr">' + t('dock.title') + '</div><div class="group">' + list.map((g, i) => { const m = moduleById(g), n = m ? moduleName(m) : g;
    return '<div class="cell" data-dock-row="' + g + '"><span class="ticon" style="--tc:' + ((m && m.color) || 'var(--tint)') + ';--on:' + ((m && m.on) || '#fff') + '">' + (m ? m.icon : '') + '</span><span class="grow">' + esc(n) + '</span>' +
      '<span class="rgrip" aria-hidden="true">' + GRIP_IC + '</span>' + '</div>'; }).join('') +
    (st.dockOrder ? '<button class="cell act center" data-dockreset>' + t('dock.resetDef') + '</button>' : '') + '</div>';
}

function updCell(app) {
  const U = app.updater;
  if (!U || !U.platform) return '';
  const st = U.state, news = (st.st === 'avail' && !U.skipped) || st.st === 'down' || st.st === 'ready';
  const sub = st.st === 'ready' ? t('upd.card.ready', { n: st.info.build }) : st.st === 'down' ? t('upd.card.down') : news ? t('upd.card.avail', { n: st.info.build }) : t('upd.sub', { b: U.build || '—', ch: t(U.channel === 'dev' ? 'upd.dev' : 'upd.pre') });
  return '<div class="group"><button class="cell" data-act="upd"><span class="ticon" style="' + iconBg(app.store.state.settings, 'teal') + '">' + UPD_IC + '</span><span class="grow">' + t('upd.title') + '<span class="psub">' + esc(sub) + '</span></span>' + (news ? '<i class="rdot" aria-hidden="true"></i>' : '') + CHEV + '</button></div>';
}

function rootHTML(app) {
  const cellA = (act, hue, ic, name, sub) => '<button class="cell" data-act="' + act + '"><span class="ticon" style="' + iconBg(app.store.state.settings, hue) + '">' + ic + '</span><span class="grow">' + name + '<span class="psub">' + sub + '</span></span>' + CHEV + '</button>';
  const all = app.store.sessions(), n = app.store.songs().length, weeks = streakInfo(all, app.store.state.settings).weeks;
  const pr = app.store.state.settings.profile || {}, sub = (pr.instruments || []).map((k) => t('inst.' + k)).join(', ');
  // Вместо аватара — лига (самоцвет по часам практики в приложении); нажатие — подробности. Званий и уровня нет.
  // «Только инструменты»: ни лиги, ни итогов — обычный аватар, и в списке нет статистики, недели, уведомлений
  const plain = !!app.store.state.settings.toolsOnly, short = pr.level === 'beginner';
  return '<div class="phero">' + (plain ? '<div class="pav">' + AVATAR + '</div>' : '<canvas class="pstone" data-stone="home" role="button" tabindex="0" aria-label="' + esc(t('stone.title')) + '"></canvas>') +
    // компактно (слово автора 06.11.2026: камень меньше, настройки выше): камень слева, имя и лига справа
    '<div class="phtxt"><div class="large" style="margin:0">' + esc(pr.name || t('panel.title')) + '</div>' +
    (plain ? '' : '<button class="prname" data-act="gem">' + esc(t('stone.title')) + '</button>') +
    (sub ? '<div class="l2" style="font-size:15px">' + esc(sub) + '</div>' : '') + '</div></div>' +
    // всего — только практика в приложении: часы «до приложения» воображаемые и в итоги не идут
    (plain ? '' : '<div class="tiles num"><div class="tile"><b>' + fmtDur(gemSec(all)) + '</b><span>' + t('panel.total') + '</span></div><div class="tile"><b>' + n + '</b><span>' + tn('panel.songsWord', n) + '</span></div>' +
    '<button class="tile stile" data-act="streak"><b>' + FLAME + weeks + '</b><span>' + esc(t('streak.inRowShort', { w: tn('streak.weeksWord', weeks) })) + '</span></button></div>') +
    (plain ? '' : '<div class="psearchw"><input class="inp psearch" type="search" enterkeyhint="search" placeholder="' + esc(t('panel.search')) + '" aria-label="' + esc(t('panel.search')) + '"></div>') +
    // демонстрация: быстрый переход между сценариями (профессионал, ученик, учитель) — у каждого свои данные (слово автора 25.11.2026)
    (SHOWCASE && globalThis.__SCEN__ ? '<div class="hdr">' + t('show.scen') + '</div><div class="group"><div class="cell"><div class="seg" role="group" aria-label="' + t('show.scen') + '">' + globalThis.__SCEN__.list.map((k) => '<button data-act="scen" data-v="' + k + '" aria-pressed="' + (k === globalThis.__SCEN__.cur) + '">' + t('show.scen.' + k) + '</button>').join('') + '</div></div></div>' : '') +
    // строка профиля (как Apple ID в «Настройках» iOS, 14.12.2026): «Обо мне» с инструментами и часами практики в приложении; уровня нет (решение автора)
    '<div class="group"><button class="cell" data-pp="me"><span class="ticon" style="' + iconBg(app.store.state.settings, PAGES.me[0]) + '">' + PAGES.me[1] + '</span><span class="grow">' + t('page.me') +
      '<span class="psub">' + esc([sub, plain ? '' : fmtDur(gemSec(all))].filter(Boolean).join(' · ') || t('page.me.sub')) + '</span></span>' + CHEV + '</button></div>' +
    // у новичка редкие страницы — не в своих группах, а отдельной группой «Дополнительно» внизу (разбор экранов 14.12.2026; раньше — под кнопкой «Ещё»)
    (short ? [...PAGE_GROUPS.map(([g, ks]) => [g, ks.filter((k) => !BEGINNER_MORE.includes(k))]), ['extra', BEGINNER_MORE]] : PAGE_GROUPS).map(([g, ks]) => {
      const list = ks.filter((k) => (!plain || !PLAIN_HIDE.includes(k)) && (k !== 'link' || linkAvail(app)) && (k !== 'gdrive' || gdriveShown()) && (k !== 'notif' || !WEB) && (k !== 'bible' || !!app.store.state.settings.church) && (k !== 'ai' || app.ai.avail) && !(studentOn(app.store.state.settings) && STUDENT_HIDE.includes(k)));
      const extra = g === 'help' ? cellA('diag', 'graphite', BUG, t('report.title'), t('report.sub2')) + cellA('idea', 'blue', PLANE, t('contact.title'), t('contact.sub')) : '';
      return list.length ? (g === 'data' ? '<div style="height:18px"></div>' : '<div class="hdr">' + t('pg.' + g) + '</div>') + '<div class="group">' + list.map((k) => { const [c, ic] = PAGES[k]; return '<button class="cell" data-pp="' + k + '"><span class="ticon" style="' + iconBg(app.store.state.settings, c) + '">' + ic + '</span><span class="grow">' + t('page.' + k) + '<span class="psub">' + t(k === 'link' && !isDesktop() ? 'page.link.subPh' : 'page.' + k + '.sub') + '</span></span>' + CHEV + '</button>'; }).join('') + extra + '</div>' : '';
    }).join('') +
    (DEV && VARIANTS.length ? '<div class="group" style="margin-top:20px">' +
      (DEV && VARIANTS.length ? '<button class="cell" data-act="variants"><span class="ticon" style="' + iconBg(app.store.state.settings, 'indigo') + '">' + VAR_IC + '</span><span class="grow">' + t('variant.title') + '<span class="psub">' + t('variant.sub') + '</span></span>' + CHEV + '</button>' : '') +
      '</div>' : '') +
    // обновление — внизу, как и было (слово автора 25.11.2026: наверх не вытаскивать); красная точка и карточка на главной остались
    updCell(app).replace('<div class="group">', '<div class="group" style="margin-top:12px">') +
    '<div class="group" style="margin-top:12px">' + ['about', 'tos', 'priv', 'lic'].map((k) => '<button class="cell" data-act="legal" data-v="' + k + '"><span class="grow">' + t('legal.' + k) + '</span>' + CHEV + '</button>').join('') + '</div>' +
    '<div class="about"><b>Melete</b> · ' + t('panel.version', { v: VERSION }) + ' · ' + t(Capacitor.isNativePlatform() ? 'panel.kindApk' : isDesktop() ? 'panel.kindWin' : import.meta.env.MODE === 'showcase' ? 'panel.kindShow' : 'panel.kindWeb') + '<br>' + t('panel.author') + '<br>' + t('panel.madeWith') + '</div>';
}

/* ---------- панель ---------- */

// Полноэкранная панель профиля; page — 'root' или ключ PAGES
export function createPanel(app, onChange) {
  // нагрузка звука в настройках — живая строка, пока она на экране
  setInterval(() => {
    const el = document.querySelector('[data-sndload]'); if (!el) return; const m = app.audio.load;
    if (!m || !m.ready) return;
    el.textContent = Math.round(m.value * 100) + ' %';
    const bar = document.querySelector('[data-sndbar]'); if (bar) { bar.style.width = Math.round(Math.min(1, m.value) * 100) + '%'; bar.dataset.lvl = m.level; }
  }, 1000);
  let page = null, layer = null, input = null, lastPage = null, lastHtml = '';
  // откуда пришли (разбор экранов 14.12.2026): страницы, пройденные внутри настроек; «‹» возвращает на предыдущую, а со страницы,
  // открытой прямо с главной (неделя, статистика, Библия…), — туда, откуда открыли, как «Готово» (раньше — в корень настроек)
  let trail = [];
  // куда ведёт «‹»: прошлая страница; открыли страницу прямо с Главной или из инструмента — «‹» нет, «Готово» возвращает туда (разбор экранов 14.12.2026)
  const backTo = () => (trail.length ? trail[trail.length - 1] : trail.out ? '' : page === 'mods' ? 'feat' : 'root');
  // Смена языка или вида: строки и стили меняются на месте — настройки остаются открытыми на той же странице
  const relang = () => { const st = app.store.state.settings; loadLang(st.lang).then(() => { app.relang(); render(); onChange(); }); };
  const devCtx = { render: () => render(), onChange: () => onChange() };
  const render = () => {
    if (!page) { if (layer) { leave(layer, 260); layer = null; } lastPage = null; bgAll = false; document.body.dataset.bgp = ''; return; }
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'panelLayer';
      layer.className = 'panel';
      layer.setAttribute('role', 'dialog');
      layer.setAttribute('aria-modal', 'true');
      layer.setAttribute('aria-label', t('panel.aria'));
      document.body.appendChild(layer);
      bind();
    }
    const sub = page !== 'root', y = layer.scrollTop, navY = (layer.querySelector('.pdnav') || {}).scrollTop || 0;
    // mods — прежняя вложенная «Модули и инструменты», теперь та же страница, что «Инструменты и режимы»
    const PAGE_HTML = { root: rootHTML, me: meHTML, stats: statsHTML, week: weekHTML, sess: sessHTML, sound: soundHTML, bible: bibleHTML, look: lookHTML, notif: notifHTML, mascot: mascotHTML, data: dataHTML, link: linkHTML, gdrive: gdriveHTML, feat: featHTML, mods: featHTML, tabs: tabsHTML, help: helpHTML, student: studentHTML, class: classHTML, ai: aiHTML };
    // длинные списки (неделя, модули, вкладки, помощь) — плотные строки: страница короче, цели касания ≥ 44 px (слово автора 21.11.2026; ui/screens.css `.group.tight`)
    const TIGHT = { week: 1, sess: 1, feat: 1, mods: 1, tabs: 1, help: 1 };
    for (const k of Object.keys(TIGHT)) { const f = PAGE_HTML[k]; PAGE_HTML[k] = (a) => f(a).replace(/<div class="group">/g, '<div class="group tight">'); }
    // Компьютер (ui/desk.js): две колонки, как настройки системы — слева профиль и разделы, справа выбранный раздел
    // новичок («Н11/Н12»): короткие страницы «Ещё» и «Неделя», нижняя панель остаётся видна
    PAGE_HTML.bweek = begWeekHTML;
    const begP = begPanelOn(app.store.state.settings, isDesk()) && !bgAll && (page === 'root' || page === 'bweek');
    if (begP && page === 'root') PAGE_HTML.root = begMoreHTML;
    layer.classList.toggle('bgp-on', begP);
    document.body.dataset.bgp = begP ? page : '';
    layer.style.bottom = begP ? ((document.querySelector('.tabbar') || {}).offsetHeight || 0) + 'px' : '';
    const desk = isDesk(), shown = desk && page === 'root' ? 'me' : page;
    const body = desk ? '<div class="pdesk" data-shown="' + shown + '"><aside class="pdnav">' + rootHTML(app) + '</aside><section class="pdpage" data-shown="' + shown + '">' + PAGE_HTML[shown](app) + '</section></div>' : PAGE_HTML[page](app);
    const html = '<div class="wrap" style="padding-bottom:40px"><div class="navrow">' + (sub && !desk && backTo() ? '<button class="ic sm plain" data-pback data-pp="' + backTo() + '" aria-label="' + esc(t('panel.back')) + '">' + icons.back + '</button>' : '<span></span>') +
      '<button class="link b" data-act="pclose">' + t('ui.done') + '</button></div>' + body + '</div>';
    // Статус связи, папки и синхронизации приходит каждую секунду: если экран не изменился, его не трогаем — иначе прокрутка и ввод сбрасываются («бросает наверх»)
    if (lastPage === page && html === lastHtml && layer.firstChild) return;
    lastHtml = html; layer.innerHTML = html;
    if (desk) { const cur = layer.querySelector('.pdnav [data-pp="' + shown + '"]'); if (cur) cur.setAttribute('aria-current', 'page'); }
    // переход между страницами: вперёд — справа, назад в корень — слева; перерисовка той же страницы — без движения
    if (lastPage && lastPage !== page && !desk) layer.firstChild.classList.add(page === 'root' ? 'pback' : 'pfwd');
    const keep = !(lastPage && lastPage !== page);
    layer.scrollTop = keep ? y : 0;
    if (keep) { const nv = layer.querySelector('.pdnav'); if (nv) nv.scrollTop = navY; requestAnimationFrame(() => { if (layer && layer.isConnected && Math.abs(layer.scrollTop - y) > 2) { layer.scrollTop = y; if (nv) nv.scrollTop = navY; } }); } // после пояснений (foldHints) страница короче — прокрутку возвращаем ещё раз
    lastPage = page;
    closeHint(); foldHints(layer, true); // настройки приложения — без поясняющих текстов вовсе (слово автора 21.11.2026): объяснения — в инструкциях инструментов
    if (page === 'look') mountSizePreview(app, layer);
    if (page === 'root' || desk) mountStones(app, layer);
    // инструкции к разделам: папка Melete — на «Данных», характер Мелеты — на «Уведомлениях»
    if (page === 'data') { fillStorage(layer); coreHelp(app, 'folder'); if (copies === null) loadCopies(app, () => { if (page === 'data') render(); }); if (snaps === null) loadSnaps(app, () => { if (page === 'data') render(); }); }
    if (page === 'mascot') coreHelp(app, 'melete');
    if (page === 'sound' || shown === 'sound') sigMount(app, () => render());
    if (page === 'class') import('./classpage.js').then((m) => m.autoPull(app, () => { if (page === 'class') render(); }));
    if (page === 'notif') mountMelete(layer);
    if (page === 'week' || shown === 'week') mountPlan(layer, app);
    if (page === 'bweek') mountBegWeek(app, layer);
    if (page === 'link' || shown === 'link') { if (DEVS) DEVS.devicesMount(app, devCtx); else loadDevs(() => { if (page === 'link' || shown === 'link') render(); }); } else loadDevs(); // сеть («Нет Wi-Fi») и обновление времени
    // работа в фоне: отметки ✓ у выданных разрешений — после ответа системы
    const bb = (page === 'feat' || page === 'mods') && layer.querySelector('[data-bgbox]');
    if (bb) {
      bgStatus().then((st) => { if (st && bb.isConnected) bb.innerHTML = '<p class="ftr" style="margin-top:0">' + t('bg.featHint') + '</p>' + bgRows(st); });
      bindBg(bb, () => setTimeout(render, 1500));
    }
  };
  const changed = () => { app.store.settingsChanged(); render(); onChange(); };
  let offPacks = null;
  function bind() {
    if (offPacks) offPacks();
    offPacks = bindPacks(layer);
    // папка Melete: состояние синхронизации — на странице «Данные и копии»
    if (app.folder) app.folder.subscribe(() => { if ((page === 'data' || page === 'link') && layer && layer.isConnected) render(); });
    if (app.localSend) app.localSend.subscribe(() => { if ((page === 'data' || page === 'link') && layer && layer.isConnected) render(); });
    if (app.mesh) app.mesh.subscribe(() => { if ((page === 'link' || page === 'student') && layer && layer.isConnected) render(); });
    if (app.syncSrv) app.syncSrv.subscribe(() => { if ((page === 'data' || page === 'link') && layer && layer.isConnected) render(); });
    if (app.guest) app.guest.subscribe(() => { if ((page === 'data' || page === 'link') && layer && layer.isConnected) render(); });
    if (app.syncCli) app.syncCli.subscribe(() => { if ((page === 'data' || page === 'link') && layer && layer.isConnected) render(); });
    // характер Мелеты (страница «Уведомления»)
    bindPlan(layer, app, (ch) => (ch ? changed() : render()));
    bindMelete(layer, () => app.store.state.settings, { save: () => { app.store.settingsChanged(); onChange(); }, rerender: () => render() });
    // свои цвета: при выборе — сразу на экране, сохраняется по закрытию палитры (change)
    const ownSet = (el) => { const st = app.store.state.settings, v = el.value.toUpperCase(); if (el.dataset.owncolor === 'main') { st.ownMain = v; st.palette = 'own'; } else st.ownBg = v; applyTheme(st); };
    layer.addEventListener('input', (e) => { if (e.target.dataset && e.target.dataset.owncolor) ownSet(e.target); });
    // поиск по настройкам (разбор 27.11.2026): прячет строки, где нет запроса, и заголовки групп без строк; ничего не перерисовывает
    layer.addEventListener('input', (e) => {
      if (!e.target.matches || !e.target.matches('.psearch')) return;
      const q = e.target.value.trim().toLowerCase();
      layer.querySelectorAll('.group').forEach((g) => {
        if (g.closest('.psearchw')) return;
        let any = false;
        g.querySelectorAll(':scope > .cell').forEach((c) => { const hit = !q || c.textContent.toLowerCase().includes(q); c.hidden = !hit; if (hit) any = true; });
        g.hidden = !any;
        const h = g.previousElementSibling; if (h && h.classList.contains('hdr')) h.hidden = !any;
      });
    });
    // ползунки обоев: на ходу — сразу на экране, в настройки — по отпусканию
    layer.addEventListener('input', (e) => {
      const k = e.target.dataset && e.target.dataset.wallsl; if (!k) return;
      const st = app.store.state.settings, v = +e.target.value;
      if (k === 'dim') { st.glassWallDim = v; st.glassWallDimUser = true; } else { st.glassWallBlur = v; st.glassWallBlurUser = true; }
      st.glassWallTuned = true;                                    // человек двинул ползунок — этот параметр больше не «авто»
      const o = layer.querySelector('[data-wallslv="' + k + '"]'); if (o) o.textContent = v + (k === 'blur' ? ' px' : ' %');
      applyTheme(st);
    });
    layer.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.wallsl) { app.store.settingsChanged(); render(); onChange(); } });
    layer.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.owncolor) { ownSet(e.target); changed(); } });
    // «Вкладки»: удержать вкладку и вести вверх-вниз — новый порядок
    // порядок значков панели занятия — тоже жестом
    sortable(layer, '[data-dock-row]', 'data-dock-row', (ids) => { const st = app.store.state.settings; st.dockOrder = ids; app.store.settingsChanged(); render(); });
    layer.addEventListener('click', (e) => {
      const g = (s) => e.target.closest(s);
      let b;
      if (g('[data-pback]')) { if (trail.length) page = trail.pop(); else if (trail.out) { panel.close(); return; } else page = page === 'mods' ? 'feat' : 'root'; render(); layer.scrollTop = 0; return; }
      if ((b = g('[data-pp]'))) { if (b.dataset.pp !== page && !isDesk()) trail.push(page); page = b.dataset.pp; render(); layer.scrollTop = 0; return; }
      if (g('[data-act="pclose"]')) { panel.close(); return; }
      if (DEVS && DEVS.devicesClick(app, e.target, devCtx)) return; // страница «Устройства»: карточки, мастер, «Другие способы»
      if (studentClick(app, e.target, () => { render(); onChange(); })) return;
      if (classClick(app, e.target, () => { render(); onChange(); })) return;
      if (page === 'bible' && normClick(app, e.target, () => { render(); onChange(); })) return;
      if ((page === 'sound' || isDesk()) && sigClick(app, e.target, () => render())) return;
      if (page === 'ai' && aiClick(app, e.target, () => { render(); onChange(); }, () => import('./aichat.js').then((m) => m.openChat(app, { onSettings: () => {} })))) return;
      if ((b = g('[data-dockup]'))) { const st = app.store.state.settings, l = dockGroups(st), i = l.indexOf(b.dataset.dockup); if (i > 0) { [l[i - 1], l[i]] = [l[i], l[i - 1]]; st.dockOrder = l; app.store.settingsChanged(); render(); } return; }
      if (g('[data-dockreset]')) { delete app.store.state.settings.dockOrder; app.store.settingsChanged(); render(); return; }
      if (g('[data-quickedit]')) { quickEdit(app, () => { render(); onChange(); }); return; } // «Главная и веер» → любимые
      if ((b = g('[data-seg="fansens"] [data-v]'))) { app.store.state.settings.fanSens = b.dataset.v; changed(); return; }
      if (g('[data-teacher]')) { import('./teacher.js').then((m) => m.teacherSheet(app)); return; }
      if ((b = g('[data-help]'))) { const m = moduleById(b.dataset.help); if (m) showHelp(app, m); return; }
      if (g('[data-helpreset]')) { resetHelp(app); toast(t('help.againDone')); render(); return; }
      if ((b = g('[data-hshow]'))) { const k = b.dataset.hshow, m = k.startsWith('core:') ? coreTopic(k.slice(5)) : moduleById(k); if (m) showHelp(app, m); return; }
      if (g('[data-bbartop]')) { const d = (app.device.bible ??= {}); d.barTop = g('[data-bbartop]').checked; app.saveDevice(); return; }
      if (g('[data-bplannew]')) { planSheet(app, () => { render(); onChange(); }); return; }
      if (g('[data-bplanedit]')) { planSheet(app, () => { render(); onChange(); }, app.bible.st().plan); return; }
      if (g('[data-brestart]')) { app.bible.setPlan(app.bible.st().plan, dayKeyOf(Date.now())); toast(t('church.restarted')); render(); onChange(); return; }
      if ((b = g('[data-appicon]'))) { app.store.state.settings.appIconOwn = true; setAppIcon(app.store.state.settings, b.dataset.appicon).then((ok) => { app.store.settingsChanged(); render(); toast(t(ok ? 'icon.done' : 'icon.fail')); }); return; }
      if ((b = g('[data-seg="sopen"] [data-v]'))) { app.store.state.settings.songOpen = ['auto', 'notes', 'audio', 'metro', 'both'].includes(b.dataset.v) ? b.dataset.v : 'auto'; app.store.settingsChanged(); render(); return; }
      if ((b = g('[data-seg="hirefresh"] [data-v]'))) { app.store.state.settings.hiRefresh = b.dataset.v === '60' ? '60' : 'auto'; app.store.settingsChanged(); render(); return; }
      if ((b = g('[data-seg="glref"] [data-v]'))) { app.store.state.settings.glassRefStrength = normStrength(b.dataset.v); applyTheme(app.store.state.settings); changed(); setTimeout(() => { const el = document.querySelector('[data-glref-st]'); if (el) el.innerHTML = glassRefStatus(); }, 900); return; }
      if ((b = g('[data-seg="glmode"] [data-v]'))) { app.store.state.settings.glassMode = b.dataset.v === 'frost' ? 'frost' : 'clear'; applyTheme(app.store.state.settings); changed(); return; }
      if (g('[data-wallpick]')) {
        wallChoose().then((f) => (f ? wallSet(f, app.store.state.settings) : null)).then((r) => { if (!r) return; if (!r.ok) toast(t('wall.err.' + r.why)); else if (r.tuned) app.store.settingsChanged(); applyTheme(app.store.state.settings); render(); }).catch((e) => { logErr('wall', e); toast(t('wall.err.read')); });
        return;
      }
      if (g('[data-wallauto]')) { const st = app.store.state.settings; wallTune(st, 'reset'); applyTheme(st); app.store.settingsChanged(); render(); onChange(); return; }
      if (g('[data-wallclear]')) { wallClear().then(() => { applyTheme(app.store.state.settings); render(); }); return; }
      if ((b = g('[data-seg="theme"] [data-v]'))) { app.store.state.settings.theme = b.dataset.v; applyTheme(app.store.state.settings); changed(); return; }
      if ((b = g('[data-seg="uistyle"] [data-v]'))) {
        const st = app.store.state.settings, was = st.uiStyle === 'mono' && st.monoLang !== false;
        st.uiStyle = b.dataset.v === 'mono' ? 'mono' : 'default';
        applyTheme(st); changed();
        // у «Минимала» свой язык (русский с греческими названиями) — строки меняются на месте
        if (was !== (st.uiStyle === 'mono' && st.monoLang !== false)) relang();
        return;
      }
      if ((b = g('[data-lktab]'))) { lookTab = b.dataset.lktab; render(); return; }
      if ((b = g('[data-uisz]'))) {
        const st = app.store.state.settings, v = b.dataset.uisz;
        st.uiScale = v === 'auto' ? null : Math.round(Math.min(scaleMax(), Math.max(SCALE_MIN, uiScale(st) + +v * SCALE_STEP)) * 100) / 100;
        applyScale(st); changed(); return;
      }
      if ((b = g('[data-skin]'))) { const st = app.store.state.settings; st.theme = st.theme === b.dataset.skin ? 'system' : b.dataset.skin; applyTheme(st); changed(); return; }
      if ((b = g('[data-seg="ontext"] [data-v]'))) { app.store.state.settings.onText = b.dataset.v; applyTheme(app.store.state.settings); changed(); return; }
      if (g('[data-ownbgreset]')) { delete app.store.state.settings.ownBg; applyTheme(app.store.state.settings); changed(); return; }
      if (g('.owsw')) return; // кружок своего цвета — открывает выбор цвета, а не палитру
      if ((b = g('[data-pal]'))) { app.store.state.settings.palette = b.dataset.pal; applyTheme(app.store.state.settings); changed(); return; }
      if ((b = g('[data-acc]'))) { app.store.state.settings.accent = b.dataset.acc; applyTheme(app.store.state.settings); changed(); return; }
      if ((b = g('[data-seg="melevel"] [data-v]'))) { if (switchLevel(app, b.dataset.v, modules.map((m) => m.id))) { render(); onChange(); app.render && app.render(); } return; }
      if ((b = g('[data-meinst]'))) {
        const p = { ...newProfile(), ...(app.store.state.settings.profile || {}) }, k = b.dataset.meinst;
        p.instruments = p.instruments.includes(k) ? p.instruments.filter((x) => x !== k) : [...p.instruments, k];
        saveProfile(app.store, p); render(); onChange(); return;
      }
      if ((b = g('[data-seg="calm"] [data-v]'))) { const v = +b.dataset.v, s = app.store.state.settings; s.calmView = v > 0; if (v > 0) s.calmSec = v; changed(); return; }
      if ((b = g('[data-seg="brk"] [data-v]'))) { app.store.state.settings.breakMin = +b.dataset.v; changed(); return; }
      if ((b = g('[data-seg="track"] [data-v]'))) { app.store.state.settings.trackMode = b.dataset.v; changed(); return; }
      if ((b = g('[data-seg="autostems"] [data-v]'))) { app.store.state.settings.autoStems = b.dataset.v; changed(); if (app.auto) app.auto.kick(); return; }
      if ((b = g('[data-seg="pcstems"] [data-v]'))) { app.store.state.settings.pcStems = b.dataset.v; changed(); if (app.auto) app.auto.kick(); return; }
      if ((b = g('[data-seg="autopower"] [data-v]'))) { app.store.state.settings.autoPower = b.dataset.v; changed(); if (app.auto) app.auto.kick(); return; }
      if ((b = g('[data-seg="sndmode"] [data-v]'))) { app.audio.mixer.setMode(b.dataset.v); toast(t('snd.later')); render(); return; }
      if ((b = g('[data-seg="sndperf"] [data-v]'))) { app.audio.mixer.setPerf(b.dataset.v); toast(t('snd.later')); render(); return; }
      if ((b = g('[data-seg="devmode"] [data-v]'))) { app.devmode.setMode(b.dataset.v); try { app.audio.mixer.setPerf(app.device.mix.perf); } catch { /* звук ещё не создан */ } toast(t('snd.later')); render(); return; }
      if ((b = g('[data-seg="sndengine"] [data-v]'))) { app.audio.mixer.setEngine(b.dataset.v); render(); return; }
      if ((b = g('[data-seg="sndverb"] [data-v]'))) { app.audio.mixer.setVerb(b.dataset.v); render(); return; }
      if ((b = g('[data-seg="sndalgo"] [data-v]'))) { app.audio.mixer.setVerbAlgo(b.dataset.v); render(); return; }
      if ((b = g('[data-seg="scale"] [data-v]'))) { app.store.state.settings.scale = b.dataset.v; changed(); return; }
      if ((b = g('[data-lang]'))) { app.store.state.settings.lang = b.dataset.lang; app.store.settingsChanged(); relang(); return; }
      if (g('[data-act="demo"]')) {
        if (demoLeft(app)) {
          confirm(t('demo.removeTitle'), t('demo.removeText'), t('demo.removeYes')).then((ok) => {
            if (!ok) return;
            removeDemo(app).then(() => { render(); onChange(); toast(t('demo.removed')); });
          });
        } else {
          toast(t('demo.adding'));
          addDemo(app, t).then(() => { render(); onChange(); toast(t('demo.added')); });
        }
        return;
      }
      if ((b = g('[data-seg="gmode"] [data-v]'))) { app.guest.set({ mode: b.dataset.v }); return; }
      if ((b = g('[data-seg="gscope"] [data-v]'))) { const c = app.guest.cfg; app.guest.set({ scope: b.dataset.v, set: c.set || ((setlistsOf(app.store.state)[0] || {}).id || '') }); return; }
      if ((b = g('[data-act="gok"]'))) { app.guest.approve(b.dataset.k, true); return; }
      if ((b = g('[data-act="gno"]'))) { app.guest.approve(b.dataset.k, false); return; }
      if ((b = g('[data-act="gkick"]'))) { app.guest.kick(b.dataset.k); return; }
      if ((b = g('[data-act="glead"]'))) { app.guest.lead(b.dataset.k); return; }
      if (g('[data-act="ens"]')) { app.ensemble(); return; }
      if (g('[data-act="usbdiag"]')) { import('./usbdiagsheet.js').then((m) => m.usbDiagSheet(app)); return; }
      if (g('[data-act="sndout"]')) { outSheet(app, () => render()); return; }
      if (g('[data-act="sndscn"]')) { import('./scenes.js').then((m) => m.scenesSheet(app, () => render())); return; }
      if (g('[data-act="sndprof"]')) { import('./profiles.js').then((m) => m.profilesSheet(app, () => render())); return; }
      if (g('[data-act="upd"]')) { updateSheet(app); return; }
      if (g('[data-act="scen"]')) { globalThis.__SCEN__.set(g('[data-act="scen"]').dataset.v); location.reload(); return; }
      if ((b = g('[data-act="gd"]'))) { gdriveAct(app, b.dataset.v, render); return; }
      if (g('[data-act="begall"]')) { bgAll = true; render(); return; }
      if (g('[data-act="variants"]')) { variantsSheet(app); return; }
      if (g('[data-act="outsheet"]')) { import('./outputsheet.js').then((m) => m.outputSheet(app)); return; }
      if (g('[data-act="export"]')) {
        exportSheet(app, (r) => {
          const skip = r.skipped ? ' · ' + t('bk.filesSkipped', { n: r.skipped }) : '';
          if (r.where === 'folder') { toast(t('bk.savedFolder', { name: r.name.replace(/\.json$/, '') }) + skip); copies = null; loadCopies(app, render); }
          else if (r.where === 'saved') toast(t('data.saved') + skip);
          else if (skip && r.where !== 'cancel') toast(t('bk.filesSkipped', { n: r.skipped }));
        });
        return;
      }
      // копия из папки — сначала выбрать, что из неё загрузить
      if ((b = g('[data-snap]'))) {
        app.snapshots.read(b.dataset.snap).then((p) => { if (isBackup(p)) importSheet(app, p, () => { applyTheme(app.store.state.settings); onChange(); render(); }); else toast(t('data.notBackup')); }).catch(() => toast(t('data.notBackup')));
        return;
      }
      if ((b = g('[data-bk]'))) {
        app.folder.readFile(b.dataset.bk).then((p) => { if (isBackup(p)) importSheet(app, p, () => { applyTheme(app.store.state.settings); onChange(); render(); }); else toast(t('fold.noData')); })
          .catch(() => toast(t('data.notBackup')));
        return;
      }
      if ((b = g('[data-fold]'))) {
        const F = app.folder, a = b.dataset.fold;
        if (a === 'pick') F.pick().then((ok) => { render(); if (ok) toast(t('fold.done')); });
        else if (a === 'sync') { toast(t('fold.busy')); F.sync().then((r) => { render(); toast(r ? t('fold.synced', { w: r.wrote, r: r.read + r.songs + r.texts }) : t('fold.fail')); }); }
        else if (a === 'restore') confirm(t('fold.restoreTitle'), t('fold.restoreText'), t('fold.restoreYes')).then((ok) => ok && F.restore().then((n) => { toast(n == null ? t('fold.noData') : tn('data.imported', n)); onChange(); render(); }).catch(() => toast(t('data.notBackup'))));
        else if (a === 'forget') confirm(t('fold.forgetTitle'), t('fold.forgetText'), t('fold.forget')).then((ok) => ok && F.forget().then(render));
        return;
      }
      if (g('[data-act="import"]')) { input.click(); return; }
      if (g('[data-act="reset"]')) {
        confirm(t('data.resetTitle'), t('data.resetText'), t('data.resetYes')).then((ok) => {
          if (!ok) return;
          app.store.reset();
          applyTheme(app.store.state.settings);
          render();
          onChange();
          toast(t('data.resetDone'));
        });
        return;
      }
      if ((b = g('[data-go]'))) { panel.close(); app.go(b.dataset.go); return; }
      if (g('[data-aidoc]')) { import('./share.js').then((m) => m.aiDocSheet(app)); return; }
      if (g('[data-loadfile]')) { import('./share.js').then((m) => m.pickFile(app)); return; }
      if ((b = g('[data-qdel]'))) {
        const st = app.store.state.settings, id = b.dataset.qdel, bk = (st.quoteBooks || []).find((x) => x.id === id);
        if (!bk) return;
        confirm(t('qset.delTitle', { title: bk.title }), t('qset.delText'), t('qset.del')).then((ok) => {
          if (!ok) return;
          st.quoteBooks = st.quoteBooks.filter((x) => x.id !== id);
          if (Array.isArray(st.qsets)) st.qsets = st.qsets.filter((k) => k !== 'own:' + id);
          app.store.settingsChanged(); onChange(); render();
        });
        return;
      }
      app.shellAct(e); // общие действия: ударный режим, правовые тексты
    });
    layer.addEventListener('change', (e) => {
      if (page === 'bible' && normChange(app, e, () => { render(); onChange(); })) return;
      if (page === 'ai' && aiChange(app, e, () => { render(); onChange(); })) return;
      if (sigChange(app, e, () => render())) return;
      const d = e.target.dataset;
      if (d.feat) { setFeature(app.store, d.feat, e.target.checked); onChange(); if (d.feat === 'quote') render(); return; }
      // наборы слов Мелеты: хотя бы один остаётся
      if (d.qset) {
        const st = app.store.state.settings, s = new Set(setsOf(st));
        if (e.target.checked) s.add(d.qset); else if (s.size > 1) s.delete(d.qset); else { e.target.checked = true; return; }
        st.qsets = [...QSETS, ...(st.quoteBooks || []).map((x) => 'own:' + x.id)].filter((k) => s.has(k)); app.store.settingsChanged(); onChange(); return;
      }
      if (e.target.hasAttribute('data-thfind')) { const st = app.store.state.settings; (st.theory ??= {}).find = e.target.checked; app.store.settingsChanged(); return; }
      if (e.target.hasAttribute('data-bplan')) { const v = e.target.value; app.bible.setPlan(v === 'none' ? null : v, dayKeyOf(Date.now())); render(); onChange(); return; }
      if (d.bgctl) {
        const st = app.store.state.settings, k = d.bgctl, on = e.target.checked;
        st.bgCtl = { ...bgCtl(st), ...(k === 'pip' ? { pipOn: on } : { [k]: on }) };
        app.store.settingsChanged();
        if (app.player) app.player.sync(true);
        // плавающей кнопке нужно разрешение «Поверх других приложений» — системный экран, если его ещё нет
        if (k === 'float' && on) canOverlay().then((ok) => { if (!ok) { toast(t('pl.askOverlay')); askOverlay(); } });
        return;
      }
      if (d.psw === 'radial') { app.store.state.settings.radial = e.target.checked; changed(); return; } // веер инструментов (страница «Главная и веер»)
      if (d.psw === 'brem') { const b = (app.store.state.settings.bible ??= {}); b.remind = { time: '07:30', ...(b.remind || {}), on: e.target.checked }; app.store.settingsChanged(); render(); return; }
      if (d.bremt !== undefined) { const b = (app.store.state.settings.bible ??= {}); if (/^\d\d:\d\d$/.test(e.target.value)) { b.remind = { ...(b.remind || {}), on: true, time: e.target.value }; app.store.settingsChanged(); } return; }
      if (d.psw === 'deskBg') { app.store.state.settings.deskBg = e.target.checked; app.store.settingsChanged(); (app.deskBg ? app.deskBg.apply() : Promise.resolve()).finally(() => render()); return; }
      if (d.psw === 'localSend') { app.localSend.set(e.target.checked).then(() => render()); return; }
      if (d.psw === 'guestOn') { (e.target.checked ? app.guest.start() : app.guest.stop()).then(() => render()).catch((er) => { logErr('sync', er); toast(t('sy.err.port')); render(); }); return; }
      if (d.psw === 'guestAudio') { app.guest.set({ audio: e.target.checked }); return; }
      if (e.target.matches('[data-gset]')) { app.guest.set({ set: e.target.value }); return; }
      if (d.psw === 'gdAuto') { app.store.state.settings.gdrive = !!e.target.checked; app.store.settingsChanged(); if (e.target.checked && app.gdrive) app.gdrive.kick(500); return; }
      if (d.psw === 'glassWallAuto') { const st = app.store.state.settings; st.glassWallAuto = e.target.checked; if (e.target.checked) wallTune(st, 'reset'); applyTheme(st); app.store.settingsChanged(); render(); onChange(); return; }
      if (d.psw === 'helpOn') { app.store.state.settings.helpOff = !e.target.checked; app.store.settingsChanged(); return; }
      if (d.psw === 'meshOn') { (e.target.checked ? app.mesh.start() : app.mesh.stop()).then(() => render()).catch((er) => { logErr('sync', er); toast(t('sy.err.port')); render(); }); return; }
      if (d.psw === 'syncSrv') { (e.target.checked ? app.syncSrv.start() : app.syncSrv.stop()).then(() => render()).catch((er) => { logErr('sync', er); toast(t('sy.err.port')); render(); }); return; }
      if (d.psw) { app.store.state.settings[d.psw] = e.target.checked; app.store.settingsChanged(); if ((d.psw === 'autoAna' || d.psw === 'autoHq' || d.psw === 'autoLyr' || d.psw === 'pcWork') && app.auto) app.auto.kick(); if (d.psw === 'toolsOnly' || d.psw === 'church') { render(); onChange(); } if (d.psw === 'monoLang') relang(); if (d.psw === 'iconCaps' || d.psw === 'glass' || d.psw === 'glassRefract') { applyTheme(app.store.state.settings); if (d.psw !== 'iconCaps') render(); } if (d.psw === 'monoBare') { applyTheme(app.store.state.settings); relang(); } }
      if (d.me) {
        const r = saveProfile(app.store, { ...newProfile(), ...(app.store.state.settings.profile || {}), [d.me]: e.target.value });
        onChange();
      }
    });
  }
  // Выбор файла копии живёт вне панели: панель перерисовывается целиком
  input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.hidden = true;
  input.addEventListener('change', () => importBackup(app, input, () => { applyTheme(app.store.state.settings); render(); onChange(); }));
  document.body.appendChild(input);
  const onKey = (e) => { if (e.key === 'Escape' && page && !document.querySelector('#sheetLayer .scrim:not(.leaving), .ask:not(.leaving)')) panel.close(); };
  document.addEventListener('keydown', onKey);
  const panel = {
    // back — куда ведёт «‹» с этой страницы: 'root' — в корень настроек (вкладка «Настройки»); по умолчанию — обратно, откуда открыли
    open(p = 'root', back) { page = p; trail = back ? [back] : []; trail.out = !back; render(); if (layer) layer.scrollTop = 0; },
    close() { page = null; render(); },
    // после перезапуска приложения — вернуть открытую страницу (если она была запомнена)
    reopen() {
      let r = null;
      try { r = JSON.parse(sessionStorage.getItem('melete.reopen') || 'null'); sessionStorage.removeItem('melete.reopen'); } catch { r = null; }
      if (!r || !r.page) return false;
      page = r.page; trail = r.page === 'root' ? [] : ['root']; render();
      if (layer) layer.scrollTop = r.y || 0;
      return true;
    },
    refresh() { if (page) render(); },
    get page() { return page; },
  };
  return panel;
}

/* ---------- резервная копия ---------- */

// Файл копии → выбор частей → загрузка
function importBackup(app, input, done) {
  const f = input.files[0];
  input.value = '';
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    let p = null;
    try { p = JSON.parse(r.result); } catch { p = null; }
    if (!isBackup(p)) { toast(t('data.notBackup')); return; }
    importSheet(app, p, done); // что загрузить — выбор частей
  };
  r.readAsText(f);
}

/* ---------- правовые тексты, соглашение ---------- */


// Тексты соглашения, политики и лицензии шрифта — в legaltexts.js, грузятся при открытии (в старт не идут).
// Язык текста — язык интерфейса (ru/en/uz; греческий — английский текст).
export function legalSheet(kind, opts) {
  if (kind !== 'about') { import('../legaltexts.js').then((L) => legalBody(kind, L, opts)); return; }
  legalBody(kind, null, opts);
}
function legalBody(kind, L, { onClose } = {}) {
  let body;
  const lg = legalLang(getLang());
  // «О Melete» — тот же текст, что на первом экране: видение, философия, «как есть»
  if (kind === 'about') { import('./onboard.js').then((m) => sheet(() => snav(t('wel.about')) + m.welcomeHTML(), (el) => el.addEventListener('click', (e) => { const d = e.target.closest('[data-wldoc]'); if (d) legalSheet(d.dataset.wldoc); }))); return; }
  if (kind === 'priv') body = snav(t('legal.privShort')) + '<div class="legal" lang="' + lg + '"><h2>' + L.TITLES.priv[lg] + '</h2>' + L.privHtml(lg) + '</div>';
  else if (kind === 'tos') body = snav(t('legal.tosShort')) + '<div class="legal" lang="' + lg + '"><h2>' + L.TITLES.tos[lg] + '</h2>' + L.tosHtml(lg) + '</div>';
  else {
    const lic = (title, sub, text) => '<div class="lic"><h3>' + title + '</h3><p class="l2">' + sub + '</p>' + text + '</div>';
    body = snav(t('legal.lic')) + '<div class="legal"><p>' + t('lic.intro') + '</p>' +
      lic('Guitar 3D models', t('lic.gm.sub'), '<p>© piscopancer, © Skabl</p><p>' + t('lic.gm.text') + '</p>') +
      lic('three.js', t('lic.three.sub'), '<p>© three.js authors</p><p>' + t('lic.three.text') + '</p>') +
      lic('alphaTab', t('lic.at.sub'), '<p>© CoderLine (Daniel Kuschny) ' + t('lic.andContrib') + '</p><p>' + t('lic.at.text') + '</p><p>' + t('lic.at.inner') + '</p>') +
      lic('Bravura', t('lic.brav.sub'), '<p>Copyright © 2013, Steinberg Media Technologies GmbH (http://www.steinberg.net/), with Reserved Font Name "Bravura".</p><p>This Font Software is licensed under the SIL Open Font License, Version 1.1.</p><pre>' + esc(L.OFL_TEXT) + '</pre>') +
      lic('SONiVOX EAS', t('lic.sv.sub'), '<p>' + t('lic.sv.text') + '</p>') +
      lic('MuldjordKit (FreePats)', t('lic.muld.sub'), '<p>© Lars Muldjord (drumgizmo.org); stereo version assembled by roberto@zenvoid.org for FreePats.</p><p>' + t('lic.muld.text') + '</p>') +
      lic('FreePats Synthesizer Percussion', t('lic.fpp.sub'), '<p>FreePats project (freepats.zenvoid.org).</p><p>' + t('lic.fpp.text') + '</p>') +
      lic('Salamander Grand Piano V3', t('lic.sal.sub'), '<p>© Alexander Holm.</p><p>' + t('lic.sal.text') + '</p>') +
      lic('Comfortaa', t('lic.cg.sub'), '<p>Copyright 2011 The Comfortaa Project Authors (github.com/alexeiva/comfortaa), with Reserved Font Name "Comfortaa".</p><p>' + t('lic.cg.text') + '</p>') +
      lic('GFS Didot', t('lic.didot.sub'), '<p>Copyright © Greek Font Society (greekfontsociety-gfs.gr).</p><p>' + t('lic.cg.text') + '</p>') +
      lic('Ponomar', t('lic.pon.sub'), '<p>Copyright 2025 The Ponomar Project Authors (github.com/slavonic/Ponomar).</p><p>' + t('lic.pon.text') + '</p>') +
      lic('Onest', t('lic.onest.sub'), '<p>Copyright 2023 The Onest Project Authors (github.com/simpals/onest).</p><p>' + t('lic.cg.text') + '</p>') +
      lic('pdf.js', t('lic.pdf.sub'), '<p>© Mozilla Foundation ' + t('lic.andContrib') + '</p><p>' + t('lic.pdf.text') + '</p>') +
      lic('MediaPipe', t('lic.mp.sub'), '<p>© Google LLC</p><p>' + t('lic.mp.text') + '</p>') +
      lic(t('lic.bible.title'), t('lic.bible.sub'), '<p>' + t('lic.bible.text') + '</p>') +
      lic(t('lic.verses.title'), t('lic.verses.sub'), '<p>' + t('lic.verses.text') + '</p>') +
      lic('fflate', t('lic.fflate.sub'), '<p>© Arjun Barrett</p><p>' + t('lic.mit') + '</p>') +
      lic('jsQR', t('lic.jsqr.sub'), '<p>© Cosmo Wolfe</p><p>' + t('lic.jsqr.text') + '</p>') +
      lic('qrcode-generator', t('lic.qr.sub'), '<p>© Kazuhiko Arase</p><p>' + t('lic.mit') + '</p><p>' + t('lic.qr.tm') + '</p>') +
      lic('Signalsmith Stretch', t('lic.stretch.sub'), '<p>© Signalsmith Audio Ltd</p><p>' + t('lic.mit') + '</p>') +
      lic('ONNX Runtime', t('lic.ort.sub'), '<p>© Microsoft Corporation</p><p>' + t('lic.mit') + '</p>') +
      lic('AndroidX WorkManager', t('lic.work.sub'), '<p>© The Android Open Source Project</p><p>Apache License 2.0</p>') +
      lic('HTDemucs', t('lic.dm.sub'), '<p>© Meta Platforms, Inc. ' + t('lic.andContrib') + '</p><p>' + t('lic.dm.text') + '</p>') +
      lic('Basic Pitch', t('lic.bp.sub'), '<p>© Spotify AB</p><p>' + t('lic.bp.text') + '</p>') +
      lic('S-KEY', t('lic.skey.sub'), '<p>© Deezer SA</p><p>' + t('lic.mit') + '</p>') +
      lic('Beat This!', t('lic.bt.sub'), '<p>© Francesco Foscarin, Jan Schlüter, Gerhard Widmer (CPJKU)</p><p>' + t('lic.mit') + '</p>') +
      lic('Guitar-Transcription', t('lic.tab.sub'), '<p>© Eren Reyhanlıoğlu</p><p>' + t('lic.mit') + '</p>') +
      lic('ChordMini', t('lic.cm.sub'), '<p>© ChordMini authors</p><p>' + t('lic.mit') + '</p>') +
      lic('UVR MDX-Net', t('lic.mdx.sub'), '<p>© Anjok07, Kimberley Jensen (Ultimate Vocal Remover); © KUIELab</p><p>' + t('lic.mit') + '</p>') +
      lic('YourMT3+', t('lic.ymt.sub'), '<p>© Sungkyun Chang, Emmanouil Benetos, Holger Kirchhoff, Simon Dixon</p><p>' + t('lic.ymt.text') + '</p>') +
      lic('Mel-Band RoFormer', t('lic.mr.sub'), '<p>© Kimberley Jensen; © Phil Wang, Roman Solovyev</p><p>' + t('lic.mit') + '</p><p>' + t('lic.mr.text') + '</p>') +
      lic('DeepFilterNet · tract', t('lic.df.sub'), '<p>© Hendrik Schröter; © Sonos, Inc.</p><p>' + t('lic.df.text') + '</p>') +
      lic('Airwindows', t('lic.aw.sub'), '<p>© Chris Johnson (Airwindows)</p><p>' + t('lic.mit') + '</p>') +
      lic('ureq', t('lic.ureq.sub'), '<p>© Martin Algesten ' + t('lic.andContrib') + '</p><p>' + t('lic.ureq.text') + '</p>') +
      lic('mdns-sd', t('lic.mdns.sub'), '<p>© Keepsimple ' + t('lic.andContrib') + '</p><p>' + t('lic.mdns.text') + '</p>') +
      lic('rustls · rcgen · RustCrypto sha2', t('lic.tls.sub'), '<p>© rustls, rcgen, RustCrypto ' + t('lic.andContrib') + '</p><p>' + t('lic.tls.text') + '</p>') +
      lic('FFmpeg · ffmpeg.wasm', t('lic.ff.sub'), '<p>© FFmpeg developers; © Jerome Wu (ffmpeg.wasm)</p><p>' + t('lic.ff.text') + '</p>') +
      lic('lamejs · mp4-muxer', t('lic.lame.sub'), '<p>© LAME developers, Alex Zhukov; © Vanilagy</p><p>' + t('lic.lame.text') + '</p>') +
      lic('whisper.cpp · Whisper', t('lic.wc.sub'), '<p>© Georgi Gerganov; © OpenAI</p><p>' + t('lic.mit') + '</p><p>' + t('lic.wh.text') + '</p>') +
      lic('TensorFlow.js', t('lic.tf.sub'), '<p>© Google LLC</p><p>' + t('lic.tf.text') + '</p>') +
      lic('@tonejs/midi', t('lic.tm.sub'), '<p>© Yotam Mann</p><p>' + t('lic.mit') + '</p>') +
      lic('sql.js', t('lic.sqljs.sub'), '<p>© sql.js authors; SQLite — public domain</p><p>' + t('lic.mit') + '</p>') +
      lic('Capacitor', t('lic.cap.sub'), '<p>© Ionic ' + t('lic.andContrib') + '</p><p>' + t('lic.cap.text') + '</p>') +
      lic('Tauri', t('lic.tauri.sub'), '<p>© Tauri Programme within The Commons Conservancy</p><p>' + t('lic.tauri.text') + '</p>') +
      '<div class="lic"><h3>' + t('lic.snd.title') + '</h3><p>' + t('lic.snd.text') + '</p></div></div>';
  }
  sheet(() => body, undefined, { onClose });
}

// Соглашение обновлено (новая TOS_VER), а человек принимал прежнюю редакцию: одно окно при запуске — «Прочитать» (окно
// ждёт, пока шторка с текстом открыта) и «Принимаю» (settings.tosOk = TOS_VER). Закрыть окно мимо кнопки нельзя — так
// было задумано изначально (прежний tosGate) и так обещает соглашение (раздел 15). Новым людям окно не нужно: они
// принимают текущую редакцию при регистрации (onboard.js); данные без tosOk окна не получают (legal.js: tosChanged).
export function tosNotice(app) {
  const st = app.store.state.settings;
  if (SHOWCASE || !tosChanged(st) || document.getElementById('tosUpd')) return; // витрина — выдуманный музыкант, не человек
  const d = document.createElement('div');
  d.className = 'ask';
  d.id = 'tosUpd';
  d.innerHTML = '<div class="alert" role="alertdialog" aria-modal="true" aria-label="' + esc(t('tos.upd.title')) + '"><div class="ab"><h3>' + esc(t('tos.upd.title')) + '</h3><p>' + esc(t('tos.upd.text')) + '</p></div>' +
    '<div class="abtns"><button type="button" data-tu="read">' + esc(t('tos.read')) + '</button><button type="button" data-tu="ok">' + esc(t('tos.ok')) + '</button></div></div>';
  document.body.appendChild(d);
  const was = st.tosOk;
  d.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tu]');
    if (!b) return;
    if (b.dataset.tu === 'read') { d.style.display = 'none'; legalSheet('tos', { onClose: () => { d.style.display = ''; } }); return; } // .ask задаёт display — hidden не сработал бы
    st.tosOk = TOS_VER;
    app.store.settingsChanged();
    log('legal', 'соглашение: принята редакция ' + TOS_VER + ' (была ' + was + ')');
    leave(d, 160);
  });
  log('legal', 'соглашение: показано окно новой редакции ' + TOS_VER + ' (принята ' + was + ')');
}
