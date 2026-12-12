// Витрина: данные инструментов для демонстрации (чистые функции без DOM — их проверяют тесты). Повторяемый случайный ряд:
// одна и та же «история» при каждой загрузке. Формат — тот, что пишут сами инструменты (см. модули и docs/tech/data.md).
import { DRILL_IDS, EIV, ECH, EDG, normalizeEarData } from '../../music/ear.js';
import { SCALES } from '../../music/theory.js';
import { lessonsOf, normalizeProg, recordLesson } from '../../music/course.js';
import { EAR_COURSE } from '../../modules/ear/course.js';
import { BEAT_COURSE } from '../../modules/beat/course.js';
import { CHORD_COURSE } from '../../music/chordtrain.js';
import { SCALE_COURSE } from '../../music/scaletrain.js';
import { CELLS, DRILLS as RHYTHM_DRILLS, normalizeData as normalizeBeat } from '../../music/rhythm.js';
import { addToDay, dayOf } from '../../music/vocalprog.js';
import { encodeRef } from '../../music/notebook.js';

const DAY = 86400000;
export const rng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// «Прогресс уроков»: первые share уроков курса сданы на разные оценки в разные дни
function courseDemo(course, now, r, share) {
  const p = normalizeProg({}), L = lessonsOf(course), n = Math.round(L.length * share);
  L.slice(0, n).forEach((l, i) => { const k = n - i; recordLesson(p, l.id, clamp(0.78 + r() * 0.22, 0, 1), now - k * 1.7 * DAY); if (r() < 0.4) recordLesson(p, l.id, clamp(0.85 + r() * 0.15, 0, 1), now - k * 1.2 * DAY); });
  return p;
}

// Аккорды и гаммы (10.12.2026): пройденная часть пути — открытые аккорды и начало хроматики
export const chordsDemo = (now = Date.now(), seed = 91) => ({ view: 'course', course: { ...courseDemo(CHORD_COURSE, now, rng(seed), 0.35), pl: now } });
export const scalesDemo = (now = Date.now(), seed = 92) => ({ view: 'course', course: { ...courseDemo(SCALE_COURSE, now, rng(seed), 0.3), pl: now } });

// Слух: статистика по вариантам (интервалы, аккорды, лады, ступени, ноты…), по дням за 80 дней, пройденная часть курса
export function earDemo(now = Date.now(), seed = 41) {
  const r = rng(seed), E = normalizeEarData({});
  for (let k = 0; k < 80; k++) {
    if (r() > 0.55) continue;
    const t = 12 + Math.floor(r() * 42), acc = clamp(0.6 + 0.27 * (1 - k / 80) + (r() - 0.5) * 0.12, 0.3, 0.97), d = dayOf(now - k * DAY);
    E.days[d] = { t, c: Math.round(t * acc) };
  }
  const fill = (sec, keys, hard = () => 0.5) => keys.forEach((key, i) => { const t = 14 + Math.floor(r() * 80), acc = clamp(0.95 - hard(key, i) * 0.45 + (r() - 0.5) * 0.1, 0.25, 0.98); E.stats[sec][String(key)] = { t, c: Math.round(t * acc) }; });
  fill('iv', EIV, (n) => (n === 6 || n === 10 || n === 11 ? 0.9 : n >= 8 ? 0.55 : 0.2));
  fill('ch', ECH.map((c) => c[0]), (id, i) => i / ECH.length);
  fill('sc', Object.keys(SCALES), (id, i) => i / 12);
  fill('dg', EDG.map((d) => d[0]), (id, i) => i / 14);
  fill('nt', Array.from({ length: 12 }, (_, i) => i), (id, i) => i / 14);
  ['dc', 'pt'].forEach((sec) => { if (!E.stats[sec]) E.stats[sec] = {}; E.stats[sec]['0'] = { t: 30, c: 24 }; E.stats[sec]['1'] = { t: 22, c: 15 }; });
  E.course = courseDemo(EAR_COURSE, now, r, 0.55);
  return E;
}

// Ритм: дни, ячейки, упражнения, смещение по долям (чуть опаздывает на сильной), пройденная часть курса
export function beatDemo(now = Date.now(), seed = 77) {
  const r = rng(seed), d = normalizeBeat({});
  for (let k = 0; k < 80; k++) {
    if (r() > 0.5) continue;
    const n = 2 + Math.floor(r() * 6), p = Math.round(n * clamp(0.5 + 0.3 * (1 - k / 80) + (r() - 0.5) * 0.2, 0.2, 1)), h = n * 8;
    d.days[dayOf(now - k * DAY)] = { n, p, s: Math.round(p * 82 + r() * 40), e: Math.round(h * (30 - 12 * (1 - k / 80) + r() * 6)), h };
  }
  Object.keys(CELLS).forEach((id, i, all) => { const t = 10 + Math.floor(r() * 60), acc = clamp(0.93 - 0.5 * (i / all.length) + (r() - 0.5) * 0.1, 0.2, 0.98); d.cells[id] = { t, c: Math.round(t * acc) }; });
  RHYTHM_DRILLS.forEach((id) => { const t = 12 + Math.floor(r() * 40); d.drills[id] = { t, c: Math.round(t * (0.55 + r() * 0.35)) }; });
  for (let i = 0; i < 4; i++) { const n = 40 + Math.floor(r() * 60); d.beat[i] = { n, s: Math.round(n * (i === 0 ? 6 : 14 + r() * 10) * (r() < 0.8 ? 1 : -1)) }; }
  d.course = courseDemo(BEAT_COURSE, now, r, 0.45);
  return d;
}

// Вокал: тип голоса, диапазон (рабочий и физический, растёт), история проверок и дневник пения за 80 дней
export function vocalDemo(now = Date.now(), seed = 13) {
  const r = rng(seed), d = { type: 'alto', range: { lo: 55, hi: 72, plo: 52, phi: 76, at: now - 6 * DAY }, hist: [], log: [] };
  d.hist.push({ lo: 57, hi: 69, plo: 54, phi: 72, at: now - 70 * DAY }, { lo: 56, hi: 71, plo: 53, phi: 74, at: now - 35 * DAY });
  for (let k = 80; k >= 0; k--) {
    if (r() > 0.5) continue;
    const prog = 1 - k / 80, sec = 300 + Math.floor(r() * 900), n = Math.round(sec * 4), ok = Math.round(n * clamp(0.5 + 0.3 * prog + (r() - 0.5) * 0.1, 0.2, 0.95));
    addToDay(d, { sec, n, ok, near: Math.round(n * 0.2), cs: Math.round((r() - 0.5) * 300), cn: Math.round(n * 0.3), hi: 69 + Math.round(prog * 3), lo: 55, up: r() < 0.3 ? 74 : 0, take: { k: r() < 0.7 ? 'ex' : 'im', id: 'hum', s: clamp(0.5 + 0.35 * prog, 0, 0.95) } }, now - k * DAY);
  }
  return d;
}

// Блокнот (12.12.2026): три страницы — репетиция с задачами и ссылками на песни, заготовка занятия, строка аккордов с датой.
// Текст — на языке витрины (как у шаблонов блокнота); ссылки — на первые песни библиотеки, если они есть
const NB = {
  ru: { reh: 'Репетиция в четверг', warm: 'Разогрев', warmT: 'Гаммы под метроном, 10 минут', songs: 'Песни', review: 'Разбор', rev1: 'Куплет — вступление не вместе', task1: 'Заменить струну на второй гитаре', task2: 'Выучить мост', task3: 'Распечатать ноты', next: 'Следующая репетиция — завтра в 18:00',
    prac: 'План занятия', goal: 'Цель', goalT: 'Чисто сыграть переход в припев', mat: 'Материал', mat1: 'Аккорды: ', res: 'Итог', ch: 'Идеи для вступления', chT: 'Хорошо ложится на куплет:', chL: 'Am F C G', chL2: 'Dm7 G7 Cmaj7', chN: 'Записать демо — 15.12',
    grp: 'Наша группа', grpC: 'Главное на этот месяц: чистый вход в припев и ровный темп', grpT: 'Репетиции и планы — в подстраницах: ', grpH: 'Репертуар', th: ['Песня', 'Тональность', 'Темп'], tg: 'Что взять на сцену', tg1: 'Кабель и запасные струны', tg2: 'Распечатанный сет-лист', link: 'Ссылка для нот: ', sub: 'Подстраницы' },
  en: { reh: 'Thursday rehearsal', warm: 'Warm-up', warmT: 'Scales with the metronome, 10 minutes', songs: 'Songs', review: 'Review', rev1: 'Verse — the intro was not together', task1: 'Change a string on the second guitar', task2: 'Learn the bridge', task3: 'Print the charts', next: 'Next rehearsal — tomorrow at 18:00',
    prac: 'Practice plan', goal: 'Goal', goalT: 'Play the change into the chorus cleanly', mat: 'Material', mat1: 'Chords: ', res: 'Result', ch: 'Intro ideas', chT: 'Fits the verse well:', chL: 'Am F C G', chL2: 'Dm7 G7 Cmaj7', chN: 'Record a demo — 15.12',
    grp: 'Our band', grpC: 'Focus this month: a clean entry into the chorus and a steady tempo', grpT: 'Rehearsals and plans live in subpages: ', grpH: 'Repertoire', th: ['Song', 'Key', 'Tempo'], tg: 'What to bring on stage', tg1: 'Cable and spare strings', tg2: 'Printed set list', link: 'Sheet music link: ', sub: 'Subpages' },
  uz: { reh: 'Payshanba mashqi', warm: 'Isinish', warmT: 'Metronom bilan gammalar, 10 daqiqa', songs: 'Qo‘shiqlar', review: 'Tahlil', rev1: 'Kuplet — kirish birga emas edi', task1: 'Ikkinchi gitarada torni almashtirish', task2: 'Ko‘prikni o‘rganish', task3: 'Notalarni chop etish', next: 'Keyingi mashq — ertaga soat 18:00 da',
    prac: 'Mashg‘ulot rejasi', goal: 'Maqsad', goalT: 'Xorga o‘tishni toza chalish', mat: 'Material', mat1: 'Akkordlar: ', res: 'Natija', ch: 'Kirish uchun g‘oyalar', chT: 'Kuplet bilan yaxshi mos keladi:', chL: 'Am F C G', chL2: 'Dm7 G7 Cmaj7', chN: 'Demo yozish — 15.12',
    grp: 'Bizning guruh', grpC: 'Bu oyning maqsadi: xorga toza kirish va barqaror temp', grpT: 'Mashqlar va rejalar — ichki sahifalarda: ', grpH: 'Repertuar', th: ['Qo‘shiq', 'Tonallik', 'Temp'], tg: 'Sahnaga nima olish kerak', tg1: 'Kabel va ehtiyot torlar', tg2: 'Chop etilgan qoʻshiqlar roʻyxati', link: 'Notalar havolasi: ', sub: 'Ichki sahifalar' },
};
export function notebookDemo(now = Date.now(), lang = 'ru', songs = []) {
  const L = NB[lang] || NB.en, ref = (i) => (songs[i] ? encodeRef('s', songs[i].id, songs[i].title) : ''), b = (id, t, text, extra = {}) => ({ id, t, text, ...(t === 'todo' ? { done: !!extra.done } : {}), ...extra });
  const pg = (id, title, blocks, ago, extra = {}) => ({ id, title, blocks: blocks.filter((x) => !(x.t === 'li' && !x.text) && !(x.t === 'link' && !x.text)), createdAt: now - ago * DAY - 3600000, updatedAt: now - ago * DAY, ...extra });
  const row = (i, key, bpm) => (songs[i] ? [songs[i].title, key, String(bpm)] : ['—', key, String(bpm)]);
  return { pages: [
    pg('nd0', L.grp, [b('g1', 'callout', L.grpC), b('g2', 'p', L.grpT + encodeRef('p', 'nd1', L.reh) + ', ' + encodeRef('p', 'nd2', L.prac)), b('g3', 'h', L.grpH, { lv: 2 }),
      b('g4', 'table', '', { rows: [L.th, row(0, 'Am', 92), row(1, 'G', 76)] }), b('g5', 'toggle', L.tg, { open: true }), b('g6', 'todo', L.tg1, { d: 1 }), b('g7', 'todo', L.tg2, { d: 1, done: true }),
      b('g8', 'link', songs[1] ? ref(1) : ''), b('g9', 'p', '**' + L.sub + '**'), b('g10', 'sub', '')], 0.1, { icon: '🎸', pinned: true }),
    pg('nd1', L.reh, [b('a1', 'h', L.warm), b('a2', 'p', L.warmT), b('a3', 'h', L.songs), b('a4', 'li', ref(0)), b('a5', 'li', ref(1)), b('a6', 'h', L.review), b('a7', 'p', L.rev1),
      b('a8', 'todo', L.task1, { done: true }), b('a9', 'todo', L.task2), b('a10', 'todo', L.task3), b('a11', 'p', L.next)], 0.2, { parent: 'nd0', icon: '🥁' }),
    pg('nd2', L.prac, [b('c1', 'h', L.goal), b('c2', 'p', L.goalT), b('c3', 'h', L.mat), b('c4', 'li', L.mat1 + 'Am F C G'), b('c5', 'li', ref(0)), b('c6', 'h', L.res), b('c7', 'todo', '')], 2, { parent: 'nd0' }),
    pg('nd3', L.ch, [b('d1', 'p', L.chT), b('d2', 'chords', L.chL + '\n' + L.chL2), b('d3', 'p', L.link + '[docs](https://github.com/veracerkof-debug/melete-app)'), b('d4', 'todo', L.chN)], 5, { parent: 'nd2' }),
  ] };
}
