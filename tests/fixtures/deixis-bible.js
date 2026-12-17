// Слайды Писания Deixis в том виде, как их отдаёт GET /view/state (DeixisJson: encodeDefaults — поля по умолчанию пишутся, null тоже).
// Для «Экрана зала» (tests/feed.test.js, tests/e2e/feedbible.spec.js). Новый вид — Deixis 0.10.79 (deixis-app PR 20, Bible.kt:
// buildScriptureSlides), старый — до него (полей modules, part, align, sizeLimit ещё нет).
const style = { background: 4278190080, color: 4294967295, sizePercent: 20, shadow: true, outline: false, caps: false, align: 'CENTER', valign: 'MIDDLE', margins: null, lineHeight: 1.2 };

// Новый вид: два перевода друг под другом, общий адрес на двух языках внизу, названия переводов у адреса
export const stacked = {
  type: 'scripture',
  blocks: [
    { text: 'Ибо так возлюбил Бог мир, что отдал Сына Своего Единородного, дабы всякий верующий в Него не погиб, но имел жизнь вечную.', ref: null, label: null },
    { text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.', ref: null, label: null },
  ],
  ref: 'От Иоанна 3:16 · John 3:16', refPosition: 'BOTTOM', sideBySide: false, style,
  modules: 'RST · KJV', part: null, align: null, sizeLimit: null,
};

// Длинный стих, поделённый на слайды: вторая часть из двух, по левому краю, размер A−
export const split = {
  type: 'scripture',
  blocks: [
    { text: 'и сказал им: так написано, и так надлежало пострадать Христу, и воскреснуть из мертвых в третий день,', ref: null, label: null },
    { text: 'And said unto them, Thus it is written, and thus it behoved Christ to suffer, and to rise from the dead the third day:', ref: null, label: null },
  ],
  ref: 'От Луки 24:46 · Luke 24:46', refPosition: 'BOTTOM', sideBySide: false, style,
  modules: 'RST · KJV', part: '2/2', align: 'LEFT', sizeLimit: 0.055,
};

// Старый вид (Deixis до 0.10.79): два перевода рядом, адрес одной строкой — новых полей нет
export const sideBySide = {
  type: 'scripture',
  blocks: [{ text: 'Господь — Пастырь мой; я ни в чем не буду нуждаться.', ref: null }, { text: 'The LORD is my shepherd; I shall not want.', ref: null }],
  ref: 'Пс 22:1', refPosition: 'BOTTOM', sideBySide: true, style,
};

export const state = (content) => ({ rev: 3, state: { mode: 'NORMAL', now: 1000, content } });
