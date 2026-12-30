# M4 — контракты и рамки этапа (голос и звук, 30.12.2026)

Дополняет `ARCHITECTURE.md` (§9, §11.8–11.10), `DECISIONS.md` (п. 3, 9, 10, 15), `M3_CONTRACTS.md` (§7), `ROADMAP.md` (M4). Описывает только голос/звук (M4-B) и его интеграцию; финальный арт, PWA/офлайн, оптимизация и итоговые лицензии — вне этого контракта.

## 1. Состав (голос и звук)

- **M4-A** (сделано): 23 CC0-сэмпла собаки в `voice/dog/`, источники и лицензии — `voice/dog/SOURCES.md`, отчёт `research/dog_samples.md`.
- **M4-B** (этот этап, сделано): голос Герасима (Silero `v5_ru`, `eugene`, натурально), 16 клипов Пирата из CC0-сэмплов, рантайм `F.Audio`, тесты, отчёт `docs/reports/M4_B.md`.
- **M4-D** (следующий): интеграция в `src/ui/app.js`, `tools/build.py`, `tests/test_runner.html`, `tests/run_tests.py`, `index.html`, `README.md`, итоговый `NOTICE`.

## 2. Жёсткие решения владельца

- В игре нет комментариев от посторонних голосов: все реплики/подсказки/похвала/системные фразы — только Герасим голосом Silero `eugene` в натуральном звучании (без понижения тона, темпа, сатурации, «электронности», без живого диктора).
- Браузерный синтез речи (speechSynthesis / SpeechSynthesisUtterance) полностью убирается из игры; в `src/audio/*` его нет и быть не должно.
- Пират — только собачьи звуки (CC0 Freesound, `voice/dog/`), без человеческой речи, скулежа на ошибку и злого рыка.
- Все сторонние звуки фиксируются в NOTICE: автор, URL, лицензия, дата, обработка.

## 3. Артефакты M4-B (файлы и форматы)

| файл | назначение |
|---|---|
| `src/audio/voice.js` | `window.FERMA_VOICE = { meta, manifest, clips }`; `clips[key]` — `data:audio/mpeg;base64,...`; `manifest[key]` — `{key, kind, id?, situation?, text, file, speaker, duration, bitrateKbps, sampleRate, channels, bytes, sha256}`; `meta` — движок/голос/режим/размеры |
| `src/audio/dog.js` | `window.FERMA_DOG = { meta, manifest, clips }`; `manifest[key]` — `{key, category, description, file, sourceFile, sourceUrl, previewUrl, author, license, licenseUrl, trim, duration, bitrateKbps, sampleRate, channels, bytes, sha256, rmsDb, peakDb}` |
| `src/audio/audio.js` | `F.Audio` — singleton рантайма (см. §5); без speechSynthesis, ошибки не бросает |
| `voice/gerasim/` | `<key>.mp3` (38 шт., 24 кГц mono MP3 64 кбит/с) + `manifest.json` + `stress.txt`; `_raw/` — кеш/журнал voicekit (в сборку не входит) |
| `voice/dog_ready/` | `<key>.mp3` (16 шт., 44.1 кГц mono MP3 64 кбит/с) + `manifest.json` + `NOTICE.md` (черновик NOTICE) |
| `tools/build_voice_m4.py` | воспроизводимая сборка: `voice` / `dog` / `all` / `check`; запускается интерпретатором voicekit |
| `tests/tests_audio.js`, `tests/self_M4_audio.html` | 13 тестов M4-B и самопроверка (file:// или http://) |

## 4. Ключи и манифесты

- **Голос, 25 реплик:** ключ = `id` = `situation` из `src/content/lines.js` (`greeting_first`, `greeting_morning`, `greeting_return`, `correct_1..4`, `wrong_1..3`, `streak_3/5`, `section_done_1/2`, `purchase_1..3`, `feeding_1/2`, `return_1/2`, `hint_1/2`, `sleep_1/2`). `manifest[key].text` дословно равен `lines[i].text`.
- **Голос, короткие фразы (13):** `short_molodets`, `short_verno`, `short_umnitsa`, `short_otlichno`, `short_try_again`, `short_show_answer`, `short_choose_answer`, `short_feed_question`, `short_later`, `short_next`, `short_back`, `short_buy`, `short_collect_coins` (`kind: "ui"`). Тексты не дублируют 25 реплик.
- **Пират, 16 клипов, категории:** `bark_happy` (3), `yap` (2), `whine_happy` (2), `sniff` (2), `sigh_soft` (2), `snore` (2), `yawn` (1), `eat` (1), `paw` (1). Ключи: `bark_happy_1..3`, `yap_1..2`, `whine_happy_1..2`, `sniff_1..2`, `sigh_soft_1..2`, `snore_1..2`, `yawn_1`, `eat_1`, `paw_1`. Назначение: ошибка/подсказка — `sniff`/`sigh_soft` (не `whine_happy`), сон — `yawn`/`snore`, кормление — `eat`, лапа — `paw`.
- Манифесты и клипы сверяются `tools/build_voice_m4.py check` и `tests_audio.js`: нет пропусков/лишних ключей, дублей текста и sha256, все data URI — валидный MP3 > 1 КБ, лицензия собаки `CC0 1.0`, есть `sourceUrl`/`author`/`sourceFile`.
- Бюджеты: голос ≤ 3 МБ (факт ~0.54 МБ mp3, `voice.js` ~0.75 МБ), собака ≤ 0.8 МБ (факт ~0.20 МБ mp3, `dog.js` ~0.29 МБ), суммарно ≤ 4 МБ.

## 5. F.Audio (`src/audio/audio.js`)

`F.Audio` — глобальный singleton в `window.Ferma.Audio`. Все методы безопасны при любом окружении (нет Audio/AudioContext/данных/ключа — тихий пропуск, без исключений и без unhandled rejection).

| метод | поведение |
|---|---|
| `unlock()` | вызывается на первом жесте пользователя; создаёт/возобновляет `AudioContext`, ставит `unlocked=true`; возвращает boolean |
| `playVoice(keyOrSituation, opts?)` | проигрывает клип Герасима из `FERMA_VOICE` (по ключу, situation/id или тексту); останавливает предыдущий голос; уважает `settings.voice`/мастер-mute; возвращает Promise `{ok, key, reason?, skipped?}` (не отклоняется) |
| `speak(keyOrText, opts?)` | алиас для совместимости: то же, что `playVoice`, поиск по ключу или тексту; браузерный TTS не используется |
| `playDog(key, opts?)` | проигрывает клип Пирата из `FERMA_DOG`, останавливает предыдущий; уважает `settings.sound`; возвращает Promise |
| `playSfx(name, opts?)` | `'correct' \| 'soft' \| 'coin' \| 'buy' \| 'prize'` — мягкие WebAudio-сигналы (как в M3, плюс `buy`); уважает `settings.sound`; возвращает boolean |
| `stopVoice()`, `stopDog()`, `stopAll()` | остановить канал(ы) |
| `setEnabled(on\|null)`, `mute(on?)` | мастер-выключатель всех каналов; `null` — снова следовать настройкам; `mute(true)` = `setEnabled(false)` |
| `setVoice(on\|null)`, `setSound(on\|null)` | ручное переопределение канала; `null` — следовать настройкам |
| `init({getSettings?, audioFactory?, contextFactory?})` | опциональная настройка (по умолчанию настройки читаются из `F.App._state.settings`); смена фабрик сбрасывает элементы/контекст |
| `hasVoice(key)`, `hasDog(key)`, `getState()` | проверка наличия ключа; состояние `{unlocked, enabled, voice, sound, playingVoice, playingDog, currentVoice, currentDog, voiceClips, dogClips, hasVoiceElement, hasDogElement, lastError}` |

Правила: одновременно не более одного голоса (новый заменяет старый); голос и собака — независимые каналы; громкость — `opts.volume` × `settings.voiceVolume/settings.soundVolume` (если заданы, 0..1); `settings.voice=false` глушит только голос, `settings.sound=false` — только собаку/сигналы, `settings.enabled=false` или `mute(true)` — всё. Fallback: нет клипа/данных/Audio — тихо ничего не делает; экран и логика игры не блокируются.

## 6. Интеграция M4-D

1. `tools/build.py`: добавить в `JS_FILES` (до `ui/app.js`): `audio/voice.js`, `audio/dog.js`, `audio/audio.js`; проверить сборку (ожидаемый прирост `index.html` ~1.05 МБ, итог ~7.25 МБ < 8 МиБ). `voice/gerasim/_raw` в сборку не включать.
2. `tests/test_runner.html`: подключить `../src/audio/voice.js`, `../src/audio/dog.js`, `../src/audio/audio.js`, `tests_audio.js` (после `lines.js`/до `tests_app.js`); `tests/run_tests.py`: увеличить `MIN_TESTS` на 13, добавить маркеры `PASS  M4-B`.
3. `src/ui/app.js`: удалить `speechSynthesis`, `AudioContext`-тон и старые `speak/playSound`; перевести на `F.Audio`:
   - первый `pointerdown`/`click`/`keydown` → `F.Audio.unlock()` (один раз);
   - звуки ответа/покупки/монетки/приза → `F.Audio.playSfx('correct'|'soft'|'coin'|'buy'|'prize')`;
   - реплики Герасима в сценах/плашках → `F.Audio.playVoice(line.situation || line.id)` (или `F.Audio.playVoice(key)`); `audio.say(text)` в движках → `F.Audio.speak(text)` (неизвестный текст тихо пропускается — посторонних голосов нет);
   - звуки Пирата по ситуации: приветствие/победа/серия/покупка/приз → `bark_happy`/`yap`/`whine_happy`; ошибка/подсказка → `sniff`/`sigh_soft`; кормление → `eat`; лапа → `paw`; сон → `yawn`/`snore`/`sigh_soft`;
   - переключатели настроек: `state.settings.sound/voice` читаются `F.Audio` автоматически; при выключении останавливать канал (`stopDog()`/`stopVoice()` или `setSound(false)`/`setVoice(false)`), тексты подписей обновить («Голос Герасима», «Звуки фермы и Пирата»);
   - убрать `слова` из `README.md` про `speechSynthesis`.
4. `NOTICE` (итоговый): перенести таблицу и формулировки из `voice/dog_ready/NOTICE.md` + строку про Silero `v5_ru`/`eugene` (некоммерческая лицензия модели) и обработку M4-B; указать дату 30.12.2026.

## 7. Приёмка M4-B

- 25/25 реплик `lines.js` озвучены Silero `v5_ru` `eugene` натурально (pitch/tempo 1.0, без сатурации), ключ = `id` = `situation`; +13 коротких фраз; ключи уникальны; тексты совпадают.
- 16 клипов Пирата (15–20), все категории покрыты, все источники CC0 1.0 с URL/автором в манифесте и `NOTICE.md`.
- `F.Audio` реализован по §5, `speechSynthesis` в `src/audio/*` отсутствует, подставное/враждебное окружение не бросает исключений.
- `tests/self_M4_audio.html` в Chrome headless (file://): `TOTAL=13 PASS=13 FAIL=0 JS_ERRORS=0`; `tools/build_voice_m4.py check` — OK; пересборка детерминирована.
