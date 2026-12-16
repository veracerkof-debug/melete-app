import { describe, it, expect } from 'vitest';
import { liveOf, liveSig, normLive, newer, planFollow, curLine, followState, refOf, LOST_MS, REQ_MS } from '../src/core/band.js';

// Сцена группы: что лидер шлёт, как участник проверяет чужое и находит у себя тот же сет-лист и песни (band.js — чистая логика)
const songs = [{ id: 'a', title: 'Благодать', artist: 'X', metro: { num: 6, den: 8 } }, { id: 'b', title: 'Велик Бог' }, { id: 'c', title: 'Аллилуйя', from: 'orig-c' }];
const ev = { id: 'ev1', title: 'Воскресенье', songs: ['a', 'b', 'c'], stage: { a: { bpm: 72, key: 'G' }, b: { tr: 2 } } };
const itemOf = (e, s) => { const o = (e.stage || {})[s.id] || {}; return { bpm: o.bpm || 0, kpick: o.key || null, key: o.key || 'C', trUser: o.tr || 0, click: true }; };
const payload = (over = {}) => liveOf({ ev, entries: songs, i: 1, itemOf, sid: 's1', seq: 3, name: 'Лидер', at: 100, ...over });

describe('состояние лидера', () => {
  it('полный сет-лист с темпом, тональностью, сдвигом и размером; общая ссылка — from || id', () => {
    const p = payload();
    expect(p.set).toEqual({ ref: 'ev1', title: 'Воскресенье' });
    expect(p.i).toBe(1);
    expect(p.items[0]).toMatchObject({ ref: 'a', bpm: 72, kpick: 'G', time: '6/8', click: true });
    expect(p.items[1]).toMatchObject({ ref: 'b', tr: 2 });
    expect(p.items[2].ref).toBe('orig-c');
    expect(refOf({ id: 'x', from: 'y' })).toBe('y');
  });
  it('подпись меняется только от сет-листа и номера песни, не от счётчика и времени', () => {
    expect(liveSig(payload())).toBe(liveSig(payload({ seq: 9, at: 999 })));
    expect(liveSig(payload())).not.toBe(liveSig(payload({ i: 2 })));
  });
  it('номер песни не выходит за сет-лист', () => {
    expect(payload({ i: 99 }).i).toBe(2);
    expect(liveOf({ ev, entries: [], i: 0, itemOf, sid: 's', seq: 0 }).i).toBe(-1);
  });
});

describe('проверка пришедшего', () => {
  it('чужое и негодное отбрасывается, лишнее обрезается', () => {
    expect(normLive(null)).toBeNull();
    expect(normLive({ v: 2, sid: 's', seq: 1 })).toBeNull();
    expect(normLive({ v: 1, seq: 1, set: { ref: 'e' }, items: [] })).toBeNull(); // нет сеанса
    expect(normLive({ v: 1, sid: 's', seq: 1, items: [] })).toBeNull(); // нет сет-листа
    const p = normLive({ v: 1, sid: 's', seq: 2, set: { ref: 'e', title: '<b>x</b>' }, items: [{ ref: 'a', tr: 40, bpm: 9999, title: 'A' }, { title: 'без ссылки' }, 'мусор'], i: 7 });
    expect(p.items).toHaveLength(1);
    expect(p.items[0].tr).toBe(6);
    expect(p.items[0].bpm).toBeLessThanOrEqual(300);
    expect(p.set.title).toBe('bx/b');
    expect(p.i).toBe(0);
  });
  it('конец сцены — короткая форма', () => {
    expect(normLive({ v: 1, sid: 's', seq: 5, end: true })).toMatchObject({ end: true, seq: 5 });
  });
  it('опоздавший пакет того же сеанса — не новее; новый сеанс лидера — новее', () => {
    const a = { sid: 's', seq: 5 };
    expect(newer(null, a)).toBe(true);
    expect(newer(a, { sid: 's', seq: 4 })).toBe(false);
    expect(newer(a, { sid: 's', seq: 6 })).toBe(true);
    expect(newer(a, { sid: 't', seq: 0 })).toBe(true);
  });
});

describe('где это у участника', () => {
  const mine = () => ({
    songs: [{ id: 'm1', from: 'a', title: 'Благодать' }, { id: 'm2', from: 'b', title: 'Велик Бог' }, { id: 'm3', from: 'orig-c', title: 'Аллилуйя' }],
    events: [{ id: 'me', from: 'ev1', songs: ['m2', 'm1', 'm3'], stage: { m1: { bpm: 60 }, m2: { tr: 2 } } }],
  });
  it('находит сет-лист и песни по общей ссылке; порядок и темп — как у лидера', () => {
    const r = planFollow(mine(), normLive(payload()));
    expect(r.ev.id).toBe('me');
    expect(r.missing).toEqual([]);
    expect(r.order).toEqual(['m1', 'm2', 'm3']);
    expect(r.idx).toBe(1);
    expect(r.patches).toEqual([{ id: 'm1', patch: { bpm: 72, key: 'G' } }]);
  });
  it('нет песни — порядок не трогается, песня в «нет у участника»', () => {
    const st = mine(); st.songs = st.songs.filter((s) => s.id !== 'm3');
    const r = planFollow(st, normLive(payload()));
    expect(r.missing).toEqual(['orig-c']);
    expect(r.order).toBeNull();
  });
  it('нет сет-листа — нужны все песни', () => {
    const r = planFollow({ songs: [], events: [] }, normLive(payload()));
    expect(r.ev).toBeNull();
    expect(r.missing).toEqual(['a', 'b', 'orig-c']);
  });
  it('выключенный насовсем клик включается, когда лидер играет с кликом', () => {
    const st = mine(); st.events[0].stage.m2.click = false;
    const r = planFollow(st, normLive(payload()));
    expect(r.patches.find((x) => x.id === 'm2').patch.click).toBe(true);
  });
});

describe('полоса на сцене', () => {
  it('строка песни: тональность · темп · размер', () => {
    expect(curLine({ key: 'G', bpm: 72, time: '6/8' })).toBe('G · 72 bpm · 6/8');
    expect(curLine({ extra: 'note' })).toBe('');
  });
  it('связь: не следует, нет вестей, просьба в пути, на связи', () => {
    expect(followState({ follow: false })).toBe('off');
    expect(followState({ lastAt: 0, now: 10 })).toBe('lost');
    expect(followState({ lastAt: 1000, now: 1000 + LOST_MS + 1 })).toBe('lost');
    expect(followState({ lastAt: 1000, now: 1500, req: { at: 1400 } })).toBe('wait');
    expect(followState({ lastAt: 1000, now: 1000 + REQ_MS, req: { at: 500 } })).toBe('on');
  });
});
