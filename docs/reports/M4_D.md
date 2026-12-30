# M4-D — интеграция M4: голос/звук, спрайты 17 животных, офлайн/PWA, лицензии (отчёт исполнителя, 30.12.2026)

Итог: **PASS**. Голос Герасима — только записанные клипы Silero `eugene` (`F.Audio.playVoice`), Пират — только собачьи клипы CC0 (`F.Audio.playDog`), браузерный синтез речи (`speechSynthesis`/`SpeechSynthesisUtterance`) полностью удалён из `src/` и `index.html`. Все 17 животных — настоящие спрайты в 7 зонах с животными (Canvas), в магазине и альбоме; аксессуары и улучшения — тематические иконки-эмодзи. Реализованы `manifest.webmanifest` и `sw.js` (версионированный кеш `ferma-gerasim-4.0.0`), реальный офлайн-прогон в Chrome headless через CDP: после остановки http-сервера страница открывается из кеша, обновление версии кеша/страницы не стирает `localStorage`-сохранение. Созданы `LICENSE` (MIT), `LICENSE-ASSETS` (CC BY-NC-SA 4.0), `NOTICE` (Silero, Freesound CC0, Qwen ImageGen). Сборка детерминирована, все тесты — PASS.

## 1. Что реализовано

### 1.1 Аудио (F.Audio)
- `tools/build.py`: в `JS_FILES` добавлены `audio/voice.js`, `audio/dog.js`, `audio/audio.js` (после `farm/farm_view.js`, до `ui/app.js`); `voice/gerasim/_raw` в сборку не входит.
- `src/ui/app.js`:
  - удалены `speechSynthesis`/`SpeechSynthesisUtterance`, старые `getAudioCtx`/`tone`/`AudioContext`-тон и `speak()`-заглушка; остались тонкие обёртки `playSound(name) → F.Audio.playSfx(name)`, `speak(text) → F.Audio.speak(text)`, `playVoiceKey`, `playDogCategory` (выбор клипа по категории из `FERMA_DOG.manifest`, циклично).
  - первый жест (`pointerdown`/`mousedown`/`touchstart`/`keydown`/`click`, capture на `document`, один раз за запуск оболочки) вызывает `F.Audio.unlock()`; слушатели снимаются в `App.destroy()`.
  - реплики Герасима (`F.Audio.playVoice`): приветствие `greeting_first/morning/return` (сцена героя), верный ответ `correct_1..4`, серия `streak_3/5` (заменяет реплику верного ответа в момент рубежа), ошибка/подсказка `wrong_1..3` / `hint_1..2` (на 2-й ошибке — подсказка), приз `section_done_1/2`, покупка `purchase_1..3` (доставка; для нового животного/аксессуара — сцена покупки), кормление `feeding_1` (открытие ухода) и `feeding_2` (после кормления/рубеж), возвращение `return_1/2`, сон `sleep_1/2`, короткая фраза `short_feed_question` («Покормим?» в предложении после серии), `short_verno` при включении голоса. `audio.say(текст вопроса)` в движке → `F.Audio.speak(text)`: тексты вопросов не озвучены (посторонних голосов нет) — тихий пропуск.
  - Пират (`F.Audio.playDog` по категориям): приветствие/приз/возвращение — `bark_happy`, верный ответ — `yap` (на `correct_2` «дай лапу» — `paw`, `correct_3` — `bark_happy`, `correct_4` — `whine_happy`), серия — `whine_happy`/`yap`, покупка — `whine_happy`/`bark_happy`/`yap`, ошибка/подсказка — только `sniff`/`sigh_soft` (без `whine_happy`), кормление — `eat`, сон — `yawn`/`snore`.
  - сигналы (`playSfx`): верный ответ/кормление/включение звука — `correct`, монетка — `coin`, покупка — `buy`, приз — `prize`, ошибка — `soft`.
  - настройки: подписи «Звуки фермы и Пирата» / «Голос Герасима»; `F.Audio` читает `state.settings.sound/voice` на каждое воспроизведение; при выключении канал останавливается (`stopDog()`/`stopVoice()`); настройки сохраняются. Reduced motion звук не отключает.
- `src/audio/*` не изменялись. `F.Audio` не бросает без аудиоустройства/данных; клипы 38 голосовых + 16 собачьих доступны по ключам и категориям.

### 1.2 Спрайты 17 животных и иконки
- `assets/sprites/<id>.png` (новые 14 файлов): детерминированная оптимизация оригиналов `assets/animals/<id>.png` (360 px, RGBA) — уменьшение до ≤260 px (LANCZOS) и палитра 256 цветов (FASTOCTREE, dither), суммарно 258 074 Б; оригиналы не изменялись.
- `tools/build.py`: ассеты `animal/<id>` (14) из `assets/sprites/`, существующие `pen/*` сохранены; всего 35 ассетов.
- `src/content/catalog.js` **не изменялся** (цены/лимиты/тесты каталога сохранены): ключ спрайта животного вычисляет резолвер `F.Farm.animalSpriteKey(id)` в `src/farm/zones.js` (17 ключей: `pen/romashka`, `pen/ram`, `pen/goat` + `animal/<id>` для 14).
- `src/farm/placement.js`: в адаптере зоны у животных появились `src` (ключ спрайта) и `anchor: [0.5, 0.92]`.
- `src/farm/farm_view.js`:
  - в зонах с `animalIds` (`coop`, `pond`, `ambarn`, `cowshed`, `stable`, `garden`, `pen`) owned-животные рисуются настоящими спрайтами в `roamArea`/стартовых позициях из `Placement`: до 12 видимых спрайтов + плашка «ещё N»; спрайты гуляют по полигону зоны (при «Меньше движения» — статичны); для `pen` сохранены drag/тап/авто/сброс/якоря/сохранение;
  - улучшения в зонах — бейджи с тематическими эмодзи-иконками (`F.Farm.upgradeIcon`/`iconForUpgrade`, 40+ категорий) и читаемыми названиями; в `getDebugState()` добавлены `zoneSprites` (total/visible/hidden/drawn: itemId, key, src, ready) и статусы `assets["animal/<id>"]`;
  - ленивая загрузка спрайтов зон `ensureSpriteImage(key)` с fallback-заглушкой при отсутствии ассета.
- `src/farm/zones.js`: `F.Farm.ANIMAL_SPRITES`, `F.Farm.animalSpriteKey`, `F.Farm.UPGRADE_ICONS`, `F.Farm.upgradeIcon`, `F.Farm.iconForUpgrade`.
- `src/ui/app.js`: магазин (17 карточек животных — `<img class="shop-thumb" data-sprite="...">`, без жетонов; 12 аксессуаров — уникальные эмодзи 🔔🎀🧶👒🧣🍲🛏️⚽🧹🍪🎗️☔), альбом («Мои звери» — спрайты всех 17 видов, `data-sprite`; кнопки/текущий аксессуар/купленные покупки с иконками), DOM-бейджи зоны (мини-спрайт животного + эмодзи улучшения), загон (иконки улучшений в списке купленного).
- `src/styles/farm.css`: стили мини-спрайта `.farm-zone-badge-sprite` и иконки `.farm-zone-badge-icon`.

### 1.3 Офлайн/PWA
- `manifest.webmanifest` (корень): name «Ферма Герасима», short_name, description, lang ru, `start_url: "./"`, `scope: "./"`, `display: standalone`, `background_color: "#fbf7ee"`, `theme_color: "#8a5a33"`, иконки `assets/icons/icon-192.png` (192×192) и `icon-512.png` (512×512).
- `sw.js` (корень): `CACHE_PREFIX = "ferma-gerasim-"`, `CACHE_VERSION = "4.0.0"`, `CACHE_NAME = "ferma-gerasim-4.0.0"`; precache `./`, `./index.html`, `./manifest.webmanifest`, `./assets/icons/icon-192.png`, `./assets/icons/icon-512.png` (через `cache.addAll` — неполный пакет не активируется); `install` → `skipWaiting`; `activate` → удаляет старые кеши `ferma-gerasim-*` (чужие кеши не трогает) + `clients.claim`; `fetch`: только GET своего origin, навигация — network-first с обновлением кеша `./index.html` и fallback на `./index.html`/`./` при недоступности сети (плюс понятная офлайн-заглушка, если кеша ещё нет), остальные GET — cache-first → сеть с сохранением успешного ответа. `localStorage` не читает и не изменяет.
- `src/index.template.html` (и собранный `index.html`): `<meta name="theme-color">`, `<link rel="manifest" href="manifest.webmanifest">`, `<link rel="icon">`, `apple-touch-icon` 192/512, apple-mobile-web-app meta; регистрация `sw.js` только при `location.protocol === "http:" || "https:"` (на `file://` не регистрируется), `navigator.serviceWorker.register("./sw.js").catch(...)` в `try/catch`.
- `tests/test_offline.py` (новый): статические проверки manifest/sw/index/согласования NOTICE↔SOURCES + реальный Chrome headless через CDP (websocket-client): ожидание активного SW и кеша с `./index.html`, сохранение состояния игры в `localStorage`, остановка http-сервера, перезагрузка — меню отрисовано из кеша, состояние на месте; отдельный сценарий обновления (в temp-копии проекта `sw.js` v1 → v2 с новой версией кеша и изменённый `index.html`) — старый кеш удалён, новый активен, страница обновилась, `localStorage`-сохранение не потеряно.

### 1.4 Лицензии и документы
- `LICENSE` — MIT (код).
- `LICENSE-ASSETS` — CC BY-NC-SA 4.0 для оригинальных иллюстраций/текстов/сигналов; голос Silero `v5_ru` `eugene` — CC BY-NC-SA 4.0 (некоммерческое использование, ссылка на `snakers4/silero-models` и файл лицензии); звуки Пирата — Freesound CC0 1.0 (16 файлов); изображения — Qwen ImageGen для проекта; шрифты системные; сторонних треков/библиотек нет.
- `NOTICE` — полный список: Silero (как получен `eugene` без обработки, меняющей тембр), таблица 16 файлов Freesound (автор, URL, CC0, фрагмент, обработка), Qwen ImageGen, чего в проекте нет; дата 30.12.2026. Таблица и ссылки совпадают с `voice/dog_ready/NOTICE.md` и `voice/dog/SOURCES.md` (проверяется `tests_m4.js` и `tests/test_offline.py`).
- `README.md` — раздел M4 (что работает, голос/звуки, 17 животных, 13 зон, офлайн/PWA-установка, сборка `build.py`/`build_voice_m4.py`, тесты, лицензии, ограничения), убраны упоминания `speechSynthesis`.

## 2. Команды и фактический вывод

### 2.1 Сборка (дважды, детерминированность)

```
python tools/build.py
```

```
Сборка: index.html
Размер: 7603494 байт
SHA-256: 822e884cfd1f6a29ddf2819e9c585bb6fe64e44950586ce9cfcf87d45ab8ab75
Модулей JS: 26, файлов CSS: 4, ассетов: 35
```

Два прогона подряд: `sha256sum index.html` — оба раза `822e884cfd1f6a29ddf2819e9c585bb6fe64e44950586ce9cfcf87d45ab8ab75`, размер `7603494` байт (7,25 МиБ < 8 МиБ).

### 2.2 Полный прогон тестов

```
python tests/run_tests.py
```

```
=== 1. Проверка сборки index.html ===
  Прогон 1: 7603494 байт, SHA-256 822e884cfd1f6a29ddf2819e9c585bb6fe64e44950586ce9cfcf87d45ab8ab75
  Прогон 2: 7603494 байт, SHA-256 822e884cfd1f6a29ddf2819e9c585bb6fe64e44950586ce9cfcf87d45ab8ab75
  Детерминированность: OK (SHA-256 совпал)
  Размер index.html: 7603494 байт; внешних ссылок/запрещённых путей: нет

=== 2. Тесты M1+M2+M3+M4 (tests/test_runner.html) ===
...
TOTAL=304 PASS=304 FAIL=0 JS_ERRORS=0

=== 3. Проверка index.html в браузере (http:// и file://) ===
  http://: меню отрисовано, ошибок нет
  file://: меню отрисовано, ошибок нет

=== Офлайн/PWA (M4-D) ===
  статические проверки manifest/sw/index/лицензий: OK
  офлайн: кеш ferma-gerasim-4.0.0; перезагрузка без сервера — меню из кеша, сохранение (5 монет, курочка, голос выкл) на месте
  обновление: кеш test-v1 заменён на test-v2, страница v2 открылась, сохранение (5 монет, курочка, голос выкл) на месте

=== ИТОГ ===
index.html SHA-256: 822e884cfd1f6a29ddf2819e9c585bb6fe64e44950586ce9cfcf87d45ab8ab75
Тесты: total=304 pass=304 fail=0 js_errors=0
РЕЗУЛЬТАТ: PASS
```

Прочие запуски:
- `python tests/test_offline.py` → `статические проверки ... OK`, `офлайн: ... PASS`, `обновление: ... PASS`, `РЕЗУЛЬТАТ: PASS` (код 0).
- Сборка детерминирована: два `tools/build.py` дают одинаковый SHA-256.
- Внешний вид: 14 скриншотов в `docs/reports/m4_screens/` (1280×720 и 390×844): `menu_hero`, `coop` (курочки/цыплёнок/петушок спрайтами), `pond` (рыбки/утки/гусь спрайтами), `shop` (17 животных-спрайтов), `album` (спрайты 17 видов + иконки аксессуаров), `settings` (подписи «Звуки фермы и Пирата», «Голос Герасима»), `offline_menu` (меню после перезагрузки без сервера из кеша SW). Горизонтальная прокрутка на 390 отсутствует (`scrollWidth <= innerWidth` проверено при съёмке всех экранов).

### 2.3 Тесты

- `tests/test_runner.html`: подключены `../src/audio/voice.js`, `dog.js`, `audio.js` (после `content/lines.js`, до `ui/app.js`), `tests_audio.js` (13 тестов M4-B) и `tests_m4.js` (13 новых тестов M4-D) перед `tests_app.js`.
- `tests/tests_m4.js` (новый, 13 тестов `M4-D:`): 17 спрайтов/ключей/PNG в index; зона `coop` с `hen` — спрайт `animal/hen`, `pond` 17 → 12 видимых + «ещё 5», `pen` не сломан; магазин (17 животных — `<img>`, не жетон; аксессуары — уникальные эмодзи); альбом (17 спрайтов, иконки аксессуаров); DOM-бейджи зоны (мини-спрайт и иконка улучшения); аудио: приветствие/верный ответ/серия — `playVoice` нужной ситуации, без `speechSynthesis`; ошибка — `wrong_1`/`hint_1` + `sniff`/`sigh_soft` (без `whine_happy`) + `soft`; покупка/кормление/приз/сон/возвращение — свои клипы и сигналы; настройки `sound/voice` управляют `F.Audio`, сохраняются, подписи обновлены; первый жест (`pointerdown`/`keydown`) вызывает `F.Audio.unlock`, `mute` работает, headless без устройства не бросает; 38 голосовых по ключам (25 реплик + 13 коротких) и 16 собачьих по 9 категориям; manifest/sw/регистрация только http(s)/precache/без внешних ссылок; LICENSE/LICENSE-ASSETS/NOTICE и согласование NOTICE↔SOURCES↔README.
- `tests/run_tests.py`: `MIN_TESTS = 304`, маркеры `PASS  M4-B`, `PASS  M4-D`; проверки сборки дополнены аудио-модулями, 14 спрайтами `animal/<id>`, ссылкой на manifest, theme-color, отсутствием `speechSynthesis`, наличием `sw.js`/`manifest.webmanifest`/иконок; внешние ссылки проверяются только `http(s)://` (разрешены локальные `<link>` на manifest/иконки); добавлен раздел офлайн-проверки `tests/test_offline.py`; вывод перенастраивается в UTF-8 (без падения на `×` в cp1251-консоли).
- `tests/test_offline.py` (новый): статика + CDP-офлайн + обновление SW без потери `localStorage`.
- Самопроверки волн (Chrome headless `--dump-dom --allow-file-access-from-files` по `file://`), все PASS, счётчики не изменились: `self_A` 31/31, `self_B` 17/17, `self_C` 42/42, `self_D` 31/31, `self_M2_content` 11/11, `self_M2_catalog` 43/43, `self_M3_content` 19/19, `self_M3_catalog` 40/40, `self_M3_care` 44/44, `self_M3_zones` 43/43, `self_M4_audio` 13/13 (FAIL=0, JS_ERRORS=0).

## 3. Изменённые/созданные файлы M4-D

Новые: `sw.js`, `manifest.webmanifest`, `LICENSE`, `LICENSE-ASSETS`, `NOTICE`, `assets/sprites/<14 файлов>.png`, `tests/tests_m4.js`, `tests/test_offline.py`, `docs/reports/M4_D.md`, `docs/reports/m4_screens/*.png` (14 шт.).

Изменены: `src/ui/app.js`, `src/styles/farm.css`, `src/farm/zones.js`, `src/farm/placement.js`, `src/farm/farm_view.js`, `src/index.template.html`, `tools/build.py`, `tests/test_runner.html`, `tests/run_tests.py`, `README.md`, `index.html` (пересобран).

Не изменялись: `src/content/*` (в т.ч. `catalog.js`, `lines.js` — резолвер спрайтов вынесен в `src/farm/zones.js`), `src/core/*`, `src/engines/*`, `src/care/*`, `src/audio/*`, `voice/*`, `tests/tests_core.js`, `tests/tests_content.js`, `tests/tests_engines.js`, `tests/tests_farm.js`, `tests/tests_mult.js`, `tests/tests_mixed.js`, `tests/tests_m2_catalog.js`, `tests/tests_m3_catalog.js`, `tests/tests_care.js`, `tests/tests_zones.js`, `tests/tests_app.js`, `tests/tests_audio.js`, `tests/self_*.html`.

Точечные правки чужих по смыслу областей: `src/farm/{zones,placement,farm_view}.js` — только добавление спрайтов животных в зонах/резолвера/иконок улучшений и полей отладки (старые 28+31 тест загона/зон и self-тесты проходят); `src/styles/farm.css` — только два новых класса; `tests/run_tests.py` — счётчики, маркеры, проверки сборки и вызов офлайн-проверки.

## 4. Ограничения

- **70 улучшений** — бейджи с тематическими иконками и уровень зоны (по решению владельца — слои/аккуратные значки, не отдельные спрайты); спрайты животных полноценные у всех 17 видов.
- **Не-pen зоны** — просмотр: спрайты животных гуляют/стоят в `roamArea`, ручная расстановка (drag/тап/авто/сброс) осталась только в загоне.
- **Голос**: 38 записанных клипов (25 реплик + 13 коротких фраз); тексты вопросов-примеров не озвучиваются (читаются на экране) — чтобы не было других голосов и синтеза речи браузера. Голос Silero — некоммерческая лицензия (CC BY-NC-SA 4.0); слуховая приёмка — за владельцем.
- **Офлайн/PWA**: service worker работает только на `http(s)` (в т.ч. `http://127.0.0.1`); на `file://` игра самодостаточна без SW. Проверка выполнена в Chrome headless через CDP (реальная остановка сервера, кеш, обновление SW и сохранность `localStorage`); установка на домашний экран и ручная проба звука/касаний на реальном устройстве — за владельцем.
- **Вес** `index.html` 7 603 494 Б (< 8 МиБ): голос + собака + 14 оптимизированных спрайтов внутри; оригиналы спрайтов сохранены.
- Скриншоты сняты через CDP (окно 1280×720 и 390×844); на 390 горизонтальной прокрутки нет.
