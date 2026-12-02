import { describe, it, expect } from 'vitest';
import { BACKOFF, backoffAt, classify, nextRetry, hardStop } from '../src/core/updretry.js';

describe('повторы скачивания обновления', () => {
  it('паузы 15 с → 60 с → 5 мин → 30 мин и дальше 30 мин', () => {
    expect([1, 2, 3, 4, 5, 9].map(backoffAt)).toEqual([15000, 60000, 300000, 1800000, 1800000, 1800000]);
    expect(backoffAt(0)).toBe(BACKOFF[0]);
  });
  it('срок следующей попытки; нет места — сразу длинная пауза', () => {
    expect(nextRetry(1, 'net', 1000)).toEqual({ delay: 15000, at: 16000 });
    expect(nextRetry(1, 'space', 0).delay).toBe(1800000);
    expect(hardStop('space')).toBe(true);
  });
  it('классификация причин', () => {
    expect(classify('HTTP 503')).toEqual({ code: 'http-503', key: 'http' });
    expect(classify('net: UnknownHostException x')).toMatchObject({ key: 'net', code: 'net' });
    expect(classify('timeout: Read timed out')).toMatchObject({ key: 'timeout' });
    expect(classify('space: ENOSPC')).toMatchObject({ key: 'space' });
    expect(classify('cut 10/20')).toMatchObject({ key: 'cut', code: 'cut' });
    expect(classify('stopped')).toMatchObject({ key: 'cut' });
    expect(classify('SSLException: boom')).toEqual({ code: 'other', key: 'other' });
    expect(classify('')).toEqual({ code: 'unknown', key: 'other' });
    expect(classify(undefined).key).toBe('other');
  });
});
