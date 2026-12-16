// Настоящие модули MyBible — только вручную: MYBIBLE_FIXTURES=/папка с файлами *.SQLite3 (в репозитории их нет: лицензии).
// Нет папки — тест пропускается. Проверяет, что разбор не падает на всех стихах и что сноски NRT23 находятся в своём модуле сносок.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { setSqlWasm } from '../src/core/songimport.js';
import { openModule, renderVerse } from '../src/core/mybible-study.js';
import { findFootnote, embeddedFootnotes } from '../src/core/mybible-foot.js';
import { CODE_OF } from '../src/core/mybible.js';
import { scanStrong } from '../src/core/strongsearch.js';
import { topWords } from '../src/core/strong.js';
import { formsOf, queryRegex, hitSnippet } from '../src/core/wordforms.js';
import { convertRef } from '../src/core/mybible-ref.js';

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

// Номера Стронга, словоформы, планы, нумерация, ссылки и заголовки на настоящих файлах (13.12.2026); время — в консоль
run('Стронг, словоформы, планы, справочники', () => {
  const find = (re) => files().find((f) => re.test(f));
  const esc = (x) => String(x);
  it('G976, G2532, H7225: обход по книгам по KJV, Orig, RST_; быстрее двух секунд на весь модуль', async () => {
    for (const re of [/KJV1769/, /Orig_/, /RST_\.SQLite3/]) {
      const f = find(re); if (!f) continue;
      const m = await open(f);
      for (const q of [{ pre: 'G', n: 976 }, { pre: 'G', n: 2532 }, { pre: 'H', n: 7225 }]) {
        const r = await scanStrong([{ id: bare(f), open: async () => m, orig: m.orig }], q, {});
        console.log(bare(f), q.pre + q.n, 'стихов', r.tally.verses, 'вхождений', r.tally.tags, r.ms + ' мс', JSON.stringify(topWords(m.orig ? r.tally.lemmas : r.tally.words, 3)));
        expect(r.failed).toEqual([]);
        expect(r.tally.verses).toBeGreaterThan(0);
        expect(r.ms).toBeLessThan(2000);
      }
      m.close();
    }
  }, 120_000);
  it('ru.dictionary: «замужней» → «замужний»; формы; поиск по словоформе в NRT23', async () => {
    const f = find(/ru\.dictionary/); if (!f) return;
    const w = await open(f);
    expect(w.type).toBe('wordforms');
    const t0 = performance.now();
    expect(w.standard('замужней')).toContain('замужний');
    console.log('словоформы: standard', Math.round(performance.now() - t0) + ' мс', 'формы «любовь»:', formsOf(w, 'любви').length);
    const tr = find(/NRT23\.SQLite3/);
    if (tr) {
      const b = await open(tr), re = queryRegex('замужней', w);
      let n = 0; const t1 = performance.now();
      for (const c of Object.keys(b.books)) for (let ch = 1; ch <= b.books[c]; ch++) b.raw(c, ch).forEach((r) => { if (hitSnippet(b.plain(r.t), re, esc)) n++; });
      console.log('NRT23: «замужней» по всем формам — стихов', n, Math.round(performance.now() - t1) + ' мс');
      expect(n).toBeGreaterThan(0);
      b.close();
    }
    w.close();
  }, 120_000);
  it('планы .plan, ReferenceData, ссылки, заголовки', async () => {
    for (const f of files().filter((x) => /\.plan\./i.test(x))) {
      const m = await open(f), t = m.table();
      console.log(bare(f), 'план «' + m.titleIn('ru') + '» дней', t.length, 'глав всего', t.flat().length, 'первый день', t[0].join(','));
      expect(t.length).toBeGreaterThan(10);
      m.close();
    }
    const ref = find(/ReferenceData/);
    if (ref) {
      const m = await open(ref);
      expect(m.type).toBe('reference');
      const n = m.numberingTable();
      expect(convertRef(n, 'en', 'ru', 'PSA', 3, 1)).toEqual({ ch: 3, v: 2 });
      console.log('ReferenceData: названия книг ru для Матфея', m.bookNames('ru').MAT.slice(0, 4).join(', '));
      m.close();
    }
    const x = find(/OBX\.crossreferences/);
    if (x) { const m = await open(x); const t0 = performance.now(); const c = m.chapter('JOH', 3); console.log('OBX Ин 3: стихов со ссылками', c.size, 'в 3:16 —', (c.get(16) || []).length, 'первая по голосам', JSON.stringify((c.get(16) || [])[0]), Math.round(performance.now() - t0) + ' мс'); expect(c.get(16).length).toBeGreaterThan(3); m.close(); }
    const s = find(/Links-s/);
    if (s) { const m = await open(s); const c = m.chapter('MAT', 3); console.log('Links-s Мф 3 заголовков', c.size); expect(c.size).toBeGreaterThan(0); m.close(); }
  }, 120_000);
});
