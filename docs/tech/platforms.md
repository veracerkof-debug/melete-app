# Платформы, сборка и выпуск

Один и тот же код (`src/`) собирается Vite в `dist/` и запускается на четырёх платформах. Всё, что на платформе
делается иначе, вынесено в узкие места — их список ниже.

## Сборки и признаки

`vite.config.js` подставляет в код постоянные:

| Постоянная | Откуда | Зачем |
|---|---|---|
| `__WEB_BUILD__` | `vite build --mode web` | обычная веб-версия (`core/platform.js: WEB`): без моделей, нерабочее в браузере не показывается вовсе |
| `__SHOWCASE__` | `vite build --mode showcase` | витрина (`core/platform.js: SHOWCASE`): полная копия dev с демо-набором, без моделей |
| `__CHANNEL__` | `MELETE_CHANNEL` = `dev` / `pre` | канал обновлений, порт синхронизации, функции только для DEV |
| `__PACKED__` | `MELETE_TARGET` = `android` / `windows` | какие модели вынуты в пакеты (скачиваются по кнопке) |
| `__BUILD__`, `__BUILD_TIME__`, `__APP_VERSION__` | CI, время, `package.json` | номер сборки, проверка часов, версия |

## Веб

**Две веб-версии** в одной ветке `gh-pages` (выкладка — `build/pages-deploy.sh`: каждая заменяет только свою часть, история ветки — один коммит; общая очередь `concurrency: web-pages`):

| | Адрес | Откуда | Что |
|---|---|---|---|
| Обычная веб-версия (`web.yml`) | корень | ветка `pre`, по слову «выпускай»; `MELETE_CHANNEL=pre` | рабочая, но с ограниченными функциями; **того, что в браузере не работает, нет совсем** (ни кнопок, ни заглушек) |
| Витрина (`showcase.yml`) | `…/show/` | `main`, на каждую отправку | полная копия dev (канал dev, все функции и крутилки), выдуманный музыкант и демо-набор на все инструменты; тяжёлое без моделей показано, но не работает |

В обычной веб-версии скрыто (`WEB`): страница «Напоминания», раздел «Папка Melete» и LocalSend, «Медиатека → автоматически» (дорожки, текст, разбор), виды плеера кроме волны (дорожки, текст, аккорды, «Петь»), всё, что берёт `ctx.jobs` (у модулей он `null`), подсказки «есть в приложении». Проверки — `PW_MODE=web npx playwright test tests/e2e/web.spec.js` (в CI — отдельным шагом e2e). Витрина проверяется `PW_MODE=showcase …/showcase.spec.js`.

**Демо-данные витрины** (`src/showcase/seeds/`): у каждого инструмента свой посев (`SEEDS`) или причина без данных (`NO_DEMO`); сейчас — слух, ритм, вокал (статистика, курс, дневник за ~80 дней), лупер и диктофон (записи в медиатеке), студия (проект), пульт выступления (День студента, звуки, шумы, мелодии из классики — всё синтезируется в браузере, `showdemo.js`). Посев один раз на инструмент (`showcase.seed.<id>.v1`), у зашедших раньше — при следующем заходе. Правило проекта — CLAUDE.md, 13; проверка — `tests/showcase-seeds.test.js` (новый инструмент без записи — красный тест).

Прежнее описание: обычная сборка Vite, публикуется GAction из ветки `pre` в `gh-pages`. Память — в браузере;
`core/webmemory.js` просит постоянное хранилище и ставит service worker (`public/sw.js`): приложение открывается без
сети, а установленное на главный экран Safari не чистит. Нет: напоминаний, иконки на выбор, управления из шторки,
тяжёлых моделей. Отдельно собирается демонстрация (`src/showcase/`, …/show/) — выдуманный музыкант со своим хранилищем.

## Android (Capacitor)

`android/` — проект Capacitor; `npx cap sync android` копирует `dist/` внутрь. Связь JS ↔ Java — плагины:
`registerPlugin('Имя')` в JS и `ИмяPlugin.java` (`android/app/src/main/java/app/practice/beta/`).

| Плагин | Что делает | JS |
|---|---|---|
| `Folder` | папка Melete (SAF) | `core/folder.js` |
| `Share` | «Поделиться» одним и несколькими файлами | `screens/share.js` |
| `Voice` | запись и вывод с выбором устройства | `audio/voiceengine.js` |
| `KeepAlive` + `KeepAliveService` | служба фона: приложение не замораживается, пока звучит или идёт занятие | `core/background.js` |
| `Player`, `FloatService`, `MediaCtl` | кнопки в шторке, плавающая кнопка, «картинка в картинке» | `core/player.js` |
| `Guard` | защита от снимка тремя пальцами, полный экран, экран не гаснет | `core/guard.js`, `pure.js`, `screenon.js` |
| `Clock` | системный счётчик с включения (проверка часов) | `core/clock.js` |
| `Midi` | USB и Bluetooth MIDI | `core/midi.js` |
| `Pulse`, `Volume` | фонарик и вибрация в такт; громкость устройства | `core/pulse.js`, `nosound.js` |
| `Stems` (`Demucs`, `Mdx`, `RoFormer`, `Engine`) | разделение на дорожки ONNX Runtime | `audio/stems.js`, `mdx.js` |
| `Packs` | скачивание и проверка пакетов моделей | `core/packs.js` |
| `SyncHttp`, `Mesh` (`MeshServer`) | HTTPS с закреплённым отпечатком; сервер связи в DEV | `core/sync.js` |
| `Link` (`LinkPlugin`) | канал событий (DEV): длинное TLS-соединение с кадрами, `WifiLock` малой задержки | `core/link.js`, `docs/link.md` |
| `Display` (`DisplayPlugin`) | частота обновления окна: режим экрана с максимальной частотой (120 Гц), откат на 60 при экономии заряда, слабом телефоне, выборе человека; `setRefresh({mode,lite})`, `info`, событие `refresh`; Java собрана `javac` против android-36, на устройстве не проверена | `core/display.js`, `docs/tech/performance.md` |
| `Update` | установка обновления | `core/update.js` |
| `Icon` (+ activity-ярлыки `Icon*.java`) | иконка приложения на выбор | `core/appicon.js` |
| `Bridge` (`BridgeReceiver`) | мост с главным экраном Ἐλάχιστον | `core/bridge.js` |
| `Report`, `CrashLog` | отчёт и запись вылета | `core/report.js` |

Сохранять файлы на Android — только через «Поделиться» или папку: ссылка на скачивание в WebView не работает.
Две сборки — два приложения: `app.melete.dev` («Melete DEV», из `main`) и `app.melete` (из `pre`), у каждой свои данные.

## Windows и Linux (Tauri 2)

`src-tauri/` — оболочка на Rust с системным WebView (WebView2 на Windows, WebKitGTK на Linux). Отличия от браузера
в JS — `core/desktop.js` («Сохранить как», папка Melete на диске, файлы при запуске, F11). Связь JS ↔ Rust —
`invoke('команда')` ↔ `#[tauri::command]` (список — `lib.rs: generate_handler!`).

| Файл Rust | Что |
|---|---|
| `lib.rs` | сборка приложения, команды, папки, файлы при запуске, микрофон в WebKitGTK |
| `sync.rs`, `link.rs`, `guest.rs`, `localsend.rs`, `netcli.rs` | серверы своей сети (синхронизация, канал событий на том же TLS-шлюзе, гости, LocalSend), клиент |
| `demucs.rs`, `roformer.rs` | дорожки нативным ONNX Runtime (крейт `ort`) |
| `notes.rs`, `lyrics.rs`, `denoise.rs` | ноты (YourMT3+), текст (whisper.cpp), шумоподавление (DeepFilterNet3) |
| `update.rs` | обновление, ставится при закрытии |
| `bg.rs` | компьютер в фоне (DEV): значок в области уведомлений, закрытие крестиком — в значок; команды `bg_set`, `bg_tip` (см. `connect.md`, «Компьютер в фоне») |
| `ipcbody.rs` | тело запроса окна в любом виде (байты или JSON) — см. ниже |

**Окно в фоне.** Флаги WebView2 в `additionalBrowserArgs` (`tauri.conf.json` и `tauri.dev.conf.json` — держать одинаковыми) отключают
замедление скрытого окна: `--disable-background-timer-throttling`, `--disable-renderer-backgrounding`,
`--disable-backgrounding-occluded-windows`, `--disable-features=…CalculateNativeWinOcclusion,IntensiveWakeUpThrottling,UseEcoQoSForBackgroundProcess`.
Крейт `tauri` — с функцией `tray-icon` (значок; на Linux нужна `libayatana-appindicator3-dev`, она есть в `linux.yml`). Окно выводится
вперёд только в `bg.rs` и только по клику человека; тест `tests/linkmode.test.js` следит за этим по исходникам.

**Канал окна.** Большие данные (куски файлов) окно отправляет в Rust сырыми байтами по каналу `ipc:`. Если политика
страницы закрывает этот канал, Tauri молча переходит на JSON — и байты приходят массивом чисел. Поэтому `index.html`
разрешает `ipc:` и `http://ipc.localhost`, а Rust принимает тело в любом виде (`ipcbody::bytes`).

Windows-установщик несёт рядом с программой библиотеки Visual C++ (`vcrt/`, шаг в `windows.yml`): без них на
чистой Windows программа не запускается (MSVCP140.dll). Модели только для Windows — в ресурсах установщика
(`src-tauri/models/`).

## Каналы и выпуск

| | dev | pre |
|---|---|---|
| Откуда | каждая отправка в `main` | ветка `pre`, только по слову автора («выпускай»: `git push origin main:pre`) |
| Кому | автору | тестерам и веб-версии |
| Приложения | Melete DEV (`app.melete.dev`), `Melete-Dev-Setup.exe`, `Melete-Dev.AppImage` | Melete (`app.melete`), `Melete-Setup.exe`, `Melete.AppImage` |
| Варианты | все, с переключателем (`core/variants.js`) | только выбранный автором |

Сборки — GitHub Actions: `android-beta.yml`, `windows.yml`, `linux.yml`, `web.yml`, `launcher.yml`, `packs.yml`.
Правки только в `*.md` и `docs/` сборок не запускают. Каждая pre-сборка помечена `pre-<N>`; откат —
`git push --force origin pre-N:pre`. Ключ подписи APK — только в секретах GitHub (репозиторий открытый).

**Обновление** (`core/update.js`): приложение спрашивает GitHub о релизе своего канала (метка сборки
`android-<N>.ver` / `windows-<N>.ver`). С 25.11.2026: проверка при запуске, при возвращении в приложение и раз в 10 минут, но не чаще раза в 30 минут (`CHECK_EVERY`); запрос условный (`If-None-Match`, ответ 304 в лимит GitHub 60/час не идёт), ход сборки (`fetchBuilding`) — только при открытых «Обновлениях». «Автоматически» (по умолчанию): найдено — само скачивается (Android — по Wi-Fi), остаётся нажать «Установить»; «только по кнопке» — проверяет и показывает, но не качает. На главной — карточка `updSlot` (одна кнопка по шагам), красная точка на значке настроек (`body[data-upd]`), строка «Обновления» — наверху настроек (`panel.js: updCell`); нижняя полоса прячется, пока видна карточка. Android и при закрытом приложении (с 25.11.2026): `UpdateWorker` (WorkManager, раз в 30 минут, нужна сеть) → `UpdateBg.check`: условный запрос к GitHub, в режиме «автоматически» — скачивание системным загрузчиком (только Wi-Fi, ждёт его сам), в режиме «по кнопке» — уведомление «доступна версия»; `UpdateReceiver` (DOWNLOAD_COMPLETE) проверяет файл (тот же пакет, номер сборки) и показывает «Новая версия скачана — нажмите, чтобы установить» (канал `melete-update`, id 7100; приложение на экране — не показывается). Касание → `melete://update` → `BridgePlugin` → `app.route('update')` → `updater.tap()` → системная установка сразу. Настройки (канал, номер, режим, тексты на языке приложения) в фон кладёт JS: `Update.configure` (`SharedPreferences melete.upd`). Приложение при запуске подхватывает скачанное фоном (`Update.pending`), не качая заново. Разрешение на уведомления спрашивается один раз, когда на глазах пошло скачивание. Не проверено на устройстве: работа WorkManager в режиме Doze и на оболочках с жёсткой экономией батареи (Xiaomi, Huawei: фоновые задачи могут быть отключены системой). Перед обновлением —
копия данных на устройстве. Заметное для людей — запись в `core/whatsnew.js` (окно «Что нового» и описание релиза).

## Модели и пакеты

- `build/models.json` — опись моделей и банков звуков (адрес, sha256, размер, платформа, пакет); `npm run models`
  скачивает с проверкой в `public/models/` (в `.gitignore`).
- `build/packs.json` + `build/packs.mjs` — пакеты: модели с полем `pack` на Android не встраиваются, а лежат в релизе
  `packs` (`<id>.tar`); устройство скачивает по кнопке и сверяет каждый файл по sha256. После смены моделей —
  `node build/packs.mjs index`.
- MediaPipe (терменвокс): встроенный сборщик статистики вырезается при сборке (`build/mediapipe.js`); если вырезать
  не удалось — сборка падает.

## Команды

```
npm install            зависимости
npm run dev            сервер разработки (с телефона: http://<IP>:5173)
npm run build          сборка в dist/ (веб без моделей — vite build --mode web)
npm run models         скачать модели по build/models.json
npx cap sync android   собрать в Android-проект; npx cap run android -l --external — с живой перезагрузкой
npm run win            установщик Windows (нужны Rust и Windows); npm run win:dev — окно с живой перезагрузкой
npm run launcher:dev   Ἐλάχιστον
```

**Тихая установка обновления на Android (26.11.2026, слово автора «как в Deixis»; только канал dev).** `UpdatePlugin.installQuiet` ставит скачанный APK через `PackageInstaller` (`USER_ACTION_NOT_REQUIRED`, разрешение `UPDATE_PACKAGES_WITHOUT_USER_ACTION`), итог приходит в `InstallResultReceiver`. Первая такая установка спросит один раз (кнопка «Установить»), после неё установщиком записи становится сам пакет, и на Android 12+ следующие обновления идут без вопросов (`UpdatePlugin.quiet` → `silent`). `update.js: quietTry`: режим «автоматически», канал dev, приложение свёрнуто больше 45 с, не звучит звук (`app.sounding`), нет занятия (`app.active`) — иначе не ставит; не вышло — прежний системный установщик по кнопке. Java на устройстве не проверена.
