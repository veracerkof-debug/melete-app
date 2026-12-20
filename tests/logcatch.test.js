// «Храповик» журнала (CLAUDE.md, правило 15): «голые» пустые catch в критичных файлах (запись, звук, данные, синхронизация)
// могут только убывать. Голый — `catch {}` или `catch { /* */ }` без причины в комментарии; с пояснением («уже», «нет такого») — осознанный.
// Нашёл голый на пути, который видит человек, — пиши log(раздел, что пытались + причина, 'w'); уменьшил — поправь потолок ниже.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const BARE = /catch\s*(?:\(\w*\))?\s*\{\s*(?:\/\*\s*\*\/)?\s*\}|\.catch\(\(\w*\)\s*=>\s*(?:\{\s*(?:\/\*\s*\*\/)?\s*\}|null)\)/g;
const count = (f) => (readFileSync(f, 'utf8').match(BARE) || []).length;

// файл → потолок на 02.12.2026 (после аудита)
const CEIL = {
  'src/audio/voiceengine.js': 3,
  'src/core/recorder.js': 0,
  'src/core/recspool.js': 0,
  'src/core/store.js': 0,
  'src/core/files.js': 0,
  'src/core/sync.js': 12,
  'src/audio/sequencer.js': 6,
  'src/audio/showpads.js': 0,
  'src/audio/route.js': 2,
  'src/core/localsend.js': 2,
  'src/core/ensemble.js': 2,
  'src/core/update.js': 7, // 20.12.2026: проверка обновлений (сбой файла на сайте теперь пишется в журнал)
};

describe('журнал: голые пустые catch', () => {
  for (const [f, max] of Object.entries(CEIL)) {
    it(f + ' — не больше ' + max, () => { expect(count(f)).toBeLessThanOrEqual(max); });
  }
});
