(function (F) {
  "use strict";

  F.Farm = F.Farm || {};

  var VIEW_W = 1536;
  var VIEW_H = 1024;
  var BOARD_W = 1080;
  var BOARD_H = 1440;
  var CELL = 90;
  var DRAG_THRESHOLD = 5;
  var HINT_MS = 2200;
  var WANDER_SPEED = 0.03;
  var MAX_ZONE_ANIMALS = 12;

  // M11-C В9: кормление-«дразнилка» — лакомство кладут в точку зоны, животные медленно идут и едят.
  var TEASE_WALK_SPEED = 0.18;      // базовая скорость шага (единицы карты/с)
  var TEASE_WALK_MIN_S = 3.0;       // путь через зону занимает ~3–6 с
  var TEASE_WALK_MAX_S = 6.0;
  var TEASE_ARRIVE_DIST = 0.035;    // «дошёл до еды»
  var TEASE_MAX_WALKERS = 3;        // не толпой: максимум 3 на порцию
  var TEASE_EAT_S = 1.6;            // жевание (В7-цикл на canvas)
  var TEASE_EAT_FAST_S = 0.9;       // миска прямо на животном — быстрый путь
  var TEASE_REDUCED_EAT_MS = 700;   // reduced motion: короткое жевание таймером
  var TEASE_SNIFF_S = 0.7;          // второй у еды — понюхал и уходит
  var TEASE_LEAVE_MAX_S = 9;        // лимит возврата «ни с чем»
  var TEASE_FOOD_MAX = 2;           // активных порций одновременно
  var TEASE_FOOD_TTL_S = 60;        // несъеденная порция исчезает
  var TEASE_BODY_CLEAR = 0.045;     // «тело» животного при обходе препятствий
  var TEASE_LOOKAHEAD = 0.075;      // дальность взгляда при обходе
  var TEASE_HAPPY_S = 1.3;          // довольный прыжок после еды
  var FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

  var OVERVIEW_ZONES = [
    { id: "garden", title: "Сад", c0: 0, r0: 0, c1: 2, r1: 2, after: "е", color: "#9ec97f" },
    { id: "apiary", title: "Пасека", c0: 3, r0: 0, c1: 5, r1: 2, after: "ж", color: "#e6c65c" },
    { id: "ambarn", title: "Амбар", c0: 7, r0: 0, c1: 11, r1: 2, after: "в", color: "#c79a68" },
    { id: "coop", title: "Курятник", c0: 0, r0: 3, c1: 2, r1: 5, after: "а", color: "#e9a56b" },
    { id: "field", title: "Поле с пугалом", c0: 3, r0: 3, c1: 6, r1: 6, after: "а", color: "#e3cf6f" },
    { id: "pond", title: "Прудик", c0: 7, r0: 3, c1: 11, r1: 6, after: "б", color: "#7fbfe0" },
    { id: "cowshed", title: "Коровник", c0: 0, r0: 6, c1: 2, r1: 8, after: "в", color: "#dd8b78" },
    { id: "tractor", title: "Сарай с трактором", c0: 4, r0: 7, c1: 6, r1: 9, after: "г", color: "#9fb58a" },
    { id: "stable", title: "Конюшня", c0: 8, r0: 7, c1: 11, r1: 9, after: "д", color: "#c9a97c" },
    { id: "home", title: "Дом фермера", c0: 0, r0: 9, c1: 3, r1: 12, after: null, color: "#e8b878" },
    { id: "well", title: "Колодец", c0: 4, r0: 10, c1: 6, r1: 12, after: null, color: "#8fc2d9" },
    { id: "doghouse", title: "Будка Пирата", c0: 1, r0: 13, c1: 3, r1: 15, after: "д", color: "#d8b08c" },
    { id: "pen", title: "Загон для скота", c0: 7, r0: 10, c1: 11, r1: 13, after: null, color: "#9ccf6b" }
  ];

  F.Farm.OVERVIEW_ZONES = OVERVIEW_ZONES;

  function isNum(v) { return typeof v === "number" && isFinite(v); }
  function clampNum(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function nowMs() {
    if (typeof performance !== "undefined" && performance && typeof performance.now === "function") return performance.now();
    return Date.now();
  }

  function createView(opts) {
    opts = opts || {};
    var canvas = opts.canvas;
    if (!canvas) throw new Error("createView: не передан canvas");
    var state = opts.state;
    if (!state || typeof state !== "object") throw new Error("createView: не передано состояние");
    var map = F.Farm.PEN_MAP;
    var Placement = F.Farm.Placement;
    if (!map) throw new Error("createView: не загружена карта загона (pen_map.js)");
    if (!Placement) throw new Error("createView: не загружен модуль расстановки (placement.js)");

    var assets = opts.assets || (typeof window !== "undefined" && window.FERMA_ASSETS) || {};
    var onStateChange = typeof opts.onStateChange === "function" ? opts.onStateChange : null;
    var onZoneOpen = typeof opts.onZoneOpen === "function" ? opts.onZoneOpen : null;
    var onTeaseEat = typeof opts.onTeaseEat === "function" ? opts.onTeaseEat : null;
    var onTeaseChew = typeof opts.onTeaseChew === "function" ? opts.onTeaseChew : null;

    var ctx = null;
    try { ctx = canvas.getContext ? canvas.getContext("2d") : null; } catch (err) { ctx = null; }

    var mode = "overview";
    var currentZoneId = "pen";
    var edit = false;
    var selectedId = null;
    var dragging = null;
    var downInfo = null;
    var editSnapshot = null;
    var hint = null;
    var hintTimer = null;
    var cssW = 800, cssH = 600, dpr = 1;
    var backingW = 0, backingH = 0;
    var viewRect = { x: 0, y: 0, w: 800, h: 600, s: 0.52 };
    var rafId = null, rafKind = null;
    var destroyed = false;
    var lastTs = 0;
    var lastDrawOrder = [];
    var visuals = {};
    var lastSpriteMetrics = {};
    var images = {};
    var zoneBgs = {};
    var overviewMeadow = { img: null, ready: false, failed: false, src: null, started: false };
    var lastOverviewMetrics = null;
    var assetsLoaded = { "pen/background": false, "pen/romashka": false, "pen/ram": false, "pen/goat": false, "pen/feeder": false, "pen/drinker": false };
    var ro = null;
    // M11-C В9: состояние «дразнилки» — порции лакомства и идущие к ним животные
    var tease = { foods: [], seq: 0, clock: 0, timers: [] };

    try {
      if (canvas.style && "touchAction" in canvas.style) canvas.style.touchAction = "none";
    } catch (err) {}

    Placement.sync(state);

    // ---------- ассеты ----------

    function resolveAsset(key) {
      if (assets && typeof assets === "object" && typeof assets[key] === "string" && assets[key]) return assets[key];
      return null;
    }

    function resolveBgSrc(zoneId) {
      var primary = resolveAsset("zone/" + zoneId + "/background");
      if (primary) return primary;
      if (zoneId === "pen") {
        var legacy = resolveAsset("pen/background");
        if (legacy) return legacy;
      }
      return null;
    }

    function startImageLoad(rec, src, onDone) {
      rec.started = true;
      if (!src || typeof Image === "undefined") {
        rec.failed = true;
        rec.ready = false;
        return;
      }
      try {
        var img = new Image();
        rec.img = img;
        rec.src = src;
        img.onload = function () {
          if (destroyed) return;
          rec.ready = true;
          rec.failed = false;
          if (onDone) onDone(true);
          draw();
        };
        img.onerror = function () {
          rec.failed = true;
          rec.ready = false;
          if (onDone) onDone(false);
        };
        img.src = src;
      } catch (err) {
        rec.failed = true;
        rec.ready = false;
      }
    }

    function loadImages() {
      var PEN_SPRITE_KEYS = ["pen/romashka", "pen/ram", "pen/goat", "pen/feeder", "pen/drinker"];
      // фон загона: сначала новый ключ zone/pen/background, затем старый pen/background
      var bgRec = { img: null, ready: false, failed: false, src: null };
      images["pen/background"] = bgRec;
      startImageLoad(bgRec, resolveBgSrc("pen"), function (ok) {
        assetsLoaded["pen/background"] = ok;
      });
      PEN_SPRITE_KEYS.forEach(function (key) {
        var src = resolveAsset(key);
        var rec = { img: null, ready: false, failed: false, src: null };
        images[key] = rec;
        startImageLoad(rec, src, function (ok) {
          assetsLoaded[key] = ok;
        });
      });
    }

    function getBgRec(zoneId) {
      if (!zoneId || zoneId === "pen") return images["pen/background"] || null;
      if (!zoneBgs[zoneId]) zoneBgs[zoneId] = { img: null, ready: false, failed: false, src: null, started: false };
      return zoneBgs[zoneId];
    }

    function ensureZoneBg(zoneId) {
      if (!zoneId || zoneId === "pen") return;
      var rec = getBgRec(zoneId);
      if (!rec || rec.started) return;
      rec.started = true;
      var src = resolveBgSrc(zoneId);
      if (!src) { rec.failed = true; return; }
      startImageLoad(rec, src, null);
    }

    function ensureMeadow() {
      if (overviewMeadow.started) return;
      overviewMeadow.started = true;
      var src = resolveAsset("overview/meadow");
      if (!src) { overviewMeadow.failed = true; return; }
      startImageLoad(overviewMeadow, src, null);
    }

    // Карта обзора показывает все 13 локаций-карточек, поэтому их фоны грузим все сразу
    // (onload сам перерисует draw()); сам вход в зону по-прежнему ничего не грузит повторно.
    function ensureOverviewAssets() {
      ensureMeadow();
      OVERVIEW_ZONES.forEach(function (z) { ensureZoneBg(z.id); });
    }

    // M11-C В8 (уточнение): спрайт по стадии ухода — baby/juvenile/adult; сейвы без stage = взрослый.
    function animalStageFor(itemId) {
      try {
        if (state && state.care && Object.prototype.hasOwnProperty.call(state.care, itemId)) {
          var raw = state.care[itemId];
          if (raw && typeof raw === "object" && Object.prototype.hasOwnProperty.call(raw, "stage")) {
            var s = Number(raw.stage);
            if (isFinite(s)) return s <= 0 ? "baby" : (s === 1 ? "juvenile" : "adult");
          }
          return "adult";
        }
      } catch (eSt) {}
      return "adult";
    }
    function animalSpriteKeyFor(itemId) {
      if (F.Farm && typeof F.Farm.animalSpriteKeyForStage === "function") {
        var name = animalStageFor(itemId);
        var kg = F.Farm.animalSpriteKeyForStage(itemId, name === "baby" ? 0 : (name === "juvenile" ? 1 : 2));
        if (kg) return kg;
      }
      if (F.Farm && typeof F.Farm.animalSpriteKey === "function") {
        var k = F.Farm.animalSpriteKey(itemId);
        if (k) return k;
      }
      var def = map && map.sprites ? map.sprites[itemId] : null;
      return def && def.src ? def.src : null;
    }

    function ensureSpriteImage(key) {
      if (!key) return null;
      if (images[key]) return images[key];
      var src = resolveAsset(key);
      var rec = { img: null, ready: false, failed: false, src: src || null, started: true };
      images[key] = rec;
      if (!src) {
        rec.failed = true;
        return rec;
      }
      startImageLoad(rec, src, function () {
        if (!destroyed) draw();
      });
      return rec;
    }

    // ---------- данные зон ----------

    function zoneDef(zoneId) {
      if (!zoneId) return null;
      if (F.Farm && typeof F.Farm.getZone === "function") {
        var z = F.Farm.getZone(zoneId);
        if (z) return z;
      }
      if (zoneId === "pen" && map) {
        return {
          id: "pen",
          name: "Загон для скота",
          title: "Загон для скота",
          emoji: "",
          bgKey: "zone/pen/background",
          roamArea: map.roamArea,
          anchors: map.anchors,
          anchorsById: map.anchorsById,
          decorPoints: [],
          animalIds: ["sheep_romashka", "sheep_ram", "goat"],
          upgrades: { feeder: "feeder", drinker: "drinker", shelter: "shelter", fence: "decor", hayloft: "building", bell: "decor" },
          shortNames: { sheep_romashka: "Ромашка", sheep_ram: "Барашек", goat: "Козочка" },
          sprites: map.sprites,
          spriteOrder: map.spriteOrder
        };
      }
      for (var i = 0; i < OVERVIEW_ZONES.length; i++) {
        if (OVERVIEW_ZONES[i].id === zoneId) {
          var ov = OVERVIEW_ZONES[i];
          return {
            id: ov.id,
            name: ov.title,
            title: ov.title,
            emoji: "",
            bgKey: "zone/" + ov.id + "/background",
            roamArea: [[0.1, 0.5], [0.9, 0.5], [0.9, 0.9], [0.1, 0.9]],
            anchors: [],
            anchorsById: {},
            decorPoints: [{ x: 0.5, y: 0.72 }],
            animalIds: [],
            upgrades: {},
            shortNames: {}
          };
        }
      }
      return null;
    }

    function computeZoneLevel(zoneId) {
      var zone = zoneDef(zoneId);
      if (F.Content && typeof F.Content.getZoneLevel === "function") {
        try {
          var r = F.Content.getZoneLevel(state, zoneId);
          if (r && typeof r.level === "number") {
            return { level: r.level, max: r.max, owned: r.owned, total: r.total };
          }
        } catch (err) {}
      }
      var keys = zone && zone.upgrades ? Object.keys(zone.upgrades) : [];
      var owned = 0;
      var ownedMap = state && state.owned && typeof state.owned === "object" ? state.owned : {};
      keys.forEach(function (k) {
        var n = Number(ownedMap[k]);
        if (isFinite(n) && n >= 1) owned++;
      });
      return { level: 1 + owned, max: 1 + keys.length, owned: owned, total: keys.length };
    }

    function shortNameFor(zone, itemId) {
      if (zone && zone.shortNames && zone.shortNames[itemId]) return zone.shortNames[itemId];
      if (F.Content && typeof F.Content.getCatalogById === "function") {
        try {
          var it = F.Content.getCatalogById(itemId);
          if (it && typeof it.name === "string" && it.name) return it.name;
        } catch (err) {}
      }
      if (F.Content && F.Content.catalog && F.Content.catalog.byId && F.Content.catalog.byId[itemId]) {
        var cbit = F.Content.catalog.byId[itemId];
        if (cbit && typeof cbit.name === "string" && cbit.name) return cbit.name;
      }
      return itemId;
    }

    function buildZoneItems(zone, insts) {
      var MAX_UNITS = 12;
      var grouped = {};
      var order = [];
      (insts || []).forEach(function (inst) {
        if (!grouped[inst.itemId]) {
          grouped[inst.itemId] = { itemId: inst.itemId, kind: inst.kind, count: 0, pts: [] };
          order.push(inst.itemId);
        }
        var g = grouped[inst.itemId];
        g.count++;
        g.pts.push({ x: inst.x, y: inst.y });
      });
      var totalUnits = (insts || []).length;
      var items = [];
      var hidden = 0;
      if (totalUnits <= MAX_UNITS) {
        order.forEach(function (id) {
          var g = grouped[id];
          var sx = 0, sy = 0;
          g.pts.forEach(function (p) { sx += p.x; sy += p.y; });
          var label = shortNameFor(zone, id);
          if (g.count > 1) label += " ×" + g.count;
          items.push({ itemId: id, kind: g.kind, label: label, count: g.count, x: sx / g.count, y: sy / g.count });
        });
      } else {
        var covered = 0;
        for (var oi = 0; oi < order.length && covered < MAX_UNITS; oi++) {
          var gg = grouped[order[oi]];
          var take = Math.min(gg.count, MAX_UNITS - covered);
          var sx2 = 0, sy2 = 0;
          for (var k = 0; k < take; k++) { sx2 += gg.pts[k].x; sy2 += gg.pts[k].y; }
          var label2 = shortNameFor(zone, order[oi]);
          if (take > 1) label2 += " ×" + take;
          items.push({ itemId: order[oi], kind: gg.kind, label: label2, count: take, x: sx2 / take, y: sy2 / take });
          covered += take;
        }
        hidden = totalUnits - covered;
      }
      return { items: items, hidden: hidden, total: totalUnits };
    }

    function occupiedBy(anchorId, zoneId) {
      var insts = Placement.getInstances(state, zoneId || "pen");
      for (var i = 0; i < insts.length; i++) {
        if (insts[i].slotId === anchorId) return insts[i].instanceId;
      }
      return null;
    }

    // ---------- геометрия ----------

    // M9-2: сцена-хозяин — мир загона/зоны растягивается на весь canvas (без пустых полей),
    // а спрайты считаются от размера canvas, чтобы звери были крупными.
    function updateViewRect() {
      var cover = Math.max(cssW / VIEW_W, cssH / VIEW_H);
      if (!(cover > 0)) cover = 0.5;
      viewRect = { x: 0, y: 0, w: cssW, h: cssH, s: cover };
    }

    // Масштаб спрайтов сцены: ~150 px высоты на 1280×720, ~95–105 px на телефоне
    function worldSpriteScale() {
      var px = Math.min(cssH * 0.25, cssW * 0.24);
      if (!(px > 0)) px = 150;
      return Math.max(0.05, px / 360);
    }

    function mapToPx(nx, ny) {
      return { x: viewRect.x + nx * viewRect.w, y: viewRect.y + ny * viewRect.h };
    }

    function pxToMap(px, py) {
      return { x: (px - viewRect.x) / viewRect.w, y: (py - viewRect.y) / viewRect.h };
    }

    function anchorRectPx(a) {
      var p0 = mapToPx(a.x - a.w / 2, a.y - a.h / 2);
      var p1 = mapToPx(a.x + a.w / 2, a.y + a.h / 2);
      return { x: p0.x, y: p0.y, w: p1.x - p0.x, h: p1.y - p0.y };
    }

    function resize() {
      var rect = null;
      try { rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null; } catch (err) { rect = null; }
      var w = rect ? rect.width : 0;
      var h = rect ? rect.height : 0;
      if (!w || !h) {
        w = canvas.clientWidth || canvas.width || 800;
        h = canvas.clientHeight || canvas.height || 600;
      }
      // canvas без CSS-размеров «растёт» при установке ширины в пикселях — не даём этому раскрутиться
      if (backingW && backingH && Math.abs(w - backingW) < 0.5 && Math.abs(h - backingH) < 0.5) {
        w = cssW;
        h = cssH;
      }
      if (!(w > 0)) w = 800;
      if (!(h > 0)) h = 600;
      cssW = w;
      cssH = h;
      var rawDpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
      dpr = Math.max(1, Math.min(3, rawDpr));
      var pw = Math.max(1, Math.round(cssW * dpr));
      var ph = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== pw) canvas.width = pw;
      if (canvas.height !== ph) canvas.height = ph;
      backingW = pw;
      backingH = ph;
      updateViewRect();
      return { w: cssW, h: cssH, dpr: dpr };
    }

    // Нижний безопасный отступ обзора под плавающую панель кнопок фермы (M11-B / ревью №12)
    function overviewSafeBottom() {
      if (mode !== "overview") return 0;
      try {
        var rootNode = canvas && canvas.closest ? canvas.closest(".app-farm") : null;
        var nav = rootNode ? rootNode.querySelector(".app-farm-actions") : null;
        if (nav) {
          var nr = nav.getBoundingClientRect();
          var cr = canvas.getBoundingClientRect();
          if (nr.height > 0 && cr.height > 0) {
            var off = cr.bottom - nr.top;
            if (off > 0) return Math.min(cssH * 0.4, off + 6);
          }
        }
      } catch (eSafe) {}
      return 0;
    }

    function overviewLayout() {
      // Обзор занимает всю площадь canvas: сетка 12×16 растягивается по ширине и высоте,
      // кроме нижнего безопасного отступа под панель кнопок
      var safeBottom = overviewSafeBottom();
      var gridH = Math.max(1, cssH - safeBottom);
      var cw = Math.max(1, cssW / 12);
      var ch = Math.max(1, gridH / 16);
      return {
        x: 0,
        y: 0,
        w: cssW,
        h: cssH,
        s: cssW / BOARD_W,
        safeBottom: safeBottom,
        gridH: gridH,
        cell: cw,
        cellW: cw,
        cellH: ch
      };
    }

    // ---------- состояние и сохранение ----------

    function pushDiag(err) {
      try {
        if (!state) return;
        if (!Array.isArray(state.diagnostics)) state.diagnostics = [];
        var msg = String((err && err.message) || err || "Ошибка").slice(0, 200);
        state.diagnostics.push({ at: Date.now(), where: "farm_view", message: msg });
        if (state.diagnostics.length > 50) state.diagnostics.shift();
      } catch (e2) {}
    }

    function persist() {
      if (F.Storage && typeof F.Storage.save === "function") {
        try { F.Storage.save(state); } catch (err) { pushDiag(err); }
      }
      if (onStateChange) {
        try { onStateChange(state); } catch (err2) { pushDiag(err2); }
      }
    }

    function isReducedMotion() {
      if (state && state.settings && state.settings.reducedMotion) return true;
      try {
        if (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      } catch (err) {}
      return false;
    }

    function findInstance(id) {
      var insts = Placement.getInstances(state, currentZoneId || "pen");
      for (var i = 0; i < insts.length; i++) if (insts[i].instanceId === id) return insts[i];
      return null;
    }

    // ---------- визуальные позиции и гуляние ----------

    function newVisual(inst) {
      return { x: inst.x, y: inst.y, tx: inst.x, ty: inst.y, wait: 0.8, homeX: inst.x, homeY: inst.y };
    }

    function ensureVisual(inst) {
      var v = visuals[inst.instanceId];
      if (!v) {
        v = visuals[inst.instanceId] = newVisual(inst);
      }
      return v;
    }

    function syncVisualsWithState(insts, snapAll) {
      if (!Array.isArray(insts)) insts = Placement.getInstances(state);
      var seen = {};
      insts.forEach(function (inst) {
        seen[inst.instanceId] = true;
        var v = visuals[inst.instanceId];
        if (!v || snapAll || v.homeX !== inst.x || v.homeY !== inst.y) {
          visuals[inst.instanceId] = newVisual(inst);
        }
      });
      Object.keys(visuals).forEach(function (id) {
        if (!seen[id]) delete visuals[id];
      });
    }

    function resetVisualsToState() {
      syncVisualsWithState(Placement.getInstances(state), true);
    }

    function zoneHasAnimals(zoneId) {
      if (zoneId === "pen") return true;
      var insts = Placement.getInstances(state, zoneId);
      for (var i = 0; i < insts.length; i++) if (insts[i].kind === "animal") return true;
      return false;
    }

    function wanderActive() {
      if (mode !== "pen" && mode !== "zone") return false;
      if (edit || dragging || downInfo) return false;
      if (isReducedMotion()) return false;
      if (typeof document !== "undefined" && document.hidden) return false;
      if (mode === "zone" && !zoneHasAnimals(currentZoneId)) return false;
      return true;
    }

    function wanderPolygon() {
      if (mode === "zone") {
        var z = zoneDef(currentZoneId);
        if (z && z.roamArea && z.roamArea.length) return z.roamArea;
      }
      return map.roamArea;
    }

    function pickWanderTarget(v, poly) {
      if (!poly) poly = wanderPolygon();
      for (var k = 0; k < 14; k++) {
        var ang = Math.random() * Math.PI * 2;
        var rad = 0.035 + Math.random() * 0.07;
        var nx = v.x + Math.cos(ang) * rad;
        var ny = v.y + Math.sin(ang) * rad * 0.75;
        if (nx > 0 && nx < 1 && ny > 0 && ny < 1 && map.isInPolygon({ x: nx, y: ny }, poly)) {
          v.tx = nx;
          v.ty = ny;
          return;
        }
      }
      v.tx = v.x;
      v.ty = v.y;
    }

    function updateWander(dt) {
      var zid = mode === "zone" ? currentZoneId : "pen";
      var insts = Placement.getInstances(state, zid);
      if (!wanderActive()) {
        insts.forEach(function (inst) {
          if (inst.kind !== "animal") return;
          var v = ensureVisual(inst);
          if (v.tease) return;
          if (v.homeX !== inst.x || v.homeY !== inst.y) {
            visuals[inst.instanceId] = newVisual(inst);
          } else {
            v.x = inst.x;
            v.y = inst.y;
            v.tx = inst.x;
            v.ty = inst.y;
          }
        });
        return;
      }
      if (!(dt > 0)) return;
      var poly = wanderPolygon();
      insts.forEach(function (inst) {
        if (inst.kind !== "animal") return;
        var v = ensureVisual(inst);
        if (v.tease) { v.tx = v.x; v.ty = v.y; return; }
        if (v.wait > 0) {
          v.wait -= dt;
          return;
        }
        var dx = v.tx - v.x, dy = v.ty - v.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < 0.006) {
          pickWanderTarget(v, poly);
          v.wait = 0.6 + Math.random() * 1.6;
          return;
        }
        var step = WANDER_SPEED * dt;
        if (step > d) step = d;
        v.x += dx / d * step;
        v.y += dy / d * step;
      });
    }

    // ---------- M11-C В9: кормление-«дразнилка» ----------

    function teaseZoneId() {
      if (mode === "pen") return "pen";
      if (mode === "zone") return currentZoneId;
      return null;
    }

    function teaseZoneMap(zid) {
      if (!zid) return null;
      if (zid === "pen") return map;
      if (Placement && typeof Placement._getZoneMap === "function") return Placement._getZoneMap(zid);
      return null;
    }

    function teaseFootprintRadius(def) {
      if (!def) return 0.06;
      var fp = def.footprint;
      if (isNum(fp) && fp > 0) return fp;
      if (fp && typeof fp === "object") {
        var w = isNum(fp.w) ? fp.w : 0, h = isNum(fp.h) ? fp.h : 0;
        var r = Math.max(w, h) / 2;
        if (r > 0) return r;
      }
      return 0.06;
    }

    function teaseObstacles(zid) {
      var m = teaseZoneMap(zid);
      if (!m) return [];
      var insts = Placement.getInstances(state, zid);
      var out = [];
      insts.forEach(function (inst) {
        if (inst.kind === "animal") return;
        var def = m.sprites ? m.sprites[inst.itemId] : null;
        out.push({ x: inst.x, y: inst.y, r: teaseFootprintRadius(def), itemId: inst.itemId });
      });
      return out;
    }

    function teasePointFree(px, py, zmap, obstacles) {
      if (!zmap) return false;
      if (px < 0 || px > 1 || py < 0 || py > 1) return false;
      if (zmap.isInPolygon && !zmap.isInPolygon({ x: px, y: py }, zmap.roamArea)) return false;
      for (var i = 0; i < obstacles.length; i++) {
        var o = obstacles[i];
        var dx = px - o.x, dy = py - o.y;
        if (dx * dx + dy * dy < (o.r + TEASE_BODY_CLEAR) * (o.r + TEASE_BODY_CLEAR)) return false;
      }
      return true;
    }

    function teaseClampPoint(x, y, zmap, obstacles) {
      if (teasePointFree(x, y, zmap, obstacles)) return { x: x, y: y, clamped: false };
      var cx = 0.5, cy = 0.62;
      if (zmap && zmap.roamArea && zmap.roamArea.length) {
        var sx = 0, sy = 0;
        zmap.roamArea.forEach(function (p) { sx += p[0]; sy += p[1]; });
        cx = sx / zmap.roamArea.length; cy = sy / zmap.roamArea.length;
      }
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
      var rings = [0.03, 0.06, 0.1, 0.14];
      for (var ri = 0; ri < rings.length; ri++) {
        for (var di = 0; di < dirs.length; di++) {
          var px = x + dirs[di][0] * rings[ri], py = y + dirs[di][1] * rings[ri];
          if (teasePointFree(px, py, zmap, obstacles)) return { x: px, y: py, clamped: true };
        }
      }
      for (var k = 1; k <= 24; k++) {
        var t = k / 24;
        var qx = x + (cx - x) * t, qy = y + (cy - y) * t;
        if (teasePointFree(qx, qy, zmap, obstacles)) return { x: qx, y: qy, clamped: true };
      }
      return { x: x, y: y, clamped: false };
    }

    function teaseBlocker(vx, vy, dirx, diry, obstacles) {
      var best = null, bestT = Infinity;
      for (var i = 0; i < obstacles.length; i++) {
        var o = obstacles[i];
        var ox = o.x - vx, oy = o.y - vy;
        var t = ox * dirx + oy * diry;
        if (t <= 0 || t > TEASE_LOOKAHEAD) continue;
        var px = vx + dirx * t, py = vy + diry * t;
        var ddx = px - o.x, ddy = py - o.y;
        var near = Math.sqrt(ddx * ddx + ddy * ddy);
        if (near < o.r + TEASE_BODY_CLEAR && t < bestT) { bestT = t; best = o; }
      }
      return best;
    }

    function teaseReleaseWalker(v) {
      if (!v) return;
      v.tease = null;
      v.wait = 0.4 + Math.random() * 0.6;
    }

    function teaseExpireFood(food) {
      food.walkers.forEach(function (w) {
        var v = visuals[w.instanceId];
        if (v && v.tease && v.tease.fid === food.fid) teaseReleaseWalker(v);
      });
      food.walkers = [];
    }

    function teaseFinishEat(food) {
      if (food.consumed) return;
      food.consumed = true;
      food.state = "gone";
      food.gone = 0;
      var leader = null;
      food.walkers.forEach(function (w) { if (w.instanceId === food.eater) leader = w; });
      var animalItemId = null;
      var v = visuals[food.eater];
      if (v && v.tease && v.tease.fid === food.fid) {
        animalItemId = v.tease.itemId;
        v.happy = TEASE_HAPPY_S;
        teaseReleaseWalker(v);
      }
      food.walkers.forEach(function (w) {
        if (w.instanceId === food.eater) return;
        var wv = visuals[w.instanceId];
        if (wv && wv.tease && wv.tease.fid === food.fid) {
          wv.tease.phase = "leave";
          wv.tease.wait = TEASE_SNIFF_S;
          wv.tease.leaveT = 0;
        }
      });
      if (onTeaseEat && animalItemId) {
        try {
          onTeaseEat({
            treatItemId: food.itemId, foodKey: food.foodKey,
            animalItemId: animalItemId, instanceId: food.eater,
            x: food.x, y: food.y
          });
        } catch (errCb) { pushDiag(errCb); }
      }
    }

    function teaseStepTo(v, w, tx, ty, speed, dt, zmap, obstacles) {
      var dx = tx - v.x, dy = ty - v.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < 1e-6) return 0;
      var dirx = dx / d, diry = dy / d;
      if (w.way) {
        var wx = w.way.x - v.x, wy = w.way.y - v.y;
        var wd = Math.sqrt(wx * wx + wy * wy);
        if (wd < 0.035) w.way = null;
        else {
          var clearNow = !teaseBlocker(v.x, v.y, dirx, diry, obstacles);
          if (clearNow) w.way = null;
          else { dirx = wx / wd; diry = wy / wd; }
        }
      }
      if (!w.way) {
        var blk = teaseBlocker(v.x, v.y, dirx, diry, obstacles);
        if (blk) {
          var ox = blk.x - v.x, oy = blk.y - v.y;
          var side = (dirx * oy - diry * ox) >= 0 ? 1 : -1;
          var perpx = -diry * side, perpy = dirx * side;
          var rr = blk.r + TEASE_BODY_CLEAR + 0.06;
          var cand = [
            { x: blk.x + perpx * rr, y: blk.y + perpy * rr },
            { x: blk.x - perpx * rr, y: blk.y - perpy * rr }
          ];
          var chosen = null;
          for (var ci = 0; ci < cand.length; ci++) {
            if (teasePointFree(cand[ci].x, cand[ci].y, zmap, obstacles)) { chosen = cand[ci]; break; }
          }
          if (chosen) {
            w.way = chosen;
            var ndx = chosen.x - v.x, ndy = chosen.y - v.y;
            var nd = Math.sqrt(ndx * ndx + ndy * ndy) || 1;
            dirx = ndx / nd; diry = ndy / nd;
          }
        }
      }
      var step = speed * dt;
      if (step > d) step = d;
      var nx = v.x + dirx * step, ny = v.y + diry * step;
      if (!teasePointFree(nx, ny, zmap, obstacles)) {
        // скольжение по дуге вокруг препятствия: пробуем повернуть шаг в обе стороны
        var baseAng = Math.atan2(diry, dirx);
        var side = w.arcSide || 0;
        var found = null;
        for (var k = 1; k <= 6 && !found; k++) {
          var sgn = side !== 0 ? side : (k % 2 ? 1 : -1);
          var ang = baseAng + sgn * k * 0.55;
          var ax = v.x + Math.cos(ang) * step, ay = v.y + Math.sin(ang) * step;
          if (teasePointFree(ax, ay, zmap, obstacles)) {
            found = { x: ax, y: ay };
            if (side === 0) w.arcSide = sgn;
          }
        }
        if (found) { nx = found.x; ny = found.y; }
        else { nx = v.x; ny = v.y; }
      } else if (!w.way && !teaseBlocker(v.x, v.y, dirx, diry, obstacles)) {
        w.arcSide = 0;
      }
      v.x = nx; v.y = ny;
      if (Math.abs(dirx) > 0.12) v.flip = dirx > 0;
      w.bob = (w.bob || 0) + dt * 7.5;
      return Math.sqrt((tx - v.x) * (tx - v.x) + (ty - v.y) * (ty - v.y));
    }

    function teaseNotifyChew(food, itemId) {
      if (!onTeaseChew) return;
      try { onTeaseChew({ treatItemId: food.itemId, animalItemId: itemId || null }); } catch (e) {}
    }

    function teaseAdvanceWalker(food, w, v, dt, zmap, obstacles) {
      var ph = v.tease.phase;
      if (ph === "eating") return;
      if (v.tease.wait > 0) { v.tease.wait -= dt; return; }
      if (ph === "walk") {
        var d = teaseStepTo(v, v.tease, food.x, food.y, v.tease.speed, dt, zmap, obstacles);
        if (d <= TEASE_ARRIVE_DIST) {
          if (food.state === "waiting") {
            food.state = "eating";
            food.t = 0;
            food.eater = w.instanceId;
            v.tease.phase = "eating";
            v.tx = v.x; v.ty = v.y;
            teaseNotifyChew(food, w.itemId);
          } else {
            v.tease.phase = "leave";
            v.tease.wait = TEASE_SNIFF_S;
            v.tease.leaveT = 0;
          }
        }
        return;
      }
      if (ph === "leave") {
        v.tease.leaveT = (v.tease.leaveT || 0) + dt;
        var hd = teaseStepTo(v, v.tease, v.homeX, v.homeY, TEASE_WALK_SPEED, dt, zmap, obstacles);
        if (hd <= 0.025 || v.tease.leaveT > TEASE_LEAVE_MAX_S) teaseReleaseWalker(v);
      }
    }

    function updateTeaseSim(dt) {
      if (destroyed) return;
      if (!(dt > 0)) return;
      tease.clock += dt;
      var zid = teaseZoneId();
      if (!zid) return;
      var insts = Placement.getInstances(state, zid);
      insts.forEach(function (inst) {
        if (inst.kind !== "animal") return;
        var v = visuals[inst.instanceId];
        if (v && v.happy > 0) v.happy -= dt;
      });
      if (!tease.foods.length) return;
      var zmap = teaseZoneMap(zid);
      if (!zmap) return;
      var obstacles = teaseObstacles(zid);
      for (var fi = tease.foods.length - 1; fi >= 0; fi--) {
        var food = tease.foods[fi];
        if (food.state === "gone") {
          food.gone += dt;
          if (food.gone > 0.45) tease.foods.splice(fi, 1);
          continue;
        }
        if (food.state === "waiting") {
          food.age += dt;
          if (food.age > TEASE_FOOD_TTL_S) {
            teaseExpireFood(food);
            tease.foods.splice(fi, 1);
            continue;
          }
        }
        for (var wi = food.walkers.length - 1; wi >= 0; wi--) {
          var w = food.walkers[wi];
          var v = visuals[w.instanceId];
          if (!v || !v.tease || v.tease.fid !== food.fid) { food.walkers.splice(wi, 1); continue; }
          teaseAdvanceWalker(food, w, v, dt, zmap, obstacles);
        }
        if (food.state === "eating") {
          var ev = visuals[food.eater];
          if (!ev || !ev.tease || ev.tease.fid !== food.fid) {
            food.consumed = true;
            food.state = "gone";
            food.gone = 0;
            continue;
          }
          food.t += dt;
          if (food.t >= (food.fast ? TEASE_EAT_FAST_S : TEASE_EAT_S)) teaseFinishEat(food);
        }
      }
    }

    function teaseClearTimers() {
      tease.timers.forEach(function (t) { try { clearTimeout(t); } catch (e) {} });
      tease.timers = [];
    }

    function teaseClear() {
      teaseClearTimers();
      tease.foods.forEach(function (food) { teaseExpireFood(food); });
      tease.foods = [];
      tease.seq = 0;
    }

    function teaseFinishAll() {
      teaseClearTimers();
      tease.foods.slice().forEach(function (food) {
        if (food.state === "gone") return;
        if (food.state === "waiting") {
          var first = food.walkers[0];
          var v = first ? visuals[first.instanceId] : null;
          if (v && v.tease && v.tease.fid === food.fid) {
            v.x = food.x; v.y = food.y;
            v.tease.phase = "eating";
            food.eater = first.instanceId;
          }
        }
        teaseFinishEat(food);
        food.walkers.forEach(function (w) {
          if (w.instanceId === food.eater) return;
          var wv = visuals[w.instanceId];
          if (wv && wv.tease && wv.tease.fid === food.fid) teaseReleaseWalker(wv);
        });
      });
      for (var fi = tease.foods.length - 1; fi >= 0; fi--) {
        if (tease.foods[fi].state === "gone") tease.foods.splice(fi, 1);
      }
    }

    function teasePickWalkers(zid, food, opts) {
      var allow = Array.isArray(opts.animalIds) && opts.animalIds.length ? opts.animalIds : null;
      var insts = Placement.getInstances(state, zid);
      var cands = [];
      insts.forEach(function (inst) {
        if (inst.kind !== "animal") return;
        if (allow && allow.indexOf(inst.itemId) < 0) return;
        var v = ensureVisual(inst);
        if (v.tease) return;
        var dx = food.x - v.x, dy = food.y - v.y;
        cands.push({ inst: inst, v: v, d: Math.sqrt(dx * dx + dy * dy) });
      });
      cands.sort(function (a, b) { return a.d !== b.d ? a.d - b.d : (a.inst.instanceId < b.inst.instanceId ? -1 : 1); });
      if (!cands.length) {
        // все подходящие уже идут к другой порции — ближайший (не жуущий) переключается на новую
        insts.forEach(function (inst) {
          if (inst.kind !== "animal") return;
          if (allow && allow.indexOf(inst.itemId) < 0) return;
          var v = ensureVisual(inst);
          if (v.tease && v.tease.phase === "eating") return;
          var dx = food.x - v.x, dy = food.y - v.y;
          cands.push({ inst: inst, v: v, d: Math.sqrt(dx * dx + dy * dy) });
        });
        cands.sort(function (a, b) { return a.d !== b.d ? a.d - b.d : (a.inst.instanceId < b.inst.instanceId ? -1 : 1); });
        cands.forEach(function (c) {
          if (!c.v.tease) return;
          var old = null;
          for (var oi = 0; oi < tease.foods.length; oi++) if (tease.foods[oi].fid === c.v.tease.fid) old = tease.foods[oi];
          if (old) old.walkers = old.walkers.filter(function (w) { return w.instanceId !== c.inst.instanceId; });
          c.v.tease = null;
        });
        cands = cands.slice(0, 1);
      }
      var chosen = cands.slice(0, TEASE_MAX_WALKERS);
      food.walkers = chosen.map(function (c, idx) {
        var d0 = Math.max(c.d, 0.12);
        var dur = Math.min(TEASE_WALK_MAX_S, Math.max(TEASE_WALK_MIN_S, d0 / TEASE_WALK_SPEED));
        c.v.tease = {
          fid: food.fid, idx: idx, itemId: c.inst.itemId,
          phase: "walk", wait: idx * 0.35, speed: d0 / dur, d0: d0, way: null, bob: 0
        };
        return { instanceId: c.inst.instanceId, itemId: c.inst.itemId, d0: d0, dur: dur };
      });
      return food.walkers;
    }

    function teasePlace(opts) {
      opts = opts || {};
      var zid = teaseZoneId();
      if (!zid) return { ok: false, reason: "no_zone" };
      var zmap = teaseZoneMap(zid);
      if (!zmap) return { ok: false, reason: "no_map" };
      var live = tease.foods.filter(function (f) { return f.state !== "gone"; });
      if (live.length >= TEASE_FOOD_MAX) return { ok: false, reason: "limit" };
      var x = isNum(opts.x) ? clampNum(opts.x, 0, 1) : 0.5;
      var y = isNum(opts.y) ? clampNum(opts.y, 0, 1) : 0.6;
      var obstacles = teaseObstacles(zid);
      var instId = opts.animalInstanceId;
      var anchorInst = null;
      if (instId) {
        var instsA = Placement.getInstances(state, zid);
        for (var ia = 0; ia < instsA.length; ia++) if (instsA[ia].instanceId === instId && instsA[ia].kind === "animal") anchorInst = instsA[ia];
        if (!anchorInst) return { ok: false, reason: "no_animal" };
      }
      var pt;
      if (anchorInst) {
        var av = ensureVisual(anchorInst);
        pt = { x: clampNum(av.x, 0, 1), y: clampNum(av.y, 0, 1), clamped: false };
      } else {
        pt = teaseClampPoint(x, y, zmap, obstacles);
        if (!teasePointFree(pt.x, pt.y, zmap, obstacles)) return { ok: false, reason: "occupied" };
      }
      var itemId = String(opts.itemId || "");
      if (!itemId) return { ok: false, reason: "bad_item" };
      var food = {
        fid: "tf" + (++tease.seq),
        itemId: itemId,
        foodKey: opts.foodKey || ("item/" + itemId),
        x: pt.x, y: pt.y,
        state: "waiting", t: 0, age: 0, gone: 0,
        eater: null, consumed: false,
        fast: !!anchorInst, reduced: false,
        walkers: []
      };
      tease.foods.push(food);
      if (anchorInst) {
        var vAn = ensureVisual(anchorInst);
        vAn.tease = { fid: food.fid, idx: 0, itemId: anchorInst.itemId, phase: "eating", wait: 0, speed: 0, d0: 0, way: null, bob: 0 };
        food.walkers = [{ instanceId: anchorInst.instanceId, itemId: anchorInst.itemId, d0: 0, dur: 0 }];
        food.state = "eating";
        food.t = 0;
        food.eater = anchorInst.instanceId;
        teaseNotifyChew(food, anchorInst.itemId);
        if (isReducedMotion()) {
          food.reduced = true;
          tease.timers.push(setTimeout(function () { teaseFinishEat(food); if (!destroyed) draw(); }, TEASE_REDUCED_EAT_MS));
        }
        draw();
        return { ok: true, fid: food.fid, immediate: true, walkers: food.walkers.length };
      }
      var walkers = teasePickWalkers(zid, food, opts);
      if (!walkers.length) {
        tease.foods.splice(tease.foods.indexOf(food), 1);
        return { ok: false, reason: "no_animals" };
      }
      if (isReducedMotion()) {
        food.reduced = true;
        var lead = walkers[0];
        var lv = visuals[lead.instanceId];
        if (lv && lv.tease) {
          lv.x = food.x; lv.y = food.y;
          lv.tease.phase = "eating";
          lv.tease.way = null;
        }
        food.state = "eating";
        food.t = 0;
        food.eater = lead.instanceId;
        teaseNotifyChew(food, lead.itemId);
        for (var wi2 = 1; wi2 < walkers.length; wi2++) {
          var wv2 = visuals[walkers[wi2].instanceId];
          if (wv2 && wv2.tease) { wv2.tease.phase = "leave"; wv2.tease.wait = 0; wv2.tease.leaveT = 0; }
        }
        tease.timers.push(setTimeout(function () { teaseFinishEat(food); if (!destroyed) draw(); }, TEASE_REDUCED_EAT_MS));
        draw();
        return { ok: true, fid: food.fid, reduced: true, walkers: walkers.length };
      }
      var est = 0;
      for (var ei = 0; ei < walkers.length; ei++) est = Math.max(est, walkers[ei].dur);
      draw();
      startLoop();
      return { ok: true, fid: food.fid, walkers: walkers.length, estSeconds: est };
    }

    function teaseState() {
      var zid = teaseZoneId();
      var zmap = teaseZoneMap(zid);
      var obstacles = zid ? teaseObstacles(zid) : [];
      return {
        mode: mode,
        zoneId: zid,
        reduced: isReducedMotion(),
        foods: tease.foods.map(function (food) {
          return {
            fid: food.fid, itemId: food.itemId, foodKey: food.foodKey,
            x: food.x, y: food.y, state: food.state, t: food.t, age: food.age,
            eater: food.eater, consumed: !!food.consumed, fast: !!food.fast,
            inside: !!(zmap && zmap.isInPolygon && zmap.isInPolygon({ x: food.x, y: food.y }, zmap.roamArea)),
            walkers: food.walkers.map(function (w) {
              var v = visuals[w.instanceId];
              var tx = food.x, ty = food.y;
              if (v && v.tease && v.tease.phase === "leave") { tx = v.homeX; ty = v.homeY; }
              var d = v ? Math.sqrt((tx - v.x) * (tx - v.x) + (ty - v.y) * (ty - v.y)) : null;
              return {
                instanceId: w.instanceId, itemId: w.itemId,
                phase: v && v.tease ? v.tease.phase : null,
                x: v ? v.x : null, y: v ? v.y : null,
                flip: v ? !!v.flip : false,
                d: d, d0: w.d0, dur: w.dur,
                inside: !!(v && zmap && zmap.isInPolygon && zmap.isInPolygon({ x: v.x, y: v.y }, zmap.roamArea))
              };
            })
          };
        }),
        obstacles: obstacles
      };
    }

    // ---------- рисование: служебное ----------

    function rr(x, y, w, h, r) {
      r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    function wrapLines(text, maxWidth, font) {
      try { ctx.font = font; } catch (err) { return [text]; }
      var words = String(text).split(/\s+/);
      var lines = [];
      var cur = "";
      for (var i = 0; i < words.length; i++) {
        var test = cur ? cur + " " + words[i] : words[i];
        var w = 0;
        try { w = ctx.measureText(test).width; } catch (err2) { w = 0; }
        if (cur && w > maxWidth) {
          lines.push(cur);
          cur = words[i];
        } else {
          cur = test;
        }
      }
      if (cur) lines.push(cur);
      return lines.length ? lines : [text];
    }

    function drawHint() {
      if (!hint || nowMs() >= hint.until) return;
      ctx.save();
      var fs = clampNum(Math.min(cssW, cssH) * 0.035, 13, 20);
      var maxW = Math.max(80, cssW - 32);
      var tw = 0;
      try {
        ctx.font = "700 " + fs + "px " + FONT;
        tw = ctx.measureText(hint.text).width;
        while (tw > maxW - 28 && fs > 10) {
          fs -= 1;
          ctx.font = "700 " + fs + "px " + FONT;
          tw = ctx.measureText(hint.text).width;
        }
      } catch (err) { tw = maxW - 40; }
      var w = Math.min(maxW, tw + 32);
      var h = fs + 20;
      var x = (cssW - w) / 2;
      var y = Math.max(8, cssH - h - 96);
      ctx.fillStyle = "rgba(56, 40, 22, 0.88)";
      rr(x, y, w, h, h / 2);
      ctx.fill();
      ctx.fillStyle = "#fff8e6";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(hint.text, cssW / 2, y + h / 2, maxW - 16);
      ctx.restore();
    }

    function showHint(text) {
      hint = { text: String(text), until: nowMs() + HINT_MS };
      if (hintTimer != null && typeof clearTimeout === "function") clearTimeout(hintTimer);
      hintTimer = null;
      if (typeof setTimeout === "function") {
        hintTimer = setTimeout(function () {
          hintTimer = null;
          if (destroyed) return;
          hint = null;
          draw();
        }, HINT_MS + 40);
      }
    }

    // ---------- рисование: обзор ----------

    function isZoneOpen(z) {
      var unlocked = state && Array.isArray(state.unlockedZones) ? state.unlockedZones : ["home", "pen", "well"];
      return unlocked.indexOf(z.id) >= 0;
    }

    function overviewSubtitle(z, open) {
      if (open) return z.id === "pen" ? "Открыто — нажми!" : "Открыто";
      return "Закрыто";
    }

    function overviewClosedSubtitle(z) {
      return z && z.after ? ("Закрыто · после «" + z.after + "»") : "Закрыто";
    }

    // cover-fit: заполнить прямоугольник без искажения, центральный кроп по focusY
    function drawCoverImage(img, x, y, w, h, focusY) {
      if (!img || !(w > 0) || !(h > 0)) return false;
      var iw = img.naturalWidth || img.width || 0;
      var ih = img.naturalHeight || img.height || 0;
      if (!(iw > 0) || !(ih > 0)) return false;
      var scale = Math.max(w / iw, h / ih);
      var sw = Math.min(iw, w / scale);
      var sh = Math.min(ih, h / scale);
      var sx = (iw - sw) / 2;
      var fy = typeof focusY === "number" && focusY >= 0 && focusY <= 1 ? focusY : 0.5;
      var sy = clampNum((ih - sh) * fy, 0, ih - sh);
      try {
        ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
        return true;
      } catch (err) {
        return false;
      }
    }

    function measureMaxLine(lines, font) {
      var max = 0;
      try { ctx.font = font; } catch (err) { return 0; }
      for (var i = 0; i < lines.length; i++) {
        var w = 0;
        try { w = ctx.measureText(lines[i]).width; } catch (err2) { w = 0; }
        if (w > max) max = w;
      }
      return max;
    }

    // Подбор шрифта и разбивка подписи карточки: название + статус, без обрезки слов.
    function layoutOverviewCaption(title, sub, bandW, cardH) {
      var padX = Math.max(3, Math.min(bandW, cardH) * 0.06);
      var padY = Math.max(2, Math.min(bandW, cardH) * 0.038);
      var maxTextW = Math.max(10, bandW - padX * 2 - 2);
      var maxBandH = Math.max(16, cardH * 0.66);
      var titleFs = Math.round(clampNum(Math.min(bandW, cardH) * 0.22, 9, 22));
      var subFs = Math.round(clampNum(titleFs * 0.62, 8, 13));
      var lines = [title], sLines = [sub], gapLines = 1, bandH = 0, fits = false;
      for (var attempt = 0; attempt < 32; attempt++) {
        var tf = "700 " + titleFs + "px " + FONT;
        var sf = "600 " + subFs + "px " + FONT;
        lines = wrapLines(title, maxTextW, tf);
        sLines = wrapLines(sub, maxTextW, sf);
        gapLines = Math.max(1, titleFs * 0.14);
        var textH = lines.length * titleFs * 1.12 + gapLines + sLines.length * subFs * 1.22;
        bandH = textH + padY * 2;
        var titleFitsW = measureMaxLine(lines, tf) <= maxTextW + 0.5;
        var subFitsW = measureMaxLine(sLines, sf) <= maxTextW + 0.5;
        if (titleFitsW && subFitsW && bandH <= maxBandH && lines.length <= 3 && sLines.length <= 2) {
          fits = true;
          break;
        }
        if (titleFs <= 8 && subFs <= 7) {
          fits = titleFitsW && subFitsW && lines.length <= 3 && sLines.length <= 2;
          break;
        }
        if (titleFs > 8) titleFs -= 1;
        subFs = Math.round(clampNum(Math.min(subFs, titleFs * 0.62), 7, 13));
        if (titleFs <= 8 && subFs > 7) subFs -= 1;
      }
      return {
        padY: padY, maxTextW: maxTextW, bandH: bandH,
        titleFs: titleFs, subFs: subFs, lines: lines, sLines: sLines,
        gapLines: gapLines, fits: fits
      };
    }

    // Векторный замок для закрытой зоны: скоба + корпус + скважина.
    function drawOverviewLock(cx, cy, size) {
      size = Math.max(10, size);
      var bodyW = size * 0.78;
      var bodyH = size * 0.56;
      var bodyX = cx - bodyW / 2;
      var bodyY = cy - bodyH / 2 + size * 0.10;
      var r = bodyW * 0.30;
      var cy0 = bodyY - r * 0.35;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineWidth = Math.max(2, size * 0.13);
      ctx.strokeStyle = "rgba(94, 68, 36, 0.92)";
      ctx.beginPath();
      ctx.arc(cx, cy0, r, Math.PI, 2 * Math.PI, false);
      ctx.lineTo(cx + r, bodyY + 1);
      ctx.moveTo(cx - r, cy0);
      ctx.lineTo(cx - r, bodyY + 1);
      ctx.stroke();
      var bodyR = Math.min(bodyW, bodyH) * 0.22;
      ctx.shadowColor = "rgba(30, 22, 10, 0.35)";
      ctx.shadowBlur = Math.max(2, size * 0.16);
      ctx.shadowOffsetY = Math.max(1, size * 0.06);
      ctx.fillStyle = "#7a5a32";
      rr(bodyX, bodyY, bodyW, bodyH, bodyR);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.lineWidth = Math.max(1, size * 0.045);
      ctx.strokeStyle = "rgba(56, 38, 18, 0.75)";
      rr(bodyX, bodyY, bodyW, bodyH, bodyR);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 228, 170, 0.55)";
      ctx.lineWidth = Math.max(1, size * 0.035);
      ctx.beginPath();
      ctx.moveTo(bodyX + bodyW * 0.16, bodyY + bodyH * 0.2);
      ctx.lineTo(bodyX + bodyW * 0.84, bodyY + bodyH * 0.2);
      ctx.stroke();
      var khR = bodyW * 0.11;
      var khY = bodyY + bodyH * 0.42;
      ctx.fillStyle = "#ffe9b8";
      ctx.beginPath();
      ctx.arc(cx, khY, khR, 0, Math.PI * 2);
      ctx.fill();
      rr(cx - khR * 0.55, khY, khR * 1.1, bodyH * 0.3, khR * 0.5);
      ctx.fill();
      ctx.restore();
    }

    function drawOverview() {
      var L = overviewLayout();
      var W = L.w, H = L.h;
      var cardsMetrics = [];
      var meadowOk = false;
      ctx.save();

      // 1. иллюстрированный луг (cover-fit на всю карту), пока не загрузился — прежний градиент
      if (overviewMeadow && overviewMeadow.ready && overviewMeadow.img) {
        meadowOk = drawCoverImage(overviewMeadow.img, 0, 0, W, H, 0.5);
      }
      if (!meadowOk) {
        ctx.fillStyle = "#cfe3ae";
        ctx.fillRect(0, 0, W, H);
        try {
          var grad = ctx.createLinearGradient(0, 0, 0, H);
          grad.addColorStop(0, "#dcebc0");
          grad.addColorStop(0.55, "#cfe3ae");
          grad.addColorStop(1, "#c1d89a");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, W, H);
          for (var b = 0; b < 16; b++) {
            var fx = ((b * 0.6180339887) % 1) * W;
            var fy = ((b * 0.3819660113 + 0.17) % 1) * H;
            var fr = Math.max(8, Math.min(L.cellW, L.cellH) * (0.9 + (b % 3) * 0.35));
            ctx.fillStyle = b % 2 ? "rgba(255, 255, 255, 0.12)" : "rgba(110, 150, 80, 0.10)";
            ctx.beginPath();
            ctx.ellipse(fx, fy, fr * 1.7, fr * 0.9, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        } catch (err) {}
      }

      // дорожка-аллея c4-5, r13-15 — мягко вписываем в луг
      var ax = 4 * L.cellW, ay = 13 * L.cellH, aw = 2 * L.cellW, ah = 3 * L.cellH;
      ctx.fillStyle = meadowOk ? "rgba(226, 205, 160, 0.42)" : "#ead9b5";
      rr(ax, ay, aw, ah, Math.min(aw, ah) * 0.25);
      ctx.fill();

      var gap = Math.max(2, Math.min(L.cellW, L.cellH) * 0.055);
      var unit = Math.min(L.cellW, L.cellH);

      OVERVIEW_ZONES.forEach(function (z) {
        var open = isZoneOpen(z);
        var x = z.c0 * L.cellW + gap;
        var y = z.r0 * L.cellH + gap;
        var w = (z.c1 - z.c0 + 1) * L.cellW - gap * 2;
        var h = (z.r1 - z.r0 + 1) * L.cellH - gap * 2;
        var rad = Math.max(2, Math.min(w, h) * 0.12);
        var isPen = z.id === "pen";
        var penHot = isPen && open;

        // 2. мягкая тень под карточкой
        ctx.save();
        ctx.shadowColor = penHot ? "rgba(120, 78, 6, 0.45)" : (open ? "rgba(32, 22, 8, 0.38)" : "rgba(32, 22, 8, 0.24)");
        ctx.shadowBlur = Math.max(3, unit * (penHot ? 0.26 : 0.15));
        ctx.shadowOffsetY = Math.max(1, unit * 0.055);
        ctx.fillStyle = open ? "#b79a6c" : "#aeb5a2";
        rr(x, y, w, h, rad);
        ctx.fill();
        ctx.restore();

        // золотая подсветка «нажми!» у открытого загона
        if (penHot) {
          ctx.save();
          ctx.shadowColor = "rgba(255, 183, 3, 0.9)";
          ctx.shadowBlur = Math.max(8, unit * 0.38);
          ctx.fillStyle = "#ffd166";
          rr(x, y, w, h, rad);
          ctx.fill();
          ctx.restore();
        }

        var rec = getBgRec(z.id);
        var imgOk = false;
        var baseSub = overviewSubtitle(z, open);
        var lv = null;
        if (open) {
          try { lv = computeZoneLevel(z.id); } catch (errLv) { lv = null; }
        }
        var cap = null;
        var subtitle = baseSub;

        // 3. содержимое карточки: фон зоны cover-fit, туман/замок, затемнение, плашка
        ctx.save();
        rr(x, y, w, h, rad);
        ctx.clip();
        try {
          if (rec && rec.ready && rec.img) {
            if (!open) {
              try { ctx.filter = "saturate(0.5) brightness(0.94) blur(1px)"; } catch (errF) {}
            }
            imgOk = drawCoverImage(rec.img, x, y, w, h, 0.5);
            if (!open) {
              try { ctx.filter = "none"; } catch (errF2) {}
            }
          }
        } catch (errBg) { imgOk = false; }
        if (!imgOk) {
          ctx.fillStyle = open ? z.color : "#b7c1a5";
          ctx.fillRect(x, y, w, h);
          if (open) {
            try {
              var hg = ctx.createLinearGradient(0, y, 0, y + h);
              hg.addColorStop(0, "rgba(255, 255, 255, 0.22)");
              hg.addColorStop(1, "rgba(0, 0, 0, 0.08)");
              ctx.fillStyle = hg;
              ctx.fillRect(x, y, w, h);
            } catch (errHg) {}
          }
        }

        var margin = Math.max(2, unit * 0.04);
        var bandW = Math.max(8, w - margin * 2);

        if (!open) {
          // полупрозрачный туман: карточка узнаваема, но приглушена
          try {
            var fog = ctx.createLinearGradient(0, y, 0, y + h);
            fog.addColorStop(0, "rgba(242, 244, 238, 0.84)");
            fog.addColorStop(0.55, "rgba(238, 241, 233, 0.72)");
            fog.addColorStop(1, "rgba(228, 232, 222, 0.80)");
            ctx.fillStyle = fog;
            ctx.fillRect(x, y, w, h);
          } catch (errFog) {
            ctx.fillStyle = "rgba(240, 242, 236, 0.76)";
            ctx.fillRect(x, y, w, h);
          }
          var fullClosed = overviewClosedSubtitle(z);
          cap = layoutOverviewCaption(z.title, fullClosed, bandW, h);
          subtitle = fullClosed;
          var closedOk = cap.fits && cap.sLines.length <= 1 && cap.subFs >= 9;
          if (!closedOk && z && z.after) {
            var compact = "после «" + z.after + "»";
            var capC = layoutOverviewCaption(z.title, compact, bandW, h);
            if (capC.fits && capC.sLines.length <= 2 && capC.subFs >= 8) {
              cap = capC;
              subtitle = compact;
              closedOk = true;
            }
          }
          if (!closedOk) {
            cap = layoutOverviewCaption(z.title, "Закрыто", bandW, h);
            subtitle = "Закрыто";
          }
        } else {
          cap = layoutOverviewCaption(z.title, baseSub, bandW, h);
        }

        var bandTop = y + h - margin - cap.bandH;

        // читаемость подписи: лёгкое затемнение к низу
        try {
          var shade = ctx.createLinearGradient(0, y + h * 0.45, 0, y + h);
          shade.addColorStop(0, "rgba(18, 12, 4, 0)");
          shade.addColorStop(1, open ? "rgba(18, 12, 4, 0.42)" : "rgba(22, 22, 16, 0.28)");
          ctx.fillStyle = shade;
          ctx.fillRect(x, y + h * 0.45, w, h * 0.55);
        } catch (errShade) {}

        // 4. замок по центру области над плашкой
        if (!open) {
          var areaTop = y;
          var areaB = Math.max(y + 6, bandTop);
          if (areaB - areaTop > 12) {
            var lockSize = clampNum(Math.min(w * 0.32, (areaB - areaTop) * 0.7), 12, 46);
            drawOverviewLock(x + w / 2, (areaTop + areaB) / 2, lockSize);
          }
        }

        // плашка-лента внизу
        var bandX = x + margin;
        var bandR = Math.min(rad * 0.7, cap.bandH * 0.4);
        ctx.fillStyle = open ? "rgba(42, 28, 12, 0.74)" : "rgba(68, 70, 64, 0.70)";
        rr(bandX, bandTop, bandW, cap.bandH, bandR);
        ctx.fill();
        if (open) {
          ctx.strokeStyle = "rgba(255, 224, 150, 0.26)";
          ctx.lineWidth = Math.max(1, unit * 0.012);
          rr(bandX + 0.5, bandTop + 0.5, bandW - 1, cap.bandH - 1, bandR);
          ctx.stroke();
        }

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        var cx = x + w / 2;
        var cy = bandTop + cap.padY + cap.titleFs * 0.56;
        ctx.font = "700 " + cap.titleFs + "px " + FONT;
        ctx.fillStyle = open ? "#fff6e2" : "#f1f0e9";
        cap.lines.forEach(function (ln) {
          ctx.fillText(ln, cx, cy, cap.maxTextW);
          cy += cap.titleFs * 1.12;
        });
        // цикл увели курсор на полную высоту последней строки — возвращаем к её низу
        cy -= cap.titleFs * 0.56;
        cy += cap.gapLines;
        if (cap.sLines.length) {
          ctx.font = "600 " + cap.subFs + "px " + FONT;
          ctx.fillStyle = open ? (isPen ? "#ffd166" : "#c9e8a8") : "#dddcd2";
          cy += cap.subFs * 0.61;
          cap.sLines.forEach(function (ln) {
            ctx.fillText(ln, cx, cy, cap.maxTextW);
            cy += cap.subFs * 1.22;
          });
        }

        // бейдж уровня у открытых зон
        var badgeText = null;
        if (open && lv && typeof lv.level === "number" && lv.level >= 1) {
          badgeText = "Ур. " + lv.level;
          var bFs = Math.round(clampNum(unit * 0.20, 9, 13));
          var bFont = "700 " + bFs + "px " + FONT;
          var bTw = 0;
          try { ctx.font = bFont; bTw = ctx.measureText(badgeText).width; } catch (errB) { bTw = bFs * 3.2; }
          var bPadX = Math.max(4, bFs * 0.55);
          var bH = Math.round(bFs * 1.55);
          var bW = Math.min(w - margin * 2 - 4, bTw + bPadX * 2);
          var bOff = margin + Math.max(2, unit * 0.07);
          var bX = x + bOff, bY = y + bOff;
          ctx.fillStyle = "rgba(255, 248, 230, 0.94)";
          rr(bX, bY, bW, bH, bH / 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(120, 84, 40, 0.55)";
          ctx.lineWidth = Math.max(1, unit * 0.012);
          rr(bX, bY, bW, bH, bH / 2);
          ctx.stroke();
          ctx.font = bFont;
          ctx.fillStyle = "#5a3d1c";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(badgeText, bX + bW / 2, bY + bH / 2 + 0.5, bW - 4);
        }
        ctx.restore();

        // 5. рамка «деревянно-кремовая»: тёмная внешняя + светлая внутренняя
        var frameW = Math.max(2.5, unit * (penHot ? 0.085 : 0.05));
        ctx.save();
        ctx.lineJoin = "round";
        ctx.lineWidth = frameW;
        ctx.strokeStyle = penHot ? "#ffb703" : (open ? "rgba(92, 60, 28, 0.82)" : "rgba(98, 98, 86, 0.55)");
        rr(x + frameW / 2, y + frameW / 2, w - frameW, h - frameW, Math.max(1, rad - frameW / 2));
        ctx.stroke();
        var inset = frameW + Math.max(0.6, frameW * 0.35);
        if (w - inset * 2 > 4 && h - inset * 2 > 4) {
          ctx.lineWidth = Math.max(1, frameW * 0.48);
          ctx.strokeStyle = penHot ? "rgba(255, 240, 186, 0.95)" : (open ? "rgba(255, 246, 222, 0.9)" : "rgba(255, 255, 250, 0.6)");
          rr(x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(1, rad - inset * 0.7));
          ctx.stroke();
        }
        ctx.restore();

        cardsMetrics.push({
          id: z.id,
          title: z.title,
          open: open,
          pen: isPen,
          x: +x.toFixed(2), y: +y.toFixed(2), w: +w.toFixed(2), h: +h.toFixed(2),
          image: imgOk,
          fog: !open,
          lock: !open,
          subtitle: subtitle,
          titleFs: cap.titleFs,
          subFs: cap.subFs,
          titleLines: cap.lines.length,
          subLines: cap.sLines.length,
          fits: cap.fits,
          bandY: +bandTop.toFixed(2),
          bandH: +cap.bandH.toFixed(2),
          badge: badgeText
        });
      });

      // декоративная виньетка по краям карты
      try {
        var vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.34, W / 2, H / 2, Math.max(W, H) * 0.72);
        vg.addColorStop(0, "rgba(28, 20, 8, 0)");
        vg.addColorStop(1, "rgba(28, 20, 8, 0.24)");
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, W, H);
      } catch (errVg) {}

      lastOverviewMetrics = {
        w: W, h: H,
        meadowReady: !!(overviewMeadow && overviewMeadow.ready),
        meadowDrawn: meadowOk,
        cards: cardsMetrics
      };
      ctx.restore();
      drawHint();
    }

    // ---------- рисование: загон ----------

    function drawPenPlaceholder() {
      var W = cssW, H = cssH;
      var sky = ctx.createLinearGradient(0, 0, 0, H * 0.42);
      sky.addColorStop(0, "#a9d6f0");
      sky.addColorStop(1, "#e9f3d8");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H * 0.42);
      var grass = ctx.createLinearGradient(0, H * 0.3, 0, H);
      grass.addColorStop(0, "#9cc96e");
      grass.addColorStop(1, "#6ea54a");
      ctx.fillStyle = grass;
      ctx.fillRect(0, H * 0.38, W, H * 0.62);
      // забор
      ctx.fillStyle = "#b98a5a";
      var fy = H * 0.33;
      ctx.fillRect(0, fy, W, Math.max(4, H * 0.012));
      ctx.fillRect(0, fy + H * 0.05, W, Math.max(4, H * 0.012));
      for (var x = W * 0.05; x < W; x += W * 0.075) {
        ctx.fillRect(x, fy - H * 0.02, Math.max(5, W * 0.012), H * 0.1);
      }
      // навес справа
      ctx.fillStyle = "#8a5a33";
      ctx.fillRect(W * 0.62, H * 0.18, W * 0.3, H * 0.2);
      ctx.fillStyle = "#7a3f2c";
      ctx.beginPath();
      ctx.moveTo(W * 0.6, H * 0.2);
      ctx.lineTo(W * 0.77, H * 0.07);
      ctx.lineTo(W * 0.94, H * 0.2);
      ctx.closePath();
      ctx.fill();
      // земляная тропка
      ctx.fillStyle = "rgba(205, 160, 96, 0.55)";
      ctx.beginPath();
      ctx.ellipse(W * 0.56, H * 0.62, W * 0.2, H * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
      // цветы на переднем плане
      ctx.fillStyle = "#fff7e0";
      for (var i = 0; i < 10; i++) {
        var fx = W * (0.06 + i * 0.095);
        var fyy = H * (0.86 + (i % 3) * 0.04);
        ctx.beginPath();
        ctx.arc(fx, fyy, Math.max(2, W * 0.004), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawSlotLabel(rect, text, bright) {
      if (!text) return;
      ctx.save();
      var fs = clampNum(Math.min(cssW, cssH) * 0.026, 11, 16);
      ctx.font = "700 " + fs + "px " + FONT;
      var tw = 0;
      try { tw = ctx.measureText(text).width; } catch (err) { tw = text.length * fs * 0.6; }
      var w = tw + 16;
      var h = fs + 10;
      var x = clampNum(rect.x + rect.w / 2 - w / 2, 4, Math.max(4, cssW - w - 4));
      var y = Math.min(cssH - h - 4, rect.y + rect.h + 5);
      ctx.fillStyle = bright ? "rgba(56, 40, 22, 0.86)" : "rgba(56, 40, 22, 0.55)";
      rr(x, y, w, h, h / 2);
      ctx.fill();
      ctx.fillStyle = bright ? "#fff3c4" : "#f2ead6";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
      ctx.restore();
    }

    function drawAnchors(insts) {
      var selected = null;
      for (var i = 0; i < insts.length; i++) if (insts[i].instanceId === selectedId) selected = insts[i];
      var selDef = selected ? map.sprites[selected.itemId] : null;
      map.anchors.forEach(function (a) {
        var rect = anchorRectPx(a);
        var occ = null;
        insts.forEach(function (it) {
          if (it.slotId === a.id && it.instanceId !== selectedId) occ = it;
        });
        var compatible = !!(selDef && selDef.kind === "anchor" && a.accepts.indexOf(selDef.accepts) >= 0);
        var rad = Math.min(rect.h / 2, 18);
        ctx.save();
        if (compatible && !occ) {
          ctx.fillStyle = "rgba(255, 214, 102, 0.45)";
          ctx.strokeStyle = "#ffb703";
          ctx.lineWidth = Math.max(3, viewRect.s * 4);
          rr(rect.x, rect.y, rect.w, rect.h, rad);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          drawSlotLabel(rect, map.slotLabel[a.id] || a.label || a.id, true);
          return;
        }
        if (!occ) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.20)";
          ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
          ctx.lineWidth = Math.max(2, viewRect.s * 2.5);
          try { ctx.setLineDash([Math.max(6, viewRect.s * 8), Math.max(5, viewRect.s * 6)]); } catch (err) {}
          rr(rect.x, rect.y, rect.w, rect.h, rad);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          if (!selDef) drawSlotLabel(rect, map.slotLabel[a.id] || a.label || a.id, false);
          return;
        }
        if (compatible) {
          ctx.fillStyle = "rgba(120, 90, 70, 0.16)";
          ctx.strokeStyle = "rgba(120, 90, 70, 0.45)";
          ctx.lineWidth = 2;
          try { ctx.setLineDash([6, 6]); } catch (err2) {}
          rr(rect.x, rect.y, rect.w, rect.h, rad);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      });
    }

    // ---------- рисование: любая зона ----------

    function drawZonePlaceholder(zone) {
      var W = cssW, H = cssH;
      try {
        var sky = ctx.createLinearGradient(0, 0, 0, H * 0.42);
        sky.addColorStop(0, "#a9d6f0");
        sky.addColorStop(1, "#e9f3d8");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H * 0.42);
        var grass = ctx.createLinearGradient(0, H * 0.3, 0, H);
        grass.addColorStop(0, "#9cc96e");
        grass.addColorStop(1, "#6ea54a");
        ctx.fillStyle = grass;
        ctx.fillRect(0, H * 0.38, W, H * 0.62);
      } catch (err) {
        ctx.fillStyle = "#8fb968";
        ctx.fillRect(0, 0, W, H);
      }
      // мягкий холм и забор
      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
      ctx.beginPath();
      ctx.ellipse(W * 0.28, H * 0.5, W * 0.34, H * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#b98a5a";
      var fy = H * 0.42;
      ctx.fillRect(0, fy, W, Math.max(4, H * 0.012));
      for (var x = W * 0.05; x < W; x += W * 0.09) {
        ctx.fillRect(x, fy - H * 0.02, Math.max(5, W * 0.012), H * 0.07);
      }
      ctx.restore();
      if (zone) {
        ctx.save();
        var cx = W * 0.5, cy = H * 0.56;
        var fs = clampNum(Math.min(W, H) * 0.075, 18, 46);
        var fs2 = clampNum(fs * 0.42, 11, 18);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        var title = (zone.emoji ? zone.emoji + " " : "") + (zone.name || zone.id);
        ctx.font = "800 " + fs + "px " + FONT;
        ctx.fillStyle = "rgba(56, 40, 22, 0.72)";
        ctx.fillText(title, cx, cy, W - 40);
        ctx.font = "600 " + fs2 + "px " + FONT;
        ctx.fillStyle = "rgba(56, 40, 22, 0.55)";
        ctx.fillText(zone.subtitle || zone.baseLabel || "Зона фермы", cx, cy + fs * 0.78, W - 48);
        ctx.restore();
      }
    }

    // Метаданные шапки зоны без отрисовки на canvas: заголовок и уровень показывает DOM-панель.
    function drawZoneHeader(zone) {
      if (!zone) return { w: 0, h: 0, x: 0, y: 0, level: null, text: "" };
      var lv = computeZoneLevel(zone.id);
      var pad = clampNum(cssW * 0.014, 8, 14);
      var fsTitle = clampNum(Math.min(cssW, cssH) * 0.036, 13, 22);
      var fsSub = clampNum(fsTitle * 0.72, 10, 16);
      var title = (zone.emoji ? zone.emoji + " " : "") + (zone.name || zone.id);
      var levelText = "Уровень зоны " + lv.level + " из " + lv.max;
      var tw = title.length * fsTitle * 0.6;
      var lw = levelText.length * fsSub * 0.55;
      var maxW = Math.max(80, cssW - 20);
      var w = Math.min(maxW, Math.max(tw, lw) + pad * 2 + 6);
      var h = fsTitle + fsSub + pad * 1.6 + 6;
      return { w: w, h: h, x: 10, y: 10, level: lv, text: levelText };
    }

    function drawBadgePill(cx, cy, text, kind, maxWidth, placed, icon) {
      var fs = clampNum(Math.min(cssW, cssH) * 0.03, 11, 17);
      var font = "700 " + fs + "px " + FONT;
      ctx.save();
      var display = icon ? (icon + " " + text) : String(text);
      try { ctx.font = font; } catch (err) {}
      var tw = 0;
      try { tw = ctx.measureText(display).width; } catch (err2) { tw = display.length * fs * 0.6; }
      if (maxWidth && tw > maxWidth - 26) {
        while (tw > maxWidth - 26 && fs > 9) {
          fs -= 1;
          font = "700 " + fs + "px " + FONT;
          try { ctx.font = font; tw = ctx.measureText(display).width; } catch (err3) { tw = display.length * fs * 0.6; }
        }
      }
      var padX = 9;
      var dotR = Math.max(3, fs * 0.26);
      var markerW = icon ? 0 : (dotR * 2 + 6);
      var w = Math.min(maxWidth - 8, tw + padX * 2 + markerW);
      var h = fs + 12;
      var x = clampNum(cx - w / 2, 4, Math.max(4, cssW - w - 4));
      var y0 = clampNum(cy - h / 2, 62, Math.max(62, cssH - h - 4));
      var y = y0;
      if (placed) {
        var tries = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6];
        var bestY = y0, bestScore = Infinity;
        for (var t = 0; t < tries.length; t++) {
          var yy = y0 + tries[t] * (h + 4);
          if (yy < 62 || yy > cssH - h - 4) continue;
          var score = Math.abs(tries[t]) * 0.001;
          for (var p = 0; p < placed.length; p++) {
            var q = placed[p];
            if (x < q.x + q.w + 4 && x + w + 4 > q.x && yy < q.y + q.h + 4 && yy + h + 4 > q.y) {
              score += q.soft ? 1 : 100;
            }
          }
          if (score < bestScore) { bestScore = score; bestY = yy; }
        }
        y = bestY;
      }
      var isAnimal = kind === "animal";
      ctx.fillStyle = isAnimal ? "rgba(255, 243, 214, 0.95)" : "rgba(240, 247, 232, 0.95)";
      ctx.strokeStyle = isAnimal ? "#c98a3a" : "#9a8a5c";
      ctx.lineWidth = 2;
      rr(x, y, w, h, h / 2);
      ctx.fill();
      ctx.stroke();
      var textX = x + padX;
      if (icon) {
        ctx.fillStyle = "#4d2e12";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.font = font;
        ctx.fillText(display, textX, y + h / 2 + 0.5, w - padX * 2);
      } else {
        ctx.fillStyle = isAnimal ? "#e8902e" : "#6f9c4a";
        ctx.beginPath();
        ctx.arc(x + padX + dotR, y + h / 2, dotR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#4d2e12";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.font = font;
        ctx.fillText(display, x + padX + dotR * 2 + 4, y + h / 2 + 0.5, w - padX - dotR * 2 - 6);
      }
      ctx.restore();
      if (placed) placed.push({ x: x, y: y, w: w, h: h });
      return { x: x, y: y, w: w, h: h };
    }

    function collectZoneAnimalSprites(insts) {
      var animals = [];
      (insts || []).forEach(function (inst) {
        if (inst && inst.kind === "animal") animals.push(inst);
      });
      var total = animals.length;
      var shown = animals.slice(0, MAX_ZONE_ANIMALS);
      var hidden = Math.max(0, total - shown.length);
      return { animals: animals, shown: shown, hidden: hidden, total: total };
    }

    function drawHiddenPill(hidden) {
      if (!(hidden > 0)) return;
      var text = "ещё " + hidden;
      ctx.save();
      var fs = clampNum(Math.min(cssW, cssH) * 0.03, 12, 17);
      ctx.font = "700 " + fs + "px " + FONT;
      var tw = 0;
      try { tw = ctx.measureText(text).width; } catch (err) { tw = text.length * fs * 0.6; }
      var w = tw + 28, h = fs + 14;
      var x = cssW - w - 10, y = cssH - h - 12;
      ctx.fillStyle = "rgba(56, 40, 22, 0.86)";
      rr(x, y, w, h, h / 2);
      ctx.fill();
      ctx.fillStyle = "#fff8e6";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
      ctx.restore();
    }

    function zoneAnimalMetrics(inst, p) {
      var key = animalSpriteKeyFor(inst.itemId);
      if (!key) return null;
      var rec = ensureSpriteImage(key);
      var gp = mapToPx(p.x, p.y);
      var scale = worldSpriteScale();
      var img = rec && rec.ready ? rec.img : null;
      var ar = 1;
      if (img && img.naturalWidth && img.naturalHeight) ar = img.naturalWidth / img.naturalHeight;
      var rel = 1;
      try {
        if (F.Farm && typeof F.Farm.animalDisplayScale === "function") rel = F.Farm.animalDisplayScale(inst.itemId);
      } catch (eRel) { rel = 1; }
      var h = 290 * scale * rel;
      var w = h * ar;
      var maxW = 340 * scale;
      if (w > maxW) { w = maxW; h = w / ar; }
      // спрайт не должен выходить за края canvas по X (особенно у края roamArea на узком экране)
      if (w >= cssW) gp.x = cssW / 2;
      else gp.x = clampNum(gp.x, w / 2, cssW - w / 2);
      var ax = 0.5, ay = 0.92;
      return { key: key, rec: rec, gp: gp, w: w, h: h, x: gp.x - ax * w, y: gp.y - ay * h, scale: scale };
    }

    function drawZoneAnimal(inst, p) {
      var mt = zoneAnimalMetrics(inst, p);
      if (!mt) {
        drawSpritePlaceholder({ kind: "animal" }, mapToPx(p.x, p.y).x - 30, mapToPx(p.x, p.y).y - 60, 60, 60);
        return;
      }
      var w = mt.w, h = mt.h, x = mt.x, y = mt.y, gp = mt.gp;
      lastSpriteMetrics[inst.instanceId] = { x: x, y: y, w: w, h: h, cx: gp.x, cy: gp.y };
      ctx.save();
      ctx.fillStyle = "rgba(40, 55, 25, 0.20)";
      ctx.beginPath();
      ctx.ellipse(gp.x, gp.y, w * 0.22, Math.max(2, h * 0.045), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      var img = mt.rec && mt.rec.ready ? mt.rec.img : null;
      if (img) {
        ctx.save();
        var dyZone = teaseWalkDy(inst);
        try {
          if (teaseWalkFlip(inst)) {
            ctx.translate(x + w, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(img, 0, y + dyZone, w, h);
          } else {
            ctx.drawImage(img, x, y + dyZone, w, h);
          }
        } catch (err) { drawSpritePlaceholder({ kind: "animal" }, x, y, w, h); }
        ctx.restore();
      } else {
        drawSpritePlaceholder({ kind: "animal" }, x, y, w, h);
      }
    }

    // M11-C В6.1: купленные апгрейды/декор с картинкой рисуются в зоне спрайтом,
    // а не текстовой плашкой; плашка остаётся только для безкартинкиных улучшений.
    var zonePropDrawn = {};
    var drawFrame = 0;

    function zonePropSpriteKey(itemId) {
      if (!itemId) return null;
      if (itemId === "feeder") return "pen/feeder";
      if (itemId === "drinker") return "pen/drinker";
      var k = "item/" + itemId;
      return resolveAsset(k) ? k : null;
    }

    function drawZoneProps(insts) {
      zonePropDrawn = {};
      var props = [];
      (insts || []).forEach(function (inst) {
        if (!inst || inst.kind === "animal") return;
        var key = zonePropSpriteKey(inst.itemId);
        if (!key) return;
        props.push({ inst: inst, key: key });
      });
      props.sort(function (a, b) {
        return a.inst.y - b.inst.y || (a.inst.instanceId < b.inst.instanceId ? -1 : 1);
      });
      var frameAt = drawFrame;
      props.forEach(function (p) {
        // синхронная загрузка картинки могла запустить полную перерисовку — внешний проход устарел
        if (drawFrame !== frameAt) return;
        var rec = ensureSpriteImage(p.key);
        if (drawFrame !== frameAt) return;
        if (!rec || !rec.ready || !rec.img) return;
        var pt = mapToPx(clampNum(p.inst.x, 0, 1), clampNum(p.inst.y, 0, 1));
        var h = clampNum(cssH * 0.26, 44, 210);
        var iw = rec.img.naturalWidth || rec.img.width || 1;
        var ih = rec.img.naturalHeight || rec.img.height || 1;
        var w = h * (iw / ih);
        // «чуть ближе к переднему плану», чем впекаемый в фон оригинал (пугало в поле)
        var baseY = pt.y + clampNum(cssH * 0.03, 8, 24);
        var x = pt.x - w / 2;
        var y = baseY - h;
        ctx.save();
        ctx.fillStyle = "rgba(40, 55, 25, 0.18)";
        ctx.beginPath();
        ctx.ellipse(pt.x, baseY - 2, w * 0.28, Math.max(3, h * 0.045), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        try {
          ctx.drawImage(rec.img, x, y, w, h);
        } catch (err) { return; }
        zonePropDrawn[p.inst.itemId] = (zonePropDrawn[p.inst.itemId] || 0) + 1;
        lastSpriteMetrics["prop:" + p.inst.instanceId] = { x: x, y: y, w: w, h: h, cx: pt.x, cy: baseY, soft: true, spriteKey: p.key, instanceId: p.inst.instanceId };
      });
    }

    function drawZoneSprites(insts) {
      var info = collectZoneAnimalSprites(insts);
      if (!info.total) return info;
      var pos = {};
      insts.forEach(function (inst) {
        if (inst.kind !== "animal") return;
        var v = ensureVisual(inst);
        pos[inst.instanceId] = { x: v.x, y: v.y };
      });
      var shown = info.shown.slice().sort(function (a, b) {
        var pa = pos[a.instanceId], pb = pos[b.instanceId];
        if (Math.abs(pa.y - pb.y) > 1e-9) return pa.y - pb.y;
        return a.instanceId < b.instanceId ? -1 : (a.instanceId > b.instanceId ? 1 : 0);
      });
      shown.forEach(function (inst) {
        drawZoneAnimal(inst, pos[inst.instanceId]);
      });
      return info;
    }

    function zoneUpgradePills(zone, insts) {
      var grouped = {};
      var order = [];
      (insts || []).forEach(function (inst) {
        if (!inst || inst.kind === "animal") return;
        if (!grouped[inst.itemId]) {
          grouped[inst.itemId] = { itemId: inst.itemId, count: 0, sx: 0, sy: 0 };
          order.push(inst.itemId);
        }
        var g = grouped[inst.itemId];
        g.count++;
        g.sx += inst.x;
        g.sy += inst.y;
      });
      return order.map(function (id) {
        var g = grouped[id];
        var label = shortNameFor(zone, id);
        if (g.count > 1) label += " ×" + g.count;
        var category = zone && zone.upgrades ? zone.upgrades[id] : null;
        var icon = (F.Farm && typeof F.Farm.upgradeIcon === "function") ? F.Farm.upgradeIcon(category, "✨") : "✨";
        return { itemId: id, label: label, count: g.count, x: g.sx / g.count, y: g.sy / g.count, icon: icon, category: category };
      });
    }

    function drawZoneUpgradeBadges(zone, insts, headerInfo) {
      var pills = zoneUpgradePills(zone, insts);
      // подписи улучшений не наезжают на спрайты животных (например, «Мостик» на карасей в пруду)
      var placed = [];
      Object.keys(lastSpriteMetrics).forEach(function (id) {
        var m = lastSpriteMetrics[id];
        if (m && m.w > 0 && m.h > 0) placed.push({ x: m.x, y: m.y, w: m.w, h: m.h, soft: true });
      });
      pills.forEach(function (it) {
        if ((zonePropDrawn[it.itemId] || 0) >= it.count) return; // В6.1: спрайт нарисован — текстовая плашка не нужна
        var pt = mapToPx(clampNum(it.x, 0, 1), clampNum(it.y, 0, 1));
        var cy = pt.y - clampNum(cssH * 0.02, 6, 14);
        if (headerInfo && pt.x < headerInfo.x + headerInfo.w + 20 && cy < headerInfo.y + headerInfo.h + 16) {
          cy = headerInfo.y + headerInfo.h + 26;
        }
        drawBadgePill(pt.x, cy, it.label, "upgrade", cssW - 16, placed, it.icon);
      });
      return pills.length;
    }

    function drawZoneAnchors(zone, insts) {
      if (!zone || !zone.anchors) return;
      zone.anchors.forEach(function (a) {
        var rect = anchorRectPx(a);
        var occ = null;
        insts.forEach(function (it) { if (it.slotId === a.id) occ = it; });
        ctx.save();
        ctx.fillStyle = occ ? "rgba(255, 214, 102, 0.32)" : "rgba(255, 255, 255, 0.18)";
        ctx.strokeStyle = occ ? "#ffb703" : "rgba(255, 255, 255, 0.82)";
        ctx.lineWidth = Math.max(2, viewRect.s * 2.5);
        if (!occ) {
          try { ctx.setLineDash([Math.max(6, viewRect.s * 8), Math.max(5, viewRect.s * 6)]); } catch (err) {}
        }
        rr(rect.x, rect.y, rect.w, rect.h, Math.min(rect.h / 2, 16));
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        // В6.1: у занятого слота с нарисованным спрайтом подпись не дублируем —
        // текст остаётся только для пустых слотов и выбранного предмета
        var hideLabel = occ && (zonePropDrawn[occ.itemId] || 0) > 0 && selectedId !== occ.instanceId;
        if (!hideLabel) drawSlotLabel(rect, a.label || (zone.slotLabel && zone.slotLabel[a.id]) || a.id, !!occ);
      });
    }

    function drawZone() {
      var zone = zoneDef(currentZoneId);
      ctx.fillStyle = "#8fb968";
      ctx.fillRect(0, 0, cssW, cssH);
      var bg = getBgRec(currentZoneId);
      var bgDrawn = false;
      if (bg && bg.ready && bg.img) {
        try {
          bgDrawn = drawCoverImage(bg.img, 0, 0, cssW, cssH, 0.5);
        } catch (err) { bgDrawn = false; }
      }
      if (!bgDrawn) drawZonePlaceholder(zone || { id: currentZoneId, name: currentZoneId });

      Placement.sync(state, currentZoneId);
      var insts = Placement.getInstances(state, currentZoneId);
      syncVisualsWithState(insts, false);
      var drawOrder = ["background"];
      var header = drawZoneHeader(zone);
      drawZoneProps(insts);
      drawOrder.push("props");
      var spriteInfo = drawZoneSprites(insts);
      drawTeaseFoods();
      drawOrder.push("sprites");
      drawZoneUpgradeBadges(zone, insts, header);
      drawOrder.push("badges");
      if (spriteInfo && spriteInfo.hidden > 0) drawHiddenPill(spriteInfo.hidden);
      if (edit) {
        drawZoneAnchors(zone, insts);
        drawOrder.push("anchors");
      }
      drawOrder.push("header");
      drawOrder.push("hint");
      lastDrawOrder = drawOrder;
      drawHint();
    }

    function drawSpritePlaceholder(def, x, y, w, h) {
      if (def.kind === "animal") {
        ctx.fillStyle = "#fff7e6";
        ctx.strokeStyle = "#c9a876";
        ctx.lineWidth = Math.max(2, w * 0.02);
        ctx.beginPath();
        ctx.ellipse(x + w * 0.56, y + h * 0.55, w * 0.36, h * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(x + w * 0.32, y + h * 0.38, w * 0.22, h * 0.2, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#f3d6b8";
        ctx.beginPath();
        ctx.ellipse(x + w * 0.3, y + h * 0.42, w * 0.11, h * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#5b3a22";
        ctx.beginPath();
        ctx.arc(x + w * 0.27, y + h * 0.36, Math.max(1.5, w * 0.018), 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + w * 0.36, y + h * 0.36, Math.max(1.5, w * 0.018), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#8a5a33";
        ctx.fillRect(x + w * 0.38, y + h * 0.8, w * 0.07, h * 0.14);
        ctx.fillRect(x + w * 0.62, y + h * 0.8, w * 0.07, h * 0.14);
        return;
      }
      if (def.accepts === "feeder") {
        ctx.fillStyle = "#a06a3a";
        ctx.strokeStyle = "#6d4523";
        ctx.lineWidth = Math.max(2, w * 0.015);
        rr(x + w * 0.08, y + h * 0.35, w * 0.84, h * 0.45, w * 0.06);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#e8902e";
        ctx.beginPath();
        ctx.arc(x + w * 0.35, y + h * 0.42, w * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#7fb04e";
        ctx.beginPath();
        ctx.arc(x + w * 0.6, y + h * 0.4, w * 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#8a5a33";
        ctx.fillRect(x + w * 0.14, y + h * 0.78, w * 0.1, h * 0.16);
        ctx.fillRect(x + w * 0.76, y + h * 0.78, w * 0.1, h * 0.16);
        return;
      }
      if (def.accepts === "drinker") {
        ctx.fillStyle = "#a06a3a";
        ctx.strokeStyle = "#6d4523";
        ctx.lineWidth = Math.max(2, w * 0.015);
        rr(x + w * 0.06, y + h * 0.25, w * 0.88, h * 0.55, w * 0.08);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#6fb7e0";
        rr(x + w * 0.14, y + h * 0.33, w * 0.72, h * 0.26, w * 0.05);
        ctx.fill();
        ctx.fillStyle = "#8a5a33";
        ctx.fillRect(x + w * 0.14, y + h * 0.78, w * 0.12, h * 0.16);
        ctx.fillRect(x + w * 0.74, y + h * 0.78, w * 0.12, h * 0.16);
        return;
      }
      ctx.fillStyle = "#d9a45b";
      ctx.strokeStyle = "#7a5226";
      ctx.lineWidth = 2;
      rr(x + w * 0.1, y + h * 0.2, w * 0.8, h * 0.6, w * 0.08);
      ctx.fill();
      ctx.stroke();
    }

    function spriteMetrics(inst, p) {
      var def = map.sprites[inst.itemId];
      if (!def) return null;
      var gp = mapToPx(p.x, p.y);
      var scale = worldSpriteScale();
      var size = def.size || { w: 120, h: 120 };
      var w = size.w * scale, h = size.h * scale;
      var ax = def.anchor ? def.anchor[0] : 0.5;
      var ay = def.anchor ? def.anchor[1] : 0.9;
      return { def: def, gp: gp, scale: scale, w: w, h: h, x: gp.x - ax * w, y: gp.y - ay * h };
    }

    function drawItem(inst, p) {
      var mt = spriteMetrics(inst, p);
      if (!mt) return;
      var def = mt.def;
      var gp = mt.gp, w = mt.w, h = mt.h, x = mt.x, y = mt.y, scale = mt.scale;
      var selected = edit && selectedId === inst.instanceId;
      // мягкая тень на земле
      ctx.save();
      ctx.fillStyle = "rgba(40, 55, 25, 0.20)";
      ctx.beginPath();
      ctx.ellipse(gp.x, gp.y, w * (def.kind === "animal" ? 0.22 : 0.3), Math.max(3, h * 0.045), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (selected) {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 196, 46, 0.95)";
        ctx.lineWidth = Math.max(3, scale * 5);
        rr(x - 9 * scale - 2, y - 9 * scale - 2, w + 18 * scale + 4, h + 18 * scale + 4, Math.max(10, 18 * scale));
        ctx.stroke();
        ctx.restore();
      }
      var imgRec = images[def.src];
      ctx.save();
      if (dragging && dragging.instanceId === inst.instanceId) ctx.globalAlpha = 0.92;
      if (imgRec && imgRec.ready && imgRec.img) {
        var dyAn = def.kind === "animal" ? teaseWalkDy(inst) : 0;
        try {
          if (def.kind === "animal" && teaseWalkFlip(inst)) {
            ctx.translate(x + w, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(imgRec.img, 0, y + dyAn, w, h);
          } else {
            ctx.drawImage(imgRec.img, x, y + dyAn, w, h);
          }
        } catch (err) {
          drawSpritePlaceholder(def, x, y, w, h);
        }
      } else {
        drawSpritePlaceholder(def, x, y, w, h);
      }
      ctx.restore();
      if (selected) {
        ctx.save();
        ctx.strokeStyle = "#ffb703";
        ctx.lineWidth = Math.max(2, scale * 3.5);
        ctx.beginPath();
        ctx.ellipse(gp.x, gp.y, w * 0.24 + 6, Math.max(5, h * 0.06) + 3, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawDropPreview() {
      if (!dragging) return;
      ctx.save();
      if (dragging.previewOk && dragging.previewSlot) {
        var a = map.anchorsById[dragging.previewSlot];
        if (a) {
          var r = anchorRectPx(a);
          ctx.fillStyle = "rgba(127, 194, 79, 0.35)";
          ctx.strokeStyle = "#3d8b2f";
          ctx.lineWidth = Math.max(3, viewRect.s * 4);
          rr(r.x, r.y, r.w, r.h, Math.min(r.h / 2, 18));
          ctx.fill();
          ctx.stroke();
        }
      } else if (dragging.previewOk) {
        var gp = mapToPx(dragging.previewX, dragging.previewY);
        ctx.strokeStyle = "rgba(63, 139, 47, 0.85)";
        ctx.lineWidth = Math.max(2, viewRect.s * 3);
        ctx.beginPath();
        ctx.ellipse(gp.x, gp.y, 44 * viewRect.s, 18 * viewRect.s, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        var gp2 = mapToPx(dragging.previewX, dragging.previewY);
        ctx.strokeStyle = "rgba(150, 90, 60, 0.55)";
        ctx.lineWidth = Math.max(2, viewRect.s * 3);
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.ellipse(gp2.x, gp2.y, 40 * viewRect.s, 16 * viewRect.s, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // M11-C В9: порция лакомства на земле — спрайт item/<id>, при жевании уменьшается
    function drawTeaseFoods() {
      if (!tease.foods.length) return;
      var scale = worldSpriteScale();
      tease.foods.forEach(function (food) {
        var rec = ensureSpriteImage(food.foodKey);
        var gp = mapToPx(food.x, food.y);
        var base = 96 * scale;
        var s = 1;
        if (food.state === "eating") {
          var dur = food.fast ? TEASE_EAT_FAST_S : TEASE_EAT_S;
          s = food.reduced ? 0.62 : Math.max(0.16, 1 - 0.78 * Math.min(1, food.t / dur));
          if (!food.reduced) s *= 1 + 0.07 * Math.sin(food.t * 17);
        } else if (food.state === "gone") {
          s = 0.12;
        }
        var w = base * s, h = base * s;
        var bob = food.state === "waiting" ? Math.abs(Math.sin(tease.clock * 2.3 + food.fid.length)) * 2.5 * scale : 0;
        ctx.save();
        ctx.fillStyle = "rgba(40, 55, 25, 0.16)";
        ctx.beginPath();
        ctx.ellipse(gp.x, gp.y, Math.max(3, base * 0.26), Math.max(2, base * 0.07), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        var img = rec && rec.ready ? rec.img : null;
        if (img) {
          try { ctx.drawImage(img, gp.x - w / 2, gp.y - h + base * 0.3 - bob, w, h); } catch (err) {}
        } else {
          ctx.save();
          ctx.fillStyle = "#e8902e";
          ctx.beginPath();
          ctx.arc(gp.x, gp.y - h * 0.35 - bob, Math.max(3, w * 0.3), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      });
    }

    // M11-C В9 походка: покачивание, прыжок «довольный», разворот спрайта по направлению движения
    function teaseWalkDy(inst) {
      var v = visuals[inst.instanceId];
      if (!v) return 0;
      var dy = 0;
      if (v.tease && v.tease.phase === "walk") dy -= Math.abs(Math.sin(v.tease.bob)) * 3.2 * worldSpriteScale();
      if (v.happy > 0) dy -= Math.abs(Math.sin(tease.clock * 7.5)) * 9 * worldSpriteScale();
      return dy;
    }

    function teaseWalkFlip(inst) {
      var v = visuals[inst.instanceId];
      return !!(v && v.tease && v.tease.phase === "walk" && v.flip);
    }

    function computeVisualPositions(insts) {
      var out = {};
      insts.forEach(function (inst) {
        var v = ensureVisual(inst);
        if (dragging && dragging.instanceId === inst.instanceId) {
          out[inst.instanceId] = { x: dragging.previewX, y: dragging.previewY };
        } else {
          out[inst.instanceId] = { x: v.x, y: v.y };
        }
      });
      return out;
    }

    function drawPen() {
      ctx.fillStyle = "#8fb968";
      ctx.fillRect(0, 0, cssW, cssH);
      var bg = getBgRec("pen");
      if (bg && bg.ready && bg.img) {
        var penBgOk = false;
        try { penBgOk = drawCoverImage(bg.img, 0, 0, cssW, cssH, 0.45); } catch (err) { penBgOk = false; }
        if (!penBgOk) drawPenPlaceholder();
      } else {
        drawPenPlaceholder();
      }

      var insts = Placement.getInstances(state, "pen");
      syncVisualsWithState(insts, false);

      var pos = computeVisualPositions(insts);
      var order = insts.slice().sort(function (a, b) {
        var pa = pos[a.instanceId], pb = pos[b.instanceId];
        if (Math.abs(pa.y - pb.y) > 1e-9) return pa.y - pb.y;
        return a.instanceId < b.instanceId ? -1 : (a.instanceId > b.instanceId ? 1 : 0);
      });
      var dragged = null;
      order.forEach(function (inst) {
        if (dragging && dragging.instanceId === inst.instanceId) { dragged = inst; return; }
        drawItem(inst, pos[inst.instanceId]);
      });
      if (dragging) drawDropPreview();
      if (dragged) drawItem(dragged, pos[dragged.instanceId]);
      drawTeaseFoods();
      // подсветка и подписи якорей — поверх спрайтов, чтобы «Кормушка 1/2» и «Поилка» читались
      var drawOrder = ["background", "sprites"];
      if (edit) {
        drawAnchors(insts);
        drawOrder.push("anchors");
      }
      drawZoneHeader(zoneDef("pen"));
      drawOrder.push("header");
      drawOrder.push("hint");
      lastDrawOrder = drawOrder;
      drawHint();
    }

    function draw() {
      if (destroyed) return;
      if (!ctx) return;
      drawFrame++;
      var t = nowMs();
      var dt = lastTs ? Math.min(0.05, Math.max(0, (t - lastTs) / 1000)) : 0;
      lastTs = t;
      try {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);
        if (mode === "overview") {
          drawOverview();
        } else if (mode === "pen") {
          updateTeaseSim(dt);
          updateWander(dt);
          drawPen();
        } else {
          updateTeaseSim(dt);
          updateWander(dt);
          drawZone();
        }
        ctx.restore();
      } catch (err) {
        try { ctx.restore(); } catch (e2) {}
        pushDiag(err);
      }
    }

    // ---------- цикл анимации ----------

    function shouldAnimate() {
      if (typeof document !== "undefined" && document.hidden) return false;
      if (destroyed || edit || dragging || isReducedMotion()) return false;
      if (typeof requestAnimationFrame !== "function") return false;
      if (mode === "pen") return true;
      if (mode === "zone") return zoneHasAnimals(currentZoneId);
      return false;
    }

    function stopLoop() {
      if (rafId == null) return;
      try {
        if (rafKind === "raf" && typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
        else if (rafKind === "timeout" && typeof clearTimeout === "function") clearTimeout(rafId);
      } catch (err) {}
      rafId = null;
      rafKind = null;
    }

    function onFrame() {
      rafId = null;
      rafKind = null;
      if (destroyed) return;
      draw();
      if (shouldAnimate()) startLoop();
    }

    function startLoop() {
      if (destroyed || rafId != null || !shouldAnimate()) return;
      if (typeof requestAnimationFrame === "function") {
        rafKind = "raf";
        rafId = requestAnimationFrame(onFrame);
      } else if (typeof setTimeout === "function") {
        rafKind = "timeout";
        rafId = setTimeout(onFrame, 16);
      }
    }

    // ---------- выбор, перемещение, API ----------

    function snapQueryPoint(inst, x, y) {
      if (currentZoneId !== "pen") return { x: x, y: y };
      var def = map.sprites[inst.itemId];
      if (!def || def.kind !== "anchor") return { x: x, y: y };
      var hits = map.anchors.filter(function (a) {
        if (a.accepts.indexOf(def.accepts) < 0) return false;
        return Math.abs(x - a.x) <= a.w / 2 + 0.004 && Math.abs(y - a.y) <= a.h / 2 + 0.004;
      });
      if (!hits.length) return { x: x, y: y };
      var best = hits[0], bd = Infinity;
      hits.forEach(function (a) {
        var d = (a.x - x) * (a.x - x) + (a.y - y) * (a.y - y);
        if (d < bd) { bd = d; best = a; }
      });
      return { x: best.x, y: best.y };
    }

    function select(id) {
      if (id == null) {
        selectedId = null;
        draw();
        return;
      }
      if (!findInstance(id)) {
        selectedId = null;
        return;
      }
      selectedId = id;
      draw();
    }

    function moveSelectedTo(x, y) {
      if (!selectedId) {
        return { ok: false, reason: "no_selection", message: "Сначала выбери предмет" };
      }
      var inst = findInstance(selectedId);
      if (!inst) {
        selectedId = null;
        return { ok: false, reason: "not_found", message: "Предмет не найден" };
      }
      if (!isNum(x) || !isNum(y)) {
        return { ok: false, reason: "invalid", message: "Неверная позиция" };
      }
      if (x < 0 || x > 1 || y < 0 || y > 1) {
        return { ok: false, reason: "bounds", message: "Это за пределами загона" };
      }
      var q = snapQueryPoint(inst, x, y);
      var res = Placement.move(state, selectedId, q.x, q.y, currentZoneId);
      if (res && res.ok) {
        var v = ensureVisual(inst);
        v.x = inst.x;
        v.y = inst.y;
        v.tx = inst.x;
        v.ty = inst.y;
        v.wait = 1.0;
        v.homeX = inst.x;
        v.homeY = inst.y;
        persist();
      } else {
        showHint((res && res.message) || "Сюда не получится поставить");
      }
      draw();
      return res;
    }

    function cancelDrag() {
      var d = dragging;
      dragging = null;
      downInfo = null;
      if (d) {
        var inst = findInstance(d.instanceId);
        if (inst) {
          var v = ensureVisual(inst);
          v.x = inst.x;
          v.y = inst.y;
          v.tx = inst.x;
          v.ty = inst.y;
          v.wait = 0.8;
          v.homeX = inst.x;
          v.homeY = inst.y;
        }
      }
    }

    function finishDrag() {
      var d = dragging;
      dragging = null;
      downInfo = null;
      if (!d) return;
      var inst = findInstance(d.instanceId);
      if (!inst) { draw(); return; }
      var res = Placement.move(state, d.instanceId, d.previewX, d.previewY);
      var v = ensureVisual(inst);
      if (res && res.ok) {
        v.x = inst.x;
        v.y = inst.y;
        v.tx = inst.x;
        v.ty = inst.y;
        v.wait = 1.0;
        v.homeX = inst.x;
        v.homeY = inst.y;
        persist();
      } else {
        v.x = d.startX;
        v.y = d.startY;
        v.tx = d.startX;
        v.ty = d.startY;
        v.wait = 0.8;
        v.homeX = inst.x;
        v.homeY = inst.y;
        showHint((res && res.message) || "Сюда не получится поставить");
      }
      draw();
    }

    // ---------- указатель ----------

    function eventPoint(e) {
      var rect = null;
      try { rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null; } catch (err) { rect = null; }
      var cw = rect && rect.width ? rect.width : 0;
      var ch = rect && rect.height ? rect.height : 0;
      var clientX = e && isNum(e.clientX) ? e.clientX : 0;
      var clientY = e && isNum(e.clientY) ? e.clientY : 0;
      var x = cw ? (clientX - rect.left) * (cssW / cw) : clientX;
      var y = ch ? (clientY - rect.top) * (cssH / ch) : clientY;
      return { x: x, y: y };
    }

    function capture(e) {
      if (e && e.pointerId != null && canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      }
    }

    function releaseCapture(e) {
      if (e && e.pointerId != null && canvas.releasePointerCapture) {
        try {
          if (!canvas.hasPointerCapture || canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        } catch (err) {}
      }
    }

    function hitTestInstances(insts, px, py) {
      var pos = computeVisualPositions(insts);
      var list = insts.slice().sort(function (a, b) {
        var pa = pos[a.instanceId], pb = pos[b.instanceId];
        if (Math.abs(pa.y - pb.y) > 1e-9) return pb.y - pa.y;
        return a.instanceId > b.instanceId ? -1 : (a.instanceId < b.instanceId ? 1 : 0);
      });
      for (var i = 0; i < list.length; i++) {
        var inst = list[i];
        var mt = spriteMetrics(inst, pos[inst.instanceId]);
        if (!mt) continue;
        if (mt.def.kind === "animal") {
          // M2-ревью №3: у животных хитбокс уже прямоугольника спрайта —
          // эллипс по туловищу/ногам, чтобы не перехватывать тапы по соседнему лугу.
          var cx = mt.gp.x, cy = mt.gp.y - mt.h * 0.28;
          var rx = Math.max(6, mt.w * 0.27), ry = Math.max(6, mt.h * 0.33);
          var ndx = (px - cx) / rx, ndy = (py - cy) / ry;
          if (ndx * ndx + ndy * ndy <= 1) return inst;
        } else if (px >= mt.x && px <= mt.x + mt.w && py >= mt.y && py <= mt.y + mt.h) {
          return inst;
        }
      }
      return null;
    }

    function handleOverviewTap(px, py) {
      var L = overviewLayout();
      if (!(L.cellW > 0) || !(L.cellH > 0)) return;
      if (px < 0 || py < 0 || px >= L.w || py >= L.gridH) return;
      var cellX = Math.floor(px / L.cellW);
      var cellY = Math.floor(py / L.cellH);
      if (cellX < 0) cellX = 0;
      if (cellX > 11) cellX = 11;
      if (cellY < 0) cellY = 0;
      if (cellY > 15) cellY = 15;
      for (var i = 0; i < OVERVIEW_ZONES.length; i++) {
        var z = OVERVIEW_ZONES[i];
        if (cellX >= z.c0 && cellX <= z.c1 && cellY >= z.r0 && cellY <= z.r1) {
          var open = isZoneOpen(z);
          if (open) {
            if (z.id === "pen") {
              if (onZoneOpen) {
                try { onZoneOpen("pen"); } catch (errCb) { pushDiag(errCb); }
              }
              if (!destroyed) enterZone("pen");
              return;
            }
            if (onZoneOpen) {
              var opened = false;
              try { onZoneOpen(z.id); opened = true; } catch (errCb2) { pushDiag(errCb2); }
              if (opened && !destroyed) {
                enterZone(z.id);
                return;
              }
              draw();
              return;
            }
            showHint("«" + z.title + "» открыто!");
            draw();
            return;
          }
          if (z.id === "pen") {
            showHint("Загон ещё закрыт");
          } else if (z.after) {
            showHint("«" + z.title + "» откроется после раздела «" + z.after + "»");
          } else {
            showHint("«" + z.title + "» скоро появится");
          }
          draw();
          return;
        }
      }
      showHint("Это тропинка. Загляни в загон!");
      draw();
    }

    function onPointerDown(e) {
      if (destroyed) return;
      if (e && e.button != null && e.button !== 0) return;
      if (e && e.cancelable && e.preventDefault) {
        try { e.preventDefault(); } catch (err) {}
      }
      var pt = eventPoint(e);
      if (mode === "overview") {
        downInfo = { pointerId: e ? e.pointerId : null, startX: pt.x, startY: pt.y, hitId: null, moved: false };
        return;
      }
      if (mode !== "pen") return;
      if (!edit) return;
      var insts = Placement.getInstances(state, "pen");
      var hit = hitTestInstances(insts, pt.x, pt.y);
      var mp = pxToMap(pt.x, pt.y);
      // M2-ревью №3: если уже выбран зверь и тап пришёлся по другому зверю,
      // но далеко от его земли (лап/следа) — переносим выбранного, а не переключаем выбор.
      if (hit && selectedId && selectedId !== hit.instanceId &&
          map.isInPolygon(mp, map.roamArea)) {
        var selInst = findInstance(selectedId);
        var selDef = selInst ? map.sprites[selInst.itemId] : null;
        var hitDef = map.sprites[hit.itemId];
        if (selDef && selDef.kind === "animal" && hitDef && hitDef.kind === "animal") {
          var hitMt = spriteMetrics(hit, { x: hit.x, y: hit.y });
          if (hitMt) {
            var hitGroundMap = pxToMap(hitMt.gp.x, hitMt.gp.y);
            var gdx = mp.x - hitGroundMap.x, gdy = mp.y - hitGroundMap.y;
            if (Math.sqrt(gdx * gdx + gdy * gdy) > 0.065) hit = null;
          }
        }
      }
      downInfo = {
        pointerId: e ? e.pointerId : null,
        startX: pt.x,
        startY: pt.y,
        startMapX: mp.x,
        startMapY: mp.y,
        hitId: hit ? hit.instanceId : null,
        moved: false
      };
      if (hit) {
        selectedId = hit.instanceId;
        draw();
      }
      capture(e);
    }

    function onPointerMove(e) {
      if (destroyed) return;
      if (e && e.cancelable && e.preventDefault) {
        try { e.preventDefault(); } catch (err) {}
      }
      var pt = eventPoint(e);
      if (mode === "overview") {
        if (downInfo) {
          var ddx = pt.x - downInfo.startX, ddy = pt.y - downInfo.startY;
          if (ddx * ddx + ddy * ddy > DRAG_THRESHOLD * DRAG_THRESHOLD) downInfo.moved = true;
        }
        return;
      }
      if (!downInfo) return;
      if (mode !== "pen") return;
      if (e && e.pointerId != null && downInfo.pointerId != null && e.pointerId !== downInfo.pointerId) return;
      if (!dragging) {
        if (downInfo.moved) return;
        var dx = pt.x - downInfo.startX, dy = pt.y - downInfo.startY;
        if (dx * dx + dy * dy < DRAG_THRESHOLD * DRAG_THRESHOLD) return;
        downInfo.moved = true;
        if (!downInfo.hitId) return;
        var inst = findInstance(downInfo.hitId);
        if (!inst) { downInfo = null; return; }
        selectedId = inst.instanceId;
        var v = ensureVisual(inst);
        dragging = {
          instanceId: inst.instanceId,
          pointerId: e && e.pointerId != null ? e.pointerId : downInfo.pointerId,
          grabDx: v.x - downInfo.startMapX,
          grabDy: v.y - downInfo.startMapY,
          startX: v.x,
          startY: v.y,
          curX: v.x,
          curY: v.y,
          previewX: v.x,
          previewY: v.y,
          previewSlot: null,
          previewOk: true,
          previewReason: null
        };
        stopLoop();
      }
      var mp = pxToMap(pt.x, pt.y);
      var gx = clampNum(mp.x + dragging.grabDx, 0, 1);
      var gy = clampNum(mp.y + dragging.grabDy, 0, 1);
      var inst2 = findInstance(dragging.instanceId);
      if (!inst2) { cancelDrag(); draw(); return; }
      var q = snapQueryPoint(inst2, gx, gy);
      var res = Placement.canPlace(state, dragging.instanceId, q.x, q.y);
      dragging.curX = gx;
      dragging.curY = gy;
      if (res && res.ok) {
        dragging.previewX = res.x;
        dragging.previewY = res.y;
        dragging.previewSlot = res.slotId || null;
        dragging.previewOk = true;
        dragging.previewReason = null;
      } else {
        dragging.previewX = gx;
        dragging.previewY = gy;
        dragging.previewSlot = null;
        dragging.previewOk = false;
        dragging.previewReason = res ? res.reason : "invalid";
      }
      draw();
    }

    function onPointerUp(e) {
      if (destroyed) return;
      if (mode === "overview") {
        var hadDown = downInfo;
        downInfo = null;
        releaseCapture(e);
        if (hadDown && !hadDown.moved) {
          var ptOv = eventPoint(e);
          handleOverviewTap(ptOv.x, ptOv.y);
        }
        return;
      }
      if (mode !== "pen") {
        downInfo = null;
        releaseCapture(e);
        return;
      }
      if (downInfo && e && e.pointerId != null && downInfo.pointerId != null && e.pointerId !== downInfo.pointerId) return;
      if (dragging) {
        finishDrag();
      } else if (downInfo && !downInfo.moved) {
        var pt = eventPoint(e);
        if (downInfo.hitId) {
          selectedId = downInfo.hitId;
          draw();
        } else if (edit && selectedId) {
          var mp = pxToMap(pt.x, pt.y);
          moveSelectedTo(clampNum(mp.x, 0, 1), clampNum(mp.y, 0, 1));
        }
      }
      downInfo = null;
      releaseCapture(e);
      startLoop();
    }

    function onPointerCancel(e) {
      if (destroyed) return;
      if (mode !== "overview" && mode !== "pen") {
        downInfo = null;
        releaseCapture(e);
        return;
      }
      if (dragging) {
        cancelDrag();
        draw();
      } else {
        downInfo = null;
      }
      releaseCapture(e);
      startLoop();
    }

    function onWindowResize() {
      if (destroyed) return;
      resize();
      draw();
    }

    function onVisibilityChange() {
      if (destroyed) return;
      if (typeof document !== "undefined" && document.hidden) stopLoop();
      else startLoop();
    }

    // ---------- публичные методы ----------

    function enterZone(zoneId) {
      if (destroyed) return false;
      var zid = zoneId == null ? "pen" : String(zoneId);
      var zone = zoneDef(zid);
      if (!zone) {
        showHint("Зона не найдена");
        draw();
        return false;
      }
      currentZoneId = zid;
      mode = zid === "pen" ? "pen" : "zone";
      edit = false;
      selectedId = null;
      dragging = null;
      downInfo = null;
      editSnapshot = null;
      hint = null;
      teaseClear();
      Placement.sync(state, zid);
      if (zid === "pen") {
        resetVisualsToState();
      } else {
        visuals = {};
        ensureZoneBg(zid);
        var zoneInsts = Placement.getInstances(state, zid);
        zoneInsts.forEach(function (inst) {
          if (inst.kind === "animal") ensureSpriteImage(animalSpriteKeyFor(inst.itemId));
        });
      }
      resize();
      draw();
      if (zid === "pen" || shouldAnimate()) startLoop();
      else stopLoop();
      return true;
    }

    function enterPen() {
      return enterZone("pen");
    }

    function exitToOverview() {
      if (destroyed) return;
      if (dragging) cancelDrag();
      mode = "overview";
      currentZoneId = "pen";
      edit = false;
      selectedId = null;
      editSnapshot = null;
      downInfo = null;
      teaseClear();
      stopLoop();
      ensureOverviewAssets();
      draw();
    }

    function exitPen() {
      exitToOverview();
    }

    function setEdit(on) {
      if (destroyed) return;
      on = !!on;
      if (dragging) cancelDrag();
      downInfo = null;
      if (on === edit) return;
      edit = on;
      if (on) teaseClear();
      if (on) {
        if (mode === "overview") {
          currentZoneId = "pen";
          mode = "pen";
          Placement.sync(state, "pen");
          resetVisualsToState();
        }
        editSnapshot = Placement.snapshot(state, currentZoneId);
        selectedId = null;
        if (mode === "pen") resetVisualsToState();
        stopLoop();
      } else {
        selectedId = null;
        editSnapshot = null;
        if (mode === "pen") resetVisualsToState();
        if (mode === "pen") startLoop();
      }
      draw();
    }

    function resetEdit() {
      if (destroyed) return false;
      if (dragging) cancelDrag();
      downInfo = null;
      var restored = false;
      if (editSnapshot) {
        Placement.restore(state, editSnapshot, currentZoneId);
        restored = true;
      }
      Placement.sync(state, currentZoneId);
      selectedId = null;
      if (currentZoneId === "pen") resetVisualsToState();
      persist();
      draw();
      return restored;
    }

    function autoArrange() {
      if (destroyed) return null;
      if (dragging) cancelDrag();
      downInfo = null;
      Placement.autoArrange(state, currentZoneId);
      selectedId = null;
      if (currentZoneId === "pen") resetVisualsToState();
      persist();
      draw();
      return Placement.snapshot(state, currentZoneId);
    }

    function getSnapshot() {
      return Placement.snapshot(state, currentZoneId);
    }

    function getEditSnapshot() {
      if (!editSnapshot) return null;
      return JSON.parse(JSON.stringify(editSnapshot));
    }

    function buildOverviewDebug(OL) {
      var zoneAssets = {};
      var readyCount = 0, failedCount = 0, startedCount = 0;
      OVERVIEW_ZONES.forEach(function (z) {
        var r = getBgRec(z.id);
        var started = !!(r && (r.started || r.src));
        var ready = !!(r && r.ready);
        var failed = !!(r && r.failed);
        if (started) startedCount++;
        if (ready) readyCount++;
        if (failed) failedCount++;
        zoneAssets[z.id] = { started: started, ready: ready, failed: failed, src: !!(r && r.src) };
      });
      return {
        x: OL.x, y: OL.y, w: OL.w, h: OL.h, s: OL.s, cell: OL.cell, cellW: OL.cellW, cellH: OL.cellH,
        safeBottom: OL.safeBottom || 0, gridH: OL.gridH || OL.h,
        meadowReady: !!(overviewMeadow && overviewMeadow.ready),
        meadowFailed: !!(overviewMeadow && overviewMeadow.failed),
        meadowStarted: !!(overviewMeadow && overviewMeadow.started),
        meadowDrawn: !!(lastOverviewMetrics && lastOverviewMetrics.meadowDrawn),
        zoneAssets: zoneAssets,
        zoneAssetsReady: readyCount,
        zoneAssetsFailed: failedCount,
        zoneAssetsStarted: startedCount,
        zoneAssetsTotal: OVERVIEW_ZONES.length,
        cards: lastOverviewMetrics && lastOverviewMetrics.cards ? lastOverviewMetrics.cards.slice() : []
      };
    }

    function getDebugState() {
      var zoneActive = mode !== "overview";
      var zid = zoneActive ? currentZoneId : "pen";
      var insts = Placement.getInstances(state, zid);
      var zoneObj = zoneActive ? zoneDef(currentZoneId) : null;
      var zoneItems = [];
      var badgeInfo = { visible: 0, hidden: 0, total: 0 };
      if (zoneActive && zoneObj) {
        var built = buildZoneItems(zoneObj, insts);
        zoneItems = built.items.map(function (it) {
          return {
            itemId: it.itemId,
            kind: it.kind,
            label: it.label,
            count: it.count,
            x: it.x,
            y: it.y,
            visible: true
          };
        });
        badgeInfo = {
          visible: zoneItems.length,
          hidden: built.hidden,
          total: built.total
        };
      }
      var lv = zoneActive ? computeZoneLevel(currentZoneId) : null;
      var zoneSpriteInfo = { total: 0, visible: 0, hidden: 0, ready: 0, drawn: [] };
      if (zoneActive && zoneObj) {
        var spInfo = collectZoneAnimalSprites(insts);
        zoneSpriteInfo.total = spInfo.total;
        zoneSpriteInfo.visible = spInfo.shown.length;
        zoneSpriteInfo.hidden = spInfo.hidden;
        spInfo.shown.forEach(function (inst) {
          var skey = animalSpriteKeyFor(inst.itemId);
          var srec = skey ? ensureSpriteImage(skey) : null;
          var sready = !!(srec && srec.ready);
          if (sready) zoneSpriteInfo.ready++;
          var sm = lastSpriteMetrics[inst.instanceId] || null;
          zoneSpriteInfo.drawn.push({
            instanceId: inst.instanceId,
            itemId: inst.itemId,
            key: skey,
            src: !!(srec && srec.src),
            ready: sready,
            x: sm ? sm.x : null,
            y: sm ? sm.y : null,
            w: sm ? sm.w : null,
            h: sm ? sm.h : null
          });
        });
      }
      var anchorsList = zoneActive && zoneObj && zoneObj.anchors && zoneObj.anchors.length
        ? zoneObj.anchors
        : map.anchors;
      var OL = overviewLayout();
      var bgRec = zoneActive ? getBgRec(currentZoneId) : null;
      var assetsDebug = {
        background: !!(images["pen/background"] && images["pen/background"].ready),
        romashka: !!(images["pen/romashka"] && images["pen/romashka"].ready),
        ram: !!(images["pen/ram"] && images["pen/ram"].ready),
        goat: !!(images["pen/goat"] && images["pen/goat"].ready),
        feeder: !!(images["pen/feeder"] && images["pen/feeder"].ready),
        drinker: !!(images["pen/drinker"] && images["pen/drinker"].ready),
        zoneBackground: !!(bgRec && bgRec.ready)
      };
      Object.keys(images).forEach(function (k) {
        if (k.indexOf("animal/") === 0) assetsDebug[k] = !!(images[k] && images[k].ready);
      });
      return {
        mode: mode,
        zoneId: zoneActive ? currentZoneId : null,
        zoneName: zoneActive && zoneObj ? zoneObj.name : null,
        zoneLevel: lv,
        levelText: lv ? ("Уровень зоны " + lv.level + " из " + lv.max) : null,
        items: zoneItems,
        badges: badgeInfo,
        zoneSprites: zoneSpriteInfo,
        edit: edit,
        selected: selectedId,
        dragging: dragging ? {
          instanceId: dragging.instanceId,
          previewX: dragging.previewX,
          previewY: dragging.previewY,
          previewSlot: dragging.previewSlot,
          previewOk: dragging.previewOk,
          previewReason: dragging.previewReason
        } : null,
        hint: hint && nowMs() < hint.until ? hint.text : null,
        hasSnapshot: !!editSnapshot,
        drawOrder: lastDrawOrder.slice(),
        size: {
          w: cssW,
          h: cssH,
          dpr: dpr,
          canvasWidth: canvas.width,
          canvasHeight: canvas.height
        },
        viewRect: { x: viewRect.x, y: viewRect.y, w: viewRect.w, h: viewRect.h, s: viewRect.s },
        overview: buildOverviewDebug(OL),
        instances: insts.map(function (it) {
          var v = visuals[it.instanceId];
          return {
            instanceId: it.instanceId,
            itemId: it.itemId,
            kind: it.kind,
            x: it.x,
            y: it.y,
            slotId: it.slotId,
            drawX: v ? v.x : it.x,
            drawY: v ? v.y : it.y
          };
        }),
        anchors: anchorsList.map(function (a) {
          return {
            id: a.id,
            accepts: Array.isArray(a.accepts) ? a.accepts.slice() : [],
            x: a.x,
            y: a.y,
            w: a.w,
            h: a.h,
            occupiedBy: occupiedBy(a.id, zid)
          };
        }),
        assets: assetsDebug
      };
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      stopLoop();
      if (hintTimer != null && typeof clearTimeout === "function") {
        try { clearTimeout(hintTimer); } catch (err) {}
      }
      hintTimer = null;
      try {
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointermove", onPointerMove);
        canvas.removeEventListener("pointerup", onPointerUp);
        canvas.removeEventListener("pointercancel", onPointerCancel);
      } catch (err2) {}
      try {
        if (typeof window !== "undefined" && window.removeEventListener) {
          window.removeEventListener("resize", onWindowResize);
        }
      } catch (err3) {}
      try {
        if (typeof document !== "undefined" && document.removeEventListener) {
          document.removeEventListener("visibilitychange", onVisibilityChange);
        }
      } catch (err6) {}
      if (ro) {
        try { ro.disconnect(); } catch (err4) {}
        ro = null;
      }
      try {
        if (canvas.style && canvas.style.touchAction != null) canvas.style.touchAction = "";
      } catch (err5) {}
      dragging = null;
      downInfo = null;
      visuals = {};
      teaseClear();
    }

    // M11-C В9: попадание по животному в текущей зоне (px, py — css-пиксели canvas)
    function animalHitAt(px, py) {
      var zid = teaseZoneId();
      if (!zid) return null;
      var insts = Placement.getInstances(state, zid);
      var best = null, bestD = Infinity;
      insts.forEach(function (inst) {
        if (inst.kind !== "animal") return;
        var v = ensureVisual(inst);
        var mt = zid === "pen" ? spriteMetrics(inst, v) : zoneAnimalMetrics(inst, v);
        if (!mt) return;
        var cx = mt.gp.x, cy = mt.gp.y - mt.h * 0.28;
        var rx = Math.max(10, mt.w * 0.34), ry = Math.max(10, mt.h * 0.4);
        var ndx = (px - cx) / rx, ndy = (py - cy) / ry;
        if (ndx * ndx + ndy * ndy <= 1) {
          var d = (px - cx) * (px - cx) + (py - cy) * (py - cy);
          if (d < bestD) { bestD = d; best = inst; }
        }
      });
      return best ? { instanceId: best.instanceId, itemId: best.itemId } : null;
    }

    var api = {
      enterZone: enterZone,
      enterPen: enterPen,
      exitToOverview: exitToOverview,
      exitPen: exitPen,
      setEdit: setEdit,
      select: select,
      getSnapshot: getSnapshot,
      getEditSnapshot: getEditSnapshot,
      resetEdit: resetEdit,
      autoArrange: autoArrange,
      moveSelectedTo: moveSelectedTo,
      placeSelectedAt: moveSelectedTo,
      resize: resize,
      draw: draw,
      destroy: destroy,
      getDebugState: getDebugState,
      // M11-C В9: кормление-«дразнилка»
      placeTeaseFood: teasePlace,
      getTeaseState: teaseState,
      stepTease: function (dt) {
        updateTeaseSim(isNum(dt) && dt > 0 ? Math.min(dt, 0.5) : 0.1);
        draw();
        return teaseState();
      },
      finishTease: function () {
        teaseFinishAll();
        draw();
        return teaseState();
      },
      clearTease: function () {
        teaseClear();
        draw();
      },
      animalHitAt: animalHitAt,
      // M11-C В6.1: отрисованные в зоне спрайты покупок (для тестов)
      getZonePropDebug: function () {
        var rects = [];
        Object.keys(lastSpriteMetrics).forEach(function (k) {
          if (k.indexOf("prop:") !== 0) return;
          var m = lastSpriteMetrics[k];
          rects.push({ key: m.spriteKey, instanceId: m.instanceId, x: m.x, y: m.y, w: m.w, h: m.h });
        });
        return { drawn: zonePropDrawn, rects: rects, order: lastDrawOrder.slice() };
      },
      screenToMap: function (px, py) {
        var m = pxToMap(px, py);
        return { x: m.x, y: m.y };
      }
    };

    // ---------- инициализация ----------

    loadImages();
    ensureOverviewAssets();
    try {
      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove);
      canvas.addEventListener("pointerup", onPointerUp);
      canvas.addEventListener("pointercancel", onPointerCancel);
    } catch (err) {}
    if (typeof window !== "undefined" && window.addEventListener) {
      window.addEventListener("resize", onWindowResize);
    }
    try {
      if (typeof document !== "undefined" && document.addEventListener) {
        document.addEventListener("visibilitychange", onVisibilityChange);
      }
    } catch (errVis) {}
    if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
      try {
        ro = new ResizeObserver(function () {
          if (destroyed) return;
          onWindowResize();
        });
        ro.observe(canvas.parentElement);
      } catch (err) {
        ro = null;
      }
    }
    resize();
    draw();

    return api;
  }

  F.Farm.createView = createView;
})(window.Ferma = window.Ferma || {});
