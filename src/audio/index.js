// Звуковой движок: единый AudioContext, шины и микшер, синтезатор, пэды, метроном, микрофон.
// Создаётся один раз ядром; модулям отдаётся через ctx.audio (см. MODULE_SPEC.md).
import { createLoadMeter } from './load.js';
import { getContext, peekContext, now, midiFreq, masterNode, addTap, installUnlock, hold, isHeld, onHold, setSinkPref } from './context.js';
import { BUSES, createMixer } from './mixer.js';
import { createSynth, pianoPatch, pianoLayer, playChord, playSeq, presetOf } from './synth.js';
import { createDrone } from './drone.js';
import { createArp } from './arp.js';
import { createMetronome } from './metronome.js';
import { setFxTempo } from './fx.js';
import { openMic } from './mic.js';
import { after } from './clock.js';

// device — настройки устройства (src/core/device.js); metroCfg — настройки метронома;
// onTempo(bpm, sec) — учёт темпа для активной сессии; save() — сохранить device
// saveMetro(cfg) — сохранить настройки метронома
export function createAudio({ device, metroCfg, onTempo, onBpmChange, saveMetro, save = () => {} }) {
  const a4 = () => device.tuner.a4 || 440;
  const mixer = createMixer(device.mix, { onChange: save });
  if (device.mix.out) setSinkPref(device.mix.out);
  const synth = createSynth({ mixer, getPatch: () => pianoPatch(device.piano), getLayer: () => pianoLayer(device.piano), getA4: a4 });
  const drone = createDrone({ mixer, getSettings: () => device.drone, getA4: a4, getBpm: () => (metro && metro.cfg && metro.cfg.bpm) || 0 });
  // один раз (12.12.2026): нетронутое «Смешивать» → «Вверх-вниз», «Жизнь» 50 % → 25 % (новый стандарт арпеджио)
  { const ar = device.drone && device.drone.arp; if (ar && !ar.std) { ar.std = 1; if (ar.style === 'mix') ar.style = 'updown'; if (ar.life === 0.5) ar.life = 0.25; save(); } }
  const metro = createMetronome({ mixer, cfg: metroCfg, onTempo, onBpmChange, onSave: saveMetro });
  // арпеджиатор пэдов (вместо тампуры): аккорд звучащего пэда рисунком, звуком пианино, по темпу метронома
  const arp = createArp({ drone, synth, metro, mixer, getArp: () => (device.drone.arp ??= {}), getDrone: () => device.drone, getA4: a4 });
  setFxTempo(() => (metro.cfg && metro.cfg.bpm) || 0); // тремоло «в такт» — по темпу метронома
  mixer.probe('piano', () => synth.active('piano'));
  mixer.probe('theory', () => synth.active('theory'));
  mixer.probe('vocal', () => synth.active('vocal'));
  mixer.probe('drone', () => drone.sounding);
  // Дрон на ноте (из теории): сменить тонику и зазвучать
  drone.tonic = (pc) => {
    device.drone.pc = pc;
    save();
    drone.on ? drone.retune() : drone.start();
  };

  // Сигнал окончания (помодоро): две ноты и вибрация
  function chime() {
    const c = getContext(device.mix.mode);
    if (!c) return;
    const t = c.currentTime;
    [[880, 0], [1318.5, 0.22]].forEach(([f, d]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.4, t + d + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 1.2);
      o.connect(g).connect(masterNode());
      o.start(t + d);
      o.stop(t + d + 1.3);
    });
    try { navigator.vibrate && navigator.vibrate([120, 80, 120]); } catch { /* ignore */ }
  }

  // Опорная нота тюнера: чистый тон 2,4 с
  function refTone(m) {
    const c = getContext(device.mix.mode);
    if (!c) return;
    const t = c.currentTime, f = midiFreq(m, a4()), g = c.createGain();
    g.connect(masterNode());
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.03);
    g.gain.setValueAtTime(0.3, t + 1.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
    [['sine', 1, 1], ['triangle', 1, 0.35], ['sine', 2, 0.12]].forEach(([ty, mul, amp]) => {
      const o = c.createOscillator(), og = c.createGain();
      o.type = ty;
      o.frequency.value = f * mul;
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + 2.5);
    });
  }

  // Анализатор общего выхода (осциллограмма «живой сигнал»); создаётся по первому запросу
  let ana = null;
  function analyser() {
    const c = peekContext();
    if (!c) return null;
    if (!ana) {
      ana = c.createAnalyser();
      ana.fftSize = 4096;
      ana.smoothingTimeConstant = 0.6;
      masterNode().connect(ana);
    }
    return ana;
  }

  // звук включается первым же жестом (iPhone: отпускание пальца, щелчок), не дожидаясь инструмента
  installUnlock(() => device.mix.mode);

  let n = 0, loadMeter = null;
  // Подробности для журнала при перегрузке: буфер и задержка выхода, частота, режим, голоса, экран
  const diag = () => {
    const c = peekContext();
    if (!c) return '';
    const ms = (s) => Math.round((s || 0) * 1000) + ' мс';
    return 'буфер ' + ms(c.baseLatency) + ', выход ' + ms(c.outputLatency) + ', ' + c.sampleRate + ' Гц, режим ' + device.mix.mode + '/' + device.mix.perf + '/' + device.mix.engine +
      ', голосов ' + synth.voiceCount + (drone.sounding ? ', пэды' : '') + (metro.running ? ', метроном' : '') + ', экран ' + (typeof document !== 'undefined' ? document.visibilityState : '?');
  };
  // Экран погас при звуке: нагрузка в момент и через 20 с (так видно, душит ли телефон процессор при блокировке)
  let offLogged = false;
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
    if (!loadMeter || !audio.onLoadLog) return;
    const pct = () => Math.round(loadMeter.value * 100) + ' %';
    if (document.visibilityState === 'hidden') {
      if (!synth.voiceCount && !drone.sounding && !metro.running) return;
      offLogged = true;
      audio.onLoadLog('экран погашен: нагрузка ' + pct() + ' · ' + diag());
      after(20000, () => { if (document.visibilityState === 'hidden') audio.onLoadLog('через 20 с без экрана: нагрузка ' + pct() + ', пик ' + Math.round(loadMeter.peak * 100) + ' %'); });
    } else if (offLogged) { offLogged = false; audio.onLoadLog('экран включён: нагрузка ' + pct()); } // пара к «экран погашен», без звука — не шум в журнале
  });
  const audio = {
    // Нагрузка звукового потока (load.js): создаётся с контекстом, читают микшер и настройки
    get load() { const c = peekContext(); if (!c) return null; if (!loadMeter) { loadMeter = createLoadMeter(c, (m) => audio.onLoadLog && audio.onLoadLog(m), diag, () => {
      // голоса уже ужаты, а поток не успевает: свёртка — самое дорогое из постоянного; лёгкая — в десятки раз дешевле
      if (mixer.verb === 'conv') { mixer.setVerb('light'); if (audio.onLoadLog) audio.onLoadLog('перегрузка — реверберация переключена на лёгкую'); }
    }, (st, m) => audio.onLoadSample && audio.onLoadSample(st, m), () => typeof document !== 'undefined' && document.visibilityState === 'hidden' && !BUSES.some((b) => mixer.isActive(b))); loadMeter.start(); } return loadMeter; },
    onLoadLog: null, // ядро подставляет запись в журнал
    onLoadSample: null, // и счёт нагрузки для диагностики (src/core/diag.js)
    // обстановка звука для диагностики: что звучит и как настроено (без названий)
    state() { const c = peekContext(); return c ? { sr: c.sampleRate, base: Math.round((c.baseLatency || 0) * 1000), out: Math.round((c.outputLatency || 0) * 1000), st: c.state, mode: device.mix.mode, perf: device.mix.perf, engine: device.mix.engine, verb: device.mix.verb, voices: synth.voiceCount, pads: drone.sounding, metro: !!metro.running } : null; },
    mixer, synth, drone, metro, arp,
    unlock: () => !!getContext(device.mix.mode),   // вызвать на первом жесте пользователя
    // Выход звука (слово автора 22.11.2026: «вывод в наушники и любой другой выход»): весь звук приложения на выбранное устройство,
    // где браузер/WebView умеет AudioContext.setSinkId; метроном идёт с остальным звуком (отдельный поток дал бы задержку клика)
    outputs: {
      supported: () => typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype,
      get id() { return device.mix.out || ''; },
      async list() { try { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput' && d.deviceId).map((d, i) => ({ id: d.deviceId, label: d.label || ('#' + (i + 1)) })); } catch { return []; } },
      async set(id) { device.mix.out = id || ''; save(); return setSinkPref(id); },
    },
    release: () => { if (isHeld()) hold(false); }, // «играть» в приложении снимает паузу из шторки (player.js)
    held: () => isHeld(),
    onHold, // fn(held) — пауза из шторки поставлена или снята: модули показывают, что звук стоит
    held: isHeld,
    ready: () => !!peekContext(),
    now,
    mf: (m) => midiFreq(m, a4()),
    // Текущий звук пианино (пресет и ручки панели) — чтобы другие инструменты звучали так же (глайдер)
    pianoPatch: () => pianoPatch(device.piano),
    bus: (name) => mixer.bus(name),
    // Короткая нота; opts: { bus = 'theory', dur = 0.9, preset — встроенный звук синтезатора (piano, organ, bell…) }
    playNote(midi, { bus = 'theory', dur = 0.9, preset = null } = {}) {
      const k = 'n' + n++;
      synth.on(midi, k, { bus, patch: preset ? presetOf(preset) || presetOf('piano') : null });
      after(dur * 1000, () => synth.off(k));
    },
    // opts.preset — встроенный звук синтезатора (как у playNote)
    playChord: (midis, opts = {}) => playChord(synth, midis, { ...opts, patch: opts.preset ? presetOf(opts.preset) : null }),
    playSeq: (midis, opts = {}) => playSeq(synth, midis, { ...opts, patch: opts.preset ? presetOf(opts.preset) : null }),
    chime,
    refTone,
    analyser,
    openMic: (deviceId) => openMic(device.mix.mode, deviceId),
    // Для записи: контекст и отвод всего, что звучит (после компрессора и прямой выход метронома), в узел:
    // into(node) → off(). null — звука нет
    tap() {
      const c = getContext(device.mix.mode);
      if (!c || !c.createMediaStreamDestination) return null;
      return { ctx: c, into: (node) => addTap(node) };
    },
    // Остановить всё (выход из сессии)
    stopAll() {
      if (metro.running) metro.stop();
      drone.stop();
      drone.keysOff();
      synth.all();
    },
  };
  return audio;
}
