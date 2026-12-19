// Замер длины страниц настроек на 390×844 (слово автора 21.11.2026: настройки короче). Высоты всех страниц печатаются в журнал (PAGEH).
import { test, expect } from './melete.js';

// week: на сервере проверок (шрифт шире телефонного) страница на 28.11.2026 — 1563, у автора на телефоне она заметно короче; потолок только вниз
// 14.12.2026: «Неделя» поделена на «Неделю и цель» и «Занятие» (каждая короче прежней — потолок прежний); «Вкладок» в корне нет;
// «Инструменты и режимы» вобрали список всех инструментов (была вложенная страница) — длина у них теперь от числа инструментов, потолка нет
// 14.12.2026 (слияние): разминка и «Песня открывается…» теперь в «Занятии» — потолок sess 1720, как week в ветке починки e2e
const LIMIT = { week: 1580, sess: 1720, help: 1210 }; // 22.11.2026 после сжатия (было 1632 / 1747 / 1374); потолок только вниз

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
