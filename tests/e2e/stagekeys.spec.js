// Несколько тональностей песни в сет-листе и на сцене (02.12.2026): чипы в раскрытом пункте, «A·G» в строке,
// транспонированный текст на сцене, выбор основной снимает выбор (ev.stage[id].key). Логика — tests/stagekeys.test.js.
import { test, expect } from './melete.js';

const NOW = Date.now();
const song = { id: 'k1', title: 'Две тональности', key: 'G', keys: ['A'], targetBpm: 80, notes: 'G       D\nСлова песни\n', created: NOW };
const plain = { id: 'k2', title: 'Одна тональность', key: 'C', targetBpm: 90, notes: 'C   F\nСлова\n', created: NOW + 1 };
const event = { id: 'e1', title: 'Служение', kind: 'concert', start: NOW, end: NOW + 7200000, allDay: false, repeat: 'none', songs: ['k1', 'k2'], stage: {}, updatedAt: NOW };

const seed = (page) => page.evaluate((e) => {
  const s = JSON.parse(localStorage.getItem('practice.v1'));
  s.events = [e];
  localStorage.setItem('practice.v1', JSON.stringify(s));
}, event);
const picked = (page) => page.evaluate(() => { const e = JSON.parse(localStorage.getItem('practice.v1')).events.find((x) => x.id === 'e1'); return e.stage && e.stage.k1 ? e.stage.k1.key : undefined; });
const lyr = (page) => page.locator('.stage .sgtext .lyr').innerText();

test('сет-лист и сцена: выбор тональности песни — чипы, «A·G», транспонированный текст, возврат к основной', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [song, plain], settings: { stageTap: 'sheet' } });
  await seed(page);
  await page.reload(); await page.waitForTimeout(1200);
  // сцена: список сет-листов → «Править» → редактор
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(900);
  await expect(page.locator('.stage')).toHaveCount(1);
  expect(await lyr(page)).toContain('G');
  await page.waitForTimeout(3000);
  await page.click('.stage [data-sg="more"]'); await page.waitForTimeout(300); await page.locator('.hmenu button', { hasText: 'Сет-листы' }).click(); await page.waitForTimeout(600);
  await page.click('.slh.cur .slhmain'); await page.waitForTimeout(250);
  await page.click('.slh.cur [data-slhedit]'); await page.waitForTimeout(600);
  const sub = (id) => page.locator('.slrow[data-slrow="' + id + '"] .slkeyb').innerText(); // тональность — значок справа (13.12.2026)
  expect(await sub('k1')).toContain('G·A');
  // у песни с одной тональностью чипов нет (шторка настроек песни)
  await page.locator('.slrow[data-slrow="k2"] .slkeyb').click(); await page.waitForTimeout(400);
  await expect(page.locator('.slsheet [data-slkp]')).toHaveCount(0);
  await page.locator('.slsheet [data-close]').click(); await page.waitForTimeout(400);
  await page.locator('.slrow[data-slrow="k1"] .slkeyb').click(); await page.waitForTimeout(400);
  await expect(page.locator('.slsheet [data-slkp]')).toHaveCount(2);
  await expect(page.locator('.slsheet [data-slkp="G"]')).toHaveAttribute('aria-pressed', 'true');
  // выбрать A: строка «A·G», в данных — key: A
  await page.click('.slsheet [data-slkp="A"]'); await page.waitForTimeout(300);
  await expect(page.locator('.slsheet [data-slkp="A"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.slsheet [data-close]').click(); await page.waitForTimeout(400);
  expect(await sub('k1')).toContain('A·G');
  expect(await picked(page)).toBe('A');
  // закрыть редактор и окно сетов — сцена показывает текст на +2 (G→A, D→E)
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  if (await page.locator('.slhtop').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); }
  await expect.poll(() => lyr(page)).toMatch(/A\s+E/);
  // настройки песни на сцене: чипы те же; вернуть основную
  // переключатель «Список» на этом размере не на виду — шлём то же касание, что и кнопка
  const view = () => page.evaluate(() => { const b = document.createElement('button'); b.dataset.sgt = 'view'; document.querySelector('.stage').appendChild(b); b.click(); b.remove(); });
  const openSheet = async () => { await view(); await page.waitForTimeout(300); await page.click('.sgrow[data-sgrow="0"]'); await page.waitForTimeout(600); };
  const toText = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(500); await view(); await page.waitForTimeout(300); };
  await openSheet();
  await expect(page.locator('.sheet [data-sgkp]')).toHaveCount(2);
  await expect(page.locator('.sheet [data-sgkp="A"]')).toHaveAttribute('aria-pressed', 'true');
  await page.click('.sheet [data-sgkp="G"]'); await page.waitForTimeout(300);
  expect(await picked(page)).toBeUndefined();
  await toText();
  await expect.poll(() => lyr(page)).toMatch(/G\s+D/);
  // и снова вторая — со сцены
  await openSheet();
  await page.click('.sheet [data-sgkp="A"]'); await page.waitForTimeout(300);
  expect(await picked(page)).toBe('A');
  await toText();
  await expect.poll(() => lyr(page)).toMatch(/A\s+E/);
  expect(errors).toEqual([]);
});
