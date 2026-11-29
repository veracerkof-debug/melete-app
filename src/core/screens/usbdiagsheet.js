// Окно «Входы звука и USB» (слово автора 29.11.2026: петличка и переходник USB-C → USB-A не видны на части телефонов): что Android видит
// как USB-устройство и как звуковой вход/выход, и понятный вывод — не хватает питания, нет звукового режима или всё в порядке.
import { t } from '../../i18n/index.js';
import { esc, sheet, snav } from '../../ui/index.js';
import { createRoute } from '../../audio/route.js';
import { verdict } from '../usbdiag.js';

export function usbDiagSheet(app) {
  const route = createRoute(null);
  let data, loaded = false;
  const load = () => route.diag().then((d) => { data = d; loaded = true; try { api.update(); } catch { /* закрыто */ } });
  const row = (a, b) => '<div class="cell"><span class="grow">' + esc(a) + '</span><span class="l2">' + esc(b) + '</span></div>';
  const body = () => {
    const v = verdict(data);
    const msg = !loaded ? t('usb.loading') : t('usb.' + v.kind);
    return snav(t('usb.title')) + '<p class="sub" style="margin:2px 4px 12px">' + esc(msg) + '</p>' +
      (v.usb.length ? '<div class="hdr">' + esc(t('usb.devices')) + '</div><div class="group">' + v.usb.map((u) => row((u.maker ? u.maker + ' ' : '') + (u.name || '?'), u.audio ? t('usb.audio') : t('usb.notAudio'))).join('') + '</div>' : '') +
      (data ? '<div class="hdr">' + esc(t('usb.audioDevs')) + '</div><div class="group">' + (data.audio || []).filter((x) => x.type !== 'speaker' && x.type !== 'earpiece').map((a) => row(a.name || a.type, [a.type, a.input ? t('usb.in') : '', a.output ? t('usb.out') : ''].filter(Boolean).join(' · '))).join('') + '</div>' : '') +
      '<div class="group" style="margin-top:12px"><button class="cell act" data-usbr>' + esc(t('usb.refresh')) + '</button></div><p class="ftr">' + esc(t('usb.hint')) + '</p>';
  };
  const api = sheet(body, (el) => { el.addEventListener('click', (e) => { if (e.target.closest('[data-usbr]')) { loaded = false; api.update(); load(); } }); });
  load();
  return api;
}
