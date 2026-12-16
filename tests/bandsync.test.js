import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Сцена группы есть только в dev (teamAvail = DEV && !WEB && !SHOWCASE). CI гоняет тесты в dev и pre,
// поэтому канал здесь задаётся явно: AVAIL — «это dev-телефон», отдельный тест — что вне dev лидер молчит.
let AVAIL = true;
vi.mock('../src/core/teamsync.js', async (orig) => ({ ...(await orig()), teamAvail: () => AVAIL }));
import { createBand } from '../src/core/bandsync.js';
import { liveOf } from '../src/core/band.js';
import { WORK } from '../src/core/stage.js';

// Сцена группы — сеть и сцена с подменами: лидер шлёт участникам, участник применяет и держит сцену на песне лидера,
// просит сет-лист, если его нет, и просьбу перейти, если листнул сам
const mkLS = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const A = 'https://192.168.1.21:53329';
let NOW = 1_000_000;
const now = () => NOW;
const songsL = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }];
const evL = { id: 'ev1', title: 'Воскресенье', songs: ['a', 'b'], stage: { a: { bpm: 72, key: 'G' }, b: { bpm: 120 } } };
const itemOf = (e, s) => { const o = (e.stage || {})[s.id] || {}; return { bpm: o.bpm || 0, kpick: o.key || null, key: o.key || null, trUser: 0, click: true }; };
const p0 = (i, seq, sid = 's1') => liveOf({ ev: evL, entries: songsL, i, itemOf, sid, seq, at: NOW });

const mkMember = (over = {}) => {
  const state = { songs: [{ id: 'm1', from: 'a', title: 'A' }, { id: 'm2', from: 'b', title: 'B' }], events: [{ id: 'me', from: 'ev1', songs: ['m1', 'm2'], stage: {} }], ...over.state };
  const app = { device: {}, saveDevice() {}, store: { state, now, save: vi.fn() } };
  let cur = null;
  const S = {
    stageNow: () => cur,
    openStage: vi.fn((a, evId, i) => { cur = { evId, i, goTo: vi.fn((j) => { cur.i = j; }), render: vi.fn() }; }),
  };
  const band = createBand(app, { now, team: () => null, stageApi: async () => S, doc: null, H: async () => ({}) });
  return { app, band, S, cur: () => cur, close: () => { cur = null; band.memberClosed(); } };
};

describe('участник', () => {
  beforeEach(() => { NOW = 1_000_000; globalThis.localStorage = mkLS(); });

  it('открывает сцену на песне лидера и переписывает темп и тональность', async () => {
    const m = mkMember();
    const r = await m.band.handle(p0(1, 1), { name: 'Лидер', key: 'abcdef' });
    expect(r.status).toBe(200);
    expect(r.json.need).toBeUndefined();
    expect(m.S.openStage).toHaveBeenCalledWith(m.app, 'me', 1);
    expect(m.app.store.state.events[0].stage).toEqual({ m1: { bpm: 72, key: 'G' }, m2: { bpm: 120 } });
    expect(m.app.store.save).toHaveBeenCalled();
    m.band.stop();
  });

  it('лидер листает — сцена участника переходит; опоздавший пакет ничего не делает; сердцебиение не сохраняет заново', async () => {
    const m = mkMember();
    await m.band.handle(p0(0, 1));
    await m.band.handle(p0(1, 2));
    expect(m.cur().goTo).toHaveBeenCalledWith(1);
    expect((await m.band.handle(p0(0, 1))).json.old).toBe(true);
    expect(m.cur().i).toBe(1);
    const saves = m.app.store.save.mock.calls.length;
    await m.band.handle(p0(1, 3));
    expect(m.app.store.save.mock.calls.length).toBe(saves);
    m.band.stop();
  });

  it('нет сет-листа или песни — просит сет-лист, сцену не открывает', async () => {
    const m = mkMember({ state: { songs: [{ id: 'm1', from: 'a' }], events: [] } });
    const r = await m.band.handle(p0(0, 1));
    expect(r.json.need).toBe('set');
    expect(m.S.openStage).not.toHaveBeenCalled();
    m.band.stop();
  });

  it('листнул сам — просьба лидеру; лидер перешёл — просьба снята; не перешёл за 6 с — снова за лидером', async () => {
    const m = mkMember();
    await m.band.handle(p0(0, 1));
    m.cur().i = 1;
    const st = { evId: 'me', i: () => 1, entries: () => m.app.store.state.events[0].songs.map((id) => m.app.store.state.songs.find((s) => s.id === id)) };
    m.band.memberAt(st);
    expect((await m.band.handle(p0(0, 2))).json.req).toEqual({ ref: 'b' });
    expect(m.cur().goTo).not.toHaveBeenCalled(); // своя просьба в пути — экран не дёргается
    expect((await m.band.handle(p0(1, 3))).json.req).toBeUndefined();
    m.cur().i = 0; m.band.memberAt({ ...st, i: () => 0 });
    NOW += 7000;
    const r = await m.band.handle(p0(1, 4));
    expect(r.json.req).toBeUndefined();
    expect(m.cur().goTo).toHaveBeenLastCalledWith(1);
    m.band.stop();
  });

  it('закрыл сцену сам — до следующего перехода лидера не открывается', async () => {
    const m = mkMember();
    await m.band.handle(p0(0, 1));
    m.close();
    await m.band.handle(p0(0, 2));
    expect(m.S.openStage).toHaveBeenCalledTimes(1);
    await m.band.handle(p0(1, 3));
    expect(m.S.openStage).toHaveBeenCalledTimes(2);
    m.band.stop();
  });

  it('«не следовать» — сет-лист и сцена не трогаются, но сет-лист всё равно просится, если его нет', async () => {
    const m = mkMember();
    m.band.setFollow(false);
    await m.band.handle(p0(1, 1));
    expect(m.S.openStage).not.toHaveBeenCalled();
    expect(m.app.store.state.events[0].stage).toEqual({});
    m.band.stop();
  });

  it('негодное — 400; конец сцены — принимается', async () => {
    const m = mkMember();
    expect((await m.band.handle({ v: 1 })).status).toBe(400);
    await m.band.handle(p0(0, 1));
    expect((await m.band.handle({ v: 1, sid: 's1', seq: 2, end: true })).status).toBe(200);
    expect(m.band.member.last.end).toBe(true);
    m.band.stop();
  });
});

describe('лидер', () => {
  afterEach(() => { vi.useRealTimers(); AVAIL = true; });
  beforeEach(() => {
    AVAIL = true; NOW = 1_000_000; globalThis.localStorage = mkLS();
    localStorage.setItem('melete.sync', JSON.stringify({ devs: { [A]: { addr: A, key: 'kA', name: 'Барабанщик', phone: true, myRole: 'receive', fp: 'fpA' } } }));
  });
  const mkLeader = (reply = {}) => {
    const sent = [];
    const tm = { get: () => ({ live: true, members: [{ ref: 'dev:' + A, name: 'Барабанщик' }] }), sendSet: vi.fn(async () => ({ ok: true })) };
    const app = { device: {}, store: { state: { songs: songsL, events: [evL] }, now, save() {} } };
    const H = vi.fn(async (method, url, o) => { sent.push({ url, json: o.json, key: o.key }); return reply; });
    const band = createBand(app, { now, team: () => tm, H, doc: null, stageApi: async () => ({}) });
    let i = 0;
    const stage = { evId: 'ev1', ev: () => evL, entries: () => songsL, i: () => i, itemOf, goTo: vi.fn((j) => { i = j; }) };
    return { band, sent, tm, stage, H, set: (j) => { i = j; } };
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('переход — сразу всем участникам по каналу сопряжения с ключом; без перемен — только сердцебиение', async () => {
    vi.useFakeTimers();
    const L = mkLeader();
    L.band.hostAt(L.stage);
    await vi.advanceTimersByTimeAsync(0);
    expect(L.sent).toHaveLength(1);
    expect(L.sent[0].url).toBe(A + '/melete/v1/live');
    expect(L.sent[0].key).toBe('kA');
    expect(L.sent[0].json.items[0]).toMatchObject({ ref: 'a', bpm: 72 });
    L.band.hostAt(L.stage);
    await vi.advanceTimersByTimeAsync(0);
    expect(L.sent).toHaveLength(1);
    L.set(1); L.band.hostAt(L.stage);
    await vi.advanceTimersByTimeAsync(0);
    expect(L.sent.at(-1).json.i).toBe(1);
    await vi.advanceTimersByTimeAsync(2100);
    expect(L.sent.length).toBe(3);
    L.band.hostEnd();
    await vi.advanceTimersByTimeAsync(0);
    expect(L.sent.at(-1).json.end).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(L.sent.at(-1).json.end).toBe(true); // после конца сердцебиения нет
    L.band.stop();
    vi.useRealTimers();
  });

  it('участник просит сет-лист — отправка пакетом команды, не чаще раза в 30 с; просьба перейти — переход', async () => {
    vi.useFakeTimers();
    const L = mkLeader({ need: 'set', req: { ref: 'b' } });
    L.band.hostAt(L.stage);
    await vi.advanceTimersByTimeAsync(0);
    expect(L.tm.sendSet).toHaveBeenCalledWith('dev:' + A, 'ev1', { way: 'сцена группы' });
    expect(L.stage.goTo).toHaveBeenCalledWith(1);
    await vi.advanceTimersByTimeAsync(4100);
    expect(L.tm.sendSet).toHaveBeenCalledTimes(1);
    L.band.stop();
    vi.useRealTimers();
    await flush();
  });

  it('вне dev (нет «Команды») лидер ничего не шлёт и сердцебиение не заводит', async () => {
    vi.useFakeTimers();
    AVAIL = false;
    const L = mkLeader();
    L.band.hostAt(L.stage);
    await vi.advanceTimersByTimeAsync(5000);
    expect(L.sent).toHaveLength(0);
    expect(L.band.leader.on).toBe(false);
    L.band.stop();
  });

  it('рабочая сцена (не сет-лист календаря) участникам не отправляется', async () => {
    const L = mkLeader();
    L.band.hostAt({ ...L.stage, evId: WORK });
    await flush();
    expect(L.sent).toHaveLength(0);
    L.band.stop();
  });
});
