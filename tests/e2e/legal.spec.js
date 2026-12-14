// Соглашение на трёх языках и окно новой редакции (14.12.2026): у принимавшего прежнюю редакцию при запуске одно окно
// «Соглашение обновлено» — «Прочитать» (окно ждёт, пока открыт текст) и «Принимаю» (tosOk = TOS_VER); текст — на языке интерфейса
import { test, expect } from './melete.js';

test('соглашение: окно новой редакции — прочитать и принять', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { tosOk: '2026-10-14.1' } });
  const box = page.locator('#tosUpd');
  await expect(box).toBeVisible({ timeout: 4000 });
  await expect(box).toContainText('Соглашение обновлено');
  // «Прочитать»: окно прячется, открывается полный текст на русском; закрыли шторку — окно снова на месте
  await box.locator('[data-tu="read"]').click();
  const doc = page.locator('.sheet .legal[lang="ru"]');
  await expect(doc).toBeVisible({ timeout: 4000 });
  await expect(doc.locator('h3')).toHaveCount(16);
  await expect(doc).toContainText('Нейросети');
  await expect(box).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(doc).toHaveCount(0, { timeout: 2000 });
  await expect(box).toBeVisible();
  await box.locator('[data-tu="ok"]').click();
  await expect(page.locator('#tosUpd')).toHaveCount(0, { timeout: 2000 });
  const st = await page.evaluate(async () => ({ ok: window.__melete.store.state.settings.tosOk, ver: (await import('/src/core/legal.js')).TOS_VER }));
  expect(st.ok).toBe(st.ver);
  // после принятия при следующем запуске окна нет
  await page.waitForTimeout(800);
  await page.reload(); await page.waitForTimeout(1500);
  await expect(page.locator('#tosUpd')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('соглашение: текущая редакция — окна нет; текст на английском и узбекском', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { lang: 'en' } });
  await page.waitForTimeout(900);
  await expect(page.locator('#tosUpd')).toHaveCount(0);
  await page.evaluate(() => import('/src/core/screens/panel.js').then((m) => m.legalSheet('tos')));
  const en = page.locator('.sheet .legal[lang="en"]');
  await expect(en).toBeVisible({ timeout: 4000 });
  await expect(en.locator('h2')).toHaveText('Terms of Use');
  await expect(en.locator('h3')).toHaveCount(16);
  await expect(en).toContainText('Bible modules');
  await page.evaluate(() => import('/src/core/screens/panel.js').then((m) => m.legalSheet('priv')));
  await expect(page.locator('.sheet .legal[lang="en"] h2').last()).toHaveText('Privacy Policy', { timeout: 4000 });
  await melete.open({ settings: { lang: 'uz' } });
  await page.evaluate(() => import('/src/core/screens/panel.js').then((m) => m.legalSheet('tos')));
  const uz = page.locator('.sheet .legal[lang="uz"]');
  await expect(uz).toBeVisible({ timeout: 4000 });
  await expect(uz.locator('h2')).toHaveText('Foydalanuvchi kelishuvi');
  await expect(uz.locator('h3')).toHaveCount(16);
  expect(errors).toEqual([]);
});
