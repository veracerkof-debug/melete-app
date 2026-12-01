# Жидкое стекло в вебе: техники (конспект исследования, 2026-12-01)

Прототип: `docs/glass/proto/` (`glass.js` — генератор карт и фильтра, `page.html`, `glass.png` — снимок).
Проверен в Chromium 153 (Playwright, headless, Linux). **На Android WebView и на телефоне автора не проверялся.**

## 1. Что реально даёт преломление краёв в Chromium

**Техника: `backdrop-filter: url(#svg-filter)`** с `feImage` (карта смещения) + `feDisplacementMap`.
Это не часть спецификации CSS; работает в Chromium (Chrome, Edge, Electron, WebView2). В Safari (WebKit bug 245510/297770: ускоренные фильтры не берут SVG) и Firefox — не работает: элемент остаётся без стекла. `@supports` это не ловит (Safari принимает синтаксис и рисует ничего), поэтому определять нужно по движку/пробой.

### Физика (kube.io)
- Закон Снеллиуса: `n1·sin θ1 = n2·sin θ2`, воздух n1 = 1, стекло n2 ≈ 1.5. Один акт преломления, луч падает перпендикулярно фону.
- Профиль поверхности `y = f(x)`, `x∈[0,1]` — расстояние от края внутрь фаски:
  - выпуклый круг `√(1−(1−x)²)`;
  - **выпуклый squircle `⁴√(1−(1−x)⁴)`** — мягче переходит в плоский центр, у Apple, судя по виду, именно такой;
  - вогнутый `1−convex(x)` — лучи уходят за границу (нежелательно);
  - «губа» (lip) — для переключателя (Switch) у Apple.
- Нормаль: производная `f` по центральной разности (δ=0.001). Угол падения `θ1 = atan(slope)`, `θ2 = asin(sin θ1 / n)`, смещение `≈ tan(θ1−θ2)·(глубина стекла под точкой)`.
- Смещение считают один раз на радиус (≈127 отсчётов), затем «вращают» вокруг контура скруглённого прямоугольника: направление — по нормали к ближайшей стороне, величина — из таблицы. Нормируют на максимум.
- Знак: выпуклая линза берёт фон **со стороны центра** (края «втянуты» внутрь) — как лупа.

### Карта смещения
- `feDisplacementMap`: R → X, G → Y, B и A игнорируются; `C=R/255`, сдвиг = `scale·(C−0.5)`. Нейтраль — 128 (в 8 бит нейтраль чуть меньше 127.5, поэтому на плоском месте нужен пиксель ровно 128 — прототип так и делает).
- Кодирование: `r = 128 + dx·127`, `g = 128 + dy·127`, `b=128`, `a=255`, где `dx,dy∈[-1,1]` — смещение, нормированное на максимум. Тогда **`scale = 2·maxПиксели`** (kube передаёт просто max — это занижает эффект вдвое; в прототипе ×2 проверено глазом).
- `scale` можно анимировать без пересборки карты — это «сила» эффекта.
- Обязательно `color-interpolation-filters="sRGB"` (иначе карта читается в linearRGB и всё искажается).
- Область фильтра не подстраивается под элемент: `filterUnits="userSpaceOnUse"`, `x=0 y=0 width=w height=h`, а `feImage` — те же w×h. Карта должна совпадать с размером элемента (иначе придётся пересобирать при изменении размера).

### Хроматическая аберрация (прототип, kube этого не делает)
Три `feDisplacementMap` с чуть разным `scale` (×1.12, ×1, ×0.88), каждый обрезается `feColorMatrix` до одного канала и складывается `feBlend mode="screen"`. Цена: ×3 работы фильтра. Для списка стёкол лучше без аберрации.

### Блик (specular)
Второй `feImage` — белая карта с альфой: `a = |normal · lightDir| · (1−depth/bezel)^2.2`, свет под углом −60° (kube). Накладывается `feComposite operator="over"` поверх преломлённого. Карта строится так же, как смещение (на том же проходе). Двусторонний блик (две кромки) даёт `|·|`.

### Готовый фрагмент (из `docs/glass/proto/glass.js`, сокращённо)
```js
// 1) таблица смещений вдоль фаски
const f = x => Math.pow(1 - Math.pow(1 - x, 4), 0.25);          // squircle
for (let i = 0; i < 128; i++) {
  const x = i / 127, d = .001;
  const slope = (f(Math.min(1,x+d)) - f(Math.max(0,x-d))) / (2*d) * (thickness / bezel);
  const th1 = Math.atan(Math.abs(slope)), th2 = Math.asin(Math.sin(th1) / 1.5);
  mags[i] = Math.tan(th1 - th2) * (f(x) * thickness + thickness * .5);
}
// 2) canvas: для каждого пикселя sdRoundRect → depth, нормаль (gx,gy) наружу;
//    r = 128 - gx*m*127; g = 128 - gy*m*127; → canvas.toDataURL()
// 3) фильтр
<filter id="g" x="0" y="0" width="W" height="H" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
  <feImage href="data:…disp" x="0" y="0" width="W" height="H" result="d"/>
  <feDisplacementMap in="SourceGraphic" in2="d" scale="2*max" xChannelSelector="R" yChannelSelector="G" result="refr"/>
  <feImage href="data:…spec" x="0" y="0" width="W" height="H" result="s"/>
  <feComposite in="s" in2="refr" operator="over"/>
</filter>
/* CSS: border-radius обязателен — он режет область backdrop */
.glass { border-radius: 44px; backdrop-filter: url(#g); }
```
В прототипе: `genMs ≈ 84 мс` на три карты 260×160 / 420×80 в десктопном Chromium (одноразово, не в кадре).

## 2. Цена и ограничения (оценка по источникам и устройству конвейера; на телефоне не мерили)
- `backdrop-filter` с SVG-фильтром: фон копируется в текстуру, фильтр применяется к ней на каждом кадре, когда под элементом что-то меняется (прокрутка, анимация, воспроизведение). Статичный фон — почти бесплатно (кэш); блюр над движущимся — «измерять на железе» (DEV: 20 полноэкранных слоёв тормозили на среднем Android, 7 — нет).
- `feDisplacementMap` в Skia — GPU-шейдер, при GPU-растеризации дёшев; при софтверном фильтре (если что-то в цепочке не умеет GPU, напр. `feImage` с data-URL в некоторых версиях) — дорог и пропорционален площади. Проверить на слабом телефоне автора до принятия.
- Что избегать: полноэкранное стекло; размытие `feGaussianBlur` большого радиуса в цепочке; ×3 хроматика на каждом элементе; перерасчёт карты при каждом изменении размера (перестраивать только по окончании жеста; во время — `scale`/CSS-transform).
- Карта: canvas → `toDataURL` один раз на размер/радиус; кэшировать по ключу `w×h×r×bezel`; округлять размеры до 8–16 px и тянуть `feImage` с `preserveAspectRatio="none"`, пока форма почти та же. Ограничить поверхностью ≤ ~400×200 (тогда карта ≤ ~0.3 МБ в data-URL). Для пилюль/кнопок — «девяти-срезовая» карта (углы + растяжка середины, как предлагает kube: круг + растянутая серединка).
- Практический бюджет (гипотеза, проверить): 1–3 одновременно видимых больших стекла и 5–8 маленьких (таб-бар, кнопки) на среднем Android; при сложной сцене (метроном + анимации) — выключать преломление, оставлять блюр. Включать по `prefers-reduced-motion`, режиму экономии и замеру кадра (если `rAF` > 24 мс 20 кадров подряд — падать на запасной).

## 3. Android System WebView / Capacitor / Tauri — по источникам
- WebView — тот же Blink; `backdrop-filter` без префикса — Chrome 76+. Chromium-вский intent-to-ship: поддержка на всех шести платформах Blink, включая Android и WebView. Про `url()` отдельных багов в баг-трекерах Chromium я не нашёл (ни за, ни против). **Работает ли `url()` в конкретной версии WebView на телефоне — не подтверждено, проверять в `chrome://inspect` на устройстве.** Capacitor лишь грузит системный WebView, версия задаётся обновлениями «Android System WebView» — на старых/китайских прошивках бывает Chrome < 100.
- Tauri: Windows (WebView2 = Chromium) — как Chrome; **Linux (WebKitGTK) — нет**, макOS — нет. Значит на Linux-сборке стекла с преломлением не будет.
- Firefox (в т.ч. Android) — регрессии с SVG в backdrop-filter (bugs 1868479, 1961378). Safari — не работает.
- Запасной вариант (без преломления), включается пробой: `backdrop-filter: blur(14px) saturate(1.6)` + полупрозрачный фон `#ffffff22` + тонкая внутренняя рамка + `box-shadow` + блик (CSS-градиент `linear-gradient` по кромке, `mask`). Выглядит как «матовое стекло», но без искажения. Это уровень «Классики»: CSS-only.
- Детект: `CSS.supports('backdrop-filter','blur(1px)')` истина почти везде; поэтому — переключатель по движку (Chromium-based UA + WebView ≥ N) и/или тест рендером: нарисовать 2×2 тестовый элемент с фильтром над контрастным фоном, считать пиксели через `html2canvas`-нельзя — надёжнее перенести в настройку «Преломление: авто/вкл/выкл» и по умолчанию авто для Chromium.

## 4. Капли: слияние, упругость, выбранная вкладка
- **Gooey (метаболлы), чистый SVG/CSS:**
```html
<filter id="goo" color-interpolation-filters="sRGB">
  <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="b"/>
  <feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9" result="goo"/>
  <feComposite in="SourceGraphic" in2="goo" operator="atop"/>
</filter>
```
Применяется как `filter: url(#goo)` к контейнеру с блоками (не к backdrop): две «капли» сближаются и перетекают. Альфа-контраст `20 -9` — порог слияния. Цена: размытие всего контейнера на каждом кадре — держать контейнер маленьким (таб-бар).
- **Капля выбранной вкладки (рецепт):** внутри таб-бара — один подвижный «пузырь»-индикатор с `backdrop-filter: url(#lens)` (повышенное `scale`, т.е. сильнее линза), под ним остальной бар; перемещение — `transform: translateX` с пружиной (CSS `linear()` easing или WAAPI), по пути «растяжение» = `scaleX(1.25) scaleY(.85)` пропорционально скорости и возврат (squash & stretch) с сохранением площади. Для слияния с соседями — gooey-слой на подложке бара (цветные капли), а не на стекле.
- Упругое растяжение при перетаскивании: на `pointermove` менять `scale` фильтра (дёшево) и CSS-`transform`, не размеры карты; при отпускании — пружина (`spring` в JS, ~170 жёсткость/~18 затухание) обратно.
- Карту смещения для «капли» (круг/пилюля) можно сделать один раз большой и `feImage` растягивать; блик — по-прежнему отдельный слой.

## 5. Другие подходы и ссылки
- **WebGL/шейдер.** `liquidGL` (naughtyduk, GitHub; с v2 свой растеризатор, без html2canvas), `dashersw/liquid-glass-js`, `ybouane/liquidglass`, `codedgar/glassworks` (заявляет Chrome/Safari/Firefox на snapdom), `iyinchao/liquid-glass-studio`. Принцип: страница «снимается» в текстуру (html2canvas/snapdom/SVG foreignObject — снимок статичен, не видит видео, canvas, iframe, часть CSS; слабая точность), шейдер делает `refract()` с IOR, блюр, хроматику, блик. Плюс — все браузеры, полный контроль; минус — снимок не живой, тяжело на слабом Android, 30 fps «для hero-элемента». Для наших живых инструментов (метроном, спектр, видео) — не годится.
- **CSS-only приближения:** блюр + saturate + градиентная кромка + `mask` (feathered edges) + «прогрессивный блюр» (несколько слоёв c `mask-image`). Нет искажения.
- **Apple Safari 26:** `-apple-visual-effect: -apple-system-glass-material` — родной материал, только iOS/macOS.
- **Android Compose:** `Kyant0/AndroidLiquidGlass` (Apache-2.0, `io.github.kyant0:backdrop`, Compose Multiplatform, без готовых компонентов, есть примеры LiquidButton/Toggle/Slider/BottomTabs); `Kashif-E/KMPLiquidGlass` (на его основе); `skydoves/Cloudy` (AGSL RuntimeShader на API 33+, на 31–32 — только blur через RenderEffect); `NadeemIqbal/liquid-glass`. AGSL/`RuntimeShader` — только API 33+. Для нашего WebView-интерфейса — **не применимо** (нужно перейти на нативный UI), но показывает: настоящее преломление на Android всё равно шейдером, и ниже API 33 везде запасной блюр.
- Статьи: kube.io — «Liquid Glass in the Browser: Refraction with CSS and SVG» (https://kube.io/blog/liquid-glass-css-svg/) — главный источник физики и карты; DEV «Liquid glass on the web: 6 ways» (https://dev.to/devyatov/liquid-glass-on-the-web-6-ways-to-build-it-with-css-and-svg-3m07); LogRocket «How to create liquid glass effects with CSS and SVG» (https://blog.logrocket.com/how-create-liquid-glass-effects-css-and-svg/); Medium/ekino (https://medium.com/ekino-france/liquid-glass-in-css-and-svg-839985fcb88d); Habr (https://habr.com/ru/post/974058/); демо `archisvaze/liquid-glass`, `rethink-js/rt-liquid-glass`; CodePen `alexerlandsson/GgJQEKE`, `lassiterda/vEOpqMa`.
- Баги: WebKit 245510, 297770; Mozilla 1868479, 1961378, 1952103.
- Лицензии: код чужих проектов не брать (CLAUDE.md, правило 10); у kube.io — статья, не лицензия на код; прототип в `proto/` написан заново по описанию физики.

## Рекомендация
1. Основа — **`backdrop-filter: url(#…)` с картой из canvas (squircle + Снеллиус) + отдельный specular-слой**, без хроматики по умолчанию.
2. Включать только в Chromium-платформах (Android WebView, WebView2) при успешной пробе и в «чистых» экранах; всё остальное и Linux — запасной CSS-блюр.
3. Карты — кэшировать по размеру, строить вне кадра, анимировать только `scale`/`transform`.
4. Лимит: 1–3 крупных + несколько мелких стёкол; во время игры/записи — выключать преломление (принцип надёжности). Решающая проверка — замер на слабом телефоне автора (это не сделано).
