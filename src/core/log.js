// Технический журнал — только на этом устройстве. Никуда не отправляется сам: отчёт отправляет человек
// («Сообщить о проблеме», src/core/screens/report.js). Хранятся последние KEEP_MS и не больше MAX_CHARS.
// Пишутся только технические события и ошибки — без названий песен и файлов, текстов, имени, кадров и звука.
// Журнал сохраняется сразу (localStorage — синхронно), поэтому переживает вылет приложения.

import { count as dCount } from './diag.js';

export const LOG_KEY = 'practice.v1.log';
// Важное (предупреждения и ошибки) — отдельно и дольше: 7 дней, не больше IMP_CHARS (в отчёт — «Важное за неделю»)
export const IMP_KEY = 'practice.v1.log7';
export const IMP_MS = 7 * 864e5, IMP_CHARS = 60_000;
const RUN_KEY = 'practice.v1.run';
export const KEEP_MS = 3 * 3600e3;
export const MAX_CHARS = 200_000;
const LINE_MAX = 600;

let lines = null, timer = 0, crashed = null, updated = false, quitting = false;
const store = () => { try { return globalThis.localStorage; } catch { return null; } };

function load() {
  if (lines) return lines;
  try { lines = JSON.parse(store()?.getItem(LOG_KEY) || '[]'); } catch { lines = []; }
  if (!Array.isArray(lines)) lines = [];
  return lines;
}

// Убрать старое и лишнее: сначала по времени, потом по объёму
export function trim(arr, now = Date.now(), keep = KEEP_MS, max = MAX_CHARS) {
  let i = 0;
  while (i < arr.length && now - arr[i][0] > keep) i++;
  let out = i ? arr.slice(i) : arr, size = out.reduce((n, l) => n + l[3].length + 24, 0), j = 0;
  while (size > max && j < out.length) size -= out[j++][3].length + 24;
  return j ? out.slice(j) : out;
}

function flush() {
  clearTimeout(timer);
  timer = 0;
  lines = trim(load());
  try { store()?.setItem(LOG_KEY, JSON.stringify(lines)); } catch { /* места нет — останется в памяти */ }
}

let imp = null;
const impLoad = () => { if (imp) return imp; try { imp = JSON.parse(store()?.getItem(IMP_KEY) || '[]'); } catch { imp = []; } if (!Array.isArray(imp)) imp = []; return imp; };
const impSave = () => { imp = trim(impLoad(), Date.now(), IMP_MS, IMP_CHARS); try { store()?.setItem(IMP_KEY, JSON.stringify(imp)); } catch { /* */ } };
export const important = () => impLoad().slice();

// Запись: cat — раздел (app, nav, mod, pdf, cam…), msg — текст; lvl: i — событие, w — предупреждение, e — ошибка
// Одно и то же предупреждение или ошибка подряд (цикл, дребезг) — одна запись, а не сотни: повтор в течение DUP_MS
// не пишется и не считается (диагностика видит реальное число разных событий); число пропущенных — счёт log.dup
const DUP_MS = 10_000;
// Недавние предупреждения и ошибки по тексту (не только последняя: два чередующихся сообщения раньше сбивали сворачивание — log.dup 2357 за неделю).
// Повтор не пишется заново, а дописывает к первой строке « ×N» (сколько раз и что это цикл видно из журнала); окно скользит — цикл раз в минуту свернётся целиком
const recentBad = new Map();
let impTimer = 0;
export function log(cat, msg, lvl = 'i') {
  const line = [Date.now(), lvl, String(cat).slice(0, 12), String(msg).slice(0, LINE_MAX)];
  if (lvl !== 'i') {
    const key = lvl + '|' + line[2] + '|' + line[3], e = recentBad.get(key);
    if (e && line[0] - e.t < DUP_MS) {
      e.t = line[0]; e.n++;
      e.line[3] = e.base + ' ×' + (e.n + 1);
      dCount('log.dup');
      if (!timer) timer = setTimeout(flush, 1000);
      if (!impTimer) impTimer = setTimeout(() => { impTimer = 0; impSave(); }, 2000);
      return;
    }
    recentBad.set(key, { t: line[0], n: 0, line, base: line[3] });
    if (recentBad.size > 40) recentBad.delete(recentBad.keys().next().value);
  }
  load().push(line);
  if (lvl !== 'i') { impLoad().push(line); impSave(); dCount('log.' + lvl + '.' + line[2]); } // счёт по разделам — диагностика
  if (lvl === 'e') flush(); // ошибка — сразу на диск: следом может случиться вылет
  else if (!timer) timer = setTimeout(flush, 1000);
}

// Ошибка словами: имя, сообщение и начало стека (пути — файлы приложения, без данных человека)
export function errText(e) {
  if (!e) return 'unknown';
  if (typeof e !== 'object') return String(e);
  const head = (e.name || 'Error') + ': ' + (e.message || '');
  const stack = String(e.stack || '').split('\n').slice(1, 5).map((s) => s.trim().replace(/https?:\/\/[^/]+/g, '')).join(' | ');
  return stack ? head + ' @ ' + stack : head;
}
export const logErr = (cat, e) => log(cat, errText(e), 'e');

export function entries() { return load().slice(); }
export function clearLog() { lines = []; recentBad.clear(); flush(); imp = []; impSave(); }

// Текст журнала: «14:02:11 [pdf] сообщение»
const pad = (n) => String(n).padStart(2, '0');
export function stamp(t) { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
export const logText = (arr = entries()) => arr.map(([t, l, c, m]) => stamp(t) + (l === 'e' ? ' !! ' : l === 'w' ? ' ! ' : ' ') + '[' + c + '] ' + m).join('\n');

// Запуск: перехват необработанных ошибок и отметка «приложение на экране».
// Если прошлый запуск оборвался, пока приложение было на экране, — это вылет (система закрывает
// приложения в фоне — это обычное дело и вылетом не считается)
export function startLog(info = '') {
  const s = store();
  let prev = null;
  try { prev = JSON.parse(s?.getItem(RUN_KEY) || 'null'); } catch { /* */ }
  crashed = !!(prev && prev.vis && !prev.upd); // закрытие на установку обновления — не вылет (отчёт 28.10.2026)
  updated = !!(prev && prev.upd);
  const mark = (vis) => { try { s?.setItem(RUN_KEY, JSON.stringify({ t: Date.now(), vis, upd: quitting })); } catch { /* */ } };
  mark(document.visibilityState === 'visible');
  document.addEventListener('visibilitychange', () => {
    const vis = document.visibilityState === 'visible';
    mark(vis);
    log('app', vis ? 'на экране' : 'в фоне');
    if (!vis) flush();
  });
  addEventListener('pagehide', () => { mark(false); flush(); });
  addEventListener('error', (e) => {
    // ошибка загрузки файла (картинка, скрипт) — имя тега и путь внутри приложения
    if (e.target && e.target !== window && e.target.tagName) { log('load', e.target.tagName.toLowerCase() + ' ' + String(e.target.src || e.target.href || '').replace(/^[a-z]+:\/\/[^/]+/, ''), 'w'); return; }
    // «ResizeObserver loop…» — безвредное замечание браузера (кадр не успел дорисоваться), не ошибка приложения
    if (!e.error && /ResizeObserver loop/.test(String(e.message || ''))) return;
    log('js', errText(e.error || { name: 'Error', message: e.message + ' ' + String(e.filename || '').replace(/^[a-z]+:\/\/[^/]+/, '') + ':' + e.lineno }), 'e');
  }, true);
  addEventListener('unhandledrejection', (e) => log('js', 'promise ' + errText(e.reason), 'e'));
  // предупреждение «!» пишет crashOffer после того, как узнает причину (Android: смахнули задачу — не вылет, 02.12.2026)
  if (crashed) { log('app', 'прошлый запуск оборвался — причина ниже'); dCount('app.crash'); }
  else if (updated) log('app', 'перезапуск после установки обновления');
  log('app', 'запуск ' + info);
}
export const crashedLast = () => !!crashed;
// Сейчас приложение закроется на установку обновления: следующий запуск не считает это вылетом
export const markUpdateQuit = () => { quitting = true; try { globalThis.localStorage?.setItem(RUN_KEY, JSON.stringify({ t: Date.now(), vis: false, upd: true })); } catch { /* */ } };
export const crashSeen = () => { crashed = false; };
