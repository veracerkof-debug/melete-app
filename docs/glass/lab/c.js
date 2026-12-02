// Вариант C — слоистый CSS без фильтров (ни backdrop-filter, ни SVG). Слои внутри каждого стекла:
//  ring — копия обоев (background-size ×(1+0.28·s) вокруг центра элемента, непрозрачная) — «сползание фона у кромки из глубины»;
//  core — копия обоев ×(1+0.05..0.1) с мягкой маской по краям (feather) — линза тела, поверх ring, шов скрыт маской;
//  tint — молочная заливка + диагональный свет + радиальный блик (mix-blend-mode);
//  rim — conic-gradient кромка (светлее сверху-слева, второй свет снизу-справа) через маску padding-box/border-box;
//  fr — ложная дисперсия (розовая/голубая 1 px-окантовка); in — inset-тени (внутренняя тень, внутреннее свечение).
// Копия обоев смещена так, чтобы точка обоев под центром элемента осталась в центре: bg-position = (w/2 − cx·k, h/2 − cy·k).
import { SHAPES, W, H, params, opts, initScene, startDriver, listenParams } from './common.js';
const scene = initScene(), els = [];
const st = document.createElement('style'); st.textContent = `
.cg{position:absolute;overflow:hidden;z-index:2;border-radius:var(--r);left:var(--x);top:var(--y);width:var(--w);height:var(--h);transition:transform .18s;
  box-shadow:0 8px 22px rgba(20,60,72,.22);isolation:isolate;transform:translate3d(0,var(--dy,0px),0)}
.cg>i{position:absolute;display:block;pointer-events:none;border-radius:inherit}
.cg .ring{inset:0;background:url(wallpaper.jpg) no-repeat;background-size:calc(${W}px*var(--kr)) calc(${H}px*var(--kr));
  background-position:calc(var(--w)/2 - var(--cx)*var(--kr)) calc(var(--h)/2 - var(--cy)*var(--kr))}
.cg .core{inset:var(--bz);border-radius:calc(var(--r) - var(--bz) + 6px);background:url(wallpaper.jpg) no-repeat;background-size:calc(${W}px*var(--kc)) calc(${H}px*var(--kc));
  background-position:calc((var(--w) - 2*var(--bz))/2 - var(--cx)*var(--kc)) calc((var(--h) - 2*var(--bz))/2 - var(--cy)*var(--kc));
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 calc(var(--bz)*.8),#000 calc(100% - var(--bz)*.8),transparent),linear-gradient(0deg,transparent,#000 calc(var(--bz)*.8),#000 calc(100% - var(--bz)*.8),transparent);
  -webkit-mask-composite:source-in;mask-composite:intersect}
.cg .tint{inset:0;background:radial-gradient(120% 90% at 12% 0%,rgba(255,255,255,calc(.42*var(--li))),transparent 55%),linear-gradient(135deg,rgba(255,255,255,calc(.18*var(--li))),rgba(255,255,255,.03) 55%,rgba(255,255,255,calc(.10*var(--li))));mix-blend-mode:soft-light}
.cg .tint2{inset:0;background:rgba(255,255,255,.07)}
.cg .rim{inset:0;border:1.6px solid transparent;opacity:var(--li);
  background:conic-gradient(from 0deg,rgba(255,255,255,.5) 0deg,rgba(255,255,255,.12) 45deg,rgba(255,255,255,.2) 100deg,rgba(255,255,255,.7) 135deg,rgba(255,255,255,.12) 175deg,rgba(255,255,255,.2) 255deg,rgba(255,255,255,1) 315deg,rgba(255,255,255,.5) 360deg) border-box;
  -webkit-mask:linear-gradient(#000 0 0) padding-box,linear-gradient(#000 0 0) border-box;-webkit-mask-composite:xor;mask-composite:exclude}
.cg .fr{inset:0;box-shadow:inset 1.4px 1.4px 0 rgba(255,70,130,calc(.22*var(--ca))),inset -1.4px -1.4px 0 rgba(60,200,255,calc(.28*var(--ca)))}
.cg .in{inset:0;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14),inset 3px 4px 7px -3px rgba(255,255,255,calc(.9*var(--li))),inset -4px -5px 10px -4px rgba(15,55,66,.38),inset 0 0 18px rgba(255,255,255,calc(.2*var(--li)))}
.cg:active{transform:translate3d(0,var(--dy,0px),0) scale(.97)}
`; document.head.appendChild(st);
const bzOf = (s) => Math.min(s.id === 'card' || s.id === 'pill' ? 18 : 12, Math.min(s.w, s.h) * 0.3);
function setVars(el, s, p) {
  const k = el.style; k.setProperty('--bz', bzOf(s) * (0.6 + 0.4 * p.s) + 'px');
  k.setProperty('--kr', (1 + 0.30 * p.s).toFixed(3)); k.setProperty('--kc', (1 + 0.14 * p.body * (0.5 + p.s * 0.5)).toFixed(3));
  k.setProperty('--li', p.light); k.setProperty('--ca', p.ca * 2);
}
function make() {
  for (const s of SHAPES) {
    const el = document.createElement('div'); el.className = 'cg';
    const k = el.style; k.setProperty('--x', s.x + 'px'); k.setProperty('--y', s.y + 'px'); k.setProperty('--w', s.w + 'px'); k.setProperty('--h', s.h + 'px'); k.setProperty('--r', s.r + 'px');
    k.setProperty('--cx', s.x + s.w / 2 + 'px'); k.setProperty('--cy', s.y + s.h / 2 + 'px');
    el.innerHTML = '<i class=ring></i><i class=core></i><i class=tint2></i><i class=tint></i><i class=fr></i><i class=rim></i><i class=in></i>';
    scene.stage.appendChild(el); els.push([el, s]); setVars(el, s, params);
  }
}
// move: копия обоев должна оставаться на месте обоев → обновляем --cy на каждый кадр (это стоимость варианта C при движении стекла)
if (!opts.off) make();
window.__ready = true;
startDriver(scene, { move: (dy) => { for (const [el, s] of els) { el.style.setProperty('--dy', dy + 'px'); el.style.setProperty('--cy', s.y + s.h / 2 + dy + 'px'); } } });
listenParams((p) => { window.genMs = 0; for (const [el, s] of els) setVars(el, s, p); });
