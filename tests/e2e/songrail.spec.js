// Полоса букв в библиотеке песен (14.12.2026): ведёшь пальцем — список прокручивается к букве, рядом пузырь; пустая буква — ближайшая;
// длинный список (порциями) догружается по пути; вид «по тегам» — метки разделов; выбор вида запоминается
import { test, expect } from './melete.js';
const LET = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ'.split('');
const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: 'r' + i, title: LET[i % LET.length] + 'песня ' + String(i).padStart(4, '0'), key: 'G', created: Date.now() + i, tags: i % 2 ? ['t1'] : [] }));
const lib = { cats: [], genres: [], tags: [{ id: 't1', name: 'Поклонение', color: '#9B8BD0', text: '' }] };
const openLib = async (page) => { await page.evaluate(() => { const b = [...document.querySelectorAll('[data-tab="library"], [data-go="library"]')][0]; b && b.click(); }); await page.waitForTimeout(700); };

test('песни: полоса букв — скруббинг пальцем, пузырь, догрузка длинного списка, запоминание вида', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: mk(400), settings: { lib } });
  await openLib(page);
  expect(await page.locator('button.stile3').count(), 'первая порция, не все').toBeLessThan(300);
  const rail = page.locator('.arail');
  await expect(rail).toBeVisible();
  const box = await rail.boundingBox();
  expect(box.x, 'отступ от края').toBeGreaterThanOrEqual(12);
  const at = async (key) => { const b = await page.locator('.arail [data-k="' + key + '"]').boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  // ведём к «Т» (в конце списка — раздела ещё нет в выведенной части)
  const a = await at('А');
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  const t = await at('Т');
  await page.mouse.move(t.x, t.y, { steps: 12 });
  await expect(page.locator('.abub')).toBeVisible();
  await expect(page.locator('.abub')).toHaveText('Т');
  await page.waitForTimeout(200);
  const head = await page.locator('.slhd[data-g="Т"]').boundingBox();
  expect(head, 'раздел «Т» выведен').toBeTruthy();
  expect(head.y, 'раздел у верхнего края').toBeLessThan(80);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
  // обратно вверх (баг 14.12.2026: липкие заголовки врали при замере — полоса «застревала» на нижней букве)
  const yT = await page.evaluate(() => window.scrollY);
  const e0 = await at('Е');
  await page.mouse.move(e0.x, e0.y, { steps: 12 });
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.scrollY), 'список ушёл вверх к «Е»').toBeLessThan(yT * 0.5);
  await page.mouse.up();
  await expect(page.locator('.abub')).toBeHidden();
  // пустая буква («Й» нет в полосе, «Щ» — песен нет): палец на ней — ближайшая с песнями
  const sh = await at('Щ');
  await page.mouse.move(sh.x, sh.y); await page.mouse.down(); await page.mouse.move(sh.x, sh.y + 1); await page.waitForTimeout(150);
  const txt = await page.locator('.abub').textContent();
  expect(['Ш', 'Э', 'Ч'], 'ближайшая с песнями').toContain(txt);
  await page.mouse.up();
  // вид «по тегам»: метки разделов, выбор переживает перезагрузку
  await page.click('[data-act="songview"]'); await page.waitForSelector('#sheetLayer [data-seg="mode"]');
  await page.click('#sheetLayer [data-seg="mode"] [data-v="tags"]'); await page.waitForTimeout(200);
  await page.click('#sheetLayer [data-sv="close"]'); await page.waitForTimeout(500);
  await expect(page.locator('.arail.tgm')).toBeVisible();
  expect(await page.locator('.arail.tgm [data-k]').count(), 'метки разделов: тег и «без тега»').toBe(2);
  await page.reload(); await page.waitForTimeout(900); await openLib(page);
  await expect(page.locator('.arail.tgm')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).settings.songsView.mode)).toBe('tags');
  expect(errors).toEqual([]);
});

test('песни: переключатели строки (выученность, тональность, время) и поиск', async ({ page, melete, errors }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: mk(12), settings: { lib } });
  await openLib(page);
  await expect(page.locator('.skey').first()).toBeVisible(); await expect(page.locator('.sbars').first()).toBeVisible();
  await page.click('[data-act="songview"]'); await page.waitForSelector('#sheetLayer [data-sw="key"]');
  await page.locator('#sheetLayer label.cell', { hasText: 'Тональность' }).click(); await page.waitForTimeout(300);
  await page.locator('#sheetLayer label.cell', { hasText: 'Выученность' }).click(); await page.waitForTimeout(300);
  await page.click('#sheetLayer [data-sv="close"]'); await page.waitForTimeout(400);
  expect(await page.locator('.skey').count()).toBe(0); expect(await page.locator('.sbars').count()).toBe(0);
  // поиск: кнопка раскрывает строку, «Отмена» закрывает и сбрасывает
  await page.click('[data-act="songsearch"]'); await page.waitForSelector('[data-input="q"]');
  await page.keyboard.type('песня 0003'); await page.waitForTimeout(500);
  expect(await page.locator('button.stile3').count()).toBe(1);
  await page.click('[data-act="songsearchx"]'); await page.waitForTimeout(400);
  expect(await page.locator('button.stile3').count()).toBe(12);
  expect(errors).toEqual([]);
});
