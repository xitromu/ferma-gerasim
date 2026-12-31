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

  // ---------- числовые и текстовые помощники ----------
  function randInt(rng, a, b) {
    if (b < a) { var t = a; a = b; b = t; }
    var span = b - a + 1;
    var v = Math.floor(rng() * span);
    if (!(v >= 0)) v = 0;
    if (v > span - 1) v = span - 1;
    return a + v;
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

  function rangeArr(from, to, step) {
    var out = [];
    for (var v = from; step > 0 ? v <= to : v >= to; v += step) out.push(v);
    return out;
  }

  function listNums(from, to, step) {
    return rangeArr(from, to, step).join(", ");
  }

  function uniqSort(arr) {
    var seen = {}, out = [];
    for (var i = 0; i < arr.length; i++) {
      if (!seen[arr[i]]) { seen[arr[i]] = true; out.push(arr[i]); }
    }
    out.sort(function (x, y) { return x - y; });
    return out;
  }

  function makeHint(after2, steps) {
    return { after2: String(after2), steps: steps.slice() };
  }

  function sumRep(terms) {
    return terms.join(" + ");
  }

  function termSum(terms) {
    var s = 0;
    for (var i = 0; i < terms.length; i++) s += terms[i];
    return s;
  }

  // ---------- формы виджетов W1–W6 ----------
  function w1(min, max, step, windowStart, windowEnd, markers, highlight) {
    return {
      widget: "W1",
      data: {
        min: min, max: max, step: step,
        windowStart: windowStart, windowEnd: windowEnd,
        markers: markers || [], highlight: highlight || []
      }
    };
  }

  function w4(whole, known) {
    return { widget: "W4", data: { whole: whole, known: known, unknown: true } };
  }

  function w5p(highlight, missing) {
    return { widget: "W5", data: { mode: "pythagoras", highlight: highlight || [], missing: missing || [] } };
  }

  function w6(groups, columns) {
    var data = { groups: groups };
    if (columns) data.columns = Math.min(Math.max(1, Math.round(columns)), 8);
    return { widget: "W6", data: data };
  }

  function w6eq(groupsCount, groupSize, columns) {
    var groups = [];
    for (var i = 0; i < groupsCount; i++) groups.push({ count: groupSize });
    return w6(groups, columns === undefined ? groupsCount : columns);
  }

  // ---------- сборка вопросов ----------
  function choiceInst(spec, options, answerId) {
    var inst = {
      prompt: spec.prompt,
      speech: spec.speech || spec.prompt,
      mode: "choice",
      skin: spec.skin,
      hint: spec.hint,
      visual: spec.visual || null,
      options: options,
      answerId: answerId
    };
    if (spec.strategy) inst.strategy = spec.strategy;
    return inst;
  }

  function numericChoice(rng, spec) {
    var correct = spec.correct;
    var pool = shuffle(spec.candidates || [], rng);
    var values = [correct];
    var used = {};
    used[correct] = true;
    var i;
    for (i = 0; i < pool.length && values.length < spec.count; i++) {
      var v = pool[i];
      if (typeof v !== "number" || !isFinite(v) || Math.floor(v) !== v) continue;
      if (v < spec.min || v > spec.max) continue;
      if (used[v]) continue;
      used[v] = true;
      values.push(v);
    }
    if (values.length < spec.count) {
      throw new Error("numericChoice: не хватает вариантов для ответа " + correct);
    }
    var mixed = shuffle(values, rng);
    var options = [], answerId = null;
    for (i = 0; i < mixed.length; i++) {
      var id = "o" + (i + 1);
      options.push({ id: id, label: String(mixed[i]) });
      if (mixed[i] === correct) answerId = id;
    }
    return choiceInst(spec, options, answerId);
  }

  function exprChoice(rng, spec, correctLabel, correctValue, pool, count) {
    var forbidden = {};
    var fb = spec.forbiddenLabels || [];
    for (var f = 0; f < fb.length; f++) forbidden[fb[f]] = true;
    var shuffled = shuffle(pool, rng);
    var chosen = [];
    var usedLabels = {}, usedValues = {};
    usedLabels[correctLabel] = true;
    usedValues[correctValue] = true;
    for (var i = 0; i < shuffled.length && chosen.length < count - 1; i++) {
      var it = shuffled[i];
      if (!it || typeof it.label !== "string" || !it.label) continue;
      if (typeof it.value !== "number" || !isFinite(it.value) || Math.floor(it.value) !== it.value) continue;
      if (it.value < 1 || it.value > 100) continue;
      if (forbidden[it.label]) continue;
      if (usedLabels[it.label] || usedValues[it.value]) continue;
      usedLabels[it.label] = true;
      usedValues[it.value] = true;
      chosen.push(it);
    }
    if (chosen.length < count - 1) {
      throw new Error("exprChoice: не хватает вариантов для " + correctLabel);
    }
    var items = [{ label: correctLabel, value: correctValue, isCorrect: true }].concat(chosen);
    var mixed = shuffle(items, rng);
    var options = [], answerId = null;
    for (var j = 0; j < mixed.length; j++) {
      var id = "o" + (j + 1);
      options.push({ id: id, label: mixed[j].label });
      if (mixed[j].isCorrect) answerId = id;
    }
    return choiceInst(spec, options, answerId);
  }

  function labelChoice(rng, spec, labels, correctLabel) {
    var mixed = shuffle(labels, rng);
    var options = [], answerId = null;
    for (var i = 0; i < mixed.length; i++) {
      var id = "o" + (i + 1);
      options.push({ id: id, label: mixed[i] });
      if (mixed[i] === correctLabel) answerId = id;
    }
    return choiceInst(spec, options, answerId);
  }

  function multiChoice(rng, spec, items) {
    var mixed = shuffle(items, rng);
    var options = [], correctIds = [];
    for (var i = 0; i < mixed.length; i++) {
      var id = "o" + (i + 1);
      options.push({ id: id, label: mixed[i].label });
      if (mixed[i].correct) correctIds.push(id);
    }
    var inst = {
      prompt: spec.prompt,
      speech: spec.speech || spec.prompt,
      mode: "multi",
      skin: spec.skin,
      hint: spec.hint,
      visual: spec.visual || null,
      options: options,
      correctIds: correctIds
    };
    if (spec.strategy) inst.strategy = spec.strategy;
    return inst;
  }

  function seqInst(rng, cfg) {
    var slots = [];
    var i;
    for (i = 0; i < cfg.slots.length; i++) {
      var s = cfg.slots[i];
      var hasFixed = Object.prototype.hasOwnProperty.call(s, "fixed") && s.fixed !== null && s.fixed !== undefined;
      var hasExp = Object.prototype.hasOwnProperty.call(s, "expected") && s.expected !== null && s.expected !== undefined;
      var slot = {
        id: "s" + (i + 1),
        fixed: hasFixed ? s.fixed : null,
        expected: hasExp ? s.expected : null
      };
      if (s.label !== undefined) slot.label = s.label;
      slots.push(slot);
    }
    var cardItems = shuffle(cfg.cards, rng);
    var cards = [];
    for (i = 0; i < cardItems.length; i++) {
      cards.push({
        id: "c" + (i + 1),
        label: cardItems[i].label !== undefined ? cardItems[i].label : String(cardItems[i].value),
        value: cardItems[i].value
      });
    }
    var inst = {
      prompt: cfg.prompt,
      speech: cfg.speech || cfg.prompt,
      mode: "sequence",
      skin: cfg.skin,
      hint: cfg.hint,
      visual: cfg.visual || null,
      slots: slots,
      cards: cards
    };
    if (cfg.strategy) inst.strategy = cfg.strategy;
    return inst;
  }

  function pairsInst(rng, cfg) {
    var leftItems = shuffle(cfg.left, rng);
    var rightItems = shuffle(cfg.right, rng);
    var left = [], right = [];
    var leftIdByKey = {}, rightIdByKey = {};
    var i;
    for (i = 0; i < leftItems.length; i++) {
      var lid = "l" + (i + 1);
      left.push({ id: lid, label: leftItems[i].label });
      leftIdByKey[leftItems[i].key] = lid;
    }
    for (i = 0; i < rightItems.length; i++) {
      var rid = "r" + (i + 1);
      right.push({ id: rid, label: rightItems[i].label });
      rightIdByKey[rightItems[i].key] = rid;
    }
    var pairs = {};
    for (var k in cfg.map) {
      if (Object.prototype.hasOwnProperty.call(cfg.map, k)) {
        pairs[leftIdByKey[k]] = rightIdByKey[cfg.map[k]];
      }
    }
    var inst = {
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
    if (cfg.strategy) inst.strategy = cfg.strategy;
    return inst;
  }

  // ============================================================
  // Раздел «в» (c) — умножение: базовые упражнения
  // ============================================================

  // в-1: равные группы по 2, сложение -> умножение
  function genC01(rng) {
    var n = randInt(rng, 2, 4);
    var ans = 2 * n;
    return numericChoice(rng, {
      prompt: "У каждого цыплёнка 2 лапки. У " + n + " цыплят сколько лапок?",
      skin: "bubbles",
      hint: makeHint("Сколько раз повторили двойку? Посчитай цыплят.", [
        "Складывай: " + sumOfTwos(n) + ".",
        "По 2 взяли " + n + " раз.",
        "2 × " + n + " = " + ans + "."
      ]),
      visual: w6eq(n, 2, n),
      correct: ans,
      candidates: [2 + n, ans - 1, ans + 1, ans + 2, 3 * n],
      count: 3, min: 1, max: 100
    });
  }

  function sumOfTwos(n) {
    var terms = [];
    for (var i = 0; i < n; i++) terms.push(2);
    return sumRep(terms);
  }

  // в-2: пары «корзины по 5» с записью 5 × n и ответом (строгий порядок)
  function genC02(rng) {
    var variants = [
      { k: 5, a: 2, b: 3 },
      { k: 5, a: 3, b: 4 },
      { k: 5, a: 2, b: 4 },
      { k: 5, a: 4, b: 5 },
      { k: 2, a: 3, b: 4 },
      { k: 2, a: 4, b: 5 },
      { k: 3, a: 2, b: 4 },
      { k: 3, a: 4, b: 5 },
      { k: 4, a: 2, b: 3 },
      { k: 4, a: 3, b: 5 },
      { k: 10, a: 2, b: 3 },
      { k: 10, a: 2, b: 4 }
    ];
    var v = pick(variants, rng);
    function basketWord(n) { return plural(n, "корзина", "корзины", "корзин"); }
    var left = [
      { key: "a", label: v.a + " " + basketWord(v.a) + " по " + v.k },
      { key: "b", label: v.b + " " + basketWord(v.b) + " по " + v.k }
    ];
    var right = [
      { key: "a", label: v.k + " × " + v.a + " = " + (v.k * v.a) },
      { key: "b", label: v.k + " × " + v.b + " = " + (v.k * v.b) }
    ];
    return pairsInst(rng, {
      prompt: "Соедини корзины по " + v.k + " яиц с записью и ответом.",
      skin: "pairs",
      hint: makeHint("В каждой корзине " + v.k + " яиц. Повторяем " + v.k + " столько раз, сколько корзин.", [
        v.a + " " + basketWord(v.a) + " по " + v.k + " — это " + v.k + " × " + v.a + " = " + (v.k * v.a) + ".",
        v.b + " " + basketWord(v.b) + " по " + v.k + " — это " + v.k + " × " + v.b + " = " + (v.k * v.b) + ".",
        "Первым пишем число в корзине — " + v.k + "."
      ]),
      visual: w6eq(v.b, v.k, Math.min(v.b, 8)),
      left: left,
      right: right,
      map: { a: "a", b: "b" }
    });
  }

  // в-3: равные группы по 10
  function genC03(rng) {
    var n = randInt(rng, 2, 3);
    var ans = 10 * n;
    return numericChoice(rng, {
      prompt: "На каждой грядке 10 морковок. На " + n + " грядках сколько морковок?",
      skin: "garden",
      hint: makeHint("Каждая грядка — десяток. Считай десятками.", [
        "Одна грядка — 10.",
        "Две грядки — 20, три — 30.",
        n + " грядки — это " + ans + "."
      ]),
      visual: w6eq(n, 10, n),
      correct: ans,
      candidates: [10 + n, ans - 10, ans + 10, ans - 1, ans + 1],
      count: 3, min: 1, max: 100
    });
  }

  // в-4: сложение -> умножение, строгий порядок (a × k)
  function genC04(rng) {
    var a, k, tries = 0;
    do {
      a = randInt(rng, 2, 5);
      k = randInt(rng, 2, 4);
      tries++;
    } while ((k === a || a + k === a * k) && tries < 100);
    var sum = [];
    for (var i = 0; i < k; i++) sum.push(a);
    var sumText = sumRep(sum);
    var correctLabel = a + " × " + k;
    var pool = [
      { label: a + " + " + k, value: a + k },
      { label: a + " × " + a, value: a * a }
    ];
    return exprChoice(rng, {
      prompt: sumText + " — по " + a + " взяли " + k + " раза. Выбери запись короче.",
      skin: "choice",
      forbiddenLabels: [k + " × " + a],
      hint: makeHint("Сколько раз повторяется число " + a + "? Посчитай группы.", [
        "Слагаемое " + a + " повторяется " + k + " раза.",
        "По " + a + " взять " + k + " раз — это " + a + " × " + k + ".",
        a + " × " + k + " = " + (a * k) + "."
      ]),
      visual: w6eq(k, a, k)
    }, correctLabel, a * k, pool, 3);
  }

  // в-5: умножение -> сложение, a = 3–5, k = 3–4 (правило R3 после FIX)
  function genC05(rng) {
    var a = pick([3, 4, 5], rng);
    var k = pick([3, 4], rng);
    var correctTerms = [];
    var i;
    for (i = 0; i < k; i++) correctTerms.push(a);
    var correctLabel = sumRep(correctTerms);
    var dTerms = [];
    var dLabels = [];
    if (k !== a) {
      var pairsTerms = [
        [k, k],
        [a, a],
        [a, k]
      ];
      for (i = 0; i < pairsTerms.length; i++) {
        dTerms.push(pairsTerms[i]);
        dLabels.push(sumRep(pairsTerms[i]));
      }
    } else {
      var tMinus = [], tPlus = [];
      for (i = 0; i < k - 1; i++) tMinus.push(a);
      for (i = 0; i < k + 1; i++) tPlus.push(a);
      var tSpecial = [k, k + 1];
      dTerms = [tMinus, tPlus, tSpecial];
      dLabels = [sumRep(tMinus), sumRep(tPlus), sumRep(tSpecial)];
    }
    var mixed = shuffle([correctLabel].concat(dLabels), rng);
    var options = [], answerId = null;
    for (i = 0; i < mixed.length; i++) {
      var id = "o" + (i + 1);
      options.push({ id: id, label: mixed[i] });
      if (mixed[i] === correctLabel) answerId = id;
    }
    return choiceInst({
      prompt: a + " × " + k + " — по " + a + " взяли " + k + " раза. Какая сумма подходит?",
      skin: "choice",
      hint: makeHint("Первое число — сколько в группе, второе — сколько раз.", [
        "Нужна сумма из " + k + " одинаковых слагаемых " + a + ".",
        correctLabel + " = " + (a * k) + ".",
        "В записи " + a + " × " + k + " число " + a + " повторяется " + k + " раза."
      ]),
      visual: w6eq(k, a, k)
    }, options, answerId);
  }

  // в-6: равные и неравные группы (multi)
  function genC06(rng) {
    var equalPool = [];
    var unequalPool = [];
    var a, b;
    for (a = 2; a <= 6; a++) {
      equalPool.push({ label: a + " + " + a, value: 2 * a });
    }
    for (a = 2; a <= 4; a++) {
      equalPool.push({ label: a + " + " + a + " + " + a, value: 3 * a });
    }
    for (a = 2; a <= 5; a++) {
      for (b = 2; b <= 5; b++) {
        if (b !== a) unequalPool.push({ label: a + " + " + a + " + " + b, value: 2 * a + b });
      }
    }
    var triples = [[2, 3, 4], [2, 3, 5], [2, 4, 5], [3, 4, 5]];
    for (var t = 0; t < triples.length; t++) {
      unequalPool.push({ label: sumRep(triples[t]), value: termSum(triples[t]) });
    }
    var picked = null;
    for (var attempt = 0; attempt < 200 && !picked; attempt++) {
      var eqSh = shuffle(equalPool, rng);
      var eq0 = eqSh[0];
      var eq1 = null;
      for (var i = 1; i < eqSh.length; i++) {
        if (eqSh[i].value !== eq0.value && eqSh[i].label !== eq0.label) { eq1 = eqSh[i]; break; }
      }
      if (!eq1) continue;
      var used = {};
      used[eq0.value] = true;
      used[eq1.value] = true;
      var unSh = shuffle(unequalPool, rng);
      var un0 = null, un1 = null;
      var usedUn = {};
      for (i = 0; i < unSh.length; i++) {
        var it = unSh[i];
        if (used[it.value] || usedUn[it.value]) continue;
        if (!un0) { un0 = it; usedUn[it.value] = true; }
        else if (it.label !== un0.label) { un1 = it; break; }
      }
      if (!un0 || !un1) continue;
      picked = [
        { label: eq0.label, correct: true },
        { label: eq1.label, correct: true },
        { label: un0.label, correct: false },
        { label: un1.label, correct: false }
      ];
    }
    if (!picked) throw new Error("genC06: не удалось собрать карточки");
    var vGroups = [];
    for (var pg = 0; pg < picked.length; pg++) {
      var termsG = String(picked[pg].label).split(" + ").map(function (x) { return parseInt(x, 10); });
      var sumG = 0;
      for (var tg = 0; tg < termsG.length; tg++) sumG += termsG[tg];
      vGroups.push({ count: sumG, terms: termsG, icon: "egg", label: picked[pg].label });
    }
    return multiChoice(rng, {
      prompt: "Отметь записи, где предметы разложены поровну в каждой кучке.",
      skin: "bubbles",
      hint: makeHint("Во всех кучках одной записи должно быть одинаково.", [
        "Проверь каждую запись: все слагаемые равны?",
        "2 + 2 + 2 — поровну, 3 + 3 + 4 — нет.",
        "Отметь только записи с равными слагаемыми."
      ]),
      visual: w6(vGroups, 2)
    }, picked);
  }

  // в-7: смысл множителей, строгий порядок (a × k)
  function genC07(rng) {
    var a, k, tries = 0;
    do {
      a = randInt(rng, 2, 6);
      k = randInt(rng, 2, 5);
      tries++;
    } while ((a === k || a + k === a * k) && tries < 100);
    var correctLabel = a + " × " + k;
    var pool = [
      { label: a + " + " + k, value: a + k },
      { label: a + " × " + a, value: a * a },
      { label: k + " × " + k, value: k * k }
    ];
    return exprChoice(rng, {
      prompt: "В " + k + " корзинах по " + a + " яблок. Какой пример подходит?",
      skin: "choice",
      forbiddenLabels: [k + " × " + a],
      hint: makeHint("Первое число — сколько в одной корзине, второе — сколько корзин.", [
        "В одной корзине " + a + " яблок.",
        "Корзин " + k + " — значит, по " + a + " взяли " + k + " раза.",
        "Запись: " + a + " × " + k + "."
      ]),
      visual: w6eq(k, a, k)
    }, correctLabel, a * k, pool, 3);
  }

  // в-8: прыжки по двойкам
  function genC08(rng) {
    var m = randInt(rng, 3, 7);
    var ans = 2 * m;
    return numericChoice(rng, {
      prompt: "Зайчик прыгает по 2. Где он после " + m + " прыжков?",
      skin: "road",
      hint: makeHint("Каждый прыжок прибавляет 2.", [
        "Считай: 2, 4, 6, 8…",
        "Прыжков " + m + ", значит, по 2 взяли " + m + " раз.",
        "2 × " + m + " = " + ans + "."
      ]),
      visual: w1(0, 20, 2, 0, 18, [0], []),
      correct: ans,
      candidates: [ans + 1, ans - 1, ans + 2, ans - 2, 2 + m],
      count: 3, min: 1, max: 100
    });
  }

  // в-9: прыжки по пятёркам
  function genC09(rng) {
    var m = randInt(rng, 2, 6);
    var ans = 5 * m;
    return numericChoice(rng, {
      prompt: "Лягушка прыгает по 5. Где она после " + m + " прыжков?",
      skin: "road",
      hint: makeHint("Каждый прыжок прибавляет 5.", [
        "Считай: 5, 10, 15, 20…",
        "Прыжков " + m + ", значит, по 5 взяли " + m + " раз.",
        "5 × " + m + " = " + ans + "."
      ]),
      visual: w1(0, 45, 5, 0, 45, [0], []),
      correct: ans,
      candidates: [ans + 1, ans - 1, ans + 5, ans - 5, 5 + m],
      count: 3, min: 1, max: 100
    });
  }

  // в-10: счёт десятками
  function genC10(rng) {
    var m = randInt(rng, 2, 8);
    var ans = 10 * m;
    return numericChoice(rng, {
      prompt: "Считаем десятками: 10, 20, 30… Какое число " + ordWord(m) + "?",
      skin: "choice",
      hint: makeHint("Каждый вагон — это десять. Считай десятками.", [
        "Считай: 10, 20, 30…",
        "Каждое следующее число больше на 10.",
        m + " десятков — это " + ans + "."
      ]),
      visual: w6eq(m, 10, m),
      correct: ans,
      candidates: [10 + m, ans - 10, ans + 10, ans - 1, ans + 1],
      count: 3, min: 1, max: 100
    });
  }

  // в-11: поезд двоек (продолжи ряд), sequence
  function genC11(rng) {
    var d = pick([2, 5, 10], rng);
    var L = randInt(rng, 5, 7);
    var values = [];
    var i;
    for (i = 1; i <= L; i++) values.push(d * i);
    var gapCount = 2;
    var eligible = rangeArr(1, L - 2, 1);
    var gaps = shuffle(eligible, rng).slice(0, gapCount);
    gaps.sort(function (x, y) { return x - y; });
    var gapMap = {};
    for (i = 0; i < gaps.length; i++) gapMap[gaps[i]] = true;
    var slots = [], cards = [], missing = [], rowParts = [];
    for (i = 0; i < L; i++) {
      if (gapMap[i]) {
        slots.push({ expected: values[i] });
        cards.push({ value: values[i] });
        missing.push(values[i]);
        rowParts.push("?");
      } else {
        slots.push({ fixed: values[i] });
        rowParts.push(String(values[i]));
      }
    }
    var steps = ["Каждый шаг прибавляет " + d + "."];
    for (i = 0; i < missing.length; i++) {
      steps.push((missing[i] - d) + " + " + d + " = " + missing[i] + ".");
    }
    steps.push("Пропущенные числа: " + missing.join(", ") + ".");
    return seqInst(rng, {
      prompt: "Вагоны: " + rowParts.join(", ") + ". Какие числа потерялись?",
      skin: "train",
      hint: makeHint("Каждый вагон больше предыдущего на " + d + ".", steps),
      visual: w1(0, 9 * d, d, 0, 9 * d, [0], []),
      slots: slots,
      cards: cards
    });
  }

  // в-12: умножение на 2 через пары, строгий порядок (2 × n)
  function genC12(rng) {
    var n = randInt(rng, 2, 8);
    var correctLabel = "2 × " + n;
    var pool = [];
    var m;
    var ms = [n - 1, n + 1, n + 2, n + 3];
    for (var i = 0; i < ms.length; i++) {
      m = ms[i];
      if (m >= 2 && m <= 10) pool.push({ label: "2 × " + m, value: 2 * m });
    }
    pool.push({ label: "2 + " + n, value: 2 + n });
    pool.push({ label: "2 × 2", value: 4 });
    return exprChoice(rng, {
      prompt: n + " " + plural(n, "пара", "пары", "пар") + " носков — сколько носков? Выбери пример.",
      skin: "choice",
      forbiddenLabels: [n + " × 2"],
      hint: makeHint("Каждая пара — это 2 носка. Повтори 2 столько раз, сколько пар.", [
        "Складывай: " + sumOfTwos(n) + ".",
        "По 2 взяли " + n + " раз.",
        "2 × " + n + " = " + (2 * n) + "."
      ]),
      visual: w6eq(n, 2, n)
    }, correctLabel, 2 * n, pool, 4);
  }

  // в-13: умножение на 5 (забор), строгий порядок (5 × n)
  function genC13(rng) {
    var n = randInt(rng, 2, 8);
    var correctLabel = "5 × " + n;
    var pool = [];
    var ms = [n - 1, n + 1, n + 2];
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (m >= 2 && m <= 10) pool.push({ label: "5 × " + m, value: 5 * m });
    }
    pool.push({ label: "5 + " + n, value: 5 + n });
    pool.push({ label: "5 × 5", value: 25 });
    return exprChoice(rng, {
      prompt: "В каждой секции забора 5 досок. В " + n + " секциях сколько досок?",
      skin: "choice",
      forbiddenLabels: [n + " × 5"],
      hint: makeHint("В одной секции 5 досок. Повтори 5 столько раз, сколько секций.", [
        "Считай пятёрками до " + n + " секций.",
        "По 5 взяли " + n + " раз — запишем 5 × " + n + ".",
        "5 × " + n + " = " + (5 * n) + "."
      ]),
      visual: w6eq(n, 5, n)
    }, correctLabel, 5 * n, pool, 4);
  }

  // в-14: умножение на 10
  function genC14(rng) {
    var n = randInt(rng, 2, 9);
    var ans = 10 * n;
    return numericChoice(rng, {
      prompt: "Монетка-десятка стоит 10. Сколько стоят " + n + " таких " + plural(n, "монетка", "монетки", "монеток") + "?",
      skin: "choice",
      hint: makeHint("Каждая монетка — десяток. Считай десятками.", [
        "Одна монетка — 10.",
        n + " монеток — это " + n + " десятков.",
        n + " десятков — число " + ans + "."
      ]),
      visual: w6eq(n, 10, Math.min(n, 8)),
      correct: ans,
      candidates: [10 + n, ans - 10, ans + 10, ans - 1, ans + 1, ans + 2],
      count: 4, min: 1, max: 100
    });
  }

  // в-15: удвоение (домино)
  function genC15(rng) {
    var n = randInt(rng, 3, 9);
    var ans = 2 * n;
    return numericChoice(rng, {
      prompt: "На костяшке домино " + n + " и " + n + ". Сколько всего точек?",
      skin: "choice",
      strategy: "doubling",
      hint: makeHint("Удвоить — значит взять такое же число ещё раз.", [
        n + " + " + n + " = ?",
        "Столько же ещё раз: " + n + " + " + n + ".",
        "2 × " + n + " = " + ans + "."
      ]),
      visual: w6eq(2, n, 2),
      correct: ans,
      candidates: [n + 2, ans - 1, ans + 1, ans + 2, ans - 2, n * n],
      count: 4, min: 1, max: 100
    });
  }

  // в-16: удвоение дважды (×4 через ×2)
  function genC16(rng) {
    var n = randInt(rng, 2, 6);
    var dbl = 2 * n;
    var ans = 4 * n;
    return numericChoice(rng, {
      prompt: "4 × " + n + ": сначала 2 × " + n + " = " + dbl + ", потом " + dbl + " + " + dbl + ". Сколько?",
      skin: "garden",
      strategy: "double_twice",
      hint: makeHint("Удвой дважды: сначала 2 × n, потом ещё раз.", [
        "2 × " + n + " = " + dbl + ".",
        "Удвой: " + dbl + " + " + dbl + " = " + ans + ".",
        "4 × " + n + " = " + ans + "."
      ]),
      visual: w6eq(4, n, 4),
      correct: ans,
      candidates: [dbl, ans - 4, ans + 4, ans - 1, ans + 1, ans + 2],
      count: 4, min: 1, max: 100
    });
  }

  // в-17: переместительное свойство, pairs
  function genC17(rng) {
    var combos = [];
    var a, b;
    for (a = 2; a <= 6; a++) {
      for (b = a + 1; b <= 6; b++) combos.push({ a: a, b: b, product: a * b });
    }
    var shuffled = shuffle(combos, rng);
    var chosen = [], usedProducts = {};
    for (var i = 0; i < shuffled.length && chosen.length < 3; i++) {
      if (usedProducts[shuffled[i].product]) continue;
      usedProducts[shuffled[i].product] = true;
      chosen.push(shuffled[i]);
    }
    var left = [], right = [], map = {};
    for (i = 0; i < chosen.length; i++) {
      var p = chosen[i];
      var key = String(p.a) + "_" + String(p.b);
      left.push({ key: key, label: p.a + " × " + p.b });
      right.push({ key: key, label: p.b + " × " + p.a });
      map[key] = key;
    }
    var f = chosen[0];
    return pairsInst(rng, {
      prompt: "Соедини примеры, у которых одинаковый ответ.",
      skin: "pairs",
      hint: makeHint("От перестановки множителей результат не меняется.", [
        "Поверни сетку: " + f.a + " × " + f.b + " = " + f.b + " × " + f.a + " = " + f.product + ".",
        "Ищи у примеров одинаковый ответ.",
        "Верная пара: " + f.a + " × " + f.b + " и " + f.b + " × " + f.a + "."
      ]),
      visual: w6eq(f.a, f.b, Math.min(f.a, 8)),
      left: left,
      right: right,
      map: map
    });
  }

  // в-18: прямоугольник из клеток
  function genC18(rng) {
    var a = randInt(rng, 2, 6);
    var b = randInt(rng, 2, 6);
    var ans = a * b;
    return numericChoice(rng, {
      prompt: "Прямоугольник " + a + " на " + b + " клетки. Сколько клеток?",
      skin: "garden",
      hint: makeHint("Прямоугольник — это ряды одинаковых клеток.", [
        "В ряду " + b + " клеток.",
        "Рядов " + a + ", значит, по " + b + " взяли " + a + " раза.",
        a + " × " + b + " = " + ans + "."
      ]),
      visual: w6eq(a, b, Math.min(a, 8)),
      correct: ans,
      candidates: [a + b, ans - 1, ans + 1, ans + a, ans - b, (a + 1) * (b + 1)],
      count: 4, min: 1, max: 100
    });
  }

  // в-19: два способа считать массив (multi)
  function genC19(rng) {
    var a, b, tries = 0;
    do {
      a = randInt(rng, 2, 6);
      b = randInt(rng, 2, 6);
      tries++;
    } while (a === b && tries < 100);
    var prod = a * b;
    var correctLabel1 = a + " × " + b;
    var correctLabel2 = b + " × " + a;
    var items = [
      { label: correctLabel1, correct: true },
      { label: correctLabel2, correct: true }
    ];
    var pool = shuffle([
      { label: a + " + " + b, value: a + b },
      { label: a + " × " + a, value: a * a },
      { label: b + " × " + b, value: b * b },
      { label: a + " + " + a, value: 2 * a },
      { label: b + " + " + b, value: 2 * b }
    ], rng);
    var usedVals = {}, usedLabels = {};
    usedVals[prod] = true;
    usedLabels[correctLabel1] = true;
    usedLabels[correctLabel2] = true;
    for (var i = 0; i < pool.length && items.length < 5; i++) {
      var it = pool[i];
      if (it.value === prod || usedVals[it.value] || usedLabels[it.label]) continue;
      usedVals[it.value] = true;
      usedLabels[it.label] = true;
      items.push({ label: it.label, correct: false });
    }
    if (items.length < 5) throw new Error("genC19: не хватает вариантов");
    return multiChoice(rng, {
      prompt: "Точки: " + a + " " + plural(a, "ряд", "ряда", "рядов") + " по " + b + ". Какие два умножения дают ответ?",
      skin: "bubbles",
      hint: makeHint("Массив можно считать рядами и столбиками.", [
        "Рядами: " + a + " рядов по " + b + " — это " + a + " × " + b + " = " + prod + ".",
        "Столбиками: " + b + " столбиков по " + a + " — это " + b + " × " + a + " = " + prod + ".",
        "Отметь оба примера."
      ]),
      visual: w6eq(a, b, Math.min(a, 8))
    }, items);
  }

  // в-20: квадратная грядка
  function genC20(rng) {
    var n = randInt(rng, 2, 6);
    var ans = n * n;
    return numericChoice(rng, {
      prompt: "Квадратная грядка " + n + " × " + n + ". Сколько клеток?",
      skin: "garden",
      hint: makeHint("У квадратной грядки стороны равны.", [
        "Сторона " + n + " клеток.",
        "Рядов " + n + " по " + n + " клеток.",
        n + " × " + n + " = " + ans + "."
      ]),
      visual: w6eq(n, n, n),
      correct: ans,
      candidates: [2 * n, ans - 1, ans + 1, ans + n, ans - n, (n + 1) * (n + 1)],
      count: 4, min: 1, max: 100
    });
  }

  // в-21: пропущенный множитель
  function genC21(rng) {
    var k = pick([2, 3, 4, 5, 10], rng);
    var m = randInt(rng, 2, 10);
    var prod = k * m;
    var hiddenFirst = rng() < 0.5;
    var exprText = hiddenFirst ? "? × " + k + " = " + prod : k + " × ? = " + prod;
    return numericChoice(rng, {
      prompt: exprText + ". Какое число в окошке?",
      skin: "choice",
      hint: makeHint("Сколько раз по " + k + " даёт " + prod + "?", [
        "Ищи число, которое при умножении на " + k + " даёт " + prod + ".",
        "Считай шагами по " + k + ": " + listNums(k, prod, k) + ".",
        "Это число " + m + ": " + k + " × " + m + " = " + prod + "."
      ]),
      visual: w4(prod, k),
      correct: m,
      candidates: [prod - k, prod + k, m - 1, m + 1, m + 2, m - 2, prod],
      count: 4, min: 1, max: 100
    });
  }

  // в-22: сравнение произведений (знаки >, <, =)
  function genC22(rng) {
    var pairs = [
      { a1: 3, b1: 4, a2: 2, b2: 7 },
      { a1: 5, b1: 2, a2: 2, b2: 5 },
      { a1: 6, b1: 3, a2: 4, b2: 5 },
      { a1: 8, b1: 2, a2: 3, b2: 5 },
      { a1: 4, b1: 4, a2: 3, b2: 6 },
      { a1: 7, b1: 2, a2: 3, b2: 4 },
      { a1: 9, b1: 3, a2: 5, b2: 5 },
      { a1: 6, b1: 4, a2: 5, b2: 5 },
      { a1: 8, b1: 3, a2: 4, b2: 7 },
      { a1: 2, b1: 9, a2: 3, b2: 7 },
      { a1: 5, b1: 5, a2: 4, b2: 6 },
      { a1: 7, b1: 3, a2: 2, b2: 10 }
    ];
    var pr = pick(pairs, rng);
    var p = {
      e1: pr.a1 + " × " + pr.b1,
      e2: pr.a2 + " × " + pr.b2,
      lv: pr.a1 * pr.b1,
      rv: pr.a2 * pr.b2
    };
    var sign = p.lv > p.rv ? ">" : (p.lv < p.rv ? "<" : "=");
    var rel = p.lv > p.rv
      ? p.lv + " больше " + p.rv + " — знак >."
      : (p.lv < p.rv ? p.lv + " меньше " + p.rv + " — знак <." : "Оба равны " + p.lv + " — знак =.");
    var maxV = Math.max(p.lv, p.rv);
    var start = Math.max(1, maxV - 9);
    return labelChoice(rng, {
      prompt: "Что больше: " + p.e1 + " или " + p.e2 + "? Выбери знак.",
      skin: "choice",
      hint: makeHint("Сначала посчитай оба произведения.", [
        p.e1 + " = " + p.lv + ".",
        p.e2 + " = " + p.rv + ".",
        rel
      ]),
      visual: w1(0, 100, 1, start, start + 9, uniqSort([p.lv, p.rv]), [])
    }, [">", "<", "="], sign);
  }

  // в-23: ушки кроликов (задача, ×2)
  function genC23(rng) {
    var n = randInt(rng, 2, 8);
    var ans = 2 * n;
    return numericChoice(rng, {
      prompt: "У " + n + " кроликов по 2 ушка. Сколько ушек всего?",
      skin: "choice",
      hint: makeHint("У каждого кролика 2 ушка. Считай двойками.", [
        "Считай двойками: " + listNums(2, ans, 2) + ".",
        "По 2 взяли " + n + " раз.",
        "2 × " + n + " = " + ans + "."
      ]),
      visual: w6eq(n, 2, n),
      correct: ans,
      candidates: [n + 2, ans + 1, ans - 1, ans + 2, ans - 2, n * n],
      count: 4, min: 1, max: 100
    });
  }

  // в-24: пакетики корма (задача, ×5 / ×10)
  function genC24(rng) {
    var d = pick([5, 10], rng);
    var n = d === 10 ? randInt(rng, 2, 5) : randInt(rng, 2, 6);
    var ans = d * n;
    var noun = plural(n, "пакетик", "пакетика", "пакетиков");
    return numericChoice(rng, {
      prompt: n + " " + noun + " по " + d + " зёрен. Сколько зёрен всего?",
      skin: "feeding",
      hint: makeHint("В каждом пакетике " + d + " зёрен.", [
        "Считай " + (d === 10 ? "десятками" : "пятёрками") + ": " + listNums(d, ans, d) + ".",
        "Пакетиков " + n + " по " + d + ".",
        d + " × " + n + " = " + ans + "."
      ]),
      visual: w6eq(n, d, n),
      correct: ans,
      candidates: [d + n, ans - 1, ans + 1, ans - d, ans + d, ans + 2],
      count: 4, min: 1, max: 100
    });
  }

  // в-25: всё, что равно 12 (multi)
  function genC25(rng) {
    var targets = [6, 8, 10, 12, 15, 18, 20, 24, 30];
    var target = pick(targets, rng);
    var all = [];
    for (var a = 2; a <= 6; a++) {
      for (var b = 2; b <= 6; b++) all.push({ a: a, b: b, label: a + " × " + b, value: a * b });
    }
    var seenLab = {};
    var correct = [];
    var wrong = [];
    for (var i = 0; i < all.length; i++) {
      var it = all[i];
      if (seenLab[it.label]) continue;
      seenLab[it.label] = true;
      if (it.value === target) correct.push({ label: it.label, correct: true, a: it.a, b: it.b });
      else wrong.push({ label: it.label, correct: false, a: it.a, b: it.b });
    }
    var items = correct.slice();
    var wrongSh = shuffle(wrong, rng);
    for (var w = 0; w < wrongSh.length && items.length < 6; w++) items.push(wrongSh[w]);
    var firstC = correct[0] || { a: 2, b: 3 };
    return multiChoice(rng, {
      prompt: "Отметь все примеры, где ответ " + target + ".",
      skin: "bubbles",
      hint: makeHint("Проверь каждый пример отдельно.", [
        target + " — это " + firstC.a + " × " + firstC.b + ".",
        "Проверь каждый пример: равно ли " + target + "?",
        "Отметь только примеры с ответом " + target + "."
      ]),
      visual: w6eq(firstC.b, firstC.a, Math.min(firstC.b, 8))
    }, items);
  }

  // ============================================================
  // Раздел «г» (d) — таблица умножения
  // ============================================================

  // г-1: столбик на 2
  function genD01(rng) {
    var b = randInt(rng, 2, 10);
    var direct = rng() < 0.5;
    var label = direct ? "2 × " + b : b + " × 2";
    var ans = 2 * b;
    return numericChoice(rng, {
      prompt: "Лопни пузырёк: " + label + " = ?",
      skin: "bubbles",
      hint: makeHint("×2 — это удвоение: прибавь число само к себе.", [
        "Считай двойками: " + listNums(2, ans, 2) + ".",
        "Или сложи: " + b + " + " + b + ".",
        label + " = " + ans + "."
      ]),
      visual: w1(0, 20, 2, 0, 20, [0], []),
      correct: ans,
      candidates: [b + 2, ans - 2, ans + 2, ans - 1, ans + 1, b * b],
      count: 3, min: 1, max: 100
    });
  }

  // г-2: столбик на 5
  function genD02(rng) {
    var b = randInt(rng, 2, 10);
    var direct = rng() < 0.5;
    var label = direct ? "5 × " + b : b + " × 5";
    var ans = 5 * b;
    return numericChoice(rng, {
      prompt: "Лопни пузырёк: " + label + " = ?",
      skin: "bubbles",
      hint: makeHint("Считай пятёрками или прибавь 5 к ответу.", [
        "Считай пятёрками: " + listNums(5, ans, 5) + ".",
        "Ответ оканчивается на 0 или 5.",
        label + " = " + ans + "."
      ]),
      visual: w1(0, 50, 5, 0, 50, [0], []),
      correct: ans,
      candidates: [b + 5, ans - 5, ans + 5, ans - 1, ans + 1],
      count: 3, min: 1, max: 100
    });
  }

  // г-3: столбик на 10
  function genD03(rng) {
    var b = randInt(rng, 2, 10);
    var direct = rng() < 0.5;
    var label = direct ? "10 × " + b : b + " × 10";
    var ans = 10 * b;
    return numericChoice(rng, {
      prompt: "Лопни пузырёк: " + label + " = ?",
      skin: "bubbles",
      hint: makeHint("×10 — припиши ноль к числу десятков.", [
        "Считай десятками: " + listNums(10, ans, 10) + ".",
        b + " десятков — это " + ans + ".",
        label + " = " + ans + "."
      ]),
      visual: w1(0, 100, 10, 0, 100, [0], []),
      correct: ans,
      candidates: [b + 10, ans - 10, ans + 10, ans - 1, ans + 1],
      count: 3, min: 1, max: 100
    });
  }

  // г-4: путаница 2–5–10
  function genD04(rng) {
    var d = pick([2, 5, 10], rng);
    var b = randInt(rng, 2, 10);
    var direct = rng() < 0.5;
    var label = direct ? d + " × " + b : b + " × " + d;
    var ans = d * b;
    var extra;
    if (d === 5) extra = 10 * b;
    else if (d === 10) extra = 5 * b;
    else extra = 10 * b;
    var hintText;
    if (d === 2) hintText = "×2 — удвоение.";
    else if (d === 5) hintText = "×5 — считай пятёрками.";
    else hintText = "×10 — припиши ноль.";
    var w;
    if (d === 2) w = w1(0, 20, 2, 0, 20, [0], []);
    else if (d === 5) w = w1(0, 50, 5, 0, 50, [0], []);
    else w = w1(0, 100, 10, 0, 100, [0], []);
    return numericChoice(rng, {
      prompt: "Лопни пузырёк: " + label + " = ?",
      skin: "bubbles",
      hint: makeHint("Вспомни столбик: " + hintText, [
        hintText,
        "Считай шагами по " + d + ".",
        label + " = " + ans + "."
      ]),
      visual: w,
      correct: ans,
      candidates: [b + d, ans - d, ans + d, ans - 1, ans + 1, extra],
      count: 3, min: 1, max: 100
    });
  }

  // г-5: столбик на 4 через удвоение
  function genD05(rng) {
    var b = randInt(rng, 2, 10);
    var direct = rng() < 0.5;
    var label = direct ? "4 × " + b : b + " × 4";
    var ans = 4 * b;
    var dbl = 2 * b;
    return numericChoice(rng, {
      prompt: "Сколько будет " + label + "?",
      skin: "garden",
      strategy: "double_twice",
      hint: makeHint("×4 — это удвоить дважды.", [
        "2 × " + b + " = " + dbl + ".",
        "Удвой: " + dbl + " + " + dbl + " = " + ans + ".",
        label + " = " + ans + "."
      ]),
      visual: w6eq(4, b, 4),
      correct: ans,
      candidates: [dbl, ans - 4, ans + 4, b + 4, ans - 1, ans + 1],
      count: 3, min: 1, max: 100
    });
  }

  // г-6: пары пример-ответ, ×4
  function genD06(rng) {
    var pool = rangeArr(2, 10, 1);
    var bs = shuffle(pool, rng).slice(0, 4);
    var left = [], right = [], map = {};
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i];
      var direct = rng() < 0.5;
      var key = String(b);
      left.push({ key: key, label: direct ? "4 × " + b : b + " × 4" });
      right.push({ key: key, label: String(4 * b) });
      map[key] = key;
    }
    var b0 = bs[0];
    return pairsInst(rng, {
      prompt: "Соедини примеры столбика на 4 с ответами.",
      skin: "pairs",
      hint: makeHint("×4 — это удвоить дважды.", [
        "4 × " + b0 + " = " + (2 * b0) + " + " + (2 * b0) + " = " + (4 * b0) + ".",
        "Каждый ответ — это 4 × число.",
        "Соедини каждый пример с ответом."
      ]),
      visual: w1(0, 40, 4, 0, 40, [0], []),
      left: left,
      right: right,
      map: map
    });
  }

  // г-7: столбик на 3
  function genD07(rng) {
    var b = randInt(rng, 2, 10);
    var direct = rng() < 0.5;
    var label = direct ? "3 × " + b : b + " × 3";
    var ans = 3 * b;
    return numericChoice(rng, {
      prompt: "Сколько будет " + label + "?",
      skin: "bubbles",
      hint: makeHint("Считай тройками до ответа.", [
        "Считай тройками: " + listNums(3, ans, 3) + ".",
        "3 × " + b + " = " + ans + "."
      ]),
      visual: w1(0, 30, 3, 0, 30, [0], []),
      correct: ans,
      candidates: [b + 3, ans - 3, ans + 3, ans - 1, ans + 1, 2 * b],
      count: 3, min: 1, max: 100
    });
  }

  // г-8: окошко в столбике на 3
  function genD08(rng) {
    var m = randInt(rng, 2, 10);
    var p = 3 * m;
    var hiddenFirst = rng() < 0.5;
    var exprText = hiddenFirst ? "? × 3 = " + p : "3 × ? = " + p;
    return numericChoice(rng, {
      prompt: exprText + ". Какое число в окошке?",
      skin: "choice",
      hint: makeHint("Считай тройками до " + p + ".", [
        "Считай тройками: " + listNums(3, p, 3) + ".",
        "Сколько шагов получилось?",
        "Это " + m + ": 3 × " + m + " = " + p + "."
      ]),
      visual: w4(p, 3),
      correct: m,
      candidates: [p - 3, p + 3, m - 1, m + 1, m + 2, m - 2],
      count: 3, min: 1, max: 100
    });
  }

  // г-9: столбик на 6 через 3
  function genD09(rng) {
    var b = randInt(rng, 4, 9);
    var label = "6 × " + b;
    var ans = 6 * b;
    var half = 3 * b;
    return numericChoice(rng, {
      prompt: "Сколько будет " + label + "?",
      skin: "garden",
      strategy: "double_from_3",
      hint: makeHint("6 × n — это 3 × n и ещё раз 3 × n.", [
        "3 × " + b + " = " + half + ".",
        "Удвой: " + half + " + " + half + " = " + ans + ".",
        label + " = " + ans + "."
      ]),
      visual: w6eq(6, b, 3),
      correct: ans,
      candidates: [half, ans - 6, ans + 6, b + 6, ans - 1, ans + 1],
      count: 4, min: 1, max: 100
    });
  }

  // г-10: история про 6 уток
  function genD10(rng) {
    var b = randInt(rng, 2, 9);
    var ans = 6 * b;
    return numericChoice(rng, {
      prompt: "У 6 уток по " + b + " " + plural(b, "утёнок", "утёнка", "утят") + ". Сколько всего утят?",
      skin: "feeding",
      hint: makeHint("У каждой утки своя кучка утят.", [
        "По " + b + " шесть раз: " + listNums(b, ans, b) + ".",
        "Или 3 × " + b + " = " + (3 * b) + ", удвой.",
        "6 × " + b + " = " + ans + "."
      ]),
      visual: w6eq(6, b, 3),
      correct: ans,
      candidates: [6 + b, ans - 6, ans + 6, ans - 1, ans + 1, 3 * b],
      count: 4, min: 1, max: 100
    });
  }

  // г-11: столбик на 9 через десяток
  function genD11(rng) {
    var b = randInt(rng, 2, 10);
    var direct = rng() < 0.5;
    var label = direct ? "9 × " + b : b + " × 9";
    var ans = 9 * b;
    var ten = 10 * b;
    return numericChoice(rng, {
      prompt: "Сколько будет " + label + "?",
      skin: "bubbles",
      strategy: "ten_minus_n",
      hint: makeHint("9 × n — это 10 × n без одного n.", [
        "10 × " + b + " = " + ten + ".",
        "Вычти " + b + ": " + ten + " − " + b + " = " + ans + ".",
        label + " = " + ans + "."
      ]),
      visual: w1(0, 90, 9, 0, 90, [0], []),
      correct: ans,
      candidates: [ten, ans - 9, ans + 9, ans - 1, ans + 1, b + 9, ans + 2],
      count: 4, min: 1, max: 100
    });
  }

  // г-12: найди ошибку в столбике на 9 (multi, ровно 2 ошибки из 4)
  function genD12(rng) {
    var bs = shuffle([2, 3, 4, 5, 6, 7, 8, 9, 10], rng).slice(0, 4);
    var wrongIdx = shuffle([0, 1, 2, 3], rng).slice(0, 2);
    var items = [];
    var wrongLabels = [];
    for (var i = 0; i < 4; i++) {
      var b = bs[i];
      var good = 9 * b;
      var isWrong = wrongIdx.indexOf(i) !== -1;
      var shown = good;
      if (isWrong) {
        var delta = rng() < 0.5 ? 1 : 2;
        shown = rng() < 0.5 ? good + delta : good - delta;
        if (shown < 1 || shown > 100) shown = good + delta;
      }
      var label = "9 × " + b + " = " + shown;
      items.push({ label: label, correct: isWrong });
      if (isWrong) wrongLabels.push(label);
    }
    var steps = [
      "9 × число — это 10 × число минус число.",
      wrongLabels[0] + " — ошибка.",
      wrongLabels[1] + " — ошибка."
    ];
    return multiChoice(rng, {
      prompt: "Найди все ошибочные равенства и отметь их.",
      skin: "board",
      hint: makeHint("Проверь каждое равенство: 10 × число минус число.", steps),
      visual: w1(0, 90, 9, 0, 90, [0], [])
    }, items);
  }

  // г-13: столбик на 7
  function genD13(rng) {
    var b = randInt(rng, 2, 10);
    var direct = rng() < 0.5;
    var label = direct ? "7 × " + b : b + " × 7";
    var ans = 7 * b;
    var five = 5 * b, two = 2 * b;
    return numericChoice(rng, {
      prompt: "Сколько будет " + label + "?",
      skin: "choice",
      strategy: "five_plus_two",
      hint: makeHint("7 × n — это 5 × n плюс 2 × n.", [
        "5 × " + b + " = " + five + ".",
        "2 × " + b + " = " + two + ".",
        five + " + " + two + " = " + ans + " — это 7 × " + b + "."
      ]),
      visual: w6eq(7, b, 7),
      correct: ans,
      candidates: [five, ans - 7, ans + 7, b + 7, ans - 1, ans + 1, ans - 2],
      count: 4, min: 1, max: 100
    });
  }

  // г-14: сравни с семёркой
  function genD14(rng) {
    var pairs = [
      { b7: 2, a2: 3, b2: 5 },
      { b7: 3, a2: 3, b2: 8 },
      { b7: 3, a2: 4, b2: 6 },
      { b7: 4, a2: 5, b2: 5 },
      { b7: 4, a2: 6, b2: 4 },
      { b7: 5, a2: 6, b2: 6 },
      { b7: 5, a2: 8, b2: 4 },
      { b7: 6, a2: 9, b2: 4 },
      { b7: 6, a2: 8, b2: 5 },
      { b7: 7, a2: 6, b2: 8 },
      { b7: 8, a2: 8, b2: 7 },
      { b7: 8, a2: 9, b2: 6 },
      { b7: 9, a2: 8, b2: 8 }
    ];
    var pr = pick(pairs, rng);
    var p = {
      e1: "7 × " + pr.b7,
      e2: pr.a2 + " × " + pr.b2,
      lv: 7 * pr.b7,
      rv: pr.a2 * pr.b2
    };
    var sign = p.lv > p.rv ? ">" : (p.lv < p.rv ? "<" : "=");
    var rel = p.lv > p.rv
      ? p.lv + " больше " + p.rv + " — знак >."
      : (p.lv < p.rv ? p.lv + " меньше " + p.rv + " — знак <." : "Оба равны " + p.lv + " — знак =.");
    var maxV = Math.max(p.lv, p.rv);
    var start = Math.max(1, maxV - 9);
    return labelChoice(rng, {
      prompt: p.e1 + " и " + p.e2 + ". Какой знак поставить?",
      skin: "choice",
      hint: makeHint("Сосчитай оба произведения и сравни.", [
        p.e1 + " = " + p.lv + ".",
        p.e2 + " = " + p.rv + ".",
        rel
      ]),
      visual: w1(0, 100, 1, start, start + 9, uniqSort([p.lv, p.rv]), [])
    }, [">", "<", "="], sign);
  }

  // г-15: столбик на 8 через 4
  function genD15(rng) {
    var b = randInt(rng, 2, 10);
    var direct = rng() < 0.5;
    var label = direct ? "8 × " + b : b + " × 8";
    var ans = 8 * b;
    var half = 4 * b;
    return numericChoice(rng, {
      prompt: "Сколько будет " + label + "?",
      skin: "garden",
      strategy: "double_twice",
      hint: makeHint("8 × n — это 4 × n, удвоенное ещё раз.", [
        "4 × " + b + " = " + half + ".",
        "Удвой: " + half + " + " + half + " = " + ans + ".",
        label + " = " + ans + "."
      ]),
      visual: w6eq(8, b, 8),
      correct: ans,
      candidates: [half, ans - 8, ans + 8, b + 8, ans - 1, ans + 1, ans - 2],
      count: 4, min: 1, max: 100
    });
  }

  // г-16: окошко в столбике на 8
  function genD16(rng) {
    var templates = [
      { text: "8 × ? = 40", m: 5, p: 40 },
      { text: "? × 8 = 56", m: 7, p: 56 },
      { text: "8 × ? = 24", m: 3, p: 24 },
      { text: "? × 8 = 64", m: 8, p: 64 }
    ];
    var t = pick(templates, rng);
    return numericChoice(rng, {
      prompt: t.text + ". Какое число в окошке?",
      skin: "choice",
      hint: makeHint("Считай восьмёрками до " + t.p + ".", [
        "Считай восьмёрками: " + listNums(8, t.p, 8) + ".",
        "Сколько шагов получилось?",
        "Это " + t.m + ": 8 × " + t.m + " = " + t.p + "."
      ]),
      visual: w4(t.p, 8),
      correct: t.m,
      candidates: [t.p - 8, t.m - 1, t.m + 1, t.m + 2, t.m - 2],
      count: 4, min: 1, max: 100
    });
  }

  // г-17: строка (6) или столбец (8) таблицы Пифагора, sequence table
  function genD17(rng) {
    var isRow = rng() < 0.5;
    var base = randInt(rng, 2, 9);
    var slots = [], cards = [], highlight = [], missing = [];
    var i, b, expr, val;
    for (b = 2; b <= 9; b++) {
      if (isRow) {
        expr = base + " × " + b;
        val = base * b;
        highlight.push({ row: base, col: b });
        missing.push({ row: base, col: b });
      } else {
        expr = b + " × " + base;
        val = b * base;
        highlight.push({ row: b, col: base });
        missing.push({ row: b, col: base });
      }
      slots.push({ label: expr, expected: val });
      cards.push({ value: val });
    }
    var prompt = isRow ? ("Заполни строку на " + base + " в таблице Пифагора.") : ("Заполни столбик на " + base + " в таблице Пифагора.");
    var steps = [
      base + " × 2 = " + (2 * base) + ".",
      "Каждый следующий ответ больше на " + base + ": " + listNums(2 * base, 4 * base, base) + "…",
      base + " × 9 = " + (9 * base) + "."
    ];
    return seqInst(rng, {
      prompt: prompt,
      skin: "table",
      hint: makeHint(isRow ? "Ищи пересечение строки " + base + " и столбца числа." : "Ищи пересечение столбика " + base + " и строки числа.", steps),
      visual: w5p(highlight, missing),
      slots: slots,
      cards: cards
    });
  }

  // г-18: найди клетку по ответу 36 (multi), W5 pythagoras
  function genD18(rng) {
    var targets = [12, 16, 18, 20, 24, 28, 30, 36, 42, 48];
    var target = pick(targets, rng);
    var all = [];
    for (var a = 2; a <= 9; a++) {
      for (var b = 2; b <= 9; b++) all.push({ a: a, b: b, label: a + " × " + b, value: a * b });
    }
    var seenLab = {};
    var correct = [];
    var wrong = [];
    for (var i = 0; i < all.length; i++) {
      var it = all[i];
      if (seenLab[it.label]) continue;
      seenLab[it.label] = true;
      if (it.value === target) correct.push({ label: it.label, correct: true, a: it.a, b: it.b });
      else wrong.push({ label: it.label, correct: false, a: it.a, b: it.b });
    }
    var items = correct.slice();
    var wrongSh = shuffle(wrong, rng);
    for (var w = 0; w < wrongSh.length && items.length < 5; w++) items.push(wrongSh[w]);
    var steps = [];
    for (var ci = 0; ci < correct.length && ci < 3; ci++) {
      steps.push("Строка " + correct[ci].a + ": " + correct[ci].a + " × " + correct[ci].b + " = " + target + ".");
    }
    while (steps.length < 3) steps.push("Ищи " + target + " в строках и столбцах.");
    return multiChoice(rng, {
      prompt: "Отметь все клетки таблицы с ответом " + target + ".",
      skin: "board",
      hint: makeHint("Смотри на таблицу Пифагора: ищи " + target + " в строках и столбцах.", steps),
      visual: w5p([], [])
    }, items);
  }

  // г-19: диагональ квадратов, sequence table
  function genD19(rng) {
    var windows = [
      { start: 2, len: 6 },
      { start: 3, len: 6 },
      { start: 4, len: 6 },
      { start: 2, len: 7 },
      { start: 3, len: 7 }
    ];
    var w = pick(windows, rng);
    var slots = [], cards = [], highlight = [], missing = [];
    var n, steps = [];
    for (n = w.start; n < w.start + w.len; n++) {
      slots.push({ label: n + " × " + n, expected: n * n });
      cards.push({ value: n * n });
      highlight.push({ row: n, col: n });
      missing.push({ row: n, col: n });
    }
    for (n = w.start; n < w.start + Math.min(3, w.len); n++) {
      steps.push(n + " × " + n + " = " + (n * n) + ".");
    }
    var last = w.start + w.len - 1;
    steps.push(last + " × " + last + " = " + (last * last) + ".");
    return seqInst(rng, {
      prompt: "Заполни диагональ таблицы Пифагора: " + w.start + " × " + w.start + "…",
      skin: "table",
      hint: makeHint("Квадрат — это клетки на главной диагонали.", steps),
      visual: w5p(highlight, missing),
      slots: slots,
      cards: cards
    });
  }

  // г-20: пары по всем столбикам
  function genD20(rng) {
    var combos = [];
    var a, b;
    for (a = 2; a <= 9; a++) {
      for (b = a; b <= 9; b++) combos.push({ a: a, b: b, product: a * b });
    }
    var shuffled = shuffle(combos, rng);
    var chosen = [], usedProducts = {};
    for (var i = 0; i < shuffled.length && chosen.length < 5; i++) {
      if (usedProducts[shuffled[i].product]) continue;
      usedProducts[shuffled[i].product] = true;
      chosen.push(shuffled[i]);
    }
    var left = [], right = [], map = {};
    for (i = 0; i < chosen.length; i++) {
      var p = chosen[i];
      var key = String(p.a) + "_" + String(p.b);
      var direct = rng() < 0.5;
      left.push({ key: key, label: direct ? p.a + " × " + p.b : p.b + " × " + p.a });
      right.push({ key: key, label: String(p.product) });
      map[key] = key;
    }
    var f = chosen[0];
    return pairsInst(rng, {
      prompt: "Соедини каждый пример с его ответом.",
      skin: "pairs",
      hint: makeHint("Вспомни таблицу или посчитай удобным способом.", [
        "Первый пример: " + f.a + " × " + f.b + " = " + f.product + ".",
        "Проверь остальные по таблице Пифагора.",
        "Соедини каждый пример с ответом."
      ]),
      visual: w5p([], []),
      left: left,
      right: right,
      map: map
    });
  }

  // г-21: лесенка (цепочка), sequence train
  function genD21(rng) {
    var base = pick([4, 6, 7, 8, 9], rng);
    var L = randInt(rng, 5, 6);
    var slots = [], cards = [];
    for (var i = 0; i < L; i++) {
      var b = i + 2;
      var val = base * b;
      var label = base + " × " + b;
      if (i < 3) slots.push({ label: label, fixed: val });
      else {
        slots.push({ label: label, expected: val });
        cards.push({ value: val });
      }
    }
    var prompt = "Продолжи лесенку: " + base + " × 2 = " + (2 * base) +
      ", " + base + " × 3 = " + (3 * base) +
      ", " + base + " × 4 = " + (4 * base) + "…";
    return seqInst(rng, {
      prompt: prompt,
      skin: "train",
      hint: makeHint("Каждый шаг прибавляй " + base + " к ответу.", [
        base + " × 2 = " + (2 * base) + ", " + base + " × 3 = " + (3 * base) + ".",
        "Дальше прибавляй " + base + ": " + listNums(4 * base, (L + 1) * base, base) + ".",
        "Продолжи ряд до " + base + " × " + (L + 1) + "."
      ]),
      visual: w1(0, 10 * base, base, 0, 10 * base, [0], []),
      slots: slots,
      cards: cards
    });
  }

  // г-22: расставь по порядку, sequence train
  function genD22(rng) {
    var all = [];
    for (var a = 2; a <= 9; a++) {
      for (var b = 2; b <= 9; b++) all.push({ a: a, b: b, value: a * b });
    }
    var chosen = null;
    for (var attempt = 0; attempt < 300 && !chosen; attempt++) {
      var lo = randInt(rng, 4, 73);
      var hi = lo + 8;
      var byVal = {};
      var sh = shuffle(all, rng);
      for (var i = 0; i < sh.length; i++) {
        var it = sh[i];
        if (it.value < lo || it.value > hi) continue;
        if (!byVal[it.value]) byVal[it.value] = it;
      }
      var vals = Object.keys(byVal).map(function (x) { return parseInt(x, 10); }).sort(function (x, y) { return x - y; });
      if (vals.length >= 4) {
        var pickedVals = vals;
        if (vals.length > 4) {
          // выбираем 4 значения с минимальным разбросом внутри окна
          var bestStart = 0, bestSpan = 1e9;
          for (var s = 0; s + 4 <= vals.length; s++) {
            var span = vals[s + 3] - vals[s];
            if (span < bestSpan) { bestSpan = span; bestStart = s; }
          }
          pickedVals = vals.slice(bestStart, bestStart + 4);
        }
        chosen = pickedVals.map(function (v) {
          var f = byVal[v];
          var swap = rng() < 0.5;
          return { label: swap ? (f.b + " × " + f.a) : (f.a + " × " + f.b), value: v };
        });
      }
    }
    if (!chosen) {
      chosen = [
        { label: "9 × 3", value: 27 },
        { label: "7 × 4", value: 28 },
        { label: "6 × 5", value: 30 },
        { label: "8 × 4", value: 32 }
      ];
    }
    var slots = [], cards = [];
    var sorted = chosen.map(function (x) { return x.value; }).sort(function (x, y) { return x - y; });
    for (var j = 0; j < sorted.length; j++) {
      slots.push({ label: String(j + 1), expected: sorted[j] });
    }
    for (var c = 0; c < chosen.length; c++) {
      cards.push({ label: chosen[c].label, value: chosen[c].value });
    }
    var minV = sorted[0], maxV = sorted[sorted.length - 1];
    var winEnd = Math.min(100, maxV + 1);
    var winStart = Math.max(0, winEnd - 9);
    if (winStart > minV) winStart = minV;
    if (winStart + 9 < maxV) winStart = maxV - 9;
    var steps = [
      "Посчитай каждый пример.",
      "Сравни ответы: от меньшего к большему.",
      "По порядку: " + sorted.join(", ") + "."
    ];
    return seqInst(rng, {
      prompt: "Расставь примеры по возрастанию ответов.",
      skin: "train",
      hint: makeHint("Посчитай каждый пример и встань на числовой прямой.", steps),
      visual: w1(0, 100, 1, winStart, winStart + 9, sorted, []),
      slots: slots,
      cards: cards
    });
  }

  // г-23: всё, что равно 36 (multi)
  function genD23(rng) {
    var targets = [8, 12, 16, 18, 24, 28, 36, 48, 54];
    var target = pick(targets, rng);
    var all = [];
    for (var a = 2; a <= 9; a++) {
      for (var b = 2; b <= 9; b++) all.push({ a: a, b: b, label: a + " × " + b, value: a * b });
    }
    var seenLab = {};
    var correct = [];
    var wrong = [];
    for (var i = 0; i < all.length; i++) {
      var it = all[i];
      if (seenLab[it.label]) continue;
      seenLab[it.label] = true;
      if (it.value === target) correct.push({ label: it.label, correct: true, a: it.a, b: it.b });
      else wrong.push({ label: it.label, correct: false, a: it.a, b: it.b });
    }
    var items = correct.slice();
    var wrongSh = shuffle(wrong, rng);
    for (var w = 0; w < wrongSh.length && items.length < 5; w++) items.push(wrongSh[w]);
    var steps = [];
    for (var ci = 0; ci < correct.length && ci < 3; ci++) {
      steps.push(correct[ci].label + " = " + target + " — верно.");
    }
    var wr0 = wrongSh[0];
    if (wr0) steps.push(wr0.label + " = " + wr0.value + " — не " + target + ".");
    while (steps.length < 3) steps.push("Проверь каждый пример.");
    return multiChoice(rng, {
      prompt: "Отметь все примеры с ответом " + target + ".",
      skin: "bubbles",
      hint: makeHint("Проверь каждый пример.", steps),
      visual: w5p([], [])
    }, items);
  }

  // г-24: история с фермы (3 отдельные задачи)
  function genD24(rng) {
    var stories = [
      { a: 8, b: 7, prompt: "8 грядок по 7 морковок. Сколько морковок?" },
      { a: 9, b: 6, prompt: "9 коробок по 6 яиц. Сколько яиц?" },
      { a: 7, b: 3, prompt: "7 дней по 3 ведра воды. Сколько вёдер воды?" }
    ];
    var s = pick(stories, rng);
    var ans = s.a * s.b;
    return numericChoice(rng, {
      prompt: s.prompt,
      skin: "feeding",
      hint: makeHint("По сколько в одном? Сколько раз?", [
        "По " + s.b + " повторяем " + s.a + " раз.",
        "Считай по " + s.b + ": " + listNums(s.b, ans, s.b) + ".",
        s.a + " × " + s.b + " = " + ans + "."
      ]),
      visual: w6eq(s.a, s.b, Math.min(s.a, 8)),
      correct: ans,
      candidates: [s.a + s.b, ans - 1, ans + 1, ans - s.a, ans + s.a, ans - s.b, ans + s.b],
      count: 4, min: 1, max: 100
    });
  }

  // г-25: итоговый круг
  function genD25(rng) {
    var examples = [
      { a: 9, b: 7 },
      { a: 8, b: 4 },
      { a: 6, b: 8 },
      { a: 7, b: 6 },
      { a: 9, b: 9 }
    ];
    var ex = pick(examples, rng);
    var ans = ex.a * ex.b;
    var strategyStep;
    if (ex.a === 9) {
      strategyStep = "10 × " + ex.b + " = " + (10 * ex.b) + ", вычти " + ex.b + " — " + ans + ".";
    } else if (ex.a === 8) {
      strategyStep = "4 × " + ex.b + " = " + (4 * ex.b) + ", удвой — " + ans + ".";
    } else if (ex.a === 7) {
      strategyStep = "5 × " + ex.b + " = " + (5 * ex.b) + ", 2 × " + ex.b + " = " + (2 * ex.b) + ", вместе — " + ans + ".";
    } else {
      strategyStep = "3 × " + ex.b + " = " + (3 * ex.b) + ", удвой — " + ans + ".";
    }
    return numericChoice(rng, {
      prompt: "Помоги Герасиму: " + ex.a + " × " + ex.b + " = ?",
      skin: "bubbles",
      hint: makeHint("Вспомни удобный способ для этого примера.", [
        strategyStep,
        "Можно проверить по таблице Пифагора.",
        ex.a + " × " + ex.b + " = " + ans + "."
      ]),
      visual: w5p([], []),
      correct: ans,
      candidates: [ans - 1, ans + 1, ans - ex.a, ans + ex.a, ans - ex.b, ans + ex.b, ex.a + ex.b],
      count: 3, min: 1, max: 100
    });
  }

  // ============================================================
  // Реестр 50 упражнений
  // ============================================================
  var META = [
    { id: "c-01", section: "c", number: 1, level: 1, title: "Цыплячьи лапки", subtopic: "Смысл умножения: равные группы по 2", mode: "choice", engine: "D", skin: "bubbles", widget: "W6", gen: genC01 },
    { id: "c-02", section: "c", number: 2, level: 1, title: "Корзинки с яйцами", subtopic: "Смысл умножения: равные группы по 5", mode: "pairs", engine: "A", skin: "pairs", widget: "W6", gen: genC02 },
    { id: "c-03", section: "c", number: 3, level: 1, title: "Грядки по десять", subtopic: "Равные группы по 10, счёт десятками", mode: "choice", engine: "D", skin: "garden", widget: "W6", gen: genC03 },
    { id: "c-04", section: "c", number: 4, level: 2, title: "Замени сложение умножением", subtopic: "От сложения к умножению", mode: "choice", engine: "A", skin: "choice", widget: "W6", gen: genC04 },
    { id: "c-05", section: "c", number: 5, level: 2, title: "Замени умножение сложением", subtopic: "От умножения к сложению", mode: "choice", engine: "A", skin: "choice", widget: "W6", gen: genC05 },
    { id: "c-06", section: "c", number: 6, level: 2, title: "Поровну или нет?", subtopic: "Равные и неравные группы", mode: "multi", engine: "A", skin: "bubbles", widget: null, gen: genC06 },
    { id: "c-07", section: "c", number: 7, level: 2, title: "Где «по сколько», а где «сколько раз»?", subtopic: "Смысл множителей", mode: "choice", engine: "A", skin: "choice", widget: "W6", gen: genC07 },
    { id: "c-08", section: "c", number: 8, level: 2, title: "Прыжки по двойкам", subtopic: "Счёт двойками", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genC08 },
    { id: "c-09", section: "c", number: 9, level: 2, title: "Прыжки по пятёркам", subtopic: "Счёт пятёрками", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genC09 },
    { id: "c-10", section: "c", number: 10, level: 2, title: "Прыжки по десяткам", subtopic: "Счёт десятками", mode: "choice", engine: "D", skin: "choice", widget: "W6", gen: genC10 },
    { id: "c-11", section: "c", number: 11, level: 2, title: "Поезд двоек (продолжи ряд)", subtopic: "Счёт двойками/пятёрками/десятками", mode: "sequence", engine: "C", skin: "train", widget: "W1", gen: genC11 },
    { id: "c-12", section: "c", number: 12, level: 3, title: "Пары носков", subtopic: "Умножение на 2 через пары", mode: "choice", engine: "A", skin: "choice", widget: "W6", gen: genC12 },
    { id: "c-13", section: "c", number: 13, level: 3, title: "Пять досок в секции", subtopic: "Умножение на 5", mode: "choice", engine: "A", skin: "choice", widget: "W6", gen: genC13 },
    { id: "c-14", section: "c", number: 14, level: 3, title: "Десятки в магазине", subtopic: "Умножение на 10", mode: "choice", engine: "D", skin: "choice", widget: "W6", gen: genC14 },
    { id: "c-15", section: "c", number: 15, level: 3, title: "Двойники-домино", subtopic: "Удвоение (2 × n)", mode: "choice", engine: "D", skin: "choice", widget: "W6", strategy: "doubling", gen: genC15 },
    { id: "c-16", section: "c", number: 16, level: 4, title: "Удвой дважды — вот и ×4", subtopic: "Удвоение (×4 через ×2)", mode: "choice", engine: "D", skin: "garden", widget: "W6", strategy: "double_twice", gen: genC16 },
    { id: "c-17", section: "c", number: 17, level: 4, title: "Переставим — не изменится", subtopic: "Переместительное свойство", mode: "pairs", engine: "A", skin: "pairs", widget: "W6", gen: genC17 },
    { id: "c-18", section: "c", number: 18, level: 4, title: "Прямоугольник из клеток", subtopic: "Массив / прямоугольник", mode: "choice", engine: "D", skin: "garden", widget: "W6", gen: genC18 },
    { id: "c-19", section: "c", number: 19, level: 4, title: "Два способа считать массив", subtopic: "Массив, два умножения", mode: "multi", engine: "A", skin: "bubbles", widget: "W6", gen: genC19 },
    { id: "c-20", section: "c", number: 20, level: 4, title: "Квадратная грядка", subtopic: "Квадраты чисел", mode: "choice", engine: "D", skin: "garden", widget: "W6", gen: genC20 },
    { id: "c-21", section: "c", number: 21, level: 4, title: "Пропущенный множитель", subtopic: "Неизвестный множитель", mode: "choice", engine: "D", skin: "choice", widget: "W4", gen: genC21 },
    { id: "c-22", section: "c", number: 22, level: 4, title: "Сравни произведения", subtopic: "Сравнение произведений", mode: "choice", engine: "A", skin: "choice", widget: "W1", gen: genC22 },
    { id: "c-23", section: "c", number: 23, level: 4, title: "Ушки кроликов", subtopic: "Простая задача в одно действие (×2)", mode: "choice", engine: "D", skin: "choice", widget: "W6", gen: genC23 },
    { id: "c-24", section: "c", number: 24, level: 4, title: "Пакетики корма", subtopic: "Задача в одно действие (×5, ×10)", mode: "choice", engine: "D", skin: "feeding", widget: "W6", gen: genC24 },
    { id: "c-25", section: "c", number: 25, level: 5, title: "Всё, что равно числу", subtopic: "Выбор всех верных (таблица до 6)", mode: "multi", engine: "A", skin: "bubbles", widget: "W6", gen: genC25 },

    { id: "d-01", section: "d", number: 1, level: 1, title: "Столбик на 2: пузырьки", subtopic: "×2, прямой пример", mode: "choice", engine: "B", skin: "bubbles", widget: "W1", gen: genD01 },
    { id: "d-02", section: "d", number: 2, level: 1, title: "Столбик на 5: пятёрки", subtopic: "×5, прямой пример", mode: "choice", engine: "B", skin: "bubbles", widget: "W1", gen: genD02 },
    { id: "d-03", section: "d", number: 3, level: 1, title: "Столбик на 10", subtopic: "×10, прямой пример", mode: "choice", engine: "B", skin: "bubbles", widget: "W1", gen: genD03 },
    { id: "d-04", section: "d", number: 4, level: 1, title: "Путаница 2–5–10", subtopic: "×2, ×5, ×10 вперемешку", mode: "choice", engine: "B", skin: "bubbles", widget: "W1", gen: genD04 },
    { id: "d-05", section: "d", number: 5, level: 2, title: "Столбик на 4 через удвоение", subtopic: "×4, прямой пример (стратегия)", mode: "choice", engine: "D", skin: "garden", widget: "W6", strategy: "double_twice", gen: genD05 },
    { id: "d-06", section: "d", number: 6, level: 2, title: "Найди пару: ×4", subtopic: "×4, пары «пример-ответ»", mode: "pairs", engine: "A", skin: "pairs", widget: "W1", gen: genD06 },
    { id: "d-07", section: "d", number: 7, level: 2, title: "Столбик на 3", subtopic: "×3, прямой пример", mode: "choice", engine: "B", skin: "bubbles", widget: "W1", gen: genD07 },
    { id: "d-08", section: "d", number: 8, level: 2, title: "Окошко в столбике на 3", subtopic: "×3, пропущенный множитель", mode: "choice", engine: "D", skin: "choice", widget: "W4", gen: genD08 },
    { id: "d-09", section: "d", number: 9, level: 3, title: "Столбик на 6 через 3", subtopic: "×6, прямой пример (стратегия)", mode: "choice", engine: "D", skin: "garden", widget: "W6", strategy: "double_from_3", gen: genD09 },
    { id: "d-10", section: "d", number: 10, level: 3, title: "История про 6 уток", subtopic: "×6, задача-история", mode: "choice", engine: "D", skin: "feeding", widget: "W6", gen: genD10 },
    { id: "d-11", section: "d", number: 11, level: 3, title: "Столбик на 9 через десяток", subtopic: "×9, прямой пример (стратегия)", mode: "choice", engine: "B", skin: "bubbles", widget: "W1", strategy: "ten_minus_n", gen: genD11 },
    { id: "d-12", section: "d", number: 12, level: 3, title: "Найди ошибку в столбике на 9", subtopic: "×9, «найди ошибку»", mode: "multi", engine: "A", skin: "board", widget: "W1", gen: genD12 },
    { id: "d-13", section: "d", number: 13, level: 4, title: "Столбик на 7", subtopic: "×7, прямой пример", mode: "choice", engine: "D", skin: "choice", widget: "W6", strategy: "five_plus_two", gen: genD13 },
    { id: "d-14", section: "d", number: 14, level: 4, title: "Сравни с семёркой", subtopic: "×7, сравнение", mode: "choice", engine: "A", skin: "choice", widget: "W1", gen: genD14 },
    { id: "d-15", section: "d", number: 15, level: 4, title: "Столбик на 8 через 4", subtopic: "×8, прямой пример (стратегия)", mode: "choice", engine: "D", skin: "garden", widget: "W6", strategy: "double_twice", gen: genD15 },
    { id: "d-16", section: "d", number: 16, level: 4, title: "Окошко в столбике на 8", subtopic: "×8, пропущенный множитель", mode: "choice", engine: "D", skin: "choice", widget: "W4", gen: genD16 },
    { id: "d-17", section: "d", number: 17, level: 4, title: "Строка таблицы Пифагора", subtopic: "Таблица Пифагора", mode: "sequence", engine: "C", skin: "table", widget: "W5", gen: genD17 },
    { id: "d-18", section: "d", number: 18, level: 4, title: "Найди клетку по ответу", subtopic: "Таблица Пифагора", mode: "multi", engine: "A", skin: "board", widget: "W5", gen: genD18 },
    { id: "d-19", section: "d", number: 19, level: 4, title: "Диагональ квадратов", subtopic: "Квадраты чисел", mode: "sequence", engine: "C", skin: "table", widget: "W5", gen: genD19 },
    { id: "d-20", section: "d", number: 20, level: 4, title: "Пары по всем столбикам", subtopic: "Пары «пример-ответ», смешанные", mode: "pairs", engine: "A", skin: "pairs", widget: "W5", gen: genD20 },
    { id: "d-21", section: "d", number: 21, level: 4, title: "Лесенка на 6", subtopic: "Цепочка", mode: "sequence", engine: "C", skin: "train", widget: "W1", gen: genD21 },
    { id: "d-22", section: "d", number: 22, level: 4, title: "Расставь по порядку", subtopic: "Порядок", mode: "sequence", engine: "C", skin: "train", widget: "W1", gen: genD22 },
    { id: "d-23", section: "d", number: 23, level: 5, title: "Всё, что равно числу", subtopic: "Выбор всех верных", mode: "multi", engine: "A", skin: "bubbles", widget: "W5", gen: genD23 },
    { id: "d-24", section: "d", number: 24, level: 5, title: "История с фермы", subtopic: "Задача-история, смешанная", mode: "choice", engine: "D", skin: "feeding", widget: "W6", gen: genD24 },
    { id: "d-25", section: "d", number: 25, level: 5, title: "Помоги Герасиму: итоговый круг", subtopic: "Смешанный набор, прямой пример", mode: "choice", engine: "A", skin: "bubbles", widget: "W5", gen: genD25 }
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

  C.multExercises = exercises;
  C.multById = byId;

  if (typeof C.registerExercises === "function") {
    C.registerExercises(exercises);
  }
})(window.Ferma = window.Ferma || {});
