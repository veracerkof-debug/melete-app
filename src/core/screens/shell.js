// Каркас приложения: нижние вкладки (порядок и состав настраиваются — «Вкладки» в профиле), экраны, общие действия.
// Перенесено из legacy/practice.html (view, renderTabs, go, render, глобальные обработчики нажатий).
import { saveProfile } from '../profile.js';
import { readingFor } from '../reading.js';
import '../../ui/screens.css';
import { t } from '../../i18n/index.js';
import { confirm, toast, esc } from '../../ui/index.js';
import { deleteSong, archiveSongs } from '../library.js';
import { log } from '../log.js';
import { addDemo, removeDemo } from '../demo.js';
import { TAB_ICONS, tabIds, tabModuleOf, tabIcon, isPage } from './common.js';
import { moduleById, modules } from '../../modules/index.js';
import { mountModule, moduleName } from '../modules.js';
import { visibleTabs, orderTabs } from '../settings.js';
import { createArrange } from './arrange.js';
import { mountHomeBeginner } from './homebeg.js';
import { begBarOn, begBarHTML } from './begtools.js';
import { startBeg } from './begsess.js';
import { homeHTML, mountStones, quickEdit, toolHoldMenu, homeEditAct, homeEditing, setHomeEdit, goalSheet, homeSetZoom, homeZoomOf, streakSheet, weekSheet, homeMoreMenu, gemSheet, leagueCheck, nameSheet, homeLayout, setHomeLayout, QUICK_DEF } from './home.js';
import { elapsed } from '../session.js';
import { fmtClock } from '../format.js';
import { libraryHTML, songHTML, songForm, libManager, editTextInline, editInfoInline, patchSong } from './songs.js';
import { bindRail, railRendered } from './songrail.js';
import { songMaterials } from '../materials.js';
import { listSongs, ensureLib } from '../library.js';
import { getLang } from '../../i18n/index.js';
import { routinesClick } from './routine.js';
import { renderTools, openToolView, toolsTab, setToolsTab } from './tools.js';
import { renderTrain, TRAIN_IDS } from './trainhub.js';
import { bindFan, openPxOf } from '../../ui/fan.js';
import { quickList, QUICK_MAX, radialOn, FAN_DEF } from './home.js';
import { toolLabel } from '../groups.js';
import { reportSheet, ideaSheet } from './report.js';
import { checkSheet } from './selfcheck.js';
import { diagSheet } from './diag.js';
import { songImportMenu, songImport } from './songimport.js';
import { folderAvailable } from '../folder.js';
import { shareSheet, shareMenu } from './share.js';
import { createPanel, legalSheet, unverifiedSheet, tosNotice } from './panel.js';
import { calendarHTML, bindCalendar, calAct } from './calendar.js';
import { setGoal } from '../todaygoal.js';
import { onboarding, langGate } from './onboard.js';
import { logoHTML } from '../../ui/logo.js';
import { coreHelp } from '../help.js';
import { bareScope } from '../../i18n/index.js';
import { dragSort, onHold, holdMenu } from '../../ui/hold.js';
import { pageSwipe } from '../../ui/gestures.js';
import { bindSongSwipes } from './songswipe.js';
import { createDeskShell } from './deskshell.js';
import { deskTodayHTML, deskAct } from './deskhome.js';
import { isDesk } from '../../ui/desk.js';
import { pickClick, invertSel } from '../setlists.js';
import { initSongsDeskKeys } from './songsdesk.js';
import { addMaterialSheet, rememberMaterial } from './materials.js';

// Значки меню песни (удержание строки в списке)
const SM = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V4M8 7.5 12 3.5l4 4M6 11H5v9h14v-9h-1"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/></svg>',
  page: '<svg viewBox="0 0 24 24"><path d="M7 3.5h7l4 4V20.5H7zM14 3.5v4h4"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  pick: '<svg viewBox="0 0 24 24"><path d="M5 5h14v14H5zM8.5 12l2.5 2.5 4.5-5"/></svg>',
  box: '<svg viewBox="0 0 24 24"><path d="M4 6h16v4H4zM5.5 10v9h13v-9M10 13.5h4"/></svg>',
  file: '<svg viewBox="0 0 24 24"><path d="M7 3.5h7l4 4V20.5H7zM14 3.5v4h4M12 11v6M9.5 14.5 12 17l2.5-2.5"/></svg>',
  wifi: '<svg viewBox="0 0 24 24"><path d="M3.5 9.5a12 12 0 0 1 17 0M6.5 12.5a7.5 7.5 0 0 1 11 0M9.5 15.5a3 3 0 0 1 5 0"/><circle cx="12" cy="18.5" r="1"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3.5 6.5h6l2 2h9v10h-17z"/></svg>',
};

let pageSwiping = false, tabSwipe = null;
// Нижние вкладки смахиванием (слово автора 06.11.2026): не там, где играют пальцами, и не по тексту Библии (там — главы)
// Поиск песен: пауза перед перерисовкой списка, мс (набор букв подряд — одна перерисовка)
const Q_DELAY = 140;
let qTimer = 0;
// Длинный список песен выводится порциями (songs.js: view.moreRows): следующая — когда прокрутка подходит к концу
let moreIO = null;
function lazyMore(main, view) {
  if (moreIO) { moreIO.disconnect(); moreIO = null; }
  const sent = main.querySelector('.slmore');
  view.loadRest = null;
  if (!sent || !view.moreRows) return;
  const add = () => { const r = view.moreRows(); sent.insertAdjacentHTML('beforebegin', r.html); if (r.done) sent.remove(); return r.done; };
  view.loadRest = () => { while (sent.isConnected && !add()); }; // полоса букв: переход к разделу, которого ещё нет в выведенной части
  if (typeof IntersectionObserver === 'undefined') { while (!add()); return; } // нет наблюдателя — весь список сразу, как раньше
  moreIO = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting) && add()) { moreIO.disconnect(); moreIO = null; } }, { rootMargin: '900px 0px' });
  moreIO.observe(sent);
}
const PLAY_TABS = ['piano', 'glider', 'drone', 'theremin', 'looper', 'studio', 'synth', 'notebook']; // «Блокнот» — тоже без смахивания между вкладками: там набирается текст
export function createShell(app, root) {
  // «Минимал»: страниц две — главная и «Песни»; остальное — значками на главной (решение автора 28.10.2026)
  const tabsNow = () => (app.store.state.settings.uiStyle === 'mono' ? ['home', 'library', 'tools'] : visibleTabs(app.store.state.settings, tabIds(app.store.state.settings)));
  const firstTab = () => (tabsNow().includes('home') ? 'home' : tabsNow()[0]); // первый экран — главная (она посередине), а не «Настройки» слева
  const view = { tab: firstTab(), song: null, q: '', genre: '', tag: '', cat: '', sort: 'title', cal: {}, classic: false };
  root.innerHTML = '<main class="wrap" id="main"></main><nav class="tabbar" aria-label="' + t('nav.aria') + '"><div class="in" id="tabs"></div></nav>';
  const main = root.querySelector('#main'), tabs = root.querySelector('#tabs');
  bindRail(root, () => view); // полоса букв в списке песен (songrail.js)
  // у вкладок — значок и подпись (слово автора 05.11.2026): любой инструмент, перенесённый во вкладки, подписан
  document.documentElement.classList.add('tablabels');
  // смахивание между страницами внутри инструментов (переключатель вверху) — везде, один обработчик на документ
  if (!pageSwiping) { pageSwiping = true; pageSwipe(document, { other: { ok: (tg) => !!tabSwipe && tabSwipe.ok(tg), step: (d) => tabSwipe && tabSwipe.step(d) } }); }

  const tabName = (k) => (TAB_ICONS[k] ? t('nav.' + k) : moduleName(moduleById(k)));
  // компьютер, не новичок (deskshell.js): верхняя полоса и рельса инструментов; «Сегодня» — центр управления (deskhome.js)
  const deskShell = createDeskShell(app, root);
  const dpro = () => document.documentElement.classList.contains('dpro');
  const renderTabs = () => {
    // новичку — панель по макету из пяти кнопок
    if (begBarOn(app.store.state.settings)) { tabs.style.gridTemplateColumns = 'repeat(3,1fr)'; tabs.innerHTML = begBarHTML(view.tab); return; }
    const list = tabsNow();
    // вкладок может быть много (до 10): узкие — полоса прокручивается пальцем
    tabs.style.gridTemplateColumns = 'repeat(' + list.length + ',minmax(52px,1fr))';
    // вкладки — только значки (решение автора): название — в подсказке и для чтения с экрана
    tabs.innerHTML = list.map((k) => '<button class="tab" data-tab="' + k + '"' + (view.tab === k ? ' aria-current="page"' : '') + ' aria-label="' + esc(tabName(k)) + '" title="' + esc(tabName(k)) + '">' + tabIcon(k) + '<span class="tl" aria-hidden="true">' + esc(tabName(k)) + '</span>' + arrange.tabBadge(k) + '</button>').join('');
  };
  // Правка вкладок и «Инструментов»: удержание — режим правки, перенос жестом (arrange.js)
  const arrange = createArrange(app, { root, bar: tabs, main, render: () => render(), cardMenu: (b) => toolHoldMenu(app, b, render, (id) => openToolView(app, id, render)) });
  // Веер инструментов: потянуть вкладку «Инструменты» вверх (ui/fan.js) — вместо быстрого доступа на главной (слово автора 12.12.2026)
  {
    const st = () => app.store.state.settings;
    const mod = (id) => (isPage(id) ? null : moduleById(id));
    const shown = () => toolsTab(st()).shown.filter((id) => (isPage(id) || mod(id)) && !TRAIN_IDS.includes(id)); // тренажёры — своя вкладка
    const first = () => { const out = quickList(st()).filter((id) => shown().includes(id)); for (const id of FAN_DEF) if (out.length < QUICK_MAX && shown().includes(id) && !out.includes(id)) out.push(id); return out.slice(0, QUICK_MAX).map((id) => ({ id })); };
    const more = () => { const f = first().map((x) => x.id); return shown().filter((id) => !f.includes(id)).slice(0, 8).map((id) => ({ id })); };
    const pageIcon = (id) => (TAB_ICONS[id] || '');
    bindFan(tabs, {
      sel: '.tab[data-tab="tools"]',
      ok: () => radialOn(st()) && !begBarOn(st()),
      holdHost: main, // удержание на главной — то же кольцо вокруг пальца
      holdMs: 520,
      holdOk: (e) => view.tab === 'home' && !view.song && !homeEditing() && !arrange.on() && !e.target.closest('button.stile3[data-song], .hsl [data-song], [data-open-tool], canvas, input, textarea, a, .hread, .brow'),
      // пока звучит звук или идёт запись, веер открывается вдвое дальше (защита от случайных касаний на занятии и на сцене, третий принцип)
      busy: () => !!(app.sounding && app.sounding()),
      openPx: () => openPxOf(st().fanSens, !!(app.sounding && app.sounding())),
      first, more, moreName: t('fan.more'),
      icon: (id) => (isPage(id) ? pageIcon(id) : mod(id).icon),
      name: (id) => (isPage(id) ? t('nav.' + id) : toolLabel(st(), mod(id))),
      color: (id) => (isPage(id) ? 'var(--tint)' : mod(id).color),
      onPick: (id) => { st().radialUsed = true; app.store.settingsChanged(); if (isPage(id)) go(id); else openToolView(app, id, render); },
      onMore: () => { st().radialUsed = true; go('tools'); },
    });
  }

  // Вкладки-модули («Библия» в церковном режиме, «Студия»): модуль на всё окно над вкладками; остаётся открытым,
  // пока выбрана вкладка
  let tabMod = null;
  const unmountBible = () => { if (tabMod) { tabMod.unmount(); tabMod = null; } main.classList.remove('wbible'); };
  // Экран чтения Библии (слово автора 13.12.2026): остальная навигация по плиткам исчезает, остаётся только полоса самой Библии.
  // html.tabfree прячет нижние вкладки (--tabh = 0: текст получает их место); выход — «назад» Android / кнопка «На главную» в полосе Библии
  const tabFree = (on) => document.documentElement.classList.toggle('tabfree', on);
  function renderTabModule(id) {
    if (tabMod && tabMod.id === id && main.contains(tabMod.host)) return;
    unmountBible();
    main.onclick = null;
    main.classList.add('wbible');
    main.innerHTML = '<div class="toolhost btab"></div>';
    const host = main.firstElementChild;
    tabMod = { id, host, ...mountModule(app, moduleById(id), host, 'full') };
    if (id === 'bible') host.addEventListener('click', (e) => { if (e.target.closest('[data-x="bexit"]')) { log('bible', 'выход из экрана чтения: кнопка «На главную»'); if (app.shellBack) app.shellBack(); } });
  }

  // «Минимал» без текста: рабочие экраны рисуются без слов (i18n: bareScope)
  const render = () => bareScope(renderNow);
  // окно компьютера сузили до телефонного или растянули обратно — вкладки и раскладка экрана меняются: перерисовать
  window.addEventListener('melete:desk', () => render());
  // Главная не тянется вниз (слово автора 13.12.2026): сверху нет «резинки»; если всё помещается на экране — страница вообще не прокручивается
  function lockHome() {
    const h = document.documentElement, on = view.tab === 'home' && !view.song;
    h.classList.toggle('home-nopull', on);
    if (!on) { h.classList.remove('home-fit'); return; }
    requestAnimationFrame(() => { h.classList.remove('home-fit'); const fit = view.tab === 'home' && h.scrollHeight <= innerHeight + 2; h.classList.toggle('home-fit', fit); });
  }
  window.addEventListener('resize', () => { if (view.tab === 'home') lockHome(); });
  function renderNow() {
    // первый запуск: до конца регистрации — только заставка (поздние перерисовки — файлы, синхронизация — не в счёт)
    if (root.classList.contains('starting')) return;
    leagueCheck(app);
    renderTabs();
    lockHome();
    deskShell.sync();
    // режим правки: «Готово» и подсказка над вкладками
    let ab = root.querySelector('.arrbar');
    if (arrange.on() && !ab) { root.insertAdjacentHTML('beforeend', arrange.barHTML()); } else if (!arrange.on() && ab) ab.remove();
    const tm = tabModuleOf(app.store.state.settings, view.tab);
    tabFree((tm === 'bible' || document.documentElement.classList.contains('nbdoc')) && !document.documentElement.classList.contains('desk')); // до замера: у скрытой полосы высота 0
    // на компьютере полоса — слева во всю высоту: снизу её нет (ui/desk.js)
    document.documentElement.style.setProperty('--tabh', (document.documentElement.classList.contains('desk') ? 0 : tabs.parentElement.offsetHeight) + 'px');
    main.classList.remove('wtools'); // «Инструменты» (tools.js) ставят его сами
    if (tm) { renderTabModule(tm); return; }
    unmountBible();
    if (view.tab === 'tools') { renderTools(app, main); return; }
    if (view.tab === 'train') { renderTrain(app, main); return; }
    main.onclick = null;
    if (view.tab === 'calendar') { main.innerHTML = calendarHTML(app, view.cal); bindCalendar(app, main, view.cal, render); coreHelp(app, 'calendar'); return; }
    if (view.tab === 'library') {
      const h = view.song && songHTML(app, view.song);
      if (!h) view.song = null;
      main.innerHTML = h || libraryHTML(app, view);
      if (!h) { lazyMore(main, view); railRendered(main); }
      // сегмент «Сет-листы» (телефон): окно сет-листов прямо в ленте, с входом в календарь, как у шторки
      if (!h && main.querySelector('[data-slinline]')) import('./setlists.js').then((m) => { const host = main.querySelector('[data-slinline]'); if (host && !host.childElementCount) m.mountSetlists(app, host, { cal: true, state: view.slS || (view.slS = { q: '', open: '' }) }); });
      coreHelp(app, 'songs');
    } else if (dpro() && !view.classic) { main.innerHTML = deskTodayHTML(app); }
    else { main.innerHTML = (dpro() ? '<button class="dclassic top" data-act="deskclassic">' + t('desk.centre') + '</button>' : '') + homeHTML(app); mountStones(app, main); mountHomeBeginner(app, main); if (!app.store.state.settings.toolsOnly) coreHelp(app, 'start'); }
  }

  // Новая вкладка или экран: содержимое поднимается, блоки — по очереди (styles/motion.css). Только при переходе,
  // не при каждой перерисовке
  let enterT = 0;
  function enter() {
    main.classList.remove('tab-enter');
    void main.offsetWidth;
    main.classList.add('tab-enter');
    clearTimeout(enterT);
    enterT = setTimeout(() => main.classList.remove('tab-enter'), 900);
    requestAnimationFrame(() => main.querySelectorAll('.big.num, .gring .num').forEach(countUp));
  }
  // крупные цифры (время недели, проценты) — набегают от нуля, как стрелка прибора
  function countUp(el) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const final = el.textContent, nums = [...final.matchAll(/\d+/g)].map((m) => +m[0]);
    if (!nums.some((n) => n > 0)) return;
    const t0 = performance.now(), T = 650;
    const step = (now) => {
      if (!el.isConnected) return;
      const k = Math.min(1, (now - t0) / T), e = 1 - Math.pow(1 - k, 3);
      let i = 0;
      el.textContent = k >= 1 ? final : final.replace(/\d+/g, () => String(Math.round(nums[i++] * e)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // Мини-полоса идущего занятия (29.11.2026): занятие свёрнуто, человек на другой вкладке — над вкладками полоса «Занятие · время»,
  // касание возвращает в занятие. Раз в секунду; на компьютере её заменяет рельса.
  // Одна полоса «Сейчас» (разбор экранов, 14.12.2026; как мини-плеер «Музыки» iOS): если при этом звучит запись из медиатеки,
  // отдельной полоски плеера над ней нет — справа в этой же полосе ▶/❚❚ записи, вторая строка называет запись (nowplaying.js: merged)
  const mini = document.createElement('div');
  mini.className = 'minibar'; mini.hidden = true; mini.setAttribute('role', 'group');
  mini.innerHTML = '<button class="mbmain" type="button"><span class="mbic"><svg viewBox="0 0 24 24"><path d="M8 21h8l-3-17h-2zM12 14l5-7"/></svg></span><span class="mbt"><b></b><span></span></span><i class="mbgo"><svg viewBox="0 0 24 24"><path d="M6 14l6-6 6 6"/></svg></i></button>' +
    '<button class="mbnp" type="button" hidden></button>';
  const mbnp = mini.querySelector('.mbnp');
  mini.querySelector('.mbmain').addEventListener('click', () => { if (app.session) app.session.open(); });
  mbnp.addEventListener('click', () => { if (app.nowPlaying && app.nowPlaying.cmd) app.nowPlaying.cmd({ a: 'play' }); setTimeout(miniTick, 80); });
  root.appendChild(mini);
  const NP_PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>', NP_PAUSE = '<svg viewBox="0 0 24 24"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>';
  const miniTick = () => {
    const a = app.active, show = !!(a && a.type !== 'tool' && app.session && !app.session.isOpen && !document.documentElement.classList.contains('desk') && app.sounding()); // ничего не звучит — занятие молча ждёт и ничего не показывает (02.12.2026)
    if (mini.hidden === show) mini.hidden = !show;
    document.documentElement.classList.toggle('hasmini', show);
    if (!show) return;
    const sg = a.songId ? app.store.songById(a.songId) : null, rec = app.nowPlaying && app.nowPlaying.merged ? app.nowPlaying.merged() : null;
    mini.querySelector('b').textContent = sg ? sg.title : t('ses.free');
    mini.querySelector('.mbt > span').textContent = t('mini.line', { time: fmtClock(elapsed(a)) }) + (rec ? ' · ♪ ' + rec.name : '');
    mini.querySelector('.mbmain').setAttribute('aria-label', t('mini.back'));
    if (mbnp.hidden === !!rec) mbnp.hidden = !rec;
    mini.classList.toggle('np', !!rec);
    if (rec) { const lbl = t(rec.playing ? 'np.pause' : 'np.play'); if (mbnp.getAttribute('aria-label') !== lbl) { mbnp.setAttribute('aria-label', lbl); mbnp.innerHTML = rec.playing ? NP_PAUSE : NP_PLAY; } }
  };
  setInterval(miniTick, 1000);
  miniTick();
  // открыть инструмент поверх (пульт с другого устройства — netctl.js)
  app.showTool = (id) => { if (panel.page) panel.close(); /* настройки поверх закрыть, иначе инструмент окажется под ними */ if (app.openTool) app.openTool(id); else openToolView(app, id, render); };
  tabSwipe = {
    ok: (tg) => !!tg.closest('#main') && !view.song && !homeEditing() && !document.documentElement.classList.contains('arrange') &&
      !PLAY_TABS.includes(tabModuleOf(app.store.state.settings, view.tab)) && !tg.closest('.btext, [data-noswipe]') && !tg.closest('.slist > button.stile3[data-song], .slist > .swbg'), // строки песен смахиваются сами (songswipe.js)
    step: (d) => {
      const L = tabsNow(), n = L[L.indexOf(view.tab) + d];
      if (!n || n === 'settings') return; // «Настройки» открываются нажатием, а не смахиванием: случайный свайп не должен открывать панель
      go(n);
      if (main.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) main.animate([{ transform: 'translateX(' + d * 28 + 'px)', opacity: 0.5 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
    },
  };
  function go(tab, song) {
    if (panel.page) panel.close();
    setHomeEdit(false); // правка главной заканчивается при уходе с неё
    if (tab === 'settings') { panel.open('week', 'root'); return; } // вкладка «Настройки»: «‹» — в корень настроек
    if (tab === 'stats') { panel.open('stats'); return; }
    // Вкладку можно открыть и убранную (ссылкой «Все песни» и т.п.) — она просто не подсвечена внизу
    const changed = view.tab !== tab || (view.song || null) !== (song || null);
    // календарь — не вкладка, но свой экран (строка на главной, «Сет-листы», уведомление о событии): раньше подменялся первой вкладкой
    view.tab = tabIds(app.store.state.settings).includes(tab) || tab === 'calendar' ? tab : firstTab();
    view.song = song || null;
    if (changed) { view.q = ''; view.searchOpen = false; } // поиск не висит после ухода со списка или из песни (слово автора 05.12.2026)
    render();
    window.scrollTo(0, 0);
    if (changed) enter();
    if (changed && view.tab === 'tools') fanHint();
  }
  // Подсказка о веере (разбор экранов, 14.12.2026): строка fan.hint была написана, но не показывалась. Один раз, на третьем заходе
  // в «Инструменты», если веером ещё не пользовались. Счётчик — на устройстве
  function fanHint() {
    const st = app.store.state.settings;
    if (st.fanHinted || st.radialUsed || !radialOn(st) || begBarOn(st) || st.uiStyle === 'mono') return;
    st.toolsVisits = (st.toolsVisits || 0) + 1;
    if (st.toolsVisits >= 3) { st.fanHinted = true; toast(t('fan.hint')); }
    app.store.settingsChanged();
  }

  // Предпросмотр масштаба в «Оформлении»: разметка главной и инструментов без обработчиков
  app.preview = {
    home: (el) => { el.innerHTML = homeHTML(app); mountStones(app, el); mountHomeBeginner(app, el); },
    tools: (el) => { renderTools(app, el); el.onclick = null; },
    tabs: () => tabs.innerHTML,
  };
  const panel = createPanel(app, () => render());
  app.openPanel = (page) => panel.open(page); // настройки из инструментов (нейросеть из студии)

  // песни, показанные в списке «Песни» сейчас (с учётом поиска и фильтров), в порядке показа — для выбора диапазоном и «Выбрать все»
  const shownIds = () => [...document.querySelectorAll('button.stile3[data-song]')].map((x) => x.dataset.song);
  // Действия, общие для экранов и панели. Возвращает true, если нажатие обработано
  function act(e) {
    // правка главной: нажатие на блок поднимает его (панель размера и «Убрать» — внизу)
    if (homeEditing()) { const hb = e.target.closest('.hblk'); if (hb && !e.target.closest('[data-hbe]')) { homeEditAct(app, 'sel:' + hb.dataset.hb); render(); return true; } }
    const b = e.target.closest('button,[data-song],[data-mat-i]');
    if (!b) return false;
    const d = b.dataset;
    // правка главной (блоки: меньше, больше, убрать, вернуть, готово)
    if (d.hbe) { if (homeEditAct(app, d.hbe)) render(); return true; }
    if (d.v && b.closest('[data-seg="lseg"]')) { view.lseg = d.v === 'sets' ? 'sets' : ''; view.sel = null; render(); main.scrollTop = 0; return true; } // «Песни | Сет-листы»
    if (homeEditing() && b.closest('.hblk')) return true; // в правке главной кнопки блоков (календарь, события, начать) не срабатывают
    if (routinesClick(app, e, render)) return true; // планы занятия на экране «Песни»
    if ((d.act === 'free' || d.act === 'begstart' || d.act === 'study') && panel.page && begBarOn(app.store.state.settings)) panel.close(); // нижняя панель новичка видна и над «Ещё»/«Неделей»
    if (d.tab) go(d.tab);
    else if (d.go) go(d.go);
    else if (d.act && d.act.startsWith('desk') && (d.act === 'deskclassic' ? ((view.classic = !view.classic), render(), true) : deskAct(app, d, render))) { /* центр управления и рабочая станция (deskhome.js) */ }
    else if (d.play) app.startSession('song', d.play);
    else if (d.song && view.sel instanceof Set) { pickClick(view, shownIds(), d.song, e.shiftKey); render(); } // выбор нескольких песен (Shift — диапазон)
    else if (d.song && isDesk() && (e.ctrlKey || e.metaKey) && view.tab === 'library' && !view.song) { view.sel = new Set([d.song]); view.selAnchor = d.song; render(); } // компьютер: Ctrl+клик начинает выбор
    else if (d.song) { if (isDesk() && view.tab === 'library' && !view.song && view.prev !== d.song) { view.prev = d.song; render(); } else { if (app.prefetch) app.prefetch.request([d.song], { reason: 'open', urgent: true }); if (isDesk()) go('library', d.song); else app.startSession('song', d.song); } } // телефон: нажатие — сразу практика (слово автора 01.12.2026), карточки-страницы нет; компьютер: касание — предпросмотр, второе — открыть; песня открыта — её файлы на компьютер вне очереди
    else if (d.dsk === 'open') go('library', d.sid);
    else if (d.act === 'selall') { const L = listSongs(view.arch ? app.store.archivedSongs() : app.store.activeSongs(), app.store.sessions(), ensureLib(app.store.state, t), view, getLang()).list; const on = L.length && L.every(({ s }) => view.sel.has(s.id)); L.forEach(({ s }) => { if (on) view.sel.delete(s.id); else view.sel.add(s.id); }); render(); }
    else if (d.act === 'dupsel') { // «Выбрать лишние»: в каждой группе остаётся песня, где больше занятий (при равенстве — старшая)
      const st2 = app.store.sessions(), nm = (x) => String(x || '').trim().toLowerCase(), g = new Map(), sel = new Set();
      app.store.songs().forEach((x) => { const k = nm(x.title) + '|' + nm(x.artist); if (!g.has(k)) g.set(k, []); g.get(k).push(x); });
      const used = (id) => st2.filter((r) => r.songId === id).length;
      g.forEach((arr) => { if (arr.length < 2) return; const keep = arr.slice().sort((a, b) => used(b.id) - used(a.id) || (a.createdAt || 0) - (b.createdAt || 0))[0]; arr.forEach((x) => { if (x !== keep) sel.add(x.id); }); });
      view.sel = sel; render();
    }
    else if (d.act === 'selmode') { view.sel = new Set(); view.selAnchor = ''; render(); }
    else if (d.act === 'selinv') { invertSel(view.sel, shownIds()); render(); }
    else if (d.act === 'selset') { if (view.sel && view.sel.size) import('./setlists.js').then((m) => m.addToSetlist(app, [...view.sel], () => { if (!view.sel || !view.sel.size) return; view.sel = null; render(); })); }
    else if (d.act === 'songfilter') import('./songs.js').then((m) => m.songFilterSheet(app, view, render));
    else if (d.act === 'setlists') import('./setlists.js').then((m) => m.setlistsSheet(app, { cal: true, onDone: render }));
    else if (d.act === 'keytempo') import('./keytempo.js').then((m) => m.keyTempoSheet(app, d.sid, (patch) => patchSong(app, d.sid, patch), render)); // страница песни: одна шторка тональности и темпа
    else if (d.act === 'songstage') import('../stage.js').then(async (S) => { // «На сцену» со страницы песни: песня — в рабочий сет-лист сцены, сцена открывается на ней
      const w = S.workEvent(app.store.state.settings), id = d.sid;
      if (!app.store.songById(id)) return;
      if (!w.songs.includes(id)) { w.songs.push(id); app.store.settingsChanged(); }
      const i = Math.max(0, S.setEntries(w, app.store.songById).findIndex((x) => x.id === id));
      (await import('./stage.js')).openStage(app, S.WORK, i);
    });
    else if (d.act === 'songsets') { const s0 = app.store.songById(d.sid); import('./setlists.js').then((m) => m.setlistsSheet(app, { q: s0 ? s0.title : '' })); }
    else if (d.act === 'seldone') { view.sel = null; render(); }
    else if (d.act === 'selsend') { if (view.sel && view.sel.size) shareSheet(app, { songIds: [...view.sel] }); }
    else if (d.act === 'selcat') { if (view.sel && view.sel.size) import('./songview.js').then((m) => m.selCatSheet(app, [...view.sel], () => { view.sel = null; render(); })); }
    else if (d.act === 'tagf') { view.tag = view.tag === d.c ? '' : d.c; view.genre = ''; view.dup = false; view.sel = null; render(); window.scrollTo(0, 0); } // чип тега; повторное касание — все
    else if (d.act === 'songsearch') { view.searchOpen = true; render(); const i = main.querySelector('[data-input="q"]'); if (i) i.focus(); }
    else if (d.act === 'songsearchx') { view.searchOpen = false; view.q = ''; render(); }
    else if (d.act === 'songview') import('./songview.js').then((m) => m.songViewSheet(app, view, render, { share: () => shareMenu(app) }));
    else if (d.act === 'selarch' || d.act === 'selunarch') {
      const ids = view.sel ? [...view.sel] : [], on = d.act === 'selarch', n = archiveSongs(app.store, ids, on);
      log('songs', (on ? 'в архив' : 'из архива') + ': ' + n + ' из ' + ids.length + ' (выбор в списке)');
      view.sel = null; if (n) toast(t(on ? 'songs.archived' : 'songs.unarchived', { n })); render();
    }
    else if (d.act === 'arch1' || d.act === 'unarch1') {
      const on = d.act === 'arch1', n = archiveSongs(app.store, [d.sid], on);
      log('songs', (on ? 'в архив' : 'из архива') + ': ' + n + ' (карточка песни)');
      if (n) { toast(t(on ? 'songs.archived' : 'songs.unarchived', { n })); if (on) view.song = null; } render();
    }
    else if (d.act === 'seldel') {
      const ids = view.sel ? [...view.sel] : [];
      if (ids.length) confirm(t('songs.selDelTitle', { n: ids.length }), t('songs.selDelText'), t('song.delYes')).then((ok) => { if (ok) { ids.forEach((id) => deleteSong(app.store, id)); view.sel = null; render(); } });
    }
    else if (d.matAdd) addMaterialSheet(app, d.matAdd);
    else if (d.medAdd || d.medI) { // аудио и видео песни: занятие с песней и медиатека (там «Загрузить файлы» и «Выбрать из медиатеки»)
      const box = e.target.closest('[data-meds]'), sid = d.medAdd || (box && box.dataset.meds) || '';
      if (sid) { if (!(app.active && app.active.songId === sid)) app.startSession('song', sid); if (app.session) app.session.openMaterial({ kind: 'audio', tool: 'audio', patch: {} }); }
    }
    else if (d.matI !== undefined) {
      // строка материала: занятие с песней и сразу этот материал в его инструменте
      const box = e.target.closest('[data-mats]'), sg = box ? app.store.songById(box.dataset.mats) : null;
      if (sg) { const m = songMaterials(app, sg)[+d.matI]; rememberMaterial(app, sg.id, m); app.startSession('song', sg.id); if (m && app.session) app.session.openMaterial(m); }
    }
    else if (d.edit) songForm(app, d.edit, (id) => go('library', id));
    else if (d.del) {
      const s = app.store.songById(d.del);
      confirm(t('song.delTitle', { title: s.title }), t('song.delText'), t('song.delYes')).then((ok) => { if (ok) { deleteSong(app.store, s.id); go('library'); } });
    }
    else if (d.act === 'panel') panel.open('root');
    else if (d.act === 'bible') go('bible'); // строка «Библия» на главной (церковный режим)
    else if (d.pp) panel.open(d.pp);
    else if (d.act === 'libman') libManager(app, render);
    else if (d.act === 'compare') import('./compare.js').then((m) => m.compareSheet(app, d.sid));
    else if (d.act === 'quickedit') quickEdit(app, render);
    else if (d.act === 'goal') goalSheet(app, render);
    else if (d.act === 'firsthide') { app.store.state.settings.firstHide = true; app.store.settingsChanged(); render(); }
    else if (d.act === 'goalsug') { setGoal(app.store.state.settings, d.song); app.store.settingsChanged(); render(); }
    // чтение дня: Библия — на нужной главе
    else if (d.act === 'bible') {
      if (d.key) { const [code, ch] = d.key.split('.'); app.bible.setPos({ code, ch: +ch, y: 0 }); }
      if (tabsNow().includes('bible')) { unmountBible(); go('bible'); } else openToolView(app, 'bible', render); // есть вкладка — в неё
    }
    else if (d.act === 'begmin') { app.store.state.settings.begMin = +d.v; app.store.settingsChanged(); render(); }
    else if (d.act === 'homeedit') { setHomeEdit(!homeEditing()); render(); }
    else if (d.act === 'homemore') homeMoreMenu(app, b, { edit: () => { setHomeEdit(true); render(); }, pomo: () => openToolView(app, 'timer', render) });
    else if (d.act === 'week') weekSheet(app);
    else if (d.act === 'pomo') openToolView(app, 'timer', render);
    else if (d.act === 'study') import('./study.js').then((m) => m.openStudy(app, d.k, openToolView, render));
    else if (d.act === 'lvlup' || d.act === 'lvlno') { // предложение повысить уровень: спрашиваем один раз на уровень
      const st = app.store.state.settings;
      if (d.act === 'lvlup') saveProfile(app.store, { ...st.profile, level: d.v });
      st.levelAsk = d.v; app.store.settingsChanged(); app.render && app.render();
    }
    else if (d.act === 'aichat') { if (app.ai && app.ai.ready()) import('./aichat.js').then((m) => m.openChat(app, { onSettings: () => panel.open('ai') })); else panel.open('ai'); } // лицо маскота: чат; нейросеть не подключена — её настройки
    else if (d.act === 'hwgo') import('./studentpage.js').then((m) => m.homeworkGo(app, d.k, go));
    else if (d.act === 'hw') import('./studentpage.js').then((m) => { if (m.homeworkDone(app, d.k)) render(); });
    else if (d.act === 'studyset') import('./study.js').then((m) => m.studySetSheet(app, render));
    else if (d.act === 'report') reportSheet(app);
    else if (d.act === 'idea') ideaSheet(app);
    else if (d.act === 'check') checkSheet(app);
    else if (d.act === 'diag') diagSheet(app);
    else if (d.act === 'legal') legalSheet(d.v);
    else if (d.act === 'streak') streakSheet(app);
    else if (d.act === 'unver') unverifiedSheet(app);
    else if (d.act === 'gem') gemSheet(app);
    else if (d.act === 'rank') gemSheet(app); // прежняя кнопка звания — теперь лига
    else if (d.act === 'name') nameSheet(!!app.store.state.settings.church);
    else if (d.cat !== undefined) { view.cat = d.cat; view.genre = ''; view.tag = ''; render(); }
    else if (d.fg !== undefined) { view.genre = view.genre === d.fg ? '' : d.fg; render(); }
    else if (d.ft !== undefined) { view.tag = view.tag === d.ft ? '' : d.ft; render(); }
    else if (d.fclear !== undefined) { view.genre = ''; view.tag = ''; render(); }
    else if (d.openTool && isPage(d.openTool)) go(d.openTool); // «Календарь», «Песни» значком — своя страница
    else if (d.openTool) openToolView(app, d.openTool, render, { solo: view.tab === 'train' && TRAIN_IDS.includes(d.openTool) }); // плитка «Тренажёров» уже выбрала отдел — без строки «Слух | Ритм | Вокал»
    else if (d.act === 'begstart') startBeg(app, true);
    else if (d.act === 'begnormal') import('../profile.js').then((m) => { if (m.switchLevel(app, 'amateur', modules.map((x) => x.id))) { toast(t('beg.nowNormal')); render(); } });
    else if (d.act === 'free') { if (begBarOn(app.store.state.settings)) startBeg(app, false); else app.startSession('free'); } // новичок: занятие по плану (время с главной)
    else if (d.act === 'stage') import('./stage.js').then((m) => m.stagePick(app));
    else if (d.act === 'addSong') songForm(app, null, (id) => go('library', id));
    else if (d.act === 'songadd') { // «+» в шапке «Песен» (телефон): новая песня или импорт; импорт — как и прежде, в церковном режиме
      const added = () => go('library'), items = [{ icon: SM.plus, label: t('songs.new'), run: () => songForm(app, null, (id) => go('library', id)) }];
      if (app.store.state.settings.church) {
        items.push({ icon: SM.wifi, label: t('songs.fromHolyrics'), run: () => import('./holyrics.js').then((m) => m.holyricsSheet(app, added)) });
        if (folderAvailable()) items.push({ icon: SM.folder, label: t('songs.fromFolder'), run: () => import('./songsource.js').then((m) => m.sourceSheet(app, added)) });
        items.push({ icon: SM.file, label: t('songs.fromFile'), run: () => songImport(app, added) });
      }
      if (items.length === 1) items[0].run(); else holdMenu(b, items, t('songs.add'));
    }
    // команда: отправить песню или выбрать песни; принять файл .melete
    else if (d.act === 'share') { if (d.sid) shareSheet(app, { songIds: [d.sid] }); else shareMenu(app); }
    else if (d.act === 'songImport') songImportMenu(app, () => go('library'));
    else if (d.act === 'demoDel') {
      removeDemo(app).then(() => { render(); toast(t('demo.removed')); }); // одним нажатием: занятия по демо-песням остаются в статистике
    }
    else if (d.act === 'demoAdd') { toast(t('demo.adding')); addDemo(app, t).then(() => { render(); toast(t('demo.added')); }); }
    else if (calAct(app, b, view.tab === 'calendar' ? view.cal : null, render)) { /* календарь и строки событий */ }
    else return false;
    return true;
  }

  // Инструменты (быстрый доступ на главной, вкладка «Инструменты») и блоки главной переставляются, как значки на
  // главном экране телефона: удержать — поднять, перенести, отпустить. Удержание без движения — меню
  dragSort(root, '[data-open-tool]', 'data-open-tool', {
    skip: (e) => !!e.target.closest('.tgrid, .mrib'), // вкладка «Инструменты» — перенос на ленту (ui/ribbon.js)
    onStill: (b) => toolHoldMenu(app, b, render, (id) => openToolView(app, id, render)),
    onDrop: (ids, el) => {
      const st = app.store.state.settings;
      if (el.closest('.mall')) st.monoGrid = ids; // «Минимал»: все значки на главной
      else if (el.closest('.tgrid')) { const T = toolsTab(st); T.order = [...ids, ...T.order.filter((x) => !ids.includes(x))]; setToolsTab(st, T); }
      else { const full = (st.quick || QUICK_DEF).slice(); st.quick = [...ids, ...full.filter((x) => !ids.includes(x))]; }
      app.store.settingsChanged(); render();
    },
  });
  // блоки главной (мимо инструментов и вращаемых камней)
  dragSort(root, '[data-hb]', 'data-hb', {
    skip: (e) => !!e.target.closest('[data-open-tool], canvas'),
    only: () => homeEditing(), // перестановка блоков — только в правке (карандаш); удержание на главной теперь открывает кольцо инструментов (слово автора 13.12.2026)
    onDrop: (ids) => { const st = app.store.state.settings, L = homeLayout(st); L.order = [...ids, ...L.order.filter((k) => !ids.includes(k))]; setHomeLayout(st, L); app.store.settingsChanged(); render(); },
  });
  // Песня в списке: удержание — одно меню, как в iOS 13 (14.12.2026; раньше телефон сразу открывал форму правки, а выбор прятался в «Ещё»):
  // «Открыть страницу», «Изменить», «В сет-лист», «Выбрать несколько», «Поделиться», «В архив», «Удалить»; касание — по-прежнему занятие
  // два действия — общие для меню удержания и смахивания строки (songswipe.js): «В сет-лист» и «Удалить» (с подтверждением)
  const songToSet = (id) => import('./setlists.js').then((m) => m.addToSetlist(app, [id], () => render()));
  const songDel = (id) => { const s = app.store.songById(id); if (s) confirm(t('song.delTitle', { title: s.title }), t('song.delText'), t('song.delYes')).then((ok) => { if (ok) { deleteSong(app.store, id); render(); } }); };
  // смахивание строки (телефон, 14.12.2026): вправо — «В сет-лист», влево — красная «Удалить»; меню удержания остаётся
  const swipeRows = () => view.tab === 'library' && !view.song && !isDesk() && !(view.sel instanceof Set) && !homeEditing() && !arrange.on();
  bindSongSwipes(main, { on: swipeRows, toSet: songToSet, del: songDel });
  onHold(root, 'button.stile3[data-song], .hsl button[data-song]', (b) => { // и строки «Продолжить» на главной — то же меню
    const id = b.dataset.song, s = app.store.songById(id);
    if (!s) return;
    const items = [
      { icon: SM.page, label: t('songs.openPage'), run: () => go('library', id) },
      ...(isDesk() ? [{ icon: SM.play, label: t('song.play'), run: () => app.startSession('song', id) }] : []),
      { icon: SM.edit, label: t('song.edit'), run: () => songForm(app, id, () => render()) },
      { icon: SM.plus, label: t('songs.toSet'), run: () => songToSet(id) },
      { icon: SM.pick, label: t('songs.sel'), run: () => { view.sel = new Set([id]); render(); } },
      { icon: SM.share, label: t('share.title'), run: () => shareSheet(app, { songIds: [id] }) },
      { icon: SM.box, label: t(s.archived ? 'songs.unarch' : 'songs.toArch'), run: () => { const on = !s.archived, n = archiveSongs(app.store, [id], on); log('songs', (on ? 'в архив' : 'из архива') + ': ' + n + ' (удержание в списке)'); if (n) toast(t(on ? 'songs.archived' : 'songs.unarchived', { n })); render(); } },
      { icon: SM.del, label: t('song.delete'), danger: true, run: () => songDel(id) },
    ];
    holdMenu(b, items, s.title);
  });
  // Карточка песни: удержание плитки текста или инфо — правка на месте (✓ сохранить, ✕ отмена)
  onHold(root, '[data-edtext], [data-edinfo]', (el) => {
    if (el.dataset.edtext) editTextInline(app, el, el.dataset.edtext, render);
    else editInfoInline(app, el, el.dataset.edinfo, render);
  });
  // Правка главной: ручка внизу блока — тянуть вниз/вверх, блок растёт и уменьшается под пальцем (zoom), соседи перестраиваются сразу;
  // значение пишется на отпускании. Событие забираем в capture-фазе: щипок и прочие жесты экрана его не видят
  root.addEventListener('pointerdown', (e) => {
    if (!homeEditing() || e.button > 0) return;
    const g = e.target.closest && e.target.closest('.hbgrip');
    if (!g) return;
    e.preventDefault(); e.stopPropagation();
    const blk = g.closest('.hblk'), id = blk.dataset.hb, h0 = blk.getBoundingClientRect().height, y0 = e.clientY, z0 = homeZoomOf(app, id);
    let z = z0;
    try { g.setPointerCapture(e.pointerId); } catch { /* без захвата — события идут по окну */ }
    const move = (ev) => {
      z = Math.min(1.4, Math.max(0.7, z0 * Math.max(0.2, (h0 + (ev.clientY - y0)) / h0)));
      blk.style.zoom = z; blk.style.setProperty('--hz', z);
    };
    const end = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', end); g.removeEventListener('pointercancel', end); homeSetZoom(app, id, z); render(); };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  }, true);
  // Правка главной: щипок двумя пальцами по блоку — больше (развести) или меньше (свести)
  const pinch = new Map();
  let pinchBase = 0, pinchId = null;
  const pdist = () => { const [a, b] = [...pinch.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  root.addEventListener('pointerdown', (e) => {
    if (!homeEditing()) return;
    const blk = e.target.closest('[data-hb]');
    if (!blk) return;
    pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.size === 2) { pinchBase = pdist(); pinchId = blk.dataset.hb; }
  });
  root.addEventListener('pointermove', (e) => {
    if (!pinch.has(e.pointerId)) return;
    pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.size !== 2 || !pinchBase || !pinchId) return;
    const r = pdist() / pinchBase;
    if (r > 1.3 || r < 0.77) { homeEditAct(app, (r > 1 ? 'bigger:' : 'smaller:') + pinchId); pinchBase = pdist(); render(); }
  });
  const pend = (e) => { pinch.delete(e.pointerId); if (pinch.size < 2) { pinchBase = 0; pinchId = null; } };
  root.addEventListener('pointerup', pend);
  root.addEventListener('pointercancel', pend);
  // Вкладка «Инструменты» обрабатывает свои карточки сама
  root.addEventListener('click', (e) => {
    if (tabMod && tabMod.id === 'notebook' && e.target.closest('.btab')) return; // «Блокнот» — вкладка-модуль со своими data-атрибутами (song, tab, go…): общие обработчики экранов их не трогают
    if (!e.target.closest('[data-open-tool]') || view.tab !== 'tools') act(e);
  });
  // Переходы с главного экрана Ἐλάχιστον (bridge.js): занятие — идущее или сразу свободная практика; Библия — на чтении дня
  app.route = (r) => {
    if (r === 'free' || r === 'session') { if (app.active) app.session.open(); else app.startSession('free'); return true; }
    if (r === 'update') { // касание уведомления «Новая версия скачана»: установка сразу
      if (app.updater && app.updater.tap) app.updater.tap().then((x) => { if (x === 'allow') toast(t('upd.allow')); });
      return true;
    }
    if (r === 'bible' && app.store.state.settings.church) {
      const rd = readingFor(app.store.state.settings.bible, Date.now());
      if (rd && rd.keys[0]) { const [code, ch] = rd.keys[0].split('.'); app.bible.setPos({ code, ch: +ch, y: 0 }); }
      if (tabsNow().includes('bible')) { unmountBible(); go('bible'); } else openToolView(app, 'bible', render);
      return true;
    }
    return false;
  };
  root.addEventListener('input', (e) => {
    const k = e.target.dataset && e.target.dataset.input;
    if (!k) return;
    if (k === 'flt') { // фильтр песен: c:<категория> / g:<жанр> / t:<тег>
      const v = e.target.value;
      view.dup = v === 'x:dup'; view.arch = v === 'x:arch'; view.sel = null;
      view.genre = v.startsWith('g:') ? v.slice(2) : ''; view.tag = v.startsWith('t:') ? v.slice(2) : '';
      render(); return;
    }
    view[k] = e.target.value;
    if (k === 'q') {
      // поиск: список перерисовывается не на каждую букву, а через паузу (слабые устройства: 2000 песен — по 0,4 с на знак); значение уже в view.q
      clearTimeout(qTimer);
      qTimer = setTimeout(() => {
        const cur = main.querySelector('[data-input="q"]'), pos = cur ? cur.selectionStart : 0, had = cur && document.activeElement === cur;
        render();
        const s = main.querySelector('[data-input="q"]');
        if (s && had) { s.focus(); try { s.setSelectionRange(pos, pos); } catch { /* ignore */ } }
      }, Q_DELAY);
    } else render();
  });

  // «Назад» внутри вкладок: со страницы песни — к списку, с другой вкладки — на первую; false — уже на первой
  app.shellBack = () => {
    if (view.sel instanceof Set) { view.sel = null; render(); return true; } // выбор песен: «назад» снимает выделение
    if (view.tab === 'library' && view.song) { go('library'); return true; }
    const first = firstTab();
    if (view.tab !== first) { go(first); return true; }
    return false;
  };
  app.go = go;
  app.shellState = () => ({ tab: view.tab, panel: panel.page || '' }); // для верхней полосы компьютера (deskshell.js)
  app.deskStart = () => { if (!dpro() || view.classic || view.tab !== 'home') return false; deskAct(app, { act: 'deskstart' }, render); return true; }; // Пробел на «Сегодня»
  initSongsDeskKeys({ app, view, go, render, edit: (id) => songForm(app, id, (nid) => go('library', nid)) });
  app.homeEditDone = () => { if (!homeEditing()) return false; setHomeEdit(false); render(); return true; };
  app.render = render;
  // урок пройден — «Добавить на главную?» (учёба: часы в неделю)
  app.studyOffer = (id) => import('./study.js').then((m) => m.studyOffer(app, id, () => render()));
  app.shellAct = act;
  // Первый запуск (профиля ещё нет): главная не показывается вовсе — заставка, затем язык, соглашение и регистрация;
  // главная появляется только после регистрации
  if (!app.store.state.settings.profile) {
    root.classList.add('starting');
    main.innerHTML = '<div class="splash" aria-hidden="true">' + logoHTML() + '</div>';
    langGate(app, () => onboarding(app, () => { root.classList.remove('starting'); render(); enter(); }));
    return { render, go, panel };
  }
  render();
  enter(); // первый экран тоже появляется плавно
  // перезапуск из настроек (язык, вид) — обратно на ту же страницу настроек
  const reopened = panel.reopen();
  // соглашение — в настройках («О Melete»); новая редакция у прежнего пользователя — одно окно «Соглашение обновлено»
  // (panel.js: tosNotice); имя спрашивает session.js после первого занятия
  void reopened;
  setTimeout(() => tosNotice(app), 600);
  return { render, go, panel };
}
