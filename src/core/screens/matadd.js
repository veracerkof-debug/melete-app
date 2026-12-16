// «Добавить материал» к песне (30.11.2026): выбор файла — и он сразу становится частью этой песни (ноты, табы, MIDI, PDF, записи).
// Файлы берёт тот модуль, который их знает (core/drop.js); песня передаётся ему, а не «песня текущего занятия».
import { dropFiles } from '../drop.js';

export function pickMaterial(app, songId) {
  if (!songId) return;
  const inp = document.createElement('input');
  inp.type = 'file'; inp.multiple = true;
  inp.accept = 'audio/*,video/*,application/pdf,.pdf,.gp,.gp3,.gp4,.gp5,.gpx,.musicxml,.xml,.mxl,.mid,.midi,.txt,.als,.rpp,.flp';
  inp.style.display = 'none';
  document.body.appendChild(inp);
  inp.addEventListener('change', () => { const fs = [...inp.files]; inp.remove(); if (fs.length) dropFiles(app, fs, songId); }, { once: true });
  inp.addEventListener('cancel', () => inp.remove(), { once: true });
  inp.click();
}
