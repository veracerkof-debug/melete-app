// Свои обои для «Жидкого стекла» (слово автора 02.12.2026): картинка за стеклом, стекло показывает её сквозь себя.
// Хранение: уменьшенный JPEG (до 1440 px, q .82) — в IndexedDB `melete.wall`, отдельно от файлов; НЕ в localStorage и НЕ в синхронизации
// (большой и личный). В localStorage лежит только маленькая метка `melete.wall` ({lum}) — по ней видно, что обои есть, не открывая базу:
// без обоев и без стекла приложение не делает здесь ничего (нулевая цена).
// Вид (контракт со стилями glass*.css): html[data-wall], --gl-wall: url(blob:…), --gl-wall-dim (0..1), --gl-wall-blur (px),
// data-gmode="clear|frost", data-wall-lum="dark|light", data-wall-busy (пёстрые обои), data-wall-text="boost", data-wall-baked, --gl-wfill.
// Анализ (wallanalysis.js) хранится вместе с обоями: запись IndexedDB `img` и метка `melete.wall` ({lum, sd, an}). Запечённая производная — запись `baked`.
import { log } from './log.js';
import { AN_W, AN_H, analyzePixels, recommend, DIM_EXTRA } from './wallanalysis.js';
import { bakeKey, scrimOf, bakeSupported, bakeImage, predecode, BAKE_ID } from './wallbake.js';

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

const W = { url: null, blob: null, ver: 0, lum: null, sd: null, an: null, bakedUrl: null, bakedKey: null, loading: false, loaded: false };
const flagRead = () => { try { const r = localStorage.getItem(WALL_KEY); return r ? JSON.parse(r) || {} : null; } catch { return null; } };
const flagWrite = (v) => { try { if (v) localStorage.setItem(WALL_KEY, JSON.stringify(v)); else localStorage.removeItem(WALL_KEY); } catch { /* метка необязательна: обои просто не поднимутся при запуске */ } };
export const wallFlag = () => !!flagRead();
const anNow = () => W.an || (flagRead() || {}).an || null;
export const wallState = () => ({ url: W.url, lum: W.lum, busy: isBusy(W.sd == null ? (flagRead() || {}).sd : W.sd) || ((anNow() || {}).busy || 0) >= 0.5, has: !!W.url, flag: wallFlag(), loading: W.loading, an: anNow(), baked: !!W.bakedUrl });

function releaseBaked() { if (W.bakedUrl) { try { URL.revokeObjectURL(W.bakedUrl); } catch { /* уже */ } } W.bakedUrl = null; W.bakedKey = null; }
function release() { if (W.url) { try { URL.revokeObjectURL(W.url); } catch { /* уже */ } } releaseBaked(); W.url = null; W.blob = null; W.ver = 0; W.lum = null; W.sd = null; W.an = null; bakeWant = null; clearTimeout(bakeT); }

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
      t.oncomplete = () => res(rq && typeof rq === 'object' && 'result' in rq ? rq.result : rq);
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
    dbDo('readonly', (st) => { const a = st.get(WALL_ID), b = st.get(BAKE_ID); return { a, b }; }).then((rq) => {
      const rec = rq && rq.a && rq.a.result, bk = rq && rq.b && rq.b.result;
      if (!rec || !rec.blob) { flagWrite(null); log('wall', 'метка обоев есть, а картинки в базе нет — метка снята'); return; }
      W.url = URL.createObjectURL(rec.blob); W.blob = rec.blob; W.ver = rec.t || 0; W.lum = typeof rec.lum === 'number' ? rec.lum : null; W.sd = typeof rec.sd === 'number' ? rec.sd : null; W.an = rec.an || null;
      if (bk && bk.blob && bk.key) { W.bakedUrl = URL.createObjectURL(bk.blob); W.bakedKey = bk.key; }
      log('wall', 'обои подняты: ' + Math.round(rec.blob.size / 1024) + ' КБ' + (bk && bk.blob ? ', запечённая ' + Math.round(bk.blob.size / 1024) + ' КБ' : '') + ', ' + (Date.now() - t0) + ' мс');
      if (!rec.an) reanalyzeSoon(done);
    }).catch((e) => log('wall', 'обои не прочитались из хранилища — обычный фон: ' + errName(e), 'w'))
      .finally(() => { W.loading = false; W.loaded = true; try { if (done) done(); } catch { /* */ } });
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(go, 0)); else setTimeout(go, 0);
}

// Стекло выключено — картинка в памяти не нужна (объектный адрес освобождается; при включении поднимется снова)
export function wallDrop() { if (W.url) { release(); W.loaded = false; } }

const idle = (fn, timeout = 2000) => { if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout }); else setTimeout(fn, 60); };

// Старые обои без анализа: пересчёт один раз, в простое; настройки человека не трогаются
function reanalyzeSoon(done) {
  idle(async () => {
    const t0 = Date.now(), blob = W.blob, ver = W.ver;
    if (!blob) return;
    try {
      const bmp = await createImageBitmap(blob), cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
      cv.getContext('2d').drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
      const r = analyzeCanvas(cv);
      if (!r.an || W.blob !== blob) return;
      W.an = r.an; W.lum = r.lum; W.sd = r.sd;
      await dbDo('readwrite', (st) => { const g = st.get(WALL_ID); g.onsuccess = () => { const rec = g.result; if (rec && rec.t === ver) st.put({ ...rec, lum: r.lum, sd: r.sd, an: r.an }, WALL_ID); }; return g; });
      flagWrite({ lum: r.lum, sd: r.sd, an: r.an });
      log('wall', 'обои без анализа пересчитаны: яркость ' + r.lum.toFixed(2) + ', пёстрость ' + r.an.busy + ', ' + (Date.now() - t0) + ' мс');
      try { if (done) done(); } catch { /* */ }
    } catch (e) { log('wall', 'пересчёт анализа старых обоев не удался: ' + errName(e), 'w'); }
  }, 4000);
}

/* ---------- запекание затемнения и размытия в картинку ---------- */

let bakeT = 0, bakeWant = null, bakeBusy = false, bakeFail = '';
function bakeSoon(key, spec, redo) {
  if (bakeFail === key) return;                                // для этого ключа запекание не вышло — не повторяем
  if (bakeWant && bakeWant.key === key) { bakeWant.redo = redo; return; }
  bakeWant = { key, spec, redo };
  clearTimeout(bakeT); bakeT = setTimeout(() => idle(runBake, 1500), 250);   // дебаунс: ползунок отпустили
}
async function runBake() {
  const want = bakeWant, blob = W.blob;
  if (!want || !blob) return;
  if (bakeBusy) { clearTimeout(bakeT); bakeT = setTimeout(() => idle(runBake, 1500), 250); return; }
  bakeBusy = true;
  const t0 = Date.now(), ver = W.ver;
  try {
    const r = await bakeImage(blob, want.spec);
    if (W.blob !== blob || W.ver !== ver) return;               // обои успели сменить
    const url = URL.createObjectURL(r.blob);
    if (!(await predecode(url))) { URL.revokeObjectURL(url); throw new Error('запечённая картинка не раскодировалась'); }
    if (W.blob !== blob) { URL.revokeObjectURL(url); return; }
    const old = W.bakedUrl; W.bakedUrl = url; W.bakedKey = want.key;
    if (bakeWant === want) bakeWant = null;
    dbDo('readwrite', (st) => st.put({ blob: r.blob, key: want.key, t: Date.now() }, BAKE_ID)).catch((e) => log('wall', 'запечённая картинка не записалась (нужна только для быстрого запуска): ' + errName(e), 'w'));
    log('wall', 'запечено: затемнение ' + want.spec.dim + ' %, размытие ' + want.spec.blur + ' px, ' + want.spec.scrim + ', ' + r.w + '×' + r.h + ' ' + Math.round(r.blob.size / 1024) + ' КБ, ' + (Date.now() - t0) + ' мс');
    try { want.redo && want.redo(); } catch { /* */ }
    if (old) setTimeout(() => { try { URL.revokeObjectURL(old); } catch { /* */ } }, 3000);
  } catch (e) {
    bakeFail = want.key; if (bakeWant === want) bakeWant = null;
    log('wall', 'запекание не вышло — прежний путь (CSS): ' + errName(e) + ', затемнение ' + want.spec.dim + ' %, размытие ' + want.spec.blur + ' px', 'w');
  } finally { bakeBusy = false; }
}

/* ---------- автонастройка по анализу ---------- */

// mode 'new' — обои поставлены/заменены: рекомендации ко всем параметрам, которые человек не менял для ЭТИХ обоев (флаги сбрасываются);
// при выключенном «Авто» ничего не трогаем. mode 'reset' — кнопка «Сбросить на авто»: рекомендации возвращаются и «Авто» включается.
export function wallRec(settings) {
  const an = anNow(); if (!an) return null;
  return recommend(an, { kind: an.kind || lumKind(an.lum), extra: settings && settings.glassMode === 'frost' ? 0 : DIM_EXTRA });
}
export function wallTune(settings, mode = 'new') {
  const r = settings && wallRec(settings); if (!r) return false;
  if (mode === 'new' && settings.glassWallAuto === false) { log('wall', 'новые обои: «Авто» выключено — затемнение и размытие не тронуты'); return false; }
  settings.glassWallDim = r.dimRec; settings.glassWallBlur = r.blurRec;
  settings.glassWallDimUser = false; settings.glassWallBlurUser = false; settings.glassWallTuned = false;
  if (mode === 'reset') settings.glassWallAuto = true;
  log('wall', 'авто-настройка (' + mode + '): затемнение ' + r.dimRec + ' %, размытие ' + r.blurRec + ' px, заливка +' + r.fillBoost + ', усиление текста ' + (r.textBoost ? 'да' : 'нет') + ', контраст ' + r.contrast);
  return true;
}

/* ---------- применение к html (зовёт settings.js: applyGlass) ---------- */

export function wallApply(settings, de, redo) {
  const an = W.url ? anNow() : null, sd = W.url ? (W.sd == null ? (flagRead() || {}).sd : W.sd) : null;
  const busy = isBusy(sd) || (an && an.busy >= 0.5), g = normGlass(settings, !!busy);
  de.setAttribute('data-gmode', g.mode);
  let dimV = g.dim / 100, blurV = g.blur + 'px';
  if (W.url) {
    const lum = W.lum == null ? (flagRead() || {}).lum : W.lum;
    const kind = an && an.kind ? an.kind : typeof lum === 'number' ? lumKind(lum) : null;
    let src = W.url, baked = false;
    const sc = scrimOf(kind);
    if (sc && (g.dim > 0 || g.blur > 0)) {
      const key = bakeKey(W.ver, g.dim, g.blur, sc);
      if (W.bakedUrl && W.bakedKey === key) { src = W.bakedUrl; baked = true; dimV = 0; blurV = '0px'; }
      else if (bakeSupported(g.blur)) bakeSoon(key, { dim: g.dim, blur: g.blur, scrim: sc }, redo);   // пока — предпросмотр прежним CSS
    }
    de.setAttribute('data-wall', '');
    de.style.setProperty('--gl-wall', 'url("' + src + '")');
    if (baked) de.setAttribute('data-wall-baked', ''); else de.removeAttribute('data-wall-baked');
    if (kind) de.setAttribute('data-wall-lum', kind); else de.removeAttribute('data-wall-lum');
    if (busy) de.setAttribute('data-wall-busy', ''); else de.removeAttribute('data-wall-busy');
    const auto = settings.glassWallAuto !== false && an, boost = auto && an.textBoost, fb = auto ? Math.max(0, Math.min(8, Math.round((an.fillBoost || 0)))) : 0;
    if (boost) de.setAttribute('data-wall-text', 'boost'); else de.removeAttribute('data-wall-text');
    if (fb) de.style.setProperty('--gl-wfill', fb + '%'); else de.style.removeProperty('--gl-wfill');
  } else {
    ['data-wall', 'data-wall-lum', 'data-wall-busy', 'data-wall-baked', 'data-wall-text'].forEach((a) => de.removeAttribute(a));
    de.style.removeProperty('--gl-wall'); de.style.removeProperty('--gl-wfill');
    wallEnsure(redo);
  }
  de.style.setProperty('--gl-wall-dim', String(dimV));
  de.style.setProperty('--gl-wall-blur', blurV);
}
export function wallStrip(de) {
  ['data-wall', 'data-wall-lum', 'data-wall-busy', 'data-wall-baked', 'data-wall-text', 'data-gmode'].forEach((a) => de.removeAttribute(a));
  ['--gl-wall', '--gl-wall-dim', '--gl-wall-blur', '--gl-wfill'].forEach((k) => de.style.removeProperty(k));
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

// Анализ на уменьшенной копии AN_W×AN_H (портретный экран; обрезка cover — как обои видны на телефоне). Ошибка анализа не мешает поставить обои.
export function analyzeCanvas(cv) {
  const t0 = Date.now(), sm = document.createElement('canvas'); sm.width = AN_W; sm.height = AN_H;
  const sx = sm.getContext('2d', { willReadFrequently: true });
  const k = Math.max(AN_W / cv.width, AN_H / cv.height), sw = AN_W / k, sh = AN_H / k;
  sx.drawImage(cv, (cv.width - sw) / 2, (cv.height - sh) / 2, sw, sh, 0, 0, AN_W, AN_H);
  const px = sx.getImageData(0, 0, AN_W, AN_H).data;
  try {
    const an = analyzePixels(px, AN_W, AN_H);
    if (an) { an.ms = Date.now() - t0; return { an, lum: an.lum, sd: an.sd }; }
  } catch (e) { log('wall', 'анализ обоев не удался — только яркость: ' + errName(e), 'w'); }
  return { an: null, lum: meanLum(px), sd: lumSpread(px) };
}

// Уменьшить до WALL_MAX (createImageBitmap с resize — большое фото не раздувается в памяти) → { blob, lum, sd, an, w, h }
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
    await new Promise((r) => setTimeout(r, 0));                      // анализ — не в том же кадре, что и разбор файла
    const { an, lum, sd } = analyzeCanvas(cv);
    const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', WALL_Q));
    if (!blob) throw Object.assign(new Error('JPEG не получился'), { code: 'encode' });
    log('wall', 'обои обработаны: ' + (file.type || '?') + ' ' + im.naturalWidth + '×' + im.naturalHeight + ' ' + Math.round(file.size / 1024) + ' КБ → ' + sz.w + '×' + sz.h + ' ' + Math.round(blob.size / 1024) + ' КБ, яркость ' + lum.toFixed(2) + ', разброс ' + sd.toFixed(2) + (an ? ', вид ' + an.kind + ', пёстрость ' + an.busy + ', цвета ' + an.colors.map((c) => c.hex + ' ' + Math.round(c.share * 100) + '%').join(' ') + ', рек. затемнение ' + an.dimRec + ' %, размытие ' + an.blurRec + ' px, анализ ' + an.ms + ' мс' : ', без анализа') + ', ' + (Date.now() - t0) + ' мс');
    return { blob, lum, sd, an, w: sz.w, h: sz.h };
  } finally { if (bmp && bmp.close) bmp.close(); URL.revokeObjectURL(u); }
}

// Поставить обои из файла. settings — если дан, затемнение и размытие подбираются по обоям (wallTune 'new').
// Результат: { ok:true, tuned } | { ok:false, why:'type'|'big'|'read'|'quota'|'disk' }; старые обои при отказе не страдают
export async function wallSet(file, settings) {
  let p;
  try { p = await wallProcess(file); } catch (e) { const why = e && e.code ? e.code : 'read'; log('wall', 'обои не обработаны (' + why + '): ' + errName(e) + (file ? ', ' + (file.type || '?') + ' ' + Math.round((file.size || 0) / 1024) + ' КБ' : ''), 'w'); return { ok: false, why }; }
  const t = Date.now();
  try { await dbDo('readwrite', (st) => { st.delete(BAKE_ID); return st.put({ blob: p.blob, lum: p.lum, sd: p.sd, an: p.an, w: p.w, h: p.h, t }, WALL_ID); }); }
  catch (e) { const why = isQuotaErr(e) ? 'quota' : 'disk'; log('wall', 'обои не записались в хранилище (' + why + '): ' + errName(e), 'w'); return { ok: false, why }; }
  flagWrite({ lum: p.lum, sd: p.sd, an: p.an });
  release(); W.url = URL.createObjectURL(p.blob); W.blob = p.blob; W.ver = t; W.lum = p.lum; W.sd = p.sd; W.an = p.an; W.loaded = true; bakeFail = '';
  return { ok: true, tuned: settings ? wallTune(settings, 'new') : false };
}

export async function wallClear() {
  release(); W.loaded = true;
  flagWrite(null);
  try { await dbDo('readwrite', (st) => { st.delete(BAKE_ID); return st.delete(WALL_ID); }); log('wall', 'обои убраны'); return true; }
  catch (e) { log('wall', 'обои сняты с экрана, но из хранилища не удалились: ' + errName(e), 'w'); return false; }
}
