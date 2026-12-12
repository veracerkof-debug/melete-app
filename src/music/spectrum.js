// Анализ звука записи (слово автора 12.12.2026): по частотным полосам — где в записи много, где мало. Чистые функции без DOM и звука.
// Усреднённый спектр (окна Ханна, FFT 4096, шаг в половину окна) → энергия по семи полосам, громкость, пик, размах.
// Сравнение двух записей (своего пэда с образцом) — разница по полосам в дБ. Отчёт текстом — чтобы показать нейросети или человеку.
export const BANDS = [
  { id: 'sub', lo: 20, hi: 60 }, { id: 'bass', lo: 60, hi: 250 }, { id: 'lowmid', lo: 250, hi: 500 }, { id: 'mid', lo: 500, hi: 2000 },
  { id: 'himid', lo: 2000, hi: 4000 }, { id: 'pres', lo: 4000, hi: 8000 }, { id: 'air', lo: 8000, hi: 16000 },
];
const N = 4096, HOP = 2048, FLOOR = -120;
const db = (p) => (p > 1e-12 ? 10 * Math.log10(p) : FLOOR);

// FFT по основанию 2 на месте (re, im — Float64Array длины n)
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < h; k++) {
        const a = i + k, b = a + h, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

// x — моно, sr — частота дискретизации → { bands: [{ id, lo, hi, db, share }], rmsDb, peakDb, crestDb, centroid, sec }
// db — уровень полосы относительно полной шкалы; share — доля энергии полосы (0…1) среди семи полос
export function analyzeSpectrum(x, sr, maxSec = 90) {
  const len = Math.min(x.length, Math.floor(maxSec * sr)), start = Math.floor((x.length - len) / 2);
  const win = new Float64Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const half = N / 2, acc = new Float64Array(half), re = new Float64Array(N), im = new Float64Array(N);
  let frames = 0, sq = 0, peak = 0;
  for (let i = 0; i < len; i++) { const v = x[start + i]; sq += v * v; const a = Math.abs(v); if (a > peak) peak = a; }
  for (let p = 0; p + N <= len; p += HOP) {
    for (let i = 0; i < N; i++) { re[i] = x[start + p + i] * win[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 1; k < half; k++) acc[k] += re[k] * re[k] + im[k] * im[k];
    frames++;
  }
  const bin = sr / N, norm = frames ? 1 / (frames * N * N * 0.375) : 0; // Ханн: сумма квадратов окна ≈ 0,375·N
  const raw = BANDS.map((b) => {
    let e = 0; const k0 = Math.max(1, Math.ceil(b.lo / bin)), k1 = Math.min(half - 1, Math.floor(Math.min(b.hi, sr / 2) / bin));
    for (let k = k0; k <= k1; k++) e += acc[k];
    return e * norm * 2; // обе половины спектра
  });
  const tot = raw.reduce((a, b) => a + b, 0) || 1;
  let cs = 0, ce = 0; for (let k = 1; k < half; k++) { cs += k * bin * acc[k]; ce += acc[k]; }
  const rms = len ? Math.sqrt(sq / len) : 0;
  return {
    bands: BANDS.map((b, i) => ({ id: b.id, lo: b.lo, hi: b.hi, db: Math.round(db(raw[i]) * 10) / 10, share: raw[i] / tot })),
    rmsDb: Math.round(db(rms * rms) * 10) / 10, peakDb: Math.round(db(peak * peak) * 10) / 10,
    crestDb: Math.round((db(peak * peak) - db(rms * rms)) * 10) / 10, centroid: ce ? Math.round(cs / ce) : 0, sec: Math.round(len / sr),
  };
}

// Разница двух отчётов по полосам: a относительно b, в дБ (с поправкой на общую громкость — сравнивается «форма», а не «громче/тише»)
export function compareSpectra(a, b) {
  const off = (a.rmsDb - b.rmsDb);
  return { gainDb: Math.round(off * 10) / 10, bands: a.bands.map((x, i) => ({ id: x.id, lo: x.lo, hi: x.hi, diff: Math.round((x.db - b.bands[i].db - off) * 10) / 10 })) };
}

const hz = (v) => (v >= 1000 ? v / 1000 + ' кГц' : v + ' Гц');
// Текст отчёта (русский: его читает автор и нейросеть); name — имя записи
export function reportText(r, name = '', cmp = null, refName = '') {
  const L = ['Анализ звука' + (name ? ': ' + name : '') + ' (' + r.sec + ' с)', 'Громкость (RMS) ' + r.rmsDb + ' дБFS, пик ' + r.peakDb + ' дБFS, размах ' + r.crestDb + ' дБ, центр спектра ' + r.centroid + ' Гц', 'Полосы (уровень, доля энергии):'];
  r.bands.forEach((b, i) => L.push('  ' + hz(b.lo) + '–' + hz(b.hi) + ': ' + b.db + ' дБ, ' + Math.round(b.share * 100) + ' %' + (cmp ? ', относительно «' + (refName || 'образца') + '»: ' + (cmp.bands[i].diff > 0 ? '+' : '') + cmp.bands[i].diff + ' дБ' : '')));
  return L.join('\n');
}
