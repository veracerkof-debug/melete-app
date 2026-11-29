// Сопряжение, принятое самим Java (MeshServer.pairNative): страница записывает его через acceptPair
import { describe, it, expect } from 'vitest';
import { acceptPair, handleRequest, resetPairGuard } from '../src/core/sync.js';

const mk = () => ({ app: {}, mem: { peers: {} }, code: '123456', name: 'Тест', pairRole: () => 'own' });

describe('acceptPair', () => {
  it('flow 2 — роль pending, запись с id и ref', () => {
    const ctx = mk();
    expect(acceptPair(ctx, { key: 'k'.repeat(32), name: 'Honor', id: 'abc123', flow: 2, ref: 'r1', via: 'QR', native: true, lag: 40 })).toBe('pending');
    expect(ctx.mem.peers['k'.repeat(32)]).toMatchObject({ name: 'Honor', role: 'pending', did: 'abc123', flow: 2, ref: 'r1' });
  });
  it('старый клиент (без flow) — роль, выданная Java (nrole)', () => {
    const ctx = mk();
    expect(acceptPair(ctx, { key: 'a', name: 'Старый', nrole: 'own' })).toBe('own');
    expect(ctx.mem.peers.a.role).toBe('own');
  });
  it('то же устройство (id) заменяет прежнюю запись', () => {
    const ctx = mk(); ctx.mem.peers = { old: { name: 'Honor', did: 'abc123', role: 'own' } };
    acceptPair(ctx, { key: 'new', name: 'Honor', id: 'abc123', flow: 2 });
    expect(Object.keys(ctx.mem.peers)).toEqual(['new']);
  });
  it('/pair через страницу: роль из тела запроса не читается', async () => {
    resetPairGuard();
    const ctx = mk();
    const r = await handleRequest(ctx, { method: 'POST', path: '/melete/v1/pair', json: { code: '123456', name: 'Хитрый', role: 'admin', nrole: 'admin', native: true } });
    expect(r.status).toBe(200);
    expect(r.json.role).toBe('own');
    expect(ctx.mem.peers[r.json.key].role).toBe('own');
  });
});
