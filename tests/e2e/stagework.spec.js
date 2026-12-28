// «Сцена — один экран» (слово автора 22.11.2026): без события, сет-лист на экране, темп, барабанные пэды с залом и эхом, замок, «стоп всё»
import { test, expect } from './melete.js';

test('рабочая сцена: без события, список песен, темп, пэды, замок, стоп всё', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const songs = [{ id: 's1', title: 'Первая', key: 'C', targetBpm: 96, notes: 'C   G\nСлова раз', created: Date.now() }, { id: 's2', title: 'Вторая', key: 'G', targetBpm: 120, notes: 'G   D\nСлова два', created: Date.now() }, { id: 's3', title: 'Третья', created: Date.now() }];
  await melete.open({ songs });
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(600);
  // событий нет — выбор состава рабочего сет-листа
  await page.click('[data-sgw="s1"]'); await page.click('[data-sgw="s2"]'); await page.waitForTimeout(200);
  await page.click('[data-sgwgo]'); await page.waitForTimeout(800);
  await expect(page.locator('.stage')).toHaveCount(1);
  expect(await melete.text('.sgsong.cur b')).toBe('Первая');
  await page.waitForTimeout(3000); // плашка веб-версии уходит
  // список программы на экране: касание строки — прыжок к песне
  await page.click('.sgsong[data-sgreel="1"]'); await page.waitForTimeout(500);
  expect(await melete.text('.sgsong.cur b')).toBe('Вторая');
  // темп: +1; цифры темпа — кнопка метронома (касание включает и выключает)
  const bpm = () => page.evaluate(() => +document.querySelector('.sgbpm b').textContent);
  const b0 = await bpm(); expect(b0).toBe(120);
  await page.click('[data-sgbpm="1"]'); await page.waitForTimeout(200);
  expect(await bpm()).toBe(121);
  await page.locator('.sgbpm').dispatchEvent('pointerdown', { pointerId: 5, isPrimary: true, clientY: 300 });
  await page.locator('.sgbpm').dispatchEvent('pointerup', { pointerId: 5, isPrimary: true, clientY: 300 });
  await page.waitForTimeout(300);
  await expect(page.locator('.sgbpm.on')).toHaveCount(1);
  await page.locator('.sgbpm').dispatchEvent('pointerdown', { pointerId: 5, isPrimary: true, clientY: 300 });
  await page.locator('.sgbpm').dispatchEvent('pointerup', { pointerId: 5, isPrimary: true, clientY: 300 });
  await page.waitForTimeout(300);
  await expect(page.locator('.sgbpm.on')).toHaveCount(0);
  // барабанные пэды: восемь, касание — удар (подсветка), ползунки пространства и эха
  await expect(page.locator('.sgpad[data-pad]')).toHaveCount(8);
  await page.locator('.sgpad.p-kickw').dispatchEvent('pointerdown', { pointerId: 7, isPrimary: true });
  await page.waitForTimeout(150);
  await expect(page.locator('.sgpad.p-kickw.hit')).toHaveCount(1);
  for (const i of [1, 2, 4, 7]) { await page.locator('.sgpad[data-pad]').nth(i).dispatchEvent('pointerdown', { pointerId: 7, isPrimary: true }); await page.waitForTimeout(60); }
  // пространство и эхо — не на экране: удержать драм-пэд (слово автора 26.11.2026); по умолчанию эхо выключено
  await expect(page.locator('[data-fx="space"]')).toHaveCount(0);
  await melete.hold('.sgpad.p-kickw', 700); await page.waitForTimeout(400);
  for (const [k, v] of [['space', 90], ['echo', 70]]) await page.locator('.sheet [data-pf="' + k + '"]').evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  expect(await page.evaluate(() => sessionStorage.getItem('melete.stage.space'))).toBe('0.9');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  const shot = process.env.ED_SHOTS; if (shot) await page.screenshot({ path: shot + '/stage.png' });
  // инструменты постоянные: панель звуков всегда на экране
  await expect(page.locator('.sgpad[data-pad]').first()).toBeVisible();
  // замок: касания игнорируются, снимается удержанием
  await page.click('.stage [data-sg="more"]'); await page.waitForTimeout(300); await page.locator('.hmenu button', { hasText: 'Заблокировать экран' }).click(); await page.waitForTimeout(200);
  await expect(page.locator('.sglock')).toHaveCount(1);
  await page.click('.sglock', { force: true, position: { x: 20, y: 20 } }); // игнорируется
  expect(await melete.text('.sgsong.cur b')).toBe('Вторая');
  await melete.hold('[data-sgunlock]', 900); await page.waitForTimeout(300);
  await expect(page.locator('.sglock')).toHaveCount(0);
  // старт и «Выключить всё» — красная кнопка в верхнем ряду (слово автора 20.12.2026), одна на сцене
  await expect(page.locator('.sgtop [data-sg="panic"]')).toHaveCount(1); // тихо — на месте, но блёклая
  await expect(page.locator('.sgtop .sgstop.on')).toHaveCount(0);
  await page.keyboard.press('Space'); await page.waitForTimeout(800); // старт песни — пробел
  await expect(page.locator('[data-sg="panic"]')).toHaveCount(1);
  await expect(page.locator('.sgtop .sgstop.on')).toHaveCount(1); // звучит — горит
  await expect(page.locator('.sgbar button')).toHaveCount(0); // внизу только крутилки: ни стопа, ни ▶ (слово автора 28.12.2026)
  await page.click('[data-sg="panic"]'); await page.waitForTimeout(1600); // касание — всё затухает
  await expect(page.locator('.sgbpm.on')).toHaveCount(0);
  // тихо — запуск песни есть в «⋯»
  await expect(page.locator('.sgtop .sgstop.on')).toHaveCount(0);
  await page.click('.stage [data-sg="more"]'); await page.waitForTimeout(300); await page.locator('.hmenu button', { hasText: 'Начать песню' }).click(); await page.waitForTimeout(800);
  await expect(page.locator('.sgtop .sgstop.on')).toHaveCount(1);
  await melete.hold('[data-sg="panic"]', 800); await page.waitForTimeout(300); // удержание — тишина сразу, без затухания
  await expect(page.locator('.sgtop .sgstop.on')).toHaveCount(0);
  await expect(page.locator('.sgbpm.on')).toHaveCount(0);
  // состав рабочего сет-листа сохранён в настройках
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).settings.stageWork.songs)).toEqual(['s1', 's2']);
  expect(errors).toEqual([]);
});

test('сцена без песен: метроном одной кнопкой, пэд по клавишам, «Звуки» с ударными', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [] });
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(600);
  if (await page.locator('[data-sgwgo]').count()) await page.click('[data-sgwgo]');
  await page.waitForTimeout(800);
  await expect(page.locator('.stage')).toHaveCount(1);
  expect(await melete.text('.sghead b')).toBeTruthy();
  // плеер: шторка открывается, в «Уровнях» есть своя строка
  await expect(page.locator('.sgplayer')).toBeVisible(); await expect(page.locator('[data-sgplseek]')).toBeVisible();
  await page.click('[data-sgpl="pick"]'); await expect(page.locator('.sheet')).toBeVisible(); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await expect(page.locator('[data-sgt="mix"], [data-sgt="view"], [data-sgt="pad"]')).toHaveCount(0); // кнопок «Уровни», «Список», «Пэд» больше нет
  // клавиши пэда видны сразу; касание — звучит, повторное по той же — стоп
  await expect(page.locator('.sgkey')).toHaveCount(12);
  const tap = async (sel) => { await page.locator(sel).dispatchEvent('pointerdown', { pointerId: 3, isPrimary: true, clientX: 100, clientY: 100 }); await page.locator(sel).dispatchEvent('pointerup', { pointerId: 3, isPrimary: true, clientX: 100, clientY: 100 }); await page.waitForTimeout(300); };
  await tap('[data-sgk="7"]');
  await expect(page.locator('.sgkey.on')).toHaveCount(1);
  // звуки: готовый банк «Ударные» — восемь падов, касание подсвечивает
  await expect(page.locator('.sgpad[data-pad]')).toHaveCount(8);
  await page.locator('.sgpad.p-snare').dispatchEvent('pointerdown', { pointerId: 9, isPrimary: true });
  await page.waitForTimeout(120);
  await expect(page.locator('.sgpad.p-snare.hit')).toHaveCount(1);
  // метроном и пэд вместе; «стоп всё» гасит
  await tap('.sgbpm');
  await expect(page.locator('.sgbpm.on')).toHaveCount(1);
  await page.click('[data-sg="panic"]'); await page.waitForTimeout(500);
  await expect(page.locator('.sgbpm.on')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('сцена: панель табов — файл песни рисуется на сцене, щипок-масштаб без ошибок', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const songs = [{ id: 's1', title: 'С табами', key: 'C', targetBpm: 90, notes: 'C   G\nСлова', created: Date.now() }, { id: 's2', title: 'Без табов', key: 'G', targetBpm: 100, notes: 'Слова', created: Date.now() }];
  await melete.open({ songs });
  await page.evaluate(async () => {
    const tab = ['e|-----0-----0---|', 'B|---1-----1-----|', 'G|-0-------0-----|', 'D|---------------|', 'A|---------------|', 'E|---------------|'].join('\n');
    await window.__melete.files.add({ id: 'tb1', kind: 'tab', name: 'riff.txt', blob: new Blob([tab], { type: 'text/plain' }), size: tab.length, songs: ['s1'], fmt: 'ascii', det: 'ascii', created: Date.now() });
  });
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(600);
  await page.click('[data-sgw="s1"]'); await page.click('[data-sgw="s2"]'); await page.click('[data-sgwgo]'); await page.waitForTimeout(800);
  await expect(page.locator('[data-sgt="tab"]')).toHaveCount(1); // у первой песни есть табы
  await page.click('[data-sgt="tab"]');
  await expect(page.locator('.sgscore')).toHaveCount(1);
  await expect(page.locator('.sgsurfhost svg, .sgscoretxt').first()).toBeVisible({ timeout: 30_000 });
  // следующая песня без табов — панель уходит, чип скрыт
  await page.click('.sgsong:not(.cur)'); await page.waitForTimeout(500);
  await expect(page.locator('[data-sgt="tab"]')).toHaveCount(0);
  await expect(page.locator('.sgscore')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('сцена: крутилки громкости по источникам и жест вверх-вниз по экрану — программа вкл/выкл', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [] });
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(600);
  if (await page.locator('[data-sgwgo]').count()) await page.click('[data-sgwgo]');
  await page.waitForTimeout(800);
  // внизу — крутилки (слово автора 20.12.2026: «Крутилки вообще должны заменить панель звука»): «Общая» слева и самая большая,
  // остальные уровни прежней шторки — одной строкой, листаются вбок; шторки «Звук» больше нет
  await expect(page.locator('[data-sgall], .sgbar input[type="range"]')).toHaveCount(0); // фейдеров нет
  await expect(page.locator('[data-sg="mix"], [data-sgt="mix"], .sgmixb')).toHaveCount(0); // кнопки «Звук» и шторки «Уровни» нет
  expect(await page.locator('.sgbar [data-sgkn]').evaluateAll((a) => a.map((e) => e.dataset.sgkn))).toEqual(['all', 'media', 'pad', 'sounds', 'metro', 'arp', 'glide']);
  await expect(page.locator('.sgbar .sgkn.main [data-sgkn="all"]')).toHaveCount(1);
  await expect(page.locator('.sgbar .sgkscroll [data-sgkn="all"]')).toHaveCount(0); // «Общая» не листается
  const kAll = page.locator('.sgbar [data-sgkn="all"]'), kv = async () => +(await kAll.getAttribute('aria-valuenow'));
  const kb = await kAll.boundingBox();
  for (const k of ['media', 'pad', 'sounds', 'metro', 'arp', 'glide']) { // «Общая» — самая большая из всех, заметно
    const o = await page.locator('.sgbar [data-sgkn="' + k + '"]').boundingBox();
    expect(kb.width, k).toBeGreaterThan(o.width * 1.3); expect(kb.height, k).toBeGreaterThan(o.height * 1.3);
  }
  // в 390 px помещаются все крутилки, без прокрутки (28.12.2026)
  const bar = await page.locator('.sgbar').boundingBox(); expect(bar.x + bar.width).toBeLessThanOrEqual(391);
  for (const w of [360, 390, 412]) {
    await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(150);
    const r = await page.locator('.sgbar [data-sgkn]').evaluateAll((a) => a.map((e) => { const b = e.getBoundingClientRect(); return [b.left, b.right, b.width]; }));
    r.forEach((b, i) => { expect(b[2]).toBeGreaterThanOrEqual(34); expect(b[1]).toBeLessThanOrEqual(w); if (i) expect(b[0], w + ' px, крутилка ' + i).toBeGreaterThanOrEqual(r[i - 1][1]); });
  }
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(150);
  const before = await kv();
  await kAll.click(); await page.waitForTimeout(100); expect(await kv()).toBe(before); // касание ничего не меняет
  const cx = kb.x + kb.width / 2, cy = kb.y + kb.height / 2; // влево по кругу — тише
  await page.mouse.move(cx, cy); await page.mouse.down();
  for (let i = 1; i <= 10; i++) { await page.mouse.move(cx - i * 10, cy + 1); await page.waitForTimeout(20); }
  await page.mouse.up(); await page.waitForTimeout(150);
  expect(await kv()).toBeLessThan(before);
  // в любую сторону (слово автора 28.12.2026): вверх — громче, вниз — тише, по диагонали вверх-влево — тоже громче
  for (const [dx, dy, sign] of [[0, -60, 1], [0, 60, -1], [-35, -60, 1], [50, 0, 1], [0, 50, -1]]) {
    const v = await kv();
    await page.mouse.move(cx, cy); await page.mouse.down();
    for (let i = 1; i <= 10; i++) { await page.mouse.move(cx + dx * i / 10, cy + dy * i / 10); await page.waitForTimeout(10); }
    await page.mouse.up(); await page.waitForTimeout(80);
    expect(Math.sign(await kv() - v), dx + ',' + dy).toBe(sign);
  }
  await kAll.focus(); await page.keyboard.press('Shift+ArrowUp'); await page.waitForTimeout(100); // стрелки — шаг
  const afterKey = await kv();
  await kAll.focus(); for (let i = 0; i < 20; i++) await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowUp'); await page.keyboard.press('Shift+ArrowUp'); await page.keyboard.press('Shift+ArrowUp'); await page.keyboard.press('Shift+ArrowUp');
  expect(await kv()).toBe(40); expect(afterKey).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__melete.store.state.settings.stageMix.all)).toBe(40);
  // «Клик», «Арп», «Глайд» — тоже в полосе (были в шторке): шаг стрелкой меняет то же значение
  const mv = async (k) => +(await page.locator('.sgbar [data-sgkn="' + k + '"]').getAttribute('aria-valuenow'));
  const m0 = await mv('metro');
  await page.locator('.sgbar [data-sgkn="metro"]').focus(); await page.keyboard.press('Shift+ArrowDown'); await page.waitForTimeout(100);
  expect(await mv('metro')).toBe(Math.max(0, m0 - 10));
  expect(await page.evaluate(() => window.__melete.store.state.settings.stageMix.metro)).toBe(Math.max(0, m0 - 10));
  const a0 = await mv('arp');
  await page.locator('.sgbar [data-sgkn="arp"]').focus(); await page.keyboard.press('Shift+ArrowDown'); await page.waitForTimeout(100);
  expect(await mv('arp')).toBe(Math.max(0, a0 - 10));
  // сброс уровней — в «⋯»
  await page.click('.stage [data-sg="more"]'); await page.waitForTimeout(300);
  await page.locator('.hmenu button', { hasText: 'Громкости как в приложении' }).click(); await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__melete.store.state.settings.stageMix.metro)).toBeUndefined();
  expect(await kv()).toBe(100);
  await kAll.focus(); for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowDown'); // снова 40 — ниже жест считает от этого
  expect(await kv()).toBe(40);
  // два пальца медленно вверх — общая громкость выше, вниз — ниже
  const two = (dy) => page.evaluate((d) => {
    const el = document.querySelector('.sgtext'), r = el.getBoundingClientRect(), y = r.top + r.height / 2;
    const ev = (type, id, x, cy) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id, isPrimary: id === 7, pointerType: 'touch', clientX: x, clientY: cy }));
    ev('pointerdown', 7, 120, y); ev('pointerdown', 8, 200, y);
    for (let i = 1; i <= 10; i++) { ev('pointermove', 7, 120, y + d * i / 10); ev('pointermove', 8, 200, y + d * i / 10); }
    ev('pointerup', 7, 120, y + d); ev('pointerup', 8, 200, y + d);
  }, dy);
  const cur = async () => +(await page.locator('[data-sgkn="all"]').getAttribute('aria-valuenow'));
  await two(-60); await page.waitForTimeout(200);
  const up = await cur(); expect(up).toBeGreaterThan(40);
  await two(90); await page.waitForTimeout(200);
  expect(await cur()).toBeLessThan(up);
  expect(before).toBeGreaterThan(0);
  // жест вверх по экрану: метроном включился; ещё раз — выключился
  const swipeUp = () => page.evaluate(() => {
    const el = document.querySelector('.sgbig') || document.querySelector('.sgtext'), r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const ev = (type, cy) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 9, isPrimary: true, pointerType: 'touch', clientX: x, clientY: cy }));
    ev('pointerdown', y); ev('pointermove', y - 80); ev('pointerup', y - 160);
  });
  await swipeUp(); await page.waitForTimeout(400);
  await expect(page.locator('.sgbpm.on')).toHaveCount(1);
  await swipeUp(); await page.waitForTimeout(400);
  await expect(page.locator('.sgbpm.on')).toHaveCount(0);
  expect(errors).toEqual([]);
});

function wavBytes(sec = 8, sr = 8000) {
  const n = sec * sr, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(i / 8) * 3000), true);
  return [...b];
}

test('сцена: плеер запоминает запись и всегда готов — ▶ играет, касание полосы перематывает', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [] });
  await page.evaluate(async (bytes) => {
    const app = window.__melete; await app.files.ready;
    await app.files.add({ id: 'plx', name: 'Фоновое пианино.wav', type: 'audio/wav', kind: 'audio', blob: new Blob([new Uint8Array(bytes)], { type: 'audio/wav' }), dur: 8, created: Date.now() });
    localStorage.setItem('melete.stage.player', 'plx');
  }, wavBytes());
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(600);
  if (await page.locator('[data-sgwgo]').count()) await page.click('[data-sgwgo]');
  await page.waitForTimeout(1000);
  await expect(page.locator('.sgplseek span')).toHaveText('Фоновое пианино.wav'); // запись готова без выбора
  await page.click('[data-sgpl="pp"]'); await page.waitForTimeout(1200);
  await expect(page.locator('[data-sgpl="pp"]')).toHaveAttribute('aria-pressed', 'true');
  // касание середины полосы — перемотка на середину
  const bar = page.locator('[data-sgplseek]'), bb = await bar.boundingBox();
  await page.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height / 2); await page.waitForTimeout(400);
  const w = await page.evaluate(() => parseFloat(document.querySelector('.sgplseek i').style.width));
  expect(w).toBeGreaterThan(40); expect(w).toBeLessThan(70);
  await page.click('[data-sgpl="pp"]'); await page.waitForTimeout(300);
  await expect(page.locator('[data-sgpl="pp"]')).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});

// слово автора 08.12.2026: сдвиг тональности записи на сцене — шагами в шторке тональности, запись играет на движке медиатеки, темп прежний
test('сцена: сдвиг тональности записи — подпись показывает сдвиг, запись играет и после сдвига на ходу', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [] });
  await page.evaluate(async (bytes) => {
    const app = window.__melete; await app.files.ready;
    await app.files.add({ id: 'plx', name: 'Фоновое пианино.wav', type: 'audio/wav', kind: 'audio', blob: new Blob([new Uint8Array(bytes)], { type: 'audio/wav' }), dur: 8, ukey: 'C', keyTried: true, created: Date.now() });
    localStorage.setItem('melete.stage.player', 'plx');
  }, wavBytes());
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(600);
  if (await page.locator('[data-sgwgo]').count()) await page.click('[data-sgwgo]');
  await page.waitForTimeout(800);
  await expect(page.locator('[data-sgpl="key"]')).toHaveText('C');
  await page.click('[data-sgpl="key"]'); await page.waitForTimeout(400);
  await page.click('[data-ukto="D"]'); await page.waitForTimeout(500); // «играть в тональности» вместо счёта полутонов (12.12.2026)
  await page.click('[data-close]'); await page.waitForTimeout(500);
  await expect(page.locator('[data-sgpl="key"]')).toHaveText('D (+2)');
  expect(await page.evaluate(() => window.__melete.files.get('plx').stageShift)).toBe(2);
  await page.click('[data-sgpl="pp"]'); await page.waitForTimeout(2500);
  await expect(page.locator('[data-sgpl="pp"]')).toHaveAttribute('aria-pressed', 'true');
  // сдвиг на ходу — без остановки
  await page.click('[data-sgpl="key"]'); await page.waitForTimeout(400);
  await page.click('[data-ukto="C♯"]'); await page.waitForTimeout(400);
  await page.click('[data-close]'); await page.waitForTimeout(400);
  await expect(page.locator('[data-sgpl="key"]')).toHaveText('D♭ (+1)');
  await expect(page.locator('[data-sgpl="pp"]')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

// слово автора 26.11.2026: арпеджиатор и глайдер пэдов — кнопками рядом с метрономом (метроном правее)
test('сцена: кнопки арпеджиатора и глайдера у метронома', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [] });
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(600);
  if (await page.locator('[data-sgwgo]').count()) await page.click('[data-sgwgo]');
  await page.waitForTimeout(800);
  const ap = await page.locator('[data-sgap="arp"]').boundingBox(), bpm = await page.locator('.sgbpm').boundingBox();
  expect(ap.x).toBeLessThan(bpm.x); // слева от метронома
  await page.click('[data-sgap="arp"]'); await page.waitForTimeout(200);
  await expect(page.locator('[data-sgap="arp"].armed')).toHaveCount(1);
  await page.click('[data-sgap="glide"]'); await page.waitForTimeout(200);
  await expect(page.locator('[data-sgap="glide"].armed')).toHaveCount(1);
  const a = await page.evaluate(() => window.__melete.device.drone.arp);
  expect(a.on).toBe(true); expect(a.glide.on).toBe(true);
  await page.click('[data-sgap="arp"]'); await page.waitForTimeout(200);
  await expect(page.locator('[data-sgap="arp"].on')).toHaveCount(0);
  expect(errors).toEqual([]);
});

// Верхний ряд, ступени пэда и ударные (слово автора 14.12.2026): наверху «Готово» (выход удержанием), выход звука и «⋯»
test('сцена: «Готово» выходит только удержанием, «⋯» — редкое, ступени пэда, ударные под пэдами фона', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [] });
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(600);
  if (await page.locator('[data-sgwgo]').count()) await page.click('[data-sgwgo]');
  await page.waitForTimeout(3000); // плашка веб-версии уходит
  await expect(page.locator('.sgtop [data-sg="lock"], .sgtop [data-sgfs], .sgtop [data-sg="sets"], .sgtop [data-sg="edit"]')).toHaveCount(0);
  const dn = await page.locator('.sgdone').boundingBox(); expect(dn.width).toBeGreaterThanOrEqual(44); expect(dn.height).toBeGreaterThanOrEqual(40);
  // касание «Готово» — только подсказка, сцена на месте
  await page.click('.sgdone'); await page.waitForTimeout(400);
  await expect(page.locator('.stage')).toHaveCount(1);
  // «⋯»: текст крупнее и мельче, замок, сет-листы, состав, правка экрана, «Что показывать» и «Громкости как в приложении» (20.12.2026), выход
  await page.click('[data-sg="more"]'); await page.waitForTimeout(300);
  await expect(page.locator('.hmenu button')).toHaveCount(9);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // ступени пэда: тихо / средне / громко; выбранная подсвечена и сохраняется
  await expect(page.locator('[data-sgstep]')).toHaveCount(3);
  await page.click('[data-sgstep="2"]'); await page.waitForTimeout(200);
  await expect(page.locator('[data-sgstep="2"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.__melete.device.drone.lvl)).toBe(2);
  await page.click('[data-sgstep="0"]'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__melete.device.drone.lvl)).toBe(0);
  // ударные: пока «Драм-пэды и звуки» показывают набор ударных — строка не дублирует; бочка играет по касанию
  await expect(page.locator('.sgdrums')).toHaveCount(0);
  await page.locator('.sgpads .sgpad.p-kick').dispatchEvent('pointerdown', { pointerId: 9, isPrimary: true }); await page.waitForTimeout(150);
  await expect(page.locator('.sgpads .sgpad.p-kick.hit')).toHaveCount(1);
  await page.locator('.sgpads .sgpad.p-kick').dispatchEvent('pointerup', { pointerId: 9, isPrimary: true }); await page.waitForTimeout(150);
  // блок скрыт — драм-пэды уходят с экрана, строка ударных взамен не появляется (отчёт автора 20.12.2026: «дрампады не убирались» на планшете)
  await page.evaluate(() => { window.__melete.store.state.settings.layout.stage.hidden.push('pads'); });
  await page.click('[data-sgstep="1"]'); await page.waitForTimeout(300); // перерисовка
  await expect(page.locator('.sgdrums')).toHaveCount(0);
  await expect(page.locator('.stage .sgpad.p-kick')).toHaveCount(0);
  // удержание «Готово» — выход
  await melete.hold('.sgdone', 900); await page.waitForTimeout(600);
  await expect(page.locator('.stage')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('сцена: удержание строки песни открывает одно меню, а не два (14.12.2026)', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const songs = [{ id: 's1', title: 'Первая', key: 'C', targetBpm: 96, notes: 'C   G\nСлова раз', created: Date.now() }, { id: 's2', title: 'Вторая', key: 'G', targetBpm: 120, notes: 'G   D\nСлова два', created: Date.now() }];
  await melete.open({ songs });
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(600);
  await page.click('[data-sgw="s1"]'); await page.click('[data-sgw="s2"]'); await page.waitForTimeout(200);
  await page.click('[data-sgwgo]'); await page.waitForTimeout(3500);
  await expect(page.locator('.sgtop .sgstop.on')).toHaveCount(0); // тихо
  await page.evaluate(() => { const b = document.createElement('button'); b.dataset.sgt = 'view'; document.querySelector('.stage').appendChild(b); b.click(); b.remove(); }); // вид «список»
  await page.waitForTimeout(400);
  await melete.hold('.sgrow[data-sgrow="0"]', 800); await page.waitForTimeout(300);
  await expect(page.locator('.hmenu')).toHaveCount(1);
  expect(errors).toEqual([]);
});

// Играющая нота (макет 13.12.2026, s6): строка «что звучит» над клавишами, звучащая клавиша зелёная; в шторке настроек пэдов —
// ряд нот, смена слышна сразу и видна на сцене
test('сцена: строка «что звучит», ряд нот в шторке пэдов', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [] });
  await page.locator('.hstage').scrollIntoViewIfNeeded();
  await page.locator('.hstage').click(); await page.waitForTimeout(600);
  if (await page.locator('[data-sgwgo]').count()) await page.click('[data-sgwgo]');
  await page.waitForTimeout(800);
  await expect(page.locator('.sgnow')).toHaveCount(1);
  await expect(page.locator('.sgnow')).toContainText('Фон не звучит');
  const tap = async (sel) => { await page.locator(sel).dispatchEvent('pointerdown', { pointerId: 3, isPrimary: true, clientX: 100, clientY: 100 }); await page.locator(sel).dispatchEvent('pointerup', { pointerId: 3, isPrimary: true, clientX: 100, clientY: 100 }); await page.waitForTimeout(300); };
  await tap('[data-sgk="7"]');
  await expect(page.locator('.sgnow.on')).toHaveCount(1);
  await expect(page.locator('.sgnow')).toContainText('Звучит: G');
  // шторка настроек пэдов: сверху двенадцать нот, звучащая отмечена; касание другой — пэд переходит на неё
  await page.click('[data-sgap="set"]'); await page.waitForTimeout(800);
  await expect(page.locator('#sheetLayer .dnote')).toHaveCount(12);
  await expect(page.locator('#sheetLayer .dnote[data-dnote="7"]')).toHaveAttribute('aria-pressed', 'true');
  await page.click('#sheetLayer [data-dnote="2"]'); await page.waitForTimeout(400);
  await expect(page.locator('#sheetLayer .dnote[data-dnote="2"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.sgkey.on[data-sgk="2"]')).toHaveCount(1);
  await expect(page.locator('.sgnow')).toContainText('Звучит: D');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.click('[data-sg="panic"]'); await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});
