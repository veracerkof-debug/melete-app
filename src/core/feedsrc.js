// «Экран зала» — опрос источников в своей сети (логика разбора — feed.js, экран — screens/feed.js). Только пока экран открыт и
// виден (правило 3: сеть — по действию человека, только к адресам, которые он вписал или отсканировал; внешних запросов нет).
// На Android — нативный HTTP Capacitor: приложение открыто по https, а Holyrics и Deixis в сети — по http (WebView такой запрос не
// пропустит; картинки тоже приходят нативно и показываются как data:). Ошибки не рвут экран: последний кадр остаётся, связь
// восстанавливается сама с паузой 1–2–5 с. Каждое событие связи — в журнал `feed` (правило 15): способ, адрес, шаги, итог, код причины.
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { log } from './log.js';
import { holyricsCall, apiBase } from './holyrics.js';
import { feedOk, frameFromHolyrics, frameFromDeixis, holyricsWebUrl, holyricsWebText, parseDeixisLink, deixisStateUrl, deixisImgUrl, frameSig } from './feed.js';

export const feedAvail = feedOk;
export const POLL_MS = 500, DEIXIS_GAP_MS = 150, RETRY = [1000, 2000, 5000];

// GET в своей сети. type: 'text' | 'blob' (картинка → data:). → { status, data, type }
export async function lanGet(url, { type = 'text', connect = 4000, read = 8000 } = {}) {
  if (Capacitor.isNativePlatform()) {
    const r = await CapacitorHttp.request({ method: 'GET', url, responseType: type === 'blob' ? 'blob' : 'text', connectTimeout: connect, readTimeout: read, headers: { Accept: type === 'blob' ? 'image/*' : 'application/json' } });
    const h = Object.fromEntries(Object.entries(r.headers || {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
    return { status: r.status, data: r.data, type: h['content-type'] || '' };
  }
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), connect + read);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (type === 'blob') { const b = await r.blob(); return { status: r.status, data: await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1] || ''); fr.readAsDataURL(b); }), type: b.type }; }
    return { status: r.status, data: await r.text(), type: r.headers.get('content-type') || '' };
  } finally { clearTimeout(tm); }
}
const asJson = (d) => { if (d && typeof d === 'object') return d; try { return JSON.parse(String(d || '').replace(/^﻿/, '')); } catch { return null; } };
const short = (e) => String((e && (e.reason || e.status || e.message)) || e).slice(0, 80);

// Источник. cfg: { src: 'holyrics', holyrics: { addr, port, token, web } } | { src: 'deixis', link }
// hooks: onFrame(frame, { offset }), onState({ id: 'wait'|'ok'|'error', reason, detail }); full() — нужен ли полный экран (картинки)
export function createFeed(cfg, { onFrame = () => {}, onState = () => {}, full = () => false, imgWidth = () => 1280, now = () => Date.now(), get = lanGet, call = holyricsCall, way = 'кнопка' } = {}) {
  let on = false, timer = 0, sig = '', fails = 0, okOnce = false, lastReason = '', paused = false;
  const st = { id: 'wait', reason: '', detail: '' };
  const setState = (id, reason = '', detail = '') => { if (st.id === id && st.reason === reason) return; Object.assign(st, { id, reason, detail }); onState({ ...st }); };
  const emitFrame = (f, extra = {}) => { const s = frameSig(f); if (s !== sig) { sig = s; onFrame(f, extra); } };
  const fail = (reason, detail) => {
    fails++;
    if (reason !== lastReason || fails === 1 || fails === 10) log('feed', where() + ': нет ответа — код ' + reason + (detail ? ' (' + String(detail).slice(0, 80) + ')' : '') + ', подряд ' + fails + ', последний кадр остаётся', 'w');
    lastReason = reason;
    setState('error', reason, detail);
    return RETRY[Math.min(fails - 1, RETRY.length - 1)];
  };
  const good = (what) => {
    if (fails) log('feed', where() + ': связь восстановлена после ' + fails + ' неудач');
    else if (!okOnce) log('feed', where() + ': первый ответ — ' + what + ' (' + way + ')');
    okOnce = true; fails = 0; lastReason = '';
    setState('ok');
  };
  const where = () => (cfg.src === 'deixis' ? 'Deixis ' + ((parseDeixisLink(cfg.link) || {}).base || '?') : 'Holyrics ' + (apiBase(cfg.holyrics.addr, cfg.holyrics.port) || (holyricsWebUrl(cfg.holyrics.web) || {}).origin || '?'));
  const later = (ms) => { clearTimeout(timer); if (on) timer = setTimeout(step, paused ? Math.max(ms, 3000) : ms); };

  /* ---------- Holyrics ---------- */
  const H = { id: '', slides: null, slidesFor: '', prev: false, songs: new Map(), songErr: false, apiOff: false, webUrl: null };
  async function stepHolyrics() {
    const c = cfg.holyrics || {}, hasApi = !!apiBase(c.addr, c.port) && !!String(c.token || '').trim() && !H.apiOff, web = holyricsWebUrl(c.web);
    if (!hasApi && !web) { setState('error', 'nocfg'); return later(5000); }
    let d = null, webText = null, apiErr = null;
    if (hasApi) {
      try {
        const b = await call(c, 'GetCurrentPresentation', { include_slides: false }, { connect: 3000, read: 4000 });
        d = b.data || null;
        if (d && d.id && (H.id !== d.id || !H.slides || (full() && !H.prev))) {
          // новая презентация — её слайды один раз (с картинками — только в полном экране: превью тяжёлые)
          const t0 = now(), withPrev = !!full();
          const s = await call(c, 'GetCurrentPresentation', { include_slides: true, include_slide_comment: false, include_slide_preview: withPrev, slide_preview_size: '640x360' }, { connect: 3000, read: 8000 });
          H.slides = (s.data && Array.isArray(s.data.slides)) ? s.data.slides : []; H.id = d.id; H.prev = withPrev;
          log('feed', 'Holyrics: презентация «' + String(d.name || '').slice(0, 40) + '» (' + (d.type || '?') + '), слайдов ' + H.slides.length + (withPrev ? ', с картинками' : '') + ', ' + (now() - t0) + ' мс');
        }
        if (d && d.song_id != null && !H.songs.has(String(d.song_id)) && !H.songErr) {
          H.songs.set(String(d.song_id), null);
          try { const g = await call(c, 'GetSong', { id: String(d.song_id) }, { connect: 3000, read: 5000 }); const x = g.data || {}; H.songs.set(String(d.song_id), { key: x.key || null, bpm: x.bpm || null, time_sig: x.time_sig || null }); }
          catch (e) { if (e.reason === 'perm' || e.reason === 'old') { H.songErr = true; log('feed', 'Holyrics: тональность и темп песни недоступны — у токена нет GetSong (' + short(e) + ')', 'w'); } }
        }
      } catch (e) {
        apiErr = e;
        if (e.reason === 'old') { H.apiOff = true; log('feed', 'Holyrics: GetCurrentPresentation нет (Holyrics старее 2.19 или не тот порт) — остаётся только веб-вывод', 'w'); }
      }
    }
    if (web && (!d || !H.slides || !H.slides.length || d.type === 'verse' || apiErr)) {
      try {
        const r = await get(web.url + '?html_type=0&img_id=&css_hash=0&_=' + now(), { connect: 3000, read: 4000 });
        if (r.status >= 400) throw Object.assign(new Error('http'), { reason: 'http', detail: 'HTTP ' + r.status });
        webText = holyricsWebText(r.data);
      } catch (e) { if (!d) return later(fail(e.reason || 'net', e.detail || short(e))); }
    }
    if (apiErr && webText == null) return later(fail(apiErr.reason || 'net', apiErr.detail || short(apiErr)));
    good(d ? 'API' : 'веб-вывод');
    emitFrame(frameFromHolyrics(d, { slides: d && d.id === H.id ? H.slides : null, song: d && d.song_id != null ? H.songs.get(String(d.song_id)) : null, web: webText }));
    return later(POLL_MS);
  }

  /* ---------- Deixis ---------- */
  const D = { rev: null, imgs: new Map() };
  async function stepDeixis() {
    const link = parseDeixisLink(cfg.link);
    if (!link) { setState('error', 'nocfg'); return later(5000); }
    let poll;
    try {
      const r = await get(deixisStateUrl(link, D.rev, link.token || ''), { connect: 4000, read: 30000 });
      if (r.status === 403) { D.rev = null; return later(fail('key', 'HTTP 403') * 2); }
      if (r.status === 404) { return later(fail('old', 'HTTP 404')); } // Deixis без /view/state (старая версия)
      if (r.status >= 400) return later(fail('http', 'HTTP ' + r.status));
      poll = asJson(r.data);
    } catch (e) { return later(fail('net', short(e))); }
    const res = frameFromDeixis(poll, now());
    if (!res) return later(fail('answer', 'не тот ответ'));
    good('состояние трансляции');
    D.rev = res.rev;
    const f = res.frame;
    if (f.img && f.img.path && full()) {
      const url = deixisImgUrl(link, f.img.path, imgWidth());
      if (!D.imgs.has(url)) {
        try {
          const t0 = now(), r = await get(url, { type: 'blob', connect: 4000, read: 15000 });
          if (r.status >= 400) throw Object.assign(new Error('http'), { detail: 'HTTP ' + r.status });
          D.imgs.clear(); D.imgs.set(url, 'data:' + (r.type.split(';')[0] || 'image/jpeg') + ';base64,' + r.data);
          log('feed', 'Deixis: картинка ' + Math.round(String(r.data || '').length * 0.75 / 1024) + ' КБ, ' + (now() - t0) + ' мс');
        } catch (e) { log('feed', 'Deixis: картинку не получить — ' + short(e) + ' (показан текст кадра)', 'w'); }
      }
      if (D.imgs.has(url)) f.img = { data: D.imgs.get(url) };
      else f.img = null;
    } else if (f.img) f.img = null;
    emitFrame(f, { offset: res.offset });
    return later(DEIXIS_GAP_MS); // долгий опрос: следующий запрос ждёт перемены у Deixis; короткий зазор — чтобы не крутиться, если Deixis отвечает сразу
  }

  async function step() {
    if (!on) return;
    try { await (cfg.src === 'deixis' ? stepDeixis() : stepHolyrics()); }
    catch (e) { log('feed', where() + ': сбой опроса — ' + short(e), 'e'); later(RETRY[RETRY.length - 1]); }
  }
  const onVis = () => { paused = !!(globalThis.document && document.hidden); };
  return {
    start() { if (on) return; on = true; sig = ''; log('feed', 'экран зала открыт: ' + where() + (cfg.src === 'holyrics' ? ' (API ' + (cfg.holyrics.token ? 'с токеном' : 'без токена') + ', веб-вывод ' + (holyricsWebUrl(cfg.holyrics.web) ? 'задан' : 'нет') + ')' : '') + ', способ ' + way); globalThis.document && document.addEventListener('visibilitychange', onVis); setState('wait'); step(); },
    stop() { if (!on) return; on = false; clearTimeout(timer); globalThis.document && document.removeEventListener('visibilitychange', onVis); log('feed', 'экран зала закрыт: ' + where() + ', неудач подряд ' + fails); },
    refresh() { sig = ''; H.prev = false; D.rev = null; later(0); }, // смена вида (картинки нужны) — запросить заново
    get state() { return { ...st }; },
  };
}
