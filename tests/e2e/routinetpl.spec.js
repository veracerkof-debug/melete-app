// Заготовки планов занятий (слово автора 22.11.2026): «Заготовки» → выбор семейства и варианта → копия в планах, правится как свой
import { test, expect } from './melete.js';

test('планы: заготовка для барабанов — копия в «Песнях», правка', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [{ id: 's1', title: 'Песня', createdAt: 1 }] });
  await melete.tab('library');
  // Блок планов с экрана «Песни» убран намеренно (слово автора 01.12.2026, status.md: разминка вместо планов) —
  // кнопки «Заготовки» там больше нет; шторку заготовок открываем напрямую (вход из шторки занятия расписания — templates.spec.js)
  await page.evaluate(() => import('/src/core/screens/routine.js').then((m) => m.templatesSheet(window.__melete, () => {})));
  await page.waitForSelector('.sheet [data-rtex="drums.quick"]');
  await melete.click('.sheet [data-rtex="drums.quick"]');
  await page.waitForSelector('[data-rtsave]');
  await expect(page.locator('.rtitem')).toHaveCount(2);
  await melete.click('[data-rtsave]'); await page.waitForTimeout(400);
  // список планов на экране «Песни» убран — проверяем сохранённый план в настройках
  const plans = await page.evaluate(() => import('/src/core/routine.js').then((m) => m.routinesOf(window.__melete.store.state.settings).map((r) => r.title)));
  expect(plans).toHaveLength(1);
  expect(plans[0]).toContain('Барабаны');
  expect(errors).toEqual([]);
});
