import { describe, it, expect } from 'vitest';
import { addExtra, removeSong, reorder } from '../src/core/setlists.js';
import { setEntries, setSongs, extraSong, itemOf, isExtraId } from '../src/core/stage.js';
import { passage } from '../src/core/bible.js';

const songs = { a: { id: 'a', title: 'Песня А', key: 'G' }, b: { id: 'b', title: 'Песня Б' } };
const byId = (id) => songs[id] || null;

describe('отрывки и заметки в сет-листе', () => {
  it('passage: стихи с номерами, ссылка и целая глава', () => {
    const v = ['Первый', 'Второй', 'Третий', 'Четвёртый'];
    expect(passage('JOH', 3, 2, 3, v)).toMatchObject({ ref: 'Ин 3:2–3', text: '2 Второй\n3 Третий' });
    expect(passage('JOH', 3, 4, 4, v).ref).toBe('Ин 3:4');
    expect(passage('PSA', 23, 0, 0, v)).toMatchObject({ ref: 'Пс 23', text: '1 Первый\n2 Второй\n3 Третий\n4 Четвёртый' });
    expect(passage('JOH', 3, 3, 99, v).ref).toBe('Ин 3:3–4'); // за пределы главы не выходит
    expect(passage('XXX', 1, 1, 1, v)).toBeNull();
  });
  it('пункты встают между песнями; старый код (setSongs) видит только песни, сцена (setEntries) — всё по порядку', () => {
    const ev = { songs: ['a', 'b'] };
    const id = addExtra(ev, { kind: 'bible', ref: 'Ин 3:16', text: '16 Ибо так возлюбил Бог мир' }, 'a');
    const n = addExtra(ev, { kind: 'note', title: 'Объявления', text: 'Молитва за детей' });
    expect(ev.songs).toEqual(['a', id, 'b', n]);
    expect(isExtraId(id) && isExtraId(n) && !isExtraId('a')).toBe(true);
    expect(setSongs(ev, byId).map((s) => s.id)).toEqual(['a', 'b']);
    const L = setEntries(ev, byId);
    expect(L.map((s) => s.title)).toEqual(['Песня А', 'Ин 3:16', 'Песня Б', 'Объявления']);
    expect(L[1]).toMatchObject({ extra: 'bible', notes: '16 Ибо так возлюбил Бог мир' });
  });
  it('пункт сцены у отрывка: без клика, пэда и тональности — ничего не звучит', () => {
    const ev = { songs: [] }; const id = addExtra(ev, { kind: 'bible', ref: 'Пс 23', text: '1 Господь — Пастырь мой' });
    const x = itemOf(ev, extraSong(ev, id), []);
    expect([x.click, x.pad, x.key, x.bpm, x.track]).toEqual([false, false, null, 0, '']);
    expect(x.text).toBe(true);
  });
  it('перестановка и удаление работают с особыми пунктами, описание убирается вместе с ними', () => {
    const ev = { songs: ['a', 'b'] }; const id = addExtra(ev, { kind: 'note', title: 'Т', text: 'x' }, 'a');
    reorder(ev, ['b', id, 'a']); expect(ev.songs).toEqual(['b', id, 'a']);
    removeSong(ev, id); expect(ev.songs).toEqual(['b', 'a']); expect(ev.items[id]).toBeUndefined();
    expect(extraSong(ev, id)).toBeNull();
  });
});
