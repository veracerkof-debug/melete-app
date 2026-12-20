// Сдвиг тональности потоком (20.12.2026, «час песни»): <audio> → узел растяжки на живом входе. Узлы — заглушки:
// проверяется цепочка (сухо / сдвиг), включение узла только при сдвиге ≠ 0, плавные переходы, запасной путь без узла
import { describe, it, expect } from 'vitest';
import { createStreamShiftPlayer, pitchOf } from '../src/audio/elplayer.js';

const fakeCtx = () => {
  const c = { currentTime: 10, gains: [] };
  c.createGain = () => { const g = { to: [], gain: { value: 1, ev: [], setTargetAtTime(v, t) { this.ev.push([v, t]); this.value = v; } }, connect(n) { g.to.push(n); }, disconnect() { g.off = true; } }; c.gains.push(g); return g; };
  return c;
};
const fakeNode = () => ({ sched: [], to: [], schedule(o) { this.sched.push(o); }, connect(n) { this.to.push(n); }, disconnect() { this.off = true; }, latency: async () => 0.2 });
const fakeEl = (c, dest) => { const p = new EventTarget(); p.dest = dest; p.pitchless = true; p.stream = true; p.setPitch = () => false; p.destroy = () => { p.dead = true; }; return p; };

describe('сдвиг тональности потоком', () => {
  it('высота: полутоны + центы, мусор — 0, предел ±24', () => {
    expect(pitchOf(2, 50)).toBe(2.5); expect(pitchOf('x')).toBe(0); expect(pitchOf(40)).toBe(24); expect(pitchOf(-40)).toBe(-24); expect(pitchOf(Infinity)).toBe(0);
  });
  it('цепочка: элемент → середина → сухо и узел → сдвиг; без сдвига звучит сухо, узел не включён', async () => {
    const c = fakeCtx(), node = fakeNode(), dest = {};
    const p = await createStreamShiftPlayer(c, dest, { makeNode: async () => node, makeEl: fakeEl });
    const [mid, dry, wet] = c.gains;
    expect(p.pitchless).toBe(false); expect(p.stream).toBe(true);
    expect(p.dest).toBe(mid); expect(mid.to).toEqual([dry, node]); expect(node.to).toEqual([wet]); expect(dry.to).toEqual([dest]); expect(wet.to).toEqual([dest]);
    expect(dry.gain.value).toBe(1); expect(wet.gain.value).toBe(0);
    expect(node.sched.length).toBe(0);
    expect(p.latency()).toBe(0);
  });
  it('сдвиг ≠ 0: узел включается, переход «сухо → сдвиг» плавный и после задержки узла; смена — параметром', async () => {
    const c = fakeCtx(), node = fakeNode();
    const p = await createStreamShiftPlayer(c, {}, { makeNode: async () => node, makeEl: fakeEl });
    const [, dry, wet] = c.gains;
    expect(p.setPitch(3, 0, false)).toBe(true);
    expect(node.sched.at(-1)).toMatchObject({ active: true, semitones: 3 });
    expect(dry.gain.ev.at(-1)).toEqual([0, 10.2]); expect(wet.gain.ev.at(-1)).toEqual([1, 10.2]);
    const n = dry.gain.ev.length;
    p.setPitch(-2);
    expect(node.sched.at(-1)).toMatchObject({ active: true, semitones: -2 });
    expect(dry.gain.ev.length).toBe(n); // уже идёт через узел — без нового перехода
    expect(p.pitch()).toBe(-2); expect(p.latency()).toBe(0.2);
    p.setPitch(0);
    expect(dry.gain.ev.at(-1)[0]).toBe(1); expect(wet.gain.ev.at(-1)[0]).toBe(0);
    expect(node.sched.at(-1)).toMatchObject({ active: false });
  });
  it('ошибка процессора — назад к сухому звуку и событие procerror', async () => {
    const c = fakeCtx(), node = fakeNode();
    const p = await createStreamShiftPlayer(c, {}, { makeNode: async () => node, makeEl: fakeEl });
    const [, dry] = c.gains;
    let got = '';
    p.addEventListener('procerror', (e) => { got = e.detail; });
    p.setPitch(2);
    node.onprocessorerror({ message: 'boom' });
    expect(got).toBe('boom'); expect(dry.gain.ev.at(-1)[0]).toBe(1); expect(p.pitch()).toBe(0);
  });
  it('узел не поднялся — обычный поток без сдвига; destroy снимает всё', async () => {
    const c = fakeCtx();
    const p = await createStreamShiftPlayer(c, {}, { makeNode: async () => { throw new Error('нет worklet'); }, makeEl: fakeEl });
    expect(p.pitchless).toBe(true); expect(c.gains.length).toBe(0);
    const node = fakeNode(), q = await createStreamShiftPlayer(c, {}, { makeNode: async () => node, makeEl: fakeEl });
    q.destroy();
    expect(q.dead).toBe(true); expect(node.off).toBe(true); expect(c.gains.every((g) => g.off)).toBe(true);
  });
});
