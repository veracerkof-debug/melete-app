// Микшер: шина на каждый источник, громкость 0…1.5, выключение звука.
// Состояние — объект device.mix (как в прототипе: { metro, piano, drone, audio, theory, mode, mute }).
import { getContext, masterNode, reverbNode, directOut, spaceInput, rebuildSpaces } from './context.js';
import { createFxChain, normalizeFx, fxIsFlat } from './fx.js';
import { setPerf, resolvePerf, setEngine, ENGINES, VERBS, setVerb, defaultVerb, desktopApp, weakPC, setVerbAlgo, VERB_ALGOS } from './perf.js';

// Шины по контракту модуля. 'media' хранится в mix под ключом 'audio' (совместимость с прототипом)
// looper — лупер (слои и монитор), notes — табы и ноты (alphaTab играет своим звуком: шина зеркалит громкость и выключение в masterVolume)
export const BUSES = ['metro', 'piano', 'glider', 'drone', 'media', 'looper', 'notes', 'theory', 'vocal'];
const KEY = { metro: 'metro', piano: 'piano', glider: 'glider', drone: 'drone', media: 'audio', looper: 'looper', notes: 'notes', theory: 'theory', vocal: 'vocal' };
export const mixKey = (bus) => KEY[bus] || bus;

export const MIX_MAX = 1.5;

export function normalizeMix(mx) {
  if (mx.theory == null) mx.theory = 1;
  if (!mx.mute) mx.mute = {};
  if (!(mx.master >= 0 && mx.master <= 1)) mx.master = 1; // общая громкость (жест двумя пальцами вверх/вниз): множитель на все шины
  if (!mx.mode) mx.mode = 'smooth';
  if (!mx.v2) { mx.v2 = 1; if (mx.mode === 'bal') mx.mode = 'smooth'; } // 2026-10: надёжность важнее задержки — большой буфер по умолчанию
  // 2026-10-22: на компьютере большой буфер даёт ~0,1 с от нажатия до звука — играть с клавиатуры нельзя; процессор
  // там сильный, треска при среднем буфере нет. Телефон — как был
  if (!mx.v3) { mx.v3 = 1; if (desktopApp() && mx.mode === 'smooth' && !weakPC()) mx.mode = 'bal'; }
  // 2026-10-23: слабый компьютер (не больше 4 ядер) — средний буфер и свёртка перегружают поток даже в тишине: большой
  // буфер и лёгкая реверберация; выбрать другое можно в настройках звука
  if (!mx.v4) { mx.v4 = 1; if (desktopApp() && weakPC()) { if (mx.mode === 'bal') mx.mode = 'smooth'; if (mx.verb === 'conv') mx.verb = 'light'; } }
  if (!['full', 'eco'].includes(mx.perf)) mx.perf = 'full'; // режим качества (perf.js): по умолчанию полный
  if (!ENGINES.includes(mx.engine)) mx.engine = 'wl'; // движок воздушных голосов: worklet (по умолчанию) или узлы
  if (!VERBS.includes(mx.verb)) mx.verb = defaultVerb(); // реверберация: свёртка или лёгкая (телефон — лёгкая)
  if (!VERB_ALGOS.includes(mx.verbAlgo)) mx.verbAlgo = 'melete'; // звук пространств: свои или Airwindows (по выбору)
  if (!mx.fx || typeof mx.fx !== 'object') mx.fx = {}; // эффекты шин (fx.js): ключ — как у громкости
  return mx;
}

export function createMixer(mx, { onChange = () => {} } = {}) {
  normalizeMix(mx);
  setPerf(resolvePerf(mx.perf));
  setEngine(mx.engine);
  setVerb(mx.verb);
  setVerbAlgo(mx.verbAlgo);
  const nodes = {}, sends = {}, chains = {}, probes = {}, subs = new Set(), wets = {};
  let saveTm = 0;
  const saveLater = () => { clearTimeout(saveTm); saveTm = setTimeout(() => onChange(mx), 250); }; // правка эффектов — десятки раз в секунду при ведении точки

  // Местные уровни режима (сцена): только в памяти, в device.mix не пишутся — закрылся режим или упало приложение, общая громкость цела
  const ov = {};
  const value = (bus) => {
    const k = mixKey(bus);
    if (mx.mute[k]) return 0;
    if (ov[k] != null) return ov[k] * mx.master;
    const v = mx[k];
    return (v == null ? 1 : v) * mx.master;
  };

  const apply = () => {
    // плавно, чтобы не щёлкало
    Object.entries(nodes).forEach(([bus, g]) => g.gain.setTargetAtTime(value(bus), g.context.currentTime, 0.03));
    Object.entries(wets).forEach(([k, g]) => g.gain.setTargetAtTime(value(k.split(':')[0]), g.context.currentTime, 0.03));
    subs.forEach((fn) => fn(mx));
  };

  let metroPan = null;
  const mixer = {
    state: mx,
    // Громкость шины только для режима: override('drone', 0.6); null — снять и вернуться к общей. Выключение звука сильнее
    override(bus, v) { const k = mixKey(bus); if (v == null) delete ov[k]; else ov[k] = Math.max(0, Math.min(MIX_MAX, +v || 0)); apply(); },
    overridden: (bus) => ov[mixKey(bus)] != null,
    // Панорама клика метронома: −1 — только левое ухо (лупер, «клик в левом ухе»), 0 — середина
    setMetroPan(v) { mixer.bus('metro'); if (metroPan) metroPan.pan.setTargetAtTime(Math.max(-1, Math.min(1, +v || 0)), metroPan.context.currentTime, 0.02); },
    value,

    // GainNode шины. Клик метронома идёт мимо компрессора (минимальная задержка, как в прототипе)
    bus(name) {
      if (nodes[name]) return nodes[name];
      const c = getContext(mx.mode);
      if (!c) return null;
      const g = c.createGain();
      g.gain.value = value(name);
      // громкость → общие эффекты шины (эквалайзер, сжатие, задержка, хор; fx.js) → выход
      const fx = createFxChain(c, mixer.fx(name));
      g.connect(fx.input);
      chains[name] = fx;
      // клик — через свою панораму (создаётся раз): лупер может увести его в левое ухо, чтобы не мешал петле
      if (name === 'metro') { const pn = c.createStereoPanner ? c.createStereoPanner() : null; if (pn) { fx.output.connect(pn); directOut(pn); metroPan = pn; } else directOut(fx.output); }
      else fx.output.connect(masterNode());
      if (name === 'theory' || name === 'piano' || name === 'glider' || name === 'vocal') {
        const rv = reverbNode();
        if (rv) {
          const s = c.createGain();
          s.gain.value = name === 'theory' ? 0.3 : 0; // распевки (vocal) — сухое пианино, без зала (слово автора 14.11.2026)
          g.connect(s).connect(rv);
          sends[name] = s;
        }
      }
      return (nodes[name] = g);
    },

    // Выход шины после её эффектов — для отвода (лупер пишет звук инструмента слоем, span.js); null — звука нет
    out(name) { mixer.bus(name); return chains[name] ? chains[name].output : null; },

    // Пост-фейдерная точка посыла шины в пространство ('hall' — общая реверберация, 'cathedral', 'room', 'plate'):
    // узел с громкостью шины перед пространством. Голоса шлют свои посылы сюда (context.js: sendToHall(…, via)) —
    // ползунок и выключение шины глушат и хвост реверберации. null — контекста ещё нет
    wet(name, type = 'hall') {
      const k = name + ':' + type;
      if (wets[k]) return wets[k];
      const c = getContext(mx.mode), sp = c && (type === 'hall' ? reverbNode() : spaceInput(type));
      if (!sp) return null;
      const g = c.createGain();
      g.gain.value = value(name);
      g.connect(sp);
      return (wets[k] = g);
    },

    // Уровень посыла шины в реверберацию (пианино — из пресета)
    setReverb(name, level) {
      mixer.bus(name);
      if (sends[name]) sends[name].gain.setTargetAtTime(level, sends[name].context.currentTime, 0.02); // плавно: ручка зала слышна сразу, без щелчка
    },

    // Эффекты шины: настройки (полный вид) и правка — patch сливается, применяется к цепочке, сохраняется
    fx(bus) { const k = mixKey(bus); return (mx.fx[k] = normalizeFx(mx.fx[k])); },
    setFx(bus, patch) {
      const k = mixKey(bus), next = normalizeFx({ ...mixer.fx(bus), ...patch });
      mx.fx[k] = next;
      if (chains[bus]) chains[bus].set(next);
      subs.forEach((fn) => fn(mx));
      saveLater();
      return next;
    },
    fxActive: (bus) => !fxIsFlat(mixer.fx(bus)),
    // Сравнение «с эквалайзером / без» (держат кнопку в панели эффектов): те же узлы, параметры плавно уходят в ноль
    audition(bus, on) { mixer.bus(bus); if (chains[bus]) chains[bus].audition(on); },
    // Живой спектр шины для рисунка за кривой эквалайзера: AnalyserNode на выходе цепочки (только слушает, звук не меняет).
    // release() — отключить, когда панель закрыта. null — звука ещё нет
    spectrum(bus) {
      mixer.bus(bus);
      const ch = chains[bus];
      if (!ch) return null;
      const an = ch.output.context.createAnalyser();
      an.fftSize = 2048; an.smoothingTimeConstant = 0.82; an.minDecibels = -100; an.maxDecibels = -10;
      ch.output.connect(an);
      return { node: an, sampleRate: an.context.sampleRate, release() { try { ch.output.disconnect(an); } catch { /* */ } try { an.disconnect(); } catch { /* */ } } };
    },

    // Общая громкость 0…1: множитель на все шины; плавно, без щелчков (apply — setTargetAtTime); запоминается
    master: () => mx.master,
    setMaster(v) { mx.master = Math.max(0, Math.min(1, +v || 0)); apply(); saveLater(); },

    set(bus, v) {
      const k = mixKey(bus);
      mx[k] = Math.round(Math.max(0, Math.min(MIX_MAX, v)) * 100) / 100;
      if (mx.mute[k]) mx.mute[k] = false;
      apply();
      onChange(mx);
    },

    toggleMute(bus) {
      const k = mixKey(bus);
      mx.mute[k] = !mx.mute[k];
      apply();
      onChange(mx);
    },

    setPerf(level) { mx.perf = level; setPerf(resolvePerf(level)); rebuildSpaces(); onChange(mx); }, // голоса, пэды и звук пространств — сразу, буфер — при следующем запуске
    get perf() { return resolvePerf(mx.perf); },
    setEngine(e) { mx.engine = ENGINES.includes(e) ? e : 'wl'; setEngine(mx.engine); onChange(mx); }, // новые ноты — сразу
    get engine() { return mx.engine; },
    setVerb(v) { mx.verb = VERBS.includes(v) ? v : defaultVerb(); setVerb(mx.verb); rebuildSpaces(); onChange(mx); }, // сразу: пространства пересобираются
    get verb() { return mx.verb; },
    // звук пространств (Melete / Galactic / Verbity): сразу, пространства пересобираются
    setVerbAlgo(a) { mx.verbAlgo = VERB_ALGOS.includes(a) ? a : 'melete'; setVerbAlgo(mx.verbAlgo); rebuildSpaces(); onChange(mx); },
    get verbAlgo() { return mx.verbAlgo; },
    setMode(mode) {
      mx.mode = mode; // применится при следующем запуске (контекст уже создан)
      onChange(mx);
    },

    // Громкость для HTMLMediaElement / alphaTab, где больше 1 нельзя
    elementVolume: (bus) => Math.min(1, value(bus)),

    // Играет ли источник сейчас — для подсветки в шторке
    // (на шину могут смотреть несколько источников: медиатека и табы — обе на 'media')
    probe(bus, fn) { (probes[bus] ??= new Set()).add(fn); },
    isActive: (bus) => !!probes[bus] && [...probes[bus]].some((fn) => fn()),

    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
    apply,
  };
  return mixer;
}
