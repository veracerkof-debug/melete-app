import { describe, it, expect, vi } from 'vitest';
import { prefetchPlan, soonSongs, createPrefetch } from '../src/core/prefetch.js';

const blob = (n) => ({ size: n });
describe('приоритетная отправка файлов песни', () => {
  it('план: главное аудио первым, затем ноты, затем дорожки; чужое не берётся', () => {
    const files = [
      { id: 'st1', kind: 'audio', type: 'audio/wav', blob: blob(900), stem: { src: 'a1' }, size: 900 },
      { id: 'tab', kind: 'tab', blob: blob(5), songs: ['s1'], size: 5 },
      { id: 'a1', kind: 'audio', type: 'audio/mpeg', blob: blob(1000), songs: ['s1'], size: 1000 },
      { id: 'x', kind: 'audio', type: 'audio/mpeg', blob: blob(1), songs: ['s2'], size: 1 },
    ];
    expect(prefetchPlan(files, ['s1']).map((r) => r.id)).toEqual(['a1', 'tab', 'st1']);
    expect(prefetchPlan(files, [])).toEqual([]);
  });
  it('скоро: цель дня и три последние песни', () => {
    const ss = [{ songId: 'a', start: 1 }, { songId: 'b', start: 5 }, { songId: 'c', start: 3 }, { songId: 'd', start: 2 }, { songId: 'b', start: 9 }];
    expect(soonSongs(ss, 'g')).toEqual(['g', 'b', 'c', 'd']);
  });
  it('нет подключённого компьютера — ничего не отправляется', () => {
    const H = vi.fn();
    const p = createPrefetch({ files: { list: () => [] }, store: { sessions: () => [], songs: () => [], state: { settings: {} } } }, { H });
    expect(p.request(['s1'], { urgent: true })).toBe(false);
    expect(H).not.toHaveBeenCalled();
  });
});

describe('отправка: только недостающее', () => {
  it('файл, которого на компьютере нет, уходит кусками; который есть — нет', async () => {
    const mem = {}; globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
    mem['melete.sync'] = JSON.stringify({ pc: { addr: 'https://10.0.0.5:53329', key: 'k', v: 3, fp: 'aa', role: 'own', mode: { rc: true, sync: true } } });
    const fb = (n) => new Blob([new Uint8Array(n)]);
    const files = [
      { id: 'have', kind: 'audio', type: 'audio/mpeg', name: 'h', songs: ['s1'], blob: fb(10), size: 10 },
      { id: 'new', kind: 'audio', type: 'audio/mpeg', name: 'n', songs: ['s1'], blob: fb(20), size: 20 },
    ];
    const calls = [];
    const H = async (m, url, o) => {
      calls.push(m + ' ' + url.replace(/^https:\/\/[^/]+/, ''));
      if (m === 'GET') { if (url.includes('id=new')) throw Object.assign(new Error('404'), { status: 404 }); return {}; }
      return { done: true };
    };
    const app = { files: { list: (k) => (k === 'audio' ? files : []), noDb: false }, store: { sessions: () => [], songs: () => [], state: { settings: {} } } };
    const p = createPrefetch(app, { H });
    expect(p.request(['s1'], { reason: 'start', urgent: true })).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(calls.filter((c) => c.startsWith('POST')).length).toBe(1);
    expect(calls.some((c) => c.includes('id=have'))).toBe(true);
  });
});
