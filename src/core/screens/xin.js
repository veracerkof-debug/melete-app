// Окно «Принять файлы?» на получателе (14.12.2026): от какого сопряжённого устройства, сколько и какие файлы; «Принять» /
// «Отклонить». После «Принять» — ход приёма по файлам, «Отменить приём»; итог — всплывающей строкой. Закрыть окно без ответа —
// отклонить (отправитель увидит «отказались» и сможет прислать снова). Несколько предложений — по одному, по очереди.
// Протокол и состояние — core/xfer.js (createInbox), сохранение — core/xin.js.
import { t, tn } from '../../i18n/index.js';
import { sheet, snav, esc, toast } from '../../ui/index.js';
import { progressOf } from '../xfer.js';
import { hasItem } from '../xin.js';
import { log } from '../log.js';
import { cmix } from '../../ui/cmix.js';

const mb = (n) => (n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
const ROW = 'class="grow" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"';
const queue = [];
let showing = null; // oid в окне

export function askOffer(app, inbox, oid) {
  if (!inbox.get(oid)) return;
  if (showing) { if (showing !== oid && !queue.includes(oid)) queue.push(oid); return; }
  show(app, inbox, oid);
}

function next(app, inbox) {
  showing = null;
  while (queue.length) { const o = inbox.get(queue.shift()); if (o && o.state === 'wait') { show(app, inbox, o.oid); return; } }
}

function show(app, inbox, oid) {
  showing = oid;
  let un = null, toasted = false;
  const total = (o) => o.items.reduce((a, it) => a + it.size, 0);
  const stText = (it) => (it.st === 'recv' ? progressOf([it]).pct + ' %' : it.st === 'wait' ? mb(it.size) : t('xf.st.' + it.st));
  const body = () => {
    const o = inbox.get(oid);
    if (!o) return snav('');
    const head = '<p class="ftr" style="margin-top:0" role="status" data-xifrom>' + esc(t('xi.from', { name: o.from || '—', files: tn('share.files', o.items.length), mb: mb(total(o)) })) + '</p>';
    const files = '<div class="group">' + o.items.slice(0, 50).map((it) => '<div class="cell" data-xif="' + it.st + '"><span ' + ROW + '>' + esc(it.name) + '</span><span class="val l2 num">' + esc(o.state === 'wait' ? t('xi.kind.' + it.kind) + ' · ' + mb(it.size) : stText(it)) + '</span></div>').join('') + '</div>';
    if (o.state === 'wait') {
      return snav(t('xi.title'), { left: '<button class="link l" data-xi="no">' + esc(t('xi.decline')) + '</button>', right: '<button class="link b r" data-xi="yes">' + esc(t('xi.accept')) + '</button>' }) +
        head + files + '<p class="ftr">' + esc(t('xi.where')) + '</p>' +
        '<div class="group"><button class="cell act center" data-xi="yes">' + esc(t('xi.accept')) + '</button><button class="cell act danger center" data-xi="no">' + esc(t('xi.decline')) + '</button></div>';
    }
    const p = progressOf(o.items), fail = o.items.filter((it) => it.st === 'fail').length;
    const line = o.state === 'accepted' ? t('xi.recv', { pct: p.pct }) : o.state === 'done' ? (fail ? t('xi.fail', { n: fail }) : t('xi.doneShort')) : t('xi.gone');
    return snav(t('xi.title2'), { left: '<span></span>', right: '<button class="link b r" data-close>' + esc(t(o.state === 'accepted' ? 'xf.hide' : 'ui.done')) + '</button>' }) + head +
      '<div class="group"><div class="cell" role="status" data-xist="' + o.state + '"><span class="grow">' + esc(line) + '</span></div>' +
      (o.state === 'accepted' ? '<div style="height:6px;border-radius:3px;margin:10px 16px 4px;background:' + cmix('currentColor', 14, 'transparent') + ';overflow:hidden"><b style="display:block;height:100%;width:' + p.pct + '%;background:var(--tint)"></b></div><button class="cell act danger center" data-xi="stop">' + esc(t('xi.stop')) + '</button>' : '') + '</div>' + files;
  };
  const finish = (o) => {
    if (toasted || !o || o.state !== 'done') return;
    toasted = true;
    const got = o.items.filter((it) => it.st === 'done').length, fail = o.items.filter((it) => it.st === 'fail').length;
    toast(fail ? t('xi.fail', { n: fail }) : t('xi.done', { name: o.from || '—', files: tn('share.files', got + o.items.filter((it) => it.st === 'have').length) }));
  };
  const api = sheet(body, (el) => {
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-xi]');
      if (!b) return;
      const a = b.dataset.xi;
      if (a === 'yes' || a === 'no') {
        const r = inbox.answer(oid, a === 'yes', (it) => hasItem(app.files, it));
        log('xfer', 'человек ' + (a === 'yes' ? 'принял' : 'отклонил') + ' файлы' + (r ? ' (' + r.items.length + ' шт.)' : ' — предложение уже неактуально'));
        if (a === 'no' || !r) { api.close(); return; }
        api.update(); finish(inbox.get(oid));
      } else if (a === 'stop') { inbox.cancel(oid); log('xfer', 'приём отменён здесь'); api.update(); }
    });
    un = inbox.subscribe((o) => { if (o.oid !== oid) return; try { api.update(); } catch { /* закрыто */ } finish(o); });
  }, {
    onClose: () => {
      const o = inbox.get(oid);
      if (o && o.state === 'wait') { inbox.answer(oid, false); log('xfer', 'окно «Принять?» закрыто без ответа — отклонено'); }
      // окно закрыли во время приёма — итог всё равно придёт строкой
      if (o && o.state === 'accepted') { const off = inbox.subscribe((x) => { if (x.oid === oid && x.state !== 'accepted') { finish(x); off(); } }); }
      if (un) un();
      next(app, inbox);
    },
  });
  return api;
}
