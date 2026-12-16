// Полоска плеера (30.11.2026, слово автора): пока звучит запись из медиатеки (песня, минусовка), внизу — тонкая полоска:
// название, время, назад / пауза / вперёд, перемотка касанием по линии. Касание названия — открыть плеер,
// смахнуть вниз — убрать до следующего запуска. Окно плеера открыто — полоски нет (там то же самое крупнее).
// Состояние берёт у плеера через app.remote.audio (регистрируется при первом открытии плеера); сам плеер не грузит.
import { t } from '../i18n/index.js';
import { log } from './log.js';

const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const IC = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M6 5v14M19 5.5v13L9 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M18 5v14M5 5.5v13L15 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const clean = (n) => String(n || '').replace(/\.[a-z0-9]{2,5}$/i, '');

export function initNowPlaying(app) {
  const bar = document.createElement('div');
  bar.className = 'npbar'; bar.hidden = true;
  bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', t('np.aria'));
  bar.innerHTML = '<div class="npseek" role="slider" tabindex="0" aria-label="' + t('np.seek') + '" aria-valuemin="0"><i><b></b></i></div>' +
    '<div class="nprow"><button class="npti" type="button" data-np="open"><b></b><span class="num"></span></button>' +
    '<button class="npb" type="button" data-np="prev" aria-label="' + t('np.prev') + '">' + IC.prev + '</button>' +
    '<button class="npb npplay" type="button" data-np="play">' + IC.play + '</button>' +
    '<button class="npb" type="button" data-np="next" aria-label="' + t('np.next') + '">' + IC.next + '</button></div>';
  document.body.appendChild(bar);
  const q = (s) => bar.querySelector(s), title = q('.npti b'), time = q('.npti span'), fill = q('.npseek b'), seek = q('.npseek'), play = q('.npplay');
  let dismissed = false, armed = false, wasPlaying = false, lastId = null, drag = false, st = null, merged = null;

  const remote = () => (app.remote || {}).audio;
  const cmd = (c) => { const r = remote(); if (!r || !r.cmd) return; Promise.resolve(r.cmd(c)).catch((e) => log('плеер', 'полоска: команда ' + c.a + ' не удалась: ' + (e && e.message || e), 'w')); setTimeout(tick, 60); };

  // где стоять: в занятии — между окнами и лентой (окна уступают место), иначе — над вкладками
  function place() {
    const ses = document.querySelector('.session');
    if (ses) {
      const dock = ses.querySelector('.sdock');
      if (bar.parentNode !== ses || (dock && bar.nextSibling !== dock)) ses.insertBefore(bar, dock || null);
      bar.classList.add('npses'); bar.classList.remove('npfree');
    } else {
      if (bar.parentNode !== document.body) document.body.appendChild(bar);
      bar.classList.add('npfree'); bar.classList.remove('npses');
    }
  }

  function tick() {
    const r = remote();
    let s = null;
    try { s = r && r.state ? r.state() : null; } catch (e) { log('плеер', 'полоска: состояние недоступно: ' + (e && e.message || e), 'w'); }
    st = s;
    const doc = document.documentElement;
    const live = !!(s && s.id && !s.shown && !doc.classList.contains('desk'));
    if (s && s.id !== lastId) { lastId = s.id; dismissed = false; }
    if (s && s.playing && !wasPlaying) dismissed = false;
    wasPlaying = !!(s && s.playing);
    // «на взводе»: запись играла вне окна плеера — полоска остаётся и на паузе (там её и снимают); окно плеера открыто — взвод сброшен
    if (!s || !s.id || s.shown) armed = false; else if (s.playing) armed = true;
    let show = live && !dismissed && armed;
    // одна полоса «Сейчас» (14.12.2026): над вкладками уже стоит полоса занятия — запись живёт в ней (shell.js, .minibar.np),
    // своей полоски здесь нет. В самом занятии полоска плеера стоит, как раньше
    merged = show && doc.classList.contains('hasmini') && !document.querySelector('.session') ? { name: clean(s.name), playing: !!s.playing } : null;
    if (merged) show = false;
    if (bar.hidden === show) bar.hidden = !show;
    doc.classList.toggle('hasnp', show);
    if (!show) return;
    place();
    title.textContent = clean(s.name);
    time.textContent = fmt(s.pos) + ' / ' + fmt(s.dur);
    if (!drag) fill.style.width = (s.dur ? Math.min(100, (s.pos / s.dur) * 100) : 0) + '%';
    seek.setAttribute('aria-valuemax', String(Math.round(s.dur || 0))); seek.setAttribute('aria-valuenow', String(Math.round(s.pos || 0)));
    const lbl = t(s.playing ? 'np.pause' : 'np.play');
    if (play.getAttribute('aria-label') !== lbl) { play.setAttribute('aria-label', lbl); play.innerHTML = s.playing ? IC.pause : IC.play; }
    bar.classList.toggle('one', !(s.count > 1));
  }
  setInterval(() => { if (!document.hidden) tick(); }, 500);

  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-np]');
    if (!b) return;
    const k = b.dataset.np;
    if (k === 'play') cmd({ a: 'play' });
    else if (k === 'prev') cmd({ a: 'step', d: -1 });
    else if (k === 'next') cmd({ a: 'step', d: 1 });
    else if (k === 'open') { const f = app.openTool || app.showTool; if (f) f('audio'); }
  });

  // перемотка: касание или перетаскивание по линии
  const at = (e) => { const r = seek.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))); };
  seek.addEventListener('pointerdown', (e) => {
    if (!st || !st.dur) return;
    drag = true; seek.setPointerCapture(e.pointerId); fill.style.width = at(e) * 100 + '%'; time.textContent = fmt(at(e) * st.dur) + ' / ' + fmt(st.dur);
  });
  seek.addEventListener('pointermove', (e) => { if (drag && st) { fill.style.width = at(e) * 100 + '%'; time.textContent = fmt(at(e) * st.dur) + ' / ' + fmt(st.dur); } });
  const endSeek = (e, ok) => { if (!drag) return; drag = false; if (ok && st && st.dur) cmd({ a: 'seek', t: at(e) * st.dur }); };
  seek.addEventListener('pointerup', (e) => endSeek(e, true));
  seek.addEventListener('pointercancel', (e) => endSeek(e, false));
  seek.addEventListener('keydown', (e) => {
    if (!st) return;
    if (e.key === 'ArrowRight') { cmd({ a: 'seek', t: st.pos + 5 }); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { cmd({ a: 'seek', t: st.pos - 5 }); e.preventDefault(); }
  });

  // смахнуть вниз по полоске — убрать (звук не трогаем)
  let y0 = null, x0 = 0;
  const upSwipe = (e) => {
    removeEventListener('pointerup', upSwipe); removeEventListener('pointercancel', upSwipe);
    if (y0 == null) return;
    const dy = e.clientY - y0, dx = Math.abs(e.clientX - x0); y0 = null;
    if (e.type === 'pointerup' && dy > 36 && dx < dy) { dismissed = true; tick(); }
  };
  bar.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.npseek')) return;
    y0 = e.clientY; x0 = e.clientX;
    addEventListener('pointerup', upSwipe); addEventListener('pointercancel', upSwipe); // палец ушёл за полоску — всё равно конец жеста
  });
  app.nowPlaying = { tick, cmd, merged: () => merged };
}
