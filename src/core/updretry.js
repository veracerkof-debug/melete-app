// Повторы скачивания обновления (чистая логика, тесты — tests/updretry.test.js). Сбой скачивания не должен крутить сеть без пауз
// (журнал Honor 02.12.2026: пять попыток за 90 секунд, причина пустая): паузы растут 15 с → 60 с → 5 мин → 30 мин.
export const BACKOFF = [15000, 60000, 300000, 1800000];
export const backoffAt = (n) => BACKOFF[Math.min(Math.max(1, n | 0), BACKOFF.length) - 1];
export const BG_WAIT = 5000; // после возврата из фона — подождать и сделать одну попытку

// Причина из Java (`reason`: «HTTP 503», «timeout: …», «net: …», «space: …», «stopped», «cut 1/2», «lost: …») → { code, key }.
// code — для журнала и решений; key — ключ строки для человека (upd.why.<key>): net | timeout | space | cut | http | other
export function classify(raw) {
  const r = String(raw == null ? '' : raw).trim(), l = r.toLowerCase();
  if (!r) return { code: 'unknown', key: 'other' };
  if (/^http\s*(\d+)/.test(l)) return { code: 'http-' + /^http\s*(\d+)/.exec(l)[1], key: 'http' };
  if (l.startsWith('space') || l.includes('enospc') || l.includes('no space')) return { code: 'space', key: 'space' };
  if (l.startsWith('timeout') || l.includes('timeout') || l.includes('timed out')) return { code: 'timeout', key: 'timeout' };
  if (l.startsWith('net') || /unknownhost|connectexception|noroute|unreachable|offline|nonet/.test(l)) return { code: 'net', key: 'net' };
  if (l.startsWith('stopped') || l.startsWith('lost') || l.startsWith('cut') || l.includes('cancel')) return { code: l.split(/[\s:]/)[0], key: 'cut' };
  return { code: 'other', key: 'other' };
}
// Повторять сразу бесполезно: места нет — пауза сразу длинная
export const hardStop = (code) => code === 'space';
// Когда пробовать снова: n — сколько сбоев подряд (уже с этим), fgInterrupt — сбой при уходе приложения в фон (не считается)
export function nextRetry(n, code, now = Date.now()) {
  const d = hardStop(code) ? BACKOFF[BACKOFF.length - 1] : backoffAt(n);
  return { delay: d, at: now + d };
}
