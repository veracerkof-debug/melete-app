// Приоритетная отправка на компьютер (слово автора 01.12.2026): файлы песни, которую человек начинает играть или скоро будет играть,
// уходят на компьютер заранее и вне очереди обычной синхронизации — чтобы компьютер, который сам даёт звук по событиям,
// не искал файл в момент игры. Ничего не нужно скидывать вручную.
// Порядок: «срочно» (занятие начато, песня открыта) — сразу и вперёд фоновой синхронизации; «скоро» (последние песни, цель дня) — только в тишине.
// Файл на компьютере уже есть (проверка GET /meta, ответ 404 — нет) — не отправляется. Сбой сети тихо откладывается (правило 3).
import { http, pcOf, allFiles, syncable, metaOf, b64, CHUNK } from './sync.js';
import { modeOf } from './linkmode.js';
import { roleOf, canSend } from './roles.js';
import { inSong } from './files.js';
import { goalOf } from './todaygoal.js';
import { log } from './log.js';

const KNOWN_MS = 10 * 60e3;   // «уже на компьютере» помним 10 минут
const FAIL_MS = 60e3;         // после обрыва «скоро»-задачи не трогают сеть минуту
const SOON_MAX = 300 << 20;   // «скоро» — не больше 300 МБ за раз; «срочно» — без предела
const rankOf = (r) => (r.stem ? 2 : r.kind === 'audio' || (r.type || '').startsWith('audio') || (r.type || '').startsWith('video') ? 0 : 1);

// Файлы песен для отправки (чистая функция): сами файлы песни, затем их дорожки; главное аудио — первым, мелкое — раньше крупного
export function prefetchPlan(files, songIds) {
  const ids = new Set(songIds.filter(Boolean));
  if (!ids.size) return [];
  const mine = files.filter((r) => syncable(r) && r.blob && [...ids].some((s) => inSong(r, s)));
  const base = new Set(mine.map((r) => r.id));
  const stems = files.filter((r) => syncable(r) && r.blob && r.stem && base.has(r.stem.src) && !base.has(r.id));
  return [...mine, ...stems].sort((a, b) => rankOf(a) - rankOf(b) || (a.blob.size - b.blob.size));
}

// Песни, которые скоро понадобятся: цель дня и три последние играные (чистая функция)
export function soonSongs(sessions, goalId = '', n = 3) {
  const last = new Map();
  (sessions || []).forEach((x) => { if (x && x.songId && !x.deleted && (last.get(x.songId) || 0) < x.start) last.set(x.songId, x.start); });
  const recent = [...last.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map((x) => x[0]);
  return [...new Set([goalId, ...recent].filter(Boolean))];
}

export function createPrefetch(app, { H = http, now = () => Date.now() } = {}) {
  const queue = [], known = new Map();
  let running = false, failUntil = 0, urgentN = 0;
  const target = () => { const pc = pcOf(); return pc && pc.addr && modeOf(pc).sync && canSend(roleOf(pc)) ? pc : null; };
  const quiet = () => !app.auto || !app.auto.quiet || app.auto.quiet();

  async function send(pc, rec) {
    const meta = { ...metaOf(rec), size: rec.blob.size };
    let off = 0;
    do {
      const u8 = new Uint8Array(await rec.blob.slice(off, off + CHUNK).arrayBuffer());
      const res = await H('POST', pc.addr + '/melete/v1/put', { key: pc.key, json: { meta, off, b64: b64.from(u8), auto: true }, timeout: 120000 });
      if (res.done) return;
      off = res.got != null ? res.got : off + u8.length;
    } while (off < meta.size);
  }

  // Файл на компьютере: проверить (GET /meta, 404 — нет) и при необходимости отправить → 'have' | 'sent'; сбой — исключение
  const pending = new Map();
  function ensureOne(pc, rec) {
    if (now() - (known.get(rec.id) || 0) < KNOWN_MS) return Promise.resolve('have');
    if (pending.has(rec.id)) return pending.get(rec.id);
    const p = (async () => {
      let there = true;
      try { await H('GET', pc.addr + '/melete/v1/meta?id=' + encodeURIComponent(rec.id) + '&auto=1', { key: pc.key, timeout: 8000 }); }
      catch (e) { if (e && e.status === 404) there = false; else throw e; }
      if (there) { known.set(rec.id, now()); return 'have'; }
      await send(pc, rec);
      known.set(rec.id, now());
      return 'sent';
    })().finally(() => pending.delete(rec.id));
    pending.set(rec.id, p);
    return p;
  }

  async function job(j) {
    const pc = target(), t0 = now();
    if (!pc) { log('prefetch', 'пропущено (' + j.reason + '): компьютер не подключён или не принимает файлы'); return; }
    if (!j.urgent && now() < failUntil) return;
    const F = app.files, all = allFiles(F);
    const plan = prefetchPlan(all.concat(F ? F.list('audio').filter((r) => r.stem) : []).filter((r, i, a) => a.findIndex((x) => x.id === r.id) === i), j.songs);
    let have = 0, sent = 0, bytes = 0, cut = '';
    for (const rec of plan) {
      if (!j.urgent && !quiet()) { cut = 'появился звук'; break; }
      if (!j.urgent && bytes + rec.blob.size > SOON_MAX) { cut = 'предел ' + (SOON_MAX >> 20) + ' МБ'; break; }
      try {
        if (await ensureOne(pc, rec) === 'sent') { sent++; bytes += rec.blob.size; } else have++;
      } catch (e) {
        failUntil = now() + FAIL_MS;
        log('prefetch', 'не отправлено (' + j.reason + '): ' + (rec.name || rec.id) + ' — ' + (e.reason || e.status || e.message), 'w');
        return;
      }
    }
    if (sent || cut || j.urgent) log('prefetch', j.reason + (j.urgent ? ' (срочно)' : '') + ': песен ' + j.songs.length + ', файлов ' + plan.length + ', уже там ' + have + ', отправлено ' + sent + ' (' + (bytes / 1048576).toFixed(1) + ' МБ) за ' + (now() - t0) + ' мс' + (cut ? ', прервано: ' + cut : ''));
  }

  async function pump() {
    if (running) return;
    running = true;
    try {
      while (queue.length) {
        queue.sort((a, b) => b.urgent - a.urgent);
        const j = queue.shift();
        if (j.urgent) urgentN = Math.max(0, urgentN - 1);
        try { await job(j); } catch (e) { log('prefetch', 'сбой (' + j.reason + '): ' + (e && e.message), 'w'); }
      }
    } finally { running = false; }
  }

  return {
    // songs — id песен; reason — как запущено ('start' занятие, 'open' песня открыта, 'soon' скоро); urgent — вперёд обычной синхронизации
    request(songs, { reason = 'soon', urgent = false } = {}) {
      const list = [...new Set([].concat(songs).filter(Boolean))];
      if (!list.length || !target()) return false;
      if (queue.some((q) => q.reason === reason && q.songs.join() === list.join())) return false;
      queue.push({ songs: list, reason, urgent: !!urgent });
      if (urgent) urgentN++;
      pump();
      return true;
    },
    // песни «скоро»: вызывается раз в несколько минут и при возврате на главную; только в тишине
    soon() {
      if (!quiet() || !target()) return false;
      let goal = '';
      try { const g = goalOf(app.store.state.settings, app.store.songs()); goal = g && g.id ? g.id : ''; } catch { /* без цели */ }
      return this.request(soonSongs(app.store.sessions(), goal), { reason: 'soon' });
    },
    // файл уже подтверждённо на компьютере (плеер: пока нет — не глушить свой звук)
    has: (id) => now() - (known.get(id) || 0) < KNOWN_MS,
    // убедиться, что файл на компьютере (при необходимости — отправить вне очереди) → true / false
    async ensure(id) {
      const pc = target(), rec = app.files && app.files.get(id);
      if (!pc || !rec || !rec.blob) return false;
      try { const r = await ensureOne(pc, rec); if (r === 'sent') log('prefetch', 'для плеера отправлено: ' + (rec.name || id) + ' (' + (rec.blob.size / 1048576).toFixed(1) + ' МБ)'); return true; }
      catch (e) { log('prefetch', 'для плеера не отправлено: ' + (rec.name || id) + ' — ' + (e.reason || e.status || e.message), 'w'); return false; }
    },
    get busy() { return running; },
    urgent: () => urgentN > 0 || queue.some((q) => q.urgent),
  };
}
