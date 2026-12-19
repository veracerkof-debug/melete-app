// Схема аккорда гитары (SVG) — общая для главной новичка и тренажёра аккордов. Классы .bgcd-* — в ui/screens.css.
// opts.strings — подписи строя под схемой (E A D G B e). opts.mark — номера струн (1 — тонкая … 6 — низкая), которые подсветить (не звучат), opts.ok — струны, что звучат верно.
// Схема аккорда (гитара, 6 значений от низкой струны: null — глушить, 0 — открытая, n — лад) → SVG-строка; цвета — классами .bgcd-*
export function chordSVG(frets, opts = {}) {
  // Стандартная «вертикальная» схема, как в сборниках аккордов: струны — вертикали (слева низкая, справа тонкая), лады — горизонтали,
  // сверху ○ (открытая) и × (не играть), толстый порожек у первого лада, у аккордов выше — номер лада слева; баррэ — перекладиной.
  // Пропорция узкая и высокая (~3:4), 4 лада (5 — если зажим шире), кружки крупнее, номера пальцев внутри (opts.fingers).
  const pressed = frets.filter((f) => f > 0), lo = pressed.length ? Math.min(...pressed) : 1, hi = pressed.length ? Math.max(...pressed) : 1;
  const base = hi > 4 ? lo : 1, N = hi - base + 1 > 4 ? 5 : 4;
  const W = 140, L = 30, R = 120, T = 36, gx = (R - L) / 5, gy = 26, B = T + N * gy, H = B + (opts.strings ? 26 : 12), r = 9;
  const bad = (i) => ((opts.mark || []).includes(6 - i) ? ' bad' : '');
  const fg = opts.fingers || null, X = (i) => L + i * gx, Y = (f) => T + (f - base + 0.5) * gy;
  let s = '<svg class="bgcd" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">';
  for (let i = 0; i <= N; i++) s += '<line class="bgcd-f' + (i === 0 && base === 1 ? ' nut' : '') + '" x1="' + L + '" x2="' + R + '" y1="' + (T + i * gy) + '" y2="' + (T + i * gy) + '"/>';
  for (let i = 0; i < 6; i++) s += '<line class="bgcd-s' + bad(i) + '" x1="' + X(i) + '" x2="' + X(i) + '" y1="' + T + '" y2="' + B + '"/>';
  // баррэ: один палец на нескольких струнах одного лада — перекладина (только когда пальцы известны)
  const barred = new Set();
  if (fg) [1, 2, 3, 4].forEach((n) => {
    const ix = frets.map((f, i) => (f > 0 && fg[i] === n ? i : -1)).filter((i) => i >= 0);
    if (ix.length > 1 && ix.every((i) => frets[i] === frets[ix[0]])) {
      const a = Math.min(...ix), b = Math.max(...ix), y = Y(frets[ix[0]]);
      s += '<rect class="bgcd-b" x="' + (X(a) - r) + '" y="' + (y - r) + '" width="' + (X(b) - X(a) + 2 * r) + '" height="' + 2 * r + '" rx="' + r + '"/>';
      ix.forEach((i) => barred.add(i));
      s += '<text class="bgcd-t" x="' + X(a) + '" y="' + (y + 4) + '" text-anchor="middle">' + n + '</text>';
    }
  });
  frets.forEach((f, i) => {
    const x = X(i);
    if (f == null) s += '<path class="bgcd-m" d="M' + (x - 5) + ' ' + (T - 17) + 'l10 10M' + (x + 5) + ' ' + (T - 17) + 'l-10 10"/>';
    else if (f === 0) s += '<circle class="bgcd-o' + bad(i) + '" cx="' + x + '" cy="' + (T - 12) + '" r="5.5"/>';
    else if (!barred.has(i)) {
      s += '<circle class="bgcd-d' + bad(i) + '" cx="' + x + '" cy="' + Y(f) + '" r="' + r + '"/>';
      if (fg && fg[i]) s += '<text class="bgcd-t" x="' + x + '" y="' + (Y(f) + 4) + '" text-anchor="middle">' + fg[i] + '</text>'; // номер пальца (1 — указательный … 4 — мизинец)
    }
  });
  if (opts.strings) ['E', 'A', 'D', 'G', 'B', 'e'].forEach((n, i) => { s += '<text class="bgcd-l" x="' + X(i) + '" y="' + (B + 17) + '" text-anchor="middle">' + n + '</text>'; }); // строй под схемой
  if (base > 1) s += '<text class="bgcd-n" x="' + (L - 9) + '" y="' + (T + gy * 0.5 + 4.5) + '" text-anchor="end">' + base + '</text>';
  return s + '</svg>';
}
