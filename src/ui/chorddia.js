// Схема аккорда гитары (SVG) — общая для главной новичка и тренажёра аккордов. Классы .bgcd-* — в ui/screens.css.
// opts.mark — номера струн (1 — тонкая … 6 — низкая), которые подсветить (не звучат), opts.ok — струны, что звучат верно.
// Схема аккорда (гитара, 6 значений от низкой струны: null — глушить, 0 — открытая, n — лад) → SVG-строка; цвета — классами .bgcd-*
export function chordSVG(frets, opts = {}) {
  const W = 240, H = 150, L = 24, R = 216, T = 26, B = 142, N = 5, gx = (R - L) / 5, gy = (B - T) / N;
  const pressed = frets.filter((f) => f > 0), lo = pressed.length ? Math.min(...pressed) : 1, hi = pressed.length ? Math.max(...pressed) : 1;
  const base = hi > N ? lo : 1;
  const bad = (i) => ((opts.mark || []).includes(6 - i) ? ' bad' : '');
  let s = '<svg class="bgcd" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">';
  for (let i = 0; i <= N; i++) s += '<line class="bgcd-f' + (i === 0 && base === 1 ? ' nut' : '') + '" x1="' + L + '" x2="' + R + '" y1="' + (T + i * gy) + '" y2="' + (T + i * gy) + '"/>';
  for (let i = 0; i < 6; i++) s += '<line class="bgcd-s' + bad(i) + '" x1="' + (L + i * gx) + '" x2="' + (L + i * gx) + '" y1="' + T + '" y2="' + B + '"/>';
  frets.forEach((f, i) => {
    const x = L + i * gx;
    if (f == null) s += '<text class="bgcd-m" x="' + x + '" y="' + (T - 9) + '" text-anchor="middle">×</text>';
    else if (f === 0) s += '<circle class="bgcd-o' + bad(i) + '" cx="' + x + '" cy="' + (T - 12) + '" r="4.5"/>';
    else {
      const cy = T + (f - base + 0.5) * gy;
      s += '<circle class="bgcd-d' + bad(i) + '" cx="' + x + '" cy="' + cy + '" r="9"/>';
      if (opts.fingers && opts.fingers[i]) s += '<text class="bgcd-t" x="' + x + '" y="' + (cy + 4.2) + '" text-anchor="middle">' + opts.fingers[i] + '</text>'; // номер пальца (1 — указательный … 4 — мизинец)
    }
  });
  if (base > 1) s += '<text class="bgcd-n" x="' + (R + 4) + '" y="' + (T + gy * 0.5 + 4) + '">' + base + '</text>';
  return s + '</svg>';
}
