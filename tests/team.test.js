import { describe, it, expect } from 'vitest';
import {
  emptyTeam, normTeam, normShare, loadTeam, saveTeam, TEAM_KEY, addMember, removeMember, setShare, catChoices, pickSongs, pickSets, pickPlan,
  batchFor, markDelivered, markFailed, retryDue, backoff, memberState, teamStatus, effectiveDir, summaryLine, pkgId, mbText, rememberIn, hasIn, rebind, waitingOf, NONE,
} from '../src/core/team.js';

const NOW = 1_800_000_000_000, H = 3600_000;
const mkLS = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m }; };
const state = () => ({
  settings: { lib: { cats: [{ id: 'c1', name: 'Церковь' }, { id: 'c2', name: 'Работа' }] } },
  songs: [
    { id: 's1', title: 'A', cat: 'c1', updatedAt: 10, notes: 'x'.repeat(100) },
    { id: 's2', title: 'B', cat: 'c1', updatedAt: 20 },
    { id: 's3', title: 'C', cat: 'c2', updatedAt: 30 },
    { id: 's4', title: 'D', updatedAt: 40 }, // без категории
    { id: 's5', title: 'E', cat: 'gone', updatedAt: 50 }, // категории уже нет — как «без категории»
    { id: 's6', title: 'F', cat: 'c1', deleted: true, updatedAt: 60 },
    { id: 's7', title: 'G', cat: 'c1', archived: true, updatedAt: 70 },
    { id: 'demo-1', title: 'Demo', cat: 'c1', updatedAt: 80 },
  ],
  events: [
    { id: 'e1', title: 'Репетиция', start: NOW + H, end: NOW + 2 * H, songs: ['s1', 's3'], updatedAt: 100 },
    { id: 'e2', title: 'Прошлая', start: NOW - 5 * H, end: NOW - 4 * H, songs: ['s2'], updatedAt: 90 },
    { id: 'e3', title: 'Встреча', start: NOW + 3 * H, end: NOW + 4 * H, songs: [], updatedAt: 110 },
    { id: 'e4', title: 'Старая встреча', start: NOW - 9 * H, end: NOW - 8 * H, updatedAt: 5 },
    { id: 'e5', title: 'Каждую неделю', start: NOW - 90 * H, end: NOW - 89 * H, repeat: 'week', until: null, updatedAt: 6 },
    { id: 'e6', title: 'Удалённая', start: NOW + H, end: NOW + 2 * H, songs: ['s1'], deleted: true },
  ],
});
const isDemo = (id) => String(id).startsWith('demo-');
const team0 = (share = {}) => addMember(setShare(emptyTeam(), { cats: ['c1'], ...share }), { ref: 'dev:a', name: 'Аня', fp: 'fp1', now: NOW });

describe('проверка и хранение', () => {
  it('мусор из памяти превращается в пустую команду, чужие значения отбрасываются', () => {
    expect(normTeam(null)).toEqual(emptyTeam());
    expect(normTeam('x').members).toEqual([]);
    const t = normTeam({ members: [{ ref: 'a', role: 'god' }, { ref: 'a' }, { ref: '' }, 5], share: { dir: 'x', sets: 'many', when: 'never', files: 'yes', cats: ['c1', 'c1', ''] } });
    expect(t.members).toHaveLength(1);
    expect(t.members[0].role).toBe('member');
    expect(t.share).toEqual({ dir: 'lead', cats: ['c1'], sets: 'upcoming', plan: false, files: false, when: 'manual' }); // files строкой «yes» — не включено
  });
  it('файлы по умолчанию выключены; значения по умолчанию безопасны (ничего само не уходит)', () => {
    const s = normShare({});
    expect(s.files).toBe(false); expect(s.when).toBe('manual'); expect(s.cats).toEqual([]); expect(s.dir).toBe('lead');
  });
  it('сохранение и чтение; испорченная запись откладывается, а не теряется', () => {
    const ls = mkLS();
    const t = team0();
    expect(saveTeam(t, ls)).toBe(true);
    expect(loadTeam(ls).members[0].ref).toBe('dev:a');
    ls.setItem(TEAM_KEY, '{oops');
    expect(loadTeam(ls)).toEqual(emptyTeam());
    expect(ls.getItem(TEAM_KEY + '.bad')).toBe('{oops');
  });
  it('память недоступна — не падает', () => {
    const bad = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); } };
    expect(loadTeam(bad)).toEqual(emptyTeam());
    expect(saveTeam(team0(), bad)).toBe(false);
  });
  it('участник: добавить, сменить роль, убрать; повтор не дублирует; убранный уходит и из очереди', () => {
    let t = team0();
    t = addMember(t, { ref: 'dev:a', name: 'Аня', role: 'view', now: NOW + 1 });
    expect(t.members).toHaveLength(1); expect(t.members[0].role).toBe('view'); expect(t.members[0].at).toBe(NOW);
    t = markFailed(t, 'dev:a', 'unreachable', NOW);
    t = removeMember(t, 'dev:a');
    expect(t.members).toEqual([]); expect(t.queue).toEqual({}); expect(t.ledger).toEqual({});
    expect(addMember(t, { ref: 'x', role: 'own' })).toBe(t); // «Моё устройство» в команду не входит
  });
  it('смена адреса: участник тот же, журнал дошедшего переезжает', () => {
    let t = team0({ cats: ['c1'] });
    t = markDelivered(t, 'dev:a', batchFor(t, 'dev:a', { state: state(), now: NOW, isDemo }), NOW);
    t = rebind(t, 'dev:a', 'dev:b');
    expect(t.members[0].ref).toBe('dev:b'); expect(Object.keys(t.ledger)).toEqual(['dev:b']);
    expect(batchFor(t, 'dev:b', { state: state(), now: NOW, isDemo }).counts.songs).toBe(0);
  });
});

describe('отбор по категориям', () => {
  it('категории приложения и «Без категории» с числом песен', () => {
    const c = catChoices(state(), 'Без категории', isDemo);
    expect(c.map((x) => [x.id, x.n])).toEqual([['c1', 2], ['c2', 1], [NONE, 2]]);
    expect(c.at(-1).name).toBe('Без категории');
  });
  it('выбрана «Церковь»: удалённые, архивные и демонстрационные не уходят', () => {
    expect(pickSongs(state(), { cats: ['c1'] }, isDemo).map((s) => s.id)).toEqual(['s1', 's2']);
  });
  it('«Без категории» включает песни с пропавшей категорией', () => {
    expect(pickSongs(state(), { cats: [NONE] }, isDemo).map((s) => s.id)).toEqual(['s4', 's5']);
  });
  it('пустой выбор — ничего', () => {
    expect(pickSongs(state(), { cats: [] }, isDemo)).toEqual([]);
  });
  it('сет-листы: нет / ближайшие / все; расписание — отдельно и без песен', () => {
    expect(pickSets(state(), { sets: 'none' }, NOW, isDemo)).toEqual([]);
    expect(pickSets(state(), { sets: 'upcoming' }, NOW, isDemo).map((e) => e.id)).toEqual(['e1']);
    expect(pickSets(state(), { sets: 'all' }, NOW, isDemo).map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(pickPlan(state(), { plan: false }, NOW, isDemo)).toEqual([]);
    expect(pickPlan(state(), { plan: true }, NOW, isDemo).map((e) => e.id)).toEqual(['e3', 'e5']); // прошедшее не идёт, повторяющееся идёт
  });
});

describe('что уйдёт участнику («Сейчас уйдёт»)', () => {
  it('считает песни, сет-листы, расписание и объём', () => {
    const t = team0({ cats: ['c1'], sets: 'upcoming', plan: true });
    const b = batchFor(t, 'dev:a', { state: state(), now: NOW, isDemo });
    // песни: s1, s2 (категория) + s3 (песня сет-листа из другой категории: без неё сет-лист бесполезен)
    expect(b.counts).toEqual({ songs: 3, sets: 1, plan: 2, files: 0 });
    expect(b.sets[0].songs.map((s) => s.id)).toEqual(['s1', 's3']);
    expect(b.bytes).toBeGreaterThan(0); expect(b.empty).toBe(false);
    expect(waitingOf(b)).toBe(6);
  });
  it('пусто: нет категорий, нет сет-листов, нет расписания', () => {
    const t = team0({ cats: [], sets: 'none', plan: false });
    const b = batchFor(t, 'dev:a', { state: state(), now: NOW, isDemo });
    expect(b.empty).toBe(true); expect(b.counts).toEqual({ songs: 0, sets: 0, plan: 0, files: 0 });
  });
  it('файлы: табы всегда, записи — только при включённом «Аудио и видео»; уже дошедшее не повторяется', () => {
    const files = [
      { id: 'f1', kind: 'tab', blob: {}, size: 1000, songs: ['s1'] },
      { id: 'f2', kind: 'audio', blob: {}, size: 5_000_000, songs: ['s1'] },
      { id: 'f3', kind: 'tab', blob: {}, size: 10, songs: ['s4'] }, // песня не в выборе
    ];
    let t = team0({ cats: ['c1'], sets: 'none', files: false });
    let b = batchFor(t, 'dev:a', { state: state(), files, now: NOW, isDemo });
    expect(b.files.map((f) => f.id)).toEqual(['f1']);
    t = setShare(t, { files: true });
    b = batchFor(t, 'dev:a', { state: state(), files, now: NOW, isDemo });
    expect(b.files.map((f) => f.id)).toEqual(['f1', 'f2']); expect(b.bytes).toBeGreaterThan(5_000_000);
    t = markDelivered(t, 'dev:a', b, NOW);
    expect(batchFor(t, 'dev:a', { state: state(), files, now: NOW, isDemo }).files).toEqual([]);
    files[0].size = 1200; // файл изменился — уйдёт снова
    expect(batchFor(t, 'dev:a', { state: state(), files, now: NOW, isDemo }).files.map((f) => f.id)).toEqual(['f1']);
  });
  it('повтор идемпотентен: дошедшее второй раз не уходит; изменённая песня уходит снова; новая — тоже', () => {
    const st = state();
    let t = team0({ cats: ['c1'], sets: 'none' });
    let b = batchFor(t, 'dev:a', { state: st, now: NOW, isDemo });
    expect(b.counts.songs).toBe(2);
    t = markDelivered(t, 'dev:a', b, NOW);
    expect(batchFor(t, 'dev:a', { state: st, now: NOW, isDemo }).empty).toBe(true);
    st.songs[0].updatedAt = 999;
    st.songs.push({ id: 's9', title: 'new', cat: 'c1', createdAt: 5 });
    b = batchFor(t, 'dev:a', { state: st, now: NOW, isDemo });
    expect(b.songs.map((s) => s.id)).toEqual(['s1', 's9']);
  });
  it('правка во время отправки не теряется: метка берётся из того, что ушло', () => {
    const st = state();
    let t = team0({ cats: ['c1'], sets: 'none' });
    const b = batchFor(t, 'dev:a', { state: st, now: NOW, isDemo });
    st.songs[0].updatedAt = 5000; // правка уже после сборки пакета
    t = markDelivered(t, 'dev:a', b, NOW);
    expect(batchFor(t, 'dev:a', { state: st, now: NOW, isDemo }).songs.map((s) => s.id)).toEqual(['s1']);
  });
  it('один участник получил, другой нет — у каждого свой журнал', () => {
    let t = addMember(team0({ cats: ['c1'], sets: 'none' }), { ref: 'dev:b', name: 'Борис' });
    t = markDelivered(t, 'dev:a', batchFor(t, 'dev:a', { state: state(), now: NOW, isDemo }), NOW);
    expect(batchFor(t, 'dev:a', { state: state(), now: NOW, isDemo }).empty).toBe(true);
    expect(batchFor(t, 'dev:b', { state: state(), now: NOW, isDemo }).counts.songs).toBe(2);
  });
});

describe('очередь доставки', () => {
  it('сбой — в очередь с паузой, успех — убирает; ничего не копируется', () => {
    let t = team0();
    t = markFailed(t, 'dev:a', 'unreachable', NOW);
    expect(t.queue['dev:a']).toMatchObject({ tries: 1, err: 'unreachable', since: NOW });
    expect(retryDue(t.queue['dev:a'], NOW + 30_000)).toBe(false);
    expect(retryDue(t.queue['dev:a'], NOW + 61_000)).toBe(true);
    t = markFailed(t, 'dev:a', 'off', NOW + 70_000);
    expect(t.queue['dev:a']).toMatchObject({ tries: 2, since: NOW });
    expect(backoff(2)).toBe(120_000); expect(backoff(99)).toBe(3600_000);
    t = markDelivered(t, 'dev:a', batchFor(t, 'dev:a', { state: state(), now: NOW, isDemo }), NOW + 90_000);
    expect(t.queue).toEqual({});
  });
  it('очередь переживает перезапуск (запись и чтение)', () => {
    const ls = mkLS();
    saveTeam(markFailed(team0(), 'dev:a', 'unreachable', NOW), ls);
    expect(loadTeam(ls).queue['dev:a'].tries).toBe(1);
  });
  it('нет очереди — можно сразу', () => { expect(retryDue(undefined, NOW)).toBe(true); });
});

describe('состояние участника и команды', () => {
  const m = { ref: 'dev:a', role: 'member' }, dev = { addr: 'x' };
  it('в сети / не в сети / нет прав / пассивный / пропал', () => {
    expect(memberState({ member: m, device: dev, online: true, canSend: true, waiting: 0 }).id).toBe('online');
    expect(memberState({ member: m, device: dev, online: false, canSend: true, waiting: 2 })).toEqual({ id: 'offline', waiting: 2 });
    expect(memberState({ member: m, device: dev, online: true, canSend: false, waiting: 2 }).id).toBe('norole');
    expect(memberState({ member: { ...m, role: 'control' }, device: dev, online: true, canSend: true }).id).toBe('passive');
    expect(memberState({ member: m, device: null }).id).toBe('gone');
  });
  it('сводка: все в курсе / ждут / пусто', () => {
    expect(teamStatus([])).toEqual({ id: 'empty', waiting: 0 });
    expect(teamStatus([{ id: 'passive', waiting: 0 }])).toEqual({ id: 'empty', waiting: 0 });
    expect(teamStatus([{ id: 'online', waiting: 0 }, { id: 'offline', waiting: 0 }]).id).toBe('ok');
    expect(teamStatus([{ id: 'online', waiting: 0 }, { id: 'offline', waiting: 2 }])).toEqual({ id: 'wait', waiting: 1 });
  });
  it('«Все вместе» — только с «Моим устройством»; чужим людям односторонне', () => {
    expect(effectiveDir({ dir: 'all' }, 'own')).toBe('all');
    expect(effectiveDir({ dir: 'all' }, 'receive')).toBe('lead');
    expect(effectiveDir({ dir: 'all' }, 'view')).toBe('lead');
    expect(effectiveDir({ dir: 'lead' }, 'own')).toBe('lead');
  });
});

describe('сводки и пакеты', () => {
  const tr = (k, p = {}) => k + (p.cats !== undefined ? ':' + p.cats : '');
  it('сводка получателя', () => {
    expect(summaryLine({ cats: ['c1'], sets: 'upcoming', plan: true, files: false }, ['Церковь'], tr)).toBe('tm.sum.songs:Церковь · tm.sum.setsUp · tm.sum.plan');
    expect(summaryLine({ cats: [], sets: 'none', plan: false, files: false }, [], tr)).toBe('tm.sum.nothing');
    expect(summaryLine({ cats: [], sets: 'all', plan: false, files: true }, [], tr)).toBe('tm.sum.setsAll · tm.sum.files');
  });
  it('id пакета устойчив к порядку и меняется с версией', () => {
    expect(pkgId('songs', ['a:1', 'b:2'])).toBe(pkgId('songs', ['b:2', 'a:1']));
    expect(pkgId('songs', ['a:1'])).not.toBe(pkgId('songs', ['a:2']));
    expect(pkgId('songs', ['a:1'])).not.toBe(pkgId('sets', ['a:1']));
  });
  it('принятые пакеты помнятся ограниченно', () => {
    let l = [];
    for (let i = 0; i < 250; i++) l = rememberIn(l, 'p' + i);
    expect(l).toHaveLength(200); expect(hasIn(l, 'p249')).toBe(true); expect(hasIn(l, 'p0')).toBe(false);
  });
  it('объём текстом', () => { expect(mbText(1000)).toBe('< 0,1'); expect(mbText(1.5 * 1048576)).toBe('1,5'); expect(mbText(380 * 1048576)).toBe('380'); });
});

describe('пакеты', () => {
  it('песни и расписание — одним пакетом, каждый сет-лист — своим, с его песнями', async () => {
    const { packagesOf } = await import('../src/core/team.js');
    const st = state(), t = team0({ cats: ['c1'], sets: 'upcoming', plan: true });
    const b = batchFor(t, 'dev:a', { state: st, now: NOW, isDemo });
    const p = packagesOf(b, st);
    expect(p.map((x) => x.kind)).toEqual(['songs', 'set']);
    expect(p[0].songs.map((s) => s.id)).toEqual(['s1', 's2']); expect(p[0].plan.map((e) => e.id)).toEqual(['e3', 'e5']);
    expect(p[1].set.id).toBe('e1'); expect(p[1].songs.map((s) => s.id)).toEqual(['s1', 's3']);
    expect(new Set(p.map((x) => x.id)).size).toBe(2);
    // дошёл один пакет — повторяется только остальное
    const t2 = markDelivered(t, 'dev:a', { stamps: p[0].stamps }, NOW);
    expect(packagesOf(batchFor(t2, 'dev:a', { state: st, now: NOW, isDemo }), st).map((x) => x.kind)).toEqual(['set']);
  });
  it('изменился только файл — песня едет вместе с ним, но в журнал песен не пишется', async () => {
    const { packagesOf } = await import('../src/core/team.js');
    const st = state(), files = [{ id: 'f1', kind: 'tab', blob: {}, size: 10, songs: ['s1'] }];
    let t = team0({ cats: ['c1'], sets: 'none' });
    t = markDelivered(t, 'dev:a', batchFor(t, 'dev:a', { state: st, files: [], now: NOW, isDemo }), NOW);
    const p = packagesOf(batchFor(t, 'dev:a', { state: st, files, now: NOW, isDemo }), st);
    expect(p).toHaveLength(1); expect(p[0].songs.map((s) => s.id)).toEqual(['s1']); expect(p[0].files.map((f) => f.id)).toEqual(['f1']); expect(p[0].stamps.songs).toEqual({});
  });
});
