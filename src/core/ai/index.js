// Точка входа чата с нейросетью (app.ai): настройки, готовность, сессия чата. Только Android (нативный HTTP), в веб-версии
// функции нет (правило 13: скрыта). Всё подгружается по требованию; в звуковой тракт не входит.
import { load, save, wipe, ready, checkUrl, KEY, newAgent, AGENTS_MAX } from './config.js';
import { aiAvail, post as netPost, get as netGet } from './transport.js';
import { fromFile, fromUrl, shrinkImage } from './attach.js';
import { entries, logText, log } from '../log.js';
import { count as dCount, time as dTime } from '../diag.js';
import { statOf, kindOfStatus, kindOfError, configSteps, verdict, slowWhy, reportOf, STATS_MAX, SLOW_TOKENS } from './netdiag.js';
import { selfDiagText, aiSection } from './selfdiag.js';
import { getLang, mascotGender } from '../../i18n/index.js';

const NAMES = { m: { ru: 'Мелетий', en: 'Meletius', uz: 'Meletiy' }, f: { ru: 'Мелета', en: 'Meleta', uz: 'Meleta' } };
export const mascotName = (lang = getLang()) => (NAMES[mascotGender()] || NAMES.f)[lang] || 'Melete';

// Чаты (слово автора 27.11.2026: «разные задачи — разные чаты»): список {cur, list:[{id,title,agent,at}]} в melete.ai.chats, история каждого — в
// melete.ai.chat.<id> (первый чат 'main' — прежний ключ melete.ai.chat). Вне копий и синхронизации, как и настройки
const CHATS_KEY = KEY + '.chats', CHATS_MAX = 40;
const chatKey = (id) => (id === 'main' ? KEY + '.chat' : KEY + '.chat.' + id);
const readChats = () => { try { const j = JSON.parse(localStorage.getItem(CHATS_KEY)); if (j && Array.isArray(j.list) && j.list.length) return { cur: j.list.some((x) => x.id === j.cur) ? j.cur : j.list[0].id, list: j.list.slice(0, CHATS_MAX) }; } catch { /* */ } return { cur: 'main', list: [{ id: 'main', title: '', agent: '', at: Date.now() }] }; };
const STATS_KEY = 'melete.ai.stats'; // замеры запросов — рядом с настройками, вне копий и синхронизации
const readStats = () => { try { const j = JSON.parse(localStorage.getItem(STATS_KEY)); return Array.isArray(j) ? j.slice(-STATS_MAX) : []; } catch { return []; } };
const hostOf = (u) => { try { return new URL(u).host; } catch { return ''; } };

export function createAi(app, { avail = aiAvail, post = netPost } = {}) {
  // сессия чата со всеми разборами правок — не в стартовой загрузке (28.12.2026): грузится при открытии чата и проверке связи
  let createChat = null, buildRequest = null, parseResponse = null;
  const loadChat = async () => {
    if (createChat) return;
    const [c, e, p] = await Promise.all([import('./chat.js'), import('./eventops.js'), import('./provider.js')]);
    ({ buildRequest, parseResponse } = p);
    e.setEventsSource(() => (app.store.state.events || []).filter((x) => !x.deleted));
    createChat = c.createChat;
  };
  const sessions = new Map(); let over = { avail: null, post: null, get: null }, stats = readStats(), lastDiag = null, chats = readChats();
  const saveChats = () => { try { localStorage.setItem(CHATS_KEY, JSON.stringify(chats)); } catch { /* */ } };
  // Каждый запрос к модели меряется: время, размер (токены), причина отказа → память чата, журнал [ai], счётчики самоанализа
  const record = (s) => {
    stats = [...stats, s].slice(-STATS_MAX);
    try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch { /* места нет — замеры только в памяти */ }
    try { dTime('ai.req', s.ms); if (s.kind !== 'ok') dCount('ai.err.' + s.kind); log('ai', (s.kind === 'ok' ? 'ответ ' : 'отказ ' + s.kind + ' ') + (s.status || '') + ', ' + (s.ms / 1000).toFixed(1) + ' с, ≈' + s.tok + ' токенов, ' + s.host, s.kind === 'ok' ? 'i' : 'w'); } catch { /* журнал не должен ломать запрос */ }
  };
  const timed = async (req) => {
    const t0 = performance.now(), tok = Math.ceil(JSON.stringify(req.body || '').length / 3.5), host = hostOf(req.url);
    try { const r = await (over.post || post)(req); record(statOf({ t: Date.now(), ms: performance.now() - t0, tok, status: r.status, host })); return r; }
    catch (e) { const kind = (e && e.kind) || kindOfError(e && e.message); record(statOf({ t: Date.now(), ms: performance.now() - t0, tok, kind, host })); throw e; }
  };
  const api = {
    get avail() { return over.avail != null ? over.avail : avail(); },
    cfg: () => load(),
    // правка подключения (format/url/model/key) идёт в выбранного агента; остальное — общие настройки
    save(patch) {
      const cur = load(), p = { ...patch }, conn = ['format', 'url', 'model', 'key', 'name'].filter((k) => k in p);
      const agents = conn.length ? cur.agents.map((a) => (a.id === cur.agent ? { ...a, ...Object.fromEntries(conn.map((k) => [k, p[k]])) } : a)) : cur.agents;
      save({ ...cur, ...p, agents, access: { ...cur.access, ...(patch && patch.access) } }); return load();
    },
    // ----- агенты -----
    agents: () => load().agents,
    addAgent(o = {}) { const c = load(); if (c.agents.length >= AGENTS_MAX) return null; const a = newAgent({ format: c.format, ...o }); save({ ...c, agents: [...c.agents, a], agent: a.id }); return a.id; },
    selectAgent(id) { const c = load(); if (!c.agents.some((a) => a.id === id)) return false; save({ ...c, agent: id }); const m = chats.list.find((x) => x.id === chats.cur); if (m) { m.agent = id; saveChats(); } return true; },
    removeAgent(id) { const c = load(); if (c.agents.length < 2) return false; const agents = c.agents.filter((a) => a.id !== id); save({ ...c, agents, agent: c.agent === id ? agents[0].id : c.agent }); chats.list.forEach((x) => { if (x.agent === id) x.agent = ''; }); saveChats(); return true; },
    // ----- чаты -----
    chats: () => chats.list.slice().sort((a, b) => b.at - a.at), get chatId() { return chats.cur; },
    newChat() {
      const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4);
      chats.list.unshift({ id, title: '', agent: load().agent, at: Date.now() }); chats.list = chats.list.slice(0, CHATS_MAX); chats.cur = id; saveChats(); return id;
    },
    useChat(id) { const m = chats.list.find((x) => x.id === id); if (!m) return false; chats.cur = id; saveChats(); if (m.agent && load().agents.some((a) => a.id === m.agent)) save({ ...load(), agent: m.agent }); return true; },
    renameChat(id, title) { const m = chats.list.find((x) => x.id === id); if (!m) return false; m.title = String(title || '').trim().slice(0, 60); saveChats(); return true; },
    deleteChat(id) {
      if (!chats.list.some((x) => x.id === id)) return false;
      try { localStorage.removeItem(chatKey(id)); } catch { /* */ } sessions.delete(id);
      chats.list = chats.list.filter((x) => x.id !== id);
      if (!chats.list.length) chats.list = [{ id: 'c' + Date.now().toString(36), title: '', agent: load().agent, at: Date.now() }];
      if (chats.cur === id) api.useChat(chats.list[0].id);
      saveChats(); return true;
    },
    ready: () => api.avail && ready(load()),
    // быстрая проверка связи: одно короткое сообщение без данных человека
    async ping() {
      const c = load(); if (!checkUrl(c.url).ok) return { ok: false, kind: 'config' };
      try { await loadChat(); const r = await timed(buildRequest(c, { system: 'Ответь одним словом.', messages: [{ role: 'user', content: 'Привет' }] })); return parseResponse(c, r.status, r.data); }
      catch (e) { return { ok: false, kind: (e && e.kind) || 'net', message: String((e && e.message) || '').slice(0, 120) }; }
    },
    // Подробная проверка: настройки → пробный запрос с замером → размер обычного запроса → история; для каждого шага — причина и что делать
    async diagnose() {
      const c = load(), steps = configSteps(c, checkUrl(c.url).ok);
      let ms = 0;
      if (steps.every((s) => s.st === 'ok')) {
        const t0 = performance.now(), r = await api.ping(); ms = performance.now() - t0;
        if (!r.ok) steps.push({ id: 'req', st: 'fail', info: 'req.fail', kind: r.kind, vars: { msg: r.message || '' } });
        else steps.push(ms > 8000 ? { id: 'req', st: 'warn', info: 'req.slow', kind: 'timeout', vars: { s: (ms / 1000).toFixed(1) } } : { id: 'req', st: 'ok', info: 'req.ok', vars: { s: (ms / 1000).toFixed(1) } });
        try { await loadChat(); const tk = api.chat().preview().tokens; steps.push(tk > SLOW_TOKENS ? { id: 'ctx', st: 'warn', info: 'ctx.big', kind: 'big', vars: { n: tk } } : { id: 'ctx', st: 'ok', info: 'ctx.ok', vars: { n: tk } }); } catch { /* без размера */ }
        const hist = stats.filter((x) => x.kind === 'ok').slice(-5), slow = hist.map((x) => slowWhy(x)).find(Boolean);
        if (slow) steps.push({ id: 'hist', st: 'warn', info: 'hist.slow', kind: slow, vars: { s: (Math.max(...hist.map((x) => x.ms)) / 1000).toFixed(0) } });
      }
      const v = verdict(steps);
      lastDiag = { t: Date.now(), ok: v.ok, kind: v.kind, steps, ms: Math.round(ms) };
      return { ...lastDiag, format: c.format, model: c.model, host: hostOf(c.url), stats: stats.slice(), text: (tr) => reportOf({ format: c.format, model: c.model, host: hostOf(c.url), steps, stats }, tr) };
    },
    stats: () => stats.slice(),
    lastDiag: () => lastDiag,
    // сводка для отчёта о проблеме: без ключа и текстов
    reportSection: () => (load().on ? aiSection(stats, lastDiag) : ''),
    loadChat, // до chat(): await app.ai.loadChat()
    chat() {
      const id = chats.cur;
      if (!sessions.has(id)) { const s = createChat({ sk: chatKey(id),
        app, cfg: () => load(), post: (req) => timed(req), mascot: () => mascotName(), lang: () => getLang(),
        data: () => ({ events: app.store.state.events || [], state: app.store.state.settings, focusNote: (app.aiFocus && app.aiFocus.note) || '', focusRec: (app.aiFocus && app.aiFocus.rec && app.files && app.files.get(app.aiFocus.rec)) || null, focusParts: (app.aiFocus && app.aiFocus.rec && app.files ? app.files.list('audio').filter((r) => r.stem && r.stem.src === app.aiFocus.rec).map((r) => r.stem.part) : []), studio: (app.studioAI && app.studioAI.project()) || null, projects: (app.store.state.projects || []), songs: app.store.state.songs || [], recs: app.files ? app.files.list('audio').filter((r) => !r.stem && !r.dn && !r.show && !r.dict) : [], used: ((app.device && app.device.audio) || {}).used || {}, show: (app.device && app.device.show) || null, scenes: (app.device && app.device.scenes) || null, profiles: (app.device && app.device.profiles) || null, sessions: app.store.sessions(), goalMin: app.store.state.settings.goalMin || 0, logText: logText(entries().filter((e) => e[1] !== 'i')), now: Date.now(), diag: () => selfDiagText(app, stats, lastDiag) }),
      }); s.subscribe(() => { const m = chats.list.find((x) => x.id === id); if (!m) return; const msgs = s.messages, u = msgs.find((x) => x.role === 'user'); if (!m.title && u) m.title = String(u.text).replace(/\s+/g, ' ').slice(0, 40); if (msgs.length) m.at = msgs[msgs.length - 1].at || Date.now(); saveChats(); }); sessions.set(id, s); }
      return sessions.get(id);
    },
    // Вложения: файл с телефона (текст, PDF, DOCX, HTML, картинка) и ссылка; ссылку приложение открывает само — только по нажатию и если это включено
    async attachFile(file) {
      if (!load().attach.files) throw Object.assign(new Error('off'), { kind: 'off' });
      return fromFile(file, { pdfText: async (u8) => (await import('./pdftext.js')).pdfText(u8), shrink: shrinkImage });
    },
    async attachUrl(url) {
      if (!load().attach.links) throw Object.assign(new Error('off'), { kind: 'off' });
      return fromUrl(url, over.get || netGet);
    },
    wipe() { chats.list.forEach((x) => { try { localStorage.removeItem(chatKey(x.id)); } catch { /* */ } }); try { localStorage.removeItem(CHATS_KEY); } catch { /* */ } wipe(); sessions.clear(); chats = readChats(); },
  };
  // только для проверок в браузере (vite dev, как window.__melete): подменить доступность и сеть
  if (import.meta.env && import.meta.env.DEV) api.__test = (o) => { over = { avail: null, post: null, get: null, ...o }; sessions.clear(); };
  return api;
}
