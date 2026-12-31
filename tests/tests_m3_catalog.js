(function () {
  "use strict";

  var F = window.Ferma || {};
  var T = window.FermaTests = window.FermaTests || [];
  var coreTestsCount = T.length;

  function reg(name, fn) { T.push({ name: name, fn: fn }); }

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
    if (a !== b) throw new Error((msg ? msg + ": " : "") + "ожидалось " + b + ", получено " + a);
  }

  function fresh() {
    return F.Storage.defaultState();
  }

  function day(y, m, d, h) {
    return new Date(y, m - 1, d, h == null ? 12 : h, 0, 0, 0).getTime();
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function completeSection(state, sec, now, firstTry) {
    var last = null;
    for (var n = 1; n <= 25; n++) {
      last = F.Progress.completeExercise(state, sec + "-" + pad2(n), firstTry !== false, now);
      assert(last && last.ok === true, "завершение " + sec + "-" + pad2(n) + " не прошло: " + (last && last.reason));
    }
    if (F.Economy && typeof F.Economy.collectAllPending === "function") F.Economy.collectAllPending(state, now);
    return last;
  }

  function earn(state, ids, now) {
    for (var i = 0; i < ids.length; i++) {
      var r = F.Economy.rewardExercise(state, { exerciseId: ids[i], section: ids[i].split("-")[0], firstTry: true, isRepeat: false, now: now });
      assert(r && r.amount > 0, "начисление за " + ids[i]);
      assert(r.pendingCoin && r.pendingCoin.id, "монетка ждёт сбора за " + ids[i]);
      var cr = F.Economy.collectAllPending(state, now);
      assert(cr && cr.ok && cr.amount === r.amount, "сбор за " + ids[i] + ": " + (cr && cr.amount));
    }
  }

  function buyOk(state, itemId, now) {
    var item = F.Content.getCatalogById(itemId);
    var res = F.Economy.buy(state, item, now);
    assert(res && res.ok === true, "покупка " + itemId + " не прошла: " + (res && res.reason));
    return res;
  }

  function throwsRussian(fn, pattern, msg) {
    var caught = null;
    try { fn(); } catch (e) { caught = e; }
    if (!caught) throw new Error((msg || "Ожидалась ошибка") + ": ошибка не возникла");
    assert(caught instanceof Error, (msg || "") + ": ошибка должна быть Error");
    assert(/[А-Яа-яЁё]/.test(String(caught.message)), (msg || "") + ": сообщение должно быть по-русски: " + caught.message);
    if (pattern && !pattern.test(String(caught.message))) {
      throw new Error((msg || "") + ": сообщение не подходит: " + caught.message);
    }
    return caught;
  }

  var ANIMAL_UPGRADES_EXPECT = [
    ["animal_bell", "Колокольчик-медальон", 60, "обычная"],
    ["animal_bow", "Бантик-бабочка", 50, "обычная"],
    ["animal_blanket", "Тёплая попона", 80, "тёплая"],
    ["animal_hat", "Соломенная шляпка", 70, "тёплая"],
    ["animal_scarf", "Шарф в клеточку", 50, "обычная"],
    ["animal_lunch", "Сытный обед", 60, "обычная"],
    ["animal_bedding", "Мягкая подстилка", 80, "тёплая"],
    ["animal_ball", "Мяч-игрушка", 50, "обычная"],
    ["animal_brush", "Расчёска-щёточка", 40, "обычная"],
    ["animal_cookie", "Пряник-лакомство", 40, "обычная"],
    ["animal_ribbon", "Ленточка-бантик", 40, "обычная"],
    ["animal_raincoat", "Попона-дождевик", 60, "обычная"]
  ];

  var ZONE_UPGRADES_EXPECT = {
    home: 5, pen: 6, well: 5, coop: 5, field: 5, pond: 6, ambarn: 5,
    cowshed: 5, tractor: 6, stable: 6, doghouse: 5, garden: 6, apiary: 5
  };

  var SITUATIONS_EXPECT = [
    "greeting_first", "greeting_morning", "greeting_return",
    "correct_1", "correct_2", "correct_3", "correct_4",
    "wrong_1", "wrong_2", "wrong_3",
    "streak_3", "streak_5",
    "section_done_1", "section_done_2",
    "purchase_1", "purchase_2", "purchase_3",
    "feeding_1", "feeding_2",
    "return_1", "return_2",
    "hint_1", "hint_2",
    "sleep_1", "sleep_2"
  ];

  /* ---------- Каталог 116 / 10580 ---------- */

  reg("M3-B: каталог 116/10580 — категории 3850/5090/350/610/680, 50 голов, 6 призов", function () {
    var C = F.Content;
    var cat = C.catalog;
    assert(cat && Array.isArray(cat.items), "catalog.items");
    eq(cat.items.length, 116, "116 позиций");
    eq(cat.zones.length, 13, "13 зон");
    eq(cat.prizes.length, 9, "9 призов");

    var totals = {
      animal: { count: 0, sum: 0, heads: 0 },
      upgrade: { count: 0, sum: 0 },
      treat: { count: 0, sum: 0 },
      decor: { count: 0, sum: 0 },
      animal_upgrade: { count: 0, sum: 0 }
    };
    var totalSum = 0;
    var totalHeads = 0;
    var purchasableHeads = 0;
    for (var i = 0; i < cat.items.length; i++) {
      var it = cat.items[i];
      var box = totals[it.kind];
      assert(box, "неизвестный kind " + it.id + ": " + it.kind);
      var purchasable = it.limit - (it.gifted || 0);
      var cost = it.price * purchasable;
      box.count++;
      box.sum += cost;
      totalSum += cost;
      if (it.kind === "animal") {
        box.heads += it.limit;
        totalHeads += it.limit;
        purchasableHeads += purchasable;
      }
    }
    eq(totalSum, 10580, "10580 монет");
    eq(totalHeads, 50, "50 голов");
    eq(purchasableHeads, 49, "49 покупных голов");
    deepEq([totals.animal.count, totals.animal.sum, totals.animal.heads], [17, 3850, 50], "животные 17/3850");
    deepEq([totals.upgrade.count, totals.upgrade.sum], [70, 5090], "улучшения 70/5090");
    deepEq([totals.treat.count, totals.treat.sum], [8, 350], "лакомства 8/350");
    deepEq([totals.decor.count, totals.decor.sum], [9, 610], "декор 9/610");
    deepEq([totals.animal_upgrade.count, totals.animal_upgrade.sum], [12, 680], "для животных 12/680");
    eq(3850 + 5090 + 350 + 610 + 680, 10580, "3850+5090+350+610+680");
    eq(17 + 70 + 8 + 9 + 12, 116, "17+70+8+9+12");

    var summary = C.getCatalogSummary();
    eq(summary.totalCount, 116);
    eq(summary.totalSum, 10580);
    eq(summary.totalHeads, 50);
    eq(summary.purchasableHeads, 49);
    eq(summary.prizes, 9);
    eq(summary.byKind.animal.count, 17);
    eq(summary.byKind.animal.sum, 3850);
    eq(summary.byKind.upgrade.count, 70);
    eq(summary.byKind.upgrade.sum, 5090);
    eq(summary.byKind.treat.count, 8);
    eq(summary.byKind.treat.sum, 350);
    eq(summary.byKind.decor.count, 9);
    eq(summary.byKind.decor.sum, 610);
    eq(summary.byKind.animal_upgrade.count, 12);
    eq(summary.byKind.animal_upgrade.sum, 680);
    eq(summary.byZone.farm.count, 20, "farm: 8 лакомств + 12 улучшений животных");
  });

  reg("M3-B: 12 товаров animal_upgrade — id, названия, цены, редкость, поля; все id уникальны; 13 зон", function () {
    var C = F.Content;
    var items = C.getCatalogList();
    var upgrades = items.filter(function (it) { return it.kind === "animal_upgrade"; });
    eq(upgrades.length, 12, "12 animal_upgrade");
    eq(ANIMAL_UPGRADES_EXPECT.length, 12);
    var byId = {};
    for (var i = 0; i < upgrades.length; i++) byId[upgrades[i].id] = upgrades[i];
    var sum = 0;
    for (var e = 0; e < ANIMAL_UPGRADES_EXPECT.length; e++) {
      var exp = ANIMAL_UPGRADES_EXPECT[e];
      var it = byId[exp[0]];
      assert(it, "товар " + exp[0]);
      eq(it.kind, "animal_upgrade", "kind " + exp[0]);
      eq(it.name, exp[1], "название " + exp[0]);
      eq(it.price, exp[2], "цена " + exp[0]);
      eq(it.rarity, exp[3], "редкость " + exp[0]);
      eq(it.limit, 1, "лимит 1 у " + exp[0]);
      eq(it.zoneId, "farm", "зона farm у " + exp[0]);
      eq(it.opensAfter, "first_animal", "открытие " + exp[0]);
      eq(it.sprite, "item/" + exp[0], "спрайт item/ у " + exp[0]);
      assert(typeof it.desc === "string" && it.desc.length >= 10, "описание " + exp[0]);
      sum += it.price;
    }
    eq(sum, 680, "сумма 680");
    // Редкость по рамке: 4–6 обычная, 7–8 тёплая
    for (var k = 0; k < upgrades.length; k++) {
      var u = upgrades[k];
      if (u.price <= 60) eq(u.rarity, "обычная", "редкость " + u.id);
      else eq(u.rarity, "тёплая", "редкость " + u.id);
      assert(u.price >= 40 && u.price <= 80, "цена в диапазоне 40–80: " + u.id);
    }
    // Уникальность id среди товаров и призов
    var seen = {};
    for (var j = 0; j < items.length; j++) {
      assert(!seen[items[j].id], "повтор id товара: " + items[j].id);
      seen[items[j].id] = true;
      assert(/^[a-z][a-z0-9_]*$/.test(items[j].id), "id латиницей: " + items[j].id);
    }
    var prizes = C.catalog.prizes;
    for (var p = 0; p < prizes.length; p++) assert(!seen[prizes[p].id], "приз дублирует товар: " + prizes[p].id);
    // 13 зон
    deepEq(C.catalog.zones.map(function (z) { return z.id; }), [
      "home", "pen", "well", "coop", "field", "pond", "ambarn", "cowshed",
      "tractor", "stable", "doghouse", "garden", "apiary"
    ], "13 зон");
    eq(C.getCatalogByZone("farm").length, 20, "farm: 8 лакомств + 12 animal_upgrade");
  });

  /* ---------- Доступность animal_* ---------- */

  reg("M3-B: animal_* доступны сразу после Ромашки, без животных закрыты, покупка limit 1", function () {
    var C = F.Content;
    var s = fresh();
    var ids = ANIMAL_UPGRADES_EXPECT.map(function (x) { return x[0]; });
    for (var i = 0; i < ids.length; i++) {
      assert(C.isItemAvailable(s, ids[i]), "после Ромашки доступно " + ids[i]);
      assert(C.isItemAvailable(s, C.getCatalogById(ids[i])), "по объекту доступно " + ids[i]);
    }
    var noAnimals = fresh();
    noAnimals.owned = {};
    assert(!C.isItemAvailable(noAnimals, "animal_bell"), "без животных animal_bell недоступен");
    var withRam = fresh();
    withRam.owned = { sheep_ram: 1 };
    assert(C.isItemAvailable(withRam, "animal_bell"), "после любого животного animal_bell доступен");
    assert(!C.isItemAvailable(null, "animal_bell"), "без state недоступно");

    var now = day(2026, 12, 30);
    earn(s, ["a-01", "a-02", "a-03", "a-04"], now);
    eq(F.Economy.balance(s), 80, "4 верных ответа = 80 монет");
    buyOk(s, "animal_bell", now);
    eq(s.owned.animal_bell, 1, "animal_bell куплен");
    eq(F.Economy.balance(s), 20, "80 − 60 = 20");
    var second = F.Economy.buy(s, C.getCatalogById("animal_bell"), now);
    assert(!second.ok && second.reason === "limit", "второй колокольчик — limit");
    var poor = F.Economy.buy(s, C.getCatalogById("animal_blanket"), now);
    assert(!poor.ok && poor.reason === "coins" && poor.missing === 60, "на попону 80 не хватает 60");
    assert(F.Economy.verify(s).ok, "verify после покупки animal_bell");
  });

  /* ---------- Уровень зоны ---------- */

  reg("M3-B: getZoneLevel — пусто level 1, после 1–2 покупок level 2/3, max = 1 + улучшения, animal_* не влияют", function () {
    var C = F.Content;
    var s = fresh();
    eq(typeof C.getZoneLevel, "function", "getZoneLevel");
    var totalUpgrades = 0;
    for (var z in ZONE_UPGRADES_EXPECT) {
      if (!Object.prototype.hasOwnProperty.call(ZONE_UPGRADES_EXPECT, z)) continue;
      var expTotal = ZONE_UPGRADES_EXPECT[z];
      var lvl = C.getZoneLevel(s, z);
      deepEq(lvl, { level: 1, max: 1 + expTotal, owned: 0, total: expTotal }, "пустой уровень зоны " + z);
      totalUpgrades += lvl.total;
    }
    eq(totalUpgrades, 70, "суммарно 70 улучшений зон");
    deepEq(C.getZoneLevel(s, "нет-такой"), { level: 1, max: 1, owned: 0, total: 0 }, "неизвестная зона");
    deepEq(C.getZoneLevel(null, "home"), { level: 1, max: 6, owned: 0, total: 5 }, "без state — стартовый уровень");

    var now = day(2026, 12, 30);
    earn(s, ["a-01", "a-02", "a-03", "a-04", "a-05", "a-06", "a-07", "a-08"], now);
    eq(F.Economy.balance(s), 160, "8 верных = 160 монет");
    // Дом: 1 покупка (6) → level 2
    buyOk(s, "home_porch", now);
    deepEq(C.getZoneLevel(s, "home"), { level: 2, max: 6, owned: 1, total: 5 }, "дом после 1 покупки");
    eq(F.Economy.balance(s), 100, "160 − 60 = 100");
    // Дом: 2 покупки (5) → level 3
    buyOk(s, "home_lantern", now);
    deepEq(C.getZoneLevel(s, "home"), { level: 3, max: 6, owned: 2, total: 5 }, "дом после 2 покупок");
    eq(F.Economy.balance(s), 50, "100 − 50 = 50");
    // Загон не изменился от покупок дома
    deepEq(C.getZoneLevel(s, "pen"), { level: 1, max: 7, owned: 0, total: 6 }, "загон не затронут");
    // Покупка animal_* не меняет уровень ни одной зоны
    var animalUpgrades = C.getCatalogList().filter(function (it) { return it.kind === "animal_upgrade"; });
    s.owned[animalUpgrades[0].id] = 1;
    s.owned.animal_bell = 1;
    s.owned.animal_bow = 1;
    deepEq(C.getZoneLevel(s, "home"), { level: 3, max: 6, owned: 2, total: 5 }, "animal_* не меняют дом");
    deepEq(C.getZoneLevel(s, "pen"), { level: 1, max: 7, owned: 0, total: 6 }, "animal_* не меняют загон");
    deepEq(C.getZoneLevel(s, "farm"), { level: 1, max: 1, owned: 0, total: 0 }, "farm не является зоной уровня");

    // Загон: 2 покупки (по 6) через отдельное состояние
    var s2 = fresh();
    earn(s2, ["a-01", "a-02", "a-03", "a-04", "a-05", "a-06"], now);
    eq(F.Economy.balance(s2), 120);
    buyOk(s2, "feeder", now);
    deepEq(C.getZoneLevel(s2, "pen"), { level: 2, max: 7, owned: 1, total: 6 }, "загон после 1 покупки");
    buyOk(s2, "drinker", now);
    deepEq(C.getZoneLevel(s2, "pen"), { level: 3, max: 7, owned: 2, total: 6 }, "загон после 2 покупок");
    eq(F.Economy.balance(s2), 0);
    assert(F.Economy.verify(s2).ok, "verify после покупок загона");
  });

  /* ---------- Разделы e/f ---------- */

  reg("M3-B: разделы e/f: призы и зоны, цепочка до f, f всегда открыт; призы один раз", function () {
    var C = F.Content;
    var e = C.getSection("e");
    var f = C.getSection("f");
    eq(e.available, true, "e available");
    eq(f.available, true, "f available");
    eq(e.prize.id, "prize_shar", "приз e");
    eq(e.prize.name, "Воздушный шар «Герасим и Пират»", "имя приза e");
    eq(e.prize.zone, "home", "зона приза e");
    deepEq(e.opensZones, [], "у e новых зон нет");
    eq(f.prize.id, "prize_pryanik", "приз f");
    eq(f.prize.name, "Пряничный домик", "имя приза f");
    eq(f.prize.zone, "home", "зона приза f");
    deepEq(f.opensZones, [], "у f новых зон нет");
    eq(f.alwaysAvailable, true, "f всегда доступен");
    assert(C.getPrizeById("prize_shar").sectionId === "e", "витрина: шар — e");
    assert(C.getPrizeById("prize_pryanik").sectionId === "f", "витрина: пряничный домик — f");
    assert(C.getPrizeById("prize_pryanik").zoneId === "home", "пряничный домик — home");

    var s = fresh();
    var now = day(2026, 12, 30);
    assert(F.Progress.isSectionUnlocked(s, "n1"), "n1 открыт сразу");
    assert(!F.Progress.isSectionUnlocked(s, "n2"), "n2 закрыт на старте");
    assert(!F.Progress.isSectionUnlocked(s, "e"), "e закрыт на старте");
    assert(F.Progress.isSectionUnlocked(s, "f"), "f открыт всегда с самого начала");

    var chain = ["n1", "n2", "n3", "b", "a", "c", "d"];
    var prizes = { n1: "prize_veterok", n2: "prize_samovar", n3: "prize_skvorechnik", b: "prize_svetlyachok", a: "prize_podkova", c: "prize_garmon", d: "prize_yablonya" };
    var zones = { n1: ["coop", "field"], n2: ["pond"], n3: ["ambarn", "cowshed"], b: ["tractor"], a: ["stable", "doghouse"], c: ["garden"], d: ["apiary"] };
    for (var ci = 0; ci < chain.length; ci++) {
      var cc = chain[ci];
      var last = completeSection(s, cc, now + ci);
      assert(last.prize && last.prize.id === prizes[cc], cc + ": приз " + prizes[cc]);
      deepEq(last.unlockedZones, zones[cc], cc + ": зоны");
      if (ci + 1 < chain.length) assert(F.Progress.isSectionUnlocked(s, chain[ci + 1]), chain[ci + 1] + " открылся после " + cc);
    }
    assert(F.Progress.isSectionUnlocked(s, "e"), "e открылся после 25/25 d");
    eq(s.prizes.length, 7, "призов после n1..d — 7");
    eq(s.unlockedZones.length, 13, "13 зон после n1..d");

    var lastE = completeSection(s, "e", now + 20);
    eq(lastE.sectionCompleted, true, "e завершён");
    assert(lastE.prize && lastE.prize.id === "prize_shar", "приз e — Воздушный шар");
    deepEq(lastE.unlockedZones, [], "e новых зон не открывает");
    eq(s.prizes.length, 8, "призов после e — 8");
    var repE = F.Progress.completeExercise(s, "e-25", false, now + 21);
    eq(repE.prize, null, "повтор e-25 не выдаёт приз");
    deepEq(repE.unlockedZones, [], "повтор e-25 не открывает зоны");
    eq(repE.sectionCompleted, false, "повтор e-25 не завершает раздел заново");
    eq(s.prizes.length, 8, "призов по-прежнему 8");

    var lastF = completeSection(s, "f", now + 22);
    eq(lastF.sectionCompleted, true, "f завершён");
    assert(lastF.prize && lastF.prize.id === "prize_pryanik", "приз f — Пряничный домик");
    deepEq(lastF.unlockedZones, [], "f не открывает зон");
    eq(s.prizes.length, 9, "призов после f — 9");
    eq(s.unlockedZones.length, 13, "зон по-прежнему 13");
    var repF = F.Progress.completeExercise(s, "f-25", false, now + 23);
    eq(repF.prize, null, "повтор f-25 не выдаёт приз");
    deepEq(repF.unlockedZones, [], "повтор f-25 ничего не открывает");
    eq(s.prizes.length, 9, "призов по-прежнему 9");
    deepEq(s.prizes, [
      "prize_veterok", "prize_samovar", "prize_skvorechnik",
      "prize_svetlyachok", "prize_podkova", "prize_garmon",
      "prize_yablonya", "prize_shar", "prize_pryanik"
    ], "9 призов n1–f");
    eq(F.Economy.balance(s), 4500, "все 9 разделов по 500 = 4500 (курс 4500)");
    assert(F.Economy.verify(s).ok, "verify после n1–f: " + F.Economy.verify(s).errors.join("; "));
  });

  /* ---------- Реплики ---------- */

  reg("M3-B: lines — ровно 25 реплик, все ситуации, дословные тексты, getLines/getLine", function () {
    var C = F.Content;
    assert(Array.isArray(C.lines), "F.Content.lines — массив");
    eq(C.lines.length, 25, "25 реплик");
    var ids = {};
    var situations = {};
    for (var i = 0; i < C.lines.length; i++) {
      var ln = C.lines[i];
      assert(ln && typeof ln === "object", "реплика №" + (i + 1));
      assert(typeof ln.id === "string" && ln.id.length > 0, "id №" + (i + 1));
      assert(typeof ln.situation === "string" && ln.situation.length > 0, "situation №" + (i + 1));
      assert(typeof ln.text === "string" && ln.text.length >= 5, "text №" + (i + 1));
      assert(typeof ln.pirat === "string" && ln.pirat.length >= 5, "pirat №" + (i + 1));
      assert(!ids[ln.id], "повтор id реплики: " + ln.id);
      ids[ln.id] = true;
      situations[ln.situation] = (situations[ln.situation] || 0) + 1;
    }
    deepEq(Object.keys(situations).sort(), SITUATIONS_EXPECT.slice().sort(), "набор ситуаций");
    for (var s = 0; s < SITUATIONS_EXPECT.length; s++) {
      eq(situations[SITUATIONS_EXPECT[s]], 1, "ситуация " + SITUATIONS_EXPECT[s]);
    }
    // Дословные тексты R5 §6.3
    function bySituation(name) {
      var list = C.getLines(name);
      eq(list.length, 1, "getLines(" + name + ")");
      return list[0];
    }
    eq(bySituation("greeting_first").text, "Здравствуй, дружок! Я Герасим, а это Пират.");
    eq(bySituation("greeting_morning").text, "Доброе утро! Ферма уже проснулась, ждём тебя.");
    eq(bySituation("greeting_return").text, "А вот и ты! Пират хвостом виляет — заждался.");
    eq(bySituation("correct_1").text, "Верно! Раз, два — и готово!");
    eq(bySituation("correct_4").text, "Хорошо-то как! Прямо сердце радуется.");
    eq(bySituation("wrong_1").text, "Не спеши, дружок. Давай ещё разок.");
    eq(bySituation("wrong_2").text, "Ничего страшного, подумаем вместе.");
    eq(bySituation("streak_5").text, "Ух ты! Пират от радости лапы путает!");
    eq(bySituation("section_done_1").text, "Раздел пройден! Неси награду на ферму!");
    eq(bySituation("purchase_2").text, "Пират, знакомься! Теперь у тебя есть друзья.");
    eq(bySituation("feeding_2").text, "Смотри, как уплетает! На здоровье!");
    eq(bySituation("hint_2").text, "Можно посчитать по пальцам или парами.");
    eq(bySituation("sleep_2").text, "Спокойной ночи, дружок! Пират уже на крыльце сопит.");
    // Поведение Пирата — непустое, у приветствия и победы есть звук
    assert(bySituation("greeting_first").pirat.indexOf("гав") !== -1, "Пират гавкает на приветствии");
    assert(bySituation("correct_1").pirat.indexOf("тяв") !== -1, "Пират тявкает на верном ответе");
    assert(bySituation("sleep_1").pirat.indexOf("зевает") !== -1, "Пират зевает перед сном");
    // getLines / getLine
    eq(C.getLines().length, 25, "getLines() без ситуации — все 25");
    deepEq(C.getLines("нет-такой"), [], "неизвестная ситуация — пусто");
    var one = C.getLine("correct_1");
    assert(one && one.situation === "correct_1", "getLine(correct_1)");
    eq(one.text, "Верно! Раз, два — и готово!");
    var d1 = C.getLine("sleep_1", 12345);
    var d2 = C.getLine("sleep_1", 12345);
    eq(d1.id, d2.id, "getLine с seed детерминирован");
    var fixed = C.getLine("hint_1", function () { return 0; });
    eq(fixed.situation, "hint_1", "getLine с функцией rng");
    eq(C.getLine("нет-такой"), null, "getLine неизвестной ситуации — null");
  });

  /* ---------- Storage: care и animal_* ---------- */

  reg("M3-B: Storage defaultState.care = {}, export/import с care и animal_*, старые сохранения без care", function () {
    F.Storage.reset();
    var s = fresh();
    deepEq(s.care, {}, "care по умолчанию {}");
    var now = day(2026, 12, 30);
    completeSection(s, "n1", now);
    completeSection(s, "n2", now + 1);
    eq(F.Economy.balance(s), 1000, "n1+n2 = 1000 монет");
    buyOk(s, "animal_bell", now + 2);
    buyOk(s, "animal_blanket", now + 2);
    buyOk(s, "animal_cookie", now + 2);
    eq(F.Economy.balance(s), 820, "1000 − (60+80+40) = 820");
    s.care = {
      sheep_romashka: { feedings: 6, stage: 2, cards: 2, accessory: "animal_bow", lastFedAt: now },
      sheep_ram: { feedings: 3, stage: 1, cards: 1, accessory: null, lastFedAt: now + 5 }
    };
    var text = F.Storage.exportJSON(s);
    var imp = F.Storage.importJSON(text);
    assert(imp !== s && imp.care !== s.care, "импорт — независимая копия");
    deepEq(imp.care, s.care, "care импортирован");
    eq(imp.owned.animal_bell, 1, "animal_bell импортирован");
    eq(imp.owned.animal_blanket, 1, "animal_blanket импортирован");
    eq(imp.owned.animal_cookie, 1, "animal_cookie импортирован");
    eq(imp.coins, 820, "баланс импортирован");
    assert(F.Economy.verify(imp).ok, "verify импорта: " + F.Economy.verify(imp).errors.join("; "));
    var clean = F.Storage.sanitize(s);
    deepEq(clean.care, s.care, "sanitize сохраняет корректный care");
    eq(clean.owned.animal_bell, 1, "sanitize сохраняет animal_*");
    deepEq(F.Storage.sanitize({ care: 5 }).care, {}, "битый care → {}");

    // save/load roundtrip
    assert(F.Storage.save(s) === true, "save");
    var loaded = F.Storage.load();
    deepEq(loaded.care, s.care, "load сохраняет care");
    eq(loaded.owned.animal_bell, 1, "load сохраняет animal_*");
    F.Storage.reset();

    // Старое сохранение M1/M2 без care
    var oldObj = JSON.parse(text);
    delete oldObj.care;
    var oldImp = F.Storage.importJSON(JSON.stringify(oldObj));
    deepEq(oldImp.care, {}, "старое сохранение без care: care = {}");
    eq(oldImp.owned.animal_bell, 1, "owned сохранён");
    eq(oldImp.coins, 820, "баланс сохранён");
    F.Storage.reset();
    F.Storage.save(s);
    var raw = F.Storage._store().getItem(F.Storage.KEY);
    var rawObj = JSON.parse(raw);
    delete rawObj.care;
    F.Storage._store().setItem(F.Storage.KEY, JSON.stringify(rawObj));
    var loadedOld = F.Storage.load();
    deepEq(loadedOld.care, {}, "load старого файла без care даёт {}");
    eq(loadedOld.owned.animal_bell, 1, "load старого файла: owned на месте");
    F.Storage.reset();
  });

  reg("M3-B: Storage care — санитайз битого care и отклонение мусора импортом", function () {
    var dirty = {
      schemaVersion: 1,
      care: {
        sheep_romashka: { feedings: -5, stage: 9, cards: "много", accessory: 123, lastFedAt: -1, extra: "x" },
        sheep_ram: { feedings: 4.9, stage: 1, cards: 1, accessory: "animal_bell", lastFedAt: 12345 },
        goat: "не объект",
        "плохой ключ": { feedings: 1, stage: 0, cards: 0, accessory: null, lastFedAt: 0 },
        "__proto__": { feedings: 1, stage: 0, cards: 0, accessory: null, lastFedAt: 0 }
      }
    };
    var clean = F.Storage.sanitize(dirty);
    deepEq(clean.care.sheep_romashka, { feedings: 0, stage: 2, cards: 0, accessory: null, lastFedAt: 0 }, "битая запись нормализована");
    deepEq(clean.care.sheep_ram, { feedings: 4, stage: 1, cards: 1, accessory: "animal_bell", lastFedAt: 12345 }, "корректная запись сохранена");
    assert(!Object.prototype.hasOwnProperty.call(clean.care, "goat"), "не-объект отброшен");
    assert(!Object.prototype.hasOwnProperty.call(clean.care, "плохой ключ"), "плохой ключ отброшен");
    assert(!Object.prototype.hasOwnProperty.call(clean.care, "__proto__"), "опасный ключ отброшен");
    deepEq(F.Storage.sanitize({ care: [] }).care, {}, "массив вместо care → {}");
    deepEq(F.Storage.sanitize({ care: "текст" }).care, {}, "строка вместо care → {}");

    F.Storage.reset();
    var s = fresh();
    var good = JSON.parse(F.Storage.exportJSON(s));
    good.care = { sheep_romashka: { feedings: 3, stage: 1, cards: 1, accessory: "animal_bell", lastFedAt: 100 } };
    assert(F.Storage.importJSON(JSON.stringify(good)).care.sheep_romashka.feedings === 3, "корректный care импортируется");
    var withGrowth = F.Util.deepClone(good);
    withGrowth.care.sheep_romashka.growth = 1;
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(withGrowth)); }, /неизвестное поле/i, "growth из старой волны В8 — неизвестное поле");

    var badStage = F.Util.deepClone(good);
    badStage.care.sheep_romashka.stage = 5;
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badStage)); }, /стадия/i, "стадия вне 0–2");

    var badFeed = F.Util.deepClone(good);
    badFeed.care.sheep_romashka.feedings = -1;
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badFeed)); }, /кормлен/i, "отрицательные кормления");

    var badAcc = F.Util.deepClone(good);
    badAcc.care.sheep_romashka.accessory = 42;
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badAcc)); }, /аксессуар/i, "аксессуар не строка/null");

    var badField = F.Util.deepClone(good);
    badField.care.sheep_romashka.hack = true;
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badField)); }, /неизвестное поле/i, "лишнее поле care");

    var badType = F.Util.deepClone(good);
    badType.care = [];
    throwsRussian(function () { F.Storage.importJSON(JSON.stringify(badType)); }, /забот/i, "care не объект");
    F.Storage.reset();
  });

  reg("M3-B: API M3 на месте — ядро M1/M2 зарегистрировано, каталог и линии отдаются через Content", function () {
    assert(coreTestsCount >= 31, "тесты ядра M1 зарегистрированы: " + coreTestsCount);
    var C = F.Content;
    eq(typeof C.getZoneLevel, "function", "getZoneLevel");
    eq(typeof C.getLines, "function", "getLines");
    eq(typeof C.getLine, "function", "getLine");
    eq(typeof C.getCatalogSummary, "function", "getCatalogSummary");
    eq(C.getCatalogSummary().totalCount, 116, "сводка 116");
    eq(C.getCatalogList().length, 116, "getCatalogList 116");
    eq(C.getCatalogById("animal_bell").price, 60, "getCatalogById(animal_bell)");
    eq(C.getCatalogById("animal_raincoat").name, "Попона-дождевик", "getCatalogById(animal_raincoat)");
  });
})();
