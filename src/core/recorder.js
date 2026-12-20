// Запись в инструментах. Два источника, каждый можно выключить и сделать громче или тише прямо во время записи:
// звук приложения (всё, что звучит, после компрессора и прямой выход метронома; баланс инструментов — в микшере)
// и микрофон (живой инструмент или голос). Мониторинг — микрофон в наушники, через гейт: звук проходит, только
// когда он громче порога (тихий шум и случайные звуки не слышны), и сам выключается, если громкость резко растёт
// и держится (обратная связь «динамик → микрофон»). Видео — от модуля (терменвокс: камера и рисунок поверх).
// Вход (микрофон телефона, гарнитура, USB, Bluetooth) и выход мониторинга выбираются, как в диктофоне: та же
// система (src/audio/voiceengine.js) — на Android вход направляется маршрутом, в браузере — deviceId и setSinkId.
// Готовая запись сохраняется в медиатеку (files.js) — на устройстве, никуда не отправляется.
// MIDI (пианино, глайдер, терменвокс): не звук, а сама игра — события модуля (src/music/midi.js); сохраняется
// файлом .mid (kind: 'midi', tool — модуль) вместе с точной записью для воспроизведения в самом инструменте (take).
import { engine } from '../audio/voiceengine.js';
import { micOpen, recBeginAsk, setStopper } from '../audio/micowner.js';
import { setOutput } from '../audio/livefx.js';
import { writeMidi, takeDur } from '../music/midi.js';
import { idbBackend, spoolTake, leftovers, headOk, durOfParts } from './recspool.js';
import { log } from './log.js';
import { t } from '../i18n/index.js';
const SLICE = 1000; // мс: кусок записи на диск (и мера длительности оборванной записи)
const AUDIO_TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'];
const VIDEO_TYPES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm'];
export const VOL_MAX = 2;               // громкость источника в записи: 0…200 %
export const GATE_MIN = -70, GATE_MAX = -20; // порог гейта, дБ
const GATE_HOLD = 180;                  // гейт держится открытым после звука, мс
const HOWL_DB = -4, HOWL_MS = 450;      // так громко и так долго — похоже на обратную связь

export const DEFAULT_PREFS = { app: true, appVol: 1, mic: false, micVol: 1, mon: false, monVol: 0.8, gate: -50, video: false, in: null, out: null };

export function pickType(list, can = (t) => globalThis.MediaRecorder && MediaRecorder.isTypeSupported(t)) {
  return list.find((t) => { try { return can(t); } catch { return false; } }) || '';
}
export const extOf = (type) => (type.includes('mp4') ? (type.startsWith('video') ? 'mp4' : 'm4a') : type.includes('ogg') ? 'ogg' : 'webm');
export const canRecord = () => !!(globalThis.MediaRecorder && globalThis.MediaStream);
export const dbOf = (rms) => (rms > 1e-6 ? 20 * Math.log10(rms) : -120);

// Имя файла: «Инструмент — 9 окт., 18:42»
export function recName(tool, at, locale = 'ru') {
  let d;
  try { d = new Date(at).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { d = new Date(at).toISOString().slice(0, 16).replace('T', ' '); }
  return tool + ' — ' + d;
}

// Гейт: открыт, пока уровень выше порога, и ещё hold мс после; howl — громко дольше HOWL_MS (без времени — false)
export function createGate() {
  let openUntil = -1, loudSince = null;
  return {
    step(db, thr, t) {
      if (db >= thr) openUntil = t + GATE_HOLD;
      loudSince = db >= HOWL_DB ? loudSince ?? t : null;
      return { open: t < openUntil, howl: loudSince != null && t - loudSince >= HOWL_MS };
    },
    reset() { openUntil = -1; loudSince = null; },
  };
}

// app.audio.tap() — отвод звука, app.files — медиатека, app.store.state.settings.rec — настройки. Одна запись за раз.
// spool — хранилище кусков записи (recspool.js; по умолчанию IndexedDB)
// onRouteFail() — выбранный вход не удалось направить (Android): запись идёт со встроенного микрофона, человеку сказать
export function createRecorder(app, { spool = idbBackend(), onDiskFail = null, onRouteFail = null } = {}) {
  let cur = null, chain = null, silentSince = 0, over = null;
  const subs = new Set();
  const emit = () => subs.forEach((fn) => fn(cur));
  const prefs = () => {
    const st = app.store.state.settings, p = (st.rec = { ...DEFAULT_PREFS, ...(st.rec || {}) });
    return p;
  };
  // На время одной записи источники можно задать поверх настроек, не меняя их (блокнот: «Записать звук» — только микрофон)
  const eff = () => (over ? { ...prefs(), ...over } : prefs());
  const meter = { db: -120, open: false, howl: null }; // уровень микрофона для листа записи

  // Цепочка: приложение → appGain → dest; микрофон → micGain → dest, → анализатор, → monGain → gateGain → динамики
  function build() {
    if (chain) return chain;
    const tap = app.audio.tap();
    if (!tap) return null;
    // отвод приложения → громкость записи → dest
    const c = tap.ctx, appGain = c.createGain(), dest = c.createMediaStreamDestination(), offApp = tap.into(appGain);
    appGain.connect(dest);
    chain = { c, dest, appGain, offApp, mic: null };
    // выход мониторинга (и всего звука приложения, пока открыта запись) — где браузер умеет выбирать
    if (prefs().out) setOutput(c, prefs().out);
    apply();
    return chain;
  }
  // Готовая (или восстановленная) запись → медиатека; куски на диске удаляются только после удачного сохранения —
  // не сохранилось (место, база) — останутся и придут при следующем запуске
  async function saveTake(id, blob, m, dur, extra = {}) {
    let head = null;
    try { head = new Uint8Array(await blob.slice(0, 16).arrayBuffer()); } catch { /* нечем прочитать */ }
    if (head && !headOk(head, m.type || '')) log('rec', 'запись ' + id + ': начало файла не похоже на ' + (m.type || '?') + ' — сохранена как есть', 'w');
    const rec = { id, name: m.name + '.' + extOf(m.type || ''), size: blob.size, type: blob.type, songs: m.songs || [],
      created: Date.now(), blob, kind: 'audio', ...(dur ? { dur } : {}), ...(m.video ? { video: true } : {}),
      ...(m.tool ? { rtool: m.tool } : {}), ...(m.ses ? { ses: m.ses } : {}), ...(m.extra && typeof m.extra === 'object' ? m.extra : {}), ...extra }; // rtool, ses — откуда запись: инструмент и вид сессии (папки медиатеки); extra — пометки модуля (блокнот: nb)
    try { if ((await app.files.add(rec)) === false) throw new Error(rec.unsaved ? 'нет места' : 'база недоступна'); } catch (e) { log('rec', 'запись ' + id + ' не сохранилась: ' + (e && e.message || e) + ' — куски остаются на диске', 'e'); return null; }
    await spool.drop(id).catch((e) => log('rec', 'запись ' + id + ': куски на диске не убраны — ' + (e && (e.name || e.message) || e), 'w'));
    return rec;
  }

  // Микрофон открывается одним запросом на цепочку: «лист открыт» и «Запись» вместе не открывают его дважды
  function openMic() {
    const ch = build();
    if (!ch) return Promise.resolve('nosound');
    if (ch.mic) return Promise.resolve('ok');
    if (!ch.opening) ch.opening = openMicNow(ch).finally(() => { ch.opening = null; });
    return ch.opening;
  }
  async function openMicNow(ch) {
    let stream;
    const p0 = eff(), E = engine(), want = p0.in;
    // выбранный вход: Android — маршрут (микрофон страницы берёт звук с него), браузер — deviceId
    if (E.native) {
      const rt = (await E.route(want)) || {};
      if (want != null && want !== '' && +want >= 0) {
        if (!rt.ok) { log('rec', 'вход ' + want + ' не направлен (код route' + (rt.err ? ': ' + String(rt.err).slice(0, 80) : '') + ') — запись со встроенного микрофона', 'w'); if (onRouteFail) try { onRouteFail(); } catch (e) { log('rec', 'сообщение о входе не показано — ' + (e && (e.name || e.message)), 'w'); } }
        else if (!rt.routed) log('rec', 'вход ' + want + ': маршрут не задан (routed false) — вход выбирает система', 'w');
      }
    }
    const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(!E.native && want ? { deviceId: { exact: want } } : {}) };
    try { stream = await micOpen({ audio }, 'recorder'); } catch (e0) {
      if (e0 && e0.reason === 'busy') { if (E.native) E.unroute(); return 'busy'; } // идёт чужая запись — второй поток не открываем
      // выбранного входа нет (отключили) — по умолчанию
      try { stream = await micOpen({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }, 'recorder'); } catch (e1) { if (E.native) E.unroute(); return e1 && e1.reason === 'busy' ? 'busy' : 'mic'; }
    }
    // пока система спрашивала разрешение, лист записи закрыли (цепочку разобрали) — микрофон сразу отпускается,
    // иначе он остаётся открытым до перезапуска приложения (значок микрофона, таймер уровня 50 раз в секунду)
    if (chain !== ch) {
      stream.getTracks().forEach((t) => t.stop());
      if (E.native) E.unroute();
      return 'gone';
    }
    const c = ch.c, src = c.createMediaStreamSource(stream), micGain = c.createGain(), an = c.createAnalyser(), monGain = c.createGain(), gateGain = c.createGain();
    an.fftSize = 1024;
    src.connect(micGain).connect(ch.dest);
    src.connect(an);
    src.connect(monGain).connect(gateGain).connect(c.destination); // только в динамики: в запись мониторинг не попадает
    gateGain.gain.value = 0;
    const buf = new Float32Array(an.fftSize), gate = createGate();
    const timer = setInterval(() => {
      an.getFloatTimeDomainData(buf);
      let s = 0;
      for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
      const p = eff(), db = dbOf(Math.sqrt(s / buf.length)), g = gate.step(db, p.gate, performance.now());
      meter.db = db; meter.open = g.open;
      // сторож тишины: идёт запись с микрофона, а вход молчит до нуля (звонок, чужое приложение) — запись не трогаем, только говорим
      if (cur && p.mic) {
        const now = performance.now();
        if (db > -100) { if (meter.silent) { meter.silent = false; log('rec', 'запись: звук вернулся'); window.dispatchEvent(new CustomEvent('melete:micsilent', { detail: { on: false } })); } silentSince = 0; }
        else if (!silentSince) silentSince = now;
        else if (!meter.silent && now - silentSince > 3000) { meter.silent = true; log('rec', 'запись: вход молчит (звонок или другое приложение) — запись продолжается', 'w'); window.dispatchEvent(new CustomEvent('melete:micsilent', { detail: { on: true } })); }
      }
      if (g.howl && p.mon) { p.mon = false; apply(); if (meter.howl) meter.howl(); }
      gateGain.gain.setTargetAtTime(p.mon && g.open ? 1 : 0, c.currentTime, g.open ? 0.004 : 0.06);
    }, 20);
    ch.mic = { stream, src, micGain, an, monGain, gateGain, timer };
    apply();
    return 'ok';
  }
  function closeMic() {
    const m = chain && chain.mic;
    if (!m) return;
    clearInterval(m.timer);
    m.stream.getTracks().forEach((t) => t.stop());
    [m.src, m.micGain, m.monGain, m.gateGain].forEach((n) => { try { n.disconnect(); } catch { /* ignore */ } });
    chain.mic = null;
    meter.db = -120; meter.open = false;
    const E = engine();
    if (E.native) E.unroute();
  }
  function teardown() {
    if (!chain) return;
    closeMic();
    chain.offApp();
    try { chain.appGain.disconnect(); } catch { /* ignore */ }
    if (prefs().out) setOutput(chain.c, '');
    chain = null;
    over = null;
  }
  // Громкости — сразу, без щелчков
  function apply() {
    if (!chain) return;
    const p = eff(), t = chain.c.currentTime, set = (g, v) => g.gain.setTargetAtTime(v, t, 0.03);
    set(chain.appGain, p.app ? p.appVol : 0);
    if (chain.mic) { set(chain.mic.micGain, p.mic ? p.micVol : 0); set(chain.mic.monGain, p.mon ? p.monVol : 0); }
  }

  // MIDI-запись → медиатека: файл .mid и точная запись (take) для воспроизведения в инструменте
  async function saveMidi(r) {
    const ev = r.midi;
    if (!ev.some((e) => e.k === 'on')) return null;
    const blob = new Blob([writeMidi(ev, { name: r.tool })], { type: 'audio/midi' });
    const rec = { id: 'm' + Date.now().toString(36), name: recName(r.tool, r.t0) + '.mid', size: blob.size, type: 'audio/midi', songs: r.songs,
      created: Date.now(), blob, kind: 'midi', tool: r.mod, take: { v: 1, ev }, dur: takeDur(ev) };
    // add() при нехватке места не бросает, а отдаёт false — иначе «сохранено», а после перезапуска записи нет
    try { if ((await app.files.add(rec)) === false) throw new Error(rec.unsaved ? 'нет места' : 'база недоступна'); return rec; }
    catch (e) { log('rec', 'MIDI-запись не сохранилась: ' + (e && e.message || e), 'e'); return null; }
  }

  const api = {
    get active() { return !!cur; },
    get state() { return cur && { tool: cur.tool, t0: cur.t0, video: !!cur.video, midi: cur.midi ? cur.mod : null }; },
    // Событие игры модуля mod (во время MIDI-записи этого модуля — в запись; иначе ничего)
    midiEv(mod, e) {
      if (!cur || !cur.midi || cur.mod !== mod) return;
      const t = (performance.now() - cur.p0) / 1000, L = cur.midi;
      // движение голоса — не чаще ~40 раз в секунду: частые соседние движения сливаются в одно (последние значения)
      if (e.k === 'mv') {
        const j = cur.mvAt.get(e.id), o = j != null && L[j];
        if (o && o.k === 'mv' && t - o.t < 0.025) {
          if (e.m != null) o.m = e.m;
          if (e.y != null) o.y = e.y;
          if (e.x) o.x = { ...o.x, ...e.x };
          return;
        }
        cur.mvAt.set(e.id, L.length);
      }
      L.push({ ...e, t });
    },
    get prefs() { return prefs(); },
    // При запуске: записи, оборванные сбоем или выгрузкой, — склеить и сохранить в медиатеку. → [запись]
    async recover() {
      const out = [];
      for (const x of await leftovers(spool, (id) => !!(cur && cur.id === id))) {
        const { blob, n, err } = await x.load();
        // куски не прочитались (временный сбой базы при запуске) — не удалять: попробовать при следующем запуске
        if (err) { log('rec', 'оборванная запись ' + x.id + ': куски не прочитаны (код read) — ' + err + '; оставлена до следующего запуска', 'w'); continue; }
        if (!blob || !blob.size) { log('rec', 'оборванная запись ' + x.id + ': кусков нет, пропущена', 'w'); await spool.drop(x.id).catch((e) => log('rec', 'запись ' + x.id + ': пустой след не убран — ' + (e && (e.name || e.message) || e), 'w')); continue; }
        const dur = durOfParts(n, x.meta.slice || SLICE);
        const rec = await saveTake(x.id, blob, { ...x.meta, name: (x.meta.name || recName('Melete', x.meta.t0 || Date.now())) + ' (' + t('rec.recovered') + ')' }, dur, { recovered: true });
        if (rec) { out.push(rec); log('rec', 'восстановлена оборванная запись ' + x.id + ' (' + Math.round(blob.size / 1024) + ' КБ, ~' + Math.round(dur) + ' с)', 'w'); }
      }
      return out;
    },
    meter,
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
    apply,
    // Входы и выходы для выбора (как в диктофоне); { inputs, outputs, native }
    async devices() { try { const d = await engine().devices(); return { ...d, inputs: (d.inputs || []).filter((x) => x.type !== 'display'), native: engine().native }; } catch { return { inputs: [], outputs: [], native: engine().native }; } },
    // Вход поменяли — микрофон открывается заново; выход — сразу
    async reopen() { if (chain && chain.mic) { closeMic(); return openMic(); } return 'ok'; },
    setOut(id) { if (chain) setOutput(chain.c, id || ''); },
    // Лист записи открыт: микрофон (если включён) — для уровня и мониторинга ещё до начала. → 'ok' | 'mic' | 'nosound'
    async arm() { const p = prefs(); if (!build()) return 'nosound'; if (p.mic) return openMic(); closeMic(); return 'ok'; },
    // Лист закрыт без записи — микрофон отпускается
    disarm() { if (!cur) teardown(); },

    // opts: { tool (название), songs ([id]), video ({ stream, stop } от модуля или null), only ('mic' — только микрофон, без звука приложения
    // и мониторинга, настройки не меняются), extra (пометки в запись медиатеки: { nb: id страницы блокнота, … }) }
    // → 'ok' | 'nosound' | 'unsupported' | 'empty' (оба источника выключены) | 'mic' (микрофон не дали — без него)
    async start(o = {}) {
      if (cur) return 'ok';
      over = o.only === 'mic' && !o.midi ? { app: false, mic: true, mon: false } : null;
      if (over && chain) apply();
      const res = await startNow(o);
      if (!cur) { over = null; if (chain) apply(); }
      return res;
    },

    // Почему последний stop() отдал null: 'short' — короче секунды или пусто (нечего сохранять), 'save' — не сохранилось
    // (место, база, куски не прочитались; куски остаются на диске и придут при следующем запуске), 'savemidi' — MIDI-запись
    // не легла в базу (кусков на диске у неё нет), null — сохранено
    lastFail: null,
    // Остановить и сохранить в медиатеку. → запись файла или null (почему — в lastFail)
    stop() {
      const r = cur;
      api.lastFail = null;
      if (!r) return Promise.resolve(null);
      cur = null;
      emit();
      if (r.midi) return saveMidi(r).then((x) => { if (!x) api.lastFail = r.midi.some((e) => e.k === 'on') ? 'savemidi' : 'short'; return x; });
      return new Promise((done) => {
        // запись сохраняется одним путём при любом исходе: обычная остановка; рекордер уже остановился сам (вынули
        // микрофон — второго onstop не будет, «Стоп» висел бы); stop() бросил — микрофон иначе оставался открытым
        let fin = false;
        const finish = async () => {
          if (fin) return;
          fin = true;
          teardown();
          if (r.claim) r.claim.end();
          if (r.video) r.video.stop();
          const dur = (Date.now() - r.t0) / 1000;
          const { blob, complete } = await r.take.read(r.type.split(';')[0]);
          // куски с диска не прочитались — ни склеивать обрывок, ни удалять куски: запись соберётся при следующем запуске
          if (!complete) { api.lastFail = 'save'; log('rec', 'запись ' + r.id + ' (' + Math.round(dur) + ' с) не сохранена сейчас (код read) — куски на диске, восстановится при запуске', 'e'); done(null); return; }
          if (dur < 1 || !blob || !blob.size) { api.lastFail = 'short'; r.take.drop(); done(null); return; }
          const rec = await saveTake(r.id, blob, { name: recName(r.tool, r.t0), type: r.type, songs: r.songs, video: !!r.video, tool: r.tool, ses: r.ses, extra: r.extra }, dur);
          if (!rec) api.lastFail = 'save';
          done(rec);
        };
        r.mr.onstop = () => { finish().catch((e) => { api.lastFail = 'save'; log('rec', 'остановка записи: ' + (e && e.message || e), 'e'); done(null); }); };
        if (r.mr.state === 'inactive') { r.mr.onstop(); return; }
        try { r.mr.stop(); } catch (e) { log('rec', 'рекордер не остановился: ' + (e && e.message || e) + ' — сохраняется то, что уже на диске', 'w'); r.mr.onstop(); }
      });
    },
  };
  async function startNow({ tool, songs = [], video = null, midi = null, ask = null, extra = null } = {}) {
      if (midi) { cur = { midi: [], mod: midi, mvAt: new Map(), tool, songs, t0: Date.now(), p0: performance.now() }; emit(); return 'ok'; }
      if (!canRecord()) return 'unsupported';
      const p = eff();
      if (!p.app && !p.mic) return 'empty';
      if (!build()) return 'nosound';
      let res = 'ok', claim = null;
      // с микрофоном — запись занимает его до остановки (audio/micowner.js): чужая идущая запись не прервётся сама
      if (p.mic) {
        const g = await recBeginAsk('recorder', ask);
        if (!g.ok) return 'busy';
        claim = g;
        res = await openMic();
        if (res === 'busy') { claim.end(); return 'busy'; }
      }
      if (!chain) { if (claim) claim.end(); return 'nosound'; } // лист закрыли, пока ждали микрофон
      const tracks = [...chain.dest.stream.getAudioTracks(), ...(video ? video.stream.getVideoTracks() : [])];
      const stream = new MediaStream(tracks), type = pickType(video ? VIDEO_TYPES : AUDIO_TYPES);
      let mr;
      try { mr = type ? new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 160000 }) : new MediaRecorder(stream); } catch {
        if (video) video.stop();
        if (claim) claim.end();
        teardown();
        return 'unsupported';
      }
      const t0 = Date.now(), rtype = mr.mimeType || type || (video ? 'video/webm' : 'audio/webm'), id = 'r' + t0.toString(36);
      // куски — сразу на диск (recspool.js): сбой или выгрузка посреди записи не уносят её целиком
      const take = spoolTake(spool, id, { name: recName(tool, t0), type: rtype, tool, songs, t0, video: !!video, slice: SLICE, ...(extra ? { extra } : {}) }, (e) => {
        log('rec', 'запись ' + id + ': диск не принимает куски (' + (e && (e.name || e.message) || e) + ') — запись идёт в память', 'e');
        if (onDiskFail) onDiskFail(e);
      });
      mr.ondataavailable = (e) => { if (e.data && e.data.size) { take.add(e.data); } };
      cur = { mr, take, id, video, tool, songs, t0, type: rtype, claim, extra, ses: (app.active && app.active.type) || null };
      mr.start(SLICE);
      emit();
      return res === 'ok' ? 'ok' : res;
  }
  setStopper('recorder', () => api.stop()); // запись поверх чужой сначала сохранит эту
  return api;
}
