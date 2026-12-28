// Подключение нейросети в три шага (макет автора 13.12.2026, «лёгкое, интуитивное, быстрое, понятное»): сервис → ключ и модель словами
// «Быстрая / Умная / Мощная» → проверка связи и «на связи». Шторка на весь экран; логика — app.ai (save, addAgent, ping), без новых запросов:
// проверка — тот же короткий ping, что и у «Проверить связь». Ключ вставляется из буфера кнопкой (не из сети). «Где взять ключ» — только текст,
// ссылок приложение само не открывает (правило 3). Без ключа — подсказка про «копировать и вставлять» (чат студии).
import { t, getLang } from '../../i18n/index.js';
import { esc, sheet, toast } from '../../ui/index.js';
import { PRESETS, tiersOf, defTier } from '../ai/presets.js';
import { FORMATS, checkUrl } from '../ai/config.js';
import { brandOf } from '../ai/brand.js';
import { mascotName } from '../ai/index.js';
import { log } from '../log.js';
import { badge } from './aibadge.js';

const svg = (d, w = 22, sw = 1.9) => '<svg viewBox="0 0 24 24" width="' + w + '" height="' + w + '" fill="none" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const BACK = svg('<path d="M15 5l-7 7 7 7"/>', 24, 2);
const PASTE = svg('<rect x="6" y="5" width="12" height="16" rx="2"/><path d="M9 5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1"/>', 18);
const COPY = svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>', 20);
const CHECK = svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 44, 3);
const OTHER = { id: 'own', name: '', co: '', mark: '…', hue: 150 };

// → { add } — добавить нового агента (иначе настраивается выбранный, если он пустой); onOpenChat — «Открыть чат»; onDone — после закрытия
export function openConnect(app, { add = false, onSettings = () => {}, onOpenChat = null, onDone = () => {} } = {}) {
  const ai = app.ai;
  const st = { step: 0, prov: null, key: '', tier: '', model: '', fmt: 'openai', url: '', err: '', where: false, ms: 0, done: false };
  let created = null, target = null, prevAgent = ai.cfg().agent;
  const provs = PRESETS.map((p) => ({ p, b: brandOf({ model: p.def || (p.models || [])[0] || '', url: p.url }) }));
  const isOwn = () => st.prov === OTHER, isFree = () => !isOwn() && !tiersOf(st.prov).length; // «Своя» модель: вписывается
  const title = () => (isOwn() ? t('ai.c.other') : st.prov.name);
  const finish = () => {
    // закрыли, не подключив: новый пустой агент убираем, прежний возвращаем — в списке не остаётся «Агент 2» без ключа
    if (!st.done && created) { try { ai.removeAgent(created); ai.selectAgent(prevAgent); log('ai', 'мастер подключения закрыт без подключения: пустой агент убран', 'i'); } catch (e) { log('ai', 'мастер: не убрал пустого агента — ' + String((e && e.message) || e).slice(0, 80), 'w'); } }
    try { onDone(); } catch { /* */ }
  };
  const dot = () => (st.step === 1 || st.step === 2 ? 1 : st.step === 3 ? 2 : 0);
  // back: true — шаг назад, false — закрыть, null — без кнопки (идёт проверка / готово)
  const head = (back) => '<div class="snav aitop">' + (back === null ? '<span></span>' : '<button class="ic sm l" ' + (back ? 'data-ac="back"' : 'data-close') + ' aria-label="' + esc(t('panel.back')) + '">' + BACK + '</button>') + '<div class="t">' + esc(t('ai.c.title')) + '</div><span></span></div>' +
    '<div class="aidots" role="img" aria-label="' + esc(t('ai.c.step', { n: dot() + 1 })) + '">' + [0, 1, 2].map((i) => '<i' + (i <= dot() ? ' class="on"' : '') + '></i>').join('') + '</div>';

  const s0 = () => head(false) + '<div class="aicw"><h2 class="aicwh">' + esc(t('ai.c.s0')) + '</h2><p class="aicws">' + esc(t('ai.c.s0sub')) + '</p><div class="aitiles">' +
    provs.map(({ p, b }) => '<button class="aitile" data-ac="prov" data-id="' + p.id + '">' + badge(b, 40) + '<span class="grow"><b>' + esc(p.name) + '</b><i>' + esc(p.co) + '</i></span></button>').join('') +
    '<button class="aitile" data-ac="prov" data-id="own">' + badge({ hue: OTHER.hue, mark: OTHER.mark }, 40) + '<span class="grow"><b>' + esc(t('ai.c.other')) + '</b><i>' + esc(t('ai.c.otherSub')) + '</i></span></button></div>' +
    '<button class="aiwide" data-ac="manual">' + COPY + esc(t('ai.c.manual')) + '</button></div>';

  const sManual = () => head(true) + '<div class="aicw"><h2 class="aicwh">' + esc(t('ai.c.manual')) + '</h2><p class="aicws">' + esc(t('ai.c.manualText')) + '</p></div><div class="aicfoot"><button class="aicta" data-ac="studio">' + esc(t('ai.c.manualOpen')) + '</button></div>';

  const s1 = () => {
    const b = isOwn() ? { hue: OTHER.hue, mark: OTHER.mark } : brandOf({ model: st.prov.def || '', url: st.prov.url });
    const ready = !!st.key.trim();
    let mid = '';
    if (isOwn()) {
      mid = '<div class="aicl">' + esc(t('ai.format')) + '</div><div class="seg aiseg2" role="group">' + FORMATS.map((f) => '<button type="button" data-ac="fmt" data-v="' + f + '" aria-pressed="' + (st.fmt === f) + '"' + (st.fmt === f ? ' class="on"' : '') + '>' + t('ai.fmt.' + f) + '</button>').join('') + '</div>' +
        '<div class="aicl">' + esc(t('ai.url')) + '</div><input class="ain" data-acf="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(st.url) + '" placeholder="' + (st.fmt === 'anthropic' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1') + '" aria-label="' + esc(t('ai.url')) + '">' +
        '<div class="aicl">' + esc(t('ai.c.modelName')) + '</div><input class="ain" data-acf="model" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(st.model) + '" aria-label="' + esc(t('ai.c.modelName')) + '">';
    } else if (isFree()) {
      mid = '<div class="aicl">' + esc(t('ai.c.modelName')) + '</div><input class="ain" data-acf="model" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(st.model) + '" placeholder="openai/gpt-4o" aria-label="' + esc(t('ai.c.modelName')) + '">';
    } else {
      mid = '<div class="aicl">' + esc(t('ai.c.model')) + '</div><div class="aitiers">' + tiersOf(st.prov).map((x) => '<button class="aitier' + (st.tier === x.id ? ' on' : '') + '" data-ac="tier" data-id="' + x.id + '" aria-pressed="' + (st.tier === x.id) + '"><span class="grow"><b>' + esc(t('ai.tier.' + x.id)) + '</b><i>' + esc(t('ai.tier.' + x.id + '.sub')) + '</i></span><em>' + esc(x.model) + '</em></button>').join('') + '</div>';
    }
    return head(true) + '<div class="aicw"><div class="aicprov">' + badge(b, 48) + '<h2 class="aicwh">' + esc(title()) + '</h2></div>' +
      '<div class="aicl">' + esc(t('ai.c.key')) + '</div><div class="aikey"><input class="ain' + (st.err ? ' bad' : ready ? ' okk' : '') + '" data-acf="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(st.key) + '" placeholder="' + (isOwn() ? '' : 'sk-…') + '" aria-label="' + esc(t('ai.c.key')) + '"><button class="aib" data-ac="paste">' + PASTE + esc(t('ai.c.paste')) + '</button></div>' +
      '<button class="link aiwhere" data-ac="where" aria-expanded="' + st.where + '">' + esc(t('ai.c.where')) + '</button>' + (st.where ? '<p class="aihelp">' + esc(t('ai.c.where.' + (isOwn() ? 'own' : st.prov.id))) + '</p>' : '') +
      mid + (st.err ? '<div class="aierr" role="alert">' + esc(st.err) + '</div>' : '') + '</div>' +
      '<div class="aicfoot"><p class="aicnote">' + esc(t('ai.c.local')) + '</p><button class="aicta' + (ready ? '' : ' off') + '" data-ac="check">' + esc(t('ai.c.check')) + '</button></div>';
  };

  const s2 = () => head(null) + '<div class="aicmid"><div class="aispin" aria-hidden="true"></div><div class="aicwh" role="status">' + esc(t('ai.c.checking')) + '</div><p class="aicws">' + esc(t('ai.c.checkingSub')) + '</p></div>';

  const s3 = () => {
    const c = ai.cfg(), b = brandOf(c), any = Object.values(c.access).some((v) => v !== 'none');
    const sec = (Math.max(1, Math.round(st.ms / 100)) / 10).toLocaleString(getLang() === 'uz' ? 'uz' : getLang() === 'en' ? 'en' : 'ru');
    return head(null) + '<div class="aicmid"><div class="aiokc" aria-hidden="true">' + CHECK + '</div><h2 class="aicwh">' + esc(t('ai.c.ok', { name: mascotName() })) + '</h2>' +
      '<p class="aicws">' + esc(t('ai.c.okSub', { brand: b.name, s: sec })) + '<br>' + esc(t(any ? 'ai.c.okSome' : 'ai.c.okNone')) + '</p></div>' +
      '<div class="aicfoot"><button class="aicta" data-ac="chat">' + esc(t('ai.open')) + '</button><button class="aiwide plain" data-ac="access">' + esc(t('ai.c.seeWhat')) + '</button></div>';
  };

  const view = () => '<div class="aicon">' + (st.step === 0 ? s0() : st.step === 1 ? s1() : st.step === 2 ? s2() : st.step === 3 ? s3() : sManual()) + '</div>';
  const sh = sheet(view, (el) => {
    const go = (n) => { st.step = n; sh.update(); };
    // ввод — без перерисовки (иначе пропадает фокус): только состояние и вид кнопки
    el.addEventListener('input', (e) => {
      const f = e.target.dataset && e.target.dataset.acf; if (!f) return;
      st[f === 'key' ? 'key' : f] = e.target.value;
      if (st.err) { st.err = ''; const bx = el.querySelector('.aierr'); if (bx) bx.remove(); const ki = el.querySelector('[data-acf="key"]'); if (ki) ki.classList.remove('bad'); }
      if (f === 'key') { const ok = !!st.key.trim(), ki = el.querySelector('[data-acf="key"]'), cb = el.querySelector('[data-ac="check"]'); if (ki) ki.classList.toggle('okk', ok); if (cb) cb.classList.toggle('off', !ok); }
    });
    const check = async () => {
      const key = st.key.trim(); if (!key) { toast(t('ai.c.needKey')); return; }
      let url, format, model;
      if (isOwn()) {
        const u = checkUrl(st.url); if (!u.ok) { st.err = t('ai.url.' + u.why); log('ai', 'мастер: адрес не прошёл проверку (' + u.why + ')', 'w'); sh.update(); return; }
        url = st.url.trim(); format = st.fmt; model = st.model.trim();
      } else { url = st.prov.url; format = st.prov.format; model = isFree() ? st.model.trim() : (st.prov.tier || {})[st.tier] || st.prov.def || ''; }
      if (!model) { st.err = t('ai.c.needModel'); sh.update(); return; }
      // куда писать: выбранный агент, если он пуст; иначе — новый (прежние агенты не затираются). Повторная проверка — в того же агента
      if (target) ai.selectAgent(target);
      else {
        const cur = ai.cfg(), ca = cur.agents.find((a) => a.id === cur.agent), blank = !(ca.key || ca.model || ca.url);
        if (add || !blank) {
          prevAgent = cur.agent; created = ai.addAgent();
          if (!created) { st.err = t('ai.c.max'); log('ai', 'мастер: агентов уже максимум', 'w'); sh.update(); return; }
          target = created;
        } else target = cur.agent;
      }
      ai.save({ format, url, model, key, name: '' });
      go(2);
      const t1 = performance.now(); let r;
      try { r = await ai.ping(); } catch (e) { r = { ok: false, kind: 'net', message: String((e && e.message) || '') }; }
      st.ms = performance.now() - t1;
      if (!sh || !el.isConnected) return;
      if (r.ok) {
        ai.save({ on: true }); st.done = true;
        log('ai', 'подключение: мастер (' + (isOwn() ? 'свой адрес' : st.prov.id) + ', ' + format + '), модель ' + model + ', проверка ' + Math.round(st.ms) + ' мс — на связи', 'i');
        go(3);
      } else {
        st.err = r.kind === 'auth' ? t('ai.c.badKey') : t('ai.err.' + r.kind) + (r.message ? ' — ' + r.message : '') + '. ' + t('ai.why.' + r.kind);
        log('ai', 'подключение: мастер (' + (isOwn() ? 'свой адрес' : st.prov.id) + '), проверка не прошла: ' + r.kind + ', ' + Math.round(st.ms) + ' мс', 'w');
        go(1);
      }
    };
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-ac]'); if (!b) return;
      const a = b.dataset.ac;
      if (a === 'prov') {
        st.prov = b.dataset.id === 'own' ? OTHER : PRESETS.find((p) => p.id === b.dataset.id);
        st.tier = isOwn() ? '' : defTier(st.prov); st.model = ''; st.key = ''; st.err = ''; st.where = false; go(1);
      }
      else if (a === 'manual') go(4);
      else if (a === 'back') { if (st.step === 1 || st.step === 4) go(0); else go(st.step === 3 ? 1 : 0); }
      else if (a === 'tier') { st.tier = b.dataset.id; sh.update(); }
      else if (a === 'fmt') { st.fmt = b.dataset.v; sh.update(); }
      else if (a === 'where') { st.where = !st.where; sh.update(); }
      else if (a === 'paste') {
        try {
          const v = String(await navigator.clipboard.readText()).trim();
          if (!v) { toast(t('ai.c.pasteFail')); log('ai', 'мастер: буфер пуст', 'w'); return; }
          st.key = v; st.err = ''; sh.update();
        } catch (err) { log('ai', 'мастер: буфер не прочитался — ' + String((err && err.name) || err).slice(0, 60), 'w'); toast(t('ai.c.pasteFail')); const ki = el.querySelector('[data-acf="key"]'); if (ki) ki.focus(); }
      }
      else if (a === 'check') check();
      else if (a === 'chat') { sh.close(); const open = onOpenChat || (() => import('./aichat.js').then((m) => m.openChat(app, { onSettings }))); setTimeout(() => { try { const r = open(); if (r && r.catch) r.catch((err) => log('ai', 'чат не открылся после подключения: ' + String((err && err.message) || err).slice(0, 80), 'w')); } catch (err) { log('ai', 'чат не открылся после подключения: ' + String((err && err.message) || err).slice(0, 80), 'w'); } }, 280); }
      else if (a === 'access') { sh.close(); setTimeout(() => { try { onSettings(); } catch { /* */ } }, 280); }
      else if (a === 'studio') { sh.close(); setTimeout(() => import('./aichat.js').then((m) => m.openChat(app, { studio: true, onSettings })).catch((err) => log('ai', 'чат студии не открылся: ' + String((err && err.message) || err).slice(0, 80), 'w')), 280); }
    });
  }, { onClose: finish });
  return sh;
}
