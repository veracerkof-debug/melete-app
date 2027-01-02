// Адаптивность новых экранов (слово автора 13.12.2026: «подстраиваться под любой дисплей, элементы не едут и не наезжают»):
// на узком (320), обычном (360, 390, 412), планшете и в альбомной ориентации ни один видимый элемент не выходит за край окна
// (кроме того, что внутри горизонтально прокручиваемой полосы), страница не получает горизонтальной прокрутки.
// Снимки — в ADAPT_SHOTS (если задана) для проверки глазами.
import { test, expect } from './melete.js';
import { openNrt, closeSheet, openWith, dbl } from './biblemod.js';

const SIZES = [[320, 568], [360, 740], [390, 844], [412, 915], [600, 960], [844, 390]];
const SHOTS = process.env.ADAPT_SHOTS || '';

// элементы, выходящие за край окна; те, что в горизонтально прокручиваемых предках, не считаются
const offenders = (page, root) => page.evaluate((root) => {
  const W = window.innerWidth, out = [];
  const scrollX = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth + 1) return true; } return false; };
  const base = document.querySelector(root) || document.body;
  for (const e of base.querySelectorAll('*')) {
    const cs = getComputedStyle(e), r = e.getBoundingClientRect();
    if (cs.display === 'none' || cs.visibility === 'hidden' || r.width < 2 || r.height < 2 || e.hidden || e.closest('[hidden]') || e.closest('svg') && e.tagName !== 'svg' || e.closest('#mixd, [class*="mx"], [aria-hidden="true"]')) continue;
    if (cs.position === 'fixed' && r.left >= W) continue;
    if ((r.right > W + 1 || r.left < -1) && !scrollX(e) && !e.closest('.sheet.leaving, .toast')) out.push((e.parentElement ? e.parentElement.tagName.toLowerCase() + '.' + String(e.parentElement.className).split(' ')[0] + ' > ' : '') + e.tagName.toLowerCase() + '.' + String(e.className && e.className.baseVal != null ? e.className.baseVal : e.className).split(' ').slice(0, 2).join('.') + ' ' + Math.round(r.left) + '…' + Math.round(r.right) + ' из ' + W);
  }
  return { out: out.slice(0, 6), hscroll: document.documentElement.scrollWidth > W + 1 };
}, root);

const check = async (page, name, root, w, h) => {
  if (process.env.ADAPT_LOG) console.log('STEP', name, w);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/' + name + '-' + w + 'x' + h + '.png' });
  const r = await offenders(page, root);
  expect(r.out, name + ' ' + w + '×' + h + ': элементы за краем окна').toEqual([]);
  expect(r.hscroll, name + ' ' + w + '×' + h + ': горизонтальная прокрутка страницы').toBe(false);
};

for (const [w, h] of SIZES) {
  test('адаптивность ' + w + '×' + h + ': главная, песни, пэды, пианино, нейросеть, сцена', async ({ page, melete }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.emulateMedia({ colorScheme: 'dark' });
    const mk = (id, title, key) => ({ id, title, key, notes: 'G C\nДлинное название песни для проверки сокращения\n', created: Date.now() });
    const songs = [mk('s1', 'Адонай (Поклоняюсь я) - Саджда длинное название', 'G'), mk('s2', 'Ангелы у трона Твоего', 'D'), mk('s3', 'Достоин Ты один', 'C')];
    await page.addInitScript(() => { try { if (!localStorage.getItem('melete.ai')) localStorage.setItem('melete.ai', JSON.stringify({ on: true, format: 'openai', url: 'https://api.openai.com/v1', model: 'gpt-4o', key: 'sk-x', access: { songs: 'read', stats: 'read', log: 'none' }, auto: false, instruction: '' })); } catch { /* */ } });
    await melete.open({ songs });
    await page.waitForTimeout(500);
    await check(page, 'home', 'body', w, h);
    // песни
    await page.evaluate(() => { const b = [...document.querySelectorAll('.tab, .tabbar button')].find((x) => /Песни/.test(x.textContent)); b && b.click(); });
    await page.waitForTimeout(500);
    await check(page, 'songs', 'body', w, h);
    // пэды: настройки
    await melete.free('F', ['drone']);
    await page.waitForFunction(() => !document.querySelector('.session .modload'), null, { timeout: 15000 });
    await page.locator('.session .pane[data-tool="drone"] [data-x="dset"]').first().click();
    await page.waitForTimeout(600);
    await check(page, 'pads', '.sheet', w, h);
    await page.locator('.dfine > summary').click(); await page.waitForTimeout(300);
    await check(page, 'pads-fine', '.sheet', w, h);
    // пианино: шторка звука
    await page.reload(); await page.waitForTimeout(700);
    await melete.free('F', ['piano']);
    await page.waitForSelector('.pbar');
    await melete.click('[data-x="psound"]'); await page.waitForSelector('.synsheet .pgx'); await page.waitForTimeout(400);
    await check(page, 'piano', '.synsheet', w, h);
    // нейросеть: чат, подключение
    await page.reload(); await page.waitForTimeout(900);
    await page.evaluate(() => { const app = window.__melete; app.ai.__test({ avail: true, post: async () => ({ status: 200, data: JSON.stringify({ choices: [{ message: { content: 'Ответ.' } }] }) }) }); app.render(); });
    await page.waitForTimeout(400);
    await page.evaluate(async () => { const m = await import('/src/core/screens/aichat.js'); m.openChat(window.__melete, {}); });
    await page.waitForTimeout(700);
    await check(page, 'aichat', '.sheet', w, h);
    // сцена с таймером
    await page.reload(); await page.waitForTimeout(800);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('practice.v1'));
      s.events = [{ id: 'ev1', title: 'Служение', kind: 'service', start: Date.now(), end: Date.now() + 3600000, songs: ['s1', 's2', 's3'], stage: { s1: { dur: 240 } } }];
      localStorage.setItem('practice.v1', JSON.stringify(s));
      localStorage.setItem('melete.stage', JSON.stringify({ ev: 'ev1', i: 0, at: Date.now() }));
    });
    await page.reload(); await page.waitForTimeout(1400);
    if (!(await melete.count('.stage'))) { await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /сцен|Resume|Sahna/i.test(x.textContent)); b && b.click(); }); await page.waitForTimeout(900); }
    if (await melete.count('.stage')) await check(page, 'stage', '.stage', w, h);
  });
}

// Сет-лист (экран составления 13.12.2026): редактор, шторки настроек песни, даты и времени, «Песни», отрывка и история
for (const [w, h] of SIZES) {
  test('адаптивность ' + w + '×' + h + ': сет-лист — редактор и шторки', async ({ page, melete }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: w, height: h });
    await page.emulateMedia({ colorScheme: 'dark' });
    const chordy = 'G C\nДлинное название песни для проверки сокращения\n';
    const mk = (id, title, key, notes = chordy) => ({ id, title, key, notes, artist: 'Исполнитель с очень длинным именем и группой', genre: 'Церковь', created: Date.now() });
    const songs = [mk('s1', 'Адонай (Поклоняюсь я) - Саджда длинное название', 'G'), mk('s2', 'Ангелы у трона Твоего', 'G', 'только слова'), mk('s3', 'Достоин Ты один', 'F♯m'), mk('s4', 'Четвёртая', 'C')];
    await melete.open({ songs, settings: { church: true } });
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('practice.v1'));
      s.events = [{ id: 'ev2', title: 'Воскресное служение с очень длинным названием для проверки', kind: 'concert', start: Date.now(), end: Date.now() + 3600000, allDay: false, repeat: 'none', songs: ['s1', 's2', 'xnn1', 's3', 'xbp1'], stage: { s1: { dur: 240 } }, goalMin: 30, items: { xnn1: { kind: 'note', title: 'Объявления', text: 'Молитва за детей' }, xbp1: { kind: 'bible', ref: 'Ин 3:16–18', text: '16 Ибо так возлюбил Бог мир' } } }];
      localStorage.setItem('practice.v1', JSON.stringify(s));
      localStorage.removeItem('melete.stage');
    });
    await page.reload(); await page.waitForTimeout(900);
    await page.evaluate(() => import('/src/core/screens/setlists.js').then((m) => m.setlistEditor(window.__melete, 'ev2')));
    await page.waitForTimeout(700);
    await check(page, 'setlist', '.sleditor', w, h);
    await page.locator('.slrow.song .slkeyb').first().click(); await page.waitForTimeout(500);
    await check(page, 'setlist-song', '.slsheet', w, h);
    await page.locator('.slsheet [data-close]').click(); await page.waitForTimeout(400);
    await page.click('[data-sldt]'); await page.waitForTimeout(500);
    await check(page, 'setlist-date', '.dpsheet', w, h);
    await page.locator('.dpsheet [data-close]').click(); await page.waitForTimeout(400);
    await page.click('[data-slsongs]'); await page.waitForTimeout(500);
    await check(page, 'setlist-lib', '.sllibsheet', w, h);
    await page.locator('.sllibsheet [data-close]').click(); await page.waitForTimeout(400);
    await page.click('[data-sladdx]'); await page.waitForTimeout(300); await page.locator('.hmenu button').first().click(); await page.waitForTimeout(900);
    await check(page, 'setlist-passage', '.slsheet', w, h);
    await page.locator('.slsheet [data-close]').click(); await page.waitForTimeout(400);
    await page.locator('.slrow.x .slmn').first().click(); await page.waitForTimeout(300);
    await check(page, 'setlist-note', '.sleditor', w, h);
    await page.locator('.sleditor [data-close]').first().click(); await page.waitForTimeout(500);
    await page.evaluate(() => import('/src/core/screens/setlists.js').then((m) => m.setlistsSheet(window.__melete, {})));
    await page.waitForTimeout(600);
    await check(page, 'setlist-history', '.sheet', w, h);
  });
}

// Поля даты и времени — своя шторка вместо системных (слово автора 13.12.2026): форма события календаря, расписание, перерыв,
// напоминания; шторка в режимах «только дата» и «только время»
for (const [w, h] of SIZES) {
  test('адаптивность ' + w + '×' + h + ': поля даты и времени — календарь, расписание, перерыв, напоминания', async ({ page, melete }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: w, height: h });
    await page.emulateMedia({ colorScheme: 'dark' });
    await melete.open({ settings: { church: true, remind: { mode: 'custom', time: '19:00', custom: [{ at: '08:30', tone: 'soft' }] }, days: [true, true, true, true, true, false, false] } });
    // форма события: «Начало» и «Конец» — две плашки в ряду, повтор «до»
    await page.evaluate(() => import('/src/core/screens/calendar.js').then((m) => m.eventForm(window.__melete, null, { day: Date.now() })));
    await page.waitForTimeout(700);
    await page.click('.sheet [data-seg="crep"] [data-v="weekly"]'); await page.waitForTimeout(300);
    await check(page, 'datef-event', '.sheet', w, h);
    await page.click('.sheet [name="startd"]'); await page.waitForTimeout(500);
    await check(page, 'datef-date', '.dpsheet', w, h);
    await page.click('.dpsheet [data-close]'); await page.waitForTimeout(450);
    await page.click('.sheet [name="startt"]'); await page.waitForTimeout(500);
    await check(page, 'datef-time', '.dpsheet', w, h);
    await page.click('.dpsheet [data-close]'); await page.waitForTimeout(450);
    await page.click('.sheet [data-close]'); await page.waitForTimeout(450);
    // уведомления: «в точное время»
    await melete.click('[data-act="panel"]'); await page.waitForTimeout(600);
    await melete.click('#panelLayer [data-pp="notif"]'); await page.waitForTimeout(600);
    await check(page, 'datef-notif', '#panelLayer', w, h);
    // расписание: новое занятие и перерыв
    await melete.click('#panelLayer [data-pp="root"]'); await page.waitForTimeout(300);
    await melete.click('#panelLayer [data-pp="week"]'); await page.waitForTimeout(700);
    const grid = page.locator('.pgrid');
    await page.locator('.pscroll').evaluate((el) => { el.scrollTop = 7 * 52; }); await page.waitForTimeout(200);
    const g2 = await grid.boundingBox();
    await page.mouse.click(g2.x + Math.min(80, g2.width / 2), g2.y + 8.25 * 52); await page.waitForTimeout(600);
    await check(page, 'datef-slot', '.sheet', w, h);
    await page.click('.sheet [data-close]'); await page.waitForTimeout(450);
    await page.click('[data-pl="addoff"]'); await page.waitForTimeout(500);
    await check(page, 'datef-off', '.sheet', w, h);
  });
}

// Экран чтения Библии (13.12.2026): вкладок внизу нет, одна полоса Библии, сноска — шторкой; метки сносок не наезжают друг на друга
for (const [w, h] of SIZES) {
  for (const scheme of ['light', 'dark']) {
    test('адаптивность ' + w + '×' + h + ' ' + scheme + ': чтение Библии и сноска', async ({ page, melete }) => {
      test.setTimeout(90_000);
      await page.emulateMedia({ colorScheme: scheme });
      await openNrt(page, melete, w, h);
      await check(page, 'bible-' + scheme, 'body', w, h);
      expect(await page.locator('.tabbar').isHidden(), 'нижние вкладки скрыты').toBe(true);
      // кнопки полосы Библии не наезжают друг на друга и в пределах окна
      const boxes = await page.evaluate(() => [...document.querySelectorAll('.bbar > *')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 1).map((r) => [r.left, r.right, r.top, r.bottom]));
      for (let i = 1; i < boxes.length; i++) expect(boxes[i][0], 'кнопки полосы: ' + i).toBeGreaterThanOrEqual(boxes[i - 1][1] - 0.5);
      expect(boxes[boxes.length - 1][1]).toBeLessThanOrEqual(w + 0.5);
      await page.locator('.bv[data-v="2"] sup.bfn').click(); await page.waitForTimeout(500);
      await check(page, 'bible-foot-' + scheme, '.sheet', w, h);
      await closeSheet(page);
    });
  }
}

// Слово, карточка Стронга и список вхождений (13.12.2026): шторки не вылезают за край на 320…412, планшете и в альбомной
for (const [w, h] of SIZES) {
  for (const scheme of ['light', 'dark']) {
    test('адаптивность ' + w + '×' + h + ' ' + scheme + ': слово, карточка Стронга, список', async ({ page, melete }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ colorScheme: scheme });
      await openWith(page, melete, ['kjv', 'orig', 'rusyn', 'forms', 'dict1', 'dict2'], { tr: 'kjv', w, h });
      await dbl(page, 'book');
      await check(page, 'bword-' + scheme, '.sheet', w, h);
      await page.click('.sheet .bwchip');
      await page.waitForFunction(() => !/Просмотрено/.test((document.querySelector('.sheet .bsst') || { textContent: '' }).textContent) && !!document.querySelector('.sheet .bsst'), null, { timeout: 20_000 });
      await check(page, 'bcard-' + scheme, '.sheet', w, h);
      await page.click('.sheet [data-where]'); await page.waitForSelector('.sheet .bshit');
      await check(page, 'blist-' + scheme, '.sheet', w, h);
      for (const b of await page.locator('.sheet .bshit, .sheet .bwchip, .sheet [data-more]').all()) { const r = await b.boundingBox(); if (r) expect(r.height, 'цель касания ≥ 44').toBeGreaterThanOrEqual(43.5); }
    });
  }
}

// Библиотека песен (14.12.2026, макет автора): шапка, полоса тегов, карточки с краем, разделы, полоса букв, шторка «Вид списка» —
// во всех темах и размерах ничего не вылезает; полоса букв и чипы — цели касания ≥ 40 px, полоса отступает от края (системное «Назад»)
const LIBTAGS = [{ id: 't1', name: 'Прославление', color: '#5B8FD0', text: '' }, { id: 't2', name: 'Поклонение', color: '#9B8BD0', text: '' }, { id: 't3', name: 'Саморазвитие', color: '#6FA37B', text: '' }];
for (const [w, h] of SIZES) {
  for (const theme of ['light', 'dark', 'paper', 'oled']) {
    test('адаптивность ' + w + '×' + h + ' ' + theme + ': песни — теги, полоса букв, «Вид списка»', async ({ page, melete }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: w, height: h });
      await page.emulateMedia({ colorScheme: theme === 'light' || theme === 'paper' ? 'light' : 'dark' });
      const names = ['Адонай (Поклоняюсь я) — Сажда қиламан и очень длинное название', 'Ангелы у трона Твоего', 'Благодарность', 'Бог верный', 'Возьми меня Отец', 'Достоин Ты один', 'Hotel California', 'Basket Case', '1 тест'];
      const songs = names.map((title, i) => ({ id: 's' + i, title, artist: i % 2 ? 'Brandon Lake, Benjamin Hastings, и ещё один очень длинный исполнитель' : '', key: ['G', 'E', 'Am', 'D', 'C', 'F', 'Bb', 'Eb', ''][i], masteryPct: 20 + i * 10, tags: i % 3 === 0 ? ['t1', 't2'] : i % 3 === 1 ? ['t2'] : [], created: Date.now() + i }));
      await melete.open({ songs, settings: { lib: { cats: [], genres: [], tags: LIBTAGS } } });
      await page.evaluate((th) => { if (th === 'paper' || th === 'oled') document.documentElement.dataset.theme = th; }, theme);
      await page.waitForTimeout(400);
      await page.evaluate(() => { const b = [...document.querySelectorAll('.tab, .tabbar button')].find((x) => /Песни/.test(x.textContent)); b && b.click(); });
      await page.waitForTimeout(600);
      await check(page, 'songlib-' + theme, 'body', w, h);
      // цели касания: чипы и значки шапки ≥ 40 px, полоса букв ≥ 26 px шириной и с отступом от края
      for (const b of await page.locator('.slchip, .slib').all()) { const r = await b.boundingBox(); if (r) expect(r.height, 'цель касания ≥ 40').toBeGreaterThanOrEqual(39.5); }
      const rail = await page.locator('.arail').boundingBox();
      expect(rail.x, 'отступ полосы от края (системное «Назад»)').toBeGreaterThanOrEqual(12);
      expect(rail.width, "узкая полоса (16.12.2026), но попадать пальцем удобно").toBeGreaterThanOrEqual(26);
      expect(rail.y + rail.height, 'полоса над панелью вкладок').toBeLessThanOrEqual(h);
      // вид «по тегам» и шторка
      await page.click('[data-act="songview"]'); await page.waitForSelector('#sheetLayer .sheet [data-seg="mode"]'); await page.waitForTimeout(500);
      await check(page, 'songview-' + theme, '.sheet', w, h);
      await page.click('#sheetLayer [data-seg="mode"] [data-v="tags"]'); await page.waitForTimeout(300);
      await page.click('#sheetLayer [data-sv="close"]'); await page.waitForTimeout(500);
      await check(page, 'songlib-tags-' + theme, 'body', w, h);
      expect(await page.locator('.slhd.tgm').count()).toBeGreaterThan(1);
      // поиск — строка под шапкой (14.12.2026)
      await page.click('[data-input="q"]'); await page.waitForTimeout(300);
      await check(page, 'songsearch-' + theme, 'body', w, h);
    });
  }
}
