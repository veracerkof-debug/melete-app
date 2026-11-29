// Программа выступления от нейросети (слово автора 25.11.2026, расширено 29.11.2026: «ставить тайм-коды, создавать номера, менять настройки
// выступлений»): блок ```melete-show — правки номеров и падов Пульта по текстовой инструкции человека: эквалайзер-пресет, темп, тональность,
// громкость, плавные входы/уходы, события по времени записи; новые номера, удаление и порядок, тайм-коды подсказок, выступления (события Пульта)
// и общие настройки Пульта (белый список). Чистые функции без DOM: очистка, применение к данным (device.show), откат, строки контекста и карточки.
// Не трогает: банки падов и фон (пэд/шум), нормализацию громкости, привязку звуков — это раскладка устройства.
import { normalizeNumber, normalizePad, normalizeProg, normalizeMix, newNumber, newEvent, normalizeEvent, eventOf, EQ_IDS, mmss } from '../../music/show.js';

export const SHOW_MAX = { ops: 30, prog: 64, cues: 100, numbers: 80, events: 40 };
const NUM_SET = ['eq', 'tempo', 'shift', 'level', 'fadeIn', 'fadeOut', 'title', 'note', 'mix', 'dur', 'at', 'file'];
const PAD_SET = ['level', 'speed', 'shift', 'eq', 'mode', 'again', 'fadeIn', 'fadeOut', 'from', 'to', 'duck', 'name'];
// Общие настройки Пульта (белый список; не звук устройства): числа — [от, до]
export const SHOW_CFG = { goFade: [0, 10], stopFade: [0, 10], duckAmount: [0, 100], duckTime: [0.05, 3], bedLevel: [0, 100], deckLevel: [0, 100], level: [0, 100], master: [0, 100] };
const SHOW_BOOL = ['auto'], SHOW_LEAD = [6, 10, 15], SHOW_UI = ['info', 'buzz', 'timer', 'awake', 'confirmStop', 'dock', 'strip', 'deskPads', 'drums'];
const isNum = (v) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(+v);
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
const dateRe = /^\d{4}-\d{2}-\d{2}$/, timeRe = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, +v));

// «set» номера или пада → чистые поля
function cleanSet(src, keys, isNumber) {
  const set = {};
  if (!src || typeof src !== 'object') return set;
  for (const k of keys) {
    if (!(k in src)) continue;
    const v = src[k];
    if (k === 'eq') { if (EQ_IDS.includes(v) || v === 'flat') set.eq = v === 'flat' ? '' : v; }
    else if (k === 'title' || k === 'name' || k === 'note') set[k] = String(v == null ? '' : v).slice(0, k === 'note' ? 4000 : 80);
    else if (k === 'mix') continue;
    else if (k === 'file') set.file = typeof v === 'string' ? v.trim().slice(0, 80) : '';
    else if (k === 'at') { // время начала номера: «ЧЧ:ММ» или минуты суток; пусто — без времени
      if (v === '' || v === null) set.at = null; else if (typeof v === 'string' && timeRe.test(v.trim())) { const [h, m] = v.trim().split(':').map(Number); set.at = h * 60 + m; } else if (isNum(v)) set.at = Math.round(clampN(v, 0, 1439));
    }
    else if (k === 'mode' || k === 'again') set[k] = String(v);
    else if (k === 'duck') set.duck = !!v;
    else if (isNum(v)) set[k] = +v;
  }
  if (isNumber && src.mix && typeof src.mix === 'object') { const m = normalizeMix(src.mix); if (Object.keys(m).length) set.mix = m; }
  return set;
}
const cleanCues = (a) => (Array.isArray(a) ? a.slice(0, SHOW_MAX.cues).map((c) => (c && isNum(c.t) && +c.t >= 0 && +c.t <= 86400 ? { t: Math.round(+c.t * 10) / 10, text: str(c.text, 200) } : null)).filter((c) => c && c.text) : []);

// Одна правка модели → очищенная правка или null
export function cleanShowOp(o) {
  if (!o || typeof o !== 'object') return null;
  if (o.op === 'addnumber') {
    const set = cleanSet(o.set || o, ['eq', 'tempo', 'shift', 'level', 'fadeIn', 'fadeOut', 'title', 'note', 'dur', 'at', 'file', 'mix'], true);
    if (set.file === '') delete set.file;
    if (!set.title && !set.file) return null;
    const r = { op: 'addnumber', set };
    if (typeof o.event === 'string' && o.event) r.event = o.event;
    if (typeof o.after === 'string' && o.after) r.after = o.after;
    const cues = cleanCues(o.cues); if (cues.length) r.cues = cues;
    if (Array.isArray(o.prog)) { const p = normalizeProg(o.prog.slice(0, SHOW_MAX.prog)); if (p.length) r.prog = p; }
    return r;
  }
  if (o.op === 'delnumber') return typeof o.ref === 'string' && o.ref ? { op: 'delnumber', ref: o.ref } : null;
  if (o.op === 'order') { // порядок номеров: перечисленные — в этом порядке впереди, остальные следом
    const ids = (Array.isArray(o.numbers) ? o.numbers : []).filter((x) => typeof x === 'string' && x).slice(0, SHOW_MAX.numbers);
    return ids.length ? { op: 'order', ...(typeof o.event === 'string' && o.event ? { event: o.event } : {}), numbers: [...new Set(ids)] } : null;
  }
  if (o.op === 'cues') { // тайм-коды подсказок номера: заменить список (или добавить к нему)
    if (typeof o.ref !== 'string' || !o.ref || !Array.isArray(o.cues)) return null;
    return { op: 'cues', ref: o.ref, cues: cleanCues(o.cues), ...(o.add ? { add: true } : {}) };
  }
  if (o.op === 'showadd') {
    const f = { op: 'showadd', title: str(o.title, 80), timer: ['none', 'start', 'length'].includes(o.timer) ? o.timer : 'start', length: isNum(o.length) ? clampN(o.length, 0, 86400) : 0, note: str(o.note, 4000) };
    if (dateRe.test(o.date || '')) { f.date = o.date; f.time = timeRe.test(o.time || '') ? o.time : '19:00'; }
    const nums = (Array.isArray(o.numbers) ? o.numbers : []).slice(0, SHOW_MAX.numbers).map((x) => cleanShowOp({ ...x, op: 'addnumber' })).filter(Boolean);
    if (nums.length) f.numbers = nums.map(({ op: _o, event: _e, after: _a, ...n }) => n);
    return f.title || f.date || f.numbers ? f : null;
  }
  if (o.op === 'showedit') {
    if (typeof o.ref !== 'string' || !o.ref) return null;
    const f = { op: 'showedit', ref: o.ref };
    if (o.title != null) f.title = str(o.title, 80);
    if (dateRe.test(o.date || '')) f.date = o.date;
    if (timeRe.test(o.time || '')) f.time = o.time;
    if (['none', 'start', 'length'].includes(o.timer)) f.timer = o.timer;
    if (isNum(o.length)) f.length = clampN(o.length, 0, 86400);
    if (o.note != null) f.note = str(o.note, 4000);
    return Object.keys(f).length > 2 ? f : null;
  }
  if (o.op === 'showdel') return typeof o.ref === 'string' && o.ref ? { op: 'showdel', ref: o.ref } : null;
  if (o.op === 'showset') { // общие настройки Пульта; чужие ключи отбрасываются
    const s = o.set && typeof o.set === 'object' ? o.set : {}, set = {};
    for (const [k, [lo, hi]] of Object.entries(SHOW_CFG)) if (k in s && isNum(s[k])) set[k] = clampN(s[k], lo, hi);
    for (const k of SHOW_BOOL) if (typeof s[k] === 'boolean') set[k] = s[k];
    if (SHOW_LEAD.includes(+s.leadDb)) set.leadDb = +s.leadDb;
    if (s.ui && typeof s.ui === 'object') { const ui = {}; for (const k of SHOW_UI) if (typeof s.ui[k] === 'boolean') ui[k] = s.ui[k]; if (Object.keys(ui).length) set.ui = ui; }
    return Object.keys(set).length ? { op: 'showset', set } : null;
  }
  // { op: 'number'|'pad', ref, set?: {…}, prog?: [{t,key?,tempo?,level?,ramp?}] }
  if (typeof o.ref !== 'string' || !o.ref || (o.op !== 'number' && o.op !== 'pad')) return null;
  const set = cleanSet(o.set, o.op === 'number' ? NUM_SET : PAD_SET, o.op === 'number');
  const out = { op: o.op, ref: o.ref };
  if (Object.keys(set).length) out.set = set;
  if (o.op === 'number' && Array.isArray(o.prog)) out.prog = normalizeProg(o.prog.slice(0, SHOW_MAX.prog));
  if (o.op === 'number' && Array.isArray(o.cues)) out.cues = cleanCues(o.cues);
  return out.set || out.prog || out.cues ? out : null;
}

const liveEv = (show) => (show && Array.isArray(show.events) ? show.events.filter((e) => !e.deleted) : []);
const numbers = (show) => liveEv(show).flatMap((e) => e.numbers || []);
const pads = (show) => (show && Array.isArray(show.banks) ? show.banks.flatMap((b) => (b.pads || []).filter(Boolean)) : []);
const copy = (x) => JSON.parse(JSON.stringify(x));
const startOf = (date, time) => { const [y, m, d] = date.split('-').map(Number), [h, mi] = time.split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime(); };
const evHead = (e) => ({ title: e.title, start: e.start, timer: e.timer, length: e.length, note: e.note });

// Применить к данным Пульта → { n, prev } (prev — для отката по порядку записи; hasFile(id) — есть ли запись в медиатеке)
export function applyShowOps(show, ops, now = Date.now(), hasFile = () => true) {
  const prev = []; let n = 0, ptr = false;
  const remember = (p) => { prev.push(p); };
  const keepPtr = () => { if (!ptr) { ptr = true; remember({ op: 'ptr', event: show.event || null, cur: show.cur || null }); } };
  const structSeen = new Set();
  const keepStruct = (ev) => { if (!structSeen.has(ev.id)) { structSeen.add(ev.id); remember({ op: 'struct', id: ev.id, numbers: copy(ev.numbers || []) }); } };
  const evById = (id) => (id ? liveEv(show).find((e) => e.id === id) : eventOf(show) || liveEv(show)[0] || null);
  const findNum = (id) => numbers(show).find((q) => q.id === id);
  const fillNumber = (num, o) => {
    if (o.set) Object.assign(num, o.set);
    if (o.set && 'file' in o.set) num.kind = o.set.file ? 'track' : 'none';
    if (o.prog) num.prog = o.prog;
    if (o.cues) num.cues = o.cues.map((c) => ({ ...c }));
    return Object.assign(num, normalizeNumber(num));
  };
  const okFile = (o) => !(o.set && o.set.file) || hasFile(o.set.file);
  const addNumber = (ev, o, after) => {
    if (!okFile(o) || (ev.numbers || []).length >= SHOW_MAX.numbers) return false;
    keepStruct(ev);
    const num = fillNumber(newNumber({ kind: o.set && o.set.file ? 'track' : 'none' }), o);
    const list = ev.numbers || (ev.numbers = []), at = after ? list.findIndex((x) => x.id === after) : -1;
    list.splice(at >= 0 ? at + 1 : list.length, 0, num);
    return true;
  };
  for (const o of ops) {
    if (o.op === 'number' || o.op === 'pad') {
      const x = o.op === 'number' ? findNum(o.ref) : pads(show).find((q) => q.id === o.ref);
      if (!x) continue;
      if (o.op === 'number' && !okFile(o)) continue;
      if (!prev.some((p) => p.id === x.id && p.op === o.op)) remember({ id: x.id, op: o.op, copy: copy(x) });
      if (o.op === 'number') fillNumber(x, o);
      else { if (o.set) Object.assign(x, o.set); if (o.prog) x.prog = o.prog; Object.assign(x, normalizePad(x)); }
      n++;
    } else if (o.op === 'addnumber') {
      const ev = evById(o.event); if (!ev) continue;
      if (addNumber(ev, o, o.after)) n++;
    } else if (o.op === 'delnumber') {
      const ev = liveEv(show).find((e) => (e.numbers || []).some((x) => x.id === o.ref)); if (!ev) continue;
      keepPtr(); keepStruct(ev);
      ev.numbers = ev.numbers.filter((x) => x.id !== o.ref); if (show.cur === o.ref) show.cur = null; n++;
    } else if (o.op === 'order') {
      const ev = evById(o.event) || liveEv(show).find((e) => (e.numbers || []).some((x) => o.numbers.includes(x.id))); if (!ev) continue;
      const by = new Map((ev.numbers || []).map((x) => [x.id, x])), head = o.numbers.filter((id) => by.has(id)).map((id) => by.get(id)), rest = ev.numbers.filter((x) => !o.numbers.includes(x.id)), next = head.concat(rest);
      if (next.every((x, i) => x === ev.numbers[i])) continue;
      keepStruct(ev); ev.numbers = next; n++;
    } else if (o.op === 'cues') {
      const x = findNum(o.ref); if (!x) continue;
      if (!prev.some((p) => p.id === x.id && p.op === 'number')) remember({ id: x.id, op: 'number', copy: copy(x) });
      x.cues = o.add ? (x.cues || []).concat(o.cues.map((c) => ({ ...c }))) : o.cues.map((c) => ({ ...c }));
      Object.assign(x, normalizeNumber(x)); n++;
    } else if (o.op === 'showadd') {
      if (liveEv(show).length >= SHOW_MAX.events) continue;
      keepPtr();
      const ev = newEvent({ title: o.title, timer: o.timer, length: o.length, note: o.note, start: o.date ? startOf(o.date, o.time) : 0, numbers: [] });
      (show.events || (show.events = [])).push(ev); remember({ op: 'evnew', id: ev.id });
      if (!eventOf(show)) show.event = ev.id;
      for (const nn of o.numbers || []) if (okFile(nn)) addNumber(ev, nn, null);
      n++;
    } else if (o.op === 'showedit') {
      const ev = liveEv(show).find((e) => e.id === o.ref); if (!ev) continue;
      remember({ op: 'evedit', id: ev.id, copy: evHead(ev) });
      if (o.title != null) ev.title = o.title;
      if (o.note != null) ev.note = o.note;
      if (o.timer) ev.timer = o.timer;
      if (o.length != null) ev.length = o.length;
      if (o.date || o.time) {
        const d0 = new Date(ev.start || now), date = o.date || [d0.getFullYear(), String(d0.getMonth() + 1).padStart(2, '0'), String(d0.getDate()).padStart(2, '0')].join('-');
        ev.start = startOf(date, o.time || String(d0.getHours()).padStart(2, '0') + ':' + String(d0.getMinutes()).padStart(2, '0'));
      }
      Object.assign(ev, { ...normalizeEvent(ev), numbers: ev.numbers, updatedAt: now }); n++;
    } else if (o.op === 'showdel') {
      const ev = liveEv(show).find((e) => e.id === o.ref); if (!ev) continue;
      keepPtr(); remember({ op: 'evdel', id: ev.id });
      ev.deleted = true;
      if (show.event === ev.id) { show.event = (liveEv(show)[0] || {}).id || null; show.cur = null; }
      n++;
    } else if (o.op === 'showset') {
      const old = {}, ui = {};
      for (const [k, v] of Object.entries(o.set)) {
        if (k === 'ui') { for (const [u, b] of Object.entries(v)) { ui[u] = show.ui ? show.ui[u] : undefined; (show.ui || (show.ui = {}))[u] = b; } }
        else { old[k] = show[k]; show[k] = v; }
      }
      remember({ op: 'cfg', old, ui }); n++;
    }
  }
  if (n) show.updatedAt = now;
  return { n, prev };
}
export function undoShowOps(show, prev) {
  for (const p of (prev || []).slice().reverse()) {
    if (p.op === 'number' || p.op === 'pad') {
      const x = p.op === 'number' ? numbers(show).find((q) => q.id === p.id) : pads(show).find((q) => q.id === p.id);
      if (x) { for (const k of Object.keys(x)) delete x[k]; Object.assign(x, p.copy); }
    } else if (p.op === 'struct') {
      const ev = (show.events || []).find((e) => e.id === p.id); if (ev) ev.numbers = copy(p.numbers);
    } else if (p.op === 'evnew') show.events = (show.events || []).filter((e) => e.id !== p.id);
    else if (p.op === 'evedit') { const ev = (show.events || []).find((e) => e.id === p.id); if (ev) Object.assign(ev, p.copy); }
    else if (p.op === 'evdel') { const ev = (show.events || []).find((e) => e.id === p.id); if (ev) delete ev.deleted; }
    else if (p.op === 'ptr') { show.event = p.event; show.cur = p.cur; }
    else if (p.op === 'cfg') {
      for (const [k, v] of Object.entries(p.old)) if (v === undefined) delete show[k]; else show[k] = v;
      for (const [k, v] of Object.entries(p.ui || {})) if (show.ui) { if (v === undefined) delete show.ui[k]; else show.ui[k] = v; }
    }
  }
}

const one = (v) => String(v == null ? '' : v).replace(/[\r\n|]+/g, ' ').trim();
const fmtStart = (ms) => { if (!ms) return '—'; const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
// Контекст для модели: выступления с номерами (тайм-коды подсказок и программа), пады и общие настройки Пульта
export function showContext(show, recs = []) {
  const ns = numbers(show); if (!ns.length && !pads(show).length && !liveEv(show).length) return '';
  const nm = (id) => { const r = recs.find((q) => q.id === id); return r ? one(r.name) : ''; };
  let s = 'ПУЛЬТ ВЫСТУПЛЕНИЯ. Номера: id | название | трек | длина с | пресет эквалайзера | темп | сдвиг пт | громкость | событий программы | подсказок по времени | старт | вход/уход с';
  for (const e of liveEv(show).slice(0, SHOW_MAX.events)) {
    s += '\nВыступление ' + e.id + ' «' + one(e.title) + '» начало ' + fmtStart(e.start) + ', таймер ' + (e.timer || 'start') + (e.length ? ', длина ' + e.length + ' с' : '') + ':\n' +
      ((e.numbers || []).slice(0, SHOW_MAX.numbers).map((n) => [n.id, one(n.title), nm(n.file), Math.round(n.dur || 0), n.eq || 'flat', n.tempo || 1, n.shift || 0, n.level, (n.prog || []).length, (n.cues || []).length, n.at != null ? Math.floor(n.at / 60) + ':' + String(n.at % 60).padStart(2, '0') : '—', (n.fadeIn || 0) + '/' + (n.fadeOut || 0)].join(' | ')).join('\n') || '(номеров нет)');
  }
  const cued = ns.filter((n) => (n.cues || []).length).slice(0, 20);
  if (cued.length) s += '\nПодсказки по времени (тайм-коды): ' + cued.map((n) => n.id + ': ' + n.cues.slice(0, 12).map((c) => mmss(c.t) + ' ' + one(c.text)).join('; ')).join(' || ');
  if (show) s += '\nНастройки Пульта: автопереход ' + (show.auto ? 'да' : 'нет') + ', плавный переход ' + show.goFade + ' с, плавный стоп ' + show.stopFade + ' с, приглушение ' + show.duckAmount + '%/' + show.duckTime + ' с, «Ведущий» −' + show.leadDb + ' дБ, фейдеры: общая ' + show.master + ', трек ' + show.deckLevel + ', звуки ' + show.level + ', фон ' + show.bedLevel;
  const ps = pads(show).filter((p) => p.file || p.synth);
  if (ps.length) s += '\nПады: id | название | громкость | скорость | сдвиг пт | пресет | режим\n' + ps.slice(0, 80).map((p) => [p.id, one(p.name), p.level, p.speed || 1, p.shift || 0, p.eq || 'flat', p.mode].join(' | ')).join('\n');
  return s;
}
const one2 = (v) => String(v == null ? '' : v).trim();
export const describeShow = (ops, show) => ops.map((o) => {
  const nmOf = (id) => { const x = numbers(show).find((q) => q.id === id); return x ? one2(x.title) || id : '? ' + id; };
  const evOf = (id) => { const x = liveEv(show).find((q) => q.id === id); return x ? one2(x.title) || id : '? ' + id; };
  const setText = (set) => (set ? Object.entries(set).map(([k, v]) => k + ' ' + (typeof v === 'object' && v ? JSON.stringify(v) : v)).join(', ') : '');
  if (o.op === 'addnumber') return '+ ' + (o.set.title || o.set.file || 'номер') + (o.cues ? ' · подсказок ' + o.cues.length : '') + (o.prog ? ' · программа ' + o.prog.length : '');
  if (o.op === 'delnumber') return '− ' + nmOf(o.ref);
  if (o.op === 'order') return 'порядок номеров: ' + o.numbers.slice(0, 6).map(nmOf).join(' → ') + (o.numbers.length > 6 ? '…' : '');
  if (o.op === 'cues') return nmOf(o.ref) + ': тайм-коды подсказок ' + (o.add ? '+' : '= ') + o.cues.length + ': ' + o.cues.slice(0, 4).map((c) => mmss(c.t) + ' ' + c.text).join('; ') + (o.cues.length > 4 ? '…' : '');
  if (o.op === 'showadd') return '+ выступление ' + (o.title || '') + (o.date ? ' · ' + o.date + ' ' + o.time : '') + (o.numbers ? ' · номеров ' + o.numbers.length : '');
  if (o.op === 'showedit') return evOf(o.ref) + ' → ' + [o.title != null ? 'название «' + o.title + '»' : '', o.date || '', o.time || '', o.timer ? 'таймер ' + o.timer : '', o.length != null ? 'длина ' + o.length + ' с' : '', o.note != null ? 'заметка' : ''].filter(Boolean).join(', ');
  if (o.op === 'showdel') return '− выступление ' + evOf(o.ref);
  if (o.op === 'showset') return 'настройки Пульта: ' + setText({ ...o.set, ui: undefined }) + (o.set.ui ? (Object.keys(o.set.ui).length ? ', вид: ' + Object.keys(o.set.ui).join(', ') : '') : '');
  const x = o.op === 'number' ? numbers(show).find((q) => q.id === o.ref) : pads(show).find((q) => q.id === o.ref);
  return (x ? one2(x.title || x.name) || o.ref : '? ' + o.ref) + ': ' + [setText(o.set), o.prog ? 'программа ' + o.prog.length : '', o.cues ? 'подсказок ' + o.cues.length : ''].filter(Boolean).join('; ');
});

export const SHOW_PROMPT = [
  '4) Программа выступления (Пульт): блок ```melete-show с массивом правок; id номеров, выступлений и падов — только из данных «ПУЛЬТ ВЫСТУПЛЕНИЯ», id записей — из списка записей.',
  '{"op":"number","ref":"<id номера>","set":{"eq":"flat|warm|bright|vocal|bass|thin|cut|air","tempo":0.5–1.5,"shift":-12…12,"level":0–100,"fadeIn":с,"fadeOut":с,"dur":с,"at":"ЧЧ:ММ","title":"…","note":"…","file":"<id записи>","mix":{"vocals":0–1.5,"drums":…,"bass":…,"inst":…} (только у разделённых записей; 0 — выключить дорожку, 1 — как есть)},"prog":[{"t":секунды записи,"key":полутоны,"tempo":0.5–1.5,"level":0–100,"mix":{"vocals":0},"ramp":секунд плавно}],"cues":[{"t":секунды,"text":"подсказка"}]} — prog и cues заменяют список целиком; поле, которого нет, не меняется.',
  '{"op":"addnumber","event":"<id выступления, можно не указывать>","after":"<id номера, можно не указывать>","set":{"title":"…","file":"<id записи>","level":80,…},"cues":[…],"prog":[…]} — новый номер (с треком из медиатеки, если дан file); {"op":"delnumber","ref":"<id номера>"}; {"op":"order","event":"<id>","numbers":["<id>","<id>"]} — порядок номеров; {"op":"cues","ref":"<id номера>","cues":[{"t":секунды,"text":"…"}],"add":true} — тайм-коды подсказок (add — дописать к имеющимся).',
  '{"op":"showadd","title":"…","date":"ГГГГ-ММ-ДД","time":"ЧЧ:ММ","timer":"none|start|length","length":с,"note":"…","numbers":[{"set":{"title":"…","file":"<id записи>"}}]} — новое выступление с номерами; {"op":"showedit","ref":"<id выступления>","title","date","time","timer","length","note"}; {"op":"showdel","ref":"<id выступления>"}.',
  '{"op":"showset","set":{"auto":true|false,"goFade":0–10,"stopFade":0–10,"duckAmount":0–100,"duckTime":0.05–3,"leadDb":6|10|15,"master":0–100,"deckLevel":0–100,"level":0–100,"bedLevel":0–100,"ui":{"info":true,"timer":true,…}}} — общие настройки Пульта. Раскладку падов, фон и нормализацию громкости не меняй.',
  '{"op":"pad","ref":"<id пада>","set":{"level","speed":0.5–2,"shift":-12…12,"eq","mode":"shot|loop|hold","from","to"}}. Ты не слышишь звук: для «фонового» номера понижай level, для плохого сведения предлагай пресет эквалайзера, для плавной смены тональности/темпа ставь ramp. Не обещай, что уже сделано: применяет человек.',
].join('\n');
