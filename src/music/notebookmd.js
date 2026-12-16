// «Блокнот»: обмен с Markdown и простым текстом — чистые функции без DOM (оформление внутри блока — notebookfmt.js).
import { newBlock, plain, LIMITS } from './notebook.js';
import { parseInline, stripMarks } from './notebookfmt.js';

/* ---------- Markdown: страница → текст ---------- */

const mdEsc = (s) => String(s || '');
// Оформление блока → Markdown (подчёркивание — <u>, выделение — ==…==)
function inlineToMd(text) {
  return parseInline(text).map((r) => {
    let t = plain(r.t).replace(/\[\[([^\]]*)\]\]/g, '[[$1]]');
    if (!t) return '';
    const pad = /^(\s*)([\s\S]*?)(\s*)$/.exec(t); // маркеры — вплотную к тексту
    let core = pad[2];
    if (!core) return t;
    if (r.u) core = '<u>' + core + '</u>';
    if (r.s) core = '~~' + core + '~~';
    if (r.h) core = '==' + core + '==';
    if (r.i) core = '*' + core + '*';
    if (r.b) core = '**' + core + '**';
    if (r.href) core = '[' + core + '](' + r.href + ')';
    return pad[1] + core + pad[3];
  }).join('');
}

// Страница → Markdown; pages — все страницы (для блока «подстраницы»)
export function toMarkdown(page, { pages = [], untitled = '' } = {}) {
  const lines = [];
  const head = (page.title || '').trim() || untitled;
  if (head) lines.push('# ' + head, '');
  const kids = (pages || []).filter((x) => x.parent === page.id).sort((a, b) => a.createdAt - b.createdAt);
  let n = {}; // нумерация по глубине
  page.blocks.forEach((b, i) => {
    const d = b.d || 0, pad = '  '.repeat(d), tx = inlineToMd(b.text);
    if (b.t === 'ol') n[d] = (n[d] || 0) + 1; else n[d] = 0;
    Object.keys(n).forEach((k) => { if (+k > d) delete n[k]; });
    const prev = page.blocks[i - 1];
    const sep = () => { if (lines.length && lines.at(-1) !== '') lines.push(''); };
    switch (b.t) {
      case 'h': sep(); lines.push('#'.repeat(Math.min(6, (b.lv || 1) + 1)) + ' ' + tx); lines.push(''); break;
      case 'li': lines.push(pad + '- ' + tx); break;
      case 'ol': lines.push(pad + n[d] + '. ' + tx); break;
      case 'todo': lines.push(pad + '- [' + (b.done ? 'x' : ' ') + '] ' + tx); break;
      case 'toggle': lines.push(pad + '- ' + tx); break;
      case 'quote': sep(); lines.push('> ' + tx.split('\n').join('\n> ')); lines.push(''); break;
      case 'callout': sep(); lines.push('> [!NOTE]', '> ' + tx.split('\n').join('\n> ')); lines.push(''); break;
      case 'hr': sep(); lines.push('---', ''); break;
      case 'code': case 'chords': sep(); lines.push('```' + (b.t === 'chords' ? 'chords' : ''), plain(b.text), '```', ''); break;
      case 'table': {
        sep();
        const rows = b.rows && b.rows.length ? b.rows : [['']];
        const w = Math.max(...rows.map((r) => r.length)), cell = (s) => mdEsc(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
        const row = (r) => '| ' + Array.from({ length: w }, (x, c) => cell(r[c] || '')).join(' | ') + ' |';
        lines.push(row(rows[0]), '| ' + Array.from({ length: w }, () => '---').join(' | ') + ' |');
        rows.slice(1).forEach((r) => lines.push(row(r)));
        lines.push('');
        break;
      }
      case 'sub': sep(); kids.forEach((k) => lines.push('- [[' + (k.title.trim() || untitled) + ']]')); lines.push(''); break;
      case 'link': case 'media': sep(); lines.push(inlineToMd(b.text)); lines.push(''); break;
      case 'setlist': { // живой сет-лист — состав на момент последнего показа (снимок)
        sep();
        const sn = b.snap || { title: '', songs: [] };
        if (sn.title) lines.push('**' + sn.title + '**');
        sn.songs.forEach((x, k) => lines.push((k + 1) + '. ' + x.title + (x.key ? ' · ' + x.key : '')));
        lines.push('');
        break;
      }
      default:
        if (prev && prev.t !== 'p' && prev.t !== 'h') sep();
        lines.push(pad + tx);
    }
  });
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

// Страница → простой текст (без разметки)
export function toText(page, { untitled = '' } = {}) {
  const out = [];
  const head = (page.title || '').trim() || untitled;
  if (head) out.push(head, '');
  const n = {};
  page.blocks.forEach((b) => {
    const d = b.d || 0, pad = '  '.repeat(d), tx = plain(stripMarks(b.text));
    if (b.t === 'ol') n[d] = (n[d] || 0) + 1; else n[d] = 0;
    Object.keys(n).forEach((k) => { if (+k > d) delete n[k]; });
    if (b.t === 'li' || b.t === 'toggle') out.push(pad + '• ' + tx);
    else if (b.t === 'ol') out.push(pad + n[d] + '. ' + tx);
    else if (b.t === 'todo') out.push(pad + (b.done ? '[x] ' : '[ ] ') + tx);
    else if (b.t === 'hr') out.push('—');
    else if (b.t === 'table') (b.rows || []).forEach((r) => out.push(r.join('\t')));
    else if (b.t === 'code' || b.t === 'chords') out.push(plain(b.text));
    else if (b.t === 'setlist') { const sn = b.snap || { title: '', songs: [] }; if (sn.title) out.push(sn.title); sn.songs.forEach((x, k) => out.push((k + 1) + '. ' + x.title + (x.key ? ' · ' + x.key : ''))); }
    else if (b.t === 'sub') { /* подстраницы в текст не идут */ } else out.push(pad + tx);
  });
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/* ---------- Markdown → блоки ---------- */

// Markdown-разметка внутри строки → разметка блокнота
export function mdInline(s) {
  let x = String(s || '').replace(/[\uE010\uE011]/g, '');
  x = x.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '\uE010$1\uE011').replace(/__(?=\S)([\s\S]*?\S)__/g, '\uE010$1\uE011');
  x = x.replace(/(?<![*\w])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![*\w])/g, '_$1_');
  x = x.replace(/<u>([\s\S]*?)<\/u>/gi, '++$1++').replace(/<\/?[a-z][^>]*>/gi, '');
  return x.replace(/\uE010/g, '**').replace(/\uE011/g, '**');
}
const SPLIT_ROW = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));

// Текст с Markdown → { title, blocks }; resolve(название) → строка-ссылка на страницу блокнота или '' (для [[Название]])
export function fromMarkdown(src, { resolve = null } = {}) {
  let lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
  let title = '';
  const h1 = lines.filter((l) => /^#\s+\S/.test(l));
  const first = lines.findIndex((l) => l.trim());
  let shift = 0;
  if (h1.length === 1 && first >= 0 && /^#\s+\S/.test(lines[first])) { title = lines[first].replace(/^#\s+/, '').trim(); lines.splice(first, 1); shift = 1; }
  const blocks = [], link = (s) => {
    const t = mdInline(s);
    return resolve ? t.replace(/\[\[([^\]\[|]+)\]\]/g, (m, name) => resolve(name.trim()) || m) : t;
  };
  const add = (t, text = '', extra = {}) => { if (blocks.length < LIMITS.blocks) blocks.push(newBlock(t, text, extra)); };
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim()) continue;
    let m;
    if ((m = /^\s*```(\w*)/.exec(raw))) {
      const body = [];
      while (++i < lines.length && !/^\s*```/.test(lines[i])) body.push(lines[i]);
      add(m[1] === 'chords' ? 'chords' : 'code', body.join('\n'));
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(raw)) {
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(SPLIT_ROW(lines[i]).map((c) => mdInline(c).replace(/<br\s*\/?>/gi, '\n'))); i++; }
      i--;
      add('table', '', { rows });
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(raw)) { add('hr'); continue; }
    if ((m = /^(#{1,6})\s+(.*)$/.exec(raw))) { add('h', link(m[2]), { lv: Math.max(1, Math.min(3, m[1].length - shift)) }); continue; }
    if ((m = /^\s*>\s?\[!\w+\]\s*(.*)$/.exec(raw))) {
      const body = [m[1]];
      while (i + 1 < lines.length && /^\s*>/.test(lines[i + 1])) body.push(lines[++i].replace(/^\s*>\s?/, ''));
      add('callout', link(body.filter((x, k) => x || k).join('\n').trim()));
      continue;
    }
    if ((m = /^\s*>\s?(.*)$/.exec(raw))) { add('quote', link(m[1])); continue; }
    const ind = /^(\s*)/.exec(raw)[1].replace(/\t/g, '  ').length, d = Math.min(LIMITS.depth, Math.floor(ind / 2));
    if ((m = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(raw))) { add('todo', link(m[2]), { done: m[1] !== ' ', d }); continue; }
    if ((m = /^\s*[-*+•]\s+(.*)$/.exec(raw))) { add('li', link(m[1]), { d }); continue; }
    if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(raw))) { add('ol', link(m[1]), { d }); continue; }
    add('p', link(raw.trim()));
  }
  return { title, blocks };
}
// Стоит ли превращать вставленное в блоки: несколько непустых строк
export const looksLikeMarkdown = (text) => String(text || '').split('\n').filter((l) => l.trim()).length >= 2;
