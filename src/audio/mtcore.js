// Мультитрек: управление загрузкой и состоянием N дорожек — общая часть для обоих плееров медиатеки
// (stretchplayer.js — дорожки внутри узла-растяжки, bufferplayer.js — запасной на обычных узлах). Здесь:
// — последовательное раскодирование (одна дорожка за раз, куски по ~1 М отсчётов с отдачей главному потоку);
// — бюджет памяти и качество по нему (mtbudget.js): в памяти только слышимые дорожки, не хватает — моно, затем
//   половинная частота у слабых, в крайнем случае дорожка пропускается; наверх — честный итог;
// — состояние дорожек: громкость, панорама, выключение, solo (несколько разом) → уровни левого/правого канала;
// — выключенная дорожка освобождается через releaseMs (или сразу, если место нужно), включённая — раскодируется
//   заново и входит в микс на текущем месте, остальные дорожки не прерываются;
// — ошибка одной дорожки не трогает остальные: событие mterror, статус «error»; отмена на любом шаге; журнал (правило 15).
// Движок (backend) — тонкий слой над узлами: alloc(n, len, keys) → сек, put(i, key, part) → сек, drop(i, key),
// levels(gL, gR) (массивы по номеру дорожки), release(). part = { L, R, len, div } (Int16; R === L у моно; div 2 —
// данные вдвое реже, len — в отсчётах контекста).
import { log } from '../core/log.js';
import { decodeLogged } from './decode.js';
import { budgetMB as budgetOf, partMB, transientMB, isAudible, panGains, priority, planMix, pickRelease } from './mtbudget.js';

const SLICE = 1 << 20;
const yieldUI = () => new Promise((r) => setTimeout(r, 0));
const i16 = (v) => (v >= 1 ? 32767 : v <= -1 ? -32768 : (v * 32767) | 0);
const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const errText = (e) => {
  if (!e) return 'ошибка';
  const n = e.name && e.name !== 'Error' ? e.name : '', m = e.message ? String(e.message).slice(0, 120) : '';
  return (n && m ? n + ': ' + m : n || m || String(e)).slice(0, 160);
};

// AudioBuffer → часть для движка нужной формы; куски по SLICE отсчётов, между ними отдаём поток (экран не замирает).
// → { L, R, len, div, level } — level: среднеквадратичный уровень по выборке (для выбора «слабых» при нехватке памяти)
export async function toPart(buf, form) {
  const n = buf.length, a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
  let acc = 0, cnt = 0;
  const lvl = (v) => { acc += v * v; cnt++; };
  if (form === 'full' && b) {
    const L = new Int16Array(n), R = new Int16Array(n);
    for (let s = 0; s < n; s += SLICE) {
      const e = Math.min(n, s + SLICE);
      for (let i = s; i < e; i++) { const x = a[i], y = b[i]; L[i] = i16(x); R[i] = i16(y); if ((i & 15) === 0) lvl((x + y) * 0.5); }
      if (e < n) await yieldUI();
    }
    return { L, R, len: n, div: 1, level: Math.sqrt(acc / Math.max(1, cnt)) };
  }
  const half = form === 'half', m = new Int16Array(half ? ((n + 1) >> 1) + 1 : n);
  for (let s = 0; s < n; s += SLICE) {
    const e = Math.min(n, s + SLICE);
    if (!half) {
      for (let i = s; i < e; i++) { const v = b ? (a[i] + b[i]) * 0.5 : a[i]; m[i] = i16(v); if ((i & 15) === 0) lvl(v); }
    } else {
      for (let i = s - (s & 1); i < e; i += 2) { // пары отсчётов усредняем: простой фильтр перед прореживанием
        const v0 = b ? (a[i] + b[i]) * 0.5 : a[i], j = i + 1, v1 = j < n ? (b ? (a[j] + b[j]) * 0.5 : a[j]) : v0, v = (v0 + v1) * 0.5;
        m[i >> 1] = i16(v); if (((i >> 1) & 7) === 0) lvl(v);
      }
    }
    if (e < n) await yieldUI();
  }
  return { L: m, R: m, len: n, div: half ? 2 : 1, level: Math.sqrt(acc / Math.max(1, cnt)) };
}
// список для переноса между потоками: R === L — один буфер
export const transferOf = (p) => (p.R && p.R !== p.L ? [p.L.buffer, p.R.buffer] : [p.L.buffer]);

// items: [{ key, blob, dur, mono, level }]; opts: { how, gains, tracks, solo, mute, onProgress, readyAfter, releaseMs,
//   budgetMB, deviceMemory, emit(type, detail) }
export function createMt({ c, backend, emit = () => {}, how = 'loadMulti' }) {
  let gen = 0, items = [], idx = {}, st = {}, slot = {}, solo = new Set(), o = {};
  let dur = 0, running = false, again = false, relTimer = 0, tStart = 0, budget = 0, usable = 0, active = false;
  let readyResolve = null, readyDone = false, doneResolve = null, onProgress = null, lastProg = '';
  const keyOf = (i) => items[i].key;

  // слышима: не выключена, громкость > 0 и (solo пуст или дорожка в solo-наборе)
  const isAud = (k) => !!st[k] && st[k].g > 0 && isAudible(k, { [k]: st[k].mute }, solo);

  const usedMB = () => { let u = 0; for (const k of Object.keys(slot)) if (slot[k].state === 'ready') u += slot[k].mb; return u; };
  function status(extra) {
    const per = {}, failed = [];
    let audN = 0, full = 0, reduced = 0, skipped = 0, loaded = 0, busy = false;
    for (const it of items) {
      const s = slot[it.key], a = isAud(it.key);
      per[it.key] = s.state === 'ready' ? s.form : s.state;
      if (s.state === 'error') failed.push({ key: it.key, reason: s.reason });
      if (s.state === 'ready') loaded++;
      if (s.state === 'loading' || (a && s.state === 'off')) busy = true;
      if (!a) continue;
      audN++;
      if (s.state === 'nomem') skipped++;
      else if (s.state === 'ready') { if (s.form === 'full' || (s.form === 'mono' && s.natural)) full++; else reduced++; }
    }
    const errors = {};
    for (const it of items) { const sl = slot[it.key]; if (sl.state === 'error') errors[it.key] = sl.reason || 'ошибка'; else if (sl.state === 'nomem' && isAud(it.key)) errors[it.key] = 'нет памяти'; }
    let done = 0;
    for (const it of items) { if (isAud(it.key) && ['ready', 'error', 'nomem'].includes(slot[it.key].state)) done++; }
    // total — слышимых дорожек («full из total в полном качестве»), loading — доля готовых 0…1 (1 — всё готово), busy — идёт или ждёт раскодирование
    return { n: items.length, total: audN, loading: audN ? done / audN : 1, errors, audible: audN, loaded, full, reduced, skipped, failed, busy, usedMB: Math.round(usedMB() * 10) / 10, budgetMB: Math.round(usable), tracks: per, active, ...extra };
  }
  const push = (extra) => { try { emit('mtstatus', status(extra)); } catch { /* слушатель — не главное */ } };

  // уровни левого/правого канала по номеру дорожки; ещё не загруженная и неслышимая — тишина
  function applyLevels() {
    if (!active) return;
    const n = items.length, gL = new Array(n).fill(0), gR = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      const k = items[i].key;
      if (slot[k].state !== 'ready' || !isAud(k)) continue;
      const [l, r] = panGains(st[k].g, st[k].pan);
      gL[i] = l; gR[i] = r;
    }
    try { backend.levels(gL, gR); } catch (e) { log('мультитрек', 'уровни не применены: ' + errText(e), 'w'); }
  }

  const reportProgress = () => {
    if (!onProgress) return;
    let done = 0, tot = 0;
    for (const it of items) { if (!isAud(it.key)) continue; tot++; const s = slot[it.key].state; if (s === 'ready' || s === 'error' || s === 'nomem') done++; }
    const sig = done + '/' + tot;
    if (sig === lastProg) return;
    lastProg = sig;
    try { onProgress(done, tot); } catch { /* */ }
  };
  const checkReady = () => {
    if (readyDone) return;
    let need = 0, done = 0, ok = 0;
    for (const it of items) { if (!isAud(it.key)) continue; need++; const s = slot[it.key].state; if (s === 'ready' || s === 'error' || s === 'nomem') done++; if (s === 'ready') ok++; }
    const after = Math.min(need, o.readyAfter > 0 ? o.readyAfter : need);
    if (ok >= after && after > 0 || done >= need) { readyDone = true; if (readyResolve) readyResolve(); }
  };

  function plan() {
    const pinned = {};
    for (const it of items) { const s = slot[it.key]; if (s.state === 'ready') pinned[it.key] = s.form; }
    const tracks = items.map((it) => {
      const s = slot[it.key];
      return { key: it.key, dur: it.dur || dur, sr: c.sampleRate, ch: s.ch || 2, mono: !!it.mono, prio: priority(s.level != null ? s.level : it.level, st[it.key].g), audible: isAud(it.key) };
    });
    return planMix({ tracks, budgetMB: usable, pinned });
  }

  async function pump() {
    if (running) { again = true; return; }
    running = true;
    const my = gen;
    try {
      do {
        again = false;
        // освободить выключенные, которые лежат дольше releaseMs
        const t = Date.now();
        let held = false;
        for (let i = 0; i < items.length; i++) {
          const k = items[i].key, s = slot[k];
          if (s.state !== 'ready' || isAud(k)) { if (s.state === 'ready') s.since = 0; continue; }
          if (!s.since) s.since = t;
          if (t - s.since >= (o.releaseMs ?? 20000)) { await release(i, 'выключена'); if (my !== gen) return; }
          else held = true;
        }
        if (held && !relTimer) relTimer = setTimeout(() => { relTimer = 0; if (my === gen) kick(); }, Math.max(500, (o.releaseMs ?? 20000))); // повторить, когда подойдёт срок
        // следующая слышимая дорожка без звука в памяти
        const pl = plan();
        let next = -1;
        for (let i = 0; i < items.length; i++) {
          const k = items[i].key, s = slot[k], f = pl.forms[k];
          if (f == null) continue;
          if (s.state === 'ready' || s.state === 'loading') continue;
          if (f === 'skip') { if (s.state !== 'nomem') { s.state = 'nomem'; log('мультитрек', 'дорожка №' + (i + 1) + ': нет памяти, не загружена (бюджет ' + Math.round(usable) + ' МБ, занято ' + Math.round(usedMB()) + ' МБ)', 'w'); push(); } continue; }
          if (s.state === 'error') continue;
          next = i; break;
        }
        if (next >= 0) { await loadOne(next, pl.forms[items[next].key], my); if (my !== gen) return; again = true; }
        else { reportProgress(); checkReady(); }
      } while (again && my === gen);
    } finally { if (my === gen) running = false; }
    if (my === gen) { push(); if (!status().busy) finish(); }
  }
  const kick = () => { if (!active) return; if (running) again = true; else pump().catch((e) => log('мультитрек', 'сбой планировщика: ' + errText(e), 'w')); };

  async function release(i, why) {
    const k = keyOf(i), s = slot[k];
    if (s.state !== 'ready') return;
    s.state = 'off'; s.since = 0;
    try { await backend.drop(i, k); } catch (e) { log('мультитрек', 'дорожка №' + (i + 1) + ': память не освобождена — ' + errText(e), 'w'); }
    log('мультитрек', 'дорожка №' + (i + 1) + ' освобождена (' + why + '), в памяти ' + Math.round(usedMB()) + ' МБ');
    s.mb = 0; push();
  }

  async function loadOne(i, form, my) {
    const it = items[i], k = it.key, s = slot[k], t0 = nowMs();
    const need = partMB(it.dur || dur, c.sampleRate, form, s.ch || 2);
    // место: сначала освободить выключенные (давние первыми)
    if (usedMB() + need > usable) {
      const held = items.map((x, j) => ({ j, key: x.key, mb: slot[x.key].mb, since: slot[x.key].since || 0, ok: slot[x.key].state === 'ready' && !isAud(x.key) })).filter((h) => h.ok);
      const rel = pickRelease(held, need, usable - usedMB());
      for (const key of rel) await release(held.find((h) => h.key === key).j, 'нужно место');
      if (my !== gen) return;
    }
    s.state = 'loading'; s.reason = ''; push();
    let part = null;
    try {
      const ab = await it.blob.arrayBuffer();
      if (my !== gen) return;
      const buf = await decodeLogged(c, ab, 'мультитрек №' + (i + 1), it.blob.type);
      if (my !== gen) return;
      const natural = buf.numberOfChannels === 1;
      const f = natural && form === 'full' ? 'mono' : form;
      s.ch = buf.numberOfChannels > 1 ? 2 : 1;
      part = await toPart(buf, f);
      if (my !== gen) return;
      s.natural = natural || !!it.mono; s.level = part.level;
      const d = await backend.put(i, k, part);
      if (my !== gen) { try { await backend.drop(i, k); } catch { /* */ } return; }
      if (d > dur) dur = d;
      s.form = f; s.state = 'ready'; s.mb = partMB(part.len / c.sampleRate, c.sampleRate, f, s.ch); s.since = 0;
      log('мультитрек', 'дорожка №' + (i + 1) + ' в памяти: ' + f + ', ' + Math.round(s.mb) + ' МБ, ' + Math.round(nowMs() - t0) + ' мс' + (my === gen && readyDone ? ' (докачка)' : ''));
      applyLevels();
    } catch (e) {
      if (my !== gen) return;
      s.state = 'error'; s.reason = errText(e);
      log('мультитрек', 'дорожка №' + (i + 1) + ': не загружена · ' + s.reason + ' · ' + Math.round((it.blob.size || 0) / 1024) + ' КБ ' + (it.blob.type || '') + ' · ' + Math.round(nowMs() - t0) + ' мс', 'w');
      try { emit('mterror', { key: k, index: i, reason: s.reason }); } catch { /* */ }
    }
    part = null;
    reportProgress(); checkReady(); push();
  }

  let finished = false;
  function finish() {
    if (finished || !doneResolve) return;
    finished = true;
    const st0 = status();
    log('мультитрек', 'готово: ' + st0.loaded + ' из ' + st0.audible + ' слышимых (' + st0.n + ' всего) · полных ' + st0.full + ', понижено ' + st0.reduced + ', пропущено ' + st0.skipped + ', ошибок ' + st0.failed.length + ' · в памяти ' + st0.usedMB + ' из ' + st0.budgetMB + ' МБ · ' + Math.round(nowMs() - tStart) + ' мс',
      st0.reduced || st0.skipped || st0.failed.length ? 'w' : 'i');
    doneResolve(st0);
  }

  // ───────── публичное ─────────
  const mt = {
    async load(list, opts = {}) {
      mt.cancel(true);
      const my = ++gen;
      o = opts; items = list.map((x, i) => ({ key: x.key != null ? String(x.key) : 'k' + i, blob: x.blob, dur: +x.dur || 0, mono: !!x.mono, level: x.level }));
      idx = {}; st = {}; slot = {}; solo = new Set(opts.solo || []);
      items.forEach((it, i) => { idx[it.key] = i; });
      items.forEach((it) => {
        const t = (opts.tracks && opts.tracks[it.key]) || {};
        st[it.key] = { g: opts.gains && opts.gains[it.key] != null ? +opts.gains[it.key] : t.g != null ? +t.g : 1, pan: +t.pan || 0, mute: !!t.mute || !!(opts.mute && opts.mute[it.key]) };
        slot[it.key] = { state: 'off', form: null, mb: 0, ch: 2, natural: false, level: undefined, since: 0, reason: '' };
      });
      dur = items.reduce((m, x) => Math.max(m, x.dur), 0);
      onProgress = opts.onProgress || null; lastProg = ''; readyDone = false; finished = false; tStart = nowMs();
      const dm = opts.deviceMemory != null ? opts.deviceMemory : (typeof navigator !== 'undefined' ? navigator.deviceMemory : undefined);
      budget = opts.budgetMB > 0 ? opts.budgetMB : budgetOf({ deviceMemory: dm });
      usable = Math.max(1, budget - Math.min(budget * 0.5, transientMB(dur, c.sampleRate)));
      const ready = new Promise((r) => { readyResolve = r; });
      const done = new Promise((r) => { doneResolve = r; });
      mt.done = done;
      const nAud = items.filter((it) => isAud(it.key)).length;
      const p0 = plan();
      log('мультитрек', 'загрузка: способ=' + (opts.how || how) + ' · движок ' + backend.name + ' · дорожек ' + items.length + ' (слышимых ' + nAud + ') · ' + Math.round(dur) + ' с · частота ' + c.sampleRate + ' · бюджет ' + Math.round(usable) + ' из ' + budget + ' МБ (память устройства ' + (dm || '?') + ' ГБ) · план: полных ' + p0.full + ', понижено ' + p0.reduced + ', пропущено ' + p0.skipped + ' · ≈' + Math.round(p0.usedMB) + ' МБ');
      if (!items.length) throw new Error('нет дорожек');
      dur = (await backend.alloc(items.length, Math.round(dur * c.sampleRate), items.map((x) => x.key))) || dur;
      if (my !== gen) return 0;
      active = true;
      push(); kick();
      await Promise.race([ready, done]);
      if (my !== gen) return 0;
      const s = status();
      if (s.audible && !s.loaded) { const why = s.failed.length ? s.failed[0].reason : s.skipped ? 'нет памяти' : 'нет слышимых дорожек'; throw new Error('мультитрек: ни одна дорожка не загружена (' + why + ')'); }
      return dur;
    },
    get duration() { return dur; },
    status: () => status(),
    // состояние дорожек: громкость, панорама, выключение — по одной или пачкой
    setTrack(key, patch) {
      const t = st[key]; if (!t || !patch) return;
      const was = isAud(key);
      if (patch.g != null) t.g = Math.max(0, Math.min(2, +patch.g || 0));
      if (patch.pan != null) t.pan = Math.max(-1, Math.min(1, +patch.pan || 0));
      if (patch.mute != null) t.mute = !!patch.mute;
      this._after(key, was);
    },
    setTracks(map) { // { key: { g, pan, mute } }
      const was = {};
      for (const k of Object.keys(map || {})) if (st[k]) was[k] = isAud(k);
      for (const k of Object.keys(was)) { const t = st[k], p = map[k]; if (p.g != null) t.g = Math.max(0, Math.min(2, +p.g || 0)); if (p.pan != null) t.pan = Math.max(-1, Math.min(1, +p.pan || 0)); if (p.mute != null) t.mute = !!p.mute; }
      for (const k of Object.keys(was)) if (!was[k] && isAud(k)) this._wake(k);
      applyLevels(); push(); kick();
    },
    setGains(map) { const m = {}; for (const k of Object.keys(map || {})) m[k] = { g: map[k] }; mt.setTracks(m); },
    setSolo(set) {
      const was = {}; for (const it of items) was[it.key] = isAud(it.key);
      solo = new Set(set || []);
      for (const it of items) if (!was[it.key] && isAud(it.key)) mt._wake(it.key);
      applyLevels(); push(); kick();
    },
    _after(key, was) { if (!was && isAud(key)) this._wake(key); applyLevels(); push(); kick(); },
    _wake(key) { const s = slot[key]; if (s && (s.state === 'error' || s.state === 'nomem')) { s.state = 'off'; s.reason = ''; } if (s) s.since = 0; },
    state: () => ({ tracks: JSON.parse(JSON.stringify(st)), solo: [...solo] }),
    cancel(quiet) {
      if (!active && !items.length) return;
      gen++; active = false; clearTimeout(relTimer); relTimer = 0; running = false; again = false;
      if (!quiet) log('мультитрек', 'остановлено: закрыта запись или загружена другая · в памяти было ' + Math.round(usedMB()) + ' МБ');
      try { backend.release(); } catch { /* */ }
      if (readyResolve) readyResolve(); if (doneResolve) doneResolve(status());
      readyResolve = doneResolve = null; items = []; slot = {}; st = {};
    },
  };
  return mt;
}

// Общий набор методов мультитрека для обоих плееров: get() даёт текущий mt (или null)
export function attachMtApi(p, get) {
  const w = (f) => (...a) => { const m = get(); return m ? f(m, ...a) : undefined; };
  // setPan(key, v) или setPan({ key: v, … }); так же setMute
  const each = (m, k, v, f) => { if (k && typeof k === 'object') { const o = {}; for (const x of Object.keys(k)) o[x] = f(k[x]); m.setTracks(o); } else m.setTrack(k, f(v)); };
  p.setPan = w((m, k, v) => each(m, k, v, (x) => ({ pan: x })));
  p.setMute = w((m, k, b) => each(m, k, b, (x) => ({ mute: x })));
  p.setTrack = w((m, k, patch) => m.setTrack(k, patch));
  p.setSolo = w((m, set) => m.setSolo(set));
  p.setState = w((m, s) => { if (s && s.tracks) m.setTracks(s.tracks); if (s && s.solo) m.setSolo(s.solo); });
  p.mtStatus = () => { const m = get(); return m ? m.status() : null; };
  p.mtState = () => { const m = get(); return m ? m.state() : null; };
  p.isMulti = () => !!get();
  p.cancelMulti = () => { const m = get(); if (m) m.cancel(); };
}
