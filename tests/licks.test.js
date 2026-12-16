import { describe, it, expect } from 'vitest';
import { boxNotes, sequence, spider, arpeggio, chordTones, buildLick, defaultPos, SEQS, SPIDER, OPEN, SCALE_IDS, ARPS } from '../src/music/licks.js';

const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
describe('лики для гитары', () => {
  it('коробка гаммы: только звуки гаммы, по возрастанию, лады pos…pos+4, на гитарных струнах', () => {
    const box = boxNotes(9, 'minor', 4); // A минор, 4…8 лады
    expect(box.length).toBeGreaterThan(9);
    for (const x of box) { expect([9, 11, 0, 2, 4, 5, 7]).toContain(x.m % 12); expect(x.f).toBeGreaterThanOrEqual(4); expect(x.f).toBeLessThanOrEqual(8); expect(OPEN[6 - x.s] + x.f).toBe(x.m); }
    expect(box.map((x) => x.m)).toEqual([...box.map((x) => x.m)].sort((a, b) => a - b));
    expect(new Set(box.map((x) => x.m)).size).toBe(box.length);
  });
  it('положение по умолчанию: основной тон на шестой струне', () => {
    expect(defaultPos(9)).toBe(4);
    expect(defaultPos(4)).toBe(0);
    const box = boxNotes(9, 'minor', defaultPos(9));
    expect(names[box.find((x) => x.s === 6 && x.f === 5).m % 12]).toBe('A');
  });
  it('секвенция «по четыре»: 1-2-3-4, 2-3-4-5…, вниз — зеркально', () => {
    const box = boxNotes(0, 'major', 7), ev = sequence(box, SEQS[0].offs);
    expect(ev.slice(0, 4).map((x) => x.m)).toEqual(box.slice(0, 4).map((x) => x.m));
    expect(ev.slice(4, 8).map((x) => x.m)).toEqual(box.slice(1, 5).map((x) => x.m));
    const n = box.length, up = (n - 3) * 4;
    expect(ev.length).toBe(up * 2);
    expect(ev[up].m).toBe(box[n - 1].m);
  });
  it('каждая секвенция строится во всех гаммах: струны 1…6, лады не отрицательные', () => {
    for (const q of SEQS) for (const type of SCALE_IDS) {
      const ev = buildLick('seq', { id: q.id, root: 7, type });
      expect(ev.length).toBeGreaterThan(8);
      ev.forEach((x) => { expect(x.s).toBeGreaterThanOrEqual(1); expect(x.s).toBeLessThanOrEqual(6); expect(x.f).toBeGreaterThanOrEqual(0); });
    }
  });
  it('паук: четыре лада подряд, пальцы по порядку, шесть струн вверх и обратно', () => {
    const ev = spider('1324', 5);
    expect(ev.length).toBe(48);
    expect(ev.slice(0, 4).map((x) => x.f)).toEqual([5, 7, 6, 8]);
    expect(ev.slice(0, 4).map((x) => x.fing)).toEqual([1, 3, 2, 4]);
    expect(ev[0].s).toBe(6); expect(ev[23].s).toBe(1); expect(ev[24].s).toBe(1); expect(ev[47].s).toBe(6);
    expect(SPIDER.every((p) => spider(p, 3).length === 48)).toBe(true);
  });
  it('аккорд ступени и арпеджио: только звуки аккорда, все виды строятся', () => {
    expect(chordTones(0, 'major', 0)).toEqual([0, 4, 7]);
    expect(chordTones(0, 'major', 1, true)).toEqual([2, 5, 9, 0]);
    const tones = chordTones(9, 'minor', 0), ev = arpeggio(boxNotes(9, 'minor', 4), tones, null);
    expect(ev.length).toBeGreaterThan(4);
    ev.forEach((x) => expect(tones).toContain(x.m % 12));
    for (const a of ARPS) expect(buildLick('arp', { id: a.id, root: 9, type: 'minor', pos: 4 }).length).toBeGreaterThan(5);
  });
});
