// Планы занятия на экране «Песни» и в занятии (слово автора 13.11.2026). Логика — src/core/routine.js.
// Список: строка плана — касание правит, ▶ начинает занятие по плану. Правка — шторка: название и пункты (название,
// минуты, инструмент, песня, темп), ↑ ↓ — порядок, × — убрать пункт. При начале свободного занятия, если планы есть, —
// выбор «Свободно» или план (план из расписания на это время — первым).
import { t, tn } from '../../i18n/index.js';
import { esc, sheet, snav, toast, confirm } from '../../ui/index.js';
import { modules } from '../../modules/index.js';
import { moduleName } from '../modules.js';
import { activeSongs } from '../library.js';
import { routinesOf, routineById, saveRoutine, removeRoutine, totalMin, example, slotRoutine } from '../routine.js';
import { familiesFor, VARIANTS, templateMin } from '../routinetemplates.js';
import { WARM_IC, WARM_KINDS } from './warmup.js';

const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
const tools = () => modules.filter((m) => !m.tab && !m.inner && m.session !== false && m.id !== 'timer');
const toolName = (id) => { const m = modules.find((x) => x.id === id); return m ? moduleName(m) : ''; };
const sumText = (r) => t('rt.sum', { s: tn('rt.steps', r.items.length), m: totalMin(r) });

// Раздел на экране «Песни»
export function routinesHTML(app) {
  const st = app.store.state.settings, list = routinesOf(st);
  if (st.toolsOnly) return '';
  return '<div class="hdr rthdr"><span>' + t('rt.title') + '</span><span class="hdrr"><button class="link" data-act="rtTpl">' + t('rt.tpl') + '</button><button class="link" data-act="rtNew">' + t('rt.new') + '</button></span></div>' +
    (list.length ? '<div class="group rtlist">' + list.map((r) => '<div class="cell rtrow"><button class="grow rtopen" data-rt="' + esc(r.id) + '"><b>' + esc(r.title || t('rt.untitled')) + '</b><span class="st l2">' + esc(sumText(r)) + '</span></button>' +
      '<button class="rtplay" data-rtgo="' + esc(r.id) + '" aria-label="' + esc(t('rt.start', { title: r.title || t('rt.untitled') })) + '">' + PLAY + '</button></div>').join('') + '</div>'
      : '<div class="group"><div class="cellcol rtempty">' + (app.store.songs().length ? '' : '<span class="l2">' + t('rt.empty') + '</span>') + '<div class="rtex">' + familiesFor((st.profile || {}).instruments).slice(0, 3).map((f) => '<button class="btn sm" data-rtex="' + f + '">' + t('rt.fam.' + f) + '</button>').join('') + '<button class="btn sm" data-act="rtTpl">' + t('rt.tpl') + '</button></div></div></div>');
}

// Нажатия раздела; true — нажатие его
export function routinesClick(app, e, render) {
  const g = (s) => e.target.closest(s);
  let b;
  if (g('[data-act="rtNew"]')) { routineEditor(app, null, render); return true; }
  if (g('[data-act="rtTpl"]')) { templatesSheet(app, render); return true; }
  if ((b = g('[data-rt]'))) { routineEditor(app, b.dataset.rt, render); return true; }
  if ((b = g('[data-rtgo]'))) { app.startSession('free', null, null, { routine: b.dataset.rtgo }); return true; }
  if ((b = g('[data-rtex]'))) {
    const r = saveRoutine(app.store.state.settings, example(b.dataset.rtex, t));
    app.store.settingsChanged(); render();
    if (r) routineEditor(app, r.id, render);
    return true;
  }
  return false;
}

// Заготовки: по семействам инструментов (свои — первыми); выбранная копируется в планы и сразу открывается на правку
export function templatesSheet(app, render) {
  const st = app.store.state.settings, fams = familiesFor((st.profile || {}).instruments);
  const api = sheet(() => snav(t('rt.tplTitle'), { right: '<span></span>' }) +
    fams.map((f) => '<div class="hdr">' + esc(t('rt.fam.' + f)) + '</div><div class="group">' + VARIANTS.map((v) => '<button class="cell rtrow" data-rtex="' + f + '.' + v + '"><span class="grow"><b>' + esc(t('rt.var.' + v)) + '</b><span class="st l2">' + esc(t('rt.tplMin', { m: templateMin(f, v) })) + '</span></span></button>').join('') + '</div>').join(''),
  (el, sh) => el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rtex]'); if (!b) return;
    const r = saveRoutine(st, example(b.dataset.rtex, t));
    app.store.settingsChanged(); api.close(); render && render();
    if (r) routineEditor(app, r.id, render);
  }));
  return api;
}

// Правка плана
export function routineEditor(app, id, done) {
  const st = app.store.state.settings, src = id ? routineById(st, id) : null;
  const d = src ? JSON.parse(JSON.stringify(src)) : { title: '', items: [{ title: '', min: 10 }] };
  const songs = activeSongs(app.store.songs(), d.items.map((x) => x.songId)).slice().sort((a, b) => a.title.localeCompare(b.title));
  const opt = (v, label, cur) => '<option value="' + esc(v) + '"' + (v === (cur || '') ? ' selected' : '') + '>' + esc(label) + '</option>';
  const row = (x, i) => '<div class="group rtitem" data-i="' + i + '"><div class="cell"><span class="rtn num">' + (i + 1) + '</span><input class="inp grow" data-f="title" maxlength="60" value="' + esc(x.title || '') + '" placeholder="' + esc(t('rt.itemPh')) + '" aria-label="' + esc(t('rt.itemPh')) + '">' +
    '<input class="inp num rtmin" data-f="min" type="number" inputmode="numeric" min="1" max="180" value="' + x.min + '" aria-label="' + esc(t('rt.min')) + '"><span class="l2">' + t('rt.minShort') + '</span></div>' +
    '<div class="cell rtopts"><select class="sortsel" data-f="tool" aria-label="' + esc(t('rt.tool')) + '">' + opt('', t('rt.noTool'), x.tool) + tools().map((m) => opt(m.id, moduleName(m), x.tool)).join('') + '</select>' +
    (songs.length ? '<select class="sortsel" data-f="songId" aria-label="' + esc(t('rt.song')) + '">' + opt('', t('rt.noSong'), x.songId) + songs.map((s) => opt(s.id, s.title, x.songId)).join('') + '</select>' : '') +
    '</div>' +
    '<div class="cell rtact"><button class="ic sm plain" data-mv="-1" aria-label="' + esc(t('rt.up')) + '"' + (i ? '' : ' disabled') + '>↑</button><button class="ic sm plain" data-mv="1" aria-label="' + esc(t('rt.down')) + '"' + (i < d.items.length - 1 ? '' : ' disabled') + '>↓</button>' +
    '<input class="inp num rtbpm" data-f="bpm" type="number" inputmode="numeric" min="20" max="400" value="' + (x.bpm || '') + '" placeholder="' + esc(t('rt.bpmPh')) + '" aria-label="' + esc(t('rt.bpm')) + '"><span class="l2">bpm</span>' +
    '<span class="grow"></span><button class="link danger" data-rm aria-label="' + esc(t('rt.remove')) + '">' + t('rt.remove') + '</button></div></div>';
  const api = sheet(() => snav(t(id ? 'rt.edit' : 'rt.new'), { left: '<button class="link l" data-close>' + t('ui.cancel') + '</button>', right: '<button class="link b r" data-rtsave>' + t('ui.save') + '</button>' }) +
    '<div class="group"><label class="cell"><input class="inp grow" data-rtt maxlength="60" value="' + esc(d.title) + '" placeholder="' + esc(t('rt.titlePh')) + '" style="border:0;background:none;font-size:17px" aria-label="' + esc(t('rt.titlePh')) + '"></label></div>' +
    '<div class="hdr">' + esc(t('rt.items')) + ' · ' + esc(t('rt.total', { m: d.items.reduce((a, x) => a + (+x.min || 0), 0) })) + '</div>' + d.items.map(row).join('') +
    '<div class="group"><button class="cell act" data-add>' + t('rt.addItem') + '</button></div>' +
    (id ? '<div class="group" style="margin-top:16px"><button class="cell danger center" data-del>' + t('rt.delete') + '</button></div>' : '') +
    '<p class="ftr">' + t('rt.hint') + '</p>',
  (el) => {
    const sync = () => {
      d.title = el.querySelector('[data-rtt]').value;
      el.querySelectorAll('.rtitem').forEach((g) => { const x = d.items[+g.dataset.i]; g.querySelectorAll('[data-f]').forEach((f) => { x[f.dataset.f] = f.value; }); });
    };
    el.addEventListener('click', (e) => {
      const it = e.target.closest('.rtitem'), i = it ? +it.dataset.i : -1;
      if (e.target.closest('[data-add]')) { sync(); if (d.items.length < 20) d.items.push({ title: '', min: 10 }); api.update(); return; }
      if (e.target.closest('[data-rm]') && i >= 0) { sync(); d.items.splice(i, 1); if (!d.items.length) d.items.push({ title: '', min: 10 }); api.update(); return; }
      const mv = e.target.closest('[data-mv]');
      if (mv && i >= 0) { sync(); const j = i + +mv.dataset.mv; if (j >= 0 && j < d.items.length) { [d.items[i], d.items[j]] = [d.items[j], d.items[i]]; api.update(); } return; }
      if (e.target.closest('[data-rtsave]')) {
        sync();
        d.items.forEach((x) => { if (!x.title) x.title = toolName(x.tool) || (songs.find((s) => s.id === x.songId) || {}).title || ''; });
        const r = saveRoutine(st, d);
        if (!r) { toast(t('rt.emptyErr')); return; }
        app.store.settingsChanged(); api.close(); if (done) done(r);
        return;
      }
      if (e.target.closest('[data-del]')) confirm(t('rt.delete'), t('rt.delText'), t('rt.delete')).then((ok) => { if (!ok) return; removeRoutine(st, id); app.store.settingsChanged(); api.close(); if (done) done(null); });
    });
  });
}

// Выбор при начале свободного занятия: cb(id плана | null). Нет планов — сразу cb(null)
export function pickRoutine(app, cb) {
  const st = app.store.state.settings, list = routinesOf(st);
  if (!list.length || st.toolsOnly) { cb(null); return; }
  const now = slotRoutine(st), order = now ? [routineById(st, now), ...list.filter((r) => r.id !== now)] : list;
  const api = sheet(() => snav(t('rt.pick'), { right: '<span></span>' }) +
    '<div class="group"><button class="cell act rtfree" data-pk="">' + PLAY + '<span class="grow">' + t('rt.free') + '</span></button></div>' +
    '<div class="hdr">' + t('rt.title') + '</div><div class="group">' + order.map((r) => '<button class="cell rtrow" data-pk="' + esc(r.id) + '"><span class="grow"><b>' + esc(r.title || t('rt.untitled')) + '</b><span class="st l2">' + esc(sumText(r)) + (r.id === now ? ' · ' + t('rt.now') : '') + '</span></span>' + PLAY + '</button>').join('') + '</div>',
  (el, sh) => el.addEventListener('click', (e) => { const b = e.target.closest('[data-pk]'); if (!b) return; api.close(); cb(b.dataset.pk || null); }));
  return api;
}

// Одна шторка перед свободным занятием (разбор экранов 14.12.2026; раньше — до двух подряд: разминка, потом план):
// большая «Свободно», ряд из четырёх разминок, список планов. Одно касание — и играешь. warm — предлагать разминку,
// plans — предлагать планы. cb({ warm, routine }); закрыть окно при разминке — свободное занятие, как и прежде
// («Пропустить» разминки), без разминки — отмена
export function startChoice(app, { warm, plans }, cb) {
  const st = app.store.state.settings, list = plans && !st.toolsOnly ? routinesOf(st) : [];
  const now = list.length ? slotRoutine(st) : null, order = now ? [routineById(st, now), ...list.filter((r) => r.id !== now)] : list;
  let done = false;
  const pick = (r) => { if (done) return; done = true; cb(r); };
  sheet(() => snav(t('ses.how')) +
    '<div class="group"><button class="cell act rtfree scfree" data-pk="" data-warm="">' + PLAY + '<span class="grow">' + t('rt.free') + '</span></button></div>' +
    (warm ? '<div class="hdr">' + t('warm.title') + '</div><div class="scwarm" role="group" aria-label="' + esc(t('warm.title')) + '">' + WARM_KINDS.map((k) => '<button type="button" class="scw" data-warm="' + k + '"><span class="ticon">' + WARM_IC[{ chromatic: 'chrom', scale: 'scale', seq: 'seq', arp: 'arp' }[k]] + '</span><span>' + esc(t('warm.' + k)) + '</span></button>').join('') + '</div>' : '') +
    (order.length ? '<div class="hdr">' + t('rt.title') + '</div><div class="group">' + order.map((r) => '<button class="cell rtrow" data-pk="' + esc(r.id) + '"><span class="grow"><b>' + esc(r.title || t('rt.untitled')) + '</b><span class="st l2">' + esc(sumText(r)) + (r.id === now ? ' · ' + t('rt.now') : '') + '</span></span>' + PLAY + '</button>').join('') + '</div>' : ''),
  (el, sh) => el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-warm], [data-pk]'); if (!b) return; // «Свободно» несёт оба пустых значения
    const r = { warm: b.dataset.warm || null, routine: b.dataset.pk || null };
    pick(r); sh.close();
  }), { onClose: () => { if (warm) pick({ warm: null, routine: null }); } });
}

// Выбор плана для занятия в расписании (slotSheet в plan.js): строки <select>
export const routineOptions = (st, cur) => '<option value="">' + esc(t('rt.none')) + '</option>' + routinesOf(st).map((r) => '<option value="' + esc(r.id) + '"' + (r.id === cur ? ' selected' : '') + '>' + esc(r.title || t('rt.untitled')) + '</option>').join('');
