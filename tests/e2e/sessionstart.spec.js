// Начало занятия — одна шторка «Как занимаемся?» (разбор экранов, 14.12.2026): «Свободно», четыре разминки и планы в одном окне
import { test, expect } from './melete.js';
const plan = { slots: [{ id: 'w', days: [0, 1, 2, 3, 4, 5, 6], from: '00:00', to: '23:45', title: '' }], off: [], once: {} };
const routines = [{ id: 'r1', title: 'План', items: [{ title: 'Пункт', min: 5 }, { title: 'Ещё', min: 5 }] }];
const songs = [{ id: 's1', title: 'Песня', notes: 'Am F', created: Date.now(), createdAt: Date.now() }];

test('одна шторка: разминка и планы вместе, план — одним касанием', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { warmUp: true, plan, routines }, songs });
  await page.locator('[data-act="free"]').first().click();
  await expect(page.locator('#sheetLayer .scwarm [data-warm]')).toHaveCount(4);
  await expect(page.locator('#sheetLayer [data-pk="r1"]')).toHaveCount(1);
  await expect(page.locator('#sheetLayer .snav')).toContainText('Как занимаемся?');
  await page.locator('#sheetLayer [data-pk="r1"]').click();
  await page.waitForSelector('#splan', { timeout: 10_000 });
  await expect(page.locator('#sheetLayer [data-warm], #sheetLayer [data-pk]')).toHaveCount(0); // второй шторки нет
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).settings.warmSeen)).toMatch(/:w$/);
  expect(errors).toEqual([]);
});

test('одна шторка: разминка при планах — без второго выбора', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { warmUp: true, plan, routines }, songs });
  await page.locator('[data-act="free"]').first().click();
  await page.locator('#sheetLayer [data-warm="scale"]').click();
  await page.waitForSelector('.session', { timeout: 10_000 });
  await page.waitForTimeout(500);
  await expect(page.locator('#sheetLayer [data-pk]')).toHaveCount(0);
  await expect(page.locator('#splan')).toHaveCount(0);
  expect(errors).toEqual([]);
});
