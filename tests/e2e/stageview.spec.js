// Сцена: кнопка аккордов с тремя режимами, сценарии «Что показывать», громкости и драм-пэды убираются (слово автора 20.12.2026)
import { test, expect } from './melete.js';

const songs = () => [
  { id: 's1', title: 'Первая', key: 'G', targetBpm: 96, notes: '[G]О Господь мой [C]Бог\n[D]Слава Тебе', created: Date.now() },
  { id: 's2', title: 'Вторая', key: 'C', targetBpm: 120, notes: 'C   G\nСлова два', created: Date.now() },
];

async function openWork(page, melete, settings = {}) {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: songs(), settings });
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(600);
  await page.click('[data-sgw="s1"]'); await page.click('[data-sgw="s2"]'); await page.waitForTimeout(200);
  await page.click('[data-sgwgo]'); await page.waitForTimeout(3000); // плашка веб-версии уходит
  await expect(page.locator('.stage')).toHaveCount(1);
}
const openView = async (page) => {
  await page.click('.stage [data-sg="more"]'); await page.waitForTimeout(300);
  await page.locator('.hmenu button', { hasText: 'Что показывать' }).click(); await page.waitForTimeout(400);
};
const shown = (page, id) => page.locator('.stage .lyb[data-lb="' + id + '"]');

test('сцена: одна кнопка аккордов — с аккордами, без аккордов, только аккорды; режим запоминается', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await openWork(page, melete);
  const btn = page.locator('.sgtop [data-sg="chm"]');
  await expect(btn).toHaveCount(1);
  await expect(btn).toHaveAttribute('data-chm', 'both');
  await expect(page.locator('.lyr .chd').first()).toBeVisible();
  await expect(page.locator('.lyr')).toContainText('Господь');
  await btn.click(); await page.waitForTimeout(300);
  await expect(btn).toHaveAttribute('data-chm', 'text');
  await expect(page.locator('.lyr .chd')).toHaveCount(0);
  await expect(page.locator('.lyr')).toContainText('Господь');
  await btn.click(); await page.waitForTimeout(300);
  await expect(btn).toHaveAttribute('data-chm', 'chords');
  await expect(page.locator('.lyr.chonly .chd').first()).toBeVisible();
  await expect(page.locator('.lyr')).not.toContainText('Господь');
  expect(await page.evaluate(() => window.__melete.store.state.settings.stageView.chords)).toBe('chords');
  await btn.click(); await page.waitForTimeout(300);
  await expect(btn).toHaveAttribute('data-chm', 'both');
  const bb = await btn.boundingBox(); expect(bb.height).toBeGreaterThanOrEqual(36);
  expect(errors).toEqual([]);
});

test('сцена: сценарии «Что показывать» прячут блоки и возвращают всё', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await openWork(page, melete);
  await expect(shown(page, 'tempo')).toHaveCount(1);
  await expect(shown(page, 'keys')).toHaveCount(1);
  // «Текст и аккорды»: только текст песни, без списка песен, метронома, пэдов, громкостей
  await openView(page);
  await page.click('[data-sgscene="lyrics"]'); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await expect(shown(page, 'main')).toHaveCount(1);
  for (const id of ['tempo', 'keys', 'pads', 'drums', 'bar', 'padfx', 'chips']) await expect(shown(page, id)).toHaveCount(0);
  await expect(page.locator('.stage .sgsongs')).toHaveCount(0);
  await expect(page.locator('.lyr')).toContainText('Господь');
  await expect(page.locator('.sgtop [data-sg="chm"]')).toHaveCount(1);
  // «Без текста»: всё, кроме метронома, текста и аккордов — пэды и полоса на месте, вместо слов список песен
  await openView(page);
  await page.click('[data-sgscene="sound"]'); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await expect(shown(page, 'tempo')).toHaveCount(0);
  await expect(shown(page, 'keys')).toHaveCount(1);
  await expect(shown(page, 'bar')).toHaveCount(1);
  await expect(page.locator('.stage .lyr')).toHaveCount(0);
  await expect(page.locator('.sgtop [data-sg="chm"]')).toHaveCount(0);
  // «Подложка и метроном»: пэды фона и метроном
  await openView(page);
  await page.click('[data-sgscene="bed"]'); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await expect(shown(page, 'tempo')).toHaveCount(1);
  await expect(shown(page, 'keys')).toHaveCount(1);
  for (const id of ['main', 'pads', 'drums', 'bar', 'chips', 'seek', 'player']) await expect(shown(page, id)).toHaveCount(0);
  expect(await page.evaluate(() => window.__melete.store.state.settings.stageView.scene)).toBe('bed');
  // «Всё»: как было; раскладка человека не тронута
  await openView(page);
  await page.click('[data-sgscene="all"]'); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await expect(shown(page, 'main')).toHaveCount(1);
  await expect(shown(page, 'tempo')).toHaveCount(1);
  expect(await page.evaluate(() => (window.__melete.store.state.settings.layout.stage.hidden || []).length)).toBe(0);
  expect(errors).toEqual([]);
});

test('сцена: громкости и драм-пэды убираются переключателями (и на планшете)', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await openWork(page, melete);
  await page.setViewportSize({ width: 1024, height: 768 }); await page.waitForTimeout(500); // планшет в альбомной ориентации
  await expect(page.locator('.stage .sgmaster')).toHaveCount(1);
  await expect(page.locator('.stage .sgpad.p-kick')).not.toHaveCount(0);
  await openView(page);
  await page.click('.sheet label:has([data-sw="sgv:knobs"])'); await page.waitForTimeout(200); // выкл
  await page.click('.sheet label:has([data-sw="sgv:drums"])'); await page.waitForTimeout(200); // выкл
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await expect(page.locator('.stage .sgmaster')).toHaveCount(0);
  await expect(page.locator('.stage [data-sg="mix"], .stage [data-sgkn]')).toHaveCount(0); // убрана вся полоса крутилок
  await expect(page.locator('.stage .bgmix')).toHaveCount(0);
  await expect(page.locator('.stage .sgbar')).toHaveCount(0); // внизу только крутилки (28.12.2026): без них полосы нет
  await expect(page.locator('.stage .sgtop [data-sg="panic"]')).toHaveCount(1); // «Выключить всё» — наверху, не зависит от громкостей
  await expect(page.locator('.stage .sgpad.p-kick, .stage .sgpad.p-snare, .stage .sgdrums')).toHaveCount(0);
  // скрытый блок «Драм-пэды и звуки» больше не выводит ударные отдельной строкой
  await openView(page);
  await page.click('.sheet label:has([data-sw="sgv:drums"])'); await page.waitForTimeout(200); // вкл
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.evaluate(() => { window.__melete.store.state.settings.layout.stage.hidden.push('pads'); });
  await page.setViewportSize({ width: 1024, height: 760 }); await page.waitForTimeout(500); // перерисовка по смене размера
  await page.click('.sgtop [data-sg="chm"]'); await page.waitForTimeout(300); // и по кнопке — наверняка
  await expect(page.locator('.stage .sgdrums')).toHaveCount(0);
  await expect(page.locator('.stage .sgpad.p-kick')).toHaveCount(0);
  const v = await page.evaluate(() => window.__melete.store.state.settings.stageView);
  expect(v.knobs).toBe(false); expect(v.drums).toBe(true);
  expect(errors).toEqual([]);
});
