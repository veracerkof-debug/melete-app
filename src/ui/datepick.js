// Выбор даты и времени своей шторкой (слово автора 13.12.2026: системные окна Android для даты и времени не нужны):
// быстрые даты, месяц со стрелками и смахиванием, время шагом 15 минут (кнопка держится — идёт дальше) и быстрые часы.
// Чистые функции (monthCells, quickDates, stepMin, withDay, withMin) проверяются тестами; шторка — dateTimeSheet.
import { t, getLang } from '../i18n/index.js';
import { esc, sheet } from './index.js';
import { swipe } from './gestures.js';
import { holdRepeat } from './hold.js';
import { log } from '../core/log.js';
import { isDesktop } from '../core/desktop.js';
import './datepick.css';

export const STEP_MIN = 15;
export const HOURS = [[9, 0], [10, 0], [11, 0], [18, 0], [19, 0], [20, 0], [21, 0]];
// Быстрые часы, когда выбирается только время (напоминания, расписание): утро, день, вечер
export const HOURS_T = [[7, 0], [8, 0], [9, 0], [12, 0], [15, 0], [18, 0], [19, 0], [20, 0], [21, 0]];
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

// opts: at — метка времени; onChange(ts) — после каждой правки; onDone() — «Готово» / закрыто; now — для проверок;
// mode — 'datetime' (по умолчанию), 'date' (только день) или 'time' (только время суток); step — шаг времени, минут
export function dateTimeSheet(opts = {}) {
  const { onChange = () => {}, onDone = () => {}, now = Date.now(), mode = 'datetime' } = opts;
  const step = Math.max(1, Math.min(60, Math.round(+opts.step) || STEP_MIN)), withD = mode !== 'time', withT = mode !== 'date';
  let at = +opts.at || now;
  const V = { y: new Date(at).getFullYear(), m: new Date(at).getMonth() }; // показанный месяц
  const set = (ts) => { at = ts; onChange(at); };
  const body = () => {
    const sel = new Date(at), today = new Date(now), q = quickDates(at, now), min = minOf(at);
    const same = (y, m, d) => sel.getFullYear() === y && sel.getMonth() === m && sel.getDate() === d;
    const quick = q.map((o, i) => '<button type="button" class="dpchip' + (same(o.y, o.m, o.d) ? ' on' : '') + '" data-dpq="' + i + '">' + esc(o.today ? t('dp.today') : cap(fmtDay(o))) + '</button>').join('');
    const cells = monthCells(V.y, V.m).map((d) => d == null ? '<i></i>' : '<button type="button" class="dpday' + (same(V.y, V.m, d) ? ' on' : '') + (today.getFullYear() === V.y && today.getMonth() === V.m && today.getDate() === d ? ' now' : '') + '" data-dpd="' + d + '" aria-label="' + esc(d + ' ' + monthName(V.y, V.m)) + '" aria-pressed="' + same(V.y, V.m, d) + '">' + d + '</button>').join('');
    const hours = (mode === 'time' ? HOURS_T : HOURS).map(([h, m]) => '<button type="button" class="dpchip num' + (min === h * 60 + m ? ' on' : '') + '" data-dph="' + (h * 60 + m) + '">' + timeText(h * 60 + m) + '</button>').join('');
    const dayPart = !withD ? '' : '<div class="dpq" role="group" aria-label="' + esc(t('dp.title')) + '">' + quick + '</div>' +
      '<div class="dpmh"><button type="button" class="dpar" data-dpm="-1" aria-label="' + esc(t('dp.prevM')) + '">' + IC.prev + '</button><b class="dpmt" aria-live="polite">' + esc(monthName(V.y, V.m)) + '</b>' +
      '<button type="button" class="dpar" data-dpm="1" aria-label="' + esc(t('dp.nextM')) + '">' + IC.next + '</button></div>' +
      '<div class="dpgrid" data-dpgrid>' + wdNames().map((w) => '<span class="dpwd">' + esc(w) + '</span>').join('') + cells + '</div>';
    const timePart = !withT ? '' : '<div class="dptime"><button type="button" class="dpar" data-dpt="-1" aria-label="' + esc(t('dp.earlier', { n: step })) + '">−</button><b class="dpmin num" aria-live="polite">' + timeText(min) + '</b>' +
      '<button type="button" class="dpar" data-dpt="1" aria-label="' + esc(t('dp.later', { n: step })) + '">+</button></div>' +
      '<div class="dpq">' + hours + '</div>';
    return dayPart + timePart + '<button type="button" class="btn fill dpdone" data-close>' + esc(t('ui.done')) + '</button>';
  };
  return sheet(() => '<div class="dpbox">' + body() + '</div>', (el, sh) => {
    el.classList.add('dpsheet', 'dp-' + mode);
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
    holdRepeat(el, '[data-dpt]', (b) => { set(withMin(at, stepMin(minOf(at), +b.dataset.dpt, step))); paint(); });
    // месяц: смахнуть по сетке влево — следующий, вправо — прошлый (как в календаре)
    swipe(el, { min: 50, left: () => stepV(1), right: () => stepV(-1), ok: (e) => !!(e.target.closest && e.target.closest('[data-dpgrid]')) });
  }, { onClose: () => onDone(at) });
}

/* ---------- поле-плашка вместо системных <input type="date|time|datetime-local"> (слово автора 13.12.2026) ----------
   pickField(kind, {...}) отдаёт разметку: на телефоне и в браузере — кнопка-плашка со значением (нажатие открывает нашу шторку),
   в окне Windows/Linux (Tauri) — обычное поле, там оно удобнее. Значение то же, что у поля: 'YYYY-MM-DD', 'HH:MM',
   'YYYY-MM-DDTHH:MM'. У плашки есть name, value и событие change — старые обработчики полей работают как были. */
const KINDS = ['date', 'time', 'datetime'];
const ymdOf = (ts) => { const d = new Date(ts); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
// Разбор значения поля в метку времени (null — пусто или не разобрано); для 'time' день — сегодня
export function parseVal(kind, v, now = Date.now()) {
  const s = String(v ?? '');
  let m;
  if (kind === 'date') { m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); return m ? check(new Date(+m[1], +m[2] - 1, +m[3], 12), +m[2] - 1, +m[3]) : null; }
  if (kind === 'time') { m = /^(\d\d):(\d\d)$/.exec(s); if (!m || +m[1] > 23 || +m[2] > 59) return null; const o = new Date(now); return new Date(o.getFullYear(), o.getMonth(), o.getDate(), +m[1], +m[2]).getTime(); }
  m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)$/.exec(s);
  return m && +m[4] < 24 && +m[5] < 60 ? check(new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), +m[2] - 1, +m[3]) : null;
}
const check = (d, mo, day) => (d.getMonth() === mo && d.getDate() === day ? d.getTime() : null); // 31 февраля — не дата
// Значение поля из метки времени
export const fmtVal = (kind, ts) => (kind === 'time' ? timeText(minOf(ts)) : kind === 'date' ? ymdOf(ts) : ymdOf(ts) + 'T' + timeText(minOf(ts)));
// Подпись на плашке: «Вс, 13 дек», «Вс, 13 дек 2027» (чужой год), «19:30», «Вс, 13 дек · 19:30»; пусто — «—»
export function plateText(kind, v, now = Date.now()) {
  const ts = parseVal(kind, v, now);
  if (ts == null) return '—';
  if (kind === 'time') return String(v);
  const d = new Date(ts), y = d.getFullYear() !== new Date(now).getFullYear();
  const day = d.toLocaleDateString(lang(), { weekday: 'short', day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}) }).replace(/\.$/, '');
  return cap(day) + (kind === 'datetime' ? ' · ' + timeText(minOf(ts)) : '');
}
// o: name, value, aria (подпись), cls (класс плашки), nat (класс обычного поля, по умолчанию inp), attrs (готовая разметка data-…), step (шаг времени, минут), native (принудительно)
export function pickField(kind, o = {}) {
  if (!KINDS.includes(kind)) { log('datepick', 'неизвестный вид поля: ' + kind, 'w'); kind = 'datetime'; }
  const v = o.value == null ? '' : String(o.value), name = o.name ? ' name="' + esc(o.name) + '"' : '', step = Math.max(1, Math.round(+o.step) || STEP_MIN);
  const at = o.attrs ? ' ' + o.attrs : '', cls = o.cls ? ' ' + o.cls : '';
  if (v && parseVal(kind, v) == null) log('datepick', 'значение поля не разобрано: ' + kind + ' «' + v.slice(0, 24) + '»', 'w');
  if (o.native ?? isDesktop()) {
    return '<input type="' + (kind === 'datetime' ? 'datetime-local' : kind) + '" class="' + esc(o.nat ?? 'inp') + '"' + name + ' value="' + esc(v) + '"' + (kind === 'time' && o.step ? ' step="' + step * 60 + '"' : '') +
      ' aria-label="' + esc(o.aria || '') + '"' + at + '>';
  }
  return '<button type="button" class="dpplate num' + cls + '" data-dpf="' + kind + '" data-dpstep="' + step + '" data-dparia="' + esc(o.aria || '') + '"' + name + ' value="' + esc(v) + '" aria-label="' + esc((o.aria || '') + (o.aria ? ': ' : '') + plateText(kind, v)) + '"' + at + '>' + esc(plateText(kind, v)) + '</button>';
}
// Открыть шторку для плашки; при закрытии, если значение изменилось, — события input и change у плашки (как у поля)
export function openPlate(b) {
  const kind = b.dataset.dpf, orig = b.value || '', step = +b.dataset.dpstep || STEP_MIN, aria = b.dataset.dparia || '';
  let at = parseVal(kind, orig);
  if (at == null) {
    if (orig) log('datepick', 'значение не разобрано, шторка открыта на «сейчас»: ' + kind + ' «' + orig.slice(0, 24) + '»', 'w');
    at = Date.now();
    if (kind !== 'date') { const o = new Date(at); at = withMin(at, Math.round((o.getHours() * 60 + o.getMinutes()) / step) * step % 1440); }
  }
  let cur = orig;
  const paint = () => { b.value = cur; const x = plateText(kind, cur); b.textContent = x; b.setAttribute('aria-label', (aria ? aria + ': ' : '') + x); };
  dateTimeSheet({
    at, mode: kind, step,
    onChange: (ts) => { if (!Number.isFinite(ts)) { log('datepick', 'шторка вернула неверное время: ' + kind, 'w'); return; } cur = fmtVal(kind, ts); if (b.isConnected) paint(); },
    onDone: () => {
      if (cur === orig) return;
      if (!b.isConnected) { log('datepick', 'плашка исчезла до закрытия шторки, значение не передано: ' + kind, 'w'); return; }
      paint();
      b.dispatchEvent(new Event('input', { bubbles: true }));
      b.dispatchEvent(new Event('change', { bubbles: true }));
    },
  });
}
// Одно общее нажатие на весь документ: плашки живут в шторках и экранах, которые перерисовываются
if (typeof document !== 'undefined' && !globalThis.__dpPlates) {
  globalThis.__dpPlates = true;
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-dpf]'); if (b) openPlate(b); });
}
