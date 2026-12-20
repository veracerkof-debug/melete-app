// Папка Melete в приложении: когда синхронизировать и что делать с находками (логика — src/core/folder.js).
// Синхронизация — при запуске, при возвращении в приложение и через несколько секунд после изменений.
// Память о папке (какие файлы уже выгружены, тексты песен) — на этом устройстве (localStorage), не в копии данных.
import { folderAvailable, nativeDriver, syncFolder, readBackup, listBackups, writeBackup, readBackupFile } from './folder.js';
import { backupText, backupBy } from './backup.js';
import { fromChordPro } from './songimport.js';
import { saveSong, emptySong } from './library.js';
import { normKey } from './share.js';
import { uid } from './time.js';
import { isDemoFile, isDemoName, isDemoSong, isDemoText } from './demo.js';
import { CORE_DICTS, loadAllLangs } from '../i18n/index.js';
import { log, logErr } from './log.js';
import { junkCopies } from './brokencopies.js';
import { toast } from '../ui/index.js';
import { t } from '../i18n/index.js';

const KEY = 'practice.v1.folder';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const keep = (m) => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* без памяти — выгрузит заново */ } };

export function initFolder(app) {
  const avail = folderAvailable();
  let heldTold = -1; let busy = false, stuck = 0, timer = 0, state = { ok: false, name: '' }, last = 0;
  const subs = new Set(), emit = () => subs.forEach((fn) => fn());
  const st = () => app.store.state.settings;

  const api = {
    files: () => [...app.files.list('audio'), ...app.files.list('tab')],
    // база не приняла файл (нет места, сбой) — null: папка не помечает его прочитанным и прочтёт снова при следующей сверке (20.12.2026)
    addFile: async (r) => { r.id = 'fd' + uid(); if ((await app.files.add(r)) === false) { log('folder', 'папка: файл не лёг в базу, прочитаю снова при следующей сверке · ' + String(r.name || '').slice(0, 40), 'w'); return null; } return r.id; },
    // зеркало: файл удалили в папке — и из медиатеки (с её дорожками и форматами — они тоже в папке и уйдут следом)
    removeFile: (id) => app.files.remove(id),
    persist: keep,
    songs: () => app.store.songs(),
    // Файл песни из папки, у которой уже есть такая же песня (название и исполнитель), новой песни не создаёт — привязывается к имеющейся: от дублей при повторном чтении папки
    addSong: (p) => { const nm = (x) => String(x || '').trim().toLowerCase(), same = app.store.songs().find((x) => nm(x.title) === nm(p.title || 'Melete') && (nm(x.artist) === nm(p.artist) || !nm(p.artist) || !nm(x.artist))); if (same) return same.id; return saveSong(app.store, null, { ...emptySong(st()), title: p.title || 'Melete', artist: p.artist || '', key: normKey(p.key), targetBpm: p.bpm || '', notes: p.notes || '' }); }, // исполнитель в файле мог не сохраниться — тогда совпадения по названию достаточно
    setNotes: (id, notes) => { const s = app.store.songById(id); if (!s) return; s.notes = notes; s.updatedAt = app.store.now(); app.store.save(); },
    parseText: (name, u8) => { try { return fromChordPro(new TextDecoder().decode(u8).replace(/^﻿/, ''), name); } catch { return null; } },
    backup: () => backupText(app),
    by: () => backupBy(app),
    // демо-набор в папку не пишется и из неё не берётся; найденные в папке копии демо — удаляются (demo.js)
    skipFile: (r) => isDemoFile(r, CORE_DICTS),
    skipName: (n) => isDemoName(n, CORE_DICTS),
    skipSong: (s) => isDemoSong(s),
    skipText: (p) => isDemoText(p.title, p.notes),
  };

  async function status() {
    if (!avail) return state;
    try { const r = await nativeDriver.status(); state = { ok: !!r.ok, name: r.name || '' }; } catch { state = { ok: false, name: '' }; }
    emit();
    return state;
  }

  async function sync() {
    await loadAllLangs(); // демо-файлы на любом языке — мимо папки
    if (!avail || busy) return null;
    busy = true; // занято сразу, до первого await: иначе две синхронизации (запуск + возврат в приложение) шли бы разом и писали один файл вдвоём
    if (!state.ok && !(await status()).ok) { busy = false; emit(); return null; }
    emit();
    try {
      const mem = load(), r = await syncFolder(nativeDriver, mem, app.files.noDb ? { ...api, removeFile: null } : api); // без базы — без удалений
      keep(mem); last = Date.now();
      // Остатки прежних сборок (обрезки 768 КБ и копии-двойники со счётчиком) — насовсем и без вопросов, одной пачкой (слово автора 03.12.2026)
      try { const bad = junkCopies(app.files.list('audio')); if (bad.length) { await app.files.removeMany(bad.map((x) => x.id)); log('folder', 'остатки прежних сборок убраны из медиатеки: ' + bad.length + ' (обрезки и копии-двойники)'); } } catch (e) { logErr('folder', e); }
      if (r.stubs || r.dups || r.rmFail) log('folder', 'папка: обрезков убрано ' + (r.stubs || 0) + ', двойников не принято ' + (r.dups || 0) + (r.rmFail ? ', не удалилось из папки ' + r.rmFail : ''), r.rmFail ? 'w' : 'i');
      if (r.wrote || r.read || r.songs || r.texts || r.sorted || r.cleaned || r.removedDir || r.removedApp) log('folder', 'синхронизация: выгружено ' + r.wrote + ', принято файлов ' + r.read + ', песен ' + r.songs + ', текстов ' + r.texts + ', разложено ' + r.sorted + ', убрано демо ' + r.cleaned + ', удалено из папки ' + r.removedDir + ', из медиатеки ' + r.removedApp);
      if (r.healed) log('folder', 'перезаписано обрезанных копий файлов: ' + r.healed + ' (остались от прежней сборки)', 'w');
      if (r.failedFiles) {
        r.failedFiles.forEach((f) => log('folder', 'файл не записан в папку: ' + f.id + ' · ' + f.size + ' байт · попыток подряд ' + f.n + ' · следующая через ' + Math.round(f.next / 60e3) + ' мин · ' + f.why, 'w'));
        stuck = r.failedFiles.length;
        if (r.failedFiles.some((f) => f.first)) { try { toast(t('folder.stuck', { n: r.failedFiles.length })); } catch { /* без плашки */ } } // один раз на файл, не на каждый повтор
      } else if (r.waiting) stuck = r.waiting; else stuck = 0;
      if (r.waiting) log('folder', 'в папку ждут повтора: ' + r.waiting + ' файл(ов) (пауза после сбоя записи)');
      if (r.failed) log('folder', 'текст песни не записан в папку, повтор через 30 минут: ' + r.failed[0], 'w');
      if (!r.held) heldTold = -1; // сообщать об одном и том же «придержано» один раз, а не при каждом проходе (отчёт 19.12: 260 повторов закрыли журнал)
      else if (r.held !== heldTold) { heldTold = r.held; log('folder', 'зеркало придержано — пропало сразу много или все файлы (' + r.held + '): ничего не удалено; если так и задумано — удалить вручную', 'w'); }
      if ((r.read || r.songs || r.texts || r.removedApp) && app.render && !app.openTool) app.render();
      return r;
    } catch (e) { logErr('folder', e); return null; }
    finally { busy = false; emit(); }
  }
  const schedule = (ms = 8000) => { if (!avail) return; clearTimeout(timer); timer = setTimeout(sync, ms); };

  const folder = {
    available: avail,
    get state() { return state; },
    get busy() { return busy; },
    get stuck() { return stuck; }, // файлов, что не записались в папку и ждут повтора (состояние «ждёт»)
    get last() { return last; },
    subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn); },
    status, sync, schedule,
    // выбрать папку (системный выбор) и сразу разложить данные
    async pick() {
      if (!avail) return false;
      try { const r = await nativeDriver.pick(); state = { ok: !!r.ok, name: r.name || '' }; } catch { return false; }
      keep({}); // новая папка — выгружается заново
      emit();
      await sync();
      return true;
    },
    // убрать из папки копии файлов (id записей) и тексты песен (id песен) — например, демо-набора
    async drop({ files = [], songs = [] } = {}) {
      const mem = load();
      let n = 0;
      const rm = async (path) => { if (!avail || !state.ok) return; try { await nativeDriver.remove(path); n++; } catch { /* уже нет */ } };
      for (const id of files) { const path = mem.files && mem.files[id]; if (path) { await rm(path); delete mem.files[id]; if (mem.seen) delete mem.seen[path]; } }
      for (const id of songs) { const m = mem.texts && mem.texts[id]; if (m) { await rm(m.path); delete mem.texts[id]; } }
      keep(mem);
      return n;
    },
    // копии с подписью в Data/Backups: список, сохранить сейчас, загрузить (слиянием)
    async backups() { if (!avail || !state.ok) return []; return listBackups(nativeDriver); },
    async saveBackup(text = null) { if (!avail || !state.ok) return null; try { return await writeBackup(nativeDriver, text || backupText(app), backupBy(app)); } catch (e) { logErr('folder', e); return null; } },
    // Прочитать копию из папки (для выбора частей) → объект или null
    readFile: (name) => readBackupFile(nativeDriver, name),
    async restoreFile(name) { const p = await readBackupFile(nativeDriver, name); if (!p) return null; return app.store.importBackup(p); },
    async forget() { if (!avail) return; try { await nativeDriver.forget(); } catch { /* уже нет */ } keep({}); state = { ok: false, name: '' }; emit(); },
    // данные из папки (Data/melete-data.json) — слиянием с текущими, как «Загрузить копию»
    async restore() {
      const p = await readBackup(nativeDriver);
      if (!p) return null;
      return app.store.importBackup(p);
    },
  };

  if (avail) {
    status().then((s) => { if (s.ok) app.files.ready.then(() => schedule(3000)); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.ok && Date.now() - last > 60000) schedule(1500); });
    app.files.subscribe(() => { if (state.ok) schedule(3000); }); // зеркало: правка медиатеки — в папку через пару секунд
    app.store.subscribe(() => { if (state.ok) schedule(15000); });
  }
  return folder;
}
