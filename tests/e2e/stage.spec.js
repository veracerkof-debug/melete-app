// Сцена: автопрокрутка по длительности, касание текста — пауза, педаль (клавиши) листает, «Ночь» из меню удержания названия
import { test, expect } from './melete.js';

test('автопрокрутка, педаль, ночь', async ({ page, melete, errors }) => {
  const notes = Array.from({ length: 60 }, (_, i) => (i % 4 === 0 ? 'G       C       D\n' : '') + 'Строка текста номер ' + (i + 1) + '\n').join('');
  const songs = [{ id: 's1', title: 'Длинная', key: 'G', notes, created: Date.now() }, { id: 's2', title: 'Вторая', key: 'C', notes: 'C F\nКороткая', created: Date.now() }];
  await melete.open({ songs });
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('practice.v1'));
    s.events = [{ id: 'ev1', title: 'Концерт', kind: 'concert', start: Date.now(), end: Date.now() + 3600000, songs: ['s1', 's2'], stage: { s1: { dur: 20, click: false, pad: false } } }];
    localStorage.setItem('practice.v1', JSON.stringify(s));
    localStorage.setItem('melete.stage', JSON.stringify({ ev: 'ev1', i: 0, at: Date.now() }));
  });
  await page.reload(); await page.waitForTimeout(1500);
  if (!(await melete.count('.stage'))) { await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /сцен|Resume|Sahna/i.test(x.textContent)); b && b.click(); }); await page.waitForTimeout(800); }
  expect(await melete.count('.stage')).toBe(1);
  await page.keyboard.press('Space'); await page.waitForTimeout(2500); // старт песни — пробел (кнопка на сцене одна, «стоп»)
  const top = () => page.evaluate(() => document.querySelector('.sgtext')?.scrollTop);
  expect(await top()).toBeGreaterThan(0);
  await melete.click('.sgtext .lyr'); await page.waitForTimeout(800);
  const paused = await top(); await page.waitForTimeout(1200);
  expect(await top(), 'касание — пауза').toBe(paused);
  await melete.click('.sgtext .lyr'); await page.waitForTimeout(1500);
  expect(await top()).toBeGreaterThan(paused);
  for (let i = 0; i < 9; i++) { await page.keyboard.press('PageDown'); await page.waitForTimeout(250); }
  expect(await melete.text('.sgsong.cur b')).toBe('Вторая');
  await page.keyboard.press('PageUp'); await page.waitForTimeout(400);
  expect(await melete.text('.sgsong.cur b')).toBe('Длинная');
  await melete.hold('.sgsongs');
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Ночь|Night|Tun/.test(x.textContent)); b && b.click(); }); await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.querySelector('.stage')?.classList.contains('night'))).toBe(true);
  // «Ночь» не прячет управление: клавиши, «Арп», «Глайд», темп и громкости остаются на месте (слово автора 26.11.2026)
  await expect(page.locator('.stage.night .sgkey').first()).toBeVisible();
  await expect(page.locator('.stage.night [data-sgap="arp"]')).toBeVisible();
  await expect(page.locator('.stage.night .sgtempo [data-sgbpm]').first()).toBeVisible();
  await expect(page.locator('.stage.night [data-sgkn="all"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('таймер сцены — секундомер: касание пуск и пауза, удержание — сброс; идёт через смену песни (слово автора 20.12.2026)', async ({ page, melete, errors }) => {
  const mk = (id, title) => ({ id, title, key: 'G', notes: 'G C\nСтрока\n', created: Date.now() });
  await melete.open({ songs: [mk('s1', 'Первая'), mk('s2', 'Вторая')] });
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('practice.v1'));
    s.events = [{ id: 'ev1', title: 'Служение', kind: 'service', start: Date.now(), end: Date.now() + 3600000, songs: ['s1', 's2'], stage: { s1: { dur: 240 }, s2: { dur: 180 } } }];
    localStorage.setItem('practice.v1', JSON.stringify(s));
    localStorage.setItem('melete.stage', JSON.stringify({ ev: 'ev1', i: 0, at: Date.now() }));
    sessionStorage.removeItem('melete.stage.sw');
  });
  await page.reload(); await page.waitForTimeout(1500);
  if (!(await melete.count('.stage'))) { await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /сцен|Resume|Sahna/i.test(x.textContent)); b && b.click(); }); await page.waitForTimeout(1000); }
  const tm = '[data-sgtmr]', val = async () => (await page.textContent(tm + ' [data-tmv]')).trim();
  expect(await val()).toBe('0:00'); // длительности песен больше не суммируются: стоит на нуле
  expect(await page.textContent(tm)).toContain('секундомер');
  await page.click(tm); await page.waitForTimeout(2300); // пуск
  await expect(page.locator(tm + '.run')).toHaveCount(1);
  expect(await val()).toMatch(/^0:0[2-3]$/);
  await page.click('.sgsong >> nth=1'); await page.waitForTimeout(1200); // другая песня — не сбрасывает
  expect(await val()).toMatch(/^0:0[3-5]$/);
  await page.click(tm); const paused = await val(); await page.waitForTimeout(1300); // пауза — стоит
  expect(await val()).toBe(paused);
  expect(await page.textContent(tm)).toContain('пауза');
  // удержание ~0,6 с — сброс в 0:00, касание после удержания не запускает
  const b = await page.locator(tm).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(900); await page.mouse.up(); await page.waitForTimeout(300);
  expect(await val()).toBe('0:00');
  await expect(page.locator(tm + '.run')).toHaveCount(0);
  await expect(page.locator('.toast')).toContainText('Секундомер сброшен');
  // время — от отметки, а не от тиков: после перезагрузки (как после фона) продолжает с того же места
  await page.evaluate(() => sessionStorage.setItem('melete.stage.sw', JSON.stringify({ run: true, at: Date.now() - 3725000, acc: 0 })));
  await page.reload(); await page.waitForTimeout(1500);
  if (!(await melete.count('.stage'))) { await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /сцен|Resume|Sahna/i.test(x.textContent)); b && b.click(); }); await page.waitForTimeout(1000); }
  expect(await val()).toMatch(/^1:02:0\d$/); // больше часа — ч:мм:сс
  expect(errors).toEqual([]);
});
