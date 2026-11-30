// Иерархия устройств (30.11.2026): главное раздаёт всё, зависимое (роль follow) берёт; наверх идут одни занятия.
import { describe, it, expect } from 'vitest';
import { applyParts, pickParts } from '../src/core/backupparts.js';
import { roleAllows, roleToMode, canSend, isFollow } from '../src/core/roles.js';
import { partsFor, SYNC_PARTS } from '../src/core/sync.js';

const song = (id, t = 1) => ({ id, title: id, updatedAt: t });
const ses = (id, t = 1) => ({ id, updatedAt: t, min: 10 });
const st = (o = {}) => ({ songs: [], sessions: [], events: [], settings: { updatedAt: 0 }, updatedAt: 0, ...o });

describe('иерархия: зависимое устройство', () => {
  it('роль follow: берёт и отдаёт занятия, но не правит и не удаляет у главного', () => {
    const P = '/melete/v1/';
    for (const ok of ['sync', 'get', 'meta', 'rc/x', 'view', 'me']) expect(roleAllows('follow', P + ok, {}), ok).toBe(true);
    for (const no of ['setmeta', 'delete', 'put', 'ens', 'ts/x']) expect(roleAllows('follow', P + no, { meta: { sent: true } }), no).toBe(false);
    expect(roleToMode('follow')).toEqual({ rc: true, sync: true });
    expect(canSend('follow')).toBe(false);
    expect(isFollow({ role: 'follow' })).toBe(true); expect(isFollow({ myRole: 'follow' })).toBe(true); expect(isFollow({})).toBe(false);
  });
  it('настройки идут и зависимому', () => {
    expect(partsFor({ role: 'follow' })).toEqual(SYNC_PARTS);
    expect(partsFor({ role: 'view' })).not.toContain('settings');
  });
  it('зеркало: песни и события заменяются главными, занятия объединяются', () => {
    const dep = st({ songs: [song('own1'), song('both')], sessions: [ses('d1')], events: [{ id: 'e0', updatedAt: 1 }] });
    const main = st({ songs: [song('both', 5), song('m1')], sessions: [ses('m1')], events: [{ id: 'e1', updatedAt: 1 }] });
    const out = applyParts(dep, pickParts(main, SYNC_PARTS, { sync: true }), SYNC_PARTS, { fresh: true, now: 10, mirror: true });
    expect(out.songs.map((x) => x.id).sort()).toEqual(['both', 'm1']);
    expect(out.songs.find((x) => x.id === 'both').updatedAt).toBe(5);
    expect(out.events.map((x) => x.id)).toEqual(['e1']);
    expect(out.sessions.map((x) => x.id).sort()).toEqual(['d1', 'm1']);
  });
  it('без зеркала (обычное своё устройство) — всё объединяется, как раньше', () => {
    const dep = st({ songs: [song('own1')] }), main = st({ songs: [song('m1')] });
    const out = applyParts(dep, pickParts(main, SYNC_PARTS, { sync: true }), SYNC_PARTS, { fresh: true, now: 10 });
    expect(out.songs.map((x) => x.id).sort()).toEqual(['m1', 'own1']);
  });
  it('пустой главный не стирает рабочее зависимое', () => {
    const dep = st({ songs: [song('a')], sessions: [ses('d1')] });
    const out = applyParts(dep, pickParts(st(), SYNC_PARTS, { sync: true }), SYNC_PARTS, { fresh: true, now: 10, mirror: true });
    expect(out.songs.map((x) => x.id)).toEqual(['a']);
  });
});
