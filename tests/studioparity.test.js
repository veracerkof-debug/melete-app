// Паритет студии (14.12.2026): карта темпа (доля ↔ секунды, ход по кругу петли, вырезать отрезок, файл .mid),
// растяжение записи (длина и место в файле под новую скорость, «ровно в такты»), группа клипов (рамка, перенос, повтор)
import { describe, it, expect } from 'vitest';
import { newProject, newTrack, addClip, normalizeProject, beatSec, secBeat, bpmAt, spbAt, setTempoPoint, removeTempoPoint, tempoPointAt, normalizeTempo, playTimeline, cutRange, projectEvents, projectTracks, stretchedClip, fitBarsRate, clipsInBox, moveClips, dupClips, splitClip, trimClipStart, clipsOf } from '../src/music/project.js';
import { writeMidiTracks, readMidi } from '../src/music/midi.js';

const proj = (bpm = 120) => { const p = newProject({ bpm }); p.clips = []; return p; };

describe('карта темпа: доля ↔ секунды', () => {
  it('без смен — ровно доли × длина доли', () => {
    const p = proj(120);
    expect(beatSec(p, 8)).toBeCloseTo(4);
    expect(secBeat(p, 3)).toBeCloseTo(6);
    expect(bpmAt(p, 100)).toBe(120);
  });
  it('смена с доли 4 на 60 уд./мин: до неё — прежний темп, после — новый', () => {
    const p = proj(120);
    setTempoPoint(p, 4, 60);
    expect(bpmAt(p, 3.99)).toBe(120);
    expect(bpmAt(p, 4)).toBe(60);
    expect(spbAt(p, 5)).toBeCloseTo(1);
    expect(beatSec(p, 4)).toBeCloseTo(2);
    expect(beatSec(p, 6.5)).toBeCloseTo(4.5);
    for (const b of [0, 1.5, 4, 5.25, 11]) expect(secBeat(p, beatSec(p, b))).toBeCloseTo(b); // туда и обратно
  });
  it('несколько смен, в той же доле — замена; убрать — темп прежний', () => {
    const p = proj(100);
    setTempoPoint(p, 8, 200); setTempoPoint(p, 4, 50); setTempoPoint(p, 8, 150);
    expect(p.tempo).toEqual([{ t: 4, bpm: 50 }, { t: 8, bpm: 150 }]);
    expect(beatSec(p, 9)).toBeCloseTo(4 * 0.6 + 4 * 1.2 + 0.4);
    expect(tempoPointAt(p, 8.2)).toEqual({ t: 8, bpm: 150 });
    removeTempoPoint(p, 4); removeTempoPoint(p, 8);
    expect(p.tempo).toBeUndefined();
    expect(setTempoPoint(p, 0, 90)).toBeNull(); // начало песни — это темп проекта
  });
  it('нормализация: целые доли от 1, темп 20…300, без повторов; петля лупера (spb) — без карты', () => {
    expect(normalizeTempo([{ t: 2.4, bpm: 999 }, { t: 0, bpm: 10 }, { t: 2, bpm: 80 }, { t: 'x', bpm: 1 }], 64)).toEqual([{ t: 1, bpm: 20 }, { t: 2, bpm: 300 }]);
    const p = normalizeProject({ ...proj(120), tempo: [{ t: 4, bpm: 60 }] });
    expect(p.tempo).toEqual([{ t: 4, bpm: 60 }]);
    p.spb = 0.5;
    expect(beatSec(p, 8)).toBeCloseTo(4);
    expect(bpmAt(p, 6)).toBeCloseTo(120);
  });
});

describe('карта темпа: ход проигрывания по кругу петли', () => {
  it('круги петли по секундам и обратно', () => {
    const p = proj(120);
    setTempoPoint(p, 4, 60); // песня 8 долей: 2 с + 4 с
    const tl = playTimeline(p, { a: 0, b: 8 });
    expect(tl.loopSec).toBeCloseTo(6);
    expect(tl.sec(8)).toBeCloseTo(6); // начало второго круга
    expect(tl.sec(10)).toBeCloseTo(7); // доля 2 второго круга — 120 уд./мин
    expect(tl.sec(13)).toBeCloseTo(6 + 2 + 1);
    expect(tl.beat(7)).toBeCloseTo(10);
    expect(tl.len(4, 2)).toBeCloseTo(2);
    expect(tl.spb(3)).toBeCloseTo(0.5);
  });
  it('без карты — как прежде: счёт × длина доли', () => {
    const p = proj(90), tl = playTimeline(p, { a: 4, b: 12 });
    for (const n of [-2, 0, 3, 4, 11.5, 12, 27]) expect(tl.sec(n)).toBeCloseTo(n * 60 / 90);
    expect(tl.beat(10)).toBeCloseTo(15);
  });
  it('один клип по кругу — счёт от его начала, темп места клипа', () => {
    const p = proj(120);
    setTempoPoint(p, 16, 60);
    const tl = playTimeline(p, { a: 0, b: 4 }, 16);
    expect(tl.loopSec).toBeCloseTo(4);
    expect(tl.sec(6)).toBeCloseTo(6);
  });
});

describe('карта темпа и правка', () => {
  it('вырезать отрезок: смены после — влево, внутри — последняя на начало отрезка', () => {
    const p = proj(120);
    setTempoPoint(p, 4, 90); setTempoPoint(p, 10, 140); setTempoPoint(p, 16, 70);
    cutRange(p, 8, 12);
    expect(p.tempo).toEqual([{ t: 4, bpm: 90 }, { t: 8, bpm: 140 }, { t: 12, bpm: 70 }]);
  });
  it('вырезать с начала песни: смена на начало — начальный темп', () => {
    const p = proj(120);
    setTempoPoint(p, 2, 80);
    cutRange(p, 0, 4);
    expect(p.bpm).toBe(80);
    expect(p.tempo).toBeUndefined();
  });
  it('запись: разрез и обрезка начала — место в файле по карте', () => {
    const p = proj(120), tr = newTrack('audio', 0); p.tracks = [tr];
    setTempoPoint(p, 4, 60);
    const c = addClip(p, tr, 0, 8, { fileId: 'f', off: 0 });
    const n = splitClip(p, c, 6, 0);
    expect(n.data.off).toBeCloseTo(2 + 2); // 4 доли по 0,5 с + 2 доли по 1 с
    trimClipStart(p, n, 7, 0);
    expect(n.data.off).toBeCloseTo(5);
  });
  it('файл .mid: события темпа в дорожке темпа, ноты — на своих местах', () => {
    const p = proj(120), tr = p.tracks.find((x) => x.kind === 'notes');
    setTempoPoint(p, 4, 60);
    const c = addClip(p, tr, 0, 8); c.data.bars = 2; c.data.notes = [{ t: 2, d: 1, m: 60, v: 0.8 }, { t: 6, d: 1, m: 64, v: 0.8 }];
    const u8 = writeMidiTracks({ bpm: p.bpm, tempos: p.tempo, num: 4, den: 4, tracks: projectTracks(p).map((x) => ({ ...x, ch: 0 })) });
    const on = readMidi(u8).ev.filter((e) => e.k === 'on').map((e) => e.t);
    expect(on[0]).toBeCloseTo(beatSec(p, 2), 2);
    expect(on[1]).toBeCloseTo(beatSec(p, 6), 2);
    const ev = projectEvents(p).filter((e) => e.k === 'on').map((e) => e.t);
    expect(ev[1]).toBeCloseTo(4); // песня в секундах — по карте
  });
});

describe('растяжение записи', () => {
  it('вдвое быстрее — вдвое короче, место в файле и дубли — тоже', () => {
    const p = proj(120), tr = newTrack('audio', 0); p.tracks = [tr];
    const c = addClip(p, tr, 0, 8, { fileId: 'f', off: 1, takes: [1, 5], take: 0 });
    stretchedClip(p, c, 2);
    expect(c.len).toBeCloseTo(4);
    expect(c.data.off).toBeCloseTo(0.5);
    expect(c.data.takes).toEqual([0.5, 2.5]);
  });
  it('длина по карте темпа: тот же звук — в секундах', () => {
    const p = proj(120), tr = newTrack('audio', 0); p.tracks = [tr];
    setTempoPoint(p, 4, 60);
    const c = addClip(p, tr, 0, 4, { fileId: 'f', off: 0 }); // 2 с
    stretchedClip(p, c, 0.5); // 4 с: 4 доли по 0,5 + 2 по 1
    expect(c.len).toBeCloseTo(6);
  });
  it('«ровно в такты»: запись чуть длиннее 2 тактов — к 2 тактам; ровная и далёкая — нет', () => {
    const p = proj(120), tr = newTrack('audio', 0); p.tracks = [tr];
    const c = addClip(p, tr, 0, 8.4, { fileId: 'f', off: 0 });
    const f = fitBarsRate(p, c);
    expect(f.bars).toBe(2);
    expect(f.rate).toBeCloseTo(8.4 / 8);
    stretchedClip(p, c, f.rate);
    expect(c.len).toBeCloseTo(8, 2);
    expect(fitBarsRate(p, c)).toBeNull();
    c.len = 1.5; // ближайшее — такт: растянуть больше чем вдвое — нет
    expect(fitBarsRate(p, c)).toBeNull();
  });
});

describe('группа клипов', () => {
  const setup = () => {
    const p = proj(120), [dr, ch, nt] = p.tracks;
    const a = addClip(p, dr, 0, 4), b = addClip(p, nt, 4, 4), c = addClip(p, nt, 12, 4), d = addClip(p, ch, 8, 8);
    return { p, dr, ch, nt, a, b, c, d };
  };
  it('рамка: задетые клипы в долях и рядах', () => {
    const { p, a, b, d } = setup();
    expect(clipsInBox(p, 2, 9, 0, 1).sort()).toEqual([a.id, d.id].sort());
    expect(clipsInBox(p, 9, 2, 2, 0).sort()).toEqual([a.id, b.id, d.id].sort()); // рамку ведут в любую сторону
    expect(clipsInBox(p, 16, 20, 0, 2)).toEqual([]);
  });
  it('перенос группы: вместе, не раньше нуля; на ряд другого рода клип остаётся на своей дорожке', () => {
    const { p, nt, ch, b, c } = setup();
    const g = [b, c].map((x) => ({ c: x, at0: x.at, tr0: x.tr, row0: p.tracks.findIndex((t) => t.id === x.tr) }));
    expect(moveClips(p, g, -10)).toBe(-4);
    expect([b.at, c.at]).toEqual([0, 8]);
    moveClips(p, g, 2, -1); // ряд выше — аккорды: род другой
    expect([b.at, c.at, b.tr, c.tr]).toEqual([6, 14, nt.id, nt.id]);
    void ch;
  });
  it('повторить группу: копии следом за концом группы, расстановка та же', () => {
    const { p, nt, a, b } = setup();
    const made = dupClips(p, [b, a]);
    expect(made.map((x) => [x.at, x.tr])).toEqual([[8, a.tr], [12, nt.id]]);
    expect(made[0].data).not.toBe(a.data);
    expect(clipsOf(p, nt).map((x) => x.at)).toEqual([4, 12, 12]);
  });
});
