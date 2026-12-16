// Карточка песни: удержать плитку текста / инфо — правка на месте, ✓ сохраняет (29.11.2026)
import { test, expect } from './melete.js';
test('песня: удержание плитки текста и инфо — правка на месте', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [{ id: 'q0', title: 'Альфа', notes: 'Am F C G', created: Date.now() }] });
  await page.evaluate(() => { const b = [...document.querySelectorAll('[data-tab="library"], [data-go="library"]')][0]; b && b.click(); });
  await page.waitForTimeout(600);
  // нажатие песни на телефоне ведёт в практику (01.12.2026); карточка открывается напрямую
  await page.evaluate(() => window.__melete.go('library', 'q0')); await page.waitForTimeout(500);
  const hold = async (sel) => { const b = await page.locator(sel).first().boundingBox(); await page.mouse.move(b.x + 40, b.y + 20); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up(); await page.waitForTimeout(300); };
  await hold('[data-edtext]');
  await page.fill('[data-ed-ta]', 'Dm G C');
  await page.click('[data-ed-ok]'); await page.waitForTimeout(400);
  await expect(page.locator('.matrow[data-mat-i="0"]')).toContainText('Dm G C');
  await hold('[data-edinfo]');
  await page.fill('[data-f="currentBpm"]', '90');
  await page.fill('[data-f="title"]', 'Омега');
  await page.click('[data-ed-ok]'); await page.waitForTimeout(400);
  await expect(page.locator('.large')).toContainText('Омега');
  await expect(page.locator('.shero')).toContainText('90');
  await hold('[data-edtext]');
  await page.fill('[data-ed-ta]', 'отмена');
  await page.click('[data-ed-no]'); await page.waitForTimeout(300);
  await expect(page.locator('.matrow[data-mat-i="0"]')).toContainText('Dm G C');
  expect(errors).toEqual([]);
});

// Файл, выбранный в форме песни «для анализа», ложится и в медиатеку, и в эту песню (01.12.2026)
test('песня: аудио из формы попадает в медиатеку и в песню', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { autoStems: 'off', autoAna: false }, songs: [{ id: 'q1', title: 'Песня', created: Date.now() }] });
  await page.evaluate((id) => window.__melete.go ? window.__melete.go('library', id) : null, 'q1');
  await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelector('[data-edit]') && document.querySelector('[data-edit]').click());
  await page.waitForTimeout(500);
  const wav = Buffer.alloc(44 + 4000); wav.write('RIFF', 0); wav.writeUInt32LE(36 + 4000, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(4000, 40);
  await page.setInputFiles('[data-anfile]', { name: 'take.wav', mimeType: 'audio/wav', buffer: wav });
  await page.waitForTimeout(1500);
  const got = await page.evaluate(() => { const f = window.__melete.files.list('audio').find((r) => r.name === 'take'); return f ? { songs: f.songs, size: f.blob.size } : null; });
  expect(got).toEqual({ songs: ['q1'], size: wav.length });
  expect(errors.filter((e) => !/decod|analy|Unable/i.test(e))).toEqual([]);
});
