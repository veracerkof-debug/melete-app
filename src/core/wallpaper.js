// Свои обои для «Жидкого стекла» (слово автора 02.12.2026): картинка за стеклом, стекло показывает её сквозь себя.
// Хранение: уменьшенный JPEG (до 1440 px, q .82) — в IndexedDB `melete.wall`, отдельно от файлов; НЕ в localStorage и НЕ в синхронизации
// (большой и личный). В localStorage лежит только маленькая метка `melete.wall` ({lum}) — по ней видно, что обои есть, не открывая базу:
// без обоев и без стекла приложение не делает здесь ничего (нулевая цена).
// Вид (контракт со стилями glass*.css): html[data-wall], --gl-wall: url(blob:…), --gl-wall-dim (0..1), --gl-wall-blur (px),
// data-gmode="clear|frost", data-wall-lum="dark|light", data-wall-busy (пёстрые обои).
import { log } from './log.js';

export const WALL_KEY = 'melete.wall', WALL_DB = 'melete.wall', WALL_STORE = 'wall', WALL_ID = 'img';
export const WALL_MAX = 1440, WALL_Q = 0.82, WALL_SRC_MAX = 60 * 1024 * 1024; // исходник больше 60 МБ не берём
export const DIM_DEF = 28, DIM_MAX = 60, BLUR_DEF = 0, BLUR_MAX = 24;
export const BUSY_SD = 0.22, BUSY_DIM_PLUS = 10; // пёстрые обои (разброс яркости выше порога): затемнение по умолчанию на 10 пунктов выше

/* ---------- чистые функции ---------- */

const clampN = (v, lo, hi, def) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : def; };
// Настройки стекла → то, что идёт в стили
// busy — обои пёстрые: умолчание затемнения выше (если человек не менял ползунок)
export function normGlass(s, busy) {
  s = s || {};
  return { mode: s.glassMode === 'frost' ? 'frost' : 'clear', dim: clampN(s.glassWallDim, 0, DIM_MAX, Math.min(DIM_MAX, DIM_DEF + (busy ? BUSY_DIM_PLUS : 0))), blur: clampN(s.glassWallBlur, 0, BLUR_MAX, BLUR_DEF) };
}
// Размер после уменьшения: длинная сторона не больше max, меньше max — не увеличиваем
export function fitSize(w, h, max = WALL_MAX) {
  if (!(w > 0) || !(h > 0)) return { w: 0, h: 0 };
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}
// Средняя яркость RGBA-данных (Rec. 709, 0..1) и вид обоев
export function meanLum(data) {
  let sum = 0, n = 0;
  for (let i = 0; i + 3 < data.length; i += 4) { const a = data[i + 3] / 255; sum += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255 * a + (1 - a) * 0.5; n++; }
  return n ? sum / n : 0.5;
}
export const lumKind = (lum) => (lum < 0.5 ? 'dark' : 'light');
// Разброс яркости (стандартное отклонение, 0..~0.5) по тем же данным
export function lumSpread(data) {
  let sum = 0, sq = 0, n = 0;
  for (let i = 0; i + 3 < data.length; i += 4) { const a = data[i + 3] / 255, l = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255 * a + (1 - a) * 0.5; sum += l; sq += l * l; n++; }
  if (!n) return 0;
  const m = sum / n; return Math.sqrt(Math.max(0, sq / n - m * m));
}
export const isBusy = (sd) => typeof sd === 'number' && sd >= BUSY_SD;
// Эффективная тема при обоях: тёмные обои — тёмная схема, светлые — светлая, что бы ни было выбрано (настройка theme не меняется).
// Без обоев, без стекла, в «Минимале» — null (работает выбранная тема).
export function effTheme(settings, wallKind) {
  if (!settings || !settings.glass || settings.style === 'mono' || settings.uiStyle === 'mono') return null;
  return wallKind === 'dark' || wallKind === 'light' ? wallKind : null;
}

/* ---------- состояние ---------- */

const W = { url: null, lum: null, sd: null, loading: false, loaded: false };
const flagRead = () => { try { const r = localStorage.getItem(WALL_KEY); return r ? JSON.parse(r) || {} : null; } catch { return null; } };
const flagWrite = (v) => { try { if (v) localStorage.setItem(WALL_KEY, JSON.stringify(v)); else localStorage.removeItem(WALL_KEY); } catch { /* метка необязательна: обои просто не поднимутся при запуске */ } };
export const wallFlag = () => !!flagRead();
export const wallState = () => ({ url: W.url, lum: W.lum, busy: isBusy(W.sd == null ? (flagRead() || {}).sd : W.sd), has: !!W.url, flag: wallFlag(), loading: W.loading });

function release() { if (W.url) { try { URL.revokeObjectURL(W.url); } catch { /* уже */ } } W.url = null; W.lum = null; W.sd = null; }

/* ---------- IndexedDB (открывается только когда нужно) ---------- */

function openDb() {
  return new Promise((res, rej) => {
    try {
      const r = indexedDB.open(WALL_DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(WALL_STORE);
      r.onsuccess = () => { const db = r.result; db.onversionchange = () => { try { db.close(); } catch { /* */ } }; res(db); };
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('база обоев занята другой вкладкой'));
    } catch (e) { rej(e); }
  });
}
async function dbDo(mode, op) {
  const db = await openDb();
  try {
    return await new Promise((res, rej) => {
      const t = db.transaction(WALL_STORE, mode), rq = op(t.objectStore(WALL_STORE));
      t.oncomplete = () => res(rq && rq.result);
      t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  } finally { try { db.close(); } catch { /* */ } }
}
const errName = (e) => (e && (e.name || e.message)) || String(e);
const isQuotaErr = (e) => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);

/* ---------- загрузка при запуске ---------- */

// Поднять обои из базы, если метка есть. Не блокирует запуск: после первого кадра. done() — перерисовать оформление.
export function wallEnsure(done) {
  if (W.url || W.loading || W.loaded || !wallFlag()) return;
  W.loading = true;
  const go = () => {
    const t0 = Date.now();
    dbDo('readonly', (st) => st.get(WALL_ID)).then((rec) => {
      if (!rec || !rec.blob) { flagWrite(null); log('wall', 'метка обоев есть, а картинки в базе нет — метка снята'); return; }
      W.url = URL.createObjectURL(rec.blob); W.lum = typeof rec.lum === 'number' ? rec.lum : null; W.sd = typeof rec.sd === 'number' ? rec.sd : null;
      log('wall', 'обои подняты: ' + Math.round(rec.blob.size / 1024) + ' КБ, ' + (Date.now() - t0) + ' мс');
    }).catch((e) => log('wall', 'обои не прочитались из хранилища — обычный фон: ' + errName(e), 'w'))
      .finally(() => { W.loading = false; W.loaded = true; try { if (done) done(); } catch { /* */ } });
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(go, 0)); else setTimeout(go, 0);
}

// Стекло выключено — картинка в памяти не нужна (объектный адрес освобождается; при включении поднимется снова)
export function wallDrop() { if (W.url) { release(); W.loaded = false; } }

/* ---------- применение к html (зовёт settings.js: applyGlass) ---------- */

export function wallApply(settings, de, redo) {
  const sd = W.url ? (W.sd == null ? (flagRead() || {}).sd : W.sd) : null, g = normGlass(settings, isBusy(sd));
  de.setAttribute('data-gmode', g.mode);
  de.style.setProperty('--gl-wall-dim', String(g.dim / 100));
  de.style.setProperty('--gl-wall-blur', g.blur + 'px');
  if (W.url) {
    de.setAttribute('data-wall', '');
    de.style.setProperty('--gl-wall', 'url("' + W.url + '")');
    const lum = W.lum == null ? (flagRead() || {}).lum : W.lum;
    if (typeof lum === 'number') de.setAttribute('data-wall-lum', lumKind(lum)); else de.removeAttribute('data-wall-lum');
    if (isBusy(sd)) de.setAttribute('data-wall-busy', ''); else de.removeAttribute('data-wall-busy');
  } else {
    de.removeAttribute('data-wall'); de.removeAttribute('data-wall-lum'); de.removeAttribute('data-wall-busy'); de.style.removeProperty('--gl-wall');
    wallEnsure(redo);
  }
}
export function wallStrip(de) {
  ['data-wall', 'data-wall-lum', 'data-wall-busy', 'data-gmode'].forEach((a) => de.removeAttribute(a));
  ['--gl-wall', '--gl-wall-dim', '--gl-wall-blur'].forEach((k) => de.style.removeProperty(k));
  wallDrop();
}

/* ---------- выбор, обработка, удаление ---------- */

// Выбор файла: <input type=file accept=image/*>; null — отмена. Кликать надо из обработчика касания.
export function wallChoose() {
  return new Promise((res) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none';
    const end = (f) => { try { inp.remove(); } catch { /* */ } res(f || null); };
    inp.addEventListener('change', () => end(inp.files && inp.files[0]));
    inp.addEventListener('cancel', () => end(null));
    document.body.appendChild(inp);
    try { inp.click(); } catch (e) { log('wall', 'выбор файла не открылся: ' + errName(e), 'w'); end(null); }
  });
}

const loadImg = (file) => new Promise((res, rej) => {
  const u = URL.createObjectURL(file), im = new Image();
  im.onload = () => { res({ im, u }); };
  im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('картинка не читается')); };
  im.src = u;
});

// Уменьшить до WALL_MAX (createImageBitmap с resize — большое фото не раздувается в памяти) → { blob, lum, w, h }
export async function wallProcess(file) {
  const t0 = Date.now();
  if (!file || !/^image\//.test(file.type || 'image/')) throw Object.assign(new Error('не картинка'), { code: 'type' });
  if (file.size > WALL_SRC_MAX) throw Object.assign(new Error('файл слишком большой'), { code: 'big' });
  const { im, u } = await loadImg(file);
  let bmp = null;
  try {
    const sz = fitSize(im.naturalWidth, im.naturalHeight);
    if (!sz.w) throw Object.assign(new Error('нулевой размер'), { code: 'read' });
    const cv = document.createElement('canvas'); cv.width = sz.w; cv.height = sz.h;
    const cx = cv.getContext('2d');
    if (typeof createImageBitmap === 'function') {
      try { bmp = await createImageBitmap(file, { resizeWidth: sz.w, resizeHeight: sz.h, resizeQuality: 'high' }); } catch { bmp = null; }
    }
    cx.drawImage(bmp || im, 0, 0, sz.w, sz.h);
    const sm = document.createElement('canvas'); sm.width = 16; sm.height = 16;
    const sx = sm.getContext('2d', { willReadFrequently: true }); sx.drawImage(cv, 0, 0, 16, 16);
    const px = sx.getImageData(0, 0, 16, 16).data, lum = meanLum(px), sd = lumSpread(px);
    const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', WALL_Q));
    if (!blob) throw Object.assign(new Error('JPEG не получился'), { code: 'encode' });
    log('wall', 'обои обработаны: ' + (file.type || '?') + ' ' + im.naturalWidth + '×' + im.naturalHeight + ' ' + Math.round(file.size / 1024) + ' КБ → ' + sz.w + '×' + sz.h + ' ' + Math.round(blob.size / 1024) + ' КБ, яркость ' + lum.toFixed(2) + ', разброс ' + sd.toFixed(2) + ', ' + (Date.now() - t0) + ' мс');
    return { blob, lum, sd, w: sz.w, h: sz.h };
  } finally { if (bmp && bmp.close) bmp.close(); URL.revokeObjectURL(u); }
}

// Поставить обои из файла. Результат: { ok:true } | { ok:false, why:'type'|'big'|'read'|'quota'|'disk' }; старые обои при отказе не страдают
export async function wallSet(file) {
  let p;
  try { p = await wallProcess(file); } catch (e) { const why = e && e.code ? e.code : 'read'; log('wall', 'обои не обработаны (' + why + '): ' + errName(e) + (file ? ', ' + (file.type || '?') + ' ' + Math.round((file.size || 0) / 1024) + ' КБ' : ''), 'w'); return { ok: false, why }; }
  try { await dbDo('readwrite', (st) => st.put({ blob: p.blob, lum: p.lum, sd: p.sd, w: p.w, h: p.h, t: Date.now() }, WALL_ID)); }
  catch (e) { const why = isQuotaErr(e) ? 'quota' : 'disk'; log('wall', 'обои не записались в хранилище (' + why + '): ' + errName(e), 'w'); return { ok: false, why }; }
  flagWrite({ lum: p.lum, sd: p.sd });
  release(); W.url = URL.createObjectURL(p.blob); W.lum = p.lum; W.sd = p.sd; W.loaded = true;
  return { ok: true };
}

export async function wallClear() {
  release(); W.loaded = true;
  flagWrite(null);
  try { await dbDo('readwrite', (st) => st.delete(WALL_ID)); log('wall', 'обои убраны'); return true; }
  catch (e) { log('wall', 'обои сняты с экрана, но из хранилища не удалились: ' + errName(e), 'w'); return false; }
}
