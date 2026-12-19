// «Экран зала» на телефоне музыканта (слово автора 14.12.2026): то, что сейчас на экране для зала, — крупно, своим шрифтом,
// чтобы не оборачиваться. Источники в своей сети Wi-Fi: Holyrics (API Server и веб-вывод) и Deixis (ссылка «Зрители»).
// Чистые функции без DOM и сети: разбор ссылок и ответов в один «кадр». Опрос — feedsrc.js, экран — screens/feed.js.
//
// Кадр: { src: 'holyrics'|'deixis', kind, title, text, ref, next, slide: { n, total } | null, img: { path } | { data } | null,
//         key, bpm, time, songId, countdown: { endsAt, remainingMs, running, label, format, afterZero } | null, sc? — новый вид Библии Deixis }
//   kind: 'text' — слова (песня, текст, объявление), 'verse' — Писание, 'image', 'pdf', 'book', 'video', 'countdown',
//         'blank' — пусто (ничего не показано или «очистить»), 'black' — чёрный экран, 'logo' — заставка, 'screen' — показ экрана
//         компьютера, 'quiz', 'other'.

import { DEV } from './variants.js';
import { WEB, SHOWCASE } from './platform.js';

// Есть только в dev-сборке и только в приложении на телефоне: страница приложения открыта по https, и запрос к http в своей сети
// проходит только через нативный HTTP Capacitor (в браузере и на компьютере WebView его не пропустит)
export const feedOk = () => DEV && !WEB && !SHOWCASE && !!(globalThis.Capacitor && typeof globalThis.Capacitor.isNativePlatform === 'function' && globalThis.Capacitor.isNativePlatform());

/* ---------- общее ---------- */

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', mdash: '—', ndash: '–', hellip: '…' };
// HTML веб-вывода → обычный текст с переносами строк: <br> и концы абзацев — перенос; служебные span Holyrics убираются
export function htmlText(html) {
  return String(html || '')
    .replace(/<span[^>]*id=["']?text-force-update[^>]*>[\s\S]*?<\/span>/gi, '')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
      return ENT[e.toLowerCase()] != null ? ENT[e.toLowerCase()] : m;
    })
    .replace(/\r\n?/g, '\n').replace(/[ \t ]+\n/g, '\n').replace(/\n[ \t ]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
const clean = (s) => String(s == null ? '' : s).replace(/\r\n?/g, '\n').trim();
const isHtml = (s) => /<[a-z][\s\S]*>/i.test(String(s || ''));
const txt = (s) => (isHtml(s) ? htmlText(s) : clean(s));

// Подпись кадра: изменился — экран перерисовывается; тот же — ничего не трогается (опрос идёт часто)
export const frameSig = (f) => (f ? JSON.stringify([f.src, f.kind, f.title, f.text, f.ref, f.next, f.slide, f.img && (f.img.path || (f.img.data || '').length), f.key, f.bpm, f.time, f.countdown && [f.countdown.endsAt, f.countdown.remainingMs, f.countdown.running], f.sc || null]) : '');

const blankFrame = (src, kind = 'blank', extra = {}) => ({ src, kind, title: '', text: '', ref: '', next: '', slide: null, img: null, key: null, bpm: null, time: null, songId: null, countdown: null, ...extra });

/* ---------- Holyrics ---------- */

// Адрес веб-вывода Holyrics (как его показывает Holyrics или как вставили): «192.168.1.5», «http://192.168.1.5:80/stage-view/text»,
// «…/view/text». → { url } — адрес JSON для опроса, или null. Только хост — /view/text.json (основной вывод текста)
export function holyricsWebUrl(input) {
  let s = String(input || '').trim().replace(/\s+/g, '').replace(/,/g, '.');
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
  let u;
  try { u = new URL(s); } catch { return null; }
  let path = u.pathname.replace(/\/+$/, '');
  if (!path) path = '/view/text';
  if (/\/(view|stage-view)\/(text\d?|alert)$/i.test(path)) path += '.json';
  if (!/\.json$/i.test(path)) return null; // не страница вывода текста — не угадываем
  return { url: u.origin + path, origin: u.origin, path };
}
// Ответ веб-вывода → текст или null (ответ не JSON — страница ошибки или ожидания — пропускается, кадр не меняется)
export function holyricsWebText(raw) {
  let p = raw;
  if (typeof raw === 'string') { try { p = JSON.parse(raw.replace(/^﻿/, '')); } catch { return null; } }
  if (!p || typeof p !== 'object') return null;
  if (p.type === 'empty') return '';
  const v = p.map && typeof p.map.text === 'string' ? p.map.text : typeof p.text === 'string' ? p.text : typeof p.content === 'string' ? p.content : null;
  return v == null ? null : htmlText(v);
}

const HR_TYPES = { song: 'text', text: 'text', announcement: 'text', quick_presentation: 'text', automatic_presentation: 'text', verse: 'verse', image: 'image', audio: 'other' };
// Ответ GetCurrentPresentation (data) → кадр. slides — слайды этой презентации из кэша (у Писания API слайдов не даёт);
// song — { key, bpm, time_sig } из GetSong; web — текст веб-вывода (если задан): он главнее для Писания и когда слайдов нет
export function frameFromHolyrics(d, { slides = null, song = null, web = null } = {}) {
  if (!d || typeof d !== 'object' || !d.id) return web ? { ...blankFrame('holyrics', 'text'), text: web } : blankFrame('holyrics');
  const st = String(d.slide_type || 'default');
  const meta = song ? { key: song.key || null, bpm: song.bpm ? Math.round(+song.bpm) || null : null, time: song.time_sig || null } : {};
  const base = { ...blankFrame('holyrics'), title: clean(d.name), songId: d.song_id != null ? String(d.song_id) : null, ...meta };
  if (st === 'black') return { ...base, kind: 'black' };
  if (st === 'blank' || st === 'wallpaper' || st === 'final_slide') return { ...base, kind: 'blank' };
  const list = Array.isArray(slides) ? slides : Array.isArray(d.slides) ? d.slides : [];
  const n = Math.max(1, Math.round(+d.slide_number || 1)), total = Math.max(0, Math.round(+d.total_slides || list.length || 0));
  const cur = list.find((x) => +x.number === n) || list[n - 1] || null, nx = list.find((x) => +x.number === n + 1) || list[n] || null;
  const kind = HR_TYPES[d.type] || 'other';
  const text = (kind === 'verse' || !cur) && web != null ? web : cur ? txt(cur.text) : '';
  const img = cur && cur.preview ? { data: String(cur.preview).startsWith('data:') ? cur.preview : 'data:image/jpeg;base64,' + cur.preview } : null;
  return { ...base, kind: kind === 'other' && text ? 'text' : kind, text, ref: kind === 'verse' ? clean(d.name) : clean(cur && cur.slide_description), next: nx ? txt(nx.text) : '', slide: total ? { n, total } : null, img };
}

/* ---------- Deixis ---------- */

// Ссылка «Зрители» из пульта Deixis (QR): http://192.168.1.20:8095/view?k=КЛЮЧ → { base, key } или null
export function parseDeixisLink(input) {
  const s = String(input || '').trim();
  let u;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : 'http://' + s); } catch { return null; }
  const key = u.searchParams.get('k') || '';
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(key)) return null;
  const tk = u.searchParams.get('t') || ''; // токен пульта (ссылка вида «Сцена» с компьютера) — Deixis тогда отдаёт и следующий слайд
  return /^[A-Za-z0-9_-]{8,128}$/.test(tk) ? { base: u.origin, key, token: tk } : { base: u.origin, key };
}
// Адрес опроса состояния (Deixis: GET /view/state, долгий ответ — до 20 с ждёт перемены после rev)
export const deixisStateUrl = (link, rev = null, token = '') => link.base + '/view/state?k=' + encodeURIComponent(link.key) + (rev != null ? '&v=' + encodeURIComponent(String(rev)) : '') + (token ? '&t=' + encodeURIComponent(token) : '');
// Картинка кадра Deixis: путь из кадра (img.path) → полный адрес с ключом и шириной (Deixis уменьшает сам)
export const deixisImgUrl = (link, path, w = 0) => link.base + path + (path.includes('?') ? '&' : '?') + 'k=' + encodeURIComponent(link.key) + (w > 0 ? '&w=' + Math.round(w) : '');

// Новый вид Библии Deixis 0.10.79 (PR 20 deixis-app, «Вид Библии»): переводы друг под другом через черту, внизу (или вверху) общий
// адрес на двух языках, мелко — короткие названия переводов и часть длинного стиха «1/2»; выравнивание и предел кегля — из слайда.
// Узнаётся по новым полям (Deixis пишет их всегда, пусть null: encodeDefaults). Слайды без них, «рядом в две колонки» и с адресом
// у каждого перевода — прежним видом (адрес сверху, тексты подряд). → { blocks: [{ text, label }], ref, modules, part, top, align, size } | null
//   align: 'left' | 'center' | 'right' (слайд, иначе тема слайдов); size: предел кегля в зале, доля меньшей стороны (A− 0,055 … A+ 0,085), null — «Авто»
const SC_NEW = ['modules', 'part', 'align', 'sizeLimit'];
const SC_ALIGN = { LEFT: 'left', CENTER: 'center', RIGHT: 'right' };
function deixisScripture(c, blocks) {
  if (!SC_NEW.some((k) => k in c) || c.sideBySide || !blocks.length || blocks.some((b) => b && clean(b.ref))) return null;
  const size = +c.sizeLimit;
  return {
    blocks: blocks.map((b) => ({ text: clean(b && b.text), label: clean(b && b.label) })).filter((b) => b.text),
    ref: clean(c.ref), modules: clean(c.modules), part: clean(c.part), top: c.refPosition === 'TOP',
    align: SC_ALIGN[c.align] || SC_ALIGN[c.style && c.style.align] || 'center',
    size: size > 0 && size < 1 ? size : null,
  };
}

// Слайд Deixis (Content) → { kind, title, text, ref, img, countdown, sc }
function deixisContent(c, bookRev = '') {
  if (!c || typeof c !== 'object') return { kind: 'blank' };
  switch (c.type) {
    case 'text': return { kind: 'text', text: clean(c.text), ref: clean(c.ref) };
    case 'scripture': {
      const blocks = Array.isArray(c.blocks) ? c.blocks : [];
      const f = { kind: 'verse', text: blocks.map((b) => clean(b && b.text)).filter(Boolean).join('\n\n'), ref: clean(c.ref || (blocks[0] && blocks[0].ref)) };
      const sc = deixisScripture(c, blocks);
      return sc ? { ...f, sc } : f;
    }
    case 'image': return c.file && c.file.sha256 ? { kind: 'image', title: clean(c.file.name), img: { path: '/view/file/' + c.file.sha256 } } : { kind: 'other' };
    case 'pdf': return c.file && c.file.sha256 ? { kind: 'pdf', title: clean(c.file.name), img: { path: '/view/page/' + c.file.sha256 + '/' + Math.max(0, Math.round(+c.page || 0)) } } : { kind: 'other' };
    case 'book': return { kind: 'book', title: clean(c.title), img: bookRev ? { path: '/view/book/' + bookRev } : null };
    case 'video': return { kind: 'video', title: clean(c.file && c.file.name) };
    case 'countdown': return { kind: 'countdown', title: clean(c.label), countdown: { endsAt: +c.endsAt || 0, remainingMs: +c.remainingMs || 0, running: c.running !== false, label: clean(c.label), format: c.format || 'AUTO', afterZero: c.afterZero || 'HOLD' } };
    case 'quiz': return { kind: 'quiz' };
    case 'screen': return { kind: 'screen' };
    default: return { kind: 'other' };
  }
}
// Ответ /view/state ({ rev, state: ViewerState }) → { rev, frame, offset } (offset — поправка часов Deixis для отсчёта, мс)
export function frameFromDeixis(poll, localNow = Date.now()) {
  if (!poll || typeof poll !== 'object' || !poll.state || typeof poll.state !== 'object') return null;
  const s = poll.state, mode = String(s.mode || 'NORMAL');
  const offset = s.now ? localNow - +s.now : 0;
  const rev = poll.rev != null ? poll.rev : null;
  if (mode === 'BLACK' || mode === 'AWAY') return { rev, offset, frame: blankFrame('deixis', 'black') };
  if (mode === 'LOGO') return { rev, offset, frame: blankFrame('deixis', 'logo', { img: s.logoImage && s.logoImage.sha256 ? { path: '/view/file/' + s.logoImage.sha256 } : null }) };
  const c = deixisContent(s.content, s.bookRev || '');
  // «Очистить» (CLEAR) убирает слова со слайда, фон остаётся: музыканту — пусто
  if (mode === 'CLEAR' && (c.kind === 'text' || c.kind === 'verse')) return { rev, offset, frame: blankFrame('deixis') };
  const nx = s.next ? deixisContent(s.next) : null;
  return { rev, offset, frame: { ...blankFrame('deixis'), ...c, next: nx && (nx.kind === 'text' || nx.kind === 'verse') ? nx.text : '' } };
}

// Сколько осталось на отсчёте сейчас (как у Deixis: по часам приёмника), мс; может быть меньше нуля
export function countdownLeft(cd, offset = 0, localNow = Date.now()) {
  if (!cd) return 0;
  return cd.running && cd.endsAt ? cd.endsAt - (localNow - offset) : cd.remainingMs;
}
// «4:05», «1:02:03», «+0:12» — как на экране зала (без долей секунды)
export function countdownText(cd, left) {
  const v = Math.abs(left), over = left < 0;
  if (over && cd && cd.afterZero === 'HIDE') return '';
  if (over && !(cd && cd.afterZero === 'OVERTIME')) return '0:00';
  const ts = over ? Math.floor(v / 1000) : Math.ceil(v / 1000), h = Math.floor(ts / 3600), m = Math.floor(ts / 60) % 60, sec = String(ts % 60).padStart(2, '0');
  const f = (cd && cd.format) || 'AUTO';
  const body = f === 'S' ? String(ts) : f === 'MS' ? Math.floor(ts / 60) + ':' + sec : f === 'HMS' || h > 0 ? h + ':' + String(m).padStart(2, '0') + ':' + sec : m + ':' + sec;
  return (over ? '+' : '') + body;
}

// Строка о песне: «G · 72 bpm · 4/4» (что есть)
export const metaLine = (f) => (f ? [f.key || '', f.bpm ? f.bpm + ' bpm' : '', f.time || ''].filter(Boolean).join(' · ') : '');
