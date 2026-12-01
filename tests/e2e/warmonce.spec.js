// Разогрев раз за занятие (02.12.2026): вне занятия не предлагается; в занятии — один раз; «Упражнения» нет в «Инструментах»
import { test, expect } from './melete.js';
const plan = { slots: [{ id: 'w', days: [0, 1, 2, 3, 4, 5, 6], from: '00:00', to: '23:45', title: '' }], off: [], once: {} };
test('разогрев: без занятия нет предложения и подписи; в занятии — «Разогрев» и один раз', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  // 1) занятия сейчас нет (блок завтра/в другой день) — на главной «Свободная практика», окна разогрева нет
  const d = new Date().getDay(), other = (d + 3) % 7, wd = (x) => (x + 6) % 7; // 0 = понедельник
  await melete.open({ settings: { warmUp: true, plan: { slots: [{ id: 'x', days: [wd(other)], from: '10:00', to: '11:00', title: '' }], off: [], once: {} } }, songs: [{ id: 's1', title: 'Песня', notes: 'Am F', created: Date.now(), createdAt: Date.now() }] });
  await expect(page.locator('.hcta, .hfree').first()).not.toContainText('Разогрев');
  await page.locator('[data-act="free"]').first().click(); await page.waitForTimeout(700);
  await expect(page.locator('#sheetLayer [data-warm]')).toHaveCount(0);
});
test('разогрев: в занятии предлагается один раз, второй старт молчит', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { warmUp: true, plan }, songs: [{ id: 's1', title: 'Песня', notes: 'Am F', created: Date.now(), createdAt: Date.now() }] });
  await expect(page.locator('.hcta, .hfree').first()).toContainText('Разогрев');
  await page.locator('[data-act="free"]').first().click(); await page.waitForTimeout(700);
  await expect(page.locator('#sheetLayer [data-warm]')).toHaveCount(5);
  await page.locator('#sheetLayer [data-warm=""]').click(); await page.waitForTimeout(800); // «Пропустить» тоже отмечает занятие
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).settings.warmSeen)).toMatch(/:w$/);
  await page.evaluate(() => window.__melete.go('home'));
  expect(errors).toEqual([]);
});
test('«Упражнения» (лики) не в списке инструментов', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({});
  await page.evaluate(() => window.__melete.go('tools'));
  await page.waitForTimeout(600);
  expect(await page.locator('[data-mod="licks"], [data-open="licks"], [data-tool="licks"]').count()).toBe(0);
  expect(await page.locator('body').innerText()).not.toMatch(/Упражнения/);
  expect(errors).toEqual([]);
});
