// Отправка файлов на сопряжённое устройство (14.12.2026, «телефон ↔ компьютер»): несколько файлов одним предложением,
// подтверждение на стороне получателя, куски по 2 МБ, повтор куска при обрыве (1, 3, 8 с), «Повторить» продолжает с байта,
// до которого дошло (получатель помнит), отмена с любой стороны. Протокол — xfer.js, приём — xin.js. Канал — тот же
// защищённый, что у синхронизации (sync.js: http — TLS с закреплённым отпечатком, ключ сопряжения); новых адресов и
// серверов нет: только сопряжённое устройство в своей сети. Каждый шаг — в журнал `xfer` (правило 15).
import { log } from './log.js';
import { http, pcOf, devsOf, sendFile, unreachReason } from './sync.js';
import { roleOf, canSend } from './roles.js';
import { makeOffer, classify, XCHUNK, WAIT_MS, RETRY_MS, retryDelay, b64, progressOf, KINDS } from './xfer.js';
import { DEV } from './variants.js';
import { WEB, SHOWCASE } from './platform.js';

// Обмен файлами — только Melete DEV и там, где устройства по сети вообще работают (как «Команда»)
export const xferAvail = () => DEV && !WEB && !SHOWCASE;
const P = '/melete/v1/x/';
const kb = (n) => Math.round((n || 0) / 1024) + ' КБ';
const hostOf = (a) => String(a || '').replace(/^https?:\/\//, '');
// Кому можно отправить: «Мои устройства» и компьютер, если их роль допускает приём (own, receive)
export const targets = () => [...devsOf().map((d) => ({ id: d.addr, name: d.alias || d.name || hostOf(d.addr), dev: d.addr, e: d })), ...(pcOf() ? [{ id: 'pc', name: pcOf().alias || pcOf().name || 'PC', dev: null, e: pcOf() }] : [])].filter((x) => canSend(roleOf(x.e)));

/* ---------- что отправлять ---------- */

// Запись медиатеки (запись, видео, ноты и PDF, .mid, проект студии)
export function recItem(rec) {
  if (!rec || !rec.blob) return null;
  const kind = rec.kind || 'audio';
  if (!KINDS.includes(kind) || kind === 'melete') return null;
  const name = kind === 'tab' && rec.ext && !new RegExp('\\.' + rec.ext + '$', 'i').test(rec.name || '') ? (rec.name || 'file') + '.' + rec.ext : rec.name || 'file';
  const x = {};
  ['fmt', 'ext', 'det', 'tool'].forEach((k) => { if (typeof rec[k] === 'string' && rec[k]) x[k] = rec[k]; });
  if (Number.isFinite(rec.dur)) x.dur = rec.dur;
  if (rec.video) x.video = true;
  return { name, size: rec.blob.size, type: rec.type || rec.blob.type || '', kind, ref: rec.id, x, blob: rec.blob, rec };
}
// Файл с диска (выбор файлов): вид — по имени и типу; Melete не знает такой файл — null. ref — отпечаток имени, размера и
// времени правки: тот же файл, присланный повторно (после обрыва и перезапуска), получатель узнаёт и не задваивает
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
export function fileItem(file) {
  const c = file && classify(file.name, file.type);
  if (!c) return null;
  return { name: file.name, size: file.size, type: file.type || '', kind: c.kind, x: c, blob: file, ref: 'f' + hash(file.name + '|' + file.size + '|' + (file.lastModified || 0)) + file.size.toString(36) };
}
// Пакет .melete (песни, сет-лист) — уже собранный share.js: pack
export const packItem = (u8, name) => ({ name: /\.melete$/i.test(name) ? name : name + '.melete', size: u8.length, type: 'application/octet-stream', kind: 'melete', blob: new Blob([u8]) });

/* ---------- отправка ---------- */

const NET = ['unreachable', 'off', 'tls', 'timeout']; // такие отказы повторяются (обрыв, получатель занят)
// Отправка items на устройство dev (адрес из «Моих устройств»; null — компьютер). → { start, cancel, retry, state, subscribe }
// state.phase: idle → offer → wait (ждём «Принять» там) → send → done | partial (часть не сохранилась там) | declined | error | cancel
export function createSend(app, items, { dev = null, H = http, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Date.now(), poll = 1500, wait = WAIT_MS, legacy = sendFile } = {}) {
  const subs = new Set();
  const st = { phase: 'idle', oid: '', reason: '', to: '', files: items.map((it) => ({ name: it.name, size: it.size, got: 0, st: 'wait' })) };
  let stop = false, running = null;
  const emit = () => subs.forEach((fn) => { try { fn(st); } catch (e) { (globalThis.reportError || console.error)(e); } });
  const set = (patch) => { if (stop && patch.phase && patch.phase !== 'cancel') return; Object.assign(st, patch); emit(); }; // после «Отменить» ход не оживает
  const fail = (reason) => Object.assign(new Error(reason), { reason });
  const target = () => (dev ? devsOf().find((x) => x.addr === dev) : pcOf()) || null;
  const why = async (e, addr) => e.reason || (e.status === 401 ? 'key' : e.status === 403 ? 'mode' : e.status === 404 ? 'old' : e.status ? 'off' : await unreachReason(addr));

  // запрос с повторами при обрыве (паузы RETRY_MS); ключ, роль, «старая версия» — без повторов
  async function req(d, method, path, json) {
    for (let n = 0; ; n++) {
      try { return await H(method, d.addr + path, { key: d.key, json, timeout: 120000 }); }
      catch (e) {
        const r = await why(e, d.addr);
        if (stop || !NET.includes(r) || n >= RETRY_MS.length) throw fail(r);
        log('xfer', 'обрыв (' + r + ') — повтор через ' + retryDelay(n) / 1000 + ' с', 'w');
        await sleep(retryDelay(n));
      }
    }
  }

  // Получатель старой версии (нет путей /x/): записи медиатеки — прежней отправкой по одной, без окна подтверждения там
  async function viaLegacy(d) {
    log('xfer', 'у получателя версия без подтверждения приёма — записи уходят прежним способом («Отправить на устройство»), ' + items.length + ' шт.', 'w');
    set({ phase: 'send', legacy: true });
    for (let i = 0; i < items.length; i++) {
      if (stop) return;
      const f = st.files[i];
      f.st = 'send'; emit();
      const r = await legacy(app, items[i].rec, (fr) => { f.got = Math.round(fr * f.size); emit(); }, H, { dev: dev || undefined });
      f.got = f.size; f.st = r && r.have ? 'have' : 'done'; emit();
    }
    set({ phase: 'done' });
  }

  async function run() {
    stop = false;
    const t0 = now();
    set({ phase: 'offer', reason: '' });
    let d = null, offer = null;
    try {
      d = target();
      if (!d) throw fail('nopc');
      set({ to: d.alias || d.name || hostOf(d.addr) });
      if (!canSend(roleOf(d))) throw fail('mode'); // роль там не принимает файлы — запрос не шлём
      try { offer = makeOffer(items); } catch (e) { throw fail(e.message === 'type' ? 'type' : e.message === 'many' ? 'toomany' : e.message === 'size' ? 'size' : 'empty'); }
      let s = st.oid ? await req(d, 'GET', P + 'state?oid=' + st.oid) : null;
      if (!s || s.gone || ['expired', 'cancel', 'declined'].includes(s.state)) {
        let r;
        try { r = await req(d, 'POST', P + 'offer', { offer }); }
        catch (e) { if (e.reason === 'old' && items.every((it) => it.rec)) return await viaLegacy(d); throw e; }
        if (r.error) throw fail(r.error === 'many' ? 'many' : 'offer');
        st.oid = r.oid; s = { state: 'wait' };
        if (stop) { H('POST', d.addr + P + 'cancel', { key: d.key, json: { oid: st.oid }, timeout: 5000 }).catch(() => {}); return; } // отменили, пока шло предложение
        log('xfer', 'предложено на ' + hostOf(d.addr) + ': ' + items.length + ' шт., ' + kb(offer.total) + ', виды ' + [...new Set(items.map((it) => it.kind))].join('/') + ' — ждём «Принять» там');
      }
      set({ phase: 'wait' });
      const w0 = now();
      while (s.state === 'wait') {
        if (now() - w0 > wait) throw fail('noanswer');
        await sleep(poll);
        if (stop) return;
        s = await req(d, 'GET', P + 'state?oid=' + st.oid);
        if (s.gone) throw fail('gone');
      }
      if (s.state === 'declined') { set({ phase: 'declined' }); log('xfer', 'на ' + hostOf(d.addr) + ' отказались принять (' + (now() - w0) + ' мс)'); return; }
      if (s.state === 'expired' || s.state === 'cancel') throw fail(s.state === 'cancel' ? 'cancelled' : 'expired');
      const waited = now() - w0, s0 = now();
      st.files.forEach((f, i) => {
        if ((s.have || []).includes(i)) { f.st = 'have'; f.got = f.size; }
        else if ((s.fail || []).includes(i)) f.st = 'fail';
        else if (f.st !== 'done') f.got = (s.got || [])[i] || 0;
      });
      set({ phase: 'send' });
      for (let i = 0; i < items.length; i++) {
        const f = st.files[i], it = items[i];
        if (f.st === 'have' || f.st === 'done' || f.st === 'fail') continue;
        let off = f.got, idle = 0;
        f.st = 'send'; emit();
        for (;;) {
          if (stop) return;
          const u8 = new Uint8Array(await it.blob.slice(off, off + XCHUNK).arrayBuffer());
          const r = await req(d, 'POST', P + 'put', { oid: st.oid, i, off, b64: b64.from(u8) });
          if (stop) return;
          if (r.done) { f.got = f.size; f.st = r.have ? 'have' : 'done'; emit(); break; }
          if (r.stop === 'fail') { f.st = 'fail'; emit(); break; }
          if (r.stop) throw fail(r.stop === 'cancel' ? 'cancelled' : r.stop === 'declined' ? 'declined' : 'expired');
          if (r.gone) throw fail('gone');
          if (r.error) throw fail(r.error === 'size' ? 'size' : 'proto');
          const next = Number.isFinite(r.got) ? r.got : off + u8.length;
          idle = next === off ? idle + 1 : 0;
          if (idle > 3) throw fail('proto'); // получатель не двигается — не крутиться без конца
          off = next; f.got = off; emit();
        }
      }
      const bad = st.files.filter((f) => f.st === 'fail').length, p = progressOf(st.files);
      set({ phase: bad ? 'partial' : 'done' });
      log('xfer', 'отправлено на ' + hostOf(d.addr) + ': файлов ' + st.files.filter((f) => f.st === 'done').length + ', уже было ' + st.files.filter((f) => f.st === 'have').length + ', не сохранено там ' + bad + ', ' + kb(p.total) + '; ожидание ответа ' + waited + ' мс, передача ' + (now() - s0) + ' мс, всего ' + (now() - t0) + ' мс', bad ? 'w' : undefined);
    } catch (e) {
      if (stop) return;
      const reason = (e && e.reason) || 'unreachable';
      set({ phase: reason === 'declined' ? 'declined' : 'error', reason });
      log('xfer', 'отправка не вышла: код ' + reason + (d ? ', ' + hostOf(d.addr) : '') + ', дошло ' + kb(progressOf(st.files).done) + ' из ' + kb(progressOf(st.files).total) + ', ' + (now() - t0) + ' мс', 'w');
    }
  }

  const go = () => (running ||= run().finally(() => { running = null; }));
  return {
    get state() { return st; },
    progress: () => progressOf(st.files),
    start: go,
    // «Повторить» после ошибки: спрашивает получателя, что дошло, и продолжает с этого байта (или предлагает заново)
    retry: () => (running ? running : go()),
    cancel() {
      if (['done', 'partial', 'declined', 'cancel'].includes(st.phase)) return;
      stop = true;
      const d = target();
      if (d && st.oid) H('POST', d.addr + P + 'cancel', { key: d.key, json: { oid: st.oid }, timeout: 5000 }).catch(() => { /* там само истечёт */ });
      set({ phase: 'cancel' });
      log('xfer', 'отправка отменена здесь, дошло ' + kb(progressOf(st.files).done));
    },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}
