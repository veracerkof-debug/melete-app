import { describe, it, expect } from 'vitest';
import { writeTune, syncFolder, readBackup, kindOfName, dirOfRec, freeName, songText, DATA_FILE } from '../src/core/folder.js';
import { fromChordPro } from '../src/core/songimport.js';

// Папка в памяти: { 'Dir/name': { data: Uint8Array, mtime } }
function memDrive(init = {}) {
  const fs = { ...init }; let clock = 1000;
  const items = (dir) => Object.entries(fs).filter(([p]) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '') === dir).map(([p, f]) => ({ name: p.slice(p.lastIndexOf('/') + 1), size: f.data.length, mtime: f.mtime, dir: false }));
  return {
    fs, tick: (ms = 5000) => { clock += ms; },
    list: async (dir) => items(dir),
    mkdirs: async () => {},
    read: async (path, off, len) => ({ data: fs[path].data.slice(off, off + len), size: fs[path].data.length }),
    write: async (path, u8, append) => { const old = append && fs[path] ? fs[path].data : new Uint8Array(0); const d = new Uint8Array(old.length + u8.length); d.set(old); d.set(u8, old.length); fs[path] = { data: d, mtime: ++clock }; },
    remove: async (path) => { delete fs[path]; },
    put: (path, text) => { fs[path] = { data: typeof text === 'string' ? new TextEncoder().encode(text) : text, mtime: (clock += 10) }; },
    text: (path) => new TextDecoder().decode(fs[path].data),
  };
}
function memApp() {
  const files = [], songs = [];
  return {
    files, songs,
    api: {
      files: () => files,
      addFile: async (r) => { const id = 'f' + files.length; files.push({ ...r, id }); return id; },
      songs: () => songs,
      addSong: (p) => { const id = 's' + songs.length; songs.push({ id, title: p.title, artist: p.artist, key: p.key, notes: p.notes }); return id; },
      setNotes: (id, notes) => { songs.find((s) => s.id === id).notes = notes; },
      parseText: (name, u8) => fromChordPro(new TextDecoder().decode(u8), name),
      backup: () => JSON.stringify({ version: 1, songs, sessions: [] }),
    },
  };
}

describe('папка Melete', () => {
  it('раскладка по типам', () => {
    expect(kindOfName('a.pdf')).toBe('pdf'); expect(kindOfName('a.gp5')).toBe('tabs'); expect(kindOfName('a.MP3')).toBe('media'); expect(kindOfName('a.cho')).toBe('lyrics'); expect(kindOfName('a.exe')).toBe(null);
    expect(dirOfRec({ kind: 'tab', fmt: 'pdf' })).toBe('PDF'); expect(dirOfRec({ kind: 'tab', name: 'x.gp' })).toBe('Tabs'); expect(dirOfRec({ name: 'x.wav' })).toBe('Media'); expect(dirOfRec({ kind: 'bible' })).toBe(null);
    expect(freeName('a.pdf', new Set(['a.pdf', 'a (2).pdf']))).toBe('a (3).pdf');
  });

  it('выгрузка: копия данных, файлы по папкам, тексты песен', async () => {
    const drv = memDrive(), app = memApp(), mem = {};
    app.files.push({ id: 'r1', name: 'take.wav', size: 4, blob: new Blob(['RIFF']), kind: 'audio' }, { id: 'r2', name: 'book.pdf', size: 3, blob: new Blob(['PDF']), kind: 'tab', fmt: 'pdf' });
    app.songs.push({ id: 'a', title: 'Song', artist: 'Band', key: 'Am', notes: '[Am]la la' }, { id: 'b', title: 'Empty', notes: '' });
    const r = await syncFolder(drv, mem, app.api);
    expect(Object.keys(drv.fs).sort()).toEqual([DATA_FILE, 'Lyrics/Song — Band.cho', 'Media/take.wav', 'PDF/book.pdf'].sort());
    expect(drv.text('Lyrics/Song — Band.cho')).toContain('{key: Am}');
    expect(JSON.parse(drv.text(DATA_FILE)).songs.length).toBe(2);
    expect(r.wrote).toBe(3);
    // второй раз — ничего не переписывается
    expect((await syncFolder(drv, mem, app.api)).wrote).toBe(0);
  });

  it('сбой записи текста одной песни не валит синхронизацию и не повторяется 30 минут (Test.cho каждые 10 с)', async () => {
    writeTune.pauses = [0, 0];
    const drv = memDrive(), app = memApp(), mem = {}, t0 = 1_000_000;
    app.songs.push({ id: 'a', title: 'Test', notes: '[Am]la' }, { id: 'b', title: 'Other', notes: '[C]la' });
    const w = drv.write; let bad = 0;
    drv.write = async (path, ...r) => { if (path === 'Lyrics/Test.cho') { bad++; throw new Error("create 'Test.cho': Failed to create unique file"); } return w(path, ...r); };
    let r = await syncFolder(drv, mem, app.api, t0);
    expect(r.failed.length).toBe(1); expect(drv.fs['Lyrics/Other.cho']).toBeTruthy(); expect(bad).toBe(3); // три попытки подряд
    await syncFolder(drv, mem, app.api, t0 + 10_000); expect(bad).toBe(3); // 10 секунд спустя — не пробуем
    await syncFolder(drv, mem, app.api, t0 + 31 * 60e3); expect(bad).toBe(6); // через 30 минут — снова
  });

  it('файлы, положенные в папку и в корень, подхватываются и раскладываются', async () => {
    const drv = memDrive(), app = memApp(), mem = {};
    await syncFolder(drv, mem, app.api);
    drv.put('Tabs/solo.gp5', 'GP'); drv.put('lesson.pdf', '%PDF'); drv.put('new.cho', '{title: Новая}\n[C]текст');
    const r = await syncFolder(drv, mem, app.api);
    expect(app.files.map((f) => f.name).sort()).toEqual(['lesson.pdf', 'solo.gp5']);
    expect(app.files.find((f) => f.name === 'lesson.pdf').fmt).toBe('pdf');
    expect(drv.fs['lesson.pdf']).toBeUndefined();
    expect(drv.fs['PDF/lesson.pdf']).toBeTruthy();
    expect(app.songs[0].title).toBe('Новая');
    expect(drv.fs['Lyrics/new.cho']).toBeTruthy();
    expect(r.sorted).toBe(2);
    // и не дублируются на следующем круге
    await syncFolder(drv, mem, app.api);
    expect(app.files.length).toBe(2); expect(app.songs.length).toBe(1);
  });

  it('правка текста: в файле → в песню, в приложении → в файл', async () => {
    const drv = memDrive(), app = memApp(), mem = {};
    app.songs.push({ id: 'a', title: 'S', notes: 'old' });
    await syncFolder(drv, mem, app.api);
    drv.tick(); drv.put('Lyrics/S.cho', '{title: S}\n\nnew from file');
    await syncFolder(drv, mem, app.api);
    expect(app.songs[0].notes).toBe('new from file');
    app.songs[0].notes = 'edited in app';
    await syncFolder(drv, mem, app.api);
    expect(drv.text('Lyrics/S.cho')).toContain('edited in app');
  });

  it('копия данных читается для восстановления', async () => {
    const drv = memDrive(), app = memApp();
    app.songs.push({ id: 'a', title: 'S', notes: 'x' });
    await syncFolder(drv, {}, app.api);
    expect((await readBackup(drv)).songs[0].title).toBe('S');
    expect(songText({ title: 'T', notes: 'n' })).toBe('{title: T}\n\nn\n');
  });
});

import { fileNameOf } from '../src/core/folder.js';
describe('имена файлов в папке', () => {
  it('расширение возвращается', () => {
    expect(fileNameOf({ name: 'Solo', kind: 'tab', ext: 'gp5' })).toBe('Solo.gp5');
    expect(fileNameOf({ name: 'Book', kind: 'tab', fmt: 'pdf' })).toBe('Book.pdf');
    expect(fileNameOf({ name: 'Score', kind: 'tab', type: 'application/vnd.recordare.musicxml+xml' })).toBe('Score.musicxml');
    expect(fileNameOf({ name: 'take.wav' })).toBe('take.wav');
    expect(fileNameOf({ name: 'Запись', type: 'audio/mpeg' })).toBe('Запись.mp3');
  });
});

describe('копии с подписью', async () => {
  const { writeBackup, listBackups, pruneBackups, readBackupFile, backupName, BACKUP_DIR } = await import('../src/core/folder.js');
  it('имя: дата, время и кто сохранил', () => {
    const at = new Date(2026, 9, 15, 9, 5).getTime();
    expect(backupName('Алекс', at)).toBe('Melete 2026-10-15 09-05 — Алекс.json');
    expect(backupName('', at)).toBe('Melete 2026-10-15 09-05.json');
    expect(backupName('a/b:c', at)).toBe('Melete 2026-10-15 09-05 — a_b_c.json');
  });
  it('сохранить, найти, прочитать; старые сверх лимита удаляются', async () => {
    const d = memDrive();
    const at = new Date(2026, 9, 15, 9, 5).getTime();
    const n1 = await writeBackup(d, '{"version":1,"sessions":[],"backupInfo":{"by":"Алекс"}}', 'Алекс', at);
    const n2 = await writeBackup(d, '{"version":1,"sessions":[]}', 'Алекс', at);
    expect(n2).not.toBe(n1); // то же время — не перезаписывает
    expect((await readBackupFile(d, n1)).backupInfo.by).toBe('Алекс');
    for (let i = 1; i <= 5; i++) await writeBackup(d, '{}', 'X', at + i * 86400000);
    expect((await listBackups(d))[0].name.startsWith('Melete 2026-10-20')).toBe(true);
    expect(await pruneBackups(d, 3)).toBe(4);
    expect(Object.keys(d.fs).filter((p) => p.startsWith(BACKUP_DIR))).toHaveLength(3);
  });
  it('синхронизация: автокопия раз в неделю', async () => {
    const d = memDrive(), a = memApp();
    a.api.by = () => 'Алекс';
    const day = new Date(2026, 9, 15, 10).getTime();
    await syncFolder(d, {}, a.api, day);
    await syncFolder(d, {}, a.api, day + 3600000);
    expect((await listBackups(d))).toHaveLength(1);
    await syncFolder(d, {}, a.api, day + 86400000);
    expect((await listBackups(d))).toHaveLength(1);
    await syncFolder(d, {}, a.api, day + 7 * 86400000);
    expect((await listBackups(d))).toHaveLength(2);
  });
});

// Демо-набор (решение автора 27.10.2026): в папку не пишется, из папки не берётся, найденные копии — удаляются;
// две Melete (DEV и обычная) на одной папке раньше множили демо-песни сотнями
describe('папка Melete: демо', async () => {
  const { DEMO_SONGS, isDemoFile, isDemoName, isDemoSong, isDemoText, stripDemo } = await import('../src/core/demo.js');
  const { CORE_DICTS } = await import('../src/i18n/index.js');
  const G = DEMO_SONGS.find((s) => s.title === 'Greensleeves');
  const withDemo = (app) => Object.assign(app.api, {
    skipFile: (r) => isDemoFile(r, CORE_DICTS), skipName: (n) => isDemoName(n, CORE_DICTS), skipSong: isDemoSong, skipText: (p) => isDemoText(p.title, p.notes),
  });
  it('демо не выгружается; копии демо в папке удаляются и не становятся песнями', async () => {
    const drv = memDrive(), app = memApp(), mem = {};
    withDemo(app);
    app.songs.push({ id: 'demo-1', title: G.title, notes: G.notes }, { id: 'own', title: 'Своя', notes: '[C]ля' });
    app.files.push({ id: 'demo-2', name: 'Greensleeves — табулатура.musicxml', size: 1, blob: new Blob(['x']), kind: 'tab' });
    // копии, оставленные другой Melete
    drv.put('Lyrics/Greensleeves — Traditional (2).cho', songText({ title: G.title, artist: 'Traditional', notes: G.notes }));
    drv.put('Tabs/Greensleeves — табулатура (3).musicxml', 'x');
    const r = await syncFolder(drv, mem, app.api);
    const names = Object.keys(drv.fs);
    expect(names.some((n) => /Greensleeves/.test(n))).toBe(false);
    expect(names).toContain('Lyrics/Своя.cho');
    expect(app.songs.length).toBe(2); // копия не стала песней
    expect(r.cleaned).toBe(2);
  });
  it('копия данных без демо', () => {
    const p = stripDemo({ songs: [{ id: 'demo-1', title: G.title, notes: G.notes }, { id: 'x', title: G.title, notes: G.notes }, { id: 'p', title: G.title, notes: G.notes }, { id: 'own', title: 'Своя', notes: 'ля' }],
      sessions: [{ songId: 'p' }], events: [{ id: 'demo-e' }, { id: 'e' }], settings: { demo: true } });
    expect(p.songs.map((s) => s.id + (s.deleted ? '-' : ''))).toEqual(['p-', 'own']); // сыгранная — удалённой, ради статистики
    expect(p.events.map((e) => e.id)).toEqual(['e']);
    expect(p.settings.demo).toBe(false);
  });
});

describe('копии в папке: раз в неделю, архив по месяцам', async () => {
  const { weekDue, backupKeep } = await import('../src/core/folder.js');
  const n = (d) => 'Melete ' + d + ' 10-00 — Я.json';
  it('недельная копия — через 7 дней', () => {
    expect(weekDue([], Date.parse('2026-11-06T10:00:00'))).toBe(true);
    expect(weekDue([n('2026-11-01')], Date.parse('2026-11-06T10:00:00'))).toBe(false);
    expect(weekDue([n('2026-10-30')], Date.parse('2026-11-06T10:00:00'))).toBe(true);
  });
  it('остаются свежая и по одной на 6 последних месяцев', () => {
    const all = ['2026-11-05', '2026-10-29', '2026-10-01', '2026-09-03', '2026-08-06', '2026-07-02', '2026-06-04', '2026-05-07', '2026-04-02'].map(n);
    const k = backupKeep(all);
    expect([...k].sort()).toEqual(['2026-06-04', '2026-07-02', '2026-08-06', '2026-09-03', '2026-10-01', '2026-11-05'].map(n).sort());
    expect(k.size).toBeLessThanOrEqual(7);
  });

  it('зеркало: удалено в медиатеке — уходит из папки, удалено в папке — из медиатеки; пропало сразу много — придержано', async () => {
    const drv = memDrive(), app = memApp(), mem = {};
    const removed = [];
    app.api.removeFile = async (id) => { removed.push(id); const i = app.files.findIndex((x) => x.id === id); if (i >= 0) app.files.splice(i, 1); };
    for (let i = 1; i <= 8; i++) app.files.push({ id: 'r' + i, name: 't' + i + '.wav', size: 4, blob: new Blob(['RIFF']), kind: 'audio' });
    await syncFolder(drv, mem, app.api);
    expect(Object.keys(drv.fs).filter((p) => p.startsWith('Media/')).length).toBe(8);
    // удалили в медиатеке
    app.files.splice(app.files.findIndex((x) => x.id === 'r1'), 1);
    let r = await syncFolder(drv, mem, app.api);
    expect(r.removedDir).toBe(1);
    expect(drv.fs['Media/t1.wav']).toBeUndefined();
    // удалили в папке
    delete drv.fs['Media/t2.wav'];
    r = await syncFolder(drv, mem, app.api);
    expect(r.removedApp).toBe(1);
    expect(removed).toEqual(['r2']);
    expect(app.files.map((x) => x.id)).not.toContain('r2');
    // папка вдруг пустая (сменили, потеряли доступ) — ничего не удаляется, файлы выгружаются заново
    Object.keys(drv.fs).filter((p) => p.startsWith('Media/')).forEach((p) => delete drv.fs[p]);
    r = await syncFolder(drv, mem, app.api);
    expect(r.held).toContain('folder:6');
    expect(r.removedApp).toBe(0);
    expect(app.files.length).toBe(6);
    expect(Object.keys(drv.fs).filter((p) => p.startsWith('Media/')).length).toBe(6);
  });
  it('зеркало: подпапка с записями вдруг пуста, а в другой файлы есть — записи не удаляются (аудит 13.11.2026)', async () => {
    const drv = memDrive(), app = memApp(), mem = {};
    const removed = [];
    app.api.removeFile = async (id) => { removed.push(id); };
    app.files.push({ id: 'r1', name: 'a.wav', size: 4, blob: new Blob(['RIFF']), kind: 'audio' });
    app.files.push({ id: 'r2', name: 'b.wav', size: 4, blob: new Blob(['RIFF']), kind: 'audio' });
    app.files.push({ id: 't1', name: 'c.gp', size: 4, blob: new Blob(['GPRO']), kind: 'tab' });
    await syncFolder(drv, mem, app.api);
    Object.keys(drv.fs).filter((p) => p.startsWith('Media/')).forEach((p) => delete drv.fs[p]);
    const r = await syncFolder(drv, mem, app.api);
    expect(removed).toEqual([]);
    expect(r.held).toContain('folder-dir:2');
    expect(app.files.length).toBe(3);
  });
  it('зеркало при одном файле: папка недоступна или база пуста — ничего не удаляется', async () => {
    const drv = memDrive(), app = memApp(), mem = {};
    const removed = [];
    app.api.removeFile = async (id) => { removed.push(id); };
    app.files.push({ id: 'r1', name: 'one.wav', size: 4, blob: new Blob(['RIFF']), kind: 'audio' });
    await syncFolder(drv, mem, app.api);
    // папка вернула пустой список
    const list = drv.list;
    drv.list = async () => [];
    let r = await syncFolder(drv, mem, app.api);
    expect(r.held).toContain('folder:1');
    expect(removed).toEqual([]);
    drv.list = list;
    // записи приложения не прочитались
    const files = app.files.splice(0);
    r = await syncFolder(drv, mem, app.api);
    expect(r.held).toContain('app:1');
    expect(drv.fs['Media/one.wav']).toBeDefined();
    app.files.push(...files);
    // а из двух файлов удалили один — удаляется как обычно
    app.files.push({ id: 'r2', name: 'two.wav', size: 4, blob: new Blob(['RIFF']), kind: 'audio' });
    await syncFolder(drv, mem, app.api);
    delete drv.fs['Media/two.wav'];
    r = await syncFolder(drv, mem, app.api);
    expect(r.removedApp).toBe(1);
    expect(removed).toEqual(['r2']);
  });
});

describe('видео и звук не плодят копий «Имя (N)»', () => {
  it('устаревший size у записи — повторная выгрузка не создаёт двойника', async () => {
    const drv = memDrive(), app = memApp();
    const big = new Uint8Array(5000).fill(7);
    app.files.push({ id: 'v1', name: 'Урок.mp4', size: 1234, blob: new Blob([big]), kind: 'audio', type: 'video/mp4', video: true });
    await syncFolder(drv, {}, app.api);
    // память о папке потеряна (оборванная синхронизация) — файл должен узнаваться по имени и настоящему размеру
    await syncFolder(drv, {}, app.api);
    await syncFolder(drv, {}, app.api);
    expect(Object.keys(drv.fs).filter((p) => p.startsWith('Media/'))).toEqual(['Media/Урок.mp4']);
  });
  it('память пишется после каждого файла (оборвали посреди синхронизации)', async () => {
    const drv = memDrive(), app = memApp(), saved = [];
    app.api.persist = (m) => saved.push(Object.keys(m.files).length);
    app.files.push({ id: 'a', name: 'a.mp4', size: 3, blob: new Blob(['abc']), kind: 'audio' }, { id: 'b', name: 'b.mp4', size: 3, blob: new Blob(['abc']), kind: 'audio' });
    await syncFolder(drv, {}, app.api);
    expect(saved).toEqual([1, 2]);
  });
  it('лишний слепок «Имя (2).mp4» того же размера рядом с нашим файлом убирается из папки', async () => {
    const drv = memDrive(), app = memApp(), mem = {};
    app.files.push({ id: 'v1', name: 'Урок.mp4', size: 4, blob: new Blob(['VIDE']), kind: 'audio' });
    await syncFolder(drv, mem, app.api);
    drv.put('Media/Урок (2).mp4', 'VIDE'); drv.put('Media/Урок (3).mp4', 'VIDEO-other');
    const r = await syncFolder(drv, mem, app.api);
    expect(drv.fs['Media/Урок (2).mp4']).toBeUndefined();
    expect(drv.fs['Media/Урок (3).mp4']).toBeDefined(); // другой размер — не трогаем
    expect(r.twins).toBe(1);
    expect(app.files.length).toBe(1);
  });
});

describe('сбой записи медиафайла', () => {
  it('не валит синхронизацию, ждёт с нарастающей паузой, смена размера сбрасывает', async () => {
    writeTune.pauses = [0, 0];
    const drv = memDrive(), app = memApp(), mem = {}, t0 = 5_000_000;
    app.files.push({ id: 'f1', name: 'Big.wav', kind: 'audio', type: 'audio/wav', blob: new Blob([new Uint8Array(2000)]), size: 2000 });
    app.songs.push({ id: 's', title: 'Song', notes: '[C]la' });
    const w = drv.write; let bad = 0, broken = true;
    drv.write = async (path, ...r) => { if (path.startsWith('Media/') && broken) { bad++; throw new Error('cut'); } return w(path, ...r); };
    let r = await syncFolder(drv, mem, app.api, t0);
    expect(r.failedFiles.length).toBe(1); expect(r.failedFiles[0].first).toBe(true); expect(bad).toBe(3);
    expect(drv.fs['Lyrics/Song.cho']).toBeTruthy(); // остальное идёт
    r = await syncFolder(drv, mem, app.api, t0 + 60_000); expect(bad).toBe(3); expect(r.waiting).toBe(1); // пауза
    r = await syncFolder(drv, mem, app.api, t0 + 31 * 60e3); expect(bad).toBe(6); expect(r.failedFiles[0].n).toBe(2); expect(r.failedFiles[0].first).toBe(false); // плашка — один раз
    broken = false;
    r = await syncFolder(drv, mem, app.api, t0 + 4 * 3600e3); expect(r.failedFiles).toBeUndefined(); expect(drv.fs['Media/Big.wav'].data.length).toBe(2000); expect(mem.mfail['f1']).toBeUndefined();
  });

  it('копии-двойники и обрезки 768 КБ из папки в медиатеку не попадают, обрезки убираются из папки (03.12.2026)', async () => {
    const CUT = 768 * 1024, big = new Uint8Array(CUT * 3);
    const drv = memDrive({ 'Media/Song.mp3': { data: big, mtime: 1 }, 'Media/Song (3).mp3': { data: new Uint8Array(CUT), mtime: 2 }, 'Media/Song (7) (2).mp3': { data: new Uint8Array(5000), mtime: 3 }, 'Media/Other.mp3': { data: new Uint8Array(CUT), mtime: 4 }, 'Media/New.mp3': { data: new Uint8Array(900), mtime: 5 } });
    const app = memApp(), mem = {};
    app.files.push({ id: 'r1', name: 'Song.mp3', size: big.length, blob: new Blob([big]), kind: 'audio' });
    mem.files = { r1: 'Media/Song.mp3' };
    const r = await syncFolder(drv, mem, app.api);
    expect(app.files.map((f) => f.name).sort()).toEqual(['New.mp3', 'Other.mp3', 'Song.mp3']); // двойники не взяты; чужие файлы — как обычно
    expect(drv.fs['Media/Song (3).mp3']).toBeUndefined(); // обрезок убран из папки
    expect(drv.fs['Media/Song (7) (2).mp3']).toBeDefined(); // двойник другого размера не трогаем, но и не берём
    expect(r.stubs).toBe(1); expect(r.dups).toBe(1);
    // второй раз — ничего нового
    await syncFolder(drv, mem, app.api);
    expect(app.files.length).toBe(3);
  });

  it('дорожки (stem) в папку не пишутся, ушедшие раньше — убираются из неё (03.12.2026)', async () => {
    const drv = memDrive({ 'Media/Song — Вокал.wav': { data: new Uint8Array(2000), mtime: 1 } });
    const app = memApp(), mem = { files: { st1: 'Media/Song — Вокал.wav' } };
    app.files.push({ id: 'st1', name: 'Song — Вокал.wav', size: 2000, blob: new Blob([new Uint8Array(2000)]), kind: 'audio', stem: { src: 'r1', part: 'vocals' } }, { id: 'r1', name: 'Song.mp3', size: 5, blob: new Blob(['abcde']), kind: 'audio' });
    const r = await syncFolder(drv, mem, app.api);
    expect(drv.fs['Media/Song — Вокал.wav']).toBeUndefined();
    expect(drv.fs['Media/Song.mp3']).toBeDefined();
    expect(r.stemsOut).toBe(1);
    expect(app.files.length).toBe(2); // записи остались в приложении
    await syncFolder(drv, mem, app.api);
    expect(app.files.length).toBe(2);
  });
  it('база не приняла файл из папки — он не помечается прочитанным и читается снова (20.12.2026)', async () => {
    const drv = memDrive({ 'Media/New.mp3': { data: new Uint8Array(900), mtime: 5 } });
    const app = memApp(), mem = {}, add = app.api.addFile;
    app.api.addFile = async () => null; // нет места
    const r1 = await syncFolder(drv, mem, app.api);
    expect(r1.read).toBe(0); expect(r1.failed).toBe(1);
    expect(drv.fs['Media/New.mp3']).toBeDefined(); // файл в папке на месте
    app.api.addFile = add; // место появилось
    const r2 = await syncFolder(drv, mem, app.api);
    expect(r2.read).toBe(1);
    expect(app.files.map((f) => f.name)).toEqual(['New.mp3']);
  });
});
