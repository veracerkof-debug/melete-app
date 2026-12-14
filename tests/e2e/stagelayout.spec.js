// Раскладка сцены на разных экранах (жалоба автора 05.12.2026: после правки «всё едет»): в обычном виде и в правке блоки не выходят за экран по ширине и не налезают друг на друга.
import { test, expect } from './melete.js';

function wavBytes(sec = 8, sr = 8000) {
  const n = sec * sr, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(i / 8) * 3000), true);
  return [...b];
}
const songs = () => [{ id: 's1', title: 'Первая', key: 'C', targetBpm: 96, notes: 'C   G\nСлова раз', created: Date.now() }, { id: 's2', title: 'Вторая', key: 'G', targetBpm: 120, notes: 'G   D\nСлова два', created: Date.now() }];
const BLOCKS = ['main', 'seek', 'player', 'padfx', 'tempo', 'chips', 'keys', 'pads', 'bar'];
const sizes = (z) => Object.fromEntries(BLOCKS.map((b) => [b, b === 'main' ? 1.3 : z]));

async function openWork(page, melete, { size, files = true, direct = false } = {}) {
  await melete.open({ songs: songs(), settings: size ? { layout: { stage: { order: [], hidden: [], size: sizes(size), pair: {}, v: 2 } } } : {} });
  if (files) {
    await page.evaluate(async (bytes) => {
      const app = window.__melete; await app.files.ready;
      const blob = () => new Blob([new Uint8Array(bytes)], { type: 'audio/wav' });
      await app.files.add({ id: 'plx', name: 'Фон.wav', type: 'audio/wav', kind: 'audio', blob: blob(), dur: 8, created: Date.now() });
      await app.files.add({ id: 'trk', name: 'Минус.wav', type: 'audio/wav', kind: 'audio', blob: blob(), dur: 8, songs: ['s1'], marks: [{ t: 2, name: 'Куплет' }, { t: 5, name: 'Припев' }], created: Date.now() });
      localStorage.setItem('melete.stage.player', 'plx');
    }, wavBytes());
  }
  if (direct) await page.evaluate(async () => (await import('/src/core/screens/stage.js')).stagePick(window.__melete));
  else { await page.locator('.hstage').scrollIntoViewIfNeeded(); await page.locator('.hstage').click(); }
  await page.waitForTimeout(600);
  await page.click('[data-sgw="s1"]'); await page.click('[data-sgw="s2"]'); await page.waitForTimeout(200);
  await page.click('[data-sgwgo]'); await page.waitForTimeout(1000);
  await expect(page.locator('.stage')).toHaveCount(1);
}

const VPS = [[360, 640], [390, 844], [413, 910], [430, 932], [768, 1024], [844, 390], [1280, 800]];
const probe = () => {
  const vw = document.documentElement.clientWidth, vh = window.innerHeight, out = [];
  if (document.documentElement.scrollWidth > vw + 1) out.push('горизонтальная прокрутка ' + document.documentElement.scrollWidth + ' > ' + vw);
  const st = document.querySelector('.stage');
  if (st && st.scrollWidth > st.clientWidth + 1) out.push('сцена шире окна ' + st.scrollWidth + ' > ' + st.clientWidth);
  const bl = [...document.querySelectorAll('.stage .lyb')].map((e) => ({ id: e.dataset.lb, r: e.getBoundingClientRect() })).filter((b) => b.r.width > 2 && b.r.height > 2);
  bl.forEach((b) => { if (b.r.left < -1 || b.r.right > vw + 1) out.push(b.id + ' за краем: ' + Math.round(b.r.left) + '…' + Math.round(b.r.right) + ' из ' + vw); });
  for (let i = 0; i < bl.length; i++) for (let j = i + 1; j < bl.length; j++) {
    const a = bl[i].r, c = bl[j].r, w = Math.min(a.right, c.right) - Math.max(a.left, c.left), h = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
    if (w > 6 && h > 6) out.push(bl[i].id + ' налезает на ' + bl[j].id + ' (' + Math.round(w) + '×' + Math.round(h) + ')');
  }
  return out;
};
for (const [w, h] of VPS) for (const z of [0, 1.5]) {
  test('раскладка сцены ' + w + '×' + h + (z ? ', блоки ×' + z : '') + ': обычный вид и правка', async ({ page, melete }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: w, height: h });
    await openWork(page, melete, z ? { size: z } : {});
    const bad = [];
    bad.push(...(await page.evaluate(probe)).map((x) => 'вид: ' + x));
    await page.click('.stage [data-sg="more"]'); await page.waitForTimeout(300); await page.locator('.hmenu button', { hasText: 'Правка экрана' }).click(); await page.waitForTimeout(500);
    bad.push(...(await page.evaluate(probe)).map((x) => 'правка: ' + x));
    expect(bad).toEqual([]);
  });
}
