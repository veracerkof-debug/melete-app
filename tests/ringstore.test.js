// Хранилище колец кромки (src/ui/ringstore.js): без IndexedDB (как в тестах Node или в приватном режиме) ничего не падает — «нет в хранилище», расчёт заново.
import { describe, it, expect } from 'vitest';
import { ringGet, ringPut, ringStoreInfo, STORE_MAX } from '../src/ui/ringstore.js';

describe('ringstore: без IndexedDB', () => {
  it('ringGet даёт null, ringPut не бросает', async () => {
    expect(typeof indexedDB).toBe('undefined');
    expect(await ringGet('r3:100x40r12|normal|c|2@0,0|w')).toBeNull();
    expect(() => ringPut('r3:k', new Blob(['x']))).not.toThrow();
    expect(ringStoreInfo().bad).toMatch(/IndexedDB/);
  });
  it('лимит хранилища разумный (МБ)', () => { expect(STORE_MAX).toBeGreaterThan(1 << 20); expect(STORE_MAX).toBeLessThan(64 << 20); });
});
