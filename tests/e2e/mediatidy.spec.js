// Медиатека и плеер проще (разбор экранов 14.12.2026): шапка «Медиатека · Выбрать · + · ⋯», поиск строкой ниже, редкие фильтры,
// сортировка и корзина — в «⋯»; подпись строки — длительность · песня, тональность значком справа, остальное — в шапке меню файла;
// один пункт «Поделиться…»; в плеере три сегмента «Волна · Дорожки · Аккорды», «Текст» и «Петь» — в «⋯» плеера
import { test, expect } from './melete.js';

const seed = async (page, melete) => {
  await melete.open({ settings: { autoStems: 'off', autoAna: false } });
  await page.evaluate(async () => {
    const { createFiles } = await import('/src/core/files.js'); const { encodeWav } = await import('/src/audio/voicefx.js');
    const f = createFiles(); await f.ready;
    const SR = 8000, N = SR * 4, x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / SR);
    const blob = () => new Blob([encodeWav([x], SR)], { type: 'audio/wav' });
    await f.add({ id: 'r1', name: 'Бета.wav', size: 1, type: 'audio/wav', kind: 'audio', songs: [], created: Date.now(), blob: blob(), dur: 4,
      marks: [{ t: 0.5, name: 'Куплет' }, { t: 2, name: 'Припев' }], ana: { pc: 7, minor: false, bpm: 92, v: 3, at: Date.now() } });
    await f.add({ id: 'r2', name: 'Альфа.wav', size: 1, type: 'audio/wav', kind: 'audio', songs: [], created: Date.now() - 60000, blob: blob(), dur: 4 });
  });
  await melete.free('F', ['audio']); await page.waitForTimeout(800);
};

test('медиатека: шапка, «⋯» с фильтрами и сортировкой, подпись строки, «Поделиться…»', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, melete);
  const P = '.session ';
  // шапка: заголовок, «Выбрать», «+», «⋯»; поиск — своей строкой; без песни в занятии полосы фильтров и селекта сортировки нет
  await expect(page.locator(P + '.mlhead .mltitle')).toHaveText('Медиатека');
  for (const x of ['mlselon', 'aadd', 'mlopts']) await expect(page.locator(P + '.mlhead [data-x="' + x + '"]')).toHaveCount(1);
  await expect(page.locator(P + '.medlib > .mlsearch [data-mlq]')).toHaveCount(1);
  await expect(page.locator(P + '.mlfil')).toHaveCount(0);
  await expect(page.locator(P + 'select[data-mls]')).toHaveCount(0);
  // строка: тональность значком справа, в подписи нет темпа и тайм-кодов
  const r1 = page.locator(P + '.mlrow', { has: page.locator('[data-id="r1"]') });
  await expect(r1.locator('.mlkey')).toHaveText('G');
  await expect(r1.locator('.mltxt small')).toContainText('92');
  await expect(r1.locator('.mltxt small')).not.toContainText('тайм-код');
  await expect(page.locator(P + '.mlrow', { has: page.locator('[data-id="r2"]') }).locator('.mlkey')).toHaveCount(0);
  // «⋯»: сортировка по имени — «Альфа» первой
  await expect(page.locator(P + '.mlist .mlrow').first()).toContainText('Бета');
  await melete.click(P + '[data-x="mlopts"]'); await page.waitForTimeout(400);
  await expect(page.locator('.sheet [data-of]')).toHaveCount(3);
  await expect(page.locator('.sheet [data-os]')).toHaveCount(6);
  await expect(page.locator('.sheet [data-otrash]')).toHaveCount(1);
  await melete.click('.sheet [data-os="name"]'); await page.waitForTimeout(300);
  await expect(page.locator(P + '.mlist .mlrow').first()).toContainText('Альфа');
  // редкий фильтр «Без песни» виден над списком, пока включён; «Все» снимает его
  await melete.click('.sheet [data-of="free"]'); await page.waitForTimeout(300);
  await expect(page.locator(P + '.mlfil [data-v="free"].on')).toHaveCount(1);
  await melete.click(P + '.mlfil [data-x="mlf"][data-v="all"]'); await page.waitForTimeout(300);
  await expect(page.locator(P + '.mlfil')).toHaveCount(0);
  // меню файла: всё о записи — в шапке; три пункта отправки — один «Поделиться…»
  await melete.click(P + '[data-x="mlmenu"][data-id="r1"]'); await page.waitForTimeout(500);
  await expect(page.locator('.sheet .mlfacts').last()).toContainText('♩ 92');
  await expect(page.locator('.sheet .mlfacts').last()).toContainText('тайм-кодов: 2');
  await expect(page.locator('.sheet [data-m="shareAs"], .sheet [data-m="conv"]')).toHaveCount(0);
  await melete.click('.sheet [data-m="send"]'); await page.waitForTimeout(400);
  await expect(page.locator('.sheet [data-sx="r1"]')).toHaveCount(1);
  await expect(page.locator('.sheet [data-sf="mp3"]')).toHaveCount(1);
  await expect(page.locator('.sheet [data-sf="wav"]')).toHaveCount(1);
  await expect(page.locator('.sheet [data-sconv]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('плеер: три сегмента видов, «Текст» и «Петь» — в «⋯»', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, melete);
  await melete.click('[data-x="mlplay"][data-id="r1"]'); await page.waitForTimeout(800);
  await melete.click('[data-x="mlopen"]'); await page.waitForTimeout(600);
  const seg = page.locator('.pvsw [data-x="apv"]');
  await expect(seg).toHaveCount(3);
  expect(await seg.evaluateAll((els) => els.map((e) => e.dataset.v))).toEqual(['wave', 'stems', 'chords']);
  await expect(page.locator('[data-x="apmore"]')).toHaveCount(1);
  await melete.click('[data-x="apmore"]'); await page.waitForTimeout(300);
  await expect(page.locator('.hmenu button', { hasText: 'Петь' })).toHaveCount(1);
  await expect(page.locator('.hmenu button', { hasText: 'Текст и шум' })).toHaveCount(1); // 20.12.2026: «Текст и шум» — пункт «⋯»
  await page.locator('.hmenu button').filter({ hasText: /^\s*Текст\s*$/ }).click(); await page.waitForTimeout(500);
  // открытый из «⋯» вид — четвёртым сегментом, пока открыт; «Волна» возвращает
  await expect(page.locator('.pvsw [data-v="text"].on')).toHaveCount(1);
  await expect(seg).toHaveCount(4);
  await melete.click('.pvsw [data-v="wave"]'); await page.waitForTimeout(400);
  await expect(seg).toHaveCount(3);
  // снятые ноты открываются в «Материалах» — так и подписано
  const ru = await page.evaluate(async () => (await import('/src/modules/audio/i18n/ru.json')).default);
  expect(ru['notes.toTabs']).toContain('Материал');
  expect(errors).toEqual([]);
});

// «Текст и шум» (разбор экранов 14.12.2026, сделано 20.12.2026): пункт «⋯» файла и «⋯» плеера, а не разделы шторки «Дорожки и ноты»
test('«Текст и шум» — в «⋯» файла и плеера, своей шторкой', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, melete);
  const P = '.session ';
  await melete.click(P + '[data-x="mlmenu"][data-id="r1"]'); await page.waitForTimeout(500);
  await expect(page.locator('.sheet [data-m="tn"]')).toHaveText('Текст и шум');
  await melete.click('.sheet [data-m="tn"]'); await page.waitForTimeout(500);
  // своя шторка: раздел «Текст» есть (на этой сборке — строка, где снимают текст), разделов дорожек и нот нет
  await expect(page.locator('.sheet').last()).toContainText('Текст и шум');
  await expect(page.locator('.sheet').last().locator('.hdr', { hasText: /^Текст$/ })).toHaveCount(1);
  await expect(page.locator('.sheet').last().locator('[data-seg="smode"], [data-ngo]')).toHaveCount(0);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  // в плеере — тем же пунктом «⋯»
  await melete.click('[data-x="mlplay"][data-id="r1"]'); await page.waitForTimeout(800);
  await melete.click('[data-x="mlopen"]'); await page.waitForTimeout(600);
  await melete.click('[data-x="apmore"]'); await page.waitForTimeout(300);
  await page.locator('.hmenu button', { hasText: 'Текст и шум' }).click(); await page.waitForTimeout(500);
  await expect(page.locator('.sheet').last().locator('.hdr', { hasText: /^Текст$/ })).toHaveCount(1);
  expect(errors).toEqual([]);
});
