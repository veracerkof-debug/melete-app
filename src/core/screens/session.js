// Экран сессии: заголовок (свернуть, время и пауза, помодоро, завершить), рабочее пространство из окон
// с модулями, нижняя панель инструментов, жесты (перетащить инструмент на окно, поменять окна, двигать границы),
// завершение сессии, вопрос «Ты ещё играешь?», экран не гаснет.
// Перенесено из legacy/practice.html (startSession, openSession, sessionClick, renderWS, classify, paneMenu, layoutSheet,
// жесты DRG, finish, checkIdle, pchipHTML, pomoPanel, rotCheck).
import '../../ui/session.css';
import { STUDY_IDS } from '../study.js';
import { GROUP_MEMBERS } from '../mergemap.js';
import { t } from '../../i18n/index.js';
import { log } from '../log.js';
import { esc, icb, sheet, snav, toast, leave, icons, sw } from '../../ui/index.js';
import { songMaterials } from '../materials.js';
import { SESSION_HIDE } from '../groups.js';
import { pickMaterial } from './matadd.js';
import { isDesk } from '../../ui/desk.js';
import { fmtDur, fmtClock } from '../format.js';
import { getPct, ensureLib } from '../library.js';
import { isOn } from '../settings.js';
import {
  createActive, isSameActive, elapsed, togglePause, touch, summarize, buildRecord, lastNext, breakDue, breakMin, BREAK_LATER, BREAK_LEN,
  metroForSession, commitSession, saveActive, FREE_TAGS, trackMode,
} from '../session.js';
import {
  getWS, fixWS, settle, tooSmall, fits, lsizes, lpos, halves, snapFracs, snapTo, stripH, setLayout, closePane, swapHalves, assign, swapPanes, dropTool, addPane, sizeOf, clampFrac, visible,
  fitOf,
} from '../workspace.js';
import { modules, moduleById } from '../../modules/index.js';
import { mountModule, moduleName, navOf } from '../modules.js';
import { mInput, bindM, STAGE_IC } from './common.js';
import { freeTagName } from './panel.js';
import { clockNotice } from './clock.js';
import { coreHelp } from '../help.js';
import { bareScope } from '../../i18n/index.js';
import { pureEnter, pureLeave, NEEDS_FULL_BTN } from '../pure.js';
import { dragSort, holdMenu, onHold } from '../../ui/hold.js';
import { spread, swipe, NOSPREAD, addPageSwipe, wideSwipe } from '../../ui/gestures.js';
import { routinesOf, routineById, startRun, itemLeft, goTo, runRecord, slotRoutine } from '../routine.js';
import { pickRoutine } from './routine.js';
import { outBtnHTML, bindOutput, badgeHTML } from './outputsheet.js';
import { askName } from './onboard.js';
import { mountBeg } from './begsess.js';
import { begDoneSheet } from './begdone.js';
import { begUiOn, makeBeg } from '../beginner.js';

const IC = {
  down: '<svg viewBox="0 0 24 24"><path d="M6 9.5l6 6 6-6"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  // во весь экран и обратно — видимая кнопка окна (автор 29.10.2026: «нет этой кнопки»; двойное касание полоски осталось)
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  unfull: '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
  pomo: '<svg viewBox="0 0 24 24" class="pcico"><circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5M10 3h4"/></svg>',
};

/* ---------- группы окон ---------- */

const inSession = (st, m) => m.session !== false && !m.tab && isOn(st, m.id); // Библия — только своя вкладка
const groupOf = (m) => m.group || m.id;
// Порядок значков нижней панели: свой у песни (song.dock), иначе — из настроек (settings.dockOrder), иначе DOCK_DEF;
// кого нет в списке — правее, по порядку модулей. Меняется удержанием значка на панели (перетащить)
// шина микшера → инструмент, который через неё звучит
const SOUND_BUS = [['metro', 'metro'], ['drone', 'drone'], ['media', 'audio'], ['looper', 'looper'], ['notes', 'notes'], ['theory', 'theory'], ['piano', 'piano'], ['glider', 'glider']];
export const DOCK_DEF = ['metro', 'notes', 'drone', 'voice', 'tuner', 'audio', 'theory'];
export const dockBase = (st, song) => (song && Array.isArray(song.dock) && song.dock.length ? song.dock : Array.isArray(st.dockOrder) && st.dockOrder.length ? st.dockOrder : DOCK_DEF);

// Окна сессии в порядке панели
// В свободной сессии нет тренажёров (слово автора 29.11.2026): слух, ритм и вокал — в занятии с песней и отдельным инструментом
export const FREE_HIDE = ['ear'];
export function sessionGroups(st, song = null, type = null) {
  const out = [], base = dockBase(st, song), rank = (g) => { const i = base.indexOf(g); return i < 0 ? base.length : i; };
  modules.forEach((m) => { if (inSession(st, m) && !out.includes(groupOf(m)) && !(type === 'free' && FREE_HIDE.includes(groupOf(m)))) out.push(groupOf(m)); });
  out.sort((a, b) => rank(a) - rank(b));
  return out.length ? out : ['metro'];
}
// Значки нижней панели: без «внутренних» модулей (спектр открывается из диктофона)
export const dockGroups = (st, song = null, type = null) => sessionGroups(st, song, type).filter((g) => !(moduleById(g) || {}).inner && !SESSION_HIDE.includes(g));

// Лента занятия (слово автора 30.11.2026): от одного до пяти инструментов (+ «Ещё» всегда последним); «Материалы» — такой же значок, если занятие с песней.
// Набор — у каждой песни свой (song.dockPins); пока не менялся — тот, что по умолчанию (settings.dockPins, иначе DEFAULT_PINS)
export const DEFAULT_PINS = ['metro', 'audio', 'notes', 'theory']; // метроном, медиатека, ноты, теория; остальное — в «Ещё»
export const MAX_PINS = 5;
export function pinsOf(st, avail, song = null) {
  const own = song && Array.isArray(song.dockPins) ? song.dockPins : Array.isArray(st.dockPins) ? st.dockPins : DEFAULT_PINS;
  const out = own.filter((g, i, a) => avail.includes(g) && a.indexOf(g) === i).slice(0, MAX_PINS);
  if (!out.length) { const f = DEFAULT_PINS.find((g) => avail.includes(g)) || avail[0]; if (f) out.push(f); } // пусто — хотя бы один
  return out;
}
// Значки ленты: закреплённые по порядку и «Ещё»
export const dockItems = (pins) => [...pins, '@more'];

// Модули группы (окно старой «сессии с инструментом» — сам модуль)
function members(st, g) {
  const list = modules.filter((m) => !m.tab && groupOf(m) === g && inSession(st, m));
  if (list.length) return list;
  const m = moduleById(g);
  return m ? [m] : [];
}

const groupName = (st, g) => {
  const all = modules.filter((m) => !m.tab && groupOf(m) === g);
  return all.length > 1 ? t('group.' + g) : all.length ? moduleName(all[0]) : moduleById(g) ? moduleName(moduleById(g)) : g;
};
// Подпись на переключателе группы: «Пэды», а не «Дрон» (как в прототипе)
const subName = (m) => { const k = 'sub.' + m.id, v = t(k); return v === k ? moduleName(m) : v; };
const groupIcon = (g) => (modules.find((m) => groupOf(m) === g) || moduleById(g) || {}).icon || '';

// Какой модуль группы показать в окне размера size (пианино в четверти и полосе уступает пэдам — как в прототипе)
function pickModule(st, w, g, size) {
  const list = members(st, g);
  let m = list.find((x) => x.id === w.sub?.[g]) || list[0];
  if (m && m.groupSizes && !m.groupSizes.includes(size)) m = list.find((x) => !x.groupSizes || x.groupSizes.includes(size)) || m;
  return m;
}

/* ---------- сессия ---------- */

export function createSessionScreen(app) {
  const { store, device, audio } = app;
  const st = () => store.state.settings;
  let layer = null, wsEl = null, panes = [], w = null, tickT = 0, ro = null, wake = null, prevOpenTool = null;
  let DRG = null, dragSup = false, pureI = -1, gripTap = null;

  const song = () => (app.active && app.active.songId ? store.songById(app.active.songId) : null);
  const curType = () => (app.active && app.active.type) || null;
  const titleOf = (a) => (a.songId && song() ? song().title : a.type === 'tool' ? (moduleById(a.tool) ? moduleName(moduleById(a.tool)) : a.tool) : t('ses.free'));

  /* ---------- экран не гаснет ---------- */
  async function lockWake() { try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch { /* нет поддержки */ } }
  function releaseWake() { try { if (wake) wake.release(); } catch { /* ignore */ } wake = null; }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && app.active && !wake) lockWake(); });
  addEventListener('melete:modloaded', () => rotCheck()); // модуль окна догрузился (src/modules/index.js) — поворот мог появиться

  /* ---------- старт ---------- */
  function start(type, songId = null, tool = null, opts = {}) {
    const a = app.active;
    if (a) {
      if (isSameActive(a, type, songId, tool)) { open(); return; }
      // человек сам начал другое занятие (слово автора 29.11.2026) — прежнее заканчивается само и сохраняется (кроме совсем короткого)
      log('ses', 'начато другое занятие (' + type + '), прежнее (' + a.type + ') завершено само');
      if (st().toolsOnly) { if (audio.metro.running) audio.metro.stop(); end(); } else autoEnd(Date.now());
    }
    // свободное занятие при планах — «Свободно» или план (план из расписания на это время — первым)
    if (type === 'free' && opts.routine === undefined && !opts.beg && !st().toolsOnly && routinesOf(st()).length) {
      pickRoutine(app, (id) => start(type, songId, tool, { routine: id || null }));
      return;
    }
    const s = songId ? store.songById(songId) : null;
    if (app.clock && app.clock.bad) clockNotice(app); // занятие при сбитых часах не подтвердится — предупредить
    app.active = createActive({ type, songId, tool, mode: trackMode(st()) });
    const rt = opts.routine && type === 'free' ? routineById(st(), opts.routine) : null;
    if (rt) app.active.routine = startRun(rt, 0);
    // новичок: занятие по плану с главной (время 10/20/30/45 и урок), экран «Н2/Н9» (begsess.js)
    if (opts.beg && begUiOn(st(), isDesk())) { app.active.beg = makeBeg(opts.beg.min, opts.beg.lesson); saveActive(app.active); }
    audio.metro.cfg = metroForSession(s, st().metro);
    lockWake();
    open();
    if (rt) applyItem();
    lastBanner();
  }

  /* ---------- план занятия (routine.js): полоса пунктов ---------- */
  let planSwiped = 0;
  // Пункт начался: его темп — метроному, его инструмент — в окно
  function applyItem() {
    const run = app.active && app.active.routine;
    if (!run) return;
    const it = run.items[run.i], sg = it.songId ? store.songById(it.songId) : null, bpm = it.bpm || (sg && (sg.currentBpm || sg.targetBpm)) || 0;
    if (bpm) audio.metro.setBpm(bpm);
    if (it.tool && moduleById(it.tool)) openTool(it.tool);
    planTick(true);
  }
  function planStep(j) {
    const a = app.active, run = a && a.routine;
    if (!run || !goTo(run, elapsed(a), j)) return;
    run.due = false;
    saveActive(a);
    applyItem();
  }
  function planTick(force = false) {
    const a = app.active, run = a && a.routine, bar = layer && layer.querySelector('#splan');
    if (!run || !bar) return;
    const it = run.items[run.i], left = itemLeft(run, elapsed(a)), due = left <= 0, last = run.i === run.items.length - 1;
    if (due && !run.due) { run.due = true; try { navigator.vibrate && navigator.vibrate(60); } catch { /* нет вибрации */ } }
    const sg = it.songId ? store.songById(it.songId) : null;
    const h = '<span class="spn num">' + (run.i + 1) + '/' + run.items.length + '</span><span class="spt">' + esc(it.title || (sg ? sg.title : '')) + '</span>' +
      '<span class="spl num">' + (due ? t(last ? 'rt.doneAll' : 'rt.timeUp') : fmtClock(Math.ceil(left))) + '</span>' +
      (last ? '' : '<button class="spnext" data-s="pnext" aria-label="' + esc(t('rt.next')) + '">›</button>') +
      '<i class="spbar" style="width:' + Math.min(100, Math.max(0, 100 * (1 - left / (it.min * 60)))) + '%"></i>';
    bar.classList.toggle('due', due);
    if (force || bar.dataset.h !== h) { bar.dataset.h = h; bar.innerHTML = h; }
  }
  function planSheet() {
    const a = app.active, run = a && a.routine;
    if (!run) return;
    const api = sheet(() => snav(run.title || t('rt.untitled')) + '<div class="group">' + run.items.map((x, i) => '<button class="cell' + (i === run.i ? ' on' : '') + '" data-pj="' + i + '"><span class="rtn num">' + (i + 1) + '</span><span class="grow">' + esc(x.title) + '</span><span class="l2 num">' + x.min + ' ' + t('rt.minShort') + '</span></button>').join('') + '</div>' +
      '<div class="group" style="margin-top:12px"><button class="cell danger center" data-pstop>' + t('rt.stop') + '</button></div>',
    (el) => el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pj]');
      if (b) { api.close(); planStep(+b.dataset.pj); return; }
      if (e.target.closest('[data-pstop]')) { api.close(); a.planDone = runRecord(run, elapsed(a)); delete a.routine; saveActive(a); const bar = layer && layer.querySelector('#splan'); if (bar) bar.remove(); }
    }));
  }
  // «В прошлый раз: …» — что человек сам себе оставил на это занятие; поверх края окна, касание или 15 с — прячется
  function lastBanner() {
    const L = lastNext(store.sessions(), app.active), sin = layer && layer.querySelector('.sin');
    if (!L || !sin) return;
    const b = document.createElement('button');
    b.className = 'slast';
    b.innerHTML = '<b>' + esc(t('ses.lastTime')) + '</b> ' + esc(L.next);
    b.setAttribute('aria-label', t('ses.lastTime') + ' ' + L.next);
    const off = () => { b.classList.add('out'); setTimeout(() => b.remove(), 250); };
    b.addEventListener('click', (e) => { e.stopPropagation(); off(); });
    sin.appendChild(b);
    setTimeout(off, 15000);
  }

  // После перезагрузки страницы: метроном песни и открытый экран сессии
  function resume() {
    if (!app.active) return;
    audio.metro.cfg = metroForSession(song(), st().metro);
    lockWake();
    open();
  }

  /* ---------- экран ---------- */
  function open() { return bareScope(() => openNow()); }
  function openNow() {
    if (!app.active) return;
    if (layer) return;
    if (app.active.beg && begUiOn(st(), isDesk())) return openBeg(app.active);
    const a = app.active, tm = a.type === 'tool', hide = st().showClock === false || !!st().toolsOnly;
    w = fixWS(getWS(device, a, { desk: isDesk() }), sessionGroups(st(), song(), curType()), a, minOf);
    layer = document.createElement('div');
    layer.innerHTML = '<div class="session' + (tm ? ' toolmode' : '') + (solidOn() ? ' solid' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(t('ses.aria')) + '"><div class="sin">' +
      '<div class="shd">' + icb('data-s="hide"', IC.down, t('ses.hide'), 'sm') +
      '<button class="stime' + (a.mode === 'strict' ? ' gold' : '') + '" data-s="pause" id="stime" aria-label="' + esc(t('ses.clock')) + '"' + (a.mode === 'strict' ? ' title="' + esc(t('track.strictTitle')) + '"' : '') + '><i class="sdot"></i>' + (hide ? '' : '<span id="clk" class="num">00:00</span>') + '</button>' +
      // помодоро (слово автора 06.11.2026): касание времени — пауза, удержание — помодоро; идущий помодоро виден кольцом рядом
      (tm || !isOn(st(), 'timer') ? '<span></span>' : '<button class="pchip" data-s="pomo" id="pchip" aria-label="' + esc(t('ses.pomo')) + '"' + (app.pomodoro.active() ? '' : ' hidden') + '>' + pchipHTML() + '</button>') +
      '<div class="stitle2">' + esc(titleOf(a)) + '</div>' + outBtnHTML(app, 'sout') + (tm ? '' : '<button class="sstage" data-s="stage" aria-label="' + esc(t('stage.btn')) + '">' + STAGE_IC + '<span>' + esc(t('stage.btn')) + '</span></button>') + icb('data-s="finish"', IC.check, t(st().toolsOnly ? 'ses.close' : 'ses.finish'), 'sm done') + '</div>' +
      (a.routine ? '<div class="splan" id="splan" role="button" tabindex="0" aria-label="' + esc(t('rt.bar')) + '"></div>' : '') +
      '<div class="ws"></div></div>' +
      (tm ? '' : '<div class="sdock"><div class="tbar" id="tpills" role="tablist" aria-label="' + esc(t('ses.tools')) + '">' + dockHTML() + '</div></div>') + '</div>';
    document.body.appendChild(layer);
    layer.pureExit = () => (pureI >= 0 ? (setPanePure(-1), true) : false);
    layer.calmExit = () => { const q = layer.querySelector('.session'); if (q && q.classList.contains('calm')) { calmWake(true); return true; } return false; }; // «назад» — выход из фокуса
    wsEl = layer.querySelector('.ws');
    const pb = layer.querySelector('#splan');
    if (pb) { // план: смахнуть влево — следующий пункт, вправо — прошлый; касание — список пунктов
      swipe(pb, { left: () => { planSwiped = Date.now(); planStep(); }, right: () => { planSwiped = Date.now(); const r = app.active && app.active.routine; if (r) planStep(r.i - 1); } });
      pb.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); planSheet(); } });
      planTick(true);
    }
    tunerFabSync();
    if (!tm) coreHelp(app, 'session'); // сессия с окнами (у инструмента вне сессии — своя инструкция)
    const ses = layer.querySelector('.session');
    ses.addEventListener('pointerdown', (e) => {
      calmWake();
      if (app.active) { touch(app.active); saveActive(app.active); }
      const p = e.target.closest('.ws .pane');
      if (p) setFocus(+p.dataset.pane);
    });
    ses.addEventListener('click', onClick);
    ses.addEventListener('keydown', calmWake);
    // вывод на другое устройство (dev): кнопка в шапке (касание — шторка, удержание — телефон ↔ компьютер), значки в окнах
    unOut(); unBind = bindOutput(app, ses);
    if (app.output) unBadge = app.output.subscribe(paintBadges);
    calmAt = Date.now();
    if (!tm && isOn(st(), 'timer')) onHold(ses, '#stime', () => pomoSheet());
    // два пальца (слово автора 06.11.2026): развести — окно во весь экран, свести — окна звучащих инструментов
    // (во весь экран — обратно); в пианино и глайдере не действует — там играют несколькими пальцами
    spread(wsEl, {
      ok: (e) => !e.target.closest(NOSPREAD),
      // слово автора 26.11.2026: развести — окно во весь экран; свести — обратно, а из обычного вида — окна звучащих инструментов
      out: (e) => { if (pureI >= 0) return; const p = e.target.closest('.ws .pane'); if (p) setPanePure(+p.dataset.pane); },
      inn: (e) => { if (pureI >= 0) { setPanePure(-1); return; } soundingPanes(); },
    });
    // удержание значка на панели — перестановка: у песни — свой порядок, у свободного занятия — порядок по умолчанию
    onHold(ses, '.sdock .tb[data-pill]', (b) => dockMenu(b));
    // листание между инструментами (слово автора 18.11.2026): смахнуть по экрану ('swipe') или широко от края до края ('edge')
    offPage = addPageSwipe({ min: 90, ok: (tg, p) => pageOk(tg, p) && navNow() === 'swipe', step: (d) => pageTool(d) });
    offWide = wideSwipe(wsEl, { ok: (tg) => pageOk(tg) && navNow() === 'edge', step: (d) => pageTool(d) });
    prevOpenTool = app.openTool;
    app.openTool = openTool;
    renderWS();
    ro = new ResizeObserver(() => classify());
    ro.observe(wsEl);
    updClock();
    clearInterval(tickT);
    tickT = setInterval(tick, 500);
  }

  // Занятие новичка (макеты «Н2/Н9»): тот же слой сессии, но вместо окон и панели — экран begsess.js; часы, пауза, завершение, «назад» — прежние
  let bg = null;
  function openBeg(a) {
    w = null;
    layer = document.createElement('div');
    layer.innerHTML = '<div class="session bgsess" role="dialog" aria-modal="true" aria-label="' + esc(t('ses.aria')) + '"><div class="sin"><div class="bgmount"></div></div></div>';
    document.body.appendChild(layer);
    layer.pureExit = () => false;
    layer.calmExit = () => false;
    const ses = layer.querySelector('.session');
    ses.addEventListener('pointerdown', () => { if (app.active) { touch(app.active); saveActive(app.active); } });
    ses.addEventListener('click', onClick);
    prevOpenTool = app.openTool;
    bg = mountBeg(app, layer.querySelector('.bgmount'));
    clearInterval(tickT);
    tickT = setInterval(tick, 500);
  }

  // Монолитный вид (слово автора 18.11.2026): без рамок окон, листание между инструментами; в настройках можно выключить
  const solidOn = () => st().solidView !== false;
  let offPage = null, offWide = null, slideDir = null, lastLayout = null;
  const EDGE_BACK = 24; // край экрана — «Назад» Android: листание отсюда не начинается
  const canPage = () => !!(layer && wsEl && solidOn() && w.layout === 'F' && pureI < 0 && app.active && app.active.type !== 'tool' && !layer.querySelector('.session.rot'));
  const navNow = () => { const p = panes[w.focus]; return p && p.mod ? navOf(p.mod) : 'swipe'; };
  const pageOk = (tg, p) => canPage() && wsEl.contains(tg) && !(p && (p.clientX < EDGE_BACK || p.clientX > innerWidth - EDGE_BACK));
  // Соседний инструмент в порядке панели; инструменты без листания (nav: 'none') пропускаются — туда только значком
  function pageTool(d) {
    if (!canPage()) return false;
    const groups = pinsNow().filter((g) => g[0] !== '@');
    let i = groups.indexOf(w.panes[w.focus]);
    if (i < 0) i = d > 0 ? -1 : groups.length; // инструмент открыт из «Ещё» — листание ведёт в ленту с края
    for (let j = i + d; j >= 0 && j < groups.length; j += d) {
      const g = groups[j];
      if (navOf(moduleById(g) || members(st(), g)[0] || g) === 'none') continue;
      slideDir = d > 0 ? 'l' : 'r';
      relayout(assign, g);
      slideDir = null;
      return true;
    }
    return false;
  }

  // Удержание значка ленты: открыть или убрать из ленты (вернуть — удержанием плитки в «Ещё»)
  function dockMenu(b) {
    const g = b.dataset.pill;
    holdMenu(b, [
      { icon: groupIcon(g), label: t('dock.open'), run: () => openTool(g) },
      { icon: icons.back, label: t('dock.unpin'), run: () => togglePin(g) },
    ], groupName(st(), g));
  }
  // Значки ленты (29.11.2026): закреплённые инструменты, «Материалы» и «Ещё»
  const tbHTML = (g) => '<button class="tb" data-pill="' + g + '" role="tab" aria-label="' + esc(groupName(st(), g)) + '" title="' + esc(groupName(st(), g)) + '">' + groupIcon(g) + '<span class="tl" aria-hidden="true">' + esc(groupName(st(), g)) + '</span></button>';
  const MATS_IC = '<svg viewBox="0 0 24 24"><rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/></svg>';
  const MORE_IC = '<svg viewBox="0 0 24 24" style="fill:currentColor;stroke:none"><circle cx="5.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18.5" cy="12" r="1.8"/></svg>';
  // Всё, что можно поставить на ленту: инструменты занятия и «Материалы» (если занятие с песней)
  const poolOf = () => [...dockGroups(st(), song(), curType()), ...(song() ? ['@mats'] : [])];
  const pinsNow = () => pinsOf(st(), poolOf(), song());
  const matsHTML = () => { const n = song() ? songMaterials(app, song()).length : 0; return '<button class="tb" data-dk="mats" role="tab" aria-selected="false" aria-label="' + esc(t('mat.title')) + '">' + MATS_IC + '<span class="tl">' + esc(t('mat.title')) + '</span>' + (n ? '<i class="tbn">' + n + '</i>' : '') + '</button>'; };
  function dockHTML() {
    return dockItems(pinsNow()).map((g) => (g === '@mats' ? matsHTML()
      : g === '@more' ? '<button class="tb" data-dk="more" role="tab" aria-selected="false" aria-label="' + esc(t('more.title')) + '">' + MORE_IC + '<span class="tl">' + esc(t('more.short')) + '</span></button>' : tbHTML(g))).join('');
  }
  function redock() {
    const bar = layer && layer.querySelector('#tpills');
    if (!bar) return;
    bar.innerHTML = dockHTML();
    dockSel();
  }
  // Записать набор ленты: у песни — свой, без песни — по умолчанию
  function savePins(list) {
    const sg = song();
    if (sg) { sg.dockPins = list; sg.updatedAt = store.now(); store.save(); } else { st().dockPins = list; store.settingsChanged(); }
    log('dock', 'лента: ' + list.join(',') + (sg ? ' (песня)' : ' (по умолчанию)'));
    redock();
  }
  // Закрепить инструмент в ленте или убрать (значок на плитке в «Ещё»); от одного до пяти
  function togglePin(g) {
    const pins = pinsNow(), had = pins.includes(g), nm = pinName(g);
    if (had && pins.length <= 1) { toast(t('dock.last')); return; }
    if (!had && pins.length >= MAX_PINS) { toast(t('dock.full')); return; }
    savePins(had ? pins.filter((x) => x !== g) : [...pins, g]);
    toast(t(had ? 'dock.unpinned' : 'dock.pinned', { name: nm }));
  }
  const pinName = (g) => (g === '@mats' ? t('mat.title') : groupName(st(), g));
  const pinIcon = (g) => (g === '@mats' ? MATS_IC : groupIcon(g));
  // «Материалы»: всё, что добавлено к песне, одним списком; строка открывает материал в его инструменте
  function openMaterial(m) {
    if (!m) return;
    if (m.tool && m.patch && Object.keys(m.patch).length) { Object.assign(app.device[m.tool] ??= {}, m.patch); try { app.saveDevice(); } catch { /* настройки не записались — откроется как есть */ } }
    openTool(m.tool === 'studio' ? 'studio' : m.tool);
  }
  function materialsSheet() {
    const sg = song();
    if (!sg) return;
    const rowIc = (k) => (k === 'audio' ? '<svg viewBox="0 0 24 24"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/></svg>' : k === 'proj' ? '<svg viewBox="0 0 24 24"><path d="M5 14v-2a7 7 0 0 1 14 0v2"/><rect x="3" y="14" width="4" height="7" rx="2"/><rect x="17" y="14" width="4" height="7" rx="2"/></svg>' : MATS_IC);
    const rowCol = (k) => (k === 'audio' || k === 'proj' ? 'var(--pk,#C46C97)' : 'var(--bn,#A2845E)');
    const body = () => {
      const list = songMaterials(app, sg);
      return snav(t('mat.title'), { right: '<button class="link b r" data-mat="add">' + esc(t('mat.add')) + '</button>' }) +
        (list.length ? '<div class="group matlist">' + list.map((m, i) => '<button class="cell matrow" data-mat="' + i + '"><span class="ticon" style="color:' + rowCol(m.kind) + '">' + rowIc(m.kind) + '</span><span class="grow"><span class="ttl">' + esc(m.kind === 'text' ? t('mat.text') : m.name || t('mat.' + m.kind)) + '</span><span class="st">' +
          esc(m.kind === 'text' ? t('mat.parts', { n: m.parts }) : [t('mat.' + m.kind), m.sub].filter(Boolean).join(' · ')) + '</span></span>' + '<svg class="chev" viewBox="0 0 8 13"><path d="M1.5 1.5 6.5 6.5 1.5 11.5"/></svg></button>').join('') + '</div><p class="ftr">' + esc(t('mat.hint')) + '</p>'
          : '<p class="ftr" style="margin-top:18px;text-align:center">' + esc(t('mat.empty')) + '</p>');
    };
    sheet(body, (el, sh) => el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mat]');
      if (!b) return;
      sh.close();
      if (b.dataset.mat === 'add') { pickMaterial(app, sg.id); return; }
      openMaterial(songMaterials(app, sg)[+b.dataset.mat]);
    }));
  }
  // «Ещё»: сверху — лента занятия, как она внизу; под ней все инструменты плитками (тот же вид, что на вкладке «Инструменты»).
  // Удержать плитку и перенести на ленту — закрепить; удержать значок на ленте: перенести в другое место ленты или вниз — убрать
  // (слово автора 30.11.2026). Значок-кнопка на плитке — то же касанием, для тех, кто жест не знает.
  const PIN_IC = '<svg viewBox="0 0 24 24"><path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7"/></svg>';
  function moreSheet() {
    const body = () => {
      const all = poolOf(), pins = pinsOf(st(), all, song()), sg = song();
      const colOf = (g) => (g === '@mats' ? 'var(--bn,#A2845E)' : (moduleById(g) || members(st(), g)[0] || {}).color || 'var(--tint)');
      const tile = (g) => {
        const on = pins.includes(g), nm = pinName(g);
        return '<div class="mtile" role="button" tabindex="0" data-mg="' + g + '" style="--c:' + colOf(g) + '" aria-label="' + esc(nm) + '"><button class="mpinb' + (on ? ' on' : '') + '" data-pin="' + g + '" aria-pressed="' + on + '" aria-label="' +
          esc(t(on ? 'dock.unpinAria' : 'dock.pinAria', { name: nm })) + '">' + PIN_IC + '</button><span class="mic">' + pinIcon(g) + '</span><span class="mnm">' + esc(nm) + '</span></div>';
      };
      const slot = (g) => '<div class="mrslot" role="button" tabindex="0" data-rs="' + g + '" style="--c:' + colOf(g) + '" aria-label="' + esc(pinName(g)) + '">' + pinIcon(g) + '<span class="tl">' + esc(pinName(g)) + '</span></div>';
      const rib = pins.map(slot).join('') + Array.from({ length: MAX_PINS - pins.length }, () => '<div class="mrslot void" aria-hidden="true"></div>').join('') +
        '<div class="mrslot fix" aria-hidden="true">' + MORE_IC + '<span class="tl">' + esc(t('more.short')) + '</span></div>';
      const acts = sg ? '<div class="mract">' + (sg.dockPins ? '<button class="link" data-ract="asdef">' + esc(t('dock.asDef')) + '</button>' : '<span></span>') + '<button class="link" data-ract="forall">' + esc(t('dock.forAll')) + '</button></div>' : '';
      return snav(t('more.title')) + '<div class="mrlab">' + esc(sg ? t('dock.ribSong') : t('dock.ribDef')) + '</div><div class="mrib" data-rib>' + rib + '</div>' + acts +
        '<div class="mgrid">' + all.map(tile).join('') + '</div>' +
        '<p class="ftr">' + esc(t('more.hint')) + '</p>' +
        '<div class="group" style="margin-top:14px"><div class="cell"><span class="grow">' + esc(t('tune.fab')) + '</span>' + sw('tunerFab', !st().tunerFabOff, t('tune.fab')) + '</div></div>';
    };
    sheet(body, (el, sh) => {
      el.addEventListener('click', (e) => {
        const pn = e.target.closest('[data-pin]');
        if (pn) { togglePin(pn.dataset.pin); sh.update(); return; }
        const ra = e.target.closest('[data-ract]');
        if (ra) {
          const sg = song();
          if (!sg) return;
          if (ra.dataset.ract === 'forall') { st().dockPins = pinsNow(); store.settingsChanged(); toast(t('dock.forAllDone')); }
          else { delete sg.dockPins; sg.updatedAt = store.now(); store.save(); redock(); toast(t('dock.asDefDone')); sh.update(); }
          return;
        }
        const tg = e.target.closest('.mtile[data-mg], .mrslot[data-rs]');
        if (tg) { sh.close(); const g = tg.dataset.mg || tg.dataset.rs; if (g === '@mats') materialsSheet(); else openTool(g); }
      });
      el.addEventListener('keydown', (e) => { const tg = e.target.closest('.mtile[data-mg], .mrslot[data-rs]'); if (tg && e.target === tg && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tg.click(); } });
      el.addEventListener('change', (e) => { const x = e.target.closest('[data-sw="tunerFab"]'); if (x) { st().tunerFabOff = !x.checked; store.settingsChanged(); tunerFabSync(); } });
      ribbonDrag(el, sh);
    });
  }
  // Перенос на ленту: удержать плитку или значок ленты, повести пальцем; отпустить над лентой — встанет туда, под пальцем (над лентой — вставка слева от значка);
  // значок ленты, отпущенный вне ленты, убирается. Страница не прокручивается, пока значок поднят.
  function ribbonDrag(el, sh) {
    let D = null, last = null;
    el.addEventListener('pointermove', (e) => { last = e; }, { passive: true });
    el.addEventListener('touchmove', (e) => { if (D) e.preventDefault(); }, { passive: false });
    const rib = () => el.querySelector('[data-rib]');
    const slots = () => [...el.querySelectorAll('.mrslot[data-rs]')].filter((x) => x !== D.src);
    // куда встанет: над лентой — номер места среди значков без поднятого, иначе -1
    const spot = (x, y) => {
      const r = rib().getBoundingClientRect();
      if (y < r.top - 16 || y > r.bottom + 16 || x < r.left - 8 || x > r.right + 8) return -1;
      let i = 0;
      slots().forEach((b) => { const q = b.getBoundingClientRect(); if (x > q.left + q.width / 2) i++; });
      return i;
    };
    const mark = (i) => {
      const r = rib(), ss = slots();
      r.classList.toggle('over', i >= 0);
      el.querySelectorAll('.mrslot.ins,.mrslot.insend').forEach((b) => b.classList.remove('ins', 'insend'));
      if (i < 0) return;
      if (i < ss.length) ss[i].classList.add('ins'); else if (ss.length) ss[ss.length - 1].classList.add('insend');
    };
    onHold(el, '.mtile[data-mg], .mrslot[data-rs]', (b, e) => {
      const p = last && last.pointerId === e.pointerId ? last : e, r = b.getBoundingClientRect(), g = b.dataset.mg || b.dataset.rs;
      const ghost = b.cloneNode(true);
      ghost.removeAttribute('data-mg'); ghost.removeAttribute('data-rs'); ghost.classList.add('mdrag');
      ghost.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
      document.body.appendChild(ghost);
      b.classList.add('held0');
      document.documentElement.classList.add('sorting');
      D = { g, from: b.dataset.rs ? 'rib' : 'grid', src: b, ghost, id: e.pointerId, dx: p.clientX - r.left, dy: p.clientY - r.top, i: -1, x: p.clientX, y: p.clientY };
      document.addEventListener('pointermove', mv, { passive: false });
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', up);
      mv(p);
    });
    function mv(e) {
      if (!D || e.pointerId !== D.id) return;
      e.preventDefault();
      D.x = e.clientX; D.y = e.clientY;
      D.ghost.style.transform = 'translate(' + (D.x - D.dx - parseFloat(D.ghost.style.left)) + 'px,' + (D.y - D.dy - parseFloat(D.ghost.style.top)) + 'px) scale(1.08)';
      D.i = spot(D.x, D.y);
      mark(D.i);
    }
    function up(e) {
      if (!D || (e.pointerId !== undefined && e.pointerId !== D.id)) return;
      const d = D;
      D = null;
      document.removeEventListener('pointermove', mv);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      document.documentElement.classList.remove('sorting');
      d.ghost.remove();
      d.src.classList.remove('held0');
      rib().classList.remove('over');
      const pins = pinsNow(), rest = pins.filter((x) => x !== d.g);
      let next = null;
      if (e.type !== 'pointercancel') {
        if (d.i >= 0) {
          if (d.from === 'grid' && !pins.includes(d.g) && pins.length >= MAX_PINS) toast(t('dock.full'));
          else { next = rest.slice(); next.splice(Math.min(d.i, next.length), 0, d.g); }
        } else if (d.from === 'rib') {
          if (pins.length <= 1) toast(t('dock.last')); else { next = rest; toast(t('dock.unpinned', { name: pinName(d.g) })); }
        }
      }
      if (next && next.join() !== pins.join()) savePins(next);
      sh.update();
    }
  }
  // Тюнер шторкой в начале занятия (по желанию: settings.tuneAtStart): настоящий инструмент в шторке, «Готово» — к занятию
  function tunerSheet() {
    const m = moduleById('tuner');
    if (!m || !layer) return;
    let inst = null;
    sheet(() => snav(t('tune.title'), { right: '<button class="link b r" data-tuneok>' + esc(t('ui.done')) + '</button>' }) + '<div class="tunehost" style="min-height:520px;position:relative"></div>', (el, sh) => {
      const host = el.querySelector('.tunehost');
      try { inst = mountModule(app, m, host, 'full', host); } catch { toast(t('tune.fail')); sh.close(); return; }
      el.addEventListener('click', (e) => { if (e.target.closest('[data-tuneok]')) { try { inst && inst.unmount(); } catch { /* закрыто */ } inst = null; sh.close(); } });
    });
  }

  // Плавающая кнопка тюнера (слово автора 30.11.2026): касание — тюнер шторкой; тянуть — куда угодно (прилипает к левому/правому краю);
  // удержание — убрать (вернуть — «Ещё» → «Кнопка тюнера»). Положение — settings.tunerFabPos {x:'l'|'r', y:0..1}
  let fabEl = null;
  function tunerFabSync() {
    const ses = layer && layer.querySelector('.session'), tm = app.active && app.active.type === 'tool', m = moduleById('tuner');
    if (fabEl) { fabEl.remove(); fabEl = null; }
    if (!ses || tm || !m || st().tunerFabOff || (app.active && app.active.beg)) return;
    const pos = () => st().tunerFabPos || { x: 'r', y: 0.42 };
    const place = (b) => { const p = pos(), h = ses.clientHeight - 44 - 8; b.style.top = Math.round(Math.min(Math.max(p.y, 0.08), 0.8) * h) + 'px'; b.style.left = p.x === 'l' ? '6px' : ''; b.style.right = p.x === 'l' ? '' : '6px'; };
    const b = document.createElement('button');
    b.className = 'tunefab';
    b.setAttribute('aria-label', moduleName(m));
    b.title = moduleName(m);
    b.innerHTML = m.icon || '';
    ses.appendChild(b);
    fabEl = b;
    place(b);
    let d = null, holdT = 0;
    b.addEventListener('pointerdown', (e) => {
      const r = ses.getBoundingClientRect();
      d = { x: e.clientX, y: e.clientY, moved: false, held: false, r };
      try { b.setPointerCapture(e.pointerId); } catch { /* нет захвата */ }
      holdT = setTimeout(() => {
        if (!d || d.moved) return;
        d.held = true;
        holdMenu(b, [{ icon: groupIcon('tuner'), label: t('tune.fabOpen'), run: () => tunerSheet() }, { icon: icons.back, label: t('tune.fabHide'), run: () => { st().tunerFabOff = true; store.settingsChanged(); tunerFabSync(); } }], moduleName(m));
      }, 550);
    });
    b.addEventListener('pointermove', (e) => {
      if (!d) return;
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
      d.moved = true; clearTimeout(holdT);
      b.style.left = Math.min(Math.max(e.clientX - d.r.left - 22, 0), d.r.width - 44) + 'px';
      b.style.right = '';
      b.style.top = Math.min(Math.max(e.clientY - d.r.top - 22, 0), d.r.height - 44) + 'px';
    });
    const up = () => {
      clearTimeout(holdT);
      const k = d; d = null;
      if (!k) return;
      if (k.moved) { const x = parseFloat(b.style.left) + 22 < k.r.width / 2 ? 'l' : 'r', h = k.r.height - 52; st().tunerFabPos = { x, y: Math.min(Math.max(parseFloat(b.style.top) / h, 0), 1) }; store.settingsChanged(); place(b); }
      else if (!k.held) tunerSheet();
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', () => { clearTimeout(holdT); d = null; place(b); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function unmountAll() {
    panes.forEach((p) => p.inst && p.inst.unmount());
    panes = [];
  }

  let unBind = null, unBadge = null;
  function unOut() { if (unBind) unBind(); if (unBadge) unBadge(); unBind = unBadge = null; }
  // значок вывода в углу окна, если категория его инструмента уходит на другое устройство (не перехватывает касаний)
  function paintBadges() {
    panes.forEach((p) => {
      if (!p || !p.frame) return;
      p.frame.querySelectorAll(':scope > .outbadge').forEach((x) => x.remove());
      const h = p.mod ? badgeHTML(app, p.mod.id) : '';
      if (h) p.frame.insertAdjacentHTML('beforeend', h);
    });
  }

  function hide() {
    if (!layer) return;
    setPanePure(-1);
    if (bg) { bg.destroy(); bg = null; }
    unmountAll();
    if (ro) ro.disconnect();
    if (offPage) offPage();
    if (offWide) offWide();
    offPage = offWide = null;
    clearInterval(tickT);
    unOut();
    leave(layer.firstElementChild, 260);
    { const l = layer; setTimeout(() => l.remove(), 280); }
    layer = wsEl = null; fabEl = null;
    app.openTool = prevOpenTool;
    app.render();
  }

  /* ---------- рабочее пространство ---------- */
  const saveWS = () => app.saveDevice();
  const GRIP = (i) => '<button class="grip" data-s="pmenu" data-p="' + i + '" aria-label="' + esc(t('ses.grip')) + '"></button>';

  const PFBTN = (i) => '<button class="pfbtn" data-s="ppure" data-p="' + i + '" aria-label="' + esc(t('pm.pure')) + '" title="' + esc(t('pm.pure')) + '">' + IC.full + '</button>';
  function paneHTML(i, flex) {
    const sz = lsizes(w.layout)[i], multi = lsizes(w.layout).length > 1;
    return '<div class="pane toolhost ' + sz + (multi && w.focus === i ? ' focus' : '') + '" data-pane="' + i + '" data-group="' + w.panes[i] + '"' + (NEEDS_FULL_BTN.has(w.panes[i]) ? ' data-fb="1"' : '') + ' style="flex:' + (flex == null ? 1 : flex) + ' 1 0px">' + GRIP(i) + PFBTN(i) + '</div>';
  }

  // Содержимое окна: переключатель модулей группы (если их два) и место для модуля
  function fillPane(frame, i, size) { return bareScope(() => fillPaneNow(frame, i, size)); }
  function fillPaneNow(frame, i, size) {
    const g = w.panes[i], m = pickModule(st(), w, g, size), list = members(st(), g), big = size === 'full' || size === 'half';
    frame.querySelectorAll(':scope > :not(.grip):not(.pfbtn)').forEach((x) => x.remove());
    let host;
    if (list.length > 1) {
      const comp = document.createElement('div');
      comp.className = 'comp ' + size;
      if (!['piano', 'glider', 'drone'].includes(g)) comp.dataset.swtabs = ''; // смахивание — соседняя глава (не там, где играют пальцами)
      comp.innerHTML = '<div class="csw" role="tablist">' + list.map((x) => '<button class="cswb' + (x === m ? ' on' : '') + '" data-csub="' + x.id + '" role="tab" aria-selected="' + (x === m) + '" aria-label="' + esc(subName(x)) + '">' +
        x.icon + (big ? '<span>' + esc(subName(x)) + '</span>' : '') + '</button>').join('') + '</div><div class="cbody"></div>';
      frame.appendChild(comp);
      host = comp.querySelector('.cbody');
    } else {
      host = document.createElement('div');
      host.className = 'pbody';
      frame.appendChild(host);
    }
    const prev = panes[i];
    if (prev && prev.inst) prev.inst.unmount();
    panes[i] = { frame, mod: m, size, inst: m ? mountModule(app, m, host, size, frame) : null };
    paintBadges();
  }

  function renderWS(animIdx) { return bareScope(() => renderWSNow(animIdx)); }
  function renderWSNow(animIdx) {
    if (!wsEl) return;
    setPanePure(-1);
    fixWS(w, sessionGroups(st(), song(), curType()), app.active, minOf);
    unmountAll();
    if (w.layout === 'F') wsEl.innerHTML = paneHTML(0);
    else {
      const tc = w.layout[0] === 'H' ? 1 : 2, bc = w.layout[1] === 'H' ? 1 : 2;
      const dv = (o, d) => '<div class="wsdiv ' + o + '" data-d="' + d + '" role="separator" aria-label="' + esc(t('ses.divider')) + '"><span></span></div>';
      const half = (ch, idx, r, d, f) => '<div class="half ' + (ch === 'Q' ? 'row' : 'col') + '" data-h="' + d + '" style="flex:' + f + ' 1 0px">' +
        (idx.length === 1 ? paneHTML(idx[0]) : paneHTML(idx[0], r) + dv(ch === 'Q' ? 'v' : 'h', d) + paneHTML(idx[1], 1 - r)) + '</div>';
      wsEl.innerHTML = half(w.layout[0], tc === 1 ? [0] : [0, 1], w.rt || 0.5, 't', w.ratio) + dv('h main', 'main') + half(w.layout[1], bc === 1 ? [tc] : [tc, tc + 1], w.rb || 0.5, 'b', 1 - w.ratio);
    }
    const sizes = lsizes(w.layout);
    wsEl.querySelectorAll('.pane').forEach((p) => {
      const i = +p.dataset.pane;
      fillPane(p, i, measure(p) || sizes[i]);
      if (i === animIdx) p.classList.add('enter');
    });
    dockSel();
    rotCheck();
    // плавность: листание — сдвиг экрана, смена раскладки — мягкое проявление (css: .session.solid .ws[data-motion])
    const mo = slideDir ? 'slide-' + slideDir : lastLayout && lastLayout !== w.layout ? 'morph' : '';
    lastLayout = w.layout;
    if (mo && solidOn()) { wsEl.dataset.motion = mo; setTimeout(() => { if (wsEl && wsEl.dataset.motion === mo) delete wsEl.dataset.motion; }, 340); }
  }

  const measure = (p) => sizeOf(w.layout, p.offsetWidth, p.offsetHeight, wsEl.offsetWidth, wsEl.offsetHeight);

  // Размер окна — по его пикселям: при смене — модуль перерисовывается в новом размере
  function classify() {
    if (!wsEl || pureI >= 0) return; // окно во весь экран — размеры остальных не пересчитываются
    panes.forEach((p, i) => {
      if (!p) return;
      const fit = String(w.layout === 'F' ? 9 : fitOf(p.frame.offsetWidth, p.frame.offsetHeight));
      const fitChanged = p.frame.dataset.fit !== undefined && p.frame.dataset.fit !== fit;
      if (p.frame.dataset.fit !== fit) p.frame.dataset.fit = fit;
      const s = measure(p.frame);
      if (!s || s === p.size) { if (fitChanged && p.inst) p.inst.resize(p.size); return; } // тот же размер, другое число кнопок — инструмент выбирает вид заново
      const want = pickModule(st(), w, w.panes[i], s);
      if (want !== p.mod || (members(st(), w.panes[i]).length > 1)) fillPane(p.frame, i, s);
      else { p.size = s; p.inst && p.inst.resize(s); }
    });
  }

  function setFocus(i) {
    if (w.focus === i) return;
    w.focus = i;
    saveWS();
    wsEl.querySelectorAll('.pane').forEach((p) => p.classList.toggle('focus', lsizes(w.layout).length > 1 && +p.dataset.pane === i));
    dockSel();
  }

  function dockSel() {
    if (!layer) return;
    const vis = visible(w), slot = lsizes(w.layout)[w.focus];
    layer.querySelectorAll('#tpills .tb[data-pill]').forEach((b) => {
      const id = b.dataset.pill;
      // инструменту мало места в окне в фокусе (meta.minSize): значок притушен, касание объяснит
      b.classList.toggle('small', !vis.includes(id) && !fits(minOf(id), slot));
      b.setAttribute('aria-selected', w.panes[w.focus] === id);
      b.classList.toggle('used', vis.includes(id) && w.panes[w.focus] !== id);
    });
    const mt = layer.querySelector('#tpills .tb[data-dk="mats"]');
    if (mt) { const on = vis.includes('notes'); mt.classList.toggle('used', on && w.panes[w.focus] !== 'notes'); mt.setAttribute('aria-selected', w.panes[w.focus] === 'notes'); }
  }

  // Повернуть весь экран сессии (пианино: «Поворот — весь экран»)
  function rotCheck() {
    const s = layer && layer.querySelector('.session');
    if (!s) return;
    const dir = panes.map((p) => p && p.inst && p.mod.rotate && p.mod.rotate(p.inst.ctx)).find(Boolean) || null;
    s.classList.toggle('rot', !!dir);
    s.classList.toggle('rotl', dir === 'l');
    s.style.width = dir ? innerHeight + 'px' : '';
    s.style.height = dir ? innerWidth + 'px' : '';
  }

  // Минимальный размер окна инструмента (meta.minSize): в слишком малое окно инструмент не пускаем
  const minOf = (id) => (moduleById(id) || {}).minSize;
  // Применить правку раскладки; если после неё какому-то инструменту мало места — переставить, не вышло — отменить
  function guarded(apply) {
    const snap = JSON.stringify(w);
    const idx = apply();
    if (settle(w, minOf)) return idx;
    const bad = w.panes[tooSmall(w, minOf)[0]];
    Object.keys(w).forEach((k) => delete w[k]);
    Object.assign(w, JSON.parse(snap));
    toast(t('ses.tooSmall', { name: bad && moduleById(bad) ? moduleName(moduleById(bad)) : '' }));
    return null;
  }
  function relayout(fn, ...args) {
    const idx = guarded(() => fn(w, ...args));
    if (idx === null) return;
    saveWS();
    renderWS(typeof idx === 'number' ? idx : undefined);
  }

  // Открыть инструмент из модуля или нижней панели: окно с ним получает фокус, иначе он встаёт в окно в фокусе
  function openTool(id) {
    const a = app.active;
    if (a && a.type === 'tool') { if (id !== a.tool) toast(t('ses.toolOutside', { name: moduleById(id) ? moduleName(moduleById(id)) : id })); return; }
    if (id === 'timer') { pomoSheet(); return; }
    const m = moduleById(id);
    // у песни помним, каким инструментом занимались в прошлый раз: уведомление о песне открывает его (22.11.2026)
    if (a && a.type === 'song' && a.songId && m && !m.inner) { const sg = store.songById(a.songId); if (sg && sg.lastTool !== id) { sg.lastTool = id; sg.updatedAt = store.now(); store.save(); } }
    if (m && m.session === false) { toast(t('ses.toolOutside', { name: moduleName(m) })); return; }
    const g = m ? groupOf(m) : id;
    if (m && m.group) w.sub[m.group] = m.id;
    const vi = visible(w).indexOf(g);
    if (vi >= 0) { w.focus = vi; saveWS(); renderWS(vi); }
    else relayout(assign, g);
  }

  // Окна звучащих инструментов: окно в фокусе остаётся, к нему — до трёх звучащих (шины микшера → инструменты)
  function soundingPanes() {
    const on = SOUND_BUS.filter(([b]) => audio.mixer.isActive(b) && audio.mixer.value(b) > 0).map(([, id]) => moduleById(id)).filter(Boolean)
      .map(groupOf).filter((g, i, a) => a.indexOf(g) === i && dockGroups(st(), song(), curType()).includes(g));
    const cur = w.panes[w.focus], add = on.filter((g) => g !== cur);
    if (!add.length) { toast(t('ses.noSound')); return; }
    const vis = [cur].concat(add).slice(0, 2); // два окна (раскладки 29.11.2026)
    if (vis.length === visible(w).length && vis.every((g) => visible(w).includes(g))) return;
    relayout(setLayout, ['F', 'HH'][vis.length - 1], vis);
  }

  /* ---------- нажатия ---------- */
  function onClick(e) {
    if (dragSup) { dragSup = false; return; }
    if (Date.now() - calmWoke < 450 && e.target.closest('[data-s]')) return; // касание лишь вернуло тихий вид — время не ставит паузу
    const pill = e.target.closest('[data-pill]');
    if (pill) { openTool(pill.dataset.pill); return; }
    const dk = e.target.closest('[data-dk]');
    if (dk) { if (dk.dataset.dk === 'mats') materialsSheet(); else moreSheet(); return; }
    const cs = e.target.closest('.csw [data-csub]');
    if (cs) {
      const i = +cs.closest('.pane').dataset.pane;
      w.sub[w.panes[i]] = cs.dataset.csub;
      saveWS();
      fillPane(panes[i].frame, i, panes[i].size);
      rotCheck();
      return;
    }
    if (e.target.closest('#splan') && !e.target.closest('[data-s]')) { if (Date.now() - planSwiped > 400) planSheet(); return; }
    const b = e.target.closest('[data-s]');
    if (!b) return;
    const a = b.dataset.s;
    // полоска окна: касание — меню окна, двойное касание — инструмент во весь экран (как развернуть окно в телефоне)
    // кнопка окна: во весь экран; в полном экране — обратно
    if (a === 'ppure') { const i = +b.dataset.p; setPanePure(pureI === i ? -1 : i); return; }
    if (a === 'pmenu') {
      const i = +b.dataset.p, now = Date.now();
      if (gripTap && gripTap.i === i && now - gripTap.t < 320) { clearTimeout(gripTap.tm); gripTap = null; setPanePure(i); return; }
      if (gripTap) clearTimeout(gripTap.tm);
      gripTap = { i, t: now, tm: setTimeout(() => { gripTap = null; paneMenu(i); }, 320) };
      return;
    }
    if (a === 'pnext') { planStep(); return; }
    if (a === 'pause') {
      // касание времени паузу не ставит (слово автора 30.11.2026: случайное касание стоило получаса занятия); касание снимает паузу, если она уже есть
      if (!app.active.pausedAt) return;
      audio.metro.flush(); // темп до паузы засчитан, пауза — нет
      togglePause(app.active);
      saveActive(app.active);
      updClock();
    } else if (a === 'pomo') pomoSheet();
    else if (a === 'hide') hide();
    else if (a === 'finish') finish();
    else if (a === 'stage') import('./stage.js').then((m) => m.stagePick(app));
  }

  /* ---------- шторки окон ---------- */
  // Окно во весь экран (любой инструмент; глайдер, терменвокс, пианино, медиатека, табы и текст ещё и прячут свои кнопки —
  // manifest.pure, onPure): только рабочая поверхность,
  // без заголовка сессии, панели и других окон; выход — «Назад», Esc, выход браузера из полного экрана
  // Плавный переход окна (FLIP): окно «вырастает» из своего места на весь экран и возвращается обратно; лента уезжает вниз и
  // приезжает (29.11.2026, макет «Анимации»). Одна кривая на всё; при «уменьшить движение» — без движения
  const calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function flip(el, from) {
    if (!el || !el.animate || calm() || !from) return;
    const to = el.getBoundingClientRect();
    if (!to.width || !to.height) return;
    el.style.transformOrigin = '0 0';
    const an = el.animate([{ transform: 'translate(' + (from.left - to.left) + 'px,' + (from.top - to.top) + 'px) scale(' + from.width / to.width + ',' + from.height / to.height + ')', opacity: 0.9 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
    an.onfinish = an.oncancel = () => { el.style.transformOrigin = ''; };
  }
  function dockSlide(inn) {
    const d = layer && layer.querySelector('.sdock');
    if (!d || !d.animate || calm()) return;
    d.animate([{ transform: inn ? 'translateY(100%)' : 'none', opacity: inn ? 0 : 1 }, { transform: inn ? 'none' : 'translateY(100%)', opacity: inn ? 1 : 0 }], { duration: 460, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  function setPanePure(i) {
    if (i === pureI || !layer) return;
    const ses = layer.querySelector('.session'), was = pureI >= 0 ? panes[pureI] : null;
    if (was) {
      const fromRect = was.frame.getBoundingClientRect();
      was.frame.classList.remove('pfull');
      pfIcon(was.frame, false);
      ses.classList.remove('pure');
      pureI = -1;
      document.removeEventListener('keydown', pureKey);
      pureLeave();
      if (was.mod && was.mod.onPure) { try { was.mod.onPure(false, was.inst.ctx); } catch { /* перерисуется по размеру */ } }
      flip(was.frame, fromRect);
      dockSlide(true);
      requestAnimationFrame(() => { classify(); rotCheck(); });
    }
    const p = i >= 0 ? panes[i] : null;
    if (!p || !p.inst) return;
    pureI = i;
    const fromP = p.frame.getBoundingClientRect();
    ses.classList.add('pure');
    p.frame.classList.add('pfull');
    flip(p.frame, fromP);
    pfIcon(p.frame, true);
    document.addEventListener('keydown', pureKey);
    pureEnter(() => setPanePure(-1));
    toast(t('tools.pureHint'));
    requestAnimationFrame(() => {
      if (p.size !== 'full') { p.size = 'full'; p.inst.resize('full'); }
      if (p.mod.onPure) { try { p.mod.onPure(true, p.inst.ctx); } catch { /* перерисуется по размеру */ } }
    });
  }
  function pfIcon(frame, on) {
    const b = frame.querySelector(':scope > .pfbtn');
    if (!b) return;
    b.innerHTML = on ? IC.unfull : IC.full;
    b.setAttribute('aria-label', t(on ? 'pm.unpure' : 'pm.pure'));
    b.title = t(on ? 'pm.unpure' : 'pm.pure');
  }
  function pureKey(e) { if (e.key === 'Escape' && !document.querySelector('#sheetLayer .scrim')) setPanePure(-1); }

  function paneMenu(i) {
    const sz = lsizes(w.layout)[i], id = w.panes[i], multi = w.layout !== 'F';
    const it = (k, n, cls) => '<button class="cell' + (cls ? ' ' + cls : '') + '" data-pm="' + k + '"><span class="grow">' + n + '</span></button>';
    const canPure = !!(panes[i] && panes[i].inst); // любой инструмент — во весь экран (решение автора 28.10.2026)
    sheet(() => snav(groupName(st(), id)) + '<div class="group">' +
      (canPure ? it('pure', t('pm.pure')) : '') +
      (multi ? it('full', t('pm.full')) : '') +
      // не больше двух окон (29.11.2026): добавить можно только к одному окну на весь экран
      (sz === 'full' ? it('addb', t('pm.addBottom')) : '') +
      (multi ? it('swap', t('pm.swap')) : '') + it('schemes', t('pm.schemes')) + (multi ? it('close', t('pm.close'), 'danger') : '') + '</div>' +
      '<p class="ftr">' + t('pm.hint') + '</p>',
    (el, sh) => el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pm]');
      if (!b) return;
      const k = b.dataset.pm;
      sh.close();
      if (k === 'pure') setPanePure(i);
      else if (k === 'full') relayout(setLayout, 'F', [id]);
      else if (k === 'addb') {
        let all = false;
        const r = guarded(() => { const q = addPane(w, i, 'bottom'); if (q === null) all = true; return q; });
        if (all) toast(t('pm.allShown'));
        else if (r !== null) { saveWS(); renderWS(r); }
      } else if (k === 'close') relayout(closePane, i);
      else if (k === 'swap') relayout(swapHalves);
      else if (k === 'schemes') layoutSheet();
    }));
  }

  function lowScreen() { return typeof innerHeight === 'number' && innerHeight < 420 && innerWidth > innerHeight; }
  function layoutSheet() {
    // три схемы: весь экран, пополам, большое окно и полоска (29.11.2026); остальных нет
    const cell = (chunks) => '<span class="lprev3">' + chunks.map((f) => '<i style="flex:' + f + ' 1 0"></i>').join('') + '</span>';
    const total = () => (wsEl && wsEl.offsetHeight) || 730;
    const mode = () => {
      if (w.layout === 'F') return 'full';
      const fr = snapFracs(w, total(), minOf), r = snapTo(fr, w.ratio || 0.5);
      return r === 0.5 ? 'half' : 'strip';
    };
    const body = () => {
      const m = mode(), tile = (k, name, ch) => '<button class="lopt3' + (m === k ? ' on' : '') + '" data-lm="' + k + '" aria-pressed="' + (m === k) + '">' + cell(ch) + '<span>' + name + '</span></button>';
      return snav(t('lay.title')) + '<div class="lrow3">' + tile('full', t('lay.full'), [1]) + tile('half', t('lay.halfAll'), [1, 1]) + tile('strip', t('lay.bigStrip'), [4, 1]) + '</div>' +
        '<p class="ftr">' + t('lay.hint2') + '</p>';
    };
    sheet(body, (el, sh) => el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lm]');
      if (!b) return;
      const k = b.dataset.lm;
      if (k === 'full') { sh.close(); relayout(setLayout, 'F', [w.panes[w.focus] || w.panes[0]]); return; }
      if (w.layout === 'F') relayout(addPane, 0, 'bottom');
      if (w.layout !== 'HH') return;
      const fr = snapFracs(w, total(), minOf);
      if (k === 'strip' && fr.length < 2) { toast(t('lay.noStrip')); return; }
      // полоска: у какого окна она есть — нижнее (нижняя точка) или верхнее; метроном, дрон и ему подобные
      w.ratio = k === 'half' ? 0.5 : fr[fr.length - 1] > 0.5 ? fr[fr.length - 1] : fr[0];
      w.focus = 0;
      saveWS();
      sh.update();
      renderWS();
    }));
  }

  /* ---------- помодоро ---------- */
  function pchipHTML() {
    const po = app.pomodoro;
    if (!po.active()) return IC.pomo;
    const tot = po.total(), rem = po.rem(), C = 2 * Math.PI * 8;
    return '<svg viewBox="0 0 20 20" class="pcring"><circle cx="10" cy="10" r="8" fill="none" stroke="var(--fill2)" stroke-width="3"/><circle cx="10" cy="10" r="8" fill="none" stroke="' +
      (po.phase === 'work' ? 'var(--tint)' : '#5F8568') + '" stroke-width="3" stroke-dasharray="' + C * (1 - rem / tot) + ' ' + C + '" transform="rotate(-90 10 10)"/></svg><span class="num">' + fmtClock(rem) + '</span>';
  }

  function pomoSheet() {
    const timer = moduleById('timer');
    if (!timer) return;
    let inst = null;
    sheet(() => snav(moduleName(timer)) + '<div class="toolhost pomohost"></div>', (el) => {
      inst = mountModule(app, timer, el.querySelector('.pomohost'), 'full');
    }, { onClose: () => inst && inst.unmount() });
  }

  /* ---------- время, бездействие ---------- */
  function updClock() { return bareScope(() => updClockNow()); }
  function updClockNow() {
    const a = app.active;
    if (!a || !layer) return;
    const c = layer.querySelector('#clk');
    if (c) c.textContent = fmtClock(elapsed(a));
    const s = layer.querySelector('#stime');
    if (s) { s.classList.toggle('paused', !!a.pausedAt); s.setAttribute('aria-label', t(a.pausedAt ? 'ses.resume' : 'ses.clock')); }
  }

  function tick() { return bareScope(() => tickNow()); }
  // Учёба в окнах занятия (блок «Учёба» на главной): пока окно учебника, слуха или ритма на экране и занятие идёт —
  // его время копится в a.study (мс); в запись — секундами (session.js: buildRecord)
  let studyAt = 0;
  function studyTick() {
    const a = app.active, now = Date.now(), dt = studyAt ? Math.min(2000, now - studyAt) : 0;
    studyAt = now;
    if (!a || a.pausedAt || !w || document.visibilityState !== 'visible' || !dt) return;
    // окно объединённого инструмента («Тренажёр») — время идёт тому отделу, который сейчас показан («Слух», «Ритм»…)
    visible(w).forEach((g) => { const id = GROUP_MEMBERS[g] && w.sub && GROUP_MEMBERS[g].includes(w.sub[g]) ? w.sub[g] : g; if (STUDY_IDS.includes(id)) { a.study = a.study || {}; a.study[id] = (a.study[id] || 0) + dt; } });
  }
  // «Перерыв?» — тихая полоска сверху: без звука, метроном не останавливает; помодоро ведёт свои перерывы
  let brkEnd = 0;
  function breakTick() {
    const a = app.active, sin = layer && layer.querySelector('.sin');
    if (!a || !sin) return;
    let b = sin.querySelector('.sbrk');
    if (brkEnd) { // идёт перерыв: обратный отсчёт
      const left = Math.max(0, Math.ceil((brkEnd - Date.now()) / 1000));
      if (b) b.querySelector('.sbt').textContent = left ? t('brk.on', { t: fmtClock(left) }) : t('brk.over');
      if (!a.pausedAt) { brkEnd = 0; if (b) b.remove(); } // продолжили касанием времени
      return;
    }
    if (b || app.pomodoro.active() || !breakDue(a, st(), elapsed(a))) return;
    b = document.createElement('div');
    b.className = 'sbrk';
    b.setAttribute('role', 'status');
    b.innerHTML = '<span class="sbt">' + esc(t('brk.ask', { m: breakMin(st()) })) + '</span><button data-brk="go">' + esc(t('brk.go', { m: BREAK_LEN })) + '</button><button data-brk="later">' + esc(t('brk.later')) + '</button>';
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const k = e.target.closest('[data-brk]'), a2 = app.active;
      if (!k || !a2) return;
      if (k.dataset.brk === 'go') {
        audio.metro.flush();
        if (!a2.pausedAt) togglePause(a2);
        brkEnd = Date.now() + BREAK_LEN * 60000;
        a2.brk = elapsed(a2);
        b.querySelector('.sbt').textContent = t('brk.on', { t: fmtClock(BREAK_LEN * 60) });
        b.querySelectorAll('button').forEach((x) => x.remove());
        const r = document.createElement('button'); r.dataset.brk = 'back'; r.textContent = t('brk.back'); b.appendChild(r);
      } else if (k.dataset.brk === 'back') {
        if (a2.pausedAt) togglePause(a2);
        brkEnd = 0; a2.brk = elapsed(a2); b.remove();
      } else { // «Позже» — ещё 15 минут
        a2.brk = elapsed(a2) - (breakMin(st()) - BREAK_LATER) * 60; b.remove();
      }
      saveActive(a2); updClock();
    });
    sin.appendChild(b);
  }
  // Тихий вид (слово автора 13.11.2026, «как Forest»; 21.11.2026 — панель уезжает, инструмент занимает её место): 45 с без касаний —
  // нижняя панель уезжает вниз, шапка и ручки окон гаснут, остаются крупное время и сам инструмент. Касание возвращает всё
  // и проходит дальше — по инструменту играть можно сразу. Время и выключение — «Неделя» (calmSec, calmView)
  // 22.11.2026 (слово автора): «фокус» — один инструмент на экране, 30 с без касаний → полный экран, и так до жеста «назад»
  // (касание по инструменту его не снимает — играть можно); окно, разделённое самим человеком (несколько инструментов), — без авто-фокуса.
  // calmStay: false в «Неделе» возвращает прежнее — касание снимает.
  const calmMs = () => (+st().calmSec > 0 ? +st().calmSec : 30) * 1000;
  const calmStay = () => st().calmStay !== false;
  let calmAt = 0, calmWoke = 0;
  function calmWake(e) {
    const ses = layer && layer.querySelector('.session');
    if (ses && ses.classList.contains('calm') && calmStay() && !(e === true || (e && e.key === 'Escape'))) return; // фокус держится до «назад»
    calmAt = Date.now();
    if (ses && ses.classList.contains('calm')) { ses.classList.remove('calm'); calmWoke = calmAt; }
  }
  function calmTick() {
    const ses = layer && layer.querySelector('.session');
    if (!ses || ses.classList.contains('bgsess') || ses.classList.contains('calm') || st().calmView === false || !app.active || app.active.pausedAt) return;
    if (layer.querySelectorAll('.ws .pane').length > 1) return; // окно разделено самим человеком — не фокус, авто-полного экрана нет
    if (Date.now() - calmAt < calmMs() || document.querySelector('#sheetLayer .scrim:not(.leaving), .ask, .tour') || layer.querySelector('.sbrk')) return;
    ses.classList.add('calm');
  }
  function tickNow() {
    calmTick();
    updClock();
    if (bg) bg.tick();
    studyTick();
    breakTick();
    planTick();
    const pc = layer && layer.querySelector('#pchip');
    if (pc) { const h = pchipHTML(); pc.hidden = !app.pomodoro.active(); if (pc.dataset.h !== h) { pc.dataset.h = h; pc.innerHTML = h; } }
    rotCheck();
  }

  // Завершение по бездействию без ответа: сессия сохраняется сама, время — до последнего действия
  function autoEnd(endAt) {
    const a = app.active;
    if (!a) return;
    if (audio.metro.running) audio.metro.stop();
    audio.metro.flush();
    const sum = summarize(a, { endAt, mic: app.activity.listening });
    if (!sum.short) { const rec = buildRecord(a, { dur: sum.dur, best: sum.best, quiet: sum.quiet, endAt }); planInto(rec, a); commitSession(store, rec); }
    app.pomodoro.reset();
    end();
    if (!sum.short) toast(t('idle.ended', { d: fmtDur(sum.dur) })); // короче минуты — молча
  }

  // разбивка по пунктам плана — в запись занятия (одно занятие, пункты внутри)
  function planInto(rec, a) {
    const p = a.routine ? runRecord(a.routine, Math.min(elapsed(a), rec.dur)) : a.planDone || null;
    if (p) rec.plan = p;
  }

  /* ---------- завершение ---------- */
  function end() {
    hide();
    app.active = null;
    audio.metro.cfg = st().metro;
    releaseWake();
    app.render();
  }

  function finish(endAt = null) {
    const a = app.active;
    if (!a) return;
    if (audio.metro.running) audio.metro.stop();
    audio.metro.flush();
    // «Только инструменты»: рабочее место просто закрывается, в статистику ничего не пишется
    if (st().toolsOnly) { end(); return; }
    const sum = summarize(a, { endAt, mic: app.activity.listening }), s = song();
    // короче минуты — не записывается и ничего не спрашивает (слово автора 30.11.2026)
    if (sum.short) { end(); return; }
    // новичок («Н10 · Итог»): большое время, что нового, «Дальше», «Готово» — без меток и разбора
    if (a.beg && begUiOn(st(), isDesk())) {
      begDoneSheet(app, a, sum, () => {
        if (app.active !== a) return;
        const rec = buildRecord(a, { dur: sum.dur, best: sum.best, quiet: sum.quiet, endAt });
        planInto(rec, a);
        commitSession(store, rec);
        app.pomodoro.reset();
        end();
        setTimeout(() => askName(app), 900);
      });
      return;
    }
    let tag = '', readM = null;
    const planNow = a.routine ? runRecord(a.routine, elapsed(a)) : a.planDone || null;
    // «Назад» — значком (как везде), «Сохранить» — внизу, под большим пальцем
    sheet(() => snav(t('fin.title'), { left: '<button class="ic sm plain" data-k="back" aria-label="' + esc(t('ui.back')) + '">' + icons.back + '</button>', right: '<span></span>' }) +
      '<div style="text-align:center;margin:4px 0 18px"><div class="num' + (a.mode === 'strict' ? ' gold' : '') + '" style="font-size:44px;font-weight:300;letter-spacing:-.03em">' + fmtDur(sum.dur) + '</div><div class="l2" style="font-size:15px">' +
      esc(titleOf(a)) + (sum.best ? t('fin.upTo', { bpm: sum.best }) : '') + '</div></div>' +
      (s ? '<div class="hdr">' + t('fin.songNow') + '</div><div class="group"><div class="cellcol">' + mInput(getPct(s), st()) + '</div><label class="cell"><span class="grow">' + t('fin.confident') +
        '</span><input class="inp num" id="cb" type="number" inputmode="numeric" min="20" max="300" placeholder="bpm" aria-label="' + t('fin.confident') + '" value="' + (sum.best || s.currentBpm || '') + '"></label></div>'
        : a.type === 'tool' ? '' : '<div class="hdr">' + t('fin.what') + '</div><div class="group"><div class="cellcol"><div class="hscroll" style="padding:0;flex-wrap:wrap" id="tg">' +
          FREE_TAGS.map((x) => '<button type="button" class="pill" aria-pressed="false" data-t="' + x + '">' + esc(freeTagName(x)) + '</button>').join('') + '</div></div></div>') +
      (planNow ? '<div class="hdr">' + esc(planNow.title || t('rt.untitled')) + '</div><div class="group">' + planNow.items.map((x) => '<div class="cell"><span class="grow">' + esc(x.title) + '</span><span class="l2 num">' + fmtDur(x.sec) + ' / ' + x.min + ' ' + t('rt.minShort') + '</span></div>').join('') + '</div>' : '') +
      // разбор (слово автора 13.11.2026): три коротких поля, все необязательные; «Дальше» — в начале следующего занятия
      '<div class="hdr">' + t('fin.review') + '</div><div class="group frev">' + ['good', 'bad', 'next'].map((k) => '<label class="cellcol"><span class="frl">' + t('fin.' + k) + '</span><textarea class="ta" data-rv="' + k + '" rows="1" maxlength="500" aria-label="' + esc(t('fin.' + k)) + '" placeholder="' + esc(t('fin.' + k + 'Ph')) + '"></textarea></label>').join('') + '</div>' +
      '<div class="sheetfoot"><button class="btn fill block" data-k="save">' + t('fin.save') + '</button></div>',
    (el, sh) => {
      if (s) readM = bindM(el, st());
      el.addEventListener('click', (e) => {
        const tg = e.target.closest('[data-t]');
        if (tg) { tag = tag === tg.dataset.t ? '' : tg.dataset.t; el.querySelectorAll('[data-t]').forEach((c) => c.setAttribute('aria-pressed', c.dataset.t === tag)); return; }
        const k = e.target.closest('[data-k]');
        if (!k) return;
        if (k.dataset.k === 'back') { sh.close(); return; }
        // сессию уже завершило бездействие, пока окно было открыто
        if (app.active !== a) { sh.close(); return; }
        const rec = buildRecord(a, { dur: sum.dur, best: sum.best, quiet: sum.quiet, endAt, tag, review: Object.fromEntries([...el.querySelectorAll('[data-rv]')].map((x) => [x.dataset.rv, x.value])) });
        planInto(rec, a);
        commitSession(store, rec, s ? { masteryPct: readM(), confidentBpm: parseInt((el.querySelector('#cb') || {}).value, 10), metro: audio.metro.cfg } : null);
        app.pomodoro.reset();
        sh.close();
        end();
        setTimeout(() => askName(app), 900); // «Как обращаться?» — после первого занятия, один раз (onboard.js: askName сам проверяет)
      });
    });
  }

  /* ---------- жесты: инструмент из панели на окно, окно на окно, границы ---------- */
  const zoneOf = (p, x, y, kind) => {
    const r = p.getBoundingClientRect(), rx = (x - r.left) / r.width, ry = (y - r.top) / r.height, sz = p.dataset.size;
    if (kind === 'pane' || sz === 'quarter' || sz === 'strip') return 'center';
    if (ry < 0.32) return 'top';
    if (ry > 0.68) return 'bottom';
    if (sz === 'half') { if (rx < 0.3) return 'left'; if (rx > 0.7) return 'right'; }
    return 'center';
  };
  const clearDrop = () => wsEl && wsEl.querySelectorAll('.pane[data-drop]').forEach((p) => p.removeAttribute('data-drop'));
  const divFrac = (d, x, y) => {
    if (d.d === 'main') { const r = wsEl.getBoundingClientRect(); return (y - r.top) / r.height; }
    const hf = d.el.parentNode, r = hf.getBoundingClientRect();
    return hf.classList.contains('row') ? (x - r.left) / r.width : (y - r.top) / r.height;
  };
  // Граница ходит между крайними местами (пополам, полоска), других нет (29.11.2026): отпущенная — липнет к ближайшему
  const wsTotal = () => (wsEl && wsEl.offsetHeight) || 730;
  const limitFrac = (d, f) => {
    if (!halves(w)) return clampFrac(f);
    const fr = snapFracs(w, wsTotal(), minOf);
    return Math.max(fr[0], Math.min(fr[fr.length - 1], f));
  };
  const applyFrac = (d, f) => {
    const c = limitFrac(d, f), set = (els) => { if (els[0]) els[0].style.flex = c + ' 1 0px'; if (els[1]) els[1].style.flex = 1 - c + ' 1 0px'; };
    if (d.d === 'main') set(wsEl.querySelectorAll(':scope>.half'));
    else set(d.el.parentNode.querySelectorAll(':scope>.pane'));
  };

  document.addEventListener('pointerdown', (e) => {
    if (!layer || !e.target.closest) return;
    const dv = e.target.closest('.wsdiv');
    if (dv) { e.preventDefault(); DRG = { kind: 'div', d: dv.dataset.d, pid: e.pointerId, x0: e.clientX, y0: e.clientY, on: false, el: dv }; return; }
    const tb = e.target.closest('.sdock .tb[data-pill]'), gp = e.target.closest('.ws .grip');
    if (!tb && !gp) return;
    DRG = { kind: tb ? 'tool' : 'pane', id: tb ? tb.dataset.pill : null, src: gp ? +gp.dataset.p : null, x0: e.clientX, y0: e.clientY, pid: e.pointerId, on: false };
  }, true);

  document.addEventListener('pointermove', (e) => {
    if (!DRG || e.pointerId !== DRG.pid) return;
    if (DRG.kind === 'tool' && document.documentElement.classList.contains('sorting')) { DRG = null; return; } // идёт перестановка значков
    const dx = e.clientX - DRG.x0, dy = e.clientY - DRG.y0;
    if (DRG.kind === 'div') {
      if (!DRG.on && Math.hypot(dx, dy) < 6) return;
      DRG.on = true;
      DRG.el.classList.add('active');
      DRG.f = divFrac(DRG, e.clientX, e.clientY);
      applyFrac(DRG, DRG.f);
      return;
    }
    if (!DRG.on) {
      if (Math.hypot(dx, dy) < 12) return;
      if (DRG.kind === 'tool' && !(dy < -10 && Math.abs(dy) > Math.abs(dx))) return; // инструмент тянется вверх, вбок — прокрутка панели
      DRG.on = true;
      const g = document.createElement('div');
      g.className = 'dghost';
      const id = DRG.kind === 'tool' ? DRG.id : w.panes[DRG.src];
      g.innerHTML = (DRG.kind === 'tool' ? groupIcon(id) : '') + '<span>' + esc(groupName(st(), id)) + '</span>';
      document.body.appendChild(g);
      DRG.g = g;
    }
    DRG.g.style.left = e.clientX + 'px';
    DRG.g.style.top = e.clientY + 'px';
    clearDrop();
    const el = document.elementFromPoint(e.clientX, e.clientY), p = el && el.closest ? el.closest('.ws .pane') : null;
    DRG.target = null;
    if (p && !(DRG.kind === 'pane' && +p.dataset.pane === DRG.src)) {
      const z = zoneOf(p, e.clientX, e.clientY, DRG.kind);
      p.setAttribute('data-drop', z);
      DRG.target = { i: +p.dataset.pane, z };
    }
  }, { passive: true });

  function endDrag(e) {
    if (!DRG || e.pointerId !== DRG.pid) return;
    const d = DRG;
    DRG = null;
    if (d.kind === 'div') {
      d.el.classList.remove('active');
      const H = halves(w);
      if (!H) return;
      // Нажатие без движения — поменять местами половины или окна в половине
      if (!d.on) {
        if (d.d === 'main') relayout(swapHalves);
        else {
          const isT = d.d === 't', arr = (isT ? H.top : H.bot).slice().reverse();
          relayout(setLayout, H.t + H.b, isT ? arr.concat(H.bot) : H.top.concat(arr));
        }
        return;
      }
      const f = d.f;
      if (d.d === 'main') {
        if (f < 0.1) relayout(setLayout, H.bot.length === 1 ? 'F' : 'HH', H.bot);
        else if (f > 0.9) relayout(setLayout, H.top.length === 1 ? 'F' : 'HH', H.top);
        else {
          // липнет к ближайшему из мест; плавно (css .ws.snapping) — окна доезжают сами
          const snap = snapTo(snapFracs(w, wsTotal(), minOf), f);
          w.ratio = snap;
          wsEl.classList.add('snapping');
          const hs = wsEl.querySelectorAll(':scope>.half');
          if (hs[0]) hs[0].style.flex = snap + ' 1 0px';
          if (hs[1]) hs[1].style.flex = 1 - snap + ' 1 0px';
          setTimeout(() => { if (wsEl) wsEl.classList.remove('snapping'); classify(); }, 320);
          saveWS();
        }
        return;
      }
      const isT = d.d === 't', arr = isT ? H.top : H.bot;
      if (f < 0.1 || f > 0.9) {
        const keep = [arr[f < 0.1 ? 1 : 0]];
        relayout(setLayout, isT ? 'H' + H.b : H.t + 'H', isT ? keep.concat(H.bot) : H.top.concat(keep));
        return;
      }
      w[isT ? 'rt' : 'rb'] = limitFrac(d, f);
      saveWS();
      classify();
      return;
    }
    if (!d.on) return;
    dragSup = true;
    setTimeout(() => { dragSup = false; }, 60);
    if (d.g) d.g.remove();
    clearDrop();
    if (!d.target) return;
    if (d.kind === 'tool') relayout(dropTool, d.id, d.target.i, d.target.z);
    else if (guarded(() => { swapPanes(w, d.src, d.target.i); w.focus = d.target.i; return 0; }) !== null) { saveWS(); renderWS(d.target.i); }
  }
  document.addEventListener('pointerup', endDrag, true);
  document.addEventListener('pointercancel', endDrag, true);

  ensureLib(store.state, t);
  return { start, resume, open, hide, finish, autoEnd, openMaterial, get isOpen() { return !!layer; } };
}
