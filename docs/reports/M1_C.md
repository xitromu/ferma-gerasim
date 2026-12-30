# M1-C — отчёт: виджеты, движки, экран упражнения (30.12.2026)

Исполнитель: агент M1-C (DeepSeek-Flash). Работа только в своих файлах из `docs/M1_CONTRACTS.md` §3; чужие папки, git/коммиты/push не трогались.

## Файлы

| Файл | Назначение |
|---|---|
| `src/engines/widgets.js` | `F.Widgets.render(container, visual)` — W1–W6 |
| `src/engines/engine_choice.js` | `F.Engines.choice.mount` — выбор варианта + 5 скинов |
| `src/engines/engine_sequence.js` | `F.Engines.sequence.mount` — слоты + карточки + 4 скина |
| `src/engines/engine_pairs.js` | `F.Engines.pairs.mount` — пары левая/правая колонки |
| `src/engines/exercise_ui.js` | `F.ExerciseUI.create` — экран упражнения и лестница 0/1/2/3 |
| `src/styles/engines.css` | стили движков, виджетов, скинов, адаптив, reduced-motion |
| `tests/tests_engines.js` | DOM-тесты в `window.FermaTests` (24 теста) |
| `tests/self_C.html` | автономная страница запуска (классические `<script src>`), `#results` |
| `docs/reports/M1_C.md` | этот отчёт |

## Что реализовано

### Виджеты (`F.Widgets.render`)
Всё на DOM/CSS (без SVG и внешних картинок), эмодзи-иконки предметов, `role`/`aria-label` на каждом виджете, размеры на `clamp()`/flex, без собственной арифметики (только отображение переданных данных).

- **W1** лента-окно: числа окна `windowStart..windowEnd` с шагом `step`, метки `markers` (точка ●), подсветка `highlight`, круглые числа (кратные 10) выделены, строка направления и обзорная полоса сотни с окном; не более 24 ячеек-предохранитель. Необязательное поле `data.direction`: `"back"` — ячейки окна идут по убыванию (от большего к меньшему независимо от порядка границ), подпись «Направление: ← назад», `data-direction="back"` на корне; по умолчанию (`"forward"` или поле отсутствует) — как раньше, «→ вперёд» (обратная совместимость). `markers`/`highlight`/круглые работают в обоих направлениях, `aria-label` называет направление.
- **W2** две рамки 10+10 (сетка 2×5 на рамку), заполнение слева направо иконками `item`, пустые клетки видны при `showEmpty`, иначе скрыты; `data-count` на рамке.
- **W3** 20 бусин, 4 группы по 5; `count` надетых, `highlight` (кольцо), `crossed` (✕), чередование цветов десятков.
- **W4** домик: целое на крыше, известная часть и «?» (пунктирный контур) в основании.
- **W5** сетка 10×10 (1–100), `missing` показываются как «?» (значение в `data-value`), `highlight` подсвечивает клетки.
- **W6** группы: `groups[{count,label?,icon?,tone?}]`, число колонок `columns` 1..8 (больше 8 клампится к 8; для 7–8 колонок CSS ужимает отступы/шрифт и держит один ряд даже на 360–390 px), точки или иконки, подпись под группой, `data-cols`/`--fg-w6-cols` на сетке. Иконки: `chick`, `grain`, `egg`, `apple`, `carrot`, `coin`, `hare` (🐰), `hare_hat` (🐰 + 🎩 через CSS `::after`), `plate` (🍽️). `tone:"green"` добавляет класс `fg-tone-green` предмету/точке (зелёный оттенок через `filter: sepia/hue-rotate/saturate`, у точек — зелёная заливка) и класс `fg-w6-tone-green` + `data-tone="green"` группе. При `count:0` с `icon:"plate"` рисуется одна приглушённая пустая тарелка-заглушка (`fg-item-plate fg-plate-empty`, `data-empty="true"` на группе) — для `b-16` две пустые тарелки и куча яблок. Высота сцены `b-16` при `columns:3` на 390 px — 292 px, без переполнения.
- `visual=null` — пустой результат с `destroy()`; минимальные `data:{}` не бросают.

### Движок выбора (`F.Engines.choice`)
`mount({root, instance, onAnswer})` → `{applyWrong(optionId), disableOptions(exceptIds), flashCorrect(optionId), destroy()}`.
Виджет (если `instance.visual`), `prompt` (если не пустой — `ExerciseUI` показывает вопрос в своей шапке и передаёт пустой prompt, чтобы не дублировать), кнопки-варианты `≥64px` (`button`, `data-option-id`). Клик → `onAnswer({optionId, correct})`, монеты не начисляются.
Скины `choice|bubbles|garden|feeding|road` — класс `fg-skin-*` на корне, разная форма/фон/цвет в CSS: карточки, голубые пузырьки-круги, грядки с ростком, корзинки-зерно, жёлтые дорожные знаки.
`applyWrong`: класс `fg-wrong` (мягкое покачивание 0.3 с + серое гашение, без красного) и `disabled`; `disableOptions`: гасит всё, кроме `exceptIds`; `flashCorrect`: зелёная подсветка с ✓ и блокировка всех.

### Движок последовательности (`F.Engines.sequence`)
`mount(...)` → `{applyWrong(), destroy()}`. Слоты `fixed` (некликабельны) и пустые (`button`, «?»), карточки в лотке.
Взаимодействие: тап по карточке (выделение) → тап по пустому слоту (установка, карточка уходит из лотка); тап по занятому слоту возвращает карточку; повторный тап по карточке снимает выбор. Когда все пустые слоты заполнены → `onAnswer({values, correct})`, где `values` — полный ряд по слотам (фиксированные значения + поставленные карточки). После `onAnswer` ввод ждёт `applyWrong` (или `ExerciseUI` блокирует).
`applyWrong()` подсвечивает `fg-wrong` неверные слоты и возвращает их карточки в лоток; верные остаются на месте; ввод снова открыт.
Скины `train|road|bridge|chain`: вагоны на рельсах, дорожные знаки на полотне с разметкой, доски мостика, звенья цепи (CSS-классы `fg-skin-*`).

### Движок пар (`F.Engines.pairs`)
`mount(...)` → `{applyWrong(), destroy()}`. Левая и правая колонки (`button` ≥64px).
Тап слева → выделение, тап справа: верная пара → обе карточки `fg-paired` и `disabled`; неверная → мягкий `fg-wrong` (0.3 с) и сброс выделения, при этом движок сообщает `onAnswer({correct:false})`, чтобы `ExerciseUI` учёл ошибку в лестнице. Тап справа без выбранной левой игнорируется. Все пары собраны → `onAnswer({correct:true})` один раз. `applyWrong()` снимает выделение/метки и разблокирует ввод, `destroy()` очищает корень и классы.

### Экран упражнения (`F.ExerciseUI.create`)
`create({mount, exercise, instance, onComplete, onExit, audio?, onNext?})` → `{destroy()}`.
- Шапка: `prompt` (`.fg-prompt`), кнопки «Повтор» (повторный `audio.say(speech)` + пульс вопроса, без таймеров) и «Назад» (`destroy()` + `onExit()` ровно один раз). При старте — `audio.say(instance.speech || instance.prompt)`; ошибка `audio.say` глушится.
- Движок выбирается по `instance.mode` (`choice|sequence|pairs`), рендерится в `.fg-stage`; неизвестный режим — мягкое сообщение в DOM без исключения.
- Лестница:
  - 0 ошибок → верно → `onComplete({firstTry:true, attempts:1})`;
  - 1 ошибка → «Попробуем ещё раз», неверный вариант гаснет/отключается (герои не грустят);
  - 2 ошибки → «Давай посмотрим вместе» + `hint.after2`, для `choice` — сужение вариантов (верный + один ещё не погашенный неверный, если он есть);
  - 3+ ошибки → в `hint.steps` добавляется по одному шагу на каждую следующую ошибку (последний выделен), для `choice` остаётся только верный вариант — последний выбор делает ребёнок; успех после любой ошибки → `firstTry:false` (в UI «Награда: 1 монетка», при первой попытке — «2 монетки»).
- Праздник: блок `.fg-celebrate` (CSS-анимация 0.5 с, ≤2 с, без таймеров) с кнопкой «Дальше» (`fg-next`); «Дальше» один раз вызывает `onNext(result)` (если передан) либо шлёт всплывающее событие `ferma:next` с `detail=result` на корне упражнения.
- Защита: флаги `busy/finished` (двойной тап не даёт второго `onAnswer`/`onComplete`), после `onComplete` стадия получает `fg-locked` (`pointer-events:none`) и `fg-stage-solved`; `destroy()` снимает DOM и глушит колбэки.
- `onComplete` вызывается ровно один раз на позицию с объектом строго из полей `{firstTry, attempts}`.

### CSS (`src/styles/engines.css`)
Крупные цели: варианты, слоты, карточки, пары — `min-height/min-width 64px`, «Повтор/Назад» — 56 px, «Дальше» — 64 px; крупные шрифты `clamp()`. Адаптив: flex/grid с переносом, `@media (max-width:420px)` слегка ужимает отступы/минимумы (58 px), на 1280 px контент ограничен 980 px и центрирован. Классы мягкой ошибки `.fg-wrong` (серое гашение + покачивание 0.3 с, без красного), успеха `.fg-correct`/`.fg-paired`/`.fg-celebrate`, подсказок `.fg-hint/.fg-step-current`. Reduced motion: `@media (prefers-reduced-motion: reduce)` и класс `.fg-reduced-motion` на любом предке — анимации/переходы 0.01 мс.

## Тесты

Регистрируется 27 тестов в `window.FermaTests` (подставные instance по формам контракта, без импорта `ab_exercises`): виджеты W1–W6 и пустые данные; W1 `direction:"back"` (подпись «← назад», убывающий порядок, метки/подсветка/крупные, обратная совместимость без `direction`); W6 `columns:8` (не режется до 6, кламп >8, пустые группы с `columns:3`), W6 `tone:"green"`, `hare`, `hare_hat`, `plate` (count 0 — одна пустая тарелка-заглушка, count 3 — три обычные, сцена b-16); `choice` (верный/неверный, `applyWrong`/`disableOptions`/`flashCorrect`/`destroy`, 5 скинов); `sequence` (сборка, возврат карточки, неверный порядок + `applyWrong`, 4 скина); `pairs` (верная/неверная пара, блокировка, `applyWrong`, `destroy`); `ExerciseUI`: лестница 0/1/2/3 (в т.ч. после 3 ошибок `firstTry:false`, при 0 — `firstTry:true`), шаги по одному (0→2 шага), двойной клик не вызывает `onComplete` дважды, «Назад» → `onExit` один раз, «Повтор» и `audio.say`, ошибка audio не ломает экран, pairs через UI, `destroy`.

### Команда и фактический вывод (Chrome headless, Windows)

```
"C:/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --no-sandbox --dump-dom "file:///C:/projects/GAMES/ferma-gerasim/tests/self_C.html"
```

Вывод из `<pre id="results">` (30.12.2026):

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

ИТОГ: всего=27 PASS=27 FAIL=0 JS_ERRORS=0
```

Штатный раннер оболочки (после правок, 30.12.2026):

```
PYTHONIOENCODING=utf-8 python tests/run_tests.py
...
TOTAL=108 PASS=108 FAIL=0 JS_ERRORS=0
http://: меню отрисовано, ошибок нет
file://: меню отрисовано, ошибок нет
index.html SHA-256: 47968e248e040e5f9a12c2f771519ececf337b490ac3f172267752e94614cc67
РЕЗУЛЬТАТ: PASS   (код возврата 0)
```

`run_tests.py` штатно пересобрал `index.html` через `tools/build.py` (новый SHA-256 выше — изменения виджетов/CSS вошли в сборку); тесты M1 в общем раннере: 108/108 (включая новые 3 теста виджетов).

Дополнительно (временные страницы, затем удалены): в контейнере 360 px все три режима (`choice` bubbles + W2, `sequence` train + W3, `pairs` + W5), а также W1 и W6 не дают горизонтального переполнения (scrollWidth упражнений = 360, элементов с правым краем > 360 нет); высота варианта-пузырька 99 px. Снимки на 1280×900 — вид корректный, условие и кнопки не перекрываются. После правок замерено: W6 с 8 группами на 360 px — 8 дорожек сетки, все группы в одной строке, правый край = 360; W6 с 7 группами на 360 px — 7 дорожек, одна строка; W1 «назад» — 10→1, подпись «← назад»; зелёный цыплёнок и зайцы заметно отличаются цветом от жёлтых/белых (скриншоты просмотрены); b-16-сцена (2 пустые тарелки + 18 яблок, `columns:3`) на 390 px — высота 292 px, пустые тарелки видны и приглушены.

## Ограничения и замечания для M1-E

- Правки по ревью Kimi (замечания №3–№5 к виджетам, 30.12.2026): формы данных согласованы с M1-B — генераторы обратного счёта передают W1 `direction:"back"` (поддерживается также `windowStart/windowEnd` в любом порядке), а `a-18`/`a-19`/`b-16` — W6 с `tone:"green"`, иконками `hare`/`hare_hat`/`plate` и `columns` до 8; без этих полей виджеты работают по-старому. Сами генераторы `ab_exercises.js` (не файл M1-C) должны начать передавать новые поля; до этого W1 остаётся «вперёд», а W6 — прежним.
- В `sequence` `values` в `onAnswer` — полный ряд по слотам (фиксированные + вставленные); при неверном порядке `ExerciseUI` вызывает `applyWrong`, возвращающий только неверно стоящие карточки.
- В `pairs` о неверной паре движок сообщает через `onAnswer({correct:false})` (в контракте `mount` нет отдельного колбэка ошибки, а лестнице UI нужно знать об ошибке); `correct:true` — только когда собраны все пары.
- «Дальше» после праздника: `onComplete` вызывается сразу при верном ответе (один раз); переход к следующей позиции — по `onNext` (необязательный параметр `create`) или событию `ferma:next` на корне/`mount` с `detail={firstTry, attempts}`. Автоперехода по таймеру нет.
- Ветка `choice` при сужении оставляет верный + один неверный вариант, поэтому в `choice` после 2 ошибок достижимы максимум 3 ошибки (3-я показывает первый шаг, затем остаётся только верный вариант); шаги `hint.steps[1+]` реально раскрываются в `sequence`/`pairs`, где ошибок может быть больше трёх.
- CSS-класс reduced motion — `.fg-reduced-motion` на предке (`html`/`body`/контейнере) или системный `prefers-reduced-motion`; UI сам класс не выставляет — это делает оболочка по `state.settings.reducedMotion`.
- Движок не начисляет монеты и не пишет прогресс — это остаётся за `F.Progress`/`F.Economy` в M1-E.
- Звуковых эффектов (WebAudio) в движках нет: только опциональный `audio.say(speech)`; сигналы «верно/мягко/монетка» — зона M1-E.
