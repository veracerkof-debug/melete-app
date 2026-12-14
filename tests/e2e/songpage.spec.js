// Страница песни на телефоне (разбор экранов 14.12.2026): группы, «Играть» и «На сцену», одна шторка «Тональность и темп»
import { test, expect } from './melete.js';

const song = () => [{ id: 'p0', title: 'Великий Бог', artist: 'народная', created: Date.now() }];
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).songs.find((s) => s.id === 'p0'));

test('страница песни: группы, шторка «Тональность и темп» пишет тональность и темп', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: song() });
  await melete.tab('library'); await page.waitForTimeout(500);
  await page.evaluate(() => window.__melete.go('library', 'p0')); await page.waitForTimeout(600);
  await expect(page.locator('.songpg')).toHaveCount(1);
  await expect(page.locator('.songpg [data-play="p0"]')).toHaveCount(1);
  await expect(page.locator('.songpg [data-act="songstage"]')).toHaveCount(1);
  await expect(page.locator('.songpg [data-edit="p0"]')).toContainText('Изменить');
  await expect(page.locator('.fab')).toHaveCount(0);
  for (const h of ['Прогресс', 'О песне']) await expect(page.locator('.songpg .hdr2', { hasText: h })).toHaveCount(1);
  await page.click('[data-act="keytempo"]'); await page.waitForTimeout(500);
  await expect(page.locator('.sheet .slk')).toHaveCount(12);
  await page.click('.sheet [data-ktk="7"]'); await page.waitForTimeout(300);
  expect((await stored(page)).key).toBe('G');
  await page.click('.sheet [data-seg="ktmode"] [data-v="min"]'); await page.waitForTimeout(300);
  expect((await stored(page)).key).toMatch(/^G.*m$/);
  await page.click('.sheet [data-kts="targetBpm"][data-d="1"]'); await page.waitForTimeout(300);
  expect(+(await stored(page)).targetBpm).toBe(91);
  await page.click('.sheet [data-close]'); await page.waitForTimeout(500);
  await expect(page.locator('[data-act="keytempo"]')).toContainText('91 bpm');
  expect(errors).toEqual([]);
});

test('страница песни: «На сцену» кладёт песню в рабочий сет-лист и открывает сцену на ней', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: song() });
  await melete.tab('library'); await page.waitForTimeout(500);
  await page.evaluate(() => window.__melete.go('library', 'p0')); await page.waitForTimeout(600);
  await page.click('[data-act="songstage"]'); await page.waitForTimeout(1200);
  await expect(page.locator('.stage')).toHaveCount(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).settings.stageWork.songs)).toContain('p0');
  expect(errors).toEqual([]);
});
