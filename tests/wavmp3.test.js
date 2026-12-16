import { describe, it, expect } from 'vitest';
import { wavToMp3, wavInfo } from '../src/audio/wavmp3.js';
import { encodeWav } from '../src/audio/voicefx.js';

const sine = (sr, sec, f = 440) => Float32Array.from({ length: sr * sec }, (_, i) => 0.4 * Math.sin((2 * Math.PI * f * i) / sr));

describe('WAV → MP3 потоком (диктофон)', () => {
  it('стерео 48 кГц, 2 с, 320 кбит/с: кадры MPEG, размер около 80 КБ, длительность верна', async () => {
    const wav = new Blob([encodeWav([sine(48000, 2), sine(48000, 2, 660)], 48000, 16)]);
    const seen = [];
    const r = await wavToMp3(wav, { kbps: 320, onProgress: (p) => seen.push(p) });
    expect(r.sec).toBeCloseTo(2, 2);
    const u = new Uint8Array(await r.blob.arrayBuffer());
    expect(u.length).toBeGreaterThan(70000); expect(u.length).toBeLessThan(95000); // 320000 / 8 × 2 с
    expect(u[0]).toBe(0xff); expect((u[1] & 0xe0)).toBe(0xe0); // синхрослово кадра
    expect(seen[seen.length - 1]).toBe(1);
    expect(r.blob.type).toBe('audio/mpeg');
  });
  it('моно 44,1 кГц, 24 бит принимается', async () => {
    const r = await wavToMp3(new Blob([encodeWav([sine(44100, 1)], 44100, 24)]));
    expect(r && r.blob.size).toBeGreaterThan(30000);
  });
  it('частота вне MP3 (96 кГц), больше двух каналов и не-WAV — null: остаётся WAV', async () => {
    expect(await wavToMp3(new Blob([encodeWav([sine(96000, 1)], 96000, 16)]))).toBeNull();
    expect(await wavToMp3(new Blob([encodeWav([sine(48000, 1), sine(48000, 1), sine(48000, 1)], 48000, 16)]))).toBeNull();
    expect(await wavToMp3(new Blob([new Uint8Array(100)]))).toBeNull();
  });
  it('запись, оборванная до стопа (размер данных 0): кодируется до конца файла', async () => {
    const u = encodeWav([sine(48000, 1)], 48000, 16); new DataView(u.buffer).setUint32(40, 0, true);
    expect(wavInfo(u, u.length).len).toBe(u.length - 44);
    expect((await wavToMp3(new Blob([u]))).sec).toBeCloseTo(1, 2);
  });
});
