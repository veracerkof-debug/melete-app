// Общий запуск Chromium для лаборатории. Без опций, если Playwright находит свой браузер; иначе путь из PW_CHROMIUM.
const { chromium } = require('playwright'); const fs = require('fs');
const FALLBACK = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
exports.launch = async (args = []) => {
  const o = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...args] };
  try { return await chromium.launch(o); } catch (e) {
    const p = process.env.PW_CHROMIUM || (fs.existsSync(FALLBACK) ? FALLBACK : null); if (!p) throw e;
    return chromium.launch({ ...o, executablePath: p });
  }
};
