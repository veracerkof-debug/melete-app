// «Блокнот» (12.12.2026): страница из шаблона, ввод блоков, ссылка на песню по «[[», аккорды с тональностью, дата → календарь, список, удаление
import { readFileSync } from 'node:fs';
import { test, expect } from './melete.js';

test('блокнот: страница, блоки, песня по «[[», аккорды, дата в календарь, поиск, удаление', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [{ id: 's1', title: 'Круг', notes: 'Am F C G', targetBpm: 90 }] });
  await melete.openTool('notebook');
  // пустой блокнот: сразу шаблоны карточками (светские — «Служения» нет)
  await expect(page.locator('.nb [data-tpl]')).toHaveCount(5);
  await expect(page.locator('.nb [data-tpl="service"]')).toHaveCount(0);
  await page.click('.nb [data-tpl="rehearsal"]'); await page.waitForTimeout(300);
  await expect(page.locator('.nbtitle')).toHaveValue('Репетиция');
  await expect(page.locator('.nbb.h')).toHaveCount(4);
  // очистить и писать в первый абзац (после первого заголовка): касание блока включает ввод
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  await expect(page.locator('.nbt')).toBeFocused();
  await page.keyboard.type('Сыграть ');
  await page.keyboard.type('[['); await page.waitForTimeout(500);
  await expect(page.locator('.sheet .nbc[data-pick="s1"]')).toBeVisible();
  await page.click('.sheet .nbc[data-pick="s1"]'); await page.waitForTimeout(500);
  await expect(page.locator('.nbt')).toHaveValue('Сыграть [[Круг]] ');
  await page.keyboard.type('завтра в 18:00'); await page.keyboard.press('Enter');
  await page.keyboard.type('Am F C G'); await page.waitForTimeout(100);
  // команда «/»: задача
  await page.keyboard.press('Enter');
  await page.keyboard.type('/зад'); await page.waitForTimeout(200);
  await expect(page.locator('[data-cmd="todo"]')).toBeVisible();
  await page.click('[data-cmd="todo"]'); await page.waitForTimeout(200);
  await page.keyboard.type('Выучить мост');
  // закрыть ввод: блоки показываются разобранными — чип песни, дата, аккорды и тональность строки
  await page.click('.nbtitle'); await page.waitForTimeout(100);
  await page.click('.nbb.h .nbx'); await page.waitForTimeout(200);
  await page.click('.nbtitle'); await page.waitForTimeout(200);
  await expect(page.locator('.nbx [data-song="s1"]')).toContainText('Круг');
  await expect(page.locator('.nbdate')).toHaveText('завтра в 18:00');
  await expect(page.locator('.nbch')).toHaveCount(4);
  await expect(page.locator('.nbkey')).toBeVisible();
  await expect(page.locator('.nbb.todo')).toHaveCount(2); // шаблонная «Итог» и новая
  // дата → календарь
  await page.click('.nbdate'); await page.waitForTimeout(400);
  await page.click('.sheet [data-save]'); await page.waitForTimeout(400);
  const ev = await page.evaluate(() => window.__melete.store.state.events.filter((e) => !e.deleted));
  expect(ev.length).toBe(1);
  expect(ev[0].allDay).toBe(false);
  expect(new Date(ev[0].start).getHours()).toBe(18);
  // ссылка на песню открывает занятие по песне
  await page.click('.nbx [data-song="s1"]'); await page.waitForTimeout(900);
  expect(await page.evaluate(() => !!(window.__melete.active && window.__melete.active.songId === 's1'))).toBe(true);
  // данные сохранены в общих данных (резервная копия), без потерь
  const saved = await page.evaluate(() => { const p = window.__melete.store.state.settings.notebook.pages; return { n: p.length, text: p[0].blocks.map((b) => b.text).join('|') }; });
  expect(saved.n).toBe(1);
  expect(saved.text).toContain('[[s:s1|Круг]]');
  expect(saved.text).toContain('Am F C G');
  expect(errors).toEqual([]);
});

test('блокнот: список, поиск и удаление страницы с подтверждением', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const now = Date.now();
  const pg = (id, title, text, ago) => ({ id, title, blocks: [{ id: id + 'b', t: 'p', text }], createdAt: now - ago, updatedAt: now - ago });
  await melete.open({ settings: { notebook: { pages: [pg('n1', 'Репетиция', 'Взять каподастр', 1000), pg('n2', 'Идеи', 'Новый припев', 2000)] } } });
  await melete.openTool('notebook');
  await expect(page.locator('.nb .nbc[data-open]')).toHaveCount(2);
  await expect(page.locator('.nb .nbc[data-open]').first()).toContainText('Репетиция');
  await page.fill('[data-f="q"]', 'припев'); await page.waitForTimeout(200);
  await expect(page.locator('.nb .nbc[data-open]')).toHaveCount(1);
  await expect(page.locator('.nb .nbc[data-open]')).toContainText('Идеи');
  await page.fill('[data-f="q"]', 'нет такого'); await page.waitForTimeout(200);
  await expect(page.locator('.nbnone')).toBeVisible();
  await page.fill('[data-f="q"]', ''); await page.waitForTimeout(200);
  // удержание карточки — меню «Удалить», подтверждение
  await melete.hold('.nb .nbc[data-open="n2"]');
  await page.click('.hmenu .dng'); await page.waitForTimeout(300);
  await page.click('.ask [data-k="yes"]'); await page.waitForTimeout(400);
  await expect(page.locator('.nb .nbc[data-open]')).toHaveCount(1);
  expect(await page.evaluate(() => window.__melete.store.state.settings.notebook.pages.map((p) => p.id))).toEqual(['n1']);
  expect(errors).toEqual([]);
});

/* ---------- версия 2: дерево страниц, переключатель, ссылки между страницами, оформление, таблица, экспорт ---------- */

const NOW = Date.now();
const pg = (id, title, text, ago, extra = {}) => ({ id, title, blocks: [{ id: id + 'b', t: 'p', text }], createdAt: NOW - ago, updatedAt: NOW - ago, ...extra });


test('блокнот: подстраница, крошки, история, боковое дерево, быстрый переключатель', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { notebook: { pages: [pg('a', 'Репетиция', 'Взять каподастр', 3000), pg('z', 'Идеи', 'Новый припев', 5000)] } } });
  await melete.openTool('notebook');
  await page.click('.nb .nbc[data-open="a"]'); await page.waitForTimeout(300);
  await expect(page.locator('.nbtitle')).toHaveValue('Репетиция');
  // подстраница из меню страницы; сразу открывается, у неё крошка «Репетиция»
  await page.click('[data-x="more"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-m="p1"]'); await page.waitForTimeout(400);
  await page.fill('.nbtitle', 'Разбор пятницы'); await page.waitForTimeout(100);
  await expect(page.locator('.nbcrumbs [data-nbgo="a"]')).toHaveText('Репетиция');
  await expect(page.locator('[data-cc]')).toHaveText('Разбор пятницы');
  // крошка ведёт к родителю; у родителя подстраницы показаны карточкой; назад по истории
  await page.click('.nbcrumbs [data-nbgo="a"]'); await page.waitForTimeout(300);
  await expect(page.locator('.nbtitle')).toHaveValue('Репетиция');
  await expect(page.locator('.nbtail .nbc[data-open]')).toHaveCount(1);
  await expect(page.locator('.nbtail .nbc[data-open]')).toContainText('Разбор пятницы');
  await page.click('[data-x="back"]'); await page.waitForTimeout(300);
  await expect(page.locator('.nbtitle')).toHaveValue('Разбор пятницы');
  await page.click('[data-x="fwd"]'); await page.waitForTimeout(300);
  await expect(page.locator('.nbtitle')).toHaveValue('Репетиция');
  // родитель в данных
  const par = await page.evaluate(() => window.__melete.store.state.settings.notebook.pages.find((p) => p.title === "Разбор пятницы").parent);
  expect(par).toBe('a');
  // боковое дерево: на телефоне — шторка по кнопке, подстраница видна после раскрытия
  await expect(page.locator('.nbside')).not.toBeInViewport();
  await page.click('[data-x="side"]'); await page.waitForTimeout(400);
  await expect(page.locator('.nbside')).toBeInViewport();
  await expect(page.locator('.nbside .nbtr[data-open="a"]')).toBeVisible();
  await expect(page.locator('.nbside .nbtr[data-open="a"]')).toHaveClass(/cur/);
  await page.click('.nbside .nbtr[data-open="z"]'); await page.waitForTimeout(400);
  await expect(page.locator('.nbtitle')).toHaveValue('Идеи');
  await expect(page.locator('.nbside')).not.toBeInViewport(); // после перехода шторка закрылась
  // быстрый переключатель: нечёткий поиск по названию и по тексту, выделение совпадений
  await page.click('.nbtop [data-x="switch"]'); await page.waitForTimeout(400);
  await page.fill('.sheet [data-q]', 'рзб'); await page.waitForTimeout(200);
  await expect(page.locator('.sheet .nbc[data-pick]')).toHaveCount(1);
  await expect(page.locator('.sheet .nbc[data-pick] mark').first()).toBeVisible();
  await page.fill('.sheet [data-q]', 'каподастр'); await page.waitForTimeout(200);
  await expect(page.locator('.sheet .nbc[data-pick="a"]')).toContainText('каподастр');
  await page.click('.sheet .nbc[data-pick="a"]'); await page.waitForTimeout(400);
  await expect(page.locator('.nbtitle')).toHaveValue('Репетиция');
  expect(errors).toEqual([]);
});

test('блокнот: широкое окно — постоянная колонка; закрепление, значок, перенос, копия, удаление ветки', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1000, height: 800 });
  await melete.open({ settings: { notebook: { pages: [pg('a', 'Корень', 'текст', 3000), pg('b', 'Ветка', 'ветка', 2000, { parent: 'a' }), pg('c', 'Лист', 'лист', 1000, { parent: 'b' }), pg('d', 'Другая', 'другая', 500)] } } });
  await melete.openTool('notebook');
  await expect(page.locator('.nbside')).toBeInViewport();
  await expect(page.locator('.nbside .nbtr[data-open="a"]')).toBeVisible();
  await expect(page.locator('.nbside .nbtr[data-open="b"]')).toHaveCount(0); // ветка свёрнута
  await page.click('.nbside [data-ex="a"]'); await page.waitForTimeout(200);
  await expect(page.locator('.nbside .nbtr[data-open="b"]')).toBeVisible();
  await page.click('.nbside .nbtr[data-open="b"]'); await page.waitForTimeout(300);
  await expect(page.locator('.nbcrumbs [data-nbgo="a"]')).toBeVisible();
  await expect(page.locator('.nbside .nbtr[data-open="b"]')).toHaveClass(/cur/);
  // значок и закрепление
  await page.click('[data-x="icon"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-ic="🎸"]'); await page.waitForTimeout(300);
  await expect(page.locator('.nbhd .nbem')).toHaveText('🎸');
  await page.click('[data-x="more"]'); await page.waitForTimeout(300);
  await page.click('.sheet [data-m="p0"]'); await page.waitForTimeout(300);
  await expect(page.locator('.nbside .nbsec').first()).toContainText('Избранное');
  // перенос: «Ветка» под «Другая» (нельзя под своего потомка «Лист»)
  await page.click('[data-x="more"]'); await page.waitForTimeout(300);
  // с 14.12.2026 в меню страницы перед «Перенести в…» стоят «Выше» и «Ниже» (свой порядок): перенос — p6, копия — p7, удаление — p8 (20.12.2026)
  await page.click('.sheet [data-m="p6"]'); await page.waitForTimeout(300);
  await expect(page.locator('.sheet [data-m="c"]')).toHaveCount(0);
  await page.click('.sheet [data-m="d"]'); await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__melete.store.state.settings.notebook.pages.find((p) => p.id === 'b').parent)).toBe('d');
  // копия вместе с подстраницами
  await page.click('[data-x="more"]'); await page.waitForTimeout(300);
  await page.click('.sheet [data-m="p7"]'); await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__melete.store.state.settings.notebook.pages.length)).toBe(6); // + «Ветка (копия)» и её «Лист»
  // удаление «Другая» уносит всю ветку (b, c и копию), метки есть у каждой
  await page.click('.nbside .nbtr[data-open="d"]'); await page.waitForTimeout(300);
  await page.click('[data-x="more"]'); await page.waitForTimeout(300);
  await page.click('.sheet [data-m="p8"]'); await page.waitForTimeout(300);
  await expect(page.locator('.ask')).toContainText('подстраницы');
  await page.click('.ask [data-k="yes"]'); await page.waitForTimeout(500);
  const st = await page.evaluate(() => { const n = window.__melete.store.state.settings.notebook; return { ids: n.pages.map((p) => p.id), gone: Object.keys(n.gone || {}).length }; });
  expect(st.ids).toEqual(['a']);
  expect(st.gone).toBe(5);
  expect(errors).toEqual([]);
});

test('блокнот: ссылка на страницу по «[[» и обратная ссылка внизу; переход по чипу', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { notebook: { pages: [pg('a', 'Сет на воскресенье', '', 3000), pg('b', 'Заметки к песне', 'Бридж медленнее', 1000)] } } });
  await melete.openTool('notebook');
  await page.click('.nb .nbc[data-open="a"]'); await page.waitForTimeout(300);
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  await page.keyboard.type('Смотри '); await page.keyboard.type('[['); await page.waitForTimeout(500);
  await expect(page.locator('.sheet .nbc[data-k="p"][data-pick="b"]')).toBeVisible(); // страницы в выборе вместе с песнями и записями
  await page.click('.sheet .nbc[data-pick="b"]'); await page.waitForTimeout(400);
  await expect(page.locator('.nbt')).toHaveValue('Смотри [[Заметки к песне]] ');
  await page.click('[data-bar="kb"]'); await page.waitForTimeout(200); // «скрыть клавиатуру» закрывает ввод блока
  await expect(page.locator('.nbx [data-page]')).toContainText('Заметки к песне');
  expect(await page.evaluate(() => window.__melete.store.state.settings.notebook.pages.find((p) => p.id === 'a').blocks[0].text)).toContain('[[p:b|Заметки к песне]]');
  await page.click('.nbx [data-page]'); await page.waitForTimeout(400);
  await expect(page.locator('.nbtitle')).toHaveValue('Заметки к песне');
  await expect(page.locator('.nbtail .nbc[data-open="a"]')).toContainText('Сет на воскресенье'); // «Упоминается в»
  await page.click('.nbtail .nbc[data-open="a"]'); await page.waitForTimeout(300);
  await expect(page.locator('.nbtitle')).toHaveValue('Сет на воскресенье');
  expect(errors).toEqual([]);
});

test('блокнот: оформление выделенного текста, цвет, ссылка на сайт, заголовок по «# », таблица', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { notebook: { pages: [pg('a', 'Форма', '', 3000)] } } });
  await melete.openTool('notebook');
  await page.click('.nb .nbc[data-open="a"]'); await page.waitForTimeout(300);
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  await page.keyboard.type('# '); await page.waitForTimeout(150);
  await expect(page.locator('.nbb.h1')).toHaveCount(1); // «# » превращает блок в заголовок
  await page.keyboard.type('Припев'); await page.keyboard.press('Enter');
  await page.keyboard.type('важный текст'); await page.waitForTimeout(100);
  await page.keyboard.press('Control+a'); await page.waitForTimeout(200);
  await expect(page.locator('.nbbar')).toHaveAttribute('data-mode', 'fmt'); // при выделении — панель оформления
  await page.click('[data-bar="b"]'); await page.waitForTimeout(150);
  await expect(page.locator('.nbt')).toHaveValue('**важный текст**');
  await page.click('[data-bar="hg"]'); await page.waitForTimeout(150);
  await expect(page.locator('.nbt')).toHaveValue('**==g:важный текст==**');
  await page.keyboard.press('Control+a'); await page.waitForTimeout(100);
  await page.click('[data-bar="a"]'); await page.waitForTimeout(400);
  await page.fill('.sheet [data-nm]', 'example.org/a'); await page.click('.sheet [data-save]'); await page.waitForTimeout(300);
  await page.click('.nbtitle'); await page.waitForTimeout(100);
  await page.click('.nbb.h .nbx'); await page.waitForTimeout(200); // выйти из ввода блока: закрыть поле
  await page.click('.nbtitle'); await page.waitForTimeout(200);
  const stored = await page.evaluate(() => window.__melete.store.state.settings.notebook.pages[0].blocks.map((b) => b.t + ':' + (b.lv || '') + ':' + b.text));
  expect(stored[0]).toBe('h::Припев');
  expect(stored[1]).toContain('example.org');
  await expect(page.locator('.nbb.p a.nblk')).toHaveAttribute('href', 'https://example.org/a');
  await expect(page.locator('.nbb.p mark.hl-g')).toHaveCount(1);
  await expect(page.locator('.nbb.p b')).toHaveCount(1);
  // таблица: команда «/таб», правка ячейки, добавить колонку и строку
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  await page.keyboard.press('Control+a'); await page.keyboard.type('/');
  await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  await page.keyboard.type('/табл'); await page.waitForTimeout(200);
  await page.click('[data-cmd="table"]'); await page.waitForTimeout(300);
  await expect(page.locator('.nbtbl input')).toHaveCount(6);
  await page.fill('.nbtbl input[data-tc="0:0"]', 'Тема'); await page.fill('.nbtbl input[data-tc="1:1"]', '90'); await page.waitForTimeout(100);
  await page.click('.nbtbl input[data-tc="1:1"]');
  await page.click('[data-tb="addc"]'); await page.waitForTimeout(200);
  await expect(page.locator('.nbtbl input')).toHaveCount(9);
  await page.click('[data-tb="addr"]'); await page.waitForTimeout(200);
  await expect(page.locator('.nbtbl input')).toHaveCount(12);
  const rows = await page.evaluate(() => window.__melete.store.state.settings.notebook.pages[0].blocks.find((b) => b.t === 'table').rows);
  expect(rows.length).toBe(4); expect(rows[0].length).toBe(3);
  expect(rows[0][0]).toBe('Тема'); expect(rows[1][1]).toBe('90');
  expect(errors).toEqual([]);
});

test('блокнот: экспорт в Markdown, вставка Markdown блоками, режим чтения, поиск на странице', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { notebook: { pages: [pg('a', 'Lesson', 'вступление', 3000)] } } });
  await melete.openTool('notebook');
  await page.click('.nb .nbc[data-open="a"]'); await page.waitForTimeout(300);
  // вставка Markdown: заголовок, список, задача
  await page.click('[data-x="more"]'); await page.waitForTimeout(300);
  await page.click('.sheet [data-m="imp"]'); await page.waitForTimeout(400);
  await page.fill('.sheet [data-imp]', '## Гаммы\n- до мажор\n- ре минор\n- [x] выучить\n\nПросто *курсив*');
  await page.click('.sheet [data-save]'); await page.waitForTimeout(500);
  await expect(page.locator('.nbb.h2')).toHaveCount(1);
  await expect(page.locator('.nbb.li')).toHaveCount(2);
  await expect(page.locator('.nbb.todo.done')).toHaveCount(1);
  await expect(page.locator('.nbb.p em')).toHaveText('курсив');
  // поиск на странице
  await page.click('[data-x="more"]'); await page.waitForTimeout(300);
  await page.click('.sheet [data-m="find"]'); await page.waitForTimeout(300);
  await page.fill('[data-f="find"]', 'минор'); await page.waitForTimeout(300);
  await expect(page.locator('.nbb.hit')).toHaveCount(1);
  await expect(page.locator('[data-fcount]')).toHaveText('1/1');
  await page.click('[data-x="fclose"]'); await page.waitForTimeout(200);
  // экспорт: файл .md с названием и разметкой
  await page.click('[data-x="more"]'); await page.waitForTimeout(300);
  const dl = page.waitForEvent('download');
  await page.click('.sheet [data-m="md"]');
  const d = await dl;
  expect(d.suggestedFilename()).toBe('Lesson.md');
  const txt = readFileSync(await d.path(), 'utf8');
  expect(txt).toContain('# Lesson');
  expect(txt).toContain('## Гаммы');
  expect(txt).toContain('- [x] выучить');
  expect(txt).toContain('*курсив*');
  // режим чтения: правка выключена, кнопка «Править» возвращает
  await page.click('[data-x="more"]'); await page.waitForTimeout(300);
  await page.click('.sheet [data-m="read"]'); await page.waitForTimeout(300);
  await expect(page.locator('.nb')).toHaveAttribute('data-read', '1');
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  await expect(page.locator('.nbt')).toHaveCount(0);
  await expect(page.locator('.nbbar')).toHaveCount(0);
  await page.click('[data-x="read"]'); await page.waitForTimeout(300);
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  await expect(page.locator('.nbt')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('блокнот: списки и отступы, код, сворачиваемый блок, смена типа, карточка-ссылка, перенос блока', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [{ id: 's1', title: 'Круг', notes: 'Am F C G', targetBpm: 90 }], settings: { notebook: { pages: [pg('a', 'Блоки', '', 3000)] } } });
  await melete.openTool('notebook');
  await page.click('.nb .nbc[data-open="a"]'); await page.waitForTimeout(300);
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  // «1. » → нумерованный список; Enter продолжает; пустая строка списка — обратно в абзац
  await page.keyboard.type('1. '); await page.waitForTimeout(150);
  await page.keyboard.type('раз'); await page.keyboard.press('Enter'); await page.keyboard.type('два'); await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  await expect(page.locator('.nbb.ol')).toHaveCount(3);
  await page.keyboard.press('Tab'); await page.waitForTimeout(150); // пустой пункт можно вложить
  await expect(page.locator('.nbb.ol').nth(2)).toHaveAttribute('style', /--d:1/);
  await page.keyboard.press('Enter'); await page.waitForTimeout(150); // пустой вложенный — сначала выход на уровень выше
  await expect(page.locator('.nbb.ol').nth(2)).toHaveAttribute('style', /--d:0/);
  await page.keyboard.press('Enter'); await page.waitForTimeout(150); // и пустой пункт — в абзац
  await expect(page.locator('.nbb.ol')).toHaveCount(2);
  await expect(page.locator('.nbnum')).toHaveText(['1.', '2.']);
  // код: Enter — новая строка внутри блока; двойной Enter в конце — выход
  await page.keyboard.type('/код'); await page.waitForTimeout(200);
  await page.click('[data-cmd="code"]'); await page.waitForTimeout(200);
  await page.keyboard.type('x=1'); await page.keyboard.press('Enter'); await page.keyboard.type('y=2'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__melete.store.state.settings.notebook.pages[0].blocks.find((b) => b.t === 'code').text)).toBe('x=1\ny=2');
  // сворачиваемый блок: Enter внутри создаёт вложенный абзац; свёрнутый прячет детей
  await page.keyboard.type('/сворач'); await page.waitForTimeout(200);
  await page.click('[data-cmd="toggle"]'); await page.waitForTimeout(200);
  await page.keyboard.type('Секция'); await page.keyboard.press('Enter'); await page.keyboard.type('внутри'); await page.waitForTimeout(150);
  await page.click('[data-bar="kb"]'); await page.waitForTimeout(200);
  const before = await page.locator('.nbb').count();
  await page.click('[data-tg]'); await page.waitForTimeout(200);
  expect(await page.locator('.nbb').count()).toBe(before - 1);
  await page.click('[data-tg]'); await page.waitForTimeout(200);
  expect(await page.locator('.nbb').count()).toBe(before);
  // смена типа через шторку: «внутри» → цитата
  await page.click('.nbb.p:last-of-type .nbx'); await page.waitForTimeout(200);
  await page.click('[data-bar="type"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-m="quote"]'); await page.waitForTimeout(300);
  await expect(page.locator('.nbb.quote')).toHaveCount(1);
  // карточка-ссылка на песню отдельным блоком, открывается касанием
  await page.click('[data-bar="more"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-m="type"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-m="card"]'); await page.waitForTimeout(500);
  await page.click('.sheet .nbc[data-pick="s1"]'); await page.waitForTimeout(500);
  await expect(page.locator('.nbb.link .nbcard')).toContainText('Круг');
  // перенос блока вверх через меню блока
  const order = () => page.evaluate(() => window.__melete.store.state.settings.notebook.pages[0].blocks.map((b) => b.t));
  const was = await order();
  await page.click('.nbb.quote .nbx'); await page.waitForTimeout(200);
  await page.click('[data-bar="more"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-m="up"]'); await page.waitForTimeout(300);
  const now = await order();
  expect(now.length).toBe(was.length);
  expect(now.indexOf('quote')).toBe(was.indexOf('quote') - 1);
  expect(errors).toEqual([]);
});

test('блокнот: сет-лист из события календаря; шаблон «План урока»', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [{ id: 's1', title: 'Круг', key: 'Am', targetBpm: 90 }, { id: 's2', title: 'Река', targetBpm: 76 }] });
  await page.evaluate(() => { const t = Date.now() + 2 * 86400000; (window.__melete.store.state.events ||= []).push({ id: 'e1', title: 'Воскресное служение', kind: 'rehearsal', start: t, end: t + 3600000, allDay: false, repeat: 'none', days: null, until: null, songs: ['s2', 's1'], place: '', note: '', color: null, skip: [], done: [], remind: null }); });
  await melete.openTool('notebook');
  await expect(page.locator('.nb [data-tpl="setlist"]')).toBeVisible();
  await page.click('.nb [data-tpl="setlist"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-m]'); await page.waitForTimeout(500);
  await expect(page.locator('.nbtitle')).toHaveValue('Воскресное служение');
  await expect(page.locator('.nbb.ol')).toHaveCount(2);
  await expect(page.locator('.nbb.ol .nbx [data-song]').first()).toContainText('Река'); // порядок как в событии
  const t = await page.evaluate(() => window.__melete.store.state.settings.notebook.pages[0].blocks.filter((b) => b.t === 'ol').map((b) => b.text));
  expect(t).toEqual(['[[s:s2|Река]] · 76', '[[s:s1|Круг]] · Am · 90']);
  // шаблон «План урока» из меню новой страницы
  await page.click('.nbtop [data-x="more"]'); await page.waitForTimeout(300);
  await page.click('.sheet [data-m="tpl"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-m="lesson"]'); await page.waitForTimeout(400);
  await expect(page.locator('.nbb.ol').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('блокнот: страница на 800 блоков открывается быстро, ввод и сохранение не теряют текст', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const blocks = Array.from({ length: 800 }, (_, i) => ({ id: 'k' + i, t: i % 9 === 0 ? 'h' : i % 4 === 0 ? 'li' : 'p', text: 'Строка ' + i + (i % 5 === 0 ? ' **жирная** Am F C G' : ' обычный текст блока'), ...(i % 4 === 0 && i % 9 ? { d: 1 } : {}) }));
  await melete.open({ settings: { notebook: { pages: [{ id: 'big', title: 'Большая', blocks, createdAt: NOW, updatedAt: NOW }] } } });
  await melete.openTool('notebook');
  const ms = await page.evaluate(() => { const t0 = performance.now(); document.querySelector('.nb [data-open="big"]').click(); return performance.now() - t0; });
  expect(ms, 'открытие страницы на 800 блоков, мс').toBeLessThan(1500);
  await expect(page.locator('.nbb').first()).toBeVisible();
  // правка блока в середине: пишется в данные, на диск — через паузу; остальные блоки не перерисовываются (метка на соседе остаётся)
  await page.evaluate(() => { document.querySelector('[data-b="k400"]').dataset.mark = '1'; });
  await page.evaluate(() => document.querySelector('[data-b="k401"] .nbx').click());
  await page.waitForTimeout(200);
  await page.keyboard.press('End'); await page.keyboard.type(' ПРАВКА'); await page.waitForTimeout(600);
  expect(await page.evaluate(() => document.querySelector('[data-b="k400"]').dataset.mark)).toBe('1');
  const saved = JSON.parse(await page.evaluate(() => localStorage.getItem('practice.v1'))).settings.notebook.pages[0].blocks.find((b) => b.id === 'k401').text;
  expect(saved).toContain('ПРАВКА');
  expect(await page.evaluate(() => window.__melete.store.state.settings.notebook.pages[0].blocks.length)).toBe(800);
  expect(errors).toEqual([]);
});

test('блокнот: открыт документ — нижних вкладок нет; пробел не сбрасывает прокрутку; справка по знакам', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({});
  await melete.openTool('notebook');
  await expect(page.locator('.tabbar')).toBeVisible(); // список страниц — с вкладками
  await page.click('.nb [data-tpl="rehearsal"]'); await page.waitForTimeout(300);
  await expect(page.locator('.tabbar')).toBeHidden(); // документ — без нижней полосы
  // длинный абзац: набор пробела не кидает страницу вверх
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  await page.keyboard.type(Array(60).fill('строка').join('\n'));
  const sc = page.locator('[data-sc]');
  await sc.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  const y0 = await sc.evaluate((el) => el.scrollTop);
  await page.keyboard.type(' слово ');
  expect(await sc.evaluate((el) => el.scrollTop)).toBeGreaterThan(y0 / 2);
  // справка по знакам — в «⋯»
  await page.click('[data-x="more"]'); await page.waitForTimeout(300);
  await page.click('.sheet [data-m="keys"]'); await page.waitForTimeout(300);
  await expect(page.locator('.sheet .nbkeyrow').first()).toBeVisible();
  expect(errors).toEqual([]);
});
