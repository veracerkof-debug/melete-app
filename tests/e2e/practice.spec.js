// Занятия (слово автора 13.11.2026, «для занятий — всё»): перерывы расписания, разбор, «перерыв?», план занятия,
// повторение репертуара, сравнение дублей, тихий вид, отчёт для педагога.
import { test, expect } from './melete.js';

const key = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

test('перерыв расписания: на главной «Отпуск до …», день перерыва отмечен', async ({ page, melete, errors }) => {
  const now = new Date(), to = new Date(Date.now() + 3 * 86400000);
  await melete.open({ settings: { plan: { slots: [{ id: 'a', days: [0, 1, 2, 3, 4, 5, 6], from: '19:00', to: '20:00' }], off: [{ id: 'o', from: key(now), to: key(to), title: 'Отпуск' }], once: {} } } });
  await expect(page.locator('.hlink')).toContainText('Отпуск до');
  await expect(page.locator('.hdays .day.off.today')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('разбор после занятия: три поля, «Дальше» — в начале следующего занятия', async ({ page, melete, errors }) => {
  await melete.open();
  await page.evaluate(() => document.querySelector('[data-act="free"]')?.click());
  await page.waitForSelector('.session', { timeout: 10_000 });
  await expect(page.locator('.slast')).toHaveCount(0); // прошлого разбора нет
  // занятие длиной две минуты
  await page.evaluate(() => { const a = window.__melete.active; a.startedAt -= 120000; a.last = Date.now(); });
  await melete.click('[data-s="finish"]');
  await page.waitForSelector('[data-rv="next"]');
  await page.fill('[data-rv="good"]', 'Гамма ровно');
  await page.fill('[data-rv="next"]', 'Баррэ медленно');
  await melete.click('[data-k="save"]');
  await page.waitForTimeout(500);
  const rec = await page.evaluate(() => window.__melete.store.sessions().slice(-1)[0]);
  expect(rec.review).toEqual({ good: 'Гамма ровно', next: 'Баррэ медленно' });
  expect(rec.note).toContain('Баррэ медленно');
  await page.evaluate(() => document.querySelector('[data-act="free"]')?.click());
  await expect(page.locator('.slast')).toContainText('Баррэ медленно', { timeout: 5000 });
  await page.click('.slast'); await page.waitForTimeout(400);
  await expect(page.locator('.slast')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('«перерыв?»: после 50 минут — полоска; «Перерыв» ставит паузу, «Продолжить» снимает', async ({ page, melete, errors }) => {
  await melete.open();
  await page.evaluate(() => document.querySelector('[data-act="free"]')?.click());
  await page.waitForSelector('.session', { timeout: 10_000 });
  await page.waitForTimeout(800);
  await expect(page.locator('.sbrk')).toHaveCount(0);
  await page.evaluate(() => { const a = window.__melete.active; a.startedAt -= 51 * 60000; a.last = Date.now(); });
  await expect(page.locator('.sbrk')).toBeVisible({ timeout: 3000 });
  await page.click('.sbrk [data-brk="go"]');
  expect(await page.evaluate(() => !!window.__melete.active.pausedAt)).toBe(true);
  await expect(page.locator('.sbrk')).toContainText('Перерыв ·');
  await page.click('.sbrk [data-brk="back"]');
  expect(await page.evaluate(() => !!window.__melete.active.pausedAt)).toBe(false);
  await page.waitForTimeout(1200);
  await expect(page.locator('.sbrk')).toHaveCount(0); // отсчёт — заново с конца перерыва
  expect(errors).toEqual([]);
});

test('план занятия: выбор при начале, полоса пунктов, разбивка в записи', async ({ page, melete, errors }) => {
  await melete.open({ songs: [{ id: 's1', title: 'Песня', createdAt: 1 }] });
  // блок «планы занятия» с экрана «Песни» убран (01.12.2026): план кладём в настройки и запускаем так же, как кнопка плана
  await page.evaluate(() => {
    const a = window.__melete, st = a.store.state.settings;
    st.routines = [{ id: 'r1', title: 'План', items: [1, 2, 3, 4, 5, 6].map((i) => ({ title: 'Пункт ' + i, min: 5 })) }];
    a.store.settingsChanged();
    a.startSession('free', null, null, { routine: 'r1' });
  });
  await page.waitForSelector('#splan', { timeout: 10_000 });
  await expect(page.locator('#splan .spn')).toHaveText('1/6');
  await melete.click('#splan [data-s="pnext"]'); await page.waitForTimeout(300);
  await expect(page.locator('#splan .spn')).toHaveText('2/6');
  // начать с главной — выбор «Свободно» или план
  await page.evaluate(() => { const a = window.__melete.active; a.startedAt -= 120000; a.routine.at -= 120000; a.last = Date.now(); });
  await melete.click('[data-s="finish"]');
  await page.waitForSelector('[data-rv="next"]');
  await melete.click('[data-k="save"]'); await page.waitForTimeout(500);
  const rec = await page.evaluate(() => window.__melete.store.sessions().slice(-1)[0]);
  expect(rec.plan.items).toHaveLength(6);
  expect(rec.plan.items[1].sec).toBeGreaterThan(100);
  await melete.tab('home');
  await page.evaluate(() => document.querySelector('[data-act="free"]')?.click());
  await expect(page.locator('[data-pk]')).toHaveCount(2);
  await melete.click('[data-pk=""]');
  await page.waitForSelector('.session', { timeout: 10_000 });
  await expect(page.locator('#splan')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('повторение репертуара: выученная песня, давно не игранная, — «Повторить» на главной и пометка в списке', async ({ page, melete, errors }) => {
  const old = Date.now() - 20 * 86400000;
  await melete.open({ songs: [{ id: 'a', title: 'Выученная', masteryPct: 100, createdAt: old }, { id: 'b', title: 'Учу', masteryPct: 40, createdAt: old }] });
  await expect(page.locator('[data-hb="review"]')).toContainText('Выученная');
  await expect(page.locator('[data-hb="review"]')).not.toContainText('Учу');
  await melete.tab('library');
  await expect(page.locator('.rvchip')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('сравнение дублей: две записи песни — А/Б, переключение без остановки', async ({ page, melete, errors }) => {
  await melete.open({ songs: [{ id: 's1', title: 'Песня', createdAt: 1 }] });
  await page.evaluate(async () => {
    const wav = (amp) => { const sr = 8000, n = sr * 2, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(amp * 32767 * Math.sin(i / 10)), true); return new Blob([b], { type: 'audio/wav' }); };
    const F = window.__melete.files, day = 86400000;
    await F.add({ id: 'r1', name: 'Неделя назад.wav', type: 'audio/wav', songs: ['s1'], created: Date.now() - 7 * day, blob: wav(0.05) });
    await F.add({ id: 'r2', name: 'Сейчас.wav', type: 'audio/wav', songs: ['s1'], created: Date.now(), blob: wav(0.5) });
  });
  await melete.tab('library');
  await page.evaluate(() => window.__melete.go('library', 's1')); await page.waitForTimeout(500); // нажатие песни ведёт в практику, карточка — напрямую
  await melete.click('[data-act="compare"]');
  await page.waitForSelector('.cmpk[data-ab="A"]');
  await melete.click('[data-cp]'); await page.waitForTimeout(400);
  await melete.click('.cmpk[data-ab="B"]'); await page.waitForTimeout(200);
  await expect(page.locator('.cmpk[data-ab="B"]')).toHaveClass(/on/);
  await expect(page.locator('[data-cp]')).toHaveText('❚❚'); // играет дальше
  await expect(page.locator('.cmpk[data-ab="A"] span')).toContainText('0:02');
  expect(errors).toEqual([]);
});

test('фокус: 30 с без касаний — полный экран, касание его не снимает и не ставит паузу, выход — «назад»', async ({ page, melete, errors }) => {
  await melete.open({ settings: { calmView: true } });
  await page.evaluate(() => document.querySelector('[data-act="free"]')?.click());
  await page.waitForSelector('.session', { timeout: 10_000 });
  await page.waitForTimeout(800);
  await expect(page.locator('.session.calm')).toHaveCount(0);
  const h0 = await page.evaluate(() => document.querySelector('.session .ws').getBoundingClientRect().height);
  await page.evaluate(() => { const o = Date.now; Date.now = () => o() + 20000; });
  await page.waitForTimeout(1500);
  await expect(page.locator('.session.calm')).toHaveCount(0); // 20 с — ещё рано (по умолчанию 30)
  await page.evaluate(() => { const o = Date.now; Date.now = () => o() + 15000; });
  await expect(page.locator('.session.calm')).toHaveCount(1, { timeout: 3000 });
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => document.querySelector('.session .ws').getBoundingClientRect().height)).toBeGreaterThan(h0 + 40); // место панели отдано окну
  await page.click('.session .ws .pane', { position: { x: 20, y: 20 } }); // касание по инструменту — фокус держится
  await page.waitForTimeout(400);
  await expect(page.locator('.session.calm')).toHaveCount(1);
  expect(await page.evaluate(() => !!window.__melete.active.pausedAt)).toBe(false);
  await page.evaluate(() => document.querySelector('.session').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))); // «назад» (на телефоне — жест/кнопка «Назад» через back.js)
  await expect(page.locator('.session.calm')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('отчёт для педагога: из статистики — картинка недели и галочки', async ({ page, melete, errors }) => {
  await melete.open({ songs: [{ id: 's1', title: 'Этюд', createdAt: 1 }] });
  await page.evaluate(() => { const S = window.__melete.store; S.addSession({ id: 'x1', type: 'song', songId: 's1', start: Date.now() - 3600000, end: Date.now() - 1800000, dur: 1800, bpm: 90, note: 'Ровнее', mode: 'normal' }); });
  await melete.tab('home');
  await melete.click('.htb[data-pp="stats"]');
  await page.waitForSelector('[data-teacher]', { timeout: 5000 });
  await melete.click('[data-teacher]');
  await expect(page.locator('.trimg')).toHaveAttribute('src', /blob:/, { timeout: 5000 });
  const h = await page.evaluate(() => new Promise((r) => { const i = document.querySelector('.trimg'); if (i.complete && i.naturalHeight) r(i.naturalHeight); else i.onload = () => r(i.naturalHeight); }));
  await melete.click('[data-tro="notes"]'); await page.waitForTimeout(500);
  const h2 = await page.evaluate(() => new Promise((r) => { const i = document.querySelector('.trimg'); setTimeout(() => r(i.naturalHeight), 300); }));
  expect(h2).toBeLessThan(h); // без заметок картинка короче
  expect(errors).toEqual([]);
});

// Цель на день (слово автора 25.11.2026): без цели — «Свободная практика»; с целью — «Начать «песня»» и маленькая «Свободно»;
// сыграна — снова «Свободная практика»; цель действует только сегодня
test('цель на день: выбор в панели «Сегодня», кнопка «Начать «песня»», убрать', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { home: { v: 2, off: ['voice'] } }, songs: [{ id: 's1', title: 'Каприс 24', artist: 'Паганини', createdAt: 1 }, { id: 's2', title: 'Blackbird', createdAt: 2 }] }); // панель «Сегодня» по умолчанию убрана — здесь включена
  await expect(page.locator('.hstart .hcta')).toContainText('Свободная практика');
  await expect(page.locator('.hcourse [data-act="goal"]')).toContainText('Цели нет');
  await page.click('.hcourse [data-act="goal"]'); await page.waitForTimeout(400);
  await page.click('[data-goal="s1"]'); await page.waitForTimeout(400);
  await expect(page.locator('.hcourse [data-act="goal"]')).toContainText('Цель: Каприс 24');
  await expect(page.locator('.hstart .hcta')).toContainText('Начать «Каприс 24»');
  await expect(page.locator('.hstart .hfree')).toBeVisible();
  await expect(page.locator('.hstart .hstage')).toBeVisible();
  expect(await page.evaluate(() => window.__melete.store.state.settings.todayGoal.songId)).toBe('s1');
  // цель сыграна — кнопка снова «Свободная практика»
  await page.evaluate(() => { const S = window.__melete.store, n = Date.now(); S.addSession({ id: 'g1', type: 'song', songId: 's1', start: n - 900000, end: n - 300000, dur: 600 }); window.__melete.render(); });
  await page.waitForTimeout(400);
  await expect(page.locator('.hcourse .hcrow.ok[data-act="goal"]')).toContainText('Сыграно: Каприс 24');
  await expect(page.locator('.hstart .hcta')).toContainText('Свободная практика');
  // убрать цель
  await page.click('.hcourse [data-act="goal"]'); await page.waitForTimeout(400);
  await page.click('[data-goal=""]'); await page.waitForTimeout(400);
  await expect(page.locator('.hcourse [data-act="goal"]')).toContainText('Цели нет');
  expect(await page.evaluate(() => window.__melete.store.state.settings.todayGoal)).toBeUndefined();
  void errors;
});
