// «Блокнот»: ссылки [[…]] (выбор, новая страница из ссылки, набранная руками, сет-лист), обратные ссылки, переименование и экран «Связи» (граф)
import { test, expect } from './melete.js';

const NOW = Date.now();
const pg = (id, title, text, ago, extra = {}) => ({ id, title, blocks: [{ id: id + 'b', t: 'p', text }], createdAt: NOW - ago, updatedAt: NOW - ago, ...extra });
const nbPages = (page) => page.evaluate(() => window.__melete.store.state.settings.notebook.pages);
// сет-лист — событие календаря с песнями (как у сцены и метронома)
const addSetlist = (page, title, songs) => page.evaluate(async ({ title, songs }) => {
  const m = await import('/src/core/metrosets.js');
  const S = m.createSetlists(window.__melete.store);
  const id = S.create(title); S.add(id, songs);
  return id;
}, { title, songs });

test('блокнот: ссылки [[…]], новая страница из ссылки, сет-лист, обратные ссылки, переименование', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({
    songs: [{ id: 's1', title: 'Круг', notes: 'Am F C G', targetBpm: 90 }],
    settings: { notebook: { pages: [pg('a', 'Репетиция', 'план', 3000), pg('b', 'Идеи', 'см. [[p:a|Репетиция]] перед пятницей', 2000)] } },
  });
  const setId = await addSetlist(page, 'Пасха', ['s1']);
  await melete.openTool('notebook');
  await page.click('.nb .nbc[data-open="a"]'); await page.waitForTimeout(300);
  // «Упоминается в» — внизу страницы, с отрывком текста ссылающейся
  await expect(page.locator('.nbtail [data-backs] .nbc[data-open="b"]')).toContainText('Идеи');
  await expect(page.locator('.nbtail [data-backs] .nbc[data-open="b"]')).toContainText('см. Репетиция перед пятницей');
  // набор «[[» — выбор из списка: страницы, песни, сет-листы; по набранному названию — «Новая страница»
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  await expect(page.locator('.nbt')).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.type(' [['); await page.waitForTimeout(500);
  await expect(page.locator('.sheet .nbc[data-k="l"][data-pick="' + setId + '"]')).toContainText('Пасха');
  await expect(page.locator('.sheet .nbc[data-k="s"][data-pick="s1"]')).toBeVisible();
  await page.fill('.sheet [data-q]', 'Новая мысль'); await page.waitForTimeout(200);
  await page.click('.sheet .nbnew'); await page.waitForTimeout(500);
  await expect(page.locator('.nbt')).toHaveValue('план [[Новая мысль]] ');
  // набранные руками [[Название]] привязываются к странице и сет-листу; неизвестное остаётся текстом-чипом «создать»
  await page.locator('.nbt').fill('план [[Новая мысль]] и [[идеи]], [[Пасха]], [[Никто]]'); await page.waitForTimeout(200);
  await page.click('[data-bar="kb"]'); await page.waitForTimeout(400); // «скрыть клавиатуру» — блок показывается разобранным
  let a = (await nbPages(page)).find((p) => p.id === 'a');
  const fresh = (await nbPages(page)).find((p) => p.title === 'Новая мысль');
  expect(fresh).toBeTruthy();
  expect(a.blocks[0].text).toBe('план [[p:' + fresh.id + '|Новая мысль]] и [[p:b|Идеи]], [[l:' + setId + '|Пасха]], [[Никто]]');
  await expect(page.locator('.nbchip[data-page="b"]')).toContainText('Идеи');
  await expect(page.locator('.nbchip[data-set="' + setId + '"]')).toContainText('Пасха');
  await expect(page.locator('.nbchip.wiki[data-wiki="Никто"]')).toBeVisible();
  // переименование: ссылка по id показывает новое название, подпись в тексте обновляется
  await page.click('.nbchip[data-page="b"]'); await page.waitForTimeout(400);
  await expect(page.locator('.nbtitle')).toHaveValue('Идеи');
  await expect(page.locator('.nbtail [data-backs] .nbc[data-open="a"]')).toContainText('Репетиция');
  await page.fill('.nbtitle', 'Идеи и наброски'); await page.waitForTimeout(100);
  await page.click('[data-x="back"]'); await page.waitForTimeout(400);
  await expect(page.locator('.nbtitle')).toHaveValue('Репетиция');
  await expect(page.locator('.nbchip[data-page="b"]')).toContainText('Идеи и наброски');
  a = (await nbPages(page)).find((p) => p.id === 'a');
  expect(a.blocks[0].text).toContain('[[p:b|Идеи и наброски]]');
  // касание чипа «создать» — новая страница с этим названием, ссылка привязывается к ней
  await page.click('.nbchip.wiki[data-wiki="Никто"]'); await page.waitForTimeout(400);
  await expect(page.locator('.nbtitle')).toHaveValue('Никто');
  await expect(page.locator('.nbtail [data-backs] .nbc[data-open="a"]')).toBeVisible();
  const nobody = (await nbPages(page)).find((p) => p.title === 'Никто');
  a = (await nbPages(page)).find((p) => p.id === 'a');
  expect(a.blocks[0].text).toContain('[[p:' + nobody.id + '|Никто]]');
  expect(errors).toEqual([]);
});

test('блокнот: экран «Связи» — узлы, фильтры, касание узла, «Показать на графе»', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({
    songs: [{ id: 's1', title: 'Круг', targetBpm: 90 }],
    settings: { notebook: { pages: [
      pg('r', 'Группа', 'наша группа', 5000),
      pg('a', 'Репетиция', 'играем [[s:s1|Круг]], смотри [[p:b|Идеи]]', 4000, { parent: 'r' }),
      pg('b', 'Идеи', 'новый припев', 3000, { parent: 'r' }),
      pg('c', 'Одинокая', 'без ссылок', 2000),
      pg('d', 'Вне папки', 'к [[p:a|Репетиция]]', 1000),
    ] } },
  });
  await melete.openTool('notebook');
  // вход — кнопка в шапке списка
  await page.click('.nbhead [data-x="graph"]'); await page.waitForTimeout(600);
  await expect(page.locator('.nb[data-view="graph"] .nbgraph canvas')).toBeVisible();
  await expect(page.locator('[data-gsr] [data-gnode]')).toHaveCount(6); // 5 страниц + песня
  await expect(page.locator('[data-gsr] [data-gnode="s:s1"]')).toHaveCount(1);
  await expect(page.locator('[data-x="gnear"]')).toBeDisabled(); // без текущей страницы «только соседи» недоступно
  // без песен и сет-листов
  await page.click('[data-x="gext"]'); await page.waitForTimeout(200);
  await expect(page.locator('[data-gsr] [data-gnode]')).toHaveCount(5);
  await page.click('[data-x="gext"]'); await page.waitForTimeout(200);
  // папка: только «Группа» и её подстраницы (и то, на что они ссылаются)
  await page.click('[data-x="gfolder"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-m="r"]'); await page.waitForTimeout(300);
  await expect(page.locator('[data-gsr] [data-gnode]')).toHaveCount(4);
  await expect(page.locator('[data-gsr] [data-gnode="p:d"]')).toHaveCount(0);
  await expect(page.locator('[data-x="gfolder"]')).toHaveText('Группа');
  // касание узла на холсте открывает страницу
  const pt = await page.evaluate(() => { const box = document.querySelector('.nbgraph'); box.__graph.settle(); const p = box.__graph.screenOf('p:b'); const r = box.getBoundingClientRect(); return p && { x: r.left + p.x, y: r.top + p.y }; });
  expect(pt).toBeTruthy();
  await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(500);
  await expect(page.locator('.nbtitle')).toHaveValue('Идеи');
  // «Показать на графе» из меню страницы; «только соседи»
  await page.click('[data-x="more"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-m="graph"]'); await page.waitForTimeout(600);
  await expect(page.locator('.nbgt')).toContainText('Идеи');
  await expect(page.locator('[data-x="gnear"]')).toBeEnabled();
  await page.click('[data-x="gnear"]'); await page.waitForTimeout(300);
  await expect(page.locator('[data-gsr] [data-gnode]')).toHaveCount(2); // Идеи и Репетиция
  // перетаскивание узла пальцем и щипок не роняют экран
  const drag = await page.evaluate(() => { const box = document.querySelector('.nbgraph'); box.__graph.settle(); const p = box.__graph.screenOf('p:a'); const r = box.getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; });
  await page.mouse.move(drag.x, drag.y); await page.mouse.down(); await page.mouse.move(drag.x + 60, drag.y + 40, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(300);
  await expect(page.locator('.nbtitle')).toHaveCount(0); // перетаскивание — не касание: страница не открылась
  await melete.spread('.nbgraph canvas', 1.6);
  // назад — к странице, с которой пришли
  await page.click('[data-x="gback"]'); await page.waitForTimeout(400);
  await expect(page.locator('.nbtitle')).toHaveValue('Идеи');
  expect(errors).toEqual([]);
});
