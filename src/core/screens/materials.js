// Материалы песни (слово автора 01.12.2026): нот, табы, PDF, MIDI, текст и проекты — отдельно от аудио и видео (медиатека).
// «Материалы» открывает последний открытый материал песни; список всех — кнопкой в самом инструменте; пусто — страница «Добавить»:
// из библиотеки нот и табов, из файлов, текст. Тот же экран — с карточки песни и из занятия.
import { sheet, snav, toast, esc } from '../../ui/index.js';
import { t } from '../../i18n/index.js';
import { songMaterials } from '../materials.js';
import { inSong, linkSong } from '../files.js';
import { pickMaterial } from './matadd.js';
import { log } from '../log.js';

const CHEV = '<svg class="chev" viewBox="0 0 8 13"><path d="M1.5 1.5 6.5 6.5 1.5 11.5"/></svg>';
const MATS_IC = '<svg viewBox="0 0 24 24"><rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/></svg>';
const PROJ_IC = '<svg viewBox="0 0 24 24"><path d="M5 14v-2a7 7 0 0 1 14 0v2"/><rect x="3" y="14" width="4" height="7" rx="2"/><rect x="17" y="14" width="4" height="7" rx="2"/></svg>';
const PLUS_IC = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
const LIB_IC = '<svg viewBox="0 0 24 24"><path d="M4 5h4v14H4zM10 5h4v14h-4zM16.5 6l3.5 1-3 12-3.5-1z"/></svg>';
const FILE_IC = '<svg viewBox="0 0 24 24"><path d="M6 3.5h8l4 4V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1zM14 3.5V8h4"/></svg>';

// Какой материал открыть: последний открытый у этой песни, иначе первый
const keyOf = (m) => m.kind + ':' + m.id;
export function lastMaterial(app, song) {
  const L = songMaterials(app, song), last = ((app.device || {}).matLast || {})[song.id];
  return L.find((m) => keyOf(m) === last) || L[0] || null;
}
export function rememberMaterial(app, songId, m) {
  if (!songId || !m) return;
  try { ((app.device.matLast ??= {}))[songId] = keyOf(m); app.saveDevice(); } catch { /* не запомнилось — откроется первый */ }
}

// Открыть материал песни: занятие с песней и сразу материал в его инструменте
export function openSongMaterial(app, songId, m) {
  if (!m) return;
  if (!(app.active && app.active.songId === songId)) app.startSession('song', songId);
  if (app.session) app.session.openMaterial(m);
}

// Все материалы песни списком + «Добавить»
export function materialsSheet(app, songId) {
  const sg = app.store.songById(songId);
  if (!sg) return;
  const rowCol = (k) => (k === 'proj' ? 'var(--pk,#C46C97)' : 'var(--bn,#A2845E)');
  const body = () => {
    const list = songMaterials(app, sg);
    return snav(t('mat.title'), { right: '<button class="link b r" data-mat="add">' + esc(t('mat.add')) + '</button>' }) +
      (list.length ? '<div class="group matlist">' + list.map((m, i) => '<button class="cell matrow" data-mat="' + i + '"><span class="ticon" style="color:' + rowCol(m.kind) + '">' + (m.kind === 'proj' ? PROJ_IC : MATS_IC) + '</span><span class="grow"><span class="ttl">' +
        esc(m.kind === 'text' ? t('mat.text') : m.name || t('mat.' + m.kind)) + '</span><span class="st">' + esc(m.kind === 'text' ? t('mat.parts', { n: m.parts }) : [t('mat.' + m.kind), m.sub].filter(Boolean).join(' · ')) + '</span></span>' + CHEV + '</button>').join('') + '</div>'
        : '<p class="ftr" style="margin-top:18px;text-align:center">' + esc(t('mat.empty')) + '</p>');
  };
  sheet(body, (el, sh) => el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mat]');
    if (!b) return;
    sh.close();
    if (b.dataset.mat === 'add') { addMaterialSheet(app, songId); return; }
    const m = songMaterials(app, sg)[+b.dataset.mat];
    rememberMaterial(app, songId, m);
    openSongMaterial(app, songId, m);
  }));
}

// «Добавить материал»: из библиотеки нот и табов, из файлов на устройстве, текст и аккорды
export function addMaterialSheet(app, songId) {
  const sg = app.store.songById(songId);
  if (!sg) return;
  const row = (k, ic, ttl, sub) => '<button class="cell matrow" data-add="' + k + '"><span class="ticon" style="color:var(--bn,#A2845E)">' + ic + '</span><span class="grow"><span class="ttl">' + esc(ttl) + '</span><span class="st">' + esc(sub) + '</span></span>' + CHEV + '</button>';
  sheet(() => snav(t('mat.addTitle')) + '<div class="group matlist">' + row('lib', LIB_IC, t('mat.addLib'), t('mat.addLibSub')) + row('file', FILE_IC, t('mat.addFile'), t('mat.addFileSub')) +
    row('text', MATS_IC, t('mat.text'), t('mat.addTextSub')) + '</div>', (el, sh) => el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]');
    if (!b) return;
    sh.close();
    log('mat', 'добавление материала к песне: ' + b.dataset.add);
    if (b.dataset.add === 'file') pickMaterial(app, songId);
    else if (b.dataset.add === 'lib') libPickSheet(app, songId);
    else openSongMaterial(app, songId, { kind: 'text', id: 'text', tool: 'notes', patch: { sec: 'text' } });
  }));
}

// Библиотека нот, табов, PDF и MIDI: касание — добавить к песне / убрать; можно несколько подряд
function libPickSheet(app, songId) {
  const F = app.files, all = () => ['tab', 'midi', 'daw'].flatMap((k) => F.list(k)).filter((r) => !r.stem && !r.show).sort((a, b) => (b.created || 0) - (a.created || 0));
  const fmt = (r) => String(r.ext || (String(r.name || '').split('.').pop() || '')).toUpperCase().slice(0, 5);
  const body = () => {
    const L = all();
    return snav(t('mat.libTitle'), { right: '<button class="link b r" data-done>' + esc(t('ui.done')) + '</button>' }) +
      (L.length ? '<div class="group matlist">' + L.map((r) => { const on = inSong(r, songId); return '<button class="cell matrow" data-lp="' + esc(r.id) + '" aria-pressed="' + on + '"><span class="ticon" style="color:var(--bn,#A2845E)">' + MATS_IC + '</span><span class="grow"><span class="ttl">' + esc(r.name || '') + '</span><span class="st">' + esc(fmt(r)) + '</span></span><span class="matck' + (on ? ' on' : '') + '" aria-hidden="true">' + (on ? '✓' : PLUS_IC) + '</span></button>'; }).join('') + '</div>'
        : '<p class="ftr" style="margin-top:18px;text-align:center">' + esc(t('mat.libEmpty')) + '</p>');
  };
  sheet(body, (el, sh) => el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-done]')) { sh.close(); if (app.render) app.render(); return; }
    const b = e.target.closest('[data-lp]');
    if (!b) return;
    const r = F.get(b.dataset.lp);
    if (!r) return;
    const on = !inSong(r, songId);
    linkSong(r, songId, on);
    await F.save(r);
    log('mat', (on ? 'материал из библиотеки добавлен к песне: ' : 'материал убран из песни: ') + (r.name || r.id).slice(0, 40) + ', ' + fmt(r));
    toast(t(on ? 'mat.added' : 'mat.removed'));
    sh.update();
  }));
}
