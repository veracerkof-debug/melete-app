// Сет-листы (слово автора 29.11.2026): выбор, итог, история и поиск, копирование, «Играли N раз» — чистая логика src/core/setlists.js
import { describe, it, expect } from 'vitest';
import { newEvent } from '../src/core/calendar.js';
import * as SL from '../src/core/setlists.js';

const DAY = 86400000;
const NOW = new Date(2026, 10, 29, 12).getTime(); // воскресенье
const songs = [
  { id: 'a', title: 'Бог верный', artist: 'Хор', key: 'G', genre: 'Хвала', targetBpm: 72, notes: '' },
  { id: 'b', title: 'Господь Ты Пастырь мой', artist: '', key: 'D', genre: 'Поклонение', currentBpm: 64, notes: '' },
  { id: 'c', title: 'Всем своим сердцем', artist: 'Группа', key: 'G', genre: 'Хвала', notes: '' },
  { id: 'd', title: 'Ёлка', artist: '', key: '', genre: '', notes: '' },
];
const by = (id) => songs.find((s) => s.id === id) || null;
const ev = (id, dd, patch = {}) => ({ ...newEvent(NOW + dd * DAY, NOW, { id, start: NOW + dd * DAY, end: NOW + dd * DAY + 2 * 3600000, kind: 'concert', title: id }), ...patch });
const state = (events) => ({ settings: {}, events, songs });

describe('выбор песен в библиотеке', () => {
  it('«Выбрать все показанные» и «Снять все» — переключатель среди показанных', () => {
    const sel = new Set(['x']);
    SL.toggleAll(sel, ['a', 'b', 'c']);
    expect([...sel]).toEqual(['x', 'a', 'b', 'c']);
    SL.toggleAll(sel, ['a', 'b', 'c']);
    expect([...sel]).toEqual(['x']); // чужое выбранное не трогается
    SL.toggleAll(sel, []);
    expect([...sel]).toEqual(['x']);
  });
  it('инвертировать среди показанных', () => {
    const sel = new Set(['a']);
    SL.invertSel(sel, ['a', 'b', 'c']);
    expect([...sel].sort()).toEqual(['b', 'c']);
  });
  it('диапазон Shift: от прошлой отмеченной до нажатой, в любую сторону', () => {
    expect(SL.rangeIds(['a', 'b', 'c', 'd'], 'b', 'd')).toEqual(['b', 'c', 'd']);
    expect(SL.rangeIds(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['b', 'c', 'd']);
    const view = { sel: new Set(), selAnchor: '' };
    SL.pickClick(view, ['a', 'b', 'c', 'd'], 'a', false);
    SL.pickClick(view, ['a', 'b', 'c', 'd'], 'c', true);
    expect([...view.sel]).toEqual(['a', 'b', 'c']);
    SL.pickClick(view, ['a', 'b', 'c', 'd'], 'b', false); // обычное касание — переключает одну
    expect([...view.sel].sort()).toEqual(['a', 'c']);
  });
  it('фильтр: поиск по названию, исполнителю, жанру; тональность; жанр; «на неделе»', () => {
    const ids = (o) => SL.filterSongs(songs, o).map((s) => s.id);
    expect(ids({ q: 'ВЕРНЫЙ' })).toEqual(['a']);
    expect(ids({ q: 'елка' })).toEqual(['d']); // ё = е
    expect(ids({ q: 'хор' })).toEqual(['a']);
    expect(ids({ key: 'G' }).sort()).toEqual(['a', 'c']);
    expect(ids({ genre: 'поклонение' })).toEqual(['b']);
    expect(ids({ ids: new Set(['c']) })).toEqual(['c']);
    expect(SL.genresOf(songs)).toEqual(['Поклонение', 'Хвала']);
    expect(SL.keysOfSongs(songs)).toEqual(['D', 'G']);
  });
  it('«на неделе»: песни событий ближайших семи дней, кроме самого сет-листа и дедлайнов', () => {
    const st = state([ev('e1', 3, { songs: ['a'] }), ev('e2', 20, { songs: ['b'] }), ev('e3', 2, { songs: ['c'], kind: 'deadline' }), ev('e4', 1, { songs: ['d'] })]);
    expect([...SL.weekSongIds(st, NOW)].sort()).toEqual(['a', 'd']);
    expect([...SL.weekSongIds(st, NOW, 7, 'e1')]).toEqual(['d']);
  });
});

describe('состав сет-листа', () => {
  it('добавить: без повторов и без песен, которых нет; порядок выбора сохраняется', () => {
    const e = ev('e', 1, { songs: ['a'] });
    expect(SL.addSongs(e, ['c', 'a', 'zz', 'b'], (id) => !!by(id))).toBe(2);
    expect(e.songs).toEqual(['a', 'c', 'b']);
  });
  it('убрать песню убирает и её настройки; перестановка не теряет песни', () => {
    const e = ev('e', 1, { songs: ['a', 'b', 'c'], stage: { b: { tr: 2 } } });
    SL.removeSong(e, 'b');
    expect(e.songs).toEqual(['a', 'c']);
    expect(e.stage.b).toBeUndefined();
    SL.reorder(e, ['c', 'a', 'чужая']);
    expect(e.songs).toEqual(['c', 'a']);
    SL.reorder(e, ['c']);
    expect(e.songs).toEqual(['c', 'a']); // пропавшая в списке — остаётся в конце
  });
  it('сдвиг тональности пункта: ±, границы', () => {
    const e = ev('e', 1, { songs: ['a'] });
    expect(SL.shiftItem(e, by('a'), 2).tr).toBe(2);
    expect(SL.shiftItem(e, by('a'), 99).tr).toBe(6);
  });
  it('итог: число песен, минуты (длительность пункта или 3,5 минуты), тональности по порядку без повторов', () => {
    const e = ev('e', 1, { songs: ['a', 'b', 'c', 'd'], stage: { a: { dur: 300 }, b: { tr: 2 } } });
    const sm = SL.summary(e, by);
    expect(sm.n).toBe(4);
    expect(sm.sec).toBe(300 + 210 * 3);
    expect(sm.minutes).toBe(Math.round(930 / 60));
    expect(sm.est).toBe(true);
    expect(sm.keys).toEqual(['G', 'E']); // D + 2 = E; у «Ёлки» тональности нет; вторая G не повторяется
    expect(SL.summary(ev('z', 1), by)).toMatchObject({ n: 0, minutes: 0, keys: [] });
  });
});

describe('история и поиск', () => {
  const events = [
    ev('past1', -7, { title: 'Служение 22 ноября', songs: ['a', 'b'] }),
    ev('past2', -40, { title: 'Служение 20 октября', songs: ['c'] }),
    ev('next1', 7, { title: 'Служение 6 декабря', songs: ['b', 'c'] }),
    ev('goal', 3, { title: 'Цель', kind: 'goal', songs: ['a'] }),
    ev('empty', 1, { title: 'Без песен', songs: [] }),
    ev('gone', -2, { title: 'Удалённое', songs: ['a'], deleted: true }),
  ];
  const st = state(events);
  it('впереди — по возрастанию, прошедшие — от свежих; цели, пустые и удалённые не считаются', () => {
    expect(SL.historyOf(st, { now: NOW, songById: by }).rows.map((r) => r.id)).toEqual(['next1', 'past1', 'past2']);
  });
  it('«где играли „Бог верный“»: поиск по песне находит сет-листы и говорит, какая песня совпала', () => {
    const h = SL.historyOf(st, { q: 'бог верный', now: NOW, songById: by });
    expect(h.rows.map((r) => r.id)).toEqual(['past1']);
    expect(h.rows[0].match.map((s) => s.title)).toEqual(['Бог верный']);
    expect(SL.historyOf(st, { q: 'декабр', now: NOW, songById: by }).rows.map((r) => r.id)).toEqual(['next1']);
    expect(SL.historyOf(st, { q: 'нет такого', now: NOW, songById: by }).rows).toEqual([]);
  });
  it('по месяцам: порядок строк сохраняется', () => {
    const m = SL.historyOf(st, { now: NOW, songById: by }).months;
    expect(m.map((g) => g.key)).toEqual(['2026-12', '2026-11', '2026-10']);
    expect(m[1].rows.map((r) => r.id)).toEqual(['past1']);
  });
});

describe('«Играли: N раз»', () => {
  it('считает прошедшие события с песней; будущие, цели и удалённые — нет; последний раз — самый свежий', () => {
    const st = state([ev('p1', -7, { songs: ['a'] }), ev('p2', -30, { songs: ['a', 'b'] }), ev('f', 7, { songs: ['a'] }), ev('g', -3, { songs: ['a'], kind: 'goal' }), ev('x', -1, { songs: ['a'], deleted: true })]);
    const r = SL.playedStats(st, 'a', NOW);
    expect(r.count).toBe(2);
    expect(r.last).toBe(NOW - 7 * DAY);
    expect(SL.playedStats(st, 'b', NOW)).toEqual({ count: 1, last: NOW - 30 * DAY });
    expect(SL.playedStats(st, 'c', NOW)).toEqual({ count: 0, last: null });
  });
});

describe('копирование', () => {
  const src = ev('src', -7, { title: 'Служение', place: 'Зал', note: 'Заметка', songs: ['a', 'b', 'c'], stage: { a: { tr: 2, note: 'тише' }, b: { bpm: 80 }, zz: { tr: 1 } }, repeat: 'weekly' });
  it('ближайшая дата — тот же день недели и то же время после «сейчас»', () => {
    const n = SL.nextSameWeekday(src.start, NOW);
    expect(n).toBeGreaterThan(NOW);
    expect(new Date(n).getDay()).toBe(new Date(src.start).getDay());
    expect(new Date(n).getHours()).toBe(new Date(src.start).getHours());
    expect(n - NOW).toBeLessThanOrEqual(7 * DAY + 3600000);
  });
  it('копия: тот же состав, порядок и настройки пунктов; новая дата; без повтора; оригинал не меняется', () => {
    const before = JSON.stringify(src);
    const start = NOW + 7 * DAY;
    const c = SL.cloneSetlist(src, { start, now: NOW });
    expect(c.id).not.toBe(src.id);
    expect(c.songs).toEqual(['a', 'b', 'c']);
    expect(c.stage).toEqual({ a: { tr: 2, note: 'тише' }, b: { bpm: 80 } }); // чужих настроек (zz) нет
    expect(c.start).toBe(start);
    expect(c.end - c.start).toBe(src.end - src.start);
    expect(c.repeat).toBe('none');
    expect(c.title).toBe('Служение');
    expect(c.songs).not.toBe(src.songs);
    c.stage.a.tr = 5; c.songs.push('d');
    expect(JSON.stringify(src)).toBe(before);
  });
  it('как шаблон: без названия и заметок, порядок и настройки остаются', () => {
    const c = SL.cloneSetlist(src, { template: true, now: NOW });
    expect(c.title).toBe('');
    expect(c.note).toBe('');
    expect(c.stage.a).toEqual({ tr: 2 });
    expect(c.songs).toEqual(['a', 'b', 'c']);
  });
  it('в хранилище: copySetlist кладёт копию в события', () => {
    const store = { state: { events: [src] }, now: () => NOW, save() {} };
    const c = SL.copySetlist(store, 'src', { start: NOW + DAY });
    expect(store.state.events).toHaveLength(2);
    expect(store.state.events[1].id).toBe(c.id);
    expect(SL.copySetlist(store, 'нет', {})).toBeNull();
  });
  it('из рабочей сцены: состав и настройки пунктов — в новое событие «Концерт»', () => {
    const w = { id: '_work', songs: ['b', 'a'], stage: { a: { tr: 1 }, q: { tr: 3 } } };
    const e = SL.eventFromWork(w, { now: NOW });
    expect(e.kind).toBe('concert');
    expect(e.songs).toEqual(['b', 'a']);
    expect(e.stage).toEqual({ a: { tr: 1 } });
    expect(e.id).not.toBe('_work');
  });
});
