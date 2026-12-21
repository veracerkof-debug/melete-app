// Блокнот: «Скопировать текстом» — список песен с тональностями и заметками (слово автора 20.12.2026)
import { describe, it, expect } from 'vitest';
import { listText, songLine, setlistLines } from '../src/music/notebookmd.js';

const b = (t, text, extra = {}) => ({ id: 'b' + Math.random(), t, text, ...extra });

describe('songLine', () => {
  it('ссылка на песню с тональностью → «Название — тональность»', () => {
    expect(songLine('[[s:a1|Великий Бог]] · G')).toBe('Великий Бог — G');
    expect(songLine('[[s:a1|Круг]] · A · 96')).toBe('Круг — A · 96');
    expect(songLine('[[s:a1|Круг]]')).toBe('Круг');
  });
  it('живое название берётся из библиотеки', () => {
    expect(songLine('[[s:a1|Старое]] · D', (id) => (id === 'a1' ? 'Новое' : null))).toBe('Новое — D');
  });
  it('строка без песни в начале — не песня', () => {
    expect(songLine('заметка про [[s:a1|Круг]]')).toBe(null);
    expect(songLine('')).toBe(null);
  });
});

describe('listText', () => {
  it('нумерованный список: номера, порядок, заметка под песней с отступом', () => {
    const page = { title: 'Воскресенье', blocks: [
      b('ol', '[[s:a|Великий Бог]] · G'),
      b('ol', '[[s:c|Круг]] · A'),
      b('p', 'заметка…', { d: 1 }),
    ] };
    expect(listText(page)).toBe('Воскресенье\n\n1. Великий Бог — G\n2. Круг — A\n   заметка…');
  });
  it('без нумерованного списка — строки как есть, только ссылки раскрыты', () => {
    const page = { title: '', blocks: [b('p', '[[s:a|Великий Бог]] · G'), b('p', 'тихо, без барабанов'), b('p', '[[s:c|Круг]] · A')] };
    expect(listText(page)).toBe('Великий Бог — G\nтихо, без барабанов\nКруг — A');
  });
  it('оформление и ссылки внутри заметок убираются', () => {
    const page = { title: '', blocks: [b('p', '**громко** после [[s:a|Круг]]')] };
    expect(listText(page)).toBe('громко после Круг');
  });
  it('живой сет-лист — по снимку, с номерами', () => {
    const page = { title: '', blocks: [b('setlist', '', { snap: { title: 'Служение', songs: [{ id: 'a', title: 'Великий Бог', key: 'G' }, { id: 'c', title: 'Круг', key: '' }] } })] };
    expect(listText(page)).toBe('Служение\n1. Великий Бог — G\n2. Круг');
  });
  it('нумерация сбрасывается после заметки обычным абзацем', () => {
    const page = { title: '', blocks: [b('ol', '[[s:a|А]] · C'), b('p', 'перерыв'), b('ol', '[[s:c|Б]] · D')] };
    expect(listText(page)).toBe('1. А — C\nперерыв\n1. Б — D');
  });
  it('пустая страница — пустой текст; заголовок можно не ставить', () => {
    expect(listText({ title: '', blocks: [] })).toBe('');
    expect(listText({ title: 'Т', blocks: [b('ol', '[[s:a|А]] · C')] }, { title: false })).toBe('1. А — C');
  });
  it('setlistLines без снимка — пусто', () => { expect(setlistLines(null)).toEqual([]); });
});
