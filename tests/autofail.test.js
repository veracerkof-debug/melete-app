import { describe, it, expect } from 'vitest';
import { autoHold, markFail, isDecodeErr, autoFailWait, blobCut } from '../src/core/autofail.js';

const rec = (o = {}) => ({ id: 'a', size: 1000, blob: { size: 1000 }, ...o });
describe('фоновый разбор: битый файл не повторяется', () => {
  it('ошибка декодирования — битый, ждёт замены файла', () => {
    const r = rec(); r.autoFail = markFail(r, Object.assign(new Error('Unable to decode audio data'), { name: 'EncodingError' }), 1000);
    expect(r.autoFail.bad).toBe(true);
    expect(autoHold(r, 1000 + 400 * 24 * 3600e3)).toBe(true);
    r.blob = { size: 1200 }; r.size = 1200; // заменили файл
    expect(autoHold(r, 2000)).toBe(false);
  });
  it('прочий сбой — пауза 6 ч, потом сутки; счёт растёт', () => {
    const r = rec(); r.autoFail = markFail(r, new Error('oom'), 0);
    expect(r.autoFail.bad).toBe(false);
    expect(autoHold(r, 3600e3)).toBe(true);
    expect(autoHold(r, autoFailWait(1) + 1)).toBe(false);
    r.autoFail = markFail(r, new Error('oom'), 10);
    expect(r.autoFail.n).toBe(2); expect(autoFailWait(2)).toBe(24 * 3600e3);
  });
  it('источник обрезан — не берём в разбор', () => {
    expect(blobCut(rec({ size: 1000, blob: { size: 400 } }))).toBe(true);
    expect(autoHold(rec({ size: 1000, blob: { size: 400 } }))).toBe(true);
    expect(blobCut(rec())).toBe(false);
  });
  it('isDecodeErr', () => { expect(isDecodeErr(new Error('не разобран'))).toBe(true); expect(isDecodeErr(new Error('busy'))).toBe(false); });
});
