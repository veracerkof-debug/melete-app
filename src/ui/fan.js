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
// Раскладка (слово автора 15.12.2026: кольцо «разбросано» поверх главной, значки налезают на текст и карточки — нужно аккуратно,
// минималистично, в духе быстрого меню старого iPhone). Вместо кольца — одна тёмная панель-сетка по центру экрана по ширине:
// до девяти значков — 3 × 3, больше — по 4–5 в ряд; неполный последний ряд — по центру. Панель стоит над пальцем (у нижнего края — так
// и выходит: прямо над большим пальцем), не помещается — под ним, иначе по середине экрана. Масштаб u — от размера экрана
// (узкий 320 → 0,82, планшет → 1,3). Возвращает точки центров ячеек (от пальца: x вправо, y вниз; у каждой w, h — коробка ячейки),
// panel — коробку панели от пальца, v — «несвобода» (0 — всё в экране).
export const CELL_W = 86, CELL_H = 92, PAN_PAD = 12, PAN_GAP = 28;
export function layoutFan(n, cx, cy, W = 390, H = 844) {
  n = Math.max(1, n);
  let u = Math.max(0.82, Math.min(1.3, Math.min(W, H * 0.55) / 390));
  const cols = n <= 9 ? Math.min(3, n) : W >= 600 ? 5 : 4, rows = Math.ceil(n / cols);
  const width = () => cols * CELL_W * u + 2 * PAN_PAD * u;
  if (width() > W - 24) u *= (W - 24) / width(); // узкий экран: панель целиком в ширину
  const cw = CELL_W * u, ch = CELL_H * u, pad = PAN_PAD * u, gap = PAN_GAP * u, pw = cols * cw + 2 * pad, ph = rows * ch + 2 * pad, T = 10, B = H - 6;
  let top, side;
  if (cy - gap - ph >= T) { top = cy - gap - ph; side = 'above'; }
  else if (cy + gap + ph <= B) { top = cy + gap; side = 'below'; }
  else { top = Math.max(T, (H - ph) / 2); side = 'center'; }
  const left = Math.max(12, (W - pw) / 2), v = Math.max(0, top + ph - B) + Math.max(0, left + pw - (W - 12));
  const pts = Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols), c = i % cols, inRow = r === rows - 1 ? n - r * cols : cols, off = ((cols - inRow) * cw) / 2;
    return { i, ring: 0, a: 0, w: cw, h: ch, x: left + pad + off + c * cw + cw / 2 - cx, y: top + pad + r * ch + ch / 2 - cy };
  });
  return { u, lo: -180, hi: 180, full: true, v, bw: cw, bh: ch, top: ch / 2, cols, rows, side, pts, panel: { x: left - cx, y: top - cy, w: pw, h: ph } };
}
// Какой лепесток под пальцем по раскладке layoutFan (px, py — от точки, где палец лёг): ячейка, в коробку которой попал палец;
// мёртвая зона у точки касания (отпустить там — ничего) и мимо панели — null
export function petalNear(px, py, pts, u = 1, dead = DEAD_PX) {
  if (!pts.length || Math.hypot(px, py) < dead * u) return null;
  if (pts[0].w) { const k = pts.findIndex((p) => Math.abs(px - p.x) <= p.w / 2 && Math.abs(py - p.y) <= p.h / 2); return k < 0 ? null : k; }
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
    const P = Y.panel;
    ov.innerHTML = '<div class="fn-pan" style="left:' + P.x.toFixed(1) + 'px;top:' + P.y.toFixed(1) + 'px;width:' + P.w.toFixed(1) + 'px;height:' + P.h.toFixed(1) + 'px"></div><div class="fn-cent">' + (level ? '‹' : '') + '</div>' + L.map((it, i) => {
      const p = Y.pts[i];
      const id = it.id, ico = it.more ? '<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/></svg>' : o.icon(id), nm = it.more ? o.moreName : o.name(id);
      return '<div class="fn-p' + (i === active ? ' on' : '') + (it.more ? ' more' : '') + '" data-i="' + i + '" style="left:' + (p.x - p.w / 2).toFixed(1) + 'px;top:' + (p.y - p.h / 2).toFixed(1) + 'px;width:' + p.w.toFixed(1) + 'px;height:' + p.h.toFixed(1) + 'px"><span class="fn-i" style="background:' + (it.more ? 'rgba(255,255,255,.22)' : o.color(id)) + '">' + ico + '</span><span class="fn-n">' + nm + '</span></div>';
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
