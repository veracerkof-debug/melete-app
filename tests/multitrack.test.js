import { describe, it, expect } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { classify, stripPrefix, parseMeta, setName, looksLikeSet, readZip, sniffAudio, findDuplicate, importSet, wav16, tracksOf } from '../src/core/multitrack.js';

// Крошечный WAV 16 бит моно
const tinyWav = (n = 200, val = 0.3) => { const L = new Float32Array(n).fill(val); return wav16(L, L, 44100); };
const memFiles = () => {
  const list = [];
  return { list: (k) => list.filter((r) => !k || r.kind === k), add: async (r) => { list.push(r); return true; }, remove: async (id) => { const i = list.findIndex((r) => r.id === id); if (i >= 0) list.splice(i, 1); }, all: list };
};
const decode = async (blob) => {
  const u = new Uint8Array(await blob.arrayBuffer());
  if (u.length < 8 || u[0] !== 0x52) throw new Error('не wav');
  const n = (u.length - 44) / 4, a = new Float32Array(n).fill(0.25);
  return { ch: [a, a], sr: 44100, dur: n / 44100 };
};
const peaks = (ch, len) => Array(8).fill(len ? 0.5 : 0);

describe('classify', () => {
  const c = (n) => classify(n).cls;
  it('имена из примера', () => {
    expect(c('AG')).toBe('guitar'); expect(c('Bass')).toBe('bass'); expect(c('BGVS')).toBe('vocals'); expect(c('Choir')).toBe('choir');
    expect(c('Click Track')).toBe('click'); expect(c('Drums')).toBe('drums'); expect(c('EG 1')).toBe('guitar'); expect(c('EG Group')).toBe('guitar');
    expect(c('Guide')).toBe('guide'); expect(c('Keys 2')).toBe('keys'); expect(c('Piano')).toBe('keys'); expect(c('Strings')).toBe('strings');
    expect(c('Lead Vocal')).toBe('vocals'); expect(c('Something odd')).toBe('other');
  });
  it('русские названия', () => {
    expect(c('Ударные')).toBe('drums'); expect(c('Бас-гитара')).toBe('bass'); expect(c('Клавиши 2')).toBe('keys');
    expect(c('Бэк-вокал')).toBe('vocals'); expect(c('Клик')).toBe('click'); expect(c('Хор')).toBe('choir'); expect(c('Гитара акустика')).toBe('guitar');
  });
  it('порядок: клик, гид, ударные, бас, клавиши, гитары, струнные, вокал, хор, остальное', () => {
    const names = ['Choir', 'Strings', 'EG 2', 'Keys 1', 'Bass', 'Drums', 'Guide', 'Click Track', 'Odd', 'Vocal'];
    const sorted = names.slice().sort((a, b) => classify(a).order - classify(b).order);
    expect(sorted).toEqual(['Click Track', 'Guide', 'Drums', 'Bass', 'Keys 1', 'EG 2', 'Strings', 'Vocal', 'Choir', 'Odd']);
    expect(classify('Keys 1').order).toBeLessThan(classify('Keys 3').order);
  });
  it('панорама умеренная', () => {
    expect(classify('EG 1').pan).toBeLessThan(0); expect(classify('EG 2').pan).toBeGreaterThan(0);
    expect(classify('Piano L').pan).toBeLessThan(0); expect(classify('Piano R').pan).toBeGreaterThan(0); expect(classify('Bass').pan).toBeUndefined();
  });
});

describe('имена', () => {
  it('имя, тональность и темп из имени архива', () => {
    const m = parseMeta('All Hail King Jesus-Bethel-E major-74.00bpm.zip');
    expect(m).toMatchObject({ name: 'All Hail King Jesus - Bethel', key: 'E', pc: 4, minor: false, tempo: 74 });
    expect(parseMeta('Song-F# minor-120bpm')).toMatchObject({ key: 'F#m', minor: true, pc: 6, tempo: 120 });
    expect(parseMeta('Просто песня').tempo).toBeNull();
  });
  it('общий префикс снимается по границе слова', () => {
    expect(stripPrefix(['Song - Drums', 'Song - Bass', 'Song - Keys 1'])).toEqual(['Drums', 'Bass', 'Keys 1']);
    expect(stripPrefix(['Drums', 'Bass'])).toEqual(['Drums', 'Bass']);
    expect(stripPrefix(['Drums', 'Drums 2'])).toEqual(['Drums', 'Drums 2']);
  });
  it('имя набора из файлов — по общей части', () => {
    expect(setName(null, ['Way Maker - Drums.mp3', 'Way Maker - Bass.mp3']).name).toBe('Way Maker');
  });
});

describe('набор ли это', () => {
  it('3+ файла одной длительности', () => {
    const r = looksLikeSet([{ dur: 300 }, { dur: 300.4 }, { dur: 299.6 }, { dur: 45 }]);
    expect(r.ok).toBe(true); expect(r.idx).toEqual([0, 1, 2]);
  });
  it('два файла или разная длительность — нет', () => {
    expect(looksLikeSet([{ dur: 300 }, { dur: 300 }]).ok).toBe(false);
    expect(looksLikeSet([{ dur: 100 }, { dur: 200 }, { dur: 300 }]).ok).toBe(false);
    expect(looksLikeSet([{ dur: null }, {}, null]).ok).toBe(false);
  });
});

describe('zip', () => {
  const mk = () => new Blob([zipSync({
    'Song/Drums.wav': [tinyWav(), { level: 0 }], 'Song/Bass.wav': tinyWav(), 'Song/Click Track.wav': tinyWav(),
    '__MACOSX/Song/._Drums.wav': tinyWav(), 'Song/.DS_Store': strToU8('x'), 'Song/readme.txt': strToU8('hi'), 'Song/fake.mp3': strToU8('это не аудио совсем'),
  })]);
  it('отсеивает мусор, берёт аудио по расширению и сигнатуре', async () => {
    const r = await readZip(mk(), { chunk: 64 });
    expect(r.entries.map((e) => e.name).sort()).toEqual(['Song/Bass.wav', 'Song/Click Track.wav', 'Song/Drums.wav']);
    expect(r.skipped.length).toBe(4);
    expect(r.entries[0].size).toBe(44 + 800);
    expect(new Uint8Array(await r.entries[0].blob.arrayBuffer())[0]).toBe(0x52);
  });
  it('sniffAudio', () => {
    expect(sniffAudio(tinyWav())).toBe(true); expect(sniffAudio(strToU8('ID3\u0004rest'))).toBe(true); expect(sniffAudio(strToU8('hello world'))).toBe(false);
  });
});

describe('импорт набора', () => {
  const entries = () => ['Drums.wav', 'Bass.wav', 'Click Track.wav', 'Keys 1.wav'].map((n) => ({ name: n, blob: new Blob([tinyWav()], { type: 'audio/wav' }), size: 844 }));
  const deps = (files, extra = {}) => ({ files, decode, peaks, ...extra });

  it('создаёт главную запись и дорожки по контракту', async () => {
    const files = memFiles(), prog = [];
    const r = await importSet({ entries: entries(), src: 'zip', archive: 'Song-E major-74.00bpm.zip' }, deps(files, { onProgress: (p) => prog.push(p.i) }));
    expect(r.status).toBe('ok');
    const main = files.all.find((x) => x.mt);
    expect(main).toMatchObject({ name: 'Song', kind: 'audio', noAuto: true, mt: { n: 4, src: 'zip', tempo: 74, key: 'E' } });
    expect(main.blob.type).toBe('audio/wav'); expect(main.dur).toBeGreaterThan(0); expect(main.peaks.length).toBe(8);
    const tr = tracksOf(files, main.id);
    expect(tr.map((x) => x.name)).toEqual(['Click Track', 'Drums', 'Bass', 'Keys 1']);
    expect(tr[0].stem).toMatchObject({ src: main.id, mode: 'mt', mt: true, cls: 'click', order: 0 });
    expect(new Set(tr.map((x) => x.stem.part)).size).toBe(4);
    expect(tr[1].blob.size).toBe(844); // исходник как есть
    expect(prog.at(-1)).toBe(4);
    // клик в сведение не входит: 3 дорожки по 0.25 → 0.75, без нормализации
    const w = new Uint8Array(await main.blob.arrayBuffer());
    expect(new DataView(w.buffer).getInt16(44, true)).toBeCloseTo(0.75 * 0x7fff, -2);
  });
  it('сбой одной дорожки не теряет остальные', async () => {
    const files = memFiles(), e = entries(); e[1].blob = new Blob(['not a wav at all']);
    const r = await importSet({ entries: e, src: 'files' }, deps(files));
    expect(r.status).toBe('ok'); expect(r.failed).toEqual(['Bass']);
    expect(files.all.filter((x) => x.stem).length).toBe(4);
  });
  it('отмена убирает уже созданное', async () => {
    const files = memFiles(), signal = { aborted: false };
    const r = await importSet({ entries: entries() }, deps(files, { signal, onProgress: (p) => { if (p.i === 2) signal.aborted = true; } }));
    expect(r.status).toBe('cancel'); expect(files.all.length).toBe(0);
  });
  it('дубль: тот же набор не плодится — пропуск или замена', async () => {
    const files = memFiles();
    await importSet({ entries: entries(), archive: 'Song.zip', src: 'zip' }, deps(files));
    expect(findDuplicate(files, entries())).toBeTruthy();
    expect(findDuplicate(files, entries().slice(1))).toBeNull();
    const skip = await importSet({ entries: entries(), archive: 'Song.zip' }, deps(files, { onDuplicate: async () => 'skip' }));
    expect(skip.status).toBe('skip'); expect(files.all.length).toBe(5);
    const rep = await importSet({ entries: entries(), archive: 'Song.zip' }, deps(files, { onDuplicate: async () => 'replace' }));
    expect(rep.status).toBe('ok'); expect(files.all.length).toBe(5); expect(files.all.filter((x) => x.mt).length).toBe(1);
  });
  it('одинаковые имена дорожек получают разные ключи', async () => {
    const files = memFiles(), e = [1, 2, 3].map((i) => ({ name: 'A' + i + '/Keys.wav', blob: new Blob([tinyWav(100 + i)]), size: 444 + i * 4 }));
    await importSet({ entries: e }, deps(files));
    const parts = files.all.filter((x) => x.stem).map((x) => x.stem.part);
    expect(new Set(parts).size).toBe(3);
  });
});
