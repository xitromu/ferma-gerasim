# M3-C — отчёт: забота о животных, рост, карточки, трюки и аксессуары (30.12.2026)

Исполнитель: агент M3-C. Работа только в своих файлах из `docs/M3_CONTRACTS.md` §4: `src/care/care.js`, `src/styles/care.css`, `tests/tests_care.js`, `tests/self_M3_care.html`, `docs/reports/M3_C.md`. `core/*`, `content/*`, `ui/*`, `engines/*`, `tools/*`, `tests/test_runner.html`, `tests/run_tests.py`, `tests/tests_core.js`, чужие папки, git/коммиты/push не трогались.

## Файлы

| Файл | Что сделано |
|---|---|
| `src/care/care.js` | новый `F.Care` (ES5, IIFE, без внешних зависимостей): каталог 12 механик, `ensure/getAnimal/isOwned/canFeed/feed/setAccessory/listAnimalUpgrades/describe/stageName/milestoneInfo`, чистые правила мини-игр, `canFeedNow/afterTaskSuggestion`, `foodFor/listOwnedAnimals` |
| `src/styles/care.css` | базовые стили панели «Покормить», карточек животных/механик/мини-игр, прогресса и стадий, кнопок ≥56–64 px, адаптив 360–420 / 1280, reduced-motion; без внешних ресурсов |
| `tests/tests_care.js` | 44 теста `window.FermaTests` |
| `tests/self_M3_care.html` | самопроверка: util/storage/economy → care → tests_care, раннер с `data-total/pass/fail/js-errors` |
| `docs/reports/M3_C.md` | этот отчёт |

## API `F.Care`

Все функции мягкие: на `null`/мусоре не бросают, отрицательных значений и штрафов не создают, монеты/`ledger` не трогают.

### Каталог механик

- `F.Care.CATALOG` (алиасы `F.Care.MECHANICS`, `F.Care.mechanics` — один и тот же массив) — 12 объектов.
  Поля каждой механики: `id`, `name`, `desc`, `kind` (`"minigame" | "step" | "state" | "reaction"`), `minigame` (boolean, = `kind === "minigame"`), `zones` (подмножество 13 зон), `animals` (подмножество 17 животных каталога), `later: true` («Позже»), `noPenalty: true` («без штрафа»); у пошаговых/состояний — `steps`/`states`/`reactions`/`milestones` для подсказок UI.
- `F.Care.getMechanic(id)` → объект механики или `null` (неизвестный/нестроковый id).
- `F.Care.ANIMALS` — 17 встроенных животных `{id, name, zoneId, food}` (`food`: `grain|veggies|fish`); `F.Care.UPGRADES` — 12 встроенных `animal_*`.
- `F.Care.foodFor(animalId)` → `{category, label, options:[{id,label}]}` (2–3 иконки корма: зерно/овощи/корм для рыбок/косточка; `dog`/`pirat` → косточка+пряник; неизвестный id → овощи). Копия, менять результат безопасно.
- `F.Care.listOwnedAnimals(state)` → массив id купленных животных (в порядке `ANIMALS`, только `owned[id] > 0`).

### Состояние и забота

- `F.Care.ensure(state)` — нормализует `state.care = { [animalId]: {feedings, stage, cards, accessory, lastFedAt} }`, ничего не создаёт и не меняет вне `care`; `null`/не-объект → `null`. Битые записи чинятся: `feedings` целое ≥0, `cards = max(данное, floor(feedings/3))`, `stage = max(данное 0..2, min(2, floor(feedings/3)))`, `accessory` только из 12 известных `animal_*` или `null`, `lastFedAt` число ≥0. Лишние поля записи и опасные ключи (`__proto__` и т.п.) удаляются; повторный вызов идемпотентен.
- `F.Care.getAnimal(state, animalId)` → нормализованная запись (создаёт при необходимости; возвращает живой объект `state.care[id]`). Битый id не бросает (возвращает временную нулевую запись).
- `F.Care.isOwned(state, animalId)` — `state.owned[animalId] > 0` (Ромашка `sheep_romashka` уже в `owned` по умолчанию). `F.Care.canFeed(state, animalId)` — синоним `isOwned`.
- `F.Care.feed(state, animalId, opts)` → результат:
  ```
  { ok, reason?, duplicate?, feedings, stage, cards,
    milestone, cardUnlocked, trick, trickName,
    accessoryUnlocked, tricksUnlocked[], accessoriesUnlocked[], cardsUnlocked,
    coinsAdded: 0, message }
  ```
  - Не куплено/битый id/битый state → `{ok:false, reason:"not_owned"|"invalid", coinsAdded:0, ...}`; запись в `care` при отказе не создаётся, состояние не меняется.
  - `opts.portions` (по умолчанию 1; отрицательное/ноль/мусор → 1; максимум 1000) прибавляется к `feedings`; счётчики никогда не уменьшаются.
  - `opts.now` (число/`Date`/строка) → `lastFedAt`; по умолчанию `Date.now()`.
  - `opts.eventId` — идемпотентность: повтор уже применённого id возвращает `{ok:true, duplicate:true, feedings/stage/cards текущие, milestone:false, cardUnlocked:false, trick:null, accessoryUnlocked:null, coinsAdded:0}` и ничего не меняет (включая `lastFedAt`).
  - `coinsAdded` всегда `0`; `state.coins`, `state.ledger`, `state.owned` не меняются никогда.
  - `message` — короткая добрая фраза без упрёков/голода; на рубеже сообщение про новую карточку/трюк.
  - Трюки: `trick: "trick_bell"` (`trickName: "Колокольчик-трюк"`), `trick: "trick_bow"` (`trickName: "Бантик-трюк"`).
- `F.Care.setAccessory(state, animalId, upgradeId|null)` → `{ok, reason?, accessory}`.
  - `null`/`undefined` — снять (`{ok:true, accessory:null}`).
  - Строка: только из 12 `animal_*` (`reason:"unknown"` для чужих id, включая `feeder`, `bell`, `animal_unknown`) и только при `state.owned[upgradeId] > 0` (`reason:"not_owned"`), иначе состояние не меняется. Успех пишет `state.care[animalId].accessory`.
- `F.Care.listAnimalUpgrades()` → свежие копии 12 товаров `{id, name, price, accessory, treat, short, kind:"animal_upgrade"}`; id/цены — по `M3_CONTRACTS.md` §1 (сумма 68), при наличии `F.Content.getCatalogById` имя/цена подтягиваются из каталога. `accessory:true` — надеваемые (колокольчик, бантик, попона, шляпка, шарф, ленточка, дождевик); `treat:true` — лакомства (`animal_lunch`, `animal_cookie`).
- `F.Care.stageName(stage)` → `0 "Малыш"`, `1 "Подросток"`, `>=2 "Взрослый"`; мусор/отрицательное → `"Малыш"`.
- `F.Care.milestoneInfo(feedings)` → `{feedings, cards, stage, stageName, nextAt, remaining, next:{card, cardNumber, stage, trick, trickName, accessory, accessoryName}, text, later:true, noPenalty:true}`. `nextAt` — следующее кратное 3; `next` описывает награду: 1-й рубеж — карточка + `trick_bell` + `animal_bell`; 2-й — карточка + `trick_bow` + `animal_bow`; 3-й — карточка + `animal_raincoat`; далее — только карточка. `text` — готовая фраза («Ещё 2 кормления — и новая карточка с аксессуаром «Бантик-бабочка».»).
- `F.Care.describe(state, animalId)` → строка для альбома (не мутирует состояние):
  - 0 кормлений: `Малыш · карточки 0 · трюков пока нет`;
  - 3: `Подросток · карточки 1 · трюк: колокольчик`;
  - 6: `Взрослый · карточки 2 · трюки: колокольчик и бантик`;
  - 9+: `Взрослый · карточки 3 · трюки: колокольчик и бантик`;
  - если надет аксессуар — в конец ` · аксессуар: бантик` (короткое имя).

### Правила роста (единые)

| Кормлений | cards | stage | milestone | trick | accessoryUnlocked |
|---|---|---|---|---|---|
| 1–2 | 0 | 0 Малыш | нет | — | — |
| 3 | 1 | 1 Подросток | да | `trick_bell` | `animal_bell` |
| 4–5 | 1 | 1 | нет | — | — |
| 6 | 2 | 2 Взрослый | да | `trick_bow` | `animal_bow` |
| 7–8 | 2 | 2 | нет | — | — |
| 9 | 3 | 2 | да | — | `animal_raincoat` |
| 12, 15, … | +1 | 2 | да | — | — |

`cards = floor(feedings/3)`, `stage = min(2, floor(feedings/3))`, `milestone` = число пересечённых кратных 3 > 0 (в т.ч. при `portions > 1`), `cardUnlocked === milestone`. Если `portions` пересекает несколько рубежей, возвращаются массивы `tricksUnlocked`/`accessoriesUnlocked`/`cardsUnlocked`, а `trick`/`accessoryUnlocked` — последние открытые. Рост не выдаёт `owned` и монеты: открытый аксессуар — подарочный знач=`accessoryUnlocked` (M3-E показывает его в награде/альбоме), надеть купленный аксессуар можно через `setAccessory`.

### Идемпотентность `eventId`

Последние 20 `eventId` хранятся в записи животного в не-enumerable свойстве `lastEvents` (доступно как `rec.lastEvents`, но не попадает в `JSON.stringify`). Это сделано намеренно: `core/storage.js` M3-B валидирует в `care` ровно 5 полей контракта (`feedings, stage, cards, accessory, lastFedAt`) и отклоняет лишние при импорте. Поэтому экспорт/импорт с `care` проходит без ошибок, а окно идемпотентности (20 событий) живёт в памяти текущей сессии; после полного перезапуска из файла история `eventId` не переносится (повторный тап одного и того же события возможен только в рамках сессии). `F.Care.ensure` при загрузке заново создаёт пустой `lastEvents`.

### Чистые правила мини-игр (без DOM/таймеров/монет, `noPenalty:true`)

- `F.Care.miniPourGrainGrade(level, taps)` — `level` = цель (1..10, по умолчанию 3), `taps` = насыпано. → `{ok, grade/status: "empty"|"under"|"exact"|"over", level, target, taps, diff, remaining, excess, noPenalty:true, message}`. `ok` только при `taps === target`.
- `F.Care.miniFetchWater(buckets, target)` — `buckets`: число набранных вёдер (0..) или массив состояний вёдер (длина = цель), либо `{filled, target}`; `target` 1..3 (по умолчанию 1; для массива — длина). → `{ok, done, status: "empty"|"partial"|"full"|"extra", filled, target, remaining, excess, steps:[{index,label,done}], noPenalty:true, message}`.
- `F.Care.miniPullCarrot(pulled, target)` — `target` 1..12 (по умолчанию 3). → `{ok, done, over, status: "empty"|"partial"|"done"|"extra", pulled, target, remaining, excess, progress (0..1), noPenalty:true, message}`.
- `F.Care.canFeedNow(state, animalId?)` → `{ok, reason?}`: с `animalId` — `isOwned` (`not_owned`); без — есть ли хоть одно животное (`no_animals`). Время/голод не проверяются — кормить можно всегда.
- `F.Care.afterTaskSuggestion(state, opts)` — `opts: {taskCount|tasks, every (3..5, по умолчанию 3), later?, declined?, justFed?}`. → `{show, reason?, laterAllowed:true, every, tasks, remaining?, animalId?, animals?, message}`. Приглашение после ≥`every` упражнений, если есть животные; `later:true` → `show:false, reason:"later"` с доброй фразой; состояние не мутирует, долг не копится и не сгорает.

## 12 механик (каталог)

| id | Название | kind | Зоны |
|---|---|---|---|
| `tap_feed` | Покормить тапом | minigame | pen, coop, pond, cowshed, stable, garden, doghouse, home |
| `bring_feed` | Принести корм из амбара | step | pen, coop, cowshed, stable, ambarn |
| `pour_water` | Налить воды из колодца | step | well, pond |
| `harvest` | Собрать урожай и сено | step | pen, coop, pond, cowshed, stable, garden, field |
| `portion_trough` | Кормушка с порцией | step | pen, coop, cowshed, stable, ambarn |
| `feed_after_task` | Покорми после задания | state | все 13 зон |
| `fullness_no_hunger` | Сытость без тревог | state | все 13 зон |
| `animals_thank` | Животные благодарят | reaction | все 13 зон |
| `grow_gifts` | Рост и подарки | reaction | все 13 зон |
| `mini_pour_grain` | Мини-игра «Насыпь зерно» | minigame | coop, ambarn, field |
| `mini_fetch_water` | Мини-игра «Набери воды» | minigame | well, pond, garden |
| `mini_pull_carrot` | Мини-игра «Собери морковку» | minigame | pen, field, garden, stable, cowshed |

У всех `later:true` («Позже» всегда доступно) и `noPenalty:true` (ошибка/бездействие — только мягкая реакция 0–2 с, без таймеров, штрафов и упрёков).

## Аксессуары и цены (синхронизировано с M3_CONTRACTS §1)

`animal_bell` «Колокольчик-медальон» 6 (надев.) · `animal_bow` «Бантик-бабочка» 5 (надев.) · `animal_blanket` «Тёплая попона» 8 (надев.) · `animal_hat` «Соломенная шляпка» 7 (надев.) · `animal_scarf` «Шарф в клеточку» 5 (надев.) · `animal_lunch` «Сытный обед» 6 (лакомство) · `animal_bedding` «Мягкая подстилка» 8 · `animal_ball` «Мяч-игрушка» 5 · `animal_brush` «Расчёска-щёточка» 4 · `animal_cookie` «Пряник-лакомство» 4 (лакомство) · `animal_ribbon` «Ленточка-бантик» 4 (надев.) · `animal_raincoat` «Попона-дождевик» 6 (надев.). Сумма 68.

## Фактический вывод тестов

Команда:

```
"C:/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --no-sandbox --allow-file-access-from-files --dump-dom "file:///C:/projects/GAMES/ferma-gerasim/tests/self_M3_care.html"
```

Результат (30.12.2026, после правок): `data-total="44" data-pass="44" data-fail="0" data-js-errors="0"`, `<title>M3-C PASS</title>`.

```
Ферма Герасима — самопроверка M3-C
Тестов: 44

PASS Care: есть F.Care и 12 механик каталога с обязательными полями
PASS Care: 4 мини-игры, 4 пошаговых, состояния и реакции
PASS Care: тексты механик без упрёков и голода
PASS Care: getMechanic находит механику и возвращает null для чужого id
PASS Care: listAnimalUpgrades — 12 товаров с id/ценами из контракта, сумма 68
PASS Care: listAnimalUpgrades синхронизируется с каталогом, если он доступен
PASS Care.ensure: отсутствующий и битый care не бросает и создаётся
PASS Care.ensure: нормализует битые записи животных
PASS Care.ensure: не меняет поля вне care и идемпотентен
PASS Care.getAnimal: создаёт нормализованную запись и не бросает
PASS Care.isOwned / canFeed: только купленные животные, Ромашка в owned
PASS Care.feed: некупленное животное — отказ без изменений состояния
PASS Care.feed: 12 кормлений — стадии 0→1→2, карточки 0→4, трюки и аксессуары на 3/6/9
PASS Care.feed: milestone ровно на 3/6/9/12, без ложных срабатываний
PASS Care.feed: монеты и ledger не меняются (0 монет за уход)
PASS Care.feed: добрые сообщения без упрёков, отличаются на рубеже
PASS Care.feed: идемпотентность по eventId — повтор не увеличивает
PASS Care.feed: повтор eventId на рубеже не выдаёт карточку и трюк дважды
PASS Care.feed: последние eventId хранятся до 20
PASS Care.feed: без eventId каждое кормление увеличивает
PASS Care.feed: opts.portions прибавляет порции и обрабатывает рубежи
PASS Care.feed: большое количество порций пересекает несколько рубежей
PASS Care.feed: несколько животных растут независимо
PASS Care.feed: счётчики никогда не уменьшаются и не отрицательны
PASS Care.feed: lastFedAt из opts.now и по умолчанию
PASS Care.feed: не трогает state.owned
PASS Care.setAccessory: надеть купленный аксессуар и снять
PASS Care.setAccessory: отказ для некупленного, чужого id и битых аргументов
PASS Care.setAccessory: любой из 12 animal_* при owned>0 надевается
PASS Care.stageName: Малыш / Подросток / Взрослый и мягкая обработка мусора
PASS Care.describe: строка для альбома без побочных изменений
PASS Care.describe: показывает надетый аксессуар
PASS Care.milestoneInfo: подсказка о следующем подарке
PASS Care.miniPourGrainGrade: недосыпал / до риски / пересыпал / пусто
PASS Care.miniFetchWater: 1–3 ведра, число и массив, без штрафа
PASS Care.miniPullCarrot: пусто / частично / собрано / лишние
PASS Care.canFeedNow: покормить можно всегда, когда животное на ферме
PASS Care.afterTaskSuggestion: предложение после 3–5 упражнений и нормальное «Позже»
PASS Care.afterTaskSuggestion: не мутирует состояние и «Позже» не создаёт долг
PASS Care.foodFor и listOwnedAnimals: подсказки для мини-игры tap_feed
PASS Care: Storage export/import сохраняет care (или мягко пропускает до M3-B)
PASS Care: устойчивость — мусорные входы не бросают, отрицательных значений нет
PASS Care.feed: форма результата (обычная и рубежная)
PASS Care: список животных и аксессуаров согласован с каталогом

ИТОГО: тестов 44, PASS=44, FAIL=0, JS-ОШИБКИ=0
```

Storage-тест автоматически перешёл на строгую ветку: `storage.js` M3-B уже знает `care`, экспорт/импорт с 5 полями проходит, `lastEvents` не сериализуется.

## Что нужно знать M3-E

1. **Подключение**: `src/care/care.js` после `core/*` (достаточно `util` при желании), стили `src/styles/care.css` в сборку. `F.Care` не требует `F.Content` (имена/цены — встроенные, каталог лишь уточняет).
2. **Кормление**: после завершения любой мини-игры/шага вызвать
   `var res = F.Care.feed(state, animalId, { eventId: "feed:<animalId>:<ts>:<nonce>", now: Date.now() });`
   Монет не начислять (их и нет: `res.coinsAdded === 0`). `eventId` передавать всегда — защищает от двойного тапа/повторного клика. После `res.ok` сохранить состояние (`F.Storage.save(state)`), показать `res.message`, сердечки/трюк (`res.trick` — `trick_bell`/`trick_bow`), а при `res.milestone` — награду: карточку (`res.cards`), `res.trickName`, `res.accessoryUnlocked` (id) — имя брать из `F.Care.listAnimalUpgrades()`.
3. **Аксессуары**: надеть купленный — `F.Care.setAccessory(state, animalId, upgradeId)` (только если `state.owned[upgradeId] > 0`; иначе `{ok:false, reason:"not_owned"|"unknown"}`); снять — `setAccessory(state, animalId, null)`. Открытый за рост аксессуар (`res.accessoryUnlocked`: `animal_bell`, `animal_bow`, `animal_raincoat`) — подарочный, `owned` не меняет; показывать как награду/значок в альбоме, а надеть через `setAccessory` можно только купленный товар.
4. **Альбом**: `F.Care.describe(state, animalId)` — готовая строка (стадия · карточки · трюки · аксессуар); стадия отдельно — `F.Care.stageName(rec.stage)`; прогресс/следующая награда — `F.Care.milestoneInfo(rec.feedings)` (`text` для подписи); запись — `F.Care.getAnimal(state, animalId)`; список животных — `F.Care.ANIMALS` (или `F.Care.listOwnedAnimals(state)` для купленных), зона — `animal.zoneId`.
5. **Панель «Покормить»**: `F.Care.CATALOG` фильтровать по `m.zones.indexOf(zoneId) !== -1`; карточки — `.care-mech-card.care-mech-card--<kind>`, у мини-игр `m.minigame === true`; «Позже» — `.care-btn--later` всегда активна (никаких таймеров/голода/долгов). Для `tap_feed` корм — `F.Care.foodFor(animalId)` (`options` 2–3 иконки); правило «не тот корм» — чисто визуальное (фырканье, корм возвращается), `feed` вызывает только успешный исход.
6. **Мини-игры**: чистые проверки — `miniPourGrainGrade(level, taps)`, `miniFetchWater(buckets, target)`, `miniPullCarrot(pulled, target)`; `status`/`grade` — для анимаций/подсказок, `message` — текст, `ok` — когда цель достигнута; при `ok` вызывать `feed`. Ошибка/пересыпал/пролил — без штрафа (`noPenalty:true`), повтор сразу.
7. **После задания**: `F.Care.afterTaskSuggestion(state, { taskCount, every: 3|5, later })` — показывать блок `.care-suggestion`, когда `show === true`; по «Позже» просто скрыть (передать `later:true` при следующем вызове при необходимости) — состояние не меняется.
8. **CSS-классы** (`src/styles/care.css`): `.care-panel`, `.care-head`, `.care-title`, `.care-subtitle`; `.care-animal-card`, `.care-animal-row`, `.care-animal-name`, `.care-stage` (+ `--teen`, `--adult`), `.care-accessory`; `.care-progress`, `.care-dots`, `.care-dot.is-done`, `.care-progress-text`; `.care-cards-row`, `.care-card-chip` (+ `.is-unlocked`, `.is-just`), `.care-trick-badge` (+ `.is-locked`); `.care-mech-grid`, `.care-mech-card` (+ `--minigame/--step/--state/--reaction`, `.is-selected`, `.is-done`), `.care-mech-icon`, `.care-mech-title`, `.care-mech-desc`, `.care-mech-badge`; `.care-mini` (+ `--grain/--water/--carrot/--tap`), `.care-mini-head`, `.care-mini-title`, `.care-mini-hint`, `.care-mini-stage`, `.care-mini-controls`, `.care-grain`, `.care-grain.is-extra`, `.care-grain-mark`, `.care-buckets`, `.care-bucket` (+ `.is-full`, `.is-filling`), `.care-bucket__label`, `.care-carrot-row`, `.care-carrot` (+ `.is-pulled`), `.care-carrot__top`, `.care-basket`, `.care-food-row`, `.care-food-option` (+ `.is-selected`), `.care-animal-target` (+ `.is-happy`, `.is-pout`), `.care-hearts`, `.care-heart` (+ `.is-caught`), `.care-thanks`; `.care-reward`, `.care-reward-title`, `.care-reward-badges`; `.care-suggestion`, `.care-suggestion-text`; `.care-actions`, `.care-btn` (+ `--primary`, `--later`, `--small`), `.care-link`. Кнопки 64 px (58 px на ≤420), reduced-motion поддерживает `.reduced-motion` и `prefers-reduced-motion`. Иконки в разметке — только текст/эмодзи или CSS, без внешних ресурсов.
9. **Тексты-ориентиры**: обычное кормление — «Спасибо! Питомец сыт и весел.»; 3-е — «Новая карточка в альбоме! Малыш подрос до подростка и выучил трюк «Колокольчик-трюк».»; 6-е — «…взрослый питомец с трюком «Бантик-трюк».»; 9-е — «…открылся аксессуар «Попона-дождевик».»; «Позже» — «Потом покормим — питомцы сыты и просто соскучились.». Все строки без слов вины/голода (проверяется тестом).
10. **Совместимость**: `state.care` в формате контракта (`{feedings, stage, cards, accessory, lastFedAt}`); `ensure` можно звать при входе в ферму/альбом/панель (идемпотентно, вне `care` ничего не трогает). После импорта старого сохранения без `care` — `ensure` добавит пустой объект.
