// Окно «Входы звука и USB»: список микрофонов приложения и живой уровень выбранного (петличка и USB-вход, 29.11.2026)
import { test, expect } from './melete.js';
test('микрофоны в приложении: список, «Слушать» показывает живой уровень, «Стоп» закрывает микрофон', async ({ page, melete, errors }) => {
  await melete.open();
  await page.evaluate(async () => { const m = await import('/src/core/screens/usbdiagsheet.js'); m.usbDiagSheet(window.__melete); });
  await page.waitForSelector('[data-usbask]');
  await page.click('[data-usbask]'); // разрешить и обновить список (в тесте — фальшивый микрофон)
  await expect(page.locator('[data-usbm]').first()).toBeVisible({ timeout: 8000 });
  await page.locator('[data-usbm]').first().click();
  await expect(page.locator('[data-usbl] b').first()).not.toHaveText('–', { timeout: 5000 }); // уровень пошёл
  await page.screenshot({ path: 'test-results/usbdiag.png' });
  await page.locator('[data-usbm]').first().click(); // «Стоп»
  await expect(page.locator('[data-usbl]')).toHaveCount(0);
});
