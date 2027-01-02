// Вид сцены: сценарии, режимы аккордов, громкости и драм-пэды (слово автора 20.12.2026)
import { describe, it, expect } from 'vitest';
import { CHORD_MODES, CHORD_SHOW, chordMode, nextChordMode, SCENES, SCENE_IDS, BLOCKS, viewOf, setView, sceneHides, knobsFor } from '../src/core/stageview.js';
import { lyricsHTML } from '../src/music/lyrics.js';
import { chordsAbove } from '../src/core/stage.js';

describe('аккорды: одна кнопка, три режима', () => {
  it('по кругу: с аккордами → без аккордов → только аккорды → с аккордами', () => {
    expect(nextChordMode('both')).toBe('text');
    expect(nextChordMode('text')).toBe('chords');
    expect(nextChordMode('chords')).toBe('both');
  });
  it('неизвестное значение — «с аккордами»', () => {
    expect(chordMode(undefined)).toBe('both');
    expect(chordMode('x')).toBe('both');
    expect(nextChordMode('мусор')).toBe('text');
  });
  it('каждый режим отдаёт текст, как ждёт lyricsHTML', () => {
    const txt = chordsAbove('[G]О Господь мой [C]Бог\nбез аккордов');
    const both = lyricsHTML(txt, 0, null, { show: CHORD_SHOW.both });
    const text = lyricsHTML(txt, 0, null, { show: CHORD_SHOW.text });
    const chords = lyricsHTML(txt, 0, null, { show: CHORD_SHOW.chords });
    expect(both).toContain('Господь'); expect(both).toContain('class="chd"');
    expect(text).toContain('Господь'); expect(text).not.toContain('class="chd"');
    expect(chords).toContain('class="chd"'); expect(chords).not.toContain('Господь'); expect(chords).not.toContain('без аккордов');
    CHORD_MODES.forEach((m) => expect(CHORD_SHOW[m]).toBeTruthy());
  });
});

describe('настройки вида', () => {
  it('пустые и испорченные данные — умолчания', () => {
    expect(viewOf({})).toEqual({ scene: 'all', chords: 'both', knobs: true, drums: true, timer: true, auto: true });
    expect(viewOf({ stageView: { scene: 'нет', chords: 5, knobs: 0, drums: null } })).toEqual({ scene: 'all', chords: 'both', knobs: true, drums: true, timer: true, auto: true });
    expect(viewOf(null).scene).toBe('all');
  });
  it('setView пишет только известные поля и приводит значения', () => {
    const st = { stageView: { scene: 'bed' } };
    setView(st, { chords: 'chords', knobs: false, junk: 1 });
    expect(st.stageView).toEqual({ scene: 'bed', chords: 'chords', knobs: false, drums: true, timer: true, auto: true });
    setView(st, { scene: 'мусор' });
    expect(st.stageView.scene).toBe('all');
  });
});

describe('сценарии', () => {
  const vis = (scene, extra = {}) => BLOCKS.filter((id) => !sceneHides({ scene, ...extra }).blocks.includes(id));
  it('«Всё» ничего не прячет', () => {
    expect(vis('all')).toEqual(BLOCKS);
    expect(sceneHides({ scene: 'all' })).toMatchObject({ text: true, list: true, timer: true, knobs: true, drums: true });
  });
  it('«Текст и аккорды» — только текст, без списка песен и таймера', () => {
    expect(vis('lyrics')).toEqual(['main']);
    expect(sceneHides({ scene: 'lyrics' })).toMatchObject({ text: true, list: false, timer: false });
  });
  it('«Без текста» — всё, кроме метронома, текста и аккордов', () => {
    expect(vis('sound')).toEqual(BLOCKS.filter((id) => id !== 'tempo'));
    expect(sceneHides({ scene: 'sound' }).text).toBe(false);
  });
  it('«Подложка и метроном» — пэды фона и метроном', () => {
    expect(vis('bed').sort()).toEqual(['keys', 'padfx', 'tempo'].sort());
  });
  it('во время правки раскладки сценарий не действует', () => {
    expect(sceneHides({ scene: 'lyrics' }, true).blocks).toEqual([]);
  });
  it('«Драм-пэды» выключены — блок ударных скрыт в любом сценарии', () => {
    SCENE_IDS.forEach((s) => expect(sceneHides({ scene: s, drums: false }).blocks).toContain('drums'));
    expect(sceneHides({ scene: 'all', knobs: false }).knobs).toBe(false);
  });
  it('карта сценариев называет только существующие блоки', () => {
    Object.values(SCENES).forEach((sc) => [...(sc.show || []), ...(sc.hide || [])].forEach((id) => expect(BLOCKS).toContain(id)));
  });
});

describe('крутилки — у того, что на экране (слово автора 02.01.2027)', () => {
  it('всё видно — все шесть, в прежнем порядке', () => { expect(knobsFor(BLOCKS)).toEqual(['media', 'pad', 'sounds', 'metro', 'arp', 'glide']); });
  it('нет метронома и звуков — нет «Клика» и «Звуков»; остальные на месте', () => { expect(knobsFor(['main', 'player', 'padfx', 'keys', 'bar'])).toEqual(['media', 'pad', 'arp', 'glide']); });
  it('блока нет, но звучит — крутилка остаётся', () => { expect(knobsFor(['main'], { metro: true })).toEqual(['metro']); });
  it('секундомер можно скрыть', () => { expect(sceneHides({ scene: 'all', timer: false }).timer).toBe(false); });
});
