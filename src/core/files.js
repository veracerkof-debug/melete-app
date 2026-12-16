// Файлы пользователя (аудио, табулатуры) — только на этом устройстве, в IndexedDB.
// База и формат записей — как в прототипе: practice-audio / tracks, { id, name, size, type, songs[], created, blob, kind?, peaks?, dur? }.
// kind: 'tab' — табулатура, 'bible' — модуль Библии (MyBible, SQLite), 'midi' — игра в инструменте (.mid; tool, take),
// 'daw' — проект чужой студии (.als, .rpp, .flp; fmt), 'photo' — фото из заметки блокнота (nb — страница), иначе аудио.

const DB = 'practice-audio', STORE = 'tracks';

// onWriteFail(e, rec) — файл не лёг в базу (нет места): сказать человеку, файл живёт только до закрытия.
// onError(op, e, rec) — любая другая ошибка базы (op: 'open' | 'add' | 'save' | 'remove'): в журнал, не молча —
// иначе пропадают результаты разбора (тональность, дорожки), а удалённый файл возвращается после перезапуска
// Нет места: имя ошибки по стандарту и старое имя Firefox (коды 22 / 1014)
export const isQuota = (e) => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);

export function createFiles({ indexedDB = globalThis.indexedDB, onWriteFail = () => {}, onError = () => {} } = {}) {
  let dbP = null;
  const all = [], subs = new Set();
  const emit = () => subs.forEach((fn) => fn());

  const open = () => dbP || (dbP = new Promise((res, rej) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => {
        const db = r.result;
        // соединение закрыли снаружи (Android убрал приложение в фон, смена версии) — забыть его, следующая операция откроет новое;
        // иначе «мёртвое» соединение оставалось навсегда и каждая запись падала с InvalidStateError (отчёт 22.11.2026, час записи)
        db.onclose = () => { if (dbP) dbP = null; };
        db.onversionchange = () => { try { db.close(); } catch { /* уже */ } dbP = null; };
        res(db);
      };
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('база файлов занята другой вкладкой')); // иначе обещание висело бы без конца
    } catch (e) { rej(e); }
  }));

  const tx = (mode, op, again = true) => open().then((d) => new Promise((res, rej) => {
    const t = d.transaction(STORE, mode), rq = op(t.objectStore(STORE));
    t.oncomplete = () => res(rq && rq.result);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  })).catch((e) => {
    // соединение умерло (InvalidStateError: закрывается или закрыто) — открыть заново и повторить один раз: запись не теряется
    if (again && e && e.name === 'InvalidStateError') { dbP = null; return tx(mode, op, false); }
    throw e;
  });

  // Поля, которые не сохраняем (служебные, на время работы)
  const clean = (r) => { const c = { ...r }; delete c._busy; delete c.unsaved; return c; };

  // Пачка записей одной транзакцией (корзина, возврат): раньше шла по одной — 2–3 записи в секунду на сотнях файлов (отчёт 03.12.2026)
  const putMany = (recs) => (recs.length ? tx('readwrite', (st) => { recs.forEach((r) => st.put(clean(r))); }).catch((e) => { if (isQuota(e)) onWriteFail(e, recs[0]); else onError('save', e, recs[0]); }) : Promise.resolve());
  const delMany = (ids) => (ids.length ? tx('readwrite', (st) => { ids.forEach((id) => st.delete(id)); }).catch((e) => onError('remove', e, { id: ids[0] })) : Promise.resolve());
  const files = {
    noDb: false, // хранилище недоступно — файлы живут до перезагрузки
    ready: tx('readonly', (st) => st.getAll())
      .then((r) => { all.push(...(r || [])); emit(); })
      .catch((e) => { files.noDb = true; onError('open', e, null); }),

    // kind: 'audio' | 'tab' | 'bible' (модули Библии MyBible) | 'midi' | 'daw' | 'photo' (фото блокнота: в медиатеке и обмене не участвует); у аудио в старых записях вида нет
    list: (kind) => all.filter((r) => !r.trash && (kind === 'tab' || kind === 'bible' || kind === 'midi' || kind === 'daw' || kind === 'photo' ? r.kind === kind : !r.kind || r.kind === 'audio')),
    get: (id) => all.find((r) => r.id === id && !r.trash),
    // Корзина (слово автора 01.12.2026): удалённое человеком хранится неделю и возвращается; запись остаётся в базе с меткой trash,
    // из списков, синхронизации и зеркала папки она пропадает. by — запись, с которой удалили (дорожки и форматы уходят и возвращаются вместе)
    trashed: () => all.filter((r) => r.trash).sort((a, b) => b.trash.at - a.trash.at),
    async trash(ids, by = null, at = Date.now()) {
      const list = [].concat(ids), n = [];
      for (const id of list) {
        const r = all.find((x) => x.id === id && !x.trash);
        if (!r) continue;
        r.trash = { at, by: by || (list.length === 1 ? id : null) };
        n.push(r);
      }
      emit();
      await putMany(n);
      return n.length;
    },
    async restore(ids) {
      const list = [].concat(ids), n = [];
      for (const id of list) { const r = all.find((x) => x.id === id && x.trash); if (r) { delete r.trash; n.push(r); } }
      emit();
      await putMany(n);
      return n.length;
    },
    // Насовсем: заданные записи из корзины или всё, что пролежало дольше maxAge мс
    async purge({ ids = null, maxAge = null, now = Date.now() } = {}) {
      const dead = all.filter((r) => r.trash && ((ids && ids.includes(r.id)) || (!ids && (maxAge == null || now - r.trash.at >= maxAge))));
      await files.removeMany(dead.map((r) => r.id));
      return dead.length;
    },

    async add(rec) {
      // тот же id уже есть (повтор после сбоя, восстановленная запись) — заменить, а не дублировать: иначе get(id)
      // отдаёт старую, а remove(id) убирает одну из двух
      const i = all.findIndex((r) => r.id === rec.id);
      if (i >= 0) all[i] = rec; else all.push(rec);
      emit();
      try { await tx('readwrite', (st) => st.put(clean(rec))); return true; }
      catch (e) { const full = isQuota(e); if (full) { rec.unsaved = true; onWriteFail(e, rec); } else { rec.unsaved = true; files.noDb = true; onError('add', e, rec); } return false; }
    },
    // Перечитать файл из базы: выбранный на Android файл (content://) часто нельзя читать с середины,
    // а сохранённая копия — обычный файл на диске; true — получилось
    async reread(rec) {
      try {
        const r = await tx('readonly', (st) => st.get(rec.id));
        if (r && r.blob && r.blob.size === rec.blob.size) { rec.blob = r.blob; return true; }
      } catch (e) { onError('reread', e, rec); /* остаётся исходный */ }
      return false;
    },
    // Сохранить изменения записи (имя, привязки к песням, волна)
    save(rec) { emit(); return tx('readwrite', (st) => st.put(clean(rec))).catch((e) => { if (isQuota(e)) onWriteFail(e, rec); else onError('save', e, rec); }); },
    remove(id) {
      const i = all.findIndex((r) => r.id === id); // насовсем (для корзины — trash)
      if (i >= 0) all.splice(i, 1);
      emit();
      return tx('readwrite', (st) => st.delete(id)).catch((e) => onError('remove', e, { id }));
    },
    // Много записей насовсем: один проход по списку, одна перерисовка, одна транзакция
    removeMany(ids) {
      const set = new Set(ids);
      for (let i = all.length - 1; i >= 0; i--) if (set.has(all[i].id)) all.splice(i, 1);
      emit();
      return delMany([...set]);
    },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
  return files;
}

// Песни, к которым привязан файл (в старых записях — одно поле songId)
export const fileSongs = (r) => r.songs || (r.songId ? [r.songId] : []);
export const inSong = (r, sid) => fileSongs(r).includes(sid);

export function linkSong(r, sid, on) {
  const s = new Set(fileSongs(r));
  on ? s.add(sid) : s.delete(sid);
  r.songs = [...s];
  delete r.songId;
}
