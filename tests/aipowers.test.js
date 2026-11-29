// Полномочия помощника (слово автора 29.11.2026): области sets / show / scenes / settings, их блоки предложений, откат и отказ без права
import { describe, it, expect } from 'vitest';
import { clean, canRead, canWrite, ACCESS_PRESETS, LEVELS } from '../src/core/ai/config.js';
import { extract, apply, undo, describe as desc, KIND_CAT } from '../src/core/ai/proposals.js';
import { buildSystem, buildContext } from '../src/core/ai/context.js';
import { answerQueries, cleanQueries } from '../src/core/ai/queries.js';
import { createChat } from '../src/core/ai/chat.js';
import { cleanEventOp, setlistsAnswer } from '../src/core/ai/eventops.js';
import { cleanShowOp, showContext } from '../src/core/ai/showops.js';
import { cleanSceneOp } from '../src/core/ai/sceneops.js';
import { cleanSettingsOp, SETTING_KEYS } from '../src/core/ai/settingsops.js';
import { normalizeShow, newNumber, newEvent } from '../src/music/show.js';
import * as SC from '../src/core/scenes.js';

const ALL = { songs: 'write', media: 'write', studio: 'write', plan: 'write', sets: 'write', show: 'write', scenes: 'write', settings: 'write', stats: 'read', log: 'read' };
const cfg = (access = ALL, o = {}) => clean({ on: true, access, ...o });
const block = (kind, arr) => '```melete-' + kind + '\n' + JSON.stringify(arr) + '\n```';
const NOW = Date.UTC(2026, 10, 29, 12);

describe('ИИ: области доступа', () => {
  it('новые области есть, по умолчанию «нет»', () => {
    for (const k of ['sets', 'show', 'scenes', 'settings']) expect(LEVELS[k]).toEqual(['none', 'read', 'write']);
    expect(clean(null).access).toMatchObject({ sets: 'none', show: 'none', scenes: 'none', settings: 'none' });
  });
  it('старые настройки: sets берёт plan, show — media; явное значение сильнее; scenes и settings — нет', () => {
    const old = clean({ access: { songs: 'write', media: 'read', plan: 'write' } }).access;
    expect(old).toMatchObject({ sets: 'write', show: 'read', scenes: 'none', settings: 'none' });
    const mixed = clean({ access: { plan: 'write', sets: 'read', media: 'write', show: 'none' } }).access;
    expect(mixed).toMatchObject({ plan: 'write', sets: 'read', show: 'none' });
    // сырой объект без новых полей (как в старых тестах) читается так же
    expect(canWrite({ access: { plan: 'write' } }, 'sets')).toBe(true);
    expect(canWrite({ access: { media: 'read' } }, 'show')).toBe(false);
    expect(canRead({ access: { media: 'read' } }, 'show')).toBe(true);
  });
  it('пресеты: «Полный доступ» — всё, кроме настроек приложения', () => {
    const f = clean({ access: ACCESS_PRESETS.full }).access;
    expect(f).toMatchObject({ songs: 'write', media: 'write', studio: 'write', plan: 'write', sets: 'write', show: 'write', scenes: 'write', settings: 'none', text: 'read', stats: 'read', log: 'read' });
    const r = clean({ access: ACCESS_PRESETS.read }).access;
    expect(Object.entries(r).every(([k, v]) => v !== 'write')).toBe(true);
    expect(r.settings).toBe('none');
    expect(Object.values(clean({ access: ACCESS_PRESETS.none }).access).every((v) => v === 'none')).toBe(true);
    for (const k of Object.keys(LEVELS)) expect(k in ACCESS_PRESETS.full).toBe(true);
  });
  it('каждый вид предложения привязан к области; sets отдельно от plan', () => {
    expect(KIND_CAT).toMatchObject({ event: 'sets', plan: 'plan', show: 'show', scene: 'scenes', settings: 'settings', rec: 'media' });
    const ev = block('event', [{ op: 'eventedit', ref: 'x', title: 'Т' }]);
    expect(extract(ev, cfg({ plan: 'write', sets: 'none' })).proposals[0].status).toBe('blocked');
    expect(extract(ev, cfg({ plan: 'none', sets: 'write' })).proposals[0].status).toBe('pending');
  });
  it('запрос модели описывает новые области; «В запрос уйдёт» показывает их', () => {
    const sys = buildSystem(cfg());
    for (const w of ['melete-event', 'melete-show', 'melete-scene', 'melete-settings', 'addnumber', '"op":"copy"', 'setlists']) expect(sys).toContain(w);
    const none = buildSystem(cfg({ songs: 'write' }));
    for (const w of ['melete-scene', 'melete-settings', 'addnumber']) expect(none).not.toContain(w);
    const ctx = buildContext(cfg(), { songs: [], events: [], state: { theme: 'dark', goalMin: 300 }, show: normalizeShow({}), scenes: SC.normalize(null), profiles: null, now: NOW });
    expect(ctx.parts.map((p) => p.cat)).toEqual(expect.arrayContaining(['sets', 'show', 'scenes', 'settings']));
    expect(ctx.text).toContain('НАСТРОЙКИ ПРИЛОЖЕНИЯ');
  });
});

describe('ИИ: сет-листы (sets)', () => {
  const mkApp = () => {
    const state = { songs: ['a', 'b', 'c'].map((id) => ({ id, title: 'Песня ' + id })), events: [], settings: {} };
    const store = { state, now: () => 1000, save() {}, settingsChanged() {} };
    return { app: { store }, state };
  };
  const make = async (app, extra = {}) => {
    const r = extract(block('event', [{ op: 'event', title: 'Служение', date: '2026-12-06', time: '10:00', songs: ['a', 'b'], ...extra }]), cfg());
    return apply(app, r.proposals[0]);
  };
  it('заметка, длительность, каподастр и флаги пункта; отмена возвращает', async () => {
    const { app, state } = mkApp(); await make(app);
    const ev = state.events[0];
    const r = extract(block('event', [{ op: 'setlist', ref: ev.id, capo: { a: 3, b: 99 }, itemDur: { a: 240 }, itemNote: { b: 'вступление на баре' }, flags: { a: { click: false, count: true, evil: 1 } } }]), cfg());
    expect(r.proposals[0].ops[0].capo).toEqual({ a: 3 });
    const res = await apply(app, r.proposals[0]);
    expect(res.ok).toBe(true);
    expect(ev.stage.a).toMatchObject({ capo: 3, dur: 240, click: false, count: true }); expect(ev.stage.a.evil).toBeUndefined();
    expect(ev.stage.b.note).toBe('вступление на баре');
    expect(undo(app, res.undo)).toBe(true);
    expect(state.events[0].stage.a && state.events[0].stage.a.capo).toBeFalsy();
  });
  it('копия сет-листа на другой день: состав и настройки переходят, отмена убирает копию', async () => {
    const { app, state } = mkApp(); await make(app, { tr: { a: -2 }, bpm: { b: 70 } });
    const src = state.events[0];
    const r = extract(block('event', [{ op: 'copy', ref: src.id, date: '2026-12-13', title: 'Служение 2' }, { op: 'copy', ref: src.id }]), cfg());
    expect(r.proposals[0].ops).toHaveLength(1);
    const res = await apply(app, r.proposals[0]);
    const live = state.events.filter((e) => !e.deleted);
    expect(live).toHaveLength(2);
    const c = live.find((e) => e.id !== src.id);
    expect(c.title).toBe('Служение 2'); expect(c.songs).toEqual(['a', 'b']); expect(c.stage.a.tr).toBe(-2); expect(c.stage.b.bpm).toBe(70);
    c.stage.a.tr = 5; expect(src.stage.a.tr).toBe(-2); // копия независима
    expect(new Date(c.start).getDate()).toBe(13);
    undo(app, res.undo); expect(state.events.filter((e) => !e.deleted)).toHaveLength(1);
  });
  it('eventedit: тип и длительность; мусор отбрасывается; без права — блок', () => {
    expect(cleanEventOp({ op: 'eventedit', ref: 'x', kind: 'lesson', dur: 45 })).toMatchObject({ kind: 'lesson', dur: 45 });
    expect(cleanEventOp({ op: 'eventedit', ref: 'x', kind: 'зло' })).toBeNull();
    expect(cleanEventOp({ op: 'copy', ref: 'x', date: 'вчера' })).toBeNull();
    expect(cleanEventOp({ op: 'setlist', ref: 'x', flags: { a: { click: 'yes' } } }).flags).toBeUndefined();
    expect(extract(block('event', [{ op: 'copy', ref: 'x', date: '2026-12-13' }]), cfg({ sets: 'read' })).proposals[0].status).toBe('blocked');
    expect(extract('```melete-event\nне json\n```', cfg()).proposals[0].status).toBe('invalid');
  });
  it('история: запрос setlists отдаёт события за полгода и отказывает без права', () => {
    const mk = (days, id) => ({ id, title: 'С' + id, kind: 'concert', start: NOW - days * 86400000, end: NOW - days * 86400000 + 3600000, songs: ['a'], stage: { a: { note: 'заметка', capo: 2 } } });
    const d = { songs: [{ id: 'a', title: 'А' }], events: [mk(100, 'e1'), mk(300, 'e2')], now: NOW };
    const q = cleanQueries([{ q: 'setlists', from: '2026-01-01', to: 'ерунда' }]);
    expect(q[0]).toMatchObject({ q: 'setlists', dfrom: '2026-01-01' }); expect(q[0].dto).toBeUndefined();
    const a = answerQueries(q, d, cfg());
    expect(a).toContain('e1'); expect(a).not.toContain('e2'); expect(a).toContain('капо 2'); expect(a).toContain('заметка');
    expect(answerQueries(q, d, cfg({ sets: 'none' }))).toContain('НЕТ ДОСТУПА');
    expect(setlistsAnswer({ songs: [], events: [] }, {}, NOW)).toContain('нет');
  });
});

describe('ИИ: программа выступления (show)', () => {
  const mk = () => {
    const show = normalizeShow({ events: [{ id: 'e1', title: 'Вечер', numbers: [newNumber({ id: 'n1', title: 'Первый' }), newNumber({ id: 'n2', title: 'Второй' }), newNumber({ id: 'n3', title: 'Третий' })] }] });
    show.event = 'e1';
    const files = { get: (id) => (id === 'f1' ? { id: 'f1' } : null) };
    return { show, app: { device: { show }, files, saveDevice() { this.saved = (this.saved || 0) + 1; }, store: { state: { songs: [] }, save() {} } } };
  };
  const run = async (app, ops, c = cfg()) => { const r = extract(block('show', ops), c); expect(r.proposals[0].status).toBe('pending'); return { r: r.proposals[0], res: await apply(app, r.proposals[0]) }; };
  it('addnumber: новый номер с треком, тайм-кодами, после нужного; несуществующий файл — пропуск; отмена', async () => {
    const { show, app } = mk();
    const { res } = await run(app, [{ op: 'addnumber', after: 'n1', set: { title: 'Новый', file: 'f1', level: 60, at: '19:30', dur: 200 }, cues: [{ t: 30, text: 'Припев' }, { t: 'x', text: 'м' }] },
      { op: 'addnumber', set: { title: 'Без файла', file: 'нет' } }]);
    expect(res.ok).toBe(true); expect(res.n).toBe(1);
    const ns = show.events[0].numbers;
    expect(ns.map((n) => n.title)).toEqual(['Первый', 'Новый', 'Второй', 'Третий']);
    expect(ns[1]).toMatchObject({ kind: 'track', file: 'f1', level: 60, at: 19 * 60 + 30, dur: 200 }); expect(ns[1].cues).toEqual([expect.objectContaining({ t: 30, text: 'Припев' })]);
    expect(undo(app, res.undo)).toBe(true);
    expect(show.events[0].numbers.map((n) => n.id)).toEqual(['n1', 'n2', 'n3']);
  });
  it('delnumber и order: удаление и порядок обратимы', async () => {
    const { show, app } = mk();
    const { res } = await run(app, [{ op: 'order', numbers: ['n3', 'n1'] }, { op: 'delnumber', ref: 'n2' }]);
    expect(show.events[0].numbers.map((n) => n.id)).toEqual(['n3', 'n1']);
    undo(app, res.undo);
    expect(show.events[0].numbers.map((n) => n.id)).toEqual(['n1', 'n2', 'n3']);
  });
  it('cues: тайм-коды заменяются или дописываются; откат', async () => {
    const { show, app } = mk();
    const a = await run(app, [{ op: 'cues', ref: 'n1', cues: [{ t: 10, text: 'Вход' }, { t: 5, text: 'Старт' }] }]);
    expect(show.events[0].numbers[0].cues.map((c) => c.text)).toEqual(['Старт', 'Вход']);
    const b = await run(app, [{ op: 'cues', ref: 'n1', add: true, cues: [{ t: 60, text: 'Финал' }] }]);
    expect(show.events[0].numbers[0].cues).toHaveLength(3);
    undo(app, b.res.undo); expect(show.events[0].numbers[0].cues).toHaveLength(2);
    undo(app, a.res.undo); expect(show.events[0].numbers[0].cues).toHaveLength(0);
  });
  it('выступление: создать с номерами, править, удалить; настройки Пульта — только белый список', async () => {
    const { show, app } = mk();
    const a = await run(app, [{ op: 'showadd', title: 'Концерт', date: '2026-12-20', time: '19:00', timer: 'length', length: 3600, numbers: [{ set: { title: 'Раз' } }, { set: { title: 'Два', file: 'f1' } }] }]);
    const ev = show.events.find((e) => e.title === 'Концерт');
    expect(ev.numbers.map((n) => n.title)).toEqual(['Раз', 'Два']); expect(ev.timer).toBe('length'); expect(new Date(ev.start).getHours()).toBe(19);
    const b = await run(app, [{ op: 'showedit', ref: ev.id, title: 'Большой концерт', time: '20:30' }, { op: 'showdel', ref: 'e1' }]);
    expect(ev.title).toBe('Большой концерт'); expect(new Date(ev.start).getHours()).toBe(20); expect(show.events.find((e) => e.id === 'e1').deleted).toBe(true);
    undo(app, b.res.undo); expect(ev.title).toBe('Концерт'); expect(show.events.find((e) => e.id === 'e1').deleted).toBeFalsy();
    undo(app, a.res.undo); expect(show.events.some((e) => e.title === 'Концерт')).toBe(false);
    const o = cleanShowOp({ op: 'showset', set: { goFade: 3, auto: true, leadDb: 15, master: 500, token: 'x', banks: [], ui: { timer: false, evil: true } } });
    expect(o.set).toEqual({ goFade: 3, auto: true, leadDb: 15, master: 100, ui: { timer: false } });
    expect(cleanShowOp({ op: 'showset', set: { banks: [] } })).toBeNull();
    const c = await run(app, [o]); expect(show.goFade).toBe(3); expect(show.ui.timer).toBe(false);
    undo(app, c.res.undo); expect(show.goFade).toBe(2); expect(show.ui.timer).toBe(true); expect(show.auto).toBe(false);
  });
  it('отказ без права show; мусор — invalid; контекст видит выступления и тайм-коды', async () => {
    const { show } = mk();
    expect(extract(block('show', [{ op: 'delnumber', ref: 'n1' }]), cfg({ show: 'read', media: 'write' })).proposals[0].status).toBe('blocked');
    expect(extract(block('show', [{ op: 'бред' }]), cfg()).proposals[0].status).toBe('invalid');
    expect(cleanShowOp({ op: 'addnumber', set: {} })).toBeNull();
    show.events[0].numbers[0].cues = [{ id: 'c', t: 12, text: 'Вход гитары' }];
    expect(showContext(show, [])).toContain('Вход гитары'); expect(showContext(show, [])).toContain('Вечер');
    expect(desc({ kind: 'show', ops: [cleanShowOp({ op: 'delnumber', ref: 'n1' })] }, [], [], show)[0]).toContain('Первый');
  });
});

describe('ИИ: сцены, сценарии, профили (scenes)', () => {
  const mk = () => {
    const mixer = { set() {}, setMaster() {}, toggleMute() {}, setFx() {} };
    const dev = { tuner: { a: 1 }, mix: {}, scenes: SC.normalize({ scenes: [{ id: 's1', name: 'Один', snap: { v: 1, device: { tuner: { a: 2 } }, mix: null, metro: null } }, { id: 's2', name: 'Два', snap: { v: 1, device: {}, mix: null, metro: null } }], scenarios: [{ id: 'c1', name: 'Вечер', items: ['s1', 's2'] }] }),
      profiles: { list: [{ id: 'p1', name: 'Колонка', key: 'bt:x', label: 'X', at: 1, snap: { master: 1, levels: {}, mute: {}, fx: {} } }], auto: true, last: '' } };
    return { device: dev, audio: { mixer }, saveDevice() { this.saved = (this.saved || 0) + 1; }, store: { state: { songs: [], settings: {} }, save() {} } };
  };
  const run = async (app, ops, c = cfg()) => { const r = extract(block('scene', ops), c); expect(r.proposals[0].status).toBe('pending'); return apply(app, r.proposals[0]); };
  it('переименовать, удалить сцену (из сценариев тоже), отмена возвращает порядок', async () => {
    const app = mk();
    const res = await run(app, [{ op: 'rename', ref: 's1', name: 'Первая' }, { op: 'delete', ref: 's2' }]);
    expect(res.ok).toBe(true);
    expect(app.device.scenes.scenes.map((s) => s.name)).toEqual(['Первая']); expect(app.device.scenes.scenarios[0].items).toEqual(['s1']);
    expect(undo(app, res.undo)).toBe(true);
    expect(app.device.scenes.scenes.map((s) => s.name)).toEqual(['Один', 'Два']); expect(app.device.scenes.scenarios[0].items).toEqual(['s1', 's2']);
  });
  it('сценарий: собрать из сцен по порядку (чужие id пропускаются), править, удалить; откат', async () => {
    const app = mk();
    const res = await run(app, [{ op: 'scenario', name: 'Новый', scenes: ['s2', 'нет', 's1'] }, { op: 'scenarioedit', ref: 'c1', name: 'Утро', scenes: ['s2'] }]);
    const S = app.device.scenes;
    expect(S.scenarios.map((c) => c.name)).toEqual(['Утро', 'Новый']); expect(S.scenarios[1].items).toEqual(['s2', 's1']);
    undo(app, res.undo); expect(app.device.scenes.scenarios.map((c) => c.name)).toEqual(['Вечер']);
    const r2 = await run(app, [{ op: 'scenariodel', ref: 'c1' }]); expect(app.device.scenes.scenarios).toHaveLength(0);
    undo(app, r2.undo); expect(app.device.scenes.scenarios[0].items).toEqual(['s1', 's2']);
  });
  it('use: сцена включается параметрами, «Отменить» возвращает настройки; usescenario', async () => {
    const app = mk();
    const res = await run(app, [{ op: 'use', ref: 's1' }]);
    expect(app.device.tuner.a).toBe(2); expect(app.device.scenes.cur).toBe('s1');
    undo(app, res.undo); expect(app.device.tuner.a).toBe(1); expect(app.device.scenes.cur).toBe('');
    const r2 = await run(app, [{ op: 'usescenario', ref: 'c1' }]); expect(app.device.scenes.scn).toBe('c1'); expect(app.device.tuner.a).toBe(2);
    undo(app, r2.undo); expect(app.device.tuner.a).toBe(1); expect(app.device.scenes.scn).toBe('');
  });
  it('update берёт текущие настройки; профили вывода — только переименовать и удалить', async () => {
    const app = mk(); app.device.tuner.a = 7;
    const res = await run(app, [{ op: 'update', ref: 's2' }, { op: 'profilerename', ref: 'p1', name: 'Наушники' }]);
    expect(app.device.scenes.scenes[1].snap.device.tuner.a).toBe(7); expect(app.device.profiles.list[0].name).toBe('Наушники');
    undo(app, res.undo); expect(app.device.scenes.scenes[1].snap.device.tuner).toBeUndefined(); expect(app.device.profiles.list[0].name).toBe('Колонка');
    const r2 = await run(app, [{ op: 'profiledel', ref: 'p1' }]); expect(app.device.profiles.list).toHaveLength(0);
    undo(app, r2.undo); expect(app.device.profiles.list).toHaveLength(1);
    expect(cleanSceneOp({ op: 'save', name: 'x' })).toBeNull(); expect(cleanSceneOp({ op: 'profilesave', ref: 'p' })).toBeNull();
  });
  it('отказ без права, мусор, описание карточки', () => {
    expect(extract(block('scene', [{ op: 'delete', ref: 's1' }]), cfg({ scenes: 'read' })).proposals[0].status).toBe('blocked');
    expect(extract(block('scene', [{ op: 'rename', ref: 's1' }]), cfg()).proposals[0].status).toBe('invalid');
    const app = mk();
    expect(desc({ kind: 'scene', ops: [{ op: 'use', ref: 's1' }, { op: 'scenario', name: 'Н', scenes: ['s1', 's2'] }] }, [], [], null, null, app.device)).toEqual(['▶ включить сцену «Один»', '+ сценарий «Н»: Один → Два']);
  });
});

describe('ИИ: настройки приложения (settings)', () => {
  const mkApp = () => { const st = { settings: { theme: 'system', goalMin: 300, days: [1, 1, 1, 1, 1, 0, 0], aiKey: 'СЕКРЕТ' }, songs: [] }; return { st, app: { store: { state: st, now: () => 1, save() {}, settingsChanged() { this.n = (this.n || 0) + 1; } } } }; };
  it('белый список: типы и границы; секретные и железные ключи отвергаются', () => {
    const o = cleanSettingsOp({ op: 'set', set: { theme: 'dark', goalMin: 99999, church: 'да', days: [1, 0, 1, 0, 1, 0, 1], remindTime: '7:30', accent: 'blue' } });
    expect(o.set).toEqual({ theme: 'dark', days: [1, 0, 1, 0, 1, 0, 1], remindTime: '07:30', accent: 'blue' });
    for (const k of ['aiKey', 'aiUrl', 'ai', 'key', 'gdriveToken', 'gdrive', 'syncKey', 'syncFolder', 'audioBuffer', 'audioEngine', 'outputDevice', 'output', 'profiles', 'mix', 'token', 'port', 'password', 'apiKey', 'pairing', 'device', 'lang', 'off'])
      expect(cleanSettingsOp({ op: 'set', set: { [k]: 'x' } }), k).toBeNull();
    expect(cleanSettingsOp({ op: 'set', set: { aiKey: 'x', theme: 'light' } }).set).toEqual({ theme: 'light' });
    expect(Object.keys(SETTING_KEYS).some((k) => /^(ai|gdrive|sync|audio|output|profiles|mix|token|key|port)/i.test(k))).toBe(false);
    expect(cleanSettingsOp({ op: 'set', set: { theme: 'neon' } })).toBeNull(); expect(cleanSettingsOp({ op: 'delete' })).toBeNull();
    expect(cleanSettingsOp({ set: { palette: 'own' } })).toBeNull();
  });
  it('применяется и откатывается; секрет не уходит модели', async () => {
    const { st, app } = mkApp();
    const r = extract(block('settings', [{ op: 'set', set: { theme: 'oled', goalMin: 240, church: true, remindMode: 'quiet', remindTime: '08:15' } }]), cfg());
    expect(r.proposals[0].status).toBe('pending');
    expect(desc(r.proposals[0], [])).toContain('тема → oled');
    const res = await apply(app, r.proposals[0]);
    expect(res.ok).toBe(true); expect(st.settings).toMatchObject({ theme: 'oled', goalMin: 240, church: true, remind: { mode: 'quiet', time: '08:15' } });
    expect(undo(app, res.undo)).toBe(true);
    expect(st.settings.theme).toBe('system'); expect(st.settings.goalMin).toBe(300); expect('church' in st.settings).toBe(false); expect('remind' in st.settings).toBe(false);
    const ctx = buildContext(cfg(), { songs: [], state: st.settings, now: NOW });
    expect(ctx.text).toContain('theme=system'); expect(ctx.text).not.toContain('СЕКРЕТ');
  });
  it('без права и по умолчанию — заблокировано; мусор — invalid', () => {
    const body = block('settings', [{ op: 'set', set: { theme: 'dark' } }]);
    expect(extract(body, cfg({ ...ALL, settings: 'read' })).proposals[0].status).toBe('blocked');
    expect(extract(body, clean({ on: true, access: ACCESS_PRESETS.full })).proposals[0].status).toBe('blocked');
    expect(extract(block('settings', [{ op: 'set', set: { aiKey: 'x' } }]), cfg()).proposals[0].status).toBe('invalid');
  });
});

describe('ИИ: автоматический режим не трогает новые области', () => {
  const NEW = [
    ['event', [{ op: 'eventdel', ref: 'zzz' }]], ['show', [{ op: 'showset', set: { goFade: 4 } }]],
    ['scene', [{ op: 'rename', ref: 's1', name: 'Н' }]], ['settings', [{ op: 'set', set: { theme: 'dark' } }]],
  ];
  it('предложения остаются «pending», пока человек не нажал «Применить»', async () => {
    const show = normalizeShow({}), state = { songs: [], settings: { theme: 'system' }, sessions: [], events: [] };
    const store = { state, now: () => 1, save() {}, settingsChanged() {} };
    const app = { store, device: { show, scenes: SC.normalize({ scenes: [{ id: 's1', name: 'А', snap: { v: 1, device: {} } }] }) }, saveDevice() {} };
    const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
    for (const [kind, ops] of NEW) {
      const reply = 'Готово.\n' + block(kind, ops);
      const chat = createChat({ app, cfg: () => cfg(ALL, { auto: true, format: 'openai', url: 'https://api.example.com/v1', model: 'm', key: 'k' }), data: () => ({ songs: [], sessions: [], now: NOW }), storage: mem(), now: () => NOW,
        post: async () => ({ status: 200, data: JSON.stringify({ choices: [{ message: { content: reply } }] }) }) });
      expect((await chat.sendText('сделай')).ok).toBe(true);
      expect(chat.messages.at(-1).proposals[0].status, kind).toBe('pending');
    }
    expect(state.settings.theme).toBe('system'); expect(show.goFade).toBe(2); expect(app.device.scenes.scenes[0].name).toBe('А');
  });
});
