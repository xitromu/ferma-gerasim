# M4-B — голос Герасима, звуки Пирата и аудио-рантайм F.Audio (отчёт исполнителя, 30.12.2026)

Итог: **PASS** — 25/25 реплик `lines.js` озвучены Silero `v5_ru` голосом `eugene` натурально (+13 коротких фраз, всего 38 клипов), 16 клипов Пирата из CC0-сэмплов Freesound по всем категориям, `F.Audio` готов и безопасен без аудио/данных, `self_M4_audio.html`: `TOTAL=13 PASS=13 FAIL=0 JS_ERRORS=0`, `tools/build_voice_m4.py check` — OK, пересборка детерминирована.

## 1. Голос Герасима (Silero `v5_ru`, `eugene`, натурально)

**Источник и режим (решения владельца, DECISIONS п. 3, 9):** только `eugene`, сухое натуральное звучание — эталон `voice_demo/gerasim_voice_approved.mp3` (= `gerasim_eugene_dry.mp3`); без понижения тона, темпа, сатурации, эквалайзера и «электронности»; живой диктор не используется. Других голосов в игре нет, браузерный синтез речи не используется (в `src/audio/*` его нет).

**Как сделано:**
- 25 реплик взяты из `src/content/lines.js` (поле `text`, ключ = `id` = `situation`), к ним добавлены 13 коротких служебных фраз (`short_*`: «Молодец!», «Верно!», «Умница!», «Отлично!», «Попробуем ещё раз», «Покажи ответ», «Выбери правильный ответ», «Покормим?», «Позже», «Дальше», «Назад», «Купить», «Собрать монетки»). Тексты не дублируются.
- Словарь ударений — `voice/gerasim/stress.txt` (Герасим → `Гер+асим`, Пират → `Пир+ат`, формы, а также дружок, заждался, горошины, угощенья, соскучились, самовар, крыльце и др.).
- Синтез — существующий voicekit (модель `v5_ru` в кеше, RTX 5060 Laptop GPU), команда (её же выполняет `tools/build_voice_m4.py voice`):

```
C:\projects\CHESS\voicekit\.venv\Scripts\python.exe C:\projects\CHESS\voicekit\voice_tool.py ^
  --phrases voice\gerasim\_raw\phrases.txt --out voice\gerasim\_raw ^
  --speaker eugene --stress voice\gerasim\stress.txt --no-check --pitch 1.0 --tempo 1.0 --kbps 64
```

- **Натуральность:** `--speaker eugene --pitch 1.0 --tempo 1.0` (в `voice_tool.py` при 1.0 сдвиг тона/темпа не выполняется), без сатурации/эффектов; постобработка voicekit только обрезает тишину (`trim top_db=38`), делает ресемпл 48→24 кГц, паддинг 80 мс и нормализацию пика к 0.89 (та же цепочка, что в одобренном демо до сравнения). Журнал: `voice/gerasim/_raw/run.log` (30.12.2026 21:35); `report.csv` — 38/38, `engine=silero`.
- Скопированы в `voice/gerasim/<key>.mp3` + `manifest.json`; `src/audio/voice.js` (`window.FERMA_VOICE = {meta, manifest, clips}`) — 38 data URI `data:audio/mpeg;base64,...`.

**Параметры:** 38 клипов, 24 кГц mono MP3 64 кбит/с (фактически 64), суммарная длительность **68.6 с**, mp3 **548 736 Б (535.9 КБ)**, `voice.js` **752 976 Б** (в базе64; бюджет ≤2–3 МБ).

| ключ | сек | текст |
|---|---:|---|
| greeting_first | 2.74 | Здравствуй, дружок! Я Герасим, а это Пират. |
| greeting_morning | 2.81 | Доброе утро! Ферма уже проснулась, ждём тебя. |
| greeting_return | 2.83 | А вот и ты! Пират хвостом виляет — заждался. |
| correct_1 | 2.09 | Верно! Раз, два — и готово! |
| correct_2 | 1.70 | Молодец! Пират, дай лапу! |
| correct_3 | 1.90 | Ты считаешь, как настоящий фермер! |
| correct_4 | 2.26 | Хорошо-то как! Прямо сердце радуется. |
| wrong_1 | 2.30 | Не спеши, дружок. Давай ещё разок. |
| wrong_2 | 1.97 | Ничего страшного, подумаем вместе. |
| wrong_3 | 1.99 | Почти получилось! Попробуй ещё. |
| streak_3 | 2.64 | Вот это счёт! Три в ряд — как горошины! |
| streak_5 | 2.33 | Ух ты! Пират от радости лапы путает! |
| section_done_1 | 2.47 | Раздел пройден! Неси награду на ферму! |
| section_done_2 | 1.58 | Ну, дружок, ты сегодня герой! |
| purchase_1 | 2.47 | Новый друг на ферме! Здравствуй, малыш! |
| purchase_2 | 2.45 | Пират, знакомься! Теперь у тебя есть друзья. |
| purchase_3 | 2.35 | Места и угощенья хватит — добро пожаловать! |
| feeding_1 | 2.21 | Покормим наших — и они спасибо скажут. |
| feeding_2 | 2.26 | Смотри, как уплетает! На здоровье! |
| return_1 | 2.40 | С возвращением! Мы тебя ждали, не тужили. |
| return_2 | 2.38 | Заходи, самовар горячий, звери соскучились. |
| hint_1 | 2.30 | Не торопись, рассмотри картинку внимательно. |
| hint_2 | 2.02 | Можно посчитать по пальцам или парами. |
| sleep_1 | 2.54 | На сегодня хватит. На ферме тихий вечер. |
| sleep_2 | 2.76 | Спокойной ночи, дружок! Пират уже на крыльце сопит. |
| short_molodets / short_verno / short_umnitsa / short_otlichno | 0.74 / 0.65 / 0.74 / 0.77 | Молодец! / Верно! / Умница! / Отлично! |
| short_try_again / short_show_answer / short_choose_answer | 1.20 / 0.89 / 1.34 | Попробуем ещё раз / Покажи ответ / Выбери правильный ответ |
| short_feed_question / short_later / short_next / short_back / short_buy / short_collect_coins | 0.72 / 0.70 / 0.77 / 0.60 / 0.65 / 1.08 | Покормим? / Позже / Дальше / Назад / Купить / Собрать монетки |

## 2. Пират — 16 клипов из CC0-сэмплов (`voice/dog/` → `voice/dog_ready/`)

- Отобрано **16 исходных файлов из 23** (все Freesound CC0 1.0, см. `voice/dog/SOURCES.md`), собрано **16 клипов** (15–20) по категориям: `bark_happy` 3, `yap` 2, `whine_happy` 2, `sniff` 2, `sigh_soft` 2, `snore` 2, `yawn` 1, `eat` 1, `paw` 1.
- Обработка (`tools/build_voice_m4.py dog`, librosa/soundfile/lameenc): выбор фрагмента по огибающей громкости, удаление DC, плавные края 20/40 мс, выравнивание громкости (RMS-цель по категории: лай/тяв −18, визг −19, зевок −20, чавк −22, сопение/вздох/храп/лапы −24 дБ; пик ≤ 0.92), mono 44.1 кГц MP3 64 кбит/с. **Тон/питч/темп не менялись**, EQ и агрессивной фильтрации нет; человеческой речи нет.
- Длинные исходники обрезаны: `snore_1` (87 с) → 10.1–13.7 с; `snore_2` (11.5 с) → 0.3–3.2 с; `eat_2` (66.8 с) → 0.05–2.65 с; `sniff_1` (8.3 с) → 1.7–3.9 с; `sniff_2` (6.6 с) → 0.2–2.9 с; `paw_2` (6.9 с) → 0–2.0 с. `sigh_soft_2` («SuspiroPerritoYMiniGuau»): по огибающей активный звук один — мягкий выдох 0.30–0.80 с, далее тишина; взят фрагмент 0.20–0.98 с. Тихо записанные `eat_1` (пик −25 дБ, RMS −56 дБ) и `paw_1` (пик −42 дБ) не использованы — вместо них более чистые `eat_2` и `paw_2`.
- Итог: mp3 **202 075 Б (197.3 КБ)**, суммарно **25.4 с**, `src/audio/dog.js` **285 456 Б** (бюджет ≤0.4–0.8 МБ). Черновик NOTICE со всеми 16 файлами (автор, URL, CC0, фрагмент) — `voice/dog_ready/NOTICE.md`.

| ключ | категория | исходник | автор | фрагмент, с | длит., с | RMS / пик, дБ |
|---|---|---|---|---:|---:|---|
| bark_happy_1 | bark_happy | bark_happy_1.mp3 | kwahmah_02 | 0–0.30 | 0.34 | −18.0 / −6.7 |
| bark_happy_2 | bark_happy | bark_happy_2.mp3 | haulaway | 0.50–1.08 | 0.63 | −18.2 / −0.7 |
| bark_happy_3 | bark_happy | bark_happy_3.mp3 | AntumDeluge | 0–1.35 | 1.39 | −18.2 / −0.7 |
| yap_1 | yap | yap_1.mp3 | SecureSubset | 0–0.38 | 0.42 | −18.0 / −2.5 |
| yap_2 | yap | yap_4.mp3 | Wdomino | 0.04–0.56 | 0.55 | −18.0 / −2.6 |
| whine_happy_1 | whine_happy | whine_happy_1.mp3 | AustinXYZ | 0–0.72 | 0.76 | −19.0 / −4.8 |
| whine_happy_2 | whine_happy | whine_happy_2.mp3 | qubodup | 0.10–2.40 | 2.36 | −19.0 / −0.7 |
| sniff_1 | sniff | sniff_1.mp3 (долматинец) | jedg | 1.70–3.90 | 2.26 | −27.0 / −0.7 |
| sniff_2 | sniff | sniff_2.mp3 | binxa | 0.20–2.90 | 2.76 | −24.3 / −0.7 |
| sigh_soft_1 | sigh_soft | sigh_soft_1.mp3 | Joao_Janz | 0.06–0.66 | 0.63 | −23.0 / −5.5 |
| sigh_soft_2 | sigh_soft | sigh_soft_2.mp3 | Caap | 0.20–0.98 | 0.81 | −23.0 / −6.8 |
| snore_1 | snore | snore_1.mp3 | Filmscore | 10.10–13.70 | 3.65 | −24.0 / −2.6 |
| snore_2 | snore | snore_2.mp3 | nielstii | 0.30–3.20 | 2.97 | −24.0 / −2.1 |
| yawn_1 | yawn | yawn_1.mp3 | qubodup | 0–1.10 | 1.16 | −20.0 / −1.2 |
| eat_1 | eat | eat_2.mp3 | swordofkings128 | 0.05–2.65 | 2.65 | −27.3 / −0.7 |
| paw_1 | paw | paw_2.mp3 | Caitlin_100 | 0–2.00 | 2.05 | −24.6 / −0.7 |

`sniff_1` и `eat_1` не дотянули до цели RMS, потому что упёрлись в ограничение пика 0.92 (громкие короткие всплески) — это нормально, без клиппинга. Не использованы 7 исходников: `bark_happy_4`, `yap_2`, `yap_3`, `whine_happy_3`, `yawn_2`, `eat_1`, `paw_1` (дубли категорий/запас).

## 3. F.Audio (`src/audio/audio.js`, 13 617 Б)

Глобальный singleton `window.Ferma.Audio` (контракт — `docs/M4_CONTRACTS.md` §5). Методы: `init`, `unlock`, `playVoice(keyOrSituation, opts)`, `speak(keyOrText, opts)` (алиас, без браузерного TTS), `playDog(key, opts)`, `playSfx('correct'|'soft'|'coin'|'buy'|'prize')`, `stopVoice`, `stopDog`, `stopAll`, `setEnabled`, `setVoice`, `setSound`, `mute`, `hasVoice`, `hasDog`, `getState`.

- `playVoice`/`speak`/`playDog` возвращают Promise `{ok, key, reason?, skipped?}`, никогда не отклоняются; неизвестный ключ/нет данных/нет `Audio` — тихий пропуск без исключений. Клип Герасима ищется по ключу, `situation`/`id` или точному тексту из манифеста.
- Одновременно звучит один голос (новый останавливает предыдущий) и один собачий клип; каналы независимы.
- Настройки читаются из `F.App._state.settings` (или `init({getSettings})`): `voice=false` глушит только голос, `sound=false` — только Пирата/сигналы, `enabled=false` или `mute(true)` — всё; `settings.voiceVolume/soundVolume` — если появятся (0..1). `setVoice/setSound/setEnabled(null)` возвращают следование настройкам.
- Сигналы WebAudio — те же мягкие тона, что в M3 (`correct`, `soft`, `coin`, `prize`), плюс `buy`; создание/возобновление `AudioContext` — через `unlock()` по первому жесту (или при первом `playSfx`).
- Строки синтеза речи браузера в `src/audio/audio.js`, `voice.js`, `dog.js` отсутствуют (проверено тестом и `build_voice_m4.py check`).

## 4. Сборка и воспроизводимость

```
C:\projects\CHESS\voicekit\.venv\Scripts\python.exe tools\build_voice_m4.py all
C:\projects\CHESS\voicekit\.venv\Scripts\python.exe tools\build_voice_m4.py check
```

```
[voice] все клипы уже в ...\voice\gerasim\_raw\clips (для переозвучки --force)
[voice] готово: 38 клипов, 535.9 КБ mp3, manifest=manifest.json, js=voice.js
[dog] готово: 16 клипов, 197.3 КБ mp3, категории {'bark_happy': 3, 'yap': 2, 'whine_happy': 2, 'sniff': 2, 'sigh_soft': 2, 'snore': 2, 'yawn': 1, 'eat': 1, 'paw': 1}
CHECK OK: голос 38 фраз, собака 16 клипов
```

Два прогона `all` подряд дали одинаковые SHA-256: `voice.js` `48a504811179e23276a8450997bc025a2829c7a2a4973e4dc0de1120823f2cd0`, `dog.js` `c830b0f4e8669c040f51c4a5f3874df6e116d68637656f26ea3afdacfceb4251`, `voice/gerasim/manifest.json` `abd9558581f24fa94c770ec517bc65a6872bdea7296b59884e54fb65ee47710b`, `voice/dog_ready/manifest.json` `006524fba3d788f5303353fd96c6a41dae667ed1da54d5adb15a5df889b74729`. `--force` заново синтезирует голос (клипы `_raw/clips` удаляются, Silero детерминирован).

**Итоговые размеры:** `voice/gerasim` (38 mp3 + manifest + stress + `_raw` кеш/журнал) 1.3 МБ; `voice/dog_ready` (16 mp3 + manifest + NOTICE) ~0.26 МБ; `src/audio` (voice.js 753 КБ + dog.js 285 КБ + audio.js 14 КБ) ~1.05 МБ. Встроенные голос+собака в `index.html` дадут ~1.05 МБ прироста (ожидаемо ~7.25 МБ < 8 МиБ).

## 5. Тесты

`tests/tests_audio.js` (13 тестов) + `tests/self_M4_audio.html`. Запуск в Chrome headless (file://, `--allow-file-access-from-files` нужен для чтения исходников `src/audio/*` через XHR):

```
chrome --headless=new --disable-gpu --no-sandbox --allow-file-access-from-files ^
  --virtual-time-budget=8000 --dump-dom file:///C:/projects/GAMES/ferma-gerasim/tests/self_M4_audio.html
```

```
Ферма Герасима — самопроверка M4-B
Тестов: 13

PASS M4-B линии: 25 реплик, id/situation уникальны
PASS M4-B голос: все 25 реплик озвучены ключом id=situation (eugene)
PASS M4-B голос: manifest/clips согласованы, ключи уникальны, eugene натуральный
PASS M4-B голос: все клипы — валидные MP3 data URI (>1 КБ)
PASS M4-B собака: 15–20 клипов, все категории покрыты
PASS M4-B собака: manifest с sourceFile/sourceUrl/author/CC0, обрезка 0.2–5.5 с
PASS M4-B собака: валидные MP3 data URI, размер ≤ 0.8 МБ
PASS M4-B размеры: голос ≤ 3 МБ, собака ≤ 0.8 МБ, всего ≤ 4 МБ
PASS M4-B F.Audio: API на месте, исходники src/audio/* без синтеза речи браузера
PASS M4-B F.Audio: подставное окружение — голос/собака/сигналы/стоп/mute без исключений
PASS M4-B F.Audio: голос не зовёт синтез речи браузера (подмена-шпион)
PASS M4-B F.Audio: уважает settings.sound/voice из состояния игры
PASS M4-B F.Audio: враждебное окружение (Audio/AudioContext бросают, данных нет) — без исключений

TOTAL=13 PASS=13 FAIL=0 JS_ERRORS=0
TITLE: M4-B PASS
```

## 6. Что нужно подключить M4-D

1. **`tools/build.py`**: в `JS_FILES` добавить (до `ui/app.js`): `audio/voice.js`, `audio/dog.js`, `audio/audio.js`. Напоминание: `voice/gerasim/_raw/` в сборку не включать; `index.html` вырастет примерно до 7.25 МБ (< 8 МиБ).
2. **`tests/test_runner.html`**: подключить `../src/audio/voice.js`, `../src/audio/dog.js`, `../src/audio/audio.js` (после `content/lines.js`) и `tests/tests_audio.js` (до `tests_app.js`). **`tests/run_tests.py`**: `MIN_TESTS` +13, маркеры `PASS  M4-B`; при прогоне по http:// XHR-проверка исходников работает штатно.
3. **`src/ui/app.js`**:
   - удалить `speechSynthesis`/`SpeechSynthesisUtterance`, `speak()`, WebAudio-тон `tone()/playSound()`/`audioCtxRef`;
   - первый жест (`pointerdown`/`click`/`keydown`, один раз) → `F.Audio.unlock()`;
   - звуки → `F.Audio.playSfx('correct'|'soft'|'coin'|'buy'|'prize')` (кнопка «Покупка» — `buy`, монетка — `coin`, приз — `prize`);
   - реплики в `showHeroScene`/плашках/тостах → `F.Audio.playVoice(line.situation || line.id)`; `audio.say(text)` в `exercise_ui` → `F.Audio.speak(text)` (неизвестный текст тихо игнорируется — посторонних голосов нет);
   - звуки Пирата: приветствие/верный ответ/серия/покупка/приз — `bark_happy_1..3`, `yap_1..2`, `whine_happy_1..2`; ошибка/подсказка — `sniff_1..2`, `sigh_soft_1..2` (без грустного визга); кормление — `eat_1`; «дай лапу» — `paw_1`; сон/утро — `yawn_1`, `snore_1..2`, `sigh_soft_1`;
   - настройки: подписи «Звук» → «Звуки фермы и Пирата», «Голос» → «Голос Герасима»; `F.Audio` сам читает `state.settings.sound/voice`; при выключении останавливать канал (`F.Audio.stopDog()`/`stopVoice()` или `setSound(false)`/`setVoice(false)`; не забыть вернуть `null`/`true` при включении);
   - убрать из `README.md` строки про `speechSynthesis` и описать `F.Audio`.
4. **NOTICE**: перенести таблицу из `voice/dog_ready/NOTICE.md` + строку про Silero `v5_ru`/`eugene` (некоммерческая лицензия модели) и описание обработки M4-B; дата 30.12.2026.

## 7. Изменённые/созданные файлы M4-B

- `src/audio/audio.js`, `src/audio/voice.js`, `src/audio/dog.js`;
- `voice/gerasim/stress.txt`, `voice/gerasim/<38 mp3>`, `voice/gerasim/manifest.json`, `voice/gerasim/_raw/` (кеш/журнал/прослушивание `review.html`);
- `voice/dog_ready/<16 mp3>`, `voice/dog_ready/manifest.json`, `voice/dog_ready/NOTICE.md`;
- `tools/build_voice_m4.py`, `tests/tests_audio.js`, `tests/self_M4_audio.html`, `docs/M4_CONTRACTS.md`, `docs/reports/M4_B.md`.
- Не менялись: `src/ui/app.js`, `src/styles/*`, `src/content/*`, `src/core/*`, `src/farm/*`, `tools/build.py`, `tests/test_runner.html`, `tests/run_tests.py`, `index.html`, `voice/dog/*`.

## 8. Ограничения

- Слуховая приёмка голоса и собаки — за владельцем: прослушать `voice/gerasim/_raw/review.html` (все 38 фраз), `voice/dog_ready/*.mp3`; технически подтверждены голос `eugene`, натуральный режим (pitch/tempo 1.0, без эффектов), длительности, уровни, отсутствие клиппинга и валидность MP3.
- Silero `v5_ru` — некоммерческая лицензия модели (семья/клуб); для продажи потребуются другие голоса (вне M4-B).
- Голос встроен в `index.html` data URI (отдельная кнопка «Скачать голос» при текущем объёме ~0.54 МБ не требуется; при росте числа фраз M4-D/PWA может вынести `FERMA_VOICE` в отдельный пакет).
- `tests/self_M4_audio.html` при открытии двойным щелчком по file:// без `--allow-file-access-from-files` не сможет прочитать `src/audio/*.js` для проверки отсутствия синтеза речи браузера — запускать с флагом (как выше) или по http://.
