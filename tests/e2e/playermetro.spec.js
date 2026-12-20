// Разбор экранов 14.12.2026: плеер — параметры одной строкой (скорость · тональность · «Параметры»), остальное в шторке;
// метроном — под колесом два ряда, режимы и сигналы плашками на колесе, тренер — три крутилки, дробления в ⚙ нет,
// сигнал без звука — в «Настройки → Звук» (тот же ключ device.metro.sig); тюнер — абзац про колки один раз
import { test, expect } from './melete.js';

test('метроном: два ряда под колесом, плашки на колесе, тренер крутилками, сигнал без звука в настройках', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ tools: { metro: { sig: { vibe: true } } } });
  await melete.free('F', ['metro']);
  await page.waitForTimeout(500);
  // под колесом нет строки меток и строки значков сигналов; значок вибрации — плашкой на колесе
  expect(await melete.count('.mside .barct, .mside .msig')).toBe(0);
  expect(await melete.count('.mwheel .mchips .msigc .msi')).toBe(1);
  expect(await page.evaluate(() => document.querySelector('#barct').hidden)).toBe(true); // режимов нет и метроном молчит — плашки режима не видно
  // ⚙: дробления и сигналов нет (дробление — плиткой на экране, сигналы — в настройках), есть переход в «Звук»
  await melete.click('[data-s="more"]'); await page.waitForTimeout(500);
  expect(await melete.count('.sheet [data-seg="sub2"]')).toBe(0);
  expect(await melete.count('.sheet [data-sigc], .sheet [data-sw^="sig_"]')).toBe(0);
  expect(await melete.count('.sheet [data-sigopen]')).toBe(1);
  // тренер: три крутилки вместо степперов
  await melete.click('.sheet [data-sw="tr"]'); await page.waitForTimeout(400);
  expect(await melete.count('.sheet .knob[data-mk]')).toBe(3);
  expect(await melete.count('.sheet [data-step="tstep"], .sheet [data-step="tevery"], .sheet [data-step="tmax"]')).toBe(0);
  await page.focus('.sheet .knob[data-mk="tstep"]');
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(400);
  expect((await melete.settings()).metro.trainer.step).toBe(3);
  await expect(page.locator('.sheet #mk-tstep')).toContainText('+3');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  // включённый режим — плашкой на колесе; касание — ⚙ на этом режиме
  await expect(page.locator('#barct')).toBeVisible();
  await expect(page.locator('#barct')).toContainText('Тренер +3');
  await melete.click('#barct'); await page.waitForTimeout(500);
  expect(await melete.count('.sheet .knob[data-mk]')).toBe(3);
  // свинг без дробления в ⚙: включение ставит восьмые
  await melete.click('.sheet [data-sw="swing"]'); await page.waitForTimeout(400);
  const m = (await melete.settings()).metro;
  expect([m.sub, m.swing]).toEqual([2, true]);
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  await expect(page.locator('#barct')).toContainText('Свинг');
  // плашка сигналов — «Настройки → Звук»: тот же ключ, что у метронома и сцены
  await melete.click('.mchips .msigc'); await page.waitForTimeout(700);
  await expect(page.locator('#panelLayer [data-sigbox]')).toBeVisible();
  expect(await melete.count('#panelLayer [data-sigc]')).toBe(0);
  await melete.click('#panelLayer [data-sigsw="flash"]'); await page.waitForTimeout(400);
  expect((await melete.toolsNow()).metro.sig).toMatchObject({ flash: true, vibe: true });
  expect(await melete.count('#panelLayer [data-sigc="strong"]')).toBeGreaterThan(0);
  await melete.click('#panelLayer [data-act="pclose"]'); await page.waitForTimeout(600);
  expect(await melete.count('.mwheel .mchips .msigc .msi')).toBe(2);
  expect(errors).toEqual([]);
});

test('плеер: скорость · тональность · «Параметры» одной строкой; щелчки, ускорение и ступени — в шторке', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { autoStems: 'off', autoAna: false } });
  await page.evaluate(async () => {
    const { createFiles } = await import('/src/core/files.js'); const { encodeWav } = await import('/src/audio/voicefx.js');
    const f = createFiles(); await f.ready;
    const SR = 44100, N = SR * 6, x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = 0.3 * Math.sin((2 * Math.PI * 220 * i) / SR);
    await f.add({ id: 'pm1', name: 'tone.wav', size: 1, type: 'audio/wav', kind: 'audio', songs: [], created: Date.now(), blob: new Blob([encodeWav([x, x], SR)], { type: 'audio/wav' }), dur: 6 });
  });
  await melete.free('F', ['audio']);
  await melete.click('[data-x="mlplay"][data-id="pm1"]'); await page.waitForTimeout(1500);
  await melete.click('[data-x="mlopen"]'); await page.waitForTimeout(800);
  // одна строка параметров: «−  100 %  +», «♭ 0 ♯», «Параметры»; отдельной второй строки нет
  expect(await melete.count('.mcard.av .arow2')).toBe(1);
  expect(await melete.count('.arow2 #ratev')).toBe(1);
  expect(await melete.count('.arow2 #keyv')).toBe(1);
  expect(await melete.count('.arow2 [data-x="aparams"]')).toBe(1);
  expect(await melete.count('.arow2 [data-x="aclick"], .arow2 [data-x="astep"]')).toBe(0);
  // шторка: ускорение A–B (переключатель) и четыре ступени скорости крутилками
  await melete.click('[data-x="aparams"]'); await page.waitForTimeout(500);
  expect(await melete.count('.sheet .knob[data-prk]')).toBe(4);
  await melete.click('.sheet [data-sw="pstep"]'); await page.waitForTimeout(400);
  await page.focus('.sheet .knob[data-prk="3"]');
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(400);
  expect((await melete.toolsNow()).audio.rates).toEqual([0.5, 0.75, 0.9, 0.95]);
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  // что-то из шторки включено — кнопка подсвечена
  expect(await page.evaluate(() => document.querySelector('[data-x="aparams"]').classList.contains('act'))).toBe(true);
  // касание значения скорости — следующая ступень по кругу (как раньше)
  const v0 = await melete.text('#ratev');
  await melete.click('#ratev'); await page.waitForTimeout(300);
  expect(await melete.text('#ratev')).not.toBe(v0);
  expect(errors).toEqual([]);
});

test('тюнер: абзац про колки — один раз, как подсказка', async ({ page, melete }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.tab('tools'); await melete.click('[data-open-tool="tuner"]'); await page.waitForTimeout(1200);
  await expect(page.locator('.tclean .twarn')).toHaveCount(1);
  // отметка «показано» — в настройках тюнера на устройстве (warnSeen; при слиянии 15.12 осталась она, а не helpOnce) — 20.12.2026
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1.tools') || '{}').tuner?.warnSeen)).toBe(true);
  await page.reload(); await page.waitForTimeout(1200);
  await melete.tab('tools'); await melete.click('[data-open-tool="tuner"]'); await page.waitForTimeout(1200);
  await expect(page.locator('.tclean')).toHaveCount(1);
  await expect(page.locator('.tclean .twarn')).toHaveCount(0);
});
