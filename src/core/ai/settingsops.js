// Настройки приложения от нейросети (слово автора 29.11.2026; область доступа `settings`, по умолчанию выключена, «Полный доступ» её не включает).
// Блок ```melete-settings: [{"op":"set","set":{"theme":"dark","goalMin":240,…}}]. Список ключей — ЯВНЫЙ белый список с типами и границами:
// только внешний вид и личные цели. НЕ входят и отвергаются: ключи и адреса нейросети (ai*), Google и синхронизация (gdrive*, sync*), сопряжения,
// звук и выход устройства (audio*, output*, profiles, mix), порты и токены — модель их не видит и не меняет. Обратимо (prev — прежние значения). Без DOM.
import { PALETTES } from '../palettes.js';

const THEMES = ['system', 'light', 'dark', 'paper', 'oled'];
const ACCENT_IDS = ['orange', 'red', 'pink', 'purple', 'indigo', 'blue', 'teal', 'green', 'graphite'];
const hm = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const int = (v, lo, hi) => { const n = Math.round(+v); return v !== '' && v !== null && Number.isFinite(n) && n >= lo && n <= hi ? n : undefined; };
// ключ → проверка значения (→ чистое значение или undefined)
export const SETTING_KEYS = {
  theme: { check: (v) => (THEMES.includes(v) ? v : undefined) },
  goalMin: { check: (v) => int(v, 30, 3000) },
  days: { check: (v) => (Array.isArray(v) && v.length === 7 ? v.map((x) => (x ? 1 : 0)) : undefined) },
  scale: { check: (v) => (['5', '10', '100'].includes(String(v)) ? String(v) : undefined) },
  church: { check: (v) => (typeof v === 'boolean' ? v : undefined) },
  uiStyle: { check: (v) => (v === 'default' ? v : undefined) }, // «Минимал» убран (docs/minimal-mode.md)
  mascot: { check: (v) => (['m', 'f', 'none'].includes(v) ? v : undefined) },
  palette: { check: (v) => (typeof v === 'string' && v !== 'own' && Object.prototype.hasOwnProperty.call(PALETTES, v) ? v : undefined) },
  accent: { check: (v) => (ACCENT_IDS.includes(v) ? v : undefined) },
  remindMode: { check: (v) => (['classic', 'pushy', 'quiet'].includes(v) ? v : undefined) },
  remindTime: { check: (v) => (typeof v === 'string' && hm.test(v.trim()) ? v.trim().replace(/^(\d):/, '0$1:') : undefined) },
};
export const SETTINGS_MAX = { ops: 10 };
const NAMES = { theme: 'тема', goalMin: 'цель недели, мин', days: 'дни занятий', scale: 'шкала выученности', church: 'церковный режим', uiStyle: 'стиль', mascot: 'талисман', palette: 'палитра', accent: 'акцент', remindMode: 'напоминания', remindTime: 'время напоминания' };

export function cleanSettingsOp(o) {
  if (!o || typeof o !== 'object' || (o.op && o.op !== 'set')) return null;
  const src = o.set && typeof o.set === 'object' ? o.set : o, set = {};
  for (const [k, def] of Object.entries(SETTING_KEYS)) if (Object.prototype.hasOwnProperty.call(src, k)) { const v = def.check(src[k]); if (v !== undefined) set[k] = v; }
  return Object.keys(set).length ? { op: 'set', set } : null;
}

// Применить к store.state.settings → { n, prev }
export function applySettingsOps(store, ops) {
  const st = store.state.settings, prev = { keys: {}, remind: undefined, hadRemind: false }; let n = 0;
  const keep = (k) => { if (!(k in prev.keys)) prev.keys[k] = k in st ? JSON.parse(JSON.stringify(st[k])) : undefined; };
  const keepRemind = () => { if (!prev.hadRemind) { prev.hadRemind = true; prev.remind = st.remind === undefined ? undefined : JSON.parse(JSON.stringify(st.remind)); } };
  for (const o of ops) {
    for (const [k, v] of Object.entries(o.set)) {
      if (k === 'remindMode') { keepRemind(); st.remind = { ...(st.remind || {}), mode: v }; }
      else if (k === 'remindTime') { keepRemind(); st.remind = { ...(st.remind || {}), time: v }; }
      else { keep(k); st[k] = v; if (k === 'goalMin' || k === 'days') { keep('configured'); st.configured = true; } }
      n++;
    }
  }
  return { n, prev };
}
export function undoSettingsOps(store, prev) {
  const st = store.state.settings; if (!prev) return false;
  for (const [k, v] of Object.entries(prev.keys || {})) { if (v === undefined) delete st[k]; else st[k] = v; }
  if (prev.hadRemind) { if (prev.remind === undefined) delete st.remind; else st.remind = prev.remind; }
  return true;
}
export const describeSettings = (ops) => ops.flatMap((o) => Object.entries(o.set).map(([k, v]) => (NAMES[k] || k) + ' → ' + (Array.isArray(v) ? v.map((x) => (x ? '●' : '○')).join('') : typeof v === 'boolean' ? (v ? 'вкл' : 'выкл') : v)));

// Данные для модели: текущие безопасные настройки
export function settingsContext(st = {}) {
  const r = st.remind || {};
  return 'НАСТРОЙКИ ПРИЛОЖЕНИЯ (только безопасный список): theme=' + (st.theme || 'system') + ', goalMin=' + (st.goalMin || '') + ', days=' + (Array.isArray(st.days) ? st.days.map((x) => (x ? 1 : 0)).join('') : '') + ' (пн…вс), scale=' + (st.scale || '5') + ', church=' + (st.church ? 'true' : 'false') +
    ', uiStyle=' + (st.uiStyle || 'default') + ', mascot=' + (st.mascot || 'm') + ', palette=' + (st.palette || 'classic') + ', accent=' + (st.accent || 'orange') + ', remindMode=' + (r.mode || 'classic') + ', remindTime=' + (r.time || '19:00');
}
export const SETTINGS_PROMPT = [
  '10) Настройки приложения (данные «НАСТРОЙКИ ПРИЛОЖЕНИЯ»): блок ```melete-settings с массивом [{"op":"set","set":{…}}]. Допустимые ключи: "theme":"system|light|dark|paper|oled", "goalMin":30–3000 (цель недели, минуты), "days":[1,1,1,1,1,0,0] (дни занятий пн…вс), "scale":"5|10|100", "church":true|false, "uiStyle":"default|mono", "mascot":"m|f|none", "palette":"<название палитры>", "accent":"orange|red|pink|purple|indigo|blue|teal|green|graphite", "remindMode":"classic|pushy|quiet", "remindTime":"ЧЧ:ММ".',
  'Любые другие настройки (подключение к нейросети и ключи, Google и синхронизация, звук и устройства вывода, сопряжения) ты не видишь и не меняешь — если просят, скажи, что это делается вручную. Не обещай, что уже сделано: применяет человек.',
].join('\n');
