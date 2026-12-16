// Тестовые обои для проверки стекла (docs/glass/00-concept.md, «Режимы и обои»): имитация того, что ставит хранилище обоев (core/wallpaper.js).
// applyWall(page, { wall: 'forest'|'sky'|'motley'|'dusk'|null, mode: 'clear'|'frost', dim, blur }) — атрибуты и переменные на <html>.
const svg = (body, w = 390, h = 844) => 'url("data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice">${body}</svg>`) + '")';
export const WALLS = {
  // тёмный лес: тёмно-зелёный градиент, ёлки, светлый туман и просвет
  forest: { lum: 'dark', css: svg(`<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16312a"/><stop offset=".55" stop-color="#0c1d18"/><stop offset="1" stop-color="#050c0a"/></linearGradient><radialGradient id="m" cx=".7" cy=".25" r=".5"><stop offset="0" stop-color="#9fd8b0" stop-opacity=".7"/><stop offset="1" stop-color="#9fd8b0" stop-opacity="0"/></radialGradient></defs><rect width="390" height="844" fill="url(#g)"/><rect width="390" height="844" fill="url(#m)"/>${Array.from({ length: 16 }, (_, i) => { const x = i * 27 - 10, y = 300 + (i * 53) % 280, s = 60 + (i * 37) % 70; return `<polygon points="${x},${y + s * 2.4} ${x + s * .5},${y} ${x + s},${y + s * 2.4}" fill="#0a1914" opacity=".9"/><polygon points="${x + 5},${y + s * 1.6} ${x + s * .5},${y + 40} ${x + s - 5},${y + s * 1.6}" fill="#173a2e" opacity=".8"/>`; }).join('')}<circle cx="300" cy="150" r="46" fill="#e8f6c8" opacity=".75"/>`) },
  // яркое небо: голубой, облака, солнце
  sky: { lum: 'light', css: svg(`<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4aa8f0"/><stop offset=".7" stop-color="#b9e2ff"/><stop offset="1" stop-color="#fff6d8"/></linearGradient></defs><rect width="390" height="844" fill="url(#g)"/><circle cx="90" cy="120" r="55" fill="#fffbe0"/>${[[60, 300, 90], [250, 220, 70], [180, 520, 110], [300, 640, 80], [60, 720, 90]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * .4}" fill="#fff"/><ellipse cx="${x + r * .5}" cy="${y - r * .15}" rx="${r * .6}" ry="${r * .35}" fill="#fff"/>`).join('')}`) },
  // пёстрый контрастный: мелкие яркие пятна и полосы (худший случай для текста)
  motley: { lum: 'light', css: svg(`<rect width="390" height="844" fill="#f7c948"/>${Array.from({ length: 60 }, (_, i) => { const c = ['#e63946', '#1d3557', '#2a9d8f', '#ffffff', '#111111', '#9b5de5', '#f15bb5'][i % 7]; return `<circle cx="${(i * 97) % 390}" cy="${(i * 61) % 844}" r="${14 + (i * 13) % 40}" fill="${c}" opacity=".9"/>`; }).join('')}${Array.from({ length: 10 }, (_, i) => `<rect x="0" y="${i * 90}" width="390" height="14" fill="${i % 2 ? '#000' : '#fff'}" opacity=".5"/>`).join('')}`) },
  // сумерки: фиолетово-оранжевый, тёмный
  dusk: { lum: 'dark', css: svg(`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b1055"/><stop offset=".6" stop-color="#7b2d5f"/><stop offset="1" stop-color="#f08a3c"/></linearGradient></defs><rect width="390" height="844" fill="url(#g)"/>${Array.from({ length: 30 }, (_, i) => `<circle cx="${(i * 71) % 390}" cy="${(i * 43) % 400}" r="${1 + i % 3}" fill="#fff" opacity=".8"/>`).join('')}`) },
};
export async function applyWall(page, { wall = null, mode = 'clear', dim, blur } = {}) {
  const w = wall && WALLS[wall];
  await page.evaluate(({ css, lum, mode, dim, blur }) => {
    const de = document.documentElement;
    de.setAttribute('data-gmode', mode);
    if (css) { de.setAttribute('data-wall', ''); de.setAttribute('data-wall-lum', lum); de.style.setProperty('--gl-wall', css); }
    else { de.removeAttribute('data-wall'); de.removeAttribute('data-wall-lum'); de.style.removeProperty('--gl-wall'); }
    if (dim != null) de.style.setProperty('--gl-wall-dim', String(dim)); else de.style.removeProperty('--gl-wall-dim');
    if (blur != null) de.style.setProperty('--gl-wall-blur', blur + 'px'); else de.style.removeProperty('--gl-wall-blur');
  }, { css: w && w.css, lum: w && w.lum, mode, dim, blur });
  await page.waitForTimeout(400);
}
