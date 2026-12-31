(function () {
  "use strict";

  var F = window.Ferma || {};
  var C = F.Content || {};
  window.FermaTests = window.FermaTests || [];

  function reg(name, fn) {
    window.FermaTests.push({ name: name, fn: fn });
  }

  function assert(cond, msg) {
    if (!cond) throw new Error(msg || "Проверка не прошла");
  }

  function ck(cond, msg) {
    if (!cond) throw new Error(msg || "Проверка не прошла");
  }

  function ckEq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error((msg || "значение") + ": ожидалось " + JSON.stringify(expected) + ", получено " + JSON.stringify(actual));
    }
  }

  function deepEq(actual, expected, msg) {
    var a = JSON.stringify(actual), b = JSON.stringify(expected);
    if (a !== b) throw new Error((msg || "объекты не равны") + ": ожидалось " + b + ", получено " + a);
  }

  var SEEDS = 200;

  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedFor(base, s) {
    return ((s + 1) * 2654435761 + (base + 1) * 40503 + 12345) >>> 0;
  }

  function strictWordCount(s) {
    var parts = String(s == null ? "" : s).split(/\s+/);
    var n = 0;
    for (var i = 0; i < parts.length; i++) {
      if (/[0-9A-Za-zА-Яа-яЁё]/.test(parts[i])) n++;
    }
    return n;
  }

  function numbersIn(s) {
    var out = [];
    var re = /\d+/g, m;
    s = String(s == null ? "" : s);
    while ((m = re.exec(s)) !== null) out.push(parseInt(m[0], 10));
    return out;
  }

  function answerLabel(inst) {
    for (var i = 0; i < inst.options.length; i++) {
      if (inst.options[i].id === inst.answerId) return inst.options[i].label;
    }
    return null;
  }

  function answerNum(inst) {
    var l = answerLabel(inst);
    return l === null ? NaN : Number(l);
  }

  function optionLabels(inst) {
    return inst.options.map(function (o) { return o.label; });
  }

  function uniq(arr) {
    var seen = {}, out = [];
    for (var i = 0; i < arr.length; i++) {
      if (!seen[arr[i]]) { seen[arr[i]] = true; out.push(arr[i]); }
    }
    return out;
  }

  function sameSet(a, b) {
    a = a.slice().sort();
    b = b.slice().sort();
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  // ---------- разбор выражений ----------
  function evalExpr(expr) {
    var s = String(expr).trim();
    var m = s.match(/^(\d+)\s*×\s*(\d+)$/);
    if (m) return parseInt(m[1], 10) * parseInt(m[2], 10);
    m = s.match(/^(\d+)\s*\+\s*(\d+)$/);
    if (m) return parseInt(m[1], 10) + parseInt(m[2], 10);
    m = s.match(/^(\d+)\s*−\s*(\d+)$/);
    if (m) return parseInt(m[1], 10) - parseInt(m[2], 10);
    if (/^\d+(\s*\+\s*\d+)+$/.test(s)) {
      var parts = s.split(/\s*\+\s*/);
      var sum = 0;
      for (var i = 0; i < parts.length; i++) sum += parseInt(parts[i], 10);
      return sum;
    }
    return NaN;
  }

  function evalEquality(label) {
    var m = String(label).match(/^(.+?)\s*=\s*(\d+)$/);
    if (!m) return { ok: false, isTrue: false, value: NaN, shown: NaN };
    var v = evalExpr(m[1]);
    var shown = parseInt(m[2], 10);
    return { ok: isFinite(v), isTrue: v === shown, value: v, shown: shown, expr: m[1] };
  }

  function parseWindowPrompt(prompt) {
    // возвращает {left, op, right, c, hidden} для "a op ? = c" и "? op b = c"
    var m = String(prompt).match(/^(\?|\d+)\s*([+\-−×])\s*(\?|\d+)\s*=\s*(\d+)/);
    if (!m) return null;
    return { left: m[1], op: m[2], right: m[3], c: parseInt(m[4], 10) };
  }

  function computeWindow(w) {
    var L = w.left === "?" ? null : parseInt(w.left, 10);
    var R = w.right === "?" ? null : parseInt(w.right, 10);
    if (w.op === "+") {
      if (L === null) return w.c - R;
      if (R === null) return w.c - L;
      return L + R;
    }
    if (w.op === "−" || w.op === "-") {
      if (L === null) return w.c + R;
      if (R === null) return L - w.c;
      return L - R;
    }
    if (w.op === "×") {
      if (L === null) return w.c / R;
      if (R === null) return w.c / L;
      return L * R;
    }
    return NaN;
  }

  function parseChain(prompt) {
    var m = String(prompt).match(/^(\d+(?:\s*[+\-−]\s*\d+)+)\s*=\s*\?$/);
    if (!m) return null;
    var tokens = m[1].replace(/−/g, "-").split(/\s+/);
    var a = parseInt(tokens[0], 10);
    var ops = [];
    for (var i = 1; i < tokens.length; i += 2) {
      ops.push({ op: tokens[i], val: parseInt(tokens[i + 1], 10) });
    }
    var cur = a, trace = [];
    for (var j = 0; j < ops.length; j++) {
      var next = ops[j].op === "+" ? cur + ops[j].val : cur - ops[j].val;
      trace.push({ cur: cur, op: ops[j].op, val: ops[j].val, next: next });
      cur = next;
    }
    return { a: a, ops: ops, trace: trace, ans: cur };
  }

  // ---------- валидация виджетов ----------
  function checkInt(v, msg) {
    ck(typeof v === "number" && isFinite(v) && Math.floor(v) === v, msg + " (не целое: " + v + ")");
  }

  function validateWidget(visual, tag) {
    if (visual === null || visual === undefined) return;
    ck(visual && typeof visual === "object", tag + ": visual не объект");
    var d = visual.data;
    ck(d && typeof d === "object", tag + ": нет data виджета");
    var i;
    if (visual.widget === "W1") {
      ["min", "max", "step", "windowStart", "windowEnd"].forEach(function (k) { checkInt(d[k], tag + ": W1." + k); });
      ck(d.step > 0, tag + ": W1.step");
      ck(d.min >= 0 && d.max <= 100, tag + ": W1 лента вне 0..100");
      ck(d.windowStart <= d.windowEnd, tag + ": W1 окно");
      ck((d.windowStart - d.min) % d.step === 0 && (d.windowEnd - d.windowStart) % d.step === 0, tag + ": W1 шаг окна");
      var count = (d.windowEnd - d.windowStart) / d.step + 1;
      ck(count >= 10 && count <= 12, tag + ": W1 окно из " + count + " чисел");
      ["markers", "highlight"].forEach(function (k) {
        ck(Array.isArray(d[k]), tag + ": W1." + k);
        for (var j = 0; j < d[k].length; j++) {
          var n = d[k][j];
          checkInt(n, tag + ": W1." + k);
          ck(n >= d.windowStart && n <= d.windowEnd, tag + ": W1." + k + " " + n + " вне окна");
          ck((n - d.windowStart) % d.step === 0, tag + ": W1." + k + " " + n + " не на шаге");
        }
      });
    } else if (visual.widget === "W2") {
      checkInt(d.left, tag + ": W2.left");
      checkInt(d.right, tag + ": W2.right");
      ck(d.left >= 0 && d.left <= 10 && d.right >= 0 && d.right <= 10, tag + ": W2 вне 0..10");
      ck(["chick", "grain", "egg", "apple", "carrot", "coin"].indexOf(d.item) !== -1, tag + ": W2.item");
      ck(typeof d.showEmpty === "boolean", tag + ": W2.showEmpty");
    } else if (visual.widget === "W3") {
      checkInt(d.count, tag + ": W3.count");
      ck(d.count >= 0 && d.count <= 20, tag + ": W3.count вне 0..20");
      ["highlight", "crossed"].forEach(function (k) {
        ck(Array.isArray(d[k]), tag + ": W3." + k);
        for (var j = 0; j < d[k].length; j++) {
          ck(d[k][j] >= 1 && d[k][j] <= 20, tag + ": W3." + k + " вне 1..20");
        }
      });
    } else if (visual.widget === "W4") {
      checkInt(d.whole, tag + ": W4.whole");
      checkInt(d.known, tag + ": W4.known");
      ck(d.unknown === true, tag + ": W4.unknown");
      ck(d.whole > d.known && d.known >= 1 && d.whole <= 100, tag + ": W4 whole/known");
    } else if (visual.widget === "W5") {
      ck(Array.isArray(d.highlight) && Array.isArray(d.missing), tag + ": W5 массивы");
      for (i = 0; i < d.highlight.length; i++) {
        var h = d.highlight[i];
        checkInt(h.row, tag + ": W5.highlight.row");
        checkInt(h.col, tag + ": W5.highlight.col");
        ck(h.row >= 0 && h.row <= 9 && h.col >= 0 && h.col <= 9, tag + ": W5.highlight вне 0..9");
      }
      for (i = 0; i < d.missing.length; i++) {
        var mi = d.missing[i];
        ck(mi.row >= 0 && mi.row <= 9 && mi.col >= 0 && mi.col <= 9, tag + ": W5.missing вне 0..9");
        ckEq(mi.value, mi.row * 10 + mi.col + 1, tag + ": W5.missing.value");
      }
    } else if (visual.widget === "W6") {
      ck(Array.isArray(d.groups) && d.groups.length >= 1, tag + ": W6.groups");
      var firstCount = null;
      for (i = 0; i < d.groups.length; i++) {
        var g = d.groups[i];
        checkInt(g.count, tag + ": W6.count");
        ck(g.count >= 0 && g.count <= 20, tag + ": W6.count вне 0..20");
        if (firstCount === null) firstCount = g.count;
        ck(g.count === firstCount, tag + ": W6 группы не равны");
      }
      if (d.columns !== undefined) ck(d.columns >= 1 && d.columns <= 8, tag + ": W6.columns");
    } else if (visual.widget === "W7") {
      ck(Array.isArray(d.items) && d.items.length >= 1, tag + ": W7.items");
      for (i = 0; i < d.items.length; i++) {
        var wi = d.items[i];
        ck(wi && typeof wi === "object", tag + ": W7 item");
        ck(typeof wi.text === "string" && wi.text.length > 0, tag + ": W7 item.text");
        if (wi.kind !== "op") ck(wi.kind === "chip" || wi.kind === undefined, tag + ": W7 kind");
      }
    } else {
      throw new Error(tag + ": неизвестный виджет " + visual.widget);
    }
  }

  // ---------- числовая безопасность ----------
  function visibleStrings(inst) {
    var out = [inst.prompt, inst.speech];
    if (Array.isArray(inst.options)) for (var i = 0; i < inst.options.length; i++) out.push(inst.options[i].label);
    if (Array.isArray(inst.slots)) for (var j = 0; j < inst.slots.length; j++) if (inst.slots[j].label !== undefined) out.push(inst.slots[j].label);
    if (Array.isArray(inst.cards)) for (var k = 0; k < inst.cards.length; k++) out.push(inst.cards[k].label);
    if (Array.isArray(inst.left)) for (var l = 0; l < inst.left.length; l++) out.push(inst.left[l].label);
    if (Array.isArray(inst.right)) for (var r = 0; r < inst.right.length; r++) out.push(inst.right[r].label);
    return out;
  }

  function allStrings(inst) {
    var out = visibleStrings(inst);
    if (inst.hint) {
      out.push(inst.hint.after2);
      for (var i = 0; i < inst.hint.steps.length; i++) out.push(inst.hint.steps[i]);
    }
    return out;
  }

  function checkSafety(id, inst, allowMult) {
    var strings = allStrings(inst);
    var i, j;
    for (i = 0; i < strings.length; i++) {
      var s = String(strings[i] == null ? "" : strings[i]);
      ck(!/[/÷]/.test(s), id + ": деление или дробь в '" + s + "'");
      ck(!/\uFFFD|[\u3000-\u9FFF\uAC00-\uD7AF]/.test(s), id + ": битая кодировка/CJK в '" + s + "'");
      ck(!/(?:^|[^а-яё])(раздели|подели|деление|делить|пополам|половин|процент|дробь|дроби)/i.test(s), id + ": запрещённое слово в '" + s + "'");
      ck(!/(^|[\s(=:])[-−]\d/.test(s), id + ": отрицательное число в '" + s + "'");
      ck(!/(?:^|[^\d])\d+[.,]\d+/.test(s), id + ": дробное число в '" + s + "'");
      var nums = numbersIn(s);
      for (j = 0; j < nums.length; j++) {
        ck(nums[j] <= 100, id + ": число " + nums[j] + " > 100 в '" + s + "'");
      }
      var re = /(\d+)\s*×\s*(\d+)/g, m;
      while ((m = re.exec(s)) !== null) {
        var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
        ck(a >= 2 && a <= 50, id + ": множитель " + a + " вне 2..50 в '" + s + "'");
        ck(b >= 2 && b <= 50, id + ": множитель " + b + " вне 2..50 в '" + s + "'");
        ck(!(a > 10 && b > 10), id + ": двузначное × двузначное в '" + s + "'");
        if (a > 10) ck(b === 2, id + ": двузначный множитель только с ×2 в '" + s + "'");
        if (b > 10) ck(a === 2, id + ": двузначный множитель только с ×2 в '" + s + "'");
        ck(a * b <= 100, id + ": произведение > 100 в '" + s + "'");
      }
      if (!allowMult) ck(s.indexOf("×") === -1, id + ": умножение запрещено в '" + s + "'");
    }
    var vis = visibleStrings(inst);
    for (i = 0; i < vis.length; i++) {
      var v = String(vis[i] == null ? "" : vis[i]);
      ck(v.indexOf("(") === -1 && v.indexOf(")") === -1, id + ": скобки запрещены в '" + v + "'");
    }
  }

  function checkPrompt(id, inst) {
    ck(typeof inst.prompt === "string" && inst.prompt.length > 0, id + ": prompt пуст");
    ck(strictWordCount(inst.prompt) <= 12, id + ": prompt из " + strictWordCount(inst.prompt) + " слов: " + inst.prompt);
    if (F.Util && typeof F.Util.wordCount === "function") {
      ck(F.Util.wordCount(inst.prompt) <= 12, id + ": F.Util.wordCount=" + F.Util.wordCount(inst.prompt) + ": " + inst.prompt);
    }
    ck(!/\n/.test(inst.prompt), id + ": перенос строки в prompt");
    var stripped = String(inst.prompt)
      .replace(/\?\s*(?=[+\-−×=])/g, "")
      .replace(/([+\-−×=])\s*\?/g, "$1");
    var qMarks = (stripped.match(/\?/g) || []).length;
    ck(qMarks <= 1, id + ": больше одного вопроса в prompt: " + inst.prompt);
    ck(typeof inst.speech === "string" && inst.speech.length > 0, id + ": speech пуст");
    ck(strictWordCount(inst.speech) <= 12, id + ": speech из " + strictWordCount(inst.speech) + " слов: " + inst.speech);
    ck(inst.hint && typeof inst.hint === "object", id + ": нет hint");
    ck(typeof inst.hint.after2 === "string" && inst.hint.after2.length > 0, id + ": hint.after2 пуст");
    ck(Array.isArray(inst.hint.steps) && inst.hint.steps.length >= 1, id + ": hint.steps пуст");
    for (var i = 0; i < inst.hint.steps.length; i++) {
      ck(typeof inst.hint.steps[i] === "string" && inst.hint.steps[i].length > 0, id + ": пустой шаг подсказки");
    }
  }

  function checkOptionsChoice(id, inst) {
    ck(inst && inst.mode === "choice", id + ": ожидался режим choice, получен " + (inst && inst.mode));
    ck(Array.isArray(inst.options) && inst.options.length >= 3, id + ": вариантов < 3");
    var ids = {}, labels = {}, i;
    var allNumeric = true, signs = true;
    for (i = 0; i < inst.options.length; i++) {
      var o = inst.options[i];
      ck(o && typeof o.id === "string" && o.id.length > 0, id + ": id варианта");
      ck(!ids[o.id], id + ": повтор id варианта " + o.id);
      ids[o.id] = true;
      ck(typeof o.label === "string" && o.label.length > 0, id + ": пустой label");
      ck(!labels[o.label], id + ": повтор записи варианта '" + o.label + "'");
      labels[o.label] = true;
      if (!/^\d+$/.test(o.label)) allNumeric = false;
      if (o.label !== ">" && o.label !== "<" && o.label !== "=") signs = false;
    }
    var correctCount = 0;
    for (i = 0; i < inst.options.length; i++) if (inst.options[i].id === inst.answerId) correctCount++;
    ckEq(correctCount, 1, id + ": answerId должен быть ровно один");
    if (allNumeric) {
      ck(inst.options.length === 3 || inst.options.length === 4, id + ": числовых вариантов " + inst.options.length);
      var vals = {};
      for (i = 0; i < inst.options.length; i++) {
        var v = parseInt(inst.options[i].label, 10);
        ck(v >= 1 && v <= 100, id + ": вариант " + v + " вне 1..100");
        ck(!vals[v], id + ": повтор значения " + v);
        vals[v] = true;
      }
    } else if (signs) {
      ckEq(inst.options.length, 3, id + ": у знаков должно быть 3 кнопки");
      ck(sameSet(optionLabels(inst), [">", "<", "="]), id + ": знаки должны быть >,<,=");
    } else {
      ckEq(inst.options.length, 4, id + ": карточек должно быть 4");
    }
  }

  function checkGeneric(id, inst, opts) {
    opts = opts || {};
    ck(inst && typeof inst === "object", id + ": generate вернул не объект");
    checkPrompt(id, inst);
    validateWidget(inst.visual, id);
    checkOptionsChoice(id, inst);
    if (opts.expectedAnswer !== undefined) {
      ckEq(answerNum(inst), opts.expectedAnswer, id + ": ответ");
    }
    if (opts.count) ckEq(inst.options.length, opts.count, id + ": число вариантов");
    if (opts.maxOption) {
      for (var i = 0; i < inst.options.length; i++) {
        if (/^\d+$/.test(inst.options[i].label)) {
          ck(parseInt(inst.options[i].label, 10) <= opts.maxOption, id + ": вариант вне 1.." + opts.maxOption);
        }
      }
    }
    checkSafety(id, inst, !!opts.allowMult);
    if (opts.answerNotOperand && /^\d+$/.test(answerLabel(inst))) {
      var pNums = numbersIn(inst.prompt);
      var a = answerNum(inst);
      for (var j = 0; j < pNums.length; j++) {
        ck(a !== pNums[j], id + ": ответ " + a + " совпадает с операндом из prompt '" + inst.prompt + "'");
      }
    }
  }

  // ============================================================
  // Независимые проверки раздела «д» (e-01…e-25)
  // ============================================================
  function txt(inst) { return inst.prompt; }

  var E_VERIFY = {
    "e-01": function (inst) {
      var m = txt(inst).match(/^Сколько десятков и единиц в числе (\d+)\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n >= 21 && n <= 99 && n % 10 !== 0, "n вне 21..99 или круглое: " + n);
      var t = Math.floor(n / 10), u = n % 10;
      ck(t !== u, "цифры совпадают: " + n);
      ckEq(answerLabel(inst), t + " дес. " + u + " ед.", "ответ-пара");
      ckEq(inst.options.length, 4, "вариантов e-01");
    },
    "e-02": function (inst) {
      var m = txt(inst).match(/^К (\d+) прибавить (\d+)\. Сколько получится\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a % 10 === 0 && b % 10 === 0 && a >= 10 && b >= 10 && a <= 90 && b <= 90, "круглые десятки: " + a + "," + b);
      ck(a + b <= 100, "сумма > 100");
      ckEq(answerNum(inst), a + b, "ответ");
      ckEq(answerNum(inst) % 10, 0, "ответ не круглый");
    },
    "e-03": function (inst) {
      var m = txt(inst).match(/^От (\d+) отнять (\d+)\. Сколько останется\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a % 10 === 0 && b % 10 === 0 && a >= 10 && b >= 10 && a <= 90 && b <= 90, "круглые десятки");
      ck(a > b, "a <= b");
      ck(a - b >= 10, "разность < 10");
      ckEq(answerNum(inst), a - b, "ответ");
    },
    "e-04": function (inst) {
      var m = txt(inst).match(/^(\d+) ([+−]) 10\. Какое число получится\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), plus = m[2] === "+";
      if (plus) {
        ck(a >= 11 && a <= 90, "a вне 11..90 для +10: " + a);
        ckEq(answerNum(inst), a + 10, "ответ");
        ckEq((a + 10) % 10, a % 10, "единицы изменились");
      } else {
        ck(a >= 21 && a <= 98, "a вне 21..98 для −10: " + a);
        ckEq(answerNum(inst), a - 10, "ответ");
        ckEq((a - 10) % 10, a % 10, "единицы изменились");
      }
    },
    "e-05": function (inst) {
      var mp = txt(inst).match(/^К (\d+) прибавить (\d+)\. Сколько получится\?$/);
      var mm = txt(inst).match(/^От (\d+) отнять (\d+)\. Сколько останется\?$/);
      ck(mp || mm, "формат prompt: " + inst.prompt);
      var a = parseInt((mp || mm)[1], 10), b = parseInt((mp || mm)[2], 10);
      ck(a >= 11 && a <= 99, "a вне 11..99: " + a);
      ck(b % 10 === 0 && b >= 10 && b <= 60, "b не круглый десяток 10..60: " + b);
      if (mp) {
        ck(a + b <= 100, "сумма > 100");
        ckEq(answerNum(inst), a + b, "ответ");
        ckEq((a + b) % 10, a % 10, "единицы изменились");
      } else {
        ck(a - b >= 10, "разность < 10");
        ckEq(answerNum(inst), a - b, "ответ");
        ckEq((a - b) % 10, a % 10, "единицы изменились");
      }
    },
    "e-06": function (inst) {
      var m = txt(inst).match(/^К (\d+) прибавить (\d+)\. Сколько станет\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a >= 10 && a <= 94, "a вне 10..94: " + a);
      ck(b >= 1 && b <= 9, "b вне 1..9");
      ck((a % 10) + b <= 9, "переход через десяток в e-06: " + a + "+" + b);
      ckEq(answerNum(inst), a + b, "ответ");
    },
    "e-07": function (inst) {
      var m = txt(inst).match(/^От (\d+) отнять (\d+)\. Сколько останется\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a >= 11 && a <= 99 && a % 10 !== 0, "a вне 11..99 не круглое");
      ck(b >= 1 && b <= 9 && b <= a % 10, "b вне 1..единиц");
      ckEq(answerNum(inst), a - b, "ответ");
    },
    "e-08": function (inst) {
      var m = txt(inst).match(/^(\d+) \+ (\d+) = \?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a >= 12 && a <= 92, "a вне 12..92: " + a);
      ck(b >= 2 && b <= 9, "b вне 2..9");
      ck((a % 10) + b >= 10, "нет перехода");
      ck(a + b <= 100 && a + b >= 20, "sum вне 20..100");
      ckEq(answerNum(inst), a + b, "ответ");
    },
    "e-09": function (inst) {
      var m = txt(inst).match(/^(\d+) − (\d+) = \?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      var u = a % 10;
      ck(a >= 12 && a <= 99 && u >= 1 && u <= 8, "a вне 12..99 или единицы вне 1..8");
      ck(b >= u + 1 && b <= 9, "b вне (единицы+1)..9");
      ck(a - b >= 10, "результат < 10");
      ckEq(answerNum(inst), a - b, "ответ");
    },
    "e-10": function (inst) {
      var m = txt(inst).match(/^(\d+) \+ (\d+) = \?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a >= 11 && a <= 99 && b >= 11 && b <= 99, "a,b вне 11..99");
      ck((a % 10) + (b % 10) <= 9, "перенос единиц");
      ck(Math.floor(a / 10) + Math.floor(b / 10) <= 9, "сумма десятков > 9");
      ck(a + b <= 99 && a + b >= 22, "сумма вне 22..99");
      ckEq(answerNum(inst), a + b, "ответ");
    },
    "e-11": function (inst) {
      var m = txt(inst).match(/^(\d+) − (\d+) = \?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a >= 22 && a <= 99 && b >= 22 && b <= 99, "a,b вне 22..99");
      ck(a > b && (a % 10) >= (b % 10), "нужен заём или a<=b");
      ck(a - b >= 10, "разность < 10");
      ckEq(answerNum(inst), a - b, "ответ");
    },
    "e-12": function (inst) {
      var m = txt(inst).match(/^(\d+) \+ (\d+) = \?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a >= 12 && a <= 88 && b >= 12 && b <= 88 && a % 10 !== 0 && b % 10 !== 0, "a,b вне 12..88 не круглые");
      ck((a % 10) + (b % 10) >= 10, "нет перехода");
      ck(a + b <= 100 && a + b >= 30, "сумма вне 30..100");
      ckEq(answerNum(inst), a + b, "ответ");
    },
    "e-13": function (inst) {
      var m = txt(inst).match(/^(\d+) − (\d+) = \?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a >= 22 && a <= 99 && a % 10 !== 0, "a вне 22..99 не круглое");
      ck(b >= 12 && b <= a - 10, "b вне 12..(a−10)");
      ck((b % 10) > (a % 10), "нет займа");
      ck(a - b >= 12 && a - b <= 79, "результат вне 12..79: " + (a - b));
      ckEq(answerNum(inst), a - b, "ответ");
    },
    "e-14": function (inst) {
      var m = txt(inst).match(/^(\d+) \+ \? = 10\. Сколько не хватает\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var p = parseInt(m[1], 10);
      ck(p >= 1 && p <= 9, "p вне 1..9");
      ckEq(answerNum(inst), 10 - p, "ответ");
      ckEq(inst.options.length, 3, "вариантов e-14");
    },
    "e-15": function (inst) {
      var m = txt(inst).match(/^(\d+) \+ \? = (\d+)\. Сколько не хватает\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), target = parseInt(m[2], 10);
      ck(a >= 11 && a <= 98 && a % 10 !== 0, "a вне 11..98 не круглое");
      var expectTarget = (Math.floor(a / 10) + 1) * 10;
      if (expectTarget > 100) expectTarget = 100;
      ckEq(target, expectTarget, "цель — следующий больший круглый десяток");
      ckEq(answerNum(inst), target - a, "ответ");
      ck(target - a >= 1 && target - a <= 9, "ответ вне 1..9");
    },
    "e-16": function (inst) {
      var m = txt(inst).match(/^(\d+) \+ \? = 100\. Сколько не хватает\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10);
      ck(a % 10 === 0 && a >= 10 && a <= 90, "a не кратно 10 в 10..90");
      ckEq(answerNum(inst), 100 - a, "ответ");
      ckEq(answerNum(inst) % 10, 0, "ответ не круглый");
    },
    "e-17": function (inst) {
      var m = txt(inst).match(/^(\d+) − (\d+) = \?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a % 10 === 0 && a >= 20 && a <= 100, "a не круглый десяток 20..100");
      ck(b >= 2 && b <= 9, "b вне 2..9");
      var ans = a - b;
      ck(ans >= 11 && ans <= 98 && ans % 10 !== 0, "результат вне 11..98 не круглый");
      ckEq(answerNum(inst), ans, "ответ");
    },
    "e-18": function (inst) {
      var p = txt(inst);
      var m1 = p.match(/^\? \+ (\d+) = (\d+)\. Какое число спряталось\?$/);
      var m2 = p.match(/^(\d+) − \? = (\d+)\. Какое число спряталось\?$/);
      var m3 = p.match(/^(\d+) \+ \? = (\d+)\. Какое число спряталось\?$/);
      ck(m1 || m2 || m3, "формат prompt: " + p);
      var ans, a, b;
      if (m1) {
        a = parseInt(m1[1], 10); b = parseInt(m1[2], 10); ans = b - a;
        ck((a % 10) + (ans % 10) <= 9 && Math.floor(a / 10) + Math.floor(ans / 10) <= 9, "e-18 с переходом: " + p);
        ck(ans !== a && ans !== b, "ответ равен операнду");
      } else if (m2) {
        a = parseInt(m2[1], 10); b = parseInt(m2[2], 10); ans = a - b;
        ck((a % 10) >= (b % 10), "e-18 с займом: " + p);
        ck(ans !== a && ans !== b, "ответ равен операнду");
      } else {
        a = parseInt(m3[1], 10); b = parseInt(m3[2], 10); ans = b - a;
        ck((a % 10) + (ans % 10) <= 9 && Math.floor(a / 10) + Math.floor(ans / 10) <= 9, "e-18 с переходом: " + p);
        ck(ans !== a && ans !== b, "ответ равен операнду");
      }
      ck(ans >= 1 && ans <= 99, "ответ вне 1..99");
      ckEq(answerNum(inst), ans, "ответ");
    },
    "e-19": function (inst) {
      var m = txt(inst).match(/^Сравни: (.+) и (.+)\. Какой знак\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var e1 = m[1], e2 = m[2];
      ck(/^\d+ [+−] \d+$/.test(e1) && /^\d+ [+−] \d+$/.test(e2), "выражения не из двух чисел: " + e1 + " / " + e2);
      var v1 = evalExpr(e1), v2 = evalExpr(e2);
      ck(v1 >= 1 && v1 <= 100 && v2 >= 1 && v2 <= 100, "значения вне 1..100");
      ck(Math.abs(v1 - v2) <= 12, "разница значений > 12: " + v1 + " и " + v2);
      var sign = v1 > v2 ? ">" : (v1 < v2 ? "<" : "=");
      ckEq(answerLabel(inst), sign, "знак");
      ckEq(inst.options.length, 3, "кнопок-знаков");
    },
    "e-20": function (inst) {
      var ch = parseChain(txt(inst));
      ck(ch && ch.ops.length === 2, "формат цепочки: " + inst.prompt);
      ck(ch.a >= 23 && ch.a <= 89, "a вне 23..89: " + ch.a);
      for (var i = 0; i < ch.trace.length; i++) {
        var tr = ch.trace[i];
        ck(tr.next >= 1 && tr.next <= 100, "промежуточное вне 1..100");
        if (tr.op === "+") {
          ck((tr.cur % 10) + (tr.val % 10) <= 9, "переход при сложении: " + inst.prompt);
          ck(tr.cur + tr.val <= 99, "сумма > 99");
        } else {
          ck(tr.val < tr.cur, "вычитание не из большего");
          ck((tr.cur % 10) >= (tr.val % 10), "заём при вычитании: " + inst.prompt);
        }
      }
      var a = answerNum(inst);
      ckEq(a, ch.ans, "ответ");
      var operands = [ch.a];
      for (i = 0; i < ch.ops.length; i++) operands.push(ch.ops[i].val);
      ck(operands.indexOf(a) === -1, "ответ равен операнду");
    },
    "e-21": function (inst) {
      var ch = parseChain(txt(inst));
      ck(ch && ch.ops.length === 2, "формат цепочки: " + inst.prompt);
      ck(ch.a >= 23 && ch.a <= 89, "a вне 23..89");
      var crossed = false;
      for (var i = 0; i < ch.trace.length; i++) {
        var tr = ch.trace[i];
        ck(tr.next >= 1 && tr.next <= 100, "промежуточное вне 1..100");
        if (tr.op === "+") {
          ck(tr.cur + tr.val <= 100, "сумма > 100");
          if ((tr.cur % 10) + (tr.val % 10) > 9) crossed = true;
        } else {
          ck(tr.val < tr.cur, "вычитание не из большего");
          if ((tr.cur % 10) < (tr.val % 10)) crossed = true;
        }
      }
      ck(crossed, "в цепочке e-21 нет перехода: " + inst.prompt);
      ckEq(answerNum(inst), ch.ans, "ответ");
      var operands = [ch.a];
      for (i = 0; i < ch.ops.length; i++) operands.push(ch.ops[i].val);
      ck(operands.indexOf(ch.ans) === -1, "ответ равен операнду");
    },
    "e-22": function (inst) {
      var p = txt(inst);
      ck(/Сколько стало\?$/.test(p), "формат задачи e-22: " + p);
      var nums = numbersIn(p);
      ck(nums.length === 2, "ожидалось 2 числа: " + p);
      var a = nums[0], b = nums[1];
      ck(a >= 11 && a <= 95, "a вне 11..95: " + a);
      ck((b >= 1 && b <= 9) || b === 10, "b вне {1..9}∪{10}: " + b);
      ck(a + b <= 100, "сумма > 100");
      ck(a + b > 20, "пример целиком в пределах 20: " + p);
      ckEq(answerNum(inst), a + b, "ответ");
    },
    "e-23": function (inst) {
      var p = txt(inst);
      ck(/Сколько осталось\?$/.test(p), "формат задачи e-23: " + p);
      var nums = numbersIn(p);
      ck(nums.length === 2, "ожидалось 2 числа: " + p);
      var a = nums[0], b = nums[1];
      ck(a >= 11 && a <= 100, "a вне 11..100: " + a);
      ck(b % 10 === 0 && b >= 10 && b <= 90 || (b >= 1 && b <= 9), "b вне {1..9}∪{10..90}: " + b);
      ck(b < a, "b >= a");
      ck(a > 20, "задача целиком в пределах 20: " + p);
      ckEq(answerNum(inst), a - b, "ответ");
    },
    "e-24": function (inst) {
      var p = txt(inst);
      ck(/Сколько осталось\?$/.test(p) && /потом ещё/.test(p), "формат задачи e-24: " + p);
      var nums = numbersIn(p);
      ck(nums.length === 3, "ожидалось 3 числа: " + p);
      var a = nums[0], b = nums[1], c = nums[2];
      ck(a >= 30 && a <= 100, "a вне 30..100: " + a);
      ck(b >= 2 && b <= 20 && c >= 2 && c <= 20, "b,c вне 2..20");
      ck(a > b && a - b > c, "промежуточное/итог не положительны");
      ckEq(answerNum(inst), a - b - c, "ответ");
    },
    "e-25": function (inst) {
      var p = txt(inst);
      var m = p.match(/^Собрали (\d+) яблок и (\d+) груш\. (\d+) фруктов отдали\. Сколько осталось\?$/);
      ck(m, "формат задачи e-25: " + p);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10), c = parseInt(m[3], 10);
      ck(a >= 11 && a <= 80, "a вне 11..80");
      ck((b >= 1 && b <= 9) || b === 10 || b === 20 || b === 30, "b вне {1..9}∪{10,20,30}: " + b);
      ck(a + b <= 100, "a+b > 100");
      ck(c >= 2 && c <= 20 && c < a + b, "c вне 2..20 или >= суммы");
      ckEq(answerNum(inst), a + b - c, "ответ");
    }
  };

  function verifyE(ex, inst) {
    var v = E_VERIFY[ex.id];
    ck(v, ex.id + ": нет проверяющего");
    v(inst);
    var count;
    if (ex.id === "e-01") count = 4;
    else if (ex.id === "e-19") count = 3;
    else count = ex.level <= 2 ? 3 : 4;
    checkGeneric(ex.id, inst, {
      count: count,
      allowMult: false,
      answerNotOperand: false
    });
  }

  // ============================================================
  // Независимые проверки шаблонов f-01…f-24
  // ============================================================
  function checkNumericAnswer(id, inst) {
    var l = answerLabel(inst);
    ck(/^\d+$/.test(l), id + ": ожидался числовой ответ, получено '" + l + "'");
    return parseInt(l, 10);
  }

  function verifyWin(id, inst) {
    var w = parseWindowPrompt(inst.prompt);
    ck(w, id + ": не распознано окошко: " + inst.prompt);
    var ans = computeWindow(w);
    ck(isFinite(ans) && Math.floor(ans) === ans, id + ": нецелый ответ окошка");
    ckEq(checkNumericAnswer(id, inst), ans, id + ": ответ окошка");
    return ans;
  }

  var F_VERIFY = {
    "f-01": function (inst) {
      var p = inst.prompt, s, ans;
      var m = p.match(/^Какое число сразу после (\d+)\?$/);
      if (m) { s = parseInt(m[1], 10); ans = s + 1; }
      else if ((m = p.match(/^Какое число сразу перед (\d+)\?$/))) { s = parseInt(m[1], 10); ans = s - 1; }
      else if ((m = p.match(/^Какое число на (\d+) (?:шаг|шага|шагов) позже (\d+)\?$/))) { ans = parseInt(m[2], 10) + parseInt(m[1], 10); s = parseInt(m[2], 10); }
      else if ((m = p.match(/^Какое число на (\d+) (?:шаг|шага|шагов) раньше (\d+)\?$/))) { ans = parseInt(m[2], 10) - parseInt(m[1], 10); s = parseInt(m[2], 10); }
      else ck(false, "f-01: формат prompt: " + p);
      ck(ans >= 1 && ans <= 100, "f-01: ответ вне 1..100");
      ckEq(checkNumericAnswer("f-01", inst), ans, "f-01: ответ");
    },
    "f-02": function (inst) {
      var p = inst.prompt, m;
      var T, ans;
      if ((m = p.match(/^(\d+) − (\d+) = \?$/))) { T = parseInt(m[1], 10); ans = T - parseInt(m[2], 10); }
      else if ((m = p.match(/^(\d+) \+ \? = (\d+)$/))) { T = parseInt(m[2], 10); ans = T - parseInt(m[1], 10); }
      else if ((m = p.match(/^\? \+ (\d+) = (\d+)$/))) { T = parseInt(m[2], 10); ans = T - parseInt(m[1], 10); }
      else ck(false, "f-02: формат prompt: " + p);
      ck(T >= 5 && T <= 10 && ans >= 1 && ans <= 9, "f-02: диапазон");
      ckEq(checkNumericAnswer("f-02", inst), ans, "f-02: ответ");
      var nums = numbersIn(p);
      for (var i = 0; i < nums.length; i++) ck(nums[i] <= 10, "f-02: число > 10");
    },
    "f-03": function (inst) {
      var p = inst.prompt, m;
      if ((m = p.match(/^(\d+) ([+−]) (\d+) = \?$/))) {
        var a = parseInt(m[1], 10), b = parseInt(m[3], 10);
        var ans = m[2] === "+" ? a + b : a - b;
        ckEq(checkNumericAnswer("f-03", inst), ans, "f-03: ответ");
      } else if ((m = p.match(/^(\d+) \+ \? = (\d+)\. Какое число\?$/))) {
        ckEq(checkNumericAnswer("f-03", inst), parseInt(m[2], 10) - parseInt(m[1], 10), "f-03: ответ окошка");
      } else if ((m = p.match(/^(\d+) \+ (\d+) − (\d+) = \?$/))) {
        var a2 = parseInt(m[1], 10), b2 = parseInt(m[2], 10), c2 = parseInt(m[3], 10);
        ckEq(checkNumericAnswer("f-03", inst), a2 + b2 - c2, "f-03: ответ цепочки");
      } else ck(false, "f-03: формат prompt: " + p);
      var all = numbersIn(p);
      for (var i = 0; i < all.length; i++) ck(all[i] <= 20, "f-03: число > 20");
      for (var j = 0; j < inst.options.length; j++) {
        ck(parseInt(inst.options[j].label, 10) <= 20, "f-03: вариант > 20");
      }
    },
    "f-04": function (inst) {
      var p = inst.prompt, m, a, b, ans;
      if ((m = p.match(/^К (\d+) прибавить (\d+)\. Сколько получится\?$/))) { a = parseInt(m[1], 10); b = parseInt(m[2], 10); ans = a + b; }
      else if ((m = p.match(/^От (\d+) отнять (\d+)\. Сколько останется\?$/))) { a = parseInt(m[1], 10); b = parseInt(m[2], 10); ans = a - b; }
      else if ((m = p.match(/^(\d+) \+ \? = 100\. Сколько не хватает\?$/))) { a = parseInt(m[1], 10); ans = 100 - a; }
      else if ((m = p.match(/^100 − (\d+) = \?$/))) { a = parseInt(m[1], 10); ans = 100 - a; }
      else ck(false, "f-04: формат prompt: " + p);
      ck(a >= 10 && a <= 90 && a % 10 === 0, "f-04: a не круглый десяток");
      ck(ans >= 1 && ans <= 100 && ans % 10 === 0, "f-04: ответ не круглый");
      ckEq(checkNumericAnswer("f-04", inst), ans, "f-04: ответ");
    },
    "f-05": function (inst) {
      var p = inst.prompt, m, ans;
      if ((m = p.match(/^К (\d+) прибавить (\d+)\. Сколько станет\?$/))) { ans = parseInt(m[1], 10) + parseInt(m[2], 10); }
      else if ((m = p.match(/^От (\d+) отнять (\d+)\. Сколько станет\?$/))) { ans = parseInt(m[1], 10) - parseInt(m[2], 10); }
      else if ((m = p.match(/^(\d+) \+ \? = (\d+)\. Какое число в окошке\?$/))) { ans = parseInt(m[2], 10) - parseInt(m[1], 10); }
      else if ((m = p.match(/^(\d+) − \? = (\d+)\. Какое число в окошке\?$/))) { ans = parseInt(m[1], 10) - parseInt(m[2], 10); }
      else ck(false, "f-05: формат prompt: " + p);
      ckEq(checkNumericAnswer("f-05", inst), ans, "f-05: ответ");
    },
    "f-06": function (inst) {
      var p = inst.prompt, m, ans;
      if ((m = p.match(/^(\d+) \+ (\d+) = \?$/))) { ans = parseInt(m[1], 10) + parseInt(m[2], 10); }
      else if ((m = p.match(/^(\d+) − (\d+) = \?$/))) { ans = parseInt(m[1], 10) - parseInt(m[2], 10); }
      else if ((m = p.match(/^(\d+) \+ \? = (\d+)\. Какое число\?$/))) { ans = parseInt(m[2], 10) - parseInt(m[1], 10); }
      else if ((m = p.match(/^(\d+) \+ (\d+) − (\d+) = \?$/))) { ans = parseInt(m[1], 10) + parseInt(m[2], 10) - parseInt(m[3], 10); }
      else ck(false, "f-06: формат prompt: " + p);
      ckEq(checkNumericAnswer("f-06", inst), ans, "f-06: ответ");
    },
    "f-07": function (inst) {
      var p = inst.prompt, m, ans;
      if ((m = p.match(/^(\d+) \+ (\d+) = \?$/))) { ans = parseInt(m[1], 10) + parseInt(m[2], 10); ck(parseInt(m[2], 10) % 10 === 0, "f-07: не десяток"); }
      else if ((m = p.match(/^(\d+) − (\d+) = \?$/))) { ans = parseInt(m[1], 10) - parseInt(m[2], 10); ck(parseInt(m[2], 10) % 10 === 0, "f-07: не десяток"); }
      else if ((m = p.match(/^(\d+) \+ \? = (\d+)\. Какое число\?$/))) { ans = parseInt(m[2], 10) - parseInt(m[1], 10); ck(ans % 10 === 0, "f-07: ответ не десяток"); }
      else if ((m = p.match(/^(\d+) − \? = (\d+)\. Какое число\?$/))) { ans = parseInt(m[1], 10) - parseInt(m[2], 10); ck(ans % 10 === 0, "f-07: ответ не десяток"); }
      else if ((m = p.match(/^(\d+) \+ (\d+) − (\d+) = \?$/))) { ans = parseInt(m[1], 10) + parseInt(m[2], 10) - parseInt(m[3], 10); }
      else ck(false, "f-07: формат prompt: " + p);
      ckEq(checkNumericAnswer("f-07", inst), ans, "f-07: ответ");
    },
    "f-08": function (inst) {
      var p = inst.prompt, m, ans;
      if ((m = p.match(/^(\d+) \+ (\d+) = \?$/))) { ans = parseInt(m[1], 10) + parseInt(m[2], 10); }
      else if ((m = p.match(/^(\d+) − (\d+) = \?$/))) { ans = parseInt(m[1], 10) - parseInt(m[2], 10); }
      else if ((m = p.match(/^(\d+) \+ \? = (\d+)\. Какое число\?$/))) { ans = parseInt(m[2], 10) - parseInt(m[1], 10); }
      else if ((m = p.match(/^(\d+) − \? = (\d+)\. Какое число\?$/))) { ans = parseInt(m[1], 10) - parseInt(m[2], 10); }
      else if ((m = p.match(/^(\d+) \+ (\d+) − (\d+) = \?$/))) { ans = parseInt(m[1], 10) + parseInt(m[2], 10) - parseInt(m[3], 10); }
      else ck(false, "f-08: формат prompt: " + p);
      ckEq(checkNumericAnswer("f-08", inst), ans, "f-08: ответ");
    },
    "f-09": function (inst) {
      var p = inst.prompt, m, ans;
      if ((m = p.match(/^(\d+) \+ (\d+) = \?$/))) { ans = parseInt(m[1], 10) + parseInt(m[2], 10); }
      else if ((m = p.match(/^(\d+) − (\d+) = \?$/))) { ans = parseInt(m[1], 10) - parseInt(m[2], 10); }
      else if ((m = p.match(/^(\d+) \+ \? = (\d+)\. Какое число\?$/))) { ans = parseInt(m[2], 10) - parseInt(m[1], 10); }
      else if ((m = p.match(/^(\d+) − \? = (\d+)\. Какое число\?$/))) { ans = parseInt(m[1], 10) - parseInt(m[2], 10); }
      else ck(false, "f-09: формат prompt: " + p);
      ckEq(checkNumericAnswer("f-09", inst), ans, "f-09: ответ");
    },
    "f-10": function (inst) {
      var p = inst.prompt, m, ans;
      if ((m = p.match(/^(\d+) \+ \? = 10\. Сколько не хватает\?$/))) { ans = 10 - parseInt(m[1], 10); }
      else if ((m = p.match(/^10 − (\d+) = \?$/))) { ans = 10 - parseInt(m[1], 10); }
      else if ((m = p.match(/^10 − \? = (\d+)\. Какое число\?$/))) { ans = 10 - parseInt(m[1], 10); }
      else if ((m = p.match(/^(\d+) \+ \? = (\d+)\. Сколько не хватает\?$/))) {
        var a = parseInt(m[1], 10), t = parseInt(m[2], 10);
        if (a % 10 === 0) { ck(a >= 10 && a <= 90 && t === 100, "f-10: до 100 не круглые"); }
        else {
          var nextTen = (Math.floor(a / 10) + 1) * 10;
          ck(a >= 11 && a <= 98 && t === nextTen, "f-10: до круглого");
        }
        ans = t - a;
      } else if ((m = p.match(/^(\d+) − \? = (\d+)\. Какое число\?$/))) { ans = parseInt(m[1], 10) - parseInt(m[2], 10); }
      else if ((m = p.match(/^100 − \? = (\d+)\. Какое число\?$/))) { ans = 100 - parseInt(m[1], 10); }
      else ck(false, "f-10: формат prompt: " + p);
      ckEq(checkNumericAnswer("f-10", inst), ans, "f-10: ответ");
    },
    "f-11": function (inst) {
      var ans = verifyWin("f-11", inst);
      ck(ans >= 1 && ans <= 100, "f-11: ответ вне 1..100");
    },
    "f-12": function (inst) {
      var m = inst.prompt.match(/^Сравни: (.+) и (.+)\. Какой знак\?$/);
      ck(m, "f-12: формат prompt: " + inst.prompt);
      var e1 = m[1], e2 = m[2];
      ck(/^\d+ [+−] \d+$/.test(e1) && /^\d+ [+−] \d+$/.test(e2), "f-12: выражения: " + e1 + " / " + e2);
      var v1 = evalExpr(e1), v2 = evalExpr(e2);
      ck(v1 >= 1 && v1 <= 100 && v2 >= 1 && v2 <= 100, "f-12: значения вне 1..100");
      ck(Math.abs(v1 - v2) <= 12, "f-12: разница > 12");
      var sign = v1 > v2 ? ">" : (v1 < v2 ? "<" : "=");
      ckEq(answerLabel(inst), sign, "f-12: знак");
      ckEq(inst.options.length, 3, "f-12: кнопок-знаков");
    },
    "f-13": function (inst) {
      var ch = parseChain(inst.prompt);
      ck(ch, "f-13: формат цепочки: " + inst.prompt);
      ck(ch.ops.length === 2 || ch.ops.length === 3, "f-13: число действий");
      for (var i = 0; i < ch.trace.length; i++) {
        var tr = ch.trace[i];
        ck(tr.next >= 1 && tr.next <= 100, "f-13: промежуточное вне 1..100");
        if (tr.op === "-") ck(tr.val < tr.cur, "f-13: вычитание не из большего");
      }
      ckEq(checkNumericAnswer("f-13", inst), ch.ans, "f-13: ответ");
    },
    "f-14": function (inst) {
      var p = inst.prompt;
      var mt = p.match(/^В (\d+) (?:корзину|корзины|корзин) положили по (\d+) (?:яблоку|яблока|яблок)\. (.+)$/);
      ck(mt, "f-14: формат prompt: " + p);
      var m = parseInt(mt[1], 10), g = parseInt(mt[2], 10);
      ck(m >= 2 && m <= 6 && g >= 2 && g <= 6 && m * g <= 36, "f-14: диапазоны m,g");
      var prod = m * g;
      var tail = mt[3];
      if (tail === "Сколько всего?") {
        ckEq(checkNumericAnswer("f-14", inst), prod, "f-14: числовой ответ");
      } else if (tail === "Что подходит?") {
        ck(m !== g, "f-14: m=g в режиме подходит");
        ckEq(inst.options.length, 4, "f-14: 4 карточки");
        var matchCount = 0, matchLabel = null;
        for (var i = 0; i < inst.options.length; i++) {
          var lab = inst.options[i].label;
          var v = evalExpr(lab);
          ck(isFinite(v), "f-14: карточка не выражение: " + lab);
          if (v === prod) { matchCount++; matchLabel = lab; }
        }
        ckEq(matchCount, 1, "f-14: ровно 1 подходящая карточка");
        ckEq(answerLabel(inst), matchLabel, "f-14: ответ — подходящая карточка");
      } else if (tail === "Что НЕ подходит?") {
        ck(m !== g, "f-14: m=g в режиме НЕ подходит");
        ckEq(inst.options.length, 4, "f-14: 4 карточки");
        var eqCount = 0, neqLabel = null;
        for (var j = 0; j < inst.options.length; j++) {
          var lab2 = inst.options[j].label;
          var v2 = evalExpr(lab2);
          ck(isFinite(v2), "f-14: карточка не выражение: " + lab2);
          if (v2 === prod) eqCount++; else neqLabel = lab2;
        }
        ckEq(eqCount, 3, "f-14: ровно 3 верные формы");
        ckEq(answerLabel(inst), neqLabel, "f-14: ответ — неподходящая карточка");
      } else {
        ck(false, "f-14: неизвестный вопрос: " + tail);
      }
    },
    "f-15": function (inst) {
      var m = inst.prompt.match(/^На грядке (\d+) (?:ряд|ряда|рядов) по (\d+) (?:кочан|кочана|кочанов)\. Сколько всего\?$/);
      if (!m) m = inst.prompt.match(/^В (\d+) (?:столбце|столбцах|столбцах) по (\d+) (?:кочан|кочана|кочанов)\. Сколько всего\?$/);
      ck(m, "f-15: формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a >= 2 && a <= 9 && b >= 2 && b <= 9, "f-15: диапазоны");
      ckEq(checkNumericAnswer("f-15", inst), a * b, "f-15: ответ");
    },
    "f-16": function (inst) {
      var p = inst.prompt, m, ans;
      if ((m = p.match(/^Удвой (\d+)\. Сколько будет\?$/))) { ans = 2 * parseInt(m[1], 10); ck(parseInt(m[1], 10) >= 2 && parseInt(m[1], 10) <= 15, "f-16: n вне 2..15"); }
      else if ((m = p.match(/^2 × (\d+) = \?$/))) { ans = 2 * parseInt(m[1], 10); ck(parseInt(m[1], 10) >= 2 && parseInt(m[1], 10) <= 15, "f-16: n вне 2..15"); }
      else if ((m = p.match(/^\? × 2 = (\d+)\. Какое число\?$/))) {
        var P = parseInt(m[1], 10);
        ck(P % 2 === 0, "f-16: нечётное произведение");
        ans = P / 2;
        ckEq(parseInt(answerLabel(inst), 10), ans, "f-16: ответ окошка");
        return;
      } else ck(false, "f-16: формат prompt: " + p);
      ckEq(checkNumericAnswer("f-16", inst), ans, "f-16: ответ");
    },
    "f-17": function (inst) {
      var p = inst.prompt, m, a, b, ans;
      var isWin = p.indexOf("?") !== -1;
      if ((m = p.match(/^Сколько будет (\d+) × (\d+)\?$/))) { a = parseInt(m[1], 10); b = parseInt(m[2], 10); ans = a * b; }
      else if ((m = p.match(/^По (\d+) взяли (\d+) (?:раз|раза|раз)\. Сколько всего\?$/))) { a = parseInt(m[1], 10); b = parseInt(m[2], 10); ans = a * b; }
      else if ((m = p.match(/^(\d+) × \? = (\d+)\. Какое число\?$/))) { a = parseInt(m[1], 10); ans = parseInt(m[2], 10) / a; ck(parseInt(m[2], 10) % a === 0, "f-17: не делится"); b = ans; }
      else ck(false, "f-17: формат prompt: " + p);
      ck(a === 2 || a === 5 || a === 10, "f-17: множитель не 2/5/10: " + a);
      ck(b >= 2 && b <= 10, "f-17: b вне 2..10: " + b);
      ck(ans >= 1 && ans <= 100, "f-17: ответ вне 1..100");
      ckEq(checkNumericAnswer("f-17", inst), ans, "f-17: ответ");
    },
    "f-18": function (inst) {
      var p = inst.prompt, m, a, ans, b;
      var isWin = p.indexOf("?") !== -1;
      if ((m = p.match(/^Сколько будет (\d+) × (\d+)\?$/))) { a = parseInt(m[1], 10); b = parseInt(m[2], 10); ans = a * b; }
      else if ((m = p.match(/^По (\d+) взяли (\d+) (?:раз|раза|раз)\. Сколько всего\?$/))) { a = parseInt(m[1], 10); b = parseInt(m[2], 10); ans = a * b; }
      else if ((m = p.match(/^(\d+) × \? = (\d+)\. Какое число\?$/))) { a = parseInt(m[1], 10); ans = parseInt(m[2], 10) / a; ck(parseInt(m[2], 10) % a === 0, "f-18: не делится"); b = ans; }
      else ck(false, "f-18: формат prompt: " + p);
      ck(a === 3 || a === 4, "f-18: множитель не 3/4: " + a);
      ck(b >= 2 && b <= 10 && ans <= 40, "f-18: диапазон b/произведения: b=" + b + " ans=" + ans);
      ckEq(checkNumericAnswer("f-18", inst), ans, "f-18: ответ");
    },
    "f-19": function (inst) {
      var p = inst.prompt, m, a, ans, b;
      var isWin = p.indexOf("?") !== -1;
      if ((m = p.match(/^Сколько будет (\d+) × (\d+)\?$/))) { a = parseInt(m[1], 10); b = parseInt(m[2], 10); ans = a * b; }
      else if ((m = p.match(/^(\d+) × \? = (\d+)\. Какое число\?$/))) { a = parseInt(m[1], 10); ans = parseInt(m[2], 10) / a; ck(parseInt(m[2], 10) % a === 0, "f-19: не делится"); b = ans; }
      else if ((m = p.match(/^(\d+) × (\d+) − (\d+) = \?$/))) { a = parseInt(m[1], 10); b = parseInt(m[2], 10); ans = a * b - parseInt(m[3], 10); }
      else ck(false, "f-19: формат prompt: " + p);
      ck(a >= 6 && a <= 9, "f-19: множитель вне 6..9");
      ck(b >= 2 && b <= 10, "f-19: b вне 2..10: " + b);
      ck(ans >= 1 && ans <= 100, "f-19: ответ вне 1..100");
      ckEq(checkNumericAnswer("f-19", inst), ans, "f-19: ответ");
    },
    "f-20": function (inst) {
      var m = inst.prompt.match(/^Сколько будет (\d+) × (\d+)\?$/);
      ck(m, "f-20: формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a >= 2 && a <= 10 && b >= 2 && b <= 10, "f-20: множители вне 2..10");
      ck(a * b <= 100, "f-20: произведение > 100");
      ckEq(checkNumericAnswer("f-20", inst), a * b, "f-20: ответ");
    },
    "f-21": function (inst) {
      var p = inst.prompt, m, a, b, c, sign;
      if ((m = p.match(/^(\d+) × (\d+) ([+−]) (\d+) = \?$/))) {
        a = parseInt(m[1], 10); b = parseInt(m[2], 10); sign = m[3]; c = parseInt(m[4], 10);
      } else if ((m = p.match(/^По (\d+) взяли (\d+) (?:раз|раза|раз) и ещё (\d+)\. Сколько\?$/))) {
        a = parseInt(m[1], 10); b = parseInt(m[2], 10); c = parseInt(m[3], 10); sign = "+";
      } else if ((m = p.match(/^По (\d+) взяли (\d+) (?:раз|раза|раз), убрали (\d+)\. Сколько\?$/))) {
        a = parseInt(m[1], 10); b = parseInt(m[2], 10); c = parseInt(m[3], 10); sign = "−";
      } else ck(false, "f-21: формат prompt: " + p);
      ck(a >= 2 && a <= 10 && b >= 2 && b <= 10, "f-21: множители");
      ck(c >= 2 && c <= 20, "f-21: c вне 2..20");
      var prod = a * b;
      ck(prod <= 100, "f-21: произведение > 100");
      if (sign === "−") ck(c < prod, "f-21: c >= произведения при −");
      var ans = sign === "+" ? prod + c : prod - c;
      ck(ans >= 1 && ans <= 100, "f-21: ответ вне 1..100");
      ckEq(checkNumericAnswer("f-21", inst), ans, "f-21: ответ");
      var labels = optionLabels(inst);
      if (sign === "+") {
        var wo = a * (b + c);
        if (wo >= 1 && wo <= 100 && wo !== ans) ck(labels.indexOf(String(wo)) !== -1, "f-21: нет дистрактора a×(b+c): " + wo);
      } else {
        var wo2 = a * (b + c);
        if (wo2 >= 1 && wo2 <= 100 && wo2 !== ans) ck(labels.indexOf(String(wo2)) === -1, "f-21: для − использован дистрактор a×(b+c)");
      }
    },
    "f-22": function (inst) {
      var p = inst.prompt;
      var nums = numbersIn(p);
      ck(nums.length === 2, "f-22: ожидалось 2 числа: " + p);
      var a = nums[0], b = nums[1];
      var ans;
      if (/групп(?:а|ы|) по/.test(p)) {
        ans = a * b;
        ck(/Сколько .+ всего\?$/.test(p), "f-22: формат mul-задачи: " + p);
      } else if (/Сколько стало\?$/.test(p)) {
        ans = a + b;
        ck(/[Пп]риплыли|[Пп]рибежали|[Пп]ришли|[Пп]оявились|[Вв]ыросли|[Пп]ривезли|[Пп]ринесли/.test(p), "f-22: нет глагола прибытия");
      } else if (/Сколько осталось\?$/.test(p)) {
        ans = a - b;
        ck(ans >= 1, "f-22: остаток < 1");
      } else ck(false, "f-22: формат prompt: " + p);
      ckEq(checkNumericAnswer("f-22", inst), ans, "f-22: ответ");
    },
    "f-23": function (inst) {
      var p = inst.prompt;
      var nums = numbersIn(p);
      ck(nums.length === 3, "f-23: ожидалось 3 числа: " + p);
      var a = nums[0], b = nums[1], c = nums[2];
      var ans;
      if (/групп(?:а|ы|) по/.test(p)) {
        var prod = a * b;
        var plus = /Добавили/.test(p);
        ck(plus || /Убрали/.test(p), "f-23: нет действия с группой");
        if (plus) ans = prod + c;
        else { ck(c < prod, "f-23: убрали >= произведения"); ans = prod - c; }
      } else if (/Сколько стало\?$/.test(p)) {
        ans = a + b + c;
        ck(/потом ещё/.test(p), "f-23: формат сложения");
      } else if (/Сколько осталось\?$/.test(p)) {
        var came = /Приплыли|Прибежали|Пришли|Появились|Выросли|Привезли|Принесли/.test(p);
        if (came) {
          ans = a + b - c;
          ck(c < a + b, "f-23: вычитание не из большего");
        } else {
          ck(a > b && a - b > c, "f-23: вычитание не из большего");
          ans = a - b - c;
        }
      } else ck(false, "f-23: формат prompt: " + p);
      ck(ans >= 1 && ans <= 100, "f-23: ответ вне 1..100");
      ckEq(checkNumericAnswer("f-23", inst), ans, "f-23: ответ");
    },
    "f-24": function (inst) {
      ck(inst.prompt === "Найди лишнюю карточку.", "f-24: prompt: " + inst.prompt);
      ckEq(inst.options.length, 4, "f-24: ровно 4 карточки");
      var labels = optionLabels(inst);
      ck(uniq(labels).length === 4, "f-24: подписи карточек не уникальны");
      var isEquality = /=/.test(labels[0]);
      var i;
      for (i = 1; i < 4; i++) ck(/=/.test(labels[i]) === isEquality, "f-24: карточки разного формата");
      var extraIdx = -1, extraCount = 0;
      if (!isEquality) {
        var vals = [];
        for (i = 0; i < 4; i++) {
          var v = evalExpr(labels[i]);
          ck(isFinite(v) && v >= 1 && v <= 100, "f-24: выражение не распознано: " + labels[i]);
          vals.push(v);
        }
        var counts = {};
        for (i = 0; i < 4; i++) counts[vals[i]] = (counts[vals[i]] || 0) + 1;
        var uniqueCount = 0;
        for (var k in counts) if (Object.prototype.hasOwnProperty.call(counts, k)) uniqueCount++;
        ck(uniqueCount === 2, "f-24: должно быть два значения (три и одно): " + labels.join(" | "));
        var majorVal = null, majorCnt = 0;
        for (i = 0; i < 4; i++) if (counts[vals[i]] > majorCnt) { majorCnt = counts[vals[i]]; majorVal = vals[i]; }
        ck(majorCnt === 3, "f-24: три карточки с одним значением: " + labels.join(" | "));
        for (i = 0; i < 4; i++) if (vals[i] !== majorVal) { extraIdx = i; extraCount++; }
        ckEq(extraCount, 1, "f-24: ровно одна лишняя");
      } else {
        var falseCount = 0;
        for (i = 0; i < 4; i++) {
          var r = evalEquality(labels[i]);
          ck(r.ok && r.shown >= 1 && r.shown <= 100, "f-24: равенство не распознано: " + labels[i]);
          if (!r.isTrue) { falseCount++; extraIdx = i; }
        }
        ckEq(falseCount, 1, "f-24: ровно одно неверное равенство: " + labels.join(" | "));
      }
      ckEq(answerLabel(inst), labels[extraIdx], "f-24: ответ — лишняя карточка");
    }
  };

  var EXTRA_VERIFY = {
    "m-n1-01": function (inst) {
      ck(inst.prompt === "Сколько цыплят? Посчитай и покажи число", "m-n1-01: prompt");
      var a = answerNum(inst);
      ck(a >= 1 && a <= 10, "m-n1-01: ответ вне 1..10");
      ck(inst.visual && inst.visual.widget === "W2" && inst.visual.data.left === a, "m-n1-01: W2 не совпадает с ответом");
    },
    "m-n1-02": function (inst) {
      var m = inst.prompt.match(/^Какое число сразу после (\d+)\?$/);
      ck(m, "m-n1-02: prompt " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n >= 1 && n <= 19, "m-n1-02: n вне 1..19");
      ckEq(answerNum(inst), n + 1, "m-n1-02: ответ");
      ckEq(answerNum(inst) <= 20, true, "m-n1-02: > 20");
    },
    "m-n1-03": function (inst) {
      var m = inst.prompt.match(/^Какое число стоит сразу перед (\d+)\?$/);
      ck(m, "m-n1-03: prompt " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n >= 2 && n <= 20, "m-n1-03: n вне 2..20");
      ckEq(answerNum(inst), n - 1, "m-n1-03: ответ");
    },
    "m-n1-04": function (inst) {
      var m = inst.prompt.match(/^У числа (\d+) два соседа\. Кто (слева|справа)\?$/);
      ck(m, "m-n1-04: prompt " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n >= 2 && n <= 19, "m-n1-04: n вне 2..19");
      ckEq(answerNum(inst), m[2] === "слева" ? n - 1 : n + 1, "m-n1-04: ответ");
    },
    "m-n1-05": function (inst) {
      ck(inst.prompt === "Какое из двух чисел больше?", "m-n1-05: prompt");
      var v = inst.visual;
      ck(v && v.widget === "W1" && v.data.markers.length === 2, "m-n1-05: W1 markers");
      var a = v.data.markers[0], b = v.data.markers[1];
      ck(a >= 1 && a <= 20 && b >= 1 && b <= 20 && a !== b, "m-n1-05: числа");
      ckEq(answerNum(inst), Math.max(a, b), "m-n1-05: ответ");
    },
    "m-n2-01": function (inst) {
      var m = inst.prompt.match(/^(\d+) \+ (\d+) = \?$/);
      ck(m, "m-n2-01: prompt " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a >= 1 && b >= 1 && a + b <= 10, "m-n2-01: сумма > 10");
      ckEq(answerNum(inst), a + b, "m-n2-01: ответ");
    },
    "m-n2-02": function (inst) {
      var m = inst.prompt.match(/^10 − (\d+) = \?$/);
      ck(m, "m-n2-02: prompt " + inst.prompt);
      var b = parseInt(m[1], 10);
      ck(b >= 1 && b <= 9, "m-n2-02: b вне 1..9");
      ckEq(answerNum(inst), 10 - b, "m-n2-02: ответ");
    },
    "m-n2-03": function (inst) {
      var m = inst.prompt.match(/^(\d+) \+ \? = 10\. Сколько не хватает\?$/);
      ck(m, "m-n2-03: prompt " + inst.prompt);
      var p = parseInt(m[1], 10);
      ck(p >= 1 && p <= 9, "m-n2-03: p вне 1..9");
      ckEq(answerNum(inst), 10 - p, "m-n2-03: ответ");
    },
    "m-n2-04": function (inst) {
      var m = inst.prompt.match(/^(\d+) − (\d+) = \?$/);
      ck(m, "m-n2-04: prompt " + inst.prompt);
      var T = parseInt(m[1], 10), pp = parseInt(m[2], 10);
      ck(T >= 3 && T <= 10 && pp >= 1 && pp < T, "m-n2-04: T/p");
      ckEq(answerNum(inst), T - pp, "m-n2-04: ответ");
    },
    "m-n2-05": function (inst) {
      var m = inst.prompt.match(/^Какое число на один (больше|меньше), чем (\d+)\?$/);
      ck(m, "m-n2-05: prompt " + inst.prompt);
      var a = parseInt(m[2], 10);
      if (m[1] === "больше") { ck(a >= 1 && a <= 9, "m-n2-05: a"); ckEq(answerNum(inst), a + 1, "m-n2-05: ответ"); }
      else { ck(a >= 2 && a <= 10, "m-n2-05: a"); ckEq(answerNum(inst), a - 1, "m-n2-05: ответ"); }
    },
    "m-n3-01": function (inst) {
      var m = inst.prompt.match(/^Какое число сразу после (\d+)\?$/);
      ck(m, "m-n3-01: prompt " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n >= 20 && n <= 39, "m-n3-01: n вне 20..39");
      ckEq(answerNum(inst), n + 1, "m-n3-01: ответ");
    },
    "m-n3-02": function (inst) {
      var m = inst.prompt.match(/^Какое число стоит сразу перед (\d+)\?$/);
      ck(m, "m-n3-02: prompt " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n >= 21 && n <= 40, "m-n3-02: n вне 21..40");
      ckEq(answerNum(inst), n - 1, "m-n3-02: ответ");
    },
    "m-n3-03": function (inst) {
      var m = inst.prompt.match(/^К числу (\d+) прибавили десять\. Сколько стало\?$/);
      ck(m, "m-n3-03: prompt " + inst.prompt);
      var a = parseInt(m[1], 10);
      ck(a >= 1 && a <= 30, "m-n3-03: a");
      ckEq(answerNum(inst), a + 10, "m-n3-03: ответ");
      ck(answerNum(inst) <= 40, "m-n3-03: > 40");
    },
    "m-n3-04": function (inst) {
      var m = inst.prompt.match(/^Какое число на десять (больше|меньше) числа (\d+)\?$/);
      ck(m, "m-n3-04: prompt " + inst.prompt);
      var a = parseInt(m[2], 10);
      if (m[1] === "больше") { ck(a >= 1 && a <= 30, "m-n3-04: a"); ckEq(answerNum(inst), a + 10, "m-n3-04: ответ"); }
      else { ck(a >= 11 && a <= 40, "m-n3-04: a"); ckEq(answerNum(inst), a - 10, "m-n3-04: ответ"); }
    },
    "m-n3-05": function (inst) {
      var m = inst.prompt.match(/^У Герасима (\d+) яблок, у Пирата (\d+)\. На сколько больше\?$/);
      ck(m, "m-n3-05: prompt " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a >= 2 && a <= 40 && b >= 1 && b < a, "m-n3-05: a/b");
      ckEq(answerNum(inst), a - b, "m-n3-05: ответ");
    },
    "m-n3-06": function (inst) {
      var m = inst.prompt.match(/^Сколько десятков в числе (\d+)\?$/);
      ck(m, "m-n3-06: prompt " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n === 10 || n === 20 || n === 30 || n === 40, "m-n3-06: n");
      ckEq(answerNum(inst), n / 10, "m-n3-06: ответ");
    }
  };

  function verifyF(tpl, inst, level) {
    var id = tpl.id;
    if (id.indexOf("m-") === 0) {
      var ev = EXTRA_VERIFY[id];
      ck(ev, id + ": нет проверяющего");
      ev(inst);
      checkGeneric(id, inst, { count: level <= 2 ? 3 : 4, allowMult: false });
      return;
    }
    var v = F_VERIFY[id];
    ck(v, id + ": нет проверяющего");
    v(inst);
    var allowMult = id >= "f-14" && id <= "f-24";
    var count = null;
    if (id === "f-12") count = 3;
    else if (id === "f-14") count = (/Сколько всего\?$/.test(inst.prompt)) ? null : 4;
    else if (id === "f-24") count = 4;
    else count = level <= 2 ? 3 : 4;
    var answerNotOperand = id === "f-01" || (id >= "f-03" && id <= "f-09") || id === "f-12" || id === "f-13" || id === "f-15" || id === "f-16" || id === "f-17" || id === "f-18" || id === "f-19" || id === "f-20" || id === "f-21" || id === "f-22" || id === "f-23" || (id === "f-14" && /Сколько всего\?$/.test(inst.prompt));
    if (id === "f-14" && !/Сколько всего\?$/.test(inst.prompt)) answerNotOperand = false;
    checkGeneric(id, inst, {
      count: count,
      allowMult: allowMult,
      answerNotOperand: answerNotOperand
    });
    if (id === "f-03") {
      for (var i = 0; i < inst.options.length; i++) {
        ck(parseInt(inst.options[i].label, 10) <= 20, "f-03: вариант > 20");
      }
    }
    if (id >= "f-04" && id <= "f-09" && /^\d+$/.test(answerLabel(inst))) {
      var nums = numbersIn(inst.prompt).concat([answerNum(inst)]);
      var mx = 0;
      for (var j = 0; j < nums.length; j++) if (nums[j] > mx) mx = nums[j];
      ck(mx > 20, id + ": пример ветки темы д целиком в пределах 20: " + inst.prompt);
    }
  }

  // ============================================================
  // Тесты
  // ============================================================

  function getExercise(id) {
    var byId = C.mixedById || {};
    if (byId[id]) return byId[id];
    var lists = [C.mentalExercises || [], C.mixedTemplates || []];
    for (var l = 0; l < lists.length; l++) {
      for (var i = 0; i < lists[l].length; i++) if (lists[l][i].id === id) return lists[l][i];
    }
    return null;
  }

  reg("Реестр: 25 + 25 упражнений, уникальные id, регистрация", function () {
    ck(Array.isArray(C.mentalExercises), "нет F.Content.mentalExercises");
    ck(Array.isArray(C.mixedTemplates), "нет F.Content.mixedTemplates");
    ckEq(C.mentalExercises.length, 25, "mentalExercises.length");
    ckEq(C.mixedTemplates.length, 25, "mixedTemplates.length");
    ck(C.mixedById && typeof C.mixedById === "object", "нет F.Content.mixedById");
    ck(C.mixedGenerator && typeof C.mixedGenerator.next === "function", "нет F.Content.mixedGenerator");
    var ids = {}, i;
    for (i = 0; i < 25; i++) {
      var eid = "e-" + (i < 9 ? "0" : "") + (i + 1);
      var ex = C.mentalExercises[i];
      ckEq(ex.id, eid, "id e-упражнения " + i);
      ck(!ids[ex.id], "повтор id " + ex.id);
      ids[ex.id] = true;
      ckEq(ex.section, "e", ex.id + ": section");
      ckEq(ex.number, i + 1, ex.id + ": number");
      ck(ex.level >= 1 && ex.level <= 5, ex.id + ": level");
      ck(typeof ex.title === "string" && ex.title, ex.id + ": title");
      ck(typeof ex.subtopic === "string" && ex.subtopic, ex.id + ": subtopic");
      ck(typeof ex.generate === "function", ex.id + ": generate");
      ck(ex.mode === "choice" || ex.mode === "sequence" || ex.mode === "pairs" || ex.mode === "multi", ex.id + ": mode");
      ck(["W1", "W2", "W3", "W4", "W5", "W6", null].indexOf(ex.widget) !== -1, ex.id + ": widget");
    }
    var fids = {};
    for (i = 0; i < 25; i++) {
      var fid = "f-" + (i < 9 ? "0" : "") + (i + 1);
      var tp = C.mixedTemplates[i];
      ckEq(tp.id, fid, "id f-шаблона " + i);
      ck(!ids[tp.id], "повтор id " + tp.id);
      ids[tp.id] = true;
      ckEq(tp.section, "f", tp.id + ": section");
      ckEq(tp.number, i + 1, tp.id + ": number");
      ck(typeof tp.title === "string" && tp.title, tp.id + ": title");
      ck(typeof tp.generate === "function", tp.id + ": generate");
      if (i < 24) {
        ck(Array.isArray(tp.topics) && tp.topics.length >= 1, tp.id + ": topics");
        ck(Array.isArray(tp.levels) && tp.levels.length === 2, tp.id + ": levels");
        for (var t = 0; t < tp.topics.length; t++) ck("abcde".indexOf(tp.topics[t]) !== -1, tp.id + ": topic " + tp.topics[t]);
      }
    }
    ckEq(C.mixedTemplates.length, 25, "mixedTemplates остаётся 25 позиций f-01..f-25");
    ckEq(C.mixedExtraTemplates.length, 16, "mixedExtraTemplates: 16 шаблонов тем n1/n2/n3");
    ckEq(Object.keys(C.mixedById).length, 66, "mixedById: 50 + 16 id");
    for (var xi = 0; xi < C.mixedExtraTemplates.length; xi++) {
      var xe = C.mixedExtraTemplates[xi];
      ck(/^m-(n1|n2|n3)-\d\d$/.test(xe.id), "id extra-шаблона: " + xe.id);
      ck(typeof xe.generate === "function" && typeof xe._build === "function", xe.id + ": методы");
      ck(Array.isArray(xe.topics) && xe.topics.length === 1 && ["n1", "n2", "n3"].indexOf(xe.topics[0]) !== -1, xe.id + ": topics");
    }
    ck(getExercise("e-01") && getExercise("f-25"), "lookup по id");
    // регистрация в ядре (core/content.js подключён)
    if (typeof C.getExercisesBySection === "function") {
      ckEq(C.getExercisesBySection("e").length, 25, "зарегистрировано e");
      ckEq(C.getExercisesBySection("f").length, 25, "зарегистрировано f");
    }
  });

  reg("e: 25 упражнений × 200 seed-прогонов — инварианты и арифметика", function () {
    var exs = C.mentalExercises;
    ckEq(exs.length, 25, "e-упражнений");
    for (var i = 0; i < exs.length; i++) {
      var ex = exs[i];
      for (var s = 0; s < SEEDS; s++) {
        var rng = makeRng(seedFor(i, s));
        var inst;
        try {
          inst = ex.generate(rng);
        } catch (e) {
          throw new Error(ex.id + " seed " + s + ": " + (e && e.message));
        }
        try {
          verifyE(ex, inst);
        } catch (e2) {
          throw new Error(ex.id + " seed " + s + ": " + (e2 && e2.message));
        }
      }
    }
  });

  reg("e-18: канонический пример 36 + ? = 57 → 21", function () {
    var ex = getExercise("e-18");
    var found = 0;
    for (var s = 0; s < SEEDS; s++) {
      var inst = ex.generate(makeRng(seedFor(77, s)));
      if (inst.prompt === "36 + ? = 57. Какое число спряталось?") {
        found++;
        ckEq(answerNum(inst), 21, "канонический ответ 21");
      }
    }
    ck(found >= 1, "канонический пример e-18 ни разу не встретился за 200 прогонов");
  });

  reg("f: 25 шаблонов × 200 seed-прогонов — базовые инварианты", function () {
    var tps = C.mixedTemplates;
    ckEq(tps.length, 25, "f-шаблонов");
    for (var i = 0; i < tps.length; i++) {
      var tp = tps[i];
      for (var s = 0; s < SEEDS; s++) {
        var rng = makeRng(seedFor(100 + i, s));
        var inst;
        try {
          inst = tp.generate(rng);
        } catch (e) {
          throw new Error(tp.id + " seed " + s + ": " + (e && e.message));
        }
        try {
          if (i < 24) {
            var lv = tp.defaultLevel;
            verifyF(tp, inst, lv);
          } else {
            checkGeneric("f-25", inst, { allowMult: true });
          }
        } catch (e2) {
          throw new Error(tp.id + " seed " + s + ": " + (e2 && e2.message));
        }
      }
    }
  });

  reg("f: 74 комбинации «шаблон × уровень» × 200 = 14 800 прогонов", function () {
    var tps = C.mixedTemplates;
    var combos = 0, runs = 0;
    for (var i = 0; i < 24; i++) {
      var tp = tps[i];
      for (var lv = tp.levels[0]; lv <= tp.levels[1]; lv++) {
        combos++;
        for (var s = 0; s < SEEDS; s++) {
          runs++;
          var rng = makeRng(seedFor(1000 + i * 7 + lv, s));
          var inst;
          try {
            inst = tp.generate(rng, { level: lv });
          } catch (e) {
            throw new Error(tp.id + " L" + lv + " seed " + s + ": " + (e && e.message));
          }
          try {
            verifyF(tp, inst, lv);
          } catch (e2) {
            throw new Error(tp.id + " L" + lv + " seed " + s + ": " + (e2 && e2.message));
          }
        }
      }
    }
    ckEq(combos, 74, "число комбинаций шаблон×уровень");
    ckEq(runs, 14800, "число прогонов");
  });

  reg("f: уровни шаблонов соответствуют R4 (границы)", function () {
    var expected = {
      "f-01": [1, 3], "f-02": [1, 3], "f-03": [1, 4], "f-04": [1, 3], "f-05": [1, 3], "f-06": [2, 4],
      "f-07": [1, 3], "f-08": [3, 5], "f-09": [5, 5], "f-10": [1, 3], "f-11": [2, 5], "f-12": [2, 4],
      "f-13": [2, 5], "f-14": [1, 3], "f-15": [1, 3], "f-16": [1, 3], "f-17": [1, 3], "f-18": [2, 4],
      "f-19": [3, 5], "f-20": [2, 5], "f-21": [3, 5], "f-22": [2, 5], "f-23": [4, 5], "f-24": [3, 5]
    };
    for (var id in expected) {
      if (!Object.prototype.hasOwnProperty.call(expected, id)) continue;
      var tp = getExercise(id);
      ck(tp, "нет шаблона " + id);
      ckEq(tp.levels[0], expected[id][0], id + ": min level");
      ckEq(tp.levels[1], expected[id][1], id + ": max level");
    }
  });

  reg("f: полный микс 600 — все 24 подшаблона, 0 ошибок, 0 fallback", function () {
    var gen = C.mixedGenerator;
    var tps = C.mixedTemplates;
    var rng = makeRng(20261230);
    var history = [];
    var seen = {}, counts = {}, relaxedCount = 0, fallbackCount = 0;
    for (var n = 0; n < 600; n++) {
      var lv = (n % 5) + 1;
      var res = gen.next(rng, { level: lv, history: history });
      ck(res && res.instance && res.meta, "микс: пустой результат на шаге " + n);
      var meta = res.meta;
      ck(meta.templateId && meta.templateId !== "f-25", "микс: недопустимый templateId " + meta.templateId);
      ck(meta.level === lv, "микс: уровень изменился: " + meta.level + " вместо " + lv);
      if (meta.relaxed > 0) relaxedCount++;
      if (meta.fallback) fallbackCount++;
      var tp = getExercise(meta.templateId);
      ck(tp, "микс: нет шаблона " + meta.templateId);
      try {
        verifyF(tp, res.instance, lv);
      } catch (e) {
        throw new Error("микс шаг " + n + " " + meta.templateId + " L" + lv + ": " + (e && e.message));
      }
      seen[meta.templateId] = true;
      counts[meta.templateId] = (counts[meta.templateId] || 0) + 1;
      history.push(meta);
      if (history.length > 20) history.shift();
    }
    ckEq(fallbackCount, 0, "fallback в полном миксе");
    var missing = [];
    for (var i = 1; i <= 24; i++) {
      var id = "f-" + (i < 10 ? "0" : "") + i;
      if (!seen[id]) missing.push(id);
    }
    ckEq(missing.length, 0, "в полном миксе не встретились: " + missing.join(", "));
    ck(relaxedCount >= 0, "счётчик ослаблений");
  });

  reg("f: веса тем и перенормировка при недоступных темах", function () {
    var gen = C.mixedGenerator;
    ckEq(gen.TOPIC_WEIGHTS.a, 10, "вес а");
    ckEq(gen.TOPIC_WEIGHTS.b, 18, "вес б");
    ckEq(gen.TOPIC_WEIGHTS.c, 16, "вес в");
    ckEq(gen.TOPIC_WEIGHTS.d, 24, "вес г");
    ckEq(gen.TOPIC_WEIGHTS.e, 32, "вес д");
    ckEq(gen.TOPIC_WEIGHTS.n1, 10, "вес n1");
    ckEq(gen.TOPIC_WEIGHTS.n2, 18, "вес n2");
    ckEq(gen.TOPIC_WEIGHTS.n3, 14, "вес n3");
    ckEq(gen.TOPIC_ORDER.length, 8, "8 тем в TOPIC_ORDER");
    // уровень 5: тема а недоступна (шаблон 1 только 1–3)
    var rng = makeRng(4242);
    var history = [];
    for (var i = 0; i < 120; i++) {
      var res = gen.next(rng, { level: 5, history: history });
      ck(res.meta.topic !== "a", "на уровне 5 не должно быть темы а");
      ck(res.meta.level === 5, "уровень не должен сбрасываться");
      history.push(res.meta);
      if (history.length > 20) history.shift();
    }
    // только шаблон 1 на уровне 4: недоступен → не выбирается
    var fin = false;
    for (var j = 0; j < 60; j++) {
      var resWide = gen.next(makeRng(9000 + j), { level: 3, history: [] });
      if (resWide.meta.topic === "a") fin = true;
    }
    ck(fin, "тема а не выпадала на уровне 3");
  });

  reg("f: антиповтор (ответ 4, сигнатура 20, сцена K, факты F, набор вариантов 10)", function () {
    var gen = C.mixedGenerator;
    var rng = makeRng(777001);
    var history = [];
    var checked = 0;
    for (var n = 0; n < 250; n++) {
      var lv = (n % 4) + 2; // 2..5
      var res = gen.next(rng, { level: lv, history: history });
      var meta = res.meta;
      ck(meta.level === lv, "уровень изменился");
      if (meta.relaxed === 0) {
        checked++;
        var i;
        for (i = Math.max(0, history.length - 4); i < history.length; i++) {
          if (meta.answer !== undefined && meta.answer !== null) {
            ck(history[i].answer !== meta.answer, "антиповтор: ответ " + meta.answer + " повторился в последних 4");
          }
        }
        for (i = Math.max(0, history.length - 20); i < history.length; i++) {
          ck(history[i].signature !== meta.signature, "антиповтор: сигнатура повторилась в последних 20");
        }
        if (meta.optionKey) {
          for (i = Math.max(0, history.length - 10); i < history.length; i++) {
            ck(history[i].optionKey !== meta.optionKey, "антиповтор: набор вариантов повторился в последних 10");
          }
        }
        if (history.length >= 2) {
          ck(!(history[history.length - 1].templateId === meta.templateId && history[history.length - 2].templateId === meta.templateId),
            "антиповтор: шаблон 3 раза подряд");
          ck(!(history[history.length - 1].topic === meta.topic && history[history.length - 2].topic === meta.topic),
            "антиповтор: тема 3 раза подряд");
        }
        if (meta.scene) {
          for (i = Math.max(0, history.length - 8); i < history.length; i++) {
            ck(history[i].scene !== meta.scene, "антиповтор: сцена " + meta.scene + " в последних 8");
          }
        }
        if (meta.fact) {
          var pool = gen.factPool(meta.templateId, meta.level);
          if (pool.length) {
            var F = Math.min(15, Math.floor(pool.length / 2));
            var recent = [];
            for (i = history.length - 1; i >= 0 && recent.length < F; i--) {
              if (history[i].templateId === meta.templateId && history[i].fact) recent.push(history[i].fact);
            }
            ck(recent.indexOf(meta.fact) === -1, "антиповтор: факт " + meta.fact + " повторился в окне F=" + F);
          }
        }
      }
      history.push(meta);
      if (history.length > 20) history.shift();
    }
    ck(checked > 50, "слишком мало строгих шагов: " + checked);
    // проверка сцен отдельно: на уровне 4/5 сцены встречаются, и окно K=8 соблюдается
    var rng2 = makeRng(515151);
    var h2 = [];
    var scenesSeen = {}, sceneSteps = 0;
    for (var m = 0; m < 260; m++) {
      var res2 = gen.next(rng2, { level: 4, history: h2 });
      var met2 = res2.meta;
      if (met2.relaxed === 0 && met2.scene) {
        sceneSteps++;
        scenesSeen[met2.scene] = true;
        for (var q = Math.max(0, h2.length - 8); q < h2.length; q++) {
          ck(h2[q].scene !== met2.scene, "сцена " + met2.scene + " повторилась в K=8 (шаг " + m + ")");
        }
      }
      h2.push(met2);
      if (h2.length > 20) h2.shift();
    }
    ck(sceneSteps > 5, "сцен в контроле K слишком мало: " + sceneSteps);
    var scenePool = gen.SCENE_POOL;
    ckEq(scenePool.length, 10, "пул сцен = 10");
    // факты F: значения окон
    ckEq(gen.factWindow("f-17", 1), 9, "F f-17 L1");
    ckEq(gen.factWindow("f-17", 2), 13, "F f-17 L2");
    ckEq(gen.factWindow("f-18", 2), 4, "F f-18 L2");
    ckEq(gen.factWindow("f-18", 3), 5, "F f-18 L3");
    ckEq(gen.factWindow("f-18", 4), 9, "F f-18 L4");
    ckEq(gen.factWindow("f-19", 3), 4, "F f-19 L3");
    ckEq(gen.factWindow("f-19", 4), 15, "F f-19 L4");
    ckEq(gen.factWindow("f-19", 5), 15, "F f-19 L5");
    ckEq(gen.factWindow("f-20", 2), 13, "F f-20 L2");
    ckEq(gen.factWindow("f-20", 3), 15, "F f-20 L3");
  });

  reg("f: факты F внутри шаблона не повторяются", function () {
    var gen = C.mixedGenerator;
    var rng = makeRng(313131);
    var h = [];
    for (var n = 0; n < 80; n++) {
      var res = gen.next(rng, { level: 1, history: h, templates: ["f-17"] });
      var meta = res.meta;
      ckEq(meta.templateId, "f-17", "ограниченный шаблон");
      ckEq(meta.level, 1, "уровень не сбрасывается");
      ck(!meta.fallback, "не должно быть fallback");
      if (meta.relaxed === 0) {
        var recent = [];
        for (var i = h.length - 1; i >= 0 && recent.length < 9; i--) {
          if (h[i].templateId === "f-17" && h[i].fact) recent.push(h[i].fact);
        }
        ck(recent.indexOf(meta.fact) === -1, "факт f-17 повторился в окне F=9");
      }
      h.push(meta);
      if (h.length > 20) h.shift();
    }
  });

  reg("f: предохранитель без зацикливания на узких пулах", function () {
    var gen = C.mixedGenerator;
    // шаблон 2, уровень 1: всего 13 сигнатур < 20 — ослабление окна обязательно сработает
    var rng = makeRng(909090);
    var h = [];
    var relaxed = 0, fallback = 0;
    for (var n = 0; n < 90; n++) {
      var res = gen.next(rng, { level: 1, history: h, templates: ["f-02"] });
      var meta = res.meta;
      ckEq(meta.level, 1, "уровень не сброшен");
      ck(!meta.fallback, "fallback на узком пуле без нарушения инвариантов");
      if (meta.relaxed > 0) relaxed++;
      verifyF(getExercise("f-02"), res.instance, 1);
      h.push(meta);
      if (h.length > 20) h.shift();
    }
    ck(relaxed > 0, "предохранитель не ослаблял окно на узком пуле");
    // после ослабления генератор продолжает выдавать валидные задания того же уровня
    var res2 = gen.next(makeRng(111), { level: 1, history: h, templates: ["f-02"] });
    ckEq(res2.meta.level, 1, "уровень после ослабления");
    ck(!res2.meta.fallback, "fallback недопустим");
    // узкий фактовый пул f-18 L2 (8 фактов, F=4)
    var rng3 = makeRng(202020);
    var h3 = [];
    for (var m = 0; m < 60; m++) {
      var r3 = gen.next(rng3, { level: 2, history: h3, templates: ["f-18"] });
      ck(!r3.meta.fallback, "fallback f-18 L2");
      ckEq(r3.meta.level, 2, "уровень f-18 L2");
      verifyF(getExercise("f-18"), r3.instance, 2);
      h3.push(r3.meta);
      if (h3.length > 20) h3.shift();
    }
  });

  reg("f-12: сравнение — 3 знака, разница ≤ 12, равные пары, наивная ошибка", function () {
    var tp = getExercise("f-12");
    var total = 0, equal = 0, misleading = 0;
    for (var lv = 2; lv <= 4; lv++) {
      for (var s = 0; s < 200; s++) {
        var inst = tp.generate(makeRng(seedFor(500 + lv, s)), { level: lv });
        total++;
        var m = inst.prompt.match(/^Сравни: (.+) и (.+)\. Какой знак\?$/);
        ck(m, "f-12: формат");
        var e1 = m[1], e2 = m[2];
        ck(sameSet(optionLabels(inst), [">", "<", "="]), "f-12: кнопки-знаки");
        ckEq(inst.options.length, 3, "f-12: 3 кнопки");
        var v1 = evalExpr(e1), v2 = evalExpr(e2);
        var sign = v1 > v2 ? ">" : (v1 < v2 ? "<" : "=");
        ckEq(answerLabel(inst), sign, "f-12: знак");
        ck(Math.abs(v1 - v2) <= 12, "f-12: разница > 12");
        ck(v1 >= 1 && v1 <= 100 && v2 >= 1 && v2 <= 100, "f-12: значения вне 1..100");
        ck(/^\d+ [+−] \d+$/.test(e1) && /^\d+ [+−] \d+$/.test(e2), "f-12: выражения с действием");
        if (v1 === v2) equal++;
        var n1 = parseInt(e1.match(/^\d+/)[0], 10), n2 = parseInt(e2.match(/^\d+/)[0], 10);
        var naive = n1 > n2 ? ">" : (n1 < n2 ? "<" : "=");
        if (naive !== sign) misleading++;
      }
    }
    ck(total === 600, "f-12: прогонов 600");
    ck(equal >= 80 && equal <= 220, "f-12: доля равных пар ~25%, получено " + equal + "/" + total);
    ck(misleading >= total * 0.5, "f-12: доля «наивно неверных» слишком мала: " + misleading + "/" + total);
  });

  reg("f-14: равные группы и карточки (m≠g, 4 карточки, 1 лишняя/подходящая)", function () {
    var tp = getExercise("f-14");
    var modes = { numeric: 0, find: 0, not: 0 };
    var levelMRange = { 1: {}, 2: {}, 3: {} };
    for (var lv = 1; lv <= 3; lv++) {
      for (var s = 0; s < 200; s++) {
        var inst = tp.generate(makeRng(seedFor(700 + lv, s)), { level: lv });
        verifyF(tp, inst, lv);
        var m = inst.prompt.match(/^В (\d+) (?:корзину|корзины|корзин) положили по (\d+) (?:яблоку|яблока|яблок)\. (.+)$/);
        var mm = parseInt(m[1], 10), gg = parseInt(m[2], 10);
        levelMRange[lv][mm] = true;
        var tail = m[3];
        if (tail === "Сколько всего?") {
          modes.numeric++;
          ck(mm * gg <= 36, "f-14: произведение > 36");
        } else if (tail === "Что подходит?") {
          modes.find++;
          ck(mm !== gg, "f-14: m=g в режиме подходит");
          ckEq(inst.options.length, 4, "f-14: 4 карточки");
          var cnt = 0;
          for (var i = 0; i < inst.options.length; i++) {
            ck(/×|\+|−/.test(inst.options[i].label), "f-14: карточка-выражение: " + inst.options[i].label);
            if (evalExpr(inst.options[i].label) === mm * gg) cnt++;
          }
          ckEq(cnt, 1, "f-14: ровно одна подходящая");
        } else if (tail === "Что НЕ подходит?") {
          modes.not++;
          ck(mm !== gg, "f-14: m=g в режиме НЕ подходит");
          ckEq(inst.options.length, 4, "f-14: 4 карточки");
          var cnt2 = 0;
          for (var j = 0; j < inst.options.length; j++) {
            if (evalExpr(inst.options[j].label) === mm * gg) cnt2++;
          }
          ckEq(cnt2, 3, "f-14: ровно три верные формы");
          var wrongExp = inst.options.filter(function (o) { return evalExpr(o.label) !== mm * gg; });
          ckEq(wrongExp.length, 1, "f-14: одна неподходящая");
          ckEq(answerLabel(inst), wrongExp[0].label, "f-14: ответ — неподходящая");
        } else {
          ck(false, "f-14: неизвестный режим: " + tail);
        }
      }
    }
    ck(modes.numeric > 50 && modes.find > 50 && modes.not > 50, "f-14: должны встречаться все три режима");
    ckEq(Object.keys(levelMRange[1]).join(","), "2", "f-14: L1 m=2");
    ck(Object.keys(levelMRange[2]).sort().join(",") === "3,4", "f-14: L2 m=3,4");
    ck(Object.keys(levelMRange[3]).sort().join(",") === "5,6", "f-14: L3 m=5,6");
  });

  reg("f-21: умножение ± c, неверный порядок только для +, без 77", function () {
    var tp = getExercise("f-21");
    var plusRuns = 0, minusRuns = 0, wrongOrderSeen = 0;
    for (var lv = 3; lv <= 5; lv++) {
      for (var s = 0; s < 200; s++) {
        var inst = tp.generate(makeRng(seedFor(900 + lv, s)), { level: lv });
        verifyF(tp, inst, lv);
        var p = inst.prompt, m, a, b, c, sign;
        if ((m = p.match(/^(\d+) × (\d+) ([+−]) (\d+) = \?$/))) {
          a = parseInt(m[1], 10); b = parseInt(m[2], 10); sign = m[3]; c = parseInt(m[4], 10);
        } else if ((m = p.match(/^По (\d+) взяли (\d+) (?:раз|раза|раз) и ещё (\d+)\. Сколько\?$/))) {
          a = parseInt(m[1], 10); b = parseInt(m[2], 10); c = parseInt(m[3], 10); sign = "+";
        } else if ((m = p.match(/^По (\d+) взяли (\d+) (?:раз|раза|раз), убрали (\d+)\. Сколько\?$/))) {
          a = parseInt(m[1], 10); b = parseInt(m[2], 10); c = parseInt(m[3], 10); sign = "−";
        } else ck(false, "f-21: формат");
        var labels = optionLabels(inst);
        var ans = sign === "+" ? a * b + c : a * b - c;
        ckEq(answerNum(inst), ans, "f-21: ответ");
        if (sign === "+") {
          plusRuns++;
          var wo = a * (b + c);
          if (wo <= 100 && wo !== ans) {
            ck(labels.indexOf(String(wo)) !== -1, "f-21: нет дистрактора " + wo + " для " + p);
            wrongOrderSeen++;
          }
        } else {
          minusRuns++;
          ck(c < a * b, "f-21: c >= произведения");
          var wo2 = a * (b + c);
          if (wo2 <= 100 && wo2 !== ans) ck(labels.indexOf(String(wo2)) === -1, "f-21: для − нельзя a×(b+c): " + p);
          for (var i = 0; i < labels.length; i++) {
            var val = parseInt(labels[i], 10);
            ck(val >= 1 && val <= 100, "f-21: вариант вне 1..100");
          }
        }
      }
    }
    ck(plusRuns > 50 && minusRuns > 50, "f-21: мало примеров + или −");
    ck(wrongOrderSeen > 10, "f-21: дистрактор неверного порядка не встречался");
    // контрольная проверка формулы 6 × (3 + 5) = 48, а не 77
    ckEq(6 * (3 + 5), 48, "6 × (3 + 5)");
    ck(6 * (3 + 5) !== 77, "48 ≠ 77");
  });

  reg("f-24: найди лишнее — 4 карточки, 1 лишняя, W выше/ниже, смена правила", function () {
    var tp = getExercise("f-24");
    var status = { expr: 0, eq: 0, above: 0, below: 0, canonical: 0 };
    var posCount = [0, 0, 0, 0];
    for (var lv = 3; lv <= 5; lv++) {
      for (var s = 0; s < 200; s++) {
        var inst = tp.generate(makeRng(seedFor(1100 + lv, s)), { level: lv });
        verifyF(tp, inst, lv);
        var labels = optionLabels(inst);
        var isEq = /=/.test(labels[0]);
        if (isEq) status.eq++; else status.expr++;
        var ans = answerLabel(inst);
        var idx = labels.indexOf(ans);
        ck(idx >= 0 && idx < 4, "f-24: позиция лишней");
        posCount[idx]++;
        // W выше или ниже V
        var vals = [];
        if (!isEq) {
          for (var i = 0; i < 4; i++) vals.push(evalExpr(labels[i]));
        } else {
          for (var j = 0; j < 4; j++) vals.push(evalEquality(labels[j]).value);
        }
        var extraVal = vals[idx];
        var mainVal = vals[(idx + 1) % 4];
        if (extraVal > mainVal) status.above++;
        else if (extraVal < mainVal) status.below++;
        if (labels.slice().sort().join("|") === ["2 × 6 = 12", "6 + 2 = 12", "6 + 6 = 12", "6 × 2 = 12"].sort().join("|")) status.canonical++;
      }
    }
    ck(status.expr > 100 && status.eq > 100, "f-24: должны быть оба подрежима");
    ck(status.above > 100 && status.below > 100, "f-24: W выше/ниже должны встречаться оба");
    for (var p = 0; p < 4; p++) ck(posCount[p] > 100, "f-24: позиция лишней " + p + " встречается редко: " + posCount[p]);
    // «правило не повторяется 2 раза подряд» на уровне генератора
    var gen = C.mixedGenerator;
    var rng = makeRng(55555);
    var h = [];
    var for24 = 0;
    for (var n = 0; n < 70; n++) {
      var res = gen.next(rng, { level: 3, history: h, templates: ["f-24"] });
      var meta = res.meta;
      ckEq(meta.templateId, "f-24", "ограничение f-24");
      if (h.length && h[h.length - 1].templateId === "f-24") {
        ck(h[h.length - 1].rule !== meta.rule, "f-24: правило повторилось 2 раза подряд");
        for24++;
      }
      h.push(meta);
      if (h.length > 20) h.shift();
    }
    ck(for24 >= 5, "f-24: недостаточно последовательных шагов для проверки правила");
  });

  reg("Детерминизм генераторов e/f/mixed", function () {
    var i;
    for (i = 0; i < C.mentalExercises.length; i++) {
      var ex = C.mentalExercises[i];
      var a = ex.generate(makeRng(13579 + i));
      var b = ex.generate(makeRng(13579 + i));
      ckEq(JSON.stringify(a), JSON.stringify(b), ex.id + ": не детерминировано");
    }
    for (i = 0; i < C.mixedTemplates.length; i++) {
      var tp = C.mixedTemplates[i];
      var lv = tp.levels ? tp.levels[0] : 3;
      var a2 = tp.generate(makeRng(24680 + i), { level: lv });
      var b2 = tp.generate(makeRng(24680 + i), { level: lv });
      ckEq(JSON.stringify(a2), JSON.stringify(b2), tp.id + ": не детерминировано");
    }
    var gen = C.mixedGenerator;
    function run(seed) {
      var rng = makeRng(seed);
      var hist = [];
      var out = [];
      for (var n = 0; n < 40; n++) {
        var res = gen.next(rng, { level: (n % 4) + 2, history: hist });
        out.push({ inst: res.instance, meta: res.meta });
        hist.push(res.meta);
        if (hist.length > 20) hist.shift();
      }
      return JSON.stringify(out);
    }
    ckEq(run(97531), run(97531), "mixedGenerator.next: не детерминировано");
  });

  reg("Кодировка и запрещённые операции в шаблонах (выборка 200)", function () {
    // отдельный проход по всем 50 позициям: нет деления/отрицательных/дробей/иероглифов
    var lists = [C.mentalExercises, C.mixedTemplates];
    for (var l = 0; l < lists.length; l++) {
      for (var i = 0; i < lists[l].length; i++) {
        var ex = lists[l][i];
        for (var s = 0; s < 20; s++) {
          var inst = ex.generate(makeRng(555 + i * 13 + s + l * 100));
          var strings = allStrings(inst);
          for (var k = 0; k < strings.length; k++) {
            var str = String(strings[k]);
            ck(!/[\uFFFD\u3000-\u9FFF\uAC00-\uD7AF]/.test(str), ex.id + ": битая кодировка/CJK: " + str);
            ck(!/[/÷]/.test(str), ex.id + ": деление: " + str);
            ck(!/(^|[\s(=:])[-−]\d/.test(str), ex.id + ": отрицательное: " + str);
          }
          var allowMult = ex.section === "f" && ex.id >= "f-14";
          if (!allowMult) ck(inst.prompt.indexOf("×") === -1, ex.id + ": умножение вне 14–24: " + inst.prompt);
        }
      }
    }
  });

  // ============================================================
  // Проверка правил R4 FIX по видам ответов
  // ============================================================
  reg("R4 FIX: типы ответов (число 1–100, знак 12, карточки 14/24)", function () {
    // числовые шаблоны 1–11, 13, 15–23, числовой режим 14: ответ 1–100
    var numericIds = ["f-01", "f-02", "f-03", "f-04", "f-05", "f-06", "f-07", "f-08", "f-09", "f-10", "f-11", "f-13", "f-15", "f-16", "f-17", "f-18", "f-19", "f-20", "f-21", "f-22", "f-23"];
    for (var i = 0; i < numericIds.length; i++) {
      var tp = getExercise(numericIds[i]);
      var lv = tp.levels[0];
      var inst = tp.generate(makeRng(8080 + i), { level: lv });
      var ans = checkNumericAnswer(numericIds[i], inst);
      ck(ans >= 1 && ans <= 100, numericIds[i] + ": ответ вне 1..100: " + ans);
    }
    var t12 = getExercise("f-12");
    var inst12 = t12.generate(makeRng(8081), { level: 2 });
    ck([">", "<", "="].indexOf(answerLabel(inst12)) !== -1, "f-12: ответ-знак");
    var t14 = getExercise("f-14");
    var cardSeen = 0, numSeen = 0;
    for (var s = 0; s < 100; s++) {
      var i14 = t14.generate(makeRng(8082 + s), { level: 2 });
      if (/Сколько всего\?$/.test(i14.prompt)) {
        numSeen++;
        var a14 = answerNum(i14);
        ck(a14 >= 1 && a14 <= 100, "f-14 numeric: ответ вне 1..100");
      } else {
        cardSeen++;
        ckEq(i14.options.length, 4, "f-14 cards: 4 карточки");
      }
    }
    ck(cardSeen > 10 && numSeen > 10, "f-14: оба вида ответа");
    var t24 = getExercise("f-24");
    for (var j = 0; j < 50; j++) {
      var i24 = t24.generate(makeRng(8090 + j), { level: 3 });
      ckEq(i24.options.length, 4, "f-24: 4 карточки");
    }
  });

  reg("Запрет ×0/×1, деления, отрицательных и чисел >100 во всех 50 позициях", function () {
    var lists = [C.mentalExercises, C.mixedTemplates];
    for (var l = 0; l < lists.length; l++) {
      for (var i = 0; i < lists[l].length; i++) {
        var ex = lists[l][i];
        var allowMult = ex.section === "f" && ex.id >= "f-14";
        for (var s = 0; s < 20; s++) {
          var inst = ex.generate(makeRng(4321 + i * 17 + s + l * 500));
          checkSafety(ex.id, inst, allowMult);
        }
      }
    }
  });


  // ============================================================
  // Новые темы n1/n2/n3 в смешанном генераторе
  // ============================================================
  reg("mixed n1/n2/n3: resolveAvailableTopics и фильтр availableTopics", function () {
    var gen = C.mixedGenerator;
    ck(typeof gen.resolveAvailableTopics === "function", "resolveAvailableTopics экспортирован");
    deepEq(gen.resolveAvailableTopics(["n1"]), ["n1"], "только n1");
    deepEq(gen.resolveAvailableTopics(["n1", "n2"]), ["n1", "n2"], "n1 и n2");
    deepEq(gen.resolveAvailableTopics(["n1", "n2", "n3", "b"]), ["n1", "n2", "n3", "b"], "порядок тем");
    deepEq(gen.resolveAvailableTopics(["zzz", "f"]), [], "неизвестные/не-темы отфильтрованы");
    deepEq(gen.resolveAvailableTopics(), [], "без аргумента — пусто (fail-closed)");
    deepEq(gen.resolveAvailableTopics(null), [], "null — пусто (fail-closed)");
    ck(gen.next(makeRng(1), { level: 1, history: [], availableTopics: [] }) === null, "availableTopics:[] — явная пустота");
    ck(gen.next(makeRng(1), { level: 1, history: [], availableTopics: null }) === null, "availableTopics:null — явная пустота");
    ck(gen.fallback(makeRng(1), []) === null, "fallback с пустым списком тем — null");
    var fbN1 = gen.fallback(makeRng(2), ["n1"]);
    ck(fbN1 && fbN1.instance && fbN1.meta && fbN1.meta.topic === "n1", "fallback по открытой теме n1");
    ck(fbN1.meta.templateId.indexOf("m-n1-") === 0, "fallback n1 — шаблон m-n1-*: " + fbN1.meta.templateId);
    ck(!/[×x*]|умнож/i.test(fbN1.instance.prompt), "fallback n1 без умножения: " + fbN1.instance.prompt);

    var combos = [
      [["n1"], ["m-n1-"]],
      [["n1", "n2"], ["m-n1-", "m-n2-"]],
      [["n1", "n2", "n3"], ["m-n1-", "m-n2-", "m-n3-"]],
      [["n2", "b"], ["m-n2-", "f-02", "f-03", "f-10", "f-11", "f-12", "f-13", "f-22", "f-23", "f-24"]]
    ];
    for (var c = 0; c < combos.length; c++) {
      var allowed = combos[c][0], prefixes = combos[c][1];
      var rng = makeRng(9000 + c);
      var hist = [];
      for (var n = 0; n < 80; n++) {
        var res = gen.next(rng, { level: 1 + (n % 3), history: hist, availableTopics: allowed });
        ck(res && res.instance && res.meta, "пустой результат");
        ck(!res.meta.fallback, "fallback при доступных темах: " + allowed.join(","));
        var okPrefix = false;
        for (var p = 0; p < prefixes.length; p++) {
          if (res.meta.templateId.indexOf(prefixes[p]) === 0) okPrefix = true;
        }
        ck(okPrefix, "тема вне доступных (" + allowed.join(",") + "): " + res.meta.templateId);
        ck(allowed.indexOf(res.meta.topic) !== -1, "topic вне availableTopics: " + res.meta.topic);
        checkGeneric(res.meta.templateId, res.instance, { allowMult: false });
        hist.push(res.meta);
        if (hist.length > 20) hist.shift();
      }
    }
    // без availableTopics темы n1/n2/n3 тоже участвуют
    var rngAll = makeRng(424242);
    var hAll = [];
    var seenT = {};
    for (var k = 0; k < 300; k++) {
      var r = gen.next(rngAll, { level: 1 + (k % 3), history: hAll });
      seenT[r.meta.topic] = true;
      hAll.push(r.meta);
      if (hAll.length > 20) hAll.shift();
    }
    ck(seenT.n1 && seenT.n2 && seenT.n3, "без availableTopics новые темы не выпадают: " + JSON.stringify(seenT));
  });

  reg("mixed n1/n2/n3: 16 шаблонов × уровни 1–3 × 100 seed — валидность и отсутствие на уровнях 4–5", function () {
    var extra = C.mixedExtraTemplates || [];
    ckEq(extra.length, 16, "extra-шаблонов");
    var ids = {};
    for (var i = 0; i < extra.length; i++) {
      var tp = extra[i];
      ck(!ids[tp.id], "дубль " + tp.id);
      ids[tp.id] = true;
      for (var lv = 1; lv <= 3; lv++) {
        for (var s = 1; s <= 100; s++) {
          var inst = tp.generate(makeRng(seedFor(500 + i, s + lv * 1000)), { level: lv });
          try { verifyF(tp, inst, lv); } catch (e) { throw new Error(tp.id + " L" + lv + " seed " + s + ": " + e.message); }
        }
      }
      // на уровнях 4–5 шаблоны не выбираются генератором
      var rng = makeRng(777 + i);
      var hist = [];
      for (var n = 0; n < 30; n++) {
        var res = C.mixedGenerator.next(rng, { level: 4 + (n % 2), history: hist });
        ck(res.meta.templateId.indexOf("m-") !== 0, "extra-шаблон на уровне 4–5: " + res.meta.templateId);
        hist.push(res.meta);
        if (hist.length > 20) hist.shift();
      }
    }
  });

})();
