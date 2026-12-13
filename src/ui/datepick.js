// Выбор даты и времени своей шторкой (слово автора 13.12.2026: системные окна Android для даты и времени не нужны):
// быстрые даты, месяц со стрелками и смахиванием, время шагом 15 минут (кнопка держится — идёт дальше) и быстрые часы.
// Чистые функции (monthCells, quickDates, stepMin, withDay, withMin) проверяются тестами; шторка — dateTimeSheet.
import { t, getLang } from '../i18n/index.js';
import { esc, sheet } from './index.js';
import { swipe } from './gestures.js';
import { holdRepeat } from './hold.js';
import './datepick.css';

export const STEP_MIN = 15;
export const HOURS = [[9, 0], [10, 0], [11, 0], [18, 0], [19, 0], [20, 0], [21, 0]];
const pad2 = (n) => String(n).padStart(2, '0');
const lang = () => { try { return getLang() || 'ru'; } catch { return 'ru'; } };

// Ячейки месяца с понедельника: пустые (null) в начале, затем дни 1…N
export function monthCells(year, month) {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7, n = new Date(year, month + 1, 0).getDate();
  return [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => i + 1)];
}
// Время суток в минутах (0…1439) и сдвиг на шаг с остановкой у границ суток (дату шаг не меняет)
export const minOf = (ts) => { const d = new Date(ts); return d.getHours() * 60 + d.getMinutes(); };
export const stepMin = (min, d, step = STEP_MIN) => Math.max(0, Math.min(1440 - step, (Math.round(min / step) + d) * step));
// Та же метка времени с другим днём / другим временем суток
export const withDay = (ts, y, m, d) => { const o = new Date(ts); return new Date(y, m, d, o.getHours(), o.getMinutes()).getTime(); };
export const withMin = (ts, min) => { const o = new Date(ts); return new Date(o.getFullYear(), o.getMonth(), o.getDate(), Math.floor(min / 60), min % 60).getTime(); };
// Быстрые даты: сегодня, ближайшие среда и воскресенье (строго после сегодня), воскресенье после них; время суток — как у ts
export function quickDates(ts, now = Date.now()) {
  const base = new Date(now), y = base.getFullYear(), m = base.getMonth(), d0 = base.getDate();
  const next = (wd) => { const d = new Date(y, m, d0); do { d.setDate(d.getDate() + 1); } while (d.getDay() !== wd); return d; };
  const sun = next(0);
  return [new Date(y, m, d0), next(3), sun, new Date(sun.getFullYear(), sun.getMonth(), sun.getDate() + 7)]
    .sort((a, b) => a - b).map((d, i) => ({ y: d.getFullYear(), m: d.getMonth(), d: d.getDate(), today: i === 0 }));
}
const fmtDay = (o) => new Date(o.y, o.m, o.d).toLocaleDateString(lang(), { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\.$/, '');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const monthName = (y, m) => cap(new Date(y, m, 1).toLocaleDateString(lang(), { month: 'long', year: 'numeric' }));
const wdNames = () => Array.from({ length: 7 }, (_, i) => cap(new Date(2024, 0, 1 + i).toLocaleDateString(lang(), { weekday: 'short' }).replace(/\.$/, '')));
export const timeText = (min) => pad2(Math.floor(min / 60)) + ':' + pad2(min % 60);

const IC = {
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
};

// opts: at — метка времени; onChange(ts) — после каждой правки; onDone() — «Готово» / закрыто; now — для проверок
export function dateTimeSheet(opts = {}) {
  const { onChange = () => {}, onDone = () => {}, now = Date.now() } = opts;
  let at = +opts.at || now;
  const V = { y: new Date(at).getFullYear(), m: new Date(at).getMonth() }; // показанный месяц
  const set = (ts) => { at = ts; onChange(at); };
  const body = () => {
    const sel = new Date(at), today = new Date(now), q = quickDates(at, now), min = minOf(at);
    const same = (y, m, d) => sel.getFullYear() === y && sel.getMonth() === m && sel.getDate() === d;
    const quick = q.map((o, i) => '<button type="button" class="dpchip' + (same(o.y, o.m, o.d) ? ' on' : '') + '" data-dpq="' + i + '">' + esc(o.today ? t('dp.today') : cap(fmtDay(o))) + '</button>').join('');
    const cells = monthCells(V.y, V.m).map((d) => d == null ? '<i></i>' : '<button type="button" class="dpday' + (same(V.y, V.m, d) ? ' on' : '') + (today.getFullYear() === V.y && today.getMonth() === V.m && today.getDate() === d ? ' now' : '') + '" data-dpd="' + d + '" aria-label="' + esc(d + ' ' + monthName(V.y, V.m)) + '" aria-pressed="' + same(V.y, V.m, d) + '">' + d + '</button>').join('');
    const hours = HOURS.map(([h, m]) => '<button type="button" class="dpchip num' + (min === h * 60 + m ? ' on' : '') + '" data-dph="' + (h * 60 + m) + '">' + timeText(h * 60 + m) + '</button>').join('');
    return '<div class="dpq" role="group" aria-label="' + esc(t('dp.title')) + '">' + quick + '</div>' +
      '<div class="dpmh"><button type="button" class="dpar" data-dpm="-1" aria-label="' + esc(t('dp.prevM')) + '">' + IC.prev + '</button><b class="dpmt" aria-live="polite">' + esc(monthName(V.y, V.m)) + '</b>' +
      '<button type="button" class="dpar" data-dpm="1" aria-label="' + esc(t('dp.nextM')) + '">' + IC.next + '</button></div>' +
      '<div class="dpgrid" data-dpgrid>' + wdNames().map((w) => '<span class="dpwd">' + esc(w) + '</span>').join('') + cells + '</div>' +
      '<div class="dptime"><button type="button" class="dpar" data-dpt="-1" aria-label="' + esc(t('dp.earlier')) + '">−</button><b class="dpmin num" aria-live="polite">' + timeText(min) + '</b>' +
      '<button type="button" class="dpar" data-dpt="1" aria-label="' + esc(t('dp.later')) + '">+</button></div>' +
      '<div class="dpq">' + hours + '</div><button type="button" class="btn fill dpdone" data-close>' + esc(t('ui.done')) + '</button>';
  };
  return sheet(() => '<div class="dpbox">' + body() + '</div>', (el, sh) => {
    el.classList.add('dpsheet');
    const paint = () => { const b = el.querySelector('.dpbox'); if (b) b.innerHTML = body(); };
    const stepV = (d) => { const o = new Date(V.y, V.m + d, 1); V.y = o.getFullYear(); V.m = o.getMonth(); paint(); };
    el.addEventListener('click', (e) => {
      const g = (s) => e.target.closest(s);
      let b;
      if ((b = g('[data-dpq]'))) { const o = quickDates(at, now)[+b.dataset.dpq]; if (!o) return; V.y = o.y; V.m = o.m; set(withDay(at, o.y, o.m, o.d)); paint(); }
      else if ((b = g('[data-dpd]'))) { set(withDay(at, V.y, V.m, +b.dataset.dpd)); paint(); }
      else if ((b = g('[data-dpm]'))) stepV(+b.dataset.dpm);
      else if ((b = g('[data-dph]'))) { set(withMin(at, +b.dataset.dph)); paint(); }
    });
    // время: нажатие — шаг, удержание — идёт дальше (общий приём holdRepeat)
    holdRepeat(el, '[data-dpt]', (b) => { set(withMin(at, stepMin(minOf(at), +b.dataset.dpt))); paint(); });
    // месяц: смахнуть по сетке влево — следующий, вправо — прошлый (как в календаре)
    swipe(el, { min: 50, left: () => stepV(1), right: () => stepV(-1), ok: (e) => !!(e.target.closest && e.target.closest('[data-dpgrid]')) });
  }, { onClose: () => onDone(at) });
}
