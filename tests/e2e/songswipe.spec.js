// «Песни» (разбор экранов 14.12.2026, принцип 8): смахнуть строку песни вправо — «В сет-лист», влево — красная «Удалить»
// (с тем же подтверждением, что в меню удержания); короткое смахивание ничего не делает; меню удержания остаётся
import { test, expect } from './melete.js';

const NOW = Date.now(), DAY = 86400000;
const songs = ['Агнец Божий', 'Великий Бог', 'Вот я пред Тобой'].map((n, i) => ({ id: 'w' + i, title: n, created: NOW + i }));
const ev = { id: 'e1', title: 'Служение', kind: 'concert', start: NOW + DAY, end: NOW + DAY + 7200000, allDay: false, repeat: 'none', songs: ['w0'], stage: {}, updatedAt: NOW };
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).events.find((e) => e.id === 'e1'));
const row = (id) => 'button.stile3[data-song="' + id + '"]';

test('песни: смахнуть вправо — в сет-лист, влево — «Удалить» с подтверждением', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs });
  await page.evaluate((e) => { const s = JSON.parse(localStorage.getItem('practice.v1')); s.events = [e]; localStorage.setItem('practice.v1', JSON.stringify(s)); }, ev);
  await page.reload(); await page.waitForTimeout(1200);
  await melete.tab('library'); await page.waitForTimeout(600);
  await expect(page.locator('button.stile3')).toHaveCount(3);
  // короткое смахивание — ни шторки, ни занятия
  await melete.swipe(row('w1'), 30);
  await expect(page.locator('#sheetLayer .sheet')).toHaveCount(0);
  await expect(page.locator('.session')).toHaveCount(0);
  // вправо — окно «В сет-лист»; касание сет-листа добавляет песню
  await melete.swipe(row('w1'), 160);
  await expect(page.locator('#sheetLayer .sheet .slhtop')).toBeVisible();
  await expect(page.locator('.session')).toHaveCount(0);
  await page.click('#sheetLayer [data-slhx="e1"]'); await page.waitForTimeout(500);
  expect((await stored(page)).songs).toEqual(['w0', 'w1']);
  await expect(page.locator('.toast')).toContainText('Служение');
  await expect(page.locator(row('w1'))).not.toHaveClass(/swopen/);
  // влево — строка открывает красную «Удалить»; удаление — через то же подтверждение
  await melete.swipe(row('w2'), -160);
  await expect(page.locator(row('w2'))).toHaveClass(/swopen/);
  await expect(page.locator('.swbg .swdel')).toBeVisible();
  await page.click('.swbg .swdel'); await page.waitForTimeout(300);
  await expect(page.locator('.ask [data-k="yes"]')).toBeVisible();
  await page.click('.ask [data-k="yes"]'); await page.waitForTimeout(500);
  await expect(page.locator('button.stile3')).toHaveCount(2);
  await expect(page.locator(row('w2'))).toHaveCount(0);
  // открытая кнопка закрывается касанием по строке — занятие при этом не начинается
  await melete.swipe(row('w0'), -160);
  await expect(page.locator(row('w0'))).toHaveClass(/swopen/);
  await page.click(row('w0')); await page.waitForTimeout(400);
  await expect(page.locator(row('w0'))).not.toHaveClass(/swopen/);
  await expect(page.locator('.session')).toHaveCount(0);
  await expect(page.locator('button.stile3')).toHaveCount(2);
  expect(errors).toEqual([]);
});
