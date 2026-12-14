// Паритет студии (14.12.2026): смена темпа с линейки (удержание → «Смена темпа здесь») — точка в проекте, темп
// в транспорте; выделить всё (удержание пустого места) и повторить группу следом; сведение в MP3 — файл audio/mpeg.
import { test, expect } from './melete.js';

const NAME = 'Паритет';
async function seed(page) {
  await page.evaluate(async (name) => {
    const P = await import('/src/music/project.js');
    const p = P.newProject({ bpm: 120 }); p.name = name; p.clips = [];
    const tr = p.tracks.find((x) => x.kind === 'notes');
    P.addClip(p, tr, 0, 4).data.notes = [{ t: 0, d: 1, m: 60, v: 0.8 }];
    P.addClip(p, tr, 4, 4).data.notes = [{ t: 0, d: 1, m: 64, v: 0.8 }];
    const s = JSON.parse(localStorage.getItem('practice.v1')); (s.projects ||= []).push(p); localStorage.setItem('practice.v1', JSON.stringify(s));
  }, NAME);
}
async function openProject(page, melete) {
  await page.reload(); await page.waitForTimeout(1200);
  await melete.tab('tools');
  await melete.click('[data-open-tool="studio"]'); await page.waitForTimeout(1200);
  await melete.click('.tview .stproj'); await page.waitForTimeout(1000);
  await expect(page.locator('.tview .stpl canvas')).toHaveCount(1);
}
const proj = async (melete) => (await melete.projects()).find((x) => x.name === NAME);
// удержать точку холста (мышью, без движения)
async function holdAt(page, x, y, ms = 700) { await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); await page.waitForTimeout(400); }

test('студия: смена темпа с линейки, выделить всё и повторить группу', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await seed(page);
  await openProject(page, melete);
  await expect(page.locator('.tview #stbpm')).toHaveText('120');
  const cv = await page.locator('.tview .stpl canvas').boundingBox();
  const pxb = Math.max(10, Math.min(48, (cv.width - 56) / 32)); // 8 тактов в кадре (масштаб по умолчанию)
  // удержать линейку у 3-го такта → меню: маркер, смена темпа…
  await holdAt(page, cv.x + 56 + 8 * pxb + 3, cv.y + 15);
  await expect(page.locator('.hmenu')).toHaveCount(1);
  await page.locator('.hmenu button').nth(1).click(); await page.waitForTimeout(500);
  await expect(page.locator('.sheet [data-tsd="-10"]')).toHaveCount(1);
  await page.locator('.sheet [data-tsd="-10"]').click(); await page.waitForTimeout(150);
  await page.locator('.sheet [data-tsd="-10"]').click(); await page.waitForTimeout(150);
  await expect(page.locator('.sheet [data-tsv]')).toHaveText('100');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  expect((await proj(melete)).tempo).toEqual([{ t: 8, bpm: 100 }]);
  expect((await proj(melete)).bpm).toBe(120); // начальный темп не тронут
  // в настройках проекта — строка смены темпа; «+» — ещё одна с курсора
  await page.locator('.tview [data-x="settings"]').click(); await page.waitForTimeout(500);
  await expect(page.locator('.sheet [data-tpx="8"]')).toHaveCount(1);
  await page.locator('.sheet [data-tp="8"][data-d="1"]').click(); await page.waitForTimeout(200);
  expect((await proj(melete)).tempo).toEqual([{ t: 8, bpm: 101 }]);
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  // удержать пустое место на дорожке нот (13-я доля) → «Выделить всё» → полоса действий: 2 клипа → повторить группу
  const rows = (await proj(melete)).tracks.map((t) => t.kind), ni = rows.indexOf('notes');
  await holdAt(page, cv.x + 56 + 13 * pxb, cv.y + 30 + ni * 64 + 32);
  await expect(page.locator('.hmenu')).toHaveCount(1);
  await page.locator('.hmenu button').last().click(); await page.waitForTimeout(400);
  await expect(page.locator('.tview #stsel .stseln')).toHaveText('2');
  await page.locator('.tview #stsel [data-sb="dup"]').click(); await page.waitForTimeout(400);
  const ats = (await proj(melete)).clips.map((c) => c.at).sort((a, b) => a - b);
  expect(ats).toEqual([0, 4, 8, 12]); // группа целиком — следом за собой
  await expect(page.locator('.tview #stsel .stseln')).toHaveText('2'); // выделены копии
  expect(errors).toEqual([]);
});

test('студия: сведение в MP3 — файл в медиатеке', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await seed(page);
  await openProject(page, melete);
  await page.locator('.tview [data-x="settings"]').click(); await page.waitForTimeout(500);
  await page.locator('.sheet [data-x2="export"]').click(); await page.waitForTimeout(700);
  await expect(page.locator('.hmenu')).toHaveCount(1);
  await page.locator('.hmenu button').nth(1).click(); // «Свести в MP3»
  await expect.poll(() => page.evaluate(() => window.__melete.files.list('audio').filter((f) => f.type === 'audio/mpeg' && /\.mp3$/.test(f.name)).length), { timeout: 45000 }).toBe(1);
  const f = await page.evaluate(async () => { const r = window.__melete.files.list('audio').find((x) => x.type === 'audio/mpeg'); const full = window.__melete.files.get(r.id); const u = new Uint8Array(await full.blob.slice(0, 4).arrayBuffer()); return { size: full.blob.size, head: [...u] }; });
  expect(f.size).toBeGreaterThan(10000);
  expect(f.head[0] === 0xff || (f.head[0] === 0x49 && f.head[1] === 0x44)).toBe(true); // кадр MP3 или ID3
  expect(errors).toEqual([]);
});
