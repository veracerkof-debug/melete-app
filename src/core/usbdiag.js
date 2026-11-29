// Диагностика USB-звука: чистая логика вывода по данным Android (AudioRoute.diag). Без DOM.
// verdict(d) → { kind: 'none'|'ok'|'nopower'|'noaudio', usb, audioIn, audioOut } — что сказать человеку.
export function verdict(d) {
  if (!d) return { kind: 'na', usb: [], audioIn: [], audioOut: [] };
  const usb = (d.usb || []).slice(), au = d.audio || [];
  const isUsb = (x) => x.type === 'usb';
  const audioIn = au.filter((x) => x.input && isUsb(x)), audioOut = au.filter((x) => x.output && isUsb(x));
  let kind;
  if (!usb.length && !audioIn.length && !audioOut.length) kind = 'none'; // ничего не подключено или телефон не питает порт
  else if (audioIn.length || audioOut.length) kind = 'ok'; // Android открыл как звуковое — вход и выход доступны
  else if (usb.some((x) => x.audio)) kind = 'noaudio'; // USB-устройство со звуком есть, а звукового входа нет — драйвер/питание
  else kind = 'nopower'; // что-то подключено, но не звуковое (хаб, зарядка…)
  return { kind, usb, audioIn, audioOut };
}
// Строки для отчёта о проблеме
export function reportLines(d) {
  if (!d) return [];
  const v = verdict(d);
  const out = ['USB-звук: ' + v.kind + ', USB-устройств ' + v.usb.length + ', звуковых USB-входов ' + v.audioIn.length + ', выходов ' + v.audioOut.length];
  v.usb.forEach((u) => out.push('  USB ' + (u.maker ? u.maker + ' ' : '') + (u.name || '?') + ' [' + u.vid.toString(16) + ':' + u.pid.toString(16) + ']' + (u.audio ? ' · звуковое' : '')));
  (d.audio || []).filter((x) => x.type === 'usb' || x.type === 'wired').forEach((a) => out.push('  Звук ' + a.type + ' ' + (a.name || '?') + (a.input ? ' вход' : '') + (a.output ? ' выход' : '') + ' ' + (a.channels || 0) + ' кан.'));
  return out;
}
