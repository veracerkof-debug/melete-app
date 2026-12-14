// Секвенсор студии по карте темпа (14.12.2026): ноты и клик встают на время по карте, длина ноты — по темпу её места;
// без карты — как прежде. Контекст звука — поддельный (узлы-пустышки), часы — ручные.
import { describe, it, expect } from 'vitest';
import { createSequencer } from '../src/audio/sequencer.js';
import { newProject, addClip, setTempoPoint, beatSec } from '../src/music/project.js';

// Узел-пустышка: любое свойство — функция (connect возвращает цель) или параметр с методами
const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {}, exponentialRampToValueAtTime() {} });
const node = () => new Proxy({}, { get(o, k) { if (k in o) return o[k]; if (k === 'connect') return (x) => x || node(); if (k === 'then') return undefined; if (/^(gain|pan|frequency|Q|detune|playbackRate|delayTime|threshold|ratio|attack|release|knee|offset)$/.test(k)) return (o[k] = param()); return (o[k] = () => node()); }, set(o, k, v) { o[k] = v; return true; } });
function fakeCtx() {
  const c = { currentTime: 0, sampleRate: 48000, outputLatency: 0, destination: node() };
  return new Proxy(c, { get(o, k) { if (k in o) return o[k]; if (typeof k === 'string' && k.startsWith('create')) return () => node(); return undefined; } });
}
function manualClock(c) {
  let id = 0; const q = new Map();
  return { after(ms, fn) { q.set(++id, { at: c.currentTime + ms / 1000, fn }); return id; }, every(ms, fn) { q.set(++id, { at: c.currentTime, fn, every: ms / 1000 }); return id; }, cancel(i) { q.delete(i); },
    run() { [...q].forEach(([i, x]) => { if (!q.has(i) || x.at > c.currentTime + 1e-9) return; if (x.every) x.at = c.currentTime + x.every; else q.delete(i); x.fn(); }); } };
}
function play(p, secs) {
  const c = fakeCtx(), clock = manualClock(c), notes = [];
  const synth = { on: (m, key, o) => notes.push({ m, at: o.at }), off() {} };
  const seq = createSequencer({ mixer: { state: { mode: 'smooth' }, bus: () => node() }, synth, getProject: () => p, context: c, clock });
  seq.start(0);
  const t0 = seq.t0;
  for (let t = 0; t < secs; t += 0.025) { c.currentTime = t; clock.run(); }
  seq.stop();
  return notes.map((n) => ({ m: n.m, at: Math.round((n.at - t0) * 1000) / 1000 }));
}
const song = (bpm) => {
  const p = newProject({ bpm }); p.clips = [];
  const tr = p.tracks.find((x) => x.kind === 'notes'); tr.inst = 'sine';
  const c = addClip(p, tr, 0, 8); c.data.bars = 2; c.data.notes = [0, 2, 4, 6].map((t, i) => ({ t, d: 1, m: 60 + i, v: 0.8 }));
  return p;
};

describe('секвенсор по карте темпа', () => {
  it('без карты — ноты на долях × длина доли', () => {
    const at = play(song(120), 3.9).filter((n) => n.at < 4).map((n) => n.at);
    expect(at).toEqual([0, 1, 2, 3]);
  });
  it('смена с доли 4 на 60: вторая половина — вдвое реже, второй круг — снова с 0', () => {
    const p = song(120);
    setTempoPoint(p, 4, 60);
    const at = play(p, 7.9).map((n) => n.at);
    expect(at.slice(0, 4)).toEqual([0, 1, beatSec(p, 4), beatSec(p, 6)]); // 0, 1, 2, 4
    expect(at[4]).toBeCloseTo(6); // песня 6 с — второй круг
    expect(at[5]).toBeCloseTo(7);
  });
});
