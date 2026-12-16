// Обрезанные копии файлов в медиатеке (01.12.2026): прежняя запись в папку Melete оставляла от большого файла одну часть (768 КБ),
// а зеркало принимало её за новый файл «Имя (13).mp3». Здесь — как их узнать (чистая функция): пустой файл, либо ровно 768 КБ и
// в имени счётчик «(N)» или рядом есть полный файл с тем же именем. Удаляет только человек, после подтверждения.
export const CUT_SIZE = 768 * 1024;
const EXT = /\.[A-Za-z0-9]{2,5}$/;
// Имя без счётчиков копий: «Песня (13) (2).mp3» → «Песня.mp3»
export const baseName = (n) => { const s = String(n || ''), m = s.match(EXT), ext = m ? m[0] : ''; return s.slice(0, s.length - ext.length).replace(/(\s*\(\d+\))+\s*$/, '') + ext; };
const counted = (n) => /\(\d+\)\s*(\.[A-Za-z0-9]{2,5})?$/.test(String(n || ''));

export function brokenCopies(recs) {
  const list = (recs || []).filter((r) => r && r.blob && !r.stem);
  const big = new Set(list.filter((r) => r.blob.size > CUT_SIZE).map((r) => baseName(r.name)));
  return list.filter((r) => {
    const n = r.blob.size;
    if (n === 0) return true;
    return n === CUT_SIZE && (counted(r.name) || big.has(baseName(r.name)));
  });
}

// Копии-двойники с счётчиком в имени («Колокольчик — Бас (5).wav»): папка вернула наш же файл (дорожка, запись) под другим именем, и он
// стал новой записью без пометки «дорожка» (журнал 02.12.2026). Двойник — запись без песен, со счётчиком в имени, у которой есть настоящая:
// то же имя без счётчика и тот же размер (у дорожек — имя «<запись> — <часть>.wav»). Удалять — только в корзину.
export function strayCopies(recs) {
  const list = (recs || []).filter((r) => r && r.blob);
  const real = new Set(list.filter((r) => !counted(r.name)).map((r) => baseName(r.name) + '|' + r.blob.size));
  return list.filter((r) => !r.stem && counted(r.name) && !(r.songs && r.songs.length) && real.has(baseName(r.name) + '|' + r.blob.size));
}
export const junkCopies = (recs) => { const a = brokenCopies(recs), seen = new Set(a.map((r) => r.id)); return a.concat(strayCopies(recs).filter((r) => !seen.has(r.id))); };
