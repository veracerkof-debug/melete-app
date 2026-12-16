// Микшер сбоку экрана: язычок справа появляется, когда что-то звучит; потянуть или нажать — пять ползунков
// (клик, пианино, глайдер, пэды и дрон, медиа, теория и слух), нажатие на значок — выключить звук источника.
// Последняя колонка — маскот-тамагочи (если он на экране занятия): убрать с экрана или вернуть.
// Перенесено из legacy/practice.html (MIXSRC, mxFader, mxInit, mxSet, mxOpen, mxTick).
import { t } from '../../i18n/index.js';
import { mascotSVG } from '../../ui/mascot.js';
import { esc } from '../../ui/index.js';
import { MIX_MAX } from '../../audio/mixer.js';
import { moduleById } from '../../modules/index.js';
import { onHold } from '../../ui/hold.js';
import { openFx } from './fx.js';
import { normalize as normProfiles } from '../../audio/profiles.js';
import { normalize as normScenes } from '../scenes.js';

const FX_ICON = '<svg viewBox="0 0 24 24"><path d="M5 4v16M12 4v16M19 4v16"/><circle cx="5" cy="14" r="2.5" fill="currentColor"/><circle cx="12" cy="8" r="2.5" fill="currentColor"/><circle cx="19" cy="16" r="2.5" fill="currentColor"/></svg>';

const SRC = [['metro', '#9C7242', 'metro'], ['piano', '#646493', 'piano'], ['glider', '#866B9D', 'glider'], ['drone', '#548591', 'drone'], ['media', '#A95E72', 'audio'], ['looper', '#7D8A4C', 'looper'], ['notes', '#8A6A4A', 'notes'], ['theory', '#5F8568', 'theory'], ['vocal', '#B0585C', 'vocal']];

export function createMixerDrawer(app) {
  const mixer = app.audio.mixer;
  let open = false, el = null, drag = null, sw = null;
  const raw = (k) => { const v = mixer.state[k === 'media' ? 'audio' : k]; return v == null ? 1 : v; };
  const muted = (k) => !!(mixer.state.mute || {})[k === 'media' ? 'audio' : k];

  const fader = ([k, c, icon]) => {
    const v = raw(k), mu = muted(k), lab = t('mix.' + k), pct = Math.round(v * 100);
    return '<div class="mxf' + (mu ? ' mu' : '') + '" data-k="' + k + '" style="--c:' + c + '">' +
      (k === 'metro' ? '' : '<button class="mxx' + (mixer.fxActive(k) ? ' on' : '') + '" data-fx="' + k + '" aria-label="' + esc(t('mix.fx', { src: lab })) + '" title="' + esc(t('mix.fx', { src: lab })) + '">' + FX_ICON + '</button>') +
      '<span class="mxv num">' + (mu ? '0' : pct) + '</span>' +
      '<div class="mxt" role="slider" aria-label="' + esc(t('mix.volume', { src: lab })) + '" aria-valuemin="0" aria-valuemax="' + MIX_MAX * 100 + '" aria-valuenow="' + pct + '" tabindex="0">' +
      '<b style="height:' + (v / MIX_MAX) * 100 + '%"></b><i style="bottom:' + (v / MIX_MAX) * 100 + '%"></i><em style="bottom:' + (1 / MIX_MAX) * 100 + '%"></em></div>' +
      '<button class="mxi" data-mute="' + k + '" aria-label="' + esc(t(mu ? 'mix.unmute' : 'mix.mute', { src: lab })) + '" title="' + esc(lab) + '">' + ((moduleById(icon) || {}).icon || '') + '</button></div>';
  };
  // профили вывода и сцены — под рукой в боковом микшере (слово автора 28.11.2026)
  const QIC = { prof: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>', scn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l9 5-9 5-9-5z"/><path d="M3 14l9 5 9-5"/></svg>' };
  // Маскот — часть шторки (слово автора 30.11.2026): лицо по настроению, касание — реакция; последняя реплика — строкой над фейдерами
  const tamaCol = () => {
    const tm = app.tama;
    if (!tm || !tm.here()) return '';
    return '<div class="mxf mxm" style="--c:#646493"><button class="mxi" data-mascot aria-label="' + esc(t('tama.aria')) + '">' + mascotSVG(tm.mood(), { size: 34 }) + '</button></div>';
  };
  const tamaSay = () => { const tm = app.tama, s = tm && tm.here() ? tm.say() : ''; return s ? '<p class="mxsay" role="status">' + esc(s) + '</p>' : ''; };
  let hadTama = false;
  // Звучащие сейчас источники и те, у кого звук выключен вручную (чтобы вернуть): остальные не показываются — лента не листается
  const shown = () => SRC.filter(([k]) => mixer.isActive(k) || muted(k));
  const shownKey = () => shown().map(([k]) => k).join() + '|' + (app.tama && app.tama.here() ? '1' : '0');
  let lastKey = '';
  // Сводка сверху: профиль вывода, сцена (и сценарий), нагрузка ЦП — всё сразу, одним касанием открывается нужное окно
  const names = () => {
    const P = normProfiles(app.device.profiles), S = normScenes(app.device.scenes);
    const pr = P.list.find((x) => x.id === P.last), sc = S.scenes.find((x) => x.id === S.cur), cn = S.scenarios.find((x) => x.id === S.scn);
    return { prof: pr ? pr.name : t('mix.noProf'), scene: sc ? sc.name : t('mix.noScene'), scn: cn ? cn.name + (S.pos != null ? ' · ' + (S.pos + 1) + '/' + cn.items.length : '') : '' };
  };
  const sumRow = () => { const n = names(); return '<div class="mxsum">' +
    '<button class="mxc" data-mxprof aria-label="' + esc(t('prof.title')) + '" title="' + esc(t('prof.title')) + '">' + QIC.prof + '<span>' + esc(n.prof) + '</span></button>' +
    '<button class="mxc" data-mxscn aria-label="' + esc(t('scn.title')) + '" title="' + esc(t('scn.title')) + '">' + QIC.scn + '<span>' + esc(n.scene) + (n.scn ? '<small>' + esc(n.scn) + '</small>' : '') + '</span></button>' +
    '<span class="mxc mxld" role="meter" aria-label="' + esc(t('snd.load')) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-lvl="ok"><i></i><span>' + esc(t('mix.cpu')) + ' <b class="num" data-ldv>–</b></span></span>' + '</div>'; };
  const render = () => {
    hadTama = !!(app.tama && app.tama.here());
    const list = shown(), cols = list.length + (hadTama ? 1 : 0);
    el.style.setProperty('--mxn', Math.max(1, cols));
    el.querySelector('.mxp').innerHTML = sumRow() + tamaSay() + '<div class="mxrow">' + (list.length ? list.map(fader).join('') : '<p class="mxnone">' + esc(t('mix.none')) + '</p>') + tamaCol() + '</div>';
    lastKey = shownKey(); tick(); showLoad();
  };
  // нагрузка звука: колонка-измеритель справа; язычок краснеет при перегрузке
  const showLoad = () => {
    const m = app.audio.load, col = el.querySelector('.mxld');
    if (!m) return;
    const v = m.value, pct = Math.min(150, Math.round(v * 100)), lvl = m.level;
    el.classList.toggle('overload', lvl === 'high');
    if (!col) return;
    col.dataset.lvl = lvl; col.setAttribute('aria-valuenow', pct);
    col.querySelector('[data-ldv]').textContent = m.ready ? pct + ' %' : '–';
  };
  const setOpen = (o) => { open = o; el.classList.toggle('open', o); el.querySelector('.mxh').setAttribute('aria-expanded', o); if (o) render(); };

  function tick() {
    showLoad();
    let any = false;
    SRC.forEach(([k]) => {
      const a = mixer.isActive(k);
      any = any || a;
      const f = el.querySelector('.mxf[data-k="' + k + '"]');
      if (f) f.classList.toggle('act', a);
    });
    const tm = !!(app.tama && app.tama.here());
    if (open && (tm !== hadTama || shownKey() !== lastKey)) { render(); return; }
    // маскот на экране занятия — язычок виден и в тишине: через него маскота возвращают
    el.classList.toggle('show', any || open || tm);
    el.classList.toggle('live', any);
  }

  function setFrom(d, y) {
    const r = d.tr.getBoundingClientRect(), v = Math.max(0, Math.min(MIX_MAX, (1 - (y - r.top) / r.height) * MIX_MAX));
    mixer.set(d.k, v);
    const now = raw(d.k), f = d.tr.parentNode;
    f.classList.remove('mu');
    d.tr.querySelector('b').style.height = (now / MIX_MAX) * 100 + '%';
    d.tr.querySelector('i').style.bottom = (now / MIX_MAX) * 100 + '%';
    f.querySelector('.mxv').textContent = Math.round(now * 100);
    d.tr.setAttribute('aria-valuenow', Math.round(now * 100));
  }

  el = document.createElement('div');
  el.id = 'mixd';
  el.innerHTML = '<button class="mxh" aria-label="' + esc(t('mix.aria')) + '" aria-expanded="false"><i></i><i></i><i></i></button><div class="mxp" role="group" aria-label="' + esc(t('mix.title')) + '"></div>';
  document.body.appendChild(el);
  render();

  // Язычок: нажать — открыть или закрыть; провести влево — открыть, вправо — закрыть
  const hd = el.querySelector('.mxh');
  let sx = null, moved = false;
  hd.addEventListener('pointerdown', (e) => { sx = e.clientX; moved = false; hd.setPointerCapture(e.pointerId); });
  hd.addEventListener('pointermove', (e) => {
    if (sx == null) return;
    const dx = e.clientX - sx;
    if (Math.abs(dx) > 14) { moved = true; if (dx < 0 && !open) setOpen(true); if (dx > 0 && open) setOpen(false); sx = null; }
  });
  hd.addEventListener('pointerup', () => { if (sx != null && !moved) setOpen(!open); sx = null; });

  el.addEventListener('pointerdown', (e) => {
    const tr = e.target.closest('.mxt');
    if (tr) { e.preventDefault(); drag = { tr, k: tr.parentNode.dataset.k, id: e.pointerId }; tr.setPointerCapture(e.pointerId); setFrom(drag, e.clientY); return; }
    if (el.querySelector('.mxp').contains(e.target) && !e.target.closest('.mxi')) sw = { x: e.clientX };
  });
  el.addEventListener('pointermove', (e) => {
    if (drag && e.pointerId === drag.id) { setFrom(drag, e.clientY); return; }
    // шире экрана — панель листается; закрывает смахивание вправо только от левого края ленты
    if (sw && e.clientX - sw.x > 40) { const p = el.querySelector('.mxp'); sw = null; if (p.scrollLeft <= 0) setOpen(false); }
  });
  el.addEventListener('pointerup', () => { drag = null; sw = null; });
  // на телефоне лента листается сама (браузер забирает жест), поэтому закрытие смахиванием — по касаниям:
  // смахнули вправо, начав у левого края ленты, — микшер закрывается
  let tsw = null;
  el.addEventListener('touchstart', (e) => {
    const p = el.querySelector('.mxp'), x = e.touches[0];
    tsw = p.contains(e.target) && !e.target.closest('.mxt') && e.touches.length === 1 ? { x: x.clientX, y: x.clientY, edge: p.scrollLeft <= 0 } : null;
  }, { passive: true });
  el.addEventListener('touchend', (e) => {
    const x = e.changedTouches[0];
    if (tsw && tsw.edge && x.clientX - tsw.x > 60 && Math.abs(x.clientY - tsw.y) < 60) setOpen(false);
    tsw = null;
  }, { passive: true });
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-mxprof]')) { import('./profiles.js').then((m) => m.profilesSheet(app, () => render())); return; }
    if (e.target.closest('[data-mxscn]')) { import('./scenes.js').then((m) => m.scenesSheet(app, () => render())); return; }
    const fxb = e.target.closest('[data-fx]');
    if (fxb) { openFx(app, fxb.dataset.fx); return; }
    const b = e.target.closest('[data-mute]');
    if (!b) return;
    mixer.toggleMute(b.dataset.mute);
    render();
  });
  el.addEventListener('keydown', (e) => {
    const tr = e.target.closest('.mxt');
    if (!tr) return;
    const k = tr.parentNode.dataset.k;
    let v = raw(k);
    // как у ползунка по WAI-ARIA: стрелки — шаг, PageUp/PageDown — крупный шаг, Home/End — край
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') v += 0.05;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') v -= 0.05;
    else if (e.key === 'PageUp') v += 0.2;
    else if (e.key === 'PageDown') v -= 0.2;
    else if (e.key === 'Home') v = 0;
    else if (e.key === 'End') v = MIX_MAX;
    else return;
    e.preventDefault();
    mixer.set(k, v);
    render();
    el.querySelector('.mxf[data-k="' + k + '"] .mxt').focus();
  });
  // удержать значок источника — эффекты этой шины (как кнопка над ползунком)
  onHold(el, '.mxi[data-mute]', (b) => openFx(app, b.dataset.mute));
  mixer.subscribe(() => { if (!open) return; SRC.forEach(([k]) => { const x = el.querySelector('.mxx[data-fx="' + k + '"]'); if (x) x.classList.toggle('on', mixer.fxActive(k)); }); });
  document.addEventListener('pointerdown', (e) => { if (open && !el.contains(e.target)) setOpen(false); }, true);
  setInterval(tick, 350);
  { const m = app.audio.load; if (m) m.subscribe(showLoad); }
  app.openMixer = () => setOpen(true);
  return { render };
}
