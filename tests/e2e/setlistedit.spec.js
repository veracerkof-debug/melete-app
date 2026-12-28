// Экран составления сет-листа по макету автора (13.12.2026): один экран, своя шторка даты и времени (без системных окон Android),
// цель по времени, итог с предупреждением «без аккордов», крупные песни и приглушённые отрывки, смахнуть — убрать с «Отменить»,
// шторка настроек песни, заметка без рамки, меню «⋯». Логика — tests/setlists.test.js, tests/datepick.test.js.
import { test, expect } from './melete.js';

const NOW = Date.now();
const chordy = 'G       D\nГосподь Ты Пастырь мой\nEm      C\nЯ не буду нуждаться\n';
const mk = (id, title, key, notes = chordy, i = 0) => ({ id, title, key, notes, artist: i % 2 ? 'Хор' : '', targetBpm: 70 + i, created: NOW + i });
const songs = [mk('s1', 'Первая', 'G', chordy, 0), mk('s2', 'Вторая без аккордов', 'G', 'только слова\nбез аккордов\n', 1), mk('s3', 'Третья', 'D', chordy, 2), mk('s4', 'Четвёртая', 'A', chordy, 3)];
const base = (extra = {}) => ({ id: 'e1', title: 'Служение', kind: 'concert', start: NOW + 86400000, end: NOW + 86400000 + 7200000, allDay: false, repeat: 'none', songs: ['s1', 's2', 's3'], stage: {}, updatedAt: NOW, ...extra });
const seed = (page, ev) => page.evaluate((ev) => { const s = JSON.parse(localStorage.getItem('practice.v1')); s.events = [ev]; localStorage.setItem('practice.v1', JSON.stringify(s)); }, ev);
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).events.find((e) => e.id === 'e1'));
const openEd = async (page, ev = base(), melete, settings = { church: true }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await melete.open({ songs, settings });
  await seed(page, ev);
  await page.reload(); await page.waitForTimeout(1000);
  await page.evaluate(() => import('/src/core/screens/setlists.js').then((m) => m.setlistEditor(window.__melete, 'e1')));
  await page.waitForTimeout(700);
};

test('дата и время: своя шторка, быстрые даты, месяц, время ±15 и быстрые часы; системных окон нет', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await openEd(page, base(), melete);
  await expect(page.locator('.sleditor input[type="date"], .sleditor input[type="time"]')).toHaveCount(0);
  const len = (e) => e.end - e.start;
  await page.click('[data-sldt]'); await page.waitForTimeout(400);
  await expect(page.locator('.dpsheet')).toBeVisible();
  await expect(page.locator('.dpsheet input')).toHaveCount(0);
  // быстрая дата: третья — ближайшее воскресенье
  await page.locator('[data-dpq]', { hasText: /^вс/i }).first().click(); // по подписи: место в ряду зависит от дня недели
  await page.waitForTimeout(250);
  let e = await stored(page);
  expect(new Date(e.start).getDay()).toBe(0);
  expect(len(e)).toBe(7200000); // длительность события сохраняется
  // время: быстрый час 19:00, потом +15 минут
  await page.click('[data-dph="1140"]'); await page.waitForTimeout(250);
  e = await stored(page);
  expect([new Date(e.start).getHours(), new Date(e.start).getMinutes()]).toEqual([19, 0]);
  await page.click('[data-dpt="1"]'); await page.waitForTimeout(250);
  e = await stored(page);
  expect([new Date(e.start).getHours(), new Date(e.start).getMinutes()]).toEqual([19, 15]);
  await expect(page.locator('.dpmin')).toHaveText('19:15');
  // месяц вперёд и день
  const m0 = new Date(e.start).getMonth();
  await page.click('[data-dpm="1"]'); await page.waitForTimeout(200);
  await page.click('[data-dpd="15"]'); await page.waitForTimeout(250);
  e = await stored(page);
  expect(new Date(e.start).getDate()).toBe(15);
  expect(new Date(e.start).getMonth()).toBe((m0 + 1) % 12);
  expect(len(e)).toBe(7200000);
  // смахнуть по месяцу влево — следующий месяц (как в календаре)
  const title0 = await page.locator('.dpmt').innerText();
  await melete.swipe('[data-dpgrid]', -180);
  expect(await page.locator('.dpmt').innerText()).not.toBe(title0);
  await page.locator('.dpsheet [data-close]').click(); await page.waitForTimeout(400);
  await expect(page.locator('[data-sldt] span')).toContainText('19:15');
  expect(errors).toEqual([]);
});

test('цель по времени: по кругу 20 → 30 → 45 → 60 → без цели; «осталось» и «больше на»; старый сет-лист без поля читается', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await openEd(page, base(), melete);
  await expect(page.locator('[data-slgoal]')).toContainText('без цели');
  expect('goalMin' in (await stored(page))).toBe(false);
  await expect(page.locator('.slleft')).toHaveCount(0);
  await page.click('[data-slgoal]'); await page.waitForTimeout(200);
  expect((await stored(page)).goalMin).toBe(20);
  await expect(page.locator('.slleft')).toContainText('осталось'); // 3 песни ≈ 11 мин из 20
  await expect(page.locator('.slleft')).not.toHaveClass(/over/);
  for (const g of [30, 45, 60]) { await page.click('[data-slgoal]'); await page.waitForTimeout(150); expect((await stored(page)).goalMin).toBe(g); }
  await page.click('[data-slgoal]'); await page.waitForTimeout(200);
  expect('goalMin' in (await stored(page))).toBe(false);
  // цель меньше состава — «больше на …»
  await seed(page, base({ goalMin: 5 }));
  await page.reload(); await page.waitForTimeout(900);
  await page.evaluate(() => import('/src/core/screens/setlists.js').then((m) => m.setlistEditor(window.__melete, 'e1')));
  await page.waitForTimeout(600);
  await expect(page.locator('.slleft')).toContainText('больше на');
  await expect(page.locator('.slleft')).toHaveClass(/over/);
  expect(errors).toEqual([]);
});

test('итог: «без аккордов» подсвечивает только такие песни; смена тональности «G → D»; полоса по длительностям', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await openEd(page, base(), melete);
  await expect(page.locator('[data-slsum]')).toContainText('3 песни');
  await expect(page.locator('.slbarv i')).toHaveCount(3);
  await expect(page.locator('[data-slwarn]')).toContainText('1 без аккордов');
  await expect(page.locator('.slrow.song .slnc')).toHaveCount(1); // «нет аккордов» с предупреждающим значком у второй
  await expect(page.locator('.slrow.song .slkeyb.chg')).toHaveText('G → D'); // третья: после G стало D
  await page.click('[data-slwarn]'); await page.waitForTimeout(250);
  await expect(page.locator('.slrow.dim')).toHaveCount(2);
  await expect(page.locator('.slrow[data-slrow="s2"]')).not.toHaveClass(/dim/);
  await page.click('[data-slwarn]'); await page.waitForTimeout(200);
  await expect(page.locator('.slrow.dim')).toHaveCount(0);
  // итог не налезает на список: нижняя граница итога выше верха первой строки
  const gap = await page.evaluate(() => document.querySelector('.slbarv').getBoundingClientRect().bottom <= document.querySelector('.slrow').getBoundingClientRect().top + 1);
  expect(gap).toBe(true);
  expect(errors).toEqual([]);
});

test('смахнуть влево — убрать с «Отменить»; вернуть на прежнее место с настройками', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await openEd(page, base({ stage: { s2: { bpm: 99 } } }), melete);
  await expect(page.locator('.slrow.song')).toHaveCount(3);
  // короткое смахивание не убирает
  await melete.swipe('[data-slrow="s2"] .slmn', -40);
  await expect(page.locator('.slrow.song')).toHaveCount(3);
  await melete.swipe('[data-slrow="s2"] .slmn', -220);
  await expect(page.locator('.slrow.song')).toHaveCount(2);
  expect((await stored(page)).songs).toEqual(['s1', 's3']);
  await expect(page.locator('.toast.act')).toContainText('Убрано');
  await expect(page.locator('.toastbtn')).toHaveText('Отменить');
  await page.click('.toastbtn'); await page.waitForTimeout(300);
  await expect(page.locator('.slrow.song')).toHaveCount(3);
  const e = await stored(page);
  expect(e.songs).toEqual(['s1', 's2', 's3']);
  expect(e.stage.s2.bpm).toBe(99);
  expect(errors).toEqual([]);
});

test('шторка настроек песни: тональность, капо, темп, что показывать на сцене; «Ещё настройки» открывают прежнее окно', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await openEd(page, base(), melete);
  await page.locator('.slrow[data-slrow="s1"] .slmn').click(); await page.waitForTimeout(400);
  await expect(page.locator('.slsheet')).toBeVisible();
  await expect(page.locator('.slsheet .slk')).toHaveCount(12);
  await expect(page.locator('.slsheet .slk.on')).toHaveText('G');
  await expect(page.locator('.slsheet .slk i')).toHaveCount(1); // точка у оригинала
  // тональность: A (на тон выше) → личный сдвиг +2
  await page.locator('.slsheet .slk', { hasText: /^A$/ }).click(); await page.waitForTimeout(250);
  expect((await stored(page)).stage.s1.tr).toBe(2);
  await expect(page.locator('.slsheet .slk.on')).toHaveText('A');
  // оригинал — сдвиг снимается
  await page.locator('.slsheet .slk', { hasText: /^G$/ }).click(); await page.waitForTimeout(250);
  expect((await stored(page)).stage.s1.tr).toBeUndefined();
  // капо и темп
  await page.click('.slsheet [data-slst="capo"][data-d="1"]'); await page.waitForTimeout(200);
  expect((await stored(page)).stage.s1.capo).toBe(1);
  await page.click('.slsheet [data-slst="bpm"][data-d="1"]'); await page.waitForTimeout(200);
  expect((await stored(page)).stage.s1.bpm).toBe(71);
  // что показывать на сцене: название / текст и аккорды
  await page.click('.slsheet [data-slshow="0"]'); await page.waitForTimeout(200);
  expect((await stored(page)).stage.s1.text).toBe(false);
  await page.click('.slsheet [data-slshow="1"]'); await page.waitForTimeout(200);
  expect((await stored(page)).stage.s1.text).toBe(true);
  await expect(page.locator('.slsheet .slhint.warn')).toHaveCount(0); // у первой аккорды есть
  // «Ещё настройки» — прежнее окно всех настроек пункта
  await page.click('.slsheet [data-slsmore]'); await page.waitForTimeout(600);
  await expect(page.locator('.sheet [data-sgst="bpm"]').first()).toBeVisible();
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  // у песни без аккордов — подсказка
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.locator('.slrow[data-slrow="s2"] .slmn').click(); await page.waitForTimeout(400);
  await expect(page.locator('.slsheet .slhint.warn')).toBeVisible();
  // убрать из шторки
  await page.click('.slsheet [data-slsrm]'); await page.waitForTimeout(400);
  expect((await stored(page)).songs).toEqual(['s1', 's3']);
  expect(errors).toEqual([]);
});

test('заметка раскрывается в списке без толстой рамки; отрывок и заметка — приглушённые строки без значка тональности', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await openEd(page, base({ songs: ['s1', 'xnn1', 's3'], items: { xnn1: { kind: 'note', title: 'Объявления', text: 'Молитва' } } }), melete);
  const h = (sel) => page.locator(sel).first().evaluate((el) => el.getBoundingClientRect().height);
  expect(await h('.slrow.song')).toBeGreaterThan(await h('.slrow.x') + 10); // песня крупнее заметки
  await expect(page.locator('.slrow.x .slkeyb')).toHaveCount(0);
  await page.locator('.slrow.x .slmn').click(); await page.waitForTimeout(300);
  for (const sel of ['[data-slxt]', '[data-slxx]']) {
    const bw = await page.locator(sel).evaluate((el) => { const c = getComputedStyle(el); return [c.borderTopWidth, c.borderLeftWidth, c.outlineStyle === 'none' || c.outlineWidth === '0px' ? 'no' : 'o'].join(); });
    expect(bw.startsWith('0px,0px'), sel + ' ' + bw).toBe(true);
  }
  await page.locator('[data-slxx]').fill('Новый текст объявления'); await page.locator('[data-slxx]').blur(); await page.waitForTimeout(250);
  expect((await stored(page)).items.xnn1.text).toBe('Новый текст объявления');
  expect(errors).toEqual([]);
});

test('меню «⋯»: отправить, копия на новую дату своей шторкой, как шаблон, удалить с подтверждением', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await openEd(page, base(), melete);
  await page.click('[data-slmenu]'); await page.waitForTimeout(300);
  await expect(page.locator('.hmenu button')).toHaveCount(4);
  // копия: дата — своя шторка, не системное окно
  await page.locator('.hmenu button', { hasText: 'Копия на новую дату' }).click(); await page.waitForTimeout(500);
  await expect(page.locator('.sheet input[type="date"], .sheet input[type="time"]')).toHaveCount(0);
  await page.click('[data-slcd]'); await page.waitForTimeout(400);
  await expect(page.locator('.dpsheet')).toBeVisible();
  await page.click('[data-dpq="3"]'); await page.waitForTimeout(250);
  await page.locator('.dpsheet [data-close]').click(); await page.waitForTimeout(400);
  await page.click('[data-slmake]'); await page.waitForTimeout(700);
  const all = await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).events.filter((x) => !x.deleted));
  expect(all.length).toBe(2);
  expect(all.find((x) => x.id !== 'e1').songs).toEqual(['s1', 's2', 's3']);
  // удалить: подтверждение, событие помечается удалённым, редактор закрывается
  await page.click('[data-slmenu]'); await page.waitForTimeout(300);
  await page.locator('.hmenu button', { hasText: 'Удалить сет-лист' }).click(); await page.waitForTimeout(300);
  await expect(page.locator('.ask')).toBeVisible();
  await page.locator('.ask [data-k="yes"]').click(); await page.waitForTimeout(600);
  await expect(page.locator('.sleditor')).toHaveCount(0);
  expect((await stored(page)).deleted).toBe(true);
  expect(errors).toEqual([]);
});
