import { describe, it, expect } from 'vitest';
import { itemOf, setItem, pickedKey, pickShift, pickPatch, keysLine, trOf } from '../src/core/stage.js';
import { summary } from '../src/core/setlists.js';
import { sameKey, SAME_TR } from '../src/core/screens/stage.js';
import { cleanEventOp, applyEventOps, eventsContext, describeEvents } from '../src/core/ai/eventops.js';
import { songsContext } from '../src/core/ai/context.js';
import { keysText } from '../src/core/songkeys.js';

const song = { id: 's', title: 'Песня', key: 'G', keys: ['E', 'A'], notes: '[G]Слово [C]ещё' };

describe('сет-лист: несколько тональностей песни', () => {
  it('старые данные без поля читаются как раньше (основная тональность)', () => {
    const ev = { songs: ['s'], stage: { s: { tr: 2 } } };
    const it = itemOf(ev, song, []);
    expect([it.kpick, it.tr, it.trUser, it.key.pc]).toEqual(['', 2, 2, 9]);
    expect(itemOf({}, { id: 'x', key: 'D' }, []).keys).toEqual(['D']);
  });
  it('выбор тональности: текст сдвигается на разницу, личный сдвиг сверху, пэд в выбранной', () => {
    const ev = { songs: ['s'] };
    setItem(ev, 's', pickPatch(song, 'A'));
    let it = itemOf(ev, song, []);
    expect([it.kpick, it.tr, it.key.pc, it.srcKey.pc]).toEqual(['A', 2, 9, 7]);
    setItem(ev, 's', { tr: 1 });
    it = itemOf(ev, song, []);
    expect([it.tr, it.trUser, it.key.pc]).toEqual([3, 1, 10]);
    expect(trOf(ev, song)).toBe(3);
    setItem(ev, 's', pickPatch(song, 'E')); // E от G — вниз на 3
    expect(pickShift(song, 'E')).toBe(-3);
    expect(itemOf(ev, song, []).tr).toBe(-2);
    setItem(ev, 's', pickPatch(song, 'G')); // основная — выбор снимается
    expect(ev.stage.s.key).toBeUndefined();
    expect(itemOf(ev, song, []).kpick).toBe('');
  });
  it('выбор, которого нет у песни (убрана тональность), читается как основная; мусор не записывается', () => {
    const ev = { stage: { s: { key: 'B' } } };
    expect(pickedKey(ev.stage.s, song)).toBe('');
    expect(itemOf(ev, song, []).tr).toBe(0);
    setItem(ev, 's', { key: 'не тональность' });
    expect(ev.stage.s.key).toBeUndefined();
    expect(pickedKey({ key: 'G' }, song)).toBe('');
  });
  it('строка тональностей и итог сет-листа', () => {
    const ev = { songs: ['s'] };
    expect(keysLine(itemOf(ev, song, []))).toBe('G·E·A');
    setItem(ev, 's', pickPatch(song, 'A'));
    expect(keysLine(itemOf(ev, song, []))).toBe('A·G·E');
    expect(keysLine(itemOf(ev, { id: 'x', key: 'D' }, []))).toBe('D');
    expect(summary(ev, () => song).keys).toEqual(['A']);
  });
  it('«все в одной тональности» считает от выбранной', () => {
    const ev = { songs: ['s', 'q'] }, q = { id: 'q', key: 'C' };
    setItem(ev, 's', pickPatch(song, 'A'));
    sameKey(ev, [song, q], [], false); // цель — A; C → A: +9 → −3
    expect(itemOf(ev, q, []).key.pc).toBe(9);
    expect(SAME_TR(ev, [song, q], []).on).toBe(true);
  });
});

describe('помощник: тональности песни', () => {
  const state = { songs: [song, { id: 'z', title: 'Z', key: 'D' }], events: [] };
  it('в данных песен — все тональности', () => {
    expect(keysText(song, ' / ')).toBe('G / E / A');
    expect(songsContext(state.songs)).toContain('G / E / A');
  });
  it('в сет-листе видно, какую играем; правка itemKey применяется только к тональностям песни', () => {
    const op = cleanEventOp({ op: 'event', date: '2026-12-02', songs: ['s', 'z'], itemKey: { s: 'A', z: 'F', bad: 'zz' } });
    expect(op.pkey).toEqual({ s: 'A', z: 'F' });
    const store = { state: { ...state, events: [], settings: {} }, now: () => 1, save() {} };
    applyEventOps(store, [op], 1);
    const ev = store.state.events[0];
    expect(ev.stage.s.key).toBe('A');
    expect((ev.stage.z || {}).key).toBeUndefined(); // у песни z нет F
    expect(describeEvents([{ op: 'setlist', ref: ev.id, pkey: { s: 'A' } }], store.state)[0]).toContain('тональность песни');
    const txt = eventsContext({ songs: state.songs, events: [{ ...ev, start: Date.now() + 1000 }] });
    expect(txt).toContain('тональности G·E·A, играем A');
  });
});
