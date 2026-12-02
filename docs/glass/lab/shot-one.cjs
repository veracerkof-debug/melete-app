// node shot-one.cjs <страница> <файл.png> [query]  — быстрый снимок одного варианта (450×800 @2×)
const { launch } = require('./launch.cjs'); const http = require('http'), fs = require('fs'), path = require('path');
const [page, out, query = ''] = process.argv.slice(2);
const types = { '.js': 'text/javascript', '.html': 'text/html', '.jpg': 'image/jpeg', '.png': 'image/png', '.cjs': 'text/javascript' };
const srv = http.createServer((q, r) => { const f = path.join(__dirname, q.url.split('?')[0].slice(1) || 'index.html'); r.setHeader('content-type', types[path.extname(f)] || 'text/plain'); try { r.end(fs.readFileSync(f)); } catch { r.statusCode = 404; r.end(); } }).listen(0, async () => {
  const b = await launch(), p = await b.newPage({ viewport: { width: 450, height: 800 }, deviceScaleFactor: 2 });
  p.on('console', (m) => console.log('console:', m.text())); p.on('pageerror', (e) => console.log('err', e.message));
  await p.goto(`http://localhost:${srv.address().port}/${page}?${query}`); await p.waitForFunction('window.__ready'); await p.waitForTimeout(1200);
  await p.screenshot({ path: out }); console.log('genMs', await p.evaluate('window.genMs')); await b.close(); srv.close();
});
