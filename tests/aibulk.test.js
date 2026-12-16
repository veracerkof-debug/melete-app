import { describe, it, expect } from 'vitest';
import { cleanQueries, answerQueries } from '../src/core/ai/queries.js';
import { clean } from '../src/core/ai/config.js';
import { parseResponse } from '../src/core/ai/provider.js';
import { buildSystem } from '../src/core/ai/context.js';

const songs = Array.from({ length: 1000 }, (_, i) => ({ id: 's' + i, title: 'Песня ' + i, artist: i % 2 ? 'Иванов' : 'Петров', notes: 'Куплет ' + i }));
const cfg = (a) => clean({ on: true, access: a });
describe('нейросеть: много песен', () => {
  it('тексты — только при разрешении «Тексты», и только вместе с «Песни»', () => {
    const q = cleanQueries([{ q: 'songtext', ids: ['s1', 's2'] }]);
    expect(q[0].ids).toEqual(['s1', 's2']);
    expect(answerQueries(q, { songs }, cfg({ songs: 'read' }))).toContain('НЕТ ДОСТУПА');
    expect(answerQueries(q, { songs }, cfg({ songs: 'read', text: 'read' }))).toContain('Куплет 1');
    expect(answerQueries(q, { songs }, cfg({ text: 'read' }))).toContain('нужна ещё');
  });
  it('не больше 40 песен за запрос; пустой список отброшен', () => {
    expect(cleanQueries([{ q: 'songtext', ids: Array.from({ length: 60 }, (_, i) => 'x' + i) }])[0].ids.length).toBe(40);
    expect(cleanQueries([{ q: 'songtext' }])).toEqual([]);
  });
  it('список песен — постранично и с отбором', () => {
    const c = cfg({ songs: 'read' });
    expect(answerQueries(cleanQueries([{ q: 'songs', from: 401 }]), { songs }, c)).toContain('s400 ');
    expect(answerQueries(cleanQueries([{ q: 'songs', like: 'петров' }]), { songs }, c)).toContain('Петров');
  });
  it('оборванный ответ помечается; инструкция знает про тексты', () => {
    expect(parseResponse({ format: 'anthropic' }, 200, { content: [{ type: 'text', text: 'ab' }], stop_reason: 'max_tokens' }).cut).toBe(true);
    expect(buildSystem(cfg({ songs: 'write', text: 'read' }))).toContain('songtext');
    expect(buildSystem(cfg({ songs: 'write' }))).not.toContain('songtext');
  });
});

import { addSongs, emptySong } from '../src/core/library.js';
describe('импорт сотен песен', () => {
  it('addSongs пишет состояние один раз', () => {
    let saves = 0; const store = { now: () => 1, state: { songs: [], settings: {} }, save: () => { saves++; } };
    const n = addSongs(store, Array.from({ length: 1500 }, (_, i) => ({ ...emptySong({}), title: 'П' + i, notes: 'x' })).concat([{ title: ' ' }]));
    expect(n).toBe(1500); expect(saves).toBe(1); expect(store.state.songs.length).toBe(1500);
  });
  it('все песни с текстом — порциями с готовым запросом продолжения; пометки языка и аккордов в шапке', () => {
    const big = Array.from({ length: 40 }, (_, i) => ({ id: 'b' + i, title: 'Б' + i, artist: 'А', notes: '[Куплет РУ]\n[Am] ' + 'слово '.repeat(2500) + '\n[Куплет UZ]\nso\u02bbz' }));
    const c = cfg({ songs: 'read', text: 'read' }), q = cleanQueries([{ q: 'songtext', all: true }]);
    expect(q[0]).toEqual({ q: 'songtext', all: true, from: 1 });
    const a = answerQueries(q, { songs: big }, c);
    expect(a).toContain('языки: ru,uz');
    expect(a).toContain('аккордов: 1');
    const m = a.match(/"from":(\d+)\}/);
    expect(m).toBeTruthy();
    const a2 = answerQueries(cleanQueries([{ q: 'songtext', all: true, from: +m[1] }]), { songs: big }, c);
    expect(a2).toContain('=== b' + m[1]);
    expect(answerQueries(cleanQueries([{ q: 'songtext', all: true, from: 40 }]), { songs: big }, c)).toContain('ПОСЛЕДНЯЯ ПОРЦИЯ');
  });
  it('в списке песен — число аккордов и языки: «где нет аккордов» видно без чтения текстов', () => {
    const l = [{ id: 'a', title: 'А', notes: '[Куплет EN]\nla la' }, { id: 'b', title: 'Б', notes: '[Am] x [G]' }, { id: 'c', title: 'В' }];
    const a = answerQueries(cleanQueries([{ q: 'songs' }]), { songs: l }, cfg({ songs: 'read' }));
    expect(a).toMatch(/a \| А .*\| да \| 0 \| en/);
    expect(a).toMatch(/b \| Б .*\| да \| 2 \| —/);
    expect(a).toMatch(/c \| В .*\| нет \| — \| —/);
  });
});
