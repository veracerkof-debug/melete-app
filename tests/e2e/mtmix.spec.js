// Вид «Дорожки» мультитрека (mtmix.js): строки по классам, наборы, M и S, панорама, свой набор
import { test, expect } from './melete.js';

test('мультитрек: наборы по классам, M, S, панорама', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { autoStems: 'off', autoAna: false } });
  await page.evaluate(async () => {
    const { createFiles } = await import('/src/core/files.js'); const { encodeWav } = await import('/src/audio/voicefx.js');
    const f = createFiles(); await f.ready;
    const SR = 8000, N = SR * 2, x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / SR);
    const blob = () => new Blob([encodeWav([x, x], SR)], { type: 'audio/wav' });
    const pk = Array.from({ length: 60 }, (_, i) => 0.3 + 0.7 * Math.abs(Math.sin(i / 5)));
    await f.add({ id: 'mt1', name: 'Song.wav', size: 1, type: 'audio/wav', kind: 'audio', songs: [], created: Date.now(), blob: blob(), dur: 2, mt: { n: 4 } });
    const T = [['mt-drums', 'Drums', 'drums'], ['mt-eg1', 'EG 1', 'guitar'], ['mt-vox', 'Lead', 'vocals'], ['mt-click', 'Click Track', 'click']];
    for (let i = 0; i < T.length; i++) await f.add({ id: 'mts' + i, name: T[i][1] + '.wav', size: 1, type: 'audio/wav', kind: 'audio', songs: [], created: Date.now() + i + 1, blob: blob(), dur: 2, peaks: pk, stem: { src: 'mt1', part: T[i][0], mode: 'mt', mt: true, label: T[i][1], cls: T[i][2], order: i } });
  });
  await melete.free('F', ['audio']);
  await melete.click('[data-x="mlplay"][data-id="mt1"]'); await page.waitForTimeout(1000);
  await melete.click('[data-x="mlopen"]'); await page.waitForTimeout(600);
  await melete.click('[data-x="apv"][data-v="stems"]'); await page.waitForTimeout(600);
  await expect(page.locator('.mtrow')).toHaveCount(4);
  await expect(page.locator('.mtrow[data-cls="guitar"] .mtnt')).toHaveText('EG 1');
  await expect(page.locator('.mtrow .mtwv canvas')).toHaveCount(4); // волна у каждой полосы
  await expect(page.locator('.mtph')).toHaveCount(1); // один бегунок
  // «Без гитар»: гитара выключена, остальное слышно
  await page.locator('[data-mtp="noGtr"]').click(); await page.waitForTimeout(300);
  await expect(page.locator('.mtrow[data-mt="mt-eg1"]')).toHaveClass(/mu/);
  await expect(page.locator('.mtrow[data-mt="mt-drums"]')).not.toHaveClass(/mu/);
  // «Ритм»: ударные и клик слышно, вокал и гитара — нет
  await page.locator('[data-mtp="rhythm"]').click(); await page.waitForTimeout(300);
  await expect(page.locator('.mtrow[data-mt="mt-vox"]')).toHaveClass(/mu/);
  await expect(page.locator('.mtrow[data-mt="mt-click"]')).not.toHaveClass(/mu/);
  await page.locator('[data-mtp="all"]').click(); await page.waitForTimeout(300);
  await expect(page.locator('.mtrow.mu')).toHaveCount(0);
  // M — выкл и обратно
  await page.locator('[data-mtm="mt-drums"]').click();
  await expect(page.locator('.mtrow[data-mt="mt-drums"]')).toHaveClass(/mu/);
  await expect(page.locator('[data-mtm="mt-drums"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-mtm="mt-drums"]').click();
  await expect(page.locator('.mtrow.mu')).toHaveCount(0);
  // S — остальные молчат (sil), снятие возвращает
  await page.locator('[data-mts="mt-vox"]').click();
  await expect(page.locator('.mtrow[data-mt="mt-vox"]')).toHaveClass(/sl/);
  await expect(page.locator('.mtrow.sil')).toHaveCount(3);
  await page.locator('[data-mts="mt-vox"]').click();
  await expect(page.locator('.mtrow.sil')).toHaveCount(0);
  // панорама хранится (с клавиатуры: стрелка вправо у ручки)
  await page.locator('[data-mtpan="mt-vox"]').focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
  const pan = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('practice.v1.tools') || '{}'); return s.audio && s.audio.ppan; });
  expect(JSON.stringify(pan)).toContain('0.2');
  // громкость: смахивание вверх по ручке громкости, двойное касание — 100 %
  await page.evaluate(() => { document.querySelector('[data-mtbox]').scrollTop = 0; }); await page.waitForTimeout(200);
  const fd = page.locator('[data-mtfd="mt-eg1"]'), bb = await fd.boundingBox();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height * 0.6); await page.mouse.down(); await page.mouse.move(bb.x + bb.width / 2, bb.y + 2, { steps: 5 }); await page.mouse.up();
  expect(+(await fd.getAttribute('aria-valuenow'))).toBeGreaterThan(100);
  await page.mouse.dblclick(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(200);
  expect(+(await fd.getAttribute('aria-valuenow'))).toBe(100);
  // перемотка касанием волны: бегунок уходит вправо
  const wv = page.locator('[data-mtwv="mt-drums"]'), wb = await wv.boundingBox(), ph = page.locator('.mtph');
  await page.mouse.click(wb.x + wb.width * 0.75, wb.y + wb.height / 2); await page.waitForTimeout(400);
  const tx = await ph.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41);
  expect(tx).toBeGreaterThan(wb.x + wb.width * 0.5 - 20);
  // добавление дорожки: подходящая по длине — сразу, чужая по длине — вопрос; добавленную можно убрать, исходную — нет
  const tmp = await import('node:fs'), os = await import('node:os'), pth = await import('node:path');
  const mk = (sec, name) => { const sr = 8000, n = sr * sec, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 5) * 8000), 44 + i * 2); const f = pth.join(tmp.mkdtempSync(pth.join(os.tmpdir(), 'mt-')), name); tmp.writeFileSync(f, b); return f; };
  await page.locator('[data-mtadd]').click(); await page.locator('.hmenu button').first().click();
  await page.setInputFiles('[data-mtfile]', mk(2, '07_Synth Pad_Stem.wav')); await page.waitForTimeout(2500);
  await expect(page.locator('.mtrow')).toHaveCount(5);
  await expect(page.locator('.mtrow.add .mtnt')).toHaveText('Synth Pad');
  await expect(page.locator('.mtrow.add')).toHaveAttribute('data-cls', 'keys');
  await page.setInputFiles('[data-mtfile]', mk(9, 'Long one.wav')); await page.waitForTimeout(2000);
  await expect(page.locator('.ask .alert')).toBeVisible(); // длина не та — предупреждение
  await page.locator('.ask [data-k="no"]').click(); await page.waitForTimeout(500);
  await expect(page.locator('.mtrow')).toHaveCount(5);
  await page.locator('.mtrow.add .mtnm').click(); await page.waitForTimeout(300); // у добавленной — меню «Убрать дорожку»
  await expect(page.locator('.hmenu button')).toHaveCount(1);
  await page.locator('.hmenu button').click(); await page.locator('.ask [data-k="yes"]').click(); await page.waitForTimeout(1500);
  await expect(page.locator('.mtrow')).toHaveCount(4);
  await page.locator('.mtrow[data-mt="mt-drums"] .mtnm').click(); await page.waitForTimeout(300);
  await expect(page.locator('.hmenu')).toHaveCount(0); // исходную дорожку отсюда не убрать
  // размер «половина» (если окно есть) — без панорамы не проверяем здесь: компактный вид в юнит-тестах CSS
  expect(errors).toEqual([]);
});

// Сквозной путь: .zip с дорожками → набор в медиатеке → вид «Дорожки» → воспроизведение движком мультитрека, без ошибок
import fs from 'fs'; import os from 'os'; import path from 'path';
import { zipSync } from 'fflate';
function wavBuf(sec = 2, hz = 220) { const sr = 8000, n = sr * sec, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(6000 * Math.sin((2 * Math.PI * hz * i) / sr)), 44 + i * 2); return b; }
test('мультитрек: zip → набор → вид «Дорожки» → играет', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { autoStems: 'off', autoAna: false, upOk: 2 } });
  await melete.free('F', ['audio']); await page.waitForTimeout(1000);
  const names = ['Drums', 'Bass', 'Keys 1', 'Click Track'];
  const z = zipSync(Object.fromEntries(names.map((n, i) => [n + '.wav', new Uint8Array(wavBuf(2, 110 * (i + 1)))])));
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mt-')), 'Test Song-Band-E major-74.00bpm.zip'); fs.writeFileSync(f, Buffer.from(z));
  const fc = page.waitForEvent('filechooser'); await page.locator('.session [data-x="aadd"]').first().click(); await (await fc).setFiles(f);
  await page.waitForTimeout(4000);
  const info = await page.evaluate(() => { const app = window.__melete || window.app; const L = app.files.list('audio'); return { main: L.filter((r) => !r.stem).map((r) => r.name + '|' + !!r.mt), stems: L.filter((r) => r.stem && r.stem.mode === 'mt').length }; });
  expect(info.stems).toBe(4); expect(info.main.length).toBe(1); expect(info.main[0]).toMatch(/true$/);
  const id = await page.evaluate(() => { const app = window.__melete || window.app; return app.files.list('audio').find((r) => r.mt).id; });
  await melete.click('[data-x="mlplay"][data-id="' + id + '"]'); await page.waitForTimeout(1200);
  await melete.click('[data-x="mlopen"]'); await page.waitForTimeout(600);
  await melete.click('[data-x="apv"][data-v="stems"]'); await page.waitForTimeout(800);
  await expect(page.locator('.mtrow')).toHaveCount(4);
  await page.locator('[data-x="aplay"]').first().click().catch(() => {}); await page.waitForTimeout(1500);
  await page.locator('[data-mtp="rhythm"]').click(); await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});
