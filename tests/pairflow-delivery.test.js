// Доставка предложения роли (слово автора 29.11.2026, сборка 384: «предложено own» четыре раза, ни одного ответа): подключившийся
// сам спрашивает принимающего по уже установленному каналу (/me, поле proposal), ответный канал не нужен; предложение лежит у
// принимающего, пока его не приняли, не отклонили и оно не устарело; состояние «ждёт решения» хранится и переживает потерю окна и перезапуск.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { handleRequest, pair, devsOf, refreshMyRole, answerOffer, resetPairGuard, setPairFlow, createSyncClient } from '../src/core/sync.js';
import { outState, inState, OFFER_TTL } from '../src/core/pairflow.js';
import { createStore } from '../src/core/store.js';

vi.mock('../src/core/desktop.js', () => ({ isDesktop: () => true }));
const mkLS = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const mkApp = () => ({ store: createStore({ storage: mkLS() }), files: { ready: Promise.resolve(), list: () => [], get: () => undefined } });
const FP = 'ab'.repeat(32);
beforeEach(() => { globalThis.localStorage = mkLS(); setPairFlow(2); resetPairGuard(); });

// «Сеть» между двумя устройствами: ответного канала у принимающего нет (ctx.back не задан), клиент ходит только на ключ
const wire = (ctx) => async (method, url, o = {}) => {
  const u = new URL(url);
  if (o.withFp) return { data: await wire(ctx)(method, url, { ...o, withFp: false }), fp: FP };
  if (u.pathname === '/melete/v1/hello') return { app: 'melete', v: 1, name: 'Samsung', kind: 'phone' };
  const r = await handleRequest(ctx, { method, path: u.pathname, query: Object.fromEntries(u.searchParams), key: o.key || '', json: o.json ? JSON.parse(JSON.stringify(o.json)) : null });
  if (r.status >= 400) throw Object.assign(new Error('http ' + r.status), { status: r.status });
  return r.json;
};
const setup = async () => {
  const answers = [];
  const ctx = { app: mkApp(), mem: {}, code: '111222', name: 'Samsung', answered: (name, how, role) => { if (how !== 'none') answers.push([name, how, role]); } };
  const H = wire(ctx);
  const d = await pair('192.168.1.101', '111222', 'Honor MTN-NX1', H);
  const key = Object.keys(ctx.mem.peers)[0];
  // как S.offerRole: предложение лежит у принимающего
  const offer = (role, at = Date.now()) => { ctx.mem.peers[key].offer = role; ctx.mem.peers[key].offerAt = at; };
  return { ctx, H, d, key, offer, answers };
};

describe('доставка предложения роли без обратного канала', () => {
  it('клиент сам спрашивает /me (опрос), предложение появляется и ждёт ответа', async () => {
    const { ctx, H, offer } = await setup();
    expect(ctx.back).toBeUndefined(); // обратного канала нет совсем
    const client = createSyncClient(mkApp(), { H });
    await client.pollRoles(true);
    expect(devsOf()[0].myOffer).toBeUndefined();
    expect(outState(devsOf()[0])).toBe('waiting'); // «Ждём, пока «X» выберет права»
    offer('own');
    await client.pollRoles(true);
    expect(devsOf()[0].myOffer).toBe('own');
    expect(outState(devsOf()[0])).toBe('answer'); // «Устройство предлагает: …»
  });
  it('/me отдаёт proposal { role, at } (и offer — для прежних версий)', async () => {
    const { H, d, offer } = await setup();
    const at = Date.now() - 1000; offer('control', at);
    const r = await H('GET', d.addr + '/melete/v1/me', { key: devsOf()[0].key });
    expect(r).toMatchObject({ role: 'pending', offer: 'control', proposal: { role: 'control', at } });
  });
  it('потеря окна и перезапуск: предложение хранится, после нового опроса оно на месте', async () => {
    const { H, offer } = await setup();
    offer('view');
    await refreshMyRole(devsOf()[0].addr, H);
    // окно закрыли, не ответив; приложение перезапущено — данные читаются из хранилища заново, новый клиент спрашивает ещё раз
    const again = createSyncClient(mkApp(), { H });
    expect(outState(devsOf()[0])).toBe('answer');
    await again.pollRoles(true);
    expect(devsOf()[0].myOffer).toBe('view');
    expect(outState(devsOf()[0])).toBe('answer');
  });
  it('повторное «own» не плодит предложений: одно предложение, новое заменяет прежнее', async () => {
    const { ctx, H, key, offer } = await setup();
    offer('own'); offer('own'); offer('view'); offer('own');
    expect(Object.keys(ctx.mem.peers).length).toBe(1);
    await refreshMyRole(devsOf()[0].addr, H);
    expect(devsOf()[0].myOffer).toBe('own');
    offer('receive'); // заменили, пока окно было открыто
    await refreshMyRole(devsOf()[0].addr, H);
    expect(devsOf()[0].myOffer).toBe('receive');
    expect(inState(ctx.mem.peers[key])).toBe('offered');
  });
  it('принять: у обеих сторон роль, принимающий узнаёт «принято»', async () => {
    const { ctx, H, key, offer, answers } = await setup();
    offer('own');
    await refreshMyRole(devsOf()[0].addr, H);
    expect(await answerOffer(devsOf()[0].addr, true, H)).toMatchObject({ ok: true, role: 'own' });
    expect(ctx.mem.peers[key].role).toBe('own');
    expect(devsOf()[0]).toMatchObject({ myRole: 'own' });
    expect(devsOf()[0].myOffer).toBeUndefined();
    expect(answers).toEqual([['Honor MTN-NX1', 'accepted', 'own']]);
    expect(outState(devsOf()[0])).toBe('active');
  });
  it('отказаться: устройства забывают друг друга, принимающий узнаёт об отказе', async () => {
    const { ctx, H, offer, answers } = await setup();
    offer('view');
    await refreshMyRole(devsOf()[0].addr, H);
    expect(await answerOffer(devsOf()[0].addr, false, H)).toMatchObject({ gone: true });
    expect(devsOf()).toEqual([]);
    expect(Object.keys(ctx.mem.peers)).toEqual([]);
    expect(answers[0].slice(1)).toEqual(['declined', 'pending']);
  });
  it('устаревание: предложение старше недели снимается при опросе; ответ на устаревшее — «нет предложения», клиент его забывает', async () => {
    const { ctx, H, key, offer, answers } = await setup();
    offer('own', Date.now() - OFFER_TTL - 1000);
    await refreshMyRole(devsOf()[0].addr, H);
    expect(devsOf()[0].myOffer).toBeUndefined();
    expect(ctx.mem.peers[key].offer).toBeUndefined();
    offer('own');
    await refreshMyRole(devsOf()[0].addr, H);
    ctx.mem.peers[key].offerAt = Date.now() - OFFER_TTL - 1000; // пока окно висело, предложение устарело
    const r = await answerOffer(devsOf()[0].addr, true, H);
    expect(r).toMatchObject({ ok: false, role: 'pending' });
    expect(devsOf()[0].myOffer).toBeUndefined();
    expect(answers.length).toBe(0); // принимающему ни «принято», ни «отказ»
  });
  it('предложение снято принимающим — клиент убирает его при следующем опросе', async () => {
    const { ctx, H, key, offer } = await setup();
    offer('own');
    await refreshMyRole(devsOf()[0].addr, H);
    delete ctx.mem.peers[key].offer; delete ctx.mem.peers[key].offerAt;
    await refreshMyRole(devsOf()[0].addr, H);
    expect(devsOf()[0].myOffer).toBeUndefined();
  });
  it('ответ не дошёл (сеть): предложение остаётся, ответить можно ещё раз', async () => {
    const { H, offer } = await setup();
    offer('own');
    await refreshMyRole(devsOf()[0].addr, H);
    const down = async () => { throw Object.assign(new Error('x'), { reason: 'unreachable' }); };
    expect(await answerOffer(devsOf()[0].addr, true, down)).toBeNull();
    expect(devsOf()[0].myOffer).toBe('own');
    expect(await answerOffer(devsOf()[0].addr, true, H)).toMatchObject({ ok: true, role: 'own' });
  });
  it('опрос не удался: причина запоминается в записи (и в журнале), следующий удачный — стирает', async () => {
    const { H, offer } = await setup();
    const down = async () => { throw Object.assign(new Error('x'), { reason: 'unreachable' }); };
    expect(await refreshMyRole(devsOf()[0].addr, down)).toBeNull();
    expect(devsOf()[0].pollErr).toBe('unreachable');
    offer('own');
    await refreshMyRole(devsOf()[0].addr, H);
    expect(devsOf()[0].pollErr).toBeUndefined();
    expect(devsOf()[0].myOffer).toBe('own');
  });
});
