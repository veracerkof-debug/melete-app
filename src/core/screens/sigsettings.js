// «Сигнал без звука» в «Настройки → Звук» (разбор экранов 14.12.2026): вспышка экрана (цвет сильной и остальных долей), фонарик и
// вибрация в такт метроному — где бы он ни играл: окно метронома, сессия, сцена (у сцены тот же движок audio.metro, core/pulse.js).
// Раньше эти настройки были в шторке ⚙ метронома. Ключ тот же — device.metro.sig (pulse.js: sigOf): данные не менялись, поменялось место.
import { t } from '../../i18n/index.js';
import { esc } from '../../ui/index.js';
import { FLASH_COLORS, sigOf } from '../pulse.js';
import { WEB } from '../platform.js';
import { log } from '../log.js';

const sw = (k, on, label) => '<label class="sw"><input type="checkbox" data-sigsw="' + k + '"' + (on ? ' checked' : '') + ' aria-label="' + esc(label) + '"><i></i></label>';

export function sigSettingsHTML(app) {
  const s = sigOf(app.device), caps = (app.pulse && app.pulse.caps && app.pulse.caps()) || { vibrate: false, torch: false };
  const row = (k) => '<div class="cell"><span class="grow">' + t('snd.sig.' + k) + '</span>' + sw(k, s[k], t('snd.sig.' + k)) + '</div>';
  const colors = (k, cur) => '<div class="cellcol"><div style="margin-bottom:8px">' + t('snd.sig.' + k) + '</div><div class="sigcols">' +
    FLASH_COLORS.map((col) => '<button type="button" class="sigc' + (cur === col ? ' on' : '') + '" data-sigc="' + k + '" data-col="' + col + '" style="background:' + col + '" aria-pressed="' + (cur === col) + '" aria-label="' + esc(t('snd.sig.color', { c: col })) + '"></button>').join('') + '</div></div>';
  return '<div class="hdr">' + t('snd.sig.title') + '</div><div class="group" data-sigbox>' + row('flash') +
    (s.flash ? colors('strong', s.strong) + colors('other', s.other) : '') +
    (caps.torch ? row('torch') : '') + (caps.vibrate ? row('vibe') : '') + '</div>' +
    '<p class="ftr">' + t('snd.sig.ftr') + ((caps.torch && caps.vibrate) || WEB ? '' : ' ' + t('snd.sig.android')) + '</p>';
}

// Что умеет устройство (фонарик, вибрация) приходит не сразу: страница рисуется без ожидания, а когда ответ пришёл — ещё раз
export function sigMount(app, rerender) {
  if (app.pulse && app.pulse.caps && !app.pulse.caps()) app.pulse.info().then(() => rerender()).catch(() => {});
}

function setSig(app, k, v) {
  const m = (app.device.metro ??= {});
  m.sig = { ...sigOf(app.device), [k]: v };
  app.saveDevice();
  log('звук', 'сигнал без звука: ' + k + ' = ' + v + ' (настройки → звук)');
  // окно метронома, если открыто под настройками, обновляет значки включённых сигналов (modules/metro: плашка на колесе)
  try { document.dispatchEvent(new CustomEvent('melete:sig')); } catch { /* без DOM (тесты) */ }
}

// Касания: цвет вспышки. true — обработано
export function sigClick(app, target, rerender) {
  const b = target.closest && target.closest('[data-sigc]');
  if (!b) return false;
  setSig(app, b.dataset.sigc, b.dataset.col);
  rerender();
  return true;
}

// Переключатели: вспышка, фонарик, вибрация. true — обработано
export function sigChange(app, e, rerender) {
  const k = e.target.dataset && e.target.dataset.sigsw;
  if (!k) return false;
  setSig(app, k, !!e.target.checked);
  rerender();
  return true;
}
