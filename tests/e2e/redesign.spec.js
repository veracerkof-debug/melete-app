// Экран занятия (29.11.2026): лента из пяти значков, «Материалы» на песне и в занятии, мини-полоса, «Ещё»
import { test, expect } from './melete.js';

const song = { id: 's1', title: 'Ученик Христа', artist: '', notes: 'КУПЛЕТ\nAm F\n\nПРИПЕВ\nC G', created: Date.now(), createdAt: Date.now(), difficulty: 3 };
async function toSong(page, melete) {
  await melete.open({ songs: [song] });
  await page.evaluate(() => [...document.querySelectorAll('[data-tab="library"]')][0]?.click());
  await page.waitForTimeout(500);
  { const sid = await page.locator('button.stile3').first().getAttribute('data-song'); await page.evaluate((i) => window.__melete.go('library', i), sid); } await page.waitForTimeout(500); // нажатие ведёт в практику, карточка — напрямую
}

test('экран песни: «Материалы» одним списком; строка открывает занятие с материалом', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await toSong(page, melete);
  await expect(page.locator('.ttl2').first()).toHaveText('Материалы');
  await expect(page.locator('.ttl2').nth(1)).toHaveText('Аудио и видео'); // аудио и видео — отдельный блок
  await expect(page.locator('.matrow[data-mat-i]')).toHaveCount(1); // текст; файлов нет
  await page.locator('.matrow[data-mat-i="0"]').click(); await page.waitForTimeout(1200);
  await expect(page.locator('.session .pane[data-group="notes"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('занятие с песней: лента по умолчанию — метроном, ноты, медиатека, «Ещё»; «Материалы» — в «Ещё»; шторка «Материалы»; мини-полоса при свёрнутом занятии', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await toSong(page, melete);
  await page.locator('[data-play]').first().click(); await page.waitForTimeout(1200);
  expect(await page.evaluate(() => [...document.querySelectorAll('#tpills .tb')].map((b) => b.dataset.pill || b.dataset.dk))).toEqual(['metro', 'mats', 'audio', 'voice', 'more']); // «Ноты» и «Материалы» — один значок
  await melete.click('#tpills [data-dk="more"]'); await page.waitForTimeout(500);
  await expect(page.locator('.mtile[data-mg="@mats"]')).toHaveCount(0); // что на ленте — в сетке не повторяется
  await expect(page.locator('.mtile [data-pin]')).toHaveCount(0); // значков закрепления на плитках нет — только перенос
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await melete.click('#tpills [data-dk="mats"]'); await page.waitForTimeout(500);
  // у песни есть материал (текст) — «Материалы» открывают его сразу; в инструменте — кнопка со списком всех материалов песни
  await expect(page.locator('.session .pane[data-group="notes"]')).toHaveCount(1);
  await page.locator('.notes-root [data-x="nlib"]').click(); await page.waitForTimeout(500); // кнопка списка одна (макет 13.12.2026): «Материалы песни» — первой строкой
  await page.locator('.sheet [data-x="nmats"]').click(); await page.waitForTimeout(600);
  await expect(page.locator('#sheetLayer .matrow[data-mat]')).toHaveCount(1);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  // свернуть — над вкладками полоса возврата
  await melete.click('[data-s="hide"]'); await page.waitForTimeout(1500);
  // ничего не звучит — свёрнутое занятие молчит и ничего не показывает (02.12.2026); звучит (метроном, пэды) — полоса возврата есть
  await expect(page.locator('.minibar')).toBeHidden();
  await page.evaluate(() => { window.__melete.sounding = () => true; }); await page.waitForTimeout(1500);
  await expect(page.locator('.minibar')).toBeVisible();
  await page.locator('.minibar').click(); await page.waitForTimeout(700);
  await expect(page.locator('.session')).toBeVisible();
  expect(errors).toEqual([]);
});

test('лента в «Ещё»: удержать плитку и перенести на ленту — закрепить; значок ленты вниз — убрать; у песни своя лента', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.free('F', ['metro']);
  const pins = () => page.evaluate(() => [...document.querySelectorAll('#tpills .tb[data-pill]')].map((b) => b.dataset.pill));
  await melete.click('#tpills [data-dk="more"]'); await page.waitForTimeout(500);
  const box = async (sel) => { const r = await page.locator(sel).first().boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const drag = async (from, to) => {
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.waitForTimeout(700);
    await page.mouse.move(to.x, to.y, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(400);
  };
  const before = await pins();
  await drag(await box('.mtile[data-mg="piano"]'), await box('.mrib'));
  expect(await pins()).toContain('piano');
  expect((await pins()).length).toBe(before.length + 1);
  await page.waitForTimeout(600);
  const f = await box('.mrslot[data-rs="piano"]'), g = await box('.mgrid');
  await drag(f, g);
  expect(await pins()).not.toContain('piano');
  expect(errors).toEqual([]);
});

test('«Ещё»: тюнер — обычный инструмент, плавающих кнопок нет; нет глайдера, тренажёра, студии', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.free('F', ['metro']);
  await expect(page.locator('.tunefab')).toHaveCount(0);
  await expect(page.locator('.tama')).toHaveCount(0);
  await melete.click('#tpills [data-dk="more"]'); await page.waitForTimeout(500);
  for (const g of ['glider', 'ear', 'studio']) await expect(page.locator('.mtile[data-mg="' + g + '"]')).toHaveCount(0);
  await expect(page.locator('.mtile[data-mg="tuner"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('«Материалы» без материалов — страница «Добавить»; из библиотеки нот и табов файл закрепляется за песней', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [{ id: 's9', title: 'Пустая', notes: '', created: Date.now(), createdAt: Date.now(), difficulty: 2 }] });
  await page.evaluate(() => [...document.querySelectorAll('[data-tab="library"]')][0]?.click());
  await page.waitForTimeout(500);
  { const sid = await page.locator('button.stile3').first().getAttribute('data-song'); await page.evaluate((i) => window.__melete.go('library', i), sid); } await page.waitForTimeout(500); // нажатие ведёт в практику, карточка — напрямую
  await expect(page.locator('.ttl2').nth(1)).toHaveText('Аудио и видео');
  await page.evaluate(() => window.__melete.files.add({ id: 't1', kind: 'tab', name: 'Riff.gp', size: 5, type: 'application/octet-stream', fmt: 'score', songs: [], created: Date.now(), blob: new Blob(['x']) }));
  await page.locator('[data-play]').first().click(); await page.waitForTimeout(1200);
  await melete.click('#tpills [data-dk="mats"]'); await page.waitForTimeout(600);
  await expect(page.locator('#sheetLayer [data-add]')).toHaveCount(3); // из библиотеки, из файлов, текст
  await page.locator('#sheetLayer [data-add="lib"]').click(); await page.waitForTimeout(500);
  await page.locator('#sheetLayer [data-lp="t1"]').click(); await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__melete.files.get('t1').songs)).toEqual(['s9']);
  expect(errors).toEqual([]);
});

// Разминка перед занятием (01.12.2026): вместо блока планов на экране «Песни»
test('разминка: на экране песен плана занятия нет; перед занятием — предложение; гамма — теория и метроном', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { warmUp: true, plan: { slots: [{ id: 'w', days: [0, 1, 2, 3, 4, 5, 6], from: '00:00', to: '23:45', title: '' }], off: [], once: {} } }, songs: [{ id: 's1', title: 'Песня', notes: 'Am F', created: Date.now(), createdAt: Date.now(), difficulty: 2 }] });
  // идёт занятие по расписанию: на главной «Разогрев» вместо «Свободной практики»
  await expect(page.locator('.hcta, .hfree').first()).toContainText('Разогрев');
  await page.evaluate(() => [...document.querySelectorAll('[data-tab="library"]')][0]?.click());
  await page.waitForTimeout(500);
  await expect(page.locator('.rthdr')).toHaveCount(0);
  { const sid = await page.locator('button.stile3').first().getAttribute('data-song'); await page.evaluate((i) => window.__melete.go('library', i), sid); } await page.waitForTimeout(500); // нажатие ведёт в практику, карточка — напрямую
  // песня разогрев не предлагает (12.12.2026); предложение — при свободной практике (занятие)
  await page.evaluate(() => window.__melete.go('home')); await page.waitForTimeout(400);
  await page.locator('[data-act="free"]').first().click(); await page.waitForTimeout(600);
  await expect(page.locator('#sheetLayer [data-warm]')).toHaveCount(5); // хроматика, гамма, секвенции, арпеджио, пропустить
  await page.locator('#sheetLayer [data-warm="seq"]').click(); await page.waitForTimeout(1800);
  await expect(page.locator('.session .pane[data-group="licks"]')).toHaveCount(1);
  await expect(page.locator('.session .pane[data-group="licks"] .lkn').first()).toBeVisible();
  await expect(page.locator('.session .pane[data-group="metro"]')).toHaveCount(1);
  await page.locator('#lkplay').click(); await page.waitForTimeout(1500); // лик играет: бегущая отметка на одной ноте
  await expect(page.locator('.lkn.on')).toHaveCount(1);
  await page.locator('#lkplay').click(); await page.waitForTimeout(300);
  await expect(page.locator('.lkn.on')).toHaveCount(0);
  // занятие отмечено: второе занятие с песней в то же окно разогрев больше не предлагает, на главной снова «Свободная практика»
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).settings.warmSeen)).toMatch(/:w$/);
  expect(errors).toEqual([]);
});
