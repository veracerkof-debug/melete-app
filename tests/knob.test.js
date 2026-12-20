// Крутилки: только горизонтальное движение по кругу (слово автора 20.12.2026, «Движения»)
import { describe, it, expect } from 'vitest';
import { knobDir, knobDrag, KNOB_DEAD } from '../src/ui/knob.js';

const ev = (type, x, y, id = 1) => { const e = new Event(type, { cancelable: true }); Object.assign(e, { pointerId: id, clientX: x, clientY: y }); return e; };
const fakeEl = () => { const cls = new Set(); return { cap: null, classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), has: (c) => cls.has(c) }, setPointerCapture(id) { this.cap = id; } }; };

describe('knobDir — выбор направления', () => {
  it('в мёртвой зоне решения нет', () => {
    expect(knobDir(0, 0)).toBe(null);
    expect(knobDir(KNOB_DEAD - 1, KNOB_DEAD - 1)).toBe(null);
  });
  it('горизонталь — крутить, вертикаль — прокрутка', () => {
    expect(knobDir(8, 2)).toBe('h');
    expect(knobDir(-8, 3)).toBe('h');
    expect(knobDir(2, 8)).toBe('v');
    expect(knobDir(3, -9)).toBe('v');
  });
  it('ровно по диагонали — прокрутка (страницу не держим)', () => { expect(knobDir(8, 8)).toBe('v'); });
});

describe('knobDrag — жест', () => {
  const run = (moves) => {
    const win = new EventTarget(), el = fakeEl(), got = [], ends = [];
    knobDrag(ev('pointerdown', 100, 100), el, { win, move: (dx) => got.push(dx), end: (act, e, dir) => ends.push([act, dir]) });
    for (const [x, y] of moves) win.dispatchEvent(ev('pointermove', x, y));
    win.dispatchEvent(ev('pointerup', 0, 0));
    return { el, got, ends };
  };
  it('касание без движения ничего не меняет', () => {
    const r = run([[102, 101]]);
    expect(r.got).toEqual([]);
    expect(r.ends).toEqual([[false, null]]);
  });
  it('горизонтальный жест крутит без скачка на мёртвую зону', () => {
    const r = run([[110, 101], [130, 103], [90, 104]]);
    expect(r.got).toEqual([0, 20, -20]);
    expect(r.ends).toEqual([[true, 'h']]);
    expect(r.el.cap).toBe(1);
  });
  it('вертикальный жест отпускается прокрутке и дальше не крутит', () => {
    const r = run([[101, 110], [140, 112]]);
    expect(r.got).toEqual([]);
    expect(r.ends).toEqual([[false, 'v']]);
    expect(r.el.cap).toBe(null);
  });
  it('чужой палец не мешает', () => {
    const win = new EventTarget(), got = [];
    knobDrag(ev('pointerdown', 0, 0, 1), fakeEl(), { win, move: (dx) => got.push(dx) });
    win.dispatchEvent(ev('pointermove', 50, 0, 2));
    expect(got).toEqual([]);
  });
});
