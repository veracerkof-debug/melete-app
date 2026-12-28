// Сцена, замечания автора 28.12.2026: верхний ряд без наложений, шторка тональности, играющая клавиша пэда без жирной черты
import { test, expect } from './melete.js';

const wav = () => { const n = 8000 * 8, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); return [...b]; };
const shot = (page, n) => (process.env.SHOTDIR ? page.screenshot({ path: process.env.SHOTDIR + '/' + n + '.png' }) : null);

async function open(page, melete, ukey) {
  await page.setViewportSize({ width: 412, height: 906 });
  await melete.open({ songs: [{ id: 's1', title: 'Test', key: 'G', targetBpm: 140, notes: '[Am]Example of text one', created: Date.now() }] });
  await page.evaluate(async ([bytes, ukey]) => {
    const app = window.__melete; await app.files.ready;
    await app.files.add({ id: 'plx', name: '1moment - A moment In his Presence.wav', type: 'audio/wav', kind: 'audio', blob: new Blob([new Uint8Array(bytes)], { type: 'audio/wav' }), dur: 8, ...(ukey ? { ukey } : {}), keyTried: true, created: Date.now() });
    localStorage.setItem('melete.stage.player', 'plx');
    app.output.candidates = () => [{}]; // есть другое устройство — в верхнем ряду кнопка «Вывод»
  }, [wav(), ukey]);
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(600);
  await page.click('[data-sgw="s1"]'); await page.click('[data-sgwgo]'); await page.waitForTimeout(3000);
}

test('сцена: в верхнем ряду ничего не накладывается, с кнопкой «Вывод» тоже', async ({ page, melete, errors }) => {
  await open(page, melete, 'A');
  await expect(page.locator('.sgtop .outbtn')).toHaveCount(1);
  for (const w of [360, 390, 412, 800]) {
    await page.setViewportSize({ width: w, height: 906 }); await page.waitForTimeout(200);
    const r = await page.locator('.sgtop button').evaluateAll((a) => a.map((e) => { const b = e.getBoundingClientRect(), m = e.closest('.sgmid'), c = m ? m.getBoundingClientRect() : null; return { n: e.className, l: b.left, r: c ? Math.min(b.right, c.right) : b.right, w: b.width }; }));
    r.forEach((b, i) => { expect(b.r, w + ' ' + b.n).toBeLessThanOrEqual(w); expect(b.w, w + ' ' + b.n).toBeGreaterThanOrEqual(38); if (i) expect(b.l, w + ' px: ' + b.n + ' поверх ' + r[i - 1].n).toBeGreaterThanOrEqual(r[i - 1].r - 0.5); });
    const chm = await page.locator('.sgchm').evaluate((e) => e.getBoundingClientRect().right - e.closest('.sgmid').getBoundingClientRect().right);
    expect(await page.locator('.sgchm').evaluate((e) => e.scrollWidth - e.clientWidth), w + ' px: подпись аккордов обрезана').toBeLessThanOrEqual(0);
    expect(chm, w + ' px: кнопка аккордов обрезана').toBeLessThanOrEqual(0.5);
    await shot(page, 'top' + w);
  }
  await page.setViewportSize({ width: 412, height: 906 });
  // строка «Что звучит» — над клавишами, а не поверх верхнего ряда (одноимённый класс медиатеки уносил её в угол)
  await page.evaluate(() => import('/src/modules/audio/media.css'));
  const nb = await page.locator('.sgnow').boundingBox(), kb = await page.locator('.sgkeys').boundingBox();
  expect(nb.y).toBeGreaterThan(kb.y - 40);
  await page.locator('.sgkey').nth(2).click(); await page.waitForTimeout(500);
  await expect(page.locator('.sgkey.on')).toHaveCount(1);
  expect(await page.locator('.sgkey.on').evaluate((e) => getComputedStyle(e).boxShadow)).toBe('none');
  await shot(page, 'pad');
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(300); await shot(page, 'land');
  expect(errors).toEqual([]);
});

test('сцена: тональность записи — касанием и по полутону; запись в D♭ тоже сдвигается', async ({ page, melete, errors }) => {
  await open(page, melete, 'D♭'); // бемольное имя из определения: раньше шторка его не узнавала, сдвиг не работал
  const shift = () => page.evaluate(() => window.__melete.files.get('plx').stageShift || 0);
  await page.click('[data-sgpl="key"]'); await page.waitForTimeout(500);
  await expect(page.locator('.kgnow b')).toHaveText('C♯');
  await shot(page, 'key0');
  await page.click('[data-ukto="E♭"]'); expect(await shift()).toBe(2);
  await expect(page.locator('.kgnow b')).toHaveText('E♭');
  await page.click('[data-uksh="-1"]'); expect(await shift()).toBe(1);
  await expect(page.locator('[data-ukto="D"]')).toHaveAttribute('aria-pressed', 'true');
  await shot(page, 'key1');
  await page.click('[data-ukto0]'); expect(await shift()).toBe(0);
  // исходная тональность — свёрнута, раскрывается касанием
  await expect(page.locator('[data-uk]')).toHaveCount(0);
  await page.click('[data-uksrc]'); await page.waitForTimeout(200);
  await page.click('[data-uk="A"]'); await page.click('[data-ukm="1"]'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__melete.files.get('plx').ukey)).toBe('Am');
  await expect(page.locator('.kgnow b')).toHaveText('Am');
  await shot(page, 'key2');
  await page.click('[data-close]'); await page.waitForTimeout(400);
  await expect(page.locator('[data-sgpl="key"]')).toHaveText('Am');
  expect(errors).toEqual([]);
});

test('сцена: тональность записи неизвестна — выбор раскрыт сразу; тональность песни — та же шторка', async ({ page, melete, errors }) => {
  await open(page, melete, '');
  await page.click('[data-sgpl="key"]'); await page.waitForTimeout(500);
  await expect(page.locator('[data-ukdet]')).toBeVisible();
  await expect(page.locator('[data-ukto]')).toHaveCount(0);
  await shot(page, 'key3');
  await page.click('[data-uk="F"]'); await expect(page.locator('.kgnow b')).toHaveText('F');
  await page.click('[data-close]'); await page.waitForTimeout(400);
  await page.click('[data-sg="key"]'); await page.waitForTimeout(500);
  await expect(page.locator('.kgnow b')).toHaveText('G');
  await page.click('[data-sgst="tr"][data-d="1"]'); await expect(page.locator('.kgnow b')).toHaveText('A♭');
  await page.click('[data-sgkr="2"]'); await expect(page.locator('.kgnow b')).toHaveText('D');
  await shot(page, 'song');
  await page.click('[data-close]'); await page.waitForTimeout(400);
  await expect(page.locator('[data-sg="key"]')).toContainText('D');
  expect(errors).toEqual([]);
});
