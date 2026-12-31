(function (F) {
  "use strict";

  F.Farm = F.Farm || {};

  // Уголки полигонов/координаты нормализованы в 0..1 по фону зоны (1280×853 / 1536×1024).
  // Категории улучшений (upgrades) совпадают с accepts якорей или ставятся на decorPoints.

  var PEN_BASE = {
    roamArea: [
      [0.14, 0.42], [0.55, 0.40], [0.74, 0.48], [0.76, 0.62],
      [0.62, 0.76], [0.36, 0.78], [0.17, 0.66], [0.12, 0.52]
    ],
    anchors: [
      { id: "feeder_1", accepts: ["feeder"], label: "Кормушка 1", x: 0.293, y: 0.3485, w: 0.156, h: 0.069 },
      { id: "feeder_2", accepts: ["feeder"], label: "Кормушка 2", x: 0.475, y: 0.3485, w: 0.156, h: 0.069 },
      { id: "drinker_1", accepts: ["drinker"], label: "Поилка", x: 0.8005, y: 0.3475, w: 0.189, h: 0.071 }
    ],
    slotLabel: { feeder_1: "Кормушка 1", feeder_2: "Кормушка 2", drinker_1: "Поилка" },
    spriteOrder: ["sheep_romashka", "sheep_ram", "goat", "feeder", "drinker"],
    sprites: {
      sheep_romashka: {
        id: "sheep_romashka", itemId: "sheep_romashka", kind: "animal", label: "Овечка Ромашка",
        src: "pen/romashka", maxPerZone: 12, anchor: [0.5, 0.92], footprint: 0.055,
        start: { x: 0.42, y: 0.58 }, size: { w: 333, h: 360 }
      },
      sheep_ram: {
        id: "sheep_ram", itemId: "sheep_ram", kind: "animal", label: "Барашек Бублик",
        src: "pen/ram", maxPerZone: 2, anchor: [0.5, 0.92], footprint: 0.055,
        start: { x: 0.62, y: 0.66 }, size: { w: 328, h: 360 }
      },
      goat: {
        id: "goat", itemId: "goat", kind: "animal", label: "Козочка Мила",
        src: "pen/goat", maxPerZone: 4, anchor: [0.5, 0.92], footprint: 0.055,
        start: { x: 0.24, y: 0.62 }, size: { w: 311, h: 360 }
      },
      feeder: {
        id: "feeder", itemId: "feeder", kind: "anchor", accepts: "feeder", label: "Кормушка",
        src: "pen/feeder", anchor: [0.5, 0.8], footprint: { w: 0.14, h: 0.07 }, size: { w: 360, h: 240 }
      },
      drinker: {
        id: "drinker", itemId: "drinker", kind: "anchor", accepts: "drinker", label: "Поилка",
        src: "pen/drinker", anchor: [0.5, 0.8], footprint: { w: 0.17, h: 0.07 }, size: { w: 360, h: 216 }
      }
    }
  };

  function makeZone(def) {
    var z = {
      id: def.id,
      name: def.name,
      title: def.name,
      bgKey: "zone/" + def.id + "/background",
      emoji: def.emoji || "",
      subtitle: def.subtitle || "",
      baseLabel: def.baseLabel || "",
      opensAfter: def.opensAfter == null ? null : def.opensAfter,
      opensAfterLetter: def.opensAfterLetter == null ? null : def.opensAfterLetter,
      roamArea: def.roamArea,
      animalStarts: Array.isArray(def.animalStarts) ? def.animalStarts : null,
      anchors: def.anchors,
      anchorsById: {},
      decorPoints: def.decorPoints || [],
      animalIds: def.animalIds || [],
      upgradeZoneId: def.id,
      upgrades: def.upgrades || {},
      shortNames: def.shortNames || {},
      snapRadius: 0.08,
      animalMax: 12,
      label: def.baseLabel || def.name
    };
    z.anchorsById = {};
    z.anchors.forEach(function (a) { z.anchorsById[a.id] = a; });
    return z;
  }

  // ---------- Загон: строго из PEN_MAP, если он загружен ----------

  function buildPenZone() {
    var pm = F.Farm.PEN_MAP || PEN_BASE;
    var free = [];
    var poly = pm.roamArea;
    var pmIsIn = pm.isInPolygon || null;
    function inside(p) {
      if (pmIsIn && typeof pmIsIn === "function") return pmIsIn(p, poly);
      return pointInPolygon(p, poly);
    }
    // несколько осмысленных точек для декора внутри/у края лужка
    [[0.30, 0.68], [0.46, 0.70], [0.60, 0.68], [0.72, 0.62]].forEach(function (p) {
      if (inside({ x: p[0], y: p[1] })) free.push({ x: p[0], y: p[1] });
    });
    if (free.length < 3) {
      free = [{ x: 0.30, y: 0.66 }, { x: 0.46, y: 0.66 }, { x: 0.60, y: 0.62 }, { x: 0.40, y: 0.52 }];
    }
    var z = makeZone({
      id: "pen",
      name: "Загон для скота",
      emoji: "🐑",
      subtitle: "Луг, где гуляют овечки, барашек и козочка",
      baseLabel: "Зелёный луг и забор",
      opensAfter: null,
      opensAfterLetter: null,
      roamArea: poly,
      anchors: pm.anchors,
      decorPoints: free,
      animalIds: ["sheep_romashka", "sheep_ram", "goat"],
      shortNames: { sheep_romashka: "Ромашка", sheep_ram: "Барашек", goat: "Козочка" },
      upgrades: {
        feeder: "feeder",
        drinker: "drinker",
        shelter: "shelter",
        fence: "decor",
        hayloft: "building",
        bell: "decor"
      }
    });
    z.slotLabel = pm.slotLabel || {};
    z.spriteOrder = pm.spriteOrder || Object.keys(pm.sprites || {});
    z.sprites = pm.sprites || {};
    z.isInPolygon = pm.isInPolygon || pointInPolygon;
    z.snapRadius = typeof pm.snapRadius === "number" ? pm.snapRadius : 0.08;
    z.animalMax = typeof pm.animalMax === "number" ? pm.animalMax : 12;
    return z;
  }

  function pointInPolygon(point, polygon) {
    if (!point || !polygon || !polygon.length) return false;
    var x = point.x != null ? point.x : point[0];
    var y = point.y != null ? point.y : point[1];
    if (typeof x !== "number" || typeof y !== "number" || !isFinite(x) || !isFinite(y)) return false;
    var n = polygon.length;
    var inside = false;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var xi = polygon[i][0], yi = polygon[i][1];
      var xj = polygon[j][0], yj = polygon[j][1];
      var cross = (x - xi) * (yj - yi) - (y - yi) * (xj - xi);
      if (Math.abs(cross) < 1e-7) {
        var dot = (x - xi) * (xj - xi) + (y - yi) * (yj - yi);
        var len2 = (xj - xi) * (xj - xi) + (yj - yi) * (yj - yi);
        if (dot >= -1e-7 && dot <= len2 + 1e-7) return true;
      }
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  // ---------- Остальные 12 зон ----------

  var DEFS = [
    {
      id: "home",
      name: "Дом фермера",
      emoji: "🏠",
      subtitle: "Крыльцо, яблоня и уютный двор",
      baseLabel: "Двор у дома",
      opensAfter: null,
      opensAfterLetter: null,
      roamArea: [[0.06, 0.62], [0.35, 0.58], [0.70, 0.60], [0.96, 0.66], [0.96, 0.94], [0.05, 0.94]],
      anchors: [
        { id: "home_porch_1", label: "Крыльцо", accepts: ["porch", "building"], x: 0.62, y: 0.60, w: 0.20, h: 0.10 },
        { id: "home_tree_1", label: "У яблони", accepts: ["plant"], x: 0.08, y: 0.32, w: 0.14, h: 0.12 },
        { id: "home_yard_1", label: "Лужайка у дома", accepts: ["decor", "toy"], x: 0.28, y: 0.80, w: 0.16, h: 0.10 },
        { id: "home_gate_1", label: "У калитки", accepts: ["decor"], x: 0.12, y: 0.70, w: 0.14, h: 0.10 }
      ],
      decorPoints: [{ x: 0.20, y: 0.86 }, { x: 0.42, y: 0.78 }, { x: 0.72, y: 0.82 }, { x: 0.85, y: 0.90 }, { x: 0.55, y: 0.68 }],
      animalIds: [],
      upgrades: {
        home_porch: "porch",
        home_lantern: "decor",
        home_geranium: "plant",
        home_birdhouse: "plant",
        home_swing: "toy",
        decor_flags: "decor",
        decor_flowercart: "decor",
        decor_balloons: "decor",
        decor_familyphoto: "decor",
        decor_arch: "decor"
      },
      shortNames: {}
    },
    {
      id: "well",
      name: "Колодец",
      emoji: "💧",
      subtitle: "Студёная вода для всей фермы",
      baseLabel: "Лужок у колодца",
      opensAfter: null,
      opensAfterLetter: null,
      roamArea: [[0.06, 0.60], [0.98, 0.56], [0.98, 0.95], [0.06, 0.95]],
      anchors: [
        { id: "well_winch_1", label: "Ворот", accepts: ["winch"], x: 0.32, y: 0.30, w: 0.16, h: 0.08 },
        { id: "well_bucket_1", label: "Ведро", accepts: ["bucket", "water"], x: 0.35, y: 0.52, w: 0.10, h: 0.10 },
        { id: "well_yard_1", label: "У колодца", accepts: ["decor"], x: 0.78, y: 0.72, w: 0.16, h: 0.10 },
        { id: "well_roof_1", label: "Крыша", accepts: ["roof"], x: 0.34, y: 0.14, w: 0.18, h: 0.08 }
      ],
      decorPoints: [{ x: 0.68, y: 0.68 }, { x: 0.86, y: 0.78 }, { x: 0.55, y: 0.84 }, { x: 0.92, y: 0.62 }],
      animalIds: [],
      upgrades: {
        well_winch: "winch",
        well_crane: "winch",
        well_roof: "roof",
        well_bucket: "bucket",
        well_firefly: "decor",
        decor_sundial: "decor"
      },
      shortNames: {}
    },
    {
      id: "coop",
      name: "Курятник",
      emoji: "🐔",
      subtitle: "Домик на ножках и весёлые птички",
      baseLabel: "Двор курятника",
      opensAfter: "n1",
      opensAfterLetter: "а",
      roamArea: [[0.05, 0.62], [0.38, 0.58], [0.72, 0.66], [0.95, 0.72], [0.92, 0.94], [0.05, 0.94]],
      anchors: [
        { id: "coop_feeder_1", label: "Кормушка", accepts: ["feeder"], x: 0.22, y: 0.78, w: 0.14, h: 0.08 },
        { id: "coop_perch_1", label: "Насест", accepts: ["perch"], x: 0.66, y: 0.28, w: 0.16, h: 0.08 },
        { id: "coop_nest_1", label: "Гнёзда", accepts: ["nest"], x: 0.78, y: 0.45, w: 0.16, h: 0.08 },
        { id: "coop_house_1", label: "У домика", accepts: ["building", "lamp"], x: 0.48, y: 0.42, w: 0.14, h: 0.08 }
      ],
      decorPoints: [{ x: 0.12, y: 0.88 }, { x: 0.44, y: 0.84 }, { x: 0.74, y: 0.82 }, { x: 0.88, y: 0.90 }],
      animalIds: ["chick", "hen", "rooster"],
      shortNames: { chick: "Цыплёнок", hen: "Курочка", rooster: "Петушок" },
      upgrades: {
        coop_perch: "perch",
        coop_feeder: "feeder",
        coop_nest: "nest",
        coop_lamp: "lamp",
        coop_tower: "building"
      }
    },
    {
      id: "field",
      name: "Поле с пугалом",
      emoji: "🌾",
      subtitle: "Пшеница, рулоны и доброе пугало",
      baseLabel: "Поле и грядки",
      opensAfter: "n1",
      opensAfterLetter: "а",
      roamArea: [[0.03, 0.36], [0.78, 0.34], [0.92, 0.46], [0.90, 0.60], [0.03, 0.60]],
      anchors: [
        { id: "field_scarecrow_1", label: "Пугало", accepts: ["scarecrow"], x: 0.50, y: 0.34, w: 0.12, h: 0.12 },
        { id: "field_bed_1", label: "Грядки", accepts: ["garden"], x: 0.20, y: 0.78, w: 0.20, h: 0.12 },
        { id: "field_sun_1", label: "У подсолнухов", accepts: ["plant"], x: 0.86, y: 0.56, w: 0.14, h: 0.12 },
        { id: "field_fence_1", label: "У забора", accepts: ["decor"], x: 0.55, y: 0.60, w: 0.14, h: 0.08 }
      ],
      decorPoints: [{ x: 0.12, y: 0.86 }, { x: 0.36, y: 0.84 }, { x: 0.60, y: 0.82 }, { x: 0.80, y: 0.78 }],
      animalIds: [],
      upgrades: {
        field_scarecrow: "scarecrow",
        field_carrot: "garden",
        field_pumpkin: "garden",
        field_sunflowers: "plant",
        field_pinwheel: "decor",
        decor_meadow: "decor",
        decor_stump: "decor"
      },
      shortNames: {}
    },
    {
      id: "pond",
      name: "Прудик",
      emoji: "🦆",
      subtitle: "Вода, мостик, лодочка и рыбки",
      baseLabel: "Пруд и бережок",
      opensAfter: "n2",
      opensAfterLetter: "б",
      roamArea: [[0.12, 0.36], [0.62, 0.34], [0.88, 0.40], [0.92, 0.70], [0.60, 0.92], [0.18, 0.90], [0.06, 0.66]],
      animalStarts: [
        [0.15, 0.62], [0.383, 0.62], [0.617, 0.62], [0.85, 0.62],
        [0.22, 0.88], [0.355, 0.88], [0.49, 0.88], [0.625, 0.88]
      ],
      anchors: [
        { id: "pond_bridge_1", label: "Мостик", accepts: ["bridge"], x: 0.58, y: 0.22, w: 0.14, h: 0.08 },
        { id: "pond_boat_1", label: "Лодка", accepts: ["boat"], x: 0.80, y: 0.62, w: 0.16, h: 0.10 },
        { id: "pond_reeds_1", label: "Камыши", accepts: ["plant"], x: 0.44, y: 0.28, w: 0.14, h: 0.08 },
        { id: "pond_shore_1", label: "Берег", accepts: ["feeder", "gazebo"], x: 0.62, y: 0.36, w: 0.14, h: 0.08 }
      ],
      decorPoints: [{ x: 0.28, y: 0.86 }, { x: 0.48, y: 0.90 }, { x: 0.68, y: 0.84 }, { x: 0.86, y: 0.34 }],
      animalIds: ["goldfish", "carp", "duck", "goose"],
      shortNames: { goldfish: "Золотая рыбка", carp: "Карп", duck: "Уточка", goose: "Гусь" },
      upgrades: {
        pond_bridge: "bridge",
        pond_reeds: "plant",
        pond_fountain: "water",
        pond_feeder: "feeder",
        pond_boat: "boat",
        pond_gazebo: "gazebo",
        decor_fireflies: "decor"
      }
    },
    {
      id: "ambarn",
      name: "Амбар",
      emoji: "🌰",
      subtitle: "Зерно, мешки и хомяк Федя",
      baseLabel: "Двор амбара",
      opensAfter: "n3",
      opensAfterLetter: "в",
      roamArea: [[0.04, 0.68], [0.32, 0.62], [0.72, 0.64], [0.96, 0.72], [0.96, 0.94], [0.04, 0.94]],
      anchors: [
        { id: "ambarn_shelves_1", label: "Полки", accepts: ["shelves"], x: 0.50, y: 0.34, w: 0.16, h: 0.10 },
        { id: "ambarn_chest_1", label: "Сундук", accepts: ["chest"], x: 0.72, y: 0.62, w: 0.14, h: 0.10 },
        { id: "ambarn_lantern_1", label: "Фонарь", accepts: ["lamp", "decor"], x: 0.66, y: 0.26, w: 0.10, h: 0.06 },
        { id: "ambarn_yard_1", label: "У амбара", accepts: ["scales", "stairs"], x: 0.30, y: 0.78, w: 0.16, h: 0.10 }
      ],
      decorPoints: [{ x: 0.16, y: 0.86 }, { x: 0.44, y: 0.84 }, { x: 0.68, y: 0.86 }, { x: 0.86, y: 0.84 }],
      animalIds: ["hamster"],
      shortNames: { hamster: "Хомяк Федя" },
      upgrades: {
        ambarn_shelves: "shelves",
        ambarn_chest: "chest",
        ambarn_lantern: "lamp",
        ambarn_stairs: "stairs",
        ambarn_scales: "scales"
      }
    },
    {
      id: "cowshed",
      name: "Коровник",
      emoji: "🐄",
      subtitle: "Стойла, ясли и коровы Зорька с Ночкой",
      baseLabel: "Двор коровника",
      opensAfter: "n3",
      opensAfterLetter: "в",
      roamArea: [[0.16, 0.62], [0.78, 0.62], [0.90, 0.76], [0.82, 0.94], [0.18, 0.94], [0.10, 0.78]],
      anchors: [
        { id: "cowshed_stall_1", label: "Стойло", accepts: ["stall"], x: 0.56, y: 0.42, w: 0.16, h: 0.10 },
        { id: "cowshed_manger_1", label: "Ясли", accepts: ["feeder"], x: 0.38, y: 0.40, w: 0.12, h: 0.08 },
        { id: "cowshed_drinker_1", label: "Поилка", accepts: ["drinker"], x: 0.72, y: 0.36, w: 0.10, h: 0.08 },
        { id: "cowshed_barn_1", label: "У сарая", accepts: ["decor", "building"], x: 0.86, y: 0.50, w: 0.12, h: 0.10 }
      ],
      decorPoints: [{ x: 0.22, y: 0.86 }, { x: 0.42, y: 0.86 }, { x: 0.62, y: 0.86 }, { x: 0.82, y: 0.82 }],
      animalIds: ["calf", "cow_zorka", "cow_nochka"],
      shortNames: { calf: "Телёнок", cow_zorka: "Зорька", cow_nochka: "Ночка" },
      upgrades: {
        cowshed_manger: "feeder",
        cowshed_drinker: "drinker",
        cowshed_stall: "stall",
        cowshed_propeller: "decor",
        cowshed_milk: "decor"
      }
    },
    {
      id: "tractor",
      name: "Сарай с трактором",
      emoji: "🚜",
      subtitle: "Трактор «Силач» и мастерская",
      baseLabel: "Пол в сарае",
      opensAfter: "b",
      opensAfterLetter: "г",
      roamArea: [[0.06, 0.64], [0.94, 0.62], [0.96, 0.94], [0.04, 0.94]],
      anchors: [
        { id: "tractor_inside_1", label: "У трактора", accepts: ["trailer", "wash", "coloring"], x: 0.62, y: 0.62, w: 0.16, h: 0.10 },
        { id: "tractor_wall_1", label: "Стена сарая", accepts: ["coloring", "toolbox"], x: 0.40, y: 0.30, w: 0.16, h: 0.10 },
        { id: "tractor_entry_1", label: "У входа", accepts: ["bike", "decor"], x: 0.16, y: 0.58, w: 0.14, h: 0.10 },
        { id: "tractor_lamp_1", label: "Фары", accepts: ["lamp", "decor"], x: 0.63, y: 0.20, w: 0.12, h: 0.06 }
      ],
      decorPoints: [{ x: 0.24, y: 0.80 }, { x: 0.48, y: 0.84 }, { x: 0.72, y: 0.82 }, { x: 0.88, y: 0.86 }],
      animalIds: [],
      upgrades: {
        tractor_trailer: "trailer",
        tractor_headlights: "lamp",
        tractor_wash: "wash",
        tractor_toolbox: "toolbox",
        tractor_bike: "bike",
        tractor_coloring: "coloring"
      },
      shortNames: {}
    },
    {
      id: "stable",
      name: "Конюшня",
      emoji: "🐴",
      subtitle: "Стойла, сёдла и лошадки",
      baseLabel: "Двор конюшни",
      opensAfter: "a",
      opensAfterLetter: "д",
      roamArea: [[0.04, 0.58], [0.30, 0.56], [0.56, 0.72], [0.62, 0.94], [0.04, 0.94]],
      anchors: [
        { id: "stable_stall_1", label: "Стойло", accepts: ["stall"], x: 0.44, y: 0.40, w: 0.14, h: 0.10 },
        { id: "stable_feeder_1", label: "Кормушка и поилка", accepts: ["feeder", "drinker"], x: 0.72, y: 0.64, w: 0.14, h: 0.10 },
        { id: "stable_saddle_1", label: "Сёдла", accepts: ["saddle"], x: 0.36, y: 0.42, w: 0.10, h: 0.08 },
        { id: "stable_gate_1", label: "У ворот", accepts: ["gate", "decor", "plant"], x: 0.14, y: 0.52, w: 0.14, h: 0.10 }
      ],
      decorPoints: [{ x: 0.14, y: 0.82 }, { x: 0.30, y: 0.86 }, { x: 0.46, y: 0.86 }, { x: 0.62, y: 0.88 }],
      animalIds: ["pony", "horse_raduga"],
      shortNames: { pony: "Пони Пряник", horse_raduga: "Радуга" },
      upgrades: {
        stable_stall: "stall",
        stable_feeder: "feeder",
        stable_saddle: "saddle",
        stable_carrotbox: "plant",
        stable_gate: "gate",
        stable_blanket: "decor"
      }
    },
    {
      id: "doghouse",
      name: "Будка Пирата",
      emoji: "🐕",
      subtitle: "Уютный уголок верного Пирата",
      baseLabel: "Двор у будки",
      opensAfter: "a",
      opensAfterLetter: "д",
      roamArea: [[0.05, 0.60], [0.30, 0.58], [0.60, 0.62], [0.92, 0.66], [0.95, 0.92], [0.06, 0.94]],
      anchors: [
        { id: "doghouse_house_1", label: "Будка", accepts: ["house", "building"], x: 0.76, y: 0.40, w: 0.16, h: 0.12 },
        { id: "doghouse_porch_1", label: "У крыльца", accepts: ["decor", "toy"], x: 0.36, y: 0.52, w: 0.14, h: 0.10 },
        { id: "doghouse_bench_1", label: "У скамейки", accepts: ["decor", "bowl"], x: 0.14, y: 0.62, w: 0.14, h: 0.10 },
        { id: "doghouse_yard_1", label: "Двор", accepts: ["toy", "rug"], x: 0.50, y: 0.78, w: 0.14, h: 0.10 }
      ],
      decorPoints: [{ x: 0.20, y: 0.86 }, { x: 0.38, y: 0.86 }, { x: 0.56, y: 0.84 }, { x: 0.72, y: 0.86 }],
      animalIds: [],
      upgrades: {
        doghouse_teremok: "house",
        doghouse_rug: "rug",
        doghouse_bowl: "bowl",
        doghouse_ball: "toy",
        doghouse_balcony: "house"
      },
      shortNames: {}
    },
    {
      id: "garden",
      name: "Сад",
      emoji: "🌳",
      subtitle: "Яблоня, грядки и кролик Пушок",
      baseLabel: "Лужайка в саду",
      opensAfter: "c",
      opensAfterLetter: "е",
      roamArea: [[0.16, 0.56], [0.55, 0.52], [0.60, 0.64], [0.50, 0.80], [0.20, 0.80]],
      anchors: [
        { id: "garden_tree_1", label: "Яблоня", accepts: ["plant"], x: 0.10, y: 0.30, w: 0.14, h: 0.12 },
        { id: "garden_beds_1", label: "Грядки", accepts: ["garden", "greenhouse"], x: 0.78, y: 0.72, w: 0.18, h: 0.12 },
        { id: "garden_lawn_1", label: "Лужайка", accepts: ["bench", "toy"], x: 0.36, y: 0.62, w: 0.14, h: 0.10 },
        { id: "garden_fence_1", label: "У забора", accepts: ["plant", "decor"], x: 0.50, y: 0.44, w: 0.14, h: 0.08 }
      ],
      decorPoints: [{ x: 0.24, y: 0.74 }, { x: 0.40, y: 0.78 }, { x: 0.56, y: 0.76 }, { x: 0.70, y: 0.86 }, { x: 0.14, y: 0.86 }],
      animalIds: ["rabbit"],
      shortNames: { rabbit: "Кролик Пушок" },
      upgrades: {
        garden_apple: "plant",
        garden_cherry: "plant",
        garden_currants: "plant",
        garden_greenhouse: "greenhouse",
        garden_bench: "bench",
        garden_nestsweing: "toy"
      }
    },
    {
      id: "apiary",
      name: "Пасека",
      emoji: "🐝",
      subtitle: "Ульи, цветы и пчёлки-труженицы",
      baseLabel: "Цветущий луг",
      opensAfter: "d",
      opensAfterLetter: "ж",
      roamArea: [[0.05, 0.62], [0.92, 0.60], [0.94, 0.92], [0.06, 0.92]],
      anchors: [
        { id: "apiary_hive_1", label: "Улей", accepts: ["hive"], x: 0.22, y: 0.50, w: 0.14, h: 0.12 },
        { id: "apiary_extractor_1", label: "Медогонка", accepts: ["extractor"], x: 0.74, y: 0.48, w: 0.14, h: 0.10 },
        { id: "apiary_house_1", label: "Домик пасечника", accepts: ["house"], x: 0.86, y: 0.30, w: 0.14, h: 0.12 },
        { id: "apiary_meadow_1", label: "Цветник", accepts: ["plant", "decor"], x: 0.48, y: 0.74, w: 0.16, h: 0.10 }
      ],
      decorPoints: [{ x: 0.14, y: 0.82 }, { x: 0.36, y: 0.84 }, { x: 0.58, y: 0.84 }, { x: 0.78, y: 0.86 }],
      animalIds: [],
      upgrades: {
        apiary_hive2: "hive",
        apiary_hive3: "hive",
        apiary_flowers: "plant",
        apiary_extractor: "extractor",
        apiary_keeper: "house"
      },
      shortNames: {}
    }
  ];

  var ZONES = [buildPenZone()];

  // Канонический порядок id (M2/M3_CONTRACTS §2): home, pen, well, coop, field, pond, ambarn, cowshed, tractor, stable, doghouse, garden, apiary
  var BY_ID = {};
  BY_ID.pen = ZONES[0];
  DEFS.forEach(function (d) {
    var z = makeZone(d);
    BY_ID[z.id] = z;
  });

  var ORDER_IDS = ["home", "pen", "well", "coop", "field", "pond", "ambarn", "cowshed", "tractor", "stable", "doghouse", "garden", "apiary"];
  ZONES = ORDER_IDS.map(function (id) { return BY_ID[id]; }).filter(function (z) { return !!z; });

  F.Farm.ZONES = ZONES;
  F.Farm.ZONES_BY_ID = BY_ID;

  F.Farm.getZone = function (id) {
    if (id == null) return null;
    id = String(id);
    return Object.prototype.hasOwnProperty.call(BY_ID, id) ? BY_ID[id] : null;
  };

  F.Farm.getZoneIds = function () {
    return ZONES.map(function (z) { return z.id; });
  };

  // ---------- M4-D: спрайты всех 17 животных и иконки улучшений ----------

  // Ключи ассетов FERMA_ASSETS: у загона — готовые pen/*, у остальных 14 — animal/<id>.
  var ANIMAL_SPRITES = {
    sheep_romashka: "pen/romashka",
    sheep_ram: "pen/ram",
    goat: "pen/goat",
    chick: "animal/chick",
    hen: "animal/hen",
    rooster: "animal/rooster",
    goldfish: "animal/goldfish",
    carp: "animal/carp",
    duck: "animal/duck",
    goose: "animal/goose",
    hamster: "animal/hamster",
    calf: "animal/calf",
    cow_zorka: "animal/cow_zorka",
    cow_nochka: "animal/cow_nochka",
    pony: "animal/pony",
    horse_raduga: "animal/horse_raduga",
    rabbit: "animal/rabbit"
  };

  F.Farm.ANIMAL_SPRITES = ANIMAL_SPRITES;

  // Относительный размер животного на ферме и в витринах: цыплёнок меньше курицы,
  // жеребёнок и телёнок меньше взрослых и т.п.
  var ANIMAL_SCALE = {
    chick: 0.55, hamster: 0.62, rabbit: 0.72, goldfish: 0.68, carp: 0.82,
    duck: 0.84, hen: 0.95, rooster: 1.0, goose: 1.0,
    sheep_romashka: 0.95, sheep_ram: 1.0, goat: 0.94,
    calf: 1.15, pony: 1.0, cow_zorka: 1.35, cow_nochka: 1.35, horse_raduga: 1.35
  };

  F.Farm.ANIMAL_SCALE = ANIMAL_SCALE;

  F.Farm.animalDisplayScale = function (itemId) {
    if (itemId == null) return 1;
    var k = String(itemId);
    if (Object.prototype.hasOwnProperty.call(ANIMAL_SCALE, k)) return ANIMAL_SCALE[k];
    return 1;
  };

  F.Farm.animalSpriteKey = function (itemId) {
    if (itemId == null) return null;
    var key = String(itemId);
    return Object.prototype.hasOwnProperty.call(ANIMAL_SPRITES, key) ? ANIMAL_SPRITES[key] : null;
  };

  // M11-C В8: спрайты детёнышей (ключи baby/<id>), взрослые — ANIMAL_SPRITES.
  var BABY_SPRITES = {};
  Object.keys(ANIMAL_SPRITES).forEach(function (id) { BABY_SPRITES[id] = "baby/" + id; });
  F.Farm.BABY_SPRITES = BABY_SPRITES;
  F.Farm.animalBabyKey = function (itemId) {
    if (itemId == null) return null;
    var key = String(itemId);
    return Object.prototype.hasOwnProperty.call(BABY_SPRITES, key) ? BABY_SPRITES[key] : null;
  };
  F.Farm.animalSpriteKeyForGrowth = function (itemId, growth) {
    if (Number(growth) === 0) {
      var bk = F.Farm.animalBabyKey(itemId);
      if (bk) return bk;
    }
    return F.Farm.animalSpriteKey(itemId);
  };

  // M11-C В8 (уточнение владельца): стадии берутся из движка ухода (care.stage 0/1/2),
  // growth-механика не вводится. baby = Малыш, juvenile = Подросток, adult = Взрослый.
  var STAGE_SPRITE_PREFIX = ["baby/", "juvenile/", ""];
  F.Farm.animalStageName = function (stage) {
    var s = Number(stage);
    if (!isFinite(s) || s <= 0) return "baby";
    if (s === 1) return "juvenile";
    return "adult";
  };
  F.Farm.animalSpriteKeyForStage = function (itemId, stage) {
    if (itemId == null) return null;
    var key = String(itemId);
    var s = Number(stage);
    var name = F.Farm.animalStageName(s);
    if (name === "adult") return F.Farm.animalSpriteKey(itemId);
    var prefix = name === "baby" ? "baby/" : "juvenile/";
    var full = prefix + key;
    return Object.prototype.hasOwnProperty.call(ANIMAL_SPRITES, key) ? full : F.Farm.animalSpriteKey(itemId);
  };

  // Тематические иконки-эмодзи для бейджей улучшений (категории из zone.upgrades).
  var UPGRADE_ICONS = {
    porch: "🏡", lamp: "💡", plant: "🌿", toy: "🧸", decor: "✨",
    winch: "⚙️", roof: "🏠", bucket: "🪣", water: "⛲",
    feeder: "🌾", drinker: "💧", perch: "🪜", nest: "🥚", building: "🏠",
    scarecrow: "🧍", garden: "🥕",
    bridge: "🌉", boat: "🛶", gazebo: "⛺",
    shelves: "🗄️", chest: "📦", stairs: "🪜", scales: "⚖️",
    stall: "🛖", propeller: "🌀", wash: "🧼", toolbox: "🧰", bike: "🚲", coloring: "🎨",
    gate: "🚪", saddle: "🐎", greenhouse: "🪴", bench: "🪑",
    rug: "🛏️", bowl: "🥣", house: "🏠", hive: "🐝", extractor: "🍯",
    shelter: "⛺", fence: "🪵", hayloft: "🌾", bell: "🔔", trailer: "🚛"
  };

  F.Farm.UPGRADE_ICONS = UPGRADE_ICONS;

  F.Farm.upgradeIcon = function (category, fallback) {
    if (category != null && Object.prototype.hasOwnProperty.call(UPGRADE_ICONS, String(category))) {
      return UPGRADE_ICONS[String(category)];
    }
    return fallback || "✨";
  };

  // Иконка улучшения по его id с учётом зоны (category = zone.upgrades[id]).
  F.Farm.iconForUpgrade = function (itemId, zoneId) {
    var z = itemId && zoneId ? BY_ID[zoneId] : null;
    if (!z) {
      for (var i = 0; i < ZONES.length; i++) {
        if (ZONES[i].upgrades && Object.prototype.hasOwnProperty.call(ZONES[i].upgrades, itemId)) {
          z = ZONES[i];
          break;
        }
      }
    }
    var cat = z && z.upgrades ? z.upgrades[itemId] : null;
    return F.Farm.upgradeIcon(cat, "✨");
  };
})(window.Ferma = window.Ferma || {});
