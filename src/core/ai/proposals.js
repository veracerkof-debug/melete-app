// Предложения модели: блоки ```melete-json (песни, формат docs/ai-format.md) и ```melete-ops (правки полей песен).
// Модель ничего не применяет сама: человек нажимает «Применить» (или включил автоматический режим), перед применением —
// копия данных, после — «Отменить» в ленте чата. Только песни и только безопасные поля; удалений нет. Без DOM.
import { log } from '../log.js';
import { unpack, planImport, applyImport, normKey } from '../share.js';
import { deleteSong } from '../library.js';
import { canWrite } from './config.js';
import { cleanEventOp, applyEventOps, undoEventOps, describeEvents, EVENT_MAX } from './eventops.js';
import { cleanShowOp, applyShowOps, undoShowOps, describeShow, SHOW_MAX } from './showops.js';
import { applyItems, markEdited, norm } from '../../music/chordedit.js';
import { barStarts, barSpan, barItems } from '../../music/anaai.js';
import { cleanPlanOp, describePlan, applyPlanOps, undoPlanOps, PLAN_MAX } from './planops.js';
import { cleanQueries, describeQueries } from './queries.js';
import { cleanTrashOp, applyTrashOps, undoTrashOps, describeTrash, TRASH_MAX } from './trashops.js';
import { cleanSceneOp, applySceneOps, undoSceneOps, describeScenes, SCENE_MAX } from './sceneops.js';
import { cleanNoteOp, applyNoteOps, undoNoteOps, describeNotes, NOTE_MAX } from './noteops.js';
import { cleanSettingsOp, applySettingsOps, undoSettingsOps, describeSettings, SETTINGS_MAX } from './settingsops.js';
import { cleanStudioOps, applyStudioOps, undoStudioOps, describeStudioOps } from '../../music/studioai.js';

export const REC_MAX = { ops: 20, chords: 2000, marks: 100 }, MARK_NAME = 40;
export const OPS_MAX = 100, FIELDS = ['title', 'artist', 'genre', 'key', 'targetBpm', 'notes', 'capo'];
// Вид предложения → область доступа (config.js LEVELS): без «записи» в ней карточка блокируется
export const KIND_CAT = { songs: 'songs', ops: 'songs', rec: 'media', show: 'show', studio: 'studio', plan: 'plan', event: 'sets', scene: 'scenes', settings: 'settings', note: 'notes', trash: 'media' };
// конец блока — ``` в начале или в конце строки: внутри JSON-строки тоже бывают ``` (аккорды в Markdown блокнота)
const BLOCK = /```(melete-json|melete-ops|melete-rec|melete-show|melete-studio|melete-plan|melete-event|melete-scene|melete-trash|melete-settings|melete-note|melete-query)[ \t]*\r?\n([\s\S]*?)(?:\n[ \t]*```|```[ \t]*(?=\r?\n|$))/g;

// Значение поля → допустимое или undefined (не применять)
export function cleanField(k, v) {
  if (k === 'title') { const s = String(v == null ? '' : v).trim().slice(0, 120); return s || undefined; }
  if (k === 'artist') return String(v == null ? '' : v).trim().slice(0, 120);
  if (k === 'genre') return String(v == null ? '' : v).trim().slice(0, 40);
  if (k === 'notes') return String(v == null ? '' : v).slice(0, 20000);
  if (k === 'key') return normKey(v) || undefined;
  if (k === 'targetBpm') { const n = Math.round(+v); return n >= 20 && n <= 400 ? n : undefined; }
  if (k === 'capo') { const n = Math.round(+v); return n >= 0 && n <= 12 ? n : undefined; }
  return undefined;
}
// Правки записи от модели: { op: 'chords' | 'marks', ref: id записи, items: […] } → очищенная правка или null
const num = (v, lo, hi) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? +v : NaN; return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
export function cleanRecOp(o) {
  if (!o || typeof o.ref !== 'string' || !o.ref) return null;
  const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
  // правки записи по тактам и пометки «от ИИ» («Улучшить разбор», слово автора 26.11.2026)
  if (o.op === 'meta') {
    const f = { op: 'meta', ref: o.ref };
    for (const k of ['title', 'artist', 'genre']) if (o[k] != null && str(o[k], 80)) f[k] = str(o[k], 80);
    if (Array.isArray(o.instruments)) { const ins = o.instruments.map((x) => str(x, 24)).filter(Boolean).slice(0, 12); if (ins.length) f.instruments = ins; }
    if (o.note != null && str(o.note, 200)) f.note = str(o.note, 200);
    return f.title || f.artist || f.genre || f.instruments ? f : null;
  }
  if (o.op === 'check') {
    const f = { op: 'check', ref: o.ref };
    if (['ok', 'double', 'half', 'unsure'].includes(o.tempo)) f.tempo = o.tempo;
    if (typeof o.key === 'string' && /^[A-Ga-g][#♯b♭]?m?$/.test(o.key.trim())) f.key = o.key.trim();
    const c = num(o.confidence, 0, 1); if (c != null) f.confidence = Math.round(c * 100) / 100;
    if (o.note != null && str(o.note, 200)) f.note = str(o.note, 200);
    return f.tempo || f.key || f.note ? f : null;
  }
  if (!Array.isArray(o.items)) return null;
  if (o.op === 'barchords') {
    const items = o.items.slice(0, 400).map((x) => { const bar = x && num(x.bar, 1, 1000), c = x && typeof x.c === 'string' ? x.c.trim().slice(0, 24) : null; return bar == null || !c ? null : { bar: Math.floor(bar), c }; }).filter(Boolean);
    return items.length ? { op: 'barchords', ref: o.ref, items } : null;
  }
  if (o.op === 'parts') {
    const items = o.items.slice(0, REC_MAX.marks).map((x) => { const bar = x && num(x.bar, 1, 1000), name = x ? str(x.name, MARK_NAME) : ''; return bar == null || !name ? null : { bar: Math.floor(bar), name }; }).filter(Boolean);
    return items.length ? { op: 'parts', ref: o.ref, items } : null;
  }
  if (o.op === 'chords') {
    const items = o.items.slice(0, REC_MAX.chords).map((x) => { const t = x && num(x.t, 0, 86400), c = x && typeof x.c === 'string' ? x.c.trim().slice(0, 24) : null; if (t == null || c == null) return null; const d = x.d == null ? null : num(x.d, 0.05, 3600); return d == null && x.d != null ? null : { t, ...(d == null ? {} : { d }), c }; }).filter(Boolean);
    return items.length ? { op: 'chords', ref: o.ref, items } : null;
  }
  if (o.op === 'marks') {
    const items = o.items.slice(0, REC_MAX.marks).map((x) => { const t = x && num(x.t, 0, 86400), name = x && typeof x.name === 'string' ? x.name.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, MARK_NAME) : null; return t == null || !name ? null : { t, name }; }).filter(Boolean);
    return items.length ? { op: 'marks', ref: o.ref, items } : null;
  }
  return null;
}
// Части песни → метки записи: время притягивается к ближайшей сильной доле (не дальше 0,8 с); рядом (в 0,5 с) уже есть метка — получает имя
export function mergeMarks(marks, items, downs = [], dur = 0) {
  const list = (marks || []).map((m) => ({ ...m }));
  for (const it of items) {
    let t = it.t;
    if (downs.length) { const c = downs.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a)); if (Math.abs(c - t) <= 0.8) t = c; }
    if (dur && t > dur) continue;
    t = Math.round(t * 10) / 10;
    const k = list.findIndex((m) => Math.abs(m.t - t) < 0.5);
    if (k >= 0) list[k].name = it.name; else if (list.length < 200) list.push({ t, name: it.name });
  }
  return list.sort((a, b) => a.t - b.t);
}
let seq = 0;
const pid = () => 'p' + Date.now().toString(36) + (seq++).toString(36);

// Найти предложения в ответе → { text (без блоков), proposals: [{ id, kind: 'songs'|'ops', status, manifest|ops, blocked? }] }
export function extract(reply, cfg) {
  const proposals = [];
  const text = String(reply || '').replace(BLOCK, (all, kind, body) => {
    const k0 = kind === 'melete-json' ? 'songs' : kind === 'melete-rec' ? 'rec' : kind === 'melete-show' ? 'show' : kind === 'melete-studio' ? 'studio' : kind === 'melete-plan' ? 'plan' : kind === 'melete-event' ? 'event' : kind === 'melete-scene' ? 'scene' : kind === 'melete-trash' ? 'trash' : kind === 'melete-settings' ? 'settings' : kind === 'melete-note' ? 'note' : kind === 'melete-query' ? 'query' : 'ops';
    const mk = (extra) => proposals.push({ id: pid(), kind: k0, status: k0 === 'query' ? 'pending' : canWrite(cfg, KIND_CAT[k0] || 'songs') ? 'pending' : 'blocked', ...extra });
    try {
      const j = JSON.parse(body);
      if (kind === 'melete-query') {
        const queries = cleanQueries(j);
        if (queries.length) mk({ queries }); else proposals.push({ id: pid(), kind: 'query', status: 'invalid' });
      } else
      if (kind === 'melete-studio') {
        const r = cleanStudioOps(j);
        if (r.ops.length) mk({ ops: r.ops, errors: r.errors }); else proposals.push({ id: pid(), kind: 'studio', status: 'invalid', errors: r.errors });
      } else
      if (kind === 'melete-plan') {
        const ops = (Array.isArray(j) ? j : []).slice(0, PLAN_MAX.ops).map(cleanPlanOp).filter(Boolean);
        if (ops.length) mk({ ops }); else proposals.push({ id: pid(), kind: 'plan', status: 'invalid' });
      } else
      if (kind === 'melete-event') {
        const ops = (Array.isArray(j) ? j : []).slice(0, EVENT_MAX.ops).map(cleanEventOp).filter(Boolean);
        if (ops.length) mk({ ops }); else proposals.push({ id: pid(), kind: 'event', status: 'invalid' });
      } else
      if (kind === 'melete-trash') {
        const ops = (Array.isArray(j) ? j : []).slice(0, TRASH_MAX.ops).map(cleanTrashOp).filter(Boolean);
        if (ops.length) mk({ ops }); else proposals.push({ id: pid(), kind: 'trash', status: 'invalid' });
      } else
      if (kind === 'melete-scene') {
        const ops = (Array.isArray(j) ? j : []).slice(0, SCENE_MAX.ops).map(cleanSceneOp).filter(Boolean);
        if (ops.length) mk({ ops }); else proposals.push({ id: pid(), kind: 'scene', status: 'invalid' });
      } else
      if (kind === 'melete-settings') {
        const ops = (Array.isArray(j) ? j : []).slice(0, SETTINGS_MAX.ops).map(cleanSettingsOp).filter(Boolean);
        if (ops.length) mk({ ops }); else proposals.push({ id: pid(), kind: 'settings', status: 'invalid' });
      } else
      if (kind === 'melete-note') {
        const ops = (Array.isArray(j) ? j : []).slice(0, NOTE_MAX.ops).map(cleanNoteOp).filter(Boolean);
        if (ops.length) mk({ ops }); else proposals.push({ id: pid(), kind: 'note', status: 'invalid' });
      } else
      if (kind === 'melete-show') {
        const ops = (Array.isArray(j) ? j : []).slice(0, SHOW_MAX.ops).map(cleanShowOp).filter(Boolean);
        if (ops.length) mk({ ops }); else proposals.push({ id: pid(), kind: 'show', status: 'invalid' });
      } else
      if (kind === 'melete-rec') {
        const ops = (Array.isArray(j) ? j : []).slice(0, REC_MAX.ops).map(cleanRecOp).filter(Boolean);
        if (ops.length) mk({ ops }); else proposals.push({ id: pid(), kind: 'rec', status: 'invalid' });
      } else
      if (kind === 'melete-json') { const u = unpack(new TextEncoder().encode(JSON.stringify(j))); mk({ manifest: u.manifest }); }
      else {
        const ops = (Array.isArray(j) ? j : []).slice(0, OPS_MAX).map((o) => {
          if (!o || o.op !== 'set' || typeof o.ref !== 'string' || !o.fields || typeof o.fields !== 'object') return null;
          const fields = {}; for (const k of FIELDS) if (k in o.fields) { const v = cleanField(k, o.fields[k]); if (v !== undefined) fields[k] = v; }
          return Object.keys(fields).length ? { op: 'set', ref: o.ref, fields } : null;
        }).filter(Boolean);
        if (ops.length) mk({ ops });
      }
    } catch { proposals.push({ id: pid(), kind: k0, status: 'invalid' }); }
    return '';
  }).replace(/\n{3,}/g, '\n\n').trim();
  return { text, proposals };
}

const FIELD_NAME = { title: 'название', artist: 'исполнитель', genre: 'жанр', key: 'тональность', targetBpm: 'темп', notes: 'текст', capo: 'каподастр' };
// Строки для карточки: что именно изменится
export function describe(p, songs, recs = [], show = null, st = null, dev = null) {
  if (p.kind === 'query') return describeQueries(p.queries);
  if (p.kind === 'studio') return describeStudioOps(p.ops || []).concat((p.ops || []).flatMap((o) => (o.warns || []).map((x) => '⚠ ' + x)), p.errors || []);
  if (p.kind === 'plan') return describePlan(p.ops || [], st || {});
  if (p.kind === 'event') return describeEvents(p.ops || [], { songs });
  if (p.kind === 'show') return describeShow(p.ops || [], show);
  if (p.kind === 'scene') return describeScenes(p.ops || [], dev || {});
  if (p.kind === 'trash') return describeTrash(p.ops || [], { list: () => recs });
  if (p.kind === 'note') return describeNotes(p.ops || [], st || {});
  if (p.kind === 'settings') return describeSettings(p.ops || []);
  if (p.kind === 'songs' && p.manifest) { const plan = planImport(songs, p.manifest); return plan.map((x) => (x.match ? '↻ ' : '+ ') + x.x.title + (x.x.artist ? ' — ' + x.x.artist : '') + (x.x.key ? ' (' + x.x.key + ')' : '')); }
  if (p.kind === 'ops') return (p.ops || []).map((o) => { const s = songs.find((q) => q.id === o.ref && !q.deleted); return (s ? s.title : '? ' + o.ref) + ': ' + Object.entries(o.fields).map(([k, v]) => (FIELD_NAME[k] || k) + ' → ' + (k === 'notes' ? '…' : v)).join(', '); });
  if (p.kind === 'rec') {
    return (p.ops || []).map((o) => { const r = recs.find((q) => q.id === o.ref), nm = r ? r.name : '? ' + o.ref;
      if (o.op === 'barchords') return nm + ': аккорды по тактам — ' + o.items.length + ': ' + o.items.slice(0, 4).map((x) => x.bar + ' ' + x.c).join(', ') + (o.items.length > 4 ? '…' : '') + ' · от ИИ';
      if (o.op === 'parts') return nm + ': части по тактам — ' + o.items.map((x) => x.bar + ' ' + x.name).join(', ') + ' · от ИИ';
      if (o.op === 'meta') return nm + ': гипотеза ИИ — ' + [o.title, o.artist, o.genre, o.instruments ? 'состав: ' + o.instruments.join(', ') : '', o.note ? '(' + o.note + ')' : ''].filter(Boolean).join(' · ');
      if (o.op === 'check') return nm + ': проверка ИИ — ' + [o.tempo ? 'темп: ' + ({ ok: 'верный', double: 'вдвое быстрее', half: 'вдвое медленнее', unsure: 'неясно' }[o.tempo]) : '', o.key ? 'тональность ' + o.key : '', o.confidence != null ? 'уверенность ' + Math.round(o.confidence * 100) + ' %' : '', o.note || ''].filter(Boolean).join(' · ');
      return nm + ': ' + (o.op === 'chords' ? 'аккорды — ' + o.items.length + ': ' + o.items.slice(0, 4).map((x) => Math.floor(x.t / 60) + ':' + String(Math.round(x.t % 60)).padStart(2, '0') + ' ' + x.c).join(', ') + (o.items.length > 4 ? '…' : '')
        : 'части — ' + o.items.map((x) => x.name + ' ' + Math.floor(x.t / 60) + ':' + String(Math.round(x.t % 60)).padStart(2, '0')).join(', ')); });
  }
  return [];
}

const save = (store) => (store.save ? store.save() : store.settingsChanged && store.settingsChanged());
// Применить: копия данных → изменения → запись для «Отменить». → { ok, undo } | { ok:false, why }
export async function apply(app, p) {
  const store = app.store, st = store.state, now = store.now ? store.now() : Date.now();
  if (p.status !== 'pending') return { ok: false, why: 'status' };
  try { if (app.snapshots && app.snapshots.take) await app.snapshots.take('ai'); } catch { /* копия — страховка, не условие */ }
  if (p.kind === 'songs') {
    const before = new Set(st.songs.map((s) => s.id)), plan = planImport(st.songs, p.manifest), prev = plan.filter((x) => x.match).map((x) => ({ id: x.match.id, copy: { ...x.match } }));
    await applyImport({ store, files: null, unpacked: { manifest: p.manifest, data: () => null }, plan, set: false, quotes: false, profile: false });
    const added = st.songs.filter((s) => !before.has(s.id)).map((s) => s.id);
    save(store);
    return { ok: true, undo: { kind: 'songs', added, prev }, n: added.length + prev.length };
  }
  if (p.kind === 'ops') {
    const prev = [];
    for (const o of p.ops) {
      const s = st.songs.find((q) => q.id === o.ref && !q.deleted); if (!s) continue;
      const old = {}; for (const k of Object.keys(o.fields)) old[k] = s[k] === undefined ? null : s[k];
      Object.assign(s, o.fields, { updatedAt: now }); prev.push({ id: s.id, old });
    }
    if (!prev.length) return { ok: false, why: 'none' };
    save(store);
    return { ok: true, undo: { kind: 'ops', prev }, n: prev.length };
  }
  if (p.kind === 'studio') { // студия правит проект сама (её стопка отмены, перерисовка, звук): app.studioAI регистрирует открытая студия
    const h = app.studioAI; if (!h) return { ok: false, why: 'none' };
    const r = h.apply(p.ops || []); if (!r || !r.n) return { ok: false, why: 'none' };
    return { ok: true, undo: { kind: 'studio', pid: r.pid, undo: r.undo }, n: r.n };
  }
  if (p.kind === 'event') {
    const r = applyEventOps(store, p.ops || [], now); if (!r.n) return { ok: false, why: 'none' };
    return { ok: true, undo: { kind: 'event', prev: r.prev }, n: r.n };
  }
  if (p.kind === 'plan') {
    const r = applyPlanOps(st.settings, p.ops || [], st.songs || []); if (!r.n) return { ok: false, why: 'none' };
    store.settingsChanged(); // расписание — в настройках: метка времени нужна синхронизации
    return { ok: true, undo: { kind: 'plan', prev: r.prev }, n: r.n };
  }
  if (p.kind === 'note') { // страницы блокнота; открытый экран перерисовывает себя сам (app.notesAI)
    const r = applyNoteOps(st.settings, p.ops || [], st.songs || [], now); if (!r.n) return { ok: false, why: 'none' };
    store.settingsChanged(); if (app.notesAI) app.notesAI();
    return { ok: true, undo: { kind: 'note', prev: r.prev }, n: r.n };
  }
  if (p.kind === 'show') {
    const show = app.device && app.device.show; if (!show) return { ok: false, why: 'none' };
    const r = applyShowOps(show, p.ops || [], now, (id) => !!(app.files && app.files.get && app.files.get(id))); if (!r.n) return { ok: false, why: 'none' };
    if (app.saveDevice) app.saveDevice();
    return { ok: true, undo: { kind: 'show', prev: r.prev }, n: r.n };
  }
  if (p.kind === 'trash') { // записи медиатеки в корзину на неделю; только по «Применить» человека
    if (!app.files) return { ok: false, why: 'none' };
    const r = await applyTrashOps(app, p.ops || []); if (!r.n) return { ok: false, why: 'none' };
    return { ok: true, undo: { kind: 'trash', ids: r.ids }, n: r.n };
  }
  if (p.kind === 'scene') { // сцены, сценарии, профили вывода — в настройках устройства (device.*); «включить» — параметрами, узлы звука не трогаются
    if (!app.device) return { ok: false, why: 'none' };
    const r = applySceneOps(app, p.ops || []); if (!r.n) return { ok: false, why: 'none' };
    if (app.saveDevice) app.saveDevice();
    if (r.prev.snap && app.render) { try { app.render(); } catch { /* перерисовка — удобство */ } }
    return { ok: true, undo: { kind: 'scene', prev: r.prev }, n: r.n };
  }
  if (p.kind === 'settings') {
    const r = applySettingsOps(store, p.ops || []); if (!r.n) return { ok: false, why: 'none' };
    store.settingsChanged();
    return { ok: true, undo: { kind: 'settings', prev: r.prev }, n: r.n };
  }
  if (p.kind === 'rec') {
    const files = app.files; if (!files) return { ok: false, why: 'none' };
    const prev = new Map(), changed = new Set(); let n = 0;
    const cp = (a) => (Array.isArray(a) ? a.map((x) => ({ ...x })) : undefined);
    for (const o of p.ops) {
      const r = files.get(o.ref); if (!r || r.kind === 'tab' || r.kind === 'midi' || r.kind === 'bible' || r.kind === 'daw' || r.stem) continue;
      if (!prev.has(r.id)) prev.set(r.id, { id: r.id, ana: r.ana ? { chords: cp(r.ana.chords), cauto: cp(r.ana.cauto), cedit: r.ana.cedit } : null, marks: cp(r.marks) || [], cai: r.ana && r.ana.cai ? { ...r.ana.cai } : null, ai: r.ai ? JSON.parse(JSON.stringify(r.ai)) : null });
      if (o.op === 'chords') {
        if (!r.ana) continue; // разбора записи ещё нет — править нечего
        const res = applyItems(Array.isArray(r.ana.chords) ? r.ana.chords : [], o.items, r.dur || 0);
        if (!res.n) continue;
        markEdited(r.ana, res.chords, now); r.ana.cai = { at: now, n: res.n }; n += res.n; changed.add(r.id);
      } else if (o.op === 'barchords') { // аккорды по номерам тактов (сетка — сильные доли разбора); пометка «от ИИ»
        if (!r.ana) continue;
        const starts = barStarts(r.ana, r.dur || 0), bi = barItems(starts, o.items, r.dur || 0);
        if (!bi.items.length) continue;
        const res = applyItems(Array.isArray(r.ana.chords) ? r.ana.chords : [], bi.items, r.dur || 0);
        if (!res.n) continue;
        markEdited(r.ana, res.chords, now); r.ana.cai = { at: now, n: res.n }; n += o.items.length - bi.bad; changed.add(r.id);
      } else if (o.op === 'parts') { // части по номерам тактов → метки с пометкой «от ИИ»
        if (!r.ana) continue;
        const starts = barStarts(r.ana, r.dur || 0), its = o.items.map((x) => { const sp = barSpan(starts, x.bar, r.dur || 0); return sp ? { t: sp.t0, name: x.name } : null; }).filter(Boolean);
        if (!its.length) continue;
        const before = JSON.stringify(r.marks || []);
        r.marks = mergeMarks(r.marks, its, (r.ana && r.ana.downbeats) || [], r.dur || 0);
        its.forEach((it) => { const m = r.marks.find((q) => Math.abs(q.t - it.t) < 0.65 && q.name === it.name); if (m) m.ai = true; });
        if (JSON.stringify(r.marks) !== before) { n += its.length; changed.add(r.id); }
      } else if (o.op === 'meta' || o.op === 'check') { // гипотезы: хранятся отдельно (r.ai), данные записи не меняют
        const a = { ...(r.ai || {}), at: now, by: 'ai' };
        if (o.op === 'meta') { for (const k of ['title', 'artist', 'genre', 'instruments', 'note']) if (o[k] != null) a[k] = o[k]; } else { a.check = { tempo: o.tempo || null, key: o.key || null, confidence: o.confidence ?? null, note: o.note || '' }; }
        r.ai = a; n++; changed.add(r.id);
      } else if (o.op === 'marks') {
        const before = JSON.stringify(r.marks || []);
        r.marks = mergeMarks(r.marks, o.items, (r.ana && r.ana.downbeats) || [], r.dur || 0);
        if (JSON.stringify(r.marks) !== before) { n += o.items.length; changed.add(r.id); }
      }
    }
    if (!changed.size) return { ok: false, why: 'none' };
    for (const id of changed) { try { await files.save(files.get(id)); } catch { /* ошибку базы файлов пишет сама база в журнал; правка осталась в памяти */ } }
    return { ok: true, undo: { kind: 'rec', prev: [...prev.values()].filter((x) => changed.has(x.id)) }, n };
  }
  return { ok: false, why: 'kind' };
}
export function undo(app, u) {
  const store = app.store, st = store.state, now = store.now ? store.now() : Date.now();
  if (!u) return false;
  if (u.kind === 'event') return undoEventOps(store, u.prev);
  if (u.kind === 'plan') { const ok = undoPlanOps(st.settings, u.prev); if (ok) store.settingsChanged(); return ok; }
  if (u.kind === 'note') { const n = undoNoteOps(st.settings, u.prev, now); if (n) { store.settingsChanged(); if (app.notesAI) app.notesAI(); } return n > 0; }
  if (u.kind === 'trash') return undoTrashOps(app, u.ids);
  if (u.kind === 'scene') { const ok = undoSceneOps(app, u.prev); if (ok) { if (app.saveDevice) app.saveDevice(); if (u.prev && u.prev.snap && app.render) { try { app.render(); } catch { /* */ } } } return ok; }
  if (u.kind === 'settings') { const ok = undoSettingsOps(store, u.prev); if (ok) store.settingsChanged(); return ok; }
  if (u.kind === 'studio') { const h = app.studioAI; return !!(h && h.undo(u.pid, u.undo)); }
  if (u.kind === 'songs') {
    (u.added || []).forEach((id) => { const s = st.songs.find((q) => q.id === id); if (s && !s.deleted) deleteSong(store, id); });
    (u.prev || []).forEach(({ id, copy }) => { const s = st.songs.find((q) => q.id === id); if (s) Object.assign(s, copy, { updatedAt: now }); });
  } else if (u.kind === 'show') {
    const show = app.device && app.device.show; if (!show) return false;
    undoShowOps(show, u.prev); if (app.saveDevice) app.saveDevice();
    return true;
  } else if (u.kind === 'rec') {
    const files = app.files; if (!files) return false;
    for (const b of u.prev || []) {
      const r = files.get(b.id); if (!r) continue;
      if (b.ana && r.ana) { r.ana.chords = b.ana.chords || []; if (b.ana.cauto) r.ana.cauto = b.ana.cauto; else delete r.ana.cauto; if (b.ana.cedit) r.ana.cedit = b.ana.cedit; else delete r.ana.cedit; }
      r.marks = b.marks || [];
      if (r.ana) { if (b.cai) r.ana.cai = b.cai; else delete r.ana.cai; }
      if (b.ai) r.ai = b.ai; else delete r.ai;
      Promise.resolve(files.save(r)).catch((e) => log('ai', 'сохранение файла ' + (r && r.id) + ' после отмены правки не прошло — ' + (e && (e.name || e.message) || e), 'w'));
    }
    return true;
  } else if (u.kind === 'ops') {
    (u.prev || []).forEach(({ id, old }) => { const s = st.songs.find((q) => q.id === id); if (s) Object.assign(s, old, { updatedAt: now }); });
  } else return false;
  save(store);
  return true;
}
