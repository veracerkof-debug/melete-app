// Гриф гитары (SVG), вид гитариста: тонкая струна сверху, низкая внизу; лады слева направо. Подсвечивается конкретная нота пути:
// cur — нужная сейчас (крупно, с названием и пальцем), next — следующая (бледное кольцо), done — только что сыгранные.
// Классы .fbs-* — в modules/scales/scales.css.
export function fretSVG({ view, cur = null, next = null, done = [], label = '', finger = 0 }) {
  const [lo, hi] = view, W = 360, H = 170, L = 26, R = 350, T = 18, B = 148, n = hi - lo + 1, fw = (R - L) / n, sy = (B - T) / 5;
  const x = (f) => L + (f - lo + 0.5) * fw, y = (s) => T + (s - 1) * sy;
  let s = '<svg class="fbs" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">';
  for (let f = lo; f <= hi + 1; f++) s += '<line class="fbs-f' + (f === 0 ? ' nut' : '') + '" x1="' + (L + (f - lo) * fw) + '" x2="' + (L + (f - lo) * fw) + '" y1="' + T + '" y2="' + B + '"/>';
  for (let k = 1; k <= 6; k++) s += '<line class="fbs-s" x1="' + L + '" x2="' + R + '" y1="' + y(k) + '" y2="' + y(k) + '" style="stroke-width:' + (0.8 + (k - 1) * 0.35) + '"/>';
  for (let f = Math.max(lo, 1); f <= hi; f++) if ([3, 5, 7, 9, 12, 15].includes(f)) s += '<circle class="fbs-m" cx="' + x(f) + '" cy="' + (T + (B - T) / 2) + '" r="4"/>';
  for (let f = Math.max(lo, 1); f <= hi; f++) s += '<text class="fbs-n" x="' + x(f) + '" y="' + (H - 10) + '" text-anchor="middle">' + f + '</text>';
  done.forEach((d, i) => { s += '<circle class="fbs-d" cx="' + x(d.fret) + '" cy="' + y(d.str) + '" r="' + (7 - Math.min(3, (done.length - 1 - i))) + '" opacity="' + (0.25 + 0.15 * i) + '"/>'; });
  if (next) s += '<circle class="fbs-x" cx="' + x(next.fret) + '" cy="' + y(next.str) + '" r="12"/>';
  if (cur) s += '<circle class="fbs-c" cx="' + x(cur.fret) + '" cy="' + y(cur.str) + '" r="15"/><text class="fbs-l" x="' + x(cur.fret) + '" y="' + (y(cur.str) + 5) + '" text-anchor="middle">' + (finger ? finger : label) + '</text>';
  return s + '</svg>';
}
