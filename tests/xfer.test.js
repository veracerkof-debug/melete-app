// Обмен файлами телефон ↔ компьютер (14.12.2026): протокол «предложение → подтверждение → куски», сборка файла из кусков,
// возобновление после обрыва, ошибки, санитизация имён; петля отправитель ↔ настоящий обработчик получателя (sync.js: handleRequest)
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { safeName, uniqueNames, classify, makeOffer, validOffer, createInbox, progressOf, chunksOf, b64, XCHUNK, MAX_ITEMS, PENDING_MAX, WAIT_MS, IDLE_MS } from '../src/core/xfer.js';
import { hasItem, recOf, xferHandle } from '../src/core/xin.js';
import { createSend, recItem, fileItem, packItem } from '../src/core/xsend.js';
import { handleRequest } from '../src/core/sync.js';
import { roleAllows } from '../src/core/roles.js';
import { createStore } from '../src/core/store.js';

const mkLS = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const mkFiles = () => {
  const all = new Map();
  return { ready: Promise.resolve(), list: (k) => [...all.values()].filter((r) => (k === 'audio' ? !r.kind || r.kind === 'audio' : r.kind === k)), get: (id) => all.get(id), add: async (rec) => { all.set(rec.id, rec); return true; }, remove: async (id) => { all.delete(id); }, save: async () => {}, all };
};
const bytes = (n, seed = 1) => { const u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = (i * 31 + seed) & 255; return u; };
const same = async (blob, u8) => { const a = new Uint8Array(await blob.arrayBuffer()); return a.length === u8.length && a.every((v, i) => v === u8[i]); };

describe('имена файлов', () => {
  it('только имя, без пути, управляющих знаков и знаков направления', () => {
    expect(safeName('../../etc/passwd')).toBe('passwd');
    expect(safeName('C:\\Users\\a\\song.mp3')).toBe('song.mp3');
    expect(safeName('a\u0000b\u001f.wav')).toBe('ab.wav');
    expect(safeName('song\u202Egpj.exe')).toBe('songgpj.exe'); // подмена видимого расширения
    expect(safeName('a<b>c:d"e|f?g*.pdf')).toBe('a_b_c_d_e_f_g_.pdf');
    expect(safeName('  ..hidden. ')).toBe('hidden');
    expect(safeName('..')).toBe('file');
    expect(safeName('', 'x')).toBe('x');
    expect(safeName(null)).toBe('file');
  });
  it('зарезервированные имена Windows и длина (расширение сохраняется)', () => {
    expect(safeName('CON')).toBe('_CON');
    expect(safeName('nul.txt')).toBe('_nul.txt');
    expect(safeName('com1.mid')).toBe('_com1.mid');
    expect(safeName('console.txt')).toBe('console.txt');
    const long = safeName('я'.repeat(300) + '.flac');
    expect(long.length).toBe(120);
    expect(long.endsWith('.flac')).toBe(true);
  });
  it('одинаковые имена различаются', () => {
    expect(uniqueNames(['a.mp3', 'A.mp3', 'a.mp3', 'b'])).toEqual(['a.mp3', 'A (2).mp3', 'a (3).mp3', 'b']);
  });
});

describe('вид файла', () => {
  it('по имени и типу', () => {
    expect(classify('x.melete')).toEqual({ kind: 'melete' });
    expect(classify('score.PDF')).toEqual({ kind: 'tab', fmt: 'pdf', ext: 'pdf' });
    expect(classify('doc', 'application/pdf').kind).toBe('tab');
    expect(classify('song.gp')).toEqual({ kind: 'tab', fmt: 'score', ext: 'gp' });
    expect(classify('a.mid').kind).toBe('midi');
    expect(classify('p.als')).toEqual({ kind: 'daw', fmt: 'als' });
    expect(classify('v.mp4')).toEqual({ kind: 'audio', video: true });
    expect(classify('r.m4a')).toEqual({ kind: 'audio' });
    expect(classify('noext', 'audio/webm')).toEqual({ kind: 'audio' });
    expect(classify('setup.exe')).toBe(null);
    expect(classify('photo.heic', 'image/heic')).toBe(null);
  });
});

describe('предложение', () => {
  it('отправитель: имена чистятся и различаются, размеры и виды проверяются', () => {
    const o = makeOffer([{ name: 'a/b.mp3', size: 3, kind: 'audio', type: 'audio/mpeg', ref: 'r1', x: { fmt: 'pdf', dur: 5, video: true, evil: '<x>' } }, { name: 'b.mp3', size: 5, kind: 'audio' }]);
    expect(o.items.map((w) => w.name)).toEqual(['b.mp3', 'b (2).mp3']);
    expect(o.total).toBe(8);
    expect(o.items[0].x).toEqual({ fmt: 'pdf', dur: 5, video: true });
    expect(() => makeOffer([])).toThrow('empty');
    expect(() => makeOffer([{ name: 'x.exe', size: 1, kind: 'exe' }])).toThrow('type');
    expect(() => makeOffer([{ name: 'x.mp3', size: -1, kind: 'audio' }])).toThrow('size');
    expect(() => makeOffer(Array.from({ length: MAX_ITEMS + 1 }, () => ({ name: 'a.mp3', size: 1, kind: 'audio' })))).toThrow('many');
  });
  it('получатель не верит данным: размеры, тип, вид, .melete только с таким расширением, ref', () => {
    expect(validOffer(null)).toBe(null);
    expect(validOffer({ items: [] })).toBe(null);
    expect(validOffer({ items: [{ name: 'a.mp3', size: 1.5, kind: 'audio' }] })).toBe(null);
    expect(validOffer({ items: [{ name: 'a.mp3', size: 2 ** 40, kind: 'audio' }] })).toBe(null);
    expect(validOffer({ items: [{ name: 'run.exe', size: 1, kind: 'zzz' }] })).toBe(null);
    const v = validOffer({ items: [{ name: '../x.mp3', size: 3, kind: 'audio', type: 'text/html; x', ref: '../../a' }, { name: 'list.melete', size: 2, kind: 'melete' }, { name: 'virus.pdf', size: 1, kind: 'melete' }] });
    expect(v.map((w) => [w.i, w.name, w.kind, w.type, w.ref])).toEqual([[0, 'x.mp3', 'audio', '', undefined], [1, 'list.melete', 'melete', '', undefined], [2, 'virus.pdf', 'tab', '', undefined]]);
  });
  it('ход и куски', () => {
    expect(progressOf([{ size: 100, got: 50 }, { size: 100, got: 100 }])).toEqual({ done: 150, total: 200, pct: 75 });
    expect(progressOf([])).toEqual({ done: 0, total: 0, pct: 0 });
    expect(chunksOf(0)).toBe(1); expect(chunksOf(XCHUNK)).toBe(1); expect(chunksOf(XCHUNK + 1)).toBe(2);
  });
});

describe('приём: состояние', () => {
  let T, inbox;
  beforeEach(() => { T = 1000; inbox = createInbox({ now: () => T }); });
  const offer = (items) => ({ v: 1, items });
  it('куски по порядку, сборка, возобновление с байта, лишнее отвергается', async () => {
    const data = bytes(10);
    const { oid } = inbox.add('K', 'Телефон', offer([{ name: 'a.wav', size: 10, kind: 'audio' }, { name: 'b.wav', size: 4, kind: 'audio' }]));
    expect(inbox.chunk(oid, 'K', 0, 0, data.subarray(0, 4))).toEqual({ stop: 'wait' }); // без «Принять» — ничего
    inbox.answer(oid, true);
    expect(inbox.chunk(oid, 'X', 0, 0, data)).toEqual({ gone: true }); // чужой ключ
    expect(inbox.chunk(oid, 'K', 0, 0, data.subarray(0, 4))).toEqual({ got: 4 });
    expect(inbox.chunk(oid, 'K', 0, 0, data.subarray(0, 4))).toEqual({ got: 4, order: true }); // повтор после обрыва — с какого продолжить
    expect(inbox.status(oid, 'K').got).toEqual([4, 0]);
    const r = inbox.chunk(oid, 'K', 0, 4, data.subarray(4));
    expect(r.done).toBe(true);
    expect(await same(r.blob, data)).toBe(true);
    inbox.settle(oid, 0, true);
    expect(inbox.get(oid).state).toBe('accepted');
    expect(inbox.chunk(oid, 'K', 1, 0, bytes(5))).toEqual({ error: 'size' }); // больше заявленного
    inbox.settle(oid, 1, true);
    expect(inbox.get(oid).items.map((x) => x.st)).toEqual(['done', 'fail']);
    expect(inbox.get(oid).state).toBe('done');
    expect(inbox.chunk(oid, 'K', 7, 0, bytes(1))).toEqual({ stop: 'done' });
  });
  it('отказ, отмена, уже есть, пустой файл', () => {
    const a = inbox.add('K', 'A', offer([{ name: 'a.wav', size: 3, kind: 'audio' }]));
    inbox.answer(a.oid, false);
    expect(inbox.status(a.oid, 'K').state).toBe('declined');
    expect(inbox.chunk(a.oid, 'K', 0, 0, bytes(3))).toEqual({ stop: 'declined' });
    const b = inbox.add('K', 'A', offer([{ name: 'a.wav', size: 3, kind: 'audio', ref: 'r1' }, { name: 'e.txt', size: 0, kind: 'tab' }]));
    inbox.answer(b.oid, true, (it) => it.ref === 'r1');
    expect(inbox.status(b.oid, 'K').have).toEqual([0]);
    expect(inbox.chunk(b.oid, 'K', 0, 0, bytes(3))).toEqual({ done: true, have: true });
    const z = inbox.chunk(b.oid, 'K', 1, 0, new Uint8Array(0));
    expect(z.done).toBe(true); expect(z.blob.size).toBe(0);
    const c = inbox.add('K', 'A', offer([{ name: 'a.wav', size: 3, kind: 'audio' }]));
    inbox.answer(c.oid, true);
    expect(inbox.cancel(c.oid, 'X')).toBe(false); // только свой
    expect(inbox.cancel(c.oid, 'K')).toBe(true);
    expect(inbox.chunk(c.oid, 'K', 0, 0, bytes(3))).toEqual({ stop: 'cancel' });
  });
  it('не больше трёх неотвеченных от одного; истечение ожидания и простоя', () => {
    for (let i = 0; i < PENDING_MAX; i++) expect(inbox.add('K', 'A', offer([{ name: 'a.wav', size: 1, kind: 'audio' }])).oid).toBeTruthy();
    expect(inbox.add('K', 'A', offer([{ name: 'a.wav', size: 1, kind: 'audio' }]))).toEqual({ error: 'many' });
    expect(inbox.add('L', 'B', offer([{ name: 'a.wav', size: 1, kind: 'audio' }])).oid).toBeTruthy(); // другое устройство — своя очередь
    expect(inbox.add('K', 'A', { items: [{ name: 'x', size: 1, kind: 'nope' }] })).toEqual({ error: 'offer' });
    T += WAIT_MS + 1;
    expect(inbox.pending()).toEqual([]);
    const { oid } = inbox.add('K', 'A', offer([{ name: 'a.wav', size: 4, kind: 'audio' }]));
    inbox.answer(oid, true);
    inbox.chunk(oid, 'K', 0, 0, bytes(2));
    T += IDLE_MS + 1;
    expect(inbox.status(oid, 'K').state).toBe('expired');
    expect(inbox.chunk(oid, 'K', 0, 2, bytes(2))).toEqual({ stop: 'expired' });
  });
});

describe('приём: запись медиатеки', () => {
  it('вид, имя и расширение нот, id из ref только если свободен', () => {
    const F = mkFiles();
    const blob = new Blob([bytes(5)]);
    const pdf = recOf({ name: 'Score.pdf', size: 5, type: 'application/pdf', kind: 'tab', ref: 'r1' }, blob, F, 7);
    expect(pdf).toMatchObject({ id: 'r1', kind: 'tab', name: 'Score', ext: 'pdf', fmt: 'pdf', created: 7, songs: [] });
    F.all.set('r1', { id: 'r1', size: 5 });
    expect(recOf({ name: 'a.wav', size: 5, kind: 'audio', ref: 'r1' }, blob, F).id).not.toBe('r1');
    expect(recOf({ name: 'v.mp4', size: 5, kind: 'audio' }, blob, F).video).toBe(true);
    expect(recOf({ name: 'p.rpp', size: 5, kind: 'daw' }, blob, F)).toMatchObject({ kind: 'daw', fmt: 'rpp' });
    expect(hasItem(F, { ref: 'r1', size: 5, kind: 'audio' })).toBe(true);
    expect(hasItem(F, { ref: 'r1', size: 6, kind: 'audio' })).toBe(false);
    expect(hasItem(F, { ref: 'r1', size: 5, kind: 'melete' })).toBe(false);
  });
});

// Петля: отправитель (createSend) → «сеть» → настоящий обработчик получателя (sync.js: handleRequest → xin.js)
describe('петля отправитель ↔ получатель', () => {
  const ADDR = 'https://192.168.1.50:53329';
  let app, mem, inbox, net, asked;
  const ctx = () => ({ app, mem, xfer: (req, peer) => xferHandle({ app, inbox, ask: (oid) => asked.push(oid) }, req, peer) });
  const H = async (method, url, { key, json } = {}) => {
    const u = new URL(url);
    net.calls.push(u.pathname.replace('/melete/v1/', ''));
    if (net.drop && net.drop(u.pathname, json)) throw Object.assign(new Error('net'), {});
    const r = await handleRequest(ctx(), { method, path: u.pathname, query: Object.fromEntries(u.searchParams), key, json });
    if (r.status >= 400) throw Object.assign(new Error('http ' + r.status), { status: r.status });
    return r.json;
  };
  const sleep = async () => { await Promise.resolve(); };
  beforeEach(() => {
    globalThis.localStorage = mkLS();
    localStorage.setItem('melete.sync', JSON.stringify({ devs: { [ADDR]: { addr: ADDR, key: 'KEY', name: 'Ноутбук', fp: 'ab'.repeat(32), myRole: 'own' } } }));
    app = { store: createStore({ storage: mkLS() }), files: mkFiles() };
    mem = { peers: { KEY: { name: 'Телефон', role: 'own' } } };
    inbox = createInbox(); net = { calls: [] }; asked = [];
  });
  const accept = async () => { for (let i = 0; i < 50 && !asked.length; i++) await sleep(); inbox.answer(asked[0], true, (it) => hasItem(app.files, it)); };

  it('несколько файлов, большой — кусками; «Принять» там; файлы в медиатеке как есть', async () => {
    const big = bytes(XCHUNK * 2 + 123, 3), small = bytes(10, 9);
    const items = [fileItem(new File([big], 'take.wav', { type: 'audio/wav' })), fileItem(new File([small], 'Score.pdf', { type: 'application/pdf' }))];
    const job = createSend(app, items, { dev: ADDR, H, sleep, poll: 0 });
    const done = job.start();
    await accept();
    await done;
    expect(job.state.phase).toBe('done');
    expect(job.state.files.map((f) => f.st)).toEqual(['done', 'done']);
    expect(net.calls.filter((c) => c === 'x/put').length).toBe(4); // 3 куска + 1
    const recs = [...app.files.all.values()];
    expect(recs.map((r) => [r.kind, r.name])).toEqual([['audio', 'take.wav'], ['tab', 'Score']]);
    expect(await same(recs[0].blob, big)).toBe(true);
    expect(await same(recs[1].blob, small)).toBe(true);
  });

  it('обрыв посреди файла: кусок повторяется сам; потом «Повторить» продолжает с байта, а не с начала', async () => {
    const big = bytes(XCHUNK * 3, 5);
    let n = 0;
    net.drop = (path, json) => path.endsWith('/x/put') && json.off === XCHUNK && n++ < 10; // второй кусок не проходит 10 раз
    const job = createSend(app, [fileItem(new File([big], 'long.wav', { type: 'audio/wav' }))], { dev: ADDR, H, sleep, poll: 0 });
    const p = job.start(); await accept(); await p;
    expect(job.state.phase).toBe('error');
    expect(job.state.reason).toBe('unreachable');
    expect(job.state.files[0].got).toBe(XCHUNK);
    net.drop = null; net.calls = [];
    await job.retry();
    expect(job.state.phase).toBe('done');
    expect(net.calls.filter((c) => c === 'x/put').length).toBe(2); // оставшиеся два куска
    expect(await same([...app.files.all.values()][0].blob, big)).toBe(true);
  });

  it('отказ получателя; отмена отправителем; роль без приёма — запрос не уходит', async () => {
    const it1 = fileItem(new File([bytes(4)], 'a.mp3', { type: 'audio/mpeg' }));
    const job = createSend(app, [it1], { dev: ADDR, H, sleep, poll: 0 });
    const p = job.start();
    for (let i = 0; i < 50 && !asked.length; i++) await sleep();
    inbox.answer(asked[0], false);
    await p;
    expect(job.state.phase).toBe('declined');
    expect(app.files.all.size).toBe(0);

    asked = [];
    const j2 = createSend(app, [it1], { dev: ADDR, H, sleep, poll: 0 });
    const p2 = j2.start();
    for (let i = 0; i < 50 && !asked.length; i++) await sleep();
    j2.cancel();
    await p2;
    for (let i = 0; i < 20; i++) await sleep();
    expect(j2.state.phase).toBe('cancel');
    expect(inbox.get(asked[0]).state).toBe('cancel');

    localStorage.setItem('melete.sync', JSON.stringify({ devs: { [ADDR]: { addr: ADDR, key: 'KEY', name: 'Ноутбук', myRole: 'control' } } }));
    net.calls = [];
    const j3 = createSend(app, [it1], { dev: ADDR, H, sleep, poll: 0 });
    await j3.start();
    expect(j3.state).toMatchObject({ phase: 'error', reason: 'mode' });
    expect(net.calls).toEqual([]);
  });

  it('получатель с ролью «Пульт» или незнакомый ключ — отказ 403/401 до приёма', async () => {
    mem.peers.KEY.role = 'control';
    const job = createSend(app, [fileItem(new File([bytes(4)], 'a.mp3'))], { dev: ADDR, H, sleep, poll: 0 });
    await job.start();
    expect(job.state).toMatchObject({ phase: 'error', reason: 'mode' });
    mem.peers = {};
    const j2 = createSend(app, [fileItem(new File([bytes(4)], 'a.mp3'))], { dev: ADDR, H, sleep, poll: 0 });
    await j2.start();
    expect(j2.state).toMatchObject({ phase: 'error', reason: 'key' });
    expect(asked).toEqual([]);
    expect(roleAllows('receive', '/melete/v1/x/offer', {})).toBe(true);
    expect(roleAllows('view', '/melete/v1/x/put', {})).toBe(false);
    expect(roleAllows('follow', '/melete/v1/x/offer', {})).toBe(false);
  });

  it('повтор той же записи медиатеки — «уже есть», не задваивается; пакет .melete применяется песнями', async () => {
    const rec = { id: 'rec1', name: 'Take', kind: 'audio', type: 'audio/wav', blob: new Blob([bytes(6)]) };
    const j1 = createSend(app, [recItem(rec)], { dev: ADDR, H, sleep, poll: 0 });
    let p = j1.start(); await accept(); await p;
    expect(app.files.all.get('rec1').name).toBe('Take');
    asked = [];
    const j2 = createSend(app, [recItem(rec)], { dev: ADDR, H, sleep, poll: 0 });
    p = j2.start(); await accept(); await p;
    expect(j2.state.files[0].st).toBe('have');
    expect(app.files.all.size).toBe(1);

    const { pack } = await import('../src/core/share.js');
    const u8 = await pack({ songs: [{ id: 's1', title: 'Way Maker', artist: 'Sinach', key: 'E', notes: '[E]Way maker' }] });
    asked = [];
    const j3 = createSend(app, [packItem(u8, 'melete-way')], { dev: ADDR, H, sleep, poll: 0 });
    p = j3.start(); await accept(); await p;
    expect(j3.state.phase).toBe('done');
    expect(app.store.songs().map((s) => s.title)).toContain('Way Maker');
  });

  it('получатель старой версии (нет /x/): записи медиатеки — прежней отправкой', async () => {
    const legacy = vi.fn(async () => ({ have: false }));
    const H404 = async (m, url, o) => { if (url.includes('/x/')) throw Object.assign(new Error('http 404'), { status: 404 }); return H(m, url, o); };
    const rec = { id: 'r9', name: 'Old', kind: 'audio', blob: new Blob([bytes(3)]) };
    const job = createSend(app, [recItem(rec)], { dev: ADDR, H: H404, sleep, poll: 0, legacy });
    await job.start();
    expect(job.state.phase).toBe('done');
    expect(legacy).toHaveBeenCalledTimes(1);
    const j2 = createSend(app, [fileItem(new File([bytes(3)], 'x.pdf'))], { dev: ADDR, H: H404, sleep, poll: 0, legacy });
    await j2.start();
    expect(j2.state).toMatchObject({ phase: 'error', reason: 'old' });
  });

  it('b64 туда и обратно', () => {
    const u = bytes(70000, 2);
    expect(b64.to(b64.from(u))).toEqual(u);
  });
});
