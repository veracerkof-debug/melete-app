import { describe, it, expect, vi } from 'vitest';
import { normalizeDrone, droneNotes, layeredNotes, applyFactory, markEdit, padPeak, FACTORY, FACTORY_KEYS, SOUNDS, SOUND_MIGRATE, toneTilt, subK, LAYERS } from '../src/audio/drone.js';
import { normalizeArp, ladderIn, foldInto, noteAt, barNotes, RANGE_MIN, RANGE_MAX } from '../src/audio/arp.js';
import { clampRange, dragEdge, shiftRange, nudgeEdge, viewOf, keyAt, keyEdges, whiteCount, noteName, rangeKeysHTML, LIM } from '../src/ui/rangekeys.js';
import { AIR } from '../src/audio/airsound.js';

// «Пэды: пять тембров, громкость слоёв, диапазон на мини-пианино» (29.11.2026; шимер — слой, тембров четыре)
describe('тембры пэдов: миграция', () => {
  it('пять тембров, прежние id переводятся', () => {
    expect(Object.keys(SOUNDS)).toEqual(['warm', 'glass', 'choir', 'organ', 'worship']); // пятый — «Поклонение» (05.12.2026)
    const want = { wair: 'warm', wlight: 'glass', wwarm: 'warm', wchoir: 'choir', soft: 'warm', bow: 'warm', glass: 'glass', choir: 'choir', pad: 'warm', tanpura: 'warm', нет: 'warm' };
    for (const [old, nw] of Object.entries(want)) expect(normalizeDrone({ sound: old, layers: { 3: true } }).sound).toBe(nw);
    expect(Object.keys(SOUND_MIGRATE)).toEqual(expect.arrayContaining(['wair', 'wlight', 'wwarm', 'wchoir', 'soft', 'bow', 'pad', 'tanpura']));
  });
  it('«Воздух» при переходе получает немного шимера, если его ещё не трогали; тампура включает арпеджиатор', () => {
    expect(normalizeDrone({ sound: 'wair', layers: {} }).shimmer).toBeCloseTo(0.3);
    expect(normalizeDrone({ sound: 'wair', shimmer: 0.1, layers: {} }).shimmer).toBeCloseTo(0.1);
    expect(normalizeDrone({ sound: 'tanpura', layers: {} }).arp.on).toBe(true);
  });
  it('сохранённые значения не затираются', () => {
    const d = normalizeDrone({ sound: 'soft', bright: 0.9, fade: 3, rev: 0.2, layers: {} });
    expect([d.bright, d.fade, d.rev]).toEqual([0.9, 3, 0.2]);
  });
  it('нарастание — до 10 с, срезы в пределах', () => {
    const d = normalizeDrone({ fade: 99, lc: 5, hc: 99999, layers: {} });
    expect(d.fade).toBe(10); expect(d.lc).toBe(20); expect(d.hc).toBe(16000);
    expect([d.lcOn, d.hcOn, d.room, d.shimmer]).toEqual([false, false, true, 0]);
  });
});

describe('слои: громкость', () => {
  it('по умолчанию 0,6 / 0,8 / 0,4 (06.12.2026); droneNotes учитывает громкость слоя', () => {
    const d = normalizeDrone({ sound: 'warm', pc: 0, chord: 'fifth', layers: { 2: true, 3: true, 4: true } });
    expect(d.layerVol).toEqual({ 2: 0.6, 3: 0.8, 4: 0.4 });
    expect(droneNotes(d)).toEqual([[36, 0.6], [43, 0.33], [48, 0.8], [55, 0.44], [60, 0.4], [67, 0.22]].map(([m, l]) => [m, expect.closeTo(l, 5)]));
    d.layerVol = { 2: 0.5, 3: 0, 4: 1 };
    const n = droneNotes(d);
    expect(n[0][1]).toBeCloseTo(0.5); expect(n[2][1]).toBe(0); expect(n[4][1]).toBeCloseTo(1);
    expect(layeredNotes(d).map((x) => x[2])).toEqual([2, 2, 3, 3, 4, 4]); // слой каждой ноты — для своих узлов громкости
  });
  it('битые значения возвращаются к умолчанию', () => {
    const d = normalizeDrone({ layerVol: { 2: 7, 3: 'x', 4: -1 }, layers: {} });
    expect(d.layerVol).toEqual({ 2: 0.6, 3: 0.8, 4: 0.4 });
  });
  it('миграция 06.12.2026: прежние заводские слои и выключенные срезы обновляются один раз, свои настройки не трогаются', () => {
    const old = normalizeDrone({ sound: 'warm', layerVol: { 2: 1, 3: 0.8, 4: 0.6 }, lcOn: false, hcOn: false, lc: 80, hc: 9000, tame: 0, layers: {} });
    expect(old.layerVol).toEqual({ 2: 0.6, 3: 0.8, 4: 0.4 }); expect([old.lcOn, old.hcOn, old.lc, old.hc]).toEqual([true, true, 70, 7000]);
    const mine = normalizeDrone({ sound: 'warm', layerVol: { 2: 0.9, 3: 0.8, 4: 0.6 }, lcOn: true, lc: 120, hcOn: false, hc: 9000, layers: {} });
    expect(mine.layerVol[2]).toBe(0.9); expect([mine.lcOn, mine.lc, mine.hcOn]).toEqual([true, 120, false]);
    expect(normalizeDrone(old).layerVol).toEqual(old.layerVol); // второй раз — без перемен
  });
});

describe('заводские наборы тембров', () => {
  it('смена тембра подставляет заводское, но не затирает правленое вручную', () => {
    const d = normalizeDrone({ sound: 'warm', layers: { 3: true } });
    d.bright = 0.9; markEdit(d, 'bright');
    d.sound = 'glass'; applyFactory(d, 'glass');
    expect(d.bright).toBe(0.9);
    expect(d.width).toBe(FACTORY.glass.width);
    expect(d.shimmer).toBe(FACTORY.glass.shimmer);
    expect(d.layerVol).toEqual(FACTORY.glass.layerVol);
  });
  it('«Вернуть заводские» подставляет всё и сбрасывает отметки', () => {
    const d = normalizeDrone({ sound: 'organ', layers: { 3: true } });
    d.bright = 0.1; d.layerVol[2] = 0.2; markEdit(d, 'bright'); markEdit(d, 'layerVol');
    applyFactory(d, 'organ', true);
    for (const k of FACTORY_KEYS) expect(d[k]).toEqual(FACTORY.organ[k]);
    expect(d.edits).toEqual({});
    d.layerVol[3] = 0; expect(FACTORY.organ.layerVol[3]).toBe(0.8); // заводской набор не меняется от правок копии
  });
  it('у каждого тембра свои значения, все в допустимых пределах, шимер и срезы по гайду', () => {
    for (const [k, f] of Object.entries(FACTORY)) {
      expect(SOUNDS[k]).toBe(f.bright);
      for (const x of ['bright', 'move', 'width', 'rev', 'hall', 'shimmer']) { expect(f[x]).toBeGreaterThanOrEqual(0); expect(f[x]).toBeLessThanOrEqual(1); }
      expect(f.fade).toBeGreaterThanOrEqual(1.5); expect(f.fade).toBeLessThanOrEqual(2.5);
      expect(f.rev).toBeGreaterThanOrEqual(0.25); expect(f.rev).toBeLessThanOrEqual(0.45);
      expect(normalizeDrone({ sound: k, layers: {} }).lcOn).toBe(true); // срезы по умолчанию включены (06.12.2026)
    }
    expect(FACTORY.organ.shimmer).toBe(0);
    expect(FACTORY.warm.shimmer).toBe(0);
    expect(FACTORY.glass.shimmer).toBeGreaterThan(0);
  });
});

describe('уровни пэдов (расчёт по схеме узлов — не замер на слух)', () => {
  it('сумма трёх слоёв, созвучия и шимера при громкости по умолчанию не выше −6 дБ полной шкалы, тембры ровны по громкости', () => {
    const db = [];
    for (const s of Object.keys(SOUNDS)) for (const ch of ['fifth', 'maj', 'min']) {
      const d = applyFactory({ sound: s, chord: ch, pc: 9, layers: { 2: true, 3: true, 4: true } }, s, true);
      const x = padPeak(d), v = 20 * Math.log10(x);
      expect(v, s + ' ' + ch).toBeLessThanOrEqual(-6);
      db.push(v);
      // с шимером на максимуме и всеми слоями на 1 — всё ещё без перегруза (запас до 0 дБ)
      expect(20 * Math.log10(padPeak({ ...d, shimmer: 1, layerVol: { 2: 1, 3: 1, 4: 1 } })), s + ' ' + ch + ' max').toBeLessThan(0);
    }
    expect(Math.max(...db) - Math.min(...db)).toBeLessThan(3);
  });
  it('частотный отклик: наклон по октавам и опора вниз', () => {
    // низкие ноты подтянуты, высокие приглушены, ступенчато-плавно
    expect(toneTilt(65)).toBeGreaterThan(toneTilt(220)); expect(toneTilt(220)).toBeGreaterThan(toneTilt(880));
    for (const f of [65, 110, 220, 440, 880, 1760]) { expect(toneTilt(f)).toBeGreaterThanOrEqual(0.8); expect(toneTilt(f)).toBeLessThanOrEqual(1.45); }
    // 16′ и подзвучие: ниже ~70 Гц нет (не гудит), от ~130 Гц — в полную силу
    expect(subK(65)).toBe(0); expect(subK(70)).toBe(0); expect(subK(100)).toBeCloseTo(0.5); expect(subK(130)).toBe(1); expect(subK(440)).toBe(1);
    // самая низкая нота слоя 2 (до, 65 Гц): опора вниз отключена; у слоя 4 — полная
    const lowest = 440 * Math.pow(2, (36 - 69) / 12);
    expect(subK(lowest)).toBe(0);
    for (const r of ['pwarm', 'pglass', 'pchoir', 'porgan']) expect(AIR[r]).toBeTruthy();
    // шимер выше ~5 кГц не бывает: самая высокая нота слоя 4 при sus42 — ми♭ 5 × 3 < 5 кГц
    const top = 440 * Math.pow(2, (12 * 5 + 11 + 7 - 69) / 12) * 3;
    expect(top).toBeLessThan(5000);
  });
});

describe('диапазон на мини-пианино: логика', () => {
  it('зажим: края внутри пределов, ширина не уже квинты', () => {
    expect(clampRange(0, 200)).toEqual({ lo: LIM.min, hi: LIM.max });
    expect(clampRange(60, 61)).toEqual({ lo: 60, hi: 67 });
    expect(clampRange(95, 96)).toEqual({ lo: 89, hi: 96 });
  });
  it('край тянется независимо и упирается в другой', () => {
    expect(dragEdge({ lo: 60, hi: 84 }, 'hi', 72)).toEqual({ lo: 60, hi: 72 });
    expect(dragEdge({ lo: 60, hi: 84 }, 'hi', 50)).toEqual({ lo: 60, hi: 67 });
    expect(dragEdge({ lo: 60, hi: 84 }, 'lo', 90)).toEqual({ lo: 77, hi: 84 });
    expect(dragEdge({ lo: 60, hi: 84 }, 'lo', 10)).toEqual({ lo: LIM.min, hi: 84 });
  });
  it('середина сдвигает весь диапазон, ширина сохраняется, у пределов упирается', () => {
    expect(shiftRange({ lo: 60, hi: 84 }, 5)).toEqual({ lo: 65, hi: 89 });
    expect(shiftRange({ lo: 60, hi: 84 }, 99)).toEqual({ lo: 72, hi: 96 });
    expect(shiftRange({ lo: 60, hi: 84 }, -99)).toEqual({ lo: 24, hi: 48 });
  });
  it('кнопки ±1 полутон', () => {
    expect(nudgeEdge({ lo: 60, hi: 84 }, 'lo', 1)).toEqual({ lo: 61, hi: 84 });
    expect(nudgeEdge({ lo: 60, hi: 84 }, 'hi', -1)).toEqual({ lo: 60, hi: 83 });
    expect(nudgeEdge({ lo: 60, hi: 67 }, 'hi', -1)).toEqual({ lo: 60, hi: 67 });
  });
  it('видимые клавиши — весь ряд от до до до, диапазон внутри', () => {
    for (const [lo, hi] of [[60, 72], [60, 84], [24, 96], [90, 96], [24, 31]]) {
      const v = viewOf(lo, hi), o = (v.to - v.from) / 12;
      expect(v.from % 12).toBe(0); expect(v.to % 12).toBe(0);
      expect(o).toBe(6);
      expect(v.from).toBeLessThanOrEqual(lo); expect(v.to).toBeGreaterThanOrEqual(hi);
    }
  });
  it('попадание в клавишу: белые, чёрные в верхней части, края', () => {
    const v = { from: 48, to: 84 }, W = whiteCount(v);
    expect(W).toBe(22);
    expect(keyAt(0.01, 0.9, v)).toBe(48);
    expect(keyAt(0.999, 0.9, v)).toBe(84);
    const [a, b] = keyEdges(49, v); // до♯ — чёрная между до и ре
    expect(keyAt((a + b) / 2, 0.2, v)).toBe(49);
    expect(keyAt((a + b) / 2 - 0.001, 0.9, v)).toBe(48); // внизу — белая слева от стыка
    for (let m = v.from; m <= v.to; m++) { const [x, y] = keyEdges(m, v); expect(y).toBeGreaterThan(x); expect(keyAt((x + y) / 2, [1, 3, 6, 8, 10].includes(m % 12) ? 0.1 : 0.9, v)).toBe(m); }
  });
  it('подписи только у до; разметка: ручки, значения, без кнопок', () => {
    expect(noteName(60)).toBe('C4'); expect(noteName(36)).toBe('C2'); expect(noteName(61)).toBe('C♯4');
    const html = rangeKeysHTML({ id: 'arp', lo: 60, hi: 84, label: 'Диапазон', t: { aria: 'Диапазон' } });
    expect((html.match(/<b>C\d<\/b>/g) || []).length).toBeGreaterThanOrEqual(3);
    expect(html).not.toMatch(/<b>D\d<\/b>/);
    expect(html).not.toContain('data-rk-act'); expect(html).not.toContain('<button'); expect(html).toContain('data-rk-v="lo"'); expect(html).not.toContain('data-rk-act'); expect(html).not.toContain('<button'); expect(html).toContain('data-rk-v="lo"');
    expect(html).toContain('rk-h l'); expect(html).toContain('rk-h r');
  });
});

describe('арпеджиатор: диапазон lo…hi', () => {
  it('миграция: прежние «окт. от нижнего» → lo/hi; битое — к умолчанию', () => {
    expect(normalizeArp({}).lo).toBe(60); expect(normalizeArp({}).hi).toBe(84);
    const a = normalizeArp({ range: 1 });
    expect([a.lo, a.hi, a.range]).toEqual([60, 72, undefined]);
    expect(normalizeArp({ range: 3 }).hi).toBe(96);
    expect(normalizeArp({ lo: 48, hi: 60 })).toMatchObject({ lo: 48, hi: 60 });
    const b = normalizeArp({ lo: 70, hi: 71 });
    expect(b.hi - b.lo).toBeGreaterThanOrEqual(7);
    expect(normalizeArp({}).glide).toMatchObject({ lo: 64, hi: 79 });
  });
  it('лесенка в диапазоне: все ноты созвучия внутри lo…hi, по возрастанию', () => {
    for (const ch of ['maj', 'min', 'fifth', 'sus42']) for (const [lo, hi] of [[48, 72], [60, 84], [55, 79], [36, 96]]) {
      const l = ladderIn(9, ch, lo, hi);
      expect(l.length).toBeGreaterThanOrEqual(3);
      expect(l).toEqual([...l].sort((x, y) => x - y));
      expect(l.every((m) => m >= lo && m <= hi + 12)).toBe(true);
      if (ch === 'maj' && hi - lo >= 24) expect(l.every((m) => m <= hi)).toBe(true);
    }
    expect(ladderIn(0, 'maj', 60, 72)).toEqual([60, 64, 67, 72]);
    expect(ladderIn(0, 'fifth', 60, 72)).toEqual([60, 64, 67, 72]); // квинта дополняется терцией лада
  });
  it('рисунок из лесенки диапазона не выходит за lo…hi (после сворачивания октав)', () => {
    const a = normalizeArp({ style: 'mix', life: 1, density: 1, lo: 55, hi: 79 }), lad = ladderIn(9, 'min', a.lo, a.hi);
    for (let k = 0; k < 30; k++) {
      const { notes } = barNotes(a, lad, 8, null);
      for (const n of notes) { const m = foldInto(noteAt(lad, n.i), a.lo, a.hi); expect(m).toBeGreaterThanOrEqual(a.lo); expect(m).toBeLessThanOrEqual(a.hi); }
    }
    expect(RANGE_MIN).toBeLessThan(RANGE_MAX);
  });
});

// Фальшивый звуковой контекст: считает созданные узлы и остановки, запоминает вызовы setTargetAtTime — «живая» правка
// не должна ни создавать генераторы заново, ни останавливать звучащие
const rec = { osc: 0, stops: 0, targets: [] };
vi.mock('../src/audio/context.js', () => {
  const param = (v = 0, owner = null) => ({ value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, cancelAndHoldAtTime() {}, setTargetAtTime(x) { rec.targets.push(owner); this.value = x; }, setValueCurveAtTime() {} });
  let id = 0;
  const c = { currentTime: 1, sampleRate: 48000, state: 'running' };
  const node = (extra = {}) => { const n = { id: ++id, context: c, gain: param(1, 'gain' + id), frequency: param(440, 'freq' + id), detune: param(0), Q: param(1), pan: param(0), connect: (to) => to, disconnect() {}, start() {}, stop() { rec.stops++; }, addEventListener() {}, ...extra }; return n; };
  Object.assign(c, {
    createGain: () => node(), createBiquadFilter: () => node({ type: 'lowpass' }), createOscillator: () => { rec.osc++; return node({ setPeriodicWave() {} }); },
    createStereoPanner: () => node(), createBufferSource: () => node({ buffer: null, loop: false }), createChannelMerger: () => node(), createPeriodicWave: () => ({}),
    createBuffer: (ch, len) => ({ length: len, getChannelData: () => new Float32Array(len) }), createDelay: () => node({ delayTime: param(0) }),
  });
  const send = (n) => { const s = c.createGain(); s.gain.value = 0.5; return s; };
  return { getContext: () => c, masterNode: () => node(), sendToReverb: send, sendToHall: send, midiFreq: (m, a4 = 440) => a4 * Math.pow(2, (m - 69) / 12), peekContext: () => c };
});
describe('пэд: настройки на ходу', () => {
  it('live() правит параметры звучащего пэда: ни одного нового генератора (кроме шимера), ни одной остановки', async () => {
    const { createDrone, normalizeDrone: nd } = await import('../src/audio/drone.js');
    const st = nd({ sound: 'warm', pc: 9, layers: { 2: true, 3: true, 4: true }, vol: 0.7 });
    const bus = { id: 'bus', connect() {} };
    const dr = createDrone({ mixer: { state: { mode: 'smooth' }, bus: () => bus, wet: () => null }, getSettings: () => st });
    dr.start();
    expect(dr.on).toBe(true);
    const osc0 = rec.osc, stops0 = rec.stops;
    rec.targets.length = 0;
    st.bright = 0.9; st.move = 0.9; st.width = 0.1; st.rev = 0.7; st.hall = 0.8; st.layerVol = { 2: 0.2, 3: 0.5, 4: 0.9 }; st.lcOn = true; st.lc = 120; st.room = false;
    dr.live();
    expect(rec.osc).toBe(osc0);
    expect(rec.stops).toBe(stops0);
    expect(rec.targets.length).toBeGreaterThan(8); // слои, зал, движение, срезы — всё параметрами
    // шимер и «Air» включают лениво — новые узлы, но звучащие не трогаются
    st.shimmer = 0.5; st.air = 0.5;
    dr.live();
    expect(rec.stops).toBe(stops0);
    expect(rec.osc).toBeGreaterThan(osc0);
    // и обратно в ноль: только параметры
    const osc1 = rec.osc;
    st.shimmer = 0; st.air = 0;
    dr.live();
    expect(rec.osc).toBe(osc1); expect(rec.stops).toBe(stops0);
    // отдельные методы громкости слоёв, зала, срезов — тоже без пересоздания
    dr.layerVol(); dr.setHall(0.1); dr.setReverb(0.3); dr.cuts();
    expect(rec.osc).toBe(osc1); expect(rec.stops).toBe(stops0);
  });
});
