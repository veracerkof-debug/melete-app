// Мелочи вида (13.12.2026, по снимкам с телефона): название «Μελέτη» и кнопки справа не налезают друг на друга; таблетки категорий
// песен одного образца; длинные названия песен — с многоточием и отступом от значка справа
import { test, expect } from './melete.js';

for (const w of [320, 360, 390, 412]) {
  test('главная: название и кнопки справа не пересекаются — ' + w, async ({ page, melete, errors }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await melete.open();
    // кнопок справа может быть больше (чат с нейросетью): добавим ещё одну такую же и проверим худший случай
    await page.evaluate(() => { const r = document.querySelector('.topbar .tbr'); r.appendChild(r.lastElementChild.cloneNode(true)); });
    const g = await page.evaluate(() => { const b = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, r: r.right }; }; return { av: b('.topbar .avatar'), tx: b('.topbar .logo span'), tbr: b('.topbar .tbr') }; });
    expect(g.tx.l, 'название правее профиля').toBeGreaterThanOrEqual(g.av.r + 4);
    expect(g.tx.r, 'название левее кнопок справа').toBeLessThanOrEqual(g.tbr.l - 6);
    expect(errors).toEqual([]);
  });
}

test('песни: чипы тегов одного образца, длинные названия — с многоточием', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const lib = { cats: [], genres: [], tags: [{ id: 'c1', name: 'Церковь', color: '#567198', text: '' }, { id: 'c2', name: 'Работа', color: '#9C7242', text: '' }] };
  const long = 'ИИСУС КАМЕНЬ МОЙ / ISO HAYOT TOSHIM — очень длинное название песни для проверки';
  const mk = (id, title, tag) => ({ id, title, tags: tag ? [tag] : [], created: Date.now(), createdAt: Date.now() });
  await melete.open({ settings: { lib }, songs: [mk('a', long, 'c1'), mk('b', 'Бета', 'c2'), mk('c', 'Гамма', null)] });
  await page.evaluate(() => { const b = [...document.querySelectorAll('[data-tab="library"], [data-go="library"]')][0]; b && b.click(); });
  await page.waitForTimeout(700);
  const pills = await page.evaluate(() => [...document.querySelectorAll('.slchips .slchip')].map((p) => { const c = getComputedStyle(p); return { on: p.classList.contains('on'), r: c.borderTopLeftRadius, sh: c.boxShadow, bd: c.borderTopWidth, h: Math.round(p.getBoundingClientRect().height), bg: c.backgroundColor }; }));
  expect(pills.length).toBe(4); // «Все», Церковь, Работа, «Без тега»; «Сет-листы» — сегмент над поиском с 14.12.2026, не чип (20.12.2026)
  expect(new Set(pills.map((p) => p.r)).size, 'одно скругление').toBe(1);
  expect(new Set(pills.map((p) => p.h)).size, 'одна высота').toBe(1);
  const off = pills.filter((p) => !p.on);
  expect(off.map((p) => p.sh + '/' + p.bd), 'невыбранные без рамок').toEqual(off.map(() => 'none/0px'));
  expect(new Set(off.map((p) => p.bg)).size, 'невыбранные одинаковые').toBe(1);
  expect(pills.find((p) => p.on).bg, 'выбранная — заливкой').not.toBe(off[0].bg);
  await page.screenshot({ path: process.env.VF_SHOT || 'test-results/viewfixes.png' });
  const t = await page.evaluate(() => { const e = [...document.querySelectorAll('button.stile3 .ttl')].find((x) => x.textContent.includes('ИИСУС')), v = e.closest('button').querySelector('.val').getBoundingClientRect(), r = e.getBoundingClientRect(); return { cs: getComputedStyle(e).textOverflow, clip: e.scrollWidth > e.clientWidth, gap: v.left - r.right }; });
  expect(t.cs).toBe('ellipsis'); expect(t.clip, 'длинное сокращается').toBe(true); expect(t.gap, 'отступ от значка').toBeGreaterThanOrEqual(8);
  expect(errors).toEqual([]);
});
