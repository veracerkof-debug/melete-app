// Снимки списка песен и «Блокнота» в светлой и тёмной теме (папка shots/) — чтобы показать вид до и после правки.
import { test } from '../e2e/melete.js';

const ROOT = new URL('../../', import.meta.url).pathname;
const NOW = 1765800000000;
const TAGS = [{ id: 't1', name: 'Прославление', color: '#5B8FD0', text: '' }, { id: 't2', name: 'Поклонение', color: '#9B8BD0', text: '' }, { id: 't3', name: 'Разбор', color: '#6FA37B', text: '' }];
const SONGS = [
  ['Адонай', 'Brandon Lake', 'G', ['t1', 't2'], 80], ['Ангелы у трона', 'Hillsong', 'E', ['t2'], 60], ['Благодарность', '', 'Am', [], 20],
  ['Бог верный', 'Церковь Божия', 'D', ['t1'], 100], ['Велик наш Бог', 'Chris Tomlin', 'C', ['t1', 't3'], 40], ['Возьми меня, Отец', '', 'F', ['t2'], 0],
  ['Достоин Ты один', 'Hillsong', 'Bb', ['t1'], 70], ['Ещё одна песня с длинным названием, которое не помещается', 'Очень длинный исполнитель и ещё кто-то', 'Eb', ['t3'], 30],
  ['Как олень', '', 'D', ['t2'], 90], ['Мой Иисус', 'Hillsong', 'A', ['t1', 't2', 't3'], 50], ['Hotel California', 'Eagles', 'Bm', ['t3'], 65], ['Wonderwall', 'Oasis', 'F#m', [], 10],
].map(([title, artist, key, tags, masteryPct], i) => ({ id: 's' + i, title, artist, key, tags, masteryPct, created: NOW + i, createdAt: NOW + i }));

const b = (t, text, extra = {}) => ({ id: 'b' + Math.random().toString(36).slice(2, 9), t, text, ...extra });
const PAGES = [
  { id: 'p1', title: 'Репетиция в четверг', icon: '🎸', pinned: true, createdAt: NOW - 9e6, updatedAt: NOW - 1e5, blocks: [
    b('h', 'План', { lv: 1 }), b('p', 'Прогнать сет целиком, потом отдельно переходы. Взять каподастр.'),
    b('todo', 'Выучить мост в «Адонай»', { done: true }), b('todo', 'Договориться с барабанщиком о темпе'), b('todo', 'Проверить строй бас-гитары'),
    b('h', 'Аккорды', { lv: 2 }), b('chords', 'G  D/F#  Em  C\nAm  C  D'),
    b('callout', 'Начать на 10 минут раньше — нужен саундчек.'), b('quote', 'Играй тише, чем хочется.'),
    b('li', 'Вступление — только клавиши'), b('li', 'Второй куплет — вступают барабаны'),
    b('table', '', { rows: [['Песня', 'Тон', 'Темп'], ['Адонай', 'G', '72'], ['Бог верный', 'D', '84']] }),
  ] },
  { id: 'p2', title: 'Идеи для песен', icon: '💡', createdAt: NOW - 8e6, updatedAt: NOW - 3e5, blocks: [b('p', 'Припев на ре-мажоре, мелодия идёт вниз.'), b('p', 'Мост — смена размера на 6/8.')] },
  { id: 'p3', title: 'Упражнения на неделю', icon: '📅', createdAt: NOW - 7e6, updatedAt: NOW - 6e5, blocks: [b('todo', 'Гаммы 15 минут', { done: true }), b('todo', 'Баррэ — смена F и Bm'), b('todo', 'Ритм 16-ми под метроном')] },
  { id: 'p4', title: 'Переходы', parent: 'p1', createdAt: NOW - 6e6, updatedAt: NOW - 9e5, blocks: [b('p', 'Из G в D — через D/F#.')] },
  { id: 'p5', title: 'Заметки с урока', createdAt: NOW - 5e6, updatedAt: NOW - 2e6, blocks: [b('p', 'Кисть расслабить, локоть не поднимать.')] },
];

async function shot(page, name) { await page.waitForTimeout(500); await page.evaluate(() => document.querySelectorAll('.toast, .toasts, [role="status"].show').forEach((x) => x.remove())); await page.screenshot({ path: ROOT + 'shots/' + name + '.png' }); }

for (const theme of ['light', 'dark']) {
  test('снимки ' + theme, async ({ page, melete }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: theme });
    await melete.open({ songs: SONGS, settings: { theme, lib: { cats: [], genres: [], tags: TAGS }, notebook: { pages: PAGES } } });
    await melete.tab('library');
    await shot(page, theme + '-1-songs');
    await page.evaluate(() => { const s = document.querySelector('.slist'); s && s.scrollIntoView(); window.scrollBy(0, 400); document.querySelectorAll('#main, .scroll, main').forEach((x) => { x.scrollTop = 400; }); });
    await shot(page, theme + '-2-songs-scrolled');
    await melete.openTool('notebook');
    await shot(page, theme + '-3-notebook-list');
    await melete.click('.nb [data-open="p1"]');
    await shot(page, theme + '-4-notebook-page');
    await page.evaluate(() => { document.querySelectorAll('.nbsc').forEach((x) => { x.scrollTop = 600; }); });
    await shot(page, theme + '-5-notebook-page-down');
    await melete.click('.nb [data-x="side"]');
    await shot(page, theme + '-6-notebook-side');
  });
}
