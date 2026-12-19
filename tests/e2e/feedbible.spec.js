// «Экран зала»: новый вид Библии из Deixis 0.10.79 (deixis-app PR 20). Сам экран открывается только в приложении Capacitor (feedOk),
// поэтому здесь — его настоящая вёрстка: кадр из ответа /view/state (feed.js) → frameHTML и fitFrame (screens/feed.js) в слое .feed
// с feed.css. Образцы слайдов — tests/fixtures/deixis-bible.js: новый вид, часть длинного стиха, старый слайд «рядом».
import { test, expect } from './melete.js';
import * as BIBLE from '../fixtures/deixis-bible.js';

// Нарисовать кадр, как экран зала: .feed > .fdbody, потолок кегля fs; → размеры частей
async function draw(page, content, fs = 44) {
  return page.evaluate(async ({ poll, fs }) => {
    const { frameFromDeixis } = await import('/src/core/feed.js');
    const { frameHTML, fitFrame } = await import('/src/core/screens/feed.js');
    document.querySelector('.feed')?.remove();
    const el = document.createElement('div');
    el.className = 'feed';
    el.innerHTML = '<div class="fdtop" style="height:56px"></div><div class="fdbody">' + frameHTML(frameFromDeixis(poll).frame) + '</div>';
    document.body.appendChild(el);
    fitFrame(el, fs);
    const r = (q) => { const n = el.querySelector(q); if (!n) return null; const b = n.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, text: n.textContent }; };
    const sc = el.querySelector('.fdsc');
    return {
      sc: r('.fdsc'), blocks: [...el.querySelectorAll('.fdscb')].map((n) => { const b = n.firstChild.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }),
      dv: r('.fddv'), row: r('.fdscr'), small: r('.fdscr small'), head: r('.fdhead'), lyr: r('.fdlyr'),
      font: sc ? parseFloat(sc.style.fontSize) : 0, rowFont: sc ? parseFloat(getComputedStyle(el.querySelector('.fdscr')).fontSize) : 0,
      align: sc ? getComputedStyle(sc.querySelector('.fdscb')).textAlign : '',
      fits: sc ? sc.scrollHeight <= sc.clientHeight + 1 && sc.scrollWidth <= sc.clientWidth + 1 : true,
    };
  }, { poll: BIBLE.state(content), fs });
}

test('Экран зала: новый вид Библии — переводы друг под другом через черту, общий адрес внизу, названия переводов', async ({ page, melete, errors }) => {
  await melete.open();
  const v = await draw(page, BIBLE.stacked);
  expect(v.head).toBeNull(); // адрес — не заголовком сверху, а строкой внизу
  expect(v.blocks).toHaveLength(2);
  const [a, b] = v.blocks;
  expect(v.dv.y).toBeGreaterThan(a.y + a.h - 1); // черта — между переводами
  expect(b.y).toBeGreaterThan(v.dv.y + v.dv.h - 1);
  expect(v.dv.w).toBeGreaterThan(v.sc.w * 0.25); expect(v.dv.w).toBeLessThan(v.sc.w * 0.35); // тонкая, 30 % ширины
  expect(Math.abs(v.dv.x + v.dv.w / 2 - (v.sc.x + v.sc.w / 2))).toBeLessThan(2); // по центру
  expect(v.align).toBe('center');
  expect(v.row.y).toBeGreaterThan(b.y + b.h - 1); // адрес — под вторым переводом
  expect(v.row.text).toContain('От Иоанна 3:16 · John 3:16');
  expect(v.small.text).toBe('RST · KJV');
  expect(v.rowFont).toBeLessThan(v.font); // адрес мельче стиха
  expect(v.font).toBeGreaterThanOrEqual(20); // крупно, читается с пюпитра
  expect(v.fits).toBe(true); // всё помещается без прокрутки
  expect(errors).toEqual([]);
});

test('Экран зала: часть длинного стиха 1/2, выравнивание по левому краю и размер A− из слайда', async ({ page, melete, errors }) => {
  await melete.open();
  const big = await draw(page, { ...BIBLE.split, align: null, sizeLimit: null });
  const v = await draw(page, BIBLE.split);
  expect(v.small.text).toBe('RST · KJV · 2/2');
  expect(v.align).toBe('left');
  expect(Math.abs(v.dv.x - v.sc.x)).toBeLessThan(2); // черта — у левого края
  expect(Math.abs(v.blocks[0].x - v.sc.x)).toBeLessThan(2);
  expect(v.font).toBeLessThanOrEqual(Math.round(44 * 0.055 / 0.085)); // A− — меньше своего потолка
  expect(v.font).toBeLessThan(big.font);
  expect(v.fits).toBe(true);
  expect(errors).toEqual([]);
});

test('Экран зала: старый слайд «рядом в две колонки» — прежним видом (адрес сверху, тексты подряд)', async ({ page, melete, errors }) => {
  await melete.open();
  const v = await draw(page, BIBLE.sideBySide);
  expect(v.sc).toBeNull();
  expect(v.dv).toBeNull();
  expect(v.head.text).toBe('Пс 22:1');
  expect(v.lyr.text).toBe(BIBLE.sideBySide.blocks[0].text + '\n\n' + BIBLE.sideBySide.blocks[1].text);
  expect(v.lyr.y).toBeGreaterThan(v.head.y);
  expect(errors).toEqual([]);
});
