// Сквозная проверка доступности (особенно «Жидкое стекло»): контраст текста по реальному рендеру, размеры целей касания,
// подписи кнопок-значков, видимость фокуса. Описание и команды запуска — docs/glass/04-accessibility.md.
//
//   npx vite --port 5189 &                                   # сервер разработки
//   PW_CHROMIUM=/opt/pw-browsers/chromium node tools/a11y-glass.mjs run --out=/tmp/a11y-light.json --themes=light
//   node tools/a11y-glass.mjs report /tmp/a11y-*.json        # сводка: таблица худших мест, стекло против обычного вида
//
// run: --themes=light,dark,paper,oled  --palettes=classic,bright,pastel,neon,jewel  --glass=on,off  --accents=orange
//      --emulate=reduced-transparency:reduce,contrast:more (системные настройки доступности)
//      --wall=forest|sky|motley|dusk  --gmode=clear|frost  (обои и режим стекла: tools/glass-walls.mjs; имитация core/wallpaper.js)
//      --screens=shell,modules   --mod-palettes=classic,neon (палитры, для которых гонять окна инструментов; остальным — только оболочку)
//      --modules=metro,tuner,piano,drone,glider,theory   --url=http://localhost:5189   --shots=<папка> (скриншоты худших мест)
// Контраст: текст скрывается (color: transparent), снимается экран, под каждым словом берутся пиксели фона (сетка точек),
// считается контраст цвета текста с этими пикселями; в таблицу идёт 5-й процентиль (худшая часть фона, без краёв букв).
// Нормы WCAG 2.2: текст ≥ 4.5:1, крупный (≥ 24 px или ≥ 18.7 px жирный) и значки ≥ 3:1; цель касания ≥ 40 px (правило 7 CLAUDE.md).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { helpers } from '../tests/e2e/melete.js';
import { applyWall } from './glass-walls.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const [k, v = '1'] = a.slice(2).split('='); return [k, v]; }));
const list = (k, d) => (opt[k] ? opt[k].split(',') : d);

/* ---------------- измерения в странице ---------------- */
// 1) собрать цели проверки (текст, значки, цели касания, имена, фокус) — без снимка
const COLLECT = () => {
  const W = innerWidth, H = innerHeight;
  const out = { texts: [], icons: [], targets: [], names: [] };
  const visible = (el) => {
    let o = 1;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
      o *= parseFloat(cs.opacity);
      if (e.hasAttribute('hidden') || e.inert) return 0;
    }
    return o;
  };
  const sel = (el) => {
    const p = [];
    for (let e = el; e && e.nodeType === 1 && p.length < 3; e = e.parentElement) {
      const c = [...e.classList].filter((x) => !/^(on|sel|act|open|hide)$/.test(x)).slice(0, 2).join('.');
      p.unshift(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (c ? '.' + c : '') + (e.dataset && (e.dataset.act || e.dataset.tab || e.dataset.openTool) ? '[' + (e.dataset.act || e.dataset.tab || e.dataset.openTool) + ']' : ''));
    }
    return p.join(' > ');
  };
  const inView = (r) => r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < W && r.top < H;
  // элемент виден целиком: в центре и у четырёх углов поверх него нет чужого (панель, шторка, вкладки)
  const topOk = (el, r) => {
    const pts = [[0.5, 0.5], [0.08, 0.15], [0.92, 0.15], [0.08, 0.85], [0.92, 0.85]];
    return pts.every(([fx, fy]) => {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 0 || y < 0 || x >= W || y >= H) return true;
      const t = document.elementFromPoint(x, y);
      return !t || el.contains(t) || t.contains(el);
    });
  };
  // цвета бывают rgb(), color(srgb …) и color-mix(): приводим любой к [r, g, b, a] через холст 1x1
  const cv1 = document.createElement('canvas'); cv1.width = cv1.height = 1;
  const cx1 = cv1.getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cx1.clearRect(0, 0, 1, 1); cx1.fillStyle = '#000'; cx1.fillStyle = c; cx1.fillRect(0, 0, 1, 1); const d = cx1.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  // текст
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (!n.nodeValue.trim()) continue;
    const el = n.parentElement;
    if (!el || /^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(el.tagName)) continue;
    const op = visible(el); if (op < 0.05) continue;
    const dt = el.closest('details:not([open])'); if (dt && el.closest('summary') !== dt.querySelector(':scope > summary')) continue; // содержимое закрытого «Ещё»
    const rg = document.createRange(); rg.selectNodeContents(n);
    const r = rg.getBoundingClientRect();
    if (!inView(r) || !topOk(el, r)) continue;
    const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize), fw = parseInt(cs.fontWeight, 10) || 400;
    const c = rgba(el instanceof SVGElement && cs.fill.startsWith('rgb') ? cs.fill : cs.color);
    out.texts.push({ s: sel(el), t: n.nodeValue.trim().slice(0, 28), c, op, fs, fw, large: fs >= 24 || (fw >= 700 && fs >= 18.66), r: [r.left, r.top, r.width, r.height], dis: !!el.closest('[disabled],[aria-disabled="true"],.dis,.off') });
  }
  // подсказки полей ввода
  document.querySelectorAll('input[placeholder],textarea[placeholder]').forEach((el) => {
    if (el.value) return;
    const op = visible(el); if (op < 0.05) return;
    const r = el.getBoundingClientRect(); if (!inView(r) || !topOk(el, r)) return;
    const cs = getComputedStyle(el, '::placeholder'), fs = parseFloat(cs.fontSize);
    out.texts.push({ s: sel(el) + '::placeholder', t: el.placeholder.slice(0, 28), c: rgba(cs.color), op: op * (parseFloat(cs.opacity) || 1), fs, fw: 400, large: fs >= 24, r: [r.left + 8, r.top + 4, Math.max(10, r.width - 16), Math.max(8, r.height - 8)], dis: false });
  });
  // цели касания и подписи
  const INTER = 'button,a[href],[role=button],[role=tab],[role=switch],[role=checkbox],[role=menuitem],[role=option],[role=slider],input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"]),[data-act],[data-tab],[data-open-tool]';
  const seen = new Set();
  document.querySelectorAll(INTER).forEach((el) => {
    if (seen.has(el)) return; seen.add(el);
    const cs0 = getComputedStyle(el);
    const isStd = el.matches('button,a[href],[role],input,select,textarea,summary,[tabindex]');
    if (!isStd && cs0.cursor !== 'pointer') return;
    if (el.querySelector(INTER) && !el.matches('label,button,summary')) return; // контейнер с вложенными целями
    const op = visible(el); if (op < 0.05) return;
    let r = el.getBoundingClientRect();
    if (el.matches('input[type=checkbox],input[type=radio],input[type=range]') && r.width <= 2) return;
    if (el.matches('input[type=checkbox],input[type=radio]') && getComputedStyle(el).opacity === '0') return;
    if (!inView(r) || !topOk(el, r)) return;
    if (el.closest('canvas')) return;
    const name = (el.getAttribute('aria-label') || '').trim() || (el.getAttribute('aria-labelledby') ? [...el.getAttribute('aria-labelledby').split(/\s+/)].map((i) => document.getElementById(i)?.textContent || '').join('').trim() : '')
      || (el.getAttribute('title') || '').trim() || (el.textContent || '').replace(/\s+/g, ' ').trim() || (el.querySelector('img[alt]')?.getAttribute('alt') || '').trim()
      || (el.querySelector('svg title')?.textContent || '').trim() || (el.id && document.querySelector('label[for="' + el.id + '"]')?.textContent.trim()) || (el.closest('label')?.textContent.trim() || '') || (el.getAttribute('placeholder') || '').trim();
    // невидимый расширитель зоны касания (::after/::before с position:absolute и отрицательным inset) входит в цель
    let ew = r.width, eh = r.height;
    for (const ps of ['::after', '::before']) {
      const pc = getComputedStyle(el, ps);
      if (pc.content === 'none' || pc.position !== 'absolute') continue;
      const [t, rt, bt, lf] = ['top', 'right', 'bottom', 'left'].map((k) => parseFloat(pc[k]));
      if ([t, rt, bt, lf].every((v) => v <= 0) && (parseFloat(pc.width) >= r.width - 1 || Number.isNaN(parseFloat(pc.width)))) { ew = Math.max(ew, r.width - lf - rt); eh = Math.max(eh, r.height - t - bt); }
    }
    r = { left: r.left, top: r.top, width: ew, height: eh, right: r.right, bottom: r.bottom };
    out.targets.push({ s: sel(el), w: Math.round(r.width), h: Math.round(r.height), name: name.slice(0, 24), r: [r.left, r.top, r.width, r.height] });
    if (!name) out.names.push({ s: sel(el), w: Math.round(r.width), h: Math.round(r.height) });
    // значок без текста — отдельная проверка контраста (≥ 3:1)
    const sv = el.querySelector('svg'); const hasText = (el.textContent || '').trim();
    if (sv && !hasText) {
      const sr = sv.getBoundingClientRect();
      if (sr.width > 0) out.icons.push({ s: sel(el), c: rgba(getComputedStyle(sv).color), op, r: [sr.left, sr.top, sr.width, sr.height] });
    }
  });
  return out;
};

// 2) фокус: пройти Tab'ом, вернуть для каждого элемента признак «виден ли фокус»
async function focusCheck(page, limit = 24) {
  const bad = [];
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); });
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => {
      const el = document.activeElement; if (!el || el === document.body) return null;
      const rect = el.getBoundingClientRect(); if (rect.width <= 0 || rect.bottom < 0 || rect.top > innerHeight) return { skip: true };
      const sig = (e) => { const c = getComputedStyle(e); return [c.outlineStyle, c.outlineWidth, c.outlineColor, c.boxShadow, c.borderTopColor, c.backgroundColor, c.filter, c.transform].join('|'); };
      const fv = el.matches(':focus-visible');
      const a = sig(el), cs = getComputedStyle(el);
      el.blur(); const b = sig(el); el.focus({ focusVisible: true });
      const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
      const name = el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(/\s+/)[0] : '') + (el.dataset.act ? '[' + el.dataset.act + ']' : '') + (el.dataset.tab ? '[' + el.dataset.tab + ']' : '');
      return { fv, changed: a !== b, outline, name };
    });
    if (!r) break;
    if (r.skip) continue;
    if (r.fv && !r.changed && !r.outline) bad.push(r.name);
  }
  return [...new Set(bad)];
}

/* ---------------- контраст по пикселям ---------------- */
const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);

// в странице: декодировать PNG снимка и отдать пиксели для набора прямоугольников (сетка до 8x5 точек)
const SAMPLE = async ({ b64, rects }) => {
  const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const bm = await createImageBitmap(new Blob([u8], { type: 'image/png' }));
  const cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bm, 0, 0);
  const sx = bm.width / innerWidth, sy = bm.height / innerHeight;
  return rects.map(([x, y, w, h]) => {
    const px = [], nx = Math.max(2, Math.min(9, Math.round(w / 6))), ny = Math.max(2, Math.min(5, Math.round(h / 5)));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const X = Math.min(bm.width - 1, Math.max(0, Math.round((x + (w * (i + 0.5)) / nx) * sx))), Y = Math.min(bm.height - 1, Math.max(0, Math.round((y + (h * (j + 0.5)) / ny) * sy)));
      const d = cx.getImageData(X, Y, 1, 1).data; px.push([d[0], d[1], d[2]]);
    }
    return px;
  });
};

async function contrastOf(page, col) {
  await page.addStyleTag({ content: '*,*::before,*::after,*::placeholder{color:transparent!important;fill:transparent!important;stroke:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}' }).then(async (h) => {
    await page.waitForTimeout(150);
    const png = await page.screenshot({ type: 'png' });
    await h.evaluate((s) => s.remove());
    const items = [...col.texts.map((x) => ({ ...x, kind: 'text' })), ...col.icons.map((x) => ({ ...x, kind: 'icon', large: true, t: '(значок)' }))];
    const px = await page.evaluate(SAMPLE, { b64: png.toString('base64'), rects: items.map((x) => x.r) });
    col.contrast = items.map((it, i) => {
      const a = Math.max(0, Math.min(1, it.c[3] * it.op)), rs = px[i].map(([r, g, b]) => {
        const R = it.c[0] * a + r * (1 - a), G = it.c[1] * a + g * (1 - a), B = it.c[2] * a + b * (1 - a);
        return ratio(lum(R, G, B), lum(r, g, b));
      }).sort((p, q) => p - q);
      const p5 = rs[Math.floor(rs.length * 0.05)];
      if (opt.dbg && it.t.startsWith(opt.dbg)) console.error('DBG', it.t, 'цвет', it.c, 'op', it.op, 'rect', it.r, 'px', JSON.stringify(px[i].slice(0, 6)), 'ratio', rs.slice(0, 5));
      return { kind: it.kind, s: it.s, t: it.t, ratio: +p5.toFixed(2), need: it.large ? 3 : 4.5, fs: it.fs, dis: it.dis, r: it.r };
    });
  });
}

/* ---------------- сценарий ---------------- */
const SONGS = ['Autumn Leaves', 'Blue Bossa', 'Caprice 24', 'Misty'].map((t, i) => ({ id: 'a' + i, title: t, artist: 'Автор ' + i, created: 1760000000000 + i, createdAt: 1760000000000 + i, difficulty: 2 + (i % 3) }));

async function measure(page, melete, screen, combo, res, doFocus) {
  await page.waitForTimeout(450);
  const col = await page.evaluate(COLLECT);
  await contrastOf(page, col);
  const focus = doFocus ? await focusCheck(page) : [];
  const key = { ...combo, screen };
  for (const c of col.contrast) if (c.ratio < c.need && !c.dis) res.push({ ...key, kind: c.kind === 'icon' ? 'icon' : 'contrast', where: c.s, text: c.t, value: c.ratio, need: c.need, fs: c.fs });
  for (const t of col.targets) if (Math.min(t.w, t.h) < 40) res.push({ ...key, kind: 'target', where: t.s, text: t.name, value: Math.min(t.w, t.h), need: 40, wh: t.w + 'x' + t.h });
  for (const n of col.names) res.push({ ...key, kind: 'label', where: n.s, text: '', value: 0, need: 1 });
  for (const f of focus) res.push({ ...key, kind: 'focus', where: f, text: '', value: 0, need: 1 });
  res.stats.push({ ...key, texts: col.texts.length, targets: col.targets.length });
}

async function launch() {
  for (let i = 1; ; i++) {
    try { return await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined }); }
    catch (e) { if (i >= 4) throw e; await new Promise((r) => setTimeout(r, 2000 * i)); }
  }
}

async function run() {
  const url = opt.url || 'http://localhost:5189';
  const themes = list('themes', ['light', 'dark', 'paper', 'oled']);
  const palettes = list('palettes', ['classic', 'bright', 'pastel', 'neon', 'jewel']);
  const glasses = list('glass', ['on', 'off']);
  const accents = list('accents', ['orange']);
  const screens = list('screens', ['shell', 'modules']);
  const modPal = list('mod-palettes', ['classic', 'neon']);
  const mods = list('modules', ['metro', 'tuner', 'piano', 'drone', 'glider', 'theory']);
  const res = []; res.stats = [];
  for (const glass of glasses) for (const theme of themes) for (const palette of palettes) for (const accent of accents) {
    const combo = { glass, theme, palette, accent };
    // сервер разработки перезагружает страницу, когда рядом правят файлы: сорвавшуюся комбинацию гоним заново (до 3 раз)
    for (let attempt = 1; attempt <= 3; attempt++) {
      const n0 = res.length, s0 = res.stats.length;
      const browser = await launch();
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL: url, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      page.on('pageerror', () => {});
      // системные настройки доступности: --emulate=reduced-transparency:reduce,contrast:more (через CDP; проверка режима «Плотный»)
      if (opt.emulate) {
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Emulation.setEmulatedMedia', { features: opt.emulate.split(',').map((x) => { const [k, v] = x.split(':'); return { name: 'prefers-' + k, value: v }; }) });
      }
      const h = helpers(page);
      const settings = { glass: glass === 'on', theme, palette, accent };
      let failed = null;
      try {
        await h.open({ settings, songs: SONGS });
        if (opt.wall || opt.gmode) await applyWall(page, { wall: opt.wall, mode: opt.gmode || 'clear' });
        const doFocus = palette === 'classic' && accent === accents[0];
        if (screens.includes('shell')) {
          await measure(page, h, 'home', combo, res, doFocus);
          await h.tab('library'); await measure(page, h, 'songs', combo, res, doFocus);
          await h.tab('tools'); await measure(page, h, 'tools', combo, res, doFocus);
          await h.tab('home'); await h.click('[data-act="addSong"]'); await page.waitForTimeout(500);
          if (await page.locator('.sheet').count()) await measure(page, h, 'sheet', combo, res, false);
          await page.keyboard.press('Escape'); await h.click('.scrim'); await page.waitForTimeout(300);
          await h.click('[data-act="panel"]'); await page.waitForTimeout(500); await measure(page, h, 'settings', combo, res, doFocus);
          if (opt.shots && glass === 'on') await page.screenshot({ path: `${opt.shots}/${theme}-${palette}-${accent}-settings.png` });
        }
        if (screens.includes('sheets')) { // шторки «Сообщить о проблеме» и «Обновления» (нужен сервер разработки: window.__melete)
          for (const [id, mod, fn] of [['report', 'report', 'reportSheet'], ['updates', 'update', 'updateSheet']]) {
            await page.evaluate(async ([m, f]) => (await import('/src/core/screens/' + m + '.js'))[f](window.__melete), [mod, fn]);
            await page.waitForTimeout(700); await measure(page, h, 'sheet:' + id, combo, res, false);
            if (opt.shots && glass === 'on') await page.screenshot({ path: `${opt.shots}/${theme}-${id}.png` });
            await page.evaluate(() => document.querySelectorAll('.scrim,.ask').forEach((e) => e.remove())); await page.waitForTimeout(300);
          }
        }
        if (screens.includes('modules') && modPal.includes(palette)) {
          for (const id of mods) {
            await h.free('F', [id]); await measure(page, h, id === mods[0] ? 'session:' + id : 'tool:' + id, combo, res, false);
            if (opt.shots && glass === 'on') await page.screenshot({ path: `${opt.shots}/${theme}-${palette}-${accent}-${id}.png` });
          }
        }
      } catch (e) { failed = e; }
      process.stderr.write(failed ? '  попытка ' + attempt + ': ' + String(failed.message).split('\n')[0].slice(0, 100) + '\n' : '');
      await browser.close().catch(() => {});
      if (!failed) break;
      res.length = n0; res.stats.length = s0;
      if (attempt === 3) res.push({ ...combo, screen: '-', kind: 'error', where: String(failed.message).slice(0, 120), text: '', value: 0, need: 0 });
    }
    process.stderr.write(`${glass} ${theme} ${palette} ${accent}: ${res.length} замечаний\n`);
  }
  fs.writeFileSync(opt.out || 'a11y-result.json', JSON.stringify({ at: new Date().toISOString(), issues: [...res], stats: res.stats }));
}

/* ---------------- сводка ---------------- */
function report(files) {
  const all = files.flatMap((f) => { const j = JSON.parse(fs.readFileSync(f, 'utf8')); return j.issues.map((i) => ({ ...i })); });
  const stats = files.flatMap((f) => JSON.parse(fs.readFileSync(f, 'utf8')).stats);
  const n = (g, k) => all.filter((i) => i.glass === g && i.kind === k).length;
  const scr = (g) => stats.filter((s) => s.glass === g).length;
  console.log('## Итого замечаний (экранов проверено: стекло вкл ' + scr('on') + ', выкл ' + scr('off') + ')\n');
  console.log('| вид | контраст | значки | цели < 40 px | без подписи | фокус | ошибки сценария |\n|---|---|---|---|---|---|---|');
  for (const g of ['on', 'off']) console.log(`| стекло ${g === 'on' ? 'вкл' : 'выкл'} | ${n(g, 'contrast')} | ${n(g, 'icon')} | ${n(g, 'target')} | ${n(g, 'label')} | ${n(g, 'focus')} | ${n(g, 'error')} |`);
  // худшие места контраста: уникальные «экран + элемент + текст», худшее значение по матрице, и где именно
  const worst = new Map();
  for (const i of all.filter((x) => x.kind === 'contrast' || x.kind === 'icon')) {
    const k = i.glass + '|' + i.screen + '|' + i.where + '|' + i.text;
    const w = worst.get(k);
    if (!w || i.value < w.value) worst.set(k, { ...i, cnt: (w ? w.cnt : 0) + 1 }); else w.cnt++;
  }
  const top = [...worst.values()].sort((a, b) => a.value - b.value).slice(0, +(opt.top || 25));
  console.log('\n## Худшие места контраста (минимум по матрице)\n');
  console.log('| стекло | экран | элемент | текст | контраст (норма) | худшая комбинация | в скольки комбинациях |\n|---|---|---|---|---|---|---|');
  for (const w of top) console.log(`| ${w.glass} | ${w.screen} | \`${w.where.split(' > ').slice(-2).join(' > ')}\` | ${w.text} | ${w.value} (${w.need}) | ${w.theme}/${w.palette}/${w.accent} | ${w.cnt} |`);
  // по комбинациям
  const by = new Map();
  for (const i of all.filter((x) => x.kind === 'contrast' || x.kind === 'icon')) { const k = i.glass + '|' + i.theme + '|' + i.palette; by.set(k, (by.get(k) || 0) + 1); }
  console.log('\n## Нарушений контраста по комбинациям (стекло | тема | палитра)\n');
  console.log([...by.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.replace(/\|/g, ' ')}: ${v}`).join('\n'));
  for (const k of ['target', 'label', 'focus']) {
    const m = new Map();
    for (const i of all.filter((x) => x.kind === k)) { const key = i.glass + '|' + i.screen + '|' + i.where + (k === 'target' ? ' ' + i.wh : ''); m.set(key, (m.get(key) || 0) + 1); }
    console.log(`\n## ${k === 'target' ? 'Цели касания меньше 40 px' : k === 'label' ? 'Кнопки без подписи' : 'Фокус не виден'} (уникальные, ${m.size})\n`);
    console.log([...m.entries()].slice(0, +(opt.top || 25)).map(([a, b]) => `- ${a} (×${b})`).join('\n'));
  }
  const errs = all.filter((i) => i.kind === 'error').slice(0, 10); if (errs.length) console.log('\n## Ошибки сценария\n' + errs.map((e) => `- ${e.glass}/${e.theme}/${e.palette} ${e.screen}: ${e.where}`).join('\n'));
}

if (cmd === 'run') await run();
else if (cmd === 'report') report(argv.slice(1).filter((a) => !a.startsWith('--')));
else console.log('Использование: node tools/a11y-glass.mjs run [--themes=…] [--out=файл] | report файл…  (подробно — docs/glass/04-accessibility.md)');
