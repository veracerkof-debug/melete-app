// Мультитрек на движке растяжки: stretchplayer.js ↔ узел (заглушка вместо WebAssembly): места под дорожки, перенос буферов,
// уровни слева/справа, освобождение, отмена
import { describe, it, expect, vi } from 'vitest';

const calls = [];
vi.mock('../src/audio/vendor/signalsmith-stretch.mjs', () => ({
  default: async () => {
    const node = {
      connect() {}, disconnect() {}, setUpdateInterval() {}, latency: async () => 0.1, schedule() {},
      allocParts: async (n, len) => { calls.push(['alloc', n, len]); return len / 8000; },
      putPart: async (i, part, tr) => { calls.push(['put', i, part.div, part.R === part.L, tr.length]); return part.len / 8000; },
      dropPart: async (i) => { calls.push(['drop', i]); return true; },
      setGains: (gL, gR) => { calls.push(['gains', gL.slice(), gR.slice()]); },
      setParts: async () => 0, dropBuffers: async () => {}, addBuffers: async () => {},
    };
    return node;
  },
}));
const { createStretchPlayer } = await import('../src/audio/stretchplayer.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const blob = (id) => ({ type: 'audio/mpeg', size: 1000, arrayBuffer: async () => new Uint8Array([id]).buffer });
const ctx = (secs = 4) => ({
  sampleRate: 8000, currentTime: 0, state: 'running',
  createGain: () => ({ gain: { value: 1 }, connect() {}, disconnect() {} }),
  async decodeAudioData(ab) {
    const id = new Uint8Array(ab)[0], ch = id >= 100 ? 1 : 2, n = Math.round(secs * 8000), d = [0, 1].map(() => new Float32Array(n).fill(0.2));
    return { length: n, numberOfChannels: ch, sampleRate: 8000, getChannelData: (k) => d[Math.min(k, ch - 1)] };
  },
});
const last = (name) => [...calls].reverse().find((x) => x[0] === name);
async function idle(p) { let calm = 0; for (let i = 0; i < 300 && calm < 4; i++) { await sleep(3); calm = p.mtStatus() && p.mtStatus().busy ? 0 : calm + 1; } }

describe('stretchplayer: мультитрек', () => {
  it('места под N дорожек, каждая переносом; моно — один буфер; громкости и панорама — по уровням слева/справа', async () => {
    calls.length = 0;
    const p = await createStretchPlayer(ctx(), { connect() {} });
    const d = await p.loadMulti([0, 1, 100].map((id, i) => ({ key: 'k' + i, blob: blob(id), dur: 4 })), { releaseMs: 1e9 });
    await idle(p);
    expect(d).toBeCloseTo(4, 3);
    expect(calls[0]).toEqual(['alloc', 3, 32000]);
    const puts = calls.filter((x) => x[0] === 'put');
    expect(puts.map((x) => x[1])).toEqual([0, 1, 2]);
    expect(puts[0].slice(2)).toEqual([1, false, 2]); // стерео: два буфера
    expect(puts[2].slice(2)).toEqual([1, true, 1]);  // моно: R === L, один буфер
    expect(last('gains').slice(1)).toEqual([[1, 1, 1], [1, 1, 1]]);
    p.setPan('k0', -1); p.setMute('k1', true); p.setMix({ k2: 0.5 });
    expect(last('gains').slice(1)).toEqual([[1, 0, 0.5], [0, 0, 0.5]]);
    p.setSolo(['k2']);
    expect(last('gains').slice(1)).toEqual([[0, 0, 0.5], [0, 0, 0.5]]);
    expect(p.hasParts()).toBe(true);
    p.setPan({ k0: 0, k2: 1 }); // карта сразу (так зовёт вид микшера)
    const st = p.mtStatus();
    expect(st.total).toBe(1); expect(st.full).toBe(1); expect(st.n).toBe(3); expect(st.loading).toBe(1); expect(st.errors).toEqual({});
    p.destroy();
  });
  it('mute освобождает место в узле, включение раскодирует заново', async () => {
    calls.length = 0;
    const p = await createStretchPlayer(ctx(), { connect() {} });
    await p.loadMulti([0, 1].map((id, i) => ({ key: 'k' + i, blob: blob(id), dur: 4 })), { releaseMs: 0 });
    await idle(p);
    p.setMute('k0', true); await sleep(30); await idle(p);
    expect(calls.some((x) => x[0] === 'drop' && x[1] === 0)).toBe(true);
    const puts = calls.filter((x) => x[0] === 'put').length;
    p.setMute('k0', false); await idle(p);
    expect(calls.filter((x) => x[0] === 'put').length).toBe(puts + 1);
    expect(last('gains')[1][0]).toBe(1);
    p.destroy();
  });
  it('обычная загрузка после мультитрека отменяет его (setMix снова по-старому)', async () => {
    const p = await createStretchPlayer(ctx(), { connect() {} });
    await p.loadMulti([{ key: 'a', blob: blob(0), dur: 4 }], { releaseMs: 1e9 });
    expect(p.isMulti()).toBe(true);
    await p.load(blob(0));
    expect(p.isMulti()).toBe(false);
    p.destroy();
  });
});
