(function (F) {
  "use strict";

  var C = F.Content = F.Content || {};

  // ---------- локальный детерминированный fallback, если F.Util ещё не загружен ----------
  function localRng(seed) {
    var a = (typeof seed === "number" && isFinite(seed)) ? (seed >>> 0) : 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function localShuffle(arr, rnd) {
    var copy = Array.isArray(arr) ? arr.slice() : [];
    var r = typeof rnd === "function" ? rnd : Math.random;
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      if (j > i) j = i;
      if (j < 0) j = 0;
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function localPick(arr, rnd) {
    if (!Array.isArray(arr) || arr.length === 0) return undefined;
    var r = typeof rnd === "function" ? rnd : Math.random;
    var idx = Math.floor(r() * arr.length);
    if (idx >= arr.length) idx = arr.length - 1;
    if (idx < 0) idx = 0;
    return arr[idx];
  }

  function isPermutation(candidate, source) {
    if (!Array.isArray(candidate) || candidate.length !== source.length) return false;
    var a = candidate.slice().sort();
    var b = source.slice().sort();
    for (var i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function shuffle(arr, rng) {
    var U = F.Util;
    if (U && typeof U.shuffle === "function") {
      try {
        var res = U.shuffle(arr.slice(), rng);
        if (isPermutation(res, arr)) return res;
      } catch (e) { /* локальный fallback */ }
    }
    return localShuffle(arr, rng);
  }

  function pick(arr, rng) {
    var U = F.Util;
    if (U && typeof U.pick === "function") {
      try {
        var v = U.pick(arr, rng);
        if (arr.indexOf(v) !== -1) return v;
      } catch (e) { /* локальный fallback */ }
    }
    return localPick(arr, rng);
  }

  function ensureRng(rng) {
    if (typeof rng === "function") return rng;
    if (F.Util && typeof F.Util.rng === "function") {
      try { return F.Util.rng(20261230); } catch (e) { /* ниже fallback */ }
    }
    return localRng(20261230);
  }

  // ---------- числовые помощники ----------
  function randInt(rng, a, b) {
    if (b < a) { var t = a; a = b; b = t; }
    var span = b - a + 1;
    var v = Math.floor(rng() * span);
    if (!(v >= 0)) v = 0;
    if (v > span - 1) v = span - 1;
    return a + v;
  }

  function clampInt(n, a, b) {
    n = Math.round(n);
    if (n < a) return a;
    if (n > b) return b;
    return n;
  }

  function plural(n, one, few, many) {
    var n10 = Math.abs(n) % 10;
    var n100 = Math.abs(n) % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;
    return many;
  }

  var ORD = ["нулевой", "первый", "второй", "третий", "четвёртый", "пятый", "шестой", "седьмой", "восьмой", "девятый", "десятый"];
  function ordWord(n) {
    return ORD[n] || String(n);
  }

  function listNums(from, to) {
    var out = [];
    var step = from <= to ? 1 : -1;
    for (var v = from; step > 0 ? v <= to : v >= to; v += step) out.push(v);
    return out.join(", ");
  }

  function rangeArr(from, to, step) {
    var out = [];
    for (var v = from; step > 0 ? v <= to : v >= to; v += step) out.push(v);
    return out;
  }

  function uniqSort(arr) {
    var seen = {}, out = [];
    for (var i = 0; i < arr.length; i++) {
      if (!seen[arr[i]]) { seen[arr[i]] = true; out.push(arr[i]); }
    }
    out.sort(function (x, y) { return x - y; });
    return out;
  }

  function pickIndices(rng, from, to, count) {
    var pool = [];
    for (var i = from; i <= to; i++) pool.push(i);
    var picked = shuffle(pool, rng).slice(0, count);
    picked.sort(function (a, b) { return a - b; });
    return picked;
  }

  // ---------- формы виджетов W1–W6 (строго по контракту M1) ----------
  function w1(min, max, step, windowStart, windowEnd, markers, highlight, direction) {
    var data = {
      min: min, max: max, step: step,
      windowStart: windowStart, windowEnd: windowEnd,
      markers: markers || [], highlight: highlight || []
    };
    if (direction) data.direction = direction;
    return { widget: "W1", data: data };
  }

  function w2(left, right, item, showEmpty) {
    return { widget: "W2", data: { left: left, right: right, item: item, showEmpty: showEmpty !== false } };
  }

  function w3(count, highlight, crossed) {
    return { widget: "W3", data: { count: count, highlight: highlight || [], crossed: crossed || [] } };
  }

  function w4(whole, known) {
    return { widget: "W4", data: { whole: whole, known: known, unknown: true } };
  }

  function w5(missing, highlight) {
    return { widget: "W5", data: { missing: missing || [], highlight: highlight || [] } };
  }

  function w6(groups, columns) {
    var data = { groups: groups };
    if (columns) data.columns = columns;
    return { widget: "W6", data: data };
  }

  // ---------- сборка вопросов ----------
  function makeHint(after2, steps) {
    return { after2: String(after2), steps: steps.slice() };
  }

  function makeOptions(correct, candidates, count, rng, minV, maxV) {
    var values = [correct];
    var used = {};
    used[correct] = true;
    var i;
    for (i = 0; i < candidates.length && values.length < count; i++) {
      var v = candidates[i];
      if (typeof v !== "number" || !isFinite(v) || Math.floor(v) !== v) continue;
      if (v < minV || v > maxV) continue;
      if (used[v]) continue;
      used[v] = true;
      values.push(v);
    }
    for (var d = 1; d <= maxV && values.length < count; d++) {
      var near = [correct + d, correct - d];
      for (var k = 0; k < near.length && values.length < count; k++) {
        var w = near[k];
        if (w < minV || w > maxV || used[w]) continue;
        used[w] = true;
        values.push(w);
      }
    }
    if (values.length < count) {
      throw new Error("makeOptions: не хватает различных вариантов для ответа " + correct);
    }
    var mixed = shuffle(values, rng);
    var options = [];
    var answerId = null;
    for (i = 0; i < mixed.length; i++) {
      var id = "o" + (i + 1);
      options.push({ id: id, label: String(mixed[i]) });
      if (mixed[i] === correct) answerId = id;
    }
    return { options: options, answerId: answerId };
  }

  function choiceInst(rng, spec) {
    var built = makeOptions(spec.correct, spec.candidates, spec.count, rng, spec.min, spec.max);
    var inst = {
      prompt: spec.prompt,
      speech: spec.speech || spec.prompt,
      mode: "choice",
      skin: spec.skin,
      hint: spec.hint,
      visual: spec.visual || null,
      options: built.options,
      answerId: built.answerId
    };
    if (spec.strategy) inst.strategy = spec.strategy;
    return inst;
  }

  function seqInst(rng, opts) {
    var slotList = [];
    var i;
    for (i = 0; i < opts.slots.length; i++) {
      var s = opts.slots[i];
      slotList.push({
        id: "s" + (i + 1),
        fixed: s.fixed !== undefined ? s.fixed : null,
        expected: s.expected !== undefined ? s.expected : null
      });
    }
    var cardVals = shuffle(opts.cardValues.slice(), rng);
    var cards = [];
    for (i = 0; i < cardVals.length; i++) {
      cards.push({ id: "c" + (i + 1), label: String(cardVals[i]), value: cardVals[i] });
    }
    var inst = {
      prompt: opts.prompt,
      speech: opts.speech || opts.prompt,
      mode: "sequence",
      skin: opts.skin,
      hint: opts.hint,
      visual: opts.visual || null,
      slots: slotList,
      cards: cards
    };
    if (opts.strategy) inst.strategy = opts.strategy;
    return inst;
  }

  function seqFromRow(rng, cfg) {
    var values = cfg.values;
    var gapMap = {};
    var missing = [];
    var slots = [];
    var i;
    for (i = 0; i < cfg.gapIdx.length; i++) gapMap[cfg.gapIdx[i]] = true;
    for (i = 0; i < values.length; i++) {
      if (gapMap[i]) {
        slots.push({ expected: values[i] });
        missing.push(values[i]);
      } else {
        slots.push({ fixed: values[i] });
      }
    }
    var steps = typeof cfg.steps === "function" ? cfg.steps(missing) : cfg.steps;
    return seqInst(rng, {
      prompt: cfg.prompt,
      speech: cfg.speech,
      skin: cfg.skin,
      hint: makeHint(cfg.after2, steps),
      visual: cfg.visual ? cfg.visual(missing) : null,
      slots: slots,
      cardValues: missing
    });
  }

  function pairsInst(rng, cfg) {
    var left = [], right = [];
    var leftIdByKey = {}, rightIdByKey = {};
    var i;
    for (i = 0; i < cfg.left.length; i++) {
      var lid = "l" + (i + 1);
      left.push({ id: lid, label: cfg.left[i].label });
      leftIdByKey[cfg.left[i].key] = lid;
    }
    for (i = 0; i < cfg.right.length; i++) {
      var rid = "r" + (i + 1);
      right.push({ id: rid, label: cfg.right[i].label });
      rightIdByKey[cfg.right[i].key] = rid;
    }
    var pairs = {};
    for (var k in cfg.map) {
      if (Object.prototype.hasOwnProperty.call(cfg.map, k)) {
        pairs[leftIdByKey[k]] = rightIdByKey[cfg.map[k]];
      }
    }
    return {
      prompt: cfg.prompt,
      speech: cfg.speech || cfg.prompt,
      mode: "pairs",
      skin: cfg.skin,
      hint: cfg.hint,
      visual: cfg.visual || null,
      left: left,
      right: right,
      pairs: pairs
    };
  }

  // ============================================================
  // Раздел «а» — порядковый счёт до 100 и обратно
  // ============================================================

  function genA01(rng) {
    var n = randInt(rng, 1, 10);
    var steps;
    if (n <= 5) {
      steps = [
        "Считай по одному: " + listNums(1, n) + ".",
        "Цыплят всего: " + n + "."
      ];
    } else {
      steps = [
        "Полный ряд — это 5 цыплят.",
        "Ещё " + (n - 5) + " " + plural(n - 5, "цыплёнок", "цыплёнка", "цыплят") + " во втором ряду.",
        "5 и " + (n - 5) + " — число " + n + "."
      ];
    }
    return choiceInst(rng, {
      prompt: "Сколько цыплят вылупилось? Посчитай и покажи число",
      skin: "bubbles",
      hint: makeHint("Смотри на ряды по пять: полный ряд — это пять. Посчитай остальных.", steps),
      visual: w2(n, 0, "chick", true),
      correct: n,
      candidates: [n - 1, n + 1, n - 2, n + 2, n - 3, n + 3, n - 4, n + 4],
      count: 4, min: 1, max: 10
    });
  }

  function genA02(rng) {
    var n = randInt(rng, 11, 20);
    var u = n - 10;
    return choiceInst(rng, {
      prompt: "Сколько зёрнышек? Первая рамка полная — это десять, а во второй…",
      skin: "bubbles",
      hint: makeHint("Полная рамка — десять. Посчитай отдельно зёрнышки во второй рамке.", [
        "Полная рамка — это 10.",
        "Во второй рамке " + u + " " + plural(u, "зёрнышко", "зёрнышка", "зёрен") + ".",
        "10 и " + u + " — это " + n + "."
      ]),
      visual: w2(10, u, "grain", true),
      correct: n,
      candidates: [n - 1, n - 10, n + 1, n - 2],
      count: 4, min: 1, max: 20
    });
  }

  function genA03(rng) {
    var values = rangeArr(1, 20, 1);
    var gaps = pickIndices(rng, 2, 17, 4);
    var steps = ["Считай по порядку: 1, 2, 3…"];
    for (var i = 0; i < gaps.length; i++) {
      var v = values[gaps[i]];
      steps.push("После " + (v - 1) + " идёт " + v + ".");
    }
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Расставь вагоны по порядку: 1, 2, 3…",
      skin: "train",
      after2: "Прошепчи ряд по порядку: одиннадцать, двенадцать… Какое число перед пропуском?",
      steps: steps,
      visual: null
    });
  }

  function genA04(rng) {
    var n = randInt(rng, 11, 19);
    var correct = n + 1;
    var start = clampInt(n - 4, 1, 11);
    return choiceInst(rng, {
      prompt: "Гусеница проползла " + n + ". Какое число она назовёт следующим?",
      skin: "bubbles",
      hint: makeHint("Начинай с числа гусеницы и шагни на один вперёд.", [
        "Начинай не с единицы, а с " + n + ".",
        "Один шаг вперёд — число больше на 1.",
        n + " и ещё один — " + correct + "."
      ]),
      visual: w1(1, 20, 1, start, start + 9, [n], []),
      correct: correct,
      candidates: [n - 1, n],
      count: 3, min: 1, max: 20
    });
  }

  function genA05(rng) {
    var s = randInt(rng, 1, 43);
    var values = rangeArr(s, s + 7, 1);
    var gaps = pickIndices(rng, 1, 6, 2);
    var start = clampInt(s - 1, 1, 41);
    var steps = function (missing) {
      var out = ["Читай ряд по порядку: " + s + ", " + (s + 1) + "…"];
      for (var i = 0; i < missing.length; i++) {
        out.push("Перед пропуском было " + (missing[i] - 1) + " — значит, дальше " + missing[i] + ".");
      }
      return out;
    };
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Две дощечки потерялись. Какие числа на них написать?",
      skin: "bridge",
      after2: "Читай ряд по порядку и замри на пропуске: после круглого числа идёт следующее.",
      steps: steps,
      visual: function (missing) { return w1(1, 50, 1, start, start + 9, values, missing); }
    });
  }

  function genA06(rng) {
    var k = randInt(rng, 2, 10);
    var correct = 10 * k;
    return choiceInst(rng, {
      prompt: "В мешке 10 зёрен. Сколько зёрен в " + k + " мешках?",
      skin: "garden",
      hint: makeHint("Один мешок — десять, два — двадцать. Считай десятками.", [
        "Один мешок — это 10.",
        "Два мешка — 20, три — 30…",
        "Каждый мешок прибавляет десяток: " + k + " мешков — это " + correct + "."
      ]),
      visual: w1(10, 100, 10, 10, 100, rangeArr(10, 100, 10), [10]),
      correct: correct,
      candidates: [k, correct - 10, correct + 10, correct - 1],
      count: 3, min: 1, max: 100
    });
  }

  function genA07(rng) {
    // три дырки в разных строках сотенного квадрата
    var rowsPool = rangeArr(0, 9, 1);
    var rows = shuffle(rowsPool, rng).slice(0, 3).sort(function (a, b) { return a - b; });
    var missing = [];
    for (var i = 0; i < rows.length; i++) {
      var col = randInt(rng, 0, 9);
      missing.push({ row: rows[i], col: col, value: rows[i] * 10 + col + 1 });
    }
    var names = ["Верхняя дырка", "Средняя дырка", "Нижняя дырка"];
    var keys = ["top", "mid", "bot"];
    var left = [], map = {}, rightCards = [];
    for (i = 0; i < 3; i++) {
      left.push({ key: keys[i], label: names[i] });
      map[keys[i]] = missing[i].value;
      rightCards.push({ key: missing[i].value, label: String(missing[i].value) });
    }
    var right = shuffle(rightCards, rng);
    return pairsInst(rng, {
      prompt: "Числа убежали из клеток. Кто где жил?",
      skin: "pairs",
      hint: makeHint("В строке числа идут по порядку, а вниз — плюс десять. Посмотри на соседей дырки.", [
        "Каждый ряд квадрата — свой десяток.",
        "Сосед слева — на один меньше, сосед справа — на один больше.",
        "Верхняя дырка — " + missing[0].value + ", средняя — " + missing[1].value + ", нижняя — " + missing[2].value + "."
      ]),
      visual: w5(missing.slice(), missing.map(function (m) { return { row: m.row, col: m.col }; })),
      left: left,
      right: right,
      map: map
    });
  }

  function genA08(rng) {
    var values = rangeArr(10, 1, -1);
    var gaps = pickIndices(rng, 1, 8, 2);
    var steps = function (missing) {
      var out = ["Считай назад от 10: 10, 9, 8…"];
      for (var i = 0; i < missing.length; i++) {
        out.push("За " + (missing[i] + 1) + " идёт " + missing[i] + " — на один меньше.");
      }
      return out;
    };
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Обратный отсчёт! Два числа потерялись. Какие?",
      skin: "bridge",
      after2: "Шагай назад по одному: 10, 9, 8… Каждое следующее на один меньше.",
      steps: steps,
      visual: function (missing) { return w1(1, 10, 1, 1, 10, values, missing, "back"); }
    });
  }

  function genA09(rng) {
    var k = randInt(rng, 6, 20);
    var values = [k, k - 1, k - 2, k - 3, k - 4, k - 5];
    var gaps = pickIndices(rng, 1, 4, 2);
    var start = clampInt(k - 9, 1, 11);
    var steps = function (missing) {
      var out = ["Считай назад: " + k + ", " + (k - 1) + ", " + (k - 2) + "…"];
      for (var i = 0; i < missing.length; i++) {
        out.push("За " + (missing[i] + 1) + " идёт " + missing[i] + ".");
      }
      return out;
    };
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Свечки гаснут: " + k + ", " + (k - 1) + "… Два числа погасли. Какие?",
      skin: "bridge",
      after2: "Перед " + k + " какое число? На один меньше. Шагай назад по одному.",
      steps: steps,
      visual: function (missing) { return w1(1, 20, 1, start, start + 9, values, missing, "back"); }
    });
  }

  function genA10(rng) {
    var values = rangeArr(100, 10, -10);
    var gaps = pickIndices(rng, 1, 8, 2);
    var steps = function (missing) {
      var out = ["Считай десятками назад: 100, 90, 80…"];
      for (var i = 0; i < missing.length; i++) {
        out.push("После " + (missing[i] + 10) + " идёт " + missing[i] + ".");
      }
      return out;
    };
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Поезд едет обратно: 100, 90… Два числа потерялись. Какие?",
      skin: "train",
      after2: "Шагай по десять назад: 90, 80, 70…",
      steps: steps,
      visual: function (missing) { return w1(10, 100, 10, 10, 100, values, missing, "back"); }
    });
  }

  function genA11(rng) {
    var tens = randInt(rng, 1, 9);
    var s = 10 * tens + 2;
    var values = [s, s - 1, s - 2, s - 3, s - 4];
    var start = clampInt(s - 5, 1, 91);
    var tensCount = (s - 2) / 10;
    return seqFromRow(rng, {
      values: values,
      gapIdx: [2, 3],
      prompt: s + ", " + (s - 1) + ", … Какие числа пропущены?",
      skin: "road",
      after2: "Число " + (s - 1) + " — это " + tensCount + " " + plural(tensCount, "десяток", "десятка", "десятков") + " и 1 единица. На один меньше — круглое число.",
      steps: [
        (s - 1) + " — это " + tensCount + " дес. и 1 ед.",
        "На один меньше — круглое " + (s - 2) + ".",
        "Дальше ещё на один меньше: " + (s - 3) + "."
      ],
      visual: function (missing) { return w1(0, 100, 1, start, start + 9, values, missing, "back"); }
    });
  }

  function genA12(rng) {
    var values = [100, 99, 98, 97, 96, 95];
    var idxPool = [1, 2, 3, 4];
    var gaps = shuffle(idxPool, rng).slice(0, 2).sort(function (x, y) { return x - y; });
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Считаем вниз от 100: 100, 99… Назови два пропущенных числа",
      skin: "bridge",
      after2: "После 100 идёт 99 — на один меньше. Шагай назад по одному.",
      steps: function (missing) {
        return [
          "100, потом 99 — на один меньше.",
          "Дальше: 98, 97, 96, 95.",
          "Пропущены: " + missing.join(" и ") + "."
        ];
      },
      visual: function (missing) { return w1(90, 100, 1, 90, 100, values, missing, "back"); }
    });
  }

  function genA13(rng) {
    var plus = rng() < 0.5;
    var n = plus ? randInt(rng, 1, 19) : randInt(rng, 2, 20);
    var correct = plus ? n + 1 : n - 1;
    var dir = plus ? "вперёд" : "назад";
    var cands = plus
      ? [n, n - 1 >= 1 ? n - 1 : n + 2]
      : [n, n + 1 <= 20 ? n + 1 : n - 2];
    var start = clampInt(n - 5, 1, 9);
    var steps = plus
      ? ["Пчёлка сидит на " + n + ".", "Вперёд — это плюс один.", n + " + 1 = " + correct + "."]
      : ["Пчёлка сидит на " + n + ".", "Назад — это минус один.", n + " − 1 = " + correct + "."];
    return choiceInst(rng, {
      prompt: "Пчёлка сидит на " + n + ". Перелетела на один " + dir + ". Где она?",
      skin: "road",
      hint: makeHint(plus ? "Вперёд — вправо по ленте, число больше на один." : "Назад — влево по ленте, число меньше на один.", steps),
      visual: w1(1, 20, 1, start, start + 11, [n], [n]),
      correct: correct,
      candidates: cands,
      count: 3, min: 1, max: 20
    });
  }

  function genA14(rng) {
    var tens = randInt(rng, 0, 8);
    var n = 10 * tens + 9;
    var correct = n + 1;
    var start = clampInt(n - 4, 1, 89);
    var first = tens === 0
      ? n + " — это 9 единиц."
      : n + " — это " + tens + " дес. и 9 ед.";
    return choiceInst(rng, {
      prompt: (n - 1) + ", " + n + "… Что после " + n + "?",
      skin: "bubbles",
      hint: makeHint("Посмотри, сколько в числе десятков и единиц. Добавь один — будет новый десяток.", [
        first,
        "9 + 1 = 10 — это ещё один десяток.",
        "Значит, после " + n + " идёт " + correct + "."
      ]),
      visual: w1(1, 100, 1, start, start + 10, [n], [n]),
      correct: correct,
      candidates: [n + 11, n + 10, n + 2],
      count: 4, min: 1, max: 100
    });
  }

  function genA15(rng) {
    var n = randInt(rng, 2, 99);
    var values = [n - 1, n, n + 1];
    var start = clampInt(n - 5, 1, 91);
    return seqFromRow(rng, {
      values: values,
      gapIdx: [0, 2],
      prompt: "У числа " + n + " есть сосед слева и сосед справа. Кто они?",
      skin: "bridge",
      after2: "Слева — на один меньше, справа — на один больше.",
      steps: [
        "Сосед слева — на 1 меньше: " + n + " − 1 = " + (n - 1) + ".",
        "Сосед справа — на 1 больше: " + n + " + 1 = " + (n + 1) + ".",
        "Поставь соседей по бокам."
      ],
      visual: function (missing) { return w1(1, 100, 1, start, start + 9, values, missing); }
    });
  }

  function genA16(rng) {
    var pool = shuffle(rangeArr(1, 10, 1), rng).slice(0, 5).sort(function (a, b) { return a - b; });
    var left = [], map = {}, rightCards = [], values = [];
    for (var i = 0; i < pool.length; i++) {
      var p = pool[i];
      var v = 10 * p;
      var label = p + " " + plural(p, "десяток", "десятка", "десятков");
      left.push({ key: p, label: label });
      map[p] = v;
      rightCards.push({ key: v, label: String(v) });
      values.push(v);
    }
    return pairsInst(rng, {
      prompt: "Соедини: 3 десятка — это 30. Найди пары.",
      skin: "pairs",
      hint: makeHint("Десяток — это 10. Три десятка — десять, двадцать, тридцать, это 30.", [
        "Один десяток — это 10.",
        "Два десятка — 20, три — 30…",
        "Каждому числу десятков на ленте соответствует своё круглое число."
      ]),
      visual: w1(10, 100, 10, 10, 100, rangeArr(10, 100, 10), values),
      left: left,
      right: shuffle(rightCards, rng),
      map: map
    });
  }

  function genA17(rng) {
    var r = rng();
    var a, b, i;
    if (r < 0.4) {
      // равные десятки
      var t = randInt(rng, 1, 9);
      var u1 = randInt(rng, 0, 9);
      var uPool = [];
      for (i = 0; i <= 9; i++) if (Math.abs(i - u1) >= 2) uPool.push(i);
      var u2 = pick(uPool, rng);
      a = 10 * t + u1;
      b = 10 * t + u2;
    } else if (r < 0.7) {
      // перевёрнутые цифры
      var p = randInt(rng, 1, 9);
      var qPool = [];
      for (i = 1; i <= 9; i++) if (i !== p) qPool.push(i);
      var q = pick(qPool, rng);
      a = 10 * p + q;
      b = 10 * q + p;
    } else {
      // разные десятки
      var t1 = randInt(rng, 1, 8);
      var t2 = randInt(rng, t1 + 1, 9);
      a = 10 * t1 + randInt(rng, 0, 9);
      b = 10 * t2 + randInt(rng, 0, 9);
      if (b - a < 2) b += 2 - (b - a);
    }
    var hi = Math.max(a, b);
    var lo = Math.min(a, b);
    var ta = Math.floor(a / 10), ua = a % 10;
    var tb = Math.floor(b / 10), ub = b % 10;
    var desc = function (x) {
      return x < 10 ? ("единицы " + x) : (Math.floor(x / 10) + " дес., " + (x % 10) + " ед.");
    };
    var steps = [
      a + ": " + desc(a) + ". " + b + ": " + desc(b) + ".",
      ta !== tb
        ? "Сравни десятки: " + ta + " и " + tb + "."
        : "Десятки равны — сравни единицы: " + ua + " и " + ub + ".",
      "Больше число " + hi + "."
    ];
    return choiceInst(rng, {
      prompt: "Какое число больше: " + a + " или " + b + "?",
      skin: "choice",
      hint: makeHint("Сначала смотри на десятки: у какого числа десятков больше?", steps),
      visual: w5([], []),
      correct: hi,
      candidates: [lo, hi - 1, hi - 10, hi - 2, hi - 11, hi - 12, lo - 1],
      count: 4, min: 1, max: 100
    });
  }

  function genA18(rng) {
    var m = randInt(rng, 5, 7);
    var p = randInt(rng, 1, m);
    var groups = [];
    for (var i = 1; i <= m; i++) {
      var g = { count: 1, icon: "duckling" };
      if (i === p) g.tone = "green";
      groups.push(g);
    }
    return choiceInst(rng, {
      prompt: "Утята идут в ряд. Который по счёту зелёный?",
      skin: "choice",
      hint: makeHint("Который — это номер, а не сколько. Считай: первый, второй, третий…", [
        "Считай утят слева направо: первый, второй, третий…",
        "Зелёный утёнок стоит " + ordWord(p) + " по счёту.",
        "Отвечай числом: " + p + "."
      ]),
      visual: w6(groups, m),
      correct: p,
      candidates: [p - 1, p + 1, p + 2, p - 2],
      count: 3, min: 1, max: m
    });
  }

  function genA19(rng) {
    var m = randInt(rng, 5, 8);
    var k = randInt(rng, 2, m - 1);
    var p = m - k + 1;
    var words = ["", "", "второй", "третий", "четвёртый", "пятый", "шестой", "седьмой"];
    var word = words[k];
    var groups = [];
    for (var i = 1; i <= m; i++) {
      groups.push({ count: 1, icon: i === p ? "hare_hat" : "hare" });
    }
    return choiceInst(rng, {
      prompt: "Который по счёту заяц в шапке? Он " + word + " с конца.",
      skin: "choice",
      hint: makeHint("С конца: последний — первый с конца. Отсчитай " + k + " и посчитай от начала.", [
        "Последний — это первый с конца.",
        "Отсчитай с конца: " + word + " — это заяц в шапке.",
        "Посчитай от начала: он " + ordWord(p) + ", то есть " + p + "."
      ]),
      visual: w6(groups, m),
      correct: p,
      candidates: [k, p - 1, p + 1, m - k, m],
      count: 4, min: 1, max: m
    });
  }

  function genA20(rng) {
    var n = 10 * randInt(rng, 1, 9);
    var values = [n - 1, n, n + 1];
    var start = clampInt(n - 4, 1, 91);
    return seqFromRow(rng, {
      values: values,
      gapIdx: [0, 2],
      prompt: "Перед " + n + " кто и после " + n + " кто?",
      skin: "bridge",
      after2: "После круглого числа идёт следующее за ним, а перед ним — предыдущее.",
      steps: [
        "Перед " + n + " — на один меньше: " + (n - 1) + ".",
        "После " + n + " — на один больше: " + (n + 1) + ".",
        "Поставь соседей по бокам."
      ],
      visual: function (missing) { return w1(1, 100, 1, start, start + 9, values, missing); }
    });
  }

  function genA21(rng) {
    var s = 10 * randInt(rng, 0, 8) + 8;
    var values = [s, s + 1, s + 2, s + 3, s + 4];
    var start = clampInt(s - 2, 1, 91);
    return seqFromRow(rng, {
      values: values,
      gapIdx: [2, 3],
      prompt: s + ", " + (s + 1) + ", … " + (s + 4) + ". Какие числа пропущены?",
      skin: "bridge",
      after2: "После " + (s + 1) + " начинается новый десяток. Какое это круглое число?",
      steps: [
        (s + 1) + " — это десятки и 9 единиц; добавь один — круглый десяток " + (s + 2) + ".",
        "После " + (s + 2) + " идёт " + (s + 3) + ".",
        "Пропущены: " + (s + 2) + " и " + (s + 3) + "."
      ],
      visual: function (missing) { return w1(1, 100, 1, start, start + 9, values, missing); }
    });
  }

  function genA22(rng) {
    // 22: ряд чётных 2..20, 3 пропуска (вопрос про нечётное 7 — отдельная реплика повтора)
    var values = rangeArr(2, 20, 2);
    var gaps = pickIndices(rng, 1, 9, 3);
    var steps = function (missing) {
      var out = ["Шагай через два: 2, 4, 6, 8…"];
      for (var i = 0; i < missing.length; i++) {
        out.push("После " + (missing[i] - 2) + " идёт " + missing[i] + ".");
      }
      return out;
    };
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Считаем парами: 2, 4, … Назови пропущенные.",
      skin: "bridge",
      after2: "Каждая пара — это два: после 8 идёт 10, а не 9.",
      steps: steps,
      visual: function (missing) { return w1(2, 20, 2, 2, 20, values, missing); }
    });
  }

  function genA23(rng) {
    var n = 10 * randInt(rng, 1, 9);
    // ровно одна смена направления среди 4 шагов
    var patterns = [
      [1, 1, -1, -1],
      [1, -1, -1, -1],
      [1, 1, 1, -1],
      [-1, -1, 1, 1],
      [-1, 1, 1, 1],
      [-1, -1, -1, 1]
    ];
    var pat = pick(patterns, rng);
    var stops = [];
    var cur = n;
    var i;
    for (i = 0; i < pat.length; i++) {
      cur += pat[i];
      stops.push(cur);
    }
    var values = [n].concat(stops);
    var stepsText = [];
    for (i = 0; i < pat.length; i++) {
      stepsText.push("Шаг " + (i + 1) + ": " + (pat[i] > 0 ? "+1" : "−1") + " → " + stops[i] + ".");
    }
    stepsText.unshift("Старт: " + n + ".");
    var start = clampInt(n - 5, 1, 91);
    var promptSteps = [];
    for (i = 0; i < pat.length; i++) promptSteps.push(pat[i] > 0 ? "+1" : "−1");
    return seqFromRow(rng, {
      values: values,
      gapIdx: [1, 2, 3, 4],
      prompt: "С " + n + ": " + promptSteps.join(", ") + ". Назови все остановки!",
      skin: "road",
      after2: "Показывай пальцем каждый шаг: " + stops[0] + ", " + stops[1] + "… Дальше шагай так же.",
      steps: stepsText,
      visual: function (missing) { return w1(1, 100, 1, start, start + 9, [n], uniqSort(stops)); }
    });
  }

  function genA24(rng) {
    var s = 10 * randInt(rng, 1, 9);
    var alien = s <= 80 ? s + 12 : s - 8;
    var row = [s, s + 1, alien, s + 3, s + 4, s + 5];
    var proper = s + 2;
    return choiceInst(rng, {
      prompt: "Какая карточка лишняя: " + row.join(", ") + "?",
      skin: "choice",
      hint: makeHint("Прочитай ряд по порядку и замри, где споткнулся.", [
        "Ряд идёт по порядку: " + s + ", " + (s + 1) + ", " + proper + ", " + (s + 3) + "…",
        "После " + (s + 1) + " должно идти " + proper + ".",
        "Лишняя карточка — " + alien + "."
      ]),
      visual: w1(1, 100, 1, s, s + 9, [s, s + 1, proper, s + 3, s + 4, s + 5], []),
      correct: alien,
      candidates: [proper, s + 1, s + 3, s + 4],
      count: 4, min: 1, max: 100
    });
  }

  function genA25(rng) {
    var up = rng() < 0.5;
    var base = pick([96, 97], rng);
    var values;
    if (up) values = rangeArr(base, 100, 1);
    else values = rangeArr(100, base, -1);
    var inner = [];
    for (var p = 1; p <= values.length - 2; p++) inner.push(p);
    var gaps = shuffle(inner, rng).slice(0, 2);
    gaps.sort(function (x, y) { return x - y; });
    var missingList = [];
    var rowView = [];
    for (var i = 0; i < values.length; i++) {
      if (gaps.indexOf(i) === -1) rowView.push(String(values[i]));
      else { rowView.push("?"); missingList.push(values[i]); }
    }
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Качели у сотни! Какие числа пропущены?",
      skin: "train",
      after2: "100 — круглое; перед ним 99, после 99 — 100. Считай по одному.",
      steps: [
        "Ряд идёт " + (up ? "вверх" : "вниз") + ": " + rowView.join(", ") + ".",
        "Считай по одному, не перескакивай через число.",
        "Пропущены числа " + missingList.join(" и ") + "."
      ],
      visual: function (missing) { return w1(90, 100, 1, 90, 100, values, missing, up ? "forward" : "back"); }
    });
  }

  // ============================================================
  // Раздел «б» — устный счёт до 20
  // ============================================================

  function genB01(rng) {
    var a = randInt(rng, 2, 6);
    var b = randInt(rng, 1, 10 - a);
    var sum = a + b;
    return choiceInst(rng, {
      prompt: "На одной грядке " + a + " " + plural(a, "утёнок", "утёнка", "утят") + ", на другой " + b + ". Сколько всего?",
      skin: "garden",
      hint: makeHint("Начни с " + a + " и шагай дальше до конца второй грядки.", [
        "Считай дальше от " + a + ": " + listNums(a + 1, sum) + ".",
        a + " + " + b + " = " + sum + "."
      ]),
      visual: w2(a, b, "duckling", true),
      correct: sum,
      candidates: [b, sum - 1, sum + 1],
      count: 3, min: 1, max: 20
    });
  }

  function genB02(rng) {
    var a = randInt(rng, 2, 10);
    var b = randInt(rng, 1, a - 1);
    var c = a - b;
    return choiceInst(rng, {
      prompt: "У Пирата было " + a + " " + plural(a, "косточка", "косточки", "косточек") + ", " + b + " он закопал. Сколько осталось?",
      skin: "feeding",
      hint: makeHint("Закопал — стало меньше. Закрой " + b + " " + plural(b, "кружочек", "кружочка", "кружочков") + " и посчитай остальные.", [
        "Было " + a + ".",
        "Закрываем " + b + " — считаем оставшиеся.",
        a + " − " + b + " = " + c + "."
      ]),
      visual: w2(a, b, "coin", true),
      correct: c,
      candidates: [a + b, c + 1, c - 1],
      count: 3, min: 1, max: 20
    });
  }

  function genB03(rng) {
    var n = randInt(rng, 3, 6);
    var p = randInt(rng, 1, n - 1);
    var c = n - p;
    return choiceInst(rng, {
      prompt: "В домике " + n + " " + plural(n, "цыплёнок", "цыплёнка", "цыплят") + ". " +
        p + " " + (p === 1 ? "вышел" : "вышли") + " погулять. Сколько осталось в домике?",
      skin: "choice",
      hint: makeHint("Сколько надо добавить к " + p + ", чтобы стало " + n + "?", [
        p + " и ещё сколько — это " + n + "?",
        "Проверь: " + p + " + " + c + " = " + n + ".",
        "В окошке — " + c + "."
      ]),
      visual: w4(n, p),
      correct: c,
      candidates: [n, c + 1, c - 1, p],
      count: 3, min: 1, max: 20
    });
  }

  function genB04(rng) {
    var n = randInt(rng, 7, 10);
    var p = randInt(rng, 1, n - 1);
    var c = n - p;
    return choiceInst(rng, {
      prompt: "В домике " + n + ". В одном окошке " + p + ". Кто в другом?",
      skin: "choice",
      hint: makeHint("Дополни " + p + " до 10, потом отними лишнее до " + n + ".", [
        p + " + " + (10 - p) + " = 10.",
        "До " + n + " нужно на " + (10 - n) + " меньше: " + p + " + " + c + " = " + n + ".",
        "В другом окошке — " + c + "."
      ]),
      visual: w4(n, p),
      correct: c,
      candidates: [n, c + 1, c - 1, p],
      count: 3, min: 1, max: 20
    });
  }

  function genB05(rng) {
    var p = randInt(rng, 1, 9);
    var c = 10 - p;
    return choiceInst(rng, {
      prompt: "В рамке " + p + " зёрнышек. Сколько клеточек пустых?",
      skin: "bubbles",
      hint: makeHint("Считай пустые клеточки: " + p + " и сколько — это 10?", [
        "В рамке 10 клеток.",
        "Занято " + p + ".",
        "Пустых: 10 − " + p + " = " + c + "."
      ]),
      visual: w2(p, 0, "grain", true),
      correct: c,
      candidates: [p, c + 1, c - 1, c + 2],
      count: 3, min: 1, max: 10
    });
  }

  function genB06(rng) {
    var k = randInt(rng, 1, 9);
    var c = 10 + k;
    return choiceInst(rng, {
      prompt: "Десять цыплят и ещё " + k + ". Сколько всего?",
      skin: "bubbles",
      hint: makeHint("Десяток — это один впереди, а единицы — хвостик " + k + ".", [
        "Полная рамка — 10.",
        "Ещё " + k + " — это " + k + " " + plural(k, "единица", "единицы", "единиц") + ".",
        "10 и " + k + " — число " + c + "."
      ]),
      visual: w2(10, k, "chick", true),
      correct: c,
      candidates: [k, k + 1],
      count: 3, min: 1, max: 20
    });
  }

  function genB07(rng) {
    var k = randInt(rng, 1, 9);
    var a = 10 + k;
    return choiceInst(rng, {
      prompt: "Было " + a + " яиц, 10 убрали в корзинку. Сколько осталось?",
      skin: "garden",
      hint: makeHint("Убрали целый десяток — остался только хвостик.", [
        "Целая рамка — десять, её убрали.",
        "Остался хвостик: " + k + ".",
        a + " − 10 = " + k + "."
      ]),
      visual: w2(10, k, "egg", true),
      correct: k,
      candidates: [k + 9, a, k + 1],
      count: 3, min: 1, max: 20
    });
  }

  function genB08(rng) {
    var k = randInt(rng, 1, 3);
    var a = randInt(rng, 10, 20 - k);
    if ((a % 10) + k > 9) a -= ((a % 10) + k - 9);
    var c = a + k;
    var start = clampInt(a - 5, 1, 9);
    var stepsText = [
      "Начни с " + a + ".",
      "Шагай вперёд " + k + " " + plural(k, "раз", "раза", "раз") + ": " + listNums(a + 1, c) + ".",
      a + " + " + k + " = " + c + "."
    ];
    return choiceInst(rng, {
      prompt: "На ветке " + a + " " + plural(a, "птичка", "птички", "птичек") + ". " +
        (k === 1 ? "Прилетела ещё 1." : "Прилетели ещё " + k + ".") + " Сколько стало?",
      skin: "road",
      hint: makeHint("Шагни вперёд " + k + " " + plural(k, "раз", "раза", "раз") + ": " + listNums(a + 1, c) + ".", stepsText),
      visual: w1(1, 20, 1, start, start + 11, [a], [a]),
      correct: c,
      candidates: [c + 1, c - 1, c - 2, a, k],
      count: 3, min: 1, max: 20
    });
  }

  function genB09(rng) {
    var k = randInt(rng, 1, 3);
    var a = randInt(rng, 10 + k, 19);
    var c = a - k;
    var start = clampInt(a - 5, 1, 9);
    return choiceInst(rng, {
      prompt: "Было " + a + " яблок, упало " + k + ". Сколько осталось?",
      skin: "road",
      hint: makeHint("Шагни назад " + k + " " + plural(k, "раз", "раза", "раз") + ": " + listNums(a - 1, c) + ".", [
        "Начни с " + a + ".",
        "Шагай назад " + k + " " + plural(k, "раз", "раза", "раз") + ": " + listNums(a - 1, c) + ".",
        a + " − " + k + " = " + c + "."
      ]),
      visual: w1(1, 20, 1, start, start + 11, [a], [a]),
      correct: c,
      candidates: [c + 1, c - 1, a, a + k],
      count: 3, min: 1, max: 20
    });
  }

  function genB10(rng) {
    var a = randInt(rng, 6, 9);
    var b = randInt(rng, 11 - a, 9);
    var c = a + b;
    var need = 10 - a;
    var rem = c - 10;
    return choiceInst(rng, {
      prompt: a + " " + plural(a, "цыплёнок", "цыплёнка", "цыплят") + " и " + b + ". Сначала добавь до 10, потом остаток",
      skin: "bubbles",
      hint: makeHint("Сколько не хватает " + a + " до 10? Разложи " + b + " на две части.", [
        "До 10 не хватает " + need + ": " + a + " + " + need + " = 10.",
        b + " — это " + need + " и " + rem + ".",
        "10 + " + rem + " = " + c + "."
      ]),
      visual: w2(a, b, "chick", true),
      correct: c,
      candidates: [c - 1, c + 1, 10, c - 2, b],
      count: 4, min: 1, max: 20
    });
  }

  function genB11(rng) {
    var b = randInt(rng, 2, 9);
    var c = 9 + b;
    var rem = b - 1;
    return choiceInst(rng, {
      prompt: "9 + " + b + ": добери до 10 единичкой, потом прибавь остаток",
      skin: "bubbles",
      hint: makeHint("9 + 1 = 10. Сколько осталось прибавить от " + b + "?", [
        "9 + 1 = 10.",
        b + " — это 1 и " + rem + ".",
        "10 + " + rem + " = " + c + "."
      ]),
      visual: w2(9, b, "chick", true),
      correct: c,
      candidates: [c - 1, c + 1, 10, b],
      count: 4, min: 1, max: 20
    });
  }

  function genB12(rng) {
    var u = randInt(rng, 1, 8);
    var a = 10 + u;
    var b = randInt(rng, u + 1, 9);
    var rest = b - u;
    var c = 10 - rest;
    return choiceInst(rng, {
      prompt: a + " − " + b + ": сначала отними до десятка, потом остальное",
      skin: "bubbles",
      strategy: "subtract_parts",
      hint: makeHint("Сначала отними до десятка: " + a + " − " + u + " = 10. Потом отними остаток от " + b + ".", [
        b + " — это " + u + " и " + rest + ".",
        a + " − " + u + " = 10.",
        "10 − " + rest + " = " + c + "."
      ]),
      visual: w1(1, 20, 1, clampInt(a - 11, 1, 9), clampInt(a - 11, 1, 9) + 11, [a, 10], [10]),
      correct: c,
      candidates: [c + 1, b, c - 1, 10 - b],
      count: 4, min: 1, max: 20
    });
  }

  function genB13(rng) {
    var b = randInt(rng, 2, 9);
    var c = 20 - b;
    var low = 10 - b;
    return choiceInst(rng, {
      prompt: "20 − " + b + ": два десятка, развяжи один и отними",
      skin: "bubbles",
      hint: makeHint("Развяжи один десяток: 10 − " + b + " = " + low + ". Да ещё второй десяток.", [
        "10 − " + b + " = " + low + ".",
        "Да ещё второй десяток — 10.",
        "10 + " + low + " = " + c + "."
      ]),
      visual: w2(10, 10, "egg", true),
      correct: c,
      candidates: [10 + b, low, c + 1, c - 1],
      count: 4, min: 1, max: 20
    });
  }

  function genB14(rng) {
    var u = randInt(rng, 1, 8);
    var a = 10 + u;
    var b = randInt(rng, u + 1, 9);
    var low = 10 - b;
    var c = low + u;
    return choiceInst(rng, {
      prompt: a + " − " + b + ": вычти " + b + " из десятка, а потом верни хвостик",
      skin: "bubbles",
      strategy: "subtract_from_ten",
      hint: makeHint("Вычти " + b + " из десятка: 10 − " + b + " = " + low + ". Не забудь хвостик " + u + ".", [
        "10 − " + b + " = " + low + ".",
        "Прибавь хвостик " + u + ".",
        low + " + " + u + " = " + c + "."
      ]),
      visual: w3(a, rangeArr(1, 10, 1), rangeArr(1, b, 1)),
      correct: c,
      candidates: [low, c + 1, c - 1, b, u],
      count: 4, min: 1, max: 20
    });
  }

  function genB15(rng) {
    var a = randInt(rng, 2, 9);
    var c = 2 * a;
    return choiceInst(rng, {
      prompt: "На двух тарелках по " + a + " " + (a <= 4 ? "яблока" : "яблок") + ". Сколько всего?",
      skin: "feeding",
      hint: makeHint("Это " + a + " и ещё столько же " + a + ". Шагай дальше от " + a + ".", [
        a + " и ещё " + a + ".",
        "Шагай: " + listNums(a + 1, c) + ".",
        a + " + " + a + " = " + c + "."
      ]),
      visual: w2(a, a, "apple", true),
      correct: c,
      candidates: [a + 1, c - 1, c + 1, c + 2],
      count: 3, min: 1, max: 20
    });
  }

  function genB16(rng) {
    var n = pick([4, 6, 8, 10, 12, 14, 16, 18], rng);
    var c = n / 2;
    return choiceInst(rng, {
      prompt: n + " " + plural(n, "яблоко", "яблока", "яблок") + " на две тарелки поровну. Сколько на каждой?",
      skin: "feeding",
      hint: makeHint("Раздавай по одному: тебе и другу, пока не кончатся. Поровну ли?", [
        n + " яблок делим на две равные кучки.",
        "Пополам: " + c + " и " + c + ".",
        c + " + " + c + " = " + n + ", значит на каждой тарелке " + c + "."
      ]),
      visual: w6([{ count: n, icon: "apple", label: "всего" }, { count: 0, icon: "plate", label: "тарелка 1" }, { count: 0, icon: "plate", label: "тарелка 2" }], 3),
      correct: c,
      candidates: [c - 1, c + 1, n, c + 2],
      count: 4, min: 1, max: 20
    });
  }

  function genB17(rng) {
    // пары выражений заданы явно (R2, п. 5.1)
    var pairs = [
      { le: "6 + 7", re: "8 + 5", lv: 13, rv: 13 },
      { le: "13 − 4", re: "12 − 3", lv: 9, rv: 9 },
      { le: "9 + 4", re: "7 + 7", lv: 13, rv: 14 },
      { le: "5 + 6", re: "12 − 1", lv: 11, rv: 11 },
      { le: "8 + 9", re: "9 + 9", lv: 17, rv: 18 },
      { le: "15 − 6", re: "7 + 2", lv: 9, rv: 9 },
      { le: "6 + 6", re: "9 + 4", lv: 12, rv: 13 }
    ];
    var pair = pick(pairs, rng);
    var correctKey = pair.lv > pair.rv ? "left" : (pair.rv > pair.lv ? "right" : "eq");
    var relText = pair.lv > pair.rv
      ? pair.lv + " больше " + pair.rv + " — " + pair.le + " больше."
      : (pair.rv > pair.lv
        ? pair.rv + " больше " + pair.lv + " — " + pair.re + " больше."
        : "Обе стороны равны " + pair.lv + " — одинаково.");
    var opts = shuffle([
      { key: "left", label: pair.le + " больше" },
      { key: "right", label: pair.re + " больше" },
      { key: "eq", label: "одинаково" }
    ], rng);
    var options = [], answerId = null;
    for (var i = 0; i < opts.length; i++) {
      var id = "o" + (i + 1);
      options.push({ id: id, label: opts[i].label });
      if (opts[i].key === correctKey) answerId = id;
    }
    var markers = uniqSort([pair.lv, pair.rv]);
    return {
      prompt: pair.le + " и " + pair.re + ": одинаково или где-то больше?",
      speech: pair.le + " и " + pair.re + ": одинаково или где-то больше?",
      mode: "choice",
      skin: "choice",
      hint: makeHint("Посчитай обе стороны и сравни ответы.", [
        "Левая сторона: " + pair.le + " = " + pair.lv + ".",
        "Правая сторона: " + pair.re + " = " + pair.rv + ".",
        relText
      ]),
      visual: (function () {
        var lo = Math.min(pair.lv, pair.rv), hi = Math.max(pair.lv, pair.rv);
        var start = Math.max(1, Math.min(11, lo - 1));
        if (hi > start + 9) start = Math.max(1, hi - 9);
        return w1(1, 20, 1, start, start + 9, markers, []);
      })(),
      options: options,
      answerId: answerId
    };
  }

  function genB18(rng) {
    var a = randInt(rng, 5, 9);
    var pMin = Math.max(2, 11 - a);
    var p = randInt(rng, pMin, 9);
    var s = a + p;
    var form1 = rng() < 0.5;
    var correct, known, prompt;
    if (form1) {
      correct = p;
      known = a;
      prompt = a + " + ? = " + s + ". Кто спрятался в окошке?";
    } else {
      correct = a;
      known = p;
      prompt = "? + " + p + " = " + s + ". Кто спрятался в окошке?";
    }
    return choiceInst(rng, {
      prompt: prompt,
      skin: "choice",
      hint: makeHint("Целое " + s + ", известная часть " + known + ". Сколько не хватает к " + known + " до " + s + "?", [
        "Целое — " + s + ", известная часть — " + known + ".",
        "Дополни " + known + " до 10: " + known + " + " + (10 - known) + " = 10.",
        "До " + s + " ещё " + (s - 10) + ": всего " + (10 - known) + " + " + (s - 10) + " = " + correct + "."
      ]),
      visual: w4(s, known),
      correct: correct,
      candidates: [correct + 1, correct - 1, s, known],
      count: 4, min: 1, max: 20
    });
  }

  function genB19(rng) {
    var b = randInt(rng, 2, 9);
    var c0 = randInt(rng, 2, 9);
    var x = b + c0;
    var start = clampInt(x - 9, 1, 11);
    return choiceInst(rng, {
      prompt: "? − " + b + " = " + c0 + ". Какое число было?",
      skin: "bubbles",
      hint: makeHint("Собери обратно: " + c0 + " и " + b + " — это сколько получится?", [
        "Неизвестное — это целое: оно больше " + c0 + ".",
        "Собери обратно сложением: " + c0 + " + " + b + ".",
        c0 + " + " + b + " = " + x + "."
      ]),
      visual: w1(1, 20, 1, start, start + 9, [b, c0], [c0]),
      correct: x,
      candidates: [c0 - b, b, x + 1, x - 1, c0],
      count: 4, min: 1, max: 20
    });
  }

  // цепочка действий без скобок: все промежуточные в [1;20], хотя бы один переход через 10
  function genChainData(rng, steps, startMin, startMax) {
    var attempt, i;
    for (attempt = 0; attempt < 600; attempt++) {
      var start = randInt(rng, startMin, startMax);
      var cur = start, minV = start, maxV = start, crossings = 0, ok = true;
      var ops = [], operands = [], chain = [start];
      for (i = 0; i < steps; i++) {
        var op = rng() < 0.5 ? 1 : -1;
        var hi = op > 0 ? Math.min(9, 20 - cur) : Math.min(9, cur - 1);
        if (hi < 1) { ok = false; break; }
        var operand = randInt(rng, 1, hi);
        var next = cur + op * operand;
        if (next < 1 || next > 20) { ok = false; break; }
        if ((cur <= 10 && next > 10) || (cur >= 10 && next < 10)) crossings++;
        ops.push(op);
        operands.push(operand);
        chain.push(next);
        cur = next;
        if (next < minV) minV = next;
        if (next > maxV) maxV = next;
      }
      if (!ok || crossings < 1) continue;
      if (maxV - minV > 11) continue;
      return { start: start, ops: ops, operands: operands, chain: chain, min: minV, max: maxV };
    }
    return null;
  }

  function chainPrompt(start, ops, operands) {
    var parts = [String(start)];
    for (var i = 0; i < ops.length; i++) {
      parts.push(ops[i] > 0 ? "+" : "−");
      parts.push(String(operands[i]));
    }
    return parts.join(" ");
  }

  function genB20(rng) {
    var d = genChainData(rng, 3, 1, 9) || { start: 8, ops: [1, -1, 1], operands: [5, 6, 4], chain: [8, 13, 7, 11], min: 7, max: 13 };
    var start = d.start, chain = d.chain, ops = d.ops, operands = d.operands;
    var sym = function (o) { return o > 0 ? "+" : "−"; };
    var w = clampInt(d.min, 1, 9);
    var steps = [
      "Сначала " + start + " " + sym(ops[0]) + " " + operands[0] + " = " + chain[1] + ".",
      chain[1] + " " + sym(ops[1]) + " " + operands[1] + " = " + chain[2] + ".",
      chain[2] + " " + sym(ops[2]) + " " + operands[2] + " = " + chain[3] + "."
    ];
    return seqFromRow(rng, {
      values: chain,
      gapIdx: [1, 2, 3],
      prompt: chainPrompt(start, ops, operands) + ". Считай по шагам",
      skin: "road",
      after2: "Считай слева направо. Сначала " + start + " " + sym(ops[0]) + " " + operands[0] + " — где фишка?",
      steps: steps,
      visual: function () { return w1(1, 20, 1, w, w + 11, uniqSort(chain), [chain[chain.length - 1]]); }
    });
  }

  function genB21(rng) {
    var d = genChainData(rng, 4, 3, 19) || { start: 12, ops: [-1, 1, 1, -1], operands: [4, 3, 5, 2], chain: [12, 8, 11, 16, 14], min: 8, max: 16 };
    var start = d.start, chain = d.chain, ops = d.ops, operands = d.operands;
    var sym = function (o) { return o > 0 ? "+" : "−"; };
    var w = clampInt(d.min, 1, 9);
    var steps = [
      "Сначала " + start + " " + sym(ops[0]) + " " + operands[0] + " = " + chain[1] + ".",
      chain[1] + " " + sym(ops[1]) + " " + operands[1] + " = " + chain[2] + ".",
      chain[2] + " " + sym(ops[2]) + " " + operands[2] + " = " + chain[3] + ".",
      chain[3] + " " + sym(ops[3]) + " " + operands[3] + " = " + chain[4] + "."
    ];
    return seqFromRow(rng, {
      values: chain,
      gapIdx: [1, 2, 3, 4],
      prompt: chainPrompt(start, ops, operands) + ". Шагай по дорожке!",
      skin: "road",
      after2: "Нельзя сначала складывать соседние числа: действия идут строго слева направо.",
      steps: steps,
      visual: function () { return w1(1, 20, 1, w, w + 11, uniqSort(chain), [chain[chain.length - 1]]); }
    });
  }

  function genB22(rng) {
    var a = randInt(rng, 6, 9);
    var b = randInt(rng, 11 - a, 9);
    var c = a + b;
    var need = 10 - a;
    var rem = c - 10;
    return choiceInst(rng, {
      prompt: "На пруду плавали " + a + " уток, приплыли ещё " + b + ". Сколько стало?",
      skin: "feeding",
      hint: makeHint("Приплыли — стало больше. Посчитай всех вместе: дополни " + a + " до 10.", [
        a + " + " + need + " = 10.",
        b + " — это " + need + " и " + rem + ".",
        "10 + " + rem + " = " + c + "."
      ]),
      visual: w2(a, b, "duckling", true),
      correct: c,
      candidates: [a - b, c - 1, c + 1, b, a],
      count: 4, min: 1, max: 20
    });
  }

  function genB23(rng) {
    var u = randInt(rng, 1, 6);
    var a = 10 + u;
    var b = randInt(rng, u + 1, 9);
    var c = a - b;
    var rest = b - u;
    return choiceInst(rng, {
      prompt: "В лукошке " + a + " яиц, " + b + " переложили в корзинку. Сколько осталось?",
      skin: "feeding",
      hint: makeHint("Переложили — в лукошке стало меньше. Отними " + b + " по частям: сначала до десятка.", [
        "Переложили — значит, вычитаем: " + a + " − " + b + ".",
        a + " − " + u + " = 10.",
        "10 − " + rest + " = " + c + "."
      ]),
      visual: w2(10, u, "egg", true),
      correct: c,
      candidates: [a + b, c + 1, c - 1, b, u],
      count: 4, min: 1, max: 20
    });
  }

  function genB24(rng) {
    var a = randInt(rng, 1, 8);
    var b = randInt(rng, 1, 8);
    var cMax = Math.min(8, 20 - a - b);
    var c3 = randInt(rng, 1, cMax);
    var s = a + b + c3;
    return choiceInst(rng, {
      prompt: a + " + " + b + " + " + c3 + ". Сложи три кучки",
      skin: "garden",
      hint: makeHint("Сначала сложи " + a + " и " + b + ", потом прибавь " + c3 + ". Ищи удобный десяток.", [
        a + " + " + b + " = " + (a + b) + ".",
        (a + b) + " + " + c3 + " = " + s + ".",
        "Всего " + s + "."
      ]),
      visual: w6([{ count: a, icon: "carrot" }, { count: b, icon: "carrot" }, { count: c3, icon: "carrot" }], 3),
      correct: s,
      candidates: [a + b, s + 1, s - 1, a + c3, b + c3],
      count: 4, min: 1, max: 20
    });
  }

  function genB25(rng) {
    // пары выражений с переходом через 10 заданы явно (R2, п. 5.1)
    var pairs = [
      { le: "7 + 5", re: "14 − 3", lv: 12, rv: 11 },
      { le: "6 + 8", re: "9 + 5", lv: 14, rv: 14 },
      { le: "8 + 6", re: "15 − 8", lv: 14, rv: 7 },
      { le: "9 + 6", re: "13 − 2", lv: 15, rv: 11 },
      { le: "7 + 8", re: "9 + 7", lv: 15, rv: 16 },
      { le: "6 + 7", re: "14 − 1", lv: 13, rv: 13 }
    ];
    var pair = pick(pairs, rng);
    var correctKey = pair.lv > pair.rv ? "left" : (pair.rv > pair.lv ? "right" : "eq");
    var relText = pair.lv > pair.rv
      ? pair.lv + " больше " + pair.rv + " — тяжелее левая чаша."
      : (pair.rv > pair.lv
        ? pair.rv + " больше " + pair.lv + " — тяжелее правая чаша."
        : "Обе чаши равны — одинаково.");
    var opts = shuffle([
      { key: "left", label: pair.le },
      { key: "right", label: pair.re },
      { key: "eq", label: "одинаково" }
    ], rng);
    var options = [], answerId = null;
    for (var i = 0; i < opts.length; i++) {
      var id = "o" + (i + 1);
      options.push({ id: id, label: opts[i].label });
      if (opts[i].key === correctKey) answerId = id;
    }
    return {
      prompt: "Что тяжелее: " + pair.le + " или " + pair.re + "?",
      speech: "Что тяжелее: " + pair.le + " или " + pair.re + "?",
      mode: "choice",
      skin: "choice",
      hint: makeHint("Каждая чаша — свой пример. Посчитай обе стороны и сравни ответы.", [
        "Левая чаша: " + pair.le + " = " + pair.lv + ".",
        "Правая чаша: " + pair.re + " = " + pair.rv + ".",
        relText
      ]),
      visual: (function () {
        var lo = Math.min(pair.lv, pair.rv), hi = Math.max(pair.lv, pair.rv);
        var start = Math.max(1, Math.min(11, lo - 1));
        if (hi > start + 9) start = Math.max(1, hi - 9);
        return w1(1, 20, 1, start, start + 9, uniqSort([pair.lv, pair.rv]), []);
      })(),
      options: options,
      answerId: answerId
    };
  }

  // ============================================================
  // Реестр 50 упражнений
  // ============================================================
  var META = [
    { id: "a-01", section: "a", number: 1, level: 1, title: "Цыплята в рамке", subtopic: "Прямой счёт 1–10", mode: "choice", engine: "D", skin: "bubbles", widget: "W2", gen: genA01 },
    { id: "a-02", section: "a", number: 2, level: 1, title: "Зёрнышки в двух кормушках", subtopic: "Прямой счёт 11–20", mode: "choice", engine: "D", skin: "bubbles", widget: "W2", gen: genA02 },
    { id: "a-03", section: "a", number: 3, level: 1, title: "Поезд до станции 20", subtopic: "Прямой счёт 1–20, порядок", mode: "sequence", engine: "C", skin: "train", widget: null, gen: genA03 },
    { id: "a-04", section: "a", number: 4, level: 2, title: "Гусеница зовёт дальше", subtopic: "Прямой счёт от любого числа до 20", mode: "choice", engine: "B", skin: "bubbles", widget: "W1", gen: genA04 },
    { id: "a-05", section: "a", number: 5, level: 2, title: "Мостик через ручей", subtopic: "Пропуски в ряду 1–50", mode: "sequence", engine: "C", skin: "bridge", widget: "W1", gen: genA05 },
    { id: "a-06", section: "a", number: 6, level: 2, title: "Мешки с зерном", subtopic: "Круглые числа, счёт десятками", mode: "choice", engine: "D", skin: "garden", widget: "W1", gen: genA06 },
    { id: "a-07", section: "a", number: 7, level: 3, title: "Дырявый сотенный квадрат", subtopic: "Сотенный квадрат 1–100", mode: "pairs", engine: "A", skin: "pairs", widget: "W5", gen: genA07 },
    { id: "a-08", section: "a", number: 8, level: 1, title: "Ракета взлетает", subtopic: "Обратный счёт 10→1", mode: "sequence", engine: "C", skin: "bridge", widget: "W1", gen: genA08 },
    { id: "a-09", section: "a", number: 9, level: 2, title: "Свечки задуваем", subtopic: "Обратный счёт 20→1", mode: "sequence", engine: "C", skin: "bridge", widget: "W1", gen: genA09 },
    { id: "a-10", section: "a", number: 10, level: 2, title: "Поезд едет обратно", subtopic: "Обратный счёт десятками 100→10", mode: "sequence", engine: "C", skin: "train", widget: "W1", gen: genA10 },
    { id: "a-11", section: "a", number: 11, level: 3, title: "Лягушка прыгает назад", subtopic: "Обратный счёт через круглое число", mode: "sequence", engine: "C", skin: "road", widget: "W1", gen: genA11 },
    { id: "a-12", section: "a", number: 12, level: 3, title: "Шаг назад от сотни", subtopic: "Обратный счёт 100→95", mode: "sequence", engine: "C", skin: "bridge", widget: "W1", gen: genA12 },
    { id: "a-13", section: "a", number: 13, level: 2, title: "Пчёлка плюс-минус один", subtopic: "+1 и −1 в пределах 20", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genA13 },
    { id: "a-14", section: "a", number: 14, level: 3, title: "Через десяток", subtopic: "Переход через десяток вперёд", mode: "choice", engine: "B", skin: "bubbles", widget: "W1", gen: genA14 },
    { id: "a-15", section: "a", number: 15, level: 2, title: "Овечки по бокам", subtopic: "Соседи числа", mode: "sequence", engine: "C", skin: "bridge", widget: "W1", gen: genA15 },
    { id: "a-16", section: "a", number: 16, level: 2, title: "Сколько десятков?", subtopic: "Круглые числа и десятки", mode: "pairs", engine: "A", skin: "pairs", widget: "W1", gen: genA16 },
    { id: "a-17", section: "a", number: 17, level: 3, title: "Кто больше?", subtopic: "Сравнение чисел до 100", mode: "choice", engine: "A", skin: "choice", widget: "W5", gen: genA17 },
    { id: "a-18", section: "a", number: 18, level: 2, title: "Который по счёту?", subtopic: "Порядок в ряду", mode: "choice", engine: "D", skin: "choice", widget: "W6", gen: genA18 },
    { id: "a-19", section: "a", number: 19, level: 3, title: "Который с конца?", subtopic: "Порядок с конца", mode: "choice", engine: "D", skin: "choice", widget: "W6", gen: genA19 },
    { id: "a-20", section: "a", number: 20, level: 3, title: "Соседи круглого числа", subtopic: "Соседи круглых чисел", mode: "sequence", engine: "C", skin: "bridge", widget: "W1", gen: genA20 },
    { id: "a-21", section: "a", number: 21, level: 3, title: "Пропуск у десятка", subtopic: "Пропуск через десяток вперёд", mode: "sequence", engine: "C", skin: "bridge", widget: "W1", gen: genA21 },
    { id: "a-22", section: "a", number: 22, level: 2, title: "Пары сапожек", subtopic: "Счёт двойками до 20, чётные числа", mode: "sequence", engine: "C", skin: "bridge", widget: "W1", gen: genA22 },
    { id: "a-23", section: "a", number: 23, level: 5, title: "Цепочка плюс-минус", subtopic: "+1/−1, цепочка шагов", mode: "sequence", engine: "C", skin: "road", widget: "W1", gen: genA23 },
    { id: "a-24", section: "a", number: 24, level: 4, title: "Карточка-пришелец", subtopic: "Поиск ошибки в ряду", mode: "choice", engine: "A", skin: "choice", widget: "W1", gen: genA24 },
    { id: "a-25", section: "a", number: 25, level: 4, title: "Качели у сотни", subtopic: "Переход через 100 вперёд и назад", mode: "sequence", engine: "C", skin: "train", widget: "W1", gen: genA25 },

    { id: "b-01", section: "b", number: 1, level: 1, title: "Утята на двух грядках", subtopic: "Сложение в пределах 10", mode: "choice", engine: "D", skin: "garden", widget: "W2", gen: genB01 },
    { id: "b-02", section: "b", number: 2, level: 1, title: "Костик и косточки", subtopic: "Вычитание в пределах 10", mode: "choice", engine: "D", skin: "feeding", widget: "W2", gen: genB02 },
    { id: "b-03", section: "b", number: 3, level: 1, title: "Домик числа 3–6", subtopic: "Состав числа 3–6", mode: "choice", engine: "D", skin: "choice", widget: "W4", gen: genB03 },
    { id: "b-04", section: "b", number: 4, level: 2, title: "Домик числа 7–10", subtopic: "Состав числа 7–10", mode: "choice", engine: "D", skin: "choice", widget: "W4", gen: genB04 },
    { id: "b-05", section: "b", number: 5, level: 2, title: "Сколько пустых клеточек?", subtopic: "Дополнение до 10", mode: "choice", engine: "D", skin: "bubbles", widget: "W2", gen: genB05 },
    { id: "b-06", section: "b", number: 6, level: 1, title: "Десяток и хвостик", subtopic: "Десяток и единицы (10 + k)", mode: "choice", engine: "D", skin: "bubbles", widget: "W2", gen: genB06 },
    { id: "b-07", section: "b", number: 7, level: 2, title: "Убрали целый десяток", subtopic: "Вычитание десятка", mode: "choice", engine: "D", skin: "garden", widget: "W2", gen: genB07 },
    { id: "b-08", section: "b", number: 8, level: 2, title: "Плюс два без перехода", subtopic: "+1…+3 без перехода", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genB08 },
    { id: "b-09", section: "b", number: 9, level: 2, title: "Минус два без перехода", subtopic: "−1…−3 без перехода", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genB09 },
    { id: "b-10", section: "b", number: 10, level: 3, title: "Дополни до десятка", subtopic: "Сложение с переходом через 10", mode: "choice", engine: "D", skin: "bubbles", widget: "W2", gen: genB10 },
    { id: "b-11", section: "b", number: 11, level: 3, title: "Девять плюс", subtopic: "Сложение вида 9 + b", mode: "choice", engine: "D", skin: "bubbles", widget: "W2", gen: genB11 },
    { id: "b-12", section: "b", number: 12, level: 3, title: "Разложи и вычти", subtopic: "Вычитание с переходом через 10 (по частям)", mode: "choice", engine: "A", skin: "bubbles", widget: "W1", strategy: "subtract_parts", gen: genB12 },
    { id: "b-13", section: "b", number: 13, level: 3, title: "Из полного десятка", subtopic: "Вычитание из 20", mode: "choice", engine: "D", skin: "bubbles", widget: "W2", gen: genB13 },
    { id: "b-14", section: "b", number: 14, level: 4, title: "Забери из десятка", subtopic: "Вычитание через десяток (из десятка)", mode: "choice", engine: "A", skin: "bubbles", widget: "W3", strategy: "subtract_from_ten", gen: genB14 },
    { id: "b-15", section: "b", number: 15, level: 2, title: "Одинаковые пары", subtopic: "Удвоение", mode: "choice", engine: "D", skin: "feeding", widget: "W2", gen: genB15 },
    { id: "b-16", section: "b", number: 16, level: 3, title: "Подели поровну", subtopic: "Половина числа", mode: "choice", engine: "D", skin: "feeding", widget: "W6", gen: genB16 },
    { id: "b-17", section: "b", number: 17, level: 3, title: "Сравни примеры", subtopic: "Сравнение выражений", mode: "choice", engine: "A", skin: "choice", widget: "W1", gen: genB17 },
    { id: "b-18", section: "b", number: 18, level: 3, title: "Окошко потерялось", subtopic: "Пропущенное слагаемое", mode: "choice", engine: "D", skin: "choice", widget: "W4", gen: genB18 },
    { id: "b-19", section: "b", number: 19, level: 4, title: "Что было сначала?", subtopic: "Пропущенное уменьшаемое", mode: "choice", engine: "B", skin: "bubbles", widget: "W1", gen: genB19 },
    { id: "b-20", section: "b", number: 20, level: 3, title: "Цепочка из трёх", subtopic: "Цепочка действий без скобок", mode: "sequence", engine: "C", skin: "road", widget: "W1", gen: genB20 },
    { id: "b-21", section: "b", number: 21, level: 5, title: "Дорожка из четырёх", subtopic: "Порядок действий без скобок", mode: "sequence", engine: "C", skin: "road", widget: "W1", gen: genB21 },
    { id: "b-22", section: "b", number: 22, level: 3, title: "Утки и утята", subtopic: "Задача-история на сложение с переходом", mode: "choice", engine: "D", skin: "feeding", widget: "W2", gen: genB22 },
    { id: "b-23", section: "b", number: 23, level: 3, title: "Яйца в лукошке", subtopic: "Задача-история на вычитание с переходом", mode: "choice", engine: "D", skin: "feeding", widget: "W2", gen: genB23 },
    { id: "b-24", section: "b", number: 24, level: 3, title: "Три кучки", subtopic: "Сумма трёх чисел", mode: "choice", engine: "D", skin: "garden", widget: "W6", gen: genB24 },
    { id: "b-25", section: "b", number: 25, level: 4, title: "Весы сравнения", subtopic: "Сравнение выражений с переходом", mode: "choice", engine: "A", skin: "choice", widget: "W1", gen: genB25 }
  ];

  function makeExercise(m) {
    var ex = {
      id: m.id,
      section: m.section,
      number: m.number,
      level: m.level,
      title: m.title,
      subtopic: m.subtopic,
      mode: m.mode,
      engine: m.engine,
      skin: m.skin,
      widget: m.widget,
      generate: function (rng) {
        return m.gen(ensureRng(rng));
      }
    };
    if (m.strategy) ex.strategy = m.strategy;
    return ex;
  }

  var exercises = [];
  var byId = {};
  for (var i = 0; i < META.length; i++) {
    var ex = makeExercise(META[i]);
    exercises.push(ex);
    byId[ex.id] = ex;
  }

  C.abExercises = exercises;
  C.abById = byId;
})(window.Ferma = window.Ferma || {});
