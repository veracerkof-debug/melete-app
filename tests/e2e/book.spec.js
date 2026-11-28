// «Учебник» — отдельный инструмент: два раздела (академическая и джазовая теория), оглавление раздела, глава со схемами,
// термин-ссылка → определение → глава; ссылка из «Теории» («Гаммы») открывает учебник; грамота: нотная строка шрифтом нот,
// ритм-сетка и метр звучат; три языка
import { test, expect, sleep } from './melete.js';

// главы и видимые части в разделах (часть без глав не показывается); «Практика и справка» — в обоих
const SCHOOL = { cards: 15, parts: 4 }, JAZZ = { cards: 20, parts: 5 };
const open = async (melete, page, sec, extra = {}) => {
  if (sec === 'book') { await melete.tools({ book: { book: extra.book || {} } }); await melete.free('F', ['book']); }
  else { await melete.tools({ theory: { sec, ...extra } }); await melete.free('F', ['theory']); }
  await page.waitForSelector('.pane .book, .pane .bklink', { timeout: 15_000 });
};

test('учебник: оглавление, глава, схемы, термины', async ({ page, melete, errors }) => {
  await melete.open();
  await open(melete, page, 'book');
  await expect(page.locator('.book .bcard')).toHaveCount(SCHOOL.cards);
  await expect(page.locator('.book .bpart')).toHaveCount(SCHOOL.parts);
  // джазовый раздел
  await page.locator('.book [data-bsec="jazz"]').click();
  await expect(page.locator('.book .bcard')).toHaveCount(JAZZ.cards);
  await expect(page.locator('.book .bpart')).toHaveCount(JAZZ.parts);
  await page.screenshot({ path: 'test-results/book-toc.png' });
  await page.locator('.book [data-bsec="school"]').click();
  await expect(page.locator('.book .bcard')).toHaveCount(SCHOOL.cards);
  // поиск термина
  await page.fill('.book [data-bq]', 'тритон');
  await expect(page.locator('.book .bfrow').first()).toBeVisible();
  await page.fill('.book [data-bq]', '');
  // глава «Аккорды» на уровне «Профи» (верхние структуры — урок профи; на среднем он свёрнут): схемы нарисованы, кнопки отвечают
  await page.locator('.book .bklvl [data-blvl="pro"]').click();
  await page.locator('.book [data-bch="chords"]').click();
  await sleep(page, 400);
  await expect(page.locator('.book .bkhead h2')).toHaveText('Аккорды');
  const labs = page.locator('.book .blab');
  expect(await labs.count()).toBeGreaterThan(3);
  for (let i = 0; i < await labs.count(); i++) expect((await labs.nth(i).innerHTML()).length, 'схема ' + i).toBeGreaterThan(100);
  const ust = page.locator('.book .blab').filter({ has: page.locator('[data-a="u:9M"]') }).first();
  await ust.locator('[data-a="u:9M"]').click();
  await expect(ust.locator('.us.on')).toHaveCount(1);
  await page.screenshot({ path: 'test-results/book-chapter.png' });
  // назад на главу «Интервалы»; термин → шторка → глава термина
  await page.locator('.book .bpn button').first().click();
  await sleep(page, 400);
  await expect(page.locator('.book .bkhead h2')).toHaveText('Интервалы');
  await page.locator('.book .bterm[data-term="guide"]').first().click();
  await expect(page.locator('.sheet .btdef')).toBeVisible();
  await page.locator('.sheet [data-go]').click();
  await sleep(page, 500);
  await expect(page.locator('.book .bkhead h2')).toHaveText('ii–V–I');
  // назад к оглавлению
  await page.locator('.book [data-btoc]').click();
  await expect(page.locator('.book .bsec.jazz')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.book .bcard')).toHaveCount(JAZZ.cards);
  void errors;
});

test('учебник: ссылка из раздела «Гаммы» ведёт в главу', async ({ page, melete, errors }) => {
  await melete.open();
  await open(melete, page, 'scales', { scMore: true }); // схема и ссылка на учебник — по кнопке «Схема» (первый экран без прокрутки)
  await page.locator('.pane .bklink').click();
  await page.waitForSelector('.book .bkhead', { timeout: 15_000 });
  await expect(page.locator('.book .bkhead h2')).toHaveText('Гаммы и лады');
  void errors;
});

test('учебник: грамота — ноты, ритм, метр', async ({ page, melete, errors }) => {
  await melete.open();
  await open(melete, page, 'book', { book: { ch: 'rhythm' } });
  await expect(page.locator('.book .bkhead h2')).toHaveText('Длительности и паузы');
  // нотные строки нарисованы шрифтом нот
  expect(await page.locator('.book .bkscore').count()).toBeGreaterThan(8);
  // ритм-сетка: клетка переключается, звучит
  const cell = page.locator('.book .rgc').nth(1);
  const was = await cell.getAttribute('aria-pressed');
  await cell.click();
  await expect(page.locator('.book .rgc').nth(1)).toHaveAttribute('aria-pressed', was === 'true' ? 'false' : 'true');
  await page.locator('.book .blab .bkplay').last().click();
  // метр: смена размера и звук
  await page.locator('.book .bpn button').last().click();
  await sleep(page, 400);
  await expect(page.locator('.book .bkhead h2')).toHaveText('Метр, размер, такт');
  await page.locator('.book select[data-sel="m"]').selectOption('6/8');
  await expect(page.locator('.book .mbt')).toHaveCount(6);
  await page.locator('.book .blab').filter({ has: page.locator('.mbt') }).locator('.bkplay').click();
  await sleep(page, 600);
  await page.screenshot({ path: 'test-results/book-meter.png' });
  void errors;
});

for (const [lang, title] of [['en', 'Intervals'], ['uz', 'Intervallar']]) {
  test('учебник: язык ' + lang, async ({ page, melete, errors }) => {
    await melete.open({ settings: { lang } });
    await open(melete, page, 'book', { book: { ch: 'iv' } });
    await expect(page.locator('.book .bkhead h2')).toHaveText(title);
    expect(await page.locator('.book .bktext').innerText()).not.toMatch(/[А-Яа-яЁё]/);
    // глава грамоты на этом языке — тоже без кириллицы
    await open(melete, page, 'book', { book: { ch: 'sound' } });
    expect(await page.locator('.book .bktext').innerText()).not.toMatch(/[А-Яа-яЁё]/);
    void errors;
  });
}

test('учебник: игра и тема — клаве, проверка расположения, детектив листа', async ({ page, melete, errors }) => {
  await melete.open();
  await open(melete, page, 'book', { book: { ch: 'latin', lvl: 'pro' } });
  await expect(page.locator('.book .bkhead h2')).toHaveText('Латина: клаве');
  await page.locator('.book [data-seg="mode"] [data-v="m"]').click();
  const cell = page.locator('.book .clrow button.rgc').nth(1);
  const was = await cell.getAttribute('aria-pressed');
  await cell.click();
  await expect(page.locator('.book .clrow button.rgc').nth(1)).toHaveAttribute('aria-pressed', was === 'true' ? 'false' : 'true');
  await expect(page.locator('.book .clres')).toHaveCount(2);
  await page.locator('.book .blab .bkplay').first().click();
  // аранжировка: звуки кладутся касанием клавиш, правила проверяются
  await open(melete, page, 'book', { book: { ch: 'arr', lvl: 'pro' } });
  const vc = page.locator('.book .blab').filter({ has: page.locator('.vkl') });
  await vc.locator('[data-a="clr"]').click();
  await expect(vc.locator('.vk')).toHaveCount(0);
  await vc.locator('[data-midi="52"]').click();
  await vc.locator('[data-midi="58"]').click();
  expect(await vc.locator('.vk').count()).toBeGreaterThan(3);
  // тема: ответ в детективе листа
  await open(melete, page, 'book', { book: { ch: 'tune', lvl: 'pro' } });
  await page.locator('.book [data-a="a:0:e"]').click();
  await expect(page.locator('.book .dtc.ok')).toHaveCount(1);
  void errors;
});

test('учебник: уроки — начальный путь, инструмент, упражнения, «урок пройден»', async ({ page, melete, errors }) => {
  await melete.open();
  await open(melete, page, 'book');
  await page.locator('.book [data-bpath="start"]').click();
  await expect(page.locator('.book .bplist li')).toHaveCount(20);
  // первый урок пути — глава «Игра на инструменте», урок 1
  await page.locator('.book .bpgo').click();
  await expect(page.locator('.book .bkhead h2')).toHaveText('Игра на инструменте');
  await expect(page.locator('.book .bkles')).toHaveCount(6);
  const ex = page.locator('.book .bkles').first().locator('.bklex');
  await ex.locator('[data-li="p"]').click(); // инструмент по умолчанию — из профиля (гитара); пианино
  await expect(page.locator('.book .bkles').first().locator('.bklex .xn')).toHaveCount(5); // пианино: до–соль
  await page.locator('.book .bkles').first().locator('[data-li="g"]').click();
  await expect(page.locator('.book .bkles').first().locator('.bklex .xn')).toHaveCount(6); // гитара: открытые струны
  await page.locator('.book .bkles').first().locator('[data-ldone]').click();
  await expect(page.locator('.book .bklnav button.ok')).toHaveCount(1);
  // ход пути в оглавлении
  await page.locator('.book [data-btoc]').click();
  await expect(page.locator('.book .bpath.start small')).toContainText('1');
  // урок ритма: схема касаний рисуется
  await open(melete, page, 'book', { book: { ch: 'rhythm', sec: 'school' } });
  await expect(page.locator('.book .bkles')).toHaveCount(4);
  await expect(page.locator('.book .bkles').first().locator('[data-lab="xtap"] .bkscore')).toHaveCount(1);
  void errors;
});

test('учебник: вид «Уроки» по умолчанию, «Учебник» — сплошной текст главы', async ({ page, melete, errors }) => {
  await melete.open();
  await open(melete, page, 'book');
  await expect(page.locator('.book .bkmode [data-bmode="les"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.book .bpath').first()).toBeVisible();
  // «Учебник»: без путей; глава — без уроков и упражнений, схемы на месте
  await page.locator('.book .bkmode [data-bmode="book"]').click();
  await expect(page.locator('.book .bpath')).toHaveCount(0);
  await page.locator('.book [data-bch="rhythm"]').click();
  await expect(page.locator('.book .bkhead h2')).toHaveText('Длительности и паузы');
  await expect(page.locator('.book .bkles')).toHaveCount(0);
  await expect(page.locator('.book .bklex')).toHaveCount(0);
  expect(await page.locator('.book .blab').count()).toBeGreaterThan(1);
  // в главе — обратно в «Уроки»
  await page.locator('.book .bkmode [data-bmode="les"]').click();
  await expect(page.locator('.book .bkles')).toHaveCount(4);
  void errors;
});

test('учебник: уровни — новичку «Первые шаги», уроки выше уровня свёрнуты', async ({ page, melete, errors }) => {
  await melete.open({ settings: { profile: { name: 'A', instruments: ['piano'], level: 'beginner', priorHours: 0, createdAt: 1760000000000 } } });
  await melete.openTool('book'); // новичок: занятие без окон, учебник — плиткой на вкладке «Инструменты»
  await page.waitForSelector('.book', { timeout: 15_000 });
  await page.locator('.book [data-bfull="1"]').click(); // у новичка сначала список уроков (Н8); весь учебник — кнопкой
  await expect(page.locator('.book .bklvl [data-blvl="beginner"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.book .bsecs')).toHaveCount(0);
  await expect(page.locator('.book .bcard')).toHaveCount(66);
  await page.locator('.book [data-bpath="first"]').click();
  await page.locator('.book .bpgo').click();
  await expect(page.locator('.book .bkhead h2')).toHaveText('Музыка из звуков');
  await expect(page.locator('.book .bkhelp')).toHaveCount(2);
  // средний: оба раздела; джазовые уроки свёрнуты, открываются по кнопке
  await page.locator('.book [data-btoc]').click();
  await page.locator('.book .bklvl [data-blvl="amateur"]').click();
  await expect(page.locator('.book .bsecs .bsec')).toHaveCount(2);
  // дальше — главы с заданным уровнем; занятие новичка (Н9) без окон, поэтому открываем как любитель
  await melete.open({ settings: { profile: { name: 'A', instruments: ['piano'], level: 'amateur', priorHours: 0, createdAt: 1760000000000 } } });
  await open(melete, page, 'book', { book: { ch: 'iivi', lvl: 'amateur' } });
  await expect(page.locator('.book .bkles.locked')).toHaveCount(3);
  await page.locator('.book [data-lopen]').first().click();
  await expect(page.locator('.book .bkles.locked')).toHaveCount(2);
  // текст главы по уровню: среднему — простая версия, продвинутому — полная
  await open(melete, page, 'book', { book: { ch: 'iv', lvl: 'amateur', mode: 'book' } });
  await expect(page.locator('.book .bktext h3', { hasText: 'Одинаковый звук — разные имена' })).toHaveCount(1);
  await open(melete, page, 'book', { book: { ch: 'iv', lvl: 'advanced', mode: 'book' } });
  await expect(page.locator('.book .bktext h3', { hasText: 'Одинаковый звук — разные имена' })).toHaveCount(0);
  void errors;
});


// Хроматический круг и «ритм становится нотой» (05.11.2026): аккорд собирается касанием нот, круг называет его;
// пульсы 4:5:6 — ползунок ведёт от ударов к тону (подпись в Гц и нотах)
test('учебник: аккорд на круге и ритм → нота', async ({ page, melete, errors }) => {
  await melete.open();
  await open(melete, page, 'book', { book: { ch: 'chords' } });
  const cr = page.locator('.blab[data-lab="chroma"]');
  await cr.scrollIntoViewIfNeeded();
  await expect(cr.locator('.crform')).toContainText('4 + 3');
  await cr.locator('[data-cpc="11"]').click();
  await expect(cr.locator('.crform')).toContainText('4 + 3 + 4');
  await open(melete, page, 'book', { book: { ch: 'sound' } });
  const pu = page.locator('.blab[data-lab="pulse"]');
  await pu.scrollIntoViewIfNeeded();
  await pu.locator('[data-a="go"]').click();
  await expect(pu.locator('.pu-rate')).toContainText('ударов');
  await pu.locator('[data-pu]').fill('0.8');
  await expect(pu.locator('.pu-rate')).toContainText('Гц');
  await pu.locator('[data-a="stop"]').click();
  expect(errors).toEqual([]);
});
