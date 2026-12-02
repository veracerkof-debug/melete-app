// node shot.cjs [out-dir]  — снимки трёх вариантов, сравнение с эталоном и замеры кадров (CPU ×4, 4 с).
const { launch } = require('./launch.cjs'); const http = require('http'), fs = require('fs'), path = require('path');
const OUT = process.argv[2] || path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const types = { '.js': 'text/javascript', '.html': 'text/html', '.jpg': 'image/jpeg', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; const f = u.startsWith('/shots/') ? path.join(OUT, u.slice(7)) : path.join(__dirname, u.slice(1) || 'index.html');
  r.setHeader('content-type', types[path.extname(f)] || 'text/plain'); try { r.end(fs.readFileSync(f)); } catch { r.statusCode = 404; r.end(); } });
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
srv.listen(0, async () => {
  const base = `http://localhost:${srv.address().port}`, b = await launch(); const res = {};
  const open = async (v, q, dsf = 2) => { const ctx = await b.newContext({ viewport: { width: 450, height: 800 }, deviceScaleFactor: dsf }); const p = await ctx.newPage();
    p.on('console', (m) => { if (/B:|fallback/.test(m.text())) console.log('  [' + v + ']', m.text()); }); p.on('pageerror', (e) => console.log('  err', v, e.message));
    await p.goto(`${base}/${v}.html?${q}`); await p.waitForFunction('window.__ready'); await p.waitForTimeout(900); return { p, ctx }; };
  const ONLY = process.env.ONLY || '';
  // 1. статика
  if (!ONLY) for (const v of ['a', 'b', 'c']) for (const [tag, q] of [['', ''], ['-content', 'content=1'], ['-strong', 's=1.6&ca=0.8&body=0.8'], ['-weak', 's=0.5&ca=0.2&body=0.2&light=0.7']]) {
    const { p, ctx } = await open(v, q); await p.screenshot({ path: `${OUT}/${v}${tag}.png` }); await ctx.close(); }
  // 2. B: касание и потеря контекста
  if (!ONLY) { const { p, ctx } = await open('b', ''); await p.mouse.move(225, 425); await p.mouse.down(); await p.waitForTimeout(250); await p.screenshot({ path: `${OUT}/b-touch.png` }); await p.mouse.up(); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/b-ripple.png` });
    await p.evaluate('window.__loseContext()'); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/b-lost.png` });
    await p.evaluate('window.__restoreContext()'); await p.waitForTimeout(800); const fb = await p.evaluate('document.body.getAttribute("data-fallback")'); await p.screenshot({ path: `${OUT}/b-restored.png` }); res.bRestoreFallbackAfter = fb; await ctx.close(); }
  // 3. сравнение: эталон | A | B | C
  if (!ONLY) { const ctx = await b.newContext({ viewport: { width: 1860, height: 880 }, deviceScaleFactor: 2 }), p = await ctx.newPage();
    const col = (t, inner) => `<div style="width:450px"><div style="font:600 14px system-ui;margin:0 0 6px;color:#fff">${t}</div>${inner}</div>`;
    const crop = (f, dy) => `<div style="width:450px;height:800px;overflow:hidden;background:url(${f}) 0 ${-dy}px/450px auto no-repeat;border-radius:6px"></div>`;
    const img = (n) => `<div style="width:450px;height:800px;overflow:hidden;border-radius:6px"><img src="/shots/${n}.png" width=450 style="display:block"></div>`;
    for (const sfx of ['', '-content', '-strong']) {
      await p.setContent(`<body style="margin:12px;background:#10181b;display:flex;gap:14px">${col('Honor MagicOS', `<div style="width:450px;height:800px;background:url(${base}/ref/honor-home.jpg) 0 -190px/450px auto no-repeat;border-radius:6px"></div>`)}${col('A SVG', img('a' + sfx).replace('/shots/', base + '/shots/'))}${col('B WebGL', img('b' + sfx).replace('/shots/', base + '/shots/'))}${col('C CSS', img('c' + sfx).replace('/shots/', base + '/shots/'))}</body>`);
      await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/compare${sfx}.png` }); }
    await ctx.close(); }
  // 4. кадры: CPU ×4, 4 с; off = без стекол
  const scen = { scroll: 'content=1&scroll=1&perf=1', move: 'move=1&perf=1' };
  for (const v of ['a', 'b', 'c']) for (const sc of Object.keys(scen)) for (const off of [1, 0]) {
    const { p, ctx } = await open(v, scen[sc] + (off ? '&off=1' : ''), 2); const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await p.waitForTimeout(500); await p.evaluate('window.__start()'); await p.waitForTimeout(4000); const t = await p.evaluate('window.__stop()');
    const d = t.slice(1).map((x, i) => x - t[i]); res[`${v}.${sc}.${off ? 'off' : 'on'}`] = { frames: t.length, fps: +(t.length / 4).toFixed(1), p50: +pct(d, .5).toFixed(1), p95: +pct(d, .95).toFixed(1), max: +Math.max(...d).toFixed(1) };
    await ctx.close(); console.log(v, sc, off ? 'off' : 'on', JSON.stringify(res[`${v}.${sc}.${off ? 'off' : 'on'}`])); }
  fs.writeFileSync(path.join(OUT, 'perf.json'), JSON.stringify(res, null, 1)); await b.close(); srv.close(); console.log('done');
});
