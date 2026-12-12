// «Блокнот»: чистая логика (src/music/notebook.js) — данные, ссылки, даты, аккорды, шаблоны, команды; посев витрины
import { describe, it, expect } from 'vitest';
import {
  newBlock, newPage, normalizePage, normalizeNotebook, encodeRef, plain, refMap, toEdit, fromEdit, parseDates, findChords, isChord, isChordLine,
  keysFor, chordRoles, segments, searchPages, preview, titleOf, doneCount, fromTemplate, templateBlocks, templateIds, commandQuery, matchCommands, openedRef, sortPages, LIMITS,
} from '../src/music/notebook.js';
import { notebookDemo } from '../src/showcase/seeds/builders.js';

const NOW = new Date(2026, 11, 12, 10, 0).getTime(); // 12.12.2026, суббота, 10:00
const ymd = (ts) => { const d = new Date(ts); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };

describe('блокнот: данные', () => {
  it('нормализация: мусор отбрасывается, типы и тексты чистятся, у страницы всегда есть блок', () => {
    expect(normalizeNotebook(null)).toEqual({ pages: [], gone: {} });
    expect(normalizeNotebook({ pages: [null, 5, { title: 'без id' }] }).pages).toEqual([]);
    const p = normalizePage({ id: 'x', title: 12, blocks: [{ id: 'a', t: 'zzz', text: 7 }, { id: 'a', t: 'todo', text: 'dup', done: 1 }, null], updatedAt: 5 });
    expect(p.title).toBe('12');
    expect(p.blocks.map((b) => b.t)).toEqual(['p', 'todo']);
    expect(p.blocks[0].text).toBe('7');
    expect(new Set(p.blocks.map((b) => b.id)).size).toBe(2); // повтор id разведён
    expect(p.blocks[1].done).toBe(true);
    expect(p.blocks[0].done).toBeUndefined();
    expect(normalizePage({ id: 'y', blocks: [] }).blocks).toHaveLength(1);
  });
  it('повторы страниц по id — побеждает новее; порядок — по свежести; лимиты', () => {
    const n = normalizeNotebook({ pages: [{ id: 'a', title: 'старая', updatedAt: 1 }, { id: 'a', title: 'новая', updatedAt: 9 }, { id: 'b', title: 'b', updatedAt: 5 }] });
    expect(n.pages.map((p) => p.title)).toEqual(['новая', 'b']);
    const big = normalizePage({ id: 'z', title: 'я'.repeat(500), blocks: Array.from({ length: 900 }, (_, i) => ({ id: 'k' + i, text: 'ы'.repeat(20000) })) });
    expect(big.title.length).toBe(LIMITS.title);
    expect(big.blocks.length).toBe(LIMITS.blocks);
    expect(big.blocks[0].text.length).toBe(LIMITS.text);
    expect(normalizeNotebook(JSON.parse(JSON.stringify(n)))).toEqual(n); // повторная нормализация ничего не меняет
  });
  it('новая страница и блок; задача знает «выполнено»', () => {
    const p = newPage('Тема', null, NOW);
    expect(p.blocks).toHaveLength(1); expect(p.createdAt).toBe(NOW);
    expect(newBlock('todo').done).toBe(false);
    expect(newBlock('нет такого').t).toBe('p');
    expect(doneCount({ blocks: [newBlock('todo'), { ...newBlock('todo'), done: true }, newBlock('p')] })).toEqual({ done: 1, total: 2 });
  });
});

describe('блокнот: ссылки', () => {
  it('ссылка на песню: кодирование, показ, правка и возврат', () => {
    const tok = encodeRef('s', 'song1', 'Amazing [Grace] | live');
    expect(tok).toBe('[[s:song1|Amazing Grace live]]'); // скобки и «|» из названия убираются
    const text = 'Играть ' + encodeRef('s', 'id1', 'Grace') + ' и ' + encodeRef('r', 'rec9', 'Демо') + ' завтра';
    expect(plain(text)).toBe('Играть Grace и Демо завтра');
    expect(toEdit(text)).toBe('Играть [[Grace]] и [[Демо]] завтра');
    const map = refMap(text);
    expect(fromEdit(toEdit(text), map)).toBe(text);
    expect(fromEdit('[[Нет такой]] и [[Grace]]', map)).toBe('[[Нет такой]] и ' + encodeRef('s', 'id1', 'Grace')); // неизвестное остаётся текстом
  });
  it('набор «[[» — только когда каретка сразу после него', () => {
    expect(openedRef('abc [[', 6)).toBe(true);
    expect(openedRef('abc [[x', 7)).toBe(false);
    expect(openedRef('[', 1)).toBe(false);
  });
  it('части текста: ссылки, аккорды и даты вперемешку', () => {
    const segs = segments(encodeRef('s', 'a', 'Grace') + ' Am F C G завтра в 18:30', NOW);
    expect(segs.map((s) => s.k)).toEqual(['song', 'text', 'chord', 'text', 'chord', 'text', 'chord', 'text', 'chord', 'text', 'date']);
    expect(segs[0]).toMatchObject({ id: 'a', v: 'Grace' });
  });
});

describe('блокнот: даты', () => {
  it('слова: сегодня, завтра, послезавтра (и на en/uz)', () => {
    const d = (s) => parseDates(s, NOW).map((x) => ymd(x.ts));
    expect(d('сегодня')).toEqual(['2026-12-12']);
    expect(d('Завтра репетиция')).toEqual(['2026-12-13']);
    expect(d('послезавтра')).toEqual(['2026-12-14']);
    expect(d('tomorrow')).toEqual(['2026-12-13']);
    expect(d('ertaga')).toEqual(['2026-12-13']);
    expect(d('сегодняшний')).toEqual([]); // часть слова — не дата
  });
  it('числа: 15.12, 15/12, 01.02.2027, 2026-12-20; без года — ближайшее будущее', () => {
    const d = (s) => parseDates(s, NOW).map((x) => ymd(x.ts));
    expect(d('концерт 15.12')).toEqual(['2026-12-15']);
    expect(d('15/12')).toEqual(['2026-12-15']);
    expect(d('01.02.2027')).toEqual(['2027-2-1']);
    expect(d('1.2.27')).toEqual(['2027-2-1']);
    expect(d('2026-12-20')).toEqual(['2026-12-20']);
    expect(d('10.12')).toEqual(['2027-12-10']); // в этом году уже прошло
    expect(d('12.12')).toEqual(['2026-12-12']); // сегодня — ещё сегодня
  });
  it('мусор не дата: 31.02, 13.13, 99.99, 1.2.3.4', () => {
    const d = (s) => parseDates(s, NOW);
    expect(d('31.02')).toEqual([]);
    expect(d('13.13')).toEqual([]);
    expect(d('99.99')).toEqual([]);
    expect(d('1.2.3.4')).toEqual([]);
  });
  it('время после даты делает событие не «на весь день»', () => {
    const [a] = parseDates('завтра в 18:30', NOW), [b] = parseDates('15.12 18:00', NOW), [c] = parseDates('15.12', NOW);
    expect(a.allDay).toBe(false); expect(new Date(a.ts).getHours()).toBe(18); expect(new Date(a.ts).getMinutes()).toBe(30);
    expect(b.allDay).toBe(false); expect(new Date(b.ts).getDate()).toBe(15);
    expect(c.allDay).toBe(true);
    expect(parseDates('завтра в 25:99', NOW)[0].allDay).toBe(true); // нет такого времени — только день
    expect(a.text).toBe('завтра в 18:30');
  });
});

describe('блокнот: аккорды', () => {
  it('аккорд — по записи; слова и обычные буквы — нет', () => {
    ['Am', 'F#m7', 'Bbmaj7', 'C/G', 'Dsus4', 'G7', 'E♭', 'Cadd9', 'Am7b5', 'D/F#'].forEach((c) => expect(isChord(c), c).toBe(true));
    ['Hello', 'Bad', 'Add', 'я', '12', 'H', 'Cat', 'Gm.', 'ABC'].forEach((c) => expect(isChord(c), c).toBe(false));
  });
  it('одиночная буква и «Am» — аккорд только в строке аккордов', () => {
    expect(findChords('I Am happy')).toEqual([]);
    expect(findChords('Нужно сыграть C тихо')).toEqual([]);
    expect(findChords('Am').map((c) => c.text)).toEqual(['Am']);
    expect(findChords('C G Am F').map((c) => c.text)).toEqual(['C', 'G', 'Am', 'F']);
    expect(findChords('Нужно сыграть Am7 тихо').map((c) => c.text)).toEqual(['Am7']);
    expect(findChords('Куплет: Am F C G').map((c) => c.text)).toEqual(['Am', 'F', 'C', 'G']); // слов меньше половины
    expect(findChords('| Am | F |').length).toBe(2);
    expect(findChords('(Dm7),').map((c) => [c.text, c.index])).toEqual([['Dm7', 1]]);
  });
  it('строка аккордов', () => {
    expect(isChordLine('Am F C G')).toBe(true);
    expect(isChordLine('Am F C G x2')).toBe(true);
    expect(isChordLine('Это просто текст')).toBe(false);
    expect(isChordLine('')).toBe(false);
  });
  it('подсказка тональности: Am F C G → C мажор / Am; одиночный аккорд — роли в тональностях', () => {
    const ks = keysFor(['C', 'G', 'Am', 'F']);
    expect(ks.length).toBe(3);
    expect(['C', 'Am']).toContain(ks[0].label);
    expect(keysFor(['Нет'])).toEqual([]);
    expect(keysFor([])).toEqual([]);
    expect(chordRoles('Am').slice(0, 3)).toEqual([{ key: 'C', roman: 'vi' }, { key: 'G', roman: 'ii' }, { key: 'F', roman: 'iii' }]);
    expect(chordRoles('G')[0]).toEqual({ key: 'C', roman: 'V' });
    expect(chordRoles('F#m7').every((r) => /^(vi|ii|iii)$/.test(r.roman))).toBe(true);
    expect(chordRoles('Bdim')[0].roman).toBe('vii°');
    expect(chordRoles('слово')).toEqual([]);
  });
});

describe('блокнот: поиск и подписи', () => {
  const pages = [
    { id: '1', title: 'Репетиция', blocks: [newBlock('p', 'Взять ' + encodeRef('s', 's1', 'Amazing Grace'))], updatedAt: 3, createdAt: 1 },
    { id: '2', title: '', blocks: [newBlock('p', 'Идеи для вступления')], updatedAt: 5, createdAt: 1 },
  ];
  it('поиск по названию и тексту, без разбора ссылок', () => {
    expect(searchPages(pages, '').length).toBe(2);
    expect(searchPages(pages, 'репет').map((p) => p.id)).toEqual(['1']);
    expect(searchPages(pages, 'amazing').map((p) => p.id)).toEqual(['1']);
    expect(searchPages(pages, 's1')).toEqual([]);
    expect(searchPages(pages, 'zzz')).toEqual([]);
  });
  it('подпись: название, иначе первая строка; превью без разметки; порядок по свежести', () => {
    expect(titleOf(pages[1])).toBe('Идеи для вступления');
    expect(preview(pages[0])).toBe('Взять Amazing Grace');
    expect(preview({ blocks: [newBlock('p', 'я'.repeat(300))] }, 20).length).toBe(20);
    expect(sortPages(pages).map((p) => p.id)).toEqual(['2', '1']);
  });
});

describe('блокнот: шаблоны и команды', () => {
  const tr = (k) => '«' + k + '»';
  it('«Служение» — только в церковном режиме', () => {
    expect(templateIds(false)).toEqual(['blank', 'rehearsal', 'practice']);
    expect(templateIds(true)).toContain('service');
  });
  it('шаблон собирает страницу из строк модуля', () => {
    const p = fromTemplate('service', tr, NOW);
    expect(p.title).toBe('«tpl.service»');
    expect(p.blocks.filter((b) => b.t === 'h').map((b) => b.text)).toEqual(['«sec.greet»', '«sec.praise»', '«sec.word»', '«sec.prayer»', '«sec.songs»']);
    const r = fromTemplate('rehearsal', tr, NOW);
    expect(r.blocks.filter((b) => b.t === 'h').map((b) => b.text)).toEqual(['«sec.warm»', '«sec.songs»', '«sec.review»', '«sec.result»']);
    expect(r.blocks.some((b) => b.t === 'todo')).toBe(true);
    expect(fromTemplate('нет такого', tr, NOW).blocks).toHaveLength(1);
    expect(normalizePage(r)).toEqual(r);
    expect(templateBlocks('practice', tr).length).toBeGreaterThan(3);
    const ids = new Set(r.blocks.map((b) => b.id));
    expect(ids.size).toBe(r.blocks.length); // у блоков разные id
  });
  it('команда «/»: только если вся строка — «/слово»', () => {
    expect(commandQuery('/')).toBe('');
    expect(commandQuery('/Зад')).toBe('зад');
    expect(commandQuery('текст /x')).toBeNull();
    expect(commandQuery('/a b')).toBeNull();
    const t = (k) => ({ 'cmd.h': 'заголовок', 'cmd.h.alias': 'h', 'cmd.li': 'список', 'cmd.li.alias': 'l', 'cmd.todo': 'задача', 'cmd.todo.alias': 't', 'cmd.song': 'песня', 'cmd.song.alias': 's', 'cmd.rec': 'запись', 'cmd.rec.alias': 'r', 'cmd.date': 'дата', 'cmd.date.alias': 'd', 'cmd.tpl': 'шаблон', 'cmd.tpl.alias': 'p' }[k] || '');
    expect(matchCommands('', t).length).toBe(7);
    expect(matchCommands('зад', t)).toEqual(['todo']);
    expect(matchCommands('h', t)).toEqual(['h']);
    expect(matchCommands('з', t)).toEqual(['h', 'todo', 'rec']); // заголовок, задача, запись
  });
});

describe('блокнот: витрина', () => {
  it('демо-страницы нормальны, повторяемы и ссылаются на песни', () => {
    const songs = [{ id: 'sa', title: 'Amazing Grace' }, { id: 'sb', title: 'Blowin’ in the Wind' }];
    ['ru', 'en', 'uz'].forEach((lang) => {
      const d = notebookDemo(NOW, lang, songs);
      expect(d.pages.length).toBeGreaterThanOrEqual(3);
      expect(normalizeNotebook(d).pages.length).toBe(d.pages.length);
      expect(d.pages.some((p) => p.blocks.some((b) => b.text.includes('[[s:sa|')))).toBe(true);
      expect(d.pages.some((p) => doneCount(p).total > 0)).toBe(true);
      expect(d.pages.some((p) => p.blocks.some((b) => findChords(plain(b.text)).length >= 2))).toBe(true);
    });
    expect(notebookDemo(NOW, 'ru', songs)).toEqual(notebookDemo(NOW, 'ru', songs));
    expect(notebookDemo(NOW, 'ru', []).pages.every((p) => p.blocks.every((b) => b.t !== 'li' || b.text))).toBe(true); // без песен нет пустых пунктов
  });
});

import { mergeNotebooks, normalizeNotebook as nn } from '../src/music/notebook.js';
describe('блокнот: слияние устройств', () => {
  const pg = (id, title, at) => ({ id, title, blocks: [{ id: 'b' + id, t: 'p', text: title }], createdAt: 1, updatedAt: at });
  it('новее побеждает, страницы объединяются', () => {
    const m = mergeNotebooks({ pages: [pg('a', 'старая', 10), pg('b', 'только тут', 5)] }, { pages: [pg('a', 'новая', 20), pg('c', 'только там', 7)] });
    expect(m.pages.map((p) => p.id).sort()).toEqual(['a', 'b', 'c']);
    expect(m.pages.find((p) => p.id === 'a').title).toBe('новая');
  });
  it('удаление доходит до другого устройства; правка позже метки возвращает страницу', () => {
    const del = mergeNotebooks({ pages: [], gone: { a: 30 } }, { pages: [pg('a', 'жива', 20)] });
    expect(del.pages).toHaveLength(0); expect(del.gone.a).toBe(30);
    const back = mergeNotebooks({ pages: [], gone: { a: 30 } }, { pages: [pg('a', 'правили позже', 40)] });
    expect(back.pages).toHaveLength(1);
  });
  it('слияние одинаково с обеих сторон', () => {
    const A = { pages: [pg('a', 'x', 10)], gone: { z: 3 } }, B = { pages: [pg('a', 'y', 10), pg('b', 'b', 1)], gone: {} };
    expect(mergeNotebooks(A, B)).toEqual(mergeNotebooks(B, A));
  });
  it('старые данные без gone читаются', () => { expect(nn({ pages: [pg('a', 't', 1)] }).gone).toEqual({}); });
});
