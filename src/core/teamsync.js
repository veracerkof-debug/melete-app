// Доставка команде (слово автора 13.12.2026): что делится, кому и когда. Тот же канал, что «Отправить на устройство»
// (`sync.js: sendFile` → `/melete/v1/put` с `meta.sent`), и та же сборка пакета `.melete`, что «Поделиться» (`share.js`): новых
// путей и прав нет. Принимающая сторона по-прежнему сама решает ролью (receive/own пускают `/put` только с `meta.sent`);
// пакет команды помечен `meta.team` и применяется у неё как принятый `.melete` (teamin.js), личное не уходит (share.js).
// Что уходит — разница между тем, что есть, и журналом дошедшего (team.js): сбой одному не мешает остальным, повтор безопасен.
// Ничего не уходит само, пока у команды «Только вручную»; «Сразу» и «При запуске» — явная настройка человека; сеть — только
// те же адреса сопряжённых устройств (правило 3), никаких внешних запросов. Каждый шаг пишется в журнал `team` (правило 15).
import { Capacitor } from '@capacitor/core';
import { log } from './log.js';
import { pack, shareName } from './share.js';
import { isDemo } from './demo.js';
import { pcOf, devsOf, sendFile, syncNow, http } from './sync.js';
import { roleOf, canSend } from './roles.js';
import { DEV } from './variants.js';
import { WEB, SHOWCASE } from './platform.js';
import {
  loadTeam, saveTeam, batchFor, packagesOf, markDelivered, markFailed, retryDue, waitingOf, effectiveDir, memberOf, rebind, normTeam, setBatch, TEAM_ROLES,
} from './team.js';

// Команда есть только в dev-сборке и там, где устройства по сети вообще работают (в pre и в вебе скрыта — «Новое обратимо»)
export const teamAvail = () => DEV && !WEB && !SHOWCASE;
const TICK = 60e3;
const hostOf = (a) => String(a || '').replace(/^https?:\/\//, '');

// Устройство участника: по ссылке, а если запись переехала на новый адрес — по отпечатку (ссылка тогда чинится)
export function deviceOf(team, m) {
  if (m.ref === 'pc') { const pc = pcOf(); return pc ? { kind: 'pc', e: pc } : null; }
  const devs = devsOf(), byRef = devs.find((d) => 'dev:' + d.addr === m.ref);
  if (byRef) return { kind: 'dev', e: byRef };
  const byFp = m.fp ? devs.find((d) => d.fp === m.fp) : null;
  return byFp ? { kind: 'dev', e: byFp, moved: 'dev:' + byFp.addr } : null;
}

export function createTeamSync(app, { H = http, now = () => Date.now(), ls = globalThis.localStorage, send = sendFile, full = syncNow } = {}) {
  let team = null, busy = false, timer = 0, first = true;
  const subs = new Set(), online = new Map(); // ref → { ok, at }
  const emit = () => subs.forEach((fn) => { try { fn(); } catch (e) { (globalThis.reportError || console.error)(e); } });
  const get = () => (team ||= loadTeam(ls));
  const put = (t) => { team = normTeam(t); saveTeam(team, ls); emit(); return team; };
  const filesList = () => (app.files ? [...app.files.list('tab'), ...app.files.list('audio')] : []);
  const data = () => ({ state: app.store.state, files: filesList(), now: now(), isDemo });
  const batch = (ref) => batchFor(get(), ref, data());

  // Участник найден по отпечатку на новом адресе — ссылка переезжает вместе с журналом дошедшего
  function heal() {
    let t = get();
    for (const m of t.members) { const d = deviceOf(t, m); if (d && d.moved && !t.members.some((x) => x.ref === d.moved)) { t = rebind(t, m.ref, d.moved); log('team', 'участник переехал на новый адрес (по отпечатку), журнал дошедшего сохранён'); } }
    if (t !== get()) put(t);
  }

  async function wifiOk() {
    if (!Capacitor.isNativePlatform()) return true;
    try { const { netInfo } = await import('./netinfo.js'); const n = await netInfo(); return n.wifi !== false; } catch { return true; }
  }

  // Отправить одному участнику. opts.way — способ запуска для журнала: 'кнопка' | 'авто' | 'появился'; onStep(строка)
  // → { ok, sent: {songs,sets,plan,files}, nothing, reason }; не бросает
  async function sendTo(ref, { way = 'кнопка', onStep = () => {} } = {}) {
    const t0 = now(), m = memberOf(get(), ref);
    if (!m) { log('team', 'отправка участнику: нет такого участника (' + way + ')', 'w'); return { ok: false, reason: 'gone' }; }
    const d = deviceOf(get(), m);
    if (!d) { log('team', 'отправка участнику: устройство забыто, запись пропала (' + way + ')', 'w'); return { ok: false, reason: 'gone' }; }
    const role = roleOf(d.e), where = hostOf(d.e.addr);
    if (m.role !== 'member') return { ok: true, nothing: true, reason: 'passive' };
    if (!canSend(role)) { log('team', 'отправка участнику не нужна: у устройства роль «' + role + '» не принимает файлы (' + where + ', ' + way + ')', 'w'); return { ok: false, reason: 'role' }; }
    const dev = d.kind === 'pc' ? undefined : d.e.addr;
    try {
      // «Все вместе» — только с «Моим устройством»: полная синхронизация теми же средствами (sync.js), не пакетами
      if (effectiveDir(get().share, role) === 'all') {
        const r = await full(app, (x) => onStep(x), undefined, dev ? { dev } : {});
        log('team', 'полная синхронизация своего устройства: песен +' + (r && r.songs || 0) + ', занятий +' + (r && r.sessions || 0) + ' (' + where + ', ' + way + ', ' + (now() - t0) + ' мс)');
        return { ok: true, sent: { songs: r && r.songs || 0, sets: 0, plan: 0, files: 0 }, full: true };
      }
      const wifi = await wifiOk();
      let b = batch(ref);
      if (!wifi && b.files.length) { // большие файлы — только по Wi-Fi: пакеты без них, файлы подождут
        log('team', 'файлы отложены: нет Wi-Fi (' + b.files.length + ' шт., ' + where + ')', 'w');
        b = { ...b, files: [] };
      }
      const pkgs = packagesOf(b, app.store.state).map((p) => (wifi ? p : { ...p, files: [], stamps: { ...p.stamps, files: {} } }));
      if (!pkgs.length) { put(markDelivered(get(), ref, { stamps: { songs: {}, sets: {}, plan: {}, files: {} } }, now())); log('team', 'отправка участнику: нечего отправлять (' + where + ', ' + way + ')'); return { ok: true, nothing: true, sent: { songs: 0, sets: 0, plan: 0, files: 0 } }; }
      const seen = { songs: new Set(), sets: new Set(), plan: new Set(), files: new Set() }, steps = [];
      let bytes = 0;
      for (let i = 0; i < pkgs.length; i++) {
        const p = pkgs[i], t1 = now();
        onStep({ i, n: pkgs.length });
        const u8 = await pack({ songs: p.songs, files: p.files, set: p.set, plan: p.plan, title: p.set ? p.set.title || '' : '' });
        const rec = { id: p.id, name: shareName(p.set ? p.set.title || 'setlist' : 'songs'), kind: 'share', type: 'application/octet-stream', size: u8.length, blob: new Blob([u8]), team: true };
        const t2 = now();
        const r = await send(app, rec, () => {}, H, { dev });
        bytes += u8.length;
        steps.push(p.kind + ': сборка ' + (t2 - t1) + ' мс, отправка ' + (now() - t2) + ' мс, ' + Math.round(u8.length / 1024) + ' КБ' + (r && r.have ? ', уже было' : ''));
        put(markDelivered(get(), ref, p, now())); // метки пишутся сразу: вылет посреди отправки ничего не повторит и не потеряет
        for (const k of Object.keys(seen)) Object.keys(p.stamps[k]).forEach((id) => seen[k].add(id));
      }
      const sent = { songs: seen.songs.size, sets: seen.sets.size, plan: seen.plan.size, files: seen.files.size };
      log('team', 'отправка участнику: ok, ' + way + ', ' + where + ', пакетов ' + pkgs.length + ', песен ' + sent.songs + ', сет-листов ' + sent.sets + ', расписание ' + sent.plan + ', файлов ' + sent.files + ', ' + Math.round(bytes / 1024) + ' КБ, сеть ' + (wifi ? 'wifi' : 'не wifi') + ', шаги: ' + steps.join('; ') + ', итого ' + (now() - t0) + ' мс');
      return { ok: true, sent };
    } catch (e) {
      const reason = (e && e.reason) || 'unreachable';
      put(markFailed(get(), ref, reason, now()));
      log('team', 'отправка участнику не вышла: код ' + reason + (e && e.status ? ' (HTTP ' + e.status + ')' : '') + ', ' + where + ', ' + way + ', ' + (now() - t0) + ' мс; в очереди, повторится при появлении участника', 'w');
      return { ok: false, reason };
    }
  }

  // Один сет-лист одному участнику по просьбе его устройства (сцена группы, band.js): участнику не хватает сет-листа или песен.
  // Роль в команде не важна (смотрящему сет-лист нужен так же), роль устройства — та же проверка canSend. id пакета — с меткой
  // времени: участник мог удалить уже принятый сет-лист, и прежний id он бы пропустил. → { ok, reason }; не бросает
  let setSeq = 0;
  async function sendSet(ref, evId, { way = 'сцена группы' } = {}) {
    const t0 = now(), m = memberOf(get(), ref), d = m && deviceOf(get(), m);
    if (!d) { log('team', 'сет-лист участнику: устройство не найдено (' + way + ')', 'w'); return { ok: false, reason: 'gone' }; }
    const role = roleOf(d.e), where = hostOf(d.e.addr);
    if (!canSend(role)) { log('team', 'сет-лист участнику не ушёл: у устройства роль «' + role + '» не принимает файлы (' + where + ', ' + way + ')', 'w'); return { ok: false, reason: 'role' }; }
    const ev = (app.store.state.events || []).find((e) => e.id === evId && !e.deleted);
    if (!ev) { log('team', 'сет-лист участнику: события нет (' + way + ')', 'w'); return { ok: false, reason: 'noset' }; }
    try {
      const [p] = packagesOf(setBatch(app.store.state, ev), app.store.state);
      const u8 = await pack({ songs: p.songs, files: [], set: p.set, plan: [], title: ev.title || '' });
      const id = p.id + '-' + now().toString(36) + '.' + (++setSeq).toString(36); // новый id: приёмник не пропустит как повтор (teamSeen)
      await send(app, { id, name: shareName(ev.title || 'setlist'), kind: 'share', type: 'application/octet-stream', size: u8.length, blob: new Blob([u8]), team: true }, () => {}, H, { dev: d.kind === 'pc' ? undefined : d.e.addr });
      put(markDelivered(get(), ref, p, now()));
      log('team', 'сет-лист участнику: ok, ' + way + ', ' + where + ', песен ' + p.songs.length + ', ' + Math.round(u8.length / 1024) + ' КБ, ' + (now() - t0) + ' мс');
      return { ok: true };
    } catch (e) {
      const reason = (e && e.reason) || 'unreachable';
      log('team', 'сет-лист участнику не ушёл: код ' + reason + (e && e.status ? ' (HTTP ' + e.status + ')' : '') + ', ' + where + ', ' + way + ', ' + (now() - t0) + ' мс', 'w');
      return { ok: false, reason };
    }
  }

  // Всем участникам-получателям: по очереди, сбой одного не останавливает остальных. onEach(ref, итог)
  async function sendAll({ way = 'кнопка', onEach = () => {} } = {}) {
    if (busy) return { busy: true, results: [] };
    busy = true; emit();
    const results = [];
    try {
      heal();
      for (const m of get().members.filter((x) => x.role === 'member')) {
        const r = await sendTo(m.ref, { way });
        results.push({ ref: m.ref, ...r }); onEach(m.ref, r);
      }
      log('team', 'отправка команде (' + way + '): участников ' + results.length + ', дошло ' + results.filter((r) => r.ok).length + ', не дошло ' + results.filter((r) => !r.ok).length);
    } finally { busy = false; emit(); }
    return { results };
  }

  // Быстрая проверка связи участника (только /hello своего устройства)
  async function probe(m) {
    const d = deviceOf(get(), m);
    if (!d) return false;
    try { const h = await H('GET', d.e.addr + '/melete/v1/hello', { timeout: 2500, connect: 2500 }); return !!h && h.app === 'melete'; } catch { return false; }
  }

  // Раз в минуту: «Сразу» — если что-то изменилось и участник в сети; «При запуске» — при запуске и когда участник появился в сети.
  // «Только вручную» — не делает ничего. Звучит или идёт занятие — ждём тишины.
  async function tick() {
    const t = get();
    if (busy || !teamAvail() || t.share.when === 'manual') return;
    if (app.syncCli && app.syncCli.quiet && !app.syncCli.quiet()) return;
    const firstRun = first; first = false;
    for (const m of t.members.filter((x) => x.role === 'member')) {
      const d = deviceOf(t, m);
      if (!d || !canSend(roleOf(d.e))) continue;
      const need = waitingOf(batch(m.ref)) > 0 || batch(m.ref).files.length > 0;
      if (!need && !(t.queue[m.ref])) { online.delete(m.ref); continue; }
      const was = online.get(m.ref), ok = await probe(m);
      online.set(m.ref, { ok, at: now() });
      if (!ok) continue;
      const appeared = !was || !was.ok;
      const due = t.share.when === 'now' ? retryDue(get().queue[m.ref], now()) || appeared : appeared || firstRun;
      if (due && need) await sendTo(m.ref, { way: appeared ? 'появился в сети' : 'авто' });
    }
  }

  // «Сейчас уйдёт» для окна настроек: у участника с самым большим объёмом (настройки у всех одни, журналы разные);
  // участников нет — всё, что выбрано (пустой журнал)
  function estimate() {
    const rec = get().members.filter((m) => m.role === 'member');
    if (!rec.length) return batchFor(get(), '', data());
    return rec.map((m) => batch(m.ref)).reduce((a, b) => (b.bytes > a.bytes || (b.bytes === a.bytes && waitingOf(b) > waitingOf(a)) ? b : a));
  }

  return {
    get, put, batch, estimate, sendTo, sendSet, sendAll, tick, deviceOf: (m) => deviceOf(get(), m), heal, subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn); },
    get busy() { return busy; },
    start() { if (!timer && teamAvail()) { timer = setInterval(() => tick().catch((e) => log('team', 'проверка команды: ' + ((e && e.message) || e), 'w')), TICK); setTimeout(() => tick().catch(() => {}), 25000); } },
    stop() { clearInterval(timer); timer = 0; },
  };
}
export { TEAM_ROLES };
