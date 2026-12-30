(function (F) {
  "use strict";

  F.Farm = F.Farm || {};

  function isInPolygon(point, polygon) {
    if (!point || !polygon || !polygon.length) return false;
    var x = point.x != null ? point.x : point[0];
    var y = point.y != null ? point.y : point[1];
    if (typeof x !== "number" || typeof y !== "number" || !isFinite(x) || !isFinite(y)) return false;
    var n = polygon.length;
    var inside = false;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var xi = polygon[i][0], yi = polygon[i][1];
      var xj = polygon[j][0], yj = polygon[j][1];
      // точка на границе считается внутри
      var cross = (x - xi) * (yj - yi) - (y - yi) * (xj - xi);
      if (Math.abs(cross) < 1e-7) {
        var dot = (x - xi) * (xj - xi) + (y - yi) * (yj - yi);
        var len2 = (xj - xi) * (xj - xi) + (yj - yi) * (yj - yi);
        if (dot >= -1e-7 && dot <= len2 + 1e-7) return true;
      }
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }

  var PEN_MAP = {
    imageWidth: 1536,
    imageHeight: 1024,
    aspect: 1536 / 1024,
    animalMax: 12,
    snapRadius: 0.08,
    roamArea: [
      [0.14, 0.42], [0.55, 0.40], [0.74, 0.48], [0.76, 0.62],
      [0.62, 0.76], [0.36, 0.78], [0.17, 0.66], [0.12, 0.52]
    ],
    anchors: [
      { id: "feeder_1", accepts: ["feeder"], label: "Кормушка 1", x: 0.293, y: 0.3485, w: 0.156, h: 0.069 },
      { id: "feeder_2", accepts: ["feeder"], label: "Кормушка 2", x: 0.475, y: 0.3485, w: 0.156, h: 0.069 },
      { id: "drinker_1", accepts: ["drinker"], label: "Поилка", x: 0.8005, y: 0.3475, w: 0.189, h: 0.071 }
    ],
    slotLabel: {
      feeder_1: "Кормушка 1",
      feeder_2: "Кормушка 2",
      drinker_1: "Поилка"
    },
    spriteOrder: ["sheep_romashka", "sheep_ram", "goat", "feeder", "drinker"],
    sprites: {
      sheep_romashka: {
        id: "sheep_romashka",
        itemId: "sheep_romashka",
        kind: "animal",
        label: "Овечка Ромашка",
        src: "pen/romashka",
        maxPerZone: 12,
        anchor: [0.5, 0.92],
        footprint: 0.055,
        start: { x: 0.42, y: 0.58 },
        size: { w: 333, h: 360 }
      },
      sheep_ram: {
        id: "sheep_ram",
        itemId: "sheep_ram",
        kind: "animal",
        label: "Барашек Бублик",
        src: "pen/ram",
        maxPerZone: 2,
        anchor: [0.5, 0.92],
        footprint: 0.055,
        start: { x: 0.62, y: 0.66 },
        size: { w: 328, h: 360 }
      },
      goat: {
        id: "goat",
        itemId: "goat",
        kind: "animal",
        label: "Козочка Мила",
        src: "pen/goat",
        maxPerZone: 4,
        anchor: [0.5, 0.92],
        footprint: 0.055,
        start: { x: 0.24, y: 0.62 },
        size: { w: 311, h: 360 }
      },
      feeder: {
        id: "feeder",
        itemId: "feeder",
        kind: "anchor",
        accepts: "feeder",
        label: "Кормушка",
        src: "pen/feeder",
        anchor: [0.5, 0.8],
        footprint: { w: 0.14, h: 0.07 },
        size: { w: 360, h: 240 }
      },
      drinker: {
        id: "drinker",
        itemId: "drinker",
        kind: "anchor",
        accepts: "drinker",
        label: "Поилка",
        src: "pen/drinker",
        anchor: [0.5, 0.8],
        footprint: { w: 0.17, h: 0.07 },
        size: { w: 360, h: 216 }
      }
    },
    isInPolygon: isInPolygon
  };

  PEN_MAP.anchorsById = {};
  PEN_MAP.anchors.forEach(function (a) {
    PEN_MAP.anchorsById[a.id] = a;
  });

  F.Farm.PEN_MAP = PEN_MAP;
})(window.Ferma = window.Ferma || {});
