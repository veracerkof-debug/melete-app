// Хозяин модулей: создаёт ctx по контракту (MODULE_SPEC.md), монтирует модуль в окно,
// учитывает время инструмента, открытого вне сессии.
import { allKeys, pickKey, addKey, dropKey, cleanKeys } from './songkeys.js';
import { KEYS } from './songinfo.js';
import { saveSong, emptySong } from './library.js';
import { songStatsMap } from './stats.js';
import { secStyleOf, setSecStyle, resetSecStyle } from './secstyle.js';
import { askTakeover } from './micbusy.js';
import { isDesk } from '../ui/desk.js';
import { keyLabel } from './qwerty.js';
import { getLang, makeT, makeTn, fmtNum, t as coreT, CORE_DICTS as coreDicts } from '../i18n/index.js';
import { ui } from '../ui/index.js';
import { BASIC } from './guides.js';
import { createToolView, toolViewMs, toolViewVisibility, saveToolView, recordToolTime, trackMode, countsWhileHidden, FREE_TAGS, freeTagName } from './session.js';
import { overlapMs, mergeSegs } from './stopwatch.js';
import { fmtDur } from './format.js';
import '../ui/pane.css';
import { log, logErr } from './log.js';
import { WEB } from './platform.js';
import { count as dCount, time as dTime, gauge as dGauge, event as dEvent } from './diag.js';
import { epigraphHTML } from './screens/verses.js';
import { gemSec } from './profile.js';
import { createFxPanel } from '../ui/fxpanel.js';
import { gemOf } from './mastery.js';
import { firstHelp, showHelp } from './help.js';
import { guardOpen, guardClose } from './guard.js';
import * as MF from './mediafolders.js';
import { isOn, setFeature } from './settings.js';
import { lessonOpen } from './classroom.js';
import { studentOn } from './student.js';
import { moduleById } from '../modules/index.js';
import { createSetlists } from './metrosets.js';
import { newEvent, saveEvent, upcoming as upcomingEvents } from './calendar.js';
import { dayStart } from './time.js';
import { outBtnHTML, bindOutput, outRefresh } from './screens/outputsheet.js';
import { cmix } from '../ui/cmix.js';

export const SIZES = ['full', 'half', 'quarter', 'strip'];

// Листание между инструментами в сессии (слово автора 18.11.2026): meta.nav модуля — 'swipe' (по умолчанию) | 'edge' | 'none'.
//   'swipe' — смахнуть влево-вправо по экрану; 'edge' — широкое смахивание от края до края (ui/gestures.js: wideSwipe);
//   'none' — листания нет (там играют пальцами: скольжение, дрон, петли). Таблица — умолчания ядра, пока модули не
//   объявили nav в своём meta.js (meta важнее таблицы).
export const NAV_OVERRIDE = {
  glider: 'none', theremin: 'none', drone: 'none', looper: 'none', studio: 'none',
  piano: 'edge', notes: 'edge', beat: 'edge', show: 'edge',
};
export const NAV_MODES = ['swipe', 'edge', 'none'];
// mod — модуль (объект meta) или id
export function navOf(mod) {
  const m = typeof mod === 'string' ? moduleById(mod) : mod;
  const id = typeof mod === 'string' ? mod : mod && mod.id;
  const v = (m && m.nav) || NAV_OVERRIDE[id];
  return NAV_MODES.includes(v) ? v : 'swipe';
}

// Пространство имён настроек модуля на устройстве: device[id]
function moduleStore(app, id) {
  const subs = new Set();
  const ns = () => (app.device[id] ??= {});
  return {
    get: (k, def) => ns()[k] ?? def,
    set(k, v) {
      ns()[k] = v;
      app.saveDevice();
      subs.forEach((fn) => fn(k, v));
    },
    all: ns,
    save: () => app.saveDevice(),
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}

// Папки медиатеки (core/mediafolders.js): одни и те же у медиатеки, пульта и сцены
export function foldersApi(app) {
  const st = () => app.store.state.settings, changed = () => app.store.settingsChanged();
  return {
    list: () => MF.foldersOf(st()),
    add(name) { const id = MF.addFolder(st(), name); if (id) changed(); return id; },
    rename(id, name) { const ok = MF.renameFolder(st(), id, name); if (ok) changed(); return ok; },
    remove(id) { const moved = MF.removeFolder(st(), id, app.files.list('audio')); moved.forEach((x) => app.files.save(x)); changed(); },
    move(recs, id) { recs.forEach((x) => { MF.setFolder(x, id); app.files.save(x); }); },
    catOf: (x) => MF.catOf(x, MF.foldersOf(st())),
    cats: (files) => MF.catsFor(files, MF.foldersOf(st())),
    inCat: (x, c) => MF.inCat(x, c, MF.foldersOf(st())),
  };
}

// Свои пресеты звука (пианино, пэды) — в общих данных: попадают в резервную копию (как в прототипе)
function presetsApi(app, kind) {
  const list = () => {
    const st = app.store.state.settings;
    st.presets ??= { piano: [], drone: [] };
    return (st.presets[kind] ??= []);
  };
  const changed = () => app.store.settingsChanged();
  return {
    list,
    add(name, data) {
      const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      list().push({ id, name, data: JSON.parse(JSON.stringify(data)) });
      changed();
      return id;
    },
    rename(id, name) { const p = list().find((x) => x.id === id); if (p) { p.name = name; changed(); } },
    remove(id) { app.store.state.settings.presets[kind] = list().filter((x) => x.id !== id); changed(); },
    get: (id) => list().find((x) => x.id === id),
  };
}

// Общие между модулями значения на время работы (например, подсветка гаммы на пианино из «Теории»)
export function createShared() {
  const vals = {}, subs = new Set();
  return {
    get: (k) => vals[k] ?? null,
    set(k, v) { vals[k] = v; subs.forEach((fn) => fn(k, v)); },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}

// Запись для модулей (ctx.recorder): одна на приложение; занята — «taken», чужую не останавливает
const recApi = (app) => ({
  get active() { return app.rec.active; },
  get state() { return app.rec.state; },
  start: (o = {}) => (app.rec.active ? Promise.resolve('taken') : app.rec.start({ ...o, ask: askTakeover })),
  stop: () => app.rec.stop(),
  // почему stop() отдал null: 'short' | 'save' (recorder.js)
  get lastFail() { return app.rec.lastFail; },
  subscribe: (fn) => app.rec.subscribe(fn),
  meter: () => app.rec.meter.db,
});
// ctx — всё, что ядро даёт модулю
export function makeCtx(app, mod) {
  // Строки модуля; если ключа нет — общие строки ядра (ui.*, preset.*)
  // «Минимал» без текста: строки инструмента — без слов везде, кроме шторок настроек (i18n: makeT(…, false))
  const mt = makeT(mod.i18n || {}, false), tn = makeTn(mod.i18n || {}, false), ct = makeT(coreDicts, false);
  const t = (k, v) => { const r = mt(k, v); return r === k ? ct(k, v) : r; };
  return {
    id: mod.id,
    t, tn,
    lang: getLang,
    num: fmtNum,
    store: moduleStore(app, mod.id),
    songKeys: { KEYS, all: allKeys, pick: pickKey, add: addKey, drop: dropKey }, // несколько тональностей у песни (core/songkeys.js)
    secStyle: { get: () => secStyleOf(app.store.state.settings), set: (p) => setSecStyle(app, p), reset: () => resetSecStyle(app) }, // вид меток разделов песни — общий для всех песен (core/secstyle.js)
    audio: app.audio,
    sounding: () => (app.sounding ? app.sounding() : false), // звучит ли что-нибудь сейчас (раскладку на сцене и в пульте меняют только в тишине)
    materials: { sheet: (songId) => { import('./screens/materials.js').then((m) => m.materialsSheet(app, songId)).catch(() => {}); } }, // список материалов песни из инструмента «Материалы»
    remoteDeck: app.remoteDeck || null, // плеер на другом устройстве (core/remoteplayer.js)
    prefetch: app.prefetch || null, // файл уже на компьютере? (core/prefetch.js)
    output: app.output, // вывод на другое устройство: get/set цели категории, share для движков (core/output.js)
    mic: {
      request: (deviceId) => app.audio.openMic(deviceId),
      // идёт чужая запись: спросить «остановить её и начать здесь?» (src/core/micbusy.js, audio/micowner.js: recBeginAsk)
      askTakeover,
      // входы для выбора: [{ id, label }] (названия видны после разрешения микрофона)
      devices: async () => { try { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId).map((d, i) => ({ id: d.deviceId, label: d.label || ('#' + (i + 1)) })); } catch { return []; } },
    },
    // Сигналы метронома без звука (вспышка, фонарик, вибрация): info() → { vibrate, torch } — что есть на устройстве
    pulse: app.pulse,
    openPanel: (page) => { if (app.openPanel) app.openPanel(page); }, // открыть страницу настроек ядра (метроном: «Сигнал без звука» — в «Звуке»)
    // однократная подсказка (тюнер: абзац про колки): true — показать сейчас (отметка ставится сразу); «Показать инструкции снова» сбрасывает (help.js: resetHelp)
    tipOnce: (key) => { const st = app.store.state.settings, o = st.helpOnce || (st.helpOnce = {}), id = 'tip:' + mod.id + ':' + key; if (o[id]) return false; o[id] = true; app.store.settingsChanged(); return true; },
    // Вид «Минимал» (эксперимент): у инструментов с выбором вида он закреплён — самый простой и функциональный
    get mono() { return app.store.state.settings.uiStyle === 'mono'; },
    // профиль музыканта (инструменты) — умолчания модулей: строй, инструмент партии
    get profile() { return app.store.state.settings.profile || null; },
    // урок закрыт учителем (режим «Ученик», classroom.js: lessonOpen)
    lessonLocked: (id) => !lessonOpen(app.store.state.settings, id),
    get church() { return !!app.store.state.settings.church; }, // церковный режим (учебник: курс «Воршип»)
    isStudent: () => studentOn(app.store.state.settings), // режим «Ученик»: облегчённая «Теория»
    presets: (kind) => presetsApi(app, kind),
    // Стих-эпиграф (Пс 89:12) — помодоро и секундомер
    epigraph: () => epigraphHTML(),
    // Технический журнал (src/core/log.js): только события и ошибки, без названий и личных данных
    log: (msg, lvl) => log(mod.id, msg, lvl),
    logErr: (e) => logErr(mod.id, e),
    // диагностика (diag.js): модуль сообщает свои замеры — сколько раз, сколько длилось, величина, важный случай
    diag: { count: (k, n) => dCount(mod.id + '.' + k, n), time: (k, ms) => dTime(mod.id + '.' + k, ms), gauge: (k, v) => dGauge(mod.id + '.' + k, v), event: (k, d) => dEvent(mod.id + '.' + k, d) },
    // Файлы пользователя на устройстве (src/core/files.js) и предупреждение о правах перед загрузкой
    files: app.files,
    folders: foldersApi(app), // папки-категории медиатеки
    // Долгие обработки записей (ядро, jobs.js): дорожки и ноты — ход, отмена, подписка; очередь в фоне — auto
    jobs: WEB ? null : app.jobs, // в веб-версии разделения на дорожки и текста песни нет: модули не показывают связанного с ними (platform.js)
    // пакеты моделей (src/core/screens/packs.js): строка пакета, скачать с вопросом, подписка на ход
    packs: WEB ? null : app.packs,
    auto: WEB ? null : app.auto,
    // MIDI: событие игры (src/music/midi.js) — в запись, если идёт MIDI-запись этого инструмента
    midi: {
      // подключённые MIDI-устройства и выбор одного из них ('' — все)
      devices: () => (app.midi && app.midi.input.devices) || [],
      get only() { return (app.midi && app.midi.input.only) || ''; },
      setOnly: (name) => app.midi && app.midi.input.setOnly(name),
      ev: (e) => { if (app.rec) app.rec.midiEv(mod.id, e); if (app.playTaps) app.playTaps.forEach((fn) => { try { fn(mod.id, e); } catch (err) { logErr('mod', err); } }); },
      // запись MIDI (медиатека): открыть её инструмент и проиграть в нём
      play(rec) {
        if (!app.midi || !rec) return;
        if (app.openTool) app.openTool(rec.tool);
        let n = 0;
        const go = () => { if (!app.midi.play(rec, { speed: app.store.state.settings.midiSpeed || 1 }) && ++n < 40) setTimeout(go, 100); };
        setTimeout(go, 150);
      },
      // отправить файлом .mid
      share: async (rec) => {
        const { sendFile } = await import('./screens/share.js'), name = /\.midi?$/i.test(rec.name) ? rec.name : rec.name + '.mid';
        return sendFile(new Uint8Array(await rec.blob.arrayBuffer()), name, name, 'audio/midi');
      },
      // инструмент записи: название, значок, цвет
      tool: (id) => { const m = (app.modules || []).find((x) => x.id === id); return m ? { name: moduleName(m), icon: m.icon, color: m.color } : null; },
    },
    // Отправить файл («Поделиться» на Android, «Сохранить как» на Windows): u8, имя, заголовок, тип
    sendFile: async (u8, name, title, type) => { const { sendFile } = await import('./screens/share.js'); return sendFile(u8, name, title, type); },
    // несколько файлов одним «Поделиться» (list: [{ blob, name, type }]), onStep(i, n) — ход подготовки
    sendFiles: async (list, title, onStep) => { const { sendFiles } = await import('./screens/share.js'); return sendFiles(list, title, onStep); },
    sendText: async (text, title) => { const { sendText } = await import('./screens/share.js'); return sendText(text, title); },
    confirmUpload: () => app.confirmUpload(),
    // согласие на загрузку уже дано — выбор файла открывается прямо в нажатии (iPhone иначе его не покажет)
    uploadOk: () => app.store.state.settings.upOk >= 2,
    // Песни библиотеки — только чтение: [{ id, title, artist, key, text }] (text — есть ли текст с аккордами)
    songs: () => app.store.songs().map((s) => ({ id: s.id, title: s.title, artist: s.artist || '', key: s.key || null, text: !!String(s.notes || '').trim(), bpm: Math.round(+s.targetBpm || +s.currentBpm || (s.metro && +s.metro.bpm) || 0) || 0, mastery: Math.round(+s.masteryPct || 0) })),
    // Занятия по песням — только чтение (блокнот: подсказки «Часто» и «Недавние»): { [id]: { sec — всего занятий, с; last — последнее занятие; added — песня добавлена } }
    songStats: () => {
      const m = songStatsMap(app.store.sessions()), out = {};
      app.store.songs().forEach((s) => { const x = m.of(s.id); out[s.id] = { sec: Math.round(+x.total || 0), last: +x.last || 0, added: +s.createdAt || 0 }; });
      return out;
    },
    // Сет-листы (те же, что у сцены; core/metrosets.js): list, get, create, add, quick, remove, move, setBpm, setMeter, songs
    get setlists() { return createSetlists(app.store); },
    // открыть сцену сет-листа (весь экран, текст, клик, пэд, минусовка)
    openStage: async (id) => { const m = await import('./screens/stage.js'); m.openStage(app, id, 0); },
    // открыть сет-лист на правку (окно составления, screens/setlists.js); o: { onClose, onChange } — блокнот перерисовывает живой сет-лист
    openSetlist: async (id, o = {}) => { const m = await import('./screens/setlists.js'); m.setlistEditor(app, id, o); },
    // Запись в медиатеку тем же путём, что кнопка записи инструмента (core/recorder.js: куски сразу на диск, оборванная восстанавливается).
    // start({ tool, only: 'mic', extra }) → 'ok' | 'busy' | 'mic' | 'nosound' | 'unsupported' | 'taken' (идёт другая запись); stop() → запись или null
    get recorder() { return app.rec ? recApi(app) : null; },
    // Текст песни (с аккордами) — записать; → true, если песня есть
    songNotes: (id) => String((app.store.songs().find((x) => x.id === id) || {}).notes || ''),
    songText(id, text) { const s = app.store.songs().find((x) => x.id === id); if (!s) return false; s.notes = String(text || ''); s.updatedAt = app.store.now(); app.store.save(); return true; },
    // Календарь: добавить событие { title, start (мс), allDay?, note? } → id или null (блокнот: «В календарь» у даты в тексте)
    calendar: {
      // Ближайшие события (с песнями — songsOnly): [{ id, title, start, allDay, songs: [id песен] }] — блокнот собирает из них сет-лист
      upcoming(days = 45, songsOnly = true) {
        try {
          return upcomingEvents((app.store.state.events || []).filter((e) => !e.deleted), app.store.now(), days)
            .map((o) => ({ id: o.ev.id, title: o.ev.title || '', start: o.start, allDay: !!o.ev.allDay, songs: (o.ev.songs || []).slice() }))
            .filter((e) => !songsOnly || e.songs.length);
        } catch (e) { log('calendar', 'события для «' + mod.id + '» не прочитаны (' + (e && (e.name || e.message) || e) + ')', 'w'); return []; }
      },
      add(p) {
        try {
          const start = +p.start;
          if (!Number.isFinite(start)) return null;
          const all = !!p.allDay, s = all ? dayStart(start) : start;
          const ev = newEvent(s, app.store.now(), { title: String(p.title || '').trim().slice(0, 120), start: s, end: all ? s : s + 3600000, allDay: all, note: String(p.note || '') });
          saveEvent(app.store, ev);
          log('calendar', 'событие добавлено из «' + mod.id + '» (' + (all ? 'весь день' : 'со временем') + ')');
          return ev.id;
        } catch (e) { log('calendar', 'событие из «' + mod.id + '» не добавлено (' + (e && (e.name || e.message) || e) + ')', 'e'); return null; }
      },
    },
    // Нейросеть для инструмента (студия): готова ли, открыть чат с данными инструмента, подключить правки инструмента (hook: { project(), apply(ops), undo(pid, u) })
    ai: {
      ready: () => !!(app.ai && app.ai.ready()),
      open: (o = {}) => import('./screens/aichat.js').then((m) => m.openChat(app, { studio: !o.rec && !o.note, ...o, onSettings: () => app.openPanel && app.openPanel('ai') })),
      hook: (h) => { app.studioAI = h; },
      unhook: (h) => { if (app.studioAI === h) app.studioAI = null; },
      // блокнот: перерисовать страницу после правки из чата; null — экран закрыт
      notesHook: (fn) => { app.notesAI = fn; },
    },
    // Проекты студии (state.projects, в резервной копии вместе с песнями): list(), get(id), save(p), remove(id)
    projects: {
      list: () => (app.store.state.projects || []).filter((x) => !x.deleted),
      get: (id) => (app.store.state.projects || []).find((x) => x.id === id && !x.deleted) || null,
      save(p) { const L = (app.store.state.projects ||= []), i = L.findIndex((x) => x.id === p.id); p.updatedAt = app.store.now(); if (i >= 0) L[i] = p; else L.push(p); app.store.projectChanged?.(p.id); app.store.save(); },
      remove(id) { const x = (app.store.state.projects || []).find((y) => y.id === id); if (x) { x.deleted = true; x.updatedAt = app.store.now(); app.store.projectChanged?.(id); app.store.save(); } },
    },
    // Данные модуля в общем состоянии (попадают в резервную копию): state.settings[id]
    // Общая панель эффектов (src/ui/fxpanel.js) для слоя, дорожки и т. п.: { get, set } → { html(), bind(el, api) }
    fxPanel: ({ get, set }) => createFxPanel({ get, set }),
    data: () => (app.store.state.settings[mod.id] ??= {}),
    saveData: () => app.store.settingsChanged(),
    pomodoro: app.pomodoro,
    // Камень пользователя (для сцен помодоро): зерно породы, часы занятий в приложении, текущий самоцвет
    // лига музыканта (часы практики в приложении) — для модулей, которым она нужна
    league: () => { const hours = gemSec(app.store.sessions()) / 3600; return { hours, gem: gemOf(hours) }; },
    // Церковный режим: чтение Библии (src/core/reading.js: createBible)
    bible: app.bible,
    // Совместное чтение (церковный режим): src/core/together
    together: app.together,
    // Секундомер «сколько я играю» (ядро; второй режим «Помодоро»). commit — записать в статистику как свободную
    // практику; время, уже учтённое сессией или инструментами, не засчитывается дважды
    stopwatch: app.stopwatch && {
      get running() { return app.stopwatch.running; },
      elapsed: () => app.stopwatch.elapsed(),
      active: () => app.stopwatch.active(),
      toggle: () => app.stopwatch.toggle(),
      reset: () => app.stopwatch.reset(),
      subscribe: (fn) => app.stopwatch.subscribe(fn),
      credit: () => app.stopwatch.credit(app.store.sessions(), app.active),
      commit: (o) => (app.store.state.settings.toolsOnly ? null : app.stopwatch.commit(app.store, app.active, o)),
      // Можно ли записать время в статистику (в режиме «Только инструменты» — нет)
      get saves() { return !app.store.state.settings.toolsOnly; },
      tags: () => FREE_TAGS.map((v) => ({ value: v, label: freeTagName(v) })),
    },
    // Вывод на другое устройство (dev; null — нет): btn(cls) → html кнопки «Вывод», bind(root, { cat }) → отписка, refresh(root)
    outputUi: app.output ? { btn: (cls) => outBtnHTML(app, cls), bind: (root, o) => bindOutput(app, root, o), refresh: (root) => outRefresh(app, root) } : null,
    // Начать занятие по песне (вид «Новичок» в нотах: кнопка «Играть»)
    playSong: (id) => { if (app.startSession && id) app.startSession('song', id); },
    // Открыть другой инструмент (например, пианино с подсветкой гаммы)
    openTool: (id) => (app.openTool ? app.openTool(id) : app.showTool && app.showTool(id)), // вне занятия (вкладка Библии) — окно инструмента через оболочку
    // Своё расписание инструмента в «Неделе» (дни, время, напоминание называет инструмент) — шторка занятия
    schedule: () => import('./screens/plan.js').then((m) => m.toolSlotSheet(app, mod.id)),
    // Есть ли другой модуль и включён ли он (кнопки «В студию» прячутся, когда студия выключена)
    // игра с клавиатуры компьютера (qwerty.js): подпись клавиши для ноты — только в режиме компьютера (ui/desk.js)
    desk: () => isDesk(),
    keyLabel: (m) => (isDesk() && app.midi ? keyLabel(m, app.midi.qwerty.base) : ''),
    hasTool: (id) => !!moduleById(id) && isOn(app.store.state.settings, id),
    // урок пройден (учебник, слух, ритм): один раз — «Добавить на главную?» с часами в неделю (screens/study.js)
    studyOffer: (id = mod.id) => { if (app.studyOffer) app.studyOffer(id); },
    // время инструмента — под другим именем (главы «Слуха и ритма»: ear, beat), пока он открыт отдельным окном
    trackAs: (id) => { if (app.retrack) app.retrack(mod.id, id); },
    // включить или выключить свою часть (главу: модуль с partOf этого модуля — «Слух и ритм»)
    setPart: (id, on) => { const m = moduleById(id); if (!m || m.partOf !== mod.id) return; setFeature(app.store, id, on); if (app.onFeatures) app.onFeatures(); },
    // Другой инструмент внутри своего окна (студия: пианино, глайдер, терменвокс под плейлистом) → { resize, unmount } или null
    // ctx другого модуля (его строки и хранилище): лупер открывает редактор партии студии (вид «Партии»)
    ctxOf: (id) => { const m = moduleById(id); return m ? makeCtx(app, m) : null; },
    mountTool: (id, el, size = 'half', patch = null) => { const m = moduleById(id); if (!m || !isOn(app.store.state.settings, id)) return null; if (patch) Object.assign(app.device[id] ??= {}, patch); return mountModule(app, m, el, size); },
    // Игра любого инструмента (события midi.ev: on / mv / off / ped): fn(id, e); → отписка
    onPlay: (fn) => { (app.playTaps || (app.playTaps = new Set())).add(fn); return () => app.playTaps.delete(fn); },
    // Пульт снаружи (медиасессия — браслет, часы, наушники; core/player.js): { title() — что звучит или null, next(), prev() }
    remote: (o) => { (app.remote || (app.remote = {}))[mod.id] = o; },
    // Пульт с другого устройства (Melete DEV, src/core/netctl.js): { state() — что сейчас, cmd(c) — сделать }; null — убрать
    // Отправить файлы на сопряжённое устройство (Melete DEV: screens/sendto.js, core/xsend.js); есть ли куда.
    // rec — запись медиатеки или список записей (несколько — одним предложением, там «Принять?»)
    canSendTo: () => typeof __CHANNEL__ !== 'undefined' && __CHANNEL__ === 'dev' && hasTargets(),
    sendTo: (rec) => import('./screens/sendto.js').then((m) => m.sendSheet(app, rec)),
    net: (o) => { const N = app.net || (app.net = {}); if (o) N[mod.id] = o; else delete N[mod.id]; },
    // Открыть инструмент с переданными настройками (например, «Табы» на файле: { lastTab, sec })
    openIn(id, patch) { Object.assign(app.device[id] ??= {}, patch); app.saveDevice(); if (app.openTool) app.openTool(id); else if (app.showTool) app.showTool(id); },
    // инструкция модуля (для вкладок-модулей, у которых нет шапки с «?»)
    help: () => showHelp(app, mod),
    openMixer: () => { if (app.openMixer) app.openMixer(); }, // шторка микшера (студия: кнопка в транспорте)
    // Настройки другого модуля — только чтение (копия)
    peek: (id) => JSON.parse(JSON.stringify(app.device[id] || {})),
    shared: app.shared,
    get session() { return app.active ? { type: app.active.type, songId: app.active.songId } : null; },
    // Песня (копия): { id, title, notes, tr, key } или null. Без id — песня текущей сессии; с id — любая из библиотеки
    // Новая песня в библиотеке (тренажёр аккордов: учитель вводит круг аккордов; блокнот: «Песня → Вручную»): { title, artist?, notes, bpm?, key? } → id
    addSong: (p) => saveSong(app.store, null, { ...emptySong(app.store.state.settings), title: String(p.title || '').trim() || 'Melete', artist: String(p.artist || '').trim(), notes: String(p.notes || ''), targetBpm: p.bpm || '', key: p.key || null }),
    // (библиотека текстов и аккордов в «Табах и текстах»)
    song(id) {
      const s = id ? app.store.songById(id) : app.active && app.active.songId && app.store.songById(app.active.songId);
      return s ? { id: s.id, title: s.title, notes: s.notes || '', tr: s.tr || 0, capo: s.capo || 0, key: s.key || null, keys: cleanKeys(s.keys, s.key || null), bpm: Math.round(+s.targetBpm || +s.currentBpm || (s.metro && +s.metro.bpm) || 0) || 0, mastery: Math.round(+s.masteryPct || 0) } : null;
    },
    // Правка песни (без id — текущей сессии): текст с аккордами (notes), транспонирование (tr), капо (capo) и тональность (key)
    updateSong(patch, id) {
      const s = id ? app.store.songById(id) : app.active && app.active.songId && app.store.songById(app.active.songId);
      if (!s) return;
      if ('notes' in patch) s.notes = String(patch.notes);
      if ('tr' in patch) s.tr = Math.max(-11, Math.min(11, Math.round(+patch.tr || 0)));
      if ('key' in patch) { if (patch.key) s.key = String(patch.key); else delete s.key; } // тональность песни — выбор тоники в «Текст и аккорды»
      if ('keys' in patch) { const k = cleanKeys(patch.keys, s.key); if (k.length) s.keys = k; else delete s.keys; } // другие сохранённые тональности (core/songkeys.js)
      if ('capo' in patch) { const v = Math.max(0, Math.min(7, Math.round(+patch.capo || 0))); if (v) s.capo = v; else delete s.capo; } // капо: формы аккордов ниже, звучит та же тональность
      s.updatedAt = app.store.now();
      app.store.save();
    },
    // базовые инструменты (метроном, тюнер…) — без поясняющих текстов в шторках вовсе (слово автора 21.11.2026)
    ui: BASIC.includes(mod.id) ? { ...ui, sheet: (r, i, o = {}) => ui.sheet(r, i, { ...o, hints: 'drop' }) } : ui,
  };
}

// есть ли сопряжённые устройства или компьютер (melete.sync) — без загрузки sync.js
const hasTargets = () => { try { const m = JSON.parse(localStorage.getItem('melete.sync')) || {}; return !!(m.pc || Object.keys(m.devs || {}).length); } catch { return false; } };
export const moduleName = (mod) => mod.name[getLang()] || mod.name.ru;

// Тяжёлый модуль (heavy: true — модели, банки звуков) в веб-сборке не работает: его файлов там нет (DECISIONS: размер)
const WEB_BUILD = WEB;
export const heavyStub = (mod) => !!(mod && mod.heavy && WEB_BUILD);
const RELEASE = 'https://github.com/veracerkof-debug/Practice-app/releases/tag/pre';
function heavyHTML(ctx, mod) {
  const { t, ui } = ctx, name = moduleName(mod);
  return '<div class="heavy"><span class="hvic" style="--c:' + mod.color + '">' + mod.icon + '</span><h2>' + ui.esc(name) + '</h2>' +
    '<p class="hvnote">' + ui.esc(t('heavy.web', { mb: mod.heavyMb || '' })) + '</p>' +
    '<a class="cell act center b" href="' + RELEASE + '" target="_blank" rel="noopener">' + ui.esc(t('heavy.get')) + '</a></div>';
}
// Смонтировать модуль в host с размером size; возвращает { resize, unmount }.
// frame — окно (.pane) с классом размера; по умолчанию сам host. В сессии модуль рисует внутри окна,
// где есть ещё полоска перетаскивания и переключатель «метроном / тюнер».
export function mountModule(app, mod, host, size = 'full', frame = host) {
  const ctx = makeCtx(app, mod);
  ctx.inPane = frame !== host; // окно занятия (есть рамка) или отдельный инструмент со вкладки: у отдельного песни занятия нет (слово автора 01.12.2026)
  ctx.help = () => showHelp(app, mod, host); // «?» в модуле — с подсветкой по его окну
  dCount('mod.open.' + mod.id);
  (app.openNow || (app.openNow = new Map())).set(mod.id, (app.openNow.get(mod.id) || 0) + 1); // что открыто — для обстановки событий диагностики
  log('mod', 'открыт ' + mod.id + ' (' + size + ')');
  frame.classList.add('pane', size);
  frame.dataset.tool = mod.id;
  frame.dataset.size = size;
  frame.style.setProperty('--mod', mod.color);
  // залитые кнопки внутри окна (--mod-deep) и цвет текста на них (--mod-on): тёмный оттенок на светлой палитре не нужен, на тёмной — глубже, чтобы читалось в любой палитре
  const onWhite = /^#?f{3}(f{3})?$/i.test(mod.on || '#fff');
  frame.style.setProperty('--mod-on', mod.on || '#fff');
  frame.style.setProperty('--mod-deep', onWhite ? cmix(mod.color, 78, 'black') : mod.color);
  if (heavyStub(mod)) { // тяжёлый модуль в веб-версии: заглушка с описанием и ссылкой на приложение
    host.innerHTML = heavyHTML(ctx, mod);
    return { ctx, resize() {}, unmount() { host.innerHTML = ''; frame.classList.remove('pane', size); } };
  }
  let cur = size, live = null, closed = false;
  const setSize = (next) => { frame.classList.remove(...SIZES); frame.classList.add(next); frame.dataset.size = next; cur = next; };
  const failed = (e) => { // упавший mount не должен валить остальные окна и сессию: заглушка вместо инструмента
    logErr('mod', e); live = null;
    try { mod.unmount(host); } catch { /* частично смонтированное — убрать за собой */ }
    try { host.innerHTML = '<div class="modload err" role="alert"><span class="mlic" style="--c:' + mod.color + '">' + mod.icon + '</span><p>' + ui.esc(coreT('mod.loadErr')) + '</p></div>'; } catch { /* */ }
  };
  const start = () => {
    try { mod.mount(host, ctx, cur); } catch (e) { failed(e); return; }
    // инструмент, где играют несколькими пальцами: пока открыт — системный снимок экрана тремя пальцами не срабатывает
    // (у остальных — медиатека, ноты, тюнер… — защиты нет: она выключала бы и запись экрана)
    const guarded = !!mod.multitouch;
    if (guarded) guardOpen();
    try { if (app.devmode && app.devmode.warnOpen(mod.id)) ui.toast(coreT('dev.warn')); } catch { /* предупреждение необязательно */ } // слабое устройство: один раз на инструмент
    firstHelp(app, mod, host); // при первом открытии — инструкция (с подсветкой, если у модуля есть шаги)
    // понимает MIDI — слушает клавиатуру и воспроизводит свои записи, пока открыт
    const midiOff = mod.midiIn && app.midi ? app.midi.attach(mod.id, mod) : () => {};
    live = { guarded, midiOff };
  };
  // проекты студии ещё читаются из своей базы (store.js, первые миллисекунды после запуска) — модуль ждёт их,
  // иначе открытый при запуске редактор не нашёл бы свой проект
  const dataWait = app.store.projMode === 'wait' ? app.store.ready : null;
  if (mod.loaded && !dataWait) start();
  else {
    // модуль ещё не загружен (src/modules/index.js): тихая заставка в окне, затем — сам модуль на том же месте
    host.innerHTML = '<div class="modload" role="status" aria-busy="true" aria-label="' + ui.esc(moduleName(mod)) + '"><span class="mlic" style="--c:' + mod.color + '">' + mod.icon + '</span></div>';
    const t0 = performance.now();
    Promise.all([mod.loaded ? null : mod.load(), dataWait]).then(() => {
      if (closed) return;
      host.replaceChildren();
      start();
      log('mod', mod.id + ' загружен за ' + Math.round(performance.now() - t0) + ' мс');
      dTime('mod.load', performance.now() - t0);
      dispatchEvent(new Event('melete:modloaded')); // окна, которые смотрят на поля модуля (поворот), — пересчитать
    }).catch((e) => {
      logErr('mod', e);
      if (closed) return;
      host.innerHTML = '<div class="modload err" role="alert"><span class="mlic" style="--c:' + mod.color + '">' + mod.icon + '</span><p>' + ui.esc(coreT('mod.loadErr')) + '</p></div>';
    });
  }
  return {
    ctx,
    resize(next) {
      setSize(next);
      if (live) { try { mod.resize(next); } catch (e) { logErr('mod', e); } }
      log('mod', mod.id + ' → ' + next);
    },
    unmount() {
      closed = true;
      { const n = (app.openNow && app.openNow.get(mod.id)) || 0; if (n > 1) app.openNow.set(mod.id, n - 1); else if (app.openNow) app.openNow.delete(mod.id); }
      log('mod', 'закрыт ' + mod.id);
      if (live) {
        live.midiOff(); // воспроизведение останавливается, пока инструмент ещё на месте
        try { mod.unmount(host); } catch (e) { logErr('mod', e); } // host — какое из мест закрывается (модуль может быть открыт в двух)
        if (live.guarded) guardClose();
      }
      host.replaceChildren();
      try { (app.saveDeviceSoft || app.saveDevice)(); } catch { /* */ } // настройки инструмента — на диск при закрытии
    },
  };
}

// Инструмент вне сессии: время идёт, пока страница видна (в обычном режиме учёта — и при погасшем экране,
// пока что-то звучит); 10 минут без звука и действий — не идёт (с последнего действия); при закрытии — в статистику (от 10 с)
export function trackToolTime(app, toolId) {
  const mode = trackMode(app.store.state.settings), act = app.activity;
  const quiet = () => !!act && act.quiet();
  const counting = () => (document.visibilityState === 'visible' || countsWhileHidden(mode, app.sounding ? app.sounding() : false)) && !quiet();
  const tv = createToolView(toolId, { visible: counting() });
  const jumps0 = app.clock ? app.clock.jumps : 0; // перевод часов, пока окно открыто, — время не подтверждается
  const onVis = () => {
    const on = counting();
    // затихло — время останавливается на последнем действии, а не на моменте проверки
    toolViewVisibility(tv, on, !on && quiet() ? Math.max(act.last(), tv.seg || 0) : Date.now());
    saveToolView(tv);
  };
  document.addEventListener('visibilitychange', onVis);
  addEventListener('pointerdown', onVis, { passive: true });
  act?.toolOpen(true);
  saveToolView(tv);
  const hb = setInterval(onVis, 5000);
  return {
    // Возвращает секунды, если записано в статистику, иначе 0
    stop() {
      clearInterval(hb);
      document.removeEventListener('visibilitychange', onVis);
      removeEventListener('pointerdown', onVis);
      act?.toolOpen(false);
      onVis();
      const ms = toolViewMs(tv);
      saveToolView(null);
      // То, что уже записал секундомер, второй раз не засчитывается
      const now = Date.now(), sw = mergeSegs(app.store.sessions().filter((s) => s.src === 'stopwatch').map((s) => [s.start, s.end]));
      const ov = overlapMs([[tv.start, now]], sw);
      const clk = app.clock && (app.clock.bad || app.clock.jumps !== jumps0) ? 'jump' : '';
      return recordToolTime(app.store, toolId, tv.start, ms, now, { mode, overlapMs: ov, clk }) ? Math.max(0, ms - ov) / 1000 : 0;
    },
  };
}

export { fmtDur };
