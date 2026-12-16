// «Блокнот»: свой порядок страниц, живой сет-лист и блок записи (звук, видео, фото) — логика без DOM.
// Отдельно от notebook.js: тот грузится на старте (слияние устройств в settingssync.js), это — только с экраном блокнота.
// Нормализация новых блоков (setlist, media, поле ord) — в notebook.js: её видит и слияние.
import { uid } from '../core/time.js';
import { normalizeBlock, normSnap, snapText, encodeRef, refsOf, treeIndex, treeRows, ordOf, sortPinnedRoots } from './notebook.js';

/* ---------- свой порядок ---------- */

// Сдвинуть страницу на место выше (dir −1) или ниже (+1) среди соседей того же родителя — в том виде, как их показывает дерево
// (закреплённые корни первыми; закреплённая и обычная местами не меняются). Меняются ord и updatedAt двух страниц (слияние устройств
// берёт страницу целиком — порядок доходит до другого устройства). → true, если сдвинулась
export function moveSibling(nb, id, dir, now = Date.now()) {
  const p = nb.pages.find((x) => x.id === id);
  if (!p) return false;
  const idx = treeIndex(nb.pages), ids = new Set(nb.pages.map((x) => x.id));
  const parent = p.parent && ids.has(p.parent) && p.parent !== p.id ? p.parent : null;
  let sib = parent ? idx.kidsOf(parent) : sortPinnedRoots(idx.roots);
  sib = sib.filter((x) => !!x.pinned === !!p.pinned);
  const i = sib.indexOf(p), j = i + (dir < 0 ? -1 : 1);
  if (i < 0 || j < 0 || j >= sib.length) return false;
  // соседи стоят подряд: двое меняются местами (при равных местах — сдвиг на полшага)
  const q = sib[j];
  let a = ordOf(p), b = ordOf(q);
  if (a === b) b = a + (dir < 0 ? -0.5 : 0.5);
  p.ord = b; q.ord = a;
  p.updatedAt = now; q.updatedAt = now;
  return true;
}
// Все страницы в порядке дерева (родитель, за ним его подстраницы) — список «Свой порядок»
export const treeOrder = (pages) => treeRows(pages, new Set(pages.map((p) => p.id))).map((r) => r.p);

/* ---------- живой сет-лист ---------- */

// sl — сет-лист как его отдаёт ядро ({ id, title, start, items: [{ songId, title, key }] }) → снимок и блок со ссылкой
export const snapOf = (sl) => normSnap({ title: sl && sl.title, start: sl && sl.start, songs: ((sl && sl.items) || []).map((x) => ({ id: x.songId || x.id, title: x.title, key: x.key || '' })) });
export function setlistBlock(sl, extra = {}) {
  const snap = snapOf(sl);
  return normalizeBlock({ id: 'b' + uid(), t: 'setlist', sl: sl.id, snap, text: snapText(snap), ...extra });
}
// Обновить снимок по живому сет-листу; → true, если состав, название или тональности поменялись
export function refreshSnap(b, sl) {
  if (!b || b.t !== 'setlist' || !sl) return false;
  const snap = snapOf(sl);
  if (JSON.stringify(snap) === JSON.stringify(b.snap)) return false;
  b.snap = snap; b.text = snapText(snap);
  return true;
}

/* ---------- блок записи ---------- */

// rec — запись медиатеки { id, name }, mk — 'audio' | 'video' | 'photo'
export const mediaBlock = (rec, mk = 'audio', extra = {}) => normalizeBlock({ id: 'b' + uid(), t: 'media', text: encodeRef('r', rec.id, String(rec.name || '').replace(/\.[a-z0-9]{2,4}$/i, '')), mk, ...extra });
export const mediaId = (b) => { const r = b && b.t === 'media' ? refsOf(b.text)[0] : null; return r && r.kind === 'r' ? r.id : ''; };
// Сколько раз запись упоминается в блокноте (блоки записи и ссылки [[r:…]] в тексте); skip — id блока, который не считать
export function mediaUses(pages, recId, skip = '') {
  const needle = '[[r:' + recId + '|';
  let n = 0;
  (pages || []).forEach((p) => p.blocks.forEach((b) => { if (b.id !== skip && b.text && b.text.includes(needle)) n++; }));
  return n;
}
