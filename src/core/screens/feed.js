// «Экран зала» (слово автора 14.12.2026): на телефоне музыканта — то, что сейчас идёт на экран для зала из Holyrics или Deixis,
// крупно и своим шрифтом, чтобы не оборачиваться. Два вида: «Текст» (слова слайда, место Писания, следующий слайд, тональность
// и темп песни, отсчёт) и «Полный экран» (картинка слайда, как в зале: Писание, фото, PDF; текст — если картинки нет).
// Опрос — feedsrc.js (только пока экран открыт), разбор — feed.js. Настройки источника — на этом устройстве (app.device.feed,
// Holyrics — те же поля, что у загрузки песен: app.device.holyrics, плюс адрес веб-вывода).
import '../../ui/feed.css';
import { t } from '../../i18n/index.js';
import { esc, sheet, snav, toast } from '../../ui/index.js';
import { holdScreen } from '../screenon.js';
import { log } from '../log.js';
import { stageFont } from './stage.js';
import { createFeed, feedAvail } from '../feedsrc.js';
import { parseDeixisLink, holyricsWebUrl, metaLine, countdownLeft, countdownText } from '../feed.js';
import { apiBase } from '../holyrics.js';

export { feedAvail };
const FS_MIN = 18, FS_MAX = 96, FS_DEF = 44;
const X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const GEAR = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>';

export const feedCfg = (app) => {
  const d = app.device.feed || (app.device.feed = {});
  if (d.src !== 'deixis') d.src = 'holyrics';
  if (d.view !== 'full') d.view = 'text';
  if (typeof d.link !== 'string') d.link = '';
  const fs = Math.round(+d.fs || 0);
  d.fs = fs >= FS_MIN && fs <= FS_MAX ? fs : FS_DEF;
  return d;
};
const hrCfg = (app) => (app.device.holyrics ??= { addr: '', port: '', token: '' });
// Настроен ли источник: Holyrics — API (адрес и токен) или веб-вывод; Deixis — ссылка «Зрители» с ключом
export const feedReady = (app) => {
  const d = feedCfg(app), h = hrCfg(app);
  return d.src === 'deixis' ? !!parseDeixisLink(d.link) : (!!apiBase(h.addr, h.port) && !!String(h.token || '').trim()) || !!holyricsWebUrl(h.web);
};

let cur = null;
export const feedNow = () => cur;

// что сейчас — словами, когда слов на слайде нет
const label = (f) => {
  if (!f) return t('feed.wait');
  if (f.kind === 'black') return t('feed.k.black');
  if (f.kind === 'blank') return t('feed.k.blank');
  if (f.kind === 'logo') return t('feed.k.logo');
  if (['image', 'pdf', 'book', 'video', 'screen', 'quiz'].includes(f.kind)) return t('feed.k.' + f.kind) + (f.title ? ' · ' + f.title : '');
  return '';
};

// Новый вид Библии Deixis (f.sc, feed.js: deixisScripture) — как веб-экран зрителей Deixis (view.html): переводы друг под другом через
// тонкую черту, строка адреса внизу (или вверху) мельче, рядом ещё мельче — названия переводов и часть стиха «1/2»
export function verseHTML(sc) {
  const row = sc.ref || sc.part ? '<div class="fdscr">' + esc(sc.ref) + ((sc.modules || sc.part) ? '<small>' + esc([sc.modules, sc.part].filter(Boolean).join(' · ')) + '</small>' : '') + '</div>' : '';
  const blocks = sc.blocks.map((b) => '<div class="fdscb"><div>' + esc(b.text) + '</div>' + (b.label ? '<div class="fdlb">' + esc(b.label) + '</div>' : '') + '</div>').join('<div class="fddv" aria-hidden="true"></div>');
  return '<div class="fdsc" data-al="' + esc(sc.align) + '"' + (sc.size ? ' data-cap="' + sc.size + '"' : '') + '>' + (sc.top ? row : '') + '<div class="fdscv">' + blocks + '</div>' + (sc.top ? '' : row) + '</div>';
}

// Тело экрана для кадра f: заголовок (место, номер слайда), тональность и темп, слова или картинка, отсчёт, следующий слайд.
// view — 'text' | 'full', offset — поправка часов Deixis для отсчёта
export function frameHTML(f, { view = 'text', offset = 0 } = {}) {
  const sc = f && f.kind === 'verse' && f.sc && f.sc.blocks.length ? f.sc : null;
  const head = !sc && f && (f.ref || f.title) && f.kind !== 'black' ? '<div class="fdhead">' + esc(f.kind === 'verse' ? f.ref || f.title : f.title) + (f.slide ? '<span class="num">' + f.slide.n + '/' + f.slide.total + '</span>' : '') + '</div>' : '';
  const meta = f ? metaLine(f) : '';
  const full = view === 'full' && f && f.img && f.img.data;
  let main;
  if (f && f.kind === 'countdown') main = '<div class="fdcd num" data-cd>' + esc(countdownText(f.countdown, countdownLeft(f.countdown, offset))) + '</div>' + (f.countdown.label ? '<div class="fdlbl">' + esc(f.countdown.label) + '</div>' : '');
  else if (full) main = '<img class="fdimg" alt="' + esc(f.title || f.text.slice(0, 60)) + '" src="' + esc(f.img.data) + '">';
  else if (sc) main = verseHTML(sc);
  else if (f && f.text) main = '<div class="fdtext"><div class="fdlyr">' + esc(f.text) + '</div></div>';
  else main = '<div class="fdempty' + (f && f.kind === 'black' ? ' black' : '') + '">' + esc(label(f)) + '</div>';
  return head + (meta ? '<div class="fdmeta num">' + esc(meta) + '</div>' : '') + main +
    (f && f.next && !full ? '<div class="fdnext"><span>' + esc(t('feed.next')) + '</span>' + esc(f.next.split('\n').slice(0, 2).join(' / ')) + '</div>' : '');
}

// Предел кегля из «Вида Библии» (A−, A, A+ — доля меньшей стороны в зале) — той же долей от своего потолка A−/A+: A+ — сам потолок
const SC_CAP_REF = 0.085;
// Подогнать слова под экран: песня и старое Писание — stageFont по строкам; новый вид Библии — подбором кегля по настоящей вёрстке
// (переводы, черта и строка адреса вместе, без прокрутки и без разрыва слов), потолок — fs
export function fitFrame(el, fs) {
  const sc = el.querySelector('.fdsc');
  if (sc) {
    const cap = sc.dataset.cap ? Math.max(FS_MIN, Math.round(fs * Math.min(1, +sc.dataset.cap / SC_CAP_REF))) : fs;
    const fits = (px) => { sc.style.fontSize = px + 'px'; return sc.scrollHeight <= sc.clientHeight + 1 && sc.scrollWidth <= sc.clientWidth + 1; };
    if (fits(cap)) return;
    let lo = 12, hi = cap;
    for (let i = 0; i < 12 && hi - lo > 0.5; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
    sc.style.fontSize = Math.floor(lo) + 'px';
    return;
  }
  const box = el.querySelector('.fdtext'), ly = el.querySelector('.fdlyr');
  if (!box || !ly) return;
  const cs = getComputedStyle(ly), k = parseFloat(cs.lineHeight) / parseFloat(cs.fontSize) || 1.3;
  ly.style.fontSize = stageFont(ly.textContent, box.clientWidth - 8, box.clientHeight - 8, fs, k) + 'px';
}

// Открыть экран зала. way — откуда открыли (для журнала: «сцена», «выбор сцены»)
export function openFeed(app, way = 'кнопка') {
  if (!feedAvail()) { toast(t('feed.na')); return; }
  if (!feedReady(app)) { feedSettings(app, () => { if (feedReady(app)) openFeed(app, way); }); return; }
  if (cur) cur.close();
  const d = feedCfg(app);
  const S = { frame: null, offset: 0, st: { id: 'wait' }, el: null, cdT: 0, src: null };
  holdScreen('feed', true);
  const el = S.el = document.createElement('div');
  el.className = 'feed';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', t('feed.title'));
  document.body.appendChild(el);

  const srcName = () => (d.src === 'deixis' ? 'Deixis' : 'Holyrics');
  const top = () => '<div class="fdtop"><button class="sgic" data-fd="x" aria-label="' + esc(t('feed.close')) + '">' + X + '</button>' +
    '<span class="fdsrc" data-k="' + esc(S.st.id) + '">' + esc(srcName()) + '</span>' +
    '<div class="fdtabs" role="tablist">' + ['text', 'full'].map((v) => '<button role="tab" data-fdv="' + v + '" aria-selected="' + (d.view === v) + '">' + esc(t('feed.v.' + v)) + '</button>').join('') + '</div>' +
    '<button class="sgic txt" data-fdfs="-4" aria-label="' + esc(t('stage.smaller')) + '">A−</button><button class="sgic txt" data-fdfs="4" aria-label="' + esc(t('stage.bigger')) + '">A+</button>' +
    '<button class="sgic" data-fd="set" aria-label="' + esc(t('feed.settings')) + '">' + GEAR + '</button></div>';
  const statusHTML = () => S.st.id === 'error' ? '<div class="fdwarn" role="status"><b>' + esc(t('feed.err.' + (S.st.reason || 'net'), { src: srcName() })) + '</b><span>' + esc(t('feed.tip.' + (S.st.reason || 'net'))) + '</span></div>' : '';
  const body = () => frameHTML(S.frame, { view: d.view, offset: S.offset });
  const fit = () => fitFrame(el, d.fs);
  const render = () => {
    if (!S.el) return;
    el.classList.toggle('black', !!(S.frame && S.frame.kind === 'black'));
    el.innerHTML = top() + statusHTML() + '<div class="fdbody">' + body() + '</div>';
    fit();
    clearInterval(S.cdT);
    if (S.frame && S.frame.kind === 'countdown' && S.frame.countdown.running) S.cdT = setInterval(() => {
      const c = el.querySelector('[data-cd]');
      if (c && S.frame && S.frame.countdown) c.textContent = countdownText(S.frame.countdown, countdownLeft(S.frame.countdown, S.offset));
    }, 250);
  };

  const start = () => {
    const cfg = d.src === 'deixis' ? { src: 'deixis', link: d.link } : { src: 'holyrics', holyrics: { ...hrCfg(app) } };
    S.src = createFeed(cfg, {
      way,
      full: () => d.view === 'full',
      imgWidth: () => Math.min(1920, Math.round(Math.max(innerWidth, innerHeight) * Math.min(2, devicePixelRatio || 1))),
      onFrame: (f, x) => { S.frame = f; if (x && x.offset != null) S.offset = x.offset; render(); },
      onState: (st) => { S.st = st; render(); },
    });
    S.src.start();
  };
  const restart = () => { if (S.src) S.src.stop(); S.frame = null; S.st = { id: 'wait' }; render(); start(); };
  const onResize = () => fit();
  addEventListener('resize', onResize);

  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fd],[data-fdv],[data-fdfs]');
    if (!b) return;
    if (b.dataset.fd === 'x') close();
    else if (b.dataset.fd === 'set') feedSettings(app, () => { if (feedReady(app)) restart(); });
    else if (b.dataset.fdv) {
      if (d.view === b.dataset.fdv) return;
      d.view = b.dataset.fdv; app.saveDevice();
      log('feed', 'вид: ' + (d.view === 'full' ? 'полный экран' : 'текст'));
      if (S.src) S.src.refresh(); // картинки запрашиваются только в полном экране
      render();
    } else if (b.dataset.fdfs) {
      d.fs = Math.max(FS_MIN, Math.min(FS_MAX, d.fs + +b.dataset.fdfs)); app.saveDevice(); fit();
    }
  });

  function close() {
    if (!S.el) return;
    if (S.src) S.src.stop();
    clearInterval(S.cdT);
    removeEventListener('resize', onResize);
    holdScreen('feed', false);
    S.el.remove(); S.el = null;
    if (cur && cur.close === close) cur = null;
  }
  cur = { close, render };
  render();
  start();
  return cur;
}

// Источник экрана зала: Holyrics (адрес, порт, токен API — как для загрузки песен, и адрес веб-вывода) или Deixis (ссылка QR «Зрители»)
export function feedSettings(app, onDone = () => {}) {
  const d = feedCfg(app), h = hrCfg(app);
  const field = (o, k, label, ph, type = 'text', mode = 'text') => '<label class="cell"><span style="min-width:96px">' + esc(label) + '</span><input class="inp" data-fdk="' + o + '.' + k + '" type="' + type + '" inputmode="' + mode +
    '" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + esc(ph) + '" value="' + esc((o === 'h' ? h : d)[k] || '') + '" aria-label="' + esc(label) + '"></label>';
  sheet(() => snav(t('feed.title')) +
    '<div class="seg fdseg" role="group" aria-label="' + esc(t('feed.srcAria')) + '">' + ['holyrics', 'deixis'].map((s) => '<button type="button" data-fds="' + s + '" aria-pressed="' + (d.src === s) + '">' + (s === 'deixis' ? 'Deixis' : 'Holyrics') + '</button>').join('') + '</div>' +
    (d.src === 'deixis'
      ? '<div class="group">' + field('d', 'link', t('feed.link'), 'http://192.168.1.20:8095/view?k=…', 'url', 'url') + '<button class="cell act" data-fdqr>' + esc(t('feed.scan')) + '</button></div>' +
        '<p class="ftr">' + esc(t('feed.deixisHint')) + '</p>'
      : '<div class="group">' + field('h', 'addr', t('hr.addr'), '192.168.1.10', 'text', 'decimal') + field('h', 'port', t('hr.port'), '8091', 'text', 'numeric') + field('h', 'token', t('hr.token'), t('hr.tokenPh'), 'password') + '</div>' +
        '<p class="ftr">' + esc(t('feed.apiHint')) + '</p>' +
        '<div class="group">' + field('h', 'web', t('feed.web'), '192.168.1.10/stage-view/text', 'url', 'url') + '</div>' +
        '<p class="ftr">' + esc(t('feed.webHint')) + '</p>') +
    '<div class="fdok" aria-live="polite"></div>' +
    '<div class="group" style="margin-top:12px"><button class="cell act center b" data-fdgo>' + esc(t('feed.open')) + '</button></div>',
  (el, sh) => {
    const ok = el.querySelector('.fdok');
    el.addEventListener('input', (e) => {
      const k = e.target.dataset.fdk;
      if (!k) return;
      const [o, f] = k.split('.');
      (o === 'h' ? h : d)[f] = e.target.value.trim();
      app.saveDevice();
      if (ok) ok.textContent = '';
    });
    el.addEventListener('click', async (e) => {
      const s = e.target.closest('[data-fds]');
      if (s) { if (d.src !== s.dataset.fds) { d.src = s.dataset.fds; app.saveDevice(); log('feed', 'источник: ' + d.src); sh.update(); } return; }
      if (e.target.closest('[data-fdqr]')) {
        const { scanQR } = await import('./qrscan.js');
        const v = await scanQR((x) => !!parseDeixisLink(x));
        if (v) { d.link = v.trim(); app.saveDevice(); log('feed', 'ссылка Deixis отсканирована: ' + parseDeixisLink(v).base); sh.update(); }
        return;
      }
      if (e.target.closest('[data-fdgo]')) {
        if (!feedReady(app)) { ok.textContent = t(d.src === 'deixis' ? 'feed.needLink' : 'feed.needHr'); return; }
        sh.close();
      }
    });
  }, { onClose: onDone });
}
