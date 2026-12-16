// Вкладка «Команда» экрана «Устройства» и окно «Что получает команда» (слово автора 13.12.2026; макет утверждён автором).
// Логика — team.js (чистая) и teamsync.js (доставка): здесь только вид и клики. Видно только в dev и не в вебе (teamsync.js: teamAvail).
// Классы — .tm* в styles/devices.css, цвета — токены темы. Ничего не уходит без нажатия или без явной настройки «Сразу / При запуске».
import { t } from '../../i18n/index.js';
import { sheet, snav, esc, toast, confirm } from '../../ui/index.js';
import { log } from '../log.js';
import { isDemo } from '../demo.js';
import { roleOf, canSend } from '../roles.js';
import { filesFor } from '../share.js';
import { catChoices, pickSongs, memberState, teamStatus, summaryLine, mbText, waitingOf, removeMember, memberOf, setLive } from '../team.js';

const IC = {
  team: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0112 0M16 5.5a3 3 0 010 5.5M18 14.5a6 6 0 013 5.5"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  lead: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  all: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h13M16 3l4 4-4 4M17 17H4M8 13l-4 4 4 4"/></svg>',
  own: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.4"/><path d="M10.5 18.5h3"/></svg>',
  control: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16M8 5v4M15 10v4M10 15v4"/></svg>',
  view: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
};
export const ROLE_IC = IC;
const chev = (open) => '<svg class="tmchev" viewBox="0 0 24 24" aria-hidden="true"' + (open ? ' data-open' : '') + '><path d="M6 9l6 6 6-6"/></svg>';

let openRef = '', send = { st: 0, ok: 0, n: 0 }, sendTimer = 0; // раскрытая строка; итог последней отправки командой (на несколько секунд)
export const teamName = (team) => team.name || t('tm.name');

/* ---------- данные для вида ---------- */

// Названия выбранных категорий (для сводки) — только существующие
export function catNames(app, share) {
  const all = catChoices(app.store.state, t('tm.s.noCat'), isDemo);
  return share.cats.map((id) => (all.find((c) => c.id === id) || {}).name).filter(Boolean);
}
export const summaryOf = (app, share) => summaryLine(share, catNames(app, share), t);

// Участники для списка: { m, card, d (устройство), st }. card — карточка устройства из devicesOf (там состояние связи)
export function rowsOf(app, list) {
  const T = app.team, team = T.get();
  return team.members.map((m) => {
    const dev = T.deviceOf(m), card = dev ? list.find((c) => c.id === (dev.kind === 'pc' ? 'pc' : 'dev:' + dev.e.addr)) : null;
    const can = !!dev && canSend(roleOf(dev.e)), waiting = m.role === 'member' && dev ? waitingOf(T.batch(m.ref)) : 0;
    const online = !!card && card.live && card.live.id === 'online';
    return { m, card, dev, can, waiting, online, st: memberState({ member: m, device: dev, online, canSend: can, waiting }), name: (card && card.entry && card.entry.alias) || m.name || (dev && dev.e.name) || '—' };
  });
}

function subOf(r, agoWords) {
  const L = (r.m.ref && r.dev) ? (r.lastAt || 0) : 0;
  switch (r.st.id) {
    case 'gone': return t('tm.sub.gone');
    case 'norole': return t('tm.sub.norole');
    case 'passive': return r.online ? t(r.m.role === 'control' ? 'tm.sub.control' : 'tm.sub.view') : t('tm.sub.offline');
    case 'offline': return r.waiting ? t('tm.sub.offlineWait', { n: r.waiting }) : t('tm.sub.offline');
    default: return r.waiting ? t('tm.sub.waitOnline', { n: r.waiting }) : L ? t('tm.sub.onlineAt', { when: agoWords(L) }) : t('tm.sub.online');
  }
}

/* ---------- вид вкладки ---------- */

// → html вкладки «Команда». H: { icon(card), agoWords }
export function teamHTML(app, list, H) {
  const T = app.team, team = T.get(), rows = rowsOf(app, list), states = rows.map((r) => r.st), top = teamStatus(states);
  rows.forEach((r) => { r.lastAt = (team.ledger[r.m.ref] || {}).at || 0; });
  const stText = send.st === 1 ? t('tm.st.sending') : send.st === 2 ? t(send.ok < send.n ? 'tm.st.later' : 'tm.st.done', { ok: send.ok, n: send.n }) : top.id === 'empty' ? t('tm.st.empty') : top.id === 'wait' ? t('tm.st.wait', { n: top.waiting }) : t('tm.st.ok');
  const stK = send.st ? 'send' : top.id;
  const chips = summaryOf(app, team.share).split(' · ').map((x) => '<span class="tmchip">' + esc(x) + '</span>').join('');
  const can = top.id !== 'empty' && !T.busy;
  let h = '<div class="tmcard"><div class="tmhead"><span class="tmlogo">' + IC.team + '</span><div class="dvtx"><b class="tmname">' + esc(teamName(team)) + '</b><span class="tmst" data-k="' + stK + '" role="status">' + esc(stText) + '</span></div></div>' +
    '<div class="tmchips">' + chips + '<button class="tmchip act" data-tm="share">' + esc(t('tm.share')) + '</button></div>' +
    '<button class="dvbtn main tmsend" data-tm="sendall"' + (can && send.st !== 1 ? '' : ' disabled') + '>' + IC.up + '<span>' + esc(send.st === 1 ? t('tm.sending') : send.st === 2 ? '✓ ' + t('tm.sent') : t('tm.sendAll')) + '</span></button>' +
    // «Вести сцену» (14.12.2026, bandsync.js): сцена этого устройства ведёт участников — та же песня, темп и тональность
    '<div class="tmswrow tmlive"><span class="dvtx"><b>' + esc(t('band.lead')) + '</b><span class="dvsub">' + esc(t('band.leadSub')) + '</span></span><label class="sw"><input type="checkbox" data-tm="live"' + (team.live ? ' checked' : '') + ' aria-label="' + esc(t('band.lead')) + '"><i></i></label></div></div>';
  if (!rows.length) {
    h += '<div class="dvempty"><span class="dvic big">' + IC.team + '</span><b>' + esc(t('tm.empty')) + '</b><span>' + esc(t('tm.emptySub')) + '</span></div>';
  } else {
    h += '<div class="tmlist">' + rows.map((r) => rowHTML(app, r, H)).join('') + '</div>';
  }
  return h + '<button class="dvadd" data-tm="add">' + IC.plus + '<span>' + esc(t('tm.add')) + '</span></button>';
}

function rowHTML(app, r, H) {
  const open = openRef === r.m.ref, ref = esc(r.m.ref), dot = r.st.id === 'online' || (r.st.id === 'passive' && r.online) ? 'on' : r.st.id === 'norole' || r.st.id === 'gone' ? 'warn' : 'off';
  const sub = subOf(r, H.agoWords), pend = r.waiting > 0 || r.st.id === 'norole' || r.st.id === 'gone';
  const gets = r.m.role === 'control' ? t('tm.getsControl') : r.m.role === 'view' ? t('tm.getsView') : summaryOf(app, app.team.get().share);
  const last = r.lastAt ? H.agoWords(r.lastAt) : t('tm.lastNever');
  const need = r.st.id === 'norole' ? '<p class="dvhint solo" role="status">' + esc(t('tm.needRole', { name: r.name })) + '</p>' : '';
  return '<div class="tmrow" data-ref="' + ref + '" data-st="' + r.st.id + '"><button class="tmrh" data-tm="toggle" data-ref="' + ref + '" aria-expanded="' + open + '" aria-label="' + esc(r.name + ', ' + t('tm.role.' + r.m.role) + ', ' + sub) + '">' +
    '<span class="dvic lg">' + (r.m.role === 'control' ? IC.control : r.m.role === 'view' ? IC.view : IC.own) + '<i class="tmdot" data-dot="' + dot + '" aria-hidden="true"></i></span>' +
    '<span class="dvtx"><span class="tmline"><b class="dvname">' + esc(r.name) + '</b><span class="tmrole">' + esc(t('tm.role.' + r.m.role)) + '</span></span><span class="tmsub" data-pend="' + pend + '">' + esc(sub) + '</span></span>' + chev(open) + '</button>' +
    (open ? '<div class="tmbody">' + need + '<p class="tmmeta"><b>' + esc(t('tm.gets')) + ':</b> ' + esc(gets) + '<br><b>' + esc(t('tm.last')) + ':</b> ' + esc(last) + '</p>' +
      '<div class="dvact">' + (r.m.role === 'member' ? '<button class="dvbtn main" data-tm="sendone" data-ref="' + ref + '"' + (r.can && !app.team.busy ? '' : ' disabled') + '>' + esc(t('tm.sendNow')) + '</button>' : '') +
      '<button class="dvbtn" data-tm="share">' + esc(t('tm.cfg')) + '</button>' +
      '<button class="dvbtn tmx" data-tm="remove" data-ref="' + ref + '" aria-label="' + esc(t('tm.remove')) + '">' + IC.x + '</button></div></div>' : '') + '</div>';
}

/* ---------- клики ---------- */

// → true, если клик обработан. ctx: { render }, openAdd — открыть мастер «Добавить в команду»
export function teamClick(app, target, ctx, openAdd) {
  const b = target.closest && target.closest('[data-tm]');
  if (!b || !app.team) return false;
  const a = b.dataset.tm, ref = b.dataset.ref, T = app.team;
  if (a === 'toggle') { openRef = openRef === ref ? '' : ref; ctx.render(); }
  else if (a === 'share') shareSheet(app, ctx);
  else if (a === 'add') openAdd();
  else if (a === 'sendall') sendAll(app, ctx);
  else if (a === 'live') {
    const on = !T.get().live;
    T.put(setLive(T.get(), on));
    log('band', 'лидер: «Вести сцену» ' + (on ? 'включено' : 'выключено') + ' (кнопка; участников ' + T.get().members.length + ')');
    if (!on && app.band) app.band.hostEnd();
    ctx.render();
  }
  else if (a === 'sendone') {
    toast(t('tm.st.sending'));
    T.sendTo(ref, { way: 'кнопка' }).then((r) => { toast(r.ok ? (r.nothing ? t('tm.nothing') : t('tm.sent')) : t(r.reason === 'role' ? 'tm.err.role' : r.reason === 'gone' ? 'tm.err.gone' : 'dv.err.' + (['unreachable', 'key', 'pin', 'off', 'tls', 'addr', 'repair', 'busy', 'mode'].includes(r.reason) ? r.reason : 'unreachable'))); ctx.render(); });
  } else if (a === 'remove') {
    const m = memberOf(T.get(), ref);
    if (m) confirm(t('tm.removeQ', { name: m.name }), t('tm.removeText'), t('tm.remove')).then((yes) => { if (!yes) return; T.put(removeMember(T.get(), ref)); log('team', 'участник убран из команды (способ: кнопка; связь с устройством сохранена)'); if (openRef === ref) openRef = ''; ctx.render(); });
  } else return false;
  return true;
}

export function sendAll(app, ctx) {
  const T = app.team;
  if (!T || T.busy || send.st === 1) return;
  clearTimeout(sendTimer);
  send = { st: 1, ok: 0, n: 0 }; ctx.render();
  T.sendAll({ way: 'кнопка' }).then((r) => {
    const res = r.results || [];
    send = { st: 2, ok: res.filter((x) => x.ok).length, n: res.length };
    ctx.render();
    sendTimer = setTimeout(() => { send = { st: 0, ok: 0, n: 0 }; try { ctx.render(); } catch { /* экран закрыт */ } }, 5000);
  }).catch((e) => { send = { st: 0, ok: 0, n: 0 }; log('team', 'отправка команде оборвалась: ' + ((e && e.message) || e), 'w'); ctx.render(); });
}

/* ---------- «Что получает команда» ---------- */

const cnt = (b) => [b.counts.songs ? t('tm.s.cnt.songs', { n: b.counts.songs }) : '', b.counts.sets ? t('tm.s.cnt.sets', { n: b.counts.sets }) : '', b.counts.plan ? t('tm.s.cnt.plan', { n: b.counts.plan }) : '', b.counts.files ? t('tm.s.cnt.files', { n: b.counts.files }) : ''].filter(Boolean);
const optCard = (attr, on, icon, title, sub) => '<button class="tmopt" ' + attr + ' aria-pressed="' + on + '">' + (icon ? icon : '') + '<span class="dvtx"><b>' + esc(title) + '</b>' + (sub ? '<span class="dvsub">' + esc(sub) + '</span>' : '') + '</span></button>';

export function shareSheet(app, ctx) {
  const T = app.team;
  let pending = false;
  const swRow = (key, on, label, sub) => '<div class="tmswrow"><span class="dvtx"><b>' + esc(label) + '</b>' + (sub ? '<span class="dvsub">' + esc(sub) + '</span>' : '') + '</span><label class="sw"><input type="checkbox" data-tms="' + key + '"' + (on ? ' checked' : '') + ' aria-label="' + esc(label) + '"><i></i></label></div>';
  // «Сейчас уйдёт»: у участника с самым большим объёмом (одинаковые настройки у всех, разные журналы); нет участников — всё, что выбрано
  const est = () => T.estimate();
  const audioMb = () => {
    const share = T.get().share, files = app.files ? [...app.files.list('audio')] : [], ids = pickSongs(app.store.state, share, isDemo).map((s) => s.id);
    const bytes = filesFor(files, ids, { tabs: false, audio: true }).reduce((n, r) => n + (r.size || (r.blob && r.blob.size) || 0), 0);
    return mbText(bytes);
  };
  const body = () => {
    const team = T.get(), sh = team.share, cats = catChoices(app.store.state, t('tm.s.noCat'), isDemo), b = est(), parts = cnt(b);
    const nothing = b.empty;
    return snav(t('tm.s.title'), { left: '<span></span>', right: '<button class="link b r" data-close>' + esc(t('ui.done')) + '</button>' }) +
      '<div class="tmsh"><p class="dvnote">' + esc(t('tm.s.one')) + '</p>' +
      '<div class="hdr">' + esc(t('tm.s.dir')) + '</div><div class="tmdirs">' +
        optCard('data-tms="dir" data-v="lead"', sh.dir === 'lead', IC.lead, t('tm.s.dir.lead'), t('tm.s.dir.lead.sub')) + optCard('data-tms="dir" data-v="all"', sh.dir === 'all', IC.all, t('tm.s.dir.all'), t('tm.s.dir.all.sub')) + '</div>' +
      '<div class="hdr">' + esc(t('tm.s.songs')) + '</div><div class="tmbox"><div class="tmchips">' +
        cats.map((c) => '<button class="tmpick" data-tms="cat" data-v="' + esc(c.id) + '" aria-pressed="' + sh.cats.includes(c.id) + '">' + (sh.cats.includes(c.id) ? '<span aria-hidden="true">✓</span>' : '') + esc(c.name) + '<small>' + c.n + '</small></button>').join('') +
        '</div><p class="dvsub">' + esc(t('tm.s.songsHint')) + '</p></div>' +
      '<div class="hdr">' + esc(t('tm.s.sets')) + '</div><div class="tmbox"><div class="tmseg" role="group">' +
        ['none', 'upcoming', 'all'].map((v) => '<button data-tms="sets" data-v="' + v + '" aria-pressed="' + (sh.sets === v) + '">' + esc(t('tm.s.sets.' + v)) + '</button>').join('') + '</div>' +
        swRow('plan', sh.plan, t('tm.s.plan'), '') + (sh.sets !== 'none' ? '<p class="dvsub">' + esc(t('tm.s.setsHint')) + '</p>' : '') + '</div>' +
      '<div class="hdr">' + esc(t('tm.s.files')) + '</div><div class="tmbox">' + swRow('files', sh.files, t('tm.s.filesRow'), t('tm.s.filesHint', { mb: audioMb() })) + '</div>' +
      '<div class="hdr">' + esc(t('tm.s.when')) + '</div><div class="tmwhens">' +
        ['now', 'launch', 'manual'].map((v) => optCard('data-tms="when" data-v="' + v + '"', sh.when === v, '', t('tm.s.when.' + v), t('tm.s.when.' + v + '.sub'))).join('') + '</div></div>' +
      '<div class="tmbar"><div class="tmnow"><span>' + esc(t('tm.s.now')) + '</span><b data-tmnow>' + esc(nothing ? t('tm.s.none') : parts.concat([b.bytes < 104858 ? t('tm.s.mbLess') : t('tm.s.mb', { mb: mbText(b.bytes) })]).join(' · ')) + '</b></div>' +
      '<button class="dvbtn main tmsend" data-tms="send"' + (nothing || pending || T.busy ? ' disabled' : '') + '>' + IC.up + '<span>' + esc(pending || T.busy ? t('tm.sending') : t('tm.sendAll')) + '</span></button></div>';
  };
  const api = sheet(body, (el) => {
    const set = (patch) => { T.put({ ...T.get(), share: { ...T.get().share, ...patch } }); log('team', 'настройки команды изменены: ' + Object.keys(patch).join(', ')); api.update(); ctx.render(); };
    el.addEventListener('change', (e) => { const k = e.target.dataset && e.target.dataset.tms; if (k === 'plan' || k === 'files') set({ [k]: e.target.checked }); });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tms]');
      if (!b) return;
      const k = b.dataset.tms, v = b.dataset.v, sh = T.get().share;
      if (k === 'dir') set({ dir: v });
      else if (k === 'cat') set({ cats: sh.cats.includes(v) ? sh.cats.filter((x) => x !== v) : [...sh.cats, v] });
      else if (k === 'sets') set({ sets: v });
      else if (k === 'when') set({ when: v });
      else if (k === 'send' && !pending) {
        pending = true; api.update();
        T.sendAll({ way: 'кнопка' }).then((r) => { const res = r.results || []; toast(t(res.some((x) => !x.ok) ? 'tm.st.later' : 'tm.st.done', { ok: res.filter((x) => x.ok).length, n: res.length })); })
          .catch((er) => log('team', 'отправка из окна настроек оборвалась: ' + ((er && er.message) || er), 'w'))
          .finally(() => { pending = false; if (api.el.isConnected) api.update(); ctx.render(); });
      }
    });
  });
  return api;
}
