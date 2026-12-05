// Настройки инструментов на этом устройстве (не синхронизируются): микшер, пианино, пэды, тюнер, раскладки окон…
// Формат и ключ — как в прототипе (practice.v1.tools).
export const LS_T = 'practice.v1.tools';

// 'tanpura' — прежний звук: normalizeDrone переводит его в мягкий пэд с арпеджиатором
// новые — warm, glass, choir, organ; прежние id остаются допустимыми: normalizeDrone переводит их на новые (audio/drone.js)
export const DRONE_SOUNDS = ['warm', 'glass', 'choir', 'organ', 'worship', 'wair', 'wlight', 'wwarm', 'wchoir', 'soft', 'bow', 'tanpura', 'pad'];

export function deviceDefaults() {
  return {
    piano: { start: 0, oct: 4, size: 8, sound: 'piano' },
    drone: { pc: 9, oct: 3, fifth: true, octave: false, sound: 'warm', vol: 0.7 },
    pomo: { work: 25, short: 5, long: 15, every: 4, auto: true, pauseSession: true },
    theory: { pc: 0, minor: false, sev: false },
    scale: { pc: 9, type: 'minor' },
    tuner: { a4: 440, tuning: 'g_std', customs: [] },
    ws: { layout: 'F', panes: ['metro', 'tuner', 'drone', 'circle'], focus: 0 },
    wsMap: {}, lastAudio: {}, ear: {}, rh: {}, ui: {},
    mix: { metro: 1, piano: 0.9, drone: 1, audio: 1, mode: 'smooth', perf: 'full' },
    tab: { scale: 1, prof: 'tab', fs: 15, sec: 'tabs' },
  };
}

export function loadDevice(storage = globalThis.localStorage) {
  const d = deviceDefaults();
  try {
    const s = JSON.parse(storage.getItem(LS_T)) || {};
    Object.keys(d).forEach((k) => Object.assign(d[k], s[k] || {}));
    // Разделы, которых не было в прототипе (настройки новых модулей), — как есть
    Object.keys(s).forEach((k) => { if (!(k in d) && s[k] && typeof s[k] === 'object') d[k] = s[k]; });
  } catch { /* по умолчанию */ }
  if (!DRONE_SOUNDS.includes(d.drone.sound)) d.drone.sound = 'warm';
  // числа, от которых зависит раскладка и звук: битые (null, строка, ±1e9) — к умолчаниям, иначе зависание или NaN
  const def = deviceDefaults(), num = (o, k, lo, hi, dv) => { const v = o[k] == null || o[k] === '' ? NaN : Math.round(+o[k]); o[k] = Number.isFinite(v) && v >= lo && v <= hi ? v : dv; };
  num(d.piano, 'oct', 0, 7, def.piano.oct); num(d.piano, 'size', 5, 15, def.piano.size);
  num(d.drone, 'pc', 0, 11, def.drone.pc); num(d.drone, 'oct', 1, 6, def.drone.oct);
  num(d.theory, 'pc', 0, 11, def.theory.pc); num(d.scale, 'pc', 0, 11, def.scale.pc);
  if (typeof d.piano.sound !== 'string') d.piano.sound = def.piano.sound;
  if (d.drone.vol == null || !(+d.drone.vol >= 0 && +d.drone.vol <= 1.5)) d.drone.vol = def.drone.vol;
  ['metro', 'piano', 'drone', 'audio'].forEach((k) => { if (d.mix[k] == null || !(+d.mix[k] >= 0 && +d.mix[k] <= 1.5)) d.mix[k] = def.mix[k]; });
  d.piano.start = 0;
  if (!d.drone.layers || typeof d.drone.layers !== 'object' || Array.isArray(d.drone.layers)) {
    d.drone.layers = { 2: false, 3: false, 4: false };
    d.drone.layers[d.drone.oct || 3] = true;
  }
  // как прочитано на диске (не нормализованное: сравнение «не поменял ли кто-то» — по содержимому хранилища)
  if (storage) { try { lastSaved.set(storage, storage.getItem(LS_T)); } catch { /* */ } }
  return d;
}

// Настройки из резервной копии записаны прямо на диск и сейчас будет перезапуск: копия в памяти устарела — больше не
// пишется (иначе сохранение при уходе в фон или закрытии инструмента затёрло бы восстановленное)
// Пишется, только если в памяти что-то изменилось с прошлой записи: неизменённая копия не затирает записанное другим
// (резервная копия, вторая вкладка браузера)
let locked = false;
const lastSaved = new WeakMap(); // хранилище → последняя записанная (или прочитанная) копия
export const lockDevice = (v = true) => { locked = v; };
// soft — страховочная запись (закрытие инструмента, уход в фон): если с прошлой записи хранилище поменял кто-то другой,
// его версия остаётся (обычное сохранение после правки пишет всегда)
let onFail = () => {};
export const onDeviceWriteFail = (fn) => { onFail = fn || (() => {}); };
export function saveDevice(d, storage = globalThis.localStorage, { soft = false } = {}) {
  if (locked || !storage) return;
  const j = JSON.stringify(d), last = lastSaved.get(storage);
  if (j === last) return;
  try {
    if (soft && storage.getItem(LS_T) !== (last ?? null)) return;
    storage.setItem(LS_T, j); lastSaved.set(storage, j);
  } catch (e) { onFail(e); }
}
