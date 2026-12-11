// Курс «Воршип» (11.12.2026): виден только в церковном режиме; путь из 12 уроков, упражнения по инструментам; кнопка «Ступень» у пэдов
import { test, expect } from './melete.js';

const openBook = async (melete, page, book = {}) => {
  await melete.tools({ book: { book } });
  await melete.free('F', ['book']);
  await page.waitForSelector('.pane .book', { timeout: 15_000 });
};

test('воршип: без церковного режима раздела нет', async ({ page, melete, errors }) => {
  await melete.open();
  await openBook(melete, page);
  await expect(page.locator('.book [data-bsec="worship"]')).toHaveCount(0);
  void errors;
});

test('воршип: в церковном режиме — раздел, путь из 12 уроков, упражнения рисуются', async ({ page, melete, errors }) => {
  await melete.open({ settings: { church: true } });
  await openBook(melete, page);
  await page.locator('.book [data-bsec="worship"]').click();
  await expect(page.locator('.book [data-bpath="worship"]')).toHaveCount(1);
  await page.locator('.book [data-bpath="worship"]').click();
  await expect(page.locator('.book .bplist li')).toHaveCount(12);
  await page.locator('.book .bpgo').click();
  await expect(page.locator('.book .bkhead h2')).toHaveText('Роль в группе');
  await expect(page.locator('.book .bkles')).toHaveCount(1);
  await expect(page.locator('.book .bkles').first().locator('.bklex')).toHaveCount(1);
  void errors;
});

test('пэды: кнопка «Ступень» переключает тихо → средне → громко', async ({ page, melete, errors }) => {
  await melete.open();
  await melete.tools({ drone: {} });
  await melete.free('F', ['drone']);
  const btn = page.locator('.pane .dstp');
  await expect(btn).toHaveCount(1);
  await expect(btn).toHaveAttribute('aria-label', /средне/);
  await btn.click();
  await expect(page.locator('.pane .dstp')).toHaveAttribute('aria-label', /громко/);
  await page.locator('.pane .dstp').click();
  await expect(page.locator('.pane .dstp')).toHaveAttribute('aria-label', /тихо/);
  void errors;
});
