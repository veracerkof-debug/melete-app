// ИИ в блокноте (одобрено 16.12.2026): что видит модель, правки по блокам, отмена не трогает то, что человек правил после
import { describe, it, expect } from 'vitest';
import { cleanNoteOp, describeNotes, noteText } from '../src/core/ai/noteops.js';
import { extract, apply, undo } from '../src/core/ai/proposals.js';
import { buildContext, buildSystem } from '../src/core/ai/context.js';
import { answerQueries } from '../src/core/ai/queries.js';
import { ACCESS_PRESETS } from '../src/core/ai/config.js';

const cfg = (notes = 'write') => ({ access: { ...ACCESS_PRESETS.none, notes } });
const mk = () => {
  let t = 1000;
  const st = { songs: [{ id: 's1', title: 'Река' }], settings: { notebook: { gone: {}, pages: [
    { id: 'p1', title: 'Репетиция', createdAt: 1, updatedAt: 1, blocks: [{ id: 'b1', t: 'p', text: 'Играем [[s:s1|Река]]' }, { id: 'b2', t: 'li', text: 'вступление', d: 1 }, { id: 'b3', t: 'setlist', text: 'X', sl: 'e1', snap: { title: 'X', songs: [] } }] },
    { id: 'p2', title: 'Пустая', createdAt: 1, updatedAt: 1, blocks: [{ id: 'c1', t: 'p', text: '' }] }] } } };
  const app = { hooks: 0, store: { state: st, now: () => (t += 10), settingsChanged() {} }, notesAI() { app.hooks++; } };
  return { app, st, pg: (id) => st.settings.notebook.pages.find((p) => p.id === id) };
};
const reply = (ops) => 'Вот.\n```melete-note\n' + JSON.stringify(ops) + '\n```\nГотово';
const run = async (app, ops) => { const r = extract(reply(ops), cfg()); expect(r.proposals).toHaveLength(1); return apply(app, r.proposals[0]); };

describe('ИИ в блокноте', () => {
  it('очистка: чужие операции, удаление и пустое отбрасываются', () => {
    for (const o of [null, { op: 'delete', ref: 'p1' }, { op: 'add', ref: 'p1', md: ' ' }, { op: 'set', ref: 'p1', md: 'x' }, { op: 'page' }, { op: 'title', ref: 'p1', title: '' }]) expect(cleanNoteOp(o)).toBe(null);
  });
  it('без права на правку — блок заблокирован, без права на чтение — данных нет', () => {
    const { st } = mk();
    expect(extract(reply([{ op: 'title', ref: 'p1', title: 'Х' }]), cfg('read')).proposals[0].status).toBe('blocked');
    const d = { state: st.settings, focusNote: 'p1' };
    expect(buildContext(cfg('none'), d).text).toBe('');
    expect(answerQueries([{ q: 'note', id: 'p1' }], d, cfg('none'))).toContain('НЕТ ДОСТУПА');
    const tx = buildContext(cfg(), d).text; expect(tx).toContain('p2 | Пустая'); expect(tx).toContain('b1 | p | Играем [[Река]]'); expect(tx).not.toContain('s:s1');
    expect(buildSystem(cfg())).toContain('melete-note'); expect(buildSystem(cfg('read'))).not.toContain('melete-note');
  });
  it('дописать, заменить блок, вложенность, ссылка на песню по названию; отмена возвращает как было', async () => {
    const { app, st, pg } = mk(), was = JSON.stringify(pg('p1').blocks);
    const r = await run(app, [{ op: 'add', ref: 'p1', after: 'b1', md: '- [ ] Разобрать [[Река]]\n```chords\nAm F\n```' }, { op: 'set', ref: 'p1', block: 'b2', md: '- куплет' }]);
    expect(r.ok).toBe(true); expect(app.hooks).toBe(1);
    const B = pg('p1').blocks; expect(B.map((b) => b.t)).toEqual(['p', 'todo', 'chords', 'li', 'setlist']);
    expect(B[1].text).toContain('[[s:s1|Река]]'); expect(B[2].text).toBe('Am F'); expect(B[3].text).toBe('куплет');
    expect(undo(app, r.undo)).toBe(true); expect(JSON.stringify(pg('p1').blocks)).toBe(was); expect(st.settings.notebook.pages).toHaveLength(2);
  });
  it('живой сет-лист не заменяется, пропавший блок — правка пропускается', async () => {
    const { app } = mk();
    expect((await run(app, [{ op: 'set', ref: 'p1', block: 'b3', md: 'x' }, { op: 'add', ref: 'p1', after: 'нет', md: 'x' }])).ok).toBe(false);
  });
  it('заголовок «#» в начале куска не теряется; пустая страница заполняется без пустого абзаца', async () => {
    const { app, pg } = mk();
    await run(app, [{ op: 'add', ref: 'p2', md: '# План\nтекст' }]);
    expect(pg('p2').blocks.map((b) => [b.t, b.text])).toEqual([['h', 'План'], ['p', 'текст']]);
  });
  it('новая страница: отмена убирает её, но не ту, что человек уже правил', async () => {
    const { app, st, pg } = mk(), P = st.settings.notebook;
    let r = await run(app, [{ op: 'page', title: 'План', md: '# План\n1. гаммы', parent: 'p1' }]);
    const n = P.pages.find((p) => p.title === 'План'); expect(n.parent).toBe('p1'); expect(n.blocks.map((b) => b.t)).toEqual(['ol']);
    expect(undo(app, r.undo)).toBe(true); expect(P.pages).toHaveLength(2);
    r = await run(app, [{ op: 'page', title: 'Ещё', md: 'а' }, { op: 'title', ref: 'p1', title: 'Новое' }]);
    P.pages.forEach((p) => { p.updatedAt++; }); // человек правил после
    expect(undo(app, r.undo)).toBe(false); expect(pg('p1').title).toBe('Новое'); expect(P.pages).toHaveLength(3);
  });
  it('карточка показывает, что изменится; ``` внутри текста не обрывает блок', () => {
    const { st } = mk(), r = extract(reply([{ op: 'set', ref: 'p1', block: 'b2', md: '```chords\nAm\n```' }]), cfg());
    expect(r.proposals[0].status).toBe('pending'); expect(r.text).toBe('Вот.\n\nГотово');
    expect(describeNotes(r.proposals[0].ops, st.settings)[0]).toContain('«Репетиция»: «вступление» → «');
    expect(noteText(st.settings.notebook, 'нет')).toContain('нет');
  });
});
