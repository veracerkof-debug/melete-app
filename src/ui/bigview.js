// Большой вид блоков (слово автора 29.11.2026): когда блоку дали много места, он показывает БОЛЬШЕ функций, а не просто растягивается.
// Ступени размера блока — src/ui/layout.js (tierOf): xs, s, m, l, xl. Ступени xs, s и m не меняются: там только самое нужное.
// Здесь — чистая таблица «что на какой ступени» (tiersOf) и проверки; сама разметка — у экранов (сцена: screens/stagebig.js).
// На компьютере (html.desk) широкое и высокое окно (≥ 1100 × 900) даёт блоку ступень выше: блок в ряд на 1500 px — уже не телефон.
export const TIERS = ['xs', 's', 'm', 'l', 'xl'];
export const rankOf = (tier) => Math.max(0, TIERS.indexOf(tier));

// экран → блок → элемент: с какой ступени он появляется (и остаётся на более крупных)
export const tiersOf = {
  stage: {
    main: { next: 'l', timer: 'l', meta: 'xl' },
    seek: { marks: 'l', loop: 'l', skip: 'xl' },
    player: { skip: 'l', vol: 'l', loop: 'xl', rate: 'xl' },
    padfx: { vol: 'l', sound: 'l', tone: 'l', shimmer: 'l', chord: 'xl', color: 'xl', hall: 'xl', layers: 'xl' },
    tempo: { step5: 'l', name: 'l', songs: 'xl', presets: 'xl' },
    chips: { view: 'l', pad: 'l', pads: 'l', player: 'l', mix: 'xl' },
    keys: { labels: 'l', octave: 'l', chord: 'xl' },
    pads: { banks: 'l', kit: 'l', fx: 'xl' },
    bar: { mixer: 'l' },
  },
  // Пульт выступления (modules/show): страница «Звуки» — bed, drums, sounds, dock; страница «Эфир» — ctl, cues, knobs
  show: {
    bed: { snd: 'l', chord: 'l', level: 'l', noise: 'xl' },
    drums: { bank: 'l' },
    sounds: { bank: 'l', level: 'l' },
    dock: { mixer: 'l', fades: 'xl' },
    ctl: { eq: 'l', shift: 'l', tempo: 'l', fades: 'xl', stems: 'xl' },
    cues: { mark: 'l', next: 'xl' },
    knobs: { mixer: 'l', fades: 'xl' },
  },
};

// Ступень с учётом окна компьютера: широкое окно (≥ 1100 px) поднимает m и l на шаг; xs и s остаются как есть
export function effTier(tier, { desk = false, width = 0, height = 1000 } = {}) {
  const r = rankOf(tier);
  if (desk && width >= 1100 && height >= 900 && r >= 2 && r < 4) return TIERS[r + 1];
  return TIERS[r];
}

// Есть ли у блока элемент на этой ступени
export function has(screen, block, feature, tier) {
  const need = tiersOf[screen] && tiersOf[screen][block] && tiersOf[screen][block][feature];
  return !!need && rankOf(tier) >= rankOf(need);
}

// Все элементы блока на ступени (для проверок и отладки)
export function featuresAt(screen, block, tier) {
  const o = (tiersOf[screen] && tiersOf[screen][block]) || {};
  return Object.keys(o).filter((k) => rankOf(tier) >= rankOf(o[k]));
}

// Окружение для effTier: компьютер и ширина окна
// (на компьютере окно мерится в CSS-пикселях раскладки: ширина окна / масштаб html.style.zoom)
const zoomNow = () => (typeof document !== 'undefined' && parseFloat(document.documentElement.style.zoom)) || 1;
export const envNow = () => ({
  desk: typeof document !== 'undefined' && document.documentElement.classList.contains('desk'),
  width: typeof window !== 'undefined' ? Math.round(window.innerWidth / zoomNow()) : 0,
  height: typeof window !== 'undefined' ? Math.round(window.innerHeight / zoomNow()) : 0,
});
