// Шторка «Тональность и темп» песни (разбор экранов 14.12.2026): 12 нот сеткой, мажор/минор, темп песни и мой темп
// со ступенями и TAP — вместо выпадающего списка тональностей и двух числовых полей формы. Пишет те же поля песни
// (key, targetBpm, currentBpm), формат данных прежний. Вызов — со страницы песни (строка «Тональность и темп»).
import { t } from '../../i18n/index.js';
import { esc, seg, sheet, snav } from '../../ui/index.js';
import { holdRepeat } from '../../ui/hold.js';
import { keyName } from '../songinfo.js';
import { songKey, tapTempo, lenStep } from '../stage.js';
import { keyLabel } from '../../music/transpose.js';
import { log } from '../log.js';

const BPM_MIN = 20, BPM_MAX = 300;
const clamp = (v) => Math.max(BPM_MIN, Math.min(BPM_MAX, Math.round(+v || 0)));

// save(patch) — записать поля песни (songs.js: patchSong); onDone — шторка закрыта
export function keyTempoSheet(app, id, save, onDone = () => {}) {
  let taps = [], minor0 = false; // мажор/минор до выбора ноты, когда тональности ещё нет
  const body = () => {
    const s = app.store.songById(id);
    if (!s) return snav('');
    const k = s.key ? songKey(s) : null, minor = k ? !!k.minor : minor0; // только заданная тональность (не угаданная по аккордам)
    const keys = Array.from({ length: 12 }, (_, pc) => {
      const on = !!k && k.pc === pc, lab = keyLabel({ pc, minor, sharp: null });
      return '<button type="button" class="slk' + (on ? ' on' : '') + '" data-ktk="' + pc + '" aria-pressed="' + on + '">' + esc(lab) + '</button>';
    }).join('');
    const step = (f, v, lab) => '<div class="slstep"><span class="slcap">' + esc(lab) + '</span><div><button type="button" data-kts="' + f + '" data-d="-1" aria-label="' + esc(lab + ' −') + '">−</button><b class="num">' + (v || '—') + '</b><button type="button" data-kts="' + f + '" data-d="1" aria-label="' + esc(lab + ' +') + '">+</button></div></div>';
    return snav(t('kt.title'), { right: '<button class="link b r" data-close>' + esc(t('ui.done')) + '</button>' }) +
      '<div class="slsh"><div class="slshh"><b>' + esc(s.title) + '</b></div>' +
      '<div class="slcap">' + esc(t('form.key')) + (k ? '' : ' <span>· ' + esc(t('kt.none')) + '</span>') + '</div>' +
      '<div class="slkeys" role="group" aria-label="' + esc(t('form.key')) + '">' + keys + '</div>' +
      seg('ktmode', [['maj', esc(t('kt.major'))], ['min', esc(t('kt.minor'))]], minor ? 'min' : 'maj', t('kt.mode')) +
      (k ? '<button type="button" class="link ktclear" data-ktclear>' + esc(t('kt.clear')) + '</button>' : '') +
      '<div class="slpair">' + step('targetBpm', s.targetBpm, t('kt.tempo')) + step('currentBpm', s.currentBpm, t('kt.mine')) + '</div>' +
      '<div class="slpair">' + step('len', s.len > 0 ? Math.floor(s.len / 60) + ':' + String(s.len % 60).padStart(2, '0') : '', t('song.len')) + '</div>' +
      '<button type="button" class="slb" data-kttap>TAP · ' + esc(t('kt.tap')) + '</button></div>';
  };
  sheet(body, (el, sh) => {
    el.classList.add('slsheet');
    const put = (patch, what) => { if (save(patch)) log('songs', 'тональность и темп «' + id + '»: ' + what); sh.update(); };
    holdRepeat(el, '[data-kts]', (b) => {
      const s = app.store.songById(id); if (!s) return;
      if (b.dataset.kts === 'len') { const len = lenStep(s.len || 210, +b.dataset.d); put({ len }, 'длительность ' + len + ' с'); return; }
      const f = b.dataset.kts, v = clamp((+s[f] || +s.targetBpm || 90) + +b.dataset.d);
      put({ [f]: v }, f + ' ' + v);
    });
    el.addEventListener('click', (e) => {
      const g = (q) => e.target.closest(q), s = app.store.songById(id);
      let b;
      if (!s) return;
      const k = s.key ? songKey(s) : null;
      if ((b = g('[data-ktk]'))) { const key = keyName(+b.dataset.ktk, k ? !!k.minor : minor0); put({ key }, 'тональность ' + key); }
      else if ((b = g('[data-seg="ktmode"] [data-v]'))) { minor0 = b.dataset.v === 'min'; if (k) { const key = keyName(k.pc, minor0); put({ key }, 'тональность ' + key); } else sh.update(); }
      else if (g('[data-ktclear]')) put({ key: '' }, 'тональность снята');
      else if (g('[data-kttap]')) {
        const r = tapTempo(taps, Date.now()); taps = r.times;
        if (r.bpm) put({ targetBpm: r.bpm }, 'темп по касанию ' + r.bpm);
      }
    });
  }, { onClose: onDone });
}
