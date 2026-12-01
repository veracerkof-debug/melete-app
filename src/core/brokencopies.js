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
