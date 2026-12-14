// Шторки «Вид списка» (макет «Библиотека песен»): как группировать, что показывать в строке, теги; ниже — «Ещё» (сортировка и фильтр,
// отправка, импорт). Открывается по нажатию, поэтому в стартовый бандл не входит (shell.js грузит её по требованию).
import { t } from '../../i18n/index.js';
import { esc, seg, sw, sheet, snav, icons } from '../../ui/index.js';
import { ensureLib, countInTag } from '../library.js';
import { songsView, setSongsView } from '../songgroups.js';
import { libManager, songFilterSheet } from './songs.js';

export function songViewSheet(app, view, rerender, acts = {}) {
  const st = app.store.state.settings;
  const body = () => {
    const sv = songsView(st), L = ensureLib(app.store.state, t), songs = app.store.activeSongs();
    const row = (k, on) => '<label class="cell"><span class="grow">' + esc(t('sv.' + k)) + '</span>' + sw(k, on, t('sv.' + k)) + '</label>';
    return snav(t('sv.title'), { right: '<button class="link b r" data-sv="close">' + t('ui.done') + '</button>' }) +
      '<div class="hdr">' + t('sv.group') + '</div><div class="cellcol">' + seg('mode', [['az', t('sv.az')], ['tags', t('sv.tags')]], sv.mode, t('sv.group')) + '</div>' +
      '<p class="ftr">' + t(sv.mode === 'tags' ? 'sv.hintTags' : 'sv.hintAz') + '</p>' +
      '<div class="hdr">' + t('sv.show') + '</div><div class="group">' + row('bars', sv.bars) + row('key', sv.key) + (st.toolsOnly ? '' : row('min', sv.min)) + '</div>' +
      '<div class="hdr">' + t('sv.tagsHdr') + '</div><div class="cellcol"><div class="svtags">' +
      L.tags.map((x) => '<span class="svtag"><i class="cdot" style="background:' + x.color + '"></i>' + esc(x.name) + '<b class="num">' + countInTag(songs, L, x.id) + '</b></span>').join('') +
      '<button type="button" class="svtag edit" data-sv="tags">' + t('sv.editTags') + '</button></div></div>' +
      '<div class="group" style="margin-top:14px"><button class="cell act" data-sv="filter">' + t('songs.sortFilter') + '</button><button class="cell act" data-sv="share">' + t('share.team') + '</button>' +
      (st.church ? '<button class="cell act" data-sv="import">' + t('songs.import') + '</button>' : '') + '</div>';
  };
  sheet(body, (el, sh) => {
    el.addEventListener('click', (e) => {
      const m = e.target.closest('[data-seg="mode"] [data-v]');
      if (m) { setSongsView(app.store, { mode: m.dataset.v }); view.sort = 'title'; sh.update(); rerender(); return; }
      const b = e.target.closest('[data-sv]'); if (!b) return;
      const a = b.dataset.sv;
      if (a === 'close') sh.close();
      else if (a === 'tags') libManager(app, () => { sh.update(); rerender(); });
      else if (a === 'filter') { sh.close(); songFilterSheet(app, view, rerender); }
      else if (a === 'share') { sh.close(); if (acts.share) acts.share(); }
      else if (a === 'import') { sh.close(); if (acts.import) acts.import(); }
    });
    el.addEventListener('change', (e) => {
      const k = e.target.dataset && e.target.dataset.sw; if (!k || !['bars', 'key', 'min'].includes(k)) return;
      setSongsView(app.store, { [k]: e.target.checked }); rerender();
    });
  });
}

// Выбранным песням — теги: касание добавляет тег всем выбранным, а если он уже у всех — снимает; «Снять все теги»
export function selCatSheet(app, ids, done) {
  const L = ensureLib(app.store.state, t), pick = () => ids.map((id) => app.store.songById(id)).filter(Boolean);
  const body = () => {
    const ss = pick();
    return snav(t('songs.selTag'), { right: '<button class="link b r" data-tgdone>' + t('ui.done') + '</button>' }) + '<div class="group">' +
      L.tags.map((c) => { const n = ss.filter((x) => (x.tags || []).includes(c.id)).length, all = ss.length > 0 && n === ss.length;
        return '<button class="cell" data-tg="' + esc(c.id) + '" role="checkbox" aria-checked="' + all + '"><i class="cdot" style="background:' + c.color + '"></i><span class="grow">' + esc(c.name) + '</span>' + (all ? icons.check : n ? '<span class="l2 num">' + n + '</span>' : '') + '</button>'; }).join('') +
      '<button class="cell act" data-tg="">' + t('songs.selNoTags') + '</button></div>';
  };
  sheet(body, (el, sh) => el.addEventListener('click', (e) => {
    if (e.target.closest('[data-tgdone]')) { sh.close(); if (done) done(); return; }
    const b = e.target.closest('[data-tg]'); if (!b) return;
    const id = b.dataset.tg, ss = pick(), now = Date.now();
    if (!id) ss.forEach((x) => { x.tags = []; x.updatedAt = now; });
    else {
      const all = ss.every((x) => (x.tags || []).includes(id));
      ss.forEach((x) => { const set = (x.tags || []).filter((q) => q !== id); x.tags = all ? set : [...set, id]; x.updatedAt = now; });
    }
    app.store.save(); sh.update();
  }));
}
