// Окна ролей после подключения (слово автора 29.11.2026: «сначала подключиться, и уже с подключённого выставлять права
// вручную, и подтверждение на подключающемся»; docs/ecosystem.md). Два окна и сторож:
//   • roleChooserSheet — на принимающей стороне (чей код вводили): «Новое устройство «X»: какие права дать?» — четыре
//     карточки и «Отклонить»; умолчания нет, человек решает. Выбор — только предложение (S.offerRole), действует после ответа;
//   • offerSheet — на подключившемся: «Устройство «Y» предлагает формат отношений» — «Принять» / «Отказаться». До принятия
//     роль остаётся pending; отказ — устройства забывают друг друга. «Моё устройство» взаимно: принимая его, это устройство
//     даёт такую же роль и в ответ;
//   • watchRoles — следит (без сети: события своего сервера и опрос /me в sync.js), открывает окна, когда они нужны.
import { t } from '../../i18n/index.js';
import { sheet, snav, esc, toast } from '../../ui/index.js';
import { ROLES, roleOf } from '../roles.js';
import { needDecision, outState } from '../pairflow.js';
import { CHEV } from './common.js';
import { devsOf, pcOf, answerOffer, refreshMyRole, syncNow } from '../sync.js';

const kindOf = (name) => (/(^|\s)(пк|pc|компьютер|windows|linux|desktop|computer)/i.test(String(name || '')) ? 'pc' : 'phone');
const IC = {
  ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.4"/><path d="M10.5 18.5h3"/></svg>',
  pc: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12" rx="1.8"/><path d="M8 20h8M12 16.5V20"/></svg>',
};
// Карточка выбора роли: без галочки (она читалась бы как «уже выбрано» — по умолчанию ничего не выбрано), со стрелкой
const card = (act, val, title, sub) => '<button class="dvtile" data-rp="' + act + '" data-v="' + esc(val) + '"><span class="dvtx"><b>' + esc(title) + '</b><span class="dvsub">' + esc(sub) + '</span></span>' + CHEV + '</button>';

const openChooser = new Set(), openOffer = new Set(); // окна уже на экране

// Принимающая сторона: выбор прав для нового устройства (запись peers[key] сервера S)
export function roleChooserSheet(app, S, key, ctx = {}) {
  if (openChooser.has(key)) return null;
  const peer = () => S.peers.find((p) => p.key === key);
  if (!peer()) return null;
  openChooser.add(key);
  let sent = '';
  const body = () => {
    const p = peer();
    if (!p) { setTimeout(() => api && api.close(), 0); return snav(''); }
    const kind = kindOf(p.name);
    const head = snav(t('rp.newTitle2', { name: p.name || '—' })) + '<div class="dvsh"><span class="dvic big">' + (kind === 'pc' ? IC.pc : IC.phone) + '</span><div class="dvtx"><span class="dvsub">' + esc(t('dv.kind.' + kind) + '. ' + t('rp.newSub2')) + '</span></div></div>';
    if (sent) return head + '<div class="dvdone"><span class="dvic big ok">' + IC.ok + '</span><b>' + esc(t('rp.sent', { role: t('role.' + sent) })) + '</b></div><div class="group"><button class="cell act" data-rp="close">' + esc(t('ui.done')) + '</button></div>';
    return head + '<div class="dvtiles">' + ROLES.map((r) => card('pick', r, t('role.' + r), t('rp.host.' + r, { name: p.name || '—' }))).join('') + '</div>' +
      '<div class="group"><button class="cell act danger" data-rp="decline">' + esc(t('rp.decline')) + '</button></div>';
  };
  const api = sheet(body, (el) => {
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-rp]');
      if (!b) return;
      const a = b.dataset.rp;
      if (a === 'pick' && ROLES.includes(b.dataset.v)) { const r = S.offerRole(key, b.dataset.v); sent = b.dataset.v; if (r === 'set') { toast(t('rp.accepted', { role: t('role.' + sent) })); api.close(); } else api.update(); if (ctx.render) ctx.render(); }
      else if (a === 'decline') { S.forget(key); api.close(); if (ctx.render) ctx.render(); }
      else if (a === 'close') api.close();
    });
  }, { onClose: () => { openChooser.delete(key); } });
  return api;
}

// Подключившаяся сторона: предложение роли от устройства d (запись pc / devs[адрес] с myOffer). ctx: { render }
export function offerSheet(app, d, ctx = {}) {
  const id = d.addr || 'pc';
  if (openOffer.has(id)) return null;
  openOffer.add(id);
  let res = null, busy = false, syncing = false;
  const cur = () => (d.kind === 'pc' || d.isPc ? pcOf() : devsOf().find((x) => x.addr === d.addr));
  const body = () => {
    const e = cur();
    if (res === 'gone') { return snav(d.name) + '<div class="dvdone"><b>' + esc(t('dv.c.declined', { name: d.name })) + '</b></div><div class="group"><button class="cell act" data-rp="close">' + esc(t('ui.done')) + '</button></div>'; }
    if (res && res.role) {
      return snav(d.name) + '<div class="dvdone"><span class="dvic big ok">' + IC.ok + '</span><b>' + esc(t('rp.accepted', { role: t('role.' + res.role) })) + '</b></div><div class="group">' +
        (res.role === 'own' ? '<button class="cell act" data-rp="sync"' + (syncing ? ' disabled' : '') + '>' + esc(t(syncing ? 'sy.busy' : 'sy.now')) + '</button>' : '') +
        '<button class="cell act" data-rp="close">' + esc(t('ui.done')) + '</button></div>';
    }
    const offer = e && e.myOffer && ROLES.includes(e.myOffer) ? e.myOffer : '';
    if (!offer) { setTimeout(() => api && api.close(), 0); return snav(d.name); }
    const change = outState(e) === 'change';
    return snav(t(change ? 'rp.changeTitle' : 'rp.offerTitle', { name: d.name })) +
      '<div class="dvtiles"><div class="dvtile"><span class="dvic">' + IC.ok + '</span><span class="dvtx"><b>' + esc(t('role.' + offer)) + '</b><span class="dvsub">' + esc(t('rp.me.' + offer, { name: d.name })) + '</span></span></div></div><p class="dvhint solo">' + esc(t('rp.offerSub2', { name: d.name })) + '</p>' +
      '<div class="group"><button class="cell act" data-rp="accept"' + (busy ? ' disabled' : '') + '>' + esc(t('rp.accept')) + '</button>' +
      '<button class="cell act danger" data-rp="refuse"' + (busy ? ' disabled' : '') + '>' + esc(t('rp.refuse')) + '</button></div>';
  };
  async function answer(accept) {
    const e = cur(), offer = e && e.myOffer;
    if (busy || !e) return;
    busy = true; api.update();
    const r = await answerOffer(d.kind === 'pc' || d.isPc ? 'pc' : d.addr, accept);
    busy = false;
    if (!r) { toast(t('rp.err')); api.update(); return; }
    if (r.gone || (!accept && !r.role)) res = 'gone';
    else if (accept && r.ok) {
      res = { role: r.role || offer };
      if (offer === 'own' || res.role === 'own') mirrorOwn(app, e); // «Моё устройство» — взаимно: в ответ даём то же
    } else { api.close(); }
    if (ctx.render) ctx.render();
    api.update();
  }
  const api = sheet(body, (el) => {
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-rp]');
      if (!b) return;
      const a = b.dataset.rp;
      if (a === 'accept') answer(true);
      else if (a === 'refuse') answer(false);
      else if (a === 'close') api.close();
      else if (a === 'sync' && !syncing) {
        syncing = true; api.update();
        syncNow(app, () => {}, undefined, d.kind === 'pc' || d.isPc ? {} : { dev: d.addr }).then((r) => toast(t('sy.done', { songs: r.songs, sessions: r.sessions, up: r.up, down: r.down }))).catch(() => toast(t('rp.err'))).finally(() => { syncing = false; try { api.update(); } catch { /* закрыта */ } if (ctx.render) ctx.render(); });
      }
    });
  }, { onClose: () => { openOffer.delete(id); } });
  return api;
}

// Ответ на предложение прямо с карточки (кнопки «Принять» / «Отказаться» вверху экрана «Устройства»): тот же путь, что в окне.
// e — запись устройства (pc / devs[адрес]) с kind, isPc, name. → true, если ответ дошёл
export async function respondOffer(app, e, accept, ctx = {}) {
  const offer = e.myOffer, name = e.alias || e.name || e.addr || '';
  const r = await answerOffer(e.kind === 'pc' || e.isPc ? 'pc' : e.addr, accept);
  if (!r) { toast(t('rp.err')); return false; }
  if (r.gone || (!accept && !r.role)) toast(t('dv.c.declined', { name }));
  else if (accept && r.ok) { toast(t('rp.accepted', { role: t('role.' + (r.role || offer)) })); if (offer === 'own' || r.role === 'own') mirrorOwn(app, e); }
  else toast(t('rp.stale'));
  if (ctx.render) ctx.render();
  return true;
}

// «Моё устройство» взаимно: устройство, которое подключилось в ответ (запись у нас с той же меткой ref), получает свою
// роль у нас сразу, без второго вопроса. Только если у него ещё нет прав (pending) — ничего не отнимаем и не расширяем
export function mirrorOwn(app, e) {
  if (!e || !e.ref) return false;
  for (const S of [app.syncSrv, app.mesh]) {
    if (!S || !S.avail) continue;
    const p = S.peers.find((x) => x.ref === e.ref && x.role === 'pending');
    if (p) { S.setRole(p.key, 'own'); return true; }
  }
  return false;
}

// Сторож: открывает окна, когда они нужны. Один раз на предложение (не навязчиво); повторно — из карточки устройства
export function watchRoles(app, ctx = {}) {
  const shownIn = new Set(), shownOut = new Set();
  const check = () => {
    const outs = [...(pcOf() ? [{ ...pcOf(), isPc: true, kind: 'pc', addr: pcOf().addr }] : []), ...devsOf().map((x) => ({ ...x, kind: 'dev' }))];
    for (const S of [app.syncSrv, app.mesh]) {
      if (!S || !S.avail || !S.subscribe) continue;
      for (const p of needDecision(Object.fromEntries(S.peers.map((x) => [x.key, x])))) {
        if (shownIn.has(p.key)) continue;
        // устройство, которое подключилось В ОТВЕТ на наше подключение (та же метка ref, наша запись не «ответная»): пока
        // оно не решило за нас, ждём; «Моё устройство» — взаимно, сразу; иначе спросим, что ему разрешить
        const mine = p.ref ? outs.find((e) => e.ref === p.ref && !e.rev) : null;
        if (mine) {
          const st = outState(mine);
          if (st === 'waiting' || st === 'answer') continue;
          if (roleOf(mine) === 'own') { S.setRole(p.key, 'own'); continue; }
        }
        shownIn.add(p.key);
        roleChooserSheet(app, S, p.key, ctx);
      }
    }
    for (const e of outs) {
      const st = outState(e), tag = (e.addr || 'pc') + ':' + (e.myOffer || '');
      if ((st === 'answer' || st === 'change') && !shownOut.has(tag)) { shownOut.add(tag); offerSheet(app, { ...e, name: e.name || e.addr }, ctx); }
    }
  };
  for (const S of [app.syncSrv, app.mesh, app.syncCli]) if (S && S.subscribe) S.subscribe(() => { try { check(); } catch (er) { (globalThis.reportError || console.error)(er); } });
  setTimeout(check, 1500);
  return { check, forget: () => { shownIn.clear(); shownOut.clear(); } };
}

export { refreshMyRole };
