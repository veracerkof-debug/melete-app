// Режим устройства (слово автора 13.12.2026): профиль (devprofile.js) + выбор человека (Настройки → Звук → «Режим устройства»:
// авто / обычный / экономный). Слабое устройство: звук в экономном режиме (audio/perf.js: setAutoEco), дополнительные
// инструменты (tiers.js) убраны под «Показать все» (tools.js), при первом открытии такого — одно короткое предупреждение.
// Ядро ничем не урезается. Сохранённое состояние: device.devmode = { mode, jank, warned }. Ничего не уходит в сеть.
import { probe, classify, resolveMode, normMode, blocking } from './devprofile.js';
import { isExtra } from './tiers.js';
import { setAutoEco } from '../audio/perf.js';
import { setWeakHide } from './groups.js';

const JANK_MS = 12000;   // окно замера долгих задач после запуска; потом наблюдатель отключается — постоянных замеров нет
const EMA = 0.5;         // одно плохое включение (холодная память, обновление) не делает устройство слабым навсегда

export function createDevMode(device, { log = () => {}, env = globalThis, save = () => {}, now = Date.now } = {}) {
  const st = (device.devmode && typeof device.devmode === 'object' && !Array.isArray(device.devmode)) ? device.devmode : (device.devmode = {});
  st.mode = normMode(st.mode); st.jank = +st.jank || 0; if (!st.warned || typeof st.warned !== 'object') st.warned = {};
  let info = {}, prof = { tier: 'normal', score: 0, why: [] };
  try {
    info = probe(env); info.jank = st.jank; prof = classify(info);
    if (info.errs && info.errs.length) log('device', 'определение возможностей: частично не получилось — ' + info.errs.join('; '), 'w');
  } catch (e) { log('device', 'определение устройства не удалось — считаем обычным: ' + (e && (e.name || e.message) || e), 'w'); }
  const res = () => resolveMode(st.mode, prof);
  const apply = () => { try { setWeakHide(res().hideExtra); } catch { /* */ } try { setAutoEco(res().eco); } catch (e) { log('device', 'экономный режим не включился: ' + (e && e.message || e), 'w'); } };
  apply();
  log('device', 'профиль ' + prof.tier + ' (баллы ' + prof.score + (prof.why.length ? ': ' + prof.why.join(',') : '') + '), память ' + (info.mem || '?') + ' ГБ, ядер ' + (info.cores || '?') + ', Chromium ' + (info.chromium || '?') + ', режим ' + st.mode + (res().eco ? ' → экономный' : ''), 'i');

  // Замер долгих задач при запуске: PerformanceObserver longtask, один раз, 12 с; результат — для следующего запуска
  // (на ходу профиль не меняется: узлы звука не пересобираются, плитки не прыгают)
  let obs = null;
  try {
    if (typeof env.PerformanceObserver === 'function' && (env.PerformanceObserver.supportedEntryTypes || []).includes('longtask')) {
      const durs = [];
      obs = new env.PerformanceObserver((l) => l.getEntries().forEach((e) => durs.push(e.duration)));
      obs.observe({ type: 'longtask', buffered: true });
      setTimeout(() => {
        try {
          durs.push(...obs.takeRecords().map((e) => e.duration)); obs.disconnect();
          const b = Math.round(blocking(durs));
          st.jank = Math.round(st.jank ? st.jank * (1 - EMA) + b * EMA : b); save();
          log('device', 'замер запуска: блокировка потока ' + b + ' мс (' + durs.length + ' долгих задач), среднее ' + st.jank + ' мс', 'i');
        } catch (e) { log('device', 'замер запуска не записан: ' + (e && e.message || e), 'w'); }
      }, JANK_MS);
    } else log('device', 'замера долгих задач в этом WebView нет — только по паспорту устройства', 'i');
  } catch (e) { log('device', 'замер долгих задач не запустился: ' + (e && e.message || e), 'w'); }

  return {
    get profile() { return prof; },
    get info() { return info; },
    get mode() { return st.mode; },
    get weak() { return res().weak; },
    get eco() { return res().eco; },
    // дополнительные инструменты убраны под «Показать все» — только пока человек сам не расставлял плитки (tools.js)
    get hideExtra() { return res().hideExtra; },
    setMode(m) {
      st.mode = normMode(m); apply(); save();
      log('device', 'режим устройства: ' + st.mode + (res().eco ? ' → экономный' : ' → обычный'), 'i');
    },
    // Предупреждение при первом открытии дополнительного инструмента на слабом устройстве: true — показать (один раз на инструмент)
    warnOpen(id) {
      if (!res().warnExtra || !isExtra(id) || st.warned[id]) return false;
      st.warned[id] = now(); save(); log('device', 'предупреждение о слабом устройстве: ' + id, 'i'); return true;
    },
  };
}
