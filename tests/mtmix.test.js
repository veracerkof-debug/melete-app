// Вид мультитрека (src/modules/audio/mtmix.js): чистая логика — наборы по классам, solo, панорама, мини-уровень
import { describe, it, expect } from 'vitest';
import { PRESETS, applyPreset, audibleGains, audibleClasses, normPan, soloToggle, soloOnly, miniPeaks, volFromDrag, clsOf, isMtSet, fitsLength, insertOrder, uniqueSlug, tickStep, fmtClock } from '../src/modules/audio/mtmix.js';
import { classify, smartName } from '../src/core/multitrack.js';

const rows = [
  { part: 'mt-drums', cls: 'drums' }, { part: 'mt-bass', cls: 'bass' }, { part: 'mt-eg1', cls: 'guitar' }, { part: 'mt-eg2', cls: 'guitar' },
  { part: 'mt-ag', cls: 'guitar' }, { part: 'mt-lead', cls: 'vocals' }, { part: 'mt-click', cls: 'click' }, { part: 'mt-guide', cls: 'guide' }, { part: 'mt-keys', cls: 'keys' },
];
const P = (id) => PRESETS.find((p) => p.id === id);
const on = (o) => Object.keys(o).filter((k) => o[k] > 0);

describe('наборы дорожек по классам', () => {
  it('«Все» включает всё, выключенное возвращает на 100 %', () => {
    const o = applyPreset(rows, { 'mt-bass': 0, 'mt-keys': 0.5 }, P('all'));
    expect(on(o)).toHaveLength(rows.length);
    expect(o['mt-bass']).toBe(1);
    expect(o['mt-keys']).toBe(0.5); // прежняя громкость слышимой дорожки сохраняется
  });
  it('«Без гитар» — все гитары (по cls, не по имени) в ноль, остальное слышно', () => {
    const o = applyPreset(rows, {}, P('noGtr'));
    expect(o['mt-eg1']).toBe(0); expect(o['mt-eg2']).toBe(0); expect(o['mt-ag']).toBe(0);
    expect(o['mt-drums']).toBe(1); expect(on(o)).toHaveLength(rows.length - 3);
  });
  it('«Без вокала»', () => { const o = applyPreset(rows, {}, P('noVox')); expect(o['mt-lead']).toBe(0); expect(on(o)).toHaveLength(rows.length - 1); });
  it('«Клик и гид» и «Ритм»', () => {
    expect(on(applyPreset(rows, {}, P('clickGuide'))).sort()).toEqual(['mt-click', 'mt-guide']);
    expect(on(applyPreset(rows, {}, P('rhythm'))).sort()).toEqual(['mt-bass', 'mt-click', 'mt-drums']);
  });
  it('выключенная ранее дорожка возвращается с запомненной громкостью', () => {
    const o = applyPreset(rows, { 'mt-click': 0 }, P('clickGuide'), { 'mt-click': 0.7 });
    expect(o['mt-click']).toBe(0.7);
  });
  it('свой набор — по классам', () => { const o = applyPreset(rows, {}, { n: 'x', on: ['vocals', 'keys'] }); expect(on(o).sort()).toEqual(['mt-keys', 'mt-lead']); });
  it('слышимые классы для «+ свой»', () => {
    expect(audibleClasses(rows, { 'mt-drums': 0, 'mt-bass': 0 })).not.toContain('drums');
    expect(audibleClasses(rows, {}, ['mt-lead'])).toEqual(['vocals']);
  });
});

describe('solo и слышимость', () => {
  it('без solo — громкости как есть, общая громкость — множитель', () => {
    const g = audibleGains(rows, { 'mt-bass': 0.5 }, [], 0.8);
    expect(g['mt-bass']).toBe(0.4); expect(g['mt-drums']).toBe(0.8);
  });
  it('solo оставляет только свои дорожки; выключенная остаётся выключенной', () => {
    const g = audibleGains(rows, { 'mt-bass': 0 }, ['mt-bass', 'mt-drums']);
    expect(g['mt-bass']).toBe(0); expect(g['mt-drums']).toBe(1); expect(g['mt-lead']).toBe(0);
  });
  it('S — переключатель, удержание названия — «только эта»', () => {
    expect(soloToggle([], 'a')).toEqual(['a']); expect(soloToggle(['a', 'b'], 'a')).toEqual(['b']);
    expect(soloOnly(['a', 'b'], 'a')).toEqual(['a']); expect(soloOnly(['a'], 'a')).toEqual([]);
  });
  it('громкость не выходит за потолок', () => { expect(audibleGains(rows, { 'mt-bass': 1.5 }, [], 1.5)['mt-bass']).toBeLessThanOrEqual(2.25); });
});

describe('панорама, уровень, жест', () => {
  it('панорама: границы, округление, центр прилипает', () => {
    expect(normPan(2)).toBe(1); expect(normPan(-9)).toBe(-1); expect(normPan(0.03)).toBe(0); expect(normPan(-0.034)).toBe(0);
    expect(normPan(0.456)).toBe(0.46); expect(normPan('x')).toBe(0); expect(normPan(NaN)).toBe(0);
  });
  it('мини-уровень: столько столбиков, сколько просили; пусто — пусто', () => {
    const pk = Array.from({ length: 600 }, (_, i) => (i === 300 ? 1 : 0.1));
    const m = miniPeaks(pk, 22);
    expect(m).toHaveLength(22); expect(Math.max(...m)).toBe(1); expect(miniPeaks([], 22)).toEqual([]); expect(miniPeaks(null)).toEqual([]);
    expect(miniPeaks([0.5], 4)).toHaveLength(4);
  });
  it('смахивание вверх — громче, вниз — тише, в пределах 0…1,5', () => {
    expect(volFromDrag(1, -75)).toBeGreaterThan(1); expect(volFromDrag(1, 75)).toBeLessThan(1);
    expect(volFromDrag(1, -1000)).toBe(1.5); expect(volFromDrag(1, 1000)).toBe(0);
  });
  it('класс дорожки: известные и синонимы, иначе «другое»', () => {
    expect(clsOf({ stem: { cls: 'keys' } })).toBe('keys'); expect(clsOf({ stem: { cls: 'piano' } })).toBe('keys'); expect(clsOf({ stem: { cls: '??' } })).toBe('other'); expect(clsOf({})).toBe('other');
  });
  it('набор — только если все дорожки mode mt', () => {
    expect(isMtSet([{ stem: { mode: 'mt' } }])).toBe(true); expect(isMtSet([{ stem: { mode: '4' } }])).toBe(false); expect(isMtSet([])).toBe(false);
  });
});

describe('добавление дорожки', () => {
  it('длина: в пределах ±2 с подходит, дальше — нет; без длины не спорим', () => {
    expect(fitsLength(180, 181.9)).toBe(true); expect(fitsLength(180, 178)).toBe(true); expect(fitsLength(180, 182.5)).toBe(false); expect(fitsLength(60, 180)).toBe(false);
    expect(fitsLength(0, 180)).toBe(true); expect(fitsLength(180, 0)).toBe(true);
  });
  const set = [{ stem: { order: 0, cls: 'click' } }, { stem: { order: 1, cls: 'drums' } }, { stem: { order: 2, cls: 'bass' } }, { stem: { order: 3, cls: 'vocals' } }].map((rec) => ({ rec, part: 'x' }));
  it('место новой дорожки: после своего класса, остальные порядки не трогаются', () => {
    expect(insertOrder(set, 'drums')).toBe(1.5); expect(insertOrder(set, 'keys')).toBe(2.5); expect(insertOrder(set, 'other')).toBe(3.5); expect(insertOrder(set, 'click')).toBe(0.5);
    expect(insertOrder([], 'bass')).toBe(0);
  });
  it('ключ дорожки уникален', () => {
    expect(uniqueSlug(['mt-drums'], 'Drums')).toBe('mt-drums-2'); expect(uniqueSlug(['mt-drums', 'mt-drums-2'], 'Drums')).toBe('mt-drums-3'); expect(uniqueSlug([], 'EG 1')).toBe('mt-eg-1');
  });
});
describe('шкала времени', () => {
  it('шаг делений растёт с короткой шириной и убывает с масштабом', () => {
    expect(tickStep(180, 300)).toBeGreaterThan(tickStep(180, 1200)); expect(tickStep(180, 300) * 1).toBeGreaterThanOrEqual(30);
    expect(fmtClock(65)).toBe('1:05'); expect(fmtClock(-3)).toBe('0:00');
  });
});
describe('классы и умные имена мультитрека', () => {
  const c = (n) => classify(n).cls;
  it('английские названия', () => {
    ['Lead', 'BGV', 'BGVS', 'Backing Vocals'].forEach((n) => expect(c(n)).toBe('vocals'));
    expect(c('Choir')).toBe('choir');
    ['AG', 'EG 1', 'Acoustic Guitar', 'Electric Guitar'].forEach((n) => expect(c(n)).toBe('guitar'));
    ['Synth Pad', 'Organ', 'Rhodes', 'Wurlitzer', 'Piano', 'Keys 2'].forEach((n) => expect(c(n)).toBe('keys'));
    ['Perc', 'Shaker', 'Tambourine'].forEach((n) => expect(c(n)).toBe('drums'));
    ['Click Track', 'Cue', 'Guide'].forEach((n) => expect(['click', 'guide']).toContain(c(n)));
    ['Strings', 'Brass', 'Trombone'].forEach((n) => expect(c(n)).toBe('strings'));
    expect(c('Electric Bass')).toBe('bass'); expect(c('Acoustic Piano')).toBe('keys');
  });
  it('умное имя: мусор убран, оригинал не нужен для коротких', () => {
    expect(smartName('01_Drums_Stem.wav')).toBe('Drums'); expect(smartName('bass_stem')).toBe('Bass'); expect(smartName('EG 1')).toBe('EG 1');
    expect(smartName('Click Track.wav')).toBe('Click Track'); expect(smartName('KEYS 2')).toBe('Keys 2'); expect(smartName('lead vocal (1).mp3')).toBe('Lead Vocal');
    expect(smartName('___')).toBeTruthy();
  });
});
