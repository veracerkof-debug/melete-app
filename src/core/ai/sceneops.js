// Сцены, сценарии и профили вывода от нейросети (слово автора 29.11.2026: «и сцены, чтобы он редактировал»). Блок ```melete-scene — массив правок:
// переименовать сцену, обновить её из ТЕКУЩИХ настроек, удалить; собрать сценарий из сцен по id и порядку, переименовать/удалить; включить сцену или
// сценарий (use) — только по «Применить» человека; профили вывода — переименовать и удалить. СОЗДАТЬ сцену или профиль нельзя: снимок берётся с живого
// состояния устройства, а профиль привязан к выходу. Сцены и профили лежат в device.* (на этом устройстве). Применение сцены — параметрами
// (core/scenes.js), узлы звука не создаются и не переподключаются. Обратимо: правка списков и «включить» откатываются. Без DOM.
import * as SC from '../scenes.js';
import * as PF from '../../audio/profiles.js';

export const SCENE_MAX = { ops: 20 };
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
const ref = (o) => (typeof o.ref === 'string' && o.ref ? o.ref.slice(0, 60) : null);
const ids = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x).slice(0, SC.SCENARIO_ITEMS_MAX) : null);

// Одна правка модели → очищенная или null
export function cleanSceneOp(o) {
  if (!o || typeof o !== 'object') return null;
  const r = ref(o);
  if (o.op === 'rename') return r && str(o.name, 40) ? { op: 'rename', ref: r, name: str(o.name, 40) } : null;
  if (o.op === 'update' || o.op === 'delete' || o.op === 'use' || o.op === 'scenariodel' || o.op === 'usescenario' || o.op === 'profiledel') return r ? { op: o.op, ref: r } : null;
  if (o.op === 'scenario') { const s = ids(o.scenes); return s && s.length ? { op: 'scenario', name: str(o.name, 40), scenes: s } : null; }
  if (o.op === 'scenarioedit') {
    if (!r) return null;
    const f = { op: 'scenarioedit', ref: r }, s = ids(o.scenes);
    if (str(o.name, 40)) f.name = str(o.name, 40);
    if (s) f.scenes = s;
    return f.name || f.scenes ? f : null;
  }
  if (o.op === 'profilerename') return r && str(o.name, 40) ? { op: 'profilerename', ref: r, name: str(o.name, 40) } : null;
  return null;
}

const copy = (x) => JSON.parse(JSON.stringify(x));
const sceneStore = (app) => (app.device.scenes = SC.normalize(app.device.scenes));
const profStore = (app) => (app.device.profiles = PF.normalize(app.device.profiles));

// Применить → { n, prev } | prev нужен для отката. Применение сцены (use) откатывается снимком настроек «до».
export function applySceneOps(app, ops) {
  const S = sceneStore(app), P = profStore(app);
  const before = { orderScenes: S.scenes.map((x) => x.id), orderScn: S.scenarios.map((x) => x.id), cur: S.cur, scn: S.scn, pos: S.pos, scenes: {}, scenarios: {}, profiles: {}, orderProf: P.list.map((x) => x.id), made: [] };
  const touchScene = (id) => { if (!(id in before.scenes)) { const x = S.scenes.find((q) => q.id === id); if (x) before.scenes[id] = copy(x); } };
  const touchScn = (id) => { if (!(id in before.scenarios)) { const x = S.scenarios.find((q) => q.id === id); if (x) before.scenarios[id] = copy(x); } };
  const touchProf = (id) => { if (!(id in before.profiles)) { const x = P.list.find((q) => q.id === id); if (x) before.profiles[id] = copy(x); } };
  let n = 0, snap = null;
  const liveScene = (id) => S.scenes.find((x) => x.id === id);
  for (const o of ops) {
    if (o.op === 'rename') { const x = liveScene(o.ref); if (!x) continue; touchScene(x.id); SC.renameScene(S, x.id, o.name); n++; }
    else if (o.op === 'update') { const x = liveScene(o.ref); if (!x) continue; touchScene(x.id); SC.updateScene(S, app, x.id); n++; }
    else if (o.op === 'delete') {
      const x = liveScene(o.ref); if (!x) continue;
      touchScene(x.id); S.scenarios.filter((c) => c.items.includes(x.id)).forEach((c) => touchScn(c.id));
      SC.removeScene(S, x.id); n++;
    } else if (o.op === 'scenario') {
      const items = o.scenes.filter((id) => liveScene(id)); if (!items.length) continue;
      const c = SC.addScenario(S, o.name); if (!c) continue;
      before.made.push(c.id); c.items = items.slice(0, SC.SCENARIO_ITEMS_MAX); n++;
    } else if (o.op === 'scenarioedit') {
      const c = S.scenarios.find((x) => x.id === o.ref); if (!c) continue;
      touchScn(c.id);
      if (o.name) c.name = o.name;
      if (o.scenes) { c.items = o.scenes.filter((id) => liveScene(id)); if (S.scn === c.id) S.pos = Math.min(S.pos, Math.max(0, c.items.length - 1)); }
      n++;
    } else if (o.op === 'scenariodel') {
      const c = S.scenarios.find((x) => x.id === o.ref); if (!c) continue;
      touchScn(c.id); SC.removeScenario(S, c.id); n++;
    } else if (o.op === 'use' || o.op === 'usescenario') {
      if (!snap) snap = SC.snapshot(app);
      const r = o.op === 'use' ? SC.useScene(S, app, o.ref) : SC.startScenario(S, app, o.ref);
      if (r) n++;
    } else if (o.op === 'profilerename') {
      const x = P.list.find((q) => q.id === o.ref); if (!x) continue; touchProf(x.id); PF.rename(P, x.id, o.name); n++;
    } else if (o.op === 'profiledel') {
      const x = P.list.find((q) => q.id === o.ref); if (!x) continue; touchProf(x.id); PF.remove(P, x.id); n++;
    }
  }
  return { n, prev: { ...before, snap } };
}

export function undoSceneOps(app, prev) {
  if (!prev) return false;
  const S = sceneStore(app), P = profStore(app);
  if (prev.snap) { try { SC.applySnapshot(app, prev.snap); } catch { /* настройки применятся при следующем открытии */ } }
  const back = (list, order, saved) => order.map((id) => (saved[id] ? saved[id] : list.find((x) => x.id === id))).filter(Boolean);
  S.scenes = back(S.scenes, prev.orderScenes, prev.scenes);
  S.scenarios = back(S.scenarios.filter((c) => !prev.made.includes(c.id)), prev.orderScn, prev.scenarios);
  P.list = back(P.list, prev.orderProf, prev.profiles);
  S.cur = S.scenes.some((x) => x.id === prev.cur) ? prev.cur : ''; S.scn = S.scenarios.some((x) => x.id === prev.scn) ? prev.scn : ''; S.pos = prev.pos || 0;
  return true;
}

// Строки для карточки
export function describeScenes(ops, app) {
  const S = (app && app.scenes) || { scenes: [], scenarios: [] }, P = (app && app.profiles) || { list: [] };
  const sc = (id) => { const x = (S.scenes || []).find((q) => q.id === id); return x ? x.name : '? ' + id; };
  const sn = (id) => { const x = (S.scenarios || []).find((q) => q.id === id); return x ? x.name : '? ' + id; };
  const pf = (id) => { const x = (P.list || []).find((q) => q.id === id); return x ? x.name : '? ' + id; };
  return ops.map((o) => {
    if (o.op === 'rename') return 'сцена «' + sc(o.ref) + '» → «' + o.name + '»';
    if (o.op === 'update') return 'сцена «' + sc(o.ref) + '»: обновить из текущих настроек';
    if (o.op === 'delete') return '− сцена «' + sc(o.ref) + '»';
    if (o.op === 'scenario') return '+ сценарий «' + (o.name || 'Сценарий') + '»: ' + o.scenes.map(sc).join(' → ');
    if (o.op === 'scenarioedit') return 'сценарий «' + sn(o.ref) + '»' + (o.name ? ' → «' + o.name + '»' : '') + (o.scenes ? ': ' + o.scenes.map(sc).join(' → ') : '');
    if (o.op === 'scenariodel') return '− сценарий «' + sn(o.ref) + '»';
    if (o.op === 'use') return '▶ включить сцену «' + sc(o.ref) + '»';
    if (o.op === 'usescenario') return '▶ запустить сценарий «' + sn(o.ref) + '»';
    if (o.op === 'profilerename') return 'профиль вывода «' + pf(o.ref) + '» → «' + o.name + '»';
    return '− профиль вывода «' + pf(o.ref) + '»';
  });
}

// Данные для модели: сцены, сценарии (по именам) и профили вывода — без самих снимков настроек
export function scenesContext(app) {
  const S = SC.normalize(app && app.scenes), P = PF.normalize(app && app.profiles);
  if (!S.scenes.length && !S.scenarios.length && !P.list.length) return 'СЦЕНЫ: сцен, сценариев и профилей вывода пока нет (создать сцену может только сам человек: она снимается с настроек устройства).';
  const nm = (id) => (S.scenes.find((x) => x.id === id) || {}).name || '?';
  const one = (v) => String(v == null ? '' : v).replace(/[\r\n|]+/g, ' ').trim();
  return 'СЦЕНЫ: id | название | текущая' + '\n' + (S.scenes.map((x) => [x.id, one(x.name), S.cur === x.id ? 'да' : ''].join(' | ')).join('\n') || '(нет)') +
    '\nСЦЕНАРИИ: id | название | сцены по порядку\n' + (S.scenarios.map((c) => [c.id, one(c.name), c.items.map((i) => one(nm(i)) + ' [' + i + ']').join(' → ')].join(' | ')).join('\n') || '(нет)') +
    '\nПРОФИЛИ ВЫВОДА: id | название | устройство\n' + (P.list.map((x) => [x.id, one(x.name), one(x.label)].join(' | ')).join('\n') || '(нет)');
}

export const SCENE_PROMPT = [
  '9) Сцены и сценарии звука (данные «СЦЕНЫ»): блок ```melete-scene с массивом правок; id — только из данных.',
  '{"op":"rename","ref":"<id сцены>","name":"…"}; {"op":"update","ref":"<id сцены>"} — перезаписать сцену ТЕКУЩИМИ настройками устройства; {"op":"delete","ref":"<id сцены>"}.',
  '{"op":"scenario","name":"…","scenes":["<id сцены>","<id>"]} — новый сценарий из сцен по порядку; {"op":"scenarioedit","ref":"<id сценария>","name":"…","scenes":[…]}; {"op":"scenariodel","ref":"<id сценария>"}.',
  '{"op":"use","ref":"<id сцены>"} — включить сцену; {"op":"usescenario","ref":"<id сценария>"} — запустить сценарий с первой сцены (настройки применятся сразу после «Применить»; «Отменить» вернёт прежние).',
  '{"op":"profilerename","ref":"<id профиля>","name":"…"}; {"op":"profiledel","ref":"<id профиля>"}. Создать новую сцену или профиль вывода ты не можешь — их снимает с устройства сам человек; скажи об этом словами.',
].join('\n');
