// Корень настроек как «Настройки» iOS (разбор экранов 14.12.2026): строка профиля сверху, группы с заголовками
// Занятия · Экран · Звук и устройства · Помощник · Данные и копии · Помощь; «Неделя» поделена на «Неделю и цель» и «Занятие»; «Вкладок» нет
import { test, expect } from './melete.js';

test('корень настроек: группы по порядку, профиль сверху, «Неделя и цель» и «Занятие» раздельно', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.click('.avatar'); await page.waitForTimeout(500);
  // заголовки групп — по порядку
  const hdrs = await page.locator('#panelLayer .hdr').evaluateAll((a) => a.map((e) => e.textContent.trim()));
  const want = ['Занятия', 'Экран', 'Звук и устройства', 'Помощник', 'Помощь'];
  const at = want.map((h) => hdrs.indexOf(h));
  at.forEach((i, k) => expect(i, want[k]).toBeGreaterThanOrEqual(0));
  expect([...at].sort((x, y) => x - y)).toEqual(at);
  // строки: профиль первой, дальше страницы по группам; «Вкладок» и вложенной «Модули и инструменты» нет
  const pp = await page.locator('#panelLayer .group [data-pp]').evaluateAll((a) => a.map((e) => e.dataset.pp));
  expect(pp[0]).toBe('me');
  await expect(page.locator('#panelLayer .group [data-pp="me"]')).toContainText('Гитара');
  // «Главная и веер» (tabs) — в «Экране» после «Оформления» (разбор экранов 14.12.2026; вернута 20.12.2026)
  const order = ['week', 'sess', 'notif', 'stats', 'look', 'tabs', 'feat', 'sound', 'mascot', 'data', 'help'];
  const pos = order.map((k) => pp.indexOf(k));
  pos.forEach((i, k) => expect(i, order[k]).toBeGreaterThan(0));
  expect([...pos].sort((x, y) => x - y)).toEqual(pos);
  expect(pp).not.toContain('mods');
  // «Занятие»: ход занятия и порядок значков панели; режима «Только инструменты» здесь нет
  await page.click('#panelLayer [data-pp="sess"]'); await page.waitForTimeout(500);
  await expect(page.locator('#panelLayer .large').first()).toHaveText('Занятие');
  await expect(page.locator('#panelLayer [data-psw="autoTrack"]')).toHaveCount(1);
  await expect(page.locator('#panelLayer [data-seg="sopen"]')).toHaveCount(1);
  await expect(page.locator('#panelLayer [data-seg="calm"]')).toHaveCount(1);
  expect(await page.locator('#panelLayer [data-dock-row]').count()).toBeGreaterThan(1);
  await expect(page.locator('#panelLayer [data-psw="toolsOnly"]')).toHaveCount(0);
  await expect(page.locator('#panelLayer [data-seg="brk"]')).toHaveCount(0);
  // ключ настройки прежний
  await page.locator('#panelLayer [data-psw="autoTrack"]').uncheck({ force: true }); await page.waitForTimeout(300);
  expect((await melete.settings()).autoTrack).toBe(false);
  await page.click('#panelLayer .navrow [data-pp="root"]'); await page.waitForTimeout(400);
  // «Неделя и цель»: расписание, перерывы; хода занятия нет
  await page.click('#panelLayer [data-pp="week"]'); await page.waitForTimeout(700);
  await expect(page.locator('#panelLayer .large').first()).toHaveText('Неделя и цель');
  await expect(page.locator('#panelLayer [data-seg="brk"]')).toHaveCount(1);
  await expect(page.locator('#panelLayer [data-seg="sopen"]')).toHaveCount(0);
  await expect(page.locator('#panelLayer [data-psw="autoTrack"]')).toHaveCount(0);
  await page.click('#panelLayer .navrow [data-pp="root"]'); await page.waitForTimeout(400);
  // профиль ведёт в «Обо мне»
  await page.click('#panelLayer .group [data-pp="me"]'); await page.waitForTimeout(400);
  await expect(page.locator('#panelLayer [data-me="name"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});
