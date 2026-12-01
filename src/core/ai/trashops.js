// Убрать записи медиатеки в корзину по просьбе человека (слово автора 01.12.2026: «ассистент должен уметь удалять, но только по моему
// подтверждению»). Блок ```melete-trash: [{"op":"trash","ids":[…]}] | {"all":true} | {"broken":true} | {"nameHas":"…","maxSec":20}.
// Применяется только кнопкой «Применить» человека; записи уходят в корзину на неделю и возвращаются («Отменить» или в медиатеке).
// Записи диктофона («Запись 21.11…») по «all» и по фильтрам не берутся — только по явному списку id.
import { brokenCopies } from '../brokencopies.js';

export const TRASH_MAX = { ops: 5, ids: 500 };
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);

export function cleanTrashOp(o) {
  if (!o || typeof o !== 'object' || o.op !== 'trash') return null;
  if (Array.isArray(o.ids)) { const ids = o.ids.filter((x) => typeof x === 'string' && x).slice(0, TRASH_MAX.ids); return ids.length ? { op: 'trash', ids } : null; }
  if (o.all === true) return { op: 'trash', all: true };
  if (o.broken === true) return { op: 'trash', broken: true };
  const nameHas = str(o.nameHas, 60), maxSec = Math.min(36000, Math.max(0, Math.round(+o.maxSec || 0)));
  if (!nameHas && !maxSec) return null;
  return { op: 'trash', ...(nameHas ? { nameHas } : {}), ...(maxSec ? { maxSec } : {}) };
}

const fold = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е');
// Какие записи затронет правка (без дорожек: они уходят вместе со своей записью)
export function resolveTrash(files, ops) {
  const lib = files.list('audio').filter((r) => !r.stem && !r.show), pool = lib.filter((r) => !r.dict), out = new Map();
  for (const o of ops || []) {
    let hit = [];
    if (o.ids) hit = o.ids.map((id) => lib.find((r) => r.id === id)).filter(Boolean);
    else if (o.all) hit = pool;
    else if (o.broken) hit = brokenCopies(pool);
    else hit = pool.filter((r) => (!o.nameHas || fold(r.name).includes(fold(o.nameHas))) && (!o.maxSec || (r.dur && r.dur <= o.maxSec)));
    hit.forEach((r) => out.set(r.id, r));
  }
  return [...out.values()];
}

export function describeTrash(ops, files) {
  const hit = resolveTrash(files, ops), names = hit.slice(0, 8).map((r) => '− ' + r.name);
  return ['Убрать в корзину записей: ' + hit.length + ' (вернуть можно неделю)'].concat(names, hit.length > 8 ? ['… и ещё ' + (hit.length - 8)] : []);
}

// → { n, ids } | ids — всё, что ушло (с дорожками), для «Отменить»
export async function applyTrashOps(app, ops) {
  const F = app.files, hit = resolveTrash(F, ops), ids = [];
  for (const r of hit) {
    const group = [r.id, ...F.list('audio').filter((x) => x.stem && x.stem.src === r.id).map((x) => x.id)];
    await F.trash(group, r.id);
    ids.push(...group);
  }
  return { n: hit.length, ids };
}
export const undoTrashOps = async (app, ids) => { await app.files.restore(ids || []); return true; };

export const TRASH_PROMPT = [
  '11) Убрать записи медиатеки в корзину: блок ```melete-trash с массивом [{"op":"trash","ids":["<id записи>",…]}] или {"op":"trash","all":true} (все записи, кроме диктофона), {"op":"trash","broken":true} (обрезанные и пустые копии), {"op":"trash","nameHas":"Arriba","maxSec":20} (по части названия и/или не длиннее секунд).',
  'Это только предложение: убирает запись в корзину на неделю лишь человек кнопкой «Применить», вернуть можно. Перед блоком одной фразой скажи, сколько записей и по какому признаку; записи диктофона по «all» не берутся — их только по id и только если человек назвал.',
].join('\n');
