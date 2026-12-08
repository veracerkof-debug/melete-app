import { describe, it, expect } from 'vitest';
import { midSlice } from '../src/core/songanalyze.js';

// wav: 8 кГц, 16 бит, моно; значение отсчёта = номер секунды (чтобы видеть, откуда взят кусок)
function wav(sec, rate = 8000) {
  const n = sec * rate, u = new Uint8Array(44 + n * 2), v = new DataView(u.buffer), put = (o, t) => { for (let i = 0; i < 4; i++) u[o + i] = t.charCodeAt(i); };
  put(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); put(8, 'WAVE'); put(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.floor(i / rate), true);
  return new Blob([u], { type: 'audio/wav' });
}

describe('кусок из середины большого файла', () => {
  it('wav: заголовок настоящий, звук — из середины', async () => {
    const m = await midSlice(wav(100), 100, 10);
    const u = new Uint8Array(await m.arrayBuffer()), v = new DataView(u.buffer);
    expect(String.fromCharCode(...u.subarray(0, 4))).toBe('RIFF');
    expect(v.getUint32(40, true)).toBe(10 * 8000 * 2); // 10 секунд данных
    expect(v.getUint32(4, true)).toBe(u.length - 8);
    expect(v.getInt16(44, true)).toBe(45); // начало среднего куска: 45-я секунда из 100
    expect(u.length).toBe(44 + 10 * 8000 * 2);
  });
  it('wav короче куска — не режется', async () => { expect(await midSlice(wav(5), 5, 10)).toBe(null); });
  it('wav с нулевой длиной в заголовке (запись оборвана) — берётся по размеру файла', async () => {
    const b = wav(60), u = new Uint8Array(await b.arrayBuffer()); new DataView(u.buffer).setUint32(40, 0, true);
    const m = await midSlice(new Blob([u]), 60, 10);
    expect(new DataView(await m.arrayBuffer()).getUint32(40, true)).toBe(10 * 8000 * 2);
  });
  it('mp3 с ID3: режется по байтам пропорционально времени', async () => {
    const u = new Uint8Array(1_000_000); u.set([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 10]); // ID3, тег 10 байт
    const m = await midSlice(new Blob([u]), 1000, 100);
    expect(m.type).toBe('audio/mpeg');
    expect(m.size).toBe(Math.floor((1_000_000 - 20) * 100 / 1000));
  });
  it('mp3 без длины или неизвестный формат — null (раскодируется как есть)', async () => {
    const u = new Uint8Array(1000); u.set([0xff, 0xfb, 0x90, 0]);
    expect(await midSlice(new Blob([u]), 0, 10)).toBe(null);
    expect(await midSlice(new Blob([new Uint8Array(1000)]), 500, 10)).toBe(null);
  });
});
