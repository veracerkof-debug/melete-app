// Мультитрек — набор аудиофайлов-дорожек одной песни (03.12.2026, слово автора). Чистая логика без DOM:
// разбор .zip по одному файлу, отсев мусора, эвристика «это набор», классификация дорожек по имени,
// сведение накоплением (по одной дорожке в памяти) и создание записей. Всё внешнее (декодер, база, журнал,
// волна) приходит через `deps`, поэтому проверяется в vitest без браузера. Устройство — docs/tech/audio.md, «Мультитрек».
// Melete — не DAW: правки, сведения «как в студии» и экспорта микса здесь нет; дорожки хранятся как есть.
import { Unzip, UnzipInflate, UnzipPassThrough, unzipSync } from 'fflate';

export const AUDIO_EXT = /\.(mp3|wav|flac|m4a|ogg|oga|opus|aac)$/i;
const MIME = { mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', m4a: 'audio/mp4', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', aac: 'audio/aac' };
export const extOf = (n) => (/\.([a-z0-9]{2,5})$/i.exec(String(n || '')) || [])[1]?.toLowerCase() || '';
export const mimeOf = (n) => MIME[extOf(n)] || 'audio/mpeg';
export const baseName = (n) => String(n || '').split(/[\\/]/).pop().replace(/\.[a-z0-9]{2,5}$/i, '');

/* ---------- классификация по имени ---------- */

// Порядок по умолчанию: клик и гид сверху, потом ударные, бас, клавиши, гитары, струнные, вокал, хор, остальное
const ORDER = { click: 0, guide: 1, drums: 2, bass: 3, keys: 4, guitar: 5, strings: 6, vocals: 7, choir: 8, other: 9 };
// Короткие названия (EG, AG, OH) — только как отдельные слова; русские — по корню
const W = (re) => new RegExp('(^|[^a-zа-яё0-9])(?:' + re + ')', 'i');
const RULES = [
  ['click', W('click|клик|metronome|метроном|кликт')],
  ['guide', W('guide|guid|cue(?![a-z])|count(?![a-z])|гид|подсказ|отсчёт|отсчет')],
  ['drums', W('drums?|ударн|kick|snare|hi-?hats?|toms?|perc(ussion)?|перкус|cymbals?|overheads?|oh(?![a-zа-яё])|tamb(ourine)?|shakers?|claps?|congas?|bongos?|cowbell|loops?(?=.*(drum|beat))')],
  ['bass', W('bass|бас(?![а-яё]*\\s*вокал)')],
  ['keys', W('keys?|keyboards?|piano|пиан|клавиш|synths?|синт|organ|орган|rhodes|wurli(tzer)?|clav(inet)?|mellotron|harpsichord|pads?(?![a-z])|ambient|atmos|кейс')],
  ['guitar', W('guitars?|гитар|eg(?![a-zа-яё])|ag(?![a-zа-яё])|gtr|acoustic|electric|электро|акуст|banjo|ukulele|укулеле')],
  ['strings', W('strings?|струн|violins?|скрип|cellos?|виолонч|orch(estra)?|оркестр|brass|horns?|trumpets?|духов|sax(?![a-z])|flute|флейт|trombones?|tuba|clarinet|oboe|bassoon|viola|harp(?![a-z])|string-?ens')],
  ['choir', W('choir|choral|хор|crowd|congregation|audience')],
  ['vocals', W('vocals?|vox|вокал|lead|bgvs?|bgv|bvs?(?![a-z])|backing|back|бэк|бек|солист|voice|голос|harmony|гармони|singers?|gang')],
];
const num = (s) => { const m = /(?:^|[\s_\-.(])(\d{1,2})\s*\)?\s*$/.exec(String(s).trim()); return m ? +m[1] : 0; };

// → { cls, order, pan? }; order — число для сортировки (внутри класса — по номеру в имени: «Keys 1» перед «Keys 2»)
export function classify(name) {
  const s = baseName(name).replace(/_/g, ' ').trim();
  let cls = 'other';
  // «Бас-гитара» — бас, а не гитара; «Lead Guitar» — гитара: правила идут в порядке, у каждого свой уровень
  for (const [k, re] of RULES) if (re.test(s)) { cls = k; break; }
  const n = num(s), out = { cls, order: ORDER[cls] * 100 + Math.min(n, 99) };
  // Панорама — умеренно: «L»/«R» в имени и пара «EG 1»/«EG 2» слегка влево/вправо
  if (/(^|[\s_\-.(])(l|left|лев\w*)\s*\)?$/i.test(s)) out.pan = -0.6;
  else if (/(^|[\s_\-.(])(r|right|прав\w*)\s*\)?$/i.test(s)) out.pan = 0.6;
  else if (cls === 'guitar' && n === 1) out.pan = -0.3;
  else if (cls === 'guitar' && n === 2) out.pan = 0.3;
  return out;
}

// «Умное имя» дорожки: без мусора («_Stem», «Audio», номера дорожки в начале, расширение), читаемо; оригинал хранится в stem.orig
const JUNK = /(?:^|[\s\-_.])(?:stems?|audio|bounce|bounced|export(?:ed)?|render(?:ed)?|print|printed|mixdown|wav|mp3)(?=$|[\s\-_.])/gi;
export function smartName(raw) {
  let s = baseName(raw).replace(/_/g, ' ').replace(JUNK, ' ').replace(/^\s*\d{1,3}\s*[-.)\s]+(?=\D)/, '').replace(/\s*\(\d\)\s*$/, '').replace(/[\s\-.]+$/, '').replace(/^[\s\-.]+/, '').replace(/\s{2,}/g, ' ').trim();
  if (!s) return baseName(raw).trim() || String(raw || '');
  // всё строчными или ПРОПИСНЫМИ длиной больше трёх букв — к Виду Заголовка; короткие (EG, AG, BGV) остаются как есть
  s = s.split(' ').map((w) => (w.length > 3 && (w === w.toLowerCase() || w === w.toUpperCase()) && /^[a-zа-яё]/i.test(w) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w)).join(' ');
  return s;
}

/* ---------- имена: общий префикс, песня, тональность, темп ---------- */

const SEP = /[\s\-_–—.,;:]+$/;
// Общий префикс по границе слов (в имени дорожки остаётся то, что их различает); нет общего или съедает всё — имена как есть
export function stripPrefix(names) {
  if (names.length < 2) return names.slice();
  let p = names[0];
  for (const n of names) { let i = 0; while (i < p.length && i < n.length && p[i].toLowerCase() === n[i].toLowerCase()) i++; p = p.slice(0, i); }
  // обрезать по последней границе слова во всех именах
  const cut = (() => { for (let i = p.length; i > 0; i--) { if (/[\s\-_–—.,;:]/.test(p[i - 1]) && names.every((n) => n.length > i)) return i; if (i === p.length && names.every((n) => n.length > i && /[\s\-_–—.,;:]/.test(n[i]))) return i; } return 0; })();
  if (cut < 3) return names.slice();
  const out = names.map((n) => n.slice(cut).replace(/^[\s\-_–—.,;:]+/, '').trim());
  return out.every((x) => x) ? out : names.slice();
}

const KEY_RE = /\b([A-G])\s?([#b♯♭]?)\s*[-_ ]?(major|minor|maj|min|dur|moll|m)(?![a-z])/i;
const BPM_RE = /(\d{2,3}(?:[.,]\d+)?)\s*bpm/i;
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// «All Hail King Jesus-Bethel-E major-74.00bpm» → { name: 'All Hail King Jesus - Bethel', key: 'E', minor: false, pc: 4, tempo: 74 }
export function parseMeta(raw) {
  const s0 = baseName(raw).replace(/_/g, ' ');
  let tempo = null, key = null, minor = false, pc = null, s = s0;
  const b = BPM_RE.exec(s);
  if (b) { tempo = Math.round(parseFloat(b[1].replace(',', '.')) * 100) / 100; s = s.replace(b[0], ' '); }
  const k = KEY_RE.exec(s);
  if (k) {
    const acc = k[2] === '#' || k[2] === '♯' ? 1 : k[2] === 'b' || k[2] === '♭' ? -1 : 0, mode = k[3].toLowerCase();
    minor = mode === 'minor' || mode === 'min' || mode === 'moll' || (mode === 'm' && k[3] === 'm');
    pc = (PC[k[1].toUpperCase()] + acc + 12) % 12;
    key = k[1].toUpperCase() + (acc > 0 ? '#' : acc < 0 ? 'b' : '') + (minor ? 'm' : '');
    s = s.replace(k[0], ' ');
  }
  const parts = s.split(/\s*[-–—]\s*/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return { name: parts.join(' - ') || s0.trim(), tempo, key, minor, pc };
}

// Имя набора: из имени архива; для файлов — из общей части имён (если она есть), иначе первое слово набора
export function setName(archive, trackNames) {
  if (archive) return parseMeta(archive);
  const a = trackNames.map(baseName);
  let p = a[0] || '';
  for (const n of a) { let i = 0; while (i < p.length && i < n.length && p[i].toLowerCase() === n[i].toLowerCase()) i++; p = p.slice(0, i); }
  p = p.replace(SEP, '').trim();
  return parseMeta(p.length >= 4 ? p : a[0] || 'Multitrack');
}

/* ---------- «это набор?» ---------- */

// items: [{ dur }] (секунды; null — не узнали). Набор — не меньше 3 файлов одной длительности (±1 с).
// → { ok, idx: [номера участников набора] }; остальные файлы идут обычным путём
export function looksLikeSet(items, min = 3, tol = 1) {
  const known = items.map((x, i) => ({ i, d: x && x.dur > 0 ? x.dur : null })).filter((x) => x.d != null);
  let best = [];
  for (const a of known) { const g = known.filter((b) => Math.abs(b.d - a.d) <= tol); if (g.length > best.length) best = g; }
  return { ok: best.length >= min, idx: best.map((x) => x.i).sort((a, b) => a - b) };
}

/* ---------- zip: по одному файлу ---------- */

// Сигнатура аудио: ID3, кадр MPEG/ADTS (FF Ex), RIFF/WAVE, fLaC, OggS, ftyp (m4a)
export function sniffAudio(u8) {
  if (!u8 || u8.length < 4) return false;
  const s4 = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
  if (s4 === 'RIFF' || s4 === 'fLaC' || s4 === 'OggS' || s4.slice(0, 3) === 'ID3') return true;
  if (u8.length >= 8 && String.fromCharCode(u8[4], u8[5], u8[6], u8[7]) === 'ftyp') return true;
  for (let i = 0; i < Math.min(u8.length - 1, 8192); i++) if (u8[i] === 0xff && (u8[i + 1] & 0xe0) === 0xe0) return true; // кадр mp3/aac после возможной тишины
  return false;
}
// Мусор архива: служебные папки macOS, скрытые, не аудио
export const isJunk = (name) => /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)/i.test(name) || /(^|\/)\._/.test(name) || /(^|\/)\./.test(name.split('/').pop() || '') || /\/$/.test(name);

// Разобрать zip (Blob/File) потоком: в памяти — сжатый кусок и один распаковываемый файл.
// → { entries: [{ name, blob, size, type }], skipped: [имена], errors: [{ name, why }] }
export async function readZip(blob, opts = {}) {
  const { log = () => {}, signal = null, chunk = 4 << 20 } = opts, t0 = Date.now();
  const entries = [], skipped = [], errors = [];
  let streamErr = null;
  const un = new Unzip();
  un.register(UnzipInflate);
  un.register(UnzipPassThrough);
  un.onfile = (f) => {
    const name = f.name;
    if (isJunk(name) || !AUDIO_EXT.test(name)) { skipped.push(name); return; }
    const parts = []; let head = null, size = 0;
    f.ondata = (err, data, final) => {
      if (err) { errors.push({ name, why: String(err.message || err) }); return; }
      if (data && data.length) { if (!head) head = data.slice(0, 8192); parts.push(data); size += data.length; }
      if (final) {
        if (!sniffAudio(head)) { skipped.push(name); log('мультитрек: ' + name + ' пропущен (не аудио по сигнатуре)'); return; }
        entries.push({ name, blob: new Blob(parts, { type: mimeOf(name) }), size, type: mimeOf(name) });
      }
    };
    f.start();
  };
  try {
    for (let off = 0; off < blob.size; off += chunk) {
      if (signal && signal.aborted) throw new Error('cancel');
      const u8 = new Uint8Array(await blob.slice(off, Math.min(blob.size, off + chunk)).arrayBuffer());
      un.push(u8, off + chunk >= blob.size);
    }
  } catch (e) { if (String(e && e.message) === 'cancel') throw e; streamErr = e; }
  if (streamErr || (!entries.length && !errors.length && !skipped.length)) {
    // Потоковый разбор не справился (описатели данных и т. п.) — запасной путь: целиком, но по одному файлу
    log('мультитрек: потоковый разбор zip не вышел (' + String(streamErr && streamErr.message || 'пусто') + '), запасной путь', 'w');
    entries.length = 0; skipped.length = 0; errors.length = 0;
    const all = new Uint8Array(await blob.arrayBuffer()), names = [];
    unzipSync(all, { filter: (f) => { names.push(f.name); return false; } });
    for (const name of names) {
      if (signal && signal.aborted) throw new Error('cancel');
      if (isJunk(name) || !AUDIO_EXT.test(name)) { skipped.push(name); continue; }
      try {
        const o = unzipSync(all, { filter: (f) => f.name === name }), d = o[name];
        if (!d || !sniffAudio(d)) { skipped.push(name); continue; }
        entries.push({ name, blob: new Blob([d], { type: mimeOf(name) }), size: d.length, type: mimeOf(name) });
      } catch (e) { errors.push({ name, why: String(e && e.message || e) }); }
    }
  }
  log('мультитрек: zip ' + blob.size + ' байт разобран за ' + (Date.now() - t0) + ' мс: аудио ' + entries.length + ', пропущено ' + skipped.length + ', ошибок ' + errors.length);
  return { entries, skipped, errors };
}

/* ---------- дубли ---------- */

const sigOf = (list) => list.map((x) => baseName(x.name).toLowerCase() + '|' + (x.size || 0)).sort().join('\n');
// Тот же набор уже есть? Сравнение имён и размеров исходников. → главная запись или null
export function findDuplicate(files, incoming) {
  const sig = sigOf(incoming);
  for (const m of files.list('audio')) {
    if (!m.mt) continue;
    const tr = files.list('audio').filter((r) => r.stem && r.stem.mt && r.stem.src === m.id && !r.stem.added).map((r) => ({ name: r.stem.orig || r.name, size: r.size })); // добавленные вручную в сравнении не участвуют
    if (tr.length && sigOf(tr) === sig) return m;
  }
  return null;
}
export const tracksOf = (files, id) => files.list('audio').filter((r) => r.stem && r.stem.mt && r.stem.src === id).sort((a, b) => (a.stem.order || 0) - (b.stem.order || 0));

/* ---------- WAV (16 бит) для сведения ---------- */

export function wav16(L, R, sr) {
  const n = L.length, data = n * 4, buf = new ArrayBuffer(44 + data), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + data, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, data, true);
  const o = new Int16Array(buf, 44, n * 2);
  for (let i = 0; i < n; i++) {
    const a = Math.max(-1, Math.min(1, L[i])), b = Math.max(-1, Math.min(1, R[i]));
    o[i * 2] = a < 0 ? a * 0x8000 : a * 0x7fff; o[i * 2 + 1] = b < 0 ? b * 0x8000 : b * 0x7fff;
  }
  return new Uint8Array(buf);
}

/* ---------- импорт набора ---------- */

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const slugOf = (s) => String(s).toLowerCase().replace(/[^a-z0-9а-яё]+/gi, '-').replace(/^-+|-+$/g, '') || 'track';

// Сводит накоплением: каждая дорожка — декодировать, прибавить в общий буфер, отпустить. Клик и гид в сведение не идут.
// params: { entries:[{name, blob, size, type?, dur?}], src:'zip'|'files', archive?:string, songId?, folder? }
// deps: { files, decode(blob)→{ch:[Float32Array], sr, dur}, peaks(ch, len)→[], log, onProgress({i,n,name,stage}), signal, onDuplicate(existing)→'replace'|'skip', removeSet(id) }
// → { status:'ok'|'skip'|'cancel'|'fail', id?, n?, failed?:[имена] }
export async function importSet(params, deps) {
  const { entries, src = 'files', archive = null, songId = null, folder = null } = params;
  const { files, decode, peaks = () => [], log = () => {}, onProgress = () => {}, signal = null, onDuplicate = async () => 'replace', removeSet = null, mixSr = 44100, pkv = 0 } = deps;
  const t0 = Date.now(), n = entries.length;
  const dup = findDuplicate(files, entries);
  if (dup) {
    const how = await onDuplicate(dup);
    log('мультитрек: такой набор уже есть («' + dup.name + '»), выбор: ' + how);
    if (how !== 'replace') return { status: 'skip', id: dup.id };
    if (removeSet) await removeSet(dup.id); else for (const r of [...tracksOf(files, dup.id), dup]) await files.remove(r.id);
  }
  const meta = setName(archive, entries.map((e) => e.name));
  const names = stripPrefix(entries.map((e) => baseName(e.name)));
  const mainId = uid(), made = [], failed = [];
  const slugs = new Set();
  const specs = entries.map((e, i) => {
    const label = smartName(names[i] || baseName(e.name)), c = classify(label);
    let slug = slugOf(label), k = 2;
    while (slugs.has(slug)) slug = slugOf(label) + '-' + k++;
    slugs.add(slug);
    return { e, label, c, slug, orig: baseName(e.name) };
  }).sort((a, b) => a.c.order - b.c.order || a.label.localeCompare(b.label, undefined, { numeric: true }));
  specs.forEach((s, i) => { s.order = i; });
  log('мультитрек: старт, способ ' + src + ', дорожек ' + n + ', песня «' + meta.name + '»' + (meta.tempo ? ', ' + meta.tempo + ' bpm' : '') + (meta.key ? ', ' + meta.key : ''));

  let L = null, R = null, len = 0, maxDur = 0, anyMix = 0;
  const grow = (need) => {
    if (L && L.length >= need) return;
    const nl = new Float32Array(need), nr = new Float32Array(need);
    if (L) { nl.set(L); nr.set(R); }
    L = nl; R = nr;
  };
  const undo = async () => { for (const id of made) { try { await files.remove(id); } catch { /* */ } } };
  try {
    for (let i = 0; i < specs.length; i++) {
      if (signal && signal.aborted) { await undo(); log('мультитрек: отменён на ' + i + '/' + n + ', дорожки убраны'); return { status: 'cancel' }; }
      const { e, label, c, slug, order, orig } = specs[i], t1 = Date.now();
      onProgress({ i: i + 1, n, name: label, stage: 'decode' });
      const rec = { id: uid(), name: label, kind: 'audio', songs: songId ? [songId] : [], created: Date.now(), blob: e.blob, type: e.type || e.blob.type || mimeOf(e.name), size: e.size || e.blob.size,
        video: false, stem: { src: mainId, part: 'mt-' + slug, mode: 'mt', mt: true, label, cls: c.cls, order, orig } };
      if (c.pan != null) rec.stem.pan = c.pan;
      if (folder) rec.folder = folder;
      let why = '';
      try {
        const d = await decode(e.blob);
        rec.dur = d.dur;
        const mono = d.ch.length < 2, a = d.ch[0], b = mono ? a : d.ch[1], frames = a.length;
        rec.peaks = peaks([a, b], frames, d.sr);
        if (pkv) rec.pkv = pkv;
        if (c.cls !== 'click' && c.cls !== 'guide') {
          if (d.sr !== mixSr) throw new Error('частота ' + d.sr + ' ≠ ' + mixSr);
          grow(frames); len = Math.max(len, frames); anyMix++;
          for (let k = 0; k < frames; k++) { L[k] += a[k]; R[k] += b[k]; }
        }
        maxDur = Math.max(maxDur, d.dur);
      } catch (err) { why = String(err && err.message || err); failed.push(label); log('мультитрек: дорожка «' + label + '» не разобрана (' + rec.size + ' байт): ' + why + ' — сохранена как есть, без волны и без сведения', 'w'); }
      const ok = await files.add(rec);
      if (!ok) { failed.push(label); log('мультитрек: дорожка «' + label + '» не сохранена в базу (' + rec.size + ' байт)', 'w'); continue; }
      made.push(rec.id);
      log('мультитрек: дорожка ' + (i + 1) + '/' + n + ' «' + label + '» (' + c.cls + '), ' + rec.size + ' байт, ' + (Date.now() - t1) + ' мс' + (why ? ', без сведения' : ''));
    }
    if (signal && signal.aborted) { await undo(); return { status: 'cancel' }; }
    if (!made.length) { log('мультитрек: ни одна дорожка не сохранена', 'e'); return { status: 'fail', failed }; }
    onProgress({ i: n, n, name: meta.name, stage: 'mix' });
    let blob, peaksMain = [];
    if (anyMix && len) {
      let mx = 0;
      for (let k = 0; k < len; k++) { const x = Math.abs(L[k]), y = Math.abs(R[k]); if (x > mx) mx = x; if (y > mx) mx = y; }
      if (mx > 0.98) { const g = 0.98 / mx; for (let k = 0; k < len; k++) { L[k] *= g; R[k] *= g; } } // одно общее усиление: баланс дорожек не трогаем
      peaksMain = peaks([L.subarray(0, len), R.subarray(0, len)], len, mixSr);
      blob = new Blob([wav16(L.subarray(0, len), R.subarray(0, len), mixSr)], { type: 'audio/wav' });
      L = R = null;
    } else {
      // сводить нечего (все дорожки не разобрались или только клик/гид): сведение — первая сохранённая дорожка как есть
      const first = specs.find((s) => made.length && s);
      blob = first.e.blob; log('мультитрек: сведения нет, главная запись играет первую дорожку', 'w');
    }
    const main = { id: mainId, name: meta.name, kind: 'audio', songs: songId ? [songId] : [], created: Date.now(), blob, type: blob.type || 'audio/wav', size: blob.size, video: false,
      dur: len ? len / mixSr : maxDur, peaks: peaksMain, noAuto: true, mt: { n: made.length, at: Date.now(), src } };
    if (pkv) main.pkv = pkv;
    if (meta.tempo) main.mt.tempo = meta.tempo;
    if (meta.key) main.mt.key = meta.key;
    if (meta.pc != null || meta.tempo) main.ana = { pc: meta.pc, minor: !!meta.minor, bpm: meta.tempo ? Math.round(meta.tempo) : null, v: 1, at: Date.now(), from: 'name' };
    if (folder) main.folder = folder;
    if (!(await files.add(main))) { await undo(); log('мультитрек: главная запись не сохранена (' + main.size + ' байт), дорожки убраны', 'e'); return { status: 'fail', failed }; }
    log('мультитрек: готово за ' + (Date.now() - t0) + ' мс: «' + meta.name + '», дорожек ' + made.length + '/' + n + ', сведение ' + main.size + ' байт' + (failed.length ? ', с ошибками: ' + failed.join(', ') : ''));
    return { status: 'ok', id: mainId, n: made.length, failed };
  } catch (err) {
    await undo();
    log('мультитрек: сбой ' + String(err && err.message || err) + ', дорожки убраны', 'e');
    return { status: 'fail', failed, why: String(err && err.message || err) };
  }
}
