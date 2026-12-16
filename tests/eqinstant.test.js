// Мгновенность эквалайзера и эффектов (29.11.2026): правка ручки — только параметры, плавно (setTargetAtTime), новые узлы
// не создаются и ничего не переподключается; простой вид собирается поверх полос; сравнение «без эквалайзера» — теми же узлами
import { describe, it, expect } from 'vitest';
import { createFxChain, normalizeFx, activeBands, presetPatch, matchPreset, EQ_PRESETS, posToCut, cutToPos, simpleToAdv, advIsDefault, fxIsFlat, eqResponse, eqMeanDb, CUT_RANGE } from '../src/audio/fx.js';

function fakeCtx() {
  const log = { nodes: 0, direct: 0, targets: 0, connects: 0 };
  const param = (v = 0) => { let val = v; return { get value() { return val; }, set value(x) { val = x; log.direct++; }, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime(x) { val = x; log.targets++; } }; };
  const node = (extra = {}) => { log.nodes++; return { gain: param(1), frequency: param(), Q: param(), delayTime: param(), threshold: param(), ratio: param(), knee: param(), attack: param(), release: param(), connect(x) { log.connects++; return x; }, disconnect() {}, start() {}, stop() {}, ...extra }; };
  const c = { currentTime: 0, sampleRate: 48000, state: 'running', log };
  c.createGain = () => node(); c.createBiquadFilter = () => node({ type: 'peaking' }); c.createDynamicsCompressor = () => node(); c.createWaveShaper = () => node({ curve: null });
  c.createDelay = () => node(); c.createOscillator = () => node({ type: 'sine', setPeriodicWave() {} }); c.createPeriodicWave = () => ({});
  return c;
}

describe('эквалайзер: звук меняется сразу и без пересборки', () => {
  it('усиление, частота, ширина, силы эффектов — только setTargetAtTime, узлов не прибавляется', () => {
    const c = fakeCtx(), fx = normalizeFx({ mode: 'adv', comp: 0.4, drive: 0.3, trem: 0.4, delay: 0.3, chorus: 0.3 });
    const ch = createFxChain(c, fx, { space: () => null });
    const n0 = c.log.nodes, cn0 = c.log.connects, d0 = c.log.direct, t0 = c.log.targets;
    for (let i = 0; i < 40; i++) {
      const next = normalizeFx(ch.fx);
      next.adv[2].g = (i % 12) - 6; next.adv[2].f = 300 + i * 10; next.adv[2].q = 0.5 + (i % 5) * 0.3;
      next.comp = (i % 10) / 10; next.delay = (i % 10) / 10; next.chorus = (i % 10) / 10; next.trem = 0.1 + (i % 9) / 10;
      ch.set(next);
    }
    expect(c.log.nodes).toBe(n0);
    expect(c.log.connects).toBe(cn0);
    expect(c.log.direct).toBe(d0); // ни одной прямой записи .value — плавно, без щелчков
    expect(c.log.targets).toBeGreaterThan(t0 + 40 * 5);
  });
  it('простой вид: три полосы и срезы; срез включают — одна перестройка, дальше ведут частоту параметром', async () => {
    const c = fakeCtx(), ch = createFxChain(c, normalizeFx({}), { space: () => null });
    expect(activeBands(ch.fx).length).toBe(3);
    ch.set({ ...ch.fx, cuts: { hp: { on: true, f: 80 }, lp: { on: false, f: 12000 } } });
    expect(activeBands(ch.fx).map((b) => b.type)).toEqual(['highpass', 'lowshelf', 'peaking', 'highshelf']);
    await new Promise((r) => setTimeout(r, 40)); // перестройка под коротким затуханием
    const n1 = c.log.nodes, cn1 = c.log.connects;
    for (let f = 20; f < 400; f += 10) ch.set({ ...ch.fx, cuts: { hp: { on: true, f }, lp: { on: false, f: 12000 } } });
    expect(c.log.nodes).toBe(n1); expect(c.log.connects).toBe(cn1);
  });
  it('«без эквалайзера»: те же узлы, параметры в ноль, уровень выровнен по средней громкости кривой', () => {
    const c = fakeCtx(), fx = normalizeFx({ simple: [{ g: 6 }, { g: 4 }, { g: 3 }] });
    const ch = createFxChain(c, fx, { space: () => null });
    const n0 = c.log.nodes, cn0 = c.log.connects, d0 = c.log.direct;
    ch.audition(true); expect(ch.bypassed).toBe(true);
    ch.audition(false); expect(ch.bypassed).toBe(false);
    expect(c.log.nodes).toBe(n0); expect(c.log.connects).toBe(cn0); expect(c.log.direct).toBe(d0);
    expect(eqMeanDb(activeBands(fx), 48000)).toBeGreaterThan(1); // кривая в среднем громче → без неё сигнал чуть подтянут
    expect(Math.abs(eqMeanDb(activeBands(normalizeFx({})), 48000))).toBeLessThan(0.01);
  });
});

describe('эквалайзер: простой вид поверх полос', () => {
  it('формат: старые настройки читаются, срезы по умолчанию выключены и в диапазоне', () => {
    const old = normalizeFx({ simple: [{ g: 3 }, { g: -2 }, { g: 1 }], adv: [{ type: 'peaking', f: 900, g: 2, q: 1, on: true }] });
    expect(old.simple.map((b) => b.g)).toEqual([3, -2, 1]);
    expect(old.cuts).toEqual({ hp: { on: false, f: 80 }, lp: { on: false, f: 12000 } });
    const w = normalizeFx({ cuts: { hp: { on: true, f: 5 }, lp: { on: true, f: 99999 } } });
    expect(w.cuts.hp.f).toBe(CUT_RANGE.hp[0]); expect(w.cuts.lp.f).toBe(CUT_RANGE.lp[1]);
    expect(fxIsFlat(normalizeFx({ cuts: { hp: { on: true, f: 100 } } }))).toBe(false);
  });
  it('ручка среза: край — выкл, дальше логарифм; туда и обратно', () => {
    expect(posToCut('hp', 0).on).toBe(false); expect(posToCut('lp', 100).on).toBe(false);
    expect(posToCut('hp', 1)).toEqual({ on: true, f: 20 }); expect(posToCut('hp', 100)).toEqual({ on: true, f: 400 });
    expect(posToCut('lp', 0)).toEqual({ on: true, f: 3000 });
    [20, 80, 150, 400].forEach((f) => expect(Math.abs(posToCut('hp', cutToPos('hp', { on: true, f })).f - f) / f).toBeLessThan(0.06));
    [3000, 9000, 20000].forEach((f) => expect(Math.abs(posToCut('lp', cutToPos('lp', { on: true, f })).f - f) / f).toBeLessThan(0.06));
  });
  it('готовые настройки: применяются, узнаются; срез низа и полка работают по кривой', () => {
    EQ_PRESETS.forEach((p) => { const f = normalizeFx(presetPatch({}, p.id)); expect(matchPreset(f)).toBe(p.id); });
    const clean = normalizeFx(presetPatch({}, 'cleanbass'));
    const db = (fx, hz) => eqResponse(activeBands(fx), [hz], 48000)[0];
    expect(db(clean, 30)).toBeLessThan(-6); expect(Math.abs(db(clean, 3000))).toBeLessThan(0.5);
    expect(db(normalizeFx(presetPatch({}, 'bright')), 12000)).toBeGreaterThan(3);
    const soft = normalizeFx(presetPatch({}, 'soft'));
    expect(db(soft, 16000)).toBeLessThan(-5);
    expect(matchPreset(normalizeFx({ simple: [{ g: 1 }, {}, {}] }))).toBe(null);
  });
  it('«Профи» начинается с того, что звучит в «Просто»', () => {
    const fx = normalizeFx(presetPatch({}, 'voice'));
    expect(advIsDefault(fx)).toBe(true);
    const adv = simpleToAdv(fx), db = (bands, hz) => eqResponse(bands, [hz], 48000)[0];
    [40, 200, 1000, 4000, 10000].forEach((hz) => expect(Math.abs(db(adv, hz) - db(activeBands(fx), hz))).toBeLessThan(0.6));
  });
});
