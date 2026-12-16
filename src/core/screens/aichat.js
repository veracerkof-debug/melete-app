// Экран чата с нейросетью (слово автора 23–25.11.2026; новый вид — по макету автора 13.12.2026: «лёгкое, интуитивное, быстрое, понятное»):
// шторка на весь экран, закрыть — смахнуть вниз. Вверху: настройки, плашка агента (нажать — выбрать), «Чаты». Лента: ответы без пузырей,
// реплики справа, карточки предложений «Применить / Отклонить», у применённого — «Отменить». Над вводом «Видит:» — плашки главных
// областей доступа (нажатие: не видит → смотрит → правит) и счётчик токенов. «+» — файл, фото, ссылка. Логика — core/ai/chat.js.
import { t } from '../../i18n/index.js';
import { esc, sheet, snav, toast, confirm } from '../../ui/index.js';
import { describe as describeP } from '../ai/proposals.js';
import { mascotName } from '../ai/index.js';
import { LIMITS } from '../ai/attach.js';
import { brandOf } from '../ai/brand.js';
import { LEVELS } from '../ai/config.js';
import { presetOf, tierOfModel } from '../ai/presets.js';
import { log } from '../log.js';
import { TASKS } from '../../music/anaai.js';

// Значок нейросети: свой кружок с буквой, цвет по фирме (официальных логотипов нет — товарные знаки)
export const badge = (b, size = 28) => '<i class="aibadge" style="--bh:' + b.hue + ';--bs:' + size + 'px" aria-hidden="true">' + esc(b.mark) + '</i>';

// Подпись агента: своё название, иначе «фирма · модель»; пустой (ещё не заполнен) — «Агент N»
export const agentLabel = (a, i = 0) => a.name || (a.model || a.url ? brandOf(a).name + (a.model ? ' · ' + a.model : '') : t('ai.agent.untitled', { n: i + 1 }));
// Подпись агента в плашке: своё название, иначе «фирма · Быстрая/Умная/Мощная» (если модель из готового списка), иначе «фирма · модель»
export const agentTitle = (a, i = 0) => {
  if (a.name) return a.name;
  if (!(a.model || a.url)) return t('ai.agent.untitled', { n: i + 1 });
  const p = presetOf(a), k = p ? tierOfModel(p, a.model) : '';
  return brandOf(a).name + (a.model ? ' · ' + (k ? t('ai.tier.' + k) : a.model) : '');
};
const svg = (d, w = 22) => '<svg viewBox="0 0 24 24" width="' + w + '" height="' + w + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const LIST = svg('<path d="M3 12a9 9 0 1 0 9-9 9 9 0 0 0-6.4 2.6L3 8M3 3v5h5M12 7v5l3 2"/>');
const CHEV = svg('<path d="M6 9l6 6 6-6"/>', 16);
const PENCIL = '<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/>';
const SEEN_IC = { none: '<path d="M7 12h10"/>', read: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/>', write: PENCIL };
// главные области в строке «Видит:»; остальные — в настройках («Подробно»)
const SEEN = [['songs', 'ai.seen.songs'], ['media', 'ai.seen.media'], ['studio', 'ai.seen.studio'], ['stats', 'ai.seen.stats']];
const PLUS = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const IC_FILE = svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5"/>', 20), IC_PHOTO = svg('<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/>', 20), IC_LINK = svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', 20);
const COPY = '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>';
const PASTE = '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="12" height="16" rx="2"/><path d="M9 5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1M9.5 12h5M9.5 16h3"/></svg>';
const ACCEPT = 'text/*,.txt,.md,.csv,.json,.html,.htm,.docx,.pdf,.cho,.chopro,.crd,.lrc,image/png,image/jpeg,image/webp,image/gif';

// Ответ модели: разметка без звёздочек и решёток (безопасно: сначала экранирование, потом только свои теги) — жирный, курсив, код, списки, заголовки
const nl = (s) => esc(s)
  .replace(/^[ \t]*[-*•][ \t]+/gm, '• ').replace(/^#{1,4}[ \t]+(.+)$/gm, '<b>$1</b>')
  .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*\w])\*([^*\n]+)\*(?![*\w])/g, '$1<i>$2</i>').replace(/`([^`\n]+)`/g, '<code>$1</code>')
  .replace(/\n/g, '<br>');
const CATS = { songs: 'ai.cat.songs', media: 'ai.cat.media', studio: 'ai.cat.studio', plan: 'ai.cat.plan', sets: 'ai.cat.sets', show: 'ai.cat.show', scenes: 'ai.cat.scenes', settings: 'ai.cat.settings', stats: 'ai.cat.stats', log: 'ai.cat.log' };
const STUDIO_CHIPS = ['ai.studio.chip1', 'ai.studio.chip2', 'ai.studio.chip3', 'ai.studio.chip4'];
// копирование: Clipboard API, а где его нет (WebView без жеста) — через выделение
const copyText = async (txt) => { try { await navigator.clipboard.writeText(txt); return true; } catch { try { const a = document.createElement('textarea'); a.value = txt; a.style.cssText = 'position:fixed;left:-999px;top:0'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return !!ok; } catch { return false; } } };

function propHTML(m, p, songs, recs = [], show = null, state = null, dev = null) {
  const lines = describeP(p, songs, recs, show, state, dev), head = t('ai.prop.' + p.kind);
  const st = p.status, q = p.kind === 'query';
  const body = '<div class="aipl">' + lines.slice(0, 12).map((x) => '<span>' + esc(x) + '</span>').join('') + (lines.length > 12 ? '<span class="l2">' + t('ai.more', { n: lines.length - 12 }) + '</span>' : '') + '</div>';
  const ids = ' data-m="' + m.id + '" data-p="' + p.id + '"';
  const btns = st === 'pending' && q ? '<div class="aipb"><button class="aib main" data-ai="qcopy"' + ids + '>' + t('ai.studio.qcopy') + '</button><button class="aib" data-ai="reject"' + ids + '>' + t('ai.hide') + '</button></div>'
    : st === 'pending' ? '<div class="aipb"><button class="aib main" data-ai="apply"' + ids + '>' + t('ai.apply') + '</button><button class="aib" data-ai="reject"' + ids + '>' + t('ai.reject') + '</button></div>'
    : st === 'applied' ? '<div class="aipb ok"><span>✓ ' + t('ai.applied', { n: p.n || 0 }) + '</span>' + (p.undo ? '<button class="aiundo" data-ai="undo"' + ids + '>' + t('ai.undo') + '</button>' : '') + '</div>'
    : '<div class="aipb"><span class="l2">' + t('ai.st.' + st) + '</span></div>';
  return '<div class="aip' + (st === 'pending' ? ' pend' : '') + '"><div class="aiph"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + PENCIL + '</svg>' + esc(q ? head : t('ai.prop.head')) + '</div>' + (q ? '' : '<b>' + esc(head) + '</b>') + (st === 'blocked' || (st === 'invalid' && !(p.errors && p.errors.length)) ? '' : body) + btns + '</div>';
}

export async function openChat(app, { onSettings = () => {}, studio = false, rec = null } = {}) {
  // из студии: ИИ видит проект студии и предлагает партии (слово автора 26.11.2026); сначала — разрешение, один раз
  if (studio && (app.ai.cfg().access.studio || 'none') === 'none') {
    const ok = await confirm(t('ai.studio.askTitle'), t('ai.studio.askText'), t('ai.studio.askYes'));
    if (!ok) return;
    app.ai.save({ access: { studio: 'write' } });
  }
  // «Улучшить разбор» (слово автора 26.11.2026): одна запись — сжатая сводка по тактам; правки по тактам с пометкой «от ИИ»
  const recRec = rec && app.files ? app.files.get(rec) : null;
  if (rec && !recRec) return;
  if (rec && (app.ai.cfg().access.media || 'none') !== 'write') {
    const ok = await confirm(t('ai.rec.askTitle'), t('ai.rec.askText'), t('ai.rec.askYes'));
    if (!ok) return;
    app.ai.save({ access: { media: 'write' } });
  }
  if (rec) app.aiFocus = { rec };
  const manual = studio || !!rec, chat = app.ai.chat(), name = mascotName();
  let off = null, offVV = null, draft = '', atts = [], reading = 0, linkOpen = false;
  const hashStr = (x) => { let h = 5381; for (let i = 0; i < x.length; i++) h = ((h << 5) + h + x.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  let pinned = true; // лента у конца: тогда клавиатура и новые сообщения держат её внизу
  const GEAR = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  // шапка: настройки · плашка агента · чаты (закрыть — смахнуть вниз, как у всех шторок); .snav — за неё шторка тянется вниз
  const html = () => '<div class="snav aitop"><button class="ic sm l" data-ai="settings" aria-label="' + esc(t('ai.settingsBtn')) + '">' + GEAR + '</button><button class="aibrand aipill" data-aibrand data-ai="agents" aria-haspopup="true" aria-expanded="false" aria-label="' + esc(t('ai.agent.pick')) + '"></button><button class="ic sm r" data-ai="chats" aria-label="' + esc(t('ai.chats')) + '" title="' + esc(t('ai.chats')) + '">' + LIST + '</button></div>' +
    '<div class="aichat' + (manual ? ' studio' : '') + '"><div class="aipop aiagpop" data-aipop="ag" hidden></div><div class="aimsgs" data-aimsgs role="log" aria-live="polite"></div>' +
    '<div class="aiatt" data-aiatt></div><div class="aictx" data-aictx></div><div class="aiin"><div class="aitools" data-aitools></div><div class="aipop aiplusp" data-aipop="plus" hidden></div><div class="aibar"><button class="aiplus" data-ai="plus" aria-haspopup="true" aria-expanded="false" aria-label="' + esc(t('ai.plus')) + '" title="' + esc(t('ai.plus')) + '" data-aiplusb>' + PLUS + '</button><textarea class="inp left" data-aiin rows="1" maxlength="4000" placeholder="' + esc(t('ai.ph')) + '" aria-label="' + esc(t('ai.ph')) + '"></textarea><button class="aisend" data-ai="send" aria-label="' + esc(t('ai.send')) + '"><svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></div></div><input type="file" data-aifile multiple hidden accept="' + ACCEPT + '"><input type="file" data-aiphoto multiple hidden accept="image/*"></div>';
  const main = sheet(html, (el) => {
    const brandEl = el.querySelector('[data-aibrand]');
    const drawBrand = () => {
      if (manual && !app.ai.ready()) { brandEl.innerHTML = '<span class="aibn"><b>' + esc(t('ai.studio.manual')) + '</b></span>'; return; }
      const c = app.ai.cfg(), i = Math.max(0, c.agents.findIndex((x) => x.id === c.agent));
      brandEl.innerHTML = badge(brandOf(c), 28) + '<span class="aibn"><b>' + esc(agentTitle(c.agents[i], i)) + '</b></span>' + CHEV;
    };
    const list = el.querySelector('[data-aimsgs]'), ctx = el.querySelector('[data-aictx]'), ta = el.querySelector('[data-aiin]'), chips = el.querySelector('[data-aiatt]'), tools = el.querySelector('[data-aitools]'), fin = el.querySelector('[data-aifile]'), fph = el.querySelector('[data-aiphoto]');
    // всплывающие меню (агенты, «+»): одно открыто за раз; закрываются нажатием в сторону
    const pops = { ag: el.querySelector('[data-aipop="ag"]'), plus: el.querySelector('[data-aipop="plus"]') };
    const closePops = () => { for (const k of Object.keys(pops)) pops[k].hidden = true; el.querySelector('[data-ai="agents"]').setAttribute('aria-expanded', 'false'); el.querySelector('[data-ai="plus"]').setAttribute('aria-expanded', 'false'); };
    const drawAtt = () => {
      const c = app.ai.cfg();
      tools.innerHTML = manual ? '<button class="ic sm aitool" data-ai="copyprompt" aria-label="' + esc(t('ai.studio.copy')) + '" title="' + esc(t('ai.studio.copy')) + '">' + COPY + '</button><button class="ic sm aitool" data-ai="paste" aria-label="' + esc(t('ai.studio.paste')) + '" title="' + esc(t('ai.studio.paste')) + '">' + PASTE + '</button>' : '';
      const plusB = el.querySelector('[data-aiplusb]'); plusB.hidden = !(c.attach.files || c.attach.links); plusB.disabled = chat.busy; if (plusB.hidden) closePops();
      chips.innerHTML = (linkOpen ? '<div class="ailink"><input class="ain" data-ailink inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…" aria-label="' + esc(t('ai.att.addLink')) + '"><button class="link b" data-ai="linkgo">' + t('ai.att.add') + '</button></div>' : '') +
        (atts.length || reading ? '<div class="aichips">' + atts.map((a) => '<span class="aichip"><b>' + esc(a.name) + '</b><i>' + (a.kind === 'image' ? t('ai.att.image') : t('ai.att.chars', { n: a.chars }) + (a.trimmed ? ' · ' + t('ai.att.cut') : '')) + '</i><button data-ai="rm" data-id="' + a.id + '" aria-label="' + esc(t('ai.att.rm')) + '">✕</button></span>').join('') + (reading ? '<span class="aichip"><i>' + t('ai.att.reading') + '</i></span>' : '') + '</div>' : '');
    };
    const attErr = (e) => { log('ai', 'вложение не добавлено: ' + ((e && e.kind) || 'type') + (e && e.status ? ' ' + e.status : '') + (e && e.message ? ', ' + String(e.message).slice(0, 80) : ''), 'w'); toast(t('ai.att.err.' + ((e && e.kind) || 'type')) + (e && e.kind === 'http' && e.status ? ' (' + e.status + ')' : '')); };
    const addFiles = async (files) => {
      for (const f of files) {
        if (atts.length + reading >= LIMITS.files) { toast(t('ai.att.err.many', { n: LIMITS.files })); break; }
        reading++; drawAtt();
        try { atts.push(await app.ai.attachFile(f)); } catch (e) { attErr(e); }
        reading--; drawAtt(); draw();
      }
    };
    const draw = () => {
      drawBrand();
      const songs = app.store.state.songs || [], recs = app.files ? app.files.list('audio') : [], msgs = chat.messages;
      const keepTop = list.scrollTop, atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 80 || !list.dataset.drawn, seen = +list.dataset.n || 0;
      const nextHtml = (msgs.length ? '' : '<p class="aihint">' + t(rec ? 'ai.rec.hello' : studio ? 'ai.studio.hello' : 'ai.hello', { name, file: recRec ? recRec.name : '' }) + '</p>' + (rec ? '<div class="aichips2">' + TASKS.map((k) => '<button class="sgchip aich" data-ai="chip" data-t="' + esc(t('ai.task.' + k.id + '.tz')) + '">' + esc(t('ai.task.' + k.id)) + '</button>').join('') + '</div>' : studio ? '<div class="aichips2">' + STUDIO_CHIPS.map((k) => '<button class="sgchip aich" data-ai="chip" data-t="' + esc(t(k)) + '">' + esc(t(k)) + '</button>').join('') + '</div>' : '')) + msgs.map((m) => (m.role === 'tool' || m.step ? '' : m.text ? '<div class="aim ' + (m.role === 'user' ? 'u' : 'a') + '">' + (m.role !== 'user' && m.pasted ? '<span class="aiwho">' + esc(t('ai.studio.pastedWho')) + '</span>' : '') + nl(m.text) + (m.cut ? '<div class="aiatl">' + esc(t('ai.cut')) + '</div>' : '') + (m.att && m.att.length ? '<div class="aiatl">' + m.att.map((a) => '📎 ' + esc(a.name)).join('<br>') + '</div>' : '') + '</div>' : '') + (m.proposals || []).map((p) => propHTML(m, p, songs, recs, app.device && app.device.show, app.store.state.settings, app.device)).join('')).join('') +
        (chat.busy && chat.reads ? '<div class="aim t">⟳ ' + esc(t('ai.reading', { n: chat.reads })) + '</div>' : '') + (chat.busy ? '<div class="aim a think" aria-label="' + esc(t('ai.thinking')) + '"><i></i><i></i><i></i></div>' : '') +
        (chat.error ? '<div class="aierr"><span>' + esc(t('ai.err.' + chat.error.kind) + (chat.error.message ? ' — ' + chat.error.message : '')) + '</span><span class="l2">' + esc(t('ai.why.' + chat.error.kind)) + '</span><button class="link b" data-ai="why">' + t('ai.why.btn') + '</button><button class="link b" data-ai="retry">' + t('ai.retry') + '</button><button class="link" data-ai="dismiss">' + t('ai.close') + '</button></div>' : '');
      // не перерисовывать то, что не изменилось: замена содержимого сбрасывает прокрутку и рвёт инерцию листания (лента «прыгала»)
      const sig = nextHtml.length + ':' + hashStr(nextHtml);
      if (list.dataset.h !== sig) {
        list.innerHTML = nextHtml; list.dataset.h = sig;
        // лента прыгает вниз только если читали конец или пришло новое сообщение; листание вверх не сбрасывается (клавиатура ниже — stick)
        list.scrollTop = atEnd || msgs.length !== seen || chat.busy ? list.scrollHeight : keepTop;
        pinned = atEnd || msgs.length !== seen || chat.busy;
      }
      list.dataset.drawn = '1'; list.dataset.n = String(msgs.length);
      const pv = chat.preview(atts), acc = app.ai.cfg().access;
      ctx.innerHTML = '<span class="aiseenl">' + esc(t('ai.seen')) + '</span>' + SEEN.map(([cat, k]) => { const v = acc[cat] || 'none'; return '<button class="aiseen ' + v + '" data-ai="seen" data-cat="' + cat + '" aria-label="' + esc(t('ai.seen.aria', { cat: t(k), lvl: t('ai.seen.' + v) })) + '">' + svg(SEEN_IC[v], 15) + esc(t(k)) + '</button>'; }).join('') +
        '<span class="aitok" aria-label="' + esc(t('ai.tok.aria', { n: pv.tokens })) + '">' + esc(t('ai.tok', { n: pv.tokens })) + '</span><button class="aiseen more" data-ai="settings" aria-label="' + esc(t('ai.access')) + '">' + esc(t('ai.seen.more')) + '</button>';
      drawAtt();
      const sendB = el.querySelector('[data-ai="send"]'); sendB.disabled = chat.busy || (manual && !app.ai.ready());
      sendB.classList.toggle('rdy', !!(ta.value.trim() || atts.length));
    };
    off = chat.subscribe(draw); draw();
    // поле ввода — одна строка, растёт по тексту до разумного предела (≈ 30 % видимой высоты, не больше 160 px), дальше прокручивается
    const grow = () => {
      const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight || 600, max = Math.max(88, Math.min(160, vh * 0.3));
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight + 2, max) + 'px';
      ta.style.overflowY = ta.scrollHeight + 2 > max ? 'auto' : 'hidden';
    };
    ta.addEventListener('input', () => { grow(); el.querySelector('[data-ai="send"]').classList.toggle('rdy', !!(ta.value.trim() || atts.length)); }); grow();
    // Клавиатура: поле ввода открыто — последнее сообщение остаётся на виду (лента была у конца → плавно к концу после смены высоты)
    list.addEventListener('scroll', () => { pinned = list.scrollHeight - list.scrollTop - list.clientHeight < 80; }, { passive: true });
    const stick = () => { if (!pinned) return; const go = () => { if (list.isConnected) list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' }); }; requestAnimationFrame(go); setTimeout(go, 180); setTimeout(() => { if (pinned && list.isConnected) list.scrollTop = list.scrollHeight; }, 420); };
    const vv = window.visualViewport;
    if (vv) { vv.addEventListener('resize', stick); offVV = () => vv.removeEventListener('resize', stick); }
    ta.addEventListener('focus', stick);
    const send = async () => {
      const v = ta.value.trim(); if ((!v && !atts.length) || chat.busy) return;
      draft = v; ta.value = ''; grow();
      const r = await chat.sendText(v, atts);
      if (r.ok) { atts = []; linkOpen = false; draw(); } else if (r.why === 'config') toast(t('ai.err.config'));
    };
    const openPop = (k) => {
      const was = !pops[k].hidden; closePops(); if (was) return;
      const c = app.ai.cfg();
      if (k === 'ag') {
        pops.ag.innerHTML = c.agents.map((a, i) => '<button class="aipopi' + (a.id === c.agent ? ' cur' : '') + '" data-ag="' + a.id + '">' + badge(brandOf(a), 28) + '<span class="grow">' + esc(agentTitle(a, i)) + '</span>' + (a.id === c.agent ? '<i aria-hidden="true">✓</i>' : '') + '</button>').join('') +
          '<button class="aipopi add" data-ag-add><span class="aiplusic">+</span><span class="grow">' + esc(t('ai.agent.new')) + '</span></button>';
        el.querySelector('[data-ai="agents"]').setAttribute('aria-expanded', 'true');
      } else {
        pops.plus.innerHTML = (c.attach.files ? '<button class="aipopi" data-ai="file">' + IC_FILE + '<span class="grow">' + esc(t('ai.plus.file')) + '</span></button><button class="aipopi" data-ai="photo">' + IC_PHOTO + '<span class="grow">' + esc(t('ai.plus.photo')) + '</span></button>' : '') +
          (c.attach.links ? '<button class="aipopi" data-ai="link">' + IC_LINK + '<span class="grow">' + esc(t('ai.plus.link')) + '</span></button>' : '');
        el.querySelector('[data-ai="plus"]').setAttribute('aria-expanded', 'true');
      }
      pops[k].hidden = false;
    };
    // область доступа по кругу: не видит → смотрит → правит (у «только чтение» областей — не видит ↔ смотрит); без права на правку «Применять сразу» гаснет
    const cycleSeen = (cat) => {
      const vals = LEVELS[cat]; if (!vals) return;
      const c = app.ai.cfg(), from = c.access[cat] || 'none', to = vals[(vals.indexOf(from) + 1) % vals.length];
      const r = app.ai.save({ access: { [cat]: to } });
      if (r.access.songs !== 'write' && r.access.media !== 'write' && r.auto) app.ai.save({ auto: false });
      log('ai', 'доступ из чата: ' + cat + ' ' + from + ' → ' + to, 'i');
      draw();
    };
    el.addEventListener('click', (e) => {
      const ag = e.target.closest('[data-ag]'), agAdd = e.target.closest('[data-ag-add]');
      if (ag) { const ok = app.ai.selectAgent(ag.dataset.ag); log('ai', 'агент выбран из чата: ' + (ok ? 'да' : 'нет'), ok ? 'i' : 'w'); closePops(); drawBrand(); draw(); return; }
      if (agAdd) { closePops(); import('./aiconnect.js').then((m) => m.openConnect(app, { add: true, onSettings, onOpenChat: () => { drawBrand(); draw(); } })).catch((err) => { log('ai', 'мастер подключения не открылся: ' + String((err && err.message) || err).slice(0, 100), 'w'); toast(t('ai.st.failed')); }); return; }
      const b = e.target.closest('[data-ai]');
      if (!b) { if (!e.target.closest('[data-aipop]')) closePops(); return; }
      const a = b.dataset.ai;
      if (a !== 'plus' && a !== 'agents' && a !== 'file' && a !== 'photo' && a !== 'link') closePops();
      if (a === 'send') send();
      else if (a === 'plus') openPop('plus');
      else if (a === 'seen') cycleSeen(b.dataset.cat);
      else if (a === 'file') { closePops(); fin.click(); }
      else if (a === 'photo') { closePops(); fph.click(); }
      else if (a === 'link') { closePops(); linkOpen = !linkOpen; drawAtt(); const i = el.querySelector('[data-ailink]'); if (i) i.focus(); }
      else if (a === 'linkgo') {
        const i = el.querySelector('[data-ailink]'), v = i && i.value.trim(); if (!v) return;
        if (atts.length + reading >= LIMITS.files) { toast(t('ai.att.err.many', { n: LIMITS.files })); return; }
        reading++; drawAtt(); toast(t('ai.att.opening'));
        app.ai.attachUrl(v).then((a2) => { atts.push(a2); linkOpen = false; }).catch(attErr).finally(() => { reading--; drawAtt(); draw(); });
      }
      else if (a === 'rm') { atts = atts.filter((x) => x.id !== b.dataset.id); drawAtt(); draw(); }
      else if (a === 'apply') chat.apply(b.dataset.m, b.dataset.p).then((ok) => { if (!ok) { log('ai', 'правка из чата не применена (предложение ' + b.dataset.p + ')', 'w'); toast(t('ai.st.failed')); } });
      else if (a === 'reject') chat.reject(b.dataset.m, b.dataset.p);
      else if (a === 'undo') { if (chat.undo(b.dataset.m, b.dataset.p)) toast(t('ai.undone')); }
      else if (a === 'retry') { chat.dismissError(); ta.value = draft; grow(); send(); }
      else if (a === 'dismiss') chat.dismissError();
      else if (a === 'why') import('./aidiag.js').then((m) => m.openDiag(app));
      else if (a === 'settings') onSettings();
      else if (a === 'agents') openPop('ag');
      else if (a === 'chats') chatsSheet();
      else if (a === 'chip') { ta.value = b.dataset.t || ''; grow(); ta.focus(); }
      else if (a === 'copyprompt') {
        const v = ta.value.trim() || (rec ? t('ai.task.chords.tz') : t('ai.studio.chip1'));
        copyText(chat.buildPrompt(v)).then((ok) => toast(t(ok ? 'ai.studio.copied' : 'ai.studio.copyFail')));
      }
      else if (a === 'paste') pasteSheet();
      else if (a === 'qcopy') { const txt = chat.answerQuery(b.dataset.m, b.dataset.p); if (txt) copyText(txt).then((ok) => toast(t(ok ? 'ai.studio.qcopied' : 'ai.studio.copyFail'))); }
    });
    // Чаты: каждый — своя история и свой агент; новый чат — чистая лента (слово автора 27.11.2026)
    const reopen = () => { main.close(); setTimeout(() => openChat(app, { onSettings, studio, rec }), 260); };
    const chatsSheet = () => {
      const agentOf = (m) => { const l = app.ai.agents(), i = l.findIndex((a) => a.id === m.agent); return i < 0 ? '' : agentLabel(l[i], i); };
      const rows = () => app.ai.chats().map((m) => '<div class="cell aicrow' + (m.id === app.ai.chatId ? ' cur' : '') + '"><button class="grow aicpick" data-cid="' + m.id + '"><b>' + esc(m.title || t('ai.chat.untitled')) + '</b>' + (m.id === app.ai.chatId ? ' ✓' : '') + '<span class="psub">' + esc([agentOf(m), new Date(m.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })].filter(Boolean).join(' · ')) + '</span></button>' +
        '<button class="ic sm" data-cdel="' + m.id + '" aria-label="' + esc(t('ai.chat.del')) + '">✕</button></div>').join('');
      const csh = sheet(() => snav(t('ai.chats')) + '<div class="group">' + rows() + '</div><div class="group"><button class="cell act" data-cnew>' + esc(t('ai.chat.new')) + '</button></div>', (pe, sh) => {
        pe.addEventListener('click', async (e) => {
          const pk = e.target.closest('[data-cid]'), dl = e.target.closest('[data-cdel]');
          if (pk) { if (pk.dataset.cid !== app.ai.chatId) { app.ai.useChat(pk.dataset.cid); csh.close(); reopen(); } else csh.close(); }
          else if (e.target.closest('[data-cnew]')) { app.ai.newChat(); csh.close(); reopen(); }
          else if (dl) { if (await confirm(t('ai.chat.del'), t('ai.chat.delAsk'), t('ai.chat.delYes'))) { const wasCur = dl.dataset.cdel === app.ai.chatId; app.ai.deleteChat(dl.dataset.cdel); if (wasCur) { csh.close(); reopen(); } else sh.update(); } }
        });
      });
    };
    // вставка ответа любой нейросети: текстовое поле (системное меню «Вставить» работает всегда), разбор — как у обычного ответа
    const pasteSheet = () => {
      sheet(() => snav(t('ai.studio.paste'), { right: '<button class="link b r" data-pgo>' + esc(t('ai.studio.parse')) + '</button>' }) + '<p class="ftr" style="margin-top:0">' + esc(t('ai.studio.pasteHint')) + '</p><div class="group"><textarea class="inp left" data-pta rows="9" style="width:100%;min-height:180px" aria-label="' + esc(t('ai.studio.paste')) + '"></textarea></div>', (pe, psh) => {
        pe.addEventListener('click', (e) => {
          if (!e.target.closest('[data-pgo]')) return;
          const r = chat.addReply(pe.querySelector('[data-pta]').value);
          if (!r.ok) { toast(t('ai.studio.pasteEmpty')); return; }
          psh.close(); toast(t(r.n ? 'ai.studio.parsed' : 'ai.studio.noBlock'));
        });
      });
    };
    fin.addEventListener('change', () => { const fs = [...fin.files]; fin.value = ''; addFiles(fs); });
    fph.addEventListener('change', () => { const fs = [...fph.files]; fph.value = ''; addFiles(fs); });
  }, { onClose: () => { if (off) off(); if (offVV) offVV(); if (rec && app.aiFocus && app.aiFocus.rec === rec) app.aiFocus = null; } });
}
