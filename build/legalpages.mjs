// Публичные страницы политики конфиденциальности и соглашения (нужны экрану согласия Google OAuth и магазинам):
// public/privacy.html и public/terms.html — из тех же текстов, что в приложении (src/core/legaltexts.js), три языка
// на одной странице (#ru, #en, #uz), без скриптов и внешних файлов. public/ целиком попадает в сборку, поэтому страницы
// открываются по постоянным адресам сайта проекта: …github.io/melete-app/privacy.html (веб-версия, из pre) и
// …/melete-app/show/privacy.html (витрина, из main).
// Пересобрать после правки текстов: `npm run legal` (tests/legal.test.js краснеет, если страницы отстали).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TOS, PRIV, TOS_DATE, PRIV_DATE, TITLES } from '../src/core/legaltexts.js';

const LANGS = [['ru', 'Русский'], ['en', 'English'], ['uz', 'Oʻzbekcha']];
const FILE = { priv: 'privacy.html', tos: 'terms.html' };
const OTHER = { priv: 'tos', tos: 'priv' };
const ED = { ru: 'Редакция от ', en: 'Version of ', uz: 'Tahrir sanasi: ' };
const APP = { ru: 'Melete — приложение для практики музыкантов', en: 'Melete — a practice app for musicians', uz: 'Melete — musiqachilar mashqi uchun ilova' };

export function pageHtml(kind) {
  const text = kind === 'priv' ? PRIV : TOS, date = kind === 'priv' ? PRIV_DATE : TOS_DATE, other = OTHER[kind];
  const nav = LANGS.map(([l, n]) => '<a href="#' + l + '" hreflang="' + l + '">' + n + '</a>').join(' · ');
  const parts = LANGS.map(([l]) => '<section id="' + l + '" lang="' + l + '"><h1>' + TITLES[kind][l] + '</h1><p class="sub">' + APP[l] + '</p>' +
    text[l] + '<p class="ed">' + ED[l] + date[l] + '</p><p class="ed"><a href="' + FILE[other] + '#' + l + '">' + TITLES[other][l] + '</a> · <a href="./">Melete</a></p></section>').join('\n');
  return '<!DOCTYPE html>\n<html lang="ru">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">\n' +
    '<title>Melete — ' + TITLES[kind].ru + ' · ' + TITLES[kind].en + ' · ' + TITLES[kind].uz + '</title>\n' +
    '<style>body{margin:0;font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1d1d1f;background:#fbfbfd}' +
    'main{max-width:760px;margin:0 auto;padding:24px 20px 64px}nav{position:sticky;top:0;background:inherit;padding:12px 0;border-bottom:1px solid #d2d2d7;font-weight:600}' +
    'a{color:#0a66c2}h1{font-size:28px;margin:40px 0 4px}h3{font-size:18px;margin:28px 0 6px}.sub,.ed{color:#6e6e73}section+section{border-top:1px solid #d2d2d7;margin-top:48px}' +
    '@media (prefers-color-scheme:dark){body{color:#f5f5f7;background:#111}nav{border-color:#333}section+section{border-color:#333}a{color:#5eb3ff}.sub,.ed{color:#a1a1a6}}</style>\n' +
    '</head>\n<body>\n<main>\n<nav>' + nav + '</nav>\n' + parts + '\n</main>\n</body>\n</html>\n';
}

export const PAGES = Object.entries(FILE).map(([kind, file]) => ({ kind, file: 'public/' + file }));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const p of PAGES) { writeFileSync(p.file, pageHtml(p.kind)); console.log('записано', p.file); }
}
