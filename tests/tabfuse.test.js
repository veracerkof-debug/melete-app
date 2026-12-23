import { describe, it, expect } from 'vitest';
import { boardFromPoints, pointAt } from '../src/music/fretboard.js';
import { lookOf, lookCosts, placeCost, addCosts } from '../src/music/tabfuse.js';
import { fretNotes, TUNINGS } from '../src/music/tabfinger.js';
import { tabPart, cleanNotes, laneNotes } from '../src/music/tabrec.js';
import { tabOf, quantize, setFret } from '../src/music/livescore.js';

const FB = boardFromPoints({ a: { x: 100, y: 100 }, b: { x: 100, y: 140 } }, { a: { x: 900, y: 92 }, b: { x: 900, y: 160 } }), T = TUNINGS.guitar;
// Рука под грифом (басы у края A); presses — [струна от края A, лад, палец], остальные пальцы подняты мимо грифа
function hand(presses, fb = FB, dir = 1) {
  const lm = Array.from({ length: 21 }, (_, i) => ({ x: 300 + i * 3, y: dir > 0 ? 260 : -20 }));
  presses.forEach(([i, n, f]) => { const p = pointAt(fb, i, n), tip = [8, 12, 16, 20][f - 1]; lm[tip] = { x: p.x, y: p.y }; lm[tip - 1] = { x: p.x - 2, y: p.y + dir * 10 }; });
  return lm;
}
const looksFor = (tab, dir = 1) => tab.map(([s, f]) => lookOf(FB, [hand([[dir > 0 ? s : 5 - s, f, 1]], FB, dir)]));
const notesOf = (tab) => tab.map(([s, f], i) => ({ t: i * 0.5, d: 0.4, m: T[s] + f, v: 0.8 }));

// Одна и та же музыка в позиции, которую удобство руки само не выберет
const HIGH = [[1, 12], [1, 14], [2, 12], [2, 14], [3, 12], [2, 14], [2, 12], [1, 14]];

describe('взгляд на гриф и ноты', () => {
  it('палец у места — дёшево, далеко — дорого, открытая струна — посередине', () => {
    const l = lookOf(FB, [hand([[2, 5, 1]])]);
    expect(l.tips.length).toBe(1);
    expect(l.side).toBe(true);
    expect(placeCost(l, 2, 5, true)).toBeLessThan(0.3);
    expect(placeCost(l, 3, 0, true)).toBeGreaterThan(0.5);
    expect(placeCost(l, 1, 10, true)).toBe(4);
  });
  it('без картинки выбирается низкая позиция, с картинкой — та, где пальцы', () => {
    const ns = notesOf(HIGH), blind = fretNotes(ns, T);
    expect(blind.some((x, i) => 6 - x.s !== HIGH[i][0])).toBe(true);
    const eye = lookCosts(ns, looksFor(HIGH), T);
    expect(eye).toMatchObject({ bassA: true, shift: 0, seen: 1 });
    expect(fretNotes(ns, T, { evidence: eye.costs }).map((x) => [6 - x.s, x.f])).toEqual(HIGH);
  });
  it('гитара другим краем (басы у края B)', () => {
    const ns = notesOf(HIGH), eye = lookCosts(ns, looksFor(HIGH, -1), T);
    expect(eye.bassA).toBe(false);
    expect(fretNotes(ns, T, { evidence: eye.costs }).map((x) => [6 - x.s, x.f])).toEqual(HIGH);
  });
  it('номера ладов сдвинуты (порожек принят за первый лад) — сдвиг находится сам', () => {
    const tab = [[0, 5], [0, 7], [1, 5], [1, 7], [2, 5], [2, 7], [3, 5], [3, 7], [4, 5], [4, 8]], looks = tab.map(([s, f]) => lookOf(FB, [hand([[s, f - 1, 1]])]));
    const eye = lookCosts(notesOf(tab), looks, T);
    expect(eye.shift).toBe(1);
    expect(fretNotes(notesOf(tab), T, { evidence: eye.costs }).map((x) => [6 - x.s, x.f])).toEqual(tab);
  });
  it('гриф не найден или рук нет — взгляда нет, и ноты остаются без цен картинки', () => {
    expect(lookOf({ ok: false, reason: 'none' }, [hand([[1, 2, 1]])])).toBe(null);
    expect(lookOf(FB, [])).toBe(null);
    expect(lookCosts(notesOf(HIGH), HIGH.map(() => null), T)).toMatchObject({ seen: 0, costs: HIGH.map(() => null) });
    expect(addCosts([[1, 1], null, null], [[1, 2], [3, 3], null])).toEqual([[2, 3], [3, 3], null]);
  });
});

describe('табы из записи', () => {
  const heardOf = (tab, z = 0.9) => tab.map(([s]) => ({ z, p: [0, 1, 2, 3, 4, 5].map((i) => (i === s ? 0.95 : 0.01)) }));
  it('струны по звуку ложатся в партию, у нот есть место в записи', () => {
    const raw = notesOf(HIGH).map((n) => ({ ...n, t: n.t + 3.2 }));
    const { part } = tabPart({ raw, heard: heardOf(HIGH), tempo: { bpm: 120 } });
    expect(tabOf(part, quantize(part)).map((x) => [6 - x.s, x.f])).toEqual(HIGH);
    expect(Math.min(...part.raw.map((r) => r.t))).toBeLessThan(2); // вступление в 3 с в нотах — не больше такта пустоты
    const lane = laneNotes(part);
    expect(lane.map((n) => n.at)).toEqual(raw.map((n) => Math.round(n.t * 1000) / 1000));
    setFret(part, 0, 6, 17);
    expect(laneNotes(part)[0]).toMatchObject({ at: 3.2, s: 6, f: 17 }); // правка видна и в ленте
  });
  it('доли записи неровные — ноты всё равно на сетке', () => {
    const beats = [0.5, 1.02, 1.5, 2.05, 2.5, 3.1, 3.6, 4.05, 4.6, 5.1], raw = beats.slice(0, 8).map((t, i) => ({ t: t + 0.01, d: 0.3, m: 52 + i, v: 0.8 }));
    const { part } = tabPart({ raw, ana: { bpm: 118, bpb: 4, beats, downbeats: [0.5, 2.5, 4.6] } });
    expect(quantize(part).map((n) => n.t)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
  it('созвучие — на разных струнах, даже если звук уверен в одной', () => {
    const raw = [40, 47, 52, 56].map((m) => ({ t: 1, d: 1, m, v: 0.8 })), heard = raw.map(() => ({ z: 1, p: [0, 1, 0, 0, 0, 0] }));
    const { part } = tabPart({ raw, heard, tempo: { bpm: 100 } }), ss = part.raw.map((r) => r.s);
    expect(new Set(ss).size).toBe(4);
  });
  it('ложные ноты уходят: модель их не слышит; вне гитары — тоже', () => {
    const raw = [{ t: 0, d: 0.4, m: 52, v: 0.8 }, { t: 0, d: 0.4, m: 76, v: 0.5 }, { t: 1, d: 0.4, m: 100, v: 0.8 }];
    const c = cleanNotes(raw, [{ z: 0.9, p: [] }, { z: 0.02, p: [] }, null]);
    expect(c.notes.map((n) => n.m)).toEqual([52]);
    expect(c.heard.length).toBe(1);
    expect(cleanNotes(raw).notes.length).toBe(2);
  });
  it('пустая запись — пустая партия без ошибок', () => { expect(tabPart({ raw: [] }).part.raw).toEqual([]); });
});
