// Сет-листы: редактор (состав, порядок, быстрый выбор из библиотеки), история и выбор сет-листа (слово автора 29.11.2026).
// Экран составления переработан 13.12.2026 по макету автора: один экран (название, «дата · время» своей шторкой, цель по времени, тип чипами,
// итог с полосой, список — песни крупно, отрывки и заметки приглушённо), внизу «Песни» (шторка-библиотека), «Отрывок», «Заметка», «На сцену», «⋯».
// Один редактор на сцену, календарь и библиотеку: setlistEditor. Сет-лист — событие календаря с песнями; формат данных
// не меняется (ev.songs, ev.stage[songId], ev.items; новое необязательное поле ev.goalMin — цель в минутах); логика без DOM —
// src/core/setlists.js. Стили — src/styles/setlists.css.
import { t, tn, getLang } from '../../i18n/index.js';
import { esc, sheet, snav, toast, confirm, closeAllSheets, seg } from '../../ui/index.js';
import { dragSort, holdMenu, holdRepeat } from '../../ui/hold.js';
import { swipe } from '../../ui/gestures.js';
import { dateTimeSheet } from '../../ui/datepick.js';
import { isDesk } from '../../ui/desk.js';
import { ensureCal, liveEvents, newEvent, saveEvent, deleteEvent, kindOf } from '../calendar.js';
import { itemOf, setItem, TR_MAX, WORK, workEvent, extraSong, capoClamp, pickPatch, lenStep } from '../stage.js';
import { keyChips } from './keychips.js';
import { BOOKS, loadBook, passage } from '../bible.js';
import { keyLabel, shiftTo } from '../../music/transpose.js';
import { pad2 } from '../time.js';
import { log, logErr } from '../log.js';
import * as SL from '../setlists.js';
import { attCount } from '../setatt.js';
import { attSheet, CLIP } from './setatt.js';

const IC = {
  check: '<svg viewBox="0 0 16 16"><path d="M3 8.5 6.5 12 13 4.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/></svg>',
  grip: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l3 2"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.3v.1"/></svg>',
  bible: '<svg viewBox="0 0 24 24"><path d="M4 5a2 2 0 012-2h12v16H6a2 2 0 00-2 2zM8 7h6M8 11h6"/></svg>',
  note: '<svg viewBox="0 0 24 24"><path d="M5 4h10l4 4v12H5zM14 4v5h5M8 13h8M8 17h5"/></svg>',
  music: '<svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><path d="M9 9h11v11H9zM5 15V5h10"/></svg>',
  tpl: '<svg viewBox="0 0 24 24"><path d="M5 4h14v16H5zM9 9h6M9 13h6"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  same: '<svg viewBox="0 0 24 24"><path d="M5 8h14M5 16h14"/></svg>',
};
const audioFiles = (app) => (app.files ? app.files.list('audio').filter((r) => !r.stem && !r.show) : []);
const lang = () => { try { return getLang() || 'ru'; } catch { return 'ru'; } };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const hm = (ts) => pad2(new Date(ts).getHours()) + ':' + pad2(new Date(ts).getMinutes());
const dayTxt = (ts) => { const d = new Date(ts), y = d.getFullYear() !== new Date().getFullYear(); return d.toLocaleDateString(lang(), { weekday: 'short', day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}) }).replace(/\.$/, ''); };
const whenTxt = (ts) => dayTxt(ts) + ', ' + hm(ts);
const plateTxt = (ts) => cap(dayTxt(ts)) + ' · ' + hm(ts);
const monthTxt = (ts) => cap(new Date(ts).toLocaleDateString(lang(), { month: 'long', year: 'numeric' }));
// Исполнитель коротко (слово автора 12.12.2026: длинные имена съедали тональность): первый, без скобок, не длиннее 22 знаков
const shortArtist = (a) => { const f = String(a || '').split(/[,;&]/)[0].replace(/\s*\(.*$/, '').trim(); return f.length > 22 ? f.slice(0, 21) + '…' : f; };
const typing = (x) => !!x && (/^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName) || x.isContentEditable);
// Тональность значком у каждой песни: своя; нет — по аккордам текста (со знаком «~»); нет и их — «—»
const lenTxt = (sec) => Math.floor(sec / 60) + ':' + pad2(Math.round(sec) % 60);
const keyText = (p) => (p.key ? (p.guess ? '~' : '') + p.key : '—');

/* ---------- редактор ---------- */

// evId — событие; null — новый сет-лист (в календарь попадает с первой правкой). opts: songs — сразу добавить песни,
// onChange(id) — после каждой правки, onClose() — когда окно закрыто
export function setlistEditor(app, evId = null, opts = {}) {
  const { songs: preset = [], onChange = () => {}, onClose = () => {} } = opts;
  const store = app.store, c = ensureCal(store.state, t);
  let draft = null, root = null, dirty = false, shEd = null;
  if (!evId) {
    draft = newEvent(Date.now(), Date.now(), { kind: kindOf(c, 'concert') ? 'concert' : (c.kinds[0] || {}).id || 'rehearsal', songs: [], stage: {} });
    SL.addSongs(draft, preset, (id) => !!store.songById(id));
  }
  const ev = () => (evId ? liveEvents(store.state).find((e) => e.id === evId) || null : draft);
  const save = () => {
    const e = ev(); if (!e) return false;
    try { saveEvent(store, e); } catch (er) { logErr('setlist', er); log('setlist', 'сохранение сет-листа не удалось: ' + (er && er.message || er) + ' (песен ' + (e.songs || []).length + ')', 'w'); toast(t('sl.saveErr')); return false; }
    dirty = false;
    if (!evId) { evId = e.id; draft = null; log('setlist', 'новый сет-лист создан: ' + (e.songs || []).length + ' пунктов, ' + dayTxt(e.start)); }
    onChange(e.id);
    return true;
  };
  if (draft && draft.songs.length) save();
  const S = { warn: false, open: '' };
  const weekIds = SL.weekSongIds(store.state, Date.now(), 7, evId || '');
  const church = () => !!(store.state.settings && store.state.settings.church);
  const onStage = () => !!document.querySelector('.stage');
  const entry = (e, id) => store.songById(id) || extraSong(e, id);
  const plan = (e) => SL.planOf(e, store.songById, audioFiles(app));
  // вложения к песне (места Писания и заметки этого сет-листа): шторка «Вложения»; add — сразу выбрать место / новая заметка
  const openAtt = (id, add = '', after = () => {}) => {
    const s = store.songById(id); if (!s) return;
    log('setlist', 'открыты вложения песни «' + s.title + '» (' + (add ? 'прикрепить: ' + add : 'просмотр') + ', их ' + attCount(ev() || {}, id) + ')');
    attSheet(app, { ev, songId: id, title: s.title, save, church: church(), add, onChange: () => { paintRows(); after(); } });
  };

  /* --- разметка --- */
  const kindsHTML = (e) => c.kinds.filter((x) => !x.task).map((x) => '<button type="button" class="slkind' + (e.kind === x.id ? ' on' : '') + '" data-slk="' + esc(x.id) + '" aria-pressed="' + (e.kind === x.id) + '" style="--c:' + esc(x.color) + '"><i></i>' + esc(x.name) + '</button>').join('');
  const platesHTML = (e) => {
    // длительность — одной плашкой (слово автора 02.01.2027): «~26 мин», с целью — «~26 из 45 мин»; нажатие — цель по кругу
    const p = plan(e), g = p.goal, over = !!(p.left && p.left.over), gt = g ? t('sl.ofGoal', { n: p.minutes, g }) : t('sl.min', { n: p.minutes });
    return '<button type="button" class="slplate dt" data-sldt aria-label="' + esc(t('dp.title') + ': ' + plateTxt(e.start)) + '">' + IC.cal + '<span>' + esc(plateTxt(e.start)) + '</span></button>' +
      '<button type="button" class="slplate goal' + (over ? ' over' : '') + '" data-slgoal aria-label="' + esc(gt + '. ' + t('sl.goal') + ': ' + (g ? t('sl.goalVal', { n: g }) : t('sl.goalNone'))) + '">' + IC.clock + '<span>' + esc(gt) + '</span></button>';
  };
  // под типом — только предупреждение, когда оно есть
  const sumHTML = (p) => (p.noChords.length ? '<button type="button" class="slwarn' + (S.warn ? ' on' : '') + '" data-slwarn aria-pressed="' + S.warn + '" aria-label="' + esc(t('sl.warnOnly')) + '">' + IC.warn + esc(t('sl.noChordsN', { n: p.noChords.length })) + '</button>' : '');
  // особый пункт — отрывок или заметка: приглушённая компактная строка без тональности; раскрытая — правка заметки / текст отрывка
  const extraRow = (s, p, e) => {
    const open = S.open === s.id, ex = (e.items || {})[s.id] || {};
    const first = String(s.notes || '').split('\n').find((l) => l.trim()) || '';
    const panel = open ? '<div class="slxp">' + (s.extra === 'note'
      ? '<input class="slfld" data-slxt maxlength="60" placeholder="' + esc(t('sl.noteTitlePh')) + '" aria-label="' + esc(t('sl.noteTitlePh')) + '" value="' + esc(ex.title || '') + '">' +
        '<textarea class="slfld" data-slxx rows="3" maxlength="4000" placeholder="' + esc(t('sl.noteTextPh')) + '" aria-label="' + esc(t('sl.noteText')) + '">' + esc(ex.text || '') + '</textarea>'
      : '<p class="slpasst">' + esc(String(s.notes || '').slice(0, 300)) + (String(s.notes || '').length > 300 ? '…' : '') + '</p>') +
      '<div class="slxa"><button type="button" class="slb danger" data-slrm="' + esc(s.id) + '">' + esc(t('sl.remove')) + '</button><button type="button" class="slb" data-slopen="' + esc(s.id) + '">' + esc(t('ui.done')) + '</button></div></div>' : '';
    return '<div class="slrow x ' + s.extra + (open ? ' open' : '') + (S.warn ? ' dim' : '') + '" role="listitem" data-slrow="' + esc(s.id) + '"><div class="slund" aria-hidden="true">' + esc(t('sl.remove')) + '</div>' +
      '<div class="sltrk"><div class="slline"><span class="slgrip" role="button" tabindex="0" data-slgrip="' + esc(s.id) + '" aria-label="' + esc(t('sl.drag')) + '">' + IC.grip + '</span>' +
      '<button type="button" class="slmn" data-slopen="' + esc(s.id) + '" aria-expanded="' + open + '"><b>' + esc(s.title || t('sl.x.' + s.extra)) + '</b><span class="slsub"><span class="slst">' + esc(t('sl.x.' + s.extra) + (s.extra === 'note' && first && first !== s.title ? ' · ' + first.slice(0, 60) : '')) + '</span></span></button>' +
      '<span class="slxic" aria-hidden="true">' + (s.extra === 'bible' ? IC.bible : IC.note) + '</span></div>' + panel + '</div></div>';
  };
  const rowsHTML = (e, p) => {
    if (!p.items.length) return '<p class="slempty" data-slempty>' + esc(t('sl.emptyNew')) + '</p>';
    let n = 0;
    return p.items.map((x) => {
      const s = entry(e, x.id); if (!s) return '';
      if (s.extra) return extraRow(s, x, e);
      n++;
      const it = itemOf(e, s, audioFiles(app));
      const sub = [(x.est ? '~' : '') + lenTxt(x.sec), shortArtist(s.artist), it.bpm ? it.bpm + ' bpm' : '', x.noChords ? '' : t('sl.chords'), it.note].filter(Boolean).join(' · '), na = attCount(e, s.id);
      return '<div class="slrow song' + (S.warn && !x.noChords ? ' dim' : '') + '" role="listitem" data-slrow="' + esc(s.id) + '"><div class="slund" aria-hidden="true">' + esc(t('sl.remove')) + '</div>' +
        '<div class="sltrk"><div class="slline"><span class="slgrip" role="button" tabindex="0" data-slgrip="' + esc(s.id) + '" aria-label="' + esc(t('sl.drag')) + '">' + IC.grip + '</span><span class="sln num">' + n + '</span>' +
        '<button type="button" class="slmn" data-slopen="' + esc(s.id) + '"><b>' + esc(s.title) + '</b><span class="slsub"><span class="slst">' + esc(sub) + '</span>' + (x.noChords ? '<span class="slnc">' + IC.warn + esc(t('sl.noChords')) + '</span>' : '') + '</span></button>' +
        (na ? '<button type="button" class="slattb" data-slatt="' + esc(s.id) + '" aria-label="' + esc(t('att.title') + ': ' + na) + '">' + CLIP + '<span class="num">' + na + '</span></button>' : '') +
        // одна тональность — та, в которой играют; прежние «прошлая → эта» и «Dm·Am» читались как две чужие (слово автора 02.01.2027)
        '<button type="button" class="slkeyb' + (x.key ? '' : ' none') + '" data-slopen="' + esc(s.id) + '" aria-label="' + esc(t('stage.keyOf') + ' ' + (x.key || '—')) + '">' + esc(keyText(x)) + '</button></div></div></div>';
    }).join('');
  };
  const bodyHTML = () => {
    const e = ev();
    if (!e) return snav(t('sl.edit'));
    return snav(t('sl.edit')) +
      '<div class="sltop"><label class="slname"><input data-slf="title" maxlength="80" placeholder="' + esc(t('sl.titlePh')) + '" aria-label="' + esc(t('sl.titlePh')) + '" value="' + esc(e.title || '') + '"></label>' +
      '<div class="slplates" data-slplates>' + platesHTML(e) + '</div>' +
      '<div class="slstrip hscroll" role="group" aria-label="' + esc(t('sl.kind')) + '" data-slkinds>' + kindsHTML(e) + '</div>' +
      '<div class="slsum2" data-slsum aria-live="polite">' + sumHTML(plan(e)) + '</div></div>' +
      '<div class="slscroll" data-slscroll><div class="slrows" role="list" aria-label="' + esc(t('sl.edit')) + '" data-slrows>' + rowsHTML(e, plan(e)) + '</div></div>' +
      '<div class="slbot"><div class="slmainb"><button type="button" class="slbig songs" data-slsongs>' + IC.music + esc(t('sl.songs')) + '</button><button type="button" class="slbig go" data-slgo>' + IC.play + esc(t('sl.stage')) + '</button>' +
      '<button type="button" class="slbig more" data-sladdx aria-label="' + esc(t(church() ? 'sl.addExtra' : 'sl.addNote')) + '"' + (church() ? ' aria-haspopup="menu"' : '') + '>' + IC.plus + '</button>' +
      '<button type="button" class="slbig more" data-slmenu aria-label="' + esc(t('sl.menu')) + '" aria-haspopup="menu">' + IC.more + '</button></div></div>';
  };

  /* --- перерисовка частями: поле названия и клавиатура не теряются --- */
  const q = (s) => root && root.querySelector(s);
  const paintSum = () => { const e = ev(), box = q('[data-slsum]'), a = q('[data-slplates]'); if (!e) return; if (box) box.innerHTML = sumHTML(plan(e)); if (a) a.innerHTML = platesHTML(e); };
  const paintRows = () => { const e = ev(), box = q('[data-slrows]'); if (e && box) { box.innerHTML = rowsHTML(e, plan(e)); } paintSum(); };
  const paintTop = () => { const e = ev(); if (!e) return; const a = q('[data-slplates]'), b = q('[data-slkinds]'); if (a) a.innerHTML = platesHTML(e); if (b) b.innerHTML = kindsHTML(e); };

  const removeRow = (id) => {
    const e = ev(); if (!e || !(e.songs || []).includes(id)) return;
    const snap = SL.snapItem(e, id), s = entry(e, id), name = (s && s.title) || t('sl.x.note');
    SL.removeSong(e, id);
    if (S.open === id) S.open = '';
    if (save()) log('setlist', 'пункт убран из сет-листа: «' + name + '» (было на месте ' + (snap.at + 1) + ')');
    paintRows();
    toast(t('sl.removed', { t: name }), { action: t('sl.undo'), onAction: () => {
      const e2 = ev(); if (!e2) return;
      if (SL.restoreItem(e2, snap)) { save(); paintRows(); log('setlist', 'возвращён пункт «' + name + '»'); }
    } });
  };

  // дата и время: своя шторка (не системное окно Android); каждая правка сразу в календарь
  const pickDate = () => {
    const e = ev(); if (!e) return;
    const t0 = Date.now();
    dateTimeSheet({ at: e.start, onChange: (ts) => {
      const e2 = ev(); if (!e2) return;
      const len = Math.max(0, (e2.end || e2.start) - e2.start) || 3600000;
      e2.start = ts; e2.end = ts + len;
      if (save()) log('setlist', 'дата сет-листа изменена: ' + plateTxt(ts) + ' (шторка, ' + (Date.now() - t0) + ' мс от открытия)');
      paintTop();
    } });
  };

  /* --- шторка настроек песни --- */
  const songSheet = (id) => {
    const body = () => {
      const e = ev(), s = store.songById(id);
      if (!e || !s) return snav('');
      const it = itemOf(e, s, audioFiles(app)), base = it.baseKey, cur = it.key, minor = !!(base && base.minor);
      const keys = base ? Array.from({ length: 12 }, (_, pc) => {
        const lab = keyLabel({ pc, minor, sharp: null }), on = !!cur && cur.pc === pc, orig = base.pc === pc;
        return '<button type="button" class="slk' + (on ? ' on' : '') + '" data-sltr="' + pc + '" aria-pressed="' + on + '">' + esc(lab) + (orig ? '<i title="' + esc(t('sl.keyOrig', { k: lab })) + '"></i>' : '') + '</button>';
      }).join('') : '';
      const step = (k, v, lab) => '<div class="slstep"><span class="slcap">' + esc(lab) + '</span><div><button type="button" data-slst="' + k + '" data-d="-1" aria-label="' + esc(lab + ' −') + '">−</button><b class="num">' + v + '</b><button type="button" data-slst="' + k + '" data-d="1" aria-label="' + esc(lab + ' +') + '">+</button></div></div>';
      return '<div class="slsh"><div class="slshh"><b>' + esc(s.title) + '</b><span>' + esc(shortArtist(s.artist)) + '</span></div>' +
        (it.keys.length > 1 ? '<div class="slcap">' + esc(t('stage.keyOf')) + '</div><div class="slstrip hscroll" role="group" aria-label="' + esc(t('stage.keyOf')) + '">' + keyChips(it, 'data-slkp') + '</div>' : '') +
        '<div class="slcap">' + esc(t('sl.keyHdr')) + (base ? ' <span>· ' + esc(t('sl.keyOrig', { k: keyLabel(base) })) + '</span>' : '') + '</div>' +
        (base ? '<div class="slkeys" role="group" aria-label="' + esc(t('sl.keyHdr')) + '">' + keys + '</div>' : '<p class="slhint">' + esc(t('stage.noKey')) + '</p>') +
        '<div class="slpair">' + step('capo', it.capo || '—', t('stage.capo')) + step('bpm', it.bpm || '—', t('stage.bpm')) + '</div>' +
        '<div class="slpair">' + step('len', (it.dur > 0 ? '' : '~') + lenTxt(it.dur || SL.DEF_SEC), t('song.len')) + '</div>' +
        '<div class="slcap">' + esc(t('sl.showHdr')) + '</div>' +
        '<div class="slseg" role="group" aria-label="' + esc(t('sl.showHdr')) + '"><button type="button" data-slshow="0" aria-pressed="' + !it.text + '" class="' + (it.text ? '' : 'on') + '">' + esc(t('sl.showTitle')) + '</button><button type="button" data-slshow="1" aria-pressed="' + it.text + '" class="' + (it.text ? 'on' : '') + '">' + esc(t('sl.showText')) + '</button></div>' +
        (SL.hasChords(s) ? '' : '<p class="slhint warn">' + IC.warn + esc(t('sl.noChordsHint')) + '</p>') +
        '<button type="button" class="slb slattbtn" data-slsatt>' + CLIP + esc(attCount(e, id) ? t('att.menuN', { n: attCount(e, id) }) : t('att.menu')) + '</button>' +
        '<div class="slacts2">' + (onStage() ? '' : '<button type="button" class="slb" data-slsopen>' + esc(t('sl.openSong')) + '</button>') + '<button type="button" class="slb danger" data-slsrm>' + esc(t('sl.remove')) + '</button></div>' +
        '<button type="button" class="slb" data-slsmore>' + esc(t('sl.songMore')) + '</button>' +
        '<button type="button" class="slb fill" data-close>' + esc(t('ui.done')) + '</button></div>';
    };
    sheet(body, (el, sh) => {
      el.classList.add('slsheet');
      const edit = (patch, what) => { const e = ev(); if (!e) return; setItem(e, id, patch); if (save()) log('setlist', 'настройка песни «' + id + '»: ' + what); sh.update(); paintRows(); };
      holdRepeat(el, '[data-slst]', (b) => {
        const e = ev(), s = store.songById(id); if (!e || !s) return;
        const it = itemOf(e, s, audioFiles(app)), d = +b.dataset.d;
        if (b.dataset.slst === 'len') { // длительность — свойство песни: одна на все сет-листы; прежняя «только здесь» снимается
          s.len = lenStep(it.dur || SL.DEF_SEC, d); s.updatedAt = store.now ? store.now() : Date.now(); store.save();
          edit({ dur: null }, 'длительность ' + lenTxt(s.len)); return;
        }
        if (b.dataset.slst === 'capo') edit({ capo: capoClamp(it.capo + d) }, 'капо ' + capoClamp(it.capo + d));
        else edit({ bpm: (it.bpm || 90) + d }, 'темп ' + ((it.bpm || 90) + d));
      });
      el.addEventListener('click', (ev2) => {
        const g = (s) => ev2.target.closest(s), e = ev(), s = store.songById(id);
        let b;
        if (!e || !s) return;
        if ((b = g('[data-sltr]'))) {
          const it = itemOf(e, s, audioFiles(app)); if (!it.baseKey) return;
          const d = Math.max(-TR_MAX, Math.min(TR_MAX, shiftTo(it.baseKey, +b.dataset.sltr)));
          edit({ tr: d || null }, 'тональность ' + keyLabel({ pc: +b.dataset.sltr, minor: it.baseKey.minor, sharp: null }));
        } else if ((b = g('[data-slkp]'))) edit(pickPatch(s, b.dataset.slkp), 'тональность песни из списка: ' + b.dataset.slkp);
        else if ((b = g('[data-slshow]'))) edit({ text: b.dataset.slshow === '1' }, b.dataset.slshow === '1' ? 'на сцене текст и аккорды' : 'на сцене название');
        else if (g('[data-slsrm]')) { sh.close(); removeRow(id); }
        else if (g('[data-slsatt]')) openAtt(id, '', () => sh.update());
        else if (g('[data-slsopen]')) { log('setlist', 'открыта песня из сет-листа: ' + id); closeAllSheets(); app.go('library', id); }
        else if (g('[data-slsmore]')) import('./stage.js').then((m) => m.itemSheet(app, e.id, id, () => { sh.update(); paintRows(); onChange(e.id); })).catch((er) => logErr('setlist', er));
      });
    });
  };

  /* --- шторка-библиотека: выбрать песни и добавить --- */
  const libSheet = () => {
    const L = { q: '', cat: 'all', key: '', grp: 'letter', sel: new Set(), selAnchor: '' };
    let off = () => {};
    const all = () => store.activeSongs();
    const free = (list, e) => list.filter((s) => !(e.songs || []).includes(s.id));
    const genreOf = (s) => String(s.genre || '').trim();
    const shown = () => {
      let list = SL.filterSongs(all(), { q: L.q, genre: L.cat.startsWith('g:') ? L.cat.slice(2) : '', key: L.key, ids: L.cat === 'week' ? weekIds : null });
      if (L.cat === 'none') list = list.filter((s) => !genreOf(s));
      return list;
    };
    const played = (sid) => SL.playedStats(store.state, sid).count;
    const catsHTML = () => {
      const a = all(), g = SL.genresOf(a), k = SL.keysOfSongs(a), none = a.filter((s) => !genreOf(s)).length, wk = a.filter((s) => weekIds.has(s.id)).length;
      const chip = (attr, val, label, n) => '<button type="button" class="slcat' + (attr === 'data-slcat' ? (L.cat === val ? ' on' : '') : (L.key === val ? ' on' : '')) + '" ' + attr + '="' + esc(val) + '" aria-pressed="' + (attr === 'data-slcat' ? L.cat === val : L.key === val) + '">' + esc(label) + (n != null ? '<span>' + n + '</span>' : '') + '</button>';
      return chip('data-slcat', 'all', t('sl.catAll'), a.length) + g.map((x) => chip('data-slcat', 'g:' + x, x, a.filter((s) => genreOf(s) === x).length)).join('') +
        (g.length && none ? chip('data-slcat', 'none', t('sl.catNone'), none) : '') + (wk ? chip('data-slcat', 'week', t('sl.week'), wk) : '') +
        (k.length ? '<i class="slsepc" aria-hidden="true"></i>' + k.map((x) => chip('data-slkey', x, x, null)).join('') : '');
    };
    const barHTML = (e) => {
      const fr = free(shown(), e), has = SL.genresOf(all()).length > 0;
      const allOn = fr.length > 0 && fr.every((s) => L.sel.has(s.id));
      return '<button type="button" class="link" data-slall1' + (fr.length ? '' : ' disabled') + '>' + esc(allOn ? t('sl.none') : t('sl.allShown', { n: fr.length })) + '</button>' +
        (has ? '<button type="button" class="slgrpb" data-slgrp aria-label="' + esc(t('sl.group')) + '">' + esc(L.grp === 'genre' ? t('sl.gGenre') : t('sl.gLetter')) + '</button>' : '') +
        '<span class="slcnt" aria-live="polite">' + esc(tn('sl.nSongs', shown().length)) + '</span>';
    };
    const listHTML = (e) => {
      const list = shown();
      if (!list.length) return '<p class="slempty">' + esc(t('sl.noSongs')) + '</p>';
      // группы с заголовками (слово автора 06.12.2026): по первой букве или по жанру
      const gk = (s) => (L.grp === 'genre' ? genreOf(s) || t('sl.noGenre') : String(s.title || '').trim().charAt(0).toUpperCase() || '#');
      const sorted = list.slice(0, 600).sort((a, b) => gk(a).localeCompare(gk(b), lang()) || String(a.title).localeCompare(String(b.title), lang()));
      let last = null;
      return sorted.map((s) => {
        const gh = gk(s), head = gh !== last ? '<div class="slletter" role="presentation">' + esc(gh) + '</div>' : ''; last = gh;
        const inn = (e.songs || []).includes(s.id), on = L.sel.has(s.id), n = played(s.id), key = s.key || '';
        const sub = [shortArtist(s.artist), inn ? t('sl.inSet') : genreOf(s), s.targetBpm || s.currentBpm ? (s.targetBpm || s.currentBpm) + ' bpm' : ''].filter(Boolean).join(' · ');
        return head + '<button type="button" class="slsong' + (inn ? ' in' : on ? ' on' : '') + '" data-slsong="' + esc(s.id) + '" role="checkbox" aria-checked="' + (inn || on) + '"' + (inn ? ' aria-disabled="true"' : '') + '>' +
          '<span class="slsg"><b>' + esc(s.title) + '</b>' + (sub ? '<span class="slsub">' + esc(sub) + '</span>' : '') + '</span>' + (n ? '<span class="slplayed num" title="' + esc(tn('sl.times', n)) + '">×' + n + '</span>' : '') +
          '<span class="slkt">' + esc(key) + '</span><i class="slbox">' + IC.check + '</i></button>';
      }).join('');
    };
    const addBtn = () => '<button type="button" class="slbig add' + (L.sel.size ? ' on' : '') + '" data-sladd' + (L.sel.size ? '' : ' aria-disabled="true"') + '>' + esc(L.sel.size ? t('sl.addN', { n: L.sel.size }) : t('sl.pickSongs')) + '</button>';
    const body = () => {
      const e = ev(); if (!e) return snav('');
      return '<div class="sllibh"><div class="slhead2"><b>' + esc(t('sl.libTitle')) + '</b><button type="button" class="slx2" data-close aria-label="' + esc(t('ui.close')) + '">' + IC.close + '</button></div>' +
        '<label class="search slsearch"><svg viewBox="0 0 16 16"><circle cx="7" cy="7" r="5"/><path d="m11 11 3.5 3.5"/></svg><input type="search" data-slq placeholder="' + esc(t('sl.search')) + '" aria-label="' + esc(t('sl.search')) + '" value="' + esc(L.q) + '"></label>' +
        '<div class="slstrip hscroll slcats" data-slcats>' + catsHTML() + '</div><div class="slselr" data-slbar>' + barHTML(e) + '</div></div>' +
        '<div class="slscroll sllist" data-sllist role="group" aria-label="' + esc(t('sl.lib')) + '">' + listHTML(e) + '</div><div class="slbot lib" data-sladdbar>' + addBtn() + '</div>';
    };
    sheet(body, (el, sh) => {
      el.classList.add('sleditor', 'sllibsheet');
      if (isDesk()) el.classList.add('wide');
      const f = (s) => el.querySelector(s);
      const paint = () => { const e = ev(); if (!e || !f('[data-sllist]')) return; f('[data-slcats]').innerHTML = catsHTML(); f('[data-slbar]').innerHTML = barHTML(e); f('[data-sllist]').innerHTML = listHTML(e); f('[data-sladdbar]').innerHTML = addBtn(); };
      const ids = () => free(shown(), ev() || { songs: [] }).map((s) => s.id);
      const add = () => {
        const e = ev(); if (!e || !L.sel.size) return;
        const n = SL.addSongs(e, [...L.sel], (id) => !!store.songById(id));
        L.sel.clear(); L.selAnchor = '';
        if (save()) log('setlist', 'из библиотеки добавлено песен: ' + n);
        sh.close(); paintRows();
        const sc = q('[data-slscroll]'); if (sc) setTimeout(() => { sc.scrollTop = sc.scrollHeight; }, 30);
        toast(t('sl.added', { n }));
      };
      el.addEventListener('input', (e) => { if (e.target.matches('[data-slq]')) { L.q = e.target.value; paint(); } });
      el.addEventListener('click', (ev2) => {
        const e = ev(); if (!e) return;
        const g = (s) => ev2.target.closest(s);
        let b;
        if ((b = g('[data-slsong]'))) { const id = b.dataset.slsong; if ((e.songs || []).includes(id)) return; SL.pickClick(L, ids(), id, ev2.shiftKey); paint(); return; }
        if (g('[data-slall1]')) { SL.toggleAll(L.sel, ids()); paint(); return; }
        if (g('[data-sladd]')) { add(); return; }
        if (g('[data-slgrp]')) { L.grp = L.grp === 'genre' ? 'letter' : 'genre'; paint(); return; }
        if ((b = g('[data-slcat]'))) { L.cat = b.dataset.slcat; paint(); return; }
        if ((b = g('[data-slkey]'))) { L.key = L.key === b.dataset.slkey ? '' : b.dataset.slkey; paint(); }
      });
      // компьютер: Ctrl+A — выбрать все показанные, Enter — добавить выбранные
      const onKey = (k) => {
        const tops = document.querySelectorAll('#sheetLayer .sheet');
        if (tops[tops.length - 1] !== el || k.isComposing) return;
        if ((k.ctrlKey || k.metaKey) && (k.key === 'a' || k.key === 'ф' || k.key === 'A') && !typing(k.target)) { k.preventDefault(); ids().forEach((id) => L.sel.add(id)); paint(); }
        else if (k.key === 'Enter' && !typing(k.target) && !k.target.closest('button') && L.sel.size) { k.preventDefault(); add(); }
      };
      document.addEventListener('keydown', onKey);
      off = () => document.removeEventListener('keydown', onKey);
    }, { onClose: () => off() });
  };

  // отрывок и заметка — маленькой «+» внизу (слово автора 02.01.2027)
  const addNote = () => {
    const e = ev(); if (!e) return;
    const id = SL.addExtra(e, { kind: 'note', title: '', text: '' }, S.open); S.open = id; save(); paintRows();
    const r = q('[data-slrow="' + id + '"]'); if (r) { r.scrollIntoView({ block: 'nearest' }); setTimeout(() => { const x = r.querySelector('[data-slxt]'); x && x.focus({ preventScroll: true }); }, 60); }
  };
  const addPassage = () => passageSheet(app, (item) => { const e2 = ev(); if (!e2) return; S.open = SL.addExtra(e2, item, S.open); save(); paintRows(); toast(t('sl.passAdded', { ref: item.ref })); });

  /* --- меню «⋯» --- */
  const menu = (anchor) => {
    const e = ev(); if (!e) return;
    const items = [{ icon: IC.copy, label: t('sl.text'), run: () => textSheet(app, ev()) }, { icon: IC.send, label: t('share.title'), run: () => import('./share.js').then((m) => m.shareSheet(app, { ev: ev() })).catch((er) => logErr('setlist', er)) }];
    if (isDesk() && plan(e).n > 1) items.push({ icon: IC.same, label: t('dsk.same'), run: () => import('./stage.js').then((m) => { const e2 = ev(), L2 = (e2.songs || []).map((id) => store.songById(id)).filter(Boolean), files = audioFiles(app), sm = m.SAME_TR(e2, L2, files); m.sameKey(e2, L2, files, sm.on); save(); paintRows(); }).catch((er) => logErr('setlist', er)) });
    items.push({ icon: IC.copy, label: t('sl.copyTitle'), run: () => { if (!save()) return; copySheet(app, evId, (nid) => { toast(t('sl.copied', { d: whenTxt(store.state.events.find((x) => x.id === nid).start) })); onChange(nid); }); } });
    items.push({ icon: IC.tpl, label: t('sl.tpl'), run: () => {
      if (!save()) return;
      const src = liveEvents(store.state).find((x) => x.id === evId); if (!src) return;
      const ne = SL.cloneSetlist(src, { template: true });
      try { saveEvent(store, ne); } catch (er) { logErr('setlist', er); toast(t('sl.saveErr')); return; }
      log('setlist', 'шаблон из сет-листа: ' + (ne.songs || []).length + ' пунктов');
      onChange(ne.id); toast(t('sl.tplMade'));
      if (shEd) shEd.close();
      setlistEditor(app, ne.id, opts);
    } });
    if (!onStage()) items.push({ icon: IC.trash, label: t('sl.delete'), danger: true, run: () => {
      const e2 = ev(); if (!e2) return;
      confirm(t('sl.delTitle'), t('sl.delText', { t: e2.title || t('stage.untitled') }), t('sl.delete')).then((ok) => {
        if (!ok) return;
        if (evId) { deleteEvent(store, evId); log('setlist', 'сет-лист удалён: «' + (e2.title || '') + '», пунктов ' + (e2.songs || []).length); onChange(evId); }
        draft = null; dirty = false; toast(t('sl.deleted'));
        if (shEd) shEd.close();
      });
    } });
    holdMenu(anchor, items, '');
  };

  sheet(bodyHTML, (el, sh) => {
    root = el; shEd = sh;
    if (isDesk()) el.classList.add('wide');
    el.classList.add('sleditor');
    // правка названия, заметки: в модель сразу, в календарь — по завершении (change) и при закрытии
    el.addEventListener('input', (ev2) => {
      const e = ev(); if (!e) return;
      if (ev2.target.matches('[data-slf="title"]')) { e.title = ev2.target.value.trim(); dirty = true; return; }
      const row = ev2.target.closest('[data-slrow]'), id = row && row.dataset.slrow, xi = id && e.items ? e.items[id] : null;
      if (xi && xi.kind === 'note') {
        if (ev2.target.matches('[data-slxt]')) { xi.title = ev2.target.value.trim().slice(0, 60); const b = row.querySelector('.slmn b'); if (b) b.textContent = xi.title || t('sl.x.note'); dirty = true; }
        else if (ev2.target.matches('[data-slxx]')) { xi.text = ev2.target.value.slice(0, 4000); dirty = true; }
      }
    });
    el.addEventListener('change', (ev2) => { if (ev2.target.matches('[data-slf], [data-slxt], [data-slxx]') && dirty) save(); });
    el.addEventListener('click', (ev2) => {
      const e = ev();
      if (!e) return;
      const g = (s) => ev2.target.closest(s);
      let b;
      if ((b = g('[data-sladdx]'))) {
        if (!church()) { addNote(); return; }
        holdMenu(b, [{ icon: IC.bible, label: t('sl.addPassage'), run: addPassage }, { icon: IC.note, label: t('sl.addNote'), run: addNote }], '');
        return;
      }
      if ((b = g('[data-slk]'))) { e.kind = b.dataset.slk; save(); paintTop(); return; }
      if (g('[data-sldt]')) { pickDate(); return; }
      if (g('[data-slgoal]')) { SL.setGoal(e, SL.nextGoal(SL.goalOf(e))); if (save()) log('setlist', 'цель по времени: ' + (SL.goalOf(e) || 'нет')); paintTop(); paintSum(); return; }
      if (g('[data-slwarn]')) { S.warn = !S.warn; paintRows(); return; }
      if (g('[data-slsongs]')) { libSheet(); return; }
      if (g('[data-slmenu]')) { menu(g('[data-slmenu]')); return; }
      if (g('[data-slgo]')) { sh.close(); import('./stage.js').then((m) => m.openStage(app, e.id, 0)).catch((er) => { logErr('setlist', er); toast(t('stage.empty')); }); return; }
      if ((b = g('[data-slrm]'))) { removeRow(b.dataset.slrm); return; }
      if ((b = g('[data-slatt]'))) { S.open = ''; openAtt(b.dataset.slatt); return; }
      if ((b = g('[data-slopen]'))) {
        const id = b.dataset.slopen, s = entry(e, id); if (!s) return;
        if (s.extra) { S.open = S.open === id ? '' : id; paintRows(); const r = q('[data-slrow="' + id + '"]'); if (r && S.open) r.scrollIntoView({ block: 'nearest' }); }
        else { S.open = ''; songSheet(id); }
      }
    });
    // порядок: с клавиатуры — стрелки на ручке (TalkBack и клавиатура), пальцем — удержать и вести
    el.addEventListener('keydown', (k) => {
      const gr = k.target.closest && k.target.closest('[data-slgrip]');
      if (!gr || (k.key !== 'ArrowUp' && k.key !== 'ArrowDown')) return;
      const e = ev(); if (!e) return;
      k.preventDefault();
      const id = gr.dataset.slgrip;
      if (SL.moveItem(e, id, k.key === 'ArrowUp' ? -1 : 1)) { save(); paintRows(); const n = q('[data-slgrip="' + id + '"]'); if (n) n.focus({ preventScroll: true }); }
    });
    dragSort(el, '[data-slrow]', 'data-slrow', {
      only: (e0) => !(e0.target.closest && e0.target.closest('.slxp, input, textarea')),
      onDrop: (order) => { const e = ev(); if (!e) return; SL.reorder(e, order); if (save()) log('setlist', 'порядок изменён перетаскиванием'); paintRows(); },
      // удержание без движения — мини-меню строки (слово автора 12.12.2026: ручка мала, всё — удержанием)
      onStill: (row) => {
        const id = row.dataset.slrow, e = ev(); if (!e) return;
        const items = [];
        if (store.songById(id)) items.push({ icon: IC.send, label: t('share.title'), run: () => import('./share.js').then((m) => m.shareSheet(app, { songIds: [id] })).catch((er) => logErr('setlist', er)) });
        if (store.songById(id)) { const na = attCount(e, id); items.push({ icon: CLIP, label: na ? t('att.menuN', { n: na }) : t('att.menu'), run: () => openAtt(id) }); }
        items.push({ icon: IC.plus, label: t('sl.addNote'), run: () => { const id2 = SL.addExtra(ev(), { kind: 'note', title: '', text: '' }, id); S.open = id2; save(); paintRows(); setTimeout(() => { const x = q('[data-slxt]'); x && x.focus(); }, 60); } });
        if (church()) items.push({ icon: IC.plus, label: t('sl.addPassage'), run: () => passageSheet(app, (item) => { const e2 = ev(); if (!e2) return; S.open = SL.addExtra(e2, item, id); save(); paintRows(); toast(t('sl.passAdded', { ref: item.ref })); }) });
        items.push({ icon: IC.trash, label: t('sl.remove'), danger: true, run: () => removeRow(id) });
        holdMenu(row, items, (entry(e, id) || {}).title || '');
      },
    });
    // смахнуть строку влево — убрать (внизу «Отменить»); живое смещение с красной подписью «Убрать»
    let swRow = null;
    swipe(el, {
      min: 90, ms: 1800,
      ok: (e0) => { swRow = e0.target.closest && e0.target.closest('[data-slrow]'); return !!swRow && !e0.target.closest('.slxp, input, textarea') && !document.documentElement.classList.contains('sorting'); },
      live: (dx) => { const trk = swRow && swRow.querySelector('.sltrk'); if (!trk || document.documentElement.classList.contains('sorting')) return; swRow.classList.add('swiping'); trk.style.transform = 'translateX(' + Math.max(-140, Math.min(0, dx)) + 'px)'; },
      rest: () => { const r = swRow; if (!r) return; r.classList.remove('swiping'); const trk = r.querySelector('.sltrk'); if (trk) trk.style.transform = ''; },
      left: () => { const r = swRow; if (r && !document.documentElement.classList.contains('sorting')) removeRow(r.dataset.slrow); },
    });
  }, { onClose: () => {
    // при закрытии (в том числе Escape и «Назад») — дописать название и заметки, если не успели сохраниться
    try { if (dirty && ev()) save(); } catch (er) { logErr('setlist', er); }
    onClose();
  } });
}

/* ---------- отрывок из Писания (слово автора 06.12.2026; шторка по макету 13.12.2026) ---------- */

// Выбор книги, главы и стихов из встроенной Библии (без сети); в сет-лист кладётся снимок текста: item = { kind:'bible', ref, text }
export function passageSheet(app, done) {
  const S = { code: 'JOH', ch: 3, v1: 16, v2: 18, verses: null, err: false, tries: 0 };
  const book = () => BOOKS.find((b) => b.code === S.code) || BOOKS[0];
  const nV = () => (S.verses ? S.verses.length : 0);
  const pass = () => (S.verses ? passage(S.code, S.ch, S.v1, S.v2, S.verses) : null);
  const num = (k, lab, v, dis) => '<div class="slstep sm"><span class="slcap">' + esc(lab) + '</span><div><button type="button" data-pn="' + k + '" data-d="-1" aria-label="' + esc(lab + ' − ' + t('sl.dec')) + '"' + (dis ? ' disabled' : '') + '>−</button><b class="num" data-pv="' + k + '">' + v + '</b><button type="button" data-pn="' + k + '" data-d="1" aria-label="' + esc(lab + ' + ' + t('sl.inc')) + '"' + (dis ? ' disabled' : '') + '>+</button></div></div>';
  const previewHTML = () => {
    const p = pass();
    if (S.err) return '<div class="slprev err"><p>' + esc(t('sl.passErr')) + '</p><button type="button" class="slb" data-pretry>' + esc(t('sl.passRetry')) + '</button></div>';
    if (!p) return '<div class="slprev"><p class="l2">' + esc(t('sl.passLoad')) + '</p></div>';
    return '<div class="slprev"><span class="slpref">' + esc(p.ref + ' · ' + t('sl.passN', { n: p.to - p.from + 1 })) + '</span><span class="slpreview">' + esc(p.text.slice(0, 220) + (p.text.length > 220 ? '…' : '')) + '</span></div>';
  };
  const body = () => '<div class="slsh"><div class="slshh"><b>' + esc(t('sl.addPassage')) + '</b></div>' +
    '<div class="slcap">' + esc(t('sl.passBook')) + '</div><div class="slstrip hscroll" data-pbooks role="group" aria-label="' + esc(t('sl.passBook')) + '">' +
    BOOKS.map((b) => '<button type="button" class="slcat' + (b.code === S.code ? ' on' : '') + '" data-pbook="' + b.code + '" aria-pressed="' + (b.code === S.code) + '">' + esc(b.name) + '</button>').join('') + '</div>' +
    '<div class="slpair tri" data-pnums></div><div data-ppreview></div>' +
    '<div class="slacts2"><button type="button" class="slb sec" data-close>' + esc(t('ui.cancel')) + '</button><button type="button" class="slb fill" data-pok disabled>' + esc(t('sl.passAdd')) + '</button></div></div>';
  sheet(body, (el, sh) => {
    el.classList.add('slsheet');
    const f = (s) => el.querySelector(s);
    const paint = () => {
      f('[data-pnums]').innerHTML = num('ch', t('sl.passCh'), S.ch, false) + num('v1', t('sl.vFrom'), S.v1 || t('sl.passAll'), !S.verses) + num('v2', t('sl.vTo'), S.v2 > S.v1 && S.v1 ? S.v2 : '—', !S.verses || !S.v1);
      f('[data-ppreview]').innerHTML = previewHTML();
      f('[data-pok]').disabled = !pass();
      el.querySelectorAll('[data-pbook]').forEach((b) => { const on = b.dataset.pbook === S.code; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    };
    const load = async () => {
      const t0 = Date.now(), what = S.code + ' гл. ' + S.ch;
      S.verses = null; S.err = false; paint();
      try { const bk = await loadBook(S.code); S.verses = bk[S.ch - 1] || []; if (!S.verses.length) throw new Error('глава пуста'); S.v1 = Math.min(S.v1, S.verses.length); S.v2 = Math.min(S.v2, S.verses.length); if (S.v2 <= S.v1) S.v2 = 0; log('setlist', 'отрывок загружен: ' + what + ', стихов ' + S.verses.length + ', ' + (Date.now() - t0) + ' мс'); }
      catch (er) { S.err = true; S.verses = null; S.tries++; log('setlist', 'отрывок не загрузился: ' + what + ', попытка ' + S.tries + ', ' + (er && er.message || er) + ', ' + (Date.now() - t0) + ' мс', 'w'); }
      paint();
    };
    el.addEventListener('click', (e) => {
      const g = (s) => e.target.closest(s);
      let b;
      if ((b = g('[data-pbook]'))) { if (b.dataset.pbook !== S.code) { S.code = b.dataset.pbook; S.ch = 1; S.v1 = 0; S.v2 = 0; load(); } return; }
      if (g('[data-pretry]')) { load(); return; }
      if (g('[data-pok]')) { const p = pass(); if (!p) return; log('setlist', 'отрывок добавлен в сет-лист: ' + p.ref); sh.close(); done({ kind: 'bible', ref: p.ref, text: p.text }); }
    });
    holdRepeat(el, '[data-pn]', (b) => {
      const d = +b.dataset.d, k = b.dataset.pn, n = nV();
      if (k === 'ch') { const ch = Math.max(1, Math.min(book().chapters, S.ch + d)); if (ch !== S.ch) { S.ch = ch; S.v1 = 0; S.v2 = 0; clearTimeout(S.tm); S.tm = setTimeout(load, 220); S.verses = null; S.err = false; paint(); } return; }
      if (!n) return;
      if (k === 'v1') { S.v1 = Math.max(0, Math.min(n, S.v1 + d)); if (S.v2 <= S.v1) S.v2 = 0; }
      else if (S.v1) { const nv = d > 0 ? Math.min(n, Math.max(S.v2, S.v1) + 1) : S.v2 - 1; S.v2 = nv <= S.v1 ? 0 : nv; }
      paint();
    });
    const cur = f('[data-pbook="' + S.code + '"]'); paint(); if (cur && cur.scrollIntoView) cur.scrollIntoView({ inline: 'center', block: 'nearest' });
    load();
  });
}

/* ---------- сет-лист словами: посмотреть, скопировать, отправить ---------- */

const TXT_KEY = 'melete.sl.text'; // вид текста («столбиком» / «обычный») — на этом устройстве
export function textSheet(app, e) {
  if (!e) return;
  let cols = true; try { cols = localStorage.getItem(TXT_KEY) !== 'plain'; } catch { /* хранилище закрыто — вид по умолчанию */ }
  const c = ensureCal(app.store.state, t), k = kindOf(c, e.kind);
  const text = () => SL.setlistText(e, app.store.songById, { files: audioFiles(app), when: cap(dayTxt(e.start)) + ' · ' + hm(e.start), noName: k ? k.name : t('sl.edit'), cols });
  if (!text()) { toast(t('sl.textEmpty')); return; }
  sheet(() => snav(t('sl.text')) + '<div class="slsh">' + seg('sltx', [['cols', esc(t('sl.textCols'))], ['plain', esc(t('sl.textPlain'))]], cols ? 'cols' : 'plain', t('sl.text')) +
    '<pre class="sltxt' + (cols ? ' cols' : '') + '" data-sltxt>' + esc(text().replace(/^```\n?/gm, '').trimEnd()) + '</pre>' + (cols ? '<p class="slhint">' + esc(t('sl.textHint')) + '</p>' : '') +
    '<div class="slacts2"><button type="button" class="slb" data-sltsend>' + esc(t('sl.textSend')) + '</button><button type="button" class="slb fill" data-sltcopy>' + esc(t('sl.textCopy')) + '</button></div></div>', (el, sh) => {
    el.classList.add('slsheet');
    el.addEventListener('click', async (e0) => {
      const g = (s) => e0.target.closest(s), b = g('[data-seg="sltx"] [data-v]'), what = (cols ? 'столбиком' : 'обычный') + ', пунктов ' + (e.songs || []).length;
      if (b) { cols = b.dataset.v === 'cols'; try { localStorage.setItem(TXT_KEY, b.dataset.v); } catch { /* вид — удобство */ } sh.update(); }
      else if (g('[data-sltcopy]')) { const ok = await copyText(text()); log('setlist', 'сет-лист текстом (' + what + '): ' + (ok ? 'скопирован' : 'буфер обмена недоступен'), ok ? 'i' : 'w'); toast(t(ok ? 'sl.textCopied' : 'sl.textFail')); if (ok) sh.close(); }
      else if (g('[data-sltsend]')) import('./share.js').then((m) => m.sendText(text(), e.title || t('sl.edit'))).then((x) => log('setlist', 'сет-лист текстом (' + what + '): ' + x)).catch((er) => { log('setlist', 'сет-лист текстом не отправлен: ' + (er && er.message || er), 'w'); toast(t('sl.textFail')); });
    });
  });
}
async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); return true; } catch { /* нет доступа — через выделение */ }
  const a = document.createElement('textarea'); a.value = txt; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
  a.remove(); return ok;
}

/* ---------- копия на новую дату ---------- */

export function copySheet(app, srcId, done = () => {}) {
  const src = liveEvents(app.store.state).find((e) => e.id === srcId);
  if (!src) return;
  const S = { at: SL.nextSameWeekday(src.start, Date.now()) };
  sheet(() => snav(t('sl.copyTitle'), { left: '<button class="link l" data-close>' + esc(t('ui.cancel')) + '</button>', right: '<span></span>' }) +
    '<p class="ftr" style="margin-top:0">' + esc(t('sl.copyHint', { title: src.title || t('stage.untitled') })) + '</p>' +
    '<div class="slplates one"><button type="button" class="slplate dt" data-slcd aria-label="' + esc(t('dp.title') + ': ' + plateTxt(S.at)) + '">' + IC.cal + '<span>' + esc(plateTxt(S.at)) + '</span></button></div>' +
    '<button type="button" class="slbig add on" style="width:100%;margin-top:16px" data-slmake>' + esc(t('sl.copyMake')) + '</button>',
  (el, sh) => el.addEventListener('click', (e) => {
    if (e.target.closest('[data-slcd]')) { dateTimeSheet({ at: S.at, onChange: (ts) => { S.at = ts; const b = el.querySelector('[data-slcd] span'); if (b) b.textContent = plateTxt(ts); } }); return; }
    if (!e.target.closest('[data-slmake]')) return;
    try {
      const ev = SL.copySetlist(app.store, srcId, { start: S.at });
      sh.close();
      if (ev) { log('setlist', 'копия на новую дату: ' + plateTxt(S.at) + ', пунктов ' + (ev.songs || []).length); done(ev.id); }
    } catch (er) { logErr('setlist', er); toast(t('sl.saveErr')); }
  }));
}

/* ---------- история и выбор ---------- */

// Окно «Сет-листы»: впереди и прошедшие по месяцам, поиск по названию и по песне.
// opts: cur — текущий (на сцене); q — начальный поиск; add — id песен: касание сет-листа добавляет их туда (из библиотеки);
// onPick(id) — «Открыть» (по умолчанию — на сцену); work — предложить собрать сет-лист из рабочей сцены; onDone — окно закрыто
// Само окно — в двух местах (14.12.2026): в шторке (setlistsSheet) и прямо на экране «Песни» в сегменте «Сет-листы» (mountSetlists).
// Возвращает разметку без шапки шторки и привязку обработчиков; sh — { close, update } шторки или встроенной панели
function setlistsCore(app, opts = {}) {
  const { cur = '', add = null, work = false, onPick = null, onChanged = () => {} } = opts;
  const store = app.store, c = ensureCal(store.state, t);
  const S = opts.state || { q: opts.q || '', open: '' }; // встроенная панель хранит поиск и раскрытый сет-лист между перерисовками экрана
  const hist = () => SL.historyOf(store.state, { q: S.q, songById: store.songById });
  const rowH = (r) => {
    const open = S.open === r.id && !add, k = kindOf(c, r.kind);
    const sub = [whenTxt(r.start), tn('sl.nSongs', r.n), r.match.length ? '«' + r.match.map((s) => s.title).join('», «') + '»' : ''].filter(Boolean).join(' · ');
    const body = open ? '<div class="slhx"><ol class="slhsongs">' + r.songs.map((s) => '<li>' + esc(s.title) + (s.key ? '<i>' + esc(s.key) + '</i>' : '') + '</li>').join('') + '</ol>' +
      '<div class="slacts"><button type="button" class="btn fill" data-slhopen="' + r.id + '">' + esc(t('sl.open')) + '</button><button type="button" class="btn" data-slhedit="' + r.id + '">' + esc(t('sl.editBtn')) + '</button>' +
      '<button type="button" class="btn" data-slhtext="' + r.id + '">' + esc(t('sl.text')) + '</button><button type="button" class="btn" data-slhcopy="' + r.id + '">' + esc(t('sl.copy')) + '</button><button type="button" class="btn" data-slhtpl="' + r.id + '">' + esc(t('sl.tpl')) + '</button></div></div>' : '';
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
  const inner = () =>
    '<div class="slhtop"><label class="search slsearch"><svg viewBox="0 0 16 16"><circle cx="7" cy="7" r="5"/><path d="m11 11 3.5 3.5"/></svg><input type="search" data-slhq placeholder="' + esc(t('sl.histSearch')) + '" aria-label="' + esc(t('sl.histSearch')) + '" value="' + esc(S.q) + '"></label>' +
    '<button class="btn fill slnew" data-slnew aria-label="' + esc(t('sl.new')) + '">' + IC.plus + '<span>' + esc(t('sl.newBtn')) + '</span></button></div>' +
    (opts.cal && !add ? '<div class="group"><button class="cell act" data-slcal><span class="grow">' + esc(t('cal.title')) + '</span><span class="l2" aria-hidden="true">›</span></button></div>' : '') + // вход в календарь рядом с сет-листами
    (work && workSongs().length ? '<div class="group"><button class="cell act center" data-slwork>' + esc(t('sl.fromWork', { n: workSongs().length })) + '</button></div>' : '') +
    '<div data-slhlist>' + listHTML() + '</div>';
  const bind = (el, sh) => {
    const repaint = () => { const l = el.querySelector('[data-slhlist]'); if (l) l.innerHTML = listHTML(); };
    el.addEventListener('input', (e) => { if (e.target.matches('[data-slhq]')) { S.q = e.target.value; S.open = ''; repaint(); } });
    el.addEventListener('click', async (e) => {
      const g = (s) => e.target.closest(s);
      let b;
      if (g('[data-slnew]')) { setlistEditor(app, null, { songs: add || [], onChange: onChanged, onClose: () => { if (add) { sh.close(); } else sh.update(); } }); if (add) toast(t('sl.pickAdded', { t: t('sl.new'), n: add.length })); return; }
      if (g('[data-slcal]')) { sh.close(); if (app.go) app.go('calendar'); return; }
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
      if ((b = g('[data-slhtext]'))) { textSheet(app, liveEvents(store.state).find((x) => x.id === b.dataset.slhtext)); return; }
      if ((b = g('[data-slhcopy]'))) { copySheet(app, b.dataset.slhcopy, (nid) => { S.open = nid; S.q = ''; sh.update(); toast(t('sl.copied', { d: whenTxt(store.state.events.find((x) => x.id === nid).start) })); onChanged(nid); setTimeout(() => { const r = el.querySelector('.slh.open'); r && r.scrollIntoView && r.scrollIntoView({ block: 'center' }); }, 60); }); return; }
      if ((b = g('[data-slhtpl]'))) {
        const src = liveEvents(store.state).find((x) => x.id === b.dataset.slhtpl); if (!src) return;
        const ev = SL.cloneSetlist(src, { template: true });
        saveEvent(store, ev); onChanged(ev.id);
        setlistEditor(app, ev.id, { onChange: onChanged, onClose: () => sh.update() });
      }
    });
  };
  return { title: add ? t('sl.pickTitle') : t('sl.title'), inner, bind };
}

export function setlistsSheet(app, opts = {}) {
  const core = setlistsCore(app, opts);
  sheet(() => snav(core.title) + core.inner(), (el, sh) => core.bind(el, sh), { onClose: opts.onDone || (() => {}) });
}

// Сегмент «Сет-листы» на экране «Песни» (телефон): то же окно прямо в ленте, без шторки; закрывать нечего
export function mountSetlists(app, host, opts = {}) {
  const core = setlistsCore(app, opts);
  const paint = () => { host.innerHTML = core.inner(); };
  paint();
  core.bind(host, { close: () => {}, update: paint });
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
