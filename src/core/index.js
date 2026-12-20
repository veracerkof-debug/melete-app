// Ядро: песни, сессии, статистика, цели, ударный режим, хранение.
import { watchCorner } from './corner.js';
import { initTama } from '../ui/tama.js';
import { webIcon, iconOf, setAppIcon, ICON_BY_MASCOT } from './appicon.js';
import { Capacitor } from '@capacitor/core';
import { t, initI18n, getLang, CORE_DICTS, loadAllLangs } from '../i18n/index.js';
import { modules } from '../modules/index.js';
import { createStore } from './store.js';
import { migrate, STEPS } from './migrate.js';
import { createProjStore } from './projstore.js';
import { loadActive, saveActive, recoverToolView, addBpmTime } from './session.js';
import { loadDevice, saveDevice, onDeviceWriteFail } from './device.js';
import { createAudio } from '../audio/index.js';
import { ensureLib } from './library.js';
import { applyTheme, mascotOf, dropMono } from './settings.js';
import { registerTools } from './palettes.js';
import { dropTestMode } from './cleanup.js';
import { removeDemoFiles, cleanDemoCopies } from './demo.js';
import { createShell } from './screens/shell.js';
import { initBack } from './back.js';
import { createSessionScreen } from './screens/session.js';
import { createMixerDrawer } from './screens/mixer.js';
import { createShared } from './modules.js';
import { createPomodoro, pomoDefaults, POMO_LIMITS } from './pomodoro.js';
import { pause as pauseActive, resume as resumeActive, awayStart, awayEnd, countsWhileHidden } from './session.js';
import { createStopwatch } from './stopwatch.js';
import { createActivity } from './activity.js';
import { initMicBusy } from './micbusy.js';
import { initNoSound } from './nosound.js';
import { createPulse } from './pulse.js';
import { initBackground } from './background.js';
import { initPlayer } from './player.js';
import { initNowPlaying } from './nowplaying.js';
import { initGuard } from './guard.js';
import { initDisplay } from './display.js';
import { initDrop } from './drop.js';
import { initWebMemory } from './webmemory.js';
import { initScreenOn } from './screenon.js';
import { createClock } from './clock.js';
import { clockNotice } from './screens/clock.js';
import { BUSES } from '../audio/mixer.js';
import { toast, confirm, agree } from '../ui/index.js';
import { startEdgeFade } from '../ui/edgefade.js';
import { initBridge } from './bridge.js';
import { initNotifyTap } from './notifytap.js';
import { startLog, log } from './log.js';
import { createDevMode } from './devmode.js';
import { startDiag, provide as dProvide, count as dCount, gauge as dGauge, time as dTime, event as dEvent } from './diag.js';
import { createBible, readingFor } from './reading.js';
import { refText } from './bible.js';
import { APP_VERSION } from './report.js';
import { crashOffer } from './screens/report.js';
import { bindVerses } from './screens/verses.js';
import { createFiles } from './files.js';
import { initVolumeGesture } from './volgesture.js';
import { createRecorder } from './recorder.js';
import { createJobs } from './jobs.js';
import { packsReady } from './packs.js';
import { packsApi } from './screens/packs.js';
import { createAutoStems } from './autostems.js';
import { createMidi } from './midi.js';
import { createSyncServer, createSyncClient, pcOf, devsOf } from './sync.js';
import { createPrefetch } from './prefetch.js';
import { installRemotePlayer } from './remoteplayer.js';
import { createDriveClient } from './gdrive.js';
import { SHOWCASE } from './platform.js';
import { createGuestServer } from './guest.js';
import { isDesktop } from './desktop.js';
import { reschedule, remindSig, rescheduleEvents, rescheduleBible, rescheduleBibleNotes, notifyNow } from './reminders.js';
import { planNotes, normStatus } from './readnorm.js';
import { createAi } from './ai/index.js';
import { createTogether } from './together/index.js';
import { ensureCal, eventReminders, liveEvents, kindOf } from './calendar.js';
import { remindText, remindCtx } from './remindtexts.js';
import { initShareIn } from './screens/share.js';
import { initFolder } from './foldersync.js';
import { initLocalSend } from './localsend.js';
import { initDesktop } from './desktop.js';
import { createUpdater } from './update.js';
import { createSnapshots } from './snapshots.js';
import { applyVariants, DEV } from './variants.js';
import { extendOutput } from './outputstub.js'; // дополнения над output.js для шторки «Вывод»
import { createOutput, linkTransport } from './output.js';
import { linkNow, acceptedLinks, subscribeLink, openLink, linkCanOpen } from './linkhub.js';
import { mountUpdateBar } from './screens/update.js';
import { createDeskBg } from './deskbg.js';

export function boot(root) {
  try { watchCorner(); } catch { /* углы не критичны */ } // радиус скругления углов экрана → --cr, --cp (corner.js)
  // журнал — первым: ошибки запуска тоже попадут в него
  try { startEdgeFade(); } catch { /* не страшно */ }
  startLog(APP_VERSION + ' · ' + (navigator.userAgent.match(/Android [\d.]+|Chrome\/[\d.]+/g) || []).join(' · '));
  startDiag(); // диагностика (diag.js): приложение само считает, как работает — экран «Диагностика»
  // Часы устройства: пока сбиты, новые записи о занятиях не подтверждаются
  let clock = null;
  // коды и проверка создателем убраны: если проверка шла — настоящие данные возвращаются из копии (до чтения данных)
  const { restored } = dropTestMode();
  // Запись в хранилище не прошла (нет места) — в журнал и сообщение не чаще раза в минуту: потеря не бывает молчаливой
  let writeFailAt = 0;
  const writeFail = (where) => (e) => {
    const n = Date.now(); if (n - writeFailAt < 60000) return; writeFailAt = n;
    try { log('store', 'запись не прошла (' + where + '): ' + (e && (e.name || e.message)), 'e'); } catch { /* */ }
    // «Освободить место» — медиатека, крупные файлы сверху
    setTimeout(() => { try { toast(t('data.noSpace'), { action: t('data.free'), onAction: () => { device.audio = { ...(device.audio || {}), sortOnce: 'size' }; import('./screens/tools.js').then((m) => m.openToolView(app, 'audio')); } }); } catch { /* */ } }, 0);
  };
  onDeviceWriteFail(writeFail('настройки'));
  // Шаги формата данных (migrate.js) — при запуске, после копии и синхронизации; проекты студии — в своей базе
  // (projstore.js), пишется только изменённый проект
  const store = createStore({
    clockBad: () => !!(clock && clock.bad), onWriteFail: writeFail('данные'),
    migrate: (s) => migrate(s, STEPS, (m, lv) => log('data', m, lv)),
    side: createProjStore(), onLog: (m, lv) => log('data', m, lv),
  });
  // Язык из настроек (выбран в «Оформлении»), иначе — язык системы
  const st0 = store.state.settings;
  dropMono(st0);
  initI18n(st0.uiStyle === 'mono' && st0.monoLang !== false ? 'el' : st0.lang);
  ensureLib(store.state, t);
  registerTools(modules); // цвет инструментов — от палитры
  applyTheme(store.state.settings);
  recoverToolView(store);
  let active = loadActive();
  let activity = { hiddenAt: null, heard: 0 };
  const device = loadDevice();
  // Способ регулировки темпа в прототипе хранился в общих настройках — теперь в настройках модуля
  device.metro ??= { adj: store.state.settings.metroAdj || 'wheel' };
  // Гамма в прототипе хранилась отдельно (tools.scale) — теперь в настройках теории
  device.theory.scale ??= device.scale || { pc: 9, type: 'minor' };
  // Помодоро: настройки прототипа (tools.pomo) и вид (tools.ui.pomo) — в настройки модуля timer
  device.timer ??= { ...pomoDefaults(), ...device.pomo, style: device.ui?.pomo === 'flip' ? 'flip' : 'ring' };
  // Недостающие длительности (старые или неполные настройки) — по умолчанию, иначе часы показывают NaN
  device.timer = { ...pomoDefaults(), ...device.timer };
  // испорченные числа — к умолчаниям и в пределы (иначе NaN:NaN на экране)
  Object.entries(POMO_LIMITS).forEach(([k, [lo, hi]]) => { const v = +device.timer[k]; device.timer[k] = Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : pomoDefaults()[k]; });
  device.notes ??= { ...device.tab };
  device.audio ??= { last: device.lastAudio || {}, style: device.ui?.audio === 'vinyl' ? 'vinyl' : 'wave' };

  // Режим устройства (devmode.js) — до звука: на слабом устройстве микшер создаётся уже в экономном режиме
  const devmode = createDevMode(device, { log, save: () => saveDevice(device) });
  // Звук создаётся сразу, но AudioContext — только на первом жесте пользователя
  const audio = createAudio({
    device,
    metroCfg: store.state.settings.metro,
    save: () => saveDevice(device),
    onTempo: (bpm, sec) => {
      if (!active || active.pausedAt || active.awaySince) return;
      addBpmTime(active, bpm, sec);
      saveActive(active);
    },
    onBpmChange: () => store.persist(),
    // Копия настроек песни сохраняется в песню при завершении сессии; общие — сразу
    saveMetro: (cfg) => { if (cfg === store.state.settings.metro) store.persist(); },
  });
  addEventListener('pointerdown', () => audio.unlock(), { once: true, capture: true });

  // Помодоро идёт в фоне; перерыв ставит сессию на паузу (прототип: sessPause)
  const pomoSubs = new Set();
  const pomodoro = createPomodoro(device.timer, {
    onEnd: (phase) => { audio.chime(); toast(t(phase === 'work' ? 'pomo.breakOver' : 'pomo.breakTime')); },
    pauseSession: (on) => {
      if (!active || !device.timer.pauseSession) return;
      if (on && !active.pausedAt) { audio.metro.flush(); pauseActive(active); active.pomoPaused = true; saveActive(active); }
      // время паузы на темп не засчитываем: сначала сбросить отсчёт, потом снять паузу
      else if (!on && active.pomoPaused && active.pausedAt) { audio.metro.flush(); resumeActive(active); saveActive(active); }
    },
    onChange: () => pomoSubs.forEach((fn) => fn()),
  });
  pomodoro.subscribe = (fn) => { pomoSubs.add(fn); return () => pomoSubs.delete(fn); };
  setInterval(() => pomodoro.tick(), 500);

  // Секундомер «сколько я играю» — в ядре: идёт и при закрытом окне, переживает перезагрузку
  device.watch ??= {};
  const watchSubs = new Set();
  const stopwatch = createStopwatch(device.watch, { onChange: () => { saveDevice(device); watchSubs.forEach((fn) => fn()); } });
  stopwatch.subscribe = (fn) => { watchSubs.add(fn); return () => watchSubs.delete(fn); };

  // Звучит ли приложение (метроном, пианино, пэды, медиа, теория) с ненулевой громкостью в микшере.
  // В обычном режиме учёта время при погасшем экране или в фоне идёт только тогда: помодоро и секундомер без звука
  // не считаются — в фоне без звука никто не занимается
  // звучит ли приложение (игра продлевает учёт); воспроизведение своей MIDI-записи игрой не считается
  let midiRef = null;
  const soundingAudio = () => !(midiRef && midiRef.playing) && BUSES.some((b) => audio.mixer.isActive(b) && audio.mixer.value(b) > 0);

  // Экран погас или вкладка скрыта: по режиму учёта сессии время «вдали» засчитывается или нет.
  // Если звук затих, пока приложение было в фоне, — «вдали» с момента, когда звук слышали последний раз
  const awayCheck = () => {
    if (!active || active.pausedAt) return;
    const counts = document.visibilityState === 'visible' || countsWhileHidden(active.mode, soundingAudio());
    const now = Date.now(), at = Math.min(now, Math.max(activity.hiddenAt || now, activity.heard || 0));
    if (!counts && !active.awaySince) { audio.metro.flush(); awayStart(active, at); saveActive(active); }
    else if (counts && active.awaySince) { audio.metro.flush(); awayEnd(active); saveActive(active); }
  };
  document.addEventListener('visibilitychange', () => awayCheck());
  // Всё, что меняли в инструментах (пресеты, звуки, ручки), — на диск при уходе в фон и закрытии, даже если модуль
  // правил настройки напрямую и сам не сохранил (решение автора 28.10.2026: вернулся через неделю — всё как было)
  const persistAll = () => { try { audio.metro.flush(); } catch (e) { log('store', 'настройки метронома не сброшены на диск — ' + (e && (e.name || e.message) || e), 'w'); } saveDevice(device, undefined, { soft: true }); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') persistAll(); });
  addEventListener('pagehide', persistAll);
  setInterval(awayCheck, 15000);
  // после перезагрузки: «вдали», начатое при закрытии страницы, заканчивается сразу
  setTimeout(awayCheck, 0);

  // прочие ошибки базы файлов — в журнал (раз в минуту на действие): иначе молча теряются разбор записи и удаления
  const filesErrAt = {};
  const files = createFiles({ onWriteFail: writeFail('файлы'), onError: (op, e, rec) => {
    const n = Date.now(); if (n - (filesErrAt[op] || 0) < 60000) return; filesErrAt[op] = n;
    try { log('files', 'база файлов: ' + op + (rec && rec.id ? ' ' + rec.id : '') + ' не прошло — ' + (e && (e.name || e.message) || e), 'e'); } catch { /* */ }
  } });

  // Перед первой загрузкой файла — предупреждение о правах (прототип: uploadGuard)
  async function confirmUpload() {
    // 2 — согласие с ответственностью (галочка, 05.11.2026); прежнее «Понятно» (1) спрашивается один раз заново
    if (store.state.settings.upOk >= 2) return true;
    await agree(t('upload.title'), t('upload.text'), t('upload.agree'), t('upload.ok'));
    store.state.settings.upOk = 2;
    store.settingsChanged();
    return true;
  }

  // Выход звука (Android): Bluetooth — буфер побольше (context.js: setOutKind). Подключили, когда звук уже создан, —
  // буфер прежний: сказать один раз, что поможет перезапуск
  if (Capacitor.isNativePlatform()) {
    let told = false;
    import('../audio/voiceengine.js').then(async (V) => {
      const C = await import('../audio/context.js'), eng = V.engine();
      const check = async () => {
        let outs = [];
        try { outs = (await eng.devices()).outputs || []; } catch { return; }
        const bt = outs.some((o) => V.devKind(o) === 'bt'), wired = outs.some((o) => V.devKind(o) === 'wired');
        C.setOutKind(bt ? 'bt' : wired ? 'wired' : 'phone'); // wired — своя задержка пения (audio/latency.js); буфер — как у телефона
        const made = C.ctxOutKind();
        if (bt && made && made !== 'bt' && !told) { told = true; log('audio', 'Bluetooth подключён после запуска звука: буфер малый — нужен перезапуск', 'w');
          // кнопка «Перезапустить»: идёт запись — не перезапускать (запись не теряется), только сказать; звук после перезапуска начнётся заново
          toast(t('snd.btRestart'), { action: t('snd.btRestartBtn'), onAction: async () => {
            const M = await import('../audio/micowner.js');
            if (M.recording()) { log('audio', 'перезапуск звука отложен: идёт запись', 'w'); toast(t('snd.btRestartBusy')); return; }
            log('audio', 'перезапуск приложения по кнопке — Bluetooth подключён после запуска звука');
            try { store.persist(); } catch { /* данные уже сохранены при правках */ }
            setTimeout(() => location.reload(), 300);
          } }); }
        else if (made === null) log('audio', 'выход: ' + (bt ? 'Bluetooth — буфер 100 мс' : 'телефон'));
      };
      check();
      eng.on('devices', check);
    }).catch(() => {});
  } else import('../audio/context.js').then((C) => C.outUnknown());
  audio.onLoadLog = (m) => { log('audio', m, 'w'); if (/ужатие \d/.test(m) && /меньше/.test(m)) dCount('audio.squeeze'); };
  // нагрузка звука — в диагностику: средняя, секунды выше 70 и 90 %, доля пропусков; перегрузка — событие с обстановкой
  audio.onLoadSample = (st, m) => {
    dGauge('audio.load', m.load);
    if (m.load >= 0.7) dCount('audio.s70');
    if (m.load >= 0.9) dCount('audio.s90');
    if (m.underrun != null) dGauge('audio.underrun', m.underrun);
    if (st.over === 2) dEvent('overload', { load: Math.round(m.load * 100) });
  };
  const app = {
    store, device, devmode, audio, modules, pomodoro, stopwatch, sounding: soundingAudio, soundingAudio, files, confirmUpload,
    shared: createShared(),
    rec: null, // запись в инструментах (recorder.js) — ниже, когда app уже есть
    saveDevice: () => saveDevice(device),
    saveDeviceSoft: () => saveDevice(device, undefined, { soft: true }), // страховка: внешнюю запись не затирает
    get active() { return active; },
    set active(a) { active = a; saveActive(a); },
  };
  // вывод на другое устройство (DEV; docs/link.md): цели по категориям, умолчание — всё у себя
  app.output = createOutput({ device, audio, save: () => saveDevice(device), enabled: DEV });
  app.rec = createRecorder(app, { onDiskFail: () => toast(t('rec.diskFail')), onRouteFail: () => toast(t('rec.builtinMic')) });
  // запись, оборванная сбоем или выгрузкой приложения, — склеить из кусков на диске и вернуть в медиатеку
  setTimeout(() => app.rec.recover().then((l) => l.forEach((r) => toast(t('rec.recoveredToast', { name: r.name })))).catch((e) => log('rec', 'восстановление оборванных записей при запуске не прошло — ' + (e && (e.name || e.message) || e), 'e')), 2500);
  app.jobs = createJobs(files); // долгие обработки записей: дорожки, ноты (jobs.js)
  app.packs = packsApi; packsReady(); // пакеты моделей: что скачано (packs.js)
  app.auto = createAutoStems(app); // дорожки и тональность с темпом — сами, в тишине (autostems.js)
  app.midi = midiRef = createMidi(app);
  app.midi.input.resume();
  // ↑ ↓ на клавиатуре компьютера — октава: короткая подсказка, какой ноте отвечает Z
  app.midi.qwerty.onBase = (b) => { toast(t('qw.octave', { n: 'C' + (Math.floor(b / 12) - 1) })); window.dispatchEvent(new Event('melete:qwerty')); };
  // напоминания о практике: расписание на неделю — при запуске, смене настроек и после занятий (с задержкой)
  let remT = 0;
  // пересчёт — только если расписание или тексты изменились (remindSig); не прошёл (0 запланировано при непустом плане) — подпись сбрасывается
  let remSig = '';
  const remSync = () => {
    clearTimeout(remT);
    remT = setTimeout(() => {
      let sig = '', empty = true;
      try { const ps = remindSig(store.state); empty = ps === '[]'; sig = ps + '|' + JSON.stringify(remindCtx(store.state.settings)); } catch { sig = ''; }
      if (sig && sig === remSig) return;
      remSig = sig;
      reschedule(store.state, (x) => remindText(x, remindCtx(store.state.settings))).then((n) => { if (!n && !empty) remSig = ''; }).catch(() => { remSig = ''; });
    }, 1500);
  };
  store.subscribe(remSync);
  remSync();
  // напоминания о событиях календаря (у события — «Напомнить»): ближайшие две недели, пересчёт при изменениях
  let evT = 0, evSig = '';
  const evSync = () => {
    clearTimeout(evT);
    evT = setTimeout(() => {
      const c = ensureCal(store.state, t), lang = getLang() === 'uz' ? 'uz-Latn' : getLang();
      const list = eventReminders(liveEvents(store.state), Date.now()).map(({ ts, ev, start }) => {
        const m = +ev.remind || 0, hm = new Date(start).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
        const lead = ev.allDay || m >= 1440 ? t(m >= 1440 ? 'cal.rem.tomorrow' : 'cal.rem.today') : !m ? t('cal.rem.now') : m < 60 ? t('cal.rem.inMin', { n: m }) : t('cal.rem.inH', { n: m / 60 });
        return { ts, title: ev.title || (kindOf(c, ev.kind) || {}).name || t('cal.event'), body: [lead, ev.allDay ? '' : hm, ev.place || ''].filter(Boolean).join(' · ') };
      });
      const sig = JSON.stringify(list);
      if (sig === evSig) return; // ничего не поменялось — не трогать расписание
      evSig = sig;
      rescheduleEvents(list);
    }, 2000);
  };
  store.subscribe(evSync);
  evSync();
  // Чтение Библии: утреннее напоминание (церковный режим); касание открывает Библию на месте остановки
  let bibSig = '', bibNSig = '', bibT = 0;
  const bibSync = () => {
    clearTimeout(bibT);
    bibT = setTimeout(() => {
      const s = store.state.settings, r = s.church && s.bible && s.bible.remind && s.bible.remind.on ? s.bible.remind : null;
      const rd = r && s.bible.plan ? readingFor(s.bible, Date.now()) : null;
      // свои напоминания (readnorm.js): их план зависит ещё и от того, выполнена ли норма дня
      const nst = s.church && s.bible ? normStatus(s.bible, store.sessions(), Date.now()) : null, nts = s.church && s.bible && Array.isArray(s.bible.notes) && s.bible.notes.length ? planNotes(s.bible, nst, Date.now()) : [];
      const nsig = JSON.stringify([nts.map((x) => [x.ts, x.text]), getLang()]);
      if (nsig !== bibNSig) { bibNSig = nsig; rescheduleBibleNotes(nts.map((x) => ({ ts: x.ts, title: x.again ? t('bn.again') : t('church.remindTitle'), body: x.text || t('church.remindBody') })), 'Melete · ' + t('church.title')); }
      const sig = JSON.stringify([r, rd && rd.keys, getLang()]);
      if (sig === bibSig) return;
      bibSig = sig;
      rescheduleBible(r, () => ({ title: t('church.remindTitle'), body: rd && rd.keys.length ? refText(rd.keys) : t('church.remindBody') }));
    }, 2500);
  };
  store.subscribe(bibSync);
  bibSync();
  // Церковный режим: чтение Библии — план, отметки, место (src/core/reading.js)
  app.bible = createBible(store);
  app.ai = createAi(app); // чат с нейросетью (только Android, выключен по умолчанию)
  // Совместное чтение (церковный режим): сверка при старте; новое от партнёра — тост (экран открыт) или местное уведомление
  app.together = createTogether(app, { notify: (n) => {
    const text = n.kind === 'report' ? t('together.push.report', { name: n.name, ref: n.ref ? refText([n.ref.b + '.' + n.ref.c]) : '' }) : n.kind === 'nudge' ? t('together.push.nudge', { name: n.name }) : t('together.push.msg', { name: n.name, text: n.text });
    if (document.visibilityState === 'visible') toast(text);
    else notifyNow({ title: t('together.push.title'), body: text, extra: { go: 'together' } });
  } });
  { const s0 = store.state.settings; if (s0.church) app.together.boot().catch(() => {}); }
  // Вспышка, фонарик и вибрация в такт метронома
  app.pulse = createPulse(app);
  // Часы перевели или они сбиты: идущая сессия и секундомер не подтверждаются; окно с проверкой по интернету
  clock = app.clock = createClock({
    onChange: (c) => {
      if (!c.bad) return;
      if (active && !active.clk) { active.clk = c.reason; saveActive(active); }
      if (stopwatch.running && !device.watch.clk) { device.watch.clk = c.reason; saveDevice(device); }
      clockNotice(app);
    },
  });
  setTimeout(() => clockNotice(app), 1500);
  const session = createSessionScreen(app);
  app.session = session;
  if (DEV) {
    // канал событий (linkhub) → слой вывода: телефон — свой исходящий канал, компьютер — первый принятый
    const CATS_OUT = ['sound', 'click', 'media', 'control'];
    const curLink = () => linkNow() || acceptedLinks().find((l) => l.state === 'open') || null;
    // сводка по каналу для отчёта о проблеме (report.js): задержка, буфер, опоздавшие события, обрывы
    app.linkInfo = () => { const l = curLink(); if (!l) return null; const i = l.info(), j = i.jitter || {}; return { state: i.state, rtt: i.rtt, jitter: j.jitter, buffer: j.buffer, late: j.late, total: j.total, lost: i.lost, sent: i.sent, drops: i.drops, why: i.why, clockSpread: i.clockSpread }; };
    let attached = null;
    const sync = () => { const l = curLink(); if (l === attached) return; attached = l; app.output.attach(l ? linkTransport(l) : null); };
    subscribeLink(sync);
    // Выбрали «Компьютер»/«Оба» — канал открывается сам (раньше только кнопкой «Проверить связь», и звук молча оставался на телефоне)
    let lastMiss = '';
    const ensureLink = () => {
      try {
        if (!linkCanOpen() || !CATS_OUT.some((c) => app.output.get(c) !== 'local')) return;
        const tg = app.output.target; if (!tg || !tg.key) return;
        const addr = String(tg.key).replace(/^(pc|dev):/, '');
        const all = [pcOf(), ...devsOf()].filter(Boolean);
        // адрес мог смениться (DHCP, другая сеть) — тогда то же устройство находим по имени
        const dev = all.find((d) => d.addr === addr) || (tg.name ? all.find((d) => d.name === tg.name) : null);
        if (!dev) { if (lastMiss !== addr) { lastMiss = addr; log('link', 'вывод: устройство «' + (tg.name || addr) + '» не найдено среди сопряжённых — звук остаётся у себя', 'w'); } return; }
        lastMiss = '';
        const l = linkNow();
        if (l && l.state !== 'failed' && l.state !== 'idle') return;
        log('link', 'вывод: выбрано «' + (tg.name || addr) + '», открываю канал событий (способ: выбор цели)');
        if (!openLink(dev)) log('link', 'вывод: канал не открыт — нет возможности на этой платформе', 'w');
      } catch (e) { log('link', 'вывод: не удалось открыть канал: ' + ((e && e.message) || e), 'w'); }
    };
    app.output.subscribe(ensureLink);
    setTimeout(ensureLink, 2000);
    setInterval(ensureLink, 20000); // канал оборвался или устройство появилось позже — открывается снова сам (тихо: журнал только при смене причины)
    app.output.ping = async () => { const l = curLink(); if (!l) return { ok: false, rtt: null }; try { return { ok: true, rtt: await l.ping() }; } catch { return { ok: false, rtt: null }; } };
  }
  if (DEV) app.remoteDeck = installRemotePlayer(app); // плеер медиатеки на другом устройстве: команды, а не звук (remoteplayer.js)
  if (DEV) extendOutput(app.output, app); // кандидаты, выбор устройства, «всё на…», проверка связи для шторки (слой — core/output.js)
  // Признаки занятия: касания, звук, микрофон — и проверки бездействия сессии и секундомера
  activity = app.activity = createActivity(app, { soundingAudio });
  initMicBusy(); // «микрофон занят записью» — большая надпись (audio/micowner.js)
  // Мелета-тамагочи: по желанию рядом на занятии, слушает (если разрешено) и говорит, как идёт
  initTama(app);
  // иконка приложения: значок вкладки в браузере (на Android — выбранный alias уже включён)
  // Иконка следует за маскотом (по умолчанию — Мелетий), пока её не выбрали сами в «Оформлении». Один раз — и у тех,
  // кто ставил ранние сборки, где по умолчанию была Мелета (на Android переключается ярлык запуска)
  const sti = store.state.settings, wantIcon = ICON_BY_MASCOT[mascotOf(sti)];
  if (!sti.appIconOwn && (sti.appIcon !== wantIcon || sti.iconSync !== 1)) { sti.iconSync = 1; setAppIcon(sti, wantIcon).then(() => store.settingsChanged()); }
  webIcon(iconOf(sti));
  app.startSession = (type, songId, tool, opts) => { if (songId && app.prefetch) app.prefetch.request([songId], { reason: 'start', urgent: true }); return session.start(type, songId, tool, opts); };
  // Язык и вид поменялись (Оформление, доступ к «Минимал»): строки и стили — на месте, без перезапуска и без ухода с экрана
  // Новое задание от учителя (classroom.js): плашка в приложении и уведомление; касание ведёт на главную с «Домашкой»
  app.notifyNew = (n, text) => {
    toast(t('stu.newTask') + (text ? ': ' + text : ''));
    import('./reminders.js').then((m) => m.notifyNow({ title: t('stu.newTask'), body: text || t('stu.hw'), channel: { id: 'melete-teacher', name: 'Melete · ' + t('stu.teacher') }, extra: { go: 'home' } })).catch(() => {});
  };
  app.relang = () => {
    const st = store.state.settings;
    dropMono(st);
    initI18n(st.uiStyle === 'mono' && st.monoLang !== false ? 'el' : st.lang);
    applyTheme(st);
    if (app.render) app.render();
  };
  createShell(app, root);
  // Работа в фоне на Android: пока что-то идёт — служба с уведомлением, приложение не замораживается
  initBackground(app);
  app.auto.start();
  initNowPlaying(app); // полоска плеера внизу, пока звучит запись
  initPlayer(app); // шторка, плавающая кнопка, всплывающее окно (Android)
  initNotifyTap(app); // касание уведомления открывает поставленное (песню, план, инструмент)
  initBridge(app); // мост с главным экраном Ἐλάχιστον (Android): состояние, переходы, ▶/❚❚
  // веб-версия: один раз — что это знакомство, а полная версия — приложение для Android
  // (после регистрации: на стартовом экране не мешает выбору языка)
  const webHello = () => {
    const st = store.state.settings;
    if (Capacitor.isNativePlatform() || st.webHello) return;
    if (!st.configured || document.querySelector('#onboard, .askname, .ask, #sheetLayer .sheet')) { setTimeout(webHello, 4000); return; }
    toast(t('web.hello')); st.webHello = true; store.settingsChanged();
  };
  setTimeout(webHello, 2500);
  // Данные при запуске не прочитались: строка сохранена отдельно (store.js), вернуть — из копий на устройстве
  if (store.broken) { log('store', 'данные не прочитались при запуске — строка сохранена в practice.v1.broken', 'e'); setTimeout(() => toast(t('data.broken')), 1500); }
  initGuard(app);
  initDrop(app); // файлы, перетащенные в окно
  initVolumeGesture(app); // общая громкость: два пальца вверх/вниз по экрану (volgesture.js)
  initWebMemory(app); // веб-версия: постоянное хранилище и работа без сети (service worker)
  initScreenOn(app); // экран не гаснет, пока приложение открыто
  initDisplay(app); // 120 Гц на поддерживаемых экранах Android (после первого кадра; display.js)
  // после возврата из копии — файлы демо-набора, которые добавила проверка, убрать (если набора не было)
  if (restored && !store.state.settings.demo) removeDemoFiles(app).catch(() => {});
  // копии демо, вернувшиеся из папки или с другого устройства, — убрать (и из папки)
  app.files.ready.then(() => app.files.purge({ maxAge: 7 * 86400e3 })).then((n) => { if (n) log('files', 'корзина: насовсем убрано (старше недели) — ' + n); }).catch(() => {}); // корзина хранит неделю
  // не на пути запуска: словари всех языков (~120 КБ в сжатом виде) и обход файлов — через 2,5 с, когда главный поток свободен (замер: docs/tech/performance.md)
  const idle = () => new Promise((ok) => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(() => ok(), { timeout: 5000 }) : ok()), 2500)); // 2,5 с после запуска, затем простой
  app.files.ready.then(() => idle()).then(() => loadAllLangs()).then(() => cleanDemoCopies(app, CORE_DICTS)).then((n) => { if (n) { log('demo', 'убраны копии демо: ' + n); if (app.render) app.render(); } }).catch(() => {});
  createMixerDrawer(app);
  // Играет, но не слышно (микшер, громкость устройства) — уведомление внизу
  initNoSound(app);
  // Сессия, начатая до перезагрузки страницы, продолжается
  session.resume();
  // Сцена, открытая до сбоя или перезапуска, — снова на той же песне (файлы минусовок читаются из базы)
  if (localStorage.getItem('melete.stage')) files.ready.then(() => import('./screens/stage.js')).then((m) => m.resumeStage(app)).catch((e) => log('stage', 'возврат на сцену при запуске не удался — ' + (e && (e.name || e.message) || e), 'w'));
  // «Назад» на Android закрывает открытое по очереди, а не всё приложение
  initBack(app);
  // Статус медиатеки и табов зависит от файлов, которые читаются из базы асинхронно
  files.ready.then(() => { if (!app.openTool) app.render(); });
  // файл .melete от команды, открытый в Melete
  initShareIn(app);
  // папка Melete на устройстве: данные, медиа, табы, PDF, тексты — синхронизация в обе стороны
  app.folder = initFolder(app);
  // источники песен (папки Holyrics и др., только чтение): тихое обновление после запуска
  import('./screens/songsource.js').then((m) => m.initSongSources(app)).catch(() => {});
  // профили вывода: уровни и эквалайзер под устройство (Bluetooth, наушники…) включаются сами
  import('./screens/profiles.js').then((m) => m.initProfiles(app)).catch(() => {});
  // компьютер (Tauri): файлы, открытые двойным щелчком, F11
  initDesktop(app);
  // Компьютер: поиск Ctrl K и клавиши (screens/palette.js)
  import('./screens/palette.js').then((m) => m.initPalette(app)).catch(() => {});
  // Клавиатура: элемент-«кнопка» (role="button" с tabindex) нажимается Enter и пробелом, как настоящая кнопка
  document.addEventListener('keydown', (e) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.defaultPrevented) return;
    const el = e.target;
    if (!el || !el.matches || !el.matches('[role="button"][tabindex]') || /^(BUTTON|INPUT|TEXTAREA|SELECT|A)$/.test(el.tagName)) return;
    e.preventDefault();
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
  // приём файлов с телефона по протоколу LocalSend (Windows, по переключателю в настройках)
  app.localSend = initLocalSend(app);
  // связь с телефоном (sync.js): на компьютере — сервер в своей сети по переключателю; был включён — включается снова
  app.syncSrv = createSyncServer(app, { isDesktop });
  if (app.syncSrv.avail && app.syncSrv.wasOn()) app.syncSrv.start().catch((e) => log('sync', 'сервер синхронизации не поднялся при запуске (авто) — ' + (e && (e.name || e.message) || e), 'w'));
  // компьютер в фоне (DEV, по настройке): значок в tray, закрытие крестиком — в tray (deskbg.js, src-tauri/src/bg.rs)
  app.deskBg = createDeskBg(app);
  if (app.deskBg.avail && store.state.settings.deskBg) app.deskBg.apply().catch(() => {});
  // связь всех со всеми (Melete DEV): телефон тоже принимает подключения — по переключателю; был включён — снова
  app.mesh = createSyncServer(app, { isDesktop, transport: 'mesh' });
  // сервер разработки (vite dev, проверки в браузере): доступ к приложению для пульта и связи; в сборки не попадает
  if (import.meta.env && import.meta.env.DEV && typeof window !== 'undefined') window.__melete = app;
  if (app.mesh.avail && app.mesh.wasOn()) app.mesh.start().catch((e) => log('sync', 'сеть устройств не поднялась при запуске (авто) — ' + (e && (e.name || e.message) || e), 'w'));
  // телефон: фоновая синхронизация и «Считать на компьютере» (sync.js); компьютер сам — сервер
  app.syncCli = createSyncClient(app);
  // приоритетная отправка файлов песни на компьютер: начато занятие, открыта песня, скоро (prefetch.js)
  app.prefetch = createPrefetch(app);
  setInterval(() => { try { app.prefetch.soon(); } catch { /* необязательно */ } }, 3 * 60e3);
  setTimeout(() => { try { app.prefetch.soon(); } catch { /* необязательно */ } }, 45e3);
  import('./screens/rolesheets.js').then((m) => { app.roleWatch = m.watchRoles(app, { render: () => { try { app.render && app.render(); } catch { /* */ } } }); }).catch(() => {}); // окна ролей после подключения (выбор прав, предложение)
  // команда устройств (13.12.2026, только dev и не веб): что делится, кому и когда — teamsync.js; без команды ничего не делает
  import('./teamsync.js').then((m) => { if (m.teamAvail()) { app.team = m.createTeamSync(app); app.team.start(); return import('./bandsync.js').then((b) => { if (!app.band) app.band = b.createBand(app); }); } }).catch((e) => log('team', 'команда не запущена: ' + ((e && e.message) || e), 'w'));
  app.syncCli.start(); // и на компьютере: у него могут быть «Мои устройства» (фон идёт по всем, кому разрешена синхронизация)
  // синхронизация своих устройств через Google Диск (gdrive.js): автоматически, без блокировки; без входа и без сети ничего не делает
  app.gdrive = createDriveClient(app);
  if (!SHOWCASE) app.gdrive.start();
  // ансамбль (ensemble.js): компьютер ведёт дубль и собирает записи, телефон пишет свою партию; модули — по требованию
  app.ensemble = async () => {
    const E = await import('./ensemble.js');
    if (app.syncSrv.avail) {
      if (!app.ens) { const C = await import('../audio/context.js'); app.ens = E.createEnsembleHost(app, { sound: E.hostSound(() => C.getContext(), C.directOut) }); }
    } else if (!app.ensCli) { const V = await import('../audio/voiceengine.js'); app.ensCli = E.createEnsembleClient(app, { rec: V.engine() }); }
    const S = await import('./screens/ensemble.js');
    return S.ensembleSheet(app);
  };
  // раздача в своей сети: гости открывают песни в браузере (guest.js, только Windows)
  app.guest = createGuestServer(app, { isDesktop });
  if (app.guest.avail && app.guest.wasOn()) app.guest.start().catch((e) => log('guest', 'гостевой доступ не поднялся при запуске (авто) — ' + (e && (e.name || e.message) || e), 'w'));
  // закрытая раздача: гость просится — спросить хозяина, где бы он ни был (отказ — кнопкой в списке гостей)
  app.guest.onJoin((id) => { const g = app.guest.guests().find((x) => x.id === id); if (g) confirm(t('gs.askTitle'), t('gs.askText', { name: g.name }), t('gs.allow')).then((ok) => { if (ok) app.guest.approve(id, true); }); });
  app.localSend.init();
  // обновление из GitHub (update.js): свой канал — dev или pre; раз в сутки при запуске, полоса «есть новая версия»
  // копии на устройстве (snapshots.js): раз в сутки и перед обновлением
  app.snapshots = createSnapshots(app);
  app.snapshots.auto();
  // варианты (variants.js): в dev — выбранные в профиле, в pre — решение автора
  applyVariants(app);
  app.updater = createUpdater(app);
  mountUpdateBar(app);
  app.updater.auto();
  // после обновления — «Что нового» один раз; записи новостей (~70 КБ, три языка) грузятся отдельным файлом, не при запуске
  idle().then(() => import('./screens/whatsnew.js')).then((m) => m.initWhatsNew(app)).catch((e) => log('news', 'не загрузилось окно «Что нового» — ' + (e && (e.name || e.message) || e), 'w'));
  // прошлый запуск закрылся неожиданно — предложить отправить отчёт
  crashOffer(app);
  // касание названия раздела — его стих (в обоих видах)
  bindVerses(app);
  // диагностика: обстановка для событий (что открыто, как звучит), запуск — сколько длился, нагрузка — замеряется,
  // как только есть звук (измеритель создаётся по первому обращению)
  dProvide('audio', () => audio.state());
  dProvide('open', () => [...(app.openNow || [])].join(','));
  dProvide('screen', () => document.visibilityState + ' ' + innerWidth + '×' + innerHeight);
  requestAnimationFrame(() => dTime('app.start', performance.now()));
  setInterval(() => { if (document.visibilityState === 'visible' && audio.state()) void audio.load; }, 10000);
  return app;
}

