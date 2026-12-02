// «Жидкое стекло» — общее чистое для движка, касания и органов управления (liquidglass.js, glasstouch.js, glasscontrols.js).
// Без обращений к документу: проверяется юнит-тестами (tests/glassutil.test.js). Цель — стекло ничего не делает на каждое
// изменение страницы: наблюдатели просыпаются только от записей, где что-то из нужного, а не от собственных вставок стекла.

// Служебные элементы самого стекла: их вставка и удаление — не повод пересчитывать что-либо
const DECOR = /(?:^|\s)(?:gl-glow|gl-lens|glpill)(?:\s|$)/;
export const isDecor = (n) => !!n && n.nodeType === 1 && typeof n.className === 'string' && DECOR.test(n.className);

// Элемент n сам подходит под селектор sel или содержит подходящий (n.matches / n.querySelector — как у Element)
export function hitsSelector(n, sel) {
  if (!n || n.nodeType !== 1 || isDecor(n)) return false;
  try {
    if (typeof n.matches === 'function' && n.matches(sel)) return true;
    return typeof n.querySelector === 'function' && !!n.querySelector(sel);
  } catch { return false; }
}

// Есть ли среди записей MutationObserver хоть одна «по делу».
//   sel — добавленные или удалённые элементы, подходящие под селектор (сами или внутри);
//   inside — запись внутри нужного места: childList у цели, для которой inside(target) истинно (например, цель внутри .seg);
//   attr — запись об атрибуте, для которой attr(record) истинно.
// Вставки и удаления служебных элементов стекла (isDecor) не считаются.
export function relevantRecords(records, { sel = '', inside = null, attr = null } = {}) {
  for (const m of records) {
    if (m.type === 'attributes') { if (attr && attr(m)) return true; continue; }
    if (m.type !== 'childList') continue;
    const nodes = [...(m.addedNodes || []), ...(m.removedNodes || [])].filter((n) => n.nodeType === 1 && !isDecor(n));
    if (!nodes.length) continue;
    if (inside && inside(m.target)) return true;
    if (sel && nodes.some((n) => hitsSelector(n, sel))) return true;
  }
  return false;
}

// Один вызов в кадр: run() запрашивает fn на ближайший кадр (повторные вызовы до кадра схлопываются), cancel() отменяет
export function frameOnce(fn, raf = (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null), caf = (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null)) {
  let id = 0;
  return {
    run() { if (id || !raf) return; id = raf((t) => { id = 0; fn(t); }); },
    cancel() { if (id && caf) caf(id); id = 0; },
    get pending() { return !!id; },
  };
}

// Кэш с вытеснением давнего (LRU): get освежает ключ; trim(max, busy) убирает самые давние, кроме занятых busy(value);
// onDrop(value) — освободить (убрать узел фильтра). Для карт преломления: ключ — размер и радиус
export function lruCache() {
  const m = new Map();
  return {
    get(k) { if (!m.has(k)) return undefined; const v = m.get(k); m.delete(k); m.set(k, v); return v; },
    set(k, v) { m.delete(k); m.set(k, v); },
    delete(k) { return m.delete(k); },
    has: (k) => m.has(k),
    get size() { return m.size; },
    values: () => [...m.values()],
    trim(max, busy = () => false, onDrop = () => {}) {
      const out = [];
      for (const [k, v] of [...m]) {
        if (m.size <= max) break;
        if (busy(v)) continue; // занятый пропускаем, но дальше чистим — иначе один занятый держал бы весь хвост
        m.delete(k); onDrop(v); out.push(k);
      }
      return out;
    },
    clear(onDrop = () => {}) { m.forEach((v) => onDrop(v)); m.clear(); },
  };
}

// Допустимая медиана кадра для авто-отката преломления (мс). ref — самые быстрые кадры ≈ частота экрана.
// ≥ 85 Гц (ref < 12 мс): 1.6 × ref (на 120 Гц ≈ 13 мс — кадр, пропустивший частоту, уже заметен), но не выше 24 мс.
// Иначе (60 Гц, экономия 30–48 Гц): не ниже 24 мс и 1.6 × ref, чтобы на медленном экране откат не срабатывал ложно.
// На экране 120 Гц порог НЕ строже 20 мс (50 кадров/с): телефон, не державший 120, но дающий 60–80, не лагает; прежний порог 13 мс ложно выключал преломление (02.12.2026)
export const frameLimit = (ref) => (ref < 12 ? 20 : Math.max(24, ref * 1.6));

// ---------- Преломление 2: класс устройства, бюджет, размеры фаски (чистое, проверяется tests/glassutil.test.js) ----------
// Класс устройства: weak — преломление выключено совсем (html.lite, память ≤ 2 ГБ, ≤ 2 ядер); high — разрешена хроматическая
// аберрация на крупных панелях (≥ 8 ядер, память ≥ 4 ГБ или не сообщается); иначе normal. Почему не строже (02.12.2026, «не вижу»):
// Chrome округляет deviceMemory вниз до степени двойки и отдаёт ≤ 8, поэтому телефон на 6 ГБ сообщает 4, а на 3 ГБ — 2;
// порог «≤ 4» отсекал почти все современные телефоны. Сомнение — в пользу «включить»: страхует откат по кадрам.
export function weakReason({ mem = 0, cores = 0, lite = false } = {}) {
  if (lite) return 'экономия (html.lite)';
  if (mem && mem <= 2) return 'память ' + mem + ' ГБ (≤ 2)';
  if (cores && cores <= 2) return 'ядер ' + cores + ' (≤ 2)';
  return '';
}
export function deviceClass(d = {}) {
  if (weakReason(d)) return 'weak';
  const { mem = 0, cores = 0 } = d;
  if (cores >= 8 && (!mem || mem >= 4)) return 'high';
  return 'normal';
}
// Бюджет одновременных линз. level — ступень отката: 0 всё, 1 только панели (малые сняты), 2 ничего
export const LG_BIG = 5, LG_SMALL = 10, BIG_AREA = 25000;
export function budgetFor(cls, level = 0) {
  if (cls === 'weak' || level >= 2) return { big: 0, small: 0 };
  return { big: LG_BIG, small: level >= 1 ? 0 : LG_SMALL };
}
export const nextLevel = (level) => Math.min(2, level + 1);
// Выбор целей. items: {id, big (панель/крупное), order (приоритет селектора), dist (до «центра внимания»), keep (уже линза)};
// крупные: уже включённые, потом по order и dist; малые: уже включённые, потом по dist. Возвращает id в порядке выбора
export function pickTargets(items, budget) {
  const cmp = (a, b) => (b.keep ? 1 : 0) - (a.keep ? 1 : 0) || (a.order || 0) - (b.order || 0) || a.dist - b.dist;
  const big = items.filter((i) => i.big).sort(cmp).slice(0, budget.big);
  const small = items.filter((i) => !i.big).sort((a, b) => (b.keep ? 1 : 0) - (a.keep ? 1 : 0) || a.dist - b.dist).slice(0, budget.small);
  return [...big, ...small].map((i) => i.id);
}
// Список, а не отдельные кнопки: у родителя слишком много одинаковых детей — такие не преломляем
export const listLike = (sameSiblings, max = 8) => sameSiblings > max;
// Прозрачность из вычисленного цвета: rgba(r,g,b,a), rgb(...) или color(srgb r g b / a); «transparent» — 0
export function alphaOf(c) {
  if (!c || c === 'transparent') return 0;
  const m = /\/\s*([\d.]+)(%?)\s*\)/.exec(c);
  if (m) return Math.min(1, +m[1] / (m[2] ? 100 : 1));
  const r = /^rgba\(\s*[^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/.exec(c);
  return r ? Math.min(1, +r[1]) : 1;
}
// Сила преломления (settings.glassRefStrength). Образец — папки и центр управления Honor MagicOS (02.12.2026, docs/glass/05-references.md):
// внутри почти чистое стекло, вся «жидкость» — узкая полоса у кромки (фаска): малые 8–12 px, крупные 14–20 px, где фон «сгибается»:
// смещение внутрь A(t) = пик · (1 − t)^gamma (t — глубина от кромки в долях фаски). Пик (peakS/peakB — доля фаски) выбран так, что
// у кромки фон берётся из глубины A > 0 и ход выборки не монотонен: участок складывается и зеркально переворачивается, как у толстого стекла.
// spec — множитель бликов кромки. soft — слабее, strong — по умолчанию.
export const REF_STRENGTHS = ['soft', 'normal', 'strong'];
export const normStrength = (v) => (REF_STRENGTHS.includes(v) ? v : 'normal');
// «Преломление 4: по лаборатории» (02.12.2026, docs/glass/lab/README.md): кромка A·(1−t)^gamma, A = peak × фаска (strong: 2.0 у крупных, 1.6 у малых),
// фаска = min(26 | 18, 0.42 × меньшая сторона) на strong; линза тела — смещение к центру body·0.075·r по всему телу; milk — молочность
// интерьера (белая заливка, доля альфы, в «Прозрачном» 7 %), fres — доля Френеля. Все числа масштабируются силой.
export const BODY_K = 0.075, MILK = 0.07, FRESNEL_P = 2.6;
const SP = {
  soft:   { small: [6, 10, 0.3],   big: [8, 16, 0.3],   peakS: 0.7, peakB: 0.7, spec: 0.7,  gamma: 2.6, body: 0.4 },
  normal: { small: [7, 14, 0.36],  big: [10, 21, 0.36], peakS: 1.2, peakB: 1.3, spec: 0.85, gamma: 2.4, body: 0.7 },
  strong: { small: [8, 18, 0.42],  big: [10, 26, 0.42], peakS: 1.6, peakB: 2.0, spec: 1,    gamma: 2.2, body: 1 },
};
export const strengthParams = (s) => SP[normStrength(s)];
// Размер фаски (px) и сила смещения на краю. big — панель или крупное
export function bezelFor(w, h, big, s = 'strong') {
  const m = Math.min(w, h), [lo, hi, k] = strengthParams(s)[big ? 'big' : 'small'];
  const b = Math.max(lo, Math.min(hi, Math.round(m * k)));
  return Math.max(4, Math.min(b, Math.floor(m / 2) - 1));
}
export const peakFor = (bezel, big, s = 'strong') => { const p = strengthParams(s); return Math.round(bezel * (big ? p.peakB : p.peakS) * 10) / 10; };
// Профили (чистые): сгиб кромки (t — глубина в долях фаски), Френель (кромка ярче), линза тела (доля от 0.075·r)
export const foldAt = (t, gamma) => Math.pow(Math.max(0, 1 - t), gamma);
export const fresnelAt = (t) => Math.pow(Math.max(0, 1 - t), FRESNEL_P);
// Линза тела: сила × (малые мягче: на r < 32 «пузырь»), «Матовое» — вполовину (размытие 24 px её всё равно прячет)
export const bodyFor = (big, s = 'strong', frost = false) => BODY_K * strengthParams(s).body * (big ? 1 : 0.7) * (frost ? 0.6 : 1);
// Молочность центра: «Прозрачное» — белая заливка 7 %, «Матовое» — 4 % (там и так 24 px размытия и своя заливка)
export const milkFor = (frost = false) => (frost ? 0.04 : MILK);
// Масштаб карт: 2× на экранах с плотностью ≥ 1.5 (без ступенек на радиусах), иначе 1×; крупные (> 60 000 px²) — всегда 1×:
// у них кромка и так мягкая, а цена карты растёт с площадью (02.12.2026, журнал Honor: 388x284 в 2× — 187 мс подряд)
export const BIG_MAP_AREA = 60000;
export const mapScale = (dpr = 1, area = 0) => (dpr >= 1.5 && !(area > BIG_MAP_AREA) ? 2 : 1);
export const lgKey = (w, h, r, big, ca, s = 'strong', frost = false) => w + 'x' + h + 'r' + r + (big ? 'B' : 's') + (ca ? 'c' : '') + { soft: 'w', normal: 'n', strong: 'g' }[normStrength(s)] + (frost ? 'f' : '');

// ---------- Преломление 5: карты без заморозки кадров, кэш между запусками, умный откат (чистое, tests/glassutil.test.js) ----------
// Карты (дорогое) строятся по КРУПНОЙ сетке размеров и кэшируются; фильтр (дешёвый: строка с адресом карты) — по точному размеру
// элемента (шаг 4), карта растягивается в нём (preserveAspectRatio=none, ≤ 4 % — кромка не смещается заметно). Так десятки
// близких размеров карточек делят несколько карт. Версия алгоритма — в ключе: смена параметров или формул сбрасывает кэш.
export const MAP_VER = 5;
export const mapStep = (v) => (v <= 96 ? 4 : v <= 200 ? 8 : 16);
export const mapDim = (v) => Math.max(8, Math.round(v / mapStep(v)) * mapStep(v));
export const mapRadius = (r, mw, mh) => Math.max(0, Math.min(Math.floor(Math.min(mw, mh) / 2), r < 32 ? Math.round(r / 4) * 4 : Math.round(r / 8) * 8));
// Ключ карты (без аберрации: она — в фильтре, карта одна на оба случая): версия, размер, радиус, крупная, сила, матовое, масштаб
export const mapKey = (mw, mh, mr, big, s = 'strong', frost = false, S = 2) => 'v' + MAP_VER + ':' + mw + 'x' + mh + 'r' + mr + (big ? 'B' : 's') + { soft: 'w', normal: 'n', strong: 'g' }[normStrength(s)] + (frost ? 'f' : '') + '@' + S;
export const mapKeyVer = (k) => { const m = /^v(\d+):/.exec(k || ''); return m ? +m[1] : 0; };
// Хранилище между запусками: что удалить, чтобы уложиться в maxBytes. entries — [{k, bytes, t}]; старые версии — первыми, потом давние
export const STORE_MAX = 12 * 1024 * 1024;
export function storePlan(entries, maxBytes = STORE_MAX) {
  const out = [], rest = [];
  for (const e of entries) (mapKeyVer(e.k) === MAP_VER ? rest : out).push(e.k);
  const keep = entries.filter((e) => mapKeyVer(e.k) === MAP_VER).sort((a, b) => b.t - a.t); // свежие первыми
  let sum = 0;
  for (const e of keep) { sum += e.bytes || 0; if (sum > maxBytes) out.push(e.k); }
  return out;
}

// Авто-откат по кадрам (Honor, 02.12.2026: сами карты и нагрузка после запуска приложения были приняты за «телефон не тянет»).
export const GUARD = { win: 3000, anomMs: 250, anomMax: 3, minAge: 6000, noTouchAge: 15000, calmAfterBuild: 1500, deferMs: 30000, deferMax: 6, minFrames: 20, retryMs: 150000, idleMs: 20000 };
// Можно ли начинать окно измерения: прошло ≥ 6 с с запуска, было касание/прокрутка (или ≥ 15 с), карты не строятся и не строились 1.5 с, стекло уже что-то показывает
export function guardReady({ age = 0, touched = false, building = false, sinceBuild = Infinity, active = 0 } = {}) {
  return age >= GUARD.minAge && (touched || age >= GUARD.noTouchAge) && !building && sinceBuild >= GUARD.calmAfterBuild && active > 0;
}
// Оценка окна (кадры в мс): кадры длиннее 250 мс — «аномалии запуска», считаются отдельно и в медиану не входят;
// их ≥ 3 — это нагрузка приложения, а не стекло: ‘defer’ (измерение переносится на 30 с). Иначе медиана против порога: ‘bad’ / ‘ok’; мало кадров — ‘few’
export function judgeWindow(frames, limitOf = frameLimit) {
  const ok = frames.filter((f) => f <= GUARD.anomMs), anom = frames.length - ok.length;
  const s = ok.slice().sort((a, b) => a - b), med = s[s.length >> 1] || 0, ref = s[Math.floor(s.length * 0.1)] || 16.7, limit = limitOf(ref);
  const kind = anom >= GUARD.anomMax ? 'defer' : ok.length < GUARD.minFrames ? 'few' : med > limit ? 'bad' : 'ok';
  return { kind, med, ref, limit, anom, n: ok.length };
}
// Вердикт по ряду окон: плохо — только при ДВУХ плохих подряд. badRun — число плохих подряд до этого окна.
// Возвращает { badRun, action }: pass (всё в норме), again (одно плохое — меряем ещё раз сразу), fail (два подряд), defer (+30 с), redo (мало кадров)
export function guardStep(badRun, kind) {
  if (kind === 'ok') return { badRun: 0, action: 'pass' };
  if (kind === 'defer') return { badRun: 0, action: 'defer' };
  if (kind === 'few') return { badRun, action: 'redo' };
  return badRun + 1 >= 2 ? { badRun: 0, action: 'fail' } : { badRun: badRun + 1, action: 'again' };
}
// Повторная попытка после полного отката: один раз, через ≥ 2.5 мин после отката и ≥ 20 с без касаний
export function retryDue({ failedAt = 0, now = 0, lastInput = 0, retried = false } = {}) {
  return !retried && now - failedAt >= GUARD.retryMs && now - lastInput >= GUARD.idleMs;
}

// «Неподвижный» элемент (Стекло 8): сам или предок — position fixed/sticky, и между ним и окном нет предка с overflow auto/scroll.
// chain — от самого элемента вверх: [{ pos: 'fixed'|'sticky'|..., ov: 'auto'|'scroll'|'visible'|... }]. Кольцо по обоям печётся только таким:
// оно не зависит от прокрутки и потому всегда на месте. Всё, что едет вместе с содержимым, получает CSS-кромку.
export function isStillChain(chain) {
  const scrolls = (n) => /auto|scroll|overlay/.test(String((n && n.ov) || ''));
  const fi = chain.findIndex((n) => n.pos === 'fixed');
  if (fi >= 0) { for (let j = 1; j < fi; j++) if (scrolls(chain[j])) return false; return true; }
  if (!chain.some((n) => n.pos === 'sticky')) return false;
  for (let j = 1; j < chain.length; j++) if (scrolls(chain[j])) return false;
  return true;
}
