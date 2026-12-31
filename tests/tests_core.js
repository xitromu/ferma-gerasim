(function () {
  "use strict";

  var F = window.Ferma || {};
  window.FermaTests = window.FermaTests || [];

  function reg(name, fn) {
    window.FermaTests.push({ name: name, fn: fn });
  }

  function assert(cond, msg) {
    if (!cond) throw new Error(msg || "Проверка не прошла");
  }

  function eq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error((msg ? msg + ": " : "") + "ожидалось " + JSON.stringify(expected) + ", получено " + JSON.stringify(actual));
    }
  }

  function deepEq(actual, expected, msg) {
    var a = JSON.stringify(actual);
    var b = JSON.stringify(expected);
    if (a !== b) {
      throw new Error((msg ? msg + ": " : "") + "ожидалось " + b + ", получено " + a);
    }
  }

  function throwsRussian(fn, pattern, msg) {
    var caught = null;
    try {
      fn();
    } catch (e) {
      caught = e;
    }
    if (!caught) throw new Error((msg || "Ожидалась ошибка") + ": ошибка не возникла");
    assert(caught instanceof Error, (msg || "") + ": ошибка должна быть объектом Error");
    assert(/[А-Яа-яЁё]/.test(String(caught.message)), (msg || "") + ": сообщение должно быть по-русски, получено: " + caught.message);
    if (pattern && !pattern.test(String(caught.message))) {
      throw new Error((msg || "") + ": сообщение не подходит: " + caught.message);
    }
    return caught;
  }

  function fresh() {
    return F.Storage.defaultState();
  }

  function day(y, m, d, h) {
    return new Date(y, m - 1, d, h == null ? 12 : h, 0, 0, 0).getTime();
  }

  function rawSet(key, value) {
    F.Storage._store().setItem(key, value);
  }

  function rawGet(key) {
    return F.Storage._store().getItem(key);
  }

  function collectAll(s, now) {
    return F.Economy.collectAllPending(s, now != null ? now : day(2026, 12, 30));
  }

  /* ---------- Util ---------- */

  reg("Util.rng детерминирован и возвращает [0,1)", function () {
    var a = F.Util.rng(12345);
    var b = F.Util.rng(12345);
    var c = F.Util.rng(54321);
    var diff = false;
    for (var i = 0; i < 500; i++) {
      var x = a();
      var y = b();
      assert(x === y, "одинаковый seed даёт одинаковую последовательность");
      assert(x >= 0 && x < 1, "значение rng вне [0,1): " + x);
      if (x !== c()) diff = true;
    }
    assert(diff, "разные seed должны давать разные последовательности");
    var s1 = F.Util.rng("ферма");
    var s2 = F.Util.rng("ферма");
    assert(s1() === s2(), "строковый seed детерминирован");
  });

  reg("Util.hashStr, shuffle, pick", function () {
    assert(F.Util.hashStr("abc") === F.Util.hashStr("abc"), "hashStr стабилен");
    assert(F.Util.hashStr("abc") !== F.Util.hashStr("abd"), "hashStr различает строки");
    assert(F.Util.hashStr("") === 2166136261, "hashStr пустой строки");
    var src = [1, 2, 3, 4, 5, 6, 7, 8];
    var sh1 = F.Util.shuffle(src, F.Util.rng(77));
    var sh2 = F.Util.shuffle(src, F.Util.rng(77));
    deepEq(sh1, sh2, "shuffle детерминирован от rng");
    deepEq(src, [1, 2, 3, 4, 5, 6, 7, 8], "shuffle не меняет исходный массив");
    var sorted = sh1.slice().sort(function (x, y) { return x - y; });
    deepEq(sorted, src, "shuffle возвращает перестановку");
    var picked = F.Util.pick([10, 20, 30, 40], F.Util.rng(5));
    assert([10, 20, 30, 40].indexOf(picked) !== -1, "pick возвращает элемент массива");
    assert(F.Util.pick([], F.Util.rng(1)) === undefined, "pick пустого массива — undefined");
  });

  reg("Util.clamp, deepClone, uid, escapeHtml", function () {
    eq(F.Util.clamp(5, 1, 10), 5);
    eq(F.Util.clamp(-3, 1, 10), 1);
    eq(F.Util.clamp(99, 1, 10), 10);
    var obj = { a: 1, b: { c: [1, 2, { d: "x" }] } };
    var copy = F.Util.deepClone(obj);
    deepEq(copy, obj, "deepClone копирует структуру");
    copy.b.c[2].d = "y";
    eq(obj.b.c[2].d, "x", "deepClone создаёт независимую копию");
    var u1 = F.Util.uid("item-");
    var u2 = F.Util.uid("item-");
    assert(u1 !== u2, "uid уникальны");
    assert(u1.indexOf("item-") === 0, "uid сохраняет префикс");
    eq(F.Util.escapeHtml("<b a=\"x\">&'</b>"), "&lt;b a=&quot;x&quot;&gt;&amp;&#39;&lt;/b&gt;");
  });

  reg("Util.localDate и wordCount", function () {
    eq(F.Util.localDate(new Date(2026, 11, 30, 23, 59, 59)), "2026-12-30");
    eq(F.Util.localDate(new Date(2026, 0, 5, 0, 0, 1)), "2026-01-05");
    eq(F.Util.localDate(new Date(day(2026, 12, 30))), "2026-12-30");
    eq(F.Util.wordCount("Сколько будет 5 и 3?"), 4, "союз «и» не считается отдельным словом");
    eq(F.Util.wordCount("Сколько — 5 или 6?"), 3, "тире и союз «или» не считаются");
    eq(F.Util.wordCount("5 + 3 = ?"), 2, "числа считаются раздельно");
    eq(F.Util.wordCount("— и а но"), 0);
    eq(F.Util.wordCount(""), 0);
  });

  /* ---------- Storage ---------- */

  reg("Storage.defaultState соответствует схеме", function () {
    var s = F.Storage.defaultState();
    eq(s.schemaVersion, 1);
    eq(s.contentVersion, "m1-1");
    eq(s.updatedAt, 0);
    eq(s.coins, 0);
    assert(Array.isArray(s.ledger) && s.ledger.length === 0, "ledger пуст");
    deepEq(s.completed, {});
    deepEq(s.prizes, []);
    deepEq(s.unlockedZones, ["home", "pen", "well"]);
    eq(s.owned.sheep_romashka, 1, "Ромашка подарена");
    assert(s.placement && s.placement.pen && typeof s.placement.pen === "object", "placement.pen есть");
    eq(s.series, null);
    deepEq(s.daily, { giftDate: "", giftAmount: 0, walkDate: "", walkEarned: 0 });
    deepEq(s.settings, { sound: true, voice: true, reducedMotion: false, noDanger: false });
    deepEq(s.diagnostics, []);
    deepEq(s.pendingCoins, [], "pendingCoins по умолчанию пуст");
    var s2 = F.Storage.defaultState();
    s2.unlockedZones.push("coop");
    eq(s.unlockedZones.length, 3, "defaultState возвращает новый объект");
  });

  reg("Storage save/load roundtrip", function () {
    F.Storage.reset();
    var s = fresh();
    var now = day(2026, 12, 30);
    F.Economy.applyDailyGift(s, now);
    F.Progress.completeExercise(s, "n1-01", true, now);
    collectAll(s, now);
    s.settings.sound = false;
    s.owned.sheep_romashka = 2;
    assert(F.Storage.save(s) === true, "save возвращает true");
    assert(s.updatedAt > 0, "save обновляет updatedAt");
    var loaded = F.Storage.load();
    eq(loaded.coins, 70, "баланс сохранился (подарок 50 + награда 20)");
    assert(loaded.ledger.length >= 2, "журнал сохранился: " + loaded.ledger.length);
    eq(loaded.ledger[0].id, "gift:2026-12-30", "подарок в журнале");
    assert(loaded.completed["n1-01"].firstTry === true, "завершение сохранилось");
    eq(loaded.owned.sheep_romashka, 2);
    eq(loaded.settings.sound, false);
    eq(loaded.updatedAt, s.updatedAt);
    assert(F.Economy.verify(loaded).ok, "загруженное состояние проходит verify");
    F.Storage.reset();
  });

  reg("Storage хранит резервную копию и восстанавливает из неё", function () {
    F.Storage.reset();
    var s1 = fresh();
    s1.owned.sheep_romashka = 3;
    s1.settings.voice = false;
    F.Storage.save(s1);
    var s2 = fresh();
    s2.owned.sheep_romashka = 4;
    F.Storage.save(s2);
    assert(rawGet(F.Storage.BACKUP_KEY), "резервная копия записана перед перезаписью");
    rawSet(F.Storage.KEY, "{это не json");
    var loaded = F.Storage.load();
    eq(loaded.owned.sheep_romashka, 3, "загружена резервная копия");
    eq(loaded.settings.voice, false, "настройки из резервной копии");
    rawSet(F.Storage.BACKUP_KEY, "тоже битое");
    var def = F.Storage.load();
    eq(def.owned.sheep_romashka, 1, "без валидной копии — состояние по умолчанию");
    eq(def.ledger.length, 0);
    F.Storage.reset();
  });

  reg("Storage повреждённый JSON не бросает и даёт defaultState", function () {
    F.Storage.reset();
    rawSet(F.Storage.KEY, "{битый");
    var s = null;
    try {
      s = F.Storage.load();
    } catch (e) {
      throw new Error("load не должен бросать при повреждённом JSON");
    }
    eq(s.schemaVersion, 1);
    eq(s.coins, 0);
    deepEq(s.unlockedZones, ["home", "pen", "well"]);
    rawSet(F.Storage.KEY, JSON.stringify({ schemaVersion: 1, ledger: "не массив" }));
    var s2 = F.Storage.load();
    eq(s2.ledger.length, 0, "невалидная структура заменена на defaultState");
    F.Storage.reset();
  });

  reg("Storage exportJSON/importJSON roundtrip без eval", function () {
    F.Storage.reset();
    var s = fresh();
    var now = day(2026, 12, 30);
    F.Progress.completeExercise(s, "n1-01", true, now);
    F.Economy.applyDailyGift(s, now);
    collectAll(s, now);
    var res = F.Economy.buy(s, { id: "feeder", price: 60, limit: 1, kind: "item" }, now);
    assert(res.ok, "покупка прошла");
    F.Progress.startSeries(s, "n1", 3, now);
    var text = F.Storage.exportJSON(s);
    assert(typeof text === "string" && text.length > 10, "exportJSON возвращает строку");
    var imported = F.Storage.importJSON(text);
    eq(imported.coins, 10, "баланс 50 + 20 − 60 = 10");
    assert(imported.completed["n1-01"], "прогресс импортирован");
    assert(imported.ledger.length >= 3, "журнал импортирован: " + imported.ledger.length);
    eq(imported.ledger.filter(function (e) { return e.type === "buy"; }).length, 1, "покупка в журнале");
    eq(imported.owned.feeder, 1, "покупка импортирована");
    assert(imported.series && imported.series.ids.length === 3, "черновик серии импортирован");
    assert(imported !== s && imported.ledger !== s.ledger, "импорт создаёт независимую копию");
    assert(F.Economy.verify(imported).ok, "импортированное состояние валидно");
    var withHtml = fresh();
    withHtml.diagnostics.push("<script>alert(1)</script>");
    var imp2 = F.Storage.importJSON(F.Storage.exportJSON(withHtml));
    eq(imp2.diagnostics[0], "<script>alert(1)</script>", "текст не исполняется и сохраняется как текст");
    F.Storage.reset();
  });

  reg("Storage importJSON отклоняет ошибки по-русски", function () {
    var s = fresh();
    F.Economy.applyDailyGift(s, day(2026, 12, 30));
    F.Progress.completeExercise(s, "n1-01", true, day(2026, 12, 30));
    var good = JSON.parse(F.Storage.exportJSON(s));

    throwsRussian(function () { F.Storage.importJSON(123); }, /не передан/, "не строка");
    throwsRussian(function () { F.Storage.importJSON("   "); }, /пуст/, "пустой текст");
    throwsRussian(function () { F.Storage.importJSON("{oops"); }, /JSON/, "битый JSON");
    throwsRussian(function () { F.Storage.importJSON("[]"); }, /объект/, "массив вместо объекта");

    var v2 = F.Util.deepClone(good);
    v2.schemaVersion = 2;
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(v2)); }, /более новой/, "новая версия");

    var noVer = F.Util.deepClone(good);
    delete noVer.schemaVersion;
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(noVer)); }, /версии/, "нет версии");

    var noLedger = F.Util.deepClone(good);
    delete noLedger.ledger;
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(noLedger)); }, /ledger/, "нет журнала");

    var extra = F.Util.deepClone(good);
    extra.hack = true;
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(extra)); }, /неизвестное поле/, "лишнее поле");

    var badCoins = F.Util.deepClone(good);
    badCoins.coins = 999;
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badCoins)); }, /не совпадает/, "баланс не совпадает с журналом");

    var dup = F.Util.deepClone(good);
    dup.ledger.push(F.Util.deepClone(dup.ledger[0]));
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(dup)); }, /повторяется/, "дубль события");

    var badType = F.Util.deepClone(good);
    badType.ledger[0].type = "hack";
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badType)); }, /Неизвестный тип/, "неизвестный тип");

    var negIncome = F.Util.deepClone(good);
    negIncome.ledger[0].amount = -2;
    negIncome.coins = 3;
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(negIncome)); }, /отрицательным/, "отрицательный доход");

    var badBuy = F.Util.deepClone(good);
    badBuy.ledger[0].type = "buy";
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badBuy)); }, /увеличивать/, "покупка с плюсом");

    var badSettings = F.Util.deepClone(good);
    badSettings.settings.hack = true;
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badSettings)); }, /неизвестное поле/, "лишняя настройка");

    var badCompleted = F.Util.deepClone(good);
    badCompleted.completed["n1-01"].firstTry = "да";
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badCompleted)); }, /firstTry/, "тип firstTry");

    var badOwned = F.Util.deepClone(good);
    badOwned.owned.feeder = -1;
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badOwned)); }, /Количество|количество/, "отрицательная собственность");

    var badSeries = F.Util.deepClone(good);
    badSeries.series = { sectionId: "a", ids: ["a-01", "a-02"], index: 5, attempts: 0, currentParams: null, seed: 1, rewarded: [] };
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badSeries)); }, /позиц/, "индекс серии вне списка");

    var newer = F.Util.deepClone(good);
    newer.schemaVersion = 99;
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(newer)); }, /обновите|Обновите/i, "слишком новая версия");
  });

  reg("Storage.sanitize чистит мусор и сохраняет корректное", function () {
    var out = F.Storage.sanitize(null);
    eq(out.schemaVersion, 1);
    eq(out.owned.sheep_romashka, 1);
    var dirty = {
      schemaVersion: 7,
      ledger: [
        null,
        { id: "first:a-01", type: "first", amount: 2, ts: 1000, date: "2026-12-30", exerciseId: "a-01", section: "a", firstTry: true, evil: "x" },
        { id: "bad-id", type: "unknown", amount: 5 }
      ],
      completed: {
        "a-01": { firstTry: true, attempts: 2, completedAt: 500, extra: 1 },
        "плохой ключ": { firstTry: true, attempts: 1, completedAt: 0 },
        "__proto__": { firstTry: true, attempts: 1, completedAt: 0 }
      },
      owned: { "sheep_romashka": 0, "feeder": -5, "drinker": 2.9 },
      unlockedZones: ["coop", "pen"],
      placement: {
        pen: {
          "feeder#1": { itemId: "feeder", x: 0.2, y: 0.3, slotId: "feeder_1", extra: true },
          "broken": { itemId: "feeder", x: "нет", y: 0.1 }
        }
      },
      series: { sectionId: "a", ids: ["a-01", "a-01", "a-02"], index: 99, attempts: -4, currentParams: { k: 1 }, seed: 5, rewarded: ["a-01", null], extra: 1 },
      daily: { giftDate: "2026-12-30", giftAmount: 99, walkDate: "bad", walkEarned: -2 },
      settings: { sound: false, evil: true },
      prizes: ["prize_veterok", 5, null],
      diagnostics: ["d1", { code: 1 }, []]
    };
    var s = F.Storage.sanitize(dirty);
    eq(s.schemaVersion, 1);
    eq(s.ledger.length, 1, "мусорные события отброшены");
    eq(s.ledger[0].id, "first:a-01");
    assert(!("evil" in s.ledger[0]), "лишнее поле события отброшено");
    eq(s.completed["a-01"].attempts, 2);
    eq(s.completed["a-01"].firstTry, true);
    assert(!("extra" in s.completed["a-01"]), "лишнее поле завершения отброшено");
    assert(!Object.prototype.hasOwnProperty.call(s.completed, "плохой ключ"), "некорректный ключ отброшен");
    assert(!Object.prototype.hasOwnProperty.call(s.completed, "__proto__"), "опасный ключ отброшен");
    eq(s.owned.sheep_romashka, 1, "Ромашка не может потеряться");
    assert(s.owned.feeder === 0, "отрицательное количество отброшено");
    eq(s.owned.drinker, 2, "дробное количество округлено вниз");
    deepEq(s.unlockedZones, ["home", "pen", "well", "coop"]);
    eq(s.placement.pen["feeder#1"].slotId, "feeder_1");
    assert(!("extra" in s.placement.pen["feeder#1"]), "лишнее поле расстановки отброшено");
    assert(!s.placement.pen["broken"], "битая запись расстановки отброшена");
    deepEq(s.series.ids, ["a-01", "a-02"]);
    eq(s.series.index, 2, "индекс ограничен длиной списка");
    eq(s.series.attempts, 0);
    deepEq(s.series.rewarded, ["a-01"]);
    assert(!("extra" in s.series), "лишнее поле серии отброшено");
    eq(s.daily.giftAmount, 50, "дневной подарок ограничен 50");
    eq(s.daily.walkDate, "");
    eq(s.daily.walkEarned, 0);
    eq(s.settings.sound, false);
    assert(!("evil" in s.settings));
    deepEq(s.prizes, ["prize_veterok"]);
    eq(s.diagnostics.length, 2);
  });

  reg("Storage reset очищает ключи", function () {
    var s = fresh();
    F.Storage.save(s);
    assert(rawGet(F.Storage.KEY), "сохранение есть");
    var r = F.Storage.reset();
    assert(!rawGet(F.Storage.KEY), "основной ключ удалён");
    assert(!rawGet(F.Storage.BACKUP_KEY), "резервный ключ удалён");
    eq(r.coins, 0);
    deepEq(r.completed, {});
  });

  reg("Storage не принимает чужие завершения, зоны и призы", function () {
    F.Storage.reset();
    var now = day(2026, 12, 30);
    var s = fresh();
    F.Progress.completeExercise(s, "n1-01", true, now);
    var good = JSON.parse(F.Storage.exportJSON(s));
    assert(F.Storage.importJSON(JSON.stringify(good)).completed["n1-01"], "исходный импорт валиден");

    var badEx = F.Util.deepClone(good);
    badEx.completed["a-26"] = { firstTry: true, attempts: 1, completedAt: now };
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badEx)); }, /неизвестное упражнение/, "a-26 не из каталога");

    var badSec = F.Util.deepClone(good);
    badSec.completed["zz-01"] = { firstTry: true, attempts: 1, completedAt: now };
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badSec)); }, /раздел/, "неизвестный раздел в completed");

    var badZone = F.Util.deepClone(good);
    badZone.unlockedZones.push("hacked_zone");
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badZone)); }, /зона/, "неизвестная зона");

    var badPrize = F.Util.deepClone(good);
    badPrize.prizes.push("prize_hack");
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badPrize)); }, /приз/, "неизвестный приз");

    var badPlace = F.Util.deepClone(good);
    badPlace.placement.hacked_zone = {};
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badPlace)); }, /зона/, "неизвестная зона расстановки");

    var dirty = F.Util.deepClone(good);
    dirty.completed["a-26"] = { firstTry: true, attempts: 1, completedAt: now };
    dirty.completed["zz-01"] = { firstTry: true, attempts: 1, completedAt: now };
    dirty.unlockedZones.push("hacked_zone");
    dirty.prizes.push("prize_hack");
    dirty.placement.hacked_zone = { "x#1": { itemId: "bell", x: 0.1, y: 0.2, slotId: null } };
    var clean = F.Storage.sanitize(dirty);
    assert(clean.completed["n1-01"], "корректное завершение остаётся");
    assert(!clean.completed["a-26"] && !clean.completed["zz-01"], "чужие завершения отброшены");
    assert(clean.unlockedZones.indexOf("hacked_zone") === -1, "неизвестная зона отброшена");
    deepEq(clean.prizes, [], "неизвестный приз отброшен");
    assert(!clean.placement.hacked_zone, "неизвестная зона расстановки отброшена");
    F.Storage.reset();
  });

  reg("Storage.save не копирует семантически битый main в backup", function () {
    F.Storage.reset();
    var s1 = fresh();
    s1.owned.sheep_romashka = 2;
    s1.settings.voice = false;
    F.Storage.save(s1);
    var s2 = fresh();
    s2.owned.sheep_romashka = 3;
    F.Storage.save(s2);
    var backupBefore = JSON.parse(rawGet(F.Storage.BACKUP_KEY));
    eq(backupBefore.owned.sheep_romashka, 2, "backup содержит первое корректное состояние");
    var now = day(2026, 12, 30);
    var bad = fresh();
    bad.ledger = [{ id: "first:a-01", type: "first", amount: -999, ts: now, date: "2026-12-30", exerciseId: "a-01", section: "a", firstTry: true }];
    bad.coins = -999;
    rawSet(F.Storage.KEY, JSON.stringify(bad));
    var loaded = F.Storage.load();
    eq(loaded.owned.sheep_romashka, 2, "load берёт backup при семантически битом main");
    eq(loaded.coins, 0, "баланс из backup");
    eq(loaded.ledger.length, 0, "журнал из backup");
    var s3 = fresh();
    s3.owned.sheep_romashka = 5;
    assert(F.Storage.save(s3) === true, "save нового состояния");
    var backupAfter = JSON.parse(rawGet(F.Storage.BACKUP_KEY));
    eq(backupAfter.owned.sheep_romashka, 2, "backup не заменён битым main");
    eq(backupAfter.coins, 0, "битый баланс не попал в backup");
    eq(backupAfter.ledger.length, 0, "битый журнал не попал в backup");
    var loaded2 = F.Storage.load();
    eq(loaded2.owned.sheep_romashka, 5, "новое сохранение загружается");
    F.Storage.reset();
  });

  /* ---------- Economy ---------- */

  reg("Economy первое завершение 20/10, разлёт на кусочки и идемпотентность", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    var r1 = F.Economy.rewardExercise(s, { exerciseId: "a-01", section: "a", firstTry: true, isRepeat: false, now: now });
    eq(r1.amount, 20, "первая попытка — 20 монет");
    eq(r1.event, null, "событие ещё не в журнале — монетки ждут сбора");
    assert(r1.pendingCoin && r1.pendingCoin.id === "pc:a-01:first:1", "первый кусочек pending создан");
    assert(Array.isArray(r1.pendingCoins) && r1.pendingCoins.length >= 2, "награда разбита на 2+ кусочка");
    eq(r1.pieces.reduce(function (a, b) { return a + b; }, 0), 20, "сумма номиналов = 20");
    r1.pieces.forEach(function (n) { assert([1, 2, 5, 10].indexOf(n) !== -1, "номинал из {1,2,5,10}: " + n); });
    eq(s.pendingCoins.length, r1.pieces.length, "pending записан по кусочкам");
    eq(F.Economy.pendingTotal(s), 20, "pendingTotal 20");
    eq(F.Economy.balance(s), 0, "pending не входит в баланс");
    eq(s.coins, 0);
    eq(s.ledger.length, 0, "ledger пуст до сбора");
    var dup = F.Economy.rewardExercise(s, { exerciseId: "a-01", section: "a", firstTry: true, isRepeat: false, now: now + 1000 });
    eq(dup.amount, 0, "повторное событие с тем же id не платит");
    eq(s.pendingCoins.length, r1.pieces.length, "вторая pending-награда не создана");
    var c1 = F.Economy.collectPending(s, r1.pendingCoin.id, now + 1500);
    eq(c1.ok, true, "сбор первого кусочка прошёл");
    eq(c1.amount, r1.pieces[0], "собрано ровно первый номинал");
    eq(s.pendingCoins.length, r1.pieces.length - 1, "остальные кусочки остались плавать");
    var ca = F.Economy.collectAllPending(s, now + 1600);
    eq(ca.amount, 20 - r1.pieces[0], "дособрали остаток");
    eq(F.Economy.balance(s), 20, "итого в копилке ровно 20");
    eq(s.coins, 20);
    eq(s.pendingCoins.length, 0, "pending пуст после сбора");
    var firstEvs = s.ledger.filter(function (e) { return e.type === "first" && e.exerciseId === "a-01"; });
    eq(firstEvs.length, r1.pieces.length, "по событию на каждый кусочек");
    for (var fi = 0; fi < firstEvs.length; fi++) {
      assert(/^first:a-01#\d+$/.test(firstEvs[fi].id), "id события-кусочка first:a-01#k: " + firstEvs[fi].id);
      assert(firstEvs[fi].amount >= 1 && firstEvs[fi].amount <= 20, "сумма события положительная");
    }
    var evSum = 0;
    for (var si = 0; si < firstEvs.length; si++) evSum += firstEvs[si].amount;
    eq(evSum, 20, "сумма событий группы = 20");
    var c1dup = F.Economy.collectPending(s, r1.pendingCoin.id, now + 1700);
    eq(c1dup.amount, 0, "повторный клик не платит");
    eq(s.ledger.length, r1.pieces.length, "дубль не записан в журнал");
    eq(F.Economy.balance(s), 20, "баланс не вырос повторно");
    var r2 = F.Economy.rewardExercise(s, { exerciseId: "a-02", section: "a", firstTry: false, isRepeat: false, now: now });
    eq(r2.amount, 10, "первое завершение не с первой попытки — 10 монет");
    eq(F.Economy.balance(s), 20, "pending не начислен до сбора");
    var c2 = F.Economy.collectAllPending(s, now);
    eq(c2.amount, 10);
    eq(F.Economy.balance(s), 30);
    var sum = 0;
    for (var i = 0; i < s.ledger.length; i++) sum += s.ledger[i].amount;
    eq(sum, F.Economy.balance(s), "баланс равен сумме журнала");
    assert(F.Economy.verify(s).ok, "verify проходит: " + F.Economy.verify(s).errors.join("; "));
  });

  reg("Economy повтор 10/0 и лимит 100 в день", function () {
    var s = fresh();
    var now = day(2026, 12, 30, 10);
    var total = 0;
    for (var i = 0; i < 12; i++) {
      var r = F.Economy.rewardExercise(s, { exerciseId: "a-01", section: "a", firstTry: true, isRepeat: true, now: now + i * 1000 });
      total += r.amount;
      if (i < 10) {
        eq(r.amount, 10, "повтор с первой попытки даёт 10 (№" + (i + 1) + ")");
        assert(r.pendingCoin && r.pendingCoin.id === "pc:a-01:walk:" + (now + i * 1000) + ":1", "pending повтора создан");
        assert(r.pieces.length >= 2 && r.pieces.reduce(function (a, b) { return a + b; }, 0) === 10, "повтор разбит на кусочки с суммой 10");
        var cr = F.Economy.collectAllPending(s, now + i * 1000);
        eq(cr.amount, 10, "сбор повтора даёт 10");
      } else {
        eq(r.amount, 0, "после лимита 100 — 0 (№" + (i + 1) + ")");
        eq(r.pendingCoin, null, "нулевой повтор не создаёт монетку");
      }
    }
    eq(total, 100);
    eq(F.Economy.balance(s), 100);
    eq(s.daily.walkEarned, 100);
    eq(s.daily.walkDate, "2026-12-30");
    assert(s.ledger.length >= 10, "нулевые повторы не пишутся в журнал");
    assert(/^walk:a-01:\d+#\d+$/.test(s.ledger[0].id), "id события повтора walk:a-01:<ts>#k: " + s.ledger[0].id);
    var zero = F.Economy.rewardExercise(s, { exerciseId: "a-02", section: "a", firstTry: false, isRepeat: true, now: now + 20000 });
    eq(zero.amount, 0, "повтор не с первой попытки — 0");
    eq(zero.pendingCoin, null, "повтор с ошибкой не создаёт монетку");
    var nextDayRes = F.Economy.rewardExercise(s, { exerciseId: "a-01", section: "a", firstTry: true, isRepeat: true, now: day(2026, 12, 31, 10) });
    eq(nextDayRes.amount, 10, "на следующий день лимит обновляется");
    eq(F.Economy.collectAllPending(s, day(2026, 12, 31, 10)).amount, 10);
    eq(F.Economy.balance(s), 110);
    assert(F.Economy.verify(s).ok, "verify после повторов: " + F.Economy.verify(s).errors.join("; "));
  });

  reg("Economy лимит раздела 500 и курса 4500 на 225 упражнениях (включая микс f)", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    var sections = ["n1", "n2", "n3", "b", "a", "c", "d", "e", "f"];
    var total = 0;
    for (var si = 0; si < sections.length; si++) {
      var sec = sections[si];
      var secSum = 0;
      for (var n = 1; n <= 25; n++) {
        var id = sec + "-" + (n < 10 ? "0" + n : String(n));
        var r = F.Economy.rewardExercise(s, { exerciseId: id, section: sec, firstTry: true, isRepeat: false, now: now });
        total += r.amount;
        secSum += r.amount;
        if (r.pendingCoins.length) F.Economy.collectAllPending(s, now);
      }
      eq(secSum, 500, "раздел " + sec + " даёт ровно 500");
      assert(F.Economy.verify(s).ok, "verify после раздела " + sec + ": " + F.Economy.verify(s).errors.join("; "));
    }
    eq(total, 4500, "225 упражнений дают 4500");
    eq(F.Economy.balance(s), 4500);
    var extra = F.Economy.rewardExercise(s, { exerciseId: "a-26", section: "a", firstTry: true, isRepeat: false, now: now });
    eq(extra.amount, 0, "раздел сверх 500 не платит");
    var extraCourse = F.Economy.rewardExercise(s, { exerciseId: "g-01", section: "g", firstTry: true, isRepeat: false, now: now });
    eq(extraCourse.amount, 0, "курс сверх 4500 не платит");
    eq(F.Economy.balance(s), 4500);
    var v = F.Economy.verify(s);
    assert(v.ok, "verify после 225 упражнений: " + v.errors.join("; "));
  });

  reg("Economy ежедневный подарок 50 идемпотентен", function () {
    var s = fresh();
    var d1 = day(2026, 12, 30, 9);
    var g1 = F.Economy.applyDailyGift(s, d1);
    eq(g1.amount, 50);
    eq(g1.event.id, "gift:2026-12-30");
    eq(F.Economy.balance(s), 50);
    eq(s.daily.giftDate, "2026-12-30");
    eq(s.daily.giftAmount, 50);
    var g2 = F.Economy.applyDailyGift(s, day(2026, 12, 30, 20));
    eq(g2.amount, 0, "второй раз за день — 0");
    eq(s.ledger.length, 1, "подарок не дублируется в журнале");
    var g3 = F.Economy.applyDailyGift(s, day(2026, 12, 31, 8));
    eq(g3.amount, 50, "новый день — 50");
    eq(F.Economy.balance(s), 100);
    var back = F.Economy.applyDailyGift(s, day(2026, 12, 30, 12));
    eq(back.amount, 0, "перевод часов назад не выдаёт подарок повторно");
    eq(F.Economy.balance(s), 100);
    assert(F.Economy.verify(s).ok, "verify после подарков: " + F.Economy.verify(s).errors.join("; "));
  });

  reg("Economy покупка, нехватка, лимит и повтор eventId", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    for (var i = 1; i <= 5; i++) {
      var rr = F.Economy.rewardExercise(s, { exerciseId: "a-0" + i, section: "a", firstTry: true, isRepeat: false, now: now });
      F.Economy.collectAllPending(s, now);
    }
    eq(F.Economy.balance(s), 100);
    var feeder = { id: "feeder", price: 60, limit: 1, kind: "item" };
    var c1 = F.Economy.canBuy(s, feeder);
    assert(c1.ok, "canBuy при достатке");
    var b1 = F.Economy.buy(s, feeder, now);
    assert(b1.ok, "покупка прошла");
    eq(b1.event.amount, -60);
    assert(b1.event.id.indexOf("buy:feeder:") === 0, "id покупки по формату");
    eq(b1.balance, 40);
    eq(s.owned.feeder, 1);
    eq(F.Economy.ownedCount(s, "feeder"), 1);
    eq(F.Economy.ownedCount(s, "sheep_romashka"), 1, "Ромашка уже есть");
    var ledgerLen = s.ledger.length;
    var c2 = F.Economy.canBuy(s, feeder);
    assert(!c2.ok && c2.reason === "limit", "лимит соблюдается");
    var b2 = F.Economy.buy(s, feeder, now);
    assert(!b2.ok && b2.reason === "limit", "вторая покупка по лимиту отклонена");
    eq(s.owned.feeder, 1, "собственность не изменилась");
    eq(s.ledger.length, ledgerLen, "журнал не изменился");

    var expensive = { id: "stable", price: 100, limit: 1, kind: "building" };
    var c3 = F.Economy.canBuy(s, expensive);
    assert(!c3.ok && c3.reason === "coins", "нехватка монет");
    eq(c3.missing, 60, "missing = price - balance");
    var b3 = F.Economy.buy(s, expensive, now);
    assert(!b3.ok && b3.reason === "coins" && b3.missing === 60, "buy возвращает missing");
    eq(s.owned.stable, undefined, "товар не добавлен при нехватке");
    eq(s.ledger.length, ledgerLen, "журнал не изменился при нехватке");
    eq(F.Economy.balance(s), 40, "баланс не изменился");

    var drinker = { id: "drinker", price: 40, limit: 1, kind: "item" };
    var b4 = F.Economy.buy(s, drinker, now, "my-custom-tx");
    assert(b4.ok, "покупка с явным eventId");
    assert(b4.event.id.indexOf("buy:drinker:") === 0, "id покупки всегда формата buy:<item>:<ts>:<nonce>");
    eq(b4.event.txId, "my-custom-tx", "переданный eventId хранится в txId");
    eq(b4.balance, 0);
    eq(s.owned.drinker, 1);
    var ledgerAfterB4 = s.ledger.length;
    var b5 = F.Economy.buy(s, drinker, now, "my-custom-tx");
    assert(b5.ok && b5.duplicate === true, "повтор с тем же eventId не дублирует");
    eq(s.owned.drinker, 1, "количество не увеличено повторно");
    eq(F.Economy.balance(s), 0, "списание не повторено");
    eq(s.ledger.length, ledgerAfterB4, "журнал не изменён повтором");
    eq(F.Economy.buy(s, { id: 123 }, now).reason, "unknown", "неизвестный товар");
    assert(F.Economy.verify(s).ok, "verify после покупок: " + F.Economy.verify(s).errors.join("; "));
  });

  reg("Economy.buy txId: verify, roundtrip, дубль по покупкам, чужие id не дубль", function () {
    F.Storage.reset();
    var s = fresh();
    var now = day(2026, 12, 30);
    for (var i = 1; i <= 4; i++) {
      var rr = F.Economy.rewardExercise(s, { exerciseId: "a-0" + i, section: "a", firstTry: true, isRepeat: false, now: now });
      F.Economy.collectAllPending(s, now);
    }
    F.Economy.applyDailyGift(s, now);
    eq(F.Economy.balance(s), 130, "80 за упражнения + 50 подарок");

    var bell = { id: "bell", price: 40, limit: 1, kind: "decor" };
    var r1 = F.Economy.buy(s, bell, now, "my-custom-tx");
    assert(r1.ok, "покупка с txId");
    assert(r1.event.id.indexOf("buy:bell:") === 0, "id события покупки с префиксом buy:");
    eq(r1.event.txId, "my-custom-tx");
    eq(r1.balance, 90);
    eq(s.owned.bell, 1);
    var lenAfter = s.ledger.length;
    var dup = F.Economy.buy(s, bell, now, "my-custom-tx");
    assert(dup.ok && dup.duplicate === true, "повтор того же txId не списывает второй раз");
    eq(dup.balance, 90, "баланс не изменился");
    eq(s.owned.bell, 1, "товар не добавлен повторно");
    eq(s.ledger.length, lenAfter, "журнал не вырос");

    var r2 = F.Economy.buy(s, { id: "feeder", price: 40, limit: 1, kind: "upgrade" }, now, "gift:2026-12-30");
    assert(r2.ok && !r2.duplicate, "txId с префиксом gift: не считается дублем покупки");
    assert(r2.event.id.indexOf("buy:feeder:") === 0, "id покупки кормушки формата buy:");
    eq(r2.event.txId, "gift:2026-12-30");
    eq(r2.balance, 50);
    var r3 = F.Economy.buy(s, { id: "drinker", price: 40, limit: 1, kind: "upgrade" }, now, "first:a-01");
    assert(r3.ok && !r3.duplicate, "txId с префиксом first: не считается дублем покупки");
    assert(r3.event.id.indexOf("buy:drinker:") === 0, "id покупки поилки формата buy:");
    eq(r3.event.txId, "first:a-01");
    eq(r3.balance, 10);

    var v = F.Economy.verify(s);
    assert(v.ok, "verify ок с txId: " + v.errors.join("; "));
    var text = F.Storage.exportJSON(s);
    var imported = F.Storage.importJSON(text);
    assert(F.Economy.verify(imported).ok, "verify после импорта с txId: " + F.Economy.verify(imported).errors.join("; "));
    eq(imported.coins, 10, "баланс импортирован");
    var buyEvents = imported.ledger.filter(function (e) { return e.type === "buy"; });
    eq(buyEvents.length, 3, "три покупки в журнале");
    var txs = [];
    for (var b = 0; b < buyEvents.length; b++) {
      assert(buyEvents[b].id.indexOf("buy:") === 0, "id покупки в импорте начинается с buy:");
      txs.push(buyEvents[b].txId);
    }
    deepEq(txs, ["my-custom-tx", "gift:2026-12-30", "first:a-01"], "txId сохранены при импорте");
    var dupImported = F.Economy.buy(imported, bell, now, "my-custom-tx");
    assert(dupImported.ok && dupImported.duplicate === true, "дубль txId после импорта");
    eq(imported.coins, 10, "повторный вызов после импорта не списал монеты");
    assert(F.Economy.verify(imported).ok, "verify после повтора txId");

    var tampered = F.Util.deepClone(s);
    var firstBuy = null;
    for (var k = 0; k < tampered.ledger.length; k++) {
      if (tampered.ledger[k].type === "buy") { firstBuy = tampered.ledger[k]; break; }
    }
    tampered.ledger.push({ id: "buy:bell:999:z", type: "buy", amount: -1, ts: now, date: "2026-12-30", itemId: "bell", txId: firstBuy.txId });
    tampered.coins = F.Economy.balance(tampered);
    assert(!F.Economy.verify(tampered).ok, "verify ловит повтор txId");
    F.Storage.reset();
  });

  reg("Economy покупка атомарна, баланс никогда не отрицателен", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    var sheep = { id: "sheep_romashka", price: 70, limit: 6, kind: "animal" };
    var fail = F.Economy.buy(s, sheep, now);
    assert(!fail.ok && fail.reason === "coins" && fail.missing === 70, "на старте 0 монет, нужно 70");
    eq(s.owned.sheep_romashka, 1, "Ромашка на месте");
    eq(s.ledger.length, 0, "журнал пуст");
    eq(s.coins, 0, "баланс 0");
    F.Economy.applyDailyGift(s, now);
    var ar = F.Economy.rewardExercise(s, { exerciseId: "a-01", section: "a", firstTry: true, isRepeat: false, now: now });
    F.Economy.collectAllPending(s, now);
    eq(F.Economy.balance(s), 70);
    var okBuy = F.Economy.buy(s, sheep, now);
    assert(okBuy.ok, "покупка Ромашки №2");
    eq(s.owned.sheep_romashka, 2);
    eq(F.Economy.balance(s), 0);
    for (var i = 0; i < 4; i++) {
      var when = day(2026, 12, 31 + i);
      F.Economy.applyDailyGift(s, when);
      var br = F.Economy.rewardExercise(s, { exerciseId: "a-0" + (i + 2), section: "a", firstTry: true, isRepeat: false, now: when });
      F.Economy.collectAllPending(s, when);
      eq(F.Economy.balance(s), 70, "накоплено 50 + 20 к покупке");
      var one = F.Economy.buy(s, sheep, when);
      assert(one.ok, "покупка №" + (i + 3));
      assert(F.Economy.balance(s) >= 0, "баланс отрицателен после покупки");
    }
    eq(s.owned.sheep_romashka, 6, "достигнут лимит 6");
    var over = F.Economy.buy(s, sheep, day(2027, 1, 10));
    assert(!over.ok && over.reason === "limit", "сверх лимита нельзя");
    eq(s.owned.sheep_romashka, 6);
    assert(F.Economy.verify(s).ok, "verify финальный: " + F.Economy.verify(s).errors.join("; "));
  });

  reg("Economy verify находит нарушения журнала и лимитов", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    var vr1 = F.Economy.rewardExercise(s, { exerciseId: "a-01", section: "a", firstTry: true, isRepeat: false, now: now });
    F.Economy.collectAllPending(s, now);
    F.Economy.applyDailyGift(s, now);
    var vr2 = F.Economy.rewardExercise(s, { exerciseId: "a-02", section: "a", firstTry: true, isRepeat: true, now: now });
    F.Economy.collectAllPending(s, now);
    var ok = F.Economy.verify(s);
    assert(ok.ok && ok.errors.length === 0, "корректное состояние без ошибок: " + ok.errors.join("; "));

    var t1 = F.Util.deepClone(s);
    t1.coins += 1;
    assert(!F.Economy.verify(t1).ok, "расхождение баланса ловится");

    var t2 = F.Util.deepClone(s);
    t2.ledger.push(F.Util.deepClone(t2.ledger[0]));
    assert(!F.Economy.verify(t2).ok, "дубль id ловится");

    var t3 = F.Util.deepClone(s);
    for (var i = 0; i < 10; i++) {
      t3.ledger.push({ id: "walk:a-01:" + (100 + i), type: "walk", amount: 10, ts: now + i, date: "2026-12-30", exerciseId: "a-01", firstTry: true });
    }
    t3.coins = F.Economy.balance(t3);
    assert(!F.Economy.verify(t3).ok, "лимит 100 повторов ловится");

    var t4 = F.Util.deepClone(s);
    t4.ledger.push({ id: "first:a-03", type: "first", amount: 20, ts: now, date: "2026-12-30", exerciseId: "a-03", section: "a", firstTry: true });
    t4.ledger.push({ id: "buy:stable:1", type: "buy", amount: -999, ts: now, date: "2026-12-30", itemId: "stable" });
    t4.coins = F.Economy.balance(t4);
    var v4 = F.Economy.verify(t4);
    assert(!v4.ok, "отрицательный баланс ловится");
    assert(v4.errors.join(" ").indexOf("отрицательным") !== -1, "есть сообщение об отрицательном балансе");

    var t5 = F.Util.deepClone(s);
    t5.ledger[0].amount = 999;
    t5.coins = F.Economy.balance(t5);
    assert(!F.Economy.verify(t5).ok, "завышенная награда ловится");

    var t6 = F.Util.deepClone(s);
    t6.daily.walkEarned = 50;
    assert(!F.Economy.verify(t6).ok, "рассинхрон дневного лимита ловится");

    var t7 = F.Util.deepClone(s);
    t7.owned.feeder = -2;
    assert(!F.Economy.verify(t7).ok, "отрицательная собственность ловится");
  });

  /* ---------- Progress ---------- */

  reg("Progress: цепочка разделов n1→n2→n3→b→a→c→d→e, f всегда открыт", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    assert(F.Progress.isSectionUnlocked(s, "n1"), "n1 открыт сразу");
    assert(F.Progress.isSectionUnlocked(s, "f"), "f (случайные) открыт всегда");
    assert(!F.Progress.isSectionUnlocked(s, "n2"), "n2 закрыт на старте");
    assert(!F.Progress.isSectionUnlocked(s, "n3"), "n3 закрыт");
    assert(!F.Progress.isSectionUnlocked(s, "b"), "b закрыт");
    assert(!F.Progress.isSectionUnlocked(s, "a"), "a закрыт");
    assert(!F.Progress.isSectionUnlocked(s, "c"), "c закрыт");
    var chain = ["n1", "n2", "n3", "b", "a", "c", "d", "e"];
    var prizes = { n1: "prize_veterok", n2: "prize_samovar", n3: "prize_skvorechnik", b: "prize_svetlyachok", a: "prize_podkova", c: "prize_garmon", d: "prize_yablonya", e: "prize_shar" };
    var zones = { n1: ["coop", "field"], n2: ["pond"], n3: ["ambarn", "cowshed"], b: ["tractor"], a: ["stable", "doghouse"], c: ["garden"], d: ["apiary"], e: [] };
    var doneBefore = 0;
    for (var ci = 0; ci < chain.length; ci++) {
      var sec = chain[ci];
      var pfx = sec + "-";
      for (var n = 1; n <= 24; n++) {
        var r = F.Progress.completeExercise(s, pfx + (n < 10 ? "0" + n : String(n)), true, now);
        eq(r.amount, 20, "награда за " + pfx + n + " (0 ошибок → +20)");
        doneBefore++;
        eq(r.prize, null, "приз раньше 25-й не выдаётся: " + sec);
        deepEq(r.unlockedZones, [], "зоны раньше 25-й: " + sec);
      }
      if (ci + 1 < chain.length) assert(!F.Progress.isSectionUnlocked(s, chain[ci + 1]), chain[ci + 1] + " ещё закрыт до 25/25 " + sec);
      var last = F.Progress.completeExercise(s, pfx + "25", true, now);
      eq(last.amount, 20, "награда за " + pfx + "25 (0 ошибок → +20)");
      doneBefore++;
      eq(last.sectionCompleted, true, sec + " завершён");
      assert(last.prize && last.prize.id === prizes[sec], sec + ": приз " + prizes[sec] + ", получено " + (last.prize && last.prize.id));
      deepEq(last.unlockedZones, zones[sec], sec + ": зоны");
      if (ci + 1 < chain.length) assert(F.Progress.isSectionUnlocked(s, chain[ci + 1]), chain[ci + 1] + " открылся после 25/25 " + sec);
      assert(F.Progress.isSectionUnlocked(s, "f"), "f всегда открыт");
    }
    for (var fn = 1; fn <= 25; fn++) F.Progress.completeExercise(s, "f-" + (fn < 10 ? "0" + fn : String(fn)), true, now);
    eq(s.prizes[s.prizes.length - 1], "prize_pryanik", "приз f — Пряничный домик");
    eq(F.Progress.progressPercent(s, "n1"), 100);
    eq(F.Progress.progressPercent(s, "e"), 100);
    assert(F.Economy.verify(s).ok, "verify после 225 упражнений: " + F.Economy.verify(s).errors.join("; "));
  });

  reg("Progress: f открыт с самого начала и не открывает/не блокирует других", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    assert(F.Progress.isSectionUnlocked(s, "f"), "f открыт на старте");
    var r = F.Progress.completeExercise(s, "f-01", true, now);
    eq(r.ok, true, "f-01 решается сразу");
    eq(r.amount, 20, "награда за f-01");
    assert(!F.Progress.isSectionUnlocked(s, "n2"), "f не открывает n2");
    assert(F.Progress.isSectionUnlocked(s, "n1"), "n1 открыт");
  });

  reg("Progress completeExercise: 2/1, повтор 1/0, отметки", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    var r1 = F.Progress.completeExercise(s, "n1-01", true, now);
    eq(r1.amount, 20);
    eq(r1.firstCompletion, true);
    eq(r1.sectionCompleted, false);
    assert(r1.pendingCoin && r1.pendingCoin.id === "pc:n1-01:first:1", "награда ждёт в pending кусочками");
    assert(Array.isArray(r1.pendingCoins) && r1.pendingCoins.length >= 2, "pendingCoins — разлёт на кусочки");
    assert(F.Progress.isCompleted(s, "n1-01"), "a-01 завершено");
    eq(s.completed["n1-01"].firstTry, true);
    eq(s.completed["n1-01"].attempts, 1);
    eq(s.completed["n1-01"].completedAt, now);
    eq(F.Progress.countCompleted(s, "n1"), 1);
    eq(F.Economy.balance(s), 0, "без сбора баланс не меняется");
    F.Economy.collectAllPending(s, now);
    eq(F.Economy.balance(s), 20, "собраны все кусочки — 20");
    var r2 = F.Progress.completeExercise(s, "n1-01", true, now + 1000);
    eq(r2.amount, 10, "повтор с первой попытки — 10");
    eq(r2.firstCompletion, false);
    eq(s.completed["n1-01"].attempts, 2);
    F.Economy.collectAllPending(s, now + 1000);
    eq(F.Economy.balance(s), 30);
    var r3 = F.Progress.completeExercise(s, "n1-01", false, now + 2000);
    eq(r3.amount, 0, "повтор не с первой попытки — 0");
    eq(r3.pendingCoin, null, "нулевой повтор без монетки");
    eq(s.completed["n1-01"].attempts, 3);
    var r4 = F.Progress.completeExercise(s, "n1-02", false, now + 3000);
    eq(r4.amount, 10, "первое завершение не с первой попытки — 10");
    eq(r4.firstCompletion, true);
    F.Economy.collectAllPending(s, now + 3000);
    eq(F.Economy.balance(s), 40);
    assert(!F.Progress.isCompleted(s, "n1-03"));
    eq(F.Progress.isCompleted(null, "n1-01"), false);
    assert(F.Economy.verify(s).ok, "verify: " + F.Economy.verify(s).errors.join("; "));
  });

  reg("Progress: приз и зоны один раз, в том числе для n1 и n2", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    for (var n = 1; n <= 25; n++) {
      F.Progress.completeExercise(s, "n1-" + (n < 10 ? "0" + n : String(n)), true, now);
    }
    eq(s.prizes.length, 1);
    var prizeB = null;
    for (var m = 1; m <= 24; m++) {
      var rb = F.Progress.completeExercise(s, "n2-" + (m < 10 ? "0" + m : String(m)), true, now);
      eq(rb.prize, null, "приз n2 раньше 25-й не выдаётся");
      deepEq(rb.unlockedZones, []);
    }
    var lastB = F.Progress.completeExercise(s, "n2-25", true, now);
    eq(lastB.sectionCompleted, true);
    assert(lastB.prize && lastB.prize.id === "prize_samovar", "приз раздела n2 — Самовар");
    deepEq(lastB.unlockedZones, ["pond"], "открылся прудик");
    prizeB = lastB.prize;
    eq(s.prizes.length, 2);
    eq(s.prizes.indexOf(prizeB.id) !== -1, true);
    assert(s.unlockedZones.indexOf("pond") !== -1, "пруд в состоянии");
    var again = F.Progress.completeExercise(s, "n2-25", true, now + 5000);
    eq(again.prize, null, "повтор 25-й не выдаёт приз повторно");
    deepEq(again.unlockedZones, [], "зоны не открываются повторно");
    eq(again.sectionCompleted, false, "раздел не считается завершённым заново");
    eq(s.prizes.length, 2, "призов по-прежнему 2");
    eq(s.unlockedZones.filter(function (z) { return z === "pond"; }).length, 1, "зона без дублей");
    collectAll(s, now);
    eq(F.Economy.balance(s), 1000 + 10, "500 за n1 + 500 за n2 + 10 за повтор");
  });

  reg("Progress progressPercent, getPrize, getSectionMeta", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    eq(F.Progress.progressPercent(s, "n1"), 0);
    eq(F.Progress.progressPercent(s, "n2"), 0);
    F.Progress.completeExercise(s, "n1-01", true, now);
    eq(F.Progress.progressPercent(s, "n1"), 4);
    for (var n = 2; n <= 25; n++) {
      F.Progress.completeExercise(s, "n1-" + (n < 10 ? "0" + n : String(n)), true, now);
    }
    eq(F.Progress.progressPercent(s, "n1"), 100);
    eq(F.Progress.progressPercent(s, "n2"), 0);
    eq(F.Progress.progressPercent(s, "нет-раздела"), 0);
    var meta = F.Progress.getSectionMeta("n1");
    assert(meta && meta.letter === "а", "мета раздела n1");
    assert(meta.levelsCount === 25, "25 уровней");
    var prize = F.Progress.getPrize("n1");
    assert(prize && String(prize.name).indexOf("Ветерок") !== -1, "getPrize(n1)");
    eq(F.Progress.getPrize("b").zone, "pond");
    eq(F.Progress.getPrize("нет"), null);
    eq(F.Progress.getSectionMeta("нет"), null);
    eq(F.Progress.SECTIONS.length, 9, "SECTIONS из F.Content");
    assert(F.Progress.SECTIONS === F.Content.sections, "SECTIONS ссылается на F.Content.sections");
  });

  reg("Progress серия: 3–6 разных незавершённых id", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    var ser = F.Progress.startSeries(s, "n1", 4, now);
    eq(ser.sectionId, "n1");
    eq(ser.ids.length, 4, "серия из 4");
    eq(ser.index, 0);
    eq(ser.attempts, 0);
    eq(ser.currentParams, null);
    assert(typeof ser.seed === "number" || typeof ser.seed === "string", "seed задан");
    deepEq(ser.rewarded, []);
    var seen = {};
    for (var i = 0; i < ser.ids.length; i++) {
      var id = ser.ids[i];
      assert(/^n1-\d\d$/.test(id), "id из раздела n1: " + id);
      assert(!seen[id], "id без дублей: " + id);
      seen[id] = 1;
      assert(!F.Progress.isCompleted(s, id), "id незавершённый: " + id);
    }
    eq(F.Progress.startSeries(s, "n1", 10, now).ids.length, 6, "размер ограничен 6");
    eq(F.Progress.startSeries(s, "n1", 1, now).ids.length, 3, "размер не меньше 3");
    eq(F.Progress.startSeries(s, "n1", 5, now).ids.length, 5);
    for (var n = 1; n <= 23; n++) {
      var cid = "n1-" + (n < 10 ? "0" + n : String(n));
      if (!F.Progress.isCompleted(s, cid)) F.Progress.completeExercise(s, cid, true, now);
    }
    eq(F.Progress.countCompleted(s, "n1"), 23);
    var two = F.Progress.startSeries(s, "n1", 5, now);
    eq(two.ids.length, 2, "если осталось меньше — сколько есть");
    for (var j = 0; j < two.ids.length; j++) assert(!F.Progress.isCompleted(s, two.ids[j]), "только незавершённые");
    for (var m = 1; m <= 25; m++) {
      var fid = "n1-" + (m < 10 ? "0" + m : String(m));
      if (!F.Progress.isCompleted(s, fid)) F.Progress.completeExercise(s, fid, true, now);
    }
    var empty = F.Progress.startSeries(s, "n1", 4, now);
    eq(empty.ids.length, 0, "завершённых не берём");
  });

  reg("Progress серия: восстановление без повторной выплаты", function () {
    F.Storage.reset();
    var s = fresh();
    var now = day(2026, 12, 30);
    var ser = F.Progress.startSeries(s, "n1", 3, now);
    eq(ser.ids.length, 3);
    var firstId = ser.ids[0];
    var secondId = ser.ids[1];
    var r1 = F.Progress.completeExercise(s, firstId, true, now);
    eq(r1.amount, 20, "первая позиция серии оплачена");
    eq(s.series.index, 1, "индекс сдвинулся");
    deepEq(s.series.rewarded, [firstId]);
    eq(F.Economy.collectAllPending(s, now).amount, 20, "кусочки серии собраны");
    eq(F.Economy.balance(s), 20);

    F.Storage.save(s);
    var loaded = F.Storage.load();
    var before = F.Economy.balance(loaded);
    var restored = F.Progress.restoreSeries(loaded);
    assert(restored, "черновик восстановлен");
    eq(restored.sectionId, "n1");
    deepEq(restored.ids, ser.ids, "состав серии сохранён");
    eq(restored.index, 1, "позиция сохранена");
    deepEq(restored.rewarded, [firstId]);
    eq(restored.seed, ser.seed);
    eq(loaded.series, restored);
    eq(F.Economy.balance(loaded), before, "восстановление не начисляет монеты");

    var again = F.Progress.completeExercise(loaded, firstId, true, now + 1000);
    eq(again.amount, 0, "уже начисленная позиция серии не платит повторно");
    eq(F.Economy.balance(loaded), before, "баланс не изменился");

    var r2 = F.Progress.completeExercise(loaded, secondId, true, now + 2000);
    eq(r2.amount, 20, "следующая новая позиция оплачена");
    eq(loaded.series.index, 2);
    deepEq(loaded.series.rewarded, [firstId, secondId]);

    var fromClone = F.Util.deepClone(loaded);
    fromClone.series = null;
    eq(F.Progress.restoreSeries(fromClone), null, "без черновика restoreSeries даёт null");
    eq(F.Progress.finishSeries(fromClone), null, "finishSeries без черновика даёт null");

    var summary = F.Progress.finishSeries(loaded);
    assert(summary, "итог серии");
    eq(summary.sectionId, "n1");
    eq(summary.total, 3);
    eq(summary.completedCount, 2);
    deepEq(summary.completed, [firstId, secondId]);
    eq(loaded.series, null, "после finishSeries черновик очищен");
    eq(F.Progress.restoreSeries(loaded), null, "после завершения серии черновика нет");
    assert(F.Economy.verify(loaded).ok, "verify после серии: " + F.Economy.verify(loaded).errors.join("; "));
    F.Storage.reset();
  });

  reg("Progress отклоняет закрытый раздел и неизвестные упражнения", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    var locked = F.Progress.completeExercise(s, "b-01", true, now);
    assert(locked && locked.ok === false && locked.reason === "locked", "b-01 на пустом состоянии — locked");
    eq(locked.amount, 0, "без награды за закрытый раздел");
    eq(s.coins, 0, "монеты не начислены");
    assert(!F.Progress.isCompleted(s, "b-01"), "b-01 не отмечен");
    eq(s.ledger.length, 0, "журнал не изменён");
    eq(F.Progress.countCompleted(s, "b"), 0);
    var cases = ["a-26", "a-00", "g-01", "плохой-id", "a-1x"];
    for (var i = 0; i < cases.length; i++) {
      var r = F.Progress.completeExercise(s, cases[i], true, now);
      assert(r && r.ok === false && r.reason === "unknown", cases[i] + " должен быть unknown");
      eq(r.amount, 0, "без награды: " + cases[i]);
    }
    assert(!F.Progress.isCompleted(s, "a-26") && !F.Progress.isCompleted(s, "g-01"), "неизвестные не отмечены");
    eq(s.ledger.length, 0, "журнал пуст после отклонённых");
    eq(s.coins, 0);
    var rBad = F.Progress.completeExercise(s, "", true, now);
    assert(rBad.ok === false && rBad.reason === "unknown", "пустой id отклонён");
    assert(F.Economy.verify(s).ok, "verify после отклонённых: " + F.Economy.verify(s).errors.join("; "));
  });

  reg("Progress: выдуманный n1-26 не закрывает раздел и не открывает n2", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    for (var n = 1; n <= 24; n++) {
      var id = "n1-" + (n < 10 ? "0" + n : String(n));
      var r = F.Progress.completeExercise(s, id, true, now);
      assert(r.ok === true, "n1-" + n + " завершено");
    }
    for (var fake = 26; fake <= 50; fake++) {
      var fr = F.Progress.completeExercise(s, "n1-" + fake, true, now);
      assert(fr.ok === false && fr.reason === "unknown", "n1-" + fake + " отклонено");
    }
    eq(F.Progress.countCompleted(s, "n1"), 24, "подделки не увеличивают счётчик");
    assert(!F.Progress.isSectionUnlocked(s, "n2"), "n2 всё ещё закрыт");
    eq(s.prizes.length, 0, "приз не выдан");
    collectAll(s, now);
    eq(F.Economy.balance(s), 480, "24 × 20 = 480");
    var exIds = {};
    s.ledger.forEach(function (ev) {
      assert(ev.exerciseId === "n1-" + ("0" + parseInt(ev.exerciseId.split("-")[1], 10)).slice(-2) && parseInt(ev.exerciseId.split("-")[1], 10) <= 25, "в журнале только честные n1-01..n1-25: " + ev.exerciseId);
      exIds[ev.exerciseId] = true;
    });
    eq(Object.keys(exIds).length, 24, "в журнале ровно 24 разных упражнения n1");
    var last = F.Progress.completeExercise(s, "n1-25", true, now);
    assert(last.ok === true && last.sectionCompleted === true, "n1-25 закрывает раздел");
    assert(F.Progress.isSectionUnlocked(s, "n2"), "n2 открылся после 25 честных");
    eq(s.prizes.length, 1);
    assert(F.Economy.verify(s).ok, "verify после честного закрытия: " + F.Economy.verify(s).errors.join("; "));
  });

  /* ---------- Content ---------- */

  reg("Content: разделы, реестр упражнений, каталог без перезаписи", function () {
    var C = F.Content;
    assert(Array.isArray(C.sections), "sections — массив");
    eq(C.sections.length, 9, "9 разделов");
    var ids = C.sections.map(function (s) { return s.id; });
    deepEq(ids, ["n1", "n2", "n3", "b", "a", "c", "d", "e", "f"]);
    for (var i = 0; i < C.sections.length; i++) {
      var sec = C.sections[i];
      assert(sec.letter && sec.title && sec.subtitle, "поля раздела " + sec.id);
      assert(sec.prize && sec.prize.id && sec.prize.name && sec.prize.zone, "приз раздела " + sec.id);
      assert(Array.isArray(sec.opensZones), "зоны раздела " + sec.id);
      eq(sec.levelsCount, 25, "25 уровней в " + sec.id);
    }
    eq(C.getSection("a").available, true);
    eq(C.getSection("b").available, true);
    eq(C.getSection("c").available, true);
    eq(C.getSection("d").available, true);
    eq(C.getSection("e").available, true);
    eq(C.getSection("f").available, true);
    eq(C.getSection("zz"), null);
    eq(C.sections[0].prize.name.indexOf("Ветерок") !== -1, true);
    eq(C.sections[1].prize.name.indexOf("Самовар") !== -1, true);
    eq(C.getSection("f").alwaysAvailable, true, "f всегда доступен");

    var added = C.registerExercises("zz", [
      { id: "zz-01", title: "Тест 1" },
      { id: "zz-02", section: "zz", title: "Тест 2" }
    ]);
    eq(added, 2, "зарегистрировано 2");
    eq(C.registerExercises([{ id: "zz-01" }]), 0, "повторная регистрация не перезаписывает");
    eq(C.getExercise("zz-01").title, "Тест 1");
    eq(C.getExercise("zz-02").section, "zz");
    eq(C.getExercisesBySection("zz").length, 2);
    eq(C.getExercise("нет-такого"), null);

    deepEq(C.getCatalogById("нет-такого"), {}, "без каталога — пустой объект");
    if (C.catalog === undefined) deepEq(C.getCatalogList(), [], "без каталога список пуст");
    else assert(C.getCatalogList().length > 0, "каталог загружен — список не пуст");
    var oldCatalog = C.catalog;
    C.catalog = [{ id: "item-1", price: 3 }, { id: "item-2", price: 5 }];
    try {
      eq(C.getCatalogById("item-2").price, 5, "работает с массивом каталога");
      eq(C.getCatalogList().length, 2);
      C.catalog = { items: [{ id: "item-3", price: 7 }] };
      eq(C.getCatalogById("item-3").price, 7, "работает с catalog.items");
      deepEq(C.getCatalogById("нет-такого"), {});
      C.catalog = { "item-4": { id: "item-4", price: 9 } };
      eq(C.getCatalogById("item-4").price, 9, "работает со словарём каталога");
    } finally {
      if (oldCatalog === undefined) delete C.catalog;
      else C.catalog = oldCatalog;
      if (C._exercisesById) {
        delete C._exercisesById["zz-01"];
        delete C._exercisesById["zz-02"];
      }
      if (C._exercisesBySection) delete C._exercisesBySection["zz"];
    }
  });
})();
