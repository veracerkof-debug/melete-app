// Главная и нижние полосы по разбору экранов (14.12.2026): «⋯» в шапке вместо трёх кружков, карточка недели — одна цель
// (экран «Неделя»), событие дня строкой, строка песни без ▶, нижняя панель не уходит в правку по удержанию, подсказка о веере
import { test, expect } from './melete.js';

const songs = [{ id: 's1', title: 'Голубка', key: 'Am', createdAt: 1 }, { id: 's2', title: 'Великий Бог', key: 'G', createdAt: 2 }];

test('главная: «⋯» в шапке, неделя одной целью, событие дня строкой, строка песни без ▶', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs });
  await page.evaluate(() => { const S = window.__melete.store; S.addSession({ id: 'x1', type: 'song', songId: 's1', start: Date.now() - 3600000, end: Date.now() - 1800000, dur: 1800, bpm: 90, mode: 'normal' }); });
  await page.evaluate(() => { const t = Date.now() + 60000; (window.__melete.store.state.events ||= []).push({ id: 'e1', title: 'Репетиция группы', kind: 'rehearsal', start: t, end: t + 3600000, allDay: false, repeat: 'none', days: null, until: null, songs: ['s1'], place: '', note: '', color: null, skip: [], done: [], remind: null }); });
  await melete.tab('library'); await melete.tab('home'); await page.waitForTimeout(500);
  // шапка: «⋯» вместо карандаша и таймера; меню — «Правка экрана» и «Помодоро»
  await expect(page.locator('#main .topbar [data-act="homemore"]')).toHaveCount(1);
  await expect(page.locator('#main .topbar .hedit, #main .topbar [data-act="pomo"]')).toHaveCount(0);
  await melete.click('[data-act="homemore"]'); await page.waitForTimeout(300);
  await expect(page.locator('.hmenu button', { hasText: 'Правка экрана' })).toHaveCount(1);
  await expect(page.locator('.hmenu button', { hasText: 'Помодоро' })).toHaveCount(1);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await expect(page.locator('.hmenu')).toHaveCount(0);
  // карточка недели: одна кнопка, внутренние — вне фокуса; касание — экран «Неделя»
  await expect(page.locator('.hweek1 [data-act="week"]')).toHaveCount(1);
  expect(await page.evaluate(() => [...document.querySelectorAll('.hweek1 button:not([data-act="week"])')].every((b) => b.tabIndex === -1))).toBe(true);
  await melete.click('[data-act="week"]'); await page.waitForTimeout(500);
  await expect(page.locator('.sheet [data-wk="goal"]')).toHaveCount(1);
  await expect(page.locator('.sheet [data-wk="stats"]')).toHaveCount(1);
  await expect(page.locator('.sheet [data-wk="cal"]')).toContainText('Репетиция группы');
  await melete.click('.sheet [data-wk="cal"]'); await page.waitForTimeout(700);
  await expect(page.locator('.calhd')).toBeVisible();
  await melete.tab('home'); await page.waitForTimeout(500);
  // событие сегодня — строка под неделей, она же вход в календарь
  await expect(page.locator('.htodayev')).toContainText('Репетиция группы');
  await melete.click('.htodayev'); await page.waitForTimeout(700);
  await expect(page.locator('.calhd')).toBeVisible();
  await melete.tab('home'); await page.waitForTimeout(500);
  // строка песни — одна цель, без ▶; удержание — то же меню, что в «Песнях» (с 14.12.2026 и на телефоне — меню, не форма; 20.12.2026)
  await expect(page.locator('.hsl .hsrp')).toHaveCount(0);
  await expect(page.locator('.hsl button[data-song]')).toHaveCount(2);
  await melete.hold('.hsl button[data-song="s1"]', 700); await page.waitForTimeout(600);
  await expect(page.locator('.hmenu')).toHaveCount(1);
  await expect(page.locator('.hmenu button', { hasText: 'Изменить' })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('нижняя панель: удержание вкладки не включает правку; подсказка о веере на третьем заходе', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.hold('.tabbar .tab[data-tab="library"]', 800); await page.waitForTimeout(300);
  await expect(page.locator('html')).not.toHaveClass(/arrange/);
  await expect(page.locator('.tabbar .arrb')).toHaveCount(0);
  for (let i = 0; i < 3; i++) { await melete.tab('tools'); await page.waitForTimeout(300); if (i < 2) { await melete.tab('home'); await page.waitForTimeout(300); } }
  await expect(page.locator('.toast')).toContainText('вверх');
  expect(await page.evaluate(() => window.__melete.store.state.settings.fanHinted)).toBe(true);
  expect(errors).toEqual([]);
});
