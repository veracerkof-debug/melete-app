// PostCSS-плагин: запасное значение для color-mix() (Chromium 111+), чтобы на старых Android WebView (граница — 80)
// цвета не пропадали: перед объявлением с color-mix() вставляется такое же с «доминирующим» цветом смеси. Свежие браузеры
// берут второе (с color-mix), старые не понимают его и остаются на первом. Доля первого цвета ≥ 50 % — берём первый,
// иначе второй (прозрачный фон остаётся прозрачным, подложка — подложкой). Не трогает пользовательские свойства (--x: …).
// Чистая функция fallbackOf — в тесте (tests/colormix.test.js).

// Разбор верхнего уровня скобок: → индекс закрывающей скобки для открывающей в i
const closeOf = (s, i) => { let d = 0; for (let k = i; k < s.length; k++) { if (s[k] === '(') d++; else if (s[k] === ')') { d--; if (!d) return k; } } return -1; };
const splitTop = (s) => { const out = []; let d = 0, cur = ''; for (const c of s) { if (c === '(') d++; if (c === ')') d--; if (c === ',' && !d) { out.push(cur.trim()); cur = ''; } else cur += c; } out.push(cur.trim()); return out; };
// «цвет [N%]» → { color, pct|null }; процент может стоять до цвета; calc()/var() в проценте — неизвестно (null)
function part(s) {
  s = s.trim(); let m = /^(.*?)\s+(-?[\d.]+)%$/.exec(s); if (m && !/calc\($/.test(m[1])) return { color: m[1].trim(), pct: +m[2] };
  m = /^(-?[\d.]+)%\s+(.*)$/.exec(s); if (m) return { color: m[2].trim(), pct: +m[1] };
  return { color: s.replace(/\s+(calc\(.*\)|var\(--[^)]*\))\s*$/, '').trim(), pct: null };
}
// Заменить все color-mix(...) в значении на доминирующий цвет; вложенные — изнутри наружу
export function fallbackOf(value) {
  let v = String(value), guard = 0;
  while (guard++ < 20) {
    const i = v.lastIndexOf('color-mix('); if (i < 0) break;
    const open = i + 'color-mix'.length, end = closeOf(v, open); if (end < 0) break;
    const args = splitTop(v.slice(open + 1, end)); // [in srgb, c1 p1, c2 p2]
    let pick = '';
    if (args.length >= 3) {
      const a = part(args[1]), b = part(args[2]);
      const p1 = a.pct != null ? a.pct : b.pct != null ? 100 - b.pct : 50;
      pick = p1 >= 50 ? a.color : b.color;
    } else pick = args[1] ? part(args[1]).color : 'transparent';
    v = v.slice(0, i) + pick + v.slice(end + 1);
  }
  return v;
}
// Запас кладётся не рядом в том же правиле (минификатор lightningcss выкидывает «перекрытое» объявление цвета), а отдельным
// блоком сразу после правила: @supports not (color: color-mix(…)) { то же правило только с запасными значениями }.
// Свежие браузеры блок пропускают целиком, старые (Chromium < 111) применяют.
const COND = '(color: color-mix(in srgb, red, blue))';
export const colorMixFallback = () => ({
  postcssPlugin: 'melete-color-mix-fallback',
  OnceExit(root, { AtRule }) {
    const rules = [];
    root.walkRules((r) => {
      for (let p = r.parent; p && p.type !== 'root'; p = p.parent) if (p.type === 'atrule' && /keyframes$/i.test(p.name)) return; // внутри @keyframes — не трогаем
      if (r.parent && r.parent.type === 'atrule' && r.parent.name === 'supports' && r.parent.params.startsWith('not ' + COND)) return;
      if (r.some((n) => n.type === 'decl' && !n.prop.startsWith('--') && n.value.includes('color-mix('))) rules.push(r);
    });
    rules.forEach((r) => {
      const fb = []; r.each((n) => {
        if (n.type !== 'decl' || n.prop.startsWith('--') || !n.value.includes('color-mix(')) return;
        const v = fallbackOf(n.value); if (v && v !== n.value) fb.push(n.clone({ value: v }));
      });
      if (!fb.length) return;
      const copy = r.clone({ nodes: [] }); fb.forEach((d) => copy.append(d));
      const at = new AtRule({ name: 'supports', params: 'not ' + COND }); at.append(copy);
      r.after(at);
    });
  },
});
colorMixFallback.postcss = true;
