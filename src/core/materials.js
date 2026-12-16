// Материалы песни — всё, что к ней добавлено, одним списком (макет 29.11.2026): текст и аккорды, ноты и табы, MIDI и DAW,
// проекты студии (аудио и видео — отдельно, `songMedia`: слово автора 01.12.2026). Чистая функция без DOM: экран песни и шторка «Материалы» в занятии рисуют её результат,
// строка открывает материал в его прежнем инструменте (`openPatch` — что записать в настройки инструмента перед открытием).
import { fileSongs } from './files.js';

const KINDS = ['tab', 'midi', 'daw'];
const ext = (r) => String(r.ext || (String(r.name || '').split('.').pop() || '')).toUpperCase().slice(0, 5);

// → [{ kind: 'text'|'tab'|'midi'|'proj', id, name, sub, tool, patch }]
export function songMaterials(app, song) {
  if (!song) return [];
  const out = [];
  const text = String(song.notes || '').trim();
  if (text) {
    const parts = text.split(/\n\s*\n/).filter((x) => x.trim()).length;
    out.push({ kind: 'text', id: 'text', name: null, parts, first: text.split('\n')[0].trim(), tool: 'notes', patch: { sec: 'text' } });
  }
  const files = app && app.files && app.files.list ? KINDS.flatMap((k) => { try { return app.files.list(k) || []; } catch { return []; } }) : [];
  const mine = files.filter((r) => r && fileSongs(r).includes(song.id));
  const seen = new Set();
  for (const r of mine) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    if (r.stem || r.show || r.dict) continue; // дорожки разделения и записи шоу — не материал песни
    const isMidi = r.type === 'audio/midi' || r.kind === 'midi' || r.kind === 'daw' || /^(mid|midi|als|rpp|flp)$/i.test(ext(r));
    const kind = isMidi ? 'midi' : 'tab';
    out.push({ kind, id: r.id, name: r.name || '', sub: ext(r) || '', tool: 'notes', patch: { sec: kind === 'midi' ? 'midi' : 'tabs', lastTab: r.id } });
  }
  const projs = (app && app.store && app.store.state && app.store.state.projects) || [];
  for (const p of projs) if (p && p.songId === song.id) out.push({ kind: 'proj', id: p.id, name: p.name || '', sub: '', tool: 'studio', patch: {} });
  return out;
}

// Аудио и видео песни — отдельно от материалов: записи медиатеки, привязанные к песне
export function songMedia(app, song) {
  if (!song || !app || !app.files || !app.files.list) return [];
  try { return app.files.list('audio').filter((r) => r && r.blob && !r.stem && !r.show && !r.dict && fileSongs(r).includes(song.id)); } catch { return []; }
}
