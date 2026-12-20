// Табы и тексты: капо — кнопка, шторка 0…7, аккорды формами ниже, удержание снимает; сохраняется в песне
import { test, expect } from './melete.js';

test('капо', async ({ page, melete, errors }) => {
  const songs = [{ id: 's1', title: 'Песня', key: 'G', notes: 'G       C\nСлово ещё\n', created: Date.now() }];
  await melete.open({ songs, tools: { notes: { sec: 'text', textPick: { id: 's1', sess: null } } } });
  await melete.free('F', ['notes']);
  expect(await melete.count('[data-x="ncapo"]')).toBe(1);
  await melete.click('[data-x="ncapo"]'); await page.waitForTimeout(400);
  expect(await melete.count('[data-capo]')).toBe(8);
  await melete.click('[data-capo="3"]'); await page.waitForTimeout(400);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).songs[0].capo)).toBe(3);
  expect(await melete.text('[data-x="ncapo"]')).toContain('3');
  await melete.hold('[data-x="ncapo"]');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).songs[0].capo || 0)).toBe(0);
  expect(errors).toEqual([]);
});

// Ступени в тексте песни (слово автора 22.11.2026): три вида, подсветка при наборе, непонятое — красным
test('ступени: вид «аккорд и ступень», редактор подсвечивает римские цифры и опечатки', async ({ page, melete, errors }) => {
  const songs = [{ id: 's1', title: 'Песня', key: 'C', notes: 'I   V   vi  IIII\nСвя[IV]той [Vv] [x2]\n', created: Date.now() }];
  await melete.open({ songs, tools: { notes: { sec: 'text', textPick: { id: 's1', sess: null } } } });
  await melete.free('F', ['notes']);
  await expect(page.locator('.lyr .chd.bad')).toHaveCount(2); // IIII и [Vv]
  await expect(page.locator('.lyr .chd:not(.bad)').first()).toHaveText('C');
  // три вида — в шторке «Аа» (макет 13.12.2026): аккорды → ступени → вместе
  await melete.click('[data-x="naa"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-seg="naaview"] [data-v="degrees"]'); await page.waitForTimeout(300);
  await expect(page.locator('.lyr .chd:not(.bad)').first()).toHaveText('I');
  await page.click('.sheet [data-seg="naaview"] [data-v="both"]'); await page.waitForTimeout(300);
  await expect(page.locator('.lyr .chd.both').first()).toContainText('CI');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  // редактор: подсветка под текстом и счётчик непонятого
  await melete.click('[data-x="nedit"]'); await page.waitForTimeout(500);
  await expect(page.locator('#lhl mark.c').first()).toBeVisible();
  await expect(page.locator('#lhl mark.x')).toHaveCount(2);
  await expect(page.locator('#lbad')).toBeVisible();
  await page.fill('#lta', 'I IV\nа [vi] [Vv]'); await page.waitForTimeout(200);
  await expect(page.locator('#lhl mark.c')).toHaveCount(3);
  await expect(page.locator('#lhl mark.x')).toHaveCount(1);
  if (process.env.ED_SHOTS) await page.screenshot({ path: process.env.ED_SHOTS + '/deg.png' });
  expect(errors).toEqual([]);
});

// Замена записи и угаданная тональность (слово автора 22.11.2026)
test('ступени: замена аккордов ступенями в редакторе, угаданная тональность помечена', async ({ page, melete, errors }) => {
  const songs = [{ id: 's1', title: 'Песня', notes: 'Am   F   C   G\nСвя[Dm]той\n', created: Date.now() }]; // тональность не задана
  await melete.open({ songs, tools: { notes: { sec: 'text', textPick: { id: 's1', sess: null } } } });
  await melete.free('F', ['notes']);
  await expect(page.locator('.trkey.guess')).toHaveCount(1); // «≈ Am» — угадана по аккордам
  await melete.click('[data-x="nedit"]'); await page.waitForTimeout(500);
  await page.click('[data-cv="deg"]'); await page.waitForTimeout(200);
  expect(await page.inputValue('#lta')).toBe('i    VI  III VII\nСвя[iv]той\n');
  await page.click('[data-cv="chords"]'); await page.waitForTimeout(200);
  expect(await page.inputValue('#lta')).toBe('Am   F   C   G\nСвя[Dm]той\n');
  await page.click('[data-cv="deg"]'); await page.click('#lsave'); await page.waitForTimeout(500);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).songs[0].notes)).toContain('VII');
  expect(errors).toEqual([]);
});

// Подсказки к «не распознано» и предложения тоники (слово автора 22.11.2026)
test('ступени: касание «не распознано» объясняет, шторка тональности предлагает тонику', async ({ page, melete, errors }) => {
  const songs = [{ id: 's1', title: 'Песня', notes: 'C   G   Am   F\nСвя[Cmj7]той\n', created: Date.now() }];
  await melete.open({ songs, tools: { notes: { sec: 'text', textPick: { id: 's1', sess: null } } } });
  await melete.free('F', ['notes']);
  await page.waitForTimeout(3000); // приветственная плашка веб-версии уходит
  await page.click('.lyr .chd.bad'); await page.waitForTimeout(300);
  await expect(page.locator('.toast')).toContainText('Cmaj7');
  await melete.click('[data-x="nkey"]'); await page.waitForTimeout(500);
  await expect(page.locator('[data-tonic]')).toHaveCount(4);
  await page.click('[data-tonic="Am"]'); await page.waitForTimeout(500);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).songs[0].key)).toBe('Am');
  await expect(page.locator('.trkey.guess')).toHaveCount(0); // тональность задана
  expect(errors).toEqual([]);
});

// Вид меток разделов (слово автора 01.12.2026): «⋯» в правке текста, цвет и форма — сразу и для всех песен; «РУ/УЗ/АНГЕЛ» — языки
test('метки разделов: «⋯» меняет цвет и форму для всех песен, подписи кириллицей получают язык', async ({ page, melete, errors }) => {
  const songs = [{ id: 's1', title: 'Песня', notes: 'Куплет РУ\n[Am] слово\nКуплет УЗ\nso\nКуплет АНГЕЛ\nword\n', created: Date.now() }];
  await melete.open({ songs, tools: { notes: { sec: 'text', textPick: { id: 's1', sess: null } } } });
  await melete.free('F', ['notes']);
  await expect(page.locator('.lsec.l-ru')).toHaveCount(1);
  await expect(page.locator('.lsec.l-uz')).toHaveCount(1);
  await expect(page.locator('.lsec.l-en')).toHaveCount(1);
  await melete.click('[data-x="nedit"]'); await page.waitForTimeout(500);
  await page.click('[data-secset]'); await page.waitForTimeout(400);
  await page.locator('[data-seccol="ru"]').evaluate((el) => { el.value = '#ff0000'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.click('[data-secshape="outline"]'); await page.waitForTimeout(200);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).settings.secStyle);
  expect(st).toEqual({ shape: 'outline', caps: true, colors: { ru: '#ff0000' } });
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-secshape'))).toBe('outline');
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--sec-ru'))).toBe('#ff0000');
  expect(errors).toEqual([]);
});

// Несколько тональностей (слово автора 01.12.2026): выбрать, добавить, убрать — в шторке тональности
test('тональности песни: выбор из сохранённых меняет действующую, добавление и удаление', async ({ page, melete, errors }) => {
  const songs = [{ id: 's1', title: 'Песня', key: 'E', keys: ['G'], notes: '[Аккорды]\nE A B E\n\nКУПЛЕТ РУ\nслово\n', created: Date.now() }];
  await melete.open({ songs, tools: { notes: { sec: 'text', textPick: { id: 's1', sess: null } } } });
  await melete.free('F', ['notes']);
  await melete.click('[data-x="nkey"]'); await page.waitForTimeout(400);
  await page.locator('[data-addkey]').selectOption('Am'); await page.waitForTimeout(300);
  let st = await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).songs[0]);
  expect(st.keys).toEqual(['G', 'Am']);
  await page.click('[data-dropkey="Am"]'); await page.waitForTimeout(300);
  st = await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).songs[0]);
  expect(st.keys).toEqual(['G']);
  await page.click('[data-pickkey="G"]'); await page.waitForTimeout(400);
  st = await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).songs[0]);
  expect([st.key, st.keys]).toEqual(['G', ['E']]);
  expect(errors).toEqual([]);
});


// «Материалы» без дублей (макет 13.12.2026, экран s10): одна кнопка списка, название один раз, тональность под ним следует за сдвигом,
// один ряд управления; «Аа» — размер текста и названия аккордов
test('материалы: шапка без дублей, тональность под названием, шторка «Аа»', async ({ page, melete, errors }) => {
  const songs = [{ id: 's1', title: 'Песня', key: 'G', notes: 'G       C\nСлово ещё\n', created: Date.now() }];
  await melete.open({ songs, tools: { notes: { sec: 'text', textPick: { id: 's1', sess: null } } } });
  await melete.free('F', ['notes']);
  await expect(page.locator('.notes-root [data-x="nlib"]')).toHaveCount(1);
  await expect(page.locator('.notes-root [data-x="nmats"]')).toHaveCount(0);
  await expect(page.locator('.notes-root .aname')).toHaveCount(1);
  await expect(page.locator('.notes-root [data-x="nfs"], .notes-root [data-x="nshow"], .notes-root [data-x="nview"]')).toHaveCount(0); // прежние кнопки ушли в «Аа»
  expect(await melete.text('.trkey.nsub')).toBe('G');
  expect(await melete.text('.trkey.nsub')).not.toContain('≈');
  await melete.click('[data-x="ntr"][data-d="1"]'); await page.waitForTimeout(300);
  expect(await melete.text('.trkey.nsub')).toBe('A♭'); // тональность под названием — звучащая
  // аккорды вкл/выкл
  await melete.click('[data-x="nchords"]'); await page.waitForTimeout(300);
  await expect(page.locator('.lyr .chd')).toHaveCount(0);
  await melete.click('[data-x="nchords"]'); await page.waitForTimeout(300);
  await expect(page.locator('.lyr .chd').first()).toBeVisible();
  // «Аа»: размер и До Ре Ми
  await melete.click('[data-x="naa"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-aafs="1"]'); await page.waitForTimeout(200);
  expect(await page.locator('.notes-root .lyr').evaluate((el) => el.style.fontSize)).toBe('16px');
  await page.click('.sheet [data-seg="naanames"] [data-v="solf"]'); await page.waitForTimeout(300);
  await expect(page.locator('.lyr .chd').first()).toHaveText('Ля♭');
  expect(errors).toEqual([]);
});
