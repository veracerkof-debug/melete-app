// Уроки учебника (решение автора 30.10.2026): глава делится на уроки по кускам текста — secs (0 — вступление до первого
// подзаголовка h3, 1 — первый подзаголовок…); текст не повторяется: главу можно читать подряд или проходить уроками.
// Урок: название ls.<id>; упражнения — по инструменту lx.<id>.p | .g | .b (пианино, гитара, бас) и без инструмента lx.<id>.t;
// проверки — схемы с настройкой поверх st ({ lab, cfg, only — для каких инструментов, по умолчанию для всех }):
// xplay — сыграть ноты, xchord — аккорды, xtap — ритм касаниями, xtool — открыть инструмент (labs6.js);
// ex — вопросы тренировки нужных видов (labs.js), sing — пение с тюнером (labs5.js).
// Порядок «Начального пути» (PATH) — учебный, по опыту курсов (Justin Guitar, Simply Piano, Fender Play, школы Alfred,
// Hal Leonard; программа сольфеджио 1 класса): ритм с первого урока, аккорды к девятому, песня с аккордами к десятому.

const tool = (t, bpm) => ({ lab: 'xtool', cfg: { tool: t, bpm: bpm || 0 } });
const play = (n, only) => ({ lab: 'xplay', cfg: { n }, only });
const chord = (ch, only) => ({ lab: 'xchord', cfg: { ch }, only });
const tap = (cells, bpm = 72, sub = 2, num = 4) => ({ lab: 'xtap', cfg: { cells, bpm, sub, num } });
const quiz = (...kinds) => ({ lab: 'ex', cfg: { on: kinds.join(','), fixed: true } });
const sing = (kind) => ({ lab: 'sing', cfg: { kind, fixed: true } });
const piece = (id) => ({ lab: 'piece', cfg: { id } }); // произведение (pieces.js): ноты, табы, проверка игры

export const LESSONS = {
  // «Первые шаги» — книга новичка (решение автора 31.10.2026): глава = один короткий урок простым языком
  f1: [{ id: 'f1', secs: [0], ex: [play({ p: 'C3 C6', g: 'E2 E4', b: 'E1 G2' })] }],
  f2: [{ id: 'f2', secs: [0], ex: [play({ p: 'C4 C#4 D4', g: 'E2 A2 D3 G3 B3 E4', b: 'E1 A1 D2 G2' })] }],
  f3: [{ id: 'f3', secs: [0], ex: [] }],
  f4: [{ id: 'f4', secs: [0], ex: [tool('tuner'), play({ p: 'A4', g: 'E2 A2 D3 G3 B3 E4', b: 'E1 A1 D2 G2' })] }],
  f5: [{ id: 'f5', secs: [0], ex: [play({ p: 'C4 D4 E4', g: 'C3 D3 E3', b: 'C2 D2 E2' }), quiz('staff')] }],
  f6: [{ id: 'f6', secs: [0], ex: [play({ p: 'C4 D4 E4 F4 G4', g: 'E4 F4 G4', b: 'E1 F1 G1' })] }],
  f7: [{ id: 'f7', secs: [0], ex: [tool('metro', 60), tap('1010101010101010', 60)] }],
  f8: [{ id: 'f8', secs: [0], ex: [tap('1000100010101010', 66)] }],
  f9: [{ id: 'f9', secs: [0], ex: [piece('lightly')] }],
  f10: [{ id: 'f10', secs: [0], ex: [tap('1010101010101010', 72), piece('jacques')] }],
  f11: [{ id: 'f11', secs: [0], ex: [tap('1111101011111010', 66)] }],
  f12: [{ id: 'f12', secs: [0], ex: [tap('1010001010100000', 72)] }],
  f13: [{ id: 'f13', secs: [0], ex: [piece('ode')] }],
  f14: [{ id: 'f14', secs: [0], ex: [play({ p: 'C4 E4 G4', g: 'C3 E3 G3', b: 'C2 E2 G2' }), chord({ p: 'C', g: 'C' }, 'pg')] }],
  f15: [{ id: 'f15', secs: [0], ex: [chord({ p: 'C F G', g: 'Em A D' }, 'pg'), play({ b: 'E1 A1 D2' }, 'b')] }],
  f16: [{ id: 'f16', secs: [0], ex: [tool('metro', 60), chord({ p: 'C G C G', g: 'A D A D' }, 'pg'), play({ b: 'A1 D2 A1 D2' }, 'b')] }],
  f17: [{ id: 'f17', secs: [0], ex: [piece('saints')] }],
  f18: [{ id: 'f18', secs: [0], ex: [quiz('triear'), chord({ p: 'C Cm', g: 'A Am' }, 'pg'), play({ b: 'A1 C2 E2 A1 C#2 E2' }, 'b')] }],
  f19: [{ id: 'f19', secs: [0], ex: [play({ p: 'C4 D4 E4 F4 G4 A4 B4 C5', g: 'C3 D3 E3 F3 G3 A3 B3 C4', b: 'C2 D2 E2 F2 G2 A2 B2 C3' }), sing('deg')] }],
  f20: [{ id: 'f20', secs: [0], ex: [play({ p: 'C4 C#4 D4 D#4 E4', g: 'E4 F4 F#4 G4 G#4', b: 'E1 F1 F#1 G1 G#1' })] }],
  f21: [{ id: 'f21', secs: [0], ex: [tap('101010101010', 84, 2, 3), piece('amazing')] }],
  f22: [{ id: 'f22', secs: [0], ex: [quiz('staff')] }],
  f23: [{ id: 'f23', secs: [0], ex: [play({ p: 'A4 C5 D5 E5 G5', g: 'A2 C3 D3 E3 G3', b: 'A1 C2 D2 E2 G2' }), tool('metro', 80)] }],
  f24: [{ id: 'f24', secs: [0], ex: [tool('metro', 80), tool('audio')] }],
  // «Гитара с нуля» (классическая гитара): сначала только мажорные аккорды, минор — после (слово автора 25.11.2026)
  g1: [{ id: 'g1', secs: [0], ex: [] }],
  g2: [{ id: 'g2', secs: [0], ex: [] }],
  g3: [{ id: 'g3', secs: [0], ex: [tool('tuner'), play({ g: 'E2 A2 D3 G3 B3 E4' }, 'g')] }],
  g4: [{ id: 'g4', secs: [0], ex: [tool('metro', 60), tap('1010101010101010', 60)] }],
  g5: [{ id: 'g5', secs: [0], ex: [chord({ g: 'C D E' }, 'g')] }],
  g7: [{ id: 'g7', secs: [0], ex: [chord({ g: 'G A' }, 'g')] }],
  g9: [{ id: 'g9', secs: [0], ex: [tool('metro', 60), chord({ g: 'C G C G D G' }, 'g'), piece('saints')] }],
  g10: [{ id: 'g10', secs: [0], ex: [chord({ g: 'Am Em Dm' }, 'g'), quiz('triear')] }],
  g13: [{ id: 'g13', secs: [0], ex: [tool('metro', 70), tap('1010101010101010', 70)] }],
  g14: [{ id: 'g14', secs: [0], ex: [tool('metro', 70), tap('1011011110110111', 70)] }],
  g15: [{ id: 'g15', secs: [0], ex: [tool('metro', 70), chord({ g: 'Am Em Am Dm Am Em Am Am' }, 'g'), tap('1011011110110111', 70)] }],
  g18: [{ id: 'g18', secs: [0], ex: [chord({ g: 'E7 A7 D7' }, 'g')] }],
  g19: [{ id: 'g19', secs: [0], ex: [tool('metro', 60), chord({ g: 'C Am F G' }, 'g')] }],
  g20: [{ id: 'g20', secs: [0], ex: [tool('metro', 60), chord({ g: 'G Em C D' }, 'g'), chord({ g: 'C Am F G' }, 'g')] }],
  g21: [{ id: 'g21', secs: [0], ex: [tool('metro', 60), chord({ g: 'Am' }, 'g')] }],
  g22: [{ id: 'g22', secs: [0], ex: [tool('metro', 60), chord({ g: 'Am C G Em Am' }, 'g')] }],
  g23: [{ id: 'g23', secs: [0], ex: [chord({ g: 'F' }, 'g')] }],
  g24: [{ id: 'g24', secs: [0], ex: [chord({ g: 'F Bm' }, 'g')] }],
  g26: [{ id: 'g26', secs: [0], ex: [chord({ g: 'Am7 Em7 Dm7' }, 'g')] }],
  g27: [{ id: 'g27', secs: [0], ex: [tool('metro', 60), chord({ g: 'Dm7 G7 Cmaj7 Am7' }, 'g')] }],
  g28: [{ id: 'g28', secs: [0], ex: [tool('metro', 60), play({ g: 'C3 D3 E3 F3 G3 A3 B3 C4' }, 'g')] }],
  g29: [{ id: 'g29', secs: [0], ex: [tool('metro', 60), play({ g: 'A2 B2 C3 D3 E3 F3 G3 A3' }, 'g')] }],
  g30: [{ id: 'g30', secs: [0], ex: [tool('metro', 60), play({ g: 'A2 C3 D3 E3 G3 A3 C4 D4 E4 G4 A4 C5' }, 'g')] }],
  g32: [{ id: 'g32', secs: [0], ex: [tool('metro', 60), tap('1010101010101010', 60)] }],
  g33: [{ id: 'g33', secs: [0], ex: [tool('metro', 60), chord({ g: 'C D E G A F' }, 'g')] }],
  g34: [{ id: 'g34', secs: [0], ex: [chord({ g: 'F#m Fm Bb' }, 'g')] }],
  g35: [{ id: 'g35', secs: [0], ex: [tool('metro', 60), chord({ g: 'C Am D Bm E F#m' }, 'g')] }],
  g36: [{ id: 'g36', secs: [0], ex: [tool('metro', 60), tap('1111111111111111', 60)] }],
  g37: [{ id: 'g37', secs: [0], ex: [tool('metro', 80), chord({ g: 'C C G G C C G C' }, 'g')] }],
  g38: [{ id: 'g38', secs: [0], ex: [tool('metro', 70), chord({ g: 'Am G Am C D Am' }, 'g')] }],
  g39: [{ id: 'g39', secs: [0], ex: [tool('metro', 60), chord({ g: 'Am C D F Am C E E' }, 'g')] }],
  g40: [{ id: 'g40', secs: [0], ex: [tool('metro', 60), play({ g: 'G2 A2 B2 C3 D3 E3 F#3 G3' }, 'g')] }],
  g41: [{ id: 'g41', secs: [0], ex: [quiz('triear')] }],
  g42: [{ id: 'g42', secs: [0], ex: [tool('metro', 70), play({ g: 'E3 E3 F3 G3 G3 F3 E3 D3 C3 C3 D3 E3 E3 D3 D3' }, 'g')] }],
  g43: [{ id: 'g43', secs: [0], ex: [quiz('triear')] }],
  g44: [{ id: 'g44', secs: [0], ex: [tool('metro', 60)] }],
  g45: [{ id: 'g45', secs: [0], ex: [tool('metro', 50), tap('1111111111111111', 50, 4)] }],
  g46: [{ id: 'g46', secs: [0], ex: [chord({ g: 'Bb B C Bb' }, 'g')] }],
  g47: [{ id: 'g47', secs: [0], ex: [tool('metro', 60), play({ g: 'D3 E3 F3 G3 A3 A#3 C4 D4' }, 'g'), play({ g: 'C3 D3 D#3 F3 G3 G#3 A#3 C4' }, 'g')] }],
  g48: [{ id: 'g48', secs: [0], ex: [tool('metro', 60), play({ g: 'A2 B2 C3 D3 E3 F3 G#3 A3' }, 'g')] }],
  // «Воршип» — игра в команде на служении (слово автора 11.12.2026): глава = один урок, упражнения по инструментам
  w1: [{ id: 'w1', secs: [0], ex: [tool('metro', 70), tap('1000000010000000', 70)] }],
  w2: [{ id: 'w2', secs: [0], ex: [quiz('degof', 'func'), chord({ p: 'F C G Am', g: 'C G D Em' }, 'pg'), play({ b: 'F1 C2 G1 A1' }, 'b')] }],
  w3: [{ id: 'w3', secs: [0], ex: [tool('theory'), quiz('degof'), chord({ p: 'G D Em C', g: 'G D Em C' }, 'pg'), play({ b: 'G1 D2 E2 C2' }, 'b')] }],
  w4: [{ id: 'w4', secs: [0], ex: [tool('metro', 72), tap('1010101010101010', 72), tap('100100100100', 60, 3, 2)] }],
  w5: [{ id: 'w5', secs: [0], ex: [play({ p: 'C4 F4 G4 C4 E4 G4 C4 D4 G4', g: 'C3 F3 G3 C3 E3 G3 C3 D3 G3', b: 'C2 E2 F2' }), quiz('chear')] }],
  w6: [{ id: 'w6', secs: [0], ex: [tool('drone'), tool('metro', 70)] }],
  w7: [{ id: 'w7', secs: [0], ex: [tool('drone'), tool('metro', 68)] }],
  w8: [{ id: 'w8', secs: [0], ex: [play({ g: 'D3 A2 E2 G3 B3 E4' }, 'g'), chord({ p: 'C G Am F', g: 'C G Am F' }, 'pg'), play({ p: 'E4 G4 C5', b: 'C2 G1 A1 F2' }, 'pb')] }],
  w9: [{ id: 'w9', secs: [0], ex: [tool('metro', 66), play({ p: 'C2 G2 C4 E4 G4', b: 'C2 G1' }, 'pb'), chord({ p: 'C G Am F', g: 'C G Am F' }, 'pg')] }],
  w10: [{ id: 'w10', secs: [0], ex: [tool('metro', 72), play({ p: 'F1 C2 G1 A1', g: 'F2 C3 G2 A2', b: 'F1 C2 G1 A1' }), tap('1000100010001000', 72)] }],
  w11: [{ id: 'w11', secs: [0], ex: [tool('metro', 68), tap('1010100010101000', 68)] }],
  w12: [{ id: 'w12', secs: [0], ex: [tool('drone'), play({ p: 'G3 B3 D4', g: 'G3 B3 D4', b: 'G1 D2' })] }],
  g49: [{ id: 'g49', secs: [0], ex: [tool('metro', 60), play({ g: 'C3 D3 E3 F3 G3 A3 B3 C4' }, 'g'), play({ g: 'A3 G3 F3 E3 D3 C3 B2 A2' }, 'g')] }],
  g31: [{ id: 'g31', secs: [0], ex: [tool('metro', 60), play({ g: 'E2 F2 F#2 G2 G#2 A2 A#2 B2 C3 C#3 D3 D#3 E3' }, 'g')] }],
  play: [
    { id: 'play1', secs: [0, 1, 2], ex: [tool('tuner'), play({ p: 'C4 D4 E4 F4 G4', g: 'E2 A2 D3 G3 B3 E4', b: 'E1 A1 D2 G2' })] },
    { id: 'play2', secs: [3], ex: [chord({ p: 'C F G C', g: 'A D E A' }, 'pg'), play({ b: 'A1 E2 D2 A2 E1 B1' }, 'b'), tool('metro', 60), piece('rising')] },
    { id: 'play3', secs: [4], ex: [chord({ p: 'C F G C', g: 'G C D G' }, 'pg'), play({ b: 'G1 C2 D2 G1' }, 'b'), tool('metro', 80), piece('saints')] },
    { id: 'play4', secs: [5], ex: [play({ p: 'C3 B2 A2 F2 G2 C3', g: 'C3 B2 A2 F2 G2 C3', b: 'C2 B1 A1 F1 G1 C2' }), tool('metro', 70), piece('canon')] },
    { id: 'play5', secs: [6], ex: [play({ p: 'A4 C5 D5 E5 G5 A5', g: 'A2 C3 D3 E3 G3 A3', b: 'A1 C2 D2 E2 G2 A2' }), tool('metro', 90), piece('mblues')] },
    { id: 'play6', secs: [7], ex: [piece('amazing'), tool('metro', 80), tool('audio')] },
  ],
  sound: [
    { id: 'sound1', secs: [0, 1, 2], ex: [tool('tuner'), sing('iv')] },
    { id: 'sound2', secs: [3, 4, 5], ex: [play({ p: 'C4 D4 E4 F4 G4 A4 B4 C5', g: 'E4 F4 G4 B3 C4 D4', b: 'E1 F1 G1 A1 B1 C2' }), quiz('staff'), piece('lightly')] },
    { id: 'sound3', secs: [6, 7, 8], ex: [quiz('staff')] },
  ],
  rhythm: [
    { id: 'rhythm1', secs: [0, 1], ex: [tool('metro', 70), tap('1010101010001000', 70), piece('twinkle')] },
    { id: 'rhythm2', secs: [2, 3], ex: [tap('1001101010001000', 72), piece('ode')] },
    { id: 'rhythm3', secs: [4, 5], ex: [tap('100100111100111100111100', 66, 3)] },
    { id: 'rhythm4', secs: [6], ex: [tap('1111111110101010', 80)] },
  ],
  meter: [
    { id: 'meter1', secs: [0, 1, 2], ex: [tool('metro', 80), tap('1010101010101010', 80), piece('jacques')] },
    { id: 'meter2', secs: [3, 4, 5], ex: [tap('101010100010', 90, 2, 3), piece('amazing')] },
    { id: 'meter3', secs: [6, 7], ex: [tap('1011010110110100', 76), piece('saints')] },
  ],
  pitch: [
    { id: 'pitch1', secs: [0, 1, 2], ex: [play({ p: 'C4 C#4 D4 D#4 E4 F4', g: 'E4 F4 F#4 G4 G#4 A4', b: 'E1 F1 F#1 G1 G#1 A1' }), piece('mountain')] },
    { id: 'pitch2', secs: [3, 4], ex: [tool('tuner')] },
  ],
  mode: [
    { id: 'mode1', secs: [0, 1, 2], ex: [play({ p: 'C4 D4 E4 F4 G4 A4 B4 C5', g: 'C3 D3 E3 F3 G3 A3 B3 C4', b: 'C2 D2 E2 F2 G2 A2 B2 C3' }), sing('deg')] },
    { id: 'mode2', secs: [3, 4], ex: [play({ p: 'B3 C4 D4 C4 F4 E4', g: 'B2 C3 D3 C3 F3 E3', b: 'B1 C2 D2 C2 F2 E2' }), sing('deg')] },
    { id: 'mode3', secs: [5], ex: [play({ p: 'A3 B3 C4 D4 E4 F4 G#4 A4', g: 'A2 B2 C3 D3 E3 F3 G#3 A3', b: 'A1 B1 C2 D2 E2 F2 G#2 A2' }), piece('greensleeves')] },
  ],
  keys: [
    { id: 'keys1', secs: [0, 1, 2, 3], ex: [play({ p: 'G3 A3 B3 C4 D4 E4 F#4 G4', g: 'G2 A2 B2 C3 D3 E3 F#3 G3', b: 'G1 A1 B1 C2 D2 E2 F#2 G2' }), quiz('sig'), piece('minuet')] },
    { id: 'keys2', secs: [4, 5], ex: [tool('theory'), quiz('rel', 'sig')] },
    { id: 'keys3', secs: [6, 7], ex: [quiz('degof')] },
  ],
  melody: [
    { id: 'melody1', secs: [0, 1, 2], ex: [piece('ode')] },
    { id: 'melody2', secs: [3, 4], ex: [play({ p: 'C4 D4 E4 D4 E4 F4 E4 F4 G4', g: 'C3 D3 E3 D3 E3 F3 E3 F3 G3', b: 'C2 D2 E2 D2 E2 F2 E2 F2 G2' }), piece('korobeiniki')] },
  ],
  perform: [
    { id: 'perform1', secs: [0, 1, 2], ex: [tool('metro', 60), tool('metro', 120)] },
    { id: 'perform2', secs: [3, 4, 5], ex: [piece('furelise')] },
  ],
  iv: [
    { id: 'iv1', secs: [0], ex: [quiz('ivname', 'ivear'), sing('iv')] },
    { id: 'iv2', secs: [1, 2, 3], ex: [quiz('inv', 'ivbuild')] },
    { id: 'iv3', secs: [4, 5], ex: [quiz('ivear')] },
    { id: 'iv4', secs: [6], ex: [quiz('ivbuild')] },
  ],
  chords: [
    { id: 'chords1', secs: [0, 1], ex: [chord({ p: 'C F G Am', g: 'A D E Am Em' }, 'pg'), play({ b: 'C2 E2 G2 A1 C2 E2' }, 'b'), quiz('triear')] },
    { id: 'chords2', secs: [2], ex: [quiz('invear'), chord({ p: 'C F G C', g: 'C G Am F' }, 'pg'), piece('prelude')] },
    { id: 'chords3', secs: [3, 4], ex: [quiz('chear', 'spell')] },
    { id: 'chords4', secs: [5, 6], ex: [quiz('chear')] },
    { id: 'chords5', secs: [7], ex: [] },
  ],
  scales: [
    { id: 'scales1', secs: [0, 1, 2], ex: [play({ p: 'D4 E4 F4 G4 A4 B4 C5 D5', g: 'D3 E3 F3 G3 A3 B3 C4 D4', b: 'D2 E2 F2 G2 A2 B2 C3 D3' }), quiz('scale')] },
    { id: 'scales2', secs: [3], ex: [quiz('scale')] },
    { id: 'scales3', secs: [4, 5, 6], ex: [play({ p: 'A3 B3 C4 D4 E4 F#4 G#4 A4', g: 'A2 B2 C3 D3 E3 F#3 G#3 A3', b: 'A1 B1 C2 D2 E2 F#2 G#2 A2' })] },
    { id: 'scales4', secs: [7, 8, 9], ex: [play({ p: 'A4 C5 D5 Eb5 E5 G5 A5', g: 'A2 C3 D3 Eb3 E3 G3 A3', b: 'A1 C2 D2 Eb2 E2 G2 A2' })] },
    { id: 'scales5', secs: [10, 11, 12], ex: [] },
  ],
  key: [
    { id: 'key1', secs: [0, 1, 2], ex: [chord({ p: 'C F G C', g: 'G C D G' }, 'pg'), play({ b: 'C2 F2 G2 C2' }, 'b'), quiz('func', 'rn'), piece('jingle')] },
    { id: 'key2', secs: [3, 4, 5], ex: [chord({ p: 'Am Dm E Am', g: 'Am Dm E Am' }, 'pg'), play({ b: 'A1 D2 E2 A1' }, 'b')] },
  ],
  // джазовый раздел
  slash: [{ id: 'slash1', secs: [0, 1, 2], ex: [] }, { id: 'slash2', secs: [3, 4], ex: [] }],
  melmin: [
    { id: 'melmin1', secs: [0, 1], ex: [play({ p: 'C4 D4 Eb4 F4 G4 A4 B4 C5', g: 'C3 D3 Eb3 F3 G3 A3 B3 C4', b: 'C2 D2 Eb2 F2 G2 A2 B2 C3' }), quiz('parent')] },
    { id: 'melmin2', secs: [2, 3, 4], ex: [quiz('twin', 'parent')] },
  ],
  iivi: [
    { id: 'iivi1', secs: [0, 1], ex: [play({ p: 'F4 C5 F4 B4 E4 B4', g: 'F3 C4 F3 B3 E3 B3', b: 'D2 G2 C2' }), piece('miivi')] },
    { id: 'iivi2', secs: [2, 3], ex: [quiz('iivi'), tool('metro', 100)] },
    { id: 'iivi3', secs: [4, 5], ex: [quiz('iivi')] },
  ],
  ana: [
    { id: 'ana1', secs: [0, 1], ex: [quiz('rn', 'secdom')] },
    { id: 'ana2', secs: [2, 3], ex: [quiz('secdom')] },
    { id: 'ana3', secs: [4, 5], ex: [quiz('subv', 'dim7')] },
  ],
  voice: [
    { id: 'voice1', secs: [0, 1], ex: [play({ p: 'D3 C4 F4 G2 F3 B3 C3 B3 E4', g: 'D3 C4 F4 G2 F3 B3 C3 B3 E4', b: 'D2 A2 C3 G1 D2 F2 C2 G2 B2' })] },
    { id: 'voice2', secs: [2, 3], ex: [tool('metro', 90)] },
    { id: 'voice3', secs: [4], ex: [quiz('twin')] },
    { id: 'voice4', secs: [5, 6, 7], ex: [] },
    { id: 'voice5', secs: [8, 9], ex: [] },
  ],
  hands: [
    { id: 'hands1', secs: [0, 1], ex: [play({ p: 'D3 G3 C4 F4 A4', g: 'D3 G3 C4 F4 A4', b: 'D2 A2 D3 F3 A3' })] },
    { id: 'hands2', secs: [2, 3], ex: [] },
    { id: 'hands3', secs: [4, 5, 6], ex: [] },
  ],
  mod: [{ id: 'mod1', secs: [0, 1, 2], ex: [] }, { id: 'mod2', secs: [3, 4], ex: [] }],
  reharm: [
    { id: 'reharm1', secs: [0, 1, 2], ex: [quiz('func')] },
    { id: 'reharm2', secs: [3, 4, 5], ex: [quiz('subv', 'dim7')] },
    { id: 'reharm3', secs: [6, 7], ex: [quiz('verdict')] },
    { id: 'reharm4', secs: [8, 9, 10], ex: [] },
    { id: 'reharm5', secs: [11, 12], ex: [] },
    { id: 'reharm6', secs: [13], ex: [quiz('twin')] },
  ],
  centers: [
    { id: 'centers1', secs: [0, 1], ex: [quiz('countdown')] },
    { id: 'centers2', secs: [2, 3], ex: [quiz('countdown', 'locv')] },
  ],
  comp: [
    { id: 'comp1', secs: [0, 1, 2], ex: [tool('metro', 120)] },
    { id: 'comp2', secs: [3, 4], ex: [tap('1001000010010000', 120)] },
    { id: 'comp3', secs: [5, 6], ex: [] },
  ],
  latin: [
    { id: 'latin1', secs: [0, 1], ex: [quiz('clave')] },
    { id: 'latin2', secs: [2, 3], ex: [tap('1001001000101000', 100)] },
    { id: 'latin3', secs: [4, 5], ex: [tap('0010100010010010', 100)] },
  ],
  forms: [
    { id: 'forms1', secs: [0, 1, 2], ex: [quiz('flen')] },
    { id: 'forms2', secs: [3, 4], ex: [piece('mblues')] },
    { id: 'forms3', secs: [5, 6, 7], ex: [] },
  ],
  arr: [{ id: 'arr1', secs: [0, 1], ex: [] }, { id: 'arr2', secs: [2], ex: [] }, { id: 'arr3', secs: [3, 4], ex: [] }],
  impro: [
    { id: 'impro1', secs: [0, 1, 2], ex: [quiz('scale')] },
    { id: 'impro2', secs: [3, 4], ex: [] },
    { id: 'impro3', secs: [5, 6, 7], ex: [] },
  ],
  lines: [
    { id: 'lines1', secs: [0, 1, 2], ex: [play({ p: 'G4 A4 B4 D5 E5', g: 'G3 A3 B3 D4 E4', b: 'G2 A2 B2 D3 E3' }), quiz('m6over')] },
    { id: 'lines2', secs: [3, 4, 5], ex: [play({ p: 'G4 F#4 F4 E4 D4 C4 B3 A3 G3', g: 'G3 F#3 F3 E3 D3 C3 B2 A2 G2', b: 'G2 F#2 F2 E2 D2 C2 B1 A1 G1' })] },
  ],
  outside: [{ id: 'outside1', secs: [0, 1], ex: [] }],
  trad: [{ id: 'trad1', secs: [0, 1], ex: [piece('saints')] }, { id: 'trad2', secs: [2, 3], ex: [] }],
  tune: [
    { id: 'tune1', secs: [0, 1, 2], ex: [quiz('verdict')] },
    { id: 'tune2', secs: [3], ex: [] },
    { id: 'tune3', secs: [4, 5, 6], ex: [] },
  ],
  practice: [
    { id: 'practice1', secs: [0, 1, 2], ex: [] },
    { id: 'practice2', secs: [3, 4, 5], ex: [tool('audio')] },
    { id: 'practice3', secs: [6, 7, 8], ex: [] },
  ],
};

// Пути: от новичка до продвинутого. start — «Начальный путь» (с нуля до первой песни), mid — «Уверенный музыкант»
// (грамота и гармония школы до конца, классика), jazz — «Джазовый путь» (от ii–V–I до игры «снаружи»), pro — «Мастерство»
// (всё остальное: напряжения, расположения, реармонизация, аранжировка, формы, тема)
export const PATHS = {
  first: Array.from({ length: 24 }, (_, i) => 'f' + (i + 1)),
  guitar: ['g2', 'g1', 'g3', 'g4', 'g32', 'g5', 'g7', 'g23', 'g33', 'g13', 'g9', 'g10', 'g24', 'g34', 'g35', 'g36', 'g14', 'g15', 'g19', 'g20', 'g37', 'g38', 'g39', 'g28', 'g40', 'g29', 'g31', 'g41', 'g30', 'g42', 'g18', 'g26', 'g27', 'g43', 'g44', 'g45', 'g21', 'g22', 'g46', 'g47', 'g48', 'g49'], // «Гитара с нуля» — новый порядок (слово автора 25.11.2026)
  start: ['play1', 'rhythm1', 'sound2', 'rhythm2', 'meter1', 'pitch1', 'mode1', 'chords1', 'play2', 'play3',
    'iv1', 'keys1', 'keys2', 'key1', 'mode3', 'play4', 'meter2', 'meter3', 'play5', 'play6'],
  mid: ['sound1', 'sound3', 'rhythm3', 'rhythm4', 'pitch2', 'mode2', 'keys3', 'melody1', 'melody2', 'perform1',
    'perform2', 'iv2', 'iv3', 'iv4', 'chords2', 'chords3', 'scales1', 'scales3', 'key2', 'practice1'],
  jazz: ['slash1', 'melmin1', 'iivi1', 'iivi2', 'ana1', 'voice1', 'voice2', 'comp1', 'comp2', 'forms1', 'forms2', 'lines1',
    'impro1', 'iivi3', 'ana2', 'voice3', 'hands1', 'comp3', 'impro2', 'lines2', 'ana3', 'melmin2', 'mod1', 'mod2', 'reharm1',
    'reharm2', 'latin1', 'latin2', 'arr1', 'arr2', 'reharm3', 'centers1', 'centers2', 'hands3', 'outside1', 'tune1'],
  pro: ['chords4', 'scales2', 'slash2', 'voice4', 'hands2', 'scales4', 'reharm4', 'reharm5', 'reharm6', 'latin3', 'forms3', 'arr3',
    'voice5', 'impro3', 'chords5', 'scales5', 'trad1', 'trad2', 'tune2', 'tune3', 'practice2', 'practice3'],
};
PATHS.worship = Array.from({ length: 12 }, (_, i) => 'w' + (i + 1)); // «Воршип» — виден в церковном режиме
export const PATH = PATHS.start;
// какие пути показывать в разделе учебника
export const SEC_PATHS = { first: ['first', 'guitar'], school: ['start', 'mid'], jazz: ['jazz', 'pro'], worship: ['worship'] };
// Уровень учебника — как в профиле (beginner, amateur — «средний», advanced, pro); у урока — с какого уровня он открыт
export const LEVELS = ['beginner', 'amateur', 'advanced', 'pro'];
export const lessonLevel = (id) => (/^[fgw]\d+$/.test(id) ? 0 : PATHS.pro.includes(id) ? 3 : JAZZ_CH.has(lessonById(id) && lessonById(id).ch) || PATHS.jazz.includes(id) ? 2 : 1);
const JAZZ_CH = new Set(['slash', 'melmin', 'iivi', 'ana', 'voice', 'hands', 'mod', 'reharm', 'centers', 'comp', 'latin', 'forms', 'arr', 'impro', 'lines', 'outside', 'trad', 'tune']);
// Какие пути показывать на уровне (первый — главный)
export const LEVEL_PATHS = { beginner: ['first', 'guitar'], amateur: ['mid', 'start'], advanced: ['jazz', 'mid'], pro: ['pro', 'jazz'] };

export const lessonById = (id) => { for (const [ch, ls] of Object.entries(LESSONS)) { const i = ls.findIndex((l) => l.id === id); if (i >= 0) return { ...ls[i], ch, n: i + 1 }; } return null; };
export const INSTS = ['p', 'g', 'b'];
