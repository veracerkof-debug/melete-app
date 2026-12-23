// «Табы гитары»: шторка из меню записи — снять табы (core/jobs.js: tabs), открыть их в «Нотах», лента поверх видео.
import { tabsOf } from '../../core/jobs.js';
import { isVideo } from './marks.js';

// o: { progress(job, sel), onError(e), onChange() } — общие с остальными шторками медиатеки
export function tabsSheet(ctx, x, o) {
  const { t, ui } = ctx, jobs = ctx.jobs, st = () => ctx.store.all(), vid = isVideo(x);
  const job = () => (jobs.current && jobs.current.id === x.id && jobs.current.kind === 'tabs' ? jobs.current : null);
  const sw = (k, on, label) => '<button class="cell act" data-tb="' + k + '" aria-pressed="' + on + '"><span class="grow">' + ui.esc(label) + '</span><span class="val">' + (on ? '✓' : '') + '</span></button>';
  const body = () => {
    const j = job(), tab = tabsOf(ctx.files, x.id);
    let h = ui.snav(t('tb.title')) + '<div class="group">';
    if (j) h += o.progress(j, 'data-tb="cancel"');
    else {
      if (tab) h += '<button class="cell act b" data-tb="open">' + ui.esc(t('tb.open')) + '</button>' + (vid ? sw('lane', st().tabLane !== false, t('tb.lane')) : '');
      if (vid) h += sw('look', st().tabLook !== false, t('tb.look'));
      h += '<button class="cell act center' + (tab ? '' : ' b') + '" data-tb="go">' + ui.esc(t(tab ? 'tb.redo' : 'tb.go')) + '</button>' + (jobs.busy() ? '<div class="cellcol"><span class="l2">' + ui.esc(t('job.busy')) + '</span></div>' : '');
    }
    return h + '</div><p class="ftr">' + ui.esc(t(vid ? 'tb.hintVid' : 'tb.hint')) + '</p>';
  };
  let un = null, tick = 0;
  ui.sheet(body, (el, sh) => {
    un = jobs.subscribe(() => { if (el.isConnected) sh.update(); });
    tick = setInterval(() => { if (job() && el.isConnected) sh.update(); }, 1000);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tb]');
      if (!b) return;
      const k = b.dataset.tb;
      if (k === 'cancel') jobs.cancel();
      else if (k === 'look') { st().tabLook = st().tabLook === false; ctx.store.save(); sh.update(); }
      else if (k === 'lane') { st().tabLane = st().tabLane === false; ctx.store.save(); sh.update(); o.onChange(); }
      else if (k === 'open') { const r = tabsOf(ctx.files, x.id); if (r) { sh.close(); ctx.openIn('notes', { lastTab: r.id, sec: 'tabs' }); } }
      else if (k === 'go') {
        jobs.tabs(x, { look: vid && st().tabLook !== false }).then((r) => {
          ui.toast(!r.notes ? t('notes.none') : !r.heard && !(r.seen >= 0.15) ? t('tb.savedPlain', { n: r.notes }) : r.looked && r.seen < 0.15 ? t('tb.savedBlind', { n: r.notes }) : t('tb.saved', { n: r.notes }));
          o.onChange();
        }).catch((err) => { if (err && err.message === 'long') ui.toast(t('tb.long')); else o.onError(err); });
        sh.update();
      }
    });
  }, { onClose: () => { if (un) un(); clearInterval(tick); o.onChange(); } });
}
