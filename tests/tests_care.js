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

  function fresh(owned) {
    var st;
    if (F.Storage && typeof F.Storage.defaultState === "function") {
      st = F.Storage.defaultState();
    } else {
      st = {
        schemaVersion: 1,
        contentVersion: "m3",
        updatedAt: 0,
        coins: 0,
        ledger: [],
        completed: {},
        prizes: [],
        unlockedZones: ["home", "pen", "well"],
        owned: { "sheep_romashka": 1, "feeder": 0, "drinker": 0 },
        placement: { pen: {} },
        series: null,
        daily: { giftDate: "", giftAmount: 0, walkDate: "", walkEarned: 0 },
        settings: { sound: true, voice: true, reducedMotion: false, noDanger: false },
        diagnostics: []
      };
    }
    if (owned) {
      var copy = {};
      for (var k in owned) {
        if (Object.prototype.hasOwnProperty.call(owned, k)) copy[k] = owned[k];
      }
      st.owned = copy;
    }
    return st;
  }

  var GUILT_RE = /голод|виноват|вина\b|забыл|стыд|плох|наказ|проигр|опоздал|груст|расстро/i;

  function assertKindText(text, where) {
    assert(typeof text === "string" && text.length > 0, where + ": текст должен быть непустой строкой");
    assert(!GUILT_RE.test(text), where + ": недобрый текст: " + text);
  }

  var EXPECTED_MECHANICS = [
    "tap_feed", "bring_feed", "pour_water", "harvest", "portion_trough", "feed_after_task",
    "fullness_no_hunger", "animals_thank", "grow_gifts", "mini_pour_grain", "mini_fetch_water", "mini_pull_carrot"
  ];

  var EXPECTED_UPGRADES = {
    animal_bell: { name: "Колокольчик-медальон", price: 60 },
    animal_bow: { name: "Бантик-бабочка", price: 50 },
    animal_blanket: { name: "Тёплая попона", price: 80 },
    animal_hat: { name: "Соломенная шляпка", price: 70 },
    animal_scarf: { name: "Шарф в клеточку", price: 50 },
    animal_lunch: { name: "Сытный обед", price: 60 },
    animal_bedding: { name: "Мягкая подстилка", price: 80 },
    animal_ball: { name: "Мяч-игрушка", price: 50 },
    animal_brush: { name: "Расчёска-щёточка", price: 40 },
    animal_cookie: { name: "Пряник-лакомство", price: 40 },
    animal_ribbon: { name: "Ленточка-бантик", price: 40 },
    animal_raincoat: { name: "Попона-дождевик", price: 60 }
  };

  var ALL_ZONES = ["home", "pen", "well", "coop", "field", "pond", "ambarn", "cowshed", "tractor", "stable", "doghouse", "garden", "apiary"];
  var ALL_ANIMALS = ["sheep_romashka", "sheep_ram", "goat", "chick", "hen", "rooster", "goldfish", "carp", "duck", "goose", "hamster", "calf", "cow_zorka", "cow_nochka", "pony", "horse_raduga", "rabbit"];

  function hasAll(arr, allowed) {
    if (!Array.isArray(arr) || !arr.length) return false;
    for (var i = 0; i < arr.length; i++) {
      if (allowed.indexOf(arr[i]) === -1) return false;
    }
    return true;
  }

  function keySet(obj) {
    var keys = [];
    for (var k in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, k)) keys.push(k);
    }
    keys.sort();
    return keys;
  }

  reg("Care: есть F.Care и 12 механик каталога с обязательными полями", function () {
    assert(F.Care && typeof F.Care === "object", "F.Care должен быть объектом");
    assert(Array.isArray(F.Care.CATALOG), "F.Care.CATALOG — массив");
    eq(F.Care.CATALOG.length, 12, "ровно 12 механик");
    assert(Array.isArray(F.Care.MECHANICS), "F.Care.MECHANICS — массив");
    eq(F.Care.MECHANICS.length, 12, "MECHANICS — 12");
    assert(Array.isArray(F.Care.mechanics), "F.Care.mechanics — массив");
    eq(F.Care.mechanics.length, 12, "mechanics — 12");
    var kinds = { minigame: 1, step: 1, state: 1, reaction: 1 };
    var seen = {};
    for (var i = 0; i < F.Care.CATALOG.length; i++) {
      var m = F.Care.CATALOG[i];
      assert(m && typeof m === "object", "механика — объект");
      assert(typeof m.id === "string" && m.id, "id механики");
      assert(seen[m.id] !== 1, "повтор id механики: " + m.id);
      seen[m.id] = 1;
      assert(EXPECTED_MECHANICS.indexOf(m.id) !== -1, "неизвестный id механики: " + m.id);
      assert(typeof m.name === "string" && m.name.length > 2, "name у " + m.id);
      assert(typeof m.desc === "string" && m.desc.length > 10, "desc у " + m.id);
      assert(Array.isArray(m.zones) && m.zones.length > 0, "zones у " + m.id);
      assert(hasAll(m.zones, ALL_ZONES), "зоны " + m.id + " из списка 13 зон");
      assert(Array.isArray(m.animals) && m.animals.length > 0, "animals у " + m.id);
      assert(hasAll(m.animals, ALL_ANIMALS), "животные " + m.id + " из каталога");
      assert(kinds[m.kind] === 1, "kind у " + m.id + ": " + m.kind);
      eq(typeof m.minigame, "boolean", "minigame у " + m.id);
      eq(m.minigame, m.kind === "minigame", "minigame согласован с kind у " + m.id);
      eq(m.later, true, "флаг «Позже» у " + m.id);
      eq(m.noPenalty, true, "флаг «без штрафа» у " + m.id);
    }
    for (var j = 0; j < EXPECTED_MECHANICS.length; j++) {
      assert(seen[EXPECTED_MECHANICS[j]] === 1, "не хватает механики " + EXPECTED_MECHANICS[j]);
    }
    assert(F.Care.MECHANICS === F.Care.CATALOG, "MECHANICS и CATALOG — один каталог");
    assert(F.Care.mechanics === F.Care.CATALOG, "mechanics — алиас CATALOG");
  });

  reg("Care: 4 мини-игры, 4 пошаговых, состояния и реакции", function () {
    var minigames = [];
    var steps = [];
    var rest = [];
    for (var i = 0; i < F.Care.CATALOG.length; i++) {
      var m = F.Care.CATALOG[i];
      if (m.kind === "minigame") minigames.push(m.id);
      else if (m.kind === "step") steps.push(m.id);
      else rest.push(m.id);
    }
    deepEq(minigames.sort(), ["mini_fetch_water", "mini_pour_grain", "mini_pull_carrot", "tap_feed"], "мини-игры");
    deepEq(steps.sort(), ["bring_feed", "harvest", "portion_trough", "pour_water"], "пошаговые");
    deepEq(rest.sort(), ["animals_thank", "feed_after_task", "fullness_no_hunger", "grow_gifts"], "состояния и реакции");
  });

  reg("Care: тексты механик без упрёков и голода", function () {
    for (var i = 0; i < F.Care.CATALOG.length; i++) {
      var m = F.Care.CATALOG[i];
      assertKindText(m.name, "name " + m.id);
      assertKindText(m.desc, "desc " + m.id);
      if (Array.isArray(m.steps)) {
        for (var j = 0; j < m.steps.length; j++) assertKindText(m.steps[j], "шаг " + m.id);
      }
    }
  });

  reg("Care: getMechanic находит механику и возвращает null для чужого id", function () {
    eq(F.Care.getMechanic("tap_feed").name, "Покормить тапом");
    eq(F.Care.getMechanic("mini_fetch_water").kind, "minigame");
    eq(F.Care.getMechanic("grow_gifts").kind, "reaction");
    eq(F.Care.getMechanic("нет-такого"), null);
    eq(F.Care.getMechanic(null), null);
    eq(F.Care.getMechanic(123), null);
  });

  reg("Care: listAnimalUpgrades — 12 товаров с id/ценами из контракта, сумма 680", function () {
    var list = F.Care.listAnimalUpgrades();
    eq(list.length, 12, "12 улучшений животных");
    var sum = 0;
    var seen = {};
    for (var i = 0; i < list.length; i++) {
      var u = list[i];
      assert(EXPECTED_UPGRADES[u.id], "неизвестный id: " + u.id);
      seen[u.id] = 1;
      eq(u.name, EXPECTED_UPGRADES[u.id].name, "имя " + u.id);
      eq(u.price, EXPECTED_UPGRADES[u.id].price, "цена " + u.id);
      eq(typeof u.accessory, "boolean", "флаг accessory у " + u.id);
      eq(u.kind, "animal_upgrade", "kind у " + u.id);
      sum += u.price;
    }
    eq(sum, 680, "сумма цен animal_*");
    for (var id in EXPECTED_UPGRADES) {
      if (Object.prototype.hasOwnProperty.call(EXPECTED_UPGRADES, id)) assert(seen[id] === 1, "нет товара " + id);
    }
    // копия не мутирует внутренний список
    list[0].price = 999;
    eq(F.Care.listAnimalUpgrades()[0].price, EXPECTED_UPGRADES[list[0].id].price, "внутренний список защищён от правок");
  });

  reg("Care: listAnimalUpgrades синхронизируется с каталогом, если он доступен", function () {
    var C = F.Content;
    if (!C || typeof C.getCatalogById !== "function") return;
    var item = C.getCatalogById("animal_bell");
    if (!item || item.id !== "animal_bell") return; // M3-B ещё не добавил товары — проверять нечего
    var list = F.Care.listAnimalUpgrades();
    var bell = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === "animal_bell") bell = list[i];
    assert(bell, "колокольчик в списке");
    eq(bell.name, item.name, "имя из каталога");
    eq(bell.price, item.price, "цена из каталога");
  });

  reg("Care.ensure: отсутствующий и битый care не бросает и создаётся", function () {
    var st = fresh();
    delete st.care;
    assert(st.care === undefined, "у старого состояния без care поля нет");
    var care = F.Care.ensure(st);
    assert(care && typeof care === "object" && !Array.isArray(care), "ensure создал объект care");
    eq(Object.keys(st.care).length, 0, "care пуст");

    var badValues = [null, "строка", 42, [], true];
    for (var i = 0; i < badValues.length; i++) {
      var s = fresh();
      s.care = badValues[i];
      F.Care.ensure(s);
      assert(s.care && typeof s.care === "object" && !Array.isArray(s.care), "битый care исправлен на объект");
    }
    eq(F.Care.ensure(null), null, "ensure(null) не бросает");
    eq(F.Care.ensure(undefined), null, "ensure(undefined) не бросает");
    eq(F.Care.ensure("x"), null, "ensure(строка) не бросает");
  });

  reg("Care.ensure: нормализует битые записи животных", function () {
    var st = fresh();
    st.care = {
      sheep_romashka: { feedings: -5, stage: 99, cards: -3, accessory: 123, lastFedAt: "вчера", lastEvents: "нет", лишнее: true },
      goat: { feedings: "abc", stage: "7", cards: NaN, accessory: "animal_unknown", lastFedAt: -10 },
      hen: { feedings: 7, stage: null, cards: null, accessory: "animal_bell", lastFedAt: 1000, lastEvents: ["e1", 5, "e1", "e2"] },
      broken: "не объект",
      "__proto__": { feedings: 5 }
    };
    F.Care.ensure(st);
    var r = st.care.sheep_romashka;
    eq(r.feedings, 0, "отрицательные кормления → 0");
    assert(r.stage === 0 || r.stage === 1 || r.stage === 2, "stage из 0/1/2");
    eq(r.cards, 0, "отрицательные карточки → 0");
    eq(r.accessory, null, "нестроковый аксессуар → null");
    eq(r.lastFedAt, 0, "битое время → 0");
    assert(Array.isArray(r.lastEvents), "lastEvents — массив");
    assert(r.лишнее === undefined, "лишнее поле убрано");
    var g = st.care.goat;
    eq(g.feedings, 0, "feedings строка-мусор → 0");
    assert(g.stage >= 0 && g.stage <= 2, "stage в диапазоне");
    eq(g.cards, 0, "cards NaN → 0");
    eq(g.accessory, null, "неизвестный аксессуар → null");
    eq(g.lastFedAt, 0, "отрицательное время → 0");
    var h = st.care.hen;
    eq(h.feedings, 7, "кормления сохранены");
    eq(h.cards, 2, "карточки досчитаны от кормлений");
    eq(h.stage, 2, "стадия досчитана от кормлений");
    eq(h.accessory, "animal_bell", "купленный известный аксессуар сохранён");
    deepEq(h.lastEvents, ["e1", "e2"], "lastEvents очищен от мусора и дублей");
    assert(st.care.broken && typeof st.care.broken === "object", "битая запись нормализована");
    eq(st.care.broken.feedings, 0, "битая запись — нули");
    assert(!Object.prototype.hasOwnProperty.call(st.care, "__proto__"), "опасный ключ удалён");
  });

  reg("Care.ensure: не меняет поля вне care и идемпотентен", function () {
    var st = fresh();
    var before = {};
    var keys = Object.keys(st);
    for (var i = 0; i < keys.length; i++) before[keys[i]] = JSON.stringify(st[keys[i]]);
    F.Care.ensure(st);
    F.Care.feed(st, "sheep_romashka", { eventId: "ens-1", now: 500 });
    var keysAfter = Object.keys(st);
    for (var j = 0; j < keysAfter.length; j++) {
      var k = keysAfter[j];
      if (k === "care") continue;
      assert(Object.prototype.hasOwnProperty.call(before, k), "появилось лишнее поле вне care: " + k);
      eq(JSON.stringify(st[k]), before[k], "поле вне care изменилось: " + k);
    }
    for (var m = 0; m < keys.length; m++) {
      assert(Object.prototype.hasOwnProperty.call(st, keys[m]), "пропало поле: " + keys[m]);
    }
    var snap = JSON.stringify(st.care);
    F.Care.ensure(st);
    F.Care.ensure(st);
    eq(JSON.stringify(st.care), snap, "повторный ensure ничего не меняет");
  });

  reg("Care.getAnimal: создаёт нормализованную запись и не бросает", function () {
    var st = fresh();
    var rec = F.Care.getAnimal(st, "sheep_romashka");
    eq(rec.feedings, 0, "по умолчанию 0 кормлений");
    eq(rec.stage, 0, "стадия 0");
    eq(rec.cards, 0, "карточки 0");
    eq(rec.accessory, null, "аксессуар null");
    eq(rec.lastFedAt, 0, "время 0");
    assert(Array.isArray(rec.lastEvents), "lastEvents — массив");
    assert(F.Care.getAnimal(st, "sheep_romashka") === rec, "повторно та же запись");
    var junk = F.Care.getAnimal(st, null);
    assert(junk && typeof junk === "object", "битый id не бросает");
    var danger = F.Care.getAnimal(st, "__proto__");
    assert(danger && typeof danger === "object", "опасный id не бросает");
    assert(!F.Care.getAnimal(null, "sheep_romashka").feedings, "без state не бросает");
  });

  reg("Care.isOwned / canFeed: только купленные животные, Ромашка в owned", function () {
    var st = fresh();
    eq(F.Care.isOwned(st, "sheep_romashka"), true, "Ромашка подарена");
    eq(F.Care.isOwned(st, "goat"), false, "козочка не куплена");
    eq(F.Care.canFeed(st, "sheep_romashka"), true, "Ромашку можно кормить");
    eq(F.Care.canFeed(st, "goat"), false, "козочку нельзя кормить до покупки");
    st.owned.goat = 1;
    eq(F.Care.isOwned(st, "goat"), true, "купленная козочка");
    eq(F.Care.canFeed(st, "goat"), true, "купленную козочку можно кормить");
    st.owned.goat = 0;
    eq(F.Care.isOwned(st, "goat"), false, "ноль в owned — не принадлежит");
    eq(F.Care.isOwned(st, null), false, "null id");
    eq(F.Care.isOwned({}, "sheep_romashka"), false, "без owned — не принадлежит");
    eq(F.Care.isOwned(null, "sheep_romashka"), false, "без state — не принадлежит");
  });

  reg("Care.feed: некупленное животное — отказ без изменений состояния", function () {
    var st = fresh();
    var before = JSON.stringify(st);
    var res = F.Care.feed(st, "goat", { eventId: "goat-1", now: 1000 });
    eq(res.ok, false, "отказ");
    eq(res.reason, "not_owned", "причина not_owned");
    eq(res.coinsAdded, 0, "монет 0");
    eq(JSON.stringify(st), before, "состояние не изменилось (care не создан)");
    var res2 = F.Care.feed(st, "не-зверь", {});
    eq(res2.ok, false, "неизвестное животное — отказ");
    eq(res2.reason, "not_owned", "причина not_owned");
    var res3 = F.Care.feed(null, "sheep_romashka", {});
    eq(res3.ok, false, "без состояния — отказ");
    eq(res3.coinsAdded, 0, "монет 0 при ошибке");
    eq(F.Care.feed(st, null, {}).ok, false, "null id — отказ");
  });

  reg("Care.feed: 12 кормлений — стадии 0→1→2, карточки 0→4, трюки и аксессуары на 3/6/9", function () {
    var st = fresh();
    var expectedMilestones = { 3: true, 6: true, 9: true, 12: true };
    for (var n = 1; n <= 12; n++) {
      var res = F.Care.feed(st, "sheep_romashka", { eventId: "f-" + n, now: 1000 + n });
      eq(res.ok, true, "кормление " + n + " прошло");
      eq(res.coinsAdded, 0, "монет 0 на шаге " + n);
      eq(res.feedings, n, "feedings на шаге " + n);
      eq(res.cards, Math.floor(n / 3), "cards на шаге " + n);
      eq(res.stage, Math.min(2, Math.floor(n / 3)), "stage на шаге " + n);
      eq(res.milestone, !!expectedMilestones[n], "milestone на шаге " + n);
      eq(res.cardUnlocked, !!expectedMilestones[n], "cardUnlocked на шаге " + n);
      if (n === 3) {
        eq(res.trick, "trick_bell", "трюк на 3-м");
        eq(res.trickName, "Колокольчик-трюк", "название трюка на 3-м");
        eq(res.accessoryUnlocked, "animal_bell", "аксессуар на 3-м");
      } else if (n === 6) {
        eq(res.trick, "trick_bow", "трюк на 6-м");
        eq(res.trickName, "Бантик-трюк", "название трюка на 6-м");
        eq(res.accessoryUnlocked, "animal_bow", "аксессуар на 6-м");
      } else if (n === 9) {
        eq(res.trick, null, "нового трюка на 9-м нет");
        eq(res.accessoryUnlocked, "animal_raincoat", "аксессуар на 9-м");
      } else if (n === 12) {
        eq(res.trick, null, "нового трюка на 12-м нет");
        eq(res.accessoryUnlocked, null, "нового аксессуара на 12-м нет");
      } else {
        eq(res.trick, null, "нет трюка на шаге " + n);
        eq(res.accessoryUnlocked, null, "нет аксессуара на шаге " + n);
      }
      var rec = F.Care.getAnimal(st, "sheep_romashka");
      eq(rec.feedings, n, "запись feedings на шаге " + n);
      eq(rec.stage, Math.min(2, Math.floor(n / 3)), "запись stage на шаге " + n);
      eq(rec.cards, Math.floor(n / 3), "запись cards на шаге " + n);
      eq(rec.lastFedAt, 1000 + n, "lastFedAt на шаге " + n);
    }
  });

  reg("Care.feed: milestone ровно на 3/6/9/12, без ложных срабатываний", function () {
    var st = fresh();
    var hits = [];
    for (var n = 1; n <= 14; n++) {
      var res = F.Care.feed(st, "sheep_romashka", { now: n });
      if (res.milestone) hits.push(n);
    }
    deepEq(hits, [3, 6, 9, 12], "кратные трём");
  });

  reg("Care.feed: монеты и ledger не меняются (0 монет за уход)", function () {
    var st = fresh();
    st.coins = 2;
    st.ledger = [{ id: "first:a-01", type: "first", amount: 2, ts: 100, date: "2026-12-30", exerciseId: "a-01", section: "a", firstTry: true }];
    var coinsBefore = st.coins;
    var ledgerBefore = JSON.stringify(st.ledger);
    var ecoBefore = (F.Economy && F.Economy.verify) ? F.Economy.verify(st).ok : null;
    for (var n = 1; n <= 12; n++) {
      var res = F.Care.feed(st, "sheep_romashka", { eventId: "money-" + n, now: 1000 + n });
      eq(res.coinsAdded, 0, "coinsAdded 0 на шаге " + n);
    }
    eq(st.coins, coinsBefore, "баланс монет не изменился");
    eq(JSON.stringify(st.ledger), ledgerBefore, "журнал ledger не изменился");
    if (F.Economy && F.Economy.verify) {
      eq(F.Economy.verify(st).ok, true, "экономика валидна после ухода");
      eq(F.Economy.verify(st).ok, ecoBefore, "статус экономики прежний");
    }
  });

  reg("Care.feed: добрые сообщения без упрёков, отличаются на рубеже", function () {
    var st = fresh();
    var normal = null;
    var milestone = null;
    for (var n = 1; n <= 3; n++) {
      var res = F.Care.feed(st, "sheep_romashka", { now: n });
      assertKindText(res.message, "сообщение на шаге " + n);
      if (n === 1) normal = res.message;
      if (n === 3) milestone = res.message;
    }
    assert(typeof normal === "string" && normal.length > 0, "обычное сообщение");
    assert(typeof milestone === "string" && milestone.length > 0, "праздничное сообщение");
    assert(normal !== milestone, "на рубеже сообщение другое");
    assert(/карточк/i.test(milestone), "на рубеже сказано про карточку");
  });

  reg("Care.feed: идемпотентность по eventId — повтор не увеличивает", function () {
    var st = fresh();
    var r1 = F.Care.feed(st, "sheep_romashka", { eventId: "ev-1", now: 100 });
    eq(r1.feedings, 1, "первое применение");
    var r2 = F.Care.feed(st, "sheep_romashka", { eventId: "ev-1", now: 200 });
    eq(r2.ok, true, "повтор ок");
    eq(r2.duplicate, true, "помечен duplicate");
    eq(r2.feedings, 1, "feedings не вырос");
    eq(F.Care.getAnimal(st, "sheep_romashka").feedings, 1, "запись не изменилась");
    eq(F.Care.getAnimal(st, "sheep_romashka").lastFedAt, 100, "время не перезаписано повтором");
    eq(r2.coinsAdded, 0, "монет 0");
    assertKindText(r2.message, "сообщение повтора");
    var r3 = F.Care.feed(st, "sheep_romashka", { eventId: "ev-2", now: 300 });
    eq(r3.feedings, 2, "новый eventId увеличивает");
  });

  reg("Care.feed: повтор eventId на рубеже не выдаёт карточку и трюк дважды", function () {
    var st = fresh();
    F.Care.feed(st, "sheep_romashka", { eventId: "m-1" });
    F.Care.feed(st, "sheep_romashka", { eventId: "m-2" });
    var r3 = F.Care.feed(st, "sheep_romashka", { eventId: "m-3" });
    eq(r3.feedings, 3, "третье кормление");
    eq(r3.milestone, true, "рубеж сработал");
    eq(r3.cards, 1, "карточка 1");
    var again = F.Care.feed(st, "sheep_romashka", { eventId: "m-3" });
    eq(again.duplicate, true, "повтор распознан");
    eq(again.feedings, 3, "feedings не вырос");
    eq(again.cards, 1, "карточек столько же");
    eq(again.milestone, false, "рубеж не повторяется");
    eq(again.cardUnlocked, false, "карточка не повторяется");
    eq(again.trick, null, "трюк не повторяется");
    eq(again.accessoryUnlocked, null, "аксессуар не повторяется");
    eq(F.Care.getAnimal(st, "sheep_romashka").cards, 1, "в записи 1 карточка");
  });

  reg("Care.feed: последние eventId хранятся до 20", function () {
    var st = fresh();
    for (var i = 1; i <= 25; i++) {
      F.Care.feed(st, "sheep_romashka", { eventId: "win-" + i, now: i });
    }
    var rec = F.Care.getAnimal(st, "sheep_romashka");
    eq(rec.feedings, 25, "25 кормлений");
    eq(rec.lastEvents.length, 20, "в истории 20 событий");
    eq(rec.lastEvents[0], "win-6", "самое старое из сохранённых");
    eq(rec.lastEvents[19], "win-25", "самое свежее");
    var dup = F.Care.feed(st, "sheep_romashka", { eventId: "win-25" });
    eq(dup.duplicate, true, "свежий повтор распознан");
    eq(dup.feedings, 25, "без увеличения");
    F.Care.ensure(st);
    eq(F.Care.getAnimal(st, "sheep_romashka").lastEvents.length, 20, "ensure не ломает историю");
  });

  reg("Care.feed: без eventId каждое кормление увеличивает", function () {
    var st = fresh();
    eq(F.Care.feed(st, "sheep_romashka", {}).feedings, 1);
    eq(F.Care.feed(st, "sheep_romashka", {}).feedings, 2);
    eq(F.Care.feed(st, "sheep_romashka").feedings, 3);
    eq(F.Care.getAnimal(st, "sheep_romashka").lastEvents.length, 0, "без eventId история не растёт");
  });

  reg("Care.feed: opts.portions прибавляет порции и обрабатывает рубежи", function () {
    var st = fresh();
    var r1 = F.Care.feed(st, "sheep_romashka", { portions: 2 });
    eq(r1.feedings, 2, "2 порции");
    eq(r1.cards, 0, "карточек 0");
    eq(r1.stage, 0, "стадия 0");
    eq(r1.milestone, false, "рубежа нет");
    var r2 = F.Care.feed(st, "sheep_romashka", { portions: 2 });
    eq(r2.feedings, 4, "стало 4");
    eq(r2.cards, 1, "карточка 1");
    eq(r2.stage, 1, "стадия 1");
    eq(r2.milestone, true, "рубеж перехода через 3");
    eq(r2.trick, "trick_bell", "трюк колокольчик");
    eq(r2.accessoryUnlocked, "animal_bell", "аксессуар колокольчик");
    eq(r2.coinsAdded, 0, "монет 0");
    var r3 = F.Care.feed(st, "sheep_romashka", { portions: -3 });
    eq(r3.feedings, 5, "отрицательные порции → 1");
    var r4 = F.Care.feed(st, "sheep_romashka", { portions: "abc" });
    eq(r4.feedings, 6, "мусорные порции → 1");
    eq(r4.milestone, true, "6-е кормление — рубеж");
    eq(r4.trick, "trick_bow", "трюк бантик");
    eq(r4.accessoryUnlocked, "animal_bow", "аксессуар бантик");
    var r5 = F.Care.feed(st, "sheep_romashka", { portions: 0 });
    eq(r5.feedings, 7, "нулевые порции → 1");
  });

  reg("Care.feed: большое количество порций пересекает несколько рубежей", function () {
    var st = fresh();
    var res = F.Care.feed(st, "sheep_romashka", { portions: 6 });
    eq(res.ok, true);
    eq(res.feedings, 6, "6 кормлений");
    eq(res.cards, 2, "2 карточки");
    eq(res.stage, 2, "взрослый");
    eq(res.milestone, true, "рубеж");
    eq(res.cardsUnlocked, 2, "пересечено 2 рубежа");
    deepEq(res.accessoriesUnlocked, ["animal_bell", "animal_bow"], "оба аксессуара");
    deepEq(res.tricksUnlocked, ["trick_bell", "trick_bow"], "оба трюка");
    eq(res.accessoryUnlocked, "animal_bow", "последний открытый аксессуар");
    eq(res.trick, "trick_bow", "последний открытый трюк");
    eq(res.coinsAdded, 0, "монет 0");
    assertKindText(res.message, "сообщение");
  });

  reg("Care.feed: несколько животных растут независимо", function () {
    var st = fresh({ sheep_romashka: 1, goat: 1 });
    for (var i = 0; i < 5; i++) F.Care.feed(st, "sheep_romashka", { eventId: "s-" + i });
    F.Care.feed(st, "goat", { eventId: "g-1", portions: 2 });
    var sheep = F.Care.getAnimal(st, "sheep_romashka");
    var goat = F.Care.getAnimal(st, "goat");
    eq(sheep.feedings, 5, "овца 5");
    eq(sheep.cards, 1, "овца cards 1");
    eq(sheep.stage, 1, "овца стадия 1");
    eq(goat.feedings, 2, "коза 2");
    eq(goat.cards, 0, "коза cards 0");
    eq(goat.stage, 0, "коза стадия 0");
    var r = F.Care.feed(st, "goat", { eventId: "g-2" });
    eq(r.feedings, 3, "коза 3");
    eq(r.milestone, true, "у козы свой рубеж");
    eq(r.trick, "trick_bell", "у козы свой трюк");
    eq(sheep.feedings, 5, "овца не изменилась");
  });

  reg("Care.feed: счётчики никогда не уменьшаются и не отрицательны", function () {
    var st = fresh();
    st.care = { sheep_romashka: { feedings: 7, stage: 0, cards: 0, accessory: null, lastFedAt: 0 } };
    F.Care.ensure(st);
    var rec = F.Care.getAnimal(st, "sheep_romashka");
    eq(rec.feedings, 7, "feedings сохранены");
    eq(rec.cards, 2, "cards досчитаны");
    eq(rec.stage, 2, "stage досчитан");
    var res = F.Care.feed(st, "sheep_romashka", { eventId: "keep-1" });
    eq(res.feedings, 8, "стало 8");
    eq(res.cards, 2, "карточки не уменьшились");
    eq(res.stage, 2, "стадия не уменьшилась");
    assert(res.feedings >= 0 && res.cards >= 0 && res.stage >= 0, "нет отрицательных");
  });

  reg("Care.feed: lastFedAt из opts.now и по умолчанию", function () {
    var st = fresh();
    F.Care.feed(st, "sheep_romashka", { now: 123456 });
    eq(F.Care.getAnimal(st, "sheep_romashka").lastFedAt, 123456, "число сохранено");
    var before = Date.now();
    F.Care.feed(st, "sheep_romashka", {});
    var after = Date.now();
    var t = F.Care.getAnimal(st, "sheep_romashka").lastFedAt;
    assert(t >= before - 5 && t <= after + 5, "по умолчанию — текущее время");
    var d = new Date(777777);
    F.Care.feed(st, "sheep_romashka", { now: d });
    eq(F.Care.getAnimal(st, "sheep_romashka").lastFedAt, 777777, "Date принимается");
  });

  reg("Care.feed: не трогает state.owned", function () {
    var st = fresh({ sheep_romashka: 1, feeder: 0 });
    var ownedBefore = JSON.stringify(st.owned);
    for (var i = 1; i <= 9; i++) F.Care.feed(st, "sheep_romashka", { eventId: "own-" + i });
    eq(JSON.stringify(st.owned), ownedBefore, "owned не изменился (аксессуары роста — не покупка)");
  });

  reg("Care.setAccessory: надеть купленный аксессуар и снять", function () {
    var st = fresh({ sheep_romashka: 1, animal_bell: 1 });
    var res = F.Care.setAccessory(st, "sheep_romashka", "animal_bell");
    eq(res.ok, true, "надет купленный колокольчик");
    eq(res.accessory, "animal_bell", "вернулся id аксессуара");
    eq(F.Care.getAnimal(st, "sheep_romashka").accessory, "animal_bell", "записан в care");
    var off = F.Care.setAccessory(st, "sheep_romashka", null);
    eq(off.ok, true, "снятие ок");
    eq(off.accessory, null, "снят");
    eq(F.Care.getAnimal(st, "sheep_romashka").accessory, null, "в записи null");
  });

  reg("Care.setAccessory: отказ для некупленного, чужого id и битых аргументов", function () {
    var st = fresh({ sheep_romashka: 1, animal_bell: 0 });
    var before = JSON.stringify(st);
    var r1 = F.Care.setAccessory(st, "sheep_romashka", "animal_bell");
    eq(r1.ok, false, "некупленный — отказ");
    eq(r1.reason, "not_owned", "причина not_owned");
    eq(JSON.stringify(st), before, "состояние не изменилось");
    var r2 = F.Care.setAccessory(st, "sheep_romashka", "animal_unknown");
    eq(r2.ok, false, "неизвестный animal_* — отказ");
    eq(r2.reason, "unknown", "причина unknown");
    var r3 = F.Care.setAccessory(st, "sheep_romashka", "bell");
    eq(r3.ok, false, "чужой id (не animal_*) — отказ");
    eq(r3.reason, "unknown", "причина unknown");
    var r4 = F.Care.setAccessory(st, "sheep_romashka", "feeder");
    eq(r4.ok, false, "feeder — не аксессуар животного");
    eq(r4.reason, "unknown", "причина unknown");
    var r5 = F.Care.setAccessory(null, "sheep_romashka", null);
    eq(r5.ok, false, "без состояния — отказ");
    var r6 = F.Care.setAccessory(st, null, "animal_bell");
    eq(r6.ok, false, "без животного — отказ");
    eq(JSON.stringify(st), before, "после всех отказов состояние прежнее");
  });

  reg("Care.setAccessory: любой из 12 animal_* при owned>0 надевается", function () {
    var owned = { sheep_romashka: 1 };
    for (var id in EXPECTED_UPGRADES) {
      if (Object.prototype.hasOwnProperty.call(EXPECTED_UPGRADES, id)) owned[id] = 1;
    }
    var st = fresh(owned);
    for (var uid in EXPECTED_UPGRADES) {
      if (!Object.prototype.hasOwnProperty.call(EXPECTED_UPGRADES, uid)) continue;
      var res = F.Care.setAccessory(st, "sheep_romashka", uid);
      eq(res.ok, true, "надет " + uid);
      eq(res.accessory, uid, "возвращён " + uid);
      eq(F.Care.getAnimal(st, "sheep_romashka").accessory, uid, "сохранён " + uid);
    }
  });

  reg("Care.stageName: Малыш / Подросток / Взрослый и мягкая обработка мусора", function () {
    eq(F.Care.stageName(0), "Малыш");
    eq(F.Care.stageName(1), "Подросток");
    eq(F.Care.stageName(2), "Взрослый");
    eq(F.Care.stageName(5), "Взрослый");
    eq(F.Care.stageName(-1), "Малыш");
    eq(F.Care.stageName("abc"), "Малыш");
    eq(F.Care.stageName(undefined), "Малыш");
    eq(F.Care.stageName("1"), "Подросток");
  });

  reg("Care.describe: строка для альбома без побочных изменений", function () {
    var st = fresh();
    delete st.care;
    eq(F.Care.describe(st, "sheep_romashka"), "Малыш · карточки 0 · трюков пока нет", "новорождённый");
    assert(st.care === undefined, "describe не создаёт care");
    for (var i = 1; i <= 3; i++) F.Care.feed(st, "sheep_romashka", { eventId: "d-" + i });
    eq(F.Care.describe(st, "sheep_romashka"), "Подросток · карточки 1 · трюк: колокольчик", "после 3 кормлений");
    for (var j = 4; j <= 6; j++) F.Care.feed(st, "sheep_romashka", { eventId: "d-" + j });
    eq(F.Care.describe(st, "sheep_romashka"), "Взрослый · карточки 2 · трюки: колокольчик и бантик", "после 6 кормлений");
    for (var k = 7; k <= 9; k++) F.Care.feed(st, "sheep_romashka", { eventId: "d-" + k });
    assert(/^Взрослый · карточки 3 · трюки: колокольчик и бантик/.test(F.Care.describe(st, "sheep_romashka")), "после 9 кормлений");
  });

  reg("Care.describe: показывает надетый аксессуар", function () {
    var st = fresh({ sheep_romashka: 1, animal_bow: 1 });
    F.Care.feed(st, "sheep_romashka", { portions: 6 });
    F.Care.setAccessory(st, "sheep_romashka", "animal_bow");
    var d = F.Care.describe(st, "sheep_romashka");
    assert(d.indexOf("Взрослый") === 0, "стадия в начале");
    assert(d.indexOf("аксессуар: бантик") !== -1, "аксессуар в описании: " + d);
    var st2 = fresh();
    assert(F.Care.describe(st2, "goat").indexOf("Малыш") === 0, "неизвестное животное описывается мягко");
  });

  reg("Care.milestoneInfo: подсказка о следующем подарке", function () {
    var i0 = F.Care.milestoneInfo(0);
    eq(i0.feedings, 0);
    eq(i0.cards, 0);
    eq(i0.stage, 0);
    eq(i0.nextAt, 3, "первый рубеж на 3");
    eq(i0.remaining, 3, "осталось 3");
    eq(i0.next.card, true, "карточка");
    eq(i0.next.trick, "trick_bell", "трюк 1");
    eq(i0.next.accessory, "animal_bell", "аксессуар 1");
    assertKindText(i0.text, "текст 0");
    var i2 = F.Care.milestoneInfo(2);
    eq(i2.remaining, 1, "осталось 1");
    eq(i2.nextAt, 3);
    assert(/одно кормление/.test(i2.text), "формулировка для 1: " + i2.text);
    var i3 = F.Care.milestoneInfo(3);
    eq(i3.cards, 1);
    eq(i3.stage, 1);
    eq(i3.nextAt, 6, "следующий на 6");
    eq(i3.remaining, 3);
    eq(i3.next.trick, "trick_bow", "трюк 2");
    eq(i3.next.accessory, "animal_bow", "аксессуар 2");
    var i6 = F.Care.milestoneInfo(6);
    eq(i6.stage, 2);
    eq(i6.nextAt, 9);
    eq(i6.next.accessory, "animal_raincoat", "аксессуар 3");
    eq(i6.next.trick, null, "нового трюка на 9 нет");
    var i9 = F.Care.milestoneInfo(9);
    eq(i9.nextAt, 12);
    eq(i9.next.accessory, null, "далее только карточки");
    eq(i9.next.trick, null);
    eq(i9.next.card, true);
    var bad = F.Care.milestoneInfo("abc");
    eq(bad.feedings, 0, "мусор → 0");
    eq(bad.remaining, 3);
    assertKindText(F.Care.milestoneInfo(12).text, "текст 12");
    eq(F.Care.milestoneInfo(12).nextAt, 15);
  });

  reg("Care.miniPourGrainGrade: недосыпал / до риски / пересыпал / пусто", function () {
    var empty = F.Care.miniPourGrainGrade(4, 0);
    eq(empty.grade, "empty", "пусто");
    eq(empty.ok, false);
    eq(empty.remaining, 4);
    assertKindText(empty.message, "пусто");
    var under = F.Care.miniPourGrainGrade(4, 2);
    eq(under.grade, "under", "недосыпал");
    eq(under.ok, false);
    eq(under.remaining, 2);
    eq(under.diff, -2);
    assertKindText(under.message, "недосыпал");
    var exact = F.Care.miniPourGrainGrade(4, 4);
    eq(exact.grade, "exact", "до риски");
    eq(exact.ok, true);
    eq(exact.remaining, 0);
    eq(exact.excess, 0);
    assertKindText(exact.message, "точно");
    var over = F.Care.miniPourGrainGrade(4, 6);
    eq(over.grade, "over", "пересыпал");
    eq(over.ok, false);
    eq(over.excess, 2);
    eq(over.remaining, 0);
    assertKindText(over.message, "пересыпал");
    eq(over.noPenalty, true, "без штрафа");
    eq(F.Care.miniPourGrainGrade(99, 10).target, 10, "level ограничен 10");
    eq(F.Care.miniPourGrainGrade(-3, 1).target, 1, "level не меньше 1");
    eq(F.Care.miniPourGrainGrade("x", -5).taps, 0, "мусорные значения мягко");
    eq(F.Care.miniPourGrainGrade(5, "abc").grade, "empty");
  });

  reg("Care.miniFetchWater: 1–3 ведра, число и массив, без штрафа", function () {
    var w0 = F.Care.miniFetchWater(0);
    eq(w0.status, "empty", "пусто");
    eq(w0.ok, false);
    eq(w0.filled, 0);
    assertKindText(w0.message, "пусто");
    var w1 = F.Care.miniFetchWater(1);
    eq(w1.status, "full", "одно ведро при цели 1");
    eq(w1.ok, true);
    assertKindText(w1.message, "полно");
    eq(w1.noPenalty, true);
    var part = F.Care.miniFetchWater(1, 3);
    eq(part.status, "partial", "частично");
    eq(part.remaining, 2, "осталось 2 ведра");
    eq(part.steps.length, 3, "3 шага-ведра");
    eq(part.steps[0].done, true, "первое ведро полное");
    eq(part.steps[1].done, false, "второе пустое");
    assertKindText(part.message, "частично");
    var full = F.Care.miniFetchWater(3, 3);
    eq(full.status, "full", "полно");
    eq(full.ok, true);
    eq(full.remaining, 0);
    var arr = F.Care.miniFetchWater([true, true, false]);
    eq(arr.target, 3, "цель по массиву");
    eq(arr.filled, 2, "два полных");
    eq(arr.status, "partial");
    var arrFull = F.Care.miniFetchWater([true, true], 2);
    eq(arrFull.status, "full");
    var extra = F.Care.miniFetchWater(3, 1);
    eq(extra.status, "extra", "лишняя вода — не беда");
    assertKindText(extra.message, "лишняя");
    eq(F.Care.miniFetchWater(0, 99).target, 3, "цель ограничена 3");
    eq(F.Care.miniFetchWater(0, -5).target, 1, "цель не меньше 1");
    eq(F.Care.miniFetchWater("abc").filled, 0, "мусор → 0");
  });

  reg("Care.miniPullCarrot: пусто / частично / собрано / лишние", function () {
    var c0 = F.Care.miniPullCarrot(0, 3);
    eq(c0.status, "empty");
    eq(c0.done, false);
    eq(c0.remaining, 3);
    eq(c0.progress, 0);
    assertKindText(c0.message, "пусто");
    var c1 = F.Care.miniPullCarrot(1, 3);
    eq(c1.status, "partial");
    eq(c1.done, false);
    eq(c1.remaining, 2);
    eq(c1.progress, 1 / 3);
    assertKindText(c1.message, "частично");
    var c3 = F.Care.miniPullCarrot(3, 3);
    eq(c3.status, "done");
    eq(c3.done, true);
    eq(c3.ok, true);
    eq(c3.remaining, 0);
    eq(c3.progress, 1);
    assertKindText(c3.message, "готово");
    var c4 = F.Care.miniPullCarrot(4, 3);
    eq(c4.status, "extra");
    eq(c4.done, true);
    eq(c4.over, true);
    eq(c4.excess, 1);
    assertKindText(c4.message, "лишние");
    eq(c4.noPenalty, true);
    eq(F.Care.miniPullCarrot(0, 99).target, 12, "цель до 12");
    eq(F.Care.miniPullCarrot(0, -2).target, 1, "цель не меньше 1");
    eq(F.Care.miniPullCarrot(-4, 3).pulled, 0, "отрицательное → 0");
    eq(F.Care.miniPullCarrot(0, 3).progress, 0, "прогресс не отрицателен");
  });

  reg("Care.canFeedNow: покормить можно всегда, когда животное на ферме", function () {
    var st = fresh();
    eq(F.Care.canFeedNow(st).ok, true, "есть Ромашка");
    eq(F.Care.canFeedNow(st, "sheep_romashka").ok, true, "Ромашка доступна");
    eq(F.Care.canFeedNow(st, "goat").ok, false, "коза не куплена");
    eq(F.Care.canFeedNow(st, "goat").reason, "not_owned");
    var empty = fresh({ sheep_romashka: 0 });
    eq(F.Care.canFeedNow(empty).ok, false, "нет животных");
    eq(F.Care.canFeedNow(empty).reason, "no_animals");
    eq(F.Care.canFeedNow(null).ok, false, "без состояния — отказ");
  });

  reg("Care.afterTaskSuggestion: предложение после 3–5 упражнений и нормальное «Позже»", function () {
    var st = fresh();
    var early = F.Care.afterTaskSuggestion(st, { taskCount: 2 });
    eq(early.show, false, "рано");
    eq(early.reason, "too_early");
    eq(early.remaining, 1, "осталось 1 упражнение");
    eq(early.laterAllowed, true);
    var due = F.Care.afterTaskSuggestion(st, { taskCount: 3 });
    eq(due.show, true, "после 3 упражнений — приглашение");
    eq(due.animalId, "sheep_romashka", "предложено животное");
    assertKindText(due.message, "приглашение");
    eq(due.laterAllowed, true, "«Позже» доступно");
    var later = F.Care.afterTaskSuggestion(st, { taskCount: 3, later: true });
    eq(later.show, false, "«Позже» — нормальный выбор");
    eq(later.reason, "later");
    eq(later.laterAllowed, true);
    assertKindText(later.message, "позже");
    var five = F.Care.afterTaskSuggestion(st, { taskCount: 4, every: 5 });
    eq(five.show, false, "порог 5 уважается");
    eq(five.remaining, 1);
    var fiveDue = F.Care.afterTaskSuggestion(st, { taskCount: 5, every: 5 });
    eq(fiveDue.show, true, "порог 5 наступил");
    eq(F.Care.afterTaskSuggestion(st, { taskCount: 3, every: 99 }).every, 5, "every ограничен 3–5");
    eq(F.Care.afterTaskSuggestion(st, { taskCount: 3, every: 1 }).every, 3, "every не меньше 3");
    var noAnimals = F.Care.afterTaskSuggestion(fresh({ sheep_romashka: 0 }), { taskCount: 10 });
    eq(noAnimals.show, false, "без животных не предлагаем");
    eq(noAnimals.reason, "no_animals");
    var justFed = F.Care.afterTaskSuggestion(st, { taskCount: 3, justFed: true });
    eq(justFed.show, false, "после кормления не пристаём");
    eq(justFed.reason, "just_fed");
  });

  reg("Care.afterTaskSuggestion: не мутирует состояние и «Позже» не создаёт долг", function () {
    var st = fresh();
    var before = JSON.stringify(st);
    for (var t = 0; t <= 8; t++) {
      F.Care.afterTaskSuggestion(st, { taskCount: t });
      F.Care.afterTaskSuggestion(st, { taskCount: t, later: true });
    }
    eq(JSON.stringify(st), before, "состояние не изменилось");
    var again = F.Care.afterTaskSuggestion(st, { taskCount: 3 });
    eq(again.show, true, "после «Позже» предложение не сгорает и не копится");
    eq(again.reason, undefined);
  });

  reg("Care.foodFor и listOwnedAnimals: подсказки для мини-игры tap_feed", function () {
    var hen = F.Care.foodFor("hen");
    eq(hen.category, "grain", "курочке — зерно");
    assert(hen.options.length >= 2 && hen.options.length <= 4, "2–4 иконки корма");
    eq(F.Care.foodFor("goldfish").category, "fish", "рыбке — корм для рыбок");
    eq(F.Care.foodFor("sheep_romashka").category, "veggies", "овечке — овощи");
    eq(F.Care.foodFor("duck").category, "grain", "уточке — зерно");
    eq(F.Care.foodFor("dog").category, "bone", "Пирату — косточка");
    eq(F.Care.foodFor(null).category, "veggies", "битый id — мягкий fallback");
    var opts = hen.options;
    var before = JSON.stringify(opts);
    opts[0].label = "изменено";
    eq(JSON.stringify(F.Care.foodFor("hen").options), before, "копия не мутирует внутренние данные");

    var st = fresh({ sheep_romashka: 1, goat: 1, feeder: 5 });
    deepEq(F.Care.listOwnedAnimals(st), ["sheep_romashka", "goat"], "только животные из owned");
    deepEq(F.Care.listOwnedAnimals(fresh({ sheep_romashka: 0 })), [], "пусто без животных");
    deepEq(F.Care.listOwnedAnimals(null), [], "без состояния пусто");
  });

  reg("Care: Storage export/import сохраняет care (или мягко пропускает до M3-B)", function () {
    if (!F.Storage) return;
    var st = fresh();
    F.Care.ensure(st);
    F.Care.feed(st, "sheep_romashka", { eventId: "st-1", now: 1000 });
    F.Care.feed(st, "sheep_romashka", { eventId: "st-2", now: 2000 });
    var sanitized = F.Storage.sanitize(st);
    var supportsCare = !!(sanitized && sanitized.care && sanitized.care.sheep_romashka && sanitized.care.sheep_romashka.feedings === 2);
    if (supportsCare) {
      var text = F.Storage.exportJSON(st);
      var imported = null;
      try {
        imported = F.Storage.importJSON(text);
      } catch (e) {
        imported = null;
      }
      assert(imported, "экспорт с care проходит импорт Storage");
      assert(imported.care && imported.care.sheep_romashka, "care сохранился после импорта");
      eq(imported.care.sheep_romashka.feedings, 2, "feedings сохранены");
      eq(imported.care.sheep_romashka.cards, 0, "cards сохранены");
      eq(imported.care.sheep_romashka.stage, 0, "stage сохранены");
      deepEq(Object.keys(imported.care.sheep_romashka).sort(), ["accessory", "cards", "feedings", "lastFedAt", "stage"], "в файле 5 полей контракта (growth убран в В8-уточнении)");
      F.Care.ensure(imported);
      assert(Array.isArray(imported.care.sheep_romashka.lastEvents), "история eventId инициализируется после импорта");
      var cont = F.Care.feed(imported, "sheep_romashka", { eventId: "st-9" });
      eq(cont.ok, true, "после импорта кормление работает");
      eq(cont.feedings, 3, "счётчик продолжается с сохранённого");
    } else {
      var base = fresh();
      var imp2 = F.Storage.importJSON(F.Storage.exportJSON(base));
      F.Care.ensure(imp2);
      assert(imp2.care && typeof imp2.care === "object", "ensure добавляет care после импорта старого сохранения");
      var res = F.Care.feed(imp2, "sheep_romashka", { eventId: "st-3" });
      eq(res.ok, true, "после импорта Ромашку можно кормить");
      eq(imp2.care.sheep_romashka.feedings, 1);
    }
  });

  reg("Care: устойчивость — мусорные входы не бросают, отрицательных значений нет", function () {
    var states = [
      {},
      { owned: null },
      { owned: { sheep_romashka: 1 }, care: { sheep_romashka: null } },
      { owned: { sheep_romashka: 1 }, care: { sheep_romashka: { feedings: NaN, cards: Infinity, stage: -7, lastFedAt: null, lastEvents: [null, {}, "ok"] } } },
      { owned: { sheep_romashka: "1" } }
    ];
    for (var i = 0; i < states.length; i++) {
      var st = states[i];
      F.Care.ensure(st);
      assert(st.care && typeof st.care === "object", "care после ensure №" + i);
      var r = F.Care.feed(st, "sheep_romashka", { eventId: "junk-" + i, portions: "много", now: "вчера" });
      assert(r && typeof r === "object", "feed не бросает №" + i);
      eq(r.coinsAdded, 0, "монет 0 №" + i);
      assert(r.feedings >= 0 && Math.floor(r.feedings) === r.feedings, "feedings целое >= 0 №" + i);
      assert(r.cards >= 0 && r.stage >= 0 && r.stage <= 2, "счётчики в диапазоне №" + i);
      if (st.care.sheep_romashka) {
        var rec = st.care.sheep_romashka;
        assert(rec.feedings >= 0 && rec.cards >= 0 && rec.stage >= 0 && rec.stage <= 2, "запись в диапазоне №" + i);
        assert(typeof rec.lastFedAt === "number" && rec.lastFedAt >= 0, "время >= 0 №" + i);
      }
      var info = F.Care.milestoneInfo(rec ? rec.feedings : 0);
      assert(info.remaining >= 0 && info.nextAt > info.feedings, "подсказка не отрицательна №" + i);
    }
    var infoBad = F.Care.milestoneInfo(-100);
    eq(infoBad.feedings, 0, "отрицательные кормления в подсказке → 0");
  });

  reg("Care.feed: форма результата (обычная и рубежная)", function () {
    var st = fresh();
    var required = ["ok", "feedings", "stage", "cards", "milestone", "cardUnlocked", "trick", "accessoryUnlocked", "coinsAdded", "message"];
    var r1 = F.Care.feed(st, "sheep_romashka", { eventId: "shape-1" });
    for (var i = 0; i < required.length; i++) {
      assert(Object.prototype.hasOwnProperty.call(r1, required[i]), "нет поля " + required[i]);
    }
    eq(typeof r1.ok, "boolean");
    eq(typeof r1.milestone, "boolean");
    eq(typeof r1.cardUnlocked, "boolean");
    eq(r1.coinsAdded, 0);
    eq(typeof r1.message, "string");
    F.Care.feed(st, "sheep_romashka", { eventId: "shape-2" });
    var r3 = F.Care.feed(st, "sheep_romashka", { eventId: "shape-3" });
    for (var j = 0; j < required.length; j++) {
      assert(Object.prototype.hasOwnProperty.call(r3, required[j]), "на рубеже нет поля " + required[j]);
    }
    eq(r3.milestone, true);
    eq(r3.cardUnlocked, true);
    eq(typeof r3.trick, "string", "трюк на рубеже");
    eq(typeof r3.accessoryUnlocked, "string", "аксессуар на рубеже");
    eq(r3.coinsAdded, 0);
  });

  reg("Care: список животных и аксессуаров согласован с каталогом", function () {
    eq(F.Care.ANIMALS.length, 17, "17 видов животных");
    for (var i = 0; i < F.Care.ANIMALS.length; i++) {
      var a = F.Care.ANIMALS[i];
      assert(ALL_ANIMALS.indexOf(a.id) !== -1, "животное " + a.id);
      assert(typeof a.name === "string" && a.name.length > 0, "имя " + a.id);
      assert(ALL_ZONES.indexOf(a.zoneId) !== -1, "зона " + a.id);
      assert(["grain", "veggies", "fish", "bone"].indexOf(a.food) !== -1, "корм " + a.id);
    }
    eq(F.Care.UPGRADES.length, 12, "12 улучшений животных");
    for (var j = 0; j < F.Care.UPGRADES.length; j++) {
      assert(EXPECTED_UPGRADES[F.Care.UPGRADES[j].id], "улучшение " + F.Care.UPGRADES[j].id);
    }
  });
})();
