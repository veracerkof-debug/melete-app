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
  const items = () => (level ? o.more() : o.first().concat([{ id: '…more', more: true }]));
  const draw = () => {
    if (!ov) return;
    const L = items(), A = anglesFor(L.length, g.lo, g.hi);
    ov.innerHTML = '<div class="fn-cent">' + (level ? '‹' : '') + '</div>' + L.map((it, i) => {
      const a = (A[i] * Math.PI) / 180, x = Math.sin(a) * RADIUS, y = -Math.cos(a) * RADIUS;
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
    g = { px, id: e.pointerId, x0: e.clientX, y0: e.clientY, cx: e.clientX, cy: e.clientY, lo, hi, t0: performance.now(), open: false };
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
    const px = e.clientX - g.cx, py = e.clientY - g.cy, i = petalAt(px, py, items().length, { lo: g.lo, hi: g.hi });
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
        if (h.y < RADIUS + 40) { log('fan', 'удержание на главной: у верхнего края кольцу не хватает места', 'i'); return; }
        const { lo, hi } = rangeFor(h.x, innerWidth);
        g = { px: 0, id: h.id, x0: h.x, y0: h.y, cx: h.x, cy: h.y, lo, hi, t0: performance.now(), open: true };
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
