// Табы и ноты, текст: табулатуры Guitar Pro / MusicXML (alphaTab, локально) с воспроизведением (SONiVOX),
// ноты и табы в PDF (pdf.js, локально), текст песни с аккордами и транспонированием; раздел «MIDI и DAW» —
// файлы .mid и проекты чужих студий (Ableton, Reaper, FL Studio; src/music/daw.js) нотами через MusicXML, «В студию» — править. Перенесено из legacy/practice.html (AT, ATP, notesHTML, tabSheet, lyricsEdit).
import { Capacitor } from '@capacitor/core';
import './notes.css';
import '../../ui/nview.css';
import ru from './i18n/ru.json';
import uz from './i18n/uz.json';
import en from './i18n/en.json';
import el from './i18n/el.json';
import { fileSongs, inSong } from '../../core/files.js';
import { lyricsHTML, chordsIn, degreesIn, markupHTML, badIn, convertText, suggestFix } from '../../music/lyrics.js';
import { tonicIsMinor } from '../../music/degrees.js';
import { detectKey, rankKeys, parseNote, shiftKey, keyLabel, shiftTo } from '../../music/transpose.js';
import { keyName } from '../../core/songinfo.js';
import { isPdf, openPdf, createPdfView, closePdfDoc, sniffPdf } from './pdf.js';
import { pinch } from '../../ui/gestures.js';
import { onHold } from '../../ui/hold.js';
import { readDaw, dawFmt, DAW_FORMATS } from '../../music/daw.js';
import { projectFromSong, isEmptyProject } from '../../music/project.js';
import { projectXML } from '../../music/musicxml.js';
import { readMidi, takeDur } from '../../music/midi.js';
import { sniffScore } from './sniff.js';
import { asciiToTex } from '../../music/asciitab.js';
import { createLive } from './live.js';
import { createEditor } from './editor.js';
// Шрифт нот и звуковой банк — файлы проекта, никаких CDN
import BRAVURA from '@coderline/alphatab/font/Bravura.woff2?url';
import SONIVOX from '@coderline/alphatab/soundfont/sonivox.sf3?url';

import meta, { ICON } from './meta.js';
const I = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.8v14.4c0 .8.9 1.3 1.6.9l11.3-7.2c.6-.4.6-1.4 0-1.8L8.6 3.9C7.9 3.5 7 4 7 4.8z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4.2" height="14" rx="1.4"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.4"/></svg>',
  stop: '<svg viewBox="0 0 24 24" class="f"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5M9 9l-4-4M15 9l4-4M9 15l-4 4M15 15l4 4"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  fit: '<svg viewBox="0 0 24 24"><path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/></svg>',
  pen: '<svg viewBox="0 0 24 24"><path d="M15.5 5.5l3 3L9 18l-4 1 1-4z"/></svg>',
  rec: '<svg viewBox="0 0 24 24" style="width:16px;height:16px"><circle cx="12" cy="12" r="6" fill="var(--red)"/></svg>',
  metro: '<svg viewBox="0 0 24 24" style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2"><path d="M8 21h8l-3-17h-2zM12 14l5-7"/></svg>',
};
const ACCEPT = '.gp,.gp3,.gp4,.gp5,.gpx,.gp7,.gp8,.xml,.musicxml,.mxl,.cap,.capx,.txt,.tab,.pdf,application/pdf,.mid,.midi,.als,.rpp,.flp';
const FMT_NAMES = { pdf: 'PDF', gp345: 'Guitar Pro 3–5', gpx: 'Guitar Pro 6', gp7: 'Guitar Pro 7/8', mxl: 'MusicXML', musicxml: 'MusicXML', capella: 'Capella', ascii: 'ASCII', text: 'TXT' };

let dropped = null; // файлы, перетащенные в окно до того, как модуль открылся (src/core/drop.js)
let host = null, ctx = null, size = 'full', input = null, offs = [], live = null, editor = null;
const st = () => ctx.store.all();
const scaleOf = () => (+st().scale > 0 ? +st().scale : 1); // масштаб стана; нет в настройках — 1 (иначе alphaTab рисует в ноль)
const tabs = () => ctx.files.list('tab');
const daws = () => [...ctx.files.list('midi'), ...ctx.files.list('daw')].sort((a, b) => (b.created || 0) - (a.created || 0));
const isDaw = (r) => !!r && (r.kind === 'midi' || r.kind === 'daw');
const icb = (...a) => ctx.ui.icb(...a);
const esc = (s) => ctx.ui.esc(s);
const big = () => size === 'full' || size === 'half';

/* ---------- alphaTab: один экземпляр на приложение ---------- */

const AT = { lib: null, api: null, el: null, cur: null, score: null, track: 0, state: 'idle' };
const ATP = { on: false, sf: false, playing: false, want: false, speed: 1, metro: false, err: false, timer: 0 };

// Библиотека грузится только при открытии табулатуры (отдельный кусок сборки)
const loadLib = () => AT.lib || (AT.lib = import('@coderline/alphatab').catch((e) => { AT.lib = null; throw e; }));
// Партия без струн (ноты из студии, фортепиано) в профиле «только табы» не рисуется — для неё нотный стан
const stringed = (sc) => !sc || sc.tracks.some((tr) => tr.staves.some((x) => x.tuning && x.tuning.length));
// MIDI и файлы студий: у каждой партии свой стан — гитара и бас табулатурой (строй из MusicXML), остальные нотами
const prof = (at) => (AT.ed ? at.StaveProfile.Default : isLive() ? liveProf(at) : st().prof === 'both' ? at.StaveProfile.ScoreTab : st().prof === 'score' ? at.StaveProfile.Score : isDaw(AT.cur) ? at.StaveProfile.Default : stringed(AT.score) ? at.StaveProfile.Tab : at.StaveProfile.Score);
// Партия с игры: ноты и табы вместе (по умолчанию), только ноты или только табы; без струн — ноты
const isLive = () => !!(AT.cur && AT.cur.fmt === 'live');
// (стан и таб — флагами партии при загрузке, профиль — «как в файле»)
const liveProf = (at) => at.StaveProfile.Default;
function liveStaves(sc) {
  const v = st().liveProf;
  // AT.liveSafe — после ошибки отрисовки таба с игры: нотный стан без таба, запись идёт дальше
  sc.tracks.forEach((tr) => tr.staves.forEach((x) => { const tab = !!(x.tuning && x.tuning.length); x.showTablature = tab && v !== 'score' && !AT.liveSafe; x.showStandardNotation = !tab || v !== 'tab' || !!AT.liveSafe; }));
}

/* ---------- PDF: один просмотр на приложение (как и alphaTab) ---------- */

const PDF = { view: null, rec: null, page: 1, pages: 0, zoom: 1, saveT: 0 };

// Страница и масштаб запоминаются в настройках модуля (не в записи файла: её сохранение переписало бы
// весь файл в базе — у тяжёлого PDF это десятки мегабайт на каждую перелистнутую страницу)
const posOf = (r) => (st().pdfPos || {})[r.id] || r.pos || {};
function savePdfPos() {
  const r = PDF.rec;
  if (!r || !ctx) return;
  const all = st().pdfPos || (st().pdfPos = {});
  delete all[r.id];
  all[r.id] = { page: PDF.page, zoom: PDF.zoom };
  // хранится место в 50 последних файлах
  const ids = Object.keys(all);
  ids.slice(0, Math.max(0, ids.length - 50)).forEach((id) => delete all[id]);
  ctx.store.save();
}

// Во весь экран (удобно с повёрнутым телефоном): только страницы и маленькая панель поверх
function pdfFull(on) {
  const { t } = ctx;
  let ov = document.querySelector('.pdffull');
  if (!on) {
    if (ov) ov.remove();
    PDF.full = false;
    render();
    return;
  }
  if (!PDF.view) return;
  PDF.full = true;
  if (!ov) {
    ov = document.createElement('div');
    ov.className = 'pdffull';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-label', AT.cur ? AT.cur.name : 'PDF');
    ov.innerHTML = '<div class="pdfbody"></div><div class="pdffbar">' + icb('data-x="pfull0"', I.close, t('pdf.exitFull'), 'sm') +
      icb('data-x="pzoom" data-d="-1"', I.minus, t('smaller'), 'sm') + icb('data-x="pzoom" data-d="1"', I.plus, t('bigger'), 'sm') + icb('data-x="pfit"', I.fit, t('pdf.fit'), 'sm') +
      '<span class="num pdfpn" id="pdfpgF">' + PDF.page + ' / ' + PDF.pages + '</span></div>';
    ov.addEventListener('click', (e) => { const x = e.target.closest('[data-x]'); if (x) act(x.dataset.x, x); });
    document.body.appendChild(ov);
  }
  PDF.view.moveTo(ov.querySelector('.pdfbody'));
}

function closePdf() {
  if (PDF.full) pdfFull(false);
  if (!PDF.view) return;
  savePdfPos();
  PDF.view.destroy();
  PDF.view = null;
  PDF.rec = null;
}

const mbOf = (n) => (n / 1048576).toFixed(1) + ' МБ';

// Почему PDF не открылся — словами; имя ошибки в скобках, чтобы по нему можно было разобраться
function pdfErr(e) {
  const n = (e && e.name) || 'Error';
  const k = n === 'InvalidPDFException' ? 'pdf.err.broken' : n === 'PasswordException' ? 'pdf.err.pw' : n === 'ReadError' ? 'pdf.err.read' : /memory|allocation/i.test(String(e && e.message)) ? 'pdf.err.mem' : 'pdf.err.other';
  return ctx.t(k) + (k === 'pdf.err.broken' ? '. ' + ctx.t('pdf.err.reupload') : '') + ' (' + n + ')';
}

// Пароль к файлу: окно с полем; null — отказались
function pwDialog(wrong) {
  const { t, ui } = ctx;
  return new Promise((resolve) => {
    const d = document.createElement('div');
    d.className = 'ask';
    d.innerHTML = '<div class="alert" role="dialog" aria-label="' + ui.esc(t('pdf.pw')) + '"><div class="ab"><h3>' + t('pdf.pw') + '</h3>' +
      (wrong ? '<p style="color:var(--red)">' + t('pdf.pwWrong') + '</p>' : '<p>' + t('pdf.pwText') + '</p>') +
      '<input class="inp" type="password" autocomplete="off" aria-label="' + ui.esc(t('pdf.pw')) + '" style="width:100%;margin-top:10px;padding:10px 12px;border:1px solid var(--sep);border-radius:12px;background:var(--fill);color:var(--ink)"></div>' +
      '<div class="abtns"><button data-k="no">' + t('ui.cancel') + '</button><button data-k="ok">' + t('pdf.pwOpen') + '</button></div></div>';
    document.body.appendChild(d);
    const inp = d.querySelector('input');
    setTimeout(() => inp.focus(), 50);
    const done = (v) => { ui.leave(d, 160); resolve(v); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(inp.value); if (e.key === 'Escape') done(null); });
    d.addEventListener('click', (e) => { const k = e.target.closest('[data-k]'); if (k) done(k.dataset.k === 'ok' ? inp.value : null); });
  });
}

async function openPdfRec(rec) {
  closePdf();
  AT.cur = rec;
  AT.state = 'loading';
  render();
  let doc;
  const t0 = Date.now(), plog = (m, l) => ctx && ctx.log('pdf: ' + m, l);
  plog('открытие, ' + mbOf(rec.blob.size) + (rec.blob.type ? ', ' + rec.blob.type : ', без типа'));
  try { doc = await openPdf(rec.blob, { password: rec.pw, askPassword: pwDialog, log: plog }); } catch (e) {
    if (ctx) (e.name === 'PasswordCancel' ? plog('пароль не введён') : ctx.logErr(e));
    if (AT.cur !== rec) return;
    AT.state = 'error'; render();
    if (ctx && e.name !== 'PasswordCancel') ctx.ui.toast(pdfErr(e));
    return;
  }
  if (AT.cur !== rec) { closePdfDoc(doc); return; }
  plog('открыт за ' + (Date.now() - t0) + ' мс, страниц ' + doc.numPages + ', с ' + (posOf(rec).page || 1));
  if (doc._pw && doc._pw !== rec.pw) { rec.pw = doc._pw; ctx.files.save(rec); }
  const pos = posOf(rec);
  PDF.rec = rec;
  PDF.view = createPdfView(doc, {
    page: pos.page || 1, zoom: pos.zoom || 1, log: plog,
    onState: (s) => {
      Object.assign(PDF, { page: s.page, pages: s.pages, zoom: s.zoom });
      document.querySelectorAll('#pdfpg, #pdfpgF').forEach((pn) => { pn.textContent = s.page + ' / ' + s.pages; });
      clearTimeout(PDF.saveT);
      PDF.saveT = setTimeout(savePdfPos, 1500);
    },
  });
  Object.assign(PDF, { pages: doc.numPages, page: Math.min(doc.numPages, pos.page || 1) });
  AT.state = 'ready';
  render();
  PDF.view.mounted();
}

async function openTab(rec) {
  if (live) live.close();
  if (isDaw(rec)) return openDaw(rec);
  if (rec.fmt === 'live') { st().lastTab = rec.id; st().sec = 'tabs'; ctx.store.save(); closePdf(); AT.text = null; live.open(rec); return; }
  st().lastTab = rec.id; // при следующем запуске откроется он же, с того же места
  ctx.store.save();
  // загруженный раньше PDF без расширения и типа — узнать по содержимому (один раз, потом запомнено)
  if (!isPdf(rec) && rec.blob && (await sniffPdf(rec.blob))) { rec.fmt = 'pdf'; ctx.files.save(rec); }
  if (isPdf(rec)) { openPdfRec(rec); return; }
  closePdf();
  AT.state = 'loading';
  AT.cur = rec;
  AT.score = null;
  render();
  let at;
  try { at = await loadLib(); } catch (e) { ctx && ctx.logErr(e); AT.state = 'error'; render(); ctx && ctx.ui.toast(ctx.t('libFail')); return; }
  ensureApi(at);
  if (AT.api.settings.notation.elements.get(at.NotationElement.GuitarTuning) === false) { AT.api.settings.notation.elements.set(at.NotationElement.GuitarTuning, true); AT.api.updateSettings(); } // строй — как в файле (у партии с игры скрыт)
  const bytes = new Uint8Array(await rec.blob.arrayBuffer());
  if (!rec.det) { rec.det = sniffScore(bytes, rec.name + (rec.ext ? '.' + rec.ext : '')) || ''; if (rec.det === 'ascii' || rec.det === 'text') rec.fmt = rec.det; ctx.files.save(rec); }
  if (rec.fmt === 'ascii' || rec.fmt === 'text') { openText(rec, new TextDecoder().decode(bytes)); return; }
  try { AT.api.load(bytes); } catch { AT.state = 'error'; render(); }
}
// Текстовые табы (ASCII): строки струн → alphaTex → alphaTab с воспроизведением; просто текст — как есть, моноширинно
function openText(rec, text) {
  const tex = asciiToTex(text, { title: rec.name });
  if (!tex) { AT.text = text; AT.state = 'text'; render(); return; }
  AT.text = null;
  try { AT.api.tex(tex); } catch (e) { ctx.logErr(e); AT.text = text; AT.state = 'text'; render(); }
}
// Одна отрисовка alphaTab за раз. Новая партия (renderScore), отданная, пока прошлая отрисовка ещё считается в фоновом потоке, ломала его
// раскладку: границы старой партии искались в новой — «Cannot read properties of undefined (reading 'id')» в BoundsLookup (падало в тесте
// выгрузки табов в PDF после «Стоп», 20.12.2026). Пока идёт отрисовка, следующая ждёт её конца; из ожидающих остаётся одна — новая партия
// важнее простой перерисовки. Страховка — 4 с без ответа.
function serialRender(api) {
  const W = { busy: false, next: null, rank: 0, t: 0 };
  const RANK = { render: 1, renderTracks: 2, renderScore: 3 };
  const done = () => {
    clearTimeout(W.t); W.busy = false;
    if (W.next) { const n = W.next; W.next = null; W.rank = 0; setTimeout(n, 0); } // после остальных обработчиков конца отрисовки (такты, курсор)
  };
  for (const m of Object.keys(RANK)) {
    const f = api[m].bind(api);
    api[m] = (...a) => {
      // только партия с игры: редактор и остальные виды ждут, что renderScore сразу меняет api.score (отложенный вызов ломал курсор редактора)
      if (!isLive()) { W.next = null; W.rank = 0; return f(...a); } // и отложенная отрисовка партии с игры больше не нужна
      if (m !== 'renderScore' && !api.score) return f(...a); // без партии рисовать нечего — и конца отрисовки не будет
      if (W.busy) { if (RANK[m] >= W.rank) { W.next = () => api[m](...a); W.rank = RANK[m]; } return; }
      W.busy = true; clearTimeout(W.t);
      W.t = setTimeout(() => { if (W.busy) { if (ctx) ctx.log('alphaTab: отрисовка не закончилась за 4 с — следующая без ожидания', 'w'); done(); } }, 4000);
      try { f(...a); } catch (e) { done(); throw e; }
    };
  }
  (api.postRenderFinished || api.renderFinished).on(done);
  api.error.on(done);
}
function ensureApi(at) {
  if (!AT.api) {
    AT.el = document.createElement('div');
    AT.el.className = 'atsurf';
    attach();
    AT.api = new at.AlphaTabApi(AT.el, {
      core: { smuflFontSources: new Map([[at.FontFileFormat.Woff2, BRAVURA]]), includeNoteBounds: true }, // границы цифр — для подсветки играемого места
      player: { enablePlayer: false },
      display: { scale: scaleOf(), layoutMode: at.LayoutMode.Page, staveProfile: prof(at) },
    });
    serialRender(AT.api);
    AT.api.scoreLoaded.on((sc) => { if (isLive()) liveStaves(sc); const was = AT.score; AT.score = sc; AT.track = 0; AT.state = 'ready'; hlHide(); if (stringed(was) !== stringed(sc)) restyle(); render(); });
    // подсветка играемого места — заново после каждой отрисовки (масштаб, вид, дорожка)
    AT.api.renderFinished.on(() => { if (AT.beat) hlPlace(AT.beat, false); if (live && isLive()) live.markBars(); if (AT.ed) { AT.ed.rendered(); AT.ed.marks(); } });
    if (AT.api.postRenderFinished) AT.api.postRenderFinished.on(() => { if (live && isLive()) live.markBars(); if (AT.ed) AT.ed.marks(); }); // границы тактов и долей готовы только здесь — курсор ввода и выделенные такты ставятся по свежей раскладке
    // партия с игры: касание ноты — правка, касание паузы — новая нота, такты — выбор
    AT.api.noteMouseDown.on((n) => { if (live && isLive()) live.onNote(n); });
    AT.api.beatMouseDown.on((b) => { if (live && isLive()) live.onBeat(b); });
    playerSetup(); // звуковой банк грузится сразу: нажатие на такт переводит туда, «Играть» — без ожидания
    AT.api.error.on((e) => {
      const msg = (e && (e.message || e.type)) || 'ошибка';
      // партия без струн (фортепиано, ударные) в профиле «только табы» не рисуется — переключение на нотный стан и повтор
      if (/staves/.test(msg) && AT.api.settings.display.staveProfile === at.StaveProfile.Tab) { AT.api.settings.display.staveProfile = at.StaveProfile.Score; AT.api.updateSettings(); AT.api.render(); return; }
      // партия с игры: ошибка отрисовки не ломает запись («начинаю — через секунду всё встаёт», отчёт 22.11.2026): ноты копятся и
      // сохранятся в любом случае; превью — один раз переводится на нотный стан без таба, пока идёт запись экран не трогаем
      if (live && isLive()) {
        if (ctx) ctx.log('alphaTab (с игры): ' + msg, 'w');
        if (!AT.liveSafe && AT.score) { AT.liveSafe = true; try { liveStaves(AT.score); AT.api.renderScore(AT.score); } catch { /* превью необязательно */ } return; }
        if (live.busy) return;
      }
      if (ctx) ctx.log('alphaTab: ' + msg, 'e');
      AT.state = 'error'; render();
      if (ctx) ctx.ui.toast(AT.cur && AT.cur.det ? ctx.t('openFailFmt', { fmt: FMT_NAMES[AT.cur.det] || AT.cur.det }) : ctx.t('openFail'));
    });
  }
}
// Файл .mid или проект чужой студии: читается как есть → проект приложения → MusicXML → ноты (alphaTab)
async function openDaw(rec) {
  st().lastTab = rec.id; st().sec = 'midi';
  ctx.store.save();
  closePdf();
  AT.state = 'loading'; AT.cur = rec; AT.score = null; AT.proj = null;
  render();
  let at;
  try { at = await loadLib(); } catch (e) { ctx && ctx.logErr(e); AT.state = 'error'; render(); ctx && ctx.ui.toast(ctx.t('libFail')); return; }
  if (!ctx || AT.cur !== rec) return;
  ensureApi(at);
  try {
    const song = await readDaw(new Uint8Array(await rec.blob.arrayBuffer()), rec.kind === 'midi' ? 'mid' : rec.fmt);
    song.name = song.name || rec.name;
    AT.proj = projectFromSong(song);
    if (isEmptyProject(AT.proj)) { AT.state = 'error'; render(); ctx.ui.toast(ctx.t('dawNoNotes')); return; }
    if (st().prof !== 'both') { AT.api.settings.display.staveProfile = at.StaveProfile.Default; AT.api.updateSettings(); } // стан по партии: табы у гитары и баса, ноты у остальных
    const sc = at.importer.ScoreLoader.loadScoreFromBytes(new TextEncoder().encode(projectXML(AT.proj, { title: rec.name.replace(/\.[a-z0-9]+$/i, '') })), AT.api.settings);
    // ударные из MusicXML: у инструментов партии нет головок нот (alphaTab рисует пусто) — обычные головки, звук остаётся
    const F = at.model.MusicFontSymbol;
    const X = [42, 44, 46, 49, 51, 52, 53, 55, 57, 59]; // хэты и тарелки — крестиком
    sc.tracks.forEach((tr) => tr.percussionArticulations.forEach((a) => { if (a.noteHeadDefault !== F.None) return; const x = X.includes(a.outputMidiNumber); a.noteHeadDefault = x ? F.NoteheadXBlack : F.NoteheadBlack; a.noteHeadHalf = x ? F.NoteheadXHalf : F.NoteheadHalf; a.noteHeadWhole = x ? F.NoteheadXWhole : F.NoteheadWhole; }));
    AT.api.renderScore(sc);
  } catch (e) { ctx.logErr(e); AT.state = 'error'; render(); ctx.ui.toast(ctx.t('dawFail')); }
}
// «В лупер» (до 30.10.2026 — «В студию»): прочитанный проект — партиями в свободную петлю лупера (первые такты)
function toStudio() {
  if (!AT.proj) return;
  const p = JSON.parse(JSON.stringify(AT.proj));
  ctx.projects.save(p);
  ctx.ui.toast(ctx.t('dawOpened'));
  ctx.openIn('looper', { inbox: { kind: 'proj', pid: p.id, temp: true } });
}

function restyle() {
  if (!AT.api) return;
  AT.lib.then((at) => {
    AT.api.settings.display.scale = scaleOf();
    AT.api.settings.display.staveProfile = prof(at);
    AT.api.updateSettings();
    AT.api.render();
  });
}

function setTrack(i) {
  if (!AT.score) return;
  AT.track = i;
  AT.api.renderTracks([AT.score.tracks[i]]);
}

// Поверхность alphaTab живёт между перерисовками окна: переносим её в новое место
function attach() {
  if (AT.ed && AT.ed.on) return; // стан сейчас в окне редактора
  const slot = host && host.querySelector('#atSlot');
  if (slot && AT.el && AT.el.parentNode !== slot) {
    slot.appendChild(AT.el);
    // отрисовка шла, пока поверхность была вне окна (перерисовка окна) — пусто; нарисовать заново уже на месте
    const sf = AT.el.querySelector('.at-surface');
    if (AT.api && AT.score && sf && !sf.childElementCount) requestAnimationFrame(() => { if (AT.el && AT.el.isConnected) AT.api.render(); });
  }
  // прокрутка за играемым местом — в текущем окне (разметка окна пересоздаётся при каждой перерисовке)
  if (slot && AT.api && ATP.on && AT.api.settings.player.scrollElement !== slot) { AT.api.settings.player.scrollElement = slot; AT.api.updateSettings(); }
  const ps = host && host.querySelector('#pdfSlot');
  if (ps && PDF.view && !PDF.full) PDF.view.moveTo(ps);
}

/* ---------- воспроизведение табулатуры (звуковой банк SONiVOX) ---------- */

const vol = () => Math.min(1, ctx.audio.mixer.elementVolume('notes')); // шина «Табы и ноты» в шторке микшера (alphaTab играет своим звуком)

function playerSetup() {
  const api = AT.api;
  if (!api || ATP.on) return;
  ATP.on = true;
  ATP.err = false;
  try {
    api.soundFontLoaded.on(() => {
      ATP.sf = true;
      clearTimeout(ATP.timer);
      api.masterVolume = ctx ? vol() : 1;
      api.playbackSpeed = ATP.speed;
      api.metronomeVolume = ATP.metro ? 1 : 0;
      if (ATP.want) { ATP.want = false; api.play(); }
      render();
    });
    api.playerStateChanged.on((e) => {
      ATP.playing = e.state === 1;
      if (AT.ed) AT.ed.played(ATP.playing);
      const b = host && host.querySelector('#atplay');
      if (b) b.innerHTML = ATP.playing ? I.pause : I.play;
      if (AT.hl) AT.hl.classList.toggle('play', ATP.playing);
    });
    // играемое место: рамка вокруг цифр текущего удара; нажатие на ноту — переход туда
    api.playedBeatChanged.on((beat) => hlPlace(beat, true));
    api.beatMouseDown.on((beat) => hlPlace(beat, false));
    const s = api.settings;
    s.player.enablePlayer = true;
    s.player.enableCursor = true; // свои полосы alphaTab скрыты (notes.css), нужны для перехода по нажатию
    s.player.enableAnimatedBeatCursor = false;
    s.player.scrollMode = 0; // ScrollMode.Off: прокручиваем сами (follow)
    s.player.enableUserInteraction = true;
    s.player.soundFont = SONIVOX;
    const sc = host && host.querySelector('#atSlot');
    if (sc) s.player.scrollElement = sc;
    api.updateSettings();
  } catch { ATP.err = true; }
  ATP.timer = setTimeout(() => { if (!ATP.sf) { ATP.err = true; render(); if (ctx && ATP.want) ctx.ui.toast(ctx.t('sfFail')); } }, 15000);
}

/* ---------- подсветка играемого места (как в Songsterr): полупрозрачная рамка только вокруг цифр удара ---------- */

function hlHide() { AT.beat = null; AT.hy = null; if (AT.hl) AT.hl.style.opacity = '0'; }

function hlPlace(beat, anim) {
  const api = AT.api, lk = api && api.renderer && api.renderer.boundsLookup;
  if (!beat || !lk || !AT.el) return;
  AT.beat = beat;
  const all = (lk.findBeats && lk.findBeats(beat)) || [lk.findBeat(beat)].filter(Boolean);
  if (!all.length) return;
  // с нотами и табом — нижний нотоносец (таб). Рамка (как в Songsterr): скруглённая, на всю высоту строки табулатуры (все струны), по ширине — цифры удара
  const bb = all[all.length - 1], notes = (bb.notes || []).map((n) => n.noteHeadBounds).filter(Boolean);
  const br = bb.barBounds.realBounds || bb.barBounds.visualBounds;
  let x, y, w, h;
  const cx = notes.length ? (Math.min(...notes.map((r) => r.x)) + Math.max(...notes.map((r) => r.x + r.w))) / 2 : (bb.onNotesX || bb.visualBounds.x + bb.visualBounds.w / 2);
  const nw = notes.length ? Math.max(...notes.map((r) => r.x + r.w)) - Math.min(...notes.map((r) => r.x)) : 0;
  w = Math.max(nw + 14, 28);
  x = cx - w / 2;
  y = br.y - 6; h = br.h + 12;
  if (!AT.hl || AT.hl.parentNode !== AT.el) {
    AT.hl = document.createElement('i');
    AT.hl.className = 'athl';
    AT.el.appendChild(AT.hl);
  }
  const el = AT.hl, jump = !anim || Math.abs((+el.dataset.y || 0) - y) > 30; // новая строка — без скольжения
  el.style.transition = jump ? 'none' : '';
  el.style.transform = 'translate(' + x + 'px,' + y + 'px)';
  el.style.width = w + 'px';
  el.style.height = h + 'px';
  el.style.opacity = '1';
  el.dataset.y = y;
  el.classList.toggle('play', ATP.playing);
  AT.hy = y + (AT.el.offsetTop || 0); AT.hh = h; // положение строки в прокручиваемом окне — за ним едет страница
  if (anim) follow(false);
}

// Страница едет за играемой строкой. Своя прокрутка листом вручную не мешает: пока человек двигает страницу и ещё 2 с после — не трогаем,
// потом (если играемая строка ушла из вида) мягко возвращаем к ней. Прокрутка самого alphaTab выключена (scrollMode) — иначе спорят.
const FOLLOW_IDLE = 2000;
function follow(force) {
  const sc = host && host.querySelector('#atSlot');
  if (!sc || AT.hy == null || !ATP.playing && !force) return;
  if (!force && Date.now() - (AT.userT || 0) < FOLLOW_IDLE) return;
  const top = sc.scrollTop, vh = sc.clientHeight, y0 = AT.hy, y1 = AT.hy + (AT.hh || 0);
  if (y0 >= top + vh * 0.08 && y1 <= top + vh * 0.7 && !force) return; // строка в удобной зоне — не двигаем
  const to = Math.max(0, Math.round(y0 - vh * 0.25));
  if (Math.abs(to - top) < 4) return;
  AT.selfScroll = Date.now();
  sc.scrollTo({ top: to, behavior: 'smooth' });
}

function togglePlay() {
  if (!AT.api || !AT.score) return;
  if (!ATP.on) playerSetup();
  if (!ATP.sf) { ATP.want = true; ctx.ui.toast(ctx.t('sfLoading')); render(); return; }
  AT.api.masterVolume = vol();
  AT.api.playPause();
}

/* ---------- разметка ---------- */

function tabRow(x) {
  const songs = ctx.songs(), so = fileSongs(x).map((id) => songs.find((s) => s.id === id)).find(Boolean);
  return '<div class="cell"><button class="grow" data-x="topen" data-id="' + x.id + '" style="text-align:left;min-width:0"><div class="ttl">' + esc(x.name) + '</div><div class="st">' +
    (isPdf(x) ? 'PDF · ' : x.fmt === 'live' ? ctx.t('live.fmt') + ' · ' : x.det && FMT_NAMES[x.det] ? FMT_NAMES[x.det] + ' · ' : '') + ctx.t('kb', { n: ctx.num((x.size || 0) / 1024, 0) }) + (so ? ', ' + esc(so.title) : '') + '</div></button>' +
    '<button class="ic sm" data-x="tdel" data-id="' + x.id + '" aria-label="' + esc(ctx.t('deleteX', { name: x.name })) + '" style="color:var(--red)">' + I.minus + '</button></div>';
}

function dawRow(x) {
  const songs = ctx.songs(), so = fileSongs(x).map((id) => songs.find((s) => s.id === id)).find(Boolean), tl = x.kind === 'midi' && x.tool && ctx.midi.tool ? ctx.midi.tool(x.tool) : null;
  const fmt = x.kind === 'midi' ? 'MIDI' + (tl ? ' · ' + tl.name : '') : DAW_FORMATS[x.fmt] || x.fmt;
  return '<div class="cell"><button class="grow" data-x="topen" data-id="' + x.id + '" style="text-align:left;min-width:0"><div class="ttl">' + esc(x.name.replace(/\.(midi?|als|rpp|flp)$/i, '')) + '</div><div class="st">' +
    esc(fmt) + ' · ' + ctx.t('kb', { n: ctx.num((x.size || 0) / 1024, 0) }) + (so ? ', ' + esc(so.title) : '') + '</div></button>' +
    '<button class="ic sm" data-x="tdel" data-id="' + x.id + '" aria-label="' + esc(ctx.t('deleteX', { name: x.name })) + '" style="color:var(--red)">' + I.minus + '</button></div>';
}

function barHTML(extra) {
  const { t } = ctx;
  const note = ATP.err ? '<span class="l2" style="font-size:12px">' + t('playNA') + '</span>' : ATP.want && !ATP.sf ? '<span class="l2" style="font-size:12px">' + t('sfLoadingShort') + '</span>' : '';
  return '<div class="atbar"><button class="bigplay atpl" id="atplay" data-x="atplay" aria-label="' + t('playTab') + '">' + (ATP.playing ? I.pause : I.play) + '</button>' +
    icb('data-x="atstop"', I.stop, t('stop'), 'sm') +
    '<div class="vrow tight">' + icb('data-x="atspd" data-d="-1"', I.minus, t('slower'), 'sm') + '<button class="ratev num" data-x="atspd" data-d="0" aria-label="' + t('speed') + '">' +
    Math.round(ATP.speed * 100) + '%</button>' + icb('data-x="atspd" data-d="1"', I.plus, t('faster'), 'sm') + '</div>' +
    '<button class="ic txt sm' + (ATP.metro ? ' act' : '') + '" data-x="atmet" aria-pressed="' + ATP.metro + '" aria-label="' + t('metro') + '">' + I.metro + '</button>' + (extra || '') + note + '</div>';
}

function tabsBody() {
  const { t } = ctx, song = ctx.song(), all = tabs();
  if (isLive() && AT.state !== 'error') return live.body();
  if (!AT.cur || AT.state === 'error' || isDaw(AT.cur)) {
    const mine = song ? all.filter((x) => inSong(x, song.id)) : [];
    // в занятии и с песней — только её материалы (слово автора 30.11.2026); остальные — по кнопке «Из других песен»
    const rest = song && !AT.allTabs ? [] : all.filter((x) => !mine.includes(x)), hidden = song && !AT.allTabs ? all.length - mine.length : 0;
    return '<div class="tablist tpin"><button class="btn fill" data-x="lvblank" style="width:100%;min-height:52px;margin:4px 0 6px;font-size:16px">' + I.pen.replace('<svg', '<svg style="width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;vertical-align:-4px"') + ' ' + t('live.write') + '</button><p class="l2" style="font-size:12px;text-align:center;margin:0 0 6px">' + t('live.writeSub') + '</p>' + (all.length
      ? (mine.length ? '<div class="hdr" style="margin-top:4px">' + t('thisSong') + '</div><div class="group">' + mine.map(tabRow).join('') + '</div>' : '') +
        (rest.length ? '<div class="hdr">' + t(mine.length ? 'others' : 'allTabs') + '</div><div class="group">' + rest.map(tabRow).join('') + '</div>' : '') +
        (hidden ? '<button class="link" data-x="tall" style="margin:10px 4px">' + t('fromOthers', { n: hidden }) + '</button>' : '')
      : '<p class="l2" style="font-size:14px;text-align:center;margin:18px 8px">' + t('uploadHint') + '</p>') +
      '<div class="vrow" style="margin-top:12px;gap:8px;flex-wrap:wrap"><button class="btn sm" data-x="tadd">' + I.plus.replace('<svg', '<svg style="width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.4"') + ' ' + t('uploadTab') + '</button>' +
      '<button class="btn sm" data-x="tpaste">' + I.pen.replace('<svg', '<svg style="width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2"') + ' ' + t('pasteTab') + '</button>' +
      '<button class="btn sm" data-x="lvnew">' + I.rec + ' ' + t('live.recFrom') + '</button></div>' +
      (AT.state === 'error' && !isDaw(AT.cur) ? '<p class="ftr keep" style="text-align:center">' + t('openFailShort') + '</p>' : '') + '</div>';
  }
  if (AT.state === 'text') { // текст без строк струн — как есть
    return '<div class="ntools">' + icb('data-x="tlist"', I.list, t('tabFiles'), 'sm') + '<span class="sgrow aname" style="text-align:left">' + esc(AT.cur.name) + '</span>' +
      icb('data-x="nfs" data-d="-1"', 'A−', t('smaller'), 'sm txt') + icb('data-x="nfs" data-d="1"', 'A+', t('bigger'), 'sm txt') + '</div>' +
      '<div class="lyr" style="font-size:' + (st().fs || 15) + 'px;white-space:pre">' + esc(AT.text || '') + '</div>';
  }
  if (isPdf(AT.cur)) {
    return '<div class="ntools">' + icb('data-x="tlist"', I.list, t('tabFiles'), 'sm') +
      '<span class="sgrow aname" style="text-align:left">' + esc(AT.cur.name) + '</span>' +
      (PDF.pages > 1 ? icb('data-x="pgo" data-d="-1"', I.up, t('pdf.prev'), 'sm') + '<span class="num pdfpn" id="pdfpg">' + PDF.page + ' / ' + PDF.pages + '</span>' + icb('data-x="pgo" data-d="1"', I.down, t('pdf.next'), 'sm') : '') +
      icb('data-x="pzoom" data-d="-1"', I.minus, t('smaller'), 'sm') + icb('data-x="pzoom" data-d="1"', I.plus, t('bigger'), 'sm') + icb('data-x="pfit"', I.fit, t('pdf.fit'), 'sm') + icb('data-x="pfull"', I.full, t('pdf.full'), 'sm') + '</div>' +
      '<div class="pdfwrap" id="pdfSlot">' + (AT.state === 'loading' ? '<div class="atload">' + ctx.ui.loader('book', AT.cur.name) + '</div>' : '') + '</div>';
  }
  return scoreView();
}
// Ноты alphaTab: дорожки фишками, масштаб, вид; у файла из DAW — ещё «В студию»
function scoreView() {
  const { t } = ctx, tr = AT.score ? AT.score.tracks : [], daw = isDaw(AT.cur);
  // слово автора 01.12.2026: у песни один список — «Материалы песни» (в шапке); общего списка файлов рядом нет. Масштаб — щипком и кнопками скорости
  const sid = big() && ctx.inPane !== false && ctx.session && ctx.session.songId, own = !!(sid && ctx.song(sid));
  const prof = '<button class="ic txt sm' + (st().prof === 'score' || st().prof === 'both' ? ' act' : '') + '" data-x="tprof" aria-label="' + t('profNow', { v: t('prof.' + (st().prof || 'tab')) }) + '">' + ({ tab: 'T', score: '♪', both: '♪+T' }[st().prof || 'tab'] || 'T') + '</button>';
  const extra = (AT.score ? icb('data-x="ted"', I.pen, t('ed.edit'), 'sm') : '') + prof;
  return '<div class="ntools">' + (own ? '' : icb('data-x="tlist"', I.list, t(daw ? 'sec.midi' : 'tabFiles'), 'sm')) +
    (tr.length > 1
      ? '<div class="chips nowrap sgrow">' + tr.map((x, i) => '<button class="chip' + (i === AT.track ? ' on' : '') + '" data-x="ttrack" data-i="' + i + '">' + esc(x.name || t('trackN', { n: i + 1 })) + '</button>').join('') + '</div>'
      : '<span class="sgrow aname" style="text-align:left">' + esc(AT.cur.name) + '</span>') +
    (big() ? '' : icb('data-x="tzoom" data-d="-1"', I.minus, t('smaller'), 'sm') + icb('data-x="tzoom" data-d="1"', I.plus, t('bigger'), 'sm') + prof) +
    (daw && AT.proj && ctx.hasTool('looper') ? '<button class="btn sm" data-x="dstudio">' + t('toStudio') + '</button>' : '') + '</div>' +
    (big() ? barHTML(extra) : '') + '<div class="atwrap" id="atSlot">' + (AT.state === 'loading' ? '<div class="atload">' + ctx.ui.loader('beat', AT.cur.name) + '</div>' : '') + '</div>';
}

// Раздел «MIDI и DAW»: список файлов .mid и проектов студий; открытый — нотами
function midiBody() {
  const { t } = ctx, all = daws();
  if (!AT.cur || !isDaw(AT.cur) || AT.state === 'error') {
    return '<div class="tablist tpin">' + (all.length ? '<div class="group">' + all.map(dawRow).join('') + '</div>' : '<p class="l2" style="font-size:14px;text-align:center;margin:18px 8px">' + t('dawEmpty') + '</p>') +
      '<div class="vrow" style="margin-top:12px"><button class="btn sm" data-x="tadd">' + I.plus.replace('<svg', '<svg style="width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.4"') + ' ' + t('uploadDaw') + '</button></div>' +
      (AT.state === 'error' && isDaw(AT.cur) ? '<p class="ftr keep" style="text-align:center">' + t('dawFail') + '</p>' : '') + '</div>';
  }
  return scoreView();
}

// Исходная тональность песни: из карточки песни, иначе — по аккордам текста
function songKey(song) {
  const k = song.key && parseNote(song.key);
  if (k) return { pc: k.pc, minor: /m$/.test(song.key), sharp: k.acc > 0 ? true : k.acc < 0 ? false : null, given: true };
  const det = detectKey(chordsIn(song.notes));
  if (det) return det;
  // текст записан ступенями — тональность не указана: до мажор или ля минор, сменить можно выбором тональности
  const d = degreesIn(song.notes);
  return d.length ? (tonicIsMinor(d) ? { pc: 9, minor: true, sharp: null, assumed: true } : { pc: 0, minor: false, sharp: null, assumed: true }) : null;
}
// Аккорды введены в любой тональности (слово автора 01.12.2026): если у песни указана тональность, текст сам подстраивается под неё.
// src — тональность, в которой записаны аккорды (по ним), shift — сдвиг к указанной; разные лады (мажор/минор) — не трогаем
function autoOf(song, key) {
  if (!key || !key.given) return { src: key, shift: 0 };
  // сдвигаем только когда аккорды явно записаны в другой тональности: в указанной укладывается не больше половины, в найденной — почти все (осторожно: ошибочный сдвиг хуже его отсутствия)
  const rk = rankKeys(chordsIn(song.notes)), best = rk[0], g = rk.find((x) => x.pc === key.pc && x.minor === key.minor);
  if (!best || !g || g.fit / g.n > 0.5 || best.fit / best.n < 0.9 || best.minor !== key.minor || best.pc === key.pc) return { src: key, shift: 0 };
  const det = best;
  let d = (key.pc - det.pc + 12) % 12; if (d > 6) d -= 12;
  return { src: { ...det, given: true }, shift: d };
}
const showOf = () => (st().show === 'chords' ? 'chords' : st().show === 'text' ? 'text' : 'all'); // что показывать в практике: всё · только аккорды · только слова
const viewOf = () => (st().view === 'degrees' ? 'degrees' : st().view === 'both' ? 'both' : 'chords'); // аккорды · ступени · аккорд и ступень вместе
// Чей текст на экране: выбранный в библиотеке текстов (пока идёт та же сессия) или песни сессии
function textId() {
  const sess = ctx.session && ctx.session.songId, p = st().textPick;
  if (p && ctx.song(p.id) && (!sess || p.sess === sess)) return p.id;
  return sess || (p && ctx.song(p.id) ? p.id : null);
}
const curSong = () => { const id = textId(); return id ? ctx.song(id) : null; };
const updCur = (patch) => { const id = textId(); if (id) ctx.updateSong(patch, id); };

// Библиотека текстов и аккордов: все песни — сначала с текстом, потом без (добавить текст)
function textLibHTML(withTitle = true) {
  const { t } = ctx, all = ctx.songs(), cur = textId(), sess = ctx.session && ctx.session.songId;
  const row = (s) => '<button class="cell act" data-x="npick" data-id="' + esc(s.id) + '"' + (s.id === cur ? ' aria-current="true"' : '') + '><span class="grow" style="text-align:left"><span>' + esc(s.title) +
    (s.id === sess ? ' <span class="lchip sm off">' + t('lib.session') + '</span>' : '') + '</span><span class="st l2" style="display:block;font-size:12.5px">' + esc([s.artist, s.key].filter(Boolean).join(' · ')) + '</span></span></button>';
  const w = all.filter((s) => s.text), wo = all.filter((s) => !s.text);
  return (withTitle ? '' : '') + (w.length ? '<div class="hdr">' + t('lib.withText') + '</div><div class="group">' + w.map(row).join('') + '</div>' : '<p class="l2" style="font-size:14px;text-align:center;margin:14px 8px">' + t('lib.empty') + '</p>') +
    (wo.length ? '<div class="hdr">' + t('lib.noText') + '</div><div class="group">' + wo.map(row).join('') + '</div>' : '');
}
const dstyle = () => (st().dstyle === 'nash' ? 'nash' : 'roman');

// Какие разделы есть у песни (слово автора 01.12.2026: в материалах песни — только то, что у неё есть; текст без табов — просто текст).
// Вне занятия с песней — все три (общая библиотека)
function availSecs() {
  const sid = ctx.inPane !== false && ctx.session && ctx.session.songId, song = sid ? ctx.song(sid) : null;
  if (!song) return ['tabs', 'midi', 'text'];
  const out = [];
  try { if (tabs().some((f) => inSong(f, song.id))) out.push('tabs'); if (daws().some((f) => inSong(f, song.id))) out.push('midi'); } catch { /* без списка файлов — все разделы */ return ['tabs', 'midi', 'text']; }
  if (String(song.notes || '').trim()) out.push('text');
  return out.length ? out : ['tabs', 'midi', 'text'];
}

// Шапка «Материалов» (макет 13.12.2026, экран s10): слева одна кнопка списка, название один раз, под ним тональность — она следует
// за транспонированием (касание — выбор тональности); справа карандаш. Ниже один ряд: сдвиг − 0 +, капо, аккорды вкл/выкл, «Аа» —
// шторка вида (размер текста, названия аккордов, что показывать, ступени). Прежние «≈ Dm», «Аа♪», «C F G» и пара A−/A+ — в этой шторке
const namesOf = () => (st().cnames === 'solf' ? 'solf' : 'abc'); // названия аккордов: C D E · До Ре Ми
const lyrOpts = () => ({ view: viewOf(), style: dstyle(), show: showOf(), names: namesOf(), lang: String((ctx.lang && ctx.lang()) || 'ru').slice(0, 2) });
function textBody() {
  const { t } = ctx, song = curSong();
  if (!song) return '<div class="tablist">' + (ctx.songs().length ? textLibHTML() : '<div class="vq l2" style="font-size:14px">' + t('textNeedsSong') + '</div>') + '</div>';
  const n = song.tr || 0, key = songKey(song), capo = Math.max(0, Math.min(7, Math.round(+song.capo || 0)));
  // капо: аккорды формами на capo ладов ниже; касание — выбрать лад, удержание — снять
  const capoBtn = '<button class="trview capo' + (capo ? ' on' : '') + '" data-x="ncapo" aria-label="' + esc(t('capo.title')) + '">' + esc(capo ? t('capo.n', { n: capo }) + (key ? ' · ' + keyLabel(shiftKey(key, n - capo)) : '') : t('capo.title')) + '</button>';
  // тональность под названием: звучащая (со сдвигом); угаданная по аккордам — пунктиром, подсказка — в title
  const keyBtn = key ? '<button class="trkey nsub num' + (key.given ? '' : ' guess') + '" data-x="nkey" aria-label="' + esc(t('tr.pick')) + '"' + (key.given ? '' : ' title="' + esc(t('tr.guess')) + '"') + '>' + esc(keyLabel(shiftKey(key, n))) + '</button>' : '';
  const chOn = showOf() !== 'text';
  return '<div class="ntools nhd">' + icb('data-x="nlib"', I.list, t('lib.title'), 'sm') + '<div class="ntitle"><span class="aname">' + esc(song.title) + '</span>' + keyBtn + '</div>' +
    icb('data-x="nedit"', I.pen, t('editText'), 'sm') + '</div>' +
    '<div class="ntools nctl"><div class="vrow tight">' + icb('data-x="ntr" data-d="-1"', I.minus, t('trDown'), 'sm') + '<span class="num trv">' + (n > 0 ? '+' : '') + n + '</span>' +
    icb('data-x="ntr" data-d="1"', I.plus, t('trUp'), 'sm') + '</div>' + capoBtn +
    '<button class="trview" data-x="nchords" aria-pressed="' + chOn + '" aria-label="' + esc(t(chOn ? 'aa.chordsOff' : 'aa.chordsOn')) + '">' + esc(t('aa.chords')) + '</button>' +
    '<button class="trview naa" data-x="naa" aria-label="' + esc(t('aa.title')) + '">Aa</button>' +
    '</div>' +
    (song.notes
      ? '<div class="lyr" style="font-size:' + (st().fs || 15) + 'px">' + lyricsHTML(song.notes, n - capo + autoOf(song, key).shift, autoOf(song, key).src, lyrOpts()) + '</div>'
      : '<div class="vq l2" style="font-size:14px">' + t('textEmpty') + '<button class="btn sm" data-x="nedit" style="margin-top:8px">' + t('addText') + '</button></div>');
}

// Шторка «Аа»: размер текста, названия аккордов (C D E / До Ре Ми), что показывать, аккорды или ступени. Всё меняется сразу, шторка остаётся открытой
function aaSheet() {
  const { t, ui } = ctx;
  const key = curSong() && songKey(curSong());
  ui.sheet(() => ui.snav(t('aa.title'), { right: '<button class="link b r" data-close>' + t('ui.done') + '</button>' }) +
    '<div class="group"><div class="cell"><span class="grow">' + esc(t('aa.size')) + '</span><span class="vrow tight">' +
      icb('data-aafs="-1"', 'A−', t('smaller'), 'sm txt') + '<b class="num trv" data-aafsv>' + (st().fs || 15) + '</b>' + icb('data-aafs="1"', 'A+', t('bigger'), 'sm txt') + '</span></div></div>' +
    '<div class="hdr">' + esc(t('aa.names')) + '</div><div class="group"><div class="cellcol">' + ui.seg('naanames', [['abc', 'C D E'], ['solf', t('aa.solf')]], namesOf(), t('aa.names')) + '</div></div>' +
    '<div class="hdr">' + esc(t('aa.show')) + '</div><div class="group"><div class="cellcol">' + ui.seg('naashow', [['all', t('aa.show.all')], ['chords', t('aa.show.chords')], ['text', t('aa.show.text')]], showOf(), t('aa.show')) + '</div></div>' +
    (key ? '<div class="hdr">' + esc(t('deg.title')) + '</div><div class="group"><div class="cellcol">' + ui.seg('naaview', [['chords', t('deg.chords')], ['degrees', t('aa.deg')], ['both', t('deg.both')]], viewOf(), t('deg.title')) + '</div></div>' : ''),
  (el, sh) => el.addEventListener('click', (e) => {
    let b;
    if ((b = e.target.closest('[data-aafs]'))) { act('nfs', { dataset: { d: b.dataset.aafs } }); const v = el.querySelector('[data-aafsv]'); if (v) v.textContent = st().fs || 15; return; }
    if ((b = e.target.closest('[data-seg="naanames"] [data-v]'))) st().cnames = b.dataset.v === 'solf' ? 'solf' : 'abc';
    else if ((b = e.target.closest('[data-seg="naashow"] [data-v]'))) st().show = b.dataset.v;
    else if ((b = e.target.closest('[data-seg="naaview"] [data-v]'))) st().view = b.dataset.v;
    else return;
    ctx.store.save(); sh.update(); render();
  }));
}

// Новичок (макет Н6): «Аккорды | Табы», карточка песни с аккордами, список песен, «Метроном» и «Играть»
const isBeg = () => ((ctx && ctx.profile) || {}).level === 'beginner' && size === 'full';
const chordLine = (id, bpm) => [[...new Set(chordsIn(ctx.songNotes(id)))].slice(0, 5).join(' '), bpm ? bpm + ' bpm' : ''].filter(Boolean).join(' · ');
function begChords() {
  const { t } = ctx, all = ctx.songs(), first = all.find((x) => x.text), cur = curSong() || (first && ctx.song(first.id)) || null;
  let card = '';
  if (cur) {
    const key = songKey(cur), n = cur.tr || 0, capo = Math.max(0, Math.min(7, Math.round(+cur.capo || 0))), fs = st().fs || 15;
    card = '<div class="ncard nbcard"><div class="nrow"><div class="ngrow"><b class="nbt">' + esc(cur.title) + '</b><div class="nmut num">' + esc(chordLine(cur.id, cur.bpm)) + '</div></div>' +
      (cur.mastery > 0 ? '<span class="nchip ok">' + t('nb.learned', { n: cur.mastery }) + '</span>' : '') + '</div>' +
      (cur.notes
        ? '<div class="lyr" style="margin-top:10px;font-size:' + fs + 'px">' + lyricsHTML(cur.notes, n - capo + autoOf(cur, key).shift, autoOf(cur, key).src, lyrOpts()) + '</div>'
        : '<div class="nmut" style="margin-top:10px">' + t('textEmpty') + '</div><button class="nbtn" data-x="nedit" style="margin-top:8px">' + t('addText') + '</button>') + '</div>';
  }
  const rest = all.filter((x) => !cur || x.id !== cur.id);
  const list = rest.length ? '<div class="nlist">' + rest.map((x) => '<button class="nli" data-x="npick" data-id="' + esc(x.id) + '"><span class="ngrow"><b>' + esc(x.title) + '</b><small class="num">' +
    esc(x.text ? chordLine(x.id, x.bpm) : t('nb.noText')) + '</small></span>' + (x.mastery > 0 ? '<span class="nchip">' + x.mastery + '%</span>' : '') + '</button>').join('') + '</div>' : '';
  if (!cur && !rest.length) return '<div class="nbwrap"><div class="nmut" style="text-align:center;margin:24px 8px">' + t('textNeedsSong') + '</div></div>';
  const bar = cur ? '<div class="nrow nbbar"><button class="nbtn" data-x="nbmetro" data-bpm="' + (cur.bpm || 0) + '">' + (cur.bpm ? t('nb.metro', { bpm: cur.bpm }) : t('nb.metroPlain')) + '</button>' +
    (ctx.session ? '' : '<button class="nbtn pri ngrow" data-x="nbplay" data-id="' + esc(cur.id) + '">' + t('nb.play') + '</button>') + '</div>' : '';
  return '<div class="nbwrap">' + card + list + bar + '</div>';
}
function begHtml() {
  const { t } = ctx, b = st().bsec, tabsOn = b !== 'text' && (b === 'tabs' || (!!AT.cur && AT.state !== 'idle' && AT.state !== 'error'));
  return '<div class="comp notes-root full nbeg"><div class="nseg" role="tablist">' + [['text', t('nb.chords')], ['tabs', t('tabsShort')]].map(([k, n]) =>
    '<button class="' + ((k === 'tabs') === tabsOn ? 'on' : '') + '" data-x="nbsec" data-v="' + k + '" role="tab" aria-selected="' + ((k === 'tabs') === tabsOn) + '">' + n + '</button>').join('') + '</div>' +
    '<div class="cbody">' + (tabsOn ? tabsBody() : begChords()) + '</div></div>';
}

function html() {
  if (isBeg()) return begHtml();
  const { t } = ctx, avail = availSecs(), want = st().sec === 'text' ? 'text' : st().sec === 'midi' ? 'midi' : 'tabs', sec = avail.includes(want) ? want : avail[0];
  if (sec !== 'text' && !big()) {
    return '<div class="comp ' + size + '"><div class="csw"><button class="cswb on txt" data-x="nsec" data-v="text" aria-label="' + t('toText') + '">' + t('tabsShort') + ' ›</button></div>' +
      '<div class="vq l2" style="font-size:13px">' + t('needsRoom') + '</div></div>';
  }
  const sw = avail.length < 2 ? '' : '<div class="tsw" role="tablist">' + [['tabs', t('sec.tabs')], ['midi', t('sec.midi')], ['text', t('sec.text')]].filter(([k]) => avail.includes(k)).map(([k, n]) =>
    '<button class="tswb' + (k === sec ? ' on' : '') + '" data-x="nsec" data-v="' + k + '" role="tab" aria-selected="' + (k === sec) + '">' + n + '</button>').join('') + '</div>';
  const mid = ctx.inPane !== false && ctx.session && ctx.session.songId, sg = mid ? ctx.song(mid) : null;
  // верхняя строка: разделы песни (если их больше одного) или её название, справа — «Материалы песни» списком
  const head = big() && sg && sec !== 'text' ? '<div class="nhead"><span class="nht">' + esc(sg.title) + '</span>' + icb('data-x="nmats"', I.list, t('matSong'), 'sm') + '</div>' + sw : sw;
  return '<div class="comp notes-root ' + size + '">' + (big() ? head : '<div class="csw"><button class="cswb on txt" data-x="nsec" data-v="tabs" aria-label="' + t('toTabs') + '">' + t('textShort') + ' ›</button></div>') +
    '<div class="cbody">' + (sec === 'text' ? textBody() : sec === 'midi' ? midiBody() : tabsBody()) + '</div></div>';
}

function render() {
  if (!host || !ctx) return;
  if (AT.ed && AT.ed.on) return; // редактор открыт на весь экран — окно модуля под ним не трогаем
  host.innerHTML = html();
  attach();
}

/* ---------- шторки ---------- */

function tabSheet() {
  const { t, ui } = ctx;
  const daw = st().sec === 'midi';
  ui.sheet(() => ui.snav(t(daw ? 'sec.midi' : 'tabFiles')) + '<div class="group">' + (daw ? daws().map(dawRow) : tabs().map(tabRow)).join('') + '<button class="cell act" data-x="tadd">' + t(daw ? 'uploadDaw' : 'uploadTab') + '</button>' + (daw ? '' : '<button class="cell act" data-x="lvblank">' + t('live.write') + '</button><button class="cell act" data-x="lvnew">' + t('live.recFrom') + '</button>') + '</div>',
    (el, sh) => el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      e.stopPropagation();
      sh.close();
      act(b.dataset.x, b);
    }, true));
}

// Табы текстом (с сайта или из мессенджера): вставить — сохраняется файлом и открывается нотами
function pasteSheet() {
  const { t, ui } = ctx;
  ui.sheet(() => ui.snav(t('pasteTab'), { left: '<button class="link l" data-close>' + t('cancel') + '</button>', right: '<button class="link b r" id="tpok">' + t('pasteOpen') + '</button>' }) +
    '<div class="group"><input class="inp left" id="tpname" maxlength="60" placeholder="' + esc(t('pasteName')) + '" aria-label="' + esc(t('pasteName')) + '" style="width:100%;padding:10px 12px;border:0;background:transparent">' +
    '<textarea class="ta" id="tpta" style="min-height:calc(48 * var(--vh));font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;white-space:pre" aria-label="' + esc(t('pasteTab')) + '" placeholder="' + esc('e|--3--5--|\nB|--0-----|\nG|--------|\nD|--------|\nA|--------|\nE|--------|') + '"></textarea></div><p class="ftr">' + esc(t('pasteHint')) + '</p>',
  (el, sh) => el.querySelector('#tpok').addEventListener('click', async () => {
    const text = el.querySelector('#tpta').value, name = el.querySelector('#tpname').value.trim() || t('pasteName');
    if (!text.trim()) return;
    sh.close();
    const u8 = new TextEncoder().encode(text), song = ctx.song();
    const rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), kind: 'tab', name, ext: 'txt', size: u8.length, type: 'text/plain', fmt: 'ascii', det: 'ascii', songs: song ? [song.id] : [], created: Date.now(), blob: new Blob([u8], { type: 'text/plain' }) };
    if ((await ctx.files.add(rec)) === false) ctx.log('табулатура из вставки: не легла в базу (живёт до закрытия)', 'w'); // о месте говорит сама база (20.12.2026)
    st().sec = 'tabs'; ctx.store.save();
    openTab(rec);
  }));
}

// Капо: лад 0…7; аккорды показываются формами, подпись — что звучит
function capoSheet() {
  const { t, ui } = ctx, song = curSong();
  if (!song) return;
  const key = songKey(song), cur = Math.max(0, Math.min(7, Math.round(+song.capo || 0)));
  ui.sheet(() => ui.snav(t('capo.title')) + '<div class="group"><div class="cellcol trgrid">' + Array.from({ length: 8 }, (_, i) => '<button type="button" class="pill num" data-capo="' + i + '" aria-pressed="' + (i === cur) + '">' +
    (i ? i : esc(t('capo.none'))) + '</button>').join('') + '</div></div>' +
    '<p class="ftr">' + esc(key ? (cur ? t('capo.hint', { n: cur, k: keyLabel(shiftKey(key, song.tr || 0)), k2: keyLabel(shiftKey(key, (song.tr || 0) - cur)) }) : t('capo.hint0')) : t('capo.hint0')) + '</p>',
  (el, sh) => el.addEventListener('click', (e) => { const b = e.target.closest('[data-capo]'); if (!b) return; updCur({ capo: +b.dataset.capo }); sh.close(); render(); }));
}

// Предложения тоники (слово автора 22.11.2026): какая тональность подходит аккордам текста — четыре лучших с долей аккордов «в ладу»;
// выбор записывает тональность в карточку песни, ступени пересчитываются
function tonicsHTML(song, key) {
  const { t } = ctx, chords = chordsIn(song.notes);
  if (!chords.length) return '';
  const top = rankKeys(chords).slice(0, 4), name = (r) => keyName(r.pc, r.minor); // как в карточке песни: C, C♯, B♭m…
  return '<div class="hdr">' + t('tr.tonics') + '</div><div class="group"><div class="cellcol">' + top.map((r) => {
    const nm = name(r), cur = key && key.pc === r.pc && !!key.minor === r.minor;
    return '<button type="button" class="cell act" data-tonic="' + esc(nm) + '"' + (cur ? ' aria-current="true"' : '') + '><span class="grow" style="text-align:left"><b>' + esc(keyLabel({ pc: r.pc, minor: r.minor, sharp: r.sharp })) + '</b><span class="st l2" style="display:block;font-size:12.5px">' +
      esc(t('tr.tonicFit', { n: r.fit, m: r.n }) + (r.first && r.last ? ' · ' + t('tr.tonicFL') : r.first ? ' · ' + t('tr.tonicF') : r.last ? ' · ' + t('tr.tonicL') : '')) + '</span></span>' + (cur ? '<span class="l2">✓</span>' : '') + '</button>';
  }).join('') + '</div></div>';
}
// Касание «не распознано» в тексте: что не так и что, возможно, имелось в виду
function badHint(tok) {
  const { t } = ctx, song = curSong(), f = suggestFix(tok, song ? song.notes : '');
  ctx.ui.toast(f ? t('deg.badFix', { t: tok, f }) : t('deg.bad', { t: tok }));
}

// Выбор тональности напрямую: 12 вариантов того же наклонения, «Исходная» — сброс сдвига
function keySheet() {
  const { t, ui } = ctx, song = curSong(), key = song && songKey(song);
  if (!key) return;
  const opts = Array.from({ length: 12 }, (_, i) => { const d = shiftTo(key, (key.pc + i) % 12); return { d, label: keyLabel(shiftKey(key, d)) }; }).sort((a, b) => a.d - b.d);
  ui.sheet(() => ui.snav(t('tr.key')) + '<p class="ftr" style="margin-top:0">' + esc(t(key.given ? 'tr.fromSong' : key.assumed ? 'tr.fromAssumed' : 'tr.fromChords', { k: keyLabel(key) })) + '</p>' +
    '<div class="group"><div class="cellcol trgrid">' + opts.map((o) => '<button type="button" class="pill num" data-trd="' + o.d + '" aria-pressed="' + (o.d === song.tr) + '">' + esc(o.label) +
      '<small>' + (o.d > 0 ? '+' : '') + o.d + '</small></button>').join('') + '</div></div>' +
    '' + songKeysHTML() + tonicsHTML(song, key) +
    '<div class="hdr">' + t('deg.title') + '</div><div class="group"><div class="cellcol">' +
    ui.seg('nview', [['chords', t('deg.chords')], ['roman', t('deg.roman')], ['nash', t('deg.nash')], ['both', t('deg.both')]], viewOf() === 'chords' ? 'chords' : viewOf() === 'both' ? 'both' : dstyle(), t('deg.title')) + '</div></div>' +
    '<p class="ftr">' + t('deg.hint') + '</p>',
  (el, sh) => { el.addEventListener('change', (e) => { const a = e.target.closest('[data-addkey]'); if (!a || !a.value) return; const o = { key: curSong().key, keys: (curSong().keys || []).slice() }; if (ctx.songKeys.add(o, a.value)) { updCur({ keys: o.keys }); sh.update(); } }); el.addEventListener('click', (e) => {
    const dk = e.target.closest('[data-dropkey]');
    if (dk) { e.stopPropagation(); const o = { keys: (curSong().keys || []).slice() }; if (ctx.songKeys.drop(o, dk.dataset.dropkey)) { updCur({ keys: o.keys || [] }); sh.update(); } return; }
    const pk = e.target.closest('[data-pickkey]');
    if (pk) { const o = { key: curSong().key, keys: (curSong().keys || []).slice() }; if (ctx.songKeys.pick(o, pk.dataset.pickkey)) { updCur({ key: o.key, keys: o.keys, tr: 0 }); sh.close(); render(); ctx.ui.toast(t('tr.tonicSet', { k: o.key })); } return; }
    const tn = e.target.closest('[data-tonic]');
    if (tn) { updCur({ key: tn.dataset.tonic, tr: 0 }); sh.close(); render(); ctx.ui.toast(t('tr.tonicSet', { k: tn.dataset.tonic })); return; }
    const v = e.target.closest('[data-seg="nview"] [data-v]');
    if (v) {
      if (v.dataset.v === 'chords' || v.dataset.v === 'both') st().view = v.dataset.v; else { st().view = 'degrees'; st().dstyle = v.dataset.v; }
      ctx.store.save(); sh.close(); render(); return;
    }
    const b = e.target.closest('[data-trd]');
    if (!b) return;
    updCur({ tr: +b.dataset.trd });
    sh.close();
    render();
  }); });
}
// Тональности песни: действующая и сохранённые для других случаев; касание — выбрать, × — убрать, список — добавить (core/songkeys.js)
function songKeysHTML() {
  const { t } = ctx, s = curSong(), all = ctx.songKeys.all(s);
  if (!s) return '';
  return '<div class="hdr">' + esc(t('keys.title')) + '</div><div class="group">' + (all.length ? '<div class="cellcol trgrid">' + all.map((k) => '<button type="button" class="pill num" data-pickkey="' + esc(k) + '" aria-pressed="' + (k === s.key) + '">' + esc(k) +
    '</button>').join('') + '</div>' : '') +
    (all.length > 1 ? '<div class="cell" style="flex-wrap:wrap;gap:6px"><span class="l2">' + esc(t('keys.drop')) + '</span>' + all.filter((k) => k !== s.key).map((k) => '<button type="button" class="link" data-dropkey="' + esc(k) + '" aria-label="' + esc(t('keys.drop') + ' ' + k) + '">' + esc(k) + ' ✕</button>').join('') + '</div>' : '') +
    '<label class="cell"><span class="grow">' + esc(t('keys.add')) + '</span><select class="inp sel" data-addkey aria-label="' + esc(t('keys.add')) + '"><option value="">—</option>' + ctx.songKeys.KEYS.filter((k) => !all.includes(k)).map((k) => '<option value="' + esc(k) + '">' + esc(k) + '</option>').join('') + '</select></label></div>';
}

// Шторка библиотеки текстов
function libSheet() {
  const { t, ui } = ctx;
  // в занятии с песней сверху — «Материалы песни» (раньше отдельная кнопка списка в шапке; макет 13.12.2026: кнопка списка одна)
  const mats = () => (ctx.inPane !== false && ctx.session && ctx.session.songId && ctx.materials ? '<div class="group"><button class="cell act" data-x="nmats">' + esc(t('matSong')) + '</button></div>' : '');
  ui.sheet(() => ui.snav(t('lib.title')) + mats() + textLibHTML(), (el, sh) => el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-x="npick"], [data-x="nmats"]');
    if (!b) return;
    e.stopPropagation(); sh.close(); act(b.dataset.x, b);
  }, true));
}

// Редактор текста: под набираемым текстом рисуется подсветка — аккорды и ступени яркие, непонятое — красным (src/music/lyrics.js: markupHTML)
// Вид меток разделов (Куплет 1, Припев РУ…) — общий для всех песен: цвет по языку, форма, регистр. Меняется сразу везде (core/secstyle.js)
const SEC_SAMPLES = [['Куплет 1', 'no'], ['Припев РУ', 'ru'], ['Куплет EN', 'en'], ['Куплет UZ', 'uz']];
function secStyleSheet() {
  const { t, ui } = ctx;
  const shapes = ['tag', 'outline', 'solid', 'plain'];
  const colorOf = (l) => { const v = ctx.secStyle.get().colors[l]; if (v) return v; try { const c = getComputedStyle(document.documentElement).getPropertyValue('--sec-' + l).trim(); if (/^#[0-9a-f]{6}$/i.test(c)) return c; } catch { /* */ } return '#8e8e93'; };
  ui.sheet(() => { const cur = ctx.secStyle.get();
    return ui.snav(t('secStyle'), { right: '<button class="link b r" data-close>' + t('ui.done') + '</button>' }) +
      '<div class="group"><div class="cell" style="flex-wrap:wrap;gap:8px">' + SEC_SAMPLES.map(([x, l]) => '<b class="lsec l-' + l + '">' + esc(x) + '</b>').join('') + '</div></div>' +
      '<div class="hdr">' + esc(t('secColors')) + '</div><div class="group">' + ['ru', 'en', 'uz', 'no'].map((l) =>
        '<label class="cell"><span class="grow">' + esc(l === 'no' ? t('secNoLang') : l.toUpperCase()) + '</span><input type="color" data-seccol="' + l + '" value="' + colorOf(l) + '" aria-label="' + esc(l === 'no' ? t('secNoLang') : l.toUpperCase()) + '" style="width:44px;height:32px;border:0;background:none;padding:0">' +
        (cur.colors[l] ? '<button type="button" class="link" data-secrst="' + l + '">' + esc(t('secRst')) + '</button>' : '') + '</label>').join('') + '</div>' +
      '<div class="hdr">' + esc(t('secShape')) + '</div><div class="group"><div class="cellcol trgrid">' + shapes.map((k) => '<button type="button" class="pill" data-secshape="' + k + '" aria-pressed="' + (cur.shape === k) + '">' + esc(t('secShape.' + k)) + '</button>').join('') + '</div></div>' +
      '<div class="group"><label class="cell"><span class="grow">' + esc(t('secCaps')) + '</span><input type="checkbox" role="switch" data-seccaps' + (cur.caps ? ' checked' : '') + '></label></div>' +
      '<div class="group"><button class="cell act center" data-secreset>' + esc(t('secReset')) + '</button></div><p class="ftr">' + esc(t('secHint')) + '</p>';
  }, (el, sh) => {
    el.addEventListener('input', (e) => { const c = e.target.closest('[data-seccol]'); if (c) ctx.secStyle.set({ colors: { [c.dataset.seccol]: c.value } }); });
    el.addEventListener('change', (e) => { if (e.target.closest('[data-seccaps]')) ctx.secStyle.set({ caps: e.target.checked }); else if (e.target.closest('[data-seccol]')) sh.update(); });
    el.addEventListener('click', (e) => {
      const sp = e.target.closest('[data-secshape]'); if (sp) { ctx.secStyle.set({ shape: sp.dataset.secshape }); el.querySelectorAll('[data-secshape]').forEach((x) => x.setAttribute('aria-pressed', x === sp)); return; }
      const rs = e.target.closest('[data-secrst]'); if (rs) { ctx.secStyle.set({ colors: { [rs.dataset.secrst]: null } }); sh.update(); return; }
      if (e.target.closest('[data-secreset]')) { ctx.secStyle.reset(); sh.update(); }
    });
  });
}
let secLang = 'RU'; // язык метки раздела при вставке
function lyricsEdit() {
  const { t, ui } = ctx, song = curSong();
  if (!song) return;
  const ck = songKey(song); // тональность песни (заданная, по аккордам или по ступеням) — для замены записи
  ui.sheet(() => ui.snav(t('sec.text'), { left: '<button class="link l" data-close>' + t('cancel') + '</button>', right: '<button class="link b r" id="lsave">' + t('save') + '</button>' }) +
    '<div class="group"><div class="hlbox" style="min-height:calc(52 * var(--vh))"><pre class="hlpre" id="lhl" aria-hidden="true"></pre><textarea class="ta hlta" id="lta" spellcheck="false" aria-label="' + t('sec.text') + '" placeholder="' + esc(t('textPh')) + '">' + esc(song.notes) + '</textarea></div></div>' +
    '<p class="ftr hlbad" id="lbad" hidden></p>' +
    (ck ? '<div class="vrow" style="gap:8px;flex-wrap:wrap;margin:4px 0 8px"><button class="btn sm" data-cv="deg">' + esc(t('ed.toDeg', { k: keyLabel(ck) })) + '</button><button class="btn sm" data-cv="chords">' + esc(t('ed.toChords', { k: keyLabel(ck) })) + '</button></div>' : '') +
    '<div class="secbar" role="group" aria-label="' + esc(t('secAdd')) + '"><div class="seclang">' + ['RU', 'EN', 'UZ', ''].map((l) => '<button type="button" class="pill l-' + (l.toLowerCase() || 'no') + '" data-slang="' + l + '" aria-pressed="' + (l === secLang) + '">' + (l || '—') + '</button>').join('') + '<button type="button" class="pill" data-secset aria-label="' + esc(t('secStyle')) + '">⋯</button></div><div class="sectypes">' +
    ['Verse', 'Chorus', 'Refrain', 'Bridge', 'Intro', 'Break', 'Outro'].map((k) => '<button type="button" class="btn sm" data-sec="' + k + '">+ ' + esc(t('sec' + k)) + '</button>').join('') + '</div></div>' +
    '<p class="ftr">' + t('textHint') + '</p>',
  (el, sh) => {
    const ta = el.querySelector('#lta'), hl = el.querySelector('#lhl'), bad = el.querySelector('#lbad');
    // Подсветка и высота — не на каждую букву: клавиатура пишет сразу, разметка (разбор всего текста, перерасчёт высоты) — раз в кадр/паузу
    let raf = 0, tm = 0;
    const fit = () => { raf = 0; const h = ta.scrollHeight; if (ta.style.height !== h + 'px') { ta.style.height = 'auto'; const h2 = ta.scrollHeight; ta.style.height = h2 + 'px'; hl.parentElement.style.height = h2 + 'px'; } };
    const paint = () => {
      clearTimeout(tm); tm = 0;
      hl.innerHTML = markupHTML(ta.value) + '\n';
      const n = badIn(ta.value);
      bad.hidden = !n; bad.textContent = n ? t('ed.badChords', { n }) : '';
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      ta.style.height = 'auto'; ta.style.height = Math.max(ta.scrollHeight, 0) + 'px'; hl.parentElement.style.height = ta.style.height; // поле растёт вместе с текстом, прокручивается шторка
    };
    ta.addEventListener('input', () => {
      if (!raf) raf = requestAnimationFrame(fit);
      clearTimeout(tm); tm = setTimeout(paint, ta.value.length > 3000 ? 250 : 120);
    });
    // Замена записи: до «Сохранить» её можно отменить (кнопка «Отмена»)
    // Раздел песни: [Куплет RU] отдельной строкой; цвет задаёт язык (RU золотой, EN синий, UZ оранжевый)
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-secset]')) { secStyleSheet(); return; }
      const lg = e.target.closest('[data-slang]');
      if (lg) { secLang = lg.dataset.slang; el.querySelectorAll('[data-slang]').forEach((x) => x.setAttribute('aria-pressed', x === lg)); return; }
      const sc = e.target.closest('[data-sec]');
      if (!sc) return;
      const at = ta.selectionStart || 0, before = ta.value.slice(0, at), after = ta.value.slice(at);
      const tag = '[' + t('sec' + sc.dataset.sec) + (secLang ? ' ' + secLang : '') + ']';
      const ins = (before && !before.endsWith('\n') ? '\n' : '') + tag + '\n';
      ta.value = before + ins + after;
      ta.selectionStart = ta.selectionEnd = at + ins.length;
      ta.focus(); paint();
    });
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-cv]'); if (!b || !ck) return; ta.value = convertText(ta.value, ck, b.dataset.cv); paint(); });
    paint();
    el.querySelector('#lsave').addEventListener('click', () => {
      clearTimeout(tm);
      updCur({ notes: ta.value });
      sh.close();
      render();
    });
  });
}

/* ---------- действия ---------- */

async function addFile() {
  if (ctx.uploadOk && ctx.uploadOk()) { input.click(); return; } // в том же нажатии: Safari открывает выбор файла только так
  if (await ctx.confirmUpload()) input.click();
}

// Сверка копии в хранилище с прочитанными байтами: начало, конец и четыре места между ними по 64 КБ.
// true — совпадает; false — копия испорчена; null — копию не прочитать
async function sameCopy(copy, bytes) {
  try {
    const n = bytes.length, W = 65536, at = [0, n - W, ...[1, 2, 3, 4].map((k) => Math.floor((n * k) / 5))].map((x) => Math.max(0, Math.min(x, n - W)));
    for (const o of at) {
      const c = new Uint8Array(await copy.slice(o, Math.min(n, o + W)).arrayBuffer()), b = bytes.subarray(o, Math.min(n, o + W));
      if (c.length !== b.length) return false;
      for (let i = 0; i < c.length; i++) if (c[i] !== b[i]) return false;
    }
    return true;
  } catch { return null; }
}

// Файл с устройства — сначала целиком в память и сохраняется уже из памяти: на Android выбранный файл часто
// приходит «ссылкой» на другое приложение, и копия в хранилище из такой ссылки бывала неполной или испорченной
// (большая книга потом не открывалась — «PDF повреждён»). Копия сверяется с байтами; не совпала — сохраняется
// ещё раз, а открывается файл из памяти
async function storeFile(rec, f) {
  let bytes = null;
  try { bytes = new Uint8Array(await f.arrayBuffer()); rec.blob = new Blob([bytes], { type: f.type || (rec.fmt === 'pdf' ? 'application/pdf' : '') }); }
  catch (err) { ctx.log('файл не читается целиком (' + (err && err.name) + ') — сохраняется как есть', 'w'); }
  const mem = rec.blob;
  const saved = await ctx.files.add(rec);
  let rr = saved && ctx.files.reread ? await ctx.files.reread(rec) : false, ok = null;
  if (rr && bytes) {
    ok = await sameCopy(rec.blob, bytes);
    if (ok === false) {
      ctx.log('копия на устройстве не совпала с файлом — сохраняется заново', 'w');
      rec.blob = mem;
      await ctx.files.save(rec);
      rr = await ctx.files.reread(rec);
      ok = rr ? await sameCopy(rec.blob, bytes) : null;
      if (ok !== true) { rec.blob = mem; rr = false; ctx.log('копия снова не совпала — файл открыт из памяти; после перезапуска может не открыться', 'w'); }
    }
  }
  return { saved, rr, ok };
}

// Файлы с устройства (можно сразу несколько): все сохраняются, открывается первый
let dropSong = null; // песня, к которой привязать брошенные файлы (кнопка «Добавить» в материалах песни)
async function onFile(e) {
  const list = [...e.target.files];
  e.target.value = '';
  if (!list.length) return;
  const song = dropSong ? ctx.song(dropSong) : ctx.song();
  dropSong = null;
  let first = null, lost = false;
  for (const f of list) {
    const dfmt = dawFmt(f.name), id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const rec = dfmt === 'mid' ? { id, kind: 'midi', tool: 'piano', name: f.name, size: f.size, type: 'audio/midi', songs: song ? [song.id] : [], created: Date.now(), blob: f }
      : dfmt ? { id, kind: 'daw', fmt: dfmt, name: f.name, size: f.size, type: f.type, songs: song ? [song.id] : [], created: Date.now(), blob: f }
      : { id, kind: 'tab', name: f.name.replace(/\.[^.]+$/, ''), ext: (/\.([^.]+)$/.exec(f.name) || [])[1] || '', size: f.size, type: f.type,
        fmt: /\.pdf$/i.test(f.name) || f.type === 'application/pdf' || (await sniffPdf(f)) ? 'pdf' : 'score',
        songs: song ? [song.id] : [], created: Date.now(), blob: f };
    // формат — по содержимому (чужое расширение не помеха); текст и ASCII-табы открываются как текст
    if (rec.kind === 'tab' && rec.fmt !== 'pdf') { try { rec.det = sniffScore(new Uint8Array(await f.slice(0, 262144).arrayBuffer()), f.name) || ''; if (rec.det === 'ascii' || rec.det === 'text') rec.fmt = rec.det; else if (rec.det === 'pdf') rec.fmt = 'pdf'; } catch { /* откроется как есть */ } }
    // .mid со стороны — ещё и запись для пианино (играется там как своя)
    if (dfmt === 'mid') { try { const r = readMidi(new Uint8Array(await f.arrayBuffer())); rec.take = { v: 1, ev: r.ev }; rec.dur = takeDur(r.ev); } catch { /* ноты покажутся, игра в пианино — нет */ } }
    const { saved, rr, ok } = await storeFile(rec, f);
    ctx.log('загрузка: ' + mbOf(f.size) + ', тип ' + (f.type || 'нет') + ', формат ' + rec.fmt + (saved ? ', сохранён' : ', НЕ сохранён') + (rr ? ', читается из копии' : '') +
      (ok === true ? ', копия сверена' : ok === false ? ', копия НЕ совпала' : ''), saved && ok !== false ? 'i' : 'w');
    if (!saved) lost = true;
    first = first || rec;
    if (!ctx) return;
  }
  if (lost) ctx.ui.toast(ctx.t('notSaved'));
  st().sec = isDaw(first) ? 'midi' : 'tabs';
  ctx.store.save();
  openTab(first);
}

function act(a, el) {
  if (a === 'lvblank') { editor.openNew(); return; } // «Писать ноты и табы» — редактор (editor.js); запись с инструмента — прежняя партия с игры
  if (a.startsWith('lv') && live && live.act(a, el)) return;
  const { t, ui } = ctx, x = el.dataset.id ? ctx.files.get(el.dataset.id) : null;
  switch (a) {
    case 'nsec': st().sec = el.dataset.v; ctx.store.save(); render(); break;
    case 'tall': AT.allTabs = true; render(); break;
    case 'ntr': { const s = curSong(); if (s) { updCur({ tr: s.tr + +el.dataset.d }); render(); } break; }
    case 'nlib': libSheet(); break;
    case 'nmats': { const mid = ctx.session && ctx.session.songId; if (mid && ctx.materials) ctx.materials.sheet(mid); break; }
    case 'nbsec': st().bsec = el.dataset.v; ctx.store.save(); render(); break;
    case 'nbmetro': { const b = +el.dataset.bpm; if (b >= 20) { ctx.audio.metro.setBpm(b); ctx.audio.metro.save(); } ctx.openTool('metro'); break; }
    case 'nbplay': ctx.playSong(el.dataset.id); break;
    case 'npick': st().textPick = { id: el.dataset.id, sess: (ctx.session && ctx.session.songId) || null }; ctx.store.save(); render(); break;
    case 'nfs': st().fs = Math.max(11, Math.min(40, (st().fs || 15) + +el.dataset.d)); ctx.store.save(); render(); break;
    case 'nedit': lyricsEdit(); break;
    case 'nkey': keySheet(); break;
    case 'ncapo': capoSheet(); break;
    case 'nchords': st().show = showOf() === 'text' ? 'all' : 'text'; ctx.store.save(); render(); break; // «Аккорды» в ряду: вкл/выкл; «только аккорды» — в «Аа»
    case 'naa': aaSheet(); break;
    case 'nshow': st().show = showOf() === 'all' ? 'chords' : showOf() === 'chords' ? 'text' : 'all'; ctx.store.save(); render(); break;
    case 'nview': st().view = viewOf() === 'chords' ? 'degrees' : viewOf() === 'degrees' ? 'both' : 'chords'; ctx.store.save(); render(); break;
    case 'tadd': addFile(); break;
    case 'topen': if (x) openTab(x); break;
    case 'tdel':
      if (x) ui.confirm(t('delTitle', { name: x.name }), t('delText'), t('delete')).then((ok) => {
        if (!ok) return;
        ctx.files.remove(x.id);
        if (AT.cur && AT.cur.id === x.id) { if (PDF.rec === x) closePdf(); else if (ATP.sf && AT.api) AT.api.stop(); AT.cur = null; AT.state = 'idle'; AT.text = null; }
        render();
      });
      break;
    case 'tlist': tabSheet(); break;
    case 'tpaste': pasteSheet(); break;
    case 'dstudio': toStudio(); break;
    case 'ted': if (AT.cur) editor.openRec(AT.cur); break;
    case 'pzoom': if (PDF.view) PDF.view.zoomBy(+el.dataset.d); break;
    case 'pfit': if (PDF.view) PDF.view.fit(); break;
    case 'pgo': if (PDF.view) PDF.view.go(PDF.page + +el.dataset.d); break;
    case 'pfull': pdfFull(true); break;
    case 'pfull0': pdfFull(false); break;
    case 'ttrack': setTrack(+el.dataset.i); render(); break;
    case 'tzoom': st().scale = Math.max(0.5, Math.min(2, Math.round((scaleOf() + +el.dataset.d * 0.1) * 10) / 10)); ctx.store.save(); restyle(); break;
    case 'tprof': st().prof = { tab: 'score', score: 'both', both: 'tab' }[st().prof || 'tab'] || 'tab'; ctx.store.save(); ctx.ui.toast(t('prof.' + st().prof)); restyle(); render(); break;
    case 'atplay': togglePlay(); break;
    case 'atstop': if (AT.api && ATP.sf) AT.api.stop(); ATP.want = false; break;
    case 'atspd': {
      const d = +el.dataset.d;
      ATP.speed = d === 0 ? 1 : Math.max(0.25, Math.min(1.5, Math.round((ATP.speed + d * 0.1) * 100) / 100));
      if (AT.api && ATP.sf) AT.api.playbackSpeed = ATP.speed;
      render();
      break;
    }
    case 'atmet': ATP.metro = !ATP.metro; if (AT.api && ATP.sf) AT.api.metronomeVolume = ATP.metro ? 1 : 0; render(); break;
  }
}

/* ---------- манифест ---------- */

export default {
  ...meta,
  onPure() { requestAnimationFrame(() => { render(); if (AT.beat) hlPlace(AT.beat, false); }); },
  status(c) {
    const n = c.files.list('tab').length;
    return n ? c.tn('tabs', n) : c.t('statusIdle');
  },
  drop(fs, sid) { dropSong = sid || null; if (host) onFile({ target: { files: fs } }); else dropped = fs; },
  // MIDI-клавиатура: в партию с игры (звучит пианино); вне партии окно клавиши не берёт
  midiIn(e) { if (live && host && isLive()) live.midiIn(e); },
  midiStop() {},
  mount(el, c, sz = 'full') {
    onHold(el, '[data-x="ncapo"]', () => { const s = curSong(); if (s && s.capo) { updCur({ capo: 0 }); render(); c.ui.toast(c.t('capo.none')); } });
    host = el; ctx = c; size = sz;
    if (!live) live = createLive({ get ctx() { return ctx; }, st, esc, icb, I, AT, loadLib, ensureApi, render, fontUrl: BRAVURA, host: () => host,
      setProf: (at) => { if (AT.api) { AT.api.settings.display.staveProfile = prof(at); AT.api.settings.notation.elements.set(at.NotationElement.GuitarTuning, false); AT.api.updateSettings(); } },
      playBtns: () => '<button class="ic sm" id="atplay" data-x="atplay" aria-label="' + ctx.t('playTab') + '">' + (ATP.playing ? I.pause : I.play) + '</button>' });
    if (!editor) editor = createEditor({ get ctx() { return ctx; }, st, esc, AT, loadLib, ensureApi, restyle, render, togglePlay, openTab, fontUrl: BRAVURA });
    input = document.createElement('input');
    input.type = 'file';
    if (!Capacitor.isNativePlatform()) input.accept = ACCEPT; // на Android без фильтра: у .gpx, .als, .rpp… нет своего типа — система показывала их серыми
    input.multiple = true;
    input.hidden = true;
    input.addEventListener('change', onFile);
    if (dropped) { const fs = dropped; dropped = null; c.files.ready.then(() => { if (host) onFile({ target: { files: fs } }); }); }
    document.body.appendChild(input);
    const click = (e) => { const bd = e.target.closest('.chd.bad'); if (bd) { badHint(bd.dataset.bad); return; } const x = e.target.closest('[data-x]'); if (x) act(x.dataset.x, x); };
    host.addEventListener('click', click);
    offs.push(() => host.removeEventListener('click', click));
    // текст с аккордами: щипок двумя пальцами — размер шрифта (как кнопки A− и A+)
    // ноты: щипок — масштаб стана (как −/+)
    offs.push(pinch(host, { min: 5, max: 20, ok: (e) => !!e.target.closest('.atwrap'), get: () => Math.round(scaleOf() * 10),
      set: (v, live) => { if (live) return; st().scale = v / 10; ctx.store.save(); restyle(); } }));
    offs.push(pinch(host, { min: 11, max: 40, ok: (e) => !!e.target.closest('.lyr'), get: () => st().fs || 15,
      set: (v, live) => { st().fs = v; const l = host.querySelector('.lyr'); if (l) l.style.fontSize = v + 'px'; if (!live) ctx.store.save(); } }));
    // Рука на странице — слежение за играемым местом ждёт; через 2 с без касаний страница сама возвращается к строке (follow)
    const touch = (e) => { if (e.target.closest && e.target.closest('.atwrap')) AT.userT = Date.now(); };
    ['touchstart', 'touchmove', 'wheel', 'pointerdown'].forEach((ev) => { host.addEventListener(ev, touch, { passive: true }); offs.push(() => host && host.removeEventListener(ev, touch)); });
    const fol = setInterval(() => follow(false), 500);
    offs.push(() => clearInterval(fol));
    // Громкость табов — шина медиатеки
    offs.push(c.audio.mixer.subscribe(() => { if (AT.api && ATP.sf) AT.api.masterVolume = vol(); }));
    if (!ATP.probed) { ATP.probed = true; c.audio.mixer.probe('notes', () => ATP.playing); } // шина «Табы и ноты»: подсветка в шторке и в уведомлении
    offs.push(c.files.subscribe(() => { if (!AT.cur || AT.state === 'error' || st().sec !== (isDaw(AT.cur) ? 'midi' : 'tabs')) render(); }));
    c.files.ready.then(() => {
      // последний открытый файл (табы или ноты) открывается сам, с того же места
      const last = st().lastTab && (!AT.cur || AT.cur.id !== st().lastTab) && c.files.get(st().lastTab);
      if (last && host) openTab(last); else render();
    });
    render();
  },
  resize(sz) { size = sz; render(); },
  // Окно закрыто: табулатура останавливается, сама поверхность остаётся для быстрого повторного открытия
  unmount() {
    if (editor && editor.on) editor.close();
    if (live && !ctx.session) live.close(); // в занятии окно может вернуться — запись идёт дальше
    offs.splice(0).forEach((f) => (typeof f === 'function' ? f() : null));
    if (input) { input.remove(); input = null; }
    if (AT.api && ATP.sf && !ctx.session) AT.api.pause();
    if (AT.el) AT.el.remove();
    if (PDF.full) pdfFull(false);
    if (PDF.view) { savePdfPos(); PDF.view.el.remove(); }
    host = null;
  },
};
