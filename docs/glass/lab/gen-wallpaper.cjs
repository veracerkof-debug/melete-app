// node gen-wallpaper.js → wallpaper.jpg (1440×2560). Playwright, chromium.launch() без опций.
const { launch } = require('./launch.cjs'); const fs = require('fs'), path = require('path');
(async () => {
  const b = await launch(), p = await b.newPage();
  await p.setContent('<canvas id=c></canvas>');
  await p.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'wallpaper.js'), 'utf8').replace('export function', 'function') });
  const url = await p.evaluate(() => { const c = document.getElementById('c'); drawWallpaper(c); return c.toDataURL('image/jpeg', 0.88); });
  fs.writeFileSync(path.join(__dirname, 'wallpaper.jpg'), Buffer.from(url.split(',')[1], 'base64'));
  await b.close(); console.log('ok');
})();
