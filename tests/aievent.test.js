import { describe, it, expect } from 'vitest';
import { extract, apply, undo, describe as desc } from '../src/core/ai/proposals.js';
import { cleanEventOp, eventsContext } from '../src/core/ai/eventops.js';
import { clean as normalize } from '../src/core/ai/config.js';

const cfg = normalize({ on: true, access: { plan: 'write', songs: 'write' } });
const mkApp = () => {
  const state = { songs: ['a', 'b', 'c'].map((id) => ({ id, title: 'Песня ' + id })), events: [], settings: {} };
  const store = { state, now: () => 1000, save() {}, settingsChanged() {} };
  return { store, state, app: { store } };
};

describe('ИИ: события и сет-листы', () => {
  it('разбор блока melete-event: событие с песнями, тональность и темп', () => {
    const r = extract('Сделаю.\n```melete-event\n[{"op":"event","title":"Служение","date":"2026-11-29","time":"10:00","songs":["a","b"],"tr":{"a":-2},"bpm":{"b":72}}]\n```', cfg);
    expect(r.text).toBe('Сделаю.');
    expect(r.proposals).toHaveLength(1);
    expect(r.proposals[0]).toMatchObject({ kind: 'event', status: 'pending' });
    expect(r.proposals[0].ops[0]).toMatchObject({ op: 'event', date: '2026-11-29', time: '10:00', kind: 'concert' });
  });
  it('мусор отбрасывается: без даты событие не создаётся', () => {
    expect(cleanEventOp({ op: 'event', title: 'x' })).toBe(null);
    expect(cleanEventOp({ op: 'setlist' })).toBe(null);
    expect(cleanEventOp({ op: 'event', date: '2026-01-01', tr: { a: 99 } }).tr).toBeUndefined();
  });
  it('применение создаёт событие с сет-листом, неизвестные песни пропускает; отмена убирает', async () => {
    const { app, state } = mkApp();
    const r = extract('```melete-event\n[{"op":"event","title":"Служение","date":"2026-11-29","time":"10:00","songs":["a","zzz","b"],"tr":{"a":-2},"bpm":{"b":72}}]\n```', cfg);
    const res = await apply(app, r.proposals[0]);
    expect(res.ok).toBe(true);
    const ev = state.events.find((e) => !e.deleted);
    expect(ev.title).toBe('Служение');
    expect(ev.songs).toEqual(['a', 'b']);
    expect(ev.stage.a.tr).toBe(-2);
    expect(ev.stage.b.bpm).toBe(72);
    expect(new Date(ev.start).getHours()).toBe(10);
    expect(undo(app, res.undo)).toBe(true);
    expect(state.events.filter((e) => !e.deleted)).toHaveLength(0);
  });
  it('setlist: добавить, убрать и поменять порядок; отмена возвращает прежнее', async () => {
    const { app, state } = mkApp();
    const first = extract('```melete-event\n[{"op":"event","title":"С","date":"2026-11-29","songs":["a","b"]}]\n```', cfg);
    await apply(app, first.proposals[0]);
    const id = state.events[0].id;
    const r = extract('```melete-event\n[{"op":"setlist","ref":"' + id + '","songs":["c","b"],"add":["a"]}]\n```', cfg);
    expect(desc(r.proposals[0], state.songs)[0]).toContain('сет-лист');
    const res = await apply(app, r.proposals[0]);
    expect(state.events[0].songs).toEqual(['c', 'b', 'a']);
    undo(app, res.undo);
    expect(state.events[0].songs).toEqual(['a', 'b']);
  });
  it('контекст для модели: id событий и песни сет-листа', () => {
    const now = new Date(2026, 10, 28, 12).getTime();
    const txt = eventsContext({ songs: [{ id: 'a', title: 'Песня a' }], events: [{ id: 'e1', title: 'Служение', kind: 'concert', start: now + 86400000, songs: ['a'], stage: { a: { tr: -2 } } }] }, now);
    expect(txt).toContain('e1');
    expect(txt).toContain('Песня a [a] (-2)');
  });
  it('без права «План» запись событий блокируется', () => {
    const ro = normalize({ on: true, access: { plan: 'read', songs: 'write' } });
    const r = extract('```melete-event\n[{"op":"event","date":"2026-11-29"}]\n```', ro);
    expect(r.proposals[0].status).toBe('blocked');
  });
});
