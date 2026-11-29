// Расшифровка звука с журналом (правило CLAUDE.md п. 15): при отказе в журнале — кто просил, размер, контейнер по первым байтам,
// частота контекста и причина; при успехе дольше 1,5 с — сколько заняло. Возвращает то же, что decodeAudioData.
import { log } from '../core/log.js';

// Контейнер по первым байтам: подсказка, почему браузер не разобрал файл
export function sniff(ab) {
  try {
    const u = new Uint8Array(ab, 0, Math.min(16, ab.byteLength)), s = (a, n) => String.fromCharCode(...u.slice(a, a + n));
    if (s(0, 4) === 'RIFF' && s(8, 4) === 'WAVE') return 'wav';
    if (s(0, 4) === 'fLaC') return 'flac';
    if (s(0, 4) === 'OggS') return 'ogg';
    if (s(0, 3) === 'ID3' || (u[0] === 0xff && (u[1] & 0xe0) === 0xe0)) return 'mp3';
    if (s(4, 4) === 'ftyp') return 'mp4/m4a (' + s(8, 4).trim() + ')';
    if (u[0] === 0x1a && u[1] === 0x45 && u[2] === 0xdf && u[3] === 0xa3) return 'webm/mkv';
    if (u.length && u.every((x) => x === 0)) return 'нули';
    return 'неизвестно: ' + Array.from(u.slice(0, 8)).map((x) => x.toString(16).padStart(2, '0')).join(' ');
  } catch { return '?'; }
}

export async function decodeLogged(ctx, ab, who = '?', extra = '') {
  const t0 = Date.now(), size = ab ? ab.byteLength : 0, kind = sniff(ab);
  try {
    const r = await ctx.decodeAudioData(ab);
    const ms = Date.now() - t0;
    if (ms > 1500) log('decode', who + ': ' + Math.round(size / 1024) + ' КБ ' + kind + ' за ' + ms + ' мс' + (extra ? ' · ' + extra : ''));
    return r;
  } catch (e) {
    log('decode', who + ': не разобран · ' + Math.round(size / 1024) + ' КБ · ' + kind + ' · частота контекста ' + (ctx && ctx.sampleRate) + ' · ' + ((e && (e.name || e.message)) || 'ошибка') + (extra ? ' · ' + extra : ''), 'w');
    throw e;
  }
}
