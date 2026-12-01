// «Жидкое стекло» — органы управления: подвижная пилюля сегментов и доля заливки ползунков (см. docs/glass/00-concept.md).
// Работает только при html[data-glass]; при выключении стекла всё убирается. Сегменты перерисовываются render() —
// наблюдатель один, на документ, пилюля вставляется заново, если её нет.
let mo = null, raf = 0;

const pct = (r) => {
  const min = +r.min || 0, max = r.max === '' ? 100 : +r.max || 100;
  return max > min ? Math.max(0, Math.min(100, ((+r.value - min) / (max - min)) * 100)) : 0;
};
const rangeSync = (r) => { try { r.style.setProperty('--p', pct(r).toFixed(1) + '%'); } catch { /* нет стиля — заливки не будет */ } };

function segSync(seg) {
  const b = seg.querySelector(':scope > button[aria-pressed="true"]');
  let p = seg.querySelector(':scope > .glpill');
  if (!p) { p = document.createElement('i'); p.className = 'glpill'; p.setAttribute('aria-hidden', 'true'); seg.insertBefore(p, seg.firstChild); seg.classList.add('glp'); }
  if (!b || !b.offsetWidth) { p.classList.remove('on'); return; }
  const first = !p.classList.contains('on');
  if (first) p.classList.remove('mv');
  p.style.width = b.offsetWidth + 'px'; p.style.height = b.offsetHeight + 'px';
  p.style.transform = 'translate(' + b.offsetLeft + 'px,' + b.offsetTop + 'px)';
  p.classList.add('on');
  if (first) requestAnimationFrame(() => requestAnimationFrame(() => p.classList.add('mv')));
}

function pass() {
  raf = 0;
  if (!document.documentElement.hasAttribute('data-glass')) return;
  document.querySelectorAll('.seg').forEach(segSync);
  document.querySelectorAll('input[type="range"]').forEach(rangeSync);
}
const later = () => { if (!raf) raf = requestAnimationFrame(pass); };
const onInput = (e) => { const t = e.target; if (t && t.matches && t.matches('input[type="range"]')) rangeSync(t); };

function off() {
  if (mo) { mo.disconnect(); mo = null; }
  document.removeEventListener('input', onInput, true);
  document.removeEventListener('pointerdown', later, true);
  window.removeEventListener('resize', later);
  document.querySelectorAll('.seg > .glpill').forEach((p) => p.remove());
  document.querySelectorAll('.seg.glp').forEach((s) => s.classList.remove('glp'));
  document.querySelectorAll('input[type="range"][style*="--p"]').forEach((r) => r.style.removeProperty('--p'));
}
function on() {
  if (mo) return;
  mo = new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === 'attributes' || [...m.addedNodes].some((n) => n.nodeType === 1 && !(n.classList && n.classList.contains('glpill')))) { later(); return; }
    }
  });
  mo.observe(document.body || document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'value'] });
  document.addEventListener('input', onInput, true);
  document.addEventListener('pointerdown', later, true);
  window.addEventListener('resize', later);
  later();
}
function sync() { document.documentElement.hasAttribute('data-glass') ? on() : off(); }

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && typeof MutationObserver !== 'undefined' && document.documentElement) {
  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-glass'] });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync); else sync();
}
export {};
