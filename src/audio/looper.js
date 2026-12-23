// Лупер: петля из слоёв. Первая запись задаёт длину петли (по метроному — целое число тактов), дальше —
// наложения (overdub): каждое — свой слой, последний можно отменить. Несколько петель (слотов) — у каждой
// свои слои и длина, звучит одна. Звук — в шину media (микшер ядра). Без DOM.
// Устойчивость: микрофон открывается один раз и держится, пока лупер открыт; каждая операция в try —
// сбой одной не роняет петлю; ограничение длины (MAX_SEC) защищает память телефона.
import { micOpen, recBeginAsk, setStopper } from './micowner.js';
import { openInput } from './capture.js';
import { getContext } from './context.js';
import { createFxChain, normalizeFx } from './fx.js';
import { after, cancel } from './clock.js';
import { variant } from '../core/variants.js';

export const MAX_SEC = 90, MAX_LAYERS = 12, SLOTS = 4, TAKES_MAX = 8; // дублей слоя — не больше 8 (память: круг до 90 с)
export const MARGIN_SEC = 1; // первая запись пишется с хвостом на секунду дольше петли: слой можно сдвинуть назад-вперёд
const CHUNK = 2048;

// Слой из полной записи со сдвигом: shift > 0 — звук раньше (берём хвост), < 0 — позже (начало — с конца петли)
export function shifted(full, len, shift) {
  const out = new Float32Array(len), n = full.length;
  for (let i = 0; i < len; i++) {
    let j = i + shift;
    if (j < 0) j += len; // с конца петли (по кругу)
    else if (j >= n) j -= len;
    out[i] = j >= 0 && j < n ? full[j] : 0;
  }
  return out;
}
// Обрезка слоя внутри петли: вне [a, b) (доли петли) — тишина, края с короткими спадами (без щелчков)
export function trimmed(buf, a, b, fade = 220) {
  const len = buf.length, i0 = Math.round(Math.max(0, a) * len), i1 = Math.round(Math.min(1, b) * len);
  if (i0 <= 0 && i1 >= len) return buf;
  const out = new Float32Array(len);
  for (let i = i0; i < i1; i++) { const k = Math.min(1, (i - i0) / fade, (i1 - 1 - i) / fade); out[i] = buf[i] * Math.max(0, k); }
  return out;
}
export const FX_DEF = () => normalizeFx(null); // эффекты слоя — общая цепочка (fx.js): эквалайзер, сжатие, драйв, тремоло, задержка, хор, реверберация
// Огибающая для рисунка: n отрезков, среднеквадратичный уровень каждого, 0…1 (относительно самого громкого)
export function peaksOf(buf, n) {
  const out = new Float32Array(n), step = buf.length / n;
  let mx = 0;
  for (let k = 0; k < n; k++) {
    const a = Math.floor(k * step), b = Math.min(buf.length, Math.floor((k + 1) * step)) || a + 1;
    let s = 0;
    for (let i = a; i < b; i++) s += buf[i] * buf[i];
    out[k] = Math.sqrt(s / Math.max(1, b - a));
    if (out[k] > mx) mx = out[k];
  }
  if (mx > 0) for (let k = 0; k < n; k++) out[k] = Math.min(1, out[k] / mx);
  return out;
}

// Длина петли по метроному: сколько тактов ближе всего к сыгранному (не меньше одного)
export const quantBars = (sec, barSec) => Math.max(1, Math.round(sec / barSec));

// Свести слои в один канал: сумма с громкостями, без клиппинга (мягкое ограничение)
// Тишина: средний уровень ниже −50 дБ (пустой круг дубля)
export function silent(buf) { let s = 0; for (let i = 0; i < buf.length; i += 4) s += buf[i] * buf[i]; return Math.sqrt(s / Math.max(1, buf.length / 4)) < 0.003; }

export function mixdown(layers, len) {
  const out = new Float32Array(len);
  layers.forEach((L) => { if (L.mute) return; const g = L.gain, b = L.buf; for (let i = 0; i < len; i++) out[i] += b[i] * g; });
  for (let i = 0; i < len; i++) { const x = out[i]; out[i] = Math.abs(x) > 0.95 ? Math.tanh(x) : x; }
  return out;
}

export function createLooper({ mixer, onChange = () => {}, log = () => {} }) {
  let c = null, mic = null, proc = null, out = null, mon = null;
  // fixed — длина петли задана тактами (вид «Партии»): петля живёт и без слоёв, её задают партии
  const slots = Array.from({ length: SLOTS }, () => ({ layers: [], len: 0, t0: 0, srcs: [], fixed: false }));
  let cur = 0, state = 'idle'; // idle | rec | play | dub — менять только через setState (запись занимает микрофон, audio/micowner.js)
  let claim = null, askFn = null;
  let rec = null; // идёт запись: { start, chunks | buf, pos }
  let shift = 0; // сдвиг записи, с: звук слышен позже, чем задуман, и доходит до микрофона позже
  let monOn = false;
  let inId = null; // выбранный вход (id из списка устройств; null — по умолчанию системы)
  // Медленные шаги (микрофон на Android открывается долго) не должны срабатывать после того, как человек передумал:
  // epoch растёт при остановке, смене петли и закрытии — запись, начатая до этого, не стартует поверх нового;
  // micEpoch — при закрытии микрофона: поток, открывшийся после закрытия, тут же закрывается
  let epoch = 0, micEpoch = 0, micP = null;

  const S = () => slots[cur];
  const emit = () => onChange(api.state);

  function ctxOf() {
    c = getContext(mixer.state.mode);
    if (!c) throw new Error('nosound');
    if (!out || out.context !== c) {
      out = c.createGain();
      out.connect(mixer.bus('looper')); // своя шина в шторке микшера
    }
    return c;
  }
  // Запись (первая, наложение, замена) занимает микрофон до остановки: чужая идущая запись не прервётся сама, а эта —
  // без вопроса не начнётся поверх чужой (audio/micowner.js)
  const release = () => { if (claim) { claim.end(); claim = null; } };
  function setState(x) { state = x; if (x !== 'rec' && x !== 'dub') release(); }
  async function hold() {
    if (claim) return;
    const g = await recBeginAsk('looper', askFn);
    if (!g.ok) throw Object.assign(new Error('busy'), { reason: 'busy', by: g.by.who });
    claim = g;
  }
  async function begin() { await hold(); try { await openMic(); } catch (e) { release(); throw e; } }
  // Пока шла подготовка (begin), человек остановил лупер или сменил петлю — запись не начинать; микрофон отдать,
  // если его не держит уже идущая запись. true — начинать нельзя
  function stale(ep, slot, what) {
    if (ep === epoch && slot === cur) return false;
    if (state !== 'rec' && state !== 'dub') release();
    log('лупер: ' + what + ' отменена — пока открывался микрофон, лупер остановили или сменили петлю', 'w');
    return true;
  }
  const latency = () => (c ? (c.outputLatency || 0) + (c.baseLatency || 0) : 0) + shift;

  // Микрофон: поток → процессор (захват) и монитор (только по выбору — на телефоне без наушников свистит)
  // Два касания подряд не открывают второй поток: второй вызов ждёт тот же
  function openMic() {
    if (mic) return Promise.resolve(true);
    if (!micP) micP = openMicNow().finally(() => { micP = null; });
    return micP;
  }
  // Микрофон закрыли, пока он открывался (окно закрыто, сменили вход) — открывшийся поток сразу закрыть
  function micGone(me, stream, inp) {
    if (me === micEpoch) return false;
    try { stream.getTracks().forEach((t) => t.stop()); } catch (e) { log('лупер: поток после закрытия не остановился (' + (e && (e.name || e.message) || e) + ')', 'w'); }
    if (inp) { try { inp.close(); } catch (e) { log('лупер: вход после закрытия не закрылся (' + (e && (e.name || e.message) || e) + ')', 'w'); } }
    log('лупер: микрофон открылся уже после закрытия лупера — поток закрыт', 'w');
    return true;
  }
  async function openMicNow() {
    const cx = ctxOf(), me = micEpoch, t0 = Date.now();
    let stream, inp = null;
    if (inId) { // выбранный вход (на Android — маршрут через движок диктофона); не открылся — не молчать, а писать с микрофона по умолчанию
      try { inp = await openInput({ in: inId, who: 'looper' }); stream = inp.stream; log('лупер: вход выбран — ' + inId); }
      catch (e) { if (e && e.reason === 'busy') throw e; log('лупер: выбранный вход не открылся (' + (e && (e.reason || e.message) || e) + ') — вход по умолчанию', 'w'); inp = null; }
    }
    if (!stream) {
      try { stream = await micOpen({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }, 'looper'); }
      catch (e) { throw Object.assign(new Error('mic'), { reason: e && e.reason === 'busy' ? 'busy' : e && e.name === 'NotAllowedError' ? 'denied' : 'unavailable' }); }
    }
    if (micGone(me, stream, inp)) throw Object.assign(new Error('mic'), { reason: 'cancelled' });
    const src = cx.createMediaStreamSource(stream);
    const sink = cx.createGain();
    sink.gain.value = 0;
    let how = 'ScriptProcessor';
    // Вариант «wl» (dev: Профиль → Варианты): захват в AudioWorklet, не в главном потоке — экран не рвёт запись.
    // Время куска приводится к тому же смыслу, что playbackTime у ScriptProcessor (+ два куска), чтобы привычная поправка осталась верной.
    if (variant('looperCap') === 'wl' && cx.audioWorklet) {
      try {
        await cx.audioWorklet.addModule(new URL('./wl/loopcap.worklet.js', import.meta.url));
        proc = new AudioWorkletNode(cx, 'melete-loopcap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit', processorOptions: { size: CHUNK } });
        const lag = (2 * CHUNK) / cx.sampleRate;
        proc.port.onmessage = (e) => { if (rec && e.data && e.data.d) capture(e.data.d, e.data.t + lag); };
        how = 'AudioWorklet';
      } catch (e) { proc = null; log('лупер: захват в AudioWorklet не вышел (' + (e && (e.name || e.message) || e) + ') — ScriptProcessor', 'w'); }
    }
    if (micGone(me, stream, inp)) { if (proc) { try { proc.port.onmessage = null; proc.port.postMessage('stop'); } catch { /* узел ещё никуда не подключён */ } proc = null; } throw Object.assign(new Error('mic'), { reason: 'cancelled' }); }
    if (!proc) {
      proc = cx.createScriptProcessor(CHUNK, 1, 1);
      proc.onaudioprocess = (e) => { if (rec) capture(e.inputBuffer.getChannelData(0), e.playbackTime); };
    }
    log('лупер: захват микрофона — ' + how + ', кусок ' + CHUNK + ', ' + cx.sampleRate + ' Гц, открыт за ' + (Date.now() - t0) + ' мс');
    src.connect(proc).connect(sink).connect(cx.destination); // процессор молчит без выхода
    mon = cx.createGain();
    mon.gain.value = monOn ? 1 : 0;
    src.connect(mon).connect(out);
    mic = { stream, src, sink, inp };
    return true;
  }
  function closeMic() {
    micEpoch++;
    if (!mic) return;
    try { mic.stream.getTracks().forEach((t) => t.stop()); } catch { /* */ }
    if (mic.inp) { try { mic.inp.close(); } catch { /* */ } }
    [mic.src, proc, mic.sink, mon].forEach((n) => { try { n && n.disconnect(); } catch { /* */ } });
    if (proc) { proc.onaudioprocess = null; if (proc.port) { try { proc.port.onmessage = null; proc.port.postMessage('stop'); } catch { /* */ } } }
    mic = null; proc = null; mon = null;
  }

  // Кусок с микрофона: at — время его первого отсчёта (с поправкой на задержку)
  function capture(data, playbackTime) {
    const sr = c.sampleRate, at = playbackTime - latency();
    if (rec.tail) { // хвост первой записи: ещё MARGIN_SEC после конца петли — в полную запись слоя (для сдвига)
      const L = rec.tail, p0 = Math.round((at - rec.start) * sr);
      for (let i = 0, p = p0; i < data.length; i++, p++) if (p >= 0 && p < L.full.length) L.full[p] = data[i];
      if (at >= rec.until) rec = null;
      return;
    }
    if (rec.chunks) { // первая запись: копим всё
      if (rec.total >= MAX_SEC * sr) { api.stopRec(); return; }
      rec.chunks.push({ at, d: new Float32Array(data) });
      rec.total += data.length;
      return;
    }
    // наложение: сложить в буфер слоя по месту в петле; замена — ещё и стереть под рукой в верхнем слое
    const s = S(), len = s.len, lenSec = len / sr;
    let pos = Math.round((((at - s.t0) % lenSec) + lenSec) % lenSec * sr);
    let b = rec.buf;
    const R = rec.replace ? rec.replace.buf : null, M = rec.mask;
    for (let i = 0; i < data.length; i++) {
      b[pos] += data[i]; rec.got++;
      if (R) { R[pos] = 0; M[pos] = 1; }
      if (++pos >= len) { pos = 0; if (rec.takes) { rec.takes.push({ buf: rec.buf, got: rec.got }); if (rec.takes.length > TAKES_MAX) rec.takes.shift(); rec.buf = b = new Float32Array(len); rec.got = 0; } } // круг — дубль
    }
  }

  // Запустить воспроизведение слоя с нужного места (в такт остальным)
  function startLayer(L, when = c.currentTime) {
    const s = S(), sr = c.sampleRate, ab = c.createBuffer(1, s.len, sr);
    ab.copyToChannel(L.buf, 0);
    const src = c.createBufferSource();
    L.fx = normalizeFx(L.fx);
    src.buffer = ab; src.loop = true; src.loopStart = 0; src.loopEnd = s.len / sr;
    // цепочка слоя — общая (fx.js) и громкость создаются один раз на слой и живут при перезапусках (сдвиг, обрезка):
    // запись → цепочка → громкость → выход. Перезапуск меняет только источник — без переподключений в цепочке
    if (!L.chain || L.chain.ctx !== c) {
      const g = c.createGain();
      g.gain.value = L.mute ? 0 : L.gain;
      L.chain = createFxChain(c, L.fx); L.chain.ctx = c; L.chain.g = g;
      L.chain.output.connect(g).connect(out);
    }
    src.connect(L.chain.input);
    L.node = { src, g: L.chain.g };
    const lenSec = s.len / sr, off = (((when - s.t0) % lenSec) + lenSec) % lenSec;
    src.start(when, off);
    s.srcs.push(src);
  }
  // Буфер слоя из полной записи: сдвиг и обрезка
  const rebuild = (L, len) => { L.buf = trimmed(shifted(L.full, len, L.shift || 0), L.trim ? L.trim.a : 0, L.trim ? L.trim.b : 1); L.ver = (L.ver || 0) + 1; };
  function restart(L, s = S()) { if (L.node) { try { L.node.src.stop(); L.node.src.disconnect(); } catch { /* */ } s.srcs = s.srcs.filter((x) => x !== L.node.src); startLayer(L); } }
  const freeChain = (L) => { if (L.chain) { try { L.chain.g.disconnect(); } catch { /* */ } L.chain.dispose(); L.chain = null; } };
  function stopAll(s = S()) {
    s.srcs.forEach((x) => { try { x.stop(); x.disconnect(); } catch { /* */ } });
    s.srcs = [];
    s.layers.forEach((L) => { L.node = null; });
  }

  const api = {
    get state() {
      const s = S(), sr = c ? c.sampleRate : 44100;
      return { state, slot: cur, len: s.len / sr, fixed: !!s.fixed, takeN: rec && rec.takes ? rec.takes.length + 1 : 0, layers: s.layers.map((L) => ({ gain: L.gain, mute: !!L.mute, takes: L.takes ? L.takes.length : 0, take: L.take || 0, pend: !!(L.pend && c && L.pend > c.currentTime), name: L.name || '', src: L.src || 'mic', shift: Math.round((L.shift || 0) / sr * 1000), margin: Math.round((L.margin || 0) / sr * 1000), trim: { ...(L.trim || { a: 0, b: 1 }) }, fx: normalizeFx(L.fx), ver: L.ver || 0 })), slots: slots.map((x) => x.layers.length),
        pos: c && s.len && (state === 'play' || state === 'dub') ? ((((c.currentTime - s.t0) % (s.len / sr)) + s.len / sr) % (s.len / sr)) / (s.len / sr) : state === 'rec' && rec ? Math.min(1, (c.currentTime - rec.start) / MAX_SEC) : 0,
        recSec: state === 'rec' && rec ? c.currentTime - rec.start : 0, mon: monOn, mic: !!mic, replace: state === 'dub' && !!(rec && rec.replace), canRedo: api.canRedo };
    },
    setShift(ms) { shift = (+ms || 0) / 1000; },
    // Вход записи: смена закрывает открытый микрофон (откроется заново на следующей записи); во время записи не трогаем
    setInput(id) { const n = id || null; if (n === inId) return true; if (rec) return false; inId = n; closeMic(); log('лупер: вход — ' + (n || 'по умолчанию')); return true; },
    setMonitor(on) { monOn = !!on; if (mon) mon.gain.setTargetAtTime(monOn ? 1 : 0, c.currentTime, 0.02); emit(); },
    openMic,
    setAsk(fn) { askFn = fn; },

    // Первая запись: at — когда начать (время контекста; null — сейчас)
    async startRec(at = null) {
      const ep = epoch, slot = cur;
      await begin();
      if (state === 'rec' || state === 'dub') return;
      if (stale(ep, slot, 'запись петли')) return;
      const s = S();
      stopAll(s);
      s.layers.forEach(freeChain);
      s.layers = []; s.len = 0; s.undone = null; // снятый раньше слой к новой петле не возвращается
      rec = { start: at ?? c.currentTime, chunks: [], total: 0 };
      setState('rec');
      emit();
    },
    // Остановить первую запись → петля играет. barSec — длина такта (по метроному): длина петли — целые такты;
    // если такт ещё не кончился, запись продолжается до его конца
    // now — не ждать конца такта (стоп, смена петли, закрытие окна): недостающее до целого такта — тишина;
    // записано меньше четверти секунды — нечего сохранять
    stopRec(barSec = 0, now_ = false) {
      if (state !== 'rec' || !rec) return;
      const sr = c.sampleRate, now = c.currentTime, played = now - rec.start;
      if (now_) {
        if (rec.wait) { cancel(rec.wait); rec.wait = null; }
        if (rec.total < 0.25 * sr) { log('лупер: запись остановлена через ' + Math.round(Math.max(0, played) * 1000) + ' мс — короче четверти секунды, не сохранена'); api.stop(); return; }
      }
      let lenSec = played;
      if (barSec > 0) lenSec = quantBars(played, barSec) * barSec;
      lenSec = Math.min(MAX_SEC, lenSec);
      if (lenSec > played + 0.02 && !now_) { // дождаться конца такта
        if (!rec.wait) { rec.wait = after((lenSec - played) * 1000 + 5, () => { rec && (rec.wait = null); api.stopRec(barSec); }); }
        return;
      }
      const len = Math.max(1, Math.round(lenSec * sr)), margin = Math.round(MARGIN_SEC * sr), full = new Float32Array(len + margin), r = rec;
      r.chunks.forEach(({ at, d }) => {
        let p = Math.round((at - r.start) * sr);
        for (let i = 0; i < d.length; i++, p++) if (p >= 0 && p < full.length) full[p] = d[i];
      });
      const s = S(), L = { buf: full.slice(0, len), full, margin, shift: 0, trim: { a: 0, b: 1 }, fx: FX_DEF(), gain: 1, mute: false };
      s.len = len; s.t0 = r.start + lenSec;
      if (s.t0 > now) s.t0 -= lenSec; // первая петля ещё идёт — продолжаем её, не повторяя сначала
      s.layers = [L]; s.undone = null;
      setState('play');
      rec = { tail: L, start: r.start, until: r.start + lenSec + MARGIN_SEC }; // хвост дописывается уже под петлю
      startLayer(L);
      emit();
    },
    // Наложение: новый слой пишется поверх, пока не остановят (можно несколько кругов)
    // takes — каждый круг петли отдельным дублем (вид «Партии»): слой с выбором дубля, пустые круги отбрасываются
    async startDub({ takes = false } = {}) {
      const s = S();
      if (!s.len || state !== 'play') return;
      const ep = epoch, slot = cur;
      await begin();
      if (stale(ep, slot, 'запись наложения')) return;
      if (state !== 'play') { if (state !== 'rec' && state !== 'dub') release(); return; }
      if (s.layers.length >= MAX_LAYERS) { release(); throw Object.assign(new Error('layers'), { reason: 'layers' }); }
      rec = { buf: new Float32Array(s.len), got: 0, takes: takes ? [] : null }; // хвост первой записи, если ещё шёл, обрывается
      setState('dub');
      emit();
    },
    // Наложение уже идёт (первое касание) — превратить его в замену (второе касание сразу следом)
    toReplace() {
      const s = S();
      if (state !== 'dub' || !rec || rec.replace || rec.takes || !s.layers.length) return false;
      rec.replace = s.layers[s.layers.length - 1]; rec.mask = new Uint8Array(s.len);
      emit();
      return true;
    },
    stopDub() {
      if (state !== 'dub' || !rec) return;
      const s = S(), r = rec;
      rec = null;
      setState('play');
      if (r.replace && r.got > 0) { // замена: стёртый отрезок верхнего слоя — в его полной записи тоже, слой перезапускается с новым буфером
        const L = r.replace; for (let i = 0; i < s.len; i++) if (r.mask[i]) L.full[i] = 0; L.ver = (L.ver || 0) + 1; restart(L, s);
      }
      if (r.takes) { // дубли: круги не короче четверти петли и не тишина; слой играет последний
        const ok = [...r.takes, { buf: r.buf, got: r.got }].filter((x) => x.got >= s.len * 0.25 && !silent(x.buf)).map((x) => x.buf);
        if (ok.length) { const L = { buf: ok[ok.length - 1], full: ok[ok.length - 1], margin: 0, shift: 0, trim: { a: 0, b: 1 }, fx: FX_DEF(), gain: 1, mute: false, takes: ok, take: ok.length - 1 }; s.layers.push(L); startLayer(L); s.undone = null; }
      } else if (r.got > 0) { const L = { buf: r.buf, full: r.buf, margin: 0, shift: 0, trim: { a: 0, b: 1 }, fx: FX_DEF(), gain: 1, mute: false }; s.layers.push(L); startLayer(L); s.undone = null; }
      emit();
    },
    // Главная кнопка: пусто → запись; запись → петля; играет → наложение; наложение → петля
    async tap(barSec = 0, at = null, opts = {}) {
      if (state === 'idle') return api.startRec(at);
      if (state === 'rec') return api.stopRec(barSec);
      if (state === 'play') return api.startDub(opts);
      if (state === 'dub') return api.stopDub();
    },
    play(at = null) {
      const s = S();
      if (!s.len || state !== 'idle') return;
      ctxOf();
      stopAll(s);
      s.t0 = at ?? c.currentTime;
      s.layers.forEach((L) => startLayer(L));
      setState('play');
      emit();
    },
    stop() {
      epoch++;
      if (rec && rec.wait) cancel(rec.wait);
      rec = null;
      stopAll();
      setState('idle');
      emit();
    },
    // Отменить последний слой (при наложении — само наложение); снятый слой можно вернуть (redo), пока не записан новый
    undo() {
      const s = S();
      if (state === 'dub') { rec = null; setState('play'); emit(); return true; }
      if (state === 'rec') { api.stop(); return true; }
      const L = s.layers.pop();
      if (!L) return false;
      if (L.node) { try { L.node.src.stop(); L.node.src.disconnect(); } catch { /* */ } s.srcs = s.srcs.filter((x) => x !== L.node.src); }
      freeChain(L);
      s.undone = { L, len: s.len };
      if (!s.layers.length && !s.fixed) { s.len = 0; setState('idle'); }
      emit();
      return true;
    },
    // Вернуть снятый слой
    // Во время записи или наложения — нет: иначе петля «заиграла» бы, а запись осталась брошенной с занятым микрофоном
    redo() {
      const s = S(), u = s.undone;
      if (state === 'rec' || state === 'dub') return false;
      if (!u || s.layers.length >= MAX_LAYERS) return false;
      s.undone = null;
      if (!s.layers.length && !s.fixed) { s.len = u.len; s.t0 = c.currentTime; setState('play'); }
      if (u.L.buf.length !== s.len) return false; // петля с тех пор стала другой длины
      s.layers.push(u.L);
      if (state === 'play' || state === 'dub') startLayer(u.L);
      emit();
      return true;
    },
    get canRedo() { const s = S(); return state !== 'rec' && state !== 'dub' && !!(s.undone && (!s.layers.length || s.undone.L.buf.length === s.len)); },
    // Multiply: удлинить петлю в k раз (новые слои — на всю длину, старые звучат по кругу внутри: буфер повторяется).
    // Можно на ходу: позиция в петле сохраняется — старая петля просто продолжает крутиться, записывать можно в любую часть.
    multiply(k = 2) {
      const s = S(), n = Math.max(2, Math.round(k));
      if (!s.len || state === 'rec' || state === 'dub') return false;
      const sr = c.sampleRate, newLen = s.len * n;
      if (newLen > MAX_SEC * sr) return false;
      const now = c.currentTime, lenSec = s.len / sr, phase = (((now - s.t0) % lenSec) + lenSec) % lenSec;
      s.layers.forEach((L) => {
        const full = new Float32Array(newLen + (L.margin || 0));
        for (let i = 0; i < newLen; i++) full[i] = L.buf[i % s.len];
        L.full = full; L.margin = L.margin || 0; L.shift = 0; L.trim = { a: 0, b: 1 }; L.buf = full.slice(0, newLen); L.ver = (L.ver || 0) + 1;
      });
      s.len = newLen;
      s.t0 = now - phase; // та же фаза в новой, длинной петле
      s.undone = null;
      if (state === 'play') s.layers.forEach((L) => restart(L, s));
      emit();
      return true;
    },
    // Replace: записать поверх, стирая то, что под рукой — слой, по которому пишут, глушится на отрезке записи
    async startReplace() {
      const s = S();
      if (!s.len || state !== 'play' || !s.layers.length) return;
      const ep = epoch, slot = cur;
      await begin();
      if (stale(ep, slot, 'запись замены')) return;
      if (state !== 'play' || !s.layers.length) { if (state !== 'rec' && state !== 'dub') release(); return; }
      const L = s.layers[s.layers.length - 1];
      rec = { buf: new Float32Array(s.len), got: 0, replace: L, from: null, mask: new Uint8Array(s.len) };
      setState('dub');
      emit();
    },
    clear() { api.stop(); const s = S(); s.layers.forEach(freeChain); s.layers = []; s.len = 0; s.fixed = false; emit(); },
    // Сдвиг слоя, мс: вперёд (+, звук раньше — хвост из записи с запасом) или назад (−); наложения — по кругу.
    // Нужен при записи в наушниках: звук доходит с задержкой, слой садится точно под петлю
    shiftLayer(i, ms) {
      const s = S(), L = s.layers[i];
      if (!L || !c) return;
      const sr = c.sampleRate, lim = L.margin || s.len;
      L.shift = Math.max(-lim, Math.min(lim, Math.round((+ms || 0) * sr / 1000)));
      rebuild(L, s.len); restart(L, s);
      emit();
    },
    // Обрезка слоя: a, b — доли петли (0…1), вне — тишина
    trimLayer(i, a, b) {
      const s = S(), L = s.layers[i];
      if (!L) return;
      a = Math.max(0, Math.min(0.98, +a || 0)); b = Math.max(a + 0.02, Math.min(1, +b || 1));
      L.trim = { a, b };
      rebuild(L, s.len); restart(L, s);
      emit();
    },
    // Эквалайзер, компрессия, реверберация слоя (живые ручки, без перезапуска)
    setFx(i, fx) {
      const L = S().layers[i];
      if (!L) return;
      L.fx = normalizeFx({ ...normalizeFx(L.fx), ...fx });
      if (L.chain) L.chain.set(L.fx);
      emit();
      return L.fx;
    },
    // Огибающая слоя для рисунка (n отрезков); fullPeaks — вся запись с хвостом (для окна слоя)
    peaks(i, n) { const L = S().layers[i]; return L ? peaksOf(L.buf, n) : null; },
    fullPeaks(i, n) { const L = S().layers[i]; return L ? peaksOf(L.full, n) : null; },
    setGain(i, v) { const L = S().layers[i]; if (!L) return; L.gain = Math.max(0, Math.min(1.5, v)); if (L.node) L.node.g.gain.setTargetAtTime(L.mute ? 0 : L.gain, c.currentTime, 0.02); emit(); },
    toggleMute(i) { const L = S().layers[i]; if (!L) return; L.mute = !L.mute; if (L.node) L.node.g.gain.setTargetAtTime(L.mute ? 0 : L.gain, c.currentTime, 0.02); emit(); },
    // Вкл/выкл слоя с времени at (начало следующего такта — вид «Партии»); до него слой звучит как было
    setMute(i, on, at = 0) {
      const L = S().layers[i]; if (!L) return;
      L.mute = !!on;
      const when = c && at > c.currentTime ? at : 0;
      L.pend = when;
      if (L.node) { if (when) L.node.g.gain.setTargetAtTime(L.mute ? 0 : L.gain, when, 0.006); else L.node.g.gain.setTargetAtTime(L.mute ? 0 : L.gain, c.currentTime, 0.02); }
      emit();
    },
    // Дубль слоя: j — какой звучит (сравнить на ходу); сдвиг и обрезка слоя сохраняются
    setTake(i, j) {
      const s = S(), L = s.layers[i];
      if (!L || !L.takes || !L.takes[j]) return;
      L.take = j; L.full = L.takes[j]; rebuild(L, s.len); restart(L, s);
      emit();
    },
    // Убрать дубль; последний — вместе со слоем
    dropTake(i, j) {
      const s = S(), L = s.layers[i];
      if (!L || !L.takes) return;
      L.takes.splice(j, 1);
      if (!L.takes.length) { api.removeLayer(i); return; }
      api.setTake(i, Math.min(L.take > j ? L.take - 1 : L.take, L.takes.length - 1));
    },
    // Длина петли тактами (вид «Партии»): пустая петля или та же длина. Играет — фаза сохраняется
    setLoop(lenSec) {
      ctxOf();
      const s = S(), len = Math.max(1, Math.round(Math.min(MAX_SEC, lenSec) * c.sampleRate));
      if (state === 'rec' || state === 'dub') return false;
      if (s.layers.length && Math.abs(s.layers[0].buf.length - len) > 1) return false; // слои уже другой длины — сначала их убрать
      if (s.len && (state === 'play')) { const was = s.len / c.sampleRate, ph = (((c.currentTime - s.t0) % was) + was) % was; s.t0 = c.currentTime - Math.min(ph, len / c.sampleRate - 1e-3); }
      s.len = len; s.fixed = true;
      emit();
      return true;
    },
    // Петля без тактов: слои — как прежде, длина — по первой записи
    unfix() { const s = S(); s.fixed = false; if (!s.layers.length) { api.stop(); s.len = 0; } emit(); },
    // Готовый слой (запись из медиатеки, уже уложенная в длину петли): data — Float32Array длиной петли
    addLayer(data, { name = '', src = 'file' } = {}) {
      ctxOf();
      const s = S();
      if (s.layers.length >= MAX_LAYERS) throw Object.assign(new Error('layers'), { reason: 'layers' });
      if (!s.len) s.len = data.length;
      const buf = data.length === s.len ? data : (() => { const b = new Float32Array(s.len); b.set(data.subarray(0, s.len)); return b; })();
      const L = { buf, full: buf, margin: 0, shift: 0, trim: { a: 0, b: 1 }, fx: FX_DEF(), gain: 1, mute: false, name, src };
      s.layers.push(L); s.undone = null;
      if (state === 'play' || state === 'dub') startLayer(L);
      emit();
      return s.layers.length - 1;
    },
    // Часы петли (для партий): начало круга t0 и длина, с; null — петли нет
    get clock() { const s = S(); return c && s.len ? { t0: s.t0, len: s.len / c.sampleRate, ctx: c } : null; },
    get sampleRate() { return ctxOf().sampleRate; },
    // Раскодировать запись (медиатека) в звук контекста лупера → AudioBuffer
    decode(ab) { return ctxOf().decodeAudioData(ab); },
    removeLayer(i) {
      const s = S(), L = s.layers[i];
      if (!L) return;
      if (L.node) { try { L.node.src.stop(); L.node.src.disconnect(); } catch { /* */ } s.srcs = s.srcs.filter((x) => x !== L.node.src); }
      s.layers.splice(i, 1);
      freeChain(L);
      if (!s.layers.length && !s.fixed) { s.len = 0; setState('idle'); }
      emit();
    },
    // Другая петля: текущая останавливается, новая (если записана) играет сразу
    select(i) {
      if (i === cur || i < 0 || i >= SLOTS) return;
      const was = state === 'play' || state === 'dub';
      api.stop();
      cur = i;
      if (was && S().len) api.play(); else emit();
    },
    // Сведение текущей петли → { data: Float32Array, sr } или null
    mix() { const s = S(); return s.len ? { data: mixdown(s.layers, s.len), sr: c.sampleRate } : null; },
    get hasAny() { return slots.some((s) => s.len > 0); },
    close() { api.stop(); closeMic(); },
    // Снять всё при выходе (память): петли забываются
    destroy() { epoch++; slots.forEach((s) => { stopAll(s); s.layers.forEach(freeChain); s.layers = []; s.len = 0; }); closeMic(); setState('idle'); },
  };
  setStopper('looper', () => { if (state === 'rec') api.stopRec(0); else if (state === 'dub') api.stopDub(); }); // чужая запись поверх сначала сохранит эту
  return api;
}
