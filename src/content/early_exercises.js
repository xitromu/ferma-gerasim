(function (F) {
  "use strict";

  var C = F.Content = F.Content || {};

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
      try { return F.Util.rng(20261231); } catch (e) { /* ниже fallback */ }
    }
    return localRng(20261231);
  }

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

  function rangeArr(from, to, step) {
    var out = [];
    for (var v = from; step > 0 ? v <= to : v >= to; v += step) out.push(v);
    return out;
  }

  function listNums(from, to, step) {
    var st = step === undefined ? 1 : step;
    return rangeArr(from, to, st).join(", ");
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

  function w1(min, max, step, windowStart, windowEnd, markers, highlight, direction) {
    var data = {
      min: min, max: max, step: step,
      windowStart: windowStart, windowEnd: windowEnd,
      markers: markers || [], highlight: highlight || []
    };
    if (direction) data.direction = direction;
    return { widget: "W1", data: data };
  }

  function w1Around(n, min, max, markers, highlight, direction) {
    var start = clampInt(n - 4, min, max - 9);
    if (start < min) start = min;
    var end = start + 9;
    if (end > max) { end = max; start = max - 9; }
    return w1(min, max, 1, start, end, markers || [n], highlight || [], direction);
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
        var wv = near[k];
        if (wv < minV || wv > maxV || used[wv]) continue;
        used[wv] = true;
        values.push(wv);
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

  // ============================================================
  // Раздел n1 — «Порядковый счёт до 20»
  // ============================================================

  function genN101(rng) {
    var n = randInt(rng, 1, 10);
    var steps = n <= 5
      ? ["Считай по одному: " + listNums(1, n) + ".", "Цыплят всего: " + n + "."]
      : ["Полный ряд — это 5 цыплят.", "Ещё " + (n - 5) + " " + plural(n - 5, "цыплёнок", "цыплёнка", "цыплят") + " во втором ряду.", "5 и " + (n - 5) + " — число " + n + "."];
    return choiceInst(rng, {
      prompt: "Сколько цыплят? Посчитай и покажи число",
      skin: "bubbles",
      hint: makeHint("Смотри на ряды по пять: полный ряд — это пять. Посчитай остальных.", steps),
      visual: w2(n, 0, "chick", true),
      correct: n,
      candidates: [n - 1, n + 1, n - 2, n + 2, n - 3, n + 3],
      count: 4, min: 1, max: 10
    });
  }

  function genN102(rng) {
    var n = randInt(rng, 11, 20);
    var u = n - 10;
    return choiceInst(rng, {
      prompt: "Сколько яиц? Первая рамка полная, а во второй…",
      skin: "bubbles",
      hint: makeHint("Полная рамка — десять. Посчитай яйца во второй рамке.", [
        "Полная рамка — это 10.",
        "Во второй рамке " + u + " " + plural(u, "яйцо", "яйца", "яиц") + ".",
        "10 и " + u + " — это " + n + "."
      ]),
      visual: w2(10, u, "egg", true),
      correct: n,
      candidates: [n - 1, n - 10, n + 1, n - 2],
      count: 4, min: 1, max: 20
    });
  }

  function genN103(rng) {
    var values = rangeArr(1, 10, 1);
    var gaps = pickIndices(rng, 2, 7, 2);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Расставь вагоны по порядку: 1, 2, 3…",
      skin: "train",
      after2: "Прошепчи ряд по порядку: один, два, три… Какое число перед пропуском?",
      steps: function (missing) {
        var out = ["Считай по порядку: 1, 2, 3…"];
        for (var i = 0; i < missing.length; i++) out.push("После " + (missing[i] - 1) + " идёт " + missing[i] + ".");
        return out;
      },
      visual: null
    });
  }

  function genN104(rng) {
    var values = rangeArr(11, 20, 1);
    var gaps = pickIndices(rng, 1, 8, 2);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Вагоны едут от 11 до 20. Какие номера потерялись?",
      skin: "train",
      after2: "Считай дальше от десяти: одиннадцать, двенадцать…",
      steps: function (missing) {
        var out = ["После десяти идёт одиннадцать."];
        for (var i = 0; i < missing.length; i++) out.push("Перед " + missing[i] + " было " + (missing[i] - 1) + ".");
        return out;
      },
      visual: null
    });
  }

  function genN105(rng) {
    var values = rangeArr(10, 1, -1);
    var gaps = pickIndices(rng, 1, 8, 2);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Обратный отсчёт! Два числа потерялись. Какие?",
      skin: "bridge",
      after2: "Шагай назад по одному: 10, 9, 8… Каждое следующее на один меньше.",
      steps: function (missing) {
        var out = ["Считай назад от 10: 10, 9, 8…"];
        for (var i = 0; i < missing.length; i++) out.push("За " + (missing[i] + 1) + " идёт " + missing[i] + ".");
        return out;
      },
      visual: null
    });
  }

  function genN106(rng) {
    var values = rangeArr(20, 1, -1);
    var gaps = pickIndices(rng, 1, 18, 3);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Обратный отсчёт от 20 до 1! Какие числа потерялись?",
      skin: "bridge",
      after2: "Шагай назад: двадцать, девятнадцать… Каждое число на один меньше.",
      steps: function (missing) {
        var out = ["Начни с двадцати и шагай назад по одному."];
        for (var i = 0; i < missing.length; i++) out.push("За " + (missing[i] + 1) + " идёт " + missing[i] + ".");
        return out;
      },
      visual: null
    });
  }

  function genN107(rng) {
    var n = randInt(rng, 1, 19);
    var ans = n + 1;
    return choiceInst(rng, {
      prompt: "Какое число сразу после " + n + "?",
      skin: "road",
      hint: makeHint("Шагни вперёд на один: " + n + ", " + ans + ".", [
        "Начни с числа " + n + ".",
        "Один шаг вперёд — на один больше.",
        n + " и ещё один — " + ans + "."
      ]),
      visual: w1Around(n, 1, 20, [n], []),
      correct: ans,
      candidates: [n - 1, n, ans + 1],
      count: 3, min: 1, max: 20
    });
  }

  function genN108(rng) {
    var n = randInt(rng, 2, 20);
    var ans = n - 1;
    return choiceInst(rng, {
      prompt: "Какое число стоит сразу перед " + n + "?",
      skin: "road",
      hint: makeHint("Шагни назад на один: " + n + ", " + ans + ".", [
        "Начни с числа " + n + ".",
        "Один шаг назад — на один меньше.",
        "Перед " + n + " стоит " + ans + "."
      ]),
      visual: w1Around(n, 1, 20, [n], []),
      correct: ans,
      candidates: [n + 1, n, ans - 1],
      count: 3, min: 1, max: 20
    });
  }

  function genN109(rng) {
    var s = randInt(rng, 1, 13);
    var values = rangeArr(s, s + 7, 1);
    var gaps = pickIndices(rng, 1, 6, 2);
    var winStart = clampInt(s - 1, 1, 11);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Две дощечки потерялись. Какие числа написать?",
      skin: "bridge",
      after2: "Читай ряд по порядку и замри на пропуске.",
      steps: function (missing) {
        var out = ["Читай ряд: " + s + ", " + (s + 1) + "…"];
        for (var i = 0; i < missing.length; i++) out.push("Перед пропуском было " + (missing[i] - 1) + ".");
        return out;
      },
      visual: function (missing) { return w1(1, 20, 1, winStart, winStart + 9, values, missing); }
    });
  }

  function genN110(rng) {
    var n = randInt(rng, 2, 19);
    var ans = n - 1;
    return choiceInst(rng, {
      prompt: "У числа " + n + " два соседа. Кто слева?",
      skin: "choice",
      hint: makeHint("Слева — число на один меньше.", [
        "Сосед слева меньше на один.",
        "Отними от " + n + " один.",
        "Ответ: " + ans + "."
      ]),
      visual: w1Around(n, 1, 20, [n], []),
      correct: ans,
      candidates: [n + 1, ans - 1],
      count: 3, min: 1, max: 20
    });
  }

  function genN111(rng) {
    var n = randInt(rng, 1, 18);
    var ans = n + 1;
    return choiceInst(rng, {
      prompt: "У числа " + n + " два соседа. Кто справа?",
      skin: "choice",
      hint: makeHint("Справа — число на один больше.", [
        "Сосед справа больше на один.",
        "Прибавь к " + n + " один.",
        "Ответ: " + ans + "."
      ]),
      visual: w1Around(n, 1, 20, [n], []),
      correct: ans,
      candidates: [n - 1, ans + 1],
      count: 3, min: 1, max: 20
    });
  }

  function genN112(rng) {
    var a = randInt(rng, 1, 19);
    var ans = a + 1;
    return choiceInst(rng, {
      prompt: "К числу " + a + " прибавили один. Сколько стало?",
      skin: "road",
      hint: makeHint("Один шаг вперёд от " + a + " — это " + ans + ".", [
        "Начни с " + a + ".",
        "Шагни вперёд на один.",
        "Получится " + ans + "."
      ]),
      visual: w1Around(a, 1, 20, [a], []),
      correct: ans,
      candidates: [a - 1, a, ans + 1],
      count: 3, min: 1, max: 20
    });
  }

  function genN113(rng) {
    var a = randInt(rng, 2, 20);
    var ans = a - 1;
    return choiceInst(rng, {
      prompt: "От числа " + a + " отняли один. Сколько осталось?",
      skin: "road",
      hint: makeHint("Один шаг назад от " + a + " — это " + ans + ".", [
        "Начни с " + a + ".",
        "Шагни назад на один.",
        "Останется " + ans + "."
      ]),
      visual: w1Around(a, 1, 20, [a], []),
      correct: ans,
      candidates: [a + 1, a, ans - 1],
      count: 3, min: 1, max: 20
    });
  }

  function genN114(rng) {
    var variants = [
      { a: 9, dir: 1 }, { a: 10, dir: 1 }, { a: 19, dir: 1 },
      { a: 10, dir: -1 }, { a: 11, dir: -1 }, { a: 20, dir: -1 }
    ];
    var v = pick(variants, rng);
    var a = v.a, dir = v.dir;
    var ans = a + dir;
    var word = dir > 0 ? "после" : "перед";
    var verb = dir > 0 ? "идёт" : "стоит";
    var cands = [];
    var rawCands = dir > 0 ? [a - 1, a, ans + 1, ans + 2, ans - 2, ans + 3] : [a + 1, a, ans - 1, ans - 2, ans + 2, ans - 3];
    for (var i = 0; i < rawCands.length && cands.length < 4; i++) {
      var c = rawCands[i];
      if (c < 1 || c > 20 || c === ans || cands.indexOf(c) !== -1) continue;
      cands.push(c);
    }
    return choiceInst(rng, {
      prompt: "Какое число " + word + " " + a + "? Переход через десяток!",
      skin: "road",
      hint: makeHint(dir > 0 ? "После девятки идёт десятка, после десяти — одиннадцать." : "Перед десяткой идёт девятка, перед двадцатью — девятнадцать.", [
        "Считай по порядку от " + a + ".",
        dir > 0 ? "Каждое следующее число больше на один." : "Каждое предыдущее число меньше на один.",
        (dir > 0 ? "После " : "Перед ") + a + " " + verb + " " + ans + "."
      ]),
      visual: w1Around(a, 1, 20, [a], []),
      correct: ans,
      candidates: cands,
      count: 4, min: 1, max: 20
    });
  }

  function genN115(rng) {
    var values = rangeArr(2, 20, 2);
    var gaps = pickIndices(rng, 1, 8, 2);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Считай парами: 2, 4, 6… Какие числа пропали?",
      skin: "bridge",
      after2: "Каждый шаг — плюс два: два, четыре, шесть…",
      steps: function (missing) {
        var out = ["Считай парами: 2, 4, 6…"];
        for (var i = 0; i < missing.length; i++) out.push("Перед " + missing[i] + " было " + (missing[i] - 2) + ".");
        return out;
      },
      visual: function (missing) {
        var mk = [];
        for (var i = 0; i < missing.length; i++) if (missing[i] <= 20 && missing[i] >= 2) mk.push(missing[i]);
        return w1(2, 20, 2, 2, 20, [], mk);
      }
    });
  }

  function genN116(rng) {
    var values = [5, 10, 15, 20];
    var gapSets = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
    var gaps = pick(gapSets, rng);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Считай пятёрками: 5, 10, 15, 20. Какие пропали?",
      skin: "bridge",
      after2: "Каждый шаг — плюс пять: пять, десять, пятнадцать, двадцать.",
      steps: function (missing) {
        var out = ["Считай пятёрками: 5, 10, 15, 20."];
        for (var i = 0; i < missing.length; i++) {
          out.push(missing[i] === 5 ? "Первое число ряда — 5." : ("Перед " + missing[i] + " было " + (missing[i] - 5) + "."));
        }
        return out;
      },
      visual: null
    });
  }

  function genN117(rng) {
    var left = 10;
    var right = randInt(rng, 0, 10);
    var ans = left + right;
    var prompt = right === 0
      ? "В полной рамке десять яблок. Сколько всего?"
      : "В первой рамке 10 яблок, во второй " + right + ". Сколько всего?";
    var rawCands = [10, right > 0 ? right : 9, ans - 1, ans + 1, ans - 2, ans + 2, 20, 1];
    var cands = [];
    for (var i = 0; i < rawCands.length && cands.length < 3; i++) {
      var c = rawCands[i];
      if (c < 1 || c > 20 || c === ans || cands.indexOf(c) !== -1) continue;
      cands.push(c);
    }
    return choiceInst(rng, {
      prompt: prompt,
      skin: "garden",
      hint: makeHint("Первая рамка — десять яблок, во второй — " + right + ".", [
        "Первая рамка: " + left + ".",
        "Во второй рамке: " + right + ".",
        "Всего: " + left + " + " + right + " = " + ans + "."
      ]),
      visual: w2(left, right, "apple", true),
      correct: ans,
      candidates: cands,
      count: 4, min: 1, max: 20
    });
  }

  function genN118(rng) {
    var m = randInt(rng, 5, 8);
    var k = randInt(rng, 1, m);
    var groups = [];
    for (var i = 1; i <= m; i++) {
      var g = { count: 1, icon: "duckling" };
      if (i === k) g.tone = "green";
      groups.push(g);
    }
    return choiceInst(rng, {
      prompt: "Утята выстроились в ряд. Который по счёту зелёный?",
      skin: "choice",
      hint: makeHint("Считай утят слева направо: первый, второй, третий…", [
        "Начинай счёт с первого утёнка.",
        "Зелёный утёнок стоит " + k + " по счёту.",
        "Ответ: " + k + "."
      ]),
      visual: w6(groups, m),
      correct: k,
      candidates: [k + 1, k - 1, m],
      count: 3, min: 1, max: 10
    });
  }

  function genN119(rng) {
    var m = randInt(rng, 5, 8);
    var k = randInt(rng, 1, m);
    var fromEnd = m - k + 1;
    var groups = [];
    for (var i = 1; i <= m; i++) {
      var g = { count: 1, icon: "chick" };
      if (i === k) g.tone = "green";
      groups.push(g);
    }
    return choiceInst(rng, {
      prompt: "Цыплята в ряду. Который с конца зелёный?",
      skin: "choice",
      hint: makeHint("Считай справа налево: последний — первый с конца.", [
        "Начинай счёт с правого края.",
        "Зелёный цыплёнок " + fromEnd + " с конца.",
        "Ответ: " + fromEnd + "."
      ]),
      visual: w6(groups, m),
      correct: fromEnd,
      candidates: [fromEnd + 1, fromEnd - 1, k],
      count: 3, min: 1, max: 10
    });
  }

  function genN120(rng) {
    var a = randInt(rng, 1, 19);
    var b = a + randInt(rng, 1, Math.min(8, 20 - a));
    var correct = Math.max(a, b);
    var other = Math.min(a, b);
    var start = clampInt(a - 1, 1, 11);
    return choiceInst(rng, {
      prompt: "Какое из двух чисел больше?",
      skin: "choice",
      hint: makeHint("Больше то число, которое стоит правее на ленте.", [
        "Посмотри на ленту: числа растут вправо.",
        "Правее стоит " + correct + ".",
        "Ответ: " + correct + "."
      ]),
      visual: w1(1, 20, 1, start, start + 9, [a, b], []),
      correct: correct,
      candidates: [other, correct + 1, other + 1, correct - 1],
      count: 3, min: 1, max: 20
    });
  }

  function genN121(rng) {
    var a = randInt(rng, 1, 19);
    var ans = a + 1;
    return choiceInst(rng, {
      prompt: "Какое число на один больше числа " + a + "?",
      skin: "road",
      hint: makeHint("На один больше — значит, шаг вперёд.", [
        "Отсчитай от " + a + " один шаг вперёд.",
        "Получится " + ans + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w1Around(a, 1, 20, [a], []),
      correct: ans,
      candidates: [a - 1, a, ans + 1],
      count: 3, min: 1, max: 20
    });
  }

  function genN122(rng) {
    var a = randInt(rng, 2, 20);
    var ans = a - 1;
    return choiceInst(rng, {
      prompt: "Какое число на один меньше числа " + a + "?",
      skin: "road",
      hint: makeHint("На один меньше — значит, шаг назад.", [
        "Отсчитай от " + a + " один шаг назад.",
        "Получится " + ans + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w1Around(a, 1, 20, [a], []),
      correct: ans,
      candidates: [a + 1, a, ans - 1],
      count: 3, min: 1, max: 20
    });
  }

  function genN123(rng) {
    var a = randInt(rng, 1, 16);
    var values = rangeArr(a, a + 4, 1);
    var gaps = shuffle([1, 2, 3], rng).slice(0, 2);
    gaps.sort(function (x, y) { return x - y; });
    var rowView = [];
    for (var i = 0; i < values.length; i++) rowView.push(gaps.indexOf(i) === -1 ? String(values[i]) : "?");
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "В середке ряда пропали два числа. Какие?",
      skin: "train",
      after2: "Назови соседей пропуска: слева и справа.",
      steps: function (missing) {
        var out = ["Ряд идёт по порядку: " + rowView.join(", ") + ".", "Считай по одному, не перескакивай."];
        for (var k = 0; k < missing.length; k++) out.push("Пропущено число " + missing[k] + ".");
        return out;
      },
      visual: function () {
        var mk = [];
        for (var j = 0; j < values.length; j++) if (gaps.indexOf(j) === -1) mk.push(values[j]);
        var start = clampInt(a - 2, 1, 11);
        return w1(1, 20, 1, start, start + 9, [], mk);
      }
    });
  }

  function genN124(rng) {
    var s = randInt(rng, 12, 16);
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
    var cur = s;
    var i;
    for (i = 0; i < pat.length; i++) { cur += pat[i]; stops.push(cur); }
    var values = [s].concat(stops);
    var promptSteps = [];
    for (i = 0; i < pat.length; i++) promptSteps.push(pat[i] > 0 ? "+1" : "−1");
    var startWin = clampInt(s - 5, 1, 11);
    return seqFromRow(rng, {
      values: values,
      gapIdx: [1, 2, 3, 4],
      prompt: "С " + s + ": " + promptSteps.join(", ") + ". Назови все остановки!",
      skin: "road",
      after2: "Показывай пальцем каждый шаг: " + stops[0] + ", " + stops[1] + "…",
      steps: function () {
        var out = ["Старт: " + s + "."];
        for (i = 0; i < pat.length; i++) out.push("Шаг " + (i + 1) + ": " + (pat[i] > 0 ? "+1" : "−1") + " → " + stops[i] + ".");
        return out;
      },
      visual: function () { return w1(1, 20, 1, startWin, startWin + 9, [s], uniqSort(stops)); }
    });
  }

  function genN125(rng) {
    var up = rng() < 0.5;
    var base = pick([16, 17], rng);
    var values = up ? rangeArr(base, 20, 1) : rangeArr(20, base, -1);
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
      prompt: "Качели у двадцатки! Какие числа пропущены?",
      skin: "train",
      after2: "20 — круглое; считай по одному, не перескакивай через число.",
      steps: [
        "Ряд идёт " + (up ? "вверх" : "вниз") + ": " + rowView.join(", ") + ".",
        "Считай по одному, не перескакивай.",
        "Пропущены числа " + missingList.join(" и ") + "."
      ],
      visual: function (missing) { return w1(1, 20, 1, 11, 20, values, missing, up ? "forward" : "back"); }
    });
  }

  // ============================================================
  // Раздел n2 — «Устный счёт до 10»
  // ============================================================

  function genN201(rng) {
    var a = randInt(rng, 1, 8);
    var b = randInt(rng, 1, 10 - a);
    var sum = a + b;
    return choiceInst(rng, {
      prompt: "В первой рамке " + a + " цыплят, во второй " + b + ". Сколько всего?",
      skin: "bubbles",
      hint: makeHint("Считай дальше от " + a + ": " + listNums(a + 1, sum) + ".", [
        "В первой рамке " + a + ".",
        "Во второй " + b + ".",
        a + " + " + b + " = " + sum + "."
      ]),
      visual: w2(a, b, "chick", true),
      correct: sum,
      candidates: [b, sum - 1, sum + 1],
      count: 3, min: 1, max: 10
    });
  }

  function genN202(rng) {
    var a = randInt(rng, 2, 10);
    var b = randInt(rng, 1, a - 1);
    var ans = a - b;
    return choiceInst(rng, {
      prompt: "На пруду " + a + " утят, " + b + " уплыли. Сколько осталось?",
      skin: "feeding",
      hint: makeHint("Уплыли — стало меньше. Отними " + b + " от " + a + ".", [
        "Было " + a + " утят.",
        "Уплыли " + b + ".",
        a + " − " + b + " = " + ans + "."
      ]),
      visual: w2(a, b, "duckling", true),
      correct: ans,
      candidates: [a + b, ans + 1, ans - 1],
      count: 3, min: 1, max: 10
    });
  }

  function genN203(rng) {
    var a = randInt(rng, 3, 10);
    var b = randInt(rng, 1, a - 1);
    var ans = a - b;
    var crossed = rangeArr(1, b, 1);
    return choiceInst(rng, {
      prompt: "В корзинке " + a + " яблок, " + b + " взяли. Сколько осталось?",
      skin: "garden",
      hint: makeHint("Закрой " + b + " " + plural(b, "яблоко", "яблока", "яблок") + " и посчитай остальные.", [
        "Было " + a + " яблок.",
        "Закрываем " + b + " штук.",
        a + " − " + b + " = " + ans + "."
      ]),
      visual: w3(a, rangeArr(1, a, 1), crossed),
      correct: ans,
      candidates: [a + b, ans + 1, ans - 1],
      count: 3, min: 1, max: 10
    });
  }

  function genN204(rng) {
    var T = randInt(rng, 3, 6);
    var p = randInt(rng, 1, T - 1);
    var ans = T - p;
    return choiceInst(rng, {
      prompt: "В домике " + T + ". Одна часть " + p + ". Какая вторая?",
      skin: "choice",
      hint: makeHint("Сколько надо добавить к " + p + ", чтобы стало " + T + "?", [
        p + " и ещё сколько — это " + T + "?",
        "Проверь: " + p + " + " + ans + " = " + T + ".",
        "В окошке — " + ans + "."
      ]),
      visual: w4(T, p),
      correct: ans,
      candidates: [T, ans + 1, ans - 1, p],
      count: 3, min: 1, max: 10
    });
  }

  function genN205(rng) {
    var T = randInt(rng, 7, 10);
    var p = randInt(rng, 1, T - 1);
    var ans = T - p;
    return choiceInst(rng, {
      prompt: "В домике " + T + ". В одном окошке " + p + ". Кто в другом?",
      skin: "choice",
      hint: makeHint("Дополни " + p + " до " + T + ".", [
        p + " и ещё сколько — это " + T + "?",
        "Проверь: " + p + " + " + ans + " = " + T + ".",
        "В другом окошке — " + ans + "."
      ]),
      visual: w4(T, p),
      correct: ans,
      candidates: [T, ans + 1, ans - 1, p],
      count: 3, min: 1, max: 10
    });
  }

  function genN206(rng) {
    var p = randInt(rng, 1, 9);
    var ans = 10 - p;
    return choiceInst(rng, {
      prompt: "В рамке " + p + " зёрен. Сколько клеточек пустых?",
      skin: "bubbles",
      hint: makeHint("Считай пустые клеточки: " + p + " и сколько — это 10?", [
        "В рамке 10 клеток.",
        "Занято " + p + ".",
        "Пустых: 10 − " + p + " = " + ans + "."
      ]),
      visual: w2(p, 0, "grain", true),
      correct: ans,
      candidates: [p, ans + 1, ans - 1, ans + 2],
      count: 3, min: 1, max: 10
    });
  }

  function genN207(rng) {
    var a = randInt(rng, 1, 8);
    var b = randInt(rng, 1, 10 - a);
    var sum = a + b;
    return choiceInst(rng, {
      prompt: a + " + " + b + " = ?",
      skin: "bubbles",
      hint: makeHint("Начни с " + a + " и шагай вперёд " + b + " " + plural(b, "раз", "раза", "раз") + ".", [
        "Считай дальше от " + a + ": " + listNums(a + 1, sum) + ".",
        a + " + " + b + " = " + sum + ".",
        "Ответ: " + sum + "."
      ]),
      visual: w4(sum, a),
      correct: sum,
      candidates: [sum - 1, sum + 1, b],
      count: 3, min: 1, max: 10
    });
  }

  function genN208(rng) {
    var a = randInt(rng, 2, 10);
    var b = randInt(rng, 1, a - 1);
    var ans = a - b;
    return choiceInst(rng, {
      prompt: a + " − " + b + " = ?",
      skin: "bubbles",
      hint: makeHint("Шагай назад от " + a + " на " + b + " " + plural(b, "шаг", "шага", "шагов") + ".", [
        "Считай назад: " + listNums(a - 1, ans, -1) + ".",
        a + " − " + b + " = " + ans + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w4(a, b),
      correct: ans,
      candidates: [ans + 1, ans - 1, a + b],
      count: 3, min: 1, max: 10
    });
  }

  function genN209(rng) {
    var a = randInt(rng, 1, 8);
    var b = randInt(rng, 1, 10 - a);
    var sum = a + b;
    return choiceInst(rng, {
      prompt: "Было " + a + " яиц. Принесли ещё " + b + ". Сколько стало?",
      skin: "feeding",
      hint: makeHint("Прибавляй к " + a + " по одному: " + listNums(a + 1, sum) + ".", [
        "Было " + a + ".",
        "Принесли ещё " + b + ".",
        a + " + " + b + " = " + sum + "."
      ]),
      visual: w2(a, b, "egg", true),
      correct: sum,
      candidates: [a - b > 0 ? a - b : ans0(b), sum + 1, sum - 1],
      count: 3, min: 1, max: 10
    });
  }

  function ans0(b) { return b + 1; }

  function genN210(rng) {
    var a = randInt(rng, 1, 9);
    var ans = a + 1;
    return choiceInst(rng, {
      prompt: "Какое число на один больше, чем " + a + "?",
      skin: "road",
      hint: makeHint("Шагни вперёд на один: " + a + ", " + ans + ".", [
        "Начни с " + a + ".",
        "Шаг вперёд на один.",
        "Ответ: " + ans + "."
      ]),
      visual: w1(1, 10, 1, 1, 10, [a], []),
      correct: ans,
      candidates: [a - 1, a, ans + 1],
      count: 3, min: 1, max: 10
    });
  }

  function genN211(rng) {
    var a = randInt(rng, 2, 10);
    var ans = a - 1;
    return choiceInst(rng, {
      prompt: "Какое число на один меньше, чем " + a + "?",
      skin: "road",
      hint: makeHint("Шагни назад на один: " + a + ", " + ans + ".", [
        "Начни с " + a + ".",
        "Шаг назад на один.",
        "Ответ: " + ans + "."
      ]),
      visual: w1(1, 10, 1, 1, 10, [a], []),
      correct: ans,
      candidates: [a + 1, a, ans - 1],
      count: 3, min: 1, max: 10
    });
  }

  function genN212(rng) {
    var a = randInt(rng, 1, 8);
    var ans = a + 2;
    return choiceInst(rng, {
      prompt: "Какое число на два больше, чем " + a + "?",
      skin: "road",
      hint: makeHint("Шагни вперёд два раза: " + a + ", " + (a + 1) + ", " + ans + ".", [
        "Первый шаг — " + (a + 1) + ".",
        "Второй шаг — " + ans + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w1(1, 10, 1, 1, 10, [a], []),
      correct: ans,
      candidates: [a + 1, a - 1 > 0 ? a - 1 : ans + 1, ans + 1],
      count: 3, min: 1, max: 10
    });
  }

  function genN213(rng) {
    var a = randInt(rng, 3, 10);
    var ans = a - 2;
    return choiceInst(rng, {
      prompt: "Какое число на два меньше, чем " + a + "?",
      skin: "road",
      hint: makeHint("Шагни назад два раза: " + a + ", " + (a - 1) + ", " + ans + ".", [
        "Первый шаг — " + (a - 1) + ".",
        "Второй шаг — " + ans + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w1(1, 10, 1, 1, 10, [a], []),
      correct: ans,
      candidates: [a - 1, ans + 1, ans - 1 > 0 ? ans - 1 : a],
      count: 3, min: 1, max: 10
    });
  }

  function genN214(rng) {
    var a = randInt(rng, 1, 9);
    var b;
    do { b = randInt(rng, 1, 10); } while (b === a);
    var correct = Math.max(a, b);
    var other = Math.min(a, b);
    return choiceInst(rng, {
      prompt: "Какое из двух чисел больше: " + a + " или " + b + "?",
      skin: "choice",
      hint: makeHint("Посмотри на ленту: больше то число, что правее.", [
        "Числа растут слева направо.",
        "Правее стоит " + correct + ".",
        "Ответ: " + correct + "."
      ]),
      visual: w1(1, 10, 1, 1, 10, [a, b], []),
      correct: correct,
      candidates: [other, correct + 1, other + 1],
      count: 3, min: 1, max: 10
    });
  }

  function genN215(rng) {
    var a = 0, b = 0, c = 0, sum = 0;
    for (var attempt = 0; attempt < 200; attempt++) {
      a = randInt(rng, 1, 5);
      b = randInt(rng, 1, 5);
      if (a + b > 8) continue;
      c = randInt(rng, 1, 10 - a - b);
      sum = a + b + c;
      if (sum >= 3 && sum <= 10 && c >= 1 && a + b < sum) break;
    }
    if (!sum || sum > 10) { a = 2; b = 3; c = 4; sum = 9; }
    return choiceInst(rng, {
      prompt: a + " + " + b + " + " + c + " = ?",
      skin: "bubbles",
      hint: makeHint("Сначала сложи " + a + " и " + b + ", потом прибавь " + c + ".", [
        a + " + " + b + " = " + (a + b) + ".",
        (a + b) + " + " + c + " = " + sum + ".",
        "Ответ: " + sum + "."
      ]),
      visual: w4(sum, a),
      correct: sum,
      candidates: [sum - 1, sum + 1, a + b],
      count: 3, min: 1, max: 10
    });
  }

  function genN216(rng) {
    var a = randInt(rng, 1, 4);
    var b = randInt(rng, 1, 5);
    var c = randInt(rng, 1, Math.max(1, 10 - a - b));
    var sum = a + b + c;
    if (sum > 10) { a = 2; b = 3; c = 4; sum = 9; }
    return choiceInst(rng, {
      prompt: "В трёх кучках " + a + ", " + b + " и " + c + " яблок. Сколько всего?",
      skin: "garden",
      hint: makeHint("Сложи все кучки по порядку: " + a + ", потом " + (a + b) + ", потом " + sum + ".", [
        a + " + " + b + " = " + (a + b) + ".",
        (a + b) + " + " + c + " = " + sum + ".",
        "Ответ: " + sum + "."
      ]),
      visual: w6([{ count: a, icon: "apple" }, { count: b, icon: "apple" }, { count: c, icon: "apple" }], 3),
      correct: sum,
      candidates: [sum - 1, sum + 1, Math.max(a, b, c)],
      count: 3, min: 1, max: 10
    });
  }

  function genN217(rng) {
    var chosen = null;
    for (var attempt = 0; attempt < 200 && !chosen; attempt++) {
      var s = randInt(rng, 3, 7);
      var ops = [];
      var cur = s;
      var ok = true;
      for (var i = 0; i < 3; i++) {
        var d = rng() < 0.5 ? 1 : -1;
        if (cur + d < 1 || cur + d > 10) { ok = false; break; }
        cur += d;
        ops.push(d);
      }
      if (!ok) continue;
      var values = [s];
      var x = s;
      for (i = 0; i < ops.length; i++) { x += ops[i]; values.push(x); }
      chosen = { s: s, ops: ops, values: values };
    }
    if (!chosen) { chosen = { s: 4, ops: [1, -1, 1], values: [4, 5, 4, 5] }; }
    var gaps = [1, 2];
    var opStr = chosen.ops.map(function (d) { return d > 0 ? "+1" : "−1"; }).join(", ");
    return seqFromRow(rng, {
      values: chosen.values,
      gapIdx: gaps,
      prompt: "Пройди цепочку: " + opStr + ". Какие числа пропали?",
      skin: "road",
      after2: "Шагай от числа " + chosen.s + " по одному: плюс один, минус один…",
      steps: function (missing) {
        var out = ["Старт: " + chosen.s + "."];
        for (var i = 0; i < chosen.ops.length; i++) {
          out.push("Шаг " + (i + 1) + ": " + (chosen.ops[i] > 0 ? "+1" : "−1") + " → " + chosen.values[i + 1] + ".");
        }
        return out;
      },
      visual: null
    });
  }

  function genN218(rng) {
    var a = randInt(rng, 1, 5);
    var ans = a * 2;
    return choiceInst(rng, {
      prompt: "Удвой число " + a + ". Сколько получится?",
      skin: "feeding",
      hint: makeHint("Удвоить — это взять число два раза: " + a + " и ещё " + a + ".", [
        a + " + " + a + " = ?",
        "Считай: " + a + ", потом ещё " + a + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w6([{ count: a, icon: "chick" }, { count: a, icon: "chick" }], 2),
      correct: ans,
      candidates: [a + 1, ans + 1, ans - 1],
      count: 3, min: 1, max: 10
    });
  }

  function genN219(rng) {
    var n = pick([2, 4, 6, 8, 10], rng);
    var ans = n / 2;
    return choiceInst(rng, {
      prompt: "Поровну на две кучки: " + n + " яблок. Сколько в одной?",
      skin: "feeding",
      hint: makeHint("Разложи яблоки на две одинаковые кучки.", [
        "В каждой кучке одинаковое число яблок.",
        "Две кучки вместе дают " + n + ".",
        "В одной кучке " + ans + "."
      ]),
      visual: w6([{ count: n, icon: "apple" }, { count: 0, icon: "plate" }, { count: 0, icon: "plate" }], 3),
      correct: ans,
      candidates: [ans + 1, ans - 1, n - 1],
      count: 3, min: 1, max: 10
    });
  }

  function genN220(rng) {
    var T = randInt(rng, 3, 10);
    var a = randInt(rng, 1, T - 1);
    var ans = T - a;
    return choiceInst(rng, {
      prompt: a + " + ? = " + T + ". Какое число в окошке?",
      skin: "choice",
      hint: makeHint("Дополни " + a + " до " + T + ".", [
        a + " и ещё сколько — это " + T + "?",
        "Проверь: " + a + " + " + ans + " = " + T + ".",
        "В окошке — " + ans + "."
      ]),
      visual: w4(T, a),
      correct: ans,
      candidates: [T, ans + 1, ans - 1, a],
      count: 3, min: 1, max: 10
    });
  }

  function genN221(rng) {
    var T = randInt(rng, 3, 10);
    var b = randInt(rng, 1, T - 1);
    var c = T - b;
    return choiceInst(rng, {
      prompt: T + " − ? = " + c + ". Какое число в окошке?",
      skin: "choice",
      hint: makeHint("Сколько отнять от " + T + ", чтобы осталось " + c + "?", [
        "От " + T + " отними " + c + ".",
        T + " − " + c + " = " + b + ".",
        "В окошке — " + b + "."
      ]),
      visual: w4(T, c),
      correct: b,
      candidates: [c, b + 1, b - 1, T],
      count: 3, min: 1, max: 10
    });
  }

  function genN222(rng) {
    var a = randInt(rng, 2, 10);
    var b = randInt(rng, 1, a - 1);
    var ans = a - b;
    return choiceInst(rng, {
      prompt: "У Пирата было " + a + " косточек. " + b + " он закопал. Сколько осталось?",
      skin: "feeding",
      hint: makeHint("Закопал — значит, отними " + b + " от " + a + ".", [
        "Было " + a + " косточек.",
        "Закопал " + b + ".",
        a + " − " + b + " = " + ans + "."
      ]),
      visual: w2(a, b, "coin", true),
      correct: ans,
      candidates: [a + b, ans + 1, ans - 1],
      count: 3, min: 1, max: 10
    });
  }

  function genN223(rng) {
    var a = randInt(rng, 3, 10);
    var b = randInt(rng, 1, a - 1);
    var ans = a - b;
    return choiceInst(rng, {
      prompt: "На нитке " + a + " бусин. " + b + " сняли. Сколько осталось?",
      skin: "bubbles",
      hint: makeHint("Снятые бусины зачёркнуты. Посчитай остальные.", [
        "Было " + a + " бусин.",
        "Сняли " + b + ".",
        a + " − " + b + " = " + ans + "."
      ]),
      visual: w3(a, rangeArr(1, a, 1), rangeArr(1, b, 1)),
      correct: ans,
      candidates: [a + b, ans + 1, ans - 1],
      count: 3, min: 1, max: 10
    });
  }

  function genN224(rng) {
    var a = randInt(rng, 2, 10);
    var b = randInt(rng, 1, a - 1);
    var ans = a - b;
    return choiceInst(rng, {
      prompt: "У Герасима " + a + " яблок, у Пирата " + b + ". На сколько больше?",
      skin: "feeding",
      hint: makeHint("Сравни: сколько яблок у Герасима лишних?", [
        "У Герасима " + a + ", у Пирата " + b + ".",
        "Отними меньшее из большего.",
        a + " − " + b + " = " + ans + "."
      ]),
      visual: w2(a, b, "apple", true),
      correct: ans,
      candidates: [a + b, ans + 1, ans - 1],
      count: 3, min: 1, max: 10
    });
  }

  function genN225(rng) {
    var chosen = null;
    for (var attempt = 0; attempt < 300 && !chosen; attempt++) {
      var a = randInt(rng, 2, 8);
      var b = randInt(rng, 1, 10 - a);
      var sum = a + b;
      if (sum < 3) continue;
      var c = randInt(rng, 1, sum - 1);
      var ans = sum - c;
      if (ans < 1 || ans > 10 || ans === a || ans === b || ans === c) continue;
      chosen = { a: a, b: b, c: c, sum: sum, ans: ans };
    }
    if (!chosen) chosen = { a: 4, b: 3, c: 2, sum: 7, ans: 5 };
    return choiceInst(rng, {
      prompt: "Было " + chosen.a + " цыплят. Прибежали " + chosen.b + ", потом " + chosen.c + " убежали. Сколько осталось?",
      skin: "feeding",
      hint: makeHint("Сначала прибавь, потом отними.", [
        chosen.a + " + " + chosen.b + " = " + chosen.sum + ".",
        chosen.sum + " − " + chosen.c + " = " + chosen.ans + ".",
        "Ответ: " + chosen.ans + "."
      ]),
      visual: w2(chosen.a, chosen.b, "chick", true),
      correct: chosen.ans,
      candidates: [chosen.sum, chosen.ans + 1, chosen.ans - 1],
      count: 4, min: 1, max: 10
    });
  }

  // ============================================================
  // Раздел n3 — «Порядковый счёт до 40»
  // ============================================================

  function genN301(rng) {
    var s = randInt(rng, 1, 33);
    var values = rangeArr(s, s + 7, 1);
    var gaps = pickIndices(rng, 1, 6, 2);
    var winStart = clampInt(s - 1, 1, 31);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Поезд едет от 1 до 40. Два вагона потерялись. Какие?",
      skin: "train",
      after2: "Читай ряд по порядку и замри на пропуске.",
      steps: function (missing) {
        var out = ["Ряд идёт по порядку: " + s + ", " + (s + 1) + "…"];
        for (var i = 0; i < missing.length; i++) out.push("Перед пропуском было " + (missing[i] - 1) + ".");
        return out;
      },
      visual: function (missing) { return w1(1, 40, 1, winStart, winStart + 9, [], missing); }
    });
  }

  function genN302(rng) {
    var s = randInt(rng, 20, 33);
    var values = rangeArr(s, s + 7, 1);
    var gaps = pickIndices(rng, 1, 6, 2);
    var winStart = clampInt(s - 1, 20, 31);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Числа от 20 до 40. Две дощечки потерялись. Какие?",
      skin: "bridge",
      after2: "Двадцать, двадцать один… Считай по порядку дальше.",
      steps: function (missing) {
        var out = ["После 20 идёт 21, после 30 — 31."];
        for (var i = 0; i < missing.length; i++) out.push("Перед " + missing[i] + " было " + (missing[i] - 1) + ".");
        return out;
      },
      visual: function (missing) { return w1(1, 40, 1, winStart, winStart + 9, [], missing); }
    });
  }

  function genN303(rng) {
    var values = rangeArr(40, 21, -1);
    var gaps = pickIndices(rng, 1, 18, 3);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Обратный отсчёт от 40 до 21! Три числа потерялись. Какие?",
      skin: "bridge",
      after2: "Сорок, тридцать девять… Каждое следующее на один меньше.",
      steps: function (missing) {
        var out = ["Начни с сорока и шагай назад."];
        for (var i = 0; i < missing.length; i++) out.push("За " + (missing[i] + 1) + " идёт " + missing[i] + ".");
        return out;
      },
      visual: null
    });
  }

  function genN304(rng) {
    var values = rangeArr(40, 1, -1);
    var gaps = pickIndices(rng, 2, 37, 3);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Обратный отсчёт от 40 до 1! Какие числа пропали?",
      skin: "bridge",
      after2: "Шагай назад по одному от сорока до одного.",
      steps: function (missing) {
        var out = ["Считай назад: сорок, тридцать девять…"];
        for (var i = 0; i < missing.length; i++) out.push("Перед " + missing[i] + " идёт " + (missing[i] + 1) + ".");
        return out;
      },
      visual: null
    });
  }

  function genN305(rng) {
    var values = [40, 30, 20, 10];
    var gapSets = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
    var gaps = pick(gapSets, rng);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Считай десятками назад: 40, 30, 20, 10. Какие пропали?",
      skin: "bridge",
      after2: "Сорок, тридцать, двадцать, десять — каждый шаг минус десять.",
      steps: function (missing) {
        var out = ["Начни с сорока и шагай по десять назад."];
        for (var i = 0; i < missing.length; i++) {
          out.push(missing[i] === 40 ? "Первое число ряда — 40." : ("За " + (missing[i] + 10) + " идёт " + missing[i] + "."));
        }
        return out;
      },
      visual: null
    });
  }

  function genN306(rng) {
    var tens = [1, 2, 3, 4];
    var k = pick(tens, rng);
    var direct = rng() < 0.5;
    var ans, prompt, rawCands, hintWhy, hintSteps;
    if (direct) {
      ans = 10 * k;
      prompt = "Десятков " + k + ". Сколько это?";
      rawCands = [k, ans - 10 > 0 ? ans - 10 : 10, ans + 10, ans - 1, ans + 1];
      hintSteps = [
        "Один десяток — 10.",
        "Два десятка — 20, три — 30.",
        "Ответ: " + ans + "."
      ];
    } else {
      var n = 10 * k;
      ans = k;
      prompt = "Сколько десятков в числе " + n + "?";
      rawCands = [k + 1, k - 1, k + 2, n, k + 3];
      hintSteps = [
        "Десяток — это десять.",
        n + " — это " + k + " " + plural(k, "десяток", "десятка", "десятков") + ".",
        "Ответ: " + k + "."
      ];
    }
    var cands = [];
    for (var i = 0; i < rawCands.length && cands.length < 3; i++) {
      var c = rawCands[i];
      if (c < 1 || c > 40 || c === ans || cands.indexOf(c) !== -1) continue;
      cands.push(c);
    }
    var groups = [];
    for (var g = 0; g < k; g++) groups.push({ count: 10, icon: "egg" });
    return choiceInst(rng, {
      prompt: prompt,
      skin: "garden",
      hint: makeHint("Каждый десяток — это десять. Считай десятками.", hintSteps),
      visual: w6(groups, k),
      correct: ans,
      candidates: cands,
      count: 4, min: 1, max: 40
    });
  }

  function genN307(rng) {
    var s = randInt(rng, 1, 33);
    var values = rangeArr(s, s + 7, 1);
    var gaps = pickIndices(rng, 1, 6, 2);
    var winStart = clampInt(s - 1, 1, 31);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "В ряду до 40 пропали два числа. Какие?",
      skin: "train",
      after2: "Прочитай ряд по порядку и назови пропуск.",
      steps: function (missing) {
        var out = ["Читай ряд: " + s + ", " + (s + 1) + "…"];
        for (var i = 0; i < missing.length; i++) out.push("После " + (missing[i] - 1) + " идёт " + missing[i] + ".");
        return out;
      },
      visual: function (missing) { return w1(1, 40, 1, winStart, winStart + 9, [], missing); }
    });
  }

  function genN308(rng) {
    var n = randInt(rng, 2, 40);
    var ans = n - 1;
    return choiceInst(rng, {
      prompt: "Какое число слева от " + n + "?",
      skin: "road",
      hint: makeHint("Слева — число на один меньше.", [
        "Отними от " + n + " один.",
        "Сосед слева — " + ans + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w1Around(n, 1, 40, [n], []),
      correct: ans,
      candidates: [n + 1, ans - 1],
      count: 3, min: 1, max: 40
    });
  }

  function genN309(rng) {
    var n = randInt(rng, 1, 39);
    var ans = n + 1;
    return choiceInst(rng, {
      prompt: "Какое число справа от " + n + "?",
      skin: "road",
      hint: makeHint("Справа — число на один больше.", [
        "Прибавь к " + n + " один.",
        "Сосед справа — " + ans + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w1Around(n, 1, 40, [n], []),
      correct: ans,
      candidates: [n - 1, ans + 1],
      count: 3, min: 1, max: 40
    });
  }

  function genN310(rng) {
    var a = randInt(rng, 1, 39);
    var ans = a + 1;
    return choiceInst(rng, {
      prompt: "К числу " + a + " прибавили один. Сколько стало?",
      skin: "road",
      hint: makeHint("Один шаг вперёд от " + a + " — это " + ans + ".", [
        "Начни с " + a + ".",
        "Шагни вперёд на один.",
        "Получится " + ans + "."
      ]),
      visual: w1Around(a, 1, 40, [a], []),
      correct: ans,
      candidates: [a - 1, a, ans + 1],
      count: 3, min: 1, max: 40
    });
  }

  function genN311(rng) {
    var a = randInt(rng, 2, 40);
    var ans = a - 1;
    return choiceInst(rng, {
      prompt: "От числа " + a + " отняли один. Сколько осталось?",
      skin: "road",
      hint: makeHint("Один шаг назад от " + a + " — это " + ans + ".", [
        "Начни с " + a + ".",
        "Шагни назад на один.",
        "Останется " + ans + "."
      ]),
      visual: w1Around(a, 1, 40, [a], []),
      correct: ans,
      candidates: [a + 1, a, ans - 1],
      count: 3, min: 1, max: 40
    });
  }

  function genN312(rng) {
    var a = randInt(rng, 1, 30);
    var ans = a + 10;
    return choiceInst(rng, {
      prompt: "К числу " + a + " прибавили десять. Сколько стало?",
      skin: "road",
      hint: makeHint("Прибавить десять — это шаг на один десяток вперёд.", [
        "Десятки увеличиваются на один.",
        "Единицы остаются прежними.",
        a + " + 10 = " + ans + "."
      ]),
      visual: w1Around(a, 1, 40, [a], []),
      correct: ans,
      candidates: [a + 1, ans - 10 > 0 && ans - 10 !== a ? ans - 10 : a - 10 > 0 ? a - 10 : ans + 10, ans + 10],
      count: 3, min: 1, max: 40
    });
  }

  function genN313(rng) {
    var a = randInt(rng, 11, 40);
    var ans = a - 10;
    return choiceInst(rng, {
      prompt: "От числа " + a + " отняли десять. Сколько осталось?",
      skin: "road",
      hint: makeHint("Отнять десять — это шаг на один десяток назад.", [
        "Десятки уменьшаются на один.",
        "Единицы остаются прежними.",
        a + " − 10 = " + ans + "."
      ]),
      visual: w1Around(a, 1, 40, [a], []),
      correct: ans,
      candidates: [a - 1, ans + 10 <= 40 && ans + 10 !== a ? ans + 10 : ans + 1, ans + 1],
      count: 3, min: 1, max: 40
    });
  }

  function genN314(rng) {
    var a = randInt(rng, 1, 30);
    var ans = a + 10;
    return choiceInst(rng, {
      prompt: "Какое число на десять больше числа " + a + "?",
      skin: "road",
      hint: makeHint("На десять больше — один десяток вперёд.", [
        "Прибавь к " + a + " десять.",
        "Единицы не меняются.",
        "Ответ: " + ans + "."
      ]),
      visual: w1Around(a, 1, 40, [a], []),
      correct: ans,
      candidates: [a + 1, ans + 10 <= 40 ? ans + 10 : a, ans - 10 > 0 && ans - 10 !== a ? ans - 10 : a + 2],
      count: 3, min: 1, max: 40
    });
  }

  function genN315(rng) {
    var a = randInt(rng, 11, 40);
    var ans = a - 10;
    return choiceInst(rng, {
      prompt: "Какое число на десять меньше числа " + a + "?",
      skin: "road",
      hint: makeHint("На десять меньше — один десяток назад.", [
        "Отними от " + a + " десять.",
        "Единицы не меняются.",
        "Ответ: " + ans + "."
      ]),
      visual: w1Around(a, 1, 40, [a], []),
      correct: ans,
      candidates: [a - 1, ans + 10 <= 40 && ans + 10 !== a ? ans + 10 : ans + 1, ans + 1],
      count: 3, min: 1, max: 40
    });
  }

  function genN316(rng) {
    var a = randInt(rng, 1, 39);
    var b = a + randInt(rng, 1, Math.min(8, 40 - a));
    var correct = Math.max(a, b);
    var other = Math.min(a, b);
    var start = clampInt(a - 1, 1, 31);
    return choiceInst(rng, {
      prompt: "Какое из двух чисел больше?",
      skin: "choice",
      hint: makeHint("Больше то число, что стоит правее на ленте.", [
        "Числа растут вправо.",
        "Правее стоит " + correct + ".",
        "Ответ: " + correct + "."
      ]),
      visual: w1(1, 40, 1, start, start + 9, [a, b], []),
      correct: correct,
      candidates: [other, correct + 1, other + 1],
      count: 3, min: 1, max: 40
    });
  }

  function genN317(rng) {
    var values = rangeArr(2, 40, 2);
    var gaps = pickIndices(rng, 1, 18, 2);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Считай парами до 40. Два числа пропали. Какие?",
      skin: "bridge",
      after2: "Каждый шаг — плюс два: два, четыре, шесть…",
      steps: function (missing) {
        var out = ["Считай парами: 2, 4, 6…"];
        for (var i = 0; i < missing.length; i++) out.push("Перед " + missing[i] + " было " + (missing[i] - 2) + ".");
        return out;
      },
      visual: null
    });
  }

  function genN318(rng) {
    var values = rangeArr(5, 40, 5);
    var gaps = pickIndices(rng, 1, 6, 2);
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "Считай пятёрками до 40. Какие числа пропали?",
      skin: "bridge",
      after2: "Каждый шаг — плюс пять: пять, десять, пятнадцать…",
      steps: function (missing) {
        var out = ["Считай пятёрками: 5, 10, 15…"];
        for (var i = 0; i < missing.length; i++) out.push("Перед " + missing[i] + " было " + (missing[i] - 5) + ".");
        return out;
      },
      visual: null
    });
  }

  function genN319(rng) {
    var m = randInt(rng, 6, 10);
    var k = randInt(rng, 1, m);
    var groups = [];
    for (var i = 1; i <= m; i++) {
      var g = { count: 1, icon: "duckling" };
      if (i === k) g.tone = "green";
      groups.push(g);
    }
    return choiceInst(rng, {
      prompt: "Утята в ряд. Который по счёту зелёный?",
      skin: "choice",
      hint: makeHint("Считай утят слева направо: первый, второй, третий…", [
        "Начинай счёт с первого утёнка.",
        "Зелёный утёнок стоит " + k + " по счёту.",
        "Ответ: " + k + "."
      ]),
      visual: w6(groups, m),
      correct: k,
      candidates: [k + 1, k - 1, m],
      count: 3, min: 1, max: 12
    });
  }

  function genN320(rng) {
    var m = randInt(rng, 6, 10);
    var k = randInt(rng, 1, m);
    var fromEnd = m - k + 1;
    var groups = [];
    for (var i = 1; i <= m; i++) {
      var g = { count: 1, icon: "chick" };
      if (i === k) g.tone = "green";
      groups.push(g);
    }
    return choiceInst(rng, {
      prompt: "Цыплята в ряд. Который с конца зелёный?",
      skin: "choice",
      hint: makeHint("Считай справа налево: последний — первый с конца.", [
        "Начинай счёт с правого края.",
        "Зелёный цыплёнок " + fromEnd + " с конца.",
        "Ответ: " + fromEnd + "."
      ]),
      visual: w6(groups, m),
      correct: fromEnd,
      candidates: [fromEnd + 1, fromEnd - 1, k],
      count: 3, min: 1, max: 12
    });
  }

  function genN321(rng) {
    var a = randInt(rng, 5, 36);
    var values = rangeArr(a, a + 4, 1);
    var gaps = shuffle([1, 2, 3], rng).slice(0, 2);
    gaps.sort(function (x, y) { return x - y; });
    var rowView = [];
    for (var i = 0; i < values.length; i++) rowView.push(gaps.indexOf(i) === -1 ? String(values[i]) : "?");
    return seqFromRow(rng, {
      values: values,
      gapIdx: gaps,
      prompt: "В середке ряда пропали два числа. Какие?",
      skin: "train",
      after2: "Назови соседей пропуска: слева и справа.",
      steps: function (missing) {
        var out = ["Ряд идёт по порядку: " + rowView.join(", ") + ".", "Считай по одному, не перескакивай."];
        for (var k = 0; k < missing.length; k++) out.push("Пропущено число " + missing[k] + ".");
        return out;
      },
      visual: function () {
        var mk = [];
        for (var j = 0; j < values.length; j++) if (gaps.indexOf(j) === -1) mk.push(values[j]);
        var start = clampInt(a - 2, 1, 31);
        return w1(1, 40, 1, start, start + 9, [], mk);
      }
    });
  }

  function genN322(rng) {
    var s = randInt(rng, 5, 33);
    var alien = s <= 28 ? s + 12 : s - 8;
    var row = [s, s + 1, alien, s + 3, s + 4, s + 5];
    var proper = s + 2;
    var rowStart = clampInt(s, 1, 31);
    return choiceInst(rng, {
      prompt: "Какая карточка лишняя: " + row.join(", ") + "?",
      skin: "choice",
      hint: makeHint("Прочитай ряд по порядку и замри, где споткнулся.", [
        "Ряд идёт по порядку: " + s + ", " + (s + 1) + ", " + proper + ", " + (s + 3) + "…",
        "После " + (s + 1) + " должно идти " + proper + ".",
        "Лишняя карточка — " + alien + "."
      ]),
      visual: w1(1, 40, 1, rowStart, rowStart + 9, [s, s + 1, proper, s + 3, s + 4, s + 5], []),
      correct: alien,
      candidates: [proper, s + 1, s + 3, s + 4],
      count: 4, min: 1, max: 40
    });
  }

  function genN323(rng) {
    var a = randInt(rng, 1, 37);
    var ans = a + 3;
    var start = clampInt(a - 1, 1, 31);
    return choiceInst(rng, {
      prompt: "Продолжи ряд: " + a + ", " + (a + 1) + ", " + (a + 2) + ". Какое следующее?",
      skin: "road",
      hint: makeHint("Ряд идёт по одному: шагай вперёд.", [
        "Каждое число больше на один.",
        "После " + (a + 2) + " идёт " + ans + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w1(1, 40, 1, start, start + 9, [a, a + 1, a + 2], []),
      correct: ans,
      candidates: [a + 2, ans + 1, a + 4 <= 40 ? a + 4 : a],
      count: 3, min: 1, max: 40
    });
  }

  function genN324(rng) {
    var up = rng() < 0.5;
    var base = pick([36, 37], rng);
    var values = up ? rangeArr(base, 40, 1) : rangeArr(40, base, -1);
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
      prompt: "Качели у сорока! Какие числа пропущены?",
      skin: "train",
      after2: "40 — круглое; считай по одному, не перескакивай через число.",
      steps: [
        "Ряд идёт " + (up ? "вверх" : "вниз") + ": " + rowView.join(", ") + ".",
        "Считай по одному, не перескакивай.",
        "Пропущены числа " + missingList.join(" и ") + "."
      ],
      visual: function (missing) { return w1(1, 40, 1, 31, 40, values, missing, up ? "forward" : "back"); }
    });
  }

  function genN325(rng) {
    var s = randInt(rng, 12, 36);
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
    var cur = s;
    var i;
    for (i = 0; i < pat.length; i++) { cur += pat[i]; stops.push(cur); }
    var values = [s].concat(stops);
    var promptSteps = [];
    for (i = 0; i < pat.length; i++) promptSteps.push(pat[i] > 0 ? "+1" : "−1");
    var startWin = clampInt(s - 5, 1, 31);
    return seqFromRow(rng, {
      values: values,
      gapIdx: [1, 2, 3, 4],
      prompt: "С " + s + ": " + promptSteps.join(", ") + ". Назови все остановки!",
      skin: "road",
      after2: "Показывай пальцем каждый шаг: " + stops[0] + ", " + stops[1] + "…",
      steps: function () {
        var out = ["Старт: " + s + "."];
        for (i = 0; i < pat.length; i++) out.push("Шаг " + (i + 1) + ": " + (pat[i] > 0 ? "+1" : "−1") + " → " + stops[i] + ".");
        return out;
      },
      visual: function () { return w1(1, 40, 1, startWin, startWin + 9, [s], uniqSort(stops)); }
    });
  }

  var META = [
    { id: "n1-01", section: "n1", number: 1, level: 1, title: "Цыплята в рамке", subtopic: "Счёт от 1 до 10 по рамке", mode: "choice", engine: "D", skin: "bubbles", widget: "W2", gen: genN101 },
    { id: "n1-02", section: "n1", number: 2, level: 1, title: "Яйца в двух рамках", subtopic: "Десяток и единицы (11–20)", mode: "choice", engine: "D", skin: "bubbles", widget: "W2", gen: genN102 },
    { id: "n1-03", section: "n1", number: 3, level: 1, title: "Поезд 1–10", subtopic: "Пропуски в ряду 1–10", mode: "sequence", engine: "C", skin: "train", widget: null, gen: genN103 },
    { id: "n1-04", section: "n1", number: 4, level: 1, title: "Поезд 11–20", subtopic: "Пропуски в ряду 11–20", mode: "sequence", engine: "C", skin: "train", widget: null, gen: genN104 },
    { id: "n1-05", section: "n1", number: 5, level: 1, title: "Обратный 10–1", subtopic: "Обратный счёт 10→1", mode: "sequence", engine: "C", skin: "bridge", widget: null, gen: genN105 },
    { id: "n1-06", section: "n1", number: 6, level: 2, title: "Обратный 20–1", subtopic: "Обратный счёт 20→1", mode: "sequence", engine: "C", skin: "bridge", widget: null, gen: genN106 },
    { id: "n1-07", section: "n1", number: 7, level: 1, title: "Число после", subtopic: "Следующее число", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN107 },
    { id: "n1-08", section: "n1", number: 8, level: 1, title: "Число перед", subtopic: "Предыдущее число", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN108 },
    { id: "n1-09", section: "n1", number: 9, level: 1, title: "Пропуски до 20", subtopic: "Пропуски в ряду до 20", mode: "sequence", engine: "C", skin: "bridge", widget: "W1", gen: genN109 },
    { id: "n1-10", section: "n1", number: 10, level: 2, title: "Сосед слева", subtopic: "Соседи числа", mode: "choice", engine: "A", skin: "choice", widget: "W1", gen: genN110 },
    { id: "n1-11", section: "n1", number: 11, level: 2, title: "Сосед справа", subtopic: "Соседи числа", mode: "choice", engine: "A", skin: "choice", widget: "W1", gen: genN111 },
    { id: "n1-12", section: "n1", number: 12, level: 2, title: "Плюс один", subtopic: "+1 в пределах 20", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN112 },
    { id: "n1-13", section: "n1", number: 13, level: 2, title: "Минус один", subtopic: "−1 в пределах 20", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN113 },
    { id: "n1-14", section: "n1", number: 14, level: 2, title: "Через десяток", subtopic: "Переход через 10", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN114 },
    { id: "n1-15", section: "n1", number: 15, level: 3, title: "Счёт парами до 20", subtopic: "Счёт парами", mode: "sequence", engine: "C", skin: "bridge", widget: "W1", gen: genN115 },
    { id: "n1-16", section: "n1", number: 16, level: 3, title: "Пятёрками до 20", subtopic: "Счёт пятёрками", mode: "sequence", engine: "C", skin: "bridge", widget: null, gen: genN116 },
    { id: "n1-17", section: "n1", number: 17, level: 2, title: "Две рамки по десять", subtopic: "Десятки 10 и 20", mode: "choice", engine: "D", skin: "garden", widget: "W2", gen: genN117 },
    { id: "n1-18", section: "n1", number: 18, level: 2, title: "Который по счёту", subtopic: "Порядковый номер в ряду", mode: "choice", engine: "A", skin: "choice", widget: "W6", gen: genN118 },
    { id: "n1-19", section: "n1", number: 19, level: 3, title: "Который с конца", subtopic: "Обратный порядковый номер", mode: "choice", engine: "A", skin: "choice", widget: "W6", gen: genN119 },
    { id: "n1-20", section: "n1", number: 20, level: 2, title: "Какое число больше", subtopic: "Сравнение чисел до 20", mode: "choice", engine: "A", skin: "choice", widget: "W1", gen: genN120 },
    { id: "n1-21", section: "n1", number: 21, level: 1, title: "На один больше", subtopic: "На 1 больше", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN121 },
    { id: "n1-22", section: "n1", number: 22, level: 1, title: "На один меньше", subtopic: "На 1 меньше", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN122 },
    { id: "n1-23", section: "n1", number: 23, level: 2, title: "Пропуск в середине", subtopic: "Пропущенное в середке ряда", mode: "sequence", engine: "C", skin: "train", widget: "W1", gen: genN123 },
    { id: "n1-24", section: "n1", number: 24, level: 4, title: "Остановки до 20", subtopic: "Цепочка +1/−1 до 20", mode: "sequence", engine: "C", skin: "road", widget: "W1", gen: genN124 },
    { id: "n1-25", section: "n1", number: 25, level: 3, title: "Качели у двадцатки", subtopic: "Переход через 20 вперёд и назад", mode: "sequence", engine: "C", skin: "train", widget: "W1", gen: genN125 },

    { id: "n2-01", section: "n2", number: 1, level: 1, title: "Цыплята в двух рамках", subtopic: "Сложение в пределах 10", mode: "choice", engine: "D", skin: "bubbles", widget: "W2", gen: genN201 },
    { id: "n2-02", section: "n2", number: 2, level: 1, title: "Утята уплыли", subtopic: "Вычитание в пределах 10", mode: "choice", engine: "D", skin: "feeding", widget: "W2", gen: genN202 },
    { id: "n2-03", section: "n2", number: 3, level: 1, title: "Яблоки в корзинке", subtopic: "Вычитание с зачёркиванием", mode: "choice", engine: "D", skin: "garden", widget: "W3", gen: genN203 },
    { id: "n2-04", section: "n2", number: 4, level: 1, title: "Домик числа 3–6", subtopic: "Состав числа 3–6", mode: "choice", engine: "D", skin: "choice", widget: "W4", gen: genN204 },
    { id: "n2-05", section: "n2", number: 5, level: 2, title: "Домик числа 7–10", subtopic: "Состав числа 7–10", mode: "choice", engine: "D", skin: "choice", widget: "W4", gen: genN205 },
    { id: "n2-06", section: "n2", number: 6, level: 1, title: "Пустые клеточки", subtopic: "Дополнение до 10", mode: "choice", engine: "D", skin: "bubbles", widget: "W2", gen: genN206 },
    { id: "n2-07", section: "n2", number: 7, level: 1, title: "Сложение до 10", subtopic: "a + b ≤ 10", mode: "choice", engine: "D", skin: "bubbles", widget: "W4", gen: genN207 },
    { id: "n2-08", section: "n2", number: 8, level: 1, title: "Вычитание до 10", subtopic: "a − b ≤ 10", mode: "choice", engine: "D", skin: "bubbles", widget: "W4", gen: genN208 },
    { id: "n2-09", section: "n2", number: 9, level: 2, title: "Было — стало", subtopic: "Задача-история на сложение", mode: "choice", engine: "D", skin: "feeding", widget: "W2", gen: genN209 },
    { id: "n2-10", section: "n2", number: 10, level: 1, title: "На один больше", subtopic: "На 1 больше до 10", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN210 },
    { id: "n2-11", section: "n2", number: 11, level: 1, title: "На один меньше", subtopic: "На 1 меньше до 10", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN211 },
    { id: "n2-12", section: "n2", number: 12, level: 2, title: "На два больше", subtopic: "На 2 больше до 10", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN212 },
    { id: "n2-13", section: "n2", number: 13, level: 2, title: "На два меньше", subtopic: "На 2 меньше до 10", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN213 },
    { id: "n2-14", section: "n2", number: 14, level: 2, title: "Какое больше", subtopic: "Сравнение чисел до 10", mode: "choice", engine: "A", skin: "choice", widget: "W1", gen: genN214 },
    { id: "n2-15", section: "n2", number: 15, level: 3, title: "Сумма трёх чисел", subtopic: "Сумма трёх слагаемых ≤ 10", mode: "choice", engine: "D", skin: "bubbles", widget: "W4", gen: genN215 },
    { id: "n2-16", section: "n2", number: 16, level: 2, title: "Три кучки", subtopic: "Сумма трёх кучек по картинке", mode: "choice", engine: "D", skin: "garden", widget: "W6", gen: genN216 },
    { id: "n2-17", section: "n2", number: 17, level: 3, title: "Цепочка шагов", subtopic: "Цепочка +1/−1 в пределах 10", mode: "sequence", engine: "C", skin: "road", widget: null, gen: genN217 },
    { id: "n2-18", section: "n2", number: 18, level: 2, title: "Удвоение", subtopic: "Удвоение до 10", mode: "choice", engine: "D", skin: "feeding", widget: "W6", gen: genN218 },
    { id: "n2-19", section: "n2", number: 19, level: 2, title: "Поровну на две кучки", subtopic: "Половина числа", mode: "choice", engine: "D", skin: "feeding", widget: "W6", gen: genN219 },
    { id: "n2-20", section: "n2", number: 20, level: 2, title: "Окошко-слагаемое", subtopic: "Пропущенное слагаемое до 10", mode: "choice", engine: "D", skin: "choice", widget: "W4", gen: genN220 },
    { id: "n2-21", section: "n2", number: 21, level: 3, title: "Окошко-вычитаемое", subtopic: "Пропущенное вычитаемое до 10", mode: "choice", engine: "D", skin: "choice", widget: "W4", gen: genN221 },
    { id: "n2-22", section: "n2", number: 22, level: 2, title: "Костик и косточки", subtopic: "Задача-история на вычитание", mode: "choice", engine: "D", skin: "feeding", widget: "W2", gen: genN222 },
    { id: "n2-23", section: "n2", number: 23, level: 2, title: "Бусы на нитке", subtopic: "Бусы с зачёркнутыми", mode: "choice", engine: "D", skin: "bubbles", widget: "W3", gen: genN223 },
    { id: "n2-24", section: "n2", number: 24, level: 3, title: "На сколько больше", subtopic: "Разностное сравнение до 10", mode: "choice", engine: "D", skin: "feeding", widget: "W2", gen: genN224 },
    { id: "n2-25", section: "n2", number: 25, level: 4, title: "Два шага", subtopic: "Задача в два действия до 10", mode: "choice", engine: "D", skin: "feeding", widget: "W2", gen: genN225 },

    { id: "n3-01", section: "n3", number: 1, level: 1, title: "Поезд 1–40", subtopic: "Пропуски в ряду до 40", mode: "sequence", engine: "C", skin: "train", widget: "W1", gen: genN301 },
    { id: "n3-02", section: "n3", number: 2, level: 1, title: "Числа от 20 до 40", subtopic: "Ряд 20–40, пропуски", mode: "sequence", engine: "C", skin: "bridge", widget: "W1", gen: genN302 },
    { id: "n3-03", section: "n3", number: 3, level: 3, title: "Обратный 40–21", subtopic: "Обратный счёт 40→21", mode: "sequence", engine: "C", skin: "bridge", widget: null, gen: genN303 },
    { id: "n3-04", section: "n3", number: 4, level: 4, title: "Обратный 40–1", subtopic: "Обратный счёт 40→1", mode: "sequence", engine: "C", skin: "bridge", widget: null, gen: genN304 },
    { id: "n3-05", section: "n3", number: 5, level: 2, title: "Круглые десятки назад", subtopic: "40, 30, 20, 10", mode: "sequence", engine: "C", skin: "bridge", widget: null, gen: genN305 },
    { id: "n3-06", section: "n3", number: 6, level: 2, title: "Десятки до 40", subtopic: "Десятки 10–40", mode: "choice", engine: "D", skin: "garden", widget: "W6", gen: genN306 },
    { id: "n3-07", section: "n3", number: 7, level: 1, title: "Пропуски до 40", subtopic: "Пропуски в ряду до 40", mode: "sequence", engine: "C", skin: "train", widget: "W1", gen: genN307 },
    { id: "n3-08", section: "n3", number: 8, level: 1, title: "Сосед слева", subtopic: "Соседи числа до 40", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN308 },
    { id: "n3-09", section: "n3", number: 9, level: 1, title: "Сосед справа", subtopic: "Соседи числа до 40", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN309 },
    { id: "n3-10", section: "n3", number: 10, level: 1, title: "Плюс один", subtopic: "+1 в пределах 40", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN310 },
    { id: "n3-11", section: "n3", number: 11, level: 1, title: "Минус один", subtopic: "−1 в пределах 40", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN311 },
    { id: "n3-12", section: "n3", number: 12, level: 2, title: "Плюс десять", subtopic: "+10 в пределах 40", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN312 },
    { id: "n3-13", section: "n3", number: 13, level: 2, title: "Минус десять", subtopic: "−10 в пределах 40", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN313 },
    { id: "n3-14", section: "n3", number: 14, level: 2, title: "На десять больше", subtopic: "На 10 больше", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN314 },
    { id: "n3-15", section: "n3", number: 15, level: 2, title: "На десять меньше", subtopic: "На 10 меньше", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN315 },
    { id: "n3-16", section: "n3", number: 16, level: 2, title: "Какое число больше", subtopic: "Сравнение чисел до 40", mode: "choice", engine: "A", skin: "choice", widget: "W1", gen: genN316 },
    { id: "n3-17", section: "n3", number: 17, level: 3, title: "Счёт парами до 40", subtopic: "Счёт парами до 40", mode: "sequence", engine: "C", skin: "bridge", widget: null, gen: genN317 },
    { id: "n3-18", section: "n3", number: 18, level: 3, title: "Пятёрками до 40", subtopic: "Счёт пятёрками до 40", mode: "sequence", engine: "C", skin: "bridge", widget: null, gen: genN318 },
    { id: "n3-19", section: "n3", number: 19, level: 2, title: "Который по счёту", subtopic: "Порядковый номер в ряду", mode: "choice", engine: "A", skin: "choice", widget: "W6", gen: genN319 },
    { id: "n3-20", section: "n3", number: 20, level: 3, title: "Который с конца", subtopic: "Обратный порядковый номер", mode: "choice", engine: "A", skin: "choice", widget: "W6", gen: genN320 },
    { id: "n3-21", section: "n3", number: 21, level: 2, title: "Пропуск в середине", subtopic: "Пропущенное в середке ряда", mode: "sequence", engine: "C", skin: "train", widget: "W1", gen: genN321 },
    { id: "n3-22", section: "n3", number: 22, level: 3, title: "Лишняя карточка", subtopic: "Лишнее число в ряду до 40", mode: "choice", engine: "A", skin: "choice", widget: "W1", gen: genN322 },
    { id: "n3-23", section: "n3", number: 23, level: 2, title: "Продолжи ряд", subtopic: "Следующее число ряда", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genN323 },
    { id: "n3-24", section: "n3", number: 24, level: 3, title: "Качели у сорока", subtopic: "Переход через 40 вперёд и назад", mode: "sequence", engine: "C", skin: "train", widget: "W1", gen: genN324 },
    { id: "n3-25", section: "n3", number: 25, level: 4, title: "Остановки до 40", subtopic: "Цепочка +1/−1 до 40", mode: "sequence", engine: "C", skin: "road", widget: "W1", gen: genN325 }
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

  C.earlyExercises = exercises;
  C.earlyById = byId;

  if (typeof C.registerExercises === "function") {
    C.registerExercises(exercises);
  }
})(window.Ferma = window.Ferma || {});
