// Что слышно о струне: признаки записи для модели «звук → струна и лад» (src/audio/tabmodel.worker.js) и цены мест ноты
// для выбора аппликатуры (music/tabfinger.js: evidence). Модель — cnn_mtl (E. Reyhanlıoğlu, MIT), обучена на GuitarSet.
// Признаки — как у librosa 0.11: гармонический CQT (6 гармоник, 36 полос на октаву, 4 октавы от ДО контроктавы — в коде
// авторов написано «E2», но опубликованные веса обучены от C1: проверено замером, F1 0,33 против 0,89) и мел-спектр на 256 полос;
// оба — в дБ от своего пика, 80 дБ, 0…1. Чистые функции, без DOM (tests/tabsound.test.js).
import { cqt } from './cqt.js';
import { fft } from './analyze.js';

export const SR = 22050, HOP = 512, BINS = 144, HARM = [0.5, 1, 2, 3, 4, 5], MELS = 256, WIN = 19, STR = 6, CLS = 21;
const BPO = 36, F0 = 32.70319566257483 / 2, ALL = 264; // общая сетка: от половины ДО контроктавы до верха пятой гармоники
const HALF = (WIN - 1) / 2;
export const OPEN = [40, 45, 50, 55, 59, 64]; // строй, для которого обучена модель

// Амплитуды → дБ от пика, не ниже −80 → 0…1 (на месте). k — 20 (амплитуда) или 10 (мощность)
function toUnit(a, k) {
  let mx = 0;
  for (let i = 0; i < a.length; i++) if (a[i] > mx) mx = a[i];
  if (!(mx > 0)) return a.fill(0);
  const c = k / Math.LN10 / 80;
  for (let i = 0; i < a.length; i++) a[i] = Math.max(0, 1 + c * Math.log(a[i] / mx + 1e-12));
  return a;
}

// Гармонический CQT: все гармоники читаются из одной сетки (сдвиг на log2(h) октав, дробный — между соседними полосами)
// → [6 матриц: полоса × кадр]
export function hcqt(x) {
  const { mag, frames, nBins } = cqt(x, { sr: SR, hop: HOP, fmin: F0, nBins: ALL, bpo: BPO });
  const out = HARM.map((h) => {
    const at = BPO * Math.log2(h * 2), i0 = Math.floor(at + 1e-6), w = Math.max(0, at - i0), m = new Float32Array(BINS * frames);
    for (let b = 0; b < BINS; b++) {
      const k = i0 + b, g = 2 ** (-(b / BPO) / 2); // у cqt.js другая нормировка фильтров: √2 на октаву
      for (let t = 0; t < frames; t++) {
        const p = mag[t * nBins + k], q = k + 1 < nBins ? mag[t * nBins + k + 1] : p;
        m[b * frames + t] = (p * (1 - w) + q * w) * g;
      }
    }
    return toUnit(m, 20);
  });
  return { h: out, frames };
}

// Мел-шкала Слейни (librosa htk=False)
const hz2mel = (f) => (f < 1000 ? (3 * f) / 200 : 15 + Math.log(f / 1000) / (Math.log(6.4) / 27));
const mel2hz = (m) => (m < 15 ? (200 * m) / 3 : 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15)));
let bank = null;
function melBank() {
  if (bank) return bank;
  const N = 2048, top = hz2mel(SR / 2), pts = Array.from({ length: MELS + 2 }, (_, i) => mel2hz((top * i) / (MELS + 1)));
  bank = [];
  for (let m = 0; m < MELS; m++) {
    const a = pts[m], c = pts[m + 1], b = pts[m + 2], g = 2 / (b - a), k0 = Math.ceil((a * N) / SR), w = [];
    for (let k = k0; k <= N / 2 && (k * SR) / N < b; k++) { const f = (k * SR) / N; w.push(Math.max(0, Math.min((f - a) / (c - a), (b - f) / (b - c))) * g); }
    bank.push({ k0, w });
  }
  return bank;
}
export function mel(x, frames) {
  const N = 2048, B = melBank(), out = new Float32Array(MELS * frames), re = new Float32Array(N), im = new Float32Array(N), pw = new Float32Array(N / 2 + 1);
  const hann = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  for (let t = 0; t < frames; t++) {
    const s = t * HOP - N / 2;
    for (let i = 0; i < N; i++) { const j = s + i; re[i] = j >= 0 && j < x.length ? x[j] * hann[i] : 0; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k <= N / 2; k++) pw[k] = re[k] * re[k] + im[k] * im[k];
    for (let m = 0; m < MELS; m++) { const { k0, w } = B[m]; let a = 0; for (let i = 0; i < w.length; i++) a += w[i] * pw[k0 + i]; out[m * frames + t] = a; }
  }
  return toUnit(out, 10);
}

export function features(x) {
  const { h, frames } = hcqt(x);
  return { h, mel: mel(x, frames), frames };
}

// Окно кадра t (19 кадров, за краями — нули) → во входы модели на место n
export function fillWindow(F, t, H, M, n) {
  const T = F.frames, put = (src, bins, dst, off) => {
    for (let b = 0; b < bins; b++) for (let i = 0; i < WIN; i++) { const j = t - HALF + i; dst[off + b * WIN + i] = j >= 0 && j < T ? src[b * T + j] : 0; }
  };
  F.h.forEach((m, c) => put(m, BINS, H, (n * HARM.length + c) * BINS * WIN));
  put(F.mel, MELS, M, n * MELS * WIN);
}

// Кадр, по которому судят о струне ноты, — через 70 мс после удара (короткая нота — раньше). Один: замер на GuitarSet показал,
// что два и четыре кадра точнее не делают, а счёт в телефоне — вся цена модели. notes — [{ t, d, m }], секунды
export function framesOf(notes, frames) {
  return notes.map((n) => Math.max(0, Math.min(frames - 1, Math.round((n.t * SR) / HOP + Math.min(3, Math.max(1, (n.d * SR) / HOP))))));
}
// Вероятности кадра (get(j) → Float32Array 6 × 21) → что слышно о каждой ноте: { z — уверенность, что такая высота звучит
// (0…1), p — доля каждой струны, с толстой }; null — высота вне грифа модели (ми большой октавы … си второй, 19 ладов)
export function hearNotes(notes, at, get) {
  return notes.map((n, i) => {
    const P = get(at[i]), p = OPEN.map((o, s) => { const f = Math.round(n.m) - o; return f < 0 || f > CLS - 2 ? 0 : P[s * CLS + f]; });
    if (Math.round(n.m) < OPEN[0] || Math.round(n.m) > OPEN[5] + CLS - 2) return null;
    const z = p.reduce((a, b) => a + b, 0), r3 = (v) => Math.round(v * 1000) / 1000;
    return { z: r3(Math.min(1, z)), p: z > 0 ? p.map((v) => r3(v / z)) : p };
  });
}
// Ложная нота (обертон, призвук): модель такой высоты почти не слышит. Порог — из замера: соло F1 0,79 → 0,85
export const GHOST = 0.1;
// Услышанное → цены струн для fretNotes: уверенная струна — около нуля, невозможная — дорого, но не запрещено
export const soundCosts = (heard, w = 2) => heard.map((h) => (h && h.z >= 0.05 ? h.p.map((v) => -w * h.z * Math.log((v + 0.03) / 1.18)) : null));
