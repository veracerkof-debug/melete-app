// Значок и подпись агента — отдельно от чата: их берут настройки, а сам чат в стартовую загрузку попадать не должен (28.12.2026)
import { t } from '../../i18n/index.js';
import { esc } from '../../ui/index.js';
import { brandOf } from '../ai/brand.js';
import { presetOf, tierOfModel } from '../ai/presets.js';

// Значок нейросети: свой кружок с буквой, цвет по фирме (официальных логотипов нет — товарные знаки)
export const badge = (b, size = 28) => '<i class="aibadge" style="--bh:' + b.hue + ';--bs:' + size + 'px" aria-hidden="true">' + esc(b.mark) + '</i>';

// Подпись агента: своё название, иначе «фирма · модель»; пустой (ещё не заполнен) — «Агент N»
export const agentLabel = (a, i = 0) => a.name || (a.model || a.url ? brandOf(a).name + (a.model ? ' · ' + a.model : '') : t('ai.agent.untitled', { n: i + 1 }));
// Подпись агента в плашке: своё название, иначе «фирма · Быстрая/Умная/Мощная» (если модель из готового списка), иначе «фирма · модель»
export const agentTitle = (a, i = 0) => {
  if (a.name) return a.name;
  if (!(a.model || a.url)) return t('ai.agent.untitled', { n: i + 1 });
  const p = presetOf(a), k = p ? tierOfModel(p, a.model) : '';
  return brandOf(a).name + (a.model ? ' · ' + (k ? t('ai.tier.' + k) : a.model) : '');
};
