// «Блокнот → Песня» (макет 13.12.2026, экран «Добавить песню в заметку»): шторка с двумя вкладками.
// «Из библиотеки» — поиск и подсказки (Часто, В сет-листе, Недавние), у каждой песни её тональность; выбрана песня —
// снизу панель тональности: 12 нот, мажор/минор, точка — оригинал, подсказка сдвига («+2 пт»). Поиск пуст —
// кнопка «Добавить «…» вручную». «Вручную» — название, исполнитель, темп, текст или аккорды и та же панель;
// песня сохраняется в библиотеку (ctx.addSong) и вставляется. Логика без DOM — src/music/addsong.js.
// Шторка не перерисовывается целиком: поле поиска и поля формы не теряют фокус и набранное.
import { keyStr, keyOf, shiftText, searchSongs, nearestSet, suggestions, manualSong } from '../../music/addsong.js';

// d: { ctx, T, esc, log, I, via, onPick(song {id,title}, key), onClose }
export function songAddSheet(d) {
  const { ctx, T, esc, log, I } = d;
  const t0 = Date.now();
  let songs = [];
  try { songs = ctx.songs() || []; } catch (e) { log('песня в заметку: песни не прочитаны (' + (e && e.message || e) + ')', 'w'); }
  let stats = {};
  try { stats = ctx.songStats ? ctx.songStats() || {} : {}; } catch (e) { log('песня в заметку: статистика занятий не прочитана — «Часто» и «Недавние» пустые (' + (e && e.message || e) + ')', 'w'); }
  let set = null, setIds = [];
  try {
    const sl = ctx.setlists ? nearestSet(ctx.setlists.list()) : null;
    const full = sl && ctx.setlists.get(sl.id);
    if (full) { set = { id: full.id, title: full.title || '' }; setIds = (full.items || []).map((x) => x.songId); }
  } catch (e) { log('песня в заметку: ближайший сет-лист не прочитан (' + (e && e.message || e) + ')', 'w'); }
  const sug = suggestions(songs, stats, setIds);
  log('песня в заметку: шторка открыта (' + d.via + '), песен ' + songs.length + ', часто ' + sug.often.length + ', в сет-листе ' + sug.set.length + ', недавние ' + sug.recent.length);

  let mode = 'lib', q = '', picked = null, key = null, minor0 = false, done = false;
  const form = { title: '', artist: '', bpm: '', notes: '' };
  const orig = () => (mode === 'lib' && picked ? keyOf(picked.key) : null);

  const row = (s) => '<div class="nbc nbasrow' + (picked && picked.id === s.id ? ' on' : '') + '" role="button" tabindex="0" data-as-song="' + esc(s.id) + '" aria-pressed="' + !!(picked && picked.id === s.id) + '">' + I.song +
    '<div class="nbct"><b>' + esc(s.title) + '</b>' + (s.artist ? '<span>' + esc(s.artist) + '</span>' : '') + '</div>' +
    (s.key ? '<i class="nbaskb" aria-label="' + esc(T('as.origKey', { k: s.key })) + '">' + esc(s.key) + '</i>' : '') + '</div>';
  const group = (title, list, sub = '') => (list.length ? '<div class="nbash">' + esc(title) + (sub ? ' <span>' + esc(sub) + '</span>' : '') + '</div>' + list.map(row).join('') : '');
  const manualBtn = (name) => '<button type="button" class="nbadd nbasman" data-as-manual>' + I.plus + '<span>' + esc(name ? T('as.addManual', { name: name.slice(0, 60) }) : T('as.manual')) + '</span></button>';
  const listHTML = () => {
    if (q.trim()) {
      const hit = searchSongs(songs, q);
      return hit.length ? hit.map(row).join('') + manualBtn(q.trim()) : '<div class="nbnone">' + esc(T('as.none')) + '</div>' + manualBtn(q.trim());
    }
    if (!songs.length) return '<div class="nbnone">' + esc(T('pick.noSongs')) + '</div>' + manualBtn('');
    const h = group(T('as.often'), sug.often) + group(T('as.inSet'), sug.set, set && set.title) + group(T('as.recent'), sug.recent);
    return h || group(T('as.all'), songs.slice().sort((a, b) => String(a.title).localeCompare(String(b.title))).slice(0, 60));
  };
  const keyHTML = () => {
    if (mode === 'lib' && !picked) return '';
    const o = orig(), minor = key ? key.minor : o ? o.minor : minor0;
    const sh = key ? shiftText(o, key) : '';
    const hint = !key ? T('as.noKey') : sh === 'orig' ? T('as.orig') : sh ? T('as.shift', { n: sh }) : '';
    const keys = Array.from({ length: 12 }, (_, pc) => {
      const lab = keyStr(pc, minor), on = !!key && key.pc === pc, isO = !!o && o.pc === pc;
      return '<button type="button" class="slk' + (on ? ' on' : '') + '" data-as-k="' + pc + '" aria-pressed="' + on + '"' + (isO ? ' aria-describedby="nbasorig"' : '') + '>' + esc(lab) + (isO ? '<i title="' + esc(T('as.origKey', { k: keyStr(o.pc, o.minor) })) + '"></i>' : '') + '</button>';
    }).join('');
    return '<div class="nbaskh"><span>' + esc(T('as.key')) + '</span><b class="nbashint" aria-live="polite">' + esc(hint) + '</b></div>' +
      (o ? '<span id="nbasorig" class="nbassr">' + esc(T('as.origKey', { k: keyStr(o.pc, o.minor) })) + '</span>' : '') +
      '<div class="slkeys" role="group" aria-label="' + esc(T('as.key')) + '">' + keys + '</div>' +
      ctx.ui.seg('askmode', [['maj', esc(T('as.major'))], ['min', esc(T('as.minor'))]], minor ? 'min' : 'maj', T('as.mode'));
  };
  const formHTML = () => '<div class="nbasform">' +
    '<input data-as-f="title" value="' + esc(form.title) + '" placeholder="' + esc(T('as.fTitle')) + '" aria-label="' + esc(T('as.fTitle')) + '" maxlength="200" autocomplete="off">' +
    '<input data-as-f="artist" value="' + esc(form.artist) + '" placeholder="' + esc(T('as.fArtist')) + '" aria-label="' + esc(T('as.fArtist')) + '" maxlength="200" autocomplete="off">' +
    '<input data-as-f="bpm" value="' + esc(form.bpm) + '" placeholder="' + esc(T('as.fBpm')) + '" aria-label="' + esc(T('as.fBpm')) + '" inputmode="numeric" type="number" min="20" max="300" autocomplete="off">' +
    '<textarea data-as-f="notes" rows="4" placeholder="' + esc(T('as.fText')) + '" aria-label="' + esc(T('as.fText')) + '">' + esc(form.notes) + '</textarea></div>';
  const bodyHTML = () => (mode === 'lib'
    ? '<input type="search" data-as-q value="' + esc(q) + '" placeholder="' + esc(T('as.search')) + '" aria-label="' + esc(T('as.search')) + '" enterkeyhint="go" autocomplete="off"><div class="nbl nbaslist" data-as-list>' + listHTML() + '</div>'
    : formHTML());
  const goHTML = () => (mode === 'lib'
    ? '<button type="button" class="nbbtn" data-as-go' + (picked ? '' : ' disabled') + '>' + esc(T('as.insert')) + '</button>'
    : '<button type="button" class="nbbtn" data-as-go>' + esc(T('as.addInsert')) + '</button>');

  ctx.ui.sheet(() => ctx.ui.snav(T('as.title')) + '<div class="nbpick nbas">' +
    ctx.ui.seg('asmode', [['lib', esc(T('as.lib'))], ['man', esc(T('as.manual'))]], mode, T('as.from')) +
    '<div class="nbasbody" data-as-body>' + bodyHTML() + '</div><div class="nbaskey" data-as-key>' + keyHTML() + '</div><div data-as-gobox>' + goHTML() + '</div></div>', (el, sh) => {
    const $ = (s) => el.querySelector(s);
    const paintSeg = (name, v) => el.querySelectorAll('[data-seg="' + name + '"] [data-v]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === v)));
    const paintList = () => { const l = $('[data-as-list]'); if (l) l.innerHTML = listHTML(); };
    const paintKey = () => { $('[data-as-key]').innerHTML = keyHTML(); };
    const paintGo = () => { $('[data-as-gobox]').innerHTML = goHTML(); };
    const paintBody = () => { $('[data-as-body]').innerHTML = bodyHTML(); paintKey(); paintGo(); paintSeg('asmode', mode); };
    const setMode = (m, focus = null) => {
      if (m === mode) return;
      mode = m; key = mode === 'lib' && picked ? keyOf(picked.key) : null;
      paintBody();
      const f = focus && $(focus);
      if (f) setTimeout(() => { f.focus(); try { f.setSelectionRange(f.value.length, f.value.length); } catch { /* поле без каретки */ } }, 30);
    };
    const pick = (id) => {
      const s = songs.find((x) => x.id === id);
      if (!s) return;
      picked = s; key = keyOf(s.key);
      paintList(); paintKey(); paintGo();
      const k = $('[data-as-key]');
      if (k && k.scrollIntoView) k.scrollIntoView({ block: 'nearest' });
    };
    const finish = (s, how) => {
      const k = key ? keyStr(key.pc, key.minor) : '', o = mode === 'lib' && picked ? picked.key || '' : '';
      done = true; sh.close();
      log('песня в заметку: вставлена (' + how + '), тональность ' + (k || 'нет') + (o ? ', оригинал ' + o + ', сдвиг ' + (shiftText(keyOf(o), key) || 'нет') : '') + ', за ' + (Date.now() - t0) + ' мс');
      d.onPick(s, k);
    };
    const go = () => {
      if (mode === 'lib') { if (picked) finish(picked, 'из библиотеки'); return; }
      const r = manualSong({ ...form, key: key ? keyStr(key.pc, key.minor) : null });
      if (!r.ok) { ctx.ui.toast(T('as.needTitle')); log('песня в заметку: вручную без названия — не сохранена, человек увидел «' + T('as.needTitle') + '»', 'w'); const f = $('[data-as-f="title"]'); if (f) f.focus(); return; }
      let id = null, why = 'addSong → пусто';
      try { id = ctx.addSong(r.song); } catch (e) { why = String(e && (e.name || e.message) || e); }
      if (!id) { log('песня в заметку: песня вручную не сохранена (' + why + '), человек увидел «' + T('as.fail') + '»', 'e'); ctx.ui.toast(T('as.fail')); return; }
      log('песня в заметку: песня добавлена в библиотеку вручную (темп ' + (r.song.bpm || 'нет') + ', текст ' + (r.song.notes.trim() ? 'есть' : 'нет') + ')');
      finish({ id, title: r.song.title }, 'вручную');
    };
    el.addEventListener('input', (e) => {
      if (e.target.matches('[data-as-q]')) { q = e.target.value; paintList(); return; }
      const f = e.target.dataset && e.target.dataset.asF;
      if (f) form[f] = e.target.value;
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing && e.target.matches('[data-as-q]')) {
        e.preventDefault();
        const f = el.querySelector('[data-as-song]');
        if (f) pick(f.dataset.asSong); else if (q.trim()) { form.title = q.trim(); setMode('man', '[data-as-f="title"]'); }
        return;
      }
      if (e.key === 'Enter' && e.target.matches('[data-as-song]')) { e.preventDefault(); pick(e.target.dataset.asSong); }
    });
    el.addEventListener('click', (e) => {
      const g = (s) => e.target.closest(s);
      let b;
      if ((b = g('[data-seg="asmode"] [data-v]'))) { setMode(b.dataset.v, b.dataset.v === 'man' ? '[data-as-f="title"]' : '[data-as-q]'); return; }
      if (g('[data-as-manual]')) { if (q.trim()) form.title = q.trim(); setMode('man', form.title ? '[data-as-f="artist"]' : '[data-as-f="title"]'); return; }
      if ((b = g('[data-as-song]'))) { pick(b.dataset.asSong); return; }
      if ((b = g('[data-as-k]'))) {
        const pc = +b.dataset.asK, o = orig(), minor = key ? key.minor : o ? o.minor : minor0;
        key = key && key.pc === pc ? null : { pc, minor }; // повторное касание снимает тональность
        paintKey(); return;
      }
      if ((b = g('[data-seg="askmode"] [data-v]'))) { const m = b.dataset.v === 'min'; minor0 = m; if (key) key = { pc: key.pc, minor: m }; else if (orig()) key = { pc: orig().pc, minor: m }; paintKey(); return; }
      if (g('[data-as-go]')) go();
    });
    setTimeout(() => { const f = $('[data-as-q]'); if (f) f.focus(); }, 60);
  }, { onClose: () => { if (!done) log('песня в заметку: закрыто без вставки'); if (d.onClose) d.onClose(); } });
}
