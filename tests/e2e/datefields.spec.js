// Системные поля даты и времени заменены своей шторкой (слово автора 13.12.2026): форма события календаря, расписание,
// перерыв, напоминания (время и «в точное время»), норма чтения. Пока работает хоть одно <input type="date|time|datetime-local">,
// на Android всплывает системное окно, которое автору не нравится. Логика — tests/datepick.test.js.
import { test, expect } from './melete.js';

const NATIVE = 'input[type="date"], input[type="time"], input[type="datetime-local"], input[type="month"]';
// выбрать плашку: нажать, нажатием набрать значение, закрыть шторку
const pick = async (page, sel, fn) => {
  await page.click(sel); await page.waitForTimeout(350);
  await expect(page.locator('.dpsheet')).toBeVisible();
  await expect(page.locator('.dpsheet input')).toHaveCount(0);
  await fn(page.locator('.dpsheet'));
  await page.click('.dpsheet [data-close]'); await page.waitForTimeout(450);
};

test('календарь: форма события — дата, время, конец, повтор «до» своей шторкой', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({});
  await page.evaluate(() => import('/src/core/screens/calendar.js').then((m) => m.eventForm(window.__melete, null, { day: Date.now() })));
  await page.waitForTimeout(600);
  await expect(page.locator('.sheet ' + NATIVE)).toHaveCount(0);
  for (const n of ['startd', 'startt', 'endd', 'endt']) await expect(page.locator('.sheet [name="' + n + '"]')).toHaveCount(1);
  const val = (n) => page.locator('.sheet [name="' + n + '"]').getAttribute('value');
  // начало: время 19:00 — конец едет следом (длительность сохраняется)
  const dur0 = (await val('endt')).split(':')[0] - (await val('startt')).split(':')[0];
  await pick(page, '.sheet [name="startt"]', async (s) => { await s.locator('[data-dph="1140"]').click(); });
  expect(await val('startt')).toBe('19:00');
  await expect(page.locator('.sheet [name="startt"]')).toHaveText('19:00');
  expect((await val('endt')).split(':')[0] - 19 === dur0 || (await val('endd')) !== (await val('startd'))).toBe(true);
  // дата начала: быстрая «ближайшая среда» — подпись и значение сменились
  const d0 = await val('startd');
  await pick(page, '.sheet [name="startd"]', async (s) => { await s.locator('[data-dpq="1"]').click(); });
  expect(await val('startd')).not.toBe(d0);
  expect(await val('startd')).toMatch(/^\d{4}-\d\d-\d\d$/);
  // повтор — «до»: дата из сетки месяца
  await page.click('.sheet [data-seg="crep"] [data-v="weekly"]'); await page.waitForTimeout(300);
  await expect(page.locator('.sheet [name="until"]')).toHaveText('—');
  await pick(page, '.sheet [name="until"]', async (s) => { await s.locator('[data-dpd="28"]').click(); });
  expect(await val('until')).toMatch(/-28$/);
  await expect(page.locator('.sheet [data-cuntil]')).toHaveCount(1);
  // сохранить: в событии те же метки времени, что давали системные поля
  const startd = await val('startd');
  await page.click('.sheet #evf .link.b.r'); await page.waitForTimeout(500);
  const ev = await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).events.at(-1));
  const d = new Date(ev.start), p2 = (n) => String(n).padStart(2, '0');
  expect(d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate())).toBe(startd);
  expect([d.getHours(), d.getMinutes()]).toEqual([19, 0]);
  expect(ev.end).toBeGreaterThan(ev.start);
  expect(new Date(ev.until).getDate()).toBe(28);
  expect(errors).toEqual([]);
});

test('расписание: время занятия «с — по» и перерыв «с — по» своей шторкой', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { remind: { mode: 'classic', time: '19:00', leads: [60, 5] }, days: [true, true, true, true, true, false, false], goalMin: 300 } });
  await melete.click('[data-act="panel"]'); await page.waitForTimeout(600);
  await melete.click('#panelLayer [data-pp="week"]'); await page.waitForTimeout(700);
  await page.click('[data-pl="next"]'); await page.waitForTimeout(400);
  await page.locator('.pstrip .pday').first().click(); await page.waitForTimeout(400);
  // касание пустого места в 8 утра — новое занятие 08:00–09:00
  const grid = page.locator('.pgrid');
  await page.locator('.pscroll').evaluate((el) => { el.scrollTop = 7 * 52; }); await page.waitForTimeout(200);
  const g2 = await grid.boundingBox();
  await page.mouse.click(g2.x + 80, g2.y + 8.25 * 52); await page.waitForTimeout(600);
  await expect(page.locator('.sheet ' + NATIVE)).toHaveCount(0);
  await expect(page.locator('.sheet [data-pfrom]')).toHaveText('08:00');
  await expect(page.locator('.sheet [data-pto]')).toHaveText('09:00');
  await pick(page, '.sheet [data-pfrom]', async (s) => { await s.locator('[data-dph="1080"]').click(); }); // 18:00
  await pick(page, '.sheet [data-pto]', async (s) => { await s.locator('[data-dph="1140"]').click(); await s.locator('[data-dpt="1"]').click(); }); // 19:15
  await expect(page.locator('.sheet [data-pfrom]')).toHaveText('18:00');
  await expect(page.locator('.sheet [data-pto]')).toHaveText('19:15');
  await page.click('.sheet [data-psave]'); await page.waitForTimeout(600);
  expect((await melete.settings()).plan.slots.some((s) => s.from === '18:00' && s.to === '19:15')).toBe(true);
  // перерыв: даты «с» и «по»
  await page.click('[data-pl="addoff"]'); await page.waitForTimeout(400);
  await expect(page.locator('.sheet ' + NATIVE)).toHaveCount(0);
  await pick(page, '.sheet [data-oto]', async (s) => { await s.locator('[data-dpq="2"]').click(); });
  await page.fill('.sheet [data-ot]', 'Гастроли');
  await page.click('.sheet [data-osave]'); await page.waitForTimeout(500);
  const off = (await melete.settings()).plan.off;
  expect(off.length).toBe(1);
  expect(off[0].to).toMatch(/^\d{4}-\d\d-\d\d$/);
  expect(off[0].to >= off[0].from).toBe(true);
  expect(errors).toEqual([]);
});

test('напоминания: время и «в точное время» своей шторкой, шаг 5 минут', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { remind: { mode: 'custom', time: '19:00', custom: [{ at: '08:30', tone: 'soft' }] } } });
  await melete.click('[data-act="panel"]'); await page.waitForTimeout(600);
  await melete.click('#panelLayer [data-pp="notif"]'); await page.waitForTimeout(600);
  await expect(page.locator('#panelLayer ' + NATIVE)).toHaveCount(0);
  const at = page.locator('#panelLayer [data-mlat="0"]');
  await expect(at).toHaveText('08:30');
  await pick(page, '#panelLayer [data-mlat="0"]', async (s) => { await s.locator('[data-dpt="1"]').click(); }); // +5 минут
  await expect(page.locator('#panelLayer [data-mlat="0"]')).toHaveText('08:35');
  expect((await melete.settings()).remind.custom[0].at).toBe('08:35');
  expect(errors).toEqual([]);
});

test('плашки: пустое и неверное значение не ломают шторку, ошибка — в журнал', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({});
  await page.evaluate(async () => {
    const m = await import('/src/ui/datepick.js');
    document.body.insertAdjacentHTML('beforeend', '<div id="dpt" style="position:fixed;top:0;left:0;z-index:5">' + m.pickField('date', { name: 'bad', value: '2026-02-31', aria: 'Дата' }) + m.pickField('time', { name: 'empty', value: '', aria: 'Время' }) + '</div>');
  });
  await expect(page.locator('#dpt [name="empty"]')).toHaveText('—');
  await page.click('#dpt [name="bad"]'); await page.waitForTimeout(350);
  await expect(page.locator('.dpsheet')).toBeVisible();
  await page.click('.dpsheet [data-close]'); await page.waitForTimeout(400);
  await expect(page.locator('#dpt [name="bad"]')).toHaveAttribute('value', '2026-02-31'); // без правки значение не трогаем
  const log = await page.evaluate(async () => (await import('/src/core/log.js')).logText());
  expect(log).toContain('[datepick]');
  expect(errors).toEqual([]);
});
