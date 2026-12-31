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
    return rangeArr(from, to, step).join(", ");
  }

  function makeHint(after2, steps) {
    return { after2: String(after2), steps: steps.slice() };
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

  function w1Tens(markers) {
    var mk = [];
    var arr = markers || [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] % 10 === 0 && arr[i] >= 0 && arr[i] <= 100) mk.push(arr[i]);
    }
    return w1(0, 100, 10, 0, 100, mk, []);
  }

  function w1Range(lo, hi, markers) {
    var left = Math.min(lo, hi);
    var right = Math.max(lo, hi);
    if (left < 0) left = 0;
    if (right > 100) right = 100;
    var span = right - left;
    var start;
    if (span <= 9) start = left - Math.floor((9 - span) / 2);
    else start = left;
    if (start < 0) start = 0;
    if (start > 91) start = 91;
    if (start + 9 < right) start = right - 9;
    var end = start + 9;
    if (end > 100) { end = 100; start = 91; }
    var mk = [];
    var arr = markers || [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] >= start && arr[i] <= end) mk.push(arr[i]);
    }
    return w1(0, 100, 1, start, end, mk, []);
  }

  function w1Step(a) {
    var max = 10 * a;
    if (max > 100) max = 100;
    var end = max;
    return w1(0, end, a, 0, end, [0], []);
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

  function w5sq(highlight, missing) {
    return { widget: "W5", data: { missing: missing || [], highlight: highlight || [] } };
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

  function w7(items) {
    return { widget: "W7", data: { items: items || [] } };
  }

  function cellOf(n) {
    n = clampInt(n, 1, 100);
    return { row: Math.floor((n - 1) / 10), col: (n - 1) % 10 };
  }

  // ---------- сборка вариантов ----------
  function buildNumericChoice(rng, spec, correct, candidates, count, min, max) {
    min = min === undefined ? 1 : min;
    max = max === undefined ? 100 : max;
    var used = {};
    used[correct] = true;
    var vals = [correct];
    for (var i = 0; i < candidates.length && vals.length < count; i++) {
      var v = candidates[i];
      if (typeof v !== "number" || !isFinite(v) || Math.floor(v) !== v) continue;
      if (v < min || v > max) continue;
      if (used[v]) continue;
      used[v] = true;
      vals.push(v);
    }
    if (vals.length < count) {
      var fill = [1, -1, 2, -2, 3, -3, 10, -10, 20, -20, 5, -5];
      for (i = 0; i < fill.length && vals.length < count; i++) {
        var fv = correct + fill[i];
        if (fv < min || fv > max) continue;
        if (used[fv]) continue;
        used[fv] = true;
        vals.push(fv);
      }
    }
    if (vals.length < count) {
      throw new Error("buildNumericChoice: не хватает вариантов для ответа " + correct);
    }
    var mixed = shuffle(vals, rng);
    var options = [], answerId = null;
    for (i = 0; i < mixed.length; i++) {
      var id = "o" + (i + 1);
      options.push({ id: id, label: String(mixed[i]) });
      if (mixed[i] === correct) answerId = id;
    }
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

  function buildLabelChoice(rng, spec, labels, correctLabel) {
    var seen = {}, i;
    for (i = 0; i < labels.length; i++) {
      if (seen[labels[i]]) throw new Error("buildLabelChoice: повтор подписи " + labels[i]);
      seen[labels[i]] = true;
    }
    if (!seen[correctLabel]) throw new Error("buildLabelChoice: нет верной подписи");
    var mixed = shuffle(labels, rng);
    var options = [], answerId = null;
    for (i = 0; i < mixed.length; i++) {
      var id = "o" + (i + 1);
      options.push({ id: id, label: mixed[i] });
      if (mixed[i] === correctLabel) answerId = id;
    }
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

  function signChoice(rng, spec, sign) {
    return buildLabelChoice(rng, spec, [">", "<", "="], sign);
  }

  // ---------- общие сюжеты фермы (10 сцен из R4 4.3) ----------
  var SCENES = [
    { id: "pond", place: "На пруду", was: "плавали", came: "Приплыли", left: "Уплыли", inPlace: "На пруду", noun: ["утка", "утки", "уток"] },
    { id: "coop", place: "В курятнике", was: "было", came: "Прибежали", left: "Убежали", inPlace: "В курятнике", noun: ["курица", "курицы", "куриц"] },
    { id: "cowshed", place: "В коровнике", was: "было", came: "Пришли", left: "Ушли", inPlace: "В коровнике", noun: ["корова", "коровы", "коров"] },
    { id: "sheepfold", place: "В загоне", was: "было", came: "Пришли", left: "Убежали", inPlace: "В загоне", noun: ["овца", "овцы", "овец"] },
    { id: "stable", place: "В конюшне", was: "было", came: "Прибежали", left: "Убежали", inPlace: "В конюшне", noun: ["лошадь", "лошади", "лошадей"] },
    { id: "apiary", place: "На пасеке", was: "было", came: "Появились", left: "Увезли", inPlace: "На пасеке", noun: ["улей", "улья", "ульев"] },
    { id: "garden", place: "В огороде", was: "росло", came: "Выросли", left: "Выкопали", inPlace: "В огороде", noun: ["морковка", "морковки", "морковок"] },
    { id: "orchard", place: "В саду", was: "росло", came: "Выросли", left: "Собрали", inPlace: "В саду", noun: ["яблоко", "яблока", "яблок"] },
    { id: "ambarn", place: "В амбаре", was: "было", came: "Привезли", left: "Увезли", inPlace: "В амбаре", noun: ["мешок", "мешка", "мешков"] },
    { id: "garage", place: "В сарае", was: "лежало", came: "Принесли", left: "Унесли", inPlace: "В сарае", noun: ["деталь", "детали", "деталей"] }
  ];

  function sceneNoun(scene, n) {
    return plural(n, scene.noun[0], scene.noun[1], scene.noun[2]);
  }

  function sceneAddPrompt(scene, a, b) {
    return scene.place + " " + scene.was + " " + a + " " + sceneNoun(scene, a) + ". " +
      scene.came + " ещё " + b + ". Сколько стало?";
  }

  function sceneSubPrompt(scene, a, b) {
    return scene.place + " " + scene.was + " " + a + " " + sceneNoun(scene, a) + ". " +
      scene.left + " " + b + ". Сколько осталось?";
  }

  function sceneSub2Prompt(scene, a, b, c) {
    return scene.place + " " + scene.was + " " + a + " " + sceneNoun(scene, a) + ". " +
      scene.left + " " + b + ", потом ещё " + c + ". Сколько осталось?";
  }

  // ---------- вспомогательные формулы ----------
  function isRoundTen(n) {
    return n > 0 && n % 10 === 0;
  }

  function noCrossPlus(x, y) {
    return x + y <= 99 && ((x % 10) + (y % 10)) <= 9;
  }

  function noCrossMinus(x, y) {
    return y > 0 && y < x && (x % 10) >= (y % 10);
  }

  function stepValue(x, op, y) {
    if (op === "+") {
      var s = x + y;
      if (s > 100) return null;
      return s;
    }
    if (op === "-" || op === "−") {
      if (y >= x) return null;
      return x - y;
    }
    return null;
  }

  function stepCrosses(x, op, y) {
    if (op === "+") return ((x % 10) + (y % 10)) > 9;
    return (x % 10) < (y % 10);
  }

  function roundTenUp(n) {
    return (Math.floor(n / 10) + 1) * 10;
  }

  function formsB(v) {
    var out = [], seen = {}, a, b, i;
    function push(s) { if (!seen[s]) { seen[s] = true; out.push(s); } }
    if (v >= 1 && v <= 20) {
      for (b = 2; b <= 9; b++) {
        a = v - b;
        if (a >= 2 && a <= 19) push(a + " + " + b);
        a = v + b;
        if (a <= 20) push(a + " − " + b);
      }
    }
    if (v >= 10 && v <= 100 && v % 10 === 0) {
      for (a = 10; a <= v - 10; a += 10) push(a + " + " + (v - a));
      for (b = 10; b <= 90; b += 10) {
        a = v + b;
        if (a <= 100) push(a + " − " + b);
      }
    }
    // детерминированная случайность не нужна: список кандидатов
    return out;
  }

  function formsE(v, level) {
    var out = [], seen = {};
    function push(s) { if (!seen[s]) { seen[s] = true; out.push(s); } }
    var t, x, u, y, t1, u1, t2, u2;
    var tv = Math.floor(v / 10), uv = v % 10;
    if (level <= 2) {
      if (v % 10 !== 0) return out;
      for (t = 10; t <= v - 10; t += 10) push(t + " + " + (v - t));
      for (t = 10; t <= 90; t += 10) {
        x = v + t;
        if (x <= 100) push(x + " − " + t);
      }
      return out;
    }
    for (t = 10; t <= 90; t += 10) {
      x = v - t;
      if (x >= 10 && x <= 99) push(x + " + " + t);
    }
    for (t = 10; t <= 90; t += 10) {
      x = v + t;
      if (x <= 100) push(x + " − " + t);
    }
    for (u = 2; u <= 9; u++) {
      x = v - u;
      if (x >= 10) {
        var carry = ((x % 10) + u) > 9;
        if (level >= 4 || !carry) push(x + " + " + u);
      }
    }
    for (u = 2; u <= 9; u++) {
      x = v + u;
      if (x <= 100) {
        var borrow = (x % 10) < u;
        if (level >= 4 || !borrow) push(x + " − " + u);
      }
    }
    if (level >= 4) {
      for (x = 10; x <= 99; x++) {
        y = v - x;
        if (y >= 10 && y <= 99 && x <= y) push(x + " + " + y);
      }
      for (y = 10; y <= 99; y++) {
        x = v + y;
        if (x <= 100) push(x + " − " + y);
      }
    } else {
      if (tv >= 2) {
        for (t1 = 1; t1 < tv; t1++) {
          t2 = tv - t1;
          if (uv === 0) {
            push((t1 * 10) + " + " + (t2 * 10));
          } else {
            for (u1 = 1; u1 < uv; u1++) {
              push((t1 * 10 + u1) + " + " + (t2 * 10 + (uv - u1)));
            }
          }
        }
      }
      for (y = 10; y <= 99; y++) {
        x = v + y;
        if (x <= 100 && (x % 10) >= (y % 10) && ((x % 10) - (y % 10)) === uv) {
          push(x + " − " + y);
        }
      }
    }
    return out;
  }

  function firstNumOf(expr) {
    var m = String(expr).match(/^(\d+)/);
    return m ? parseInt(m[1], 10) : NaN;
  }

  function signOf(a, b) {
    if (a > b) return 1;
    if (a < b) return -1;
    return 0;
  }

  function signLabel(s) {
    return s > 0 ? ">" : (s < 0 ? "<" : "=");
  }

  function evalForm(expr) {
    var s = String(expr);
    var m = s.match(/^(\d+)\s*\+\s*(\d+)$/);
    if (m) return parseInt(m[1], 10) + parseInt(m[2], 10);
    m = s.match(/^(\d+)\s*−\s*(\d+)$/);
    if (m) return parseInt(m[1], 10) - parseInt(m[2], 10);
    return NaN;
  }

  // ============================================================
  // Раздел «д» (e) — устный счёт до 100: 25 упражнений e-01…e-25
  // ============================================================

  // e-01: десятки и единицы
  function genE01(rng) {
    var n, t, u, tries = 0;
    do {
      n = randInt(rng, 21, 99);
      t = Math.floor(n / 10);
      u = n % 10;
      tries++;
    } while ((u === 0 || t === u) && tries < 300);
    if (u === 0 || t === u) { n = 47; t = 4; u = 7; }
    var correct = t + " дес. " + u + " ед.";
    var labels = [
      correct,
      u + " дес. " + t + " ед.",
      t + " дес. 0 ед.",
      "0 дес. " + u + " ед."
    ];
    return buildLabelChoice(rng, {
      prompt: "Сколько десятков и единиц в числе " + n + "?",
      skin: "bubbles",
      hint: makeHint("Первая цифра — десятки, вторая — единицы.", [
        "В числе " + n + " " + t + " " + plural(t, "десяток", "десятка", "десятков") + ".",
        "И ещё " + u + " " + plural(u, "единица", "единицы", "единиц") + ".",
        "Ответ: " + correct + "."
      ]),
      visual: w5sq([cellOf(n)], [])
    }, labels, correct);
  }

  // e-02: круглые десятки: сложение
  function genE02(rng) {
    var a, b, tries = 0;
    do {
      a = randInt(rng, 1, 9) * 10;
      b = randInt(rng, 1, 9) * 10;
      tries++;
    } while (a + b > 100 && tries < 300);
    if (a + b > 100) { a = 30; b = 40; }
    var ans = a + b;
    return buildNumericChoice(rng, {
      prompt: "К " + a + " прибавить " + b + ". Сколько получится?",
      skin: "bubbles",
      hint: makeHint("Складывай десятки, как единицы.", [
        (a / 10) + " дес. + " + (b / 10) + " дес. = " + (ans / 10) + " дес.",
        "Один десяток снова пишем с нулём.",
        a + " + " + b + " = " + ans + "."
      ]),
      visual: w1Tens([a, b])
    }, ans, [a / 10 + b / 10, ans + 10, ans - 10, ans + 1, ans - 1], 3, 1, 100);
  }

  // e-03: круглые десятки: вычитание
  function genE03(rng) {
    var a, b, tries = 0;
    do {
      a = randInt(rng, 2, 9) * 10;
      b = randInt(rng, 1, 8) * 10;
      tries++;
    } while ((a <= b || a - b < 10) && tries < 300);
    if (a <= b || a - b < 10) { a = 80; b = 30; }
    var ans = a - b;
    return buildNumericChoice(rng, {
      prompt: "От " + a + " отнять " + b + ". Сколько останется?",
      skin: "bubbles",
      hint: makeHint("Вычитай десятки, как единицы.", [
        (a / 10) + " дес. − " + (b / 10) + " дес. = " + (ans / 10) + " дес.",
        "Ноль не теряем: это десятки.",
        a + " − " + b + " = " + ans + "."
      ]),
      visual: w1Tens([a, b])
    }, ans, [a / 10 - b / 10, ans + 10, ans - 10, ans + 1, ans - 1], 3, 1, 100);
  }

  // e-04: шаг на десяток ±10
  function genE04(rng) {
    var dir = rng() < 0.5 ? 1 : -1;
    var a = dir > 0 ? randInt(rng, 11, 90) : randInt(rng, 21, 98);
    var ans = a + dir * 10;
    var sign = dir > 0 ? "+" : "−";
    var primary = dir > 0
      ? [a + 1, ans + 1, ans - 1, ans + 10, ans - 10, a - 10]
      : [a - (a % 10), ans + 1, ans - 1, ans + 10, ans - 10, a + 10];
    return buildNumericChoice(rng, {
      prompt: a + " " + sign + " 10. Какое число получится?",
      skin: "road",
      hint: makeHint("Меняются только десятки, единицы прежние.", [
        "Это шаг на один десяток " + (dir > 0 ? "вверх" : "вниз") + ".",
        "Единицы числа " + a + " остаются " + (a % 10) + ".",
        a + " " + sign + " 10 = " + ans + "."
      ]),
      visual: w5sq([cellOf(a)], [])
    }, ans, primary.concat([ans + 2, ans - 2]), 3, 1, 100);
  }

  // e-05: круглый десяток к двузначному
  function genE05(rng) {
    var dir = rng() < 0.5 ? 1 : -1;
    var a, b, ans, tries = 0;
    do {
      a = randInt(rng, 11, 99);
      b = randInt(rng, 1, 6) * 10;
      ans = a + dir * b;
      tries++;
    } while ((ans < 10 || ans > 100) && tries < 300);
    if (ans < 10 || ans > 100) { dir = 1; a = 38; b = 20; ans = 58; }
    var sign = dir > 0 ? "+" : "−";
    var dropUnits = ans - (a % 10);
    var primary = [dropUnits, ans + 10, ans - 10, ans + 1, ans - 1];
    return buildNumericChoice(rng, {
      prompt: dir > 0
        ? "К " + a + " прибавить " + b + ". Сколько получится?"
        : "От " + a + " отнять " + b + ". Сколько останется?",
      skin: "choice",
      hint: makeHint("Единицы не меняются, только десятки.", [
        "В числе " + a + " " + (a % 10) + " " + plural(a % 10, "единица", "единицы", "единиц") + ".",
        (Math.floor(a / 10) + " дес. " + (dir > 0 ? "+" : "−") + " " + (b / 10) + " дес."),
        a + " " + sign + " " + b + " = " + ans + "."
      ]),
      visual: w5sq([cellOf(a)], [])
    }, ans, primary.concat([ans + 2, ans - 2]), 3, 1, 100);
  }

  // e-06: плюс единицы без перехода
  function genE06(rng) {
    var a, b, tries = 0;
    do {
      var t = randInt(rng, 1, 9);
      var u = randInt(rng, 0, 8);
      a = t * 10 + u;
      b = randInt(rng, 1, 9 - u);
      tries++;
    } while ((a < 10 || a > 94) && tries < 300);
    if (a < 10 || a > 94) { a = 34; b = 5; }
    var ans = a + b;
    var u2 = a % 10;
    var t2 = Math.floor(a / 10);
    var wrongPlace = (t2 + b) * 10 + u2;
    return buildNumericChoice(rng, {
      prompt: "К " + a + " прибавить " + b + ". Сколько станет?",
      skin: "garden",
      hint: makeHint("Единицы прибавляем к единицам.", [
        u2 + " + " + b + " = " + (u2 + b) + ".",
        "Десятки не трогаем: их " + t2 + ".",
        a + " + " + b + " = " + ans + "."
      ]),
      visual: w1Range(a, ans, [a])
    }, ans, [wrongPlace, ans + 1, ans - 1, ans + 10, ans - 10], 3, 1, 100);
  }

  // e-07: минус единицы без перехода
  function genE07(rng) {
    var a, u, b, ans, tries = 0;
    do {
      a = randInt(rng, 11, 99);
      u = a % 10;
      tries++;
    } while (u === 0 && tries < 300);
    if (u === 0) { a = 47; u = 7; }
    b = randInt(rng, 1, u);
    ans = a - b;
    var dropUnits = a - u;
    return buildNumericChoice(rng, {
      prompt: "От " + a + " отнять " + b + ". Сколько останется?",
      skin: "garden",
      hint: makeHint("Из единиц вычитаем единицы.", [
        u + " − " + b + " = " + (u - b) + ".",
        "Десятки остаются: " + Math.floor(a / 10) + ".",
        a + " − " + b + " = " + ans + "."
      ]),
      visual: w1Range(ans, a, [a])
    }, ans, [dropUnits, ans + 1, ans - 1, ans + 10, ans - 10], 3, 1, 100);
  }

  // e-08: плюс единицы через десяток
  function genE08(rng) {
    var a, b, ans, tries = 0;
    do {
      a = randInt(rng, 12, 92);
      b = randInt(rng, 2, 9);
      ans = a + b;
      tries++;
    } while (!((a % 10) + b >= 10 && ans <= 100 && ans >= 20) && tries < 500);
    if (!((a % 10) + b >= 10 && ans <= 100 && ans >= 20)) { a = 36; b = 7; ans = 43; }
    var u = a % 10;
    return buildNumericChoice(rng, {
      prompt: a + " + " + b + " = ?",
      skin: "road",
      hint: makeHint("Дополни до круглого десятка.", [
        "Сколько не хватает к " + a + " до " + roundTenUp(a) + "? Это " + (10 - u) + ".",
        "От " + b + " останется ещё " + (b - (10 - u)) + ".",
        roundTenUp(a) + " + " + (b - (10 - u)) + " = " + ans + "."
      ]),
      visual: w1Range(a, ans, [a])
    }, ans, [ans - 10, ans + 1, ans - 1, ans + 10], 4, 1, 100);
  }

  // e-09: минус единицы через десяток
  function genE09(rng) {
    var a, u, b, ans, tries = 0;
    do {
      a = randInt(rng, 12, 99);
      u = a % 10;
      tries++;
    } while ((u < 1 || u > 8) && tries < 300);
    if (u < 1 || u > 8) { a = 42; u = 2; }
    b = randInt(rng, u + 1, 9);
    ans = a - b;
    if (ans < 10) { a = 42; u = 2; b = 5; ans = 37; }
    var t = Math.floor(a / 10);
    var wrongBorrow = t * 10 + (b - u);
    return buildNumericChoice(rng, {
      prompt: a + " − " + b + " = ?",
      skin: "road",
      hint: makeHint("Спустись до круглого десятка.", [
        a + " − " + u + " = " + (a - u) + ".",
        "Осталось вычесть " + (b - u) + ": " + (a - u) + " − " + (b - u) + " = " + ans + ".",
        "Проверка: " + ans + " + " + b + " = " + a + "."
      ]),
      visual: w1Range(ans, a, [a])
    }, ans, [wrongBorrow, ans + 1, ans - 1, ans + 10, ans - 10], 4, 1, 100);
  }

  // e-10: двузначные без перехода: сложение
  function genE10(rng) {
    var a, b, ans, t1, u1, t2, u2, tries = 0;
    do {
      a = randInt(rng, 11, 88);
      b = randInt(rng, 11, 88);
      t1 = Math.floor(a / 10); u1 = a % 10;
      t2 = Math.floor(b / 10); u2 = b % 10;
      ans = a + b;
      tries++;
    } while (!(u1 + u2 <= 9 && t1 + t2 <= 9 && ans <= 99 && ans >= 22) && tries < 500);
    if (!(u1 + u2 <= 9 && t1 + t2 <= 9 && ans <= 99 && ans >= 22)) {
      a = 23; b = 45; t1 = 2; u1 = 3; t2 = 4; u2 = 5; ans = 68;
    }
    var dropUnits = (t1 + t2) * 10;
    return buildNumericChoice(rng, {
      prompt: a + " + " + b + " = ?",
      skin: "choice",
      hint: makeHint("Сложи десятки с десятками, единицы с единицами.", [
        t1 + "0 + " + t2 + "0 = " + (t1 + t2) + "0.",
        u1 + " + " + u2 + " = " + (u1 + u2) + ".",
        (t1 + t2) + "0 + " + (u1 + u2) + " = " + ans + "."
      ]),
      visual: w1Range(a, ans, [a])
    }, ans, [dropUnits, ans + 10, ans - 10, ans + 1, ans - 1], 4, 1, 100);
  }

  // e-11: двузначные без перехода: вычитание
  function genE11(rng) {
    var a, b, ans, t1, u1, t2, u2, tries = 0;
    do {
      a = randInt(rng, 22, 99);
      b = randInt(rng, 22, 99);
      t1 = Math.floor(a / 10); u1 = a % 10;
      t2 = Math.floor(b / 10); u2 = b % 10;
      ans = a - b;
      tries++;
    } while (!(u1 >= u2 && a > b && ans >= 10) && tries < 500);
    if (!(u1 >= u2 && a > b && ans >= 10)) {
      a = 68; b = 23; t1 = 6; u1 = 8; t2 = 2; u2 = 3; ans = 45;
    }
    var dropUnits = (t1 - t2) * 10;
    var tensOnly = a - t2 * 10;
    return buildNumericChoice(rng, {
      prompt: a + " − " + b + " = ?",
      skin: "choice",
      hint: makeHint("Вычти десятки и единицы по отдельности.", [
        t1 + "0 − " + t2 + "0 = " + (t1 - t2) + "0.",
        u1 + " − " + u2 + " = " + (u1 - u2) + ".",
        (t1 - t2) + "0 + " + (u1 - u2) + " = " + ans + "."
      ]),
      visual: w1Range(a, ans, [a])
    }, ans, [dropUnits, tensOnly, ans + 1, ans - 1, ans + 10, ans - 10], 4, 1, 100);
  }

  // e-12: двузначные с переходом: сложение
  function genE12(rng) {
    var a, b, ans, tries = 0;
    do {
      a = randInt(rng, 12, 88);
      b = randInt(rng, 12, 88);
      ans = a + b;
      tries++;
    } while (!((a % 10) > 0 && (b % 10) > 0 && (a % 10) + (b % 10) >= 10 && ans <= 100 && ans >= 30) && tries < 600);
    if (!((a % 10) > 0 && (b % 10) > 0 && (a % 10) + (b % 10) >= 10 && ans <= 100 && ans >= 30)) {
      a = 27; b = 38; ans = 65;
    }
    var u1 = a % 10, u2 = b % 10, t1 = Math.floor(a / 10), t2 = Math.floor(b / 10);
    return buildNumericChoice(rng, {
      prompt: a + " + " + b + " = ?",
      skin: "choice",
      hint: makeHint("Разложи числа на десятки и единицы.", [
        t1 + "0 + " + t2 + "0 = " + (t1 + t2) + "0.",
        u1 + " + " + u2 + " = " + (u1 + u2) + " — это 1 десяток и " + (u1 + u2 - 10) + ".",
        (t1 + t2) + "0 + 10 + " + (u1 + u2 - 10) + " = " + ans + "."
      ]),
      visual: w1Range(a, ans, [a])
    }, ans, [ans - 10, ans + 1, ans - 1, ans + 10], 4, 1, 100);
  }

  // e-13: двузначные с переходом: вычитание
  function genE13(rng) {
    var chosen = null;
    for (var i = 0; i < 1000 && !chosen; i++) {
      var a = randInt(rng, 30, 99);
      if ((a % 10) === 0) continue;
      if (a - 10 < 12) continue;
      var b = randInt(rng, 12, a - 10);
      if ((b % 10) <= (a % 10)) continue;
      var res = a - b;
      if (res < 12 || res > 79) continue;
      chosen = { a: a, b: b, ans: res };
    }
    if (!chosen) chosen = { a: 52, b: 24, ans: 28 };
    var a = chosen.a, b = chosen.b, ans = chosen.ans;
    var t2 = Math.floor(b / 10), u2 = b % 10;
    var tensOnly = a - t2 * 10;
    var addUnits = tensOnly + u2;
    var a2 = a - (a % 10);
    return buildNumericChoice(rng, {
      prompt: a + " − " + b + " = ?",
      skin: "choice",
      hint: makeHint("Вычти десятки, потом единицы.", [
        a + " − " + (t2 * 10) + " = " + tensOnly + ".",
        "Разменяй десяток: " + tensOnly + " − " + u2 + " = " + ans + ".",
        "Проверка: " + ans + " + " + b + " = " + a + "."
      ]),
      visual: w4(a, b)
    }, ans, [tensOnly, addUnits, ans + 1, ans - 1, ans + 10, ans - 10], 4, 1, 100);
  }

  // e-14: сколько не хватает до 10
  function genE14(rng) {
    var p = randInt(rng, 1, 9);
    var ans = 10 - p;
    return buildNumericChoice(rng, {
      prompt: p + " + ? = 10. Сколько не хватает?",
      skin: "bubbles",
      hint: makeHint("Посчитай пустые клеточки в рамке.", [
        "В рамке уже " + p + ".",
        "От " + p + " до 10 не хватает " + ans + ".",
        "Проверка: " + p + " + " + ans + " = 10."
      ]),
      visual: w2(p, 0, "apple", true)
    }, ans, [ans + 1, ans - 1, p, p + 1, p - 1, ans + 2, ans - 2], 3, 1, 100);
  }

  // e-15: сколько не хватает до круглого десятка
  function genE15(rng) {
    var a, tries = 0;
    do {
      a = randInt(rng, 11, 98);
      tries++;
    } while ((a % 10) === 0 && tries < 300);
    if ((a % 10) === 0) a = 36;
    var target = roundTenUp(a);
    if (target > 100) target = 100;
    var ans = target - a;
    return buildNumericChoice(rng, {
      prompt: a + " + ? = " + target + ". Сколько не хватает?",
      skin: "choice",
      hint: makeHint("Цель — следующий круглый десяток сверху.", [
        "Ближайший круглый десяток сверху — " + target + ".",
        (a % 10) + " + " + ans + " = 10.",
        "Проверка: " + a + " + " + ans + " = " + target + "."
      ]),
      visual: w4(target, a)
    }, ans, [ans + 1, ans - 1, 10 - ans, a % 10, ans + 2, ans - 2], 3, 1, 100);
  }

  // e-16: сколько не хватает до 100
  function genE16(rng) {
    var a = randInt(rng, 1, 9) * 10;
    var ans = 100 - a;
    return buildNumericChoice(rng, {
      prompt: a + " + ? = 100. Сколько не хватает?",
      skin: "choice",
      hint: makeHint("Десятками до 100.", [
        (a / 10) + " дес. + " + (ans / 10) + " дес. = 10 дес. = 100.",
        "Значит, не хватает " + (ans / 10) + " десятков.",
        "Ответ: " + ans + "."
      ]),
      visual: w4(100, a)
    }, ans, [ans / 10, ans + 10, ans - 10, ans + 1, ans - 1, ans + 2, ans - 2], 3, 1, 100);
  }

  // e-17: вычитание из круглого десятка
  function genE17(rng) {
    var a = randInt(rng, 2, 10) * 10;
    var b = randInt(rng, 2, 9);
    var ans = a - b;
    var wrongFromFive = a + b - 10;
    return buildNumericChoice(rng, {
      prompt: a + " − " + b + " = ?",
      skin: "choice",
      hint: makeHint("Разменяй один десяток на десять единиц.", [
        a + " — это " + (a - 10) + " и ещё 10.",
        "10 − " + b + " = " + (10 - b) + ".",
        (a - 10) + " + " + (10 - b) + " = " + ans + "."
      ]),
      visual: w4(a, b)
    }, ans, [wrongFromFive, ans + 1, ans - 1, ans + 10, ans - 10], 4, 1, 100);
  }

  // e-18: окошко (без перехода, уровень 3; канонический пример 36 + ? = 57 -> 21)
  function genE18(rng) {
    var canonical = [
      { kind: "winFirst", b: 23, c: 45, ans: 22 },
      { kind: "subMid", a: 58, c: 34, ans: 24 },
      { kind: "addMid", a: 36, c: 57, ans: 21 }
    ];
    var ex = null;
    var tries = 0;
    if (rng() < 0.3) {
      ex = pick(canonical, rng);
    } else {
      while (!ex && tries < 400) {
        tries++;
        var kind = pick(["winFirst", "subMid", "addMid"], rng);
        var a, b, c, ans, tb, ub, tx, ux;
        if (kind === "addMid") {
          a = randInt(rng, 12, 79);
          var ta = Math.floor(a / 10), ua = a % 10;
          if (ua === 0) continue;
          tx = randInt(rng, 1, 9 - ta);
          ux = randInt(rng, 0, 9 - ua);
          ans = tx * 10 + ux;
          c = a + ans;
          if (ans < 11 || ans > 99 || c > 100) continue;
          if (ans === a || ans === c) continue;
          ex = { kind: kind, a: a, c: c, ans: ans };
        } else if (kind === "winFirst") {
          b = randInt(rng, 12, 79);
          tb = Math.floor(b / 10); ub = b % 10;
          if (ub === 0) continue;
          tx = randInt(rng, 1, 9 - tb);
          ux = randInt(rng, 0, 9 - ub);
          ans = tx * 10 + ux;
          c = b + ans;
          if (ans < 11 || ans > 99 || c > 100) continue;
          if (ans === b || ans === c) continue;
          ex = { kind: kind, b: b, c: c, ans: ans };
        } else {
          a = randInt(rng, 22, 99);
          var ta2 = Math.floor(a / 10), ua2 = a % 10;
          if (ua2 === 0) continue;
          tx = randInt(rng, 1, ta2 - 1);
          ux = randInt(rng, 0, ua2);
          ans = tx * 10 + ux;
          c = a - ans;
          if (ans < 11 || c < 10) continue;
          if (ans === a || ans === c || c === a) continue;
          ex = { kind: kind, a: a, c: c, ans: ans };
        }
      }
    }
    if (!ex) ex = canonical[2];
    var prompt, known, whole, wrongOp;
    if (ex.kind === "winFirst") {
      prompt = "? + " + ex.b + " = " + ex.c + ". Какое число спряталось?";
      whole = ex.c; known = ex.b;
      wrongOp = ex.c + ex.b;
    } else if (ex.kind === "subMid") {
      prompt = ex.a + " − ? = " + ex.c + ". Какое число спряталось?";
      whole = ex.a; known = ex.c;
      wrongOp = ex.a + ex.c;
    } else {
      prompt = ex.a + " + ? = " + ex.c + ". Какое число спряталось?";
      whole = ex.c; known = ex.a;
      wrongOp = ex.c + ex.a;
    }
    var ans = ex.ans;
    return buildNumericChoice(rng, {
      prompt: prompt,
      skin: "choice",
      hint: makeHint("Целое — самое большое число; часть = целое минус другая часть.", [
        "Целое " + whole + ", известная часть " + known + ".",
        whole + " − " + known + " = " + ans + ".",
        "Проверка подстановкой даёт верное равенство."
      ]),
      visual: w4(whole, known)
    }, ans, [wrongOp, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2], 4, 1, 100);
  }

  // e-19: сравнение выражений
  function genE19(rng) {
    var v1 = randInt(rng, 22, 90);
    var v2 = v1;
    if (rng() >= 0.25) {
      var tries = 0;
      do {
        var d = randInt(rng, 1, 12);
        v2 = rng() < 0.5 ? v1 - d : v1 + d;
        tries++;
      } while ((v2 < 22 || v2 > 90 || v2 === v1) && tries < 100);
      if (v2 < 22 || v2 > 90) v2 = v1 > 50 ? v1 - 10 : v1 + 10;
    }
    var forms1 = formsE(v1, 4);
    var forms2 = formsE(v2, 4);
    var actual = signOf(v1, v2);
    var e1 = null, e2 = null, fallback = null;
    var preferMisleading = rng() < 2 / 3;
    for (var attempt = 0; attempt < 80; attempt++) {
      var a = pick(forms1, rng);
      var b = pick(forms2, rng);
      if (!a || !b || a === b) continue;
      if (!fallback) fallback = { e1: a, e2: b };
      var naive = signOf(firstNumOf(a), firstNumOf(b));
      if (!preferMisleading || naive !== actual) { e1 = a; e2 = b; break; }
    }
    if (!e1) {
      if (fallback) { e1 = fallback.e1; e2 = fallback.e2; }
      else {
        // детерминированный запасной вариант
        e1 = "36 + 20"; e2 = "60 − 4";
        v1 = 56; v2 = 56; actual = 0;
      }
    }
    var sign = signLabel(actual);
    return buildLabelChoice(rng, {
      prompt: "Сравни: " + e1 + " и " + e2 + ". Какой знак?",
      skin: "choice",
      hint: makeHint("Сначала посчитай оба выражения.", [
        e1 + " = " + evalForm(e1) + ".",
        e2 + " = " + evalForm(e2) + ".",
        actual === 0 ? "Оба значения равны — знак =." : (actual > 0 ? "Левое больше — знак >." : "Левое меньше — знак <.")
      ]),
      visual: w7([
        { kind: "chip", icon: "item/coin", text: e1 },
        { kind: "op", text: "?" },
        { kind: "chip", icon: "item/coin", text: e2 }
      ])
    }, [">", "<", "="], sign);
  }

  // e-20: цепочка из двух действий без перехода (уровень 4)
  function genE20(rng) {
    var chosen = null;
    for (var attempt = 0; attempt < 400 && !chosen; attempt++) {
      var a = randInt(rng, 23, 89);
      if (a % 10 === 0) continue;
      var op1 = rng() < 0.5 ? "+" : "-";
      var op2 = rng() < 0.5 ? "+" : "-";
      var b = null, c = null, step1 = null, ans = null, k;
      for (k = 0; k < 80; k++) {
        var tb = randInt(rng, 2, 60);
        var ok1 = op1 === "+" ? noCrossPlus(a, tb) : noCrossMinus(a, tb);
        if (ok1) { b = tb; step1 = stepValue(a, op1, tb); break; }
      }
      if (b === null) continue;
      for (k = 0; k < 80; k++) {
        var tc = randInt(rng, 2, 60);
        var ok2 = op2 === "+" ? noCrossPlus(step1, tc) : noCrossMinus(step1, tc);
        if (ok2) { c = tc; ans = stepValue(step1, op2, tc); break; }
      }
      if (c === null || ans === null) continue;
      if (ans < 1 || ans > 100 || step1 < 1 || step1 > 100) continue;
      if (ans === a || ans === b || ans === c) continue;
      chosen = { a: a, op1: op1, b: b, step1: step1, op2: op2, c: c, ans: ans };
    }
    if (!chosen) chosen = { a: 53, op1: "+", b: 12, step1: 65, op2: "-", c: 20, ans: 45 };
    var prompt = chosen.a + " " + (chosen.op1 === "+" ? "+" : "−") + " " + chosen.b + " " +
      (chosen.op2 === "+" ? "+" : "−") + " " + chosen.c + " = ?";
    var wrongOrder = chosen.op2 === "-" && chosen.c < chosen.a ? chosen.a - chosen.c
      : (chosen.op2 === "+" && chosen.a + chosen.c <= 100 ? chosen.a + chosen.c : null);
    var candidates = [wrongOrder, chosen.step1, chosen.ans + 1, chosen.ans - 1, chosen.ans + 10, chosen.ans - 10, chosen.ans + 2, chosen.ans - 2];
    return buildNumericChoice(rng, {
      prompt: prompt,
      skin: "road",
      hint: makeHint("Считай по шагам слева направо.", [
        "Остановка 1: " + chosen.a + " " + (chosen.op1 === "+" ? "+" : "−") + " " + chosen.b + " = " + chosen.step1 + ".",
        "Остановка 2: " + chosen.step1 + " " + (chosen.op2 === "+" ? "+" : "−") + " " + chosen.c + " = " + chosen.ans + ".",
        "Ответ: " + chosen.ans + "."
      ]),
      visual: w1Range(chosen.a, chosen.ans, [chosen.a])
    }, chosen.ans, candidates, 4, 1, 100);
  }

  // e-21: цепочка с переходом (уровень 4)
  function genE21(rng) {
    var chosen = null;
    for (var attempt = 0; attempt < 600 && !chosen; attempt++) {
      var a = randInt(rng, 23, 89);
      if (a % 10 === 0) continue;
      var op1 = rng() < 0.5 ? "+" : "-";
      var op2 = rng() < 0.5 ? "+" : "-";
      var b = randInt(rng, 2, 30);
      var step1 = stepValue(a, op1, b);
      if (step1 === null || step1 < 1 || step1 > 100) continue;
      var c = randInt(rng, 2, 30);
      var ans = stepValue(step1, op2, c);
      if (ans === null || ans < 1 || ans > 100) continue;
      var cross1 = stepCrosses(a, op1, b);
      var cross2 = stepCrosses(step1, op2, c);
      if (!(cross1 || cross2)) continue;
      if (ans === a || ans === b || ans === c) continue;
      chosen = { a: a, op1: op1, b: b, step1: step1, op2: op2, c: c, ans: ans };
    }
    if (!chosen) chosen = { a: 28, op1: "+", b: 5, step1: 33, op2: "-", c: 3, ans: 30 };
    var prompt = chosen.a + " " + (chosen.op1 === "+" ? "+" : "−") + " " + chosen.b + " " +
      (chosen.op2 === "+" ? "+" : "−") + " " + chosen.c + " = ?";
    var wrongOrder = chosen.op2 === "-" && chosen.c < chosen.a ? chosen.a - chosen.c
      : (chosen.op2 === "+" && chosen.a + chosen.c <= 100 ? chosen.a + chosen.c : null);
    var candidates = [wrongOrder, chosen.step1, chosen.ans + 1, chosen.ans - 1, chosen.ans + 10, chosen.ans - 10, chosen.ans + 2, chosen.ans - 2];
    return buildNumericChoice(rng, {
      prompt: prompt,
      skin: "road",
      hint: makeHint("Считай по шагам, не теряй десяток.", [
        "Остановка 1: " + chosen.a + " " + (chosen.op1 === "+" ? "+" : "−") + " " + chosen.b + " = " + chosen.step1 + ".",
        "Остановка 2: " + chosen.step1 + " " + (chosen.op2 === "+" ? "+" : "−") + " " + chosen.c + " = " + chosen.ans + ".",
        "Ответ: " + chosen.ans + "."
      ]),
      visual: w1Range(chosen.a, chosen.ans, [chosen.a])
    }, chosen.ans, candidates, 4, 1, 100);
  }

  // e-22: задача «утки приплыли» (1 действие, сложение)
  function genE22(rng) {
    var scene = pick(SCENES, rng);
    var a, b, tries = 0;
    do {
      a = randInt(rng, 11, 95);
      b = randInt(rng, 1, 10);
      tries++;
    } while (!(a + b <= 100 && a + b > 20) && tries < 400);
    if (!(a + b <= 100 && a + b > 20)) { a = 27; b = 6; }
    var ans = a + b;
    var wrongAction = a - b > 0 ? a - b : null;
    return buildNumericChoice(rng, {
      prompt: sceneAddPrompt(scene, a, b),
      skin: "feeding",
      hint: makeHint("Стало больше или меньше? Пришли — значит, больше.", [
        "Было " + a + ", пришло ещё " + b + ".",
        "Это сложение: " + a + " + " + b + ".",
        a + " + " + b + " = " + ans + "."
      ]),
      visual: w1Range(a, ans, [a])
    }, ans, [wrongAction, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2], 4, 1, 100);
  }

  // e-23: задача «сколько осталось» (1 действие, вычитание)
  function genE23(rng) {
    var scene = pick(SCENES, rng);
    var bs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90];
    var a, b, tries = 0;
    do {
      a = randInt(rng, 11, 100);
      b = pick(bs, rng);
      tries++;
    } while (!(a > 20 && b < a && a - b >= 1) && tries < 600);
    if (!(a > 20 && b < a && a - b >= 1)) { a = 54; b = 20; }
    var ans = a - b;
    var wrongAction = a + b <= 100 ? a + b : null;
    var u = a % 10;
    var wrongBorrow = b > u ? Math.floor(a / 10) * 10 + (b - u) : null;
    return buildNumericChoice(rng, {
      prompt: sceneSubPrompt(scene, a, b),
      skin: "feeding",
      hint: makeHint("Осталось меньше? Значит, вычитаем.", [
        "Было " + a + ", забрали " + b + ".",
        "Это вычитание: " + a + " − " + b + ".",
        a + " − " + b + " = " + ans + "."
      ]),
      visual: w4(a, b)
    }, ans, [wrongAction, wrongBorrow, ans + 1, ans - 1, ans + 10, ans - 10], 4, 1, 100);
  }

  // e-24: задача «два шага вниз» (2 действия, вычитание и вычитание)
  function genE24(rng) {
    var scene = pick(SCENES, rng);
    var a, b, c, tries = 0;
    do {
      a = randInt(rng, 30, 100);
      b = randInt(rng, 2, 20);
      c = randInt(rng, 2, 20);
      tries++;
    } while (!(a > b && a - b > c && a - b - c >= 1) && tries < 400);
    if (!(a > b && a - b > c)) { a = 56; b = 6; c = 8; }
    var ans = a - b - c;
    var onlyLast = a - c;
    var onlyFirst = a - b;
    return buildNumericChoice(rng, {
      prompt: sceneSub2Prompt(scene, a, b, c),
      skin: "feeding",
      hint: makeHint("Что узнаем сначала? Сколько осталось после первого раза.", [
        "Сначала: " + a + " − " + b + " = " + (a - b) + ".",
        "Потом: " + (a - b) + " − " + c + " = " + ans + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w1Range(a, ans, [a])
    }, ans, [onlyLast, onlyFirst, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2], 4, 1, 100);
  }

  // e-25: задача «собрали и отдали» (2 действия, сложение и вычитание)
  function genE25(rng) {
    var bs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30];
    var a, b, c, tries = 0;
    do {
      a = randInt(rng, 11, 80);
      b = pick(bs, rng);
      c = randInt(rng, 2, 20);
      tries++;
    } while (!(a + b <= 100 && a + b > 20 && c < a + b && a + b - c >= 1) && tries < 600);
    if (!(a + b <= 100 && a + b > 20 && c < a + b)) { a = 38; b = 20; c = 15; }
    var ans = a + b - c;
    var wrongAdd = a + b + c <= 100 ? a + b + c : null;
    var sum = a + b;
    return buildNumericChoice(rng, {
      prompt: "Собрали " + a + " яблок и " + b + " груш. " + c + " фруктов отдали. Сколько осталось?",
      skin: "feeding",
      hint: makeHint("Сначала узнай, сколько всего собрали.", [
        a + " + " + b + " = " + sum + ".",
        "Потом отдай " + c + ": " + sum + " − " + c + " = " + ans + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w7([
        { kind: "chip", icon: "item/apple", text: a + " яблок" },
        { kind: "op", text: "+" },
        { kind: "chip", text: b + " груш" },
        { kind: "op", text: "−" },
        { kind: "chip", text: c + " отдали" },
        { kind: "op", text: "=" },
        { kind: "chip", tone: "ask", text: "?" }
      ])
    }, ans, [wrongAdd, sum, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2, ans - 2], 4, 1, 100);
  }

  // ============================================================
  // Реестр раздела «д» (25 упражнений)
  // ============================================================
  var E_META = [
    { id: "e-01", number: 1, level: 1, title: "Десятки и единицы", subtopic: "Разрядный состав", mode: "choice", engine: "D", skin: "bubbles", widget: "W5", gen: genE01 },
    { id: "e-02", number: 2, level: 1, title: "Круглые десятки: сложение", subtopic: "Сложение кратных 10", mode: "choice", engine: "D", skin: "bubbles", widget: "W1", gen: genE02 },
    { id: "e-03", number: 3, level: 1, title: "Круглые десятки: вычитание", subtopic: "Вычитание кратных 10", mode: "choice", engine: "D", skin: "bubbles", widget: "W1", gen: genE03 },
    { id: "e-04", number: 4, level: 1, title: "Шаг на десяток", subtopic: "±10 к двузначному", mode: "choice", engine: "B", skin: "road", widget: "W5", gen: genE04 },
    { id: "e-05", number: 5, level: 2, title: "Круглый десяток к двузначному", subtopic: "± круглый десяток", mode: "choice", engine: "A", skin: "choice", widget: "W5", gen: genE05 },
    { id: "e-06", number: 6, level: 2, title: "Плюс единицы без перехода", subtopic: "+ однозначное без перехода", mode: "choice", engine: "A", skin: "garden", widget: "W1", gen: genE06 },
    { id: "e-07", number: 7, level: 2, title: "Минус единицы без перехода", subtopic: "− однозначное без перехода", mode: "choice", engine: "A", skin: "garden", widget: "W1", gen: genE07 },
    { id: "e-08", number: 8, level: 3, title: "Плюс единицы через десяток", subtopic: "+ однозначное с переходом", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genE08 },
    { id: "e-09", number: 9, level: 3, title: "Минус единицы через десяток", subtopic: "− однозначное с переходом", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genE09 },
    { id: "e-10", number: 10, level: 3, title: "Двузначные без перехода: сложение", subtopic: "Сложение двузначных без перехода", mode: "choice", engine: "A", skin: "choice", widget: "W1", gen: genE10 },
    { id: "e-11", number: 11, level: 3, title: "Двузначные без перехода: вычитание", subtopic: "Вычитание двузначных без перехода", mode: "choice", engine: "A", skin: "choice", widget: "W1", gen: genE11 },
    { id: "e-12", number: 12, level: 5, title: "Двузначные с переходом: сложение", subtopic: "Сложение двузначных с переходом", mode: "choice", engine: "A", skin: "choice", widget: "W1", gen: genE12 },
    { id: "e-13", number: 13, level: 5, title: "Двузначные с переходом: вычитание", subtopic: "Вычитание двузначных с переходом", mode: "choice", engine: "A", skin: "choice", widget: "W4", gen: genE13 },
    { id: "e-14", number: 14, level: 1, title: "Сколько не хватает до 10", subtopic: "Дополнение до 10", mode: "choice", engine: "D", skin: "bubbles", widget: "W2", gen: genE14 },
    { id: "e-15", number: 15, level: 2, title: "Сколько не хватает до круглого", subtopic: "Дополнение до круглого десятка", mode: "choice", engine: "A", skin: "choice", widget: "W4", gen: genE15 },
    { id: "e-16", number: 16, level: 2, title: "Сколько не хватает до 100", subtopic: "Дополнение до 100 круглыми десятками", mode: "choice", engine: "A", skin: "choice", widget: "W4", gen: genE16 },
    { id: "e-17", number: 17, level: 3, title: "Вычитание из круглого десятка", subtopic: "Вычитание из кратного 10", mode: "choice", engine: "A", skin: "choice", widget: "W4", gen: genE17 },
    { id: "e-18", number: 18, level: 3, title: "Окошко", subtopic: "Пропущенное число (слагаемое, вычитаемое)", mode: "choice", engine: "A", skin: "choice", widget: "W4", gen: genE18 },
    { id: "e-19", number: 19, level: 3, title: "Сравни", subtopic: "Сравнение выражений", mode: "choice", engine: "A", skin: "choice", widget: null, gen: genE19 },
    { id: "e-20", number: 20, level: 4, title: "Цепочка из двух действий без перехода", subtopic: "Цепочка из 2 действий без перехода", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genE20 },
    { id: "e-21", number: 21, level: 4, title: "Цепочка с переходом", subtopic: "Цепочка из 2 действий с переходом", mode: "choice", engine: "B", skin: "road", widget: "W1", gen: genE21 },
    { id: "e-22", number: 22, level: 3, title: "Задача: утки приплыли", subtopic: "Текстовая задача в 1 действие (сложение)", mode: "choice", engine: "D", skin: "feeding", widget: "W1", gen: genE22 },
    { id: "e-23", number: 23, level: 3, title: "Задача: сколько осталось", subtopic: "Текстовая задача в 1 действие (вычитание)", mode: "choice", engine: "D", skin: "feeding", widget: "W4", gen: genE23 },
    { id: "e-24", number: 24, level: 4, title: "Задача: два шага вниз", subtopic: "Текстовая задача в 2 действия (вычитание и вычитание)", mode: "choice", engine: "D", skin: "feeding", widget: "W1", gen: genE24 },
    { id: "e-25", number: 25, level: 5, title: "Задача: собрали и отдали", subtopic: "Текстовая задача в 2 действия (сложение и вычитание)", mode: "choice", engine: "D", skin: "feeding", widget: null, gen: genE25 }
  ];

  function makeExercise(m) {
    var ex = {
      id: m.id,
      section: "e",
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

  var mentalExercises = [];
  var byId = {};
  for (var ei = 0; ei < E_META.length; ei++) {
    var eEx = makeExercise(E_META[ei]);
    mentalExercises.push(eEx);
    byId[eEx.id] = eEx;
  }

  C.mentalExercises = mentalExercises;
  C.mixedById = byId;

  // ============================================================
  // Раздел «е» (f) — 25 шаблонов смешанного тренажёра
  // ============================================================
  var TEMPLATES = [];

  function answerIn(v, operands) {
    for (var i = 0; i < operands.length; i++) {
      if (v === operands[i]) return true;
    }
    return false;
  }

  function infoBase(parts, answer) {
    return { signature: parts.join("|"), answer: answer };
  }

  // ---------- f-01: Шаг по сотне (тема а) ----------
  function buildT01(rng, ctx) {
    var level = ctx.level;
    var s, k, dir, ans, tries = 0;
    do {
      if (level === 1) {
        k = 1; dir = 1; s = randInt(rng, 1, 98);
      } else if (level === 2) {
        var mode = pick(["back1", "next", "k2"], rng);
        if (mode === "back1") { k = 1; dir = -1; s = randInt(rng, 2, 99); }
        else if (mode === "next") { k = 1; dir = 1; s = randInt(rng, 1, 98); }
        else {
          k = 2; dir = rng() < 0.5 ? 1 : -1;
          s = randInt(rng, dir > 0 ? 1 : 3, dir > 0 ? 98 : 99);
        }
      } else {
        k = randInt(rng, 3, 5);
        dir = rng() < 0.5 ? 1 : -1;
        s = randInt(rng, 1, 98);
      }
      ans = s + dir * k;
      tries++;
    } while ((ans < 1 || ans > 100 || ans === s || ans === k ||
      (level === 3 && Math.floor(s / 10) === Math.floor(ans / 10))) && tries < 600);
    if (ans < 1 || ans > 100 || ans === s || ans === k) { s = 68; dir = 1; k = 3; ans = 71; }
    if (level === 3 && Math.floor(s / 10) === Math.floor(ans / 10)) { s = 68; dir = 1; k = 3; ans = 71; }
    var target = dir > 0 ? ans - k : ans + k;
    var stepWord = plural(k, "шаг", "шага", "шагов");
    var prompt;
    if (k === 1) {
      prompt = dir > 0
        ? "Какое число сразу после " + s + "?"
        : "Какое число сразу перед " + s + "?";
    } else {
      prompt = dir > 0
        ? "Какое число на " + k + " " + stepWord + " позже " + s + "?"
        : "Какое число на " + k + " " + stepWord + " раньше " + s + "?";
    }
    var seq = rangeArr(s, ans, dir).join(", ");
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: "road",
      hint: makeHint("Считай по шагам, не сбивайся на круглом числе.", [
        "Считаем: " + seq + ".",
        "Шагов " + k + ", направление " + (dir > 0 ? "вперёд" : "назад") + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w1Range(Math.min(s, ans), Math.max(s, ans), [s])
    }, ans, [target, ans + 1, ans - 1, ans + 10, ans - 10, s + 10, s - 10], level <= 2 ? 3 : 4, 1, 100);
    return { inst: inst, info: infoBase(["f-01", s, dir, k], ans) };
  }

  // ---------- f-02: Домики числа (тема б) ----------
  function buildT02(rng, ctx) {
    var level = ctx.level;
    var T, p, form;
    if (level === 1) {
      T = pick([5, 10], rng);
      form = pick(["sub", "add"], rng);
    } else if (level === 2) {
      T = randInt(rng, 6, 9);
      form = pick(["sub", "add"], rng);
    } else {
      T = randInt(rng, 5, 10);
      form = pick(["sub", "add", "winFirst"], rng);
    }
    p = randInt(rng, 1, T - 1);
    var ans = T - p;
    var prompt;
    if (form === "sub") prompt = T + " − " + p + " = ?";
    else if (form === "add") prompt = p + " + ? = " + T;
    else prompt = "? + " + p + " = " + T;
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: "choice",
      hint: makeHint("Дополни до " + T + ". Сколько не хватает?", [
        T + " — это " + p + " и ещё сколько?",
        p + " + ? = " + T + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w4(T, p)
    }, ans, [T + p, ans + 1, ans - 1, ans + 2, ans - 2, p, p + 1, p - 1], level <= 2 ? 3 : 4, 1, 100);
    return { inst: inst, info: infoBase(["f-02", T, p, form], ans) };
  }

  // ---------- f-03: Через десяток до 20 (тема б) ----------
  function buildT03(rng, ctx) {
    var level = ctx.level;
    var form, a, b, c, ans, sum, tries = 0;
    var visual, prompt;
    if (level === 1) {
      do {
        form = rng() < 0.5 ? "plus" : "minus";
        tries++;
        if (form === "plus") {
          a = randInt(rng, 11, 17);
          var u = a % 10;
          if (9 - u < 2) { b = null; continue; }
          b = randInt(rng, 2, 9 - u);
          ans = a + b;
        } else {
          a = randInt(rng, 12, 19);
          var u2 = a % 10;
          if (u2 < 2) { b = null; continue; }
          b = randInt(rng, 2, Math.min(9, u2));
          ans = a - b;
          if (ans < 10) { b = null; continue; }
        }
      } while ((!b || ans < 1 || ans > 20 || answerIn(ans, [a, b])) && tries < 600);
      if (!b) { form = "plus"; a = 12; b = 5; ans = 17; }
      prompt = form === "plus" ? a + " + " + b + " = ?" : a + " − " + b + " = ?";
      visual = form === "plus"
        ? (a <= 10 ? w2(a, b, "chick", true) : w3(a, rangeArr(1, a, 1), rangeArr(1, b, 1)))
        : w3(a, rangeArr(1, a, 1), rangeArr(1, b, 1));
    } else if (level === 2) {
      do {
        form = rng() < 0.5 ? "plus" : "minus";
        tries++;
        if (form === "plus") {
          a = randInt(rng, 2, 9); b = randInt(rng, 2, 9); ans = a + b;
        } else {
          a = randInt(rng, 11, 18); b = randInt(rng, 2, 9);
          if (b <= (a % 10)) { b = null; continue; }
          ans = a - b;
          if (ans < 2 || ans > 9) { b = null; continue; }
        }
      } while ((!b || (form === "plus" && (ans < 11 || ans > 18)) || ans < 1 || ans > 20 || answerIn(ans, [a, b])) && tries < 800);
      if (!b) { form = "plus"; a = 8; b = 5; ans = 13; }
      prompt = form === "plus" ? a + " + " + b + " = ?" : a + " − " + b + " = ?";
      visual = form === "plus" ? w2(a, b, "chick", true)
        : w3(a, rangeArr(1, a, 1), rangeArr(1, b, 1));
    } else if (level === 3) {
      do {
        form = pick(["plus", "minus", "win"], rng);
        tries++;
        if (form === "plus") {
          a = randInt(rng, 2, 9); b = randInt(rng, 2, 9); ans = a + b;
          if (ans < 11 || ans > 18) { b = null; continue; }
        } else if (form === "minus") {
          a = randInt(rng, 11, 18); b = randInt(rng, 2, 9);
          if (b <= (a % 10)) { b = null; continue; }
          ans = a - b;
          if (ans < 2 || ans > 9) { b = null; continue; }
        } else {
          a = randInt(rng, 2, 9);
          ans = randInt(rng, 2, 9);
          sum = a + ans;
          if (sum < 11 || sum > 18) { b = null; continue; }
        }
      } while ((!b && form !== "win" || (form === "win" && (sum < 11 || sum > 18))) && tries < 200);
      if (form !== "win") {
        if (!b || ans < 1 || ans > 20 || answerIn(ans, [a, b])) {
          form = "plus"; a = 8; b = 5; ans = 13;
        }
      } else if (answerIn(ans, [a, sum])) {
        form = "plus"; a = 8; b = 5; ans = 13;
      }
      if (form === "win") {
        prompt = a + " + ? = " + sum + ". Какое число?";
        visual = w4(sum, a);
      } else {
        prompt = form === "plus" ? a + " + " + b + " = ?" : a + " − " + b + " = ?";
        visual = form === "plus" ? w2(a, b, "chick", true)
          : w3(a, rangeArr(1, a, 1), rangeArr(1, b, 1));
      }
    } else {
      form = "two";
      do {
        a = randInt(rng, 2, 9); b = randInt(rng, 2, 9);
        sum = a + b;
        if (sum < 11 || sum > 18) { ans = null; continue; }
        c = randInt(rng, 2, 9);
        if (c >= sum) { ans = null; continue; }
        ans = sum - c;
        tries++;
      } while ((ans === null || ans < 1 || ans > 20 || answerIn(ans, [a, b, c])) && tries < 600);
      if (ans === null || ans < 1 || ans > 20 || answerIn(ans, [a, b, c])) { a = 8; b = 5; c = 4; ans = 9; }
      prompt = a + " + " + b + " − " + c + " = ?";
      visual = w2(a, b, "chick", true);
    }
    var wrongAction;
    if (form === "plus" || form === "two") {
      wrongAction = Math.abs(a - b);
      if (form === "two") wrongAction = sum;
    } else if (form === "minus") {
      wrongAction = a + b <= 20 ? a + b : null;
    } else {
      wrongAction = sum + a <= 20 ? sum + a : null;
    }
    var primary = [wrongAction, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2, ans - 2];
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: "bubbles",
      hint: makeHint("Дополни до 10, потом прибавь остаток.", [
        form === "minus" || form === "two"
          ? "Запомни промежуточный ответ."
          : "Сначала до 10.",
        "Считай шагами по шагам.",
        "Ответ: " + ans + "."
      ]),
      visual: visual
    }, ans, primary, level <= 2 ? 3 : 4, 1, 20);
    return { inst: inst, info: infoBase(["f-03", a, form, b, c], ans) };
  }

  // ---------- f-04: Круглые десятки (тема д) ----------
  function buildT04(rng, ctx) {
    var level = ctx.level;
    var forms = level === 1 ? ["plus", "minus"] : (level === 2 ? ["plus", "minus", "to100Add"] : ["plus", "minus", "to100Add", "to100Sub"]);
    var chosen = null;
    for (var attempt = 0; attempt < 1000 && !chosen; attempt++) {
      var form = pick(forms, rng);
      var a, b, ans;
      if (form === "plus") {
        a = randInt(rng, 1, level === 1 ? 5 : 9) * 10;
        b = randInt(rng, 1, level === 1 ? 5 : 9) * 10;
        ans = a + b;
        if (ans <= 100 && ans > 20 && !answerIn(ans, [a, b])) chosen = { form: form, a: a, b: b, ans: ans };
      } else if (form === "minus") {
        a = randInt(rng, level === 1 ? 2 : 1, level === 1 ? 6 : 9) * 10;
        var maxB = a / 10 - 1;
        if (maxB < 1) continue;
        b = randInt(rng, 1, maxB) * 10;
        ans = a - b;
        if (ans >= 10 && (a > 20 || ans > 20) && !answerIn(ans, [a, b])) chosen = { form: form, a: a, b: b, ans: ans };
      } else {
        a = randInt(rng, 1, 9) * 10;
        ans = 100 - a;
        if (ans >= 10 && !answerIn(ans, [a])) chosen = { form: form, a: a, b: null, ans: ans };
      }
    }
    if (!chosen) chosen = { form: "plus", a: 30, b: 40, ans: 70 };
    var prompt, visual, noZero;
    if (chosen.form === "plus") {
      prompt = "К " + chosen.a + " прибавить " + chosen.b + ". Сколько получится?";
      visual = w1Tens([chosen.a, chosen.b]);
      noZero = chosen.a / 10 + chosen.b / 10;
    } else if (chosen.form === "minus") {
      prompt = "От " + chosen.a + " отнять " + chosen.b + ". Сколько останется?";
      visual = w1Tens([chosen.a, chosen.b]);
      noZero = (chosen.a - chosen.b) / 10;
    } else if (chosen.form === "to100Add") {
      prompt = chosen.a + " + ? = 100. Сколько не хватает?";
      visual = w4(100, chosen.a);
      noZero = chosen.ans / 10;
    } else {
      prompt = "100 − " + chosen.a + " = ?";
      visual = w4(100, chosen.a);
      noZero = chosen.ans / 10;
    }
    var ans = chosen.ans;
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: "bubbles",
      hint: makeHint("Считай десятками, ноль не теряй.", [
        "Каждое круглое число — это десятки.",
        "Складывай или вычитай десятки.",
        "Ответ: " + ans + "."
      ]),
      visual: visual
    }, ans, [noZero, ans + 10, ans - 10, ans + 1, ans - 1, ans + 2], level <= 2 ? 3 : 4, 1, 100);
    return { inst: inst, info: infoBase(["f-04", chosen.a, chosen.b, chosen.form], ans) };
  }

  // ---------- f-05: Плюс-минус единички (тема д) ----------
  function buildT05(rng, ctx) {
    var level = ctx.level;
    var forms = level <= 2 ? ["plus", "minus"] : ["plus", "minus", "winPlus", "winMinus"];
    var chosen = null;
    for (var attempt = 0; attempt < 900 && !chosen; attempt++) {
      var form = pick(forms, rng);
      var a, b, c, ans;
      if (form === "plus") {
        if (level === 1) { a = randInt(rng, 10, 48); b = randInt(rng, 1, 3); }
        else { a = randInt(rng, 10, 98); b = randInt(rng, 1, 9); }
        if ((a % 10) + b > 9) continue;
        ans = a + b;
        if (ans <= 99 && (a > 20 || ans > 20) && !answerIn(ans, [a, b])) chosen = { form: form, a: a, b: b, ans: ans };
      } else if (form === "minus") {
        if (level === 1) { a = randInt(rng, 11, 50); b = randInt(rng, 1, 3); }
        else { a = randInt(rng, 11, 99); b = randInt(rng, 1, 9); }
        var u = a % 10;
        if (u === 0 || b > u) continue;
        ans = a - b;
        if (ans >= 10 && (a > 20 || ans > 20) && !answerIn(ans, [a, b])) chosen = { form: form, a: a, b: b, ans: ans };
      } else if (form === "winPlus") {
        a = randInt(rng, 21, 98); b = randInt(rng, 1, 9);
        if ((a % 10) + b > 9) continue;
        c = a + b;
        if (c > 99) continue;
        ans = b;
        if (!answerIn(ans, [a, c])) chosen = { form: form, a: a, b: b, c: c, ans: ans };
      } else {
        a = randInt(rng, 21, 99);
        var u2 = a % 10;
        if (u2 < 1) continue;
        b = randInt(rng, 1, u2);
        c = a - b;
        if (c < 10) continue;
        ans = b;
        if (!answerIn(ans, [a, c])) chosen = { form: form, a: a, b: b, c: c, ans: ans };
      }
    }
    if (!chosen) chosen = { form: "plus", a: 34, b: 5, ans: 39 };
    var prompt, visual, candidates;
    var a = chosen.a, b = chosen.b, c = chosen.c, ans = chosen.ans;
    if (chosen.form === "plus") {
      prompt = "К " + a + " прибавить " + b + ". Сколько станет?";
      visual = w1Range(a, ans, [a]);
      var t = Math.floor(a / 10), u3 = a % 10;
      candidates = [(t + b) * 10 + u3, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2];
    } else if (chosen.form === "minus") {
      prompt = "От " + a + " отнять " + b + ". Сколько станет?";
      visual = w4(a, b);
      candidates = [a - (a % 10), ans + 1, ans - 1, ans + 10, ans - 10, ans + 2];
    } else if (chosen.form === "winPlus") {
      prompt = a + " + ? = " + c + ". Какое число в окошке?";
      visual = w4(c, a);
      candidates = [c, ans + 1, ans - 1, ans + 2, ans - 2, ans + 10, ans - 10];
    } else {
      prompt = a + " − ? = " + c + ". Какое число в окошке?";
      visual = w4(a, c);
      candidates = [c, ans + 1, ans - 1, ans + 2, ans - 2, ans + 10, ans - 10];
    }
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: "choice",
      hint: makeHint("Единицы прибавляем к единицам, десятки не трогаем.", [
        "Посмотри на единицы.",
        "Десятки остаются прежними.",
        "Ответ: " + ans + "."
      ]),
      visual: visual
    }, ans, candidates, level <= 2 ? 3 : 4, 1, 100);
    return { inst: inst, info: infoBase(["f-05", a, b, chosen.form], ans) };
  }

  // ---------- f-06: Через десяток (тема д) ----------
  function buildT06(rng, ctx) {
    var level = ctx.level;
    var forms = level === 2 ? ["plus"] : (level === 3 ? ["plus", "minus"] : ["plus", "minus", "winPlus", "two"]);
    var chosen = null;
    for (var attempt = 0; attempt < 1200 && !chosen; attempt++) {
      var form = pick(forms, rng);
      var a, b, c, ans;
      if (form === "plus") {
        a = randInt(rng, 12, 92);
        var u = a % 10;
        if (u === 0) continue;
        if (level === 2) {
          if (u < 5) continue;
          b = randInt(rng, 2, 5);
          if (u + b < 10) continue;
        } else {
          b = randInt(rng, 2, 9);
          if (u + b < 10) continue;
        }
        ans = a + b;
        if (ans <= 100 && (a > 20 || ans > 20) && !answerIn(ans, [a, b])) chosen = { form: form, a: a, b: b, ans: ans };
      } else if (form === "minus") {
        a = randInt(rng, 12, 99);
        var u2 = a % 10;
        if (u2 < 1 || u2 > 8) continue;
        b = randInt(rng, u2 + 1, 9);
        ans = a - b;
        if (ans >= 10 && (a > 20 || ans > 20) && !answerIn(ans, [a, b])) chosen = { form: form, a: a, b: b, ans: ans };
      } else if (form === "winPlus") {
        a = randInt(rng, 21, 92);
        var u3 = a % 10;
        if (u3 === 0) continue;
        b = randInt(rng, 2, 9);
        if (u3 + b < 10) continue;
        c = a + b;
        if (c > 100) continue;
        ans = b;
        if (!answerIn(ans, [a, c])) chosen = { form: form, a: a, b: b, c: c, ans: ans };
      } else {
        a = randInt(rng, 21, 92);
        var u4 = a % 10;
        if (u4 === 0) continue;
        b = randInt(rng, 2, 9);
        if (u4 + b < 10) continue;
        var sum = a + b;
        if (sum > 100) continue;
        c = randInt(rng, 2, 9);
        if (c >= sum) continue;
        ans = sum - c;
        if (ans >= 1 && !answerIn(ans, [a, b, c])) chosen = { form: form, a: a, b: b, c: c, ans: ans };
      }
    }
    if (!chosen) chosen = { form: "plus", a: 36, b: 7, ans: 43 };
    var prompt, visual, candidates;
    var a = chosen.a, b = chosen.b, c = chosen.c, ans = chosen.ans;
    var ua = a % 10;
    if (chosen.form === "plus") {
      prompt = a + " + " + b + " = ?";
      visual = w1Range(a, ans, [a]);
      candidates = [ans - 10, ans + 1, ans - 1, ans + 10, ans + 2, ans - 2];
    } else if (chosen.form === "minus") {
      prompt = a + " − " + b + " = ?";
      visual = w4(a, b);
      var t = Math.floor(a / 10);
      candidates = [t * 10 + (b - ua), ans + 1, ans - 1, ans + 10, ans - 10, ans + 2];
    } else if (chosen.form === "winPlus") {
      prompt = a + " + ? = " + c + ". Какое число?";
      visual = w4(c, a);
      candidates = [c, ans + 1, ans - 1, ans + 2, ans - 2, ans + 10, ans - 10];
    } else {
      prompt = a + " + " + b + " − " + c + " = ?";
      visual = w1Range(a, ans, [a]);
      var step1 = a + b;
      candidates = [a - c > 0 ? a - c : null, step1, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2];
    }
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: "road",
      hint: makeHint("Перейди через круглый десяток по шагам.", [
        "Дополни до круглого десятка.",
        "Остаток прибавь или вычти после.",
        "Ответ: " + ans + "."
      ]),
      visual: visual
    }, ans, candidates, level <= 2 ? 3 : 4, 1, 100);
    return { inst: inst, info: infoBase(["f-06", a, chosen.form, b, c], ans) };
  }

  // ---------- f-07: Десятками туда-обратно (тема д) ----------
  function buildT07(rng, ctx) {
    var level = ctx.level;
    var forms = level <= 2 ? ["plus", "minus"] : ["plus", "minus", "winPlus", "winMinus", "chain"];
    var chosen = null;
    for (var attempt = 0; attempt < 900 && !chosen; attempt++) {
      var form = pick(forms, rng);
      var a, b, c, d, ans;
      if (form === "plus") {
        var maxD = level === 1 ? 1 : (level === 2 ? 5 : 9);
        b = randInt(rng, 1, maxD) * 10;
        a = randInt(rng, 11, 89);
        ans = a + b;
        if (ans <= 100 && !answerIn(ans, [a, b])) chosen = { form: form, a: a, b: b, ans: ans };
      } else if (form === "minus") {
        var maxD2 = level === 1 ? 1 : (level === 2 ? 5 : 9);
        d = randInt(rng, 1, maxD2) * 10;
        a = randInt(rng, 11, 100);
        ans = a - d;
        if (ans >= 10 && (a > 20 || ans > 20) && !answerIn(ans, [a, d])) chosen = { form: form, a: a, b: d, ans: ans };
      } else if (form === "winPlus") {
        d = randInt(rng, 1, 9) * 10;
        a = randInt(rng, 21, 89);
        c = a + d;
        if (c <= 100 && !answerIn(d, [a, c])) chosen = { form: form, a: a, b: d, c: c, ans: d };
      } else if (form === "winMinus") {
        d = randInt(rng, 1, 9) * 10;
        a = randInt(rng, 22, 100);
        c = a - d;
        if (c >= 10 && !answerIn(d, [a, c])) chosen = { form: form, a: a, b: d, c: c, ans: d };
      } else {
        b = randInt(rng, 1, 5) * 10;
        a = randInt(rng, 21, 89);
        var mid = a + b;
        if (mid > 100) continue;
        d = randInt(rng, 1, 5) * 10;
        if (d >= mid) continue;
        ans = mid - d;
        if (ans >= 10 && !answerIn(ans, [a, b, d])) chosen = { form: form, a: a, b: b, d: d, ans: ans };
      }
    }
    if (!chosen) chosen = { form: "plus", a: 38, b: 20, ans: 58 };
    var a = chosen.a, b = chosen.b, d = chosen.d, c = chosen.c, ans = chosen.ans;
    var prompt, visual, candidates;
    var u = a % 10;
    if (chosen.form === "plus") {
      prompt = a + " + " + b + " = ?";
      visual = w1Tens([a, b]);
      candidates = [ans - u, ans + 10, ans - 10, ans + 1, ans - 1, ans + 2];
    } else if (chosen.form === "minus") {
      prompt = a + " − " + b + " = ?";
      visual = w1Tens([a, b]);
      candidates = [ans - u, ans + 10, ans - 10, ans + 1, ans - 1, ans + 2];
    } else if (chosen.form === "winPlus") {
      prompt = a + " + ? = " + c + ". Какое число?";
      visual = w4(c, a);
      candidates = [ans + 10, ans - 10, ans + 1, ans - 1, c, ans + 2, ans - 2];
    } else if (chosen.form === "winMinus") {
      prompt = a + " − ? = " + c + ". Какое число?";
      visual = w4(a, c);
      candidates = [ans + 10, ans - 10, ans + 1, ans - 1, c, ans + 2, ans - 2];
    } else {
      prompt = a + " + " + b + " − " + d + " = ?";
      visual = w1Tens([a]);
      candidates = [a - d > 0 ? a - d : null, a + b, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2];
    }
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: "choice",
      hint: makeHint("Меняются только десятки, единицы прежние.", [
        "Единицы числа " + a + " остаются " + (a % 10) + ".",
        "Действуй с десятками.",
        "Ответ: " + ans + "."
      ]),
      visual: visual
    }, ans, candidates, level <= 2 ? 3 : 4, 1, 100);
    return { inst: inst, info: infoBase(["f-07", a, chosen.form, b || d || 0, c || 0], ans) };
  }

  // ---------- f-08: Двузначные без перехода (тема д) ----------
  function buildT08(rng, ctx) {
    var level = ctx.level;
    var forms = level === 3 ? ["plus", "minus"] : (level === 4 ? ["plus", "minus", "winPlus", "winMinus"] : ["plus", "minus", "winPlus", "chain"]);
    var chosen = null;
    var lim = level === 3 ? 50 : 99;
    for (var attempt = 0; attempt < 1500 && !chosen; attempt++) {
      var form = pick(forms, rng);
      var a, b, c, ans;
      if (form === "plus") {
        a = randInt(rng, 11, lim - 11);
        b = randInt(rng, 11, lim - 11);
        if ((a % 10) + (b % 10) > 9) continue;
        if (Math.floor(a / 10) + Math.floor(b / 10) > 9) continue;
        ans = a + b;
        if (ans <= lim && !answerIn(ans, [a, b])) chosen = { form: form, a: a, b: b, ans: ans };
      } else if (form === "minus") {
        a = randInt(rng, 22, lim);
        b = randInt(rng, 22, lim - 1);
        if (a <= b || (a % 10) < (b % 10)) continue;
        ans = a - b;
        if (ans >= 10 && !answerIn(ans, [a, b])) chosen = { form: form, a: a, b: b, ans: ans };
      } else if (form === "winPlus") {
        a = randInt(rng, 11, 60);
        b = randInt(rng, 11, 35);
        if ((a % 10) + (b % 10) > 9) continue;
        if (Math.floor(a / 10) + Math.floor(b / 10) > 9) continue;
        c = a + b;
        if (c > 99) continue;
        ans = b;
        if (!answerIn(ans, [a, c])) chosen = { form: form, a: a, b: b, c: c, ans: ans };
      } else if (form === "winMinus") {
        a = randInt(rng, 32, 99);
        b = randInt(rng, 11, 60);
        if (a <= b || (a % 10) < (b % 10)) continue;
        c = a - b;
        if (c < 10) continue;
        ans = b;
        if (!answerIn(ans, [a, c])) chosen = { form: form, a: a, b: b, c: c, ans: ans };
      } else {
        a = randInt(rng, 21, 65);
        b = randInt(rng, 11, 35);
        if ((a % 10) + (b % 10) > 9) continue;
        if (Math.floor(a / 10) + Math.floor(b / 10) > 9) continue;
        var mid = a + b;
        if (mid > 99) continue;
        c = randInt(rng, 1, 5) * 10;
        if (c >= mid) continue;
        ans = mid - c;
        if (ans >= 10 && !answerIn(ans, [a, b, c])) chosen = { form: form, a: a, b: b, c: c, ans: ans };
      }
    }
    if (!chosen) chosen = { form: "plus", a: 23, b: 45, ans: 68 };
    var a = chosen.a, b = chosen.b, c = chosen.c, ans = chosen.ans;
    var prompt, visual, candidates;
    var t1 = Math.floor(a / 10), u1 = a % 10;
    if (chosen.form === "plus") {
      prompt = a + " + " + b + " = ?";
      visual = w1Range(a, ans, [a]);
      var t2 = Math.floor(b / 10);
      candidates = [(t1 + t2) * 10, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2];
    } else if (chosen.form === "minus") {
      prompt = a + " − " + b + " = ?";
      visual = w4(a, b);
      var t3 = Math.floor(b / 10);
      candidates = [(t1 - t3) * 10, a - t3 * 10, ans + 1, ans - 1, ans + 10, ans - 10];
    } else if (chosen.form === "winPlus") {
      prompt = a + " + ? = " + c + ". Какое число?";
      visual = w4(c, a);
      candidates = [c, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2];
    } else if (chosen.form === "winMinus") {
      prompt = a + " − ? = " + c + ". Какое число?";
      visual = w4(a, c);
      candidates = [c, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2];
    } else {
      prompt = a + " + " + b + " − " + c + " = ?";
      visual = w1Range(a, ans, [a]);
      candidates = [a + b, a - c > 0 ? a - c : null, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2];
    }
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: "choice",
      hint: makeHint("Сложи или вычти десятки и единицы по отдельности.", [
        "Десятки — с десятками.",
        "Единицы — с единицами.",
        "Ответ: " + ans + "."
      ]),
      visual: visual
    }, ans, candidates, level <= 2 ? 3 : 4, 1, 100);
    return { inst: inst, info: infoBase(["f-08", a, chosen.form, b || 0, c || 0], ans) };
  }

  // ---------- f-09: Двузначные с переходом (тема д, только уровень 5) ----------
  function buildT09(rng, ctx) {
    var forms = ["plus", "minus", "winPlus", "winMinus"];
    var chosen = null;
    for (var attempt = 0; attempt < 1500 && !chosen; attempt++) {
      var form = pick(forms, rng);
      var a, b, c, ans;
      if (form === "plus") {
        a = randInt(rng, 12, 88);
        b = randInt(rng, 12, 88);
        if ((a % 10) === 0 || (b % 10) === 0) continue;
        var us = (a % 10) + (b % 10);
        if (us < 10 || us > 12) continue;
        ans = a + b;
        if (ans <= 100 && ans >= 30 && !answerIn(ans, [a, b])) chosen = { form: form, a: a, b: b, ans: ans };
      } else if (form === "minus") {
        a = randInt(rng, 22, 99);
        if ((a % 10) === 0) continue;
        if (a - 10 < 12) continue;
        b = randInt(rng, 12, a - 10);
        if ((b % 10) <= (a % 10)) continue;
        ans = a - b;
        if (ans >= 12 && ans <= 79 && !answerIn(ans, [a, b])) chosen = { form: form, a: a, b: b, ans: ans };
      } else if (form === "winPlus") {
        a = randInt(rng, 12, 88);
        b = randInt(rng, 12, 88);
        if ((a % 10) === 0 || (b % 10) === 0) continue;
        if ((a % 10) + (b % 10) < 10) continue;
        c = a + b;
        if (c > 100) continue;
        ans = b;
        if (!answerIn(ans, [a, c])) chosen = { form: form, a: a, b: b, c: c, ans: ans };
      } else {
        a = randInt(rng, 22, 99);
        if ((a % 10) === 0) continue;
        if (a - 10 < 12) continue;
        b = randInt(rng, 12, a - 10);
        if ((b % 10) <= (a % 10)) continue;
        c = a - b;
        if (c < 10) continue;
        ans = b;
        if (!answerIn(ans, [a, c])) chosen = { form: form, a: a, b: b, c: c, ans: ans };
      }
    }
    if (!chosen) chosen = { form: "plus", a: 27, b: 38, ans: 65 };
    var a = chosen.a, b = chosen.b, c = chosen.c, ans = chosen.ans;
    var prompt, visual, candidates;
    var t2 = Math.floor(b / 10), u2 = b % 10;
    if (chosen.form === "plus") {
      prompt = a + " + " + b + " = ?";
      visual = w1Range(a, ans, [a]);
      candidates = [ans - 10, ans + 1, ans - 1, ans + 10, ans + 2, ans - 2];
    } else if (chosen.form === "minus") {
      prompt = a + " − " + b + " = ?";
      visual = w4(a, b);
      candidates = [a - t2 * 10, a - t2 * 10 + u2, ans + 1, ans - 1, ans + 10, ans - 10];
    } else if (chosen.form === "winPlus") {
      prompt = a + " + ? = " + c + ". Какое число?";
      visual = w4(c, a);
      candidates = [c, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2];
    } else {
      prompt = a + " − ? = " + c + ". Какое число?";
      visual = w4(a, c);
      candidates = [c, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2];
    }
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: "choice",
      hint: makeHint("Разложи на десятки и единицы, не теряй перенос.", [
        "Десятки с десятками, единицы с единицами.",
        "Если единиц 10 или больше — это ещё один десяток.",
        "Ответ: " + ans + "."
      ]),
      visual: visual
    }, ans, candidates, 4, 1, 100);
    return { inst: inst, info: infoBase(["f-09", a, chosen.form, b, c || 0], ans) };
  }

  // ---------- f-10: До круглого (темы б, д) ----------
  function buildT10(rng, ctx) {
    var level = ctx.level;
    var topic = ctx.topic === "e" ? "e" : "b";
    var chosen = null;
    for (var attempt = 0; attempt < 800 && !chosen; attempt++) {
      if (topic === "b") {
        var bforms = level === 1 ? ["addWin"] : (level === 2 ? ["addWin", "subDirect"] : ["addWin", "subDirect", "winFirst"]);
        var bf = pick(bforms, rng);
        var p = randInt(rng, 1, 9), ans;
        if (bf === "addWin") {
          ans = 10 - p;
          chosen = { form: bf, p: p, ans: ans, prompt: p + " + ? = 10. Сколько не хватает?", whole: 10, known: p };
        } else if (bf === "subDirect") {
          ans = 10 - p;
          chosen = { form: bf, p: p, ans: ans, prompt: "10 − " + p + " = ?", whole: 10, known: p };
        } else {
          ans = 10 - p;
          chosen = { form: bf, p: p, ans: ans, prompt: "10 − ? = " + p + ". Какое число?", whole: 10, known: p };
        }
      } else {
        var eforms = level === 1 ? ["toRound"] : (level === 2 ? ["toRound", "to100"] : ["toRound", "toRoundRev", "to100", "to100Rev"]);
        var ef = pick(eforms, rng);
        if (ef === "toRound" || ef === "toRoundRev") {
          var a = randInt(rng, 21, 98);
          if ((a % 10) === 0) continue;
          var target = roundTenUp(a);
          if (target > 100) target = 100;
          var ansR = target - a;
          if (ef === "toRound") {
            chosen = { form: ef, a: a, p: null, ans: ansR, prompt: a + " + ? = " + target + ". Сколько не хватает?", whole: target, known: a };
          } else {
            chosen = { form: ef, a: a, p: null, ans: ansR, prompt: target + " − ? = " + a + ". Какое число?", whole: target, known: a };
          }
        } else {
          var a2 = randInt(rng, 1, 9) * 10;
          var ans2 = 100 - a2;
          if (ef === "to100") {
            chosen = { form: ef, a: a2, p: null, ans: ans2, prompt: a2 + " + ? = 100. Сколько не хватает?", whole: 100, known: a2 };
          } else {
            chosen = { form: ef, a: a2, p: null, ans: ans2, prompt: "100 − ? = " + a2 + ". Какое число?", whole: 100, known: a2 };
          }
        }
      }
    }
    if (!chosen) chosen = { form: "addWin", p: 7, ans: 3, prompt: "7 + ? = 10. Сколько не хватает?", whole: 10, known: 7 };
    var ans = chosen.ans;
    var candidates;
    if (chosen.form === "addWin") {
      candidates = [ans + 1, ans - 1, ans + 2, ans - 2, chosen.p, 10 - ans + 1];
    } else if (chosen.form === "subDirect") {
      candidates = [chosen.p, ans + 1, ans - 1, ans + 2, ans - 2, chosen.p + 1];
    } else if (chosen.form === "winFirst") {
      candidates = [chosen.p, chosen.p + 1, chosen.p - 1, ans + 1, ans - 1, ans + 2, ans - 2];
    } else if (chosen.form === "toRound" || chosen.form === "toRoundRev") {
      candidates = [ans + 1, ans - 1, 10 - ans, chosen.a % 10, ans + 2, ans - 2];
    } else {
      candidates = [ans / 10, ans + 10, ans - 10, ans + 1, ans - 1, ans + 2, ans - 2];
    }
    var inst = buildNumericChoice(rng, {
      prompt: chosen.prompt,
      skin: "choice",
      hint: makeHint("Считай, сколько шагов до круглой отметки.", [
        "Цель — ближайшее круглое число.",
        "От " + chosen.known + " до " + chosen.whole + " не хватает " + ans + ".",
        "Проверь сложением."
      ]),
      visual: w4(chosen.whole, chosen.known)
    }, ans, candidates, level <= 2 ? 3 : 4, 1, 100);
    return { inst: inst, info: infoBase(["f-10", topic, chosen.form, chosen.a || chosen.p || 0], ans) };
  }

  // ---------- f-11: Пример с окошком (темы б, д) ----------
  function buildT11(rng, ctx) {
    var level = ctx.level;
    var topic = ctx.topic === "e" ? "e" : "b";
    var chosen = null;
    for (var attempt = 0; attempt < 900 && !chosen; attempt++) {
      var form, a, b, c, ans;
      if (topic === "b") {
        if (level === 2) {
          form = "addWin";
          b = randInt(rng, 2, 9); ans = randInt(rng, 2, 9); c = b + ans;
          if (c < 4 || c > 18) continue;
        } else if (level === 3) {
          form = pick(["subMid", "winMinus"], rng);
          if (form === "subMid") {
            a = randInt(rng, 11, 18); c = randInt(rng, 2, 9); ans = a - c;
            if (ans < 2 || ans > 9) continue;
          } else {
            b = randInt(rng, 2, 9); c = randInt(rng, 2, 9); ans = b + c;
            if (ans > 18 || ans < 4) continue;
          }
        } else {
          form = pick(["addWin", "subMid", "winMinus"], rng);
          if (form === "addWin") {
            b = randInt(rng, 2, 9); ans = randInt(rng, 2, 9); c = b + ans;
            if (c < 4 || c > 18) continue;
          } else if (form === "subMid") {
            a = randInt(rng, 11, 18); c = randInt(rng, 2, 9); ans = a - c;
            if (ans < 2 || ans > 9) continue;
          } else {
            b = randInt(rng, 2, 9); c = randInt(rng, 2, 9); ans = b + c;
            if (ans > 18 || ans < 4) continue;
          }
        }
        chosen = { form: form, a: a, b: b, c: c, ans: ans, maxOpt: 20 };
      } else {
        if (level === 2) {
          form = "addWin";
          b = randInt(rng, 12, 79); ans = randInt(rng, 12, 79);
          if ((b % 10) + (ans % 10) > 9 || Math.floor(b / 10) + Math.floor(ans / 10) > 9) continue;
          c = b + ans;
          if (c > 99) continue;
          chosen = { form: form, a: null, b: b, c: c, ans: ans, maxOpt: 100 };
        } else if (level === 3) {
          form = pick(["subMid", "winMinus"], rng);
          if (form === "subMid") {
            a = randInt(rng, 22, 99); ans = randInt(rng, 11, 60);
            if ((a % 10) < (ans % 10)) continue;
            c = a - ans;
            if (c < 10) continue;
            chosen = { form: form, a: a, b: null, c: c, ans: ans, maxOpt: 100 };
          } else {
            b = randInt(rng, 12, 79); c = randInt(rng, 11, 60); ans = b + c;
            if (ans > 99) continue;
            if ((b % 10) + (c % 10) > 9 || Math.floor(b / 10) + Math.floor(c / 10) > 9) continue;
            chosen = { form: form, a: null, b: b, c: c, ans: ans, maxOpt: 100 };
          }
        } else if (level === 4) {
          form = pick(["addMid", "subMid", "addWin", "winMinus"], rng);
          if (form === "addMid") {
            a = randInt(rng, 12, 79); ans = randInt(rng, 12, 79);
            if ((a % 10) + (ans % 10) > 9 || Math.floor(a / 10) + Math.floor(ans / 10) > 9) continue;
            c = a + ans;
            if (c > 99) continue;
            chosen = { form: form, a: a, b: null, c: c, ans: ans, maxOpt: 100 };
          } else if (form === "subMid") {
            a = randInt(rng, 22, 99); ans = randInt(rng, 11, 60);
            if ((a % 10) < (ans % 10)) continue;
            c = a - ans;
            if (c < 10) continue;
            chosen = { form: form, a: a, b: null, c: c, ans: ans, maxOpt: 100 };
          } else if (form === "addWin") {
            b = randInt(rng, 12, 79); ans = randInt(rng, 12, 79);
            if ((b % 10) + (ans % 10) > 9 || Math.floor(b / 10) + Math.floor(ans / 10) > 9) continue;
            c = b + ans;
            if (c > 99) continue;
            chosen = { form: form, a: null, b: b, c: c, ans: ans, maxOpt: 100 };
          } else {
            b = randInt(rng, 12, 79); c = randInt(rng, 11, 60); ans = b + c;
            if (ans > 99) continue;
            if ((b % 10) + (c % 10) > 9 || Math.floor(b / 10) + Math.floor(c / 10) > 9) continue;
            chosen = { form: form, a: null, b: b, c: c, ans: ans, maxOpt: 100 };
          }
        } else {
          form = pick(["addMidCross", "subMidCross"], rng);
          if (form === "addMidCross") {
            a = randInt(rng, 12, 88);
            ans = randInt(rng, 12, 88);
            if ((a % 10) === 0 || (ans % 10) === 0) continue;
            if ((a % 10) + (ans % 10) < 10) continue;
            c = a + ans;
            if (c > 100) continue;
            chosen = { form: form, a: a, b: null, c: c, ans: ans, maxOpt: 100 };
          } else {
            a = randInt(rng, 22, 99);
            if ((a % 10) === 0 || a - 10 < 12) continue;
            ans = randInt(rng, 12, a - 10);
            if ((ans % 10) <= (a % 10)) continue;
            c = a - ans;
            if (c < 10) continue;
            chosen = { form: form, a: a, b: null, c: c, ans: ans, maxOpt: 100 };
          }
        }
      }
    }
    if (!chosen) chosen = { form: "addMid", a: 36, c: 57, ans: 21, maxOpt: 100 };
    var prompt, visual, wrongOp;
    if (chosen.form === "addWin") {
      prompt = "? + " + chosen.b + " = " + chosen.c + ". Какое число?";
      visual = w4(chosen.c, chosen.b);
      wrongOp = chosen.c + chosen.b;
    } else if (chosen.form === "addMid" || chosen.form === "addMidCross") {
      prompt = chosen.a + " + ? = " + chosen.c + ". Какое число?";
      visual = w4(chosen.c, chosen.a);
      wrongOp = chosen.c + chosen.a;
    } else if (chosen.form === "subMid" || chosen.form === "subMidCross") {
      prompt = chosen.a + " − ? = " + chosen.c + ". Какое число?";
      visual = w4(chosen.a, chosen.c);
      wrongOp = chosen.a + chosen.c;
    } else {
      prompt = "? − " + chosen.b + " = " + chosen.c + ". Какое число?";
      visual = null;
      wrongOp = chosen.c > chosen.b ? chosen.c - chosen.b : null;
    }
    var ans = chosen.ans;
    var candidates = [wrongOp, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2, ans - 2];
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: "choice",
      hint: makeHint("Целое — самое большое число.", [
        "Найди целое и части.",
        "Часть = целое минус другая часть.",
        "Ответ: " + ans + "."
      ]),
      visual: visual
    }, ans, candidates, level <= 2 ? 3 : 4, 1, chosen.maxOpt);
    return { inst: inst, info: infoBase(["f-11", topic, chosen.form, chosen.a || 0, chosen.b || 0, chosen.c], ans) };
  }

  // ---------- f-12: Сравни (темы б, д) ----------
  function buildT12(rng, ctx) {
    var level = ctx.level;
    var topic = ctx.topic === "e" ? "e" : "b";
    var v1, v2, forms1, forms2, kind;
    if (topic === "b") {
      kind = rng() < 0.6 ? "b20" : "bTens";
      if (kind === "b20") {
        v1 = randInt(rng, 4, 18);
        if (rng() < 0.25) v2 = v1;
        else {
          var d = randInt(rng, 1, 12);
          v2 = rng() < 0.5 ? v1 - d : v1 + d;
          if (v2 < 1) v2 = v1 + d;
          if (v2 > 20) v2 = v1 - d;
          if (v2 === v1) v2 = v1 > 10 ? v1 - 5 : v1 + 5;
        }
        forms1 = formsB(v1); forms2 = formsB(v2);
      } else {
        v1 = randInt(rng, 2, 9) * 10;
        if (rng() < 0.25) v2 = v1;
        else v2 = (v1 + (rng() < 0.5 ? -10 : 10));
        if (v2 < 20) v2 = v1 + 10;
        if (v2 > 100) v2 = v1 - 10;
        forms1 = formsB(v1); forms2 = formsB(v2);
      }
    } else {
      if (level === 2) {
        v1 = randInt(rng, 3, 9) * 10;
        if (rng() < 0.25) v2 = v1;
        else v2 = v1 + (rng() < 0.5 ? -10 : 10);
        if (v2 < 30) v2 = v1 + 10;
        if (v2 > 100) v2 = v1 - 10;
        forms1 = formsE(v1, 2); forms2 = formsE(v2, 2);
      } else {
        v1 = randInt(rng, 22, 90);
        if (rng() < 0.25) v2 = v1;
        else {
          var d2 = randInt(rng, 1, 12);
          v2 = rng() < 0.5 ? v1 - d2 : v1 + d2;
          if (v2 < 22 || v2 > 90) v2 = v1 + (v1 <= 56 ? d2 : -d2);
          if (v2 < 22 || v2 > 90) v2 = v1;
        }
        forms1 = formsE(v1, level); forms2 = formsE(v2, level);
      }
    }
    if (!forms1 || !forms2 || !forms1.length || !forms2.length) {
      v1 = 56; v2 = 56; forms1 = ["36 + 20", "60 − 4"]; forms2 = ["36 + 20", "60 − 4"];
    }
    var actual = signOf(v1, v2);
    var preferMisleading = rng() < 2 / 3;
    var e1 = null, e2 = null, fallback = null;
    for (var attempt = 0; attempt < 80; attempt++) {
      var a = pick(forms1, rng);
      var b = pick(forms2, rng);
      if (!a || !b || a === b) continue;
      if (!fallback) fallback = { e1: a, e2: b };
      var naive = signOf(firstNumOf(a), firstNumOf(b));
      if (!preferMisleading || naive !== actual) { e1 = a; e2 = b; break; }
    }
    if (!e1) {
      if (fallback) { e1 = fallback.e1; e2 = fallback.e2; }
      else { e1 = "36 + 20"; e2 = "60 − 4"; v1 = 56; v2 = 56; actual = 0; }
    }
    var sign = signLabel(actual);
    var inst = buildLabelChoice(rng, {
      prompt: "Сравни: " + e1 + " и " + e2 + ". Какой знак?",
      skin: "choice",
      hint: makeHint("Сначала посчитай оба выражения.", [
        e1 + " = " + evalForm(e1) + ".",
        e2 + " = " + evalForm(e2) + ".",
        actual === 0 ? "Оба равны — знак =." : (actual > 0 ? "Левое больше — знак >." : "Левое меньше — знак <.")
      ]),
      visual: w7([
        { kind: "chip", icon: "item/coin", text: e1 },
        { kind: "op", text: "?" },
        { kind: "chip", icon: "item/coin", text: e2 }
      ])
    }, [">", "<", "="], sign);
    return { inst: inst, info: infoBase(["f-12", e1, e2], sign) };
  }

  // ---------- общий поиск цепочки ----------
  function findChain(rng, cfg) {
    for (var attempt = 0; attempt < 600; attempt++) {
      var a = randInt(rng, cfg.minA, cfg.maxA);
      var ops = [], trace = [], cur = a, ok = true, crossed = false;
      for (var i = 0; i < cfg.nOps; i++) {
        var op = rng() < 0.5 ? "+" : "-";
        var val = randInt(rng, cfg.opMin, cfg.opMax);
        var nxt = stepValue(cur, op, val);
        if (nxt === null || nxt < 1 || nxt > cfg.maxValue) { ok = false; break; }
        var nc = op === "+" ? noCrossPlus(cur, val) : noCrossMinus(cur, val);
        if (cfg.noCross && !nc) { ok = false; break; }
        if (stepCrosses(cur, op, val)) crossed = true;
        ops.push({ op: op, val: val });
        trace.push({ from: cur, op: op, val: val, to: nxt });
        cur = nxt;
      }
      if (!ok) continue;
      if (cfg.cross && !crossed) continue;
      var operands = [a];
      for (var j = 0; j < ops.length; j++) operands.push(ops[j].val);
      if (answerIn(cur, operands)) continue;
      return { a: a, ops: ops, trace: trace, ans: cur };
    }
    return null;
  }

  function chainPrompt(chain) {
    var s = String(chain.a);
    for (var i = 0; i < chain.ops.length; i++) {
      s += chain.ops[i].op === "+" ? " + " + chain.ops[i].val : " − " + chain.ops[i].val;
    }
    return s + " = ?";
  }

  function chainSteps(chain) {
    var steps = [];
    for (var i = 0; i < chain.trace.length; i++) {
      var tr = chain.trace[i];
      steps.push(tr.from + (tr.op === "+" ? " + " : " − ") + tr.val + " = " + tr.to + ".");
    }
    return steps;
  }

  // ---------- f-13: Две операции (темы б, д) ----------
  function buildT13(rng, ctx) {
    var level = ctx.level;
    var topic = ctx.topic === "e" ? "e" : "b";
    var chain = null;
    if (topic === "b") {
      var cfgB = {
        minA: level === 5 ? 2 : 2, maxA: level === 5 ? 9 : 12,
        nOps: level === 5 ? 3 : 2,
        opMin: 1, opMax: 9, maxValue: 20, noCross: false, cross: false
      };
      chain = findChain(rng, cfgB);
      if (!chain) {
        if (level === 5) chain = { a: 8, ops: [{ op: "+", val: 7 }, { op: "-", val: 4 }, { op: "+", val: 2 }], trace: [{ from: 8, op: "+", val: 7, to: 15 }, { from: 15, op: "-", val: 4, to: 11 }, { from: 11, op: "+", val: 2, to: 13 }], ans: 13 };
        else chain = { a: 8, ops: [{ op: "+", val: 7 }, { op: "-", val: 4 }], trace: [{ from: 8, op: "+", val: 7, to: 15 }, { from: 15, op: "-", val: 4, to: 11 }], ans: 11 };
      }
    } else if (level === 5) {
      chain = findChain(rng, { minA: 21, maxA: 88, nOps: 3, opMin: 2, opMax: 30, maxValue: 100, noCross: false, cross: false });
      if (!chain) {
        chain = { a: 30, ops: [{ op: "+", val: 20 }, { op: "-", val: 15 }, { op: "+", val: 10 }], trace: [{ from: 30, op: "+", val: 20, to: 50 }, { from: 50, op: "-", val: 15, to: 35 }, { from: 35, op: "+", val: 10, to: 45 }], ans: 45 };
      }
    } else if (level === 4) {
      chain = findChain(rng, { minA: 23, maxA: 89, nOps: 2, opMin: 2, opMax: 30, maxValue: 100, noCross: false, cross: true });
      if (!chain) {
        chain = { a: 28, ops: [{ op: "+", val: 5 }, { op: "-", val: 3 }], trace: [{ from: 28, op: "+", val: 5, to: 33 }, { from: 33, op: "-", val: 3, to: 30 }], ans: 30 };
      }
    } else {
      chain = findChain(rng, { minA: 23, maxA: 89, nOps: 2, opMin: 2, opMax: 50, maxValue: 100, noCross: true, cross: false });
      if (!chain) {
        chain = { a: 53, ops: [{ op: "+", val: 12 }, { op: "-", val: 20 }], trace: [{ from: 53, op: "+", val: 12, to: 65 }, { from: 65, op: "-", val: 20, to: 45 }], ans: 45 };
      }
    }
    var ans = chain.ans;
    var wrongOrder = null;
    if (chain.ops.length === 2) {
      wrongOrder = stepValue(chain.a, chain.ops[1].op, chain.ops[1].val);
    } else {
      var w1 = stepValue(chain.a, chain.ops[1].op, chain.ops[1].val);
      if (w1 !== null) wrongOrder = stepValue(w1, chain.ops[2].op, chain.ops[2].val);
      if (wrongOrder !== null && wrongOrder < 1) wrongOrder = null;
    }
    var candidates = [wrongOrder, chain.trace[0].to, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2, ans - 2];
    var maxOpt = topic === "b" ? 20 : 100;
    var inst = buildNumericChoice(rng, {
      prompt: chainPrompt(chain),
      skin: "road",
      hint: makeHint("Считай по шагам слева направо.", chainSteps(chain).concat(["Ответ: " + ans + "."])),
      visual: w1Range(chain.a, ans, [chain.a])
    }, ans, candidates, level <= 2 ? 3 : 4, 1, maxOpt);
    return { inst: inst, info: infoBase(["f-13", topic, chainPrompt(chain)], ans) };
  }

  // ---------- f-14: Равные группы (тема в) ----------
  function sumRepeated(val, count) {
    var parts = [];
    for (var i = 0; i < count; i++) parts.push(val);
    return parts.join(" + ");
  }

  function buildT14(rng, ctx) {
    var level = ctx.level;
    var m, g, mode, prod, chosen = null;
    for (var attempt = 0; attempt < 600 && !chosen; attempt++) {
      mode = pick(["numeric", "findCard", "notCard"], rng);
      if (level === 1) m = 2;
      else if (level === 2) m = randInt(rng, 3, 4);
      else m = randInt(rng, 5, 6);
      g = randInt(rng, 2, level === 3 ? 6 : 5);
      prod = m * g;
      if (m < 2 || g < 2 || prod > 36) continue;
      if (mode !== "numeric" && m === g) continue;
      if (mode === "numeric") {
        chosen = { mode: mode, m: m, g: g, prod: prod };
      } else {
        var correctForms = [
          { label: g + " × " + m, value: prod },
          { label: m + " × " + g, value: prod },
          { label: sumRepeated(g, m), value: prod }
        ];
        var wrongPool = [
          { label: m + " + " + g, value: m + g },
          { label: (m + 1) + " × " + g, value: (m + 1) * g },
          { label: prod + " + 1", value: prod + 1 },
          { label: prod + " − 1", value: prod - 1 }
        ];
        if (m >= 3) wrongPool.push({ label: (m - 1) + " × " + g, value: (m - 1) * g });
        if (mode === "notCard") {
          var okWrong = [];
          for (var wi = 0; wi < wrongPool.length; wi++) {
            var w = wrongPool[wi];
            if (w.value < 1 || w.value > 100 || w.value === prod) continue;
            okWrong.push(w);
          }
          if (!okWrong.length) continue;
          var wrong = pick(okWrong, rng);
          var allLabels = [];
          var okLabels = true;
          for (var ci = 0; ci < correctForms.length; ci++) {
            if (allLabels.indexOf(correctForms[ci].label) !== -1) okLabels = false;
            allLabels.push(correctForms[ci].label);
          }
          if (allLabels.indexOf(wrong.label) !== -1) okLabels = false;
          if (!okLabels) continue;
          allLabels.push(wrong.label);
          chosen = { mode: mode, m: m, g: g, prod: prod, labels: allLabels, answerLabel: wrong.label };
        } else {
          var correct = pick(correctForms, rng);
          var wrongs = shuffle(wrongPool, rng);
          var picked = [], usedVals = {}, usedLabels = {};
          usedVals[prod] = true;
          usedLabels[correct.label] = true;
          for (var k = 0; k < wrongs.length && picked.length < 3; k++) {
            var cand = wrongs[k];
            if (cand.value < 1 || cand.value > 100) continue;
            if (usedVals[cand.value] || usedLabels[cand.label]) continue;
            usedVals[cand.value] = true;
            usedLabels[cand.label] = true;
            picked.push(cand);
          }
          if (picked.length < 3) continue;
          var labels2 = [correct.label];
          for (var p2 = 0; p2 < picked.length; p2++) labels2.push(picked[p2].label);
          chosen = { mode: mode, m: m, g: g, prod: prod, labels: labels2, answerLabel: correct.label };
        }
      }
    }
    if (!chosen) chosen = { mode: "numeric", m: 2, g: 3, prod: 6 };
    var m2 = chosen.m, g2 = chosen.g, ans = chosen.prod;
    var visual = w6eq(m2, g2, Math.min(m2, 8));
    var inst, signature;
    if (chosen.mode === "numeric") {
      var promptNum = "В " + m2 + " " + plural(m2, "корзину", "корзины", "корзин") +
        " положили по " + g2 + " " + plural(g2, "яблоку", "яблока", "яблок") + ". Сколько всего?";
      var candNum = [m2 + g2, ans - g2, ans + g2, ans - 1, ans + 1, ans + 2, ans - 2];
      inst = buildNumericChoice(rng, {
        prompt: promptNum,
        skin: "garden",
        hint: makeHint("Сложи равные группы.", [
          "В одной корзине " + g2 + " " + plural(g2, "яблоко", "яблока", "яблок") + ".",
          "Корзин " + m2 + ": " + sumRepeated(g2, m2) + " = " + ans + ".",
          "Коротко: " + g2 + " × " + m2 + " = " + ans + "."
        ]),
        visual: visual
      }, ans, candNum, level <= 2 ? 3 : 4, 1, 100);
      signature = "f-14|numeric|" + m2 + "|" + g2 + "=>" + ans;
    } else {
      var promptCard = "В " + m2 + " " + plural(m2, "корзину", "корзины", "корзин") +
        " положили по " + g2 + " " + plural(g2, "яблоку", "яблока", "яблок") +
        (chosen.mode === "notCard" ? ". Что НЕ подходит?" : ". Что подходит?");
      inst = buildLabelChoice(rng, {
        prompt: promptCard,
        skin: "choice",
        hint: makeHint("Проверь значение каждого выражения.", [
          "Равные группы: по " + g2 + " взяли " + m2 + " раз.",
          g2 + " × " + m2 + " = " + ans + ", " + m2 + " × " + g2 + " = " + ans + ".",
          "Сумма " + sumRepeated(g2, m2) + " = " + ans + "."
        ]),
        visual: visual
      }, chosen.labels, chosen.answerLabel);
      var sortedLabels = chosen.labels.slice().sort();
      signature = "f-14|" + chosen.mode + "|" + sortedLabels.join("+") + "=>" + ans;
    }
    return { inst: inst, info: infoBase([signature], ans) };
  }

  // ---------- f-15: Массивы и сетки (тема в) ----------
  function buildT15(rng, ctx) {
    var level = ctx.level;
    var maxN = level === 1 ? 4 : (level === 2 ? 6 : 9);
    var r = randInt(rng, 2, maxN);
    var c = randInt(rng, 2, maxN);
    var ans = r * c;
    var prompt;
    if (level === 3 && rng() < 0.5) {
      prompt = "В " + c + " " + plural(c, "столбце", "столбцах", "столбцах") + " по " + r + " " +
        plural(r, "кочан", "кочана", "кочанов") + ". Сколько всего?";
    } else {
      prompt = "На грядке " + r + " " + plural(r, "ряд", "ряда", "рядов") + " по " + c + " " +
        plural(c, "кочан", "кочана", "кочанов") + ". Сколько всего?";
    }
    var candidates = [r + c, ans + c, (r - 1) * c, (r + 1) * c, ans + 1, ans - 1, ans + r];
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: "garden",
      hint: makeHint("Посчитай ряды и столбцы.", [
        "По рядам: " + r + " раз по " + c + " — это " + ans + ".",
        "По столбцам: " + c + " раз по " + r + " — тоже " + ans + ".",
        r + " × " + c + " = " + ans + "."
      ]),
      visual: w6eq(r, c, Math.min(r, 8))
    }, ans, candidates, level <= 2 ? 3 : 4, 1, 100);
    return { inst: inst, info: infoBase(["f-15", r, c], ans) };
  }

  // ---------- f-16: Удвоение (тема в) ----------
  function buildT16(rng, ctx) {
    var level = ctx.level;
    var n = level === 1 ? randInt(rng, 2, 6) : (level === 2 ? randInt(rng, 7, 10) : randInt(rng, 11, 15));
    var ans = 2 * n;
    var forms = level === 3 ? ["double", "mul", "win"] : ["double", "mul"];
    var form = pick(forms, rng);
    var prompt, candidates, visual;
    var w = n <= 20 ? w6eq(2, n, 2) : null;
    if (form === "double") {
      prompt = "Удвой " + n + ". Сколько будет?";
      candidates = [n + 2, ans + 1, ans - 1, ans + 2, ans - 2, n * n, n];
    } else if (form === "mul") {
      prompt = "2 × " + n + " = ?";
      candidates = [n + 2, ans + 1, ans - 1, ans + 2, ans - 2, n * n, n];
    } else {
      prompt = "? × 2 = " + ans + ". Какое число?";
      candidates = [ans + 1, ans - 1, ans + 2, ans - 2, ans, 2];
      // ответ здесь — n, а не 2n
      var instW = buildNumericChoice(rng, {
        prompt: prompt,
        skin: "choice",
        hint: makeHint("Удвоить — значит взять число два раза.", [
          "Ищи число, которое при удвоении даёт " + ans + ".",
          "Это " + n + ": " + n + " + " + n + " = " + ans + ".",
          "Ответ: " + n + "."
        ]),
        visual: w
      }, n, [n + 1, n - 1, n + 2, n - 2, ans, 2], level <= 2 ? 3 : 4, 1, 100);
      return { inst: instW, info: infoBase(["f-16", n, form], n) };
    }
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: "choice",
      hint: makeHint("Удвой — сложи число само с собой.", [
        n + " + " + n + " = " + ans + ".",
        "Или 2 × " + n + " = " + ans + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w
    }, ans, candidates, level <= 2 ? 3 : 4, 1, 100);
    return { inst: inst, info: infoBase(["f-16", n, form], ans) };
  }

  // ---------- табличные пулы фактов (шаблоны 17–20) ----------
  function factPool17(level) {
    var out = [], b;
    if (level === 1) {
      for (b = 2; b <= 10; b++) out.push("10×" + b);
      for (b = 2; b <= 5; b++) out.push("2×" + b);
      for (b = 2; b <= 10; b += 2) out.push("5×" + b);
    } else {
      var tables = [2, 5, 10];
      for (var i = 0; i < tables.length; i++) {
        for (b = 2; b <= 10; b++) out.push(tables[i] + "×" + b);
      }
    }
    return out;
  }

  function factPool18(level) {
    var out = [], tables = [3, 4], b;
    var minB = level === 2 ? 2 : (level === 3 ? 6 : 2);
    var maxB = level === 2 ? 5 : (level === 3 ? 10 : 10);
    for (var i = 0; i < tables.length; i++) {
      for (b = minB; b <= maxB; b++) out.push(tables[i] + "×" + b);
    }
    return out;
  }

  function factPool19(level) {
    var out = [], tables, b, i;
    if (level === 3) tables = [6, 7];
    else tables = [6, 7, 8, 9];
    var minB = level === 3 ? 2 : 2;
    var maxB = level === 3 ? 5 : (level === 4 ? 9 : 10);
    for (i = 0; i < tables.length; i++) {
      for (b = minB; b <= maxB; b++) out.push(tables[i] + "×" + b);
    }
    return out;
  }

  function factPool20(level) {
    var tables;
    if (level === 2) tables = [2, 5, 10];
    else if (level === 3) tables = [2, 3, 4, 5, 10];
    else if (level === 4) tables = [2, 3, 4, 5, 6, 7, 8, 9];
    else tables = [2, 3, 4, 5, 6, 7, 8, 9, 10];
    var out = [];
    for (var i = 0; i < tables.length; i++) {
      for (var b = 2; b <= 10; b++) {
        if (tables[i] * b <= 100) out.push(tables[i] + "×" + b);
      }
    }
    return out;
  }

  // ---------- f-17: Двойки, пятёрки, десятки (темы в, г) ----------
  function buildT17(rng, ctx) {
    var level = ctx.level;
    var topic = ctx.topic === "c" ? "c" : "d";
    var a, b;
    if (level === 1) {
      a = pick([10, 2, 5], rng);
      if (a === 10) b = randInt(rng, 2, 10);
      else if (a === 2) b = randInt(rng, 2, 5);
      else b = pick([2, 4, 6, 8, 10], rng);
    } else {
      a = pick([2, 5, 10], rng);
      b = randInt(rng, 2, 10);
    }
    var prod = a * b;
    var form = level === 3 ? pick(["direct", "win"], rng) : "direct";
    if (form === "win" && b === a) form = "direct";
    var prompt;
    var ans;
    var candidates;
    if (form === "win") {
      prompt = a + " × ? = " + prod + ". Какое число?";
      ans = b;
      candidates = [b + 1, b - 1, b + 2, b - 2, a, prod];
    } else {
      if (topic === "d") prompt = "Сколько будет " + a + " × " + b + "?";
      else prompt = "По " + a + " взяли " + b + " " + plural(b, "раз", "раза", "раз") + ". Сколько всего?";
      ans = prod;
      if (a === 10) {
        candidates = [b, ans - 10, ans + 10, b + 10, ans + 1, ans - 1, ans + 2];
      } else if (a === 2) {
        candidates = [b + 2, ans - 2, ans + 2, ans + 1, ans - 1, ans + 2, b + a];
      } else {
        candidates = [b + 5, ans - 5, ans + 5, ans + 1, ans - 1, ans + 2, b + a];
      }
    }
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: a === 10 ? "choice" : "bubbles",
      hint: makeHint(a === 10 ? "Умножь на 10 — припиши ноль." : (a === 5 ? "Считай пятёрками." : "Удвой число."), [
        "Умножаем " + a + " × " + b + ".",
        "Считай шагами по " + a + ": " + listNums(a, a * b, a) + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w1Step(a)
    }, ans, candidates, level <= 2 ? 3 : 4, 1, 100);
    var fact = a + "×" + b;
    return {
      inst: inst,
      info: { signature: "f-17|" + topic + "|" + form + "|" + fact + "=>" + ans, answer: ans, fact: fact, factTable: String(a) }
    };
  }

  // ---------- f-18: Таблица ×3–×4 (темы в, г) ----------
  function buildT18(rng, ctx) {
    var level = ctx.level;
    var topic = ctx.topic === "c" ? "c" : "d";
    var minB = level === 2 ? 2 : (level === 3 ? 6 : 2);
    var maxB = level === 2 ? 5 : 10;
    var a = pick([3, 4], rng);
    var b = randInt(rng, minB, maxB);
    var prod = a * b;
    var form = level === 2 ? "direct" : pick(["direct", "win"], rng);
    if (form === "win" && b === a) form = "direct";
    var prompt, ans, candidates;
    if (form === "win") {
      prompt = a + " × ? = " + prod + ". Какое число?";
      ans = b;
      candidates = [b + 1, b - 1, b + 2, b - 2, a, prod];
    } else {
      if (topic === "d") prompt = "Сколько будет " + a + " × " + b + "?";
      else prompt = "По " + a + " взяли " + b + " " + plural(b, "раз", "раза", "раз") + ". Сколько всего?";
      ans = prod;
      candidates = [a + b, a * (b + 1), b > 2 ? a * (b - 1) : null, ans + a, ans - a, ans + 1, ans - 1, ans + 2];
    }
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: "garden",
      hint: makeHint("Считай тройками или четвёрками.", [
        a + " × " + b + " — это повтор " + a + ".",
        "Считай шагами по " + a + ": " + listNums(a, prod, a) + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w6eq(a, b, Math.min(a, 8))
    }, ans, candidates, level <= 2 ? 3 : 4, 1, 100);
    var fact = a + "×" + b;
    return {
      inst: inst,
      info: { signature: "f-18|" + topic + "|" + form + "|" + fact + "=>" + ans, answer: ans, fact: fact, factTable: String(a) }
    };
  }

  // ---------- f-19: Таблица ×6–×9 (тема г) ----------
  function buildT19(rng, ctx) {
    var level = ctx.level;
    var tables = level === 3 ? [6, 7] : [6, 7, 8, 9];
    var maxB = level === 3 ? 5 : (level === 4 ? 9 : 10);
    var a = pick(tables, rng);
    var b = randInt(rng, 2, maxB);
    var prod = a * b;
    var form = level === 5 ? pick(["direct", "win", "two"], rng) : "direct";
    if (form === "win" && b === a) form = "direct";
    var prompt, ans, candidates, c = null;
    if (form === "win") {
      prompt = a + " × ? = " + prod + ". Какое число?";
      ans = b;
      candidates = [b + 1, b - 1, b + 2, b - 2, a, prod];
    } else if (form === "two") {
      var picked = null;
      for (var k = 0; k < 80 && !picked; k++) {
        c = randInt(rng, 2, 10);
        if (c >= prod) continue;
        var r = prod - c;
        if (r < 1 || answerIn(r, [a, b, c])) continue;
        picked = r;
      }
      if (picked === null) { form = "direct"; }
      else {
        ans = picked;
        prompt = a + " × " + b + " − " + c + " = ?";
        candidates = [prod, ans + 1, ans - 1, ans + a, ans - a, ans + 10, ans - 10, ans + 2];
      }
    }
    if (form !== "win" && form !== "two") {
      prompt = "Сколько будет " + a + " × " + b + "?";
      ans = prod;
      candidates = [a + b, b < 10 ? a * (b + 1) : a * (b - 1), b > 2 ? a * (b - 1) : null, ans + a, ans - a, ans + 1, ans - 1, ans + 2];
    }
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: "choice",
      hint: makeHint("Вспомни таблицу или посчитай удобным способом.", [
        a + " × " + b + " = ?",
        "Считай шагами по " + a + ": " + listNums(a, prod, a) + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w1Step(a)
    }, ans, candidates, level <= 2 ? 3 : 4, 1, 100);
    var fact = a + "×" + b;
    return {
      inst: inst,
      info: { signature: "f-19|" + form + "|" + fact + (c ? "|" + c : "") + "=>" + ans, answer: ans, fact: fact, factTable: String(a) }
    };
  }

  // ---------- f-20: Таблица вперемешку (тема г) ----------
  function buildT20(rng, ctx) {
    var level = ctx.level;
    var tables;
    if (level === 2) tables = [2, 5, 10];
    else if (level === 3) tables = [2, 3, 4, 5, 10];
    else if (level === 4) tables = [2, 3, 4, 5, 6, 7, 8, 9];
    else tables = [2, 3, 4, 5, 6, 7, 8, 9, 10];
    var a = pick(tables, rng);
    var b = randInt(rng, 2, 10);
    var ans = a * b;
    var candidates = [a + b, a * (b + 1), b > 2 ? a * (b - 1) : null, ans + a, ans - a, ans + 1, ans - 1, ans + 2, ans - 2];
    var inst = buildNumericChoice(rng, {
      prompt: "Сколько будет " + a + " × " + b + "?",
      skin: "choice",
      hint: makeHint("Найди столбик и строку в таблице.", [
        "Это таблица на " + a + ".",
        "Считай шагами по " + a + ": " + listNums(a, ans, a) + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w1Step(a)
    }, ans, candidates, level <= 2 ? 3 : 4, 1, 100);
    var fact = a + "×" + b;
    return {
      inst: inst,
      info: { signature: "f-20|" + fact + "=>" + ans, answer: ans, fact: fact, factTable: String(a) }
    };
  }

  // ---------- f-21: Умножение и ещё чуть-чуть (темы в, г, д) ----------
  function buildT21(rng, ctx) {
    var level = ctx.level;
    var topic = ctx.topic === "c" ? "c" : (ctx.topic === "e" ? "e" : "d");
    var tables;
    if (level === 3) tables = [2, 5, 10];
    else tables = [3, 4, 5, 6, 7, 8, 9];
    var cMin = level === 3 ? 2 : (level === 4 ? 2 : 10);
    var cMax = level === 3 ? 10 : (level === 4 ? 15 : 20);
    var chosen = null;
    for (var attempt = 0; attempt < 1500 && !chosen; attempt++) {
      var a = pick(tables, rng);
      var b = randInt(rng, 2, 10);
      var prod = a * b;
      if (prod > 100) continue;
      var sign = rng() < 0.5 ? "+" : "-";
      var c = randInt(rng, cMin, cMax);
      if (sign === "-" && c >= prod) continue;
      var ans = sign === "+" ? prod + c : prod - c;
      if (ans < 1 || ans > 100) continue;
      if (prod <= 20 && c <= 20 && ans <= 20) continue;
      if (sign === "-" && level >= 4 && ans < 2) continue;
      if (answerIn(ans, [a, b, c])) continue;
      chosen = { a: a, b: b, prod: prod, c: c, sign: sign, ans: ans };
    }
    if (!chosen) chosen = { a: 6, b: 3, prod: 18, c: 5, sign: "+", ans: 23 };
    var a2 = chosen.a, b2 = chosen.b, c2 = chosen.c, sign2 = chosen.sign, ans2 = chosen.ans, prod2 = chosen.prod;
    var prompt;
    if (topic === "c") {
      var times = plural(b2, "раз", "раза", "раз");
      prompt = sign2 === "+"
        ? "По " + a2 + " взяли " + b2 + " " + times + " и ещё " + c2 + ". Сколько?"
        : "По " + a2 + " взяли " + b2 + " " + times + ", убрали " + c2 + ". Сколько?";
    } else {
      prompt = a2 + " × " + b2 + (sign2 === "+" ? " + " : " − ") + c2 + " = ?";
    }
    var candidates;
    if (sign2 === "+") {
      var wrongOrder = a2 * (b2 + c2) <= 100 ? a2 * (b2 + c2) : null;
      var wrongAdd = a2 + b2 + c2 <= 100 ? a2 + b2 + c2 : null;
      candidates = [wrongOrder, wrongAdd, ans2 + 1, ans2 - 1, ans2 + 10, ans2 - 10, ans2 + 2, ans2 - 2];
    } else {
      var wrongAdd2 = a2 + b2 - c2;
      if (wrongAdd2 < 1 || wrongAdd2 > 100) wrongAdd2 = null;
      candidates = [ans2 + c2, ans2 - c2, ans2 + 1, ans2 - 1, wrongAdd2, ans2 + 2, ans2 - 2, ans2 + 10];
    }
    var visual = topic === "c" ? w6eq(a2, b2, Math.min(a2, 8)) : w1Step(a2);
    var inst = buildNumericChoice(rng, {
      prompt: prompt,
      skin: topic === "c" ? "garden" : "choice",
      hint: makeHint("Сначала умножение, потом сложение или вычитание.", [
        a2 + " × " + b2 + " = " + prod2 + ".",
        prod2 + (sign2 === "+" ? " + " : " − ") + c2 + " = " + ans2 + ".",
        "Ответ: " + ans2 + "."
      ]),
      visual: visual
    }, ans2, candidates, level <= 2 ? 3 : 4, 1, 100);
    return {
      inst: inst,
      info: { signature: "f-21|" + topic + "|" + a2 + "×" + b2 + sign2 + c2 + "=>" + ans2, answer: ans2 }
    };
  }

  function sceneMulPrompt(scene, m, g) {
    return scene.inPlace + " " + m + " " + plural(m, "группа", "группы", "групп") + " по " + g + " " +
      sceneNoun(scene, g) + ". Сколько " + scene.noun[2] + " всего?";
  }

  function lowerFirst(s) {
    if (!s) return "";
    return s.charAt(0).toLowerCase() + s.slice(1);
  }

  // ---------- f-22: Задача в одно действие (темы б, в, г, д) ----------
  function buildT22(rng, ctx) {
    var level = ctx.level;
    var topic = ctx.topic === "b" ? "b" : (ctx.topic === "c" || ctx.topic === "d" ? ctx.topic : "e");
    var scene = pick(SCENES, rng);
    var chosen = null;
    var maxOpt = topic === "b" ? 20 : 100;
    for (var attempt = 0; attempt < 1200 && !chosen; attempt++) {
      var kind, a, b, m, g, ans, prompt;
      if (topic === "c" || topic === "d") {
        m = randInt(rng, 2, 6);
        g = randInt(rng, 2, 5);
        ans = m * g;
        if (ans > 100) continue;
        prompt = sceneMulPrompt(scene, m, g);
        chosen = { kind: "mul", m: m, g: g, ans: ans, prompt: prompt, wrong: m + g !== ans ? m + g : null };
        break;
      }
      if (topic === "b") {
        kind = rng() < 0.5 ? "add" : "sub";
        if (kind === "add") {
          a = randInt(rng, 10, 18); b = randInt(rng, 1, 10);
          ans = a + b;
          if (ans > 20 || ans === a || ans === b) continue;
          prompt = sceneAddPrompt(scene, a, b);
          chosen = { kind: "add", a: a, b: b, ans: ans, prompt: prompt, wrong: a - b > 0 ? a - b : null };
        } else {
          a = randInt(rng, 11, 20); b = randInt(rng, 1, a - 1);
          ans = a - b;
          if (ans < 1 || ans === a || ans === b) continue;
          prompt = sceneSubPrompt(scene, a, b);
          chosen = { kind: "sub", a: a, b: b, ans: ans, prompt: prompt, wrong: a + b <= 20 ? a + b : null };
        }
        break;
      }
      // тема д: +/− до 100
      kind = rng() < 0.5 ? "add" : "sub";
      if (kind === "add") {
        a = randInt(rng, 12, 90);
        b = randInt(rng, 1, 10);
        if (a + b > 100) continue;
        if (level === 3) {
          if ((a % 10) + (b % 10) > 9 || a + b > 99) continue;
          if (a <= 20 && a + b <= 20) continue;
        } else {
          if (b === 10 || (a % 10) + b < 10) continue;
        }
        ans = a + b;
        if (a <= 20 && ans <= 20) continue;
        if (answerIn(ans, [a, b])) continue;
        prompt = sceneAddPrompt(scene, a, b);
        chosen = { kind: "add", a: a, b: b, ans: ans, prompt: prompt, wrong: a - b > 0 ? a - b : null };
      } else {
        a = randInt(rng, 21, 100);
        b = randInt(rng, 1, a - 1);
        ans = a - b;
        if (ans < 1 || answerIn(ans, [a, b])) continue;
        if (level === 3) {
          if ((a % 10) < (b % 10)) continue;
        } else {
          if ((b % 10) <= (a % 10)) continue;
        }
        prompt = sceneSubPrompt(scene, a, b);
        chosen = { kind: "sub", a: a, b: b, ans: ans, prompt: prompt, wrong: a + b <= 100 ? a + b : null };
      }
    }
    if (!chosen) {
      if (topic === "c" || topic === "d") {
        chosen = { kind: "mul", m: 3, g: 4, ans: 12, prompt: sceneMulPrompt(scene, 3, 4), wrong: 7 };
      } else if (topic === "b") {
        chosen = { kind: "add", a: 12, b: 5, ans: 17, prompt: sceneAddPrompt(scene, 12, 5), wrong: 7 };
      } else {
        chosen = { kind: "add", a: 27, b: 6, ans: 33, prompt: sceneAddPrompt(scene, 27, 6), wrong: 21 };
      }
    }
    var ans = chosen.ans;
    var candidates = [chosen.wrong, ans + 1, ans - 1, ans + 10, ans - 10, ans + 2, ans - 2];
    var visual = chosen.kind === "mul" ? w6eq(chosen.m, chosen.g, Math.min(chosen.m, 8))
      : (chosen.kind === "sub" ? w4(chosen.a, chosen.b) : w1Range(chosen.a, ans, [chosen.a]));
    var inst = buildNumericChoice(rng, {
      prompt: chosen.prompt,
      skin: "feeding",
      hint: makeHint("Реши, что происходит: становится больше или меньше?", [
        chosen.kind === "mul" ? "Равные группы — это умножение." : (chosen.kind === "add" ? "Прибыло — значит, сложение." : "Убыло — значит, вычитание."),
        "Составь пример по истории.",
        "Ответ: " + ans + "."
      ]),
      visual: visual
    }, ans, candidates, level <= 2 ? 3 : 4, 1, maxOpt);
    var parts = ["f-22", scene.id, chosen.kind];
    if (chosen.kind === "mul") parts.push(chosen.m, chosen.g); else parts.push(chosen.a, chosen.b);
    return { inst: inst, info: { signature: parts.join("|") + "=>" + ans, answer: ans, scene: scene.id } };
  }

  // ---------- f-23: Задача в два действия (темы б, в, г, д) ----------
  function buildT23(rng, ctx) {
    var level = ctx.level;
    var topic = ctx.topic === "b" ? "b" : (ctx.topic === "c" || ctx.topic === "d" ? ctx.topic : "e");
    var scene = pick(SCENES, rng);
    var maxOpt = topic === "b" ? 20 : 100;
    var chosen = null;
    for (var attempt = 0; attempt < 1600 && !chosen; attempt++) {
      var frame;
      if (topic === "c" || topic === "d") {
        frame = "mul";
        var m = randInt(rng, 2, 6), g = randInt(rng, 2, 5);
        var prod = m * g;
        var sign = rng() < 0.5 ? "+" : "-";
        var cc = randInt(rng, 2, 10);
        var ansM;
        if (sign === "-") {
          if (cc >= prod) continue;
          ansM = prod - cc;
        } else {
          ansM = prod + cc;
        }
        if (ansM < 1 || ansM > 100 || answerIn(ansM, [m, g, cc])) continue;
        var promptM = scene.inPlace + " " + m + " " + plural(m, "группа", "группы", "групп") + " по " + g + " " +
          sceneNoun(scene, g) + ". " + (sign === "+" ? "Добавили " : "Убрали ") + cc +
          (sign === "+" ? ". Сколько стало?" : ". Сколько осталось?");
        chosen = { frame: "mul", m: m, g: g, c: cc, sign: sign, ans: ansM, prompt: promptM, single: prod };
        break;
      }
      frame = pick(["subSub", "addSub", "addAdd"], rng);
      var a, b, c, s1, ans, prompt;
      if (topic === "b") {
        if (frame === "subSub") {
          a = randInt(rng, 6, 20); b = randInt(rng, 1, 9); c = randInt(rng, 1, 9);
          if (a <= b || a - b <= c) continue;
          s1 = a - b; ans = s1 - c;
          if (ans < 1 || s1 > 20 || ans > 20) continue;
          if (level === 4 && !(noCrossMinus(a, b) && noCrossMinus(s1, c))) continue;
          if (level === 5 && (noCrossMinus(a, b) && noCrossMinus(s1, c))) continue;
          prompt = scene.place + " " + scene.was + " " + a + " " + sceneNoun(scene, a) + ". " +
            scene.left + " " + b + ", потом ещё " + c + ". Сколько осталось?";
        } else if (frame === "addSub") {
          a = randInt(rng, 4, 12); b = randInt(rng, 1, 9);
          if (a + b > 20) continue;
          s1 = a + b; c = randInt(rng, 1, s1 - 1); ans = s1 - c;
          if (ans < 1 || ans > 20) continue;
          if (level === 4 && !(noCrossPlus(a, b) && noCrossMinus(s1, c))) continue;
          if (level === 5 && (noCrossPlus(a, b) && noCrossMinus(s1, c))) continue;
          prompt = scene.place + " " + scene.was + " " + a + " " + sceneNoun(scene, a) + ". " +
            scene.came + " " + b + ", потом " + lowerFirst(scene.left) + " " + c + ". Сколько осталось?";
        } else {
          a = randInt(rng, 3, 10); b = randInt(rng, 1, 9); c = randInt(rng, 1, 9);
          s1 = a + b;
          if (s1 > 20) continue;
          ans = s1 + c;
          if (ans > 20) continue;
          if (level === 4 && !(noCrossPlus(a, b) && noCrossPlus(s1, c))) continue;
          if (level === 5 && (noCrossPlus(a, b) && noCrossPlus(s1, c))) continue;
          prompt = scene.place + " " + scene.was + " " + a + " " + sceneNoun(scene, a) + ". " +
            scene.came + " " + b + ", потом ещё " + c + ". Сколько стало?";
        }
        if (answerIn(ans, [a, b, c])) continue;
        var singleB = frame === "subSub" ? (a - c > 0 ? a - c : null) : (a + b);
        chosen = { frame: frame, a: a, b: b, c: c, ans: ans, prompt: prompt, single: singleB, intermediate: s1 };
      } else {
        if (frame === "subSub") {
          a = randInt(rng, 30, 100); b = randInt(rng, 2, 20); c = randInt(rng, 2, 20);
          if (a <= b || a - b <= c) continue;
          s1 = a - b; ans = s1 - c;
          if (ans < 1 || s1 > 100) continue;
          if (level === 4 && !(noCrossMinus(a, b) && noCrossMinus(s1, c))) continue;
          if (level === 5 && (noCrossMinus(a, b) && noCrossMinus(s1, c))) continue;
          prompt = scene.place + " " + scene.was + " " + a + " " + sceneNoun(scene, a) + ". " +
            scene.left + " " + b + ", потом ещё " + c + ". Сколько осталось?";
        } else if (frame === "addSub") {
          a = randInt(rng, 21, 80); b = randInt(rng, 2, 20);
          if (a + b > 100) continue;
          s1 = a + b; c = randInt(rng, 2, 20);
          if (c >= s1) continue;
          ans = s1 - c;
          if (ans < 1) continue;
          if (level === 4 && !(noCrossPlus(a, b) && noCrossMinus(s1, c))) continue;
          if (level === 5 && (noCrossPlus(a, b) && noCrossMinus(s1, c))) continue;
          prompt = scene.place + " " + scene.was + " " + a + " " + sceneNoun(scene, a) + ". " +
            scene.came + " " + b + ", потом " + lowerFirst(scene.left) + " " + c + ". Сколько осталось?";
        } else {
          a = randInt(rng, 21, 70); b = randInt(rng, 2, 20); c = randInt(rng, 2, 20);
          s1 = a + b;
          if (s1 > 100) continue;
          ans = s1 + c;
          if (ans > 100) continue;
          if (level === 4 && !(noCrossPlus(a, b) && noCrossPlus(s1, c))) continue;
          if (level === 5 && (noCrossPlus(a, b) && noCrossPlus(s1, c))) continue;
          prompt = scene.place + " " + scene.was + " " + a + " " + sceneNoun(scene, a) + ". " +
            scene.came + " " + b + ", потом ещё " + c + ". Сколько стало?";
        }
        if (answerIn(ans, [a, b, c])) continue;
        var singleE = frame === "subSub" ? (a - c > 0 ? a - c : null) : (a - c > 0 ? a - c : null);
        if (frame === "addAdd") singleE = a + b;
        if (frame === "addSub") singleE = a + b;
        chosen = { frame: frame, a: a, b: b, c: c, ans: ans, prompt: prompt, single: singleE, intermediate: s1 };
      }
    }
    if (!chosen) {
      if (topic === "c" || topic === "d") {
        chosen = { frame: "mul", m: 3, g: 4, c: 5, sign: "-", ans: 7, single: 12,
          prompt: scene.inPlace + " 3 группы по 4 " + sceneNoun(scene, 4) + ". Убрали 5. Сколько осталось?" };
      } else if (topic === "b") {
        chosen = { frame: "subSub", a: 16, b: 4, c: 3, ans: 9, single: 13, intermediate: 12,
          prompt: scene.place + " " + scene.was + " 16 " + sceneNoun(scene, 16) + ". " + scene.left + " 4, потом ещё 3. Сколько осталось?" };
      } else {
        chosen = { frame: "subSub", a: 56, b: 6, c: 8, ans: 42, single: 48, intermediate: 50,
          prompt: scene.place + " " + scene.was + " 56 " + sceneNoun(scene, 56) + ". " + scene.left + " 6, потом ещё 8. Сколько осталось?" };
      }
    }
    var ans2 = chosen.ans;
    var candidates = [chosen.single, chosen.intermediate, ans2 + 1, ans2 - 1, ans2 + 10, ans2 - 10, ans2 + 2, ans2 - 2];
    var visual = chosen.frame === "mul" ? w6eq(chosen.m, chosen.g, Math.min(chosen.m, 8)) : w1Range(chosen.a, ans2, [chosen.a]);
    var inst = buildNumericChoice(rng, {
      prompt: chosen.prompt,
      skin: "feeding",
      hint: makeHint("Что узнаем сначала? Посчитай первый шаг.", [
        chosen.frame === "mul"
          ? chosen.m + " × " + chosen.g + " = " + (chosen.m * chosen.g) + "."
          : "Шаг 1: " + chosen.intermediate + ".",
        "Шаг 2: " + ans2 + ".",
        "Ответ: " + ans2 + "."
      ]),
      visual: visual
    }, ans2, candidates, level <= 2 ? 3 : 4, 1, maxOpt);
    var parts2 = ["f-23", scene.id, chosen.frame];
    if (chosen.frame === "mul") parts2.push(chosen.m, chosen.g, chosen.c, chosen.sign);
    else parts2.push(chosen.a, chosen.b, chosen.c);
    return { inst: inst, info: { signature: parts2.join("|") + "=>" + ans2, answer: ans2, scene: scene.id } };
  }

  // ---------- f-24: Найди лишнее (темы б, в, г, д) ----------
  function buildT24(rng, ctx) {
    var level = ctx.level;
    var topic = ctx.topic === "b" ? "b" : (ctx.topic === "c" ? "c" : (ctx.topic === "d" ? "d" : "e"));
    var rule = (ctx.opts && (ctx.opts.rule === "expr" || ctx.opts.rule === "eq")) ? ctx.opts.rule : (rng() < 0.5 ? "expr" : "eq");
    var labels = null, answerLabel = null, answerVal = null;
    var eLevel = level === 5 ? 4 : 3;

    function pickNFrom(arr, n, rng2) {
      var sh = shuffle(arr, rng2);
      return sh.slice(0, n);
    }

    if (topic === "c") {
      var n = randInt(rng, 3, 7);
      var V = 2 * n;
      var wrongAbove = rng() < 0.5;
      if (rule === "expr") {
        var forms = [n + " + " + n, n + " × 2", "2 × " + n];
        var wrong = wrongAbove ? (n + " + " + n + " + 1") : (n + " + 2");
        var wVal = wrongAbove ? V + 1 : n + 2;
        if (wVal === V) { wrong = n + " + " + n + " + 1"; wVal = V + 1; }
        labels = forms.concat([wrong]);
        answerLabel = wrong;
        answerVal = wVal;
      } else {
        var t1 = n + " + " + n + " = " + V;
        var t2 = n + " × 2 = " + V;
        var t3 = "2 × " + n + " = " + V;
        var wEq = wrongAbove ? (n + " + " + n + " + 1 = " + V) : (n + " + 2 = " + V);
        labels = [t1, t2, t3, wEq];
        answerLabel = wEq;
        answerVal = wrongAbove ? V + 1 : n + 2;
      }
    } else if (topic === "b") {
      var Vb = randInt(rng, 6, 16);
      if (rule === "expr") {
        var fb = formsB(Vb);
        var chosenForms = null;
        for (var at1 = 0; at1 < 60 && !chosenForms; at1++) {
          var shB = shuffle(fb, rng);
          if (shB.length >= 4) {
            var cand = shB.slice(0, 3);
            var sv = {};
            var okB = true;
            for (var ci = 0; ci < 3; ci++) { if (sv[cand[ci]]) okB = false; sv[cand[ci]] = true; }
            if (okB) chosenForms = cand;
          }
        }
        if (!chosenForms) chosenForms = fb.slice(0, 3);
        var up = rng() < 0.5;
        var dW = randInt(rng, 1, 3);
        var Wb = up ? Vb + dW : Vb - dW;
        if (Wb < 2 || Wb > 20) { Wb = up ? Vb - dW : Vb + dW; }
        if (Wb < 2 || Wb > 20) Wb = up ? Vb - 1 : Vb + 1;
        var fW = formsB(Wb);
        var wExpr = null;
        for (var at2 = 0; at2 < 60 && !wExpr; at2++) {
          var candW = pick(fW, rng);
          if (candW && chosenForms.indexOf(candW) === -1 && evalForm(candW) === Wb && Wb !== Vb) wExpr = candW;
        }
        if (!wExpr) { Wb = Vb === 20 ? Vb - 2 : Vb + 2; fW = formsB(Wb); wExpr = fW[0]; }
        labels = chosenForms.concat([wExpr]);
        answerLabel = wExpr;
        answerVal = Wb;
      } else {
        var fT = formsB(Vb);
        var truths = [];
        for (var a3 = 0; a3 < 80 && truths.length < 3; a3++) {
          var shT = shuffle(fT, rng);
          for (var ti = 0; ti < shT.length && truths.length < 3; ti++) {
            var st = shT[ti] + " = " + Vb;
            if (truths.indexOf(st) === -1) truths.push(st);
          }
        }
        var Vf = randInt(rng, 5, 17);
        var fF = formsB(Vf);
        var formF = pick(fF, rng);
        var wrongShown = rng() < 0.5 ? (Vf + 1 <= 20 ? Vf + 1 : Vf - 1) : (Vf - 1 >= 1 ? Vf - 1 : Vf + 1);
        var falseEq = formF + " = " + wrongShown;
        if (truths.indexOf(falseEq) !== -1) falseEq = fF[0] + " = " + (wrongShown === Vf + 1 ? Vf - 1 : Vf + 1);
        labels = truths.concat([falseEq]);
        answerLabel = falseEq;
        answerVal = Vf;
      }
    } else if (topic === "d") {
      var tablesD;
      if (level === 3) tablesD = [2, 5, 10];
      else if (level === 4) tablesD = [2, 3, 4, 5, 10];
      else tablesD = [2, 3, 4, 5, 6, 7, 8, 9, 10];
      if (rule === "expr") {
        var tablesA = level === 3 ? [2, 5] : [2, 3, 4, 5];
        var aD, bD, VD, okD = false;
        for (var atD = 0; atD < 100 && !okD; atD++) {
          aD = pick(tablesA, rng);
          bD = randInt(rng, 2, 10);
          if (aD === bD) continue;
          VD = aD * bD;
          if (VD < 1 || VD > 100) continue;
          okD = true;
        }
        if (!okD) { aD = 2; bD = 5; VD = 10; }
        var formsD = [aD + " × " + bD, bD + " × " + aD, sumRepeated(bD, aD)];
        var aboveD = rng() < 0.5;
        var wLabelD;
        var wValD;
        if (aboveD) {
          wLabelD = (aD + 1) + " × " + bD;
          wValD = (aD + 1) * bD;
        } else {
          wLabelD = aD + " + " + bD;
          wValD = aD + bD;
        }
        if (wValD === VD || formsD.indexOf(wLabelD) !== -1 || wValD < 1 || wValD > 100) {
          wLabelD = aD + " + " + bD;
          wValD = aD + bD;
          if (wValD === VD) { wLabelD = (aD + 1) + " × " + bD; wValD = (aD + 1) * bD; }
        }
        labels = formsD.concat([wLabelD]);
        answerLabel = wLabelD;
        answerVal = wValD;
      } else {
        var poolEq = factPoolFor("f-24d", level, tablesD);
        var shEq = shuffle(poolEq, rng);
        var trueEqs = [], usedEq = {};
        for (var q = 0; q < shEq.length && trueEqs.length < 3; q++) {
          var parts = shEq[q].split("×");
          var la = parseInt(parts[0], 10), lb = parseInt(parts[1], 10);
          var eqs = la + " × " + lb + " = " + (la * lb);
          if (!usedEq[eqs]) { usedEq[eqs] = true; trueEqs.push(eqs); }
        }
        var la2, lb2, lp, okEq = false;
        for (var atE = 0; atE < 60 && !okEq; atE++) {
          la2 = pick(tablesD, rng); lb2 = randInt(rng, 2, 10);
          lp = la2 * lb2;
          if (lp > 100) continue;
          okEq = true;
        }
        if (!okEq) { la2 = 3; lb2 = 4; lp = 12; }
        var wrongShown2 = rng() < 0.5 ? lp + la2 : lp - la2;
        if (wrongShown2 < 1 || wrongShown2 > 100 || wrongShown2 === lp) wrongShown2 = lp + 1 <= 100 ? lp + 1 : lp - 1;
        var falseEq2 = la2 + " × " + lb2 + " = " + wrongShown2;
        labels = trueEqs.concat([falseEq2]);
        answerLabel = falseEq2;
        answerVal = lp;
      }
    } else {
      // тема д: примеры до 100
      var Vlo = 22, Vhi = 90;
      if (rule === "expr") {
        var Ve = null, formsVe = null;
        for (var atV = 0; atV < 200 && !formsVe; atV++) {
          var candV = randInt(rng, Vlo, Vhi);
          var f = formsE(candV, eLevel);
          if (f.length >= 3) { Ve = candV; formsVe = f; }
        }
        if (!formsVe) { Ve = 56; formsVe = formsE(56, eLevel); }
        var shE = shuffle(formsVe, rng);
        var chosenE = [];
        for (var ce = 0; ce < shE.length && chosenE.length < 3; ce++) {
          if (chosenE.indexOf(shE[ce]) === -1) chosenE.push(shE[ce]);
        }
        while (chosenE.length < 3) chosenE.push(formsVe[chosenE.length]);
        var upE = rng() < 0.5;
        var dE = randInt(rng, 1, 3);
        var We = upE ? Ve + dE : Ve - dE;
        if (We < Vlo || We > Vhi) We = upE ? Ve - dE : Ve + dE;
        if (We < Vlo || We > Vhi) We = upE ? Ve - 1 : Ve + 1;
        var fWe = formsE(We, eLevel);
        var wExprE = null;
        for (var atW = 0; atW < 80 && !wExprE; atW++) {
          var cw = pick(fWe, rng);
          if (cw && chosenE.indexOf(cw) === -1 && evalForm(cw) === We && We !== Ve) wExprE = cw;
        }
        if (!wExprE) {
          We = Ve === Vhi ? Ve - 4 : Ve + 4;
          fWe = formsE(We, eLevel);
          for (var k2 = 0; k2 < fWe.length && !wExprE; k2++) {
            if (chosenE.indexOf(fWe[k2]) === -1 && evalForm(fWe[k2]) === We) wExprE = fWe[k2];
          }
        }
        if (!wExprE) { We = Ve; wExprE = chosenE[0]; }
        labels = chosenE.concat([wExprE]);
        answerLabel = wExprE;
        answerVal = We;
      } else {
        var truthsE = [];
        for (var atT = 0; atT < 120 && truthsE.length < 3; atT++) {
          var vT = randInt(rng, Vlo, Vhi);
          var fT2 = formsE(vT, eLevel);
          if (!fT2.length) continue;
          var stE = pick(fT2, rng) + " = " + vT;
          if (truthsE.indexOf(stE) === -1) truthsE.push(stE);
        }
        while (truthsE.length < 3) truthsE.push("50 + 10 = 60");
        var vF = randInt(rng, Vlo, Vhi);
        var fF2 = formsE(vF, eLevel);
        var formF2 = pick(fF2, rng);
        var shownF = rng() < 0.5 ? vF + 1 : vF - 1;
        if (shownF < 1 || shownF > 100 || shownF === vF) shownF = vF + 1 <= 100 ? vF + 1 : vF - 1;
        var falseE = formF2 + " = " + shownF;
        if (truthsE.indexOf(falseE) !== -1) falseE = formF2 + " = " + (vF + 2 <= 100 ? vF + 2 : vF - 2);
        var prevAns = answerVal;
        labels = truthsE.concat([falseE]);
        answerLabel = falseE;
        answerVal = vF;
      }
    }
    // защита от случайных дублей карточек
    var seenL = {}, dup = false;
    if (!labels || labels.length !== 4) dup = true;
    else {
      for (var li = 0; li < 4; li++) {
        if (!labels[li] || seenL[labels[li]]) { dup = true; break; }
        seenL[labels[li]] = true;
      }
      if (!seenL[answerLabel]) dup = true;
    }
    if (dup) {
      labels = ["6 + 6 = 12", "6 × 2 = 12", "2 × 6 = 12", "6 + 2 = 12"];
      answerLabel = "6 + 2 = 12";
      answerVal = 8;
    }
    var inst = buildLabelChoice(rng, {
      prompt: "Найди лишнюю карточку.",
      skin: "choice",
      hint: makeHint("Посчитай каждую карточку по очереди.", [
        "Три карточки связаны одним правилом.",
        "Одна карточка не подходит к остальным.",
        "Лишняя карточка — та, что отличается."
      ]),
      visual: w7(labels.map(function (lb) { return { kind: "chip", icon: "item/coin", text: lb }; }))
    }, labels, answerLabel);
    var sortedLabels = labels.slice().sort();
    return {
      inst: inst,
      info: {
        signature: "f-24|" + topic + "|" + rule + "|" + sortedLabels.join("+") + "=>" + answerVal,
        answer: answerVal,
        rule: rule
      }
    };
  }

  // ============================================================
  // Шаблоны тем n1/n2/n3 (новые ранние разделы)
  // ============================================================

  function buildMN101(rng, ctx) {
    var a = randInt(rng, 1, 10);
    var inst = buildNumericChoice(rng, {
      prompt: "Сколько цыплят? Посчитай и покажи число",
      skin: "bubbles",
      hint: makeHint("Посчитай цыплят в рамке по одному.", [
        "Считай слева направо: один, два, три…",
        "В рамке " + a + " " + plural(a, "цыплёнок", "цыплёнка", "цыплят") + ".",
        "Ответ: " + a + "."
      ]),
      visual: w2(a, 0, "chick", true)
    }, a, [a - 1, a + 1, a - 2, a + 2], ctx.level <= 2 ? 3 : 4, 1, 10);
    return { inst: inst, info: infoBase(["m-n1-01", a], a) };
  }

  function buildMN102(rng, ctx) {
    var n = randInt(rng, 1, 19);
    var ans = n + 1;
    var inst = buildNumericChoice(rng, {
      prompt: "Какое число сразу после " + n + "?",
      skin: "road",
      hint: makeHint("Шагни вперёд на один: " + n + ", " + ans + ".", [
        "Начни с числа " + n + ".",
        "Один шаг вперёд — на один больше.",
        "Ответ: " + ans + "."
      ]),
      visual: w1Range(n, ans, [n])
    }, ans, [n - 1, n, ans + 1], ctx.level <= 2 ? 3 : 4, 1, 20);
    return { inst: inst, info: infoBase(["m-n1-02", n], ans) };
  }

  function buildMN103(rng, ctx) {
    var n = randInt(rng, 2, 20);
    var ans = n - 1;
    var inst = buildNumericChoice(rng, {
      prompt: "Какое число стоит сразу перед " + n + "?",
      skin: "road",
      hint: makeHint("Шагни назад на один: " + n + ", " + ans + ".", [
        "Начни с числа " + n + ".",
        "Один шаг назад — на один меньше.",
        "Ответ: " + ans + "."
      ]),
      visual: w1Range(ans, n, [n])
    }, ans, [n + 1, n, ans - 1], ctx.level <= 2 ? 3 : 4, 1, 20);
    return { inst: inst, info: infoBase(["m-n1-03", n], ans) };
  }

  function buildMN104(rng, ctx) {
    var n = randInt(rng, 2, 19);
    var side = rng() < 0.5 ? "left" : "right";
    var ans = side === "left" ? n - 1 : n + 1;
    var inst = buildNumericChoice(rng, {
      prompt: side === "left" ? "У числа " + n + " два соседа. Кто слева?" : "У числа " + n + " два соседа. Кто справа?",
      skin: "choice",
      hint: makeHint("Сосед слева на один меньше, справа — на один больше.", [
        side === "left" ? "Слева — на один меньше." : "Справа — на один больше.",
        side === "left" ? n + " − 1 = " + ans + "." : n + " + 1 = " + ans + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w1Range(n - 1, n + 1, [n])
    }, ans, [side === "left" ? n + 1 : n - 1, ans + 1, ans - 1], ctx.level <= 2 ? 3 : 4, 1, 20);
    return { inst: inst, info: infoBase(["m-n1-04", n, side], ans) };
  }

  function buildMN105(rng, ctx) {
    var a = randInt(rng, 1, 19);
    var b = a + randInt(rng, 1, Math.min(8, 20 - a));
    var correct = Math.max(a, b);
    var other = Math.min(a, b);
    var inst = buildNumericChoice(rng, {
      prompt: "Какое из двух чисел больше?",
      skin: "choice",
      hint: makeHint("Больше то число, что стоит правее на ленте.", [
        "Числа растут вправо.",
        "Правее стоит " + correct + ".",
        "Ответ: " + correct + "."
      ]),
      visual: w1Range(a, b, [a, b])
    }, correct, [other, correct + 1, correct - 1 > 0 ? correct - 1 : other + 1], ctx.level <= 2 ? 3 : 4, 1, 20);
    return { inst: inst, info: infoBase(["m-n1-05", a, b], correct) };
  }

  function buildMN201(rng, ctx) {
    var a = randInt(rng, 1, 8);
    var b = randInt(rng, 1, 10 - a);
    var sum = a + b;
    var inst = buildNumericChoice(rng, {
      prompt: a + " + " + b + " = ?",
      skin: "bubbles",
      hint: makeHint("Начни с " + a + " и шагай вперёд.", [
        "Считай от " + a + " дальше.",
        "Прибавь " + b + ".",
        "Ответ: " + sum + "."
      ]),
      visual: w4(sum, a)
    }, sum, [sum - 1, sum + 1, b], ctx.level <= 2 ? 3 : 4, 1, 10);
    return { inst: inst, info: infoBase(["m-n2-01", a, b], sum) };
  }

  function buildMN202(rng, ctx) {
    var b = randInt(rng, 1, 9);
    var ans = 10 - b;
    var inst = buildNumericChoice(rng, {
      prompt: "10 − " + b + " = ?",
      skin: "bubbles",
      hint: makeHint("Зачеркни " + b + " бусин и посчитай оставшиеся.", [
        "Было 10 бусин.",
        "Убрали " + b + ".",
        "Осталось " + ans + "."
      ]),
      visual: w3(10, rangeArr(1, ans, 1), rangeArr(1, b, 1))
    }, ans, [b, ans + 1, ans - 1 > 0 ? ans - 1 : ans + 2], ctx.level <= 2 ? 3 : 4, 1, 10);
    return { inst: inst, info: infoBase(["m-n2-02", b], ans) };
  }

  function buildMN203(rng, ctx) {
    var p = randInt(rng, 1, 9);
    var ans = 10 - p;
    var inst = buildNumericChoice(rng, {
      prompt: p + " + ? = 10. Сколько не хватает?",
      skin: "bubbles",
      hint: makeHint("Дополни " + p + " до 10.", [
        "В рамке уже " + p + ".",
        "Пустых клеточек " + ans + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w2(p, 0, "grain", true)
    }, ans, [p, ans + 1, ans - 1 > 0 ? ans - 1 : ans + 2], ctx.level <= 2 ? 3 : 4, 1, 10);
    return { inst: inst, info: infoBase(["m-n2-03", p], ans) };
  }

  function buildMN204(rng, ctx) {
    var T = randInt(rng, 3, 10);
    var p = randInt(rng, 1, T - 1);
    var ans = T - p;
    var inst = buildNumericChoice(rng, {
      prompt: T + " − " + p + " = ?",
      skin: "choice",
      hint: makeHint("Сколько добавить к " + p + ", чтобы стало " + T + "?", [
        p + " и ещё сколько — это " + T + "?",
        "Проверь: " + p + " + " + ans + " = " + T + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w4(T, p)
    }, ans, [ans + 1, ans - 1 > 0 ? ans - 1 : ans + 2, p], ctx.level <= 2 ? 3 : 4, 1, 10);
    return { inst: inst, info: infoBase(["m-n2-04", T, p], ans) };
  }

  function buildMN205(rng, ctx) {
    var plus = rng() < 0.5;
    var a = plus ? randInt(rng, 1, 9) : randInt(rng, 2, 10);
    var ans = plus ? a + 1 : a - 1;
    var inst = buildNumericChoice(rng, {
      prompt: plus ? "Какое число на один больше, чем " + a + "?" : "Какое число на один меньше, чем " + a + "?",
      skin: "road",
      hint: makeHint(plus ? "Шагни вперёд на один." : "Шагни назад на один.", [
        plus ? "Начни с " + a + " и шагни вперёд." : "Начни с " + a + " и шагни назад.",
        plus ? a + " + 1 = " + ans + "." : a + " − 1 = " + ans + ".",
        "Ответ: " + ans + "."
      ]),
      visual: w1(1, 10, 1, 1, 10, [a], [])
    }, ans, [plus ? a - 1 > 0 ? a - 1 : ans + 1 : a + 1, ans + 1, ans - 1 > 0 ? ans - 1 : ans + 2], ctx.level <= 2 ? 3 : 4, 1, 10);
    return { inst: inst, info: infoBase(["m-n2-05", a, plus ? "p" : "m"], ans) };
  }

  function buildMN301(rng, ctx) {
    var n = randInt(rng, 20, 39);
    var ans = n + 1;
    var inst = buildNumericChoice(rng, {
      prompt: "Какое число сразу после " + n + "?",
      skin: "road",
      hint: makeHint("Шагни вперёд на один: " + n + ", " + ans + ".", [
        "Начни с числа " + n + ".",
        "Один шаг вперёд.",
        "Ответ: " + ans + "."
      ]),
      visual: w1Range(n, ans, [n])
    }, ans, [n - 1, n, ans + 1, ans - 10 > 0 ? ans - 10 : n], ctx.level <= 2 ? 3 : 4, 1, 40);
    return { inst: inst, info: infoBase(["m-n3-01", n], ans) };
  }

  function buildMN302(rng, ctx) {
    var n = randInt(rng, 21, 40);
    var ans = n - 1;
    var inst = buildNumericChoice(rng, {
      prompt: "Какое число стоит сразу перед " + n + "?",
      skin: "road",
      hint: makeHint("Шагни назад на один: " + n + ", " + ans + ".", [
        "Начни с числа " + n + ".",
        "Один шаг назад.",
        "Ответ: " + ans + "."
      ]),
      visual: w1Range(ans, n, [n])
    }, ans, [n + 1, n, ans - 1 > 0 ? ans - 1 : n], ctx.level <= 2 ? 3 : 4, 1, 40);
    return { inst: inst, info: infoBase(["m-n3-02", n], ans) };
  }

  function buildMN303(rng, ctx) {
    var a = randInt(rng, 1, 30);
    var ans = a + 10;
    var inst = buildNumericChoice(rng, {
      prompt: "К числу " + a + " прибавили десять. Сколько стало?",
      skin: "road",
      hint: makeHint("Прибавить десять — один десяток вперёд.", [
        "Десятки увеличиваются на один.",
        "Единицы остаются прежними.",
        a + " + 10 = " + ans + "."
      ]),
      visual: w1Range(a, ans, [a])
    }, ans, [a + 1, ans + 1, ans - 10 > 0 && ans - 10 !== a ? ans - 10 : a + 2], ctx.level <= 2 ? 3 : 4, 1, 40);
    return { inst: inst, info: infoBase(["m-n3-03", a], ans) };
  }

  function buildMN304(rng, ctx) {
    var plus = rng() < 0.5;
    var a = plus ? randInt(rng, 1, 30) : randInt(rng, 11, 40);
    var ans = plus ? a + 10 : a - 10;
    var inst = buildNumericChoice(rng, {
      prompt: plus ? "Какое число на десять больше числа " + a + "?" : "Какое число на десять меньше числа " + a + "?",
      skin: "road",
      hint: makeHint(plus ? "На десять больше — один десяток вперёд." : "На десять меньше — один десяток назад.", [
        plus ? "Прибавь к " + a + " десять." : "Отними от " + a + " десять.",
        "Единицы не меняются.",
        "Ответ: " + ans + "."
      ]),
      visual: w1Range(Math.min(a, ans), Math.max(a, ans), [a])
    }, ans, [a + 1, plus ? ans + 10 <= 40 ? ans + 10 : a : ans - 10 > 0 && ans - 10 !== a ? ans - 10 : a, ans + 1], ctx.level <= 2 ? 3 : 4, 1, 40);
    return { inst: inst, info: infoBase(["m-n3-04", a, plus ? "p" : "m"], ans) };
  }

  function buildMN305(rng, ctx) {
    var a = randInt(rng, 2, 40);
    var b = randInt(rng, 1, a - 1);
    var ans = a - b;
    var inst = buildNumericChoice(rng, {
      prompt: "У Герасима " + a + " яблок, у Пирата " + b + ". На сколько больше?",
      skin: "feeding",
      hint: makeHint("Отними меньшее число из большего.", [
        "У Герасима " + a + ".",
        "У Пирата " + b + ".",
        a + " − " + b + " = " + ans + "."
      ]),
      visual: w4(a, b)
    }, ans, [ans + 1, ans - 1 > 0 ? ans - 1 : ans + 2, Math.min(a + b, 40)], ctx.level <= 2 ? 3 : 4, 1, 40);
    return { inst: inst, info: infoBase(["m-n3-05", a, b], ans) };
  }

  function buildMN306(rng, ctx) {
    var k = randInt(rng, 1, 4);
    var n = 10 * k;
    var inst = buildNumericChoice(rng, {
      prompt: "Сколько десятков в числе " + n + "?",
      skin: "bubbles",
      hint: makeHint("Десяток — это десять. Считай десятками.", [
        "10 — один десяток.",
        "20 — два десятка, 30 — три.",
        "Ответ: " + k + "."
      ]),
      visual: w1Tens([10, 20, 30, 40])
    }, k, [k + 1 <= 4 ? k + 1 : k - 1, k - 1 > 0 ? k - 1 : k + 1, n], ctx.level <= 2 ? 3 : 4, 1, 4);
    return { inst: inst, info: infoBase(["m-n3-06", n], k) };
  }

  // простой пул равенств для f-24 темы г
  function factPoolFor(kind, level, tables) {
    var out = [];
    for (var i = 0; i < tables.length; i++) {
      for (var b = 2; b <= 10; b++) {
        if (tables[i] * b <= 100) out.push(tables[i] + "×" + b);
      }
    }
    return out;
  }

  // ============================================================
  // Метаданные шаблонов 1–24
  // ============================================================
  function computeOptionKey(inst) {
    if (!inst || inst.mode !== "choice" || !Array.isArray(inst.options)) return null;
    var labels = [];
    for (var i = 0; i < inst.options.length; i++) labels.push(inst.options[i].label);
    var sorted = labels.slice().sort();
    if (sorted.length === 3 && sorted[0] === "<" && sorted[1] === "=" && sorted[2] === ">") return null;
    return sorted.join("|");
  }

  function makeTemplate(meta, builder) {
    var minLv = meta.levels[0], maxLv = meta.levels[1];
    function normalize(rng, opts, ctxIn) {
      opts = opts || {};
      var level;
      if (opts.level !== undefined && opts.level !== null) level = opts.level;
      else if (ctxIn && ctxIn.level !== undefined && ctxIn.level !== null) level = ctxIn.level;
      else level = meta.defaultLevel;
      level = clampInt(level, minLv, maxLv);
      var topic;
      if (ctxIn && ctxIn.topic && meta.topics.indexOf(ctxIn.topic) !== -1) topic = ctxIn.topic;
      else if (opts.topic && meta.topics.indexOf(opts.topic) !== -1) topic = opts.topic;
      else topic = meta.topics.length === 1 ? meta.topics[0] : pick(meta.topics, rng);
      return { level: level, topic: topic, opts: opts };
    }
    return {
      id: meta.id,
      section: "f",
      number: meta.number,
      level: meta.defaultLevel,
      title: meta.title,
      subtopic: meta.subtopic,
      mode: meta.mode || "choice",
      engine: meta.engine || "A",
      skin: meta.skin || "choice",
      widget: meta.widget === undefined ? null : meta.widget,
      topics: meta.topics.slice(),
      levels: meta.levels.slice(),
      defaultLevel: meta.defaultLevel,
      generate: function (rng, opts) {
        rng = ensureRng(rng);
        var ctx = normalize(rng, opts || {}, null);
        return builder(rng, ctx).inst;
      },
      _build: function (rng, ctxIn) {
        rng = ensureRng(rng);
        var ctx = normalize(rng, (ctxIn && ctxIn.opts) || {}, ctxIn || {});
        var res = builder(rng, ctx);
        var info = res.info || {};
        info.templateId = meta.id;
        info.topic = ctx.topic;
        info.level = ctx.level;
        if (!info.signature) info.signature = meta.id + "|" + ctx.level + "|" + (info.answer === undefined ? "" : info.answer);
        if (info.optionKey === undefined) info.optionKey = computeOptionKey(res.inst);
        return { instance: res.inst, info: info };
      }
    };
  }

  var TEMPLATE_DEFS = [
    { id: "f-01", number: 1, title: "Шаг по сотне", subtopic: "Порядковый счёт, шаг ±1…±5", topics: ["a"], levels: [1, 3], defaultLevel: 1, engine: "B", skin: "road", builder: buildT01 },
    { id: "f-02", number: 2, title: "Домики числа", subtopic: "Состав числа 5–10", topics: ["b"], levels: [1, 3], defaultLevel: 1, engine: "D", skin: "choice", builder: buildT02 },
    { id: "f-03", number: 3, title: "Через десяток до 20", subtopic: "Сложение и вычитание до 20", topics: ["b"], levels: [1, 4], defaultLevel: 1, engine: "D", skin: "bubbles", builder: buildT03 },
    { id: "f-04", number: 4, title: "Круглые десятки", subtopic: "Кратные 10 до 100", topics: ["e"], levels: [1, 3], defaultLevel: 1, engine: "D", skin: "bubbles", builder: buildT04 },
    { id: "f-05", number: 5, title: "Плюс-минус единички", subtopic: "± однозначное без перехода", topics: ["e"], levels: [1, 3], defaultLevel: 1, engine: "A", skin: "choice", builder: buildT05 },
    { id: "f-06", number: 6, title: "Через десяток", subtopic: "± однозначное с переходом", topics: ["e"], levels: [2, 4], defaultLevel: 2, engine: "B", skin: "road", builder: buildT06 },
    { id: "f-07", number: 7, title: "Десятками туда-обратно", subtopic: "± круглый десяток", topics: ["e"], levels: [1, 3], defaultLevel: 1, engine: "A", skin: "choice", builder: buildT07 },
    { id: "f-08", number: 8, title: "Двузначные без перехода", subtopic: "± двузначные без перехода", topics: ["e"], levels: [3, 5], defaultLevel: 3, engine: "A", skin: "choice", builder: buildT08 },
    { id: "f-09", number: 9, title: "Двузначные с переходом", subtopic: "± двузначные с переходом", topics: ["e"], levels: [5, 5], defaultLevel: 5, engine: "A", skin: "choice", builder: buildT09 },
    { id: "f-10", number: 10, title: "До круглого", subtopic: "Дополнение до 10, десятка, 100", topics: ["b", "e"], levels: [1, 3], defaultLevel: 1, engine: "A", skin: "choice", builder: buildT10 },
    { id: "f-11", number: 11, title: "Пример с окошком", subtopic: "Пропущенное число", topics: ["b", "e"], levels: [2, 5], defaultLevel: 2, engine: "A", skin: "choice", builder: buildT11 },
    { id: "f-12", number: 12, title: "Сравни", subtopic: "Сравнение выражений (знак)", topics: ["b", "e"], levels: [2, 4], defaultLevel: 2, engine: "A", skin: "choice", builder: buildT12 },
    { id: "f-13", number: 13, title: "Две операции", subtopic: "Цепочка из двух действий", topics: ["b", "e"], levels: [2, 5], defaultLevel: 2, engine: "B", skin: "road", builder: buildT13 },
    { id: "f-14", number: 14, title: "Равные группы", subtopic: "Смысл умножения", topics: ["c"], levels: [1, 3], defaultLevel: 1, engine: "A", skin: "garden", builder: buildT14 },
    { id: "f-15", number: 15, title: "Массивы и сетки", subtopic: "Массив, ряды и столбцы", topics: ["c"], levels: [1, 3], defaultLevel: 1, engine: "D", skin: "garden", builder: buildT15 },
    { id: "f-16", number: 16, title: "Удвоение", subtopic: "Удвоение, ×2", topics: ["c"], levels: [1, 3], defaultLevel: 1, engine: "A", skin: "choice", builder: buildT16 },
    { id: "f-17", number: 17, title: "Двойки, пятёрки, десятки", subtopic: "Таблица ×2, ×5, ×10", topics: ["c", "d"], levels: [1, 3], defaultLevel: 1, engine: "D", skin: "bubbles", builder: buildT17 },
    { id: "f-18", number: 18, title: "Таблица ×3–×4", subtopic: "Таблица умножения на 3 и 4", topics: ["d", "c"], levels: [2, 4], defaultLevel: 2, engine: "D", skin: "garden", builder: buildT18 },
    { id: "f-19", number: 19, title: "Таблица ×6–×9", subtopic: "Таблица умножения на 6–9", topics: ["d"], levels: [3, 5], defaultLevel: 3, engine: "A", skin: "choice", builder: buildT19 },
    { id: "f-20", number: 20, title: "Таблица вперемешку", subtopic: "Смешанные табличные случаи", topics: ["d"], levels: [2, 5], defaultLevel: 2, engine: "A", skin: "choice", builder: buildT20 },
    { id: "f-21", number: 21, title: "Умножение и ещё чуть-чуть", subtopic: "a × b ± c", topics: ["c", "d", "e"], levels: [3, 5], defaultLevel: 3, engine: "A", skin: "garden", builder: buildT21 },
    { id: "f-22", number: 22, title: "Задача в одно действие", subtopic: "Задача в одно действие", topics: ["b", "c", "d", "e"], levels: [2, 5], defaultLevel: 2, engine: "D", skin: "feeding", builder: buildT22 },
    { id: "f-23", number: 23, title: "Задача в два действия", subtopic: "Задача в два действия", topics: ["b", "c", "d", "e"], levels: [4, 5], defaultLevel: 4, engine: "D", skin: "feeding", builder: buildT23 },
    { id: "f-24", number: 24, title: "Найди лишнее", subtopic: "Лишняя карточка (выражения/равенства)", topics: ["b", "c", "d", "e"], levels: [3, 5], defaultLevel: 3, engine: "A", skin: "choice", builder: buildT24 }
  ];

  var mixedTemplates = [];
  var TEMPLATE_BY_ID = {};
  for (var ti = 0; ti < TEMPLATE_DEFS.length; ti++) {
    var def = TEMPLATE_DEFS[ti];
    var tpl = makeTemplate(def, def.builder);
    mixedTemplates.push(tpl);
    TEMPLATE_BY_ID[tpl.id] = tpl;
    byId[tpl.id] = tpl;
  }

  // ---------- f-25: Полный микс ----------
  var fullMixTemplate = {
    id: "f-25",
    section: "f",
    number: 25,
    level: 3,
    title: "Полный микс",
    subtopic: "Случайные примерчики по открытым разделам",
    mode: "mixed",
    engine: "A",
    skin: "choice",
    widget: null,
    topics: ["n1", "n2", "n3", "a", "b", "c", "d", "e"],
    levels: [1, 5],
    defaultLevel: 3,
    generate: function (rng, opts) {
      rng = ensureRng(rng);
      opts = opts || {};
      var lv = opts.level === undefined || opts.level === null ? 3 : opts.level;
      var res = C.mixedGenerator.next(rng, {
        level: lv,
        history: opts.history || [],
        availableTopics: opts.availableTopics,
        templates: opts.templates,
        disabledTemplates: opts.disabledTemplates
      });
      return res.instance;
    }
  };
  mixedTemplates.push(fullMixTemplate);
  byId[fullMixTemplate.id] = fullMixTemplate;

  // Внутренние шаблоны новых ранних тем (не входят в 25 позиций раздела f)
  var EXTRA_TEMPLATE_DEFS = [
    { id: "m-n1-01", number: 0, title: "Сколько цыплят?", subtopic: "Счёт до 10 по рамке", topics: ["n1"], levels: [1, 3], defaultLevel: 1, engine: "D", skin: "bubbles", builder: buildMN101 },
    { id: "m-n1-02", number: 0, title: "Число после", subtopic: "Следующее число до 20", topics: ["n1"], levels: [1, 3], defaultLevel: 1, engine: "B", skin: "road", builder: buildMN102 },
    { id: "m-n1-03", number: 0, title: "Число перед", subtopic: "Предыдущее число до 20", topics: ["n1"], levels: [1, 3], defaultLevel: 1, engine: "B", skin: "road", builder: buildMN103 },
    { id: "m-n1-04", number: 0, title: "Соседи числа", subtopic: "Соседи числа до 20", topics: ["n1"], levels: [1, 3], defaultLevel: 2, engine: "A", skin: "choice", builder: buildMN104 },
    { id: "m-n1-05", number: 0, title: "Какое больше", subtopic: "Сравнение чисел до 20", topics: ["n1"], levels: [1, 3], defaultLevel: 2, engine: "A", skin: "choice", builder: buildMN105 },
    { id: "m-n2-01", number: 0, title: "Сложение до 10", subtopic: "a + b ≤ 10", topics: ["n2"], levels: [1, 3], defaultLevel: 1, engine: "D", skin: "bubbles", builder: buildMN201 },
    { id: "m-n2-02", number: 0, title: "Вычитание из 10", subtopic: "10 − b", topics: ["n2"], levels: [1, 3], defaultLevel: 1, engine: "D", skin: "bubbles", builder: buildMN202 },
    { id: "m-n2-03", number: 0, title: "Сколько не хватает до 10", subtopic: "Дополнение до 10", topics: ["n2"], levels: [1, 3], defaultLevel: 1, engine: "D", skin: "bubbles", builder: buildMN203 },
    { id: "m-n2-04", number: 0, title: "Пример из домика", subtopic: "Вычитание в пределах 10", topics: ["n2"], levels: [1, 3], defaultLevel: 1, engine: "D", skin: "choice", builder: buildMN204 },
    { id: "m-n2-05", number: 0, title: "На один больше или меньше", subtopic: "±1 в пределах 10", topics: ["n2"], levels: [1, 3], defaultLevel: 1, engine: "B", skin: "road", builder: buildMN205 },
    { id: "m-n3-01", number: 0, title: "Число после до 40", subtopic: "Следующее число 20–40", topics: ["n3"], levels: [1, 3], defaultLevel: 1, engine: "B", skin: "road", builder: buildMN301 },
    { id: "m-n3-02", number: 0, title: "Число перед до 40", subtopic: "Предыдущее число 21–40", topics: ["n3"], levels: [1, 3], defaultLevel: 1, engine: "B", skin: "road", builder: buildMN302 },
    { id: "m-n3-03", number: 0, title: "Плюс десять", subtopic: "+10 в пределах 40", topics: ["n3"], levels: [1, 3], defaultLevel: 2, engine: "B", skin: "road", builder: buildMN303 },
    { id: "m-n3-04", number: 0, title: "На десять больше или меньше", subtopic: "±10 в пределах 40", topics: ["n3"], levels: [1, 3], defaultLevel: 2, engine: "B", skin: "road", builder: buildMN304 },
    { id: "m-n3-05", number: 0, title: "На сколько больше", subtopic: "Разностное сравнение до 40", topics: ["n3"], levels: [1, 3], defaultLevel: 2, engine: "D", skin: "feeding", builder: buildMN305 },
    { id: "m-n3-06", number: 0, title: "Сколько десятков", subtopic: "Десятки в круглых числах до 40", topics: ["n3"], levels: [1, 3], defaultLevel: 1, engine: "D", skin: "bubbles", builder: buildMN306 }
  ];

  var mixedExtraTemplates = [];
  for (var xi = 0; xi < EXTRA_TEMPLATE_DEFS.length; xi++) {
    var xdef = EXTRA_TEMPLATE_DEFS[xi];
    var xtpl = makeTemplate(xdef, xdef.builder);
    xtpl.extra = true;
    mixedExtraTemplates.push(xtpl);
    TEMPLATE_BY_ID[xtpl.id] = xtpl;
    byId[xtpl.id] = xtpl;
  }

  // ============================================================
  // Общий генератор F.Content.mixedGenerator
  // ============================================================
  var TOPIC_WEIGHTS = { n1: 10, n2: 18, n3: 14, a: 10, b: 18, c: 16, d: 24, e: 32 };
  var TOPIC_ORDER = ["n1", "n2", "n3", "a", "b", "c", "d", "e"];
  var TOPIC_TEMPLATES = {
    n1: ["m-n1-01", "m-n1-02", "m-n1-03", "m-n1-04", "m-n1-05"],
    n2: ["m-n2-01", "m-n2-02", "m-n2-03", "m-n2-04", "m-n2-05"],
    n3: ["m-n3-01", "m-n3-02", "m-n3-03", "m-n3-04", "m-n3-05", "m-n3-06"],
    a: ["f-01"],
    b: ["f-02", "f-03", "f-10", "f-11", "f-12", "f-13", "f-22", "f-23", "f-24"],
    c: ["f-14", "f-15", "f-16", "f-17", "f-18", "f-21", "f-22", "f-23", "f-24"],
    d: ["f-17", "f-18", "f-19", "f-20", "f-21", "f-22", "f-23", "f-24"],
    e: ["f-04", "f-05", "f-06", "f-07", "f-08", "f-09", "f-10", "f-11", "f-12", "f-13", "f-21", "f-22", "f-23", "f-24"]
  };

  // Темы, доступные для смешанного тренажёра по открытым разделам (fail-closed: не-массив → пусто)
  function resolveAvailableTopics(unlockedSectionIds) {
    if (!Array.isArray(unlockedSectionIds)) return [];
    var out = [];
    for (var i = 0; i < TOPIC_ORDER.length; i++) {
      if (unlockedSectionIds.indexOf(TOPIC_ORDER[i]) !== -1) out.push(TOPIC_ORDER[i]);
    }
    return out;
  }

  // availableTopics: undefined — прежнее поведение (все темы); null/[]/не-массив — пусто (fail-closed)
  function allowedTopicsOf(opts) {
    if (!opts || opts.availableTopics === undefined) return TOPIC_ORDER.slice();
    var raw = opts.availableTopics;
    if (!Array.isArray(raw)) return [];
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var t = raw[i];
      if (TOPIC_ORDER.indexOf(t) !== -1 && out.indexOf(t) === -1) out.push(t);
    }
    return out;
  }

  function factPool(templateId, level) {
    if (templateId === "f-17") return factPool17(level);
    if (templateId === "f-18") return factPool18(level);
    if (templateId === "f-19") return factPool19(level);
    if (templateId === "f-20") return factPool20(level);
    return [];
  }

  function factWindow(templateId, level) {
    var pool = factPool(templateId, level);
    if (!pool.length) return 0;
    return Math.min(15, Math.floor(pool.length / 2));
  }

  function templateSupports(tpl, level) {
    return tpl && level >= tpl.levels[0] && level <= tpl.levels[1];
  }

  function isMathValid(inst, info) {
    if (!inst || typeof inst !== "object") return false;
    if (typeof inst.prompt !== "string" || !inst.prompt) return false;
    if (inst.mode !== "choice") return false;
    if (!Array.isArray(inst.options) || !inst.options.length) return false;
    var labels = {}, i;
    var allNumeric = true;
    var signs = true;
    for (i = 0; i < inst.options.length; i++) {
      var lab = inst.options[i] && inst.options[i].label;
      if (typeof lab !== "string" || !lab) return false;
      if (labels[lab]) return false;
      labels[lab] = true;
      if (!/^\d+$/.test(lab)) allNumeric = false;
      if (lab !== ">" && lab !== "<" && lab !== "=") signs = false;
    }
    var correctCount = 0;
    for (i = 0; i < inst.options.length; i++) {
      if (inst.options[i].id === inst.answerId) correctCount++;
    }
    if (correctCount !== 1) return false;
    if (allNumeric) {
      if (inst.options.length !== 3 && inst.options.length !== 4) return false;
      var vals = {};
      for (i = 0; i < inst.options.length; i++) {
        var n = parseInt(inst.options[i].label, 10);
        if (n < 1 || n > 100) return false;
        if (vals[n]) return false;
        vals[n] = true;
      }
    } else if (signs) {
      if (inst.options.length !== 3) return false;
    } else {
      if (inst.options.length !== 4) return false;
    }
    return true;
  }

  function buildAccept(cand, history, cfg, level) {
    var info = cand.info || {};
    var i;
    if (cfg.sig > 0 && info.signature) {
      for (i = Math.max(0, history.length - cfg.sig); i < history.length; i++) {
        if (history[i].signature === info.signature) return false;
      }
    }
    if (cfg.answer > 0 && info.answer !== undefined && info.answer !== null) {
      for (i = Math.max(0, history.length - cfg.answer); i < history.length; i++) {
        if (history[i].answer === info.answer) return false;
      }
    }
    if (cfg.option > 0 && info.optionKey) {
      for (i = Math.max(0, history.length - cfg.option); i < history.length; i++) {
        if (history[i].optionKey === info.optionKey) return false;
      }
    }
    if (cfg.keepRepeat && history.length >= 2) {
      var h1 = history[history.length - 1], h2 = history[history.length - 2];
      if (h1.templateId === info.templateId && h2.templateId === info.templateId) return false;
      if (h1.topic === info.topic && h2.topic === info.topic) return false;
    }
    if (info.templateId === "f-24" && history.length >= 1) {
      var last = history[history.length - 1];
      if (last.templateId === "f-24" && last.rule && info.rule && last.rule === info.rule) return false;
    }
    if (info.scene && cfg.sceneK > 0) {
      for (i = Math.max(0, history.length - cfg.sceneK); i < history.length; i++) {
        if (history[i].scene === info.scene) return false;
      }
    }
    if (info.fact) {
      var pool = factPool(info.templateId, level);
      if (pool.length) {
        var F = Math.min(15, Math.floor(pool.length / 2));
        var Fuse = cfg.half ? Math.max(1, Math.floor(F / 2)) : F;
        if (Fuse > 0) {
          var recentFacts = [];
          for (i = history.length - 1; i >= 0 && recentFacts.length < Fuse; i--) {
            if (history[i].templateId === info.templateId && history[i].fact) recentFacts.push(history[i].fact);
          }
          if (recentFacts.indexOf(info.fact) !== -1) return false;
        }
      }
    }
    if (info.templateId === "f-20" && info.factTable && cfg.keepRepeat) {
      var recentTables = [];
      for (i = history.length - 1; i >= 0 && recentTables.length < 2; i--) {
        if (history[i].templateId === "f-20" && history[i].factTable) recentTables.push(history[i].factTable);
      }
      if (recentTables.length === 2 && recentTables[0] === info.factTable && recentTables[1] === info.factTable) return false;
    }
    return true;
  }

  var RELAX_STAGES = [
    { sig: 20, answer: 4, option: 10, half: false, sceneK: 8, keepRepeat: true },
    { sig: 10, answer: 4, option: 10, half: false, sceneK: 8, keepRepeat: true },
    { sig: 5, answer: 4, option: 10, half: false, sceneK: 8, keepRepeat: true },
    { sig: 5, answer: 4, option: 10, half: true, sceneK: 4, keepRepeat: true },
    { sig: 0, answer: 4, option: 0, half: true, sceneK: 0, keepRepeat: true },
    { sig: 0, answer: 0, option: 0, half: true, sceneK: 0, keepRepeat: false }
  ];

  function eligibleByTopic(level, opts, repeatFree, history) {
    var allowedTopics = allowedTopicsOf(opts);
    var onlyTemplates = Array.isArray(opts.templates) ? opts.templates : null;
    var disabled = Array.isArray(opts.disabledTemplates) ? opts.disabledTemplates : [];
    var out = {};
    for (var i = 0; i < TOPIC_ORDER.length; i++) {
      var topic = TOPIC_ORDER[i];
      if (allowedTopics.indexOf(topic) === -1) continue;
      if (!(TOPIC_WEIGHTS[topic] > 0)) continue;
      var list = TOPIC_TEMPLATES[topic];
      var avail = [];
      for (var j = 0; j < list.length; j++) {
        var id = list[j];
        if (onlyTemplates && onlyTemplates.indexOf(id) === -1) continue;
        if (disabled.indexOf(id) !== -1) continue;
        var tpl = TEMPLATE_BY_ID[id];
        if (!templateSupports(tpl, level)) continue;
        if (repeatFree && history.length >= 2) {
          var h1 = history[history.length - 1], h2 = history[history.length - 2];
          if (h1.templateId === id && h2.templateId === id) continue;
        }
        avail.push(id);
      }
      if (!avail.length) continue;
      if (repeatFree && history.length >= 2) {
        var t1 = history[history.length - 1], t2 = history[history.length - 2];
        if (t1.topic === topic && t2.topic === topic) continue;
      }
      out[topic] = avail;
    }
    return out;
  }

  function weightedTopic(rng, eligible) {
    var total = 0, i, t;
    for (i = 0; i < TOPIC_ORDER.length; i++) {
      t = TOPIC_ORDER[i];
      if (eligible[t]) total += TOPIC_WEIGHTS[t];
    }
    if (total <= 0) {
      for (i = 0; i < TOPIC_ORDER.length; i++) {
        if (eligible[TOPIC_ORDER[i]]) return TOPIC_ORDER[i];
      }
      return null;
    }
    var r = rng() * total;
    var acc = 0;
    for (i = 0; i < TOPIC_ORDER.length; i++) {
      t = TOPIC_ORDER[i];
      if (!eligible[t]) continue;
      acc += TOPIC_WEIGHTS[t];
      if (r < acc) return t;
    }
    for (i = TOPIC_ORDER.length - 1; i >= 0; i--) {
      if (eligible[TOPIC_ORDER[i]]) return TOPIC_ORDER[i];
    }
    return null;
  }

  // Надёжный запасной шаблон только из разрешённых тем; при пустом списке — null.
  function fallbackBuild(rng, topics) {
    var allowed = Array.isArray(topics) ? topics : [];
    if (!allowed.length) return null;
    for (var ti = 0; ti < TOPIC_ORDER.length; ti++) {
      var topic = TOPIC_ORDER[ti];
      if (allowed.indexOf(topic) === -1) continue;
      var list = TOPIC_TEMPLATES[topic] || [];
      for (var j = 0; j < list.length; j++) {
        var tpl = TEMPLATE_BY_ID[list[j]];
        if (!tpl) continue;
        var lv = clampInt(tpl.levels ? tpl.levels[0] : 1, 1, 5);
        for (var attempt = 0; attempt < 4; attempt++) {
          var built = null;
          try { built = tpl._build(rng, { level: lv, topic: topic }); } catch (err) { built = null; }
          if (!built || !isMathValid(built.instance, built.info)) continue;
          var info = built.info || {};
          info.templateId = tpl.id;
          info.topic = topic;
          info.level = lv;
          info.relaxed = 6;
          info.attempts = attempt + 1;
          info.fallback = true;
          if (!info.signature) info.signature = "fallback|" + tpl.id + "|" + lv;
          return { instance: built.instance, meta: info };
        }
      }
    }
    return null;
  }

  function next(rng, opts) {
    rng = ensureRng(rng);
    opts = opts || {};
    var topics = allowedTopicsOf(opts);
    if (!topics.length) return null;
    var level = clampInt(opts.level === undefined || opts.level === null ? 3 : opts.level, 1, 5);
    var rawHistory = Array.isArray(opts.history) ? opts.history : [];
    var history = rawHistory.slice(-20);

    for (var s = 0; s < RELAX_STAGES.length; s++) {
      var cfg = RELAX_STAGES[s];
      for (var attempt = 0; attempt < 20; attempt++) {
        var eligible = eligibleByTopic(level, opts, cfg.keepRepeat, history);
        var hasAny = false;
        for (var k in eligible) if (Object.prototype.hasOwnProperty.call(eligible, k)) hasAny = true;
        if (!hasAny) eligible = eligibleByTopic(level, opts, false, history);
        var topic = weightedTopic(rng, eligible);
        if (!topic) break;
        var tplId = pick(eligible[topic], rng);
        var tpl = TEMPLATE_BY_ID[tplId];
        if (!tpl) continue;
        var built;
        try {
          built = tpl._build(rng, { level: level, topic: topic });
        } catch (err) {
          built = null;
        }
        if (!built || !isMathValid(built.instance, built.info)) continue;
        if (buildAccept(built, history, cfg, level)) {
          built.info.relaxed = s;
          built.info.attempts = attempt + 1;
          built.info.fallback = false;
          return { instance: built.instance, meta: built.info };
        }
      }
    }
    return fallbackBuild(rng, topics);
  }

  C.mixedTemplates = mixedTemplates;
  C.mixedExtraTemplates = mixedExtraTemplates;
  C.mixedGenerator = {
    TOPIC_WEIGHTS: TOPIC_WEIGHTS,
    TOPIC_ORDER: TOPIC_ORDER,
    TOPIC_TEMPLATES: TOPIC_TEMPLATES,
    resolveAvailableTopics: resolveAvailableTopics,
    allowedTopics: allowedTopicsOf,
    fallback: function (rng, topics) { return fallbackBuild(ensureRng(rng), topics); },
    SIGNATURE_WINDOW: 20,
    ANSWER_WINDOW: 4,
    OPTION_WINDOW: 10,
    SCENE_WINDOW: 8,
    MAX_ATTEMPTS: 20,
    RELAX_STAGES: RELAX_STAGES,
    SCENE_POOL: SCENES.map(function (sc) { return sc.id; }),
    factPool: factPool,
    factWindow: factWindow,
    optionKey: computeOptionKey,
    next: next
  };

  if (typeof C.registerExercises === "function") {
    C.registerExercises(mentalExercises.concat(mixedTemplates));
  }

  // на случай отсутствия core/content.js: собственный реестр
  if (!C.mentalById) {
    C.mentalById = {};
    for (var mi = 0; mi < mentalExercises.length; mi++) C.mentalById[mentalExercises[mi].id] = mentalExercises[mi];
  }

})(window.Ferma = window.Ferma || {});
