// «Тренажёры» — пятый экран (слово автора 12.12.2026): слух, ритм, вокал, аккорды, гаммы одним местом; со страницы «Инструменты» они убраны.
// Плитки открывают тренажёры тем же окном, что и раньше (openToolView); у слуха, ритма и вокала внутри по-прежнему переключатель отделов.
import { t } from '../../i18n/index.js';
import { esc } from '../../ui/index.js';
import { isOn } from '../settings.js';
import { moduleById } from '../../modules/index.js';
import { moduleName, makeCtx } from '../modules.js';
import { openToolView, fitToolsGrid, watchFit } from './tools.js';

// Что считается тренажёром: исчезает из «Инструментов» и из веера
export const TRAIN_IDS = ['ear', 'beat', 'vocal', 'chords', 'scales'];
export const trainList = (st) => TRAIN_IDS.filter((id) => moduleById(id) && isOn(st, id));

export function renderTrain(app, root) {
  const st = app.store.state.settings, list = trainList(st).map(moduleById);
  const phone = !document.documentElement.classList.contains('desk') && st.uiStyle !== 'mono';
  root.classList.toggle('wtools', phone);
  root.innerHTML = '<h1 class="vh">' + esc(t('nav.train')) + '</h1><div class="tgrid tgtop" style="--rows:' + Math.max(1, Math.ceil(list.length / 2)) + '">' + list.map((m) => {
    let s2 = ''; try { s2 = m.status ? m.status(makeCtx(app, m)) : ''; } catch { /* статус необязателен */ }
    return '<button class="tcard2" data-open-tool="' + m.id + '" style="--c:' + m.color + ';--on:' + (m.on || '#fff') + '"><span class="tci2">' + m.icon + '</span><span class="tcb"><span class="tcn2">' + esc(moduleName(m)) + '</span><span class="tcs2">' + esc(s2) + '</span></span></button>';
  }).join('') + '</div>';
  if (phone) { fitToolsGrid(root); watchFit(root); }
  root.onclick = (e) => { const b = e.target.closest('[data-open-tool]'); if (b) openToolView(app, b.dataset.openTool, () => renderTrain(app, root)); };
}
