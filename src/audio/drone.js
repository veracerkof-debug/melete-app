// Пэды и дрон: четыре тембра — «Тёплый», «Стекло», «Хор», «Орган» (слово автора 29.11.2026) — и отдельный слой «Шимер»
// поверх любого из них. Слои по октавам (у каждого своя громкость), созвучия, плавная смена нот.
// Настройки — объект device.drone (как в прототипе).
import { holdAt } from './param.js';
import { getContext, masterNode, sendToReverb, sendToHall, midiFreq } from './context.js';
import { pinkNoise } from './waves.js';
import { airVoice, AIR } from './airsound.js';
import { cancel, after, every } from './clock.js';
import { log as jlog } from '../core/log.js';

// Тембры: id → яркость по умолчанию. Названия — ключи i18n drone.snd.<id>. Все четыре — рецепты airsound.js (pwarm, pglass,
// pchoir, porgan): тёмная середина, воздух по бокам стерео, медленный фильтр, большой тёплый зал.
// У каждого тембра свой «заводской» набор (слово автора 29.11.2026: 90 % людей ничего не меняют): выбрал тембр — звучит закончено.
// Яркость, движение, ширина, нарастание (с), зал (rev — отражения, hall — большой зал; воздушный зал не тише 0,45), шимер, слои
export const FACTORY = {
  warm: { bright: 0.38, move: 0.45, width: 0.4, fade: 2.4, rev: 0.4, hall: 0.6, shimmer: 0, layerVol: { 2: 0.6, 3: 0.8, 4: 0.4 } },
  glass: { bright: 0.6, move: 0.5, width: 0.7, fade: 2, rev: 0.4, hall: 0.5, shimmer: 0.2, layerVol: { 2: 0.6, 3: 0.8, 4: 0.4 } },
  choir: { bright: 0.5, move: 0.5, width: 0.55, fade: 2.2, rev: 0.42, hall: 0.5, shimmer: 0, layerVol: { 2: 0.6, 3: 0.8, 4: 0.4 } },
  organ: { bright: 0.45, move: 0.4, width: 0.3, fade: 1.6, rev: 0.35, hall: 0.45, shimmer: 0, layerVol: { 2: 0.6, 3: 0.8, 4: 0.35 } },
  // «Поклонение»: низкий слой тише (под ним — бас), середина и верхний слой ведут; медленное вступление и большой зал
  worship: { bright: 0.5, move: 0.55, width: 0.65, fade: 2.5, rev: 0.4, hall: 0.65, shimmer: 0.15, layerVol: { 2: 0.25, 3: 1, 4: 0.7 } },
};
export const FACTORY_KEYS = ['bright', 'move', 'width', 'fade', 'rev', 'hall', 'shimmer', 'layerVol'];
export const SOUNDS = Object.fromEntries(Object.entries(FACTORY).map(([k, f]) => [k, f.bright])); // яркость по умолчанию
export const AIRS = { warm: 'pwarm', glass: 'pglass', choir: 'pchoir', organ: 'porgan', worship: 'pworship' };
// Прежние id (до 29.11.2026) → новые: сохранённые настройки, пресеты и сцены не ломаются
export const SOUND_MIGRATE = { wair: 'warm', wlight: 'glass', wwarm: 'warm', wchoir: 'choir', soft: 'warm', bow: 'warm', pad: 'warm', tanpura: 'warm' };
// Созвучия: интервалы от нажатой ноты
// sus42 — тоника, секунда, кварта, квинта; hmin — «гармонический минор» в понимании автора (05.11.2026): тоника и квинта,
// повышенная на полтона. sus4 остаётся для старых пресетов, dim — из квинтового круга
export const CHORDS = { root: [0], fifth: [0, 7], maj: [0, 4, 7], min: [0, 3, 7], sus42: [0, 2, 5, 7], hmin: [0, 8], sus4: [0, 5, 7], dim: [0, 3, 6] };
export const CHORD_SET = ['fifth', 'root', 'maj', 'min', 'sus42', 'hmin']; // созвучие касания (в настройках)
// Жесты по плитке (автор 05.11.2026): влево — мажор, вправо — минор, вверх — sus4+2, вниз — гармонический минор
export const DIRS = { left: 'maj', right: 'min', up: 'sus42', down: 'hmin' };
// Чувствительность жеста: сколько пикселей провести, чтобы сменилось созвучие
export const SENS = { low: 40, mid: 24, high: 12 };
export const LAYERS = [2, 3, 4]; // октавы слоёв: низкий, средний, высокий
export const LAYER_VOL = { 2: 0.6, 3: 0.8, 4: 0.4 };
// Заводские громкости слоёв до 06.12.2026 (низкий гудел, верхний звенел — слово автора): по ним узнаём, что человек их не трогал
const OLD_LV = { warm: [1, 0.8, 0.6], glass: [1, 0.8, 0.6], choir: [1, 0.8, 0.6], organ: [1, 0.8, 0.5], worship: [0.25, 1, 0.9] };
// Тембр сменили: заводские значения подставляются целиком, кроме того, что человек правил сам (d.edits — отметки по ключам);
// all — «Вернуть заводские»: всё, отметки сбрасываются
export function applyFactory(d, sound = d.sound, all = false) {
  const f = FACTORY[sound] || FACTORY.warm;
  if (!d.edits || all) d.edits = {};
  FACTORY_KEYS.forEach((k) => { if (!d.edits[k]) d[k] = JSON.parse(JSON.stringify(f[k])); });
  return d;
}
export const markEdit = (d, k) => { (d.edits ||= {})[k] = true; }; // громкость слоёв по умолчанию (как было до отдельных ползунков)
export const CUT_LO = [20, 400], CUT_HI = [1500, 16000]; // пределы срезов «Низ» и «Верх», Гц
export const ROOM_DB = -2; // «Место под голос»: мягкий провал на ~2 кГц (слово автора 29.11.2026)
// параметр к значению за ~30 мс; запланированное раньше (нарастание при старте) снимается, текущее значение остаётся
const smooth = (p, v, now) => { p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); p.setTargetAtTime(v, now, 0.03); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Q для lowpass / highpass в Web Audio — в дБ: «обычная» добротность → значение параметра
export const qdB = (q) => 20 * Math.log10(q);

// Громкость слоя 0…1 (нет значения — как по умолчанию)
export const layerVolOf = (d, o) => { const v = d.layerVol && d.layerVol[o]; return v >= 0 && v <= 1 ? +v : LAYER_VOL[o]; };
// Поправка на слух: низкие ноты тише слышны, высокие звонче — плавный наклон (на окружности 65…880 Гц)
export const toneTilt = (f) => clamp(Math.pow(220 / f, 0.3), 0.8, 1.45);
// Опора вниз (16′, подзвучие) только там, где она слышна: ниже ~70 Гц гудит, выше ~130 Гц — в полную силу
export const subK = (f) => clamp((f - 70) / 60, 0, 1);

// Дополняет настройки значениями по умолчанию (прототип: DC())
export function normalizeDrone(d) {
  if (!d.chord || !CHORDS[d.chord]) d.chord = d.fifth === false ? 'root' : 'fifth';
  // тампура (до 06.11.2026) → мягкий пэд и арпеджиатор (он даёт движение вместо щипков)
  if (d.sound === 'tanpura') d.arp = { ...(d.arp || {}), on: true };
  if (!(d.sound in SOUNDS)) {
    // «Воздух» был воздушным — при переходе остаётся немного шимера, если его ещё не трогали
    if (d.sound === 'wair' && d.shimmer == null) d.shimmer = 0.3;
    d.sound = SOUND_MIGRATE[d.sound] || 'warm';
  }
  if (d.gest == null) d.gest = true;      // созвучия жестом по плитке; выкл — только касание
  if (!SENS[d.sens]) d.sens = 'mid';
  if (d.wave == null) d.wave = 0.7;       // сила «волны громкости» при включении (сама волна — эффекты шины пэдов, fx.js)
  const F = FACTORY[d.sound];
  if (d.bright == null) d.bright = F.bright;
  if (d.move == null) d.move = F.move;
  if (d.width == null) d.width = F.width;
  if (d.fade == null) d.fade = F.fade;
  d.fade = clamp(+d.fade || F.fade, 0.2, 10);
  if (d.rev == null) d.rev = F.rev;
  if (!d.edits || typeof d.edits !== 'object') d.edits = {};
  d.rel = clamp(+d.rel || 3, 0.5, 8); // затухание пэда сетки при «Стоп», с
  if (d.xfade == null) d.xfade = true;
  if (d.hall == null) d.hall = F.hall;   // длинный зал (поклонение), 0…1
  if (d.air == null) d.air = 0;     // «Air» — тихая шумовая подложка по нотам созвучия, 0…1
  if (!(d.shimmer >= 0 && d.shimmer <= 1)) d.shimmer = F.shimmer; // «Шимер»: слой поверх тембра
  // громкость слоёв (низкий / средний / высокий)
  const lv = d.layerVol && typeof d.layerVol === 'object' ? d.layerVol : F.layerVol;
  d.layerVol = {}; LAYERS.forEach((o) => { d.layerVol[o] = layerVolOf({ layerVol: lv }, o); });
  // срезы пэда: выключены; «Низ» 80 Гц, «Верх» 9 кГц, когда включат
  d.lcOn = !!d.lcOn; d.hcOn = !!d.hcOn;
  d.lc = clamp(Math.round(+d.lc) || 80, CUT_LO[0], CUT_LO[1]);
  d.hc = clamp(Math.round(+d.hc) || 9000, CUT_HI[0], CUT_HI[1]);
  // Один раз (06.12.2026): пэды гудели в низах и звенели в верхах. Не правленые слои — новые заводские значения (ниже низ и верх),
  // срезы «Низ» 70 Гц и «Верх» 7 кГц — включены, если человек срезы не трогал. Свои настройки не меняются
  if (!(d.tame >= 1)) {
    d.tame = 1;
    const old = OLD_LV[d.sound], same = old && LAYERS.every((o, i) => Math.abs(d.layerVol[o] - old[i]) < 1e-9);
    if (same && !(d.edits && d.edits.layerVol)) LAYERS.forEach((o) => { d.layerVol[o] = F.layerVol[o]; });
    if (!d.lcOn && !d.hcOn && d.lc === 80 && d.hc === 9000) { d.lcOn = true; d.lc = 70; d.hcOn = true; d.hc = 7000; }
  }
  d.lvl = Number.isFinite(+d.lvl) && d.lvl !== null && d.lvl !== '' ? clamp(Math.round(+d.lvl), 0, 2) : 1; // ступень громкости пэда: 0 тихо, 1 средне, 2 громко
  if (d.room == null) d.room = true; // «Место под голос»: по умолчанию вкл
  if (d.view !== 'keys' && d.view !== 'circle') d.view = 'grid'; // вид: сетка, квинтовый круг или «пиано»
  if (d.ckey == null) d.ckey = 0; // круг: какая тональность наверху (шаг круга от до мажора)
  if (d.latch == null) d.latch = false;   // «пиано»: false — звучит, пока держат; true — касание вкл/выкл
  return d;
}

// Ноты слоёв [midi, уровень без громкости слоя, октава слоя]: созвучие в каждом включённом слое
export function layeredNotes(d) {
  const offs = CHORDS[d.chord] || CHORDS.fifth, notes = [];
  LAYERS.filter((o) => d.layers[o]).forEach((o) => {
    const b = 12 * (o + 1) + d.pc;
    offs.forEach((x, i) => notes.push([b + x, i ? 0.55 : 1, o]));
  });
  return notes;
}
// Ноты [midi, уровень] для текущих слоёв и созвучия; уровень уже с громкостью слоя
export function droneNotes(d) {
  return layeredNotes(d).map(([m, l, o]) => [m, l * layerVolOf(d, o)]);
}

// Расчёт уровня (проверка заводских наборов, tests/padlevels.test.js): оценка пика суммы всех нот слоёв, созвучия и шимера
// при громкости пэдов vol. Голос — середина 0,8 и боковые пары (airsound.js), опора, мерцание; ноты складываются как
// независимые (пик ≈ 3,2 среднеквадратичных); шимер — тоже. Это расчёт по схеме узлов, а не замер на слух или с устройства
export const SHIM_K = 0.05; // уровень одной составляющей шимера при шимере 1: на 10–15 дБ тише основы
// Нижний слой — тёмный и по центру, верхний — ярче и шире по сторонам стерео
export const LAYER_W = { 2: 0.45, 3: 1, 4: 1.25 }, LAYER_B = { 2: 0.8, 3: 1, 4: 1.1 };
export const NOTE_K = 0.14; // уровень одной ноты пэда (раньше 0,16; на 1,2 дБ тише: пэд под группой, пики суммы слоёв не выше −6 дБ)
// Приёмы пэдов из курса Upperroom (11–12.12.2026): «второй тембр» поверх основного (у них пэды стопкой: тёплый + яркий + пульс на
// октаву выше), «вдох» (реверс-нарастание с обрывом и хвостом зала), «мягкий переход» (дальняя тональность — дольше). Всё выключено
// по умолчанию; поля d.s2 / d.s2vol / d.soft / d.swellLen / d.swellLoop читаются здесь, в normalizeDrone их нет (старые данные те же)
export const s2Of = (d) => (d.s2 && d.s2 !== d.sound && d.s2 in AIRS ? d.s2 : '');
// Подмешивание второго тембра (отчёт 19.12.2026: «не слышно, что меняется»): левая половина шкалы — второй голос нарастает к основному,
// правая — основной (верхние слои) уходит, и на краю остаётся один второй. Раньше основной не менялся, и на слух разница пропадала
export const mainK = (d) => (s2Of(d) ? Math.max(0, Math.min(1, 2 * (1 - s2volOf(d)))) : 1);
export const s2volOf = (d) => (d.s2vol >= 0 && d.s2vol <= 1 ? +d.s2vol : 0.5);
const S2_K = 0.7, S2_BRIGHT = 1.25, S2_MAX = 4; // уровень второго тембра, его яркость относительно основного, нот не больше
// Хвост «вдоха» (19.12.2026, слово автора: «длиннющий хвост — в нём всё потеряется»): 0 — как был (зал), 1 — длинный (~20 с), 2 — огромный (~45 с).
// Длинные хвосты — временная пара линий задержки с взаимной обратной связью и срезом верха: затухание до −60 дБ за заданное время
export const swellTail = (d) => (d && (d.swellTail === 1 || d.swellTail === 2) ? d.swellTail : 0);
export const TAIL_SEC = [0, 20, 45];
export const tailFeedback = (sec, loop = 0.46) => Math.min(0.97, Math.pow(10, -3 * loop / Math.max(1, sec))); // коэффициент обратной связи на круг задержки
export const swellSec = (d, bpm) => clamp((d.swellLen === 8 ? 8 : 4) * 60 / (bpm >= 40 && bpm <= 200 ? bpm : 84), 1.5, 12);
export const isFar = (a, b) => { const x = (((b - a) % 12) + 12) % 12; return x !== 0 && x !== 5 && x !== 7; }; // дальняя тональность: не кварта и не квинта

export function padPeak(d0, { vol = 0.7 } = {}) {
  const d = normalizeDrone({ ...d0 }), R = AIR[AIRS[d.sound]], W = LAYER_W;
  const mf0 = (m) => midiFreq(m, 440);
  let sq = 0;
  layeredNotes(d).forEach(([m, lvl, o], i) => {
    const f = mf0(m), n = Math.min(i === 0 ? 3 : 2, R.uni), w = Math.min(1, (0.3 + d.width * 1.4) * W[o]);
    const sides = n === 1 ? [] : n === 2 ? [0.15 * w] : [0.4 * w, 0.4 * w];
    // составляющие голоса независимы по фазе: складываются по энергии; у хора часть энергии съедают форманты (lvl 1,6 подобран на слух именно под это)
    const parts = [0.8, ...sides, R.oct || 0, R.fifth || 0, (R.sub || 0) * subK(f), R.breath || 0], g = Math.sqrt(parts.reduce((x, y) => x + y * y, 0)) * (R.formant ? 0.575 : 1);
    const a = lvl * layerVolOf(d, o) * NOTE_K * toneTilt(f) * (R.lvl || 1) * g;
    sq += a * a;
  });
  const top = Math.max(...LAYERS.filter((o) => d.layers[o]), 2), partials = layeredNotes(d).filter(([, , o]) => o === top).slice(0, 4).length * 2;
  sq += partials * Math.pow(SHIM_K * d.shimmer * 0.8, 2);
  const s2 = s2Of(d);
  if (s2) { // второй тембр: до S2_MAX нот верхних слоёв, один голос на ноту
    const R2 = AIR[AIRS[s2]];
    layeredNotes(d).filter(([, , o]) => o >= 3).slice(0, S2_MAX).forEach(([m, lvl, o]) => {
      const f = mf0(m), parts = [0.8, R2.oct || 0, R2.fifth || 0, (R2.sub || 0) * subK(f), R2.breath || 0], g = Math.sqrt(parts.reduce((x, y) => x + y * y, 0)) * (R2.formant ? 0.575 : 1);
      const a = lvl * layerVolOf(d, o) * NOTE_K * toneTilt(f) * (R2.lvl || 1) * g * s2volOf(d) * S2_K;
      sq += a * a;
    });
  }
  return Math.sqrt(sq) * 3.2 * vol * (d0.stepG || 1);
}

// Ступени пэда (из курса Upperroom: динамика песни — ступенями, а не качелями «громко–тихо»): тихо — верх закрыт, только
// низкий и средний слои, шимер почти не слышен; средне — как настроено; громко — ярче, верхний слой и шимер полнее. Это
// не новые узлы звука, а сдвиг уже существующих живых параметров (яркость, громкость слоёв, шимер): плавно, без щелчков
// db — громкость всего пэда (15.12.2026): одни яркость и верхний слой давали тихо→громко всего +0,4…1,2 дБ по замеру,
// на слух ступени почти не различались. −4 / 0 / +2,5 дБ — заметная разница, но громко не перегружает (тест ниже)
export const STEP_FX = [{ b: -0.22, hi: 0.35, sh: 0.3, db: -4 }, { b: 0, hi: 1, sh: 1, db: 0 }, { b: 0.2, hi: 1.35, sh: 1.8, db: 2.5 }];
export function stepped(d, f = d.lvl) {
  f = clamp(+f, 0, 2); if (!(f >= 0) || Math.abs(f - 1) < 1e-6) return d;
  const i = Math.min(1, Math.floor(f)), k = f - i, A = STEP_FX[i], B = STEP_FX[i + 1], m = (x) => A[x] + (B[x] - A[x]) * k;
  const lv = { ...d.layerVol }; lv[4] = clamp(lv[4] * m('hi'), 0, 1);
  return { ...d, bright: clamp(d.bright + m('b'), 0, 1), shimmer: clamp(d.shimmer * m('sh'), 0, 1), layerVol: lv, stepG: Math.pow(10, m('db') / 20) };
}

export function createDrone({ mixer, getSettings, getA4 = () => 440, getBpm = () => 84 }) {
  // nodes — пэд сетки (одна нота с созвучием); keys — голоса режима «пиано» (нота → голос, все слои, без созвучия)
  let nodes = null, over = {};
  const swells = new Set(); // идущие «вдохи» ({ out, kill }): выключение пэдов гасит их (отчёт 19.12.2026: вдох звучал после «стоп»)
  let lastPc = null, swellTm = 0, swellN = 0; // lastPc — тональность пэда до смены; swellTm — повтор «вдоха»; swellN — звучащие «вдохи»
  let sf = null, stepTm = 0; // sf — плавающая ступень во время перехода (null — как в настройках)
  const nd = () => stepped(normalizeDrone(getSettings()), sf == null ? undefined : sf);
  const keys = new Map();
  const mf = (m) => midiFreq(m, getA4());
  // Шина пэдов микшера: громкость и выключение шины, её эффекты (волна громкости, эквалайзер…). Посылы в пространства —
  // через пост-фейдерные точки шины: ползунок и выключение глушат и хвост
  const level = () => getSettings().vol * (nd().stepG || 1); // громкость пэда с учётом ступени (тихо/громко)
  const out = () => mixer.bus('drone') || masterNode();
  const wet = (type) => (mixer.wet ? mixer.wet('drone', type) : null);
  const KEY_K = 0.7; // несколько клавиш сразу — каждая тише, сумма не перегружает



  // Общая цепочка пэдов: срез «Низ», срез «Верх», «Место под голос» (один узел, меняется параметром) → шина пэдов.
  // Создаётся один раз на контекст; голоса и арпеджиатор входят в неё, настройки правят только параметры
  let chain = null;
  function chainFor(c) {
    if (!chain || chain.c !== c) {
      const inG = c.createGain(), hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), lp2 = c.createBiquadFilter(), pk = c.createBiquadFilter();
      // У lowpass и highpass Web Audio читает Q в дБ (как fx.js): до 15.12.2026 стояли «обычные» 0,5 / 0,54 / 1,31 — это
      // 1,06 / 1,06 / 1,16 разами, и срезы поднимали полосу у своей частоты (у «Низа» 70 Гц — до +1,6 дБ на 75…110 Гц,
      // корни нижнего слоя на 2…2,6 дБ громче задуманного; у «Верха» — горб до +3,5 дБ под срезом). Замер: tools/pad-spectrum.mjs
      hp.type = 'highpass'; hp.frequency.value = 10; hp.Q.value = qdB(Math.SQRT1_2); // Баттерворт, 12 дБ/окт., без горба
      lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = qdB(0.5412); // срез «Верх» — два звена подряд (24 дБ/окт., Баттерворт): одно звено (12 дБ/окт.) почти не гасило звон (слово автора 05.12.2026)
      lp2.type = 'lowpass'; lp2.frequency.value = 20000; lp2.Q.value = qdB(1.3066);
      pk.type = 'peaking'; pk.frequency.value = 2000; pk.Q.value = 0.8; pk.gain.value = 0;
      inG.connect(hp).connect(lp).connect(lp2).connect(pk);
      chain = { c, inG, hp, lp, lp2, pk, dest: null };
      dr.cuts(true);
    }
    const dest = out();
    if (chain.dest !== dest) { try { chain.pk.disconnect(); } catch { /* */ } chain.pk.connect(dest); chain.dest = dest; }
    return chain;
  }

  // «Шимер» — отдельный слой поверх тембра: тихие синус и треугольник на октаву и октаву+квинту над нотами созвучия
  // (не выше 5 кГц), каждый со своим медленным мерцанием громкости, широко по стерео, свой посыл в зал. Громкость слоёв
  // (низкий / средний / высокий) на него не действует. Узлы создаются при запуске голоса; ползунок — параметр gain
  function addShimmer(c, d, master, t, v) {
    const top = Math.max(...LAYERS.filter((o) => d.layers[o]), 2), notes = layeredNotes(d).filter(([, , o]) => o === top).slice(0, 4);
    const g = c.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.setTargetAtTime(d.shimmer, t + 0.5, 1.2); // вступает медленно
    g.connect(master);
    const hallS = sendToHall(g, 0.7, wet('cathedral'));
    const lfos = [0.07, 0.12, 0.19].map((fq) => { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = fq; lg.gain.value = 0.35; l.connect(lg); l.start(t); v.os.push(l); return lg; });
    let n = 0;
    notes.forEach(([m]) => [[2, 'sine', 1], [3, 'triangle', 0.55]].forEach(([k, type, a]) => {
      const f = mf(m) * k;
      if (f > 5000) return;
      const o = c.createOscillator(), pg = c.createGain(), mod = c.createGain();
      o.type = type; o.frequency.value = f; o.detune.value = ((n * 7) % 9) - 4;
      pg.gain.value = SHIM_K * a * (1 - (f / 5000) * 0.4);
      mod.gain.value = 1;
      lfos[n % 3].connect(mod.gain);
      let to = pg;
      if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = (n % 2 ? 1 : -1) * (0.45 + 0.1 * (n % 3)); pg.connect(pn); to = pn; }
      o.connect(mod); mod.connect(pg);
      to.connect(g);
      o.start(t); v.os.push(o); n++;
    }));
    v.shim = { g, hallS };
  }

  // Пэд: каждая нота созвучия — голос airsound.js (рецепты pwarm, pglass, pchoir, porgan). Каждый слой (октава) — свой узел
  // громкости: ползунок слоя плавно правит параметр, голос не пересоздаётся. «Движение» — дыхание громкости и очень медленный
  // фильтр, «Ширина» — расстройка, «Яркость» — срез. Нижний слой тёмный и по центру, верхний — ярче и шире по сторонам
  function startAir(c, d, master, t, os, att, v) {
    const amp = c.createGain(), breath = c.createOscillator(), bgn = c.createGain(), tone = c.createBiquadFilter();
    amp.gain.value = 1;
    amp.connect(master);
    breath.frequency.value = 0.09;
    bgn.gain.value = 0.12 * d.move;
    breath.connect(bgn).connect(amp.gain);
    breath.start(t);
    os.push(breath);
    // медленный фильтр: ~0,05…0,15 Гц, глубина не больше 15 %; генератор есть всегда — «Движение» правит его параметры на ходу
    tone.type = 'lowpass'; tone.Q.value = qdB(Math.SQRT1_2); tone.frequency.value = 9000; // ровно до ~5 кГц, без горба (было 0,3 — в дБ это 1,03 раза)
    tone.connect(amp);
    const l = c.createOscillator(), lg = c.createGain();
    l.frequency.value = 0.04 + d.move * 0.11;
    lg.gain.value = 9000 * 0.15 * d.move;
    l.connect(lg).connect(tone.frequency);
    l.start(t);
    os.push(l);
    v.move = { bgn, l, lg };
    v.voices = [];
    v.lg = {};
    LAYERS.forEach((o) => { const g = c.createGain(); g.gain.value = layerVolOf(d, o); g.connect(tone); v.lg[o] = g; });
        v.mg = []; // основные голоса верхних слоёв: их уровень зависит от подмешивания второго тембра (mainK)
    layeredNotes(d).forEach(([m, lvl, o], i) => {
      const f = mf(m), g = c.createGain(), base = lvl * NOTE_K * toneTilt(f);
      g.gain.value = o >= 3 ? base * mainK(d) : base;
      if (o >= 3) v.mg.push({ g, base });
      g.connect(v.lg[o]);
      const a = airVoice(c, g, AIRS[d.sound], f, t, { width: (0.3 + d.width * 1.4) * LAYER_W[o], bright: (0.45 + d.bright * 1.1) * LAYER_B[o], fade: att ?? Math.max(2, d.fade * 1.6), uni: i === 0 ? 3 : 2, mul: { sub: subK(f) } });
      os.push(...a.srcs);
      v.voices.push({ a, o });
    });
    // второй тембр поверх основного: свои голоса верхних слоёв, общий регулятор громкости на слой (s2g), параметром
    const s2 = s2Of(d);
    v.s2g = {};
    if (s2) {
      layeredNotes(d).filter(([, , o]) => o >= 3).slice(0, S2_MAX).forEach(([m, lvl, o]) => {
        const f = mf(m), g = c.createGain();
        g.gain.value = lvl * NOTE_K * toneTilt(f);
        if (!v.s2g[o]) { const sg = c.createGain(); sg.gain.value = s2volOf(d) * S2_K; sg.connect(v.lg[o]); v.s2g[o] = sg; }
        g.connect(v.s2g[o]);
        const a = airVoice(c, g, AIRS[s2], f, t, { width: (0.3 + d.width * 1.4) * LAYER_W[o], bright: (0.45 + d.bright * 1.1) * LAYER_B[o] * S2_BRIGHT, fade: att ?? Math.max(2, d.fade * 1.6), uni: 1, mul: { sub: subK(f) } });
        os.push(...a.srcs);
        v.voices.push({ a, o, k: S2_BRIGHT });
      });
    }
    v.notes = droneNotes(d).map(([m, lvl]) => [mf(m), lvl]);
    if (d.air > 0.01) v.air = addAir(c, master, v.notes, d.air, t, os);
    if (d.shimmer > 0.01) addShimmer(c, d, master, t, v);
  }

  // Голос: d — настройки с нотой и созвучием; att — нарастание (клавиши — быстрее), k — доля громкости
  function voice(c, d, att, k = 1) {
    const t = c.currentTime, master = c.createGain();
    master.connect(chainFor(c).inG);
    // воздушным пэдам зал нужен всегда, хотя бы немного
    const hall = Math.max(0.45, d.hall);
    const send = sendToReverb(master, d.rev, wet('hall')), hallS = sendToHall(master, hall, wet('cathedral'));
    master.gain.setValueAtTime(0, t);
    master.gain.linearRampToValueAtTime(level() * k, t + Math.max(0.05, att));
    const os = [], v = { g: master, os, send, hallS, k, timer: null, lg: null, shim: null, air: null, voices: [], move: null, notes: [], d };
    startAir(c, d, master, t, os, att < 1 ? Math.max(0.12, att) : undefined, v);
    return v;
  }

  function release(v, fade) {
    cancel(v.timer);
    const { g, os } = v, t = g.context.currentTime;
    holdAt(g.gain, t);
    g.gain.linearRampToValueAtTime(0, t + fade);
    os.forEach((o) => { try { o.stop(t + fade + 0.1); } catch { /* ignore */ } });
    // отзвучавший голос отключается от шины, реверберации и зала: иначе каждое нажатие клавиши пэда и каждая смена
    // тональности оставляют цепочку в графе (голос уже убран из nodes/keys — к нему никто не вернётся)
    after((fade + 0.3) * 1000, () => { try { g.disconnect(); } catch { /* уже */ } if (v.shim) { try { v.shim.g.disconnect(); } catch { /* уже */ } if (v.shim.hallS) { try { v.shim.hallS.disconnect(); } catch { /* уже */ } } } });
  }
  // Клавиши: нарастание и затухание короче, чем у пэда, — клавиша отвечает пальцу
  const keyAtt = (d) => Math.min(d.fade, 0.3), keyRel = (d) => Math.max(0.5, Math.min(d.fade, 2));
  const keySet = (pc) => ({ ...nd(), pc, chord: 'root' });

  // Подписчики: что-то включили, выключили или сменили не из окна пэдов (пульт, часы, сцена) — окно перерисуется
  const subs = new Set();
  const changed = () => subs.forEach((fn) => { try { fn(); } catch (e) { (globalThis.reportError || console.error)(e); } });
  const dr = {
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
    notify: changed, // слой вывода (core/output-hooks.js): состояние «у них» поменялось — окна и арпеджиатор перечитывают
    get on() { return !!nodes; },
    // звучит ли хоть что-то: пэд или клавиши
    get sounding() { return !!nodes || keys.size > 0; },
    // созвучие, которое звучит сейчас (жест на плитке может отличаться от настройки)
    get chord() { return over.chord || nd().chord; },

    // o: { chord } — созвучие на этот раз (жест на плитке); без o — из настроек
    start(o, att) {
      const c = getContext(mixer.state.mode);
      if (!c) return;
      over = o ? { ...o } : {};
      const d = { ...nd(), ...over };
      lastPc = d.pc;
      nodes = voice(c, d, att ?? d.fade);
      changed();
    },

    // Затухание за fade секунд (по умолчанию 1,2 с)
    stop(fade = nd().rel) {
      // «вдох» не живёт сам по себе: выключили пэды — повтор по кругу снят, идущие «вдохи» гаснут
      if (swellTm) { cancel(swellTm); swellTm = 0; getSettings().swellLoop = false; }
      swells.forEach((x) => x.kill());
      if (!nodes) return;
      release(nodes, fade);
      nodes = null;
      changed();
    },

    // Тональность пэда (пульт, часы: «вперёд/назад» — полутон): то же созвучие, плавный переход
    tonic(pc) {
      const d = getSettings();
      d.pc = ((Math.round(pc) % 12) + 12) % 12;
      if (nodes) dr.swap(over); else changed();
    },

    // Смена тембра или слоёв: быстрый кроссфейд (0,4 с), а не нарастание и затухание пэда. Остальные настройки — live()
    retune() {
      if (nodes) { const o = over; dr.stop(0.4); dr.start(o, 0.4); }
      if (keys.size) { const on = [...keys.keys()]; dr.keysOff(0.4); on.forEach((pc) => dr.keyOn(pc, 0.3)); }
    },

    // Сменить ноту или созвучие: плавный переход (если включён) или перезапуск
    swap(o) {
      over = o ? { ...o } : {};
      if (!nodes) { dr.start(over); return; }
      const d = nd();
      if (!d.xfade) { dr.retune(); return; }
      let x = Math.max(0.4, Math.min(10, d.fade)); // кроссфейд между тональностями — как «Нарастание», до 10 с
      // «Мягкий переход» (Upperroom: соседние тональности — мягко, дальние требуют паузы): дальняя — кроссфейд вдвое дольше
      const far = d.soft && lastPc != null && isFar(lastPc, d.pc);
      if (far) x = Math.min(10, x * 2);
      lastPc = d.pc;
      if (far) jlog('pads', 'мягкий переход: дальняя тональность, кроссфейд ' + x.toFixed(1) + ' с');
      dr.stop(x);
      const f0 = d.fade;
      d.fade = x;
      dr.start(over);
      d.fade = f0;
    },

    // Режим «пиано»: клавиша pc звучит всеми включёнными слоями
    keyOn(pc, att) {
      const c = getContext(mixer.state.mode);
      if (!c) return;
      const d = keySet(pc);
      if (keys.has(pc)) release(keys.get(pc), 0.15);
      keys.set(pc, voice(c, d, att ?? keyAtt(d), KEY_K));
      changed();
    },
    keyOff(pc, fade) {
      const v = keys.get(pc);
      if (!v) return;
      release(v, fade ?? keyRel(nd()));
      keys.delete(pc);
      changed();
    },
    keysOff(fade) { [...keys.keys()].forEach((pc) => dr.keyOff(pc, fade)); },
    get held() { return new Set(keys.keys()); },

    // Вход цепочки пэдов (срезы, «Место под голос»): через него звучит и арпеджиатор
    input(c) { return chainFor(c).inG; },
    // Срезы и «Место под голос» — только параметрами, плавно (now — сразу, при создании)
    cuts(now = false) {
      if (!chain) return;
      const d = nd(), t = chain.c.currentTime, tau = now ? 0.001 : 0.08;
      chain.hp.frequency.setTargetAtTime(d.lcOn ? d.lc : 10, t, tau);
      chain.lp.frequency.setTargetAtTime(d.hcOn ? d.hc : 20000, t, tau);
      chain.lp2.frequency.setTargetAtTime(d.hcOn ? d.hc : 20000, t, tau);
      chain.pk.gain.setTargetAtTime(d.room ? ROOM_DB : 0, t, tau * 1.2);
    },
    // Громкость слоёв (низкий / средний / высокий): плавно, голоса не пересоздаются
    layerVol() {
      const d = nd();
      [nodes, ...keys.values()].forEach((v) => { if (v && v.lg) LAYERS.forEach((o) => v.lg[o].gain.setTargetAtTime(layerVolOf(d, o), v.g.context.currentTime, 0.08)); });
    },
    // Все настройки звучащего пэда — на ходу, плавно параметрами за ~20–60 мс, без пересоздания голоса (слово автора 29.11.2026):
    // яркость, движение, ширина, воздух, шимер, слои, срезы, «Место под голос», зал, громкость. Нарастание (fade) действует на
    // следующую ноту, смена тембра и созвучия — отдельно (retune, swap)
    live() {
      const d = nd();
      dr.cuts();
      dr.layerVol();
      dr.vol();
      dr.setReverb(d.rev);
      [nodes, ...keys.values()].forEach((v) => {
        if (!v) return;
        const c = v.g.context, now = c.currentTime;
        v.voices.forEach(({ a, o, k }) => a.live && a.live({ bright: (0.45 + d.bright * 1.1) * LAYER_B[o] * (k || 1), width: (0.3 + d.width * 1.4) * LAYER_W[o] }));
        if (v.move) {
          v.move.bgn.gain.setTargetAtTime(0.12 * d.move, now, 0.03);
          v.move.l.frequency.setTargetAtTime(0.04 + d.move * 0.11, now, 0.03);
          v.move.lg.gain.setTargetAtTime(9000 * 0.15 * d.move, now, 0.03);
        }
        if (v.hallS) v.hallS.gain.setTargetAtTime(Math.max(0.45, d.hall), now, 0.03);
        if (v.s2g) Object.values(v.s2g).forEach((sg) => smooth(sg.gain, s2volOf(d) * S2_K, now));
        if (v.mg) v.mg.forEach((x) => smooth(x.g.gain, x.base * mainK(d), now));
        // «Air»: уже есть — громкость параметром; ещё нет — создаётся (узлы добавляются, голос не трогаем)
        if (v.air) { smooth(v.air.g.gain, d.air * 0.9, now); v.air.sg.gain.setTargetAtTime(d.air * 0.25, now, 0.03); } else if (d.air > 0.01) v.air = addAir(c, v.g, v.notes, d.air, now, v.os);
        if (v.shim) smooth(v.shim.g.gain, d.shimmer, now); else if (d.shimmer > 0.01) addShimmer(c, { ...v.d, shimmer: d.shimmer }, v.g, now, v);
      });
    },
    // Ступень громкости пэда: плавный переход за ~1,6 с (параметры звучащих голосов правятся live(), узлы не создаются)
    step(n) {
      const s = getSettings(), to = clamp(Math.round(+n), 0, 2), from = sf == null ? normalizeDrone(s).lvl : sf;
      s.lvl = to;
      if (stepTm) cancel(stepTm);
      stepTm = 0;
      if (!dr.sounding || Math.abs(to - from) < 1e-6) { sf = null; dr.live(); return; }
      const t0 = performance.now(), dur = 1600;
      sf = from;
      stepTm = every(40, () => {
        const k = Math.min(1, (performance.now() - t0) / dur), e = k * k * (3 - 2 * k);
        sf = from + (to - from) * e;
        dr.live();
        if (k >= 1) { cancel(stepTm); stepTm = 0; sf = null; dr.live(); }
      });
    },
    // «Вдох» (реверс-нарастание, как реверс-лупер Upperroom для молитвы): тон тональности пэда (корень и квинта, верхние слои)
    // нарастает за swellLen долей и обрывается — зал доигрывает хвост. Отдельные временные узлы, убираются сами; не больше трёх сразу
    swell() {
      const c = getContext(mixer.state.mode);
      if (!c) return false;
      if (swellN >= 3) { jlog('pads', 'вдох: уже звучат три, пропущен', 'w'); return false; }
      try {
        const d = { ...nd(), chord: 'fifth', layers: { 2: false, 3: true, 4: true } }, T = swellSec(d, getBpm()), t = c.currentTime;
        const notes = layeredNotes(d).filter(([, , o]) => o >= 3).slice(0, 4);
        const m = c.createGain(), mo = c.createGain(); // m — нарастание и обрыв, mo — общий выход «вдоха» (его гасит «стоп»)
        m.gain.setValueAtTime(0.0001, t);
        m.gain.exponentialRampToValueAtTime(Math.max(0.001, level() * 0.8), t + T);
        m.gain.linearRampToValueAtTime(0, t + T + 0.06); // быстрый обрыв (60 мс, без щелчка): хвост — у зала, который уже принял звук
        m.connect(mo); mo.connect(chainFor(c).inG);
        const hall = sendToHall(mo, 1, wet('cathedral')), rev = sendToReverb(mo, 0.6, wet('hall'));
        // длинный/огромный хвост: две линии задержки с взаимной обратной связью, срез верха; вход — после нарастания (мимо обрыва m нельзя: берём сам звук)
        const tailK = swellTail(d), tailSec = TAIL_SEC[tailK], extra = [];
        if (tailK) {
          const fb = tailFeedback(tailSec), d1 = c.createDelay(1), d2 = c.createDelay(1), lp = c.createBiquadFilter(), g1 = c.createGain(), g2 = c.createGain(), snd = c.createGain(), ret = c.createGain();
          d1.delayTime.value = 0.37; d2.delayTime.value = 0.53; lp.type = 'lowpass'; lp.frequency.value = 2400; g1.gain.value = fb; g2.gain.value = fb;
          snd.gain.value = 0.55; ret.gain.value = 0.9;
          m.connect(snd); snd.connect(d1); d1.connect(lp); lp.connect(g1); g1.connect(d2); d2.connect(g2); g2.connect(d1); // кольцо
          lp.connect(ret); ret.connect(mo);
          extra.push(d1, d2, lp, g1, g2, snd, ret);
        }
        const os = [];
        notes.forEach(([n, lvl], i) => {
          const f = mf(n), g = c.createGain();
          g.gain.value = lvl * NOTE_K * toneTilt(f);
          g.connect(m);
          os.push(...airVoice(c, g, AIRS[d.sound], f, t, { width: 1, bright: 1.1, fade: T * 0.85, uni: 1, mul: { sub: 0 } }).srcs);
        });
        swellN++;
        const life = (T + 5 + tailSec) * 1000;
        const sw = { done: false, kill() { // «стоп»: плавно (0,6 с) убрать «вдох» вместе с хвостом
          if (sw.done) return;
          try { mo.gain.cancelScheduledValues(c.currentTime); mo.gain.setTargetAtTime(0, c.currentTime, 0.2); } catch { /* */ }
          after(1500, sw.end);
        }, end() {
          if (sw.done) return; sw.done = true; swells.delete(sw); swellN = Math.max(0, swellN - 1);
          os.forEach((o) => { try { o.stop(); } catch { /* уже */ } });
          [m, mo, hall, rev, ...extra].forEach((x) => { try { x && x.disconnect(); } catch { /* уже */ } });
        } };
        swells.add(sw);
        after(life, sw.end);
        jlog('pads', 'вдох: ' + T.toFixed(1) + ' с, нот ' + notes.length + ', хвост ' + (tailK ? tailSec + ' с' : 'зал') + (swellTm ? ', по кругу' : ''));
        return true;
      } catch (e) { jlog('pads', 'вдох не удался: ' + (e && e.message), 'w'); return false; }
    },
    // Повтор «вдоха» по кругу (реверс-лупер): следующий — когда кончился предыдущий; выключается кнопкой и «Стоп всё»
    swellLoop(on) {
      if (swellTm) { cancel(swellTm); swellTm = 0; }
      const s = getSettings();
      s.swellLoop = !!on;
      if (!on) return;
      const per = () => Math.round(swellSec(nd(), getBpm()) * 1000);
      dr.swell();
      const tick = () => { dr.swell(); swellTm = after(per(), tick); };
      swellTm = after(per(), tick);
    },
    setShimmer() { dr.live(); },
    // Громкость (настройка пэдов × микшер)
    vol() { [nodes, ...keys.values()].forEach((v) => { if (v) v.g.gain.setTargetAtTime(level() * v.k, v.g.context.currentTime, 0.05); }); },
    setReverb(x) { [nodes, ...keys.values()].forEach((v) => { if (v && v.send) v.send.gain.setTargetAtTime(x, v.send.context.currentTime, 0.05); }); },
    // длинный зал: посыл есть у каждого голоса (не тише 0,45) — только параметр
    setHall(x) { [nodes, ...keys.values()].forEach((v) => { if (v && v.hallS) v.hallS.gain.setTargetAtTime(Math.max(0.45, x), v.hallS.context.currentTime, 0.03); }); },
  };
  return dr;
}

// Розовый шум → полосы на частотах нот (Q ~ 18) → тихий уровень. Узлы-источники — в os (остановка)
export function addAir(c, dest, notes, amount, t, os) {
  const src = c.createBufferSource(), g = c.createGain(), sway = c.createOscillator(), sg = c.createGain();
  src.buffer = pinkNoise(c); src.loop = true;
  g.gain.value = 0;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(amount * 0.9, t + 3); // вступает медленно
  // медленное «дыхание» громкости
  sway.frequency.value = 0.07; sg.gain.value = amount * 0.25;
  sway.connect(sg).connect(g.gain);
  g.connect(dest);
  notes.forEach(([f, lvl]) => [[f, 1], [f * 2, 0.55]].forEach(([fq, k]) => {
    if (fq > 9000) return;
    const bp = c.createBiquadFilter(), bg = c.createGain();
    bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = 18;
    bg.gain.value = lvl * k * 1.6;
    src.connect(bp).connect(bg).connect(g);
  }));
  src.start(t); sway.start(t);
  os.push(src, sway);
  return { g, sg, amount };
}
