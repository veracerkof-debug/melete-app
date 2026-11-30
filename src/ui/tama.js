// Мелета-тамагочи на экране занятия (слово автора 30.11.2026): не плавает по экрану, а живёт в шторке микшера —
// лицо по настроению и последняя реплика (src/core/tama.js решает, когда и что). Касание лица — реакция. Выключается в «Мелета и напоминания».
import { getLang, isBare, hasMascot } from '../i18n/index.js';
import { pokeMascot } from './mascot.js';
import { createTama, tamaOf } from '../core/tama.js';
import { tamaLine } from '../core/tamatexts.js';

export function initTama(app) {
  const brain = createTama();
  let face = '', sayMood = null, sayUntil = 0, lastSay = null;
  const st = () => app.store.state.settings;
  // маскот уместен здесь: включён, есть занятие или окно инструмента (для кнопки в шторке микшера)
  const here = () => { const tm = tamaOf(st()); return tm.on && hasMascot() && (!!app.active || !!document.querySelector('.tview:not(.leaving)')) && !!shown(); };
  const shown = () => document.querySelector('.session:not(.leaving), .tview:not(.leaving)') && !document.querySelector('.tview.pure');
  setInterval(() => {
    const st = app.store.state.settings, tm = tamaOf(st), act = app.activity || {};
    const active = tm.on && hasMascot() && (!!app.active || !!document.querySelector('.tview:not(.leaving)'));
    const po = app.pomodoro, brk = !!(po && po.running && po.phase !== 'work');
    const r = brain.step({ now: Date.now(), active, brk, listening: tm.listen && !!act.hearing, playing: !!act.playing, db: act.level, sounding: app.soundingAudio ? app.soundingAudio() : false, chat: tm.chat });
    // Лицо больше не плавает по экрану (слово автора 30.11.2026): оно — часть шторки микшера; здесь только настроение и последняя реплика
    if (!active || !shown()) { face = ''; return; }
    if (r) { sayMood = r.mood; sayUntil = Date.now() + 7000; lastSay = { text: tamaLine(r.key === 'brk' ? 'brk' : r.key, getLang()), until: Date.now() + 60000 }; }
    face = sayMood && Date.now() < sayUntil ? sayMood : brk ? 'rest' : act.playing ? 'focus' : 'calm';
  }, 1000);
  // шторка микшера (screens/mixer.js): лицо и реплика
  app.tama = {
    here,
    mood: () => face || 'calm',
    say: () => (lastSay && lastSay.until > Date.now() && !isBare() ? lastSay.text : ''),
  };
  return { pokeMascot };
}
