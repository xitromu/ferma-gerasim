# M1 — технические контракты для исполнителей (30.12.2026)

Дополняет `ARCHITECTURE.md` и `ROADMAP.md` (M1). Код пишется **только в `C:\projects\GAMES\ferma-gerasim\src`, `tools`, `tests`, `assets`**. Чужие папки не трогать; git/коммиты/push/релизы не делать. Все файлы — UTF-8, русский текст без иероглифов. Один агент — только свои файлы из списка владения.

## 0. Общие соглашения

- Чистый JavaScript без фреймворков и без ES-модулей (`import/export`), чтобы файл работал с `file://` после сборки. Каждый файл начинается с `(function (F) { "use strict"; ... })(window.Ferma = window.Ferma || {});`.
- Порядок подключения задаёт `tools/build.py` (волна M1-E): `core/util.js`, `core/storage.js`, `core/economy.js`, `core/progress.js`, `core/content.js`, `content/sections.js`, `content/ab_exercises.js`, `content/catalog.js`, `engines/widgets.js`, `engines/engine_choice.js`, `engines/engine_sequence.js`, `engines/engine_pairs.js`, `engines/exercise_ui.js`, `farm/pen_map.js`, `farm/placement.js`, `farm/farm_view.js`, `ui/app.js`.
- Никаких `alert`, `confirm`, `prompt`; ошибки — мягкие сообщения в DOM или `Error` в тестах.
- Внешние сети, CDN, аналитика, шрифты из интернета запрещены.
- Тесты — обычные JS-функции, регистрируемые в `window.FermaTests` (массив `{name, fn}`); `fn` бросает `Error` при провале. Запускаются в браузере через `tests/test_runner.html`; Python-раннер (M1-E) поднимает локальный HTTP-сервер и вызывает Chrome/Edge headless.

## 1. M1-A: ядро (владелец: `src/core/*`, `tests/tests_core.js`, `docs/reports/M1_A.md`)

### `core/util.js` (`F.Util`)
`rng(seed)` — детерминированный генератор [0,1); `hashStr(s)`; `shuffle(arr, rng)` — новая перестановка; `pick(arr, rng)`; `clamp(n,a,b)`; `deepClone(o)`; `uid(prefix)`; `escapeHtml(s)`; `localDate(now)` → `"YYYY-MM-DD"` по локальному времени; `wordCount(s)` — число токенов (слова и числа раздельно, тире/союзы не считаются отдельными словами).

### `core/storage.js` (`F.Storage`)
Ключ `ferma_gerasim_save_v1`, резервная копия `ferma_gerasim_save_v1_backup`.
`defaultState()` возвращает:
- `schemaVersion: 1`, `contentVersion: "m1-1"`, `updatedAt: 0`
- `ledger: []` — журнал событий; `coins` — только кэш баланса (истина в ledger)
- `completed: {}` — `"a-01": {firstTry:true, attempts:1, completedAt}`
- `prizes: []`, `unlockedZones: ["home","pen","well"]`
- `owned: {}` — `{ "sheep_romashka": 1, "feeder": 0, ... }` (Ромашка подарена: 1)
- `placement: { pen: {} }` — `{ instanceId: {itemId, x, y, slotId|null} }`
- `series: null` — черновик микро-серии
- `daily: { giftDate: "", giftAmount: 0, walkDate: "", walkEarned: 0 }`
- `settings: { sound:true, voice:true, reducedMotion:false, noDanger:false }`
- `diagnostics: []`
Методы: `load()` (валидирует, при повреждении берёт backup, иначе defaultState; не бросает), `save(state)` (обновляет `updatedAt`, пишет backup перед перезаписью), `exportJSON(state)` (строка), `importJSON(text)` (строгий разбор, вернуть состояние; при ошибке `throw new Error("понятный русский текст")`), `reset()`, `sanitize(state)`.

### `core/economy.js` (`F.Economy`)
Инварианты: баланс = сумма `ledger.amount` (доходы `+`, покупки `-`); никогда не отрицателен; события идемпотентны по `id`; ошибки/подсказки не списывают.
- `balance(state)` — пересчёт по ledger (и обновление `state.coins`).
- `rewardExercise(state, {exerciseId, section, firstTry, isRepeat, now})` → `{amount, event}`.
  Первое завершение id: `firstTry ? 2 : 1`; повтор: `firstTry ? 1 : 0`, не более 10 за локальный день (`daily.walkEarned/walkDate`); за раздел максимум 50, за курс 300 (защита по ledger). `id` события: `first:<exerciseId>` или `walk:<exerciseId>:<timestamp>`; первое событие с тем же id не дублируется.
- `applyDailyGift(state, now)` → `{amount}`: 5 монет за первый вход в локальный день, идемпотентно по дате, пропуск не наказывает; событие `gift:<date>`.
- `ownedCount(state, itemId)`.
- `canBuy(state, item)` → `{ok, reason?: "coins"|"limit"|"unknown", missing?: number}`; `item = {id, price, limit, kind}`.
- `buy(state, item, now)` → `{ok, reason?, event?, missing?}`: атомарно списывает и увеличивает `owned[item.id]`, пишет событие `buy:<itemId>:<timestamp>:<nonce>`; повторный вызов с тем же `eventId` (опциональный параметр) не дублирует; при нехватке — `missing = price - balance`; отрицательный баланс невозможен.
- `verify(state)` → `{ok, errors:[...]}` (сверка ledger, лимитов, неотрицательности, сумм).

### `core/progress.js` (`F.Progress`)
- `SECTIONS` — из `F.Content.sections` (M1: `a`, `b`; остальные `c..f` — `available:false`).
- `isCompleted(state, id)`, `countCompleted(state, sectionId)`, `isSectionUnlocked(state, sectionId)` (a открыт сразу; b — после 25 завершений a; c–f — по цепочке, для M1 закрыты).
- `completeExercise(state, exerciseId, firstTry, now)` → `{amount, firstCompletion, sectionCompleted, prize, unlockedZones}`: отмечает завершение, вызывает `F.Economy.rewardExercise` (`isRepeat: !firstCompletion`), при 25/25 выдаёт приз раздела (один раз), открывает зоны (`a`: курятник, поле; `b`: прудик, амбар), возвращает результат.
- `getPrize(sectionId)`, `getSectionMeta(sectionId)`, `progressPercent(state, sectionId)`.
- `startSeries(state, sectionId, size)` / `finishSeries(state)` / `restoreSeries(state)` — черновик: `{sectionId, ids:[...], index, attempts, currentParams?, seed, rewarded:[...]}`; ids — 3–6 разных незавершённых позиций раздела (если осталось меньше — сколько есть); при перезапуске серия восстанавливается без повторной выплаты.

## 2. M1-B: контент а/б (владелец: `src/content/sections.js`, `src/content/ab_exercises.js`, `tests/tests_content.js`, `docs/reports/M1_B.md`)

Источник: `research/R2_counting_and_20.md` (после FIX) — 25 упражнений «а» + 25 «б». Плюс `F.Content.catalog` НЕ входит в M1-B (каталог делает M1-E/отдельный пакет).

### `content/sections.js`
`F.Content.sections` = массив 6 объектов: `{id:"a"|"b"|"c"|"d"|"e"|"f", letter:"а"|..., title, subtitle, prize:{id,name,zone}, opensZones:[...], levelsCount:25, available:true|false}`. Для a: приз «Петушок-флюгер „Ветерок“», зоны `["coop","field"]`; для b: «Лодочка-фонарщик „Светлячок“», зоны `["pond","ambarn"]`; c–f — по `ARCHITECTURE.md` §3.10, `available:false`. `F.Content.getSection(id)`.

### `content/ab_exercises.js`
`F.Content.abExercises` — ровно 50 объектов (id `a-01`…`a-25`, `b-01`…`b-25`) и `F.Content.abById` (map). Поля описания:
`id, section, number, level(1–5), title, subtopic, mode("choice"|"sequence"|"pairs"), engine("A"|"B"|"C"|"D"), skin("choice"|"bubbles"|"road"|"train"|"bridge"|"garden"|"feeding"|"pairs"), widget(null|"W1".."W6"), strategy?(для b-12:"subtract_parts", b-14:"subtract_from_ten"), generate(rng) -> instance`.

`generate(rng)` возвращает **один** вопрос (≤12 слов в `prompt`, одно задание), детерминированный от `rng`:
- общие поля: `prompt`, `speech` (текст для озвучки), `mode`, `skin`, `hint:{after2, steps:[...]}`, `visual` (объект виджета `{widget:"W1".."W6", data:{...}}` или `null`).
- `choice`: `options:[{id:"o1", label:"48"}]` (3 варианта на ур. 1–2, 4 на ур. 3–5; все различны; ровно один верный), `answerId`.
- `sequence`: `slots:[{id:"s1", fixed:number|null, expected:number|null}]` (ровно один из fixed/expected), `cards:[{id:"c1", label:"55", value:55}]` (число карточек = числу пустых слотов; значения могут повторяться, id уникальны), `answerValues` не нужен — проверка по `expected`.
- `pairs`: `left:[{id,label}]`, `right:[{id,label}]`, `pairs:{leftId:rightId}` (биекция; все правые различны по значению).

Формы данных виджетов (обязательны для M1-C):
- `W1`: `{min, max, step, windowStart, windowEnd, markers:[числа], highlight:[числа]}` (окно 10–12 чисел).
- `W2`: `{left:0..10, right:0..10, item:"chick"|"grain"|"egg"|"apple"|"carrot"|"coin", showEmpty:boolean}`.
- `W3`: `{count:0..20, highlight:[1..20], crossed:[1..20]}`.
- `W4`: `{whole, known, unknown:true}` (целое сверху, известная часть и «?»).
- `W5`: `{missing:[{row:0..9,col:0..9,value}], highlight:[{row,col}]}` (сотенный квадрат 10×10; missing-клетки показываются как «?»).
- `W6`: `{groups:[{count, label?, icon?}], columns?:number}`.

Правила:
- Диапазоны: «а» 1–100; «б» все значения и промежуточные 0–20, ответ 1–20; без отрицательных, деления, дробей; вычитание только из большего.
- Каждый дистрактор — типичная ошибка (±1, ±10, потеря десятка, неверное действие), не равен верному, все различны по записи и значению.
- Для `b-12`/`b-14` подсказка и `visual` соответствуют `strategy`.
- `b-20`/`b-21` — цепочки без скобок; `b-21` — 4 действия (5 чисел).
- `a-25` — один пропуск на ряд (по R2 после FIX).
- В `generate` можно использовать только `F.Util.rng/shuffle/pick` (если M1-A ещё не готов, временно использовать собственный локальный детерминированный rng в тестах, но в финале — `F.Util`).

### `tests/tests_content.js`
Регистрирует тесты: ровно 6 разделов, 25 `a` + 25 `b`, уникальные id, поля заполнены; для каждого упражнения 200 seed-прогонов `generate(rng)` (плюс полный перебор малых диапазонов, где применимо): prompt ≤12 слов, один верный ответ, варианты различны и не равны верному, числа в диапазонах, `sequence`/`pairs` корректны; отдельные тесты-ловушки: b-12/b-14 strategy, b-21 четыре действия, a-25 один пропуск; проверка, что `generate` не бросает и не зацикливается.

## 3. M1-C: движки и экран упражнения (владелец: `src/engines/*`, `src/styles/engines.css`, `tests/tests_engines.js`, `docs/reports/M1_C.md`)

### `engines/widgets.js` (`F.Widgets`)
`render(container, visual)` — строит DOM/SVG виджет W1–W6 по формам из §2; возвращает `{destroy?}`. Требования: крупные элементы, без собственной арифметики, читаемый alt/aria-label, работает на 360px. W1: окно чисел с шагом и подсветкой; W2: две рамки 10 клеток, заполнение слева направо; W3: 20 бусин группами по 5; W4: домик «целое — две части»; W5: сетка 10×10, «?» в missing; W6: группы предметов (точки/иконки).

### `engines/engine_choice.js` (`F.Engines.choice`)
`mount({root, instance, onAnswer})` → `{destroy}`. Рисует виджет (если есть), вопрос, варианты крупными кнопками (≥56–64 px) со скинами `choice|bubbles|garden|feeding|road` (визуально разные, логика одна). Клик по варианту вызывает `onAnswer({optionId, correct})`; движок не начисляет монеты. После неверного ответа помеченный вариант получает класс мягкого гашения (без красного/тряски); управление `applyWrong(optionId)`, `disableOptions(exceptIds)`, `flashCorrect(optionId)`.

### `engines/engine_sequence.js` (`F.Engines.sequence`)
`mount({root, instance, onAnswer})`: слоты (fixed и пустые) и карточки; взаимодействие «тап по карточке → тап по пустому слоту» (drag не обязателен; допустим как улучшение); можно вернуть карточку тапом по занятому слоту. Когда все пустые слоты заполнены, вызывает `onAnswer({values, correct})`; `applyWrong` подсвечивает неверные слоты и возвращает карточки; скины `train|road|bridge|chain`.

### `engines/engine_pairs.js` (`F.Engines.pairs`)
`mount`: левая и правая колонки карточек; тап слева → тап справа; верная пара блокируется с мягкой подсветкой, неверная — снимает выделение; когда все пары собраны, `onAnswer({correct:true})`; `applyWrong` мягко сбрасывает.

### `engines/exercise_ui.js` (`F.ExerciseUI`)
`create({mount, exercise, instance, onComplete, onExit, audio?})` → `{destroy}`. Отвечает за: показ вопроса (текст + при наличии `F.Audio.say(speech)`), выбор движка по `instance.mode`, попытки и лестницу 0/1/2/3:
- 0 ошибок → верно → `onComplete({firstTry:true, attempts:1})`;
- 1 ошибка → мягкое «Попробуем ещё раз», выбранный вариант гаснет/сбрасывается, герои не грустят; при следующем верном `firstTry:false, attempts:2`;
- 2 ошибки → показать `hint.after2` (и применить `disableOptions`/подсветку, оставив минимум один неверный и верный);
- 3+ ошибки → показать шаги `hint.steps` по одному, последний верный выбор делает ребёнок; награда при успехе — всегда 1 монетка (`firstTry:false`).
Повтор озвучки, кнопка «Назад» (вызывает `onExit`), блокировка двойного тапа, таймеров нет, праздник ≤2 с (кнопка «Дальше»). CSS — `src/styles/engines.css`.

### `tests/tests_engines.js`
DOM-тесты (создают элементы в `document.body`): выбор верного/неверного варианта, лестница 0/1/2/3, `firstTry`, запрет двойного начисления, sequence (сборка, неверный порядок), pairs (верная/неверная пара), widgets W1–W6 не бросают и содержат ожидаемые элементы/числа.

## 4. M1-D: ферма, загон, расстановка (владелец: `src/farm/*`, `src/styles/farm.css`, `tests/tests_farm.js`, `docs/reports/M1_D.md`)

Ассеты (готовит оркестратор, положить в `assets/zones/pen/`): `pen_bg.jpg` (чистый фон загона), `romashka.png`, `feeder.png`, `drinker.png`. В сборке они станут `window.FERMA_ASSETS["pen/background"|"pen/romashka"|"pen/feeder"|"pen/drinker"]` (data URI). Для тестов и разработки читать из `assets/zones/pen/` по относительному пути.

### `farm/pen_map.js` (`F.Farm.PEN_MAP`)
Координаты — нормализованные 0..1 относительно изображения 1536×1024 (x вправо, y вниз):
- `roamArea` — полигон в центре/слева (зелёный овал слот-карты): `[[0.14,0.42],[0.55,0.40],[0.74,0.48],[0.76,0.62],[0.62,0.76],[0.36,0.78],[0.17,0.66],[0.12,0.52]]`.
- Якоря: `feeder_1` (x 0.215–0.371, y 0.314–0.383), `feeder_2` (x 0.397–0.553, y 0.314–0.383), `drinker_1` (x 0.706–0.895, y 0.312–0.383). У каждого `{id, accepts:["feeder"]|["drinker"], x, y, w, h}` (центр и размеры).
- `slotLabel`: «Кормушка 1/2», «Поилка».
- Спрайты: `romashka {id:"sheep_romashka", itemId:"sheep_romashka", kind:"animal", label:"Овечка Ромашка", src:"pen/romashka", maxPerZone:12, anchor:[0.5,0.92], footprint:0.055, start:{x:0.42,y:0.58}}`; `feeder {kind:"anchor", accepts:"feeder", src:"pen/feeder", anchor:[0.5,0.8], footprint:{w:0.14,h:0.07}}`; `drinker {kind:"anchor", accepts:"drinker", src:"pen/drinker", anchor:[0.5,0.8], footprint:{w:0.17,h:0.07}}`.
- `isInPolygon(point, polygon)`.

### `farm/placement.js` (`F.Farm.Placement`)
Чистые функции (без DOM):
- `instanceId(itemId, index)` → `itemId + "#" + index` (1-based).
- `sync(state)` — по `state.owned` гарантирует наличие инстансов в `state.placement.pen`: Ромашка #1 уже стоит на старте; кормушка/поилка получают первый совместимый якорь; лишние/неизвестные записи не ломают загрузку.
- `getInstances(state)` — список `{instanceId, itemId, kind, x, y, slotId}`.
- `canPlace(state, instanceId, x, y)` → `{ok, slotId?, snapped?, reason?}`: животное — только внутри `roamArea`; крупный предмет — притягивается к ближайшему свободному совместимому якорю (радиус 0.08) или отклоняется; декор (на будущее) — вне запретов; занятый якорь другим предметом не принимается; при недопустимом сбросе вернуть последнюю валидную позицию.
- `move(state, instanceId, x, y)` — применяет и возвращает результат `canPlace`; без потери предмета.
- `autoArrange(state)` — детерминированно: крупные по якорям, животные — сеткой/кругом в roamArea, ничего не удаляет.
- `snapshot(state)` / `restore(state, snapshot)` — для «Сброса» (только позиции, не собственность).
- `separateAnimals(list)` — мягкое расталкивание пересекающихся следов животных.

### `farm/farm_view.js` (`F.Farm.createView({canvas, state, assets, onStateChange})`)
Canvas 2D; поддерживает `mode: "overview" | "pen"`:
- `overview`: временная схема 3:4 — 13 зон по сетке 12×16 (прямоугольники, подписи; открытые — цветные, закрытые — дымка + «Откроется после…»); кликабельна только зона `pen` (остальные тапы — мягкая подсказка, без перехода). Кнопка «Загон» доступна и в DOM (M1-E).
- `pen`: фон `pen_bg`, спрайты по позициям, сортировка по y (точка земли), лёгкое гуляние Ромашки в `roamArea` (пауза/остановка при reduced motion), хиты; `enterPen()`/`exitPen()`.
- Режим редактирования: `setEdit(true/false)`; drag мышью/пальцем (pointer events) с захватом после 4–6 px; тап-альтернатива «выбрать предмет → тап по слоту/области»; подсветка якорей; при отпускании — `canPlace`; сохранение через `F.Storage.save(state)` и `onStateChange(state)`; кнопки/методы `autoArrange()`, `resetEdit()` (снимок при входе), `placeSelectedAt(x,y)`; отмена drag возвращает предмет.
- `resize()`, `destroy()`; DPR; `touch-action: none` на canvas; `reducedMotion` из `state.settings`.
- `getDebugState()` для тестов (позиции, режим, выбранный объект).

### `tests/tests_farm.js`
Полигоны/якоря: старт Ромашки валиден; кормушка встаёт только на `feeder_1/2`; поилка — только на `drinker_1`; занятый якорь не принимается; животное вне `roamArea` отклоняется; `move` не теряет предмет; `autoArrange` идемпотентна/детерминирована; `snapshot/restore` не меняет `owned`; `separateAnimals` не оставляет сильных пересечений; при наличии DOM — `createView` на подставном canvas не бросает, `setEdit`, `autoArrange`, `resetEdit` меняют `getDebugState()`.

## 5. Волна M1-E (после A–D): оболочка, сборка, интеграция

Владелец: `src/ui/app.js`, `src/styles/app.css`, `src/index.template.html`, `tools/build.py`, `tools/serve.py`, `tests/run_tests.py`, `tests/test_runner.html`, `tests/tests_app.js`, `content/catalog.js`, `index.html`, `docs/reports/M1_E.md`, `README.md` (заготовка).
Экраны M1: меню → ферма (обзор) → загон (чистый фон + спрайты + расстановка) → разделы (а, б; б закрыт до 25/25 «а») → упражнение (движки) → итог микро-серии → простое сообщение о призе/открытии зоны. Магазин M1: простая панель покупок загона (Ромашка 7 до 6 голов, Барашек 9, Козочка 8 — как заглушки-карточки без спрайтов, Кормушка 6, Поилка 6, Навес 10, Резной заборчик 8, Сеновал 10, Колокольчик 4) с транзакцией через `F.Economy.buy` и доставкой-подсказкой «Расставить сейчас / Позже». Для товаров без спрайтов — карточка «скоро» или простой цветной жетон, но покупка и собственность работают. Настройки: звук/голос/движение/опасности; «Взрослым»: экспорт/импорт/сброс (двойное подтверждение). Звук M1: WebAudio-сигналы «верно/мягко/монетка» и `speechSynthesis`-заглушка голоса, если доступна; без внешних файлов.
`tools/build.py`: детерминированно собирает `index.html` из `src/index.template.html`, CSS, JS в порядке §0 и ассетов `assets/zones/pen/*` → `window.FERMA_ASSETS`; маркеры `<!--FERMA_CSS-->`, `<!--FERMA_JS-->`, `/*FERMA_ASSETS*/`; печатает размер и SHA-256; не включает промо/исходные PNG/`mockups/`.
`tests/run_tests.py`: поднимает `http.server` на свободном порту, запускает Chrome/Edge headless (`--headless=new --disable-gpu --dump-dom` или CDP) на `tests/test_runner.html`, читает `<pre id="results">`, печатает итог, код возврата 0 только если все тесты PASS и нет JS-ошибок.

## 6. Критерии приёмки M1 (сводно)

- 50 упражнений а/б валидны на 200+ seed-прогонах каждое; все инварианты R2/архитектуры; b-12/b-14 стратегии; b-21 4 действия; a-25 один пропуск.
- Микро-серия 3–6 разных id; награда 2/1; максимум 50 за раздел; повтор 1/0 и лимит 10/день; ежедневный подарок 5; баланс никогда не отрицателен.
- Загон: чистый фон, Ромашка, кормушка/поилка, drag + тап-альтернатива, якоря, гуляние, глубина, авто/сброс/сохранение; после перезапуска позиции и прогресс на месте.
- Сборка `index.html` открывается с `file://` и по HTTP, работает без внешней сети; на 390×844 и 1280×720 нет горизонтальной прокрутки и перекрытия кнопок.
- Автотесты `tests/run_tests.py` — все PASS; отчёт исполнителя с командами и результатами; затем независимый PASS Kimi-K3.2-Flash.
