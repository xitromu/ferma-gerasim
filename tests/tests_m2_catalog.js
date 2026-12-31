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
    { id: "coop", c0: 0, r0: 3, c1: 2, r1: 5, opensAfter: "n1", startsOpen: false },
    { id: "field", c0: 3, r0: 3, c1: 6, r1: 6, opensAfter: "n1", startsOpen: false },
    { id: "pond", c0: 7, r0: 3, c1: 11, r1: 6, opensAfter: "n2", startsOpen: false },
    { id: "ambarn", c0: 7, r0: 0, c1: 11, r1: 2, opensAfter: "n3", startsOpen: false },
    { id: "cowshed", c0: 0, r0: 6, c1: 2, r1: 8, opensAfter: "n3", startsOpen: false },
    { id: "tractor", c0: 4, r0: 7, c1: 6, r1: 9, opensAfter: "b", startsOpen: false },
    { id: "stable", c0: 8, r0: 7, c1: 11, r1: 9, opensAfter: "a", startsOpen: false },
    { id: "doghouse", c0: 1, r0: 13, c1: 3, r1: 15, opensAfter: "a", startsOpen: false },
    { id: "garden", c0: 0, r0: 0, c1: 2, r1: 2, opensAfter: "c", startsOpen: false },
    { id: "apiary", c0: 3, r0: 0, c1: 5, r1: 2, opensAfter: "d", startsOpen: false }
  ];

  var ANIMALS_EXPECT = [
    ["sheep_romashka", "Овечка Ромашка", 70, 6, "pen", "start", "тёплая", "pen/romashka"],
    ["sheep_ram", "Барашек Бублик", 90, 2, "pen", "start", "тёплая", "pen/ram"],
    ["goat", "Козочка Мила", 80, 4, "pen", "start", "тёплая", "pen/goat"],
    ["chick", "Цыплёнок Пискун", 40, 3, "coop", "n1", "обычная", "animal/chick"],
    ["hen", "Курочка Пеструшка", 60, 5, "coop", "n1", "обычная", "animal/hen"],
    ["rooster", "Петушок Голосистый", 80, 2, "coop", "n1", "тёплая", "animal/rooster"],
    ["goldfish", "Золотая рыбка", 30, 6, "pond", "n2", "обычная", "animal/goldfish"],
    ["carp", "Карп-полосатик", 40, 4, "pond", "n2", "обычная", "animal/carp"],
    ["duck", "Уточка Кряква", 70, 3, "pond", "n2", "тёплая", "animal/duck"],
    ["goose", "Гусь Гоша", 100, 3, "pond", "n2", "тёплая", "animal/goose"],
    ["hamster", "Хомяк Федя", 50, 1, "ambarn", "n3", "обычная", "animal/hamster"],
    ["calf", "Телёнок Рыжик", 120, 2, "cowshed", "n3", "тёплая", "animal/calf"],
    ["cow_zorka", "Корова Зорька", 180, 2, "cowshed", "n3", "золотая", "animal/cow_zorka"],
    ["cow_nochka", "Корова Ночка", 180, 1, "cowshed", "n3", "золотая", "animal/cow_nochka"],
    ["pony", "Пони Пряник", 150, 2, "stable", "a", "золотая", "animal/pony"],
    ["horse_raduga", "Лошадка Радуга", 200, 1, "stable", "a", "золотая", "animal/horse_raduga"],
    ["rabbit", "Кролик Пушок", 80, 3, "garden", "c", "тёплая", "animal/rabbit"]
  ];

  var UPGRADE_ZONE_EXPECT = {
    home: [5, 320], pen: [6, 440], well: [5, 320], coop: [5, 340], field: [5, 280],
    pond: [6, 510], ambarn: [5, 300], cowshed: [5, 360], tractor: [6, 470],
    stable: [6, 470], doghouse: [5, 370], garden: [6, 490], apiary: [5, 420]
  };

  /* ---------- Каталог: суммы и количества ---------- */

  reg("M2-D: каталог сходится — 116 позиций, 10580 монет, 50 голов, категории 3850/5090/350/610/680", function () {
    var C = F.Content;
    var cat = C.catalog;
    assert(cat && Array.isArray(cat.items), "F.Content.catalog.items");
    assert(Array.isArray(cat.zones), "F.Content.catalog.zones");
    assert(Array.isArray(cat.prizes), "F.Content.catalog.prizes");
    eq(cat.items.length, 116, "платных позиций");
    eq(cat.zones.length, 13, "зон");
    eq(cat.prizes.length, 9, "призов в витрине");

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
    eq(totalSum, 10580, "сумма всего каталога");
    deepEq(
      [totals.animal.count, totals.animal.sum, totals.animal.heads, totals.animal.purchasable],
      [17, 3850, 50, 49],
      "животные: 17 позиций / 3850 монет / 50 голов (49 покупных + Ромашка)"
    );
    eq(totals.upgrade.count, 70, "улучшений");
    eq(totals.upgrade.sum, 5090, "сумма улучшений");
    eq(totals.treat.count, 8, "лакомств");
    eq(totals.treat.sum, 350, "сумма лакомств");
    eq(totals.decor.count, 9, "декора");
    eq(totals.decor.sum, 610, "сумма декора");
    eq(totals.animal_upgrade.count, 12, "улучшений животных");
    eq(totals.animal_upgrade.sum, 680, "сумма улучшений животных");
    eq(3850 + 5090 + 350 + 610 + 680, 10580, "3850+5090+350+610+680");

    var romashka = C.getCatalogById("sheep_romashka");
    eq(romashka.gifted, 1, "Ромашка подарена");
    eq(romashka.price * (romashka.limit - romashka.gifted), 350, "покупных овечек 5×7=350");

    var summary = C.getCatalogSummary();
    eq(summary.totalCount, 116);
    eq(summary.totalSum, 10580);
    eq(summary.totalHeads, 50);
    eq(summary.purchasableHeads, 49);
    eq(summary.byKind.animal.sum, 3850);
    eq(summary.byKind.upgrade.sum, 5090);
    eq(summary.byKind.treat.sum, 350);
    eq(summary.byKind.decor.sum, 610);
    eq(summary.byKind.animal_upgrade.count, 12);
    eq(summary.byKind.animal_upgrade.sum, 680);
    eq(summary.prizes, 9);
  });

  reg("M2-D: поля товаров, уники id, цены, лимиты, редкость, спрайты", function () {
    var C = F.Content;
    var cat = C.catalog;
    var seen = {};
    var allowedOpens = { start: 1, first_animal: 1, n1: 1, n2: 1, n3: 1, a: 1, b: 1, c: 1, d: 1, e: 1 };
    var rarityBands = { "обычная": [30, 60], "тёплая": [70, 120], "золотая": [130, 250] };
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
        eq(it.sprite, "item/" + it.id, "у лакомства " + it.id + " есть спрайт");
      } else if (it.kind === "animal_upgrade") {
        eq(it.limit, 1, "улучшение животного " + it.id + " лимит 1");
        eq(it.zoneId, "farm", "улучшение животного " + it.id + " в разделе farm");
        eq(it.opensAfter, "first_animal", "улучшение животного " + it.id + " после первого животного");
        eq(it.sprite, "item/" + it.id, "у улучшения животного " + it.id + " есть спрайт");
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
    // Спрайты: у приоритетных товаров (лакомства, декор, для животных) и животных — свои ключи; у улучшений построек — null (В6 приоритет)
    for (var k = 0; k < cat.items.length; k++) {
      var sk = cat.items[k];
      if (sk.kind === "treat" || sk.kind === "decor" || sk.kind === "animal_upgrade") eq(sk.sprite, "item/" + sk.id, "спрайт приоритетного товара " + sk.id);
      else if (sk.kind === "animal") assert(typeof sk.sprite === "string" && sk.sprite.length > 3, "спрайт животного " + sk.id);
      else if (sk.kind === "upgrade") {
        if (sk.id === "feeder") eq(sk.sprite, "pen/feeder", "спрайт кормушки");
        else if (sk.id === "drinker") eq(sk.sprite, "pen/drinker", "спрайт поилки");
        else eq(sk.sprite, null, "улучшение построек без спрайта (отложено): " + sk.id);
      }
    }
    eq(cat.items.filter(function (x) { return x.sprite; }).length, 29 + 17 + 2, "спрайты: 29 приоритетных + 17 животных + feeder/drinker");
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
    eq(sum, 3850, "3850 монет за всех животных");
    eq(heads, 50, "50 голов с Ромашкой");
    eq(byId.sheep_romashka.gifted, 1, "1 Ромашка подарена");
    // животных из закрытых разделов e нет в открытых зонах без раздела e: кролик в саду
    eq(byId.rabbit.zoneId, "garden");
    eq(byId.rabbit.opensAfter, "c");
  });

  reg("M2-D: улучшения по 13 зонам — 70 позиций / 5090 монет, актуальные названия R5 FIX", function () {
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
    eq(total, 5090, "сумма 70 улучшений");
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
    eq(names["Лодка-плоскодонка"].price, 100);
    eq(names["Раскраска «Солнышко»"].zoneId, "tractor");
    eq(names["Раскраска «Солнышко»"].price, 100);
    eq(names["Яблоня «Антоновка»"].zoneId, "garden");
    eq(names["Яблоня «Антоновка»"].price, 80);
    eq(names["Праздничная арка"].price, 100);
    eq(names["Новое пугало в шляпе (замена старого)"].price, 50);
  });

  reg("M2-D: лакомства (8/350) и декор (9/610) — лимиты и открытие", function () {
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
    eq(tSum, 350, "350 монет за лакомства");
    eq(firstAnimal, 7, "7 лакомств после первого животного");
    eq(C.getCatalogById("treat_gingerbread").opensAfter, "d", "медовые пряники после раздела d");
    eq(C.getCatalogById("treat_gingerbread").price, 50);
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
    eq(dSum, 610, "610 монета за декор");
    deepEq(dOpens, { n1: 3, n2: 3, n3: 1, b: 1, a: 1 }, "открытие декора по разделам");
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

  reg("M2-D: разделы n1–f — все доступны, призы и зоны по новому порядку", function () {
    var C = F.Content;
    var sections = C.sections;
    eq(sections.length, 9, "9 разделов");
    var expected = [
      { id: "n1", available: true, prizeId: "prize_veterok", prizeName: "Петушок-флюгер «Ветерок»", zone: "coop", zones: ["coop", "field"] },
      { id: "n2", available: true, prizeId: "prize_samovar", prizeName: "Самовар с баранками", zone: "home", zones: ["pond"] },
      { id: "n3", available: true, prizeId: "prize_skvorechnik", prizeName: "Скворечник-теремок", zone: "field", zones: ["ambarn", "cowshed"] },
      { id: "b", available: true, prizeId: "prize_svetlyachok", prizeName: "Лодочка-фонарщик «Светлячок»", zone: "pond", zones: ["tractor"] },
      { id: "a", available: true, prizeId: "prize_podkova", prizeName: "Золотая подкова «Умница»", zone: "stable", zones: ["stable", "doghouse"] },
      { id: "c", available: true, prizeId: "prize_garmon", prizeName: "Гармонь-трёхрядка", zone: "home", zones: ["garden"] },
      { id: "d", available: true, prizeId: "prize_yablonya", prizeName: "Яблоня-сотня", zone: "garden", zones: ["apiary"] },
      { id: "e", available: true, prizeId: "prize_shar", prizeName: "Воздушный шар «Герасим и Пират»", zone: "home", zones: [] },
      { id: "f", available: true, prizeId: "prize_pryanik", prizeName: "Пряничный домик", zone: "home", zones: [] }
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
      var prizeInCatalog = C.getPrizeById(sec.prize.id);
      assert(prizeInCatalog, "приз " + sec.prize.id + " в витрине каталога");
      eq(prizeInCatalog.name, exp.prizeName, "имя приза в витрине " + exp.id);
      eq(prizeInCatalog.sectionId, exp.id, "sectionId приза " + exp.id);
    }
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
    sections.forEach(function (s) {
      s.opensZones.forEach(function (z) {
        assert(C.getZone(z), "зона раздела " + s.id + " есть в каталоге: " + z);
      });
      assert(C.getZone(s.prize.zone), "зона приза " + s.id + " есть в каталоге");
    });
    assert(C.catalog.prizes.length === 9, "9 призов в витрине");
    assert(C.getPrizeById("prize_pryanik").sectionId === "f", "Пряничный домик — f");
    assert(C.getPrizeById("prize_pryanik").zoneId === "home", "Пряничный домик — home");
    var text = JSON.stringify(sections) + JSON.stringify(C.catalog);
    assert(text.indexOf("korovnik") === -1, "нет старого id korovnik");
    assert(text.indexOf("saray") === -1, "нет старого id saray");
    assert(text.indexOf("dogyard") === -1, "нет старого id dogyard");
  });

  reg("M2-D: цепочка n1→n2→n3→b→a, призы и зоны один раз; f доступен всегда", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    assert(F.Progress.isSectionUnlocked(s, "n1"), "n1 открыт сразу");
    assert(F.Progress.isSectionUnlocked(s, "f"), "f открыт всегда");
    assert(!F.Progress.isSectionUnlocked(s, "n2"), "n2 закрыт на старте");
    assert(!F.Progress.isSectionUnlocked(s, "n3") && !F.Progress.isSectionUnlocked(s, "b") && !F.Progress.isSectionUnlocked(s, "a"), "n3/b/a закрыты");
    assert(!F.Progress.isSectionUnlocked(s, "c") && !F.Progress.isSectionUnlocked(s, "d") && !F.Progress.isSectionUnlocked(s, "e"), "c/d/e закрыты");

    var lastN1 = completeSection(s, "n1", now);
    eq(lastN1.sectionCompleted, true, "n1 завершён");
    assert(lastN1.prize && lastN1.prize.id === "prize_veterok", "приз n1 — Ветерок");
    deepEq(lastN1.unlockedZones, ["coop", "field"], "зоны n1");
    assert(F.Progress.isSectionUnlocked(s, "n2"), "n2 открылся после n1");
    assert(!F.Progress.isSectionUnlocked(s, "n3"), "n3 ещё закрыт");
    var repN1 = F.Progress.completeExercise(s, "n1-25", false, now + 1);
    eq(repN1.prize, null, "повтор n1-25 не выдаёт приз");
    deepEq(repN1.unlockedZones, [], "повтор n1-25 не открывает зоны");
    eq(s.prizes.length, 1, "призов после n1 — 1");

    var lastN2 = completeSection(s, "n2", now + 2);
    assert(lastN2.prize && lastN2.prize.id === "prize_samovar", "приз n2 — Самовар");
    deepEq(lastN2.unlockedZones, ["pond"], "зоны n2");
    assert(F.Progress.isSectionUnlocked(s, "n3"), "n3 открылся после n2");
    eq(F.Progress.isSectionUnlocked(s, "b"), false, "b закрыт");
    eq(s.prizes.length, 2, "призов после n2 — 2");

    var lastN3 = completeSection(s, "n3", now + 3);
    assert(lastN3.prize && lastN3.prize.id === "prize_skvorechnik", "приз n3 — Скворечник");
    deepEq(lastN3.unlockedZones, ["ambarn", "cowshed"], "зоны n3");
    assert(F.Progress.isSectionUnlocked(s, "b"), "b открылся после n3");
    eq(s.prizes.length, 3, "призов после n3 — 3");

    eq(F.Progress.completeExercise(s, "c-26", true, now + 4).reason, "unknown", "c-26 не из каталога");
    eq(F.Progress.completeExercise(s, "c-00", true, now + 5).reason, "unknown", "c-00 отклонено");

    var lastB = completeSection(s, "b", now + 6);
    assert(lastB.prize && lastB.prize.id === "prize_svetlyachok", "приз b — Светлячок");
    deepEq(lastB.unlockedZones, ["tractor"], "зоны b");
    assert(F.Progress.isSectionUnlocked(s, "a"), "a открылся после b");
    var repB = F.Progress.completeExercise(s, "b-25", false, now + 7);
    eq(repB.prize, null, "повтор b-25 не выдаёт приз");
    deepEq(repB.unlockedZones, [], "повтор b-25 не открывает зоны");
    eq(repB.sectionCompleted, false, "повтор b-25 не завершает раздел");
    eq(s.prizes.length, 4, "призов после b — 4");

    var lastA = completeSection(s, "a", now + 8);
    assert(lastA.prize && lastA.prize.id === "prize_podkova", "приз a — Золотая подкова");
    deepEq(lastA.unlockedZones, ["stable", "doghouse"], "зоны a");
    assert(F.Progress.isSectionUnlocked(s, "c"), "c открылся после a");
    eq(s.prizes.length, 5, "призов после a — 5");
    deepEq(s.prizes, ["prize_veterok", "prize_samovar", "prize_skvorechnik", "prize_svetlyachok", "prize_podkova"], "призы n1..a");
    deepEq(s.unlockedZones, [
      "home", "pen", "well", "coop", "field", "pond", "ambarn",
      "cowshed", "tractor", "stable", "doghouse"
    ], "11 открытых зон после n1..a");
    var repA = F.Progress.completeExercise(s, "a-25", false, now + 9);
    eq(repA.prize, null, "повтор a-25 не выдаёт приз");
    deepEq(repA.unlockedZones, [], "повтор a-25 не открывает зоны");
    eq(s.prizes.length, 5, "призов по-прежнему 5");
    eq(F.Economy.balance(s), 2500, "5 разделов по 500 = 2500 монет");
    var v = F.Economy.verify(s);
    assert(v.ok, "verify после n1..a: " + v.errors.join("; "));
    eq(F.Progress.getPrize("c").id, "prize_garmon", "getPrize(c)");
    eq(F.Progress.getPrize("d").id, "prize_yablonya", "getPrize(d)");
  });

  reg("M2-D: доступность товаров — зоны, разделы, первое животное", function () {
    var C = F.Content;
    var s = fresh();
    var now = day(2026, 12, 30);
    assert(C.isItemAvailable(s, "feeder"), "кормушка в открытом загоне");
    assert(C.isItemAvailable(s, "sheep_ram"), "барашек в открытом загоне");
    assert(!C.isItemAvailable(s, "chick"), "цыплёнок закрыт до раздела n1");
    assert(C.isItemAvailable(s, "treat_carrots"), "лакомство после первого животного (Ромашка есть)");
    assert(!C.isItemAvailable(s, "treat_gingerbread"), "медовые пряники закрыты до пасеки (раздел d)");
    assert(!C.isItemAvailable(s, "decor_flags"), "флажки закрыты до раздела n1");
    assert(!C.isItemAvailable(s, "calf"), "телёнок закрыт до раздела n3");
    assert(!C.isItemAvailable("sheep_ram"), "без состояния недоступно");
    assert(!C.isItemAvailable(s, "нет-такого"), "неизвестный товар недоступен");

    completeSection(s, "n1", now);
    assert(C.isItemAvailable(s, "chick"), "цыплёнок открылся после n1");
    assert(C.isItemAvailable(s, "decor_flags"), "флажки открылись после n1");
    assert(C.isItemAvailable(s, "decor_meadow"), "ромашковая поляна открылась после n1");
    assert(!C.isItemAvailable(s, "decor_flowercart"), "телега с цветами ждёт n2");
    assert(!C.isItemAvailable(s, "duck"), "уточка ждёт n2");
    assert(!C.isItemAvailable(s, "calf"), "телёнок ждёт n3");

    completeSection(s, "n2", now + 1);
    assert(C.isItemAvailable(s, "duck"), "уточка открылась после n2");
    assert(C.isItemAvailable(s, "decor_flowercart"), "телега с цветами открылась после n2");
    assert(C.isItemAvailable(s, "decor_fireflies"), "светлячки открылись вместе с прудом (n2)");
    assert(!C.isItemAvailable(s, "hamster"), "хомяк ждёт n3");
    assert(!C.isItemAvailable(s, "calf"), "телёнок всё ещё ждёт n3");
    assert(!C.isItemAvailable(s, "pony"), "пони ждёт a");

    completeSection(s, "n3", now + 2);
    assert(C.isItemAvailable(s, "hamster"), "хомяк открылся после n3");
    assert(C.isItemAvailable(s, "calf"), "телёнок открылся после n3");
    assert(C.isItemAvailable(s, "cow_zorka"), "Зорька открылась после n3");
    assert(C.isItemAvailable(s, "decor_sundial"), "солнечные часы открылись после n3");
    assert(!C.isItemAvailable(s, "tractor_trailer"), "прицеп ждёт b");
    assert(!C.isItemAvailable(s, "pony"), "пони ждёт a");

    completeSection(s, "b", now + 3);
    assert(C.isItemAvailable(s, "tractor_trailer"), "прицеп открылся после b");
    assert(!C.isItemAvailable(s, "pony"), "пони всё ещё ждёт a");
    assert(!C.isItemAvailable(s, "rabbit"), "кролик ждёт раздел c");
    assert(!C.isItemAvailable(s, "garden_apple"), "сад ждёт раздел c");
    assert(!C.isItemAvailable(s, "decor_arch"), "праздничная арка ждёт раздел a");
    assert(!C.isItemAvailable(s, "treat_gingerbread"), "медовые пряники ждут раздел d");

    completeSection(s, "a", now + 4);
    assert(C.isItemAvailable(s, "pony"), "пони открылся после a");
    assert(C.isItemAvailable(s, "stable_saddle"), "седло открылось после a");
    assert(C.isItemAvailable(s, "doghouse_teremok"), "будка-теремок открылась после a");
    assert(C.isItemAvailable(s, "decor_arch"), "праздничная арка открылась после a");
    assert(!C.isItemAvailable(s, "rabbit"), "кролик ждёт раздел c");
    assert(!C.isItemAvailable(s, "garden_apple"), "сад ждёт раздел c");
    assert(!C.isItemAvailable(s, "treat_gingerbread"), "медовые пряники ждут раздел d");
    assert(F.Economy.verify(s).ok, "verify");
  });

  /* ---------- Покупки из новых зон ---------- */

  reg("M2-D: покупка товаров из новых зон после открытия — лимиты, нехватка, атомарность", function () {
    var s = fresh();
    var now = day(2026, 12, 30);
    completeSection(s, "n1", now);
    completeSection(s, "n2", now + 1);
    completeSection(s, "n3", now + 2);
    completeSection(s, "b", now + 3);
    eq(F.Economy.balance(s), 2000, "n1+n2+n3+b по 500 = 2000 монет");
    // тратим 500 монет на дом и пруд, чтобы дальше проверить нехватку на велосипед
    buyOk(s, "home_swing", now);
    buyOk(s, "home_birdhouse", now);
    buyOk(s, "home_porch", now);
    buyOk(s, "home_lantern", now);
    buyOk(s, "home_geranium", now);
    buyOk(s, "pond_bridge", now);
    buyOk(s, "pond_fountain", now);
    eq(F.Economy.balance(s), 1500, "2000 − 500 = 1500 монет");
    var ledgerLengthBefore = s.ledger.length;

    // Покупки в новых зонах c (коровник, сарай)
    buyOk(s, "cowshed_manger", now);
    buyOk(s, "cowshed_drinker", now);
    buyOk(s, "cowshed_stall", now);
    buyOk(s, "cowshed_propeller", now);
    buyOk(s, "cowshed_milk", now);
    eq(F.Economy.balance(s), 1140, "улучшения коровника 360 монет");
    buyOk(s, "cow_zorka", now);
    buyOk(s, "cow_zorka", now);
    eq(F.Economy.balance(s), 780, "две Зорьки 360 монет");
    var zorka3 = F.Economy.canBuy(s, F.Content.getCatalogById("cow_zorka"));
    assert(!zorka3.ok && zorka3.reason === "limit", "Зорька сверх лимита 2 — limit");
    var zorka3b = F.Economy.buy(s, F.Content.getCatalogById("cow_zorka"), now);
    assert(!zorka3b.ok && zorka3b.reason === "limit", "buy Зорька сверх лимита — limit");
    eq(F.Economy.ownedCount(s, "cow_zorka"), 2, "Зорёк ровно 2");
    buyOk(s, "cow_nochka", now);
    eq(F.Economy.balance(s), 600, "Ночка 180 монет");
    buyOk(s, "calf", now);
    buyOk(s, "calf", now);
    eq(F.Economy.balance(s), 360, "два телёнка 240 монет");
    var calfLedger = s.ledger.length;
    var calf3 = F.Economy.buy(s, F.Content.getCatalogById("calf"), now);
    assert(!calf3.ok && calf3.reason === "limit", "телёнок сверх лимита 2 — limit");
    eq(F.Economy.ownedCount(s, "calf"), 2, "телят ровно 2");
    eq(s.ledger.length, calfLedger, "журнал не вырос при лимите");

    // Трактор: 4 покупки оставляют 70 монет
    buyOk(s, "tractor_trailer", now);
    buyOk(s, "tractor_headlights", now);
    buyOk(s, "tractor_wash", now);
    buyOk(s, "tractor_toolbox", now);
    eq(F.Economy.balance(s), 70, "после покупок в сарае осталось 70 монет");
    var bike = F.Content.getCatalogById("tractor_bike");
    eq(bike.price, 80, "велосипед стоит 80");
    var canBike = F.Economy.canBuy(s, bike);
    assert(!canBike.ok && canBike.reason === "coins", "нехватка на велосипед — coins");
    eq(canBike.missing, 10, "не хватает 10 монеток");
    var ledgerBeforeFail = s.ledger.length;
    var bikeRes = F.Economy.buy(s, bike, now);
    assert(!bikeRes.ok && bikeRes.reason === "coins" && bikeRes.missing === 10, "buy возвращает нехватку 10");
    eq(s.owned.tractor_bike, undefined, "товар не добавлен при нехватке");
    eq(s.ledger.length, ledgerBeforeFail, "журнал не изменился при нехватке");
    eq(F.Economy.balance(s), 70, "баланс не изменился при нехватке");
    assert(F.Economy.verify(s).ok, "verify после покупок и нехватки: " + F.Economy.verify(s).errors.join("; "));

    // Лакомство на полочку: лимит 1
    var treatCard = F.Content.getCatalogById("treat_carrots");
    assert(F.Content.isItemAvailable(s, treatCard), "лакомство доступно");
    buyOk(s, "treat_carrots", now);
    eq(F.Economy.balance(s), 30, "связка морковок 40 монет");
    var treat2 = F.Economy.buy(s, treatCard, now);
    assert(!treat2.ok && treat2.reason === "limit", "второе лакомство — limit");
    eq(F.Economy.ownedCount(s, "treat_carrots"), 1, "лакомство куплено один раз");

    // После раздела a открывается конюшня — пони покупаются до лимита 2
    completeSection(s, "a", now + 10);
    assert(F.Content.isItemAvailable(s, "pony"), "пони доступен после a");
    eq(F.Economy.balance(s), 530, "30 + 500 за a = 530");
    buyOk(s, "pony", now + 11);
    buyOk(s, "pony", now + 11);
    eq(F.Economy.ownedCount(s, "pony"), 2, "пони ровно 2");
    var pony3 = F.Economy.buy(s, F.Content.getCatalogById("pony"), now + 11);
    assert(!pony3.ok && pony3.reason === "limit", "пони сверх лимита 2 — limit");
    eq(F.Economy.balance(s), 230, "530 − 300 = 230");
    assert(F.Economy.verify(s).ok, "итоговый verify: " + F.Economy.verify(s).errors.join("; "));
    assert(ledgerLengthBefore < s.ledger.length, "покупки в журнале");
  });

  /* ---------- Экспорт / импорт ---------- */

  reg("M2-D: export/import с новыми зонами, призами и товарами проходит", function () {
    F.Storage.reset();
    var s = fresh();
    var now = day(2026, 12, 30);
    completeSection(s, "n1", now);
    completeSection(s, "n2", now + 1);
    completeSection(s, "n3", now + 2);
    completeSection(s, "b", now + 3);
    completeSection(s, "a", now + 4);
    eq(F.Economy.balance(s), 2500, "2500 монет за n1..a");
    buyOk(s, "calf", now + 4);
    buyOk(s, "cow_zorka", now + 4);
    buyOk(s, "pony", now + 4);
    buyOk(s, "stable_saddle", now + 4);
    buyOk(s, "tractor_trailer", now + 4);
    buyOk(s, "treat_carrots", now + 4);
    buyOk(s, "decor_flags", now + 4);
    eq(F.Economy.balance(s), 1750, "2500 − 750 = 1750");
    s.placement.cowshed = { "calf#1": { itemId: "calf", x: 0.4, y: 0.5, slotId: "calf_1" } };
    s.placement.stable = { "pony#1": { itemId: "pony", x: 0.6, y: 0.4, slotId: null } };

    var text = F.Storage.exportJSON(s);
    var imported = F.Storage.importJSON(text);
    assert(imported !== s && imported.ledger !== s.ledger, "импорт создаёт независимую копию");
    eq(Object.keys(imported.completed).length, 125, "125 упражнений n1..a");
    deepEq(imported.prizes, ["prize_veterok", "prize_samovar", "prize_skvorechnik", "prize_svetlyachok", "prize_podkova"], "5 призов импортированы");
    deepEq(imported.unlockedZones, [
      "home", "pen", "well", "coop", "field", "pond", "ambarn",
      "cowshed", "tractor", "stable", "doghouse"
    ], "11 зон импортированы");
    eq(imported.coins, 1750, "баланс импортирован");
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
    eq(imported.completed["b-01"].firstTry, true, "b-01 в импорте");
    eq(imported.completed["a-25"].firstTry, true, "a-25 в импорте");
    var v = F.Economy.verify(imported);
    assert(v.ok, "verify импорта: " + v.errors.join("; "));

    // sanitize сохраняет новые зоны/призы/товары
    var clean = F.Storage.sanitize(s);
    deepEq(clean.prizes, imported.prizes, "sanitize сохраняет призы");
    deepEq(clean.unlockedZones, imported.unlockedZones, "sanitize сохраняет зоны");
    eq(clean.owned.pony, 1, "sanitize сохраняет товар новой зоны");
    eq(clean.completed["b-01"].firstTry, true, "sanitize сохраняет b-01");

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
    badEx.completed["a-26"] = { firstTry: true, attempts: 1, completedAt: now };
    var caughtEx = false;
    try { F.Storage.importJSON(JSON.stringify(badEx)); } catch (e) { caughtEx = /неизвестное упражнение/i.test(e.message); }
    assert(caughtEx, "a-26 отклоняется");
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
    eq(C.getCatalogById("cow_zorka").price, 180, "getCatalogById(cow_zorka)");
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
