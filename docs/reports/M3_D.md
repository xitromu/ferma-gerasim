# M3-D — 13 зон, карты, обобщённый обзор и зона (отчёт исполнителя, 30.12.2026)

Исполнитель: M3-D (DeepSeek-Flash). Источники: `docs/M3_CONTRACTS.md` (§1, §6, §8), `docs/M2_CONTRACTS.md` (§2), `docs/ARCHITECTURE.md` (§5), `docs/MOCKUPS.md`, `docs/DECISIONS.md`, отчёты `M1_D.md`, `M2_E.md`, `M2_REVIEW.md`, `M2_RECHECK.md`. Git/коммиты/push не выполнялись, чужие папки не трогались, Agent/чат-сессии не использовались. `src/ui/*`, `src/content/*`, `src/core/*`, `src/engines/*`, `tools/*`, `index.html`, `tests/test_runner.html`, `tests/run_tests.py`, `tests/tests_app.js`, `tests/tests_farm.js` не изменялись.

## 1. Файлы

| Файл | Действие |
|---|---|
| `src/farm/zones.js` | **Новый**: `F.Farm.ZONES` (13 зон), `F.Farm.ZONES_BY_ID`, `F.Farm.getZone(id)`, `F.Farm.getZoneIds()` |
| `src/farm/pen_map.js` | **Не менялся** — данные и API загона прежние |
| `src/farm/placement.js` | Обобщён на любую зону (`sync/getInstances/canPlace/move/autoArrange/snapshot/restore/separateAnimals(state, …, zoneId)`); путь `pen` (по умолчанию и при `zoneId="pen"`) — прежний алгоритм M1/M2 без изменения поведения |
| `src/farm/farm_view.js` | Обобщён: `enterZone(zoneId)`, `enterPen()` (алиас), `exitToOverview()`/`exitPen()`; фон `zone/<id>/background` (fallback `pen/background` для pen, при отсутствии — зелёная заглушка с названием), бейджи owned, заголовок и «Уровень зоны X из Y», якоря в режиме подсказки; обзор: открытые зоны кликабельны через `onZoneOpen(zoneId)`; pen-расстановка (drag/тап/авто/сброс/сохранение) сохранена |
| `src/styles/farm.css` | Стили зоны/заголовка/уровня/бейджей/подсказок/действий (`.farm-zone-header`, `.farm-zone-title`, `.farm-zone-level`, `.farm-zone-badges`, `.farm-zone-badge`, `.farm-zone-badge-more`, `.farm-zone-actions`, `.farm-zone-hint`, `.farm-zone-empty`), адаптив 360–480 и 1280+, кнопки 56–64 px, без перекрытия сцены |
| `tests/tests_zones.js` | **Новый**: 12 тестов M3-D (зоны/поля, pen=PEN_MAP, каталог, фоны, sync не-pen, все 13 зон, мягкие проверки, обзор, enterZone, уровень/бейджи, «ещё N», pen-сценарий) |
| `tests/self_M3_zones.html` | **Новый стенд**: pen_map + zones + placement + farm_view + catalog + `tests_farm.js` (31) + `tests_zones.js` (12) = 43 теста; фоны 13 зон проверяются через `<img>` (`assets/zones/<id>/bg.jpg`, у pen — `pen_bg.jpg`) |
| `tests/tests_farm.js` | **Не менялся** — все 31 старый тест фермы PASS без правок |
| `docs/reports/M3_D.md` | Этот отчёт |

Примечание: прогон `python tests/run_tests.py` штатно пересобрал `index.html` через `tools/build.py` (новая `farm.css` и `farm_view.js` вошли в сборку). `zones.js` в `tools/build.py`/`tests/test_runner.html` пока не добавлен — это зона M3-E; без `zones.js` обзор/загон работают через встроенный fallback (проверено `self_D` и общим раннером).

## 2. API `src/farm/zones.js`

- `F.Farm.ZONES` — массив 13 зон в каноническом порядке контракта: `home, pen, well, coop, field, pond, ambarn, cowshed, tractor, stable, doghouse, garden, apiary`; `F.Farm.ZONES_BY_ID` — карта по id; `F.Farm.getZone(id)` → объект зоны или `null`; `F.Farm.getZoneIds()` → массив id.
- Поля зоны: `id`, `name`, `title` (= `name`), `bgKey` (`"zone/<id>/background"`), `emoji`, `subtitle`, `baseLabel`, `opensAfter` (`null` / `"a"`…`"e"`), `opensAfterLetter`, `roamArea` (полигон в 0..1), `anchors` (2–4: `{id, label, accepts:[категории/виды], x, y, w, h}`), `anchorsById`, `decorPoints` (3–5 точек `{x,y}`), `animalIds` (из каталога), `upgradeZoneId` (= `id`), `upgrades` (`{itemId: категория}` — все 70 улучшений и 9 предметов декора своих зон), `shortNames` (короткие имена животных для бейджей), `snapRadius`, `animalMax`, `label` (= `baseLabel`).
- У `pen` дополнительно: `sprites`/`spriteOrder`/`slotLabel`/`isInPolygon` — **те же объекты, что в `PEN_MAP`**; `roamArea` и якоря `feeder_1/feeder_2/drinker_1` совпадают с `PEN_MAP` по значениям (проверено тестом). `animalIds` загона: `sheep_romashka, sheep_ram, goat`.
- Животные по зонам: `pen` — `sheep_romashka, sheep_ram, goat`; `coop` — `chick, hen, rooster`; `pond` — `goldfish, carp, duck, goose`; `ambarn` — `hamster`; `cowshed` — `calf, cow_zorka, cow_nochka`; `stable` — `pony, horse_raduga`; `garden` — `rabbit`; остальные (`home, well, field, tractor, doghouse, apiary`) — `[]`. Соответствие каталогу (названия, `opensAfter`, полный список улучшений/декора) проверяется тестом.
- Открытие: `home/pen/well` — `null`; `coop/field` — `"a"`; `pond/ambarn` — `"b"`; `cowshed/tractor` — `"c"`; `stable/doghouse` — `"d"`; `garden/apiary` — `"e"`.

### Карта зон (область гуляния и якоря)

| Зона | Область/фон | Якоря (категории) | Декор-точки | Животные |
|---|---|---|---|---|
| `home` Дом фермера | двор перед крыльцом, луг 0.06–0.96 × 0.58–0.94 | `home_porch_1` (porch/building), `home_tree_1` (plant), `home_yard_1` (decor/toy), `home_gate_1` (decor) | 5 | — |
| `pen` Загон | полигон и якоря строго из `PEN_MAP` | `feeder_1`, `feeder_2` (feeder), `drinker_1` (drinker) | 4 (внутри лужка) | Ромашка, барашек, козочка |
| `well` Колодец | луг у колодца 0.06–0.98 × 0.56–0.95 | `well_winch_1` (winch), `well_bucket_1` (bucket/water), `well_yard_1` (decor), `well_roof_1` (roof) | 4 | — |
| `coop` Курятник | двор перед домиком на ножках | `coop_feeder_1` (feeder), `coop_perch_1` (perch), `coop_nest_1` (nest), `coop_house_1` (building/lamp) | 4 | цыплёнок, курочка, петушок |
| `field` Поле с пугалом | полоса поля за забором | `field_scarecrow_1` (scarecrow), `field_bed_1` (garden), `field_sun_1` (plant), `field_fence_1` (decor) | 4 | — |
| `pond` Прудик | водная гладь пруда | `pond_bridge_1` (bridge), `pond_boat_1` (boat), `pond_reeds_1` (plant), `pond_shore_1` (feeder/gazebo) | 4 | рыбки, карп, уточка, гусь |
| `ambarn` Амбар | двор перед амбаром | `ambarn_shelves_1` (shelves), `ambarn_chest_1` (chest), `ambarn_lantern_1` (lamp/decor), `ambarn_yard_1` (scales/stairs) | 4 | хомяк Федя |
| `cowshed` Коровник | двор перед сараем | `cowshed_stall_1` (stall), `cowshed_manger_1` (feeder), `cowshed_drinker_1` (drinker), `cowshed_barn_1` (decor/building) | 4 | телёнок, Зорька, Ночка |
| `tractor` Сарай с трактором | пол сарая/двор | `tractor_inside_1` (trailer/wash/coloring), `tractor_wall_1` (coloring/toolbox), `tractor_entry_1` (bike/decor), `tractor_lamp_1` (lamp/decor) | 4 | — |
| `stable` Конюшня | двор слева-снизу у стойл | `stable_stall_1` (stall), `stable_feeder_1` (feeder/drinker), `stable_saddle_1` (saddle), `stable_gate_1` (gate/decor/plant) | 4 | пони, Радуга |
| `doghouse` Будка Пирата | двор у будки и скамейки | `doghouse_house_1` (house/building), `doghouse_porch_1` (decor/toy), `doghouse_bench_1` (decor/bowl), `doghouse_yard_1` (toy/rug) | 4 | — |
| `garden` Сад | лужайка у дерева | `garden_tree_1` (plant), `garden_beds_1` (garden/greenhouse), `garden_lawn_1` (bench/toy), `garden_fence_1` (plant/decor) | 5 | кролик Пушок |
| `apiary` Пасека | цветущий луг | `apiary_hive_1` (hive), `apiary_extractor_1` (extractor), `apiary_house_1` (house), `apiary_meadow_1` (plant/decor) | 4 | — |

## 3. API `placement.js`

- `sync(state, zoneId?)`: по умолчанию/`"pen"` — прежний алгоритм загона (Ромашка/барашек/козочка/кормушка/поилка, лимиты, 12 видимых, старты, якоря). Для прочих зон создаёт `state.placement[zoneId]` с инстансами `itemId#N` на каждую owned-единицу животных зоны и каждое owned улучшение/декор зоны; животные раскладываются по `roamArea`, улучшения — на свободный совместимый якорь или на `decorPoints`; валидные сохранённые позиции сохраняются, лишние известные записи убираются, неизвестные не удаляются; `state.owned` и `placement` других зон не трогаются; идемпотентно.
- `getInstances(state, zoneId?)` → `[{instanceId, itemId, kind, x, y, slotId}]` (для pen `kind: animal|anchor`, для прочих `animal|upgrade`), стабильная сортировка.
- `canPlace(state, id, x, y, zoneId?)` / `move(state, id, x, y, zoneId?)`: для pen — строго прежние проверки (`outside_roam`, притяжение к якорю, `anchor_occupied`, `too_far`, `bounds`, `not_found`). Для прочих зон — мягкие: животное только в `roamArea` (`outside_roam`), улучшение притягивается к свободному совместимому якорю в радиусе `snapRadius`, иначе ставится свободно в пределах зоны (без отказа «занято/далеко»), вне `[0,1]` — `bounds`. Отказ не меняет позицию.
- `autoArrange(state, zoneId?)`: pen — прежний; прочие — улучшения по якорям/декор-точкам, животные детерминированно по `roamArea`, ничего не удаляет.
- `snapshot(state, zoneId?)` / `restore(state, snap, zoneId?)`: pen — прежний формат `{pen:{...}}`; прочие — `{[zoneId]: {...}}`; `owned` не меняется, снимок не мутируется.
- `separateAnimals(list, zoneId?)`, `_layoutAnimals(n, map)`, `_getZoneMap(zoneId)` — вспомогательные; старые вызовы без `zoneId` работают как раньше.

## 4. API `farm_view.js` (`F.Farm.createView`)

- Новые опции: `onZoneOpen(zoneId)` — вызывается при клике по открытой зоне в обзоре.
- Методы: `enterZone(zoneId)` (→ `true/false`, любая из 13 зон, неизвестная — `false` без исключения), `enterPen()` (алиас `enterZone("pen")`), `exitToOverview()`, `exitPen()` (алиас), `setEdit(bool)`, `select(id|null)`, `getSnapshot()`, `getEditSnapshot()`, `resetEdit()`, `autoArrange()`, `moveSelectedTo(x,y)` / `placeSelectedAt`, `resize()`, `draw()` (синхронно, без rAF), `destroy()`, `getDebugState()`.
- `getDebugState()` → `{mode, zoneId, zoneName, zoneLevel, levelText, items, badges, edit, selected, dragging, hint, hasSnapshot, drawOrder, size, viewRect, overview, instances, anchors, assets}`:
  - `mode`: `"overview"` | `"pen"` | `"zone"` (не-pen зона);
  - `zoneId`: `null` в обзоре, иначе id открытой зоны;
  - `zoneLevel`: `{level, max, owned, total}` из `F.Content.getZoneLevel(state, zoneId)`, при отсутствии — подсчёт по owned и `zone.upgrades`; `levelText`: «Уровень зоны X из Y»;
  - `items`: видимые бейджи `{itemId, kind, label, count, x, y, visible}` (животные группируются: «Цыплёнок ×2»; названия — из `shortNames`, `F.Content.getCatalogById` или `F.Content.catalog.byId`); `badges`: `{visible, hidden, total}` — при >12 owned-единиц показывается не более 12 (в сумме `count` видимых ≤ 12) и бейдж «ещё N» (`hidden`);
  - `drawOrder`: для pen `["background","sprites",…,"anchors"(в edit),"header","hint"]`; для зон `["background","header","badges",…,"anchors"(в edit),"hint"]`;
  - `assets.zoneBackground` — флаг загрузки фона текущей зоны; старые флаги `background/romashka/…` сохранены.
- Обзор: клик по открытой зоне вызывает `onZoneOpen(id)` и открывает её (`enterZone`); для `pen` `enterZone("pen")` работает и без callback (обратная совместимость M1/M2 и старого теста). Открытая не-pen зона без `onZoneOpen` даёт мягкую подсказку «открыто!» и не переключает режим; закрытая — подсказку «откроется после раздела «…»» и `onZoneOpen` не вызывает. Сетка обзора — прежняя 12×16 на весь canvas (≥90%).
- Зона: фон `zone/<id>/background` (кешируется в `zoneBgs`; для pen — `zone/pen/background`, иначе `pen/background`); без ассета — аккуратная зелёная заглушка с названием/подзаголовком; поверх — заголовок с emoji/названием и «Уровень зоны X из Y», бейджи owned (животные — в `roamArea`, улучшения — у якорей/декор-точек, с разведением пересечений), в `edit` — контуры и подписи якорей зоны. Для pen — прежние спрайты romashka/ram/goat/feeder/drinker, глубина, drag/тап/авто/сброс/сохранение.
- Производительность: rAF-цикл гуляния только в `pen` и не в edit/drag, при `reducedMotion`/`prefers-reduced-motion` и скрытой вкладке (`visibilitychange` + `document.hidden`) останавливается; фоны кешируются; `touch-action: none`, DPR 1..3; `persist()` через `F.Storage.save` (если есть) + `onStateChange`.

## 5. Тесты и результаты

`tests/tests_zones.js` (12 тестов): 13 зон и обязательные поля (bgKey, emoji/subtitle, opensAfter, roamArea 0..1, 2–4 якоря с geometry в границах, 3–5 decorPoints, animalIds, upgradeZoneId); pen = PEN_MAP; соответствие animalIds/улучшений/названий/открытия каталогу; фоны (ключи + наличие файлов через `<img>`); sync не-pen (owned/другие зоны не теряются, идемпотентность, битые/неизвестные записи); все 13 зон — все owned получают место; мягкие `canPlace/move/autoArrange/snapshot/restore`; обзор с `onZoneOpen` для всех 13 открытых зон и без вызова для закрытых (+ совместимость без callback); `enterZone` для всех 13 зон на 800×600 без rAF (фон/заголовок/бейджи/уровень, заглушка без ассетов, неизвестная зона); уровень зоны (3 из 6 у coop, 3 из 7 у pen, fallback без `getZoneLevel`), бейджи «×2», owned не теряется, edit-подсказка якорей; до 12 бейджей + «ещё N» (47 owned в пруду); pen drag/тап/авто/сброс/сохранение.

Фактические прогоны (Chrome headless, `file://`):

| Стенд | Результат |
|---|---|
| `tests/self_M3_zones.html` | `data-total="43" data-pass="43" data-fail="0" data-js-errors="0"`, title `M3-D PASS`, фоны `13 из 13` (31 старый тест `tests_farm.js` + 12 новых `tests_zones.js`) |
| `tests/self_D.html` | `TOTAL=31 PASS=31 FAIL=0 JS_ERRORS=0` (без `zones.js`, fallback работает) |
| `tests/self_A.html` | `31/31`, JS-ошибок 0 |
| `tests/self_B.html` | `17/17`, JS-ошибок 0 |
| `tests/self_C.html` | `PASS=42 FAIL=0 JS_ERRORS=0` |
| `tests/self_M2_content.html` | `11/11` |
| `tests/self_M2_catalog.html` | `43/43` |
| `tests/self_M3_catalog.html` | `40/40` |
| `PYTHONIOENCODING=utf-8 python tests/run_tests.py` | `TOTAL=173 PASS=168 FAIL=5 JS_ERRORS=0` — те же 5 известных падений `tests_app.js` из отчёта M3-B (ожидания 104 товара и «Скоро» у e/f; зона M3-E, `tests_app.js` не правился). Все 31 тест фермы PASS, новых падений нет. Сборка детерминирована (2 прогона `tools/build.py` дали одинаковый SHA-256: `4f2102c8a5b718d30a16b219034851fc3d6866f5ff1a8c3d3d24de3e33ee1b19`, 1 994 189 байт; `zones.js` в сборку ещё не входит — подключит M3-E). |

Дополнительно проверено вручную (временная страница, удалена): зона `coop` на реальном фоне `assets/zones/coop/bg.jpg` — фон, заголовок «Курятник / Уровень зоны 5 из 6», читаемые названия бейджей («Цыплёнок ×2», «Курочка», «Петушок», «Насест-лесенка», «Тёплая лампа», «Кормушка и поилка», «Теремок-башенка»), без наложений.

## 6. Что нужно подключить M3-E

1. **Сборка и раннер:** добавить `farm/zones.js` в `tools/build.py` (`JS_FILES` — после `farm/pen_map.js`, до `farm/placement.js`) и `tests/test_runner.html`; в `ASSETS` добавить `zone/<id>/background` для всех 13 зон (`assets/zones/<id>/bg.jpg`, для pen — `assets/zones/pen/pen_bg.jpg`) и **оставить** `pen/background` и `pen/romashka|ram|goat|feeder|drinker` для совместимости. `farm_view` сам выберет `zone/<id>/background`, а для pen — `zone/pen/background` с fallback на `pen/background`.
2. **Обзор → зоны:** при создании вида передать `onZoneOpen(zoneId)` (например, `App.showScreen("pen")` для `pen` и новый экран/маршрут зоны для остальных, с учётом `{ zoneId }`); без этого callback обзор остаётся M2-совместимым (кликабелен только `pen`). Закрытые зоны обрабатываются видом (подсказка).
3. **Экран зоны:** кнопки «Покормить» (если в зоне есть owned-животные или `zone.animalIds.length`), «Магазин» (фильтр `zoneId`), «Назад» (`view.exitToOverview()` / возврат на ферму); кнопки ≥56–64 px — классы `.farm-btn`, `.farm-zone-actions`, `.farm-zone-hint`, `.farm-zone-empty` уже в `farm.css`. Уровень зоны доступен в `getDebugState().zoneLevel` / `levelText` (и через `F.Content.getZoneLevel(state, zoneId)` для магазина).
4. **Данные зон:** `F.Farm.ZONES` / `getZone(id)` — `name/emoji/subtitle/opensAfter/animalIds/upgrades/roamArea/anchors/decorPoints`; для экрана зоны можно рисовать DOM-бейджи по `items` из `getDebugState()` (классы `.farm-zone-badges/.farm-zone-badge/.farm-zone-badge--upgrade/.farm-zone-badge-more`) либо оставить отрисовку на canvas.
5. **Тесты оболочки:** `tests/tests_app.js` — обновить 5 устаревших ожиданий M2 (104→116, «Скоро» у e/f убрать), при желании добавить проверку клика по открытой зоне обзора с `onZoneOpen` и экрана зоны; `tests/self_M3_zones.html`/`tests_zones.js` добавить в общий раннер (минимум тестов вырастет с 173).
6. **Спрайты/полная расстановка прочих зон** — M4 (сейчас животные и улучшения не-pen показываются бейджами/жетонами; pen — полная расстановка без изменений).
