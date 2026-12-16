// Отправить на сопряжённое устройство (Melete DEV, 14.12.2026 — несколько файлов, подтверждение там, ход и «Повторить»):
// шторка «Куда» (Мои устройства и компьютер, чья роль принимает файлы) → предложение → «Ждём „Принять“» → куски с ходом по
// каждому файлу. Шторку можно закрыть — отправка идёт дальше, итог придёт всплывающей строкой. Логика — core/xsend.js.
import { t, tn } from '../../i18n/index.js';
import { sheet, snav, esc, toast } from '../../ui/index.js';
import { targets, createSend, recItem, fileItem, packItem, xferAvail } from '../xsend.js';
import { progressOf } from '../xfer.js';
import { log } from '../log.js';
import { cmix } from '../../ui/cmix.js';

// прежнее имя (команда, тесты): куда можно отправить
export const sendTargets = () => targets().map((x) => ({ addr: x.dev || (x.e && x.e.addr), name: x.name, dev: x.dev, e: x.e }));
const mb = (n) => (n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
// Текст причины: своя строка обмена файлами, иначе — общая строка связи
export const errText = (r) => { const k = 'xf.err.' + r, v = t(k); if (v !== k) return v; const s = t('sy.err.' + r); return s !== 'sy.err.' + r ? s : t('sy.err.unreachable'); };
const BAR = (pct) => '<div class="xfbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" style="height:6px;border-radius:3px;margin:10px 16px 4px;background:' + cmix('currentColor', 14, 'transparent') + ';overflow:hidden"><b style="display:block;height:100%;width:' + pct + '%;background:var(--tint);transition:width .2s"></b></div>';
const ROW = 'class="grow" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"';

// Записи медиатеки (одна или несколько) — прежний вход модулей (ctx.sendTo)
export function sendSheet(app, recs, opts = {}) {
  const list = (Array.isArray(recs) ? recs : [recs]).map(recItem).filter(Boolean);
  if (!list.length) { toast(t('xf.err.empty')); return null; }
  return sendItems(app, list, opts);
}

// Подготовленные файлы (xsend.js: recItem, fileItem, packItem). opts.to — сразу это устройство ('pc' или адрес), без выбора
export function sendItems(app, items, { to = null } = {}) {
  let job = null, unsub = null, closed = false;
  const total = items.reduce((a, it) => a + (it.size || 0), 0);
  const head = () => '<p class="ftr" style="margin-top:0" data-xfsum>' + esc(tn('share.files', items.length) + ' · ' + mb(total)) + '</p>';
  const stText = (f) => (f.st === 'send' ? progressOf([f]).pct + ' %' : f.st === 'wait' ? mb(f.size) : t('xf.st.' + f.st));
  const pickHTML = () => {
    const ts = targets();
    return snav(t('xf.title'), { left: '<button class="link l" data-close>' + esc(t('ui.cancel')) + '</button>', right: '<span></span>' }) + head() +
      (ts.length ? '<div class="hdr">' + esc(t('xf.to')) + '</div><div class="group">' + ts.map((d) => '<button class="cell act" data-xfto="' + esc(d.id) + '"><span class="grow">' + esc(d.name) + '</span></button>').join('') + '</div><p class="ftr">' + esc(t('xf.hint')) + '</p>'
        : '<p class="ftr">' + esc(t('xf.none')) + '</p>') +
      '<div class="group">' + items.slice(0, 50).map((it) => '<div class="cell"><span ' + ROW + '>' + esc(it.name) + '</span><span class="val l2 num">' + mb(it.size) + '</span></div>').join('') + '</div>';
  };
  const runHTML = () => {
    const s = job.state, p = progressOf(s.files), name = s.to || '';
    const line = s.phase === 'wait' || s.phase === 'offer' || s.phase === 'idle' ? t('xf.wait', { name }) : s.phase === 'send' ? t('xf.sending', { name, pct: p.pct }) : s.phase === 'done' ? t('xf.done', { name })
      : s.phase === 'partial' ? t('xf.partial', { name }) : s.phase === 'declined' ? t('xf.declined', { name }) : s.phase === 'cancel' ? t('xf.cancelled') : errText(s.reason);
    const live = ['idle', 'offer', 'wait', 'send'].includes(s.phase);
    return snav(t('xf.title'), { left: '<span></span>', right: '<button class="link b r" data-close>' + esc(t(live ? 'xf.hide' : 'ui.done')) + '</button>' }) + head() +
      '<div class="group"><div class="cell" role="status" data-xfst="' + s.phase + '"><span class="grow">' + esc(line) + '</span></div>' + (live || s.phase === 'error' ? BAR(p.pct) : '') +
      (live ? '<button class="cell act danger center" data-xf="cancel">' + esc(t('xf.cancel')) + '</button>' : '') +
      (s.phase === 'error' ? '<button class="cell act center" data-xf="retry">' + esc(t('xf.retry')) + '</button>' : '') + '</div>' +
      '<div class="group" data-xffiles>' + s.files.slice(0, 50).map((f) => '<div class="cell" data-xff="' + f.st + '"><span ' + ROW + '>' + esc(f.name) + '</span><span class="val l2 num">' + esc(stText(f)) + '</span></div>').join('') + '</div>';
  };
  const start = (id) => {
    const d = targets().find((x) => x.id === id);
    if (!d) return;
    job = createSend(app, items, { dev: d.dev });
    unsub = job.subscribe((s) => {
      if (!closed) { try { api.update(); } catch { /* шторка закрыта */ } return; }
      // шторку закрыли — отправка идёт дальше, итог — всплывающей строкой
      if (['done', 'partial', 'declined', 'error'].includes(s.phase)) toast(s.phase === 'error' ? errText(s.reason) : t('xf.' + s.phase, { name: s.to || '' }));
      if (['done', 'partial', 'declined', 'cancel', 'error'].includes(s.phase) && unsub) { unsub(); unsub = null; }
    });
    api.update();
    job.start();
  };
  const api = sheet(() => (job ? runHTML() : pickHTML()), (el) => {
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-xfto],[data-xf]');
      if (!b) return;
      if (b.dataset.xfto && !job) start(b.dataset.xfto);
      else if (b.dataset.xf === 'cancel' && job) job.cancel();
      else if (b.dataset.xf === 'retry' && job) job.retry();
    });
  }, { onClose: () => { closed = true; if (unsub && job && !['idle', 'offer', 'wait', 'send'].includes(job.state.phase)) { unsub(); unsub = null; } } });
  if (to) { const d = targets().find((x) => x.id === to || x.dev === to); if (d) start(d.id); }
  return api;
}

// Выбранные файлы (с диска, «Отправить файлы» на экране «Устройства») → на устройство to ('pc' или адрес; null — выбор в шторке)
export function sendPicked(app, files, to = null) {
  if (!xferAvail()) return null;
  const ok = [], skip = [];
  for (const f of files) { const it = fileItem(f); if (it) ok.push(it); else skip.push(f.name); }
  log('xfer', 'выбрано файлов: ' + files.length + ', Melete не принимает: ' + skip.length);
  if (skip.length) toast(t('xf.skipped', { names: skip.slice(0, 3).join(', ') + (skip.length > 3 ? '…' : '') }));
  return ok.length ? sendItems(app, ok, { to }) : null;
}

// Пакет .melete из «Отправить команде» (screens/share.js) → на сопряжённое устройство (выбор в шторке)
export const sendPack = (app, u8, name) => sendItems(app, [packItem(u8, name)]);
