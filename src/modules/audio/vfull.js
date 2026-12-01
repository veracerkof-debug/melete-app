// Видео во весь экран: своё окно поверх всего, экран поворачивается в горизонталь, пульт гаснет через 3 с.
// Касание — пульт возвращается; двойное касание слева/справа — назад/вперёд на 5 с (жест, как в видеоплеерах);
// шкала — перетаскивание; скорость — тут же. Видеоэлемент тот же, что и в окне плеера (звук не прерывается).
import { orient } from '../../core/player.js';
import { log } from '../../core/log.js';

const IC = {
  x: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.8v14.4c0 .8.9 1.3 1.6.9l11.3-7.2c.6-.4.6-1.4 0-1.8L8.6 3.9C7.9 3.5 7 4 7 4.8z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4.2" height="14" rx="1.4"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.4"/></svg>',
  back5: '<svg viewBox="0 0 24 24"><path d="M12 4.5a7.5 7.5 0 1 1-7.5 7.5M12 4.5 9 2M12 4.5 9 7"/><text x="12.5" y="15.5" text-anchor="middle" style="font:700 7.5px var(--font);fill:currentColor;stroke:none">5</text></svg>',
  fwd5: '<svg viewBox="0 0 24 24"><path d="M12 4.5a7.5 7.5 0 1 0 7.5 7.5M12 4.5 15 2M12 4.5 9 7"/><text x="11.5" y="15.5" text-anchor="middle" style="font:700 7.5px var(--font);fill:currentColor;stroke:none">5</text></svg>',
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// o: { el, pl(), name, t(key), fmt(sec), rateTxt(), setRate(r), getRate(), nextRate(), toggle(), seek(sec), onClose() } → { close(), isOpen() }
export function openVideoFull(o) {
  const root = document.createElement('div');
  root.className = 'vfso';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', o.t('fullscreen'));
  const b = (x, ic, label, cls = '') => '<button class="vfb ' + cls + '" data-x="' + x + '" aria-label="' + esc(label) + '">' + ic + '</button>';
  root.innerHTML = '<div class="vfsv"></div><div class="vfsc on">' +
    '<div class="vfst">' + b('vfsx', IC.x, o.t('back')) + '<span class="vfsn">' + esc(o.name) + '</span></div>' +
    '<div class="vfsm">' + b('vfsb', IC.back5, o.t('back5')) + b('vfsp', IC.play, o.t('playPause'), 'big') + b('vfsf', IC.fwd5, o.t('fwd5')) + '</div>' +
    '<div class="vfsd"><span class="vfscur num">0:00</span><div class="vfsbar" role="slider" tabindex="0" aria-label="' + esc(o.t('seek')) + '"><i></i><b></b></div><span class="vfsdur num">0:00</span>' +
    '<span class="vfsrate">' + b('vfsr-', '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>', o.t('slower'), 'sm') + '<button class="vfb txt" data-x="vfsr1" aria-label="' + esc(o.t('rate1')) + '"></button>' +
    b('vfsr+', '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>', o.t('faster'), 'sm') + '</span></div></div>';
  document.body.appendChild(root);
  const el = o.el, ui = root.querySelector('.vfsc');
  root.querySelector('.vfsv').appendChild(el);
  let timer = 0, open = true, drag = false, lastTap = 0, lastSide = 0;
  const q = (s) => root.querySelector(s);

  const hideLater = () => { clearTimeout(timer); if (!o.pl().paused && !drag) timer = setTimeout(() => ui.classList.remove('on'), 3000); };
  const wake = () => { ui.classList.add('on'); hideLater(); };
  const paint = () => {
    const p = o.pl(), d = p.duration || 0, c = p.currentTime || 0, fr = d ? Math.min(1, c / d) : 0;
    q('.vfscur').textContent = o.fmt(c);
    q('.vfsdur').textContent = o.fmt(d);
    q('.vfsbar i').style.width = fr * 100 + '%';
    q('.vfsbar b').style.left = fr * 100 + '%';
    q('.vfsbar').setAttribute('aria-valuenow', Math.round(c));
    q('[data-x="vfsp"]').innerHTML = p.paused ? IC.play : IC.pause;
    q('[data-x="vfsr1"]').textContent = o.rateTxt();
    if (p.paused) { clearTimeout(timer); ui.classList.add('on'); }
  };
  const tick = setInterval(paint, 200);

  const frAt = (e) => { const r = q('.vfsbar').getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1))); };
  const bar = q('.vfsbar');
  bar.addEventListener('pointerdown', (e) => { drag = true; bar.setPointerCapture(e.pointerId); o.seek(frAt(e) * (o.pl().duration || 0)); paint(); wake(); });
  bar.addEventListener('pointermove', (e) => { if (drag) { o.seek(frAt(e) * (o.pl().duration || 0)); paint(); } });
  const up = () => { drag = false; hideLater(); };
  bar.addEventListener('pointerup', up);
  bar.addEventListener('pointercancel', up);
  bar.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') o.seek(o.pl().currentTime - 5); else if (e.key === 'ArrowRight') o.seek(o.pl().currentTime + 5); else return; paint(); wake(); });

  const close = () => {
    if (!open) return;
    open = false;
    clearInterval(tick); clearTimeout(timer);
    root.remove();
    orient('auto');
    log('видео', 'во весь экран: закрыто');
    o.onClose();
  };

  root.addEventListener('click', (e) => {
    const bt = e.target.closest('[data-x]');
    if (bt) {
      const x = bt.dataset.x;
      if (x === 'vfsx') return close();
      if (x === 'vfsp') o.toggle();
      else if (x === 'vfsb') o.seek(o.pl().currentTime - 5);
      else if (x === 'vfsf') o.seek(o.pl().currentTime + 5);
      else if (x === 'vfsr-') o.setRate(o.getRate() - 0.05);
      else if (x === 'vfsr+') o.setRate(o.getRate() + 0.05);
      else if (x === 'vfsr1') o.setRate(o.nextRate());
      paint(); wake();
      return;
    }
    if (e.target.closest('.vfsbar')) return;
    // касание картинки: двойное — на 5 с в сторону касания; одиночное — показать/спрятать пульт
    const now = Date.now(), side = e.clientX < innerWidth / 2 ? -1 : 1;
    if (now - lastTap < 320 && side === lastSide) {
      o.seek(o.pl().currentTime + side * 5); lastTap = 0; paint(); wake();
      return;
    }
    lastTap = now; lastSide = side;
    if (ui.classList.contains('on') && !o.pl().paused) { clearTimeout(timer); ui.classList.remove('on'); } else wake();
  });

  orient('landscape');
  log('видео', 'во весь экран: открыто, горизонтально, ' + o.name);
  paint(); hideLater();
  return { close, isOpen: () => open };
}
