// Самопроверка на устройстве: приложение само проверяет то, что в браузере разработчика не видно, —
// звук и его задержку, часы звукового потока, нагрузку, движок плеера, микрофон, запись, хранилище,
// встроенные модели, экран. Запускается по нажатию (панель → «Самопроверка»), ничего не отправляет:
// результат — в технический журнал (src/core/log.js), его прикладывает «Сообщить о проблеме».
// Во время проверки звучит короткий тихий сигнал — так видно, что до динамика звук доходит.
// Логика без DOM: экран — screens/selfcheck.js; те же проверки гоняет e2e-тест (tests/e2e/selfcheck.spec.js).
import { Capacitor } from '@capacitor/core';
import { peekContext, masterNode } from '../audio/context.js';
import { after, clockReady } from '../audio/clock.js';
import { createStretchPlayer, stretchAvailable } from '../audio/stretchplayer.js';
import { stemsNative } from '../audio/stems.js';
import { hasPack, packUrl } from './packs.js';
import { canRecord, pickType } from './recorder.js';
import { isDesktop, platformName } from './desktop.js';
import { log } from './log.js';
import { setLast } from './diag.js';

// Порядок — как на экране. st: 'ok' | 'warn' | 'fail' | 'skip'
export const CHECKS = ['sound', 'clock', 'load', 'bench', 'player', 'mic', 'rec', 'files', 'keys', 'storage', 'models', 'screen', 'env'];

export const STEP_MS = 9000; // одна проверка — не дольше
const ms = (s) => Math.round((s || 0) * 1000) + ' мс';
const db = (rms) => Math.round(20 * Math.log10(rms + 1e-9));
const sleep = (t) => new Promise((r) => setTimeout(r, t));
const withTimeout = (p, t = STEP_MS) => Promise.race([p, sleep(t).then(() => ({ st: 'fail', info: 'нет ответа за ' + Math.round(t / 1000) + ' с' }))]);
const rmsOf = (an) => { const b = new Float32Array(an.fftSize); an.getFloatTimeDomainData(b); let e = 0; for (const v of b) e += v * v; return Math.sqrt(e / b.length); };

// Короткий тон в общую шину: 440 Гц, тихо, dur секунд. Возвращает узел громкости (для записи — чтобы было что писать)
function tone(c, dur = 0.3, vol = 0.06) {
  const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.value = 440;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.setValueAtTime(vol, t + dur - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(masterNode()); o.start(t); o.stop(t + dur + 0.05);
  return g;
}

const checks = {
  // Контекст идёт, сигнал доходит до шины: тон → анализатор общего выхода
  async sound(app) {
    app.audio.unlock();
    const c = peekContext();
    if (!c) return { st: 'fail', info: 'звуковой контекст не создан' };
    if (c.state !== 'running') { try { await c.resume(); } catch { /* ниже */ } }
    if (c.state !== 'running') return { st: 'fail', info: 'контекст ' + c.state };
    const an = app.audio.analyser();
    if (!an) return { st: 'fail', info: 'нет анализатора выхода' };
    tone(c, 0.35);
    await sleep(220);
    const level = db(rmsOf(an));
    const lat = (c.baseLatency || 0) + (c.outputLatency || 0);
    const info = c.sampleRate + ' Гц, буфер ' + ms(c.baseLatency) + ', выход ' + ms(c.outputLatency) + ', сигнал ' + level + ' дБ';
    if (level < -60) return { st: 'fail', info: info + ' — до шины не доходит' };
    return { st: lat > 0.15 ? 'warn' : 'ok', info: info + (lat > 0.15 ? ' — большая задержка' : '') };
  },
  // Часы звукового потока (clock.js): тик приходит, и вовремя
  async clock() {
    const t0 = performance.now();
    const dt = await withTimeout(new Promise((r) => after(40, () => r(performance.now() - t0))), 1500);
    if (typeof dt !== 'number') return { st: 'fail', info: 'таймер звука не сработал' };
    const info = 'тик через ' + Math.round(dt) + ' мс' + (clockReady() ? '' : ', часы на запасном ходу (setInterval)');
    return { st: dt > 400 ? 'warn' : clockReady() ? 'ok' : 'warn', info };
  },
  // Измеритель нагрузки звукового потока
  async load(app) {
    const m = app.audio.load;
    if (!m) return { st: 'fail', info: 'контекста нет' };
    for (let i = 0; i < 15 && !m.ready; i++) await sleep(100);
    if (!m.ready) return { st: 'warn', info: 'измеритель не запустился' };
    await sleep(600);
    const v = Math.round(m.value * 100), pk = Math.round(m.peak * 100);
    return { st: v >= 90 ? 'fail' : v >= 70 ? 'warn' : 'ok', info: v + ' %, пик ' + pk + ' %' };
  },
  // Запас звука: обычная сцена (клавиши, воздушный пэд с реверберацией, ударные) считается офлайн тем же кодом,
  // что звучит вживую (render.js); во сколько раз быстрее реального времени. Меньше 1 — вживую не успеет, меньше 2,5 — мало запаса
  async bench(app) {
    if (typeof OfflineAudioContext === 'undefined') return { st: 'skip', info: 'нет офлайн-расчёта' };
    const [{ renderProject }, P] = await Promise.all([import('../audio/render.js'), import('../music/project.js')]);
    const p = P.newProject({ name: 'bench', bpm: 120 });
    p.tracks = [P.newTrack('notes', 0, { inst: 'fmep' }), P.newTrack('chords', 1, { inst: 'wair' }), P.newTrack('drums', 2)];
    p.clips = [];
    const n = P.newData('notes', 2); for (let i = 0; i < 16; i++) n.notes.push({ t: i / 2, d: 0.5, m: 60 + (i * 5) % 12, v: 0.8 });
    const ch = P.newData('chords', 2); P.setChord(ch, 0, 8, 0, 'maj');
    const dr = P.newData('drums', 2); dr.steps = { kick: [0, 8, 16, 24], snare: [4, 12, 20, 28], hat: Array.from({ length: 16 }, (_, i) => i * 2) };
    p.clips.push(P.newClip(p, p.tracks[0], 0, 8, n), P.newClip(p, p.tracks[1], 0, 8, ch), P.newClip(p, p.tracks[2], 0, 8, dr));
    const buf = await renderProject(P.normalizeProject(p), { live: app.audio.mixer, tail: 1 }), ms = buf.renderMs || 1;
    const x = buf.duration / (ms / 1000), verb = (app.audio.state() || {}).verb || '?';
    setLast('bench', { x: Math.round(x * 10) / 10, verb });
    const info = 'сцена ' + buf.duration.toFixed(1) + ' с за ' + Math.round(ms) + ' мс — в ' + x.toFixed(1) + ' раза быстрее реального времени, реверберация ' + verb;
    return { st: x < 1 ? 'fail' : x < 2.5 ? 'warn' : 'ok', info }; // медленнее реального — вживую не успеет; меньше 2,5 — мало запаса
  },
  // Движок плеера медиатеки (Signalsmith в AudioWorklet): молчит ли на этом устройстве
  async player() {
    const c = peekContext();
    if (!c) return { st: 'skip', info: 'звука нет' };
    if (!stretchAvailable()) return { st: 'warn', info: 'нет AudioWorklet — плеер на запасном движке, без тональности' };
    let p = null;
    try {
      p = await createStretchPlayer(c, masterNode());
      const r = await p.selfTest();
      if (!r) return { st: 'warn', info: 'контекст не идёт' };
      const info = Math.round(r.db) + ' дБ, задержка ' + ms(r.lat) + ', каналов ' + r.channels + (r.err ? ', ошибка: ' + r.err : '');
      return r.db < -60 ? { st: 'fail', info: info + ' — движок молчит, плеер на запасном' } : { st: 'ok', info };
    } catch (e) { return { st: 'fail', info: String((e && e.message) || e) }; }
    finally { try { p && p.destroy(); } catch { /* */ } }
  },
  // Микрофон: доступ и уровень за полсекунды (только анализ, никуда не пишется)
  async mic(app) {
    let m = null;
    try { m = await app.audio.openMic(); } catch (e) { return { st: 'fail', info: e && e.reason === 'denied' ? 'нет разрешения' : 'недоступен' }; }
    try {
      await sleep(500);
      const level = db(rmsOf(m.analyser));
      return { st: 'ok', info: 'уровень ' + level + ' дБ' + (level < -80 ? ' (тишина)' : '') };
    } finally { try { m.stop(); } catch { /* */ } }
  },
  // Запись звука приложения: отвод шины → MediaRecorder, полсекунды тона → файл не пустой
  async rec(app) {
    if (!canRecord()) return { st: 'fail', info: 'MediaRecorder недоступен' };
    const tap = app.audio.tap();
    if (!tap) return { st: 'fail', info: 'нет отвода звука' };
    const c = tap.ctx, dest = c.createMediaStreamDestination(), off = tap.into(dest);
    const type = pickType(['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']);
    const chunks = [];
    try {
      const mr = type ? new MediaRecorder(dest.stream, { mimeType: type }) : new MediaRecorder(dest.stream);
      mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      const done = new Promise((r) => { mr.onstop = r; mr.onerror = r; });
      mr.start(); tone(c, 0.6, 0.05);
      await sleep(700); mr.stop(); await withTimeout(done, 2000);
    } catch (e) { return { st: 'fail', info: String((e && e.message) || e) }; }
    finally { try { off && off(); } catch { /* */ } }
    const size = chunks.reduce((s, b) => s + b.size, 0);
    return size ? { st: 'ok', info: (type || 'по умолчанию') + ', ' + (size / 1024).toFixed(1) + ' КБ за 0,7 с' } : { st: 'fail', info: 'пустая запись' };
  },
  // IndexedDB: своя маленькая база — запись, чтение, удаление 64 КБ
  async files(app) {
    if (app.files && app.files.noDb) return { st: 'fail', info: 'хранилище файлов недоступно — файлы живут до перезагрузки' };
    if (!globalThis.indexedDB) return { st: 'fail', info: 'нет IndexedDB' };
    const t0 = performance.now();
    try {
      const dbh = await new Promise((res, rej) => { const q = indexedDB.open('melete-check', 1); q.onupgradeneeded = () => q.result.createObjectStore('k'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
      const tx = (mode, f) => new Promise((res, rej) => { const t = dbh.transaction('k', mode), r = f(t.objectStore('k')); t.oncomplete = () => res(r.result); t.onerror = () => rej(t.error); });
      const blob = new Blob([new Uint8Array(65536)]);
      await tx('readwrite', (s) => s.put(blob, 'x'));
      const got = await tx('readonly', (s) => s.get('x'));
      await tx('readwrite', (s) => s.delete('x'));
      dbh.close();
      if (!got || got.size !== 65536) return { st: 'fail', info: 'прочиталось не то' };
      const n = app.files ? app.files.list('audio').length + app.files.list('tab').length : 0;
      return { st: 'ok', info: Math.round(performance.now() - t0) + ' мс, файлов в медиатеке ' + n };
    } catch (e) { return { st: 'fail', info: String((e && e.message) || e) }; }
  },
  // Точность автоопределения тональности: записи с разбором и привязанной песней с тональностью — сравнение (music/keyaccuracy.js);
  // подробности (какие записи и что определилось) — в журнал. Записи, где человек правил разбор вручную (ana.cedit), не считаются
  async keys(app) {
    const { keyAccuracy } = await import('../music/keyaccuracy.js'), { parseKey, keyName } = await import('./songinfo.js');
    const pairs = [];
    for (const r of (app.files ? app.files.list('audio') : [])) {
      const a = r.ana;
      if (r.stem || !a || a.pc == null || a.cedit || !Array.isArray(r.songs)) continue;
      const song = r.songs.map((id) => app.store.songById(id)).find((x) => x && x.key && parseKey(x.key));
      if (song) pairs.push({ name: String(r.name || r.id).slice(0, 40), auto: { pc: a.pc, minor: a.minor }, truth: parseKey(song.key) });
    }
    if (pairs.length < 3) return { st: 'skip', info: 'мало записей с разбором и песней с тональностью: ' + pairs.length };
    const k = keyAccuracy(pairs), pct = Math.round(k.share * 100);
    k.bad.slice(0, 15).forEach((b) => log('check', 'тональность: у песни ' + keyName(b.truth.pc, b.truth.minor) + ', определилось ' + keyName(b.auto.pc, b.auto.minor) + ' (' + b.how + ') · ' + b.name, 'w'));
    return { st: pct >= 60 ? 'ok' : 'warn', info: 'совпало ' + k.exact + ' из ' + k.n + ' (' + pct + ' %); родственные: относительная ' + k.relative + ', параллельная ' + k.parallel + ', квинта ' + k.fifth + '; чужие ' + k.other };
  },
  // localStorage и место: занято / квота, постоянное ли хранилище
  async storage() {
    try { localStorage.setItem('melete.check', '1'); if (localStorage.getItem('melete.check') !== '1') throw new Error('read'); localStorage.removeItem('melete.check'); } catch { return { st: 'fail', info: 'localStorage не пишет — данные не сохранятся' }; }
    const mb = (n) => (n / 1048576).toFixed(0) + ' МБ';
    let est = null, persisted = null;
    try { est = await navigator.storage.estimate(); } catch { /* нет оценки */ }
    try { persisted = await navigator.storage.persisted(); } catch { /* нет API */ }
    const info = (est ? 'занято ' + mb(est.usage || 0) + ' из ' + mb(est.quota || 0) : 'оценки места нет') + (persisted === null ? '' : persisted ? ', постоянное' : ', не постоянное');
    const low = est && est.quota && est.quota - (est.usage || 0) < 200 * 1048576;
    return { st: low ? 'warn' : 'ok', info: info + (low ? ' — мало места' : '') };
  },
  // Встроенные модели и банки (APK и Windows): файлы на месте; пакеты (src/core/packs.js) — скачанные проверяются,
  // нескачанные — только сведения (их отсутствие — не сбой)
  async models() {
    if (typeof __WEB_BUILD__ !== 'undefined' && __WEB_BUILD__) return { st: 'skip', info: 'веб-версия без моделей' };
    const have = async (url) => {
      try {
        const r = await fetch(url, { headers: { Range: 'bytes=0-0' } });
        if (r.body) { try { await r.body.cancel(); } catch { /* */ } }
        return r.ok;
      } catch { return false; }
    };
    const want = [['тональность', 'models/mir/skey.onnx'], ['доли', 'models/mir/small0.onnx'], ['ноты', 'bp/model.json']];
    // Windows: модель дорожек зашита в программу сжатой, запрос отдаёт файл целиком — 180 МБ не укладываются в 9 с
    // (отчёт 23.10.2026); её читает сам движок, отсутствие видно по первому разделению
    if (isDesktop()) want.push(['аккорды', 'models/mir/chordnet.onnx']);
    const packed = [['рояль', 'models/piano/pack.json', 'piano'], ...(isDesktop() ? [] : [['вокал', 'models/mdx/vocals.onnx', 'vocals']])];
    const notYet = packed.filter(([, , id]) => !hasPack(id)).map(([n]) => n);
    const list = [...want.map(([n, p]) => [n, packUrl(p)]), ...packed.filter(([, , id]) => hasPack(id)).map(([n, p]) => [n, packUrl(p)])];
    const got = await Promise.all(list.map(([, u]) => have(u)));
    const missing = list.filter((_, i) => !got[i]).map(([n]) => n);
    const eng = stemsNative() ? 'нативный (' + platformName(Capacitor.isNativePlatform()) + ')' : 'веб (WebAssembly)';
    const tail = '; движок дорожек ' + eng + (notYet.length ? '; пакеты не скачаны: ' + notYet.join(', ') : '');
    return missing.length ? { st: missing.length === list.length ? 'fail' : 'warn', info: 'нет: ' + missing.join(', ') + tail } : { st: 'ok', info: 'все на месте' + tail };
  },
  // Экран: размер, масштаб, нет горизонтального переполнения
  async screen() {
    const de = document.documentElement;
    const over = de.scrollWidth > innerWidth + 1;
    const info = innerWidth + '×' + innerHeight + ' @' + (devicePixelRatio || 1) + ', экран ' + screen.width + '×' + screen.height;
    return over ? { st: 'fail', info: info + ' — страница шире окна на ' + (de.scrollWidth - innerWidth) + ' px' } : { st: 'ok', info };
  },
  // Окружение — только сведения: платформа, потоки, WebAssembly, MIDI, камеры, уведомления
  async env() {
    const n = navigator, out = [];
    out.push(platformName(Capacitor.isNativePlatform()));
    out.push('ядер ' + (n.hardwareConcurrency || '?') + (n.deviceMemory ? ', память ' + n.deviceMemory + ' ГБ' : ''));
    out.push(typeof WebAssembly === 'undefined' ? 'без WebAssembly' : globalThis.crossOriginIsolated ? 'WebAssembly с потоками' : 'WebAssembly без потоков');
    out.push(typeof AudioWorkletNode === 'undefined' ? 'без AudioWorklet' : 'AudioWorklet есть');
    out.push(n.requestMIDIAccess || Capacitor.isPluginAvailable('Midi') ? 'MIDI есть' : 'MIDI нет');
    try { const d = await n.mediaDevices.enumerateDevices(); out.push('камер ' + d.filter((x) => x.kind === 'videoinput').length + ', микрофонов ' + d.filter((x) => x.kind === 'audioinput').length); } catch { out.push('устройства не перечислены'); }
    if (Capacitor.isNativePlatform()) {
      try { const { LocalNotifications } = await import('@capacitor/local-notifications'); const p = await LocalNotifications.checkPermissions(); out.push('уведомления: ' + p.display); } catch { /* */ }
    } else if (typeof Notification !== 'undefined') out.push('уведомления: ' + Notification.permission);
    return { st: 'ok', info: out.join(', ') };
  },
};

// Запуск всех проверок по порядку; onStep(id, result) — после каждой. Возвращает [{ id, st, info }]
export async function runChecks(app, onStep = () => {}) {
  const out = [];
  log('check', 'самопроверка: начало');
  for (const id of CHECKS) {
    let r;
    try { r = await withTimeout(checks[id](app)); } catch (e) { r = { st: 'fail', info: String((e && e.message) || e) }; }
    if (!r || !r.st) r = { st: 'fail', info: 'нет результата' };
    out.push({ id, ...r });
    log('check', id + ': ' + r.info, r.st === 'fail' ? 'e' : r.st === 'warn' ? 'w' : 'i');
    onStep(id, r);
  }
  log('check', 'самопроверка: ' + summary(out));
  setLast('check', out.map((r) => ({ id: r.id, st: r.st, info: String(r.info || '').slice(0, 160) }))); // диагностика: последний итог
  return out;
}

// Счёт по исходам: { ok, warn, fail, skip }
export const counts = (res) => ({ ok: 0, warn: 0, fail: 0, skip: 0, ...Object.fromEntries(['ok', 'warn', 'fail', 'skip'].map((st) => [st, res.filter((r) => r.st === st).length])) });
const summary = (res) => { const n = counts(res); return n.ok + ' в порядке' + (n.warn ? ', ' + n.warn + ' с замечанием' : '') + (n.fail ? ', ' + n.fail + ' не прошло' : '') + (n.skip ? ', ' + n.skip + ' пропущено' : ''); };
