// Сет-листы (слово автора 29.11.2026: «у меня куча сет-листов»): редактор с быстрым выбором, «Сет-листы» на сцене и в календаре,
// выбор песен в библиотеке → «В сет-лист…», история с поиском и копией на новую дату; телефон 390×844 и компьютер 1536×790.
// Снимки — в папку из SL_SHOTS.
import { test, expect } from './melete.js';

const SHOTS = process.env.SL_SHOTS || '';
const shot = (page, n) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + n + '.png' }) : null);
const NOW = Date.now(), DAY = 86400000;
const notes = 'G       D/F#\nГосподь Ты Пастырь мой,\nEm      C\nЯ не буду нуждаться.\n';
const songs = [
  ['s1', 'Бог верный', 'G', 'Хвала'], ['s2', 'Господь Ты Пастырь мой', 'D', 'Поклонение'], ['s3', 'Всем своим сердцем', 'A', 'Хвала'],
  ['s4', 'Велик Господь', 'C', 'Хвала'], ['s5', 'Тихо я иду', 'E', 'Поклонение'], ['s6', 'Святый, Святый', 'G', 'Поклонение'],
].map(([id, title, key, genre], i) => ({ id, title, key, genre, artist: i % 2 ? 'Хор' : '', targetBpm: 70 + i * 4, notes, created: NOW + i }));
const ev = (id, title, dd, ids, stage = {}) => ({ id, title, kind: 'concert', start: NOW + dd * DAY, end: NOW + dd * DAY + 7200000, allDay: false, repeat: 'none', songs: ids, stage, updatedAt: NOW });
const seed = (page, events) => page.evaluate((events) => {
  const s = JSON.parse(localStorage.getItem('practice.v1'));
  s.events = events;
  localStorage.setItem('practice.v1', JSON.stringify(s));
}, events);
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).events.filter((e) => !e.deleted));
const clickJs = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return false; el.click(); return true; }, sel);

test('телефон: библиотека → выбрать все → «В сет-лист…» → новый; редактор: порядок, итог, шторка песен, перетаскивание', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs });
  await melete.tab('library'); await page.waitForTimeout(500);
  await expect(page.locator('button.stile3')).toHaveCount(6);
  await shot(page, 'p1-library');
  const b0 = await page.locator('button.stile3').first().boundingBox(); // выбор — удержанием (кнопки «Выбрать» нет, слово автора 01.12.2026)
  await page.mouse.move(b0.x + 40, b0.y + 20); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up();
  await page.locator('.hmenu button', { hasText: 'Выбрать несколько' }).click(); // удержание — одно меню (14.12.2026) await page.waitForTimeout(300);
  await expect(page.locator('.selbar .selt')).toContainText('1');
  await page.click('[data-act="selall"]'); await page.waitForTimeout(250);
  await expect(page.locator('.selbar .selt')).toContainText('6');
  await page.click('[data-act="selinv"]'); await page.waitForTimeout(250);
  await expect(page.locator('.selbar .selt')).toContainText('0'); // инвертировать «все» — никого
  await page.click('[data-act="selinv"]'); await page.waitForTimeout(250);
  await page.locator('button.stile3').nth(1).click(); await page.locator('button.stile3').nth(3).click(); // снять две
  await expect(page.locator('.selbar .selt')).toContainText('4');
  await shot(page, 'p2-select');
  await page.click('[data-act="selset"]'); await page.waitForTimeout(500);
  await expect(page.locator('.sheet .slhtop')).toBeVisible();
  await page.click('[data-slnew]'); await page.waitForTimeout(700);
  // редактор с четырьмя песнями; итог под названием, а не поверх списка
  await expect(page.locator('.sleditor .slrow.song')).toHaveCount(4);
  await expect(page.locator('[data-slsum]')).toContainText('4 песни');
  await expect(page.locator('[data-slsum]')).toContainText('мин');
  expect((await stored(page)).length).toBe(1); // сохранён сразу: песни выбраны
  await shot(page, 'p3-editor');
  // название
  await page.fill('[data-slf="title"]', 'Воскресенье 6 декабря'); await page.locator('[data-slf="title"]').blur(); await page.waitForTimeout(300);
  expect((await stored(page))[0].title).toBe('Воскресенье 6 декабря');
  // порядок: с клавиатуры (стрелка на ручке) — кнопок ▲▼ в строках больше нет
  await expect(page.locator('.sleditor [data-slmv]')).toHaveCount(0);
  const names = () => page.locator('.sleditor .slrow .slmn b').allInnerTexts();
  const first = (await names())[0];
  await page.locator('.slrow .slgrip').first().focus(); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300);
  expect((await names())[1]).toBe(first);
  expect((await stored(page))[0].songs[1]).toBe(songs.find((s) => s.title === first).id);
  // тональность: шторка настроек песни, нота-кнопка; в календарь — сдвиг (tr)
  await page.locator('.slrow .slkeyb').first().click(); await page.waitForTimeout(400);
  await expect(page.locator('.slsheet .slk')).toHaveCount(12);
  await page.locator('.slsheet .slk.on').evaluate((el) => el.nextElementSibling && el.nextElementSibling.click());
  await page.waitForTimeout(300);
  const st = (await stored(page))[0].stage;
  expect(Object.values(st).some((o) => o.tr === 1)).toBe(true);
  await shot(page, 'p4-song-sheet');
  await page.locator('.slsheet [data-close]').click(); await page.waitForTimeout(400);
  // шторка «Песни»: поиск, категории, выбрать все показанные, добавить
  await page.click('[data-slsongs]'); await page.waitForTimeout(400);
  await expect(page.locator('.sllibsheet .slsong')).toHaveCount(6);
  await expect(page.locator('.sllibsheet .slsong.in')).toHaveCount(4);
  await page.click('[data-slcat="g:Хвала"]'); await page.waitForTimeout(200);
  await expect(page.locator('.sllibsheet .slsong')).toHaveCount(3);
  await page.click('[data-slcat="all"]'); await page.waitForTimeout(200);
  await page.fill('[data-slq]', 'свят'); await page.waitForTimeout(200);
  await expect(page.locator('.sllibsheet .slsong')).toHaveCount(1);
  await page.fill('[data-slq]', ''); await page.waitForTimeout(200);
  await page.click('[data-slall1]'); await page.waitForTimeout(250);
  await expect(page.locator('[data-sladd]')).toContainText('2');
  await shot(page, 'p5-library-sheet');
  await page.click('[data-sladd]'); await page.waitForTimeout(600);
  expect((await stored(page))[0].songs.length).toBe(6);
  await expect(page.locator('.sllibsheet')).toHaveCount(0);
  await expect(page.locator('.sleditor .slrow.song')).toHaveCount(6);
  await expect(page.locator('[data-slsum]')).toContainText('6 песен');
  // перетаскивание: удержать пятую строку и вести наверх
  await page.evaluate(() => { document.querySelector('[data-slscroll]').scrollTop = 0; });
  const rows = page.locator('.sleditor .slrow .slmn');
  const b5 = await rows.nth(4).boundingBox(), b1 = await rows.nth(0).boundingBox();
  const moved = (await names())[4];
  await page.mouse.move(b5.x + 100, b5.y + b5.height / 2); await page.mouse.down(); await page.waitForTimeout(650);
  await page.mouse.move(b5.x + 100, b1.y + 4, { steps: 14 }); await page.waitForTimeout(200); await page.mouse.up(); await page.waitForTimeout(500);
  expect((await names())[0]).toBe(moved);
  expect((await stored(page))[0].songs[0]).toBe(songs.find((s) => s.title === moved).id);
  await shot(page, 'p6-after-drag');
  expect(errors).toEqual([]);
});

test('телефон: сцена → «Сет-листы»: переключить, править, новый; рабочая сцена → собрать из выбранного', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs });
  await seed(page, [ev('e1', 'Служение 1', 0, ['s1', 's2']), ev('e2', 'Служение 2', 7, ['s5', 's6', 's3'])]);
  await page.reload(); await page.waitForTimeout(1200);
  // сцена открывается кнопкой «Сцена» на главной: один сет-лист на сегодня — сразу на сцену
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(900);
  await expect(page.locator('.stage')).toHaveCount(1);
  expect(await melete.text('.sgsong.cur b')).toBe('Бог верный');
  await page.waitForTimeout(3000);
  const btn = page.locator('.stage [data-sg="more"]'), bb = await btn.boundingBox(); // сет-листы — в «⋯» верхнего ряда (14.12.2026)
  expect(bb.width).toBeGreaterThanOrEqual(40); expect(bb.height).toBeGreaterThanOrEqual(40);
  await shot(page, 's1-stage');
  await btn.click(); await page.waitForTimeout(300); await page.locator('.hmenu button', { hasText: 'Сет-листы' }).click(); await page.waitForTimeout(600);
  await expect(page.locator('.slh')).toHaveCount(2);
  await expect(page.locator('.slh.cur')).toHaveCount(1);
  await shot(page, 's2-sets');
  // «Править» из окна: открывает редактор; добавить песню; закрыть — сцена обновилась
  await page.click('.slh.cur .slhmain'); await page.waitForTimeout(250);
  await page.click('.slh.cur [data-slhedit]'); await page.waitForTimeout(600);
  await expect(page.locator('.sleditor .slrow')).toHaveCount(2);
  await page.click('[data-slsongs]'); await page.waitForTimeout(400);
  await page.click('[data-slsong="s4"]'); await page.click('[data-sladd]'); await page.waitForTimeout(500);
  await page.keyboard.press('Escape'); await page.waitForTimeout(500); // закрыть редактор
  if (await page.locator('.slhtop').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); } // и окно «Сет-листы» под ним
  await expect(page.locator('.sgsong')).toHaveCount(3);
  // выбрать другой — сцена переключается на него
  await page.click('.stage [data-sg="more"]'); await page.waitForTimeout(300); await page.locator('.hmenu button', { hasText: 'Сет-листы' }).click(); await page.waitForTimeout(600);
  await page.click('.slh:not(.cur) [data-slhopen]'); await page.waitForTimeout(900);
  expect(await melete.text('.sgsong.cur b')).toBe('Тихо я иду');
  await expect(page.locator('.sgsong')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('телефон: рабочая сцена без события — «Собрать сет-лист из выбранного»', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs });
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(600);
  await page.click('[data-sgw="s3"]'); await page.click('[data-sgw="s1"]'); await page.waitForTimeout(200);
  await page.click('[data-sgwgo]'); await page.waitForTimeout(900);
  await expect(page.locator('.stage')).toHaveCount(1);
  await page.waitForTimeout(3000);
  await page.click('.stage [data-sg="more"]'); await page.waitForTimeout(300); await page.locator('.hmenu button', { hasText: 'Сет-листы' }).click(); await page.waitForTimeout(600);
  await expect(page.locator('[data-slwork]')).toBeVisible();
  await page.click('[data-slwork]'); await page.waitForTimeout(700);
  await expect(page.locator('.sleditor .slrow')).toHaveCount(2);
  const e = await stored(page);
  expect(e.length).toBe(1);
  expect(e[0].songs).toEqual(['s3', 's1']); // порядок как на рабочей сцене
  expect(errors).toEqual([]);
});

test('телефон: история — поиск по песне, копия на новую дату, шаблон; «Играли» на карточке песни', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs });
  await seed(page, [
    ev('h1', 'Служение 22 ноября', -7, ['s1', 's2', 's3'], { s2: { tr: 2, note: 'тише' } }),
    ev('h2', 'Служение 15 ноября', -14, ['s4', 's1']),
    ev('h3', 'Служение 6 декабря', 7, ['s5']),
    ev('h4', 'Цель', 3, ['s1']), // цель — не сет-лист
  ].map((e) => (e.id === 'h4' ? { ...e, kind: 'goal' } : e)));
  await page.reload(); await page.waitForTimeout(1200);
  await melete.tab('library'); await page.waitForTimeout(500);
  await page.click('[data-seg="lseg"] [data-v="sets"]'); await page.waitForTimeout(800); // сегмент «Сет-листы» (14.12.2026)
  await expect(page.locator('.slh')).toHaveCount(3);
  await shot(page, 'h1-history');
  // «где играли „Бог верный“»
  await page.fill('[data-slhq]', 'бог верный'); await page.waitForTimeout(300);
  await expect(page.locator('.slh')).toHaveCount(2);
  await expect(page.locator('.slh').first()).toContainText('Бог верный');
  await page.fill('[data-slhq]', ''); await page.waitForTimeout(300);
  // копия на новую дату: состав и настройки те же, прошлое не меняется
  const before = JSON.stringify((await stored(page)).find((x) => x.id === 'h1'));
  await page.click('.slh[data-slh="h1"] .slhmain'); await page.waitForTimeout(250);
  await expect(page.locator('.slh.open .slhsongs li')).toHaveCount(3);
  await shot(page, 'h2-open');
  await page.click('.slh.open [data-slhcopy]'); await page.waitForTimeout(500);
  await page.click('[data-slmake]'); await page.waitForTimeout(700);
  const after = await stored(page);
  expect(after.length).toBe(5);
  const copy = after.find((x) => x.id !== 'h1' && x.title === 'Служение 22 ноября');
  expect(copy.songs).toEqual(['s1', 's2', 's3']);
  expect(copy.stage.s2).toEqual({ tr: 2, note: 'тише' });
  expect(copy.start).toBeGreaterThan(Date.now());
  expect(JSON.stringify(after.find((x) => x.id === 'h1'))).toBe(before);
  await expect(page.locator('.slh')).toHaveCount(4);
  // шаблон: без названия, открывается редактор
  await page.click('.slh[data-slh="h2"] .slhmain'); await page.waitForTimeout(250);
  await page.click('.slh.open [data-slhtpl]'); await page.waitForTimeout(700);
  await expect(page.locator('.sleditor .slrow')).toHaveCount(2);
  expect((await stored(page)).filter((x) => x.title === '').length).toBe(1);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.click('[data-seg="lseg"] [data-v="songs"]'); await page.waitForTimeout(500);
  // карточка песни: «Играли: N раз» — прошедшие события (h1, h2), не цель и не будущие
  { const sid = await page.locator('button.stile3', { hasText: 'Бог верный' }).getAttribute('data-song'); await page.evaluate((i) => window.__melete.go('library', i), sid); } await page.waitForTimeout(600); // карточка — напрямую
  await expect(page.locator('.slplays')).toContainText('2 раза');
  await shot(page, 'h3-song');
  await page.click('[data-act="songsets"]'); await page.waitForTimeout(600);
  await expect(page.locator('[data-slhq]')).toHaveValue('Бог верный');
  expect(errors).toEqual([]);
});

test('календарь: кнопка «Сет-листы» и редактор из события', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs });
  await seed(page, [ev('c1', 'Концерт', 0, ['s1', 's2'])]);
  await page.reload(); await page.waitForTimeout(1200);
  // календарь с 25.11.2026 — не вкладка (go('calendar') уводит на главную), поэтому кнопки «Сет-листы» и события — те же действия напрямую
  await page.evaluate(async () => (await import('/src/core/screens/calendar.js')).calAct(window.__melete, { dataset: { csets: '' } }, { view: 'month', sel: Date.now() }, () => {})); await page.waitForTimeout(600);
  await expect(page.locator('.slh')).toHaveCount(1);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.evaluate(async (os) => (await import('/src/core/screens/calendar.js')).eventSheet(window.__melete, 'c1', os, () => {}), NOW); await page.waitForTimeout(500);
  await page.evaluate(() => { const b = document.querySelector('[data-ce="setlist"]'); b && b.click(); }); await page.waitForTimeout(700);
  await expect(page.locator('.sleditor .slrow')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test.describe('компьютер', () => {
  test.use({ viewport: { width: 1536, height: 790 }, hasTouch: false });
  test('Ctrl+A, Shift-диапазон, стрелки → «В сет-лист»; редактор в две колонки', async ({ page, melete, errors }) => {
    test.setTimeout(120_000);
    await melete.open({ songs });
    await melete.tab('library'); await page.waitForTimeout(600);
    await expect(page.locator('.dlib .stile3')).toHaveCount(6);
    await page.locator('.dlib').click({ position: { x: 5, y: 5 } }).catch(() => {});
    await page.keyboard.press('Control+a'); await page.waitForTimeout(300);
    await expect(page.locator('.selbar .selt')).toContainText('6');
    await shot(page, 'd1-selectall');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await expect(page.locator('.selbar')).toHaveCount(0);
    // Ctrl+клик начинает выбор; Shift+клик — диапазон
    await page.locator('.dlib .stile3').nth(1).click({ modifiers: ['Control'] }); await page.waitForTimeout(250);
    await expect(page.locator('.selbar .selt')).toContainText('1');
    await page.locator('.dlib .stile3').nth(4).click({ modifiers: ['Shift'] }); await page.waitForTimeout(250);
    await expect(page.locator('.selbar .selt')).toContainText('4');
    // стрелка вниз с Shift расширяет
    await page.keyboard.press('ArrowDown'); await page.waitForTimeout(150);
    await page.keyboard.press('Space'); await page.waitForTimeout(200);
    await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    await expect(page.locator('.slhtop')).toBeVisible();
    await page.click('[data-slnew]'); await page.waitForTimeout(800);
    await expect(page.locator('.sleditor .slrow').first()).toBeVisible();
    // «Песни» — шторка поверх списка; в ней Ctrl+A выбирает все не добавленные, Enter добавляет
    await page.click('[data-slsongs]'); await page.waitForTimeout(400);
    await page.keyboard.press('Control+a'); await page.waitForTimeout(250);
    await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    const ev0 = (await stored(page))[0];
    expect(ev0.songs.length).toBe(6);
    await expect(page.locator('.sllibsheet')).toHaveCount(0);
    await shot(page, 'd2-editor');
    expect(errors).toEqual([]);
  });
});
