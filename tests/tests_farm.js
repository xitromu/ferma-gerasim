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

  function mapRef() { return F.Farm.PEN_MAP; }
  function P() { return F.Farm.Placement; }

  function makeState(owned, extra) {
    var o = { sheep_romashka: 1, feeder: 0, drinker: 0 };
    if (owned) {
      Object.keys(owned).forEach(function (k) { o[k] = owned[k]; });
    }
    var st = {
      schemaVersion: 1,
      contentVersion: "m1-1",
      updatedAt: 0,
      ledger: [],
      coins: 0,
      completed: {},
      prizes: [],
      unlockedZones: ["home", "pen", "well"],
      owned: o,
      placement: { pen: {} },
      series: null,
      daily: { giftDate: "", giftAmount: 0, walkDate: "", walkEarned: 0 },
      settings: { sound: true, voice: true, reducedMotion: false, noDanger: false },
      diagnostics: []
    };
    if (extra) {
      Object.keys(extra).forEach(function (k) { st[k] = extra[k]; });
    }
    return st;
  }

  function findInstanceByState(st, id) {
    var list = P().getInstances(st);
    for (var i = 0; i < list.length; i++) if (list[i].instanceId === id) return list[i];
    return null;
  }

  function findDebugInstance(dbg, id) {
    for (var i = 0; i < dbg.instances.length; i++) if (dbg.instances[i].instanceId === id) return dbg.instances[i];
    return null;
  }

  function distPointSeg(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var len2 = dx * dx + dy * dy;
    var t = len2 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    var qx = x1 + t * dx, qy = y1 + t * dy;
    return Math.sqrt((px - qx) * (px - qx) + (py - qy) * (py - qy));
  }

  function minEdgeDist(pt, poly) {
    var best = Infinity;
    var n = poly.length;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var d = distPointSeg(pt.x, pt.y, poly[j][0], poly[j][1], poly[i][0], poly[i][1]);
      if (d < best) best = d;
    }
    return best;
  }

  function pairDist(a, b) {
    var dx = a.x - b.x, dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // ======================= PEN_MAP =======================

  test("PEN_MAP: полигон, якоря и спрайты соответствуют контракту", function () {
    var m = mapRef();
    ok(m && typeof m === "object", "PEN_MAP загружен");
    eq(typeof m.isInPolygon, "function", "isInPolygon — функция");
    ok(Array.isArray(m.roamArea), "roamArea — массив");
    eq(m.roamArea.length, 8, "8 вершин roamArea");
    m.roamArea.forEach(function (p) {
      ok(p.length === 2 && p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1, "вершина в [0,1]");
    });
    deepEq(m.roamArea[0], [0.14, 0.42]);
    deepEq(m.roamArea[7], [0.12, 0.52]);

    eq(m.anchors.length, 3);
    var byId = {};
    m.anchors.forEach(function (a) { byId[a.id] = a; });
    ok(byId.feeder_1 && byId.feeder_2 && byId.drinker_1, "все три якоря есть");
    deepEq(byId.feeder_1.accepts, ["feeder"]);
    deepEq(byId.feeder_2.accepts, ["feeder"]);
    deepEq(byId.drinker_1.accepts, ["drinker"]);
    near(byId.feeder_1.x, (0.215 + 0.371) / 2, 1e-9);
    near(byId.feeder_1.y, (0.314 + 0.383) / 2, 1e-9);
    near(byId.feeder_1.w, 0.371 - 0.215, 1e-9);
    near(byId.feeder_1.h, 0.383 - 0.314, 1e-9);
    near(byId.feeder_2.x, (0.397 + 0.553) / 2, 1e-9);
    near(byId.feeder_2.w, 0.553 - 0.397, 1e-9);
    near(byId.drinker_1.x, (0.706 + 0.895) / 2, 1e-9);
    near(byId.drinker_1.w, 0.895 - 0.706, 1e-9);
    near(byId.drinker_1.y, (0.312 + 0.383) / 2, 1e-9);
    near(byId.drinker_1.h, 0.383 - 0.312, 1e-9);
    m.anchors.forEach(function (a) {
      ok(a.x - a.w / 2 >= 0 && a.x + a.w / 2 <= 1 && a.y - a.h / 2 >= 0 && a.y + a.h / 2 <= 1, "якорь в пределах карты");
    });
    eq(m.slotLabel.feeder_1, "Кормушка 1");
    eq(m.slotLabel.feeder_2, "Кормушка 2");
    eq(m.slotLabel.drinker_1, "Поилка");

    var rom = m.sprites.sheep_romashka;
    eq(rom.id, "sheep_romashka");
    eq(rom.itemId, "sheep_romashka");
    eq(rom.kind, "animal");
    eq(rom.label, "Овечка Ромашка");
    eq(rom.src, "pen/romashka");
    eq(rom.maxPerZone, 12);
    deepEq(rom.anchor, [0.5, 0.92]);
    near(rom.footprint, 0.055, 1e-12);
    near(rom.start.x, 0.42, 1e-12);
    near(rom.start.y, 0.58, 1e-12);

    var f = m.sprites.feeder;
    eq(f.kind, "anchor");
    eq(f.accepts, "feeder");
    eq(f.src, "pen/feeder");
    deepEq(f.anchor, [0.5, 0.8]);
    near(f.footprint.w, 0.14, 1e-12);
    near(f.footprint.h, 0.07, 1e-12);

    var d = m.sprites.drinker;
    eq(d.kind, "anchor");
    eq(d.accepts, "drinker");
    eq(d.src, "pen/drinker");
    deepEq(d.anchor, [0.5, 0.8]);
    near(d.footprint.w, 0.17, 1e-12);
    near(d.footprint.h, 0.07, 1e-12);
  });

  test("PEN_MAP: isInPolygon и старт Ромашки внутри roamArea с запасом", function () {
    var m = mapRef();
    var poly = m.roamArea;
    var start = m.sprites.sheep_romashka.start;
    ok(m.isInPolygon(start, poly), "старт внутри полигона");
    ok(m.isInPolygon({ x: start.x, y: start.y }, poly), "форма {x,y}");
    ok(m.isInPolygon([start.x, start.y], poly), "форма [x,y]");
    ok(m.isInPolygon({ x: 0.4325, y: 0.58 }, poly), "центр внутри");
    ok(!m.isInPolygon({ x: 0.02, y: 0.02 }, poly), "угол снаружи");
    ok(!m.isInPolygon({ x: 0.5, y: 0.2 }, poly), "верх снаружи");
    ok(!m.isInPolygon({ x: 0.5, y: 0.95 }, poly), "низ снаружи");
    ok(!m.isInPolygon({ x: 0.98, y: 0.5 }, poly), "правый край снаружи");
    ok(!m.isInPolygon({ x: -0.1, y: 0.5 }, poly), "отрицательное снаружи");
    ok(!m.isInPolygon({ x: NaN, y: 0.5 }, poly), "NaN снаружи");
    ok(m.isInPolygon({ x: (0.14 + 0.55) / 2, y: (0.42 + 0.40) / 2 }, poly), "граница считается внутри");
    var margin = minEdgeDist(start, poly);
    ok(margin > 0.04, "запас старта до края полигона: " + margin.toFixed(4));
    ok(m.isInPolygon(m.sprites.sheep_romashka.start, poly), "старт валиден");
  });

  // ======================= Placement: sync =======================

  test("Placement.instanceId: формат itemId#N", function () {
    eq(P().instanceId("feeder", 1), "feeder#1");
    eq(P().instanceId("sheep_romashka", 2), "sheep_romashka#2");
    eq(P().instanceId("drinker", 10), "drinker#10");
  });

  test("Placement.sync: Ромашка #1 стоит на старте, остальные по owned", function () {
    var st = makeState();
    P().sync(st);
    var list = P().getInstances(st);
    eq(list.length, 1);
    eq(list[0].instanceId, "sheep_romashka#1");
    eq(list[0].itemId, "sheep_romashka");
    eq(list[0].kind, "animal");
    eq(list[0].slotId, null);
    near(list[0].x, 0.42, 1e-9);
    near(list[0].y, 0.58, 1e-9);

    var st2 = makeState({ feeder: 1, drinker: 1 });
    P().sync(st2);
    var l2 = P().getInstances(st2);
    eq(l2.length, 3);
    var A = mapRef().anchorsById;
    var f1 = findInstanceByState(st2, "feeder#1");
    eq(f1.slotId, "feeder_1");
    near(f1.x, A.feeder_1.x, 1e-12);
    near(f1.y, A.feeder_1.y, 1e-12);
    var d1 = findInstanceByState(st2, "drinker#1");
    eq(d1.slotId, "drinker_1");
    near(d1.x, A.drinker_1.x, 1e-12);

    var st3 = makeState({ feeder: 2 });
    P().sync(st3);
    eq(findInstanceByState(st3, "feeder#1").slotId, "feeder_1");
    eq(findInstanceByState(st3, "feeder#2").slotId, "feeder_2");
  });

  test("Placement.sync: идемпотентен и сохраняет валидные позиции", function () {
    var st = makeState({ feeder: 1 });
    P().sync(st);
    var r = P().move(st, "sheep_romashka#1", 0.5, 0.62);
    ok(r.ok, "перемещение внутри полигона");
    P().sync(st);
    var inst = findInstanceByState(st, "sheep_romashka#1");
    near(inst.x, 0.5, 1e-9);
    near(inst.y, 0.62, 1e-9);
    var once = clone(st.placement.pen);
    P().sync(st);
    deepEq(st.placement.pen, once, "повторный sync ничего не меняет");
    eq(P().getInstances(st).length, 2);
  });

  test("Placement.sync: неизвестные и битые записи не ломают загрузку", function () {
    var st = makeState({ feeder: 1 });
    st.placement.pen = {
      "garbage": null,
      "mystery#1": { itemId: "mystery_item", x: 0.5, y: 0.5, slotId: null },
      "feeder#1": { itemId: "feeder", x: "abc", y: null, slotId: "drinker_1" },
      "feeder#9": { itemId: "feeder", x: 0.4, y: 0.35, slotId: "feeder_2" },
      "sheep_romashka#1": { itemId: "sheep_romashka", x: 0.95, y: 0.1, slotId: null },
      "sheep_romashka#7": { itemId: "sheep_romashka", x: 0.42, y: 0.58, slotId: null }
    };
    P().sync(st);
    var list = P().getInstances(st);
    eq(list.length, 2, "только известные предметы");
    var rom = findInstanceByState(st, "sheep_romashka#1");
    ok(rom, "Ромашка #1 на месте");
    ok(mapRef().isInPolygon({ x: rom.x, y: rom.y }, mapRef().roamArea), "битая позиция заменена валидной");
    near(rom.x, 0.42, 1e-9);
    var fd = findInstanceByState(st, "feeder#1");
    ok(fd, "кормушка #1 на месте");
    eq(fd.slotId, "feeder_1", "битый slotId исправлен на свободный совместимый якорь");
    ok(!st.placement.pen["feeder#9"], "лишний инстанс убран");
    ok(!st.placement.pen["sheep_romashka#7"], "лишний инстанс убран");
    list.forEach(function (it) {
      ok(isFinite(it.x) && isFinite(it.y) && it.x >= 0 && it.x <= 1 && it.y >= 0 && it.y <= 1, "координаты валидны");
    });
  });

  test("Placement.sync: owned не теряется, сверх вместимости не ставится", function () {
    var st = makeState({ sheep_romashka: 1, feeder: 3, drinker: 2 });
    P().sync(st);
    var ownedBefore = clone(st.owned);
    var list = P().getInstances(st);
    var feeders = list.filter(function (i) { return i.itemId === "feeder"; });
    var drinkers = list.filter(function (i) { return i.itemId === "drinker"; });
    var sheep = list.filter(function (i) { return i.itemId === "sheep_romashka"; });
    eq(sheep.length, 1);
    eq(feeders.length, 2, "кормушек не больше двух якорей");
    eq(drinkers.length, 1, "поилка одна на один якорь");
    deepEq(st.owned, ownedBefore, "owned не изменён");
    var slots = {};
    list.forEach(function (it) {
      if (it.slotId) {
        ok(!slots[it.slotId], "якорь не занят дважды: " + it.slotId);
        slots[it.slotId] = it.instanceId;
      }
    });
  });

  // ======================= Placement: canPlace / move =======================

  test("Placement.canPlace: животное только внутри roamArea", function () {
    var st = makeState();
    P().sync(st);
    var id = "sheep_romashka#1";
    var r = P().canPlace(st, id, 0.42, 0.58);
    ok(r.ok, "старт валиден");
    eq(r.snapped, false);
    eq(r.slotId, null);
    var bad = [[0.02, 0.02], [0.98, 0.95], [-0.1, 0.5], [0.5, 0.95], [0.5, 0.2], [1.2, 0.5]];
    bad.forEach(function (p) {
      var rr = P().canPlace(st, id, p[0], p[1]);
      ok(!rr.ok, "точка " + p + " должна быть отклонена");
      ok(!!rr.reason, "есть причина отказа");
    });
    eq(P().canPlace(st, id, 0.5, 0.95).reason, "outside_roam");
    eq(P().canPlace(st, "no_such#1", 0.42, 0.58).ok, false);
    eq(P().canPlace(st, "no_such#1", 0.42, 0.58).reason, "not_found");
  });

  test("Placement.canPlace: кормушка встаёт только на feeder_1 или feeder_2", function () {
    var st = makeState({ feeder: 2 });
    P().sync(st);
    var A = mapRef().anchorsById;
    var id = "feeder#2";
    var r = P().canPlace(st, id, A.drinker_1.x, A.drinker_1.y);
    ok(!r.ok, "на поилку кормушка не встаёт");
    eq(r.reason, "too_far");
    ok(!P().canPlace(st, id, 0.45, 0.62).ok, "в центр луга кормушка не встаёт");
    ok(!P().canPlace(st, id, A.feeder_2.x + 0.09, A.feeder_2.y).ok, "дальше радиуса 0.08 — отказ");
    r = P().canPlace(st, id, A.feeder_2.x, A.feeder_2.y);
    ok(r.ok && r.snapped === true && r.slotId === "feeder_2", "свой якорь принимается");
    near(r.x, A.feeder_2.x, 1e-12);
    near(r.y, A.feeder_2.y, 1e-12);
    r = P().canPlace(st, id, A.feeder_2.x + 0.04, A.feeder_2.y + 0.03);
    ok(r.ok && r.slotId === "feeder_2" && r.snapped === true, "в радиусе 0.08 притягивается к якорю");
    near(r.x, A.feeder_2.x, 1e-12);
    near(r.y, A.feeder_2.y, 1e-12);
    ok(!P().canPlace(st, id, A.feeder_1.x, A.feeder_1.y).ok, "занятый feeder_1 не принимается");
    eq(P().canPlace(st, id, A.feeder_1.x, A.feeder_1.y).reason, "anchor_occupied");
  });

  test("Placement.canPlace: поилка встаёт только на drinker_1", function () {
    var st = makeState({ drinker: 1 });
    P().sync(st);
    var A = mapRef().anchorsById;
    var id = "drinker#1";
    ok(!P().canPlace(st, id, A.feeder_1.x, A.feeder_1.y).ok, "на кормушку поилка не встаёт");
    ok(!P().canPlace(st, id, A.feeder_2.x, A.feeder_2.y).ok, "на кормушку 2 поилка не встаёт");
    ok(!P().canPlace(st, id, A.drinker_1.x - 0.09, A.drinker_1.y).ok, "дальше 0.08 — отказ");
    var r = P().canPlace(st, id, A.drinker_1.x, A.drinker_1.y);
    ok(r.ok && r.slotId === "drinker_1" && r.snapped === true, "drinker_1 принимает поилку");
    r = P().canPlace(st, id, A.drinker_1.x + 0.05, A.drinker_1.y - 0.02);
    ok(r.ok && r.slotId === "drinker_1", "рядом с drinker_1 притягивается");
  });

  test("Placement: занятый якорь не принимается, предмет остаётся на месте", function () {
    var st = makeState({ feeder: 2 });
    P().sync(st);
    var A = mapRef().anchorsById;
    var r = P().move(st, "feeder#2", A.feeder_1.x, A.feeder_1.y);
    ok(!r.ok, "занятый якорь отклоняет");
    eq(r.reason, "anchor_occupied");
    var f1 = findInstanceByState(st, "feeder#1");
    var f2 = findInstanceByState(st, "feeder#2");
    eq(f1.slotId, "feeder_1");
    eq(f2.slotId, "feeder_2");
    near(f2.x, A.feeder_2.x, 1e-12);
    var count = P().getInstances(st).length;
    eq(count, 3, "ничего не потерялось");
  });

  test("Placement.move: недопустимый сброс не теряет предмет", function () {
    var st = makeState({ feeder: 1 });
    P().sync(st);
    var r = P().move(st, "sheep_romashka#1", 0.01, 0.01);
    ok(!r.ok, "вне лужка отказ");
    var rom = findInstanceByState(st, "sheep_romashka#1");
    ok(!!rom, "животное на месте");
    near(rom.x, 0.42, 1e-9);
    near(rom.y, 0.58, 1e-9);
    r = P().move(st, "sheep_romashka#1", -0.3, 0.6);
    ok(!r.ok, "отрицательная координата отклоняется");
    near(findInstanceByState(st, "sheep_romashka#1").x, 0.42, 1e-9);
    r = P().move(st, "sheep_romashka#1", 0.55, 0.62);
    ok(r.ok, "валидное перемещение");
    near(findInstanceByState(st, "sheep_romashka#1").x, 0.55, 1e-9);
    near(findInstanceByState(st, "sheep_romashka#1").y, 0.62, 1e-9);
    // кормушка: далеко — отказ, на якорь — ок
    var A = mapRef().anchorsById;
    r = P().move(st, "feeder#1", 0.6, 0.6);
    ok(!r.ok, "кормушка вдали от якорей отклоняется");
    var fd = findInstanceByState(st, "feeder#1");
    ok(!!fd, "кормушка не потерялась");
    eq(fd.slotId, "feeder_1");
    near(fd.x, A.feeder_1.x, 1e-12);
    P().getInstances(st).forEach(function (it) {
      ok(it.x >= 0 && it.y >= 0 && it.x <= 1 && it.y <= 1, "нет отрицательных координат");
    });
  });

  test("Placement.move: предмет притягивается к якорю и фиксирует slotId", function () {
    var st = makeState({ feeder: 1 });
    P().sync(st);
    var A = mapRef().anchorsById;
    var r = P().move(st, "feeder#1", A.feeder_2.x + 0.03, A.feeder_2.y - 0.02);
    ok(r.ok, "притяжение к feeder_2");
    ok(r.snapped === true);
    eq(r.slotId, "feeder_2");
    var fd = findInstanceByState(st, "feeder#1");
    eq(fd.slotId, "feeder_2");
    near(fd.x, A.feeder_2.x, 1e-12);
    near(fd.y, A.feeder_2.y, 1e-12);
    r = P().move(st, "feeder#1", 0.6, 0.6);
    ok(!r.ok, "далёкий сброс отклонён");
    eq(findInstanceByState(st, "feeder#1").slotId, "feeder_2", "slotId сохранился");
  });

  // ======================= Placement: autoArrange / snapshot / separate =======================

  test("Placement.autoArrange: детерминирована, идемпотентна, ничего не удаляет", function () {
    var st1 = makeState({ sheep_romashka: 3, feeder: 2, drinker: 1 });
    P().sync(st1);
    ok(P().move(st1, "sheep_romashka#1", 0.5, 0.55).ok, "подготовительное перемещение");
    ok(P().move(st1, "sheep_romashka#3", 0.3, 0.6).ok, "подготовительное перемещение");
    var countBefore = P().getInstances(st1).length;
    P().autoArrange(st1);
    var snap1 = clone(P().snapshot(st1));
    eq(P().getInstances(st1).length, countBefore, "ничего не удалено");
    eq(countBefore, 6);
    P().autoArrange(st1);
    deepEq(P().snapshot(st1), snap1, "повторная авто-расстановка даёт те же позиции");

    var st2 = makeState({ sheep_romashka: 3, feeder: 2, drinker: 1 });
    P().sync(st2);
    P().autoArrange(st2);
    deepEq(P().snapshot(st2), snap1, "два независимых состояния дают одинаковый результат");

    eq(snap1.pen["feeder#1"].slotId, "feeder_1");
    eq(snap1.pen["feeder#2"].slotId, "feeder_2");
    eq(snap1.pen["drinker#1"].slotId, "drinker_1");
    ["sheep_romashka#1", "sheep_romashka#2", "sheep_romashka#3"].forEach(function (id) {
      var rec = snap1.pen[id];
      ok(rec, "животное " + id + " на месте");
      ok(mapRef().isInPolygon({ x: rec.x, y: rec.y }, mapRef().roamArea), "животное " + id + " внутри лужка");
      ok(rec.x >= 0 && rec.x <= 1 && rec.y >= 0 && rec.y <= 1, "координаты в [0,1]");
    });
  });

  test("Placement.autoArrange: 12 животных без сильных пересечений", function () {
    var st = makeState({ sheep_romashka: 12 });
    P().sync(st);
    eq(P().getInstances(st).length, 12, "все 12 голов в загоне");
    P().autoArrange(st);
    var insts = P().getInstances(st);
    eq(insts.length, 12, "авто-расстановка не теряет животных");
    var poly = mapRef().roamArea;
    insts.forEach(function (it) {
      ok(it.x >= 0 && it.x <= 1 && it.y >= 0 && it.y <= 1, "в [0,1]");
      ok(mapRef().isInPolygon({ x: it.x, y: it.y }, poly), "внутри roamArea: " + it.instanceId);
    });
    var minD = Infinity;
    for (var i = 0; i < insts.length; i++) {
      for (var j = i + 1; j < insts.length; j++) {
        var d = pairDist(insts[i], insts[j]);
        if (d < minD) minD = d;
      }
    }
    ok(minD >= 0.105, "минимальная дистанция между животными: " + minD.toFixed(4));
    var again1 = clone(P().snapshot(st));
    P().autoArrange(st);
    deepEq(P().snapshot(st), again1, "идемпотентна на 12 животных");
  });

  test("Placement.snapshot/restore: только позиции, owned не меняется", function () {
    var st = makeState({ sheep_romashka: 2, feeder: 1 });
    P().sync(st);
    ok(P().move(st, "sheep_romashka#2", 0.55, 0.62).ok, "подготовка");
    var ownedBefore = clone(st.owned);
    var snap = P().snapshot(st);
    var snapCopy = clone(snap);
    P().autoArrange(st);
    ok(JSON.stringify(P().snapshot(st)) !== JSON.stringify(snap), "авто изменила позиции");
    P().restore(st, snap);
    deepEq(P().snapshot(st), snapCopy, "restore вернул позиции снимка");
    deepEq(st.owned, ownedBefore, "owned не изменился");
    deepEq(snap, snapCopy, "снимок не мутирован");

    // новый предмет после снимка не теряется при сбросе
    st.owned.feeder = 2;
    P().sync(st);
    ok(findInstanceByState(st, "feeder#2"), "новая кормушка добавлена");
    var ownedAfterBuy = clone(st.owned);
    P().restore(st, snap);
    ok(findInstanceByState(st, "feeder#2"), "новая кормушка осталась после restore");
    deepEq(st.owned, ownedAfterBuy, "owned не тронут restore");
    eq(findInstanceByState(st, "feeder#1").slotId, "feeder_1");
    eq(findInstanceByState(st, "feeder#2").slotId, "feeder_2");
    eq(P().getInstances(st).length, 4, "два животных и две кормушки");
  });

  test("Placement.separateAnimals: уменьшает пересечения и не мутирует вход", function () {
    var input = [
      { instanceId: "a", itemId: "sheep_romashka", x: 0.42, y: 0.58 },
      { instanceId: "b", itemId: "sheep_romashka", x: 0.43, y: 0.585 },
      { instanceId: "c", itemId: "sheep_romashka", x: 0.425, y: 0.575 },
      { instanceId: "d", itemId: "sheep_romashka", x: 0.44, y: 0.59 }
    ];
    var inputCopy = clone(input);
    var out = P().separateAnimals(input);
    deepEq(input, inputCopy, "вход не мутирован");
    eq(out.length, 4);
    var beforeOverlaps = 0;
    for (var i = 0; i < input.length; i++) {
      for (var j = i + 1; j < input.length; j++) {
        if (pairDist(input[i], input[j]) < 0.11) beforeOverlaps++;
      }
    }
    ok(beforeOverlaps > 0, "до расталкивания пересечения были");
    var minAfter = Infinity;
    for (var k = 0; k < out.length; k++) {
      ok(isFinite(out[k].x) && isFinite(out[k].y), "координаты конечны");
      ok(out[k].x >= 0 && out[k].x <= 1 && out[k].y >= 0 && out[k].y <= 1, "в [0,1]");
      ok(mapRef().isInPolygon({ x: out[k].x, y: out[k].y }, mapRef().roamArea), "внутри roamArea");
      for (var n = k + 1; n < out.length; n++) {
        var d = pairDist(out[k], out[n]);
        if (d < minAfter) minAfter = d;
      }
    }
    ok(minAfter >= 0.108, "после расталкивания минимальная дистанция: " + minAfter.toFixed(4));
  });

  test("Placement.getInstances: поля и стабильный порядок", function () {
    var st = makeState({ sheep_romashka: 2, feeder: 2, drinker: 1 });
    P().sync(st);
    var a = P().getInstances(st);
    var b = P().getInstances(st);
    deepEq(a, b, "порядок стабилен");
    eq(a.length, 5);
    a.forEach(function (it) {
      ok(typeof it.instanceId === "string" && it.instanceId.indexOf("#") > 0, "instanceId");
      ok(typeof it.itemId === "string", "itemId");
      ok(it.kind === "animal" || it.kind === "anchor", "kind");
      ok(isFinite(it.x) && isFinite(it.y), "координаты");
      ok(it.slotId === null || typeof it.slotId === "string", "slotId");
    });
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
        bubbles: true,
        cancelable: true,
        clientX: clientX,
        clientY: clientY,
        pointerId: pointerId || 1,
        button: 0,
        buttons: type === "pointerup" || type === "pointercancel" ? 0 : 1,
        isPrimary: true,
        pointerType: "mouse"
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

  if (hasDom) {
    test("createView: canvas 800×600, обзор и загон рисуются без исключений", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({ feeder: 1, drinker: 1 });
        var view = F.Farm.createView({ canvas: canvas, state: st, assets: {}, onStateChange: function () {} });
        try {
          var d0 = view.getDebugState();
          eq(d0.mode, "overview");
          eq(d0.size.w, 800);
          eq(d0.size.h, 600);
          eq(d0.size.canvasWidth, canvas.width);
          eq(d0.size.canvasHeight, canvas.height);
          view.draw();
          view.enterPen();
          var d1 = view.getDebugState();
          eq(d1.mode, "pen");
          eq(d1.instances.length, 3, "Ромашка, кормушка, поилка");
          view.draw();
          // уменьшенный холст (телефон 360)
          canvas.style.width = "360px";
          canvas.style.height = "270px";
          view.resize();
          view.draw();
          eq(view.getDebugState().size.w, 360);
          eq(view.getDebugState().size.h, 270);
          view.exitPen();
          eq(view.getDebugState().mode, "overview");
          view.draw();
        } finally {
          view.destroy();
        }
      });
    });

    test("createView: setEdit, autoArrange, resetEdit меняют getDebugState", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({ sheep_romashka: 3, feeder: 2, drinker: 1 });
        var view = F.Farm.createView({ canvas: canvas, state: st, assets: {} });
        try {
          view.enterPen();
          eq(view.getDebugState().mode, "pen");
          ok(!view.getDebugState().edit);
          var base = clone(view.getSnapshot());
          view.setEdit(true);
          ok(view.getDebugState().edit, "edit включён");
          ok(view.getDebugState().hasSnapshot, "снимок входа сделан");
          view.select("sheep_romashka#1");
          eq(view.getDebugState().selected, "sheep_romashka#1");
          var r = view.moveSelectedTo(0.5, 0.55);
          ok(r.ok, "перемещение выбранной Ромашки");
          near(findDebugInstance(view.getDebugState(), "sheep_romashka#1").x, 0.5, 1e-6);
          near(findDebugInstance(view.getDebugState(), "sheep_romashka#1").y, 0.55, 1e-6);
          view.autoArrange();
          var d2 = view.getDebugState();
          eq(d2.selected, null, "после авто выбор снят");
          var arranged = view.getSnapshot();
          ok(JSON.stringify(arranged) !== JSON.stringify(base), "авто изменила позиции");
          eq(arranged.pen["feeder#1"].slotId, "feeder_1");
          eq(arranged.pen["feeder#2"].slotId, "feeder_2");
          eq(arranged.pen["drinker#1"].slotId, "drinker_1");
          var restored = view.resetEdit();
          ok(restored === true, "resetEdit вернул снимок");
          deepEq(view.getSnapshot(), base, "сброс вернул позиции входа в редактирование");
          ok(view.getDebugState().edit, "режим редактирования остался");
          view.setEdit(false);
          ok(!view.getDebugState().edit);
          eq(view.getDebugState().selected, null);
        } finally {
          view.destroy();
        }
      });
    });

    test("createView: moveSelectedTo — якоря, отказы, снятие выбора", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({ feeder: 2, drinker: 1 });
        var view = F.Farm.createView({ canvas: canvas, state: st, assets: {} });
        try {
          view.enterPen();
          view.setEdit(true);
          var noSel = view.moveSelectedTo(0.5, 0.55);
          ok(!noSel.ok, "без выбора отказ");
          eq(noSel.reason, "no_selection");
          var A = mapRef().anchorsById;
          // поилка не встаёт на кормушку
          view.select("drinker#1");
          var r1 = view.moveSelectedTo(A.feeder_1.x, A.feeder_1.y);
          ok(!r1.ok, "поилка не встаёт на feeder_1");
          near(findDebugInstance(view.getDebugState(), "drinker#1").x, A.drinker_1.x, 1e-9);
          var r2 = view.moveSelectedTo(A.drinker_1.x, A.drinker_1.y);
          ok(r2.ok && r2.slotId === "drinker_1", "поилка встаёт на drinker_1");
          // кормушка #2: занятый feeder_1 не принимается
          view.select("feeder#2");
          var r3 = view.moveSelectedTo(A.feeder_1.x, A.feeder_1.y);
          ok(!r3.ok, "занятый feeder_1 отклонён");
          eq(findDebugInstance(view.getDebugState(), "feeder#2").slotId, "feeder_2");
          // тап по прямоугольнику якоря (не в центр) притягивает
          var r4 = view.moveSelectedTo(A.feeder_2.x + A.feeder_2.w * 0.45, A.feeder_2.y + A.feeder_2.h * 0.45);
          ok(r4.ok && r4.slotId === "feeder_2", "тап по якорю притягивает");
          near(findDebugInstance(view.getDebugState(), "feeder#2").x, A.feeder_2.x, 1e-9);
          near(findDebugInstance(view.getDebugState(), "feeder#2").y, A.feeder_2.y, 1e-9);
          // животное вне roamArea — отказ, остаётся на месте
          view.select("sheep_romashka#1");
          var before = findDebugInstance(view.getDebugState(), "sheep_romashka#1");
          var r5 = view.moveSelectedTo(0.02, 0.03);
          ok(!r5.ok, "вне лужка отказ");
          var after = findDebugInstance(view.getDebugState(), "sheep_romashka#1");
          near(after.x, before.x, 1e-9, "животное осталось на месте");
          near(after.y, before.y, 1e-9, "животное осталось на месте");
          var r6 = view.moveSelectedTo(0.52, 0.6);
          ok(r6.ok, "на лужок можно");
          near(findDebugInstance(view.getDebugState(), "sheep_romashka#1").x, 0.52, 1e-6);
          near(findDebugInstance(view.getDebugState(), "sheep_romashka#1").y, 0.6, 1e-6);
          view.select(null);
          eq(view.getDebugState().selected, null);
        } finally {
          view.destroy();
        }
      });
    });

    test("createView: сохранение через F.Storage.save и onStateChange", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({ feeder: 1 });
        var saved = 0, changes = 0;
        var sawState = null;
        var hadStorage = Object.prototype.hasOwnProperty.call(F, "Storage");
        var oldStorage = F.Storage;
        F.Storage = { save: function (s) { saved++; sawState = s; } };
        var view = F.Farm.createView({
          canvas: canvas,
          state: st,
          assets: {},
          onStateChange: function (s) { changes++; sawState = s; }
        });
        try {
          view.enterPen();
          view.setEdit(true);
          var s0 = saved, c0 = changes;
          view.select("feeder#1");
          var A = mapRef().anchorsById;
          var r = view.moveSelectedTo(A.feeder_2.x, A.feeder_2.y);
          ok(r.ok, "кормушка переставлена на feeder_2");
          ok(saved > s0, "F.Storage.save вызван");
          ok(changes > c0, "onStateChange вызван");
          ok(sawState === st, "передан тот же объект state");
          var s1 = saved, c1 = changes;
          view.autoArrange();
          ok(saved > s1, "save после autoArrange");
          ok(changes > c1, "onStateChange после autoArrange");
          var s2 = saved;
          view.resetEdit();
          ok(saved > s2, "save после resetEdit");
        } finally {
          view.destroy();
          if (hadStorage) F.Storage = oldStorage;
          else { try { delete F.Storage; } catch (e) {} }
        }
      });
    });

    test("createView: обзор — кликабелен только загон, остальные дают подсказку", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({ feeder: 1 });
        var view = F.Farm.createView({ canvas: canvas, state: st, assets: {} });
        try {
          var d0 = view.getDebugState();
          eq(d0.mode, "overview");
          var OL = d0.overview;
          // центр ячейки (col, row) в новой геометрии: сетка 12×16 на весь canvas
          function cellCenter(cx, cy) {
            return { x: (cx + 0.5) * OL.cellW, y: (cy + 0.5) * OL.cellH };
          }
          // закрытая зона «Сад» (c0..2, r0..2)
          var garden = cellCenter(1, 1);
          firePointer(canvas, "pointerdown", garden.x, garden.y, 21);
          firePointer(canvas, "pointerup", garden.x, garden.y, 21);
          var d1 = view.getDebugState();
          eq(d1.mode, "overview", "закрытая зона не открывается");
          ok(!!d1.hint, "мягкая подсказка о закрытой зоне");
          // открытый дом (c0..3, r9..12) — тоже без перехода
          var home = cellCenter(2, 11);
          firePointer(canvas, "pointerdown", home.x, home.y, 22);
          firePointer(canvas, "pointerup", home.x, home.y, 22);
          eq(view.getDebugState().mode, "overview", "дом не открывает зону");
          // загон (c7..11, r10..13), проверяем угол и центр
          var penCorner = { x: 11.4 * OL.cellW, y: 10.3 * OL.cellH };
          firePointer(canvas, "pointerdown", penCorner.x, penCorner.y, 24);
          firePointer(canvas, "pointerup", penCorner.x, penCorner.y, 24);
          eq(view.getDebugState().mode, "pen", "тап по углу загона открывает загон");
          view.exitPen();
          eq(view.getDebugState().mode, "overview");
          var pen = cellCenter(9, 12);
          firePointer(canvas, "pointerdown", pen.x, pen.y, 23);
          firePointer(canvas, "pointerup", pen.x, pen.y, 23);
          eq(view.getDebugState().mode, "pen", "тап по центру загона открывает загон");
          view.exitPen();
          eq(view.getDebugState().mode, "overview");
          view.draw();
        } finally {
          view.destroy();
        }
      });
    });

    test("createView: обзор занимает ≥90% ширины и высоты canvas, сетка 12×16 растянута", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({});
        var view = F.Farm.createView({ canvas: canvas, state: st, assets: {} });
        try {
          var d = view.getDebugState();
          var size = d.size;
          var OL = d.overview;
          ok(OL.w >= size.w * 0.9, "ширина сетки обзора ≥90% canvas: " + OL.w + " из " + size.w);
          ok(OL.h >= size.h * 0.9, "высота сетки обзора ≥90% canvas: " + OL.h + " из " + size.h);
          near(OL.w, size.w, 1e-6, "сетка во всю ширину");
          near(OL.h, size.h, 1e-6, "сетка во всю высоту");
          near(OL.x, 0, 1e-6, "без левого поля");
          near(OL.y, 0, 1e-6, "без верхнего поля");
          near(OL.cellW, size.w / 12, 1e-6, "ширина ячейки = W/12");
          near(OL.cellH, size.h / 16, 1e-6, "высота ячейки = H/16");
          // сетка не квадратная на неквадратном canvas — растягивается адаптивно
          var wide = view.getDebugState().overview;
          ok(wide.cellW !== wide.cellH, "ячейки растягиваются по пропорциям canvas");
          var zones = F.Farm.OVERVIEW_ZONES || [];
          eq(zones.length, 13, "13 зон обзора");
          var ids = {};
          zones.forEach(function (z) {
            ids[z.id] = true;
            ok(z.c0 >= 0 && z.c1 <= 11 && z.r0 >= 0 && z.r1 <= 15, "зона " + z.id + " внутри сетки 12×16");
            ok(z.c1 > z.c0 && z.r1 > z.r0, "зона " + z.id + " ненулевая");
            ok(typeof z.title === "string" && z.title.length > 0, "название зоны " + z.id);
          });
          ok(ids.pen && ids.coop && ids.field && ids.pond && ids.ambarn && ids.cowshed && ids.tractor && ids.doghouse && ids.stable && ids.garden && ids.apiary && ids.home && ids.well,
            "актуальные id зон (cowshed/tractor/doghouse и т.п.)");
          // уменьшенный холст (телефон): сетка снова на весь canvas
          canvas.style.width = "360px";
          canvas.style.height = "520px";
          view.resize();
          view.draw();
          var d2 = view.getDebugState();
          near(d2.overview.w, d2.size.w, 1e-6, "на телефоне сетка во всю ширину");
          near(d2.overview.h, d2.size.h, 1e-6, "на телефоне сетка во всю высоту");
        } finally {
          view.destroy();
        }
      });
    });

    test("createView: drag животного, отмена и недопустимый сброс", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({ feeder: 1, drinker: 1 });
        var view = F.Farm.createView({ canvas: canvas, state: st, assets: {} });
        try {
          view.enterPen();
          view.setEdit(true);
          var dbg = view.getDebugState();
          var vr = dbg.viewRect;
          function toPx(nx, ny) { return { x: vr.x + nx * vr.w, y: vr.y + ny * vr.h }; }
          var def = mapRef().sprites.sheep_romashka;
          var inst = findDebugInstance(dbg, "sheep_romashka#1");
          var scale = vr.w / 1536;
          var w = def.size.w * scale, h = def.size.h * scale;
          function grabPoint(ix, iy) {
            var gp = toPx(ix, iy);
            return { x: gp.x, y: gp.y - def.anchor[1] * h + h / 2 };
          }
          var g0 = grabPoint(inst.x, inst.y);
          var targetGround = toPx(0.55, 0.63);
          var deltaX = targetGround.x - toPx(inst.x, inst.y).x;
          var deltaY = targetGround.y - toPx(inst.x, inst.y).y;

          // 1. отмена drag возвращает предмет
          firePointer(canvas, "pointerdown", g0.x, g0.y, 11);
          firePointer(canvas, "pointermove", g0.x + deltaX * 0.5, g0.y + deltaY * 0.5, 11);
          ok(!!view.getDebugState().dragging, "drag начался после порога 4–6 px");
          firePointer(canvas, "pointercancel", g0.x + deltaX * 0.5, g0.y + deltaY * 0.5, 11);
          eq(view.getDebugState().dragging, null, "drag сброшен");
          var afterCancel = findDebugInstance(view.getDebugState(), "sheep_romashka#1");
          near(afterCancel.x, inst.x, 1e-9, "отмена drag вернула позицию");
          near(afterCancel.y, inst.y, 1e-9, "отмена drag вернула позицию");

          // 2. успешный drag на лужок
          firePointer(canvas, "pointerdown", g0.x, g0.y, 12);
          firePointer(canvas, "pointermove", g0.x + 8, g0.y + 2, 12);
          firePointer(canvas, "pointermove", g0.x + deltaX, g0.y + deltaY, 12);
          firePointer(canvas, "pointerup", g0.x + deltaX, g0.y + deltaY, 12);
          var afterDrop = findDebugInstance(view.getDebugState(), "sheep_romashka#1");
          near(afterDrop.x, 0.55, 0.01, "животное перенесено по x");
          near(afterDrop.y, 0.63, 0.01, "животное перенесено по y");
          eq(view.getDebugState().dragging, null);

          // 3. недопустимый сброс: далеко за лужок — предмет остаётся на месте
          var g1 = grabPoint(afterDrop.x, afterDrop.y);
          var g1Ground = toPx(afterDrop.x, afterDrop.y);
          var outside = toPx(0.02, 0.05);
          firePointer(canvas, "pointerdown", g1.x, g1.y, 13);
          firePointer(canvas, "pointermove", g1.x + 9, g1.y + 1, 13);
          firePointer(canvas, "pointermove", g1.x + (outside.x - g1Ground.x), g1.y + (outside.y - g1Ground.y), 13);
          firePointer(canvas, "pointerup", g1.x + (outside.x - g1Ground.x), g1.y + (outside.y - g1Ground.y), 13);
          var afterBad = findDebugInstance(view.getDebugState(), "sheep_romashka#1");
          near(afterBad.x, afterDrop.x, 1e-9, "недопустимый сброс не сдвинул животное");
          near(afterBad.y, afterDrop.y, 1e-9, "недопустимый сброс не сдвинул животное");
          ok(!!view.getDebugState().hint, "мягкая подсказка при недопустимом сбросе");
          ok(st.placement.pen["sheep_romashka#1"].x >= 0 && st.placement.pen["sheep_romashka#1"].y >= 0, "координаты не отрицательные");
        } finally {
          view.destroy();
        }
      });
    });

    test("createView: tap-выбор и второй тап по месту", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({ sheep_romashka: 0, feeder: 1, drinker: 1 });
        var view = F.Farm.createView({ canvas: canvas, state: st, assets: {} });
        try {
          view.enterPen();
          view.setEdit(true);
          var dbg = view.getDebugState();
          var vr = dbg.viewRect;
          var scale = vr.w / 1536;
          function toPx(nx, ny) { return { x: vr.x + nx * vr.w, y: vr.y + ny * vr.h }; }
          function spriteCenter(inst, def) {
            var ww = def.size.w * scale, hh = def.size.h * scale;
            var gp = toPx(inst.x, inst.y);
            return { x: gp.x, y: gp.y - def.anchor[1] * hh + hh / 2 };
          }
          function tapAt(p, pid) {
            firePointer(canvas, "pointerdown", p.x, p.y, pid);
            firePointer(canvas, "pointerup", p.x, p.y, pid);
          }
          var A = mapRef().anchorsById;
          var feederInst = findDebugInstance(dbg, "feeder#1");
          var drinkerInst = findDebugInstance(dbg, "drinker#1");
          ok(!!feederInst && !!drinkerInst, "кормушка и поилка на месте");
          // тап по кормушке выбирает её
          tapAt(spriteCenter(feederInst, mapRef().sprites.feeder), 31);
          eq(view.getDebugState().selected, "feeder#1", "тап выбирает кормушку");
          // тап по поилке переключает выбор
          tapAt(spriteCenter(drinkerInst, mapRef().sprites.drinker), 32);
          eq(view.getDebugState().selected, "drinker#1", "тап выбирает поилку");
          // второй тап по чужому якорю (feeder_2) — отказ, поилка на месте
          var f2 = toPx(A.feeder_2.x, A.feeder_2.y);
          tapAt(f2, 33);
          eq(findDebugInstance(view.getDebugState(), "drinker#1").slotId, "drinker_1", "поилка не встала на кормушку");
          ok(!!view.getDebugState().hint, "мягкая подсказка при отказе");
          // выбираем кормушку и вторым тапом ставим на feeder_2
          tapAt(spriteCenter(feederInst, mapRef().sprites.feeder), 34);
          eq(view.getDebugState().selected, "feeder#1", "снова выбрана кормушка");
          tapAt(f2, 35);
          eq(findDebugInstance(view.getDebugState(), "feeder#1").slotId, "feeder_2", "второй тап переносит кормушку");
          near(findDebugInstance(view.getDebugState(), "feeder#1").x, A.feeder_2.x, 1e-9);
          near(findDebugInstance(view.getDebugState(), "feeder#1").y, A.feeder_2.y, 1e-9);
        } finally {
          view.destroy();
        }
      });
    });

    test("createView: resize, destroy и безопасность после destroy", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState();
        var view = F.Farm.createView({ canvas: canvas, state: st, assets: {} });
        eq(view.getDebugState().size.w, 800);
        eq(view.getDebugState().size.h, 600);
        eq(canvas.width, 800);
        eq(canvas.height, 600);
        view.enterPen();
        view.draw();
        canvas.style.width = "400px";
        canvas.style.height = "300px";
        var sz = view.resize();
        eq(sz.w, 400);
        eq(sz.h, 300);
        eq(view.getDebugState().size.w, 400);
        eq(view.getDebugState().size.h, 300);
        view.draw();
        view.destroy();
        // после destroy ничего не бросает
        view.draw();
        view.resize();
        view.enterPen();
        view.exitPen();
        view.setEdit(true);
        view.autoArrange();
        view.resetEdit();
        firePointer(canvas, "pointerdown", 10, 10, 41);
        firePointer(canvas, "pointerup", 10, 10, 41);
        eq(typeof view.getDebugState().mode, "string");
      });
    });

    test("createView: reduced motion и отсутствие ассетов — заглушки без ошибок", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({ feeder: 1, drinker: 1 });
        st.settings.reducedMotion = true;
        var view = F.Farm.createView({ canvas: canvas, state: st, assets: { "pen/feeder": "data:image/png;base64,AAAA" } });
        try {
          view.enterPen();
          view.draw();
          var d = view.getDebugState();
          eq(d.mode, "pen");
          eq(d.instances.length, 3);
          // заглушки: ассеты ещё не готовы, но draw не падает
          view.setEdit(true);
          view.draw();
          view.setEdit(false);
          view.draw();
          ok(true);
        } finally {
          view.destroy();
        }
      });
    });
  } else {
    test("DOM недоступен — DOM-тесты createView пропущены", function () {
      ok(true);
    });
  }

  // ======================= M2: козочка и барашек в загоне =======================

  test("PEN_MAP M2: спрайты козочки и барашка, старты внутри roamArea без пересечений", function () {
    var m = mapRef();
    var goat = m.sprites.goat;
    var ram = m.sprites.sheep_ram;
    ok(goat && ram, "спрайты goat и sheep_ram добавлены");
    eq(goat.id, "goat");
    eq(goat.itemId, "goat");
    eq(goat.kind, "animal");
    eq(goat.src, "pen/goat");
    eq(goat.maxPerZone, 4, "лимит козочек в зоне 4");
    ok(goat.size && goat.size.w > 0 && goat.size.h > 0, "размер спрайта козочки");
    eq(ram.id, "sheep_ram");
    eq(ram.itemId, "sheep_ram");
    eq(ram.kind, "animal");
    eq(ram.src, "pen/ram");
    eq(ram.maxPerZone, 2, "лимит барашков в зоне 2");
    ok(ram.size && ram.size.w > 0 && ram.size.h > 0, "размер спрайта барашка");
    ok(m.spriteOrder.indexOf("goat") !== -1 && m.spriteOrder.indexOf("sheep_ram") !== -1, "оба в spriteOrder");
    var poly = m.roamArea;
    var rom = m.sprites.sheep_romashka.start;
    ok(m.isInPolygon(goat.start, poly), "старт козочки внутри roamArea");
    ok(m.isInPolygon(ram.start, poly), "старт барашка внутри roamArea");
    ok(pairDist(goat.start, rom) > 0.11, "старт козочки не пересекается с Ромашкой");
    ok(pairDist(ram.start, rom) > 0.11, "старт барашка не пересекается с Ромашкой");
    ok(pairDist(goat.start, ram.start) > 0.11, "старты козочки и барашка не пересекаются");
    // якоря выше roamArea (не пересекаются с лужайкой зверей)
    m.anchors.forEach(function (a) {
      ok(!m.isInPolygon({ x: a.x, y: a.y }, poly), "якорь " + a.id + " вне roamArea");
    });
  });

  test("Placement M2: козочки и барашки на старте, лимиты, 12 видимых, авто-расстановка", function () {
    var st = makeState({ sheep_romashka: 1, goat: 4, sheep_ram: 2 });
    P().sync(st);
    var list = P().getInstances(st);
    eq(list.length, 7, "1 Ромашка + 4 козочки + 2 барашка");
    ["goat#1", "goat#2", "goat#3", "goat#4", "sheep_ram#1", "sheep_ram#2"].forEach(function (id) {
      var inst = findInstanceByState(st, id);
      ok(inst, "инстанс " + id);
      ok(mapRef().isInPolygon({ x: inst.x, y: inst.y }, mapRef().roamArea), id + " внутри roamArea");
    });
    var g1 = findInstanceByState(st, "goat#1");
    var r1 = findInstanceByState(st, "sheep_ram#1");
    var rom = findInstanceByState(st, "sheep_romashka#1");
    near(g1.x, mapRef().sprites.goat.start.x, 1e-9, "goat#1 на своём старте");
    near(g1.y, mapRef().sprites.goat.start.y, 1e-9, "goat#1 на своём старте");
    near(r1.x, mapRef().sprites.sheep_ram.start.x, 1e-9, "sheep_ram#1 на своём старте");
    near(r1.y, mapRef().sprites.sheep_ram.start.y, 1e-9, "sheep_ram#1 на своём старте");
    near(rom.x, 0.42, 1e-9, "Ромашка на своём старте");
    var all = list;
    for (var i = 0; i < all.length; i++) {
      for (var j = i + 1; j < all.length; j++) {
        ok(pairDist(all[i], all[j]) > 0.08, "звери " + all[i].instanceId + " и " + all[j].instanceId + " не слиплись");
      }
    }
    // копии различимы по instanceId и сохраняются при повторном sync
    P().sync(st);
    eq(P().getInstances(st).length, 7, "повторный sync не дублирует");
    eq(findInstanceByState(st, "goat#2").instanceId, "goat#2", "вторая козочка — goat#2");
    // «Авто» расставляет всех, детерминирована, ничего не удаляет
    P().autoArrange(st);
    var arranged = P().getInstances(st);
    eq(arranged.length, 7, "авто ничего не удаляет");
    arranged.forEach(function (inst) {
      ok(mapRef().isInPolygon({ x: inst.x, y: inst.y }, mapRef().roamArea), "после авто " + inst.instanceId + " в roamArea");
    });
    // лимит видимых 12: Ромашка 9 + барашки 2 + козочка 1 = 12, остальные в собственности
    var big = makeState({ sheep_romashka: 9, sheep_ram: 5, goat: 10 });
    P().sync(big);
    var bigList = P().getInstances(big);
    eq(bigList.length, 12, "видимых не больше 12");
    eq(big.owned.goat, 10, "owned не теряется (лишние в альбоме/счётчике)");
    eq(bigList.filter(function (x) { return x.itemId === "sheep_ram"; }).length, 2, "барашков не больше 2");
    eq(bigList.filter(function (x) { return x.itemId === "goat"; }).length, 1, "козочка в пределах оставшихся 12 мест");
  });

  if (hasDom) {
    test("createView: узкий хитбокс животных — тап рядом с чужим зверем переносит выбранного", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({ sheep_romashka: 1, sheep_ram: 1, goat: 1 });
        var view = F.Farm.createView({ canvas: canvas, state: st, assets: {} });
        try {
          view.enterPen();
          view.setEdit(true);
          view.select("goat#1");
          var dbg = view.getDebugState();
          var vr = dbg.viewRect;
          function toPx(nx, ny) { return { x: vr.x + nx * vr.w, y: vr.y + ny * vr.h }; }
          function tapAt(p, pid) {
            firePointer(canvas, "pointerdown", p.x, p.y, pid);
            firePointer(canvas, "pointerup", p.x, p.y, pid);
          }
          // (0.62, 0.55) — над барашком (земля 0.62,0.66), внутри старого прямоугольника
          // спрайта; выбранная козочка должна переместиться, выбор не переключается.
          tapAt(toPx(0.62, 0.55), 51);
          var goat = findDebugInstance(view.getDebugState(), "goat#1");
          near(goat.x, 0.62, 0.02, "выбранная козочка перенесена по x");
          near(goat.y, 0.55, 0.02, "выбранная козочка перенесена по y");
          eq(view.getDebugState().selected, "goat#1", "выбор остался на козочке");
          var ram = findDebugInstance(view.getDebugState(), "sheep_ram#1");
          near(ram.x, 0.62, 1e-9, "барашек не сдвинут");
          near(ram.y, 0.66, 1e-9, "барашек не сдвинут");
          // Дальний угол старого прямоугольного хитбокса (вне эллипса) — тоже перенос выбранной.
          view.select("goat#1");
          tapAt(toPx(0.70, 0.56), 52);
          eq(view.getDebugState().selected, "goat#1", "тап по соседнему лугу не переключает выбор");
          var moved = findDebugInstance(view.getDebugState(), "goat#1");
          near(moved.x, 0.70, 0.02, "козочка ушла к точке тапа по x");
          near(moved.y, 0.56, 0.02, "козочка ушла к точке тапа по y");
          // Тап по земле/лапам барашка — переключает выбор на него.
          tapAt(toPx(0.62, 0.66), 53);
          eq(view.getDebugState().selected, "sheep_ram#1", "тап по земле барашка выбирает его");
        } finally {
          view.destroy();
        }
      });
    });
  }
  // ======================= M7-MAP: иллюстрированная карта обзора =======================

  test("M7-MAP: ассеты карты обзора (луг и 13 фонов зон) встроены в сборку", function () {
    var src = "";
    try {
      var xhr = new XMLHttpRequest();
      xhr.open("GET", "../index.html", false);
      xhr.send(null);
      if (xhr.status === 200 || xhr.status === 0) src = xhr.responseText || "";
    } catch (e) { src = ""; }
    ok(src.length > 1000000, "index.html прочитан для проверки FERMA_ASSETS");
    ok(src.indexOf('"overview/meadow": "data:image/jpeg;base64,') >= 0, "в сборке есть overview/meadow (data URI)");
    var zones = F.Farm.OVERVIEW_ZONES || [];
    eq(zones.length, 13, "13 зон обзора");
    zones.forEach(function (z) {
      ok(src.indexOf('"zone/' + z.id + '/background": "data:image/jpeg;base64,') >= 0,
        "в сборке есть зона zone/" + z.id + "/background");
    });
    if (window.FERMA_ASSETS) {
      ok(typeof window.FERMA_ASSETS["overview/meadow"] === "string" && window.FERMA_ASSETS["overview/meadow"].length > 1000, "FERMA_ASSETS.overview/meadow");
      zones.forEach(function (z) {
        ok(typeof window.FERMA_ASSETS["zone/" + z.id + "/background"] === "string", "FERMA_ASSETS zone/" + z.id + "/background");
      });
    }
  });

  if (hasDom) {
    test("M7-MAP: обзор рисует 13 карточек с подписями, замками и бейджами без ассетов (fallback)", function () {
      withCanvas(800, 600, function (canvas) {
        var st = makeState({ feeder: 1, drinker: 1 });
        var view = F.Farm.createView({ canvas: canvas, state: st, assets: {} });
        try {
          var ov = view.getDebugState().overview;
          eq(ov.cards.length, 13, "13 карточек-локаций");
          eq(ov.zoneAssetsTotal, 13);
          eq(ov.zoneAssetsStarted, 13, "фоны всех зон запрошены при старте обзора");
          eq(ov.zoneAssetsFailed, 13, "без ассетов фоны помечены failed");
          ok(ov.meadowReady === false, "луг не готов без ассета");
          ok(ov.meadowFailed === true, "луг помечен failed без ассета");
          var byId = {};
          ov.cards.forEach(function (c) { byId[c.id] = c; });
          ok(byId.home && byId.home.open, "дом открыт");
          ok(byId.pen.open && byId.pen.pen, "загон открыт");
          ok(byId.well.open, "колодец открыт");
          eq(byId.pen.subtitle, "Открыто — нажми!", "подпись загона");
          eq(byId.home.subtitle, "Открыто", "подпись дома");
          var penLv = F.Content.getZoneLevel(st, "pen");
          eq(byId.pen.badge, "Ур. " + penLv.level, "бейдж уровня загона");
          ok(byId.garden && !byId.garden.open && byId.garden.fog && byId.garden.lock, "закрытый сад под туманом с замком");
          ok(byId.garden.subtitle.indexOf("Закрыто") === 0, "подпись закрытой зоны");
          ok(!byId.garden.badge, "у закрытой зоны нет бейджа");
          var closedWithAfter = 0;
          ov.cards.forEach(function (c) {
            ok(c.fits, "подпись " + c.id + " влезает без обрезки");
            ok(c.titleLines >= 1 && c.titleLines <= 3 && c.subLines >= 1 && c.subLines <= 2, "строки подписи " + c.id);
            ok(c.titleFs >= 8 && c.subFs >= 7, "размеры шрифта " + c.id);
            ok(c.bandY >= c.y && c.bandY + c.bandH <= c.y + c.h + 0.01, "плашка внутри карточки " + c.id);
            ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= 800.01 && c.y + c.h <= 600.01, "карточка в пределах canvas " + c.id);
            eq(c.image, false, "без ассетов рисуется цветной fallback " + c.id);
            if (!c.open && c.subtitle.indexOf("после «") > 0) closedWithAfter++;
          });
          ok(closedWithAfter > 0, "на широком экране у закрытых зон пишется «после «буква»»");
          // та же карта на узком смартфоне 390×844
          canvas.style.width = "390px";
          canvas.style.height = "844px";
          view.resize();
          view.draw();
          var ov2 = view.getDebugState().overview;
          eq(ov2.cards.length, 13, "13 карточек и на 390×844");
          var afterById = {};
          (F.Farm.OVERVIEW_ZONES || []).forEach(function (z) { afterById[z.id] = z.after || null; });
          var closedWithAfter390 = 0;
          var closedNeedAfter390 = 0;
          ov2.cards.forEach(function (c) {
            ok(c.fits, "на 390×844 подпись " + c.id + " влезает (fs " + c.titleFs + "/" + c.subFs + ")");
            ok(c.titleFs >= 8 && c.subFs >= 7, "минимальный шрифт " + c.id);
            ok(c.bandY >= c.y && c.bandY + c.bandH <= c.y + c.h + 0.01, "плашка в карточке " + c.id + " на 390×844");
            ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= 390.01 && c.y + c.h <= 844.01, "карточка в пределах 390×844 " + c.id);
            if (!c.open && afterById[c.id]) {
              closedNeedAfter390++;
              if (c.subtitle.indexOf("после «" + afterById[c.id] + "»") >= 0) closedWithAfter390++;
              ok(c.subtitle.indexOf("после «" + afterById[c.id] + "»") >= 0,
                "на 390×844 у закрытой зоны " + c.id + " остаётся «после «" + afterById[c.id] + "»»: " + c.subtitle);
              ok(c.subFs >= 8, "на 390×844 статус читаем (subFs≥8): " + c.id + " fs " + c.subFs);
            }
          });
          ok(closedNeedAfter390 >= 5 && closedWithAfter390 === closedNeedAfter390,
            "на 390×844 «после «буква»» у всех закрытых зон: " + closedWithAfter390 + "/" + closedNeedAfter390);
          // hit-test не сломан: тап по открытому загону по-прежнему открывает загон
          var OL = ov2;
          var px = 9.5 * OL.cellW, py = 11.5 * OL.cellH;
          firePointer(canvas, "pointerdown", px, py, 71);
          firePointer(canvas, "pointerup", px, py, 71);
          eq(view.getDebugState().mode, "pen", "тап по карточке загона открывает загон");
          view.exitToOverview();
          eq(view.getDebugState().mode, "overview", "возврат к обзору");
          // закрытая зона по-прежнему даёт подсказку и не открывается
          var cg = ov2.cards.filter(function (c) { return c.id === "garden"; })[0];
          firePointer(canvas, "pointerdown", cg.x + cg.w / 2, cg.y + cg.h / 2, 72);
          firePointer(canvas, "pointerup", cg.x + cg.w / 2, cg.y + cg.h / 2, 72);
          eq(view.getDebugState().mode, "overview", "закрытый сад не открывается");
          ok(!!view.getDebugState().hint, "подсказка о закрытой зоне");
        } finally {
          view.destroy();
        }
      });
    });

    test("M7-MAP: с загруженными картинками карта готова (луг + 13 фонов), onload перерисовывает обзор", function () {
      var RealImage = window.Image;
      var drawn = 0;
      function FakeImage() {
        var self = this;
        this.naturalWidth = 0;
        this.naturalHeight = 0;
        this.width = 0;
        this.height = 0;
        var srcVal = "";
        Object.defineProperty(this, "src", {
          get: function () { return srcVal; },
          set: function (v) {
            srcVal = v;
            self.naturalWidth = 160;
            self.naturalHeight = 120;
            self.width = 160;
            self.height = 120;
            if (typeof self.onload === "function") self.onload();
          }
        });
      }
      // drawImage с фейковым образом бросает — drawCoverImage ловит ошибку и рисует fallback,
      // а готовность ассетов и перерисовка по onload проверяются целиком.
      window.Image = FakeImage;
      try {
        withCanvas(800, 600, function (canvas) {
          var ctx2d = canvas.getContext("2d");
          var realDrawImage = ctx2d.drawImage;
          ctx2d.drawImage = function () { drawn++; return realDrawImage.apply(ctx2d, arguments); };
          var assets = { "overview/meadow": "data:image/jpeg;base64,AAAA" };
          (F.Farm.OVERVIEW_ZONES || []).forEach(function (z) {
            assets["zone/" + z.id + "/background"] = "data:image/jpeg;base64,AAAA";
          });
          var st = makeState({});
          var view = F.Farm.createView({ canvas: canvas, state: st, assets: assets });
          try {
            var ov = view.getDebugState().overview;
            eq(ov.zoneAssetsReady, 13, "все 13 фонов зон загружены");
            eq(ov.zoneAssetsFailed, 0, "ошибок загрузки фонов нет");
            eq(ov.zoneAssetsStarted, 13, "запрошены все 13 фонов");
            ok(ov.meadowReady === true, "луг загружен");
            ok(ov.meadowFailed === false, "луг без ошибок");
            eq(ov.cards.length, 13, "карточки нарисованы");
            ok(drawn >= 1, "drawImage вызывался для луга/фонов (onload перерисовал обзор)");
            ov.cards.forEach(function (c) {
              ok(c.fits, "подпись влезает " + c.id);
              ok(c.badge === null || /^Ур\. \d+$/.test(c.badge), "формат бейджа " + c.id);
              if (c.open) ok(!!c.badge, "у открытой зоны есть бейдж уровня " + c.id);
            });
            // перерисовка после входа/выхода из зоны сохраняет готовность
            view.enterZone("pen");
            eq(view.getDebugState().mode, "pen");
            view.exitToOverview();
            var ov3 = view.getDebugState().overview;
            eq(ov3.zoneAssetsReady, 13, "после выхода из зоны фоны по-прежнему готовы");
            ok(ov3.meadowReady, "луг по-прежнему готов");
          } finally {
            view.destroy();
          }
        });
      } finally {
        window.Image = RealImage;
      }
    });
  }

})(window.Ferma = window.Ferma || {});
