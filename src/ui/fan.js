// Веер инструментов (слово автора 12.12.2026: круговое меню вместо быстрого доступа на главной). Потянуть вкладку «Инструменты» вверх —
// над пальцем раскрывается веер: любимые инструменты и «Ещё» (второй уровень, без отпускания пальца). Ведёшь в сторону нужного, отпускаешь.
// Нет конфликта с удержанием вкладки (оно открывает правку): здесь движение вверх, а у удержания палец стоит.
// Защита от случайных касаний: нужно вытянуть палец вверх не меньше OPEN_PX и в основном вертикально; в центре и вне веера отпускание
// ничего не открывает; в веере только «открыть инструмент» (ничего не запускается и не удаляется). Всё пишется в журнал (раздел `fan`).
import './fan.css';
import { log } from '../core/log.js';
import { count as dCount } from '../core/diag.js';

export const OPEN_PX = 34, DEAD_PX = 52, RADIUS = 124, SPREAD = 168; // порог открытия, мёртвая зона у центра, радиус веера, раскрытие веера (градусы)
export const MORE_DWELL = 260; // мс на «Ещё», после которых раскрывается второй уровень

// Допустимые углы веера у края экрана: лепестки не уходят за экран, веер наклоняется в сторону, где есть место
export function rangeFor(cx, width = 390, r = RADIUS, half = 34, max = 84) {
  const lim = (room) => Math.min(max, (Math.asin(Math.max(0, Math.min(1, (room - half) / r))) * 180) / Math.PI);
  let lo = -lim(cx), hi = lim(width - cx);
  if (hi - lo < 100) { const m = (lo + hi) / 2; lo = m - 50; hi = m + 50; } // слишком узко: хотя бы 100° раскрытия
  return { lo, hi };
}
// Углы лепестков веера (градусы от направления «вверх», влево −, вправо +)
export function anglesFor(n, lo = -SPREAD / 2, hi = SPREAD / 2) {
  if (n <= 0) return [];
  if (n === 1) return [(lo + hi) / 2];
  const step = (hi - lo) / (n - 1);
  return Array.from({ length: n }, (_, i) => lo + i * step);
}
// Раскладка лепестков по экрану (слово автора 13.12.2026: кружки налезали друг на друга, подписи обрезались). Одно правило масштаба u — от размера экрана
// (узкий 320 → 0,82, планшет → 1,3); лепесток — значок и подпись в коробке bw × bh. Лепестки идут кольцами вокруг пальца: куда коробка помещается
// в экран (у нижнего края — только вверх, посередине — полное кольцо), там и лежат, не задевая друг друга; не помещается — второе, третье кольцо
// снаружи (первые в списке — ближе к пальцу и сверху). Возвращает точки (от пальца: x вправо, y вниз), u и v — «несвобода» (0 — всё свободно).
const PETAL_TOP = 30; // коробка лепестка начинается на столько выше его точки (значок 48 u + подпись)
export function layoutFan(n, cx, cy, W = 390, H = 844) {
  const u = Math.max(0.82, Math.min(1.3, Math.min(W, H * 0.55) / 390)), bw = 70 * u, bh = 66 * u, top = PETAL_TOP * u, gap = 2; // теснее (слово автора 14.12.2026)
  // Чистое кольцо (слово автора 13.12.2026: «странно» — значки были разбросаны двумя рядами): до восьми лепестков стоят РОВНО по одной
  // окружности, с равными углами, над точкой касания и целиком в экране; радиус — наименьший, при котором коробки не задевают друг друга
  if (n >= 1 && n <= 10) {
    for (let R = 78 * u; R <= 150 * u; R += 3 * u) {
      const A = Array.from({ length: n }, (_, i) => (360 * i) / n), P = A.map((a) => ({ x: Math.sin((a * Math.PI) / 180) * R, y: -Math.cos((a * Math.PI) / 180) * R }));
      if (!P.every((p, i) => P.every((q, j) => j <= i || Math.abs(p.x - q.x) >= bw + gap || Math.abs(p.y - q.y) >= bh + gap))) continue;
      const loX = R + bw / 2 + 4, hiX = W - R - bw / 2 - 4, loY = R + top + 10, hiY = H - R - (bh - top) - 6;
      if (loX > hiX || loY > hiY) break; // по высоте или ширине кольцо целиком не помещается — прежняя раскладка дугами
      const near = cy - R - 46 * u, Cx = Math.max(loX, Math.min(hiX, W / 2)), Cy = Math.max(loY, Math.min(hiY, Math.max(near - 150 * u, Math.min(near, H / 2)))); // и по высоте к середине экрана, но не дальше 150 u от прежнего места над пальцем // по центру экрана по ширине (слово автора 14.12.2026), над точкой касания по высоте
      return { u, lo: -180, hi: 180, full: true, v: 0, bw, bh, top, pts: P.map((p, i) => ({ a: A[i], x: Cx - cx + p.x, y: Cy - cy + p.y, ring: 0, i })) };
    }
  }
  const pos = (r, a) => ({ x: Math.sin((a * Math.PI) / 180) * r, y: -Math.cos((a * Math.PI) / 180) * r });
  const inside = (p) => cx + p.x - bw / 2 >= 4 && cx + p.x + bw / 2 <= W - 4 && cy + p.y - top >= 10 && cy + p.y - top + bh <= H - 6;
  const bad = (pts) => {
    const B = pts.map((p) => ({ l: cx + p.x - bw / 2, t: cy + p.y - top, r: cx + p.x + bw / 2, b: cy + p.y - top + bh }));
    let v = 0;
    B.forEach((a, i) => {
      v += (Math.max(0, 4 - a.l) + Math.max(0, a.r - (W - 4)) + Math.max(0, 10 - a.t) + Math.max(0, a.b - (H - 6))) * 60;
      for (let j = i + 1; j < B.length; j++) { const w = Math.min(a.r, B[j].r) - Math.max(a.l, B[j].l) + gap, h = Math.min(a.b, B[j].b) - Math.max(a.t, B[j].t) + gap; if (w > 0 && h > 0) v += w * h; }
    });
    return v;
  };
  const apart = (r, x, y) => { const p = pos(r, x), q = pos(r, y); return Math.abs(p.x - q.x) >= bw + gap + 2 || Math.abs(p.y - q.y) >= bh + gap + 2; };
  // допустимый промежуток углов кольца радиуса r вокруг «вверх» (0°): пока коробка внутри экрана; весь круг — full
  const span = (r) => {
    let lo = 0, hi = 0;
    if (!inside(pos(r, 0))) return { lo: 0, hi: 0, full: false };
    while (hi < 180 && inside(pos(r, hi + 1))) hi++;
    while (lo > -180 && inside(pos(r, lo - 1))) lo--;
    return hi - lo >= 359 ? { lo: -180, hi: 180, full: true } : { lo, hi, full: false };
  };
  // c лепестков кольца: полное — через равные углы от «вверх» по часовой; дуга — с равным шагом симметрично; самый малый шаг, при котором соседи
  // не задевают друг друга (чуть шире — для воздуха); null — не помещаются
  const arrange = (r, g, c) => {
    if (g.full) { if (c === 1) return [0]; const A = Array.from({ length: c }, (_, i) => (360 * i) / c); return A.every((a, i) => apart(r, A[(i + c - 1) % c], a)) ? A : null; }
    const mid = (g.lo + g.hi) / 2;
    if (c === 1) return [mid];
    const make = (st) => Array.from({ length: c }, (_, i) => mid + (i - (c - 1) / 2) * st), free = (A) => A.every((a, i) => !i || apart(r, A[i - 1], a)), room = (g.hi - g.lo) / (c - 1);
    for (let st = 2; st <= room + 1e-9; st += 0.5) if (free(make(st))) { const w = Math.min(room, st * 1.15); return make(free(make(w)) ? w : st); }
    return null;
  };
  const build = (pitch) => {
    const rings = [];
    for (let k = 0; k < 6; k++) { const r = (100 + k * (pitch / u)) * u, g = span(r); let cap = g.hi === g.lo && !g.full ? 0 : 1; while (cap && cap < 14 && arrange(r, g, cap + 1)) cap++; rings.push({ r, g, cap }); }
    // сколько колец нужно, и сколько лепестков на каждом (поровну, внутренние — не меньше внешних)
    let m = 1, sum = rings[0].cap;
    while (sum < n && m < rings.length) sum += rings[m++].cap;
    const pts = [];
    let left = n, idx = 0;
    for (let k = 0; k < m && left > 0; k++) {
      const R = rings[k], c = Math.max(1, Math.min(R.cap || 1, Math.ceil(left / (m - k)))), A = arrange(R.r, R.g, c) || Array.from({ length: c }, (_, i) => i * 20);
      A.forEach((a) => pts.push({ a, ...pos(R.r, a), ring: k, i: idx++ }));
      left -= c;
    }
    return { pts, g: rings[0].g };
  };
  let L = null, v = Infinity;
  for (const pitch of [82, 92, 104, 118]) { const C = build(pitch * u), vc = bad(C.pts); if (vc < v) { L = C; v = vc; } if (v === 0) break; }
  return { u, lo: L.g.lo, hi: L.g.hi, full: L.g.full, pts: L.pts, v, bw, bh, top };
}
// Какой лепесток под пальцем по раскладке layoutFan (px, py — от точки, где палец лёг): ближайший значок; мёртвая зона у центра, далеко от всех — null
export function petalNear(px, py, pts, u = 1, dead = DEAD_PX) {
  if (!pts.length || Math.hypot(px, py) < dead * u) return null;
  let best = -1, bd = 1e9;
  pts.forEach((p, i) => { const d = Math.hypot(px - p.x, py - (p.y - 6 * u)); if (d < bd) { bd = d; best = i; } });
  return bd <= 50 * u ? best : null;
}
// Какой лепесток под пальцем: dx, dy — от точки, где палец лёг (вниз +); null — мёртвая зона или промах
export function petalAt(dx, dy, n, { dead = DEAD_PX, lo = -SPREAD / 2, hi = SPREAD / 2 } = {}) {
  if (n <= 0 || Math.hypot(dx, dy) < dead || dy > 0) return null;
  const phi = (Math.atan2(dx, -dy) * 180) / Math.PI, A = anglesFor(n, lo, hi), half = n > 1 ? (hi - lo) / (n - 1) / 2 : 40;
  let best = -1, bd = 1e9;
  A.forEach((a, i) => { const d = Math.abs(a - phi); if (d < bd) { bd = d; best = i; } });
  return bd <= half + 6 ? best : null;
}
// Жест открытия: вверх не меньше OPEN_PX и больше, чем вбок
export const opens = (dx, dy, px = OPEN_PX) => -dy >= px && -dy > Math.abs(dx) * 1.2;
// Порог открытия по чувствительности (настройка settings.fanSens) и по обстановке: пока звучит звук или идёт запись, нужно вытянуть вдвое дальше
export const SENS_PX = { low: 52, mid: OPEN_PX, high: 24 };
export const openPxOf = (sens, busy) => (SENS_PX[sens] || OPEN_PX) * (busy ? 2 : 1);


// host — контейнер вкладок (делегирование); o: { sel, ok(), first(), more(), icon(id), name(id), color(id), onPick(id), onMore() }
export function bindFan(host, o) {
  if (host._fan) return;
  host._fan = true;
  let g = null, ov = null, level = 0, active = -1, dwell = 0, swallow = false;
  const lay = () => (g.lay[level] = g.lay[level] || layoutFan(items().length, g.cx, g.cy, innerWidth, innerHeight)); // раскладка уровня, считается один раз на касание
  const items = () => (level ? o.more() : o.first().concat([{ id: '…more', more: true }]));
  const draw = () => {
    if (!ov) return;
    const L = items(), Y = lay();
    ov.style.setProperty('--fu', Y.u.toFixed(3));
    ov.innerHTML = '<div class="fn-cent">' + (level ? '‹' : '') + '</div>' + L.map((it, i) => {
      const x = Y.pts[i].x, y = Y.pts[i].y;
      const id = it.id, ico = it.more ? '<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/></svg>' : o.icon(id), nm = it.more ? o.moreName : o.name(id);
      return '<div class="fn-p' + (i === active ? ' on' : '') + '" data-i="' + i + '" style="left:' + x.toFixed(1) + 'px;top:' + y.toFixed(1) + 'px"><span class="fn-i" style="background:' + (it.more ? 'var(--fill)' : o.color(id)) + '">' + ico + '</span><span class="fn-n">' + nm + '</span></div>';
    }).join('');
  };
  const close = (why) => {
    clearTimeout(dwell);
    if (ov) { ov.remove(); ov = null; }
    if (g) {
      const ms = Math.round(performance.now() - g.t0), none = why === 'без выбора' || why === 'отмена';
      // «открыли и сразу закрыли» — признак случайного срабатывания: считаем отдельно, смотреть в диагностике (fan.quick) и журнале
      log('fan', 'веер закрыт: ' + why + ' · ' + ms + ' мс' + (none && ms < 700 ? ' · СЛУЧАЙНО?' : ''), none && ms < 700 ? 'w' : 'i');
      dCount(none ? (ms < 700 ? 'fan.quick' : 'fan.none') : 'fan.pick');
    }
    g = null; level = 0; active = -1;
  };
  host.addEventListener('pointerdown', (e) => {
    const tab = e.target.closest && e.target.closest(o.sel);
    if (!tab || (e.button != null && e.button > 0) || !o.ok()) return;
    try { tab.setPointerCapture(e.pointerId); } catch { /* */ } // мышь: движение вверх уходит за вкладку — события должны идти к ней (у пальца захват и так неявный)
    const { lo, hi } = rangeFor(e.clientX, innerWidth);
    const px = (o.openPx ? o.openPx() : OPEN_PX);
    g = { px, id: e.pointerId, x0: e.clientX, y0: e.clientY, cx: e.clientX, cy: e.clientY, lo, hi, lay: {}, t0: performance.now(), open: false };
  });
  const onMove = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.open) {
      if (opens(dx, dy, g.px)) {
        g.open = true; swallow = true;
        ov = document.createElement('div'); ov.className = 'fn'; ov.style.left = g.cx + 'px'; ov.style.top = g.cy + 'px'; document.body.appendChild(ov);
        if (navigator.vibrate) { try { navigator.vibrate(12); } catch { /* */ } }
        draw();
        log('fan', 'веер открыт: любимых ' + o.first().length + ' · вверх ' + Math.round(-dy) + ' px · порог ' + g.px + (g.px > SENS_PX.high * 2 && o.busy && o.busy() ? ' (звучит)' : ''));
        dCount('fan.open');
      } else if (Math.abs(dx) > 40 && -dy < g.px) { g = null; } // ушёл вбок: это не наш жест
      return;
    }
    // палец считается от точки, где он лёг на вкладку: веер раскрывается из неё
    const px = e.clientX - g.cx, py = e.clientY - g.cy, Y = lay(), i = petalNear(px, py, Y.pts, Y.u);
    if (i !== active) {
      active = i == null ? -1 : i; clearTimeout(dwell);
      if (ov) ov.querySelectorAll('.fn-p').forEach((p, k) => p.classList.toggle('on', k === active));
      const it = active >= 0 ? items()[active] : null;
      if (it && it.more && !level) dwell = setTimeout(() => { level = 1; active = -1; draw(); log('fan', 'второй уровень'); }, MORE_DWELL);
    }
    if (level && Math.hypot(px, py) < DEAD_PX && py > -DEAD_PX * 0.5) { clearTimeout(dwell); dwell = setTimeout(() => { if (level) { level = 0; active = -1; draw(); } }, 380); }
  };
  host.addEventListener('pointermove', onMove);
  const up = (e) => {
    if (!g || e.pointerId !== g.id) return;
    if (!g.open) { g = null; return; }
    const it = active >= 0 ? items()[active] : null;
    if (it && it.more && !level) { close('«Ещё» — полный список'); o.onMore(); }
    else if (it && !it.more) { const id = it.id; close('выбран ' + id); o.onPick(id); }
    else close('без выбора');
  };
  host.addEventListener('pointerup', up);
  host.addEventListener('pointercancel', (e) => { if (g && e.pointerId === g.id) close('отмена'); });
  // Удержание на главной (слово автора 13.12.2026): палец лёг и стоит — вокруг него раскрывается то же кольцо; провёл к значку и отпустил — открыл.
  // Выше RADIUS + 40 px от верха кольцу не хватает места — не открывается. o.holdHost — окно главной, o.holdOk(e) — можно ли тут, o.holdMs — сколько держать
  const hh = o.holdHost || null;
  if (hh) {
    let ht = 0, hd = null;
    const stop = () => { clearTimeout(ht); ht = 0; hd = null; };
    hh.addEventListener('pointerdown', (e) => {
      stop();
      if (g || (e.button != null && e.button > 0) || !o.ok() || !(o.holdOk ? o.holdOk(e) : true)) return;
      hd = { id: e.pointerId, x: e.clientX, y: e.clientY };
      ht = setTimeout(() => {
        const h = hd; hd = null; ht = 0;
        if (!h || g) return;
        const { lo, hi } = rangeFor(h.x, innerWidth), need = layoutFan(o.first().length + 1, h.x, h.y, innerWidth, innerHeight);
        if (need.v > 0) { log('fan', 'удержание на главной: кольцу не хватает места (' + Math.round(h.x) + ', ' + Math.round(h.y) + ' из ' + innerWidth + '×' + innerHeight + ')', 'i'); return; }
        g = { px: 0, id: h.id, x0: h.x, y0: h.y, cx: h.x, cy: h.y, lo, hi, lay: { 0: need }, t0: performance.now(), open: true };
        swallow = true;
        ov = document.createElement('div'); ov.className = 'fn'; ov.style.left = h.x + 'px'; ov.style.top = h.y + 'px'; document.body.appendChild(ov);
        if (navigator.vibrate) { try { navigator.vibrate(14); } catch { /* */ } }
        draw();
        log('fan', 'веер открыт удержанием на главной · любимых ' + o.first().length);
        dCount('fan.open');
      }, o.holdMs || 520);
    });
    hh.addEventListener('pointermove', (e) => { if (hd && e.pointerId === hd.id && Math.hypot(e.clientX - hd.x, e.clientY - hd.y) > 12) stop(); else onMove(e); });
    hh.addEventListener('pointerup', (e) => { stop(); up(e); });
    hh.addEventListener('pointercancel', (e) => { stop(); if (g && e.pointerId === g.id) close('отмена'); });
    hh.addEventListener('click', (e) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);
    hh.addEventListener('contextmenu', (e) => { if (hd || (g && g.open)) e.preventDefault(); });
    hh.addEventListener('touchmove', (e) => { if (g && g.open && e.cancelable) e.preventDefault(); }, { passive: false });
  }
  // после веера касание не должно стать нажатием на вкладку
  host.addEventListener('click', (e) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);
  host.addEventListener('contextmenu', (e) => { if (g && g.open) e.preventDefault(); });
}
