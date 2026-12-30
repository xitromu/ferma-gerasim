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

  function buyOk(state, itemId, now) {
    var item = F.Content.getCatalogById(itemId);
    var res = F.Economy.buy(state, item, now);
    assert(res && res.ok === true, "покупка " + itemId + " не прошла: " + (res && res.reason));
    return res;
  }

  var ZONE_EXPECT = [
    { id: "home", c0: 0, r0: 9, c1: 3, r1: 12, opensAfter: null, startsOpen: true },
    { id: "pen", c0: 7, r0: 10, c1: 11, r1: 13, opensAfter: null, startsOpen: true },
    { id: "well", c0: 4, r0: 10, c1: 6, r1: 12, opensAfter: null, startsOpen: true },
    { id: "coop", c0: 0, r0: 3, c1: 2, r1: 5, opensAfter: "a", startsOpen: false },
    { id: "field", c0: 3, r0: 3, c1: 6, r1: 6, opensAfter: "a", startsOpen: false },
    { id: "pond", c0: 7, r0: 3, c1: 11, r1: 6, opensAfter: "b", startsOpen: false },
    { id: "ambarn", c0: 7, r0: 0, c1: 11, r1: 2, opensAfter: "b", startsOpen: false },
    { id: "cowshed", c0: 0, r0: 6, c1: 2, r1: 8, opensAfter: "c", startsOpen: false },
    { id: "tractor", c0: 4, r0: 7, c1: 6, r1: 9, opensAfter: "c", startsOpen: false },
    { id: "stable", c0: 8, r0: 7, c1: 11, r1: 9, opensAfter: "d", startsOpen: false },
    { id: "doghouse", c0: 1, r0: 13, c1: 3, r1: 15, opensAfter: "d", startsOpen: false },
    { id: "garden", c0: 0, r0: 0, c1: 2, r1: 2, opensAfter: "e", startsOpen: false },
    { id: "apiary", c0: 3, r0: 0, c1: 5, r1: 2, opensAfter: "e", startsOpen: false }
  ];

  var ANIMALS_EXPECT = [
    ["sheep_romashka", "Овечка Ромашка", 7, 6, "pen", "start", "тёплая", "pen/romashka"],
    ["sheep_ram", "Барашек Бублик", 9, 2, "pen", "start", "тёплая", "pen/ram"],
    ["goat", "Козочка Мила", 8, 4, "pen", "start", "тёплая", "pen/goat"],
    ["chick", "Цыплёнок Пискун", 4, 3, "coop", "a", "обычная", null],
    ["hen", "Курочка Пеструшка", 6, 5, "coop", "a", "обычная", null],
    ["rooster", "Петушок Голосистый", 8, 2, "coop", "a", "тёплая", null],
    ["goldfish", "Золотая рыбка", 3, 6, "pond", "b", "обычная", null],
    ["carp", "Карп-полосатик", 4, 4, "pond", "b", "обычная", null],
    ["duck", "Уточка Кряква", 7, 3, "pond", "b", "тёплая", null],
    ["goose", "Гусь Гоша", 10, 3, "pond", "b", "тёплая", null],
    ["hamster", "Хомяк Федя", 5, 1, "ambarn", "b", "обычная", null],
    ["calf", "Телёнок Рыжик", 12, 2, "cowshed", "c", "тёплая", null],
    ["cow_zorka", "Корова Зорька", 18, 2, "cowshed", "c", "золотая", null],
    ["cow_nochka", "Корова Ночка", 18, 1, "cowshed", "c", "золотая", null],
    ["pony", "Пони Пряник", 15, 2, "stable", "d", "золотая", null],
    ["horse_raduga", "Лошадка Радуга", 20, 1, "stable", "d", "золотая", null],
    ["rabbit", "Кролик Пушок", 8, 3, "garden", "e", "тёплая", null]
  ];

  var UPGRADE_ZONE_EXPECT = {
    home: [5, 32], pen: [6, 44], well: [5, 32], coop: [5, 34], field: [5, 28],
    pond: [6, 51], ambarn: [5, 30], cowshed: [5, 36], tractor: [6, 47],
    stable: [6, 47], doghouse: [5, 37], garden: [6, 49], apiary: [5, 42]
  };

  /* ---------- Каталог: суммы и количества ---------- */

  reg("M2-D: каталог сходится — 116 позиций, 1058 монет, 50 голов, категории 385/509/35/61/68", function () {
    var C = F.Content;
    var cat = C.catalog;
    assert(cat && Array.isArray(cat.items), "F.Content.catalog.items");
    assert(Array.isArray(cat.zones), "F.Content.catalog.zones");
    assert(Array.isArray(cat.prizes), "F.Content.catalog.prizes");
    eq(cat.items.length, 116, "платных позиций");
    eq(cat.zones.length, 13, "зон");
    eq(cat.prizes.length, 6, "призов в витрине");

    var totals = {
      animal: { count: 0, sum: 0, heads: 0, purchasable: 0 },
      upgrade: { count: 0, sum: 0, heads: 0, purchasable: 0 },
      treat: { count: 0, sum: 0, heads: 0, purchasable: 0 },
      decor: { count: 0, sum: 0, heads: 0, purchasable: 0 },
      animal_upgrade: { count: 0, sum: 0, heads: 0, purchasable: 0 }
    };
    var totalSum = 0;
    for (var i = 0; i < cat.items.length; i++) {
      var it = cat.items[i];
      var box = totals[it.kind];
      assert(box, "неизвестный kind у " + it.id + ": " + it.kind);
      var purchasable = it.limit - (it.gifted || 0);
      var cost = it.price * purchasable;
      box.count++;
      box.sum += cost;
      box.heads += it.limit;
      box.purchasable += purchasable;
      totalSum += cost;
    }
    eq(totalSum, 1058, "сумма всего каталога");
    deepEq(
      [totals.animal.count, totals.animal.sum, totals.animal.heads, totals.animal.purchasable],
      [17, 385, 50, 49],
      "животные: 17 позиций / 385 монет / 50 голов (49 покупных + Ромашка)"
    );
    eq(totals.upgrade.count, 70, "улучшений");
    eq(totals.upgrade.sum, 509, "сумма улучшений");
    eq(totals.treat.count, 8, "лакомств");
    eq(totals.treat.sum, 35, "сумма лакомств");
    eq(totals.decor.count, 9, "декора");
    eq(totals.decor.sum, 61, "сумма декора");
    eq(totals.animal_upgrade.count, 12, "улучшений животных");
    eq(totals.animal_upgrade.sum, 68, "сумма улучшений животных");
    eq(385 + 509 + 35 + 61 + 68, 1058, "385+509+35+61+68");

    var romashka = C.getCatalogById("sheep_romashka");
    eq(romashka.gifted, 1, "Ромашка подарена");
    eq(romashka.price * (romashka.limit - romashka.gifted), 35, "покупных овечек 5×7=35");

    var summary = C.getCatalogSummary();
    eq(summary.totalCount, 116);
    eq(summary.totalSum, 1058);
    eq(summary.totalHeads, 50);
    eq(summary.purchasableHeads, 49);
    eq(summary.byKind.animal.sum, 385);
    eq(summary.byKind.upgrade.sum, 509);
    eq(summary.byKind.treat.sum, 35);
    eq(summary.byKind.decor.sum, 61);
    eq(summary.byKind.animal_upgrade.count, 12);
    eq(summary.byKind.animal_upgrade.sum, 68);
    eq(summary.prizes, 6);
  });

  reg("M2-D: поля товаров, уники id, цены, лимиты, редкость, спрайты", function () {
    var C = F.Content;
    var cat = C.catalog;
    var seen = {};
    var allowedOpens = { start: 1, first_animal: 1, a: 1, b: 1, c: 1, d: 1, e: 1 };
    var rarityBands = { "обычная": [3, 6], "тёплая": [7, 12], "золотая": [13, 25] };
    for (var i = 0; i < cat.items.length; i++) {
      var it = cat.items[i];
      assert(typeof it.id === "string" && /^[a-z][a-z0-9_]*$/.test(it.id), "id латиницей: " + it.id);
      assert(!seen[it.id], "повтор id товара: " + it.id);
      seen[it.id] = true;
      assert(typeof it.name === "string" && it.name.length >= 2, "имя " + it.id);
      assert(typeof it.desc === "string" && it.desc.length >= 5, "описание " + it.id);
      assert(typeof it.price === "number" && isFinite(it.price) && it.price > 0 && Math.floor(it.price) === it.price, "цена > 0: " + it.id);
      assert(typeof it.limit === "number" && it.limit >= 1 && Math.floor(it.limit) === it.limit, "лимит >= 1: " + it.id);
      assert(allowedOpens[it.opensAfter], "opensAfter " + it.id + ": " + it.opensAfter);
      var band = rarityBands[it.rarity];
      assert(band, "редкость " + it.id + ": " + it.rarity);
      assert(it.price >= band[0] && it.price <= band[1], "цена " + it.price + " вне рамки «" + it.rarity + "» у " + it.id);
      if (it.kind === "treat") {
        eq(it.limit, 1, "лакомство " + it.id + " лимит 1");
        eq(it.zoneId, "farm", "лакомство " + it.id + " в разделе farm");
        eq(it.sprite, null, "у лакомства " + it.id + " нет спрайта");
      } else if (it.kind === "animal_upgrade") {
        eq(it.limit, 1, "улучшение животного " + it.id + " лимит 1");
        eq(it.zoneId, "farm", "улучшение животного " + it.id + " в разделе farm");
        eq(it.opensAfter, "first_animal", "улучшение животного " + it.id + " после первого животного");
        eq(it.sprite, null, "у улучшения животного " + it.id + " нет спрайта");
      } else {
        assert(cat.zonesById[it.zoneId], "зона товара " + it.id + ": " + it.zoneId);
        if (it.kind !== "animal") eq(it.limit, 1, "лимит 1 у " + it.id);
      }
    }
    // Витрина призов: не продаются и не пересекаются с товарами
    for (var p = 0; p < cat.prizes.length; p++) {
      var pr = cat.prizes[p];
      assert(!seen[pr.id], "приз не должен быть товаром: " + pr.id);
      eq(pr.price, null, "у приза " + pr.id + " нет цены");
      eq(pr.forSale, false, "приз " + pr.id + " не продаётся");
      eq(pr.rarity, "памятная", "редкость приза " + pr.id);
      assert(cat.zonesById[pr.zoneId], "зона приза " + pr.id);
      eq(C.getCatalogById(pr.id).id, undefined, "getCatalogById не находит приз " + pr.id);
    }
    // Известные спрайты и отсутствие спрайтов у остальных
    var sprites = {};
    for (var k = 0; k < cat.items.length; k++) {
      if (cat.items[k].sprite) sprites[cat.items[k].id] = cat.items[k].sprite;
    }
    deepEq(sprites, {
      sheep_romashka: "pen/romashka",
      sheep_ram: "pen/ram",
      goat: "pen/goat",
      feeder: "pen/feeder",
      drinker: "pen/drinker"
    }, "спрайты известных товаров");
  });

  reg("M2-D: животные — 17 позиций по R5, цены/лимиты/зоны/редкость, 50 голов", function () {
    var C = F.Content;
    var animals = C.getCatalogList().filter(function (it) { return it.kind === "animal"; });
    eq(animals.length, 17, "17 животных");
    eq(ANIMALS_EXPECT.length, 17);
    var sum = 0;
    var heads = 0;
    var byId = {};
    animals.forEach(function (a) { byId[a.id] = a; });
    for (var i = 0; i < ANIMALS_EXPECT.length; i++) {
      var e = ANIMALS_EXPECT[i];
      var a = byId[e[0]];
      assert(a, "животное " + e[0]);
      eq(a.name, e[1], "имя " + e[0]);
      eq(a.price, e[2], "цена " + e[0]);
      eq(a.limit, e[3], "лимит " + e[0]);
      eq(a.zoneId, e[4], "зона " + e[0]);
      eq(a.opensAfter, e[5], "открытие " + e[0]);
      eq(a.rarity, e[6], "редкость " + e[0]);
      eq(a.sprite, e[7], "спрайт " + e[0]);
      sum += a.price * (a.limit - (a.gifted || 0));
      heads += a.limit;
    }
    eq(sum, 385, "385 монет за всех животных");
    eq(heads, 50, "50 голов с Ромашкой");
    eq(byId.sheep_romashka.gifted, 1, "1 Ромашка подарена");
    // животных из закрытых разделов e нет в открытых зонах без раздела e: кролик в саду
    eq(byId.rabbit.zoneId, "garden");
    eq(byId.rabbit.opensAfter, "e");
  });

  reg("M2-D: улучшения по 13 зонам — 70 позиций / 509 монет, актуальные названия R5 FIX", function () {
    var C = F.Content;
    var items = C.getCatalogList();
    var upgrades = items.filter(function (it) { return it.kind === "upgrade"; });
    eq(upgrades.length, 70, "70 улучшений");
    var zoneCounts = {};
    var zoneSums = {};
    for (var i = 0; i < upgrades.length; i++) {
      var u = upgrades[i];
      eq(u.limit, 1, "лимит 1 у " + u.id);
      zoneCounts[u.zoneId] = (zoneCounts[u.zoneId] || 0) + 1;
      zoneSums[u.zoneId] = (zoneSums[u.zoneId] || 0) + u.price;
    }
    var total = 0;
    for (var z in UPGRADE_ZONE_EXPECT) {
      if (!Object.prototype.hasOwnProperty.call(UPGRADE_ZONE_EXPECT, z)) continue;
      var exp = UPGRADE_ZONE_EXPECT[z];
      eq(zoneCounts[z] || 0, exp[0], "позиций улучшений в зоне " + z);
      eq(zoneSums[z] || 0, exp[1], "сумма улучшений в зоне " + z);
      total += zoneSums[z] || 0;
    }
    eq(total, 509, "сумма 70 улучшений");
    eq(Object.keys(zoneCounts).length, 13, "улучшения во всех 13 зонах");

    // Названия после FIX_R5
    var names = {};
    items.forEach(function (it) { names[it.name] = it; });
    var needed = [
      "Лодка-плоскодонка",
      "Раскраска «Солнышко»",
      "Яблоня «Антоновка»",
      "Праздничная арка",
      "Новое пугало в шляпе (замена старого)"
    ];
    for (var n = 0; n < needed.length; n++) {
      assert(names[needed[n]], "нет названия после FIX: " + needed[n]);
    }
    var allNames = items.map(function (it) { return it.name; }).join("|");
    assert(allNames.indexOf("Радужный мостик") === -1, "старое название «Радужный мостик»");
    assert(allNames.indexOf("Раскраска «Радуга»") === -1, "старое название «Раскраска «Радуга»»");
    assert(allNames.indexOf("Лодочка-плоскодонка") === -1, "старое название «Лодочка-плоскодонка»");
    eq(names["Лодка-плоскодонка"].zoneId, "pond");
    eq(names["Лодка-плоскодонка"].price, 10);
    eq(names["Раскраска «Солнышко»"].zoneId, "tractor");
    eq(names["Раскраска «Солнышко»"].price, 10);
    eq(names["Яблоня «Антоновка»"].zoneId, "garden");
    eq(names["Яблоня «Антоновка»"].price, 8);
    eq(names["Праздничная арка"].price, 10);
    eq(names["Новое пугало в шляпе (замена старого)"].price, 5);
  });

  reg("M2-D: лакомства (8/35) и декор (9/61) — лимиты и открытие", function () {
    var C = F.Content;
    var items = C.getCatalogList();
    var treats = items.filter(function (it) { return it.kind === "treat"; });
    eq(treats.length, 8, "8 лакомств");
    var tSum = 0;
    var firstAnimal = 0;
    for (var i = 0; i < treats.length; i++) {
      var t = treats[i];
      tSum += t.price;
      eq(t.limit, 1, "лимит 1 у " + t.id);
      eq(t.zoneId, "farm", "лакомство в farm");
      if (t.opensAfter === "first_animal") firstAnimal++;
    }
    eq(tSum, 35, "35 монет за лакомства");
    eq(firstAnimal, 7, "7 лакомств после первого животного");
    eq(C.getCatalogById("treat_gingerbread").opensAfter, "e", "медовые пряники после раздела e");
    eq(C.getCatalogById("treat_gingerbread").price, 5);
    eq(C.getCatalogByZone("farm").length, 20, "getCatalogByZone(farm) — 8 лакомств + 12 улучшений животных");

    var decor = items.filter(function (it) { return it.kind === "decor"; });
    eq(decor.length, 9, "9 декора");
    var dSum = 0;
    var dOpens = {};
    for (var d = 0; d < decor.length; d++) {
      dSum += decor[d].price;
      eq(decor[d].limit, 1, "лимит 1 у " + decor[d].id);
      dOpens[decor[d].opensAfter] = (dOpens[decor[d].opensAfter] || 0) + 1;
    }
    eq(dSum, 61, "61 монета за декор");
    deepEq(dOpens, { a: 3, b: 2, c: 1, d: 2, e: 1 }, "открытие декора по разделам");
  });

  /* ---------- Зоны ---------- */

  reg("M2-D: 13 зон — id, координаты, открытие, без наложений; товары по зонам", function () {
    var C = F.Content;
    var zones = C.catalog.zones;
    eq(zones.length, 13, "13 зон");
    deepEq(zones.map(function (z) { return z.id; }), [
      "home", "pen", "well", "coop", "field", "pond", "ambarn", "cowshed",
      "tractor", "stable", "doghouse", "garden", "apiary"
    ], "id зон по M2_CONTRACTS §2");
    var covered = 0;
    for (var i = 0; i < ZONE_EXPECT.length; i++) {
      var e = ZONE_EXPECT[i];
      var z = C.getZone(e.id);
      assert(z, "getZone(" + e.id + ")");
      eq(C.catalog.zonesById[e.id].id, e.id, "zonesById " + e.id);
      assert(typeof z.name === "string" && z.name.length >= 2, "название зоны " + e.id);
      assert(typeof z.desc === "string" && z.desc.length >= 5, "описание зоны " + e.id);
      deepEq([z.grid.c0, z.grid.r0, z.grid.c1, z.grid.r1], [e.c0, e.r0, e.c1, e.r1], "координаты зоны " + e.id);
      eq(z.opensAfter, e.opensAfter, "opensAfter зоны " + e.id);
      eq(z.startsOpen, e.startsOpen, "startsOpen зоны " + e.id);
      assert(e.c0 >= 0 && e.r0 >= 0 && e.c1 <= 11 && e.r1 <= 15 && e.c1 >= e.c0 && e.r1 >= e.r0, "границы зоны " + e.id);
      covered += (e.c1 - e.c0 + 1) * (e.r1 - e.r0 + 1);
      for (var j = i + 1; j < ZONE_EXPECT.length; j++) {
        var o = ZONE_EXPECT[j];
        var overlap = !(e.c1 < o.c0 || o.c1 < e.c0 || e.r1 < o.r0 || o.r1 < e.r0);
        assert(!overlap, "зоны " + e.id + " и " + o.id + " пересекаются");
      }
    }
    eq(covered, 162, "зоны занимают 162 клетки");
    // Товары по зонам: у каждой зоны есть позиции, сумма по 13 зонам + farm = 104
    var totalByZone = 0;
    for (var k = 0; k < zones.length; k++) {
      var list = C.getCatalogByZone(zones[k].id);
      assert(list.length > 0, "в зоне " + zones[k].id + " есть товары");
      totalByZone += list.length;
    }
    eq(totalByZone + C.getCatalogByZone("farm").length, 116, "все 116 позиций разложены по зонам и farm");
    eq(C.getCatalogByZone("нет-такой").length, 0, "неизвестная зона пуста");
    eq(C.getZone("нет-такой"), null, "getZone неизвестной зоны");
  });

  /* ---------- Разделы ---------- */

  reg("M2-D: разделы a–f — все доступны, призы и зоны по M2_CONTRACTS §2", function () {
    var C = F.Content;
    var sections = C.sections;
    eq(sections.length, 6, "6 разделов");
    var expected = [
      { id: "a", available: true, prizeId: "prize_veterok", prizeName: "Петушок-флюгер «Ветерок»", zone: "coop", zones: ["coop", "field"] },
      { id: "b", available: true, prizeId: "prize_svetlyachok", prizeName: "Лодочка-фонарщик «Светлячок»", zone: "pond", zones: ["pond", "ambarn"] },
      { id: "c", available: true, prizeId: "prize_garmon", prizeName: "Гармонь-трёхрядка", zone: "home", zones: ["cowshed", "tractor"] },
      { id: "d", available: true, prizeId: "prize_podkova", prizeName: "Золотая подкова «Умница»", zone: "stable", zones: ["stable", "doghouse"] },
      { id: "e", available: true, prizeId: "prize_yablonya", prizeName: "Яблоня-сотня", zone: "garden", zones: ["garden", "apiary"] },
      { id: "f", available: true, prizeId: "prize_shar", prizeName: "Воздушный шар «Герасим и Пират»", zone: "home", zones: [] }
    ];
    for (var i = 0; i < expected.length; i++) {
      var exp = expected[i];
      var sec = C.getSection(exp.id);
      assert(sec, "раздел " + exp.id);
      eq(sec.id, exp.id, "id раздела");
      eq(sec.available, exp.available, "available раздела " + exp.id);
      eq(sec.prize.id, exp.prizeId, "prize.id раздела " + exp.id);
      eq(sec.prize.name, exp.prizeName, "приз раздела " + exp.id);
      eq(sec.prize.zone, exp.zone, "зона приза раздела " + exp.id);
      deepEq(sec.opensZones, exp.zones, "зоны раздела " + exp.id);
      eq(sec.levelsCount, 25, "25 уровней в " + exp.id);
      // Приз есть в витрине каталога
      var prizeInCatalog = C.getPrizeById(sec.prize.id);
      assert(prizeInCatalog, "приз " + sec.prize.id + " в витрине каталога");
      eq(prizeInCatalog.name, exp.prizeName, "имя приза в витрине " + exp.id);
      eq(prizeInCatalog.sectionId, exp.id, "sectionId приза " + exp.id);
    }
    // Открытие 10 зон разделами + 3 стартовые = 13 без дублей
    var opened = { home: 1, pen: 1, well: 1 };
    sections.forEach(function (s) {
      s.opensZones.forEach(function (z) {
        assert(!opened[z], "зона " + z + " открывается дважды");
        opened[z] = 1;
      });
    });
    var openedIds = Object.keys(opened).sort();
    var zoneIds = C.catalog.zones.map(function (z) { return z.id; }).sort();
    deepEq(openedIds, zoneIds, "разделы открывают ровно 10 зон, всего 13");
    // Зоны разделов совпадают с зонами каталога
    sections.forEach(function (s) {
      s.opensZones.forEach(function (z) {
        assert(C.getZone(z), "зона раздела " + s.id + " есть в каталоге: " + z);
      });
      assert(C.getZone(s.prize.zone), "зона приза " + s.id + " есть в каталоге");
    });
    // Никаких старых разнобойных id
    var text = JSON.stringify(sections) + JSON.stringify(C.catalog);
    assert(text.indexOf("korovnik") === -1, "нет старого id korovnik");
    assert(text.indexOf("saray") === -1, "нет старого id saray");
    assert(text.indexOf("dogyard") === -1, "нет старого id dogyard");
  });

  /* ---------- Прогресс: открытие b → c → d, призы и зоны один раз ---------- */

  reg("M2-D: открытие b→c→d после 25/25, призы c/d и зоны один раз, e открывается после d, f ждёт e", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    assert(F.Progress.isSectionUnlocked(s, "a"), "a открыт сразу");
    assert(!F.Progress.isSectionUnlocked(s, "b"), "b закрыт на старте");
    assert(!F.Progress.isSectionUnlocked(s, "c"), "c закрыт на старте");
    assert(!F.Progress.isSectionUnlocked(s, "d"), "d закрыт на старте");
    eq(F.Progress.isSectionUnlocked(s, "e"), false, "e закрыт (available:true, до 25/25 d)");
    eq(F.Progress.isSectionUnlocked(s, "f"), false, "f закрыт (available:true, до 25/25 e)");

    var lastA = completeSection(s, "a", now);
    eq(lastA.sectionCompleted, true, "a завершён");
    assert(lastA.prize && lastA.prize.id === "prize_veterok", "приз a — Ветерок");
    deepEq(lastA.unlockedZones, ["coop", "field"], "зоны a");
    assert(F.Progress.isSectionUnlocked(s, "b"), "b открылся после a");
    assert(!F.Progress.isSectionUnlocked(s, "c"), "c ещё закрыт");
    var repA = F.Progress.completeExercise(s, "a-25", false, now + 1);
    eq(repA.prize, null, "повтор a-25 не выдаёт приз");
    deepEq(repA.unlockedZones, [], "повтор a-25 не открывает зоны");
    eq(repA.sectionCompleted, false, "повтор a-25 не завершает раздел заново");
    eq(s.prizes.length, 1, "призов после a — 1");

    var lastB = completeSection(s, "b", now + 2);
    assert(lastB.prize && lastB.prize.id === "prize_svetlyachok", "приз b — Светлячок");
    deepEq(lastB.unlockedZones, ["pond", "ambarn"], "зоны b");
    assert(F.Progress.isSectionUnlocked(s, "c"), "c открылся после 25/25 b");
    assert(!F.Progress.isSectionUnlocked(s, "d"), "d закрыт до 25/25 c");
    eq(F.Progress.isSectionUnlocked(s, "e"), false, "e закрыт");
    eq(F.Progress.isSectionUnlocked(s, "f"), false, "f закрыт");
    eq(s.prizes.length, 2, "призов после b — 2");

    eq(F.Progress.completeExercise(s, "c-26", true, now + 3).reason, "unknown", "c-26 не из каталога");
    eq(F.Progress.completeExercise(s, "c-00", true, now + 4).reason, "unknown", "c-00 отклонено");

    var lastC = completeSection(s, "c", now + 5);
    eq(lastC.sectionCompleted, true, "c завершён");
    assert(lastC.prize && lastC.prize.id === "prize_garmon", "приз c — Гармонь");
    eq(lastC.prize.name, "Гармонь-трёхрядка", "название приза c");
    deepEq(lastC.unlockedZones, ["cowshed", "tractor"], "открылись коровник и сарай с трактором");
    assert(s.unlockedZones.indexOf("cowshed") !== -1 && s.unlockedZones.indexOf("tractor") !== -1, "зоны c в состоянии");
    assert(F.Progress.isSectionUnlocked(s, "d"), "d открылся после 25/25 c");
    eq(F.Progress.isSectionUnlocked(s, "e"), false, "e по-прежнему закрыт");
    eq(F.Progress.isSectionUnlocked(s, "f"), false, "f по-прежнему закрыт");
    var repC = F.Progress.completeExercise(s, "c-25", false, now + 6);
    eq(repC.prize, null, "повтор c-25 не выдаёт приз");
    deepEq(repC.unlockedZones, [], "повтор c-25 не открывает зоны");
    eq(repC.sectionCompleted, false, "повтор c-25 не закрывает раздел заново");
    eq(s.prizes.length, 3, "призов после c — 3");
    eq(s.unlockedZones.filter(function (z) { return z === "cowshed"; }).length, 1, "cowshed без дублей");
    eq(s.unlockedZones.filter(function (z) { return z === "tractor"; }).length, 1, "tractor без дублей");

    var lastD = completeSection(s, "d", now + 7);
    eq(lastD.sectionCompleted, true, "d завершён");
    assert(lastD.prize && lastD.prize.id === "prize_podkova", "приз d — Золотая подкова");
    eq(lastD.prize.name, "Золотая подкова «Умница»", "название приза d");
    deepEq(lastD.unlockedZones, ["stable", "doghouse"], "открылись конюшня и будка Пирата");
    eq(s.prizes.length, 4, "призов после d — 4");
    deepEq(s.prizes, ["prize_veterok", "prize_svetlyachok", "prize_garmon", "prize_podkova"], "призы a–d");
    deepEq(s.unlockedZones, [
      "home", "pen", "well", "coop", "field", "pond", "ambarn",
      "cowshed", "tractor", "stable", "doghouse"
    ], "11 открытых зон после a–d (garden/apiary ждут M3)");
    eq(F.Progress.isSectionUnlocked(s, "e"), true, "e открылся после d (M3)");
    eq(F.Progress.isSectionUnlocked(s, "f"), false, "f закрыт до 25/25 e");
    var repD = F.Progress.completeExercise(s, "d-25", false, now + 8);
    eq(repD.prize, null, "повтор d-25 не выдаёт приз");
    deepEq(repD.unlockedZones, [], "повтор d-25 не открывает зоны");
    eq(s.prizes.length, 4, "призов по-прежнему 4");
    eq(s.unlockedZones.filter(function (z) { return z === "stable"; }).length, 1, "stable без дублей");
    eq(s.unlockedZones.filter(function (z) { return z === "doghouse"; }).length, 1, "doghouse без дублей");
    eq(F.Economy.balance(s), 200, "4 раздела по 50 = 200 монет без повторов с первой попытки");
    var v = F.Economy.verify(s);
    assert(v.ok, "verify после a–d: " + v.errors.join("; "));
    // Призы и зоны в прогрессе видны через getPrize/getSectionMeta
    eq(F.Progress.getPrize("c").id, "prize_garmon", "getPrize(c)");
    eq(F.Progress.getPrize("d").id, "prize_podkova", "getPrize(d)");
  });

  reg("M2-D: доступность товаров — зоны, разделы, первое животное; e закрыт", function () {
    var C = F.Content;
    var s = fresh();
    var now = day(2026, 12, 30);
    assert(C.isItemAvailable(s, "feeder"), "кормушка в открытом загоне");
    assert(C.isItemAvailable(s, "sheep_ram"), "барашек в открытом загоне");
    assert(!C.isItemAvailable(s, "chick"), "цыплёнок закрыт до раздела a");
    assert(C.isItemAvailable(s, "treat_carrots"), "лакомство после первого животного (Ромашка есть)");
    assert(!C.isItemAvailable(s, "treat_gingerbread"), "медовые пряники закрыты до пасеки (раздел e)");
    assert(!C.isItemAvailable(s, "decor_flags"), "флажки закрыты до раздела a");
    assert(!C.isItemAvailable(s, "calf"), "телёнок закрыт до раздела c");
    assert(!C.isItemAvailable("sheep_ram"), "без состояния недоступно");
    assert(!C.isItemAvailable(s, "нет-такого"), "неизвестный товар недоступен");

    completeSection(s, "a", now);
    assert(C.isItemAvailable(s, "chick"), "цыплёнок открылся после a");
    assert(C.isItemAvailable(s, "decor_flags"), "флажки открылись после a");
    assert(C.isItemAvailable(s, "decor_meadow"), "ромашковая поляна открылась после a");
    assert(!C.isItemAvailable(s, "decor_flowercart"), "телега с цветами ждёт b");
    assert(!C.isItemAvailable(s, "duck"), "уточка ждёт b");
    assert(!C.isItemAvailable(s, "calf"), "телёнок ждёт c");

    completeSection(s, "b", now + 1);
    assert(C.isItemAvailable(s, "duck"), "уточка открылась после b");
    assert(C.isItemAvailable(s, "hamster"), "хомяк открылся после b");
    assert(C.isItemAvailable(s, "decor_flowercart"), "телега с цветами открылась после b");
    assert(!C.isItemAvailable(s, "calf"), "телёнок всё ещё ждёт c");
    assert(!C.isItemAvailable(s, "pony"), "пони ждёт d");

    completeSection(s, "c", now + 2);
    assert(C.isItemAvailable(s, "calf"), "телёнок открылся после c");
    assert(C.isItemAvailable(s, "cow_zorka"), "Зорька открылась после c");
    assert(C.isItemAvailable(s, "tractor_trailer"), "прицеп открылся после c");
    assert(C.isItemAvailable(s, "decor_sundial"), "солнечные часы открылись после c");
    assert(!C.isItemAvailable(s, "pony"), "пони ждёт d");
    assert(!C.isItemAvailable(s, "decor_fireflies"), "светлячки ждут d");

    completeSection(s, "d", now + 3);
    assert(C.isItemAvailable(s, "pony"), "пони открылся после d");
    assert(C.isItemAvailable(s, "stable_saddle"), "седло открылось после d");
    assert(C.isItemAvailable(s, "doghouse_teremok"), "будка-теремок открылась после d");
    assert(C.isItemAvailable(s, "decor_fireflies"), "светлячки открылись после d");
    assert(!C.isItemAvailable(s, "rabbit"), "кролик ждёт раздел e (M3)");
    assert(!C.isItemAvailable(s, "garden_apple"), "сад ждёт раздел e (M3)");
    assert(!C.isItemAvailable(s, "decor_arch"), "праздничная арка ждёт раздел e (M3)");
    assert(!C.isItemAvailable(s, "treat_gingerbread"), "медовые пряники ждут раздел e (M3)");
    assert(F.Economy.verify(s).ok, "verify");
  });

  /* ---------- Покупки из новых зон ---------- */

  reg("M2-D: покупка товаров из новых зон после открытия — лимиты, нехватка, атомарность", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    completeSection(s, "a", now);
    completeSection(s, "b", now + 1);
    completeSection(s, "c", now + 2);
    eq(F.Economy.balance(s), 150, "a+b+c по 50 = 150 монет");
    var ledgerLengthBefore = s.ledger.length;

    // Покупки в новых зонах c (коровник, сарай)
    buyOk(s, "cowshed_manger", now);
    buyOk(s, "cowshed_drinker", now);
    buyOk(s, "cowshed_stall", now);
    buyOk(s, "cowshed_propeller", now);
    buyOk(s, "cowshed_milk", now);
    eq(F.Economy.balance(s), 114, "улучшения коровника 36 монет");
    buyOk(s, "cow_zorka", now);
    buyOk(s, "cow_zorka", now);
    eq(F.Economy.balance(s), 78, "две Зорьки 36 монет");
    var zorka3 = F.Economy.canBuy(s, F.Content.getCatalogById("cow_zorka"));
    assert(!zorka3.ok && zorka3.reason === "limit", "Зорька сверх лимита 2 — limit");
    var zorka3b = F.Economy.buy(s, F.Content.getCatalogById("cow_zorka"), now);
    assert(!zorka3b.ok && zorka3b.reason === "limit", "buy Зорька сверх лимита — limit");
    eq(F.Economy.ownedCount(s, "cow_zorka"), 2, "Зорёк ровно 2");
    buyOk(s, "cow_nochka", now);
    eq(F.Economy.balance(s), 60, "Ночка 18 монет");
    buyOk(s, "calf", now);
    buyOk(s, "calf", now);
    eq(F.Economy.balance(s), 36, "два телёнка 24 монеты");
    var calfLedger = s.ledger.length;
    var calf3 = F.Economy.buy(s, F.Content.getCatalogById("calf"), now);
    assert(!calf3.ok && calf3.reason === "limit", "телёнок сверх лимита 2 — limit");
    eq(F.Economy.ownedCount(s, "calf"), 2, "телят ровно 2");
    eq(s.ledger.length, calfLedger, "журнал не вырос при лимите");

    // Трактор: 4 покупки оставляют 7 монет
    buyOk(s, "tractor_trailer", now);
    buyOk(s, "tractor_headlights", now);
    buyOk(s, "tractor_wash", now);
    buyOk(s, "tractor_toolbox", now);
    eq(F.Economy.balance(s), 7, "после покупок в сарае осталось 7 монет");
    var bike = F.Content.getCatalogById("tractor_bike");
    eq(bike.price, 8, "велосипед стоит 8");
    var canBike = F.Economy.canBuy(s, bike);
    assert(!canBike.ok && canBike.reason === "coins", "нехватка на велосипед — coins");
    eq(canBike.missing, 1, "не хватает 1 монетки");
    var ledgerBeforeFail = s.ledger.length;
    var bikeRes = F.Economy.buy(s, bike, now);
    assert(!bikeRes.ok && bikeRes.reason === "coins" && bikeRes.missing === 1, "buy возвращает нехватку 1");
    eq(s.owned.tractor_bike, undefined, "товар не добавлен при нехватке");
    eq(s.ledger.length, ledgerBeforeFail, "журнал не изменился при нехватке");
    eq(F.Economy.balance(s), 7, "баланс не изменился при нехватке");
    assert(F.Economy.verify(s).ok, "verify после покупок и нехватки: " + F.Economy.verify(s).errors.join("; "));

    // Лакомство на полочку: лимит 1
    var treatCard = F.Content.getCatalogById("treat_carrots");
    assert(F.Content.isItemAvailable(s, treatCard), "лакомство доступно");
    buyOk(s, "treat_carrots", now);
    eq(F.Economy.balance(s), 3, "связка морковок 4 монеты");
    var treat2 = F.Economy.buy(s, treatCard, now);
    assert(!treat2.ok && treat2.reason === "limit", "второе лакомство — limit");
    eq(F.Economy.ownedCount(s, "treat_carrots"), 1, "лакомство куплено один раз");

    // После раздела d открывается конюшня — пони покупаются до лимита 2
    completeSection(s, "d", now + 10);
    assert(F.Content.isItemAvailable(s, "pony"), "пони доступен после d");
    eq(F.Economy.balance(s), 53, "3 + 50 за d = 53");
    buyOk(s, "pony", now + 11);
    buyOk(s, "pony", now + 11);
    eq(F.Economy.ownedCount(s, "pony"), 2, "пони ровно 2");
    var pony3 = F.Economy.buy(s, F.Content.getCatalogById("pony"), now + 11);
    assert(!pony3.ok && pony3.reason === "limit", "пони сверх лимита 2 — limit");
    eq(F.Economy.balance(s), 23, "53 − 30 = 23");
    assert(F.Economy.verify(s).ok, "итоговый verify: " + F.Economy.verify(s).errors.join("; "));
    assert(ledgerLengthBefore < s.ledger.length, "покупки в журнале");
  });

  /* ---------- Экспорт / импорт ---------- */

  reg("M2-D: export/import с новыми зонами, призами и товарами проходит", function () {
    F.Storage.reset();
    var s = fresh();
    var now = day(2026, 12, 30);
    completeSection(s, "a", now);
    completeSection(s, "b", now + 1);
    completeSection(s, "c", now + 2);
    completeSection(s, "d", now + 3);
    eq(F.Economy.balance(s), 200, "200 монет за a–d");
    buyOk(s, "calf", now + 4);
    buyOk(s, "cow_zorka", now + 4);
    buyOk(s, "pony", now + 4);
    buyOk(s, "stable_saddle", now + 4);
    buyOk(s, "tractor_trailer", now + 4);
    buyOk(s, "treat_carrots", now + 4);
    buyOk(s, "decor_flags", now + 4);
    eq(F.Economy.balance(s), 125, "200 − 75 = 125");
    s.placement.cowshed = { "calf#1": { itemId: "calf", x: 0.4, y: 0.5, slotId: "calf_1" } };
    s.placement.stable = { "pony#1": { itemId: "pony", x: 0.6, y: 0.4, slotId: null } };

    var text = F.Storage.exportJSON(s);
    var imported = F.Storage.importJSON(text);
    assert(imported !== s && imported.ledger !== s.ledger, "импорт создаёт независимую копию");
    eq(Object.keys(imported.completed).length, 100, "100 упражнений a–d");
    deepEq(imported.prizes, ["prize_veterok", "prize_svetlyachok", "prize_garmon", "prize_podkova"], "4 приза импортированы");
    deepEq(imported.unlockedZones, [
      "home", "pen", "well", "coop", "field", "pond", "ambarn",
      "cowshed", "tractor", "stable", "doghouse"
    ], "11 зон импортированы");
    eq(imported.coins, 125, "баланс импортирован");
    eq(imported.owned.sheep_romashka, 1, "Ромашка на месте");
    eq(imported.owned.calf, 1, "телёнок импортирован");
    eq(imported.owned.cow_zorka, 1, "Зорька импортирована");
    eq(imported.owned.pony, 1, "пони импортирован");
    eq(imported.owned.stable_saddle, 1, "седло импортировано");
    eq(imported.owned.tractor_trailer, 1, "прицеп импортирован");
    eq(imported.owned.treat_carrots, 1, "лакомство импортировано");
    eq(imported.owned.decor_flags, 1, "декор импортирован");
    assert(imported.placement.cowshed && imported.placement.cowshed["calf#1"], "расстановка cowshed импортирована");
    assert(imported.placement.stable && imported.placement.stable["pony#1"], "расстановка stable импортирована");
    eq(imported.completed["c-01"].firstTry, true, "c-01 в импорте");
    eq(imported.completed["d-25"].firstTry, true, "d-25 в импорте");
    var v = F.Economy.verify(imported);
    assert(v.ok, "verify импорта: " + v.errors.join("; "));

    // sanitize сохраняет новые зоны/призы/товары
    var clean = F.Storage.sanitize(s);
    deepEq(clean.prizes, imported.prizes, "sanitize сохраняет призы");
    deepEq(clean.unlockedZones, imported.unlockedZones, "sanitize сохраняет зоны");
    eq(clean.owned.pony, 1, "sanitize сохраняет товар новой зоны");
    eq(clean.completed["c-01"].firstTry, true, "sanitize сохраняет c-01");

    // Старые запреты живы: чужая зона/приз/упражнение отклоняются импортом
    var badZone = JSON.parse(text);
    badZone.unlockedZones.push("hacked_zone");
    var caughtZone = false;
    try { F.Storage.importJSON(JSON.stringify(badZone)); } catch (e) { caughtZone = /зон/i.test(e.message); }
    assert(caughtZone, "чужая зона отклоняется");

    var badPrize = JSON.parse(text);
    badPrize.prizes.push("prize_hack");
    var caughtPrize = false;
    try { F.Storage.importJSON(JSON.stringify(badPrize)); } catch (e) { caughtPrize = /приз/i.test(e.message); }
    assert(caughtPrize, "чужой приз отклоняется");

    var badEx = JSON.parse(text);
    badEx.completed["d-26"] = { firstTry: true, attempts: 1, completedAt: now };
    var caughtEx = false;
    try { F.Storage.importJSON(JSON.stringify(badEx)); } catch (e) { caughtEx = /неизвестное упражнение/i.test(e.message); }
    assert(caughtEx, "d-26 отклоняется");
    F.Storage.reset();
  });

  /* ---------- Ядро M1 не сломано ---------- */

  reg("M2-D: тесты ядра M1 зарегистрированы (26+) и каталог отдаётся через Content", function () {
    assert(coreTestsCount >= 26, "зарегистрировано тестов ядра M1: " + coreTestsCount);
    var C = F.Content;
    eq(typeof C.getCatalogById, "function", "getCatalogById");
    eq(typeof C.getCatalogList, "function", "getCatalogList");
    eq(typeof C.getZone, "function", "getZone");
    eq(typeof C.getCatalogByZone, "function", "getCatalogByZone");
    eq(C.getCatalogList().length, 116, "getCatalogList отдаёт 116 позиций");
    eq(C.getCatalogById("cow_zorka").price, 18, "getCatalogById(cow_zorka)");
    eq(C.getCatalogById("tractor_coloring").name, "Раскраска «Солнышко»", "getCatalogById(tractor_coloring)");
    deepEq(C.getCatalogById("нет-такого"), {}, "неизвестный товар — пустой объект");
    eq(C.getCatalogByZone("cowshed").length, 8, "коровник: 3 животных + 5 улучшений");
    eq(C.getCatalogByZone("tractor").length, 6, "сарай: 6 улучшений");
    eq(C.getCatalogByZone("stable").length, 8, "конюшня: 2 животных + 6 улучшений");
    eq(C.getCatalogByZone("doghouse").length, 5, "будка: 5 улучшений");
    eq(C.getCatalogByZone("garden").length, 7, "сад: кролик + 6 улучшений");
    eq(C.getCatalogByZone("apiary").length, 5, "пасека: 5 улучшений");
    eq(C.getCatalogByZone("home").length, 10, "дом: 5 улучшений + 5 декора");
    eq(C.getCatalogByZone("pen").length, 9, "загон: 3 животных + 6 улучшений");
  });
})();
