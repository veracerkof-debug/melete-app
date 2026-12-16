import { describe, it, expect, beforeEach } from 'vitest';
import { createTeamSync } from '../src/core/teamsync.js';
import { receiveTeam, teamSeen } from '../src/core/teamin.js';
import { emptyTeam, addMember, setShare, loadTeam } from '../src/core/team.js';
import { unpack } from '../src/core/share.js';

// Доставка команде: отправка участникам (подменённый транспорт), сбой одного не мешает остальным, очередь и повтор, приём пакета.
const NOW = 1_800_000_000_000, H = 3600_000;
const mkLS = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const A = 'https://192.168.1.21:53329', B = 'https://192.168.1.22:53329', C = 'https://192.168.1.23:53329';
const seedDevs = (roles) => localStorage.setItem('melete.sync', JSON.stringify({ devs: Object.fromEntries(Object.entries(roles).map(([addr, myRole]) => [addr, { addr, key: 'k' + addr, name: addr, phone: true, myRole, fp: 'fp' + addr }])) }));
const mkState = () => ({
  settings: { lib: { cats: [{ id: 'c1', name: 'Церковь' }] }, cal: { kinds: [{ id: 'rehearsal' }] } },
  songs: [{ id: 's1', title: 'A', cat: 'c1', updatedAt: 10, notes: '[G]x' }, { id: 's2', title: 'B', cat: 'c1', updatedAt: 20 }],
  events: [{ id: 'e1', title: 'Репетиция', kind: 'rehearsal', start: NOW + H, end: NOW + 2 * H, songs: ['s1'], updatedAt: 5 }, { id: 'e2', title: 'Встреча', kind: 'rehearsal', start: NOW + 3 * H, end: NOW + 4 * H, updatedAt: 6 }],
});
const mkApp = (state = mkState()) => ({ store: { state, now: () => NOW, save() {}, songs: () => state.songs }, files: { list: () => [], add: async () => {}, save: async () => {} }, render() {} });
const mk = (app, over = {}) => {
  const calls = [];
  const ts = createTeamSync(app, { ls: localStorage, now: () => NOW, send: async (a, rec, step, h, opts) => { calls.push({ rec, dev: opts.dev }); if (over.fail && over.fail(opts.dev)) throw Object.assign(new Error('x'), { reason: 'unreachable' }); return { have: false }; }, ...over.deps });
  ts.calls = calls;
  const t = setShare(addMember(addMember(emptyTeam(), { ref: 'dev:' + A, name: 'Аня', fp: 'fp' + A, now: NOW }), { ref: 'dev:' + B, name: 'Борис', now: NOW }), { cats: ['c1'], sets: 'upcoming', plan: true });
  ts.put(t);
  return ts;
};

describe('отправка команде', () => {
  beforeEach(() => { globalThis.localStorage = mkLS(); });

  it('участнику уходят песни, сет-лист и расписание пакетами команды; повтор ничего не шлёт', async () => {
    seedDevs({ [A]: 'receive', [B]: 'receive' });
    const ts = mk(mkApp());
    const r = await ts.sendTo('dev:' + A, { way: 'кнопка' });
    expect(r.ok).toBe(true);
    expect(r.sent).toEqual({ songs: 2, sets: 1, plan: 1, files: 0 });
    expect(ts.calls.map((c) => [c.dev, c.rec.team, c.rec.kind])).toEqual([[A, true, 'share'], [A, true, 'share']]); // песни+расписание; сет-лист
    const again = await ts.sendTo('dev:' + A);
    expect(again.nothing).toBe(true); expect(ts.calls).toHaveLength(2);
    expect(loadTeam(localStorage).ledger['dev:' + A].songs.s1).toBe(10); // журнал дошедшего сохранён
  });

  it('сбой одного участника не мешает остальным; он остаётся в очереди; потом доходит без дублей', async () => {
    seedDevs({ [A]: 'receive', [B]: 'receive' });
    let down = true;
    const ts = mk(mkApp(), { fail: (dev) => down && dev === A });
    const res = await ts.sendAll({ way: 'кнопка' });
    expect(res.results.map((x) => [x.ref === 'dev:' + A, x.ok])).toEqual([[true, false], [false, true]]);
    expect(ts.get().queue['dev:' + A].tries).toBe(1);
    expect(ts.get().queue['dev:' + B]).toBeUndefined();
    const before = ts.calls.filter((c) => c.dev === B).length;
    down = false;
    const r2 = await ts.sendAll({ way: 'появился в сети' });
    expect(r2.results.every((x) => x.ok)).toBe(true);
    expect(ts.calls.filter((c) => c.dev === B)).toHaveLength(before); // у Бориса всё уже было — второй раз не шлётся
    expect(ts.get().queue).toEqual({});
  });

  it('роль устройства не принимает файлы — запрос не уходит; отсутствующее устройство — «gone»', async () => {
    seedDevs({ [A]: 'view' });
    const ts = mk(mkApp());
    expect((await ts.sendTo('dev:' + A)).reason).toBe('role');
    expect((await ts.sendTo('dev:' + B)).reason).toBe('gone');
    expect((await ts.sendTo('dev:' + C)).reason).toBe('gone');
    expect(ts.calls).toHaveLength(0);
  });

  it('пустой выбор — «нечего отправлять»; пульт и зритель команды не получают пакетов', async () => {
    seedDevs({ [A]: 'receive', [B]: 'receive' });
    const app = mkApp(), ts = mk(app);
    ts.put(setShare(ts.get(), { cats: [], sets: 'none', plan: false }));
    expect((await ts.sendTo('dev:' + A)).nothing).toBe(true);
    ts.put(addMember(setShare(ts.get(), { cats: ['c1'] }), { ref: 'dev:' + B, name: 'Борис', role: 'control' }));
    expect((await ts.sendTo('dev:' + B)).reason).toBe('passive');
    expect(ts.calls).toHaveLength(0);
  });

  it('«Все вместе» работает только с «Моим устройством» — полная синхронизация; чужому — пакеты', async () => {
    seedDevs({ [A]: 'own', [B]: 'receive' });
    const full = [];
    const ts = mk(mkApp(), { deps: { full: async (app, step, h, opts) => { full.push(opts.dev); return { songs: 1, sessions: 2 }; } } });
    ts.put(setShare(ts.get(), { dir: 'all' }));
    await ts.sendAll();
    expect(full).toEqual([A]);
    expect(ts.calls.every((c) => c.dev === B)).toBe(true);
  });

  it('адрес участника сменился — находится по отпечатку, журнал сохраняется', async () => {
    seedDevs({ [A]: 'receive' });
    const ts = mk(mkApp());
    await ts.sendTo('dev:' + A);
    localStorage.setItem('melete.sync', JSON.stringify({ devs: { [C]: { addr: C, key: 'k', name: 'Аня', phone: true, myRole: 'receive', fp: 'fp' + A } } }));
    ts.heal();
    expect(ts.get().members.some((m) => m.ref === 'dev:' + C)).toBe(true);
    expect((await ts.sendTo('dev:' + C)).nothing).toBe(true);
  });

  it('очередь переживает перезапуск', async () => {
    seedDevs({ [A]: 'receive', [B]: 'receive' });
    const ts = mk(mkApp(), { fail: () => true });
    await ts.sendAll();
    const ts2 = createTeamSync(mkApp(), { ls: localStorage, now: () => NOW });
    expect(ts2.get().queue['dev:' + A].tries).toBe(1);
    expect(ts2.get().members).toHaveLength(2);
  });
});

describe('приём пакета команды', () => {
  beforeEach(() => { globalThis.localStorage = mkLS(); });
  it('песни, сет-лист и расписание появляются у получателя; повторный пакет не дублирует', async () => {
    seedDevs({ [A]: 'receive' });
    const sender = mk(mkApp()), got = [];
    await createTeamSync(mkApp(), { ls: localStorage, now: () => NOW, send: async (a, rec) => { got.push(rec); return {}; } }).put(sender.get());
    const ts = createTeamSync(mkApp(), { ls: localStorage, now: () => NOW, send: async (a, rec) => { got.push(rec); return {}; } });
    await ts.sendTo('dev:' + A);
    expect(got.length).toBe(2);
    const dest = mkApp({ settings: { cal: { kinds: [{ id: 'rehearsal' }] } }, songs: [], events: [] });
    for (const rec of got) {
      const u8 = new Uint8Array(await rec.blob.arrayBuffer());
      expect(await receiveTeam(dest, { id: rec.id }, u8, { role: 'receive' })).toBe(true);
      expect(teamSeen(rec.id)).toBe(true);
    }
    const st = dest.store.state;
    expect(st.songs.map((s) => s.title).sort()).toEqual(['A', 'B']);
    expect(st.events.map((e) => e.title).sort()).toEqual(['Встреча', 'Репетиция']);
    expect(st.events.find((e) => e.title === 'Репетиция').songs).toHaveLength(1);
    // повтор тех же данных — обновление по ref, не дубли
    for (const rec of got) await receiveTeam(dest, { id: rec.id }, new Uint8Array(await rec.blob.arrayBuffer()), {});
    expect(st.songs).toHaveLength(2); expect(st.events).toHaveLength(2);
  });
  it('мусор вместо пакета — отказ без падения', async () => {
    const dest = mkApp({ settings: {}, songs: [], events: [] });
    expect(await receiveTeam(dest, { id: 'x' }, new Uint8Array([1, 2, 3]), {})).toBe(false);
    expect(teamSeen('x')).toBe(false);
    void unpack;
  });
});

describe('приём по каналу /put: права не ослаблены', () => {
  const P = '/melete/v1/';
  const setup = async (role, accept = true) => {
    const { handleRequest, setPairFlow } = await import('../src/core/sync.js');
    setPairFlow(1);
    globalThis.localStorage = mkLS();
    const files = { ready: Promise.resolve(), list: () => [], get: () => null, add: async () => { files.added = (files.added || 0) + 1; }, save: async () => {} };
    const got = [];
    const ctx = { app: { store: { state: { settings: {} } }, files }, mem: {}, code: '482913', name: 'PC', teamIn: async (m, u8) => { got.push(m.id); return accept; }, teamSeen: () => false };
    const r = await handleRequest(ctx, { method: 'POST', path: P + 'pair', query: {}, key: '', json: { code: '482913', name: 'Т' } });
    ctx.mem.peers[r.json.key].role = role;
    const put = (meta) => handleRequest(ctx, { method: 'POST', path: P + 'put', query: {}, key: r.json.key, json: { meta: { id: 'team-songs-1', name: 'x.melete', kind: 'share', size: 3, ...meta }, off: 0, b64: 'AQID' } }, new Map());
    return { put, got, files };
  };
  it('«Приёмник песен» принимает пакет команды только с `sent`; пакет применяется, в файлы не кладётся', async () => {
    const { put, got, files } = await setup('receive');
    expect((await put({ sent: true, team: true })).status).toBe(200);
    expect(got).toEqual(['team-songs-1']); expect(files.added).toBeUndefined();
    expect((await put({ team: true })).status).toBe(403); // без `sent` — отказ роли, как раньше
  });
  it('«Пульт» и «Зритель» пакет команды не принимают', async () => {
    for (const role of ['control', 'view', 'follow']) { const { put, got } = await setup(role); expect((await put({ sent: true, team: true })).status).toBe(403); expect(got).toEqual([]); }
  });
  it('пакет не принят (мусор) — отправитель получает отказ 422 и оставит участника в очереди', async () => {
    const { put } = await setup('receive', false);
    expect((await put({ sent: true, team: true })).status).toBe(422);
  });
});

describe('в pre и без команды экран прежний', () => {
  it('нет app.team — вкладок «Команда/Мои» нет, страница как раньше', async () => {
    globalThis.localStorage = mkLS();
    const { devicesHTML } = await import('../src/core/screens/devices.js');
    const h = devicesHTML({ store: { state: { settings: {} } } });
    expect(h).not.toContain('tmtabs'); expect(h).toContain('dvpage');
  });
});

describe('сцена группы: сет-лист участнику по просьбе', () => {
  beforeEach(() => { globalThis.localStorage = mkLS(); });

  it('уходит пакетом команды даже если уже доставлен (участник мог удалить); роль без приёма файлов — нет', async () => {
    seedDevs({ [A]: 'receive', [B]: 'view' });
    const ts = mk(mkApp());
    await ts.sendTo('dev:' + A);
    const n = ts.calls.length;
    const r = await ts.sendSet('dev:' + A, 'e1');
    expect(r.ok).toBe(true);
    expect(ts.calls.length).toBe(n + 1);
    expect(ts.calls.at(-1)).toMatchObject({ dev: A, rec: { team: true, kind: 'share' } });
    const again = await ts.sendSet('dev:' + A, 'e1');
    expect(again.ok).toBe(true);
    expect(ts.calls.at(-1).rec.id).not.toBe(ts.calls.at(-2).rec.id); // новый id — приёмник не пропустит как повтор
    expect((await ts.sendSet('dev:' + B, 'e1')).reason).toBe('role');
    expect((await ts.sendSet('dev:' + A, 'нет такого')).reason).toBe('noset');
  });
});
