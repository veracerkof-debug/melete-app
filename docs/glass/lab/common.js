// Общая сцена лаборатории: одни и те же обои, одни и те же формы стекла, значки и (по ?content=1) список под стеклом.
// Каждый вариант (a.js SVG, b.js WebGL, c.js CSS) только рисует стекло по SHAPES. Параметры — query и postMessage.
export const W = 450, H = 800;
export const SHAPES = [
  { id: 'card', x: 13, y: 330, w: 424, h: 190, r: 28 },
  { id: 'r1', x: 13, y: 545, w: 60, h: 60, r: 30 },
  { id: 'r2', x: 83, y: 545, w: 60, h: 60, r: 30 },
  { id: 'r3', x: 153, y: 545, w: 60, h: 60, r: 30 },
  { id: 'tile', x: 233, y: 545, w: 204, h: 60, r: 22 },
  { id: 'pill', x: 13, y: 640, w: 424, h: 62, r: 31 },
];
export const DEFAULTS = { s: 1, ca: 0.5, body: 0.5, blur: 2, light: 1 };
const q = new URLSearchParams(location.search);
export const opts = { content: q.get('content') === '1', off: q.get('off') === '1', scroll: q.get('scroll') === '1', move: q.get('move') === '1', perf: q.get('perf') === '1' };
export const params = { ...DEFAULTS };
for (const k of Object.keys(DEFAULTS)) if (q.has(k)) params[k] = parseFloat(q.get(k));
export const DPR = Math.min(window.devicePixelRatio || 1, 3);

export function initScene() {
  const stage = document.getElementById('stage');
  stage.style.cssText = `position:relative;width:${W}px;height:${H}px;overflow:hidden;background:url(wallpaper.jpg) 0 0/${W}px ${H}px;touch-action:none`;
  let content = null;
  if (opts.content) content = makeContent(stage);
  const icons = makeIcons(stage);
  return { stage, content, icons };
}

// Список под стеклом: canvas (одинаковые пиксели у всех трёх вариантов; WebGL берёт его как текстуру).
export const ROW = 46, ROWS = 70;
function makeContent(stage) {
  const c = document.createElement('canvas'), h = ROWS * ROW;
  c.width = W * DPR; c.height = h * DPR; c.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${h}px;will-change:transform`;
  const x = c.getContext('2d'); x.scale(DPR, DPR);
  const names = ['Ave Maria', 'Caprice 24', 'Take Five', 'Blue Bossa', 'Autumn Leaves', 'Nocturne Op.9', 'Giant Steps', 'So What', 'Misty', 'Summertime'];
  for (let i = 0; i < ROWS; i++) {
    const y = i * ROW;
    x.fillStyle = 'rgba(20,52,60,.9)'; x.font = '600 17px system-ui,sans-serif'; x.fillText(names[i % 10] + ' · ' + (i + 1), 62, y + 21);
    x.fillStyle = 'rgba(30,70,80,.75)'; x.font = '13px system-ui,sans-serif'; x.fillText('вчера, ' + (5 + i * 3 % 40) + ' мин · 82 BPM', 62, y + 38);
    x.fillStyle = 'rgba(20,90,100,.85)'; x.beginPath(); x.arc(32, y + 24, 14, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(27, y + 17); x.lineTo(38, y + 24); x.lineTo(27, y + 31); x.fill();
    x.fillStyle = 'rgba(20,60,70,.18)'; x.fillRect(16, y + ROW - 1, W - 32, 1);
  }
  c.id = 'content'; stage.appendChild(c); return c;
}

const HUES = [[255, 214, 61, 0], [150, 60, 210, 0], [236, 88, 120, 0], [255, 150, 40, 0], [60, 130, 245, 0], [40, 40, 44, 0], [60, 200, 100, 0], [240, 240, 244, 0], [30, 160, 230, 0], [250, 100, 60, 0]];
function makeIcons(stage) {
  const box = document.createElement('div'); box.id = 'icons'; box.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:5';
  const add = (x, y, i) => { const d = document.createElement('i'); const [r, g, b] = HUES[i % HUES.length];
    d.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:44px;height:44px;border-radius:12px;background:linear-gradient(160deg,rgb(${Math.min(255, r + 40)},${Math.min(255, g + 40)},${Math.min(255, b + 40)}),rgb(${r},${g},${b}));box-shadow:0 1px 3px rgba(0,0,0,.25)`;
    d.innerHTML = `<b style="position:absolute;left:12px;top:12px;width:20px;height:20px;border-radius:${i % 2 ? 10 : 5}px;background:rgba(255,255,255,.85)"></b>`; box.appendChild(d); };
  for (let i = 0; i < 7; i++) add(28 + i * 58, 346, i);
  add(28, 404, 7);
  for (let i = 0; i < 5; i++) add(28 + i * 58, 649, i + 3);
  const lab = document.createElement('div'); lab.style.cssText = 'position:absolute;left:245px;top:563px;font:600 15px system-ui;color:#12333b;pointer-events:none';
  lab.textContent = 'Метроном'; box.appendChild(lab);
  stage.appendChild(box); return box;
}

// Прогон анимации: scroll — список едет под стеклом; move — стекло ездит над обоями. Возвращает массив отметок кадров.
export function startDriver(scene, hooks = {}) {
  const frames = []; window.__frames = frames; let t0 = 0, on = false, loop = false;
  const tick = (t) => {
    if (!on) { loop = false; return; } if (!t0) t0 = t; const s = (t - t0) / 1000; frames.push(t);
    if (opts.scroll && scene.content) scene.content.style.transform = `translate3d(0,${-(s * 140) % 1500}px,0)`;
    if (hooks.scroll) hooks.scroll((s * 140) % 1500);
    if (opts.move) { const dy = Math.sin(s * 2.2) * 70; scene.icons.style.transform = `translate3d(0,${dy}px,0)`; hooks.move && hooks.move(dy); }
    hooks.frame && hooks.frame(t);
    requestAnimationFrame(tick);
  };
  const go = () => { on = true; if (!loop) { loop = true; requestAnimationFrame(tick); } };
  window.__start = () => { frames.length = 0; t0 = 0; go(); };
  window.__stop = () => { on = false; return frames.slice(); };
  if ((opts.scroll || opts.move) && !opts.perf) go();
}

export function listenParams(apply) {
  window.addEventListener('message', (e) => { const d = e.data; if (!d || d.lab !== 1) return; Object.assign(params, d.params || {}); apply(params, d.params || {}); });
}
