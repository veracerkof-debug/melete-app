// «Жидкое стекло» в «Оформлении»: выключили и включили обратно — подгруппа настроек видна сразу и не пропадает
import { test, expect } from './melete.js';

test('стекло: подгруппа настроек появляется при включении и не пропадает', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { glass: true } });
  await melete.click('.avatar'); await page.waitForTimeout(500);
  await page.click('[data-pp="look"]'); await page.waitForTimeout(700);
  const sw = page.locator('input[data-psw="glass"]');
  const sub = () => page.locator('[data-seg="glref"], [data-seg="glmode"], [data-wallpick]');
  await expect(page.locator('[data-seg="glref"]')).toBeVisible();
  await expect(page.locator('[data-seg="glmode"]')).toBeVisible();
  await expect(page.locator('[data-wallpick]')).toBeVisible();
  // выкл — подгруппа скрыта
  await sw.evaluate((el) => el.click()); await page.waitForTimeout(500);
  expect(await sw.isChecked()).toBe(false);
  await expect(sub()).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-glass', /.*/);
  // вкл — сразу видна, без повторного открытия
  await sw.evaluate((el) => el.click()); await page.waitForTimeout(500);
  expect(await sw.isChecked()).toBe(true);
  await expect(page.locator('html')).toHaveAttribute('data-glass', '');
  await expect(page.locator('[data-seg="glmode"]')).toBeVisible();
  await expect(page.locator('[data-seg="glref"] [data-v]')).toHaveCount(3);
  await expect(page.locator('[data-wallpick]')).toBeVisible();
  // «Матовое» и сила — подгруппа остаётся
  await page.click('[data-seg="glmode"] [data-v="frost"]'); await page.waitForTimeout(400);
  await expect(page.locator('html')).toHaveAttribute('data-gmode', 'frost');
  await expect(page.locator('[data-seg="glmode"]')).toBeVisible();
  await page.click('[data-seg="glref"] [data-v="soft"]'); await page.waitForTimeout(1200);
  await expect(page.locator('[data-seg="glref"] [data-v="soft"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-wallpick]')).toBeVisible();
  await page.click('[data-seg="glmode"] [data-v="clear"]'); await page.waitForTimeout(400);
  await expect(page.locator('html')).toHaveAttribute('data-gmode', 'clear');
  // ещё один цикл выкл/вкл
  await sw.evaluate((el) => el.click()); await page.waitForTimeout(400);
  await sw.evaluate((el) => el.click()); await page.waitForTimeout(500);
  await expect(page.locator('[data-seg="glref"]')).toBeVisible();
  expect(errors).toEqual([]);
});

// строка состояния кромки обновляется сама и не врёт «не запущено», когда кромка работает
test('стекло: строка состояния кромки — CSS и по обоям', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { glass: true } });
  await melete.click('.avatar'); await page.waitForTimeout(500);
  await page.click('[data-pp="look"]'); await page.waitForTimeout(700);
  const st = page.locator('[data-glref-st]');
  await expect(st).toContainText('Кромка:');
  await expect(st).not.toContainText('не запущено');
  await expect(st).toContainText('нет обоев'); // без обоев — только объём стекла
  await expect(page.locator('[data-wallauto]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
