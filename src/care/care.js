(function (F) {
  "use strict";

  var MAX_EVENTS = 20;
  var MAX_PORTIONS = 1000;
  var DANGER_KEYS = { "__proto__": 1, "constructor": 1, "prototype": 1 };
  var REC_KEYS = { feedings: 1, stage: 1, cards: 1, accessory: 1, lastFedAt: 1, lastEvents: 1 };

  // История eventId живёт в не-enumerable свойстве записи: JSON-сериализация и
  // Storage.sanitize/import (5 полей контракта) её не видят и не ломаются.
  function attachEvents(rec, list) {
    try {
      Object.defineProperty(rec, "lastEvents", {
        value: list,
        writable: true,
        enumerable: false,
        configurable: true
      });
    } catch (e) {
      rec.lastEvents = list;
    }
    return rec;
  }

  function readEvents(src) {
    var raw = src && Object.prototype.hasOwnProperty.call(src, "lastEvents") ? src.lastEvents : null;
    var out = [];
    if (Array.isArray(raw)) {
      for (var i = 0; i < raw.length; i++) {
        var ev = raw[i];
        if (typeof ev === "string" && ev && out.indexOf(ev) === -1) out.push(ev);
      }
    }
    if (out.length > MAX_EVENTS) out = out.slice(-MAX_EVENTS);
    return out;
  }

  var ANIMALS = [
    { id: "sheep_romashka", name: "Овечка Ромашка", zoneId: "pen", food: "veggies" },
    { id: "sheep_ram", name: "Барашек Бублик", zoneId: "pen", food: "veggies" },
    { id: "goat", name: "Козочка Мила", zoneId: "pen", food: "veggies" },
    { id: "chick", name: "Цыплёнок Пискун", zoneId: "coop", food: "grain" },
    { id: "hen", name: "Курочка Пеструшка", zoneId: "coop", food: "grain" },
    { id: "rooster", name: "Петушок Голосистый", zoneId: "coop", food: "grain" },
    { id: "goldfish", name: "Золотая рыбка", zoneId: "pond", food: "fish" },
    { id: "carp", name: "Карп-полосатик", zoneId: "pond", food: "fish" },
    { id: "duck", name: "Уточка Кряква", zoneId: "pond", food: "grain" },
    { id: "goose", name: "Гусь Гоша", zoneId: "pond", food: "grain" },
    { id: "hamster", name: "Хомяк Федя", zoneId: "ambarn", food: "grain" },
    { id: "calf", name: "Телёнок Рыжик", zoneId: "cowshed", food: "veggies" },
    { id: "cow_zorka", name: "Корова Зорька", zoneId: "cowshed", food: "veggies" },
    { id: "cow_nochka", name: "Корова Ночка", zoneId: "cowshed", food: "veggies" },
    { id: "pony", name: "Пони Пряник", zoneId: "stable", food: "veggies" },
    { id: "horse_raduga", name: "Лошадка Радуга", zoneId: "stable", food: "veggies" },
    { id: "rabbit", name: "Кролик Пушок", zoneId: "garden", food: "veggies" }
  ];

  var ANIMAL_BY_ID = {};
  var ALL_ANIMAL_IDS = [];
  (function () {
    for (var i = 0; i < ANIMALS.length; i++) {
      ANIMAL_BY_ID[ANIMALS[i].id] = ANIMALS[i];
      ALL_ANIMAL_IDS.push(ANIMALS[i].id);
    }
  })();

  var UPGRADES = [
    { id: "animal_bell", name: "Колокольчик-медальон", price: 60, accessory: true, treat: false, short: "колокольчик" },
    { id: "animal_bow", name: "Бантик-бабочка", price: 50, accessory: true, treat: false, short: "бантик" },
    { id: "animal_blanket", name: "Тёплая попона", price: 80, accessory: true, treat: false, short: "попона" },
    { id: "animal_hat", name: "Соломенная шляпка", price: 70, accessory: true, treat: false, short: "шляпка" },
    { id: "animal_scarf", name: "Шарф в клеточку", price: 50, accessory: true, treat: false, short: "шарфик" },
    { id: "animal_lunch", name: "Сытный обед", price: 60, accessory: false, treat: true, short: "обед" },
    { id: "animal_bedding", name: "Мягкая подстилка", price: 80, accessory: false, treat: false, short: "подстилка" },
    { id: "animal_ball", name: "Мяч-игрушка", price: 50, accessory: false, treat: false, short: "мячик" },
    { id: "animal_brush", name: "Расчёска-щёточка", price: 40, accessory: false, treat: false, short: "расчёска" },
    { id: "animal_cookie", name: "Пряник-лакомство", price: 40, accessory: false, treat: true, short: "пряник" },
    { id: "animal_ribbon", name: "Ленточка-бантик", price: 40, accessory: true, treat: false, short: "ленточка" },
    { id: "animal_raincoat", name: "Попона-дождевик", price: 60, accessory: true, treat: false, short: "попона-дождевик" }
  ];

  var UPGRADE_BY_ID = {};
  (function () {
    for (var i = 0; i < UPGRADES.length; i++) UPGRADE_BY_ID[UPGRADES[i].id] = UPGRADES[i];
  })();

  var TRICKS = {
    trick_bell: { id: "trick_bell", name: "Колокольчик-трюк", atFeedings: 3, stage: 1 },
    trick_bow: { id: "trick_bow", name: "Бантик-трюк", atFeedings: 6, stage: 2 }
  };

  var ALL_ZONES = ["home", "pen", "well", "coop", "field", "pond", "ambarn",
    "cowshed", "tractor", "stable", "doghouse", "garden", "apiary"];

  var HERBIVORES = ["sheep_romashka", "sheep_ram", "goat", "calf", "cow_zorka", "cow_nochka", "pony", "horse_raduga", "rabbit"];
  var GRAIN_EATERS = ["chick", "hen", "rooster", "duck", "goose", "hamster"];

  var MECHANICS = [
    {
      id: "tap_feed",
      name: "Покормить тапом",
      desc: "Тап по животному или кормушке, выбор корма крупными иконками. Не тот корм — животное смешно фыркает, корм возвращается.",
      kind: "minigame",
      minigame: true,
      zones: ["pen", "coop", "pond", "cowshed", "stable", "garden", "doghouse", "home"],
      animals: ALL_ANIMAL_IDS.slice(),
      later: true,
      noPenalty: true,
      steps: ["Тап по животному", "Выбери корм", "Тап по корму"]
    },
    {
      id: "bring_feed",
      name: "Принести корм из амбара",
      desc: "Тап по амбару, выбор мешка (зерно, овощи, сено) и доставка к зоне. Два-три шага; мешок не пропадает, поменять можно тапом.",
      kind: "step",
      minigame: false,
      zones: ["pen", "coop", "cowshed", "stable", "ambarn"],
      animals: ["sheep_romashka", "sheep_ram", "goat", "chick", "hen", "rooster", "hamster", "calf", "cow_zorka", "cow_nochka", "pony", "horse_raduga"],
      later: true,
      noPenalty: true,
      steps: ["Выбери мешок", "Отнеси мешок к зоне", "Насыпь в кормушку"]
    },
    {
      id: "pour_water",
      name: "Налить воды из колодца",
      desc: "Тап по колодцу — ведро наполняется, затем тап по поилке. Пролил — лужица и смешной Пират рядом, ведро снова полно.",
      kind: "step",
      minigame: false,
      zones: ["well", "pond"],
      animals: ALL_ANIMAL_IDS.slice(),
      later: true,
      noPenalty: true,
      steps: ["Тап по колодцу", "Наполни ведро", "Отнеси к поилке"]
    },
    {
      id: "harvest",
      name: "Собрать урожай и сено",
      desc: "Тап по морковке, яблоку или сену — всё летит в корзину. Урожай не портится, можно уйти и вернуться; не та морковка остаётся на месте.",
      kind: "step",
      minigame: false,
      zones: ["pen", "coop", "pond", "cowshed", "stable", "garden", "field"],
      animals: ["sheep_romashka", "sheep_ram", "goat", "rabbit", "calf", "cow_zorka", "cow_nochka", "pony", "horse_raduga", "chick", "hen", "rooster"],
      later: true,
      noPenalty: true,
      steps: ["Тап по грядке", "Собери в корзину", "Отнеси зверятам"]
    },
    {
      id: "portion_trough",
      name: "Кормушка с порцией",
      desc: "У кормушки 1–3 порции-точки: тап добавляет порцию, тап по точке убирает лишнюю. Пересыпал — «ой, лишку!», тап убирает горку.",
      kind: "step",
      minigame: false,
      zones: ["pen", "coop", "cowshed", "stable", "ambarn"],
      animals: ["sheep_romashka", "sheep_ram", "goat", "chick", "hen", "rooster", "calf", "cow_zorka", "cow_nochka", "pony", "horse_raduga", "hamster"],
      later: true,
      noPenalty: true,
      steps: ["Тап по кормушке — добавь порцию", "Тап по точке — убери лишнюю", "Готово: порции ждут"]
    },
    {
      id: "feed_after_task",
      name: "Покорми после задания",
      desc: "После 3–5 упражнений Герасим предлагает покормить. Кнопки «Покормить» и «Позже»; «Позже» — нормальный выбор, долг не копится.",
      kind: "state",
      minigame: false,
      zones: ALL_ZONES.slice(),
      animals: ALL_ANIMAL_IDS.slice(),
      later: true,
      noPenalty: true,
      steps: ["3–5 упражнений", "Предложение «Покормить?»", "«Покормить» или «Позже»"]
    },
    {
      id: "fullness_no_hunger",
      name: "Сытость без тревог",
      desc: "У животных нет шкалы с нулём. Состояния «Спокойно ждёт», «Сыт и весел» и «Соскучился» — мягкие приглашения, без таймеров.",
      kind: "state",
      minigame: false,
      zones: ALL_ZONES.slice(),
      animals: ALL_ANIMAL_IDS.slice(),
      later: true,
      noPenalty: true,
      states: ["waiting", "happy", "missed"]
    },
    {
      id: "animals_thank",
      name: "Животные благодарят",
      desc: "После кормления животное делает трюк, подпрыгивает, появляются сердечки и короткое «Спасибо!». Сердечко можно «поймать» — оно уже засчитано.",
      kind: "reaction",
      minigame: false,
      zones: ALL_ZONES.slice(),
      animals: ALL_ANIMAL_IDS.slice(),
      later: true,
      noPenalty: true,
      reactions: ["trick", "jump", "hearts", "thanks"]
    },
    {
      id: "grow_gifts",
      name: "Рост и подарки",
      desc: "Каждое 3-е кормление вида — новая карточка в альбоме; на 3-м и 6-м животное подрастает, открываются трюки и аксессуары. Подарки — не монеты.",
      kind: "reaction",
      minigame: false,
      zones: ALL_ZONES.slice(),
      animals: ALL_ANIMAL_IDS.slice(),
      later: true,
      noPenalty: true,
      milestones: [3, 6, 9]
    },
    {
      id: "mini_pour_grain",
      name: "Мини-игра «Насыпь зерно»",
      desc: "Тапы по мешку, пока зерно не дойдёт до мерной риски. Пересыпал — «лишку!», тап убирает горку; переиграть можно сразу, без штрафа.",
      kind: "minigame",
      minigame: true,
      zones: ["coop", "ambarn", "field"],
      animals: ["chick", "hen", "rooster", "duck", "goose", "hamster"],
      later: true,
      noPenalty: true
    },
    {
      id: "mini_fetch_water",
      name: "Мини-игра «Набери воды»",
      desc: "Тап по вороту колодца — ведро поднимается с брызгами. Нужно 1–3 ведра; расплескал — радуга и смешной Пират, повтор без штрафа.",
      kind: "minigame",
      minigame: true,
      zones: ["well", "pond", "garden"],
      animals: ALL_ANIMAL_IDS.slice(),
      later: true,
      noPenalty: true
    },
    {
      id: "mini_pull_carrot",
      name: "Мини-игра «Собери морковку»",
      desc: "Тап по большой ботве — морковка летит в корзину. Собери нужное число морковок; не та морковка остаётся на грядке.",
      kind: "minigame",
      minigame: true,
      zones: ["pen", "field", "garden", "stable", "cowshed"],
      animals: ["sheep_romashka", "sheep_ram", "goat", "rabbit", "calf", "cow_zorka", "cow_nochka", "pony", "horse_raduga"],
      later: true,
      noPenalty: true
    }
  ];

  (function () {
    for (var i = 0; i < MECHANICS.length; i++) {
      if (!MECHANICS[i].minigame) MECHANICS[i].minigame = MECHANICS[i].kind === "minigame";
    }
  })();

  var MECHANIC_BY_ID = {};
  (function () {
    for (var i = 0; i < MECHANICS.length; i++) MECHANIC_BY_ID[MECHANICS[i].id] = MECHANICS[i];
  })();

  var FOOD = {
    grain: { id: "grain", label: "Зерно", options: [{ id: "grain", label: "Зёрнышки" }, { id: "seeds", label: "Семечки" }, { id: "grass", label: "Травка" }] },
    veggies: { id: "veggies", label: "Овощи и сено", options: [{ id: "carrot", label: "Морковка" }, { id: "cabbage", label: "Капуста" }, { id: "hay", label: "Сено" }] },
    fish: { id: "fish", label: "Корм для рыбок", options: [{ id: "flakes", label: "Хлопья" }, { id: "worms", label: "Червячки" }] },
    bone: { id: "bone", label: "Косточка и пряник", options: [{ id: "bone", label: "Косточка" }, { id: "cookie", label: "Пряник" }] }
  };

  function isPlain(v) {
    return !!v && typeof v === "object" && !Array.isArray(v);
  }

  function isDanger(key) {
    return DANGER_KEYS[key] === 1;
  }

  function normId(v) {
    if (typeof v !== "string" || !v || isDanger(v)) return null;
    return v;
  }

  function toCount(v) {
    if (v == null || typeof v === "boolean") return 0;
    if (typeof v === "string" && !v.trim()) return 0;
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return 0;
    return Math.floor(n);
  }

  function clampInt(v, min, max, fallback) {
    var n = Number(v);
    if (!isFinite(n)) return fallback;
    n = Math.floor(n);
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function toMs(now) {
    if (now == null) return Date.now();
    if (now instanceof Date) {
      var t = now.getTime();
      return isFinite(t) ? t : Date.now();
    }
    if (typeof now === "number" && isFinite(now)) return now;
    if (typeof now === "string") {
      var d = new Date(now);
      if (!isNaN(d.getTime())) return d.getTime();
    }
    return Date.now();
  }

  function normalizeRecord(raw) {
    var src = isPlain(raw) ? raw : {};
    var feedings = toCount(src.feedings);
    var derivedCards = Math.floor(feedings / 3);
    var cards = Math.max(toCount(src.cards), derivedCards);
    var derivedStage = Math.min(2, derivedCards);
    var stage = Math.max(derivedStage, Math.min(2, toCount(src.stage)));
    var accessory = (typeof src.accessory === "string" && UPGRADE_BY_ID[src.accessory]) ? src.accessory : null;
    var lastFedAt = (typeof src.lastFedAt === "number" && isFinite(src.lastFedAt) && src.lastFedAt >= 0) ? src.lastFedAt : 0;
    var rec = {
      feedings: feedings,
      stage: stage,
      cards: cards,
      accessory: accessory,
      lastFedAt: lastFedAt
    };
    return attachEvents(rec, readEvents(src));
  }

  function ensure(state) {
    if (!isPlain(state)) return null;
    if (!isPlain(state.care)) state.care = {};
    var care = state.care;
    var keys = Object.keys(care);
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      if (!normId(key)) {
        delete care[key];
        continue;
      }
      var norm = normalizeRecord(care[key]);
      var rec = care[key];
      if (isPlain(rec)) {
        for (var k in rec) {
          if (Object.prototype.hasOwnProperty.call(rec, k) && !REC_KEYS[k]) delete rec[k];
        }
        if (Object.prototype.hasOwnProperty.call(rec, "lastEvents")) {
          try { delete rec.lastEvents; } catch (e) { rec.lastEvents = undefined; }
        }
        rec.feedings = norm.feedings;
        rec.stage = norm.stage;
        rec.cards = norm.cards;
        rec.accessory = norm.accessory;
        rec.lastFedAt = norm.lastFedAt;
        attachEvents(rec, norm.lastEvents);
      } else {
        care[key] = norm;
      }
    }
    return care;
  }

  function peekRecord(state, animalId) {
    var id = normId(animalId);
    if (!id || !isPlain(state) || !isPlain(state.care)) return normalizeRecord(null);
    return normalizeRecord(state.care[id]);
  }

  function getAnimal(state, animalId) {
    if (!isPlain(state)) return normalizeRecord(null);
    var id = normId(animalId);
    if (!id) return normalizeRecord(null);
    ensure(state);
    if (!isPlain(state.care[id])) state.care[id] = normalizeRecord(null);
    return state.care[id];
  }

  function isOwned(state, animalId) {
    var id = normId(animalId);
    if (!id || !isPlain(state) || !isPlain(state.owned)) return false;
    if (isDanger(id)) return false;
    var n = Number(state.owned[id]);
    return isFinite(n) && n > 0;
  }

  function canFeed(state, animalId) {
    return isOwned(state, animalId);
  }

  function listOwnedAnimals(state) {
    var out = [];
    if (!isPlain(state)) return out;
    for (var i = 0; i < ANIMALS.length; i++) {
      if (isOwned(state, ANIMALS[i].id)) out.push(ANIMALS[i].id);
    }
    return out;
  }

  function trickName(id) {
    if (id && TRICKS[id]) return TRICKS[id].name;
    return null;
  }

  function upgradeShort(id) {
    if (id && UPGRADE_BY_ID[id]) return UPGRADE_BY_ID[id].short;
    return null;
  }

  function upgradeName(id) {
    if (id && UPGRADE_BY_ID[id]) return UPGRADE_BY_ID[id].name;
    return null;
  }

  function failResult(reason, rec, message) {
    return {
      ok: false,
      reason: reason,
      feedings: rec ? rec.feedings : 0,
      stage: rec ? rec.stage : 0,
      cards: rec ? rec.cards : 0,
      stageUp: 0,
      grew: false,
      milestone: false,
      cardUnlocked: false,
      trick: null,
      trickName: null,
      accessoryUnlocked: null,
      coinsAdded: 0,
      message: message
    };
  }

  function buildFeedMessage(prevStage, nextStage, crossedCards, tricks, accessories, milestone) {
    if (!milestone) return "Спасибо! Питомец сыт и весел.";
    if (tricks.length >= 2) return "Новые карточки в альбоме! Питомец подрос и вырос, выучил два трюка.";
    if (nextStage === 1) return "Новая карточка в альбоме! Малыш подрос до подростка и выучил трюк «Колокольчик-трюк».";
    if (nextStage === 2 && prevStage < 2) return "Новая карточка в альбоме! Подросток вырос — теперь это взрослый питомец с трюком «Бантик-трюк».";
    if (accessories.length && accessories[accessories.length - 1] === "animal_raincoat") {
      return "Новая карточка в альбоме! Питомцу открылся аксессуар «Попона-дождевик».";
    }
    return "Новая карточка в альбоме! Питомец очень рад.";
  }

  function feed(state, animalId, opts) {
    opts = isPlain(opts) ? opts : {};
    if (!isPlain(state)) return failResult("invalid", null, "Попробуем покормить ещё раз.");
    var id = normId(animalId);
    if (!id || !isOwned(state, id)) {
      var existing = id ? peekRecord(state, id) : null;
      return failResult("not_owned", existing, "Это животное ещё не живёт на ферме.");
    }
    var rec = getAnimal(state, id);

    var eventId = (typeof opts.eventId === "string" && opts.eventId) ? opts.eventId : null;
    if (eventId && rec.lastEvents.indexOf(eventId) !== -1) {
      return {
        ok: true,
        duplicate: true,
        feedings: rec.feedings,
        stage: rec.stage,
        cards: rec.cards,
        stageUp: 0,
        grew: false,
        milestone: false,
        cardUnlocked: false,
        trick: null,
        trickName: null,
        accessoryUnlocked: null,
        tricksUnlocked: [],
        accessoriesUnlocked: [],
        cardsUnlocked: 0,
        coinsAdded: 0,
        message: "Уже покормили — спасибо!"
      };
    }

    var portions = 1;
    if (opts.portions !== undefined && opts.portions !== null) {
      var p = Math.floor(Number(opts.portions));
      if (isFinite(p) && p >= 1) portions = Math.min(p, MAX_PORTIONS);
    }

    var prevFeedings = rec.feedings;
    var prevCards = Math.floor(prevFeedings / 3);
    var prevStage = rec.stage;
    var nextFeedings = prevFeedings + portions;
    var nextCards = Math.floor(nextFeedings / 3);
    var nextStage = Math.min(2, nextCards);
    var milestone = nextCards > prevCards;
    var tricks = [];
    var accessories = [];
    if (milestone) {
      for (var k = prevCards + 1; k <= nextCards; k++) {
        if (k === 1) {
          tricks.push("trick_bell");
          accessories.push("animal_bell");
        } else if (k === 2) {
          tricks.push("trick_bow");
          accessories.push("animal_bow");
        } else if (k === 3) {
          accessories.push("animal_raincoat");
        }
      }
    }
    var trick = tricks.length ? tricks[tricks.length - 1] : null;
    var accessoryUnlocked = accessories.length ? accessories[accessories.length - 1] : null;

    rec.feedings = nextFeedings;
    rec.cards = Math.max(rec.cards, nextCards);
    rec.stage = Math.max(rec.stage, nextStage);
    // M11-C В8 (уточнение): рост привязан к существующим стадиям care (0→1→2),
    // отдельной growth-механики нет. stageUp — на сколько стадий животное подросло.
    var stageUp = Math.max(0, rec.stage - prevStage);
    var grew = stageUp > 0;
    rec.lastFedAt = toMs(opts.now);
    if (eventId) {
      rec.lastEvents.push(eventId);
      if (rec.lastEvents.length > MAX_EVENTS) rec.lastEvents = rec.lastEvents.slice(-MAX_EVENTS);
    }

    return {
      ok: true,
      feedings: rec.feedings,
      stage: rec.stage,
      cards: rec.cards,
      stageUp: stageUp,
      grew: grew,
      milestone: milestone,
      cardUnlocked: milestone,
      trick: trick,
      trickName: trickName(trick),
      accessoryUnlocked: accessoryUnlocked,
      tricksUnlocked: tricks,
      accessoriesUnlocked: accessories,
      cardsUnlocked: nextCards - prevCards,
      coinsAdded: 0,
      message: buildFeedMessage(prevStage, rec.stage, nextCards - prevCards, tricks, accessories, milestone)
    };
  }

  function setAccessory(state, animalId, upgradeId) {
    if (!isPlain(state)) return { ok: false, reason: "unknown", accessory: null };
    var id = normId(animalId);
    if (!id) return { ok: false, reason: "unknown", accessory: null };
    if (upgradeId === null || upgradeId === undefined) {
      var rec = getAnimal(state, id);
      rec.accessory = null;
      return { ok: true, accessory: null };
    }
    if (typeof upgradeId !== "string" || !UPGRADE_BY_ID[upgradeId]) {
      return { ok: false, reason: "unknown", accessory: null };
    }
    if (!isOwned(state, upgradeId)) {
      return { ok: false, reason: "not_owned", accessory: null };
    }
    rec = getAnimal(state, id);
    rec.accessory = upgradeId;
    return { ok: true, accessory: rec.accessory };
  }

  function stageName(stage) {
    var s = Number(stage);
    if (!isFinite(s) || s <= 0) return "Малыш";
    s = Math.floor(s);
    if (s === 0) return "Малыш";
    if (s === 1) return "Подросток";
    return "Взрослый";
  }

  function milestoneInfo(feedings) {
    var f = toCount(feedings);
    var cards = Math.floor(f / 3);
    var stage = Math.min(2, cards);
    var nextCards = cards + 1;
    var nextAt = nextCards * 3;
    var remaining = nextAt - f;
    var unlock = {
      card: true,
      cardNumber: nextCards,
      stage: Math.min(2, nextCards),
      trick: null,
      trickName: null,
      accessory: null,
      accessoryName: null
    };
    if (nextCards === 1) {
      unlock.trick = "trick_bell";
      unlock.trickName = TRICKS.trick_bell.name;
      unlock.accessory = "animal_bell";
      unlock.accessoryName = upgradeName("animal_bell");
    } else if (nextCards === 2) {
      unlock.trick = "trick_bow";
      unlock.trickName = TRICKS.trick_bow.name;
      unlock.accessory = "animal_bow";
      unlock.accessoryName = upgradeName("animal_bow");
    } else if (nextCards === 3) {
      unlock.accessory = "animal_raincoat";
      unlock.accessoryName = upgradeName("animal_raincoat");
    }
    var text;
    if (remaining === 1) text = "Ещё одно кормление — и новая карточка";
    else if (remaining === 2) text = "Ещё 2 кормления — и новая карточка";
    else text = "Ещё " + remaining + " кормления — и новая карточка";
    if (unlock.accessoryName) text += " с аксессуаром «" + unlock.accessoryName + "»";
    text += ".";
    return {
      feedings: f,
      cards: cards,
      stage: stage,
      stageName: stageName(stage),
      nextAt: nextAt,
      remaining: remaining,
      next: unlock,
      text: text,
      later: true,
      noPenalty: true
    };
  }

  function describe(state, animalId) {
    var rec = peekRecord(state, animalId);
    var parts = [stageName(rec.stage), "карточки " + rec.cards];
    if (rec.stage >= 2) parts.push("трюки: колокольчик и бантик");
    else if (rec.stage === 1) parts.push("трюк: колокольчик");
    else parts.push("трюков пока нет");
    if (rec.accessory) parts.push("аксессуар: " + (upgradeShort(rec.accessory) || rec.accessory));
    return parts.join(" · ");
  }

  function getMechanic(id) {
    if (typeof id !== "string" || !MECHANIC_BY_ID[id]) return null;
    return MECHANIC_BY_ID[id];
  }

  function listAnimalUpgrades() {
    var out = [];
    var C = F.Content;
    for (var i = 0; i < UPGRADES.length; i++) {
      var u = UPGRADES[i];
      var item = {
        id: u.id,
        name: u.name,
        price: u.price,
        accessory: u.accessory,
        treat: u.treat,
        short: u.short,
        kind: "animal_upgrade"
      };
      if (C && typeof C.getCatalogById === "function") {
        try {
          var c = C.getCatalogById(u.id);
          if (isPlain(c) && c.id === u.id) {
            if (typeof c.name === "string" && c.name) item.name = c.name;
            if (typeof c.price === "number" && isFinite(c.price) && c.price >= 0) item.price = c.price;
          }
        } catch (e) { /* каталога нет — используем встроенные данные */ }
      }
      out.push(item);
    }
    return out;
  }

  function copyFood(f) {
    var opts = [];
    for (var i = 0; i < f.options.length; i++) {
      opts.push({ id: f.options[i].id, label: f.options[i].label });
    }
    return { category: f.id, label: f.label, options: opts };
  }

  function foodFor(animalId) {
    var id = normId(animalId);
    if (id === "dog" || id === "pirat") return copyFood(FOOD.bone);
    var meta = id ? ANIMAL_BY_ID[id] : null;
    var cat = meta ? meta.food : "veggies";
    return copyFood(FOOD[cat] || FOOD.veggies);
  }

  function canFeedNow(state, animalId) {
    if (!isPlain(state)) return { ok: false, reason: "invalid" };
    if (animalId !== undefined && animalId !== null) {
      if (!isOwned(state, animalId)) return { ok: false, reason: "not_owned" };
      return { ok: true, reason: null, animalId: normId(animalId) };
    }
    var list = listOwnedAnimals(state);
    if (!list.length) return { ok: false, reason: "no_animals" };
    return { ok: true, reason: null, animalId: list[0], animals: list };
  }

  function afterTaskSuggestion(state, opts) {
    opts = isPlain(opts) ? opts : {};
    var every = clampInt(opts.every, 3, 5, 3);
    var tasks = toCount(opts.taskCount != null ? opts.taskCount : opts.tasks);
    var owned = isPlain(state) ? listOwnedAnimals(state) : [];
    if (!owned.length) {
      return { show: false, reason: "no_animals", laterAllowed: true, every: every, tasks: tasks, message: "" };
    }
    if (tasks < every) {
      return {
        show: false,
        reason: "too_early",
        laterAllowed: true,
        every: every,
        tasks: tasks,
        remaining: every - tasks,
        message: ""
      };
    }
    if (opts.later === true || opts.declined === true) {
      return {
        show: false,
        reason: "later",
        laterAllowed: true,
        every: every,
        tasks: tasks,
        message: "Потом покормим — питомцы сыты и просто соскучились."
      };
    }
    if (opts.justFed === true) {
      return { show: false, reason: "just_fed", laterAllowed: true, every: every, tasks: tasks, message: "" };
    }
    return {
      show: true,
      laterAllowed: true,
      every: every,
      tasks: tasks,
      animalId: owned[0],
      animals: owned,
      message: "Покормим? Питомцы будут рады!"
    };
  }

  function miniPourGrainGrade(level, taps) {
    var target = clampInt(level, 1, 10, 3);
    var t = toCount(taps);
    var diff = t - target;
    var grade;
    var message;
    var ok = false;
    if (t === 0) {
      grade = "empty";
      message = "Насыпай зёрнышки — до риски!";
    } else if (diff < 0) {
      grade = "under";
      message = "Ещё чуть-чуть!";
    } else if (diff === 0) {
      grade = "exact";
      ok = true;
      message = "Как раз до риски — отлично!";
    } else {
      grade = "over";
      message = "Ой, лишку! Уберём горку тапом — и готово.";
    }
    return {
      ok: ok,
      grade: grade,
      status: grade,
      level: target,
      target: target,
      taps: t,
      diff: diff,
      remaining: Math.max(0, target - t),
      excess: Math.max(0, t - target),
      noPenalty: true,
      message: message
    };
  }

  function miniFetchWater(buckets, target) {
    var filled;
    var total;
    if (Array.isArray(buckets)) {
      total = clampInt(buckets.length, 1, 3, 1);
      if (target !== undefined && target !== null) total = clampInt(target, 1, 3, total);
      filled = 0;
      for (var i = 0; i < buckets.length && i < total; i++) {
        if (buckets[i]) filled++;
      }
    } else if (isPlain(buckets)) {
      filled = toCount(buckets.filled);
      total = clampInt(buckets.target != null ? buckets.target : target, 1, 3, 1);
    } else {
      filled = toCount(buckets);
      total = clampInt(target, 1, 3, 1);
    }
    var remaining = Math.max(0, total - filled);
    var excess = Math.max(0, filled - total);
    var status;
    var message;
    if (filled === 0) {
      status = "empty";
      message = "Нальём водички из колодца!";
    } else if (remaining > 0) {
      status = "partial";
      message = remaining === 1 ? "Ещё одно ведро — и готово!" : "Ещё " + remaining + " ведра — и готово!";
    } else if (excess > 0) {
      status = "extra";
      message = "Воды много — и это хорошо!";
    } else {
      status = "full";
      message = "Вода набрана — отнесём к поилке!";
    }
    var steps = [];
    for (var j = 0; j < total; j++) {
      steps.push({ index: j + 1, label: "Ведро " + (j + 1), done: j < filled });
    }
    return {
      ok: remaining === 0 && filled > 0,
      done: remaining === 0 && filled > 0,
      status: status,
      filled: filled,
      target: total,
      remaining: remaining,
      excess: excess,
      steps: steps,
      noPenalty: true,
      message: message
    };
  }

  function miniPullCarrot(pulled, target) {
    var t = clampInt(target, 1, 12, 3);
    var p = toCount(pulled);
    var remaining = Math.max(0, t - p);
    var excess = Math.max(0, p - t);
    var done = p >= t;
    var over = p > t;
    var status;
    var message;
    if (p === 0) {
      status = "empty";
      message = "Тап по ботве — выдернем морковку!";
    } else if (!done) {
      status = "partial";
      message = remaining === 1 ? "Ещё одну морковку — и всё!" : "Ещё " + remaining + " морковки — и всё!";
    } else if (over) {
      status = "extra";
      message = "И лишние морковки пригодятся!";
    } else {
      status = "done";
      message = "Морковки собраны — отнесём зверятам!";
    }
    return {
      ok: done,
      done: done,
      over: over,
      status: status,
      pulled: p,
      target: t,
      remaining: remaining,
      excess: excess,
      progress: Math.min(1, p / t),
      noPenalty: true,
      message: message
    };
  }

  F.Care = {
    MAX_EVENTS: MAX_EVENTS,
    CATALOG: MECHANICS,
    MECHANICS: MECHANICS,
    mechanics: MECHANICS,
    ANIMALS: ANIMALS,
    UPGRADES: UPGRADES,
    TRICKS: TRICKS,
    ensure: ensure,
    getAnimal: getAnimal,
    isOwned: isOwned,
    canFeed: canFeed,
    feed: feed,
    setAccessory: setAccessory,
    listAnimalUpgrades: listAnimalUpgrades,
    listOwnedAnimals: listOwnedAnimals,
    stageName: stageName,
    milestoneInfo: milestoneInfo,
    describe: describe,
    getMechanic: getMechanic,
    foodFor: foodFor,
    canFeedNow: canFeedNow,
    afterTaskSuggestion: afterTaskSuggestion,
    miniPourGrainGrade: miniPourGrainGrade,
    miniFetchWater: miniFetchWater,
    miniPullCarrot: miniPullCarrot
  };
})(window.Ferma = window.Ferma || {});
