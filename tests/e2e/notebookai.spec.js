// Помощник в блокноте (одобрено 16.12.2026): «⋯ → Помощник», разрешение, ответ нейросети вставкой, «Применить» и «Отменить» на странице
import { test, expect } from './melete.js';

test('блокнот: помощник предлагает правку страницы — применить, увидеть, отменить', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { notebook: { gone: {}, pages: [{ id: 'p1', title: 'Репетиция', createdAt: 1, updatedAt: 1, blocks: [{ id: 'b1', t: 'p', text: 'Повторить вступление' }] }] } } });
  await melete.openTool('notebook');
  if (!await page.locator('.nbtitle').count()) await page.locator('.nb [data-main] [data-open="p1"]').first().click(); await page.waitForTimeout(400);
  await page.click('.nb [data-x="more"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-m="ai"]'); await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Разрешить' }).click(); await page.waitForTimeout(600);
  await expect(page.locator('.aichat')).toBeVisible();
  await expect(page.locator('.aich')).toHaveCount(4);
  await expect(page.locator('.aiseen[data-cat="notes"].write')).toHaveCount(1);
  if (process.env.SHOTDIR) await page.screenshot({ path: process.env.SHOTDIR + '/nbai1.png' });
  await page.click('[data-ai="paste"]'); await page.waitForTimeout(400);
  await page.fill('[data-pta]', 'Готово:\n```melete-note\n' + JSON.stringify([{ op: 'add', ref: 'p1', md: '## План\n- [ ] Разогрев' }]) + '\n```');
  await page.click('[data-pgo]'); await page.waitForTimeout(600);
  const texts = () => page.evaluate(() => window.__melete.store.state.settings.notebook.pages.find((p) => p.id === 'p1').blocks.map((b) => b.t + ':' + b.text));
  expect(await texts()).toEqual(['p:Повторить вступление']); // само ничего не применяется
  if (process.env.SHOTDIR) await page.screenshot({ path: process.env.SHOTDIR + '/nbai2.png' });
  await page.click('[data-ai="apply"]'); await page.waitForTimeout(500);
  expect(await texts()).toEqual(['p:Повторить вступление', 'h:План', 'todo:Разогрев']);
  await expect(page.locator('.nb .nbb')).toHaveCount(3); // страница под чатом уже обновлена
  await page.click('[data-ai="undo"]'); await page.waitForTimeout(500);
  expect(await texts()).toEqual(['p:Повторить вступление']);
  await expect(page.locator('.nb .nbb')).toHaveCount(1);
  expect(errors).toEqual([]);
});
