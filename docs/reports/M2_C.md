# M2-C — отчёт: движок multi, W5 «Пифагор», sequence skin table (30.12.2026)

Исполнитель: агент M2-C (DeepSeek-Flash). Работа только в своих файлах из `docs/M2_CONTRACTS.md` §4; `tools/build.py`, `tests/test_runner.html`, `tests/run_tests.py`, `src/ui/*`, `src/content/*`, чужие папки, git/коммиты/push не трогались.

## Файлы

| Файл | Что сделано |
|---|---|
| `src/engines/engine_multi.js` | новый движок `F.Engines.multi` (выбор нескольких вариантов + «Проверить») |
| `src/engines/widgets.js` | W5: необязательный `data.mode:"pythagoras"` — таблица Пифагора 10×10; без `mode` сотенный квадрат не изменился |
| `src/engines/exercise_ui.js` | поддержка `mode:"multi"`: движок multi, лестница 0/1/2/3, `onAnswer` только по «Проверить» |
| `src/engines/engine_sequence.js` | скин `table`, необязательная подпись слота `label` |
| `src/styles/engines.css` | стили multi (selected/disabled/скины/«Проверить»), W5 pythagoras, sequence table, адаптив 360–420 и 1280, reduced-motion наследуется |
| `tests/tests_engines.js` | сохранены все 27 тестов M1-C, добавлено 15 новых (multi, лестница multi, W5 pythagoras, sequence table, self_C) |
| `tests/self_C.html` | подключён `../src/engines/engine_multi.js` до `exercise_ui.js` |
| `docs/reports/M2_C.md` | этот отчёт |

## API движка multi

`F.Engines.multi.mount({root, instance, onAnswer})` →
`{applyWrong(selectedIds), disableOptions(exceptIds), flashCorrect(id|ids?), clearSelection(), getSelected(), destroy()}`.

`instance`: `{mode:"multi", prompt?, speech?, skin:"choice"|"bubbles"|"board", options:[{id,label}], correctIds:[...], visual?|widget?, hint:{after2, steps[]}}`.
- Рендер: виджет (`instance.visual`, либо объект `instance.widget`) → `prompt` (если не пустой; `ExerciseUI` передаёт `""`, т.к. вопрос уже в шапке) → варианты `button.fg-option.fg-multi-option` (`data-option-id`, `aria-pressed`, ≥58 px на ≤420 и ≥64 px на десктопе) → кнопка `button.fg-btn.fg-multi-check` «Проверить» (≥64 px по высоте, `disabled` пока ничего не выбрано и после проверки до `applyWrong`).
- Тап по варианту только переключает `fg-selected`/`aria-pressed`, `onAnswer` не вызывает. Тап по «Проверить» вызывает `onAnswer({selectedIds, correct})` ровно один раз; `correct` — точное равенство множеств `selectedIds` и `correctIds` (лишний или пропущенный верный → `false`). Повторный тап по «Проверить» (и изменение выбора) игнорируется до `applyWrong`/`clearSelection`.
- `selectedIds`/`getSelected()` возвращаются в порядке вариантов (независимо от порядка тапов).
- `applyWrong(selectedIds)`: снимает выделение со всех (в т.ч. с верных), неверно выбранные (не из `correctIds`) получают `fg-wrong` + `disabled` + `aria-disabled`, верные остаются активными; без красного и без анимации покачивания (`.fg-multi .fg-option.fg-wrong { animation:none }`), только мягкое серое гашение; ввод снова открыт.
- `disableOptions(exceptIds)`: отключает (`fg-disabled`, `disabled`, `aria-disabled`) варианты вне списка, снимает их с выбора; `correctIds` внутри движка не меняются.
- `flashCorrect(id)`: подсвечивает `fg-correct` указанный вариант (или массив, или все `correctIds` при вызове без аргумента), снимает `fg-selected`, отключает все варианты и «Проверить».
- `clearSelection()`: сбрасывает выбор и `awaiting`, возвращает кнопку в неактивное состояние. `destroy()`: снимает классы `fg-engine/fg-multi/fg-skin-*`, `data-skin`, виджет и очищает корень; после destroy все методы и клики — no-op.
- Скины `choice` (карточки), `bubbles` (круглые пузырьки), `board` (мел/доска: тёмно-зелёная панель, светлые плитки, выбранная — меловая) — классы `fg-multi fg-skin-*`; неизвестный скин → `choice`. Клавиатура/Enter работают штатно через `<button>` (фокус-обводка `:focus-visible`).

## ExerciseUI для multi

- `mode==="multi"` → `F.Engines.multi.mount`; `instance.prompt` передаётся пустым (не дублируется).
- Верный ответ: `flashCorrect()` (подсвечивает все верные), праздник, `fg-locked`, `onComplete({firstTry, attempts})` один раз (`firstTry:true, attempts:1` при 0 ошибок; после любой ошибки — `firstTry:false`).
- 1 ошибка: «Попробуем ещё раз», `applyWrong(selectedIds)` — выделение снято, неверные выбранные погашены и отключены, верные доступны.
- 2 ошибки: «Давай посмотрим вместе» + `hint.after2` + сужение `disableOptions`: остаются все `correctIds` и минимум один ещё не пробованный неверный (если есть).
- 3+ ошибки: шаги `hint.steps` по одному (`fg-step-current` на последнем), `disableOptions(correctIds)` — остаются только верные; ребёнок сам отмечает их и жмёт «Проверить» (автовыбора за ребёнка нет).
- Повторная отправка после `onAnswer` невозможна (флаги `busy/finished` UI + `awaiting` движка). «Повтор»/«Назад»/«Дальше» работают как в M1; «Повтор» не сбрасывает выбор и не считается попыткой.

## W5 pythagoras

`data.mode === "pythagoras"`: сетка 11 колонок (угол «×», заголовки столбцов 1–10, заголовки строк 1–10, 100 клеток `.fg-w5-cell.fg-w5-prod` с произведением `row*col`). `data-row`/`data-col` у клеток — 1..10. `highlight:[{row,col}]` → класс `fg-w5-highlight`; `missing:[{row,col}]` → текст «?», `data-value` = произведение, класс `fg-w5-missing`. Заголовки — `.fg-w5-head.fg-w5-head-col`/`-row` (не считаются `.fg-w5-cell`), угол — `.fg-w5-corner`. `aria-label` называет таблицу Пифагора, 10×10, число пропусков и подсветок. Своей арифметики, кроме отображения `row*col`, нет. Без `mode` рендерится прежний сотенный квадрат 1–100 без изменений (те же классы, `data-value` из `missing.value`).

## Sequence skin table

`skin:"table"` добавлен в допустимые скины; корень получает `fg-skin-table`. Слоты обёрнуты в `.fg-seq-cell`; если у слота задан `label` (например «6×4»), над ним рисуется `.fg-slot-label`. В табличном скине дорожка слотов — одна строка-таблица без переноса (рамка, вертикальные разделители, клетки фиксированной высоты ≥58 px, `min-width:0` — ужимаются на 360–390 без горизонтальной прокрутки); слоты `fixed`/пустые(`?`)/заполненные/`fg-wrong` стилизованы как клетки. Логика взаимодействия (карточка → слот, возврат, `onAnswer`, `applyWrong`) не менялась; остальные скины `train|road|bridge|chain` не затронуты.

## CSS

- `.fg-multi-option` выбранное состояние (`fg-selected`/`aria-pressed="true"`: голубая рамка + синий кружок с ✓ через `::after`), `.fg-wrong` (без анимации, серое гашение), `.fg-disabled`, `.fg-correct`.
- `.fg-multi-check` — зелёная кнопка ≥64 px, `:disabled`/`aria-disabled` приглушены.
- Скины `.fg-multi.fg-skin-bubbles`, `.fg-multi.fg-skin-board`.
- W5 pythagoras: компактные клетки `clamp(10px, 2.2vw, 15px)`, `max-width:520px`, 11 колонок; missing и highlight переопределены для режима.
- Sequence table: строка-таблица, подписи, клетки.
- Адаптив: `@media (max-width:420px)` — multi-варианты 58 px, «Проверить» 160 px, пузырьки 64 px, табличные слоты без `min-width:64px` и с ужатым шрифтом. Reduced motion: правило `.fg-engine *` / `.fg-reduced-motion *` уже накрывает новые элементы.

Замеры во временной странице (iframe 360 и 390, окно 1280×720; ничего в проекте не осталось):
- 390: `document.scrollWidth=390`, переполнения нет ни в одном кейсе; multi-вариант 89×58 (choice), пузырёк 89×89, доска 109×58, «Проверить» 170×64, клетка sequence-table ≥58 по высоте, W5 pythagoras клетка 34×34 (шрифт 10 px), 100 клеток.
- 360: `scrollWidth=360`, переполнения нет; W5 клетка 31.3×31.3, шрифт 10 px; multi-вариант ≥58 px.
- 1280: без горизонтальной прокрутки; multi-вариант 115–148×72, «Проверить» 202×64, W5 клетка 46.4×46.4 (шрифт 15 px), сетка 520 px по центру.

## Тесты

`tests/tests_engines.js`: все 27 тестов M1-C сохранены без изменений, добавлено 15:
- multi (движок): тап отмечает/снимает, `aria-pressed`, «Проверить» неактивна без выбора, тап по варианту не отправляет ответ; лишний выбранный + двойная/тройная «Проверить» + выбор заблокирован до `applyWrong`; пропущенный верный; верный набор (порядок тапов не важен) и отсутствие дубля `onAnswer`; `applyWrong` (выделение снято, неверный погашен/отключён, верные доступны); `disableOptions`/`clearSelection`/`getSelected`/`flashCorrect`/`destroy`; скины `choice|bubbles|board`, неизвестный скин → `choice`, без `visual` нет виджета.
- multi (ExerciseUI): 0 ошибок → `onAnswer` только по «Проверить», `firstTry:true, attempts:1`, праздник, блокировка, «Дальше»; 1 ошибка → «Попробуем ещё раз», выделение снято, неверный погашен, `firstTry:false, attempts:2`; 2 ошибки → `hint.after2`, сужение (верные + один неверный, шагов нет), `attempts:3`; 3 ошибки → первый шаг подсказки, только верные доступны, последний выбор и «Проверить» делает ребёнок, `firstTry:false, attempts:4`; «Повтор» не сбрасывает выбор и не завершает.
- W5 pythagoras: 100 клеток, 20 заголовков 1–10, произведения (3×4=12, 7×8=56), `missing` → «?» с `data-value`, `highlight` → класс, `aria-label`, destroy; без `mode` — прежний сотенный квадрат (100 клеток, без заголовков).
- sequence table: класс `fg-skin-table`, 3 клетки `.fg-seq-cell`, 3 подписи `.fg-slot-label`, сборка верной строки `12,15,18` и `onAnswer`.
- self_C: наличие `<script ...engine_multi.js>` и `F.Engines.multi` (регистрируется только на `self_C.html`).

Тесты multi в общем раннере (`test_runner.html`) регистрируются условно — только если `F.Engines.multi` уже подключён (сейчас нет, это сделает M2-E). Поэтому в `run_tests.py` добавились только 2 всегда доступных теста (W5 pythagoras, sequence table).

### Фактический вывод self_C (Chrome headless)

```
"C:/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --no-sandbox --dump-dom "file:///C:/projects/GAMES/ferma-gerasim/tests/self_C.html"
```

```
PASS  widgets: W1 лента-окно чисел с метками и подсветкой
PASS  widgets: W2 рамка 10+10
PASS  widgets: W3 бусы-десятка 20 бусин группами по 5
PASS  widgets: W4 домик «целое — две части»
PASS  widgets: W5 сотенный квадрат 10x10
PASS  widgets: W6 группы предметов
PASS  widgets: null и минимальные данные рендерятся без исключений
PASS  widgets: W1 direction back — убывающий порядок и подпись «← назад»
PASS  widgets: W6 columns 8 — один ряд, не режется до 6
PASS  widgets: W6 tone green, hare, hare_hat, plate(count 0)
PASS  choice: верный и неверный вариант
PASS  choice: applyWrong, disableOptions, flashCorrect, destroy
PASS  choice: скины choice|bubbles|garden|feeding|road
PASS  sequence: карточка → слот, возврат, верная сборка
PASS  sequence: неверный порядок, applyWrong и повторная сборка
PASS  sequence: скины train|road|bridge|chain
PASS  pairs: неверная пара мягко сбрасывается, верная блокируется
PASS  ExerciseUI: 0 ошибок → firstTry:true, attempts:1, праздник и блокировка
PASS  ExerciseUI: 1 ошибка → «Попробуем ещё раз», вариант гаснет, firstTry:false
PASS  ExerciseUI: 2 ошибки → hint.after2 и сужение вариантов
PASS  ExerciseUI: 3 ошибки → шаг подсказки, верный выбор делает ребёнок, firstTry:false
PASS  ExerciseUI: 3+ ошибок в sequence → шаги по одному, карточки возвращаются
PASS  ExerciseUI: двойной клик не вызывает onComplete дважды
PASS  ExerciseUI: кнопка «Назад» вызывает onExit один раз
PASS  ExerciseUI: «Повтор» озвучивает снова, ошибка audio не ломает экран
PASS  ExerciseUI: пара «неверная → верная» для pairs
PASS  ExerciseUI: destroy убирает DOM и блокирует ответы
PASS  multi: тап отмечает и снимает вариант, ответ не отправляется
PASS  multi: неверный набор — лишний выбранный и защита от двойной проверки
PASS  multi: неверный набор — пропущенный верный
PASS  multi: верный набор, порядок выбора не важен, двойной клик не дублирует
PASS  multi: applyWrong снимает выделение, неверный гаснет, верные остаются доступны
PASS  multi: disableOptions, clearSelection, getSelected, flashCorrect, destroy
PASS  multi: скины choice|bubbles|board и без виджета
PASS  ExerciseUI multi: 0 ошибок → onAnswer только по «Проверить», firstTry:true
PASS  ExerciseUI multi: 1 ошибка → «Попробуем ещё раз», выделение снято, firstTry:false
PASS  ExerciseUI multi: 2 ошибки → hint.after2 и сужение вариантов
PASS  ExerciseUI multi: 3 ошибки → шаг подсказки, верный выбор и проверка ребёнком
PASS  ExerciseUI multi: «Повтор» не сбрасывает выбор и не отправляет ответ
PASS  widgets: W5 pythagoras — 100 клеток, заголовки 1–10, missing «?», highlight
PASS  sequence: скин table — слоты как клетки таблицы, подписи над слотами
PASS  self_C: подключает engine_multi.js

ИТОГ: всего=42 PASS=42 FAIL=0 JS_ERRORS=0
```

### Штатный прогон `python tests/run_tests.py`

```
PYTHONIOENCODING=utf-8 python tests/run_tests.py
```

```
Прогон 1: 1439294 байт, SHA-256 419adf31596a6e5f821b2518a33ad7904a731779b1994d68cb4365d8e5e2c3e9
Прогон 2: 1439294 байт, SHA-256 419adf31596a6e5f821b2518a33ad7904a731779b1994d68cb4365d8e5e2c3e9
Детерминированность: OK (SHA-256 совпал)
...
TOTAL=121 PASS=118 FAIL=3 JS_ERRORS=0
http://: меню отрисовано, ошибок нет
file://: меню отрисовано, ошибок нет
index.html SHA-256: 419adf31596a6e5f821b2518a33ad7904a731779b1994d68cb4365d8e5e2c3e9
РЕЗУЛЬТАТ: FAIL
```

Счёт 121 = 119 M1 + 2 новых всегда доступных теста (`W5 pythagoras`, `sequence table`), оба PASS; все тесты движков M1-C (27) PASS, `JS_ERRORS=0`, сборка детерминирована.

**3 падения — не от M2-C и были до моих правок** (зафиксировано контрольным прогоном до изменений: `TOTAL=119 PASS=116 FAIL=3`, тот же набор):
- `App: каталог M1 и API оболочки загружены — 9 товаров M1: ожидалось 9, получено 104`
- `App: задания — раздел a открыт, b закрыт при пустом state, c–f «скоро» — подпись «Скоро» у c`
- `App: покупка кормушки списывает 6... — кормушка в панели «Куплено в загоне»`

Причина: M2-D уже обновил `src/content/catalog.js` (104 позиции) и `src/content/sections.js` (c,d доступны), а `tests/tests_app.js`/`src/ui/app.js` (зона M2-E) ещё ждут старого M1-каталога. Файлы M2-D/E я не трогал; после волны M2-E раннер должен дать PASS.

## Что нужно M2-E

1. В `tools/build.py` (`JS_FILES`) и `tests/test_runner.html` добавить `engines/engine_multi.js` **после** `engines/engine_choice.js` и **перед** `engines/exercise_ui.js` (UI вызывает `F.Engines.multi` в момент монтирования, порядок до `exercise_ui.js` важен для читаемости). После этого в общем раннере автоматически зарегистрируются и все 12 multi-тестов из `tests/tests_engines.js` (7 движка + 5 лестницы; сейчас они условно пропущены, т.к. движка в раннере нет) — `TOTAL` станет 133 (119 M1 + 2 новых теста M2-C + 12 multi; без учёта новых тестов M2-E).
2. `F.ExerciseUI.create` уже принимает `instance.mode === "multi"`: передавать `instance` по контракту M2 (`options`, `correctIds`, `skin`, `visual`/`widget`, `hint`) и `exercise.id`; `onComplete` вернёт `{firstTry, attempts}` как обычно.
3. `instance.widget` тоже поддерживается: если `visual` не задан, а `widget` — объект виджета `{widget:"W5", data:{...}}`, он будет отрисован.
4. W5 pythagoras вызывается через `visual: {widget:"W5", data:{mode:"pythagoras", highlight:[...], missing:[...]}}`; для сотенного квадрата `mode` не указывать.

## Ограничения и заметки

- В `multi` выбранный вариант визуально отличается голубой рамкой и синим кружком ✓; голос/звук в движке не реализованы (только `ExerciseUI`/оболочка), монеты не начисляются.
- В `flashCorrect()` без аргумента подсвечиваются все `correctIds`; с аргументом — указанный id/массив (контракт `flashCorrect(id)` поддержан).
- После 2 ошибок в multi остаётся верный набор + один неверный, поэтому при 3-й ошибке (выбран этот неверный) показывается первый шаг подсказки и отключаются все неверные; дальнейшие ошибки невозможны (доступны только верные), шаги `hint.steps[1+]` достижимы только если ребёнок ошибается снова до сужения — в multi их реальное раскрытие ограничено так же, как в `choice` из M1-C.
- Тест `self_C: подключает engine_multi.js` регистрируется только при открытии `self_C.html` (в общем раннере не участвует).
