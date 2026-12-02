// Частота обновления экрана (слово автора 02.12.2026: экран 120 Гц, приложение шло на 60). Android: плагин Display
// (DisplayPlugin.java) просит у системы режим экрана с наибольшей частотой при том же разрешении. Откат на 60 Гц —
// режим экономии заряда, слабый телефон (html.lite), выбор человека (settings.hiRefresh: 'auto' | '60'). Только подсказка
// системе: звук и данные не затрагиваются. На вебе и компьютере — ничего (нет плагина, раздела в настройках тоже).
import { Capacitor, registerPlugin } from '@capacitor/core';
import { log } from './log.js';
import { isDesktop } from './desktop.js';
import { WEB } from './platform.js';

const D = Capacitor.isNativePlatform() && !WEB && !isDesktop() ? registerPlugin('Display') : null;
export const displayAvailable = () => !!D;
export const refreshMode = (st) => (st && st.hiRefresh === '60' ? '60' : 'auto');
const isLite = () => { try { return document.documentElement.classList.contains('lite'); } catch { return false; } };

let last = '', lastInfo = null, app = null;
export const displayInfo = () => lastInfo;

// Просит у системы частоту; пишет в журнал выбранный режим (id, Гц). Не бросает.
export async function applyRefresh(st, why = 'запуск') {
  if (!D) return null;
  const mode = refreshMode(st), lite = isLite(), t0 = performance.now();
  try {
    const r = await D.setRefresh({ mode, lite });
    lastInfo = r;
    const line = 'частота: ' + (r.hz || '?') + ' Гц, режим ' + (r.id ?? '?') + ' (' + r.reason + '; запрошено ' + mode + (lite ? ', слабый телефон' : '') + '; экран сейчас ' + (r.now || '?') + ' Гц; режимы ' + (r.modes || '-') + '; API ' + r.api + (r.category ? ', категория ' + r.category : '') + ', ' + Math.round(performance.now() - t0) + ' мс, ' + why + ')';
    if (line !== last) { last = line; log('display', line); }
    return r;
  } catch (e) {
    log('display', 'частота экрана не выставлена (' + mode + '): ' + (e && (e.message || e.code) || e), 'w');
    return null;
  }
}

// Запуск (core/index.js): после первого кадра; следом — при смене настройки и при смене режима экономии (событие из плагина)
export function initDisplay(a) {
  app = a;
  if (!D) return;
  const run = (why) => applyRefresh(app.store.state.settings, why);
  const go = () => setTimeout(() => run('после первого кадра'), 400);
  try { requestAnimationFrame(() => requestAnimationFrame(go)); } catch { go(); }
  let cur = refreshMode(app.store.state.settings);
  app.store.subscribe(() => { const m = refreshMode(app.store.state.settings); if (m !== cur) { cur = m; run('настройка'); } });
  try { Promise.resolve(D.addListener('refresh', (r) => { lastInfo = r; log('display', 'смена режима экономии: ' + (r.hz || '?') + ' Гц (' + r.reason + ')'); })).catch(() => {}); } catch (e) { log('display', 'событие экономии заряда не подключено: ' + (e && e.message || e), 'w'); }
}
