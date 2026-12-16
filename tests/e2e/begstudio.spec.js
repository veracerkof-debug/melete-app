// Разбор экранов 14.12.2026: у новичка вкладка «Настройки» (была «Ещё»), редкие пункты — группой «Дополнительно» без кнопки «Ещё»;
// в студии две ● различаются подписями: в шапке — «Запись звука приложения», в транспорте — «Запись в дорожку»;
// подсказка жестов плейлиста — один раз, при первом касании пустого места
import { test, expect } from './melete.js';

const BEG = { profile: { name: 'A', instruments: ['guitar'], level: 'beginner', priorHours: 0, createdAt: 1760000000000 } };

test('новичок: вкладка «Настройки»; редкие пункты — группой «Дополнительно», без кнопки «Ещё»', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: BEG });
  const tab = page.locator('.tabbar [data-act="panel"]');
  await expect(tab).toHaveAttribute('aria-label', 'Настройки');
  await expect(tab).toContainText('Настройки');
  await tab.click(); await page.waitForTimeout(500);
  await expect(page.locator('#panelLayer [data-act="moreset"]')).toHaveCount(0); // кнопки «Ещё» больше нет
  const extra = page.locator('#panelLayer .hdr', { hasText: 'Дополнительно' });
  await expect(extra).toHaveCount(1);
  // пункты, прежде спрятанные под «Ещё», видны сразу — в группе сразу под заголовком «Дополнительно»
  const grp = extra.locator('xpath=following-sibling::div[contains(@class,"group")][1]');
  await expect(grp.locator('[data-pp="tabs"]')).toHaveCount(1);
  await expect(grp.locator('[data-pp="data"]')).toHaveCount(1);
  await expect(page.locator('#panelLayer [data-pp="tabs"]')).toHaveCount(1); // и только там — не дважды
  await expect(page.locator('#panelLayer [data-pp="me"]')).toHaveCount(1); // частые пункты — на своих местах
  expect(errors).toEqual([]);
});

test('любитель: группы «Дополнительно» нет, вкладки новичка нет', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await expect(page.locator('.tabbar .bgtab')).toHaveCount(0);
  await page.evaluate(() => document.querySelector('[data-act="panel"]')?.click()); await page.waitForTimeout(500);
  await expect(page.locator('#panelLayer [data-pp="tabs"]')).toHaveCount(1);
  await expect(page.locator('#panelLayer .hdr', { hasText: 'Дополнительно' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('студия: ● в шапке — «Запись звука приложения», ● транспорта — «Запись в дорожку»; подсказка жестов — один раз', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.openTool('studio');
  await expect(page.locator('.tview .tvhd [data-tv="rec"]')).toHaveAttribute('aria-label', 'Запись звука приложения');
  await melete.click('.tview [data-x="new"]'); await page.waitForTimeout(1000);
  await expect(page.locator('.tview .sttop [data-x="rec"]')).toHaveAttribute('aria-label', 'Запись в дорожку');
  await expect(page.locator('.tview .tvhd [data-tv="rec"]')).toHaveAttribute('aria-label', 'Запись звука приложения');
  // касание пустого места первой дорожки (левее — значки дорожек 56 px, сверху — линейка 30 px)
  const cv = await page.locator('.tview .stpl canvas').boundingBox();
  await page.mouse.click(cv.x + 56 + 120, cv.y + 30 + 30); await page.waitForTimeout(400);
  await expect(page.locator('.toast')).toContainText('новый клип');
  await expect.poll(async () => ((await melete.toolsNow()).studio || {}).gestSeen).toBe(1);
  expect(errors).toEqual([]);
});

test('другие инструменты: ● в шапке — по-прежнему «Начать запись»', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.openTool('metro');
  await expect(page.locator('.tview .tvhd [data-tv="rec"]')).toHaveAttribute('aria-label', 'Начать запись');
  expect(errors).toEqual([]);
});
