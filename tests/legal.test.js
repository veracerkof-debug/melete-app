// Правовые тексты: соглашение и политика есть на ru/en/uz, не пустые и одинаково устроены; версия соглашения — в формате;
// окно «Соглашение обновлено» — только у тех, кто принимал прежнюю редакцию; публичные страницы не отстали от текстов.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { TOS_VER, TOS_VER_RE, LEGAL_LANGS, legalLang, tosChanged } from '../src/core/legal.js';
import { TOS, PRIV, TOS_DATE, PRIV_DATE, TITLES, tosHtml, privHtml, OFL_TEXT } from '../src/core/legaltexts.js';
import { PAGES, pageHtml } from '../build/legalpages.mjs';

const plain = (s) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const heads = (s) => (s.match(/<h3>/g) || []).length;

describe('пользовательское соглашение', () => {
  it('есть на русском, английском и узбекском, текст не пустой', () => {
    expect(LEGAL_LANGS).toEqual(['ru', 'en', 'uz']);
    for (const l of LEGAL_LANGS) {
      expect(typeof TOS[l], l).toBe('string');
      expect(plain(TOS[l]).length, l).toBeGreaterThan(4000);
      expect(TITLES.tos[l], l).toBeTruthy();
      expect(TOS_DATE[l], l).toBeTruthy();
    }
  });
  it('во всех языках одни и те же разделы: число и номера заголовков совпадают', () => {
    const nums = (s) => [...s.matchAll(/<h3>(\d+)\./g)].map((m) => +m[1]);
    for (const l of LEGAL_LANGS) {
      expect(heads(TOS[l]), l).toBe(heads(TOS.ru));
      expect(nums(TOS[l]), l).toEqual(nums(TOS.ru));
    }
    expect(nums(TOS.ru)).toEqual(Array.from({ length: heads(TOS.ru) }, (_, i) => i + 1));
  });
  it('новые пункты на месте: нейросети, обмен между устройствами, GitHub, MyBible, показ для зала', () => {
    for (const l of LEGAL_LANGS) for (const w of ['OpenAI', 'GitHub', 'MyBible', 'GPL-3.0', '4hun4hunkim@gmail.com']) expect(TOS[l], l + ' ' + w).toContain(w);
    expect(TOS.ru).toMatch(/Нейросети/);
    expect(TOS.ru).toMatch(/Обмен между устройствами/);
    expect(TOS.ru).toMatch(/экране для зала/);
  });
  it('апостроф узбекского — «ʻ», без прямого апострофа в oʻ и gʻ', () => {
    expect(TOS.uz).not.toMatch(/[og]'/i);
    expect(PRIV.uz).not.toMatch(/[og]'/i);
  });
});

describe('политика конфиденциальности', () => {
  it('есть на трёх языках, разделы совпадают, Google и Limited Use названы', () => {
    for (const l of LEGAL_LANGS) {
      expect(plain(PRIV[l]).length, l).toBeGreaterThan(5000);
      expect(heads(PRIV[l]), l).toBe(heads(PRIV.ru));
      expect(PRIV[l], l).toContain('drive.file');
      expect(PRIV[l], l).toContain('Limited Use');
      expect(PRIV_DATE[l], l).toBeTruthy();
    }
  });
});

describe('язык текста и версия', () => {
  it('язык интерфейса выбирает текст; греческий и неизвестный — английский', () => {
    expect(legalLang('ru')).toBe('ru');
    expect(legalLang('uz')).toBe('uz');
    expect(legalLang('el')).toBe('en');
    expect(legalLang(undefined)).toBe('en');
    expect(tosHtml('uz')).toContain(TOS.uz);
    expect(tosHtml('uz')).toContain(TOS_DATE.uz);
    expect(privHtml('el')).toContain(PRIV.en);
    expect(OFL_TEXT).toMatch(/^SIL OPEN FONT LICENSE/);
  });
  it('TOS_VER — дата и номер редакции', () => {
    expect(TOS_VER).toMatch(TOS_VER_RE);
    expect(TOS_VER).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/);
    expect(Number.isNaN(Date.parse(TOS_VER.split('.')[0]))).toBe(false);
  });
  it('окно новой редакции: только у принимавших прежнюю', () => {
    const profile = { name: 'A' };
    expect(tosChanged({ profile, tosOk: '2026-10-14.1' })).toBe(true);
    expect(tosChanged({ profile, tosOk: TOS_VER })).toBe(false);
    expect(tosChanged({ profile })).toBe(false); // данные до соглашения
    expect(tosChanged({ tosOk: '2026-10-14.1' })).toBe(false); // первый запуск — согласие при регистрации
    expect(tosChanged(null)).toBe(false);
  });
});

describe('публичные страницы', () => {
  it('public/privacy.html и public/terms.html совпадают с текстами (иначе — npm run legal)', () => {
    expect(PAGES.map((p) => p.file).sort()).toEqual(['public/privacy.html', 'public/terms.html']);
    for (const p of PAGES) expect(readFileSync(p.file, 'utf8'), p.file).toBe(pageHtml(p.kind));
  });
  it('на странице три языка, без скриптов и внешних адресов кроме ссылок', () => {
    const h = pageHtml('priv');
    for (const l of LEGAL_LANGS) { expect(h).toContain('id="' + l + '" lang="' + l + '"'); expect(h).toContain(PRIV[l]); }
    expect(h).not.toMatch(/<script|<link|src=/i);
  });
});
