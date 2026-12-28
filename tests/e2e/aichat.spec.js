// Чат с нейросетью (слово автора 23–25.11.2026): настройки, лента, предложение «Применить / Отменить»; сеть подменена (vite dev)
import { test, expect } from './melete.js';

const CFG = { on: true, format: 'openai', url: 'https://api.example.com/v1', model: 'm', key: 'sk-SECRET-KEY', access: { songs: 'write', stats: 'read', log: 'none' }, auto: false, instruction: '' };
const REPLY = 'Меняю жанр.\n```melete-ops\n[{"op":"set","ref":"s1","fields":{"genre":"Блюз"}}]\n```';

test('нейросеть: чат с предложением — применить и отменить; ключ вне practice.v1', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((c) => { try { if (!localStorage.getItem('melete.ai')) localStorage.setItem('melete.ai', JSON.stringify(c)); } catch { /* */ } }, CFG);
  await melete.open({ settings: { home: { off: [] } }, songs: [{ id: 's1', title: 'Песня', artist: 'Я', genre: 'Рок', key: 'Am', notes: '', targetBpm: 100, currentBpm: 80, createdAt: 1, updatedAt: 1 }] });
  await page.evaluate((reply) => {
    const app = window.__melete;
    window.__aiCalls = [];
    app.ai.__test({ avail: true, post: async (req) => { window.__aiCalls.push(req); return { status: 200, data: JSON.stringify({ choices: [{ message: { content: reply } }] }) }; } });
    app.render();
  }, REPLY);
  await page.waitForTimeout(500);
  // лицо маскота рядом с таймером ведёт в чат, когда он подключён; в шапке чата — кнопка настроек нейросети
  const face = page.locator('.topbar .hai[data-act="aichat"]'); await expect(face).toBeVisible();
  if (process.env.UPD_SHOTS) await page.screenshot({ path: process.env.UPD_SHOTS + '/home-ai.png' });
  await face.click(); await page.waitForTimeout(500);
  await expect(page.locator('.aichat')).toBeVisible();
  await expect(page.locator('.snav [data-ai="settings"]')).toBeVisible();
  if (process.env.UPD_SHOTS) await page.screenshot({ path: process.env.UPD_SHOTS + '/chat-head.png' });
  await expect(page.locator('[data-aictx] [data-cat="songs"]')).toHaveAttribute('aria-label', /Песни: правит/); // видно, что ему открыто
  await expect(page.locator('[data-aictx] .aitok')).toContainText('ток.'); // и размер запроса
  await page.fill('[data-aiin]', 'Поправь жанр у песни'); await page.click('[data-ai="send"]');
  await expect(page.locator('.aip')).toBeVisible({ timeout: 8000 });
  await expect(page.locator('.aim.a').first()).toContainText('Меняю жанр');
  await expect(page.locator('.aip')).toContainText('Песня: жанр → Блюз');
  const calls = await page.evaluate(() => window.__aiCalls);
  expect(calls).toHaveLength(1); expect(calls[0].headers.Authorization).toContain('sk-SECRET-KEY'); expect(calls[0].body.messages[0].content).toContain('s1 | Песня');
  const genre = () => page.evaluate(() => window.__melete.store.state.songs.find((s) => s.id === 's1').genre);
  expect(await genre()).toBe('Рок'); // без подтверждения не меняется
  await page.click('[data-ai="apply"]'); await expect(page.locator('.aip')).toContainText('применено'); expect(await genre()).toBe('Блюз');
  await page.click('[data-ai="undo"]'); await page.waitForTimeout(300); expect(await genre()).toBe('Рок');
  await expect(page.locator('.aip')).toContainText('Отменено');
  // ключ — отдельно от данных приложения
  const leak = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('practice.v1') && (localStorage.getItem(k) || '').includes('sk-SECRET-KEY')));
  expect(leak).toEqual([]);
  void errors;
});

test('нейросеть: страница настроек — выключена по умолчанию, адрес только https, доступ по категориям', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await page.evaluate(() => { window.__melete.ai.__test({ avail: true }); });
  await melete.click('.avatar'); await page.waitForTimeout(500);
  await page.click('[data-pp="ai"]'); await page.waitForTimeout(400);
  await expect(page.locator('[data-ai-sw="on"]')).not.toBeChecked();
  await page.locator('[data-ai-sw="on"]').evaluate((el) => el.click()); await page.waitForTimeout(500);
  // первое включение без подключения сразу открывает мастер: закрыть его (Escape) и открыть «Подробно»
  await expect(page.locator('.aitile').first()).toBeVisible(); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  await page.click('[data-ai-act="detail"]'); await page.waitForTimeout(300);
  await page.fill('[data-ai-f="url"]', 'http://api.example.com'); await page.locator('[data-ai-f="url"]').blur(); await page.waitForTimeout(300);
  await expect(page.getByText('Нужен адрес с https://')).toBeVisible();
  await page.click('button[data-ai-acc="songs"][data-v="write"]'); await page.waitForTimeout(300);
  await expect(page.locator('[data-ai-sw="auto"]')).toHaveCount(1); // «применять сразу» — только при праве на правку
  await page.locator('[data-ai-sw="auto"]').evaluate((el) => el.click()); await page.waitForTimeout(300);
  await expect(page.getByText('скрытые команды')).toBeVisible(); // предупреждение про чужие тексты
  const c = await page.evaluate(() => JSON.parse(localStorage.getItem('melete.ai')));
  expect(c).toMatchObject({ on: true, auto: true, access: { songs: 'write', stats: 'none', log: 'none' } });
  await page.click('button[data-ai-acc="songs"][data-v="read"]'); await page.waitForTimeout(300);
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem('melete.ai')))).auto).toBe(false); // без права на правку авто выключается
  // новые области полномочий (29.11.2026): сет-листы, Пульт, сцены, настройки — свои переключатели; пресет «Закрыть всё» гасит их все
  for (const k of ['sets', 'show', 'scenes', 'settings']) await expect(page.locator('button[data-ai-acc="' + k + '"][data-v="write"]')).toHaveCount(1);
  await page.click('button[data-ai-acc="sets"][data-v="write"]'); await page.click('button[data-ai-acc="settings"][data-v="read"]'); await page.waitForTimeout(300);
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem('melete.ai')))).access).toMatchObject({ sets: 'write', settings: 'read', scenes: 'none' });
  if (process.env.UPD_SHOTS) { await page.evaluate(() => document.querySelector('[data-ai-acc="sets"]').scrollIntoView({ block: 'start' })); await page.waitForTimeout(200); await page.screenshot({ path: process.env.UPD_SHOTS + '/ai-powers.png' }); }
  await page.click('[data-ai-role="none"]'); await page.waitForTimeout(300);
  expect(Object.values((await page.evaluate(() => JSON.parse(localStorage.getItem('melete.ai')))).access).every((v) => v === 'none')).toBe(true);
  void errors;
});

test('нейросеть: в обычной версии страницы нет', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.click('.avatar'); await page.waitForTimeout(500);
  await expect(page.locator('[data-pp="ai"]')).toHaveCount(0);
  await expect(page.locator('.mascotb[data-act="aichat"]')).toHaveCount(0);
  void errors;
});

test('нейросеть: вложения — файл и ссылка уходят блоком в сообщении, видны в ленте; поля настроек выровнены влево', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((c) => { try { if (!localStorage.getItem('melete.ai')) localStorage.setItem('melete.ai', JSON.stringify(c)); } catch { /* */ } }, { ...CFG, attach: { files: true, links: true } });
  await melete.open({ settings: { home: { off: [] } } });
  await page.evaluate(() => {
    const app = window.__melete; window.__aiCalls = [];
    app.ai.__test({ avail: true, post: async (req) => { window.__aiCalls.push(req); return { status: 200, data: JSON.stringify({ choices: [{ message: { content: 'Разобрал.' } }] }) }; },
      get: async () => ({ status: 200, headers: { 'content-type': 'text/html' }, data: '<html><head><title>Песня на сайте</title></head><body><p>Куплет: Am G C</p></body></html>' }) });
    app.render();
  });
  await page.waitForTimeout(400);
  // настройки: поля слева, карточка состояния
  await melete.click('.avatar'); await page.waitForTimeout(500);
  await page.click('[data-pp="ai"]'); await page.waitForTimeout(400);
  await expect(page.locator('.aistat.ok')).toBeVisible();
  await page.click('[data-ai-act="detail"]'); await page.waitForTimeout(300);
  expect(await page.locator('[data-ai-f="url"]').evaluate((el) => getComputedStyle(el).textAlign)).toBe('left');
  expect(await page.locator('[data-ai-f="model"]').evaluate((el) => getComputedStyle(el).textAlign)).toBe('left');
  await expect(page.locator('[data-ai-sw="att:files"]')).toBeChecked(); await expect(page.locator('[data-ai-sw="att:links"]')).toBeChecked();
  if (process.env.UPD_SHOTS) { await page.screenshot({ path: process.env.UPD_SHOTS + '/ai-settings1.png' }); await page.evaluate(() => document.querySelector('#panelLayer').scrollTo(0, 800)); await page.waitForTimeout(300); await page.screenshot({ path: process.env.UPD_SHOTS + '/ai-settings2.png' }); }
  await expect(page.locator('.aistat .aibadge')).toHaveText('E'); // у «api.example.com» и модели «m» фирма неизвестна — по имени сайта
  await page.click('[data-ai-act="open"]'); await page.waitForTimeout(500);
  await expect(page.locator('[data-aiin]')).toBeVisible();
  await expect(page.locator('.aibrand')).toContainText('Example');
  expect(await page.locator('[data-aiin]').evaluate((el) => getComputedStyle(el).textAlign)).toBe('left');
  // файл
  await page.setInputFiles('[data-aifile]', { name: 'аккорды.txt', mimeType: 'text/plain', buffer: Buffer.from('Am  G\nСлова песни') });
  await expect(page.locator('.aichip', { hasText: 'аккорды.txt' })).toBeVisible();
  // ссылка
  await page.click('[data-ai="plus"]'); await expect(page.locator('.aiplusp [data-ai="photo"]')).toBeVisible(); await page.click('.aiplusp [data-ai="link"]'); await page.fill('[data-ailink]', 'https://site.org/song'); await page.click('[data-ai="linkgo"]');
  await expect(page.locator('.aichip', { hasText: 'site.org' })).toBeVisible();
  await expect(page.locator('.aichip')).toHaveCount(2);
  if (process.env.UPD_SHOTS) await page.screenshot({ path: process.env.UPD_SHOTS + '/ai-chat-att.png' });
  await page.fill('[data-aiin]', 'Забери аккорды'); await page.click('[data-ai="send"]');
  await expect(page.locator('.aim.a').first()).toContainText('Разобрал', { timeout: 8000 });
  const calls = await page.evaluate(() => window.__aiCalls); const sent = calls[0].body.messages.at(-1).content;
  expect(sent).toContain('=== ВЛОЖЕНИЕ: аккорды.txt ==='); expect(sent).toContain('Am  G'); expect(sent).toContain('Куплет: Am G C'); expect(sent).toContain('Песня на сайте');
  await expect(page.locator('.aim.u .aiatl')).toContainText('аккорды.txt');
  await expect(page.locator('.aichip')).toHaveCount(0); // после отправки вложения очищены
  void errors;
});

test('нейросеть: ссылки по умолчанию выключены — кнопки «ссылка» нет, файлы включены', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((c) => { try { if (!localStorage.getItem('melete.ai')) localStorage.setItem('melete.ai', JSON.stringify(c)); } catch { /* */ } }, CFG);
  await melete.open({ settings: { home: { off: [] } } });
  await page.evaluate(() => { window.__melete.ai.__test({ avail: true }); window.__melete.render(); });
  await page.waitForTimeout(400);
  await page.locator('.mascotb[data-act="aichat"]').click(); await page.waitForTimeout(500);
  await page.click('[data-ai="plus"]'); await page.waitForTimeout(200);
  await expect(page.locator('.aiplusp [data-ai="file"]')).toBeVisible(); await expect(page.locator('.aiplusp [data-ai="link"]')).toHaveCount(0);
  void errors;
});

test('нейросеть: значок и название — Claude и Gemini по модели, сами', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((c) => { try { if (!localStorage.getItem('melete.ai')) localStorage.setItem('melete.ai', JSON.stringify(c)); } catch { /* */ } }, { ...CFG, format: 'anthropic', url: 'https://api.anthropic.com', model: 'claude-haiku-5-5' });
  await melete.open({ settings: { home: { off: [] } } });
  await page.evaluate(() => { window.__melete.ai.__test({ avail: true }); window.__melete.render(); });
  await page.waitForTimeout(400);
  await page.locator('.mascotb[data-act="aichat"]').click(); await page.waitForTimeout(500);
  await expect(page.locator('.aibrand')).toContainText('Claude · Быстрая'); // модель из списка называется словом await expect(page.locator('.aibrand .aibadge')).toHaveText('C');
  if (process.env.UPD_SHOTS) await page.screenshot({ path: process.env.UPD_SHOTS + '/ai-brand.png' });
  // сменить модель на Gemini — значок меняется сам
  await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('melete.ai')); c.model = 'gemini-2.5-flash'; c.url = 'https://generativelanguage.googleapis.com/v1beta/openai/'; c.format = 'openai'; localStorage.setItem('melete.ai', JSON.stringify(c)); });
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.locator('.mascotb[data-act="aichat"]').click(); await page.waitForTimeout(500);
  await expect(page.locator('.aibrand')).toContainText('Gemini'); await expect(page.locator('.aibrand .aibadge')).toHaveText('G');
  void errors;
});

test('нейросеть: экранная клавиатура не закрывает поле ввода и кнопку отправки (--kb поднимает шторку)', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((c) => { try { if (!localStorage.getItem('melete.ai')) localStorage.setItem('melete.ai', JSON.stringify(c)); } catch { /* */ } }, CFG);
  await melete.open({ settings: { home: { off: [] } } });
  await page.evaluate(() => { window.__melete.ai.__test({ avail: true, post: async () => ({ status: 200, data: '{}' }) }); window.__melete.render(); });
  await page.waitForTimeout(400);
  await page.locator('.topbar .hai[data-act="aichat"]').click(); await page.waitForTimeout(600);
  const KB = 380;
  await page.evaluate((k) => document.documentElement.style.setProperty('--kb', k + 'px'), KB); await page.waitForTimeout(300);
  const box = async (sel) => page.locator(sel).first().boundingBox();
  const ta = await box('[data-aiin]'), send = await box('[data-ai="send"]');

  expect(ta.y + ta.height).toBeLessThanOrEqual(844 - KB + 1); // поле выше клавиатуры
  expect(send.y + send.height).toBeLessThanOrEqual(844 - KB + 1); // и кнопка отправки тоже
  expect(ta.y).toBeGreaterThan(0);
  void errors;
});

test('нейросеть: поле ввода — одна строка, растёт по тексту до предела, после отправки сжимается', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((c) => { try { if (!localStorage.getItem('melete.ai')) localStorage.setItem('melete.ai', JSON.stringify(c)); } catch { /* */ } }, CFG);
  await melete.open({ settings: { home: { off: [] } } });
  await page.evaluate(() => { window.__melete.ai.__test({ avail: true, post: async () => ({ status: 200, data: JSON.stringify({ choices: [{ message: { content: 'ок' } }] }) }) }); window.__melete.render(); });
  await page.waitForTimeout(400);
  await page.locator('.topbar .hai[data-act="aichat"]').click(); await page.waitForTimeout(600);
  const h = () => page.locator('[data-aiin]').evaluate((e) => Math.round(e.getBoundingClientRect().height));
  const h0 = await h();
  expect(h0).toBeLessThanOrEqual(60); // одна строка, а не 84 px
  await page.fill('[data-aiin]', 'строка\nвторая\nтретья');
  const h3 = await h();
  expect(h3).toBeGreaterThan(h0 + 20);
  await page.fill('[data-aiin]', Array.from({ length: 30 }, (_, i) => 'строка ' + i).join('\n'));
  const hm = await h();
  expect(hm).toBeLessThanOrEqual(165); expect(hm).toBeGreaterThan(h3); // предел, дальше — прокрутка внутри поля
  expect(await page.locator('[data-aiin]').evaluate((e) => getComputedStyle(e).overflowY)).toBe('auto');
  await page.click('[data-ai="send"]'); await page.waitForTimeout(600);
  expect(await h()).toBeLessThanOrEqual(60); // после отправки — снова одна строка
  void errors;
});

test('нейросеть: отказ сети — причина словами, «Почему?» открывает диагностику с шагами и замерами', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((c) => { try { if (!localStorage.getItem('melete.ai')) localStorage.setItem('melete.ai', JSON.stringify(c)); } catch { /* */ } }, CFG);
  await melete.open({ settings: { home: { off: [] } } });
  await page.evaluate(() => { window.__melete.ai.__test({ avail: true, post: async () => { throw Object.assign(new Error('UnknownHostException: Unable to resolve host'), { kind: 'dns' }); } }); window.__melete.render(); });
  await page.waitForTimeout(400);
  await page.locator('.topbar .hai[data-act="aichat"]').click(); await page.waitForTimeout(600);
  await page.fill('.aichat textarea', 'привет'); await page.click('.aichat [data-ai="send"]'); await page.waitForTimeout(600);
  await expect(page.locator('.aierr')).toContainText('Адрес сервера не находится'); await expect(page.locator('.aierr')).toContainText('Проверить интернет');
  await page.click('.aierr [data-ai="why"]'); await page.waitForTimeout(700);
  await expect(page.locator('.aidgl').first()).toContainText('Адрес указан верно'); await expect(page.locator('.aidgl').first()).toContainText('Запрос не прошёл');
  await expect(page.locator('.sheet [data-dg="send"]')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('melete.ai.stats') || '[]').some((s) => s.kind === 'dns'))).toBe(true);
  void errors;
});

test('нейросеть: несколько агентов и чатов — добавить агента, выбрать, новый чат со своей историей', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((c) => { try { if (!localStorage.getItem('melete.ai')) localStorage.setItem('melete.ai', JSON.stringify(c)); } catch { /* */ } }, CFG);
  await melete.open({ settings: { home: { off: [] } } });
  await page.evaluate(() => {
    const ai = window.__melete.ai;
    ai.__test({ avail: true, post: async () => ({ status: 200, data: JSON.stringify({ choices: [{ message: { content: 'Ответ' } }] }) }) });
    ai.addAgent({}); ai.save({ url: 'https://generativelanguage.googleapis.com/v1beta/openai/', model: 'gemini-2.5-flash', key: 'k2' }); ai.selectAgent(ai.cfg().agents[0].id);
    window.__melete.render();
  });
  await page.waitForTimeout(400);
  await page.locator('.topbar .hai[data-act="aichat"]').click(); await page.waitForTimeout(600);
  await page.fill('.aichat textarea', 'первая задача'); await page.click('.aichat [data-ai="send"]'); await page.waitForTimeout(500);
  // сменить агента в этом чате — по значку «кто отвечает»
  await page.click('[data-aibrand]'); await page.waitForTimeout(400);
  await expect(page.locator('[data-ag]')).toHaveCount(2);
  await page.locator('[data-ag]').nth(1).click(); await page.waitForTimeout(300);
  await expect(page.locator('.aibrand')).toContainText('Gemini');
  // новый чат — пустая лента, у первого своя история
  await page.click('[data-ai="chats"]'); await page.waitForTimeout(300);
  await page.click('[data-cnew]'); await page.waitForTimeout(700);
  await expect(page.locator('.aimsgs .aim')).toHaveCount(0);
  await page.click('[data-ai="chats"]'); await page.waitForTimeout(300);
  await expect(page.locator('[data-cid]')).toHaveCount(2); await expect(page.locator('.aicrow').first()).toContainText('Новый чат');
  await page.locator('[data-cid]').nth(1).click(); await page.waitForTimeout(700);
  await expect(page.locator('.aimsgs')).toContainText('первая задача');
  void errors;
});

// ---- новый вид (макет автора 13.12.2026) ----

test('нейросеть: подключение в три шага — сервис, ключ и модель словами, проверка; неверный ключ — понятная ошибка', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await page.evaluate(() => { window.__aiCalls = []; window.__okPing = false; window.__melete.ai.__test({ avail: true, post: async (req) => { window.__aiCalls.push(req); return window.__okPing ? { status: 200, data: JSON.stringify({ content: [{ type: 'text', text: 'Привет' }], choices: [{ message: { content: 'Привет' } }] }) } : { status: 401, data: '{}' }; } }); });
  await melete.click('.avatar'); await page.waitForTimeout(500);
  await page.click('[data-pp="ai"]'); await page.waitForTimeout(400);
  // включить без подключения → сам открывается мастер
  await page.locator('[data-ai-sw="on"]').evaluate((el) => el.click()); await page.waitForTimeout(700);
  await expect(page.locator('.aitile')).toHaveCount(8); // 7 сервисов + «Другая»
  await expect(page.locator('[data-ac="manual"]')).toBeVisible();
  if (process.env.UPD_SHOTS) await page.screenshot({ path: process.env.UPD_SHOTS + '/ai-connect1.png' });
  await page.click('[data-ac="prov"][data-id="claude"]'); await page.waitForTimeout(300);
  await expect(page.locator('.aitier')).toHaveCount(3);
  await expect(page.locator('.aitier.on')).toContainText('Умная'); await expect(page.locator('.aitier.on')).toContainText('claude-sonnet-5-5'); // по умолчанию — золотая середина
  await page.click('.aitier[data-id="strong"]');
  await page.click('[data-ac="where"]'); await expect(page.locator('.aihelp')).toContainText('console.anthropic.com');
  // без ключа кнопка «Проверить» не отправляет запрос
  await page.click('[data-ac="check"]'); await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__aiCalls.length)).toBe(0);
  await page.fill('[data-acf="key"]', 'sk-ant-WRONG');
  if (process.env.UPD_SHOTS) await page.screenshot({ path: process.env.UPD_SHOTS + '/ai-connect2.png' });
  await page.click('[data-ac="check"]'); await page.waitForTimeout(800);
  await expect(page.locator('.aierr')).toContainText('Ключ не подошёл'); // вернулись на шаг ключа
  await expect(page.locator('[data-acf="key"]')).toHaveValue('sk-ant-WRONG');
  // верный ключ
  await page.evaluate(() => { window.__okPing = true; });
  await page.fill('[data-acf="key"]', 'sk-ant-GOOD'); await page.click('[data-ac="check"]'); await page.waitForTimeout(900);
  await expect(page.locator('.aiokc')).toBeVisible(); await expect(page.locator('.aicwh')).toContainText('на связи');
  if (process.env.UPD_SHOTS) await page.screenshot({ path: process.env.UPD_SHOTS + '/ai-connect3.png' });
  const c = await page.evaluate(() => JSON.parse(localStorage.getItem('melete.ai')));
  expect(c).toMatchObject({ on: true, format: 'anthropic', url: 'https://api.anthropic.com', model: 'claude-opus-5-5', key: 'sk-ant-GOOD' });
  expect(c.agents).toHaveLength(1); // пустого агента использовали, лишнего не добавили
  expect(Object.values(c.access).every((v) => v === 'none')).toBe(true); // подключение само ничего не открывает
  await page.click('[data-ac="chat"]'); await page.waitForTimeout(700);
  await expect(page.locator('.aichat')).toBeVisible(); await expect(page.locator('.aibrand')).toContainText('Claude · Мощная');
  void errors;
});

test('нейросеть: второй агент через «Добавить»; закрыли мастер, не подключив — пустого агента нет', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((c) => { try { if (!localStorage.getItem('melete.ai')) localStorage.setItem('melete.ai', JSON.stringify(c)); } catch { /* */ } }, CFG);
  await melete.open();
  await page.evaluate(() => { window.__melete.ai.__test({ avail: true, post: async () => ({ status: 200, data: JSON.stringify({ choices: [{ message: { content: 'ок' } }] }) }) }); });
  await melete.click('.avatar'); await page.waitForTimeout(500);
  await page.click('[data-pp="ai"]'); await page.waitForTimeout(400);
  await page.click('[data-ai-act="agentadd"]'); await page.waitForTimeout(600);
  await page.click('[data-ac="prov"][data-id="gemini"]'); await page.fill('[data-acf="key"]', 'AIza-1');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500); // закрыли, не проверив
  expect(await page.evaluate(() => window.__melete.ai.cfg().agents.length)).toBe(1);
  await page.click('[data-ai-act="agentadd"]'); await page.waitForTimeout(600);
  await page.click('[data-ac="prov"][data-id="gemini"]'); await page.fill('[data-acf="key"]', 'AIza-2'); await page.click('[data-ac="check"]'); await page.waitForTimeout(900);
  await expect(page.locator('.aiokc')).toBeVisible();
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  const c = await page.evaluate(() => window.__melete.ai.cfg());
  expect(c.agents).toHaveLength(2); expect(c.model).toBe('gemini-2.5-flash'); expect(c.agents[0].key).toBe('sk-SECRET-KEY'); // первый агент не тронут
  await expect(page.locator('.aiagchip')).toHaveCount(3); // два агента и «Добавить»
  void errors;
});

test('нейросеть: роли доступа и «Подробно»; плашки «Видит:» в чате меняют доступ кругом', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((c) => { try { if (!localStorage.getItem('melete.ai')) localStorage.setItem('melete.ai', JSON.stringify(c)); } catch { /* */ } }, CFG);
  await melete.open({ settings: { home: { off: [] } } });
  await page.evaluate(() => { window.__melete.ai.__test({ avail: true }); window.__melete.render(); });
  await page.waitForTimeout(400);
  const acc = () => page.evaluate(() => JSON.parse(localStorage.getItem('melete.ai')).access);
  // роли
  await melete.click('.avatar'); await page.waitForTimeout(500);
  await page.click('[data-pp="ai"]'); await page.waitForTimeout(400);
  await page.click('[data-ai-role="none"]'); await page.waitForTimeout(300);
  expect(Object.values(await acc()).every((v) => v === 'none')).toBe(true);
  await expect(page.locator('[data-ai-role="none"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-ai-sw="auto"]')).toHaveCount(0);
  await page.click('[data-ai-role="help"]'); await page.waitForTimeout(300);
  await page.click('.ask [data-k="yes"]'); await page.waitForTimeout(400); // «Помогает» открывает данные — спрашивает
  expect(await acc()).toMatchObject({ songs: 'write', media: 'write', studio: 'write', sets: 'write', show: 'read', settings: 'none', stats: 'read' });
  await expect(page.locator('[data-ai-role="help"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-ai-sw="auto"]')).toHaveCount(1);
  await page.click('[data-ai-role="look"]'); await page.waitForTimeout(300); await page.click('.ask [data-k="yes"]'); await page.waitForTimeout(400);
  expect(await acc()).toMatchObject({ songs: 'read', media: 'read', settings: 'none' });
  // «Подробно»: все области, у «только чтение» нет колонки «Правит»
  await page.click('[data-ai-act="detail"]'); await page.waitForTimeout(300);
  await expect(page.locator('.aitr:not(.hd)')).toHaveCount(12); // с блокнотом (28.12.2026)
  await expect(page.locator('button[data-ai-acc="stats"][data-v="write"]')).toHaveCount(0);
  await page.click('button[data-ai-acc="scenes"][data-v="write"]'); await page.waitForTimeout(300);
  expect((await acc()).scenes).toBe('write');
  if (process.env.UPD_SHOTS) { await page.screenshot({ path: process.env.UPD_SHOTS + '/ai-settings-new.png' }); }
  await page.click('[data-ai-role="none"]'); await page.waitForTimeout(300);
  // чат: плашки
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.evaluate(() => { const l = document.getElementById('panelLayer'); const b = l && l.querySelector('[data-act="pclose"]'); if (b) b.click(); }); await page.waitForTimeout(500);
  await page.locator('.topbar .hai[data-act="aichat"]').click(); await page.waitForTimeout(600);
  const songs = page.locator('[data-aictx] [data-cat="songs"]');
  await expect(songs).toHaveAttribute('aria-label', /Песни: не видит/);
  await songs.click(); await expect(songs).toHaveAttribute('aria-label', /Песни: смотрит/); expect((await acc()).songs).toBe('read');
  await songs.click(); await expect(songs).toHaveAttribute('aria-label', /Песни: правит/); expect((await acc()).songs).toBe('write');
  await songs.click(); await expect(songs).toHaveAttribute('aria-label', /Песни: не видит/); // по кругу
  const stats = page.locator('[data-aictx] [data-cat="stats"]');
  await stats.click(); await expect(stats).toHaveAttribute('aria-label', /Занятия: смотрит/); await stats.click(); await expect(stats).toHaveAttribute('aria-label', /Занятия: не видит/); // у «только чтение» — два положения
  if (process.env.UPD_SHOTS) await page.screenshot({ path: process.env.UPD_SHOTS + '/ai-chat-new.png' });
  void errors;
});
