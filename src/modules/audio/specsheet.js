// Анализ звука записи (слово автора 12.12.2026): шторка из меню записи в медиатеке — полосы частот, громкость, сравнение с образцом.
// Расчёт — src/music/spectrum.js (чистый); здесь только окно. Записи не меняются; отчёт можно скопировать — показать нейросети или другу.
import { analyzeSpectrum, compareSpectra, reportText } from '../../music/spectrum.js';
import { decodeMono } from '../../core/songanalyze.js';
import { SR } from '../../music/analyze.js';
import { createCapture } from '../../audio/capture.js';

const hz = (v) => (v >= 1000 ? v / 1000 + 'k' : String(v));
const cache = new Map(); // id → отчёт (в пределах запуска)

async function reportOf(ctx, x) {
  const hit = cache.get(x.id + ':' + (x.size || 0)); if (hit) return hit;
  const rec = ctx.files.get(x.id), blob = rec && rec.blob;
  if (!blob) throw Object.assign(new Error('нет файла в памяти'), { reason: 'nofile' });
  const t0 = performance.now(), pcm = await decodeMono(blob, { mid: { dur: x.dur || 0 } });
  const r = analyzeSpectrum(pcm, SR);
  cache.set(x.id + ':' + (x.size || 0), r);
  ctx.log('анализ звука: ' + x.name + ' · ' + Math.round(blob.size / 1048576 * 10) / 10 + ' МБ · ' + r.sec + ' с · ' + Math.round(performance.now() - t0) + ' мс');
  return r;
}

export const spectrumSheet = (ctx, x) => openSheet(ctx, x, () => reportOf(ctx, x));
// Готовый отчёт (из диктофона: звук с телефона, без записи) — тот же вид; образец — любая запись из медиатеки
export const reportSheet = (ctx, name, rep) => openSheet(ctx, { id: '', name }, () => Promise.resolve(rep));

function openSheet(ctx, x, load) {
  const { t, ui } = ctx, esc = ui.esc;
  let rep = null, ref = null, refRec = null, cmp = null, err = '', busy = true, pick = false;
  const bar = (v) => Math.max(2, Math.min(100, Math.round(((v + 90) / 80) * 100))); // −90…−10 дБ → 0…100 %
  const body = () => {
    let h = ui.snav(t('sp.title'), { right: '<button class="link b r" data-close>' + esc(t('sp.done')) + '</button>' }) + '<div class="hdr">' + esc(x.name) + '</div>';
    if (busy) return h + '<div class="cell l2">' + esc(t(x.id === '' && x.name === t('sp.app') ? 'sp.capturing' : 'sp.wait')) + '</div>';
    if (err) return h + '<div class="cell l2">' + esc(err) + '</div>';
    if (pick) {
      const list = ctx.files.list('audio').filter((r) => !r.stem && !r.mt && r.id !== x.id).sort((a, b) => (b.created || 0) - (a.created || 0)).slice(0, 60);
      return h + '<div class="group">' + (list.length ? list.map((r) => '<button class="cell act" data-sp-ref="' + esc(r.id) + '">' + esc(r.name) + '</button>').join('') : '<div class="cell l2">' + esc(t('sp.noRef')) + '</div>') + '</div>';
    }
    h += '<div class="group"><div class="cell"><span class="grow">' + esc(t('sp.loud')) + '</span><span class="val num">' + rep.rmsDb + ' дБ</span></div>' +
      '<div class="cell"><span class="grow">' + esc(t('sp.peak')) + '</span><span class="val num">' + rep.peakDb + ' дБ</span></div>' +
      '<div class="cell"><span class="grow">' + esc(t('sp.crest')) + '</span><span class="val num">' + rep.crestDb + ' дБ</span></div></div>';
    h += '<div class="group spbars">' + rep.bands.map((b, i) => '<div class="spb"><span class="spl num">' + hz(b.lo) + '–' + hz(b.hi) + '</span><span class="spt"><i style="width:' + bar(b.db) + '%"></i>' +
      (ref ? '<u style="left:' + bar(ref.bands[i].db + (rep.rmsDb - ref.rmsDb)) + '%"></u>' : '') + '</span>' +
      '<span class="spv num">' + (cmp ? (cmp.bands[i].diff > 0 ? '+' : '') + cmp.bands[i].diff : Math.round(b.share * 100) + ' %') + '</span></div>').join('') + '</div>';
    h += '<div class="group"><button class="cell act" data-sp="ref">' + esc(ref ? t('sp.refChange', { name: refRec.name }) : t('sp.compare')) + '</button>' +
      '<button class="cell act" data-sp="copy">' + esc(t('sp.copy')) + '</button></div>';
    return h;
  };
  ui.sheet(body, (el, sh) => {
    load().then((r) => { rep = r; busy = false; sh.update(); }).catch((e) => { busy = false; err = t(e && e.reason === 'nofile' ? 'sp.nofile' : e && e.reason === 'silent' ? 'sp.silent' : 'sp.failed'); ctx.log('анализ звука не удался: ' + x.name + ' · ' + ((e && (e.reason || e.message)) || e), 'w'); sh.update(); });
    el.addEventListener('click', async (e) => {
      const rf = e.target.closest('[data-sp-ref]'), b = e.target.closest('[data-sp]');
      if (rf) {
        pick = false; busy = true; sh.update();
        try { refRec = ctx.files.get(rf.dataset.spRef); ref = await reportOf(ctx, refRec); cmp = compareSpectra(rep, ref); } catch (er) { ref = null; cmp = null; err = t('sp.failed'); ctx.log('анализ образца не удался · ' + ((er && (er.reason || er.message)) || er), 'w'); }
        busy = false; sh.update(); return;
      }
      if (!b) return;
      if (b.dataset.sp === 'ref') { pick = true; sh.update(); }
      else if (b.dataset.sp === 'copy') { try { await navigator.clipboard.writeText(reportText(rep, x.name, cmp, refRec && refRec.name)); ui.toast(t('sp.copied')); } catch (er) { ctx.log('отчёт не скопирован · ' + (er && er.message), 'w'); ui.toast(t('sp.copyFail')); } }
    });
  });
}

// Звук самого приложения (слово автора 12.12.2026: «снять мои пэды»): десять секунд того, что звучит сейчас (пэды, арпеджио, метроном…),
// снимается отводом с общего выхода — микрофон не нужен, ничего не сохраняется. Так свой пэд сравнивается с образцом другого приложения.
const APP_SEC = 10;
async function captureApp(ctx) {
  const tap = ctx.audio && ctx.audio.tap && ctx.audio.tap();
  if (!tap) throw Object.assign(new Error('нет отвода'), { reason: 'notap' });
  const c = tap.ctx, node = c.createGain(), off = tap.into(node), cap = createCapture(c, node, { channels: 1 });
  const t0 = performance.now();
  try {
    cap.start(c.currentTime);
    await new Promise((res) => setTimeout(res, APP_SEC * 1000));
    const r = cap.stop();
    if (!r) throw Object.assign(new Error('пусто'), { reason: 'silent' });
    const rep = analyzeSpectrum(r.ch[0], r.sr);
    if (rep.rmsDb < -80) throw Object.assign(new Error('тишина'), { reason: 'silent' });
    ctx.log('анализ звука приложения: ' + APP_SEC + ' с · ' + r.sr + ' Гц · ' + Math.round(performance.now() - t0) + ' мс · громкость ' + rep.rmsDb + ' дБ');
    return rep;
  } finally { try { off(); } catch { /* */ } cap.dispose(); }
}
export const appSoundSheet = (ctx) => openSheet(ctx, { id: '', name: ctx.t('sp.app') }, () => captureApp(ctx));
