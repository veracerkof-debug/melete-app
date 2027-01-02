// Сет-лист и сцена (логика — src/core/stage.js).
// setlistSheet — настройка сет-листа: порядок песен (↑ ↓) и у каждой песни свои настройки: темп и клик, отсчёт такта
// перед минусовкой, пэд в тональности, минусовка, сдвиг тональности, текст.
// openStage — сцена: весь экран, крупный текст с аккордами, внизу три большие кнопки: ← песня, ▶ / ■, песня →.
// ▶ включает всё, что задано у песни: клик, пэд, минусовку (после отсчёта); переход к следующей — клик и минусовка
// останавливаются, пэд плавно меняет тональность и звучит дальше (связка между песнями). Устойчивость: каждый звук
// включается отдельно и ошибка одного не останавливает остальные; место на сцене запоминается — после сбоя или
// перезапуска приложение предлагает вернуться; экран не гаснет; выход — с подтверждением.
import { holdScreen } from '../screenon.js';
import '../../ui/stage.css';
import '../../ui/stagefit.css';
import { t } from '../../i18n/index.js';
import { esc, sheet, snav, sw, toast, icons } from '../../ui/index.js';
import { lyricsHTML } from '../../music/lyrics.js';
import { keyLabel, shiftKey, parseNote } from '../../music/transpose.js';
import { itemOf, pickPatch, setItem, setSongs, setEntries, tracksOf, barSec, resumeOk, chordsAbove, TR_MAX, capoClamp, WORK, workEvent, toggleWorkSong, tapTempo } from '../stage.js';
import { keyChips } from './keychips.js';
import { getContext } from '../../audio/context.js';
import { normalizeArp, STYLES as ARP_STYLES, RATES as ARP_RATES } from '../../audio/arp.js';
import { createShowPads } from '../../audio/showpads.js';
import { KITS as DRUM_KITS, DEF_KIT, DEF_VEL } from '../../audio/stagepads.js';
import * as SM from '../../music/show.js';
import { DIRS, SENS, normalizeDrone } from '../../audio/drone.js';
import { saveEvent, liveEvents } from '../calendar.js';
import { setlistsOf } from '../metrosets.js';
import * as SLC from '../setlists.js';
import * as MF from '../mediafolders.js';
import { arrange, bindLayout, isEditing, scaleOf, tierOf } from '../../ui/layout.js';
import { effTier, envNow, has } from '../../ui/bigview.js';
import * as BG from './stagebig.js';
import { keyName as recKey, parseKey } from '../songinfo.js';
import { createShiftedEl, shiftOk, shiftClamp, shiftMode } from '../../audio/stagepitch.js';
import { metroForSession } from '../session.js';
import { log, logErr } from '../log.js';
import { SW_KEY, swRead, swMs, swToggle, swAuto, swReset, swText, swOpen } from '../stagetimer.js';
import { fileSongs } from '../files.js';
import { swipe, pinch } from '../../ui/gestures.js';
import { knobHTML as knobEl, bindKnobs, knobDrag } from '../../ui/knob.js';
import { onHold, holdMenu, buzz } from '../../ui/hold.js';
import { outBtnHTML, bindOutput, outRefresh } from './outputsheet.js';
import { feedOk } from '../feed.js';
import { attStrip, attSheet } from './setatt.js';
import { attCount } from '../setatt.js';
import { viewOf, setView, sceneHides, knobsFor, nextChordMode, CHORD_SHOW, SCENE_IDS } from '../stageview.js';
const fmtDur = (sec) => Math.floor(sec / 60) + ':' + String(Math.round(sec % 60)).padStart(2, '0');

const RESUME = 'melete.stage';
const I = {
  feed: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M7 9h10M7 12h6"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M5 19l1-4 9.5-9.5a2 2 0 0 1 3 3L9 18z"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="currentColor" stroke="none"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M15.5 5.5 8.5 12l7 6.5"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M8.5 5.5 15.5 12l-7 6.5"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 14.5l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9.5l6 6 6-6"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M10 5H6.5A1.5 1.5 0 0 0 5 6.5v11A1.5 1.5 0 0 0 6.5 19H10M14 8l4 4-4 4M18 12H9.5"/></svg>', // выход из сцены: стрелка из рамки (12.12.2026: крестик не читался как «выйти»)
  list: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/></svg>',
  sets: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 5.5h2v3H4zM4 11h2v3H4zM4 16.5h2v3H4z"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.7" fill="currentColor" stroke="none"/></svg>', // «⋯» верхнего ряда (14.12.2026)
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  pads: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
};
const songKeyOf = (s) => (s.key ? { pc: (parseNote(String(s.key)) || { pc: 0 }).pc, minor: /m$/.test(s.key), sharp: null } : null);
const evOf = (app, id) => (id === WORK ? workEvent(app.store.state.settings) : liveEvents(app.store.state).find((e) => e.id === id) || null);
// Сохранить пункт: событие — в календарь, рабочая сцена — в настройки
const persist = (app, ev) => { if (ev.id === WORK) app.store.save(); else saveEvent(app.store, ev); };
const audioFiles = (app) => (app.files ? app.files.list('audio').filter((r) => !r.stem && !r.show) : []); // без дорожек разделения
const EXIT_MS = 650; // удержание «Готово» до выхода со сцены
const safe = (what, fn) => { try { return fn(); } catch (e) { logErr('stage', e); toast(t('stage.err', { what: t('stage.' + what) })); return null; } };

/* ---------- настройка сет-листа ---------- */

// Сет-лист на компьютере (макет «Служение»): слева порядок песен с тональностью, темпом и готовностью, справа предпросмотр выбранной
// песни; «Все в одной тональности» — сдвиг `tr` каждой песни к тональности первой (обратимо: вторым нажатием сдвиги снимаются)
export const SAME_TR = (ev, songs, files) => {
  const its = songs.map((s) => itemOf(ev, s, files)), tgt = its[0] && its[0].key;
  return { its, tgt, on: its.length > 1 && its.every((x) => !x.baseKey || x.trUser === 0) === false };
};
export function sameKey(ev, songs, files, undo) {
  const { its, tgt } = SAME_TR(ev, songs, files);
  if (!tgt) return;
  its.forEach((x) => {
    if (!x.baseKey) return;
    if (undo) { setItem(ev, x.songId, { tr: 0 }); return; }
    if (x.baseKey.minor !== tgt.minor) return; // другой лад не трогаем: тональность мажора и минора не сводится сдвигом
    const d = ((tgt.pc - x.baseKey.pc + 18) % 12) - 6; // от тональности пункта (выбранной или основной)
    setItem(ev, x.songId, { tr: d });
  });
}
// Настройка сет-листа — общий редактор (screens/setlists.js): состав, порядок, быстрый выбор из библиотеки, настройки пунктов
export function setlistSheet(app, evId, onChange = () => {}) {
  import('./setlists.js').then((m) => m.setlistEditor(app, evId, { onChange }));
}

// Настройки одной песни в сет-листе
export function itemSheet(app, evId, songId, back) {
  const body = () => {
    const ev = evOf(app, evId), s = app.store.songById(songId);
    if (!ev || !s) return snav('');
    const it = itemOf(ev, s, audioFiles(app)), tracks = tracksOf(audioFiles(app), s.id);
    const step = (k, v, lab) => '<span class="stepper"><button type="button" data-sgst="' + k + '" data-d="-1" aria-label="' + esc(lab + ' −') + '">−</button><b class="num sgv">' + v + '</b>' +
      '<button type="button" data-sgst="' + k + '" data-d="1" aria-label="' + esc(lab + ' +') + '">+</button></span>';
    const row = (lab, right, sub = '') => '<div class="cell"><span class="grow">' + esc(lab) + (sub ? '<span class="bksub">' + esc(sub) + '</span>' : '') + '</span>' + right + '</div>';
    return snav(s.title) +
      '<div class="hdr">' + esc(t('stage.tempo')) + '</div><div class="group">' +
      row(t('stage.bpm'), step('bpm', it.bpm || '—', t('stage.bpm'))) +
      row(t('stage.click'), sw('sg:click', it.click, t('stage.click'))) +
      row(t('stage.count'), sw('sg:count', it.count, t('stage.count')), t('stage.countSub')) + '</div>' +
      '<div class="hdr">' + esc(t('stage.keyHdr')) + '</div><div class="group">' +
      (it.keys.length > 1 ? '<div class="cellcol"><div class="pickrow" role="group" aria-label="' + esc(t('stage.keyOf')) + '">' + keyChips(it, 'data-sgkp') + '</div></div>' : '') +
      row(t('stage.tr'), step('tr', (it.trUser > 0 ? '+' : '') + it.trUser, t('stage.tr')), it.key ? keyLabel(it.key) : t('stage.noKey')) +
      row(t('stage.capo'), step('capo', it.capo || '0', t('stage.capo')), it.capo && it.key ? t('stage.capoSub', { k: keyLabel(shiftKey(it.key, -it.capo)) }) : t('stage.capoHint')) +
      (it.key ? row(t('stage.pad'), sw('sg:pad', it.pad, t('stage.pad')), t('stage.padSub', { key: keyLabel(it.key) })) : '') + '</div>' +
      '<div class="hdr">' + esc(t('stage.track')) + '</div><div class="group">' +
      (tracks.length ? [['', t('stage.noTrack')], ...tracks.map((r) => [r.id, r.name])].map(([id, name]) => '<button class="cell" data-sgtr="' + esc(id) + '"><span class="grow">' + esc(name) + '</span>' +
        (it.track === id ? icons.check : '') + '</button>').join('') : '<div class="cell l2">' + esc(t('stage.noTracks')) + '</div>') + '</div>' +
      '<div class="hdr">' + esc(t('stage.noteHdr')) + '</div><div class="group"><label class="cell"><input class="inp left" data-sgnote maxlength="300" placeholder="' + esc(t('stage.notePh')) + '" aria-label="' + esc(t('stage.noteHdr')) + '" value="' + esc(it.note) + '"></label></div>' +
      '<div class="hdr">' + esc(t('stage.screen')) + '</div><div class="group">' + row(t('stage.text'), sw('sg:text', it.text, t('stage.text')), s.notes ? '' : t('stage.noText')) +
      row(t('stage.scroll'), sw('sg:scroll', it.scroll, t('stage.scroll')), it.track ? t('stage.scrollTrack') : t('stage.scrollDur')) +
      (it.track ? '' : row(t('stage.dur'), step('dur', fmtDur(it.dur), t('stage.dur')), t('stage.durSub'))) + '</div>';
  };
  const save = (patch) => { const ev = evOf(app, evId); if (!ev) return; setItem(ev, songId, patch); persist(app, ev); };
  sheet(body, (el, sh) => {
    el.addEventListener('change', (e) => {
      if (e.target.matches('[data-sgnote]')) { save({ note: e.target.value.trim() || null }); return; }
      const k = e.target.dataset.sw;
      if (k && k.startsWith('sg:')) { save({ [k.slice(3)]: e.target.checked }); sh.update(); }
    });
    el.addEventListener('click', (e) => {
      const ev = evOf(app, evId), s = app.store.songById(songId);
      if (!ev || !s) return;
      let b;
      const it = itemOf(ev, s, audioFiles(app));
      if ((b = e.target.closest('[data-sgst]'))) {
        const d = +b.dataset.d;
        if (b.dataset.sgst === 'bpm') save({ bpm: (it.bpm || 90) + d * (e.shiftKey ? 10 : 1) });
        else if (b.dataset.sgst === 'capo') save({ capo: capoClamp(it.capo + d) });
        else if (b.dataset.sgst === 'dur') save({ dur: Math.max(0, it.dur + d * (e.shiftKey ? 60 : 15)) });
        else save({ tr: Math.max(-TR_MAX, Math.min(TR_MAX, it.trUser + d)) });
        sh.update();
      } else if ((b = e.target.closest('[data-sgkp]'))) { save(pickPatch(s, b.dataset.sgkp)); sh.update(); }
      else if ((b = e.target.closest('[data-sgtr]'))) { save({ track: b.dataset.sgtr }); sh.update(); }
    });
  }, { onClose: back });
}

/* ---------- сцена ---------- */

let cur = null; // открытая сцена

// Тональность записи: выбранная человеком → разбор компьютера → автоопределение на устройстве
const recKeyOf = (r) => (!r ? '' : r.ukey && !r.ukeyAuto ? r.ukey : r.ana && r.ana.pc != null ? recKey(r.ana.pc, !!r.ana.minor) : r.ukey || '');
// Шторки тональности песни и записи — один вид (28.12.2026): крупно «что звучит» с − / + по полутону, ниже 12 тональностей сеткой 6×2, как пэды сцены.
// Точкой отмечена исходная тональность
const KROOTS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const keyGrid = (attr, { on = -1, orig = -1, minor = false, label = '', val = (pc, name) => name, off = false } = {}) => '<div class="kgrid" role="group" aria-label="' + esc(label) + '">' +
  KROOTS.map((n, pc) => { const name = n + (minor ? 'm' : ''); return '<button type="button" class="kgkey' + (on === pc ? ' on' : '') + (orig === pc ? ' orig' : '') + '" ' + attr + '="' + esc(val(pc, name)) + '" aria-pressed="' + (on === pc) + '"' + (off ? ' disabled' : '') + '>' + esc(name) + '</button>'; }).join('') + '</div>';
const keyHero = (name, sub, down, up, off = false) => '<div class="kghero"><button type="button" class="kgstep" ' + down + ' aria-label="' + esc(t('stage.semiDown')) + '"' + (off ? ' disabled' : '') + '>−</button>' +
  '<div class="kgnow" aria-live="polite"><b>' + esc(name) + '</b><span>' + esc(sub) + '</span></div><button type="button" class="kgstep" ' + up + ' aria-label="' + esc(t('stage.semiUp')) + '"' + (off ? ' disabled' : '') + '>+</button></div>';
const keyMode = (attr, minor) => '<div class="seg" role="group">' + [[0, 'stage.keyMaj'], [1, 'stage.keyMin']].map(([v, k]) => '<button type="button" ' + attr + '="' + v + '" aria-pressed="' + (minor === !!v) + '">' + esc(t(k)) + '</button>').join('') + '</div>';
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);

export function openStage(app, evId, i = 0) {
  if (cur) cur.close(true);
  const ev0 = evOf(app, evId);
  if (!ev0 || (evId !== WORK && !setEntries(ev0, app.store.songById).length)) { toast(t('stage.empty')); return; }
  holdScreen('stage', true);
  const audio = app.audio, drone0 = { pc: app.device.drone.pc, chord: app.device.drone.chord }, metro0 = audio.metro.cfg;
  const S = { i, playing: false, padOn: false, el: null, timers: [], track: null, url: '', offBeat: null, fs: +(sessionStorage.getItem('melete.stage.fs') || 0) || 26,
    night: sessionStorage.getItem('melete.stage.night') === '1', fsUser: sessionStorage.getItem('melete.stage.fsu') === '1', scrollRaf: 0, scrollPaused: false, userScrollAt: 0, startedAt: 0, lastTop: -1 };
  // барабанные пэды с залом и эхом, темп по касанию, блокировка (слово автора 22.11.2026: один экран, управляющий всем)
  const ss = (k, d) => { try { const v = sessionStorage.getItem('melete.stage.' + k); return v == null ? d : v; } catch { return d; } };
  const sset = (k, v) => { try { sessionStorage.setItem('melete.stage.' + k, v); } catch { /* */ } };
  Object.assign(S, { eng: null, held: new Map(), freeBpm: +ss('freeBpm', 0) || 0, freeKey: null, view: ss('view', 'text'), score: null, scoreId: '', scoreKind: null, showPads: true, space: +ss('space', 0.6), echo: +ss('echo', 0), taps: [], locked: false, hushed: false, fade: 0 });
  // набор драм-пэдов и сила удара (слово автора 26.11.2026): умолчание — электронные, сила 60 %; хранится в настройках
  { const d = app.store.state.settings.stageDrums || {}; S.kit = DRUM_KITS.includes(d.kit) ? d.kit : DEF_KIT; S.vel = d.vel > 0 && d.vel <= 1 ? d.vel : DEF_VEL; }
  const saveDrums = () => { app.store.state.settings.stageDrums = { kit: S.kit, vel: S.vel }; app.store.save(); };
  const pedalMode = () => (app.store.state.settings.stagePedal === 'song' ? 'song' : 'page'); // педаль листает страницу или песню
  const list = () => { const ev = evOf(app, evId); return ev ? setEntries(ev, app.store.songById) : []; }; // песни и особые пункты (отрывок, заметка) по порядку
  const item = () => { const ev = evOf(app, evId), s = list()[S.i]; return ev && s ? { s, it: itemOf(ev, s, audioFiles(app)) } : null; };
  const remember = () => { try { localStorage.setItem(RESUME, JSON.stringify({ ev: evId, i: S.i, at: Date.now() })); } catch { /* приватный режим */ } };

  const clearTimers = () => { S.timers.forEach(clearTimeout); S.timers = []; };
  const stopTrack = () => { if (S.track) { try { S.track.pause(); } catch { /* */ } S.track = null; } if (S.url) { URL.revokeObjectURL(S.url); S.url = ''; } };
  const stopClick = () => safe('click', () => { if (audio.metro.running) audio.metro.stop(); });
  const stopPad = (fade) => safe('pad', () => { audio.drone.stop(fade); S.padOn = false; });
  // темп: идёт метроном — его; иначе темп пункта сет-листа (метроном выключен — его настройка к песне не относится)
  const curBpm = () => (audio.metro.running && audio.metro.cfg && audio.metro.cfg.bpm) || (item() && item().it.bpm) || S.freeBpm || (audio.metro.cfg && audio.metro.cfg.bpm) || 90;
  // «Звуки» (раздел пульта, слово автора 22.11.2026): банки и пады те же, что в инструменте «Звуки»; ударные — готовый банк.
  // Движок создаётся при первом касании, узлы — один раз (ошибка не ломает остальное)
  const sd = () => { const o = app.device.show || (app.device.show = {}); if (!o.banks || !o.drumsSeeded) Object.assign(o, SM.normalizeShow(o)); return o; };
  const bank = () => SM.bankOf(sd(), S.bank || undefined);
  // Свои уровни сцены (слово автора 22.11.2026): метроном, пэд, звуки, минусовка — только на сцене, общая громкость приложения не меняется.
  // Метроном и пэд — через местный уровень шины (mixer.override: только в памяти, на выходе из сцены снимается); звуки — выход их движка; минусовка — её элемент
  const MIXES = [['metro', 'metro'], ['pad', 'drone'], ['sounds', null], ['track', null], ['player', null]];
  const mixSet = () => app.store.state.settings.stageMix || (app.store.state.settings.stageMix = {});
  const mixVal = (k) => {
    const m = mixSet();
    if (m[k] != null) return m[k];
    if (k === 'metro' || k === 'pad') { // исходный уровень шины запоминаем до своей правки, чтобы общий ползунок не накладывался на него дважды
      const mb = S.mb || (S.mb = {});
      if (mb[k] == null) mb[k] = Math.round((audio.mixer.value(k === 'pad' ? 'drone' : 'metro') || 0) * 100);
      return mb[k];
    }
    if (k === 'sounds') return 85;
    const v = audio.mixer && audio.mixer.elementVolume ? audio.mixer.elementVolume('media') : 1;
    return Math.round((Number.isFinite(v) ? v : 1) * 100);
  };
  // Общая громкость сцены — тонкий ползунок у края экрана, всегда под рукой: множитель поверх четырёх уровней (узлы те же, правка — параметром)
  const allVal = () => { const a = mixSet().all; return a == null ? 100 : a; };
  const effVal = (k) => mixVal(k) * allVal() / 100;
  const mixApply = (k) => safe('mix', () => {
    const v = effVal(k), bus = (MIXES.find((x) => x[0] === k) || [])[1];
    if (bus) audio.mixer.override(bus, v / 100);
    else if (k === 'sounds') { if (S.eng) S.eng.setLevel(v); }
    else if (k === 'player') { if (S.pl && S.pl.el) S.pl.el.volume = Math.max(0, Math.min(1, v / 100)); }
    else if (S.track) S.track.volume = Math.max(0, Math.min(1, v / 100));
  });
  // «Громкости как в приложении» (прежняя кнопка шторки «Уровни», шторки больше нет — слово автора 20.12.2026: крутилки заменяют панель звука)
  const mixReset = () => {
    app.store.state.settings.stageMix = {}; app.store.save();
    MIXES.forEach(([, bus]) => { if (bus) safe('mix', () => audio.mixer.override(bus, null)); }); // снова общая громкость приложения
    S.mb = {};
    if (S.eng) safe('mix', () => S.eng.setLevel(mixVal('sounds')));
    if (S.track) S.track.volume = Math.max(0, Math.min(1, mixVal('track') / 100));
    if (S.pl && S.pl.el) S.pl.el.volume = Math.max(0, Math.min(1, mixVal('player') / 100));
    log('stage', 'сцена: громкости — как в приложении');
    paintBar();
    toast(t('stage.mixResetDone'));
  };
  // Крутилки громкости на экране сцены (слово автора 22.11.2026): общая, метроном, пэд (дрон), драм-пэды и звуки, медиа (минусовка и плеер).
  // Те же четыре уровня, что в «Уровнях», плюс множитель «общая»; узлы звука не трогаем — только параметры
  // «Арп» и «Глайд» — уровни арпеджио и глайдера пэда (0…1 в app.device.drone.arp), на крутилке — проценты
  const knobVal = (k) => (k === 'all' ? allVal() : k === 'media' ? mixVal('track') : k === 'arp' ? Math.round(arpState().lvl * 100) : k === 'glide' ? Math.round(arpState().glide.lvl * 100) : mixVal(k));
  const knobSet = (k, v) => {
    v = Math.max(0, Math.min(100, Math.round(v)));
    const m = mixSet();
    if (k === 'arp' || k === 'glide') { const a = arpState(); if (k === 'arp') a.lvl = v / 100; else a.glide.lvl = v / 100; safe('arp', () => audio.arp.sync()); return v; } // плавно, параметром
    if (k === 'all') { m.all = v; MIXES.forEach(([x]) => mixApply(x)); }
    else if (k === 'media') { m.track = v; m.player = v; mixApply('track'); mixApply('player'); }
    else { m[k] = v; mixApply(k); }
    return v;
  };
  const RING = 'M9.98 34.02A17 17 0 1 1 34.02 34.02';
  const knobHTML = (k, main = false) => { const v = knobVal(k), lb = esc(t('stage.k.' + k)); return '<div class="sgkn' + (main ? ' main' : '') + '"><div class="sgknob" data-sgkn="' + k + '" role="slider" tabindex="0" aria-label="' + lb + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + v + '">' +
    '<svg viewBox="0 0 44 44" aria-hidden="true"><path class="kt" pathLength="100" stroke-dasharray="99 100" d="' + RING + '"/><path class="kv" pathLength="100" stroke-dasharray="' + v * 0.99 + ' 100" d="' + RING + '"/></svg><b>' + v + '</b></div><span>' + lb + '</span></div>'; };
  const paintKnob = (kn, v) => { kn.setAttribute('aria-valuenow', v); kn.querySelector('.kv').setAttribute('stroke-dasharray', v * 0.99 + ' 100'); kn.querySelector('b').textContent = v; };
  const paintBar = () => { if (S.el) S.el.querySelectorAll('[data-sgkn]').forEach((kn) => paintKnob(kn, knobVal(kn.dataset.sgkn))); };
  // Нижняя полоса (слово автора 20.12.2026: «Крутилки вообще должны заменить панель звука… Общая крутилка звука будет самая большая из всех»):
  // «Общая» — слева, всегда на месте и крупнее всех; остальные уровни прежней шторки «Уровни» — рядом, одной строкой, не помещаются — листаются вбок
  const KNOB_DEV = ['arp', 'glide']; // хранятся в app.device (пэд), а не в настройках сцены
  // Свободный плеер (слово автора 22.11.2026: фоновое пианино и всякое такое): любая запись медиатеки, независимо от песни и минусовки;
  // играет, пока не остановят или не выйдут со сцены; громкость — «Плеер» в «Уровнях» (и общая громкость сцены)
  const plStop = () => { const p = S.pl; S.pl = null; if (p) { try { p.el.pause(); } catch { /* */ } if (p.destroy) p.destroy(); try { if (p.url) URL.revokeObjectURL(p.url); } catch { /* */ } } };
  const PLK = 'melete.stage.player'; // выбранная запись плеера помнится: на сцене он всегда готов — касание ▶ и играет
  const plLoad = (r, go = false, pos = 0) => safe('player', () => {
    if (!r || !r.blob) return;
    plStop();
    // сдвиг тональности записи (r.stageShift, полутоны): идёт на движке медиатеки, снаружи — как обычный элемент; не вышло — обычный плеер без сдвига
    const sh = r.stageShift ? shiftClamp(r.stageShift) : 0, bus = sh && shiftOk(r) && S.plNoShift !== r.id ? audio.bus('media') : null;
    if (bus) {
      const stream = shiftMode(r) === 'stream'; // длинная запись — потоком, без раскодирования в память
      if (stream) log('stage', 'сдвиг записи потоком (длинная): ' + Math.round(r.dur || 0) + ' с');
      const cur = createShiftedEl(bus, r.blob, sh, { pos, stream, onFail: (why) => {
        logErr('stage', 'сдвиг записи не вышел' + (stream ? ' (поток)' : '') + ': ' + why);
        if (S.pl && S.pl.id === r.id) { const e = S.pl.el, at = e.currentTime; S.plNoShift = r.id; toast(t('stage.shiftFail')); plLoad(r, go, at); }
      } }), el = cur.el;
      el.volume = Math.max(0, Math.min(1, effVal('player') / 100));
      if (S.plRate && S.plRate !== 1) el.playbackRate = S.plRate;
      el.onended = () => { if (S.pl && S.pl.el === el) { S.pl.ended = true; render(); } };
      S.pl = { el, url: '', id: r.id, name: r.name || '', destroy: cur.destroy };
      keyAuto(r);
      try { localStorage.setItem(PLK, r.id); } catch { /* */ }
      if (go) { const pr = el.play(); if (pr && pr.catch) pr.catch((e) => logErr('stage', e)); }
      return;
    }
    const url = URL.createObjectURL(r.blob), el = new Audio(url);
    el.volume = Math.max(0, Math.min(1, effVal('player') / 100));
    if (S.plRate && S.plRate !== 1) { try { el.preservesPitch = true; el.playbackRate = S.plRate; } catch { /* */ } }
    el.onended = () => { if (S.pl && S.pl.el === el) { S.pl.ended = true; render(); } };
    el.onerror = () => { logErr('stage', 'player ' + (r.name || '')); if (go || el.dataset.tried) toast(t('stage.err', { what: t('stage.player') })); }; // при открытии сцены молчим — скажет при ▶
    S.pl = { el, url, id: r.id, name: r.name || '' };
    keyAuto(r);
    try { localStorage.setItem(PLK, r.id); } catch { /* */ }
    if (go) { const pr = el.play(); if (pr && pr.catch) pr.catch((e) => logErr('stage', e)); }
  });
  const plPlay = (r) => plLoad(r, true);
  const plToggle = () => {
    if (!S.pl || !S.pl.el) { plSheet(); return; } // записи ещё нет — выбрать
    const el = S.pl.el;
    if (!audio.unlock()) { toast(t('stage.noAudio')); return; }
    if (!el.paused && !S.pl.ended) { el.pause(); return; }
    if (S.pl.ended || (el.duration > 0 && el.currentTime >= el.duration - 0.05)) { el.currentTime = 0; S.pl.ended = false; }
    el.dataset.tried = '1';
    const pr = el.play(); if (pr && pr.catch) pr.catch((e) => { logErr('stage', e); toast(t('stage.err', { what: t('stage.player') })); });
  };
  const plSeekTo = (frac) => { const el = S.pl && S.pl.el; if (el && el.duration > 0) { el.currentTime = Math.max(0, Math.min(1, frac)) * el.duration; if (S.pl) S.pl.ended = false; } };
  // тональность записи (по разбору) — рядом с названием: на сцене это иногда важнее всего
  const fileKey0 = (id) => { const r = id && app.files ? app.files.get(id) : null; if (r && S.detecting === r.id) return '…'; return recKeyOf(r); };
  // с учётом сдвига записи: «A♭m +2» — звучит в B♭m
  const fileKey = (id) => {
    const k = fileKey0(id), r = id && app.files ? app.files.get(id) : null, n = r && r.stageShift ? shiftClamp(r.stageShift) : 0;
    if (!n || !k || k === '…') return k;
    const q = parseKey(k), tag = ' (' + (n > 0 ? '+' : '') + n + ')';
    return q ? recKey((q.pc + n + 120) % 12, q.minor) + tag : k + tag;
  };
  // арпеджиатор и глайдер пэдов фона (слово автора 26.11.2026): рядом с метрономом, касание — вкл/выкл; настройки — в инструменте «Дрон»
  const arpState = () => { const d = app.device.drone; d.arp = normalizeArp(d.arp); return d.arp; };
  // у метронома слева мелкие кнопки пэдов (слово автора 26.11.2026): арпеджиатор, глайдер, волна громкости и настройки пэдов — быстрый вход, без долгого нажатия
  // шестерёнка с зубцами (слово автора 14.12.2026: прежний значок «солнышком» не читался как настройки)
  const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke-linejoin="round" d="M19.6 12.7L21.8 14L20.3 17.5L17.8 16.9L16.9 17.8L17.5 20.3L14 21.8L12.7 19.6L11.3 19.6L10 21.8L6.5 20.3L7.1 17.8L6.2 16.9L3.7 17.5L2.2 14L4.4 12.7L4.4 11.3L2.2 10L3.7 6.5L6.2 7.1L7.1 6.2L6.5 3.7L10 2.2L11.3 4.4L12.7 4.4L14 2.2L17.5 3.7L16.9 6.2L17.8 7.1L20.3 6.5L21.8 10L19.6 11.3Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const WAVE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12c2.5-8 5.5-8 8 0s5.5 8 8 0 3-5 4-5"/></svg>';
  const waveState = () => { const fx = audio.mixer.fx && audio.mixer.fx('drone'); return !!(fx && fx.trem > 0); };
  // горит, только пока звучит пэд: арп и глайд играют вместе с ним; включённые, но без пэда — «заряжены» (пунктирная рамка)
  const arpCls = (v) => (v ? (droneOn() ? ' on' : ' armed') : '');
  const arpBtns = () => { const a = arpState(), w = waveState(); return '<span class="sgap" role="group" aria-label="' + esc(t('stage.arpGroup')) + '"><button class="sgic txt sgab' + arpCls(a.on) + '" data-sgap="arp" aria-pressed="' + a.on + '">' + esc(t('stage.arp')) + '</button>' +
    '<button class="sgic txt sgab' + arpCls(a.glide.on) + '" data-sgap="glide" aria-pressed="' + a.glide.on + '">' + esc(t('stage.glide')) + '</button>' +
    '<button class="sgic sgab ic' + (w ? ' on' : '') + '" data-sgap="wave" aria-pressed="' + w + '" aria-label="' + esc(t('stage.wave')) + '">' + WAVE + '</button>' +
    '<button class="sgic sgab ic" data-sgap="set" aria-label="' + esc(t('stage.padSet')) + '">' + GEAR + '</button>' + regsHTML() + stepsHTML() + '</span>'; };
  // регистры пэда — в одном ряду с Арп / Глайд / волной / настройками (слово автора 06.12.2026): низ, середина, верх
  const regsHTML = () => { const L = normalizeDrone(app.device.drone).layers || {}; return '<span class="sgseg" role="group" aria-label="' + esc(t('big.octaves')) + '">' + [2, 3, 4].map((o) => '<button class="sgchip sgreg' + (L[o] ? ' on' : '') + '" data-bg="oct:' + o + '" aria-pressed="' + !!L[o] + '">' + esc(t('big.reg.' + o)) + '</button>').join('') + '</span>'; };
  // ступени громкости пэда прямо на сцене (слово автора 14.12.2026): куплет — тихо, припев — средне, пик — громко; одно касание,
  // переход плавный, ~1,6 с (audio/drone.js step). Работает и при выключенном пэде: следующий старт — уже на этой ступени
  const stepsHTML = () => { const lv = normalizeDrone(app.device.drone).lvl; return '<span class="sgseg sgsteps" role="group" aria-label="' + esc(t('stage.step')) + '">' + [0, 1, 2].map((n) => '<button class="sgchip' + (lv === n ? ' on' : '') + '" data-sgstep="' + n + '" aria-pressed="' + (lv === n) + '">' + esc(t('stage.step.' + n)) + '</button>').join('') + '</span>'; };
  // Блок «Пэд: управление» (слово автора 26.11.2026): мелко — ряд кнопок; крупно (ступени l, xl) — ещё громкости, рисунок и ритм арпеджиатора, эхо и подвижность глайдера.
  // Свой блок раскладки: двигается, ставится рядом, растягивается и скрывается как остальные
  const padfxHTML = () => {
    const a = arpState(), d = app.device.drone, pct = (v) => Math.round(v * 100);
    const sl = (k, label, v, min, max, step) => '<label class="sgpfs"><span>' + esc(label) + '</span><input type="range" class="sgrng" data-pfx="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '" aria-label="' + esc(label) + '"><b class="num">' + pct(v) + '</b></label>';
    // уровни (пэд, арпеджио, глайдер) — крутилки, как все громкости сцены (20.12.2026); эхо и подвижность глайдера — не громкость, остаются ползунками
    const kv = (k, label, v, step, def) => knobEl({ attr: 'data-pfx', k, label: esc(label), v, min: 0, max: 1, step, text: pct(v) + '', def });
    const chips = (attr, list, cur, label) => '<div class="sgpfc" role="group">' + list.map((k) => '<button class="sgchip' + (cur === k ? ' on' : '') + '" ' + attr + '="' + esc(k) + '" aria-pressed="' + (cur === k) + '">' + esc(label(k)) + '</button>').join('') + '</div>';
    return '<div class="sgpfx">' + arpBtns() + (isBig('padfx') ? '<div class="sgpfx-more">' +
      '<div class="knobs sgpfk">' + kv('vol', t('stage.pfx.vol'), d.vol == null ? 0.7 : d.vol, 0.01, 0.7) + (a.on ? kv('alvl', t('stage.pfx.arpLvl'), a.lvl, 0.025, a.lvl) : '') + (a.glide.on ? kv('glvl', t('stage.pfx.glideLvl'), a.glide.lvl, 0.025, a.glide.lvl) : '') + '</div>' +
      (a.on ? chips('data-pfx-sty', ARP_STYLES, a.style, (k) => t('stage.st.' + k)) + chips('data-pfx-rate', Object.keys(ARP_RATES), a.rate, (k) => k) : '') +
      (a.glide.on ? sl('gecho', t('stage.pfx.echo'), a.glide.echo, 0, 1, 0.05) + sl('gbusy', t('stage.pfx.busy'), a.glide.busy, 0, 1, 0.05) : '') +
      BG.padfxBig(bc) + '</div>' : '') + '</div>';
  };
  const plHTML = () => {
    const el = S.pl && S.pl.el, playing = !!(el && !el.paused && !S.pl.ended), d = el && el.duration > 0 ? el.duration : 0;
    return '<div class="sgplayer" role="group" aria-label="' + esc(t('stage.player')) + '">' +
      '<div class="sgplseek" data-sgplseek role="slider" aria-label="' + esc(t('stage.seek')) + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + (d ? Math.round(el.currentTime / d * 1000) / 10 : 0) + '%"></i><span>' + esc(S.pl ? S.pl.name : t('stage.plPick')) + '</span><em class="num">' + (el ? fmtDur(el.currentTime || 0) + (d ? ' / ' + fmtDur(d) : '') : '') + '</em></div>' +
      // тональность записи: по разбору компьютера или вручную (касание — выбрать); нет ни того ни другого — «—»
      (S.pl ? '<button class="sgic txt sgtrk num" data-sgpl="key" aria-label="' + esc(t('stage.trackKey')) + '">' + esc(fileKey(S.pl.id) || '—') + '</button>' : '') +
      '<button class="sgic" data-sgpl="pp" aria-pressed="' + playing + '" aria-label="' + esc(t(playing ? 'stage.plPause' : 'stage.plPlay')) + '">' + (playing ? '❚❚' : I.play) + '</button>' +
      '<button class="sgic txt" data-sgpl="pick" aria-label="' + esc(t('stage.player')) + '">♫</button></div>' + BG.playerBig(bc);
  };
  // Тональность записи — автоматически (слово автора 06.12.2026): модель S-KEY (0,3 МБ) на устройстве, один раз на запись; результат — r.ukey с пометкой
  // «авто» (правится вручную). Короткие записи — сами, в тишине, чуть позже загрузки в плеер; длинные — кнопкой «Определить» (разбор тяжёлый для слабых телефонов)
  // range — { from, sec }: определять по отрывку (слово автора 12.12.2026: «пусть будет по отрывку, но определение точно»); нет — по всей записи (большой файл — кусок из середины).
  // Нет модели (веб, не загрузилась) или она отказала — запасной путь: хрома со строем (songanalyze.js), с отметкой «~» в журнале; человек всегда видит ответ
  const keyDetect = async (r, manual = false, range = null) => {
    if (!r || S.detecting) return;
    const rec = app.files.get(r.id), blob = rec && rec.blob;
    if (!blob) { log('stage', 'тональность записи: нет файла в памяти', 'w'); if (manual) toast(t('stage.keyNone')); return; }
    S.detecting = r.id; render();
    const t0 = performance.now(), dur = r.dur || 0, how = (manual ? 'кнопка' : 'авто') + (range ? ' · отрывок ' + Math.round(range.from) + '+' + Math.round(range.sec) + ' с' : ' · вся запись');
    const rg = range ? { from: range.from, sec: range.sec, dur } : null;
    let a = null, via = 'S-KEY';
    try {
      const mod = await import('../../audio/mir.js');
      if (mod.mirSupported()) {
        const job = mod.analyzeMir(blob, { what: ['key'], dur, range: rg }); // большой файл — по куску (songanalyze.js: midSlice)
        let tm = 0; // модель не отвечает дольше 30 с (не загрузилась, воркер завис) — не ждём вечно: запасная хрома
        const stuck = new Promise((_, rej) => { tm = setTimeout(() => { try { job.cancel(); } catch { /* уже закончено */ } rej(new Error('S-KEY не ответил за 30 с')); }, 30000); });
        try { a = await Promise.race([job.promise, stuck]); } finally { clearTimeout(tm); }
      }
      else via = 'хрома (нет модели)';
    } catch (e) { log('stage', 'S-KEY не сработал: ' + ((e && (e.reason || e.message)) || e) + ' · ' + how, 'w'); via = 'хрома (запасной путь)'; }
    try {
      if (!(a && a.key && a.key.pc != null)) { const m = await import('../../core/songanalyze.js'); a = await m.analyzeAudio(blob, { mid: { dur }, range: rg }); if (via === 'S-KEY') via = 'хрома (S-KEY без ответа)'; }
      if (a && a.key && a.key.pc != null) { r.ukey = recKey(a.key.pc, !!a.key.minor); if (manual) delete r.ukeyAuto; else r.ukeyAuto = true; await app.files.save(r); log('stage', 'тональность записи: ' + r.ukey + ' · ' + via + ' · ' + how + ' · ' + Math.round(blob.size / 1048576) + ' МБ, ' + Math.round(dur) + ' с · ' + Math.round(performance.now() - t0) + ' мс'); if (manual) toast(t('stage.keyFound', { k: r.ukey })); }
      else { log('stage', 'тональность записи не найдена · ' + how + ' · ' + Math.round(blob.size / 1048576) + ' МБ · ' + Math.round(performance.now() - t0) + ' мс', 'w'); if (manual) toast(t('stage.keyNone')); }
    } catch (e) {
      log('stage', 'тональность записи не определена: ' + ((e && (e.reason || e.message)) || e) + ' · ' + how + ' · ' + Math.round(blob.size / 1048576) + ' МБ · ' + Math.round(performance.now() - t0) + ' мс', 'w');
      toast(t(e && e.reason === 'toobig' ? 'stage.keyBig' : 'stage.keyNone'));
    }
    finally { r.keyTried = true; S.detecting = ''; render(); }
  };
  const keyAuto = (r) => {
    if (!r || r.keyTried || fileKey(r.id) || !(r.dur > 0 && r.dur <= 480)) return; // уже известна, пробовали или длиннее 8 минут — только кнопкой
    setTimeout(() => { if (S.el && S.pl && S.pl.id === r.id && !(S.pl.el && !S.pl.el.paused) && !S.playing && !audio.metro.running) keyDetect(r); }, 4000);
  };
  const keySheet = (id) => {
    const r = id && app.files ? app.files.get(id) : null; if (!r) return;
    let srcOpen = !recKeyOf(r), mn = /m$/.test(recKeyOf(r));
    const cur = () => parseKey(recKeyOf(r)); // { pc, minor } или null
    const minor = () => { const c = cur(); return c ? c.minor : mn; };
    // сдвиг записи в тональность pc: ближайший, −6…+5 (человек выбирает тональность, а не считает полутона)
    const shiftFor = (pc) => { const c = cur(); return c ? ((pc - c.pc + 18) % 12) - 6 : 0; };
    const nameOf = (pc) => KROOTS[(pc + 120) % 12] + (minor() ? 'm' : '');
    const body = () => {
      const c = cur(), n = shiftClamp(r.stageShift), ok = shiftOk(r);
      return snav(t('stage.trackKey'), { right: '<button class="link b r" data-close>' + esc(t('ui.done')) + '</button>' }) +
        '<div class="group kgbox">' + keyHero(c ? nameOf(c.pc + n) : n ? signed(n) : '—', !ok ? t('stage.shiftBig') : !c ? t('stage.keyAsk') : n ? t('stage.shiftFrom', { n: signed(n), k: nameOf(c.pc) }) : t('stage.shiftNone'), 'data-uksh="-1"', 'data-uksh="1"', !ok) +
        (c ? keyGrid('data-ukto', { on: (c.pc + n + 120) % 12, orig: c.pc, minor: minor(), label: t('stage.playIn'), off: !ok }) : '') +
        '<button type="button" class="kgreset" data-ukto0' + (n ? '' : ' disabled') + '>' + esc(t('stage.shiftReset')) + '</button></div>' +
        '<div class="group kgsrc"><button type="button" class="cell" data-uksrc aria-expanded="' + srcOpen + '"><span class="grow">' + esc(t('stage.recIn')) + '</span><b class="kgval">' + esc(c ? nameOf(c.pc) : '—') + '</b><i class="kgch' + (srcOpen ? ' up' : '') + '">' + I.down + '</i></button>' +
        (srcOpen ? '<div class="kgbox">' + keyGrid('data-uk', { on: c ? c.pc : -1, minor: minor(), label: t('stage.recIn') }) + keyMode('data-ukm', minor()) + '</div>' +
          '<button class="cell act" data-ukdet><span class="grow">' + esc(t('stage.keyDetect')) + '</span></button><button class="cell act" data-ukdetx><span class="grow">' + esc(t('stage.keyDetectPart')) + '<span class="bksub">' + esc(t('stage.keyDetectPartHint')) + '</span></span></button>' +
          (r.ukey ? '<button class="cell act" data-ukclear><span class="grow">' + esc(t('stage.keyClear')) + '</span></button>' : '') : '') + '</div>';
    };
    const save = () => { Promise.resolve(app.files.save(r)).catch((e) => logErr('stage', e)); };
    sheet(body, (el, sh) => el.addEventListener('click', (e) => {
      const k = e.target.closest('[data-uk]'), m = e.target.closest('[data-ukm]'), bs = e.target.closest('[data-uksh],[data-ukto],[data-ukto0]');
      if (bs) {
        // сдвиг записи на полутоны (темп не меняется): уже идёт на движке — параметром, на лету; нет — запись перезагружается с того же места
        const n = shiftClamp(bs.dataset.ukto != null ? shiftFor(KROOTS.indexOf(bs.dataset.ukto.replace(/m$/, ''))) : bs.dataset.ukto0 != null ? 0 : (r.stageShift || 0) + +bs.dataset.uksh);
        if (n && !shiftOk(r)) { toast(t('stage.shiftBig')); return; }
        if (n) r.stageShift = n; else delete r.stageShift;
        if (S.plNoShift === r.id) S.plNoShift = '';
        save();
        const live = S.pl && S.pl.id === r.id ? S.pl : null;
        if (live) { if (live.el.setSemi) live.el.setSemi(n); else if (n) plLoad(r, !live.el.paused && !live.ended, live.el.currentTime); }
        log('stage', 'сдвиг записи ' + n + ' пт · ' + (live && live.el.setSemi ? 'на лету' : 'с перезагрузкой'));
        sh.update(); render();
      } else if (e.target.closest('[data-uksrc]')) { srcOpen = !srcOpen; sh.update(); }
      else if (k) { r.ukey = k.dataset.uk; delete r.ukeyAuto; save(); sh.update(); }
      else if (m) { const c = cur(); mn = m.dataset.ukm === '1'; if (c) { r.ukey = recKey(c.pc, mn); delete r.ukeyAuto; save(); } sh.update(); }
      else if (e.target.closest('[data-ukclear]')) { delete r.ukey; delete r.ukeyAuto; r.keyTried = false; save(); sh.update(); }
      else if (e.target.closest('[data-ukdet]')) { sh.close(); keyDetect(r, true); }
      else if (e.target.closest('[data-ukdetx]')) { const at = S.pl && S.pl.id === r.id && S.pl.el ? S.pl.el.currentTime : 0; sh.close(); keyDetect(r, true, { from: Math.max(0, at - 15), sec: 90 }); }
    }), { onClose: () => render() });
  };
  const plPaint = () => {
    const bar = S.el && S.el.querySelector('.sgplseek'), el = S.pl && S.pl.el; if (!bar || !el) return;
    const d = el.duration > 0 ? el.duration : 0;
    bar.firstChild.style.width = (d ? Math.round(el.currentTime / d * 1000) / 10 : 0) + '%';
    bar.querySelector('em').textContent = fmtDur(el.currentTime || 0) + (d ? ' / ' + fmtDur(d) : '');
    const pp = S.el.querySelector('[data-sgpl="pp"]'), on = !el.paused && !S.pl.ended;
    if (pp && pp.getAttribute('aria-pressed') !== String(on)) { pp.setAttribute('aria-pressed', String(on)); pp.innerHTML = on ? '❚❚' : I.play; }
  };
  { const sid = (() => { try { return localStorage.getItem(PLK); } catch { return null; } })(), r = sid && app.files ? app.files.get(sid) : null; if (r) plLoad(r, false); }
  let plCat = 'all'; // папка медиатеки в выборе записи плеера
  const plSheet = () => {
    const fl = () => MF.foldersOf(app.store.state.settings), pool = () => audioFiles(app);
    const files0 = () => { const f = fl(); return pool().filter((x) => (plCat === 'all' ? !x.show && (!x.dict || MF.catOf(x, f) !== 'dict') : MF.inCat(x, plCat, f))); };
    const catsBar = () => { const f = fl(), cs = MF.catsFor(pool(), f); if (!cs.some((c) => c.id === plCat)) plCat = 'all'; return '<div class="sgbanks hscroll" role="tablist">' + cs.map((c) => '<button class="sgchip' + (plCat === c.id ? ' on' : '') + '" role="tab" data-plcat="' + esc(c.id) + '" aria-selected="' + (plCat === c.id) + '">' + esc(c.id === 'all' || c.auto ? t('stage.cat.' + c.id) : c.name) + ' ' + c.n + '</button>').join('') + '</div>'; };
    const body = () => { const files = files0(); return snav(t('stage.player')) + catsBar() + (files.length ? '<div class="group">' + files.map((r) => '<button class="cell" data-plf="' + esc(r.id) + '"><span class="grow">' + esc(r.name || '') + '</span>' + (S.pl && S.pl.id === r.id ? (S.pl.el.paused ? '❚❚' : '♪') : '') + '</button>').join('') + '</div>' : '<p class="ftr">' + esc(t('stage.plEmpty')) + '</p>') +
      (S.pl ? '<div class="group"><div class="cell"><button class="btn" data-plpp>' + (S.pl.el.paused ? '▶' : '❚❚') + '</button><input type="range" class="sgrng" data-plseek min="0" max="1000" value="' + (S.pl.el.duration > 0 ? Math.round(S.pl.el.currentTime / S.pl.el.duration * 1000) : 0) + '" aria-label="' + esc(t('stage.seek')) + '"></div>' +
        '<button class="cell act center" data-plstop>' + esc(t('stage.plOff')) + '</button></div>' : ''); };
    sheet(body, (el, sh) => {
      el.addEventListener('click', (e) => {
        let b;
        if ((b = e.target.closest('[data-plcat]'))) { plCat = b.dataset.plcat; sh.update(); }
        else if ((b = e.target.closest('[data-plf]'))) { const id = b.dataset.plf; if (S.pl && S.pl.id === id) { if (S.pl.el.paused) S.pl.el.play().catch(() => {}); else S.pl.el.pause(); } else plPlay(pool().find((r) => r.id === id)); sh.update(); render(); }
        else if (e.target.closest('[data-plpp]') && S.pl) { if (S.pl.el.paused) S.pl.el.play().catch(() => {}); else S.pl.el.pause(); sh.update(); render(); }
        else if (e.target.closest('[data-plstop]')) { plStop(); try { localStorage.removeItem(PLK); } catch { /* */ } sh.update(); render(); }
      });
      el.addEventListener('input', (e) => { const r = e.target.closest('[data-plseek]'); if (r && S.pl && S.pl.el.duration > 0) S.pl.el.currentTime = (+r.value / 1000) * S.pl.el.duration; });
    }, { onClose: () => render() });
  };
  const ensureEng = () => {
    if (S.eng) return S.eng;
    if (!audio.unlock()) { toast(t('stage.noAudio')); return null; }
    return safe('pads', () => {
      const c = getContext(audio.mixer.state.mode), out = audio.mixer.bus('drone');
      if (!c || !out) return null;
      S.eng = createShowPads({ dest: out, getBlob: (id) => { const f = app.files && app.files.get(id); return f ? f.blob : null; }, drumFx: () => ({ bpm: curBpm, space: S.space, echo: S.echo, kit: S.kit, vel: S.vel }) });
      S.eng.setLevel(effVal('sounds'));
      return S.eng;
    });
  };
  const hitPad = (p, pid) => {
    const en = ensureEng();
    if (!en) return;
    if (S.hushed) { en.unhush(); S.hushed = false; }
    const r = en.press(p);
    if (r === 'error') toast(t('stage.padErr'));
    if (p.mode === 'hold' && (r === 'play' || r === 'wait')) S.held.set(pid, p);
  };
  // Темп на ходу: метроном (если идёт), пункт сет-листа (без песни — общий темп сцены), эхо ударных — под тот же темп
  const clampB = (v) => Math.max(20, Math.min(300, Math.round(v)));
  const applyBpm = (v, { save = true, paint = true } = {}) => {
    const bpm = clampB(v), x = item();
    safe('click', () => { if (audio.metro.running) audio.metro.setBpm(bpm); });
    if (x) { if (save) { const ev = evOf(app, evId); if (ev) { setItem(ev, x.s.id, { bpm }); persist(app, ev); } } }
    else { S.freeBpm = bpm; if (save) sset('freeBpm', bpm); }
    if (S.eng) S.eng.setBpm(bpm);
    if (paint) render();
    return bpm;
  };
  const setBpm = (v) => applyBpm(v);
  const tap = () => { const r = tapTempo(S.taps, performance.now()); S.taps = r.times; if (r.bpm) setBpm(r.bpm); else render(); };
  // «Выключить всё» (кнопка в верхнем ряду, слово автора 20.12.2026): касание — всё затухает за ~1,2 с (минусовка, пэд, эхо),
  // удержание (now) — тишина сразу, как «Стоп всё» в «Пульте»; клик метронома останавливается сразу в обоих случаях
  const panic = (now = false) => {
    log('stage', 'сцена: выключить всё — ' + (now ? 'сразу' : 'плавно'));
    clearTimers();
    if (S.scrollRaf) { cancelAnimationFrame(S.scrollRaf); S.scrollRaf = 0; }
    S.playing = false;
    stopClick();
    if (S.pl && S.pl.el) safe('player', () => S.pl.el.pause());
    safe('pad', () => { audio.drone.stop(now ? 0.08 : 1.5); S.padOn = false; });
    if (S.eng) { S.eng.stopAll(now ? 0.05 : 0.2); S.eng.hush(now ? 0.1 : 1.2); S.hushed = true; }
    const tr = S.track;
    clearInterval(S.fade); S.fade = 0;
    if (tr && now) stopTrack();
    else if (tr) {
      const v0 = tr.volume; let k = 0;
      S.fade = setInterval(() => { k++; try { tr.volume = Math.max(0, v0 * (1 - k / 12)); } catch { /* */ } if (k >= 12) { clearInterval(S.fade); S.fade = 0; if (S.track === tr) stopTrack(); if (S.el) render(); /* кнопка гаснет, ▶ снова доступна */ } }, 100);
    }
    render();
  };
  // пэд в тональности песни: если уже звучит — плавный переход
  const startPad = (it) => safe('pad', () => {
    if (!it.key) return;
    const d = app.device.drone;
    d.pc = it.key.pc; d.chord = 'fifth';
    if (S.padOn) audio.drone.swap(); else audio.drone.start();
    S.padOn = true;
  });
  const startClick = (it, s) => safe('click', () => {
    if (!it.bpm) return;
    audio.metro.cfg = { ...(s ? metroForSession(s, app.store.state.settings.metro) : { ...app.store.state.settings.metro }), bpm: it.bpm, trainer: { on: false }, gap: { on: false } };
    if (!audio.metro.running) audio.metro.start();
  });
  // Метроном одним касанием по цифрам темпа: вкл/выкл; идёт — не трогаем остальное
  const toggleMetro = () => {
    if (!audio.unlock()) { toast(t('stage.noAudio')); return; }
    if (audio.metro.running) stopClick(); else { const x = item(); startClick({ bpm: curBpm() }, x ? x.s : null); }
    render();
  };
  // Жест вверх/вниз по экрану — включить или выключить «программу»: если что-то звучит — всё стоп (запомнить, что было); если тишина —
  // то, что прописано в песне (клик, пэд, минусовка), иначе то, что было включено в последний раз, иначе метроном
  const anyOn = () => !!(audio.metro.running || audio.drone.on || S.track || (S.pl && S.pl.el && !S.pl.el.paused));
  // Красная кнопка «стоп» (слово автора 06.12.2026): пока что-то звучит — она останавливает всё (песня, клик, пэд, минусовка, плеер, звуки), не паузу; тишина — ▶ начать песню
  const stopAll = () => !!(S.playing || anyOn());
  const toggleProgram = () => {
    if (!audio.unlock()) { toast(t('stage.noAudio')); return; }
    if (anyOn()) {
      S.last = { metro: !!audio.metro.running, pad: !!audio.drone.on, track: !!S.track, player: !!(S.pl && S.pl.el && !S.pl.el.paused) };
      stop({ keepPad: false });
      if (S.pl && S.pl.el) safe('player', () => S.pl.el.pause());
      render(); return;
    }
    const x = item(), l = S.last;
    if (x && ((x.it.click && x.it.bpm) || (x.it.pad && x.it.key) || x.it.track)) { play(); return; } // то, что реально прописано; иначе — последнее включённое или метроном
    if (l && (l.metro || l.pad || l.track || l.player)) {
      if (l.metro) startClick({ bpm: curBpm() }, x ? x.s : null);
      if (l.pad) { if (x && x.it.key) startPad(x.it); else { const d = app.device.drone; d.pc = keyPc(); safe('pad', () => { audio.drone.start(); S.padOn = true; }); } }
      if (l.track && x && x.it.track) startTrack(x.it);
      if (l.player && S.pl && S.pl.el) safe('player', () => S.pl.el.play().catch(() => {}));
      render(); return;
    }
    toggleMetro();
  };
  // Пэд-подложка по тональности: те же жесты, что в инструменте «Пэды / дрон» (касание — вкл/выкл, ведение по клавише — созвучие)
  const NOTES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'], CSUF = { maj: '', min: 'm', dim: '°', sus42: 'sus', hmin: '♭' };
  const droneOn = () => !!audio.drone.on;
  const keyPc = () => { const x = item(); return droneOn() ? app.device.drone.pc : x && x.it.key ? x.it.key.pc : S.freeKey != null ? S.freeKey : 0; };
  const gestDir = (dx, dy) => { const d = app.device.drone; return d.gest === false || Math.hypot(dx, dy) < (SENS[d.sens] || SENS.mid) ? null : Math.abs(dy) >= Math.abs(dx) ? (dy < 0 ? 'up' : 'down') : dx < 0 ? 'left' : 'right'; };
  const keyDown = (e, b) => {
    const pc = +b.dataset.sgk, d = app.device.drone, was = droneOn() && d.pc === pc;
    try { b.setPointerCapture(e.pointerId); } catch { /* */ }
    S.kd = { pc, x: e.clientX, y: e.clientY, was, moved: false, ch: was ? audio.drone.chord : d.chord, id: e.pointerId };
    if (was || !audio.unlock()) return;
    d.pc = pc; S.freeKey = pc;
    safe('pad', () => { if (droneOn()) audio.drone.swap(); else audio.drone.start(); S.padOn = true; });
    markKeys();
  };
  const keyMove = (e) => {
    const g = S.kd; if (!g || e.pointerId !== g.id) return;
    const dir = gestDir(e.clientX - g.x, e.clientY - g.y); if (!dir) return;
    g.moved = true;
    const ch = DIRS[dir], d = app.device.drone;
    if (ch === g.ch && droneOn() && d.pc === g.pc) return;
    if (!audio.unlock()) return;
    g.ch = ch; d.pc = g.pc; S.freeKey = g.pc;
    safe('pad', () => { if (droneOn()) audio.drone.swap({ chord: ch }); else audio.drone.start({ chord: ch }); S.padOn = true; });
    markKeys();
  };
  const keyUp = (e) => {
    const g = S.kd; if (!g || e.pointerId !== g.id) return;
    S.kd = null;
    if (g.was && !g.moved) { stopPad(); }
    S.padOn = droneOn();
    render();
  };
  // подпись клавиши: звучащая — с живым созвучием; на крупном блоке у всех — созвучие, которое прозвучит по касанию
  const keyText = (pc, active) => NOTES[pc] + (active ? CSUF[audio.drone.chord] || '' : BG.keyLabelsOn(bc) ? CSUF[app.device.drone.chord] || '' : '');
  // Что звучит (макет 13.12.2026, экран s6): строка над клавишами всегда показывает ноту, созвучие и включённые слои;
  // фон выключен — так и сказано. Обновляется вместе с подсветкой клавиш (markKeys) и при каждой отрисовке
  const nowText = () => {
    if (!droneOn()) return t('stage.now.off');
    const d = app.device.drone, L = normalizeDrone(d).layers || {}, ch = audio.drone.chord || d.chord;
    const layers = [2, 3, 4].filter((o) => L[o]).map((o) => t('big.reg.' + o)).join(' · ');
    return t('stage.now', { note: NOTES[d.pc] || '', ch: t('rc.ch.' + ch), layers: layers || t('stage.now.noLayers') });
  };
  const nowHTML = () => '<div class="sgnow' + (droneOn() ? ' on' : '') + '" role="status" aria-live="polite"><i aria-hidden="true"></i><span>' + esc(nowText()) + '</span></div>';
  const markNow = () => { const n = S.el && S.el.querySelector('.sgnow'); if (!n) return; n.classList.toggle('on', droneOn()); const sp = n.querySelector('span'); if (sp) sp.textContent = nowText(); };
  const markKeys = () => {
    markNow();
    const on = droneOn(), d = app.device.drone;
    S.el && S.el.querySelectorAll('[data-sgk]').forEach((k) => {
      const pc = +k.dataset.sgk, a = on && d.pc === pc;
      k.classList.toggle('on', a); k.setAttribute('aria-pressed', a);
      k.textContent = keyText(pc, a);
    });
  };
  const startTrack = (it) => safe('track', () => {
    const r = app.files && app.files.get(it.track);
    if (!r || !r.blob) return;
    S.url = URL.createObjectURL(r.blob);
    const el = new Audio(S.url);
    const v = audio.mixer && audio.mixer.elementVolume ? audio.mixer.elementVolume('media') : 1;
    el.volume = mixSet().track != null ? Math.max(0, Math.min(1, mixSet().track / 100)) : Number.isFinite(v) ? v : 1;
    el.onended = () => { if (S.track === el) { S.playing = false; stopClick(); render(); } };
    el.onerror = () => { logErr('stage', 'track ' + (r.name || '')); toast(t('stage.err', { what: t('stage.track') })); };
    S.track = el;
    const p = el.play();
    if (p && p.catch) p.catch((e) => logErr('stage', e));
  });

  // Автопрокрутка текста: позиция = доля прошедшего времени (минусовка — её currentTime, иначе — часы от старта и длительность);
  // касание текста — пауза; своя прокрутка пальцем — автопрокрутка догоняет через 3 с
  const scrollTick = () => {
    S.scrollRaf = 0;
    if (!S.playing) return;
    const x = item(), tx = S.el && S.el.querySelector('.sgtext'), bar = S.el && S.el.querySelector('.sgprog i');
    if (!x || !tx) return;
    const { it } = x, dur = S.track && S.track.duration > 0 ? S.track.duration : it.dur, pos = S.track ? S.track.currentTime : (performance.now() - S.startedAt) / 1000;
    const sk = S.el.querySelector('.sgseek i'), tm = S.el.querySelector('.sgtime');
    if (sk && S.track && S.track.duration > 0) { sk.style.width = Math.round((S.track.currentTime / S.track.duration) * 1000) / 10 + '%'; if (tm) tm.textContent = fmtDur(S.track.currentTime) + ' / ' + fmtDur(S.track.duration); }
    if (it.scroll && dur > 0 && tx.querySelector('.lyr')) { // прокручиваются только слова: список песен (вид «список», сценарий «Без текста») стоит на месте
      const fr = Math.max(0, Math.min(1, pos / dur)), max = tx.scrollHeight - tx.clientHeight;
      if (bar) bar.style.height = Math.round(fr * 100) + '%';
      if (!S.scrollPaused && max > 0 && performance.now() - S.userScrollAt > 3000) { const top = Math.round(fr * max); if (Math.abs(tx.scrollTop - top) > 1) { S.lastTop = top; tx.scrollTop = top; } }
    }
    S.scrollRaf = requestAnimationFrame(scrollTick);
  };
  const scrollStart = () => { S.startedAt = performance.now(); S.scrollPaused = false; if (!S.scrollRaf) S.scrollRaf = requestAnimationFrame(scrollTick); };
  const onUserScroll = (e) => { const tx = e.target; if (!tx.classList || !tx.classList.contains('sgtext')) return; if (Math.abs(tx.scrollTop - S.lastTop) > 1) S.userScrollAt = performance.now(); };

  const stop = ({ keepPad = false } = {}) => {
    clearTimers();
    if (S.fade) { clearInterval(S.fade); S.fade = 0; }
    if (S.scrollRaf) { cancelAnimationFrame(S.scrollRaf); S.scrollRaf = 0; }
    stopTrack();
    stopClick();
    if (!keepPad) stopPad();
    S.playing = false;
  };
  const play = () => {
    const x = item();
    if (!x || !audio.unlock()) { toast(t('stage.noAudio')); return; }
    const { s, it } = x;
    S.playing = true;
    if (it.pad) startPad(it); else if (S.padOn) stopPad();
    const wait = it.track && it.count && it.bpm ? barSec(it.bpm, (s.metro && s.metro.num) || 4) : 0;
    if (it.click || wait) startClick(it, s);
    if (it.track) {
      if (wait) S.timers.push(setTimeout(() => { if (!S.playing) return; startTrack(it); if (!it.click) stopClick(); }, wait * 1000));
      else startTrack(it);
    }
    scrollStart();
    if (viewOf(app.store.state.settings).auto) { const s0 = swGet(), s1 = swAuto(s0, Date.now()); if (s1 !== s0) swPut(s1, 'пуск с песней'); } // сброшен на нуле — пошёл вместе с песней
    render();
  };
  // Педаль или клавиатура: страница вниз/вверх (в конце страницы — следующая песня) или сразу песня; пробел — старт/стоп
  const page = (d) => {
    const tx = S.el && S.el.querySelector('.sgtext');
    if (!tx || pedalMode() === 'song') { go(d); return; }
    const max = tx.scrollHeight - tx.clientHeight;
    if (d > 0 && tx.scrollTop >= max - 2) { go(1); return; }
    if (d < 0 && tx.scrollTop <= 2) { go(-1); return; }
    S.userScrollAt = performance.now();
    tx.scrollBy({ top: d * tx.clientHeight * 0.85, behavior: 'smooth' });
  };
  const onKey = (e) => {
    if (!S.el || S.locked || e.target.matches('input, textarea, select, [role="slider"]')) return; // стрелки на крутилке (и в шторках) — шаг громкости, не перелистывание
    const k = e.key;
    // педали-перелистыватели шлют стрелки, PageUp/PageDown или (в медиа-режиме) «следующий/предыдущий трек»
    if (k === 'PageDown' || k === 'ArrowRight' || k === 'ArrowDown' || k === 'MediaTrackNext') { e.preventDefault(); page(1); }
    else if (k === 'PageUp' || k === 'ArrowLeft' || k === 'ArrowUp' || k === 'MediaTrackPrevious') { e.preventDefault(); page(-1); }
    else if (k === ' ' || k === 'Enter') { e.preventDefault(); if (S.playing) { stop(); render(); } else play(); }
  };
  // Удержание названия — меню сцены: ночь, педаль, автопрокрутка этой песни
  const stageMenu = (anchor) => {
    const x = item(); if (!x) return;
    const ev = evOf(app, evId);
    holdMenu(anchor, [
      { icon: I.moon, label: t(S.night ? 'stage.nightOff' : 'stage.night'), run: () => { S.night = !S.night; try { sessionStorage.setItem('melete.stage.night', S.night ? '1' : '0'); } catch { /* */ } render(); } },
      { icon: I.next, label: t('stage.pedal') + ': ' + t(pedalMode() === 'song' ? 'stage.pedalSong' : 'stage.pedalPage'), run: () => { app.store.state.settings.stagePedal = pedalMode() === 'song' ? 'page' : 'song'; app.store.save(); toast(t('stage.pedal') + ': ' + t(pedalMode() === 'song' ? 'stage.pedalSong' : 'stage.pedalPage')); } },
      { icon: I.next, label: t('stage.tapReact') + ': ' + t('stage.tap.' + tapAct()), run: () => { app.store.state.settings.stageTap = TAPS[(TAPS.indexOf(tapAct()) + 1) % TAPS.length]; app.store.save(); toast(t('stage.tapReact') + ': ' + t('stage.tap.' + tapAct())); } },
      { icon: I.play, label: t(x.it.scroll ? 'stage.scrollOff' : 'stage.scrollOn'), run: () => { if (ev) { setItem(ev, x.s.id, { scroll: !x.it.scroll }); persist(app, ev); } render(); } },
      ...songActions(x.s, ev),
    ], x.s.title);
  };
  // Действия над песней прямо на сцене (слово автора 12.12.2026): поделиться, заметка и отрывок после неё — по удержанию названия или строки списка
  const songActions = (sg, ev) => {
    const out = [];
    if (!sg.extra) out.push({ icon: I.next, label: t('share.title'), run: () => import('./share.js').then((m) => m.shareSheet(app, { songIds: [sg.id] })) });
    if (ev && !sg.extra) { const na = attCount(ev, sg.id); out.push({ icon: I.next, label: na ? t('att.menuN', { n: na }) : t('att.menu'), run: () => openAtt(sg.id) }); }
    if (ev) {
      out.push({ icon: I.next, label: t('sl.addNote'), run: () => { SLC.addExtra(ev, { kind: 'note', title: '', text: '' }, sg.id); persist(app, ev); render(); toast(t('sl.noteAdded')); } });
      if (app.store.state.settings.church) out.push({ icon: I.next, label: t('sl.addPassage'), run: () => import('./setlists.js').then((m) => m.passageSheet(app, (item) => { SLC.addExtra(ev, item, sg.id); persist(app, ev); render(); toast(t('sl.passAdded', { ref: item.ref })); })) });
    }
    return out;
  };
  // Вложения песни (места Писания и заметки этого сет-листа, 14.12.2026): шторка поверх сцены; звук и прокрутка не прерываются
  const openAtt = (sid, add = '') => {
    const ev = evOf(app, evId), sg = app.store.songById(sid); if (!ev || !sg) return;
    log('stage', 'открыты вложения песни «' + sg.title + '» на сцене (их ' + attCount(ev, sid) + ', ' + (S.playing ? 'играет' : 'тихо') + ')');
    attSheet(app, { ev: () => evOf(app, evId), songId: sid, title: sg.title, church: !!app.store.state.settings.church, add,
      save: () => { const e = evOf(app, evId); if (!e) return false; try { persist(app, e); return true; } catch (er) { logErr(er); log('stage', 'вложения не сохранились: ' + (er && er.message || er), 'w'); toast(t('sl.saveErr')); return false; } },
      onChange: () => render() });
  };
  const rowMenu = (anchor) => { const sg = list()[+anchor.dataset.sgrow], ev = evOf(app, evId); if (!sg) return; holdMenu(anchor, songActions(sg, ev), sg.title); };
  const go = (d) => {
    const n = list().length, j = Math.max(0, Math.min(n - 1, S.i + d));
    if (j === S.i) return;
    const wasPad = S.padOn;
    stop({ keepPad: wasPad });
    S.i = j;
    S.scoreId = ''; S.scoreKind = null;
    if (S.view === 'tab' && !tabsOf().length) { S.view = 'text'; }
    remember();
    const x = item();
    if (wasPad) { if (x && x.it.pad) startPad(x.it); else stopPad(); } // пэд — связка между песнями
    if (S.eng && x && x.it.bpm) S.eng.setBpm(x.it.bpm);
    render();
    const tx = S.el && S.el.querySelector('.sgtext');
    if (tx) tx.scrollTop = 0;
  };
  const goTo = (j) => { go(j - S.i); };
  // сцена группы (bandsync.js): что видит и как листает её лидер и участник
  const bandStage = { evId, ev: () => evOf(app, evId), entries: () => list(), i: () => S.i, itemOf: (ev, sg) => itemOf(ev, sg, audioFiles(app)), goTo: (j) => { if (S.el && j >= 0 && j < list().length) goTo(j); } };
  // живые переключатели на сцене: клик, пэд, минусовка — без остановки остального
  const toggle = (k) => {
    const x = item();
    if (k === 'pad') {
      if (droneOn()) stopPad();
      else if (audio.unlock()) { if (x && x.it.key) startPad(x.it); else { const d = app.device.drone; d.pc = keyPc(); safe('pad', () => { audio.drone.start(); S.padOn = true; }); } }
      else toast(t('stage.noAudio'));
    }
    else if (k === 'track') { if (!x) return; if (S.track) stopTrack(); else if (x.it.track) startTrack(x.it); }
    else if (k === 'tab') { S.view = S.view === 'tab' ? 'text' : 'tab'; sset('view', S.view); S.scoreKind = S.score && S.score.id === S.scoreId ? S.scoreKind : null; }
    else if (k === 'player') { plSheet(); return; }
    else if (k === 'pads') { padsSheet(); return; }
    else if (k === 'view') { S.view = S.view === 'list' ? 'text' : 'list'; sset('view', S.view); }
    render();
  };

  // Список песен как экран музыканта: номер, название, тональность, темп, заметка автора; касание — по настройке «реакция»
  const TAPS = ['open', 'play', 'mark', 'sheet'];
  const tapAct = () => { const v = app.store.state.settings.stageTap; return TAPS.includes(v) ? v : 'open'; };
  // Табы и ноты песни (файлы «Табы и ноты», привязанные к ней): панель на сцене, просмотр — stagescore.js (грузится при первом открытии)
  const tabsOf = () => { const x = item(); return x && app.files ? app.files.list('tab').filter((r) => fileSongs(r).includes(x.s.id)) : []; };
  const scoreOpen = async () => {
    if (S.scoreBusy) return;
    S.scoreBusy = true;
    try { await scoreOpen1(); } finally { S.scoreBusy = false; }
  };
  const scoreOpen1 = async () => {
    const fs = tabsOf(), rec = fs.find((r) => r.id === S.scoreId) || fs[0];
    if (!rec) { S.view = 'text'; sset('view', 'text'); render(); return; }
    S.scoreId = rec.id;
    if (!S.score) {
      try { const m = await import('./stagescore.js'); S.score = m.createScoreView({ scale: +ss('scoreScale', 0.85), onFail: (e) => logErr('stage', e) }); } catch (e) { logErr('stage', e); S.scoreKind = { kind: 'error' }; render(); return; }
    }
    if (S.score.id === rec.id && S.scoreKind) return;
    const full = app.files.get(rec.id) || rec;
    S.scoreKind = null;
    const k = await S.score.open(full);
    if (!S.el || S.scoreId !== rec.id) return;
    S.scoreKind = k;
    render();
  };
  const scoreHTML = () => {
    const fs = tabsOf(), k = S.scoreKind;
    return '<div class="sgscore">' + (fs.length > 1 ? '<div class="sgbanks hscroll" role="tablist">' + fs.map((r) => '<button class="sgchip' + (r.id === S.scoreId ? ' on' : '') + '" role="tab" data-sgtab="' + esc(r.id) + '" aria-selected="' + (r.id === S.scoreId) + '">' + esc(r.name) + '</button>').join('') + '</div>' : '') +
      (!k ? '<p class="sgscoremsg">' + esc(t('stage.scoreLoad')) + '</p>' : k.kind === 'pdf' ? '<p class="sgscoremsg">' + esc(t('stage.scorePdf')) + '</p>' : k.kind === 'error' ? '<p class="sgscoremsg">' + esc(t('stage.scoreFail')) + '</p>' :
        k.kind === 'text' ? '<pre class="sgscoretxt">' + esc(k.text) + '</pre>' : '<div class="sgsurfhost"></div>') + '</div>';
  };
  const listHTML = (L) => {
    const ev = evOf(app, evId);
    if (!L.length) return '<div class="sgbig free"><button class="btn fill" data-sg="list">' + esc(t('stage.pickSongs')) + '</button></div>';
    return '<div class="sglist" role="list">' + L.map((sg, i) => {
      const it = itemOf(ev, sg, audioFiles(app));
      return '<button class="sgrow' + (i === S.i ? ' cur' : '') + (sg.extra ? ' x ' + sg.extra : '') + '" role="listitem" data-sgrow="' + i + '"><span class="num sgn">' + (i + 1) + '</span><span class="grow"><b>' + esc(sg.title) + '</b>' +
        (it.note ? '<small>' + esc(it.note) + '</small>' : '') + '</span><span class="sgm">' + esc([it.key ? keyLabel(it.key) : '', it.bpm ? it.bpm : '', !sg.extra && attCount(ev, sg.id) ? '📎' + attCount(ev, sg.id) : ''].filter(Boolean).join(' · ')) + '</span></button>';
    }).join('') + '</div>';
  };
  const stagePadList = () => {
    const ids = app.store.state.settings.stagePads;
    if (!Array.isArray(ids) || !ids.length) return null;
    const all = sd().banks.flatMap((b) => b.pads.filter(Boolean)), L = ids.map((id) => all.find((p) => p.id === id)).filter((p) => p && (p.file || p.synth));
    return L.length ? L : null;
  };
  // Какие пэды показывать на сцене: отмечать в любых банках, до 12, порядок — как отмечены
  const padsSheet = () => {
    const PADMAX = 12, cur = () => (Array.isArray(app.store.state.settings.stagePads) ? app.store.state.settings.stagePads : []);
    const nm = (x, i) => x.name || (x.preset === 'drums' ? t('stage.drums') : t('stage.bankN', { n: i + 1 }));
    const body = () => snav(t('stage.padsEdit')) + '<p class="ftr" style="margin-top:0">' + esc(t('stage.padsHint')) + '</p>' +
      sd().banks.filter((b) => !b.pinned).map((b, i) => '<div class="hdr">' + esc(nm(b, i)) + '</div><div class="group">' + b.pads.filter((p) => p && (p.file || p.synth)).map((p) => {
        const f = p.file && app.files ? app.files.get(p.file) : null, name = p.name || (p.synth ? t('stage.p.' + p.synth) : f ? f.name : ''), on = cur().includes(p.id);
        return '<button class="cell" data-spad="' + esc(p.id) + '" role="checkbox" aria-checked="' + on + '"><span class="grow">' + esc(name) + '</span>' + (on ? icons.check : '') + '</button>';
      }).join('') + '</div>').join('') +
      '<div class="group" style="margin-top:16px"><button class="cell act center" data-spall>' + esc(t('stage.padsAll')) + '</button></div>';
    sheet(body, (el, sh) => el.addEventListener('click', (e) => {
      const st = app.store.state.settings, b = e.target.closest('[data-spad]');
      if (b) {
        const id = b.dataset.spad, l = cur().slice(), i = l.indexOf(id);
        if (i >= 0) l.splice(i, 1); else if (l.length >= PADMAX) { toast(t('stage.padsMax')); return; } else l.push(id);
        st.stagePads = l; app.store.save(); sh.update();
      } else if (e.target.closest('[data-spall]')) { st.stagePads = null; app.store.save(); sh.update(); }
    }), { onClose: () => render() });
  };
  // Удержать любой пэд — его настройки (слово автора 26.11.2026): громкость; у драм-пэдов — пространство и эхо (по умолчанию включено только пространство);
  // «Какие пады на сцене» — выбор набора. Отдельных кнопок «Пэды» и ползунков на экране нет
  const padOne = (p) => {
    const f = p.file && app.files ? app.files.get(p.file) : null, name = p.name || (p.synth ? t('stage.p.' + p.synth) : f ? f.name : '');
    const rng = (k, label, v) => knobEl({ attr: 'data-pf', k, label: esc(label), v: Math.round(v), min: 0, max: 100, step: 1, text: Math.round(v) + '', def: k === 'level' ? 100 : 50 });
    const body = () => snav(name, { right: '<button class="link b r" data-close>' + esc(t('ui.done')) + '</button>' }) +
      (p.synth ? '<div class="hdr">' + esc(t('stage.kit')) + '</div><div class="group"><div class="cellcol"><div class="shchips" role="group" aria-label="' + esc(t('stage.kit')) + '">' + DRUM_KITS.map((k) => '<button class="sgchip' + (S.kit === k ? ' on' : '') + '" data-pk="' + k + '" aria-pressed="' + (S.kit === k) + '">' + esc(t('stage.kit.' + k)) + '</button>').join('') + '</div></div></div>' : '') +
      '<div class="knobs">' + rng('level', t('stage.padLevel'), p.level == null ? 100 : p.level) + (p.synth ? rng('vel', t('stage.vel'), S.vel * 100) + rng('space', t('stage.space'), S.space * 100) + rng('echo', t('stage.echo'), S.echo * 100) : '') + '</div>' +
      '<div class="group" style="margin-top:12px"><button class="cell act" data-pf-set><span class="grow">' + esc(t('stage.padsEdit')) + '</span></button></div>';
    sheet(body, (el, sh) => {
      bindKnobs(el);
      el.addEventListener('input', (e) => {
        const kb = e.target.closest && e.target.closest('.knob'); if (kb) { const b = kb.querySelector('b'); if (b) b.textContent = kb.value; }
        const k = e.target.dataset && e.target.dataset.pf; if (!k) return;
        const v = +e.target.value;
        if (k === 'level') { p.level = v; if (app.saveDevice) app.saveDevice(); }
        else if (k === 'vel') { S.vel = Math.max(0.05, v / 100); saveDrums(); if (S.eng) S.eng.setVel(S.vel); }
        else if (k === 'space') { S.space = v / 100; sset('space', S.space); if (S.eng) S.eng.setSpace(S.space); }
        else { S.echo = v / 100; sset('echo', S.echo); if (S.eng) S.eng.setEcho(S.echo); }
      });
      el.addEventListener('click', (e) => {
        const kb = e.target.closest('[data-pk]');
        if (kb) { S.kit = kb.dataset.pk; saveDrums(); if (S.eng) S.eng.setKit(S.kit); sh.update(); return; }
        if (e.target.closest('[data-pf-set]')) { sh.close(); padsSheet(); }
      });
    });
  };
  // Вид сцены по умолчанию: «Пэд: управление» (арп, глайд, волна, настройки) слева от метронома в одном ряду; у прежних видов блок встаёт перед метрономом
  const PAD_FX_PAIR = 0.48;
  const stageDefaults = (lay) => { if (lay.pair.tempo == null && !lay.hidden.includes('padfx') && !lay.hidden.includes('tempo')) lay.pair.tempo = PAD_FX_PAIR; };
  const layOf = () => {
    const st = app.store.state.settings, L = (st.layout ||= {}), lay = (L.stage ||= { order: [], hidden: [], size: {} });
    lay.pair = lay.pair && typeof lay.pair === 'object' ? lay.pair : {}; lay.hidden = Array.isArray(lay.hidden) ? lay.hidden : [];
    if (!(lay.v >= 2)) { // один раз: прежняя раскладка получает новый блок рядом с метрономом
      lay.v = 2;
      if (Array.isArray(lay.order) && lay.order.length && !lay.order.includes('padfx')) { const i = lay.order.indexOf('tempo'); lay.order.splice(i < 0 ? lay.order.length : i, 0, 'padfx'); }
      stageDefaults(lay);
      app.store.save();
    }
    if (!(lay.v >= 3)) { // один раз: блок «Ударные» встаёт сразу под пэдами фона (14.12.2026)
      lay.v = 3;
      if (Array.isArray(lay.order) && lay.order.length && !lay.order.includes('drums')) { const i = lay.order.indexOf('keys'); lay.order.splice(i < 0 ? lay.order.length : i + 1, 0, 'drums'); }
      app.store.save();
    }
    return lay;
  };
  const PAD_DEF = 6; // без своего набора — первые шесть (банк ударных — целиком): плитки крупнее (слово автора 06.12.2026)
  const padCols = (n, rows) => Math.max(1, Math.min(4, Math.ceil(n / rows)));
  const padsParts = () => {
    const sdo = sd(), banks = sdo.banks.filter((b) => !b.pinned), b = bank();
    const nm = (x, i) => x.name || (x.preset === 'drums' ? t('stage.drums') : t('stage.bankN', { n: i + 1 }));
    const cell = (p) => {
      if (!p || !(p.file || p.synth)) return '<i class="sgpad off" aria-hidden="true"></i>';
      const f = p.file && app.files ? app.files.get(p.file) : null, name = p.name || (p.synth ? t('stage.p.' + p.synth) : f ? f.name : '');
      return '<button class="sgpad ' + (p.synth ? 'p-' + p.synth : 'pc-' + p.color) + '" data-pad="' + esc(p.id) + '" aria-label="' + esc(name) + '"><b>' + esc(name) + '</b></button>';
    };
    // фон (пэд): кнопка и тональности — в той же панели, что и звуки
    const x = item(), pad = droneOn(), pc = keyPc(), free = !x;
    // фон (дрон): весь ряд тональностей в одну линию, всегда на экране; касание — вкл на этой тональности, ещё раз — выкл
    const bg = nowHTML() + '<div class="sgkeys" role="group" aria-label="' + esc(t('stage.keys')) + '">' + NOTES.map((n, k) => '<button class="sgkey' + (pad && app.device.drone.pc === k ? ' on' : '') + '" data-sgk="' + k + '" aria-pressed="' + (pad && app.device.drone.pc === k) + '">' + keyText(k, pad && app.device.drone.pc === k) + '</button>').join('') + '</div>' + BG.keysBig(bc);
    // свой список пэдов на сцене (settings.stagePads — id по порядку): вместо банков — только отмеченные; правка — «✎ Пэды»
    const custom = stagePadList();
    // размер блока пэдов — плавно: число столбцов постоянное (8 пэдов: 2×4), граница блока меняет высоту плиток (слово автора 08.12.2026:
    // прежние ступени «ряды добавляются и убираются» работали не так, как у других блоков)
    const dOn = viewOf(app.store.state.settings).drums; // «Драм-пэды» выключены — синтезированные ударные не показываются нигде на сцене
    const rows = 2, shown = (custom || b.pads.filter((p) => p && (p.file || p.synth)).slice(0, b.pads.some((p) => p && p.synth) ? 12 : PAD_DEF)).filter((p) => dOn || !(p && p.synth)), cols = padCols(shown.length, rows);
    // крупный блок: переключатель банков (если пады не выбраны вручную), набор ударных и три ручки
    const bankRow = !custom && banks.length > 1 && has('stage', 'pads', 'banks', bigTier('pads')) ? '<div class="bgx"><div class="sgbanks hscroll" role="tablist" aria-label="' + esc(t('big.banks')) + '">' + banks.map((x, i) => '<button class="sgchip' + (b && x.id === b.id ? ' on' : '') + '" role="tab" data-sgbank="' + esc(x.id) + '" aria-selected="' + !!(b && x.id === b.id) + '">' + esc(nm(x, i)) + '</button>').join('') + '</div></div>' : '';
    // ударные под пэдами фона (слово автора 14.12.2026): четыре плитки из набора ударных — бочка, малый, хэт, крэш; играют как пэды, по касанию.
    // Если блок «Драм-пэды и звуки» на экране и уже показывает ударные — строка не дублирует его
    const db = sdo.banks.find((x) => x.preset === 'drums'), dp = db ? ['kick', 'snare', 'hat', 'crash'].map((k) => db.pads.find((p) => p && p.synth === k)).filter(Boolean) : [];
    // Причина «драм-пэды не убирались» (отчёт автора 20.12.2026, планшет): раньше строка ударных появлялась именно тогда, когда человек
    // скрывал блок «Драм-пэды и звуки» (проверка «не дублировать» смотрела, скрыт ли блок), — скрыл пэды, а ударные встали отдельной строкой.
    // Теперь строка не появляется взамен скрытого блока; убрать все драм-пэды разом — переключатель «Драм-пэды» в «Что показывать»
    const dup = shown.some((p) => p && p.synth === 'kick');
    const drums = dp.length && !dup && dOn ? '<div class="sgdrums"><div class="sgpgrid" data-cols="' + dp.length + '" style="--c:' + dp.length + '" role="group" aria-label="' + esc(t('lay.s.drums')) + '">' + dp.map(cell).join('') + '</div></div>' : '';
    return { keys: bg, drums, pads: !shown.length ? '' : '<div class="sgpads"><div class="sgpgrid" data-cols="' + cols + '" style="--c:' + cols + '" role="group" aria-label="' + esc(t('stage.sounds')) + '">' + shown.map(cell).join('') + '</div></div>' + bankRow + BG.padsBig(bc, shown.some((p) => p && p.synth)) };
  };
  // Большой вид (слово автора 29.11.2026): ступень блока (на компьютере в широком окне — на шаг выше) решает, какие элементы он показывает — src/ui/bigview.js
  // у блоков «пады» и «клавиши» крупный размер увеличивает только плитки, без лишних настроек (слово автора 06.12.2026)
  const bigTier = (id) => (id === 'pads' || id === 'keys' ? 'm' : effTier(tierOf(scaleOf(layOf(), id)), envNow()));
  const isBig = (id) => { const k = bigTier(id); return k === 'l' || k === 'xl'; };
  const elapsed = () => (S.track ? S.track.currentTime || 0 : S.playing ? Math.max(0, (performance.now() - S.startedAt) / 1000) : 0);
  // Таймер сцены — секундомер (слово автора 20.12.2026: «Почему таймер сцены работает через пень колоду? А не просто как секундомер»).
  // Прежний считал длительности песен сет-листа и прыгал при смене песни, а без звука стоял. Теперь: касание — пуск и пауза,
  // удержание — сброс в 0:00; время — от отметки Date.now() в sessionStorage (core/stagetimer.js), идёт через смену песни и фон
  // состояние держится в памяти сцены и дублируется в sessionStorage — переживает перерисовку, фон и повторный вход на сцену в той же сессии
  const swGet = () => {
    if (!S.sw) { try { S.sw = swRead(sessionStorage.getItem(SW_KEY)); } catch (e) { S.sw = swReset(); log('stage', 'секундомер: хранилище не читается — ' + ((e && e.message) || e) + '; считаю с нуля', 'w'); } }
    return S.sw;
  };
  const swPut = (s, why) => {
    S.sw = s;
    try { sessionStorage.setItem(SW_KEY, JSON.stringify(s)); } catch (e) { log('stage', 'секундомер: не сохранился (' + why + ') — ' + ((e && e.message) || e) + '; идёт, пока открыта сцена', 'w'); }
    log('stage', 'секундомер: ' + why + ' · ' + swText(swMs(s, Date.now())));
    timePaint();
  };
  const tmText = () => { const s = swGet(), ms = swMs(s, Date.now()); return [swText(ms), s.run]; };
  // секундомер — в верхнем ряду, одни цифры (слово автора 02.01.2027)
  const timeHTML = () => {
    if (!sceneHides(viewOf(app.store.state.settings), isEditing(layOf())).timer) return '';
    const tx = tmText();
    return '<button class="sgtmr' + (tx[1] ? ' run' : '') + (tx[0].length > 5 ? ' h' : '') + '" data-sgtmr role="timer" aria-label="' + esc(t('stage.tmHint')) + '"><b class="num" data-tmv>' + tx[0] + '</b></button>';
  };
  // удержание — всё остальное: пауза, сброс, автозапуск, показ
  const timeSheet = () => {
    const st = () => app.store.state.settings;
    sheet(() => { const v = viewOf(st()), x = swGet(); return snav(t('stage.tmTitle'), { right: '<button class="link b r" data-close>' + esc(t('ui.done')) + '</button>' }) +
      '<div class="group"><button class="cell act" data-tmact="run"><span class="grow">' + esc(t(x.run ? 'stage.tmStop' : 'stage.tmGo')) + '</span></button><button class="cell act" data-tmact="zero"><span class="grow">' + esc(t('stage.tmZero')) + '</span></button></div>' +
      '<div class="group" style="margin-top:12px"><div class="cell"><span class="grow">' + esc(t('stage.tmAuto')) + '<span class="bksub">' + esc(t('stage.tmAutoSub')) + '</span></span>' + sw('sgtm:auto', v.auto, t('stage.tmAuto')) + '</div>' +
      '<div class="cell"><span class="grow">' + esc(t('stage.tmShow')) + '</span>' + sw('sgtm:timer', v.timer, t('stage.tmShow')) + '</div></div>'; }, (el, sh) => {
      el.addEventListener('click', (e) => {
        const b = e.target.closest && e.target.closest('[data-tmact]'); if (!b) return;
        const x = swGet(), now = Date.now();
        if (b.dataset.tmact === 'run') swPut(swToggle(x, now), x.run ? 'пауза' : 'пуск'); else swPut(x.run ? swAuto(swReset(), now) : swReset(), 'сброс');
        sh.update();
      });
      el.addEventListener('change', (e) => {
        const k = e.target.dataset && e.target.dataset.sw; if (!k || !k.startsWith('sgtm:')) return;
        setView(st(), { [k.slice(5)]: e.target.checked }); app.store.save();
        log('stage', 'секундомер: ' + k.slice(5) + ' — ' + (e.target.checked ? 'вкл' : 'выкл')); render();
      });
    });
  };
  const timePaint = () => {
    const el = S.el && S.el.querySelector('[data-sgtmr]'); if (!el) return;
    const tx = tmText(), vv = el.querySelector('[data-tmv]');
    if (vv.textContent !== tx[0]) vv.textContent = tx[0];
    el.classList.toggle('run', tx[1]); el.classList.toggle('h', tx[0].length > 5);
  };
  const songBpms = () => { const ev = evOf(app, evId), L = list(); if (!ev) return []; const o = [...L.slice(S.i), ...L.slice(0, S.i)]; return o.map((sg) => ({ title: sg.title, bpm: Math.round(itemOf(ev, sg, audioFiles(app)).bpm || 0) })).filter((x) => x.bpm > 0); };
  const nextMeta = () => { const ev = evOf(app, evId), sg = list()[S.i + 1]; if (!ev || !sg) return ''; const ii = itemOf(ev, sg, audioFiles(app)); return [ii.key ? keyLabel(ii.key) + (ii.capo ? ' c' + ii.capo : '') : '', ii.bpm ? ii.bpm + ' bpm' : '', ii.note || ''].filter(Boolean).join(' · '); };
  const bc = { app, audio, S, t, esc, tier: bigTier, render: () => render(), safe, toast, setBpm: (v) => setBpm(v), goTo: (j) => { if (j >= 0 && j < list().length) goTo(j); }, item, list, curBpm, fmtDur, elapsed, songBpms, nextMeta,
    mixVal: (k) => mixVal(k), mixReset: () => mixReset(), knobVal: (k) => knobVal(k), knobHTML: (k) => knobHTML(k), knobSet: (k, v) => knobSet(k, v), mixSet: () => mixSet(), mixApply: (k) => mixApply(k), sset, saveDrums: () => saveDrums(), droneOn: () => droneOn() };
  // Отрывок Писания или заметка на сцене: обычный текст с переносами, номера стихов — выделены; крупный шрифт (A− / A+, щипок)
  const passHTML = (s) => '<div class="sgpass' + (s.extra === 'bible' ? ' bib' : '') + '"><h3>' + esc(s.title) + '</h3>' + String(s.notes || '').split('\n').filter((l) => l.trim()).map((l) => {
    const m = s.extra === 'bible' && /^(\d+)\s+(.*)$/.exec(l);
    return m ? '<p><sup>' + m[1] + '</sup> ' + esc(m[2]) + '</p>' : '<p>' + esc(l) + '</p>';
  }).join('') + '</div>';
  const render = () => {
    if (!S.el) return;
    const L = list(), x = item();
    if (!x && evId !== WORK) { close(true); return; }
    const evObj = ev0 && evOf(app, evId), s = x && x.s, it = x && x.it, free = !x;
    if (x && app.guest) app.guest.hostAt(s.id, it.tr); // раздача: пункт сцены — у гостей, что следуют (guest.js)
    if (app.band) { app.band.hostAt(bandStage); app.band.memberAt(bandStage); app.band.paint(); } // сцена группы: лидер ведёт, участник просит (bandsync.js)
    const chip = (k, on, label, avail = true) => avail ? '<button class="sgchip' + (on ? ' on' : '') + '" data-sgt="' + k + '" aria-pressed="' + on + '">' + esc(label) + '</button>' : '';
    const trName = it && it.track ? (audioFiles(app).find((r) => r.id === it.track) || {}).name || '' : '';
    const bpm = Math.round(curBpm()), run = !!audio.metro.running, pad = droneOn(), pc = keyPc();
    const snd = !!(S.playing || run || pad || (S.track && !S.track.paused) || (S.pl && S.pl.el && !S.pl.el.paused)); // что-то звучит — «Выключить всё» горит
    S.el.classList.toggle('night', !!S.night);
    const oldLs = S.el.querySelector('.sgsongs'), lsTop = oldLs ? oldLs.scrollTop : 0, lsI = S.lsI;
    S.lsI = S.i;
    const stageLay = layOf(), pk = padsParts();
    // сценарий сцены (слово автора 20.12.2026): прячет блоки поверх раскладки человека и части блока main; во время правки раскладки не действует
    const vw = viewOf(app.store.state.settings), hz = sceneHides(vw, isEditing(stageLay)), noText = !hz.text && !free;
    const stageBlocks = [
      { id: 'main', html: '<div class="sgmain">' +
      (S.view === 'tab' && !free && !noText ? '<div class="sgtext sgscorebox">' + scoreHTML() + '</div>' : S.view === 'list' || free || noText ? (free && S.view !== 'list' ? '<div class="sgtext"><div class="sgbig free">' + esc(t('stage.freeHint')) + '<br><button class="btn" data-sg="list">' + esc(t('stage.pickSongs')) + '</button></div></div>' : '<div class="sgtext">' + listHTML(L) + '</div>') :
        '<div class="sgtext" style="font-size:' + S.fs + 'px">' + (s.extra || !evObj ? '' : attStrip(evObj, s.id)) + (s.extra ? passHTML(s) : it.text && s.notes ? (it.scroll ? '<i class="sgprog" aria-hidden="true"><i></i></i>' : '') + '<div class="lyr' + (vw.chords === 'chords' ? ' chonly' : '') + '" data-chm="' + vw.chords + '">' + lyricsHTML(chordsAbove(s.notes), it.tr - it.capo, it.srcKey, { show: CHORD_SHOW[vw.chords] }) + '</div>' :
          '<div class="sgbig">' + esc(s.title) + (s.artist ? '<small>' + esc(s.artist) + '</small>' : '') + '</div>') + '</div>') +
      (free || S.view === 'list' || noText || !hz.list ? '' : '<div class="sgsongs" role="list" aria-label="' + esc(t('stage.list')) + '">' + L.map((sg, j) => { const ii = evObj ? itemOf(evObj, sg, audioFiles(app)) : null;
        const na = !sg.extra && evObj ? attCount(evObj, sg.id) : 0;
        const meta = sg.extra ? t('sl.x.' + sg.extra) : ii ? [ii.key ? keyLabel(ii.key) + (ii.capo ? ' c' + ii.capo : '') : '', ii.bpm ? ii.bpm + ' bpm' : '', ii.note || '', na ? '📎' + na : ''].filter(Boolean).join(' · ') : '';
        return '<button class="sgsong' + (j === S.i ? ' cur' : '') + (sg.extra ? ' x ' + sg.extra : '') + '" role="listitem" data-sgreel="' + j + '"' + (j === S.i ? ' aria-current="true"' : '') + '><i class="num">' + (j + 1) + '</i><span class="sgst"><b>' + esc(sg.title) + '</b>' + (meta ? '<small>' + esc(meta) + '</small>' : '') + '</span></button>'; }).join('') + '</div>') +
      '</div>' + BG.mainBig(bc, I) },
      { id: 'seek', html: (it && it.track ? '<div class="sgseek" data-sgseek role="slider" aria-label="' + esc(t('stage.seek')) + '"><i style="width:' + (S.track && S.track.duration > 0 ? Math.round((S.track.currentTime / S.track.duration) * 1000) / 10 : 0) + '%"></i>' + BG.seekTicks(bc) + '<span class="sgtime num">' + (S.track && S.track.duration > 0 ? fmtDur(S.track.currentTime) + ' / ' + fmtDur(S.track.duration) : '') + '</span></div>' : '') + BG.seekBig(bc) },
      { id: 'player', html: plHTML() },
      { id: 'padfx', html: padfxHTML() },
      { id: 'tempo', html: // метроном одной полосой: цифры темпа — кнопка вкл/выкл; тянуть по ним вверх-вниз — темп
      '<div class="sgtempo" role="group" aria-label="' + esc(t('stage.tempo')) + '">' +
        '<button class="sgic txt" data-sgbpm="-1" aria-label="' + esc(t('stage.bpm') + ' −1') + '">−</button>' +
        '<button class="sgbpm' + (run ? ' on' : '') + '" data-sgmetro aria-pressed="' + run + '" aria-label="' + esc(t('stage.metroBtn')) + '"><b class="num">' + bpm + '</b><small>bpm</small></button>' +
        '<button class="sgic txt" data-sgbpm="1" aria-label="' + esc(t('stage.bpm') + ' +1') + '">+</button>' +
        '<button class="sgic txt tapb" data-sg="tap" aria-label="' + esc(t('stage.tapTempo')) + '">TAP</button></div>' + BG.tempoBig(bc) },
      { id: 'chips', html: (() => { const inn = BG.chipsBig(bc, (k, on, label) => chip(k, on, label)) +
        chip('track', !!S.track, '♪ ' + (trName || t('stage.track')) + (fileKey(it && it.track) ? ' · ' + fileKey(it.track) : ''), !!(it && it.track)) + chip('tab', S.view === 'tab', t('stage.tabs'), tabsOf().length > 0); return inn ? '<div class="sgchips">' + inn + '</div>' : ''; })() },
      { id: 'keys', html: pk.keys ? '<div class="sgkw">' + pk.keys + '</div>' : '' },
      { id: 'drums', html: pk.drums },
      { id: 'pads', html: pk.pads },
      // Внизу — только крутилки (слово автора 28.12.2026: «Мне там нужны только крутилки звука»). Программа песни запускается смахиванием вверх-вниз,
      // пробелом или педалью, касанием песни (по настройке) и из «⋯ → Начать песню»; громкости выключены в «Что показывать» — полосы нет
      { id: 'bar', html: '' },
    ];
    // крутилки — только у того, что на экране (слово автора 02.01.2027: «убирать крутилки элементов, которые уже убраны с экрана»)
    const hiddenIds = new Set([...stageLay.hidden, ...hz.blocks]), shown = stageBlocks.filter((b) => b.html && !hiddenIds.has(b.id)).map((b) => b.id);
    const kn = knobsFor(shown, { media: !!(S.track || (it && it.track) || (S.pl && S.pl.el && !S.pl.el.paused)), pad, metro: run || S.playing && !!(it && it.click) });
    if (hz.knobs) stageBlocks[stageBlocks.length - 1].html = BG.barBig(bc) + '<div class="sgbar" data-n="' + kn.length + '"><div class="sgknobs sgmaster" role="group" aria-label="' + esc(t('stage.vol')) + '">' + knobHTML('all', true) +
      (kn.length ? '<div class="sgkscroll" role="group" aria-label="' + esc(t('stage.mix')) + '">' + kn.map((k) => knobHTML(k)).join('') + '</div>' : '') + '</div></div>';
    // Верхний ряд (слово автора 14.12.2026: «слишком много кнопок… страшно что-то случайно тыкнуть»): слева «Готово» — выход только удержанием,
    // в середине песня и тональность, справа выход звука и «⋯» (размер текста, замок, сет-листы, правка экрана, выход)
    S.el.innerHTML = '<div class="sgtop"><button class="sgic txt sgdone" data-sg="exit" aria-label="' + esc(t('stage.exitHint')) + '"><span>' + esc(t('stage.done')) + '</span></button>' +
      (free ? '<div class="sghead"><b>' + esc(t('stage.title')) + '</b><span>' + esc(t('stage.freeSub')) + '</span></div>' : '<div class="sgmid"><b class="sgmidt">' + esc(s.title) + '</b>' + (s.extra ? '' : '<button class="sgic txt sgkeyb" data-sg="key" aria-label="' + esc(t('stage.keyHdr')) + '">' + esc(it.key ? keyLabel(it.key) + (it.capo ? ' c' + it.capo : '') : t('stage.keyShort')) + '</button>') +
        // аккорды: одна кнопка, три режима по кругу (слово автора 20.12.2026); видна, когда на экране слова песни
        (!s.extra && !noText && S.view !== 'list' && S.view !== 'tab' && it.text && s.notes ? '<button class="sgic txt sgchm" data-sg="chm" data-chm="' + vw.chords + '" aria-label="' + esc(t('stage.chm.aria', { m: t('stage.chm.' + vw.chords) })) + '">' + '<span class="l">' + esc(t('stage.chmS.' + vw.chords)) + '</span><span class="s">' + esc(t('stage.chmX.' + vw.chords)) + '</span></button>' : '') + '</div>') +
      timeHTML() +
      // «Выключить всё» — в самом верху (слово автора 20.12.2026), как в «Пульте»: касание — плавно, удержание — сразу; пока тихо — блёклая, но на месте
      '<button class="sgic sgstop' + (snd ? ' on' : '') + '" data-sg="panic" aria-label="' + esc(t('stage.panicHint')) + '">' + I.stop + '</button>' +
      '<i class="sgbeat" aria-hidden="true"></i>' + outBtnHTML(app, 'sgout') +
      '<button class="sgic sgmore' + (isEditing(layOf()) ? ' on' : '') + '" data-sg="more" aria-haspopup="menu" aria-label="' + esc(t('stage.more')) + '">' + I.more + '</button></div>' + '<div class="sgtmr0" aria-hidden="true"></div>' + // пустая строка держит место в сетке альбомной раскладки

      arrange(stageBlocks, hz.blocks.length ? { ...stageLay, hidden: [...new Set([...stageLay.hidden, ...hz.blocks])] } : stageLay, { t, name: (id) => t('lay.s.' + id), grow: ['main'] }) +
      (S.locked ? '<div class="sglock"><button class="sgunlock" data-sgunlock aria-label="' + esc(t('stage.unlockHold')) + '"><i class="sgring"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="rt" cx="32" cy="32" r="29"/><circle class="rv" cx="32" cy="32" r="29" pathLength="100"/></svg>' + I.lock + '</i><span>' + esc(t('stage.unlockHold')) + '</span></button></div>' : '');
    S.el.classList.toggle('pads', !!S.showPads);
    S.el.dataset.scene = hz.blocks.length || !hz.text ? vw.scene : 'all';
    const ls = S.el.querySelector('.sgsongs');
    if (ls) { const cu = ls.querySelector('.cur'); ls.scrollTop = cu && lsI !== S.i ? cu.offsetTop - (ls.clientHeight - cu.offsetHeight) / 2 : lsTop; if (cu && lsTop === 0 && lsI == null) ls.scrollTop = cu.offsetTop - (ls.clientHeight - cu.offsetHeight) / 2; }
    if (S.view === 'tab' && !free) {
      const hh = S.el.querySelector('.sgsurfhost');
      if (hh && S.score) { hh.appendChild(S.score.el); if (S.score.el.dataset.w !== String(hh.clientWidth)) { S.score.el.dataset.w = hh.clientWidth; S.score.relayout(); } }
      if (!S.score || !S.scoreKind) scoreOpen();
    }
    outRefresh(app, S.el);
    fit();
  };

  // Сет-лист на экране: касание песни — перейти к ней (не выходя со сцены); у рабочей сцены — ещё и состав
  const listSheet = () => {
    sheet(() => {
      const L = list();
      return snav(t('stage.list')) + '<div class="group">' + L.map((s, i) => '<button class="cell" data-sgj="' + i + '"' + (i === S.i ? ' aria-current="true"' : '') + '><span class="num sgn">' + (i + 1) + '</span><span class="grow" style="text-align:left"><b>' + esc(s.title) + '</b>' +
        '<span class="bksub">' + esc([s.key ? keyLabel(songKeyOf(s)) : '', s.targetBpm ? s.targetBpm + ' bpm' : ''].filter(Boolean).join(' · ')) + '</span></span>' + (i === S.i ? icons.check : '') + '</button>').join('') + '</div>' +
        (evId === WORK ? '<div class="group" style="margin-top:12px"><button class="cell act center b" data-sgwork>' + esc(t('stage.workSet')) + '</button></div>' : '');
    }, (el, sh) => el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sgj]');
      if (b) { sh.close(); goTo(+b.dataset.sgj); return; }
      if (e.target.closest('[data-sgwork]')) { sh.close(); workSheet(app, () => { S.i = Math.min(S.i, Math.max(0, list().length - 1)); if (!list().length) close(true); else render(); }); }
    }));
  };
  // Касание песни в списке — по настройке «реакция» (меню названия): перейти · перейти и играть · только отметить · настройки
  const rowTap = (j) => {
    const act = tapAct(), L = list(), sg = L[j];
    if (!sg) return;
    if (act === 'sheet' && !sg.extra) { itemSheet(app, evId, sg.id, () => render()); return; }
    if (j !== S.i) goTo(j);
    if (act === 'mark') return;
    S.view = 'text'; sset('view', 'text');
    render();
    if (act === 'play') play();
  };
  // Настройки и волна пэдов — из модуля «Пэды / дрон» (шторка та же, что в инструменте)
  const padModule = async (what) => {
    try {
      const [reg, mods, mod] = await Promise.all([import('../../modules/index.js'), import('../modules.js'), import('../../modules/drone/index.js')]);
      const c = mods.makeCtx(app, reg.moduleById('drone'));
      if (what === 'wave') { mod.toggleWave(c); render(); }
      // сверху шторки — ряд нот: смена ноты слышна сразу, сцена подсвечивает её у себя (макет 13.12.2026, s6)
      else mod.openSettings(c, 'sound', { notes: true, onNote: (pc) => { S.freeKey = pc; S.padOn = droneOn(); markKeys(); } });
    } catch (err) { logErr(err); toast(t('stage.padErr')); }
  };
  // Тональность на сцене (слово автора 06.12.2026): видна в шапке; касание — выбрать тональность, сдвиг и капо этой песни
  const keyTrSheet = () => {
    const x = item(); if (!x) return;
    const sid = x.s.id;
    const step = (k, v, lab) => '<span class="stepper"><button type="button" data-sgst="' + k + '" data-d="-1" aria-label="' + esc(lab + ' −') + '">−</button><b class="num sgv">' + v + '</b><button type="button" data-sgst="' + k + '" data-d="1" aria-label="' + esc(lab + ' +') + '">+</button></span>';
    const row = (lab, right, sub = '') => '<div class="cell"><span class="grow">' + esc(lab) + (sub ? '<span class="bksub">' + esc(sub) + '</span>' : '') + '</span>' + right + '</div>';
    const known = (it) => !!(it.baseKey && !it.baseKey.assumed); // тональность песни известна (указана или найдена по аккордам)
    const body = () => {
      const y = item(); if (!y) return snav('');
      const it = y.it, cur = it.key ? it.key.pc : -1, minor = it.key ? !!it.key.minor : /m$/.test(y.s.key || '');
      // выбор тональности сразу, как у записи: касание — песня играется в этой тональности (текст и пэд сдвигаются), − / + — по полутону
      const kn = known(it), tr = it.trUser, orig = kn ? it.baseKey.pc : -1;
      return snav(y.s.title, { right: '<button class="link b r" data-close>' + esc(t('ui.done')) + '</button>' }) +
        '<div class="group kgbox">' + keyHero(it.key ? KROOTS[cur] + (minor ? 'm' : '') : tr ? signed(tr) : '—', !kn ? t('stage.keyUnknown') : tr ? t('stage.trFrom', { n: signed(tr), k: KROOTS[orig] + (minor ? 'm' : '') }) : t('stage.trNone'), 'data-sgst="tr" data-d="-1"', 'data-sgst="tr" data-d="1"') +
        keyGrid('data-sgkr', { on: cur, orig, minor, label: t('stage.keyHdr'), val: (pc) => pc }) + (kn ? '' : keyMode('data-sgkm', minor)) + '</div>' +
        '<div class="group" style="margin-top:12px">' +
        (it.keys.length > 1 ? '<div class="cellcol"><div class="pickrow" role="group" aria-label="' + esc(t('stage.keyOf')) + '">' + keyChips(it, 'data-sgkp') + '</div></div>' : '') +
        row(t('stage.capo'), step('capo', it.capo || '0', t('stage.capo')), it.capo && it.key ? t('stage.capoSub', { k: keyLabel(shiftKey(it.key, -it.capo)) }) : t('stage.capoHint')) + '</div>';
    };
    const save = (patch) => { const ev = evOf(app, evId); if (!ev) return; setItem(ev, sid, patch); persist(app, ev); };
    sheet(body, (el, sh) => el.addEventListener('click', (e) => {
      const y = item(); if (!y) return;
      let b;
      if ((b = e.target.closest('[data-sgkr], [data-sgkm]'))) {
        const sg = y.s, it = y.it, pc = b.dataset.sgkr != null ? +b.dataset.sgkr : (it.key ? it.key.pc : 0), minor = b.dataset.sgkm != null ? b.dataset.sgkm === '1' : it.key ? !!it.key.minor : /m$/.test(sg.key || '');
        if (known(it)) { save({ tr: ((pc - it.baseKey.pc + 18) % 12) - 6 }); }
        else { sg.key = KROOTS[pc] + (minor ? 'm' : ''); sg.updatedAt = app.store.now ? app.store.now() : Date.now(); app.store.save(); save({ tr: 0 }); } // тональности нет — записывается в песню
        sh.update(); render(); return;
      }
      if ((b = e.target.closest('[data-sgst]'))) { const d = +b.dataset.d; if (b.dataset.sgst === 'capo') save({ capo: capoClamp(y.it.capo + d) }); else save({ tr: Math.max(-TR_MAX, Math.min(TR_MAX, y.it.trUser + d)) }); sh.update(); render(); }
      else if ((b = e.target.closest('[data-sgkp]'))) { save(pickPatch(y.s, b.dataset.sgkp)); sh.update(); render(); }
    }), { onClose: () => { const y = item(); if (S.padOn && y && y.it.pad) startPad(y.it); render(); } }); // пэд идёт — переходит в новую тональность плавно
  };
  const onClick = (e) => {
    let b;
    // правка раскладки: содержимое блоков не нажимается (играть, пэды, метроном молчат); работают только выход и сама правка
    if (isEditing(layOf()) && !e.target.closest('[data-sg="exit"], [data-ly], [data-lybar], .lybar')) return;
    if (S.locked) return; // блокировка: касания игнорируются, снимается удержанием замка
    if ((b = e.target.closest('[data-bg]')) && BG.bigClick(bc, b)) return;
    if (e.target.closest('[data-sgatt]')) { const x = item(); if (x && !x.s.extra) openAtt(x.s.id); return; }
    if ((b = e.target.closest('[data-pfx-sty], [data-pfx-rate]'))) {
      const a = arpState(); if (b.dataset.pfxSty) a.style = b.dataset.pfxSty; else a.rate = b.dataset.pfxRate;
      if (app.saveDevice) app.saveDevice(); safe('arp', () => audio.arp.sync()); render(); return;
    }
    if ((b = e.target.closest('[data-sgstep]'))) { // ступень пэда: тихо / средне / громко
      const n = +b.dataset.sgstep; safe('pad', () => audio.drone.step(n)); if (app.saveDevice) app.saveDevice(); render(); return;
    }
    if ((b = e.target.closest('[data-sgap]'))) {
      if (b.dataset.sgap === 'set' || b.dataset.sgap === 'wave') { padModule(b.dataset.sgap); return; }
      const a = arpState();
      if (b.dataset.sgap === 'arp') a.on = !a.on; else a.glide.on = !a.glide.on;
      if (app.saveDevice) app.saveDevice();
      safe('arp', () => audio.arp.sync());
      if ((a.on || a.glide.on) && !audio.drone.on) toast(t('stage.arpNeedPad'));
      render(); return;
    }
    if ((b = e.target.closest('[data-sg]'))) {
      const a = b.dataset.sg;
      if (a === 'prev') go(-1);
      else if (a === 'next') go(1);
      else if (a === 'list') listSheet();
      else if (a === 'edit') { if (S.layCtl) S.layCtl.toggle(); }
      else if (a === 'feed') import('./feed.js').then((m) => m.openFeed(app, 'сцена')); // экран зала поверх сцены
      else if (a === 'sets') openSets();
      else if (a === 'more') moreMenu(b);
      else if (a === 'chm') chordStep();
      else if (a === 'key') keyTrSheet();
      else if (a === 'lock') lockNow();
      else if (a === 'tap') tap();
      else if (a === 'panic') panic();
      else if (a === 'exit') toast(t('stage.exitHint')); // касание «Готово» только подсказывает: выход — удержанием (слово автора 14.12.2026), без вопроса «Выйти со сцены?»
    } else if ((b = e.target.closest('[data-sgt]'))) toggle(b.dataset.sgt);
    else if ((b = e.target.closest('[data-sgbank]'))) { sd().bank = b.dataset.sgbank; S.bank = b.dataset.sgbank; app.saveDevice(); render(); }
    else if ((b = e.target.closest('[data-sgtab]'))) { S.scoreId = b.dataset.sgtab; S.scoreKind = null; render(); }
    else if ((b = e.target.closest('[data-sgpl]'))) { if (b.dataset.sgpl === 'pp') { plToggle(); plPaint(); } else if (b.dataset.sgpl === 'key') keySheet(S.pl && S.pl.id); else plSheet(); }
    else if ((b = e.target.closest('[data-sgreel]'))) { const j = +b.dataset.sgreel; if (j !== S.i) goTo(j); }
    else if ((b = e.target.closest('[data-sgrow]'))) rowTap(+b.dataset.sgrow);
    else if ((b = e.target.closest('[data-sgbpm]'))) setBpm(curBpm() + +b.dataset.sgbpm);
    else if ((b = e.target.closest('[data-sgseek]'))) { // перемотка минусовки касанием полосы
      const r = b.getBoundingClientRect();
      if (S.track && S.track.duration > 0) { S.track.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * S.track.duration; S.startedAt = performance.now() - S.track.currentTime * 1000; render(); }
    }
    else if (e.target.closest('.sgtext') && S.playing && item() && item().it.scroll && !String(document.getSelection && document.getSelection()).length) {
      S.scrollPaused = !S.scrollPaused; S.userScrollAt = 0;
    }
    else if ((b = e.target.closest('[data-sgfs]'))) fsStep(+b.dataset.sgfs);
  };
  // шаг текста идёт от размера, который сейчас на экране (он подогнан под ширину и куплет): без этого A+ упирался в подгонку и ничего не менял
  const fsStep = (d) => {
    const tx = S.el.querySelector('.sgtext'), shown = tx ? parseFloat(tx.style.fontSize) : 0;
    S.fs = Math.max(12, Math.min(80, Math.round((shown > 0 ? shown : S.fs) + d * 1.5))); S.fsUser = true;
    try { sessionStorage.setItem('melete.stage.fs', S.fs); sessionStorage.setItem('melete.stage.fsu', '1'); } catch { /* */ }
    fit();
  };
  // состав сет-листа прямо на сцене: добавить, убрать, переставить, тональность, капо, темп (слово автора 05.12.2026)
  const setEdit = () => {
    const back = () => { S.i = Math.max(0, Math.min(list().length - 1, S.i)); if (!list().length) close(true); else render(); };
    if (evId === WORK) { workSheet(app, back); return; }
    import('./setlists.js').then((m) => m.setlistEditor(app, evId, { onChange: () => { S.i = Math.max(0, Math.min(list().length - 1, S.i)); }, onClose: back })).catch((e) => { logErr('stage', e); toast(t('stage.err', { what: t('stage.workSet') })); });
  };
  const lockNow = () => { S.locked = true; buzz(); render(); };
  // Аккорды: следующий режим по кругу — «С аккордами» → «Без аккордов» → «Аккорды»; запоминается в настройках (слово автора 20.12.2026)
  const chordStep = () => {
    const st = app.store.state.settings, m = nextChordMode(viewOf(st).chords);
    setView(st, { chords: m }); app.store.save();
    log('stage', 'сцена: аккорды — ' + m);
    render();
  };
  // «Что показывать» (слово автора 20.12.2026): сценарий сцены и отдельные переключатели громкостей и драм-пэдов; меняется сразу
  const viewSheet = () => {
    const st = () => app.store.state.settings;
    sheet(() => {
      const v = viewOf(st());
      return snav(t('stage.view')) + '<div class="hdr">' + esc(t('stage.sceneHdr')) + '</div><div class="group" role="radiogroup" aria-label="' + esc(t('stage.sceneHdr')) + '">' +
        SCENE_IDS.map((id) => '<button class="cell" role="radio" data-sgscene="' + id + '" aria-checked="' + (v.scene === id) + '"><span class="grow" style="text-align:left">' + esc(t('stage.scene.' + id)) +
          '<span class="bksub">' + esc(t('stage.sceneSub.' + id)) + '</span></span>' + (v.scene === id ? icons.check : '') + '</button>').join('') + '</div>' +
        '<div class="hdr">' + esc(t('stage.partsHdr')) + '</div><div class="group">' +
        '<div class="cell"><span class="grow">' + esc(t('stage.part.knobs')) + '</span>' + sw('sgv:knobs', v.knobs, t('stage.part.knobs')) + '</div>' +
        '<div class="cell"><span class="grow">' + esc(t('stage.part.drums')) + '</span>' + sw('sgv:drums', v.drums, t('stage.part.drums')) + '</div>' +
        '<div class="cell"><span class="grow">' + esc(t('stage.tmTitle')) + '</span>' + sw('sgv:timer', v.timer, t('stage.tmTitle')) + '</div></div>';
    }, (el, sh) => {
      el.addEventListener('click', (e) => {
        const b = e.target.closest && e.target.closest('[data-sgscene]'); if (!b) return;
        setView(st(), { scene: b.dataset.sgscene }); app.store.save();
        log('stage', 'сцена: сценарий — ' + b.dataset.sgscene);
        sh.update(); render();
      });
      el.addEventListener('change', (e) => {
        const k = e.target.dataset && e.target.dataset.sw; if (!k || !k.startsWith('sgv:')) return;
        setView(st(), { [k.slice(4)]: e.target.checked }); app.store.save();
        log('stage', 'сцена: ' + k.slice(4) + ' — ' + (e.target.checked ? 'видно' : 'скрыто'));
        render();
      });
    });
  };
  const openSets = () => import('./setlists.js').then((m) => m.stageSetlists(app, { cur: evId, playing: () => S.playing, onSwitch: (id) => openStage(app, id, 0),
    onChanged: () => { S.i = Math.max(0, Math.min(list().length - 1, S.i)); render(); } })).catch((e) => { logErr('stage', e); toast(t('stage.err', { what: t('sl.title') })); });
  // «⋯» верхнего ряда (слово автора 14.12.2026): всё, что редко нужно посреди песни, — в одном меню; выход здесь тоже есть (для чтения с экрана и клавиатуры)
  const moreMenu = (anchor) => holdMenu(anchor, [
    ...(item() && !stopAll() ? [{ icon: I.play, label: t('stage.play'), run: () => play() }] : []),
    { icon: '<b class="hmA">A+</b>', label: t('stage.bigger'), run: () => fsStep(2) },
    { icon: '<b class="hmA">A−</b>', label: t('stage.smaller'), run: () => fsStep(-2) },
    { icon: I.lock, label: t('stage.lock'), run: lockNow },
    { icon: I.sets, label: t('sl.title'), run: openSets },
    ...(feedOk() ? [{ icon: I.feed, label: t('feed.title'), run: () => import('./feed.js').then((m) => m.openFeed(app, 'сцена')) }] : []),
    { icon: I.edit, label: t('stage.workSet'), run: setEdit }, // прежнее удержание кнопки сет-листов: состав прямо на сцене
    { icon: I.edit, label: t('lay.edit'), run: () => { if (S.layCtl) S.layCtl.toggle(); } },
    { icon: I.edit, label: t('stage.mixResetMenu'), run: mixReset }, // прежняя кнопка шторки «Уровни»
    { icon: I.edit, label: t('stage.view') + ': ' + t('stage.scene.' + viewOf(app.store.state.settings).scene), run: viewSheet },
    { icon: I.x, label: t('stage.exit'), danger: true, run: () => close() },
  ], t('stage.more'));
  // строки не переносятся (аккорд — над своим слогом): шрифт уменьшается, пока самая длинная строка не поместится,
  // и так, чтобы самый длинный куплет (блок между пустыми строками) был виден целиком — без прокрутки посреди куплета;
  // по высоте не мельче 16 px (песня без пустых строк — один «куплет»). A− / A+ и щипок задают наибольший размер
  const fit = () => {
    const tx = S.el && S.el.querySelector('.sgtext'), ly = tx && tx.querySelector('.lyr');
    if (!tx) return;
    if (!ly) { tx.style.fontSize = S.fs + 'px'; return; }
    // размер, заданный A− / A+ или щипком, — как выбрал человек (длинные строки уходят вбок, куплет — вниз); иначе подгонка под экран
    const strip = tx.querySelector('.sgatt'), sh = strip ? strip.offsetHeight + 10 : 0; // полоска вложений над текстом — её высота не для текста
    const fs = S.fsUser ? S.fs : stageFont(ly.textContent, tx.clientWidth - 36, tx.clientHeight - 24 - sh, S.fs, lineK(ly));
    tx.style.fontSize = fs + 'px';
    // текст помещается — вверх-вниз по нему «программа вкл/выкл» (браузер жест не забирает); не помещается — вертикаль принадлежит чтению
    tx.style.touchAction = tx.scrollHeight - tx.clientHeight > 4 ? '' : 'none';
  };
  const lineK = (el) => { const cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight), f = parseFloat(cs.fontSize); return lh > 0 && f > 0 ? lh / f : 1.45; };
  const onResize = () => fit();
  // вспышка доли (видно без звука в наушниках)
  const beat = ({ level, ms }) => S.timers.push(setTimeout(() => {
    const d = S.el && S.el.querySelector('.sgbeat');
    if (!d) return;
    d.classList.remove('on', 'acc'); void d.offsetWidth; d.classList.add('on'); if (level >= 3) d.classList.add('acc');
  }, Math.max(0, ms)));

  const close = (silent = false) => {
    holdScreen('stage', false);
    sset('swLeft', Date.now()); // когда ушли: скоро вернулись — секундомер продолжит, нет — начнёт с нуля
    stop();
    clearInterval(S.plT);
    clearInterval(S.loopT); clearTimeout(S.retT);
    plStop();
    if (S.eng) { S.eng.dispose(); S.eng = null; }
    if (S.score) { S.score.destroy(); S.score = null; }
    if (S.offBeat) S.offBeat();
    // всё, что сцена меняла, — как было
    audio.metro.cfg = metro0;
    MIXES.forEach(([, bus]) => { if (bus) safe('mix', () => audio.mixer.override(bus, null)); }); // общая громкость приложения — как была
    Object.assign(app.device.drone, drone0);
    removeEventListener('resize', onResize);
    removeEventListener('keydown', onKey);
    S.el && S.el.removeEventListener('scroll', onUserScroll, true);
    if (S.scrollRaf) cancelAnimationFrame(S.scrollRaf);
    offG.forEach((f) => f());
    if (S.unOut) S.unOut();
    if (S.el) { S.el.removeEventListener('click', onClick); S.el.remove(); S.el = null; }
    try { localStorage.removeItem(RESUME); } catch { /* */ }
    document.documentElement.classList.remove('onstage');
    cur = null;
    if (app.band) { app.band.hostEnd(); if (!silent) app.band.memberClosed(); app.band.paint(); } // сцена группы: лидер закончил / участник закрыл сам
    // «Сцена закрыта» не показывается: человек вышел сам (слово автора 26.11.2026: только важные уведомления)
  };

  S.el = document.createElement('div');
  S.el.className = 'stage';
  S.el.setAttribute('role', 'dialog');
  S.el.setAttribute('aria-label', t('stage.title'));
  // касание идущий секундомер не трогает (случайно не остановить); стоящий — запускает
  S.el.addEventListener('click', (e) => { const tm = e.target.closest && e.target.closest('[data-sgtmr]'); if (!tm || S.locked) return; const s0 = swGet(); if (s0.run) toast(t('stage.tmHold')); else swPut(swToggle(s0, Date.now()), 'пуск'); });
  // удержание секундомера (~0,6 с) — сброс в 0:00; click после удержания гасит onHold, поэтому пуска следом не будет
  onHold(S.el, '[data-sgtmr]', () => { if (!S.locked) timeSheet(); }, 600);
  S.el.addEventListener('click', onClick);
  // Звуки и клавиши — по касанию (pointerdown, без ожидания click): минимальная задержка, несколько пальцев — несколько звуков
  // пока правится раскладка или открыто окно настроек, пэды, клавиши и метроном молчат (слово автора 26.11.2026)
  const quiet = () => isEditing(layOf()) || !!document.querySelector('#sheetLayer .sheet');
  S.el.addEventListener('pointerdown', (e) => {
    if (S.locked || quiet()) return;
    const tg = e.target.closest && e.target;
    let b;
    if ((b = tg && tg.closest('[data-pad]'))) {
      e.preventDefault();
      const p = SM.padById(sd(), b.dataset.pad);
      if (p) hitPad(p, e.pointerId);
      b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
    } else if ((b = tg && tg.closest('[data-sgk]'))) { e.preventDefault(); keyDown(e, b); }
    else if ((b = tg && tg.closest('[data-sgmetro]'))) { try { b.setPointerCapture(e.pointerId); } catch { /* */ } S.md = { y: e.clientY, b0: curBpm(), moved: false, id: e.pointerId, el: b }; }
  });
  S.el.addEventListener('pointermove', (e) => {
    keyMove(e);
    const g = S.md;
    if (!g || e.pointerId !== g.id) return;
    const d = Math.round((g.y - e.clientY) / 9); // вверх — быстрее: 9 px на 1 bpm
    if (!g.moved && Math.abs(g.y - e.clientY) < 10) return;
    g.moved = true;
    const v = applyBpm(g.b0 + d, { save: false, paint: false });
    const n = g.el.querySelector('b'); if (n) n.textContent = v;
    g.v = v;
  });
  const padUp = (e) => {
    const p = S.held.get(e.pointerId);
    if (p && S.eng) { S.held.delete(e.pointerId); S.eng.release(p); }
    keyUp(e);
    const g = S.md;
    if (g && e.pointerId === g.id) { S.md = null; if (g.moved) applyBpm(g.v != null ? g.v : g.b0); else if (!S.locked) toggleMetro(); }
  };
  S.el.addEventListener('pointerup', padUp);
  S.el.addEventListener('pointercancel', (e) => { const g = S.md; if (g && e.pointerId === g.id) { S.md = null; } padUp(e); });
  S.el.addEventListener('change', (e) => { if (BG.bigChange(bc, e)) return; if (e.target.dataset && e.target.dataset.pfx && app.saveDevice) app.saveDevice(); });
  S.el.addEventListener('input', (e) => {
    if (BG.bigInput(bc, e)) return;
    const pf = e.target.dataset && e.target.dataset.pfx; // «Пэд: управление» — громкости и глайдер, сразу в звук
    if (pf) {
      const v = +e.target.value, a = arpState(), d = app.device.drone, kb = e.target.classList.contains('knob'), o = kb ? e.target.querySelector('b') : e.target.parentElement && e.target.parentElement.querySelector('b');
      if (pf === 'vol') { d.vol = v; safe('pad', () => audio.drone.vol()); }
      else if (pf === 'alvl') { a.lvl = v; safe('arp', () => audio.arp.sync()); }
      else if (pf === 'glvl') a.glide.lvl = v;
      else if (pf === 'gecho') a.glide.echo = v;
      else if (pf === 'gbusy') a.glide.busy = v;
      if (o) o.textContent = Math.round(v * 100);
      return;
    }
    const r = e.target.closest && e.target.closest('[data-fx]');
    if (!r) return;
    const v = +r.value / 100;
    if (r.dataset.fx === 'space') { S.space = v; sset('space', v); if (S.eng) S.eng.setSpace(v); } else { S.echo = v; sset('echo', v); if (S.eng) S.eng.setEcho(v); }
  });
  bindKnobs(S.el, { free: true }); // крутилки ui/knob.js на самой сцене (уровни в блоке «Пэд: управление»)
  S.unOut = bindOutput(app, S.el); // вывод на другое устройство (dev): та же шторка, что в сессии
  document.body.appendChild(S.el);
  document.documentElement.classList.add('onstage');
  MIXES.forEach(([k, bus]) => { if (bus && (mixSet()[k] != null || mixSet().all != null)) mixApply(k); }); // свои уровни сцены — на время сцены
  S.offBeat = audio.metro.onBeat(beat);
  addEventListener('resize', onResize);
  addEventListener('keydown', onKey);
  S.el.addEventListener('scroll', onUserScroll, true);
  // меню сцены — не над строкой песни: у строки своё меню, и раньше оба открывались вместе (разбор экранов 14.12.2026)
  onHold(S.el, '.sgsongs, .sghead, .sgmidt', (el) => stageMenu(el), undefined, (e) => !(e.target.closest && e.target.closest('.sgrow')));
  onHold(S.el, '.sgrow', (el) => rowMenu(el)); // удержание строки списка — действия над этой песней
  // «Готово»: выход со сцены удержанием (слово автора 14.12.2026), пока держат — кнопка заливается; отпустили раньше — ничего не происходит
  onHold(S.el, '[data-sg="exit"]', () => { if (!S.locked) close(); }, EXIT_MS);
  const exHold = (on) => (e) => { const b = on && e.target.closest && e.target.closest('[data-sg="exit"]'); if (b) { if (!S.locked) b.classList.add('holding'); } else if (!on) S.el.querySelectorAll('.sgdone.holding').forEach((x) => x.classList.remove('holding')); };
  S.el.addEventListener('pointerdown', exHold(true));
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => S.el.addEventListener(ev, exHold(false)));
  onHold(S.el, '.sgpad[data-pad]', (el) => { if (quiet()) return; const p = SM.padById(sd(), el.dataset.pad); if (p) padOne(p); });
  // раскладка: удержать блок — выше / ниже, мельче / крупнее, скрыть (src/ui/layout.js); пэды, клавиши, крутилки, темп, перемотка — со своими жестами, меню у них не открывается
  S.layCtl = bindLayout(S.el, () => ({ lay: layOf(), ids: ['main', 'seek', 'player', 'padfx', 'tempo', 'chips', 'keys', 'drums', 'pads', 'bar'], name: (id) => t('lay.s.' + id), save: () => app.store.save(), render, t, defaults: stageDefaults,
    busy: () => !!(S.playing || audio.metro.running || droneOn() || (app.sounding && app.sounding())) }), '.sgpad, .sgkey, .sgknob, .sgbpm, .sgsong, .sgsongs, .sghead, [data-sgseek], [data-sgplseek], .sgpfx-more, .bgx, input, [role="slider"]', { gesture: false }); // правка раскладки сцены — только кнопкой сверху, не жестом (слово автора 29.11.2026)
  // вверх-вниз по экрану — программа вкл/выкл. Над текстом, который прокручивается, жест не берём: там вверх-вниз — это чтение
  const NOGEST = '.sgatt, .bgx, .sgplayer, .sgpads, .sgkeys, .sgknobs, .sgmaster, .sgtempo, .sgpfx, .sgseek, .sgsongs, .sgtop, input, [role="slider"]';
  let vg = null;
  S.el.addEventListener('pointerdown', (e) => {
    vg = null;
    if (S.locked || e.pointerType === 'mouse' || !e.isPrimary || e.target.closest(NOGEST)) return;
    const tx = e.target.closest('.sgtext');
    if (tx && tx.scrollHeight - tx.clientHeight > 4) return;
    vg = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  });
  S.el.addEventListener('pointerup', (e) => {
    const g = vg; vg = null;
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (performance.now() - g.t > 700 || Math.abs(dy) < 120 || Math.abs(dy) < Math.abs(dx) * 2.2) return;
    toggleProgram();
  });
  S.el.addEventListener('pointercancel', () => { vg = null; });
  // перемотка плеера: коснуться или вести по полосе — на середину, на конец
  S.el.addEventListener('pointerdown', (e) => {
    const bar = e.target.closest && e.target.closest('[data-sgplseek]');
    if (!bar || S.locked || !S.pl) return;
    e.preventDefault();
    const at = (ev) => { const r = bar.getBoundingClientRect(); plSeekTo((ev.clientX - r.left) / r.width); plPaint(); };
    const id = e.pointerId; at(e);
    try { bar.setPointerCapture(id); } catch { /* */ }
    const mv = (ev) => { if (ev.pointerId === id) at(ev); };
    const up = (ev) => { if (ev.pointerId !== id) return; bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); };
    bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
  });
  S.plT = setInterval(() => {
    plPaint(); BG.timerPaint(bc); timePaint();
  }, 250);
  // крутилки громкости: «Арп» и «Глайд» живут в настройках пэда устройства, остальные — в настройках сцены
  const knobSave = (k) => { if (KNOB_DEV.includes(k)) { if (app.saveDevice) app.saveDevice(); } else app.store.save(); };
  S.el.addEventListener('pointerdown', (e) => {
    const cell = e.target.closest && e.target.closest('.sgkn'); // вместе с подписью: цель крупнее самого круга
    if (!cell || S.locked) return;
    const row = cell.closest('.sgkscroll'), kn = cell.querySelector('[data-sgkn]');
    if (row && row.scrollWidth > row.clientWidth + 1 && !e.target.closest('[data-sgkn]')) return; // узкая полоса листается — по подписям
    // в любую сторону: вправо и вверх — громче, влево и вниз — тише (слово автора 28.12.2026); касание — ничего.
    // Сцена может перерисоваться, пока палец на крутилке (доля, конец записи), — рисуем ту, что на экране сейчас
    const k = kn.dataset.sgkn, v0 = knobVal(k), live = () => (kn.isConnected ? kn : S.el && S.el.querySelector('[data-sgkn="' + k + '"]'));
    knobDrag(e, cell, { free: true, move: (d) => { const v = knobSet(k, v0 + (d / 160) * 100), el = live(); if (el) paintKnob(el, v); }, end: (act) => { if (act) knobSave(k); } });
  });
  // с клавиатуры: стрелки — по единице, Shift — по 10 (как в «Пульте»)
  S.el.addEventListener('keydown', (e) => {
    const kn = e.target.closest && e.target.closest('[data-sgkn]');
    if (!kn || S.locked || !/^Arrow(Up|Right|Down|Left)$/.test(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    const k = kn.dataset.sgkn; paintKnob(kn, knobSet(k, knobVal(k) + (/Up|Right/.test(e.key) ? 1 : -1) * (e.shiftKey ? 10 : 1))); knobSave(k);
  });

  // Общая громкость двумя пальцами (слово автора 26.11.2026): медленно вверх — громче, вниз — тише; ~300 px = весь диапазон, чтобы не прыгала.
  // Два касания, оба идут по вертикали в одну сторону; работает над любым блоком, кроме заблокированной сцены
  const tfv = { pts: new Map(), on: false, v0: 0, y0: 0, hint: null, t: 0 };
  const tfvAvg = () => { let a = 0; tfv.pts.forEach((p) => { a += p.y; }); return tfv.pts.size ? a / tfv.pts.size : 0; };
  const tfvStop = () => { tfv.on = false; if (tfv.hint) { const h = tfv.hint; tfv.t = setTimeout(() => h.remove(), 500); } tfv.hint = null; app.store.save(); };
  const tfvDown = (e) => { if (e.pointerType === 'mouse' || S.locked) return; tfv.pts.set(e.pointerId, { y: e.clientY, x: e.clientX, y0: e.clientY, x0: e.clientX }); if (tfv.pts.size === 2) { tfv.on = false; tfv.armed = true; tfv.y0 = tfvAvg(); tfv.v0 = allVal(); } else tfv.armed = false; };
  const tfvMove = (e) => {
    const p = tfv.pts.get(e.pointerId); if (!p) return; p.y = e.clientY; p.x = e.clientX;
    if (tfv.pts.size !== 2 || S.locked) return;
    const q = [...tfv.pts.values()], dy = tfvAvg() - tfv.y0;
    if (!tfv.on) { // старт: оба пальца сдвинулись по вертикали в одну сторону заметнее, чем по горизонтали
      const ok = q.every((o) => Math.abs(o.y - o.y0) > 12 && Math.abs(o.y - o.y0) > 1.5 * Math.abs(o.x - o.x0)) && q[0].y - q[0].y0 > 0 === q[1].y - q[1].y0 > 0;
      if (!tfv.armed || !ok) return;
      tfv.on = true; tfv.y0 = tfvAvg(); tfv.v0 = allVal(); clearTimeout(tfv.t);
      if (!tfv.hint) { tfv.hint = document.createElement('div'); tfv.hint.className = 'sgvolhint'; S.el.appendChild(tfv.hint); }
      return;
    }
    const v = knobSet('all', tfv.v0 - dy / 3); // вверх по экрану (dy < 0) — громче
    const kn = S.el.querySelector('[data-sgkn="all"]'); if (kn) paintKnob(kn, v);
    if (tfv.hint) tfv.hint.textContent = t('stage.k.all') + ' ' + v;
    e.preventDefault();
  };
  const tfvUp = (e) => { tfv.pts.delete(e.pointerId); if (tfv.on && tfv.pts.size < 2) tfvStop(); if (!tfv.pts.size) tfv.on = false; };
  S.el.addEventListener('pointerdown', tfvDown, true);
  S.el.addEventListener('pointermove', tfvMove, true);
  S.el.addEventListener('pointerup', tfvUp, true);
  S.el.addEventListener('pointercancel', tfvUp, true);
  swipe(S.el, { min: 40, left: () => go(1), right: () => go(-1), ok: (e) => !S.locked && !!e.target.closest('.sgsongs') });
  onHold(S.el, '.sgrow', (el) => { const j = +el.dataset.sgrow, sg = list()[j]; if (sg) holdMenu(el, [
    { icon: I.play, label: t('stage.tap.play'), run: () => { if (j !== S.i) goTo(j); S.view = 'text'; sset('view', 'text'); render(); play(); } },
    { icon: I.next, label: t('stage.tap.open'), run: () => { if (j !== S.i) goTo(j); S.view = 'text'; sset('view', 'text'); render(); } },
    { icon: I.next, label: t('stage.noteHdr') + ' · ' + t('stage.tap.sheet'), run: () => itemSheet(app, evId, sg.id, () => render()) },
  ], sg.title); });
  onHold(S.el, '[data-sg="panic"]', () => panic(true), 600); // удержать «Выключить всё» — тишина сразу (касание — плавно), как в «Пульте»
  onHold(S.el, '[data-sgunlock]', () => { S.locked = false; render(); }, 700); // блокировка снимается удержанием замка
  // пока замок держат — кольцо заполняется за те же 700 мс, кнопка «вжимается»; отпустили раньше — кольцо откатывается (слово автора 06.12.2026)
  const unHold = (on) => (e) => { const b = e.target.closest && e.target.closest('[data-sgunlock]'); if (on) { if (b) { b.classList.add('holding'); buzz(); } } else S.el.querySelectorAll('.sgunlock.holding').forEach((x) => x.classList.remove('holding')); };
  S.el.addEventListener('pointerdown', unHold(true));
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => S.el.addEventListener(ev, unHold(false)));
  // жесты: смахнуть влево — следующая песня, вправо — прошлая (длинное уверенное движение — случайно не сработает);
  // щипок по тексту — размер шрифта (как A− и A+)
  const offG = [pinch(S.el, { min: 4, max: 25, ok: (e) => !!e.target.closest('.sgscore') && !!S.score, get: () => Math.round(S.score.scale * 10),
      set: (v, live) => { S.score.setScale(v / 10); if (!live) sset('scoreScale', S.score.scale); } }),
    // весь экран: влево-вправо — песня вперёд-назад (кроме игровых зон: пэды, клавиши, крутилки, темп, перемотка, список — у него свой жест)
    swipe(S.el, { min: 90, left: () => go(1), right: () => go(-1), ok: (e) => !S.locked && !e.target.closest(NOGEST) }),
    pinch(S.el, { min: 14, max: 64, ok: (e) => !!e.target.closest('.sgtext'), get: () => S.fs,
      set: (v, live) => { S.fs = v; S.fsUser = true; fit(); if (!live) try { sessionStorage.setItem('melete.stage.fs', v); sessionStorage.setItem('melete.stage.fsu', '1'); } catch { /* */ } } })];
  S.i = Math.max(0, Math.min(list().length - 1, i));
  { const s0 = swGet(), s1 = swOpen(s0, +ss('swLeft', 0) || 0, Date.now(), viewOf(app.store.state.settings).auto); if (s1 !== s0) swPut(s1, 'сцена открыта, идёт: ' + (s1.run ? 'да' : 'нет')); }
  remember();
  render();
  cur = { close, render, evId, goTo: (j) => bandStage.goTo(j), get i() { return S.i; } };
  return cur;
}
// Открытая сейчас сцена (сцена группы, bandsync.js): { evId, i, goTo, render, close } или null
export const stageNow = () => cur;

// Сцена одной кнопкой (слово автора 06.11.2026: на главной и в рабочей сессии): один сет-лист на сегодня — сразу
// на сцену; иначе короткий выбор — ближайшие впереди первыми; сет-листов нет — новое событие с песнями
export function stagePick(app) {
  const L = setlistsOf(app.store.state).filter((x) => x.n > 0), now = Date.now(), today = L.filter((x) => Math.abs(x.start - now) < 12 * 3600000);
  if (!L.length) { workStage(app); return; } // событий с песнями нет — рабочая сцена (без события; песен нет — пустая сцена)
  if (today.length === 1) { openStage(app, today[0].id, 0); return; }
  const day = (ts) => (ts ? new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');
  sheet(() => snav(t('stage.pick')) + '<div class="group"><button class="cell" data-stgw><span class="grow" style="text-align:left"><b>' + esc(t('stage.work')) + '</b><span class="bksub">' + esc(t('stage.workSub')) + '</span></span>' + icons.chev + '</button>' +
    (feedOk() ? '<button class="cell" data-stgf><span class="grow" style="text-align:left"><b>' + esc(t('feed.title')) + '</b><span class="bksub">' + esc(t('feed.pickSub')) + '</span></span>' + icons.chev + '</button>' : '') +
    L.slice(0, 30).map((x) => '<button class="cell" data-stg="' + x.id + '"><span class="grow">' + esc(x.title || t('stage.untitled')) +
    '<span class="bksub">' + esc(day(x.start) + ' · ' + t('stage.nSongs', { n: x.n })) + '</span></span>' + icons.chev + '</button>').join('') + '</div>',
  (el, sh) => el.addEventListener('click', (e) => { const b = e.target.closest('[data-stg]'); if (b) { sh.close(); openStage(app, b.dataset.stg, 0); } else if (e.target.closest('[data-stgw]')) { sh.close(); workStage(app); } else if (e.target.closest('[data-stgf]')) { sh.close(); import('./feed.js').then((m) => m.openFeed(app, 'выбор сцены')); } }));
}

// Рабочая сцена (без события): свой сет-лист в настройках; нет песен — сначала выбор состава
export function workStage(app) {
  const w = workEvent(app.store.state.settings).songs.filter((id) => app.store.songById(id));
  if (w.length || !app.store.songs().length) openStage(app, WORK, 0); // песен нет вовсе — сцена открывается пустой: метроном, пэд, звуки
  else workSheet(app, () => openStage(app, WORK, 0)); // песни есть — сначала состав; закрыли шторку — сцена и с пустым составом
}
// Состав рабочего сет-листа: все песни галочками, порядок — как выбирали
export function workSheet(app, done = () => {}) {
  const songs = () => app.store.songs();
  sheet(() => {
    const w = workEvent(app.store.state.settings);
    return snav(t('stage.workSet')) + (songs().length ? '<p class="ftr" style="margin-top:0">' + esc(t('stage.workHint')) + '</p><div class="group">' + songs().map((s) => {
      const i = w.songs.indexOf(s.id);
      return '<button class="cell" data-sgw="' + esc(s.id) + '" aria-pressed="' + (i >= 0) + '"><span class="num sgn">' + (i >= 0 ? i + 1 : '') + '</span><span class="grow" style="text-align:left"><b>' + esc(s.title) + '</b></span>' + (i >= 0 ? icons.check : '') + '</button>';
    }).join('') + '</div><div class="group" style="margin-top:12px"><button class="cell act center b" data-sgwgo>' + esc(t('stage.go')) + '</button></div>' : '<p class="ftr">' + esc(t('stage.noSongs')) + '</p>');
  }, (el, sh) => el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sgw]');
    if (b) { toggleWorkSong(workEvent(app.store.state.settings), b.dataset.sgw, app.store.songById); app.store.save(); sh.update(); return; }
    if (e.target.closest('[data-sgwgo]')) sh.close();
  }), { onClose: done });
}

// После сбоя или перезапуска: была открыта сцена — предложить вернуться на ту же песню
export function resumeStage(app) {
  let r = null;
  try { r = JSON.parse(localStorage.getItem(RESUME) || 'null'); } catch { r = null; }
  if (!resumeOk(r) || !evOf(app, r.ev)) { try { localStorage.removeItem(RESUME); } catch { /* */ } return; }
  openStage(app, r.ev, r.i);
}

// Размер шрифта сцены: самая длинная строка — в ширину w, самый длинный куплет — в высоту h (не мельче 16 px по высоте),
// не больше max (A− / A+). k — высота строки в долях шрифта. Чистая функция — tests/stage.test.js
export function stageFont(text, w, h, max, k = 1.45) {
  const lines = String(text || '').split('\n');
  const cols = Math.max(1, ...lines.map((l) => l.length));
  let block = 0, cur = 0;
  lines.forEach((l) => { if (l.trim()) { cur++; block = Math.max(block, cur); } else cur = 0; });
  const byW = Math.floor(w / (cols * 0.61));
  const byH = h > 0 && block ? Math.max(16, Math.floor(h / (block * k))) : max;
  return Math.max(12, Math.min(max, byW, byH));
}
