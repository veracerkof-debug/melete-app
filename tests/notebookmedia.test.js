// «Блокнот»: живой сет-лист, блок записи (звук / видео / фото), свой порядок страниц — данные и совместимость
import { describe, it, expect } from 'vitest';
import {
  normalizeBlock, normalizePage, normalizeNotebook, mergeNotebooks, newPage, newBlock, encodeRef, blockText, searchPages,
  normSnap, snapText, ordOf, treeIndex, treeRows, COMMANDS, BLOCK_TYPES,
} from '../src/music/notebook.js';
import { snapOf, setlistBlock, refreshSnap, mediaBlock, mediaId, mediaUses, moveSibling, treeOrder } from '../src/music/notebookmedia.js';
import { toMarkdown, toText } from '../src/music/notebookmd.js';

const SL = { id: 'ev1', title: 'Воскресенье', start: 1765700000000, items: [
  { songId: 's1', title: 'Grace', key: 'G' }, { songId: 's2', title: 'Holy', key: '' },
] };

describe('живой сет-лист', () => {
  it('блок ссылается на сет-лист по id и хранит снимок песен с тональностями', () => {
    const b = setlistBlock(SL);
    expect(b.t).toBe('setlist');
    expect(b.sl).toBe('ev1');
    expect(b.snap).toEqual({ title: 'Воскресенье', start: SL.start, songs: [{ id: 's1', title: 'Grace', key: 'G' }, { id: 's2', title: 'Holy' }] });
    expect(b.text).toBe('Воскресенье: 1. Grace (G) · 2. Holy');
    expect(blockText(b)).toBe(b.text);
  });
  it('обновление снимка: меняется только когда сет-лист поменялся', () => {
    const b = setlistBlock(SL);
    expect(refreshSnap(b, SL)).toBe(false);
    const next = { ...SL, items: [...SL.items, { songId: 's3', title: 'Third', key: 'Am' }] };
    expect(refreshSnap(b, next)).toBe(true);
    expect(b.snap.songs.map((x) => x.id)).toEqual(['s1', 's2', 's3']);
    expect(b.text).toContain('3. Third (Am)');
    expect(refreshSnap(b, null)).toBe(false); // сет-лист удалён — снимок остаётся как был
    expect(b.snap.songs).toHaveLength(3);
    expect(refreshSnap(newBlock('p', 'x'), SL)).toBe(false);
  });
  it('удалённый сет-лист: блок читается из снимка, поиск находит песни', () => {
    const b = setlistBlock(SL);
    const page = normalizePage({ id: 'p1', title: 'План', blocks: [JSON.parse(JSON.stringify(b))], updatedAt: 5 });
    expect(page.blocks[0]).toEqual(b);
    expect(searchPages([page], 'grace').map((p) => p.id)).toEqual(['p1']);
  });
  it('нормализация: без id сет-листа — абзац; снимок чистится, текст по снимку', () => {
    expect(normalizeBlock({ id: 'a', t: 'setlist', text: 'что-то' }).t).toBe('p');
    const x = normalizeBlock({ id: 'a', t: 'setlist', sl: 'ev', snap: { title: 5, start: 'x', songs: [null, { id: 's', title: 'A', key: 'C' }, 7] } });
    expect(x.snap).toEqual({ title: '5', start: 0, songs: [{ id: 's', title: 'A', key: 'C' }] });
    expect(x.text).toBe('5: 1. A (C)');
    expect(normalizeBlock({ id: 'a', t: 'setlist', sl: 'ev' }).snap).toEqual({ title: '', start: 0, songs: [] });
    expect(normSnap(null)).toEqual({ title: '', start: 0, songs: [] });
    expect(snapText(normSnap({ songs: [{ title: 'A' }] }))).toBe('1. A');
    expect(snapOf({ items: [{ id: 'z', title: 'Z' }] }).songs).toEqual([{ id: 'z', title: 'Z' }]);
  });
  it('выгрузка: Markdown и текст — состав по снимку', () => {
    const page = newPage('План', [setlistBlock(SL)], 1);
    const md = toMarkdown(page);
    expect(md).toContain('**Воскресенье**');
    expect(md).toContain('1. Grace · G');
    expect(md).toContain('2. Holy');
    expect(toText(page)).toContain('1. Grace · G');
  });
});

describe('блок записи', () => {
  it('звук, видео, фото: ссылка на запись медиатеки', () => {
    const a = mediaBlock({ id: 'nb1', name: 'Блокнот — 14 дек.webm' }, 'audio');
    expect(a.t).toBe('media');
    expect(a.mk).toBe('audio');
    expect(a.text).toBe(encodeRef('r', 'nb1', 'Блокнот — 14 дек'));
    expect(mediaId(a)).toBe('nb1');
    expect(mediaBlock({ id: 'v', name: 'v.mp4' }, 'video').mk).toBe('video');
    expect(mediaBlock({ id: 'f', name: 'f.jpg' }, 'photo').mk).toBe('photo');
    expect(mediaId(newBlock('p', encodeRef('r', 'x', 'y')))).toBe('');
  });
  it('нормализация: без ссылки на запись — абзац с прежним текстом; неизвестный вид — звук', () => {
    expect(normalizeBlock({ id: 'a', t: 'media', text: 'просто текст', mk: 'photo' })).toEqual({ id: 'a', t: 'p', text: 'просто текст' });
    expect(normalizeBlock({ id: 'a', t: 'media', text: encodeRef('s', 'song', 'Песня') }).t).toBe('p'); // ссылка на песню — не запись
    expect(normalizeBlock({ id: 'a', t: 'media', text: encodeRef('r', 'r1', 'Дубль'), mk: 'zzz' }).mk).toBe('audio');
  });
  it('сколько раз запись упоминается — чтобы не удалить файл, нужный другой заметке', () => {
    const m = mediaBlock({ id: 'r1', name: 'Дубль' });
    const pages = [
      newPage('a', [m, newBlock('p', 'см. ' + encodeRef('r', 'r1', 'Дубль'))], 1),
      newPage('b', [mediaBlock({ id: 'r2', name: 'Другой' })], 1),
    ];
    expect(mediaUses(pages, 'r1')).toBe(2);
    expect(mediaUses(pages, 'r1', m.id)).toBe(1);
    expect(mediaUses(pages, 'r3')).toBe(0);
  });
  it('выгрузка: запись — по названию', () => {
    const page = newPage('a', [mediaBlock({ id: 'r1', name: 'Дубль.webm' }, 'audio')], 1);
    expect(toMarkdown(page)).toContain('Дубль'); // запись — по названию (как прежние ссылки [[r:…]])
    expect(toText(page)).toContain('Дубль');
  });
  it('команды «/» знают сет-лист, звук и камеру', () => {
    expect(COMMANDS).toEqual(expect.arrayContaining(['setlist', 'voice', 'camera']));
    expect(BLOCK_TYPES).toEqual(expect.arrayContaining(['setlist', 'media']));
  });
});

describe('совместимость', () => {
  it('прежние блоки и страницы читаются без изменений, повторная нормализация ничего не меняет', () => {
    const old = { pages: [{ id: 'p', title: 'Старая', createdAt: 1, updatedAt: 2, blocks: [
      { id: 'a', t: 'p', text: 'текст' }, { id: 'b', t: 'link', text: encodeRef('r', 'rec', 'Запись') },
      { id: 'c', t: 'ol', text: encodeRef('s', 's1', 'Grace') + ' · G' }, // прежняя «копия» сет-листа — нумерованный список
    ] }] };
    const n = normalizeNotebook(old);
    expect(n.pages[0].blocks.map((b) => b.t)).toEqual(['p', 'link', 'ol']);
    expect(n.pages[0].ord).toBeUndefined();
    expect(normalizeNotebook(JSON.parse(JSON.stringify(n)))).toEqual(n);
  });
  it('прежняя версия без новых типов видит абзац с понятным текстом', () => {
    const sl = setlistBlock(SL), m = mediaBlock({ id: 'r1', name: 'Фото' }, 'photo');
    // так блок увидит версия, где типа нет: тип неизвестен → абзац, текст — как есть
    const asOld = (b) => ({ t: 'p', text: b.text });
    expect(asOld(sl).text).toContain('Grace (G)');
    expect(asOld(m).text).toBe(encodeRef('r', 'r1', 'Фото'));
  });
  it('слияние устройств сохраняет новые поля (сет-лист, запись, порядок)', () => {
    const a = { pages: [{ id: 'p', title: 'x', createdAt: 1, updatedAt: 5, ord: 3, blocks: [setlistBlock(SL), mediaBlock({ id: 'r1', name: 'Д' }, 'video')] }] };
    const b = { pages: [{ id: 'p', title: 'старое', createdAt: 1, updatedAt: 2, blocks: [{ id: 'z', t: 'p', text: '' }] }] };
    const m = mergeNotebooks(a, b);
    expect(m.pages[0].ord).toBe(3);
    expect(m.pages[0].blocks.map((x) => x.t)).toEqual(['setlist', 'media']);
    expect(m.pages[0].blocks[0].snap.songs).toHaveLength(2);
    expect(m.pages[0].blocks[1].mk).toBe('video');
  });
});

describe('свой порядок страниц', () => {
  const nb = () => normalizeNotebook({ pages: [
    { id: 'a', title: 'A', createdAt: 1, updatedAt: 9 },
    { id: 'b', title: 'B', createdAt: 2, updatedAt: 8 },
    { id: 'c', title: 'C', createdAt: 3, updatedAt: 7 },
    { id: 'k1', title: 'K1', parent: 'a', createdAt: 4, updatedAt: 6 },
    { id: 'k2', title: 'K2', parent: 'a', createdAt: 5, updatedAt: 5 },
    { id: 'pin', title: 'P', pinned: true, createdAt: 6, updatedAt: 4 },
  ] });
  it('без ord — по времени создания; ord задаёт место', () => {
    const n = nb();
    expect(ordOf(n.pages.find((p) => p.id === 'b'))).toBe(2);
    expect(treeIndex(n.pages).roots.map((p) => p.id)).toEqual(['a', 'b', 'c', 'pin']);
    expect(treeOrder(n.pages).map((p) => p.id)).toEqual(['pin', 'a', 'k1', 'k2', 'b', 'c']);
    n.pages.find((p) => p.id === 'c').ord = 0;
    expect(treeIndex(n.pages).roots.map((p) => p.id)).toEqual(['c', 'a', 'b', 'pin']);
  });
  it('выше / ниже среди соседей того же родителя; края и закреплённые не сдвигаются', () => {
    const n = nb();
    expect(moveSibling(n, 'b', -1, 100)).toBe(true);
    expect(treeOrder(n.pages).map((p) => p.id)).toEqual(['pin', 'b', 'a', 'k1', 'k2', 'c']);
    const b = n.pages.find((p) => p.id === 'b');
    expect(b.updatedAt).toBe(100);
    expect(moveSibling(n, 'b', -1, 101)).toBe(false); // уже первая среди обычных
    expect(moveSibling(n, 'pin', 1, 101)).toBe(false); // закреплённая одна в своей группе
    expect(moveSibling(n, 'k2', -1, 102)).toBe(true);
    expect(treeRows(n.pages, new Set(['a'])).map((r) => r.p.id)).toEqual(['pin', 'b', 'a', 'k2', 'k1', 'c']);
    expect(moveSibling(n, 'k1', 1, 103)).toBe(false);
    expect(moveSibling(n, 'нет', 1)).toBe(false);
  });
  it('равные места — сдвиг на полшага; порядок переживает сохранение и слияние', () => {
    const n = normalizeNotebook({ pages: [
      { id: 'x', title: 'X', createdAt: 1, updatedAt: 1, ord: 5 },
      { id: 'y', title: 'Y', createdAt: 2, updatedAt: 1, ord: 5 },
    ] });
    expect(moveSibling(n, 'y', -1, 10)).toBe(true);
    expect(treeIndex(n.pages).roots.map((p) => p.id)).toEqual(['y', 'x']);
    const again = mergeNotebooks(JSON.parse(JSON.stringify(n)), { pages: [] });
    expect(treeIndex(again.pages).roots.map((p) => p.id)).toEqual(['y', 'x']);
  });
});
