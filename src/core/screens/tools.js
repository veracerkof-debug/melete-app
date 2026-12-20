// Экран «Инструменты»: карточки модулей и окно отдельного инструмента (время идёт в статистику).
// Перенесено из legacy/practice.html (toolsHTML, openToolView).
import '../../ui/screens.css';
import { t } from '../../i18n/index.js';
import { ui, esc, icons, sheetTail } from '../../ui/index.js';
import { isOn } from '../settings.js';
import { mountModule, makeCtx, moduleName, trackToolTime, fmtDur, heavyStub } from '../modules.js';
import { modules, moduleById } from '../../modules/index.js';
import { IC, tabModsInTools, pagesInTools, isPage, pageName, TAB_ICONS } from './common.js';
import { showHelp, hasHelp } from '../help.js';
import { recButtonHTML, bindRec } from './rec.js';
import { canRecord } from '../recorder.js';
import { pureEnter, pureLeave, NEEDS_FULL_BTN } from '../pure.js';
import { spread, NOSPREAD } from '../../ui/gestures.js';
import { bareScope } from '../../i18n/index.js';
import { toolsBeginnerHTML } from './begtools.js';
import { isCore } from '../tiers.js';
import { isAbsorbed, groupMembers, toolLabel, repOf, defaultOffTools, toolRank } from '../groups.js';
import { onHold } from '../../ui/hold.js';
import { quickList, QUICK_MAX, toolHoldMenu } from './home.js';
import { TRAIN_IDS } from './trainhub.js';

const NOSPREAD_IDS = ['piano', 'glider']; // двумя пальцами там играют — окном управляют кнопки

// Строка на карточке — только последнее состояние (темп, строй, звук, тональность); описания и счётчики — нет
const NO_STATUS = ['ear', 'looper', 'audio', 'notes', 'voice', 'studio'];
const RIB = new WeakSet();
export const renderTools = (app, root) => bareScope(() => renderToolsNow(app, root));
// Порядок и убранные во вкладке (settings.toolsTab: { order, off }): удержание карточки — меню (левее, правее, убрать);
// убранные остаются включёнными (быстрый доступ, сессия) — вернуть кнопкой внизу вкладки
export function toolsTab(st) {
  const extra = tabModsInTools(st); // «Студия», «Библия», убранные с нижней панели, — здесь
  const all = pagesInTools(st).concat(modules.filter((m) => (!m.tab || extra.includes(m.id)) && !m.inner && isOn(st, m.id) && !isAbsorbed(st, m) && !(st.tabMods || []).includes(m.id)).map((m) => m.id)), tt = st.toolsTab || {}; // ставшие вкладками — не здесь; страницы ядра, убранные снизу, — здесь
  const order = (tt.order || []).filter((id) => all.includes(id));
  if (!order.length) { const pg = all.filter((id) => isPage(id)), rest = all.filter((id) => !isPage(id)); all.splice(0, all.length, ...pg, ...rest.map((id, i) => [id, i]).sort((a, b) => toolRank(a[0]) - toolRank(b[0]) || a[1] - b[1]).map((x) => x[0])); } // человек ничего не переставлял — по смыслу
  all.forEach((id) => { if (!order.includes(id)) order.push(id); });
  const off = new Set((Array.isArray(tt.off) ? tt.off : defaultOffTools()).filter((id) => all.includes(id))); // правки человека не было — редко нужные убраны
  return { order, off, shown: order.filter((id) => !off.has(id)) };
}
// Страница ядра («Песни», «Календарь») карточкой в «Инструментах»
export const pageCard = (id) => ({ id, page: true, icon: TAB_ICONS[id], name: pageName(id), color: 'var(--tint)' });
export function setToolsTab(st, T) { st.toolsTab = { order: T.order.slice(), off: [...T.off] }; }
function renderToolsNow(app, root) {
  const st = app.store.state.settings, T = toolsTab(st), qIds = quickList(st), list = [...T.shown.filter((id) => !qIds.includes(id)), ...qIds.filter((id) => T.shown.includes(id))].filter((id) => !TRAIN_IDS.includes(id)).map((id) => (isPage(id) ? pageCard(id) : moduleById(id))); // Библия — своя вкладка; то, что на ленте главной, здесь не повторяется (слово автора 30.11.2026)
  // режим правки (arrange.js): у карточки — «−», выключить; «+» вниз вкладкой убран (14.12.2026: панель закреплена, инструмент пропадал)
  const arr = document.documentElement.classList.contains('arrange') && st.uiStyle !== 'mono';
  const badge = (id) => (arr ? (isPage(id) ? '' : '<i class="arrb off" data-arr="off:' + id + '" role="button" tabindex="0" aria-label="' + esc(t('tools.offBtn')) + '">−</i>') : '');
  // новичку — пять плиток по макету «Н3»; остальное скрыто (Функции)
  if (((st.profile || {}).level) === 'beginner' && !st.toolsOnly && st.uiStyle !== 'mono' && !arr) {
    root.classList.remove('wtools');
    root.innerHTML = toolsBeginnerHTML(st);
    root.onclick = (e) => { const b = e.target.closest('[data-open-tool]'); if (b) openToolView(app, b.dataset.openTool, () => renderTools(app, root)); };
    return;
  }
  // лента главной: те же значки, что на главной; переносить — удержать и повести (ui/ribbon.js)
  root.innerHTML = '<h1 class="vh">' + t('tools.title') + '</h1>' + '<div class="tgrid tgtop" style="--rows:' + Math.max(1, Math.ceil(list.length / 3)) + '">' + list.map((m) => {
    if (m.page) return '<button class="tcard2 tpage" data-open-tool="' + m.id + '" style="--c:var(--tint);--on:var(--on-tint)">' + badge(m.id) + '<span class="tci2">' + m.icon + '</span><span class="tcb"><span class="tcn2">' + esc(m.name) + '</span><span class="tcs2"></span></span></button>';
    let s2 = '';
    if (st.uiStyle !== 'mono' && !NO_STATUS.includes(m.id)) { try { s2 = m.status ? m.status(makeCtx(app, m)) : ''; } catch { /* статус необязателен */ } } // «Минимал» — без строк состояния
    if (heavyStub(m)) s2 = t('heavy.short');
    return '<button class="tcard2" data-open-tool="' + m.id + '" data-mg="' + m.id + '" style="--c:' + m.color + ';--on:' + (m.on || '#fff') + '">' + badge(m.id) + '<span class="tci2">' + m.icon + '</span><span class="tcb"><span class="tcn2">' +
      esc(toolLabel(st, m)) + '</span><span class="tcs2">' + esc(s2) + '</span></span></button>';
  }).join('') + (T.off.size ? '<button class="tcard2 thid" data-tools-hidden><span class="tcb"><span class="tcn2">' + esc(t('tools.hidden', { n: T.off.size })) + '</span></span></button>' : '') + '</div>' + // «убранные» — плиткой в сетке: под сеткой ничего нет, всё на одном экране (слово автора 02.12.2026)
    ''; // подсказок нет: удержание — правка (arrange.js)
  const phone = root.id === 'main' && !document.documentElement.classList.contains('desk') && st.uiStyle !== 'mono';
  root.classList.toggle('wtools', phone);
  if (phone) { fitToolsGrid(root); watchFit(root); }
  if (st.uiStyle !== 'mono') idleStatus(app, root, list.filter((m) => !m.page && !m.loaded && !heavyStub(m) && !NO_STATUS.includes(m.id) && !(app.devmode && app.devmode.weak && !isCore(m.id)))); // слабое устройство: строки состояния дополнительных не стоят загрузки их модулей
  if (!arr && !RIB.has(root)) {
    RIB.add(root);
    // удержание плитки — меню (закрепить на главной и др.); сама лента закреплённых живёт только на главной
    onHold(root, '.tcard2[data-mg]', (b) => toolHoldMenu(app, b, () => renderTools(app, root), (id) => openToolView(app, id, () => renderTools(app, root))));
  }
  root.onclick = (e) => {
    const b = e.target.closest('[data-open-tool]');
    if (b && document.documentElement.classList.contains('arrange')) return; // режим правки: касание — меню (shell.js)
    if (b && isPage(b.dataset.openTool)) app.go(b.dataset.openTool);
    else if (b) openToolView(app, b.dataset.openTool, () => renderTools(app, root));
    if (e.target.closest('[data-tools-hidden]')) hiddenSheet(app, () => renderTools(app, root));
  };
}
// Сетка «Инструментов» на одном экране без прокрутки (слово автора 02.12.2026): по числу плиток и размеру окна выбирается число колонок
// (плитки ближе к квадрату, не ниже MIN_H), рядов — столько, чтобы заполнить высоту; вид плитки — по её высоте (data-d: c — без строки состояния, r — в строку)
const MIN_H = 64, MIN_W = 72;
export function pickCols(n, W, H, gap = 8) {
  let best = null;
  for (let c = 2; c <= Math.min(8, Math.max(2, n)); c++) {
    const r = Math.ceil(n / c), w = (W - gap * (c - 1)) / c, h = (H - gap * (r - 1)) / r;
    const bad = Math.max(0, MIN_H - h) + Math.max(0, MIN_W - w), score = bad ? 100 + bad : Math.abs(Math.log(w / h / 1.05));
    if (!best || score < best.score) best = { c, r, w, h, score };
  }
  return best || { c: 2, r: 1, w: W / 2, h: H, score: 0 };
}
export function fitToolsGrid(root) {
  const g = root.querySelector('.tgrid');
  if (!g || !root.classList.contains('wtools')) return;
  const n = g.children.length, W = g.clientWidth, H = g.clientHeight;
  if (!n || !W || !H) return;
  const b = pickCols(n, W, H), rem = n % b.c;
  g.style.setProperty('--tc', b.c); g.style.setProperty('--tr', b.r);
  if (b.h < 84) g.dataset.d = 'r'; else if (b.h < 118) g.dataset.d = 'c'; else delete g.dataset.d;
  [...g.children].forEach((el, i) => { el.style.gridColumn = i === n - 1 && rem ? 'span ' + (b.c - rem + 1) : ''; }); // неполный последний ряд — последняя плитка занимает остаток
}
const FITW = new WeakSet();
export function watchFit(root) {
  if (FITW.has(root) || typeof ResizeObserver === 'undefined') return;
  FITW.add(root);
  new ResizeObserver(() => fitToolsGrid(root)).observe(root);
}
// Строка состояния — у загруженного модуля (src/modules/index.js): остальные догружаются по одному, когда экран свободен,
// и строка дописывается в свою карточку (окно уже могли закрыть — тогда ничего)
function idleStatus(app, root, todo) {
  const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 120));
  const next = () => {
    const m = todo.shift();
    if (!m || !root.isConnected) return;
    m.load().then(() => {
      const el = root.querySelector('[data-open-tool="' + m.id + '"] .tcs2');
      if (el && m.status) { try { el.textContent = m.status(makeCtx(app, m)) || ''; } catch { /* статус необязателен */ } }
    }).catch(() => {}).finally(() => idle(next));
  };
  idle(next);
}
// Убранные из вкладки — вернуть
function hiddenSheet(app, rerender) {
  const st = app.store.state.settings;
  ui.sheet(() => { const T = toolsTab(st); return ui.snav(t('tools.hiddenTitle')) + '<div class="group">' + [...T.off].map((id) => { const m = moduleById(id);
    if (!m) { const p = pageCard(id); return '<div class="cell"><span class="ticon" style="--tc:var(--tint)">' + p.icon + '</span><span class="grow">' + esc(p.name) + '</span><button class="ic sm plain" data-tback="' + id + '" aria-label="' + esc(t('tools.back')) + '" style="color:var(--ok)">' + IC.plus + '</button></div>'; }
    return '<div class="cell"><span class="ticon" style="--tc:' + m.color + ';--on:' + (m.on || '#fff') + '">' + m.icon + '</span><span class="grow">' + esc(moduleName(m)) + '</span><button class="ic sm plain" data-tback="' + id + '" aria-label="' + esc(t('tools.back')) + '" style="color:var(--ok)">' + IC.plus + '</button></div>'; }).join('') + '</div>'; },
  (el, sh) => el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tback]');
    if (!b) return;
    const T = toolsTab(st); T.off.delete(b.dataset.tback); setToolsTab(st, T); app.store.settingsChanged(); rerender();
    if (!T.off.size) sh.close(); else sh.update();
  }));
}

// шапка окна в одну строку (разбор экранов 14.12.2026): ‹ · название (у группы — «Студия ▾» с выбором отдела) · ● · ⚙
const COG = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle cx="12" cy="12" r="6.4"/></svg>';
const CARET = '<svg viewBox="0 0 24 24" class="tvcaret" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>';
const HELP_IC = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.5M12 16.8v.2"/></svg>';
const EXPAND = '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';

// opts.solo — без строки отделов: окно открыто плиткой экрана «Тренажёры», плитка уже выбрала отдел (разбор экранов 14.12.2026);
// к другому отделу — назад и другая плитка. С других входов (главная, веер, занятие) строка отделов остаётся.
export const openToolView = (app, id, onClose, opts = {}) => bareScope(() => openToolViewNow(app, id, onClose, opts));
function openToolViewNow(app, id, onClose, opts = {}) {
  const mod = moduleById(id), name = moduleName(mod);
  // зашёл в отдельный инструмент (слово автора 02.12.2026) — прежнее занятие с песней просто закончилось: без «галочки», короче минуты не записывается
  if (app.active && app.active.type !== 'tool' && app.session && !app.session.isOpen && app.session.endQuiet) app.session.endQuiet('открыт инструмент ' + id);
  // полный экран (manifest.pure): кнопка — рядом с «?», выход — «Назад», Esc
  // кнопка «Полный экран» — только у пианино и глайдера (там щипок занят игрой); у остальных — жест «развести два пальца»
  const pureBtn = NEEDS_FULL_BTN.has(mod.id) ? ui.icb('data-tv="pure"', EXPAND, t('tools.pure'), 'sm' + (mod.immersive ? ' tvpure' : '')) : '';
  const layer = document.createElement('div');
  // объединённый инструмент (groups.js): общее имя в шапке и переключатель отделов под ней
  const gm = groupMembers(app.store.state.settings, mod), grouped = gm.length > 1 && !opts.solo, title = grouped ? toolLabel(app.store.state.settings, mod) : name;
  // в окне без шапки (immersive: глайдер) — круглая кнопка «к соседнему отделу» в колонке слева; в обычном — переключатель под шапкой
  const nextM = grouped ? gm[(gm.findIndex((m) => m.id === mod.id) + 1) % gm.length] : null;
  // Разделы самого модуля (manifest.headSections, у Вокала: распевки, импровизация, голос) — тоже в названии окна: «Вокал ▾»
  // (разбор экранов 14.12.2026: раньше — второй ряд под шапкой). В окне занятия у модуля свой переключатель, как прежде
  const secs = !!mod.headSections && !mod.immersive, menu = !mod.immersive && (grouped || secs), titleText = secs ? name : title;
  // выбор отдела и раздела — выпадающий список под названием (раньше — строка «Слух | Ритм | Вокал» под шапкой); у immersive — кнопка «к соседнему отделу»
  const grp = grouped && mod.immersive ? ui.icb('data-tv-grp="' + nextM.id + '"', nextM.icon, moduleName(nextM), 'sm tvgrpb')
    : !menu ? '' : '<div class="tvgrp tvgrpmenu" role="group" aria-label="' + esc(titleText) + '" hidden><div class="tvsecs" hidden></div>' + (grouped ? gm.map((m) => '<button class="cell" data-tv-grp="' + m.id + '" aria-pressed="' + (m.id === mod.id) + '"><span class="grow">' + esc(moduleName(m)) + '</span>' + (m.id === mod.id ? '<b class="tvchk">✓</b>' : '') + '</button>').join('') : '') + '</div>';
  // название: с выбором — «Название ▾»; без — текст, касание открывает инструкцию (она же — последняя строка шторки ⚙)
  const titleHTML = menu ? '<button class="stitle2 tvgrpt" data-tv="grp" aria-haspopup="true" aria-expanded="false">' + esc(titleText) + CARET + '</button>'
    : '<button class="stitle2 hqt" data-tv="help" aria-label="' + esc(t('help.open') + ': ' + title) + '">' + esc(title) + '</button>';
  // своя кнопка настроек модуля (manifest.gear) в окне не нужна — её заменяет ⚙ шапки; у пэда, метронома, пианино, студии и
  // диктофона она — часть полосы и остаётся (manifest.gearHide задаёт, что прятать). В окне занятия — всё как было
  const gearCss = mod.gearHide && !mod.immersive ? '<style>.tview[data-tool="' + esc(mod.id) + '"] .tvhost :is(' + mod.gearHide + '){display:none!important}</style>' : '';
  // запись — во всех инструментах (звук приложения, по желанию микрофон; у терменвокса — и видео)
  const rec = canRecord() && mod.record !== false;
  // immersive — модуль на весь экран без шапки: кнопка «назад» плавает поверх (глайдер)
  layer.innerHTML = mod.immersive
    ? '<div class="tview imm" data-mod="' + esc(mod.id) + '" data-tool="' + esc(mod.id) + '" role="dialog" aria-modal="true" aria-label="' + esc(name) + '">' + ui.icb('data-tv="close"', icons.back, t('ui.back'), 'sm tvback') +
      pureBtn + (rec ? recButtonHTML('tvrecf', mod) : '') +
      grp + '<div class="tvbody"><div class="toolhost tvhost"></div></div></div>'
    : '<div class="tview" data-tool="' + esc(mod.id) + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="tvhd">' +
      ui.icb('data-tv="close"', icons.back, t('ui.back'), 'sm') + titleHTML + (rec ? recButtonHTML('', mod) : '') + pureBtn + ui.icb('data-tv="cog" aria-haspopup="dialog"', COG, t('tv.settings'), 'sm') + '</div>' +
      grp + gearCss + '<div class="tvbody"><div class="toolhost tvhost"></div></div></div>';
  document.body.appendChild(layer);
  let track = mod.stats === false ? { stop: () => 0 } : trackToolTime(app, id), trackSec = 0;
  // главы («Слух и ритм»): время — под именем главы; прежний отрезок сохраняется
  app.retrack = (from, to) => { if (from !== id || mod.stats === false) return; trackSec += track.stop(); track = trackToolTime(app, to); };
  const inst = mountModule(app, mod, layer.querySelector('.tvhost'), 'full');
  const recOff = rec ? bindRec(app, layer, mod, layer.querySelector('.tvhost'), name) : () => {};
  // Поворот всего окна с надписями (пианино: телефон держат горизонтально); сторону задаёт модуль
  const rotCheck = () => {
    const tv = layer.querySelector('.tview');
    if (!tv) return;
    const dir = mod.rotate ? mod.rotate(inst.ctx) : null;
    tv.classList.toggle('rot', !!dir);
    tv.classList.toggle('rotl', dir === 'l');
    tv.style.width = dir ? innerHeight + 'px' : '';
    tv.style.height = dir ? innerWidth + 'px' : '';
  };
  const onRot = () => requestAnimationFrame(rotCheck);
  // поворот задаёт загруженный модуль: пока он грузится — проверить и после загрузки (melete:modloaded)
  const rotOn = !!mod.rotate || !mod.loaded;
  if (rotOn) { addEventListener('melete:rot', onRot); addEventListener('resize', onRot); addEventListener('melete:modloaded', onRot); rotCheck(); }
  // Рабочие инструменты (stats: false, например шумомер) в статистику не пишут

  // Полный экран: окно без шапки и кнопок, модуль убирает свои (класс .pure у окна), размер — заново
  let pure = false;
  const setPure = (on) => {
    const tv = layer.querySelector('.tview');
    if (!tv || pure === on) return;
    pure = on;
    tv.classList.toggle('pure', on);
    if (on) { pureEnter(() => setPure(false)); ui.toast(t('tools.pureHint')); } else pureLeave();
    if (mod.onPure) { try { mod.onPure(on, inst.ctx); } catch { /* модуль перерисуется по размеру */ } }
    requestAnimationFrame(rotCheck);
  };
  layer.pureExit = () => (pure ? (setPure(false), true) : false);

  const close = (next, quiet) => {
    if (pure) setPure(false);
    app.openTool = null;
    document.removeEventListener('keydown', onKey);
    recOff(); // идёт запись — сохраняется до того, как модуль отключит камеру и звук
    if (rotOn) { removeEventListener('melete:rot', onRot); removeEventListener('resize', onRot); removeEventListener('melete:modloaded', onRot); }
    inst.unmount();
    ui.leave(layer.firstElementChild || layer, 260);
    setTimeout(() => layer.remove(), 280);
    const sec = trackSec + track.stop();
    app.retrack = null;
    if (sec && !quiet) ui.toast(t('tools.recorded', { tool: name, dur: fmtDur(sec) }));
    if (next) openToolView(app, next, onClose);
    else if (onClose) onClose();
  };
  // Переход из модуля в другой инструмент: это окно закрывается, открывается новое
  app.openTool = (id) => { if (moduleById(id)) close(id); };
  const inGroup = (id) => gm.some((m) => m.id === id);
  // разделы модуля в выпадающем списке названия — по текущему состоянию (true — есть что показать)
  const fillSecs = (gmenu) => {
    const box = gmenu.querySelector('.tvsecs');
    let S = null;
    try { S = secs && mod.sections ? mod.sections(inst.ctx) : null; } catch { S = null; }
    const list = (S && S.list) || [];
    if (box) { box.innerHTML = list.map(([v, label]) => '<button class="cell" data-tv-sec="' + esc(v) + '" aria-pressed="' + (v === S.cur) + '"><span class="grow">' + esc(label) + '</span>' + (v === S.cur ? '<b class="tvchk">✓</b>' : '') + '</button>').join(''); box.hidden = !list.length; }
    return list.length > 0;
  };
  // ⚙ шапки: шторка настроек инструмента (своя кнопка модуля, manifest.gear) с «Инструкцией» последней строкой;
  // настроек у инструмента нет (или кнопки сейчас нет на экране) — сразу инструкция
  const openGear = () => {
    const host = layer.querySelector('.tvhost'), help = () => showHelp(app, mod, host);
    const own = mod.gear ? host.querySelector(mod.gear) : null;
    if (!own) { help(); return; }
    // строка «Инструкция» — только когда она есть: у тюнера и таймера инструкций нет (слово автора 21.11.2026), пустая строка ничего не открывала (20.12.2026)
    if (hasHelp(mod, host)) sheetTail({ label: t('hold.help'), icon: HELP_IC, run: help });
    own.click();
  };
  const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('#sheetLayer .scrim')) { if (pure) setPure(false); else close(); } };
  document.addEventListener('keydown', onKey);
  layer.addEventListener('click', (e) => {
    const gb = e.target.closest('[data-tv-grp]');
    if (gb) { if (gb.dataset.tvGrp !== mod.id && inGroup(gb.dataset.tvGrp)) close(gb.dataset.tvGrp, true); return; } // другой отдел — без «записано» на каждом переключении
    const gmenu = layer.querySelector('.tvgrpmenu'), gt = layer.querySelector('[data-tv="grp"]');
    const gshow = (on) => { if (gmenu) { gmenu.hidden = !on; gt?.setAttribute('aria-expanded', String(on)); } };
    const sb = e.target.closest('[data-tv-sec]');
    if (sb) { gshow(false); try { mod.setSection(inst.ctx, sb.dataset.tvSec); } catch { /* раздел не сменился — окно как было */ } return; }
    if (e.target.closest('[data-tv="grp"]')) {
      if (gmenu && gmenu.hidden && !fillSecs(gmenu) && !grouped) { showHelp(app, mod, layer.querySelector('.tvhost')); return; } // разделов пока нет (Вокал без диапазона) — как у простого названия
      gshow(gmenu?.hidden); return;
    }
    if (gmenu && !gmenu.hidden && !e.target.closest('.tvgrpmenu')) gshow(false); // касание мимо закрывает выбор
    if (e.target.closest('[data-tv="cog"]')) { openGear(); return; }
    if (e.target.closest('[data-tv="close"]')) close();
    else if (e.target.closest('[data-tv="help"]')) showHelp(app, mod, layer.querySelector('.tvhost'));
    else if (e.target.closest('[data-tv="pure"]')) setPure(true);
  });
  // два пальца: развести — во весь экран, свести — обратно (не в пианино и глайдере — там только кнопки)
  if (!NOSPREAD_IDS.includes(mod.id)) spread(layer, { ok: (e) => !e.target.closest(NOSPREAD), out: () => { if (!pure) setPure(true); }, inn: () => { if (pure) setPure(false); } }); // развести — во весь экран, свести — обратно (слово автора 26.11.2026: настройки звука жестом не открываются)
  return close;
}
