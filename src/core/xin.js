// Приём файлов с сопряжённого устройства (14.12.2026): пути /melete/v1/x/* (протокол — xfer.js). Сюда запрос доходит только
// после проверки ключа и роли в sync.js: handleRequest (принимают роли «Моё устройство» и «Приёмник песен»). Ничего не
// сохраняется без «Принять» у человека этого устройства (окно — screens/xin.js). Принятое: записи, ноты и PDF, .mid и проекты
// студий — в медиатеку (тот же формат записи, что при загрузке с устройства), пакет .melete (песни, сет-лист) — применяется как
// принятый файл .melete. Каждый шаг — в журнал `xfer` (правило 15): от кого, сколько файлов и байт, время, итог и код причины.
import { log } from './log.js';
import { uid } from './time.js';
import { safeName, classify, b64 } from './xfer.js';

const P = '/melete/v1/x/';
const kb = (n) => Math.round((n || 0) / 1024) + ' КБ';
const short = (k) => String(k || '').slice(0, 6);
const REF = /^[A-Za-z0-9_-]{1,64}$/;

// Уже есть у получателя: тот же id записи (свои устройства, повтор после обрыва) и тот же размер
export function hasItem(F, it) {
  if (!F || !it || it.kind === 'melete' || !it.ref || !REF.test(it.ref)) return false;
  const r = F.get(it.ref);
  return !!(r && !r.trash && (r.size || (r.blob && r.blob.size) || 0) === it.size);
}

// Запись медиатеки из пришедшего файла (как при загрузке с устройства: notes/index.js: onFile, медиатека)
export function recOf(it, blob, F, now = Date.now()) {
  const c = classify(it.name, it.type) || {}, x = it.x || {};
  const id = it.ref && REF.test(it.ref) && !(F && F.get(it.ref)) ? it.ref : uid();
  const base = { id, size: blob.size, type: it.type || blob.type || '', songs: [], created: now, blob };
  if (it.kind === 'tab') {
    const m = /^(.*)\.([A-Za-z0-9]{1,8})$/.exec(it.name), ext = (x.ext || (m && m[2]) || c.ext || '').toLowerCase();
    const name = m && ext && m[2].toLowerCase() === ext ? m[1] : it.name;
    return { ...base, kind: 'tab', name: safeName(name), ext, fmt: x.fmt || c.fmt || (ext === 'pdf' ? 'pdf' : 'score'), ...(x.det ? { det: x.det } : {}) };
  }
  if (it.kind === 'midi') return { ...base, kind: 'midi', tool: 'piano', name: it.name, type: 'audio/midi' };
  if (it.kind === 'daw') return { ...base, kind: 'daw', fmt: x.fmt || c.fmt || '', name: it.name };
  return { ...base, kind: 'audio', name: it.name, ...(x.video || c.video ? { video: true } : {}), ...(x.dur ? { dur: x.dur } : {}) };
}

// Сохранить собранный файл. → true / false (отправитель увидит ошибку)
export async function storeItem(app, it, blob, peer) {
  const t0 = Date.now(), from = String((peer && (peer.alias || peer.name)) || '').slice(0, 30);
  try {
    if (it.kind === 'melete') {
      const S = await import('./share.js'), { emptySong } = await import('./library.js');
      const un = S.unpack(new Uint8Array(await blob.arrayBuffer())), plan = S.planImport(app.store.songs(), un.manifest);
      const r = await S.applyImport({ store: app.store, files: app.files, unpacked: un, plan, set: true, quotes: false, profile: false, events: true, base: emptySong(app.store.state.settings) });
      log('xfer', 'принят пакет .melete от «' + from + '»: песен +' + r.added + ' ~' + r.updated + ', файлов ' + r.files + ', сет-лист ' + (r.event ? 'да' : 'нет') + ', ' + kb(blob.size) + ', ' + (Date.now() - t0) + ' мс');
      if (app.render) app.render();
      return true;
    }
    if (!app.files) throw new Error('nofiles');
    const rec = recOf(it, blob, app.files);
    if (rec.kind === 'midi') {
      try { const M = await import('../music/midi.js'), r = M.readMidi(new Uint8Array(await blob.arrayBuffer())); rec.take = { v: 1, ev: r.ev }; rec.dur = M.takeDur(r.ev); } catch { /* ноты покажутся, игра в пианино — нет */ }
    }
    const ok = await app.files.add(rec);
    log('xfer', 'принят файл от «' + from + '»: вид ' + rec.kind + (rec.fmt ? '/' + rec.fmt : '') + ', ' + kb(blob.size) + ', ' + (ok ? 'сохранён' : 'НЕ сохранён (место или база файлов)') + ', ' + (Date.now() - t0) + ' мс', ok ? undefined : 'w');
    if (ok && app.render) app.render();
    return !!ok;
  } catch (e) {
    log('xfer', 'принятый файл не сохранён: вид ' + it.kind + ', ' + kb(blob && blob.size) + ', код ' + String((e && (e.message || e.name)) || e).slice(0, 60), 'w');
    return false;
  }
}

// Обработчик путей /melete/v1/x/*. env: { app, inbox, ask(oid) — показать окно «Принять?», store? }. → { status, json }
export async function xferHandle(env, req, peer) {
  const { app, inbox } = env, p = String(req.path || '').slice(P.length), j = req.json || {}, who = short(req.key);
  if (p === 'offer') {
    const r = inbox.add(req.key, (peer && (peer.alias || peer.name)) || '', j.offer);
    if (r.error) { log('xfer', 'предложение файлов от ' + who + ' отклонено без показа: ' + (r.error === 'many' ? 'уже ждут ответа три предложения' : 'список не прошёл проверку'), 'w'); return { status: 200, json: { error: r.error } }; }
    const o = inbox.get(r.oid);
    log('xfer', 'предложение файлов от «' + String(o.from).slice(0, 30) + '» (' + who + '): ' + o.items.length + ' шт., ' + kb(o.items.reduce((a, it) => a + it.size, 0)) + ', виды ' + [...new Set(o.items.map((it) => it.kind))].join('/') + ' — ждёт ответа человека');
    try { if (env.ask) env.ask(r.oid); } catch (e) { log('xfer', 'окно «Принять?» не открылось: ' + String(e && e.message).slice(0, 80), 'w'); }
    return { status: 200, json: { oid: r.oid, state: 'wait' } };
  }
  if (p === 'state') return { status: 200, json: inbox.status((req.query || {}).oid, req.key) || { gone: true } };
  if (p === 'put') {
    const oid = String(j.oid || ''), i = Number(j.i), off = Number(j.off);
    let u8;
    try { u8 = b64.to(String(j.b64 || '')); } catch { return { status: 200, json: { error: 'data' } }; }
    const r = inbox.chunk(oid, req.key, i, off, u8);
    if (r.done && r.blob) {
      const ok = await (env.store || storeItem)(app, r.item, r.blob, peer);
      inbox.settle(oid, i, ok);
      const o = inbox.get(oid);
      if (o && o.state === 'done') log('xfer', 'приём от ' + who + ' закончен: файлов ' + o.items.filter((x) => x.st === 'done').length + ', уже было ' + o.items.filter((x) => x.st === 'have').length + ', не сохранено ' + o.items.filter((x) => x.st === 'fail').length);
      return { status: 200, json: ok ? { done: true } : { stop: 'fail' } };
    }
    if (r.error === 'size') log('xfer', 'файл от ' + who + ' больше заявленного — отвергнут', 'w');
    const { item, blob, ...rest } = r; // eslint-disable-line no-unused-vars
    return { status: 200, json: rest };
  }
  if (p === 'cancel') {
    const ok = inbox.cancel(String(j.oid || ''), req.key);
    if (ok) log('xfer', 'отправитель ' + who + ' отменил передачу');
    return { status: 200, json: { ok } };
  }
  return { status: 404, json: {} };
}
