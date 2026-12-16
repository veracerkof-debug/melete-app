// «Тренажёры» — пятый экран (слово автора 12.12.2026): слух, ритм, вокал, аккорды, гаммы одним местом; со страницы «Инструменты» они убраны.
// Плитки открывают тренажёры тем же окном, что и раньше (openToolView), но без строки отделов «Слух | Ритм | Вокал»: плитка уже выбрала отдел (разбор экранов 14.12.2026).
// Все тренажёры выключены — не пустота, а подсказка с кнопкой в Настройки → «Модули и инструменты».
import { t } from '../../i18n/index.js';
import { esc } from '../../ui/index.js';
import { isOn } from '../settings.js';
import { moduleById } from '../../modules/index.js';
import { moduleName, makeCtx } from '../modules.js';
import { fitToolsGrid, watchFit } from './tools.js';

// Что считается тренажёром: исчезает из «Инструментов» и из веера
export const TRAIN_IDS = ['ear', 'beat', 'vocal', 'chords', 'scales'];
export const trainList = (st) => TRAIN_IDS.filter((id) => moduleById(id) && isOn(st, id));

export function renderTrain(app, root) {
  const st = app.store.state.settings, list = trainList(st).map(moduleById);
  const phone = !document.documentElement.classList.contains('desk') && st.uiStyle !== 'mono';
  if (!list.length) { // пустоты нет: подсказка, где включить (data-pp → панель настроек, shell.js)
    root.classList.remove('wtools');
    root.innerHTML = '<h1 class="vh">' + esc(t('nav.train')) + '</h1><div class="empty trnempty"><b>' + esc(t('train.emptyTitle')) + '</b>' + esc(t('train.emptyText')) + '<br><button class="btn fill" data-pp="mods">' + esc(t('train.turnOn')) + '</button></div>';
    return;
  }
  root.classList.toggle('wtools', phone);
  root.innerHTML = '<h1 class="vh">' + esc(t('nav.train')) + '</h1><div class="tgrid tgtop trn" style="--rows:' + Math.max(1, Math.ceil(list.length / 2)) + '">' + list.map((m) => {
    let s2 = ''; try { s2 = m.status ? m.status(makeCtx(app, m)) : ''; } catch { /* статус необязателен */ }
    return '<button class="tcard2" data-open-tool="' + m.id + '" style="--c:' + m.color + ';--on:' + (m.on || '#fff') + '"><span class="tci2">' + m.icon + '</span><span class="tcb"><span class="tcn2">' + esc(moduleName(m)) + '</span><span class="tcs2">' + esc(s2) + '</span></span></button>';
  }).join('') + '</div>';
  if (phone) { fitToolsGrid(root); watchFit(root); }
  // нажатие на плитку открывает инструмент общий обработчик оболочки (shell.js: data-open-tool → openToolView, после закрытия — render)
}
