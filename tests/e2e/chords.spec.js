// «Аккорды» (слово автора 10.12.2026): уроки по уровням, «Свободно», «Песни»; микрофон здесь — тестовый (тон), проверяется ход занятия, а не слух
import { test, expect } from './melete.js';

test('аккорды: путь уроков, занятие с аккордом и схемой, выход, «Свободно» и «Песни»', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [{ id: 's1', title: 'Круг', notes: '[Круг аккордов]\nE E C#m C#m A B', targetBpm: 90 }] });
  await melete.tab('tools');
  await melete.click('[data-open-tool="chords"]'); await page.waitForTimeout(900);
  await expect(page.locator('.crsl[data-v="o1"]')).toBeVisible(); // путь: первый урок на месте, проверки уровня нет
  await expect(page.locator('.crsplace')).toHaveCount(0);
  await page.click('.crsgo[data-x="lgo"]'); await page.waitForTimeout(1500);
  await expect(page.locator('.chname')).toHaveText(/^(Em|Am)/);
  await expect(page.locator('.chdia svg')).toHaveCount(1);
  await expect(page.locator('[data-chstat]')).not.toHaveText('');
  await page.click('[data-x="listen"]'); await page.waitForTimeout(300);
  await page.click('[data-x="skip"]'); await page.waitForTimeout(400);
  await expect(page.locator('.crslbn')).toBeVisible();
  await page.click('[data-x="lhome"]'); await page.waitForTimeout(300);
  await expect(page.locator('.crsl[data-v="o1"]')).toBeVisible();
  // «Свободно»: выбрать аккорд, режим арпеджио — схема меняется
  await page.click('[data-seg="cview"] [data-v="free"]'); await page.waitForTimeout(200);
  await page.click('[data-x="fpick"][data-v="G"]');
  await page.click('[data-seg="fmode"] [data-v="arp"]');
  await page.click('[data-x="fgo"]'); await page.waitForTimeout(1200);
  await expect(page.locator('.chname')).toHaveText('G');
  await expect(page.locator('.charp i')).toHaveCount(6);
  await page.click('[data-x="stop"]'); await page.waitForTimeout(300);
  // «Песни»: песня с кругом аккордов под метроном
  await page.click('[data-seg="cview"] [data-v="songs"]'); await page.waitForTimeout(200);
  await expect(page.locator('.chsong')).toHaveCount(1);
  await expect(page.locator('.chsong')).toContainText('E · C#m · A · B');
  await page.click('.chsong'); await page.waitForTimeout(1500);
  await expect(page.locator('[data-chbeats]')).toBeVisible();
  await page.click('[data-x="stop"]'); await page.waitForTimeout(300);
  await expect(page.locator('.chsong')).toHaveCount(1);
  // своя песня: название + круг аккордов + темп → в списке и в библиотеке
  await page.click('[data-x="newsong"]'); await page.waitForTimeout(400);
  await page.fill('[data-f="title"]', 'Урок 1');
  await page.fill('[data-f="chords"]', 'Am Am G G F E');
  await page.click('[data-save]'); await page.waitForTimeout(500);
  await expect(page.locator('.chsong')).toHaveCount(2);
  expect(await page.evaluate(() => window.__melete.store.songs().some((s) => s.title === 'Урок 1' && s.notes === 'Am Am G G F E' && s.targetBpm === 90))).toBe(true);
  expect(errors).toEqual([]);
});
