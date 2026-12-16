// Воздушный звук для поклонения (пэды, клавиши, глайдер, терменвокс). Без пил и резонанса — от них звук «электронный»:
// основа — мягкие волны (почти синус, немного второй и третьей гармоник), несколько слегка расстроенных голосов,
// которые медленно и неравномерно «плывут» (как живой ансамбль, а не ровный хорус), высокая октава и квинта
// вступают позже основы (мерцание), тихое дыхание — розовый шум в полосе около ноты, мягкий фильтр без резонанса.
// Пространство — длинный зал (context.js: sendToHall) у того, кто звук играет.
// Цена: пэд — самый дорогой звук приложения (на один голос — унисон, октава, дыхание). Чтобы четыре источника звучали
// разом и не захлёбывались: «плавание» — не генератор на каждый голос унисона (это была половина всех генераторов),
// а автоматизация расстройки; дыхание — моно-шум; когда голосов уже много, новые берутся легче (унисон и мерцание меньше).
import { uniCap, PERF } from './perf.js';
import { partsWave, pinkNoise } from './waves.js';
import { after, every, cancel } from './clock.js';

// Рецепты. parts — гармоники основы; uni — голосов в унисоне, det — их расстройка (центы), drift — «плавание» (центы);
// oct, fifth — октава и квинта над ней (мерцание); sub — октава вниз; breath — дыхание; cut — фильтр (× частота ноты);
// vib — [частота, центы, задержка с]; formant — гласная «а» (хор); chiff — придых в начале (флейта);
// ping — яркие гармоники удара, гаснут за ~0,4 с (мягкое пиано), thump — войлочный удар молоточка;
// lvl — поправка громкости, чтобы все рецепты звучали одинаково громко
export const AIR = {
  air: { parts: [1, 0.16, 0.05, 0.015], uni: 3, det: 7, drift: 3, oct: 0.1, breath: 0.03, cut: 7 },
  light: { parts: [1, 0.08], uni: 3, det: 6, drift: 3, oct: 0.24, fifth: 0.09, breath: 0.045, cut: 10, lvl: 0.92 },
  warm: { parts: [1, 0.3, 0.12, 0.05, 0.02], uni: 3, det: 5, drift: 2, sub: 0.2, breath: 0.018, cut: 3.2, lvl: 0.92 },
  choir: { parts: [1, 0.55, 0.4, 0.28, 0.2, 0.14, 0.1, 0.07, 0.05, 0.035], uni: 3, det: 9, drift: 4, breath: 0.05, cut: 9, formant: true, vib: [4.6, 8, 0.9], lvl: 1.6 },
  flute: { parts: [1, 0.1, 0.03], uni: 1, det: 0, drift: 2, breath: 0.07, chiff: 0.22, cut: 8, vib: [5, 13, 0.55], lvl: 0.82 },
  // Рецепты пэдов модуля «Дрон» (29.11.2026). formant — свои форманты [[Гц, Q, доля]]; sub — 16′, vib — медленный дрейф «Leslie»
  pwarm: { parts: [1, 0.3, 0.12, 0.05, 0.02], uni: 3, det: 5, drift: 2, sub: 0.22, oct: 0.1, breath: 0.028, cut: 3, lvl: 0.9, lpFloor: 806 },
  pglass: { parts: [1, 0.04], uni: 2, det: 3, drift: 2, oct: 0.34, breath: 0.012, cut: 5.5, lvl: 0.85 },
  pchoir: { parts: [1, 0.55, 0.4, 0.28, 0.2, 0.14, 0.1, 0.07, 0.05, 0.035], uni: 3, det: 8, drift: 3, breath: 0.045, cut: 8, formant: [[620, 5, 1], [1000, 6, 0.75], [2850, 8, 0.22]], vib: [4.9, 6, 1.1], lvl: 1.6 },
  porgan: { parts: [1, 0.58, 0.1, 0.07, 0.02], uni: 2, det: 2.5, drift: 1.2, sub: 0.5, cut: 4.2, vib: [0.9, 2.2, 1], lvl: 0.8, lpFloor: 741 },
  // «Поклонение» (слово автора 05.12.2026: прежние пэды — гул без присутствия): центр звука выше (2–6 гармоники живые, как у хора и струнных),
  // октава вниз почти не добавляется, мерцание — тихое, дальше пэд «дышит» через зал; замер спектра — docs/tech/audio.md («Пэды: спектр»)
  pworship: { parts: [1, 0.5, 0.3, 0.18, 0.1, 0.06], uni: 3, det: 6, drift: 4, sub: 0, oct: 0.1, fifth: 0.04, breath: 0.035, cut: 7, lvl: 0.95 },
  felt: { parts: [1, 0.22, 0.06, 0.02], uni: 2, det: 3, drift: 1.5, cut: 5, ping: [1, 0.5, 0.35, 0.22, 0.14, 0.09, 0.05], thump: 0.12 },
};
export const isAir = (k) => !!AIR[k];

const rnd = (a, b) => a + Math.random() * (b - a);

// Движок в AudioWorklet (wl/airvoice.worklet.js): один узел на ноту, весь звук внутри — вместо ~20 узлов.
// Модуль грузится при создании контекста (context.js); пока не готов или выключен настройкой (perf.js: engine) —
// голоса строятся узлами, как раньше. Снаружи интерфейс тот же: airVoice → { out, srcs, set }
const WL = new WeakMap(); // контекст → 'loading' | 'ready' | 'none'
export function loadAirWorklet(c) {
  if (!c || !c.audioWorklet || WL.has(c)) return Promise.resolve(WL.get(c) === 'ready');
  WL.set(c, 'loading');
  return c.audioWorklet.addModule(new URL('./wl/airvoice.worklet.js', import.meta.url)).then(() => { WL.set(c, 'ready'); return true; }).catch((e) => { WL.set(c, 'none'); WL_ERR.set(c, String(e && e.message || e)); return false; });
}
const WL_ERR = new WeakMap();
export const airWlState = (c) => (WL.get(c) || 'no') + (WL_ERR.get(c) ? ': ' + WL_ERR.get(c) : '');
export const airEngine = (c) => (PERF.engine === 'wl' && WL.get(c) === 'ready' ? 'wl' : 'nodes');
// Срез фильтра голоса: f·cut·bright, но не ниже пола. Пол 700 Гц у тёплого и органа срабатывал почти на всех нотах
// среднего и нижнего слоя, и «Яркость» там ничего не меняла (замер 15.12.2026). Рецепт с lpFloor: пол тоже идёт за
// яркостью; при яркости по умолчанию среднего слоя он те же 700 Гц (lpFloor = 700 / множитель яркости по умолчанию)
export const lpCut = (R, f, bright) => Math.max(R.lpFloor ? R.lpFloor * bright : 700, Math.min(18000, f * (R.cut || 7) * bright));

function airVoiceWl(c, dest, R, f, t, { width, bright, fade, vibIn, body, uni }) {
  const n = uniCap(uni ? Math.min(uni, R.uni) : R.uni);
  const node = new AudioWorkletNode(c, 'melete-airvoice', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { R, f, t, width, bright, fade, body, uni: n } });
  const freq = node.parameters.get('freq'), vib = node.parameters.get('vib');
  freq.value = f;
  if (vibIn) vibIn.connect(vib);
  node.connect(dest);
  let stopped = false;
  const src = { // то, что вызывающие останавливают, как генератор
    stop(at = c.currentTime) {
      if (stopped) return; stopped = true;
      node.port.postMessage({ k: 'stop', t: at });
      after(Math.max(0, at - c.currentTime) * 1000 + 120, () => { try { node.disconnect(); } catch { /* */ } if (vibIn) { try { vibIn.disconnect(vib); } catch { /* */ } } });
    },
    disconnect() {}, addEventListener() {}, start() {},
  };
  return { out: node, srcs: [src], set(fq, tau = 0.03) { freq.setTargetAtTime(fq, c.currentTime, tau); }, live(p) { if (!stopped) node.port.postMessage({ k: 'live', width: p.width, bright: p.bright }); } };
}

// Сколько воздушных голосов звучит сейчас (по всему приложению): считаем по концу первого генератора голоса
let live = 0;
export const airLive = () => live;
// Бюджет под нагрузкой (ступень): 0 — до 6 голосов, как задумано; 1 — до 14: унисон не больше двух, без плавания,
// мерцание одним генератором; 2 — дальше по одному генератору на всё (созвучие из многих нот всё равно звучит густо).
// Плавание — самое дорогое в голосе: расстройка, меняющаяся во времени, считается генератором на каждый отсчёт
const tierNow = () => (live < 6 ? 0 : live < 14 ? 1 : 2);
const budget = (tier, n) => (tier === 0 ? n : tier === 1 ? Math.min(n, 2) : 1);

// «Плавание» расстройки автоматизацией: каждые 1,2…2,2 с — новая случайная цель в пределах ±amt центов, к которой
// параметр подходит плавно. Один таймер на все голоса, цели ставятся на 30 с вперёд (фоновая вкладка режет таймеры)
const drifting = new Set();
let driftTimer = null;
const HORIZON = 30, DRIFT_TICK = 5000;
function driftMore(d) {
  const { c, p, base, amt } = d;
  while (d.next < c.currentTime + HORIZON) {
    p.setTargetAtTime(base + rnd(-amt, amt), d.next, 0.6);
    d.next += rnd(1.2, 2.2);
  }
}
function drift(c, p, base, amt, t) {
  const d = { c, p, base, amt, next: t };
  driftMore(d);
  drifting.add(d);
  if (!driftTimer) driftTimer = every(DRIFT_TICK, () => { drifting.forEach(driftMore); });
  return d;
}
function undrift(ds) {
  ds.forEach((d) => drifting.delete(d));
  if (!drifting.size && driftTimer) { cancel(driftTimer); driftTimer = null; }
}

// Один голос (нота). dest — куда звучать; f — частота; t — начало.
// opts: width (ширина, 0…1,5), bright (×фильтр), fade — за сколько секунд вступает мерцание,
//       vibIn — узел вибрато «от руки» (центы, подключается к расстройке), body — { decay, floor }: основа гаснет сама,
//       uni — не больше стольких голосов в унисоне (лёгкий вариант для созвучий из многих нот),
//       mul — ручки звука (множители рецепта, 1 — как задумано): breath — дыхание, shim — мерцание, drift — плавание,
//       vib — вибрато, hammer — удар молоточка, sub — опора вниз (16′)
// → { set(f, tau), srcs (что остановить), out }
export const airOf = (kind, mul) => {
  const B = AIR[kind] || AIR.air;
  if (!mul) return B;
  const k = (x) => (mul[x] == null ? 1 : +mul[x]);
  return { ...B, sub: (B.sub || 0) * k('sub'), breath: (B.breath || 0) * k('breath'), chiff: (B.chiff || 0) * k('breath'), oct: (B.oct || 0) * k('shim'), fifth: (B.fifth || 0) * k('shim'),
    drift: (B.drift || 0) * k('drift'), vib: B.vib && [B.vib[0], B.vib[1] * k('vib'), B.vib[2]], thump: (B.thump || 0) * k('hammer'), pingAmp: 0.55 * k('hammer') };
};
// Вход «разности каналов»: моно-сигнал уходит в левый канал как есть, в правый — с обратным знаком. В стерео это
// ширина, при сложении каналов (моно-колонка) — ноль: расстроенные голоса не гасят середину и громкость не «качает»
export function sideInto(c, dest) {
  const s = c.createGain(), inv = c.createGain(), m = c.createChannelMerger(2);
  s.channelCount = 1; s.channelCountMode = 'explicit';
  inv.gain.value = -1;
  s.connect(m, 0, 0); s.connect(inv).connect(m, 0, 1);
  m.connect(dest);
  return s;
}

export function airVoice(c, dest, kind, f, t, { width = 1, bright = 1, fade = 2.5, vibIn = null, body = null, uni = 0, mul = null } = {}) {
  if (airEngine(c) === 'wl') return airVoiceWl(c, dest, airOf(kind, mul), f, t, { width, bright, fade, vibIn, body, uni });
  const R = airOf(kind, mul), srcs = [], tr = [], tier = tierNow(); // tr — [параметр, множитель частоты, предел]
  const out = c.createGain(), lp = c.createBiquadFilter(), mix = c.createGain();
  lp.type = 'lowpass';
  lp.Q.value = -10.46; // мягкий фильтр без горба, Q 0,3 (в Web Audio Q у lowpass — в дБ: 20·lg 0,3), как в ворклете
  out.gain.value = R.lvl || 1;
  lp.connect(out).connect(dest);
  // основа гаснет к floor за decay секунд, если задано (клавиши под пэдом)
  let core = mix;
  if (body) {
    core = c.createGain();
    core.gain.setValueAtTime(1, t);
    core.gain.setTargetAtTime(body.floor, t + 0.02, body.decay / 3);
    mix.connect(core);
  }
  if (R.formant) { // хор: форманты гласной «а» и немного прямого звука
    const dry = c.createGain();
    dry.gain.value = 0.35;
    core.connect(dry).connect(lp);
    (Array.isArray(R.formant) ? R.formant : [[800, 5, 1], [1150, 6, 0.7], [2900, 8, 0.22]]).forEach(([fq, q, g0]) => {
      const bp = c.createBiquadFilter(), bg = c.createGain();
      bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q; bg.gain.value = g0 * 1.5;
      core.connect(bp).connect(bg).connect(lp);
    });
  } else core.connect(lp);
  const vibs = [];
  if (vibIn) vibs.push(vibIn);
  if (R.vib) { // своё вибрато: вступает с задержкой, как у певца или флейтиста
    const lo = c.createOscillator(), lg = c.createGain();
    lo.frequency.value = R.vib[0] * rnd(0.95, 1.05);
    lg.gain.setValueAtTime(0, t);
    lg.gain.setValueAtTime(0, t + R.vib[2]);
    lg.gain.linearRampToValueAtTime(R.vib[1], t + R.vib[2] + 0.8);
    lo.connect(lg);
    lo.start(t);
    srcs.push(lo);
    vibs.push(lg);
  }
  const pan = (node, p) => {
    if (!p || !c.createStereoPanner) return node;
    const pn = c.createStereoPanner();
    pn.pan.value = Math.max(-1, Math.min(1, p));
    node.connect(pn);
    return pn;
  };
  const sideOscs = []; // боковые голоса унисона: ширина и расстройка правятся на ходу (live)
  const osc = (mult, wave, gain, detune, p, to = mix) => {
    const o = c.createOscillator(), g = c.createGain();
    if (wave) o.setPeriodicWave(wave); else o.type = 'sine';
    o.frequency.value = f * mult;
    o.detune.value = detune;
    vibs.forEach((v) => v.connect(o.detune));
    g.gain.value = gain;
    o.connect(g);
    pan(g, p).connect(to);
    o.start(t);
    srcs.push(o);
    tr.push([o.frequency, mult]);
    return { o, g };
  };
  // основа: унисон, который не «качает» в моно (маленькая колонка, телефон, зал складывают каналы): голос 0 —
  // середина без расстройки; остальные — пары ±расстройка только в разности каналов (sideInto); стартуют вместе —
  // в каждом ухе громкость почти не плавает, в моно разность исчезает. Плавание — только у одиночного голоса
  const n = uniCap(budget(tier, uni ? Math.min(uni, R.uni) : R.uni)), wave = partsWave(c, R.parts), ds = [], pairs = Math.ceil((n - 1) / 2);
  const { o: o0 } = osc(1, wave, 0.8, 0, 0);
  if (n === 1 && R.drift && tier === 0) ds.push(drift(c, o0.detune, 0, R.drift, t));
  if (n > 1) {
    const side = sideInto(c, mix);
    for (let i = 1; i < n; i++) {
      const sg = i % 2 ? 1 : -1;
      const so = osc(1, wave, sg * (n === 2 ? 0.15 : 0.4) * Math.min(1, width), sg * (Math.ceil(i / 2) / pairs) * R.det * width, 0, side);
      sideOscs.push({ ...so, kg: sg * (n === 2 ? 0.15 : 0.4), kd: sg * (Math.ceil(i / 2) / pairs) * R.det });
    }
  }
  // учёт живых голосов: первый генератор основы кончается — голос кончился
  live++;
  srcs[srcs.length - n].addEventListener('ended', () => { live = Math.max(0, live - 1); undrift(ds); }, { once: true });
  // мерцание сверху и опора снизу — вступают медленнее основы
  const swell = (amt) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amt, t + fade);
    g.connect(lp);
    return g;
  };
  if (R.oct) { // мерцание: два генератора по сторонам; под нагрузкой — один (с расстройкой, в середине)
    const g = swell(R.oct);
    osc(2, null, 0.7, 0, 0, g);
    if (budget(tier, 2) > 1) osc(2, null, 0.3, 4, 0, sideInto(c, g)); // расстроенный — только в разности каналов
  }
  if (R.fifth) osc(3, null, 1, rnd(-3, 3), 0, swell(R.fifth));
  if (R.sub) osc(0.5, null, R.sub, 0, 0);
  // удар мягкого пиано: яркие гармоники быстро гаснут, остаётся тёплая основа
  if (R.ping) {
    const { g } = osc(1, partsWave(c, R.ping), 0, 0, 0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(R.pingAmp ?? 0.55, t + 0.004);
    g.gain.setTargetAtTime(0, t + 0.01, 0.14);
  }
  // шум в полосе около ноты (моно); срез низа нужен только низким нотам — у высоких полоса и так выше 350 Гц
  const noise = (amt, to) => {
    const src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(), fc = Math.min(9000, f * 2);
    src.buffer = pinkNoise(c, true);
    src.loop = true;
    src.loopStart = rnd(0, 3);
    bp.type = 'bandpass'; bp.frequency.value = fc; bp.Q.value = 0.9;
    g.gain.value = amt;
    let tail = bp;
    if (fc < 1200) { const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 350; bp.connect(hp); tail = hp; }
    src.connect(bp); tail.connect(g).connect(to);
    src.start(t, rnd(0, 3));
    srcs.push(src);
    tr.push([bp.frequency, 2, 9000]);
    return g;
  };
  // дыхание: тихий шум в полосе около ноты; у флейты — придых в начале
  if (R.breath || R.chiff) {
    const g = noise(R.breath || 0, out);
    if (R.chiff) {
      g.gain.setValueAtTime(R.chiff, t);
      g.gain.setTargetAtTime(R.breath || 0, t + 0.03, 0.06);
    }
  }
  if (R.thump) { // войлочный удар: низкий глухой шум, 40 мс
    const src = c.createBufferSource(), lpn = c.createBiquadFilter(), g = c.createGain();
    src.buffer = pinkNoise(c, true);
    lpn.type = 'lowpass'; lpn.frequency.value = Math.min(900, f * 2.5);
    g.gain.setValueAtTime(R.thump, t);
    g.gain.setTargetAtTime(0, t + 0.004, 0.015);
    src.connect(lpn).connect(g).connect(out);
    src.start(t, rnd(0, 3));
    src.stop(t + 0.12);
  }
  const cutOf = (fq) => lpCut(R, fq, bright);
  lp.frequency.value = cutOf(f);
  let fNow = f;
  return {
    out, srcs,
    // «Яркость» и «Ширина» на ходу, плавно параметрами (без пересоздания голоса)
    live(p) {
      const now = c.currentTime;
      if (p.bright != null) { bright = p.bright; lp.frequency.setTargetAtTime(cutOf(fNow), now, 0.02); }
      if (p.width != null) sideOscs.forEach((x) => { x.g.gain.setTargetAtTime(x.kg * Math.min(1, p.width), now, 0.02); x.o.detune.setTargetAtTime(x.kd * p.width, now, 0.02); });
    },
    set(fq, tau = 0.03) {
      const now = c.currentTime;
      fNow = fq;
      tr.forEach(([p, m, max = 24000]) => p.setTargetAtTime(Math.min(max, fq * m), now, tau));
      lp.frequency.setTargetAtTime(cutOf(fq), now, Math.max(tau, 0.05));
    },
  };
}
