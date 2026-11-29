// Панель эффектов — одна на всё приложение: шина микшера, слой лупера, дорожка студии. Эквалайзер в двух видах
// (29.11.2026, автор: «не интуитивный»): «Просто» (по умолчанию) — кривая со словами по оси и живым спектром, три
// ручки «Низ / Середина / Верх» (±12 дБ), два среза «Убрать бас» и «Убрать верх», готовые настройки в одну строку,
// «Без эквалайзера» (держать — послушать без правок); «Профи» — до 8 полос: точка на кривой тянется пальцем, щипок —
// ширина, тип словами. Дальше сжатие, драйв, тремоло, задержка, хор, реверберация с выбором пространства.
// Звук меняется сразу, на каждое движение: правка идёт параметрами (fx.js: setTargetAtTime), узлы не пересоздаются.
// Вид запоминается в настройках (поле mode); в узком окне (меньше 300 px) — только «Просто». Звук — src/audio/fx.js,
// полотно — src/ui/eq.js. Используется внутри шторки: html() — разметка, bind(el, api) — после каждого api.update()
import { t, getLang } from '../i18n/index.js';
import { esc, seg, sw, stepper } from './index.js';
import { eqCanvas, BAND_COLORS } from './eq.js';
import { EQ_TYPES, REV_TYPES, CHORUS_TYPES, BANDS_MAX, Q_MIN, Q_MAX, TREM_SHAPES, TREM_DIV_ORDER, EQ_PRESETS, normalizeFx, activeBands, presetPatch, matchPreset, advIsDefault, simpleToAdv, posToCut, cutToPos } from '../audio/fx.js';

const num = (v) => { const s = String(Math.round(v * 10) / 10); return getLang() === 'en' ? s : s.replace('.', ','); };
export const fmtFreq = (f) => (f >= 1000 ? num(f / 1000) + ' ' + t('fx.khz') : Math.round(f) + ' ' + t('fx.hz'));
const pc = (v) => Math.round(v * 100) + '%';
export const fmtDb = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v)) + ' ' + t('fx.db');
const qWord = (q) => t('fx.qw.' + (q < 0.5 ? 0 : q < 1 ? 1 : q < 2.5 ? 2 : q < 5 ? 3 : 4));
const isCut = (b) => b.type === 'highpass' || b.type === 'lowpass';
// Подпись полосы: «2,1 кГц · +3 дБ · широко» (у срезов — без усиления, у полок — без ширины)
export const fmtBand = (b) => fmtFreq(b.f) + (isCut(b) ? '' : ' · ' + fmtDb(b.g)) + (b.type === 'peaking' ? ' · ' + qWord(b.q) : '');
// Вид по умолчанию — «Просто» (слово автора 29.11.2026), для всех уровней; параметр оставлен для совместимости
export const defaultFxMode = () => 'simple';
const FAD = [['low', BAND_COLORS.lowshelf], ['mid', BAND_COLORS.peaking], ['high', BAND_COLORS.highshelf]];
const FAD_MAX = 12; // ручка ходит ±12 дБ
const fineHz = (f) => Math.max(5, Math.round((f * 0.01) / 5) * 5);
const ICON_AB = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>';

// get() → настройки (полный вид), set(patch) → сохранить и применить (возвращает новые);
// audition(on) — «без эквалайзера» на время удержания (нет — кнопки нет); spectrum() → { node: AnalyserNode, sampleRate, release() } | null
export function createFxPanel({ get, set, audition = null, spectrum = null }) {
  let fx = normalizeFx(get()), mode = fx.mode || 'simple', sel = 0, eq = null, narrow = false;
  const was = JSON.parse(JSON.stringify(fx)); // «было» на момент открытия — пунктир на кривой
  let custom = fx.mode === 'adv' && !advIsDefault(fx); // свои полосы — открыт «Профи» и подсказка
  const eff = () => (narrow ? 'simple' : mode);
  const save = (patch = {}) => { fx = normalizeFx(set({ ...fx, ...patch }) || { ...fx, ...patch }); };
  const slider = (k, lab, v, min, max, step, txt) => '<div class="cell"><span class="fxl">' + esc(lab) + '</span><input type="range" class="fxr" data-fxs="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '" aria-label="' + esc(lab) + '"><b class="num fxv" data-fxv="' + k + '">' + txt + '</b></div>';
  const bandChip = (b, i) => '<button type="button" class="fxb' + (i === sel ? ' on' : '') + (b.on ? '' : ' off') + '" data-band="' + i + '" style="--c:' + BAND_COLORS[b.type] + '" aria-pressed="' + (i === sel) + '">' + (i + 1) + ' · ' + fmtFreq(b.f) + '</button>';

  // «Просто»: готовые настройки, три ручки, два среза
  const fadHtml = () => '<div class="fxfads">' + FAD.map(([k, c], i) => {
    const g = fx.simple[i].g;
    return '<div class="fxf" style="--c:' + c + '"><span class="fxfn">' + esc(t('fx.' + k)) + '</span>' +
      '<div class="fxft" data-fad="' + i + '" role="slider" tabindex="0" aria-label="' + esc(t('fx.' + k)) + '" aria-orientation="vertical" aria-valuemin="-' + FAD_MAX + '" aria-valuemax="' + FAD_MAX + '" aria-valuenow="' + g + '" aria-valuetext="' + esc(fmtDb(g)) + '"><b></b><i></i></div>' +
      '<span class="num fxfv" data-fadv="' + i + '">' + esc(fmtDb(g)) + '</span></div>';
  }).join('') + '</div>';
  const cutVal = (k) => { const c = fx.cuts[k]; return c.on ? esc(fmtFreq(c.f)) + '<small>−12 ' + esc(t('fx.db')) + '/' + esc(t('fx.oct')) + '</small>' : esc(t('fx.off')); };
  const cutRow = (k) => '<div class="cell"><span class="fxl">' + esc(t(k === 'hp' ? 'fx.cutLo' : 'fx.cutHi')) + '</span><input type="range" class="fxr" data-cut="' + k + '" min="0" max="100" step="1" value="' + cutToPos(k, fx.cuts[k]) + '" aria-label="' + esc(t(k === 'hp' ? 'fx.cutLo' : 'fx.cutHi')) + '"><b class="num fxv fxv2" data-cutv="' + k + '">' + cutVal(k) + '</b></div>';
  const simpleHtml = () => {
    const cur = matchPreset(fx);
    return '<div class="fxbands fxpre">' + EQ_PRESETS.map((p) => '<button type="button" class="fxb' + (p.id === cur ? ' on' : '') + '" data-pre="' + p.id + '" aria-pressed="' + (p.id === cur) + '">' + esc(t('fx.pre.' + p.id)) + '</button>').join('') + '</div>' +
      fadHtml() + '<div class="group">' + cutRow('hp') + cutRow('lp') + '</div>';
  };
  // «Профи»: полосы по отдельности
  const proHtml = () => {
    const bs = fx.adv, b = bs[sel] || bs[0];
    if (!b) return '';
    return '<div class="fxbands">' + bs.map(bandChip).join('') + (bs.length < BANDS_MAX ? '<button type="button" class="fxb add" data-band-add aria-label="' + esc(t('fx.add')) + '">+</button>' : '') + '</div>' +
      '<div class="group">' +
      '<div class="cell"><span class="grow" data-bandinfo>' + esc(t('fx.band', { n: sel + 1 }) + ' · ' + fmtBand(b)) + '</span>' + sw('bandon', b.on, t('fx.on')) + '</div>' +
      '<div class="cell fxtypes">' + seg('btype', EQ_TYPES.map((k) => [k, t('fx.t.' + k)]), b.type, t('fx.type')) + '</div>' +
      slider('q', t('fx.q'), b.q, Q_MIN, Q_MAX, 0.05, b.q.toFixed(2)) +
      '<div class="cell fxfine"><span class="grow">' + esc(t('fx.fineDb')) + '</span>' + stepper('fg', t('fx.fineDb')) + '</div>' +
      '<div class="cell fxfine"><span class="grow">' + esc(t('fx.fineHz')) + '</span>' + stepper('ff', t('fx.fineHz')) + '</div>' +
      (bs.length > 1 ? '<button class="cell danger" data-band-del>' + esc(t('fx.remove')) + '</button>' : '') +
      '</div>';
  };

  const html = () =>
    '<div class="fxhead">' + (narrow ? '' : seg('fxmode', [['simple', t('fx.simple')], ['adv', t('fx.adv')]], mode, t('fx.view'))) +
    (audition ? '<button type="button" class="fxab" data-ab aria-pressed="false" aria-label="' + esc(t('fx.abLabel')) + '">' + ICON_AB + '<span>' + esc(t('fx.ab')) + '</span></button>' : '') + '</div>' +
    '<canvas class="fxcv" data-eq tabindex="0" aria-label="' + esc(t('fx.eq')) + '"></canvas>' +
    (custom ? '<p class="ftr" data-custom>' + esc(t('fx.hintCustom')) + '</p>' : '') +
    '<p class="ftr">' + esc(t(eff() === 'adv' ? 'fx.hintAdv' : 'fx.hintSimple') + (audition ? ' ' + t('fx.hintAb') : '')) + '</p>' +
    (eff() === 'adv' ? proHtml() : simpleHtml()) +
    '<div class="hdr">' + esc(t('fx.fx')) + '</div><div class="group">' +
    slider('comp', t('fx.comp'), fx.comp, 0, 1, 0.05, pc(fx.comp)) + slider('drive', t('fx.drive'), fx.drive, 0, 1, 0.05, pc(fx.drive)) +
    slider('delay', t('fx.delay'), fx.delay, 0, 1, 0.05, pc(fx.delay)) +
    (eff() === 'adv' ? slider('delayTime', t('fx.delayTime'), fx.delayTime, 0.05, 1.5, 0.01, Math.round(fx.delayTime * 1000) + ' ' + t('fx.ms')) + slider('delayFb', t('fx.delayFb'), fx.delayFb, 0, 0.9, 0.05, pc(fx.delayFb)) : '') +
    slider('chorus', t('fx.chorus'), fx.chorus, 0, 1, 0.05, pc(fx.chorus)) +
    '<div class="cell fxtypes">' + seg('ctype', CHORUS_TYPES.map((k) => [k, t('fx.ct.' + k)]), fx.chorusType || 'chorus', t('fx.chorusType')) + '</div></div>' +
    // Волна громкости (тремоло): сила, форма, частота — свободно или в такт метронома; полоска показывает саму волну
    '<div class="hdr">' + esc(t('fx.trem')) + '</div><div class="group">' +
    slider('trem', t('fx.tremDepth'), fx.trem, 0, 1, 0.05, pc(fx.trem)) +
    '<div class="cell fxtypes">' + seg('tshape', TREM_SHAPES.map((k) => [k, t('fx.ts.' + k)]), fx.tremShape, t('fx.tremShape')) + '</div>' +
    (fx.tremShape === 'pulse' ? slider('tremSoft', t('fx.tremSoft'), fx.tremSoft, 0, 1, 0.05, pc(fx.tremSoft)) : '') +
    '<div class="cell fxtypes">' + seg('tdiv', TREM_DIV_ORDER.map((k) => [k, t('fx.td.' + k)]), fx.tremDiv, t('fx.tremDiv')) + '</div>' +
    '<div data-tremrate' + (fx.tremDiv === 'free' ? '' : ' hidden') + '>' + slider('tremRate', t('fx.tremRate'), fx.tremRate, 0.5, 12, 0.1, fx.tremRate + ' ' + t('fx.hz')) + '</div>' +
    '<div class="cell fxwave"><i class="' + fx.tremShape + '" style="--per:' + (1 / Math.max(0.2, fx.tremDiv === 'free' ? fx.tremRate : 2)).toFixed(3) + 's;--d:' + fx.trem + '"></i></div></div>' +
    '<div class="hdr">' + esc(t('fx.rev')) + '</div><div class="group">' +
    slider('rev', t('fx.rev'), fx.rev, 0, 1, 0.05, pc(fx.rev)) +
    '<div class="cell fxtypes">' + seg('revtype', REV_TYPES.map((k) => [k, t('fx.rt.' + k)]), fx.revType, t('fx.revType')) + '</div></div>' +
    '<div class="group" style="margin-top:14px"><button class="cell act" data-fx-reset>' + esc(t('fx.reset')) + '</button></div>';


  function bind(el, api) {
    let ab = false, latch = false, an = null, raf = 0, last = 0, buf = null, fad = null, lastFad = { t: 0, i: -1 }, lastCut = { t: 0, k: '' };
    const abSet = (on) => {
      if (!audition || on === ab) return;
      ab = on;
      try { audition(on); } catch { /* цепочки нет — нечего сравнивать */ }
      const b = el.querySelector('[data-ab]');
      if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    };
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; latch = false; abSet(false); if (an) { try { an.release(); } catch { /* */ } an = null; } };
    // живой спектр и отпускание сравнения: только пока панель открыта и видна, 30 кадров в секунду; закрыли — всё отключается
    const tick = (now) => {
      raf = 0;
      if (!el.isConnected) { stop(); return; }
      raf = requestAnimationFrame(tick);
      if (document.hidden) { latch = false; abSet(false); return; }
      if (now - last < 33 || !an || !eq) return;
      last = now;
      if (!buf) buf = new Float32Array(an.node.frequencyBinCount);
      an.node.getFloatFrequencyData(buf);
      eq.setSpectrum(buf, an.sampleRate);
      eq.draw();
    };
    const run = () => {
      if (raf || !(audition || spectrum)) return;
      if (spectrum && !an) { try { an = spectrum(); } catch { an = null; } }
      raf = requestAnimationFrame(tick);
    };
    const ghost = () => activeBands(was, eff());
    const mount = () => {
      const cv = el.querySelector('canvas[data-eq]');
      if (!cv || cv.dataset.bound) return; // хозяин может звать mount() после каждой перерисовки
      cv.dataset.bound = '1';
      const pro = eff() === 'adv';
      eq = eqCanvas(cv, {
        get: pro ? () => fx.adv : () => activeBands(fx, 'simple'), readonly: !pro, words: !pro, label: pro ? fmtBand : null, ghost,
        onChange: () => { save({ adv: fx.adv, mode: 'adv' }); refreshBand(); },
        onSelect: (i) => { sel = i; refreshBand(); },
      });
      if (pro) eq.select(sel);
      if (ab) { const b = el.querySelector('[data-ab]'); if (b) { b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); } }
      run();
    };
    const refreshBand = () => { // выбранная полоса: фишки, подписи, тип, ширина, выключатель — без перерисовки шторки
      const bs = fx.adv, b = bs[sel];
      if (!b || eff() !== 'adv') return;
      el.querySelectorAll('.fxb[data-band]').forEach((c, i) => {
        if (!bs[i]) return;
        c.textContent = (i + 1) + ' · ' + fmtFreq(bs[i].f);
        c.classList.toggle('on', i === sel); c.classList.toggle('off', !bs[i].on);
        c.style.setProperty('--c', BAND_COLORS[bs[i].type]); c.setAttribute('aria-pressed', i === sel);
      });
      const g = el.querySelector('[data-bandinfo]'), q = el.querySelector('[data-fxs="q"]'), qv = el.querySelector('[data-fxv="q"]'), on = el.querySelector('[data-sw="bandon"]');
      if (g) g.textContent = t('fx.band', { n: sel + 1 }) + ' · ' + fmtBand(b);
      if (q) q.value = b.q;
      if (qv) qv.textContent = b.q.toFixed(2);
      if (on) on.checked = !!b.on;
      el.querySelectorAll('[data-seg="btype"] [data-v]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.v === b.type));
    };
    // «Просто»: ручки, срезы, готовые настройки и кривая — без перерисовки шторки
    const paintFad = (i) => {
      const f = el.querySelector('[data-fad="' + i + '"]'), v = el.querySelector('[data-fadv="' + i + '"]'), g = fx.simple[i].g, p = 50 + (Math.max(-FAD_MAX, Math.min(FAD_MAX, g)) / FAD_MAX) * 50;
      if (f) { f.style.setProperty('--p', p); f.style.setProperty('--lo', Math.min(50, p)); f.style.setProperty('--hi', Math.max(50, p)); f.setAttribute('aria-valuenow', g); f.setAttribute('aria-valuetext', fmtDb(g)); }
      if (v) v.textContent = fmtDb(g);
    };
    const refreshSimple = () => {
      if (eff() !== 'simple') return;
      [0, 1, 2].forEach(paintFad);
      ['hp', 'lp'].forEach((k) => {
        const r = el.querySelector('[data-cut="' + k + '"]'), v = el.querySelector('[data-cutv="' + k + '"]');
        if (r && +r.value !== cutToPos(k, fx.cuts[k])) r.value = cutToPos(k, fx.cuts[k]);
        if (v) v.innerHTML = cutVal(k);
      });
      const cur = matchPreset(fx);
      el.querySelectorAll('[data-pre]').forEach((b) => { b.classList.toggle('on', b.dataset.pre === cur); b.setAttribute('aria-pressed', b.dataset.pre === cur); });
      eq && eq.draw();
    };
    const saveSimple = (patch) => { save({ mode: 'simple', ...patch }); mode = 'simple'; refreshSimple(); };
    const setFad = (i, g) => {
      const v = Math.round(Math.max(-FAD_MAX, Math.min(FAD_MAX, g)) * 2) / 2;
      if (v === fx.simple[i].g) return;
      saveSimple({ simple: fx.simple.map((b, j) => (j === i ? { ...b, g: v } : b)) });
    };
    const rerender = () => { api.update(); mount(); refreshSimple(); };
    mount();
    // узкое окно — только «Просто»
    const fit = () => { const n = el.clientWidth > 0 && el.clientWidth < 300; if (n !== narrow) { narrow = n; rerender(); } };
    fit();
    try { new ResizeObserver(fit).observe(el); } catch { /* */ }
    refreshSimple();

    // ручки «Низ / Середина / Верх»: вести вверх-вниз (от места касания, без скачка), двойное касание — в ноль
    el.addEventListener('pointerdown', (e) => {
      const f = e.target.closest('[data-fad]');
      if (f && e.button <= 0) {
        e.preventDefault();
        const i = +f.dataset.fad, now = performance.now();
        try { f.setPointerCapture(e.pointerId); } catch { /* */ }
        if (lastFad.i === i && now - lastFad.t < 320) { lastFad = { t: 0, i: -1 }; fad = null; setFad(i, 0); return; }
        lastFad = { t: now, i };
        fad = { i, id: e.pointerId, y0: e.clientY, g0: fx.simple[i].g, h: f.getBoundingClientRect().height || 130 };
        f.focus({ preventScroll: true });
        return;
      }
      const a = e.target.closest('[data-ab]');
      if (a && e.button <= 0) { try { a.setPointerCapture(e.pointerId); } catch { /* */ } abSet(true); return; }
      const c = e.target.closest('[data-cut]');
      if (c) { // двойное касание среза — выключить
        const now = performance.now(), k = c.dataset.cut;
        if (lastCut.k === k && now - lastCut.t < 320) { lastCut = { t: 0, k: '' }; saveSimple({ cuts: { ...fx.cuts, [k]: posToCut(k, k === 'hp' ? 0 : 100, fx.cuts[k].f) } }); return; }
        lastCut = { t: now, k };
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (!fad || e.pointerId !== fad.id) return;
      setFad(fad.i, fad.g0 + ((fad.y0 - e.clientY) / (fad.h - 24)) * 2 * FAD_MAX);
    });
    const release = (e) => { if (fad && e.pointerId === fad.id) fad = null; if (e.target.closest && e.target.closest('[data-ab]') && !latch) abSet(false); };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
    window.addEventListener('blur', () => { if (!latch) abSet(false); });
    el.addEventListener('keydown', (e) => {
      const f = e.target.closest && e.target.closest('[data-fad]');
      if (!f) return;
      const i = +f.dataset.fad, g = fx.simple[i].g, st = e.key === 'PageUp' || e.key === 'PageDown' ? 3 : 0.5;
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight' || e.key === 'PageUp') setFad(i, g + st);
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'PageDown') setFad(i, g - st);
      else if (e.key === 'Home' || e.key === '0') setFad(i, 0);
      else return;
      e.preventDefault();
    });

    el.addEventListener('input', (e) => {
      const cu = e.target.closest('[data-cut]');
      if (cu) { const k = cu.dataset.cut; saveSimple({ cuts: { ...fx.cuts, [k]: posToCut(k, cu.value, fx.cuts[k].f) } }); return; }
      const s = e.target.closest('[data-fxs]');
      if (!s) return;
      const k = s.dataset.fxs, v = +s.value, lab = el.querySelector('[data-fxv="' + k + '"]');
      if (k === 'q') { const b = fx.adv[sel]; if (!b) return; b.q = v; save({ adv: fx.adv, mode: 'adv' }); if (lab) lab.textContent = v.toFixed(2); refreshBand(); eq && eq.draw(); return; }
      save({ [k]: v });
      if (k === 'trem' || k === 'tremRate') { const w = el.querySelector('.fxwave i'); if (w) { w.style.setProperty('--d', fx.trem); if (k === 'tremRate') w.style.setProperty('--per', (1 / v).toFixed(3) + 's'); } }
      if (lab) lab.textContent = k === 'delayTime' ? Math.round(v * 1000) + ' ' + t('fx.ms') : k === 'tremRate' ? v + ' ' + t('fx.hz') : pc(v);
    });
    el.addEventListener('change', (e) => {
      if (e.target.dataset && e.target.dataset.sw === 'bandon') { const b = fx.adv[sel]; if (!b) return; b.on = e.target.checked; save({ adv: fx.adv, mode: 'adv' }); refreshBand(); eq && eq.draw(); }
    });
    el.addEventListener('click', (e) => {
      const g = (s) => e.target.closest(s);
      let b;
      if (g('[data-ab]')) { if (e.detail === 0) { latch = !latch; abSet(latch); } return; } // с клавиатуры — переключатель
      if ((b = g('[data-seg="fxmode"] [data-v]'))) {
        const to = b.dataset.v;
        if (to === 'adv' && advIsDefault(fx)) save({ adv: simpleToAdv(fx), mode: 'adv' }); // «Профи» начинается с того, что звучит
        else save({ mode: to });
        mode = to; sel = 0; custom = false; rerender(); return;
      }
      if ((b = g('[data-pre]'))) { const p = presetPatch(fx, b.dataset.pre); if (p) saveSimple(p); return; }
      if ((b = g('[data-seg="revtype"] [data-v]'))) { save({ revType: b.dataset.v }); el.querySelectorAll('[data-seg="revtype"] [data-v]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
      if ((b = g('[data-seg="tshape"] [data-v]')) || (b = g('[data-seg="tdiv"] [data-v]'))) {
        const k = b.closest('[data-seg]').dataset.seg === 'tshape' ? 'tremShape' : 'tremDiv';
        save({ [k]: b.dataset.v, ...(fx.trem ? {} : { trem: 0.5 }) }); // выбрали вид — эффект сразу слышен
        rerender(); return;
      }
      if ((b = g('[data-seg="ctype"] [data-v]'))) { save({ chorusType: b.dataset.v }); el.querySelectorAll('[data-seg="ctype"] [data-v]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
      if ((b = g('[data-seg="btype"] [data-v]'))) { const bd = fx.adv[sel]; if (!bd) return; bd.type = b.dataset.v; if (isCut(bd)) bd.g = 0; save({ adv: fx.adv, mode: 'adv' }); refreshBand(); eq && eq.draw(); return; }
      if ((b = g('[data-step="fg"]')) || (b = g('[data-step="ff"]'))) { // точная подстройка: ±1 дБ, частота — шагом около 1 % (не меньше 5 Гц)
        const bd = fx.adv[sel]; if (!bd) return;
        const d = +b.dataset.d;
        if (b.dataset.step === 'fg') { if (isCut(bd)) return; bd.g = Math.max(-15, Math.min(15, bd.g + d)); } else bd.f = Math.max(20, Math.min(20000, bd.f + d * fineHz(bd.f)));
        save({ adv: fx.adv, mode: 'adv' }); refreshBand(); eq && eq.draw(); return;
      }
      if ((b = g('[data-band]'))) { sel = +b.dataset.band; refreshBand(); eq && eq.select(sel); return; }
      if (g('[data-band-add]')) {
        const bs = fx.adv;
        if (bs.length >= BANDS_MAX) return;
        bs.push({ type: 'peaking', f: 2000, g: 0, q: 1, on: true });
        sel = bs.length - 1; save({ adv: bs, mode: 'adv' }); rerender(); return;
      }
      if (g('[data-band-del]')) { const bs = fx.adv; if (bs.length <= 1) return; bs.splice(sel, 1); sel = Math.max(0, sel - 1); save({ adv: bs, mode: 'adv' }); rerender(); return; }
      if (g('[data-fx-reset]')) { sel = 0; save({ ...normalizeFx(null), mode }); rerender(); }
    });
    return { mount: () => { mount(); refreshSimple(); }, stop }; // хозяин шторки зовёт mount() после своего api.update()
  }
  return { html, bind, get fx() { return fx; } };
}
