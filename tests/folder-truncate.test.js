import { describe, it, expect } from 'vitest';
import { writeAll, failWait, failHold, FAIL_MS } from '../src/core/folder.js';

const CH = 768 * 1024;
// Провайдер папки, который «дописывание» не соблюдает: каждая часть ложится в начало (как «wa» на части телефонов)
const badDrv = () => { const fs = {}; return { fs, write: async (p, u8, append) => { const d = new Uint8Array(Math.max(append && fs[p] ? fs[p].length : 0, u8.length)); if (append && fs[p]) d.set(fs[p]); d.set(u8, 0); fs[p] = d; return { size: d.length }; }, remove: async (p) => { delete fs[p]; } }; };
const goodDrv = () => { const fs = {}; return { fs, write: async (p, u8, append, mime, off) => { const old = append && fs[p] ? fs[p] : new Uint8Array(0), at = append ? off : 0, d = new Uint8Array(Math.max(old.length, at + u8.length)); d.set(old); d.set(u8, at); fs[p] = d; return { size: d.length }; }, remove: async (p) => { delete fs[p]; } }; };

describe('запись большого файла в папку', () => {
  it('обрезанная запись — ошибка, битой копии не остаётся', async () => {
    const d = badDrv();
    await expect(writeAll(d, 'Media/a.wav', new Uint8Array(CH * 2 + 10), 'audio/wav', { pauses: [0, 0] })).rejects.toThrow(/обрезана/);
    expect(d.fs['Media/a.wav']).toBeUndefined();
  });
  it('нормальный провайдер — файл целиком', async () => {
    const d = goodDrv();
    await writeAll(d, 'Media/a.wav', new Uint8Array(CH * 2 + 10));
    expect(d.fs['Media/a.wav'].length).toBe(CH * 2 + 10);
  });
});

describe('надёжная запись в папку (02.12.2026)', () => {
  const NOP = { pauses: [0, 0] };
  it('сбой первой попытки — повтор, файл целый', async () => {
    const d = goodDrv(); let n = 0; const w = d.write;
    d.write = async (...a) => { if (++n === 2) { const r = await w(...a); return { size: r.size - 5 }; } return w(...a); };
    await writeAll(d, 'Media/a.wav', new Uint8Array(CH * 2 + 10), 'audio/wav', NOP);
    expect(d.fs['Media/a.wav'].length).toBe(CH * 2 + 10);
  });
  it('три неудачи — ошибка с числами, не бесконечный повтор', async () => {
    const d = badDrv(); let calls = 0; const w = d.write; d.write = (...a) => { calls++; return w(...a); };
    const e = await writeAll(d, 'Media/a.wav', new Uint8Array(CH * 2 + 10), 'audio/wav', NOP).catch((x) => x);
    expect(e.attempts).toBe(3); expect(e.cut).toBe(true); expect(e.want).toBeGreaterThan(e.got); expect(calls).toBe(6);
  });
  it('родной драйвер put: размер не сошёлся — повтор, затем успех', async () => {
    let n = 0; const put = async (p, blob) => ({ size: ++n === 1 ? blob.size - 1 : blob.size });
    await writeAll({ putFile: put }, 'Media/a.wav', new Uint8Array(100), 'audio/wav', NOP);
    expect(n).toBe(2);
  });
  it('очередь по пути: две записи одного файла идут по порядку', async () => {
    const order = []; const put = async (p, blob) => { order.push('start' + blob.size); await new Promise((r) => setTimeout(r, 10)); order.push('end' + blob.size); return { size: blob.size }; };
    await Promise.all([writeAll({ putFile: put }, 'M/a', new Uint8Array(1)), writeAll({ putFile: put }, 'M/a', new Uint8Array(2)), writeAll({ putFile: put }, 'M/b', new Uint8Array(3))]);
    expect(order.indexOf('end1')).toBeLessThan(order.indexOf('start2'));
  });
  it('пауза после сбоя растёт, смена размера сбрасывает', () => {
    expect(failWait(1)).toBe(FAIL_MS); expect(failWait(2)).toBe(2 * FAIL_MS); expect(failWait(3)).toBe(24 * 3600e3);
    const f = { n: 3, t: 1000, size: 50 };
    expect(failHold(f, 50, 1000 + 3600e3)).toBe(true);
    expect(failHold(f, 50, 1000 + 25 * 3600e3)).toBe(false);
    expect(failHold(f, 51, 1001)).toBe(false);
    expect(failHold(undefined, 1)).toBe(false);
  });
});
