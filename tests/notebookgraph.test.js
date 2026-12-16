// «Блокнот»: ссылки [[…]] (разбор, привязка по названию, переименование), обратные ссылки и граф связей (модель и раскладка без DOM)
import { describe, it, expect } from 'vitest';
import {
  newBlock, normalizePage, normalizeBlock, mergeNotebooks, encodeRef, plain, toEdit, refMap, editView, fromEdit, linksIn, refsOf, segments, titleResolver,
  renameRefs, backlinks, normTitle, snippetOf, COMMANDS,
} from '../src/music/notebook.js';
import { parseInline, stripMarks } from '../src/music/notebookfmt.js';
import { graphModel, neighborsOf, createLayout, tick, run, settled, reheat, bounds, hitNode, MAX_TICKS } from '../src/music/notebookgraph.js';

const pg = (id, title, texts = [], extra = {}) => normalizePage({ id, title, blocks: texts.map((t, i) => (typeof t === 'string' ? { id: id + 'b' + i, t: 'p', text: t } : { id: id + 'b' + i, ...t })), createdAt: 1, updatedAt: extra.u || 1, ...extra });

describe('ссылки [[…]]: разбор', () => {
  it('сет-лист — свой вид ссылки [[l:id|…]]; не привязанная [[Название]] — отдельный кусок wiki', () => {
    const tok = encodeRef('l', 'ev1', 'Воскресенье [утро]');
    expect(tok).toBe('[[l:ev1|Воскресенье утро]]');
    expect(refsOf('a ' + tok)).toEqual([{ kind: 'l', id: 'ev1', title: 'Воскресенье утро' }]);
    const segs = segments('см. ' + tok + ' и [[Идеи]] ' + encodeRef('p', 'n1', 'План'));
    expect(segs.filter((s) => s.k !== 'text').map((s) => [s.k, s.v])).toEqual([['set', 'Воскресенье утро'], ['wiki', 'Идеи'], ['page', 'План']]);
    expect(linksIn('[[ Идеи ]] ' + tok)).toEqual([{ kind: 'w', title: 'Идеи' }, { kind: 'l', id: 'ev1', title: 'Воскресенье утро' }]);
    expect(normalizeBlock({ id: 'x', t: 'link', text: tok }).t).toBe('link'); // карточка-ссылка на сет-лист — допустимый блок
  });
  it('[[Название]] не ломается оформлением и не съедается plain (экспорт сохраняет вики-ссылку)', () => {
    expect(stripMarks('**жирно** [[my_page_name]]')).toBe('жирно [[my_page_name]]');
    expect(parseInline('[[a_b_c]] и _курсив_').map((r) => r.t)).toEqual(['[[a_b_c]] и ', 'курсив']);
    expect(plain('[[Идеи]] ' + encodeRef('p', 'n1', 'План'))).toBe('[[Идеи]] План');
    expect(snippetOf('см. [[Идеи]] и ' + encodeRef('p', 'n1', 'План') + ' **тут**')).toBe('см. Идеи и План тут');
  });
  it('в правке ссылка видна живым названием; два разных объекта с одним названием различаются', () => {
    const text = 'играть ' + encodeRef('p', 'n1', 'Старое') + ' и ' + encodeRef('s', 's1', 'Grace') + ', ' + encodeRef('s', 's2', 'Grace');
    const names = { 'p:n1': 'Новое', 's:s1': 'Grace', 's:s2': 'Grace' };
    const nameOf = (k, id) => names[k + ':' + id] || null;
    const { edit, map } = editView(text, nameOf);
    expect(edit).toBe('играть [[Новое]] и [[Grace]], [[Grace 2]]');
    expect(fromEdit(edit, map)).toBe(text); // правка без изменений — те же ссылки (по id)
    expect(toEdit(text, nameOf)).toBe(edit);
    expect(refMap(text, nameOf)).toEqual(map);
    expect(toEdit(encodeRef('p', 'gone', 'Подпись'), () => null)).toBe('[[Подпись]]'); // объекта нет — подпись-кэш
  });
  it('набранная руками [[Название]] привязывается к странице, песне или сет-листу; нет такого — остаётся текстом', () => {
    const resolve = titleResolver({ pages: [pg('n1', 'Идеи'), pg('n2', 'Себя')], songs: [{ id: 's1', title: 'Amazing Grace' }], setlists: [{ id: 'e1', title: 'Пасха' }], self: 'n2' });
    expect(fromEdit('[[идеи]] [[Amazing  grace]] [[ПАСХА]] [[Нет]] [[Себя]]', {}, resolve))
      .toBe(encodeRef('p', 'n1', 'Идеи') + ' ' + encodeRef('s', 's1', 'Amazing Grace') + ' ' + encodeRef('l', 'e1', 'Пасха') + ' [[Нет]] [[Себя]]');
    // страница важнее песни с тем же названием
    const r2 = titleResolver({ pages: [pg('n1', 'Круг')], songs: [{ id: 's1', title: 'Круг' }] });
    expect(r2('круг')).toBe(encodeRef('p', 'n1', 'Круг'));
    expect(normTitle('  Ёлка   зимой ')).toBe('елка зимой');
  });
  it('переименование: ссылки по id не рвутся, подпись-кэш обновляется во всех страницах без смены времени правки', () => {
    const a = pg('a', 'Старое'), b = pg('b', 'Б', ['см. ' + encodeRef('p', 'a', 'Старое') + ' и ' + encodeRef('p', 'c', 'Другое')], { u: 50 }), c = pg('c', 'Другое', [encodeRef('s', 'a', 'Песня a')], { u: 60 });
    a.title = 'Новое';
    expect(renameRefs([a, b, c], 'p', 'a', 'Новое')).toBe(1);
    expect(b.blocks[0].text).toBe('см. ' + encodeRef('p', 'a', 'Новое') + ' и ' + encodeRef('p', 'c', 'Другое'));
    expect(c.blocks[0].text).toBe(encodeRef('s', 'a', 'Песня a')); // песня с тем же id — другой вид, не трогается
    expect(b.updatedAt).toBe(50);
    expect(backlinks([a, b, c], 'a').map((x) => x.page.id)).toEqual(['b']);
  });
  it('ссылки переживают обмен между устройствами и резервную копию (это просто текст блока)', () => {
    const tok = encodeRef('l', 'e1', 'Пасха') + ' [[Идеи]] ' + encodeRef('p', 'n2', 'План');
    const x = { pages: [pg('n1', 'А', [tok], { u: 10 })] }, y = { pages: [pg('n2', 'План', ['x'], { u: 5 })] };
    const m = mergeNotebooks(x, y);
    expect(m.pages.find((p) => p.id === 'n1').blocks[0].text).toBe(tok);
    expect(JSON.parse(JSON.stringify(m))).toEqual(m);
  });
  it('команда «/» для сет-листа — одна (живой, копия или ссылка — в её шторке)', () => { expect(COMMANDS).toContain('setlist'); expect(COMMANDS).not.toContain('set'); });
});

describe('обратные ссылки', () => {
  it('по id и по [[Названию]]; число ссылок и отрывок; себя и код не считает', () => {
    const a = pg('a', 'Разбор', [encodeRef('p', 'a', 'Разбор')]);
    const b = pg('b', 'Б', ['Смотри ' + encodeRef('p', 'a', 'Разбор') + ' перед репетицией', 'и ещё [[разбор]]'], { u: 9 });
    const c = pg('c', 'В', [{ t: 'code', text: encodeRef('p', 'a', 'Разбор') }, '[[Разбор]] в пятницу'], { u: 7 });
    const d = pg('d', 'Г', ['ничего']);
    const bl = backlinks([a, b, c, d], 'a');
    expect(bl.map((x) => [x.page.id, x.n])).toEqual([['b', 2], ['c', 1]]);
    expect(bl[0].snippet).toBe('Смотри Разбор перед репетицией');
    expect(bl[1].block.id).toBe('cb1');
  });
});

describe('граф связей: модель', () => {
  const songs = [{ id: 's1', title: 'Круг' }], setlists = [{ id: 'e1', title: 'Пасха' }];
  const pages = [
    pg('r', 'Группа'),
    pg('a', 'Репетиция', ['играем ' + encodeRef('s', 's1', 'Круг') + ' и ' + encodeRef('s', 's1', 'Круг'), encodeRef('p', 'b', 'Идеи'), encodeRef('l', 'e1', 'Пасха')], { parent: 'r' }),
    pg('b', 'Идеи', ['назад: [[репетиция]]', encodeRef('p', 'b', 'Идеи'), encodeRef('s', 'gone', 'Удалённая')], { parent: 'r' }),
    pg('c', 'Одинокая'),
    pg('d', 'Вне папки', [encodeRef('p', 'a', 'Репетиция')]),
  ];
  it('узлы — страницы и то, на что ссылаются; рёбра без повторов, петель и встречных дублей', () => {
    const g = graphModel(pages, { songs, setlists });
    const keys = g.nodes.map((n) => n.key);
    expect(keys.slice(0, 5)).toEqual(['p:r', 'p:a', 'p:b', 'p:c', 'p:d']);
    expect(keys).toContain('s:s1'); expect(keys).toContain('l:e1'); expect(keys).toContain('s:gone');
    const name = (i) => g.nodes[i].key;
    const edges = g.edges.map((e) => name(e.s) + '>' + name(e.t)).sort();
    expect(edges).toEqual(['p:a>l:e1', 'p:a>p:b', 'p:a>s:s1', 'p:b>s:gone', 'p:d>p:a'].sort()); // b→a ([[репетиция]]) — встречный дубль a→b
    expect(g.nodes.find((n) => n.key === 's:gone').gone).toBe(true);
    expect(g.nodes.find((n) => n.key === 'l:e1').title).toBe('Пасха');
    expect(g.nodes.find((n) => n.key === 'p:a').deg).toBe(4);
    expect(g.nodes.find((n) => n.key === 'p:c').deg).toBe(0); // страница без связей — тоже узел
  });
  it('фильтры: папка, без песен и сет-листов, только соседи текущей', () => {
    const f = graphModel(pages, { songs, setlists, folder: 'r' });
    expect(f.nodes.filter((n) => n.kind === 'page').map((n) => n.id).sort()).toEqual(['a', 'b', 'r']);
    expect(f.edges.length).toBe(4); // d→a — за пределами папки
    const noExt = graphModel(pages, { songs, setlists, ext: false });
    expect(noExt.nodes.every((n) => n.kind === 'page')).toBe(true);
    expect(noExt.edges.length).toBe(2);
    const near = graphModel(pages, { songs, setlists, focus: 'b', near: true });
    expect(near.nodes.map((n) => n.key).sort()).toEqual(['p:a', 'p:b', 's:gone']);
    expect(near.edges.length).toBe(2);
    expect(neighborsOf(near, near.nodes.findIndex((n) => n.key === 'p:b')).size).toBe(2);
    expect(graphModel(pages, { focus: 'нет', near: true }).nodes.length).toBe(graphModel(pages, {}).nodes.length); // нет такой — без фильтра
    expect(graphModel([], {})).toEqual({ nodes: [], edges: [] });
  });
});

describe('граф связей: раскладка', () => {
  const big = (n) => {
    const pages = Array.from({ length: n }, (_, i) => pg('n' + i, 'Стр ' + i, [encodeRef('p', 'n' + ((i * 7 + 1) % n), 'x'), encodeRef('p', 'n' + Math.floor(i / 3), 'y')]));
    return graphModel(pages, {});
  };
  it('одинаковые данные — одинаковая картинка; гаснет не дольше MAX_TICKS шагов', () => {
    const g = big(40), A = createLayout(g), B = createLayout(g);
    for (let i = 0; i < 50; i++) { tick(A); tick(B); }
    expect([...A.x]).toEqual([...B.x]);
    let n = 0;
    while (!settled(A) && n < 5000) { tick(A); n++; }
    expect(A.ticks).toBeLessThanOrEqual(MAX_TICKS);
    expect([...A.x, ...A.y].every(Number.isFinite)).toBe(true);
    // связанные ближе несвязанных в среднем
    const d = (i, j) => Math.hypot(A.x[i] - A.x[j], A.y[i] - A.y[j]);
    const linked = g.edges.reduce((s, e) => s + d(e.s, e.t), 0) / g.edges.length;
    let all = 0, c = 0;
    for (let i = 0; i < g.nodes.length; i++) for (let j = i + 1; j < g.nodes.length; j++) { all += d(i, j); c++; }
    expect(linked).toBeLessThan(all / c);
  });
  it('500 узлов: шаг раскладки быстрый, бюджет кадра соблюдается', () => {
    const g = big(500), L = createLayout(g);
    const t0 = performance.now();
    for (let i = 0; i < 30; i++) tick(L);
    const per = (performance.now() - t0) / 30;
    expect(per).toBeLessThan(25); // на компьютере ~1 мс; запас на загруженную машину тестов
    let clock = 0;
    const k = run(L, 8, () => (clock += 3)); // каждый шаг «стоит» 3 мс — за кадр 3 шага
    expect(k).toBe(3);
  });
  it('прежние места сохраняются при смене фильтра; закреплённый узел не двигается; попадание по узлу', () => {
    const g = big(30), L = createLayout(g);
    for (let i = 0; i < 100; i++) tick(L);
    const sub = { nodes: g.nodes.slice(0, 10).map((n) => ({ ...n })), edges: g.edges.filter((e) => e.s < 10 && e.t < 10) };
    const L2 = createLayout(sub, L);
    expect(L2.x[3]).toBe(L.x[3]); expect(L2.y[3]).toBe(L.y[3]);
    expect(L2.alpha).toBeLessThan(1); // те же узлы — лёгкое досаживание
    L2.fixed[0] = 1; const x0 = L2.x[0]; reheat(L2, 0.5);
    for (let i = 0; i < 20; i++) tick(L2);
    expect(L2.x[0]).toBe(x0);
    expect(hitNode(L2, L2.x[5] + 1, L2.y[5], 10)).toBe(5);
    expect(hitNode(L2, 1e6, 1e6, 10)).toBe(-1);
    const b = bounds(L2);
    expect(b.x1).toBeGreaterThanOrEqual(b.x0);
  });
});
