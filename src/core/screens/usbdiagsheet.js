// Окно «Входы звука и USB» (слово автора 29.11.2026: петличка и переходник USB-C → USB-A не видны на части телефонов): что Android видит
// как USB-устройство и как звуковой вход/выход, и понятный вывод — не хватает питания, нет звукового режима или всё в порядке.
import { t } from '../../i18n/index.js';
import { esc, sheet, snav } from '../../ui/index.js';
import { createRoute } from '../../audio/route.js';
import { verdict } from '../usbdiag.js';

const dbOf = (b) => { let e = 0; for (let i = 0; i < b.length; i++) e += b[i] * b[i]; return Math.round(20 * Math.log10(Math.sqrt(e / b.length) + 1e-9)); };
const isUsbLabel = (l) => /usb|петлич|lav|rode|shure|wireless|boya|hollyland/i.test(l || '');

export function usbDiagSheet(app) {
  const route = createRoute(null);
  let data, loaded = false, mics = [], live = null, msg = '';
  const stopLive = () => { if (live) { clearInterval(live.timer); try { live.mic.stop(); } catch { /* */ } live = null; } };
  // Микрофоны, которые видит приложение (названия появляются после разрешения доступа)
  const loadMics = async (ask) => {
    try {
      let l = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
      if (ask && (!l.length || l.every((d) => !d.label))) { try { const m = await app.audio.openMic(''); m.stop(); } catch { /* нет разрешения */ } l = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput'); }
      mics = l.filter((d, i, a) => d.deviceId && a.findIndex((x) => x.deviceId === d.deviceId) === i).map((d) => ({ id: d.deviceId, label: d.label || '' }));
    } catch { mics = []; }
    try { api.update(); } catch { /* закрыто */ }
  };
  const listen = async (id) => {
    stopLive(); msg = '';
    let m; try { m = await app.audio.openMic(id); } catch (e) { msg = t(e && e.reason === 'busy' ? 'usb.busy' : e && e.reason === 'denied' ? 'usb.denied' : 'usb.openFail'); try { api.update(); } catch { /* */ } return; }
    live = { id, mic: m, peak: -120, t0: Date.now(), timer: setInterval(() => {
      const el = document.querySelector('[data-usbl="' + CSS.escape(id) + '"]'); if (!el) return stopLive();
      const db = dbOf(m.read()); live.peak = Math.max(live.peak, db);
      el.querySelector('i').style.width = Math.max(0, Math.min(100, (db + 80) * 100 / 80)) + '%';
      el.querySelector('b').textContent = (db <= -100 ? '−∞' : db) + ' дБ' + (Date.now() - live.t0 > 2500 && live.peak < -70 ? ' · ' + t('usb.silent') : '');
    }, 120) };
    try { api.update(); } catch { /* */ }
  };
  const load = () => route.diag().then((d) => { data = d; loaded = true; try { api.update(); } catch { /* закрыто */ } });
  const row = (a, b) => '<div class="cell"><span class="grow">' + esc(a) + '</span><span class="l2">' + esc(b) + '</span></div>';
  const body = () => {
    const v = verdict(data);
    const msg = !loaded ? t('usb.loading') : t('usb.' + v.kind);
    return snav(t('usb.title')) + '<p class="sub" style="margin:2px 4px 12px">' + esc(msg) + '</p>' +
      (v.usb.length ? '<div class="hdr">' + esc(t('usb.devices')) + '</div><div class="group">' + v.usb.map((u) => row((u.maker ? u.maker + ' ' : '') + (u.name || '?'), u.audio ? t('usb.audio') : t('usb.notAudio'))).join('') + '</div>' : '') +
      (data ? '<div class="hdr">' + esc(t('usb.audioDevs')) + '</div><div class="group">' + (data.audio || []).filter((x) => x.type !== 'speaker' && x.type !== 'earpiece').map((a) => row(a.name || a.type, [a.type, a.input ? t('usb.in') : '', a.output ? t('usb.out') : ''].filter(Boolean).join(' · '))).join('') + '</div>' : '') +
      '<div class="hdr">' + esc(t('usb.mics')) + '</div><div class="group">' + (mics.length ? mics.map((m) => '<div class="cell"><span class="grow">' + esc(m.label || t('usb.noLabel')) + (isUsbLabel(m.label) ? '<span class="psub">USB</span>' : '') +
        (live && live.id === m.id ? '<span class="usbl" data-usbl="' + esc(m.id) + '"><span class="usbbar"><i></i></span><b>–</b></span>' : '') + '</span><button class="link" data-usbm="' + esc(m.id) + '">' + esc(live && live.id === m.id ? t('usb.stop') : t('usb.listen')) + '</button></div>').join('') : '<div class="cell"><span class="grow l2">' + esc(t('usb.noMics')) + '</span></div>') +
        '<button class="cell act" data-usbask>' + esc(t('usb.allow')) + '</button></div>' + (msg ? '<p class="ftr danger">' + esc(msg) + '</p>' : '') +
      '<div class="group" style="margin-top:12px"><button class="cell act" data-usbr>' + esc(t('usb.refresh')) + '</button></div><p class="ftr">' + esc(t('usb.hint')) + '</p>';
  };
  const api = sheet(body, (el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-usbr]')) { loaded = false; api.update(); load(); loadMics(false); return; }
      if (e.target.closest('[data-usbask]')) { loadMics(true); return; }
      const b = e.target.closest('[data-usbm]');
      if (b) { if (live && live.id === b.dataset.usbm) { stopLive(); api.update(); } else listen(b.dataset.usbm); }
    });
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) { const f = () => { loadMics(false); load(); }; navigator.mediaDevices.addEventListener('devicechange', f); }
  }, { onClose: () => stopLive() });
  load(); loadMics(false);
  return api;
}
