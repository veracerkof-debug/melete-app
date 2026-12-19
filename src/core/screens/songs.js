// «Песни»: список с категориями, поиском, фильтрами и сортировкой; карточка песни; форма песни; метки.
// Перенесено из legacy/practice.html (libraryHTML, songHTML, tempoChart, songForm, libManager, itemEditor, pickHTML).
import { takesOf } from './compare.js';
import { t, tn, getLang } from '../../i18n/index.js';
import { esc, icb, seg, sheet, snav, toast, icons } from '../../ui/index.js';
import { isDemo } from '../demo.js';
import { fmtDur } from '../format.js';
import { songStats } from '../stats.js';
import {
  ensureLib, genreOf, tagOf, textColor, listSongs, countInTag, SORTS, PALETTE,
  newLibItem, saveLibItem, deleteLibItem, getPct, emptySong, saveSong,
} from '../library.js';
import { songGroups, edgeColors, songsView, NONE_KEY } from '../songgroups.js';
import { allKeys } from '../songkeys.js';
import { songKey } from '../stage.js';
import { keyLabel } from '../../music/transpose.js';
import { topbar, relDay, mRing, mBadge, mInput, bindM, BACK, CHEV, IC, PLAY } from './common.js';
import { scaleOf } from '../library.js';
import { songEventsHTML } from './calendar.js';
import { lookup, KEYS, keyName } from '../songinfo.js';
import { analyzeAudio } from '../songanalyze.js';
import { fileSongs, linkSong } from '../files.js';
import { log } from '../log.js';
import { SHARE_IC } from './share.js';
import { isDesk } from '../../ui/desk.js';
import { playedStats } from '../setlists.js';
import { rowKeyHTML, rowColsHTML, previewHTML, textHTML, panelHTML } from './songsdesk.js';
import { songMaterials, songMedia } from '../materials.js';
import { openSongMaterial, addMaterialSheet } from './materials.js';

const chipHTML = (it, cls, attrs) => '<span class="lchip ' + (cls || '') + '" style="--c:' + it.color + ';--t:' + textColor(it) + '" ' + (attrs || '') + '>' + esc(it.name) + '</span>';
const diffLabel = (d) => t('diff.' + d);
const TAG_IC = '<svg viewBox="0 0 16 16"><path d="M2.5 3.5h5l6 6-4 4-6-6z" fill="none"/><circle cx="5.3" cy="6.2" r=".9"/></svg>';
const SF_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M7 12h10M10 17h4"/></svg>';
const ADD_IC = '<svg viewBox="0 0 16 16"><path d="M8 2v12M2 8h12"/></svg>';

/* ---------- список ---------- */

// Импорт: стрелка в лоток
const IMPORT_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14"/></svg>';

// Шторка «Сортировка и фильтр»: порядок и что показать — своими кнопками, без системных выпадающих списков
export function songFilterSheet(app, view, rerender) {
  const o = view.fopts || { cur: '', dups: 0, arch: 0, genres: [] };
  const row = (attr, on, label) => '<button class="cell" ' + attr + ' role="radio" aria-checked="' + on + '"><span class="grow" style="text-align:left">' + esc(label) + '</span>' + (on ? icons.check : '') + '</button>';
  const chip = (attr, on, label) => '<button type="button" class="lchip pick ck' + (on ? ' on' : '') + '" ' + attr + ' aria-pressed="' + on + '" style="--c:var(--tint);--t:var(--on-tint)">' + esc(label) + '</button>';
  const api = sheet(() => snav(t('songs.sortFilter')) + '<div class="hdr">' + t('songs.sort') + '</div><div class="group" role="radiogroup">' +
    SORTS.map((v) => row('data-sf="sort:' + v + '"', view.sort === v, t('sort.' + v))).join('') + '</div>' +
    '<div class="hdr">' + t('songs.filter') + '</div><div class="group" role="radiogroup">' + row('data-sf="flt:"', o.cur === '', t('songs.all')) +
    (o.dups ? row('data-sf="flt:x:dup"', o.cur === 'x:dup', t('songs.dups') + ' · ' + o.dups) : '') + (o.arch ? row('data-sf="flt:x:arch"', o.cur === 'x:arch', t('songs.arch') + ' · ' + o.arch) : '') + '</div>' +
    (o.genres.length ? '<div class="hdr">' + t('libm.genres') + '</div><div class="cellcol"><div class="pickrow">' + o.genres.map((g) => chip('data-sf="flt:g:' + esc(g) + '"', o.cur === 'g:' + g, g)).join('') + '</div></div>' : '') +
    '',
  (el) => el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sf]'); if (!b) return;
    const [k, ...r] = b.dataset.sf.split(':'), v = r.join(':');
    if (k === 'sort') view.sort = v;
    else { view.dup = v === 'x:dup'; view.arch = v === 'x:arch'; view.sel = null; view.genre = v.startsWith('g:') ? v.slice(2) : ''; if (v) view.tag = ''; }
    api.close(); rerender();
  }));
}

/* ---------- библиотека песен: шапка, теги-чипы, разделы, полоса букв, «Вид списка» (макет 14.12.2026) ---------- */

const SEARCH_IC = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="5"/><path d="m11 11 3.5 3.5"/></svg>';
const VIEW_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>';
const PLUS_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

// Шапка (телефон, 14.12.2026): «Песни N» · вид списка · «+» (меню «Новая песня», импорт); ниже сегмент «Песни | Сет-листы»
// и строка поиска, как в iOS 11–14 (отдельная круглая кнопка поиска убрана); «Отмена» — пока в поиске есть текст
function slHeadHTML(view, total) {
  const ib = (attr, ic, label, cls) => '<button type="button" class="slib' + (cls || '') + '" ' + attr + ' aria-label="' + esc(label) + '" title="' + esc(label) + '">' + ic + '</button>';
  const sets = view.lseg === 'sets', viewOn = view.sort !== 'title' || !!view.genre || !!view.arch;
  return '<div class="lbh"><div class="lbttl"><span class="lbtt">' + t('songs.title') + '</span>' + (sets ? '' : '<span class="lbcnt num">' + total + '</span>') + '</div>' +
    (sets ? '' : ib('data-act="songview"', VIEW_IC, t('sv.title'), viewOn ? ' on' : '') + ib('data-act="songadd"', PLUS_IC, t('songs.add'), ' fill')) + '</div>' +
    '<div class="lbseg">' + seg('lseg', [['songs', esc(t('songs.title'))], ['sets', esc(t('sl.title'))]], sets ? 'sets' : 'songs', t('songs.segAria')) + '</div>' +
    (sets ? '' : '<div class="lbh lbsr"><label class="search lbsearch">' + SEARCH_IC + '<input type="search" placeholder="' + t('songs.searchHint') + '" aria-label="' + t('songs.searchAria') + '" value="' + esc(view.q) + '" data-input="q"></label>' +
      (view.q ? '<button type="button" class="link b slcancel" data-act="songsearchx">' + t('ui.cancel') + '</button>' : '') + '</div>');
}

// Полоса тегов (только фильтры; сет-листы — сегмент сверху): «Все · N» · теги с цветной точкой · «Без тега»; повторное касание тега снимает фильтр
function tagChipsHTML(L, songs, view) {
  const used = L.tags.map((x) => ({ x, n: countInTag(songs, L, x.id) })).filter((o) => o.n > 0 || view.tag === o.x.id), nNone = countInTag(songs, L, NONE_KEY);
  const chip = (id, label, n, color) => '<button type="button" class="slchip' + (view.tag === id ? ' on' : '') + '" data-act="tagf" data-c="' + esc(id) + '" aria-pressed="' + (view.tag === id) + '">' +
    (color ? '<i class="cdot" style="background:' + color + '"></i>' : '') + esc(label) + '<span class="n num">' + n + '</span></button>';
  return '<div class="slchips hscroll" role="group" aria-label="' + esc(t('form.tags')) + '">' +
    chip('', t('songs.all'), songs.length, '') + used.map((o) => chip(o.x.id, o.x.name, o.n, o.x.color)).join('') +
    (used.length && nNone ? chip(NONE_KEY, t('songs.noTag'), nNone, '') : '') + '</div>';
}

const headHTML = (g, mode) => '<div class="slhd' + (mode === 'tags' ? ' tgm' : '') + '" data-g="' + esc(g.key) + '">' + (mode === 'tags' && g.color ? '<i class="cdot" style="background:' + g.color + '"></i>' : '') +
  '<span>' + esc(g.key === NONE_KEY ? t('songs.noTag') : g.title) + '</span><b class="num">' + g.items.length + '</b></div>';

// Значок справа: тональность (или «~» по аккордам; нет — тире) и пять чёрточек выученности
function keyBadge(s) {
  const ks = allKeys(s);
  if (ks.length) return ks.join(' / ');
  const k = songKey(s);
  return k && !k.assumed ? '~' + keyLabel(k) : '—';
}
// Выученность в строке — по шкале из «Оформления»: 1–5 — пять чёрточек, 1–10 — десять, % — число
function barsHTML(pct, n) {
  const sc = n === 100 ? 100 : n === 10 ? 10 : 5;
  if (sc === 100) return '<span class="sbars pct num" role="img" aria-label="' + esc(t('sv.masteryAria', { n: Math.round(pct) + '%' })) + '">' + Math.round(pct) + '%</span>';
  const on = pct > 0 ? Math.min(sc, Math.max(1, Math.round(pct / (100 / sc)))) : 0;
  const lbl = t('sv.masteryAria', { n: on + '/' + sc });
  return '<span class="sbars' + (sc === 10 ? ' ten' : '') + '" role="img" aria-label="' + esc(lbl) + '">' + Array.from({ length: sc }, (_, k) => '<i' + (k < on ? ' class="on"' : '') + '></i>').join('') + '</span>';
}

// Полоса быстрого перехода: буквы А–Я (пустые бледные) или цветные метки разделов-тегов; жесты — screens/songrail.js
function railHTML(rail, mode) {
  return '<div class="arail' + (mode === 'tags' ? ' tgm' : '') + '" data-noswipe role="group" aria-label="' + esc(t(mode === 'tags' ? 'sv.railTags' : 'sv.railAz')) + '">' +
    rail.map((r) => '<span class="' + (r.has ? 'has' : '') + '" data-k="' + esc(r.key) + '"' + (mode === 'tags' ? ' data-t="' + esc(r.key === NONE_KEY ? t('songs.noTag') : r.title || '') + '"><i style="background:' + (r.color || 'var(--l3)') + '"></i></span>' : '>' + esc(r.label) + '</span>')).join('') +
    '</div><div class="abub" hidden></div>';
}

const LAZY_FIRST = 120, LAZY_STEP = 120;
export function libraryHTML(app, view) {
  const L = ensureLib(app.store.state, t), all = app.store.songs(), arch = app.store.archivedSongs(), st = app.store.state.settings;
  if (view.arch && !arch.length) view.arch = false; // архив опустел — обычный список
  const songs = view.arch ? arch : app.store.activeSongs();
  const dk = isDesk(), sv = songsView(st), grouped = !dk && view.sort === 'title' && !view.dup;
  // телефон: своя шапка — «Песни N», поиск, вид списка, «+» (макет «Библиотека песен»); компьютер — прежняя верхняя полоса
  let h = dk ? topbar('<div class="vrow tight"><button class="addbtn" style="margin:0" data-act="libman" aria-label="' + t('songs.labelsAria') + '">' + TAG_IC + '</button>' +
    '<button class="addbtn" style="margin:0" data-act="share" aria-label="' + t('share.team') + '">' + SHARE_IC + '</button>' +
    (st.church ? '<button class="addbtn" style="margin:0" data-act="songImport" aria-label="' + t('songs.import') + '">' + IMPORT_IC + '</button>' : '') +
    '<button class="addbtn" style="margin:0" data-act="addSong" aria-label="' + t('songs.add') + '">' + ADD_IC + '</button></div>', '<span class="tbtitle">' + t('songs.title') + '</span>', false) : slHeadHTML(view, songs.length, sv);
  // сегмент «Сет-листы»: окно сет-листов прямо здесь (shell.js монтирует его в .slinline — setlists.js: mountSetlists)
  if (!dk && view.lseg === 'sets') return h + '<div class="slinline" data-slinline></div>';
  // демо-набор — сверху, убрать одним нажатием (песни с занятиями остаются в статистике)
  const nDemo = songs.filter((x) => isDemo(x.id)).length;
  // блок «планы занятия» с экрана убран (слово автора 01.12.2026): вместо него — разминка перед занятием (screens/warmup.js)
  if (nDemo) h += '<div class="demobar"><span>' + tn('demo.bar', nDemo) + '</span><button class="btn sm" data-act="demoDel">' + t('demo.removeShort') + '</button></div>';
  if (!all.length) return h + '<div class="empty"><b>' + t('songs.emptyTitle') + '</b>' + t('songs.emptyText') + '<br><button class="btn fill" data-act="addSong"><i class="bareic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" style="stroke:currentColor;stroke-width:2.4;fill:none"/></svg></i>' + t('songs.add') + '</button>' +
    (st.church ? '<br><button class="btn" style="margin-top:10px" data-act="songImport">' + t('songs.import') + '</button>' : '') +
    // посмотреть, как всё устроено: демо-набор (убирается в «Данных и копиях»)
    '<br><button class="btn" style="margin-top:10px" data-act="demoAdd">' + t('demo.add') + '</button></div>';
  const { list: list0, usedGenres } = listSongs(songs, app.store.sessions(), L, view, getLang());
  // дубли (слово автора 22.11.2026: после обновления песни множатся): одинаковые название и исполнитель; фильтр «Дубли» и кнопка «Выбрать лишние»
  const nmz = (x) => String(x || '').trim().toLowerCase(), groups = new Map();
  songs.forEach((x) => { if (isDemo(x.id)) return; const k = nmz(x.title) + '|' + nmz(x.artist); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); });
  const dupIds = new Set(); groups.forEach((g) => { if (g.length > 1) g.forEach((x) => dupIds.add(x.id)); });
  const list = view.dup ? list0.filter(({ s }) => dupIds.has(s.id)).sort((a, b) => (nmz(a.s.title) + nmz(a.s.artist)).localeCompare(nmz(b.s.title) + nmz(b.s.artist)) || (a.s.createdAt || 0) - (b.s.createdAt || 0)) : list0;
  // фильтр по жанру, дубли и архив — шторка «Сортировка и фильтр» (из шторки «Вид списка»); теги — полоса чипов над списком
  const cur = view.arch ? 'x:arch' : view.dup ? 'x:dup' : view.genre ? 'g:' + view.genre : '';
  view.fopts = { cur, dups: dupIds.size, arch: arch.length, genres: usedGenres.map((g) => g.name) };
  if (dk) { // компьютер: строка поиска с фильтром и сет-листами, как раньше
    const slBtn = view.sel instanceof Set ? '' : '<button class="btn sm fill slbtn slword" data-act="setlists">' + t('sl.title') + '</button>';
    const sfBtn = '<button class="ic sm sfbtn' + ((cur !== '' || view.sort !== 'title') ? ' on' : '') + '" data-act="songfilter" aria-label="' + esc(t('songs.sortFilter')) + '" title="' + esc(t('songs.sortFilter')) + '">' + SF_IC + '</button>';
    h += '<div class="srow slsrow"><label class="search"><svg viewBox="0 0 16 16"><circle cx="7" cy="7" r="5"/><path d="m11 11 3.5 3.5"/></svg><input type="search" placeholder="' + t('songs.search') + '" aria-label="' + t('songs.searchAria') + '" value="' + esc(view.q) + '" data-input="q"></label>' +
      sfBtn + slBtn + '</div>';
  }
  // теги — одна полоса чипов: «Все · N», теги с цветной точкой, «Без тега»; повторное касание снимает фильтр
  if (!view.dup) h += tagChipsHTML(L, songs, view);
  // «Выбрать» отдельной кнопкой убрано (слово автора 01.12.2026): удержать песню — выбор; сет-листы — малая кнопка в строке поиска
  if (!list.length) return h + '<div class="empty">' + t('songs.notFound') + '</div>';
  // выбор нескольких песен (слово автора 22.11.2026): удержать песню → «Выбрать»; касание отмечает; внизу — действия
  const sel = view.sel instanceof Set ? view.sel : null;
  if (sel) [...sel].forEach((id) => { if (!app.store.songById(id)) sel.delete(id); });
  const allOn = !!sel && list.length > 0 && list.every(({ s }) => sel.has(s.id));
  const archBar = view.arch && !sel ? '<div class="selbar"><span class="selt">' + t('songs.archHint') + '</span><button class="link b" data-act="selmode">' + t('songs.selMode') + '</button></div>' : '';
  const dupBar = view.dup && !sel && list.length ? '<div class="selbar"><span class="selt">' + t('songs.dupsHint') + '</span><button class="link b" data-act="dupsel">' + t('songs.dupsPick') + '</button></div>' : '';
  const selBar = sel ? '<div class="selbar" role="group"><button class="link selallb' + (allOn ? ' on' : '') + '" data-act="selall" role="checkbox" aria-checked="' + allOn + '"><i class="selbox" aria-hidden="true"></i>' + t(allOn ? 'songs.selNone' : 'songs.selAll') + '</button><button class="link" data-act="selinv">' + t('songs.selInv') + '</button><b class="selt" aria-live="polite">' + t('songs.selN', { n: sel.size }) + '</b><button class="link b" data-act="seldone">' + t('songs.selDone') + '</button></div>' : '';
  const selAct = sel ? '<div class="selacts"><button class="cell act slsel" data-act="selset"' + (sel.size ? '' : ' disabled') + '>' + t('songs.toSet') + '</button><button class="cell act" data-act="selsend"' + (sel.size ? '' : ' disabled') + '>' + t('share.title') + '</button><button class="cell act" data-act="selcat"' + (sel.size ? '' : ' disabled') + '>' + t('songs.selTag') + '</button><button class="cell act" data-act="' + (view.arch ? 'selunarch' : 'selarch') + '"' + (sel.size ? '' : ' disabled') + '>' + t(view.arch ? 'songs.unarch' : 'songs.toArch') + '</button><button class="cell act danger" data-act="seldel"' + (sel.size ? '' : ' disabled') + '>' + t('song.delete') + '</button></div>' : '';
  // компьютер: таблица слева, предпросмотр выбранной песни справа (songsdesk.js, desk-songs.css)
  const prevId = dk && !sel ? (list.some(({ s }) => s.id === view.prev) ? view.prev : list[0].s.id) : '';
  // Длинный список (слабые устройства, слово автора 13.12.2026): сначала первые LAZY_FIRST строк, остальные — порциями,
  // когда прокрутка подходит к концу (shell.js: moreSongs). Выбор нескольких и компьютер — весь список сразу (там нужны все строки)
  const lazy = !dk && !sel && list.length > LAZY_FIRST + 60, sigq = [view.q, view.tag, view.genre, view.dup, view.arch, view.sort, sv.mode].join('|');
  if (view.limSig !== sigq) { view.limSig = sigq; view.lim = 0; }
  // последовательность: заголовки разделов (виды А–Я и «по тегам») и строки песен — в одном плоском списке, чтобы заголовки липли к верху
  const gr = grouped ? songGroups(list, sv.mode, L, getLang()) : null;
  const seq = [];
  if (gr) gr.groups.forEach((g) => { seq.push({ head: g }); g.items.forEach((x) => seq.push(x)); }); else list.forEach((x) => seq.push(x));
  let at = lazy ? Math.min(seq.length, Math.max(view.lim || 0, LAZY_FIRST)) : seq.length;
  const noArtist = t('songs.noArtist');
  const rowHTML = (x) => {
    if (x.head) return headHTML(x.head, sv.mode);
    const { s, st: ss } = x, edges = edgeColors(L, s);
    const sub = [s.artist, sv.min && !st.toolsOnly && ss.total ? fmtDur(ss.total) : ''].filter(Boolean).join(' · ');
    // теги — цветные точки в строке исполнителя (16.12.2026: полоса цвета у края карточки выглядела криво); без тега — точек нет
    const dots = '<span class="sedge" aria-hidden="true">' + edges.map((c) => '<i' + (c === 'var(--l3)' ? ' class="z"' : '') + ' style="background:' + c + '"></i>').join('') + '</span>';
    // без исполнителя — точки после названия, строка одна; без тега — точек нет (пустой .sedge остаётся скрытым у края)
    const tagged = edges[0] !== 'var(--l3)', inSub = !dk && tagged && !!sub, inTtl = !dk && tagged && !sub;
    const stl = dk ? esc(sub || noArtist) : sub ? (inSub ? dots : '') + '<span class="stt">' + esc(sub) + '</span>' : '';
    return '<button class="stile3' + (sel && sel.has(s.id) ? ' sel' : '') + (prevId === s.id ? ' cur' : '') + '" data-song="' + s.id + '"' + (sel ? ' role="checkbox" aria-checked="' + sel.has(s.id) + '"' : '') + '>' +
      (inSub || inTtl ? '' : dots) + (dk ? rowKeyHTML(s) : '') +
      '<div class="grow"><div class="ttl">' + esc(s.title) + (inTtl ? dots : '') + '</div>' + (stl ? '<div class="st">' + stl + '</div>' : '') + '</div>' + (dk ? rowColsHTML(s) : '') +
      '<div class="val">' + (sv.key ? '<span class="skey num">' + esc(keyBadge(s)) + '</span>' : '') + (sv.bars ? barsHTML(getPct(s), scaleOf(app.store.state.settings)) : '') + '</div></button>';
  };
  view.moreRows = lazy ? () => { const part = seq.slice(at, at + LAZY_STEP); at += part.length; view.lim = at; return { html: part.map(rowHTML).join(''), done: at >= seq.length }; } : null;
  const rail = gr ? railHTML(gr.rail, sv.mode) : '';
  return h + archBar + dupBar + selBar + (dk ? '<div class="dlib"><div class="dlist">' : '') + '<div class="slist lib' + (gr ? ' railed' : '') + '">' + (lazy ? seq.slice(0, at) : seq).map(rowHTML).join('') + (lazy && at < seq.length ? '<div class="slmore" aria-hidden="true"></div>' : '') + '</div>' + rail + (dk ? '</div>' + (sel ? '' : previewHTML(app.store.songById(prevId))) + '</div>' : '') + selAct;
}

/* ---------- карточка песни ---------- */

function tempoChart(pts, target) {
  const W = 320, H = 140, p = 26, ys = pts.map((x) => x.bpm).concat(target ? [target] : []);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (hi - lo < 10) { hi += 5; lo -= 5; }
  const x = (i) => p + (W - p - 6) * (i / (pts.length - 1)), y = (v) => 10 + (H - 10 - 22) * (1 - (v - lo) / (hi - lo));
  let s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(t('song.tempoAria', { a: pts[0].bpm, b: pts[pts.length - 1].bpm })) + '">';
  [hi, lo].forEach((v) => { s += '<line x1="' + p + '" x2="' + W + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="var(--sep)"/><text x="0" y="' + (y(v) + 4) + '">' + Math.round(v) + '</text>'; });
  if (target) s += '<line x1="' + p + '" x2="' + W + '" y1="' + y(target) + '" y2="' + y(target) + '" stroke="var(--l2)" stroke-dasharray="3 4"/><text x="' + W + '" y="' + (y(target) - 6) + '" text-anchor="end">' + esc(t('song.goal', { n: target })) + '</text>';
  const pl = pts.map((q, i) => x(i) + ',' + y(q.bpm)).join(' ');
  s += '<polygon fill="var(--tint)" opacity=".12" points="' + x(0) + ',' + (H - 22) + ' ' + pl + ' ' + x(pts.length - 1) + ',' + (H - 22) + '"/><polyline fill="none" stroke="var(--tint)" stroke-width="2.5" stroke-linejoin="round" points="' + pl + '"/>';
  pts.forEach((q, i) => { s += '<circle cx="' + x(i) + '" cy="' + y(q.bpm) + '" r="3.5" fill="var(--cell)" stroke="var(--tint)" stroke-width="2"/>'; });
  const f = (d) => { const z = new Date(d); return z.getDate() + '.' + String(z.getMonth() + 1).padStart(2, '0'); };
  return s + '<text x="' + p + '" y="' + (H - 4) + '">' + f(pts[0].t) + '</text><text x="' + W + '" y="' + (H - 4) + '" text-anchor="end">' + f(pts[pts.length - 1].t) + '</text></svg>';
}

const MAT_IC = {
  text: '<svg viewBox="0 0 24 24"><rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/></svg>',
  audio: '<svg viewBox="0 0 24 24"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/></svg>',
  proj: '<svg viewBox="0 0 24 24"><path d="M5 14v-2a7 7 0 0 1 14 0v2"/><rect x="3" y="14" width="4" height="7" rx="2"/><rect x="17" y="14" width="4" height="7" rx="2"/></svg>',
};
function materialsHTML(app, s) {
  const list = songMaterials(app, s);
  const ic = (k) => MAT_IC[k] || MAT_IC.text, col = (k) => (k === 'audio' || k === 'proj' ? 'var(--pk,#C46C97)' : 'var(--bn,#A2845E)');
  return '<div class="hdr2" style="display:flex;justify-content:space-between;align-items:center"><span class="ttl2">' + t('mat.title') + '</span><button class="link b r" data-mat-add="' + s.id + '">' + esc(t('mat.add')) + '</button></div>' + (list.length ? '' : '<p class="ftr" style="margin:4px">' + esc(t('mat.empty')) + '</p>') + '' + (list.length ? '<div class="group matlist" data-mats="' + s.id + '">' : '<div hidden data-mats="' + s.id + '">') + list.map((m, i) => {
    const text = m.kind === 'text', title = text ? t('mat.text') : m.name || t('mat.' + m.kind);
    const sub = text ? t('mat.parts', { n: m.parts }) + (m.first ? ' · ' + m.first : '') : [t('mat.' + m.kind), m.sub].filter(Boolean).join(' · ');
    return '<div class="cell matrow" role="button" tabindex="0" data-mat-i="' + i + '"' + (text ? ' data-edtext="' + s.id + '"' : '') + '><span class="ticon" style="color:' + col(m.kind) + '">' + ic(m.kind) + '</span><span class="grow"><span class="ttl">' + esc(title) + '</span><span class="st">' + esc(sub) + '</span></span>' +
      CHEV + '</div>';
  }).join('') + '</div>';
}

// Аудио и видео песни — отдельный блок (слово автора 01.12.2026): записи медиатеки; строка открывает занятие с песней и медиатеку, «+ Добавить» — то же
function mediaHTML(app, s) {
  const list = songMedia(app, s);
  const mb = (r) => ((r.size || (r.blob && r.blob.size) || 0) / 1048576).toFixed(1).replace('.', ',') + ' МБ';
  return '<div class="hdr2" style="display:flex;justify-content:space-between;align-items:center"><span class="ttl2">' + t('mat.media') + '</span><button class="link b r" data-med-add="' + s.id + '">' + esc(t('mat.mediaAdd')) + '</button></div>' +
    (list.length ? '<div class="group matlist" data-meds="' + s.id + '">' + list.map((r) => '<button class="cell matrow" data-med-i="' + esc(r.id) + '"><span class="ticon" style="color:var(--pk,#C46C97)">' + MAT_IC.audio + '</span><span class="grow"><span class="ttl">' + esc(r.name || '') + '</span><span class="st">' + (r.video ? t('mat.video') : t('mat.audio')) + ' · ' + mb(r) + '</span></span>' + CHEV + '</button>').join('') + '</div>' : '<p class="ftr" style="margin:6px 4px 0">' + esc(t('mat.mediaEmpty')) + '</p>');
}

export function songHTML(app, id) {
  if (app.guest) queueMicrotask(() => app.guest.hostAt(id)); // раздача: хозяин открыл песню — гости, что следуют, тоже (guest.js)
  const s = app.store.songById(id);
  if (!s) return null;
  const L = ensureLib(app.store.state, t), st = songStats(app.store.sessions(), id), p = getPct(s), plain = !!app.store.state.settings.toolsOnly, short = ((app.store.state.settings.profile || {}).level) === 'beginner'; // новичку — короткая карточка
  const g = genreOf(L, s.genre), tg = (s.tags || []).map((x) => tagOf(L, x)).filter(Boolean);
  if (!isDesk()) return songPhoneHTML(app, s, { L, st, p, plain, short, g, tg });
  let h = '<div class="navrow"><button class="link" data-go="library">' + BACK + t('songs.title') + '</button>' + '<span class="vrow tight">' + icb('data-act="share" data-sid="' + s.id + '"', SHARE_IC, t('share.title'), 'plain') + icb('data-edit="' + s.id + '"', IC.pen, t('song.edit'), 'plain') + '</span></div>' +
    '<div class="large" style="margin:6px 4px 2px">' + esc(s.title) + '</div><p class="sub" style="margin:0 4px 16px">' + esc([s.artist, s.genre].filter(Boolean).join(' · ') || t('songs.noArtist')) + '</p>' +
    (!short && (g || tg.length) ? '<div class="tagrow" style="margin:-8px 4px 14px">' + (g ? chipHTML(g) : '') + tg.map((x) => chipHTML(x)).join('') + '</div>' : '') +
    '<div class="sdcols"><div class="sdmain">' + (isDesk() ? '<div class="dtextcard" data-edtext="' + s.id + '">' + textHTML(s) + '</div>' : '') + '<div class="card shero" data-edinfo="' + s.id + '"><div class="mring">' + mRing(p, 72, scaleOf(app.store.state.settings)) + '</div><div class="grow">' +
    // «Только инструменты»: без времени и числа занятий
    (plain ? '' : '<div class="srow" title="' + t('song.time') + '">' + IC.clock + '<b class="num">' + fmtDur(st.total) + '</b></div>' +
    '<div class="srow" title="' + t('song.sessions') + '">' + IC.stack + '<b class="num">' + st.count + '</b><span>' + (st.last ? relDay(st.last) : '—') + '</span></div>') +
    '<div class="srow" title="' + t('song.tempo') + '">' + IC.metro + '<b class="num">' + (s.currentBpm || '—') + '</b><span>' + (s.targetBpm ? '→ ' + s.targetBpm : '') + ' bpm' + (s.key ? ' · ' + esc(s.key) : '') + '</span></div>' +
    (short ? '' : '<div class="srow">' + IC.bolt + '<span class="dots" role="img" aria-label="' + esc(t('song.diffAria', { n: s.difficulty })) + '">' + [1, 2, 3, 4, 5].map((i) => '<i class="' + (i <= s.difficulty ? 'on' : '') + '"></i>').join('') + '</span></div>') + '</div></div>';
  if (!plain && !short && st.tempo.length >= 2) h += '<div class="card">' + tempoChart(st.tempo, s.targetBpm) + '</div>';
  // Материалы песни — один список (29.11.2026): текст, ноты и табы, MIDI, записи, проекты студии; пусто — блока нет.
  // Строка открывает материал в занятии; удержание строки текста — правка текста на месте
  if (!isDesk()) h += materialsHTML(app, s) + mediaHTML(app, s);
  // «Играли: N раз, последний — …» — по событиям календаря (сет-листы), не по занятиям
  const pl = short ? { count: 0 } : playedStats(app.store.state, s.id);
  if (pl.count) h += '<div class="group slplays" style="margin-top:12px"><button class="cell act" data-act="songsets" data-sid="' + s.id + '"><span class="grow">' + t('sl.played') + '</span><span class="l2">' + esc(tn('sl.times', pl.count) + ' · ' + t('sl.last', { d: relDay(pl.last) })) + '</span></button></div>';
  const nTakes = takesOf(app, s.id).length; // записи песни: «неделю назад и сейчас» (screens/compare.js)
  if (nTakes >= 2 && !short) h += '<div class="group" style="margin-top:12px"><button class="cell act" data-act="compare" data-sid="' + s.id + '"><span class="grow">' + t('cmp.open') + '</span><span class="l2 num">' + nTakes + '</span></button></div>';
  h += '</div><div class="sdside">' + (isDesk() ? panelHTML(app, s, songAudio(app, s.id)) : '') + (short ? '' : songEventsHTML(app, s.id));
  h += '<div style="text-align:center;margin-top:28px"><button class="link" data-act="' + (s.archived ? 'unarch1' : 'arch1') + '" data-sid="' + s.id + '" style="font-size:15px;margin-right:18px">' + t(s.archived ? 'songs.unarch' : 'songs.toArch') + '</button><button class="link" data-del="' + s.id + '" style="color:var(--red);font-size:15px">' + t('song.delete') + '</button></div></div></div>';
  h += '<div class="fab"><button class="btn fill" data-play="' + s.id + '" aria-label="' + t('song.playAria') + '">' + PLAY + '<span>' + t('song.play') + '</span></button></div>';
  return h;
}


// Страница песни на телефоне (разбор экранов 14.12.2026): сгруппированный экран, как карточка контакта в iOS.
// Сверху название, «исполнитель · тональность · темп · жанр», «Играть» и «На сцену»; ниже группы «Материалы», «Прогресс»,
// «История», «О песне». «Изменить» справа сверху — прежняя форма песни; тональность и темп — одна шторка (keytempo.js)
function songPhoneHTML(app, s, { st, p, plain, short, g, tg }) {
  const bpm = s.targetBpm || s.currentBpm, ktxt = [s.key, bpm ? bpm + ' bpm' : ''].filter(Boolean).join(' · ');
  const hd = (k) => '<div class="hdr2"><span class="ttl2">' + esc(t(k)) + '</span></div>';
  let h = '<div class="navrow"><button class="link" data-go="library">' + BACK + t('songs.title') + '</button><button class="link b" data-edit="' + s.id + '">' + esc(t('sp.edit')) + '</button></div>' +
    '<div class="large" style="margin:6px 4px 2px">' + esc(s.title) + '</div><p class="sub" style="margin:0 4px 12px">' + esc([s.artist || t('songs.noArtist'), s.key, bpm ? bpm + ' bpm' : '', s.genre].filter(Boolean).join(' · ')) + '</p>' +
    (!short && (g || tg.length) ? '<div class="tagrow" style="margin:-4px 4px 12px">' + (g ? chipHTML(g) : '') + tg.map((x) => chipHTML(x)).join('') + '</div>' : '') +
    '<div class="spbtns"><button class="btn fill" data-play="' + s.id + '" aria-label="' + t('song.playAria') + '">' + PLAY + '<span>' + t('song.play') + '</span></button>' +
    '<button class="btn" data-act="songstage" data-sid="' + s.id + '">' + esc(t('sp.stage')) + '</button></div>';
  h += materialsHTML(app, s) + mediaHTML(app, s);
  // прогресс: кольцо выученности, время, занятия, темп (удержание — правка на месте, как раньше) и график темпа
  h += hd('sp.progress') + '<div class="card shero" data-edinfo="' + s.id + '"><div class="mring">' + mRing(p, 72, scaleOf(app.store.state.settings)) + '</div><div class="grow">' +
    (plain ? '' : '<div class="srow" title="' + t('song.time') + '">' + IC.clock + '<b class="num">' + fmtDur(st.total) + '</b></div>' +
    '<div class="srow" title="' + t('song.sessions') + '">' + IC.stack + '<b class="num">' + st.count + '</b><span>' + (st.last ? relDay(st.last) : '—') + '</span></div>') +
    '<div class="srow" title="' + t('song.tempo') + '">' + IC.metro + '<b class="num">' + (s.currentBpm || '—') + '</b><span>' + (s.targetBpm ? '→ ' + s.targetBpm : '') + ' bpm</span></div>' +
    (short ? '' : '<div class="srow">' + IC.bolt + '<span class="dots" role="img" aria-label="' + esc(t('song.diffAria', { n: s.difficulty })) + '">' + [1, 2, 3, 4, 5].map((i) => '<i class="' + (i <= s.difficulty ? 'on' : '') + '"></i>').join('') + '</span></div>') + '</div></div>';
  if (!plain && !short && st.tempo.length >= 2) h += '<div class="card">' + tempoChart(st.tempo, s.targetBpm) + '</div>';
  // история: где играли (сет-листы), записи для сравнения, события календаря
  const pl = short ? { count: 0 } : playedStats(app.store.state, s.id), nTakes = short ? 0 : takesOf(app, s.id).length;
  const rows = (pl.count ? '<button class="cell act" data-act="songsets" data-sid="' + s.id + '"><span class="grow">' + t('sl.played') + '</span><span class="l2">' + esc(tn('sl.times', pl.count) + ' · ' + t('sl.last', { d: relDay(pl.last) })) + '</span></button>' : '') +
    (nTakes >= 2 ? '<button class="cell act" data-act="compare" data-sid="' + s.id + '"><span class="grow">' + t('cmp.open') + '</span><span class="l2 num">' + nTakes + '</span></button>' : '');
  if (rows) h += hd('sp.history') + '<div class="group slplays">' + rows + '</div>';
  if (!short) h += songEventsHTML(app, s.id);
  // о песне: тональность и темп (одна шторка), отправка; архив и удаление — ссылками внизу, как раньше
  h += hd('sp.about') + '<div class="group"><button class="cell act" data-act="keytempo" data-sid="' + s.id + '"><span class="grow">' + t('kt.title') + '</span><span class="l2">' + esc(ktxt || '—') + '</span>' + CHEV + '</button>' +
    '<button class="cell act" data-act="share" data-sid="' + s.id + '"><span class="grow">' + t('share.title') + '</span>' + CHEV + '</button></div>';
  h += '<div style="text-align:center;margin:28px 0 12px"><button class="link" data-act="' + (s.archived ? 'unarch1' : 'arch1') + '" data-sid="' + s.id + '" style="font-size:15px;margin-right:18px">' + t(s.archived ? 'songs.unarch' : 'songs.toArch') + '</button><button class="link" data-del="' + s.id + '" style="color:var(--red);font-size:15px">' + t('song.delete') + '</button></div>';
  return '<div class="songpg">' + h + '</div>';
}

/* ---------- правка на месте: удержать плитку → поля → галочка ---------- */

const OK_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
const X_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const editBar = () => '<div class="vrow tight" style="justify-content:flex-end;gap:8px;margin:0 0 8px">' + icb('data-ed-no', X_IC, t('ui.cancel'), 'plain') + icb('data-ed-ok', OK_IC, t('ui.done'), 'plain') + '</div>';

// Меняет только переданные поля песни, остальные не трогает
export function patchSong(app, id, f) {
  const s = app.store.songById(id);
  if (!s) return null;
  return saveSong(app.store, id, {
    title: s.title, artist: s.artist, genre: s.genre, cat: s.cat, tags: s.tags, difficulty: s.difficulty,
    masteryPct: getPct(s), targetBpm: s.targetBpm, currentBpm: s.currentBpm, notes: s.notes, key: s.key, ...f,
  });
}

// Плитка текста: удержание — текст становится полем, ✓ сохраняет, ✕ и Escape — отмена. done() — перерисовать экран
export function editTextInline(app, el, id, done) {
  const s = app.store.songById(id);
  if (!s || el.dataset.editing) return;
  el.dataset.editing = '1';
  el.style.display = 'block';
  el.removeAttribute('data-edtext'); // пока правим — повторное удержание (выделение текста) ничего не открывает
  el.innerHTML = editBar() + '<textarea class="ta" data-ed-ta aria-label="' + esc(t('form.notes')) + '" placeholder="Am   F   C   G" style="width:100%;min-height:calc(50 * var(--vh));box-sizing:border-box">' + esc(s.notes || '') + '</textarea>';
  const ta = el.querySelector('[data-ed-ta]');
  ta.focus({ preventScroll: false });
  const save = () => { patchSong(app, id, { notes: ta.value }); toast(t('ui.done')); done(); };
  el.addEventListener('click', (e) => { if (e.target.closest('[data-ed-ok]')) save(); else if (e.target.closest('[data-ed-no]')) done(); });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Escape') done(); });
}

// Плитка инфо: удержание — название, исполнитель, темп, тональность, сложность, освоение прямо в плитке
export function editInfoInline(app, el, id, done) {
  const s = app.store.songById(id), settings = app.store.state.settings;
  if (!s || el.dataset.editing) return;
  el.dataset.editing = '1';
  el.removeAttribute('data-edinfo');
  let diff = s.difficulty;
  el.style.display = 'block';
  el.innerHTML = editBar() +
    '<label class="cell"><input class="inp left" data-f="title" placeholder="' + t('form.title') + '" aria-label="' + t('form.title') + '" value="' + esc(s.title) + '"></label>' +
    '<label class="cell"><input class="inp left" data-f="artist" placeholder="' + t('form.artist') + '" aria-label="' + t('form.artist') + '" value="' + esc(s.artist) + '"></label>' +
    '<label class="cell"><span>' + t('form.current') + '</span><input class="inp num" data-f="currentBpm" type="number" inputmode="numeric" min="20" max="300" placeholder="—" value="' + esc(s.currentBpm ?? '') + '"></label>' +
    '<label class="cell"><span>' + t('form.target') + '</span><input class="inp num" data-f="targetBpm" type="number" inputmode="numeric" min="20" max="300" placeholder="—" value="' + esc(s.targetBpm ?? '') + '"></label>' +
    '<label class="cell"><span class="grow">' + t('form.key') + '</span><select class="inp sel" data-f="key" aria-label="' + t('form.key') + '"><option value="">—</option>' +
    KEYS.map((k) => '<option value="' + esc(k) + '"' + (s.key === k ? ' selected' : '') + '>' + esc(k) + '</option>').join('') + '</select></label>' +
    '<div class="cellcol">' + seg('difficulty', [1, 2, 3, 4, 5].map((i) => [i, i]), diff, t('form.difficulty')) + '</div>' +
    '<div class="cellcol">' + mInput(getPct(s), settings) + '</div>';
  const readM = bindM(el, settings), val = (k) => el.querySelector('[data-f="' + k + '"]').value;
  const first = el.querySelector('[data-f="title"]');
  first.focus();
  el.addEventListener('click', (e) => {
    const dv = e.target.closest('[data-seg="difficulty"] [data-v]');
    if (dv) { diff = +dv.dataset.v; dv.parentNode.querySelectorAll('button').forEach((c) => c.setAttribute('aria-pressed', c === dv)); return; }
    if (e.target.closest('[data-ed-no]')) { done(); return; }
    if (!e.target.closest('[data-ed-ok]')) return;
    if (!val('title').trim()) { toast(t('libm.needName')); first.focus(); return; }
    const pct = readM();
    patchSong(app, id, { title: val('title'), artist: val('artist'), currentBpm: val('currentBpm'), targetBpm: val('targetBpm'), key: val('key'), difficulty: diff, masteryPct: pct });
    toast(t('ui.done'));
    done();
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') done(); });
}

/* ---------- форма песни ---------- */

function pickHTML(L, kind, sel, multi) {
  return '<div class="pickrow" data-pk="' + kind + '">' + (multi ? '' : '<button type="button" class="lchip off' + (!sel ? ' on' : '') + '" data-pv="">' + t('form.none') + '</button>') +
    L[kind].map((it) => {
      const on = multi ? (sel || []).includes(it.id) : kind === 'genres' ? (sel || '').toLowerCase() === it.name.toLowerCase() : sel === it.id;
      return '<button type="button" class="lchip pick' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-pv="' + (kind === 'genres' ? esc(it.name) : it.id) + '" style="--c:' + it.color + ';--t:' + textColor(it) + '">' + esc(it.name) + '</button>';
    }).join('') + '<button type="button" class="lchip off add" data-pnew="' + kind + '" aria-label="' + t('libm.add.' + kind) + '">＋</button></div>';
}

// Аудиофайлы медиатеки, привязанные к песне
const songAudio = (app, id) => (id && app.files ? app.files.list('audio').filter((r) => fileSongs(r).includes(id) && r.blob) : []);

// onSaved(id) — после сохранения (открыть карточку)
export function songForm(app, id, onSaved, actions = []) {
  const settings = app.store.state.settings, L = ensureLib(app.store.state, t);
  const s = id ? app.store.songById(id) : emptySong(settings);
  // правка подстраивается под материалы песни (слово автора 01.12.2026): показаны только те, что есть; пусто — сразу текст
  const mats = id ? songMaterials(app, s) : [], meds = id ? songMedia(app, s) : [];
  const sfK = [];
  const hasTabs = mats.filter((m) => m.kind !== 'text'), hasAud = meds.filter((r) => !r.video), hasVid = meds.filter((r) => r.video);
  if (String(s.notes || '').trim() || !(hasTabs.length || hasAud.length || hasVid.length)) sfK.push('text');
  if (hasTabs.length) sfK.push('tabs');
  if (hasAud.length) sfK.push('audio');
  if (hasVid.length) sfK.push('video');
  const sfFiles = { tabs: hasTabs.map((m) => ({ n: m.name || t('mat.' + m.kind), sub: [t('mat.' + m.kind), m.sub].filter(Boolean).join(' · '), m })), audio: hasAud.map((r) => ({ n: r.name || '', sub: ((r.size || (r.blob && r.blob.size) || 0) / 1048576).toFixed(1).replace('.', ',') + ' МБ', aud: r })), video: hasVid.map((r) => ({ n: r.name || '', sub: ((r.size || (r.blob && r.blob.size) || 0) / 1048576).toFixed(1).replace('.', ',') + ' МБ', aud: r })) };
  const sfFirst = sfK[0] || 'text';
  const pick = { difficulty: s.difficulty, genres: s.genre || '', tags: (s.tags || []).slice() };
  const body = () => '<form id="songForm">' + snav(t(id ? 'form.song' : 'form.new'), { left: '<button type="button" class="link l" data-close>' + t('ui.cancel') + '</button>', right: '<button class="link b r">' + t('ui.done') + '</button>' }) +
    // слово автора 01.12.2026: главное — название, исполнитель, тональность и темп (рядом с исполнителем) и большое поле текста; остальное свёрнуто в «Ещё»
    '<div class="group"><label class="cell"><input class="inp left sfttl" name="title" required placeholder="' + t('form.title') + '" aria-label="' + t('form.title') + '" value="' + esc(s.title) + '"></label>' +
    '<div class="cell sfrow"><input class="inp left" name="artist" placeholder="' + t('form.artist') + '" aria-label="' + t('form.artist') + '" value="' + esc(s.artist) + '">' +
    '<select class="inp sel sfkey" name="key" aria-label="' + t('form.key') + '"><option value="">' + t('form.key') + '</option>' +
    KEYS.map((k) => '<option value="' + esc(k) + '"' + (s.key === k ? ' selected' : '') + '>' + esc(k) + '</option>').join('') + '</select>' +
    '<input class="inp num sfbpm" name="currentBpm" type="number" inputmode="numeric" min="20" max="300" placeholder="bpm" aria-label="' + t('form.current') + '" value="' + esc(s.currentBpm ?? '') + '"></div>' +
    '<button type="button" class="cell act center" data-find>' + t('find.web') + '</button></div>' +
    '<div id="finddup"></div><div id="findres"></div>' +
    '<div class="pickline" role="group" aria-label="' + t('form.tags') + '" id="pk-tags">' + pickHTML(L, 'tags', pick.tags, true) + '</div>' +
    (id ? '<div class="sfmat" role="group" aria-label="' + t('mat.title') + '">' + sfK.map((k) => '<button type="button" class="sfchip' + (k === sfFirst ? ' on' : '') + '" data-sfm="' + k + '" aria-pressed="' + (k === sfFirst) + '">' + t('form.m.' + k) + '</button>').join('') + '<button type="button" class="sfchip add" data-sfadd>' + t('mat.add') + '</button></div>' : '') +
    '<div class="group sfpanel" data-sfp="text"' + (sfFirst === 'text' ? '' : ' hidden') + '><textarea class="ta sfnotes" name="notes" aria-label="' + t('form.notes') + '" placeholder="Am   F   C   G">' + esc(s.notes || '') + '</textarea></div>' +
    ['tabs', 'audio', 'video'].filter((k) => sfK.includes(k)).map((k) => '<div class="group sfpanel" data-sfp="' + k + '"' + (sfFirst === k ? '' : ' hidden') + '>' + sfFiles[k].map((f, i) => '<button type="button" class="cell act" data-sfo="' + k + ':' + i + '"><span class="grow" style="text-align:left"><span style="display:block">' + esc(f.n) + '</span><span class="l2" style="display:block;font-size:13px">' + esc(f.sub) + '</span></span>' + CHEV + '</button>').join('') + '</div>').join('') +
    '<details class="sfmore"><summary>' + t('form.more') + '</summary><p class="ftr">' + t('find.note') + '</p>' +
    '<div class="hdr">' + t('form.genre') + '</div><div class="group"><div class="cellcol" id="pk-genres">' + pickHTML(L, 'genres', pick.genres) + '</div></div>' +
    '<div class="hdr">' + t('form.difficulty') + '</div><div class="group"><div class="cellcol">' + seg('difficulty', [1, 2, 3, 4, 5].map((i) => [i, i]), pick.difficulty, t('form.difficulty')) +
    '<div class="segcap" data-keep data-hint="difficulty">' + diffLabel(pick.difficulty) + '</div></div></div>' +
    '<div class="hdr">' + t('mastery.title') + '</div><div class="group"><div class="cellcol">' + mInput(getPct(s), settings) + '</div></div>' +
    '<div class="hdr">' + t('form.target') + '</div><div class="group"><label class="cell"><span>' + t('form.target') + '</span><input class="inp num" name="targetBpm" type="number" inputmode="numeric" min="20" max="300" placeholder="—" value="' + esc(s.targetBpm ?? '') + '"></label></div>' +
    // Темп и тональность по записи — на устройстве: привязанные к песне файлы или любой файл (он ещё и ложится в медиатеку и в песню)
    '<div class="hdr">' + t('an.title') + '</div><div class="group">' + songAudio(app, id).map((f) => '<button type="button" class="cell act" data-an="' + esc(f.id) + '"><span class="grow" style="text-align:left">' + esc(f.name) + '</span></button>').join('') +
    '<label class="cell act"><span class="grow">' + t('an.pick') + '</span><input type="file" accept="audio/*,.m4a,.aac,.opus,.ogg,.oga,.flac,.wav,.aif,.aiff,.mka,.wma,.amr,.3gp,.weba,.mp2" data-anfile hidden></label></div>' +
    '<div id="anres"></div><p class="ftr">' + t('an.note') + '</p>' +
    (actions.length ? '<div class="group">' + actions.map((x, i) => '<button type="button" class="cell act' + (x.danger ? ' danger' : '') + '" data-sfact="' + i + '">' + esc(x.label) + '</button>').join('') + '</div>' : '') +
    '</details></form>';
  sheet(body, (el, sh) => {
    const f = el.querySelector('#songForm'), readM = bindM(el, settings);
    const rePk = (k) => { const x = el.querySelector('#pk-' + k); if (x) x.innerHTML = pickHTML(ensureLib(app.store.state, t), k, pick[k], k === 'tags'); };
    const box = (sel, html) => { const b = el.querySelector(sel); if (b) b.innerHTML = html; };
    // Уже есть такая песня? — подсказка по мере ввода названия (сначала свои песни, потом интернет)
    const dup = () => {
      const tt = f.elements.title.value.trim().toLowerCase();
      const same = tt ? app.store.songs().filter((x) => x.id !== id && x.title.trim().toLowerCase() === tt) : [];
      box('#finddup', same.length ? '<p class="ftr" style="color:var(--tint)">' + esc(t('find.dup', { list: same.map((x) => x.title + (x.artist ? ' — ' + x.artist : '')).join('; ') })) + '</p>' : '');
    };
    f.elements.title.addEventListener('input', dup);
    let found = [];
    const find = async () => {
      const tt = f.elements.title.value.trim(), aa = f.elements.artist.value.trim();
      if (!tt && !aa) { toast(t('find.need')); f.elements.title.focus(); return; }
      box('#findres', '<p class="ftr">' + t('find.wait') + '</p>');
      try { found = await lookup(tt, aa); }
      catch (err) { found = []; box('#findres', ''); toast(t('find.err.' + (err.reason || 'failed'))); return; }
      box('#findres', found.length ? '<div class="hdr">' + t('find.results') + '</div><div class="group">' + found.map((r, i) => '<button type="button" class="cell" data-fr="' + i + '"><span class="grow" style="text-align:left;min-width:0"><span style="display:block">' + esc(r.title) + '</span>' +
        '<span class="st l2" style="display:block;font-size:13px">' + esc([r.artist, r.year].filter(Boolean).join(' · ')) + '</span></span>' + CHEV + '</button>').join('') + '</div>' : '<p class="ftr">' + t('find.none') + '</p>');
    };
    // Выбранный результат заполняет название и исполнителя; жанр — если такой уже есть среди меток
    const takeFound = (r) => {
      f.elements.title.value = r.title;
      f.elements.artist.value = r.artist;
      const G = ensureLib(app.store.state, t).genres, g = G.find((x) => r.tags.some((tg) => tg.toLowerCase() === x.name.toLowerCase()));
      if (g && !pick.genres) { pick.genres = g.name; rePk('genres'); }
      box('#findres', '');
      dup();
      toast(t('find.filled'));
    };
    const runAn = async (blob, rec = null) => {
      box('#anres', '<p class="ftr">' + t('an.wait') + '</p>');
      let r;
      try { r = await analyzeAudio(blob); }
      catch (err) { box('#anres', ''); toast(t(err.reason === 'format' ? 'an.format' : 'an.fail')); return; }
      const parts = [];
      if (r.tempo) { const bpm = Math.round(r.tempo.bpm); f.elements.targetBpm.value = bpm; parts.push('≈ ' + bpm + ' bpm'); }
      // запись уже разобрана в медиатеке (модель и аккорды) — берём тональность оттуда: она точнее быстрого разбора здесь
      let alt = r.key && r.key.alt ? r.key.alt : null;
      if (rec && rec.ana && rec.ana.pc != null) { r.key = { pc: rec.ana.pc, minor: !!rec.ana.minor, conf: rec.ana.conf == null ? 0.5 : rec.ana.conf }; alt = rec.ana.alt || alt; }
      if (r.key) { const k = keyName(r.key.pc, r.key.minor); f.elements.key.value = k; parts.push(k); }
      const weak = (r.tempo && r.tempo.conf < 0.15) || (r.key && r.key.conf < 0.15);
      const altName = alt && r.key && (alt.pc !== r.key.pc || !!alt.minor !== !!r.key.minor) ? keyName(alt.pc, alt.minor) : '';
      box('#anres', '<p class="ftr" style="color:var(--ink)">' + (parts.length ? esc(t('an.done', { r: parts.join(' · ') })) + (weak ? ' ' + t('an.weak') : '') : t('an.none')) + '</p>' +
        (altName ? '<button type="button" class="link" data-analt="' + esc(altName) + '">' + esc(t('an.alt', { k: altName })) + '</button>' : ''));
      log('songs', 'анализ для формы песни: ' + parts.join(' · ') + (altName ? ', запасная ' + altName : '') + (rec && rec.ana ? ' (разбор из медиатеки)' : ' (быстрый разбор)'));
    };
    // Выбранный для анализа файл сразу ложится и в медиатеку, и в эту песню (слово автора 01.12.2026: «я закинул, чтобы она добавилась»);
    // у новой песни привязка — при сохранении. Тот же файл (имя и размер) в медиатеке уже есть — берётся он, копии не плодятся
    const added = [];
    const takeFile = async (file) => {
      const name = file.name.replace(/\.[^.]+$/, '');
      let rec = app.files.list('audio').find((r) => !r.stem && r.name === name && (r.size || (r.blob && r.blob.size)) === file.size);
      const t0 = Date.now(), had = !!rec;
      if (!rec) {
        rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), name, size: file.size, type: file.type, songs: [], created: Date.now(), blob: file, video: /^video\//.test(file.type) };
        if (!(await app.files.add(rec))) { log('songs', 'файл для анализа не сохранён в медиатеку: ' + file.name + ', ' + file.size + ' байт', 'w'); toast(t('an.notSaved')); return null; }
      }
      added.push(rec);
      if (id) { linkSong(rec, id, true); await app.files.save(rec); }
      log('songs', 'запись из формы песни: ' + (had ? 'уже в медиатеке' : 'добавлена в медиатеку') + (id ? ', привязана к песне' : ', привяжется при сохранении') + ', ' + file.size + ' байт, ' + (Date.now() - t0) + ' мс');
      const row = el.querySelector('[data-an="' + rec.id + '"]');
      if (!row) { const b = document.createElement('button'); b.type = 'button'; b.className = 'cell act'; b.dataset.an = rec.id; b.innerHTML = '<span class="grow" style="text-align:left"></span>'; b.firstChild.textContent = rec.name; const lab = el.querySelector('[data-anfile]'); lab.closest('label').before(b); }
      toast(t('an.added'));
      return rec;
    };
    el.addEventListener('change', async (e) => {
      const inp = e.target.closest('[data-anfile]');
      if (inp && inp.files && inp.files[0]) { const file = inp.files[0]; inp.value = ''; runAn(file); try { await takeFile(file); } catch (err) { log('songs', 'файл из формы песни: ' + (err && err.message), 'w'); } }
    });
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-find]')) { find(); return; }
      const sm = e.target.closest('[data-sfm]');
      if (sm) { el.querySelectorAll('[data-sfm]').forEach((c) => { c.classList.toggle('on', c === sm); c.setAttribute('aria-pressed', c === sm); }); el.querySelectorAll('[data-sfp]').forEach((p) => { p.hidden = p.dataset.sfp !== sm.dataset.sfm; }); return; }
      const so = e.target.closest('[data-sfo]');
      if (so) { const [k, i] = so.dataset.sfo.split(':'), f = sfFiles[k][+i]; if (!f) return; sh.close(); if (f.m) openSongMaterial(app, id, f.m); else { if (!(app.active && app.active.songId === id)) app.startSession('song', id); if (app.session) app.session.openMaterial({ kind: 'audio', tool: 'audio', patch: {} }); } return; }
      if (e.target.closest('[data-sfadd]')) { sh.close(); addMaterialSheet(app, id); return; }
      const sa = e.target.closest('[data-sfact]');
      if (sa) { const x = actions[+sa.dataset.sfact]; sh.close(); if (x) x.run(); return; }
      const fr = e.target.closest('[data-fr]');
      if (fr) { takeFound(found[+fr.dataset.fr]); return; }
      const an = e.target.closest('[data-an]');
      if (an) { const rec = app.files.get(an.dataset.an); if (rec && rec.blob) runAn(rec.blob, rec); return; }
      const ak = e.target.closest('[data-analt]');
      if (ak) { f.elements.key.value = ak.dataset.analt; ak.remove(); return; }
      const pv = e.target.closest('[data-pv]'), pn = e.target.closest('[data-pnew]'), dv = e.target.closest('[data-seg="difficulty"] [data-v]');
      if (pn) {
        const k = pn.dataset.pnew;
        itemEditor(app, k, null, (it) => { if (it) { if (k === 'tags') pick.tags.push(it.id); else pick[k] = k === 'genres' ? it.name : it.id; } rePk(k); });
        return;
      }
      if (dv) {
        pick.difficulty = +dv.dataset.v;
        dv.parentNode.querySelectorAll('button').forEach((c) => c.setAttribute('aria-pressed', c === dv));
        el.querySelector('[data-hint="difficulty"]').textContent = diffLabel(pick.difficulty);
        return;
      }
      if (!pv) return;
      const k = pv.closest('[data-pk]').dataset.pk, v = pv.dataset.pv;
      if (k === 'tags') { const i = pick.tags.indexOf(v); if (i >= 0) pick.tags.splice(i, 1); else pick.tags.push(v); }
      else pick[k] = pick[k] === v && v ? '' : v;
      rePk(k);
    });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(f), pct = readM();
      const nid = saveSong(app.store, id, {
        title: fd.get('title'), artist: fd.get('artist'), genre: pick.genres, cat: s.cat || null, tags: pick.tags,
        difficulty: pick.difficulty, masteryPct: pct, targetBpm: fd.get('targetBpm'), currentBpm: fd.get('currentBpm'), notes: fd.get('notes'), key: fd.get('key'),
      });
      if (!nid) return;
      if (!id) { added.forEach((r) => { linkSong(r, nid, true); app.files.save(r); }); } // новая песня: добавленные записи — к ней
      sh.close();
      onSaved(nid);
    });
    if (!id) setTimeout(() => f.elements.title.focus(), 80);
  });
}

/* ---------- метки: категории, жанры, теги ---------- */

export function libManager(app, rerender) {
  const body = () => {
    const L = ensureLib(app.store.state, t);
    return snav(t('libm.title')) + ['genres', 'tags'].map((k) => '<div class="hdr">' + t('libm.' + k) + '</div><div class="group">' +
      L[k].map((it) => '<button class="cell" data-ed="' + k + '" data-id="' + it.id + '">' + chipHTML(it) + '<span class="grow"></span>' + CHEV + '</button>').join('') +
      '<button class="cell act" data-ed="' + k + '" data-id="">' + t('libm.add.' + k) + '</button></div><p class="ftr">' + t('libm.hint.' + k) + '</p>').join('');
  };
  sheet(body, (el, sh) => el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ed]');
    if (b) itemEditor(app, b.dataset.ed, b.dataset.id || null, () => { sh.update(); rerender(); });
  }));
}

// Редактор метки; back(item | undefined) — после сохранения, удаления или «Назад»
export function itemEditor(app, kind, id, back) {
  const L = ensureLib(app.store.state, t), ex = id ? L[kind].find((x) => x.id === id) : null, it = ex ? { ...ex } : newLibItem(L, kind);
  const swatches = (attr, cur, list) => '<div class="swgrid">' + list.map((c) => '<button type="button" class="swc' + (cur === c ? ' on' : '') + '" ' + attr + '="' + c + '" style="background:' + c + ';--c:' + c + '" aria-label="' + esc(t('libm.colorAria', { c })) + '" aria-pressed="' + (cur === c) + '"></button>').join('') +
    '<label class="swc custom" aria-label="' + t('libm.customColor') + '"><input type="color" ' + attr + '-in value="' + (cur && cur[0] === '#' ? cur : '#9C7242') + '"></label></div>';
  const preview = () => '<div class="lprevw">' + chipHTML({ ...it, name: it.name || t('libm.name') }, 'big') +
    (kind === 'genres' ? '<div class="stile3 demo" style="--g:' + it.color + '"><div class="grow"><div class="ttl">' + t('libm.demoTitle') + '</div><div class="st">' + t('libm.demoSub') + '</div></div></div>' : '') + '</div>';
  const body = () => snav(t(ex ? 'libm.one.' + kind : 'libm.new.' + kind), { left: '<button class="ic sm plain" data-k="back" aria-label="' + esc(t('ui.back')) + '">' + icons.back + '</button>', right: '<button class="link b r" data-k="save">' + t('libm.save') + '</button>' }) +
    preview() + '<div class="group"><label class="cell"><input class="inp left" id="iname" maxlength="32" placeholder="' + t('libm.name') + '" aria-label="' + t('libm.name') + '" value="' + esc(it.name) + '"></label></div>' +
    '<div class="hdr">' + t('libm.color') + '</div><div class="group"><div class="cellcol">' + swatches('data-col', it.color, PALETTE) + '</div></div>' +
    '<div class="hdr">' + t('libm.textColor') + '</div><div class="group"><div class="cellcol"><div class="seg" role="group" style="margin-bottom:10px">' +
    [['', t('libm.auto')], ['#ffffff', t('libm.white')], ['#1c1c1e', t('libm.black')]].map(([v, n]) => '<button type="button" data-tx="' + v + '" aria-pressed="' + (it.text === v) + '">' + n + '</button>').join('') + '</div>' +
    swatches('data-txc', it.text, ['#A75750', '#9C7242', '#AE934D', '#5F8568', '#567198', '#646493', '#866B9D', '#A95E72']) + '</div></div>' +
    (ex ? '<div class="group" style="margin-top:20px"><button class="cell danger center" data-k="del">' + t('libm.delete') + '</button></div>' : '');
  sheet(body, (el, sh) => {
    const name = () => el.querySelector('#iname').value;
    const re = () => { it.name = name(); sh.update(); };
    el.addEventListener('click', (e) => {
      const c = e.target.closest('[data-col]'), tx = e.target.closest('[data-tx]'), tc = e.target.closest('[data-txc]'), k = e.target.closest('[data-k]');
      if (c) { it.color = c.dataset.col; re(); return; }
      if (tx) { it.text = tx.dataset.tx; re(); return; }
      if (tc) { it.text = tc.dataset.txc; re(); return; }
      if (!k) return;
      const a = k.dataset.k;
      if (a === 'back') { sh.close(); back(); return; }
      if (a === 'del') { deleteLibItem(app.store, kind, it.id); sh.close(); back(); return; }
      if (a === 'save') {
        it.name = name().trim();
        if (!it.name) { toast(t('libm.needName')); return; }
        saveLibItem(app.store, kind, it);
        sh.close();
        back(it);
      }
    });
    el.addEventListener('input', (e) => {
      if (e.target.hasAttribute('data-col-in')) { it.color = e.target.value; it.name = name(); el.querySelector('.lprevw').outerHTML = preview(); }
      else if (e.target.hasAttribute('data-txc-in')) it.text = e.target.value;
    });
    el.addEventListener('change', (e) => { if (e.target.hasAttribute('data-col-in') || e.target.hasAttribute('data-txc-in')) re(); });
  });
}
