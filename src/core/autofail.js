// Фоновый разбор записи (autostems.js) не повторяется бесконечно на файле, который не получается разобрать.
// Состояние — на самой записи (r.autoFail), а не в памяти: иначе каждый запуск приложения пробовал бы заново (150 раз за неделю).
//   битый файл (не декодируется / обрезан) — не повторять, пока не изменится размер файла (заменили);
//   прочий сбой — пауза 6 часов, затем сутки; изменился размер — счёт с начала.
export const autoFailWait = (n) => (n <= 1 ? 6 * 3600e3 : 24 * 3600e3);
export const isDecodeErr = (e) => !!e && (e.name === 'EncodingError' || /decod|encoding|не разобран/i.test(String((e && e.message) || '')));
const sizeOf = (r) => r.size || (r.blob && r.blob.size) || 0;
// Файл записи короче, чем записано в сведениях о ней: источник обрезан (не пытаться его разбирать)
export const blobCut = (r) => !!(r && r.blob && r.size && r.blob.size < r.size * 0.99);
// Держать ли запись в покое: битая — пока размер тот же; иначе до конца паузы
export function autoHold(r, now = Date.now()) {
  if (blobCut(r)) return true;
  const f = r.autoFail;
  if (!f || f.size !== sizeOf(r)) return false;
  return !!f.bad || now < f.t + autoFailWait(f.n);
}
// Новое состояние после сбоя e (prev — прежнее, если файл тот же)
export function markFail(r, e, now = Date.now()) {
  const size = sizeOf(r), prev = r.autoFail && r.autoFail.size === size ? r.autoFail : null;
  return { n: (prev ? prev.n : 0) + 1, t: now, size, bad: isDecodeErr(e) || !!(prev && prev.bad), why: String((e && (e.name || '') + ' ' + (e.message || '')) || e).trim().slice(0, 140), shown: !!(prev && prev.shown) };
}
