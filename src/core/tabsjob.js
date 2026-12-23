import { transcribe } from '../audio/transcribe.js';
import { hearStrings } from '../audio/tabmodel.js';
import { cleanNotes, tabPart } from '../music/tabrec.js';
import { partXML } from '../music/livescore.js';
import { watchFrets } from './videolook.js';
import { log } from './log.js';

// Табы гитары (docs/tabcam.md): ноты — Basic Pitch, струны — модель по звуку, на видео — ещё и пальцы на грифе. Не вышло
// послушать струны или рассмотреть гриф — табы всё равно есть, а причина — в журнале и в ответе (heard, seen)
// job — { off, now, cancel() }: отмена останавливает текущий шаг. stems — дорожки записи: есть отделённая гитара — слушаем её
export async function runTabs(files, rec, { look, maxSec, onStage, job, stems, name }) {
  const t0 = Date.now(), gtr = stems.filter((r) => r.stem.part === 'guitar').sort((a, b) => (b.stem.hq ? 1 : 0) - (a.stem.hq ? 1 : 0))[0], src = gtr || rec;
  const step = (j) => { job.now = j; if (job.off) j.cancel(); return j.promise; };
  const soft = (e, what) => { if (e && e.message === 'cancel') throw e; log('jobs', 'табы: ' + what + ' — ' + ((e && e.message) || e), 'w'); return null; };
  log('jobs', 'табы: начало, ' + Math.round(rec.dur || 0) + ' с, ' + (gtr ? 'дорожка гитары' : 'запись') + (look ? ', смотреть на гриф' : ''));
  const res = await step(transcribe(src.blob, { onStage, pcm: true, maxSec }));
  if (!res.raw.length) { log('jobs', 'табы: нот не найдено', 'w'); return { notes: 0 }; }
  onStage('strings', 0);
  const heard = await step(hearStrings(res.x, res.raw.map(({ t, d, m }) => ({ t, d, m })), { onProgress: (f) => onStage('strings', f) })).catch((e) => soft(e, 'струны по звуку не разобраны'));
  const c = cleanNotes(res.raw, heard);
  if (!c.notes.length) { log('jobs', 'табы: все ' + res.raw.length + ' нот отброшены как ложные или вне гитары', 'w'); return { notes: 0 }; }
  let looks = null;
  if (look) { onStage('look', 0); looks = await step(watchFrets(rec.blob, c.notes.map((n) => n.t), { onProgress: (f) => onStage('look', f) })).catch((e) => soft(e, 'гриф на видео не рассмотрен')); }
  if (job.off) throw new Error('cancel');
  const p = tabPart({ raw: c.notes, heard: c.heard, looks: looks && looks.looks, ana: rec.ana, tempo: res.tempo });
  const at = Date.now(), blob = new Blob([partXML(p.part, { title: name })], { type: 'application/vnd.recordare.musicxml+xml' });
  const r = { id: 'tb' + at.toString(36), kind: 'tab', fmt: 'live', det: 'musicxml', ext: 'musicxml', name, created: at, type: blob.type, size: blob.size, songs: rec.songs || [], blob, live: p.part, fromRec: rec.id };
  if (!(await files.add(r))) throw new Error('save');
  log('jobs', 'табы: нот ' + c.notes.length + ' из ' + res.raw.length + ', источник ' + (gtr ? 'дорожка гитары' : 'запись') + ', темп ' + p.part.bpm + ', строй ' + p.tuning.join(' ') + ', струны по звуку ' + (heard ? 'да' : 'нет') +
    (look ? ', пальцы видны у ' + Math.round(p.seen * 100) + ' % нот, сдвиг ладов ' + p.shift + ', струн ' + p.off : '') + ', ' + Math.round((at - t0) / 1000) + ' с');
  return { rec: r, notes: c.notes.length, heard: !!heard, seen: p.seen, looked: !!look };
}
