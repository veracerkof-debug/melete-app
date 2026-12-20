// Связь телефона и компьютера: синхронизация в своей сети Wi-Fi. Компьютер (Windows) — сервер (посредник в Rust:
// src-tauri/src/sync.rs, порт 53319, у DEV — 53329), телефон — клиент. Сопряжение один раз: на компьютере включается «Связь с
// телефоном» — виден адрес и код из 6 цифр; на телефоне вводятся адрес и код, компьютер выдаёт ключ. Дальше —
// кнопка «Синхронизировать» на телефоне (сеть — только по нажатию).
// Что синхронизируется: песни с метками и проекты студии, занятия и профиль, чтение, календарь — части резервной копии
// (backupparts.js: слияние по записям, побеждает более свежая, ничего не теряется); файлы песен и медиатеки —
// записи, табы, ноты, MIDI, дорожки разделения и очищенные записи (без модулей Библии). Дорожки одной записи, посчитанные
// на обоих устройствах, не задваиваются (ключ «запись + часть + режим + версия»). Сведения о записи, посчитанные позже
// (тональность, доли и аккорды rec.ana, текст rec.lyr, отсутствующие части, песни), сливаются, даже если сам файл уже на обоих.
// Удаление файла переносится: телефон помнит, какие файлы были на обоих после прошлой синхронизации (3-стороннее
// сравнение). Настройки и оформление (28.11.2026) — между своими устройствами (роль own или без роли), слиянием по ключам со
// временем правки (settingssync.js: белый список, секретное и привязанное к железу — никогда); для остальных ролей — нет.
// Ключи сопряжения — не в резервной копии. Фон (tick) обходит все устройства, которым разрешена синхронизация.
// «Считать на компьютере» (settings.pcWork, вкл): телефон не считает дорожки и разбор записей, которые посчитает
// компьютер (он сообщает, что умеет), а сам синхронизируется в фоне (settings.syncAuto, вкл) — только в тишине;
// компьютер берёт записи телефона в свою фоновую очередь (autostems.js, режим — как просил телефон: rec.want) и
// результаты приходят при следующей синхронизации. Компьютера нет дольше суток — телефон считает сам.
import { bindTeacher, tsHandle } from './classroom.js';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { pickParts, applyParts } from './backupparts.js';
import { stripDemo, isDemoFile, isDemo } from './demo.js';
import { CORE_DICTS, loadAllLangs, t as i18nT } from '../i18n/index.js';
import { log } from './log.js';
import { netInfo, noWifiFor, netLabel } from './netinfo.js';
import { isDesktop } from './desktop.js';
import { modeOf, applyMode, allows, activeCount } from './linkmode.js'; // режимы связи: «Пульт» и «Синхронизация базы»
import { modelFromUA, POLL_HOT, HOT_WINDOW } from './devstate.js';
import { roleOf, roleAllows, normRole, canSend, isFollow, ROLES, DEFAULT_ROLE, PENDING } from './roles.js'; // роли доступа: своё, приёмник, пульт, зритель; pending — ждёт решения
import { tidyPeers, tidyOut, applyAnswer, validBack, inState, STALE_FAILS, slowDown, OFFER_TTL } from './pairflow.js'; // подключение: дубли, рукопожатие ролей, обратный канал
import { isOwn, stampSettings } from './settingssync.js'; // настройки между своими устройствами

// Melete DEV — свой порт (src-tauri/src/sync.rs): обе версии на одном компьютере не мешают друг другу
export const PORT_PRE = 53319, PORT_DEV = 53329;
export const PORT = typeof __CHANNEL__ !== 'undefined' && __CHANNEL__ === 'pre' ? PORT_PRE : PORT_DEV;
export const SYNC_PARTS = ['songs', 'profile', 'reading', 'calendar', 'settings'];
// Части для устройства: настройки — только своему (роль own или роли ещё нет)
export const partsFor = (entry) => (isOwn(entry) || isFollow(entry) ? SYNC_PARTS : SYNC_PARTS.filter((k) => k !== 'settings'));
// Перед первым слиянием настроек — копия на устройстве (snapshots.take('sync')); не вышла — настройки в этот раз не вливаем
async function settingsOk(app, p) {
  if (!p || !p.sset) return true;
  if (readLS().ssync) return true;
  if (app.snapshots) {
    const id = await app.snapshots.take('sync');
    if (!id) { log('sync', 'копия перед первым слиянием настроек не получилась — настройки пока не вливаем', 'w'); return false; }
  }
  writeLS({ ...readLS(), ssync: Date.now() });
  log('sync', 'первое слияние настроек: копия на устройстве сделана');
  return true;
}
// Копия на устройстве перед первой заменой данных зависимого устройства главным (один раз на связь); не получилась — не заменяем
async function mirrorOk(app, pc) {
  if (readLS().msnap) return true;
  if (app.snapshots) {
    const id = await app.snapshots.take('mirror');
    if (!id) { log('sync', 'копия перед заменой данных главным не получилась — песни и настройки пока не заменяем', 'w'); return false; }
  }
  writeLS({ ...readLS(), msnap: Date.now() });
  log('sync', 'зависимое устройство: копия перед первой заменой данных сделана');
  return true;
}
const withoutSettings = (parts) => parts.filter((k) => k !== 'settings');
export const RETRY_MS = [1000, 3000, 8000]; // паузы повторов куска файла
export const CHUNK = 2 << 20; // кусок файла — 2 МБ (в base64 ~2,7 МБ на запрос)
const LS_KEY = 'melete.sync'; // { peers: { ключ: { name, at } } } на компьютере; { pc: { addr, key, name, last, ids } } на телефоне

/* ---------- чистые функции ---------- */

// Файлы, которые синхронизируются: с содержимым, не модули Библии
export const syncable = (r) => !!r && !!r.id && r.kind !== 'bible' && (r.blob || r.size);
// Ключ производного файла: два устройства посчитали одно и то же — второй экземпляр не переносится
export function derivedKey(r) {
  if (r.stem) return 's:' + r.stem.src + ':' + r.stem.part + ':' + (r.stem.mode || '4') + ':' + (r.stem.hq ? 1 : 0);
  if (r.trans) return 'n:' + r.trans.src;
  if (r.dn) return 'd:' + r.dn.src;
  return '';
}
// Сведения записи, которые сливаются между устройствами
const sortObj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.keys(o).sort().map((k) => [k, o[k]]) : o || 0);
function hashStr(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
export const metaHash = (r) => hashStr(JSON.stringify([r.ana ? [r.ana.v || 1, r.ana.at || 0, r.ana.cedit || 0] : 0, r.lyr ? r.lyr.at || 1 : 0, sortObj(r.stemsAbsent), [...(r.songs || [])].sort(), r.want ? [r.want.stems, !!r.want.hq] : 0]));
// Что взять записи a от записи b → изменения или null. Слияние одинаково на обеих сторонах, поэтому сходится:
// разбор — новее по версии и времени, текст — новее, отсутствующие части и песни — объединение, пожелание — если своего нет
export function mergeMeta(a, b) {
  if (!a || !b) return null;
  const p = {}, A = a.ana, B = b.ana;
  // правка аккордов рукой или по совету нейросети (ana.cedit) весомее пересчёта: побеждает более поздняя правка, иначе — по версии и времени
  const ceA = (A && A.cedit) || 0, ceB = (B && B.cedit) || 0;
  if (B && (!A || ceB > ceA || (ceB === ceA && ((B.v || 1) > (A.v || 1) || ((B.v || 1) === (A.v || 1) && (B.at || 0) > (A.at || 0)))))) p.ana = B;
  if (b.lyr && (!a.lyr || (b.lyr.at || 0) > (a.lyr.at || 0))) p.lyr = b.lyr;
  const sa = a.stemsAbsent && !Array.isArray(a.stemsAbsent) ? a.stemsAbsent : {}, sb = b.stemsAbsent && !Array.isArray(b.stemsAbsent) ? b.stemsAbsent : {};
  if (Object.keys(sb).some((k) => !(k in sa))) p.stemsAbsent = { ...sb, ...sa };
  const songs = new Set(a.songs || []);
  if ((b.songs || []).some((x) => !songs.has(x))) p.songs = [...songs, ...(b.songs || []).filter((x) => !songs.has(x))];
  if (b.want && !a.want) p.want = b.want;
  return Object.keys(p).length ? p : null;
}
export const metaFields = (r) => { const o = { id: r.id }; ['ana', 'lyr', 'stemsAbsent', 'songs', 'want'].forEach((k) => { if (r[k] != null) o[k] = r[k]; }); return o; };
export const manifestOf = (list) => list.filter(syncable).map((r) => { const k = derivedKey(r); return { id: r.id, size: r.size || (r.blob && r.blob.size) || 0, name: r.name || '', h: metaHash(r), ...(k ? { k } : {}) }; });
// Без содержимого и служебного — то, что уходит вместе с файлом
export function metaOf(r) { const m = { ...r }; delete m.blob; delete m._busy; return m; }

// План обмена файлами. mine, theirs — манифесты; last — id, которые были на обоих после прошлой синхронизации.
// Нет у них, но было у обоих — там удалили: удалить у себя. Нет у меня, но было у обоих — я удалил: удалить у них.
// Производный файл (дорожка, ноты), у которого на другой стороне есть свой с тем же ключом, не переносится; ключи
// считаются по тому, что останется после удалений (пересчитанные дорожки заменяют старые). meta — файлы на обоих с разными сведениями
// Защита от потери: список стороны, у которой база не читается (ok: false), или пустой список при непустом прошлом
// (база не открылась, не дочиталась) — это «недоступно», а не «удалено всё»: удалений по нему нет ни в одну сторону
export function planFiles(mine, theirs, last = [], { mineOk = true, theirsOk = true } = {}) {
  const A = new Set(mine.map((x) => x.id)), B = new Set(theirs.map((x) => x.id)), L = new Set(last);
  const out = { upload: [], download: [], delMine: [], delTheirs: [], meta: [] };
  const okA = mineOk && !(L.size && !mine.length), okB = theirsOk && !(L.size && !theirs.length), del = okA && okB;
  if (del) mine.forEach((x) => { if (!B.has(x.id) && L.has(x.id)) out.delMine.push(x.id); });
  if (del) theirs.forEach((x) => { if (!A.has(x.id) && L.has(x.id)) out.delTheirs.push(x.id); });
  const dm = new Set(out.delMine), dt = new Set(out.delTheirs);
  const kA = new Set(mine.filter((x) => x.k && !dm.has(x.id)).map((x) => x.k)), kB = new Set(theirs.filter((x) => x.k && !dt.has(x.id)).map((x) => x.k));
  mine.forEach((x) => { if (!B.has(x.id) && !L.has(x.id) && !(x.k && kB.has(x.k))) out.upload.push(x.id); });
  theirs.forEach((x) => { if (!A.has(x.id) && !L.has(x.id) && !(x.k && kA.has(x.k))) out.download.push(x.id); });
  const hB = new Map(theirs.map((x) => [x.id, x.h]));
  mine.forEach((x) => { if (hB.has(x.id) && x.h && hB.get(x.id) && hB.get(x.id) !== x.h) out.meta.push(x.id); });
  return out;
}
// Адрес «192.168.1.5» / «192.168.1.5:53319» / с запятыми → https://192.168.1.5:53319 (компьютер говорит только по TLS)
export function baseOf(addr) {
  let s = String(addr || '').trim().replace(/\s+/g, '').replace(/,/g, '.').replace(/\/+$/, '');
  if (!s) return null;
  s = s.replace(/^http:\/\//i, 'https://');
  if (!/^https:\/\//i.test(s)) s = 'https://' + s;
  try { const u = new URL(s); if (!u.port) u.port = String(PORT); return u.origin; } catch { return null; }
}
export const newCode = (rnd = Math.random) => String(Math.floor(rnd() * 900000) + 100000);
export function newKey(rnd = Math.random) { let s = ''; while (s.length < 32) s += Math.floor(rnd() * 16).toString(16); return s; }

const b64 = {
  from(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); },
  to(str) { const s = atob(str), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; },
};
export { b64 };

// Проверочный код отпечатка — первые 8 знаков группами: одинаковый на экранах компьютера и телефона
export const fpCheck = (fp) => (fp ? String(fp).slice(0, 8).toUpperCase().replace(/(.{4})/, '$1 ') : '');
// Испорченная строка (обрыв записи, чужой формат) не теряется: до первой записи поверх она откладывается в melete.sync.broken
// (как practice.v1.broken в store.js), иначе следующий writeLS молча стирал все подключённые устройства
const readLS = () => {
  let raw = null;
  try { raw = localStorage.getItem(LS_KEY); } catch (e) { log('sync', 'состояние связи не прочитано — ' + (e && (e.name || e.message) || e) + ' (код read)', 'w'); return {}; }
  if (!raw) return {};
  try { const v = JSON.parse(raw); if (v && typeof v === 'object') return v; } catch { /* ниже */ }
  try { if (localStorage.getItem(LS_KEY + '.broken') !== raw) { localStorage.setItem(LS_KEY + '.broken', raw); log('sync', 'состояние связи испорчено (' + raw.length + ' знаков) — отложено в ' + LS_KEY + '.broken, подключения начинаются заново (код broken)', 'e'); } }
  catch (e) { log('sync', 'испорченное состояние связи не отложено в .broken — ' + (e && (e.name || e.message) || e) + ' (код broken)', 'e'); }
  return {};
};
// Постоянный id этого устройства (не секрет, не ключ): по нему принимающая сторона узнаёт то же устройство при повторном
// сопряжении и заменяет запись, а не добавляет новую
export function deviceId() {
  try { let id = localStorage.getItem('melete.devid'); if (!/^[0-9a-f]{16,}$/.test(id || '')) { id = newKey().slice(0, 24); localStorage.setItem('melete.devid', id); } return id; } catch { return 'tmp' + newKey().slice(0, 12); }
}
const cleanId = (x) => String(x == null ? '' : x).replace(/[^0-9a-zA-Z_-]/g, '').slice(0, 64);
const writeLS = (v) => { try { localStorage.setItem(LS_KEY, JSON.stringify(v)); } catch (e) { log('sync', 'состояние связи не сохранено (нет места?): ' + (e && e.name), 'w'); } };

/* ---------- компьютер: обработка запросов телефона ---------- */

// Обработать запрос. req: { method, path, query, key, json, bytes }; → { status, json } | { status, bytes }.
// ctx: { app, mem, code, name } — mem: { peers }, code — текущий код сопряжения; incoming — недокачанные файлы
// Подбор кода: после PAIR_TRIES неверных попыток — пауза PAIR_LOCK мс (шесть цифр иначе перебираются за минуты)
export const PAIR_TRIES = 5, PAIR_LOCK = 60000;
const pairGuard = { fails: 0, until: 0 };
const delivered = new Set(); // «ключ:роль:время» предложений, о выдаче которых уже записано в журнал
const refused = new Map(); // ключ → когда последний раз записали отказ (не чаще раза в минуту)
export const resetPairGuard = () => { pairGuard.fails = 0; pairGuard.until = 0; };
// Запись нового сопряжения (общая для /pair через страницу и для сопряжения, принятого самим Java — MeshServer.pairNative).
// Роль новому устройству назначает ЭТА сторона (выбор в мастере при показе кода), а не пришедший запрос: поле role в теле не читается.
// С 29.11.2026 (flow 2) новое устройство — «pending»: прав нет, пока человек здесь не выберет роль, а подключившийся не примет.
// Старый клиент (без flow) решения не покажет — ему роль как раньше (по умолчанию own). → роль
export function acceptPair(ctx, j) {
  const { mem } = ctx, key = String(j.key);
  const flow = Math.min(+j.flow || 0, 2), did = cleanId(j.id || j.did), ref = cleanId(j.ref);
  const role = flow >= 2 ? PENDING : normRole(j.nrole || (ctx.pairRole ? ctx.pairRole() : DEFAULT_ROLE));
  const peers = { ...(mem.peers || {}) };
  if (did) for (const [k, p] of Object.entries(peers)) if (p && p.did === did) { delete peers[k]; if (ctx.gone) ctx.gone(k); } // то же устройство — запись заменяется
  mem.peers = { ...peers, [key]: { name: String(j.name || 'Телефон').slice(0, 60), at: Date.now(), role, ...(did ? { did } : {}), ...(flow >= 2 ? { flow } : {}), ...(ref ? { ref } : {}) } };
  if (ctx.rolePaired) ctx.rolePaired(role); // код одноразовый: после сопряжения меняется
  log('sync', 'сопряжение (я принимаю): устройство ' + key.slice(0, 6) + ' «' + mem.peers[key].name + '», способ «' + String(j.via || '?').slice(0, 20) + '», протокол ' + flow + ', id ' + (did ? did.slice(0, 6) : 'нет') + (ref ? ', ref ' + ref.slice(0, 6) : '') + ', роль ' + role + (role === PENDING ? ' — ждёт выбора прав здесь' : '') + (j.native ? ', принято самим приложением без страницы' + (j.lag != null ? ' (страница узнала через ' + j.lag + ' мс)' : '') : ''));
  if (ctx.paired) ctx.paired(key, mem.peers[key].name); // ученик: первый сопряжённый — учитель
  return role;
}
export async function handleRequest(ctx, req, incoming = new Map()) {
  if (req.path === '/melete/v1/sync') await loadAllLangs(); // демо-файлы на любом языке — мимо обмена; опрос ансамбля не ждёт
  const { app, mem } = ctx;
  if (req.path === '/melete/v1/pair') {
    const t = (ctx.now || Date.now)();
    if (t < pairGuard.until) return { status: 429, json: { error: 'wait' } };
    const code = String((req.json && req.json.code) || '').replace(/\D/g, '');
    if (ctx.pairBlocked && ctx.pairBlocked()) return { status: 403, json: { error: 'locked' } }; // у ученика уже есть учитель (classroom.js)
    if (!ctx.code || code !== ctx.code) {
      if (++pairGuard.fails >= PAIR_TRIES) { pairGuard.fails = 0; pairGuard.until = t + PAIR_LOCK; log('sync', 'неверный код ' + PAIR_TRIES + ' раз — пауза', 'w'); }
      return { status: 403, json: { error: 'code' } };
    }
    pairGuard.fails = 0;
    const key = newKey();
    const q = req.json || {}, role = acceptPair(ctx, { key, name: q.name, id: q.id, flow: q.flow, ref: q.ref, via: q.via }); // role/nrole/native из тела не берутся
    return { status: 200, json: { key, name: ctx.name || 'PC', role, flow: 2 } };
  }
  const peer = mem.peers && mem.peers[req.key];
  if (!peer) {
    // причина отказа — в журнал (раньше молчали, и в отчёте было видно только сопряжения): незнакомый ключ, без ключа
    const k = String(req.key || '').slice(0, 6) || '—', t = (ctx.now || Date.now)();
    if (!refused.has(k) || t - refused.get(k) > 60000) { refused.set(k, t); log('sync', 'отказ: незнакомый ключ ' + k + ' (' + req.path + '), знакомых устройств: ' + Object.keys(mem.peers || {}).length, 'w'); }
    return { status: 401, json: { error: 'key' } };
  }
  // роль устройства (roles.js) — на каждом запросе; решает эта сторона. Отказ — 403 { error: 'role' }, в журнал раз в минуту
  const role = roleOf(peer);
  if (!roleAllows(role, req.path, req.json)) {
    const k = String(req.key).slice(0, 6) + req.path + ':role', t = (ctx.now || Date.now)();
    if (!refused.has(k) || t - refused.get(k) > 60000) { refused.set(k, t); log('sync', 'отказ: роль «' + role + '» устройства ' + String(req.key).slice(0, 6) + ' не допускает ' + req.path, 'w'); }
    return { status: 403, json: { error: 'role' } };
  }
  // /me — опрос подключившегося (по уже установленному защищённому каналу, ответный канал не нужен): роль и предложение, которое
  // лежит здесь, пока его не приняли, не отклонили и оно не устарело (OFFER_TTL). Поле proposal — { role, at }; offer — то же для старых клиентов
  if (req.path === '/melete/v1/me') {
    const nowT = (ctx.now || Date.now)();
    if (peer.offer && peer.offerAt && nowT - peer.offerAt > OFFER_TTL) { log('sync', 'предложение роли устарело и снято: устройство ' + String(req.key).slice(0, 6) + ', ' + peer.offer, 'w'); delete peer.offer; delete peer.offerAt; }
    const has = peer.offer && ROLES.includes(peer.offer);
    if (has) { const tag = req.key + ':' + peer.offer + ':' + (peer.offerAt || 0); if (!delivered.has(tag)) { delivered.add(tag); log('sync', 'предложение роли «' + peer.offer + '» выдано устройству ' + String(req.key).slice(0, 6) + ' (по его опросу)'); } }
    return { status: 200, json: { role, ...(has ? { offer: peer.offer, proposal: { role: peer.offer, at: peer.offerAt || 0 } } : {}) } };
  }
  // Ответ подключившегося на предложение роли. Роль берётся ТОЛЬКО из предложения, сделанного здесь (peer.offer): клиент
  // присылает лишь «принять / отказаться», выбрать себе роль не может
  if (req.path === '/melete/v1/roleans') {
    const r = applyAnswer(peer, !!(req.json && req.json.accept === true), (ctx.now || Date.now)());
    if (r.gone) { delete mem.peers[req.key]; if (ctx.gone) ctx.gone(req.key); }
    const accepted = req.json && req.json.accept === true;
    log('sync', 'ответ на предложение роли от ' + String(req.key).slice(0, 6) + ': ' + (r.gone ? 'отказ, устройство забыто' : r.ok ? (accepted ? 'принято, роль ' + r.role : 'отказ, роль прежняя ' + r.role) : 'нет предложения (устарело или заменено)'), r.ok ? undefined : 'w');
    if (ctx.answered) ctx.answered(String(peer.name || ''), r.ok ? (accepted ? 'accepted' : 'declined') : 'none', r.role);
    return { status: 200, json: { ok: r.ok, role: r.role, gone: r.gone } };
  }
  // «Подключить в ответ»: подключившийся сообщает свой адрес, отпечаток и одноразовый код — один раз, пока права не выданы
  if (req.path === '/melete/v1/back') {
    const b = validBack(req.json);
    if (!b) return { status: 400, json: { error: 'back' } };
    if (peer.backDone) return { status: 409, json: { error: 'done' } };
    peer.backDone = true;
    if (!ctx.back) return { status: 200, json: { back: 'off' } };
    const res = await ctx.back(req.key, b);
    return { status: 200, json: { back: res && res.ok ? 'ok' : 'fail', ...(res && res.reason ? { reason: res.reason } : {}) } };
  }
  // режим устройства (linkmode.js): в «только Пульт» данные и файлы не идут, команды — идут; и наоборот
  if (!allows(peer, req.path, req.json)) {
    const k = String(req.key).slice(0, 6) + req.path, t = (ctx.now || Date.now)();
    if (!refused.has(k) || t - refused.get(k) > 60000) { refused.set(k, t); log('sync', 'отказ: режим устройства ' + String(req.key).slice(0, 6) + ' не допускает ' + req.path, 'w'); }
    return { status: 403, json: { error: 'mode' } };
  }
  // обмен файлами (xfer.js, xin.js): предложение → «Принять» у человека → куски; роль (own, receive) уже проверена выше
  if (req.path.startsWith('/melete/v1/x/')) return ctx.xfer ? ctx.xfer(req, peer) : { status: 404, json: {} };
  if (req.path === '/melete/v1/sync') log('sync', 'синхронизация: ' + String(peer.name || '').slice(0, 30) + ', ключ ' + String(req.key).slice(0, 6) + (req.query.auto || (req.json && req.json.auto) ? ' (фон)' : ''));
  // фоновая синхронизация телефона ждёт, пока на компьютере звучит музыка или идёт занятие: приём файлов нагружает окно
  if ((req.query.auto || (req.json && req.json.auto)) && ctx.busy && ctx.busy()) return { status: 503, json: { error: 'busy' } };
  const F = app.files;
  // ансамбль (ensemble.js): опрос участника и сверка часов — без ожидания тишины
  // пульт с сопряжённого устройства (netctl.js) — без ожидания тишины
  if (req.path.startsWith('/melete/v1/rc/')) return ctx.rc ? ctx.rc(req.path, req.json, { key: req.key, name: peer.name }) : { status: 404, json: {} };
  // учитель ↔ ученик (classroom.js): задания, пакет, отчёт — только сопряжённый учитель
  if (req.path.startsWith('/melete/v1/ts/')) return ctx.ts ? ctx.ts(req.path, req.json, { key: req.key, name: peer.name }) : { status: 404, json: {} };
  // сцена группы (bandsync.js): лидер команды шлёт свою сцену — песня, темп, тональность; участник отвечает просьбами (сет-лист, песня)
  if (req.path === '/melete/v1/live') return ctx.live ? ctx.live(req.json, { key: req.key, name: peer.name }) : { status: 404, json: {} };
  if (req.path === '/melete/v1/ens') return ctx.ens ? ctx.ens.poll(req.key, peer.name, req.json || {}) : { status: 409, json: { error: 'off' } };
  // «Зритель»: только чтение списка песен и сет-листов, без записи; личное (занятия, профиль, календарь, файлы) не отдаётся
  if (req.path === '/melete/v1/view') { const v = (await import('./guest.js')).viewOf(app.store.state, req.query || {}); return v ? { status: 200, json: v } : { status: 404, json: {} }; }
  if (req.path === '/melete/v1/sync') {
    const p = req.json && req.json.data, parts = partsFor(peer), now = (ctx.now || Date.now)(), follow = isFollow(peer);
    stampSettings(app.store.state.settings, now); // время правок — до того, как придёт чужое
    // зависимое устройство отдаёт главному только занятия: песни, настройки, профиль и всё остальное главный не принимает (иерархия, 30.11.2026)
    if (p && follow) app.store.replaceState(applyParts(app.store.state, { version: 1, parts: ['profile'], songs: [], settings: {}, sessions: stripDemo(p).sessions || [] }, ['profile'], { fresh: true, now }));
    else if (p) app.store.replaceState(applyParts(app.store.state, stripDemo(p), (await settingsOk(app, p)) ? parts : withoutSettings(parts), { fresh: true, now }));
    peer.at = Date.now();
    if (F && F.ready) await F.ready.catch(() => {}); // список файлов — только дочитанный
    return { status: 200, json: { data: pickParts(stripDemo(app.store.state), parts, { sync: true }), files: manifestOf(allFiles(F)), ...(F && F.noDb ? { noDb: true } : {}), work: ctx.work ? ctx.work() : null } };
  }
  if (req.path === '/melete/v1/setmeta') {
    const m = (req.json && req.json.meta) || {}, r = F && F.get(m.id);
    if (!r) return { status: 404, json: {} };
    const p = mergeMeta(r, m);
    if (p) { Object.assign(r, p); await F.save(r); }
    return { status: 200, json: { h: metaHash(r) } };
  }
  if (req.path === '/melete/v1/delete') {
    let n = 0;
    for (const id of (req.json && req.json.ids) || []) { const r = F && F.get(id); if (r && syncable(r)) { await F.remove(id); n++; } }
    return { status: 200, json: { removed: n } };
  }
  if (req.path === '/melete/v1/meta') {
    const r = F && F.get(req.query.id);
    return r ? { status: 200, json: metaOf(r) } : { status: 404, json: {} };
  }
  if (req.path === '/melete/v1/get') {
    const r = F && F.get(req.query.id);
    if (!r || !r.blob) return { status: 404, json: {} };
    const off = +req.query.off || 0, len = Math.min(+req.query.len || CHUNK, CHUNK);
    return { status: 200, bytes: new Uint8Array(await r.blob.slice(off, off + len).arrayBuffer()) };
  }
  if (req.path === '/melete/v1/put') {
    const j = req.json || {}, meta = j.meta || {};
    if (!meta.id || !syncable({ ...meta, size: meta.size || 1 })) return { status: 400, json: {} };
    // пакет команды (13.12.2026): применяется как принятый .melete, в библиотеку файлов не кладётся; только вместе с `sent` (роль receive пускает именно так)
    const team = meta.team === true && meta.sent === true && !!ctx.teamIn;
    if (team && ctx.teamSeen && ctx.teamSeen(meta.id)) return { status: 200, json: { done: true, have: true } };
    const have = !team && F.get(meta.id);
    if (have && !have.unsaved) { if (meta.ens && ctx.ens) ctx.ens.gotFile(req.key, meta); return { status: 200, json: { done: true, have: true } }; }
    const cur = incoming.get(meta.id) || { meta, parts: [], got: 0 };
    if ((+j.off || 0) !== cur.got) return { status: 200, json: { got: cur.got } }; // кусок не по порядку (прерванная передача) — с какого продолжить
    const u8 = b64.to(j.b64 || '');
    cur.parts.push(u8); cur.got += u8.length;
    incoming.set(meta.id, cur);
    if (cur.got >= (meta.size || 0)) {
      incoming.delete(meta.id);
      if (team) { const ok = await ctx.teamIn(meta, new Uint8Array(await new Blob(cur.parts).arrayBuffer()), peer); return ok ? { status: 200, json: { done: true } } : { status: 422, json: { error: 'team' } }; }
      // база не приняла (нет места, сбой) — не «готово»: иначе отправитель считает файл переданным, id попадает в «на обоих»,
      // и после перезапуска здесь его нет — следующая синхронизация удалит оригинал у отправителя
      if ((await F.add({ ...meta, blob: new Blob(cur.parts, { type: meta.type || '' }) })) === false) {
        log('sync', 'приём файла (' + (meta.size || 0) + ' Б, ' + (meta.type || '?') + '): база не приняла — код space, отправителю 507', 'e');
        return { status: 507, json: { error: 'space' } };
      }
      if (meta.ens && ctx.ens) ctx.ens.gotFile(req.key, meta);
      if (meta.sent && ctx.got) ctx.got(meta, peer); // отправили именно сюда — сказать
      return { status: 200, json: { done: true } };
    }
    return { status: 200, json: { got: cur.got } };
  }
  return { status: 404, json: {} };
}
// демо-набор между устройствами не ходит (demo.js)
export const allFiles = (F) => (F ? ['audio', 'tab', 'midi', 'daw'].flatMap((k) => F.list(k)).filter((r) => !isDemoFile(r, CORE_DICTS)) : []);

// Связь всех со всеми (Melete DEV, слово автора 07.11.2026): телефон тоже принимает подключения — плагин Mesh
// (MeshServer.java: TLS, свой сертификат), тот же протокол и обработчик, что у компьютера. В pre — только компьютер.
// Подключаться к другим устройствам как к «Моим устройствам»: телефон DEV и компьютер DEV
export const meshClient = () => typeof __CHANNEL__ !== 'undefined' && __CHANNEL__ === 'dev' && (Capacitor.getPlatform() === 'android' || isDesktop());
export const meshAvail = () => Capacitor.getPlatform() === 'android' && typeof __CHANNEL__ !== 'undefined' && __CHANNEL__ === 'dev';
// Сервер ↔ этот обработчик: компьютер — Rust (sync.rs, события Tauri), телефон DEV — плагин Mesh (transport: 'mesh').
// → { start, stop, state, forget(key), subscribe }
export function createSyncServer(app, { isDesktop, transport = 'tauri' }) {
  const mesh = transport === 'mesh', avail = mesh ? meshAvail() : isDesktop(), onKey = mesh ? 'meshOn' : 'on';
  const subs = new Set(), emit = () => { try { pushPair(); } catch { /* код уйдёт при следующем изменении */ } subs.forEach((fn) => { try { fn(); } catch (e) { (globalThis.reportError || console.error)(e); } }); };
  let state = { on: false, ips: [], name: '', code: '', port: PORT, err: '' }, un = null, unSeen = null, unLog = null, unPaired = null, unErr = null, M = null;
  let pairRole = DEFAULT_ROLE; // роль для устройства, которое сопрягается по текущему коду (выбор в мастере); не из запросов
  const mem = readLS(), incoming = new Map(), seen = {};
  let inbox = null; // приём файлов с подтверждением (xfer.js: createInbox, создаётся при первом предложении); окно «Принять?» — screens/xin.js
  const getInbox = async () => inbox || (inbox = (await import('./xfer.js')).createInbox());
  const askIn = (oid) => import('./screens/xin.js').then((m) => m.askOffer(app, inbox, oid)).catch((e) => log('xfer', 'окно «Принять?» не открылось — ' + String(e && e.message || e).slice(0, 80), 'w'));
  { const t = tidyPeers(mem.peers); if (t.removed.length) { mem.peers = t.peers; log('sync', 'уборка: слиты дубли устройств (' + t.removed.length + ')'); } } // сохранится при первом save() // seen: ключ → время последнего запроса (для «N устройств» в значке)
  const save = () => writeLS({ ...readLS(), peers: mem.peers, [onKey]: mem[onKey] }); // у телефона там же его собственные подключения
  let lastN = -1;
  const emitSeen = () => { const n = activeCount(seen); if (n !== lastN) { lastN = n; emit(); } }; // число устройств изменилось
  const core = () => import('@tauri-apps/api/core');
  const plugin = () => (M ??= registerPlugin('Mesh'));
  // Адреса меняются (Wi-Fi поднялся после запуска, смена сети): пока приём включён — проверка при возврате в приложение,
  // при смене сети и раз в 5 с, пока адресов нет (в журнале Samsung приём включился с пустым списком)
  let ipTimer = 0, ipOff = null;
  function watchIps(self) {
    unwatchIps();
    const check = () => { self.refreshIps().catch(() => {}); if (mesh && state.on) adopt(); };
    let n = 0;
    ipTimer = setInterval(() => { if (!state.ips.length || ++n % 6 === 0) check(); }, 5000); // нет адресов — каждые 5 с, иначе раз в 30 с
    if (typeof window !== 'undefined' && window.addEventListener) {
      const vis = () => { if (document.visibilityState === 'visible') check(); };
      window.addEventListener('online', check); window.addEventListener('focus', check); document.addEventListener('visibilitychange', vis);
      ipOff = () => { window.removeEventListener('online', check); window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', vis); };
    }
  }
  function unwatchIps() { clearInterval(ipTimer); ipTimer = 0; if (ipOff) { ipOff(); ipOff = null; } }
  // запрос → ответ; r: { rid, method, url, key, raw }
  const mkCtx = () => ({ app, mem, xfer: async (req, peer) => { const [m, ib] = await Promise.all([import('./xin.js'), getInbox()]); return m.xferHandle({ app, inbox: ib, ask: askIn }, req, peer); }, teamIn: (meta, u8, peer) => import('./teamin.js').then((m) => m.receiveTeam(app, meta, u8, peer)), teamSeen: (id) => { try { const v = JSON.parse(localStorage.getItem('melete.team.in')); return Array.isArray(v) && v.includes(id); } catch { return false; } }, got: (meta, peer) => import('../ui/index.js').then((U) => U.toast(i18nT('net.got', { name: meta.name || '', from: peer.name || '' }))), ts: (path, j, peer) => tsHandle(app, path, j, peer), live: (j, peer) => import('./bandsync.js').then((m) => m.bandIn(app, j, peer)), pairBlocked: () => !!(mesh && (app.store.state.settings.student || {}).teacher), paired: (key, name) => { if (mesh && bindTeacher(app.store.state.settings, key, name)) { app.store.settingsChanged(); state.code = ''; emit(); } }, pairRole: () => pairRole, rolePaired: () => { pairRole = DEFAULT_ROLE; if (state.on) { state = { ...state, code: newCode() }; emit(); } }, gone: (k) => { delete seen[k]; }, answered: (name, how, role) => { if (how === 'none') return; import('../ui/index.js').then((U) => U.toast(i18nT(how === 'accepted' ? 'rp.answeredYes' : 'rp.answeredNo', { name, role: i18nT('role.' + role) }))).catch(() => {}); }, back: (key, b) => pairBack(b, key, state.name || i18nT(isDesktop() ? 'sy.pcName' : 'sy.phoneName'), mem), rc: async (path, j, peer) => (await import('./netctl.js')).rcHandle(app, path, j, peer, (k) => { if (mem.peers) { delete mem.peers[k]; save(); emit(); } }), ens: !mesh && app.ens && app.ens.active ? app.ens : null, code: state.on ? state.code : '', name: ownName(state.name), busy: () => !!(app.auto && app.auto.playing && app.auto.playing()), work: () => (!mesh && app.auto && app.auto.caps ? app.auto.caps() : null) });
  // Сопряжения, принятые самим Java (MeshServer.pairNative): страница забирает их, когда может, — сначала событие «paired»,
  // затем «takePairs» при включении, возврате в приложение и перед любым запросом с незнакомым ключом. Java хранит запись, пока страница не подтвердит.
  let adopting = null;
  const adopt = () => adopting || (adopting = (async () => {
    try {
      const r = await plugin().takePairs(), list = (r && r.list) || [], done = [];
      for (const j of list) {
        if (!j || !j.key) continue;
        if (!(mem.peers && mem.peers[j.key])) acceptPair(mkCtx(), { ...j, nrole: j.role, native: true, lag: j.at ? Math.max(0, Date.now() - j.at) : null });
        done.push(j.key);
      }
      if (done.length) { save(); await plugin().ackPairs({ keys: done }).catch((e) => log('sync', 'подтверждение пар не доставлено в плагин — ' + (e && (e.name || e.message) || e), 'w')); emit(); }
    } catch (e) { log('sync', 'забрать сопряжения у приёма не вышло: ' + String(e && e.message || e).slice(0, 120), 'w'); }
    finally { adopting = null; }
  })());
  // Что Java должен знать, чтобы принять /pair самому: код, роль, имя. Пустой код — принимает страница (ученик с учителем, приём выключен).
  let pushed = '';
  const pushPair = () => {
    if (!mesh || !M) return;
    const blocked = !!(app.store.state.settings.student || {}).teacher;
    const me = {}, nowT = Date.now();
    for (const [k, p] of Object.entries(mem.peers || {})) {
      if (!p) continue;
      const has = p.offer && ROLES.includes(p.offer) && !(p.offerAt && nowT - p.offerAt > OFFER_TTL);
      me[k] = JSON.stringify({ role: roleOf(p), ...(has ? { offer: p.offer, proposal: { role: p.offer, at: p.offerAt || 0 } } : {}) });
    }
    const v = { code: state.on && !blocked ? state.code : '', role: pairRole, name: ownName(state.name), me }; // me — ответы на /me, их отдаёт сам Java
    const sig = JSON.stringify(v); if (sig === pushed) return; pushed = sig;
    plugin().setPair(v).catch((e) => { pushed = ''; log('sync', 'код для приёма не передан в Java: ' + String(e && e.message || e).slice(0, 120), 'w'); });
  };
  async function handle(r) {
    let res;
    if (mesh && r.key && !(mem.peers && mem.peers[r.key])) await adopt(); // ключ мог выдать Java, а страница ещё не забрала
    if (mem.peers && mem.peers[r.key]) { seen[r.key] = Date.now(); emitSeen(); }
    try {
      const u = new URL(r.url, 'http://x'), raw = r.raw;
      let json = null;
      if (raw.length) { try { json = JSON.parse(new TextDecoder().decode(raw)); } catch { json = null; } }
      res = await handleRequest(mkCtx(), { method: r.method, path: u.pathname, query: Object.fromEntries(u.searchParams), key: r.key, json }, incoming);
      if (!u.pathname.startsWith('/melete/v1/rc/')) save(); // пульт опрашивает раз в секунду — хранить нечего
      if (u.pathname === '/melete/v1/sync' || u.pathname === '/melete/v1/put' || u.pathname === '/melete/v1/setmeta' || u.pathname === '/melete/v1/pair' || u.pathname === '/melete/v1/roleans' || u.pathname === '/melete/v1/back') { if (app.render && u.pathname !== '/melete/v1/pair') app.render(); emit(); }
    } catch (err) { log('sync', 'ошибка: ' + (err && err.message), 'w'); res = { status: 500, json: { error: String(err && err.message) } }; }
    return res;
  }
  async function onReq(e) {
    const r = e.payload || {}, { invoke } = await core();
    const raw = r.len ? new Uint8Array(await invoke('sync_body', { rid: r.rid })) : new Uint8Array();
    const res = await handle({ ...r, raw });
    const body = res.bytes || new TextEncoder().encode(JSON.stringify(res.json || {}));
    await invoke('sync_reply', body, { headers: { rid: String(r.rid), status: String(res.status), ctype: res.bytes ? 'application/octet-stream' : 'application/json' } }).catch((e) => log('sync', 'ответ телефону не ушёл (' + r.url + '): ' + String(e && e.message || e).slice(0, 120), 'w'));
  }
  async function onMesh(r) {
    const res = await handle({ ...r, raw: r.b64 ? b64.to(r.b64) : new Uint8Array() });
    const body = res.bytes || new TextEncoder().encode(JSON.stringify(res.json || {}));
    await plugin().reply({ rid: r.rid, status: res.status, ctype: res.bytes ? 'application/octet-stream' : 'application/json', b64: b64.from(body) }).catch((e) => log('sync', 'ответ не ушёл (' + r.url + '): ' + String(e && e.message || e).slice(0, 120), 'w'));
  }
  return {
    avail,
    mesh,
    get state() { return state; },
    get inbox() { return inbox; }, // предложения файлов от сопряжённых устройств (xfer.js: createInbox); null — ещё не было
    // Один запрос в обработчик в обход транспорта (то же, что делают события Tauri и Mesh): { method, url, key, raw? } → { status, json | bytes }
    serve: (r) => handle({ ...r, raw: r.raw || new Uint8Array() }),
    get peers() { return Object.entries(mem.peers || {}).map(([key, p]) => ({ key, ...p, mode: modeOf(p), lastSeen: seen[key] || 0 })); },
    // сколько устройств на связи сейчас (запрос не старше 20 с)
    active() { lastN = activeCount(seen); return lastN; },
    // режим устройства: { rc?, sync? } — «Пульт» и «Синхронизация базы» (linkmode.js)
    setMode(key, patch) { const p = mem.peers && mem.peers[key]; if (!p) return null; p.mode = applyMode(p, patch); save(); log('sync', 'режим устройства ' + String(key).slice(0, 6) + ': ' + (p.mode.rc ? 'пульт ' : '') + (p.mode.sync ? 'синхронизация' : '')); emit(); return p.mode; },
    // роль устройства: меняется с этой стороны и действует сразу (проверка — на каждом запросе)
    setRole(key, role) { const p = mem.peers && mem.peers[key]; if (!p || !ROLES.includes(role)) return null; p.role = role; save(); log('sync', 'роль устройства ' + String(key).slice(0, 6) + ': ' + role); emit(); return role; },
    // своё название у подключившегося устройства (только здесь, ему не уходит)
    rename(key, name) { const p = mem.peers && mem.peers[key]; if (!p) return false; const v = String(name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40); if (v) p.alias = v; else delete p.alias; save(); emit(); return true; },
    // Предложить роль (29.11.2026): устройство с новым подключением (pending) и любое со старым протоколом — решает эта
    // сторона, действует после «Принять» на том устройстве. Старый клиент (без flow) ответить не умеет — роль сразу.
    // → 'offered' | 'set' | 'same' | null
    offerRole(key, role) {
      const p = mem.peers && mem.peers[key]; if (!p || !ROLES.includes(role)) return null;
      if (!p.flow) return this.setRole(key, role) ? 'set' : null;
      if (roleOf(p) === role) { delete p.offer; delete p.offerAt; save(); emit(); return 'same'; }
      // повторное нажатие не плодит предложений: одно предложение на устройство, новое заменяет прежнее
      const had = p.offer && ROLES.includes(p.offer) ? p.offer : '';
      p.offer = role; p.offerAt = Date.now(); save();
      log('sync', (had ? (had === role ? 'предложение роли обновлено' : 'предложение роли заменено «' + had + '» → «' + role + '»') : 'предложена роль') + ' устройству ' + String(key).slice(0, 6) + ': ' + role + ' (ждёт, пока устройство само спросит и ответит)'); emit(); return 'offered';
    },
    // Список адресов этого устройства и объявление в сети — заново (Wi-Fi поднялся позже, сменился адрес). → true, если изменилось
    async refreshIps() {
      if (!state.on) return false;
      let r = null;
      try { r = mesh ? await plugin().info() : await (await core()).invoke('sync_status'); } catch { return false; }
      const ips = (r && r.ips) || [];
      if (JSON.stringify(ips) === JSON.stringify(state.ips)) return false;
      state = { ...state, ips, name: r.name || state.name, fp: r.fp || state.fp };
      if (mesh && ips.length) await plugin().reannounce().catch((e) => log('sync', 'повторное объявление в сети не прошло — ' + (e && (e.name || e.message) || e), 'w'));
      log('sync', 'адреса устройства изменились: ' + (ips.join(', ') || 'нет сети'));
      emit(); return true;
    },
    // роль для следующего сопряжения по показанному коду; код с ролью не «own» одноразовый (после сопряжения меняется)
    setPairRole(role) { pairRole = normRole(role); pushPair(); },
    get pairRole() { return pairRole; },
    wasOn: () => mem[onKey] !== false, // по умолчанию приём включён: устройства находят друг друга сами (слово автора 30.11.2026); выключает только сам человек
    async start() {
      if (!avail) return state;
      if (mesh) {
        if (!un) { un = await plugin().addListener('req', onMesh); unLog = await plugin().addListener('mlog', (e) => log('sync', 'приём (Java): ' + String(e && e.text || '').slice(0, 200))); unPaired = await plugin().addListener('paired', () => { adopt(); }); unSeen = await plugin().addListener('seen', (e) => { if (e && e.key) { seen[e.key] = Date.now(); emitSeen(); if (e.offer && !delivered.has('j:' + e.key)) { delivered.add('j:' + e.key); log('sync', 'предложение роли выдано устройству ' + String(e.key).slice(0, 6) + ' (по его опросу, ответил Java)'); } } }); }
        let r;
        try { r = await plugin().start({ port: PORT }); } catch (e) { state = { ...state, on: false, code: '', err: 'port' }; emit(); throw e; }
        state = { on: !!r.on, ips: r.ips || [], name: r.name || '', code: newCode(), port: PORT, err: '', fp: r.fp || '' }; log('sync', 'приём: Wi-Fi удерживается — ' + (r.wifiLock ? 'да' : 'нет'));
      } else {
        const { invoke } = await core();
        if (!un) { const { listen } = await import('@tauri-apps/api/event'); un = await listen('sync-req', onReq); }
        // порт занят (открыто другое окно Melete с «Принимать телефон»): раньше молчали и показывали «вкл», а телефону
        // отвечало другое приложение — «компьютер забыл этот телефон»
        if (!unErr) {
          const { listen } = await import('@tauri-apps/api/event');
          unErr = await listen('sync-error', (e) => { log('sync', 'порт занят: ' + e.payload, 'w'); state = { ...state, on: false, code: '', err: 'port' }; emit(); }); // выбор человека не трогаем: порт освободится — приём включится при следующем запуске
        }
        const r = await invoke('sync_start');
        state = { on: !!r.on, ips: r.ips || [], name: r.name || '', code: newCode(), port: r.port || PORT, err: '', fp: r.fp || '' };
        import('./linkhub.js').then((m) => m.acceptOn(mem, r.name || '')).catch(() => {}); // канал событий (только DEV, linkhub.js)
      }
      mem[onKey] = true; save();
      if (mesh) { pushed = ''; pushPair(); adopt(); }
      log('sync', (mesh ? 'приём подключений включён: ' : 'связь с телефоном включена: ') + state.ips.join(', '));
      watchIps(this);
      emit();
      return state;
    },
    async stop() {
      if (!avail) return;
      if (mesh) await plugin().stop().catch(() => {});
      else { const { invoke } = await core(); await invoke('sync_stop').catch(() => {}); import('./linkhub.js').then((m) => m.acceptOff()).catch(() => {}); }
      state = { ...state, on: false, code: '' };
      mem[onKey] = false; save();
      unwatchIps();
      emit();
    },
    forget(key) { if (mem.peers) { delete mem.peers[key]; delete seen[key]; save(); emit(); } },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}

/* ---------- телефон: клиент ---------- */

// «не дошли» до адреса: если адрес в локальной сети, а Wi-Fi нет — причина 'nowifi' (а не «устройство не найдено»)
export async function unreachReason(addr, base = 'unreachable', netNow = netInfo) {
  try { const ni = await netNow(); return noWifiFor(addr, ni) ? 'nowifi' : base; } catch { return base; }
}

// HTTP: на телефоне — нативный TLS с закреплённым отпечатком компьютера (SyncHttpPlugin.java), в браузере — fetch.
// pin: отпечаток, которому верить; '' — любой (только при сопряжении); не задан — отпечаток подключённого компьютера.
// withFp — вернуть { data, fp }: отпечаток, который предъявил компьютер
let SyncHttp = null;
export async function http(method, url, { key = '', json = null, bin = false, timeout = 60000, pin, withFp = false, connect = 6000 } = {}) {
  const headers = { 'Content-Type': 'application/json', ...(key ? { 'X-Melete-Key': key } : {}) };
  if (Capacitor.isNativePlatform()) {
    if (pin === undefined) { const m = readLS(), pc = m.pc, dv = Object.values(m.devs || {}).find((d) => d.fp && url.startsWith(d.addr)); pin = pc && pc.fp && url.startsWith(pc.addr) ? pc.fp : dv ? dv.fp : null; }
    if (pin == null) throw Object.assign(new Error('pin'), { reason: 'repair' }); // нет отпечатка — не слать ключ кому попало
    SyncHttp ??= registerPlugin('SyncHttp');
    let r;
    try { r = await SyncHttp.request({ method, url, headers, body: json ? JSON.stringify(json) : null, bin, pin, connectTimeout: connect, readTimeout: timeout }); }
    catch (e) { throw Object.assign(new Error(String(e && e.message)), e && (e.code === 'pin' || e.code === 'tls') ? { reason: e.code } : {}); }
    if (r.status >= 400) throw Object.assign(new Error('http ' + r.status), { status: r.status });
    const data = bin ? b64.to(r.data || '') : JSON.parse(r.data || '{}');
    return withFp ? { data, fp: r.fp || '' } : data;
  }
  // компьютер (Melete DEV) — к телефону: TLS с закреплённым отпечатком в Rust (src-tauri/src/netcli.rs, команда net_http)
  if (isDesktop() && meshClient()) {
    if (pin === undefined) { const dv = Object.values(readLS().devs || {}).find((d) => d.fp && url.startsWith(d.addr)); pin = dv ? dv.fp : null; }
    if (pin == null) throw Object.assign(new Error('pin'), { reason: 'repair' });
    const { invoke } = await import('@tauri-apps/api/core');
    let r;
    try { r = await invoke('net_http', { method, url, key, body: json ? JSON.stringify(json) : null, bin, pin, timeout }); }
    catch (e) { const m = String(e && e.message || e); throw Object.assign(new Error(m), m === 'pin' ? { reason: 'pin' } : {}); }
    if (r.status >= 400) throw Object.assign(new Error('http ' + r.status), { status: r.status });
    const data = bin ? b64.to(r.data || '') : JSON.parse(r.data || '{}');
    return withFp ? { data, fp: r.fp || '' } : data;
  }
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, { method, headers, body: json ? JSON.stringify(json) : undefined, signal: ctl.signal });
    if (r.status >= 400) throw Object.assign(new Error('http ' + r.status), { status: r.status });
    return bin ? new Uint8Array(await r.arrayBuffer()) : r.json();
  } finally { clearTimeout(tm); }
}

// Сопряжение до 30.10 у Melete DEV шло на общий порт 53319 — теперь у DEV свой; запись переезжает один раз.
// С 02.11 связь — по TLS с отпечатком (v: 3): прежнее сопряжение без отпечатка на телефоне не годится — один раз
// подключиться заново (адрес остаётся в форме, нужен только код; oldPc)
export const pcOf = () => {
  const m = readLS(), pc = m.pc || null;
  if (pc && !pc.v) {
    if (PORT === PORT_DEV && /:53319$/.test(pc.addr || '')) pc.addr = pc.addr.replace(/:53319$/, ':' + PORT_DEV);
    pc.v = 2; writeLS(m);
  }
  if (pc && (pc.v || 0) < 3 && Capacitor.isNativePlatform()) {
    m.old = { addr: pc.addr, name: pc.name }; delete m.pc; writeLS(m);
    log('sync', 'связь стала защищённой — нужно подключиться заново');
    return null;
  }
  return pc;
};
// Прежнее сопряжение без TLS (pcOf его снял): адрес для формы → «192.168.1.5» или ''
export const oldPc = () => { const o = readLS().old; return o && o.addr ? String(o.addr).replace(/^https?:\/\//, '').replace(':' + PORT, '') : ''; };
export const forgetPc = () => { const m = readLS(); delete m.pc; writeLS(m); };
// Режим связи с компьютером (addr не задан) или устройством (addr из «Моих устройств»): { rc?, sync? } → новый режим
export function setLinkMode(patch, addr) {
  const m = readLS(), e = addr ? (m.devs || {})[addr] : m.pc;
  if (!e) return null;
  e.mode = applyMode(e, patch); writeLS(m);
  return e.mode;
}
// Узнать у устройства, какая роль у меня сейчас (её могли сменить): GET /me, запись обновляется. dev — адрес из «Моих устройств»,
// иначе компьютер. → роль | null (не ответило)
export async function refreshMyRole(dev, H = http) {
  const m = readLS(), e = dev ? (m.devs || {})[dev] : m.pc;
  if (!e) return null;
  const who = String(e.name || (dev ? dev : 'компьютер')).slice(0, 30);
  try {
    const r = await H('GET', e.addr + '/melete/v1/me', { key: e.key, timeout: 5000 });
    const role = r && (ROLES.includes(r.role) || r.role === PENDING) ? r.role : null;
    if (!role) return null;
    // предложение: proposal.role (с 29.11.2026), у прежних версий — offer
    const pr = r && r.proposal && typeof r.proposal === 'object' ? r.proposal : null;
    const offer = pr && ROLES.includes(pr.role) ? pr.role : r && ROLES.includes(r.offer) ? r.offer : '';
    const mm = readLS(), ee = dev ? (mm.devs || {})[dev] : mm.pc;
    if (ee) {
      let dirty = false;
      if (ee.myRole !== role) { log('sync', 'роль у «' + who + '» теперь «' + role + '»'); ee.myRole = role; dirty = true; }
      if ((ee.myOffer || '') !== offer) {
        if (offer) { log('sync', 'предложение роли получено от «' + who + '»: ' + offer + (roleOf(ee) === PENDING ? '' : ' (смена роли)')); ee.myOffer = offer; ee.myOfferAt = (pr && pr.at) || Date.now(); } else { log('sync', 'предложение от «' + who + '» снято или устарело'); delete ee.myOffer; delete ee.myOfferAt; }
        dirty = true;
      }
      if (ee.pollErr) { delete ee.pollErr; dirty = true; log('sync', 'опрос «' + who + '» снова работает'); }
      if (dirty) writeLS(mm);
    }
    return role;
  } catch (er) {
    if (er && er.status === 404) return DEFAULT_ROLE; // старая версия без /me — роли нет, own
    if (er && er.status === 401) return 'gone'; // там забыли это устройство
    // причина — в журнал и в запись (раз на каждую новую причину): «предложение не доходит» должно быть видно
    const why = String((er && (er.reason || er.status)) || (er && er.message) || 'нет ответа').slice(0, 40);
    const mm = readLS(), ee = dev ? (mm.devs || {})[dev] : mm.pc;
    if (ee && ee.pollErr !== why) { ee.pollErr = why; writeLS(mm); log('sync', 'опрос предложения у «' + who + '» не удался: ' + why, 'w'); }
    return null;
  }
}
// Другие устройства (Melete DEV): { addr, key, name, fp, last, ids, phone }
export const devsOf = () => Object.values(readLS().devs || {});
export const forgetDev = (addr) => { const m = readLS(); if (m.devs) { delete m.devs[addr]; writeLS(m); } };
// Запись прежнего компьютера (старое сопряжение без защиты): показывается карточкой «адрес устарел»
export const oldRec = () => { const o = readLS().old; return o && o.addr ? o : null; };
export const forgetOld = () => { const m = readLS(); delete m.old; writeLS(m); };
// Разовая уборка: дубли по отпечатку (исходящие). Дубли принявшей стороны сливает createSyncServer при создании
export function tidyLinks() {
  const m = readLS(), t = tidyOut(m);
  if (t.changed) { writeLS(t.ls); log('sync', 'уборка: слиты дубли устройств'); }
  return t.changed;
}
// Неудачи подряд — в запись устройства (для «адрес устарел» и редкого фона); успех сбрасывает
function markFails(id, ok) {
  const m = readLS(), e = id ? (m.devs || {})[id] : m.pc;
  if (!e) return;
  if (ok) { if (!e.fails) return; delete e.fails; } else e.fails = Math.min((e.fails || 0) + 1, 99);
  writeLS(m);
}

// Подключиться в ответ (устройство B по просьбе A, /back): те же адреса A по очереди, отпечаток — тот, что A назвал по
// защищённому каналу; код одноразовый. B → { ok, reason }. Сопряжение с A делает B сам: ключ A никому не уходит
export async function pairBack(b, peerKey, myName, mem, H = http) {
  if (!meshClient()) return { ok: false, reason: 'client' };
  let last = 'unreachable';
  for (const ip of b.ips) {
    try {
      const d = await pair(ip + ':' + b.port, b.code, myName, H, { fp: b.fp, ref: b.ref, rev: true, via: 'ответное по просьбе устройства', mine: (b.ips || []).join(',') ? 'пробую адреса ' + b.ips.join(', ') : '' });
      const p = mem && mem.peers && mem.peers[peerKey];
      if (p) { p.out = d.phone === false ? 'pc' : d.addr; p.back = 'ok'; }
      log('sync', 'ответное подключение: устройство ' + String(b.fp).slice(0, 8));
      return { ok: true };
    } catch (e) { last = (e && e.reason) || last; if (last === 'tls' || last === 'code') break; }
  }
  const p = mem && mem.peers && mem.peers[peerKey];
  if (p) p.back = 'fail';
  log('sync', 'ответное подключение не вышло: ' + last, 'w');
  return { ok: false, reason: last };
}
// A просит B подключиться в ответ: адрес, отпечаток и одноразовый код этого устройства — через уже закреплённый канал (ключ B).
// st — состояние своего сервера ({ on, ips, port, code, fp, name }). → 'ok' | 'fail' | 'off' (нечего сообщить / старая версия)
export async function sendBack(d, st, ref, myName, H = http) {
  if (!st || !st.on || !st.ips || !st.ips.length || !st.code || !st.fp) { log('sync', 'просьба подключиться в ответ не отправлена: у меня ' + (!st || !st.on ? 'приём выключен' : !st.ips || !st.ips.length ? 'нет адреса в сети' : !st.code ? 'нет кода' : 'нет отпечатка'), 'w'); return 'off'; }
  log('sync', 'просьба подключиться в ответ → ' + String(d && d.addr || '').replace(/^https:\/\//, '') + ', мои адреса ' + st.ips.join(', ') + ':' + st.port);
  try {
    const r = await H('POST', d.addr + '/melete/v1/back', { key: d.key, timeout: 40000, json: { ips: st.ips, port: st.port, fp: st.fp, code: st.code, name: myName, id: deviceId(), ref } });
    log('sync', 'просьба подключиться в ответ: они ответили «' + (r && r.back) + '»', r && r.back === 'ok' ? undefined : 'w');
    return r && (r.back === 'ok' || r.back === 'fail') ? r.back : 'off';
  } catch (e) { log('sync', 'просьба подключиться в ответ не дошла: ' + String((e && (e.reason || e.status || e.message)) || '?').slice(0, 80), 'w'); return 'off'; } // старая версия: 403/404 — ответного канала нет
}
// Ответ на предложение роли: принять или отказаться. d — запись устройства ('pc' или адрес). → { ok, role, gone } | null
export async function answerOffer(dev, accept, H = http) {
  const m = readLS(), e = dev && dev !== 'pc' ? (m.devs || {})[dev] : m.pc;
  if (!e) return null;
  const who = String(e.name || '').slice(0, 30);
  try {
    const r = await H('POST', e.addr + '/melete/v1/roleans', { key: e.key, json: { accept: !!accept }, timeout: 8000 });
    const mm = readLS(), ee = dev && dev !== 'pc' ? (mm.devs || {})[dev] : mm.pc;
    if (r && r.gone) { if (dev && dev !== 'pc') delete mm.devs[dev]; else delete mm.pc; writeLS(mm); log('sync', 'предложение роли от «' + who + '» отклонено: устройства забыли друг друга'); }
    else if (ee && r && r.ok) { if (r.role && (ROLES.includes(r.role) || r.role === PENDING)) ee.myRole = r.role; delete ee.myOffer; delete ee.myOfferAt; writeLS(mm); log('sync', 'предложение роли от «' + who + '» ' + (accept ? 'принято: ' + (r.role || '') : 'отклонено, роль прежняя') ); }
    else if (ee && r && !r.ok) { delete ee.myOffer; delete ee.myOfferAt; writeLS(mm); log('sync', 'ответ на предложение от «' + who + '»: там его уже нет (устарело или заменено)', 'w'); }
    return r || null;
  } catch (er) { log('sync', 'ответ на предложение от «' + who + '» не дошёл: ' + String((er && (er.reason || er.status || er.message)) || 'нет ответа').slice(0, 60), 'w'); return null; }
}

// Сопряжение: адрес и код с экрана компьютера → ключ. → { name }
// opts: { fp — ожидаемый отпечаток (из QR / автопоиска / обратного канала), ref — метка этого подключения (связывает
// записи двух сторон), back — обратное подключение (не просить ещё одно) }
// Версия протокола подключения: 2 — роль после подключения с подтверждением; 1 — как старые клиенты (проверки совместимости)
let FLOW = 2;
export const setPairFlow = (n) => { FLOW = n; };
export async function pair(addr, code, myName = 'Телефон', H = http, opts = {}) {
  const base = baseOf(addr);
  if (!base) throw Object.assign(new Error('addr'), { reason: 'addr' });
  let hello;
  const T0 = Date.now(), ms = () => (Date.now() - T0) + ' мс', via = opts.via || '?';
  const errS = (e) => String((e && (e.reason || e.status || e.message)) || '?').slice(0, 80) + (e && e.status ? ' (http ' + e.status + ')' : '') + (e && e.message && e.message !== e.reason ? ', ' + String(e.message).slice(0, 60) : '');
  log('sync', 'подключение: способ «' + via + '», адрес ' + base.replace(/^https:\/\//, '') + ', мой ' + (opts.mine || 'адрес неизвестен') + ', код ' + String(code || '').replace(/\D/g, '').length + ' цифр, ожидаемый отпечаток ' + (opts.fp ? String(opts.fp).slice(0, 8) : 'нет') + ', платформа ' + (Capacitor.isNativePlatform() ? 'Android' : isDesktop() ? 'компьютер' : 'веб') + ', протокол ' + FLOW);
  try { hello = await H('GET', base + '/melete/v1/hello', { timeout: 6000, pin: '' }); } catch (e) { log('sync', 'подключение, шаг 1 hello: нет ответа за ' + ms() + ' — ' + errS(e), 'w'); const why = e && e.reason === 'tls' ? 'tls' : await unreachReason(base); throw Object.assign(new Error(why), { reason: why }); }
  if (hello && hello.app === 'melete') log('sync', 'подключение, шаг 1 hello: ' + ms() + ', «' + String(hello.name || '').slice(0, 30) + '», вид ' + (hello.kind || '?') + (hello.v ? ', версия ' + hello.v : '') + ', сборка у них ' + (hello.build || 'не сообщена (старая — /pair идёт через страницу)') + (hello.npair ? ', приём /pair в Java' : ', приём /pair через страницу'));
  if (!hello || hello.app !== 'melete') log('sync', 'подключение, шаг 1 hello: ответ не от Melete — ' + String(JSON.stringify(hello)).slice(0, 80), 'w');
  if (!hello || hello.app !== 'melete') throw Object.assign(new Error('not melete'), { reason: 'unreachable' });
  // отпечаток — того сертификата, через который выдан ключ: дальше телефон верит только ему
  let r, fp = '';
  try { const x = await H('POST', base + '/melete/v1/pair', { json: { code: String(code).replace(/\D/g, ''), name: myName, id: deviceId(), ...(FLOW >= 2 ? { flow: FLOW } : {}), ...(opts.ref ? { ref: opts.ref } : {}), via }, pin: '', withFp: true, timeout: 20000 }); r = x && x.data && 'fp' in x ? x.data : x; fp = (x && x.fp) || ''; } catch (e) { log('sync', 'подключение, шаг 2 /pair: ' + (e && !e.status && !e.reason ? 'нет ответа от устройства (hello был, /pair завис — вероятно, там приложение занято или в фоне)' : 'отказ') + ' за ' + ms() + ' — ' + errS(e) + (e && e.status === 403 ? ' (неверный или использованный код)' : e && e.status === 429 ? ' (пауза после неверных кодов)' : ''), 'w'); throw Object.assign(new Error('pair'), { reason: e.status === 403 ? 'code' : e.status === 429 ? 'wait' : 'off' }); }
  log('sync', 'подключение, шаг 2 /pair: ответ принят за ' + ms() + ', ключ ' + (r && r.key ? 'есть' : 'НЕТ') + ', роль у них для меня «' + (r && r.role) + '», имя «' + String(r && r.name || '').slice(0, 30) + '», отпечаток ' + (fp ? fp.slice(0, 8) : 'не получен'));
  if (Capacitor.isNativePlatform() && !/^[0-9a-f]{64}$/.test(fp)) log('sync', 'подключение: устройство не предъявило отпечаток сертификата («' + String(fp).slice(0, 12) + '»)', 'w');
  if (Capacitor.isNativePlatform() && !/^[0-9a-f]{64}$/.test(fp)) throw Object.assign(new Error('no fp'), { reason: 'unreachable' });
  // нет ключа — сопряжение не удалось, хоть ответ и «200»: не сохранять пустое (иначе следом 401 и «компьютер забыл»)
  if (!r || typeof r.key !== 'string' || !r.key) { log('sync', 'сопряжение: в ответе нет ключа — пришло ' + String(JSON.stringify(r)).slice(0, 80), 'w'); throw Object.assign(new Error('no key'), { reason: 'off' }); }
  // отпечаток не тот, что ждали (QR, автопоиск, обратный канал), — это другое устройство: ключ не сохраняется
  if (opts.fp && fp && !fp.startsWith(String(opts.fp).toLowerCase())) log('sync', 'подключение: отпечаток не совпал (ждали ' + String(opts.fp).slice(0, 8) + ', пришёл ' + fp.slice(0, 8) + ')', 'w');
  if (opts.fp && fp && !fp.startsWith(String(opts.fp).toLowerCase())) throw Object.assign(new Error('fp'), { reason: 'tls' });
  const m = readLS();
  delete m.old;
  // роль мне выдало то устройство: pending — права там ещё не выбраны (flow 2); старое — как было (own)
  const rec = { addr: base, key: r.key, name: r.name || hello.name || 'PC', last: 0, ids: [], v: 3, fp, since: Date.now(), myRole: r.role === PENDING ? PENDING : normRole(r.role), ...(opts.ref ? { ref: opts.ref } : {}), ...(opts.rev ? { rev: true } : {}) };
  // одно устройство — одна запись: та же по отпечатку (адрес мог смениться) заменяется
  if (fp) { for (const [a, d] of Object.entries(m.devs || {})) if (d && d.fp === fp && a !== base) delete m.devs[a]; if (m.pc && m.pc.fp === fp) delete m.pc; }
  // другой телефон (Melete DEV: связь всех со всеми) — в список устройств; компьютер — как раньше, один
  // компьютер подключается только к другим устройствам — всё в список
  if (hello.kind === 'phone' || isDesktop()) { m.devs = { ...(m.devs || {}), [base]: { ...rec, phone: true } }; writeLS(m); log('sync', 'подключение, шаг 3: сохранено как устройство ' + base.replace(/^https:\/\//, '') + ', роль для меня «' + rec.myRole + '», всего ' + ms()); return m.devs[base]; }
  if (fp) for (const [a, d] of Object.entries(m.devs || {})) if (d && d.fp === fp) delete m.devs[a];
  m.pc = rec;
  writeLS(m);
  log('sync', 'сопряжено с компьютером: ключ ' + String(r.key || '').slice(0, 6) + (fp ? ', отпечаток ' + fp.slice(0, 8) : ''));
  return m.pc;
}

/* ---------- компьютер сменил адрес ----------
   Роутер выдаёт компьютеру адрес на время (DHCP); после перезагрузки адрес бывает другим, и телефон стучится в
   пустоту — для человека это «компьютер забыл телефон». Телефон сам обходит свою сеть (те же первые три числа
   адреса, ближние номера — первыми) и спрашивает /hello только у сертификата с запомненным отпечатком: ключ при
   поиске не отправляется никому, чужие компьютеры и устройства отсеиваются ещё на рукопожатии TLS. */

// https://192.168.1.5:53319 → соседние адреса той же сети /24, ближние первыми; не своя сеть (не 10/172.16–31/192.168) — []
export function nearAddrs(base) {
  const m = /^https:\/\/(\d+)\.(\d+)\.(\d+)\.(\d+)(:\d+)?$/.exec(String(base || ''));
  if (!m) return [];
  const [a, b, c, d] = m.slice(1, 5).map(Number), port = m[5] || '';
  const lan = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  if (!lan || [a, b, c, d].some((x) => x > 255)) return [];
  const out = [];
  for (let k = 1; k < 254; k++) for (const x of [d - k, d + k]) if (x >= 1 && x <= 254) out.push('https://' + a + '.' + b + '.' + c + '.' + x + port);
  return out;
}

// → новый адрес компьютера с этим отпечатком или null. Параллельно по `wide` запросов, первый найденный — ответ.
// anyKind — для устройств «Мои устройства» (телефон или компьютер): отпечаток один, вид не важен; для компьютера
// телефоны отсеиваются как раньше
export async function findMoved(base, fp, H = http, { wide = 48, connect = 1500, anyKind = false } = {}) {
  if (!/^[0-9a-f]{64}$/.test(String(fp || ''))) return null;
  const list = nearAddrs(base);
  let i = 0, found = null;
  const one = async () => {
    while (!found && i < list.length) {
      const u = list[i++];
      try {
        const h = await H('GET', u + '/melete/v1/hello', { timeout: 3000, connect, pin: fp });
        if (h && h.app === 'melete' && (anyKind || h.kind !== 'phone') && !found) found = u;
      } catch { /* не он */ }
    }
  };
  await Promise.all(Array.from({ length: Math.min(wide, list.length) }, one));
  return found;
}
// Поиск по объявлению службы `_melete._tcp` (discover.js): находит устройство и в другой подсети, и без перебора адресов.
// Совпадение — по первым 8 знакам отпечатка (подсказка), затем настоящий отпечаток проверяет рукопожатие TLS. Не бросает.
export async function findViaDiscover(fp, H = http, { anyKind = false, timeoutMs = 3000 } = {}) {
  try {
    if (!/^[0-9a-f]{64}$/.test(String(fp || ''))) return null;
    const D = await import('./discover.js');
    if (!D.discoverAvail()) return null;
    const list = await D.discoverDevices({ timeoutMs });
    for (const f of list) {
      if (String(f.id || '').toLowerCase() !== fp.slice(0, 8)) continue;
      const u = 'https://' + f.addr + ':' + f.port;
      try { const h = await H('GET', u + '/melete/v1/hello', { timeout: 3000, connect: 1500, pin: fp }); if (h && h.app === 'melete' && (anyKind || h.kind !== 'phone')) return u; } catch { /* не он */ }
    }
  } catch { /* поиск по объявлению необязателен */ }
  return null;
}
const searchedAt = new Map(); // адрес-ключ ('' — компьютер) → когда искали; фоновая синхронизация ищет не чаще раза в полчаса: устройство может быть просто выключено
const SEARCH_GAP = 30 * 60 * 1000;

// Синхронизировать с сопряжённым компьютером. onStep({ stage, done, total }) — ход. opts: auto — фоновая (компьютер
// может отказать, если у него звучит музыка), stop() — прервать между кусками (у телефона зазвучало), want — какие
// дорожки нужны телефону (уходит с записью). → итог { songs, sessions, up, down, removed, meta }
export async function syncNow(app, onStep = () => {}, H = http, opts = {}) {
  await loadAllLangs(); // демо-файлы на любом языке не синхронизируются
  pcOf(); // переезд адреса DEV (выше)
  const m = readLS(), dev = opts.dev ? (m.devs || {})[opts.dev] : null, pc = opts.dev ? dev : m.pc;
  if (!pc) throw Object.assign(new Error('no pc'), { reason: 'nopc' });
  const nowMs = opts.now || Date.now;
  let devKey = opts.dev; // устройство лежит под своим адресом: сменился адрес — запись переезжает под новый
  const put = (o) => { const mm = readLS(); if (devKey) mm.devs = { ...(mm.devs || {}), [devKey]: o }; else mm.pc = o; writeLS(mm); };
  const cur = () => { const mm = readLS(); return devKey ? (mm.devs || {})[devKey] : mm.pc; };
  if (!modeOf(pc).sync) throw Object.assign(new Error('mode'), { reason: 'mode' }); // «только Пульт»: база не синхронизируется
  let base = pc.addr;
  const key = pc.key, F = app.files, auto = !!opts.auto, q = auto ? '&auto=1' : '';
  const halt = () => { if (opts.stop && opts.stop()) throw Object.assign(new Error('stopped'), { reason: 'stopped' }); };
  const fail = (e) => Object.assign(new Error('sync'), { reason: e.status === 401 ? 'key' : e.status === 403 ? 'mode' : e.status === 503 ? 'busy' : e.status === 507 ? 'space' : e.status ? 'off' : 'unreachable' });
  const netNow = opts.netInfo || netInfo;
  const call = (method, path, o = {}) => H(method, base + path, { key, ...o }).catch(async (e) => {
    let x = e.reason ? e : fail(e);
    let via = '';
    if (x.reason === 'unreachable') {
      // не дошли до адреса в локальной сети: нет Wi-Fi — так и сказать (а не «компьютер не найден»); в журнал — по какой сети шла попытка
      const ni = await Promise.resolve().then(() => netNow()).catch(() => null);
      if (ni) { via = ', ' + netLabel(ni); if (noWifiFor(base, ni)) x = Object.assign(new Error('nowifi'), { reason: 'nowifi' }); }
    }
    if (x.reason !== 'stopped' && x.reason !== 'busy') log('sync', 'синхронизация: отказ ' + path + ' — ' + x.reason + (e.status ? ' (' + e.status + ')' : '') + (e.message && !e.status ? ': ' + String(e.message).slice(0, 120) : '') + via + ', ключ ' + String(key || '').slice(0, 6), 'w');
    throw x;
  });
  // Кусок файла: короткий обрыв Wi-Fi не должен ронять передачу гигабайта — три повтора с паузой (put безопасен: компьютер
  // сам говорит, с какого байта продолжить, get — чтение). Ключ, режим, «занят» и остановка — без повторов.
  const retryMs = opts.retryMs || RETRY_MS;
  const chunk = async (method, path, o) => {
    for (let k = 0; ; k++) {
      try { return await call(method, path, o); } catch (e) {
        if (k >= retryMs.length || !['unreachable', 'off'].includes(e.reason)) throw e;
        log('sync', 'обрыв на куске файла — повтор ' + (k + 1) + ' из ' + retryMs.length, 'w');
        await new Promise((ok) => setTimeout(ok, retryMs[k])); halt();
      }
    }
  };
  const before = { songs: app.store.songs().length, sessions: app.store.allSessions().length };
  onStep({ stage: 'data' });
  const parts = partsFor(pc), follow = isFollow(pc); // follow: главный раздаёт всё, наверх уходят одни занятия
  const up = () => { if (!follow) return pickParts(stripDemo(app.store.state), parts, { sync: true }); const d = pickParts(stripDemo(app.store.state), ['profile'], { sync: true }); d.settings = {}; return d; };
  const first = () => { stampSettings(app.store.state.settings, nowMs()); return call('POST', '/melete/v1/sync', { json: { data: up(), auto }, timeout: 120000 }); };
  let r;
  try { r = await first(); } catch (e) {
    // не отвечает по старому адресу — поискать тот же компьютер в сети (только телефон с отпечатком; устройства
    // Melete DEV — по-прежнему по своему адресу)
    // ищут все сопряжённые устройства (не только компьютер): отпечаток закреплён — найденный и есть то самое устройство
    const canPin = H !== http || Capacitor.isNativePlatform() || (isDesktop() && meshClient());
    const sk = devKey || '', can = e.reason === 'unreachable' && pc.fp && canPin && (!auto || nowMs() - (searchedAt.get(sk) || 0) > SEARCH_GAP);
    if (!can) throw e;
    searchedAt.set(sk, nowMs());
    onStep({ stage: 'search' });
    let nb = await findViaDiscover(pc.fp, H, { anyKind: !!devKey });
    if (nb) log('sync', 'найден по объявлению в сети: ' + nb.replace(/^https:\/\//, ''));
    else nb = await findMoved(base, pc.fp, H, { anyKind: !!devKey });
    const who = devKey ? 'устройство' : 'компьютер';
    if (!nb) { log('sync', who + ' не найден ни по старому адресу, ни в сети ' + base.replace(/\.\d+(:\d+)?$/, '.*'), 'w'); throw e; }
    log('sync', who + ' сменил адрес: ' + base.replace(/^https:\/\//, '') + ' → ' + nb.replace(/^https:\/\//, '') + ' (тот же отпечаток)');
    base = nb; pc.addr = nb; // pc ниже сохраняется целиком — со старым адресом затёр бы новый
    if (devKey && devKey !== nb) { // записи устройств ищут по адресу-ключу (забыть, режим) — переезжает под новый
      const mm = readLS(), old = (mm.devs || {})[devKey];
      if (old) { delete mm.devs[devKey]; mm.devs[nb] = { ...old, addr: nb }; writeLS(mm); }
      devKey = nb;
    } else put({ ...cur(), addr: nb });
    onStep({ stage: 'data' });
    r = await first();
  }
  // зависимое устройство: перед первой заменой своих данных — копия на устройстве; не вышла — замены нет, только занятия объединяются
  const mirror = follow && (await mirrorOk(app, pc));
  app.store.replaceState(applyParts(app.store.state, stripDemo(r.data), (await settingsOk(app, r.data)) ? parts : withoutSettings(parts), { fresh: true, now: nowMs(), mirror }));
  if (!opts.dev) { pc.work = r.work || null; put({ ...cur(), work: pc.work }); } // cur(): режим мог смениться, пока шла синхронизация // что компьютер считает сам — для «Считать на компьютере»
  if (F && F.ready) await F.ready.catch(() => {}); // список файлов — только дочитанный
  const mine = manifestOf(allFiles(F)), plan = planFiles(mine, (r.files || []).filter((f) => !isDemoFile(f, CORE_DICTS)), pc.ids || [], { mineOk: !!F && !F.noDb, theirsOk: !r.noDb });
  if ((F && F.noDb) || r.noDb) log('sync', 'база файлов ' + (r.noDb ? 'на другом устройстве' : 'здесь') + ' недоступна — удалений нет', 'w');
  if (follow) { plan.upload = []; plan.delTheirs = []; log('sync', 'зависимое устройство: берём у главного' + (mirror ? ', данные заменены' : ', копия не вышла — песни и настройки не заменены'), mirror ? 'i' : 'w'); } // наверх файлы и удаления не идут
  const out = { songs: app.store.songs().length - before.songs, sessions: app.store.allSessions().length - before.sessions, up: 0, down: 0, removed: 0, meta: 0 };
  // удаления в обе стороны
  for (const id of plan.delMine) { if (F.get(id)) { await F.remove(id); out.removed++; } }
  if (plan.delTheirs.length) { await call('POST', '/melete/v1/delete', { json: { ids: plan.delTheirs, auto } }); out.removed += plan.delTheirs.length; }
  // сведения файлов, которые уже на обоих: разбор, текст, песни — в обе стороны
  for (const id of plan.meta) {
    halt();
    const rec = F.get(id);
    if (!rec) continue;
    const theirs = await call('GET', '/melete/v1/meta?id=' + encodeURIComponent(id) + q);
    const p = mergeMeta(rec, theirs);
    if (p) { Object.assign(rec, p); await F.save(rec); }
    if (!follow && metaHash(rec) !== metaHash(theirs)) await call('POST', '/melete/v1/setmeta', { json: { meta: metaFields(rec), auto } });
    out.meta++;
  }
  const total = plan.upload.length + plan.download.length;
  let done = 0;
  // на компьютер — кусками; запись без дорожек уходит с пожеланием, какие дорожки нужны
  for (const id of plan.upload) {
    halt();
    const rec = F.get(id);
    onStep({ stage: 'up', name: rec && rec.name, done, total });
    if (!rec || !rec.blob) { done++; continue; }
    const meta = { ...metaOf(rec), size: rec.blob.size, ...(opts.want && !rec.stem && rec.kind !== 'midi' && rec.kind !== 'tab' && rec.kind !== 'daw' && !rec.want ? { want: opts.want } : {}) };
    let off = 0;
    do {
      halt();
      const u8 = new Uint8Array(await rec.blob.slice(off, off + CHUNK).arrayBuffer());
      const res = await chunk('POST', '/melete/v1/put', { json: { meta, off, b64: b64.from(u8), auto }, timeout: 120000 });
      if (res.done) break;
      off = res.got != null ? res.got : off + u8.length;
    } while (off < meta.size);
    out.up++; done++;
  }
  // с компьютера — кусками
  for (const id of plan.download) {
    halt();
    const meta = await call('GET', '/melete/v1/meta?id=' + encodeURIComponent(id) + q);
    onStep({ stage: 'down', name: meta && meta.name, done, total });
    const parts = [];
    for (let off = 0; off < (meta.size || 0); off += CHUNK) { halt(); parts.push(await chunk('GET', '/melete/v1/get?id=' + encodeURIComponent(id) + '&off=' + off + '&len=' + CHUNK + q, { bin: true, timeout: 120000 })); }
    // база не приняла — остановить синхронизацию: id не должен попасть в «на обоих» (иначе после перезапуска его здесь нет,
    // и следующая синхронизация удалит оригинал на другом устройстве)
    if ((await F.add({ ...meta, blob: new Blob(parts, { type: meta.type || '' }) })) === false) {
      log('sync', 'синхронизация: файл с ' + (devKey ? 'устройства' : 'компьютера') + ' (' + (meta.size || 0) + ' Б) не принят базой — код space, синхронизация остановлена', 'e');
      throw Object.assign(new Error('space'), { reason: 'space' });
    }
    out.down++; done++;
  }
  // что теперь на обоих — для следующего раза (удаление переносится)
  // несохранённые (unsaved: база не приняла) — не «на обоих»: после перезапуска их здесь не будет
  const now = new Set(manifestOf(allFiles(F).filter((x) => !x.unsaved)).map((x) => x.id)), theirs = new Set((r.files || []).map((x) => x.id));
  plan.upload.forEach((id) => theirs.add(id)); plan.download.forEach((id) => theirs.add(id)); plan.delTheirs.forEach((id) => theirs.delete(id));
  put({ ...cur(), last: Date.now(), ids: [...now].filter((id) => theirs.has(id)) });
  if (out.songs || out.sessions || out.up || out.down || out.removed || out.meta || !auto) log('sync', (auto ? 'фоновая ' : '') + 'синхронизация: песен +' + out.songs + ', занятий +' + out.sessions + ', на компьютер ' + out.up + ', с компьютера ' + out.down + ', сведений ' + out.meta + ', удалено ' + out.removed);
  if (app.render && (out.songs || out.sessions || out.down || out.removed || out.meta)) app.render();
  return out;
}

// Отправить файл на устройство (Melete DEV): тем же путём, что синхронизация, кусками; там он появляется в медиатеке.
// opts.dev — адрес из «Моих устройств», иначе компьютер. onStep(доля 0…1). → { have } — уже было там
export async function sendFile(app, rec, onStep = () => {}, H = http, opts = {}) {
  const m = readLS(), d = opts.dev ? (m.devs || {})[opts.dev] : m.pc;
  if (!d) throw Object.assign(new Error('no dev'), { reason: 'nopc' });
  if (!rec || !rec.blob) throw Object.assign(new Error('no file'), { reason: 'file' });
  if (!canSend(roleOf(d))) throw Object.assign(new Error('role'), { reason: 'mode' }); // роль устройства не принимает файлы — запрос не шлём
  const meta = { ...metaOf(rec), size: rec.blob.size, sent: true };
  let off = 0;
  do {
    const u8 = new Uint8Array(await rec.blob.slice(off, off + CHUNK).arrayBuffer());
    const res = await H('POST', d.addr + '/melete/v1/put', { key: d.key, json: { meta, off, b64: b64.from(u8) }, timeout: 120000 }).catch(async (e) => { if (e.reason) throw e; const why = e.status === 401 ? 'key' : e.status ? 'off' : await unreachReason(d.addr); throw Object.assign(new Error('send'), { reason: why }); });
    if (res.done) { onStep(1); log('sync', 'файл отправлен на устройство'); return { have: !!res.have }; }
    off = res.got != null ? res.got : off + u8.length;
    onStep(Math.min(1, off / meta.size));
  } while (off < meta.size);
  return { have: false };
}

const DAY = 86400000, MIN = 60000;
// Телефон: «Считать на компьютере» и фоновая синхронизация. Раз в минуту — проверка: есть сопряжённый компьютер, тихо
// (ничего не звучит, нет занятия и записи, человек не трогает экран — autostems.quiet), пора? Пора: новые записи на
// телефоне — через минуту, ждём результатов от компьютера — раз в 5 минут, иначе — раз в 30; неудачи — реже (до 30 мин).
// Зазвучало — синхронизация прерывается между кусками и продолжится позже. Ручная кнопка — через run (одна за раз).
// Итог последней синхронизации в запись устройства: когда и сколько песен и занятий у обоих теперь (для карточки «Синхронизировано …»)
function markSynced(id, app, at) {
  try {
    const m = readLS(), e = id ? (m.devs || {})[id] : m.pc;
    if (!e) return;
    const live = (a) => (a || []).filter((x) => x && !x.deleted && !isDemo(x.id)).length;
    e.syn = { at, songs: live(app.store.state.songs), sessions: live(app.store.state.sessions) };
    writeLS(m);
  } catch { /* карточка обойдётся без цифр */ }
}
// Своё название у чужого устройства (переименовать «у себя»): запись исходящая — адрес или 'pc'
export function renameDev(dev, name) {
  const m = readLS(), e = dev && dev !== 'pc' ? (m.devs || {})[dev] : m.pc;
  if (!e) return false;
  const v = String(name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40);
  if (v) e.alias = v; else delete e.alias;
  writeLS(m);
  return true;
}
// Название этого устройства: своё (melete.devname) → переданное платформой → модель из user agent → умолчание ('')
export function ownName(platformName = '') {
  try { const v = (localStorage.getItem('melete.devname') || '').trim(); if (v) return v.slice(0, 40); } catch { /* нет хранилища */ }
  const n = String(platformName || '').trim();
  if (n && !/^(pc|android|localhost)$/i.test(n)) return n.slice(0, 40);
  try { return modelFromUA(typeof navigator !== 'undefined' ? navigator.userAgent : ''); } catch { return ''; }
}
export function setOwnName(name) {
  const v = String(name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40);
  try { if (v) localStorage.setItem('melete.devname', v); else localStorage.removeItem('melete.devname'); } catch { /* не сохранилось */ }
  return v;
}
export function createSyncClient(app, { H = http, now = () => Date.now() } = {}) {
  const S = () => app.store.state.settings, subs = new Set();
  const emit = () => subs.forEach((fn) => { try { fn(); } catch (e) { (globalThis.reportError || console.error)(e); } });
  let busy = false, last = null, timer = 0, hotTimer = 0, visFn = null;
  const lastDev = new Map(); // адрес устройства → итог его последней синхронизации; last — только компьютера (экран «Устройства» читает его)
  // у каждого устройства свои попытки и неудачи: '' — компьютер, иначе адрес из «Моих устройств»
  const slots = new Map(), slot = (id) => { let x = slots.get(id); if (!x) { const e = id ? (readLS().devs || {})[id] : readLS().pc, f = (e && e.fails) || 0; slots.set(id, (x = { lastTry: f >= STALE_FAILS ? now() : 0, fails: f })); } return x; };
  const pcWork = () => S().pcWork !== false, syncAuto = () => S().syncAuto !== false;
  const quiet = () => !app.auto || !app.auto.quiet || app.auto.quiet();
  // компьютер «рядом»: синхронизировались за последние трое суток
  const near = () => { const pc = pcOf(); return !!pc && !!pc.last && now() - pc.last < 3 * DAY; };
  // Ждать ли компьютер для записи r: kind — 'stems' | 'ana'. Свежая запись (сутки) или уже на компьютере (трое суток)
  function waits(r, kind) {
    if (!pcWork() || !near() || !modeOf(pcOf()).sync) return false;
    const pc = pcOf(), w = pc.work || {};
    if (kind === 'stems' && (!w.stems || w.stems === 'off')) return false;
    if (kind === 'ana' && !w.ana) return false;
    const age = now() - (r.created || 0);
    return age < DAY || ((pc.ids || []).includes(r.id) && age < 3 * DAY);
  }
  const fresh = (e = pcOf()) => { const ids = new Set((e && e.ids) || []); return manifestOf(allFiles(app.files)).some((x) => !ids.has(x.id)); };
  // записей, которые ждут результатов от компьютера
  const waiting = () => (app.files ? app.files.list('audio').filter((r) => !r.stem && !r.dn && !r.noAuto && ((waits(r, 'stems') && !hasAnyStems(app.files, r.id)) || (waits(r, 'ana') && !r.ana))).length : 0);
  // паузы между попытками: неудачи — реже (до 30 мин); у компьютера — ещё новые записи (минута) и ожидание результатов (5 мин)
  const interval = (id = '', e = pcOf()) => { const f = slot(id).fails; return f >= STALE_FAILS ? slowDown(f) : f ? Math.min(30 * MIN, 2 * MIN * 2 ** (f - 1)) : fresh(e) ? MIN : !id && waiting() ? 5 * MIN : 30 * MIN; }; // после пяти неудач — раз в шесть часов (пометка «не отвечает» на карточке)
  // с кем синхронизироваться в фоне: компьютер и все «Мои устройства», которым разрешена синхронизация базы
  // (режим linkmode.sync и роль own — или роли ещё нет), по очереди, давнее — раньше
  const targets = () => {
    const out = [], pc = pcOf();
    if (pc) out.push({ id: '', e: pc });
    devsOf().forEach((d) => { if (d && d.addr) out.push({ id: d.addr, e: d }); });
    return out.filter((x) => modeOf(x.e).sync && isOwn(x.e));
  };
  async function run(onStep = () => {}, opts = {}) {
    if (busy) throw Object.assign(new Error('busy'), { reason: 'running' });
    const id = opts.dev || '', sl = slot(id);
    busy = true; sl.lastTry = now(); emit();
    try {
      const r = await syncNow(app, onStep, H, { want: app.auto && app.auto.want ? app.auto.want() : null, now, ...opts });
      sl.fails = 0; markFails(id, true); markSynced(id, app, now()); const L = { at: now(), ok: true, r }; if (id) lastDev.set(id, L); else last = L;
      if (app.auto && app.auto.kick) app.auto.kick();
      return r;
    } catch (e) {
      if (e.reason !== 'stopped' && e.reason !== 'busy' && e.reason !== 'mode') { sl.fails++; markFails(id, false); }
      const L = { at: now(), ok: false, reason: e.reason }; if (id) lastDev.set(id, L); else last = L;
      throw e;
    } finally { busy = false; emit(); }
  }
  // Роли: подключившийся сам спрашивает принимающего (GET /me по уже установленному защищённому каналу — ответный канал не нужен):
  // раз в 5 с, пока права не выданы или лежит предложение (и сразу при открытии экрана, при возврате приложения, пока открыт экран);
  // если подключение давнее и человек не на экране — раз в минуту; спокойное устройство — раз в 10 минут. Изменилось — экран узнаёт через subscribe
  const rolePolled = new Map();
  let polling = false;
  async function pollRoles(force = false) {
    if (!Capacitor.isNativePlatform() && !isDesktop()) return; // в браузере устройств по сети нет
    if (polling) return;
    polling = true;
    try {
      const list = [];
      const pc = pcOf(); if (pc) list.push(['', pc]);
      for (const d of devsOf()) if (d && d.addr) list.push([d.addr, d]);
      await Promise.all(list.map(async ([id, e]) => {
        const hot = roleOf(e) === PENDING || !!e.myOffer, t = now();
        if (!force && !hot && !rolePolled.has(id)) { rolePolled.set(id, t); return; } // спокойное устройство — первый раз через 10 минут, не при запуске
        const gap = hot ? (t - (e.since || 0) < HOT_WINDOW ? POLL_HOT - 500 : 55 * 1000) : 10 * MIN;
        if (!force && t - (rolePolled.get(id) || 0) < gap) return; // экран и возврат в приложение спрашивают сразу
        rolePolled.set(id, t);
        const before = roleOf(e) + '|' + (e.myOffer || '');
        const r = await refreshMyRole(id || undefined, H).catch((e) => { log('sync', 'опрос роли у устройства не прошёл — ' + (e && (e.name || e.message) || e), 'w'); return null; });
        const cur = id ? (readLS().devs || {})[id] : readLS().pc;
        if (r === 'gone') { if (id) forgetDev(id); else forgetPc(); log('sync', 'устройство забыло это: запись убрана', 'w'); }
        if (r && (r === 'gone' || (cur && roleOf(cur) + '|' + (cur.myOffer || '') !== before))) emit();
      }));
    } finally { polling = false; }
  }
  // Частый опрос только пока что-то ждёт решения (подключение без прав или предложение): иначе ничего не делает
  const hotNow = () => [pcOf(), ...devsOf()].some((e) => e && e.addr && (roleOf(e) === PENDING || e.myOffer));
  function fast() { if (hotNow()) pollRoles().catch(() => {}); }
  async function tick() {
    pollRoles().catch(() => {});
    if (busy || !syncAuto() || !quiet() || (app.prefetch && app.prefetch.busy)) return; // «только Пульт»: фоновой синхронизации нет
    // по очереди: за один проход — одно устройство, самое давнее из тех, кому пора (остальные — на следующих проходах)
    const due = targets().filter((x) => now() - slot(x.id).lastTry >= interval(x.id, x.e)).sort((a, b) => slot(a.id).lastTry - slot(b.id).lastTry)[0];
    if (!due) return;
    // не вышло — повторится позже (реже); первая неудача подряд — в журнал, чтобы отчёт показал причину
    try { await run(() => {}, { auto: true, stop: () => !quiet() || !!(app.prefetch && app.prefetch.urgent()), ...(due.id ? { dev: due.id } : {}) }); } catch (e) { if (slot(due.id).fails === 1) log('sync', 'фоновая синхронизация' + (due.id ? ' с устройством' : '') + ' не удалась: ' + (e.reason || e.message || e), 'w'); }
  }
  return {
    waits, run, tick, quiet, pollRoles,
    get busy() { return busy; },
    get last() { return last; },
    lastOf: (id) => (id ? lastDev.get(id) || null : last),
    waiting,
    start() {
      tidyLinks(); if (!timer) timer = setInterval(tick, MIN); setTimeout(tick, 20000);
      if (!hotTimer) hotTimer = setInterval(fast, POLL_HOT);
      if (typeof document !== 'undefined' && !visFn) { visFn = () => { if (!document.hidden && hotNow()) pollRoles(true).catch(() => {}); }; document.addEventListener('visibilitychange', visFn); } // вернулись в приложение — сразу спросить
    },
    stop() { clearInterval(timer); timer = 0; clearInterval(hotTimer); hotTimer = 0; if (visFn && typeof document !== 'undefined') { document.removeEventListener('visibilitychange', visFn); visFn = null; } },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}
const hasAnyStems = (F, id) => F.list('audio').some((x) => x.stem && x.stem.src === id);
