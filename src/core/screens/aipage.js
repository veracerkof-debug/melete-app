// Настройки «Нейросеть» (слово автора 23–25.11.2026; новый вид — по макету автора 13.12.2026: «лёгкое, интуитивное, быстрое, понятное»):
// карточка состояния с выключателем, ряд агентов с «Добавить» (мастер подключения в три шага — aiconnect.js), три роли доступа, «Подробно»
// (таблица по всем областям и прежние поля подключения: формат, адрес, модель, ключ, проверка, диагностика), «Применять сразу», вложения,
// инструкция, «Стереть». Выключено по умолчанию. Ключ и история — только на этом устройстве, вне копий. Логика — core/ai/*, не менялась.
import { t } from '../../i18n/index.js';
import { esc, toast, confirm } from '../../ui/index.js';
import { checkUrl, FORMATS, LEVELS, ACCESS_PRESETS } from '../ai/config.js';
import { brandOf } from '../ai/brand.js';
import { badge, agentTitle } from './aibadge.js';
import { PRESETS, presetOf, tierOfModel } from '../ai/presets.js';
import { log } from '../log.js';

const sw = (k, on, l) => '<label class="sw"><input type="checkbox" data-ai-sw="' + k + '"' + (on ? ' checked' : '') + ' aria-label="' + esc(l) + '"><i></i></label>';
const field = (k, label, val, o = {}) => '<label class="aifield"><span>' + esc(label) + '</span>' + (o.area
  ? '<textarea class="ain" data-ai-f="' + k + '" rows="3" maxlength="2000" placeholder="' + esc(o.ph || '') + '" aria-label="' + esc(label) + '">' + esc(val) + '</textarea>'
  : '<input class="ain" ' + (o.type ? 'type="' + o.type + '" ' : '') + 'data-ai-f="' + k + '" ' + (o.mode ? 'inputmode="' + o.mode + '" ' : '') + 'autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + esc(o.ph || '') + '" value="' + esc(val) + '" aria-label="' + esc(label) + '">') + '</label>';
const ICON = '<svg viewBox="0 0 24 24"><path d="M12 3.5l1.7 4.3 4.3 1.7-4.3 1.7L12 15.5l-1.7-4.3L6 9.5l4.3-1.7z"/><path d="M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>';
const ic = (d) => '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const CHECK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const PLUS = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const CHEV = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
// три роли доступа: «Только смотрит» = чтение по всем областям; «Помогает» = чтение + правка главных областей (каждая правка — по кнопке); «Ничего не видит»
const HELP = { ...ACCESS_PRESETS.read, songs: 'write', media: 'write', studio: 'write', plan: 'write', sets: 'write' };
const ROLES = [['look', ACCESS_PRESETS.read, 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'], ['help', HELP, 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4'], ['none', ACCESS_PRESETS.none, 'M5 5l14 14M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z']];
const same = (a, b) => Object.keys(b).every((k) => a[k] === b[k]);
let detailOpen = false; // «Подробно» раскрыто (живёт, пока открыто приложение)

export function aiHTML(app) {
  const ai = app.ai, c = ai.cfg();
  if (!ai.avail) return '<div class="large">' + t('page.ai') + '</div><p class="ftr keep">' + t('ai.noPlatform') + '</p>';
  const u = c.url ? checkUrl(c.url) : { ok: true }, ok = ai.ready(), pre = presetOf(c), act = c.agents.find((a) => a.id === c.agent), ai0 = Math.max(0, c.agents.indexOf(act));
  const configured = !!(c.model && c.key && c.url);
  const connect = '<div class="group aicard"><button class="cell act aiopen" data-ai-act="connect"><span class="grow">' + t('ai.s.connect') + '<span class="psub">' + t('ai.s.connectSub') + '</span></span></button></div>';
  let h = '<div class="large">' + t('page.ai') + '</div>' +
    '<div class="aistat' + (ok ? ' ok' : '') + '">' + (c.on && c.model ? badge(brandOf(c), 44) : '<i class="aiic" aria-hidden="true">' + ICON + '</i>') + '<span class="grow"><b>' + (c.on && c.model ? esc(agentTitle(act, ai0)) : t('page.ai')) + '</b>' +
    '<span class="aist' + (ok ? ' ok' : '') + '">' + t(ok ? 'ai.st.ready' : c.on ? 'ai.st.setup' : 'ai.st.off') + '</span></span>' +
    '<label class="sw"><input type="checkbox" data-ai-sw="on"' + (c.on ? ' checked' : '') + ' aria-label="' + esc(t('ai.on')) + '"><i></i></label></div>';
  if (!c.on) return h + (configured ? '' : connect) + '<p class="ftr keep">' + t('ai.intro') + '</p>';
  if (!ok) h += connect;
  // агенты: ряд плашек, «Добавить» — мастер подключения
  h += '<div class="aiagrow" role="group" aria-label="' + esc(t('ai.agents')) + '">' + c.agents.map((a, i) => '<button class="aiagchip' + (a.id === c.agent ? ' on' : '') + '" data-ai-agent="' + a.id + '" aria-pressed="' + (a.id === c.agent) + '">' + badge(brandOf(a), 28) + esc(agentTitle(a, i)) + '</button>').join('') +
    '<button class="aiagchip add" data-ai-act="agentadd">' + PLUS + t('ai.agent.new') + '</button></div>';
  if (ok) h += '<div class="group aicard"><button class="cell act aiopen" data-ai-act="open">' + t('ai.open') + '</button></div>';
  // роли
  const now = ROLES.find((r) => same(c.access, r[1]));
  h += '<div class="hdr">' + t('ai.s.can') + '</div><div class="airoles" role="group" aria-label="' + esc(t('ai.s.can')) + '">' + ROLES.map(([id, , d]) => '<button class="airole' + (now && now[0] === id ? ' on' : '') + '" data-ai-role="' + id + '" aria-pressed="' + !!(now && now[0] === id) + '">' + ic('<path d="' + d + '"/>') + '<span class="grow"><b>' + t('ai.s.' + id) + '</b><i>' + t('ai.s.' + id + '.sub') + '</i></span></button>').join('') + '</div>' +
    (now ? '' : '<p class="ftr keep">' + t('ai.s.own') + '</p>') +
    '<button class="aidetail" data-ai-act="detail" aria-expanded="' + detailOpen + '"><span class="grow">' + t('ai.s.detail') + '</span><span class="aichev' + (detailOpen ? ' up' : '') + '">' + CHEV + '</span></button>';
  if (detailOpen) {
    h += '<div class="aitbl" role="table"><div class="aitr hd" role="row"><span class="grow"></span>' + ['none', 'read', 'write'].map((v) => '<span>' + t('ai.s.tbl.' + v) + '</span>').join('') + '</div>' +
      Object.entries(LEVELS).map(([cat, vals]) => '<div class="aitr" role="row"><span class="grow">' + t('ai.cat.' + cat) + '</span>' + ['none', 'read', 'write'].map((v) => vals.includes(v)
        ? '<button type="button" class="aitc' + (c.access[cat] === v ? ' on' : '') + '" data-ai-acc="' + cat + '" data-v="' + v + '" aria-pressed="' + (c.access[cat] === v) + '" aria-label="' + esc(t('ai.s.accAria', { cat: t('ai.cat.' + cat), lvl: t('ai.lvl.' + v) })) + '"><i>' + CHECK + '</i></button>'
        : '<span class="aitc na" aria-hidden="true"></span>').join('') + '</div>').join('') + '</div>' +
      '<div class="group aicard"><button class="cell act" data-ai-act="fullaccess"><span class="grow">' + t('ai.full') + '<span class="psub">' + t('ai.full.sub') + '</span></span></button></div>' +
      '<div class="hdr">' + t('ai.conn') + '</div><div class="group aicard">' + field('name', t('ai.agent.name'), act.name, { ph: t('ai.agent.namePh') }) +
      '<div class="aifield"><span>' + t('ai.prov') + '</span><div class="aiprov" role="group" aria-label="' + esc(t('ai.prov')) + '">' + PRESETS.map((p) => '<button type="button" data-ai-pre="' + p.id + '" aria-pressed="' + (pre === p) + '"' + (pre === p ? ' class="on"' : '') + '>' + esc(p.name) + '</button>').join('') + '<button type="button" data-ai-pre="" aria-pressed="' + (!pre) + '"' + (!pre ? ' class="on"' : '') + '>' + t('ai.prov.own') + '</button></div></div>' +
      (pre && pre.models.length ? '<div class="aifield"><span>' + t('ai.model.pick') + '</span><div class="aiprov" role="group" aria-label="' + esc(t('ai.model.pick')) + '">' + pre.models.map((m) => '<button type="button" data-ai-mod="' + esc(m) + '" aria-pressed="' + (c.model === m) + '"' + (c.model === m ? ' class="on"' : '') + '>' + esc(tierOfModel(pre, m) ? t('ai.tier.' + tierOfModel(pre, m)) + ' · ' + m : m) + '</button>').join('') + '</div></div>' : '') +
      (pre ? '' : '<div class="aifield"><span>' + t('ai.format') + '</span><div class="seg aiseg2" role="group">' + FORMATS.map((f) => '<button type="button" data-ai-fmt="' + f + '" aria-pressed="' + (c.format === f) + '"' + (c.format === f ? ' class="on"' : '') + '>' + t('ai.fmt.' + f) + '</button>').join('') + '</div></div>' +
      field('url', t('ai.url'), c.url, { mode: 'url', ph: c.format === 'anthropic' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1' }) +
      (!u.ok ? '<p class="aierrl">' + t('ai.url.' + u.why) + '</p>' : '')) +
      field('model', t('ai.model'), c.model, { ph: c.format === 'anthropic' ? 'claude-haiku-5-5' : 'gpt-4o-mini' }) +
      field('key', t('ai.key'), '', { type: 'password', ph: c.key ? '••••••••••••  (' + t('ai.key.saved') + ')' : 'sk-…' }) +
      '<button class="cell act" data-ai-act="ping">' + t('ai.ping') + '</button>' +
      (c.agents.length > 1 ? '<button class="cell act danger" data-ai-act="agentdel">' + t('ai.agent.del') + '</button>' : '') + '<button class="cell act" data-ai-act="diag"><span class="grow">' + t('ai.diag') + '<span class="psub">' + t('ai.diag.sub') + '</span></span></button></div><p class="ftr keep">' + t('ai.keyHint') + '</p>';
  }
  // «Применять сразу» — только при праве на правку песен или записей (только они применяются без вопроса)
  if (c.access.songs === 'write' || c.access.media === 'write') h += '<div class="group aicard"><div class="cell"><span class="grow">' + t('ai.auto') + '<span class="psub">' + t('ai.autoSub') + '</span></span>' + sw('auto', c.auto, t('ai.auto')) + '</div></div>' + (c.auto ? '<p class="aierrl">' + t('ai.autoWarn') + '</p>' : '');
  h += '<div class="hdr">' + t('ai.att') + '</div><div class="group aicard">' +
    '<div class="cell"><span class="grow">' + t('ai.att.files') + '<span class="psub">' + t('ai.att.filesSub') + '</span></span>' + sw('att:files', c.attach.files, t('ai.att.files')) + '</div>' +
    '<div class="cell"><span class="grow">' + t('ai.att.links') + '<span class="psub">' + t('ai.att.linksSub') + '</span></span>' + sw('att:links', c.attach.links, t('ai.att.links')) + '</div></div>' +
    '<p class="ftr keep">' + t('ai.att.hint') + '</p>' +
    '<div class="hdr">' + t('ai.instr') + '</div><div class="group aicard">' + field('instruction', t('ai.instr'), c.instruction, { area: true, ph: t('ai.instrPh') }) + '</div>' +
    '<div class="group aicard"><button class="cell act danger" data-ai-act="wipe">' + t('ai.wipe') + '</button></div><p class="ftr keep">' + t('ai.privacy') + '</p>';
  return h;
}

// Касания; true — обработано. openChat — функция открытия чата (импортируется лениво)
export function aiClick(app, target, rerender, openChat) {
  const ai = app.ai; let e;
  if ((e = target.closest('[data-ai-agent]'))) { ai.selectAgent(e.dataset.aiAgent); rerender(); return true; }
  if ((e = target.closest('[data-ai-role]'))) {
    const r = ROLES.find((x) => x[0] === e.dataset.aiRole); if (!r) return true;
    const apply = () => { ai.save({ access: { ...r[1] }, ...(r[0] === 'help' ? {} : { auto: false }) }); log('ai', 'роль доступа: ' + r[0], 'i'); rerender(); };
    if (same(ai.cfg().access, r[1])) return true;
    if (r[0] === 'look') confirm(t('ai.pre.read'), t('ai.pre.read.ask'), t('ai.pre.read.yes')).then((ok) => { if (ok) apply(); });
    else if (r[0] === 'help') confirm(t('ai.s.help'), t('ai.s.help.ask'), t('ai.s.help.yes')).then((ok) => { if (ok) apply(); });
    else apply();
    return true;
  }
  if ((e = target.closest('[data-ai-pre]'))) {
    const p = PRESETS.find((x) => x.id === e.dataset.aiPre);
    if (p) ai.save({ format: p.format, url: p.url, model: p.def || p.models[0] || '', name: ai.cfg().agents.find((a) => a.id === ai.cfg().agent).name || p.name }); else ai.save({ url: '', model: '' });
    rerender(); return true;
  }
  if ((e = target.closest('[data-ai-mod]'))) { ai.save({ model: e.dataset.aiMod }); rerender(); return true; }
  if ((e = target.closest('[data-ai-fmt]'))) { ai.save({ format: e.dataset.aiFmt }); rerender(); return true; }
  if ((e = target.closest('button[data-ai-acc]'))) {
    ai.save({ access: { [e.dataset.aiAcc]: e.dataset.v } }); if (ai.cfg().access.songs !== 'write' && ai.cfg().access.media !== 'write') ai.save({ auto: false }); rerender(); return true;
  }
  if ((e = target.closest('[data-ai-act]'))) {
    const a = e.dataset.aiAct;
    if (a === 'ping') { toast(t('ai.pinging')); ai.ping().then((r) => toast(r.ok ? t('ai.pingOk') : t('ai.err.' + r.kind) + (r.message ? ': ' + r.message : '') + ' — ' + t('ai.why.' + r.kind))); return true; }
    if (a === 'diag') { import('./aidiag.js').then((m) => m.openDiag(app)); return true; }
    if (a === 'agentadd' || a === 'connect') { startConnect(app, rerender, a === 'agentadd', openChat); return true; }
    if (a === 'detail') { detailOpen = !detailOpen; rerender(); return true; }
    if (a === 'agentdel') { confirm(t('ai.agent.del'), t('ai.agent.delAsk'), t('ai.agent.delYes')).then((ok) => { if (ok) { ai.removeAgent(ai.cfg().agent); rerender(); } }); return true; }
    if (a === 'fullaccess') { confirm(t('ai.full'), t('ai.full.ask'), t('ai.full.yes')).then((ok) => { if (ok) { ai.save({ access: { ...ACCESS_PRESETS.full } }); rerender(); } }); return true; }
    if (a === 'readaccess') { confirm(t('ai.pre.read'), t('ai.pre.read.ask'), t('ai.pre.read.yes')).then((ok) => { if (ok) { ai.save({ access: { ...ACCESS_PRESETS.read }, auto: false }); rerender(); } }); return true; }
    if (a === 'noneaccess') { ai.save({ access: { ...ACCESS_PRESETS.none }, auto: false }); rerender(); return true; }
    if (a === 'open') { openChat(); return true; }
    if (a === 'wipe') { confirm(t('ai.wipe'), t('ai.wipeAsk'), t('ai.wipeYes')).then((ok) => { if (ok) { ai.wipe(); toast(t('ai.wiped')); rerender(); } }); return true; }
  }
  return false;
}
// Мастер подключения: из настройки (первое подключение или «Добавить»); по закрытии страница перерисовывается
function startConnect(app, rerender, add, openChat) {
  import('./aiconnect.js').then((m) => m.openConnect(app, { add, onDone: rerender, onOpenChat: openChat || null })).catch((err) => { log('ai', 'мастер подключения не открылся: ' + String((err && err.message) || err).slice(0, 100), 'w'); toast(t('ai.st.failed')); });
}
export function aiChange(app, ev, rerender) {
  const ai = app.ai, el = ev.target;
  if (el.dataset && el.dataset.aiSw) {
    const k = el.dataset.aiSw;
    if (k.startsWith('att:')) ai.save({ attach: { ...ai.cfg().attach, [k.slice(4)]: el.checked } }); else ai.save({ [k]: el.checked });
    rerender();
    // впервые включили, подключения ещё нет — сразу мастер
    if (k === 'on' && el.checked) { const c = ai.cfg(); if (!(c.model && c.key && c.url)) startConnect(app, rerender, false, null); }
    return true;
  }
  if (el.dataset && el.dataset.aiF) { const k = el.dataset.aiF; if (k === 'key' && !el.value.trim()) return true; ai.save({ [k]: el.value }); if (k === 'key') el.value = ''; rerender(); return true; }
  return false;
}
