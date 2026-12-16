import { describe, it, expect, vi } from 'vitest';

const calls = [];
vi.mock('../src/audio/showdeck.js', () => ({ createShowDeck: () => ({ start: async (o) => { calls.push(['start', o.file]); return 1; }, stop: (f) => calls.push(['stop', f]), seek: (s) => calls.push(['seek', s]), setTempo: (r) => calls.push(['tempo', r]), setShift: (s) => calls.push(['shift', s]), setLevel: () => {} }) }));
const { installRemotePlayer, DECK_METHODS } = await import('../src/core/remoteplayer.js');

const fakeOut = () => {
  let rin = 0, served = null;
  return { enabled: true, inRaw: () => rin > 0, share: (cat, name, engine, methods) => { served = { engine, methods, origs: Object.fromEntries(methods.map((m) => [m, engine[m]])) }; },
    recv: (f, ...a) => { rin++; try { return served.origs[f](...a); } finally { rin--; } }, served: () => served };
};

describe('плеер на другом устройстве', () => {
  it('у отправителя ничего не играет, у получателя — настоящая палуба', async () => {
    calls.length = 0;
    const out = fakeOut(), app = { output: out, audio: { bus: () => ({}) }, files: { get: () => ({ blob: {} }) } };
    const eng = installRemotePlayer(app);
    expect(DECK_METHODS.every((m) => typeof eng[m] === 'function')).toBe(true);
    await eng.start({ file: 'a' });
    expect(calls).toEqual([]); // не из канала — не играет
    await out.recv('start', { file: 'a', from: 3 });
    out.recv('seek', 12);
    out.recv('stop', 0.1);
    expect(calls).toEqual([['start', 'a'], ['seek', 12], ['stop', 0.1]]);
  });
  it('нет вывода — ничего не ставится', () => {
    expect(installRemotePlayer({ output: { enabled: false } })).toBeNull();
  });
});
