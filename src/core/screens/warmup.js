// Разминка перед занятием (слово автора 01.12.2026; 02.12.2026 — один раз за занятие, не на каждой песне): вместо блока «планы занятия» на экране «Песни» — в начале занятия коротко
// предлагается разминка. На большей части экрана — упражнение (лики: «паук», секвенции, арпеджио; или теория гамм), на меньшей — метроном.
// Выбор «Пропустить» (и касание вне окна) — занятие идёт как обычно. Выключается в «Неделя и занятия».
import { sheet, snav, esc } from '../../ui/index.js';
import { t } from '../../i18n/index.js';
import { log } from '../log.js';
import { warmPending } from '../warmplan.js';

export const WARM_IC = {
  chrom: '<svg viewBox="0 0 24 24"><path d="M4 17l3-4 3 4 3-4 3 4 3-4"/><path d="M4 7h16"/></svg>',
  scale: '<svg viewBox="0 0 24 24"><path d="M4 18l3-3 3 1 3-4 3 1 4-5"/></svg>',
  seq: '<svg viewBox="0 0 24 24"><path d="M4 17l3-3 3 3 3-6 3 3 4-6"/></svg>',
  arp: '<svg viewBox="0 0 24 24"><path d="M5 19c2-8 4-8 7-14 3 6 5 6 7 14"/></svg>',
};
export const WARM_KINDS = ['chromatic', 'scale', 'seq', 'arp'];

// Предлагать ли: раз за занятие (блок расписания, core/warmplan.js), только при свободной практике (занятие), песня разогрев не предлагает (слово автора 12.12.2026); не «только инструменты», не новичок, не план; не выключено
export const warmEligible = (st, type, opts = {}, now = Date.now()) => !!warmPending(st, now) && type === 'free' && !opts.beg && !opts.routine && opts.warm === undefined;

// → в cb(kind | null)
export function warmupOffer(app, cb) {
  let done = false;
  const pick = (k) => { if (done) return; done = true; log('warm', 'разминка перед занятием: ' + (k || 'пропущено')); cb(k); };
  const row = (k, ic) => '<button class="cell matrow" data-warm="' + k + '"><span class="ticon" style="color:var(--tint)">' + ic + '</span><span class="grow"><span class="ttl">' + esc(t('warm.' + k)) + '</span><span class="st">' + esc(t('warm.' + k + '.sub')) + '</span></span></button>';
  sheet(() => snav(t('warm.title')) + '<div class="group matlist">' + row('chromatic', WARM_IC.chrom) + row('scale', WARM_IC.scale) + row('seq', WARM_IC.seq) + row('arp', WARM_IC.arp) + '</div>' +
    '<div class="group" style="margin-top:12px"><button class="cell act center" data-warm="">' + esc(t('warm.skip')) + '</button></div><p class="ftr">' + esc(t('warm.hint')) + '</p>',
  (el, sh) => {
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-warm]'); if (!b) return; pick(b.dataset.warm || null); sh.close(); });
  }, { onClose: () => pick(null) });
}
