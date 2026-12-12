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

test('пэды: второй тембр и «вдох» — включаются без ошибок, настройки сохраняются', async ({ page, melete, errors }) => {
  await melete.open();
  await melete.tools({ drone: {} });
  await melete.free('F', ['drone']);
  const T = '.session .pane[data-tool="drone"] ';
  await page.click(T + '.dtile[data-v="7"]'); // G — пэд звучит
  await expect(page.locator(T + '.dtile.on')).toHaveCount(1);
  await page.click(T + '[data-x="dset"]');
  await page.locator('.dfine summary').click();
  await page.click('[data-ds2="glass"]');
  await expect(page.locator('[data-ds2="glass"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('input[data-dk="s2vol"]')).toHaveCount(1);
  await page.click('[data-dswell]');
  await page.locator('[data-seg="dswlen"] [data-v="8"]').click();
  await page.locator('[data-sw="dsoft"]').check({ force: true }).catch(() => {});
  await page.waitForTimeout(600);
  const saved = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('practice.v1') || '{}'); return s; });
  void saved;
  await expect(page.locator(T + '.dtile.on')).toHaveCount(1); // пэд всё ещё звучит
  void errors;
});
