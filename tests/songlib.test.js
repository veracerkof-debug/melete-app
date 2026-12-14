// Библиотека песен (14.12.2026): разделы А–Я и по тегам, полоса букв, цвета края, вид списка; перенос категорий в теги.
import { describe, it, expect } from 'vitest';
import { letterOf, songGroups, nearestKey, edgeColors, songsView, titleCmp, alphaRail, NONE_KEY } from '../src/core/songgroups.js';
import { migrateCatsToTags, listSongs, countInTag } from '../src/core/library.js';
import { migrate, STEPS } from '../src/core/migrate.js';
import { catChoices, pickSongs, NONE } from '../src/core/team.js';

const L = { cats: [], genres: [], tags: [{ id: 'a', name: 'Прославление', color: '#111111' }, { id: 'b', name: 'Поклонение', color: '#222222' }, { id: 'c', name: 'Пусто', color: '#333333' }] };
const it_ = (title, tags = []) => ({ s: { id: title, title, tags }, st: { total: 0 } });

describe('letterOf', () => {
  it('русские, «ё/й», цифры, латиница', () => {
    expect(letterOf('Ангелы')).toBe('А');
    expect(letterOf('Ёлка')).toBe('Е');
    expect(letterOf('Йорданская')).toBe('И');
    expect(letterOf('Ўзбек')).toBe('У');
    expect(letterOf('1 тест')).toBe('#');
    expect(letterOf('Hotel California')).toBe('A–Z');
    expect(letterOf('Émile')).toBe('A–Z');
    expect(letterOf('— Тире в начале')).toBe('Т');
    expect(letterOf('')).toBe('#');
  });
});

describe('songGroups', () => {
  const list = [it_('Hotel'), it_('Бог верный', ['b']), it_('Адонай', ['a', 'b']), it_('1 тест'), it_('Ангелы', ['b']), it_('Basket')];
  it('А–Я: цифры, кириллица, латиница в конце; пустые буквы без песен', () => {
    const { groups, rail } = songGroups(list, 'az', L, 'ru');
    expect(groups.map((g) => g.key)).toEqual(['#', 'А', 'Б', 'A–Z']);
    expect(groups[1].items.map((x) => x.s.title)).toEqual(['Адонай', 'Ангелы']);
    expect(groups[3].items.map((x) => x.s.title)).toEqual(['Basket', 'Hotel']);
    expect(rail[0].key).toBe('#'); expect(rail[rail.length - 1].key).toBe('A–Z');
    expect(rail.find((r) => r.key === 'А').has).toBe(true);
    expect(rail.find((r) => r.key === 'Я').has).toBe(false);
  });
  it('без цифр «#» нет в полосе', () => {
    expect(songGroups([it_('Ангелы')], 'az', L).rail.some((r) => r.key === '#')).toBe(false);
    expect(alphaRail().length).toBe(30);
  });
  it('по тегам: первый тег, порядок как в списке тегов, «без тега» последним, алфавит внутри', () => {
    const { groups, rail } = songGroups(list, 'tags', L, 'ru');
    expect(groups.map((g) => g.key)).toEqual(['a', 'b', NONE_KEY]);
    expect(groups[0].items.map((x) => x.s.title)).toEqual(['Адонай']);
    expect(groups[1].items.map((x) => x.s.title)).toEqual(['Ангелы', 'Бог верный']);
    expect(groups[2].items.map((x) => x.s.title)).toEqual(['1 тест', 'Basket', 'Hotel']);
    expect(rail.map((r) => r.key)).toEqual(['a', 'b', NONE_KEY]);
  });
  it('неизвестный тег песни — как «без тега»', () => {
    expect(songGroups([it_('Икс', ['zzz'])], 'tags', L).groups[0].key).toBe(NONE_KEY);
  });
});

describe('nearestKey', () => {
  const rail = [{ key: 'А', has: true }, { key: 'Б', has: false }, { key: 'В', has: false }, { key: 'Г', has: true }];
  it('палец на пустой букве — ближайшая с песнями', () => {
    expect(nearestKey(rail, 0)).toBe('А'); expect(nearestKey(rail, 0.3)).toBe('А'); expect(nearestKey(rail, 0.6)).toBe('Г'); expect(nearestKey(rail, 1)).toBe('Г');
    expect(nearestKey([], 0.5)).toBe(null);
  });
});

describe('цвет края и вид списка', () => {
  it('цвета тегов (до трёх), без тега — нейтральный', () => {
    expect(edgeColors(L, { tags: ['a', 'b'] })).toEqual(['#111111', '#222222']);
    expect(edgeColors(L, { tags: [] })).toEqual(['var(--l3)']);
    expect(edgeColors(L, { tags: ['zzz'] })).toEqual(['var(--l3)']);
  });
  it('вид списка: умолчания и защита от мусора', () => {
    expect(songsView({})).toEqual({ mode: 'az', bars: true, key: true, min: false });
    expect(songsView({ songsView: { mode: 'tags', bars: false, min: true } })).toEqual({ mode: 'tags', bars: false, key: true, min: true });
    expect(songsView({ songsView: { mode: 'x' } }).mode).toBe('az');
  });
  it('порядок названий: цифры, кириллица, латиница', () => {
    const a = ['Hotel', 'Яблоко', '1 тест', 'Ангелы'].map((title) => ({ title })).sort(titleCmp('ru')).map((x) => x.title);
    expect(a).toEqual(['1 тест', 'Ангелы', 'Яблоко', 'Hotel']);
  });
});

describe('фильтр по тегу', () => {
  const songs = [{ id: '1', title: 'А', tags: ['a'] }, { id: '2', title: 'Б', tags: [] }, { id: '3', title: 'В', tags: ['zzz'] }];
  it('«без тега» и счётчики', () => {
    expect(listSongs(songs, [], L, { tag: '_none', sort: 'title' }).list.map((x) => x.s.id)).toEqual(['2', '3']);
    expect(listSongs(songs, [], L, { tag: 'a', sort: 'title' }).list.map((x) => x.s.id)).toEqual(['1']);
    expect(countInTag(songs, L, '_none')).toBe(2); expect(countInTag(songs, L, 'a')).toBe(1);
  });
});

describe('перенос категорий в теги', () => {
  const mk = () => ({
    settings: { lib: { cats: [{ id: 'c1', name: 'Церковь', color: '#567198', text: '' }, { id: 'c2', name: 'Работа', color: '#9C7242' }, { id: 'c3', name: 'Пусто', color: '#5F8568' }], genres: [], tags: [{ id: 't9', name: 'Работа', color: '#000000' }] } },
    songs: [{ id: 's1', title: 'А', cat: 'c1', tags: ['t9'] }, { id: 's2', title: 'Б', cat: 'c1' }, { id: 's3', title: 'В', cat: 'c2', tags: [] }, { id: 's4', title: 'Г', cat: null }, { id: 's5', title: 'Д', cat: 'нет' }],
  });
  it('используемая категория становится тегом, песня получает его первым; ничего не удаляется', () => {
    const st = mk(), r = migrateCatsToTags(st);
    expect(r.changed).toBe(true); expect(r.tags).toBe(1); // «Церковь» новый; «Работа» — уже есть тег с таким названием; «Пусто» никем не используется
    const church = st.settings.lib.tags.find((x) => x.from === 'c1');
    expect(church.name).toBe('Церковь');
    expect(st.songs[0].tags).toEqual([church.id, 't9']);
    expect(st.songs[1].tags).toEqual([church.id]);
    expect(st.songs[2].tags).toEqual(['t9']); // тег «Работа» уже был — песня получает его, он помечается как перенесённый
    expect(st.settings.lib.tags.find((x) => x.id === 't9').from).toBe('c2');
    expect(st.songs[3].tags).toBeUndefined(); expect(st.songs[4].tags).toBeUndefined();
    expect(st.songs.map((s) => s.cat)).toEqual(['c1', 'c1', 'c2', null, 'нет']); // категории целы — откат возможен
    expect(st.settings.lib.cats.length).toBe(3);
    expect(st.songs.filter((s) => s.catTag).length).toBe(3);
  });
  it('идемпотентно: повторный запуск ничего не меняет; снятый человеком тег не возвращается', () => {
    const st = mk(); migrateCatsToTags(st);
    const snap = JSON.stringify(st);
    expect(migrateCatsToTags(st).changed).toBe(false);
    expect(JSON.stringify(st)).toBe(snap);
    st.songs[1].tags = []; // человек снял тег
    migrateCatsToTags(st);
    expect(st.songs[1].tags).toEqual([]);
  });
  it('песня из старой копии (без catTag) подхватывается и без дубля тега', () => {
    const st = mk(); migrateCatsToTags(st);
    st.songs.push({ id: 's6', title: 'Е', cat: 'c1' });
    migrateCatsToTags(st);
    expect(st.settings.lib.tags.filter((x) => x.from === 'c1').length).toBe(1);
    expect(st.songs[5].tags).toEqual([st.settings.lib.tags.find((x) => x.from === 'c1').id]);
  });
  it('без lib и без песен — ничего', () => {
    expect(migrateCatsToTags({ settings: {}, songs: [] }).changed).toBe(false);
    expect(migrateCatsToTags({ settings: { lib: { cats: [], tags: [] } } }).changed).toBe(false);
  });
  it('шаг миграции подключён и идёт через migrate()', () => {
    expect(STEPS.some((x) => x.id === 'songCatsToTags')).toBe(true);
    const st = mk(); const r = migrate(st);
    expect(r.changed).toBe(true);
    expect(st.songs[0].tags.length).toBe(2);
    expect(migrate(st).changed).toBe(false);
  });
});

describe('команда делится и по тегам', () => {
  const state = () => ({
    settings: { lib: { cats: [{ id: 'c1', name: 'Церковь' }], tags: [{ id: 'k1', name: 'Церковь', from: 'c1' }, { id: 'x1', name: 'Эстрада' }, { id: 'x2', name: 'Пусто' }] } },
    songs: [{ id: 'a', cat: 'c1' }, { id: 'b', tags: ['k1'] }, { id: 'c', tags: ['x1'] }, { id: 'd' }],
  });
  it('выбор: категория, тег без предка с песнями, «без категории»; пустой тег и тег-потомок не дублируются', () => {
    expect(catChoices(state(), 'Нет').map((c) => [c.id, c.n])).toEqual([['c1', 2], ['x1', 1], [NONE, 1]]);
  });
  it('песни: тег-потомок считается категорией, свой тег — сам по себе', () => {
    expect(pickSongs(state(), { cats: ['c1'] }).map((x) => x.id)).toEqual(['a', 'b']);
    expect(pickSongs(state(), { cats: ['x1'] }).map((x) => x.id)).toEqual(['c']);
    expect(pickSongs(state(), { cats: [NONE] }).map((x) => x.id)).toEqual(['d']);
  });
});
