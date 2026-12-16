// Вложения к песне в сет-листе (места Писания и заметки; слово автора 14.12.2026): данные, копии, файл .melete, старый формат.
import { describe, it, expect } from 'vitest';
import { addAtt, updAtt, removeAtt, restoreAtt, attOf, attCount, attLine, attLabel, cleanList, attForShare, applyShareAtt, ATT_MAX } from '../src/core/setatt.js';
import { addExtra, removeSong, snapItem, restoreItem, cloneSetlist, planOf } from '../src/core/setlists.js';
import { setEntries, itemOf } from '../src/core/stage.js';
import { pack, unpack, planImport, applyImport } from '../src/core/share.js';

const songs = { a: { id: 'a', title: 'Песня А', key: 'G' }, b: { id: 'b', title: 'Песня Б', key: 'D' } };
const byId = (id) => songs[id] || null;
const PASS = { kind: 'bible', ref: 'Ин 3:16', text: '16 Ибо так возлюбил Бог мир' };

describe('вложения к песне в сет-листе', () => {
  it('прикрепить место и заметку: живут в пункте песни этого сет-листа, порядок сохраняется', () => {
    const ev = { songs: ['a', 'b'], stage: { a: { tr: 2 } } };
    const p = addAtt(ev, 'a', PASS), n = addAtt(ev, 'a', { kind: 'note', title: 'Перед припевом', text: 'Тише' });
    expect(p && n && p !== n).toBeTruthy();
    expect(attOf(ev, 'a').map((x) => x.kind)).toEqual(['bible', 'note']);
    expect(ev.stage.a.tr).toBe(2); // настройки пункта не тронуты
    expect(attCount(ev, 'b')).toBe(0);
    expect(ev.songs).toEqual(['a', 'b']); // состав не меняется: вложение — не пункт
    expect(setEntries(ev, byId).map((s) => s.id)).toEqual(['a', 'b']);
  });
  it('одна песня в двух сет-листах — разные места', () => {
    const e1 = { songs: ['a'] }, e2 = { songs: ['a'] };
    addAtt(e1, 'a', PASS); addAtt(e2, 'a', { kind: 'bible', ref: 'Пс 23:1', text: '1 Господь — Пастырь мой' });
    expect(attOf(e1, 'a')[0].ref).toBe('Ин 3:16');
    expect(attOf(e2, 'a')[0].ref).toBe('Пс 23:1');
    expect(songs.a).not.toHaveProperty('att'); // в саму песню ничего не пишется
  });
  it('правка заметки; у места Писания вид не меняется', () => {
    const ev = { songs: ['a'] };
    const n = addAtt(ev, 'a', { kind: 'note', title: '', text: '' });
    expect(updAtt(ev, 'a', n, { title: 'Объявления', text: 'Молитва за детей' })).toBe(true);
    expect(attOf(ev, 'a')[0]).toMatchObject({ id: n, kind: 'note', title: 'Объявления', text: 'Молитва за детей' });
    const p = addAtt(ev, 'a', PASS);
    updAtt(ev, 'a', p, { kind: 'note' });
    expect(attOf(ev, 'a')[1].kind).toBe('bible');
    expect(updAtt(ev, 'a', 'нет-такого', { title: 'x' })).toBe(false);
  });
  it('открепить и вернуть на прежнее место; последнее открепили — поля att нет', () => {
    const ev = { songs: ['a'] };
    const p = addAtt(ev, 'a', PASS), n = addAtt(ev, 'a', { kind: 'note', title: 'Т', text: '' });
    const snap = removeAtt(ev, 'a', p);
    expect(snap.at).toBe(0);
    expect(attOf(ev, 'a').map((x) => x.id)).toEqual([n]);
    expect(restoreAtt(ev, 'a', snap)).toBe(true);
    expect(attOf(ev, 'a').map((x) => x.id)).toEqual([p, n]);
    removeAtt(ev, 'a', p); removeAtt(ev, 'a', n);
    expect(ev.stage.a).not.toHaveProperty('att');
    expect(removeAtt(ev, 'a', p)).toBeNull();
  });
  it('не больше ATT_MAX; мусор отбрасывается, длины обрезаются', () => {
    const ev = { songs: ['a'] };
    for (let i = 0; i < ATT_MAX + 3; i++) addAtt(ev, 'a', { kind: 'note', title: 'n' + i, text: '' });
    expect(attCount(ev, 'a')).toBe(ATT_MAX);
    expect(addAtt(ev, 'a', PASS)).toBe('');
    const L = cleanList([null, 5, { kind: 'x' }, { kind: 'bible', ref: '' }, { kind: 'note', title: 'x'.repeat(200), text: 'y' }, { kind: 'bible', ref: 'Ин 1:1', text: '1 В начале' }]);
    expect(L.map((x) => x.kind)).toEqual(['note', 'bible']);
    expect(L[0].title.length).toBe(60);
  });
  it('чтение без правки не меняет id (у вложений без id — по месту)', () => {
    const ev = { songs: ['a'], stage: { a: { att: [{ kind: 'note', title: 'x', text: '' }] } } };
    expect(attOf(ev, 'a')[0].id).toBe(attOf(ev, 'a')[0].id);
    expect(updAtt(ev, 'a', attOf(ev, 'a')[0].id, { text: 'y' })).toBe(true);
  });
  it('подпись и полоска на сцене', () => {
    expect(attLabel(PASS)).toBe('Ин 3:16');
    expect(attLabel({ kind: 'note', title: '', text: '\nМолитва за детей' }, 'Заметка')).toBe('Молитва за детей');
    expect(attLabel({ kind: 'note', title: '', text: '' }, 'Заметка')).toBe('Заметка');
    expect(attLine([PASS, { kind: 'note', title: '', text: '' }], 'Заметка')).toBe('Ин 3:16 · Заметка');
    const many = Array.from({ length: 6 }, (_, i) => ({ kind: 'bible', ref: 'Пс ' + (100 + i) + ':1', text: '' }));
    expect(attLine(many, '', 30)).toMatch(/\+\d$/);
  });
});

describe('вложения и сет-лист: совместимость со старым', () => {
  it('старый сет-лист без att и с пунктами xb/xn читается как раньше', () => {
    const ev = { songs: ['a', 'xbold', 'b', 'xnold'], stage: { a: { tr: 1 } }, items: { xbold: { kind: 'bible', ref: 'Пс 23', text: '1 Господь' }, xnold: { kind: 'note', title: 'Объявления', text: '' } } };
    expect(attOf(ev, 'a')).toEqual([]);
    expect(setEntries(ev, byId).map((s) => s.title)).toEqual(['Песня А', 'Пс 23', 'Песня Б', 'Объявления']);
    const p = planOf(ev, byId);
    expect([p.n, p.extras, p.bibles]).toEqual([2, 2, 1]);
  });
  it('пункт-вставка по-прежнему добавляется рядом с песней с вложениями', () => {
    const ev = { songs: ['a', 'b'] };
    addAtt(ev, 'a', PASS);
    const x = addExtra(ev, { kind: 'note', title: 'Т', text: '' }, 'a');
    expect(ev.songs).toEqual(['a', x, 'b']);
    expect(attCount(ev, 'a')).toBe(1);
  });
  it('вложения не мешают настройкам пункта (itemOf)', () => {
    const ev = { songs: ['a'] };
    addAtt(ev, 'a', PASS);
    expect(itemOf(ev, songs.a).key).toBeTruthy();
  });
  it('убрать песню из сет-листа и «Отменить» — вложения возвращаются с ней', () => {
    const ev = { songs: ['a', 'b'] };
    addAtt(ev, 'a', PASS);
    const snap = snapItem(ev, 'a');
    removeSong(ev, 'a');
    expect(attCount(ev, 'a')).toBe(0);
    restoreItem(ev, snap);
    expect(attOf(ev, 'a')[0].ref).toBe('Ин 3:16');
  });
  it('копия на новую дату — с вложениями; шаблон — без (у каждого служения свои места); пункты-вставки копируются', () => {
    const src = { id: 'e1', title: 'Служение', start: Date.UTC(2026, 11, 13, 9), end: Date.UTC(2026, 11, 13, 11), songs: ['a', 'xbq', 'b'], stage: { a: { tr: 1, note: 'н' } }, items: { xbq: { kind: 'bible', ref: 'Пс 1', text: '1 Блажен' } } };
    addAtt(src, 'a', PASS);
    const c = cloneSetlist(src, { start: Date.UTC(2026, 11, 20, 9) });
    expect(attOf(c, 'a')[0].ref).toBe('Ин 3:16');
    expect(c.items.xbq.ref).toBe('Пс 1');
    c.stage.a.att[0].ref = 'изменено';
    expect(attOf(src, 'a')[0].ref).toBe('Ин 3:16'); // глубокая копия
    const tpl = cloneSetlist(src, { start: Date.UTC(2026, 11, 20, 9), template: true });
    expect(attCount(tpl, 'a')).toBe(0);
    expect(tpl.stage.a.tr).toBe(1);
  });
});

describe('вложения в файле .melete', () => {
  function memStore(list = [], events = []) {
    return { state: { songs: list, events, settings: { cal: { kinds: [{ id: 'rehearsal' }] } } }, now: () => 1000, save() {} };
  }
  const libSongs = [{ id: 'a', title: 'Way Maker', artist: 'X', notes: 'G' }, { id: 'b', title: 'Goodness', artist: 'Y', notes: 'D' }];
  it('для файла: по ref песни, без id; пусто — поля нет', () => {
    const ev = { songs: ['a', 'b'] };
    expect(attForShare(ev, ['a', 'b'])).toBeNull();
    addAtt(ev, 'a', PASS);
    expect(attForShare(ev, ['a', 'b'], (id) => 'r-' + id)).toEqual({ 'r-a': [{ kind: 'bible', ref: 'Ин 3:16', text: '16 Ибо так возлюбил Бог мир' }] });
  });
  it('туда и обратно: вложения переходят к песням полученного сет-листа', async () => {
    const set = { id: 'e1', title: 'Служение', kind: 'rehearsal', start: 5000, end: 9000, songs: ['a', 'b'] };
    addAtt(set, 'a', PASS); addAtt(set, 'b', { kind: 'note', title: 'Тише', text: 'Только клавиши' });
    const un = unpack(await pack({ songs: libSongs, set }));
    expect(Object.keys(un.manifest.set.att)).toEqual(['a', 'b']);
    const store = memStore();
    const r = await applyImport({ store, files: null, unpacked: un, plan: planImport([], un.manifest) });
    const ev = r.event, [la, lb] = ev.songs;
    expect(attOf(ev, la)[0]).toMatchObject({ kind: 'bible', ref: 'Ин 3:16' });
    expect(attOf(ev, lb)[0]).toMatchObject({ kind: 'note', title: 'Тише', text: 'Только клавиши' });
    expect(r.att).toBe(2);
  });
  it('повторно присланный сет-лист: убранное отправителем вложение снимается', async () => {
    const set = { id: 'e1', title: 'Служение', kind: 'rehearsal', start: 5000, end: 9000, songs: ['a', 'b'] };
    addAtt(set, 'a', PASS); addAtt(set, 'b', PASS);
    const store = memStore();
    const un1 = unpack(await pack({ songs: libSongs, set }));
    const ev = (await applyImport({ store, files: null, unpacked: un1, plan: planImport([], un1.manifest) })).event;
    removeAtt(set, 'b', attOf(set, 'b')[0].id);
    const un2 = unpack(await pack({ songs: libSongs, set }));
    await applyImport({ store, files: null, unpacked: un2, plan: planImport(store.state.songs, un2.manifest) });
    expect(attCount(ev, ev.songs[0])).toBe(1);
    expect(attCount(ev, ev.songs[1])).toBe(0);
  });
  it('файл от старой версии (без att) не трогает свои вложения', async () => {
    const set = { id: 'e1', title: 'Служение', kind: 'rehearsal', start: 5000, end: 9000, songs: ['a'] };
    const store = memStore();
    const un = unpack(await pack({ songs: libSongs, set }));
    expect(un.manifest.set).not.toHaveProperty('att');
    const ev = (await applyImport({ store, files: null, unpacked: un, plan: planImport([], un.manifest) })).event;
    addAtt(ev, ev.songs[0], PASS); // получатель прикрепил своё
    await applyImport({ store, files: null, unpacked: unpack(await pack({ songs: libSongs, set })), plan: planImport(store.state.songs, un.manifest) });
    expect(attCount(ev, ev.songs[0])).toBe(1);
  });
  it('присланный мусор в att отбрасывается', () => {
    const ev = { songs: ['L1'] };
    expect(applyShareAtt(ev, { r1: [{ kind: 'bible', ref: 'Ин 1:1', text: '1 В начале' }, { kind: 'evil', x: 1 }], r9: [PASS] }, (r) => (r === 'r1' ? 'L1' : null), ['L1'])).toBe(1);
    expect(attOf(ev, 'L1').map((x) => x.ref)).toEqual(['Ин 1:1']);
    expect(applyShareAtt(ev, [1, 2], () => 'L1', ['L1'])).toBe(0);
  });
});
