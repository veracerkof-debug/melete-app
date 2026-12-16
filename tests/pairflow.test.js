// Подключение устройств (слово автора 29.11.2026): без дублей, взаимность, роль pending и подтверждение. Чистая логика
// (pairflow.js, roles.js) и протокол (sync.js: /pair, /me, /roleans, /back).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { tidyPeers, tidyOut, isStale, slowDown, validBack, inState, outState, applyAnswer, needDecision, STALE_FAILS, SLOW_MS, DAY } from '../src/core/pairflow.js';
import { ROLES, PENDING, roleOf, roleAllows, roleToMode, ACCESS } from '../src/core/roles.js';
import { modeOf } from '../src/core/linkmode.js';
import { PORT, handleRequest, pair, pcOf, devsOf, refreshMyRole, answerOffer, sendBack, tidyLinks, resetPairGuard, setPairFlow, deviceId, pairBack, forgetOld, oldRec, meshClient } from '../src/core/sync.js';
import { createStore } from '../src/core/store.js';

vi.mock('../src/core/desktop.js', () => ({ isDesktop: () => true })); // компьютер DEV — клиент связи (meshClient), как телефон DEV
const mkLS = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const mkApp = () => ({ store: createStore({ storage: mkLS() }), files: { ready: Promise.resolve(), list: () => [], get: () => undefined } });
const P = '/melete/v1/';
beforeEach(() => { globalThis.localStorage = mkLS(); setPairFlow(2); resetPairGuard(); });

describe('дубли принявшей стороны (peers)', () => {
  it('одно устройство (did) — одна запись, остаётся самая свежая', () => {
    const r = tidyPeers({ a: { name: 'SM-A145F', at: 100, did: 'x1' }, b: { name: 'SM-A145F', at: 300, did: 'x1' }, c: { name: 'SM-A145F', at: 200, did: 'x1' }, d: { name: 'Honor', at: 50, did: 'y2' } });
    expect(Object.keys(r.peers)).toEqual(['b', 'd']);
    expect(r.removed.sort()).toEqual(['a', 'c']);
  });
  it('старые записи без did склеиваются по имени (три раза «SM-A145F» → одна), общие имена — нет', () => {
    const r = tidyPeers({ a: { name: 'SM-A145F', at: 1 }, b: { name: 'SM-A145F', at: 3 }, c: { name: 'SM-A145F', at: 2 }, t1: { name: 'Телефон', at: 1 }, t2: { name: 'Телефон', at: 2 } });
    expect(Object.keys(r.peers).sort()).toEqual(['b', 't1', 't2']);
  });
  it('запись с did не склеивается с записью без did; мусор убирается; порядок сохраняется', () => {
    const r = tidyPeers({ a: { name: 'Honor', at: 1, did: 'h1' }, b: null, c: { name: 'Honor', at: 2 } });
    expect(Object.keys(r.peers)).toEqual(['a', 'c']);
    expect(r.removed).toEqual(['b']);
    expect(tidyPeers(undefined).peers).toEqual({});
  });
});

describe('дубли исходящих (devs / pc)', () => {
  it('два адреса с одним отпечатком — остаётся свежая запись', () => {
    const fp = 'ab'.repeat(32);
    const { ls, changed } = tidyOut({ devs: { 'https://192.168.1.5:53329': { addr: 'https://192.168.1.5:53329', fp, last: 10 }, 'https://192.168.1.9:53329': { addr: 'https://192.168.1.9:53329', fp, last: 99 }, 'https://192.168.1.7:53329': { addr: 'https://192.168.1.7:53329', fp: 'cd'.repeat(32) } } });
    expect(changed).toBe(true);
    expect(Object.keys(ls.devs).sort()).toEqual(['https://192.168.1.7:53329', 'https://192.168.1.9:53329']);
  });
  it('тот же отпечаток у компьютера (pc) — запись в devs лишняя; без дублей ничего не меняется', () => {
    const fp = 'ab'.repeat(32);
    const r = tidyOut({ pc: { addr: 'https://192.168.1.114:53329', fp }, devs: { x: { addr: 'x', fp } } });
    expect(r.ls.devs).toEqual({});
    const same = { pc: { fp: 'aa' }, devs: { x: { fp: 'bb' }, y: { fp: '' }, z: {} } };
    expect(tidyOut(same).changed).toBe(false);
  });
  it('tidyLinks() работает с melete.sync и сохраняет результат', () => {
    const fp = 'ab'.repeat(32);
    localStorage.setItem('melete.sync', JSON.stringify({ devs: { a: { addr: 'a', fp, last: 1 }, b: { addr: 'b', fp, last: 2 } } }));
    expect(tidyLinks()).toBe(true);
    expect(devsOf().map((d) => d.addr)).toEqual(['b']);
    expect(tidyLinks()).toBe(false);
  });
});

describe('«адрес устарел» и редкий фон', () => {
  it('нужны пять неудач подряд и больше суток без обмена', () => {
    const now = 10 * DAY;
    expect(isStale({ fails: STALE_FAILS, last: now - 2 * DAY }, now)).toBe(true);
    expect(isStale({ fails: STALE_FAILS, last: now - 3600000 }, now)).toBe(false);
    expect(isStale({ fails: 2, last: 0 }, now)).toBe(false);
    expect(isStale({ fails: STALE_FAILS, since: now - 2 * DAY }, now)).toBe(true);
    expect(isStale(null)).toBe(false);
  });
  it('после пяти неудач фон стучится раз в шесть часов', () => {
    expect(slowDown(STALE_FAILS - 1)).toBe(0);
    expect(slowDown(STALE_FAILS)).toBe(SLOW_MS);
  });
  it('прежний компьютер (old) читается и забывается', () => {
    localStorage.setItem('melete.sync', JSON.stringify({ old: { addr: 'https://192.168.1.114:53329', name: 'PC' } }));
    expect(oldRec().name).toBe('PC');
    forgetOld();
    expect(oldRec()).toBeNull();
  });
});

describe('роль pending', () => {
  it('pending — не выбираемая роль: пустые права, только /me, /roleans, /back', () => {
    expect(ROLES).not.toContain(PENDING);
    expect(roleOf({ role: 'pending' })).toBe('pending');
    expect(roleOf({ myRole: 'pending' })).toBe('pending');
    expect(roleToMode('pending')).toEqual({ rc: false, sync: false });
    expect(modeOf({ role: 'pending' })).toEqual({ rc: false, sync: false });
    const paths = ['sync', 'get', 'meta', 'setmeta', 'delete', 'put', 'ens', 'rc/cmd', 'ts/tasks', 'view', 'me', 'roleans', 'back', 'unknown'];
    const ok = paths.filter((x) => roleAllows('pending', P + x, { meta: { sent: true } }));
    expect(ok).toEqual(['me', 'roleans', 'back']);
    expect(ACCESS[P + 'back']).toEqual(['pending']);
  });
  it('/roleans доступен всем ролям (смена роли подтверждается), /back — только pending', () => {
    for (const r of ROLES) { expect(roleAllows(r, P + 'roleans')).toBe(true); expect(roleAllows(r, P + 'back')).toBe(false); }
  });
});

describe('рукопожатие: состояния и ответ', () => {
  it('принимающая сторона: decide → offered → active; смена роли — change', () => {
    expect(inState({ role: 'pending' })).toBe('decide');
    expect(inState({ role: 'pending', offer: 'own' })).toBe('offered');
    expect(inState({ role: 'own' })).toBe('active');
    expect(inState({ role: 'own', offer: 'view' })).toBe('change');
    expect(inState({ role: 'pending', offer: 'hacker' })).toBe('decide'); // чужое значение — не предложение
    expect(needDecision({ a: { role: 'pending' }, b: { role: 'own' }, c: { role: 'pending', offer: 'own' } }).map((x) => x.key)).toEqual(['a']);
  });
  it('подключившаяся сторона: waiting → answer → active', () => {
    expect(outState({ myRole: 'pending' })).toBe('waiting');
    expect(outState({ myRole: 'pending', myOffer: 'own' })).toBe('answer');
    expect(outState({ myRole: 'own' })).toBe('active');
    expect(outState({ myRole: 'own', myOffer: 'view' })).toBe('change');
    expect(outState({ myRole: 'own', myOffer: 'own' })).toBe('active');
  });
  it('ответ: роль берётся только из предложения; без предложения — ничего; отказ при первом подключении — забыть', () => {
    const p = { role: 'pending' };
    expect(applyAnswer(p, true)).toMatchObject({ ok: false, role: 'pending' });
    p.offer = 'receive'; p.offerAt = Date.now();
    expect(applyAnswer({ ...p }, false)).toMatchObject({ ok: true, gone: true });
    expect(applyAnswer(p, true)).toMatchObject({ ok: true, role: 'receive', gone: false });
    expect(p.role).toBe('receive'); expect(p.offer).toBeUndefined();
    const q = { role: 'own', offer: 'view', offerAt: Date.now() };
    expect(applyAnswer(q, false)).toMatchObject({ ok: true, role: 'own', gone: false }); // отказ от смены — прежняя роль
    expect(q.offer).toBeUndefined();
    const old = { role: 'pending', offer: 'own', offerAt: 1 };
    expect(applyAnswer(old, true, 1 + 8 * DAY).ok).toBe(false); // предложение протухло
  });
});

describe('обратный канал: проверка недоверенных данных', () => {
  const good = { ips: ['192.168.1.101'], port: 53329, fp: 'ab'.repeat(32), code: '123 456', name: 'SM-A145F', id: 'x1', ref: 'r1' };
  it('своя сеть, порт, отпечаток 64 hex и код из 6 цифр', () => {
    expect(validBack(good)).toMatchObject({ ips: ['192.168.1.101'], port: 53329, code: '123456' });
    expect(validBack({ ...good, ips: ['8.8.8.8'] })).toBeNull();
    expect(validBack({ ...good, ips: ['127.0.0.1'] })).toBeNull();
    expect(validBack({ ...good, ips: ['192.168.1.5/x'] })).toBeNull();
    expect(validBack({ ...good, port: 80 })).toBeNull();
    expect(validBack({ ...good, fp: 'zz' })).toBeNull();
    expect(validBack({ ...good, code: '12' })).toBeNull();
    expect(validBack(null)).toBeNull();
    expect(validBack({ ...good, name: '<b>x</b>' }).name).toBe('bx/b');
  });
});

describe('протокол: /pair → pending, /me, /roleans, /back', () => {
  const ctxOf = (extra = {}) => ({ app: mkApp(), mem: {}, code: '482913', name: 'Honor', ...extra });
  const pairBody = (o = {}) => ({ code: '482913', name: 'SM-A145F', id: 'did1', flow: 2, ...o });
  const req = (ctx, method, path, key, json, query = {}) => handleRequest(ctx, { method, path: P + path, query, key, json });

  it('новое устройство — pending: ничего не читает и не пишет, но /me отвечает', async () => {
    const c = ctxOf();
    const r = await req(c, 'POST', 'pair', '', pairBody());
    expect(r.status).toBe(200);
    expect(r.json.role).toBe('pending'); expect(r.json.flow).toBe(2);
    const key = r.json.key;
    expect(c.mem.peers[key]).toMatchObject({ role: 'pending', did: 'did1', flow: 2 });
    for (const p of ['sync', 'view', 'rc/cmd']) expect((await req(c, 'POST', p, key, {})).status).toBe(403);
    expect((await req(c, 'POST', 'put', key, { meta: { id: 'f', sent: true, size: 1 } })).status).toBe(403);
    expect(await req(c, 'GET', 'me', key)).toMatchObject({ status: 200, json: { role: 'pending' } });
  });
  it('клиент свою роль не присылает: поле role в /pair и в /roleans ничего не значит', async () => {
    const c = ctxOf();
    const r = await req(c, 'POST', 'pair', '', pairBody({ role: 'own' }));
    const key = r.json.key;
    expect(r.json.role).toBe('pending');
    // ответ «принять» без предложения — роль не появляется, даже если клиент называет роль
    const a = await req(c, 'POST', 'roleans', key, { accept: true, role: 'own' });
    expect(a.json).toMatchObject({ ok: false, role: 'pending' });
    expect(c.mem.peers[key].role).toBe('pending');
  });
  it('старый клиент (без flow) получает роль сразу — совместимость', async () => {
    const c = ctxOf();
    const r = await req(c, 'POST', 'pair', '', { code: '482913', name: 'Старый' });
    expect(r.json.role).toBe('own');
    expect(c.mem.peers[r.json.key].flow).toBeUndefined();
  });
  it('предложение → /me показывает offer → «принять» делает роль; «отказаться» — устройство забыто', async () => {
    const c = ctxOf();
    const key = (await req(c, 'POST', 'pair', '', pairBody())).json.key;
    c.mem.peers[key].offer = 'receive'; c.mem.peers[key].offerAt = Date.now(); // принимающая сторона выбрала (S.offerRole)
    expect((await req(c, 'GET', 'me', key)).json).toMatchObject({ role: 'pending', offer: 'receive', proposal: { role: 'receive' } });
    expect((await req(c, 'POST', 'roleans', key, { accept: true })).json).toMatchObject({ ok: true, role: 'receive' });
    expect(c.mem.peers[key].role).toBe('receive');
    expect((await req(c, 'GET', 'me', key)).json).toEqual({ role: 'receive' });
    const k2 = (await req(c, 'POST', 'pair', '', pairBody({ id: 'did2' }))).json.key;
    c.mem.peers[k2].offer = 'own'; c.mem.peers[k2].offerAt = Date.now();
    const no = await req(c, 'POST', 'roleans', k2, { accept: false });
    expect(no.json.gone).toBe(true);
    expect(c.mem.peers[k2]).toBeUndefined();
    expect((await req(c, 'GET', 'me', k2)).status).toBe(401); // ключ больше не действует
  });
  it('повторное сопряжение того же устройства заменяет запись, а не добавляет (три раза — одна)', async () => {
    const c = ctxOf(), gone = [];
    c.gone = (k) => gone.push(k);
    const k1 = (await req(c, 'POST', 'pair', '', pairBody())).json.key;
    const k2 = (await req(c, 'POST', 'pair', '', pairBody())).json.key;
    const k3 = (await req(c, 'POST', 'pair', '', pairBody())).json.key;
    expect(Object.keys(c.mem.peers)).toEqual([k3]);
    expect(gone).toEqual([k1, k2]);
    expect((await req(c, 'POST', 'pair', '', pairBody({ id: 'other' }))).status).toBe(200);
    expect(Object.keys(c.mem.peers).length).toBe(2);
  });
  it('/back: только из pending, один раз; данные проверяются; без обработчика — «off»', async () => {
    const calls = [];
    const c = ctxOf({ back: async (key, b) => { calls.push([key, b]); return { ok: true }; } });
    const key = (await req(c, 'POST', 'pair', '', pairBody())).json.key;
    const good = { ips: ['192.168.1.101'], port: 53329, fp: 'ab'.repeat(32), code: '654321', name: 'SM-A145F', ref: 'r1' };
    expect((await req(c, 'POST', 'back', key, { ...good, ips: ['8.8.8.8'] })).status).toBe(400);
    expect(calls.length).toBe(0);
    const ok = await req(c, 'POST', 'back', key, good);
    expect(ok.json.back).toBe('ok'); expect(calls.length).toBe(1);
    expect(calls[0][1]).toMatchObject({ ips: ['192.168.1.101'], code: '654321' });
    expect((await req(c, 'POST', 'back', key, good)).status).toBe(409); // второй раз — нет
    const c2 = ctxOf();
    const k2 = (await req(c2, 'POST', 'pair', '', pairBody())).json.key;
    expect((await req(c2, 'POST', 'back', k2, good)).json.back).toBe('off');
    // выдана роль — /back закрыт (роль)
    c.mem.peers[key].role = 'own';
    expect((await req(c, 'POST', 'back', key, good)).status).toBe(403);
  });
  it('код после сопряжения меняется (одноразовый)', async () => {
    let rotated = 0;
    const c = ctxOf({ rolePaired: () => { rotated++; } });
    await req(c, 'POST', 'pair', '', pairBody());
    expect(rotated).toBe(1);
  });
});

describe('клиент: pair() и ответы', () => {
  const FP = 'ab'.repeat(32);
  const server = (ctx, fp = FP, kind = 'phone', name = 'Samsung') => async (method, url, o = {}) => {
    const u = new URL(url);
    if (o.withFp) return { data: await server(ctx, fp, kind, name)(method, url, { ...o, withFp: false }), fp };
    if (u.pathname === '/melete/v1/hello') return { app: 'melete', v: 1, name, kind };
    const r = await handleRequest(ctx, { method, path: u.pathname, query: Object.fromEntries(u.searchParams), key: o.key || '', json: o.json ? JSON.parse(JSON.stringify(o.json)) : null });
    if (r.status >= 400) throw Object.assign(new Error('http ' + r.status), { status: r.status });
    return r.json;
  };
  const mk = () => ({ app: mkApp(), mem: {}, code: '111222', name: 'Samsung' });

  it('pair(): запись с myRole pending, метка ref, since; id устройства отправлен и постоянен', async () => {
    const ctx = mk();
    const d = await pair('192.168.1.101', '111222', 'Honor', server(ctx), { ref: 'r1' });
    expect(d).toMatchObject({ phone: true, myRole: 'pending', ref: 'r1' });
    expect(d.since).toBeGreaterThan(0);
    expect(Object.values(ctx.mem.peers)[0]).toMatchObject({ did: deviceId(), role: 'pending', ref: 'r1' });
    expect(deviceId()).toBe(deviceId());
    expect(modeOf(d)).toEqual({ rc: false, sync: false });
  });
  it('повторное сопряжение (потерян ответ, смена адреса) — одна запись по отпечатку', async () => {
    const ctx = mk();
    await pair('192.168.1.101', '111222', 'Honor', server(ctx));
    ctx.code = '333444';
    await pair('192.168.1.105', '333444', 'Honor', server(ctx));
    expect(devsOf().map((d) => d.addr)).toEqual(['https://192.168.1.105:' + PORT]);
    expect(Object.keys(ctx.mem.peers).length).toBe(1); // и у принявшей стороны — одна запись
  });
  it('отпечаток не тот, что ждали (QR / автопоиск / обратный канал) — ключ не сохраняется', async () => {
    const ctx = mk();
    await expect(pair('192.168.1.101', '111222', 'Honor', server(ctx), { fp: 'cd'.repeat(8) })).rejects.toMatchObject({ reason: 'tls' });
    expect(devsOf()).toEqual([]);
    ctx.code = '555666';
    await expect(pair('192.168.1.101', '555666', 'Honor', server(ctx), { fp: FP.slice(0, 8) })).resolves.toMatchObject({ fp: FP });
  });
  it('предложение приходит по /me (myOffer), «принять» делает роль, отказ — запись забыта', async () => {
    const ctx = mk(), H = server(ctx);
    const d = await pair('192.168.1.101', '111222', 'Honor', H);
    const key = Object.keys(ctx.mem.peers)[0];
    expect(await refreshMyRole(d.addr, H)).toBe('pending');
    ctx.mem.peers[key].offer = 'own'; ctx.mem.peers[key].offerAt = Date.now();
    expect(await refreshMyRole(d.addr, H)).toBe('pending');
    expect(outState(devsOf()[0])).toBe('answer');
    expect(devsOf()[0].myOffer).toBe('own');
    expect(await answerOffer(d.addr, true, H)).toMatchObject({ ok: true, role: 'own' });
    expect(devsOf()[0]).toMatchObject({ myRole: 'own' });
    expect(devsOf()[0].myOffer).toBeUndefined();
    expect(ctx.mem.peers[key].role).toBe('own');
    expect(modeOf(devsOf()[0])).toEqual({ rc: true, sync: true });
    // отказ при новом подключении
    ctx.code = '777888';
    const d2 = await pair('192.168.1.102', '777888', 'Honor', server(ctx, 'cd'.repeat(32)));
    const k2 = Object.keys(ctx.mem.peers).find((k) => ctx.mem.peers[k].role === 'pending');
    ctx.mem.peers[k2].offer = 'view'; ctx.mem.peers[k2].offerAt = Date.now();
    await refreshMyRole(d2.addr, server(ctx, 'cd'.repeat(32)));
    expect(await answerOffer(d2.addr, false, server(ctx, 'cd'.repeat(32)))).toMatchObject({ gone: true });
    expect(devsOf().map((x) => x.addr)).toEqual([d.addr]);
  });
  it('там забыли это устройство (401 на /me) — refreshMyRole сообщает «gone»', async () => {
    const ctx = mk(), H = server(ctx);
    const d = await pair('192.168.1.101', '111222', 'Honor', H);
    ctx.mem.peers = {};
    expect(await refreshMyRole(d.addr, H)).toBe('gone');
  });
  it('sendBack: пока свой приём выключен или адресов нет — «off», ничего не уходит; сообщает адрес, отпечаток и код', async () => {
    const sent = [];
    const H = async (m, url, o) => { sent.push([url, o]); return { back: 'ok' }; };
    const d = { addr: 'https://192.168.1.101:53329', key: 'k' };
    expect(await sendBack(d, { on: false }, 'r', 'Honor', H)).toBe('off');
    expect(await sendBack(d, { on: true, ips: [], code: '123456', fp: FP, port: 53329 }, 'r', 'Honor', H)).toBe('off');
    expect(sent.length).toBe(0);
    expect(await sendBack(d, { on: true, ips: ['192.168.1.114'], code: '123456', fp: FP, port: 53329 }, 'r1', 'Honor', H)).toBe('ok');
    expect(sent[0][0]).toBe('https://192.168.1.101:53329/melete/v1/back');
    expect(sent[0][1].key).toBe('k');
    expect(sent[0][1].json).toMatchObject({ ips: ['192.168.1.114'], port: 53329, fp: FP, code: '123456', ref: 'r1' });
    expect(await sendBack(d, { on: true, ips: ['1.1.1.1'], code: '1', fp: FP, port: 1 }, 'r', 'x', async () => { throw new Error('403'); })).toBe('off'); // старая версия
  });
  it('pairBack: принявшая сторона сама подключается в ответ; запись об устройстве, ссылка, метка; ответная запись — pending', async () => {
    const ctxA = { app: mkApp(), mem: {}, code: '246810', name: 'Honor' }; // устройство, у которого мы теперь подключаемся в ответ
    const memB = { peers: { kA: { role: 'pending', flow: 2 } } };
    const b = { ips: ['192.168.1.114'], port: 53329, fp: FP, code: '246810', ref: 'r9' };
    const r = await pairBack(b, 'kA', 'Samsung', memB, server(ctxA, FP, 'phone', 'Honor'));
    // связь «в ответ» — только в канале dev (meshClient); в pre её нет, и это норма (CI гоняет оба канала)
    if (!meshClient()) { expect(r).toEqual({ ok: false, reason: 'client' }); expect(devsOf()).toHaveLength(0); return; }
    expect(r.ok).toBe(true);
    expect(devsOf()).toHaveLength(1);
    expect(devsOf()[0]).toMatchObject({ name: 'Honor', rev: true, ref: 'r9', myRole: 'pending', fp: FP });
    expect(memB.peers.kA.out).toBe(devsOf()[0].addr);
    expect(Object.values(ctxA.mem.peers)[0]).toMatchObject({ role: 'pending', ref: 'r9', name: 'Samsung' });
    // неверный отпечаток или код — ничего не сохраняется
    globalThis.localStorage = mkLS();
    const bad = await pairBack({ ...b, fp: 'cd'.repeat(32) }, 'kA', 'Samsung', memB, server(ctxA, FP, 'phone', 'Honor'));
    expect(bad).toMatchObject({ ok: false, reason: 'tls' });
    expect(devsOf()).toEqual([]);
    expect(memB.peers.kA.back).toBe('fail');
  });
});
