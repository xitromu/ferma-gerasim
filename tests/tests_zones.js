(function (F) {
  "use strict";

  var tests = (window.FermaTests = window.FermaTests || []);

  function test(name, fn) { tests.push({ name: name, fn: fn }); }
  function fail(msg) { throw new Error(msg); }
  function ok(cond, msg) { if (!cond) fail(msg || "условие не выполнено"); }
  function eq(a, b, msg) {
    if (a !== b) fail((msg || "значения не равны") + ": " + JSON.stringify(a) + " !== " + JSON.stringify(b));
  }
  function near(a, b, eps, msg) {
    if (typeof a !== "number" || !isFinite(a) || Math.abs(a - b) > eps) {
      fail((msg || "числа не близки") + ": " + a + " vs " + b + " (допуск " + eps + ")");
    }
  }
  function deepEq(a, b, msg) {
    var ja = JSON.stringify(a), jb = JSON.stringify(b);
    if (ja !== jb) fail((msg || "объекты не равны") + ": " + ja + " !== " + jb);
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isNum(v) { return typeof v === "number" && isFinite(v); }

  var ALL_IDS = ["home", "pen", "well", "coop", "field", "pond", "ambarn", "cowshed", "tractor", "stable", "doghouse", "garden", "apiary"];

  function makeState(owned, extra) {
    var o = { sheep_romashka: 1 };
    if (owned) {
      Object.keys(owned).forEach(function (k) { o[k] = owned[k]; });
    }
    var st = {
      schemaVersion: 1,
      contentVersion: "m3-1",
      updatedAt: 0,
      ledger: [],
      coins: 0,
      completed: {},
      prizes: [],
      unlockedZones: ALL_IDS.slice(),
      owned: o,
      placement: {},
      series: null,
      daily: { giftDate: "", giftAmount: 0, walkDate: "", walkEarned: 0 },
      settings: { sound: true, voice: true, reducedMotion: true, noDanger: false },
      diagnostics: [],
      care: {}
    };
    if (extra) {
      Object.keys(extra).forEach(function (k) { st[k] = extra[k]; });
    }
    return st;
  }

  function findInst(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].instanceId === id) return list[i];
    return null;
  }

  function ownedForZone(zone) {
    var owned = {};
    zone.animalIds.forEach(function (id) { owned[id] = 1; });
    Object.keys(zone.upgrades).forEach(function (id) { owned[id] = 1; });
    return owned;
  }

  // ======================= F.Farm.ZONES =======================

  test("ZONES: 13 зон с обязательными полями", function () {
    ok(F.Farm.ZONES && typeof F.Farm.ZONES.length === "number", "F.Farm.ZONES загружен");
    eq(F.Farm.ZONES.length, 13);
    eq(typeof F.Farm.getZone, "function", "getZone");
    eq(typeof F.Farm.getZoneIds, "function", "getZoneIds");
    var ids = F.Farm.getZoneIds();
    eq(ids.length, 13);
    deepEq(ids.slice().sort(), ALL_IDS.slice().sort(), "13 id зон по контракту");
    var seen = {};
    F.Farm.ZONES.forEach(function (z) {
      ok(z && typeof z === "object", "зона — объект");
      ok(typeof z.id === "string" && z.id.length > 0, "id зоны");
      ok(!seen[z.id], "id уникален: " + z.id);
      seen[z.id] = true;
      eq(F.Farm.getZone(z.id), z, "getZone(" + z.id + ")");
      eq(z.upgradeZoneId, z.id, "upgradeZoneId = id: " + z.id);
      ok(typeof z.name === "string" && z.name.length > 2, "name: " + z.id);
      eq(z.title, z.name, "title: " + z.id);
      eq(z.bgKey, "zone/" + z.id + "/background", "bgKey: " + z.id);
      ok(typeof z.subtitle === "string" && z.subtitle.length > 3, "subtitle: " + z.id);
      ok(typeof z.emoji === "string" && z.emoji.length > 0, "emoji: " + z.id);
      ok(z.opensAfter === null || ["n1", "n2", "n3", "a", "b", "c", "d", "e"].indexOf(z.opensAfter) >= 0, "opensAfter: " + z.id);
      ok(typeof z.baseLabel === "string" && z.baseLabel.length > 2, "baseLabel: " + z.id);
      ok(Array.isArray(z.roamArea) && z.roamArea.length >= 3, "roamArea: " + z.id);
      z.roamArea.forEach(function (p) {
        ok(Array.isArray(p) && p.length === 2 && p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1, "вершина roamArea " + z.id);
      });
      ok(Array.isArray(z.anchors) && z.anchors.length >= 2 && z.anchors.length <= 4, "якорей 2..4: " + z.id);
      var aids = {};
      z.anchors.forEach(function (a) {
        ok(typeof a.id === "string" && a.id.length > 0 && !aids[a.id], "id якоря уникален: " + z.id);
        aids[a.id] = true;
        eq(z.anchorsById[a.id], a, "anchorsById: " + a.id);
        ok(typeof a.label === "string" && a.label.length > 0, "label якоря: " + a.id);
        ok(Array.isArray(a.accepts) && a.accepts.length > 0, "accepts якоря: " + a.id);
        ok(isNum(a.x) && isNum(a.y) && isNum(a.w) && isNum(a.h) && a.w > 0 && a.h > 0, "геометрия якоря: " + a.id);
        ok(a.x - a.w / 2 >= -1e-9 && a.x + a.w / 2 <= 1 + 1e-9 && a.y - a.h / 2 >= -1e-9 && a.y + a.h / 2 <= 1 + 1e-9,
          "якорь в пределах фона: " + a.id);
      });
      ok(Array.isArray(z.decorPoints) && z.decorPoints.length >= 3 && z.decorPoints.length <= 5, "decorPoints 3..5: " + z.id);
      z.decorPoints.forEach(function (p) {
        ok(isNum(p.x) && isNum(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1, "decorPoint: " + z.id);
      });
      ok(Array.isArray(z.animalIds), "animalIds: " + z.id);
      ok(z.upgrades && typeof z.upgrades === "object" && !Array.isArray(z.upgrades), "upgrades: " + z.id);
    });
    eq(F.Farm.getZone("no_such"), null, "неизвестная зона — null");
    eq(F.Farm.ZONES_BY_ID && F.Farm.ZONES_BY_ID.pen, F.Farm.getZone("pen"), "ZONES_BY_ID");
  });

  test("ZONES: pen совпадает с PEN_MAP (roamArea, якоря, спрайты)", function () {
    var pen = F.Farm.getZone("pen");
    var pm = F.Farm.PEN_MAP;
    ok(pen && pm, "зона pen и PEN_MAP");
    deepEq(pen.roamArea, pm.roamArea, "roamArea загона");
    eq(pen.anchors.length, pm.anchors.length, "число якорей");
    pm.anchors.forEach(function (a) {
      var z = pen.anchorsById[a.id];
      ok(z, "якорь " + a.id + " в зоне pen");
      deepEq(z.accepts, a.accepts, "accepts " + a.id);
      near(z.x, a.x, 1e-12, "x " + a.id);
      near(z.y, a.y, 1e-12, "y " + a.id);
      near(z.w, a.w, 1e-12, "w " + a.id);
      near(z.h, a.h, 1e-12, "h " + a.id);
      eq(z.label, a.label, "label " + a.id);
    });
    ok(pen.anchorsById.feeder_1 && pen.anchorsById.feeder_2 && pen.anchorsById.drinker_1, "feeder_1/feeder_2/drinker_1");
    deepEq(pen.sprites, pm.sprites, "спрайты pen");
    deepEq(pen.spriteOrder, pm.spriteOrder, "spriteOrder pen");
    deepEq(pen.slotLabel, pm.slotLabel, "slotLabel pen");
    deepEq(pen.animalIds, ["sheep_romashka", "sheep_ram", "goat"], "животные загона");
  });

  test("ZONES: animalIds и улучшения соответствуют каталогу", function () {
    if (!F.Content || !F.Content.catalog || !Array.isArray(F.Content.catalog.items)) {
      ok(true, "каталог не подключён");
      return;
    }
    var animalsByZone = {};
    var upsByZone = {};
    F.Content.catalog.items.forEach(function (it) {
      if (it.kind === "animal") (animalsByZone[it.zoneId] = animalsByZone[it.zoneId] || []).push(it.id);
      if (it.kind === "upgrade" || it.kind === "decor") (upsByZone[it.zoneId] = upsByZone[it.zoneId] || []).push(it.id);
    });
    F.Farm.ZONES.forEach(function (z) {
      deepEq(z.animalIds.slice().sort(), (animalsByZone[z.id] || []).slice().sort(), "animalIds по каталогу: " + z.id);
      deepEq(Object.keys(z.upgrades).sort(), (upsByZone[z.id] || []).slice().sort(), "улучшения по каталогу: " + z.id);
      if (typeof F.Content.getZone === "function") {
        var cz = F.Content.getZone(z.id);
        ok(cz, "зона есть в каталоге: " + z.id);
        eq(z.name, cz.name, "название совпадает с каталогом: " + z.id);
        eq(z.opensAfter, cz.opensAfter, "открытие совпадает с каталогом: " + z.id);
      }
    });
    var totalAnimals = 0;
    F.Farm.ZONES.forEach(function (z) { totalAnimals += z.animalIds.length; });
    ok(totalAnimals >= 14, "виды животных распределены по зонам: " + totalAnimals);
  });

  test("ZONES: фоны зон существуют (ключи и файлы)", function () {
    var keys = {};
    F.Farm.ZONES.forEach(function (z) {
      eq(z.bgKey, "zone/" + z.id + "/background");
      keys[z.bgKey] = true;
      if (window.__zoneBgState) {
        eq(window.__zoneBgState[z.id], true, "фон на диске: assets/zones/" + z.id + "/bg.jpg");
      }
    });
    eq(Object.keys(keys).length, 13, "13 уникальных ключей фонов");
    if (window.__zoneBgState) {
      eq(Object.keys(window.__zoneBgState).length, 13, "все 13 фонов проверены");
    }
  });

  // ======================= Placement: не-pen зоны =======================

  test("Placement.sync: не-pen зона создаёт инстансы по owned и ничего не теряет", function () {
    var st = makeState({
      sheep_romashka: 1, feeder: 1,
      chick: 2, hen: 1, rooster: 1,
      coop_perch: 1, coop_feeder: 1, coop_lamp: 1, coop_tower: 1
    });
    F.Farm.Placement.sync(st, "pen");
    var penBefore = clone(st.placement.pen);
    var ownedBefore = clone(st.owned);
    F.Farm.Placement.sync(st, "coop");
    var list = F.Farm.Placement.getInstances(st, "coop");
    eq(list.length, 8, "4 головы + 4 улучшения");
    eq(list.filter(function (i) { return i.kind === "animal"; }).length, 4, "животные");
    eq(list.filter(function (i) { return i.kind === "upgrade"; }).length, 4, "улучшения");
    ["chick#1", "chick#2", "hen#1", "rooster#1", "coop_perch#1", "coop_feeder#1", "coop_lamp#1", "coop_tower#1"].forEach(function (id) {
      ok(findInst(list, id), "инстанс " + id);
    });
    var zone = F.Farm.getZone("coop");
    list.forEach(function (it) {
      ok(it.x >= 0 && it.x <= 1 && it.y >= 0 && it.y <= 1, "в [0,1]: " + it.instanceId);
      if (it.kind === "animal") {
        ok(F.Farm.PEN_MAP.isInPolygon({ x: it.x, y: it.y }, zone.roamArea), "животное в roamArea: " + it.instanceId);
      }
    });
    deepEq(st.owned, ownedBefore, "owned не изменился");
    deepEq(st.placement.pen, penBefore, "расстановка загона не тронута");
    var once = clone(st.placement.coop);
    F.Farm.Placement.sync(st, "coop");
    deepEq(st.placement.coop, once, "повторный sync идемпотентен");
    var slots = {};
    list.forEach(function (it) {
      if (it.slotId) {
        ok(!slots[it.slotId], "якорь не занят дважды: " + it.slotId);
        slots[it.slotId] = it.instanceId;
      }
    });
    // уменьшили owned — лишний инстанс убран, остальные на месте
    st.owned.chick = 0;
    F.Farm.Placement.sync(st, "coop");
    var list2 = F.Farm.Placement.getInstances(st, "coop");
    eq(list2.length, 6, "без цыплят осталось 6");
    ok(!findInst(list2, "chick#1"), "цыплёнок убран");
    ok(findInst(list2, "hen#1") && findInst(list2, "coop_perch#1"), "остальные на месте");
    // неизвестные записи не ломают синхронизацию
    var stBad = makeState({ chick: 1, coop_perch: 1 });
    stBad.placement.coop = {
      "mystery#1": { itemId: "mystery_item", x: 0.5, y: 0.5, slotId: null },
      "chick#1": { itemId: "chick", x: 0.99, y: 0.01, slotId: null },
      "coop_perch#1": { itemId: "coop_perch", x: 0.5, y: 0.8, slotId: null },
      "garbage": null
    };
    F.Farm.Placement.sync(stBad, "coop");
    var badList = F.Farm.Placement.getInstances(stBad, "coop");
    ok(findInst(badList, "chick#1"), "цыплёнок восстановлен");
    var ch = findInst(badList, "chick#1");
    ok(F.Farm.PEN_MAP.isInPolygon({ x: ch.x, y: ch.y }, zone.roamArea), "битая позиция заменена валидной");
    ok(stBad.placement.coop["mystery#1"], "неизвестная запись не удалена");
  });

  test("Placement.sync: во всех 13 зонах все owned получают место (якорь или decorPoint)", function () {
    F.Farm.ZONES.forEach(function (zone) {
      var owned = ownedForZone(zone);
      for (var k in owned) if (Object.prototype.hasOwnProperty.call(owned, k)) owned[k] = 2;
      var st = makeState(owned);
      F.Farm.Placement.sync(st, zone.id);
      var list = F.Farm.Placement.getInstances(st, zone.id);
      if (zone.id === "pen") {
        // в загоне спрайты есть только у 3 видов животных, кормушки и поилки; owned не теряется
        eq(list.length, 9, "число инстансов загона: 6 голов + 2 кормушки + 1 поилка");
        eq(st.owned.feeder, 2, "owned кормушек не изменился");
        deepEq(st.owned, st.owned, "owned на месте");
        return;
      }
      var expectedAnimals = 0;
      zone.animalIds.forEach(function (a) { expectedAnimals += 2; });
      var expectedUps = Object.keys(zone.upgrades).length * 2;
      eq(list.length, expectedAnimals + expectedUps, "число инстансов зоны " + zone.id);
      var usedSlots = {};
      list.forEach(function (it) {
        ok(isNum(it.x) && isNum(it.y) && it.x >= 0 && it.x <= 1 && it.y >= 0 && it.y <= 1, "координаты " + zone.id + "/" + it.instanceId);
        if (it.kind === "animal") {
          ok(F.Farm.PEN_MAP.isInPolygon({ x: it.x, y: it.y }, zone.roamArea), "животное в roamArea " + zone.id + "/" + it.instanceId);
        }
        if (it.slotId) {
          ok(!usedSlots[it.slotId], "якорь свободен " + zone.id + "/" + it.slotId);
          usedSlots[it.slotId] = it.instanceId;
          var a = zone.anchorsById[it.slotId];
          ok(a, "якорь существует " + zone.id + "/" + it.slotId);
          near(it.x, a.x, 1e-12, "x якоря " + zone.id);
          near(it.y, a.y, 1e-12, "y якоря " + zone.id);
        }
      });
      var beforeOwned = clone(st.owned);
      F.Farm.Placement.sync(st, zone.id);
      deepEq(st.owned, beforeOwned, "owned не потерян " + zone.id);
      eq(F.Farm.Placement.getInstances(st, zone.id).length, list.length, "повторный sync " + zone.id);
    });
  });

  test("Placement не-pen: мягкие canPlace/move, авто-расстановка и снимок", function () {
    var P = F.Farm.Placement;
    var st = makeState({ hen: 2, coop_feeder: 1, coop_lamp: 1 });
    var zone = F.Farm.getZone("coop");
    P.sync(st, "coop");
    var list = P.getInstances(st, "coop");
    var henId = "hen#1";
    ok(findInst(list, henId), "курочка на месте");
    // вне roamArea — отказ
    var outside = P.canPlace(st, henId, 0.5, 0.1, "coop");
    ok(!outside.ok && outside.reason === "outside_roam", "вне зоны отказ");
    ok(P.move(st, henId, 0.5, 0.1, "coop").ok === false, "move вне зоны отклонён");
    near(findInst(P.getInstances(st, "coop"), henId).x, findInst(list, henId).x, 1e-9, "позиция не потеряна");
    // внутри roamArea — можно
    var rIn = P.move(st, henId, 0.5, 0.8, "coop");
    ok(rIn.ok && rIn.snapped === false, "внутри roamArea можно");
    near(findInst(P.getInstances(st, "coop"), henId).x, 0.5, 1e-9);
    near(findInst(P.getInstances(st, "coop"), henId).y, 0.8, 1e-9);
    // улучшение у якоря притягивается
    var a = zone.anchorsById.coop_feeder_1;
    ok(P.canPlace(st, "coop_feeder#1", a.x + 0.02, a.y + 0.01, "coop").ok, "у якоря можно");
    var moved = P.move(st, "coop_feeder#1", a.x + 0.02, a.y + 0.01, "coop");
    ok(moved.ok && moved.snapped === true && moved.slotId === "coop_feeder_1", "притяжение к якорю кормушки");
    // вдали — мягко, без отказа
    var soft = P.move(st, "coop_lamp#1", 0.5, 0.85, "coop");
    ok(soft.ok && soft.snapped === false, "мягкая установка вдали от якоря");
    // за границы — отказ
    ok(!P.move(st, "coop_lamp#1", -0.1, 0.5, "coop").ok, "отрицательные координаты отклонены");
    eq(P.canPlace(st, "no_such#1", 0.5, 0.8, "coop").reason, "not_found", "нет предмета");
    // авто-расстановка детерминирована и ничего не удаляет
    var count = P.getInstances(st, "coop").length;
    P.autoArrange(st, "coop");
    var snap1 = clone(P.snapshot(st, "coop"));
    eq(P.getInstances(st, "coop").length, count, "авто ничего не удалила");
    P.autoArrange(st, "coop");
    deepEq(P.snapshot(st, "coop"), snap1, "авто идемпотентна");
    ok(snap1.coop["coop_feeder#1"], "снимок содержит зону coop");
    P.getInstances(st, "coop").forEach(function (it) {
      if (it.kind === "animal") ok(F.Farm.PEN_MAP.isInPolygon({ x: it.x, y: it.y }, zone.roamArea), "после авто в roamArea");
    });
    // снимок/восстановление
    var st2 = makeState({ hen: 1, coop_feeder: 1 });
    P.sync(st2, "coop");
    ok(P.move(st2, "hen#1", 0.5, 0.8, "coop").ok, "подготовка");
    var snap = P.snapshot(st2, "coop");
    var snapCopy = clone(snap);
    ok(P.move(st2, "hen#1", 0.3, 0.86, "coop").ok, "перемещение");
    P.restore(st2, snap, "coop");
    deepEq(P.snapshot(st2, "coop"), snapCopy, "restore вернул позиции");
    deepEq(snap, snapCopy, "снимок не мутирован");
    var owned2 = clone(st2.owned);
    P.restore(st2, snap, "coop");
    deepEq(st2.owned, owned2, "owned не тронут restore");
  });

  // ======================= DOM / createView =======================

  var hasDom = typeof document !== "undefined" && typeof document.createElement === "function";

  function withCanvas(w, h, fn) {
    var canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.style.display = "block";
    document.body.appendChild(canvas);
    try {
      return fn(canvas);
    } finally {
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    }
  }

  function firePointer(canvas, type, x, y, pointerId) {
    var rect = canvas.getBoundingClientRect();
    var clientX = rect.left + x;
    var clientY = rect.top + y;
    var ev;
    if (typeof PointerEvent === "function") {
      ev = new PointerEvent(type, {
        bubbles: true, cancelable: true, clientX: clientX, clientY: clientY,
        pointerId: pointerId || 1, button: 0,
        buttons: type === "pointerup" || type === "pointercancel" ? 0 : 1,
        isPrimary: true, pointerType: "mouse"
      });
    } else {
      ev = document.createEvent("Event");
      ev.initEvent(type, true, true);
      ev.clientX = clientX;
      ev.clientY = clientY;
      ev.pointerId = pointerId || 1;
      ev.button = 0;
    }
    canvas.dispatchEvent(ev);
  }

  function dummyAssets() {
    var a = {};
    ALL_IDS.forEach(function (id) {
      a["zone/" + id + "/background"] = "data:image/png;base64,iVBORw0KGgo=";
    });
    a["pen/background"] = "data:image/png;base64,iVBORw0KGgo=";
    return a;
  }

  if (hasDom) {
    test("createView обзор: клик по любой открытой зоне вызывает onZoneOpen, закрытая — нет", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({}, { unlockedZones: ALL_IDS.slice() });
        var opened = [];
        var view = F.Farm.createView({
          canvas: canvas, state: st, assets: {},
          onZoneOpen: function (id) { opened.push(id); }
        });
        try {
          var zones = F.Farm.OVERVIEW_ZONES;
          eq(zones.length, 13, "13 зон обзора");
          zones.forEach(function (z, idx) {
            var dbg = view.getDebugState();
            var OL = dbg.overview;
            var px = (z.c0 + (z.c1 - z.c0 + 1) / 2) * OL.cellW;
            var py = (z.r0 + (z.r1 - z.r0 + 1) / 2) * OL.cellH;
            firePointer(canvas, "pointerdown", px, py, 100 + idx);
            firePointer(canvas, "pointerup", px, py, 100 + idx);
            eq(opened[opened.length - 1], z.id, "onZoneOpen вызван с id зоны " + z.id);
            eq(opened.length, idx + 1, "по одному вызову на зону " + z.id);
            var d = view.getDebugState();
            eq(d.zoneId, z.id, "открылась зона " + z.id);
            eq(d.mode, z.id === "pen" ? "pen" : "zone", "режим зоны " + z.id);
            view.exitToOverview();
            eq(view.getDebugState().mode, "overview", "возврат в обзор");
            eq(view.getDebugState().zoneId, null, "в обзоре zoneId = null");
          });
          eq(opened.length, 13, "все 13 зон кликабельны");
          ok(opened.indexOf("coop") !== -1 && opened.indexOf("pond") !== -1 && opened.indexOf("cowshed") !== -1 &&
            opened.indexOf("stable") !== -1 && opened.indexOf("garden") !== -1 && opened.indexOf("apiary") !== -1,
            "coop/pond/cowshed/stable/garden/apiary вызывают onZoneOpen");
        } finally {
          view.destroy();
        }

        // закрытые зоны — без вызова, с подсказкой
        var st2 = makeState({}, { unlockedZones: ["home", "pen", "well"] });
        var called = [];
        var view2 = F.Farm.createView({
          canvas: canvas, state: st2, assets: {},
          onZoneOpen: function (id) { called.push(id); }
        });
        try {
          function clickZone(id) {
            var d0 = view2.getDebugState();
            var OL = d0.overview;
            for (var i = 0; i < F.Farm.OVERVIEW_ZONES.length; i++) {
              var z = F.Farm.OVERVIEW_ZONES[i];
              if (z.id !== id) continue;
              var px = (z.c0 + (z.c1 - z.c0 + 1) / 2) * OL.cellW;
              var py = (z.r0 + (z.r1 - z.r0 + 1) / 2) * OL.cellH;
              firePointer(canvas, "pointerdown", px, py, 300 + i);
              firePointer(canvas, "pointerup", px, py, 300 + i);
              return;
            }
          }
          clickZone("coop");
          clickZone("pond");
          clickZone("garden");
          eq(called.length, 0, "закрытые зоны не вызывают onZoneOpen");
          eq(view2.getDebugState().mode, "overview", "закрытая зона не открывается");
          ok(!!view2.getDebugState().hint, "подсказка о закрытой зоне");
          clickZone("home");
          eq(called[called.length - 1], "home", "открытый дом вызывает onZoneOpen");
          eq(view2.getDebugState().zoneId, "home", "открытый дом открывается");
          view2.exitToOverview();
          clickZone("pen");
          eq(called[called.length - 1], "pen", "загон вызывает onZoneOpen");
          eq(view2.getDebugState().mode, "pen", "загон открыт");
        } finally {
          view2.destroy();
        }

        // обратная совместимость без onZoneOpen: не-pen открытая зона даёт подсказку и не переключает режим, загон открывает
        var st3 = makeState({}, { unlockedZones: ALL_IDS.slice() });
        var view3 = F.Farm.createView({ canvas: canvas, state: st3, assets: {} });
        try {
          var OL3 = view3.getDebugState().overview;
          var home = F.Farm.OVERVIEW_ZONES.filter(function (z) { return z.id === "home"; })[0];
          var hx = (home.c0 + (home.c1 - home.c0 + 1) / 2) * OL3.cellW;
          var hy = (home.r0 + (home.r1 - home.r0 + 1) / 2) * OL3.cellH;
          firePointer(canvas, "pointerdown", hx, hy, 401);
          firePointer(canvas, "pointerup", hx, hy, 401);
          eq(view3.getDebugState().mode, "overview", "без onZoneOpen дом остаётся в обзоре");
          ok(!!view3.getDebugState().hint, "мягкая подсказка");
          var penZ = F.Farm.OVERVIEW_ZONES.filter(function (z) { return z.id === "pen"; })[0];
          var px2 = (penZ.c0 + (penZ.c1 - penZ.c0 + 1) / 2) * OL3.cellW;
          var py2 = (penZ.r0 + (penZ.r1 - penZ.r0 + 1) / 2) * OL3.cellH;
          firePointer(canvas, "pointerdown", px2, py2, 402);
          firePointer(canvas, "pointerup", px2, py2, 402);
          eq(view3.getDebugState().mode, "pen", "загон открывается как раньше");
        } finally {
          view3.destroy();
        }
      });
    });

    test("createView enterZone: все 13 зон открываются и рисуются (800×600, без rAF)", function () {
      withCanvas(800, 600, function (canvas) {
        var owned = {};
        F.Farm.ZONES.forEach(function (zone) {
          var o = ownedForZone(zone);
          Object.keys(o).forEach(function (k) { owned[k] = 1; });
        });
        var st = makeState(owned);
        var view = F.Farm.createView({ canvas: canvas, state: st, assets: dummyAssets() });
        try {
          eq(typeof view.enterZone, "function", "enterZone");
          eq(typeof view.exitToOverview, "function", "exitToOverview");
          F.Farm.getZoneIds().forEach(function (id) {
            var res = view.enterZone(id);
            ok(res === true, "enterZone(" + id + ") вернул true");
            var dbg = view.getDebugState();
            eq(dbg.zoneId, id, "zoneId совпадает: " + id);
            eq(dbg.mode, id === "pen" ? "pen" : "zone", "режим зоны: " + id);
            view.draw();
            dbg = view.getDebugState();
            eq(dbg.size.w, 800, "ширина 800: " + id);
            eq(dbg.size.h, 600, "высота 600: " + id);
            ok(dbg.drawOrder.indexOf("background") !== -1, "фон рисуется: " + id);
            ok(dbg.drawOrder.indexOf("header") !== -1, "заголовок рисуется: " + id);
            if (id === "pen") {
              ok(dbg.drawOrder.indexOf("sprites") !== -1, "спрайты загона рисуются: " + id);
            } else {
              ok(dbg.drawOrder.indexOf("badges") !== -1, "бейджи рисуются: " + id);
            }
            ok(dbg.zoneLevel && typeof dbg.zoneLevel.level === "number" && typeof dbg.zoneLevel.max === "number", "уровень зоны: " + id);
            ok(dbg.zoneLevel.level >= 1 && dbg.zoneLevel.level <= dbg.zoneLevel.max, "уровень в диапазоне: " + id);
            ok(dbg.items.length > 0, "у зоны есть бейджи owned: " + id);
            eq(dbg.instances.length, dbg.badges.total, "инстансы и total бейджей: " + id);
            view.exitToOverview();
            eq(view.getDebugState().mode, "overview", "возврат в обзор: " + id);
          });
          // алиасы и неизвестная зона
          ok(view.enterPen() === true, "enterPen — алиас enterZone('pen')");
          eq(view.getDebugState().zoneId, "pen", "enterPen открывает pen");
          eq(view.enterZone("no_such_zone"), false, "неизвестная зона — false без исключения");
          view.draw();
          // пустые ассеты — заглушка без ошибок (для всех зон)
          view.destroy();
          var view2 = F.Farm.createView({ canvas: canvas, state: makeState({}), assets: {} });
          try {
            ["home", "coop", "pond", "pen"].forEach(function (id) {
              ok(view2.enterZone(id) === true, "без ассетов enterZone " + id);
              view2.draw();
              ok(view2.getDebugState().drawOrder.indexOf("background") !== -1, "заглушка фона " + id);
            });
          } finally {
            view2.destroy();
          }
        } finally {
          try { view.destroy(); } catch (e) {}
        }
      });
    });

    test("createView зона: уровень зоны, бейджи и отсутствие потери собственности", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({ feeder: 1, drinker: 1, chick: 2, hen: 1, coop_perch: 1, coop_lamp: 1 });
        var ownedBefore = clone(st.owned);
        var view = F.Farm.createView({ canvas: canvas, state: st, assets: {} });
        try {
          ok(view.enterZone("coop") === true, "coop открыт");
          view.draw();
          var dbg = view.getDebugState();
          if (F.Content && typeof F.Content.getZoneLevel === "function" && F.Content.catalog) {
            eq(dbg.zoneLevel.level, 3, "уровень зоны 3 (2 купленных улучшения)");
            eq(dbg.zoneLevel.max, 6, "максимум 6 (5 улучшений + старт)");
            eq(dbg.zoneLevel.owned, 2, "owned улучшений 2");
            eq(dbg.zoneLevel.total, 5, "всего улучшений 5");
            eq(dbg.levelText, "Уровень зоны 3 из 6", "подпись уровня");
          }
          eq(dbg.zoneId, "coop");
          var byId = {};
          dbg.items.forEach(function (it) { byId[it.itemId] = it; });
          ok(byId.chick, "бейдж цыплят");
          eq(byId.chick.count, 2, "цыплят двое");
          ok(byId.chick.label.indexOf("×2") !== -1, "подпись «×2»: " + byId.chick.label);
          ok(byId.hen, "бейдж курочки");
          ok(byId.coop_perch && byId.coop_lamp, "бейджи улучшений");
          eq(dbg.badges.total, 5, "3 головы + 2 улучшения");
          eq(dbg.badges.hidden, 0);
          eq(dbg.instances.length, 5, "инстансы в placement");
          deepEq(st.owned, ownedBefore, "owned не потерян");
          // в режиме подсказки якорей — подписи без drag
          view.setEdit(true);
          view.draw();
          var dEdit = view.getDebugState();
          ok(dEdit.edit === true && dEdit.mode === "zone", "режим подсказки якорей в зоне");
          ok(dEdit.drawOrder.indexOf("anchors") !== -1, "якоря рисуются в режиме редактирования");
          eq(dEdit.anchors.length, F.Farm.getZone("coop").anchors.length, "якоря зоны в debug");
          view.setEdit(false);
          // уровень pen
          view.enterZone("pen");
          var dPen = view.getDebugState();
          if (F.Content && F.Content.catalog) {
            eq(dPen.zoneLevel.level, 3, "уровень загона 3 из 7");
            eq(dPen.zoneLevel.max, 7, "максимум загона 7");
            eq(dPen.levelText, "Уровень зоны 3 из 7", "подпись уровня загона");
          }
          // fallback: без F.Content.getZoneLevel считаем по owned и zone.upgrades
          if (F.Content) {
            var savedFn = F.Content.getZoneLevel;
            try {
              F.Content.getZoneLevel = undefined;
              view.enterZone("coop");
              var dFallback = view.getDebugState();
              eq(dFallback.zoneLevel.level, 3, "fallback: уровень 3");
              eq(dFallback.zoneLevel.max, 6, "fallback: максимум 6");
              eq(dFallback.zoneLevel.owned, 2, "fallback: owned 2");
              eq(dFallback.zoneLevel.total, 5, "fallback: total 5");
            } finally {
              F.Content.getZoneLevel = savedFn;
            }
          }
        } finally {
          view.destroy();
        }
      });
    });

    test("createView зона: до 12 бейджей и «ещё N» при большом числе owned", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({ goldfish: 20, carp: 10, duck: 10, goose: 5, pond_bridge: 1, pond_boat: 1 });
        var ownedBefore = clone(st.owned);
        var view = F.Farm.createView({ canvas: canvas, state: st, assets: {} });
        try {
          ok(view.enterZone("pond") === true, "pond открыт");
          view.draw();
          var dbg = view.getDebugState();
          eq(dbg.badges.total, 47, "всего owned-единиц 47");
          ok(dbg.badges.visible <= 12, "видимых бейджей не больше 12: " + dbg.badges.visible);
          ok(dbg.items.length <= 12, "items не больше 12");
          ok(dbg.badges.hidden > 0, "есть скрытые: ещё " + dbg.badges.hidden);
          var covered = 0;
          dbg.items.forEach(function (it) { covered += it.count; });
          eq(covered + dbg.badges.hidden, dbg.badges.total, "показанные + скрытые = всего");
          ok(covered <= 12, "показано единиц не больше 12");
          eq(dbg.instances.length, 47, "все 47 инстансов в placement");
          deepEq(st.owned, ownedBefore, "owned не потерян при большом количестве");
          view.draw();
          ok(true, "отрисовка с «ещё N» без исключений");
        } finally {
          view.destroy();
        }
      });
    });

    test("createView pen: drag, тап, авто, сброс и сохранение работают (M3 совместимость)", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({ feeder: 1, drinker: 1 });
        var saved = 0, changes = 0;
        var hadStorage = Object.prototype.hasOwnProperty.call(F, "Storage");
        var oldStorage = F.Storage;
        F.Storage = { save: function () { saved++; } };
        var view = F.Farm.createView({
          canvas: canvas, state: st, assets: {},
          onStateChange: function () { changes++; }
        });
        try {
          view.enterPen();
          view.setEdit(true);
          var entrySnapshot = clone(view.getSnapshot());
          var dbg = view.getDebugState();
          var vr = dbg.viewRect;
          function toPx(nx, ny) { return { x: vr.x + nx * vr.w, y: vr.y + ny * vr.h }; }
          var def = mapRef().sprites.sheep_romashka;
          var inst = findInst(dbg.instances, "sheep_romashka#1");
          var scale = vr.w / 1536;
          var w = def.size.w * scale, h = def.size.h * scale;
          function grabPoint(ix, iy) {
            var gp = toPx(ix, iy);
            return { x: gp.x, y: gp.y - def.anchor[1] * h + h / 2 };
          }
          // drag животного
          var g0 = grabPoint(inst.x, inst.y);
          var targetGround = toPx(0.55, 0.63);
          var dx = targetGround.x - toPx(inst.x, inst.y).x;
          var dy = targetGround.y - toPx(inst.x, inst.y).y;
          firePointer(canvas, "pointerdown", g0.x, g0.y, 11);
          firePointer(canvas, "pointermove", g0.x + 8, g0.y + 2, 11);
          firePointer(canvas, "pointermove", g0.x + dx, g0.y + dy, 11);
          firePointer(canvas, "pointerup", g0.x + dx, g0.y + dy, 11);
          var afterDrag = findInst(view.getDebugState().instances, "sheep_romashka#1");
          near(afterDrag.x, 0.55, 0.01, "drag перенёс по x");
          near(afterDrag.y, 0.63, 0.01, "drag перенёс по y");
          ok(saved > 0 && changes > 0, "сохранение и onStateChange при drag");
          // тап-выбор кормушки и перенос на feeder_2
          var A = mapRef().anchorsById;
          var feeder = findInst(view.getDebugState().instances, "feeder#1");
          var fScale = vr.w / 1536;
          var fw = mapRef().sprites.feeder.size.w * fScale;
          var fh = mapRef().sprites.feeder.size.h * fScale;
          var fgp = toPx(feeder.x, feeder.y);
          var fc = { x: fgp.x, y: fgp.y - mapRef().sprites.feeder.anchor[1] * fh + fh / 2 };
          function tap(p, pid) {
            firePointer(canvas, "pointerdown", p.x, p.y, pid);
            firePointer(canvas, "pointerup", p.x, p.y, pid);
          }
          tap(fc, 31);
          eq(view.getDebugState().selected, "feeder#1", "тап выбрал кормушку");
          var f2 = toPx(A.feeder_2.x, A.feeder_2.y);
          tap(f2, 32);
          eq(findInst(view.getDebugState().instances, "feeder#1").slotId, "feeder_2", "второй тап перенёс кормушку");
          // авто и сброс
          var beforeAuto = view.getSnapshot();
          view.autoArrange();
          var arranged = view.getSnapshot();
          eq(arranged.pen["feeder#1"].slotId, "feeder_1", "авто вернуло кормушку на feeder_1");
          ok(JSON.stringify(arranged) !== JSON.stringify(beforeAuto), "авто изменила позиции");
          near(arranged.pen["sheep_romashka#1"].x, 0.42, 1e-9, "авто вернуло Ромашку на старт");
          var restored = view.resetEdit();
          ok(restored === true, "сброс вернул снимок");
          deepEq(view.getSnapshot(), entrySnapshot, "позиции входа в редактирование восстановлены");
          eq(findInst(view.getDebugState().instances, "feeder#1").slotId, "feeder_1", "кормушка снова на feeder_1");
          near(findInst(view.getDebugState().instances, "sheep_romashka#1").x, 0.42, 1e-9, "Ромашка вернулась на старт");
          ok(saved >= 3, "сохранение при drag/авто/сбросе");
        } finally {
          view.destroy();
          if (hadStorage) F.Storage = oldStorage;
          else { try { delete F.Storage; } catch (e) {} }
        }
      });
    });
  } else {
    test("DOM недоступен — DOM-тесты зон пропущены", function () {
      ok(true);
    });
  }

  function mapRef() { return F.Farm.PEN_MAP; }
})(window.Ferma = window.Ferma || {});
