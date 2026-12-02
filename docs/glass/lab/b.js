// Вариант B — WebGL2: один <canvas> над обоями, под значками. Один instanced-вызов рисует квады всех стёкол (uniform-массив до 12).
// Шейдер: SDF скруглённого прямоугольника → нормаль (выпуклый squircle-профиль) → преломление Снеллиуса (три ior = дисперсия) по ТЕКСТУРЕ обоев
// (+ текстура списка со смещением прокрутки) → лёгкий блюр (5 сэмплов на канал) → Френель, два направленных блика, тонкая линия кромки, внутренняя тень.
// Касание: упругость (rect ×1.045), рябь, блеск. Перерисовка только при изменении (касание, прокрутка, движение).
import { SHAPES, W, H, DPR, params, opts, initScene, startDriver, listenParams } from './common.js';
const scene = initScene(), N = SHAPES.length;
const cv = document.createElement('canvas'); cv.id = 'gl';
cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
cv.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;z-index:2;pointer-events:none`;
scene.stage.insertBefore(cv, scene.icons);
let gl, prog, u = {}, texW, texC, alive = false, dirty = true, lost = false;
const state = SHAPES.map((s) => ({ ...s, press: 0, pv: 0, tgt: 0, rip: 0, dy: 0 })); let touch = [0, 0], scrollY = 0;

const VS = `#version 300 es
precision highp float; uniform vec4 uRect[12]; uniform vec2 uRes; out vec2 vPos; flat out int vIdx;
void main(){ vec4 R=uRect[gl_InstanceID]; vec2 c=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));
  float m=24.0; vec2 p=R.xy-m+c*(R.zw+2.0*m); vPos=p; vIdx=gl_InstanceID; gl_Position=vec4(p/uRes*2.0-1.0,0,1)*vec4(1,-1,1,1); }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uWall, uCont; uniform vec2 uRes, uContSize, uTouch; uniform vec4 uRect[12], uMeta[12]; uniform vec4 uP, uP2; uniform float uScroll, uHasCont;
in vec2 vPos; flat in int vIdx; out vec4 o;
float sdR(vec2 q, vec2 hs, float r){ vec2 d=abs(q)-hs+r; return length(max(d,0.0))+min(max(d.x,d.y),0.0)-r; }
vec3 scene(vec2 p){ vec3 c=texture(uWall,p/uRes).rgb;
  if(uHasCont>0.5){ vec2 cp=vec2(p.x,p.y+uScroll); if(cp.y>0.0&&cp.y<uContSize.y){ vec4 t=texture(uCont,cp/uContSize); c=mix(c,t.rgb,t.a);} } return c; }
float prof(float t){ return pow(1.0-pow(1.0-t,4.0),0.25); }
vec3 blur(vec2 p,float b){ vec3 c=scene(p)*0.36; c+=0.16*(scene(p+vec2(b,0))+scene(p-vec2(b,0))+scene(p+vec2(0,b))+scene(p-vec2(0,b))); return c; }
void main(){
  vec4 R=uRect[vIdx], M=uMeta[vIdx]; float press=M.y, S=uP2.x;
  vec2 c=R.xy+R.zw*0.5, hs=R.zw*0.5*(1.0+0.045*press); float rad=M.x*(1.0+0.045*press);
  vec2 q=vPos-c; float sd=sdR(q,hs,rad);
  float shA=0.26*uP2.w*smoothstep(16.0,0.0,sdR(q-vec2(0.0,7.0),hs,rad));
  vec4 sh=vec4(vec3(0.05,0.16,0.2)*shA,shA);
  if(sd>1.0){ o=sh; return; }
  float aa=clamp(0.5-sd,0.0,1.0);
  float bez=min(uP.y,min(hs.x,hs.y)*0.8), d=-sd, t=clamp(d/bez,0.0,1.0);
  // нормаль: внешняя 2D-нормаль из SDF + наклон по профилю высоты
  vec2 e=vec2(0.75,0.0); vec2 n2=normalize(vec2(sdR(q+e.xy,hs,rad)-sdR(q-e.xy,hs,rad), sdR(q+e.yx,hs,rad)-sdR(q-e.yx,hs,rad))+1e-5);
  float T=uP.y*0.9, dt=0.02, slope=(prof(min(1.0,t+dt))-prof(max(0.0,t-dt)))/(2.0*dt)*T/bez*step(d,bez);
  slope=min(slope,6.0);
  vec3 N=normalize(vec3(n2*slope,1.0));
  float depthBelow=T*(0.55+prof(t));
  vec2 body=-q*0.075*uP2.y;
  // рябь от касания
  vec2 rp=vec2(0.0); float sheen=0.0;
  if(M.z>0.0){ vec2 dv=vPos-uTouch; float rr=length(dv); float w=sin(rr*0.28-M.z*16.0)*exp(-rr*0.02)*exp(-M.z*2.6); rp=dv/(rr+1e-3)*w*5.0*S; sheen=w*0.06; }
  vec3 I=vec3(0,0,-1); float iorG=uP.x, dca=0.06*uP.z;
  vec3 Rr=refract(I,N,1.0/(iorG-dca)), Rg=refract(I,N,1.0/iorG), Rb=refract(I,N,1.0/(iorG+dca*1.6));
  vec2 dr=Rr.xy/-Rr.z*depthBelow*S, dg=Rg.xy/-Rg.z*depthBelow*S, db=Rb.xy/-Rb.z*depthBelow*S;
  // в профиле выпуклой линзы луч смещается внутрь: refract даёт знак от нормали (наружу) → берём внутрь явно
  vec2 bl=vec2(uP.w);
  vec3 col=vec3(blur(vPos+dr+body*S+rp,uP.w).r, blur(vPos+dg+body*S+rp,uP.w).g, blur(vPos+db+body*S+rp,uP.w).b);
  col=mix(col,vec3(1.0),0.07);
  float lum=dot(col,vec3(0.3,0.59,0.11)); col=mix(vec3(lum),col,1.2)*1.03;
  // Френель + отражение среды
  vec3 Rf=reflect(I,N); float F=pow(1.0-N.z,2.6); vec3 env=mix(vec3(0.82,0.92,0.95),vec3(1.0,0.96,0.9),0.5+0.5*Rf.x);
  col+=env*F*0.55*uP2.z;
  // два направленных блика: свет сверху-слева и слабый противоположный
  vec3 V=vec3(0,0,1), L1=normalize(vec3(-0.55,-0.65,0.45)), L2=normalize(vec3(0.55,0.65,0.4));
  float s1=pow(max(dot(N,normalize(L1+V)),0.0),50.0), s2=pow(max(dot(N,normalize(L2+V)),0.0),40.0);
  col+=vec3(1.0)*(s1*1.5+s2*0.7)*uP2.z*step(d,bez*1.2);
  // тонкая линия кромки (ярче со стороны света)
  float kl=dot(n2,normalize(vec2(-0.6,-0.8))); float line=exp(-pow((d-0.9)/0.75,2.0));
  col+=vec3(1.0)*line*(0.18+0.6*max(kl,0.0)+0.25*max(-kl,0.0))*uP2.z;
  // внутреннее свечение и внутренняя тень на тёмной стороне
  col+=0.10*pow(1.0-t,2.5)*uP2.z; col*=1.0-0.26*pow(max(0.0,1.0-d/(bez*1.3)),1.4)*max(-kl,0.0);
  col+=sheen+0.05*press;
  vec4 gcol=vec4(col,1.0);
  o=vec4(gcol.rgb*aa+sh.rgb*(1.0-aa), aa+sh.a*(1.0-aa));
}`;
function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
function tex(src, mip) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
let wallImg = null;
function init() {
  gl = cv.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: 'high-performance' });
  if (!gl) { fallback('нет WebGL2'); return; }
  prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog); for (const k of ['uRect', 'uMeta', 'uRes', 'uContSize', 'uTouch', 'uP', 'uP2', 'uScroll', 'uHasCont', 'uWall', 'uCont']) u[k] = gl.getUniformLocation(prog, k);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
  gl.activeTexture(gl.TEXTURE0); texW = tex(wallImg, true); gl.uniform1i(u.uWall, 0);
  gl.activeTexture(gl.TEXTURE1); texC = scene.content ? tex(scene.content, false) : tex(new ImageData(1, 1), false); gl.uniform1i(u.uCont, 1);
  gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uHasCont, scene.content ? 1 : 0); gl.uniform2f(u.uContSize, W, scene.content ? scene.content.height / DPR : 1);
  alive = true; dirty = true; cv.style.opacity = 1; draw();
}
const fbEls = [];
function fallback(why) { alive = false; console.log('B fallback:', why); document.body.setAttribute('data-fallback', why); cv.style.display = 'none'; for (const s of SHAPES) { const d = document.createElement('div'); d.style.cssText = `position:absolute;left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px;border-radius:${s.r}px;background:rgba(255,255,255,.25);backdrop-filter:blur(12px);z-index:2;box-shadow:inset 0 0 0 1px rgba(255,255,255,.5)`; scene.stage.appendChild(d); fbEls.push(d); } }
function draw() {
  if (!alive || lost) return; dirty = false;
  const t0 = performance.now(); const rect = new Float32Array(48), meta = new Float32Array(48);
  state.forEach((s, i) => { rect.set([s.x, s.y + s.dy, s.w, s.h], i * 4); meta.set([s.r, s.press, s.rip, 0], i * 4); });
  gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform4fv(u.uRect, rect); gl.uniform4fv(u.uMeta, meta); gl.uniform2f(u.uTouch, touch[0], touch[1]); gl.uniform1f(u.uScroll, scrollY);
  gl.uniform4f(u.uP, 1.5, 26, params.ca, Math.max(0.4, params.blur * 0.6)); gl.uniform4f(u.uP2, params.s, params.body, params.light, 1);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N);
  window.cpuMs = performance.now() - t0;
}
// касание: пружина press → 1, отпускание → рябь
let anim = 0;
function loop(t) { anim = 0; let busy = false;
  for (const s of state) { const k = 0.28; s.pv += (s.tgt - s.press) * k; s.pv *= 0.62; s.press += s.pv; if (Math.abs(s.pv) > 0.002 || Math.abs(s.tgt - s.press) > 0.003) busy = true; else s.press = s.tgt;
    if (s.rip > 0) { s.rip += 1 / 60; if (s.rip > 1.6) s.rip = 0; else busy = true; } }
  draw(); if (busy) anim = requestAnimationFrame(loop); }
const kick = () => { if (!anim) anim = requestAnimationFrame(loop); };
function hit(x, y) { return state.find((s) => x >= s.x && x <= s.x + s.w && y >= s.y + s.dy && y <= s.y + s.dy + s.h); }
let cur = null;
scene.stage.addEventListener('pointerdown', (e) => { const r = scene.stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; touch = [x, y]; cur = hit(x, y); if (cur) { cur.tgt = 1; cur.rip = 0.001; } kick(); });
const rel = () => { if (cur) { cur.tgt = 0; cur = null; kick(); } }; ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => scene.stage.addEventListener(n, rel));
scene.stage.addEventListener('pointermove', (e) => { if (!cur) return; const r = scene.stage.getBoundingClientRect(); touch = [e.clientX - r.left, e.clientY - r.top]; kick(); });
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; alive = false; console.log('B: контекст потерян'); fallback('контекст потерян'); }, false);
cv.addEventListener('webglcontextrestored', () => { lost = false; fbEls.splice(0).forEach((d) => d.remove()); cv.style.display = ''; document.body.removeAttribute('data-fallback'); try { init(); console.log('B: контекст восстановлен, пересоздан'); } catch (e) { fallback('после восстановления: ' + e.message); } });
listenParams(() => { dirty = true; draw(); });
window.__loseContext = () => { const x = gl.getExtension('WEBGL_lose_context'); window.__lc = x; x && x.loseContext(); };
window.__restoreContext = () => window.__lc && window.__lc.restoreContext();
window.__draw = () => draw();
if (!opts.off) {
  const img = new Image(); img.onload = () => { wallImg = img; try { init(); } catch (e) { fallback('шейдер: ' + e.message); } window.__ready = true; }; img.src = 'wallpaper.jpg';
} else window.__ready = true;
startDriver(scene, { scroll: (y) => { scrollY = y; draw(); }, move: (dy) => { for (const s of state) s.dy = dy; draw(); } });
