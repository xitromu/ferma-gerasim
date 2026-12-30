# M3-B — каталог 116/1058, разделы e/f, 25 реплик, care и уровень зон (отчёт, 30.12.2026)

Исполнитель: M3-B. Источники: `docs/M3_CONTRACTS.md` §1–2, §4–5, §8, `docs/M2_CONTRACTS.md`, `docs/DECISIONS.md` п. 8, `research/R5_farm_world.md` §4 и §6.3, `docs/reports/M2_D.md`.

## 1. Файлы

| Файл | Действие |
|---|---|
| `src/content/catalog.js` | +12 товаров `animal_upgrade` (68 монет), `F.Content.getZoneLevel(state, zoneId)`, сводка `getCatalogSummary` с `byKind.animal_upgrade`, `isItemAvailable` для `animal_upgrade` через `first_animal` |
| `src/content/sections.js` | `e`, `f` — `available:true`; призы/зоны по M3_CONTRACTS §2 (без изменений: e — «Яблоня-сотня», `garden`/`apiary`; f — «Воздушный шар „Герасим и Пират“», `[]`) |
| `src/content/lines.js` | **Новый**: `F.Content.lines` — 25 реплик `{id, situation, text, pirat}` по R5 §6.3; `F.Content.getLines(situation)`, `F.Content.getLine(situation, rng?)` |
| `src/core/content.js` | `FALLBACK_SECTIONS`: `e`/`f` — `available:true` |
| `src/core/storage.js` | `defaultState.care = {}`; `TOP_KEYS` дополнен `care`; `sanitize`/`sanitizeCare`; валидация `care` в `importJSON` (необязательное поле — старые сохранения M1/M2 без `care` загружаются и получают `care:{}`) |
| `src/core/progress.js`, `src/core/economy.js` | **Не менялись** — открытие `e` после `d` и `f` после `e` уже работает при `available:true`; `Economy.buy` принимает `animal_upgrade` и `animal_*` в `owned` без правок |
| `tests/tests_core.js` | 2 строки: `available` у `e`/`f` — `true` (тест Content) |
| `tests/tests_m2_catalog.js` | Ожидания под 116/1058: суммы, категория `animal_upgrade` 12/68, `farm` = 20 позиций, `e`/`f` `available:true`, после `d` `e` открыт, `f` ждёт `e`; суть проверок сохранена |
| `tests/tests_content.js` | **Вне списка, вынужденная совместимость (2 строки):** таблица разделов в тесте M1-B — `available:true` у `e`/`f` (иначе `self_B.html` падал на устаревшей M1-таблице) |
| `tests/tests_m3_catalog.js` | **Новый**: 9 тестов M3-B (плюс 31 тест ядра в стенде = 40) |
| `tests/self_M3_catalog.html` | **Новый стенд**: core + sections + catalog + lines + `tests_core.js` + `tests_m3_catalog.js` |
| `docs/reports/M3_B.md` | Этот отчёт |

`src/ui/*`, `tests/tests_app.js`, `engines/*`, `content/mult_exercises.js`, `content/ab_exercises.js`, `tools/*`, `tests/test_runner.html`, `tests/run_tests.py` не трогались.

## 2. Каталог 116 / 1058

### 2.1 Сводка

| Категория (kind) | Позиций | Сумма | Примечание |
|---|---:|---:|---|
| Животные (`animal`) | 17 | 385 | 50 голов (49 покупных + Ромашка) |
| Улучшения (`upgrade`) | 70 | 509 | все `limit:1`, 13 зон |
| Лакомства (`treat`) | 8 | 35 | `zoneId:"farm"` |
| Декор (`decor`) | 9 | 61 | `limit:1` |
| Для животных (`animal_upgrade`) | 12 | 68 | **новое** |
| **Итого платного** | **116** | **1058** | 385+509+35+61+68 = 1058 |
| Призы | 6 | не продаются | витрина, `forSale:false` |

`getCatalogSummary()`: `totalCount:116`, `totalSum:1058`, `totalHeads:50`, `purchasableHeads:49`, `byKind.animal_upgrade = {count:12, sum:68, heads:0, purchasableHeads:0}`, `byZone.farm = {count:20, sum:103}` (8 лакомств + 12 `animal_upgrade`). Остальные поля прежние.

### 2.2 12 товаров `animal_upgrade` (все: `kind:"animal_upgrade"`, `limit:1`, `zoneId:"farm"`, `opensAfter:"first_animal"`, `sprite:null`, понятный `desc`)

| id | Название | Цена | Редкость |
|---|---|---:|---|
| animal_bell | Колокольчик-медальон | 6 | обычная |
| animal_bow | Бантик-бабочка | 5 | обычная |
| animal_blanket | Тёплая попона | 8 | тёплая |
| animal_hat | Соломенная шляпка | 7 | тёплая |
| animal_scarf | Шарф в клеточку | 5 | обычная |
| animal_lunch | Сытный обед | 6 | обычная |
| animal_bedding | Мягкая подстилка | 8 | тёплая |
| animal_ball | Мяч-игрушка | 5 | обычная |
| animal_brush | Расчёска-щёточка | 4 | обычная |
| animal_cookie | Пряник-лакомство | 4 | обычная |
| animal_ribbon | Ленточка-бантик | 4 | обычная |
| animal_raincoat | Попона-дождевик | 6 | обычная |

Сумма 6+5+8+7+5+6+8+5+4+4+4+6 = **68**. Редкость: 4–6 «обычная», 7–8 «тёплая» (проверено тестом). `isItemAvailable(state, animal_*)`: `zoneId:"farm"` не требует зоны карты, `opensAfter:"first_animal"` — есть хотя бы одно животное; Ромашка подарена в `defaultState`, поэтому доступны сразу (при пустом `owned` — закрыты). Закрытые товары по-прежнему нельзя купить: `Economy.buy` зону/`opensAfter` не проверяет, гейт в UI через `isItemAvailable`.

### 2.3 Уровень зоны

`F.Content.getZoneLevel(state, zoneId)` → `{level, max, owned, total}`:
- `owned` — число **разных** купленных улучшений зоны (`kind:"upgrade"`, `zoneId===zoneId`, `owned[id] >= 1`);
- `total` — общее число улучшений этой зоны (`kind:"upgrade"`);
- `max = 1 + total`, `level = 1 + owned` (стартовый уровень 1);
- `animal_upgrade` и `farm` в уровень зон не входят; неизвестная зона → `{level:1, max:1, owned:0, total:0}`.

Totals по зонам: home 5, pen 6, well 5, coop 5, field 5, pond 6, ambarn 5, cowshed 5, tractor 6, stable 6, doghouse 5, garden 6, apiary 5 (сумма 70). Пример: дом пустой — 1 из 6, после 1 покупки — 2 из 6, после 2 — 3 из 6; загон пустой — 1 из 7, после 2 покупок — 3 из 7.

## 3. Разделы и прогресс

- `sections.js`: все шесть `available:true`. `e` — приз `prize_yablonya` «Яблоня-сотня», зона приза `garden`, `opensZones:["garden","apiary"]`; `f` — приз `prize_shar` «Воздушный шар „Герасим и Пират“», зона приза `home`, `opensZones:[]`.
- `Progress.isSectionUnlocked`: `a` сразу; `b` после 25/25 `a`; `c` после 25/25 `b`; `d` после 25/25 `c`; `e` после 25/25 `d`; `f` после 25/25 `e`.
- Приз и зоны раздела выдаются один раз: повтор 25-й позиции (`e-25`/`f-25`) возвращает `prize:null`, `unlockedZones:[]`, `sectionCompleted:false`; `garden`/`apiary` без дублей. Все 6 призов: `prize_veterok`, `prize_svetlyachok`, `prize_garmon`, `prize_podkova`, `prize_yablonya`, `prize_shar`; зон 13.
- Старые сохранения M1/M2: `allowedZoneMap`/`allowedPrizeMap` уже собирают зоны/призы из `sections.js` (теперь включая `garden`/`apiary`/`prize_yablonya`/`prize_shar`), `completed` принимает `e-*`/`f-*` по `levelsCount:25`. Импорт без `care` проходит, `care` добавляется как `{}`.

## 4. Реплики (`src/content/lines.js`)

- `F.Content.lines` — ровно 25 объектов `{id, situation, text, pirat}`; `id` = `situation` (все 25 уникальны); `text` — дословные слова Герасима из R5 §6.3 (без внешних кавычек «…» — их добавляет UI), `pirat` — поведение/звук Пирата.
- Ситуации (25): `greeting_first`, `greeting_morning`, `greeting_return`, `correct_1..4`, `wrong_1..3`, `streak_3`, `streak_5`, `section_done_1..2`, `purchase_1..3`, `feeding_1..2`, `return_1..2`, `hint_1..2`, `sleep_1..2`.
- API:
  - `F.Content.getLines(situation)` → массив реплик этой ситуации (0 или 1 шт.; без аргумента/пустой строки — копия всех 25; неизвестная ситуация — `[]`);
  - `F.Content.getLine(situation, rng?)` → **объект реплики** `{id, situation, text, pirat}` или `null`; `rng` — функция `()=>[0,1)` **или** число/строка-seed (через `F.Util.rng`, детерминированно), без `rng` — `Math.random`.
- Регистрация в IIFE `window.Ferma`.

## 5. Storage: поле `care`

- `Storage.defaultState()`: `care: {}`.
- `sanitize(state).care` / `F.Storage.sanitize` нормализует `care`:
  - ключ — имя животного `^[a-z][a-z0-9_]*$` (до 64), опасные/прочие ключи отбрасываются;
  - запись: `feedings` (целое ≥0, потолок 100000), `stage` (0–2, дробное/большое обрезается до 2), `cards` (целое ≥0, потолок 100000), `accessory` (строка по тому же шаблону или `null`), `lastFedAt` (число ≥0, потолок 9999999999999); лишние поля отбрасываются; не-объект на месте записи отбрасывается; `care` не объект → `{}`.
- `importJSON`: `care` — **необязательное** поле (старые сохранения без `care` импортируются, `care` становится `{}`); если есть — должен быть объектом; по каждой записи проверяются типы/диапазоны (`feedings`/`cards` — целые ≥0, `stage` — целое 0–2, `accessory` — строка или `null`, `lastFedAt` — число ≥0), неизвестные поля записи и плохие ключи — ошибки по-русски.
- `owned` уже принимает любые `animal_*` (включая `animal_upgrade`), `sanitize`/импорт их сохраняют; тест проверяет export/import и save/load с `care` и купленными `animal_*`.

## 6. Результаты тестов (фактический вывод, Chrome headless, file://)

- `tests/self_M3_catalog.html`: `title: M3-B PASS`, `ИТОГО: тестов 40, PASS=40, FAIL=0, JS-ОШИБКИ=0` (31 тест ядра M1 + 9 тестов M3-B: суммы 116/1058/385/509/35/61/68, 12 `animal_upgrade` и поля/редкость, доступность и покупка `animal_*`, `getZoneLevel` пусто/1/2 покупки и 13 зон, `e`/`f` available и открытие `e` после `d`, `f` после `e`, призы/зоны один раз, 25 реплик и API, Storage `care={}`/roundtrip/старые сохранения, санитайз и отклонение мусорного `care`).
- `tests/self_M2_catalog.html`: `title: M2-D PASS`, `ИТОГО: тестов 43, PASS=43, FAIL=0, JS-ОШИБКИ=0`.
- `tests/self_A.html`: `title: M1-A PASS`, `ИТОГО: тестов 31, PASS=31, FAIL=0, JS-ОШИБКИ=0`.
- `tests/self_B.html`: `title: M1-B PASS`, `ИТОГО: тестов 17, PASS=17, FAIL=0, JS-ОШИБКИ=0`.
- `tests/self_C.html`: `ИТОГ: всего=42 PASS=42 FAIL=0 JS_ERRORS=0`.
- `tests/self_D.html`: `TOTAL=31 PASS=31 FAIL=0 JS_ERRORS=0`.
- `tests/self_M2_content.html`: `ИТОГ: всего=11 PASS=11 FAIL=0 JS_ERRORS=0`.
- `tests/test_runner.html` (окно 1280×720, без пересборки `index.html`): `TOTAL=173 PASS=168 FAIL=5 JS_ERRORS=0` — падают только 5 тестов старой оболочки `tests/tests_app.js` (не мой файл, обновит M3-E):
  1. `App: каталог M2 и API оболочки загружены` — ожидалось 104, получено 116;
  2. `App: задания — ... e–f «скоро»` — у e больше нет «Скоро»;
  3. `App: 25/25 раздела «в» — ... e по-прежнему Скоро`;
  4. `App: 25/25 раздела «г» — ... «д»/«е» остаются «Скоро»`;
  5. `App: магазин M2 — категории 104 ... кролик — «Скоро»`.
  (При окне по умолчанию без `--window-size` дополнительно падают 2 теста загона из-за ширины canvas 723 вместо 800 — к M3-B отношения не имеют; `self_D` и прогон с 1280×720 — PASS.)

## 7. Что учесть M3-E

1. **Каталог:** 116 позиций / 1058 монет; категория «Для животных» — `kind === "animal_upgrade"` (12 товаров, `zoneId:"farm"`, `opensAfter:"first_animal"`, `sprite:null`); в `test_runner.html`/`build.py` ничего не добавлялось для каталога. `F.Content.getCatalogByZone("farm")` теперь возвращает 20 позиций (8 лакомств + 12 улучшений животных) — фильтр лакомств в магазине лучше отделять по `kind`, а не только по `zoneId === "farm"`; для новой категории нужен свой фильтр/`testid` (например, `shop-cat-animal_upgrade`). Старая оболочка (`app.js` `kindCategory`) относит неизвестный kind к «улучшениям» — без падения, но показывать `animal_upgrade` надо в новой категории «Для животных» и отдельно от зон.
2. **Уровень зоны:** `F.Content.getZoneLevel(state, zoneId)` → `{level, max, owned, total}` (для 13 зон; `animal_upgrade` не входят; `max` 6 или 7). Показывать «Уровень зоны X из Y» в зоне/магазине.
3. **Разделы e/f:** `available:true`, `e` открывается после 25/25 `d`, `f` после 25/25 `e`; призы `prize_yablonya` («Яблоня-сотня», `garden`) и `prize_shar` («Воздушный шар „Герасим и Пират“», `home`), зоны `garden`/`apiary`; `tests_app.js` — обновить 5 ожиданий (104→116, «Скоро» у e/f убрать, проверить новые призы/зоны/разделы).
4. **Реплики:** подключить `src/content/lines.js` в `test_runner.html` и `tools/build.py` (`JS_FILES`) и собрать `index.html`; API: `F.Content.lines` (25), `F.Content.getLines(situation)` (массив), `F.Content.getLine(situation, rng?)` (объект `{id, situation, text, pirat}` или `null`). Ситуации для сцен: `greeting_*`, `correct_1..4`, `wrong_1..3`, `streak_3/5`, `section_done_1..2`, `purchase_1..3`, `feeding_1..2`, `return_1..2`, `hint_1..2`, `sleep_1..2`.
5. **Поле `care`:** `state.care` по умолчанию `{}`; Storage (default/sanitize/import/export/save/load) уже поддерживает `care` с `{feedings, stage, cards, accessory, lastFedAt}` и купленные `animal_*` в `owned`. M3-C может писать `F.Care.ensure(state)` поверх этого поля; `accessory` — строка id или `null`; импорт старых сохранений без `care` работает.
6. **Тесты:** добавить `tests/self_M3_catalog.html` / `tests/tests_m3_catalog.js` в общий ранер (`test_runner.html`, `run_tests.py`) при интеграции; `tests_content.js` обновлён на 2 строки (`available:true` у e/f).
