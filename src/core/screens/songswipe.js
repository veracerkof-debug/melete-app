// Смахивание строки песни, как в «Почте» iOS (разбор экранов, принцип 8; 14.12.2026), — ускоритель, меню удержания остаётся.
// Вправо — частое действие «В сет-лист» (тот же код, что пункт меню удержания); влево — строка уезжает и открывает
// красную кнопку «Удалить» (удаление — тем же подтверждением, что в меню: отмены удаления песни в приложении нет).
// Защита от случайного: только телефон, только строки списка (не выбор нескольких), не у краёв экрана (край — «Назад» системы),
// жест берётся после 10 px почти горизонтального хода (swipe() из ui/gestures.js), вертикальное движение — прокрутка
// (строка — touch-action: pan-y; браузер, начав прокрутку, отменяет жест). Открытую кнопку закрывают касание мимо,
// прокрутка и смахивание назад. Один раз на корневой элемент: bindSongSwipes(main, { on, toSet, del }).
import { swipe } from '../../ui/gestures.js';
import { buzz } from '../../ui/hold.js';
import { t } from '../../i18n/index.js';
import { esc } from '../../ui/index.js';
import { log } from '../log.js';

export const SW = { open: 88, edge: 24, min: 64, ms: 1500 }; // ширина кнопки «Удалить», поле «Назад» у краёв, порог действия (px), время жеста (мс)
const ROW = '.slist > button.stile3[data-song]';

// → что сделать, когда палец отпущен: 'set' (в сет-лист), 'open' (открыть «Удалить»), 'close'.
// dx — итоговый сдвиг пальца; base — строка уже была открыта; fired — swipe() засчитал быстрое смахивание ('l' | 'r' | '')
export function settle(dx, base, fired, o = SW) {
  if (base) return dx < 0 ? 'open' : 'close'; // открытая строка: влево — остаётся, вправо — закрыть, без действия
  if (fired === 'r' && dx >= o.min) return 'set';
  if (fired === 'l' || dx <= -o.open / 2) return 'open'; // медленно увели за половину кнопки — тоже открыть
  return 'close';
}

export function bindSongSwipes(root, { on, toSet, del }) {
  let row = null, bg = null, base = false, dx = 0, fired = '', opened = null, lastSw = 0;
  const shift = (r, x, anim) => { r.classList.toggle('swanim', !!anim); r.style.transform = x ? 'translateX(' + x + 'px)' : ''; };
  // подложка под строкой: слева — «В сет-лист» (цвет темы), справа — красная кнопка «Удалить»
  const under = (r) => {
    const list = r.parentElement;
    let b = list.querySelector(':scope > .swbg[data-for="' + CSS.escape(r.dataset.song) + '"]');
    if (!b) {
      b = document.createElement('div');
      b.className = 'swbg'; b.dataset.for = r.dataset.song;
      b.innerHTML = '<span class="swset" aria-hidden="true">' + esc(t('songs.swSet')) + '</span><button type="button" class="swdel" data-swdel tabindex="-1">' + esc(t('song.delYes')) + '</button>';
      list.insertBefore(b, r);
    }
    b.style.top = r.offsetTop + 'px'; b.style.height = r.offsetHeight + 'px'; b.style.left = r.offsetLeft + 'px'; b.style.width = r.offsetWidth + 'px';
    return b;
  };
  const drop = (r, b) => { if (r) { shift(r, 0, true); r.classList.remove('swing', 'swopen'); setTimeout(() => { if (!r.classList.contains('swing') && !r.classList.contains('swopen') && b && b.isConnected) b.remove(); }, 220); } else if (b) b.remove(); };
  const close = () => { const o = opened; opened = null; if (o && o.r.isConnected) drop(o.r, o.b); };
  swipe(root, {
    min: SW.min, ms: SW.ms,
    ok: (e) => {
      row = null;
      const r = e.target.closest && e.target.closest(ROW);
      if (!r || !on() || e.clientX < SW.edge || e.clientX > innerWidth - SW.edge || document.querySelector('.hmenu')) return false;
      if (opened && opened.r !== r) close(); // другая строка — прежняя закрывается
      row = r; base = !!(opened && opened.r === r); dx = 0; fired = '';
      return true;
    },
    live: (x) => {
      if (!row || !row.isConnected) return;
      dx = x;
      if (!bg) { bg = under(row); row.classList.add('swing'); }
      const pos = Math.max(-SW.open * 1.6, Math.min(base ? 0 : SW.open * 1.6, (base ? -SW.open : 0) + x)); // открытую строку вправо — только закрыть
      bg.classList.toggle('r', pos > 0); bg.classList.toggle('arm', pos >= SW.min);
      shift(row, pos, false);
    },
    rest: () => setTimeout(() => { // swipe() зовёт rest раньше left/right: решение — после них
      const r = row, b = bg; row = null; bg = null;
      if (!r || !b) return;
      lastSw = performance.now();
      r.classList.remove('swing');
      const what = settle(dx, base, fired);
      if (what === 'open') { shift(r, -SW.open, true); r.classList.add('swopen'); b.classList.remove('r', 'arm'); opened = { r, b }; buzz(); return; }
      if (opened && opened.r === r) opened = null;
      drop(r, b);
      if (what === 'set') { buzz(); log('songs', 'смахнули вправо: в сет-лист «' + r.dataset.song + '»'); toSet(r.dataset.song, r); }
    }, 0),
    left: () => { fired = 'l'; },
    right: () => { fired = 'r'; },
  });
  // касание после смахивания не открывает занятие; при открытой кнопке касание мимо только закрывает её (как в «Почте»)
  let shut = 0;
  root.addEventListener('pointerdown', (e) => { if (opened && !(e.target.closest && e.target.closest('[data-swdel]'))) { shut = performance.now(); if (!opened.r.contains(e.target)) close(); } }, true);
  root.addEventListener('click', (e) => {
    const d = e.target.closest && e.target.closest('[data-swdel]');
    if (d) { e.preventDefault(); e.stopPropagation(); const id = d.parentElement.dataset.for; close(); log('songs', 'смахнули влево: «Удалить» «' + id + '»'); del(id); return; }
    const inRow = e.target.closest && e.target.closest(ROW), now = performance.now();
    if (inRow && (now - lastSw < 400 || now - shut < 700)) { e.preventDefault(); e.stopPropagation(); if (opened && opened.r === inRow) close(); }
  }, true);
  addEventListener('scroll', () => { if (opened) close(); }, { passive: true });
}
