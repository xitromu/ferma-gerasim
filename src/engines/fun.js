/* F.Fun — M9-3: игровое чутьё.
 * 1) themeFor(exercise, instance) — персонаж-маскот, анимация и акцент для каждого задания
 *    (ключевые слова заголовка/подтемы/промпта → char/*, animal/*, item/*, pen/*; иначе — пул по хешу id).
 * 2) Празднования верного ответа: 4 варианта текста/цвета/искр.
 * 3) Медали рубежей раздела: 5/10/15/20 заданий → «sectionId:level» (level 1..4).
 */
(function (F) {
  "use strict";

  var Fun = F.Fun = F.Fun || {};

  // Все ключи-маскоты существуют в FERMA_ASSETS (см. tools/build.py: CHAR_IDS, ANIMAL_IDS, ITEM_IDS, pen/*).
  var THEME_RULES = [
    { re: /гусениц/, mascot: "char/caterpillar", anim: "crawl", accent: "#8ab17d" },
    { re: /поезд|паровоз|вагон|станц|остановк|рельс/, mascot: "char/train", anim: "drive", accent: "#e07a5f" },
    { re: /ракет/, mascot: "char/rocket", anim: "fly", accent: "#ef476f" },
    { re: /свечк|задува/, mascot: "char/candle", anim: "flicker", accent: "#f4a261" },
    { re: /лягушк/, mascot: "char/frog", anim: "hop", accent: "#52b788" },
    { re: /прыж/, mascot: "char/frog", anim: "hop", accent: "#52b788" },
    { re: /пчел|пчёл|соты|сотах|ули[йя]|уль[яе]в|мёд|мед[ауоы]?\b/, mascot: "char/bee", anim: "fly", accent: "#f9c74f" },
    { re: /костик|пират|косточк/, mascot: "char/pirat_peek", anim: "wiggle", accent: "#8d6e63" },
    { re: /утят|утёнок|утенок/, mascot: "item/duckling", anim: "swim", accent: "#ffd166" },
    { re: /утк|уток|утки|уткам|утка/, mascot: "animal/duck", anim: "swim", accent: "#ffd166" },
    { re: /цыплят|цыплячь|цыплёнок|цыпленок/, mascot: "animal/chick", anim: "bounce", accent: "#ffd166" },
    { re: /яйц|яич/, mascot: "item/egg", anim: "bounce", accent: "#f6bd60" },
    { re: /яблок|яблон|яблоч/, mascot: "item/apple", anim: "bounce", accent: "#e63946" },
    { re: /морков/, mascot: "item/carrot", anim: "wiggle", accent: "#f77f00" },
    { re: /зерн|зёрн|корм|мешк|мешок/, mascot: "item/grain", anim: "bounce", accent: "#d4a373" },
    { re: /зайц|кролик/, mascot: "animal/rabbit", anim: "hop", accent: "#c8b6ff" },
    { re: /телёнок|теленок|телёнк|теленк/, mascot: "animal/calf", anim: "bounce", accent: "#a5c8e1" },
    { re: /коров/, mascot: "animal/cow_zorka", anim: "bounce", accent: "#a5c8e1" },
    { re: /овеч|овц|овец/, mascot: "pen/romashka", anim: "bounce", accent: "#f7ede2" },
    { re: /баран/, mascot: "pen/ram", anim: "bounce", accent: "#e9edc9" },
    { re: /(^|[^а-яё])коз(а|ы|у|е|ой|очк|л|ёл|ел|ам|ах)?([^а-яё]|$)/, mascot: "pen/goat", anim: "hop", accent: "#ccd5ae" },
    { re: /рыб/, mascot: "animal/goldfish", anim: "swim", accent: "#f4a261" },
    { re: /грядк/, mascot: "item/carrot", anim: "wiggle", accent: "#f77f00" },
    { re: /помидор|огород|(^|[^а-яё])сад(у|а|е|ы)?([^а-яё]|$)/, mascot: "item/apple", anim: "bounce", accent: "#e63946" },
    { re: /квадрат|таблиц|пифагор/, mascot: "item/coin", anim: "bounce", accent: "#f4c430" },
    { re: /монет|магазин/, mascot: "item/coin", anim: "bounce", accent: "#f4c430" },
    { re: /тарел/, mascot: "item/plate", anim: "bounce", accent: "#a8dadc" },
    { re: /хомяк/, mascot: "animal/hamster", anim: "bounce", accent: "#ffe0b2" },
    { re: /лошад|пони|конюшн/, mascot: "animal/pony", anim: "hop", accent: "#b08968" },
    { re: /гус(ь|и|я|ей|ы|ак)/, mascot: "animal/goose", anim: "wiggle", accent: "#edf2f4" },
    { re: /петуш|петух/, mascot: "animal/rooster", anim: "bounce", accent: "#e76f51" },
    { re: /курочк|куриц|куры|кур(ах|ы)/, mascot: "animal/hen", anim: "bounce", accent: "#e9c46a" },
    { re: /карп/, mascot: "animal/carp", anim: "swim", accent: "#f4a261" },
    { re: /ромашк|цвет/, mascot: "pen/romashka", anim: "wiggle", accent: "#f7ede2" },
    { re: /трактор/, mascot: "item/delivery_tractor", anim: "drive", accent: "#e76f51" },
    { re: /коробк|ящик|доставк|посылк/, mascot: "item/delivery_crate", anim: "bounce", accent: "#b08968" }
  ];

  // Пул милых персонажей для остальных заданий (детерминированно по хешу id).
  var POOL = [
    { mascot: "animal/chick", anim: "bounce", accent: "#ffd166" },
    { mascot: "animal/rabbit", anim: "hop", accent: "#c8b6ff" },
    { mascot: "animal/hamster", anim: "bounce", accent: "#ffe0b2" },
    { mascot: "item/duckling", anim: "swim", accent: "#ffd166" },
    { mascot: "animal/hen", anim: "bounce", accent: "#e9c46a" },
    { mascot: "char/frog", anim: "hop", accent: "#52b788" },
    { mascot: "char/bee", anim: "fly", accent: "#f9c74f" },
    { mascot: "animal/goldfish", anim: "swim", accent: "#f4a261" },
    { mascot: "animal/calf", anim: "bounce", accent: "#a5c8e1" },
    { mascot: "animal/pony", anim: "hop", accent: "#b08968" },
    { mascot: "pen/goat", anim: "hop", accent: "#ccd5ae" },
    { mascot: "pen/ram", anim: "bounce", accent: "#e9edc9" },
    { mascot: "animal/rooster", anim: "bounce", accent: "#e76f51" },
    { mascot: "animal/goose", anim: "wiggle", accent: "#edf2f4" },
    { mascot: "animal/duck", anim: "swim", accent: "#ffd166" }
  ];

  // M11-B: тематические пулы по разделу (чтобы у таблицы умножения не был утёнок)
  var SECTION_POOL_KEYS = {
    d: ["item/coin", "char/bee", "item/egg", "animal/hen", "animal/rooster", "animal/rabbit"],
    c: ["item/egg", "animal/chick", "animal/hen", "item/carrot", "item/apple", "char/bee"],
    e: ["item/grain", "item/carrot", "item/coin", "char/bee", "animal/hen", "animal/hamster"],
    b: ["animal/chick", "animal/hen", "animal/rabbit", "item/apple", "item/egg", "char/bee"],
    a: ["char/train", "char/frog", "char/bee", "animal/rabbit", "animal/hen", "animal/chick"],
    n1: ["char/train", "char/frog", "animal/chick", "animal/rabbit", "char/bee", "animal/hen"],
    n2: ["item/egg", "animal/chick", "item/apple", "char/bee", "animal/hen", "animal/rabbit"],
    n3: ["char/train", "char/frog", "animal/rabbit", "char/bee", "animal/hen", "animal/chick"],
    f: ["animal/chick", "animal/rabbit", "item/duckling", "animal/hen", "char/frog", "item/coin"]
  };
  var EXTRA_POOL = [
    { mascot: "item/coin", anim: "bounce", accent: "#f4c430" },
    { mascot: "item/egg", anim: "bounce", accent: "#f6bd60" },
    { mascot: "item/apple", anim: "bounce", accent: "#e63946" },
    { mascot: "item/carrot", anim: "wiggle", accent: "#f77f00" },
    { mascot: "item/grain", anim: "bounce", accent: "#d4a373" },
    { mascot: "char/train", anim: "drive", accent: "#e07a5f" }
  ];
  var POOL_BY_KEY = {};
  for (var pk0 = 0; pk0 < POOL.length; pk0++) {
    if (!POOL_BY_KEY[POOL[pk0].mascot]) POOL_BY_KEY[POOL[pk0].mascot] = POOL[pk0];
  }
  for (var pk1 = 0; pk1 < EXTRA_POOL.length; pk1++) {
    if (!POOL_BY_KEY[EXTRA_POOL[pk1].mascot]) POOL_BY_KEY[EXTRA_POOL[pk1].mascot] = EXTRA_POOL[pk1];
  }
  function poolForSection(sectionId) {
    var keys = SECTION_POOL_KEYS[String(sectionId || "")];
    if (!keys || !keys.length) return POOL;
    var out = [];
    for (var i = 0; i < keys.length; i++) {
      var item = POOL_BY_KEY[keys[i]];
      if (item) out.push(item);
    }
    return out.length ? out : POOL;
  }

  var ANIMS = { bounce: 1, hop: 1, fly: 1, drive: 1, wiggle: 1, swim: 1, crawl: 1, flicker: 1 };

  function hashOf(s) {
    try {
      if (F.Util && typeof F.Util.hashStr === "function") return F.Util.hashStr(s);
    } catch (e) {}
    var h = 2166136261 >>> 0;
    var str = String(s == null ? "" : s);
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function themeText(exercise, instance) {
    var ex = exercise || {};
    var inst = instance || {};
    return [ex.id, ex.section, ex.title, ex.subtopic, ex.topic, inst.prompt, inst.speech, inst.mode, inst.skin]
      .filter(function (x) { return x !== undefined && x !== null && x !== ""; })
      .join(" ")
      .toLowerCase();
  }

  // themeFor(exercise, instance) → { mascot, anim, accent, key }
  // key — идентификатор правила (для отчётов/тестов); 'pool:<n>' для пула.
  Fun.themeFor = function (exercise, instance) {
    var text = themeText(exercise, instance);
    var i;
    for (i = 0; i < THEME_RULES.length; i++) {
      var rule = THEME_RULES[i];
      if (rule.re.test(text)) {
        return { mascot: rule.mascot, anim: rule.anim, accent: rule.accent, key: "kw:" + i };
      }
    }
    var idStr = (exercise && exercise.id) ? String(exercise.id) : String((instance && instance.prompt) || text);
    var sectionId = (exercise && exercise.section) ? String(exercise.section) : "";
    var pool = poolForSection(sectionId);
    var idx = hashOf(idStr) % pool.length;
    var p = pool[idx];
    return { mascot: p.mascot, anim: p.anim, accent: p.accent, key: "pool:" + idx };
  };

  Fun.ANIMS = ANIMS;
  Fun.POOL = POOL;
  Fun.SECTION_POOL_KEYS = SECTION_POOL_KEYS;
  Fun.poolForSection = poolForSection;
  Fun.THEME_RULES = THEME_RULES;

  // M11-C В13: зеркальные маскоты — вид (последний сегмент ключа спрайта) и разрешён ли тап
  Fun.mascotSpecies = function (charKey) {
    var s = String(charKey || "");
    var i = s.indexOf("/");
    return i >= 0 ? s.slice(i + 1) : s;
  };
  Fun.mascotFlippable = function (charKey) {
    var s = String(charKey || "");
    if (!s) return false;
    if (s.indexOf("pirat") !== -1) return false; // Пират бегает по сценарию — не зеркалится
    return true;
  };

  Fun.assetSrc = function (key) {
    try {
      if (key && window.FERMA_ASSETS && typeof window.FERMA_ASSETS[key] === "string") return window.FERMA_ASSETS[key];
    } catch (e) {}
    return null;
  };

  // ---------- Празднование верного ответа: 4 варианта ----------

  var CELEBRATIONS = [
    { text: "Молодец!", subFirst: "Первый раз — и сразу верно!", subLater: "Ты справился!", cls: "fg-celebrate-v0", shape: "dot", dir: "up" },
    { text: "Верно!", subFirst: "С первой попытки — чистый счёт!", subLater: "Правильный ответ!", cls: "fg-celebrate-v1", shape: "star", dir: "sides" },
    { text: "Ух ты!", subFirst: "Первый раз — и как метко!", subLater: "Вот это упорство!", cls: "fg-celebrate-v2", shape: "diamond", dir: "rain" },
    { text: "Здорово!", subFirst: "С первой попытки — здорово!", subLater: "Получилось!", cls: "fg-celebrate-v3", shape: "dot", dir: "burst" }
  ];

  var celebrateSeq = 0;

  Fun.celebrations = CELEBRATIONS;

  // Возвращает вариант без побочных эффектов; seq — номер празднования (по кругу 0..3).
  Fun.celebrateVariant = function (seq) {
    var n = (seq == null) ? 0 : Math.floor(Number(seq) || 0);
    if (n < 0) n = -n;
    return CELEBRATIONS[n % CELEBRATIONS.length];
  };

  Fun.nextCelebration = function (salt) {
    var idx = celebrateSeq;
    celebrateSeq++;
    var h = hashOf("celebrate:" + String(salt == null ? "" : salt));
    return CELEBRATIONS[(idx + (h % 2)) % CELEBRATIONS.length];
  };

  Fun._resetCelebrations = function () { celebrateSeq = 0; };
  Fun._celebrationSeq = function () { return celebrateSeq; };

  // ---------- Медали рубежей: 5/10/15/20 заданий раздела ----------

  var LEVELS = [
    { level: 1, at: 5, title: "Пять заданий позади!", medal: "Медаль «Первые пять»", voice: "reward/level1", line: "Пять заданий позади! Держи медаль!" },
    { level: 2, at: 10, title: "Десять заданий позади!", medal: "Звезда уровня 2", voice: "reward/level2", line: "Десять заданий позади! Отлично!" },
    { level: 3, at: 15, title: "Пятнадцать заданий позади!", medal: "Медаль «Пятнадцать побед»", voice: "reward/level3", line: "Пятнадцать заданий позади! Ты молодец!" },
    { level: 4, at: 20, title: "Двадцать заданий позади!", medal: "Звезда уровня 4", voice: "reward/level4", line: "Двадцать заданий позади! Ещё чуть-чуть!" }
  ];

  var MEDAL_RE = /^([a-z][a-z0-9]*):([1-4])$/;

  Fun.LEVELS = LEVELS;
  Fun.MEDAL_RE = MEDAL_RE;

  Fun.levelForCount = function (count) {
    var n = Math.floor(Number(count) || 0);
    for (var i = 0; i < LEVELS.length; i++) {
      if (LEVELS[i].at === n) return LEVELS[i];
    }
    return null;
  };

  Fun.levelByNumber = function (level) {
    for (var i = 0; i < LEVELS.length; i++) {
      if (LEVELS[i].level === level) return LEVELS[i];
    }
    return null;
  };

  Fun.medalId = function (sectionId, level) {
    return String(sectionId) + ":" + String(level);
  };

  Fun.parseMedal = function (id) {
    if (typeof id !== "string") return null;
    var m = MEDAL_RE.exec(id);
    if (!m) return null;
    return { sectionId: m[1], level: parseInt(m[2], 10) };
  };

  Fun.isValidMedal = function (id, sections) {
    var p = Fun.parseMedal(id);
    if (!p) return false;
    var list = Array.isArray(sections) ? sections : (F.Content && Array.isArray(F.Content.sections) ? F.Content.sections : null);
    if (!list || !list.length) return true;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === p.sectionId) return true;
    }
    return false;
  };

  Fun.cleanMedals = function (list, sections) {
    var out = [];
    if (!Array.isArray(list)) return out;
    for (var i = 0; i < list.length; i++) {
      var id = list[i];
      if (typeof id !== "string" || !Fun.isValidMedal(id, sections)) continue;
      if (out.indexOf(id) === -1) out.push(id);
    }
    return out;
  };

  Fun.medalName = function (id) {
    var p = Fun.parseMedal(id);
    if (!p) return "";
    var lv = Fun.levelByNumber(p.level);
    return lv ? lv.medal : "";
  };

  Fun.medalTitle = function (id) {
    var p = Fun.parseMedal(id);
    if (!p) return "";
    var lv = Fun.levelByNumber(p.level);
    return lv ? lv.title : "";
  };

  Fun.medalVoice = function (id) {
    var p = Fun.parseMedal(id);
    if (!p) return "";
    var lv = Fun.levelByNumber(p.level);
    return lv ? lv.voice : "";
  };
})(window.Ferma = window.Ferma || {});
