// Шторка эффектов шины микшера: общая панель эффектов (src/ui/fxpanel.js) на шине. Открывается из шторки микшера
// (кнопка над ползунком или удержание значка источника). Настройки хранятся в device.mix.fx по шине
import { t } from '../../i18n/index.js';
import { snav, sheet } from '../../ui/index.js';
import { createFxPanel } from '../../ui/fxpanel.js';
export { defaultFxMode, fmtFreq } from '../../ui/fxpanel.js';

export function openFx(app, bus) {
  if (bus === 'metro') return; // слово автора 26.11.2026: метроном без эквалайзера и эффектов — клик должен звучать чисто
  const mixer = app.audio.mixer;
  // «Без эквалайзера» (держать) и живой спектр — у шины; отпускаются, когда шторка закрыта (stop)
  const panel = createFxPanel({ get: () => mixer.fx(bus), set: (fx) => mixer.setFx(bus, fx), audition: (on) => mixer.audition(bus, on), spectrum: () => mixer.spectrum(bus) });
  let bound = null;
  return sheet(() => snav(t('fx.title', { src: t('mix.' + bus) })) + panel.html(), (el, api) => { bound = panel.bind(el, api); }, { onClose: () => bound && bound.stop() });
}
