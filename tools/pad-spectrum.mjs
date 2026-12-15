// Спектр пэда модуля «Дрон» без браузера: node tools/pad-spectrum.mjs [--old] [--bright] [--json файл]
// Голоса считает настоящий движок (src/audio/wl/airvoice.worklet.js — тот же код, что в AudioWorklet приложения),
// дальше — путь сигнала drone.js: уровень ноты и слоя, медленный фильтр «Движения» (без качания), общая цепочка
// пэдов (срез «Низ», два звена «Верх», «Место под голос»), шимер. Фильтры цепочки — по формулам спецификации Web Audio:
// у lowpass и highpass Q задаётся в дБ, у peaking — обычным числом. Зал и эффекты шины не входят: это сухой звук пэда.
// --old — цепочка, как была до 15.12.2026 (Q срезов «обычными» числами, а Web Audio читал их в дБ), для сравнения.
// --bright — «Яркость» 0 / 0,5 / 1 на ступени «средне» (средний слой и все три), вместо таблицы ступеней.
// Случайность голосов (фазы, плавание) — с постоянным зерном: два запуска дают одно и то же
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
import { normalizeDrone, stepped, layeredNotes, layerVolOf, toneTilt, subK, AIRS, LAYER_W, LAYER_B, NOTE_K, SHIM_K, FACTORY, qdB } from '../src/audio/drone.js';
import { airOf } from '../src/audio/airsound.js';

const SR = 48000, SEC = 9, TAIL = 3; // считаем 9 с, слушаем последние 3 (нарастание и мерцание уже вошли)
const args = process.argv.slice(2), OLD = args.includes('--old'), BR = args.includes('--bright'), jsonAt = args.indexOf('--json');

// ---- движок голоса из файла ворклета, в песочнице с глобалами AudioWorklet
let seed = 12345;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const sandbox = { sampleRate: SR, currentTime: 0, Math: Object.create(Math), Float32Array, Float64Array, Array, Map, Infinity, Number };
sandbox.Math.random = rand;
sandbox.AudioWorkletProcessor = class { constructor() { this.port = { onmessage: null, postMessage() {} }; } };
sandbox.registerProcessor = (name, cls) => { sandbox.Voice = cls; };
vm.createContext(sandbox);
vm.runInContext(readFileSync(new URL('../src/audio/wl/airvoice.worklet.js', import.meta.url), 'utf8'), sandbox);

function renderVoice(R, f, opts) {
  const v = new sandbox.Voice({ processorOptions: { R, f, t: 0, ...opts } });
  const N = SR * SEC, L = new Float32Array(N), Rr = new Float32Array(N), Q = 128, freq = [f], vib = [0];
  for (let i = 0; i < N; i += Q) {
    sandbox.currentTime = i / SR;
    const l = L.subarray(i, i + Q), r = Rr.subarray(i, i + Q);
    v.process([], [[l, r]], { freq, vib });
  }
  return [L, Rr];
}

// ---- биквады по спецификации Web Audio (Audio EQ Cookbook; lowpass/highpass: Q в дБ)
function biq(type, f0, Q, G = 0) {
  const w = 2 * Math.PI * f0 / SR, cs = Math.cos(w), sn = Math.sin(w);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lowpass' || type === 'highpass') {
    const al = sn / (2 * Math.pow(10, Q / 20));
    if (type === 'lowpass') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; } else { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
    a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al;
  } else { // peaking
    const A = Math.pow(10, G / 40), al = sn / (2 * Q);
    b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A;
  }
  return (fr) => { // |H(f)|²
    const z = 2 * Math.PI * fr / SR, c1 = Math.cos(z), s1 = Math.sin(z), c2 = Math.cos(2 * z), s2 = Math.sin(2 * z);
    const nr = b0 + b1 * c1 + b2 * c2, ni = -(b1 * s1 + b2 * s2), dr = a0 + a1 * c1 + a2 * c2, di = -(a1 * s1 + a2 * s2);
    return (nr * nr + ni * ni) / (dr * dr + di * di);
  };
}
// Q цепочки (значения параметров, как в drone.js: chainFor и startAir); OLD — до 15.12.2026
const Q_OLD = { hp: 0.5, lp: 0.54, lp2: 1.31, tone: 0.3 };
const Q_NOW = { hp: qdB(Math.SQRT1_2), lp: qdB(0.5412), lp2: qdB(1.3066), tone: qdB(Math.SQRT1_2) };
function chainH(d, Qs) {
  const hs = [biq('lowpass', 9000, Qs.tone)];
  hs.push(biq('highpass', d.lcOn ? d.lc : 10, Qs.hp));
  if (d.hcOn) hs.push(biq('lowpass', d.hc, Qs.lp), biq('lowpass', d.hc, Qs.lp2));
  if (d.room) hs.push(biq('peaking', 2000, 0.8, -2));
  return (fr) => hs.reduce((p, h) => p * h(fr), 1);
}
// шимер (addShimmer) — мимо «Тона», прямо в цепочку
const shimH = (Qs, d) => { const all = chainH(d, Qs), tone = biq('lowpass', 9000, Qs.tone); return (fr) => all(fr) / tone(fr); };

// ---- быстрое преобразование Фурье (по основанию 2) и средний спектр мощности окнами Ханна
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr; re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
const NF = 8192;
function powerSpec(x) { // последние TAIL секунд
  const from = x.length - SR * TAIL, P = new Float64Array(NF / 2), win = Float64Array.from({ length: NF }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / NF));
  let cnt = 0;
  for (let s = from; s + NF <= x.length; s += NF / 2) {
    const re = new Float64Array(NF), im = new Float64Array(NF);
    for (let i = 0; i < NF; i++) re[i] = x[s + i] * win[i];
    fft(re, im);
    for (let k = 0; k < NF / 2; k++) P[k] += re[k] * re[k] + im[k] * im[k];
    cnt++;
  }
  return P.map((p) => p / cnt);
}

export const BANDS = [[20, 80, 'гул <80'], [80, 150, '80–150'], [150, 300, '150–300'], [300, 600, '300–600'], [600, 1200, '600–1,2к'], [1200, 2500, '1,2–2,5к'], [2500, 5000, '2,5–5к'], [5000, 10000, '5–10к'], [10000, 20000, '>10к']];
const bin = (k) => k * SR / NF;

// Пэд целиком: настройки → спектр мощности (среднее по двум каналам) после цепочки
export function padSpectrum(d0, Qs = OLD ? Q_OLD : Q_NOW) {
  const d = normalizeDrone({ ...d0 }), ds = stepped(d), R0 = AIRS[ds.sound];
  const P = new Float64Array(NF / 2), H = chainH(ds, Qs), Hs = shimH(Qs, ds);
  const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);
  layeredNotes(ds).forEach(([m, lvl, o], i) => {
    const f = mf(m), R = airOf(R0, { sub: subK(f) });
    const [L, Rr] = renderVoice(R, f, { width: (0.3 + ds.width * 1.4) * LAYER_W[o], bright: (0.45 + ds.bright * 1.1) * LAYER_B[o], fade: Math.max(2, ds.fade * 1.6), uni: i === 0 ? 3 : 2 });
    const g = lvl * NOTE_K * toneTilt(f) * layerVolOf(ds, o), pl = powerSpec(L), pr = powerSpec(Rr);
    for (let k = 1; k < NF / 2; k++) P[k] += g * g * (pl[k] + pr[k]) / 2 * H(bin(k)); // ноты складываются по мощности (независимые)
  });
  if (ds.shimmer > 0.01) { // синус на октаву и треугольник на дуодециму над нотами верхнего слоя (не выше 5 кГц)
    const top = Math.max(...[2, 3, 4].filter((o) => ds.layers[o]), 2), notes = layeredNotes(ds).filter(([, , o]) => o === top).slice(0, 4);
    const ref = powerSpec(Float64Array.from({ length: SR * SEC }, (_, i) => Math.sin(2 * Math.PI * 1000 * i / SR))), peak1k = Math.max(...ref); // мощность синуса амплитуды 1 в бине
    const put = (fr, amp) => { const k = Math.round(fr * NF / SR); if (k > 0 && k < NF / 2) P[k] += amp * amp * peak1k * Hs(fr); };
    notes.forEach(([m]) => [[2, 1, 'sine'], [3, 0.55, 'tri']].forEach(([k, a, type]) => {
      const f = mf(m) * k; if (f > 5000) return;
      const amp = ds.shimmer * SHIM_K * a * (1 - (f / 5000) * 0.4) / Math.SQRT2; // панорама: половина мощности в каждый канал
      if (type === 'sine') put(f, amp); else for (let h = 1; h * f < 20000; h += 2) put(f * h, amp * 8 / (Math.PI * Math.PI * h * h));
    }));
  }
  const sg = ds.stepG || 1; // громкость ступени (тихо/громко) — общий множитель пэда
  if (sg !== 1) for (let k = 0; k < P.length; k++) P[k] *= sg * sg;
  return P;
}
export function summary(P) {
  let tot = 0, cen = 0;
  const band = BANDS.map(() => 0);
  for (let k = 1; k < P.length; k++) { const fr = bin(k); tot += P[k]; cen += P[k] * fr; const b = BANDS.findIndex(([a, z]) => fr >= a && fr < z); if (b >= 0) band[b] += P[k]; }
  // громкость по полосе 2,5–5 кГц относительно 300–600 Гц (дБ): «звон» и резкость против тела
  return { centroid: Math.round(cen / tot), pct: band.map((x) => Math.round((1000 * x) / tot) / 10), db: band.map((x) => Math.max(-99, Math.round(10 * Math.log10(x / tot)))), rmsDb: Math.round(10 * Math.log10(tot / (NF * NF / 8 / 2)) * 10) / 10 };
}

// ---- что считаем: каждый тембр × ступень × набор слоёв (созвучие по умолчанию — квинта от ля)
const SETS = { 'средний': { 2: false, 3: true, 4: false }, 'низ+сред': { 2: true, 3: true, 4: false }, 'сред+верх': { 2: false, 3: true, 4: true }, 'все три': { 2: true, 3: true, 4: true } };
if (process.argv[1] && process.argv[1].endsWith('pad-spectrum.mjs')) {
  const rows = [];
  const pad = (s, n) => String(s).padStart(n);
  console.log((OLD ? 'Цепочка до 15.12.2026 (горбы у срезов)' : 'Цепочка сейчас') + '; ля, квинта; срезы по умолчанию: Низ 70 Гц, Верх 7 кГц, «Место под голос»');
  console.log('полосы — доля энергии в дБ от всей (0 — вся энергия в полосе, −20 — сотая часть, −40 — десятитысячная)');
  console.log('тембр     ступень  слои       центр Гц  ' + BANDS.map(([, , n]) => pad(n, 9)).join('') + '   ср.кв. дБ');
  if (BR) { // «Яркость» от 0 до 1 на ступени «средне»: насколько сдвигается звук
    Object.keys(FACTORY).forEach((sound) => ['средний', 'все три'].forEach((sn) => [0, 0.5, 1].forEach((bright) => {
      seed = 12345;
      const s = summary(padSpectrum({ sound, pc: 9, chord: 'fifth', layers: SETS[sn], lvl: 1, bright }));
      rows.push({ sound, bright, layers: sn, ...s });
      console.log(sound.padEnd(9) + ' ярк ' + String(bright).padEnd(4) + ' ' + sn.padEnd(10) + pad(s.centroid, 8) + '  ' + s.db.map((x) => pad(x, 9)).join('') + pad(s.rmsDb, 10));
    })));
  } else Object.keys(FACTORY).forEach((sound) => [0, 1, 2].forEach((lvl) => Object.entries(SETS).forEach(([sn, layers]) => {
    seed = 12345;
    const s = summary(padSpectrum({ sound, pc: 9, chord: 'fifth', layers, lvl }));
    rows.push({ sound, lvl, layers: sn, ...s });
    console.log(sound.padEnd(9) + ' ' + ['тихо', 'средне', 'громко'][lvl].padEnd(8) + ' ' + sn.padEnd(10) + pad(s.centroid, 8) + '  ' + s.db.map((x) => pad(x, 9)).join('') + pad(s.rmsDb, 10));
  })));
  if (jsonAt >= 0) writeFileSync(args[jsonAt + 1], JSON.stringify(rows, null, 1));
}
