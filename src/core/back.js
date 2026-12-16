// Кнопка и жест «Назад» на Android: закрывают то, что открыто сверху, а не всё приложение.
// Порядок: диалог подтверждения → регистрация (шаг назад) → шторка → панель профиля → окно инструмента → сессия
// (сворачивается, но продолжается) → песня → первая вкладка → приложение сворачивается (не закрывается).
// В браузере не используется: там «назад» — у самого браузера.
import { Capacitor } from '@capacitor/core';
import { closeTopSheet, leave } from '../ui/index.js';

const click = (sel) => { const b = document.querySelector(sel); if (b) { b.click(); return true; } return false; };

// Один шаг «назад». true — что-то закрыто; false — закрывать нечего (пора свернуть приложение)
export function backStep(app) {
  // уходящие с анимацией (.leaving) уже закрыты — их не трогаем
  // окно новой редакции соглашения (#tosUpd), спрятанное на время чтения текста, — не мешает закрыть шторку с текстом
  const ask = document.querySelector('.ask:not(#tosGate):not(.leaving):not([style*="display: none"])');
  if (ask && (ask.classList.contains('agree') || ask.id === 'tosUpd')) return true; // согласие: «Назад» его не закрывает
  if (ask) return click('.ask:not(#tosGate):not(.leaving) [data-k="no"]') || (leave(ask, 160), true);
  if (document.getElementById('tosGate')) return false; // соглашение без ответа не закрывается
  if (document.getElementById('onboard')) return click('#onboard [data-obback]') || false;
  if (click('.vfso [data-x="vfsx"]')) return true; // видео во весь экран
  if (click('.pdffull [data-x="pfull0"]')) return true; // PDF во весь экран
  if (closeTopSheet()) return true;
  if (document.querySelector('.ned:not(.leaving)')) return click('.ned [data-e="close"]'); // редактор нот: «Назад» — выход (правка сохраняется сама)
  const calm = document.querySelector('.session.calm');
  if (calm && calm.parentElement.calmExit && calm.parentElement.calmExit()) return true; // фокус: «назад» возвращает панель
  if (click('.bwrap.bselm [data-x="bsel0"]')) return true; // Библия: выбор стихов
  if (click('.bwrap.bpure [data-x="bunpure"]')) return true; // Библия во весь экран
  if (click('.feed [data-fd="x"]')) return true; // экран зала (поверх сцены)
  if (click('.stage [data-sg="exit"]')) return true; // сцена: выход — с подтверждением
  const panel = document.getElementById('panelLayer');
  if (panel) return click('#panelLayer .navrow [data-pp="root"]') || click('#panelLayer [data-act="pclose"]');
  const tv = document.querySelector('.tview.pure:not(.leaving)');
  if (tv && tv.parentElement.pureExit && tv.parentElement.pureExit()) return true; // полный экран инструмента — сначала из него
  if (click('.tview:not(.leaving) [data-tv="close"]')) return true;
  const ses = document.querySelector('.session.pure');
  if (ses && ses.parentElement.pureExit && ses.parentElement.pureExit()) return true; // окно сессии во весь экран — сначала из него
  if (click('.session [data-s="hide"]')) return true;
  if (document.documentElement.classList.contains('arrange') && click('[data-arr="done"]')) return true; // правка вкладок и «Инструментов» — «Готово»
  if (app.homeEditDone && app.homeEditDone()) return true; // правка главной — «Готово»
  return app.shellBack ? app.shellBack() : false;
}

export async function initBack(app) {
  if (!Capacitor.isNativePlatform()) {
    // компьютер и веб: кнопка мыши «Назад» и Alt+← — тот же шаг назад, что и жест на телефоне (браузерную историю не трогаем)
    const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || !!(e.target && e.target.isContentEditable);
    window.addEventListener('mouseup', (e) => { if (e.button === 3 && backStep(app)) e.preventDefault(); });
    window.addEventListener('keydown', (e) => { if (e.altKey && e.key === 'ArrowLeft' && !typing(e) && backStep(app)) e.preventDefault(); });
    return;
  }
  const { App } = await import('@capacitor/app');
  App.addListener('backButton', () => { if (!backStep(app)) App.minimizeApp(); });
}
