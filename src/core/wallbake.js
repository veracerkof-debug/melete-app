// Запекание обоев (слово автора 02.12.2026): затемнение и размытие — в саму картинку, а не фильтром на каждом кадре.
// Производная картинка лежит отдельной записью в IndexedDB `melete.wall` (ключ `baked`), оригинал остаётся для пересчёта.
// Нет возможности (нет ctx.filter при размытии, нет createImageBitmap) — прежний путь: CSS (--gl-wall-dim градиентом, --gl-wall-blur фильтром).
export const BAKE_Q = 0.86, BAKE_ID = 'baked';

// Ключ кэша: версия обоев, затемнение, размытие, цвет скрима (тема эффективная)
export const bakeKey = (ver, dim, blur, scrim) => [ver || 0, dim, blur, scrim].join('|');
export const scrimOf = (kind) => (kind === 'dark' ? 'black' : kind === 'light' ? 'white' : null);
// Уменьшение перед размытием: сильное размытие считаем на 1/4, среднее — на 1/2 (растягивает картинку браузер при показе, размытие это скрывает)
export const bakeScale = (blur) => (blur <= 0 ? 1 : blur >= 12 ? 0.25 : 0.5);

export function bakeSupported(blur) {
  try {
    if (typeof createImageBitmap !== 'function') return false;
    if (blur > 0) {
      const cx = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1).getContext('2d') : document.createElement('canvas').getContext('2d');
      return !!cx && 'filter' in cx;
    }
    return true;
  } catch { return false; }
}

const mk = (w, h) => { if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const toBlob = (cv) => (cv.convertToBlob ? cv.convertToBlob({ type: 'image/jpeg', quality: BAKE_Q }) : new Promise((ok) => cv.toBlob(ok, 'image/jpeg', BAKE_Q)));

// blob (оригинал) → Blob (JPEG с затемнением и размытием); dim 0..60 (%), blur px, scrim 'white'|'black'
export async function bakeImage(blob, { dim, blur, scrim }) {
  await new Promise((r) => setTimeout(r, 0));                  // не в том же кадре, что и жест
  const bmp = await createImageBitmap(blob);
  try {
    const k = bakeScale(blur), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const cv = mk(w, h), cx = cv.getContext('2d');
    if (blur > 0) {
      const r = blur * k, pad = Math.ceil(r * 2);              // картинка чуть шире холста, чтобы края размытия не светлели
      cx.filter = 'blur(' + r + 'px)'; cx.drawImage(bmp, -pad, -pad, w + pad * 2, h + pad * 2); cx.filter = 'none';
    } else cx.drawImage(bmp, 0, 0, w, h);
    if (dim > 0) { cx.globalAlpha = Math.min(1, dim / 100); cx.fillStyle = scrim; cx.fillRect(0, 0, w, h); cx.globalAlpha = 1; }
    const out = await toBlob(cv);
    if (!out) throw new Error('JPEG не получился');
    return { blob: out, w, h };
  } finally { if (bmp.close) bmp.close(); }
}

// Дождаться раскодирования картинки до подмены адреса на экране — без мигания
export function predecode(url) {
  return new Promise((res) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(true); im.onerror = () => res(false); im.src = url; if (im.decode) im.decode().then(() => res(true), () => res(false)); });
}
