// Вход в «Заготовки» планов (14.12.2026): блок планов с экрана «Песни» убран 01.12 вместе с кнопкой, шторка осталась
// без входа. Теперь — строка «План занятия» в шторке занятия расписания (Настройки → «Неделя»): «Заготовки» → выбор →
// копия в планах, правка, и этот план сразу стоит у занятия
import { test, expect } from './melete.js';

test('расписание: «Заготовки» из шторки занятия — план копируется и ставится занятию', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { remind: { mode: 'classic', time: '19:00', leads: [60, 5] }, days: [true, true, true, true, true, false, false], goalMin: 300 } });
  await melete.click('[data-act="panel"]'); await page.waitForTimeout(600);
  await melete.click('#panelLayer [data-pp="week"]'); await page.waitForTimeout(700);
  await page.click('[data-pl="next"]'); await page.waitForTimeout(400);
  await page.locator('.pstrip .pday').first().click(); await page.waitForTimeout(400);
  // касание пустого места в 8 утра — новое занятие; планов ещё нет, но строка «План занятия» с «Заготовками» есть
  const grid = page.locator('.pgrid');
  await page.locator('.pscroll').evaluate((el) => { el.scrollTop = 7 * 52; }); await page.waitForTimeout(200);
  const g2 = await grid.boundingBox();
  await page.mouse.click(g2.x + 80, g2.y + 8.25 * 52); await page.waitForTimeout(600);
  await expect(page.locator('.sheet [data-psave]')).toHaveCount(1);
  await expect(page.locator('.sheet [data-proutine]')).toHaveCount(0);
  await page.fill('.sheet [data-pt]', 'Утро');
  await page.click('.sheet [data-ptpl]');
  // шторка заготовок открылась поверх
  await page.waitForSelector('.sheet [data-rtex="drums.quick"]');
  await melete.click('.sheet [data-rtex="drums.quick"]');
  await page.waitForSelector('[data-rtsave]');
  await expect(page.locator('.rtitem')).toHaveCount(2);
  await melete.click('[data-rtsave]'); await page.waitForTimeout(500);
  // вернулись в шторку занятия: введённое название цело, новый план выбран
  await expect(page.locator('.sheet [data-pt]')).toHaveValue('Утро');
  const plan = await page.evaluate(() => import('/src/core/routine.js').then((m) => m.routinesOf(window.__melete.store.state.settings).map((r) => ({ id: r.id, title: r.title }))));
  expect(plan).toHaveLength(1);
  expect(plan[0].title).toContain('Барабаны');
  await expect(page.locator('.sheet [data-proutine]')).toHaveValue(plan[0].id);
  await page.click('.sheet [data-psave]'); await page.waitForTimeout(600);
  expect((await melete.settings()).plan.slots.some((s) => s.from === '08:00' && s.routine === plan[0].id && s.title === 'Утро')).toBe(true);
  expect(errors).toEqual([]);
});
