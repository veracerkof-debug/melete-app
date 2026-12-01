import { describe, it, expect } from 'vitest';
import { createStore } from '../src/core/store.js';
import { archiveSongs } from '../src/core/library.js';
import { songsContext } from '../src/core/ai/context.js';

const mem = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };
const mk = () => {
  let t = 1000;
  const store = createStore({ storage: mem(), now: () => t });
  store.state.songs.push({ id: 'a', title: 'Новая', notes: 'x', updatedAt: 1 }, { id: 'b', title: 'Старая', notes: 'y', updatedAt: 1 }, { id: 'c', title: 'Удалённая', deleted: true, updatedAt: 1 });
  return { store, tick: () => (t += 10) };
};

describe('архив песен', () => {
  it('в архив и обратно: список и архив делятся, данные целы, песня остаётся доступной по id', () => {
    const { store } = mk();
    expect(archiveSongs(store, ['b'])).toBe(1);
    expect(store.activeSongs().map((s) => s.id)).toEqual(['a']);
    expect(store.archivedSongs().map((s) => s.id)).toEqual(['b']);
    expect(store.songs().length).toBe(2); // статистика и занятия видят все песни
    expect(store.songById('b').notes).toBe('y');
    expect(archiveSongs(store, ['b'])).toBe(0); // повтор ничего не меняет
    expect(archiveSongs(store, ['b'], false)).toBe(1);
    expect(store.archivedSongs()).toEqual([]);
    expect('archived' in store.songById('b')).toBe(false);
  });
  it('неизвестные и удалённые id пропускаются; отметка времени для синхронизации', () => {
    const { store } = mk();
    expect(archiveSongs(store, ['zz', 'c', 'a'])).toBe(1);
    expect(store.songById('a').updatedAt).toBeGreaterThan(1);
  });
  it('помощник не видит архивные песни', () => {
    const { store } = mk(); archiveSongs(store, ['b']);
    const a = songsContext(store.state.songs);
    expect(a).toContain('Новая'); expect(a).not.toContain('Старая');
  });
});

import { isArchived, activeSongs } from '../src/core/library.js';
describe('activeSongs для выборов', () => {
  const l = [{ id: 'a' }, { id: 'b', archived: true }, { id: 'c', archived: true }];
  it('архивные скрыты, выбранные остаются', () => {
    expect(isArchived(l[1])).toBe(true); expect(isArchived(l[0])).toBe(false); expect(isArchived(null)).toBe(false);
    expect(activeSongs(l).map((s) => s.id)).toEqual(['a']);
    expect(activeSongs(l, ['c']).map((s) => s.id)).toEqual(['a', 'c']);
    expect(activeSongs(null)).toEqual([]);
  });
});
