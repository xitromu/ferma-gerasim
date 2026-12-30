# M1-A — отчёт исполнителя: ядро «Фермы Герасима»

Дата: 30.12.2026 (обновлено после независимой проверки: закрыты замечания №6, №7, №8). Владелец пакета: `src/core/*`, `tests/tests_core.js`, `tests/self_A.html`, `docs/reports/M1_A.md`. Остальные файлы проекта не изменялись.

## Файлы

- `src/core/util.js` — `F.Util`
- `src/core/storage.js` — `F.Storage`
- `src/core/economy.js` — `F.Economy`
- `src/core/content.js` — `F.Content` (реестр и безопасный fallback)
- `src/core/progress.js` — `F.Progress`
- `tests/tests_core.js` — 31 тест в `window.FermaTests`
- `tests/self_A.html` — автономный прогон тестов и раннер
- `docs/reports/M1_A.md` — этот отчёт

Все файлы — UTF-8 без BOM, без `import/export`, обёрнуты в `(function (F) { "use strict"; ... })(window.Ferma = window.Ferma || {});`. Проверка на CJK/символ замены: 0 совпадений во всех файлах. Внешние сети, CDN, `alert/confirm/prompt`, `eval` не используются.

## Что реализовано

### `F.Util`
`rng(seed)` (mulberry32, числовой или строковый seed через `hashStr`, значения [0,1)), `hashStr` (FNV-1a 32 бит), `shuffle(arr, rng)` (новая перестановка, исходный массив не меняется), `pick`, `clamp`, `deepClone`, `uid(prefix)`, `escapeHtml`, `localDate(now)` → `"YYYY-MM-DD"` по локальному времени, `wordCount` (числа и слова раздельно; тире и союзы отдельными словами не считаются).

### `F.Storage`
- Ключи `ferma_gerasim_save_v1` и `ferma_gerasim_save_v1_backup`.
- `defaultState()`: `schemaVersion: 1`, `contentVersion: "m1-1"`, `updatedAt: 0`, `coins: 0`, `ledger: []`, `completed: {}`, `prizes: []`, `unlockedZones: ["home","pen","well"]`, `owned` (Ромашка = 1), `placement: {pen:{}}`, `series: null`, `daily`, `settings`, `diagnostics`.
- `load()` не бросает: проверяет основное сохранение, при повреждении берёт резервную копию, иначе `defaultState()`. Баланс пересчитывается по журналу, расхождение фиксируется в `diagnostics`. Более новая версия схемы не загружается как старая и не перезаписывается.
- `save(state)` обновляет `updatedAt`. Перед перезаписью в backup копируется текущее основное сохранение **только если оно полностью корректно**: проходит `parseRaw` (разбор JSON + `sanitize` + пересчёт баланса + `basicValid`/`F.Economy.verify`). Синтаксически битая или семантически повреждённая запись (например, с отрицательной суммой события) в резервную копию не копируется и не затирает предыдущий корректный backup.
- `exportJSON(state)` — строка JSON; `importJSON(text)` — строгий разбор без `eval`: проверка размера (≤2 МБ), версии схемы, обязательных разделов, отсутствия неизвестных полей, типов, журнала (id, суммы, типы, дубли id и дублей `txId` покупок, неотрицательный бегущий баланс, совпадение `coins` с суммой журнала), завершённых упражнений (формат + известный раздел + существование в каталоге `F.Content.getExercise`, когда контент загружен), призов и зон (только разрешённые по `F.Content.sections`/каталогу), собственности, расстановки (только разрешённые зоны), серии (раздел, известные id, начисления только за задания серии), настроек; ошибки — понятные русские `Error`. Итог дополнительно сверяется `F.Economy.verify`.
- `sanitize(state)` чистит мусор: опасные ключи (`__proto__`, `constructor`, `prototype`), невалидные записи, неизвестные упражнения/разделы/зоны/призы (фильтруются; без загруженного каталога остаётся проверка формата и диапазона 1..25), гарантирует базовые зоны и подаренную Ромашку.
- `reset()` удаляет оба ключа и возвращает `defaultState()`.
- При недоступном `localStorage` — прозрачный fallback в память.

### `F.Economy`
- Инварианты: баланс = сумма `ledger.amount`; `state.coins` — кэш; отрицательный баланс невозможен; ошибки/подсказки не списывают.
- `rewardExercise` → `{amount, event}`: первое завершение id — 2 с первой попытки / 1 иначе; повтор (`isRepeat: true`) — 1 с первой попытки / 0 иначе, лимит 10 за локальный день (`daily.walkEarned/walkDate` и сверка с журналом); ограничения раздела 50 и курса 300 по ledger; id событий `first:<exerciseId>` и `walk:<exerciseId>:<timestamp>`; дубль id не начисляется; перевод часов назад не даёт повторного дохода.
- `applyDailyGift(state, now)` → `{amount}`: 5 монет за первый вход в локальный день, идемпотентно по дате и id `gift:<date>`, пропуск не наказывает, перевод часов назад блокирует повторную выдачу.
- `ownedCount(state, itemId)`.
- `canBuy(state, item)` → `{ok, reason?: "coins"|"limit"|"unknown", missing?}`.
- `buy(state, item, now, eventId?)` — атомарная покупка: проверка до любых изменений, при нехватке `missing = price - balance`, лимит соблюдается. `event.id` **всегда** формата `buy:<itemId>:<timestamp>:<nonce>`; переданный 4-м аргументом `eventId` (строка, `{eventId}` или `{txId}`) сохраняется отдельным полем события `txId`. Дубль ищется только среди событий `type === "buy"` по `txId`: повтор возвращает `{ok:true, duplicate:true}` без списания и без увеличения собственности; совпадение `txId` с id события другого типа (`gift:...`, `first:...`) дублем покупки не считается.
- `verify(state)` → `{ok, errors}`: дубли id, дубли `txId` покупок (и запрет `txId` у не-покупок), типы и суммы событий, формат id, бегущий баланс, совпадение `coins` с журналом, лимиты раздела 50 / курса 300 / повторов 10 в день / подарка 5 в день и их согласованность с `daily`, корректность `owned`.

### `F.Content`
- `sections`: если `content/sections.js` уже загружен — используется его массив; иначе безопасный fallback из 6 разделов (`a`, `b` — `available:true`, `c`–`f` — `available:false`; призы «Ветерок»/«Светлячок», зоны `coop,field` / `pond,ambarn`). Присваивание `F.Content.sections` из `content/sections.js` после загрузки `core/content.js` поддерживается и не затирается.
- `getSection(id)`.
- `registerExercises` (по разделу или массиву, без перезаписи уже известных id), `getExercise` (реестр, затем `F.Content.abById` / `abExercises`), `getExercisesBySection` (реестр + `abExercises`, без дублей).
- Каталог: `getCatalogById(id)` и `getCatalogList()` читают `F.Content.catalog` / `catalogById` на момент вызова (массив, `{items:[...]}` или словарь); без каталога — `{}` и `[]`. Чужие данные не перезаписываются.

### `F.Progress`
- `SECTIONS` — ленивый геттер к `F.Content.sections`.
- `isCompleted`, `countCompleted`, `isSectionUnlocked` (`a` сразу; `b` после 25/25 `a`; `c`–`f` по цепочке, в M1 закрыты через `available:false`).
- `completeExercise(state, exerciseId, firstTry, now)` сначала проверяет вызов и ничего не меняет при отказе:
  - несуществующий/некорректный id (не по формату, номер вне 1..`levelsCount`, неизвестный раздел, а при загруженном каталоге упражнений — отсутствует в `F.Content.getExercise`) → `{ok:false, reason:"unknown", amount:0, ...}`;
  - закрытый раздел (`isSectionUnlocked === false`, например `b-01` на пустом состоянии) → `{ok:false, reason:"locked", amount:0, ...}`.
  При успехе возвращает `{ok:true, amount, firstCompletion, sectionCompleted, prize, unlockedZones, ...}`: отмечает завершение (`firstTry`, `attempts`, `completedAt`), вызывает `F.Economy.rewardExercise` с `isRepeat: !firstCompletion`, при 25/25 один раз выдаёт приз (`state.prizes` — id приза) и открывает зоны раздела (`a`: `coop`, `field`; `b`: `pond`, `ambarn`), возвращает только что выданное/открытое; повторные вызовы приз и зоны не дублируют. Выдуманные `a-26..a-50` отклоняются и не увеличивают счётчик раздела/не открывают `b`.
- `getPrize`, `getSectionMeta`, `progressPercent`.
- Серия: `startSeries(state, sectionId, size, now)` — 3–6 (по умолчанию 4, с ограничением 3..6) разных незавершённых id раздела (если осталось меньше — сколько есть), детерминированный seed, черновик `{sectionId, ids, index, attempts, currentParams, seed, rewarded}`; `restoreSeries(state)` валидирует и возвращает черновик без начислений; `finishSeries(state)` отдаёт сводку и очищает черновик. `completeExercise` продвигает `index`, пишет `rewarded`; повторное завершение уже оплаченной в серии позиции даёт 0 (защита от повторной выплаты).

## Команда проверки

```powershell
& "C:/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --no-sandbox --dump-dom "file:///C:/projects/GAMES/ferma-gerasim/tests/self_A.html"
```

Общий прогон M1 (после сборки оболочки M1-E):

```powershell
cd C:\projects\GAMES\ferma-gerasim
$env:PYTHONIOENCODING="utf-8"; python tests/run_tests.py
```

## Фактический вывод self_A (30.12.2026)

```
<pre id="results" data-total="31" data-pass="31" data-fail="0" data-js-errors="0">Ферма Герасима — самопроверка M1-A
Тестов: 31

PASS Util.rng детерминирован и возвращает [0,1)
PASS Util.hashStr, shuffle, pick
PASS Util.clamp, deepClone, uid, escapeHtml
PASS Util.localDate и wordCount
PASS Storage.defaultState соответствует схеме
PASS Storage save/load roundtrip
PASS Storage хранит резервную копию и восстанавливает из неё
PASS Storage повреждённый JSON не бросает и даёт defaultState
PASS Storage exportJSON/importJSON roundtrip без eval
PASS Storage importJSON отклоняет ошибки по-русски
PASS Storage.sanitize чистит мусор и сохраняет корректное
PASS Storage reset очищает ключи
PASS Storage не принимает чужие завершения, зоны и призы
PASS Storage.save не копирует семантически битый main в backup
PASS Economy первое завершение 2/1 и идемпотентность
PASS Economy повтор 1/0 и лимит 10 в день
PASS Economy лимит раздела 50 и курса 300 на 150 упражнениях
PASS Economy ежедневный подарок 5 идемпотентен
PASS Economy покупка, нехватка, лимит и повтор eventId
PASS Economy.buy txId: verify, roundtrip, дубль по покупкам, чужие id не дубль
PASS Economy покупка атомарна, баланс никогда не отрицателен
PASS Economy verify находит нарушения журнала и лимитов
PASS Progress: раздел b открывается только после 25/25 раздела a
PASS Progress completeExercise: 2/1, повтор 1/0, отметки
PASS Progress: приз и зоны один раз, в том числе для раздела b
PASS Progress progressPercent, getPrize, getSectionMeta
PASS Progress серия: 3–6 разных незавершённых id
PASS Progress серия: восстановление без повторной выплаты
PASS Progress отклоняет закрытый раздел и неизвестные упражнения
PASS Progress: выдуманный a-26 не закрывает раздел и не открывает b
PASS Content: разделы, реестр упражнений, каталог без перезаписи

ИТОГО: тестов 31, PASS=31, FAIL=0, JS-ОШИБКИ=0</pre>
```

В stderr Chrome — только служебные строки `external_registry_loader_win.cc` о расширениях браузера; JS-ошибок нет (`data-js-errors="0"`, `JS-ОШИБКИ=0`).

## Фактический вывод общего раннера (`tests/run_tests.py`)

```
TOTAL=117 PASS=117 FAIL=0 JS_ERRORS=0
...
Тесты: total=117 pass=117 fail=0 js_errors=0
РЕЗУЛЬТАТ: PASS
```

(в т.ч. все 31 тест ядра, контент, движки, загон, оболочка; `http://` и `file://` меню отрисованы без ошибок).

## Что исправлено по замечаниям ревью

- **№6 (`Economy.buy` + `eventId`)**: `event.id` всегда `buy:<itemId>:<ts>:<nonce>`; переданный `eventId` пишется в `txId`; дубль ищется только среди `type === "buy"` по `txId`; `txId` добавлен в допустимые ключи события (`sanitize`, импорт, `verify`, `EVENT_KEYS`). Тесты: покупка с `my-custom-tx` → `verify.ok`, `exportJSON → importJSON` roundtrip, повтор с тем же `txId` не списывает, `txId` с префиксами `gift:`/`first:` не считается дублем покупки; `verify` ловит дубль `txId`.
- **№7 (`Progress.completeExercise` и импорт)**: `completeExercise` отклоняет неизвестный id (`reason:"unknown"`) и закрытый раздел (`reason:"locked"`) без изменения состояния; при загруженном каталоге упражнений дополнительно требует наличие id в `F.Content.getExercise`; без контента (ядро/`self_A`) остаётся проверка формата, раздела, диапазона 1..25 и совместимость. `Storage.importJSON`/`sanitize` проверяют/фильтруют завершённые упражнения (известный раздел, диапазон, наличие в каталоге), зоны (базовые + `opensZones` разделов + зоны каталога), призы (только `prize.id` разделов), зоны расстановки и серии. Тесты: `b-01` на пустом состоянии → `locked`; выдуманные `a-26`/`a-00`/`g-01` → `unknown`; `a-26..a-50` не увеличивают счётчик и не открывают `b`; импорт с `a-26`, чужим разделом `zz-01`, зоной `hacked_zone`, призом `prize_hack` отклоняется по-русски; `sanitize` их вычищает.
- **№8 (`Storage.save` и backup)**: в backup копируется только семантически корректный main (через `parseRaw`: разбор, `sanitize`, пересчёт баланса, `basicValid`/`Economy.verify`). Тест: корректный main+backup → в main семантически битый JSON (`amount:-999`) → `load()` берёт backup → `save(...)` не заменяет backup битым main. Формулировка в этом отчёте уточнена.

## Известные ограничения

- `content/sections.js`, `content/ab_exercises.js`, `content/catalog.js` принадлежат другим исполнителям; в `self_A` проверен fallback разделов и реестр на тестовом разделе `zz` (с очисткой после теста), а также работа catalog-хелперов с подставным каталогом. В общем раннере с реальным контентом все 31 тест ядра также PASS.
- Миграций старых схем нет (есть только `schemaVersion: 1`); сохранение с более новой версией не загружается и не перезаписывается старым кодом.
- `verify` и импорт знают типы событий `first`, `walk`, `gift`, `buy`; при добавлении новых типов доходов/расходов в следующих волнах их нужно внести в проверки.
- `completeExercise` возвращает `{ok:false, reason}` для неизвестного id/закрытого раздела вместо исключения; UI вызывает только открытые существующие id и проверяет результат как раньше (поля `amount`, `firstCompletion`, `sectionCompleted`, `prize`, `unlockedZones` сохранены).
- Черновик серии хранит `attempts` и `currentParams` как поля контракта, но их изменение во время прохождения — забота экранного слоя (M1-E); ядро само продвигает серию только в `completeExercise` для текущего id.
- `wordCount` считает предлоги и частицы словами, не считает союзы и тире; формулировки контента должны укладываться в 12 слов по этому правилу.
