import { describe, it, expect } from 'vitest';
import { shapeFor, parseChord, labelOf, isBarre, checkChord, createHold, arpNotes, createArp, songChords, planOf, CHORD_COURSE, hzOf, changePlan, barOk } from '../src/music/chordtrain.js';
import { notesOf } from '../src/music/guitarchords.js';

// Спектр синтетического аккорда: струны — сумма гармоник 1/h, окно Ханна, БПФ (как у AnalyserNode), дБ
const SR = 44100, N = 16384;
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = i + k + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}
function spectrum(midis, { drop = [], extra = [], level = 0.2 } = {}) {
  const x = new Float64Array(N);
  [...midis.filter((m) => m != null && !drop.includes(m)), ...extra].forEach((m) => {
    const f = hzOf(m);
    for (let h = 1; h <= 6; h++) { const fh = f * h; if (fh > SR / 2.2) break; for (let i = 0; i < N; i++) x[i] += (level / h) * Math.sin((2 * Math.PI * fh * i) / SR); }
  });
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) re[i] = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  fft(re, im);
  const out = new Float32Array(N / 2);
  for (let i = 0; i < N / 2; i++) out[i] = 20 * Math.log10(Math.hypot(re[i], im[i]) / N + 1e-12);
  return { spec: out, binHz: SR / N };
}

describe('схемы по названию', () => {
  it('разбор и схемы: открытые, баррэ, подвижные', () => {
    expect(parseChord('C#m')).toEqual({ pc: 1, type: 'min' });
    expect(parseChord('B♭')).toEqual({ pc: 10, type: 'maj' });
    expect(parseChord('H')).toEqual({ pc: 11, type: 'maj' });
    expect(parseChord('xyz')).toBe(null);
    expect(shapeFor('Em')).toEqual([0, 2, 2, 0, 0, 0]);
    expect(shapeFor('F')).toEqual([1, 3, 3, 2, 1, 1]);
    expect(shapeFor('F-mini')).toEqual([null, null, 3, 2, 1, 1]);
    expect(labelOf('F-mini')).toBe('F');
    const cs = shapeFor('C#m'); expect(cs).not.toBe(null); expect(isBarre('C#m')).toBe(true); expect(isBarre('Em')).toBe(false);
    ['E', 'C#m', 'A', 'B', 'Am', 'Fm', 'C', 'G'].forEach((n) => expect(shapeFor(n), n).not.toBe(null));
  });
});

describe('проверка аккорда по спектру', () => {
  const fr = shapeFor('Em'), ms = notesOf(fr);
  it('верный аккорд — ok', () => { const { spec, binHz } = spectrum(ms); expect(checkChord(spec, binHz, fr).state).toBe('ok'); });
  it('тишина — quiet', () => { const { spec, binHz } = spectrum([], {}); expect(checkChord(spec, binHz, fr).state).toBe('quiet'); });
  it('глухая струна — missing с номером струны', () => {
    const { spec, binHz } = spectrum(ms, { drop: [ms[3]] }); // 3-я струна (G) молчит
    const r = checkChord(spec, binHz, fr);
    expect(r.state).toBe('missing'); expect(r.missing).toContain(3);
  });
  it('чужой аккорд вместо нужного — не ok', () => {
    const am = notesOf(shapeFor('Am')), { spec, binHz } = spectrum(am);
    expect(checkChord(spec, binHz, fr).state).not.toBe('ok');
  });
  it('лишняя нота не из аккорда — extra', () => {
    const { spec, binHz } = spectrum(ms, { extra: [65, 69] }); // F4 и A4 не в Em
    expect(checkChord(spec, binHz, fr).state).toBe('extra');
  });
  it('баррэ F и мини-F', () => {
    ['F', 'F-mini', 'Bm', 'C#m'].forEach((n) => { const f = shapeFor(n), { spec, binHz } = spectrum(notesOf(f)); expect(checkChord(spec, binHz, f).state, n).toBe('ok'); });
  });
  it('принятие — после нескольких ровных кадров подряд', () => {
    const h = createHold(3);
    expect(h.push({ state: 'ok' })).toBe(false); expect(h.push({ state: 'ok' })).toBe(false); expect(h.push({ state: 'missing' })).toBe(false);
    h.push({ state: 'ok' }); h.push({ state: 'ok' }); expect(h.push({ state: 'ok' })).toBe(true);
  });
});

describe('арпеджио', () => {
  const notes = arpNotes(shapeFor('Am')); // A2 E3 A3 C4 E4
  const play = (a, seq) => seq.map((hz) => a.push(hz).event);
  it('ноты — от низкой струны к высокой, с номерами струн', () => { expect(notes.map((n) => n.str)).toEqual([5, 4, 3, 2, 1]); expect(notes.length).toBe(5); });
  it('струны по одной — засчитываются, одна и та же нота дважды не проходит', () => {
    const a = createArp(notes), ev = [];
    notes.forEach((n) => { for (let i = 0; i < 4; i++) ev.push(a.push(hzOf(n.midi) * 1.003).event); ev.push(a.push(0).event); });
    expect(a.done).toBe(true); expect(a.wrong).toBe(0); expect(a.index).toBe(5); expect(ev.filter((e) => e === 'ok').length).toBe(4); expect(ev).toContain('done');
  });
  it('чужая нота — ошибка, зачёт не сбрасывается', () => {
    const a = createArp(notes);
    for (let i = 0; i < 5; i++) a.push(hzOf(notes[0].midi + 3)); // не та нота
    expect(a.wrong).toBe(1); expect(a.index).toBe(0);
    for (let i = 0; i < 4; i++) a.push(hzOf(notes[0].midi)); expect(a.index).toBe(1);
  });
  it('дребезг (нет ясной высоты) — не продвигает', () => {
    const a = createArp(notes); for (let i = 0; i < 10; i++) a.push(0); expect(a.index).toBe(0);
  });
});

describe('песня как круг аккордов', () => {
  it('по тактам: «E E C#m C#m A B»; слова и заголовки пропускаются; H = B', () => {
    expect(songChords('[Круг аккордов: E 8 долей]\nE E C#m C#m A B')).toEqual(['E', 'E', 'C#m', 'C#m', 'A', 'B']);
    expect(songChords('Am   C\nHello world line\nG D | Em')).toEqual(['Am', 'C', 'G', 'D', 'Em']);
    expect(songChords('E H7\nпросто текст')).toEqual(['E', 'B7']);
    expect(songChords('')).toEqual([]);
  });
});

describe('уроки', () => {
  it('у каждого урока свои аккорды со схемой, id уникальны, переходы от простого к сложному', () => {
    const ids = new Set();
    CHORD_COURSE.forEach((ch) => ch.lessons.forEach((l) => { expect(ids.has(l.id)).toBe(false); ids.add(l.id); l.set.forEach((c) => expect(shapeFor(c), l.id + ' ' + c).not.toBe(null)); expect(l.n).toBeGreaterThan(0); }));
    expect(CHORD_COURSE.map((c) => c.id)).toEqual(['open', 'clean', 'change', 'barre', 'move']);
    // баррэ — только с четвёртой главы
    CHORD_COURSE.slice(0, 3).forEach((ch) => ch.lessons.forEach((l) => l.set.forEach((c) => expect(isBarre(c), l.id + ' ' + c).toBe(false))));
  });
  it('задания: без повтора подряд; смена — по кругу тактов', () => {
    const l = CHORD_COURSE[0].lessons[0], p = planOf(l, () => 0.5);
    expect(p.length).toBe(l.n); p.forEach((c, i) => { if (i) expect(c).not.toBe(p[i - 1]); });
    expect(planOf({ mode: 'change', set: ['A', 'B'], n: 5 })).toEqual(['A', 'B', 'A', 'B', 'A']);
    expect(changePlan(['E'], 2)).toEqual([{ chord: 'E', bar: 0 }, { chord: 'E', bar: 1 }]);
    expect(barOk([{ beat: 1, ok: true }, { beat: 3, ok: false }])).toBe(false); expect(barOk([{ beat: 3, ok: true }])).toBe(true);
  });
});
