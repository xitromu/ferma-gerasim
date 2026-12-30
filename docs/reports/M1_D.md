# M1-D — загон, карта слотов и расстановка (отчёт исполнителя)

Дата: 30.12.2026. Исполнитель: агент M1-D (DeepSeek-Flash). Ветка/коммиты не создавались.

## Файлы (только зона владения M1-D)

| Файл | Назначение |
|---|---|
| `src/farm/pen_map.js` | `F.Farm.PEN_MAP`: полигон `roamArea`, якоря `feeder_1/feeder_2/drinker_1`, `slotLabel`, спрайты `sheep_romashka/feeder/drinker`, `isInPolygon` |
| `src/farm/placement.js` | `F.Farm.Placement`: `instanceId`, `sync`, `getInstances`, `canPlace`, `move`, `autoArrange`, `snapshot`, `restore`, `separateAnimals` |
| `src/farm/farm_view.js` | `F.Farm.createView({canvas, state, assets, onStateChange})`: Canvas 2D (обзор 3:4 и загон), DPR, pointer events, drag + тап-альтернатива, гуляние, «Авто/Сброс/Готово» через API |
| `src/styles/farm.css` | Сцена загона, панель кнопок «Авто», «Сброс», «Готово», подсказки, подсветка выбора; 360px+/1280px; кнопки 64 px (56 px на узком экране) |
| `tests/tests_farm.js` | 27 тестов в `window.FermaTests` (логика + DOM-тесты `createView`) |
| `tests/self_D.html` | Автономный запуск тестов M1-D в браузере, результаты в `<pre id="results">` |
| `docs/reports/M1_D.md` | Этот отчёт |

Ассеты `assets/zones/pen/*` и чужие файлы не изменялись (размеры и даты файлов ассетов совпадают с исходными).

## Что реализовано

### `pen_map.js` (`F.Farm.PEN_MAP`)
- `roamArea` — полигон из контракта (8 вершин, нормализованные координаты относительно 1536×1024).
- Якоря: `feeder_1` (x 0.293, y 0.3485, w 0.156, h 0.069), `feeder_2` (x 0.475, y 0.3485, w 0.156, h 0.069), `drinker_1` (x 0.8005, y 0.3475, w 0.189, h 0.071) — центры и размеры строго из диапазонов контракта; `accepts`: `["feeder"]`/`["feeder"]`/`["drinker"]`; `label` и `slotLabel` («Кормушка 1», «Кормушка 2», «Поилка»).
- Спрайты: `sheep_romashka` (animal, `src:"pen/romashka"`, `anchor:[0.5,0.92]`, `footprint:0.055`, `start:{x:0.42,y:0.58}`, `maxPerZone:12`), `feeder` (anchor, `accepts:"feeder"`, `src:"pen/feeder"`, `anchor:[0.5,0.8]`, `footprint:{w:0.14,h:0.07}`), `drinker` (anchor, `accepts:"drinker"`, `src:"pen/drinker"`, `anchor:[0.5,0.8]`, `footprint:{w:0.17,h:0.07}`). Дополнительно: `size` (натуральные пиксели PNG для отрисовки/заглушек), `spriteOrder`, `snapRadius: 0.08`, `animalMax: 12`, `anchorsById`.
- `isInPolygon(point, polygon)` — луч-кастинг, точка на границе считается внутри; принимает `{x,y}` и `[x,y]`, не бросает на NaN/мусоре.
- Проверено: старт Ромашки (0.42, 0.58) внутри `roamArea` с запасом > 0.04 до края.

### `placement.js` (`F.Farm.Placement`)
- `instanceId(itemId, index)` → `itemId + "#" + index` (1-based).
- `sync(state)` — по `state.owned` приводит `state.placement.pen` к каноническому виду: Ромашка #1 — на старте (0.42, 0.58); кормушка/поилка — на первый свободный совместимый якорь; валидные сохранённые позиции не трогаются; лишние записи известных предметов удаляются, битые/неизвестные записи не ломают загрузку (неизвестные itemId остаются как есть и игнорируются); сверх вместимости (2 кормушки, 1 поилка, 12 животных) в загон не ставится, но `owned` никогда не уменьшается.
- `getInstances(state)` → `[{instanceId, itemId, kind, x, y, slotId}]`, стабильная сортировка.
- `canPlace(state, instanceId, x, y)` → `{ok, slotId?, snapped?, reason?, message?, x?, y?}`:
  - животное — только внутри `roamArea` (`outside_roam`), иначе `bounds`/`invalid`;
  - крупный предмет — притягивается к ближайшему **свободному** совместимому якорю в радиусе `0.08` (`snapped:true`, координаты = центр якоря) или отклоняется: `anchor_occupied` (рядом только занятый совместимый якорь) / `too_far`;
  - занятый якорь другим предметом не принимается; сам предмет свой якорь не блокирует.
- `move(state, instanceId, x, y)` — применяет `canPlace`; при отказе состояние не меняется (предмет остаётся на прежней позиции, координаты не отрицательные).
- `autoArrange(state)` — детерминированно и идемпотентно: крупные — по якорям (в порядке спрайтов/индексов), животные — построчная раскладка по горизонтальным сечениям `roamArea` + мягкое расталкивание; одно животное — на старте; ничего не удаляет.
- `snapshot(state)` / `restore(state, snapshot)` — только позиции (`{pen:{id:{itemId,x,y,slotId}}}`), `owned` не меняется; restore не удаляет предметы, купленные после снимка, и не мутирует снимок.
- `separateAnimals(list)` — чистая функция (вход не мутирует): мягко расталкивает пересекающиеся следы (порог = сумма радиусов `footprint`), возвращает копии с новыми `x,y`, удерживает точки внутри `roamArea`.

### `farm_view.js` (`F.Farm.createView`)
API: `enterPen()`, `exitPen()`, `setEdit(bool)`, `select(instanceId|null)` (доп. для тап-альтернативы и доступных списков), `getSnapshot()`, `getEditSnapshot()` (доп.), `resetEdit()`, `autoArrange()`, `moveSelectedTo(x,y)` (он же `placeSelectedAt`), `resize()`, `draw()` (синхронная отрисовка для тестов), `destroy()`, `getDebugState()`.

- Canvas 2D, DPR (1..3), `touch-action: none` (CSS + JS), подстройка под контейнер (`resize()`, ResizeObserver/window resize).
- `overview`: временная схема 3:4 (доска 1080×1440, сетка 12×16), 13 зон из архитектуры §5.1 с подписями и цветами, открытые — цветные, закрытые — дымка + «Откроется после «…»»; кликабельна только зона `pen` (тап → `enterPen()`), остальные тапы дают мягкую подсказку-тост (без перехода).
- `pen`: фон `pen/background` по cover без искажений (единая карта координат), при отсутствии/ошибке загрузки — аккуратная цветная заглушка (небо/трава/забор/навес/цветы); спрайты `pen/romashka|feeder|drinker` рисуются по `anchor` от точки земли, натуральный размер масштабируется вместе с картой; при отсутствии ассетов — цветные заглушки (овечка, кормушка с овощами, поилка с водой). Сортировка по y точки земли (с учётом визуальной позиции при drag).
- Режим редактирования: подсветка якорей (совместимые свободные — золотые с подписью слота, свободные — пунктир, занятые совместимые — приглушённые), подсветка выбранного предмета; drag мышью/пальцем через pointer events с порогом 5 px (в пределах 4–6 px), предпросмотр притяжения к якорю/лужку, при отпускании — `canPlace`/`Placement.move`, сохранение через `F.Storage.save(state)` (если есть, ошибки — в `state.diagnostics`) и `onStateChange(state)`; отмена drag (`pointercancel`) и недопустимый сброс возвращают предмет на прежнюю позицию с мягкой подсказкой.
- Тап-альтернатива: тап по предмету — выбрать (подсветка), второй тап по месту/якорю — `moveSelectedTo`; тап по прямоугольнику якоря притягивает к его центру.
- `setEdit(true)` делает снимок позиций (для «Сброса»), `resetEdit()` возвращает позиции входа в редактирование; `autoArrange()` — детерминированная авто-расстановка. Обе сохраняют состояние и вызывают `onStateChange`.
- Гуляние: животные плавно бродят в `roamArea` (случайные точки рядом, скорость 0.03 ед/с) в режиме загона; останавливаются в режиме редактирования, при drag, при `state.settings.reducedMotion` (и `prefers-reduced-motion`), в скрытой вкладке. Цикл rAF запускается только когда гуляние активно; `draw()` работает синхронно и не зависит от rAF.
- `getDebugState()`: режим, edit, выбранный, drag-предпросмотр, подсказка, размеры/DPR/viewRect, раскладка обзора, инстансы (x,y, drawX,drawY, slotId), якоря с занятостью, флаги загрузки ассетов.

### `farm.css`
- `.farm-screen`, `.farm-scene` (+ `.is-edit`, `.is-dragging`), `.farm-canvas-wrap` (3:2 на ПК, 4:3 на телефоне, 16:9 на 1280+), `.farm-canvas` (`touch-action:none`), `.farm-edit-panel` (в потоке под сценой — не перекрывает её), `.farm-btn` (`min-width/height 64px`, на ≤480px — 56px и flex), модификаторы `--auto/--reset/--done`, `.farm-edit-hint`, `.farm-hint`, `.farm-item-list/.farm-item-chip/is-selected`, `prefers-reduced-motion`.

## Команда и фактический вывод тестов

Команда (Chrome Headless, Windows):

```
"C:/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --no-sandbox --user-data-dir="%TEMP%\ferma_self_D_profile" --dump-dom "file:///C:/projects/GAMES/ferma-gerasim/tests/self_D.html"
```

Атрибуты результата: `data-total="27" data-pass="27" data-fail="0" data-errors="0"`. Содержимое `<pre id="results">`:

```
PASS  PEN_MAP: полигон, якоря и спрайты соответствуют контракту
PASS  PEN_MAP: isInPolygon и старт Ромашки внутри roamArea с запасом
PASS  Placement.instanceId: формат itemId#N
PASS  Placement.sync: Ромашка #1 стоит на старте, остальные по owned
PASS  Placement.sync: идемпотентен и сохраняет валидные позиции
PASS  Placement.sync: неизвестные и битые записи не ломают загрузку
PASS  Placement.sync: owned не теряется, сверх вместимости не ставится
PASS  Placement.canPlace: животное только внутри roamArea
PASS  Placement.canPlace: кормушка встаёт только на feeder_1 или feeder_2
PASS  Placement.canPlace: поилка встаёт только на drinker_1
PASS  Placement: занятый якорь не принимается, предмет остаётся на месте
PASS  Placement.move: недопустимый сброс не теряет предмет
PASS  Placement.move: предмет притягивается к якорю и фиксирует slotId
PASS  Placement.autoArrange: детерминирована, идемпотентна, ничего не удаляет
PASS  Placement.autoArrange: 12 животных без сильных пересечений
PASS  Placement.snapshot/restore: только позиции, owned не меняется
PASS  Placement.separateAnimals: уменьшает пересечения и не мутирует вход
PASS  Placement.getInstances: поля и стабильный порядок
PASS  createView: canvas 800×600, обзор и загон рисуются без исключений
PASS  createView: setEdit, autoArrange, resetEdit меняют getDebugState
PASS  createView: moveSelectedTo — якоря, отказы, снятие выбора
PASS  createView: сохранение через F.Storage.save и onStateChange
PASS  createView: обзор — кликабелен только загон, остальные дают подсказку
PASS  createView: drag животного, отмена и недопустимый сброс
PASS  createView: tap-выбор и второй тап по месту
PASS  createView: resize, destroy и безопасность после destroy
PASS  createView: reduced motion и отсутствие ассетов — заглушки без ошибок

TOTAL=27 PASS=27 FAIL=0 JS_ERRORS=0
```

Дополнительно: все 6 файлов зоны владения проверены как UTF-8 без битой кодировки и без CJK-символов.

## Ограничения и замечания

- В `self_D.html` тесты `createView` запускаются с пустым `assets` (путь цветных заглушек) и с одним заведомо битым data-URI; реальная загрузка `pen_bg/romashka/feeder/drinker` в headless не ожидалась (асинхронна) — её проверяет ручная/интеграционная проба M1-E.
- Визуальная проверка на реальных устройствах (телефон/планшет/ПК, касания) не выполнялась — только headless-тесты и синтетические pointer-события.
- Спрайт Ромашки на старте (0.42, 0.58) по высоте частично перекрывает область якоря `feeder_2` (0.475, 0.3485): в режиме редактирования тап по этому месту попадает в овцу и выбирает её; перетаскиванию кормушки это не мешает (подсветка якоря рисуется под спрайтом, цель притяжения — центр якоря). Если на живой пробе будет неудобно — достаточно уменьшить размер отрисовки животного или поднять точку старта в `PEN_MAP` (без изменения контракта Placement).
- Зона `overview` — временная схема по сетке 12×16 (без художественного фона фермы); фоновые PNG из `mockups/` не используются, как и требует макет «чистый фон + спрайты».
- Остальные предметы каталога M1-E (навес, заборчик, сеновал, колокольчик, барашек, козочка) в `PEN_MAP` не описаны: `sync` их игнорирует (не падает, `owned` сохраняется); подключение — добавлением спрайтов/якорей в `PEN_MAP` без правки `Placement` (для декора предусмотрена ветка `kind !== "animal" && kind !== "anchor"`).
- `moveSelectedTo`/`select` работают программно и в DOM-списке объектов; кнопки «Авто», «Сброс», «Готово» и доступный список предметов размечает оболочка M1-E (стили — в `farm.css`).
- `farm_view.js` содержит встроенные данные обзорной схемы (`F.Farm.OVERVIEW_ZONES`) — при появлении отдельного модуля зон их можно вынести без изменения API.
