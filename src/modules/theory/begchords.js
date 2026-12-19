// «Библиотека аккордов» для новичка (слово автора 19.12.2026): без ступеней, гамм и грифа целиком — карточки открытых аккордов,
// по касанию одна понятная схема: какой палец куда, какие струны не играть, кнопка «Послушать». Профессионалу — прежние «Аккорды».
// Только данные и разметка; звук и шторка — у модуля (index.js). Нумерация пальцев — стандартная (1 — указательный … 4 — мизинец).
import { shapeFor, labelOf } from '../../music/chordtrain.js';
import { notesOf } from '../../music/guitarchords.js';
import { chordSVG } from '../../ui/chorddia.js';

// Пальцы по струнам: от 6-й (низкая ми) к 1-й; 0 — струна не прижата. Схема ладов — shapeFor (music/guitarchords.js)
export const FINGERS = {
  Em: [0, 2, 3, 0, 0, 0], Am: [0, 0, 2, 3, 1, 0], E: [0, 2, 3, 1, 0, 0], A: [0, 0, 1, 2, 3, 0], D: [0, 0, 0, 1, 3, 2],
  C: [0, 3, 2, 0, 1, 0], G: [2, 1, 0, 0, 0, 3], Dm: [0, 0, 0, 2, 3, 1], D7: [0, 0, 0, 2, 1, 3], A7: [0, 0, 1, 0, 2, 0],
  E7: [0, 2, 0, 1, 0, 0], G7: [3, 2, 0, 0, 0, 1], C7: [0, 3, 2, 4, 1, 0], 'F-mini': [0, 0, 3, 2, 1, 1], F: [1, 3, 4, 2, 1, 1], Bm: [0, 1, 3, 4, 2, 1],
};
// Порядок и группы: сначала то, с чего начинают; сложное — в конце
export const GROUPS = [
  { id: 'first', chords: ['Em', 'Am', 'E', 'A', 'D', 'C', 'G', 'Dm'] },
  { id: 'next', chords: ['D7', 'A7', 'E7', 'G7', 'C7'] },
  { id: 'barre', chords: ['F-mini', 'F', 'Bm'] },
];
export const ALL = GROUPS.flatMap((g) => g.chords);
export const idOf = (name) => String(name).replace(/[^A-Za-z0-9]/g, '_'); // для ключей перевода

// Строки «пальцы»: [{ finger, string (1 — тонкая … 6 — низкая), fret }] по возрастанию пальца; баррэ — одна строка с barre: true
export function fingerRows(name) {
  const frets = shapeFor(name), fg = FINGERS[name];
  if (!frets || !fg) return [];
  const rows = [];
  frets.forEach((f, i) => { if (f > 0 && fg[i]) rows.push({ finger: fg[i], string: 6 - i, fret: f }); });
  const out = [];
  [...new Set(rows.map((r) => r.finger))].sort((a, b) => a - b).forEach((n) => {
    const same = rows.filter((r) => r.finger === n);
    if (same.length > 1) out.push({ finger: n, barre: true, fret: same[0].fret, from: Math.max(...same.map((r) => r.string)), to: Math.min(...same.map((r) => r.string)) });
    else out.push({ finger: n, string: same[0].string, fret: same[0].fret });
  });
  return out;
}
export const mutedStrings = (name) => { const f = shapeFor(name) || []; return f.map((x, i) => (x == null ? 6 - i : 0)).filter(Boolean); };
export const openStrings = (name) => { const f = shapeFor(name) || []; return f.map((x, i) => (x === 0 ? 6 - i : 0)).filter(Boolean); };
export const midisOf = (name) => { const f = shapeFor(name); return f ? notesOf(f).filter((m) => m != null) : []; };

export const diagram = (name, strings = false) => { const f = shapeFor(name); return f ? chordSVG(f, { fingers: FINGERS[name] || null, strings }) : ''; };

// Список карточек: ctx — модуль (t, ui)
export function libraryHTML(ctx) {
  const { t, ui } = ctx;
  return '<div class="bclib">' + GROUPS.map((g) => '<div class="bchd">' + ui.esc(t('bc.g.' + g.id)) + '</div><div class="bcgrid">' +
    g.chords.map((c) => '<button type="button" class="bccard" data-x="bcopen" data-v="' + ui.esc(c) + '" aria-label="' + ui.esc(t('bc.w.' + idOf(c))) + '">' +
      '<b class="bcname">' + ui.esc(labelOf(c)) + (c === 'F-mini' ? '<i>' + ui.esc(t('bc.mini')) + '</i>' : '') + '</b>' + diagram(c) + '</button>').join('') + '</div>').join('') +
    '<p class="bcnote">' + ui.esc(t('bc.hint')) + '</p></div>';
}

// Подробности одного аккорда (тело шторки)
export function detailHTML(ctx, name) {
  const { t, ui } = ctx, rows = fingerRows(name), mute = mutedStrings(name), open = openStrings(name);
  const line = (r) => '<li><b class="bcf">' + r.finger + '</b><span>' + ui.esc(r.barre ? t('bc.fbarre', { f: r.fret, a: r.from, b: r.to }) : t('bc.fin', { s: r.string, f: r.fret })) + '</span></li>';
  return ui.snav(labelOf(name)) + '<div class="bcdet"><div class="bcword">' + ui.esc(t('bc.w.' + idOf(name))) + '</div><div class="bcbig">' + diagram(name, true) + '</div>' +
    '<div class="bchd">' + ui.esc(t('bc.fingers')) + '</div><ul class="bcfl">' + rows.map(line).join('') + '</ul>' +
    (open.length ? '<p class="bcnote"><b>○</b> ' + ui.esc(t('bc.open', { s: open.join(', ') })) + '</p>' : '') +
    (mute.length ? '<p class="bcnote"><b>×</b> ' + ui.esc(t('bc.mute', { s: mute.join(', ') })) + '</p>' : '') +
    '<button type="button" class="btn fill block" data-bcplay="' + ui.esc(name) + '">' + ui.esc(t('bc.play')) + '</button>' +
    '<button type="button" class="btn block" data-bctrain>' + ui.esc(t('bc.train')) + '</button><p class="bcnote">' + ui.esc(t('bc.fhint')) + '</p></div>';
}
