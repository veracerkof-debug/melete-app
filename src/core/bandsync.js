// Сцена группы — сеть и сцена (логика — band.js). Лидер: устройство, где ведут «Команду» (team.js) и включено «Вести сцену».
// Пока у лидера открыта сцена на сет-листе календаря, его состояние уходит каждому участнику команды `POST /melete/v1/live` —
// тот же защищённый канал сопряжённых устройств и те же адреса, что у пакетов команды (teamsync.js, правило 3: никаких внешних
// запросов). Ответ участника может попросить сет-лист (у него его нет или не хватает песен) — лидер отправляет его пакетом команды
// (teamsync.js: sendSet) — и может попросить перейти к песне (участник с ролью «Участник» или «Пульт» сам листнул) — лидер
// переходит, и за ним все. Участник: принимает состояние (sync.js: handleRequest → ctx.live → bandIn), находит у себя сет-лист
// и песни, переписывает пунктам темп, тональность и сдвиг и держит сцену на песне лидера. Полоса сверху на сцене: «За лидером: имя»;
// касание — перестать следовать / снова следовать. Каждый шаг, который может не выйти, пишется в журнал `band` (правило 15).
import '../ui/band.css';
import { log } from './log.js';
import { t } from '../i18n/index.js';
import { http } from './sync.js';
import { teamAvail, deviceOf } from './teamsync.js';
import { saveEvent } from './calendar.js';
import { setItem, WORK } from './stage.js';
import { liveOf, liveSig, normLive, newer, planFollow, curLine, followState, newSid, refOf, BEAT_MS, LOST_MS, REQ_MS, NEED_GAP_MS } from './band.js';


export function createBand(app, { H = http, now = () => Date.now(), team = () => app.team, stageApi = () => import('./screens/stage.js'), doc = globalThis.document } = {}) {
  /* ---------- лидер ---------- */
  const L = { sid: newSid(), seq: 0, sig: '', stage: null, timer: 0, peers: new Map(), needAt: new Map(), pushes: 0 };
  const T = () => team() || null;
  const leading = () => { const tm = T(); return !!(tm && teamAvail() && tm.get().live && tm.get().members.length); };

  // Сцена лидера: stage — { evId, ev(), entries(), i(), itemOf(ev, s), goTo(j) } (screens/stage.js); вызывается при каждой отрисовке
  function hostAt(stage) {
    if (!leading()) { if (L.timer) hostEnd(); return; }
    if (stage.evId === WORK) { // рабочая сцена — не сет-лист календаря: участникам его не найти
      if (!L.workLogged) { L.workLogged = true; log('band', 'сцена группы: лидер на рабочей сцене (не сет-лист календаря) — участникам не отправляется', 'w'); }
      return;
    }
    L.stage = stage;
    const p = payload();
    if (!p) return;
    const sig = liveSig(p);
    if (!L.timer) { L.timer = setInterval(() => push('сердцебиение'), BEAT_MS); log('band', 'лидер: сцена группы начата, сет-лист «' + String(p.set.title).slice(0, 40) + '», пунктов ' + p.items.length + ', участников ' + T().get().members.length); }
    if (sig !== L.sig) { L.sig = sig; push('переход'); }
  }
  function payload() {
    const s = L.stage;
    if (!s) return null;
    const ev = s.ev();
    if (!ev) return null;
    return liveOf({ ev, entries: s.entries(), i: s.i(), itemOf: s.itemOf, sid: L.sid, seq: L.seq, name: '', at: now() });
  }
  // Сцена лидера закрыта: участникам — «сцена закончена» (их сцена остаётся открытой, просто без ведущего)
  function hostEnd() {
    clearInterval(L.timer); L.timer = 0;
    if (!L.stage) return;
    L.stage = null; L.sig = '';
    const tm = T();
    if (tm) for (const m of tm.get().members) post(m, { v: 1, sid: L.sid, seq: ++L.seq, end: true }, 'конец').catch(() => {});
    log('band', 'лидер: сцена группы закончена, отправок за сеанс ' + L.pushes);
    L.sid = newSid(); L.seq = 0; L.pushes = 0;
  }
  // Всем участникам: по одному запросу на участника за раз (не дошёл прошлый — этот пропускается, следующее сердцебиение догонит)
  function push(way) {
    const tm = T();
    if (!tm || !leading()) { hostEnd(); return; }
    const p = payload();
    if (!p) return;
    p.seq = ++L.seq;
    L.pushes++;
    for (const m of tm.get().members) {
      const st = L.peers.get(m.ref) || { busy: false, fails: 0 };
      L.peers.set(m.ref, st);
      if (st.busy) { st.again = true; continue; }
      st.busy = true;
      const t0 = now();
      post(m, p, way).then((r) => {
        if (st.fails) log('band', 'лидер: связь с «' + (m.name || m.ref) + '» восстановлена после ' + st.fails + ' неудач');
        st.fails = 0; st.okAt = now(); st.ms = now() - t0;
        onReply(m, r || {}, p);
      }).catch((e) => {
        st.fails++;
        if (st.fails === 1 || st.fails === 5) log('band', 'лидер: «' + (m.name || m.ref) + '» не отвечает (' + way + ', ' + String((e && (e.reason || e.status || e.message)) || e).slice(0, 40) + ', ' + (now() - t0) + ' мс, подряд ' + st.fails + ')', 'w');
      }).finally(() => {
        st.busy = false;
        if (st.again) { st.again = false; if (L.timer) setTimeout(() => push('догоняет'), 0); }
      });
    }
    emit();
  }
  async function post(m, json, way) {
    const tm = T(), d = tm && deviceOf(tm.get(), m);
    if (!d) throw Object.assign(new Error('gone'), { reason: 'gone' });
    void way;
    return H('POST', d.e.addr + '/melete/v1/live', { key: d.e.key, json, timeout: 4000, connect: 2500 });
  }
  function onReply(m, r, p) {
    const tm = T();
    if (r.need === 'set' && tm && L.stage) {
      const at = L.needAt.get(m.ref) || 0;
      if (now() - at > NEED_GAP_MS) {
        L.needAt.set(m.ref, now());
        log('band', 'лидер: у «' + (m.name || m.ref) + '» нет сет-листа или песен — отправляю пакетом команды');
        tm.sendSet(m.ref, L.stage.evId, { way: 'сцена группы' }).catch(() => {});
      }
    }
    if (r.req && typeof r.req.ref === 'string' && L.stage) {
      if (m.role === 'view') { log('band', 'лидер: «' + (m.name || m.ref) + '» (зритель) попросил песню — не переключаю', 'w'); return; }
      const j = p.items.findIndex((x) => x.ref === r.req.ref);
      if (j >= 0 && j !== p.i) { log('band', 'лидер: «' + (m.name || m.ref) + '» переключил на пункт ' + (j + 1)); L.stage.goTo(j); }
    }
  }

  /* ---------- участник ---------- */
  const M = { last: null, lastAt: 0, from: '', key: '', req: null, applied: null, dismissed: '', sawSig: '' };
  const follow = () => !(app.device && app.device.band && app.device.band.follow === false);
  function setFollow(on) {
    app.device.band = { ...(app.device.band || {}), follow: !!on };
    if (app.saveDevice) app.saveDevice();
    log('band', 'участник: ' + (on ? 'снова за лидером' : 'не следовать за лидером') + ' (кнопка)');
    if (on && M.last && !M.last.end) apply(M.last, true);
    emit();
  }

  // Пришло от лидера. → ответ { status, json }: need — попросить сет-лист, req — попросить перейти к песне
  async function handle(j, peer) {
    if (leading()) return { status: 409, json: { error: 'leading' } }; // это устройство само ведёт сцену
    const p = normLive(j);
    if (!p) { log('band', 'участник: непонятное состояние от «' + String((peer && peer.name) || '').slice(0, 30) + '» — пропущено', 'w'); return { status: 400, json: { error: 'bad' } }; }
    if (!newer(M.last, p)) return { status: 200, json: { ok: true, old: true } };
    const first = !M.last || M.last.sid !== p.sid;
    M.last = p; M.lastAt = now(); M.from = String((peer && peer.name) || p.name || '').slice(0, 40); M.key = String((peer && peer.key) || '').slice(0, 6);
    if (first) log('band', 'участник: сцена группы от «' + M.from + '» (ключ ' + M.key + ')' + (p.end ? ', уже закончена' : ', сет-лист «' + String(p.set.title).slice(0, 40) + '», пункт ' + (p.i + 1) + ' из ' + p.items.length));
    if (p.end) { log('band', 'участник: лидер закрыл сцену'); emit(); return { status: 200, json: { ok: true } }; }
    let out = { ok: true };
    try { out = { ...out, ...(await apply(p, first)) }; }
    catch (e) { log('band', 'участник: применить не вышло — ' + String((e && e.message) || e).slice(0, 80), 'w'); }
    emit();
    return { status: 200, json: out };
  }

  // Применить состояние лидера у себя. → { need, req }
  async function apply(p, first) {
    const plan = planFollow(app.store.state, p), out = {};
    if (!plan.ev || plan.missing.length) out.need = 'set';
    if (M.req && now() - M.req.at > REQ_MS) { log('band', 'участник: лидер не перешёл к выбранной песне — снова за лидером', 'w'); M.req = null; }
    if (M.req && plan.cur && plan.cur.ref === M.req.ref) M.req = null;
    if (M.req) out.req = { ref: M.req.ref };
    if (!plan.ev || !follow()) return out;
    // правка сет-листа: порядок и настройки пунктов — как у лидера (сохраняется только при расхождении)
    let changed = false;
    if (plan.order) { plan.ev.songs = plan.order; changed = true; }
    for (const x of plan.patches) { setItem(plan.ev, x.id, x.patch); changed = true; }
    if (changed) { saveEvent(app.store, plan.ev); log('band', 'участник: сет-лист как у лидера — ' + (plan.order ? 'порядок, ' : '') + 'пунктов изменено ' + plan.patches.length); }
    if (M.req || plan.idx < 0) return out; // своя просьба в пути / этой песни у участника нет — экран не дёргаем
    const S = await stageApi(), cur = S.stageNow && S.stageNow();
    const sig = p.set.ref + '#' + p.i;
    if (cur && cur.evId === plan.ev.id) {
      if (cur.i !== plan.idx) { M.applied = { evId: plan.ev.id, idx: plan.idx }; cur.goTo(plan.idx); }
      else { M.applied = { evId: plan.ev.id, idx: plan.idx }; if (changed) cur.render(); }
    } else if (first || sig !== M.sawSig || !cur) {
      // сцена закрыта или на другом сет-листе: открыть — только при новой песне лидера или новом сеансе, а не на каждом сердцебиении
      // (участник закрыл сцену сам — до следующего перехода лидера она не появится)
      if (!cur && M.dismissed === sig) return out;
      M.applied = { evId: plan.ev.id, idx: plan.idx };
      S.openStage(app, plan.ev.id, plan.idx);
      log('band', 'участник: сцена открыта по лидеру, пункт ' + (plan.idx + 1));
    }
    M.sawSig = sig;
    return out;
  }

  // Сцена участника отрисована: участник листнул сам (пункт не тот, что ставили по лидеру) — это просьба лидеру перейти туда же
  function memberAt(stage) {
    if (!M.last || M.last.end || !follow() || !M.applied || stage.evId !== M.applied.evId) return;
    const i = stage.i();
    if (i === M.applied.idx) return;
    const s = stage.entries()[i];
    if (!s) return;
    M.applied = { evId: stage.evId, idx: i };
    M.req = { ref: s.extra ? 'x:' + s.id : refOf(s), at: now() };
    log('band', 'участник: сам перешёл на пункт ' + (i + 1) + ' — прошу лидера');
    emit();
  }
  // Сцена закрыта участником: не открывать её снова до следующего перехода лидера
  function memberClosed() { if (M.last && !M.last.end) M.dismissed = M.last.set.ref + '#' + M.last.i; M.applied = null; emit(); }

  /* ---------- полоса на сцене ---------- */
  let bar = null;
  const subs = new Set();
  function emit() { subs.forEach((fn) => { try { fn(); } catch (e) { (globalThis.reportError || console.error)(e); } }); paint(); }
  function barState() {
    if (L.stage && leading()) {
      const ms = [...L.peers.values()], ok = ms.filter((x) => x.okAt && now() - x.okAt < LOST_MS).length;
      return { kind: 'lead', text: t('band.leading', { ok, n: T().get().members.length }) };
    }
    if (!M.last) return null;
    if (M.last.end) return { kind: 'end', text: t('band.ended', { name: M.from }) };
    const st = followState({ follow: follow(), lastAt: M.lastAt, req: M.req, now: now() });
    const cur = M.last.items[M.last.i];
    const line = curLine(cur);
    if (st === 'off') return { kind: 'off', text: t('band.off', { name: M.from }) };
    if (st === 'lost') return { kind: 'lost', text: t('band.lost', { name: M.from }) };
    if (st === 'wait') return { kind: 'wait', text: t('band.asked') };
    return { kind: 'on', text: t('band.on', { name: M.from }) + (line ? ' · ' + line : '') };
  }
  function paint() {
    if (!doc) return;
    const stageEl = doc.querySelector('.stage');
    const b = stageEl ? barState() : null;
    if (!b) { if (bar) { bar.remove(); bar = null; } return; }
    if (!bar) {
      bar = doc.createElement('button');
      bar.className = 'bandbar';
      bar.addEventListener('click', () => { if (barState() && barState().kind !== 'lead') setFollow(!follow()); });
      doc.body.appendChild(bar);
    }
    if (bar.compareDocumentPosition(stageEl) & 4) doc.body.appendChild(bar); // сцену открыли заново — полоса снова поверх неё
    bar.dataset.k = b.kind;
    if (bar.textContent !== b.text) bar.textContent = b.text;
    bar.setAttribute('aria-label', b.text);
  }
  // «нет связи» появляется без новых пакетов — раз в секунду перерисовка полосы, только пока она на экране
  const painter = setInterval(() => { if (bar) paint(); }, 1000);

  return {
    hostAt, hostEnd, handle, memberAt, memberClosed, setFollow, follow, leading, paint,
    subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn); },
    get member() { return { ...M }; },
    get leader() { return { sid: L.sid, seq: L.seq, on: !!L.timer, peers: [...L.peers.entries()].map(([ref, s]) => ({ ref, ok: s.okAt || 0, fails: s.fails, ms: s.ms || 0 })) }; },
    stop() { hostEnd(); clearInterval(painter); if (bar) { bar.remove(); bar = null; } },
  };
}

// Вход с сервера устройства (sync.js: mkCtx → ctx.live): одна сцена группы на приложение
export async function bandIn(app, j, peer) {
  if (!teamAvail()) return { status: 404, json: {} };
  if (!app.band) app.band = createBand(app);
  return app.band.handle(j, peer);
}
