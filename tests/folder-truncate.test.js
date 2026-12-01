import { describe, it, expect } from 'vitest';
import { writeAll } from '../src/core/folder.js';

const CH = 768 * 1024;
// Провайдер папки, который «дописывание» не соблюдает: каждая часть ложится в начало (как «wa» на части телефонов)
const badDrv = () => { const fs = {}; return { fs, write: async (p, u8, append) => { const d = new Uint8Array(Math.max(append && fs[p] ? fs[p].length : 0, u8.length)); if (append && fs[p]) d.set(fs[p]); d.set(u8, 0); fs[p] = d; return { size: d.length }; }, remove: async (p) => { delete fs[p]; } }; };
const goodDrv = () => { const fs = {}; return { fs, write: async (p, u8, append, mime, off) => { const old = append && fs[p] ? fs[p] : new Uint8Array(0), at = append ? off : 0, d = new Uint8Array(Math.max(old.length, at + u8.length)); d.set(old); d.set(u8, at); fs[p] = d; return { size: d.length }; }, remove: async (p) => { delete fs[p]; } }; };

describe('запись большого файла в папку', () => {
  it('обрезанная запись — ошибка, битой копии не остаётся', async () => {
    const d = badDrv();
    await expect(writeAll(d, 'Media/a.wav', new Uint8Array(CH * 2 + 10))).rejects.toThrow(/обрезана/);
    expect(d.fs['Media/a.wav']).toBeUndefined();
  });
  it('нормальный провайдер — файл целиком', async () => {
    const d = goodDrv();
    await writeAll(d, 'Media/a.wav', new Uint8Array(CH * 2 + 10));
    expect(d.fs['Media/a.wav'].length).toBe(CH * 2 + 10);
  });
});
