// Полоса быстрого перехода в списке песен (макет «Библиотека песен»): буквы А–Я или цветные метки разделов-тегов.
// Ведёшь пальцем по полосе — список прокручивается к разделу, рядом с пальцем — пузырь с названием; пустые буквы бледные.
// Полоса — слева с отступом от края экрана (край — системный жест «Назад»), data-noswipe: смахивание вкладок её не берёт.
// Только показ и жест; разделы считает songgroups.js. Один раз на документ: bindRail(root, getView).
import { log } from '../log.js';

const TOP = 4; // отступ раздела под верхним краем при переходе, px
let bound = false, cur = '', drag = false, raf = 0;

const rails = (root) => root.querySelector('.arail');
const heads = (root) => [...root.querySelectorAll('.slhd[data-g]')];

// Полоса держится в окне: сверху — у списка (пока шапка на экране), потом у верхнего края; снизу — над панелью вкладок
export function layoutRail(root) {
  const r = rails(root); if (!r) return;
  const list = root.querySelector('.slist'); if (!list) return;
  const top = Math.max(8, list.getBoundingClientRect().top), tb = document.querySelector('.tabbar');
  const bottom = tb && getComputedStyle(tb).display !== 'none' ? Math.max(0, window.innerHeight - tb.getBoundingClientRect().top) : 0;
  r.style.top = top + 'px';
  r.style.left = Math.max(12, Math.round(list.getBoundingClientRect().left) - 4) + 'px'; // на планшете и в альбомной — у самого списка, не у края окна
  r.style.height = Math.max(96, window.innerHeight - top - bottom - 8) + 'px';
}

// Подсветить текущий раздел (тот, что сейчас под верхним краем)
function mark(root, key) {
  if (key === cur) return;
  cur = key;
  const r = rails(root); if (!r) return;
  r.querySelectorAll('[data-k]').forEach((x) => x.classList.toggle('on', x.dataset.k === key));
}
function follow(root) {
  const hs = heads(root); if (!hs.length) return;
  let k = hs[0].dataset.g;
  for (const h of hs) { if (h.getBoundingClientRect().top <= TOP + 40) k = h.dataset.g; else break; }
  mark(root, k);
}

// Прокрутить к разделу; ещё не выведенные порции длинного списка (слабые устройства) подгружаются по пути
function jump(root, getView, key) {
  let el = root.querySelector('.slhd[data-g="' + CSS.escape(key) + '"]');
  if (!el) {
    const v = getView();
    if (v && v.loadRest) { try { v.loadRest(); } catch (e) { log('songs', 'полоса букв: догрузка списка не удалась — ' + (e && e.message), 'w'); } }
    el = root.querySelector('.slhd[data-g="' + CSS.escape(key) + '"]');
  }
  if (!el) return;
  // заголовки «липкие»: пройденные стоят у верхнего края, их замер врёт — меряем место в потоке без липкости
  el.style.position = 'static';
  const y0 = el.getBoundingClientRect().top + window.scrollY;
  el.style.position = '';
  window.scrollTo({ top: Math.max(0, y0 - TOP), behavior: 'auto' });
}

export function bindRail(root, getView) {
  if (bound) return; bound = true;
  const at = (e) => {
    const r = rails(root); if (!r) return;
    const b = r.getBoundingClientRect(), keys = [...r.querySelectorAll('[data-k]')];
    if (!keys.length) return;
    const y = Math.max(b.top, Math.min(b.bottom - 1, e.clientY));
    // метка под пальцем; пустая — ближайшая с песнями
    const i = Math.max(0, Math.min(keys.length - 1, Math.floor(((y - b.top) / b.height) * keys.length)));
    let j = -1;
    for (let d = 0; d < keys.length && j < 0; d++) for (const q of [i - d, i + d]) if (q >= 0 && q < keys.length && keys[q].classList.contains('has')) { j = q; break; }
    if (j < 0) return;
    const el = keys[j], key = el.dataset.k;
    const bub = root.querySelector('.abub');
    if (bub) { bub.hidden = false; bub.textContent = el.dataset.t || el.textContent; bub.style.top = Math.max(b.top + 30, Math.min(b.bottom - 30, y)) + 'px'; }
    if (key !== cur) { mark(root, key); jump(root, getView, key); }
  };
  root.addEventListener('pointerdown', (e) => {
    const r = e.target.closest && e.target.closest('.arail'); if (!r) return;
    drag = true; cur = '';
    try { r.setPointerCapture(e.pointerId); } catch { /* старый WebView — жест всё равно идёт по событиям документа */ }
    e.preventDefault(); at(e);
  });
  root.addEventListener('pointermove', (e) => { if (drag) { e.preventDefault(); at(e); } });
  const end = () => { if (!drag) return; drag = false; const b = root.querySelector('.abub'); if (b) b.hidden = true; layoutRail(root); follow(root); };
  root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
  // пока ведёте пальцем, полоса стоит на месте
  const onScroll = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; if (!rails(root) || drag) return; layoutRail(root); follow(root); }); };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
}

// После каждой перерисовки списка
export function railRendered(root) { cur = ''; layoutRail(root); follow(root); }
