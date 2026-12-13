// Настоящие модули MyBible — только вручную: MYBIBLE_FIXTURES=/папка с файлами *.SQLite3 (в репозитории их нет: лицензии).
// Нет папки — тест пропускается. Проверяет, что разбор не падает на всех стихах и что сноски NRT23 находятся в своём модуле сносок.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { setSqlWasm } from '../src/core/songimport.js';
import { openModule, renderVerse } from '../src/core/mybible-study.js';
import { findFootnote, embeddedFootnotes } from '../src/core/mybible-foot.js';
import { CODE_OF } from '../src/core/mybible.js';

const DIR = process.env.MYBIBLE_FIXTURES;
const run = DIR && existsSync(DIR) ? describe : describe.skip;
setSqlWasm(resolve('node_modules/sql.js/dist/sql-wasm.wasm'));
const files = () => readdirSync(DIR).filter((f) => /\.sqlite3$/i.test(f));
const bare = (f) => f.replace(/^[0-9a-f]{8}-/, ''); // загрузки автора идут с префиксом-хешем
const open = (f) => openModule(new Uint8Array(readFileSync(join(DIR, f))), bare(f));

run('настоящие модули', () => {
  it('все модули открываются, тип определяется', async () => {
    for (const f of files()) {
      if (/ReferenceData/.test(f)) continue;
      const t0 = performance.now();
      try { const m = await open(f); console.log(bare(f), m.type, Math.round(performance.now() - t0) + ' мс'); m.close(); }
      catch (e) { console.log(bare(f), 'не модуль MyBible:', e.reason || e.message); }
    }
  }, 120_000);
  it('все стихи всех переводов разбираются без падений; время', async () => {
    for (const f of files().filter((x) => !/\.(commentaries|dictionary|crossreferences|subheadings|plan)\./i.test(x) && !/ReferenceData/.test(x))) {
      let m; try { m = await open(f); } catch { continue; }
      if (m.type !== 'bible') { m.close(); continue; }
      let n = 0, feet = 0; const t0 = performance.now();
      for (const c of Object.keys(m.books)) for (let ch = 1; ch <= m.books[c]; ch++) m.raw(c, ch).forEach((r) => { renderVerse(r.t, { prefix: 'H', strong: true, footLabel: 'x' }); embeddedFootnotes(r.t); n++; if (/<f>/i.test(r.t)) feet++; });
      console.log(bare(f), 'стихов', n, 'со сносками', feet, Math.round(performance.now() - t0) + ' мс');
      expect(n).toBeGreaterThan(1000);
      m.close();
    }
  }, 300_000);
  it('NRT23: каждая метка <f> в Евангелии от Матфея находит текст в NRT23.commentaries', async () => {
    const tr = files().find((f) => /NRT23\.SQLite3$/i.test(f)), cm = files().find((f) => /NRT23\.commentaries/i.test(f));
    if (!tr || !cm) return;
    const b = await open(tr), c = await open(cm);
    expect(c.footnotes).toBe(true);
    expect(c.abbr).toBe(b.abbr);
    let marks = 0, found = 0;
    for (let ch = 1; ch <= b.books.MAT; ch++) b.raw('MAT', ch).forEach((r) => {
      for (const m of String(r.t).matchAll(/<f>(\[\d+\])<\/f>/g)) { marks++; if (findFootnote(m[1], { external: () => c.verse('MAT', ch, r.v) }).source === 'external') found++; }
    });
    console.log('NRT23 Матфей: меток', marks, 'найдено', found);
    expect(marks).toBeGreaterThan(100);
    expect(found).toBe(marks);
    b.close(); c.close();
  }, 120_000);
  it('RST_.commentaries и KJVOLD-c: примечания к стиху находятся', async () => {
    for (const f of files().filter((x) => /RST_\.commentaries|KJVOLD-c/i.test(x))) {
      const m = await open(f);
      const hits = m.verse('MAT', 5, 22);
      console.log(bare(f), 'MAT 5:22 →', hits.length);
      expect(hits.length).toBeGreaterThan(0);
      m.close();
    }
  }, 60_000);
});
void CODE_OF;
