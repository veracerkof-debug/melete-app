// Плеер медиатеки на компьютере (слово автора 01.12.2026): телефон шлёт на компьютер не звук, а команды (старт с места, пауза,
// перемотка, темп, тональность), а компьютер сам играет тот же файл из своей медиатеки (приоритетная отправка файлов — prefetch.js).
// Здесь — общий для обоих устройств «движок» lib.deck: у отправителя его методы уходят в канал (core/output.js: share),
// у получателя — настоящая палуба (audio/showdeck.js, тот же плеер с тональностью, что у медиатеки и «Пульта»), создаваемая лениво.
// Тот же код на обоих концах; играет только тот, кому команду прислали (output.inRaw()).
import { createShowDeck } from '../audio/showdeck.js';
import { log } from './log.js';

export const DECK_METHODS = ['start', 'stop', 'seek', 'setTempo', 'setShift', 'setLevel'];

export function installRemotePlayer(app) {
  const out = app.output;
  if (!out || !out.enabled || !out.share) return null;
  let real = null;
  const ensure = () => {
    if (real) return real;
    const bus = app.audio && app.audio.bus && app.audio.bus('media');
    if (!bus) return null;
    real = createShowDeck({ dest: bus, getBlob: (id) => { const r = app.files && app.files.get(id); return (r && r.blob) || null; } });
    return real;
  };
  const rx = (name, fn) => (...a) => {
    if (!out.inRaw()) return undefined; // у отправителя играет его собственный плеер
    const d = ensure();
    if (!d) { log('player', 'команда «' + name + '» не выполнена: нет звука на этом устройстве', 'w'); return undefined; }
    try {
      const t0 = Date.now(), r = fn(d, ...a);
      if (name === 'start') log('player', 'старт с другого устройства: ' + (a[0] && a[0].file) + ', с ' + Math.round((a[0] && a[0].from) || 0) + ' с, темп ' + ((a[0] && a[0].tempo) || 1) + ', сдвиг ' + ((a[0] && a[0].shift) || 0));
      if (r && typeof r.then === 'function') r.then(() => { if (name === 'start') log('player', 'старт выполнен за ' + (Date.now() - t0) + ' мс'); }, (e) => log('player', 'старт не выполнен: ' + (e && e.message) + (a[0] ? ' (' + a[0].file + ')' : ''), 'w'));
      return r;
    } catch (e) { log('player', 'команда «' + name + '» не выполнена: ' + (e && e.message), 'w'); return undefined; }
  };
  const engine = {
    start: rx('start', (d, o) => d.start(o)),
    stop: rx('stop', (d, f) => d.stop(f)),
    seek: rx('seek', (d, s) => d.seek(s)),
    setTempo: rx('setTempo', (d, r) => d.setTempo(r)),
    setShift: rx('setShift', (d, s) => d.setShift(s)),
    setLevel: rx('setLevel', (d, v) => d.setLevel(v)),
  };
  out.share('media', 'lib.deck', engine, DECK_METHODS, { ret: { start: () => Promise.resolve(0) }, drop: () => { if (real) real.stop(0.2); } });
  return engine;
}
