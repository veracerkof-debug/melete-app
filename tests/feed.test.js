import { describe, it, expect, vi } from 'vitest';
import { htmlText, holyricsWebUrl, holyricsWebText, frameFromHolyrics, parseDeixisLink, deixisStateUrl, deixisImgUrl, frameFromDeixis, countdownLeft, countdownText, metaLine, frameSig } from '../src/core/feed.js';
import { createFeed } from '../src/core/feedsrc.js';
import * as BIBLE from './fixtures/deixis-bible.js';

// «Экран зала»: разбор ответов Holyrics и Deixis в один кадр (feed.js) и опрос с подменённой сетью (feedsrc.js)
describe('Holyrics: веб-вывод', () => {
  it('HTML слайда → строки; служебные span и теги убраны, сущности раскрыты', () => {
    expect(htmlText('<span id="text-force-update_1">x</span>Свят, свят<br>Господь&nbsp;Бог<br/><b>Вседержитель</b> &amp; &#1040;')).toBe('Свят, свят\nГосподь Бог\nВседержитель & А');
    expect(htmlText('<div>a</div><div>b</div><script>evil()</script>')).toBe('a\nb');
  });
  it('адрес: только IP — основной вывод; путь сцены — его JSON; чужие пути — нет', () => {
    expect(holyricsWebUrl('192.168.1.5').url).toBe('http://192.168.1.5/view/text.json');
    expect(holyricsWebUrl('http://192.168.1.5:80/stage-view/text').url).toBe('http://192.168.1.5/stage-view/text.json');
    expect(holyricsWebUrl('192,168,1,5:8080/view/text2').url).toBe('http://192.168.1.5:8080/view/text2.json');
    expect(holyricsWebUrl('192.168.1.5/settings')).toBeNull();
    expect(holyricsWebUrl('')).toBeNull();
  });
  it('ответ: пусто — пустая строка; текст в map.text или text; не JSON — null', () => {
    expect(holyricsWebText('{"type":"empty"}')).toBe('');
    expect(holyricsWebText('{"map":{"text":"a<br>b"}}')).toBe('a\nb');
    expect(holyricsWebText({ text: 'c' })).toBe('c');
    expect(holyricsWebText('<html>ошибка</html>')).toBeNull();
  });
});

describe('Holyrics: API', () => {
  const slides = [{ number: 1, text: 'Куплет 1<br>строка', slide_description: 'Verse 1' }, { number: 2, text: 'Припев', slide_description: 'Chorus' }];
  it('песня: текущий и следующий слайд, номер, тональность и темп', () => {
    const f = frameFromHolyrics({ id: 'p1', type: 'song', name: 'Велик Бог', slide_number: 1, total_slides: 2, song_id: 7 }, { slides, song: { key: 'G', bpm: '72', time_sig: '4/4' } });
    expect(f).toMatchObject({ kind: 'text', title: 'Велик Бог', text: 'Куплет 1\nстрока', next: 'Припев', ref: 'Verse 1', slide: { n: 1, total: 2 }, key: 'G', bpm: 72, time: '4/4', songId: '7' });
    expect(metaLine(f)).toBe('G · 72 bpm · 4/4');
  });
  it('Писание: слайдов API не даёт — текст из веб-вывода, место — имя презентации', () => {
    const f = frameFromHolyrics({ id: 'v', type: 'verse', name: 'Ин 3:16', slide_number: 1, total_slides: 1 }, { web: 'Ибо так возлюбил Бог мир' });
    expect(f).toMatchObject({ kind: 'verse', text: 'Ибо так возлюбил Бог мир', ref: 'Ин 3:16' });
  });
  it('чёрный и пустой слайд; ничего не показано; превью слайда — картинка', () => {
    expect(frameFromHolyrics({ id: 'p', slide_type: 'black' }).kind).toBe('black');
    expect(frameFromHolyrics({ id: 'p', slide_type: 'wallpaper' }).kind).toBe('blank');
    expect(frameFromHolyrics(null).kind).toBe('blank');
    expect(frameFromHolyrics(null, { web: 'текст' })).toMatchObject({ kind: 'text', text: 'текст' });
    const f = frameFromHolyrics({ id: 'p', type: 'image', slide_number: 1 }, { slides: [{ number: 1, preview: 'QUJD' }] });
    expect(f.img.data).toBe('data:image/jpeg;base64,QUJD');
  });
});

describe('Deixis', () => {
  const link = parseDeixisLink('http://192.168.1.20:8095/view?k=abcDEF123');
  it('ссылка зрителей: адрес и ключ; без ключа — нет', () => {
    expect(link).toEqual({ base: 'http://192.168.1.20:8095', key: 'abcDEF123' });
    expect(parseDeixisLink('http://192.168.1.20:8095/view')).toBeNull();
    expect(parseDeixisLink('http://x/view?k=a b')).toBeNull();
    expect(parseDeixisLink('http://x:1/view?k=abcdef&screen=1&t=tok12345678').token).toBe('tok12345678');
    expect(deixisStateUrl(link, 42)).toBe('http://192.168.1.20:8095/view/state?k=abcDEF123&v=42');
    expect(deixisImgUrl(link, '/view/file/ff', 1280)).toBe('http://192.168.1.20:8095/view/file/ff?k=abcDEF123&w=1280');
  });
  it('текст и Писание, следующий слайд, поправка часов', () => {
    const r = frameFromDeixis({ rev: 7, state: { mode: 'NORMAL', now: 1000, content: { type: 'scripture', ref: 'Пс 22', blocks: [{ text: 'Господь — Пастырь мой' }, { text: 'я ни в чём не буду нуждаться' }] }, next: { type: 'text', text: 'Аминь' } } }, 1500);
    expect(r.rev).toBe(7);
    expect(r.offset).toBe(500);
    expect(r.frame).toMatchObject({ kind: 'verse', ref: 'Пс 22', text: 'Господь — Пастырь мой\n\nя ни в чём не буду нуждаться', next: 'Аминь' });
  });
  it('новый вид Библии (Deixis 0.10.79): переводы друг под другом, общий адрес на двух языках, названия переводов', () => {
    const f = frameFromDeixis(BIBLE.state(BIBLE.stacked)).frame;
    expect(f).toMatchObject({ kind: 'verse', ref: 'От Иоанна 3:16 · John 3:16' });
    expect(f.text.split('\n\n')).toHaveLength(2); // прежний текст кадра остаётся: «Дальше:» и подпись кадра
    expect(f.sc).toEqual({
      blocks: [{ text: BIBLE.stacked.blocks[0].text, label: '' }, { text: BIBLE.stacked.blocks[1].text, label: '' }],
      ref: 'От Иоанна 3:16 · John 3:16', modules: 'RST · KJV', part: '', top: false, align: 'center', size: null,
    });
  });
  it('новый вид Библии: часть длинного стиха, выравнивание и размер из слайда; адрес сверху; названия под текстом', () => {
    const f = frameFromDeixis(BIBLE.state(BIBLE.split)).frame;
    expect(f.sc).toMatchObject({ part: '2/2', align: 'left', size: 0.055, modules: 'RST · KJV' });
    const top = frameFromDeixis(BIBLE.state({ ...BIBLE.stacked, refPosition: 'TOP', align: null, style: { align: 'RIGHT' }, modules: null, blocks: [{ text: 'a', label: 'RST' }, { text: 'b', label: 'KJV' }] })).frame.sc;
    expect(top).toMatchObject({ top: true, align: 'right', modules: '', blocks: [{ text: 'a', label: 'RST' }, { text: 'b', label: 'KJV' }] });
    // другая часть того же стиха — другой кадр (экран перерисуется)
    expect(frameSig(frameFromDeixis(BIBLE.state({ ...BIBLE.split, part: '1/2' })).frame)).not.toBe(frameSig(f));
  });
  it('старые слайды Писания — прежним видом: рядом в две колонки, без новых полей, адрес у каждого перевода', () => {
    const side = frameFromDeixis(BIBLE.state(BIBLE.sideBySide)).frame;
    expect(side.sc).toBeUndefined();
    expect(side).toMatchObject({ kind: 'verse', ref: 'Пс 22:1', text: BIBLE.sideBySide.blocks[0].text + '\n\n' + BIBLE.sideBySide.blocks[1].text });
    // новый Deixis, но «рядом» — тоже прежний вид
    expect(frameFromDeixis(BIBLE.state({ ...BIBLE.stacked, sideBySide: true })).frame.sc).toBeUndefined();
    // адрес у каждого перевода — прежний вид, адрес — первого
    const per = frameFromDeixis(BIBLE.state({ ...BIBLE.stacked, ref: null, modules: null, blocks: [{ text: 'a', ref: 'Ин 3:16 · RST' }, { text: 'b', ref: 'John 3:16 · KJV' }] })).frame;
    expect(per.sc).toBeUndefined();
    expect(per.ref).toBe('Ин 3:16 · RST');
  });
  it('режимы: чёрный, заставка, «очистить»; картинка и PDF — путь для запроса', () => {
    expect(frameFromDeixis({ rev: 1, state: { mode: 'BLACK' } }).frame.kind).toBe('black');
    expect(frameFromDeixis({ rev: 1, state: { mode: 'LOGO', logoImage: { sha256: 'aa' } } }).frame.img.path).toBe('/view/file/aa');
    expect(frameFromDeixis({ rev: 1, state: { mode: 'CLEAR', content: { type: 'text', text: 'x' } } }).frame.kind).toBe('blank');
    expect(frameFromDeixis({ rev: 1, state: { content: { type: 'image', file: { sha256: 'bb', name: 'фото' } } } }).frame.img.path).toBe('/view/file/bb');
    expect(frameFromDeixis({ rev: 1, state: { content: { type: 'pdf', page: 3, file: { sha256: 'cc' } } } }).frame.img.path).toBe('/view/page/cc/3');
    expect(frameFromDeixis({ nothing: 1 })).toBeNull();
  });
  it('отсчёт: идёт — по часам Deixis; на паузе — остаток; после нуля — по настройке', () => {
    const cd = { endsAt: 10_000, remainingMs: 4000, running: true, format: 'AUTO', afterZero: 'HOLD' };
    expect(countdownLeft(cd, 500, 5500)).toBe(5000);
    expect(countdownLeft({ ...cd, running: false }, 0, 0)).toBe(4000);
    expect(countdownText(cd, 245_000)).toBe('4:05');
    expect(countdownText(cd, 3_723_000)).toBe('1:02:03');
    expect(countdownText(cd, -5000)).toBe('0:00');
    expect(countdownText({ ...cd, afterZero: 'OVERTIME' }, -12_000)).toBe('+0:12');
    expect(countdownText({ ...cd, afterZero: 'HIDE' }, -1)).toBe('');
  });
});

describe('опрос источника (подменённая сеть)', () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  it('Deixis: долгий опрос с номером состояния; 403 — «ключ»; связь восстанавливается', async () => {
    vi.useFakeTimers();
    const urls = [], frames = [], states = [];
    let n = 0;
    const get = vi.fn(async (url) => {
      urls.push(url); n++;
      if (n === 2) return { status: 403, data: '' };
      const rev = Math.min(n, 3);
      return { status: 200, data: JSON.stringify({ rev, state: { mode: 'NORMAL', content: { type: 'text', text: 'слайд ' + rev } } }) };
    });
    const f = createFeed({ src: 'deixis', link: 'http://192.168.1.20:8095/view?k=abcDEF123' }, { get, onFrame: (x) => frames.push(x.text), onState: (s) => states.push(s.id + (s.reason ? ':' + s.reason : '')) });
    f.start();
    await vi.advanceTimersByTimeAsync(200);
    expect(urls[0]).not.toContain('&v=');
    expect(urls[1]).toContain('&v=1');
    await vi.advanceTimersByTimeAsync(3000);
    expect(states).toContain('error:key');
    await vi.advanceTimersByTimeAsync(1000);
    expect(frames).toEqual(['слайд 1', 'слайд 3']);
    expect(urls.length).toBeLessThan(20); // Deixis ответил сразу — опрос не крутится
    expect(states.at(-1)).toBe('ok');
    f.stop();
    const was = urls.length;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(urls.length).toBe(was);
    vi.useRealTimers();
    await tick();
  });
  it('Holyrics: слайды — один раз на презентацию, тональность — один раз на песню; одинаковый кадр не перерисовывается', async () => {
    vi.useFakeTimers();
    const calls = [], frames = [];
    let slide = 1;
    const call = vi.fn(async (cfg, action, data) => {
      calls.push(action + (data.include_slides ? '+slides' : ''));
      if (action === 'GetSong') return { status: 'ok', data: { key: 'D', bpm: 80 } };
      return { status: 'ok', data: { id: 'p1', type: 'song', name: 'Песня', slide_number: slide, total_slides: 2, song_id: 5, ...(data.include_slides ? { slides: [{ number: 1, text: 'раз' }, { number: 2, text: 'два' }] } : {}) } };
    });
    const f = createFeed({ src: 'holyrics', holyrics: { addr: '192.168.1.10', port: '8091', token: 'tok' } }, { call, get: async () => ({ status: 500, data: '' }), onFrame: (x) => frames.push(x.text + '|' + x.key) });
    f.start();
    await vi.advanceTimersByTimeAsync(1200);
    slide = 2;
    await vi.advanceTimersByTimeAsync(600);
    f.stop();
    expect(calls.filter((c) => c.endsWith('+slides'))).toHaveLength(1);
    expect(calls.filter((c) => c === 'GetSong')).toHaveLength(1);
    expect(frames).toEqual(['раз|D', 'два|D']);
    vi.useRealTimers();
  });
  it('Holyrics без связи: ошибка с причиной, последний кадр остаётся, пауза растёт', async () => {
    vi.useFakeTimers();
    const states = [];
    const call = vi.fn(async () => { throw Object.assign(new Error('net'), { reason: 'net', detail: 'timeout' }); });
    const f = createFeed({ src: 'holyrics', holyrics: { addr: '192.168.1.10', port: '8091', token: 'tok' } }, { call, onState: (s) => states.push(s.id + ':' + s.reason) });
    f.start();
    await vi.advanceTimersByTimeAsync(9000); // 1 + 2 + 5 с
    expect(states).toEqual(['error:net']);
    expect(call.mock.calls.length).toBeLessThanOrEqual(5);
    f.stop();
    vi.useRealTimers();
  });
  it('кадр и подпись: одинаковые кадры — одна подпись', () => {
    const a = frameFromHolyrics({ id: 'p', type: 'song', slide_number: 1 }, { slides: [{ number: 1, text: 'x' }] });
    expect(frameSig(a)).toBe(frameSig({ ...a }));
  });
});
