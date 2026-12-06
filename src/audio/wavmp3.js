// WAV (Blob) → MP3 потоком: файл читается кусками по ~1 с, в памяти — только кусок и готовый MP3 (он складывается в Blob).
// Нужен диктофону (слово автора 06.12.2026): запись на слабом телефоне хранится и отправляется в MP3 лучшего качества (320 кбит/с),
// а не в WAV (час стерео — сотни мегабайт). Исходный WAV кодировщик не трогает: пока MP3 не готов, исходник лежит на диске.
// Возвращает { blob, sec } или null, если формат не подходит (больше двух каналов, частота вне 32/44,1/48 кГц) — тогда остаётся WAV.
export const MP3_RATES = [32000, 44100, 48000];
export const MP3_BEST = 320; // кбит/с — потолок MP3

// Заголовок WAV → { nc, sr, bits, float, start, len } или null
export function wavInfo(head, total) {
  const v = new DataView(head.buffer, head.byteOffset, head.byteLength), s = (o, n) => String.fromCharCode(...head.subarray(o, o + n));
  if (head.length < 44 || s(0, 4) !== 'RIFF' || s(8, 4) !== 'WAVE') return null;
  let o = 12, fmt = null;
  while (o + 8 <= head.length) {
    const id = s(o, 4), size = v.getUint32(o + 4, true);
    if (id === 'fmt ') fmt = { tag: v.getUint16(o + 8, true), nc: v.getUint16(o + 10, true), sr: v.getUint32(o + 12, true), bits: v.getUint16(o + 22, true) };
    else if (id === 'data' && fmt) {
      const start = o + 8, rest = total - start, len = size && size !== 0xFFFFFFFF ? Math.min(size, rest) : rest; // размер 0 — запись оборвалась до стопа: данные до конца файла
      return { nc: fmt.nc, sr: fmt.sr, bits: fmt.bits, float: fmt.tag === 3, start, len };
    }
    o += 8 + size + (size & 1);
  }
  return null;
}

export async function wavToMp3(blob, { kbps = MP3_BEST, onProgress = () => {} } = {}) {
  const info = wavInfo(new Uint8Array(await blob.slice(0, 65536).arrayBuffer()), blob.size);
  if (!info || info.nc < 1 || info.nc > 2 || !MP3_RATES.includes(info.sr) || ![16, 24, 32].includes(info.bits)) return null;
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const { nc, sr, bits, float, start, len } = info, bps = bits / 8, frameB = bps * nc, frames = Math.floor(len / frameB), step = 1152 * 40;
  const enc = new Mp3Encoder(nc, sr, kbps);
  let acc = new Blob([], { type: 'audio/mpeg' }), parts = [], held = 0;
  const flush = () => { if (parts.length) { acc = new Blob([acc, ...parts], { type: 'audio/mpeg' }); parts = []; held = 0; } };
  const push = (out) => { if (out && out.length) { const u = new Uint8Array(out); parts.push(u); held += u.length; if (held > 8 << 20) flush(); } };
  for (let f = 0; f < frames; f += step) {
    const n = Math.min(step, frames - f), v = new DataView(await blob.slice(start + f * frameB, start + (f + n) * frameB).arrayBuffer());
    const L = new Int16Array(n), R = nc > 1 ? new Int16Array(n) : undefined;
    for (let i = 0, p = 0; i < n; i++) for (let c = 0; c < nc; c++, p += bps) {
      const x = float ? Math.max(-1, Math.min(1, v.getFloat32(p, true))) * 32767 : bps === 2 ? v.getInt16(p, true) : bps === 3 ? ((v.getInt8(p + 2) << 8) | v.getUint8(p + 1)) : v.getInt32(p, true) >> 16;
      (c ? R : L)[i] = x;
    }
    push(enc.encodeBuffer(L, R));
    onProgress((f + n) / frames);
    await new Promise((r) => setTimeout(r, 0)); // отпустить поток: экран и звук не ждут кодирования
  }
  push(enc.flush());
  flush();
  return { blob: acc, sec: frames / sr };
}
