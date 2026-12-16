import { describe, it, expect } from 'vitest';
import { createFiles } from '../src/core/files.js';

// IndexedDB в памяти — минимум для createFiles
function memIDB() {
  const store = new Map();
  const mkReq = (fn) => { const rq = { result: undefined }; queueMicrotask(() => { rq.result = fn(); }); return rq; };
  const db = { transaction: () => { const t = {}; t.objectStore = () => ({ getAll: () => mkReq(() => [...store.values()]), put: (v) => mkReq(() => { store.set(v.id, v); return v.id; }), delete: (id) => mkReq(() => { store.delete(id); }), get: (id) => mkReq(() => store.get(id)) }); setTimeout(() => t.oncomplete && t.oncomplete(), 0); return t; } };
  return { store, indexedDB: { open: () => { const r = {}; setTimeout(() => { r.result = db; r.onsuccess && r.onsuccess(); }, 0); return r; } } };
}
describe('корзина файлов', () => {
  it('удалённое прячется из списков, возвращается и чистится через неделю', async () => {
    const m = memIDB(), F = createFiles({ indexedDB: m.indexedDB });
    await F.ready;
    await F.add({ id: 'a', name: 'A', blob: { size: 5 } });
    await F.add({ id: 'b', name: 'B', blob: { size: 5 } });
    expect(await F.trash(['a'], null, 1000)).toBe(1);
    expect(F.list('audio').map((r) => r.id)).toEqual(['b']);
    expect(F.get('a')).toBeUndefined();
    expect(F.trashed().map((r) => r.id)).toEqual(['a']);
    expect(await F.restore(['a'])).toBe(1);
    expect(F.list('audio').length).toBe(2);
    await F.trash(['a', 'b'], null, 1000);
    expect(await F.purge({ maxAge: 7 * 86400e3, now: 1000 + 6 * 86400e3 })).toBe(0);
    expect(await F.purge({ maxAge: 7 * 86400e3, now: 1000 + 8 * 86400e3 })).toBe(2);
    expect(F.trashed().length).toBe(0);
  });
});

import { cleanTrashOp, resolveTrash } from '../src/core/ai/trashops.js';
import { extract } from '../src/core/ai/proposals.js';
describe('ассистент: в корзину', () => {
  it('чистка правок', () => {
    expect(cleanTrashOp({ op: 'trash', all: true })).toEqual({ op: 'trash', all: true });
    expect(cleanTrashOp({ op: 'trash', ids: ['a', 5, 'b'] })).toEqual({ op: 'trash', ids: ['a', 'b'] });
    expect(cleanTrashOp({ op: 'trash' })).toBeNull();
    expect(cleanTrashOp({ op: 'del', all: true })).toBeNull();
  });
  it('по всем и по фильтру записи диктофона не берутся; по id — берутся', () => {
    const L = [{ id: 'a', name: 'Arriba 1', dur: 10 }, { id: 'b', name: 'Arriba 2', dur: 300 }, { id: 'd', name: 'Запись 21.11', dict: true, dur: 5 }, { id: 's', name: 's', stem: { src: 'a' } }];
    const F = { list: () => L };
    expect(resolveTrash(F, [{ op: 'trash', all: true }]).map((r) => r.id)).toEqual(['a', 'b']);
    expect(resolveTrash(F, [{ op: 'trash', nameHas: 'arriba', maxSec: 20 }]).map((r) => r.id)).toEqual(['a']);
    expect(resolveTrash(F, [{ op: 'trash', ids: ['d'] }]).map((r) => r.id)).toEqual(['d']);
  });
  it('блок от модели становится предложением, ждущим «Применить»', () => {
    const cfg = { access: { media: 'write' } };
    const r = extract('Готово\n```melete-trash\n[{"op":"trash","broken":true}]\n```', cfg);
    expect(r.proposals[0].kind).toBe('trash');
    expect(r.proposals[0].status).toBe('pending');
    const r2 = extract('```melete-trash\n[{"op":"trash","all":true}]\n```', { access: { media: 'read' } });
    expect(r2.proposals[0].status).toBe('blocked');
  });
});
