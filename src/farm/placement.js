(function (F) {
  "use strict";

  F.Farm = F.Farm || {};

  var ANIMAL_MIN_GAP = 0.005;
  var DEFAULT_FOOTPRINT = 0.055;

  function isNum(v) { return typeof v === "number" && isFinite(v); }
  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function isPlainObject(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
  function mapData() { return F.Farm.PEN_MAP; }

  function getZone(id) {
    if (!id || id === "pen") return null;
    if (F.Farm && typeof F.Farm.getZone === "function") return F.Farm.getZone(id);
    return null;
  }

  function normalizeZoneId(zoneId) {
    if (zoneId == null || zoneId === "") return "pen";
    return String(zoneId);
  }

  function isPen(zoneId) { return normalizeZoneId(zoneId) === "pen"; }

  var zoneMapCache = {};

  // Адаптер зоны той же формы, что PEN_MAP, для обобщённых sync/getInstances.
  function buildZoneMap(zone) {
    if (!zone) return null;
    var cached = zoneMapCache[zone.id];
    if (cached) return cached;
    var sprites = {};
    var order = [];
    var catalogGet = (F.Content && typeof F.Content.getCatalogById === "function") ? F.Content.getCatalogById : null;
    (zone.animalIds || []).forEach(function (id) {
      var label = id;
      if (catalogGet) {
        try {
          var it = catalogGet(id);
          if (it && typeof it.name === "string" && it.name) label = it.name;
        } catch (err) {}
      }
      sprites[id] = {
        id: id, itemId: id, kind: "animal", label: label,
        footprint: DEFAULT_FOOTPRINT, maxPerZone: 999,
        start: null,
        src: (F.Farm && typeof F.Farm.animalSpriteKey === "function") ? F.Farm.animalSpriteKey(id) : null,
        anchor: [0.5, 0.92]
      };
      order.push(id);
    });
    var ups = zone.upgrades || {};
    Object.keys(ups).forEach(function (id) {
      sprites[id] = {
        id: id, itemId: id, kind: "upgrade", label: id,
        category: ups[id], footprint: { w: 0.12, h: 0.08 }
      };
      order.push(id);
    });
    var anchors = (zone.anchors || []).map(function (a) { return a; });
    var anchorsById = {};
    anchors.forEach(function (a) { anchorsById[a.id] = a; });
    var pm = F.Farm.PEN_MAP;
    var isIn = (zone.isInPolygon && typeof zone.isInPolygon === "function")
      ? zone.isInPolygon
      : (pm && typeof pm.isInPolygon === "function" ? pm.isInPolygon : fallbackInPolygon);
    var m = {
      id: zone.id,
      roamArea: zone.roamArea,
      animalStarts: Array.isArray(zone.animalStarts) ? zone.animalStarts : null,
      anchors: anchors,
      anchorsById: anchorsById,
      slotLabel: zone.slotLabel || {},
      spriteOrder: order,
      sprites: sprites,
      animalMax: typeof zone.animalMax === "number" ? zone.animalMax : 12,
      snapRadius: isNum(zone.snapRadius) ? zone.snapRadius : 0.08,
      decorPoints: zone.decorPoints || [],
      isInPolygon: isIn
    };
    zoneMapCache[zone.id] = m;
    return m;
  }

  function fallbackInPolygon(point, polygon) {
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

  function mapForZone(zoneId) {
    if (isPen(zoneId)) return mapData();
    var zone = getZone(zoneId);
    if (!zone) return null;
    return buildZoneMap(zone);
  }

  function defOf(itemId, map) {
    var m = map || mapData();
    if (!m || !m.sprites) return null;
    return Object.prototype.hasOwnProperty.call(m.sprites, itemId) ? m.sprites[itemId] : null;
  }

  function anchorById(id, map) {
    var m = map || mapData();
    return (m && m.anchorsById && m.anchorsById[id]) || null;
  }

  function defCategory(def, itemId) {
    if (!def) return itemId;
    if (def.accepts) return def.accepts;
    if (def.category) return def.category;
    return itemId;
  }

  function anchorAccepts(a, itemId, def) {
    if (!a || !Array.isArray(a.accepts)) return false;
    if (a.accepts.indexOf(itemId) >= 0) return true;
    var cat = defCategory(def, itemId);
    return a.accepts.indexOf(cat) >= 0;
  }

  function compatibleAnchors(itemId, map) {
    var m = map || mapData();
    var def = defOf(itemId, m);
    return m.anchors.filter(function (a) { return anchorAccepts(a, itemId, def); });
  }

  function instanceId(itemId, index) {
    return String(itemId) + "#" + String(index);
  }

  function parseKey(key) {
    var m = /^(.+)#(\d+)$/.exec(String(key));
    if (!m) return null;
    return { itemId: m[1], index: parseInt(m[2], 10) };
  }

  function spriteRank(itemId, map) {
    var m = map || mapData();
    var order = (m && m.spriteOrder) || [];
    var idx = order.indexOf(itemId);
    return idx < 0 ? 999 : idx;
  }

  function keyIndex(key) {
    var p = parseKey(key);
    return p ? p.index : 0;
  }

  function compareInstances(a, b, map) {
    var ra = spriteRank(a.itemId, map), rb = spriteRank(b.itemId, map);
    if (ra !== rb) return ra - rb;
    var ia = keyIndex(a.instanceId), ib = keyIndex(b.instanceId);
    if (ia !== ib) return ia - ib;
    return String(a.instanceId) < String(b.instanceId) ? -1 : (String(a.instanceId) > String(b.instanceId) ? 1 : 0);
  }

  function ownedCount(state, itemId) {
    if (!state || !isPlainObject(state.owned)) return 0;
    var n = Number(state.owned[itemId]);
    if (!isNum(n) || n < 0) return 0;
    return Math.floor(n);
  }

  function footprintRadius(def) {
    if (!def) return DEFAULT_FOOTPRINT;
    var fp = def.footprint;
    if (isNum(fp) && fp > 0) return fp;
    if (isPlainObject(fp)) {
      var w = isNum(fp.w) ? fp.w : 0;
      var h = isNum(fp.h) ? fp.h : 0;
      var r = Math.max(w, h) / 2;
      if (r > 0) return r;
    }
    return DEFAULT_FOOTPRINT;
  }

  function itemRadius(item, map) {
    if (!item) return DEFAULT_FOOTPRINT;
    if (item.itemId) {
      var def = defOf(item.itemId, map);
      if (def) return footprintRadius(def);
    }
    if (isNum(item.footprint) && item.footprint > 0) return item.footprint;
    if (isPlainObject(item.footprint)) {
      var w = isNum(item.footprint.w) ? item.footprint.w : 0;
      var h = isNum(item.footprint.h) ? item.footprint.h : 0;
      if (Math.max(w, h) > 0) return Math.max(w, h) / 2;
    }
    return DEFAULT_FOOTPRINT;
  }

  function polygonBBox(poly) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    poly.forEach(function (p) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    });
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY };
  }

  function polygonCentroid(poly) {
    var sx = 0, sy = 0;
    poly.forEach(function (p) { sx += p[0]; sy += p[1]; });
    return { x: sx / poly.length, y: sy / poly.length };
  }

  function horizontalSpan(poly, y) {
    var xs = [];
    var n = poly.length;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var yi = poly[i][1], yj = poly[j][1];
      var xi = poly[i][0], xj = poly[j][0];
      if ((yi <= y && yj >= y) || (yj <= y && yi >= y)) {
        if (Math.abs(yj - yi) < 1e-12) {
          xs.push(xi);
          xs.push(xj);
        } else {
          var t = (y - yi) / (yj - yi);
          if (t >= -1e-9 && t <= 1 + 1e-9) xs.push(xi + (xj - xi) * t);
        }
      }
    }
    if (!xs.length) return null;
    return { left: Math.min.apply(null, xs), right: Math.max.apply(null, xs) };
  }

  function keepInsidePolygon(p, poly, map) {
    var m = map || mapData();
    if (m.isInPolygon(p, poly)) return;
    var c = polygonCentroid(poly);
    var lo = 0, hi = 1;
    for (var k = 0; k < 28; k++) {
      var mid = (lo + hi) / 2;
      var q = { x: p.x + (c.x - p.x) * mid, y: p.y + (c.y - p.y) * mid };
      if (m.isInPolygon(q, poly)) hi = mid; else lo = mid;
    }
    p.x = p.x + (c.x - p.x) * hi;
    p.y = p.y + (c.y - p.y) * hi;
  }

  function layoutAnimals(n, mapArg) {
    var m = mapArg || mapData();
    var poly = m.roamArea;
    n = Math.max(0, Math.floor(n || 0));
    if (n === 0) return [];
    var bbox = polygonBBox(poly);
    var margin = 0.05;
    var foot = m.sprites && m.sprites.sheep_romashka ? footprintRadius(m.sprites.sheep_romashka) : DEFAULT_FOOTPRINT;
    var minDist = foot * 2 + ANIMAL_MIN_GAP;
    var yMin = bbox.minY + margin, yMax = bbox.maxY - margin;
    var best = null;
    for (var R = 1; R <= n; R++) {
      var ys = [];
      for (var r = 0; r < R; r++) {
        ys.push(R === 1 ? (yMin + yMax) / 2 : yMin + (yMax - yMin) * r / (R - 1));
      }
      var caps = ys.map(function (y) {
        var span = horizontalSpan(poly, y);
        if (!span) return 0;
        var usable = (span.right - margin) - (span.left + margin);
        if (usable < -1e-9) return 0;
        return Math.floor(usable / minDist + 1e-9) + 1;
      });
      var sum = caps.reduce(function (a, b) { return a + b; }, 0);
      if (sum >= n || R >= 6) { best = { ys: ys, caps: caps }; break; }
    }
    if (!best) return [];
    var counts = best.caps.map(function () { return 0; });
    for (var k = 0; k < n; k++) {
      var pick = -1, bestRem = -1, bestCnt = Infinity;
      for (var i = 0; i < best.caps.length; i++) {
        var rem = best.caps[i] - counts[i];
        if (rem <= 0) continue;
        if (rem > bestRem || (rem === bestRem && counts[i] < bestCnt)) {
          pick = i; bestRem = rem; bestCnt = counts[i];
        }
      }
      if (pick < 0) {
        pick = 0;
        for (var j = 1; j < counts.length; j++) if (counts[j] < counts[pick]) pick = j;
      }
      counts[pick]++;
    }
    var pts = [];
    for (var ri = 0; ri < best.ys.length; ri++) {
      var cnt = counts[ri];
      if (!cnt) continue;
      var y = best.ys[ri];
      var span = horizontalSpan(poly, y);
      if (!span) continue;
      var xL = span.left + margin, xR = span.right - margin;
      for (var c = 0; c < cnt; c++) {
        var x = cnt === 1 ? (xL + xR) / 2 : xL + (xR - xL) * c / (cnt - 1);
        pts.push({ x: x, y: y });
      }
    }
    while (pts.length < n) {
      pts.push({ x: (bbox.minX + bbox.maxX) / 2, y: (bbox.minY + bbox.maxY) / 2 });
    }
    return pts.slice(0, n);
  }

  function isAnchorOccupiedByOther(state, anchorId, selfId, zoneId) {
    var zid = normalizeZoneId(zoneId);
    var store = state && state.placement && state.placement[zid];
    if (!isPlainObject(store)) return false;
    var m = mapForZone(zid);
    if (!m) return false;
    var ids = Object.keys(store);
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (id === selfId) continue;
      var rec = store[id];
      if (!isPlainObject(rec)) continue;
      if (rec.slotId !== anchorId) continue;
      if (!defOf(rec.itemId, m)) continue;
      return true;
    }
    return false;
  }

  // ======================= Загон (pen): прежний алгоритм =======================

  function syncPen(state) {
    if (!isPlainObject(state)) return null;
    if (!isPlainObject(state.placement)) state.placement = {};
    if (!isPlainObject(state.placement.pen)) state.placement.pen = {};
    if (!isPlainObject(state.owned)) state.owned = {};
    var pen = state.placement.pen;
    var m = mapData();
    var order = m.spriteOrder || Object.keys(m.sprites);
    var animalLeft = isNum(m.animalMax) ? m.animalMax : 12;

    var desired = [];
    order.forEach(function (itemId) {
      var def = defOf(itemId, m);
      if (!def) return;
      var cnt = ownedCount(state, itemId);
      if (def.kind === "animal") {
        var cap = Math.min(isNum(def.maxPerZone) ? def.maxPerZone : animalLeft, animalLeft);
        if (cap < 0) cap = 0;
        cnt = Math.min(cnt, cap);
        animalLeft -= cnt;
      } else if (def.kind === "anchor") {
        cnt = Math.min(cnt, compatibleAnchors(itemId, m).length);
      }
      for (var i = 1; i <= cnt; i++) {
        desired.push({ instanceId: instanceId(itemId, i), itemId: itemId, def: def, index: i });
      }
    });
    var desiredById = {};
    desired.forEach(function (d) { desiredById[d.instanceId] = true; });

    Object.keys(pen).forEach(function (key) {
      var rec = pen[key];
      var parsed = parseKey(key);
      var keyItem = parsed && defOf(parsed.itemId, m) ? parsed.itemId : null;
      var recItem = isPlainObject(rec) && defOf(rec.itemId, m) ? rec.itemId : null;
      if (keyItem || recItem) {
        if (!desiredById[key] || !keyItem) delete pen[key];
      }
    });

    var claimed = {};
    var animalExisting = [];
    var pending = [];
    desired.forEach(function (d) {
      var rec = pen[d.instanceId];
      var ok = false, x = 0, y = 0, slotId = null;
      if (isPlainObject(rec) && rec.itemId === d.itemId &&
          isNum(rec.x) && isNum(rec.y) && rec.x >= 0 && rec.x <= 1 && rec.y >= 0 && rec.y <= 1) {
        if (d.def.kind === "anchor") {
          var a = rec.slotId ? anchorById(rec.slotId, m) : null;
          if (a && anchorAccepts(a, d.itemId, d.def) && !claimed[a.id]) {
            ok = true; slotId = a.id; x = a.x; y = a.y;
          }
        } else if (d.def.kind === "animal") {
          if (m.isInPolygon({ x: rec.x, y: rec.y }, m.roamArea)) {
            ok = true; x = rec.x; y = rec.y;
          }
        } else {
          ok = true; x = rec.x; y = rec.y;
        }
      }
      if (ok) {
        pen[d.instanceId] = { itemId: d.itemId, x: x, y: y, slotId: slotId };
        if (slotId) claimed[slotId] = d.instanceId;
        if (d.def.kind === "animal") animalExisting.push({ x: x, y: y, r: footprintRadius(d.def) });
      } else {
        pending.push(d);
      }
    });

    pending.forEach(function (d) {
      if (d.def.kind !== "anchor") return;
      var free = compatibleAnchors(d.itemId, m).filter(function (a) { return !claimed[a.id]; })[0];
      if (free) {
        pen[d.instanceId] = { itemId: d.itemId, x: free.x, y: free.y, slotId: free.id };
        claimed[free.id] = d.instanceId;
      }
    });

    var pendingAnimals = pending.filter(function (d) { return d.def.kind === "animal"; });
    if (pendingAnimals.length) {
      var totalCap = isNum(m.animalMax) ? m.animalMax : 12;
      var layout = layoutAnimals(Math.max(totalCap, animalExisting.length + pendingAnimals.length), m);
      pendingAnimals.forEach(function (d) {
        var r = footprintRadius(d.def);
        var pos = null;
        if (!pos && d.def.start && m.isInPolygon(d.def.start, m.roamArea)) {
          var startClear = true;
          for (var se = 0; se < animalExisting.length; se++) {
            var sdx = d.def.start.x - animalExisting[se].x;
            var sdy = d.def.start.y - animalExisting[se].y;
            if (Math.sqrt(sdx * sdx + sdy * sdy) < animalExisting[se].r + r) { startClear = false; break; }
          }
          if (startClear) pos = { x: d.def.start.x, y: d.def.start.y };
        }
        if (!pos) {
          for (var k = 0; k < layout.length; k++) {
            var cand = layout[k];
            var clear = true;
            for (var e = 0; e < animalExisting.length; e++) {
              var dx = cand.x - animalExisting[e].x, dy = cand.y - animalExisting[e].y;
              if (Math.sqrt(dx * dx + dy * dy) < animalExisting[e].r + r) { clear = false; break; }
            }
            if (clear) { pos = { x: cand.x, y: cand.y }; break; }
          }
          if (!pos) {
            var best = null, bestGap = -Infinity;
            for (var k2 = 0; k2 < layout.length; k2++) {
              var c2 = layout[k2];
              var minGap = Infinity;
              for (var e2 = 0; e2 < animalExisting.length; e2++) {
                var dx2 = c2.x - animalExisting[e2].x, dy2 = c2.y - animalExisting[e2].y;
                var gap = Math.sqrt(dx2 * dx2 + dy2 * dy2) - animalExisting[e2].r - r;
                if (gap < minGap) minGap = gap;
              }
              if (minGap > bestGap) { bestGap = minGap; best = c2; }
            }
            pos = best ? { x: best.x, y: best.y } : { x: d.def.start.x, y: d.def.start.y };
          }
        }
        pen[d.instanceId] = { itemId: d.itemId, x: pos.x, y: pos.y, slotId: null };
        animalExisting.push({ x: pos.x, y: pos.y, r: r });
      });
    }

    pending.forEach(function (d) {
      if (d.def.kind === "anchor" || d.def.kind === "animal") return;
      var st = d.def.start || { x: 0.5, y: 0.5 };
      pen[d.instanceId] = {
        itemId: d.itemId,
        x: clamp01(st.x),
        y: clamp01(st.y),
        slotId: null
      };
    });

    return pen;
  }

  // ======================= Прочие зоны: мягкая синхронизация =======================

  function syncZone(state, zoneId) {
    if (!isPlainObject(state)) return null;
    if (!isPlainObject(state.placement)) state.placement = {};
    if (!isPlainObject(state.placement[zoneId])) state.placement[zoneId] = {};
    if (!isPlainObject(state.owned)) state.owned = {};
    var store = state.placement[zoneId];
    var zone = getZone(zoneId);
    if (!zone) return store;
    var zm = buildZoneMap(zone);
    if (!zm) return store;

    var desired = [];
    var order = zm.spriteOrder || Object.keys(zm.sprites);
    order.forEach(function (itemId) {
      var def = defOf(itemId, zm);
      if (!def) return;
      var cnt = ownedCount(state, itemId);
      for (var i = 1; i <= cnt; i++) {
        desired.push({ instanceId: instanceId(itemId, i), itemId: itemId, def: def, index: i });
      }
    });
    var desiredById = {};
    desired.forEach(function (d) { desiredById[d.instanceId] = true; });

    Object.keys(store).forEach(function (key) {
      var rec = store[key];
      var parsed = parseKey(key);
      var keyItem = parsed && defOf(parsed.itemId, zm) ? parsed.itemId : null;
      var recItem = isPlainObject(rec) && defOf(rec.itemId, zm) ? rec.itemId : null;
      if (keyItem || recItem) {
        if (!desiredById[key] || !keyItem) delete store[key];
      }
    });

    var claimed = {};
    var animalExisting = [];
    var pending = [];
    desired.forEach(function (d) {
      var rec = store[d.instanceId];
      var ok = false, x = 0, y = 0, slotId = null;
      if (isPlainObject(rec) && rec.itemId === d.itemId &&
          isNum(rec.x) && isNum(rec.y) && rec.x >= 0 && rec.x <= 1 && rec.y >= 0 && rec.y <= 1) {
        if (d.def.kind === "animal") {
          if (zm.isInPolygon({ x: rec.x, y: rec.y }, zm.roamArea)) { ok = true; x = rec.x; y = rec.y; }
        } else {
          var a = rec.slotId ? anchorById(rec.slotId, zm) : null;
          if (a && anchorAccepts(a, d.itemId, d.def) && !claimed[a.id]) {
            ok = true; slotId = a.id; x = a.x; y = a.y;
          } else if (!rec.slotId) {
            ok = true; x = rec.x; y = rec.y; slotId = null;
          }
        }
      }
      if (ok) {
        store[d.instanceId] = { itemId: d.itemId, x: x, y: y, slotId: slotId };
        if (slotId) claimed[slotId] = d.instanceId;
        if (d.def.kind === "animal") animalExisting.push({ x: x, y: y, r: footprintRadius(d.def) });
      } else {
        pending.push(d);
      }
    });

    var decorIdx = 0;
    var dpts = (zm.decorPoints && zm.decorPoints.length) ? zm.decorPoints : [{ x: 0.5, y: 0.5 }];
    pending.forEach(function (d) {
      if (d.def.kind === "animal") return;
      var compat = compatibleAnchors(d.itemId, zm);
      var free = null;
      for (var i = 0; i < compat.length; i++) {
        if (!claimed[compat[i].id]) { free = compat[i]; break; }
      }
      if (free) {
        store[d.instanceId] = { itemId: d.itemId, x: free.x, y: free.y, slotId: free.id };
        claimed[free.id] = d.instanceId;
      } else {
        var p = dpts[decorIdx % dpts.length];
        decorIdx++;
        store[d.instanceId] = { itemId: d.itemId, x: clamp01(p.x), y: clamp01(p.y), slotId: null };
      }
    });

    var pendingAnimals = pending.filter(function (d) { return d.def.kind === "animal"; });
    if (pendingAnimals.length) {
      var zoneStarts = Array.isArray(zm.animalStarts) ? zm.animalStarts : [];
      var startUsed = 0;
      var restAnimals = [];
      pendingAnimals.forEach(function (d) {
        var r = footprintRadius(d.def);
        while (startUsed < zoneStarts.length) {
          var sp = zoneStarts[startUsed++];
          var pt = { x: sp[0], y: sp[1] };
          if (!zm.isInPolygon(pt, zm.roamArea)) continue;
          var clear = true;
          for (var se0 = 0; se0 < animalExisting.length; se0++) {
            var sdx0 = pt.x - animalExisting[se0].x;
            var sdy0 = pt.y - animalExisting[se0].y;
            if (Math.sqrt(sdx0 * sdx0 + sdy0 * sdy0) < animalExisting[se0].r + r) { clear = false; break; }
          }
          if (!clear) continue;
          store[d.instanceId] = { itemId: d.itemId, x: pt.x, y: pt.y, slotId: null };
          animalExisting.push({ x: pt.x, y: pt.y, r: r });
          return;
        }
        restAnimals.push(d);
      });
      pendingAnimals = restAnimals;
    }
    if (pendingAnimals.length) {
      var layout = layoutAnimals(Math.max(pendingAnimals.length, animalExisting.length + pendingAnimals.length), zm);
      pendingAnimals.forEach(function (d, idx) {
        var r = footprintRadius(d.def);
        var pos = null;
        if (d.def.start && zm.isInPolygon(d.def.start, zm.roamArea)) {
          var startClear = true;
          for (var se = 0; se < animalExisting.length; se++) {
            var sdx = d.def.start.x - animalExisting[se].x;
            var sdy = d.def.start.y - animalExisting[se].y;
            if (Math.sqrt(sdx * sdx + sdy * sdy) < animalExisting[se].r + r) { startClear = false; break; }
          }
          if (startClear) pos = { x: d.def.start.x, y: d.def.start.y };
        }
        if (!pos) {
          for (var k = 0; k < layout.length; k++) {
            var cand = layout[k];
            var clear = true;
            for (var e = 0; e < animalExisting.length; e++) {
              var dx = cand.x - animalExisting[e].x, dy = cand.y - animalExisting[e].y;
              if (Math.sqrt(dx * dx + dy * dy) < animalExisting[e].r + r) { clear = false; break; }
            }
            if (clear) { pos = { x: cand.x, y: cand.y }; break; }
          }
          if (!pos) {
            var best = null, bestGap = -Infinity;
            for (var k2 = 0; k2 < layout.length; k2++) {
              var c2 = layout[k2];
              var minGap = Infinity;
              for (var e2 = 0; e2 < animalExisting.length; e2++) {
                var dx2 = c2.x - animalExisting[e2].x, dy2 = c2.y - animalExisting[e2].y;
                var gap = Math.sqrt(dx2 * dx2 + dy2 * dy2) - animalExisting[e2].r - r;
                if (gap < minGap) minGap = gap;
              }
              if (minGap > bestGap) { bestGap = minGap; best = c2; }
            }
            pos = best ? { x: best.x, y: best.y } : (layout[idx] || { x: polygonCentroid(zm.roamArea).x, y: polygonCentroid(zm.roamArea).y });
          }
        }
        store[d.instanceId] = { itemId: d.itemId, x: clamp01(pos.x), y: clamp01(pos.y), slotId: null };
        animalExisting.push({ x: pos.x, y: pos.y, r: r });
      });
    }

    return store;
  }

  function sync(state, zoneId) {
    var zid = normalizeZoneId(zoneId);
    if (zid !== "pen") return syncZone(state, zid);
    return syncPen(state);
  }

  // ======================= getInstances =======================

  function getInstances(state, zoneId) {
    var zid = normalizeZoneId(zoneId);
    var store = state && state.placement && state.placement[zid];
    if (!isPlainObject(store)) return [];
    var m = mapForZone(zid);
    if (!m) return [];
    var list = [];
    Object.keys(store).forEach(function (id) {
      var rec = store[id];
      if (!isPlainObject(rec)) return;
      var def = defOf(rec.itemId, m);
      if (!def) return;
      if (!isNum(rec.x) || !isNum(rec.y)) return;
      list.push({
        instanceId: id,
        itemId: rec.itemId,
        kind: def.kind,
        x: clamp01(rec.x),
        y: clamp01(rec.y),
        slotId: rec.slotId == null ? null : rec.slotId
      });
    });
    list.sort(function (a, b) { return compareInstances(a, b, m); });
    return list;
  }

  // ======================= canPlace / move =======================

  function canPlacePen(state, id, x, y) {
    var pen = state && state.placement && state.placement.pen;
    var rec = isPlainObject(pen) ? pen[id] : null;
    if (!isPlainObject(rec)) {
      return { ok: false, reason: "not_found", message: "Предмет не найден" };
    }
    var m = mapData();
    var def = defOf(rec.itemId, m);
    if (!def) {
      return { ok: false, reason: "not_found", message: "Неизвестный предмет" };
    }
    if (!isNum(x) || !isNum(y)) {
      return { ok: false, reason: "invalid", message: "Неверная позиция" };
    }
    if (x < 0 || x > 1 || y < 0 || y > 1) {
      return { ok: false, reason: "bounds", message: "Это за пределами загона" };
    }
    if (def.kind === "animal") {
      if (!m.isInPolygon({ x: x, y: y }, m.roamArea)) {
        return { ok: false, reason: "outside_roam", message: "Сюда зверята не дойдут — поставь на лужок" };
      }
      return { ok: true, slotId: null, snapped: false, x: x, y: y };
    }
    if (def.kind === "anchor") {
      var radius = isNum(m.snapRadius) ? m.snapRadius : 0.08;
      var compat = compatibleAnchors(rec.itemId, m);
      var bestFree = null, bestFreeD = Infinity;
      var bestOcc = null, bestOccD = Infinity;
      compat.forEach(function (a) {
        var dx = a.x - x, dy = a.y - y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d > radius + 1e-9) return;
        if (isAnchorOccupiedByOther(state, a.id, id, "pen")) {
          if (d < bestOccD) { bestOccD = d; bestOcc = a; }
        } else if (d < bestFreeD) {
          bestFreeD = d; bestFree = a;
        }
      });
      if (bestFree) {
        return { ok: true, slotId: bestFree.id, snapped: true, x: bestFree.x, y: bestFree.y };
      }
      if (bestOcc) {
        return { ok: false, reason: "anchor_occupied", message: "Это место уже занято" };
      }
      return { ok: false, reason: "too_far", message: "Здесь не поместится — выбери подсвеченное место" };
    }
    return { ok: true, slotId: null, snapped: false, x: x, y: y };
  }

  function canPlaceZone(state, zoneId, id, x, y) {
    var store = state && state.placement && state.placement[zoneId];
    var rec = isPlainObject(store) ? store[id] : null;
    if (!isPlainObject(rec)) {
      return { ok: false, reason: "not_found", message: "Предмет не найден" };
    }
    var m = mapForZone(zoneId);
    var def = m ? defOf(rec.itemId, m) : null;
    if (!def) {
      return { ok: false, reason: "not_found", message: "Неизвестный предмет" };
    }
    if (!isNum(x) || !isNum(y)) {
      return { ok: false, reason: "invalid", message: "Неверная позиция" };
    }
    if (x < 0 || x > 1 || y < 0 || y > 1) {
      return { ok: false, reason: "bounds", message: "Это за пределами зоны" };
    }
    if (def.kind === "animal") {
      if (!m.isInPolygon({ x: x, y: y }, m.roamArea)) {
        return { ok: false, reason: "outside_roam", message: "Сюда зверята не дойдут — выбери площадку" };
      }
      return { ok: true, slotId: null, snapped: false, x: x, y: y };
    }
    // мягкое притяжение к свободному совместимому якорю; иначе — свободная точка в зоне
    var radius = isNum(m.snapRadius) ? m.snapRadius : 0.08;
    var compat = compatibleAnchors(rec.itemId, m);
    var bestFree = null, bestFreeD = Infinity;
    compat.forEach(function (a) {
      var dx = a.x - x, dy = a.y - y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d > radius + 1e-9) return;
      if (!isAnchorOccupiedByOther(state, a.id, id, zoneId) && d < bestFreeD) {
        bestFreeD = d; bestFree = a;
      }
    });
    if (bestFree) {
      return { ok: true, slotId: bestFree.id, snapped: true, x: bestFree.x, y: bestFree.y };
    }
    return { ok: true, slotId: null, snapped: false, x: x, y: y };
  }

  function canPlace(state, id, x, y, zoneId) {
    var zid = normalizeZoneId(zoneId);
    if (zid === "pen") return canPlacePen(state, id, x, y);
    return canPlaceZone(state, zid, id, x, y);
  }

  function move(state, id, x, y, zoneId) {
    var zid = normalizeZoneId(zoneId);
    var res = canPlace(state, id, x, y, zid);
    if (!res.ok) return res;
    if (!isPlainObject(state.placement)) state.placement = {};
    if (!isPlainObject(state.placement[zid])) state.placement[zid] = {};
    var rec = state.placement[zid][id];
    if (!isPlainObject(rec)) return { ok: false, reason: "not_found", message: "Предмет не найден" };
    rec.x = res.x;
    rec.y = res.y;
    rec.slotId = res.slotId == null ? null : res.slotId;
    return res;
  }

  function separateAnimals(list, zoneId) {
    if (!Array.isArray(list)) return [];
    var m = mapForZone(zoneId);
    if (!m) m = mapData();
    var poly = m.roamArea;
    var pts = list.map(function (it) {
      return {
        x: isNum(it && it.x) ? it.x : 0.5,
        y: isNum(it && it.y) ? it.y : 0.5,
        r: itemRadius(it, m)
      };
    });
    for (var iter = 0; iter < 48; iter++) {
      var moved = false;
      for (var i = 0; i < pts.length; i++) {
        for (var j = i + 1; j < pts.length; j++) {
          var dx = pts[j].x - pts[i].x;
          var dy = pts[j].y - pts[i].y;
          var minD = pts[i].r + pts[j].r;
          var d2 = dx * dx + dy * dy;
          if (d2 >= minD * minD - 1e-12) continue;
          var d = Math.sqrt(d2);
          var nx, ny;
          if (d < 1e-9) {
            var ang = ((i + 1) * 2.399963 + (j + 1) * 1.1) % (Math.PI * 2);
            nx = Math.cos(ang);
            ny = Math.sin(ang);
            d = 0;
          } else {
            nx = dx / d;
            ny = dy / d;
          }
          var push = (minD - d) / 2 + 0.0002;
          pts[i].x -= nx * push;
          pts[i].y -= ny * push;
          pts[j].x += nx * push;
          pts[j].y += ny * push;
          moved = true;
        }
      }
      pts.forEach(function (p) { keepInsidePolygon(p, poly, m); });
      if (!moved) break;
    }
    return list.map(function (it, k) {
      var out = {};
      if (it && typeof it === "object") {
        Object.keys(it).forEach(function (key) { out[key] = it[key]; });
      }
      out.x = clamp01(pts[k].x);
      out.y = clamp01(pts[k].y);
      return out;
    });
  }

  function autoArrangePen(state) {
    sync(state);
    var pen = state.placement.pen;
    var m = mapData();
    var insts = getInstances(state);
    var claimed = {};

    insts.forEach(function (inst) {
      if (inst.kind !== "anchor") return;
      var def = defOf(inst.itemId, m);
      if (!def || def.accepts == null) return;
      var free = m.anchors.filter(function (a) {
        return a.accepts.indexOf(def.accepts) >= 0 && !claimed[a.id];
      })[0];
      if (free) {
        var rec = pen[inst.instanceId];
        rec.x = free.x;
        rec.y = free.y;
        rec.slotId = free.id;
        claimed[free.id] = inst.instanceId;
      }
    });

    var animals = insts.filter(function (inst) { return inst.kind === "animal"; });
    if (animals.length === 1) {
      var only = animals[0];
      var def = defOf(only.itemId, m);
      if (def && def.start && m.isInPolygon(def.start, m.roamArea)) {
        pen[only.instanceId].x = def.start.x;
        pen[only.instanceId].y = def.start.y;
        pen[only.instanceId].slotId = null;
      }
    } else if (animals.length > 1) {
      var layout = layoutAnimals(animals.length, m);
      var proposed = animals.map(function (inst, k) {
        return {
          instanceId: inst.instanceId,
          itemId: inst.itemId,
          x: layout[k].x,
          y: layout[k].y
        };
      });
      var separated = separateAnimals(proposed, "pen");
      animals.forEach(function (inst, k) {
        var p = { x: separated[k].x, y: separated[k].y };
        if (!m.isInPolygon(p, m.roamArea)) keepInsidePolygon(p, m.roamArea, m);
        var rec = pen[inst.instanceId];
        rec.x = clamp01(p.x);
        rec.y = clamp01(p.y);
        rec.slotId = null;
      });
    }
    return state.placement.pen;
  }

  function autoArrangeZone(state, zoneId) {
    var store = syncZone(state, zoneId);
    var m = mapForZone(zoneId);
    if (!m) return store;
    var insts = getInstances(state, zoneId);
    var claimed = {};
    var dpts = (m.decorPoints && m.decorPoints.length) ? m.decorPoints : [{ x: 0.5, y: 0.5 }];
    var decorIdx = 0;
    insts.forEach(function (inst) {
      if (inst.kind === "animal") return;
      var def = defOf(inst.itemId, m);
      var compat = compatibleAnchors(inst.itemId, m);
      var free = null;
      for (var i = 0; i < compat.length; i++) {
        if (!claimed[compat[i].id]) { free = compat[i]; break; }
      }
      var rec = store[inst.instanceId];
      if (!rec) return;
      if (free) {
        rec.x = free.x;
        rec.y = free.y;
        rec.slotId = free.id;
        claimed[free.id] = inst.instanceId;
      } else {
        var p = dpts[decorIdx % dpts.length];
        decorIdx++;
        rec.x = clamp01(p.x);
        rec.y = clamp01(p.y);
        rec.slotId = null;
      }
    });
    var animals = insts.filter(function (inst) { return inst.kind === "animal"; });
    if (animals.length) {
      var layout = layoutAnimals(animals.length, m);
      animals.forEach(function (inst, k) {
        var p = { x: layout[k].x, y: layout[k].y };
        if (!m.isInPolygon(p, m.roamArea)) keepInsidePolygon(p, m.roamArea, m);
        var rec = store[inst.instanceId];
        if (!rec) return;
        rec.x = clamp01(p.x);
        rec.y = clamp01(p.y);
        rec.slotId = null;
      });
    }
    return store;
  }

  function autoArrange(state, zoneId) {
    var zid = normalizeZoneId(zoneId);
    if (zid !== "pen") return autoArrangeZone(state, zid);
    return autoArrangePen(state);
  }

  function snapshot(state, zoneId) {
    var zid = normalizeZoneId(zoneId);
    var store = state && state.placement && state.placement[zid];
    var out = {};
    if (!isPlainObject(store)) {
      if (zid === "pen") { out.pen = {}; return out; }
      out[zid] = {};
      return out;
    }
    var items = {};
    Object.keys(store).sort().forEach(function (id) {
      var rec = store[id];
      if (!isPlainObject(rec)) return;
      items[id] = {
        itemId: rec.itemId,
        x: rec.x,
        y: rec.y,
        slotId: rec.slotId == null ? null : rec.slotId
      };
    });
    if (zid === "pen") { out.pen = items; return out; }
    out[zid] = items;
    return out;
  }

  function restorePen(state, snap) {
    sync(state);
    if (!isPlainObject(snap) || !isPlainObject(snap.pen)) return state.placement.pen;
    var pen = state.placement.pen;
    var m = mapData();
    var ids = Object.keys(pen);

    ids.forEach(function (id) {
      var s = snap.pen[id];
      var rec = pen[id];
      if (!isPlainObject(s) || !isPlainObject(rec)) return;
      if (s.itemId !== rec.itemId) return;
      var def = defOf(rec.itemId, m);
      if (def && def.kind === "anchor") rec.slotId = null;
    });

    ids.forEach(function (id) {
      var s = snap.pen[id];
      var rec = pen[id];
      if (!isPlainObject(s) || !isPlainObject(rec)) return;
      if (s.itemId !== rec.itemId) return;
      if (!isNum(s.x) || !isNum(s.y) || s.x < 0 || s.x > 1 || s.y < 0 || s.y > 1) return;
      var def = defOf(rec.itemId, m);
      if (!def) return;
      if (def.kind === "animal") {
        if (m.isInPolygon({ x: s.x, y: s.y }, m.roamArea)) {
          rec.x = s.x;
          rec.y = s.y;
          rec.slotId = null;
        }
      } else if (def.kind === "anchor") {
        var a = s.slotId ? anchorById(s.slotId, m) : null;
        if (a && anchorAccepts(a, s.itemId, def) && !isAnchorOccupiedByOther(state, a.id, id, "pen")) {
          rec.x = a.x;
          rec.y = a.y;
          rec.slotId = a.id;
        }
      } else {
        rec.x = s.x;
        rec.y = s.y;
        rec.slotId = null;
      }
    });

    sync(state);
    return state.placement.pen;
  }

  function restoreZone(state, zoneId, snap) {
    var store = syncZone(state, zoneId);
    if (!isPlainObject(snap) || !isPlainObject(snap[zoneId])) return store;
    var m = mapForZone(zoneId);
    if (!m) return store;
    var sItems = snap[zoneId];
    Object.keys(store).forEach(function (id) {
      var s = sItems[id];
      var rec = store[id];
      if (!isPlainObject(s) || !isPlainObject(rec)) return;
      if (s.itemId !== rec.itemId) return;
      if (!isNum(s.x) || !isNum(s.y) || s.x < 0 || s.x > 1 || s.y < 0 || s.y > 1) return;
      var def = defOf(rec.itemId, m);
      if (!def) return;
      if (def.kind === "animal") {
        if (m.isInPolygon({ x: s.x, y: s.y }, m.roamArea)) {
          rec.x = s.x;
          rec.y = s.y;
          rec.slotId = null;
        }
      } else {
        var a = s.slotId ? anchorById(s.slotId, m) : null;
        if (a && anchorAccepts(a, s.itemId, def) && !isAnchorOccupiedByOther(state, a.id, id, zoneId)) {
          rec.x = a.x;
          rec.y = a.y;
          rec.slotId = a.id;
        } else {
          rec.x = s.x;
          rec.y = s.y;
          rec.slotId = null;
        }
      }
    });
    syncZone(state, zoneId);
    return state.placement[zoneId];
  }

  function restore(state, snap, zoneId) {
    if (!isPlainObject(state)) return null;
    var zid = normalizeZoneId(zoneId);
    if (zid !== "pen") return restoreZone(state, zid, snap);
    return restorePen(state, snap);
  }

  F.Farm.Placement = {
    instanceId: instanceId,
    sync: sync,
    getInstances: getInstances,
    canPlace: canPlace,
    move: move,
    autoArrange: autoArrange,
    snapshot: snapshot,
    restore: restore,
    separateAnimals: separateAnimals,
    _layoutAnimals: layoutAnimals,
    _getZoneMap: mapForZone
  };
})(window.Ferma = window.Ferma || {});
