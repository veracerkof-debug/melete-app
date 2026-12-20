// Одна ⚙ в шапке окна у всех инструментов (разбор экранов, 14.12.2026): ⚙ открывает шторку настроек инструмента,
// последняя строка шторки — «Инструкция»; касание названия — тоже инструкция; разделы вокала — в названии «Вокал ▾»
import { test, expect } from './melete.js';

const HEAD_COG = '.tview .tvhd [data-tv="cog"]';
// Таймер (помодоро) — не плитка «Инструментов» (inner, слово автора 06.11.2026): открывается из «⋯» в шапке главной → «Помодоро» (20.12.2026)
const openT = async (page, melete, id) => {
  if (id !== 'timer') return melete.openTool(id);
  await melete.tab('home');
  await melete.click('[data-act="homemore"]'); await page.waitForTimeout(300);
  await page.locator('.hmenu button', { hasText: 'Помодоро' }).click(); await page.waitForTimeout(900);
};

for (const id of ['tuner', 'timer', 'piano']) {
  // у тюнера и таймера инструкций нет (слово автора 21.11.2026, guides.js: BASIC) — строки «Инструкция» в шторке ⚙ у них нет (20.12.2026)
  const noHelp = id === 'tuner' || id === 'timer';
  test('⚙ в шапке: ' + id + ' — шторка настроек' + (noHelp ? ', без пустой «Инструкции»' : ', внизу «Инструкция»'), async ({ page, melete, errors }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await melete.open();
    await openT(page, melete, id);
    await page.waitForSelector('.tview', { timeout: 15_000 });
    await expect(page.locator(HEAD_COG)).toHaveCount(1);
    await page.click(HEAD_COG); await page.waitForTimeout(600);
    await expect(page.locator('.sheet')).toHaveCount(1); // своя шторка настроек инструмента
    const tail = page.locator('.sheet [data-sheet-tail]');
    if (noHelp) { await expect(tail).toHaveCount(0); expect(errors).toEqual([]); return; }
    await expect(tail).toHaveCount(1);
    await expect(tail).toContainText('Инструкция');
    await tail.click(); await page.waitForTimeout(700);
    await expect(page.locator('.helpcard').first()).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('⚙ в шапке: в самом окне второй ⚙ спрятан (тюнер, таймер)', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.openTool('tuner');
  await page.waitForSelector('.tview', { timeout: 15_000 });
  await expect(page.locator('.tview .tvhost [data-x="tset"]').first()).toBeHidden();
  await page.locator('.tview [data-tv="close"]').first().click().catch(() => {}); await page.waitForTimeout(600);
  await openT(page, melete, 'timer');
  await page.waitForSelector('.tview[data-tool="timer"]', { timeout: 15_000 });
  await expect(page.locator('.tview .tvhost [data-x="psettings"]').first()).toBeHidden();
  expect(errors).toEqual([]);
});

test('⚙ в шапке пэда открывает его прежнюю шторку', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.openTool('drone');
  await page.waitForSelector('.tview', { timeout: 15_000 });
  await page.click(HEAD_COG); await page.waitForTimeout(600);
  await expect(page.locator('.sheet')).toHaveCount(1);
  await expect(page.locator('.sheet [data-sheet-tail]')).toHaveCount(1);
  await expect(page.locator('.dbar [data-x="dset"]')).toBeVisible(); // своя ⚙ пэда на месте
  expect(errors).toEqual([]);
});

test('название окна — тоже инструкция (у инструмента без списка)', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  // пианино, а не тюнер: у тюнера инструкции нет (слово автора 21.11.2026) — 20.12.2026
  await melete.openTool('piano');
  await page.waitForSelector('.tview', { timeout: 15_000 });
  await page.click('.tview .tvhd [data-tv="help"]'); await page.waitForTimeout(700);
  await expect(page.locator('.helpcard').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('вокал: разделы — сегментом сразу под шапкой, в названии списка нет (20.12.2026)', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { vocal: { range: { lo: 48, hi: 64 } } } });
  await melete.openTool('vocal');
  await page.waitForSelector('.tview .vc', { timeout: 15_000 });
  await expect(page.locator('.tview .stitle2')).toContainText('Вокал');
  await expect(page.locator('.tview [data-tv="grp"]')).toHaveCount(0);           // открыт плиткой «Тренажёров» — без списка в названии
  await expect(page.locator('.tview .vc > .vchd [data-seg="vcsec"] [data-v]')).toHaveCount(3);
  await page.click('.tview [data-seg="vcsec"] [data-v="improv"]'); await page.waitForTimeout(500);
  await expect(page.locator('.tview .vc [data-x="scale"]').first()).toBeVisible(); // импровизация: выбор лада
  await expect(page.locator('.tview [data-seg="vcsec"] [data-v="improv"]')).toHaveAttribute('aria-pressed', 'true');
  // сегмент — вплотную под шапкой: между ними нет другой строки
  const gap = await page.evaluate(() => { const h = document.querySelector('.tview .tvhd').getBoundingClientRect(), s = document.querySelector('.tview .vc > .vchd').getBoundingClientRect(); return s.top - h.bottom; });
  expect(gap).toBeLessThan(24);
  expect(errors).toEqual([]);
});

test('«Настройки → Главная и веер»: веер, чувствительность, любимые; со страницы, открытой с Главной, — только «Готово»', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.click('[data-act="panel"]'); await page.waitForTimeout(600);
  // страница «Главная и веер» — под ключом tabs (своя fan не заведена при переносе на main 15.12.2026) — 20.12.2026
  await melete.click('#panelLayer [data-pp="tabs"]'); await page.waitForTimeout(500);
  await expect(page.locator('#panelLayer [data-psw="radial"]')).toHaveCount(1);
  await expect(page.locator('#panelLayer [data-seg="fansens"]')).toHaveCount(1);
  await expect(page.locator('#panelLayer [data-quickedit]')).toHaveCount(1);
  // «‹» — назад в корень настроек
  await page.click('#panelLayer [data-pback]'); await page.waitForTimeout(400);
  await expect(page.locator('#panelLayer [data-pp="tabs"]')).toBeVisible();
  // страница, открытая прямо (не из корня): «‹» нет, «Готово» возвращает на Главную
  await page.click('#panelLayer [data-act="pclose"]'); await page.waitForTimeout(600);
  await page.evaluate(() => window.__melete.openPanel('sound')); await page.waitForTimeout(600);
  await expect(page.locator('#panelLayer [data-pback]')).toHaveCount(0);
  await page.click('#panelLayer [data-act="pclose"]'); await page.waitForTimeout(600);
  await expect(page.locator('#panelLayer')).toHaveCount(0);
  expect(errors).toEqual([]);
});
