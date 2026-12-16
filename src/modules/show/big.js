// Большой вид блоков Пульта выступления (слово автора 29.11.2026): блоку дали место — он показывает больше функций.
// Что на какой ступени — таблица tiersOf.show в src/ui/bigview.js; здесь только разметка. Действия — в index.js (те же функции, что в шторках:
// громкости — fdSet, фон — bed.*, настройки номера — deck.set*), звук не пересоздаётся.
// d — зависимости от модуля: { t, esc, S, M, tier(page, id), volOf, lvTxt, secTxt, spdTxt, KNOBS, partSet, cur, nextNumber, tcOf }
import { has } from '../../ui/bigview.js';

const chip = (d, attr, val, on, label) => '<button class="shchip' + (on ? ' on' : '') + '" ' + attr + '="' + d.esc(val) + '" aria-pressed="' + !!on + '">' + d.esc(label) + '</button>';
const rg = (d, attr, key, label, v, min, max, step, txt, vattr) => '<label class="bgv"><span>' + d.esc(label) + '</span><input type="range" class="range" ' + attr + '="' + d.esc(key) + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '" aria-label="' + d.esc(label) + '"><b class="num" ' + (vattr || 'data-bo="' + d.esc(key) + '"') + '>' + txt + '</b></label>';
const wrap = (h) => (h ? '<div class="shbx">' + h + '</div>' : '');
const P = (d, page, id, f) => has('show', id, f, d.tier(page, id));

// «Фон»: тембр, созвучие, громкость пэда; шум — громкость и переход
export function bedBig(d) {
  const b = d.S.bed, id = 'bed';
  let h = '';
  if (P(d, 'pads', id, 'snd')) h += '<div class="shchips" role="group" aria-label="' + d.esc(d.t('bed.sound')) + '">' + d.M.PAD_SOUNDS.map((k) => chip(d, 'data-bsnd', k, b.pad.sound === k, d.t('bed.snd.' + k))).join('') + '</div>';
  if (P(d, 'pads', id, 'chord')) h += '<div class="shchips" role="group" aria-label="' + d.esc(d.t('big.chord')) + '">' + Object.keys(d.M.PAD_CHORDS).map((k) => chip(d, 'data-bchord', k, b.pad.chord === k, d.t('big.ch.' + k))).join('') + '</div>';
  if (P(d, 'pads', id, 'level')) h += rg(d, 'data-s', 'padlvl', d.t('bed.level'), b.pad.level, 0, 100, 1, d.lvTxt(b.pad.level), 'data-o="padlvl"');
  if (P(d, 'pads', id, 'noise') && d.S.noises.length) h += rg(d, 'data-s', 'noiselvl', d.t('bed.noiseLevel'), b.noise.level, 0, 100, 1, d.lvTxt(b.noise.level), 'data-o="noiselvl"') + rg(d, 'data-s', 'xfade', d.t('bed.xfade'), b.noise.xfade, 0.2, 20, 0.2, d.secTxt(b.noise.xfade), 'data-o="xfade"');
  return wrap(h);
}

// «Звуки» и «Драм»: настройки банка прямо на блоке; у «Звуков» ещё и громкость всех звуков
export function bankBig(d, id, bank) {
  let h = '';
  if (bank && P(d, 'pads', id, 'bank')) h += '<button class="shchip" data-bbank="' + d.esc(bank.id) + '">' + d.esc(d.t('big.bank')) + '</button>';
  if (id === 'sounds' && P(d, 'pads', id, 'level')) h += rg(d, 'data-vol', 'pads', d.t('desk.sounds'), d.volOf('pads'), 0, 100, 1, d.volOf('pads'), 'data-vols="pads"');
  return wrap(h);
}

// Громкости: все сразу (трек, фон, звуки) и, на xl, время «Стоп все» и приглушение «Ведущего»
export function mixBig(d, page, id) {
  let h = '';
  if (P(d, page, id, 'mixer')) h += d.KNOBS.slice(1).map(([k, lb]) => rg(d, 'data-vol', k, d.t(lb), d.volOf(k), 0, 100, 1, d.volOf(k), 'data-vols="' + k + '"')).join('');
  if (P(d, page, id, 'fades')) {
    h += '<div class="shchips" role="group" aria-label="' + d.esc(d.t('lv.stop')) + '"><span class="bgl">' + d.esc(d.t('lv.stop')) + '</span>' + [1, 2, 4, 8].map((v) => chip(d, 'data-bsf', v, d.S.stopFade === v, d.t('lv.sec', { n: v }))).join('') + '</div>' +
      '<div class="shchips" role="group" aria-label="' + d.esc(d.t('lv.lead')) + '"><span class="bgl">' + d.esc(d.t('lv.lead')) + '</span>' + [6, 10, 15].map((v) => chip(d, 'data-bld', v, d.S.leadDb === v, '−' + v + ' ' + d.t('db'))).join('') + '</div>';
  }
  return wrap(h);
}

// Номер на «Эфире»: эквалайзер, тональность, темп, плавные вход и уход, дорожки — прямо под волной
export function numBig(d, n) {
  if (!n || n.kind !== 'track') return '';
  const id = 'ctl', sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
  let h = '';
  if (P(d, 'desk', id, 'eq')) h += '<div class="shchips" role="group" aria-label="' + d.esc(d.t('num.sound')) + '">' + d.M.EQ_IDS.map((v) => chip(d, 'data-bneq', v, n.eq === v, d.t('eq.' + (v || 'flat')))).join('') + '</div>';
  if (P(d, 'desk', id, 'shift')) h += rg(d, 'data-bn', 'shift', d.t('num.shift'), n.shift, -12, 12, 1, sg(n.shift));
  if (P(d, 'desk', id, 'tempo')) h += rg(d, 'data-bn', 'tempo', d.t('num.tempo'), n.tempo, 0.5, 1.5, 0.05, d.spdTxt(n.tempo));
  if (P(d, 'desk', id, 'fades')) h += rg(d, 'data-bn', 'fadeIn', d.t('num.fadeIn'), n.fadeIn, 0, 30, 0.5, d.secTxt(n.fadeIn)) + rg(d, 'data-bn', 'fadeOut', d.t('num.fadeOut'), n.fadeOut, 0, 30, 0.5, d.secTxt(n.fadeOut));
  if (P(d, 'desk', id, 'stems')) {
    const parts = d.partSet(n.file).map((r) => r.stem.part).filter((k, i, a) => d.M.PARTS.includes(k) && a.indexOf(k) === i);
    h += parts.map((k) => { const v = Math.round((n.mix[k] == null ? 1 : n.mix[k]) * 100); return rg(d, 'data-bn', 'mix_' + k, d.t('part.' + k), v, 0, 100, 1, v + '%'); }).join('');
  }
  return wrap(h);
}

// Тайм-коды: метка в текущей точке — под рукой; на xl — тайм-коды следующего номера (только показ)
export function cuesBig(d, n) {
  let h = '';
  if (n && n.kind === 'track' && P(d, 'desk', 'cues', 'mark')) h += '<button class="shchip" data-x="mark">+ ' + d.esc(d.t('desk.mark')) + '</button>';
  if (P(d, 'desk', 'cues', 'next')) {
    const nx = d.nextNumber(), L = nx && nx.kind === 'track' ? d.tcOf(nx) : [];
    if (L.length) h += '<div class="shtcn" role="group" aria-label="' + d.esc(d.t('big.next') + ': ' + (nx.title || '')) + '"><span class="bgl">' + d.esc(d.t('big.next')) + '</span>' + L.slice(0, 8).map((c) => '<span class="shtc2"><i class="num">' + d.M.mmss(c.t) + '</i> ' + d.esc(c.text) + '</span>').join('') + '</div>';
  }
  return wrap(h);
}
