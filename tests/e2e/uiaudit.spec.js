// Ревизия кнопок и графики (по слову автора 30.11.2026): каждый инструмент и экран ядра в окнах «весь экран / пополам / полоска»
// на экране телефона 413×910. Ищет: цели касания меньше 40 px, элементы за краем окна, наезд кнопок друг на друга,
// обрезанные подписи, кнопки без имени. Обычный прогон пропускает; запуск — UI_AUDIT=1 npm run e2e -- uiaudit,
// отчёт — test-results/uiaudit.json, снимки — test-results/uiaudit/*.png. Это инструмент поиска, а не зелёный/красный тест.
import fs from 'node:fs';
import { test } from './melete.js';

const RUN = !!process.env.UI_AUDIT;
const OUT = 'test-results/uiaudit';

const scan = () => {
  const VW = innerWidth, VH = innerHeight, res = { small: [], off: [], overlap: [], clipped: [], noname: [], misalign: [] };
  const sel = 'button, a[href], [role="button"], [role="tab"], [role="switch"], [data-x], [data-act], [data-open-tool], select, input:not([type="range"]):not([type="hidden"]), .sw';
  const vis = (e) => { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0 || cs.pointerEvents === 'none') return null; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 ? r : null; };
  const name = (e) => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + [...e.classList].slice(0, 2).map((c) => '.' + c).join('') + (e.dataset.x ? '[x=' + e.dataset.x + ']' : '') + (e.dataset.act ? '[act=' + e.dataset.act + ']' : '') + ' «' + (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24) + '»');
  // только то, что реально видно и нажимается: в центре (внутри окна) сверху лежит сам элемент или его потомок; клавиши, секторы схем и холсты — не кнопки
  const top = (e) => { const r = e.getBoundingClientRect(), x = Math.min(VW - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(VH - 1, Math.max(0, r.top + r.height / 2)); if (r.bottom < 0 || r.top > VH) return false; const t = document.elementFromPoint(x, y); return !!t && (e === t || e.contains(t) || t.contains(e)); };
  const els = [...document.querySelectorAll(sel)].filter((e) => !e.closest('[hidden], [inert], .hidden, svg, canvas, .keys, .pkeys, .kb') && !/^(w|b)$/.test(e.className) && vis(e) && !(e.tagName === 'INPUT' && e.type === 'file') && top(e));
  // только верхние по вложенности интерактивные
  const tops = els.filter((e) => !els.some((o) => o !== e && o.contains(e) && !['INPUT', 'SELECT'].includes(e.tagName)));
  for (const e of tops) {
    const r = e.getBoundingClientRect(), n = name(e);
    if (e.closest('.rk-kb, canvas, .glpad, .pkeys, .tgrid-scroll')) continue;
    if (Math.min(r.width, r.height) < 38) res.small.push(n + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    if (r.right > VW + 1 || r.left < -1) { if (!e.closest('.scrollx, .hscroll, [style*="overflow"]') && !(e.parentElement && ['auto', 'scroll'].includes(getComputedStyle(e.parentElement).overflowX))) res.off.push(n + ' x=' + Math.round(r.left) + '…' + Math.round(r.right)); }
    if (!(e.getAttribute('aria-label') || e.getAttribute('title') || (e.textContent || '').trim() || e.querySelector('[aria-label]') || e.labels?.length || e.getAttribute('aria-labelledby'))) res.noname.push(n);
    if (e.scrollWidth > e.clientWidth + 3 && ['hidden', 'clip'].includes(getComputedStyle(e).overflowX) && e.tagName === 'BUTTON') res.clipped.push(n + ' ' + e.scrollWidth + '>' + e.clientWidth);
  }
  for (let i = 0; i < tops.length; i++) for (let j = i + 1; j < tops.length; j++) {
    const a = tops[i], b = tops[j]; if (a.contains(b) || b.contains(a)) continue;
    const A = a.getBoundingClientRect(), B = b.getBoundingClientRect();
    const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
    if (w > 4 && h > 4 && (w * h) / Math.min(A.width * A.height, B.width * B.height) > 0.3) res.overlap.push(name(a) + ' ⟷ ' + name(b));
  }
  // неровный ряд (01.12.2026): элементы одного родителя на одной строке, у которых центры по вертикали расходятся больше чем на 3 px
  // или высоты — больше чем на 8 px (кнопки разной величины и «ступенькой»)
  const byParent = new Map();
  for (const e of tops) { if (e.closest('.rk-kb, canvas, .glpad, .pkeys, .keys, .kb')) continue; const p = e.parentElement; if (!p) continue; (byParent.get(p) || byParent.set(p, []).get(p)).push(e); }
  byParent.forEach((list, p) => {
    if (list.length < 3) return;
    const rows = [];
    list.forEach((e) => { const r = e.getBoundingClientRect(), cy = r.top + r.height / 2; const row = rows.find((q) => Math.abs(q.cy - cy) < 22); if (row) row.items.push({ e, r, cy }); else rows.push({ cy, items: [{ e, r, cy }] }); });
    rows.forEach((row) => {
      if (row.items.length < 3) return;
      const cys = row.items.map((i) => i.cy), hs = row.items.map((i) => i.r.height);
      const dy = Math.max(...cys) - Math.min(...cys), dh = Math.max(...hs) - Math.min(...hs);
      if (dy > 3 || dh > 8) res.misalign.push(name(p) + ': ' + row.items.map((i) => name(i.e).split('.').slice(0, 2).join('.') + ' ' + Math.round(i.r.height)).join(' | ') + ' (Δцентр ' + Math.round(dy) + ', Δвысота ' + Math.round(dh) + ')');
    });
  });
  for (const k of Object.keys(res)) res[k] = [...new Set(res[k])].slice(0, 25);
  res.vh = VH;
  return res;
};

test.describe('ревизия кнопок', () => {
  test.skip(!RUN, 'UI_AUDIT=1');
  test.use({ viewport: { width: 413, height: 910 } });
  const report = {};
  test.afterAll(() => { fs.mkdirSync('test-results', { recursive: true }); fs.writeFileSync('test-results/uiaudit.json', JSON.stringify(report, null, 1)); });
  const shot = async (page, key) => { fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: OUT + '/' + key.replace(/[^\w-]/g, '_') + '.png' }).catch(() => {}); };

  test('экраны ядра', async ({ page, melete, errors }) => {
    test.setTimeout(240_000);
    await melete.open({ songs: [{ id: 's1', title: 'Песня', artist: 'Автор', created: Date.now(), createdAt: Date.now(), difficulty: 3 }] });
    for (const tab of ['home', 'practice', 'tools', 'stats', 'settings']) {
      try { await melete.tab(tab); await page.waitForTimeout(500); } catch { report['tab:' + tab] = { error: 'нет вкладки' }; continue; }
      report['tab:' + tab] = await page.evaluate(scan); await shot(page, 'tab-' + tab);
    }
    errors.length = 0;
  });

  const IDS = ['metro', 'tuner', 'timer', 'audio', 'piano', 'drone', 'glider', 'theremin', 'theory', 'book', 'ear', 'beat', 'vocal', 'notes', 'studio', 'looper', 'spectrum', 'voice', 'bible', 'convert', 'together'];
  for (const id of IDS) for (const lay of ['F', 'HH', 'SS']) {
    test(id + ' ' + lay, async ({ page, melete, errors }) => {
      test.setTimeout(120_000);
      await melete.open({});
      const panes = lay === 'F' ? [id] : lay === 'HH' ? [id, 'metro'] : [id, 'metro'];
      try { await melete.free(lay, panes); } catch (e) { report[id + ':' + lay] = { error: String(e.message).slice(0, 120) }; return; }
      await page.waitForTimeout(800);
      report[id + ':' + lay] = await page.evaluate(scan); await shot(page, id + '-' + lay);
      errors.length = 0;
    });
  }
});
