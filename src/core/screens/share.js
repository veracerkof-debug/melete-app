// Обмен с командой: «Отправить» (песни, их табы и ноты, по желанию записи; сет-лист репетиции) и «Принять» файл .melete.
// Логика и формат — src/core/share.js; отправка — системное «Поделиться» (Android) или «Поделиться»/сохранение (веб).
import { keysText } from '../songkeys.js';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { t, tn, getLang } from '../../i18n/index.js';
import { esc, sheet, snav, toast, seg } from '../../ui/index.js';
import { emptySong } from '../library.js';
import { log, logErr } from '../log.js';
import { weekdays } from './common.js';
import { coreHelp } from '../help.js';
import { isDesktop, saveFile } from '../desktop.js';
import { DEV } from '../variants.js';
import { WEB, SHOWCASE } from '../platform.js';

const Share = Capacitor.isNativePlatform() ? registerPlugin('Share') : null;
export const SHARE_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M8 7.5 12 3.5l4 4M6 11H5v9h14v-9h-1"/></svg>';

const mb = (n) => (n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => { const b = atob(s), u8 = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i); return u8; };
const when = (ts) => new Date(ts).toLocaleString(getLang() === 'uz' ? 'uz-Latn' : getLang(), { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const chk = (attrs, on) => '<input type="checkbox" ' + attrs + (on ? ' checked' : '') + ' style="width:22px;height:22px;margin-right:12px;flex:none">';

// Отправить текст: Android — выбор приложения; веб — «Поделиться» браузера; иначе — в буфер обмена ('copied')
export async function sendText(text, title = 'Melete') {
  if (Share) { await Share.text({ text, title }); return 'shared'; }
  if (navigator.share) { try { await navigator.share({ text, title }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; } }
  await navigator.clipboard.writeText(text);
  return 'copied';
}

// Отправить готовый файл: Android — выбор приложения; компьютер — «Сохранить как»; веб — «Поделиться» браузера или скачивание
const logSend = (name, size, type, err, ms) => { try { log('share', (err ? 'отправка не удалась: ' + (err.message || err) : ms != null ? 'отправлено за ' + ms + ' мс' : 'отправка') + ' · ' + name + ' · ' + (size / 1048576).toFixed(1) + ' МБ · ' + type, err ? 'w' : undefined); } catch { /* журнал недоступен */ } };
// u8 — Uint8Array или Blob. Запись на сотни мегабайт передают Blob: на Android она уходит кусками прямо из него и целиком в память не читается
// (отчёт 06.12.2026: час записи, 387 МБ, при отправке телефон с 4 ГБ зависал на минуты, приложение выгружалось и ничего не уходило)
export async function sendFile(u8, name, title, type = 'application/octet-stream', onStep = () => {}) {
  if (Share && typeof Blob !== 'undefined' && u8 instanceof Blob) {
    const CH = 3 << 20, blob = u8, t0 = Date.now();
    logSend(name, blob.size, type);
    try {
      if (blob.size <= CH) await Share.send({ name, data: b64(new Uint8Array(await blob.arrayBuffer())), title, text: title, mime: type });
      else {
        for (let o = 0; o < blob.size; o += CH) { await Share.put({ name, data: b64(new Uint8Array(await blob.slice(o, o + CH).arrayBuffer())), append: o > 0 }); onStep(Math.min(1, (o + CH) / blob.size)); }
        await Share.send({ name, ready: true, title, text: title, mime: type });
      }
    } catch (e) { logSend(name, blob.size, type, e, Date.now() - t0); throw e; }
    logSend(name, blob.size, type, null, Date.now() - t0);
    return 'shared';
  }
  if (typeof Blob !== 'undefined' && u8 instanceof Blob) u8 = new Uint8Array(await u8.arrayBuffer()); // веб и компьютер: файл берётся целиком
  if (Share) {
    // большой файл (запись, видео) — частями по 3 МБ: одна строка base64 на десятки мегабайт не пролезает через мост
    const CH = 3 << 20;
    if (u8.length <= CH) await Share.send({ name, data: b64(u8), title, text: title, mime: type });
    else {
      for (let o = 0; o < u8.length; o += CH) await Share.put({ name, data: b64(u8.subarray(o, o + CH)), append: o > 0 });
      await Share.send({ name, ready: true, title, text: title, mime: type });
    }
    return 'shared';
  }
  if (isDesktop()) return saveFile(u8, name, type); // компьютер: «Сохранить как»
  const file = new File([u8], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  }
  const url = URL.createObjectURL(file), a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}

// Отправить несколько файлов одним «Поделиться». list: [{ blob, name, type }]; onStep(i, n) — ход подготовки.
// Android — каждый файл кусками по 3 МБ прямо из Blob (запись на сотни мегабайт целиком в память не читается),
// потом один выбор приложения на все (ACTION_SEND_MULTIPLE); компьютер — «Сохранить как» по очереди;
// веб — «Поделиться» браузера всеми файлами, не умеет — скачивание по одному. → 'shared' | 'saved' | 'cancel'
export async function sendFiles(list, title = 'Melete', onStep = () => {}) {
  const xs = list.filter((x) => x && x.blob);
  if (!xs.length) throw new Error('nofile');
  if (xs.length === 1 && !Share) return sendFile(new Uint8Array(await xs[0].blob.arrayBuffer()), xs[0].name, title, xs[0].type || xs[0].blob.type);
  if (Share) {
    const CH = 3 << 20, names = [];
    for (let i = 0; i < xs.length; i++) {
      onStep(i, xs.length);
      const { blob } = xs[i];
      let name = xs[i].name;
      while (names.includes(name)) name = name.replace(/(\.[^.]*)?$/, (e) => ' (' + (names.length + 1) + ')' + (e || ''));
      names.push(name);
      for (let o = 0; o === 0 || o < blob.size; o += CH) {
        const part = new Uint8Array(await blob.slice(o, o + CH).arrayBuffer());
        await Share.put({ name, data: b64(part), append: o > 0, keep: i > 0 });
      }
    }
    const types = [...new Set(xs.map((x) => (x.type || x.blob.type || '').split('/')[0]).filter(Boolean))];
    await Share.sendMany({ names, title, mime: types.length === 1 ? types[0] + '/*' : '*/*' });
    return 'shared';
  }
  if (isDesktop()) {
    let r = 'saved';
    for (let i = 0; i < xs.length; i++) { onStep(i, xs.length); r = await saveFile(new Uint8Array(await xs[i].blob.arrayBuffer()), xs[i].name, xs[i].type || xs[i].blob.type); if (r === 'cancel') break; }
    return r;
  }
  const files = xs.map((x) => new File([x.blob], x.name, { type: x.type || x.blob.type }));
  if (navigator.canShare && navigator.canShare({ files })) {
    try { await navigator.share({ files, title }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  }
  for (const f of files) {
    const url = URL.createObjectURL(f), a = document.createElement('a');
    a.href = url; a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  return 'saved';
}

// Есть ли сопряжённое устройство Melete, куда можно прямо отправить пакет (Melete DEV; точная проверка роли — в шторке отправки)
const xferHere = () => { if (!DEV || WEB || SHOWCASE) return false; try { const m = JSON.parse(localStorage.getItem('melete.sync')) || {}; return !!(m.pc || Object.keys(m.devs || {}).length); } catch { return false; } };
// Шторка «Отправить команде». songIds — отмеченные сразу; ev — событие календаря (сет-лист) или null;
// all — показать все песни для выбора (из списка песен)
export function shareSheet(app, { songIds = [], ev = null, all = false } = {}) {
  const S = () => app.store.songs();
  const order = ev ? (ev.songs || []) : songIds;
  const list = (all ? [...order.map((id) => app.store.songById(id)).filter(Boolean), ...S().filter((s) => !order.includes(s.id)).sort((a, b) => a.title.localeCompare(b.title))] : order.map((id) => app.store.songById(id)).filter(Boolean));
  const on = new Set(order.filter((id) => app.store.songById(id)));
  const o = { tabs: true, audio: false, set: !!ev };
  coreHelp(app, 'share');
  let busy = false;
  const fl = async () => (await import('../share.js')).filesFor(app.files ? [...app.files.list('tab'), ...app.files.list('audio')] : [], [...on], o);
  let size = 0;
  const upd = () => fl().then((f) => { size = f.reduce((x, r) => x + (r.size || (r.blob && r.blob.size) || 0), 0); const z = api.el.querySelector('[data-shsize]'); if (z) z.textContent = sizeTxt(f.length); });
  const sizeTxt = (n) => (n ? tn('share.files', n) + ' · ' + mb(size) : t('share.noFiles'));
  const api = sheet(() => snav(t('share.title'), { left: '<button class="link l" data-close>' + t('ui.cancel') + '</button>', right: '<button class="link b r" data-sh="go"' + (on.size ? '' : ' disabled') + '>' + t('share.send') + '</button>' }) +
    (ev ? '<div class="hdr">' + t('share.setlist') + '</div><div class="group"><label class="cell">' + chk('data-sho="set"', o.set) + '<span class="grow"><span>' + esc(ev.title || t('cal.kind.rehearsal')) + '</span><span class="st l2" style="display:block;font-size:12.5px">' + esc(when(ev.start) + (ev.place ? ' · ' + ev.place : '')) + '</span></span></label></div>' : '') +
    '<div class="hdr">' + tn('share.songs', on.size) + (all && list.length > 1 ? ' · <button class="link" data-sh="allsel" style="min-height:0;font-size:inherit">' + t(on.size === list.length ? 'share.none' : 'share.all') + '</button>' : '') + '</div>' +
    (list.length ? '<div class="group">' + list.map((s, i) => '<label class="cell">' + chk('data-shs="' + s.id + '"', on.has(s.id)) + '<span class="grow"><span>' + (ev ? (i + 1) + '. ' : '') + esc(s.title) + '</span><span class="st l2" style="display:block;font-size:12.5px">' +
      esc([s.artist, keysText(s), s.targetBpm ? s.targetBpm + ' BPM' : '', s.notes ? t('share.hasText') : ''].filter(Boolean).join(' · ')) + '</span></span></label>').join('') + '</div>' : '<p class="ftr">' + t('share.empty') + '</p>') +
    '<div class="hdr">' + t('share.with') + '</div><div class="group"><label class="cell">' + chk('data-sho="tabs"', o.tabs) + '<span class="grow">' + t('share.tabs') + '</span></label>' +
    '<label class="cell">' + chk('data-sho="audio"', o.audio) + '<span class="grow">' + t('share.audio') + '</span></label>' +
    '<div class="cell"><span class="grow l2" data-shsize>…</span></div></div>' +
    '<p class="ftr">' + t('share.hint') + '</p>' +
    (xferHere() ? '<div class="group"><button class="cell act center" data-sh="dev"' + (on.size ? '' : ' disabled') + '>' + t('xf.toDev') + '</button></div>' : ''), (el) => {
    el.addEventListener('change', (e) => {
      const d = e.target.dataset;
      if (d.shs) { e.target.checked ? on.add(d.shs) : on.delete(d.shs); api.update(); upd(); }
      else if (d.sho) { o[d.sho] = e.target.checked; upd(); }
    });
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-sh]');
      if (!b) return;
      if (b.dataset.sh === 'allsel') { if (on.size === list.length) on.clear(); else list.forEach((s) => on.add(s.id)); api.update(); upd(); return; }
      if (busy || !on.size) return;
      busy = true;
      try {
        const { pack, shareName } = await import('../share.js');
        const songs = list.filter((s) => on.has(s.id)), files = await fl();
        const set = ev && o.set ? ev : null, title = set ? set.title || t('cal.kind.rehearsal') : songs.length === 1 ? songs[0].title : '';
        const u8 = await pack({ songs, files, set, title });
        const dev = b.dataset.sh === 'dev', name = shareName(set ? set.title || 'setlist' : songs.length === 1 ? songs[0].title : 'songs');
        log('share', (dev ? 'на устройство Melete' : 'отправка') + ': песен ' + songs.length + ', файлов ' + files.length + ', ' + mb(u8.length) + (set ? ', с сет-листом' : ''));
        // сопряжённое устройство Melete: тот же пакет — прямо туда, с «Принять?» на том устройстве (screens/sendto.js)
        if (dev) { api.close(); (await import('./sendto.js')).sendPack(app, u8, name); busy = false; return; }
        const r = await sendFile(u8, name, title || tn('share.songs', songs.length));
        if (r !== 'cancel') { api.close(); if (r === 'saved') toast(t('share.saved')); }
      } catch (err) { logErr('share', err); toast(t('share.fail')); }
      busy = false;
    });
    upd();
  });
  return api;
}

// Шторка «Принять»: что в файле и что с этим сделать (добавить, обновить, пропустить), сет-лист — в календарь
export async function receive(app, u8, name = '', onDone = null) {
  const S = await import('../share.js');
  let un;
  try { un = S.unpack(u8); } catch (e) { toast(t(e.message === 'newer' ? 'share.newer' : e.message === 'empty' ? 'share.empty2' : 'share.notMelete')); return; }
  const m = un.manifest, plan = S.planImport(app.store.songs(), m);
  plan.forEach((p) => { if (p.match && !S.differs(p.match, p.x)) p.same = true; });
  let withSet = !!(m.set && m.set.start), withQuotes = m.quotes.length > 0, withProfile = !!m.profile;
  const pf = m.profile, WD = weekdays();
  const pfLine = pf ? [pf.name, pf.instruments && pf.instruments.map((k) => t('inst.' + k)).join(', '), pf.level && t('level.' + pf.level),
    pf.days && pf.days.map((d, i) => (d ? WD[i] : '')).filter(Boolean).join(' '), pf.goalMin && t('share.goal', { m: Math.round(pf.goalMin / 6) / 10 })].filter(Boolean).join(' · ') : '';
  log('share', 'приём: песен ' + m.songs.length + ', файлов ' + m.files.length + (m.set ? ', с сет-листом' : ''));
  const opts = (p) => (p.match ? [['update', t('share.update')], ['add', t('share.copy')], ['skip', t('share.skip')]] : [['add', t('share.add')], ['skip', t('share.skip')]]);
  const api = sheet(() => snav(t('share.inTitle'), { left: '<button class="link l" data-close>' + t('ui.cancel') + '</button>', right: '<button class="link b r" data-rc="go">' + t('share.accept') + '</button>' }) +
    '<p class="ftr" style="margin-top:0">' + esc(m.title || name.replace(/\.melete$/i, '')) + (m.created ? ' · ' + esc(new Date(m.created).toLocaleDateString(getLang())) : '') + '</p>' +
    (m.set && m.set.start ? '<div class="hdr">' + t('share.setlist') + '</div><div class="group"><label class="cell">' + chk('data-rcset', withSet) + '<span class="grow"><span>' + esc(m.set.title || t('cal.kind.rehearsal')) + '</span><span class="st l2" style="display:block;font-size:12.5px">' +
      esc(when(m.set.start) + (m.set.place ? ' · ' + m.set.place : '')) + '</span><span class="st l2" style="display:block;font-size:12.5px">' + t('share.toCal') + '</span></span></label></div>' : '') +
    // сборники цитат → свои наборы Мелеты; профиль — без часов
    (m.quotes.length ? '<div class="hdr">' + t('share.quotes') + '</div><div class="group"><label class="cell">' + chk('data-rcq', withQuotes) + '<span class="grow">' +
      m.quotes.map((b) => '<span style="display:block">' + esc(b.title) + ' <span class="l2">· ' + tn('share.nq', b.items.length) + '</span></span>').join('') + '</span></label></div>' : '') +
    (pf ? '<div class="hdr">' + t('share.profile') + '</div><div class="group"><label class="cell">' + chk('data-rcp', withProfile) + '<span class="grow"><span>' + esc(pfLine) + '</span>' +
      '<span class="st l2" style="display:block;font-size:12.5px">' + t('share.noHours') + '</span></span></label></div>' : '') +
    (m.songs.length ? '<div class="hdr">' + tn('share.songs', m.songs.length) + '</div><div class="group">' + plan.map((p, i) => {
      const nf = m.files.filter((f) => (f.songs || []).includes(p.x.ref)).length;
      return '<div class="cellcol" style="padding:10px 14px"><div><b>' + esc(p.x.title) + '</b><span class="st l2" style="display:block;font-size:12.5px">' +
        esc([p.x.artist, p.x.key, p.x.targetBpm ? p.x.targetBpm + ' BPM' : '', p.x.notes ? t('share.hasText') : '', nf ? tn('share.files', nf) : ''].filter(Boolean).join(' · ')) + '</span>' +
        (p.match ? '<span class="st" style="display:block;font-size:12.5px;color:var(--tint)">' + t(p.same ? 'share.same' : 'share.exists') + '</span>' : '') + '</div>' +
        seg('rc' + i, opts(p), p.action, p.x.title) + '</div>';
    }).join('') + '</div>' : '') +
    '', (el) => {
    el.addEventListener('change', (e) => {
      if (e.target.hasAttribute('data-rcset')) withSet = e.target.checked;
      if (e.target.hasAttribute('data-rcq')) withQuotes = e.target.checked;
      if (e.target.hasAttribute('data-rcp')) withProfile = e.target.checked;
    });
    el.addEventListener('click', async (e) => {
      const sb = e.target.closest('[data-seg] [data-v]');
      if (sb) { const i = +sb.closest('[data-seg]').dataset.seg.slice(2); plan[i].action = sb.dataset.v; api.update(); return; }
      if (!e.target.closest('[data-rc="go"]')) return;
      try {
        const r = await S.applyImport({ store: app.store, files: app.files, unpacked: un, plan, set: withSet, quotes: withQuotes, profile: withProfile, base: emptySong(app.store.state.settings) });
        log('share', 'принято: новых ' + r.added + ', обновлено ' + r.updated + ', файлов ' + r.files + (r.event ? ', событие' : '') + (r.books ? ', сборников ' + r.books : '') + (r.profile ? ', профиль' : ''));
        api.close();
        toast([m.songs.length ? t('share.done', { a: r.added, u: r.updated, f: r.files }) : '', r.books ? tn('share.booksDone', r.books) : '', r.profile ? t('share.profileDone') : ''].filter(Boolean).join(' · '));
        if (app.render) app.render();
        if (onDone) onDone(r);
      } catch (err) { logErr('share', err); toast(t('share.fail')); }
    });
  });
}

// «Принять файл»: выбрать .melete на устройстве
export function pickFile(app, onDone = null) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.melete,.json,application/json,application/octet-stream,application/zip';
  input.addEventListener('change', async () => {
    const f = input.files[0];
    if (!f) return;
    receive(app, new Uint8Array(await f.arrayBuffer()), f.name, onDone);
  });
  input.click();
}

// Инструкция для нейросети (src/core/aidoc.js): показать, скопировать, отправить файлом
export async function aiDocSheet(app, onDone = null) {
  const { aiDoc } = await import('../aidoc.js');
  const text = aiDoc(getLang());
  coreHelp(app, 'owndata');
  sheet(() => snav(t('ai.short')) + '<p class="ftr" style="margin-top:0">' + t('ai.how') + '</p>' +
    '<div class="group"><button class="cell act" data-ai="copy">' + t('ai.copy') + '</button><button class="cell act" data-ai="send">' + t('ai.send') + '</button>' +
    '<button class="cell act" data-ai="load">' + t('ai.load') + '</button></div>' +
    '<pre class="aidoc">' + esc(text) + '</pre>', (el, sh) => {
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-ai]');
      if (!b) return;
      if (b.dataset.ai === 'copy') {
        try { await navigator.clipboard.writeText(text); toast(t('ai.copied')); } catch { toast(t('share.fail')); }
      } else if (b.dataset.ai === 'send') {
        const r = await sendFile(new TextEncoder().encode(text), 'melete-ai-format.md', t('ai.title'), 'text/markdown');
        if (r === 'saved') toast(t('share.saved'));
      } else { sh.close(); pickFile(app, onDone); }
    });
  });
}

// Меню из списка песен: отправить или принять
export function shareMenu(app) {
  coreHelp(app, 'share');
  const api = sheet(() => snav(t('share.team')) + '<div class="group"><button class="cell act" data-sm="send">' + t('share.sendSongs') + '</button>' +
    '<button class="cell act" data-sm="get">' + t('share.get') + '</button></div>', (el) => {
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sm]');
      if (!b) return;
      api.close();
      if (b.dataset.sm === 'send') shareSheet(app, { all: true });
      else pickFile(app);
    });
  });
}

// Файл .melete, открытый в Melete на Android (из Telegram, почты, файлов)
export function initShareIn(app) {
  if (!Share) return;
  Share.addListener('file', ({ name, data }) => {
    if (!data) return;
    try { receive(app, unb64(data), name); } catch (err) { logErr('share', err); toast(t('share.notMelete')); }
  });
}
