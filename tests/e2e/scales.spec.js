// «Гаммы» (слово автора 10.12.2026): гриф показывает только следующую ноту; хроматика с 5-го лада; уроки и «Свободно»
import { test, expect } from './melete.js';

test('гаммы: урок хроматики — 5-й лад 6-й струны, одна нота на грифе, «Свободно» мажор под метроном', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({});
  await melete.tab('tools');
  await melete.click('[data-open-tool="scales"]'); await page.waitForTimeout(900);
  await expect(page.locator('.crsl[data-v="c1"]')).toBeVisible();
  await page.click('.crsgo[data-x="lgo"]'); await page.waitForTimeout(1500);
  await expect(page.locator('[data-scname]')).toContainText('A'); // 5-й лад 6-й струны — ля
  await expect(page.locator('[data-scpos]')).toContainText('6');
  await expect(page.locator('.fbs-c')).toHaveCount(1); // нужная нота одна, остальные не подсвечены
  await expect(page.locator('.fbs-l')).toHaveText('1'); // первый палец
  await page.click('[data-x="listen"]'); await page.waitForTimeout(300);
  await page.click('[data-x="skip"]'); await page.waitForTimeout(300);
  await expect(page.locator('[data-scpos]')).toContainText('6');
  await expect(page.locator('.fbs-l')).toHaveText('2'); // вторая нота — 6 лад, второй палец
  await page.click('[data-x="lhome"]'); await page.waitForTimeout(300);
  await page.click('[data-seg="sview"] [data-v="free"]'); await page.waitForTimeout(200);
  await page.click('[data-x="set"][data-k="kind"][data-v="major"]');
  await page.click('[data-x="set"][data-k="root"][data-v="7"]');
  await page.click('[data-x="set"][data-k="mode"][data-v="metro"]');
  await page.click('[data-x="fgo"]'); await page.waitForTimeout(1500);
  await expect(page.locator('[data-scname]')).toContainText('G');
  await expect(page.locator('[data-scbeats]')).toBeVisible();
  await page.click('[data-x="stop"]'); await page.waitForTimeout(300);
  expect(errors).toEqual([]);
});
