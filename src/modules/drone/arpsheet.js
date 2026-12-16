// Страницы настроек арпеджиатора и глайдера пэдов (src/audio/arp.js): вкладки «Арпеджиатор» и «Глайдер» шторки пэдов.
// Арпеджиатор: включить, громкость, звук, рисунок, частота нот, диапазон, движение, темп. Глайдер: включить, громкость, эхо,
// подвижность. Всё слышно сразу, пока тянется ползунок (движок читает настройки на каждом шаге и перестраивает такт).
import { STYLES, RATES, MOTIFS, ARP_SOUNDS, LVL_ARP, LVL_GLIDE, lvlDb, normalizeArp } from '../../audio/arp.js';
import { knobHTML, bindKnobs } from '../../ui/knob.js';
import { rangeKeysHTML, bindRangeKeys } from '../../ui/rangekeys.js';

export const A = (ctx) => (ctx.store.all().arp = normalizeArp(ctx.store.all().arp));

export function arpPages(ctx) {
  const { t, ui } = ctx;
  const P = (v) => Math.round(v * 100) + '%';
  const DB = (v) => { if (v <= 0) return t('arp.lvlOff'); const d = Math.round(lvlDb(v)); return d === 0 ? t('arp.lvl0') : (d > 0 ? '+' : '−') + Math.abs(d) + ' ' + t('arp.db'); };
  // крутилка вместо ползунка (слово автора 12.12.2026): те же data-ak / data-ag, свойство value и события input / change
  const sl = (k, v, min, max, step, txt, attr = 'data-ak', def = v, big = false) => knobHTML({ attr, k, label: t('arp.' + k), v, min, max, step, text: txt, def, id: 'av-' + k, big });
  // рисунок — картинкой: ступени лесенки аккорда по тактам (слово автора: «покажи, как это будет, а не словами»)
  const motifSVG = (k) => {
    const line = (m, op) => { const n = m.length, hi = Math.max(...m, 1), pts = m.map((x, i) => [3 + i * (26 / Math.max(1, n - 1)), 17 - (x / hi) * 14]); return '<path d="' + pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('') + '" opacity="' + op + '"/>' + pts.map((q) => '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="1.5" fill="currentColor" stroke="none" opacity="' + op + '"/>').join(''); };
    const body = k === 'mix' ? line(MOTIFS.up || [0, 1, 2, 3], 0.35) + line(MOTIFS.updown || [0, 1, 2, 1], 0.6) + line(MOTIFS.broken || [0, 2, 1, 3], 0.9) : line(MOTIFS[k] || [0, 1, 2, 3], 1);
    return '<svg viewBox="0 0 32 20" aria-hidden="true">' + body + '</svg>';
  };
  const styleBtns = () => '<div class="dchs astys" role="group" aria-label="' + t('arp.style') + '">' + STYLES.map((k) => '<button class="dch ico' + (A(ctx).style === k ? ' on' : '') + '" data-asty="' + k + '" aria-pressed="' + (A(ctx).style === k) + '" aria-label="' + t('arp.st.' + k) + '" title="' + t('arp.st.' + k) + '">' + motifSVG(k) + '</button>').join('') + '</div>';
  // длительность нот — нотами: четверть, восьмая, триоль, шестнадцатая
  const noteSVG = (k) => {
    const head = (x, y) => '<ellipse cx="' + x + '" cy="' + y + '" rx="3.2" ry="2.4" transform="rotate(-20 ' + x + ' ' + y + ')" fill="currentColor" stroke="none"/>';
    if (k === '1/4') return '<svg viewBox="0 0 24 24" aria-hidden="true">' + head(10, 18) + '<path d="M12.8 17.2V5"/></svg>';
    if (k === '1/8') return '<svg viewBox="0 0 24 24" aria-hidden="true">' + head(9, 18) + '<path d="M11.8 17.2V5c0 4 5 4 5 8"/></svg>';
    if (k === '1/16') return '<svg viewBox="0 0 24 24" aria-hidden="true">' + head(9, 19) + '<path d="M11.8 18.2V4M11.8 4c0 4 5 4 5 8M11.8 8.5c0 4 5 4 5 8"/></svg>';
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + head(5, 18) + head(12, 18) + head(19, 18) + '<path d="M7.8 17.2V8M14.8 17.2V8M21.8 17.2V8M7.8 8h14"/><text x="14" y="6" font-size="6" text-anchor="middle" fill="currentColor" stroke="none">3</text></svg>';
  };
  const rateBtns = () => '<div class="seg arates" role="group" aria-label="' + t('arp.rate') + '" data-seg="arate">' + Object.keys(RATES).map((k) => '<button type="button" data-v="' + k + '" aria-pressed="' + (A(ctx).rate === k) + '" aria-label="' + t('arp.r.' + k.replace('/', '_')) + '" title="' + t('arp.r.' + k.replace('/', '_')) + '"' + (A(ctx).rate === k ? ' class="on"' : '') + '>' + noteSVG(k) + '</button>').join('') + '</div>';
  const chips = (title, attr, list, cur, label) => '<div class="hdr">' + title + '</div><div class="dchs" role="group" aria-label="' + title + '">' +
    list.map((k) => '<button class="dch' + (cur === k ? ' on' : '') + '" ' + attr + '="' + k + '" aria-pressed="' + (cur === k) + '">' + label(k) + '</button>').join('') + '</div>';
  const rk = (id, lo, hi, label) => rangeKeysHTML({ id, lo, hi, label, t: { lo: t('rk.lo'), hi: t('rk.hi'), oct: (n) => t('arp.oct', { n }), octs: label, less: t('rk.less'), more: t('rk.more'), aria: t('rk.aria') } });
  const sw = (id, on, title, hint) => '<div class="cell"><span class="grow"><span>' + title + '</span><span class="st l2" style="display:block;font-size:13px">' + hint + '</span></span>' + ui.sw(id, on, title) + '</div>';
  return {
    arp: () => { const a = A(ctx), metro = ctx.audio.metro && ctx.audio.metro.running; return '<div class="group">' + sw('arpon', a.on, t('arp.on'), '') + '</div>' +
      '<div class="knobs">' + sl('lvl', a.lvl, 0, 1, 0.01, DB(a.lvl), 'data-ak', LVL_ARP) + sl('life', a.life, 0, 1, 0.05, P(a.life), 'data-ak', 0.25) + sl('density', a.density, 0.3, 1, 0.05, P(a.density), 'data-ak', 0.9) + sl('gate', a.gate, 0, 1, 0.05, P(a.gate), 'data-ak', 0.6) + sl('swing', a.swing, 0, 1, 0.05, P(a.swing), 'data-ak', 0) + (metro ? '' : sl('bpm', a.bpm, 40, 200, 1, String(a.bpm), 'data-ak', 84)) + '</div>' +
      '<div class="hdr">' + t('arp.style') + '</div>' + styleBtns() +
      '<div class="hdr">' + t('arp.rate') + '</div><div class="group"><div class="cellcol">' + rateBtns() + '</div></div>' +
      '<div class="group" style="margin-top:12px"><div class="cellcol"><span>' + t('arp.range') + '</span><div style="margin-top:8px">' + rk('arp', a.lo, a.hi, t('arp.range')) + '</div></div></div>' +
      chips(t('arp.sound'), 'data-asnd', ARP_SOUNDS, a.sound, (k) => t('arp.snd.' + k)); },
    glide: () => { const g = A(ctx).glide; return '<div class="group">' + sw('aglide', g.on, t('arp.glideOn'), '') + '</div>' +
      (g.on ? '<div class="knobs">' + sl('glvl', g.lvl, 0, 1, 0.01, DB(g.lvl), 'data-ag', LVL_GLIDE) + sl('gecho', g.echo, 0, 1, 0.05, P(g.echo), 'data-ag', 0.6) + sl('gbusy', g.busy, 0, 1, 0.05, P(g.busy), 'data-ag', 0.4) + '</div><div class="group"><div class="cellcol"><span>' + t('arp.range') + '</span><div style="margin-top:8px">' + rk('glide', g.lo, g.hi, t('arp.range')) + '</div></div></div>' : ''); },
  };
}

// Касания и ползунки вкладок; sh — шторка, onChange — перерисовать пэды
export function arpBind(ctx, el, sh, onChange) {
  const { t } = ctx, eng = () => ctx.audio.arp;
  bindKnobs(el);
  const DB = (v) => { if (v <= 0) return t('arp.lvlOff'); const d = Math.round(lvlDb(v)); return d === 0 ? t('arp.lvl0') : (d > 0 ? '+' : '−') + Math.abs(d) + ' ' + t('arp.db'); };
  const save = (re = false) => { ctx.store.save(); eng().sync(); onChange(); if (re) sh.update(); };
  el.addEventListener('click', (e) => {
    const g = (s) => e.target.closest(s);
    let b;
    if ((b = g('[data-asnd]'))) { A(ctx).sound = b.dataset.asnd; save(true); }
    else if ((b = g('[data-asty]'))) { A(ctx).style = b.dataset.asty; save(true); }
    else if ((b = g('[data-seg="arate"] [data-v]'))) { A(ctx).rate = b.dataset.v; save(true); }
  });
  // диапазон на мини-пианино: на каждом шаге — в настройки; движок перечитывает на следующей ноте, окно не перерисовывается
  bindRangeKeys(el, (id, lo, hi, final) => {
    const a = A(ctx), tgt = id === 'glide' ? a.glide : a;
    tgt.lo = lo; tgt.hi = hi;
    eng().sync();
    if (final) { ctx.store.save(); onChange(); } // запись всего хранилища на каждом шаге тянущегося края тормозила диапазон — теперь один раз, когда отпустили
  });
  el.addEventListener('change', (e) => {
    const k = e.target.dataset.sw;
    if (k === 'arpon') { A(ctx).on = e.target.checked; if (A(ctx).on && !ctx.audio.drone.on) ctx.ui.toast(t('arp.needPad')); save(true); }
    else if (k === 'aglide') { A(ctx).glide.on = e.target.checked; save(true); }
    else if (e.target.dataset.ak || e.target.dataset.ag) save(false);
  });
  el.addEventListener('input', (e) => {
    const k = e.target.dataset.ak, gk = e.target.dataset.ag, v = +e.target.value;
    if (k) { A(ctx)[k] = v; const o = el.querySelector('#av-' + k); if (o) o.textContent = k === 'bpm' ? String(v) : k === 'lvl' ? DB(v) : Math.round(v * 100) + '%'; eng().sync(); }
    if (gk) { A(ctx).glide[gk.slice(1)] = v; const o = el.querySelector('#av-' + gk); if (o) o.textContent = gk === 'glvl' ? DB(v) : Math.round(v * 100) + '%'; }
  });
}
