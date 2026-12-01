import { describe, it, expect } from 'vitest';
import { runLegacy } from './legacy.js';
import {
  lsizes, lpos, getWS, fixWS, halves, setLayout, closePane, dropTool, addPane, assign, sizeOf, wsKey, visible, normLayout, snapFracs, snapTo, stripH, LAYOUTS as TWO,
} from '../src/core/workspace.js';

const L = runLegacy([/^const LMAP=/, /^function lsizes\(/, /^function lpos\(/, /^function sizeOf\(/], '{lsizes,lpos,sizeOf}',
  { WS: () => ({ layout: globalThis.__lay }), __lay: 'HH' });
const ALL = ['metro', 'tuner', 'piano', 'drone', 'theory', 'audio', 'notes'];
const LAYOUTS = ['F', 'HH', 'HQ', 'HS', 'QH', 'QQ', 'QS', 'SH', 'SQ', 'SS', 'L1', 'L2', 'L12', 'L21', 'L4'];

describe('рабочее пространство — как в прототипе', () => {
  it('размеры и положение окон в раскладках', () => {
    for (const l of LAYOUTS) {
      expect(lsizes(l), l).toEqual(L.lsizes(l));
      expect(lpos(l), l).toEqual(L.lpos(l));
    }
  });
  it('размер окна по пикселям', () => {
    const W = 380, H = 700;
    for (const [w, h] of [[380, 700], [380, 340], [185, 340], [380, 160], [185, 700], [300, 500], [370, 470], [220, 340]]) {
      expect(sizeOf('HH', w, h, W, H), w + '×' + h).toBe(L.sizeOf({ offsetWidth: w, offsetHeight: h }, W, H));
    }
    expect(sizeOf('F', 10, 10, W, H)).toBe('full');
  });
});

describe('рабочее пространство — действия', () => {
  const ws = (layout, panes = ALL.slice(), focus = 0) => ({ layout, panes, focus, sub: {}, ratio: 0.5 });
  it('новая сессия берёт раскладку свободной практики; ключи сессий', () => {
    const dev = { wsMap: { free: { layout: 'L2', panes: ['piano', 'metro'], focus: 0 } } };
    const w = getWS(dev, { type: 'song', songId: 's1' });
    // занятие с песней открывается с набором (02.12.2026), раскладка свободной практики к нему не переносится
    expect(w.layout).toBe('HH');
    expect(w.panes.slice(0, 3)).toEqual(['notes', 'metro', 'audio']);
    expect(getWS(dev, null).panes.slice(0, 2)).toEqual(['piano', 'metro']); // свободная практика — своя раскладка
    expect(dev.wsMap['song:s1']).toBe(w);
    expect([null, { type: 'free' }, { type: 'tool', tool: 'metro' }].map(wsKey)).toEqual(['free', 'free', 'tool:metro']);
    // первая раскладка (02.12.2026): материалы и метроном — в двух окнах, медиатека — третьей, дальше прочие
    const first = getWS({}, null);
    expect(first.layout).toBe('HH');
    expect(first.panes.slice(0, 3)).toEqual(['notes', 'metro', 'audio']);
    expect([...first.panes].sort()).toEqual([...ALL].sort());
  });
  it('выключенные инструменты убираются, старые окна переименовываются', () => {
    const w = fixWS(ws('QQ', ['metro', 'circle', 'audio', 'tuner'], 3), ['metro', 'tuner', 'theory', 'audio']);
    // четыре окна старой версии → два: первое сверху и первое снизу (normLayout), остальные — в запасе
    expect(w.layout).toBe('HH');
    expect(w.panes).toEqual(['metro', 'audio', 'theory', 'tuner']);
    expect(w.focus).toBe(0);
    expect(fixWS(ws('QQ', ['metro'], 3), ['metro']).panes).toEqual(['metro']);
  });
  it('бывшие общие окна (метроном+тюнер, пианино+пэды) — каждому инструменту своё', () => {
    const w = { layout: 'HH', panes: ['rhythm', 'keys', 'theory'], focus: 0, sub: { rhythm: 'tuner', keys: 'drone' } };
    fixWS(w, ['metro', 'tuner', 'piano', 'drone', 'theory']);
    expect(visible(w)).toEqual(['tuner', 'drone']);
    expect(w.panes).toEqual(['tuner', 'drone', 'theory', 'metro', 'piano']);
    expect(fixWS({ layout: 'F', panes: ['rhythm'], focus: 0 }, ['metro', 'tuner']).panes).toEqual(['metro', 'tuner']);
  });
  it('бросить инструмент: весь экран делится надвое, поделённый — замена', () => {
    let w = ws('F');
    expect(dropTool(w, 'piano', 0, 'bottom')).toBe(1);
    expect([w.layout, visible(w)]).toEqual(['HH', ['metro', 'piano']]);
    // третьего окна нет: бросок на окно заменяет инструмент (боковые и верхние зоны — то же)
    expect(dropTool(w, 'theory', 1, 'right')).toBe(1);
    expect([w.layout, visible(w)]).toEqual(['HH', ['metro', 'theory']]);
    expect(dropTool(w, 'audio', 0, 'top')).toBe(0);
    expect(visible(w)).toEqual(['audio', 'theory']);
    // уже на экране — окна меняются местами
    expect(dropTool(w, 'theory', 0, 'center')).toBe(0);
    expect(visible(w)).toEqual(['theory', 'audio']);
  });
  it('закрыть окно и добавить окно', () => {
    const w = ws('HH', ['metro', 'piano', 'theory', 'audio', 'notes']);
    closePane(w, 1);
    expect([w.layout, visible(w)]).toEqual(['F', ['metro']]);
    expect(addPane(w, 0, 'bottom')).toBe(1);
    expect(visible(w)).toEqual(['metro', 'piano']); // следующее окно — первый инструмент, которого нет на экране
    const full = ws('HH', ['a', 'b']);
    expect(addPane(full, 0, 'bottom')).toBe(null);
    expect(halves(ws('QH')).bot).toEqual(['piano']);
  });
  it('раскладок две; прежние (четверти, полосы, три окна) приводятся к двум окнам', () => {
    expect(TWO).toEqual(['F', 'HH']);
    for (const l of ['HQ', 'QH', 'QQ', 'SS', 'HS', 'SQ']) {
      const w = normLayout({ layout: l, panes: ['a', 'b', 'c', 'd', 'e'], focus: 3 });
      expect([w.layout, w.focus]).toEqual(['HH', 0]);
    }
    // HQ: сверху половина (a), снизу две четверти (b, c) → a и b
    expect(normLayout({ layout: 'HQ', panes: ['a', 'b', 'c'], focus: 0 }).panes).toEqual(['a', 'b', 'c']);
    // QH: сверху две четверти (a, b), снизу половина (c) → a и c, остальные сзади
    expect(normLayout({ layout: 'QH', panes: ['a', 'b', 'c'], focus: 1 }).panes).toEqual(['a', 'c', 'b']);
    expect(normLayout({ layout: 'X', panes: ['a'], focus: 0 }).layout).toBe('F');
    expect(normLayout({ layout: 'F', panes: ['a'], focus: 0 }).layout).toBe('F');
    expect(getWS({ wsMap: { free: { layout: 'QQ', panes: ['metro', 'tuner', 'drone', 'voice'], focus: 2 } } }, { type: 'free' }).layout).toBe('HH');
  });
  it('границу окон ставят на три места: пополам и полоска (если инструмент умеет)', () => {
    const min = (id) => ({ notes: 'half', piano: 'half', theory: 'quarter' }[id] || null);
    const w = (a, b) => ({ layout: 'HH', panes: [a, b], focus: 0 });
    // ноты сверху, метроном снизу: пополам и полоска снизу (84 из 730)
    const f1 = snapFracs(w('notes', 'metro'), 730, min);
    expect(f1.length).toBe(2);
    expect(f1[0]).toBe(0.5);
    expect(f1[1]).toBeCloseTo(1 - 84 / 730, 5);
    // два тонких инструмента: полоска и сверху, и снизу
    expect(snapFracs(w('metro', 'drone'), 730, min).length).toBe(3);
    // ни одному полоска не положена (ноты и пианино; теория — не меньше четверти): только пополам
    expect(snapFracs(w('notes', 'piano'), 730, min)).toEqual([0.5]);
    expect(snapFracs(w('theory', 'piano'), 730, min)).toEqual([0.5]);
    // липнет к ближайшему
    expect(snapTo(f1, 0.62)).toBe(0.5);
    expect(snapTo(f1, 0.8)).toBeCloseTo(f1[1], 5);
    expect(snapFracs({ layout: 'F', panes: ['metro'], focus: 0 }, 730, min)).toEqual([0.5]);
    // высота полоски: метроном, диктофон, плеер, таймер — тонкая; дрон выше; неизвестный — средняя
    expect([stripH('metro'), stripH('voice'), stripH('audio'), stripH('timer'), stripH('drone'), stripH('x')]).toEqual([84, 84, 84, 84, 130, 100]);
  });
  it('инструмент в окно в фокусе; смена раскладки сбрасывает фокус', () => {
    const w = ws('HH', ALL.slice(), 1);
    expect(assign(w, 'metro')).toBe(1);
    expect(visible(w)).toEqual(['tuner', 'metro']);
    expect(assign(w, 'metro')).toBe(-1);
    setLayout(w, 'F', ['notes']);
    expect([w.focus, w.panes[0], w.panes.length]).toEqual([0, 'notes', 7]);
  });
});

import { getWS as getWS2 } from '../src/core/workspace.js';
describe('раскладка на компьютере', () => {
  it('первая свободная практика — два окна: материалы и метроном, третья — медиатека', () => {
    const w = getWS2({}, null, { desk: true });
    expect(w.layout).toBe('HH');
    expect(w.panes.slice(0, 3)).toEqual(['notes', 'metro', 'audio']);
  });
  it('сохранённая раскладка не меняется', () => {
    const d = { wsMap: { free: { layout: 'F', panes: ['tuner'], focus: 0 } } };
    expect(getWS2(d, null, { desk: true }).layout).toBe('F');
  });
});

// Сколько кнопок помещается в окне (слово автора 14.11.2026): 1/8 — одна, четверть — две, низкая полоса — по высоте
import { fitOf } from '../src/core/workspace.js';
import { it as it2, expect as expect2 } from 'vitest';
it2('fitOf: по площади и по короткой стороне', () => {
  expect2(fitOf(436, 92)).toBe(1); // 1/8 на боку
  expect2(fitOf(206, 406)).toBe(2); // четверть стоя
  expect2(fitOf(884, 184)).toBe(2); // половина на боку — один ряд
  expect2(fitOf(423, 406)).toBe(4); // половина стоя
  expect2(fitOf(423, 823)).toBe(9);
});
