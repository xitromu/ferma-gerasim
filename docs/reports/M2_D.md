# M2-D — каталог 104/990, разделы c/d, призы и зоны (отчёт, 30.12.2026)

Исполнитель: M2-D. Источники: `docs/M2_CONTRACTS.md` §1–2, §4–5, `docs/ARCHITECTURE.md` §3.10, §5.1, §6, `docs/DECISIONS.md`, `research/R5_farm_world.md` §4 (после FIX_R5), `research/RECHECK_2_R1_R5.md`.

## 1. Файлы

| Файл | Действие |
|---|---|
| `src/content/catalog.js` | Переписан: 104 платные позиции / 990 монет, 13 зон, 6 призов, хелперы `getZone`, `getCatalogByZone`, `getPrizeById`, `isItemAvailable`, `getCatalogSummary` |
| `src/content/sections.js` | Переписан: `c`/`d` — `available:true`; зоны и призы по M2_CONTRACTS §2; старые id `korovnik`/`saray` убраны |
| `src/core/content.js` | Обновлён `FALLBACK_SECTIONS` под M2 (`c`/`d` доступны, зоны `cowshed`/`tractor`, `stable`/`doghouse`, приз `c` в `home`) |
| `src/core/progress.js` | `contentHasExercises()` дополнен `sectionHasExercises(section)`: известное упражнение требуется только у раздела, у которого уже зарегистрированы упражнения; c/d работают до прихода `mult_exercises.js` (M2-B) |
| `tests/tests_core.js` | 2 минимальные правки под M2: (1) Content — `c`/`d` `available:true`, `e`/`f` `false`; (2) Progress — после 25/25 `b` раздел `c` открыт, `d` закрыт до `c`, `e`/`f` закрыты. Остальные проверки M1 сохранены, число тестов ядра прежнее (31) |
| `tests/tests_content.js` | **Вне списка моих файлов, вынужденная совместимость (2 строки):** в ожидаемой таблице разделов `c` теперь `zone:"home"`, `zones:["cowshed","tractor"]`, `available:true`, у `d` — `available:true`. Без этого `self_B.html` (он грузит `sections.js` + `tests_content.js`) падал на устаревшей M1-таблице |
| `tests/tests_m2_catalog.js` | Новый: 12 тестов M2-D (43 всего вместе с 31 тестом ядра) |
| `tests/self_M2_catalog.html` | Новый стенд: core + sections + catalog + tests_core + tests_m2_catalog, без движков и оболочки |
| `src/core/storage.js`, `src/core/economy.js` | **Не менялись** — проверено тестами: Storage уже берёт зоны из `sections.opensZones`/призов/`catalog.zones`, призы — из `sections`, `owned` не ограничивает id товара; Economy.buy проверяет цену/лимит/баланс |
| `docs/reports/M2_D.md` | Этот отчёт |

## 2. Каталог

### 2.1 Сводка (сходится тестом)

| Категория | Позиций | Сумма | Примечание |
|---|---:|---:|---|
| Животные | 17 | 385 | 50 голов всего: 49 покупных + 1 подаренная Ромашка (Ромашка: 7×5=35) |
| Улучшения | 70 | 509 | все `limit:1`, во всех 13 зонах |
| Лакомства | 8 | 35 | `zoneId:"farm"`, `limit:1`, 7 — `opensAfter:"first_animal"`, «Медовые пряники» — `"e"` |
| Декор | 9 | 61 | `limit:1`, открытие: a — 3, b — 2, c — 1, d — 2, e — 1 |
| **Итого платного** | **104** | **990** | 385+509+35+61 |
| Призы (витрина) | 6 | не продаются | `price:null`, `forSale:false`, `rarity:"памятная"`, не входят в `items` |

Поля товара: `id` (латиница `^[a-z][a-z0-9_]*$`, стабильные), `name`, `kind` (`animal`/`upgrade`/`treat`/`decor`), `price`, `limit`, `zoneId` (зона каталога; у лакомств `"farm"`), `opensAfter` (`"start"`/`"a"`..`"e"`/`"first_animal"`), `rarity` (`"обычная"` 3–6 / `"тёплая"` 7–12 / `"золотая"` 13–25 — проверяется тестом), `sprite`, `desc`; у Ромашки дополнительно `gifted:1`.

Спрайты: только `sheep_romashka→"pen/romashka"`, `sheep_ram→"pen/ram"`, `goat→"pen/goat"`, `feeder→"pen/feeder"`, `drinker→"pen/drinker"`, у остальных `null`.

`F.Content.catalog = { items, zones, byId, zonesById, prizes, prizesById }`. `getCatalogById`/`getCatalogList` работают через `catalog.items` (специально не задаём `F.Content.catalogById`, чтобы M1-тест подмены `F.Content.catalog` проходил). Призы в `getCatalogById` не попадают — для них `F.Content.getPrizeById(id)` или `catalog.prizes`.

### 2.2 Животные (17 / 385 / 50 голов)

| id | Имя | Цена | Лимит | Зона | Открытие | Редкость | Спрайт |
|---|---|---:|---:|---|---|---|---|
| sheep_romashka | Овечка Ромашка | 7 | 6 (1 подарена) | pen | start | тёплая | pen/romashka |
| sheep_ram | Барашек Бублик | 9 | 2 | pen | start | тёплая | pen/ram |
| goat | Козочка Мила | 8 | 4 | pen | start | тёплая | pen/goat |
| chick | Цыплёнок Пискун | 4 | 3 | coop | a | обычная | — |
| hen | Курочка Пеструшка | 6 | 5 | coop | a | обычная | — |
| rooster | Петушок Голосистый | 8 | 2 | coop | a | тёплая | — |
| goldfish | Золотая рыбка | 3 | 6 | pond | b | обычная | — |
| carp | Карп-полосатик | 4 | 4 | pond | b | обычная | — |
| duck | Уточка Кряква | 7 | 3 | pond | b | тёплая | — |
| goose | Гусь Гоша | 10 | 3 | pond | b | тёплая | — |
| hamster | Хомяк Федя | 5 | 1 | ambarn | b | обычная | — |
| calf | Телёнок Рыжик | 12 | 2 | cowshed | c | тёплая | — |
| cow_zorka | Корова Зорька | 18 | 2 | cowshed | c | золотая | — |
| cow_nochka | Корова Ночка | 18 | 1 | cowshed | c | золотая | — |
| pony | Пони Пряник | 15 | 2 | stable | d | золотая | — |
| horse_raduga | Лошадка Радуга | 20 | 1 | stable | d | золотая | — |
| rabbit | Кролик Пушок | 8 | 3 | garden | e | тёплая | — |

### 2.3 Улучшения по зонам (70 / 509)

| Зона (id) | Позиций | Сумма | Открытие |
|---|---:|---:|---|
| home — Дом фермера | 5 | 32 | start |
| pen — Загон | 6 | 44 | start |
| well — Колодец | 5 | 32 | start |
| coop — Курятник | 5 | 34 | a |
| field — Поле с пугалом | 5 | 28 | a |
| pond — Прудик | 6 | 51 | b |
| ambarn — Амбар | 5 | 30 | b |
| cowshed — Коровник | 5 | 36 | c |
| tractor — Сарай с трактором | 6 | 47 | c |
| stable — Конюшня | 6 | 47 | d |
| doghouse — Будка Пирата | 5 | 37 | d |
| garden — Сад | 6 | 49 | e |
| apiary — Пасека | 5 | 42 | e |
| **Итого** | **70** | **509** | |

Сохраняемые M1-id загона: `feeder` (Ясли-кормушка, 6), `drinker` (Поилка-корыто, 6), `shelter` (Навес-домик для овец, 10), `fence` (Резной заборчик, 8), `hayloft` (Сеновал, 10), `bell` (Колокольчик на столбе, 4 — теперь `kind:"upgrade"`, не `decor`). Остальные id — с префиксом зоны (`home_*`, `well_*`, `coop_*`, `field_*`, `pond_*`, `ambarn_*`, `cowshed_*`, `tractor_*`, `stable_*`, `doghouse_*`, `garden_*`, `apiary_*`). Актуальные названия R5 FIX: `pond_boat` — «Лодка-плоскодонка», `tractor_coloring` — «Раскраска «Солнышко»», `garden_apple` — «Яблоня «Антоновка»», `field_scarecrow` — «Новое пугало в шляпе (замена старого)», `decor_arch` — «Праздничная арка».

### 2.4 Зоны (13, id по M2_CONTRACTS §2)

| id | Название | c0–c1 | r0–r1 | Открытие |
|---|---|---|---|---|
| home | Дом фермера | 0–3 | 9–12 | старт |
| pen | Загон для скота | 7–11 | 10–13 | старт |
| well | Колодец | 4–6 | 10–12 | старт |
| coop | Курятник | 0–2 | 3–5 | a |
| field | Поле с пугалом | 3–6 | 3–6 | a |
| pond | Прудик | 7–11 | 3–6 | b |
| ambarn | Амбар | 7–11 | 0–2 | b |
| cowshed | Коровник | 0–2 | 6–8 | c |
| tractor | Сарай с трактором | 4–6 | 7–9 | c |
| stable | Конюшня | 8–11 | 7–9 | d |
| doghouse | Будка Пирата | 1–3 | 13–15 | d |
| garden | Сад | 0–2 | 0–2 | e |
| apiary | Пасека | 3–5 | 0–2 | e |

Координаты совпадают с ARCHITECTURE §5.1; зоны не пересекаются, суммарно 162 клетки (проверено тестом). Товары по зонам: home 10 (5 улучшений + 5 декора), pen 9, well 6, coop 8, field 7, pond 7, ambarn 6, cowshed 8, tractor 6, stable 8, doghouse 5, garden 7, apiary 5; плюс 8 лакомств в `farm` = 104.

### 2.5 Призы и разделы

| Раздел | available | Приз (id) | Зона приза | opensZones |
|---|---|---|---|---|
| a | true | Петушок-флюгер «Ветерок» (prize_veterok) | coop | coop, field |
| b | true | Лодочка-фонарщик «Светлячок» (prize_svetlyachok) | pond | pond, ambarn |
| c | **true** | Гармонь-трёхрядка (prize_garmon) | home (крыльцо дома, R5 4.6) | cowshed, tractor |
| d | **true** | Золотая подкова «Умница» (prize_podkova) | stable | stable, doghouse |
| e | false | Яблоня-сотня (prize_yablonya) | garden | garden, apiary |
| f | false | Воздушный шар «Герасим и Пират» (prize_shar) | home | [] |

Призы в `F.Content.catalog.prizes` дублируют id/name/zone→`zoneId`/`sectionId`; `forSale:false`, `price:null`. Старые id `korovnik`/`saray`/`dogyard` отсутствуют в `sections.js` и `catalog.js`.

## 3. Прогресс, хранилище, доступность

- `Progress.isSectionUnlocked`: `a` открыт сразу; `b` после 25/25 `a`; `c` после 25/25 `b`; `d` после 25/25 `c`; `e`/`f` возвращают `false`, пока `available:false` (после M3 `e` откроется после `d`, `f` после `e` — логика уже готова).
- `Progress.completeExercise`: приз и зоны выдаются один раз (повтор 25-й позиции возвращает `prize:null`, `unlockedZones:[]`, `sectionCompleted:false`); без зарегистрированных упражнений раздела (c/d до M2-B) id вида `c-01…c-25`, `d-01…d-25` принимаются по диапазону 25; `c-26`/`c-00` отклоняются как `unknown`.
- `Storage`: добавлять в белый список зоны/призы не потребовалось — `allowedZoneMap` собирает `sections.opensZones` + `prize.zone` + `catalog.zones` (все 13 зон), `allowedPrizeMap` — 6 призов из `sections`; `owned` принимает любые id товаров (новые `calf`, `pony`, `stable_saddle`, `treat_carrots`, `decor_flags` и т.д.), `completed` принимает `c-*`/`d-*` при доступных уровнях 1–25. Чужие зона/приз/упражнение по-прежнему отклоняются.
- **Доступность товаров:** `F.Content.isItemAvailable(state, itemOrId)`. Правила: зона товара открыта (или `startsOpen`); `opensAfter:"start"` — сразу; `"first_animal"` — есть хотя бы одно животное в `owned` (Ромашка подарена, поэтому лакомства, кроме медовых пряников, доступны со старта); `"a".."e"` — раздел доступен и пройден 25/25. `Economy.buy` зоны не проверяет (на этом держатся M1-тесты `Economy`), поэтому **M2-E должен гейтить карточки/покупку через `isItemAvailable` (или `unlockedZones` + `opensAfter`)**.

## 4. Результаты тестов (фактический вывод)

Запуск в Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`, `--headless=new --dump-dom`, file://):

- `tests/self_M2_catalog.html`: `ИТОГО: тестов 43, PASS=43, FAIL=0, JS-ОШИБКИ=0`, `title: M2-D PASS` (31 тест ядра M1 + 12 тестов M2-D: суммы 104/990/385/509/35/61/50 голов, 17/70/8/9/6, уники id, поля/цены/лимиты/редкость/спрайты, 13 зон и координаты без наложений, разделы c/d и призы/зоны, открытие b→c→d и `e/f=false`, доступность товаров, покупки из новых зон с лимитами и нехваткой 1 монетки, export/import с новыми зонами/призами/товарами, отклонение чужих зон/призов/d-26).
- `tests/self_A.html`: `TITLE=M1-A PASS | 31 31 0 0` — `ИТОГО: тестов 31, PASS=31, FAIL=0, JS-ОШИБКИ=0`.
- `tests/self_B.html`: `TITLE=M1-B PASS | 17 17 0 0` — `ИТОГО: тестов 17, PASS=17, FAIL=0, JS-ОШИБКИ=0`.
- `tests/self_C.html`: `ИТОГ: всего=27 PASS=27 FAIL=0 JS_ERRORS=0`.
- `tests/self_D.html`: `TOTAL=28 PASS=28 FAIL=0 JS_ERRORS=0`.
- `python tests/run_tests.py`: сборка `index.html` детерминирована (SHA-256 `298ed795c993e8b3ddacc541c3e1906db4a5791ac5322787e1ea2b06fef2767e`), `http://` и `file://` — меню отрисовано без ошибок; `TOTAL=119 PASS=116 FAIL=3 JS_ERRORS=0`, `РЕЗУЛЬТАТ: FAIL` из-за трёх тестов старой оболочки `tests/tests_app.js` (файл не мой, обновит M2-E):
  1. `App: каталог M1 и API оболочки загружены — 9 товаров M1: ожидалось 9, получено 104` (ожидаемо: полный каталог; также в этом тесте устарело ожидание `sheep_ram.sprite === null` — теперь `"pen/ram"`).
  2. `App: задания — раздел a открыт, b закрыт при пустом state, c–f «скоро» — подпись «Скоро» у c` (c/d теперь `available:true`; старая оболочка рисует им «Закрыт» вместо «Скоро»).
  3. `App: покупка кормушки списывает 6, синхронизирует загон; при нехватке — «Ещё N монеток» — кормушка в панели «Куплено в загоне»` (в R5 FIX кормушка называется «Ясли-кормушка», тест ищет «Кормушка» с заглавной).

Все тесты ядра (31), контента а/б (17), движков (27), загона (28) и остальные 13 тестов оболочки — PASS.

## 5. Что учесть M2-E

1. **Каталог читать через** `F.Content.getCatalogList()` (104 товара), `getCatalogById(id)`, `getCatalogByZone(zoneId)`, `getZone(id)`, `F.Content.catalog.zones` (13), `F.Content.catalog.prizes` (6, витрина; `getCatalogById` приз не возвращает), `F.Content.getPrizeById(id)`, сводка `F.Content.getCatalogSummary()`.
2. **Поля товара:** `id, name, kind, price, limit, zoneId, opensAfter, rarity, sprite, desc` (+ `gifted:1` у `sheep_romashka`). `rarity` — русские строки `"обычная"|"тёплая"|"золотая"` (у призов `"памятная"`). Спрайты: `pen/romashka`, `pen/ram`, `pen/goat`, `pen/feeder`, `pen/drinker`; у остальных `sprite:null` — цветной жетон/бейдж.
3. **Доступность:** `F.Content.isItemAvailable(state, itemOrId)` (зона открыта + `opensAfter`). Лакомства имеют `zoneId:"farm"` (не зона карты) — в старом фильтре магазина загона `zoneId === "pen" || !zoneId` они не появляются (9 карточек загона сохранились), но новый магазин должен показывать их в разделе «Лакомства». Декор: `zoneId` — место показа (`home`/`field`/`well`/`pond`), открытие — по `opensAfter`.
4. **Закрытые товары:** силуэт без цены и кнопки; `Economy.buy` сам зону/`opensAfter` не проверяет — проверка на стороне UI/M2-E (`isItemAvailable`), иначе можно купить товар закрытой зоны.
5. **Загоны/новые животные:** id `chick, hen, rooster, goldfish, carp, duck, goose, hamster, calf, cow_zorka, cow_nochka, pony, horse_raduga, rabbit`, `sheep_ram`, `goat`; лимиты голов — в `limit` (Ромашка: `limit:6`, `gifted:1`, покупных 5).
6. **Разделы/призы:** `sections.js` — `c`/`d` `available:true`; `e`/`f` `available:false` до M3. Приз `c` ждёт на крыльце дома (`zone:"home"` по R5 4.6), `d` — конюшня (`stable`), `e` — сад, `f` — `home`. Зоны `c` — `cowshed`,`tractor`; `d` — `stable`,`doghouse`.
7. **tests_app.js:** обновить три места: 9→104 и спрайт `sheep_ram: "pen/ram"`; блок c–f (c/d теперь доступны, но закрыты до прохождения; «Скоро» только у e/f); ожидание названия «Кормушка» → «Ясли-кормушка» (и при желании полный набор названий R5 FIX).
8. **test_runner.html / run_tests.py / build.py:** подключить `tests_m2_catalog.js` (и/или `self_M2_catalog.html`) в общий прогон; `build.py` уже собирает `sections.js` и `catalog.js` — новых файлов в сборку не добавлялось.
9. **Хранение:** схема не менялась (`schemaVersion:1`, `contentVersion:"m1-1"`); M1-сохранения с `coop`/`field`/`pond`/`ambarn` и призами `prize_veterok`/`prize_svetlyachok` импортируются без изменений; новые зоны/призы/товары/упражнения c/d проходят `importJSON`/`sanitize`.
