(function (F) {
  "use strict";

  var SECTION_ORDER = ["n1", "n2", "n3", "b", "a", "c", "d", "e", "f"];
  var seriesCounter = 0;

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

  function clone(v) {
    if (F.Util && typeof F.Util.deepClone === "function") return F.Util.deepClone(v);
    return JSON.parse(JSON.stringify(v));
  }

  function getSections() {
    if (F.Content && Array.isArray(F.Content.sections)) return F.Content.sections;
    return [];
  }

  function getSectionMeta(sectionId) {
    if (typeof sectionId !== "string" || !sectionId) return null;
    if (F.Content && typeof F.Content.getSection === "function") {
      var s = F.Content.getSection(sectionId);
      if (s) return s;
    }
    var list = getSections();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === sectionId) return list[i];
    }
    return null;
  }

  function sectionOfExercise(exerciseId) {
    if (typeof exerciseId !== "string") return "";
    return exerciseId.split("-")[0];
  }

  function levelsCountOf(sectionId) {
    var meta = getSectionMeta(sectionId);
    if (meta && typeof meta.levelsCount === "number" && meta.levelsCount > 0) return meta.levelsCount;
    return 25;
  }

  function isCompleted(state, exerciseId) {
    if (!state || !state.completed || typeof state.completed !== "object") return false;
    return Object.prototype.hasOwnProperty.call(state.completed, exerciseId) && !!state.completed[exerciseId];
  }

  function countCompleted(state, sectionId) {
    if (!state || !state.completed || typeof state.completed !== "object") return 0;
    var count = 0;
    for (var id in state.completed) {
      if (!Object.prototype.hasOwnProperty.call(state.completed, id)) continue;
      if (!state.completed[id]) continue;
      if (sectionOfExercise(id) === sectionId) count++;
    }
    return count;
  }

  function regionOrder() {
    var list = getSections();
    var order = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && typeof list[i].id === "string") order.push(list[i].id);
    }
    if (!order.length) order = SECTION_ORDER.slice();
    return order;
  }

  function isSectionUnlocked(state, sectionId) {
    if (typeof sectionId !== "string" || !sectionId) return false;
    var meta = getSectionMeta(sectionId);
    if (!meta) return sectionId === "a";
    if (meta.alwaysAvailable === true) return true;
    if (meta.available === false) return false;
    var order = regionOrder();
    var idx = order.indexOf(sectionId);
    if (idx <= 0) return true;
    for (var j = idx - 1; j >= 0; j--) {
      var prevId = order[j];
      var prevMeta = getSectionMeta(prevId);
      if (prevMeta && prevMeta.alwaysAvailable === true) continue;
      if (!prevMeta) continue;
      if (prevMeta.available === false) return false;
      return countCompleted(state, prevId) >= levelsCountOf(prevId);
    }
    return true;
  }

  function hasPrize(prizes, prize) {
    if (!prize || !prize.id) return false;
    if (!Array.isArray(prizes)) return false;
    for (var i = 0; i < prizes.length; i++) {
      var p = prizes[i];
      if (p === prize.id) return true;
      if (p && typeof p === "object" && p.id === prize.id) return true;
    }
    return false;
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

  function sectionHasExercises(sectionId) {
    var C = F.Content;
    if (!C || typeof C.getExercisesBySection !== "function") return false;
    var list = C.getExercisesBySection(sectionId);
    return Array.isArray(list) && list.length > 0;
  }

  function rejectResult(state, section, reason) {
    return {
      ok: false,
      reason: reason,
      amount: 0,
      firstCompletion: false,
      sectionCompleted: false,
      prize: null,
      unlockedZones: [],
      event: null,
      pendingCoin: null,
      pendingCoins: [],
      pieces: [],
      section: section || "",
      balance: state && typeof state.coins === "number" ? state.coins : 0
    };
  }

  function completeExercise(state, exerciseId, firstTry, now, errors) {
    if (!state || typeof state !== "object") throw new Error("Нет состояния для completeExercise");
    var errCount = (typeof errors === "number" && isFinite(errors) && errors >= 0) ? Math.floor(errors) : (firstTry ? 0 : 1);
    if (typeof exerciseId !== "string" || !exerciseId) return rejectResult(state, "", "unknown");
    var idMatch = exerciseId.match(/^([a-z][a-z0-9]*)-(\d+)$/i);
    if (!idMatch) return rejectResult(state, "", "unknown");
    var section = idMatch[1];
    var meta = getSectionMeta(section);
    if (!meta) return rejectResult(state, section, "unknown");
    var num = parseInt(idMatch[2], 10);
    var levelsCount = levelsCountOf(section);
    if (!(num >= 1 && num <= levelsCount)) return rejectResult(state, section, "unknown");
    if (contentHasExercises()) {
      var known = F.Content && typeof F.Content.getExercise === "function" ? F.Content.getExercise(exerciseId) : null;
      if (!known && sectionHasExercises(section)) return rejectResult(state, section, "unknown");
    }
    if (!isSectionUnlocked(state, section)) return rejectResult(state, section, "locked");

    if (!state.completed || typeof state.completed !== "object") state.completed = {};
    if (!Array.isArray(state.prizes)) state.prizes = [];
    if (!Array.isArray(state.unlockedZones)) state.unlockedZones = ["home", "pen", "well"];
    if (!state.daily || typeof state.daily !== "object") {
      state.daily = { giftDate: "", giftAmount: 0, walkDate: "", walkEarned: 0 };
    }

    var ts = toMs(now);
    var beforeCount = countCompleted(state, section);
    var firstCompletion = !isCompleted(state, exerciseId);

    if (firstCompletion) {
      state.completed[exerciseId] = { firstTry: !!firstTry, attempts: 1, completedAt: ts };
    } else {
      var entry = state.completed[exerciseId];
      if (!entry || typeof entry !== "object") entry = { firstTry: !!firstTry, attempts: 1, completedAt: ts };
      entry.attempts = (typeof entry.attempts === "number" && entry.attempts >= 1 ? Math.floor(entry.attempts) : 1) + 1;
      if (typeof entry.completedAt !== "number" || !isFinite(entry.completedAt)) entry.completedAt = ts;
      state.completed[exerciseId] = entry;
    }

    var series = state.series && typeof state.series === "object" ? state.series : null;
    var seriesRewarded = !!(series && Array.isArray(series.rewarded) && series.rewarded.indexOf(exerciseId) !== -1);

    var reward = { amount: 0, event: null, pendingCoin: null };
    if (F.Economy && typeof F.Economy.rewardExercise === "function") {
      reward = F.Economy.rewardExercise(state, {
        exerciseId: exerciseId,
        section: section,
        firstTry: seriesRewarded ? false : !!firstTry,
        isRepeat: !firstCompletion || seriesRewarded,
        errors: errCount,
        now: ts
      });
    }
    var amount = reward && typeof reward.amount === "number" ? reward.amount : 0;

    if (series && series.ids && series.ids[series.index] === exerciseId) {
      if (!Array.isArray(series.rewarded)) series.rewarded = [];
      if (series.rewarded.indexOf(exerciseId) === -1) series.rewarded.push(exerciseId);
      series.index = Math.min(series.index + 1, series.ids.length);
      series.attempts = 0;
      series.currentParams = null;
    }

    var afterCount = countCompleted(state, section);
    var newlyCompleted = beforeCount < levelsCount && afterCount >= levelsCount;
    var prizeAwarded = null;
    var unlockedZones = [];

    if (afterCount >= levelsCount) {
      var prize = meta && meta.prize ? meta.prize : null;
      if (prize && !hasPrize(state.prizes, prize)) {
        state.prizes.push(prize.id);
        prizeAwarded = prize;
      }
      var zones = meta && Array.isArray(meta.opensZones) ? meta.opensZones : [];
      for (var i = 0; i < zones.length; i++) {
        var z = zones[i];
        if (typeof z === "string" && state.unlockedZones.indexOf(z) === -1) {
          state.unlockedZones.push(z);
          unlockedZones.push(z);
        }
      }
    }

    if (F.Economy && typeof F.Economy.balance === "function") F.Economy.balance(state);

    return {
      ok: true,
      amount: amount,
      firstCompletion: firstCompletion,
      sectionCompleted: newlyCompleted,
      prize: prizeAwarded,
      unlockedZones: unlockedZones,
      event: reward ? reward.event : null,
      pendingCoin: reward && reward.pendingCoin ? reward.pendingCoin : null,
      pendingCoins: reward && Array.isArray(reward.pendingCoins) ? reward.pendingCoins : [],
      pieces: reward && Array.isArray(reward.pieces) ? reward.pieces : [],
      zeroByMistakes: !!(reward && reward.zeroByMistakes),
      errors: errCount,
      section: section,
      balance: state.coins
    };
  }

  function getPrize(sectionId) {
    var meta = getSectionMeta(sectionId);
    return meta && meta.prize ? meta.prize : null;
  }

  function progressPercent(state, sectionId) {
    var max = levelsCountOf(sectionId);
    if (!max) return 0;
    var count = countCompleted(state, sectionId);
    var pct = Math.round((count / max) * 100);
    if (pct < 0) pct = 0;
    if (pct > 100) pct = 100;
    return pct;
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function sectionPool(sectionId) {
    var ids = [];
    if (F.Content && typeof F.Content.getExercisesBySection === "function") {
      var list = F.Content.getExercisesBySection(sectionId);
      for (var i = 0; i < list.length; i++) {
        if (list[i] && typeof list[i].id === "string" && ids.indexOf(list[i].id) === -1) ids.push(list[i].id);
      }
    }
    if (!ids.length) {
      var levels = levelsCountOf(sectionId);
      for (var n = 1; n <= levels; n++) ids.push(sectionId + "-" + pad2(n));
    }
    return ids;
  }

  function startSeries(state, sectionId, size, now) {
    if (!state || typeof state !== "object") throw new Error("Нет состояния для startSeries");
    if (typeof sectionId !== "string" || !sectionId) throw new Error("Не указан раздел серии");
    var clamped = 4;
    if (size != null) {
      var n = Math.floor(Number(size));
      if (isFinite(n)) clamped = Math.max(3, Math.min(6, n));
    }
    var pool = sectionPool(sectionId);
    var unfinished = [];
    for (var i = 0; i < pool.length; i++) {
      if (!isCompleted(state, pool[i])) unfinished.push(pool[i]);
    }
    var ts = toMs(now);
    seriesCounter++;
    var seed;
    if (F.Util && typeof F.Util.hashStr === "function") {
      seed = F.Util.hashStr(sectionId + ":" + ts + ":" + seriesCounter);
    } else {
      seed = (ts + seriesCounter) >>> 0;
    }
    var rnd = F.Util && typeof F.Util.rng === "function" ? F.Util.rng(seed) : Math.random;
    var shuffled;
    if (F.Util && typeof F.Util.shuffle === "function") shuffled = F.Util.shuffle(unfinished, rnd);
    else shuffled = unfinished.slice();
    var take = Math.min(clamped, shuffled.length);
    var series = {
      sectionId: sectionId,
      ids: shuffled.slice(0, take),
      index: 0,
      attempts: 0,
      currentParams: null,
      seed: seed,
      rewarded: []
    };
    state.series = series;
    return series;
  }

  function restoreSeries(state) {
    if (!state || typeof state !== "object" || !state.series || typeof state.series !== "object") {
      if (state && typeof state === "object") state.series = null;
      return null;
    }
    var s = state.series;
    if (typeof s.sectionId !== "string" || !s.sectionId || !Array.isArray(s.ids)) {
      state.series = null;
      return null;
    }
    var ids = [];
    for (var i = 0; i < s.ids.length; i++) {
      if (typeof s.ids[i] === "string" && ids.indexOf(s.ids[i]) === -1) ids.push(s.ids[i]);
    }
    var index = typeof s.index === "number" && isFinite(s.index) ? Math.floor(s.index) : 0;
    if (index < 0) index = 0;
    if (index > ids.length) index = ids.length;
    var attempts = typeof s.attempts === "number" && isFinite(s.attempts) && s.attempts > 0 ? Math.floor(s.attempts) : 0;
    var rewarded = [];
    if (Array.isArray(s.rewarded)) {
      for (var j = 0; j < s.rewarded.length; j++) {
        if (typeof s.rewarded[j] === "string" && rewarded.indexOf(s.rewarded[j]) === -1) rewarded.push(s.rewarded[j]);
      }
    }
    var seed = (typeof s.seed === "number" || typeof s.seed === "string") ? s.seed : 0;
    var clean = {
      sectionId: s.sectionId,
      ids: ids,
      index: index,
      attempts: attempts,
      currentParams: s.currentParams && typeof s.currentParams === "object" ? clone(s.currentParams) : null,
      seed: seed,
      rewarded: rewarded
    };
    state.series = clean;
    return clean;
  }

  function finishSeries(state) {
    if (!state || typeof state !== "object" || !state.series || typeof state.series !== "object") {
      if (state && typeof state === "object") state.series = null;
      return null;
    }
    var s = restoreSeries(state);
    if (!s) return null;
    var summary = {
      sectionId: s.sectionId,
      ids: s.ids.slice(),
      total: s.ids.length,
      completed: s.rewarded.slice(),
      completedCount: s.rewarded.length,
      finishedAt: Date.now()
    };
    state.series = null;
    return summary;
  }

  F.Progress = {
    isCompleted: isCompleted,
    countCompleted: countCompleted,
    isSectionUnlocked: isSectionUnlocked,
    completeExercise: completeExercise,
    getPrize: getPrize,
    getSectionMeta: getSectionMeta,
    progressPercent: progressPercent,
    startSeries: startSeries,
    finishSeries: finishSeries,
    restoreSeries: restoreSeries
  };

  Object.defineProperty(F.Progress, "SECTIONS", {
    configurable: true,
    enumerable: true,
    get: function () { return getSections(); }
  });
})(window.Ferma = window.Ferma || {});
