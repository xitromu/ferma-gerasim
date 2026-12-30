(function (F) {
  "use strict";

  var FIRST_TRY = 2;
  var FIRST_OTHER = 1;
  var REPEAT_FIRST_TRY = 1;
  var REPEAT_DAILY_LIMIT = 10;
  var SECTION_CAP = 50;
  var COURSE_CAP = 300;
  var GIFT_AMOUNT = 5;
  var EVENT_TYPES = { "first": 1, "walk": 1, "gift": 1, "buy": 1 };

  var buyNonce = 0;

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

  function pendingEventId(coin) {
    if (!coin) return "";
    return coin.isRepeat
      ? ("walk:" + coin.exerciseId + ":" + coin.createdAt)
      : ("first:" + coin.exerciseId);
  }

  function findPendingById(pending, id) {
    for (var i = 0; i < pending.length; i++) {
      if (pending[i] && pending[i].id === id) return pending[i];
    }
    return null;
  }

  function pendingFirstSum(pending, section) {
    var sum = 0;
    for (var i = 0; i < pending.length; i++) {
      var c = pending[i];
      if (!c || c.isRepeat) continue;
      if (section != null && c.section !== section) continue;
      var amt = Number(c.amount);
      if (isFinite(amt)) sum += amt;
    }
    return sum;
  }

  function pendingWalkSumForDate(pending, date) {
    var sum = 0;
    for (var i = 0; i < pending.length; i++) {
      var c = pending[i];
      if (!c || !c.isRepeat) continue;
      if (localDate(c.createdAt) !== date) continue;
      var amt = Number(c.amount);
      if (isFinite(amt)) sum += amt;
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

  // Награда за упражнение не зачисляется сразу: в pendingCoins кладётся «летающая монетка».
  // В журнал (ledger) событие first:/walk: попадает только при сборе — collectPending.
  function rewardExercise(state, opts) {
    opts = opts || {};
    var exerciseId = opts.exerciseId;
    if (!state || typeof state !== "object" || typeof exerciseId !== "string" || !exerciseId) {
      return { amount: 0, event: null, pendingCoin: null };
    }
    var ts = toMs(opts.now);
    var date = localDate(ts);
    var firstTry = !!opts.firstTry;
    var isRepeat = !!opts.isRepeat;
    var section = (typeof opts.section === "string" && opts.section) ? opts.section : exerciseId.split("-")[0];
    var ledger = ensureLedger(state);
    var pending = ensurePending(state);
    var daily = ensureDaily(state);

    if (!isRepeat) {
      var firstId = "first:" + exerciseId;
      var existingFirst = findById(ledger, firstId);
      if (existingFirst) {
        return { amount: 0, event: existingFirst, id: firstId, duplicate: true, pendingCoin: null };
      }
      var pendingId = "pc:" + exerciseId + ":first";
      var existingPending = findPendingById(pending, pendingId);
      if (existingPending) {
        return { amount: 0, event: null, id: pendingId, duplicate: true, pendingCoin: existingPending };
      }
      var baseFirst = firstTry ? FIRST_TRY : FIRST_OTHER;
      var sectionUsed = firstEventsSum(ledger, section) + pendingFirstSum(pending, section);
      var courseUsed = firstEventsSum(ledger, null) + pendingFirstSum(pending, null);
      var room = Math.max(0, Math.min(SECTION_CAP - sectionUsed, COURSE_CAP - courseUsed));
      var amountFirst = Math.min(baseFirst, room);
      if (amountFirst <= 0) {
        return { amount: 0, event: null, id: pendingId, capped: true, pendingCoin: null };
      }
      var coinFirst = {
        id: pendingId,
        exerciseId: exerciseId,
        section: section,
        amount: amountFirst,
        firstTry: firstTry,
        isRepeat: false,
        createdAt: ts
      };
      pending.push(coinFirst);
      return { amount: amountFirst, event: null, id: pendingId, pendingCoin: coinFirst };
    }

    var walkId = "walk:" + exerciseId + ":" + ts;
    var existingWalk = findById(ledger, walkId);
    if (existingWalk) {
      return { amount: 0, event: existingWalk, id: walkId, duplicate: true, pendingCoin: null };
    }
    var pendingWalkId = "pc:" + exerciseId + ":walk:" + ts;
    var existingPendingWalk = findPendingById(pending, pendingWalkId);
    if (existingPendingWalk) {
      return { amount: 0, event: null, id: pendingWalkId, duplicate: true, pendingCoin: existingPendingWalk };
    }
    if (!firstTry) {
      return { amount: 0, event: null, id: walkId, pendingCoin: null };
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
      return { amount: 0, event: null, id: walkId, limited: true, pendingCoin: null };
    }
    var coinWalk = {
      id: pendingWalkId,
      exerciseId: exerciseId,
      section: section,
      amount: amountWalk,
      firstTry: true,
      isRepeat: true,
      createdAt: ts
    };
    pending.push(coinWalk);
    return { amount: amountWalk, event: null, id: pendingWalkId, pendingCoin: coinWalk };
  }

  // Сбор монетки: переносит pending-запись в ledger ровно один раз.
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
      for (var g = 0; g < ledger.length; g++) {
        if (ledger[g] && ledger[g].id && ledger[g].id.indexOf("first:") === 0 && "pc:" + ledger[g].exerciseId + ":first" === coinId) guessed = ledger[g];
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
    var evId = pendingEventId(coin);
    var existing = findById(ledger, evId);
    if (existing) {
      balance(state);
      return { ok: true, duplicate: true, amount: 0, event: existing, id: evId, coinId: coinId, balance: state.coins };
    }
    var ts = toMs(coin.createdAt);
    var date = localDate(ts);
    var ev = {
      id: evId,
      type: coin.isRepeat ? "walk" : "first",
      amount: Math.floor(Number(coin.amount) || 0),
      ts: ts,
      date: date,
      exerciseId: coin.exerciseId,
      section: coin.section,
      firstTry: coin.isRepeat ? true : !!coin.firstTry
    };
    ledger.push(ev);
    if (coin.isRepeat) {
      var ledgerWalk = walkSumForDate(ledger, date);
      if (daily.walkDate === date) daily.walkEarned = ledgerWalk;
      else if (!daily.walkDate || date > daily.walkDate) {
        daily.walkDate = date;
        daily.walkEarned = ledgerWalk;
      }
    }
    balance(state);
    return { ok: true, amount: ev.amount, event: ev, id: evId, coinId: coinId, balance: state.coins };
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
          if (amt > GIFT_AMOUNT) errors.push("Подарок " + ev.id + " больше 5 монет.");
          var gd = eventDate(ev);
          if (typeof ev.id !== "string" || ev.id !== "gift:" + gd) {
            errors.push("Подарок с некорректным id: " + ev.id + ".");
          }
          giftByDate[gd] = (giftByDate[gd] || 0) + amt;
          if (giftByDate[gd] > GIFT_AMOUNT) {
            errors.push("Подарок за " + gd + " превышает 5 монет.");
          }
        } else if (ev.type === "walk") {
          if (amt > REPEAT_FIRST_TRY) errors.push("Повтор " + ev.id + " больше 1 монеты.");
          if (typeof ev.exerciseId !== "string" || !ev.exerciseId) {
            errors.push("Повтор " + ev.id + " без упражнения.");
          }
          if (typeof ev.id !== "string" || ev.id.indexOf("walk:") !== 0) {
            errors.push("Повтор с некорректным id: " + ev.id + ".");
          }
          var wd = eventDate(ev);
          walkByDate[wd] = (walkByDate[wd] || 0) + amt;
          if (walkByDate[wd] > REPEAT_DAILY_LIMIT) {
            errors.push("Повторы за " + wd + " превышают 10 монет.");
          }
        } else if (ev.type === "first") {
          var maxFirst = ev.firstTry === true ? FIRST_TRY : FIRST_OTHER;
          if (amt > maxFirst) errors.push("Первое завершение " + ev.id + " больше допустимой награды.");
          if (typeof ev.exerciseId !== "string" || !ev.exerciseId) {
            errors.push("Первое завершение " + ev.id + " без упражнения.");
          } else if (ev.id !== "first:" + ev.exerciseId) {
            errors.push("Первое завершение с некорректным id: " + ev.id + ".");
          }
          var sec = eventSection(ev);
          firstBySection[sec] = (firstBySection[sec] || 0) + amt;
          if (firstBySection[sec] > SECTION_CAP) {
            errors.push("Раздел " + sec + " заработал больше 50 монет.");
          }
          firstTotal += amt;
          if (firstTotal > COURSE_CAP) {
            errors.push("Курс заработал больше 300 монет.");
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
        errors.push("Дневной лимит повторов вне диапазона 0–10.");
      } else if (d.walkDate) {
        if (d.walkEarned !== (walkByDate[d.walkDate] || 0)) {
          errors.push("Дневной лимит повторов не совпадает с журналом за " + d.walkDate + ".");
        }
      }
      if (typeof d.giftAmount !== "number" || d.giftAmount < 0 || d.giftAmount > GIFT_AMOUNT) {
        errors.push("Дневной подарок вне диапазона 0–5.");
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
          if (seenPending[pc.id]) errors.push("Повторяющийся идентификатор монетки: " + pc.id + ".");
          seenPending[pc.id] = true;
          if (typeof pc.exerciseId !== "string" || !pc.exerciseId) {
            errors.push("Монетка " + pc.id + " без упражнения.");
            continue;
          }
          if (typeof pc.section !== "string" || !pc.section || pc.section !== pc.exerciseId.split("-")[0]) {
            errors.push("Монетка " + pc.id + " с некорректным разделом.");
          }
          if (typeof pc.isRepeat !== "boolean" || typeof pc.firstTry !== "boolean") {
            errors.push("Монетка " + pc.id + " без признаков firstTry/isRepeat.");
            continue;
          }
          if (typeof pc.createdAt !== "number" || !isFinite(pc.createdAt) || pc.createdAt < 0) {
            errors.push("Монетка " + pc.id + " с некорректным временем.");
            continue;
          }
          if (typeof pc.amount !== "number" || !isFinite(pc.amount) || Math.floor(pc.amount) !== pc.amount) {
            errors.push("Монетка " + pc.id + " с некорректной суммой.");
            continue;
          }
          var expectedPcId = pc.isRepeat
            ? ("pc:" + pc.exerciseId + ":walk:" + pc.createdAt)
            : ("pc:" + pc.exerciseId + ":first");
          if (pc.id !== expectedPcId) {
            errors.push("Монетка с некорректным id: " + pc.id + ".");
          }
          var derivedId = pendingEventId(pc);
          if (seen[derivedId]) {
            errors.push("Монетка " + pc.id + " уже собрана в журнале.");
          }
          if (seenPendingEvent[derivedId]) {
            errors.push("Повторяющаяся ожидающая монетка: " + derivedId + ".");
          }
          seenPendingEvent[derivedId] = true;
          if (pc.isRepeat) {
            if (Math.abs(pc.amount) !== 1) errors.push("Монетка повтора " + pc.id + " должна быть +1.");
            var pwd = localDate(pc.createdAt);
            pendingByWalkDate[pwd] = (pendingByWalkDate[pwd] || 0) + pc.amount;
          } else {
            var maxPc = pc.firstTry ? FIRST_TRY : FIRST_OTHER;
            if (pc.amount < 1 || pc.amount > maxPc) {
              errors.push("Монетка " + pc.id + " вне диапазона 1–" + maxPc + ".");
            }
            pendingBySection[pc.section] = (pendingBySection[pc.section] || 0) + pc.amount;
            pendingFirstTotal += pc.amount;
          }
        }
        for (var ps in pendingBySection) {
          if (!Object.prototype.hasOwnProperty.call(pendingBySection, ps)) continue;
          if ((firstBySection[ps] || 0) + pendingBySection[ps] > SECTION_CAP) {
            errors.push("Раздел " + ps + " с учётом монеток заработал больше 50 монет.");
          }
        }
        if (firstTotal + pendingFirstTotal > COURSE_CAP) {
          errors.push("Курс с учётом монеток заработал больше 300 монет.");
        }
        for (var pd in pendingByWalkDate) {
          if (!Object.prototype.hasOwnProperty.call(pendingByWalkDate, pd)) continue;
          if ((walkByDate[pd] || 0) + pendingByWalkDate[pd] > REPEAT_DAILY_LIMIT) {
            errors.push("Повторы за " + pd + " с учётом монеток превышают 10 монет.");
          }
        }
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
    balance: balance,
    rewardExercise: rewardExercise,
    collectPending: collectPending,
    collectAllPending: collectAllPending,
    pendingTotal: pendingTotal,
    pendingEventId: pendingEventId,
    applyDailyGift: applyDailyGift,
    ownedCount: ownedCount,
    canBuy: canBuy,
    buy: buy,
    verify: verify
  };
})(window.Ferma = window.Ferma || {});
