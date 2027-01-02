// Вид «Сцены»: сценарии (что видно на экране) и показ аккордов — логика без DOM (слово автора 20.12.2026).
// Всё хранится в settings.stageView = { scene, chords, knobs, drums }; неизвестное значение читается как умолчание,
// поэтому старые и испорченные данные не ломают сцену. Сценарий только прячет блоки: ничего не удаляется и не выключается.

// Аккорды над текстом: одна кнопка, три режима по кругу (слово автора 20.12.2026: «кнопка с тремя режимами»)
export const CHORD_MODES = ['both', 'text', 'chords'];
// режим сцены → параметр show у lyricsHTML (music/lyrics.js)
export const CHORD_SHOW = { both: 'all', text: 'text', chords: 'chords' };
export const chordMode = (v) => (CHORD_MODES.includes(v) ? v : 'both');
export const nextChordMode = (v) => CHORD_MODES[(CHORD_MODES.indexOf(chordMode(v)) + 1) % CHORD_MODES.length];

// Блоки сцены (screens/stage.js: stageBlocks; названия — lay.s.<id>)
export const BLOCKS = ['main', 'seek', 'player', 'padfx', 'tempo', 'chips', 'keys', 'drums', 'pads', 'bar'];

// Сценарии: show — какие блоки остаются (остальные прячутся), hide — какие прячутся (остальные остаются);
// text — показывать слова и аккорды песни (false — вместо текста в блоке main остаётся список песен);
// list — список песен рядом с текстом; timer — таймер под верхним рядом.
// Править набор — только здесь: экран и тесты читают эту карту.
export const SCENES = {
  all: {}, // как было: вся сцена по раскладке человека
  lyrics: { show: ['main'], list: false, timer: false }, // «Текст и аккорды»: всё, кроме текста и аккордов, убрано
  // «Без текста»: всё, КРОМЕ метронома, текста и аккордов, — буквальное прочтение слов автора 20.12.2026; подтвердить у автора
  sound: { hide: ['tempo'], text: false },
  bed: { show: ['keys', 'padfx', 'tempo'], timer: false }, // «Подложка и метроном»: пэды фона (с управлением пэдом) и метроном
};
export const SCENE_IDS = Object.keys(SCENES);
export const sceneOf = (v) => (SCENE_IDS.includes(v) ? v : 'all');

// Настройки вида из settings (без записи): всегда полный набор полей с умолчаниями
export function viewOf(settings) {
  const v = (settings && settings.stageView) || {};
  return { scene: sceneOf(v.scene), chords: chordMode(v.chords), knobs: v.knobs !== false, drums: v.drums !== false, timer: v.timer !== false, auto: v.auto !== false };
}
// Записать часть настроек вида (только известные поля, значения приводятся к допустимым)
export function setView(settings, patch) {
  const cur = viewOf(settings), p = patch || {};
  if ('scene' in p) cur.scene = sceneOf(p.scene);
  if ('chords' in p) cur.chords = chordMode(p.chords);
  if ('knobs' in p) cur.knobs = !!p.knobs;
  if ('drums' in p) cur.drums = !!p.drums;
  if ('timer' in p) cur.timer = !!p.timer; // секундомер в верхнем ряду
  if ('auto' in p) cur.auto = !!p.auto; // секундомер идёт сам с открытия сцены
  settings.stageView = cur;
  return cur;
}

// Крутилки громкости — только у того, что есть на экране (слово автора 02.01.2027). shown — видимые блоки; on — что звучит или задано
// песней, хотя его блока нет (клик из песни, минусовка, фон): громкость того, что слышно, не пропадает. «Общая» — всегда, не здесь.
const KNOB_BLOCKS = { media: ['player', 'seek'], pad: ['keys', 'padfx'], sounds: ['pads', 'drums'], metro: ['tempo'], arp: ['padfx'], glide: ['padfx'] };
export const knobsFor = (shown, on = {}) => Object.keys(KNOB_BLOCKS).filter((k) => on[k] || KNOB_BLOCKS[k].some((id) => shown.includes(id)));

// Что прячет сценарий: блоки (поверх скрытых человеком в раскладке) и части блока main.
// editing — идёт правка раскладки: сценарий не действует, чтобы не путать скрытое человеком со скрытым сценарием.
export function sceneHides(view, editing = false) {
  const v = view || {}, sc = SCENES[editing ? 'all' : sceneOf(v.scene)];
  let hide = sc.show ? BLOCKS.filter((id) => !sc.show.includes(id)) : (sc.hide || []).slice();
  if (v.drums === false && !hide.includes('drums')) hide = hide.concat('drums'); // драм-пэды убраны отдельным переключателем
  return { blocks: hide, text: sc.text !== false, list: sc.list !== false, timer: sc.timer !== false && v.timer !== false, knobs: v.knobs !== false, drums: v.drums !== false };
}
