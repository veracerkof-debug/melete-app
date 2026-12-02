// Обновление из GitHub (src/core/update.js): метка сборки и файл в релизе, новее или нет, когда проверять;
// «Что нового» (whatsnew.js): что показать после обновления
import { describe, it, expect, vi } from 'vitest';
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false }, registerPlugin: () => ({}) }));
const { parseRelease, isNewer, due, modeOf, FILES, autoInstallBlock, updAction, INSTALL_WAIT } = await import('../src/core/update.js');
const { NEWS, unseen, lastNews } = await import('../src/core/whatsnew.js');

const asset = (name, state = 'uploaded') => ({ name, state, size: 10, browser_download_url: 'https://github.com/veracerkof-debug/melete-app/releases/download/pre/' + name });

describe('update: релиз канала', () => {
  it('метка и файл на месте → номер сборки и ссылка', () => {
    const r = parseRelease({ assets: [asset('Melete-PreRelease.apk'), asset('android-251.ver'), asset('windows-90.ver'), asset('Melete-Setup.exe')] }, 'android', 'pre');
    expect(r.build).toBe(251);
    expect(r.url).toMatch(/Melete-PreRelease\.apk$/);
    expect(parseRelease({ assets: [asset('Melete-Setup.exe'), asset('windows-90.ver')] }, 'windows', 'pre').build).toBe(90);
    // Linux: свой AppImage и своя метка — чужие метки не путаются
    const lx = parseRelease({ assets: [asset('Melete-Dev.AppImage'), asset('linux-7.ver'), asset('windows-90.ver'), asset('Melete-Dev-Setup.exe')] }, 'linux', 'dev');
    expect(lx.build).toBe(7);
    expect(lx.url).toMatch(/Melete-Dev\.AppImage$/);
  });
  it('файл ещё грузится или метки нет → обновления нет', () => {
    expect(parseRelease({ assets: [asset('Melete-PreRelease.apk', 'starter'), asset('android-251.ver')] }, 'android', 'pre')).toBe(null);
    expect(parseRelease({ assets: [asset('Melete-PreRelease.apk')] }, 'android', 'pre')).toBe(null);
    expect(parseRelease(null, 'android', 'pre')).toBe(null);
  });
  it('каналы не путаются: dev берёт свой файл', () => {
    expect(parseRelease({ assets: [asset('Melete-PreRelease.apk'), asset('android-5.ver')] }, 'android', 'dev')).toBe(null);
    expect(parseRelease({ assets: [asset(FILES.android.dev), asset('android-5.ver')] }, 'android', 'dev').build).toBe(5);
  });
  it('новее — только больший номер; собранное у себя (0) не обновляется', () => {
    expect(isNewer({ build: 251 }, 250)).toBe(true);
    expect(isNewer({ build: 250 }, 250)).toBe(false);
    expect(isNewer({ build: 251 }, 0)).toBe(false);
    expect(isNewer(null, 250)).toBe(false);
  });
  it('проверка сама — раз в полчаса, в любом режиме', () => {
    const now = Date.now();
    expect(due({}, now)).toBe(true);
    expect(due({ at: now - 10 * 60e3 }, now)).toBe(false); // раз в полчаса
    expect(due({ at: now - 31 * 60e3 }, now)).toBe(true);
    expect(modeOf({})).toBe('auto');
    expect(modeOf({ updMode: 'button' })).toBe('button');
  });
});

describe('«Что нового»', () => {
  it('первый запуск — ничего; после обновления — только новые записи, свежие сверху', () => {
    expect(unseen(null)).toEqual([]);
    expect(unseen(lastNews())).toEqual([]);
    const l = unseen(0);
    expect(l.length).toBe(NEWS.length);
    expect(l[0].n).toBe(lastNews());
  });
  it('каждая запись — на трёх языках, номера не повторяются', () => {
    const ns = NEWS.map((e) => e.n);
    expect(new Set(ns).size).toBe(ns.length);
    for (const e of NEWS) for (const l of ['ru', 'en', 'uz']) { expect(e[l].length, e.n + ' ' + l).toBe(e.ru.length); expect(e[l].every((x) => x.length > 5)).toBe(true); }
  });
});

// Сборка идёт на GitHub (07.11.2026): сколько осталось — по медиане прошлых удачных сборок
import { buildingOf } from '../src/core/update.js';
describe('сборка на GitHub', () => {
  const T = Date.parse('2026-11-07T12:00:00Z'), iso = (ms) => new Date(ms).toISOString();
  const done = (n, min) => ({ run_number: n, status: 'completed', conclusion: 'success', run_started_at: iso(T - 864e5), updated_at: iso(T - 864e5 + min * 60000) });
  it('идёт новее установленной — осталось по медиане; старше или своя — ничего', () => {
    const runs = [{ run_number: 412, status: 'in_progress', run_started_at: iso(T - 5 * 60000) }, done(411, 14), done(410, 16), done(409, 30)];
    const b = buildingOf(runs, 411, T);
    expect(b.n).toBe(412);
    expect(Math.round(b.left / 60000)).toBe(11); // медиана 16 − прошло 5
    expect(b.late).toBe(false);
    expect(buildingOf(runs, 412, T)).toBe(null);
    expect(buildingOf([done(411, 14)], 400, T)).toBe(null);
  });
  it('дольше обычного — «вот-вот»; без истории — 15 минут; в очереди — помечено', () => {
    expect(buildingOf([{ run_number: 5, status: 'in_progress', run_started_at: iso(T - 40 * 60000) }, done(4, 10)], 4, T).late).toBe(true);
    const q = buildingOf([{ run_number: 5, status: 'queued', created_at: iso(T) }], 4, T);
    expect(q.queued).toBe(true);
    expect(q.left).toBe(15 * 60000);
  });
});

import { updFlow } from '../src/core/screens/update.js';
describe('инфографика обновления: этап цепочки', () => {
  it('нет новой сборки — цепочки нет', () => { expect(updFlow({ st: 'none', info: null, building: null })).toBe(null); });
  it('идёт сборка на GitHub — этап 0, дробная часть по времени', () => {
    const now = 1e6, f = updFlow({ st: 'none', building: { n: 9, started: now - 300000, eta: now + 300000, left: 300000 } }, now);
    expect(f.key).toBe('build'); expect(f.pos).toBeCloseTo(0.5, 1); expect(f.p).toBe(50);
  });
  it('готова — 1; скачивание — 1…2 по доле; скачано — 2', () => {
    const info = { build: 9, size: 330 * 1048576 };
    expect(updFlow({ st: 'avail', info }).pos).toBe(1);
    const d = updFlow({ st: 'down', info, f: 0.25 }); expect(d.pos).toBe(1.25); expect(d.p).toBe(25); expect(d.got).toBe(83);
    expect(updFlow({ st: 'down', info, f: 0.1, wait: true }).key).toBe('wait');
    expect(updFlow({ st: 'ready', info }).pos).toBe(2);
  });
});

describe('update: установка после скачивания (слово автора 02.12.2026)', () => {
  const ok = { platform: 'android' };
  it('на экране и в тишине — ставится сама', () => {
    expect(autoInstallBlock(ok)).toBe('');
  });
  it('игра, звук, запись, фон — не ставится сама (остаётся кнопка)', () => {
    expect(autoInstallBlock({ ...ok, active: true })).toBe('session');
    expect(autoInstallBlock({ ...ok, sounding: true })).toBe('sound');
    expect(autoInstallBlock({ ...ok, recording: true })).toBe('rec');
    expect(autoInstallBlock({ ...ok, hidden: true })).toBe('hidden');
    expect(autoInstallBlock({ ...ok, installing: true })).toBe('busy');
    expect(autoInstallBlock({ ...ok, ready: false })).toBe('notready');
  });
  it('запись важнее занятия; не Android — само не ставится', () => {
    expect(autoInstallBlock({ ...ok, recording: true, active: true })).toBe('rec');
    expect(autoInstallBlock({ platform: 'windows' })).toBe('platform');
    expect(autoInstallBlock()).toBe('platform');
  });
  it('ожидание начала установки — не меньше 10 с и не больше минуты', () => {
    expect(INSTALL_WAIT).toBeGreaterThanOrEqual(10000);
    expect(INSTALL_WAIT).toBeLessThanOrEqual(60000);
  });
  it('этапы: новая → «Скачать новую версию» → скачивание → «Установка…» → «Установить»', () => {
    const info = { build: 5 };
    expect(updAction({ st: 'none' }).kind).toBe('none');
    expect(updAction({ st: 'avail', info })).toEqual({ kind: 'get', key: 'upd.get' });
    expect(updAction({ st: 'avail', info }, true).kind).toBe('none'); // «Потом»
    expect(updAction({ st: 'down', f: 0.3 }).kind).toBe('down');
    expect(updAction({ st: 'down', wait: true }).kind).toBe('wait');
    expect(updAction({ st: 'ready', inst: 'run' })).toEqual({ kind: 'installing', key: 'upd.installing' });
    expect(updAction({ st: 'ready', inst: 'stalled' })).toEqual({ kind: 'install', key: 'upd.install' });
    expect(updAction({ st: 'ready' }).key).toBe('upd.install');
  });
});
