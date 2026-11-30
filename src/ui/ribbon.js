// Перенос инструментов на ленту и с ленты (слово автора 30.11.2026): удержать плитку или значок ленты, повести пальцем;
// отпустить над лентой — встанет туда, под пальцем (над лентой — вставка слева от значка); значок ленты, отпущенный вне ленты,
// убирается. Страница не прокручивается, пока значок поднят. Один жест на главной «Инструменты» и в «Ещё» на занятии.
// el — контейнер; опции: tile (селектор плитки, у неё data-mg), slot (селектор значка ленты, у него data-rs), rib (элемент ленты),
// pins() — ленту сейчас, max — предел, commit(next) — записать, done() — перерисовать, say(key) — сообщение ('full', 'last', 'out', g).
import { onHold } from './hold.js';

export function ribbonDrag(el, o) {
  const tile = o.tile || '.mtile[data-mg]', slot = o.slot || '.mrslot[data-rs]';
  let D = null, last = null;
  el.addEventListener('pointermove', (e) => { last = e; }, { passive: true });
  el.addEventListener('touchmove', (e) => { if (D) e.preventDefault(); }, { passive: false });
  const rib = () => el.querySelector('[data-rib]');
  const slots = () => [...el.querySelectorAll(slot)].filter((x) => x !== D.src);
  // куда встанет: над лентой — номер места среди значков без поднятого, иначе -1
  const spot = (x, y) => {
    const r = rib().getBoundingClientRect();
    if (y < r.top - 16 || y > r.bottom + 16 || x < r.left - 8 || x > r.right + 8) return -1;
    let i = 0;
    slots().forEach((b) => { const q = b.getBoundingClientRect(); if (x > q.left + q.width / 2) i++; });
    return i;
  };
  const mark = (i) => {
    const r = rib(), ss = slots();
    r.classList.toggle('over', i >= 0);
    el.querySelectorAll('.ins,.insend').forEach((b) => b.classList.remove('ins', 'insend'));
    if (i < 0) return;
    if (i < ss.length) ss[i].classList.add('ins'); else if (ss.length) ss[ss.length - 1].classList.add('insend');
  };
  onHold(el, tile + ', ' + slot, (b, e) => {
    const p = last && last.pointerId === e.pointerId ? last : e, r = b.getBoundingClientRect(), g = b.dataset.mg || b.dataset.rs;
    const ghost = b.cloneNode(true);
    ghost.removeAttribute('data-mg'); ghost.removeAttribute('data-rs'); ghost.removeAttribute('data-open-tool'); ghost.classList.add('mdrag');
    ghost.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
    document.body.appendChild(ghost);
    b.classList.add('held0');
    document.documentElement.classList.add('sorting');
    D = { moved: false, g, from: b.dataset.rs ? 'rib' : 'grid', src: b, ghost, id: e.pointerId, dx: p.clientX - r.left, dy: p.clientY - r.top, i: -1, x: p.clientX, y: p.clientY };
    document.addEventListener('pointermove', mv, { passive: false });
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
    mv(p);
  });
  function mv(e) {
    if (!D || e.pointerId !== D.id) return;
    e.preventDefault();
    D.x = e.clientX; D.y = e.clientY;
    D.ghost.style.transform = 'translate(' + (D.x - D.dx - parseFloat(D.ghost.style.left)) + 'px,' + (D.y - D.dy - parseFloat(D.ghost.style.top)) + 'px) scale(1.08)';
    if (Math.hypot(D.x - (D.sx ??= D.x), D.y - (D.sy ??= D.y)) > 8) D.moved = true;
    D.i = spot(D.x, D.y);
    mark(D.i);
  }
  function up(e) {
    if (!D || (e.pointerId !== undefined && e.pointerId !== D.id)) return;
    const d = D;
    D = null;
    document.removeEventListener('pointermove', mv);
    document.removeEventListener('pointerup', up);
    document.removeEventListener('pointercancel', up);
    document.documentElement.classList.remove('sorting');
    d.ghost.remove();
    d.src.classList.remove('held0');
    rib().classList.remove('over');
    el.querySelectorAll('.ins,.insend').forEach((b) => b.classList.remove('ins', 'insend'));
    const pins = o.pins(), rest = pins.filter((x) => x !== d.g);
    let next = null;
    if (e.type !== 'pointercancel') {
      if (d.i >= 0) {
        if (d.from === 'grid' && !pins.includes(d.g) && pins.length >= o.max) o.say('full');
        else { next = rest.slice(); next.splice(Math.min(d.i, next.length), 0, d.g); }
      } else if (d.from === 'rib') {
        if (pins.length <= (o.min ?? 1)) o.say('last'); else { next = rest; o.say('out', d.g); }
      }
    }
    if (!d.moved && o.still && e.type !== 'pointercancel') { o.still(d.src); return; }
    if (next && next.join() !== pins.join()) o.commit(next);
    o.done();
  }
}
