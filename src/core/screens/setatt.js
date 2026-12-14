// Шторка «Вложения» песни в сет-листе (слово автора 14.12.2026): места Писания и заметки, прикреплённые к песне ЭТОГО сет-листа.
// Одна шторка на редактор сет-листа и на сцену. Место Писания показывается так же, как пункт-отрывок на сцене: стихи с номерами
// (снимок встроенной Библии, без сети); заметка правится прямо в шторке. Данные — src/core/setatt.js (ev.stage[songId].att).
import { t } from '../../i18n/index.js';
import { esc, sheet, toast } from '../../ui/index.js';
import { log, logErr } from '../log.js';
import * as SA from '../setatt.js';

export const CLIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.5l-8.3 8.3a5 5 0 01-7.1-7.1l8.6-8.6a3.4 3.4 0 014.8 4.8l-8.6 8.6a1.7 1.7 0 01-2.4-2.4l7.9-7.9"/></svg>';
const IC = {
  bible: '<svg viewBox="0 0 24 24"><path d="M4 5a2 2 0 012-2h12v16H6a2 2 0 00-2 2zM8 7h6M8 11h6"/></svg>',
  note: '<svg viewBox="0 0 24 24"><path d="M5 4h10l4 4v12H5zM14 4v5h5M8 13h8M8 17h5"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

// Текст места: «16 Ибо так…» → номер стиха выделен (как пункт-отрывок на сцене, stage.js: passHTML)
export const versesHTML = (text) => String(text || '').split('\n').filter((l) => l.trim()).map((l) => {
  const m = /^(\d+)\s+(.*)$/.exec(l);
  return m ? '<p><sup>' + m[1] + '</sup> ' + esc(m[2]) + '</p>' : '<p>' + esc(l) + '</p>';
}).join('');

// Полоска «📎 Ин 3:16 · Заметка» (сцена) — пустая строка, если вложений нет
export function attStrip(ev, songId, attr = 'data-sgatt', cls = 'sgatt') {
  const L = SA.attOf(ev, songId);
  if (!L.length) return '';
  return '<button type="button" class="' + cls + '" ' + attr + ' aria-label="' + esc(t('att.title') + ': ' + L.length) + '">' + CLIP + '<span>' + esc(SA.attLine(L, t('att.note'))) + '</span></button>';
}

// app; o: ev() → событие (живое), songId, title — название песни, save() → bool (сохранить событие), onChange() — после правки,
// church — можно прикреплять места Писания (церковный режим), add — 'bible' | 'note': сразу открыть выбор места / новую заметку
export function attSheet(app, o) {
  const { ev, songId, title = '', save = () => true, onChange = () => {}, church = false } = o;
  let dirty = false, focusId = '';
  const list = () => { const e = ev(); return e ? SA.attOf(e, songId) : []; };
  const commit = (what) => { if (save()) { dirty = false; if (what) log('setlist', 'вложения песни «' + songId + '»: ' + what); } onChange(); };
  const itemHTML = (a) => {
    const rm = '<button type="button" class="slattx" data-attrm="' + esc(a.id) + '" aria-label="' + esc(t('att.remove') + ': ' + SA.attLabel(a, t('att.note'))) + '">' + IC.x + '</button>';
    if (a.kind === 'bible') {
      return '<div class="slattc bib" data-att="' + esc(a.id) + '"><div class="slatth"><span class="slxic" aria-hidden="true">' + IC.bible + '</span><b>' + esc(a.ref) + '</b>' + rm + '</div>' +
        '<div class="slattp">' + versesHTML(a.text) + '</div></div>';
    }
    return '<div class="slattc note" data-att="' + esc(a.id) + '"><div class="slatth"><span class="slxic" aria-hidden="true">' + IC.note + '</span>' +
      '<input class="slfld" data-attt="' + esc(a.id) + '" maxlength="60" placeholder="' + esc(t('sl.noteTitlePh')) + '" aria-label="' + esc(t('sl.noteTitlePh')) + '" value="' + esc(a.title) + '">' + rm + '</div>' +
      '<textarea class="slfld" data-attx="' + esc(a.id) + '" rows="3" maxlength="4000" placeholder="' + esc(t('sl.noteTextPh')) + '" aria-label="' + esc(t('sl.noteText')) + '">' + esc(a.text) + '</textarea></div>';
  };
  const body = () => {
    const L = list(), full = L.length >= SA.ATT_MAX;
    return '<div class="slsh slatts"><div class="slshh"><b>' + esc(title || t('att.title')) + '</b><span>' + esc(t('att.title')) + (L.length ? ' · ' + L.length : '') + '</span></div>' +
      (L.length ? '<div class="slattl" data-attl>' + L.map(itemHTML).join('') + '</div>' : '<p class="slhint" data-attempty>' + esc(t('att.empty')) + '</p>') +
      '<div class="slacts2">' + (church ? '<button type="button" class="slb" data-attadd="bible"' + (full ? ' disabled' : '') + '>' + IC.bible + esc(t('att.addPassage')) + '</button>' : '') +
      '<button type="button" class="slb" data-attadd="note"' + (full ? ' disabled' : '') + '>' + IC.note + esc(t('att.addNote')) + '</button></div>' +
      '<button type="button" class="slb fill" data-close>' + esc(t('ui.done')) + '</button></div>';
  };
  const addNote = (sh) => {
    const e = ev(); if (!e) return;
    const id = SA.addAtt(e, songId, { kind: 'note', title: '', text: '' });
    if (!id) { toast(t('att.full')); return; }
    focusId = id; commit('заметка прикреплена'); sh.update();
    setTimeout(() => { const x = sh.el.querySelector('[data-attt="' + id + '"]'); if (x) { x.focus({ preventScroll: true }); x.scrollIntoView({ block: 'nearest' }); } }, 60);
  };
  const addPassage = (sh) => import('./setlists.js').then((m) => m.passageSheet(app, (item) => {
    const e = ev(); if (!e) return;
    const id = SA.addAtt(e, songId, item);
    if (!id) { toast(t('att.full')); return; }
    commit('место Писания прикреплено: ' + item.ref); sh.update(); toast(t('att.passAdded', { ref: item.ref }));
  })).catch((er) => { logErr('setlist', er); log('setlist', 'выбор места Писания не открылся: ' + (er && er.message || er), 'w'); });
  sheet(body, (el, sh) => {
    el.classList.add('slsheet', 'slattsheet');
    el.addEventListener('input', (e2) => {
      const tg = e2.target, ev0 = ev(); if (!ev0) return;
      if (tg.dataset.attt) { SA.updAtt(ev0, songId, tg.dataset.attt, { title: tg.value.trim() }); dirty = true; }
      else if (tg.dataset.attx) { SA.updAtt(ev0, songId, tg.dataset.attx, { text: tg.value }); dirty = true; }
    });
    el.addEventListener('change', (e2) => { if ((e2.target.dataset.attt || e2.target.dataset.attx) && dirty) commit('заметка изменена'); });
    el.addEventListener('click', (e2) => {
      const g = (s) => e2.target.closest(s);
      let b;
      if ((b = g('[data-attadd]'))) { if (b.dataset.attadd === 'bible') addPassage(sh); else addNote(sh); return; }
      if ((b = g('[data-attrm]'))) {
        const e = ev(); if (!e) return;
        if (dirty) commit('');
        const snap = SA.removeAtt(e, songId, b.dataset.attrm); if (!snap) return;
        const name = SA.attLabel(snap.item, t('att.note'));
        commit('откреплено «' + name + '»'); sh.update();
        toast(t('att.removed', { t: name }), { action: t('sl.undo'), onAction: () => { const e3 = ev(); if (e3 && SA.restoreAtt(e3, songId, snap)) { commit('возвращено «' + name + '»'); if (sh.el.isConnected) sh.update(); } } });
      }
    });
    if (o.add === 'note') addNote(sh); else if (o.add === 'bible' && church) addPassage(sh);
    else if (focusId) setTimeout(() => { const x = el.querySelector('[data-attt="' + focusId + '"]'); x && x.focus(); }, 60);
  }, { onClose: () => {
    // пустую заметку (ничего не написали) не оставляем
    try {
      const e = ev();
      if (e) SA.attOf(e, songId).filter((a) => a.kind === 'note' && !a.title && !a.text.trim()).forEach((a) => { SA.removeAtt(e, songId, a.id); dirty = true; });
      if (dirty) commit('');
    } catch (er) { logErr('setlist', er); }
  } });
}
