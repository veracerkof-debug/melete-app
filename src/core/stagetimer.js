// Секундомер сцены (слово автора 02.01.2027: «просто начинает считать, и всё»): сцена открылась — идёт с 0:00. Пауза, сброс и
// автозапуск — в настройках по удержанию; случайное касание его не останавливает.
// Время считается от отметки Date.now(), а не прибавлением по тикам: идёт через смену песни, перерисовку и уход приложения в фон.
// Состояние — { run, at, acc }: идёт ли, с какой отметки (мс) идёт сейчас, сколько набрано до неё (мс). Хранится на время сессии.

export const SW_KEY = 'melete.stage.sw';
export const SW0 = Object.freeze({ run: false, at: 0, acc: 0 });

const num = (v) => (Number.isFinite(+v) && +v >= 0 ? +v : 0);

// Прочитать сохранённое: испорченное и чужое — как «стоит на нуле»
export function swRead(raw) {
  if (!raw) return { ...SW0 };
  let o;
  try { o = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return { ...SW0 }; }
  if (!o || typeof o !== 'object') return { ...SW0 };
  const run = o.run === true, at = num(o.at);
  return { run: run && at > 0, at: run && at > 0 ? at : 0, acc: num(o.acc) };
}

// Сколько прошло, мс. Часы устройства перевели назад — не меньше набранного
export const swMs = (s, now) => s.acc + (s.run ? Math.max(0, now - s.at) : 0);

// Касание: идёт — пауза (набранное запоминается), стоит — пуск с того же места
export const swToggle = (s, now) => (s.run ? { run: false, at: 0, acc: swMs(s, now) } : { run: true, at: now, acc: s.acc });

// Пуск при первой песне: только если секундомер стоит на нуле (поставленный на паузу человеком сам не идёт)
export const swAuto = (s, now) => (!s.run && s.acc === 0 ? { run: true, at: now, acc: 0 } : s);

// Сцена открыта. left — когда со сцены ушли (мс; 0 — не уходили): вернулись в пределах SW_BACK (вышли случайно, сбой, другой
// сет-лист) — счёт продолжается, позже — новое выступление, с нуля. auto — запускать ли самому
export const SW_BACK = 15 * 60000;
export function swOpen(s, left, now, auto = true) {
  const cur = left > 0 && now - left > SW_BACK ? { ...SW0 } : s;
  return auto ? swAuto(cur, now) : cur;
}

// Сброс в 0:00, секундомер стоит
export const swReset = () => ({ ...SW0 });

// 0:00 · 4:05 · 59:59 · 1:00:00
export function swText(ms) {
  const sec = Math.floor(Math.max(0, ms) / 1000), h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? h + ':' + p(m) + ':' + p(s) : m + ':' + p(s);
}
