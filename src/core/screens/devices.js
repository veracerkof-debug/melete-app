// Экран «Устройства» (слово автора 28.11.2026: «интерфейс коннекта к разным устройствам очень неудобный и неинтуитивный»).
// Раньше страница связи была простынёй из шести блоков с вводом адреса и кода вручную, и человек не видел, с кем именно
// идёт синхронизация, по какому адресу и почему не работает. Теперь: список «Мои устройства» (карточка на каждое —
// статус, что включено, когда синхронизировано, две крупные кнопки), шторка устройства (переключатели, проверка связи,
// адрес, «Забыть»), мастер «Подключить устройство» в три шага и свёрнутые «Другие способы».
// Движок связи (sync.js, linkmode.js, mesh) не тронут: здесь только вид и те же вызовы (pair, syncNow, setLinkMode…).
import { Capacitor } from '@capacitor/core';
import { t } from '../../i18n/index.js';
import { sheet, snav, esc, toast, confirm, icons } from '../../ui/index.js';
import { log } from '../log.js';
import { isDesktop } from '../desktop.js';
import { DEV } from '../variants.js';
import { WEB, SHOWCASE } from '../platform.js';
import { pcOf, oldPc, oldRec, forgetOld, pair, syncNow, forgetPc, forgetDev, devsOf, setLinkMode, fpCheck, meshClient, http, refreshMyRole, sendBack, tidyLinks, newKey, PORT, renameDev, ownName, setOwnName } from '../sync.js';
import { kindOfDevice, liveState, rolePill, syncLine, direction, pendingCards, ipOf, PROBE_EVERY, PROBE_TIMEOUT, POLL_HOT } from '../devstate.js';
import { promptName } from '../../ui/presets.js';
import { modeOf } from '../linkmode.js';
import { ROLES, roleOf, roleToMode, PENDING } from '../roles.js';
import { inState, outState, isStale } from '../pairflow.js';
import { roleChooserSheet, offerSheet, respondOffer } from './rolesheets.js';
import { scanQR, parsePair, pairPayload, qrHTML } from './qrscan.js';
import { CHEV } from './common.js';
import { teamHTML, teamClick, shareSheet, ROLE_IC, summaryOf } from './team.js'; // команда (13.12.2026, только dev)
import { addMember, memberOf as teamMember } from '../team.js';
import { canSend } from '../roles.js';
import { nearHTML, nearAvail, nearSearch, nearReset, nearAt, pickHTML, pairAddr, fpHint } from './devfind.js'; // автопоиск: блок «Рядом»

/* ---------- чистая логика (без DOM, проверяется тестами) ---------- */

export const SOON = 2 * 3600 * 1000; // обмен был не позже — «на связи»
export const ERR_KEEP = 6 * 3600 * 1000; // ошибка свежее этого и новее последнего обмена — «не отвечает»
// Причины, после которых устройство считается «не отвечающим»; «занято», «прервано», «уже идёт» — не поломка
export const DOWN = ['unreachable', 'key', 'pin', 'off', 'tls', 'addr', 'repair'];

// Статус устройства по последнему обмену и последней ошибке — без опроса сети.
// → { id: 'ok' | 'old' | 'down' | 'new', reason }
export function statusOf({ last = 0, errAt = 0, errReason = '', now = Date.now(), stale = false } = {}) {
  if (stale) return { id: 'stale', reason: '' }; // пять неудач подряд и больше суток тишины: адрес мог смениться
  if (errAt && errAt > last && now - errAt < ERR_KEEP && DOWN.includes(errReason)) return { id: 'down', reason: errReason };
  if (!last) return { id: 'new', reason: '' };
  return { id: now - last <= SOON ? 'ok' : 'old', reason: '' };
}

// Сеть по адресу: частные диапазоны различаются, всё остальное (мобильный интернет) — 'ext'
const netKey = (ip) => {
  const m = /(\d+)\.(\d+)\.(\d+)\.(\d+)/.exec(String(ip || ''));
  if (!m) return null;
  const [a, b, c] = [+m[1], +m[2], +m[3]];
  if (a === 192 && b === 168) return '192.168.' + c;
  if (a === 172 && b >= 16 && b <= 31) return '172.' + b;
  if (a === 10) return '10';
  return 'ext';
};
// Одна ли сеть у двух адресов: true / false, а если не понять (нет адреса, обе «внешние») — null
export function sameNet(mine, other) {
  const a = netKey(mine), b = netKey(other);
  if (!a || !b || (a === 'ext' && b === 'ext')) return null;
  return a === b;
}

// Что можно подключить на этом устройстве: [{ id: 'pc' | 'phone', roles: ['show' | 'join'] }]
//   show — показать код здесь (это устройство принимает подключения), join — подключиться к другому (код и адрес с его экрана)
export function waysOf({ native = false, srv = false, mesh = false, meshCli = false } = {}) {
  const phone = [];
  if (srv || mesh) phone.push('show');
  if (mesh || meshCli) phone.push('join');
  const out = [];
  if (native) out.push({ id: 'pc', roles: ['join'] }); // телефон подключается к компьютеру; компьютер показывает код
  if (phone.length) out.push({ id: 'phone', roles: phone });
  return out;
}
const env = (app) => ({ native: Capacitor.isNativePlatform(), srv: !!(app.syncSrv && app.syncSrv.avail), mesh: !!(app.mesh && app.mesh.avail), meshCli: meshClient() });

// Ошибки, о которых человеку не говорят «не отвечает»
const errs = new Map(); // id → { at, reason }
const okAt = new Map(); // id → время явной проверки связи или синхронизации
const busy = new Set(), msgs = new Map(); // идёт синхронизация этого устройства, ход строкой
const probes = new Map(); // id → { at, ok, reason, ms } итог быстрой проверки /hello (экран открыт, раз в 15 с)
const noteErr = (id, reason) => { if (DOWN.includes(reason)) errs.set(id, { at: Date.now(), reason }); };
const noteOk = (id) => { errs.delete(id); okAt.set(id, Date.now()); };
const phoneName = (n) => !/(^|\s)(пк|pc|компьютер|windows|linux|desktop|computer)/i.test(String(n || ''));

// Карточки устройств: компьютер телефона, «Мои устройства», подключившиеся к этому устройству
export function devicesOf(app, now = Date.now()) {
  const list = [];
  const add = (c) => {
    const e = errs.get(c.id), cli = c.kind === 'pc' && app.syncCli && app.syncCli.last && !app.syncCli.last.ok ? app.syncCli.last : null;
    const best = e && (!cli || e.at >= cli.at) ? e : cli ? { at: cli.at, reason: cli.reason } : { at: 0, reason: '' }; // свежее из: своя ошибка, ошибка фоновой синхронизации
    c.stale = c.out && isStale(c.entry, now);
    c.status = statusOf({ last: Math.max(c.last || 0, okAt.get(c.id) || 0), errAt: best.at, errReason: best.reason, now, stale: c.stale });
    if (c.out) c.ostate = outState(c.entry);
    c.mode = modeOf(c.entry);
    c.role = roleOf(c.entry); // у входящего — роль, выданная ему здесь; у исходящего — моя роль там
    if (c.entry && c.entry.alias) c.name = c.entry.alias; // своё название у себя
    c.devKind = kindOfDevice(c.name); c.phone = c.devKind !== 'pc';
    list.push(c);
  };
  const pc = pcOf();
  if (pc) add({ id: 'pc', kind: 'pc', out: true, phone: false, name: pc.name || 'PC', addr: pc.addr, fp: pc.fp || '', key: pc.key, last: pc.last || 0, entry: pc, canRcHere: !!(app.mesh && app.mesh.avail) });
  for (const d of devsOf()) add({ id: 'dev:' + d.addr, kind: 'dev', out: true, phone: d.phone !== false, name: d.name || d.addr, addr: d.addr, fp: d.fp || '', key: d.key, last: d.last || 0, entry: d, canRcHere: true });
  // Прежний компьютер (старое сопряжение без защиты): карточка «адрес устарел» вместо пустого списка
  const old = !pc ? oldRec() : null;
  if (old) { const c = { id: 'old', kind: 'old', out: false, phone: false, name: old.name || 'PC', addr: old.addr || '', fp: '', key: '', last: 0, entry: {}, canRcHere: false }; add(c); c.status = { id: 'stale', reason: '' }; c.stale = true; }
  for (const S of [app.syncSrv, app.mesh]) {
    if (!S || !S.avail) continue;
    for (const p of S.peers) {
      // одно физическое устройство — одна карточка: входящее, на которое мы подключились в ответ (или оно на нас), сливается с исходящим
      const o = list.find((c) => c.out && !c.peerKey && ((p.out && (p.out === 'pc' ? c.kind === 'pc' : c.addr === p.out)) || (p.ref && c.entry && c.entry.ref === p.ref)));
      if (o) { o.peerKey = p.key; o.peer = p; o.S = S; o.istate = inState(p); o.last = Math.max(o.last || 0, p.at || 0); continue; }
      add({ id: (S.mesh ? 'mesh:' : 'srv:') + p.key, kind: 'in', out: false, S, phone: phoneName(p.name), name: p.name || '—', addr: '', fp: '', key: p.key, last: p.at || 0, entry: p, canRcHere: false, istate: inState(p), peerKey: p.key, peer: p });
    }
  }
  for (const c of list) {
    c.canSync = c.out && c.mode.sync; c.canRc = c.out && c.mode.rc && c.canRcHere;
    c.canFiles = c.out && canSend(c.role) && !c.stale && DEV && !WEB && !SHOWCASE; // роль там принимает файлы (own, receive)
    if (c.peer && c.peer.alias && !c.entry.alias) { c.name = c.peer.alias; c.devKind = kindOfDevice(c.name); c.phone = c.devKind !== 'pc'; }
    const seenAt = c.peer ? c.peer.lastSeen || 0 : 0;
    c.syn = c.out && c.entry ? c.entry.syn || null : null;
    c.live = liveState({ status: c.status, probe: probes.get(c.id) || null, istate: c.istate || '', ostate: c.ostate || '', stale: c.stale, last: c.last, okAt: okAt.get(c.id) || 0, lastSeen: seenAt, addr: c.addr, direct: !!c.addr && canProbe(), now });
    c.pill = rolePill({ entry: c.entry, istate: c.istate || '', ostate: c.ostate || '', incoming: !c.out });
  }
  return list;
}

const canProbe = () => Capacitor.isNativePlatform() || isDesktop();

// Тексты ошибок связи — одинаково для компьютера и телефона
export const errText = (reason) => {
  const r = ['unreachable', 'code', 'addr', 'wait', 'off', 'tls', 'key', 'pin', 'repair', 'busy', 'mode', 'running', 'stopped', 'nopc', 'port'].includes(reason) ? reason : 'unreachable';
  return t('dv.err.' + r);
};
const stepText = (x) => (x.stage === 'data' ? t('sy.step.data') : t('sy.step.' + x.stage, { n: (x.done || 0) + 1, total: x.total || 0, name: x.name || '' }));
const ago = (ts) => { if (!ts) return t('sy.never'); const m = Math.round((Date.now() - ts) / 60000); return m < 1 ? t('sy.just') : m < 60 ? t('sy.min', { n: m }) : new Date(ts).toLocaleString(); };

/* ---------- сеть (src/core/netinfo.js пишет другая работа; нет файла — плашки нет, всё как раньше) ---------- */

const NET = import.meta.glob('../netinfo.js'); // пустой, пока файла нет
let net = null, netAt = 0;
export async function refreshNet() {
  const load = NET['../netinfo.js'];
  if (!load) return null;
  try { const m = await load(); const r = await m.netInfo(); net = r && typeof r === 'object' ? r : null; } catch { net = null; }
  netAt = Date.now();
  return net;
}
export const netState = () => net;
export const __setNet = (v) => { net = v; }; // для тестов

/* ---------- вид ---------- */

const IC = {
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.4"/><path d="M10.5 18.5h3"/></svg>',
  pc: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12" rx="1.8"/><path d="M8 20h8M12 16.5V20"/></svg>',
  tablet: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="2.5" width="16" height="19" rx="2.2"/><path d="M10.5 18.5h3"/></svg>',
  wifi: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.6 16a5 5 0 0 1 6.8 0"/><circle cx="12" cy="19.4" r="1" fill="currentColor"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};
const psw = (key, on, label) => '<label class="sw"><input type="checkbox" data-psw="' + key + '"' + (on ? ' checked' : '') + ' aria-label="' + esc(label) + '"><i></i></label>';
const netBar = () => (net && net.wifi === false ? '<div class="dvnet" role="status">' + IC.wifi + '<span>' + esc(t('dv.nowifi')) + '</span></div>' : '');
// Подпись под устройством: роль (если не «моё») или что включено
const lineOf = (d) => (d.role !== 'own' ? t('role.' + d.role) : onLine(d.mode)) + (d.peer && d.peer.role && d.kind !== 'in' ? ' · ' + t('dv.theirs', { role: t('role.' + d.peer.role) }) : '');
const onLine = (m) => [m.sync ? t('dv.on.sync') : '', m.rc ? t('dv.on.rc') : ''].filter(Boolean).join(' · ');
const btn = (act, label, id) => '<button class="link b" data-dv="' + act + '"' + (id ? ' data-id="' + esc(id) + '"' : '') + '>' + esc(label) + '</button>';
// Подсказка карточки с кнопками: «адрес устарел», «ответного канала нет». Права и предложения — не здесь, а в плашках вверху
// экрана (pendingHTML). → { text, btns } | null
function noteOf(d) {
  const id = d.id;
  if (d.stale) return { text: t('dv.h.stale'), btns: (d.kind === 'old' ? btn('oldadd', t('dv.refind')) : btn('sync', t('dv.refind'), id)) + btn('forgetq', t('sy.forget'), id) };
  if (d.kind === 'in' && d.peer && !['decide', 'offered', 'change'].includes(d.istate) && waysOf(env(lastApp || { })).some((w) => w.roles.includes('join'))) return { text: t('dv.in.noBack'), btns: btn('add', t('dv.in.backBtn')) };
  return null;
}
let lastApp = null;
const hintOf = (d) => {
  if (d.live.id !== 'error' || d.stale) return '';
  const r = d.live.why;
  return t('dv.h.' + (['unreachable', 'key', 'pin', 'repair', 'off', 'tls', 'addr'].includes(r) ? r : 'unreachable'));
};

// «5 мин назад», «2 ч назад», «3 дн назад»; нет времени — ''
export const agoWords = (ts, now = Date.now()) => {
  if (!ts) return '';
  const m = Math.max(0, Math.round((now - ts) / 60000));
  return m < 1 ? t('sy.just') : m < 60 ? t('sy.min', { n: m }) : m < 1440 ? t('dv.ago.h', { n: Math.round(m / 60) }) : t('dv.ago.d', { n: Math.round(m / 1440) });
};
const iconOf = (d) => (d.devKind === 'pc' ? IC.pc : d.devKind === 'tablet' ? IC.tablet : IC.phone);
// Одна строка состояния: слова к цветной точке
export function liveText(d, now = Date.now()) {
  const L = d.live;
  // Сам IP не показываем: он ничего не говорит человеку и не нужен на экране (см. DECISIONS «Адреса не на экране»)
  if (L.id === 'online') return L.ip ? t('dv.s.onNet', { net: ipOf(d.addr) && /^(10\.|192\.168\.|172\.)/.test(L.ip) ? t('dv.s.wifi') : t('dv.s.net') }) : t('dv.s.on');
  if (L.id === 'waiting') return t('dv.s.wait');
  if (L.id === 'error') return L.why === 'stale' ? t('dv.s.stale') : t('dv.s.err');
  if (L.why === 'check') return t('dv.s.check');
  return L.at ? t('dv.s.offAt', { when: agoWords(L.at, now) }) : t('dv.s.off');
}
// Строка про синхронизацию: «Синхронизировано 3 мин назад (песен 116, занятий 197)» / «Ещё не синхронизировалось»
export function syncText(d, now = Date.now()) {
  const x = syncLine({ syn: d.syn, last: d.last, out: d.out });
  if (x.kind === 'none') return d.last ? t('dv.seen', { when: ago(d.last) }) : '';
  if (x.kind === 'never') return t('dv.syn.never');
  const when = agoWords(x.at, now);
  return x.songs >= 0 ? t('dv.syn.doneN', { when, songs: x.songs, sessions: x.sessions }) : t('dv.syn.done', { when });
}

// Плашки вверху экрана: что ждёт решения у этого человека и у другого устройства. Видны всегда, пока решения нет
function pendingHTML(list) {
  const by = new Map(list.map((d) => [d.id, d]));
  const rows = pendingCards(list).map((c) => {
    const d = by.get(c.id);
    if (!d) return '';
    const id = esc(d.id), nm = d.name;
    const head = (txt, sub) => '<span class="dvic">' + iconOf(d) + '</span><span class="dvtx"><b>' + esc(txt) + '</b>' + (sub ? '<span class="dvsub">' + esc(sub) + '</span>' : '') + '</span>';
    const bt = (act, label, main) => '<button class="dvbtn' + (main ? ' main' : '') + '" data-dv="' + act + '" data-id="' + id + '">' + esc(label) + '</button>';
    if (c.kind === 'decide') return '<div class="dvban" data-k="decide" role="status">' + head(t('dv.b.decide', { name: nm })) + '<div class="dvact">' + bt('decide', t('dv.in.decideBtn'), true) + '</div></div>';
    if (c.kind === 'answer') return '<div class="dvban" data-k="answer" role="status">' + head(t('dv.b.offer', { name: nm, role: t('role.' + d.entry.myOffer) }), t('role.' + d.entry.myOffer + '.sub')) + '<div class="dvact">' + bt('accept', t('rp.accept'), true) + bt('refuse', t('rp.refuse')) + '</div></div>';
    if (c.kind === 'waiting') return '<div class="dvban" data-k="waiting" role="status">' + head(t('dv.b.waiting', { name: nm })) + '<p class="dvwait"><i class="dvdot" aria-hidden="true"></i>' + esc(t('dv.b.waitingSub')) + '</p></div>';
    return '<div class="dvban" data-k="offered" role="status">' + head(t('dv.b.offered', { name: nm, role: t('role.' + d.peer.offer) }), t('dv.b.offeredSub')) + '<div class="dvact">' + bt('decide', t('dv.b.change')) + '</div></div>';
  }).join('');
  return rows ? '<div class="dvbans">' + rows + '</div>' : '';
}

function cardHTML(d) {
  const isBusy = busy.has(d.id), id = esc(d.id), nt = noteOf(d), h = nt ? '' : hintOf(d), txt = liveText(d), syn = syncText(d);
  const re = d.live.id === 'error' && d.out && ['key', 'pin', 'repair', 'tls'].includes(d.live.why) ? '<button class="link b" data-dv="add">' + esc(t('dv.reconnect')) + '</button>'
    : d.live.id === 'error' && d.out && d.kind === 'pc' ? '<button class="link b" data-dv="sync" data-id="' + id + '">' + esc(t('dv.refind')) + '</button>'
    : d.live.id === 'error' && d.out ? '<button class="link b" data-dv="add">' + esc(t('dv.reconnect')) + '</button>' : '';
  return '<div class="dvcard" data-st="' + d.live.id + '" data-dot="' + d.live.dot + '" data-id="' + id + '">' +
    '<button class="dvhead" data-dv="open" data-id="' + id + '" aria-label="' + esc(d.name + ', ' + txt + (d.live.id === 'waiting' ? '' : ', ' + t('role.' + d.pill.id))) + '">' +
      '<span class="dvic lg" data-kind="' + d.devKind + '">' + iconOf(d) + '</span>' +
      '<span class="dvtx"><b class="dvname">' + esc(d.name) + '</b><span class="dvst"><i class="dvdot" aria-hidden="true"></i>' + esc(txt) + '</span>' +
      '<span class="dvpill" data-tone="' + d.pill.tone + '">' + esc(t('role.' + d.pill.id)) + '</span>' + (syn ? '<span class="dvsub">' + esc(syn) + '</span>' : '') + '</span>' + CHEV + '</button>' +
    (nt ? '<div class="dvhint" role="status"><span>' + esc(nt.text) + '</span>' + nt.btns + '</div>' : '') +
    (h ? '<div class="dvhint" role="status"><span>' + esc(h) + '</span>' + re + '</div>' : '') +
    (d.canSync || d.canRc || d.canFiles ? '<div class="dvact">' +
      (d.canSync ? '<button class="dvbtn main" data-dv="sync" data-id="' + id + '"' + (isBusy ? ' disabled' : '') + '>' + esc(t(isBusy ? 'sy.busy' : 'sy.now')) + '</button>' : '') +
      (d.canRc ? '<button class="dvbtn" data-dv="rc" data-id="' + id + '">' + esc(t('dv.btn.rc')) + '</button>' : '') +
      (d.canFiles ? '<button class="dvbtn' + (d.canSync ? '' : ' main') + '" data-dv="files" data-id="' + id + '">' + esc(t('xf.files')) + '</button>' : '') + '</div>' : '') +
    (isBusy && msgs.get(d.id) ? '<p class="dvprog" role="status">' + esc(msgs.get(d.id)) + '</p>' : '') +
    '</div>';
}

// Развёрнутые «другие способы»
const open = new Set();
const stripHdr = (h) => String(h || '').replace(/^<div class="hdr">[\s\S]*?<\/div>/, '');
function otherHTML(app, ctx, list) {
  const S = ctx.sections || {}, rows = [];
  const row = (key, label, val, body) => {
    const o = open.has(key);
    rows.push('<button class="cell act dvrow" data-dv="grp" data-g="' + key + '" aria-expanded="' + o + '"><span class="grow">' + esc(label) + '</span>' + (val ? '<span class="val l2">' + esc(val) + '</span>' : '') + CHEV + '</button>' + (o ? '<div class="dvgbody">' + stripHdr(body()) + '</div>' : ''));
  };
  const hasSrv = !!((app.syncSrv && app.syncSrv.avail) || (app.mesh && app.mesh.avail));
  if (hasSrv || list.some((d) => d.out)) rows.push('<button class="cell act dvrow" data-act="ens"><span class="grow">' + esc(t('ens.open')) + '</span>' + CHEV + '</button>');
  if (DEV && app.output) rows.push('<button class="cell act dvrow" data-act="outsheet"><span class="grow">' + esc(t('out.setTitle')) + '</span>' + CHEV + '</button>');
  const G = app.guest;
  if (G && G.avail && S.guest) row('guest', t('gs.title'), t(G.status.on ? 'dv.on' : 'dv.off'), S.guest);
  const L = app.localSend;
  if (L && L.available && !WEB && S.localSend) row('ls', t('ls.title'), L.enabled() && L.state.on ? t('dv.on') : t('dv.off'), S.localSend);
  if (!WEB && S.pcWork) row('pcwork', t('auto.pcTitle'), '', S.pcWork);
  const B = app.deskBg;
  if (B && B.avail && S.deskBg) row('bg', t('bg.title'), app.store.state.settings.deskBg === true ? t('dv.on') : t('dv.off'), S.deskBg);
  return rows.length ? '<div class="hdr">' + esc(t('dv.other')) + '</div><div class="group dvother">' + rows.join('') + '</div>' : '';
}

// Блок «Это устройство» (внизу): название (своё, по умолчанию — модель), адрес, «Принимать подключения»
function selfHTML(app) {
  const S = app.syncSrv && app.syncSrv.avail ? app.syncSrv : app.mesh && app.mesh.avail ? app.mesh : null;
  const dflt = t(isDesktop() ? 'sy.pcName' : 'sy.phoneName'), name = ownName(S && S.state ? S.state.name : '') || dflt;
  const ip = (S && S.state && S.state.ips && S.state.ips[0]) || (net && net.ip) || '';
  let h = '<div class="hdr">' + esc(t('dv.self')) + '</div><div class="group dvself"><button class="cell act" data-dv="selfname"><span class="grow">' + esc(t('dv.selfName')) + '</span><span class="val l2" data-selfname>' + esc(name) + '</span>' + CHEV + '</button>' +
    '<div class="cell"><span class="grow">' + esc(t('dv.netRow')) + '</span><span class="val l2">' + esc(ip ? (/^(10\.|192\.168\.|172\.)/.test(ip) ? t('dv.s.wifi') : t('dv.s.net')) : t('dv.noIp')) + '</span></div>';
  if (S) {
    const st = S.state, key = S.mesh ? 'meshOn' : 'syncSrv';
    h += '<div class="cell"><span class="grow">' + esc(t('dv.accept')) + '</span>' + (st.on ? '<button class="link b" data-dv="code">' + esc(t('dv.showCode')) + '</button>' : '') + psw(key, st.on, t('dv.accept')) + '</div>';
  }
  h += '</div>' + (S && S.state.err === 'port' && !S.state.on ? '<p class="dvnote danger">' + esc(t('sy.err.port2')) + '</p>' : '');
  return h;
}

// Команда (13.12.2026): вкладки «Команда» и «Мои» — только в dev и не в вебе, когда запущена доставка (app.team). Иначе страница прежняя
const teamOn = (app) => DEV && !WEB && !!app.team;
let tab = '';
const tabOf = (app) => (!teamOn(app) ? 'mine' : tab || (app.team.get().members.length ? 'team' : 'mine'));
const tabsHTML = (app, list, cur) => '<div class="tmtabs" role="group">' + [['team', app.team.get().members.length], ['mine', list.length]].map(([k, n]) =>
  '<button data-dv="tab" data-tab="' + k + '" aria-pressed="' + (cur === k) + '"><span>' + esc(t('tm.tab.' + k)) + '</span><i>' + n + '</i></button>').join('') + '</div>';

// Вся страница. ctx.sections — старые блоки панели (гости, LocalSend, работа компьютера, фон), функции (строятся лениво)
export function devicesHTML(app, ctx = {}) {
  lastApp = app;
  const list = devicesOf(app), ways = waysOf(env(app));
  const cards = list.length ? '<div class="dvlist">' + list.map((d) => cardHTML(d)).join('') + '</div>'
    : '<div class="dvempty"><span class="dvic big">' + IC.phone + IC.pc + '</span><b>' + esc(t('dv.empty')) + '</b><span>' + esc(t(ways.length ? 'dv.emptySub' : 'dv.emptyNone')) + '</span></div>';
  const cur = tabOf(app);
  if (cur === 'team') return '<div class="dvpage"><div class="large">' + esc(t('page.link')) + '</div>' + netBar() + pendingHTML(list) + tabsHTML(app, list, cur) + teamHTML(app, list, { agoWords }) + '</div>';
  return '<div class="dvpage"><div class="large">' + esc(t('page.link')) + '</div>' + netBar() + pendingHTML(list) + (teamOn(app) ? tabsHTML(app, list, cur) : '') +
    '<div class="hdr">' + esc(t('dv.mine')) + '</div>' + (!pcOf() && oldPc() ? '<p class="dvhint solo" role="status">' + esc(t('sy.err.repair')) + '</p>' : '') + cards +
    (ways.length ? '<button class="dvadd" data-dv="add">' + IC.plus + '<span>' + esc(t('dv.add')) + '</span></button>' : '') +
    (nearAvail(ways.some((w) => w.roles.includes('join'))) ? nearHTML('data-dv') : '') +
    selfHTML(app) + otherHTML(app, ctx, list) + '</div>';
}

/* ---------- действия ---------- */

const find = (app, id) => devicesOf(app).find((x) => x.id === id);

// Синхронизация одного устройства: те же вызовы, что были на странице связи
function runSync(app, d, onStep) {
  if (d.kind === 'pc') return app.syncCli ? app.syncCli.run(onStep) : syncNow(app, onStep);
  return syncNow(app, onStep, undefined, { dev: d.addr });
}
async function syncCard(app, ctx, id, onMsg) {
  const d = find(app, id);
  if (!d || !d.canSync || busy.has(id)) return;
  busy.add(id); msgs.set(id, t('sy.step.data')); ctx.render(); if (onMsg) onMsg();
  try {
    const r = await runSync(app, d, (x) => { msgs.set(id, stepText(x)); ctx.render(); if (onMsg) onMsg(); });
    noteOk(id);
    toast(t('sy.done', { songs: r.songs, sessions: r.sessions, up: r.up, down: r.down }));
    if (ctx.onChange) ctx.onChange();
  } catch (e) {
    const reason = (e && e.reason) || 'unreachable';
    noteErr(id, reason);
    toast(errText(reason));
    // ключ не подошёл или отвечает не то устройство — запись забывается, подключить заново (как и раньше)
    if (reason === 'key' || reason === 'pin') { if (d.kind === 'pc') forgetPc(); else forgetDev(d.addr); errs.delete(id); }
  } finally { busy.delete(id); msgs.delete(id); ctx.render(); if (onMsg) onMsg(); }
}

async function forget(app, ctx, d) {
  const yes = await confirm(t('dv.forgetQ', { name: d.name }), t('dv.forgetText'), t('sy.forget'));
  if (!yes) return false;
  if (d.kind === 'pc') forgetPc(); else if (d.kind === 'dev') forgetDev(d.addr); else if (d.kind === 'old') forgetOld(); else d.S.forget(d.key);
  if (d.peerKey && d.kind !== 'in') d.S.forget(d.peerKey); // одно устройство — одна карточка: забывается и входящая часть
  errs.delete(d.id); okAt.delete(d.id);
  ctx.render();
  return true;
}

// Явная проверка связи: один лёгкий запрос /hello (ключ не уходит)
async function probe(d) {
  const t0 = performance.now();
  try {
    const h = await http('GET', d.addr + '/melete/v1/hello', { timeout: 5000, connect: 3000 });
    if (!h || h.app !== 'melete') throw Object.assign(new Error('not melete'), { reason: 'unreachable' });
    return { ok: true, ms: Math.round(performance.now() - t0) };
  } catch (e) { return { ok: false, reason: e && (e.reason === 'pin' || e.reason === 'tls') ? e.reason : e && e.reason === 'repair' ? 'repair' : 'unreachable' }; }
}

// «Отправить файлы» (обмен файлами, 14.12.2026, только dev): выбор файлов открывается сразу по касанию (иначе браузер его не
// покажет), отправка — screens/sendto.js по требованию: туда же «Куда» не нужно — устройство уже выбрано
function chooseFiles(app, to) {
  const inp = Object.assign(document.createElement('input'), { type: 'file', multiple: true, accept: '.melete,.pdf,.mid,.midi,.gp,.gpx,.gp3,.gp4,.gp5,.gp7,.mxl,.musicxml,.xml,.txt,.als,.rpp,.flp,audio/*,video/*' });
  inp.onchange = () => { const files = [...(inp.files || [])]; inp.value = ''; if (files.length) import('./sendto.js').then((m) => m.sendPicked(app, files, to)).catch((e) => log('xfer', 'отправка не открылась — ' + String(e && e.message || e).slice(0, 80), 'w')); };
  inp.click();
}

/* ---------- шторка устройства ---------- */

export function deviceSheet(app, ctx, id) {
  let res = null, probing = false, unsub = [];
  const modeRow = (k, on) => '<div class="cell sub"><span class="grow">' + esc(t('lm.' + k)) + '<span class="bksub">' + esc(t('lm.' + k + '.sub')) + '</span></span><label class="sw"><input type="checkbox" data-dvlm="' + k + '"' + (on ? ' checked' : '') + ' aria-label="' + esc(t('lm.' + k)) + '"><i></i></label></div>';
  const body = () => {
    const d = find(app, id);
    if (!d) { setTimeout(() => api && api.close(), 0); return snav(''); }
    const h = hintOf(d);
    let s = snav(d.name) + '<div class="dvsh"><span class="dvic big" data-kind="' + d.devKind + '">' + iconOf(d) + '</span><div class="dvtx"><span class="dvst" data-dot="' + d.live.dot + '"><i class="dvdot" aria-hidden="true"></i>' + esc(liveText(d)) + '</span><span class="dvpill" data-tone="' + d.pill.tone + '">' + esc(t('role.' + d.pill.id)) + '</span><span class="dvsub">' + esc(syncText(d) || lineOf(d)) + '</span></div></div>';
    const dir = direction({ out: d.out, hasPeer: !!(d.peer && d.kind !== 'in') });
    s += '<div class="group"><button class="cell act" data-dvs="rename"><span class="grow">' + esc(t('dv.rename')) + '</span><span class="val l2">' + esc(d.name) + '</span></button>' +
      '<div class="cell"><span class="grow">' + esc(t('dv.dir')) + '<span class="bksub">' + esc(t('dv.dir.' + dir + '.sub')) + '</span></span><span class="val l2">' + esc(t('dv.dir.' + dir)) + '</span></div></div>';
    if (h) s += '<p class="dvhint solo" role="status">' + esc(h) + '</p>';
    // роль: что разрешено ему здесь (меняется с этой стороны — предложением, действует после «Принять» там) и что разрешено
    // этому устройству там (выдаёт то устройство). У слитой карточки — обе строки
    const theirs = d.kind === 'in' ? d.role : d.peer ? roleOf(d.peer) : '';
    if (theirs) {
      s += '<div class="group"><div class="cell"><span class="grow">' + esc(t('role.herRow', { name: d.name })) + '<span class="bksub">' + esc(ROLES.includes(theirs) ? t('rp.host.' + theirs, { name: d.name }) : t('role.' + theirs + '.sub')) + '</span></span><span class="val l2" data-dvrole-now="' + theirs + '">' + esc(t('role.' + theirs)) + '</span></div>' +
        (d.peer && d.peer.offer ? '<p class="dvhint solo" role="status">' + esc(t('dv.in.offered', { role: t('role.' + d.peer.offer) })) + '</p>' : '') +
        ROLES.filter((r) => r !== theirs).map((r) => '<button class="cell act" data-dvrole="' + r + '">' + esc(t('role.makeFor.' + r, { name: d.name })) + '</button>').join('') + '</div>';
    }
    if (d.out) s += '<div class="group"><div class="cell"><span class="grow">' + esc(t('role.myRow', { name: d.name })) + '<span class="bksub">' + esc(ROLES.includes(d.role) ? t('rp.me.' + d.role, { name: d.name }) : t('role.' + d.role + '.sub')) + '</span></span><span class="val l2" data-dvrole-now="' + d.role + '">' + esc(t('role.' + d.role)) + '</span></div></div>';
    if (d.kind !== 'in' && d.role !== 'own') s += '<p class="dvhint solo" role="status">' + esc(t('role.mineHint2', { name: d.name })) + '</p>';
    const rm = roleToMode(d.role), rows = (rm.sync ? modeRow('sync', d.mode.sync) : '') + (rm.rc ? modeRow('rc', d.mode.rc) : '');
    if (rows) s += '<div class="group">' + rows + '</div>';
    if (d.out) {
      s += '<div class="group"><button class="cell act" data-dvs="check"' + (probing ? ' disabled' : '') + '>' + esc(t(probing ? 'dv.checking' : 'dv.check')) + '</button>' +
        (res ? '<div class="cell"><span class="grow">' + esc(t(res.ok ? 'dv.check.ok' : 'dv.check.fail', { ms: res.ms || 0 })) + '</span>' + (res.ok ? '' : '') + '</div>' : '') +
        (res && !res.ok ? '<p class="dvhint solo" role="status">' + esc(errText(res.reason)) + '</p>' : '') +
        (d.canRcHere ? '<button class="cell act" data-dvs="detail">' + esc(t('dv.detail')) + '</button>' : '') +
        (d.kind === 'pc' ? '<button class="cell act" data-dvs="refind"' + (busy.has(d.id) ? ' disabled' : '') + '>' + esc(t('dv.refind')) + '</button>' : '<button class="cell act" data-dvs="reconnect">' + esc(t('dv.reconnect')) + '</button>') +
        (d.fp ? '<div class="cell"><span class="grow">' + esc(t('sy.check')) + '</span><span class="val l2 num">' + esc(fpCheck(d.fp)) + '</span></div>' : '') + '</div>';
    }
    if (d.canFiles) s += '<div class="group"><button class="cell act" data-dvs="files">' + esc(t('xf.files')) + '</button></div>';
    s += '<div class="group"><button class="cell act danger" data-dvs="forget">' + esc(t('dv.forget')) + '</button></div>';
    return s;
  };
  const api = sheet(body, (el) => {
    el.addEventListener('change', (e) => {
      const k = e.target.dataset && e.target.dataset.dvlm;
      if (!k) return;
      const d = find(app, id);
      if (!d) return;
      const patch = { [k]: e.target.checked };
      if (d.kind === 'in') d.S.setMode(d.key, patch); else setLinkMode(patch, d.kind === 'dev' ? d.addr : undefined);
      ctx.render(); api.update();
    });
    el.addEventListener('click', async (e) => {
      const rb = e.target.closest('[data-dvrole]');
      if (rb) { const d = find(app, id); if (d && d.peerKey && ROLES.includes(rb.dataset.dvrole)) { const r = d.S.offerRole(d.peerKey, rb.dataset.dvrole); if (r === 'offered') toast(t('rp.sent', { role: t('role.' + rb.dataset.dvrole) })); ctx.render(); api.update(); } return; }
      const b = e.target.closest('[data-dvs]');
      if (!b) return;
      const d = find(app, id), a = b.dataset.dvs;
      if (!d) return;
      if (a === 'check' && !probing) {
        probing = true; res = null; api.update();
        res = await probe(d);
        if (res.ok && d.out) await refreshMyRole(d.kind === 'dev' ? d.addr : undefined); // роль могли сменить на том устройстве
        probing = false;
        if (res.ok) noteOk(d.id); else noteErr(d.id, res.reason);
        ctx.render(); api.update();
      } else if (a === 'rename') {
        promptName(t('dv.rename'), d.name, (v) => {
          if (d.out) renameDev(d.kind === 'pc' ? 'pc' : d.addr, v);
          if (d.peerKey && d.S && d.S.rename) d.S.rename(d.peerKey, v);
          ctx.render(); try { api.update(); } catch { /* закрыта */ }
        });
      } else if (a === 'files') chooseFiles(app, d.kind === 'pc' ? 'pc' : d.addr);
      else if (a === 'detail') import('./linkcheck.js').then((m) => m.linkSheet(app, d.entry));
      else if (a === 'refind') { api.close(); syncCard(app, ctx, d.id); }
      else if (a === 'reconnect') { api.close(); wizard(app, ctx); }
      else if (a === 'forget') { if (await forget(app, ctx, d)) api.close(); }
    });
    for (const S of [app.syncCli, app.mesh, app.syncSrv]) if (S && S.subscribe) unsub.push(S.subscribe(() => { try { api.update(); } catch { /* шторка закрыта */ } }));
  }, { onClose: () => { unsub.forEach((f) => f()); unsub = []; } });
  return api;
}

/* ---------- «Подключить устройство»: один экран (слово автора 29.11.2026) ----------
   Раньше: «показать код» или «подключиться» — выбирать до подключения. Теперь на одном экране сразу и то и другое:
   список «Рядом» (выбрать найденное → ввести ЕГО код / навести камеру / адрес и код вручную) и «Код этого устройства»
   с QR (приём включён, пока экран открыт; закрыли — выключился, если до этого был выключен). После подключения
   устройство само просит подключиться в ответ (одно устройство — одна карточка), а права выбираются уже после:
   принимающая сторона предлагает, подключившийся принимает (rolesheets.js). */

export function wizard(app, ctx, { show = false, pick = null, addr = '', team = false } = {}) {
  const types = waysOf(env(app));
  if (!types.length) return null;
  const canJoin = types.some((x) => x.roles.includes('join'));
  const S = app.syncSrv && app.syncSrv.avail ? app.syncSrv : app.mesh && app.mesh.avail ? app.mesh : null;
  const wasOn = !!(S && S.state.on);
  const s = { step: 'connect', addr: addr || '', code: '', fp: '', busy: false, msg: '', res: null, known: [], pick: null, open: !!addr, ref: '', backFail: false, team: !!(team && teamOn(app)), trole: 'member', pend: false };
  const ttl = () => t(s.team ? 'tm.w.title' : 'dv.w.title');
  let unsub = [], poll = 0, done0 = false;
  const myName = () => t(isDesktop() ? 'sy.pcName' : 'sy.phoneName');
  const upd = () => { try { api.update(); } catch { /* закрыта */ } };
  async function startShow() {
    if (!S) return;
    s.known = S.peers.map((p) => p.key);
    if (!S.state.on) {
      s.busy = true; upd();
      try { await S.start(); } catch { s.msg = t('dv.err.port'); }
      s.busy = false;
    }
    upd();
  }
  const newPeer = () => (S ? S.peers.find((p) => !s.known.includes(p.key) && !(s.ref && p.ref === s.ref)) : null);
  const devOf = () => { if (!s.res) return null; return s.res.pc ? pcOf() : devsOf().find((x) => x.addr === s.res.addr) || null; };
  const stopPoll = () => { clearInterval(poll); poll = 0; };
  const declined = () => { stopPoll(); s.step = 'connect'; s.msg = t('dv.c.declined', { name: s.res ? s.res.name : '' }); s.res = null; ctx.render(); upd(); };
  // Ждём, пока на том устройстве выберут права и мы примем предложение (окно предложения открывает сторож rolesheets.js)
  function startPoll() {
    stopPoll();
    poll = setInterval(async () => {
      if (!s.res || s.res.incoming) { stopPoll(); return; }
      const r = await refreshMyRole(s.res.pc ? undefined : s.res.addr).catch(() => null);
      if (r === 'gone') { declined(); return; }
      const d = devOf();
      if (!d) { declined(); return; }
      if (roleOf(d) !== PENDING) { stopPoll(); s.pend = false; if (s.step === 'wait') s.step = 'done'; ctx.render(); upd(); return; }
      if (app.roleWatch) app.roleWatch.check();
    }, 2500);
  }
  async function doJoin(q, via) {
    if (s.busy) return;
    s.busy = true; s.msg = t('sy.pairing'); upd();
    s.ref = newKey().slice(0, 16);
    try {
      // отпечаток из QR / автопоиска не совпал — это не то устройство: ключ не сохраняется (pair)
      const d = await pair(q.addr, q.code, myName(), undefined, { ref: s.ref, fp: q.fp, via: via || (q.fp ? 'поиск рядом' : 'вручную'), mine: net ? (net.ip || 'без адреса') + (net.wifi ? ', Wi-Fi' : '') + (net.cellular ? ', мобильная сеть' : '') + (!net.wifi && !net.cellular ? ', тип сети неизвестен' : '') : 'сеть неизвестна' });
      s.res = { id: d.phone ? 'dev:' + d.addr : 'pc', name: d.name, phone: !!d.phone, addr: d.addr, pc: !d.phone };
      okAt.set(s.res.id, Date.now());
      ctx.render();
      // взаимность: просим подключиться в ответ (адрес, отпечаток и одноразовый код этого устройства — по закреплённому каналу)
      if (S && S.state.on) { s.msg = t('dv.c.backTry'); upd(); const r = await sendBack(d, S.state, s.ref, myName()); s.backFail = r === 'fail'; }
      s.msg = '';
      s.pend = roleOf(d) === PENDING;
      if (s.pend) { if (!s.team) s.step = 'wait'; startPoll(); if (app.roleWatch) app.roleWatch.check(); } else if (!s.team) s.step = 'done';
      if (s.team) s.step = 'trole'; // команда: роль в команде выбирается сразу, права на том устройстве — своим окном (как и раньше)
    } catch (e) { log('sync', 'подключение не вышло, на экране: «' + errText(e && e.reason) + '» (код ' + String((e && (e.reason || e.message)) || '?').slice(0, 60) + ')', 'w'); s.msg = errText(e && e.reason); }
    s.busy = false; upd();
  }
  async function scan() {
    const x = await scanQR((v) => !!parsePair(v));
    const q = x && parsePair(x);
    if (!q) return;
    s.addr = q.addr; s.code = q.code; s.fp = q.fp;
    await doJoin(q, 'QR');
  }
  const warnText = () => {
    const r = sameNet(net && net.ip, s.addr);
    return r === false ? t('dv.w.diffnet') : '';
  };
  // «Код этого устройства»: адрес, код, QR — приём включён, пока экран открыт
  function codeHTML() {
    const st = S ? S.state : null;
    if (!st) return '';
    if (!st.on) return '<p class="dvnote" role="status">' + esc(s.msg || t('dv.w.starting')) + '</p>';
    const ip = st.ips[0], port = !S.mesh ? '' : st.port && st.port !== PORT ? ':' + st.port : '';
    if (!ip) return '<p class="dvnote danger" role="status">' + esc(t('dv.w.noIp')) + '</p>';
    const payload = pairPayload(ip + port, st.code, st.fp || '');
    return '<div class="hdr">' + esc(t('dv.c.mycode')) + '</div><div class="cellcol sypair dvcode"><b class="num sybig" data-mycode>' + esc(st.code.slice(0, 3) + ' ' + st.code.slice(3)) + '</b>' +
      // Адрес — только по кнопке, для ручного ввода: обычно хватает «Рядом» и QR (в QR адрес есть)
      (s.showAddr ? '<span class="l2">' + esc(t('sy.addr')) + ' <b class="num">' + esc(ip) + '</b>' + (st.ips.length > 1 && !S.mesh ? ' · ' + esc(st.ips.slice(1).join(', ')) : '') + '</span>' : '<button class="link b" data-dvw="addr">' + esc(t('dv.c.showAddr')) + '</button>') +
      (st.fp ? '<span class="l2">' + esc(t('sy.check')) + ' <b class="num">' + esc(fpCheck(st.fp)) + '</b></span>' : '') +
      '<div class="syqr" data-qr="' + esc(payload) + '">' + qrHTML(payload) + '</div></div>' +
      '<p class="dvnote">' + esc(t('dv.c.mycodeHint')) + '</p><p class="dvwait" role="status"><i class="dvdot" aria-hidden="true"></i>' + esc(t('dv.c.onNote')) + '</p>';
  }
  function otherHTML2() {
    const wt = warnText();
    return '<button class="cell act dvrow" data-dvw="other" aria-expanded="' + s.open + '"><span class="grow">' + esc(t('dv.c.other')) + '</span>' + CHEV + '</button>' + (s.open ?
      (Capacitor.isNativePlatform() ? '<div class="group"><button class="cell act" data-dvw="scan"' + (s.busy ? ' disabled' : '') + '>' + esc(t('qr.scan')) + '</button></div><p class="dvnote">' + esc(t('dv.w.or')) + '</p>' : '<p class="dvnote">' + esc(t('dv.c.otherHint')) + '</p>') +
      '<div class="group"><label class="cell"><span>' + esc(t('sy.addr')) + '</span><input class="inp" data-dvin="addr" inputmode="decimal" placeholder="192.168.1.23" value="' + esc(s.addr) + '" aria-label="' + esc(t('sy.addr')) + '"></label>' +
      '<label class="cell"><span>' + esc(t('sy.code')) + '</span><input class="inp" data-dvin="code" inputmode="numeric" maxlength="7" placeholder="000 000" value="' + esc(s.code) + '" aria-label="' + esc(t('sy.code')) + '"></label>' +
      '<button class="cell act" data-dvw="join"' + (s.busy ? ' disabled' : '') + '>' + esc(t('dv.w.connect')) + '</button></div>' +
      '<p class="dvnote danger" data-dvwarn' + (wt ? '' : ' hidden') + '>' + esc(wt) + '</p>' : '');
  }
  // Команда: уже подключённые устройства, которых в команде ещё нет, — выбрать сразу (без нового кода)
  const cands = () => devicesOf(app).filter((c) => c.out && c.kind !== 'old' && !teamMember(app.team.get(), c.id));
  const candHTML = () => {
    const l = cands();
    return l.length ? '<div class="hdr">' + esc(t('dv.mine')) + '</div><div class="group">' + l.map((c) => '<button class="cell act dvrow" data-dvw="tpick" data-id="' + esc(c.id) + '"><span class="dvic">' + iconOf(c) + '</span><span class="grow">' + esc(c.name) + '</span>' + CHEV + '</button>').join('') + '</div>' : '';
  };
  const roleCard = (v, on) => '<button class="tmopt" data-dvw="trole" data-v="' + v + '" aria-pressed="' + on + '">' + ROLE_IC[v === 'member' ? 'own' : v === 'own' ? 'own' : v] + '<span class="dvtx"><b>' + esc(t('tm.w.' + v)) + '</b><span class="dvsub">' + esc(t('tm.w.' + v + '.sub')) + '</span></span></button>';
  function teamBody() {
    const r = s.res || {}, d = r.id ? find(app, r.id) : null;
    if (s.step === 'trole') {
      return snav(ttl(), { left: '<span></span>' }) + '<div class="tmw"><div class="tmq">' + esc(t('tm.w.q')) + '</div><p class="dvnote">' + esc(t('tm.w.sub', { name: r.name || '' })) + '</p>' +
        ['own', 'member', 'control', 'view'].map((v) => roleCard(v, s.trole === v)).join('') +
        (s.trole === 'member' ? '<p class="dvsub tmsum">' + esc(summaryOf(app, app.team.get().share)) + ' <button class="link b" data-dvw="tshare">' + esc(t('tm.share')) + '</button></p>' : '') +
        '<button class="dvadd" data-dvw="tconfirm">' + esc(t('tm.w.confirm')) + '</button></div>';
    }
    const role = d ? roleOf(d.entry) : PENDING, need = s.trole === 'member' && !canSend(role);
    return snav(ttl(), { left: '<span></span>' }) + '<div class="dvdone"><span class="dvic big ok">' + IC.ok + '</span><b>' + esc(t('tm.w.doneTitle', { name: r.name || '' })) + '</b>' +
      '<span class="dvsub">' + esc(s.trole === 'member' ? t('tm.w.doneMember', { what: summaryOf(app, app.team.get().share) }) : t(s.trole === 'control' ? 'tm.w.doneControl' : 'tm.w.doneView')) + '</span></div>' +
      (need ? '<p class="dvhint solo" role="status">' + esc(t('tm.needRole', { name: r.name || '' })) + '</p>' : '') + (s.pend ? '<p class="dvwait" role="status"><i class="dvdot" aria-hidden="true"></i>' + esc(t('dv.w.wait')) + '</p>' : '') +
      '<div class="group">' + (s.trole === 'member' && !need ? '<button class="cell act" data-dvw="tsend">' + esc(t('tm.w.send')) + '</button>' : '') +
      '<button class="cell act" data-dvw="tagain">' + esc(t('tm.w.again')) + '</button><button class="cell act" data-dvw="finish">' + esc(t('ui.done')) + '</button></div>';
  }
  const body = () => {
    const back0 = '<button class="ic sm plain" data-dvw="back" aria-label="' + esc(t('dv.w.back')) + '">' + icons.back + '</button>';
    if (s.step === 'connect' && s.pick) return snav(ttl(), { left: back0 }) + netBar() + pickHTML(s.pick, { code: s.code, busy: s.busy, msg: s.msg });
    if (s.step === 'connect') {
      return snav(ttl(), { left: '<span></span>' }) + netBar() + '<p class="dvnote">' + IC.ok + esc(t('dv.w.wifi')) + '</p>' +
        (s.team ? candHTML() : '') + codeHTML() + (canJoin && nearAvail(true) ? nearHTML('data-dvw') : '') + (canJoin ? otherHTML2() : '') +
        (s.msg && !(S && !S.state.on) ? '<p class="dvnote' + (s.busy ? '' : ' danger') + '" role="status">' + esc(s.msg) + '</p>' : '');
    }
    if (s.step === 'trole' || s.step === 'tdone') return teamBody();
    if (s.step === 'wait') {
      const r = s.res || {};
      return snav(ttl(), { left: '<span></span>' }) + '<div class="dvdone"><span class="dvic big">' + (r.phone ? IC.phone : IC.pc) + '</span><b>' + esc(t('dv.c.waitTitle', { name: r.name || '' })) + '</b>' +
        '<span class="dvsub">' + esc(t('dv.c.waitSub')) + '</span></div><p class="dvwait" role="status"><i class="dvdot" aria-hidden="true"></i>' + esc(t('dv.w.wait')) + '</p>' +
        (s.backFail ? '<p class="dvnote">' + esc(t('dv.c.backFail')) + '</p>' : '') +
        '<div class="group"><button class="cell act" data-dvw="finish">' + esc(t('ui.done')) + '</button></div>';
    }
    // done: подключено; первая синхронизация — сразу кнопкой (у «Моего устройства»), без отдельного поиска компьютера
    const r = s.res || {}, d = r.id ? find(app, r.id) : null, bz = r.id && busy.has(r.id);
    return snav(ttl(), { left: '<span></span>' }) + '<div class="dvdone"><span class="dvic big ok">' + IC.ok + '</span><b>' + esc(t('sy.paired', { name: r.name || '' })) + '</b>' +
      (r.incoming ? '<span class="dvsub">' + esc(t('dv.c.incoming', { name: r.name || '' })) + '</span>' : d ? '<span class="dvsub">' + esc(t('role.' + d.role)) + '</span>' : '') + '</div>' +
      '<div class="group">' + (d && d.canSync ? '<button class="cell act" data-dvw="sync"' + (bz ? ' disabled' : '') + '>' + esc(t(bz ? 'sy.busy' : 'sy.now')) + '</button>' : '') +
      '<button class="cell act" data-dvw="finish">' + esc(t('ui.done')) + '</button></div>' + (bz && msgs.get(r.id) ? '<p class="dvnote" role="status">' + esc(msgs.get(r.id)) + '</p>' : '');
  };
  function teamConfirm() {
    const r = s.res, d = r && r.id ? find(app, r.id) : null;
    if (!r) return;
    if (s.trole === 'own') { // «Моё устройство» в команду не входит: оно в «Мои» и синхронизируется полностью
      log('team', 'устройство выбрано как «Моё» при добавлении в команду (в команду не записано)');
      if (s.team && s.pend) { s.step = 'wait'; startPoll(); } else s.step = 'done';
      api.update(); return;
    }
    const T = app.team, next = addMember(T.get(), { ref: r.id, fp: (d && d.fp) || '', name: r.name || '', role: s.trole });
    if (next === T.get()) { log('team', 'участник не добавлен: команда заполнена или роль неизвестна', 'w'); toast(t('dv.err.unreachable')); return; }
    T.put(next);
    log('team', 'участник добавлен в команду: роль ' + s.trole + ', способ ' + (r.incoming ? 'входящее' : s.ref ? 'новое подключение' : 'из подключённых') + (d ? ', роль устройства ' + roleOf(d.entry) : ''));
    s.step = 'tdone'; ctx.render(); api.update();
  }
  const api = sheet(body, (el) => {
    el.addEventListener('input', (e) => {
      const k = e.target.dataset && e.target.dataset.dvin;
      if (!k) return;
      s[k] = e.target.value;
      const w = el.querySelector('[data-dvwarn]');
      if (w) { const x = warnText(); w.textContent = x; w.hidden = !x; } // без перерисовки: ввод не сбрасывается
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-dvw]');
      if (!b) return;
      const a = b.dataset.dvw;
      if (a === 'back') { if (s.pick) { s.pick = null; s.addr = ''; s.fp = ''; s.code = ''; s.msg = ''; api.update(); } else api.close(); }
      else if (a === 'other') { s.open = !s.open; api.update(); }
      else if (a === 'addr') { s.showAddr = true; api.update(); }
      else if (a === 'scan' && !s.busy) scan();
      else if (a === 'join' && !s.busy) doJoin({ addr: s.addr, code: s.code, fp: s.pick ? s.fp : '' });
      else if (a === 'nfind') nearSearch(app, upd);
      else if (a === 'npick') { const f = nearAt(b.dataset.i); if (f) { s.pick = f; s.addr = pairAddr(f); s.fp = fpHint(f); s.code = ''; s.msg = ''; api.update(); } }
      else if (a === 'unpick') { s.pick = null; s.addr = ''; s.fp = ''; s.code = ''; s.msg = ''; api.update(); }
      else if (a === 'sync' && s.res) syncCard(app, ctx, s.res.id, upd);
      else if (a === 'finish') api.close();
      else if (a === 'tpick') { const c = find(app, b.dataset.id); if (c) { s.res = { id: c.id, name: c.name, phone: c.phone, addr: c.addr, pc: c.kind === 'pc' }; s.pend = c.role === PENDING; s.trole = 'member'; s.step = 'trole'; api.update(); } }
      else if (a === 'trole') { s.trole = b.dataset.v; api.update(); }
      else if (a === 'tshare') shareSheet(app, ctx);
      else if (a === 'tconfirm') teamConfirm();
      else if (a === 'tsend' && s.res) { app.team.sendTo(s.res.id, { way: 'кнопка' }).then((r) => { toast(r.ok ? t(r.nothing ? 'tm.nothing' : 'tm.sent') : t(r.reason === 'role' ? 'tm.err.role' : 'tm.err.gone')); ctx.render(); }); }
      else if (a === 'tagain') { s.step = 'connect'; s.res = null; s.pick = null; s.addr = ''; s.fp = ''; s.code = ''; s.msg = ''; s.trole = 'member'; api.update(); }
    });
    // пока экран открыт — ждать нового подключившегося (кроме ответного подключения на наше собственное)
    if (S) unsub.push(S.subscribe(() => {
      if (s.step === 'connect' && !done0) { const p = newPeer(); if (p) { done0 = true; s.res = { id: '', name: p.name, phone: phoneName(p.name), incoming: true }; s.step = 'done'; ctx.render(); } }
      upd();
    }));
  }, { onClose: () => { unsub.forEach((f) => f()); unsub = []; stopPoll(); if (S) { S.setPairRole('own'); if (!wasOn && S.state.on) S.stop().catch(() => {}); } } });
  if (pick && canJoin) { s.pick = pick; s.addr = pairAddr(pick); s.fp = fpHint(pick); }
  if (canJoin && nearAvail(true) && !pick && !addr) nearSearch(app, upd);
  startShow();
  refreshNet().then(upd);
  return api;
}

/* ---------- связь со страницей настроек ---------- */

// Клик по странице. ctx: { render, onChange }. → true, если клик обработан здесь
export function devicesClick(app, target, ctx) {
  if (teamOn(app) && teamClick(app, target, ctx, () => wizard(app, ctx, { team: true }))) return true;
  const b = target.closest && target.closest('[data-dv]');
  if (!b) return false;
  const a = b.dataset.dv, id = b.dataset.id;
  if (a === 'tab') { tab = b.dataset.tab === 'team' ? 'team' : 'mine'; ctx.render(); }
  else if (a === 'add') wizard(app, ctx);
  else if (a === 'open') deviceSheet(app, ctx, id);
  else if (a === 'sync') syncCard(app, ctx, id);
  else if (a === 'rc') { const d = find(app, id); if (d) import('./remote.js').then((m) => m.remoteSheet(app, d.entry)); }
  else if (a === 'files') { const d = find(app, id); if (d && d.canFiles) chooseFiles(app, d.kind === 'pc' ? 'pc' : d.addr); }
  else if (a === 'code') wizardShow(app, ctx);
  else if (a === 'forgetq') { const d = find(app, id); if (d) forget(app, ctx, d); }
  else if (a === 'decide') { const d = find(app, id); if (d && d.S && d.peerKey) roleChooserSheet(app, d.S, d.peerKey, ctx); }
  else if (a === 'answer') { const d = find(app, id); if (d) offerSheet(app, { ...d.entry, kind: d.kind, isPc: d.kind === 'pc', name: d.name }, ctx); }
  else if (a === 'accept' || a === 'refuse') { const d = find(app, id); if (d && d.entry && d.entry.myOffer) respondOffer(app, { ...d.entry, kind: d.kind, isPc: d.kind === 'pc', name: d.name }, a === 'accept', ctx); }
  else if (a === 'selfname') {
    const S = app.syncSrv && app.syncSrv.avail ? app.syncSrv : app.mesh && app.mesh.avail ? app.mesh : null;
    promptName(t('dv.selfName'), ownName(S && S.state ? S.state.name : '') || t(isDesktop() ? 'sy.pcName' : 'sy.phoneName'), (v) => { setOwnName(v); ctx.render(); });
  }
  else if (a === 'oldadd') wizard(app, ctx, { addr: oldPc() })
  else if (a === 'nfind') nearSearch(app, ctx.render);
  else if (a === 'npick') { const f = nearAt(b.dataset.i); if (f) wizard(app, ctx, { pick: f }); }
  else if (a === 'grp') { const g = b.dataset.g; if (open.has(g)) open.delete(g); else open.add(g); ctx.render(); }
  else return false;
  return true;
}
// «Показать код» при включённом приёме: сразу шаг с кодом
function wizardShow(app, ctx) { wizard(app, ctx, { show: true }); }

let tick = 0, lastCtx = null, probeAt = 0, visBound = false;
// Быстрая проверка /hello: только известные сопряжённые адреса, таймаут 2 с, без перебора сети. Ключ не уходит
async function quick(d) {
  const t0 = performance.now();
  try {
    const h = await http('GET', d.addr + '/melete/v1/hello', { timeout: PROBE_TIMEOUT, connect: PROBE_TIMEOUT });
    if (!h || h.app !== 'melete') throw Object.assign(new Error('not melete'), { reason: 'unreachable' });
    return { at: Date.now(), ok: true, ms: Math.round(performance.now() - t0) };
  } catch (e) { return { at: Date.now(), ok: false, reason: e && ['pin', 'tls', 'repair'].includes(e.reason) ? e.reason : 'unreachable' }; }
}
export async function probeAll(app) {
  if (!canProbe()) return false; // в браузере устройств по сети нет (и CSP не пропустит)
  const list = devicesOf(app).filter((d) => d.out && d.addr && d.kind !== 'old' && !d.stale);
  const before = list.map((d) => (probes.get(d.id) || {}).ok).join();
  await Promise.all(list.map(async (d) => { probes.set(d.id, await quick(d)); }));
  probeAt = Date.now();
  return before !== list.map((d) => (probes.get(d.id) || {}).ok).join();
}
export const __probes = probes; // для тестов
const hotNow = (app) => devicesOf(app).some((d) => ['waiting', 'answer', 'change'].includes(d.ostate));
// После отрисовки страницы: роли и «в сети» спрашиваются сразу при открытии экрана и при возврате в приложение; пока экран
// открыт — предложение роли каждые 5 с (пока что-то ждёт решения) и проверка устройств раз в 15 с
export function devicesMount(app, ctx) {
  lastCtx = ctx;
  try { tidyLinks(); } catch { /* уборка не обязательна */ }
  if (app.syncCli && app.syncCli.pollRoles) app.syncCli.pollRoles(true).catch(() => {}); // роли могли смениться на другом устройстве
  if (Date.now() - probeAt > 3000) probeAll(app).then(() => { if (lastCtx && document.querySelector('.dvpage')) lastCtx.render(); }).catch(() => {});
  if (Date.now() - netAt > 8000) refreshNet().then((n) => { if (n !== null && lastCtx) lastCtx.render(); });
  if (!visBound && typeof document !== 'undefined') {
    visBound = true;
    document.addEventListener('visibilitychange', () => { if (!document.hidden && document.querySelector('.dvpage') && lastApp) { if (lastApp.syncCli && lastApp.syncCli.pollRoles) lastApp.syncCli.pollRoles(true).catch(() => {}); probeAll(lastApp).then(() => { if (lastCtx) lastCtx.render(); }).catch(() => {}); } });
  }
  if (!tick) {
    let n = 0;
    tick = setInterval(() => {
      if (!document.querySelector('.dvpage')) { clearInterval(tick); tick = 0; nearReset(); return; }
      n++;
      const hot = hotNow(app);
      if (hot && app.syncCli && app.syncCli.pollRoles) app.syncCli.pollRoles(true).catch(() => {}); // эмитит сам, если появилось предложение
      if (n % Math.round(PROBE_EVERY / POLL_HOT) === 0) { probeAll(app).catch(() => {}); refreshNet().finally(() => { if (lastCtx) lastCtx.render(); }); }
    }, POLL_HOT);
  }
}
