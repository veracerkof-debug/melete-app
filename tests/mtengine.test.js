// Мультитрек: загрузка, память, mute/solo/pan, ошибки и отмена — mtcore.js на заглушке движка, bufferplayer.js на заглушке AudioContext
import { describe, it, expect } from 'vitest';
import { createMt } from '../src/audio/mtcore.js';
import { createBufferPlayer } from '../src/audio/bufferplayer.js';
import { panGains } from '../src/audio/mtbudget.js';

const SR = 8000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// «Файл» — его номер в одном байте; 255 — битый
const blob = (id) => ({ type: 'audio/mpeg', size: 1000, arrayBuffer: async () => new Uint8Array([id]).buffer });
// Раскодирование: id → AudioBuffer-подобный (стерео; id ≥ 100 — моно) длиной secs секунд
const mkCtx = (secs = 4, sr = SR) => {
  const decoded = []; let inflight = 0, maxInflight = 0;
  const c = {
    sampleRate: sr, currentTime: 0, state: 'running', resume: async () => {},
    async decodeAudioData(ab) {
      const id = new Uint8Array(ab)[0];
      inflight++; maxInflight = Math.max(maxInflight, inflight);
      await sleep(2);
      inflight--;
      if (id === 255) throw new Error('EncodingError');
      decoded.push(id);
      const ch = id >= 100 ? 1 : 2, n = Math.round(secs * sr);
      const data = [0, 1].map((k) => { const a = new Float32Array(n); a.fill(0.1 * (k + 1) * (1 + (id % 5))); return a; });
      return { length: n, numberOfChannels: ch, sampleRate: sr, getChannelData: (k) => data[Math.min(k, ch - 1)] };
    },
    // для bufferplayer
    created: { gains: [], sources: [] },
    createGain() { const g = { gain: { value: 1, calls: [], setTargetAtTime(v, t, tc) { this.calls.push(v); this.value = v; } }, connect() {}, disconnect() {} }; c.created.gains.push(g); return g; },
    createChannelSplitter: () => ({ connect() {}, disconnect() {} }),
    createChannelMerger: () => ({ connect() {}, disconnect() {} }),
    createBuffer: (ch, n, sr2) => { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { length: n, numberOfChannels: ch, sampleRate: sr2, getChannelData: (k) => d[k] }; },
    createBufferSource() { const s = { buffer: null, playbackRate: { value: 1 }, started: null, connect() {}, start(t, o) { this.started = [t, o || 0]; }, stop() {}, onended: null }; c.created.sources.push(s); return s; },
  };
  c.stats = { decoded, get maxInflight() { return maxInflight; } };
  return c;
};
// Заглушка движка для mtcore
function fakeBackend() {
  const b = { puts: [], drops: [], lv: null, released: 0, allocs: [], parts: {} };
  b.name = 'заглушка';
  b.alloc = async (n, len, keys) => { b.allocs.push([n, len, keys.length]); return len / SR; };
  b.put = async (i, k, part) => { b.puts.push(i); b.parts[i] = part; return part.len / SR; };
  b.drop = async (i) => { b.drops.push(i); delete b.parts[i]; };
  b.levels = (gL, gR) => { b.lv = { gL: gL.slice(), gR: gR.slice() }; };
  b.release = () => { b.released++; };
  return b;
}
const items = (n, ids = null) => Array.from({ length: n }, (_, i) => ({ key: 'k' + i, blob: blob(ids ? ids[i] : i), dur: 4 }));
async function idle(mt) { let calm = 0; for (let i = 0; i < 400 && calm < 4; i++) { await sleep(3); calm = mt.status().loading ? 0 : calm + 1; } }

describe('mtcore: загрузка', () => {
  it('грузит дорожки по одной, прогресс идёт 1…n, итог — все в полном качестве', async () => {
    const c = mkCtx(), b = fakeBackend(), mt = createMt({ c, backend: b });
    const prog = [];
    const d = await mt.load(items(5), { onProgress: (i, n) => prog.push([i, n]), releaseMs: 1e9 });
    await idle(mt);
    expect(c.stats.maxInflight).toBe(1); // раскодирование строго последовательное
    expect(c.stats.decoded).toEqual([0, 1, 2, 3, 4]);
    expect(b.puts).toEqual([0, 1, 2, 3, 4]);
    expect(b.allocs[0]).toEqual([5, 4 * SR, 5]);
    expect(d).toBeCloseTo(4, 5);
    expect(prog[prog.length - 1]).toEqual([5, 5]);
    expect(prog.map((x) => x[0])).toEqual([...prog.map((x) => x[0])].sort((a, z) => a - z));
    const s = mt.status();
    expect(s.n).toBe(5); expect(s.full).toBe(5); expect(s.reduced).toBe(0); expect(s.skipped).toBe(0); expect(s.failed).toEqual([]);
  });
  it('у стерео-дорожки в движок уходят два канала, у моно — один буфер (R === L)', async () => {
    const c = mkCtx(), b = fakeBackend(), mt = createMt({ c, backend: b });
    await mt.load(items(2, [0, 100]), { releaseMs: 1e9 }); await idle(mt);
    expect(b.parts[0].R).not.toBe(b.parts[0].L);
    expect(b.parts[1].R).toBe(b.parts[1].L);
    expect(mt.status().full).toBe(2); // моно по природе — не понижение
  });
  it('не хватает памяти — качество понижается, дорожки не пропадают; в статусе «x из N в полном качестве»', async () => {
    const c = mkCtx(100), b = fakeBackend(), mt = createMt({ c, backend: b });
    const its = Array.from({ length: 16 }, (_, i) => ({ key: 'k' + i, blob: blob(i), dur: 100 }));
    await mt.load(its, { budgetMB: 40, releaseMs: 1e9, readyAfter: 100 }); await idle(mt);
    const s = mt.status();
    expect(s.skipped).toBe(0); expect(s.reduced).toBeGreaterThan(0); expect(s.full).toBeLessThan(16);
    expect(s.full + s.reduced).toBe(16);
    expect(s.usedMB).toBeLessThanOrEqual(s.budgetMB + 0.01);
    expect(Object.values(s.tracks).some((f) => f === 'half' || f === 'mono')).toBe(true);
  });
  it('совсем нет места — слабые дорожки пропущены («нет памяти»), остальные играют', async () => {
    const c = mkCtx(100), b = fakeBackend(), mt = createMt({ c, backend: b });
    const its = Array.from({ length: 20 }, (_, i) => ({ key: 'k' + i, blob: blob(i), dur: 100, level: 0.1 + i * 0.01 }));
    await mt.load(its, { budgetMB: 12, releaseMs: 1e9 }); await idle(mt);
    const s = mt.status();
    expect(s.skipped).toBeGreaterThan(0); expect(s.loaded).toBeGreaterThan(0);
    expect(Object.values(s.tracks).filter((x) => x === 'nomem').length).toBe(s.skipped);
    expect(s.tracks.k19).not.toBe('nomem'); // самая сильная осталась
  });
  it('одна битая дорожка: остальные продолжают, наверх — событие и список ошибок', async () => {
    const c = mkCtx(), b = fakeBackend(), errs = [];
    const mt = createMt({ c, backend: b, emit: (t, d) => { if (t === 'mterror') errs.push(d); } });
    await mt.load(items(4, [0, 255, 2, 3]), { releaseMs: 1e9 }); await idle(mt);
    const s = mt.status();
    expect(s.loaded).toBe(3); expect(s.failed.length).toBe(1); expect(s.failed[0].key).toBe('k1');
    expect(errs.length).toBe(1); expect(errs[0].key).toBe('k1'); expect(errs[0].reason).toMatch(/Encoding/);
    expect(b.puts).toEqual([0, 2, 3]);
  });
  it('все битые — ошибка загрузки, а не тишина', async () => {
    const mt = createMt({ c: mkCtx(), backend: fakeBackend() });
    await expect(mt.load(items(2, [255, 255]), {})).rejects.toThrow(/ни одна дорожка/);
  });
  it('всё выключено с самого начала — не ошибка, память не тратится', async () => {
    const c = mkCtx(), b = fakeBackend(), mt = createMt({ c, backend: b });
    const d = await mt.load(items(3), { tracks: { k0: { mute: true }, k1: { mute: true }, k2: { mute: true } } });
    expect(d).toBeCloseTo(4, 5); expect(b.puts).toEqual([]); expect(c.stats.decoded).toEqual([]);
  });
  it('пустой список — ошибка', async () => { await expect(createMt({ c: mkCtx(), backend: fakeBackend() }).load([], {})).rejects.toThrow(); });
});

describe('mtcore: mute, solo, панорама', () => {
  it('выключенная при старте не раскодируется; включение раскодирует и подаёт звук', async () => {
    const c = mkCtx(), b = fakeBackend(), mt = createMt({ c, backend: b });
    await mt.load(items(3), { tracks: { k1: { mute: true } }, releaseMs: 1e9 }); await idle(mt);
    expect(c.stats.decoded).toEqual([0, 2]);
    expect(b.lv.gL[1]).toBe(0);
    mt.setTrack('k1', { mute: false }); await idle(mt);
    expect(c.stats.decoded).toEqual([0, 2, 1]);
    expect(b.lv.gL[1]).toBe(1); expect(b.lv.gR[1]).toBe(1);
  });
  it('mute — громкость в ноль сразу, буфер освобождается через releaseMs, повторное включение — раскодирование заново', async () => {
    const c = mkCtx(), b = fakeBackend(), mt = createMt({ c, backend: b });
    await mt.load(items(3), { releaseMs: 0 }); await idle(mt);
    mt.setTrack('k0', { mute: true });
    expect(b.lv.gL[0]).toBe(0); // уровень — синхронно, без ожидания
    await idle(mt); await sleep(20);
    expect(b.drops).toContain(0);
    expect(mt.status().tracks.k0).toBe('off');
    const before = b.puts.length;
    mt.setTrack('k0', { mute: false }); await idle(mt);
    expect(b.puts.length).toBe(before + 1);
    expect(b.lv.gL[0]).toBe(1);
    // остальные дорожки не трогали
    expect(b.drops).toEqual([0]);
  });
  it('пока не прошло releaseMs, выключенная остаётся в памяти — быстрая смена mute не перераскодирует', async () => {
    const c = mkCtx(), b = fakeBackend(), mt = createMt({ c, backend: b });
    await mt.load(items(2), { releaseMs: 60000 }); await idle(mt);
    mt.setTrack('k0', { mute: true }); await idle(mt);
    mt.setTrack('k0', { mute: false }); await idle(mt);
    expect(b.drops).toEqual([]); expect(c.stats.decoded.length).toBe(2);
    expect(b.lv.gL[0]).toBe(1);
    mt.cancel(true);
  });
  it('нужно место — выключенные в памяти освобождаются сразу, не дожидаясь срока', async () => {
    const c = mkCtx(200), b = fakeBackend(), mt = createMt({ c, backend: b });
    const its = Array.from({ length: 6 }, (_, i) => ({ key: 'k' + i, blob: blob(i), dur: 200 }));
    // место ровно на ~3 стерео-дорожки (6,1 МБ каждая); три выключены с начала, затем слушаем только их — первые три уходят
    await mt.load(its, { budgetMB: 3 * 6.1 + 12.2 + 1, releaseMs: 1e9, tracks: { k3: { mute: true }, k4: { mute: true }, k5: { mute: true } } }); await idle(mt);
    expect(mt.status().full).toBe(3);
    mt.setSolo(['k3', 'k4', 'k5']); mt.setTracks({ k3: { mute: false }, k4: { mute: false }, k5: { mute: false } }); await idle(mt);
    expect(b.drops.sort()).toEqual([0, 1, 2]);
    expect(mt.status().loaded).toBe(3);
    expect(mt.status().skipped).toBe(0);
  });
  it('solo — слышны только его члены, несколько solo разом; сброс solo возвращает всех', async () => {
    const c = mkCtx(), b = fakeBackend(), mt = createMt({ c, backend: b });
    await mt.load(items(4), { releaseMs: 1e9 }); await idle(mt);
    mt.setSolo(['k1', 'k3']);
    expect(b.lv.gL).toEqual([0, 1, 0, 1]);
    mt.setSolo([]);
    expect(b.lv.gL).toEqual([1, 1, 1, 1]);
  });
  it('solo при старте: раскодируются только члены набора', async () => {
    const c = mkCtx(), b = fakeBackend(), mt = createMt({ c, backend: b });
    await mt.load(items(5), { solo: ['k2', 'k4'], releaseMs: 1e9 }); await idle(mt);
    expect(c.stats.decoded.sort()).toEqual([2, 4]);
  });
  it('панорама и громкость → уровни левого/правого по закону panGains', async () => {
    const c = mkCtx(), b = fakeBackend(), mt = createMt({ c, backend: b });
    await mt.load(items(2), { releaseMs: 1e9, gains: { k0: 0.8 } }); await idle(mt);
    expect(b.lv.gL[0]).toBeCloseTo(0.8, 6);
    mt.setTrack('k0', { pan: -1 });
    expect([b.lv.gL[0], b.lv.gR[0]]).toEqual(panGains(0.8, -1));
    expect(b.lv.gR[0]).toBe(0);
    mt.setTrack('k1', { pan: 0.5, g: 1.5 });
    expect(b.lv.gL[1]).toBeCloseTo(0.75, 6); expect(b.lv.gR[1]).toBeCloseTo(1.5, 6);
    mt.setTrack('k1', { pan: 99 }); // за пределами — зажимается
    expect(b.lv.gL[1]).toBe(0);
  });
  it('громкость 0 — как выключена: в память не берётся', async () => {
    const c = mkCtx(), b = fakeBackend(), mt = createMt({ c, backend: b });
    await mt.load(items(3), { gains: { k1: 0 }, releaseMs: 1e9 }); await idle(mt);
    expect(c.stats.decoded.sort()).toEqual([0, 2]);
  });
  it('setTracks пачкой и неизвестные ключи не ломают', async () => {
    const c = mkCtx(), b = fakeBackend(), mt = createMt({ c, backend: b });
    await mt.load(items(3), { releaseMs: 1e9 }); await idle(mt);
    mt.setTracks({ k0: { g: 0.5 }, k2: { pan: 1 }, nope: { g: 1 } });
    expect(b.lv.gL[0]).toBeCloseTo(0.5, 6); expect(b.lv.gL[2]).toBe(0);
    mt.setTrack('nope', { g: 1 });
  });
});

describe('mtcore: отмена', () => {
  it('отмена посреди загрузки: больше ничего не кладётся в движок, память освобождается', async () => {
    const c = mkCtx(), b = fakeBackend(), mt = createMt({ c, backend: b });
    const p = mt.load(items(8), { readyAfter: 1000 });
    await sleep(15);
    mt.cancel();
    await p.catch(() => {});
    const n = b.puts.length;
    await sleep(60);
    expect(b.puts.length).toBe(n); expect(n).toBeLessThan(8);
    expect(b.released).toBeGreaterThan(0);
  });
  it('новая загрузка отменяет прежнюю', async () => {
    const c = mkCtx(), b = fakeBackend(), mt = createMt({ c, backend: b });
    const p1 = mt.load(items(6), { readyAfter: 1000 });
    await sleep(8);
    const p2 = mt.load(items(2, [10, 11]), { releaseMs: 1e9 });
    await p1.catch(() => {}); await p2; await idle(mt);
    expect(mt.status().n).toBe(2); expect(mt.status().loaded).toBe(2);
  });
  it('readyAfter: управление возвращается после первых дорожек, остальные догружаются', async () => {
    const c = mkCtx(), b = fakeBackend(), mt = createMt({ c, backend: b });
    await mt.load(items(6), { readyAfter: 2, releaseMs: 1e9 });
    expect(mt.status().loaded).toBeLessThan(6);
    await idle(mt);
    expect(mt.status().loaded).toBe(6);
  });
});

describe('bufferplayer: мультитрек на узлах', () => {
  const setup = async (n = 4, opts = {}) => {
    const c = mkCtx(6), p = await createBufferPlayer(c, { connect() {} });
    const d = await p.loadMulti(Array.from({ length: n }, (_, i) => ({ key: 'k' + i, blob: blob(i), dur: 6 })), { releaseMs: 1e9, ...opts });
    return { c, p, d };
  };
  it('загружает N дорожек, длительность известна, события статуса идут', async () => {
    const c = mkCtx(6), p = await createBufferPlayer(c, { connect() {} });
    const ev = [];
    p.addEventListener('mtstatus', (e) => ev.push(e.detail));
    let meta = 0; p.addEventListener('loadedmetadata', () => meta++);
    const d = await p.loadMulti(Array.from({ length: 5 }, (_, i) => ({ key: 'k' + i, blob: blob(i), dur: 6 })), { releaseMs: 1e9 });
    expect(d).toBeCloseTo(6, 3); expect(p.duration).toBeCloseTo(6, 3); expect(meta).toBe(1);
    expect(ev.length).toBeGreaterThan(0);
    await sleep(40);
    expect(p.mtStatus().loaded).toBe(5);
    p.dispose();
  });
  it('узлы дорожки создаются один раз: setPan/setMute/setSolo меняют только параметры', async () => {
    const { c, p } = await setup(4);
    const gains0 = c.created.gains.length;
    await sleep(40);
    p.setPan('k0', -1); p.setMute('k1', true); p.setSolo(['k0', 'k2']); p.setSolo([]); p.setMix({ k3: 0.5 });
    expect(c.created.gains.length).toBe(gains0); // новых узлов нет
    p.dispose();
  });
  it('играет синхронно: у всех дорожек первый кусок стартует в одно и то же время', async () => {
    const { c, p } = await setup(4);
    await sleep(40);
    c.currentTime = 1;
    await p.play();
    const starts = c.created.sources.map((s) => s.started && s.started[0]);
    expect(starts.length).toBe(4);
    expect(new Set(starts).size).toBe(1);
    p.dispose();
  });
  it('включение дорожки на ходу: догоняет текущее место, а остальные не пересоздаются', async () => {
    const { c, p } = await setup(3, { tracks: { k2: { mute: true } } });
    await sleep(40);
    expect(p.mtStatus().tracks.k2).toBe('off');
    c.currentTime = 0; await p.play();
    c.currentTime = 0.5;
    const before = c.created.sources.length;
    p.setMute('k2', false);
    await sleep(60);
    expect(p.mtStatus().tracks.k2).not.toBe('off');
    const added = c.created.sources.slice(before);
    expect(added.length).toBeGreaterThan(0);
    // источник стартует «сейчас» с пропуском уже прозвучавшего (≈ 0,5 с от начала куска)
    expect(added[0].started[1]).toBeGreaterThan(0.3);
    p.dispose();
  });
  it('все дорожки выключены — запись всё равно доходит до конца (ended)', async () => {
    const { c, p } = await setup(2);
    await sleep(40);
    p.setSolo(['nope']); // никто не слышен
    c.currentTime = 0; await p.play();
    let ended = 0; p.addEventListener('ended', () => ended++);
    c.currentTime = 7;
    await sleep(300);
    expect(ended).toBe(1);
    p.dispose();
  });
  it('отмена: cancelMulti останавливает загрузку и отпускает память', async () => {
    const c = mkCtx(6), p = await createBufferPlayer(c, { connect() {} });
    const pr = p.loadMulti(Array.from({ length: 8 }, (_, i) => ({ key: 'k' + i, blob: blob(i), dur: 6 })), { readyAfter: 100 });
    await sleep(10);
    p.cancelMulti();
    await pr.catch(() => {});
    expect(p.isMulti()).toBe(true); // объект остаётся, но дорожек нет
    await sleep(30);
    p.dispose();
  });
});
