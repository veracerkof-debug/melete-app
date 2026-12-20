// Обновление из GitHub (решение автора 24.10.2026, DECISIONS). Сборок два канала: dev — каждая отправка в main
// (для автора), pre — тестерам, только по слову автора («выпускай»: ветка pre). У каждого канала свой релиз на GitHub
// (метка dev или pre), своё приложение и свои данные (Android: app.melete.dev и app.melete; Windows — свой
// идентификатор). Приложение спрашивает GitHub о релизе своего канала: метка сборки — маленький файл
// «<платформа>-<номер>.ver», CI кладёт его последним, после установочного файла. Пока файла нет или он грузится —
// обновления «нет»; тот же номер — тоже нет. Настройка «Обновление» (settings.updMode): «автоматически» (по умолчанию)
// — раз в сутки при запуске проверить, скачать (Android — только по Wi-Fi) и поставить: Windows — молча при закрытии
// программы (звук, запись и занятие не обрываются; src-tauri/src/update.rs), Android — системный установщик, одна
// кнопка «Установить»; с 26.11.2026 установка идёт через PackageInstaller, и когда прошлую версию поставило само Melete (Android 12+),
// обновление ставится без вопросов, пока приложение свёрнуто и ничего не звучит; «только по кнопке» — ничего само, всё из
// Профиль → Обновления. Данные остаются: тот же пакет и ключ подписи (Android), тот же идентификатор (Windows).
// С 02.12.2026 (слово автора): «Скачать новую версию» → скачивание → установка сама, сразу после скачивания; не началась за INSTALL_WAIT — кнопка «Установить»;
// во время игры, записи и в фоне сама не ставит (autoInstallBlock) — тогда кнопка.
// После обновления — «Что нового» (whatsnew.js). Веб-версия обновляется сама (service worker); Mac — позже.
// Linux — AppImage заменяет себя сам (update.rs); пакет .deb обновляется вручную новым пакетом (update_ok → false).
import { Capacitor, registerPlugin } from '@capacitor/core';
import { isDesktop } from './desktop.js';
import { log, logErr, markUpdateQuit } from './log.js';
import { t } from '../i18n/index.js';
import { REC } from '../audio/recstate.js';
import { classify, nextRetry, BG_WAIT } from './updretry.js';

export const REPO = 'veracerkof-debug/melete-app';
export const CHANNEL = typeof __CHANNEL__ !== 'undefined' && __CHANNEL__ === 'pre' ? 'pre' : 'dev';
export const BUILD = typeof __BUILD__ !== 'undefined' ? +__BUILD__ || 0 : 0; // 0 — собрано у себя: не обновляется
// Установочные файлы в релизе канала (имена — в .github/workflows)
export const FILES = {
  android: { pre: 'Melete-PreRelease.apk', dev: 'Melete-Dev.apk' },
  windows: { pre: 'Melete-Setup.exe', dev: 'Melete-Dev-Setup.exe' },
  linux: { pre: 'Melete.AppImage', dev: 'Melete-Dev.AppImage' },
};
// Сборка на GitHub Actions своего канала (слово автора 07.11.2026: «пока собирается — видно, примерно когда будет»)
export const WORKFLOWS = { android: 'android-beta.yml', windows: 'windows.yml', linux: 'linux.yml' };
const BRANCH = { dev: 'main', pre: 'pre' };
const ACTIVE = ['queued', 'in_progress', 'waiting', 'requested', 'pending'];
// Прогоны сборки (ответ GitHub) → { n, left, started, late } или null: идёт сборка новее установленной; сколько осталось —
// по медиане длительности последних удачных сборок (нет данных — 15 минут); дольше обычного — late
export function buildingOf(runs, build, now = Date.now()) {
  const list = Array.isArray(runs) ? runs : [];
  const act = list.filter((r) => ACTIVE.includes(r.status) && +r.run_number > build).sort((a, b) => b.run_number - a.run_number)[0];
  if (!act) return null;
  const durs = list.filter((r) => r.status === 'completed' && r.conclusion === 'success' && r.run_started_at && r.updated_at)
    .map((r) => Date.parse(r.updated_at) - Date.parse(r.run_started_at)).filter((d) => d > 0).sort((a, b) => a - b).slice(0, 7);
  const typical = durs.length ? durs[Math.floor(durs.length / 2)] : 15 * 60000;
  const started = Date.parse(act.run_started_at || act.created_at) || now, gone = Math.max(0, now - started);
  const left = Math.max(60000, typical - gone);
  return { n: +act.run_number, left, eta: now + left, started, typical, late: gone > typical, queued: act.status !== 'in_progress' };
}
const KEY = 'melete.upd'; // { at — последняя проверка, skip — номер сборки, от которой отказались }
const DAY = 864e5;

// Компьютерная версия на Linux — WebKitGTK: в строке браузера «Linux» (и нет «Android»)
export const isLinux = () => typeof navigator !== 'undefined' && /Linux/.test(navigator.userAgent || '') && !/Android/.test(navigator.userAgent || '');
export const platformOf = () => (Capacitor.isNativePlatform() ? 'android' : isDesktop() ? (isLinux() ? 'linux' : 'windows') : null);

// Ответ GitHub (релиз канала) → { build, url, size } или null: метка сборки и сам файл загружены полностью
export function parseRelease(rel, platform, channel) {
  const assets = (rel && rel.assets) || [], re = new RegExp('^' + platform + '-(\\d+)\\.ver$');
  let build = 0;
  for (const a of assets) { const m = re.exec(a.name || ''); if (m && a.state === 'uploaded') build = Math.max(build, +m[1]); }
  const file = assets.find((a) => a.name === FILES[platform][channel] && a.state === 'uploaded');
  return build && file ? { build, url: file.browser_download_url, size: file.size || 0 } : null;
}
export const isNewer = (info, build) => !!info && build > 0 && info.build > build;
export const MODES = ['auto', 'button'];
export const modeOf = (st) => (st && st.updMode === 'button' ? 'button' : 'auto');
// Пора ли проверять самой: только в «автоматически» и раз в сутки
// Проверка — раз в полчаса (слово автора 25.11.2026): при запуске, при возвращении в приложение и раз в 10 минут, пока оно открыто.
// У GitHub 60 запросов в час на адрес, поэтому запрос условный (ETag: ответ «не менялось» в лимит не идёт), а ход сборки спрашивается
// только когда открыты «Обновления». Режим «только по кнопке» тоже проверяет (карточка и точка сообщают), но сам ничего не скачивает
export const CHECK_EVERY = 30 * 60000;
export const due = (mem, now) => now - ((mem && mem.at) || 0) >= CHECK_EVERY;

// Установка после скачивания (Android, слово автора 02.12.2026): сама и сразу — но не посреди игры. Причина, по которой сама НЕ начинается
// (кнопка «Установить» остаётся), или '' — можно. Чистая: всё состояние приходит в параметрах (тесты — tests/update.test.js)
export const INSTALL_WAIT = 25000; // не началась за это время (окно системы не открылось, нет права) — кнопка «Установить» и запись в журнал
export function autoInstallBlock({ platform, ready = true, hidden = false, active = false, sounding = false, recording = false, installing = false } = {}) {
  if (platform !== 'android') return 'platform';
  if (!ready) return 'notready';
  if (installing) return 'busy';
  if (hidden) return 'hidden';
  if (recording) return 'rec';
  if (active) return 'session';
  if (sounding) return 'sound';
  return '';
}
// Что показывать по состоянию (экран «Обновления» и нижняя полоса): { kind, key } — kind: none | get | down | wait | installing | install
export function updAction(s, skipped = false) {
  if (!s) return { kind: 'none' };
  if (s.st === 'avail' && s.info && !skipped) return { kind: 'get', key: 'upd.get' };
  if (s.st === 'down') return s.wait ? { kind: 'wait' } : { kind: 'down' };
  if (s.st === 'ready') return s.inst === 'run' ? { kind: 'installing', key: 'upd.installing' } : { kind: 'install', key: 'upd.install' };
  return { kind: 'none' };
}

export const PAGES = 'https://' + REPO.split('/')[0] + '.github.io/' + REPO.split('/')[1] + '/rel/';
export const API_EVERY = 2 * 3600e3; // запасной путь через API GitHub — не чаще
const API_KEY = 'melete.upd.api';
const apiAt = () => { try { return +localStorage.getItem(API_KEY) || 0; } catch { return 0; } };
const markApi = () => { try { localStorage.setItem(API_KEY, String(Date.now())); } catch { /* */ } };
const REL = 'melete.upd.rel'; // последний ответ GitHub о релизе канала и его ETag — для условного запроса
const readRel = () => { try { const r = JSON.parse(localStorage.getItem(REL)); return r && r.etag && r.body ? r : null; } catch { return null; } };
const writeRel = (r) => { try { localStorage.setItem(REL, JSON.stringify(r)); } catch { /* без памяти — полный запрос */ } };
const readMem = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const writeMem = (m) => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* память недоступна */ } };

export function createUpdater(app) {
  let platform = platformOf();
  // Linux из пакета .deb (не AppImage) сама не обновляется — обновления не ищем
  if (platform === 'linux') import('@tauri-apps/api/core').then(({ invoke }) => invoke('update_ok')).then((ok) => { if (!ok) platform = null; }).catch(() => { platform = null; });
  const Native = platform === 'android' ? registerPlugin('Update') : null;
  const subs = new Set();
  // st: idle | checking | none | avail | down | ready | err; f — доля скачанного; wait — ждёт Wi-Fi; inst: 'run' — установка запущена,
  // 'stalled' — не началась/сорвалась (кнопка «Установить»)
  let s = { st: 'idle', info: null, f: 0, wait: false, at: readMem().at || 0 };
  // Уведомления об обновлении шлёт Android сам, и при закрытом приложении (UpdateBg.java, UpdateReceiver). Разрешение на них — один раз,
  // когда на глазах пошло скачивание (системное окно; позже уведомление «скачано» без него не придёт)
  const askNotify = async () => {
    if (platform !== 'android' || readMem().nperm) return;
    writeMem({ ...readMem(), nperm: 1 });
    try { const { LocalNotifications: LN } = await import('@capacitor/local-notifications'); const p = await LN.checkPermissions(); if (p.display === 'prompt' || p.display === 'prompt-with-rationale') await LN.requestPermissions(); } catch { /* нет плагина */ }
  };
  const onStage = () => { if (s.st === 'down' && typeof document !== 'undefined' && document.visibilityState === 'visible') askNotify(); };
  const set = (p) => { const was = s.st; s = { ...s, ...p }; if (s.st !== was) onStage(); subs.forEach((fn) => { try { fn(s); } catch { /* */ } }); };
  const mode = () => modeOf(app.store.state.settings);
  let poll = 0, path = '', tryAt = 0; // tryAt — последняя попытка проверки: под лимитом повторы не чаще раза в 2 минуты

  // Сначала — маленький файл релиза на сайте проекта (GitHub Pages, rel/<канал>.json, его пишет CI после каждой сборки):
  // у статических страниц нет лимита «60 запросов в час на адрес», который вечно выбирают чужие устройства в общей сети (слово автора 26.11.2026).
  // API GitHub — запасной путь, не чаще раза в 2 часа (между ними — сохранённый ответ)
  // Не вышло — в журнал (код причины): без этой строки «лимит GitHub» в отчёте не отличить от «файла на сайте нет»
  async function fetchStatic() {
    const t0 = Date.now(), why = (x) => { log('upd', 'rel/' + CHANNEL + '.json на сайте проекта: ' + x + ' за ' + (Date.now() - t0) + ' мс — запасной путь через API GitHub', 'w'); return null; };
    try {
      const r = await fetch(PAGES + CHANNEL + '.json?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store' });
      if (!r.ok) return why('ответ ' + r.status + ' (код http)');
      const body = await r.json();
      return body && Array.isArray(body.assets) ? body : why('нет списка файлов (код format)');
    } catch (e) { return why(((e && (e.name || e.message)) || e) + ' (код net)'); }
  }
  // Запомненный лимит API GitHub (помнится и после перезапуска) — касается только api.github.com, не файла на сайте
  const limitAt = () => Math.max(s.limit || 0, readMem().limit || 0);
  // Запрос к GitHub; сбой сети (смена Wi-Fi ↔ мобильная, сеть ещё не поднялась) — ещё две попытки с паузой.
  // Лимит GitHub (403/429: 60 запросов в час с одного адреса — общий у всех устройств одной сети Wi-Fi) — без повторов.
  async function fetchRelease() {
    const st = await fetchStatic();
    if (st) { if (readMem().limit) writeMem({ ...readMem(), limit: 0 }); return st; } // файл на сайте ответил — лимит API больше не мешает
    // лимит API ещё действует — не спрашивать зря, ответ всё равно «лимит»
    const lim = limitAt();
    if (lim > Date.now()) throw Object.assign(new Error('GitHub: лимит запросов этой сети ещё действует, до ' + new Date(lim).toLocaleTimeString() + '; файл на сайте проекта недоступен'), { limit: lim });
    const saved = readRel();
    if (saved && Date.now() - apiAt() < API_EVERY) return saved.body; // запасной путь недавно использован — не тратить лимит
    markApi();
    for (let k = 0; ; k++) {
      try {
        const cached = readRel();
        const r = await fetch('https://api.github.com/repos/' + REPO + '/releases/tags/' + CHANNEL, { headers: { Accept: 'application/vnd.github+json', ...(cached ? { 'If-None-Match': cached.etag } : {}) }, cache: 'no-store' });
        if (r.status === 304 && cached) return cached.body;
        if (r.ok) { const body = await r.json(), etag = r.headers.get('etag'); if (etag) writeRel({ etag, body }); return body; }
        const left = r.headers.get('x-ratelimit-remaining'), reset = +r.headers.get('x-ratelimit-reset') || 0;
        if (r.status === 429 || (r.status === 403 && left === '0')) throw Object.assign(new Error('GitHub: лимит запросов этой сети, до ' + new Date(reset * 1000).toLocaleTimeString()), { limit: reset * 1000 });
        if (r.status < 500 || k >= 2) throw new Error('GitHub ' + r.status);
      } catch (e) { if (e.limit || /^GitHub \d/.test(e.message) || k >= 2) throw e; }
      await new Promise((ok) => setTimeout(ok, 2000 * (k + 1)));
    }
  }

  // Идёт ли сборка канала (один запрос; не вышло — просто ничего не показываем)
  async function fetchBuilding() {
    if (limitAt() > Date.now()) return s.building || null; // тот же API GitHub — под лимитом не спрашивать
    try {
      const r = await fetch('https://api.github.com/repos/' + REPO + '/actions/workflows/' + WORKFLOWS[platform] + '/runs?branch=' + BRANCH[CHANNEL] + '&per_page=12&t=' + Date.now(), { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
      if (!r.ok) return null;
      return buildingOf((await r.json()).workflow_runs, Math.max(BUILD, (s.info && s.info.build) || 0));
    } catch { return null; }
  }

  async function check({ building: withBuild = false } = {}) {
    if (!platform || s.st === 'checking' || s.st === 'down' || s.st === 'ready') return s; // скачано — ждёт установки, не сбрасывать
    // Запомненный лимит GitHub не останавливает проверку: сначала файл на сайте проекта (у него лимита нет), лимит —
    // только для запасного пути через API (раньше лимит возвращал «ошибку» до файла на сайте, и проверки не шли весь день)
    tryAt = Date.now();
    set({ st: 'checking' });
    try {
      const info = parseRelease(await fetchRelease(), platform, CHANNEL), at = Date.now();
      writeMem({ ...readMem(), at });
      const fresh = isNewer(info, BUILD);
      log('upd', 'проверка ' + CHANNEL + ': у нас ' + BUILD + ', на GitHub ' + (info ? info.build : '—') + (fresh ? ' — есть новая' : ''));
      if (!fresh || (info && info.build !== failBuild)) { fails = 0; bgCount = 0; bgHold = false; clearRetry(); } // другая сборка — счёт сбоев сначала
      set({ st: fresh ? 'avail' : 'none', info: fresh ? info : null, at, limit: 0, ...(fresh ? {} : { dlErr: null }) });
      const building = withBuild ? await fetchBuilding() : (fresh ? null : s.building || null);
      if (withBuild && building) log('upd', 'на GitHub собирается сборка ' + building.n + ', осталось около ' + Math.round(building.left / 60000) + ' мин');
      set({ building });
    } catch (e) {
      // лимит запросов — не ошибка приложения: запомнить срок и подождать (предупреждение, не ошибка в диагностике)
      if (e.limit) { writeMem({ ...readMem(), limit: e.limit }); log('upd', e.message, 'w'); } else logErr('upd', e);
      set({ st: 'err', limit: e.limit || 0 });
    }
    return s;
  }

  // mobile — качать и по мобильной сети: настройка «Мобильная сеть» (settings.updMobile) или «Сейчас» на полосе ожидания Wi-Fi
  let dlId = null;
  // Android: фон мог уже скачать (или качает) эту сборку при закрытом приложении — подхватить, не качая заново
  async function adopt() {
    if (platform !== 'android') return null;
    try { return await Native.pending(); } catch { return null; }
  }
  // Настройки для фона (Android): канал, номер, режим, тексты уведомлений на языке приложения — проверка раз в 30 минут идёт и при закрытом приложении
  function configure() {
    if (platform !== 'android' || !BUILD) return;
    const x = (k) => t(k, { n: '{n}' });
    Native.configure({ channel: CHANNEL, build: BUILD, apkName: FILES.android[CHANNEL], auto: mode() === 'auto',
      texts: { txtReadyT: x('upd.nt.ready'), txtReadyB: t('upd.nt.readyBody'), txtAvailT: x('upd.nt.avail'), txtAvailB: t('upd.nt.availBody'), chName: 'Melete · ' + t('upd.title') } }).catch(() => {});
  }
  // Сбои скачивания: счётчик подряд идущих, срок следующей попытки, ждём возвращения на экран
  let fails = 0, bgCount = 0, failBuild = 0, nextAt = 0, retryTimer = 0, bgHold = false, wasHidden = false, starting = false, dl = null;
  const clearRetry = () => { clearTimeout(retryTimer); retryTimer = 0; nextAt = 0; };
  const netInfo = () => {
    const c = typeof navigator !== 'undefined' && navigator.connection;
    return 'онлайн=' + (typeof navigator !== 'undefined' ? navigator.onLine : '?') + (c ? ', ' + (c.type || '') + (c.effectiveType ? '/' + c.effectiveType : '') : '');
  };
  // Единая обработка сбоя скачивания (правило 15): причина всегда, сколько получено, время, на экране ли, сеть, способ, номер попытки
  function dlFail(raw, extra = '') {
    clearInterval(poll);
    const c = classify(raw), d = dl || {}, hidden = typeof document !== 'undefined' && document.hidden;
    const bg = (hidden || wasHidden) && c.code !== 'space' && !c.code.startsWith('http-4') && bgCount < 3; // трижды подряд «из-за фона» — уже обычный сбой
    const mb = (n) => (n > 0 ? (n / 1048576).toFixed(1) : '0');
    const rep = 'получено ' + mb(d.got) + ' из ' + (d.total > 0 ? mb(d.total) : '?') + ' МБ, ' + Math.round((Date.now() - (d.t0 || Date.now())) / 1000) + ' с, '
      + (hidden ? 'в фоне' : wasHidden ? 'на экране, но был в фоне' : 'на экране') + ', ' + netInfo() + ', ' + (d.how || '?') + ', попытка ' + (fails + (bg ? 0 : 1));
    const build = s.info ? s.info.build : 0;
    if (failBuild !== build) { fails = 0; failBuild = build; }
    if (bg) { // ушли в фон — это не сбой сети: не считаем и не повторяем, пока не вернулись на экран
      bgHold = true; bgCount++;
      log('upd', 'скачивание прервано (приложение ушло в фон), код ' + c.code + ': ' + (raw || 'без текста') + extra + ' — ' + rep + '; повтор через ' + BG_WAIT / 1000 + ' с после возврата', 'w');
      set({ st: 'avail', f: 0, wait: false, dlErr: { key: 'cut', code: 'bg', n: fails } });
      if (typeof document !== 'undefined' && !document.hidden) resumeDl();
      return;
    }
    fails++; bgCount = 0;
    const nx = nextRetry(fails, c.code);
    nextAt = nx.at;
    log('upd', 'скачивание не удалось, код ' + c.code + ': ' + (raw || 'без текста') + extra + ' — ' + rep + '; повтор через ' + Math.round(nx.delay / 1000) + ' с', 'w');
    set({ st: 'avail', f: 0, wait: false, dlErr: { key: c.key, code: c.code, n: fails, at: nx.at } });
    clearTimeout(retryTimer);
    if (mode() === 'auto') retryTimer = setTimeout(() => { retryTimer = 0; tryAuto(); }, nx.delay);
  }
  // Вернулись на экран после прерывания в фоне: ждём BG_WAIT и делаем одну попытку
  function resumeDl() {
    if (!bgHold) return;
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { retryTimer = 0; if (typeof document !== 'undefined' && document.hidden) return; bgHold = false; if (s.st === 'avail' && mode() === 'auto') download({ auto: true, force: true }); }, BG_WAIT);
  }
  // Автоматическая попытка: не раньше срока, не в фоне после сбоя
  function tryAuto() {
    if (s.st !== 'avail' || !s.info || mode() !== 'auto') return;
    if (typeof document !== 'undefined' && document.hidden && (fails || bgHold)) { bgHold = true; return; } // дождёмся возвращения на экран
    download({ auto: true });
  }
  let pollGen = 0;
  function watch(id) {
    clearInterval(poll);
    const gen = ++pollGen; let busy = false; // журнал Honor 02.12: после паузы потока пять опросов сработали разом → пять «сбоев» и три «скачано»
    poll = setInterval(async () => {
      if (busy || gen !== pollGen) return; busy = true;
      let r; try { r = await Native.status({ id }); } catch (e) { busy = false; if (gen === pollGen) { pollGen++; dlFail('status: ' + ((e && e.message) || e)); } return; }
      busy = false; if (gen !== pollGen) return;
      if (dl) { dl.got = r.got || 0; dl.total = r.total || 0; if (r.via) dl.how = r.via === 'own' ? 'мобильная, своё' : 'Wi-Fi, системный загрузчик'; }
      if (r.status === 'done') { pollGen++; clearInterval(poll); fails = 0; bgCount = 0; bgHold = false; clearRetry(); log('upd', 'скачано: сборка ' + (s.info && s.info.build) + (dl ? ', ' + Math.round((dl.got || 0) / 1048576) + ' МБ за ' + Math.round((Date.now() - dl.t0) / 1000) + ' с' : '')); set({ st: 'ready', f: 1, dlErr: null }); }
      else if (r.status === 'fail') { pollGen++; dlFail(r.reason); }
      else set({ f: r.total > 0 ? r.got / r.total : 0, wait: r.status === 'wait' });
    }, 1000);
  }
  // auto — вызвано само (не кнопкой): уважает паузу после сбоя; force — одна попытка после возврата из фона; одно скачивание за раз
  async function download({ mobile = !!app.store.state.settings.updMobile, auto = false, force = false } = {}) {
    if (s.st !== 'avail' || !s.info || starting) return;
    if (auto && !force && (nextAt > Date.now() || bgHold || retryTimer)) return;
    starting = true;
    try {
      if (!auto) { clearRetry(); bgHold = false; }
      wasHidden = typeof document !== 'undefined' && document.hidden;
      const pend = await adopt();
      if (pend && pend.build === s.info.build && pend.state === 'ready') { log('upd', 'сборка ' + pend.build + ' уже скачана фоном'); set({ st: 'ready', f: 1, dlErr: null }); return; }
      if (pend && pend.build === s.info.build && pend.state === 'down' && !mobile) { log('upd', 'сборка ' + pend.build + ' качается фоном — подхватываю'); dl = { t0: Date.now(), how: 'Wi-Fi, системный загрузчик', got: 0, total: 0 }; set({ st: 'down', f: 0, wait: false }); dlId = pend.id; watch(pend.id); return; }
      set({ st: 'down', f: 0, wait: false, inst: '' });
      dl = { t0: Date.now(), how: mobile ? 'мобильная, своё' : 'Wi-Fi, системный загрузчик', got: 0, total: 0 };
      try {
        if (platform === 'android') {
          log('upd', 'скачивание: ' + (mobile ? 'любая сеть (своё)' : 'только Wi-Fi (системный загрузчик)') + ', сборка ' + s.info.build + ', ' + (s.info.size ? Math.round(s.info.size / 1048576) + ' МБ' : 'размер ?') + ', ' + (auto ? 'само' : 'кнопка') + ', попытка ' + (fails + 1) + ', ' + (typeof document !== 'undefined' && document.hidden ? 'в фоне' : 'на экране') + ', ' + netInfo());
          const { id } = await Native.download({ url: s.info.url, wifi: !mobile, build: s.info.build });
          dlId = id;
          watch(id);
        } else {
          const { invoke } = await import('@tauri-apps/api/core'), { listen } = await import('@tauri-apps/api/event');
          const un = await listen('update-progress', (e) => set({ f: +e.payload || 0 }));
          try { path = await invoke('update_download', { url: s.info.url }); } finally { un(); }
          log('upd', 'скачано: сборка ' + s.info.build);
          fails = 0; set({ st: 'ready', f: 1, dlErr: null });
          // «автоматически»: поставится само при закрытии программы
          if (mode() === 'auto') { await safeCopy(); await invoke('update_pending', { path }); set({ onClose: true }); }
        }
      } catch (e) { dlFail((e && e.message) || String(e), ' [' + ((e && e.name) || 'ошибка') + ']'); }
    } finally { starting = false; }
  }

  // Перед установкой — копия данных: на устройстве (snapshots.js) и в папку Melete, если выбрана
  async function safeCopy() {
    try { app.store.save(); } catch (e) { log('update', 'сохранение данных перед обновлением не прошло — ' + (e && (e.name || e.message) || e), 'w'); }
    if (app.snapshots) await app.snapshots.take('update', { build: s.info ? s.info.build : 0 });
    if (app.folder && app.folder.state && app.folder.state.ok && app.folder.saveBackup) { try { await app.folder.saveBackup(); } catch (e) { log('upd', 'копия в папку Melete перед обновлением не сохранена (копия на устройстве есть): ' + ((e && e.message) || e), 'w'); } }
  }
  // Установка не началась или сорвалась: кнопка «Установить» остаётся, в журнал — способ, сборка, размер, время, причина (правило 15)
  const stall = (why, how, t0) => {
    clearTimeout(instTimer);
    log('upd', 'установка сборки ' + (s.info ? s.info.build : '?') + ' не началась (' + how + '): ' + why + ', ' + Math.round((Date.now() - t0) / 1000) + ' с, ' + (s.info && s.info.size ? Math.round(s.info.size / 1048576) + ' МБ' : 'размер ?'), 'w');
    set({ inst: 'stalled' });
  };
  let instTimer = 0;
  // Установка (данные остаются; копия — на всякий случай). quiet — само (без перехода в настройки системы); how — способ для журнала
  async function install(quiet = false, how = 'кнопка') {
    if (s.st !== 'ready') return;
    const t0 = Date.now();
    await safeCopy();
    log('upd', 'установка сборки ' + (s.info ? s.info.build : '?') + ' (' + how + ', ' + (s.info && s.info.size ? Math.round(s.info.size / 1048576) + ' МБ' : 'размер ?') + ', ' + (typeof document !== 'undefined' && document.hidden ? 'в фоне' : 'на экране') + ')');
    markUpdateQuit(); // закрытие на установку — не вылет
    if (platform === 'android') {
      const { ok } = await Native.canInstall();
      if (!ok) { // разрешить установку из Melete — один раз, в настройках системы; само в настройки не уходит
        if (quiet) { stall('нет права «установка неизвестных приложений»', how, t0); return null; }
        log('upd', 'нет права на установку — открыты настройки системы', 'w'); await Native.allowInstall(); set({ inst: 'stalled' }); return 'allow';
      }
      set({ inst: 'run' });
      // через PackageInstaller: после первой такой установки Android 12+ обновляет без вопросов; не вышло — прежний системный установщик (с кнопкой)
      try { await Native.installQuiet(); } catch (e) { logErr('upd', e); if (quiet) { stall('PackageInstaller: ' + ((e && e.message) || e), how, t0); return null; } try { await Native.install(); } catch (e2) { stall('системный установщик: ' + ((e2 && e2.message) || e2), how, t0); return null; } }
      // успех заменяет процесс; жив спустя INSTALL_WAIT — установка не началась (окно не открылось или его закрыли)
      clearTimeout(instTimer);
      instTimer = setTimeout(async () => {
        if (s.st !== 'ready' || s.inst !== 'run') return;
        let res = ''; try { res = (await Native.quiet()).result || ''; } catch { /* */ }
        stall(res || 'нет ответа системы', how, t0);
      }, INSTALL_WAIT);
    } else {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('update_install', { path }); // окно закрывается, установщик ставит молча и запускает заново
    }
    return 'ok';
  }
  // Приложение снова на экране, а установка «идёт»: окно системы закрыли или она сорвалась — кнопка «Установить»
  const resumed = () => { if (typeof document !== 'undefined' && !document.hidden && s.st === 'ready' && s.inst === 'run') setTimeout(() => { if (s.st === 'ready' && s.inst === 'run' && !document.hidden) stall('окно установки закрыто', 'возврат в приложение', Date.now() - 2000); }, 2000); };

  // Сама после скачивания (слово автора 02.12.2026): только на экране, не во время занятия, звука и записи; иначе — кнопка «Установить»
  // (и уведомление «скачано» — UpdateReceiver). Один раз на сборку и причину: журнал не засоряется
  const noted = new Set();
  async function autoInstall(how) {
    if (platform !== 'android' || s.st !== 'ready' || s.inst === 'stalled' || typeof document === 'undefined') return; // сорвалась — только кнопкой
    const block = autoInstallBlock({ platform, hidden: document.hidden, installing: s.inst === 'run',
      active: !!app.active, sounding: !!(app.sounding && app.sounding()), recording: !!REC.voice || !!(app.rec && app.rec.active) });
    if (block) {
      const k = (s.info ? s.info.build : '?') + block;
      if (!noted.has(k) && block !== 'busy') { noted.add(k); log('upd', 'автоустановка сборки ' + (s.info ? s.info.build : '?') + ' не начата (' + how + '): ' + block + ' — кнопка «Установить»'); }
      return;
    }
    try { await install(true, 'само, ' + how); } catch (e) { logErr('upd', e); set({ inst: 'stalled' }); }
  }

  // Тихая установка (слово автора 26.11.2026: «как в Deixis»): Android 12+, прошлую версию поставило само Melete; пока приложение
  // свёрнуто больше 45 с, ничего не звучит, нет занятия и записи — установка заменяет процесс, посреди игры её не бывает.
  // На экране после скачивания ставит autoInstall (с 02.12.2026)
  let hiddenAt = 0;
  async function quietTry() {
    if (platform !== 'android' || CHANNEL !== 'dev' || mode() !== 'auto' || s.st !== 'ready' || s.inst === 'run' || typeof document === 'undefined') return;
    if (!document.hidden || Date.now() - hiddenAt < 45000) return;
    try {
      if (app.active || (app.sounding && app.sounding()) || REC.voice || (app.rec && app.rec.active)) return;
      const q = await Native.quiet(); if (!q.silent) return;
      await install(true, 'тихо в фоне');
    } catch (e) { logErr('upd', e); }
  }

  const api = {
    platform, channel: CHANNEL, build: BUILD,
    quietTry, autoInstall,
    get state() { return s; },
    get mode() { return mode(); },
    // «Потом»: эту сборку больше не предлагать (следующую — предложит)
    skip() { if (s.info) writeMem({ ...readMem(), skip: s.info.build }); set({ st: 'none' }); },
    get skipped() { return !!s.info && readMem().skip === s.info.build; },
    check, download, install,
    // ждёт Wi-Fi, а нужно сейчас: то же скачивание заново — по любой сети
    async now() { if (platform !== 'android' || s.st !== 'down' || !s.wait) return; clearInterval(poll); try { await Native.cancel({ id: dlId }); } catch { /* уже нет */ } set({ st: 'avail' }); log('upd', 'скачивание по мобильной сети'); return download({ mobile: true }); },
    // при запуске: тихо, раз в сутки, не мешая звуку и занятию — через полминуты после старта
    // «автоматически»: найдено новое — сразу скачать (Android ждёт Wi-Fi сам)
    configure,
    auto() {
      if (!platform || !BUILD) return;
      configure();
      adopt().then((pend) => { if (pend && pend.state === 'ready' && s.st === 'idle') set({ st: 'ready', f: 1, info: { build: pend.build, url: '', size: 0 } }); });
      const go = () => { if (!due(readMem(), Date.now()) || s.st === 'ready' || s.st === 'down') return; check().then(() => { if (s.st === 'avail' && mode() === 'auto') tryAuto(); }).catch(() => {}); };
      setTimeout(go, 30000);
      setInterval(go, 10 * 60000);
      if (typeof document !== 'undefined') { hiddenAt = document.hidden ? Date.now() : 0; document.addEventListener('visibilitychange', () => { hiddenAt = document.hidden ? Date.now() : 0; if (document.hidden) setTimeout(quietTry, 46000); }); }
      setInterval(quietTry, 60000);
      let prevSt = ''; subs.add((st) => { const was = prevSt; prevSt = st && st.st; if (prevSt === 'ready' && was !== 'ready') setTimeout(() => autoInstall('после скачивания'), 1500); }); // скачалось — поставить, если никто не играет
      // при запуске скачанное фоном само НЕ ставится (окно установки не должно выскакивать, когда человек пришёл играть): на экране «Обновления» кнопка «Установить»
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) { setTimeout(go, 2000); resumed(); resumeDl(); } });
    },
    // Проверка не удалась (нет сети, сеть переключилась) — повторить, когда сеть вернулась или приложение снова на экране;
    // «Обновления» открыты — проверить, если последняя проверка старше пары минут
    retry() { if (platform && BUILD && s.st === 'err' && (!(s.limit > Date.now()) || Date.now() - tryAt > 120000)) check().then(() => { if (s.st === 'avail' && mode() === 'auto') tryAuto(); }).catch(() => {}); },
    fresh() { if (platform && (s.st === 'idle' || s.st === 'none' || (s.st === 'err' && (!(s.limit > Date.now()) || Date.now() - tryAt > 120000))) && Date.now() - (s.at || 0) > 120000) check({ building: true }); },
    // Касание уведомления: скачано — ставить сразу; иначе просто главная (там карточка). → 'allow' | 'ok' | null
    async tap() {
      if (platform === 'android') { try { Native.hideNotice(); } catch { /* */ } }
      if (s.st !== 'ready') { // приложение запущено касанием, а своя проверка ещё не было: скачанное фоном берём из файла
        const pend = await adopt();
        if (pend && pend.state === 'ready') set({ st: 'ready', f: 1, info: { build: pend.build, url: '', size: 0 } });
      }
      if (s.st !== 'ready') return null;
      try { return await install(false, 'уведомление'); } catch (e) { logErr('upd', e); return null; }
    },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
  if (platform && typeof window !== 'undefined') {
    window.addEventListener('online', () => setTimeout(() => api.retry(), 3000));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) api.retry(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && s.st === 'down') wasHidden = true; });
    const nc = typeof navigator !== 'undefined' && navigator.connection;
    if (nc && nc.addEventListener) nc.addEventListener('change', () => setTimeout(() => api.retry(), 3000));
  }
  return api;
}
