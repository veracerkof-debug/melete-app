// «Блокнот»: чистая логика (src/music/notebook.js) — данные, ссылки, даты, аккорды, шаблоны, команды; посев витрины
import { describe, it, expect } from 'vitest';
import {
  newBlock, newPage, normalizePage, normalizeNotebook, encodeRef, plain, refMap, toEdit, fromEdit, parseDates, findChords, isChord, isChordLine,
  keysFor, chordRoles, segments, searchPages, preview, titleOf, doneCount, fromTemplate, templateBlocks, templateIds, commandQuery, matchCommands, openedRef, sortPages, LIMITS, COMMANDS,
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
    const big = normalizePage({ id: 'z', title: 'я'.repeat(500), blocks: Array.from({ length: LIMITS.blocks + 100 }, (_, i) => ({ id: 'k' + i, text: 'ы'.repeat(20000) })) });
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
    expect(templateIds(false)).toEqual(['blank', 'rehearsal', 'practice', 'lesson', 'songnote']);
    expect(templateIds(true)).toContain('service');
    expect(templateIds(false)).not.toContain('setlist');
    expect(templateIds(false, true)).toContain('setlist'); // сет-лист — когда в календаре есть событие с песнями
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
    expect(matchCommands('', t).length).toBe(COMMANDS.length);
    expect(matchCommands('зад', t)).toEqual(['todo']);
    expect(matchCommands('h', t)).toEqual(['h', 'h2', 'h3', 'hr']);
    expect(matchCommands('з', t)).toEqual(['h', 'todo', 'rec']); // заголовок, задача, запись (остальные команды без слов в этой заглушке)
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

/* ---------- версия 2: дерево страниц, блоки, оформление, Markdown, слияние ---------- */

import {
  normalizeBlock, fixDepth, subtreeEnd, hiddenIds, olNumbers, moveBlock, blockText, treeIndex, childrenOf, ancestors, descendantIds, canMove, movePage, treeRows,
  removeTree, duplicateTree, backlinks, refsOf, fuzzy, quickSearch, findInPage, setlistPage, mdShortcut, lineOf, cloneBlock,
} from '../src/music/notebook.js';
import { parseInline, stripMarks, toggleMark, markState, setLink, hasMarks } from '../src/music/notebookfmt.js';
import { toMarkdown, fromMarkdown, toText, mdInline } from '../src/music/notebookmd.js';

const mk = (id, title, parent, extra = {}) => ({ id, title, blocks: [{ id: 'b' + id, t: 'p', text: title + ' текст' }], createdAt: extra.c || 1, updatedAt: extra.u || 1, ...(parent ? { parent } : {}), ...extra.rest });

describe('блокнот: блоки версии 2', () => {
  it('новые типы блоков, уровни, глубина и таблица нормализуются; старые данные читаются без потерь', () => {
    const b = normalizeBlock({ id: 'a', t: 'h', lv: 9, text: 'Т' });
    expect(b.lv).toBe(3);
    expect(normalizeBlock({ id: 'a', t: 'h', text: 'Т' }).lv).toBeUndefined();
    expect(normalizeBlock({ id: 'a', t: 'p', text: 'x', d: 99 }).d).toBe(LIMITS.depth);
    expect(normalizeBlock({ id: 'a', t: 'toggle', text: 'x' }).open).toBeUndefined();
    const t = normalizeBlock({ id: 't', t: 'table', rows: [['a', 'b'], ['c']] });
    expect(t.rows).toEqual([['a', 'b'], ['c', '']]); // прямоугольная
    expect(normalizeBlock({ id: 't', t: 'table' }).rows.length).toBe(3);
    expect(normalizeBlock({ id: 'l', t: 'link', text: 'не ссылка' }).t).toBe('p'); // карточка-ссылка только с настоящей ссылкой
    expect(normalizeBlock({ id: 'l', t: 'link', text: '[[s:1|Круг]]' }).t).toBe('link');
    const old = { id: 'x', title: 'Старая', blocks: [{ id: 'a', t: 'h', text: 'Заг' }, { id: 'b', t: 'todo', text: 'Дело', done: true }], createdAt: 5, updatedAt: 6 };
    expect(normalizePage(old).blocks.map((x) => x.text)).toEqual(['Заг', 'Дело']);
    expect(normalizePage(old).parent).toBeUndefined();
    expect(normalizePage(normalizePage(old))).toEqual(normalizePage(old));
  });
  it('глубина: не глубже предыдущего блока + 1; дети toggle скрываются свёрнутым; нумерация сбрасывается', () => {
    const bl = [newBlock('p', 'a'), newBlock('ol', '1', { d: 3 }), newBlock('ol', '2', { d: 1 }), newBlock('ol', '3', { d: 1 }), newBlock('p', 'x'), newBlock('ol', 'y'), newBlock('ol', 'z')];
    fixDepth(bl);
    expect(bl.map((b) => b.d || 0)).toEqual([0, 1, 1, 1, 0, 0, 0]);
    expect([...olNumbers(bl).values()]).toEqual([1, 2, 3, 1, 2]);
    const tg = [newBlock('toggle', 'T', { open: false }), newBlock('p', 'child', { d: 1 }), newBlock('p', 'grand', { d: 2 }), newBlock('p', 'next')];
    expect(subtreeEnd(tg, 0)).toBe(3);
    expect([...hiddenIds(tg)].length).toBe(2);
    tg[0].open = true;
    expect(hiddenIds(tg).size).toBe(0);
  });
  it('перенос блока вместе с детьми', () => {
    const bl = fixDepth([newBlock('p', 'A'), newBlock('toggle', 'B'), newBlock('p', 'b1', { d: 1 }), newBlock('p', 'C')]);
    expect(moveBlock(bl, 1, -1)).toBe(0);
    expect(bl.map((b) => b.text)).toEqual(['B', 'b1', 'A', 'C']);
    expect(moveBlock(bl, 0, 1)).toBe(1);
    expect(bl.map((b) => b.text)).toEqual(['A', 'B', 'b1', 'C']);
    expect(moveBlock(bl, 0, -1)).toBe(-1);
    expect(moveBlock(bl, 3, 1)).toBe(-1);
  });
  it('таблица в тексте поиска; копия блока получает новый id', () => {
    const t = newBlock('table', '', { rows: [['Тема', 'Темп'], ['Круг', '90']] });
    expect(blockText(t)).toContain('Круг');
    expect(cloneBlock(t).id).not.toBe(t.id);
    expect(cloneBlock(t).rows).toEqual(t.rows);
  });
  it('быстрый набор: «# », «- », «1. », «[] », «> », три апострофа', () => {
    expect(mdShortcut('## ')).toEqual({ t: 'h', lv: 2 });
    expect(mdShortcut('- ')).toEqual({ t: 'li' });
    expect(mdShortcut('12. ')).toEqual({ t: 'ol' });
    expect(mdShortcut('[] ')).toEqual({ t: 'todo' });
    expect(mdShortcut('> ')).toEqual({ t: 'quote' });
    expect(mdShortcut('```')).toEqual({ t: 'code' });
    expect(mdShortcut('#### ')).toBeNull();
    expect(mdShortcut('- текст')).toBeNull();
  });
});

describe('блокнот: дерево страниц', () => {
  const pages = [mk('a', 'Корень', null, { c: 1 }), mk('b', 'Дочерняя', 'a', { c: 2 }), mk('c', 'Внучка', 'b', { c: 3 }), mk('d', 'Вторая дочерняя', 'a', { c: 4 }), mk('e', 'Другая', null, { c: 5 })];
  it('дети по порядку создания, крошки от корня, потомки', () => {
    expect(childrenOf(pages, 'a').map((p) => p.id)).toEqual(['b', 'd']);
    expect(treeIndex(pages).roots.map((p) => p.id)).toEqual(['a', 'e']);
    expect(ancestors(pages, 'c').map((p) => p.id)).toEqual(['a', 'b']);
    expect(ancestors(pages, 'a')).toEqual([]);
    expect(descendantIds(pages, 'a').sort()).toEqual(['b', 'c', 'd']);
  });
  it('страница без найденного родителя — корневая, а родитель в данных не стирается', () => {
    const lone = [mk('x', 'Сирота', 'нет')];
    expect(treeIndex(lone).roots.map((p) => p.id)).toEqual(['x']);
    expect(ancestors(lone, 'x')).toEqual([]);
    expect(normalizeNotebook({ pages: lone }).pages[0].parent).toBe('нет');
  });
  it('цикл разрывается одинаково с любой стороны; сам себе родитель — нет', () => {
    const n1 = normalizeNotebook({ pages: [mk('p', 'p', 'q'), mk('q', 'q', 'p')] }), n2 = normalizeNotebook({ pages: [mk('q', 'q', 'p'), mk('p', 'p', 'q')] });
    expect(n1).toEqual(n2);
    expect(n1.pages.filter((p) => p.parent).length).toBe(1);
    expect(normalizePage(mk('s', 's', 's')).parent).toBeUndefined();
  });
  it('перенос: не в себя и не в потомка; в корень можно; время правки обновляется', () => {
    const nb = { pages: JSON.parse(JSON.stringify(pages)), gone: {} };
    expect(canMove(nb.pages, 'a', 'c')).toBe(false);
    expect(canMove(nb.pages, 'a', 'a')).toBe(false);
    expect(canMove(nb.pages, 'c', 'e')).toBe(true);
    expect(movePage(nb, 'a', 'c', 50)).toBe(false);
    expect(movePage(nb, 'c', 'e', 50)).toBe(true);
    expect(nb.pages.find((p) => p.id === 'c')).toMatchObject({ parent: 'e', updatedAt: 50 });
    expect(movePage(nb, 'c', null, 60)).toBe(true);
    expect(nb.pages.find((p) => p.id === 'c').parent).toBeUndefined();
    expect(movePage(nb, 'c', null, 70)).toBe(false); // уже в корне
  });
  it('строки дерева: раскрытые ветки, значки «есть дети»', () => {
    const rows = treeRows(pages, new Set(['a']));
    expect(rows.map((r) => r.p.id + ':' + r.depth + (r.kids ? '+' : ''))).toEqual(['a:0+', 'b:1+', 'd:1', 'e:0']);
    expect(treeRows(pages, new Set(['a', 'b'])).map((r) => r.p.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
  it('закреплённые корневые — первыми в дереве и в списке', () => {
    const p2 = [mk('a', 'А', null, { c: 1 }), mk('z', 'Я', null, { c: 2, rest: { pinned: true } })];
    expect(treeRows(p2, new Set()).map((r) => r.p.id)).toEqual(['z', 'a']);
    expect(sortPages(normalizeNotebook({ pages: p2 }).pages).map((p) => p.id)[0]).toBe('z');
    expect(normalizePage({ ...mk('f', 'f'), fav: true }).pinned).toBe(true); // старое «избранное» читается как закрепление
  });
  it('удаление страницы с подстраницами ставит метку каждой; слияние это сохраняет', () => {
    const nb = { pages: JSON.parse(JSON.stringify(pages)), gone: {} };
    expect(removeTree(nb, 'b', 99)).toBe(2);
    expect(nb.pages.map((p) => p.id).sort()).toEqual(['a', 'd', 'e']);
    expect(nb.gone).toEqual({ b: 99, c: 99 });
    const other = { pages: pages.map((p) => ({ ...p })), gone: {} };
    const m = mergeNotebooks(nb, other);
    expect(m.pages.map((p) => p.id).sort()).toEqual(['a', 'd', 'e']);
    expect(mergeNotebooks(other, nb)).toEqual(m);
    expect(removeTree(nb, 'нет', 1)).toBe(0);
  });
  it('копия страницы — вместе с подстраницами, с новыми id и порядком; лимит страниц', () => {
    const nb = { pages: JSON.parse(JSON.stringify(pages)), gone: {} };
    const copy = duplicateTree(nb, 'a', { suffix: '(копия)', now: 100 });
    expect(copy.title).toBe('Корень (копия)');
    expect(nb.pages.length).toBe(pages.length + 4);
    expect(descendantIds(nb.pages, copy.id).length).toBe(3);
    expect(new Set(nb.pages.map((p) => p.id)).size).toBe(nb.pages.length);
    expect(new Set(nb.pages.flatMap((p) => p.blocks.map((b) => b.id))).size).toBe(nb.pages.length); // у всех блоков свои id
    expect(duplicateTree({ pages: Array.from({ length: LIMITS.pages }, (_, i) => mk('p' + i, 'p')), gone: {} }, 'p0')).toBeNull();
  });
});

describe('блокнот: ссылки на страницы и обратные ссылки', () => {
  it('ссылка на страницу кодируется, разбирается и читается как «page»', () => {
    const tok = encodeRef('p', 'n1', 'Репетиция [в пятницу]');
    expect(tok).toBe('[[p:n1|Репетиция в пятницу]]');
    expect(plain('см. ' + tok)).toBe('см. Репетиция в пятницу');
    expect(refsOf('a ' + tok + ' ' + encodeRef('s', 's1', 'Песня'))).toEqual([{ kind: 'p', id: 'n1', title: 'Репетиция в пятницу' }, { kind: 's', id: 's1', title: 'Песня' }]);
    const segs = segments(tok + ' и ' + encodeRef('r', 'r1', 'Дубль'));
    expect(segs.map((s) => s.k)).toEqual(['page', 'text', 'rec']);
    expect(fromEdit(toEdit(tok), refMap(tok))).toBe(tok);
  });
  it('обратные ссылки: кто упоминает страницу (себя — нет), свежие первыми', () => {
    const a = mk('a', 'А', null, { u: 5 }), b = { ...mk('b', 'Б', null, { u: 9 }), blocks: [newBlock('p', 'см. ' + encodeRef('p', 'a', 'А'))] };
    const c = { ...mk('c', 'В', null, { u: 7 }), blocks: [newBlock('li', encodeRef('p', 'a', 'А')), newBlock('p', encodeRef('p', 'a', 'А'))] };
    const self = { ...a, blocks: [newBlock('p', encodeRef('p', 'a', 'А'))] };
    const bl = backlinks([self, b, c], 'a');
    expect(bl.map((x) => x.page.id)).toEqual(['b', 'c']);
    expect(backlinks([a, b], 'b')).toEqual([]);
  });
});

describe('блокнот: быстрый переключатель и поиск', () => {
  const pages = [mk('1', 'Репетиция в пятницу', null, { u: 5 }), mk('2', 'План урока', null, { u: 9 }), { ...mk('3', 'Идеи', null, { u: 7 }), blocks: [newBlock('p', 'Новый припев в миноре, медленно')] }];
  it('нечёткое совпадение: подстрока выше разрозненных букв; позиции для подсветки', () => {
    expect(fuzzy('реп', 'Репетиция').idx).toEqual([0, 1, 2]);
    expect(fuzzy('рпц', 'Репетиция')).not.toBeNull();
    expect(fuzzy('рпц', 'Репетиция').score).toBeLessThan(fuzzy('реп', 'Репетиция').score);
    expect(fuzzy('яяя', 'Репетиция')).toBeNull();
    expect(fuzzy('', 'x')).toBeNull();
    expect(fuzzy('рц', 'Репетиция в пятницу и ещё очень длинное название страницы без рц рядом'.slice(0, 5))).toBeNull(); // далеко разбросанные буквы — не совпадение
  });
  it('поиск по названию и тексту: название выше, у текста — отрывок с местом совпадения', () => {
    const r = quickSearch(pages, 'реп');
    expect(r[0].page.id).toBe('1');
    expect(r[0].hits).toEqual([0, 1, 2]);
    const t = quickSearch(pages, 'припев');
    expect(t.map((x) => x.page.id)).toEqual(['3']);
    expect(t[0].snippet.slice(t[0].sHit[0], t[0].sHit[1]).toLowerCase()).toBe('припев');
    expect(quickSearch(pages, '  ')).toEqual([]);
    expect(quickSearch(pages, 'нет такого слова')).toEqual([]);
  });
  it('поиск на странице: номера блоков, где есть запрос (в том числе в таблице)', () => {
    const p = { blocks: [newBlock('p', 'Куплет'), newBlock('table', '', { rows: [['Припев', '1']] }), newBlock('p', 'ещё припев')] };
    expect(findInPage(p, 'припев')).toEqual([1, 2]);
    expect(findInPage(p, '')).toEqual([]);
  });
});

describe('блокнот: оформление текста', () => {
  it('разбор: жирный, курсив, подчёркнутый, зачёркнутый, выделение с цветом, ссылка на сайт, вложенность', () => {
    const r = parseInline('a **b** _c_ ++d++ ~~e~~ ==f== ==g:h== [сайт](https://a.b/c) **_x_**');
    expect(r.map((x) => x.t).join('')).toBe('a b c d e f h сайт x');
    expect(r.find((x) => x.t === 'b').b).toBe(true);
    expect(r.find((x) => x.t === 'c').i).toBe(true);
    expect(r.find((x) => x.t === 'd').u).toBe(true);
    expect(r.find((x) => x.t === 'e').s).toBe(true);
    expect(r.find((x) => x.t === 'f').h).toBe('y');
    expect(r.find((x) => x.t === 'h').h).toBe('g');
    expect(r.find((x) => x.t === 'сайт').href).toBe('https://a.b/c');
    expect(r.find((x) => x.t === 'x')).toMatchObject({ b: true, i: true });
  });
  it('старый текст не теряется: непарные маркеры, математика, snake_case, звёздочки с пробелами', () => {
    ['2 * 3 * 4', 'snake_case_name', 'цена 5** рублей', 'a ~~ b', 'один_', '_', '**', 'x == y', 'а ++ б', 'http://a.b/c и http://d.e/f'].forEach((s) => expect(stripMarks(s), s).toBe(s));
    expect(hasMarks('2 * 3 * 4')).toBe(false);
    expect(stripMarks('**жирный** и обычный')).toBe('жирный и обычный');
    expect(stripMarks('[ссылка](javascript:alert(1))')).toBe('[ссылка](javascript:alert(1))'); // только http(s)
  });
  it('ссылки на песни внутри оформления остаются целыми', () => {
    const tok = encodeRef('s', 'id', 'Звёзды *и* _луна_');
    const r = parseInline('**' + tok + '** тут');
    expect(r[0].t).toBe(tok);
    expect(r[0].b).toBe(true);
    expect(parseInline(tok + ' ' + tok).map((x) => x.t).join('')).toBe(tok + ' ' + tok);
  });
  it('кнопка оформления: включить, выключить (внутри и снаружи выделения), пробелы по краям — снаружи, смена цвета', () => {
    let r = toggleMark('hello world', 6, 11, 'b');
    expect(r).toEqual({ value: 'hello **world**', s: 8, e: 13 });
    expect(markState(r.value, r.s, r.e, 'b')).toBe('out');
    r = toggleMark(r.value, r.s, r.e, 'b');
    expect(r.value).toBe('hello world');
    expect(toggleMark('hello world', 5, 11, 'i').value).toBe('hello _world_');
    expect(toggleMark('x **y** z', 2, 7, 'b').value).toBe('x y z'); // выделено вместе с маркерами
    expect(toggleMark('abc', 1, 1, 'b').value).toBe('abc'); // нет выделения
    expect(toggleMark('abc  ', 3, 5, 'b').value).toBe('abc  '); // одни пробелы
    const c = toggleMark('слово', 0, 5, 'hg');
    expect(c.value).toBe('==g:слово==');
    expect(toggleMark(c.value, 0, c.value.length, 'hr').value).toBe('==r:слово==');
    expect(parseInline(c.value)[0].h).toBe('g');
  });
  it('ссылка на сайт: обёртка, добавление https, снятие, мусорный адрес — отказ', () => {
    expect(setLink('смотри тут', 7, 10, 'a.b/c').value).toBe('смотри [тут](https://a.b/c)');
    const v = setLink('смотри тут', 7, 10, 'https://a.b').value;
    expect(parseInline(v).find((x) => x.href).href).toBe('https://a.b');
    expect(setLink(v, 7, v.length, '').value).toBe('смотри тут');
    expect(setLink('a b', 0, 1, 'x y z')).toBeNull();
  });
  it('аккорды в оформленной строке: строка решается целиком, без маркеров', () => {
    expect(lineOf('**Am** F C G')).toBe(true);
    expect(lineOf('Я **Am** счастлив')).toBe(false);
  });
});

describe('блокнот: Markdown и текст', () => {
  const page = () => ({ id: 'p', title: 'Репетиция', blocks: [
    newBlock('h', 'Разогрев'), newBlock('p', 'Взять **каподастр** и _тюнер_, ++важно++, ~~не~~, ==ярко=='),
    newBlock('h', 'Песни', { lv: 2 }), newBlock('li', 'Круг'), newBlock('li', 'вложенный', { d: 1 }), newBlock('ol', 'раз'), newBlock('ol', 'два'),
    newBlock('todo', 'Выучить мост', { done: true }), newBlock('todo', 'Купить струны'), newBlock('quote', 'Играть тише'), newBlock('callout', 'Важно: ключ'),
    newBlock('hr'), newBlock('code', 'npm test\nнет'), newBlock('chords', 'Am F C G'),
    newBlock('table', '', { rows: [['Тема', 'Темп'], ['Круг', '90']] }), newBlock('p', 'Сайт [тут](https://a.b/c)'),
  ], createdAt: 1, updatedAt: 1 });
  it('страница → Markdown → страница: типы, текст, уровни, глубина, таблица, задачи сохраняются', () => {
    const p = page(), md = toMarkdown(p);
    expect(md.startsWith('# Репетиция\n')).toBe(true);
    expect(md).toContain('**каподастр**');
    expect(md).toContain('- [x] Выучить мост');
    expect(md).toContain('| Тема | Темп |');
    expect(md).toContain('```chords');
    const back = fromMarkdown(md);
    expect(back.title).toBe('Репетиция');
    expect(back.blocks.map((b) => b.t)).toEqual(p.blocks.map((b) => b.t));
    expect(back.blocks.map((b) => blockText(b))).toEqual(p.blocks.map((b) => blockText(b)));
    expect(back.blocks[0].lv).toBeUndefined(); // заголовок 1 → «##» → снова уровень 1
    expect(back.blocks[2].lv).toBe(2);
    expect(back.blocks[4].d).toBe(1);
    expect(back.blocks[7].done).toBe(true);
    expect(back.blocks[14].rows).toEqual([['Тема', 'Темп'], ['Круг', '90']]);
    expect(back.blocks[1].text).toBe(p.blocks[1].text); // оформление вернулось в свой вид
    expect(normalizePage({ id: 'n', title: back.title, blocks: back.blocks, updatedAt: 1 }).blocks.length).toBe(p.blocks.length);
  });
  it('вставка чужого Markdown: заголовки, списки, задачи, цитаты, код, таблица; без заголовка страницы уровни не сдвигаются', () => {
    const r = fromMarkdown('## Куплет\n* раз\n* два\n  * вложено\n1) первый\n- [ ] дело\n> цитата\n> [!TIP] совет\n---\n```\nкод\n```\n| a | b |\n|---|---|\n| 1 | 2 |\nпросто *курсив* и __жирный__ и <u>под</u>');
    expect(r.title).toBe('');
    expect(r.blocks.map((b) => b.t)).toEqual(['h', 'li', 'li', 'li', 'ol', 'todo', 'quote', 'callout', 'hr', 'code', 'table', 'p']);
    expect(r.blocks[0].lv).toBe(2);
    expect(r.blocks[3].d).toBe(1);
    expect(r.blocks[9].text).toBe('код');
    expect(r.blocks[10].rows).toEqual([['a', 'b'], ['1', '2']]);
    expect(r.blocks[11].text).toBe('просто _курсив_ и **жирный** и ++под++');
    expect(fromMarkdown('# Один\n## Два').blocks[0].lv).toBeUndefined(); // «##» при единственном «#» — заголовок страницы, «Два» — уровень 1
    expect(fromMarkdown('# Один\n# Ещё').title).toBe('');
    expect(fromMarkdown('').blocks).toEqual([]);
    expect(fromMarkdown('x'.repeat(10) + '\n'.repeat(3)).blocks.length).toBe(1);
  });
  it('[[Название]] при вставке становится ссылкой на страницу, если такая есть', () => {
    const r = fromMarkdown('см. [[Идеи]] и [[Нет]]', { resolve: (n) => (n === 'Идеи' ? encodeRef('p', 'n7', 'Идеи') : '') });
    expect(r.blocks[0].text).toBe('см. [[p:n7|Идеи]] и [[Нет]]');
  });
  it('экспорт в текст: без разметки, списки и задачи читаются, ссылки — названиями', () => {
    const t = toText(page());
    expect(t.startsWith('Репетиция\n')).toBe(true);
    expect(t).toContain('• Круг');
    expect(t).toContain('[x] Выучить мост');
    expect(t).toContain('Взять каподастр и тюнер, важно, не, ярко');
    expect(t).not.toContain('**');
    expect(toText({ title: '', blocks: [newBlock('li', encodeRef('s', 'a', 'Grace'))] })).toBe('• Grace\n');
    expect(mdInline('*а* **б**')).toBe('_а_ **б**');
  });
  it('блок «подстраницы» в Markdown — список ссылок', () => {
    const pg = { id: 'p', title: 'Папа', blocks: [newBlock('sub')], createdAt: 1, updatedAt: 1 };
    expect(toMarkdown(pg, { pages: [pg, mk('k', 'Сын', 'p')] })).toContain('- [[Сын]]');
  });
});

describe('блокнот: слияние устройств, версия 2', () => {
  const base = (id, extra, at) => ({ id, title: id, blocks: [{ id: 'b' + id, t: 'p', text: id }], createdAt: 1, updatedAt: at, ...extra });
  it('родитель, значок и закрепление идут вместе со страницей — побеждает более новая правка', () => {
    const m = mergeNotebooks({ pages: [base('a', { parent: 'r', icon: '🎸' }, 10)] }, { pages: [base('a', { pinned: true }, 20), base('r', {}, 1)] });
    const a = m.pages.find((p) => p.id === 'a');
    expect(a.pinned).toBe(true);
    expect(a.parent).toBeUndefined();
    expect(a.icon).toBeUndefined();
  });
  it('перенос на одном устройстве и правка на другом: слияние одинаково с обеих сторон', () => {
    const A = { pages: [base('a', { parent: 'r' }, 30), base('r', {}, 1)], gone: {} }, B = { pages: [base('a', {}, 20), base('r', {}, 1), base('n', { parent: 'a' }, 25)], gone: {} };
    const x = mergeNotebooks(A, B), y = mergeNotebooks(B, A);
    expect(x).toEqual(y);
    expect(x.pages.find((p) => p.id === 'a').parent).toBe('r');
    expect(x.pages.find((p) => p.id === 'n').parent).toBe('a');
  });
  it('встречные переносы, замкнувшиеся в цикл, разрываются одинаково', () => {
    const A = { pages: [base('a', { parent: 'b' }, 10), base('b', {}, 5)] }, B = { pages: [base('a', {}, 5), base('b', { parent: 'a' }, 10)] };
    const x = mergeNotebooks(A, B), y = mergeNotebooks(B, A);
    expect(x).toEqual(y);
    expect(x.pages.filter((p) => p.parent).length).toBe(1);
  });
  it('удалена вся ветка на одном устройстве, на другом правили подстраницу позже: страница возвращается корневой', () => {
    const A = { pages: [], gone: { a: 30, b: 30 } }, B = { pages: [base('b', { parent: 'a' }, 40)] };
    const m = mergeNotebooks(A, B);
    expect(m.pages.map((p) => p.id)).toEqual(['b']);
    expect(treeIndex(m.pages).roots.map((p) => p.id)).toEqual(['b']);
    expect(mergeNotebooks(B, A)).toEqual(m);
  });
  it('метки удаления подстраниц не теряются при обрезке', () => {
    const gone = Object.fromEntries(Array.from({ length: 900 }, (_, i) => ['g' + i, 1000 + i]));
    expect(Object.keys(normalizeNotebook({ pages: [], gone }).gone).length).toBe(900);
  });
});

describe('блокнот: сет-лист из события', () => {
  it('страница из песен события: нумерованные строки со ссылками, тональностью и темпом', () => {
    const tr = (k) => '«' + k + '»';
    const p = setlistPage({ title: 'Воскресенье' }, [{ id: 's1', title: 'Круг', key: 'Am', bpm: 90 }, { id: 's2', title: 'Река' }], tr, 'вс, 13 декабря', NOW);
    expect(p.title).toBe('Воскресенье');
    const ol = p.blocks.filter((b) => b.t === 'ol');
    expect(ol.map((b) => b.text)).toEqual(['[[s:s1|Круг]] · Am · 90', '[[s:s2|Река]]']);
    expect(setlistPage({ title: '' }, [], tr, '', NOW).title).toBe('«tpl.setlist»');
    expect(normalizePage(p)).toEqual(p);
  });
});

describe('блокнот: большая страница', () => {
  it('2000 блоков нормализуются и ищутся быстро (без потери текста)', () => {
    const blocks = Array.from({ length: 2000 }, (_, i) => ({ id: 'k' + i, t: i % 7 === 0 ? 'h' : 'p', text: 'строка ' + i + ' **жирная**', d: i % 5 === 0 ? 1 : 0 }));
    const t0 = performance.now();
    const p = normalizePage({ id: 'big', title: 'Большая', blocks, updatedAt: 1 });
    const hit = findInPage(p, 'строка 1999');
    expect(p.blocks.length).toBe(2000);
    expect(hit).toEqual([1999]);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});
