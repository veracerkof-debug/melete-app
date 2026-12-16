// Отрывки Писания и заметки в сет-листе (слово автора 06.12.2026): редактор добавляет их между песнями, сцена показывает текст.
import { test, expect } from './melete.js';

const NOW = Date.now();
const songs = ['s1', 's2'].map((id, i) => ({ id, title: i ? 'Вторая песня' : 'Первая песня', key: 'G', targetBpm: 80, notes: 'G\nСлова песни\n', created: NOW + i }));
const base = (extra = {}) => ({ id: 'ev1', title: 'Служение', kind: 'concert', start: NOW, end: NOW + 3600000, allDay: false, repeat: 'none', songs: ['s1', 's2'], stage: {}, updatedAt: NOW, ...extra });
const seed = (page, ev, church = true) => page.evaluate(([ev, church]) => {
  const s = JSON.parse(localStorage.getItem('practice.v1'));
  s.events = [ev]; s.settings = { ...(s.settings || {}), church };
  localStorage.setItem('practice.v1', JSON.stringify(s));
  localStorage.setItem('melete.stage', JSON.stringify({ ev: 'ev1', i: 0, at: Date.now() }));
}, [ev, church]);

test('сцена: отрывок между песнями — читается текстом, без тональности и звука', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs });
  await seed(page, base({ songs: ['s1', 'xbtest', 's2'], items: { xbtest: { kind: 'bible', ref: 'Пс 23:1–2', text: '1 Господь — Пастырь мой; я ни в чём не буду нуждаться.\n2 Он покоит меня на злачных пажитях' } } }));
  await page.reload(); await page.waitForTimeout(1500);
  if (!(await melete.count('.stage'))) { await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /сцен|Resume|Sahna/i.test(x.textContent)); b && b.click(); }); await page.waitForTimeout(1500); }
  await expect(page.locator('.sgsong')).toHaveCount(3);
  await expect(page.locator('.sgsong.x.bible')).toHaveCount(1);
  await page.locator('.sgsong.x.bible').click(); await page.waitForTimeout(500);
  await expect(page.locator('.sgpass')).toContainText('Господь — Пастырь мой');
  await expect(page.locator('.sgpass sup')).toHaveCount(2); // номера стихов
  await expect(page.locator('.sgkeyb')).toHaveCount(0); // тональности у отрывка нет
  expect(errors).toEqual([]);
});

test('редактор: заметка и отрывок добавляются между песнями, порядок и удаление работают', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs });
  await page.evaluate((ev) => { const s = JSON.parse(localStorage.getItem('practice.v1')); s.events = [ev]; s.settings = { ...(s.settings || {}), church: true }; localStorage.setItem('practice.v1', JSON.stringify(s)); }, base());
  await page.reload(); await page.waitForTimeout(1200);
  await page.evaluate(() => import('/src/core/screens/setlists.js').then((m) => m.setlistEditor(window.__melete, 'ev1')));
  await page.waitForTimeout(600);
  await expect(page.locator('[data-slxadd="note"]')).toHaveCount(1);
  await expect(page.locator('[data-slxadd="bible"]')).toHaveCount(1); // церковный режим включён
  await page.locator('[data-slxadd="note"]').click(); await page.waitForTimeout(400);
  await page.locator('[data-slxt]').fill('Объявления');
  await page.locator('[data-slxx]').fill('Молитва за детей'); await page.locator('[data-slxx]').blur(); await page.waitForTimeout(300);
  let ev = await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).events[0]);
  expect(ev.songs).toHaveLength(3);
  const nid = ev.songs.find((x) => /^xn/.test(x));
  expect(ev.items[nid]).toMatchObject({ kind: 'note', title: 'Объявления', text: 'Молитва за детей' });
  // отрывок: книга, глава, стихи
  await page.locator('[data-slxadd="bible"]').click(); await page.waitForTimeout(500);
  // книга — чип, глава и стихи — «−/+»; в шторке сразу пример «Ин 3:16–18»
  await expect(page.locator('.slprev')).toContainText('Ин 3:16–18');
  await page.locator('[data-pbook="PSA"]').click(); await page.waitForTimeout(800);
  await expect(page.locator('.slprev')).toContainText('Пс 1');
  await page.locator('[data-pbook="JOH"]').click(); await page.waitForTimeout(800);
  await page.locator('[data-pn="ch"][data-d="1"]').click(); await page.locator('[data-pn="ch"][data-d="1"]').click(); await page.waitForTimeout(900);
  await expect(page.locator('[data-pv="ch"]')).toHaveText('3');
  for (let i = 0; i < 16; i++) await page.locator('[data-pn="v1"][data-d="1"]').click(); // с 16-го стиха
  await page.locator('[data-pn="v2"][data-d="1"]').click(); await page.waitForTimeout(300); // по 17-й
  await expect(page.locator('.slprev')).toContainText('Ин 3:16–17');
  await page.locator('[data-pok]').click(); await page.waitForTimeout(600);
  ev = await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).events[0]);
  const bid = ev.songs.find((x) => /^xb/.test(x));
  expect(ev.items[bid].ref).toBe('Ин 3:16–17');
  expect(ev.items[bid].text).toMatch(/^16 /);
  expect(ev.songs.indexOf(bid)).toBe(ev.songs.indexOf(nid) + 1); // встал после заметки, на которой стоял курсор
  expect(errors).toEqual([]);
});

test('библиотека сет-листа: заголовки по буквам и по жанрам', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const more = [['s1', 'Бог верный', 'Хвала'], ['s2', 'Агнец', 'Поклонение'], ['s3', 'Благодать', 'Хвала']].map(([id, title, genre], i) => ({ id, title, genre, key: 'G', notes: 'x', created: NOW + i }));
  await melete.open({ songs: more });
  await page.evaluate((ev) => { const s = JSON.parse(localStorage.getItem('practice.v1')); s.events = [ev]; localStorage.setItem('practice.v1', JSON.stringify(s)); }, base({ songs: [] }));
  await page.reload(); await page.waitForTimeout(1200);
  await page.evaluate(() => import('/src/core/screens/setlists.js').then((m) => m.setlistEditor(window.__melete, 'ev1')));
  await page.waitForTimeout(600);
  await page.locator('[data-slsongs]').click(); await page.waitForTimeout(500); // шторка «Песни»
  expect(await page.locator('.sllibsheet .slletter').allTextContents()).toEqual(['А', 'Б']); // Агнец / Бог верный, Благодать
  await page.locator('[data-slgrp]').click(); await page.waitForTimeout(250); // «А–Я» → «Жанры»
  expect(await page.locator('.sllibsheet .slletter').allTextContents()).toEqual(['Поклонение', 'Хвала']);
  expect(errors).toEqual([]);
});
