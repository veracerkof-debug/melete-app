// Блокнот: «⋯» → «Скопировать текстом» — песни по порядку «Название — тональность» и заметки, с переносами строк (слово автора 20.12.2026)
import { test, expect } from './melete.js';

const songs = [
  { id: 's1', title: 'Великий Бог', key: 'G', currentBpm: 90, created: 1 },
  { id: 's2', title: 'Круг', key: 'A', currentBpm: 72, created: 2 },
];
const page1 = () => {
  const now = Date.now();
  return { id: 'n1', title: 'Воскресенье', createdAt: now, updatedAt: now, blocks: [
    { id: 'b1', t: 'ol', text: '[[s:s1|Великий Бог]] · G' },
    { id: 'b2', t: 'ol', text: '[[s:s2|Круг]] · A' },
    { id: 'b3', t: 'p', text: 'тихо, без барабанов', d: 1 },
  ] };
};

test('блокнот: «Скопировать текстом» кладёт в буфер список песен с тональностями и заметкой', async ({ page, context, melete, errors }) => {
  test.setTimeout(90_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs, settings: { notebook: { pages: [page1()] } } });
  await melete.openTool('notebook');
  await page.click('.nb .nbc[data-open="n1"]'); await page.waitForTimeout(400);
  await page.click('[data-x="more"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-m="copylist"]'); await page.waitForTimeout(500);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  expect(clip).toBe('Воскресенье\n\n1. Великий Бог — G\n2. Круг — A\n   тихо, без барабанов');
  expect(errors).toEqual([]);
});
