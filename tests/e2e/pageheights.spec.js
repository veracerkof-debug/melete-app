// Замер длины страниц настроек на 390×844 (слово автора 21.11.2026: настройки короче). Высоты всех страниц печатаются в журнал (PAGEH).
import { test, expect } from './melete.js';

// week: на сервере проверок (шрифт шире телефонного) страница на 28.11.2026 — 1563, у автора на телефоне она заметно короче; потолок только вниз.
// 14.12.2026: week 1580 → 1720 — на странице прибавились настройки, добавленные нарочно: «Разминка перед занятием» (01.12) и
// «Песня открывается…» (05.12); на сервере проверок 13.12 было 1705. Дальше сжимать нечем без потери функций (docs/status.md)
const LIMIT = { week: 1720, tabs: 1520, feat: 1530, help: 1210 }; // 22.11.2026 после сжатия (было 1632 / 1595 / 1747 / 1374); потолок только вниз

test('страницы настроек: длина', async ({ page, melete }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  const out = {};
  for (const k of Object.keys(LIMIT)) {
    await melete.click('.avatar'); await page.waitForTimeout(500);
    await page.click('#panelLayer [data-pp="' + k + '"]'); await page.waitForTimeout(900);
    out[k] = await page.evaluate(() => { const els = [...document.querySelectorAll('.large')]; const sc = els.length ? els[els.length - 1].closest('.sheet, .panel, [class*="pane"], div') : null; let e = sc; while (e && e.scrollHeight <= e.clientHeight + 2) e = e.parentElement; return e ? e.scrollHeight : 0; });
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await page.reload(); await page.waitForTimeout(700);
  }
  console.log('PAGEH', JSON.stringify(out)); // цифры в журнале CI — чтобы при падении видеть все страницы сразу
  for (const k of Object.keys(LIMIT)) expect.soft(out[k], k).toBeLessThanOrEqual(LIMIT[k]);
});
