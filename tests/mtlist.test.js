// Строка мультитрека в списке медиатеки: сведения, подпись, полоски классов (src/modules/audio/mtlist.js)
import { describe, it, expect } from 'vitest';
import { mtInfo, mtLabel, mtSub, isMtMain, STRIPES } from '../src/modules/audio/mtlist.js';
import { autoOf, catsFor } from '../src/core/mediafolders.js';

const tr = (part, cls, order, peaks) => ({ id: part, stem: { mode: 'mt', part, cls, order }, peaks });
const t = (k) => ({ 'mt.kind': 'Мультитрек' }[k] || k);
const tn = (k, n) => n + ' дор.';

describe('строка мультитрека', () => {
  it('главная запись узнаётся, дорожка — нет', () => {
    expect(isMtMain({ id: 'a', mt: { n: 3 } })).toBe(true);
    expect(isMtMain({ id: 'b', mt: { n: 3 }, stem: { mode: 'mt' } })).toBe(false);
    expect(isMtMain({ id: 'c' })).toBe(false);
  });
  it('полоски — первые по порядку, классы дорожек, не больше шести; остальные в more', () => {
    const rows = ['click', 'guide', 'drums', 'bass', 'keys', 'guitar', 'vocals', 'strings'].map((c, i) => tr('p' + i, c, 8 - i));
    const inf = mtInfo({ mt: { n: 8 } }, rows);
    expect(inf.n).toBe(8); expect(inf.stripes).toHaveLength(STRIPES); expect(inf.more).toBe(2);
    expect(inf.stripes[0].cls).toBe('strings'); // order 1 — первым
  });
  it('старые/чужие названия классов — по псевдонимам, неизвестное — other; чужие записи отбрасываются', () => {
    const inf = mtInfo({ mt: { n: 2 } }, [tr('a', 'gtr', 1), tr('b', 'zzz', 2), { id: 'x', stem: { mode: 'sep', part: 'v' } }]);
    expect(inf.stripes.map((s) => s.cls)).toEqual(['guitar', 'other']);
    expect(inf.n).toBe(2);
  });
  it('нет записей-дорожек — число из rec.mt.n, полосок нет', () => {
    const inf = mtInfo({ mt: { n: 16 } }, []);
    expect(inf).toEqual({ n: 16, stripes: [], more: 16 });
  });
  it('высота полоски — по пикам, в пределах 35…100 %; без волны — 100 %', () => {
    const inf = mtInfo({ mt: { n: 3 } }, [tr('a', 'drums', 1, [0.5, 0.5]), tr('b', 'bass', 2, [0.01, 0.01]), tr('c', 'keys', 3)]);
    expect(inf.stripes[0].l).toBe(100); expect(inf.stripes[1].l).toBe(35); expect(inf.stripes[2].l).toBe(100);
  });
  it('подпись и сведения', () => {
    expect(mtLabel(16, t, tn)).toBe('Мультитрек · 16 дор.');
    expect(mtLabel(0, t, tn)).toBe('Мультитрек');
    expect(mtSub({}, 4, t, tn, ['3:20', '', '12 МБ'])).toBe('Мультитрек · 4 дор. · 3:20 · 12 МБ');
  });
  it('авто-категория «mt»: чип с числом только если мультитреки есть', () => {
    expect(autoOf({ id: 'm', mt: { n: 2 } })).toBe('mt');
    expect(autoOf({ id: 'd', mt: { n: 2 }, stem: { mode: 'mt' } })).toBe('songs');
    const none = catsFor([{ id: '1' }]);
    expect(none.some((c) => c.id === 'mt')).toBe(false);
    const cs = catsFor([{ id: '1' }, { id: '2', mt: { n: 2 } }]);
    expect(cs.find((c) => c.id === 'mt')).toMatchObject({ auto: true, n: 1 });
  });
});
