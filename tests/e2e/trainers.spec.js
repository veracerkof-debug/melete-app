// Экран «Тренажёры» (разбор экранов 14.12.2026): плитка открывает тренажёр без строки отделов «Слух | Ритм | Вокал»;
// все тренажёры выключены — подсказка с кнопкой в Настройки, а не пустой экран
import { test, expect } from './melete.js';

test('плитка «Тренажёров»: окно без строки отделов, в шапке — имя отдела', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.tab('train');
  for (const [id, name, sel] of [['ear', 'Слух', '.ewrap'], ['beat', 'Ритм', '.rywrap']]) {
    await page.click('#main [data-open-tool="' + id + '"]');
    await page.waitForSelector('.tview ' + sel, { timeout: 10_000 });
    await expect(page.locator('.tview .tvgrp')).toHaveCount(0);
    await expect(page.locator('.tview [data-tv-grp]')).toHaveCount(0);
    await expect(page.locator('.tview .stitle2')).toHaveText(name);
    await page.click('.tview [data-tv="close"]'); await page.waitForTimeout(600);
    await expect(page.locator('.tview')).toHaveCount(0);
  }
  // у «Ритма» на главной тренажёра — одна ⚙ (чип настроек)
  await page.click('#main [data-open-tool="beat"]'); await page.waitForSelector('.tview .ryhome', { timeout: 10_000 });
  await expect(page.locator('.tview .ryhome [data-x="set"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('все тренажёры выключены: подсказка «Включить тренажёры» ведёт в Настройки', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { off: { ear: true, beat: true, vocal: true, chords: true, scales: true } } });
  await melete.tab('train');
  await expect(page.locator('#main [data-open-tool]')).toHaveCount(0);
  await expect(page.locator('#main .trnempty')).toBeVisible();
  await page.click('#main .trnempty [data-pp="mods"]'); await page.waitForTimeout(600);
  expect(await page.locator('#panelLayer [data-feat]').count()).toBeGreaterThan(4);
  await expect(page.locator('#panelLayer [data-feat="ear"]')).not.toBeChecked();
  expect(errors).toEqual([]);
});
