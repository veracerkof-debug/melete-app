// Лупер: пути нажатий, на которых терялась запись или двоился микрофон (проверка по новым правилам, 20.12.2026).
// Звук и микрофон — заглушки: проверяется только логика движка (src/audio/looper.js)
import { describe, it, expect, vi, beforeEach } from 'vitest';

const deferred = () => { let res; const p = new Promise((r) => { res = r; }); return { p, res }; };
const T = vi.hoisted(() => ({ mic: null, ask: null, opens: 0, ends: 0, timers: [], proc: null, c: null }));

vi.mock('../src/audio/context.js', () => ({ getContext: () => T.c }));
vi.mock('../src/audio/micowner.js', () => ({
  micOpen: () => { T.opens++; return T.mic ? T.mic.p : Promise.resolve({ getTracks: () => [] }); },
  recBeginAsk: () => { const g = { ok: true, end() { T.ends++; } }; return T.ask ? T.ask.p.then(() => g) : Promise.resolve(g); },
  setStopper: () => {},
}));
vi.mock('../src/audio/capture.js', () => ({ openInput: async () => { throw new Error('нет'); } }));
vi.mock('../src/audio/clock.js', () => ({ after: (ms, fn) => { T.timers.push(fn); return T.timers.length; }, cancel: () => {} }));
vi.mock('../src/core/variants.js', () => ({ variant: () => '' }));
vi.mock('../src/audio/fx.js', () => {
  const n = () => ({ connect: (to) => to, disconnect() {}, gain: { value: 1, setTargetAtTime() {} } });
  return { normalizeFx: (x) => x || {}, createFxChain: () => ({ input: n(), output: n(), set() {}, dispose() {} }) };
});

import { createLooper } from '../src/audio/looper.js';

const node = (extra = {}) => ({ connect: (to) => to, disconnect() {}, start() {}, stop() {}, gain: { value: 1, setTargetAtTime() {} }, ...extra });
function fakeCtx() {
  return {
    currentTime: 10, sampleRate: 1000, outputLatency: 0, baseLatency: 0, destination: node(),
    createGain: () => node(), createMediaStreamSource: () => node(),
    createScriptProcessor: () => (T.proc = node()),
    createBuffer: () => ({ copyToChannel() {} }), createBufferSource: () => node(),
  };
}
const make = () => createLooper({ mixer: { state: { mode: 'bal' }, bus: () => node() } });
// звук с микрофона: n отсчётов начиная с времени at (с)
const feed = (n, at) => T.proc.onaudioprocess({ inputBuffer: { getChannelData: () => new Float32Array(n).fill(0.3) }, playbackTime: at });
// записать первую петлю длиной sec (без метронома)
async function firstLoop(lp, sec = 1) {
  await lp.startRec();
  feed(Math.round(sec * 1000), T.c.currentTime);
  T.c.currentTime += sec;
  lp.stopRec(0);
}

beforeEach(() => { Object.assign(T, { mic: null, ask: null, opens: 0, ends: 0, timers: [], proc: null, c: fakeCtx() }); });

describe('лупер: микрофон открывается долго', () => {
  it('два касания подряд — один поток микрофона', async () => {
    T.mic = deferred();
    const lp = make();
    const a = lp.openMic(), b = lp.openMic();
    T.mic.res({ getTracks: () => [] });
    await Promise.all([a, b]);
    expect(T.opens).toBe(1);
    expect(lp.state.mic).toBe(true);
  });
  it('«Стоп», пока микрофон открывался, — запись не начинается', async () => {
    T.mic = deferred();
    const lp = make();
    const p = lp.startRec();
    lp.stop();
    T.mic.res({ getTracks: () => [] });
    await p;
    expect(lp.state.state).toBe('idle');
    expect(T.ends).toBe(1); // микрофон отдан
  });
  it('другая петля, пока микрофон открывался, — её слои не стираются, запись не начинается', async () => {
    const lp = make();
    await firstLoop(lp);
    lp.select(1);
    const ends0 = T.ends; // первая петля уже отдала свой захват микрофона
    T.ask = deferred();
    const p = lp.startRec();
    lp.select(0);
    T.ask.res();
    await p;
    expect(lp.state.slot).toBe(0);
    expect(lp.state.layers.length).toBe(1); // первая петля цела
    expect(lp.state.state).toBe('idle'); // на паузе, как после обычной смены петли
    expect(T.ends).toBe(ends0 + 1); // микрофон отдан
  });
  it('наложение не начинается, если петлю сменили, пока ждали микрофон', async () => {
    const lp = make();
    await firstLoop(lp);
    T.ask = deferred();
    const p = lp.startDub();
    lp.select(1);
    T.ask.res();
    await p;
    expect(lp.state.state).toBe('idle');
    expect(lp.state.slot).toBe(1);
  });
});

describe('лупер: вернуть снятый слой', () => {
  it('во время первой записи «вернуть» ничего не делает — запись идёт дальше', async () => {
    const lp = make();
    await firstLoop(lp);
    lp.undo(); // петля пуста, снятый слой помнится
    await lp.startRec();
    expect(lp.redo()).toBe(false);
    expect(lp.state.state).toBe('rec');
    expect(lp.state.canRedo).toBe(false);
  });
  it('после новой записи старый снятый слой не возвращается поверх неё', async () => {
    const lp = make();
    await firstLoop(lp, 1);
    lp.undo();
    await firstLoop(lp, 2);
    expect(lp.state.canRedo).toBe(false);
    expect(lp.redo()).toBe(false);
    expect(lp.state.layers.length).toBe(1);
    expect(lp.state.len).toBeCloseTo(2);
  });
  it('во время наложения «вернуть» не трогает петлю', async () => {
    const lp = make();
    await firstLoop(lp);
    await lp.startDub(); feed(1000, T.c.currentTime); lp.stopDub();
    lp.undo();
    await lp.startDub();
    expect(lp.redo()).toBe(false);
    expect(lp.state.state).toBe('dub');
  });
});

describe('лупер: остановка во время записи не теряет её', () => {
  it('по метроному: «Стоп» до конца такта — петля сразу, целый такт', async () => {
    const lp = make();
    await lp.startRec();
    feed(600, 10); T.c.currentTime = 10.6;
    lp.stopRec(1); // ждёт конца такта
    expect(lp.state.state).toBe('rec');
    lp.stopRec(1, true);
    expect(lp.state.state).toBe('play');
    expect(lp.state.len).toBeCloseTo(1);
    expect(lp.state.layers.length).toBe(1);
  });
  it('запись короче четверти секунды — не сохраняется', async () => {
    const lp = make();
    await lp.startRec();
    feed(100, 10); T.c.currentTime = 10.1;
    lp.stopRec(0, true);
    expect(lp.state.state).toBe('idle');
    expect(lp.state.layers.length).toBe(0);
  });
});

describe('лупер: удвоение петли тактами', () => {
  it('пустая петля тактами («Партии») удваивается и остаётся тактовой', () => {
    const lp = make();
    lp.setLoop(2); lp.play();
    expect(lp.multiply(2)).toBe(true);
    expect(lp.state.len).toBeCloseTo(4);
    expect(lp.state.fixed).toBe(true);
  });
});
