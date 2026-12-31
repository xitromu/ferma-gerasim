(function (F) {
  "use strict";

  var KEY = "ferma_gerasim_save_v1";
  var BACKUP_KEY = "ferma_gerasim_save_v1_backup";
  var SCHEMA_VERSION = 1;
  var CONTENT_VERSION = "m1-1";
  var MAX_IMPORT_BYTES = 2 * 1024 * 1024;
  var BASE_ZONES = ["home", "pen", "well"];
  var DANGER_KEYS = { "__proto__": 1, "constructor": 1, "prototype": 1 };
  var EVENT_TYPES = { "first": 1, "walk": 1, "gift": 1, "buy": 1 };
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var ID_RE = /^[a-z][a-z0-9]*-\d{1,3}$/i;
  var TOP_KEYS = ["schemaVersion", "contentVersion", "updatedAt", "coins", "ledger",
    "completed", "prizes", "medals", "unlockedZones", "owned", "placement", "series",
    "daily", "settings", "diagnostics", "care", "pendingCoins", "mascotFacing"];
  var EVENT_KEYS = ["id", "type", "amount", "ts", "date", "exerciseId", "section", "itemId", "firstTry", "txId"];
  var COMPLETED_KEYS = ["firstTry", "attempts", "completedAt"];
  var PLACEMENT_ENTRY_KEYS = ["itemId", "x", "y", "slotId"];
  var SERIES_KEYS = ["sectionId", "ids", "index", "attempts", "currentParams", "seed", "rewarded"];
  var DAILY_KEYS = ["giftDate", "giftAmount", "walkDate", "walkEarned"];
  var SETTINGS_KEYS = ["sound", "voice", "reducedMotion", "noDanger"];
  var CARE_KEYS = ["feedings", "stage", "cards", "accessory", "lastFedAt"];
  var PENDING_KEYS = ["id", "exerciseId", "section", "amount", "firstTry", "isRepeat", "createdAt", "parts"];
  var PENDING_PART_KEYS = ["id", "exerciseId", "section", "amount", "firstTry", "isRepeat", "createdAt"];
  var PENDING_ID_RE = /^pc:[a-z][a-z0-9]*-\d{1,3}:(first|walk:\d+)(?::\d+)?$/i;
  var PENDING_PIECE_RE = /^pc:([a-z][a-z0-9]*-\d{1,3}):(first|walk:(\d+))(?::(\d+))?$/i;
  var FIRST_LEDGER_RE = /^first:([a-z][a-z0-9]*-\d{1,3})(?:#(\d+))?$/i;
  var WALK_LEDGER_RE = /^walk:([a-z][a-z0-9]*-\d{1,3}):(\d+)(?:#(\d+))?$/i;
  // M10: масштаб ×10 и кусочки награды 1/2/5/10 (не больше 6 кусочков на награду).
  var GIFT_MAX = 50;
  var WALK_DAILY_MAX = 100;
  var FIRST_MAX = 20;
  var FIRST_OTHER_MAX = 10;
  var REPEAT_REWARD_MAX = 10;
  var SECTION_MAX = 500;
  var COURSE_MAX = 4500;
  var MAX_PIECES = 6;
  var MAX_PARTS = 50;
  var PIECE_DENOM = { 1: 1, 2: 1, 5: 1, 10: 1 };
  var PENDING_MAX_COUNT = 1000;
  var CARE_ID_RE = /^[a-z][a-z0-9_]{0,63}$/;
  var CARE_MAX_COUNT = 100000;
  var CARE_MAX_TIME = 9999999999999;

  var memStore = {};
  var memAdapter = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(memStore, k) ? memStore[k] : null; },
    setItem: function (k, v) { memStore[k] = String(v); },
    removeItem: function (k) { delete memStore[k]; }
  };

  function getStore() {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        var ls = window.localStorage;
        var probe = "__ferma_probe__";
        ls.setItem(probe, "1");
        ls.removeItem(probe);
        return ls;
      }
    } catch (e) { /* localStorage недоступен — работаем в памяти */ }
    return memAdapter;
  }

  function safeGet(key) {
    try {
      var v = getStore().getItem(key);
      return v == null ? "" : String(v);
    } catch (e) { return ""; }
  }

  function safeSet(key, value) {
    try {
      getStore().setItem(key, value);
      return true;
    } catch (e) { return false; }
  }

  function safeRemove(key) {
    try { getStore().removeItem(key); return true; } catch (e) { return false; }
  }

  function isPlainObject(v) {
    return !!v && typeof v === "object" && !Array.isArray(v);
  }

  function isFiniteNumber(v) {
    return typeof v === "number" && isFinite(v);
  }

  function isInt(v) {
    return isFiniteNumber(v) && Math.floor(v) === v;
  }

  function isDangerKey(k) {
    return DANGER_KEYS[k] === 1;
  }

  function contentSections() {
    var C = F.Content;
    if (C && Array.isArray(C.sections) && C.sections.length) return C.sections;
    return null;
  }

  function sectionInfoMap() {
    var list = contentSections();
    if (!list) return null;
    var map = {};
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (s && typeof s.id === "string" && s.id) map[s.id] = s;
    }
    return map;
  }

  function contentHasExercises() {
    var C = F.Content;
    if (!C) return false;
    if (Array.isArray(C.abExercises) && C.abExercises.length > 0) return true;
    if (C._exercisesById && typeof C._exercisesById === "object") {
      for (var k in C._exercisesById) {
        if (Object.prototype.hasOwnProperty.call(C._exercisesById, k)) return true;
      }
    }
    if (C.abById && typeof C.abById === "object") {
      for (var j in C.abById) {
        if (Object.prototype.hasOwnProperty.call(C.abById, j)) return true;
      }
    }
    return false;
  }

  function isKnownExerciseId(id) {
    if (typeof id !== "string" || !ID_RE.test(id)) return false;
    var m = id.match(/^([a-z][a-z0-9]*)-(\d{1,3})$/i);
    if (!m) return false;
    var sections = sectionInfoMap();
    if (sections) {
      var meta = sections[m[1]];
      if (!meta) return false;
      var levels = (typeof meta.levelsCount === "number" && meta.levelsCount > 0) ? meta.levelsCount : 25;
      var num = parseInt(m[2], 10);
      if (!(num >= 1 && num <= levels)) return false;
    }
    if (contentHasExercises()) {
      var C = F.Content;
      if (!C || typeof C.getExercise !== "function") return false;
      if (!C.getExercise(id)) return false;
    }
    return true;
  }

  function allowedZoneMap() {
    var sections = contentSections();
    if (!sections) return null;
    var map = { home: 1, pen: 1, well: 1 };
    for (var i = 0; i < sections.length; i++) {
      var s = sections[i];
      if (!s) continue;
      if (Array.isArray(s.opensZones)) {
        for (var j = 0; j < s.opensZones.length; j++) {
          if (typeof s.opensZones[j] === "string" && s.opensZones[j]) map[s.opensZones[j]] = 1;
        }
      }
      if (s.prize && typeof s.prize.zone === "string" && s.prize.zone) map[s.prize.zone] = 1;
    }
    var C = F.Content;
    if (C && C.catalog && Array.isArray(C.catalog.zones)) {
      for (var k = 0; k < C.catalog.zones.length; k++) {
        var z = C.catalog.zones[k];
        if (z && typeof z.id === "string" && z.id) map[z.id] = 1;
      }
    }
    return map;
  }

  function allowedPrizeMap() {
    var sections = contentSections();
    if (!sections) return null;
    var map = {};
    for (var i = 0; i < sections.length; i++) {
      var s = sections[i];
      if (s && s.prize && typeof s.prize.id === "string" && s.prize.id) map[s.prize.id] = 1;
    }
    return map;
  }

  function toMs(now) {
    if (now == null) return Date.now();
    if (now instanceof Date) return now.getTime();
    if (typeof now === "number" && isFinite(now)) return now;
    if (typeof now === "string") {
      var d = new Date(now);
      if (!isNaN(d.getTime())) return d.getTime();
    }
    return Date.now();
  }

  function dateOf(ts) {
    if (F.Util && typeof F.Util.localDate === "function") return F.Util.localDate(ts);
    return "";
  }

  function defaultState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      contentVersion: CONTENT_VERSION,
      updatedAt: 0,
      coins: 0,
      ledger: [],
      completed: {},
      prizes: [],
      medals: [],
      unlockedZones: ["home", "pen", "well"],
      owned: { "sheep_romashka": 1, "feeder": 0, "drinker": 0 },
      placement: { pen: {} },
      series: null,
      daily: { giftDate: "", giftAmount: 0, walkDate: "", walkEarned: 0 },
      settings: { sound: true, voice: true, reducedMotion: false, noDanger: false },
      diagnostics: [],
      care: {},
      pendingCoins: [],
      mascotFacing: {}
    };
  }

  function sanitizeEvent(ev) {
    if (!isPlainObject(ev)) return null;
    if (typeof ev.id !== "string" || !ev.id) return null;
    if (typeof ev.type !== "string" || !EVENT_TYPES[ev.type]) return null;
    if (!isFiniteNumber(ev.amount)) return null;
    var ts = isFiniteNumber(ev.ts) ? ev.ts : 0;
    var out = {
      id: ev.id,
      type: ev.type,
      amount: ev.amount,
      ts: ts,
      date: (typeof ev.date === "string" && DATE_RE.test(ev.date)) ? ev.date : dateOf(ts)
    };
    if (typeof ev.exerciseId === "string") out.exerciseId = ev.exerciseId;
    if (typeof ev.section === "string") out.section = ev.section;
    if (typeof ev.itemId === "string") out.itemId = ev.itemId;
    if (typeof ev.firstTry === "boolean") out.firstTry = ev.firstTry;
    if (ev.type === "buy" && typeof ev.txId === "string" && ev.txId) out.txId = ev.txId;
    return out;
  }

  // M9-3: медали рубежей «<sectionId>:<level>» (level 1..4 — за 5/10/15/20 заданий раздела).
  // Строгий формат, только известные разделы, дубликаты и мусор отбрасываются.
  var MEDAL_RE = /^([a-z][a-z0-9]*):([1-4])$/;

  function sanitizeMedals(list) {
    var out = [];
    if (!Array.isArray(list)) return out;
    var sections = sectionInfoMap();
    for (var i = 0; i < list.length; i++) {
      var id = list[i];
      if (typeof id !== "string") continue;
      var m = MEDAL_RE.exec(id);
      if (!m) continue;
      if (sections && !sections[m[1]]) continue;
      if (out.indexOf(id) === -1) out.push(id);
    }
    return out;
  }

  function sanitizeMascotFacing(mf) {
    var out = {};
    if (!isPlainObject(mf)) return out;
    for (var k in mf) {
      if (!Object.prototype.hasOwnProperty.call(mf, k)) continue;
      if (isDangerKey(k) || typeof k !== "string" || !k || k.length > 32) continue;
      var v = mf[k];
      if (v === "left" || v === "right") out[k] = v;
    }
    return out;
  }

  function sanitizeCare(care) {
    var out = {};
    if (!isPlainObject(care)) return out;
    for (var id in care) {
      if (!Object.prototype.hasOwnProperty.call(care, id)) continue;
      if (isDangerKey(id) || typeof id !== "string" || !CARE_ID_RE.test(id)) continue;
      var e = care[id];
      if (!isPlainObject(e)) continue;
      var feedings = isFiniteNumber(e.feedings) && e.feedings >= 0 ? Math.min(CARE_MAX_COUNT, Math.floor(e.feedings)) : 0;
      var stage = isFiniteNumber(e.stage) ? Math.max(0, Math.min(2, Math.floor(e.stage))) : 0;
      var cards = isFiniteNumber(e.cards) && e.cards >= 0 ? Math.min(CARE_MAX_COUNT, Math.floor(e.cards)) : 0;
      var accessory = (typeof e.accessory === "string" && CARE_ID_RE.test(e.accessory)) ? e.accessory : null;
      var lastFedAt = isFiniteNumber(e.lastFedAt) && e.lastFedAt >= 0 ? Math.min(CARE_MAX_TIME, e.lastFedAt) : 0;
      out[id] = {
        feedings: feedings,
        stage: stage,
        cards: cards,
        accessory: accessory,
        lastFedAt: lastFedAt
      };
    }
    return out;
  }

  function sanitizeSeries(s) {
    if (!isPlainObject(s)) return null;
    if (typeof s.sectionId !== "string" || !s.sectionId) return null;
    var sections = sectionInfoMap();
    if (sections && !sections[s.sectionId]) return null;
    if (!Array.isArray(s.ids)) return null;
    var ids = [];
    for (var i = 0; i < s.ids.length; i++) {
      if (typeof s.ids[i] !== "string" || ids.indexOf(s.ids[i]) !== -1) continue;
      if (!isKnownExerciseId(s.ids[i])) continue;
      ids.push(s.ids[i]);
    }
    var index = isInt(s.index) ? s.index : 0;
    if (index < 0) index = 0;
    if (index > ids.length) index = ids.length;
    var attempts = isInt(s.attempts) && s.attempts >= 0 ? s.attempts : 0;
    var rewarded = [];
    if (Array.isArray(s.rewarded)) {
      for (var j = 0; j < s.rewarded.length; j++) {
        var rid = s.rewarded[j];
        if (typeof rid === "string" && ids.indexOf(rid) !== -1 && rewarded.indexOf(rid) === -1) rewarded.push(rid);
      }
    }
    var seed = (typeof s.seed === "number" || typeof s.seed === "string") ? s.seed : 0;
    return {
      sectionId: s.sectionId,
      ids: ids,
      index: index,
      attempts: attempts,
      currentParams: isPlainObject(s.currentParams) ? F.Util.deepClone(s.currentParams) : null,
      seed: seed,
      rewarded: rewarded
    };
  }

  function sanitizePendingList(list, ledger) {
    if (!Array.isArray(list)) return [];
    var ctx = {
      seenLedger: {},
      seenId: {},
      seenEv: {},
      firstBySection: {},
      firstTotal: 0,
      walkByDate: {},
      groups: {}
    };
    function groupAdd(base, kind, firstTry, piece, amount) {
      var g = ctx.groups[base];
      if (!g) {
        g = ctx.groups[base] = { kind: kind, firstTry: firstTry, sum: 0, pieces: {}, hasLegacy: false, hasPiece: false };
      }
      if (g.kind !== kind) return false;
      if (kind === "first" && g.firstTry !== firstTry) return false;
      if (piece != null) {
        if (g.pieces[piece] || g.hasLegacy) return false;
      } else if (g.hasLegacy || g.hasPiece) {
        return false;
      }
      var cap = kind === "walk" ? REPEAT_REWARD_MAX : (g.firstTry ? FIRST_MAX : FIRST_OTHER_MAX);
      if (g.sum + amount > cap) return false;
      g.sum += amount;
      if (piece != null) {
        g.pieces[piece] = true;
        g.hasPiece = true;
      } else {
        g.hasLegacy = true;
      }
      return true;
    }
    for (var li = 0; li < ledger.length; li++) {
      var lev = ledger[li];
      if (!lev || typeof lev.id !== "string") continue;
      ctx.seenLedger[lev.id] = true;
      var lamt = Number(lev.amount);
      if (!isFinite(lamt)) lamt = 0;
      if (lev.type === "first") {
        var lsec = (typeof lev.section === "string" && lev.section) ? lev.section : String(lev.exerciseId || "").split("-")[0];
        ctx.firstBySection[lsec] = (ctx.firstBySection[lsec] || 0) + lamt;
        ctx.firstTotal += lamt;
        var lfm = FIRST_LEDGER_RE.exec(lev.id);
        if (lfm) {
          var lfp = lfm[2] != null ? parseInt(lfm[2], 10) : null;
          groupAdd("first:" + lfm[1], "first", lev.firstTry === true, lfp, lamt);
        }
      } else if (lev.type === "walk") {
        var ldate = (typeof lev.date === "string" && lev.date) ? lev.date : dateOf(lev.ts || 0);
        ctx.walkByDate[ldate] = (ctx.walkByDate[ldate] || 0) + lamt;
        var lwm = WALK_LEDGER_RE.exec(lev.id);
        if (lwm) {
          var lwp = lwm[3] != null ? parseInt(lwm[3], 10) : null;
          groupAdd("walk:" + lwm[1] + ":" + lwm[2], "walk", true, lwp, lamt);
        }
      }
    }
    function takePart(pc) {
      if (!isPlainObject(pc)) return null;
      if (typeof pc.id !== "string" || !pc.id) return null;
      var info = PENDING_PIECE_RE.exec(pc.id);
      if (!info) return null;
      var piece = info[4] != null ? parseInt(info[4], 10) : null;
      if (piece != null && (piece < 1 || piece > MAX_PIECES)) return null;
      if (ctx.seenId[pc.id]) return null;
      if (typeof pc.exerciseId !== "string" || !pc.exerciseId || !isKnownExerciseId(pc.exerciseId)) return null;
      if (info[1] !== pc.exerciseId) return null;
      var section = pc.exerciseId.split("-")[0];
      if (typeof pc.section === "string" && pc.section && pc.section !== section) return null;
      if (typeof pc.isRepeat !== "boolean" || typeof pc.firstTry !== "boolean") return null;
      var isRepeat = info[2] !== "first";
      if (pc.isRepeat !== isRepeat) return null;
      if (!isFiniteNumber(pc.createdAt) || pc.createdAt < 0) return null;
      var createdAt = Math.floor(pc.createdAt);
      if (isRepeat && info[3] != null && parseInt(info[3], 10) !== createdAt) return null;
      if (!isFiniteNumber(pc.amount) || Math.floor(pc.amount) !== pc.amount || pc.amount < 1) return null;
      if (piece != null && !PIECE_DENOM[pc.amount]) return null;
      var expectedId = (isRepeat
        ? ("pc:" + pc.exerciseId + ":walk:" + createdAt)
        : ("pc:" + pc.exerciseId + ":first")) + (piece != null ? (":" + piece) : "");
      if (pc.id !== expectedId) return null;
      var baseEv = isRepeat
        ? ("walk:" + pc.exerciseId + ":" + createdAt)
        : ("first:" + pc.exerciseId);
      var evId = baseEv + (piece != null ? ("#" + piece) : "");
      if (ctx.seenLedger[evId] || ctx.seenEv[evId]) return null;
      if (isRepeat) {
        var wdate = dateOf(createdAt);
        var remaining = WALK_DAILY_MAX - (ctx.walkByDate[wdate] || 0);
        if (remaining < 1) return null;
        var wAmount;
        if (piece != null) {
          if (pc.amount > remaining) return null;
          wAmount = pc.amount;
        } else {
          wAmount = Math.min(pc.amount, REPEAT_REWARD_MAX, remaining);
          if (wAmount < 1) return null;
        }
        if (!groupAdd(baseEv, "walk", true, piece, wAmount)) return null;
        ctx.seenId[pc.id] = true;
        ctx.seenEv[evId] = true;
        ctx.walkByDate[wdate] = (ctx.walkByDate[wdate] || 0) + wAmount;
        return {
          id: pc.id,
          exerciseId: pc.exerciseId,
          section: section,
          amount: wAmount,
          firstTry: true,
          isRepeat: true,
          createdAt: createdAt
        };
      }
      var room = Math.min(SECTION_MAX - (ctx.firstBySection[section] || 0), COURSE_MAX - ctx.firstTotal);
      if (room < 1) return null;
      var maxAmount = pc.firstTry ? FIRST_MAX : FIRST_OTHER_MAX;
      var amount;
      if (piece != null) {
        if (pc.amount > maxAmount || pc.amount > room) return null;
        amount = pc.amount;
      } else {
        amount = Math.min(maxAmount, pc.amount, room);
        if (amount < 1) return null;
      }
      if (!groupAdd(baseEv, "first", pc.firstTry, piece, amount)) return null;
      ctx.seenId[pc.id] = true;
      ctx.seenEv[evId] = true;
      ctx.firstBySection[section] = (ctx.firstBySection[section] || 0) + amount;
      ctx.firstTotal += amount;
      return {
        id: pc.id,
        exerciseId: pc.exerciseId,
        section: section,
        amount: amount,
        firstTry: pc.firstTry,
        isRepeat: false,
        createdAt: createdAt
      };
    }
    function packParts(parts) {
      var first = parts[0];
      var sum = 0;
      for (var si = 0; si < parts.length; si++) sum += parts[si].amount;
      return {
        id: first.id,
        exerciseId: first.exerciseId,
        section: first.section,
        amount: sum,
        firstTry: first.firstTry,
        isRepeat: first.isRepeat,
        createdAt: first.createdAt,
        parts: parts
      };
    }
    var cleaned = [];
    for (var i = 0; i < list.length; i++) {
      var pc = list[i];
      if (!isPlainObject(pc)) continue;
      if (Array.isArray(pc.parts)) {
        if (!pc.parts.length) continue;
        var cleanParts = [];
        for (var pi = 0; pi < pc.parts.length; pi++) {
          var cp = takePart(pc.parts[pi]);
          if (cp) cleanParts.push(cp);
        }
        if (!cleanParts.length) continue;
        for (var ci = 0; ci < cleanParts.length; ci += MAX_PARTS) {
          cleaned.push(packParts(cleanParts.slice(ci, ci + MAX_PARTS)));
        }
        continue;
      }
      var single = takePart(pc);
      if (single) cleaned.push(single);
    }
    if (cleaned.length <= PENDING_MAX_COUNT) return cleaned;
    // Переполнение не удаляет монеты: хвост упаковывается в компактные записи с parts (≤ MAX_PARTS).
    var keep = PENDING_MAX_COUNT;
    while (keep > 0) {
      var restCount = cleaned.length - keep;
      var chunks = Math.ceil(restCount / MAX_PARTS);
      if (keep + chunks <= PENDING_MAX_COUNT) break;
      keep--;
    }
    var out = cleaned.slice(0, keep);
    var buf = [];
    for (var r = keep; r < cleaned.length; r++) {
      var ent = cleaned[r];
      var plist = Array.isArray(ent.parts) && ent.parts.length ? ent.parts : [ent];
      for (var pj = 0; pj < plist.length; pj++) {
        if (buf.length >= MAX_PARTS) {
          out.push(packParts(buf));
          buf = [];
        }
        buf.push(plist[pj]);
      }
    }
    if (buf.length) out.push(packParts(buf));
    return out;
  }

  function sanitize(state) {
    var out = defaultState();
    if (!isPlainObject(state)) return out;

    out.schemaVersion = SCHEMA_VERSION;
    if (typeof state.contentVersion === "string" && state.contentVersion) out.contentVersion = state.contentVersion;
    if (isFiniteNumber(state.updatedAt) && state.updatedAt >= 0) out.updatedAt = state.updatedAt;
    if (isFiniteNumber(state.coins)) out.coins = state.coins;

    if (Array.isArray(state.ledger)) {
      for (var i = 0; i < state.ledger.length; i++) {
        var ev = sanitizeEvent(state.ledger[i]);
        if (ev) out.ledger.push(ev);
      }
    }

    if (isPlainObject(state.completed)) {
      for (var id in state.completed) {
        if (!Object.prototype.hasOwnProperty.call(state.completed, id)) continue;
        if (isDangerKey(id) || typeof id !== "string" || !ID_RE.test(id)) continue;
        if (!isKnownExerciseId(id)) continue;
        var c = state.completed[id];
        if (typeof c === "boolean") {
          out.completed[id] = { firstTry: c, attempts: 1, completedAt: 0 };
          continue;
        }
        if (!isPlainObject(c)) continue;
        out.completed[id] = {
          firstTry: !!c.firstTry,
          attempts: (isInt(c.attempts) && c.attempts >= 1) ? c.attempts : 1,
          completedAt: isFiniteNumber(c.completedAt) && c.completedAt >= 0 ? c.completedAt : 0
        };
      }
    }

    var prizeMap = allowedPrizeMap();
    if (Array.isArray(state.prizes)) {
      for (var p = 0; p < state.prizes.length; p++) {
        var pr = state.prizes[p];
        if (typeof pr === "string" && pr) {
          if (prizeMap && !prizeMap[pr]) continue;
          if (out.prizes.indexOf(pr) === -1) out.prizes.push(pr);
        } else if (isPlainObject(pr) && typeof pr.id === "string" && pr.id) {
          if (prizeMap && !prizeMap[pr.id]) continue;
          var dup = false;
          for (var q = 0; q < out.prizes.length; q++) {
            if (out.prizes[q] === pr.id || (isPlainObject(out.prizes[q]) && out.prizes[q].id === pr.id)) dup = true;
          }
          if (!dup) out.prizes.push(F.Util.deepClone(pr));
        }
      }
    }

    out.medals = sanitizeMedals(state.medals);

    var zoneMap = allowedZoneMap();
    out.unlockedZones = BASE_ZONES.slice();
    if (Array.isArray(state.unlockedZones)) {
      for (var z = 0; z < state.unlockedZones.length; z++) {
        var zn = state.unlockedZones[z];
        if (typeof zn !== "string" || !zn) continue;
        if (zoneMap && zoneMap[zn] !== 1) continue;
        if (out.unlockedZones.indexOf(zn) === -1) out.unlockedZones.push(zn);
      }
    }

    if (isPlainObject(state.owned)) {
      for (var o in state.owned) {
        if (!Object.prototype.hasOwnProperty.call(state.owned, o)) continue;
        if (isDangerKey(o) || typeof o !== "string" || !o) continue;
        var cnt = Number(state.owned[o]);
        if (!isFinite(cnt) || cnt < 0) continue;
        out.owned[o] = Math.floor(cnt);
      }
    }
    if (!out.owned.sheep_romashka || out.owned.sheep_romashka < 1) out.owned.sheep_romashka = 1;
    if (out.owned.feeder == null) out.owned.feeder = 0;
    if (out.owned.drinker == null) out.owned.drinker = 0;

    var placement = { pen: {} };
    if (isPlainObject(state.placement)) {
      for (var zone in state.placement) {
        if (!Object.prototype.hasOwnProperty.call(state.placement, zone)) continue;
        if (isDangerKey(zone) || typeof zone !== "string" || !zone) continue;
        if (zoneMap && zoneMap[zone] !== 1) continue;
        var zobj = state.placement[zone];
        if (!isPlainObject(zobj)) continue;
        var cleanZone = placement[zone] && zone === "pen" ? placement[zone] : {};
        for (var inst in zobj) {
          if (!Object.prototype.hasOwnProperty.call(zobj, inst)) continue;
          if (isDangerKey(inst) || typeof inst !== "string" || !inst) continue;
          var e = zobj[inst];
          if (!isPlainObject(e) || typeof e.itemId !== "string" || !e.itemId) continue;
          if (!isFiniteNumber(e.x) || !isFiniteNumber(e.y)) continue;
          cleanZone[inst] = {
            itemId: e.itemId,
            x: e.x,
            y: e.y,
            slotId: typeof e.slotId === "string" ? e.slotId : null
          };
        }
        placement[zone] = cleanZone;
      }
    }
    if (!placement.pen) placement.pen = {};
    out.placement = placement;

    out.series = sanitizeSeries(state.series);

    out.care = sanitizeCare(state.care);

    out.pendingCoins = sanitizePendingList(state.pendingCoins, out.ledger);

    // M11-C В13: куда смотрят декоративные маскоты — чистый декор, только "left"/"right"
    out.mascotFacing = sanitizeMascotFacing(state.mascotFacing);

    if (isPlainObject(state.daily)) {
      var d = state.daily;
      out.daily.giftDate = (typeof d.giftDate === "string" && DATE_RE.test(d.giftDate)) ? d.giftDate : "";
      out.daily.giftAmount = isFiniteNumber(d.giftAmount) ? Math.max(0, Math.min(GIFT_MAX, Math.floor(d.giftAmount))) : 0;
      out.daily.walkDate = (typeof d.walkDate === "string" && DATE_RE.test(d.walkDate)) ? d.walkDate : "";
      out.daily.walkEarned = isFiniteNumber(d.walkEarned) ? Math.max(0, Math.min(WALK_DAILY_MAX, Math.floor(d.walkEarned))) : 0;
    }

    if (isPlainObject(state.settings)) {
      for (var s = 0; s < SETTINGS_KEYS.length; s++) {
        var sk = SETTINGS_KEYS[s];
        if (typeof state.settings[sk] === "boolean") out.settings[sk] = state.settings[sk];
      }
    }

    if (Array.isArray(state.diagnostics)) {
      var diag = [];
      for (var k = 0; k < state.diagnostics.length; k++) {
        var item = state.diagnostics[k];
        if (typeof item === "string" || typeof item === "number" || typeof item === "boolean") {
          diag.push(item);
        } else if (isPlainObject(item)) {
          diag.push(F.Util.deepClone(item));
        }
      }
      out.diagnostics = diag.slice(-50);
    }

    return out;
  }

  function sumLedger(ledger) {
    var sum = 0;
    for (var i = 0; i < ledger.length; i++) sum += Number(ledger[i].amount) || 0;
    return sum;
  }

  function basicValid(state) {
    if (!isPlainObject(state) || state.schemaVersion !== SCHEMA_VERSION) return false;
    if (!Array.isArray(state.ledger)) return false;
    if (F.Economy && typeof F.Economy.verify === "function") {
      var res = F.Economy.verify(state);
      return !!(res && res.ok);
    }
    var sum = sumLedger(state.ledger);
    if (sum < 0) return false;
    var seen = {};
    for (var i = 0; i < state.ledger.length; i++) {
      var ev = state.ledger[i];
      if (!ev || typeof ev.id !== "string" || seen[ev.id]) return false;
      seen[ev.id] = 1;
    }
    return true;
  }

  function normalizeLoaded(parsed) {
    if (!isPlainObject(parsed)) return null;
    if (parsed.schemaVersion !== SCHEMA_VERSION) return null;
    var state = sanitize(parsed);
    var computed = sumLedger(state.ledger);
    if (!isFinite(computed) || computed < 0) return null;
    if (state.coins !== computed) {
      var msg = "Баланс пересчитан по журналу: было " + state.coins + ", стало " + computed;
      state.coins = computed;
      state.diagnostics = state.diagnostics.slice(-49);
      state.diagnostics.push(msg);
    }
    if (!basicValid(state)) return null;
    return state;
  }

  function parseRaw(raw) {
    if (!raw) return null;
    try {
      var parsed = JSON.parse(raw);
      return normalizeLoaded(parsed);
    } catch (e) {
      return null;
    }
  }

  function load() {
    var rawMain = safeGet(KEY);
    if (rawMain) {
      var main = parseRaw(rawMain);
      if (main) return main;
    }
    var rawBackup = safeGet(BACKUP_KEY);
    if (rawBackup) {
      var backup = parseRaw(rawBackup);
      if (backup) return backup;
    }
    return defaultState();
  }

  function save(state) {
    if (!isPlainObject(state)) return false;
    var rawCurrent = safeGet(KEY);
    if (rawCurrent) {
      var currentParsed = null;
      try {
        currentParsed = JSON.parse(rawCurrent);
      } catch (e) {
        currentParsed = null;
      }
      if (isPlainObject(currentParsed) && isFiniteNumber(currentParsed.schemaVersion) && currentParsed.schemaVersion > SCHEMA_VERSION) {
        return false;
      }
      if (parseRaw(rawCurrent)) {
        safeSet(BACKUP_KEY, rawCurrent);
      }
    }
    state.updatedAt = Date.now();
    var text;
    try {
      text = JSON.stringify(state);
    } catch (e) {
      return false;
    }
    return safeSet(KEY, text);
  }

  function exportJSON(state) {
    var src = isPlainObject(state) ? state : defaultState();
    return JSON.stringify(src, null, 2);
  }

  function importError(msg) {
    return new Error(msg);
  }

  function checkKeys(obj, allowed, where) {
    for (var k in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
      if (allowed.indexOf(k) === -1) {
        throw importError("Файл сохранения содержит неизвестное поле «" + k + "» в разделе «" + where + "».");
      }
    }
  }

  function validateImportObject(obj) {
    if (!isPlainObject(obj)) {
      throw importError("Файл сохранения повреждён: ожидался объект сохранения.");
    }
    checkKeys(obj, TOP_KEYS, "сохранение");

    if (!Object.prototype.hasOwnProperty.call(obj, "schemaVersion") || !isFiniteNumber(obj.schemaVersion)) {
      throw importError("В файле сохранения нет номера версии схемы.");
    }
    if (obj.schemaVersion > SCHEMA_VERSION) {
      throw importError("Файл сохранения создан более новой версией игры. Обновите игру и попробуйте снова.");
    }
    if (obj.schemaVersion !== SCHEMA_VERSION) {
      throw importError("Неподдерживаемая версия файла сохранения: " + obj.schemaVersion + ".");
    }

    var required = ["contentVersion", "updatedAt", "coins", "ledger", "completed", "prizes",
      "unlockedZones", "owned", "placement", "series", "daily", "settings", "diagnostics"];
    for (var r = 0; r < required.length; r++) {
      if (!Object.prototype.hasOwnProperty.call(obj, required[r])) {
        throw importError("В файле сохранения не хватает раздела «" + required[r] + "».");
      }
    }

    if (typeof obj.contentVersion !== "string" || !obj.contentVersion) {
      throw importError("Некорректная версия контента в файле сохранения.");
    }
    if (!isFiniteNumber(obj.updatedAt) || obj.updatedAt < 0) {
      throw importError("Некорректное время последней записи в файле сохранения.");
    }
    if (!isFiniteNumber(obj.coins) || obj.coins < 0) {
      throw importError("Некорректный баланс монет в файле сохранения.");
    }
    if (!Array.isArray(obj.ledger)) {
      throw importError("Журнал операций в файле сохранения повреждён.");
    }

    var seenIds = {};
    var seenTx = {};
    var running = 0;
    var impFirstBySection = {};
    var impFirstTotal = 0;
    var impWalkByDate = {};
    var impLedgerGroups = {};
    for (var i = 0; i < obj.ledger.length; i++) {
      var ev = obj.ledger[i];
      if (!isPlainObject(ev)) throw importError("Запись журнала операций повреждена (номер " + (i + 1) + ").");
      checkKeys(ev, EVENT_KEYS, "ledger");
      if (typeof ev.id !== "string" || !ev.id) {
        throw importError("У записи журнала нет идентификатора (номер " + (i + 1) + ").");
      }
      if (seenIds[ev.id]) throw importError("В журнале повторяется идентификатор события «" + ev.id + "».");
      seenIds[ev.id] = 1;
      if (typeof ev.type !== "string" || !EVENT_TYPES[ev.type]) {
        throw importError("Неизвестный тип события в журнале: «" + String(ev.type) + "».");
      }
      if (!isInt(ev.amount)) {
        throw importError("Некорректная сумма события «" + ev.id + "».");
      }
      if (ev.type === "buy" && ev.amount > 0) {
        throw importError("Покупка «" + ev.id + "» не может увеличивать баланс.");
      }
      if (ev.type !== "buy" && ev.amount < 0) {
        throw importError("Доход «" + ev.id + "» не может быть отрицательным.");
      }
      if (ev.txId !== undefined && ev.txId !== null) {
        if (ev.type !== "buy") {
          throw importError("Поле txId допустимо только у покупки («" + ev.id + "»).");
        }
        if (typeof ev.txId !== "string" || !ev.txId) {
          throw importError("Покупка «" + ev.id + "» содержит некорректный txId.");
        }
        if (seenTx[ev.txId]) {
          throw importError("В журнале повторяется txId покупки «" + ev.txId + "».");
        }
        seenTx[ev.txId] = 1;
      }
      if (!isFiniteNumber(ev.ts) || ev.ts < 0) {
        throw importError("Некорректная метка времени события «" + ev.id + "».");
      }
      if (typeof ev.date !== "string" || !DATE_RE.test(ev.date)) {
        throw importError("Некорректная дата события «" + ev.id + "».");
      }
      running += ev.amount;
      if (running < 0) {
        throw importError("Файл сохранения повреждён: баланс стал отрицательным после события «" + ev.id + "».");
      }
      if (ev.type === "first") {
        var impSec = (typeof ev.section === "string" && ev.section) ? ev.section : String(ev.exerciseId || "").split("-")[0];
        impFirstBySection[impSec] = (impFirstBySection[impSec] || 0) + ev.amount;
        impFirstTotal += ev.amount;
        var ifm = FIRST_LEDGER_RE.exec(ev.id);
        if (ifm) {
          var ifp = ifm[2] != null ? parseInt(ifm[2], 10) : null;
          var ig = impLedgerGroups["first:" + ifm[1]];
          if (!ig) ig = impLedgerGroups["first:" + ifm[1]] = { kind: "first", firstTry: ev.firstTry === true, sum: 0, pieces: {}, hasLegacy: false, hasPiece: false };
          ig.sum += ev.amount;
          if (ifp != null) { ig.pieces[ifp] = true; ig.hasPiece = true; } else ig.hasLegacy = true;
        }
      } else if (ev.type === "walk") {
        impWalkByDate[ev.date] = (impWalkByDate[ev.date] || 0) + ev.amount;
        var iwm = WALK_LEDGER_RE.exec(ev.id);
        if (iwm) {
          var iwp = iwm[3] != null ? parseInt(iwm[3], 10) : null;
          var iwg = impLedgerGroups["walk:" + iwm[1] + ":" + iwm[2]];
          if (!iwg) iwg = impLedgerGroups["walk:" + iwm[1] + ":" + iwm[2]] = { kind: "walk", firstTry: true, sum: 0, pieces: {}, hasLegacy: false, hasPiece: false };
          iwg.sum += ev.amount;
          if (iwp != null) { iwg.pieces[iwp] = true; iwg.hasPiece = true; } else iwg.hasLegacy = true;
        }
      }
    }
    if (obj.coins !== running) {
      throw importError("Файл сохранения повреждён: баланс не совпадает с журналом операций.");
    }

    if (obj.pendingCoins !== undefined && obj.pendingCoins !== null) {
      if (!Array.isArray(obj.pendingCoins)) {
        throw importError("Список ожидающих монеток в файле сохранения повреждён.");
      }
      var impPendingIds = {};
      var impPendingEvents = {};
      var impGroups = impLedgerGroups;
      var impGroupAdd = function (base, kind, firstTry, piece, amount) {
        var g = impGroups[base];
        if (!g) {
          g = impGroups[base] = { kind: kind, firstTry: firstTry, sum: 0, pieces: {}, hasLegacy: false, hasPiece: false };
        }
        if (g.kind !== kind || (kind === "first" && g.firstTry !== firstTry)) {
          throw importError("Ожидающие монетки награды «" + base + "» не совпадают по типу или firstTry.");
        }
        if (piece != null) {
          if (g.pieces[piece]) {
            throw importError("Среди ожидающих монеток повторяется кусочек «" + base + "#" + piece + "».");
          }
          if (g.hasLegacy) {
            throw importError("Награда «" + base + "» смешивает старую и новую разбивку.");
          }
          g.pieces[piece] = true;
          g.hasPiece = true;
        } else {
          if (g.hasLegacy || g.hasPiece) {
            throw importError("Награда «" + base + "» смешивает старую и новую разбивку.");
          }
          g.hasLegacy = true;
        }
        var cap = kind === "walk" ? REPEAT_REWARD_MAX : (firstTry ? FIRST_MAX : FIRST_OTHER_MAX);
        if (g.sum + amount > cap) {
          throw importError("Монетки награды «" + base + "» превышают допустимую сумму " + cap + ".");
        }
        g.sum += amount;
      };
      var checkImportPendingPart = function (pc, idxLabel) {
        if (!isPlainObject(pc)) {
          throw importError("Запись ожидающей монетки повреждена (номер " + idxLabel + ").");
        }
        checkKeys(pc, PENDING_PART_KEYS, "pendingCoins");
        if (typeof pc.id !== "string" || !pc.id || !PENDING_ID_RE.test(pc.id)) {
          throw importError("Некорректный идентификатор ожидающей монетки (номер " + idxLabel + ").");
        }
        var pInfo = PENDING_PIECE_RE.exec(pc.id);
        if (!pInfo) {
          throw importError("Некорректный идентификатор ожидающей монетки (номер " + idxLabel + ").");
        }
        var piece = pInfo[4] != null ? parseInt(pInfo[4], 10) : null;
        if (piece != null && (piece < 1 || piece > MAX_PIECES)) {
          throw importError("Ожидающая монетка «" + pc.id + "»: некорректный номер кусочка.");
        }
        if (impPendingIds[pc.id]) {
          throw importError("Среди ожидающих монеток повторяется идентификатор «" + pc.id + "».");
        }
        impPendingIds[pc.id] = 1;
        if (typeof pc.exerciseId !== "string" || !pc.exerciseId) {
          throw importError("Ожидающая монетка «" + pc.id + "» без упражнения.");
        }
        if (!isKnownExerciseId(pc.exerciseId)) {
          throw importError("Ожидающая монетка «" + pc.id + "» содержит неизвестное упражнение «" + pc.exerciseId + "».");
        }
        if (pInfo[1] !== pc.exerciseId) {
          throw importError("Ожидающая монетка с некорректным id: «" + pc.id + "».");
        }
        var pcSection = pc.exerciseId.split("-")[0];
        if (typeof pc.section !== "string" || pc.section !== pcSection) {
          throw importError("Ожидающая монетка «" + pc.id + "» с некорректным разделом.");
        }
        if (typeof pc.firstTry !== "boolean" || typeof pc.isRepeat !== "boolean") {
          throw importError("Ожидающая монетка «" + pc.id + "»: поля firstTry и isRepeat должны быть да/нет.");
        }
        var pcIsRepeat = pInfo[2] !== "first";
        if (pc.isRepeat !== pcIsRepeat) {
          throw importError("Ожидающая монетка с некорректным id: «" + pc.id + "».");
        }
        if (!isInt(pc.createdAt) || pc.createdAt < 0) {
          throw importError("Ожидающая монетка «" + pc.id + "»: некорректное время.");
        }
        if (!isInt(pc.amount)) {
          throw importError("Ожидающая монетка «" + pc.id + "»: некорректная сумма.");
        }
        if (piece != null && !PIECE_DENOM[pc.amount]) {
          throw importError("Ожидающая монетка «" + pc.id + "»: некорректный номинал " + pc.amount + ".");
        }
        if (pcIsRepeat && pInfo[3] != null && parseInt(pInfo[3], 10) !== pc.createdAt) {
          throw importError("Ожидающая монетка с некорректным id: «" + pc.id + "».");
        }
        var expectedPcId = (pc.isRepeat
          ? ("pc:" + pc.exerciseId + ":walk:" + pc.createdAt)
          : ("pc:" + pc.exerciseId + ":first")) + (piece != null ? (":" + piece) : "");
        if (pc.id !== expectedPcId) {
          throw importError("Ожидающая монетка с некорректным id: «" + pc.id + "».");
        }
        var pcBaseEvent = pc.isRepeat
          ? ("walk:" + pc.exerciseId + ":" + pc.createdAt)
          : ("first:" + pc.exerciseId);
        var pcEventId = pcBaseEvent + (piece != null ? ("#" + piece) : "");
        if (seenIds[pcEventId]) {
          throw importError("Ожидающая монетка «" + pc.id + "» уже есть в журнале операций.");
        }
        if (impPendingEvents[pcEventId]) {
          throw importError("Среди ожидающих монеток повторяется награда «" + pcEventId + "».");
        }
        impPendingEvents[pcEventId] = 1;
        if (pc.isRepeat) {
          if (piece == null && (pc.amount < 1 || pc.amount > REPEAT_REWARD_MAX)) {
            throw importError("Ожидающая монетка повтора «" + pc.id + "» должна быть от 1 до " + REPEAT_REWARD_MAX + ".");
          }
          var pcDate = dateOf(pc.createdAt);
          if ((impWalkByDate[pcDate] || 0) + pc.amount > WALK_DAILY_MAX) {
            throw importError("Ожидающие монетки за " + pcDate + " превышают дневной лимит " + WALK_DAILY_MAX + ".");
          }
          impWalkByDate[pcDate] = (impWalkByDate[pcDate] || 0) + pc.amount;
          impGroupAdd(pcBaseEvent, "walk", true, piece, pc.amount);
        } else {
          if (piece == null) {
            var pcMax = pc.firstTry ? FIRST_MAX : FIRST_OTHER_MAX;
            if (pc.amount < 1 || pc.amount > pcMax) {
              throw importError("Ожидающая монетка «" + pc.id + "» должна быть от 1 до " + pcMax + ".");
            }
          }
          if ((impFirstBySection[pcSection] || 0) + pc.amount > SECTION_MAX) {
            throw importError("Ожидающие монетки раздела «" + pcSection + "» превышают лимит " + SECTION_MAX + ".");
          }
          if (impFirstTotal + pc.amount > COURSE_MAX) {
            throw importError("Ожидающие монетки курса превышают лимит " + COURSE_MAX + ".");
          }
          impFirstBySection[pcSection] = (impFirstBySection[pcSection] || 0) + pc.amount;
          impFirstTotal += pc.amount;
          impGroupAdd(pcBaseEvent, "first", pc.firstTry, piece, pc.amount);
        }
      };
      for (var pi = 0; pi < obj.pendingCoins.length; pi++) {
        var pc = obj.pendingCoins[pi];
        if (!isPlainObject(pc)) {
          throw importError("Запись ожидающей монетки повреждена (номер " + (pi + 1) + ").");
        }
        checkKeys(pc, PENDING_KEYS, "pendingCoins");
        if (pc.parts !== undefined && pc.parts !== null) {
          if (!Array.isArray(pc.parts) || !pc.parts.length) {
            throw importError("Ожидающая монетка «" + String(pc.id || "?") + "» без частей.");
          }
          if (pc.parts.length > MAX_PARTS) {
            throw importError("Ожидающая монетка «" + String(pc.id || "?") + "» содержит слишком много частей.");
          }
          for (var pj = 0; pj < pc.parts.length; pj++) {
            checkImportPendingPart(pc.parts[pj], (pi + 1) + "." + (pj + 1));
          }
          var headPart = pc.parts[0];
          if (pc.id !== headPart.id || pc.exerciseId !== headPart.exerciseId || pc.section !== headPart.section ||
            pc.firstTry !== headPart.firstTry || pc.isRepeat !== headPart.isRepeat || pc.createdAt !== headPart.createdAt) {
            throw importError("Ожидающая монетка «" + String(pc.id || "?") + "» не совпадает со своей первой частью.");
          }
          var partsSum = 0;
          for (var pk = 0; pk < pc.parts.length; pk++) partsSum += pc.parts[pk].amount;
          if (pc.amount !== partsSum) {
            throw importError("Ожидающая монетка «" + pc.id + "»: сумма не совпадает с частями.");
          }
          continue;
        }
        checkImportPendingPart(pc, pi + 1);
      }
    }

    if (!isPlainObject(obj.completed)) {
      throw importError("Раздел завершённых упражнений в файле сохранения повреждён.");
    }
    for (var cid in obj.completed) {
      if (!Object.prototype.hasOwnProperty.call(obj.completed, cid)) continue;
      if (isDangerKey(cid) || !ID_RE.test(cid)) {
        throw importError("Некорректный идентификатор упражнения «" + cid + "» в файле сохранения.");
      }
      var cidSection = cid.split("-")[0];
      var cidSections = sectionInfoMap();
      if (cidSections && !cidSections[cidSection]) {
        throw importError("Неизвестный раздел «" + cidSection + "» в завершённых упражнениях.");
      }
      if (!isKnownExerciseId(cid)) {
        throw importError("Файл сохранения содержит неизвестное упражнение «" + cid + "».");
      }
      var ce = obj.completed[cid];
      if (!isPlainObject(ce)) {
        throw importError("Запись о завершении «" + cid + "» повреждена.");
      }
      checkKeys(ce, COMPLETED_KEYS, "completed");
      if (typeof ce.firstTry !== "boolean") {
        throw importError("Запись о завершении «" + cid + "»: поле firstTry должно быть да/нет.");
      }
      if (!isInt(ce.attempts) || ce.attempts < 1) {
        throw importError("Запись о завершении «" + cid + "»: некорректное число попыток.");
      }
      if (!isFiniteNumber(ce.completedAt) || ce.completedAt < 0) {
        throw importError("Запись о завершении «" + cid + "»: некорректное время.");
      }
    }

    if (!Array.isArray(obj.prizes)) {
      throw importError("Список призов в файле сохранения повреждён.");
    }
    var importPrizeMap = allowedPrizeMap();
    for (var p = 0; p < obj.prizes.length; p++) {
      var pr = obj.prizes[p];
      if (!(typeof pr === "string" && pr) && !(isPlainObject(pr) && typeof pr.id === "string" && pr.id)) {
        throw importError("Некорректная запись приза в файле сохранения.");
      }
      var pid = typeof pr === "string" ? pr : pr.id;
      if (importPrizeMap && !importPrizeMap[pid]) {
        throw importError("Неизвестный приз «" + pid + "» в файле сохранения.");
      }
    }

    if (obj.medals !== undefined && obj.medals !== null && !Array.isArray(obj.medals)) {
      throw importError("Список медалей в файле сохранения повреждён.");
    }

    if (!Array.isArray(obj.unlockedZones)) {
      throw importError("Список открытых зон в файле сохранения повреждён.");
    }
    var importZoneMap = allowedZoneMap();
    for (var z = 0; z < obj.unlockedZones.length; z++) {
      if (typeof obj.unlockedZones[z] !== "string" || !obj.unlockedZones[z]) {
        throw importError("Некорректное имя зоны в файле сохранения.");
      }
      if (importZoneMap && importZoneMap[obj.unlockedZones[z]] !== 1) {
        throw importError("Неизвестная зона «" + obj.unlockedZones[z] + "» в файле сохранения.");
      }
    }

    if (!isPlainObject(obj.owned)) {
      throw importError("Раздел собственности в файле сохранения повреждён.");
    }
    for (var oid in obj.owned) {
      if (!Object.prototype.hasOwnProperty.call(obj.owned, oid)) continue;
      if (isDangerKey(oid) || !oid) throw importError("Некорректное имя товара в разделе собственности.");
      if (!isInt(obj.owned[oid]) || obj.owned[oid] < 0) {
        throw importError("Некорректное количество товара «" + oid + "» в файле сохранения.");
      }
    }

    // M11-C В13: декоративное направление маскотов — при импорте мягко санитизируется,
    // битые значения (числа/массивы) не роняют импорт
    obj.mascotFacing = sanitizeMascotFacing(obj.mascotFacing);

    if (obj.care !== undefined && obj.care !== null) {
      if (!isPlainObject(obj.care)) {
        throw importError("Раздел заботы о животных в файле сохранения повреждён.");
      }
      for (var aid in obj.care) {
        if (!Object.prototype.hasOwnProperty.call(obj.care, aid)) continue;
        if (isDangerKey(aid) || !CARE_ID_RE.test(aid)) {
          throw importError("Некорректное имя животного «" + aid + "» в разделе заботы.");
        }
        var ce = obj.care[aid];
        if (!isPlainObject(ce)) {
          throw importError("Запись заботы о животном «" + aid + "» повреждена.");
        }
        checkKeys(ce, CARE_KEYS, "care");
        if (ce.feedings !== undefined && (!isInt(ce.feedings) || ce.feedings < 0)) {
          throw importError("Запись заботы «" + aid + "»: некорректное число кормлений.");
        }
        if (ce.stage !== undefined && (!isInt(ce.stage) || ce.stage < 0 || ce.stage > 2)) {
          throw importError("Запись заботы «" + aid + "»: стадия роста должна быть 0–2.");
        }
        if (ce.cards !== undefined && (!isInt(ce.cards) || ce.cards < 0)) {
          throw importError("Запись заботы «" + aid + "»: некорректное число карточек.");
        }
        if (ce.accessory !== undefined && ce.accessory !== null &&
          (typeof ce.accessory !== "string" || !CARE_ID_RE.test(ce.accessory))) {
          throw importError("Запись заботы «" + aid + "»: аксессуар должен быть строкой или пустым.");
        }
        if (ce.lastFedAt !== undefined && (!isFiniteNumber(ce.lastFedAt) || ce.lastFedAt < 0)) {
          throw importError("Запись заботы «" + aid + "»: некорректное время кормления.");
        }
      }
    }

    if (!isPlainObject(obj.placement)) {
      throw importError("Раздел расстановки в файле сохранения повреждён.");
    }
    for (var zone in obj.placement) {
      if (!Object.prototype.hasOwnProperty.call(obj.placement, zone)) continue;
      if (isDangerKey(zone) || !zone) throw importError("Некорректное имя зоны в разделе расстановки.");
      if (importZoneMap && importZoneMap[zone] !== 1) {
        throw importError("Неизвестная зона «" + zone + "» в разделе расстановки.");
      }
      var zobj = obj.placement[zone];
      if (!isPlainObject(zobj)) throw importError("Расстановка зоны «" + zone + "» повреждена.");
      for (var inst in zobj) {
        if (!Object.prototype.hasOwnProperty.call(zobj, inst)) continue;
        if (isDangerKey(inst) || !inst) throw importError("Некорректный предмет в расстановке зоны «" + zone + "».");
        var pe = zobj[inst];
        if (!isPlainObject(pe)) throw importError("Запись расстановки «" + inst + "» повреждена.");
        checkKeys(pe, PLACEMENT_ENTRY_KEYS, "placement");
        if (typeof pe.itemId !== "string" || !pe.itemId) {
          throw importError("Запись расстановки «" + inst + "» без имени предмета.");
        }
        if (!isFiniteNumber(pe.x) || !isFiniteNumber(pe.y)) {
          throw importError("Запись расстановки «" + inst + "» с некорректными координатами.");
        }
        if (!(pe.slotId === null || pe.slotId === undefined || typeof pe.slotId === "string")) {
          throw importError("Запись расстановки «" + inst + "» с некорректным слотом.");
        }
      }
    }

    if (obj.series !== null) {
      if (!isPlainObject(obj.series)) {
        throw importError("Черновик микро-серии в файле сохранения повреждён.");
      }
      var se = obj.series;
      checkKeys(se, SERIES_KEYS, "series");
      if (typeof se.sectionId !== "string" || !se.sectionId) {
        throw importError("Черновик микро-серии без раздела.");
      }
      var seriesSections = sectionInfoMap();
      if (seriesSections && !seriesSections[se.sectionId]) {
        throw importError("Черновик микро-серии ссылается на неизвестный раздел «" + se.sectionId + "».");
      }
      if (!Array.isArray(se.ids)) {
        throw importError("Черновик микро-серии без списка заданий.");
      }
      var seenSeriesIds = {};
      for (var si = 0; si < se.ids.length; si++) {
        if (typeof se.ids[si] !== "string" || !se.ids[si]) {
          throw importError("Черновик микро-серии содержит некорректный идентификатор задания.");
        }
        if (seenSeriesIds[se.ids[si]]) {
          throw importError("В черновике микро-серии повторяется задание «" + se.ids[si] + "».");
        }
        if (!isKnownExerciseId(se.ids[si])) {
          throw importError("Черновик микро-серии содержит неизвестное упражнение «" + se.ids[si] + "».");
        }
        seenSeriesIds[se.ids[si]] = 1;
      }
      if (!isInt(se.index) || se.index < 0 || se.index > se.ids.length) {
        throw importError("Черновик микро-серии содержит некорректный номер позиции.");
      }
      if (!isInt(se.attempts) || se.attempts < 0) {
        throw importError("Черновик микро-серии содержит некорректное число попыток.");
      }
      if (!(se.currentParams === null || isPlainObject(se.currentParams))) {
        throw importError("Черновик микро-серии содержит некорректные параметры.");
      }
      if (!(typeof se.seed === "number" || typeof se.seed === "string")) {
        throw importError("Черновик микро-серии содержит некорректный seed.");
      }
      if (!Array.isArray(se.rewarded)) {
        throw importError("Черновик микро-серии без списка начислений.");
      }
      for (var ri = 0; ri < se.rewarded.length; ri++) {
        if (typeof se.rewarded[ri] !== "string" || !se.rewarded[ri]) {
          throw importError("Черновик микро-серии содержит некорректный список начислений.");
        }
        if (!seenSeriesIds[se.rewarded[ri]]) {
          throw importError("Черновик микро-серии содержит начисление за задание вне серии «" + se.rewarded[ri] + "».");
        }
      }
    }

    if (!isPlainObject(obj.daily)) {
      throw importError("Раздел ежедневных наград в файле сохранения повреждён.");
    }
    checkKeys(obj.daily, DAILY_KEYS, "daily");
    var dKeys = DAILY_KEYS;
    for (var di = 0; di < dKeys.length; di++) {
      if (!Object.prototype.hasOwnProperty.call(obj.daily, dKeys[di])) {
        throw importError("В разделе ежедневных наград не хватает поля «" + dKeys[di] + "».");
      }
    }
    if (!(obj.daily.giftDate === "" || (typeof obj.daily.giftDate === "string" && DATE_RE.test(obj.daily.giftDate)))) {
      throw importError("Некорректная дата подарка в файле сохранения.");
    }
    if (!isFiniteNumber(obj.daily.giftAmount) || obj.daily.giftAmount < 0 || obj.daily.giftAmount > GIFT_MAX) {
      throw importError("Некорректная сумма подарка в файле сохранения.");
    }
    if (!(obj.daily.walkDate === "" || (typeof obj.daily.walkDate === "string" && DATE_RE.test(obj.daily.walkDate)))) {
      throw importError("Некорректная дата прогулки в файле сохранения.");
    }
    if (!isFiniteNumber(obj.daily.walkEarned) || obj.daily.walkEarned < 0 || obj.daily.walkEarned > WALK_DAILY_MAX) {
      throw importError("Некорректная сумма прогулки в файле сохранения.");
    }

    if (!isPlainObject(obj.settings)) {
      throw importError("Раздел настроек в файле сохранения повреждён.");
    }
    checkKeys(obj.settings, SETTINGS_KEYS, "settings");
    for (var sk = 0; sk < SETTINGS_KEYS.length; sk++) {
      if (typeof obj.settings[SETTINGS_KEYS[sk]] !== "boolean") {
        throw importError("Настройка «" + SETTINGS_KEYS[sk] + "» должна быть да/нет.");
      }
    }

    if (!Array.isArray(obj.diagnostics)) {
      throw importError("Раздел диагностики в файле сохранения повреждён.");
    }
    for (var q = 0; q < obj.diagnostics.length; q++) {
      var dg = obj.diagnostics[q];
      if (!(typeof dg === "string" || typeof dg === "number" || typeof dg === "boolean" || isPlainObject(dg))) {
        throw importError("Некорректная запись диагностики в файле сохранения.");
      }
    }

    var state = sanitize(obj);
    if (F.Economy && typeof F.Economy.verify === "function") {
      var check = F.Economy.verify(state);
      if (check && !check.ok) {
        throw importError("Файл сохранения не прошёл проверку: " + check.errors.join("; "));
      }
    }
    return state;
  }

  function importJSON(text) {
    if (typeof text !== "string") {
      throw importError("Файл сохранения не передан: ожидался текст в формате JSON.");
    }
    if (!text.trim()) {
      throw importError("Файл сохранения пуст. Выберите файл, сохранённый в игре «Ферма Герасима».");
    }
    if (text.length > MAX_IMPORT_BYTES) {
      throw importError("Файл сохранения слишком большой (больше 2 МБ).");
    }
    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      throw importError("Файл сохранения повреждён: это не корректные данные JSON.");
    }
    return validateImportObject(parsed);
  }

  function reset() {
    safeRemove(KEY);
    safeRemove(BACKUP_KEY);
    return defaultState();
  }

  F.Storage = {
    KEY: KEY,
    BACKUP_KEY: BACKUP_KEY,
    MAX_IMPORT_BYTES: MAX_IMPORT_BYTES,
    defaultState: defaultState,
    load: load,
    save: save,
    exportJSON: exportJSON,
    importJSON: importJSON,
    reset: reset,
    sanitize: sanitize,
    _store: function () { return getStore(); }
  };
})(window.Ferma = window.Ferma || {});
