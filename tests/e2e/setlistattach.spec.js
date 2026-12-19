// Вложения к песне в сет-листе (слово автора 14.12.2026): места Писания и заметки прикрепляются к песне этого сет-листа,
// видны значком-скрепкой в редакторе и полоской над текстом на сцене; открываются шторкой «Вложения».
import { test, expect } from './melete.js';

const NOW = Date.now();
const songs = ['s1', 's2'].map((id, i) => ({ id, title: i ? 'Вторая песня' : 'Первая песня', key: 'G', targetBpm: 80, notes: 'G\nСлова песни\n', created: NOW + i }));
const base = (extra = {}) => ({ id: 'ev1', title: 'Служение', kind: 'concert', start: NOW, end: NOW + 3600000, allDay: false, repeat: 'none', songs: ['s1', 's2'], stage: {}, updatedAt: NOW, ...extra });
const evNow = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).events.find((e) => e.id === 'ev1'));

test('редактор: прикрепить заметку и место Писания к песне — скрепка с числом, состав не меняется', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs });
  await page.evaluate((ev) => { const s = JSON.parse(localStorage.getItem('practice.v1')); s.events = [ev]; s.settings = { ...(s.settings || {}), church: true }; localStorage.setItem('practice.v1', JSON.stringify(s)); }, base());
  await page.reload(); await page.waitForTimeout(1200);
  await page.evaluate(() => import('/src/core/screens/setlists.js').then((m) => m.setlistEditor(window.__melete, 'ev1')));
  await page.waitForTimeout(600);
  await expect(page.locator('.slattb')).toHaveCount(0); // вложений ещё нет
  // касание песни — её шторка; там «Прикрепить…»
  await page.locator('.slrow.song .slmn[data-slopen="s1"]').click(); await page.waitForTimeout(500);
  await expect(page.locator('[data-slsatt]')).toHaveCount(1);
  await page.locator('[data-slsatt]').click(); await page.waitForTimeout(500);
  await expect(page.locator('.slattsheet [data-attempty]')).toHaveCount(1);
  await expect(page.locator('.slattsheet [data-attadd="bible"]')).toHaveCount(1); // церковный режим включён
  // заметка
  await page.locator('.slattsheet [data-attadd="note"]').click(); await page.waitForTimeout(400);
  await page.locator('.slattsheet [data-attt]').fill('Перед припевом');
  await page.locator('.slattsheet [data-attx]').fill('Только клавиши'); await page.locator('.slattsheet [data-attx]').blur(); await page.waitForTimeout(300);
  let ev = await evNow(page);
  expect(ev.songs).toEqual(['s1', 's2']); // вложение — не пункт сет-листа
  expect(ev.stage.s1.att).toHaveLength(1);
  expect(ev.stage.s1.att[0]).toMatchObject({ kind: 'note', title: 'Перед припевом', text: 'Только клавиши' });
  // место Писания: та же шторка выбора, что у пункта «Отрывок»
  await page.locator('.slattsheet [data-attadd="bible"]').click(); await page.waitForTimeout(800);
  await expect(page.locator('.slprev')).toContainText('Ин 3:16–18');
  await expect(page.locator('[data-pok]')).toBeEnabled();
  await page.locator('[data-pok]').click(); await page.waitForTimeout(600);
  ev = await evNow(page);
  expect(ev.stage.s1.att.map((a) => a.kind)).toEqual(['note', 'bible']);
  expect(ev.stage.s1.att[1].ref).toBe('Ин 3:16–18');
  expect(ev.stage.s1.att[1].text).toMatch(/^16 /);
  await expect(page.locator('.slattsheet .slattc')).toHaveCount(2);
  await expect(page.locator('.slattsheet .slattp sup')).toHaveCount(3); // стихи 16–18 с номерами
  await page.locator('.slattsheet button.fill[data-close]').click(); await page.waitForTimeout(500);
  await expect(page.locator('[data-slsatt]')).toContainText('2'); // в шторке песни — «Вложения · 2»
  await page.locator('.slsheet button.fill[data-close]').last().click(); await page.waitForTimeout(500);
  // в строке песни — скрепка с числом; касание по ней открывает вложения
  await expect(page.locator('.slattb[data-slatt="s1"]')).toHaveText('2');
  await expect(page.locator('.slattb[data-slatt="s2"]')).toHaveCount(0);
  await page.locator('.slattb[data-slatt="s1"]').click(); await page.waitForTimeout(500);
  await expect(page.locator('.slattsheet .slattc')).toHaveCount(2);
  // открепить заметку
  await page.locator('.slattsheet .slattc.note [data-attrm]').click(); await page.waitForTimeout(400);
  ev = await evNow(page);
  expect(ev.stage.s1.att.map((a) => a.kind)).toEqual(['bible']);
  await page.locator('.slattsheet button.fill[data-close]').click(); await page.waitForTimeout(500);
  await expect(page.locator('.slattb[data-slatt="s1"]')).toHaveText('1');
  expect(errors).toEqual([]);
});

test('сцена: у текущей песни — полоска вложений, касание открывает шторку с текстом места', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs });
  const ev = base({ stage: { s1: { att: [{ id: 'a1', kind: 'bible', ref: 'Пс 23:1–2', text: '1 Господь — Пастырь мой; я ни в чём не буду нуждаться.\n2 Он покоит меня на злачных пажитях' }, { id: 'a2', kind: 'note', title: '', text: 'Тише перед припевом' }] } } });
  await page.evaluate((ev) => {
    const s = JSON.parse(localStorage.getItem('practice.v1'));
    s.events = [ev]; s.settings = { ...(s.settings || {}), church: true };
    localStorage.setItem('practice.v1', JSON.stringify(s));
    localStorage.setItem('melete.stage', JSON.stringify({ ev: 'ev1', i: 0, at: Date.now() }));
  }, ev);
  await page.reload(); await page.waitForTimeout(1500);
  if (!(await melete.count('.stage'))) { await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /сцен|Resume|Sahna/i.test(x.textContent)); b && b.click(); }); await page.waitForTimeout(1500); }
  await expect(page.locator('.sgsong')).toHaveCount(2); // вложения — не отдельные пункты
  await expect(page.locator('.sgatt')).toHaveCount(1);
  await expect(page.locator('.sgatt')).toContainText('Пс 23:1–2 · Тише перед припевом');
  await expect(page.locator('.sgsong.cur')).toContainText('📎2');
  await page.locator('.sgatt').click(); await page.waitForTimeout(500);
  await expect(page.locator('.slattsheet .slattp')).toContainText('Господь — Пастырь мой');
  await expect(page.locator('.slattsheet .slattp sup')).toHaveCount(2);
  await expect(page.locator('.slattsheet [data-attx]')).toHaveValue('Тише перед припевом');
  await page.locator('.slattsheet button.fill[data-close]').click(); await page.waitForTimeout(500);
  await expect(page.locator('.stage')).toHaveCount(1); // сцена осталась
  // у второй песни вложений нет — полоски нет
  await page.locator('.sgsong').nth(1).click(); await page.waitForTimeout(600);
  await expect(page.locator('.sgatt')).toHaveCount(0);
  expect(errors).toEqual([]);
});
