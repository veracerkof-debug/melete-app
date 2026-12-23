// Лента табов поверх видео: шесть струн внизу картинки, лады едут справа налево и проходят черту «сейчас» — видно, что
// взято и что дальше. Ноты — партия, снятая с этой записи (music/tabrec.js: laneNotes), правки в «Нотах» видны и здесь.
import { laneNotes } from '../../music/tabrec.js';

const PX = 120, HEAD = 0.24, SOON = 0.03; // точек на секунду, где черта, запас подсветки (с)

// o: { part (партия «С игры»), time(), playing(), tint } → { el, stop() }
export function createLane(box, o) {
  const el = document.createElement('canvas'); el.className = 'tablane'; el.setAttribute('aria-hidden', 'true');
  box.appendChild(el);
  const N = laneNotes(o.part);
  let raf = 0, tm = 0, last = '', dead = false;
  function draw() {
    const W = el.clientWidth, H = el.clientHeight, t = o.time(), key = W + 'x' + H + ':' + t.toFixed(3);
    if (!W || !H || key === last) return;
    last = key;
    const k = Math.min(3, window.devicePixelRatio || 1), g = el.getContext('2d');
    if (el.width !== Math.round(W * k) || el.height !== Math.round(H * k)) { el.width = Math.round(W * k); el.height = Math.round(H * k); }
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H);
    const pad = H * 0.13, gap = (H - 2 * pad) / 5, y = (s) => pad + (s - 1) * gap, x0 = W * HEAD, r = Math.max(7, gap * 0.52);
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1;
    for (let s = 1; s <= 6; s++) { g.beginPath(); g.moveTo(0, y(s)); g.lineTo(W, y(s)); g.stroke(); }
    g.strokeStyle = o.tint; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, 2); g.lineTo(x0, H - 2); g.stroke();
    g.font = '700 ' + Math.round(r * 1.5) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const from = t - x0 / PX - 0.3, to = t + (W - x0) / PX + 0.3;
    let i = 0, hi = N.length; // первая нота окна — двоичным поиском (долгие, начатые раньше, — с запасом 4 с)
    while (i < hi) { const m = (i + hi) >> 1; if (N[m].at < from - 4) i = m + 1; else hi = m; }
    for (; i < N.length && N[i].at < to; i++) {
      const n = N[i], x = x0 + (n.at - t) * PX, e = x + n.d * PX, on = n.at <= t + SOON && n.at + Math.max(0.15, n.d) > t;
      if (e < -r && x < -r) continue;
      g.globalAlpha = on ? 1 : n.at < t ? 0.45 : 0.95;
      if (e > x + r) { g.strokeStyle = on ? o.tint : 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y(n.s)); g.lineTo(e, y(n.s)); g.stroke(); }
      const w = n.f > 9 ? r * 1.45 : r;
      g.fillStyle = on ? o.tint : 'rgba(20,20,22,.92)';
      g.beginPath(); g.roundRect(x - w, y(n.s) - r, w * 2, r * 2, r * 0.7); g.fill();
      g.fillStyle = '#fff'; g.fillText(String(n.f), x, y(n.s) + 0.5);
    }
    g.globalAlpha = 1;
  }
  // играет — каждый кадр, стоит — пять раз в секунду (перемотка, размер окна); сняли с экрана — конец
  const loop = () => {
    if (dead || !el.isConnected) return;
    draw();
    if (o.playing()) raf = requestAnimationFrame(loop); else tm = setTimeout(loop, 200);
  };
  loop();
  return { el, stop() { dead = true; cancelAnimationFrame(raf); clearTimeout(tm); el.remove(); } };
}
