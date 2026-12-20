// Папка Melete на устройстве (Android; плагин FolderPlugin): человек выбирает папку (например «Документы/Melete»),
// приложение раскладывает в ней данные и следит за ней в обе стороны:
//   Data/melete-data.json — копия всех данных (песни, занятия, настройки): её можно перенести, заменить и восстановить;
//   Media/ — записи и видео медиатеки; Tabs/ — табы и ноты (Guitar Pro, MusicXML); PDF/ — ноты и книги в PDF;
//   Lyrics/ — тексты с аккордами (ChordPro .cho: {title}, {artist}, {key}, {tempo} и текст с [аккордами]).
// Файлы, положенные в папку (в любую подпапку или прямо в корень), приложение подхватывает: из корня — раскладывает.
// Правка текста песни в файле — переносится в песню, правка в приложении — в файл. Удаление файла из папки ничего
// в приложении не удаляет. Логика без DOM; ввод-вывод — через драйвер (нативный или тестовый).
import { baseName } from './brokencopies.js';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { isDesktop, desktopDriver, desktopSourceDriver } from './desktop.js';
import { log } from './log.js';

export const FAIL_MS = 30 * 60e3;
export const DIRS = { data: 'Data', media: 'Media', tabs: 'Tabs', pdf: 'PDF', lyrics: 'Lyrics' };
export const DATA_FILE = 'Data/melete-data.json';
// Резервные копии с подписью: «Melete 2026-10-15 14-30 — Имя.json»; при синхронизации — автокопия раз в неделю, хранятся свежая и архив по месяцам (backupKeep)
export const BACKUP_DIR = 'Data/Backups', BACKUP_KEEP = 30, BACKUP_MONTHS = 6;
const CHUNK = 768 * 1024;
// Порция записи через мост: 512 КБ (base64 — ~700 КБ строки, лимит сообщения моста Capacitor и память WebView не страдают)
export const PUT_CHUNK = 512 * 1024;

const ext = (n) => ((/\.([^.\\/]+)$/.exec(n || '') || [])[1] || '').toLowerCase();
const MEDIA = ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus', 'flac', 'mp4', 'm4v', 'mov', 'webm', '3gp', 'mkv'];
const TABS = ['gp', 'gp3', 'gp4', 'gp5', 'gpx', 'gp7', 'gp8', 'xml', 'musicxml', 'mxl'];
const LYRICS = ['cho', 'chordpro', 'chopro', 'crd', 'onsong', 'txt', 'pro'];
const MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp', mkv: 'video/x-matroska', pdf: 'application/pdf',
  xml: 'application/vnd.recordare.musicxml+xml', musicxml: 'application/vnd.recordare.musicxml+xml', mxl: 'application/vnd.recordare.musicxml', json: 'application/json' };
export const mimeOf = (name) => MIME[ext(name)] || (LYRICS.includes(ext(name)) ? 'text/plain' : 'application/octet-stream');

// Куда относится файл по имени: 'media' | 'tabs' | 'pdf' | 'lyrics' | null
export function kindOfName(name) {
  const e = ext(name);
  return e === 'pdf' ? 'pdf' : TABS.includes(e) ? 'tabs' : MEDIA.includes(e) ? 'media' : LYRICS.includes(e) ? 'lyrics' : null;
}
// Подпапка для записи файла приложения (files.js): табы и ноты — Tabs или PDF, модули Библии — не выгружаются
export function dirOfRec(r) {
  if (r.kind === 'bible') return null;
  if (r.kind === 'tab') return r.fmt === 'pdf' || r.type === 'application/pdf' || ext(r.name) === 'pdf' ? DIRS.pdf : DIRS.tabs;
  return DIRS.media;
}
// Имя файла для папки: у табов из приложения расширение отрезано при загрузке — вернуть (r.ext, формат, тип)
export function fileNameOf(r) {
  const n = String(r.name || 'file');
  if (kindOfName(n)) return n;
  const e = r.ext || (r.fmt === 'pdf' || r.type === 'application/pdf' ? 'pdf' : /xml/.test(r.type || '') ? 'musicxml' : r.kind === 'tab' ? 'gp' : (/^(audio|video)\/(\w+)/.exec(r.type || '') || [])[2] || 'bin');
  return n + '.' + String(e).replace(/^\./, '').toLowerCase().replace('mpeg', 'mp3').replace('quicktime', 'mov').replace('x-matroska', 'mkv');
}
export const safeName = (s) => String(s || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 120) || 'file';
// Свободное имя в списке занятых: «Имя.ext» → «Имя (2).ext»
export function freeName(name, taken) {
  if (!taken.has(name)) return name;
  const m = /^(.*?)(\.[^.]*)?$/.exec(name);
  for (let i = 2; ; i++) { const n = m[1] + ' (' + i + ')' + (m[2] || ''); if (!taken.has(n)) return n; }
}

// Текст песни для файла (ChordPro): шапка и текст с аккордами
export function songText(s) {
  const head = [['title', s.title], ['artist', s.artist], ['key', s.key], ['tempo', s.targetBpm]].filter(([, v]) => v).map(([k, v]) => '{' + k + ': ' + v + '}');
  return head.join('\n') + '\n\n' + String(s.notes || '').replace(/\r\n?/g, '\n') + '\n';
}
// Короткий отпечаток текста (заметить правку)
export function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + ':' + s.length; }

/* ---------- драйвер: нативный (Android) или компьютер (Tauri, src/core/desktop.js) ---------- */

const Folder = Capacitor.isNativePlatform() ? registerPlugin('Folder') : null;
export const folderAvailable = () => !!Folder || isDesktop();
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => { const b = atob(s), u8 = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i); return u8; };
export const nativeDriver = Folder ? {
  status: () => Folder.status(),
  pick: () => Folder.pick(),
  forget: () => Folder.forget(),
  list: async (dir) => (await Folder.list({ dir })).items || [],
  mkdirs: (dir) => Folder.mkdirs({ dir }),
  read: async (path, offset, length) => { const r = await Folder.read({ path, offset, length }); return { data: unb64(r.data || ''), size: r.size }; },
  write: (path, u8, append, mime, offset) => Folder.write({ path, data: b64(u8), append, mime, offset }),
  // Целый файл за один дескриптор во временный файл и замена целевого после проверки размера (FolderPlugin.putBegin/putChunk/putEnd)
  putFile: async (path, blob, mime, onChunk) => {
    const { token } = await Folder.putBegin({ path, mime, size: blob.size });
    try {
      for (let off = 0; off < blob.size; off += PUT_CHUNK) {
        const part = new Uint8Array(await blob.slice(off, off + PUT_CHUNK).arrayBuffer());
        await Folder.putChunk({ token, data: b64(part), offset: off });
        if (onChunk) onChunk(off + part.length);
      }
      return await Folder.putEnd({ token });
    } catch (e) { try { await Folder.putAbort({ token }); } catch { /* уже закрыта */ } throw e; }
  },
  remove: (path) => Folder.remove({ path }),
} : isDesktop() ? desktopDriver : null;

// Драйвер папки-источника песен (только чтение, slot — имя; см. songsource.js): тот же контракт, своя папка
export const sourceDriver = (slot) => (Folder ? {
  status: () => Folder.status({ slot }),
  pick: () => Folder.pick({ slot }),
  forget: () => Folder.forget({ slot }),
  list: async (dir) => (await Folder.list({ dir, slot })).items || [],
  read: async (path, offset, length) => { const r = await Folder.read({ path, offset, length, slot }); return { data: unb64(r.data || ''), size: r.size }; },
} : isDesktop() ? desktopSourceDriver(slot) : null);

// Прочитать файл целиком (частями) → Uint8Array
export async function readAll(drv, path, size) {
  const parts = [];
  let off = 0, total = size;
  do {
    const r = await drv.read(path, off, CHUNK);
    total = r.size; parts.push(r.data); off += r.data.length;
    if (!r.data.length) break;
  } while (off < total);
  const out = new Uint8Array(off);
  let p = 0; parts.forEach((x) => { out.set(x, p); p += x.length; });
  return out;
}
// Очередь записи по пути: два вызова в один файл не перемешиваются (одна запись — «wt» с начала, другая — в середине:
// файл выходил размером в последнюю часть). Следующая запись идёт после предыдущей, сбой предыдущей её не ломает
const chains = new Map();
export function queueBy(key, fn) {
  const prev = chains.get(key) || Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => {});
  chains.set(key, tail);
  tail.then(() => { if (chains.get(key) === tail) chains.delete(key); });
  return run;
}
export const writeTune = { pauses: [400, 1500] }; // между попытками: до трёх попыток (тесты ставят нули)
const sleep = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
const fg = () => (typeof document !== 'undefined' ? document.visibilityState : '?');
// Ошибка записи с числами для журнала: ожидалось, записано
const cutErr = (path, got, want) => Object.assign(new Error('запись в папку обрезана: ' + path + ' — ' + got + ' из ' + want + ' байт'), { cut: true, got, want });
// Одна попытка. Родной драйвер (put) пишет через временный файл и сам проверяет размер; остальные драйверы — частями с проверкой каждой
async function writeOnce(drv, path, blob, mime) {
  if (drv.putFile) {
    const r = await drv.putFile(path, blob, mime);
    if (r && typeof r.size === 'number' && r.size !== blob.size) throw cutErr(path, r.size, blob.size);
    return;
  }
  if (!blob.size) { await drv.write(path, new Uint8Array(0), false, mime); return; }
  for (let off = 0; off < blob.size; off += CHUNK) {
    const part = new Uint8Array(await blob.slice(off, off + CHUNK).arrayBuffer());
    const r = await drv.write(path, part, off > 0, mime, off);
    // провайдер папки обязан вернуть размер файла: не сошёлся — запись обрезана; битую копию убираем, а не оставляем «похожей» на файл
    if (r && typeof r.size === 'number' && r.size !== off + part.length) {
      try { await drv.remove(path); } catch { /* уже нет */ }
      throw cutErr(path, r.size, off + part.length);
    }
  }
}
// Записать Blob или Uint8Array: по очереди на путь, до трёх попыток с паузой; сбой — в журнал (способ, размер, попытка, фон)
export function writeAll(drv, path, data, mime, { pauses = writeTune.pauses, who = '' } = {}) {
  const blob = data instanceof Blob ? data : new Blob([data]);
  return queueBy(path, async () => {
    const dir = path.slice(0, Math.max(0, path.lastIndexOf('/'))), way = drv.putFile ? 'через временный файл' : 'частями';
    let last = null;
    for (let n = 0; n <= pauses.length; n++) {
      const t0 = Date.now();
      try { await writeOnce(drv, path, blob, mime); if (n) log('folder', 'запись в папку удалась с попытки ' + (n + 1) + ': ' + dir + ' · ' + blob.size + ' байт' + (who ? ' · ' + who : '')); return; }
      catch (e) {
        last = e;
        log('folder', 'запись в папку не удалась (' + (n + 1) + '/' + (pauses.length + 1) + '): ' + dir + '/*.' + ext(path) + ' · ' + way + ' · ожидалось ' + blob.size + ' байт'
          + (e && e.cut ? ', записано ' + e.got : '') + ' · ' + (Date.now() - t0) + ' мс · ' + (fg() === 'visible' ? 'на экране' : 'в фоне') + ' · ' + String((e && e.message) || e).slice(0, 120) + (who ? ' · ' + who : ''), 'w');
        if (n < pauses.length) await sleep(pauses[n]);
      }
    }
    throw Object.assign(last instanceof Error ? last : new Error(String(last)), { attempts: pauses.length + 1 });
  });
}

// Повтор неудачной записи файла: пауза растёт — 30 мин, 1 ч, затем сутки (не каждые 10 секунд и не на каждом запуске);
// изменился размер файла (новая версия) — счёт с начала
export const failWait = (n) => (n <= 1 ? FAIL_MS : n === 2 ? 2 * FAIL_MS : 24 * 3600e3);
export const failHold = (f, size, now = Date.now()) => !!f && f.size === size && now < f.t + failWait(f.n);

/* ---------- синхронизация ---------- */

// mem — что помним о папке (settings.folder): files { recId: путь }, texts { songId: { path, hash, mtime } }, seen { путь: размер }
// api — то, что синхронизация делает в приложении:
//   files() → записи файлов (с blob), addFile(rec), songs() → песни, addSong({ title, artist, key, bpm, notes }) → id,
//   setNotes(id, notes), parseText(name, u8) → { title, artist, key, bpm, notes } | null, backup() → строка JSON;
//   необязательно — что в папку не пишется и из неё не берётся (демо-набор, demo.js): skipFile(rec), skipName(имя),
//   skipSong(песня), skipText(разобранный текст); такие файлы, найденные в папке, удаляются из неё
// → { wrote, read, songs, texts, cleaned }
export async function syncFolder(drv, mem, api, now = Date.now()) {
  const out = { wrote: 0, read: 0, songs: 0, texts: 0, sorted: 0, cleaned: 0 };
  const no = (fn, x) => !!(api[fn] && api[fn](x));
  mem.files ??= {}; mem.texts ??= {}; mem.seen ??= {};
  for (const d of Object.values(DIRS)) await drv.mkdirs(d);
  const ls = {};
  for (const d of ['', ...Object.values(DIRS)]) ls[d] = (await drv.list(d)).filter((x) => !x.dir);
  const at = (path) => { const i = path.lastIndexOf('/'), d = i < 0 ? '' : path.slice(0, i), n = path.slice(i + 1); return (ls[d] || []).find((x) => x.name === n) || null; };
  const taken = (d) => new Set((ls[d] || []).map((x) => x.name));

  // 1. Копия данных — всегда свежая
  await writeAll(drv, DATA_FILE, new TextEncoder().encode(api.backup()), 'application/json');
  // автокопия с подписью — раз в неделю (слово автора 06.11.2026): последней копии 7 дней и больше или копий нет;
  // хранятся свежая и по одной на каждый из 6 последних месяцев (архив) — всего до 7 (backupKeep)
  if (api.by && weekDue((await listBackups(drv)).map((x) => x.name), now)) { await writeBackup(drv, api.backup(), api.by(), now); await pruneBackups(drv); out.backup = true; }

  // 2. Зеркало (слово автора 11.11.2026): медиатека и папка — одно и то же. Удалено в медиатеке — убрать из папки;
  // удалено в папке — убрать из медиатеки; остальное — выгрузить. Защита от потери: если пропало сразу много (папку
  // сменили, доступ потерян, база не прочиталась) — ничего не удаляется, только в журнал (out.held)
  // Дорожки (stem) в папку не пишутся (решение 03.12.2026): их можно посчитать заново, а копии по 5–30 МБ каждая плодили «(N)»-двойники
  // и возвращались в медиатеку новыми записями. Ушедшие в папку раньше — убираем оттуда (только свои, по карте mem.files)
  for (const r of api.files()) {
    if (!r.stem || !mem.files[r.id]) continue;
    const path = mem.files[r.id];
    try { if (at(path)) { await drv.remove(path); out.cleaned++; const i = path.lastIndexOf('/'), d = path.slice(0, i); ls[d] = (ls[d] || []).filter((x) => x.name !== path.slice(i + 1)); } delete mem.files[r.id]; delete mem.seen[path]; out.stemsOut = (out.stemsOut || 0) + 1; } catch { /* останется, повтор в следующий раз */ }
  }
  const recs = api.files().filter((r) => r.blob && !r.stem && dirOfRec(r) && !no('skipFile', r));
  const ids = new Set(api.files().map((r) => r.id));
  const goneApp = Object.keys(mem.files).filter((id) => !ids.has(id));
  let goneDir = recs.filter((r) => mem.files[r.id] && !at(mem.files[r.id]));
  // пустая сторона целиком (в подпапках нет ни одного файла; в приложении нет ни одной записи) — это «недоступно»
  // (вынута карта, отозван доступ, база не прочиталась), а не «человек удалил»: при 1–3 файлах иначе не отличить
  const mapped0 = Object.keys(mem.files).length, risky = (n, empty) => n > 0 && (empty || (n > 3 && n > mapped0 / 2));
  const dirsOf = new Set(Object.values(mem.files).map((x) => x.slice(0, Math.max(0, x.lastIndexOf('/')))));
  const dirEmpty = [...dirsOf].every((d) => !(ls[d] || []).length), appEmpty = ids.size === 0;
  // подпапка, где были наши файлы, а теперь пусто целиком (отозван доступ к ней, сбой чтения) — тоже «недоступно»:
  // её файлы не удаляются из медиатеки (аудит 13.11.2026: при 1–3 файлах порог ниже не срабатывал)
  const dirOfPath = (x) => x.slice(0, Math.max(0, x.lastIndexOf('/'))), emptyD = new Set([...dirsOf].filter((d) => !(ls[d] || []).length));
  const heldDir = goneDir.filter((r) => emptyD.has(dirOfPath(mem.files[r.id])));
  if (!dirEmpty && heldDir.length) goneDir = goneDir.filter((r) => !heldDir.includes(r));
  out.removedDir = 0; out.removedApp = 0;
  if (api.removeFile && risky(goneApp.length, appEmpty)) out.held = 'app:' + goneApp.length;
  else if (api.removeFile) for (const id of goneApp) { const path = mem.files[id]; try { if (at(path)) { await drv.remove(path); out.removedDir++; const i = path.lastIndexOf('/'), d = path.slice(0, i); ls[d] = (ls[d] || []).filter((x) => x.name !== path.slice(i + 1)); } } catch (e) { out.rmFail = (out.rmFail || 0) + 1; continue; /* не удалился — запись о пути остаётся, повтор в следующий раз; иначе файл осиротеет и вернётся в медиатеку новой записью */ } delete mem.files[id]; delete mem.seen[path]; }
  if (api.removeFile && !dirEmpty && heldDir.length) out.held = (out.held ? out.held + ', ' : '') + 'folder-dir:' + heldDir.length;
  if (api.removeFile && risky(goneDir.length, dirEmpty)) out.held = (out.held ? out.held + ', ' : '') + 'folder:' + goneDir.length;
  else if (api.removeFile) for (const r of goneDir) { delete mem.seen[mem.files[r.id]]; delete mem.files[r.id]; await api.removeFile(r.id); r.gone = true; out.removedApp++; }
  if (mem.mfail) for (const id of Object.keys(mem.mfail)) if (!ids.has(id)) delete mem.mfail[id];
  const known = new Set(recs.filter((r) => !r.gone).flatMap((r) => [r.name + '|' + (r.size || r.blob.size), fileNameOf(r) + '|' + (r.size || r.blob.size), baseName(fileNameOf(r)) + '|' + (r.size || r.blob.size)]));
  for (const r of recs) {
    if (r.gone) continue;
    if (mem.files[r.id] && (!api.removeFile || at(mem.files[r.id]))) continue; // на месте; нет файла, а удаление придержано — выгрузится заново
    // размер — только самого файла (r.size мог отстать от blob: тогда «тот же» файл не узнавался и писался заново как «Имя (N)»)
    const d = dirOfRec(r), fn = safeName(fileNameOf(r)), same = (ls[d] || []).find((x) => x.name === fn && x.size === r.blob.size);
    // обрезанная прошлой сборкой копия нашего же файла (ровно одна часть, 768 КБ, а файл больше) — перезаписать, а не плодить «(1)»
    const cut = !same && r.blob.size > CHUNK && (ls[d] || []).find((x) => x.name === fn && x.size === CHUNK);
    const name = same ? same.name : cut ? cut.name : freeName(fn, taken(d)), path = d + '/' + name;
    if (!same) {
      // сбой записи одного файла не валит всю синхронизацию (тексты, приём файлов идут дальше) и не повторяется на каждом запуске: пауза растёт (failWait)
      mem.mfail ??= {};
      const size = r.size || r.blob.size, f0 = mem.mfail[r.id];
      if (failHold(f0, size, now)) { out.waiting = (out.waiting || 0) + 1; continue; }
      try { await writeAll(drv, path, r.blob, r.type || mimeOf(name), { who: r.id }); }
      catch (e) {
        const n = f0 && f0.size === size ? f0.n + 1 : 1;
        mem.mfail[r.id] = { n, t: now, size, why: String((e && e.message) || e).slice(0, 160), shown: !!(f0 && f0.size === size && f0.shown) };
        (out.failedFiles ||= []).push({ id: r.id, n, size, why: mem.mfail[r.id].why, next: failWait(n), first: !mem.mfail[r.id].shown });
        mem.mfail[r.id].shown = true;
        continue;
      }
      delete mem.mfail[r.id];
      if (cut) cut.size = r.blob.size; else (ls[d] ||= []).push({ name, size: r.blob.size, mtime: now });
      out.wrote++;
      if (cut) out.healed = (out.healed || 0) + 1;
    }
    mem.files[r.id] = path; mem.seen[path] = r.blob.size;
    // запомнить сразу, не в конце: синхронизацию могут оборвать (фон, сбой на следующем шаге), и тогда видео, уже лежащее в папке, писалось бы ещё раз
    if (api.persist) { try { api.persist(mem); } catch { /* без памяти — узнаем по имени и размеру */ } }
  }

  const recNames = new Set(api.files().filter((r) => !r.gone && r.blob).map((r) => baseName(safeName(fileNameOf(r)))));
  // Двойник «Имя (N).ext» не берём и тогда, когда запись с таким именем (без счётчика и расширения) уже есть, даже если размер или расширение другие (звуки пульта «Смех (3).mp3» возвращались в медиатеку, слово автора 03.12.2026)
  const stemOf = (n) => baseName(n).replace(/\.[^./]*$/, '').toLowerCase();
  const recStems = new Set(api.files().map((r) => stemOf(safeName(fileNameOf(r)))));
  const bigNames = new Set(recs.filter((r) => !r.gone && r.blob.size > CHUNK).map((r) => baseName(safeName(fileNameOf(r)))));
  // 3. Новые файлы в папке → приложение. Из корня — ещё и раскладываются по подпапкам
  const mapped = new Set(Object.values(mem.files));
  for (const d of ['', DIRS.media, DIRS.tabs, DIRS.pdf]) {
    for (const f of ls[d] || []) {
      const kind = kindOfName(f.name), path = (d ? d + '/' : '') + f.name;
      if (!kind || kind === 'lyrics' || mapped.has(path)) continue;
      // Копии-двойники и обрезки в медиатеку не берём никогда (слово автора 03.12.2026: «обрезков не должно быть нигде»):
      // имя со счётчиком «(N)», а файл без счётчика уже есть (в папке или в медиатеке), либо ровно одна часть (768 КБ) при большом файле с тем же именем.
      // Ровно 768 КБ со счётчиком или рядом с полным — это остаток старой обрезанной записи: убираем из папки, чтобы не лежал.
      {
        const bn = baseName(f.name), isCounted = bn !== f.name, baseInDir = (ls[d] || []).some((x) => x.name === bn) || known.has(bn + '|' + f.size) || recNames.has(bn) || (bn !== f.name && recStems.has(stemOf(f.name)));
        const stub = f.size === CHUNK && (isCounted || bigNames.has(bn));
        if (stub || (isCounted && baseInDir)) {
          if (stub && (isCounted || baseInDir)) { try { await drv.remove(path); out.cleaned++; out.stubs = (out.stubs || 0) + 1; } catch { /* останется — не берём */ } }
          else {
            // двойник «Имя (N).ext» ровно того же размера рядом с нашим файлом (он в карте mem.files) — наш же лишний слепок: убираем из папки,
            // чтобы мёртвым грузом не копился (видны в галерее телефона). Размер другой или основной файл не наш — не трогаем
            const baseP = (d ? d + '/' : '') + bn, twin = isCounted && mapped.has(baseP) && (ls[d] || []).some((x) => x.name === bn && x.size === f.size);
            if (twin) { try { await drv.remove(path); out.cleaned++; out.twins = (out.twins || 0) + 1; delete mem.seen[path]; } catch { out.dups = (out.dups || 0) + 1; } }
            else out.dups = (out.dups || 0) + 1;
          }
          continue;
        }
      }
      if (no('skipName', f.name)) { try { await drv.remove(path); out.cleaned++; } catch { /* уже нет */ } delete mem.seen[path]; continue; }
      if (d && mem.seen[path] === f.size) continue;
      const rec = known.has(f.name + '|' + f.size) || known.has(baseName(f.name) + '|' + f.size) ? null : { name: f.name, size: f.size, type: mimeOf(f.name), kind: kind === 'media' ? 'audio' : 'tab', ...(kind === 'pdf' ? { fmt: 'pdf' } : kind === 'tabs' ? { fmt: 'score' } : {}), songs: [], created: now };
      let u8 = null;
      if (rec || !d) u8 = await readAll(drv, path, f.size);
      if (rec) {
        rec.blob = new Blob([u8], { type: rec.type }); rec.id = await api.addFile(rec);
        // база не приняла — не помечать прочитанным и не переносить: при следующей сверке файл прочтётся снова (20.12.2026)
        if (!rec.id) { out.failed = (out.failed || 0) + 1; continue; }
        known.add(f.name + '|' + f.size); out.read++;
      }
      let dest = path;
      if (!d) { // из корня — в свою подпапку
        const sub = DIRS[kind], name = freeName(f.name, taken(sub));
        dest = sub + '/' + name;
        await writeAll(drv, dest, u8, rec ? rec.type : mimeOf(f.name));
        (ls[sub] ||= []).push({ name, size: f.size, mtime: now });
        await drv.remove(path);
        out.sorted++;
      }
      if (rec && rec.id) mem.files[rec.id] = dest;
      mem.seen[dest] = f.size;
    }
  }

  // 4. Тексты песен ⇄ Lyrics/ (время правки файла — всегда по часам папки: после записи перечитывается)
  const songs = api.songs(), byPath = {}, wroteText = new Set(), live = new Set(songs.map((s) => s.id));
  Object.entries(mem.texts).forEach(([id, x]) => { byPath[x.path] = id; });
  for (const s of songs) {
    if (no('skipSong', s)) { const m = mem.texts[s.id]; if (m) { try { await drv.remove(m.path); out.cleaned++; } catch { /* уже нет */ } delete byPath[m.path]; delete mem.texts[s.id]; } continue; }
    if (!String(s.notes || '').trim()) continue;
    const m = mem.texts[s.id], text = songText(s), h = hash(text);
    const f = m && at(m.path);
    if (m && f && f.mtime > (m.mtime || 0) + 1000 && f.size !== undefined) {
      // файл менялся после прошлой синхронизации — его текст в песню
      const u8 = await readAll(drv, m.path, f.size), p = api.parseText(m.path, u8);
      if (p && p.notes != null && hash(songText({ ...s, notes: p.notes })) !== h) { api.setNotes(s.id, p.notes); out.texts++; }
      mem.texts[s.id] = { path: m.path, hash: hash(songText({ ...s, notes: p ? p.notes : s.notes })), mtime: f.mtime };
      continue;
    }
    if (m && f && m.hash === h) continue; // без изменений
    // сбой записи одной песни не должен валить всю синхронизацию и повторяться каждые 10 секунд: пропускаем её на 30 минут, остальное идёт
    mem.fail ??= {};
    if (mem.fail[s.id] && now - mem.fail[s.id] < FAIL_MS) continue;
    const path = m ? m.path : DIRS.lyrics + '/' + freeName(safeName(s.title + (s.artist ? ' — ' + s.artist : '')) + '.cho', taken(DIRS.lyrics));
    try { await writeAll(drv, path, new TextEncoder().encode(text), 'text/plain'); }
    catch (e) { mem.fail[s.id] = now; (out.failed ||= []).push(String((e && e.message) || e).slice(0, 160)); continue; }
    delete mem.fail[s.id];
    const name = path.slice(path.lastIndexOf('/') + 1), cur = (ls[DIRS.lyrics] ||= []).find((x) => x.name === name);
    if (cur) cur.mtime = now; else ls[DIRS.lyrics].push({ name, size: text.length, mtime: now });
    mem.texts[s.id] = { path, hash: h, mtime: now };
    byPath[path] = s.id;
    wroteText.add(s.id);
    out.wrote++;
  }
  // текстовые файлы, которых нет у песен (положены человеком, в Lyrics или в корне) — новые песни
  for (const d of [DIRS.lyrics, '']) {
    for (const f of ls[d] || []) {
      const path = (d ? d + '/' : '') + f.name;
      if (kindOfName(f.name) !== 'lyrics' || (d === '' && /^readme/i.test(f.name))) continue;
      const owner = byPath[path];
      if (owner && (!api.skipText || live.has(owner))) continue;
      const u8 = await readAll(drv, path, f.size), p = api.parseText(f.name, u8);
      if (owner) { if (p && no('skipText', p)) { try { await drv.remove(path); out.cleaned++; } catch { /* уже нет */ } delete mem.texts[owner]; } continue; } // песни уже нет: копия демо — убрать
      if (!p || !(p.title || p.notes)) continue;
      if (no('skipText', p)) { try { await drv.remove(path); out.cleaned++; } catch { /* уже нет */ } continue; } // копия демо-песни
      const id = api.addSong(p);
      if (mem.texts[id]) continue; // такая песня уже связана с другим файлом — лишний файл не трогаем и песню не дублируем
      let dest = path;
      if (!d) { const name = freeName(f.name, taken(DIRS.lyrics)); dest = DIRS.lyrics + '/' + name; await writeAll(drv, dest, u8, 'text/plain'); (ls[DIRS.lyrics] ||= []).push({ name, size: f.size, mtime: now }); await drv.remove(path); out.sorted++; }
      mem.texts[id] = { path: dest, hash: '', mtime: now };
      wroteText.add(id);
      byPath[dest] = id;
      out.songs++;
    }
  }
  if (wroteText.size) {
    const fresh = await drv.list(DIRS.lyrics);
    wroteText.forEach((id) => { const m = mem.texts[id], n = m.path.slice(m.path.lastIndexOf('/') + 1), f = fresh.find((x) => x.name === n); if (f) m.mtime = f.mtime; });
  }
  mem.last = now;
  return out;
}

/* ---------- резервные копии с подписью ---------- */

const p2 = (n) => String(n).padStart(2, '0');
const dayOf = (at) => { const d = new Date(at); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
// Имя файла копии: дата и время сохранения и кто сохранил
export function backupName(by, at = Date.now()) {
  const d = new Date(at), who = safeName(by || '').slice(0, 40);
  return 'Melete ' + dayOf(at) + ' ' + p2(d.getHours()) + '-' + p2(d.getMinutes()) + (by && who !== 'file' ? ' — ' + who : '') + '.json';
}
const isCopy = (n) => /^Melete \d{4}-\d\d-\d\d.*\.json$/i.test(n);
// Копии в папке, новые сверху: [{ name, size, mtime }]
export async function listBackups(drv) {
  try { return (await drv.list(BACKUP_DIR)).filter((x) => !x.dir && isCopy(x.name)).sort((a, b) => (a.name < b.name ? 1 : -1)); } catch { return []; }
}
// Сохранить копию (text — JSON с подписью) → имя файла
export async function writeBackup(drv, text, by, at = Date.now()) {
  await drv.mkdirs(BACKUP_DIR);
  const name = freeName(backupName(by, at), new Set((await listBackups(drv)).map((x) => x.name)));
  await writeAll(drv, BACKUP_DIR + '/' + name, new TextEncoder().encode(text), 'application/json');
  return name;
}
// Пора ли недельная копия: names — имена копий; самая свежая — 7 дней назад и раньше
export function weekDue(names, now = Date.now()) {
  const days = names.map(dateOf).filter(Boolean);
  if (!days.length) return true;
  const last = days.sort().pop();
  return dayOf(now) >= dayOf(Date.parse(last + 'T12:00:00') + 7 * 86400000);
}
const dateOf = (n) => (/^Melete (\d{4}-\d\d-\d\d)/i.exec(n) || [])[1] || '';
// Какие копии оставить: самую свежую и самую раннюю в каждом из months последних месяцев (архив по месяцам)
export function backupKeep(names, months = BACKUP_MONTHS) {
  const sorted = names.filter(dateOf).sort().reverse(), keep = new Set(sorted.slice(0, 1)), seen = [];
  for (const n of sorted) { const m = dateOf(n).slice(0, 7); if (!seen.includes(m)) seen.push(m); }
  seen.slice(0, months).forEach((m) => { const first = sorted.filter((n) => dateOf(n).startsWith(m)).pop(); if (first) keep.add(first); });
  return keep;
}
// Старые копии — удалить: keep — сколько свежих оставить (число) или по плану недели и месяцев (по умолчанию)
export async function pruneBackups(drv, keep = null) {
  const all = await listBackups(drv), plan = keep == null ? backupKeep(all.map((x) => x.name)) : null;
  const old = plan ? all.filter((x) => !plan.has(x.name)) : all.slice(keep);
  for (const f of old) { try { await drv.remove(BACKUP_DIR + '/' + f.name); } catch { /* уже нет */ } }
  return old.length;
}
// Прочитать копию по имени → объект
export async function readBackupFile(drv, name) {
  const f = (await listBackups(drv)).find((x) => x.name === name);
  if (!f) return null;
  return JSON.parse(new TextDecoder().decode(await readAll(drv, BACKUP_DIR + '/' + name, f.size)));
}

// Прочитать копию данных из папки → объект (для «Восстановить из папки»)
export async function readBackup(drv) {
  const f = (await drv.list(DIRS.data)).find((x) => x.name === 'melete-data.json');
  if (!f) return null;
  return JSON.parse(new TextDecoder().decode(await readAll(drv, DATA_FILE, f.size)));
}
