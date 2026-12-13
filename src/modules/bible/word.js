// Библия: слово под пальцем, карточка номера Стронга, поиск номера по всей Библии (13.12.2026).
// Двойное касание слова (или удержание — настройка «Жест на слове») открывает шторку «Слово»: номера Стронга крупно,
// словарная форма (по модулю словоформ языка перевода), статья выбранного словаря. Номер → карточка: слово оригинала,
// сколько раз встречается, как переводится, где (по книгам), «Где ещё» — список стихов. Всё считается по модулям на устройстве,
// по книгам частями (src/core/strongsearch.js), модули открываются по очереди; сеть не нужна. Сбои пишутся в журнал и не роняют экран.
import { openModule } from '../../core/mybible-study.js';
import { scanStrong } from '../../core/strongsearch.js';
import { parseQuery, markHTML, topWords, bySplit, tagsOf, tagIs, preOf, OT_CODES, NT_CODES, keyLabel } from '../../core/strong.js';
import { cleanWord, foldWord } from '../../core/wordforms.js';
import { convertRef } from '../../core/mybible-ref.js';
import { BOOKS, bookOf } from '../../core/bible.js';
import { shortName } from './trname.js';
import { auxModules, articleSheet, lexArticle, sanitizeHTML } from './study.js';

const ROWS = 60; // строк за раз; «Показать ещё» добавляет столько же
const isBibleRec = (r) => !r.meta || !r.meta.type || r.meta.type === 'bible';
const bytesOf = async (r) => new Uint8Array(await r.blob.arrayBuffer());
const ms = (t0) => Math.round(performance.now() - t0);
const errText = (e) => (e && (e.reason || e.message)) || String(e);

/* ---------- модули с номерами Стронга ---------- */
// Старые записи не знают, размечен ли модуль (meta.strong): один раз открываем и смотрим; новые записывают признак сразу
const known = new Map(); // id → { strong, orig }
async function infoOf(ctx, r) {
  if (r.meta && r.meta.strong != null) return { strong: !!r.meta.strong, orig: !!r.meta.orig };
  if (!known.has(r.id)) {
    const t0 = performance.now();
    try { const m = await openModule(await bytesOf(r), (r.meta && r.meta.file) || r.name); known.set(r.id, { strong: !!m.strong, orig: !!m.orig }); m.close(); ctx.log('Стронг: признак разметки модуля «' + r.name + '» определён открытием, ' + ms(t0) + ' мс'); }
    catch (e) { known.set(r.id, { strong: false, orig: false }); ctx.log('Стронг: модуль «' + r.name + '» не открылся при проверке разметки (' + errText(e) + ')', 'w'); }
  }
  return known.get(r.id);
}
// → [{ id, title, orig, numbering, open, close }]; текущий перевод не открывается заново и не закрывается
export async function markedSources(ctx, P) {
  const out = [];
  for (const r of ctx.files.list('bible').filter(isBibleRec)) {
    const f = await infoOf(ctx, r);
    if (!f.strong) continue;
    const mine = P && P.id === r.id && P.strongHits;
    out.push({
      id: r.id, title: shortName(r), orig: f.orig, numbering: P && P.id === r.id ? P.numbering : '',
      open: mine ? async () => P : async () => openModule(await bytesOf(r), (r.meta && r.meta.file) || r.name),
      close: mine ? null : (m) => m.close(),
    });
  }
  // сначала переводы (текущий — первым), оригинал — после
  out.sort((a, b) => (a.orig - b.orig) || ((P && b.id === P.id) - (P && a.id === P.id)));
  return out;
}

/* ---------- модуль словоформ языка перевода ---------- */
const wf = { id: null, mod: null };
export async function wordformsFor(ctx, lang) {
  if (!lang) return null;
  const rec = ctx.files.list('bible').find((r) => r.meta && r.meta.type === 'wordforms' && (!r.meta.lang || String(r.meta.lang).toLowerCase() === lang));
  if (!rec) return null;
  if (wf.id !== rec.id) {
    closeForms();
    const t0 = performance.now();
    try { wf.mod = await openModule(await bytesOf(rec), (rec.meta && rec.meta.file) || rec.name); wf.id = rec.id; ctx.log('словоформы «' + rec.name + '» открыты, ' + ms(t0) + ' мс'); }
    catch (e) { ctx.log('словоформы «' + rec.name + '» не открылись (' + errText(e) + ')', 'w'); wf.id = null; wf.mod = null; return null; }
  }
  return wf.mod;
}
export function closeForms() { if (wf.mod) { try { wf.mod.close(); } catch { /* уже закрыт */ } } wf.id = null; wf.mod = null; }

/* ---------- словари слов (не Стронг) для языка ---------- */
export function dictsFor(a, lang) {
  const list = a.dict.filter((d) => !d.strong && !(d.info && String(d.info.is_word_forms).toLowerCase() === 'true'));
  const same = list.filter((d) => d.lang === lang);
  return same.length ? same : list.filter((d) => !d.lang);
}
const dictPref = (ctx) => ctx.store.get('wdict', {});
// Статья по слову: сначала стандартные формы, затем само слово
export function articleFor(d, std, word) {
  for (const s of [...std, word]) {
    if (!s) continue;
    try { const r = d.get(s) || d.find(s)[0]; if (r) return r; } catch { /* словарь не прочитался — дальше */ }
  }
  return null;
}

/* ---------- шторка «Слово» ---------- */
// w — { word, strongs: ['G976'…], v }
export async function wordSheet(ctx, P, nav, w, act) {
  const { t, ui } = ctx, esc = ui.esc, t0 = performance.now(), word = cleanWord(w.word), lang = P.lang || '';
  const how = 'слово «' + word + '», ' + (P.short || '?') + ' ' + (w.v || '') + ', язык ' + (lang || '?') + ', номеров ' + w.strongs.length;
  if (!word && !w.strongs.length) return;
  let a = null, forms = null;
  try { a = await auxModules(ctx); } catch (e) { ctx.log('слово: словари не открылись (' + how + '): ' + errText(e), 'w'); }
  try { forms = w.strongs.length ? null : await wordformsFor(ctx, lang); } catch (e) { ctx.log('слово: словоформы (' + how + '): ' + errText(e), 'w'); }
  let std = [];
  try { std = forms ? forms.standard(word) : []; } catch (e) { ctx.log('слово: словоформы не прочитаны (' + how + '): ' + errText(e), 'w'); }
  const dicts = a ? dictsFor(a, lang) : [];
  let di = Math.max(0, dicts.findIndex((d) => d.id === (dictPref(ctx)[lang] || '')));
  const art = (d) => { try { return articleFor(d, std, word); } catch { return null; } };
  const body = () => {
    const d = dicts[di], r = d && art(d);
    return (w.strongs.length ? '<div class="hdr">' + t('w.nums') + '</div><div class="bwchips">' + w.strongs.map((s) => '<button class="bwchip" data-ws="' + esc(s) + '" aria-label="' + esc(t('w.open', { n: s })) + '">' + esc(s) + '</button>').join('') + '</div>' : '') +
      (std.length && std.every((s) => foldWord(s) !== foldWord(word)) || std.length > 1 ? '<div class="hdr">' + t('w.form') + '</div><div class="bwform">' + std.map((s) => esc(s)).join(' · ') + '</div>' : '') +
      (dicts.length ? '<div class="hdr">' + t('w.dict') + '</div>' + (dicts.length > 1 ? '<div class="bwdicts">' + dicts.map((x, i) => '<button class="lchip pick' + (i === di ? ' on' : '') + '" data-wd="' + i + '" aria-pressed="' + (i === di) + '">' + esc(x.title) + '</button>').join('') + '</div>' : '') +
        (r ? '<div class="bart"><div class="barth">' + esc(d.title + ' · ' + r.topic) + '</div><div class="bartb">' + sanitizeHTML(r.definition) + '</div></div>' : '<p class="ftr">' + esc(t('w.noArt', { d: d.title, w: std[0] || word })) + '</p>')
        : (w.strongs.length ? '' : '<p class="ftr">' + esc(t('w.noDict', { lang: lang || '?' })) + '</p>')) +
      '<div class="group bwact">' + (w.strongs.length === 1 ? '<button class="cell act" data-wf="strong">' + esc(t('w.findStrong', { n: w.strongs[0] })) + '</button>' : '') +
      (word ? '<button class="cell act" data-wf="word">' + t('w.findWord') + '</button>' : '') + '<button class="cell act" data-wf="copy">' + t('copy') + '</button></div>';
  };
  const api = ui.sheet(() => ui.snav(word || w.strongs.join(' ')) + body(), (el) => {
    el.addEventListener('click', async (e) => {
      const c = e.target.closest('[data-ws]'), dd = e.target.closest('[data-wd]'), f = e.target.closest('[data-wf]');
      if (c) { strongCard(ctx, P, nav, c.dataset.ws, act); return; }
      if (dd) { di = +dd.dataset.wd; const d = dicts[di]; if (d) ctx.store.set('wdict', { ...dictPref(ctx), [lang]: d.id }); api.update(); return; }
      if (!f) return;
      if (f.dataset.wf === 'strong') { api.close(); strongSheet(ctx, P, nav, parseQuery(w.strongs[0]), act); }
      else if (f.dataset.wf === 'word') { api.close(); if (act && act.search) act.search(word); }
      else {
        const d = dicts[di], r = d && art(d), text = [word + (std.length ? ' — ' + std.join(', ') : '') + (w.strongs.length ? ' (' + w.strongs.join(', ') + ')' : ''), r ? String(r.definition).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600) : ''].filter(Boolean).join('\n');
        try { await navigator.clipboard.writeText(text); ctx.ui.toast(t('w.copied')); } catch (er) { ctx.log('слово: копирование не удалось (' + how + '): ' + errText(er), 'w'); ctx.ui.toast(t('st.copyFail')); }
      }
    });
  });
  // dicts без id у модуля из ctx.files: сопоставляем по порядку записей (id записи нужен, чтобы запомнить выбор)
  ctx.log('слово открыто (' + how + '), форм ' + std.length + ', словарей ' + dicts.length + ', ' + ms(t0) + ' мс');
  return api;
}

/* ---------- слова стиха (без жеста: кнопка в меню стиха) ---------- */
// Все слова стиха с номерами Стронга — списком кнопок: доступно без двойного касания (скринридер, жест выключен)
export function verseWords(ctx, P, nav, code, raw, act) {
  const { t, ui } = ctx, esc = ui.esc, seen = new Set(), list = [];
  tagsOf(raw, preOf(code, P.prefix || '')).forEach((x) => { const k = x.pre + x.n + '|' + x.word; if (!seen.has(k)) { seen.add(k); list.push(x); } });
  const api = ui.sheet(() => ui.snav(t('w.verseWords')) + '<div class="group">' + list.map((x, i) => '<button class="cell act" data-vw="' + i + '"><span class="grow">' + esc(x.word || '—') + '</span><b class="bwnum">' + esc(keyLabel(x.pre || '', x.n)) + '</b></button>').join('') + '</div>', (el) => {
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-vw]'); if (!b) return; const x = list[+b.dataset.vw]; strongCard(ctx, P, nav, parseQuery(keyLabel(x.pre || '', x.n)), act); });
  });
  return api;
}

/* ---------- список вхождений номера ---------- */
const bookName = (P, code) => (P.abbr ? P.abbr(code) : (bookOf(code) || {}).abbr || code);
export function hitLabel(P, r, q) { return bookName(P, r.code) + ' ' + r.ch + ':' + r.v; }

// Шторка «номер по всей Библии»: источник (модуль) переключается; строки по книгам, «Показать ещё»; фильтр по слову-переводу.
// q — parseQuery; act — { search(text) }
export async function strongSheet(ctx, P, nav, q, act) {
  if (!q) return;
  const { t, ui } = ctx, esc = ui.esc, label = keyLabel(q.pre, q.n);
  const S = { srcs: null, si: 0, tally: null, busy: true, shown: ROWS, word: '', done: 0, total: 0, fail: [], ms: 0, cancelled: false };
  let ac = null, api = null, last = 0, closed = false;
  const stop = () => { if (ac) ac.abort(); };
  const tallyWords = () => (S.srcs && S.srcs[S.si] && S.srcs[S.si].orig ? S.tally.lemmas : S.tally.words);
  const rowsView = () => {
    const rs = S.tally.rows;
    return S.word ? rs.filter((r) => tagsOf(r.raw, r.bookPre).some((x) => tagIs(x, q, r.bookPre) && (S.srcs[S.si].orig ? x.word : x.word.toLowerCase()) === S.word)) : rs;
  };
  const html = () => {
    if (!S.srcs) return ui.snav(label) + '<div class="bload">' + ui.loader('book', label) + '</div>';
    if (!S.srcs.length) return ui.snav(label) + '<p class="ftr">' + esc(t('sc.noMarked')) + '</p>';
    const src = S.srcs[S.si], tl = S.tally;
    const segs = S.srcs.length > 1 ? ui.seg('ssrc', S.srcs.map((s, i) => [i, esc(s.title)]), S.si, t('sc.src')) : '';
    let out = ui.snav(label) + segs;
    out += '<div class="bsst l2" aria-live="polite">' + (S.busy ? esc(t('sc.scan', { n: S.done, all: S.total })) : esc(tl && tl.verses ? t('sl.found', { v: tl.verses, n: tl.tags }) : t('sl.none', { k: label, src: src.title }))) +
      (S.busy ? ' <button class="link b" data-stop>' + t('sc.stop') + '</button>' : '') + '</div>';
    if (S.fail.length) out += '<p class="ftr">' + esc(t('sc.fail', { name: src.title })) + '</p>';
    if (tl && tl.tags) {
      const top = topWords(tallyWords(), 10);
      if (top.length) out += '<div class="hdr">' + t('sl.how') + '</div><div class="bwdicts">' + top.map((x) => '<button class="lchip pick' + (S.word === x.w ? ' on' : '') + '" data-sw="' + esc(x.w) + '" aria-pressed="' + (S.word === x.w) + '">' + esc(x.w) + ' · ' + x.n + '</button>').join('') + '</div>';
      const rows = rowsView(), part = rows.slice(0, S.shown);
      let cur = '', h = '';
      part.forEach((r, i) => {
        if (r.code !== cur) { cur = r.code; const b = tl.byBook.get(cur); h += '<div class="hdr bgh">' + esc((bookOf(cur) || {}).name || cur) + (b ? ' · ' + b.verses : '') + '</div>'; }
        h += '<button class="cell bshit" data-hit="' + i + '"><span class="grow"><b>' + esc(bookName(P, r.code) + ' ' + r.ch + ':' + r.v) + '</b> ' + markHTML(r.raw, q, r.bookPre, esc) + '</span></button>';
      });
      out += '<div class="group">' + h + '</div>';
      if (rows.length > S.shown) out += '<button class="btn" data-more style="width:100%;margin-top:10px">' + esc(t('sl.more', { n: Math.min(ROWS, rows.length - S.shown) })) + '</button>';
      else if (tl.truncated && !S.busy && !S.word) out += '<p class="ftr">' + esc(t('sl.cut', { n: tl.rows.length, all: tl.verses })) + '</p>';
    }
    return out;
  };
  const redraw = (force) => { if (closed || !api) return; const n = performance.now(); if (force || n - last > 250) { last = n; api.update(); } };
  async function run() {
    stop();
    const mine = ac = new AbortController(), src = S.srcs[S.si], t0 = performance.now();
    S.busy = true; S.tally = null; S.done = 0; S.total = 0; S.fail = []; S.word = ''; S.shown = ROWS;
    redraw(true);
    const how = 'способ: ' + (act && act.how || 'список') + ', ' + label + ', модуль ' + src.title + (S.srcs.length > 1 ? ' (из ' + S.srcs.length + ')' : '');
    try {
      const r = await scanStrong([src], { pre: q.pre, n: q.n }, {
        signal: mine.signal,
        onProgress: (p) => { S.done = p.done; S.total = p.total; S.tally = p.tally; redraw(false); },
        log: (s, step, dt, e) => ctx.log('Стронг: ' + step + ' не прочитан (' + how + '): ' + errText(e) + ', ' + dt + ' мс', 'w'),
      });
      if (mine !== ac) return;
      S.tally = r.tally; S.fail = r.failed; S.ms = r.ms; S.cancelled = r.cancelled;
      ctx.log('Стронг: ' + (r.cancelled ? 'остановлен' : 'готово') + ' (' + how + '): стихов ' + r.tally.verses + ', вхождений ' + r.tally.tags + ', книг с ошибкой ' + r.failed.length + ', ' + r.ms + ' мс', r.failed.length ? 'w' : 'i');
    } catch (e) { ctx.log('Стронг: обход оборвался (' + how + '): ' + errText(e) + ', ' + ms(t0) + ' мс', 'e'); S.fail = [{ error: e }]; if (!S.tally) S.tally = { rows: [], verses: 0, tags: 0, byBook: new Map(), words: new Map(), lemmas: new Map(), truncated: false }; }
    S.busy = false;
    redraw(true);
  }
  api = ui.sheet(() => html(), (el) => {
    el.addEventListener('click', (e) => {
      const sg = e.target.closest('[data-seg="ssrc"] [data-v]'), sw = e.target.closest('[data-sw]'), more = e.target.closest('[data-more]'), hit = e.target.closest('[data-hit]'), st = e.target.closest('[data-stop]');
      if (sg) { S.si = +sg.dataset.v; run(); return; }
      if (sw) { S.word = S.word === sw.dataset.sw ? '' : sw.dataset.sw; S.shown = ROWS; api.update(); return; }
      if (more) { S.shown += ROWS; api.update(); return; }
      if (st) { stop(); return; }
      if (hit) {
        const r = rowsView()[+hit.dataset.hit];
        if (!r) return;
        const src = S.srcs[S.si];
        api.close();
        goTo(ctx, P, nav, r, src);
      }
    });
  }, { onClose: () => { closed = true; stop(); } });
  try { S.srcs = await markedSources(ctx, P); } catch (e) { ctx.log('Стронг: список модулей не собран (' + errText(e) + ')', 'e'); S.srcs = []; }
  if (closed) return;
  if (!S.srcs.length) { ctx.log('Стронг: ' + label + ' — нет модулей с номерами Стронга', 'w'); api.update(); return; }
  await run();
}

// Стих из результата — в чтение (в нумерации текущего перевода, если справочник нумерации подключён)
async function goTo(ctx, P, nav, r, src) {
  let { ch, v } = r;
  try {
    const a = await auxModules(ctx), ref = a.ref && a.ref.find((x) => x.hasNumbering);
    if (ref && src.numbering && P.numbering && src.numbering !== P.numbering) {
      const c = convertRef(ref.numberingTable(), src.numbering, P.numbering, r.code, ch, v);
      if (c) { ch = c.ch; v = c.v; }
    }
  } catch (e) { ctx.log('Стронг: нумерация стихов не сопоставлена (' + errText(e) + ')', 'w'); }
  nav(r.code, ch, v);
}

/* ---------- карточка номера Стронга ---------- */
// tag — «G976» / «H7225» (из data-s) или запрос
export async function strongCard(ctx, P, nav, tag, act) {
  const q = typeof tag === 'string' ? parseQuery(tag) : tag;
  if (!q) return;
  const { t, ui } = ctx, esc = ui.esc, label = keyLabel(q.pre, q.n), t0 = performance.now();
  const S = { srcs: null, si: 0, orig: null, tr: null, busy: true, done: 0, total: 0, arts: [], err: false };
  let closed = false, ac = null, last = 0, api = null;
  const bars = (tl) => {
    const max = Math.max(1, ...BOOKS.map((b) => (tl.byBook.get(b.code) || { tags: 0 }).tags));
    const top = BOOKS.map((b) => ({ b, n: (tl.byBook.get(b.code) || { tags: 0 }).tags })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 5);
    return '<div class="bbars" role="img" aria-label="' + esc(t('sc.books')) + '">' + BOOKS.map((b) => { const n = (tl.byBook.get(b.code) || { tags: 0 }).tags; return '<i class="' + (b.nt ? 'nt' : 'ot') + '" style="height:' + (n ? Math.max(6, Math.round(n / max * 100)) : 0) + '%" title="' + esc(b.name + ' · ' + n) + '"></i>'; }).join('') + '</div>' +
      '<div class="bbarl l2">' + top.map((x) => esc(bookName(P, x.b.code) + ' ' + x.n)).join(' · ') + '</div>';
  };
  const html = () => {
    const base = S.orig && S.orig.tally.tags ? S.orig : S.tr && S.tr.tally.tags ? S.tr : null, tl = base && base.tally;
    const sp = tl ? bySplit(tl) : null;
    const lemma = S.orig ? topWords(S.orig.tally.lemmas, 3) : [];
    const art = S.arts.map((x) => '<div class="bart"><div class="barth">' + esc(x.title) + '</div><div class="bartb">' + x.html + '</div></div>').join('');
    let out = ui.snav(label);
    if (lemma.length) out += '<div class="blex" lang="' + (q.pre === 'G' || (!q.pre && lemma[0].w && /[α-ω]/i.test(lemma[0].w)) ? 'el' : 'he') + '">' + esc(lemma[0].w) + '</div>' + (lemma.length > 1 ? '<div class="btr2">' + lemma.slice(1).map((x) => esc(x.w)).join(' · ') + '</div>' : '');
    if (S.srcs && !S.srcs.length) out += '<p class="ftr">' + esc(t('sc.noMarked')) + '</p>';
    if (S.srcs && S.srcs.length) {
      out += '<div class="bstats">' + [['sc.ot', sp ? sp.ot : '…'], ['sc.nt', sp ? sp.nt : '…'], ['sc.all', tl ? tl.tags : '…']].map(([k, v]) => '<div><b>' + v + '</b><span class="l2">' + esc(t(k)) + '</span></div>').join('') + '</div>';
      out += '<div class="bsst l2" aria-live="polite">' + (S.busy ? esc(t('sc.scan', { n: S.done, all: S.total })) : tl ? esc(t('sl.found', { v: tl.verses, n: tl.tags })) : esc(t('sl.none', { k: label, src: '' }))) + (S.busy ? ' <button class="link b" data-stop>' + t('sc.stop') + '</button>' : '') + '</div>';
      const trs = S.srcs.filter((s) => !s.orig);
      if (trs.length > 1) out += ui.seg('csrc', trs.map((s) => [s.id, esc(s.title)]), S.tr ? S.tr.src.id : '', t('sc.src'));
      if (S.tr && S.tr.tally.tags) out += '<div class="hdr">' + t('sc.how') + ' · ' + esc(S.tr.src.title) + '</div>' + hows(S.tr.tally);
      if (tl) out += '<div class="hdr">' + t('sc.books') + '</div>' + bars(tl);
      if (tl && tl.tags) out += '<button class="btn fill" data-where style="width:100%;margin-top:12px">' + t('sc.where') + '</button>';
    }
    return out + art;
  };
  const hows = (tl) => {
    const top = topWords(tl.words, 10), max = top[0] ? top[0].n : 1;
    return '<div class="bhow">' + top.map((x) => '<div class="bhr"><span>' + esc(x.w) + '</span><i style="width:' + Math.max(4, Math.round(x.n / max * 100)) + '%"></i><b>' + x.n + '</b></div>').join('') + '</div>';
  };
  const redraw = (force) => { if (closed || !api) return; const n = performance.now(); if (force || n - last > 300) { last = n; api.update(); } };
  const scanOne = async (src, into) => {
    const r = await scanStrong([src], { pre: q.pre, n: q.n }, { signal: ac.signal, onProgress: (p) => { S.done = p.done; S.total = p.total; into.tally = p.tally; redraw(false); },
      log: (s, step, dt, e) => ctx.log('Стронг: карточка ' + label + ', ' + src.title + ', ' + step + ': ' + errText(e) + ', ' + dt + ' мс', 'w') });
    into.tally = r.tally; into.src = src;
    return r;
  };
  async function run() {
    if (ac) ac.abort();
    ac = new AbortController();
    S.busy = true; S.done = 0; S.total = 0;
    const o = S.srcs.find((s) => s.orig), tr = S.srcs.find((s) => !s.orig && s.id === S.pickTr) || S.srcs.find((s) => !s.orig);
    S.orig = null; S.tr = null;
    redraw(true);
    const how = 'способ: ' + (act && act.how || 'касание') + ', ' + label + ', модули: ' + [o, tr].filter(Boolean).map((s) => s.title).join(' + ');
    try {
      if (o) { S.orig = { tally: null, src: o }; await scanOne(o, S.orig); redraw(true); }
      if (tr && !ac.signal.aborted) { S.tr = { tally: null, src: tr }; await scanOne(tr, S.tr); }
      ctx.log('Стронг: карточка готова (' + how + '): ' + (S.orig && S.orig.tally ? 'оригинал ' + S.orig.tally.tags : '') + (S.tr && S.tr.tally ? ' перевод ' + S.tr.tally.tags : '') + ', ' + ms(t0) + ' мс');
    } catch (e) { ctx.log('Стронг: карточка оборвалась (' + how + '): ' + errText(e) + ', ' + ms(t0) + ' мс', 'e'); S.err = true; }
    S.busy = false;
    redraw(true);
  }
  api = ui.sheet(() => html(), (el) => {
    el.addEventListener('click', (e) => {
      const sg = e.target.closest('[data-seg="csrc"] [data-v]'), wh = e.target.closest('[data-where]'), st = e.target.closest('[data-stop]'), ln = e.target.closest('a.blink');
      if (sg) { S.pickTr = sg.dataset.v; run(); return; }
      if (st) { if (ac) ac.abort(); return; }
      if (wh) { strongSheet(ctx, P, nav, q, { ...act, how: 'карточка' }); return; }
      if (ln) { e.preventDefault(); const h = ln.dataset.href || ''; if (h.startsWith('S:')) strongCard(ctx, P, nav, h.slice(2), act); else if (act && act.follow) { api.close(); act.follow(h); } }
    });
  }, { onClose: () => { closed = true; if (ac) ac.abort(); } });
  // статьи лексиконов Стронга (если установлены) — сразу
  try {
    const a = await auxModules(ctx), topics = (q.pre ? [q.pre + q.n] : ['G' + q.n, 'H' + q.n]);
    topics.forEach((tp) => a.dict.filter((d) => d.strong).forEach((d) => { const r = d.get(tp); if (r) S.arts.push(lexArticle(ctx, d, r, tp)); }));
    S.arts = S.arts.map((x) => ({ title: x.head, html: x.html }));
  } catch (e) { ctx.log('Стронг: статья ' + label + ' не прочитана (' + errText(e) + ')', 'w'); }
  try { S.srcs = await markedSources(ctx, P); } catch (e) { ctx.log('Стронг: список модулей не собран (' + errText(e) + ')', 'e'); S.srcs = []; }
  if (closed) return;
  if (!S.srcs.length) { S.busy = false; ctx.log('Стронг: карточка ' + label + ' — нет модулей с номерами Стронга', 'w'); api.update(); return; }
  await run();
}

export { OT_CODES, NT_CODES, preOf };
