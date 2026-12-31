(function (F) {
  "use strict";

  // M10: масштаб ×10 и разлёт награды на монетки-номиналы (1/2/5/10).
  var FIRST_TRY = 20;
  var FIRST_OTHER = 10;
  var REPEAT_FIRST_TRY = 10;
  var REPEAT_DAILY_LIMIT = 100;
  var SECTION_CAP = 500;
  var COURSE_CAP = 4500;
  var GIFT_AMOUNT = 50;
  var COIN_DENOMS = [1, 2, 5, 10];
  var MAX_PIECES = 6;
  // Канонический лимит частей одной объединённой монетки (mergePending/verify/import/sanitize).
  var MAX_PARTS = 50;
  var DENOM_FLAG = { 1: 1, 2: 1, 5: 1, 10: 1 };
  var EVENT_TYPES = { "first": 1, "walk": 1, "gift": 1, "buy": 1 };
  var PENDING_ID_RE = /^pc:([a-z][a-z0-9]*-\d{1,3}):(first|walk:(\d+))(?::(\d+))?$/i;
  var FIRST_EVENT_RE = /^first:([a-z][a-z0-9]*-\d{1,3})(?:#(\d+))?$/i;
  var WALK_EVENT_RE = /^walk:([a-z][a-z0-9]*-\d{1,3}):(\d+)(?:#(\d+))?$/i;

  var buyNonce = 0;
  var rewardNonce = 0;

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

  function localDate(ts) {
    if (F.Util && typeof F.Util.localDate === "function") return F.Util.localDate(ts);
    return "";
  }

  function ensureLedger(state) {
    if (!Array.isArray(state.ledger)) state.ledger = [];
    return state.ledger;
  }

  function ensurePending(state) {
    if (!Array.isArray(state.pendingCoins)) state.pendingCoins = [];
    return state.pendingCoins;
  }

  // id кусочка/пакета: pc:<ex>:first[:k] или pc:<ex>:walk:<ts>[:k].
  function parsePendingId(id) {
    if (typeof id !== "string") return null;
    var m = PENDING_ID_RE.exec(id);
    if (!m) return null;
    var piece = m[4] != null ? parseInt(m[4], 10) : null;
    return {
      exerciseId: m[1],
      isRepeat: m[2] !== "first",
      createdAt: m[3] != null ? parseInt(m[3], 10) : null,
      piece: piece,
      base: "pc:" + m[1] + ":" + (m[2] === "first" ? "first" : ("walk:" + m[3]))
    };
  }

  function pendingBaseEventId(coin) {
    if (!coin) return "";
    var p = parsePendingId(coin.id);
    if (p) {
      if (p.isRepeat) return "walk:" + p.exerciseId + ":" + (p.createdAt != null ? p.createdAt : coin.createdAt);
      return "first:" + p.exerciseId;
    }
    return coin.isRepeat
      ? ("walk:" + coin.exerciseId + ":" + coin.createdAt)
      : ("first:" + coin.exerciseId);
  }

  function pendingEventId(coin) {
    if (!coin) return "";
    var base = pendingBaseEventId(coin);
    var p = parsePendingId(coin.id);
    if (p && p.piece != null) return base + "#" + p.piece;
    return base;
  }

  function findPendingById(pending, id) {
    for (var i = 0; i < pending.length; i++) {
      if (pending[i] && pending[i].id === id) return pending[i];
    }
    return null;
  }

  function partOf(coin) {
    return {
      id: coin.id,
      exerciseId: coin.exerciseId,
      section: coin.section,
      amount: Math.floor(Number(coin.amount) || 0),
      firstTry: !!coin.firstTry,
      isRepeat: !!coin.isRepeat,
      createdAt: coin.createdAt
    };
  }

  // Объединённая монетка хранит исходные монетки-части в parts; одиночная — это одна часть.
  function partsOf(coin) {
    if (coin && Array.isArray(coin.parts) && coin.parts.length) return coin.parts;
    return coin ? [partOf(coin)] : [];
  }

  function pendingContainsEventId(pending, eventId) {
    if (!eventId) return null;
    for (var i = 0; i < pending.length; i++) {
      var c = pending[i];
      if (!c) continue;
      var parts = partsOf(c);
      for (var p = 0; p < parts.length; p++) {
        if (pendingEventId(parts[p]) === eventId) return c;
      }
    }
    return null;
  }

  function pendingContainsBaseEventId(pending, baseEventId) {
    if (!baseEventId) return null;
    for (var i = 0; i < pending.length; i++) {
      var c = pending[i];
      if (!c) continue;
      var parts = partsOf(c);
      for (var p = 0; p < parts.length; p++) {
        if (pendingBaseEventId(parts[p]) === baseEventId) return c;
      }
    }
    return null;
  }

  function ledgerHasEventBase(ledger, baseEventId) {
    if (!baseEventId) return null;
    for (var i = 0; i < ledger.length; i++) {
      var e = ledger[i];
      if (!e || typeof e.id !== "string") continue;
      if (e.id === baseEventId || e.id.indexOf(baseEventId + "#") === 0) return e;
    }
    return null;
  }

  function pendingFirstSum(pending, section) {
    var sum = 0;
    for (var i = 0; i < pending.length; i++) {
      var c = pending[i];
      if (!c) continue;
      var parts = partsOf(c);
      for (var p = 0; p < parts.length; p++) {
        var part = parts[p];
        if (!part || part.isRepeat) continue;
        if (section != null && part.section !== section) continue;
        var amt = Number(part.amount);
        if (isFinite(amt)) sum += amt;
      }
    }
    return sum;
  }

  function pendingWalkSumForDate(pending, date) {
    var sum = 0;
    for (var i = 0; i < pending.length; i++) {
      var c = pending[i];
      if (!c) continue;
      var parts = partsOf(c);
      for (var p = 0; p < parts.length; p++) {
        var part = parts[p];
        if (!part || !part.isRepeat) continue;
        if (localDate(part.createdAt) !== date) continue;
        var amt = Number(part.amount);
        if (isFinite(amt)) sum += amt;
      }
    }
    return sum;
  }

  function pendingTotal(state) {
    if (!state || typeof state !== "object" || !Array.isArray(state.pendingCoins)) return 0;
    var sum = 0;
    for (var i = 0; i < state.pendingCoins.length; i++) {
      var amt = Number(state.pendingCoins[i] && state.pendingCoins[i].amount);
      if (isFinite(amt)) sum += amt;
    }
    return sum;
  }

  function ensureDaily(state) {
    if (!state.daily || typeof state.daily !== "object") {
      state.daily = { giftDate: "", giftAmount: 0, walkDate: "", walkEarned: 0 };
    }
    if (typeof state.daily.giftDate !== "string") state.daily.giftDate = "";
    if (typeof state.daily.giftAmount !== "number" || !isFinite(state.daily.giftAmount)) state.daily.giftAmount = 0;
    if (typeof state.daily.walkDate !== "string") state.daily.walkDate = "";
    if (typeof state.daily.walkEarned !== "number" || !isFinite(state.daily.walkEarned)) state.daily.walkEarned = 0;
    return state.daily;
  }

  function ensureOwned(state) {
    if (!state.owned || typeof state.owned !== "object") state.owned = {};
    return state.owned;
  }

  function eventDate(e) {
    if (typeof e.date === "string" && e.date) return e.date;
    return localDate(e.ts || 0);
  }

  function eventSection(e) {
    if (typeof e.section === "string" && e.section) return e.section;
    if (typeof e.exerciseId === "string" && e.exerciseId) return e.exerciseId.split("-")[0];
    return "";
  }

  function findById(ledger, id) {
    for (var i = 0; i < ledger.length; i++) {
      if (ledger[i] && ledger[i].id === id) return ledger[i];
    }
    return null;
  }

  function balance(state) {
    if (!state || typeof state !== "object") return 0;
    var ledger = ensureLedger(state);
    var sum = 0;
    for (var i = 0; i < ledger.length; i++) {
      var amt = Number(ledger[i] && ledger[i].amount);
      if (isFinite(amt)) sum += amt;
    }
    state.coins = sum;
    return sum;
  }

  function firstEventsSum(ledger, section) {
    var sum = 0;
    for (var i = 0; i < ledger.length; i++) {
      var e = ledger[i];
      if (!e || e.type !== "first") continue;
      if (section != null && eventSection(e) !== section) continue;
      var amt = Number(e.amount);
      if (isFinite(amt)) sum += amt;
    }
    return sum;
  }

  function walkSumForDate(ledger, date) {
    var sum = 0;
    for (var i = 0; i < ledger.length; i++) {
      var e = ledger[i];
      if (!e || e.type !== "walk") continue;
      if (eventDate(e) !== date) continue;
      var amt = Number(e.amount);
      if (isFinite(amt)) sum += amt;
    }
    return sum;
  }

  function giftSumForDate(ledger, date) {
    var sum = 0;
    for (var i = 0; i < ledger.length; i++) {
      var e = ledger[i];
      if (!e || e.type !== "gift") continue;
      if (eventDate(e) !== date) continue;
      var amt = Number(e.amount);
      if (isFinite(amt)) sum += amt;
    }
    return sum;
  }

  // Раскладка суммы награды на монетки-номиналы 1/2/5/10:
  // 2–6 монеток, сумма точно равна amount, набор случайный (rng/seed).
  function decomposeReward(amount, seedOrRng) {
    var n = Math.floor(Number(amount) || 0);
    if (n <= 0) return [];
    var rnd;
    if (typeof seedOrRng === "function") rnd = seedOrRng;
    else if (F.Util && typeof F.Util.rng === "function") {
      rnd = F.Util.rng(seedOrRng != null ? seedOrRng : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0));
    } else rnd = Math.random;
    var combos = [];
    function rec(rem, idx, acc) {
      if (rem === 0) {
        if (acc.length >= 2 || n === 1) combos.push(acc.slice());
        return;
      }
      if (acc.length >= MAX_PIECES || idx < 0) return;
      var d = COIN_DENOMS[idx];
      if (d > rem) { rec(rem, idx - 1, acc); return; }
      var maxCount = Math.min(Math.floor(rem / d), MAX_PIECES - acc.length);
      for (var c = maxCount; c >= 0; c--) {
        var q;
        for (q = 0; q < c; q++) acc.push(d);
        rec(rem - c * d, idx - 1, acc);
        if (c > 0) acc.splice(acc.length - c, c);
      }
    }
    rec(n, COIN_DENOMS.length - 1, []);
    var pieces;
    if (combos.length) {
      var pickIdx = Math.floor(rnd() * combos.length);
      if (pickIdx >= combos.length) pickIdx = combos.length - 1;
      if (pickIdx < 0) pickIdx = 0;
      pieces = combos[pickIdx].slice();
    } else {
      pieces = [];
      var rest = n;
      for (var i = COIN_DENOMS.length - 1; i >= 0; i--) {
        while (rest >= COIN_DENOMS[i] && pieces.length < MAX_PIECES) {
          pieces.push(COIN_DENOMS[i]);
          rest -= COIN_DENOMS[i];
        }
      }
      while (rest > 0) {
        var d0 = rest >= 10 ? 10 : (rest >= 5 ? 5 : (rest >= 2 ? 2 : 1));
        pieces.push(d0);
        rest -= d0;
      }
    }
    for (var si = pieces.length - 1; si > 0; si--) {
      var j = Math.floor(rnd() * (si + 1));
      var tmp = pieces[si];
      pieces[si] = pieces[j];
      pieces[j] = tmp;
    }
    return pieces;
  }

  function choosePieces(amount, opts, seedStr) {
    opts = opts || {};
    if (Array.isArray(opts.pieces)) {
      var custom = [];
      var sum = 0;
      var ok = opts.pieces.length >= 1 && opts.pieces.length <= MAX_PIECES;
      for (var i = 0; i < opts.pieces.length && ok; i++) {
        var v = Math.floor(Number(opts.pieces[i]) || 0);
        if (!DENOM_FLAG[v]) ok = false;
        custom.push(v);
        sum += v;
      }
      if (ok && sum === amount) return custom;
    }
    var rnd;
    if (opts.seed != null) {
      rnd = (F.Util && typeof F.Util.rng === "function") ? F.Util.rng(opts.seed) : Math.random;
    } else {
      rewardNonce++;
      var seed = seedStr + ":" + rewardNonce + ":" + Math.floor(Math.random() * 0x7fffffff);
      rnd = (F.Util && typeof F.Util.rng === "function") ? F.Util.rng(seed) : Math.random;
    }
    return decomposeReward(amount, rnd);
  }

  function makePieceCoins(basePcId, exerciseId, section, amount, firstTry, isRepeat, ts, opts) {
    var baseEvent = isRepeat
      ? ("walk:" + exerciseId + ":" + ts)
      : ("first:" + exerciseId);
    var pieces = choosePieces(amount, opts, basePcId + ":" + ts);
    var coins = [];
    for (var k = 0; k < pieces.length; k++) {
      coins.push({
        id: basePcId + ":" + (k + 1),
        exerciseId: exerciseId,
        section: section,
        amount: pieces[k],
        firstTry: !!firstTry,
        isRepeat: !!isRepeat,
        createdAt: ts
      });
    }
    return { pieces: pieces, coins: coins, baseEvent: baseEvent };
  }

  // Награда за упражнение не зачисляется сразу: в pendingCoins кладётся «пакет» из монеток-номиналов
  // (pc:<ex>:first:<k> / pc:<ex>:walk:<ts>:<k>), сумма которых равна награде (20 или 10).
  // В журнал (ledger) события first:<ex>#k / walk:<ex>:<ts>#k попадают только при сборе.
  function rewardExercise(state, opts) {
    opts = opts || {};
    var exerciseId = opts.exerciseId;
    if (!state || typeof state !== "object" || typeof exerciseId !== "string" || !exerciseId) {
      return { amount: 0, event: null, pendingCoin: null, pendingCoins: [], pieces: [] };
    }
    var ts = toMs(opts.now);
    var date = localDate(ts);
    var firstTry = !!opts.firstTry;
    var isRepeat = !!opts.isRepeat;
    // M9-1: errors — реальное число ошибок; без него старые вызовы считают 0/1 (firstTry?0:1).
    var errors = (typeof opts.errors === "number" && isFinite(opts.errors) && opts.errors >= 0)
      ? Math.floor(opts.errors)
      : (firstTry ? 0 : 1);
    var section = (typeof opts.section === "string" && opts.section) ? opts.section : exerciseId.split("-")[0];
    var ledger = ensureLedger(state);
    var pending = ensurePending(state);
    var daily = ensureDaily(state);

    if (!isRepeat) {
      var firstId = "first:" + exerciseId;
      var existingFirst = findById(ledger, firstId) || ledgerHasEventBase(ledger, firstId);
      if (existingFirst) {
        return { amount: 0, event: existingFirst, id: firstId, duplicate: true, pendingCoin: null, pendingCoins: [], pieces: [] };
      }
      var pendingId = "pc:" + exerciseId + ":first";
      var existingPending = findPendingById(pending, pendingId) || pendingContainsBaseEventId(pending, firstId);
      if (existingPending) {
        return { amount: 0, event: null, id: pendingId, duplicate: true, pendingCoin: existingPending, pendingCoins: [], pieces: [] };
      }
      // Шкала M10 (×10): 0 ошибок → +20, ровно 1 ошибка → +10, 2+ ошибок → 0 без pending/ledger.
      var baseFirst = errors === 0 ? FIRST_TRY : (errors === 1 ? FIRST_OTHER : 0);
      if (baseFirst <= 0) {
        return { amount: 0, event: null, id: pendingId, zeroByMistakes: true, pendingCoin: null, pendingCoins: [], pieces: [] };
      }
      var sectionUsed = firstEventsSum(ledger, section) + pendingFirstSum(pending, section);
      var courseUsed = firstEventsSum(ledger, null) + pendingFirstSum(pending, null);
      var room = Math.max(0, Math.min(SECTION_CAP - sectionUsed, COURSE_CAP - courseUsed));
      var amountFirst = Math.min(baseFirst, room);
      if (amountFirst <= 0) {
        return { amount: 0, event: null, id: pendingId, capped: true, pendingCoin: null, pendingCoins: [], pieces: [] };
      }
      var madeF = makePieceCoins(pendingId, exerciseId, section, amountFirst, firstTry, false, ts, opts);
      for (var fi = 0; fi < madeF.coins.length; fi++) pending.push(madeF.coins[fi]);
      return {
        amount: amountFirst, event: null, id: madeF.coins[0].id,
        pendingCoin: madeF.coins[0], pendingCoins: madeF.coins, pieces: madeF.pieces.slice(), groupId: pendingId
      };
    }

    var walkBaseEvent = "walk:" + exerciseId + ":" + ts;
    var existingWalk = findById(ledger, walkBaseEvent) || ledgerHasEventBase(ledger, walkBaseEvent);
    if (existingWalk) {
      return { amount: 0, event: existingWalk, id: walkBaseEvent, duplicate: true, pendingCoin: null, pendingCoins: [], pieces: [] };
    }
    var pendingWalkId = "pc:" + exerciseId + ":walk:" + ts;
    var existingPendingWalk = findPendingById(pending, pendingWalkId) || pendingContainsBaseEventId(pending, walkBaseEvent);
    if (existingPendingWalk) {
      return { amount: 0, event: null, id: pendingWalkId, duplicate: true, pendingCoin: existingPendingWalk, pendingCoins: [], pieces: [] };
    }
    if (!firstTry) {
      return { amount: 0, event: null, id: walkBaseEvent, pendingCoin: null, pendingCoins: [], pieces: [] };
    }

    var storedDate = daily.walkDate;
    var earned;
    if (storedDate === date) {
      earned = Math.max(daily.walkEarned, walkSumForDate(ledger, date));
    } else if (storedDate && date < storedDate) {
      earned = REPEAT_DAILY_LIMIT;
    } else {
      earned = walkSumForDate(ledger, date);
    }
    earned += pendingWalkSumForDate(pending, date);
    var remaining = Math.max(0, REPEAT_DAILY_LIMIT - earned);
    var amountWalk = Math.min(REPEAT_FIRST_TRY, remaining);
    if (amountWalk <= 0) {
      return { amount: 0, event: null, id: walkBaseEvent, limited: true, pendingCoin: null, pendingCoins: [], pieces: [] };
    }
    var madeW = makePieceCoins(pendingWalkId, exerciseId, section, amountWalk, true, true, ts, opts);
    for (var wi = 0; wi < madeW.coins.length; wi++) pending.push(madeW.coins[wi]);
    return {
      amount: amountWalk, event: null, id: madeW.coins[0].id,
      pendingCoin: madeW.coins[0], pendingCoins: madeW.coins, pieces: madeW.pieces.slice(), groupId: pendingWalkId
    };
  }

  // Сбор монетки (кусочка, слитой или старой одиночной): переносит её части в ledger ровно один раз.
  function collectPending(state, coinId, now) {
    if (!state || typeof state !== "object" || typeof coinId !== "string" || !coinId) {
      return { ok: false, reason: "unknown", amount: 0, event: null, coinId: coinId || null };
    }
    var pending = ensurePending(state);
    var ledger = ensureLedger(state);
    var daily = ensureDaily(state);
    var idx = -1;
    for (var i = 0; i < pending.length; i++) {
      if (pending[i] && pending[i].id === coinId) { idx = i; break; }
    }
    if (idx === -1) {
      var guessed = null;
      var mFirst = /^pc:([a-z][a-z0-9]*-\d{1,3}):first(?::(\d+))?$/i.exec(coinId);
      var mWalk = /^pc:([a-z][a-z0-9]*-\d{1,3}):walk:(\d+)(?::(\d+))?$/i.exec(coinId);
      for (var g = 0; g < ledger.length; g++) {
        var le = ledger[g];
        if (!le || typeof le.id !== "string") continue;
        if (mFirst) {
          var fId = "first:" + mFirst[1] + (mFirst[2] ? ("#" + parseInt(mFirst[2], 10)) : "");
          if (le.id === fId) guessed = le;
        }
        if (mWalk) {
          var wId = "walk:" + mWalk[1] + ":" + mWalk[2] + (mWalk[3] ? ("#" + parseInt(mWalk[3], 10)) : "");
          if (le.id === wId) guessed = le;
        }
      }
      return {
        ok: !!guessed,
        duplicate: !!guessed,
        reason: guessed ? null : "missing",
        amount: 0,
        event: guessed,
        coinId: coinId,
        balance: balance(state)
      };
    }
    var coin = pending[idx];
    pending.splice(idx, 1);
    var parts = partsOf(coin);
    var total = 0;
    var events = [];
    var lastEvent = null;
    var dup = false;
    for (var p = 0; p < parts.length; p++) {
      var part = parts[p];
      if (!part) continue;
      var evId = pendingEventId(part);
      var existing = findById(ledger, evId);
      if (existing) {
        dup = true;
        if (!lastEvent) lastEvent = existing;
        continue;
      }
      var amt = Math.floor(Number(part.amount) || 0);
      if (amt <= 0) continue;
      var ts = toMs(part.createdAt);
      var date = localDate(ts);
      var ev = {
        id: evId,
        type: part.isRepeat ? "walk" : "first",
        amount: amt,
        ts: ts,
        date: date,
        exerciseId: part.exerciseId,
        section: part.section,
        firstTry: part.isRepeat ? true : !!part.firstTry
      };
      ledger.push(ev);
      events.push(ev);
      lastEvent = ev;
      total += amt;
      if (part.isRepeat) {
        var ledgerWalk = walkSumForDate(ledger, date);
        if (daily.walkDate === date) daily.walkEarned = ledgerWalk;
        else if (!daily.walkDate || date > daily.walkDate) {
          daily.walkDate = date;
          daily.walkEarned = ledgerWalk;
        }
      }
    }
    balance(state);
    return {
      ok: true,
      duplicate: dup && total === 0,
      amount: total,
      event: lastEvent,
      events: events,
      id: lastEvent ? lastEvent.id : null,
      coinId: coinId,
      balance: state.coins
    };
  }

  // Слияние двух ожидающих монеток в одну: суммы складываются, исходные монетки
  // сохраняются в parts и попадают в журнал только при сборе (collectPending).
  function mergePending(state, idA, idB, now) {
    if (!state || typeof state !== "object" || typeof idA !== "string" || !idA || typeof idB !== "string" || !idB) {
      return { ok: false, reason: "unknown", amount: 0, id: null };
    }
    if (idA === idB) return { ok: false, reason: "same", amount: 0, id: null };
    var pending = ensurePending(state);
    var ledger = ensureLedger(state);
    var ia = -1, ib = -1;
    for (var i = 0; i < pending.length; i++) {
      if (!pending[i]) continue;
      if (pending[i].id === idA) ia = i;
      if (pending[i].id === idB) ib = i;
    }
    if (ia === -1 || ib === -1) return { ok: false, reason: "missing", amount: 0, id: null };
    var coinA = pending[ia];
    var coinB = pending[ib];
    var partsA = partsOf(coinA);
    var partsB = partsOf(coinB);
    if (partsA.length + partsB.length > MAX_PARTS) {
      return { ok: false, reason: "max-parts", amount: 0, id: null };
    }
    var all = partsA.concat(partsB);
    var seenEv = {};
    var mergedParts = [];
    var total = 0;
    for (var p = 0; p < all.length; p++) {
      var src = all[p];
      if (!src) continue;
      var evId = pendingEventId(src);
      if (!evId || seenEv[evId] || findById(ledger, evId)) {
        return { ok: false, reason: "duplicate", amount: 0, id: null };
      }
      seenEv[evId] = true;
      var amount = Math.floor(Number(src.amount) || 0);
      if (amount < 1) return { ok: false, reason: "amount", amount: 0, id: null };
      mergedParts.push({
        id: src.id,
        exerciseId: src.exerciseId,
        section: src.section,
        amount: amount,
        firstTry: !!src.firstTry,
        isRepeat: !!src.isRepeat,
        createdAt: src.createdAt
      });
      total += amount;
    }
    if (!mergedParts.length) return { ok: false, reason: "empty", amount: 0, id: null };
    var first = mergedParts[0];
    var merged = {
      id: first.id,
      exerciseId: first.exerciseId,
      section: first.section,
      amount: total,
      firstTry: first.firstTry,
      isRepeat: first.isRepeat,
      createdAt: first.createdAt,
      parts: mergedParts
    };
    var lo = Math.min(ia, ib);
    var hi = Math.max(ia, ib);
    pending.splice(hi, 1);
    pending.splice(lo, 1, merged);
    balance(state);
    return {
      ok: true,
      id: merged.id,
      amount: merged.amount,
      merged: merged,
      absorbedId: lo === ia ? idB : idA,
      at: toMs(now)
    };
  }

  function collectAllPending(state, now) {
    if (!state || typeof state !== "object") return { ok: false, amount: 0, events: [], collected: 0 };
    var ids = [];
    var pending = ensurePending(state);
    for (var i = 0; i < pending.length; i++) {
      if (pending[i] && typeof pending[i].id === "string") ids.push(pending[i].id);
    }
    var total = 0;
    var events = [];
    var collected = 0;
    for (var k = 0; k < ids.length; k++) {
      var res = collectPending(state, ids[k], now);
      if (res && res.ok && res.amount > 0) {
        total += res.amount;
        collected++;
        if (res.event) events.push(res.event);
      }
    }
    return { ok: true, amount: total, events: events, collected: collected, balance: balance(state) };
  }

  function applyDailyGift(state, now) {
    if (!state || typeof state !== "object") return { amount: 0, event: null };
    var ts = toMs(now);
    var date = localDate(ts);
    var ledger = ensureLedger(state);
    var daily = ensureDaily(state);
    var id = "gift:" + date;
    var existing = findById(ledger, id);
    if (existing) {
      daily.giftDate = date;
      daily.giftAmount = Math.max(0, Math.min(GIFT_AMOUNT, Number(existing.amount) || 0));
      return { amount: 0, event: existing, id: id, duplicate: true };
    }
    if (daily.giftDate === date) {
      return { amount: 0, event: null, id: id, duplicate: true };
    }
    if (daily.giftDate && date < daily.giftDate) {
      return { amount: 0, event: null, id: id, blocked: true };
    }
    var ev = {
      id: id,
      type: "gift",
      amount: GIFT_AMOUNT,
      ts: ts,
      date: date
    };
    ledger.push(ev);
    daily.giftDate = date;
    daily.giftAmount = GIFT_AMOUNT;
    balance(state);
    return { amount: GIFT_AMOUNT, event: ev, id: id };
  }

  function ownedCount(state, itemId) {
    if (!state || typeof state !== "object" || !state.owned || typeof state.owned !== "object") return 0;
    var v = Number(state.owned[itemId]);
    if (!isFinite(v) || v <= 0) return 0;
    return Math.floor(v);
  }

  function itemIsValid(item) {
    if (!item || typeof item !== "object") return false;
    if (typeof item.id !== "string" || !item.id) return false;
    if (typeof item.price !== "number" || !isFinite(item.price) || item.price < 0) return false;
    if (item.limit != null && (typeof item.limit !== "number" || !isFinite(item.limit) || item.limit < 0)) return false;
    return true;
  }

  function canBuy(state, item) {
    if (!itemIsValid(item)) return { ok: false, reason: "unknown" };
    if (item.limit != null && ownedCount(state, item.id) >= item.limit) {
      return { ok: false, reason: "limit" };
    }
    var bal = balance(state);
    if (bal < item.price) {
      return { ok: false, reason: "coins", missing: item.price - bal };
    }
    return { ok: true };
  }

  function findBuyByTx(ledger, txId) {
    for (var i = 0; i < ledger.length; i++) {
      var e = ledger[i];
      if (e && e.type === "buy" && e.txId === txId) return e;
    }
    return null;
  }

  function buy(state, item, now, eventIdOpt) {
    if (!state || typeof state !== "object") return { ok: false, reason: "unknown" };
    if (!itemIsValid(item)) return { ok: false, reason: "unknown" };
    var ledger = ensureLedger(state);
    var txId = null;
    if (typeof eventIdOpt === "string" && eventIdOpt) txId = eventIdOpt;
    else if (eventIdOpt && typeof eventIdOpt === "object") {
      if (typeof eventIdOpt.eventId === "string" && eventIdOpt.eventId) txId = eventIdOpt.eventId;
      else if (typeof eventIdOpt.txId === "string" && eventIdOpt.txId) txId = eventIdOpt.txId;
    }

    if (txId) {
      var dupEvent = findBuyByTx(ledger, txId);
      if (dupEvent) {
        return { ok: true, duplicate: true, event: dupEvent, balance: balance(state) };
      }
    }

    var check = canBuy(state, item);
    if (!check.ok) {
      var fail = { ok: false, reason: check.reason };
      if (check.reason === "coins") fail.missing = check.missing;
      return fail;
    }

    var ts = toMs(now);
    var date = localDate(ts);
    var bal = balance(state);
    if (bal - item.price < 0) {
      return { ok: false, reason: "coins", missing: item.price - bal };
    }
    var owned = ensureOwned(state);
    buyNonce++;
    var id = "buy:" + item.id + ":" + ts + ":" + buyNonce.toString(36) + Math.floor(Math.random() * 0x10000).toString(36);
    var ev = {
      id: id,
      type: "buy",
      amount: -item.price,
      ts: ts,
      date: date,
      itemId: item.id
    };
    if (txId) ev.txId = txId;
    owned[item.id] = ownedCount(state, item.id) + 1;
    ledger.push(ev);
    state.coins = balance(state);
    return { ok: true, event: ev, balance: state.coins, duplicate: false };
  }

  function verify(state) {
    var errors = [];
    if (!state || typeof state !== "object") {
      return { ok: false, errors: ["Состояние не является объектом."] };
    }
    if (!Array.isArray(state.ledger)) {
      return { ok: false, errors: ["Журнал операций отсутствует."] };
    }
    if (typeof state.coins !== "number" || !isFinite(state.coins)) {
      errors.push("Баланс монет отсутствует или не является числом.");
    }

    var seen = {};
    var seenTx = {};
    var running = 0;
    var walkByDate = {};
    var giftByDate = {};
    var firstBySection = {};
    var firstTotal = 0;
    var groups = {};

    function addGroup(base, info) {
      var g = groups[base];
      if (!g) {
        g = groups[base] = {
          kind: info.kind, exerciseId: info.exerciseId, firstTry: info.firstTry,
          sum: 0, pieceK: {}, hasLegacy: false, hasPiece: false
        };
      }
      if (info.kind === "first" && g.kind === "first" && g.firstTry !== info.firstTry) {
        errors.push("У награды " + base + " разные признаки firstTry.");
      }
      if (info.piece != null) {
        if (g.pieceK[info.piece]) errors.push("Повторяющаяся монетка награды: " + base + "#" + info.piece + ".");
        g.pieceK[info.piece] = true;
        g.hasPiece = true;
      } else {
        if (g.hasLegacy) errors.push("Повторяющаяся награда: " + base + ".");
        g.hasLegacy = true;
      }
      g.sum += info.sum;
    }

    for (var i = 0; i < state.ledger.length; i++) {
      var ev = state.ledger[i];
      if (!ev || typeof ev !== "object") {
        errors.push("Запись журнала №" + (i + 1) + " повреждена.");
        continue;
      }
      if (typeof ev.id !== "string" || !ev.id) {
        errors.push("Запись журнала №" + (i + 1) + " без идентификатора.");
        continue;
      }
      if (seen[ev.id]) errors.push("Повторяющийся идентификатор события: " + ev.id + ".");
      seen[ev.id] = true;

      if (typeof ev.type !== "string" || !EVENT_TYPES[ev.type]) {
        errors.push("Неизвестный тип события: " + String(ev.type) + " (" + ev.id + ").");
        continue;
      }
      if (typeof ev.amount !== "number" || !isFinite(ev.amount) || Math.floor(ev.amount) !== ev.amount) {
        errors.push("Некорректная сумма события " + ev.id + ".");
        continue;
      }
      var amt = ev.amount;
      if (ev.type === "buy") {
        if (amt > 0) errors.push("Покупка " + ev.id + " увеличивает баланс.");
        if (typeof ev.id !== "string" || ev.id.indexOf("buy:") !== 0) {
          errors.push("Покупка с некорректным id: " + ev.id + ".");
        }
        if (typeof ev.itemId !== "string" || !ev.itemId) {
          errors.push("Покупка " + ev.id + " без товара.");
        }
        if (ev.txId !== undefined && ev.txId !== null) {
          if (typeof ev.txId !== "string" || !ev.txId) {
            errors.push("Покупка " + ev.id + " с некорректным txId.");
          } else {
            if (seenTx[ev.txId]) errors.push("Повторяющийся txId покупки: " + ev.txId + ".");
            seenTx[ev.txId] = true;
          }
        }
      } else {
        if (amt < 0) errors.push("Доход " + ev.id + " отрицательный.");
        if (ev.txId !== undefined && ev.txId !== null) {
          errors.push("Поле txId допустимо только у покупки: " + ev.id + ".");
        }
        if (ev.type === "gift") {
          if (amt > GIFT_AMOUNT) errors.push("Подарок " + ev.id + " больше " + GIFT_AMOUNT + " монет.");
          var gd = eventDate(ev);
          if (typeof ev.id !== "string" || ev.id !== "gift:" + gd) {
            errors.push("Подарок с некорректным id: " + ev.id + ".");
          }
          giftByDate[gd] = (giftByDate[gd] || 0) + amt;
          if (giftByDate[gd] > GIFT_AMOUNT) {
            errors.push("Подарок за " + gd + " превышает " + GIFT_AMOUNT + " монет.");
          }
        } else if (ev.type === "walk") {
          var wm = WALK_EVENT_RE.exec(ev.id);
          var wPiece = wm && wm[3] != null ? parseInt(wm[3], 10) : null;
          if (typeof ev.exerciseId !== "string" || !ev.exerciseId) {
            errors.push("Повтор " + ev.id + " без упражнения.");
          }
          if (!wm || ev.id.indexOf("walk:") !== 0) {
            errors.push("Повтор с некорректным id: " + ev.id + ".");
          } else if (typeof ev.exerciseId === "string" && ev.exerciseId && ev.exerciseId !== wm[1]) {
            errors.push("Повтор " + ev.id + " не совпадает с упражнением.");
          }
          if (wPiece != null) {
            if (wPiece < 1 || wPiece > MAX_PIECES) errors.push("Повтор " + ev.id + " с некорректным номером монетки.");
            if (!DENOM_FLAG[amt]) errors.push("Монетка повтора " + ev.id + " с некорректным номиналом " + amt + ".");
          } else if (amt > REPEAT_FIRST_TRY) {
            errors.push("Повтор " + ev.id + " больше " + REPEAT_FIRST_TRY + " монет.");
          }
          if (wm) addGroup("walk:" + wm[1] + ":" + wm[2], { kind: "walk", exerciseId: wm[1], firstTry: true, piece: wPiece, sum: amt });
          var wd = eventDate(ev);
          walkByDate[wd] = (walkByDate[wd] || 0) + amt;
          if (walkByDate[wd] > REPEAT_DAILY_LIMIT) {
            errors.push("Повторы за " + wd + " превышают " + REPEAT_DAILY_LIMIT + " монет.");
          }
        } else if (ev.type === "first") {
          var fm = FIRST_EVENT_RE.exec(ev.id);
          var fPiece = fm && fm[2] != null ? parseInt(fm[2], 10) : null;
          var maxFirst = ev.firstTry === true ? FIRST_TRY : FIRST_OTHER;
          if (typeof ev.exerciseId !== "string" || !ev.exerciseId) {
            errors.push("Первое завершение " + ev.id + " без упражнения.");
          }
          if (!fm) {
            errors.push("Первое завершение с некорректным id: " + ev.id + ".");
          } else if (typeof ev.exerciseId === "string" && ev.exerciseId && ev.exerciseId !== fm[1]) {
            errors.push("Первое завершение " + ev.id + " не совпадает с упражнением.");
          }
          if (fPiece != null) {
            if (fPiece < 1 || fPiece > MAX_PIECES) errors.push("Первое завершение " + ev.id + " с некорректным номером монетки.");
            if (!DENOM_FLAG[amt]) errors.push("Монетка " + ev.id + " с некорректным номиналом " + amt + ".");
          } else if (amt > maxFirst) {
            errors.push("Первое завершение " + ev.id + " больше допустимой награды.");
          }
          if (fm) addGroup("first:" + fm[1], { kind: "first", exerciseId: fm[1], firstTry: ev.firstTry === true, piece: fPiece, sum: amt });
          var sec = eventSection(ev);
          firstBySection[sec] = (firstBySection[sec] || 0) + amt;
          if (firstBySection[sec] > SECTION_CAP) {
            errors.push("Раздел " + sec + " заработал больше " + SECTION_CAP + " монет.");
          }
          firstTotal += amt;
          if (firstTotal > COURSE_CAP) {
            errors.push("Курс заработал больше " + COURSE_CAP + " монет.");
          }
        }
      }
      running += amt;
      if (running < 0) {
        errors.push("Баланс стал отрицательным после события " + ev.id + ".");
      }
    }

    if (typeof state.coins === "number" && isFinite(state.coins) && state.coins !== running) {
      errors.push("Баланс " + state.coins + " не совпадает с суммой журнала " + running + ".");
    }

    if (state.daily && typeof state.daily === "object") {
      var d = state.daily;
      if (typeof d.walkEarned !== "number" || d.walkEarned < 0 || d.walkEarned > REPEAT_DAILY_LIMIT) {
        errors.push("Дневной лимит повторов вне диапазона 0–" + REPEAT_DAILY_LIMIT + ".");
      } else if (d.walkDate) {
        if (d.walkEarned !== (walkByDate[d.walkDate] || 0)) {
          errors.push("Дневной лимит повторов не совпадает с журналом за " + d.walkDate + ".");
        }
      }
      if (typeof d.giftAmount !== "number" || d.giftAmount < 0 || d.giftAmount > GIFT_AMOUNT) {
        errors.push("Дневной подарок вне диапазона 0–" + GIFT_AMOUNT + ".");
      } else if (d.giftDate) {
        if (d.giftAmount !== (giftByDate[d.giftDate] || 0)) {
          errors.push("Дневной подарок не совпадает с журналом за " + d.giftDate + ".");
        }
      }
    }

    if (state.owned && typeof state.owned === "object") {
      for (var k in state.owned) {
        if (!Object.prototype.hasOwnProperty.call(state.owned, k)) continue;
        var oc = state.owned[k];
        if (typeof oc !== "number" || !isFinite(oc) || oc < 0 || Math.floor(oc) !== oc) {
          errors.push("Некорректное количество товара: " + k + ".");
        }
      }
    }

    // pendingCoins: необязательный список (старые сохранения без него валидны),
    // в доход не входит, но лимиты резервирует.
    if (state.pendingCoins !== undefined && state.pendingCoins !== null) {
      if (!Array.isArray(state.pendingCoins)) {
        errors.push("Список ожидающих монеток повреждён.");
      } else {
        var seenPending = {};
        var seenPendingEvent = {};
        var pendingBySection = {};
        var pendingFirstTotal = 0;
        var pendingByWalkDate = {};
        function checkPendingPart(part) {
          if (typeof part.id !== "string" || !part.id) {
            errors.push("Ожидающая монетка без идентификатора.");
            return false;
          }
          var label = part.id;
          if (seenPending[label]) errors.push("Повторяющийся идентификатор монетки: " + label + ".");
          seenPending[label] = true;
          if (typeof part.exerciseId !== "string" || !part.exerciseId) {
            errors.push("Монетка " + label + " без упражнения.");
            return false;
          }
          if (typeof part.section !== "string" || !part.section || part.section !== part.exerciseId.split("-")[0]) {
            errors.push("Монетка " + label + " с некорректным разделом.");
          }
          if (typeof part.isRepeat !== "boolean" || typeof part.firstTry !== "boolean") {
            errors.push("Монетка " + label + " без признаков firstTry/isRepeat.");
            return false;
          }
          if (typeof part.createdAt !== "number" || !isFinite(part.createdAt) || part.createdAt < 0) {
            errors.push("Монетка " + label + " с некорректным временем.");
            return false;
          }
          if (typeof part.amount !== "number" || !isFinite(part.amount) || Math.floor(part.amount) !== part.amount) {
            errors.push("Монетка " + label + " с некорректной суммой.");
            return false;
          }
          var info = parsePendingId(part.id);
          if (!info || part.id !== "pc:" + part.exerciseId + ":" +
            (part.isRepeat ? ("walk:" + part.createdAt) : "first") +
            (info && info.piece != null ? (":" + info.piece) : "")) {
            errors.push("Монетка с некорректным id: " + part.id + ".");
            return false;
          }
          if (info.isRepeat !== part.isRepeat) {
            errors.push("Монетка " + label + " с некорректным признаком повтора.");
          }
          var isPiece = info.piece != null;
          if (isPiece) {
            if (info.piece < 1 || info.piece > MAX_PIECES) {
              errors.push("Монетка " + label + " с некорректным номером.");
            }
            if (!DENOM_FLAG[part.amount]) {
              errors.push("Монетка " + label + " с некорректным номиналом " + part.amount + ".");
            }
          }
          var derivedId = pendingEventId(part);
          if (seen[derivedId]) {
            errors.push("Монетка " + label + " уже собрана в журнале.");
          }
          if (seenPendingEvent[derivedId]) {
            errors.push("Повторяющаяся ожидающая монетка: " + derivedId + ".");
          }
          seenPendingEvent[derivedId] = true;
          if (part.isRepeat) {
            if (!isPiece && (part.amount < 1 || part.amount > REPEAT_FIRST_TRY)) {
              errors.push("Монетка повтора " + label + " вне диапазона 1–" + REPEAT_FIRST_TRY + ".");
            }
            var pwd = localDate(part.createdAt);
            pendingByWalkDate[pwd] = (pendingByWalkDate[pwd] || 0) + part.amount;
          } else {
            if (!isPiece) {
              var maxPc = part.firstTry ? FIRST_TRY : FIRST_OTHER;
              if (part.amount < 1 || part.amount > maxPc) {
                errors.push("Монетка " + label + " вне диапазона 1–" + maxPc + ".");
              }
            }
            pendingBySection[part.section] = (pendingBySection[part.section] || 0) + part.amount;
            pendingFirstTotal += part.amount;
          }
          addGroup(pendingBaseEventId(part), {
            kind: part.isRepeat ? "walk" : "first",
            exerciseId: part.exerciseId,
            firstTry: part.isRepeat ? true : !!part.firstTry,
            piece: info.piece,
            sum: part.amount
          });
          return true;
        }
        for (var pi = 0; pi < state.pendingCoins.length; pi++) {
          var pc = state.pendingCoins[pi];
          if (!pc || typeof pc !== "object") {
            errors.push("Запись ожидающей монетки №" + (pi + 1) + " повреждена.");
            continue;
          }
          if (typeof pc.id !== "string" || !pc.id) {
            errors.push("Ожидающая монетка №" + (pi + 1) + " без идентификатора.");
            continue;
          }
          if (Array.isArray(pc.parts)) {
            if (!pc.parts.length) {
              errors.push("Монетка " + pc.id + " без частей.");
              continue;
            }
            if (pc.parts.length > MAX_PARTS) {
              errors.push("Монетка " + pc.id + " содержит слишком много частей.");
              continue;
            }
            var partsOk = true;
            var partsSum = 0;
            for (var pp = 0; pp < pc.parts.length; pp++) {
              var part = pc.parts[pp];
              if (!part || typeof part !== "object" || Array.isArray(part)) {
                errors.push("Часть монетки " + pc.id + " повреждена.");
                partsOk = false;
                continue;
              }
              if (!checkPendingPart(part)) { partsOk = false; continue; }
              partsSum += part.amount;
            }
            if (!partsOk) continue;
            var head = pc.parts[0];
            if (pc.id !== head.id || pc.exerciseId !== head.exerciseId || pc.section !== head.section ||
              pc.firstTry !== head.firstTry || pc.isRepeat !== head.isRepeat || pc.createdAt !== head.createdAt) {
              errors.push("Монетка " + pc.id + " не совпадает со своей первой частью.");
            }
            if (pc.amount !== partsSum) {
              errors.push("Монетка " + pc.id + " с некорректной суммой частей.");
            }
            continue;
          }
          checkPendingPart(pc);
        }
        for (var ps in pendingBySection) {
          if (!Object.prototype.hasOwnProperty.call(pendingBySection, ps)) continue;
          if ((firstBySection[ps] || 0) + pendingBySection[ps] > SECTION_CAP) {
            errors.push("Раздел " + ps + " с учётом монеток заработал больше " + SECTION_CAP + " монет.");
          }
        }
        if (firstTotal + pendingFirstTotal > COURSE_CAP) {
          errors.push("Курс с учётом монеток заработал больше " + COURSE_CAP + " монет.");
        }
        for (var pd in pendingByWalkDate) {
          if (!Object.prototype.hasOwnProperty.call(pendingByWalkDate, pd)) continue;
          if ((walkByDate[pd] || 0) + pendingByWalkDate[pd] > REPEAT_DAILY_LIMIT) {
            errors.push("Повторы за " + pd + " с учётом монеток превышают " + REPEAT_DAILY_LIMIT + " монет.");
          }
        }
      }
    }

    // Лимиты по каждой награде-группе (включая ещё не собранные кусочки).
    for (var gb in groups) {
      if (!Object.prototype.hasOwnProperty.call(groups, gb)) continue;
      var grp = groups[gb];
      if (grp.hasLegacy && grp.hasPiece) {
        errors.push("Награда " + gb + " смешивает старую и новую разбивку.");
      }
      var cap = grp.kind === "walk" ? REPEAT_FIRST_TRY : (grp.firstTry ? FIRST_TRY : FIRST_OTHER);
      if (grp.sum > cap) {
        errors.push("Награда " + gb + " больше допустимой (" + grp.sum + " > " + cap + ").");
      }
    }

    return { ok: errors.length === 0, errors: errors };
  }

  F.Economy = {
    FIRST_TRY: FIRST_TRY,
    FIRST_OTHER: FIRST_OTHER,
    REPEAT_FIRST_TRY: REPEAT_FIRST_TRY,
    REPEAT_DAILY_LIMIT: REPEAT_DAILY_LIMIT,
    SECTION_CAP: SECTION_CAP,
    COURSE_CAP: COURSE_CAP,
    GIFT_AMOUNT: GIFT_AMOUNT,
    COIN_DENOMS: COIN_DENOMS,
    MAX_PIECES: MAX_PIECES,
    MAX_PARTS: MAX_PARTS,
    decomposeReward: decomposeReward,
    parsePendingId: parsePendingId,
    pendingEventId: pendingEventId,
    pendingBaseEventId: pendingBaseEventId,
    balance: balance,
    rewardExercise: rewardExercise,
    collectPending: collectPending,
    collectAllPending: collectAllPending,
    mergePending: mergePending,
    pendingTotal: pendingTotal,
    applyDailyGift: applyDailyGift,
    ownedCount: ownedCount,
    canBuy: canBuy,
    buy: buy,
    verify: verify
  };
})(window.Ferma = window.Ferma || {});
