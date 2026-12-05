// Сет-листы: редактор (состав, порядок, быстрый выбор из библиотеки), история и выбор сет-листа (слово автора 29.11.2026).
// Один редактор на сцену, календарь и библиотеку: setlistEditor. Сет-лист — событие календаря с песнями; формат данных
// не меняется (ev.songs, ev.stage[songId]); логика без DOM — src/core/setlists.js. Стили — src/styles/setlists.css.
import { t, tn, getLang } from '../../i18n/index.js';
import { esc, sheet, snav, toast, confirm } from '../../ui/index.js';
import { dragSort } from '../../ui/hold.js';
import { isDesk } from '../../ui/desk.js';
import { ensureCal, liveEvents, newEvent, saveEvent, kindOf } from '../calendar.js';
import { itemOf, keysLine, pickPatch, setItem, TR_MAX, WORK, workEvent } from '../stage.js';
import { keyChips } from './keychips.js';
import { keyLabel } from '../../music/transpose.js';
import { dayKey, pad2 } from '../time.js';
import * as SL from '../setlists.js';

const fmtDur = (sec) => Math.floor(sec / 60) + ':' + String(Math.round(sec % 60)).padStart(2, '0');
const IC = {
  check: '<svg viewBox="0 0 16 16"><path d="M3 8.5 6.5 12 13 4.5"/></svg>',
  grip: '<svg viewBox="0 0 24 24"><path d="M5 8h14M5 12h14M5 16h14"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 14.5l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9.5l6 6 6-6"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
};
const audioFiles = (app) => (app.files ? app.files.list('audio').filter((r) => !r.stem && !r.show) : []);
const lang = () => { try { return getLang() || 'ru'; } catch { return 'ru'; } };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const whenTxt = (ts) => {
  const d = new Date(ts), y = d.getFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString(lang(), { weekday: 'short', day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}) }) + ', ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
};
const monthTxt = (ts) => cap(new Date(ts).toLocaleDateString(lang(), { month: 'long', year: 'numeric' }));
const fromDT = (ds, ts = '00:00') => {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(ds || ''), n = /^(\d\d):(\d\d)/.exec(ts || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3], n ? +n[1] : 0, n ? +n[2] : 0).getTime() : null;
};
const hm = (ts) => pad2(new Date(ts).getHours()) + ':' + pad2(new Date(ts).getMinutes());
const sumText = (sm) => tn('sl.nSongs', sm.n) + (sm.n ? ' · ' + t('sl.min', { n: sm.minutes }) + (sm.keys.length ? ' · ' + t('sl.keys') + ' ' + sm.keys.join(' ') : '') : '');
const typing = (x) => !!x && (/^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName) || x.isContentEditable);

/* ---------- редактор ---------- */

// evId — событие; null — новый сет-лист (в календарь попадает с первой правкой). opts: songs — сразу добавить песни,
// onChange(id) — после каждой правки, onClose() — когда окно закрыто
export function setlistEditor(app, evId = null, opts = {}) {
  const { songs: preset = [], onChange = () => {}, onClose = () => {} } = opts;
  const store = app.store, c = ensureCal(store.state, t);
  let draft = null, root = null;
  if (!evId) {
    draft = newEvent(Date.now(), Date.now(), { kind: kindOf(c, 'concert') ? 'concert' : (c.kinds[0] || {}).id || 'rehearsal', songs: [], stage: {} });
    SL.addSongs(draft, preset, (id) => !!store.songById(id));
  }
  const ev = () => (evId ? liveEvents(store.state).find((e) => e.id === evId) || null : draft);
  const save = () => { const e = ev(); if (!e) return; saveEvent(store, e); if (!evId) { evId = e.id; draft = null; } onChange(e.id); };
  if (draft && draft.songs.length) save();
  const S = { tab: (ev().songs || []).length ? 'set' : 'lib', q: '', genre: '', key: '', week: false, sel: new Set(), selAnchor: '', open: '', meta: !evId || !(ev().title) };
  const weekIds = SL.weekSongIds(store.state, Date.now(), 7, evId || '');
  const shown = () => SL.filterSongs(store.activeSongs(), { q: S.q, genre: S.genre, key: S.key, ids: S.week ? weekIds : null });
  const free = (list, e) => list.filter((s) => !(e.songs || []).includes(s.id));
  const played = (id) => SL.playedStats(store.state, id).count;

  const stp = (k, v, lab, dis = false) => '<span class="stepper"><button type="button" data-slst="' + k + '" data-d="-1" aria-label="' + esc(lab + ' −') + '"' + (dis ? ' disabled' : '') + '>−</button><b class="num sgv">' + v + '</b>' +
    '<button type="button" data-slst="' + k + '" data-d="1" aria-label="' + esc(lab + ' +') + '"' + (dis ? ' disabled' : '') + '>+</button></span>';
  const line = (lab, right, sub = '') => '<div class="slcell"><span class="grow">' + esc(lab) + (sub ? '<span class="bksub">' + esc(sub) + '</span>' : '') + '</span>' + right + '</div>';

  const metaHTML = (e) => {
    const k = kindOf(c, e.kind);
    if (!S.meta) return '<button class="slhead" data-slmeta aria-expanded="false"><b>' + esc(e.title || (k ? k.name : t('sl.new'))) + '</b><span>' + esc(whenTxt(e.start) + (k ? ' · ' + k.name : '')) + '</span></button>';
    return '<div class="group slmeta"><label class="cell"><input class="inp left" data-slf="title" maxlength="80" placeholder="' + esc(t('sl.titlePh')) + '" aria-label="' + esc(t('sl.titlePh')) + '" value="' + esc(e.title || '') + '"></label>' +
      '<div class="cell cdtrow"><span class="grow">' + esc(t('sl.date')) + '</span><input type="date" class="cin" data-slf="date" value="' + dayKey(e.start) + '" aria-label="' + esc(t('sl.date')) + '"><input type="time" class="cin" data-slf="time" value="' + hm(e.start) + '" aria-label="' + esc(t('sl.time')) + '"></div>' +
      '<div class="cellcol"><div class="pickrow" role="group" aria-label="' + esc(t('sl.kind')) + '">' + c.kinds.filter((x) => !x.task).map((x) => '<button type="button" class="lchip pick ck' + (e.kind === x.id ? ' on' : '') + '" data-slk="' + x.id + '" aria-pressed="' + (e.kind === x.id) + '" style="--c:' + x.color + ';--t:#fff">' + esc(x.name) + '</button>').join('') + '</div></div>' +
      '<button class="cell act center" data-slmeta>' + esc(t('ui.done')) + '</button></div>';
  };
  const rowHTML = (s, i, e, n) => {
    const it = itemOf(e, s, audioFiles(app)), open = S.open === s.id;
    const sub = [keysLine(it), it.bpm ? it.bpm + ' bpm' : '', it.dur ? fmtDur(it.dur) : '', it.note].filter(Boolean).join(' · ');
    const panel = open ? '<div class="slx">' + (it.keys.length > 1 ? '<div class="slcell"><div class="pickrow" role="group" aria-label="' + esc(t('stage.keyOf')) + '">' + keyChips(it, 'data-slkp') + '</div></div>' : '') + line(t('stage.tr'), stp('tr', (it.trUser > 0 ? '+' : '') + it.trUser, t('stage.tr'), !it.srcKey), it.key ? keyLabel(it.key) : t('stage.noKey')) +
      line(t('stage.capo'), stp('capo', s.capo ? s.capo : '—', t('stage.capo'))) + line(t('stage.bpm'), stp('bpm', it.bpm || '—', t('stage.bpm'))) + line(t('stage.dur'), stp('dur', fmtDur(it.dur), t('stage.dur'))) +
      '<label class="slcell"><input class="inp left" data-slnote maxlength="300" placeholder="' + esc(t('stage.notePh')) + '" aria-label="' + esc(t('stage.noteHdr')) + '" value="' + esc(it.note) + '"></label>' +
      '<div class="slacts"><button type="button" class="btn" data-slmv="-1"' + (i ? '' : ' disabled') + ' aria-label="' + esc(t('stage.up')) + '">' + IC.up + '</button>' +
      '<button type="button" class="btn" data-slmv="1"' + (i < n - 1 ? '' : ' disabled') + ' aria-label="' + esc(t('stage.down')) + '">' + IC.down + '</button>' +
      '<button type="button" class="btn danger grow" data-slrm>' + esc(t('sl.remove')) + '</button></div><button type="button" class="link slmore" data-slall>' + esc(t('sl.more')) + '</button></div>' : '';
    return '<div class="slrow' + (open ? ' open' : '') + '" data-slrow="' + esc(s.id) + '"><button class="slmain" data-slopen="' + esc(s.id) + '" aria-expanded="' + open + '"><span class="num sgn">' + (i + 1) + '</span>' +
      '<span class="grow"><b>' + esc(s.title) + '</b><span class="bksub">' + esc(sub || t('stage.nothing')) + '</span></span><i class="slgrip" aria-hidden="true">' + IC.grip + '</i></button>' + panel + '</div>';
  };
  const setHTML = (e) => {
    const L = (e.songs || []).map((id) => store.songById(id)).filter(Boolean);
    return '<div class="slset">' + metaHTML(e) + (L.length ? '<div class="slrows" role="list" aria-label="' + esc(t('sl.edit')) + '">' + L.map((s, i) => rowHTML(s, i, e, L.length)).join('') + '</div>' +
      '<div class="slgo"><button class="btn fill" data-slgo>' + esc(t('stage.go')) + '</button><button class="btn" data-slsend>' + esc(t('share.title')) + '</button>' +
      (isDesk() && L.length > 1 ? '<button class="btn" data-slsame>' + esc(t('dsk.same')) + '</button>' : '') + '<button class="btn" data-slcopy>' + esc(t('sl.copyShort')) + '</button></div>'
      : '<p class="ftr slempty">' + esc(t('sl.empty')) + '</p>') + '</div>';
  };
  const chipsHTML = () => {
    const all = store.activeSongs(), g = SL.genresOf(all), k = SL.keysOfSongs(all);
    const chip = (attr, val, on, label) => '<button type="button" class="lchip pick ck' + (on ? ' on' : '') + '" ' + attr + '="' + esc(val) + '" aria-pressed="' + on + '" style="--c:var(--tint);--t:var(--on-tint)">' + esc(label) + '</button>';
    return (weekIds.size ? chip('data-slw', '1', S.week, t('sl.week')) : '') + g.map((x) => chip('data-slg', x, S.genre === x, x)).join('') + (g.length && k.length ? '<i class="slsepc" aria-hidden="true"></i>' : '') + k.map((x) => chip('data-slkey', x, S.key === x, x)).join('');
  };
  const barHTML = (e) => {
    const list = shown(), fr = free(list, e);
    return '<button class="link" data-slall1' + (fr.length ? '' : ' disabled') + '>' + esc(t('sl.allShown', { n: fr.length })) + '</button><button class="link" data-slnone' + (S.sel.size ? '' : ' disabled') + '>' + esc(t('sl.none')) + '</button>' +
      '<b class="selt" aria-live="polite">' + esc(t('sl.picked', { n: S.sel.size })) + '</b>';
  };
  const listHTML = (e) => {
    const list = shown();
    if (!list.length) return '<p class="ftr slempty">' + esc(t('sl.noSongs')) + '</p>';
    return list.slice(0, 600).map((s) => {
      const inn = (e.songs || []).includes(s.id), on = S.sel.has(s.id), n = played(s.id);
      const sub = [s.artist, s.key, s.targetBpm || s.currentBpm ? (s.targetBpm || s.currentBpm) + ' bpm' : ''].filter(Boolean).join(' · ');
      return '<button class="slsong' + (inn ? ' in' : on ? ' on' : '') + '" data-slsong="' + esc(s.id) + '" role="checkbox" aria-checked="' + (inn || on) + '"' + (inn ? ' aria-disabled="true"' : '') + '><i class="slbox">' + IC.check + '</i>' +
        '<span class="grow"><b>' + esc(s.title) + '</b>' + (sub ? '<span class="bksub">' + esc(sub) + '</span>' : '') + '</span>' + (inn ? '<span class="slin">' + esc(t('sl.inSet')) + '</span>' : n ? '<span class="slplayed num" title="' + esc(tn('sl.times', n)) + '">×' + n + '</span>' : '') + '</button>';
    }).join('');
  };
  const footHTML = (e) => {
    const sm = SL.summary(e, store.songById, audioFiles(app));
    return '<div class="slsum" aria-live="polite">' + esc(sumText(sm)) + '</div>' + (S.sel.size ? '<button class="btn fill" data-sladd>' + esc(t('sl.addN', { n: S.sel.size })) + '</button>' : '');
  };
  const libHTML = (e) => '<div class="sllib"><label class="search slsearch"><svg viewBox="0 0 16 16"><circle cx="7" cy="7" r="5"/><path d="m11 11 3.5 3.5"/></svg><input type="search" data-slq placeholder="' + esc(t('sl.search')) + '" aria-label="' + esc(t('sl.search')) + '" value="' + esc(S.q) + '"></label>' +
    '<div class="slchips" data-slchips>' + chipsHTML() + '</div><div class="slbar" data-slbar>' + barHTML(e) + '</div><div class="sllist" data-sllist role="group" aria-label="' + esc(t('sl.lib')) + '">' + listHTML(e) + '</div></div>';

  const body = () => {
    const e = ev();
    if (!e) return snav(t('sl.edit'));
    const n = (e.songs || []).filter((id) => store.songById(id)).length;
    return snav(t('sl.edit')) + '<div class="sled dset" data-tab="' + S.tab + '"><div class="sltabs" role="tablist"><button class="sltab' + (S.tab === 'set' ? ' on' : '') + '" role="tab" aria-selected="' + (S.tab === 'set') + '" data-sltab="set">' + esc(t('sl.tabSet')) + ' · ' + n + '</button>' +
      '<button class="sltab' + (S.tab === 'lib' ? ' on' : '') + '" role="tab" aria-selected="' + (S.tab === 'lib') + '" data-sltab="lib">' + esc(t('sl.tabLib')) + '</button></div>' + setHTML(e) + libHTML(e) + '</div>' +
      '<div class="slfoot" data-slfoot>' + footHTML(e) + '</div>';
  };

  sheet(body, (el, sh) => {
    root = el;
    if (isDesk()) el.classList.add('wide');
    el.classList.add('sleditor');
    const q = (s) => el.querySelector(s);
    const paintLib = () => {
      const e = ev(); if (!e || !q('[data-sllist]')) return;
      q('[data-slchips]').innerHTML = chipsHTML(); q('[data-slbar]').innerHTML = barHTML(e); q('[data-sllist]').innerHTML = listHTML(e); q('[data-slfoot]').innerHTML = footHTML(e);
    };
    const paintFoot = () => { const e = ev(); if (e && q('[data-slfoot]')) q('[data-slfoot]').innerHTML = footHTML(e); };
    const addSel = () => {
      const e = ev(); if (!e || !S.sel.size) return;
      const n = SL.addSongs(e, [...S.sel], (id) => !!store.songById(id));
      S.sel.clear(); S.selAnchor = '';
      save(); toast(t('sl.added', { n })); sh.update();
    };
    const ids = () => free(shown(), ev() || { songs: [] }).map((s) => s.id);
    // правка полей: название, дата, время
    const flush = () => {
      const e = ev(); if (!e || !el.isConnected) return;
      const ti = q('[data-slf="title"]'), da = q('[data-slf="date"]'), tm = q('[data-slf="time"]'), nt = q('[data-slnote]');
      let dirty = false;
      if (ti && ti.value.trim() !== (e.title || '')) { e.title = ti.value.trim(); dirty = true; }
      if (da && tm) { const at = fromDT(da.value, tm.value); if (at != null && at !== e.start) { const len = Math.max(0, (e.end || e.start) - e.start) || 3600000; e.start = at; e.end = at + len; dirty = true; } }
      if (nt && S.open) { const v = nt.value.trim(), cur = (((e.stage || {})[S.open]) || {}).note || ''; if (v !== cur) { setItem(e, S.open, { note: v || null }); dirty = true; } }
      if (dirty) save();
      return dirty;
    };
    el.addEventListener('change', (ev2) => { if (ev2.target.matches('[data-slf], [data-slnote]')) { if (flush() && ev2.target.matches('[data-slf="date"], [data-slf="time"]')) sh.update(); } });
    el.addEventListener('input', (ev2) => { if (ev2.target.matches('[data-slq]')) { S.q = ev2.target.value; paintLib(); } });
    el.addEventListener('click', (ev2) => {
      const e = ev();
      if (!e) return;
      const g = (s) => ev2.target.closest(s);
      let b;
      // название задано — поля даты и типа сворачиваются, чтобы состав был на виду
      const fold = () => { flush(); if (S.meta && ev().title) S.meta = false; };
      if ((b = g('[data-sltab]'))) { fold(); S.tab = b.dataset.sltab; sh.update(); return; }
      if (g('[data-slmeta]')) { flush(); S.meta = !S.meta; sh.update(); return; }
      if ((b = g('[data-slk]'))) { flush(); e.kind = b.dataset.slk; save(); sh.update(); return; }
      if ((b = g('[data-slopen]'))) { fold(); S.open = S.open === b.dataset.slopen ? '' : b.dataset.slopen; sh.update(); return; }
      if ((b = g('[data-slst]'))) {
        const s = store.songById(S.open); if (!s) return;
        const it = itemOf(e, s, audioFiles(app)), d = +b.dataset.d, big = ev2.shiftKey;
        if (b.dataset.slst === 'capo') { const v = Math.max(0, Math.min(7, (+s.capo || 0) + d)); if (v) s.capo = v; else delete s.capo; s.updatedAt = store.now(); store.save(); } // капо — свойство песни (как в «Тексте и аккордах»)
        else if (b.dataset.slst === 'bpm') setItem(e, s.id, { bpm: (it.bpm || 90) + d * (big ? 10 : 1) });
        else if (b.dataset.slst === 'dur') setItem(e, s.id, { dur: Math.max(0, it.dur + d * (big ? 60 : 15)) });
        else setItem(e, s.id, { tr: Math.max(-TR_MAX, Math.min(TR_MAX, it.trUser + d)) });
        save(); sh.update(); return;
      }
      if ((b = g('[data-slkp]'))) {
        const s = store.songById(S.open); if (!s) return;
        setItem(e, s.id, pickPatch(s, b.dataset.slkp)); save(); sh.update(); return;
      }
      if ((b = g('[data-slmv]'))) {
        flush();
        const i = (e.songs || []).indexOf(S.open), j = i + +b.dataset.slmv;
        if (i >= 0 && j >= 0 && j < e.songs.length) { [e.songs[i], e.songs[j]] = [e.songs[j], e.songs[i]]; save(); sh.update(); }
        return;
      }
      if (g('[data-slrm]')) { flush(); SL.removeSong(e, S.open); S.open = ''; save(); sh.update(); return; }
      if (g('[data-slall]')) { flush(); const id = S.open; import('./stage.js').then((m) => m.itemSheet(app, e.id, id, () => { sh.update(); onChange(e.id); })); return; }
      if (g('[data-slgo]')) { flush(); sh.close(); import('./stage.js').then((m) => m.openStage(app, e.id, 0)); return; }
      if (g('[data-slsend]')) { import('./share.js').then((m) => m.shareSheet(app, { ev: ev() })); return; }
      if (g('[data-slsame]')) { import('./stage.js').then((m) => { const L = SL_songs(e), files = audioFiles(app), sm = m.SAME_TR(e, L, files); m.sameKey(e, L, files, sm.on); save(); sh.update(); }); return; }
      if (g('[data-slcopy]')) { flush(); copySheet(app, e.id, (nid) => { toast(t('sl.copied', { d: whenTxt(store.state.events.find((x) => x.id === nid).start) })); onChange(nid); }); return; }
      // библиотека
      if ((b = g('[data-slsong]'))) {
        const id = b.dataset.slsong;
        if ((e.songs || []).includes(id)) return;
        SL.pickClick(S, ids(), id, ev2.shiftKey);
        paintLib(); return;
      }
      if (g('[data-slall1]')) { SL.toggleAll(S.sel, ids()); paintLib(); return; }
      if (g('[data-slnone]')) { S.sel.clear(); S.selAnchor = ''; paintLib(); return; }
      if (g('[data-sladd]')) { addSel(); return; }
      if ((b = g('[data-slg]'))) { S.genre = S.genre === b.dataset.slg ? '' : b.dataset.slg; paintLib(); return; }
      if ((b = g('[data-slkey]'))) { S.key = S.key === b.dataset.slkey ? '' : b.dataset.slkey; paintLib(); return; }
      if (g('[data-slw]')) { S.week = !S.week; paintLib(); return; }
    });
    const SL_songs = (e) => (e.songs || []).map((id) => store.songById(id)).filter(Boolean);
    // перетаскивание строк: удержать и вести; кнопки ↑↓ в раскрытой строке — для точности
    dragSort(el, '[data-slrow]', 'data-slrow', {
      skip: (e0) => !!(e0.target.closest && e0.target.closest('.slx')),
      onDrop: (order) => { const e = ev(); if (!e) return; SL.reorder(e, order); save(); sh.update(); },
    });
    // компьютер: Ctrl+A — выбрать все показанные, Enter — добавить выбранные, Escape — снять выбор
    const onKey = (k) => {
      const all = document.querySelectorAll('#sheetLayer .sheet');
      if (all[all.length - 1] !== el || k.isComposing) return;
      const inLib = isDesk() || S.tab === 'lib';
      if ((k.ctrlKey || k.metaKey) && (k.key === 'a' || k.key === 'ф' || k.key === 'A') && !typing(k.target) && inLib) { k.preventDefault(); const L = ids(); L.forEach((id) => S.sel.add(id)); paintLib(); }
      else if (k.key === 'Enter' && !typing(k.target) && !k.target.closest('button') && S.sel.size) { k.preventDefault(); addSel(); }
    };
    document.addEventListener('keydown', onKey);
    el._slOff = () => document.removeEventListener('keydown', onKey);
  }, { onClose: () => { if (root) { try { const was = root; flushOnClose(was); was._slOff && was._slOff(); } catch { /* */ } } onClose(); } });

  // при закрытии (в том числе Escape) — дописать название, дату и заметку из полей
  function flushOnClose(el) {
    const e = ev(); if (!e) return;
    const g = (s) => el.querySelector(s);
    const ti = g('[data-slf="title"]'), da = g('[data-slf="date"]'), tm = g('[data-slf="time"]'), nt = g('[data-slnote]'), open = (el.querySelector('.slrow.open') || {}).dataset;
    let dirty = false;
    if (ti && ti.value.trim() !== (e.title || '')) { e.title = ti.value.trim(); dirty = true; }
    if (da && tm) { const at = fromDT(da.value, tm.value); if (at != null && at !== e.start) { const len = Math.max(0, (e.end || e.start) - e.start) || 3600000; e.start = at; e.end = at + len; dirty = true; } }
    if (nt && open && open.slrow) { const v = nt.value.trim(); if (v !== ((((e.stage || {})[open.slrow]) || {}).note || '')) { setItem(e, open.slrow, { note: v || null }); dirty = true; } }
    if (dirty) save();
  }
}

/* ---------- копия на новую дату ---------- */

export function copySheet(app, srcId, done = () => {}) {
  const src = liveEvents(app.store.state).find((e) => e.id === srcId);
  if (!src) return;
  const at = SL.nextSameWeekday(src.start, Date.now());
  sheet(() => snav(t('sl.copyTitle'), { left: '<button class="link l" data-close>' + esc(t('ui.cancel')) + '</button>', right: '<span></span>' }) +
    '<p class="ftr" style="margin-top:0">' + esc(t('sl.copyHint', { title: src.title || t('stage.untitled') })) + '</p>' +
    '<div class="group"><div class="cell cdtrow"><span class="grow">' + esc(t('sl.date')) + '</span><input type="date" class="cin" data-slcd value="' + dayKey(at) + '" aria-label="' + esc(t('sl.date')) + '"><input type="time" class="cin" data-slct value="' + hm(at) + '" aria-label="' + esc(t('sl.time')) + '"></div></div>' +
    '<div class="group" style="margin-top:16px"><button class="cell act center b" data-slmake>' + esc(t('sl.copyMake')) + '</button></div>',
  (el, sh) => el.addEventListener('click', (e) => {
    if (!e.target.closest('[data-slmake]')) return;
    const start = fromDT(el.querySelector('[data-slcd]').value, el.querySelector('[data-slct]').value);
    if (start == null) return;
    const ev = SL.copySetlist(app.store, srcId, { start });
    sh.close();
    if (ev) done(ev.id);
  }));
}

/* ---------- история и выбор ---------- */

// Окно «Сет-листы»: впереди и прошедшие по месяцам, поиск по названию и по песне.
// opts: cur — текущий (на сцене); q — начальный поиск; add — id песен: касание сет-листа добавляет их туда (из библиотеки);
// onPick(id) — «Открыть» (по умолчанию — на сцену); work — предложить собрать сет-лист из рабочей сцены; onDone — окно закрыто
export function setlistsSheet(app, opts = {}) {
  const { cur = '', add = null, work = false, onPick = null, onDone = () => {}, onChanged = () => {} } = opts;
  const store = app.store, c = ensureCal(store.state, t);
  const S = { q: opts.q || '', open: '' };
  const hist = () => SL.historyOf(store.state, { q: S.q, songById: store.songById });
  const rowH = (r) => {
    const open = S.open === r.id && !add, k = kindOf(c, r.kind);
    const sub = [whenTxt(r.start), tn('sl.nSongs', r.n), r.match.length ? '«' + r.match.map((s) => s.title).join('», «') + '»' : ''].filter(Boolean).join(' · ');
    const body = open ? '<div class="slhx"><ol class="slhsongs">' + r.songs.map((s) => '<li>' + esc(s.title) + (s.key ? '<i>' + esc(s.key) + '</i>' : '') + '</li>').join('') + '</ol>' +
      '<div class="slacts"><button type="button" class="btn fill" data-slhopen="' + r.id + '">' + esc(t('sl.open')) + '</button><button type="button" class="btn" data-slhedit="' + r.id + '">' + esc(t('sl.editBtn')) + '</button>' +
      '<button type="button" class="btn" data-slhcopy="' + r.id + '">' + esc(t('sl.copy')) + '</button><button type="button" class="btn" data-slhtpl="' + r.id + '">' + esc(t('sl.tpl')) + '</button></div></div>' : '';
    return '<div class="slh' + (open ? ' open' : '') + (cur === r.id ? ' cur' : '') + (r.past ? ' past' : '') + '" data-slh="' + r.id + '"><div class="slhr"><button class="slhmain" data-slhx="' + r.id + '" aria-expanded="' + open + '"' + (cur === r.id ? ' aria-current="true"' : '') + '><span class="grow"><b>' + esc(r.title || (k ? k.name : t('stage.untitled'))) + '</b>' +
      '<span class="bksub">' + esc(sub) + '</span></span></button>' +
      (add ? '<span class="slhadd">' + IC.plus + '</span>' : '<button class="ic sm plain slhgo" data-slhopen="' + r.id + '" aria-label="' + esc(t('sl.open')) + '">' + IC.play + '</button>') + '</div>' + body + '</div>';
  };
  const listHTML = () => {
    const h = hist();
    if (!h.rows.length) return '<p class="ftr slempty">' + esc(S.q ? t('sl.noMatch') : t('sl.noHist')) + '</p>';
    const next = h.rows.filter((r) => !r.past), past = SL.groupMonths(h.rows.filter((r) => r.past));
    return (next.length ? '<div class="hdr">' + esc(t('sl.upcoming')) + '</div><div class="group">' + next.map(rowH).join('') + '</div>' : '') +
      past.map((m) => '<div class="hdr">' + esc(monthTxt(m.ts)) + '</div><div class="group">' + m.rows.map(rowH).join('') + '</div>').join('');
  };
  const workSongs = () => workEvent(store.state.settings).songs.filter((id) => store.songById(id));
  const body = () => snav(add ? t('sl.pickTitle') : t('sl.title')) +
    '<div class="slhtop"><label class="search slsearch"><svg viewBox="0 0 16 16"><circle cx="7" cy="7" r="5"/><path d="m11 11 3.5 3.5"/></svg><input type="search" data-slhq placeholder="' + esc(t('sl.histSearch')) + '" aria-label="' + esc(t('sl.histSearch')) + '" value="' + esc(S.q) + '"></label>' +
    '<button class="btn fill slnew" data-slnew>' + IC.plus + '<span>' + esc(t('sl.newBtn')) + '</span></button></div>' +
    (work && workSongs().length ? '<div class="group"><button class="cell act center" data-slwork>' + esc(t('sl.fromWork', { n: workSongs().length })) + '</button></div>' : '') +
    '<div data-slhlist>' + listHTML() + '</div>';
  sheet(body, (el, sh) => {
    const repaint = () => { const l = el.querySelector('[data-slhlist]'); if (l) l.innerHTML = listHTML(); };
    el.addEventListener('input', (e) => { if (e.target.matches('[data-slhq]')) { S.q = e.target.value; S.open = ''; repaint(); } });
    el.addEventListener('click', async (e) => {
      const g = (s) => e.target.closest(s);
      let b;
      if (g('[data-slnew]')) { setlistEditor(app, null, { songs: add || [], onChange: onChanged, onClose: () => { if (add) { sh.close(); } else sh.update(); } }); if (add) toast(t('sl.pickAdded', { t: t('sl.new'), n: add.length })); return; }
      if (g('[data-slwork]')) {
        const ev = SL.eventFromWork(workEvent(store.state.settings));
        saveEvent(store, ev);
        toast(t('sl.fromWorkDone'));
        setlistEditor(app, ev.id, { onChange: onChanged, onClose: () => sh.update() });
        return;
      }
      if ((b = g('[data-slhx]'))) {
        const id = b.dataset.slhx;
        if (add) {
          const ev = liveEvents(store.state).find((x) => x.id === id);
          if (ev) { const n = SL.addSongs(ev, add, (sid) => !!store.songById(sid)); saveEvent(store, ev); toast(t('sl.pickAdded', { t: ev.title || t('stage.untitled'), n })); onChanged(id); sh.close(); }
          return;
        }
        S.open = S.open === id ? '' : id; repaint();
        const r = el.querySelector('.slh.open'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'nearest' });
        return;
      }
      if ((b = g('[data-slhopen]'))) { const id = b.dataset.slhopen; sh.close(); if (onPick) onPick(id); else import('./stage.js').then((m) => m.openStage(app, id, 0)); return; }
      if ((b = g('[data-slhedit]'))) { setlistEditor(app, b.dataset.slhedit, { onChange: onChanged, onClose: () => sh.update() }); return; }
      if ((b = g('[data-slhcopy]'))) { copySheet(app, b.dataset.slhcopy, (nid) => { S.open = nid; S.q = ''; sh.update(); toast(t('sl.copied', { d: whenTxt(store.state.events.find((x) => x.id === nid).start) })); onChanged(nid); setTimeout(() => { const r = el.querySelector('.slh.open'); r && r.scrollIntoView && r.scrollIntoView({ block: 'center' }); }, 60); }); return; }
      if ((b = g('[data-slhtpl]'))) {
        const src = liveEvents(store.state).find((x) => x.id === b.dataset.slhtpl); if (!src) return;
        const ev = SL.cloneSetlist(src, { template: true });
        saveEvent(store, ev); onChanged(ev.id);
        setlistEditor(app, ev.id, { onChange: onChanged, onClose: () => sh.update() });
      }
    });
  }, { onClose: onDone });
}

// Библиотека → выбранные песни в сет-лист: выбрать существующий (касанием) или создать новый
export function addToSetlist(app, songIds, done = () => {}) {
  if (!songIds.length) return;
  setlistsSheet(app, { add: songIds, onChanged: () => {}, onDone: done });
}

// Работа с «Сет-листами» с экрана «Сцена»: переключиться, править, новый, собрать из рабочей сцены
export function stageSetlists(app, { cur, playing = false, onSwitch, onChanged }) {
  setlistsSheet(app, {
    cur, work: cur === WORK, onChanged,
    onPick: (id) => {
      if (id === cur) return;
      if (!playing()) { onSwitch(id); return; }
      confirm(t('sl.switchTitle'), t('sl.switchText'), t('sl.switchYes')).then((ok) => ok && onSwitch(id));
    },
  });
}
