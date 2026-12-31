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

  function eq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error((msg ? msg + ": " : "") + "ожидалось " + JSON.stringify(expected) + ", получено " + JSON.stringify(actual));
    }
  }

  function ck(cond, msg) {
    if (!cond) throw new Error(msg || "Проверка не прошла");
  }

  function ckEq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error((msg || "значение") + ": ожидалось " + JSON.stringify(expected) + ", получено " + JSON.stringify(actual));
    }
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

  function seedFor(ei, s) {
    return ((s + 1) * 2654435761 + (ei + 1) * 40503 + 54321) >>> 0;
  }

  function getExercises() {
    return C.multExercises || [];
  }

  function getById(id) {
    var byId = C.multById || {};
    if (byId[id]) return byId[id];
    var exs = getExercises();
    for (var i = 0; i < exs.length; i++) if (exs[i].id === id) return exs[i];
    return null;
  }

  function checkInt(v, msg) {
    assert(typeof v === "number" && isFinite(v) && Math.floor(v) === v, msg + " (не целое: " + v + ")");
  }

  function checkStr(s, msg) {
    assert(typeof s === "string" && s.length > 0, msg);
  }

  function inRange(v, lo, hi) {
    return v >= lo && v <= hi;
  }

  function strictWordCount(s) {
    var parts = String(s == null ? "" : s).split(/\s+/);
    var n = 0;
    for (var i = 0; i < parts.length; i++) {
      if (/[0-9A-Za-zА-Яа-яЁё]/.test(parts[i])) n++;
    }
    return n;
  }

  function sortedNums(arr) {
    return arr.slice().sort(function (a, b) { return a - b; });
  }

  function sameSorted(a, b) {
    a = sortedNums(a);
    b = sortedNums(b);
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  function sortedStrings(arr) {
    return arr.slice().sort();
  }

  function sameStringSet(a, b) {
    a = sortedStrings(a);
    b = sortedStrings(b);
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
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

  function correctLabels(inst) {
    var out = [];
    for (var i = 0; i < inst.options.length; i++) {
      if (inst.correctIds.indexOf(inst.options[i].id) !== -1) out.push(inst.options[i].label);
    }
    return out;
  }

  function parseExpr(label) {
    var m = String(label).match(/^(\d+)\s*×\s*(\d+)$/);
    if (!m) return null;
    var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
    return { a: a, b: b, value: a * b };
  }

  function parseAdd(label) {
    var m = String(label).match(/^(\d+)(?:\s*\+\s*(\d+))+$/);
    if (!m) return null;
    var parts = String(label).split(/\s*\+\s*/);
    var terms = [];
    for (var i = 0; i < parts.length; i++) {
      if (!/^\d+$/.test(parts[i])) return null;
      terms.push(parseInt(parts[i], 10));
    }
    var sum = 0;
    for (i = 0; i < terms.length; i++) sum += terms[i];
    return { terms: terms, value: sum };
  }

  function parseEq(label) {
    var m = String(label).match(/^(\d+)\s*×\s*(\d+)\s*=\s*(\d+)$/);
    if (!m) return null;
    return {
      a: parseInt(m[1], 10), b: parseInt(m[2], 10), shown: parseInt(m[3], 10),
      value: parseInt(m[1], 10) * parseInt(m[2], 10)
    };
  }

  function evalExprLabel(label) {
    var e = parseExpr(label);
    if (e) return e.value;
    var a = parseAdd(label);
    if (a) return a.value;
    return NaN;
  }

  function mulExpressions(str) {
    var out = [];
    var re = /(\d+|\?)\s*×\s*(\d+|\?)/g;
    var m;
    str = String(str == null ? "" : str);
    while ((m = re.exec(str)) !== null) {
      out.push({ left: m[1], right: m[2] });
    }
    return out;
  }

  function instanceStrings(inst, includeHints) {
    var out = [inst.prompt, inst.speech];
    if (Array.isArray(inst.options)) {
      for (var i = 0; i < inst.options.length; i++) out.push(inst.options[i].label);
    }
    if (Array.isArray(inst.slots)) {
      for (i = 0; i < inst.slots.length; i++) {
        if (inst.slots[i].label !== undefined) out.push(inst.slots[i].label);
      }
    }
    if (Array.isArray(inst.cards)) {
      for (i = 0; i < inst.cards.length; i++) out.push(inst.cards[i].label);
    }
    if (Array.isArray(inst.left)) {
      for (i = 0; i < inst.left.length; i++) out.push(inst.left[i].label);
    }
    if (Array.isArray(inst.right)) {
      for (i = 0; i < inst.right.length; i++) out.push(inst.right[i].label);
    }
    if (includeHints && inst.hint) {
      out.push(inst.hint.after2);
      for (i = 0; i < inst.hint.steps.length; i++) out.push(inst.hint.steps[i]);
    }
    return out;
  }

  // ============================================================
  // Валидация виджетов
  // ============================================================
  function validateWidget(ex, visual) {
    if (ex.widget === null) {
      if (ex.id === "c-06" && visual && visual.widget === "W6") return;
      assert(visual === null || visual === undefined, ex.id + ": visual должен быть null при widget=null");
      return;
    }
    assert(visual && typeof visual === "object", ex.id + ": visual отсутствует");
    assert(visual.widget === ex.widget, ex.id + ": виджет " + visual.widget + " не совпадает с " + ex.widget);
    var d = visual.data;
    assert(d && typeof d === "object", ex.id + ": нет data виджета");
    var i;
    if (ex.widget === "W1") {
      ["min", "max", "step", "windowStart", "windowEnd"].forEach(function (k) {
        checkInt(d[k], ex.id + ": W1." + k);
      });
      assert(d.step > 0, ex.id + ": W1.step <= 0");
      assert(d.min < d.max, ex.id + ": W1 min >= max");
      assert(d.min >= 0 && d.max <= 100, ex.id + ": W1 лента вне 0..100");
      assert(inRange(d.windowStart, d.min, d.max) && inRange(d.windowEnd, d.min, d.max), ex.id + ": W1 окно вне ленты");
      assert(d.windowStart <= d.windowEnd, ex.id + ": W1 окно перевёрнуто");
      assert((d.windowStart - d.min) % d.step === 0, ex.id + ": W1 окно не выровнено по шагу");
      assert((d.windowEnd - d.windowStart) % d.step === 0, ex.id + ": W1 окно не кратно шагу");
      var count = (d.windowEnd - d.windowStart) / d.step + 1;
      assert(count >= 10 && count <= 12, ex.id + ": W1 окно из " + count + " чисел, нужно 10–12");
      ["markers", "highlight"].forEach(function (k) {
        assert(Array.isArray(d[k]), ex.id + ": W1." + k + " не массив");
        for (var j = 0; j < d[k].length; j++) {
          var n = d[k][j];
          checkInt(n, ex.id + ": W1." + k);
          assert(n >= d.windowStart && n <= d.windowEnd, ex.id + ": W1." + k + " " + n + " вне окна");
          assert((n - d.windowStart) % d.step === 0, ex.id + ": W1." + k + " " + n + " не на шаге ленты");
        }
      });
    } else if (ex.widget === "W4") {
      checkInt(d.whole, ex.id + ": W4.whole");
      checkInt(d.known, ex.id + ": W4.known");
      assert(d.unknown === true, ex.id + ": W4.unknown должен быть true");
      assert(d.known >= 1 && d.whole > d.known, ex.id + ": W4 whole/known некорректны");
      assert(d.whole <= 100, ex.id + ": W4.whole > 100");
    } else if (ex.widget === "W5") {
      assert(d.mode === "pythagoras", ex.id + ": W5 в M2 должен быть mode=pythagoras");
      assert(Array.isArray(d.highlight) && Array.isArray(d.missing), ex.id + ": W5 массивы отсутствуют");
      ["highlight", "missing"].forEach(function (k) {
        var seen = {};
        for (var j = 0; j < d[k].length; j++) {
          var cell = d[k][j];
          checkInt(cell.row, ex.id + ": W5." + k + ".row");
          checkInt(cell.col, ex.id + ": W5." + k + ".col");
          assert(inRange(cell.row, 1, 10) && inRange(cell.col, 1, 10), ex.id + ": W5." + k + " вне 1..10");
          var key = cell.row + ":" + cell.col;
          assert(!seen[key], ex.id + ": W5." + k + " повтор клетки " + key);
          seen[key] = true;
        }
      });
    } else if (ex.widget === "W6") {
      assert(Array.isArray(d.groups) && d.groups.length >= 1, ex.id + ": W6.groups пуст");
      var firstCount = null;
      for (i = 0; i < d.groups.length; i++) {
        var grp = d.groups[i];
        checkInt(grp.count, ex.id + ": W6.count");
        assert(grp.count >= 0 && grp.count <= 20, ex.id + ": W6.count вне 0..20");
        if (firstCount === null) firstCount = grp.count;
        assert(grp.count === firstCount, ex.id + ": W6 группы должны быть равными");
        if (grp.label !== undefined) assert(typeof grp.label === "string", ex.id + ": W6.label не строка");
        if (grp.icon !== undefined) assert(typeof grp.icon === "string", ex.id + ": W6.icon не строка");
      }
      if (d.columns !== undefined) {
        checkInt(d.columns, ex.id + ": W6.columns");
        assert(d.columns >= 1 && d.columns <= 8, ex.id + ": W6.columns вне 1..8");
      }
    } else {
      throw new Error(ex.id + ": неожиданный виджет " + ex.widget);
    }
  }

  // ============================================================
  // Ожидаемое число вариантов
  // ============================================================
  function expectedChoiceCount(ex) {
    if (ex.id === "c-05") return 4;
    if (ex.id === "d-25") return 3;
    if (ex.id === "c-22" || ex.id === "d-14") return 3;
    return ex.level <= 2 ? 3 : 4;
  }

  var EXPECTED_MULTI = { "c-06": 4, "c-19": 5, "c-25": 6, "d-12": 4, "d-18": 5, "d-23": 5 };
  var EXPECTED_PAIRS = { "c-02": 2, "c-17": 3, "d-06": 4, "d-20": 5 };

  function validateChoice(ex, inst) {
    var want = expectedChoiceCount(ex);
    assert(Array.isArray(inst.options) && inst.options.length === want,
      ex.id + ": вариантов " + (inst.options && inst.options.length) + ", ожидалось " + want);
    var ids = {}, labels = {}, i;
    var allNumeric = true;
    for (i = 0; i < inst.options.length; i++) {
      var o = inst.options[i];
      assert(o && typeof o.id === "string" && o.id.length > 0, ex.id + ": у варианта нет id");
      assert(!ids[o.id], ex.id + ": повтор id варианта " + o.id);
      ids[o.id] = true;
      assert(typeof o.label === "string" && o.label.length > 0, ex.id + ": пустой label варианта");
      assert(!labels[o.label], ex.id + ": повтор записи варианта " + o.label);
      labels[o.label] = true;
      if (!/^\d+$/.test(o.label)) allNumeric = false;
    }
    var correctSeen = 0;
    for (i = 0; i < inst.options.length; i++) {
      if (inst.options[i].id === inst.answerId) correctSeen++;
    }
    assert(correctSeen === 1, ex.id + ": answerId не найден ровно у одного варианта");
    if (allNumeric) {
      var vals = {};
      for (i = 0; i < inst.options.length; i++) {
        var v = parseInt(inst.options[i].label, 10);
        assert(v >= 1 && v <= 100, ex.id + ": вариант " + v + " вне 1..100");
        assert(!vals[v], ex.id + ": повтор значения варианта " + v);
        vals[v] = true;
      }
    } else {
      var signs = inst.options.every(function (o) { return o.label === ">" || o.label === "<" || o.label === "="; });
      if (signs) {
        assert(inst.options.length === 3, ex.id + ": у знаков должно быть 3 варианта");
      }
    }
  }

  function validateSequence(ex, inst) {
    assert(Array.isArray(inst.slots) && inst.slots.length >= 2, ex.id + ": слотов < 2");
    assert(Array.isArray(inst.cards), ex.id + ": нет cards");
    var slotIds = {}, empty = [], expected = [], i;
    for (i = 0; i < inst.slots.length; i++) {
      var s = inst.slots[i];
      assert(s && typeof s.id === "string" && !slotIds[s.id], ex.id + ": id слота повторяется или пуст");
      slotIds[s.id] = true;
      var hasFixed = s.fixed !== null && s.fixed !== undefined;
      var hasExp = s.expected !== null && s.expected !== undefined;
      assert(hasFixed !== hasExp, ex.id + ": слот " + s.id + " должен иметь ровно одно из fixed/expected");
      if (s.label !== undefined) assert(typeof s.label === "string" && s.label.length > 0, ex.id + ": пустой label слота");
      if (hasFixed) {
        checkInt(s.fixed, ex.id + ": fixed");
        assert(inRange(s.fixed, 1, 100), ex.id + ": fixed " + s.fixed + " вне 1..100");
      }
      if (hasExp) {
        checkInt(s.expected, ex.id + ": expected");
        assert(inRange(s.expected, 1, 100), ex.id + ": expected " + s.expected + " вне 1..100");
        empty.push(s.id);
        expected.push(s.expected);
      }
    }
    assert(empty.length >= 1, ex.id + ": нет пустых слотов");
    assert(inst.cards.length === empty.length, ex.id + ": карточек " + inst.cards.length + ", пустых слотов " + empty.length);
    var cardIds = {}, cardLabels = {}, cardVals = [];
    for (i = 0; i < inst.cards.length; i++) {
      var c = inst.cards[i];
      assert(c && typeof c.id === "string" && !cardIds[c.id], ex.id + ": id карточки повторяется или пуст");
      cardIds[c.id] = true;
      checkInt(c.value, ex.id + ": value карточки");
      assert(inRange(c.value, 1, 100), ex.id + ": карточка " + c.value + " вне 1..100");
      assert(typeof c.label === "string" && c.label.length > 0, ex.id + ": пустой label карточки");
      assert(!cardLabels[c.label], ex.id + ": повтор label карточки " + c.label);
      cardLabels[c.label] = true;
      if (ex.id === "d-22") {
        var pe = parseExpr(c.label);
        assert(pe && pe.value === c.value, ex.id + ": карточка " + c.label + " не соответствует значению " + c.value);
      } else {
        assert(c.label === String(c.value), ex.id + ": label карточки не совпадает со значением");
      }
      cardVals.push(c.value);
    }
    assert(sameSorted(cardVals, expected), ex.id + ": карточки " + JSON.stringify(cardVals) + " не равны ожидаемым " + JSON.stringify(expected));
  }

  function validatePairs(ex, inst) {
    assert(Array.isArray(inst.left) && inst.left.length >= 2, ex.id + ": left мало");
    assert(Array.isArray(inst.right) && inst.right.length === inst.left.length, ex.id + ": right длины не совпадают");
    if (EXPECTED_PAIRS[ex.id]) eq(inst.left.length, EXPECTED_PAIRS[ex.id], ex.id + ": число пар");
    var leftIds = {}, rightIds = {}, leftLabels = {}, rightLabels = {}, i;
    for (i = 0; i < inst.left.length; i++) {
      var l = inst.left[i];
      assert(l && typeof l.id === "string" && !leftIds[l.id], ex.id + ": id left повторяется или пуст");
      leftIds[l.id] = true;
      assert(typeof l.label === "string" && l.label.length > 0, ex.id + ": пустой label левой карточки");
      assert(!leftLabels[l.label], ex.id + ": левые подписи не уникальны: " + l.label);
      leftLabels[l.label] = true;
    }
    var allNumRight = true;
    for (i = 0; i < inst.right.length; i++) {
      var r = inst.right[i];
      assert(r && typeof r.id === "string" && !rightIds[r.id], ex.id + ": id right повторяется или пуст");
      rightIds[r.id] = true;
      assert(typeof r.label === "string" && r.label.length > 0, ex.id + ": пустой label правой карточки");
      assert(!rightLabels[r.label], ex.id + ": правые подписи не уникальны: " + r.label);
      rightLabels[r.label] = true;
      if (!/^\d+$/.test(r.label)) allNumRight = false;
    }
    if (allNumRight) {
      for (i = 0; i < inst.right.length; i++) {
        var v = parseInt(inst.right[i].label, 10);
        assert(inRange(v, 1, 100), ex.id + ": правое значение вне 1..100");
      }
    }
    var pairs = inst.pairs || {};
    var usedRight = {}, keyCount = 0;
    for (var k in pairs) {
      if (!Object.prototype.hasOwnProperty.call(pairs, k)) continue;
      keyCount++;
      assert(leftIds[k], ex.id + ": pairs содержит неизвестный левый id " + k);
      assert(rightIds[pairs[k]], ex.id + ": pairs содержит неизвестный правый id " + pairs[k]);
      assert(!usedRight[pairs[k]], ex.id + ": правый id " + pairs[k] + " использован дважды");
      usedRight[pairs[k]] = true;
    }
    eq(keyCount, inst.left.length, ex.id + ": не все левые имеют пару");
  }

  function validateMulti(ex, inst) {
    var want = EXPECTED_MULTI[ex.id];
    assert(Array.isArray(inst.options), ex.id + ": options не массив");
    assert(inst.options.length >= 4 && inst.options.length <= 6, ex.id + ": multi вариантов вне 4..6");
    if (want) eq(inst.options.length, want, ex.id + ": число вариантов multi");
    var ids = {}, labels = {}, i;
    for (i = 0; i < inst.options.length; i++) {
      var o = inst.options[i];
      assert(o && typeof o.id === "string" && o.id.length > 0, ex.id + ": у варианта нет id");
      assert(!ids[o.id], ex.id + ": повтор id варианта " + o.id);
      ids[o.id] = true;
      assert(typeof o.label === "string" && o.label.length > 0, ex.id + ": пустой label варианта");
      assert(!labels[o.label], ex.id + ": повтор подписи варианта " + o.label);
      labels[o.label] = true;
    }
    assert(Array.isArray(inst.correctIds), ex.id + ": нет correctIds");
    assert(inst.correctIds.length >= 1, ex.id + ": correctIds пуст");
    assert(inst.correctIds.length < inst.options.length, ex.id + ": correctIds должен быть собственным подмножеством");
    var corrSet = {}, wrongCount = 0;
    for (i = 0; i < inst.correctIds.length; i++) {
      var cid = inst.correctIds[i];
      assert(typeof cid === "string" && ids[cid], ex.id + ": correctIds содержит неизвестный id " + cid);
      assert(!corrSet[cid], ex.id + ": повтор в correctIds " + cid);
      corrSet[cid] = true;
    }
    for (i = 0; i < inst.options.length; i++) {
      if (!corrSet[inst.options[i].id]) wrongCount++;
    }
    assert(wrongCount >= 1, ex.id + ": в multi должен быть минимум один неверный вариант");
  }

  // ============================================================
  // Безопасность чисел и операций
  // ============================================================
  function checkNumericSafety(ex, inst) {
    var errors = [];
    var strings = instanceStrings(inst, true);
    var i, j;
    for (i = 0; i < strings.length; i++) {
      var s = String(strings[i] == null ? "" : strings[i]);
      if (/[\/÷]/.test(s)) errors.push("деление или дробь: " + s);
      if (/\uFFFD|[\u3000-\u9FFF\uAC00-\uD7AF]/.test(s)) errors.push("битая кодировка/CJK: " + s);
      var exprs = mulExpressions(s);
      for (j = 0; j < exprs.length; j++) {
        var left = exprs[j].left, right = exprs[j].right;
        var lNum = /^\d+$/.test(left), rNum = /^\d+$/.test(right);
        if (lNum) {
          var lv = parseInt(left, 10);
          if (lv < 2 || lv > 10) errors.push("множитель " + lv + " вне 2..10: " + s);
        }
        if (rNum) {
          var rv = parseInt(right, 10);
          if (rv < 2 || rv > 10) errors.push("множитель " + rv + " вне 2..10: " + s);
        }
        if (lNum && rNum && parseInt(left, 10) * parseInt(right, 10) > 100) {
          errors.push("произведение > 100: " + s);
        }
      }
    }
    // отрицательные числа в текстах вопроса и вариантов
    var visible = instanceStrings(inst, false);
    for (i = 0; i < visible.length; i++) {
      var vs = String(visible[i] == null ? "" : visible[i]);
      if (/(^|[\s(=])[-−]\d/.test(vs)) errors.push("отрицательное число: " + vs);
      if (/(?:^|[^\d])\d+[.,]\d+/.test(vs)) errors.push("дробное число: " + vs);
    }
    if (inst.mode === "choice" || inst.mode === "multi") {
      var opts = inst.options || [];
      for (i = 0; i < opts.length; i++) {
        var lab = opts[i].label;
        if (/^\d+$/.test(lab)) {
          var n = parseInt(lab, 10);
          if (n < 1 || n > 100) errors.push("вариант " + n + " вне 1..100");
        }
      }
    }
    return errors;
  }

  function validateInstance(ex, inst) {
    assert(inst && typeof inst === "object", ex.id + ": generate вернул не объект");
    checkStr(inst.prompt, ex.id + ": prompt пуст");
    var wc = strictWordCount(inst.prompt);
    assert(wc <= 12, ex.id + ": prompt из " + wc + " слов (лимит 12): " + inst.prompt);
    if (F.Util && typeof F.Util.wordCount === "function") {
      var uwc = F.Util.wordCount(inst.prompt);
      assert(uwc <= 12, ex.id + ": F.Util.wordCount=" + uwc + ": " + inst.prompt);
    }
    var qMarks = (String(inst.prompt).replace(/\?(?=\s*[×=,])/g, "").match(/\?/g) || []).length;
    assert(qMarks <= 1, ex.id + ": в prompt больше одного вопроса: " + inst.prompt);
    assert(!/\n/.test(inst.prompt), ex.id + ": перенос строки в prompt");
    assert(!/[/÷]/.test(inst.prompt), ex.id + ": в prompt есть деление или дробь: " + inst.prompt);
    checkStr(inst.speech, ex.id + ": speech пуст");
    eq(inst.mode, ex.mode, ex.id + ": mode инстанса");
    eq(inst.skin, ex.skin, ex.id + ": skin инстанса");
    assert(inst.hint && typeof inst.hint === "object", ex.id + ": нет hint");
    checkStr(inst.hint.after2, ex.id + ": пустой hint.after2");
    assert(Array.isArray(inst.hint.steps) && inst.hint.steps.length >= 1, ex.id + ": hint.steps пуст");
    for (var i = 0; i < inst.hint.steps.length; i++) checkStr(inst.hint.steps[i], ex.id + ": пустой шаг подсказки");
    validateWidget(ex, inst.visual);
    if (inst.mode === "choice") validateChoice(ex, inst);
    else if (inst.mode === "sequence") validateSequence(ex, inst);
    else if (inst.mode === "pairs") validatePairs(ex, inst);
    else if (inst.mode === "multi") validateMulti(ex, inst);
    else throw new Error(ex.id + ": неизвестный режим " + inst.mode);
    if (ex.strategy) eq(inst.strategy, ex.strategy, ex.id + ": strategy инстанса");
    else assert(inst.strategy === undefined || inst.strategy === null, ex.id + ": лишний strategy");
    var safety = checkNumericSafety(ex, inst);
    if (safety.length) throw new Error(ex.id + ": " + safety[0]);
  }

  // ============================================================
  // Независимые проверяющие по каждому упражнению (R3)
  // ============================================================
  function w6Check(inst, groupCount, groupSize) {
    var d = inst.visual.data;
    ckEq(d.groups.length, groupCount, "W6 число групп");
    for (var i = 0; i < d.groups.length; i++) ckEq(d.groups[i].count, groupSize, "W6 размер группы " + i);
    if (d.columns !== undefined) ck(d.columns >= 1 && d.columns <= 8, "W6 columns вне 1..8");
  }

  function pairMapLabels(inst) {
    var byL = {}, byR = {}, out = {};
    for (var i = 0; i < inst.left.length; i++) byL[inst.left[i].id] = inst.left[i].label;
    for (i = 0; i < inst.right.length; i++) byR[inst.right[i].id] = inst.right[i].label;
    for (var k in inst.pairs) {
      if (Object.prototype.hasOwnProperty.call(inst.pairs, k)) out[byL[k]] = byR[inst.pairs[k]];
    }
    return out;
  }

  var VERIFY = {
    "c-01": function (ex, inst) {
      var m = inst.prompt.match(/^У каждого цыплёнка 2 лапки\. У (\d+) цыплят сколько лапок\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n >= 2 && n <= 4, "n вне 2..4: " + n);
      ckEq(answerNum(inst), 2 * n, "ответ 2n");
      w6Check(inst, n, 2);
    },
    "c-02": function (ex, inst) {
      var labelsL = inst.left.map(function (x) { return x.label; });
      var labelsR = inst.right.map(function (x) { return x.label; });
      var parsedL = [];
      var leftByN = {};
      for (var i = 0; i < labelsL.length; i++) {
        var ml = labelsL[i].match(/^(\d+) (?:корзина|корзины|корзин) по (\d+)$/);
        ck(ml, "левая карточка не распознана: " + labelsL[i]);
        var nn = parseInt(ml[1], 10), kk = parseInt(ml[2], 10);
        ck(nn >= 2 && nn <= 5 && (kk === 2 || kk === 3 || kk === 4 || kk === 5 || kk === 10), "корзины/яйца вне пула: " + labelsL[i]);
        parsedL.push({ n: nn, k: kk, label: labelsL[i] });
        leftByN[nn] = { n: nn, k: kk };
      }
      ck(labelsR.length === 2, "правых карточек 2");
      for (i = 0; i < labelsR.length; i++) {
        var mr = labelsR[i].match(/^(\d+) × (\d+) = (\d+)$/);
        ck(mr, "правая карточка не распознана: " + labelsR[i]);
        ckEq(parseInt(mr[1], 10) * parseInt(mr[2], 10), parseInt(mr[3], 10), "произведение в правой карточке");
      }
      var map = pairMapLabels(inst);
      for (var li = 0; li < parsedL.length; li++) {
        var pl = parsedL[li];
        ckEq(map[pl.label], pl.k + " × " + pl.n + " = " + (pl.k * pl.n), "пара для " + pl.label);
      }
      var swappedForbidden = labelsR.some(function (rb) {
        return parsedL.some(function (pl) { return rb === pl.n + " × " + pl.k + " = " + (pl.k * pl.n) && pl.n !== pl.k; });
      });
      ck(!swappedForbidden, "переставленный вариант n × k недопустим");
      ck(parsedL[0].k === parsedL[1].k, "группы одного размера");
      var d = inst.visual && inst.visual.data;
      ck(inst.visual && inst.visual.widget === "W6" && d && Array.isArray(d.groups), "визуал W6");
      var maxN = Math.max(parsedL[0].n, parsedL[1].n);
      ckEq(d.groups.length, maxN, "W6 число групп = наибольшее число корзин");
      for (i = 0; i < d.groups.length; i++) ckEq(d.groups[i].count, parsedL[0].k, "W6 размер группы " + i);
    },
    "c-03": function (ex, inst) {
      var m = inst.prompt.match(/^На каждой грядке 10 морковок\. На (\d+) грядках сколько морковок\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n >= 2 && n <= 3, "n вне 2..3: " + n);
      ckEq(answerNum(inst), 10 * n, "ответ 10n");
      w6Check(inst, n, 10);
    },
    "c-04": function (ex, inst) {
      var m = inst.prompt.match(/^((?:\d+)(?: \+ \d+)+) — по (\d+) взяли (\d+) раза\. Выбери запись короче\.$/);
      ck(m, "формат prompt: " + inst.prompt);
      var terms = m[1].split(" + ").map(function (x) { return parseInt(x, 10); });
      var a = parseInt(m[2], 10), k = parseInt(m[3], 10);
      ck(a >= 2 && a <= 5, "a вне 2..5: " + a);
      ck(k >= 2 && k <= 4, "k вне 2..4: " + k);
      ck(k !== a, "k не должно равняться a");
      ck(a + k !== a * k, "a + k не должно равняться a × k");
      ckEq(terms.length, k, "число слагаемых");
      for (var i = 0; i < terms.length; i++) ckEq(terms[i], a, "слагаемое " + i);
      var correct = a + " × " + k;
      ckEq(answerLabel(inst), correct, "верная запись a × k");
      var expected = [a + " × " + k, a + " + " + k, a + " × " + a];
      ck(sameStringSet(optionLabels(inst), expected), "набор вариантов: " + optionLabels(inst).join(" | "));
      var swapped = k + " × " + a;
      ck(optionLabels(inst).indexOf(swapped) === -1, "вариант k × a запрещён");
      var vals = optionLabels(inst).map(evalExprLabel);
      ck(vals.every(function (v) { return isFinite(v); }), "варианты должны быть выражениями");
      ckEq(sortedNums(vals).length, vals.length, "значения");
      for (i = 0; i < vals.length; i++) {
        for (var j = i + 1; j < vals.length; j++) ck(vals[i] !== vals[j], "значения вариантов совпадают: " + vals[i]);
      }
      ck(vals.indexOf(a * k) !== -1, "верное значение отсутствует");
      w6Check(inst, k, a);
    },
    "c-05": function (ex, inst) {
      var m = inst.prompt.match(/^(\d+) × (\d+) — по (\d+) взяли (\d+) раза\. Какая сумма подходит\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a1 = parseInt(m[1], 10), k1 = parseInt(m[2], 10), a2 = parseInt(m[3], 10), k2 = parseInt(m[4], 10);
      ckEq(a1, a2, "число в группе");
      ckEq(k1, k2, "число групп");
      var a = a1, k = k1;
      ck(a >= 3 && a <= 5, "a вне 3..5: " + a);
      ck(k >= 3 && k <= 4, "k вне 3..4: " + k);
      var rep = function (v, cnt) { var arr = []; for (var q = 0; q < cnt; q++) arr.push(v); return arr; };
      var correct = rep(a, k).join(" + ");
      ckEq(answerLabel(inst), correct, "верная сумма");
      var d1, d2, d3;
      if (k !== a) {
        d1 = rep(k, 2).join(" + ");
        d2 = rep(a, 2).join(" + ");
        d3 = [a, k].join(" + ");
      } else {
        d1 = rep(a, k - 1).join(" + ");
        d2 = rep(a, k + 1).join(" + ");
        d3 = [k, k + 1].join(" + ");
      }
      ck(sameStringSet(optionLabels(inst), [correct, d1, d2, d3]), "набор сумм: " + optionLabels(inst).join(" | "));
      var parsed = optionLabels(inst).map(parseAdd);
      parsed.forEach(function (p) { ck(p, "вариант не сумма"); });
      var vals = parsed.map(function (p) { return p.value; });
      for (var i = 0; i < vals.length; i++) {
        for (var j = i + 1; j < vals.length; j++) ck(vals[i] !== vals[j], "значения сумм совпадают: " + vals[i]);
      }
      var corrParsed = parseAdd(correct);
      ckEq(corrParsed.terms.length, k, "слагаемых в верной сумме");
      ckEq(corrParsed.value, a * k, "значение верной суммы");
      w6Check(inst, k, a);
    },
    "c-06": function (ex, inst) {
      var corr = correctLabels(inst);
      ckEq(corr.length, 2, "должно быть 2 равных группы");
      var eqCount = 0, unCount = 0, vals = [];
      var labels = optionLabels(inst);
      var corrSet = {};
      for (var i = 0; i < corr.length; i++) corrSet[corr[i]] = true;
      for (i = 0; i < labels.length; i++) {
        var p = parseAdd(labels[i]);
        ck(p, "вариант не сумма: " + labels[i]);
        ck(p.terms.length >= 2, "мало слагаемых");
        var allEq = true;
        for (var j = 1; j < p.terms.length; j++) if (p.terms[j] !== p.terms[0]) allEq = false;
        if (allEq) eqCount++; else unCount++;
        ckEq(!!corrSet[labels[i]], allEq, "метка «поровну» для " + labels[i]);
        vals.push(p.value);
      }
      ckEq(eqCount, 2, "равных сумм");
      ckEq(unCount, 2, "неравных сумм");
      for (i = 0; i < vals.length; i++) {
        for (j = i + 1; j < vals.length; j++) ck(vals[i] !== vals[j], "значения вариантов совпадают: " + vals[i]);
      }
      ck(!/пузыр/i.test(inst.prompt), "c-06: в промпте нет несуществующих пузырьков");
      var vd = inst.visual && inst.visual.data;
      ck(inst.visual && inst.visual.widget === "W6" && vd && Array.isArray(vd.groups), "c-06: визуальные группы W6");
      ckEq(vd.groups.length, 4, "c-06: 4 группы-записи");
      for (i = 0; i < vd.groups.length; i++) {
        var g = vd.groups[i];
        ck(Array.isArray(g.terms) && g.terms.length >= 2, "c-06: слагаемые группы " + i);
        var sumT = 0;
        for (var gt = 0; gt < g.terms.length; gt++) sumT += g.terms[gt];
        ckEq(g.count, sumT, "c-06: count = сумма слагаемых");
        ckEq(g.label, g.terms.join(" + "), "c-06: label группы = запись");
        ckEq(g.icon, "egg", "c-06: icon egg");
      }
    },
    "c-07": function (ex, inst) {
      var m = inst.prompt.match(/^В (\d+) корзинах по (\d+) яблок\. Какой пример подходит\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var k = parseInt(m[1], 10), a = parseInt(m[2], 10);
      ck(a >= 2 && a <= 6, "a вне 2..6: " + a);
      ck(k >= 2 && k <= 5, "k вне 2..5: " + k);
      ck(a !== k, "a не должно равняться k");
      ck(a + k !== a * k, "a + k не должно равняться a × k");
      var correct = a + " × " + k;
      ckEq(answerLabel(inst), correct, "верная запись");
      ck(optionLabels(inst).indexOf(k + " × " + a) === -1, "вариант k × a запрещён");
      var vals = optionLabels(inst).map(evalExprLabel);
      ck(vals.every(function (v) { return finite(v); }), "варианты должны быть выражениями");
      for (var i = 0; i < vals.length; i++) {
        if (optionLabels(inst)[i] !== correct) ck(vals[i] !== a * k, "дистрактор равен верному значению");
      }
      for (i = 0; i < vals.length; i++) for (var j = i + 1; j < vals.length; j++) ck(vals[i] !== vals[j], "значения вариантов совпадают");
      w6Check(inst, k, a);
    },
    "c-08": function (ex, inst) {
      var m = inst.prompt.match(/^Зайчик прыгает по 2\. Где он после (\d+) прыжков\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n >= 3 && n <= 7, "число прыжков вне 3..7: " + n);
      ckEq(answerNum(inst), 2 * n, "ответ 2n");
      ckEq(inst.visual.data.step, 2, "шаг W1");
    },
    "c-09": function (ex, inst) {
      var m = inst.prompt.match(/^Лягушка прыгает по 5\. Где она после (\d+) прыжков\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n >= 2 && n <= 6, "число прыжков вне 2..6: " + n);
      ckEq(answerNum(inst), 5 * n, "ответ 5n");
      ckEq(inst.visual.data.step, 5, "шаг W1");
    },
    "c-10": function (ex, inst) {
      var m = inst.prompt.match(/^Считаем десятками: 10, 20, 30… Какое число (\S+)\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var words = { "второй": 2, "третий": 3, "четвёртый": 4, "пятый": 5, "шестой": 6, "седьмой": 7, "восьмой": 8 };
      var n = words[m[1]];
      ck(n >= 2 && n <= 8, "номер вне 2..8: " + m[1]);
      ckEq(answerNum(inst), 10 * n, "ответ 10n");
      w6Check(inst, n, 10);
    },
    "c-11": function (ex, inst) {
      var m = inst.prompt.match(/^Вагоны: (.+)\. Какие числа потерялись\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var parts = m[1].split(", ");
      var L = parts.length;
      ck(L >= 5 && L <= 7, "длина ряда вне 5..7: " + L);
      var slots = inst.slots;
      ckEq(slots.length, L, "слотов под длину ряда");
      var vals = [];
      for (var i = 0; i < L; i++) {
        vals.push(slots[i].fixed !== null ? slots[i].fixed : slots[i].expected);
        if (parts[i] === "?") ck(slots[i].expected !== null && slots[i].fixed === null, "скрытый слот должен быть expected");
        else ckEq(slots[i].fixed, parseInt(parts[i], 10), "видимый вагон " + i);
      }
      var d = vals[1] - vals[0];
      ck(d === 2 || d === 5 || d === 10, "шаг вне {2,5,10}: " + d);
      for (i = 0; i < L; i++) ckEq(vals[i], d * (i + 1), "член ряда " + i);
      var gaps = [];
      for (i = 0; i < L; i++) if (slots[i].expected !== null) gaps.push(i);
      ck(gaps.length >= 1 && gaps.length <= 2, "пропусков вне 1..2: " + gaps.length);
      gaps.forEach(function (g) { ck(g >= 1 && g <= L - 2, "пропуск на краю: " + g); });
      var exp = inst.cards.map(function (c) { return c.value; });
      ck(sameSorted(exp, gaps.map(function (g) { return vals[g]; })), "карточки не равны пропускам");
      ckEq(inst.visual.data.step, d, "шаг W1");
    },
    "c-12": function (ex, inst) {
      var m = inst.prompt.match(/^(\d+) (?:пара|пары|пар) носков — сколько носков\? Выбери пример\.$/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n >= 2 && n <= 8, "n вне 2..8: " + n);
      var correct = "2 × " + n;
      ckEq(answerLabel(inst), correct, "верная запись 2 × n");
      var labels = optionLabels(inst);
      for (var li = 0; li < labels.length; li++) {
        if (labels[li] !== correct) ck(labels[li] !== (n + " × 2"), "вариант n × 2 запрещён");
      }
      var vals = [];
      for (var i = 0; i < labels.length; i++) {
        var e = parseExpr(labels[i]);
        if (!e) {
          var p = parseAdd(labels[i]);
          ck(p, "вариант не выражение: " + labels[i]);
          ckEq(p.terms.length, 2, "сложение из двух чисел");
        } else {
          ck(e.a >= 2 && e.a <= 10 && e.b >= 2 && e.b <= 10, "множители вне 2..10: " + labels[i]);
        }
        var v = evalExprLabel(labels[i]);
        if (labels[i] !== correct) ck(v !== 2 * n, "дистрактор равен верному: " + labels[i]);
        vals.push(v);
      }
      for (i = 0; i < vals.length; i++) for (var j = i + 1; j < vals.length; j++) ck(vals[i] !== vals[j], "значения вариантов совпадают");
      w6Check(inst, n, 2);
    },
    "c-13": function (ex, inst) {
      var m = inst.prompt.match(/^В каждой секции забора 5 досок\. В (\d+) секциях сколько досок\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n >= 2 && n <= 8, "n вне 2..8: " + n);
      var correct = "5 × " + n;
      ckEq(answerLabel(inst), correct, "верная запись 5 × n");
      var labels = optionLabels(inst);
      for (var li = 0; li < labels.length; li++) {
        if (labels[li] !== correct) ck(labels[li] !== (n + " × 5"), "вариант n × 5 запрещён");
      }
      var vals = [];
      for (var i = 0; i < labels.length; i++) {
        var e = parseExpr(labels[i]);
        if (!e) {
          var p = parseAdd(labels[i]);
          ck(p, "вариант не выражение: " + labels[i]);
        } else {
          ck(e.a >= 2 && e.a <= 10 && e.b >= 2 && e.b <= 10, "множители вне 2..10: " + labels[i]);
        }
        var v = evalExprLabel(labels[i]);
        if (labels[i] !== correct) ck(v !== 5 * n, "дистрактор равен верному: " + labels[i]);
        vals.push(v);
      }
      for (i = 0; i < vals.length; i++) for (var j = i + 1; j < vals.length; j++) ck(vals[i] !== vals[j], "значения вариантов совпадают");
      w6Check(inst, n, 5);
    },
    "c-14": function (ex, inst) {
      var m = inst.prompt.match(/^Монетка-десятка стоит 10\. Сколько стоят (\d+) таких (?:монетка|монетки|монеток)\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n >= 2 && n <= 9, "n вне 2..9: " + n);
      ckEq(answerNum(inst), 10 * n, "ответ 10n");
      w6Check(inst, n, 10);
    },
    "c-15": function (ex, inst) {
      var m = inst.prompt.match(/^На костяшке домино (\d+) и (\d+)\. Сколько всего точек\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      ckEq(m[1], m[2], "двойник n и n");
      var n = parseInt(m[1], 10);
      ck(n >= 3 && n <= 9, "n вне 3..9: " + n);
      ckEq(answerNum(inst), 2 * n, "ответ 2n");
      w6Check(inst, 2, n);
    },
    "c-16": function (ex, inst) {
      var m = inst.prompt.match(/^4 × (\d+): сначала 2 × (\d+) = (\d+), потом (\d+) \+ (\d+)\. Сколько\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = parseInt(m[1], 10);
      ckEq(parseInt(m[2], 10), n, "второй множитель");
      ckEq(parseInt(m[3], 10), 2 * n, "промежуточное 2n");
      ckEq(parseInt(m[4], 10), 2 * n, "слагаемое 1");
      ckEq(parseInt(m[5], 10), 2 * n, "слагаемое 2");
      ck(n >= 2 && n <= 6, "n вне 2..6: " + n);
      ckEq(answerNum(inst), 4 * n, "ответ 4n");
      w6Check(inst, 4, n);
    },
    "c-17": function (ex, inst) {
      ckEq(inst.left.length, 3, "три пары");
      var map = pairMapLabels(inst);
      var products = {};
      for (var i = 0; i < inst.left.length; i++) {
        var lab = inst.left[i].label;
        var e = parseExpr(lab);
        ck(e, "левая карточка не пример: " + lab);
        ck(e.a >= 2 && e.a <= 6 && e.b >= 2 && e.b <= 6, "множители вне 2..6: " + lab);
        ck(e.a !== e.b, "множители не должны совпадать: " + lab);
        var rightLab = map[lab];
        ck(rightLab, "нет пары для " + lab);
        var r = parseExpr(rightLab);
        ck(r, "правая карточка не пример: " + rightLab);
        ckEq(r.a, e.b, "переставленные множители (a)");
        ckEq(r.b, e.a, "переставленные множители (b)");
        ckEq(r.value, e.value, "одинаковый ответ");
        ck(!products[e.value], "повтор произведения " + e.value);
        products[e.value] = true;
      }
      var d = inst.visual.data;
      var eq = d.groups[0].count;
      for (var g = 0; g < d.groups.length; g++) ckEq(d.groups[g].count, eq, "W6 равные группы");
      ck(d.groups.length >= 2 && d.groups.length <= 6 && eq >= 2 && eq <= 6, "W6 параметры");
    },
    "c-18": function (ex, inst) {
      var m = inst.prompt.match(/^Прямоугольник (\d+) на (\d+) клетки\. Сколько клеток\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a >= 2 && a <= 6 && b >= 2 && b <= 6, "стороны вне 2..6");
      ckEq(answerNum(inst), a * b, "ответ ab");
      w6Check(inst, a, b);
    },
    "c-19": function (ex, inst) {
      var m = inst.prompt.match(/^Точки: (\d+) (?:ряд|ряда|рядов) по (\d+)\. Какие два умножения дают ответ\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck(a >= 2 && a <= 6 && b >= 2 && b <= 6, "a,b вне 2..6");
      ck(a !== b, "a не должно равняться b");
      var corr = correctLabels(inst);
      ckEq(corr.length, 2, "два верных умножения");
      ck(sameStringSet(corr, [a + " × " + b, b + " × " + a]), "верные выражения: " + corr.join(" | "));
      var labels = optionLabels(inst);
      var corrSet = {};
      for (var i = 0; i < corr.length; i++) corrSet[corr[i]] = true;
      for (i = 0; i < labels.length; i++) {
        var e = parseExpr(labels[i]);
        if (!e) {
          var p = parseAdd(labels[i]);
          ck(p, "вариант не выражение: " + labels[i]);
        }
        var v = evalExprLabel(labels[i]);
        if (!corrSet[labels[i]]) ck(v !== a * b, "неверный вариант " + labels[i] + " даёт верный ответ");
      }
      w6Check(inst, a, b);
    },
    "c-20": function (ex, inst) {
      var m = inst.prompt.match(/^Квадратная грядка (\d+) × (\d+)\. Сколько клеток\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      ckEq(m[1], m[2], "стороны квадрата");
      var n = parseInt(m[1], 10);
      ck(n >= 2 && n <= 6, "n вне 2..6: " + n);
      ckEq(answerNum(inst), n * n, "ответ n²");
      w6Check(inst, n, n);
    },
    "c-21": function (ex, inst) {
      var m = inst.prompt.match(/^(\?|(\d+)) × (\d+|\?) = (\d+)\. Какое число в окошке\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var known, prod = parseInt(m[4], 10);
      if (m[1] === "?") {
        ck(m[3] !== "?", "ровно одно окошко");
        known = parseInt(m[3], 10);
      } else {
        ckEq(m[3], "?", "ровно одно окошко");
        known = parseInt(m[2], 10);
      }
      ck([2, 3, 4, 5, 10].indexOf(known) !== -1, "known вне набора: " + known);
      ck(prod % known === 0, "prod не делится на known");
      var miss = prod / known;
      ck(miss >= 2 && miss <= 10, "неизвестный множитель вне 2..10: " + miss);
      ck(prod <= 100, "prod > 100");
      ckEq(answerNum(inst), miss, "ответ — неизвестный множитель");
      ckEq(inst.visual.data.whole, prod, "W4.whole");
      ckEq(inst.visual.data.known, known, "W4.known");
    },
    "c-22": function (ex, inst) {
      var m = inst.prompt.match(/^Что больше: (\d+) × (\d+) или (\d+) × (\d+)\? Выбери знак\.$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a1 = parseInt(m[1], 10), b1 = parseInt(m[2], 10), a2 = parseInt(m[3], 10), b2 = parseInt(m[4], 10);
      ck(a1 >= 2 && a1 <= 10 && b1 >= 2 && b1 <= 10 && a2 >= 2 && a2 <= 10 && b2 >= 2 && b2 <= 10, "множители вне 2..10");
      var v1 = a1 * b1, v2 = a2 * b2;
      ck(v1 >= 1 && v1 <= 100 && v2 >= 1 && v2 <= 100, "значения вне 1..100");
      var sign = v1 > v2 ? ">" : (v1 < v2 ? "<" : "=");
      ckEq(answerLabel(inst), sign, "верный знак");
      ck(sameStringSet(optionLabels(inst), [">", "<", "="]), "три знака");
      ck(inst.visual && inst.visual.widget === "W1", "визуал W1");
      var vd = inst.visual.data;
      ck(vd.markers.indexOf(v1) !== -1 && vd.markers.indexOf(v2) !== -1, "маркеры W1");
      ckEq((vd.windowEnd - vd.windowStart) + 1, 10, "окно W1 из 10 чисел");
      ck(v1 >= vd.windowStart && v1 <= vd.windowEnd && v2 >= vd.windowStart && v2 <= vd.windowEnd, "значения в окне W1");
    },
    "c-23": function (ex, inst) {
      var m = inst.prompt.match(/^У (\d+) кроликов по 2 ушка\. Сколько ушек всего\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = parseInt(m[1], 10);
      ck(n >= 2 && n <= 8, "n вне 2..8: " + n);
      ckEq(answerNum(inst), 2 * n, "ответ 2n");
      w6Check(inst, n, 2);
    },
    "c-24": function (ex, inst) {
      var m = inst.prompt.match(/^(\d+) пакетик(?:а|ов)? по (\d+) зёрен\. Сколько зёрен всего\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = parseInt(m[1], 10), d = parseInt(m[2], 10);
      ck(d === 5 || d === 10, "d вне {5,10}: " + d);
      if (d === 10) ck(n >= 2 && n <= 5, "n вне 2..5 для ×10");
      else ck(n >= 2 && n <= 6, "n вне 2..6 для ×5");
      ckEq(answerNum(inst), d * n, "ответ d·n");
      w6Check(inst, n, d);
    },
    "c-25": function (ex, inst) {
      var labels = optionLabels(inst);
      ckEq(labels.length, 6, "шесть вариантов");
      var pm = inst.prompt.match(/^Отметь все примеры, где ответ (\d+)\.$/);
      ck(pm, "формат prompt: " + inst.prompt);
      var target = parseInt(pm[1], 10);
      ck([6, 8, 10, 12, 15, 18, 20, 24, 30].indexOf(target) !== -1, "target вне пула: " + target);
      var corr = correctLabels(inst);
      ck(corr.length >= 2 && corr.length < labels.length, "верных 2..n-1: " + corr.length);
      for (var i = 0; i < labels.length; i++) {
        var e = parseExpr(labels[i]);
        ck(e, "вариант не пример: " + labels[i]);
        ck(e.a >= 2 && e.a <= 6 && e.b >= 2 && e.b <= 6, "множители вне 2..6: " + labels[i]);
        ckEq(e.value === target, corr.indexOf(labels[i]) !== -1, "соответствие " + target + " для " + labels[i]);
      }
      var wrongCount = labels.length - corr.length;
      ck(wrongCount >= 1, "есть неверные варианты: " + wrongCount);
      var vd = inst.visual && inst.visual.data;
      ck(inst.visual && inst.visual.widget === "W6" && vd && Array.isArray(vd.groups), "визуал W6");
      ck(vd.groups.length >= 2 && vd.groups.length <= 8, "W6 групп 2..8");
      ckEq(vd.groups[0].count * vd.groups.length, target, "W6 показывает произведение target");
    },
    "d-01": function (ex, inst) {
      var m = inst.prompt.match(/^Лопни пузырёк: (\d+) × (\d+) = \?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck((a === 2 && b >= 2 && b <= 10) || (b === 2 && a >= 2 && a <= 10), "нужен множитель 2 и второй 2..10: " + m[1] + " × " + m[2]);
      ckEq(answerNum(inst), a * b, "ответ");
      ckEq(inst.visual.data.step, 2, "шаг W1");
    },
    "d-02": function (ex, inst) {
      var m = inst.prompt.match(/^Лопни пузырёк: (\d+) × (\d+) = \?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck((a === 5 && b >= 2 && b <= 10) || (b === 5 && a >= 2 && a <= 10), "нужен множитель 5: " + m[1] + " × " + m[2]);
      ckEq(answerNum(inst), a * b, "ответ");
      ckEq(inst.visual.data.step, 5, "шаг W1");
    },
    "d-03": function (ex, inst) {
      var m = inst.prompt.match(/^Лопни пузырёк: (\d+) × (\d+) = \?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck((a === 10 && b >= 2 && b <= 10) || (b === 10 && a >= 2 && a <= 10), "нужен множитель 10: " + m[1] + " × " + m[2]);
      ckEq(answerNum(inst), a * b, "ответ");
      ckEq(inst.visual.data.step, 10, "шаг W1");
    },
    "d-04": function (ex, inst) {
      var m = inst.prompt.match(/^Лопни пузырёк: (\d+) × (\d+) = \?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      var step = inst.visual.data.step;
      ck(step === 2 || step === 5 || step === 10, "шаг вне {2,5,10}: " + step);
      ck((a === step && b >= 2 && b <= 10) || (b === step && a >= 2 && a <= 10), "столбик не совпадает с шагом");
      ckEq(answerNum(inst), a * b, "ответ");
    },
    "d-05": function (ex, inst) {
      var m = inst.prompt.match(/^Сколько будет (\d+) × (\d+)\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck((a === 4 && b >= 2 && b <= 10) || (b === 4 && a >= 2 && a <= 10), "нужен множитель 4");
      ckEq(answerNum(inst), a * b, "ответ");
      ckEq(inst.strategy, "double_twice", "стратегия");
      var other = a === 4 ? b : a;
      w6Check(inst, 4, other);
    },
    "d-06": function (ex, inst) {
      ck(inst.left.length >= 4 && inst.left.length <= 6, "пар должно быть 4–6");
      var map = pairMapLabels(inst);
      var seenVals = {};
      for (var i = 0; i < inst.left.length; i++) {
        var lab = inst.left[i].label;
        var e = parseExpr(lab);
        ck(e, "левый пример: " + lab);
        var other = e.a === 4 ? e.b : (e.b === 4 ? e.a : null);
        ck(other !== null && other >= 2 && other <= 10, "нужен множитель 4 и второй 2..10: " + lab);
        ckEq(map[lab], String(4 * other), "ответ пары для " + lab);
        ck(!seenVals[4 * other], "повтор ответа " + (4 * other));
        seenVals[4 * other] = true;
      }
      ckEq(inst.visual.data.step, 4, "шаг W1");
    },
    "d-07": function (ex, inst) {
      var m = inst.prompt.match(/^Сколько будет (\d+) × (\d+)\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck((a === 3 && b >= 2 && b <= 10) || (b === 3 && a >= 2 && a <= 10), "нужен множитель 3");
      ckEq(answerNum(inst), a * b, "ответ");
      ckEq(inst.visual.data.step, 3, "шаг W1");
    },
    "d-08": function (ex, inst) {
      var m = inst.prompt.match(/^(\? × 3 = (\d+)|3 × \? = (\d+))\. Какое число в окошке\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var p = parseInt(m[2] || m[3], 10);
      ck(p % 3 === 0, "p не делится на 3");
      var miss = p / 3;
      ck(miss >= 2 && miss <= 10, "неизвестный множитель вне 2..10: " + miss);
      ckEq(answerNum(inst), miss, "ответ");
      ckEq(inst.visual.data.whole, p, "W4.whole");
      ckEq(inst.visual.data.known, 3, "W4.known");
    },
    "d-09": function (ex, inst) {
      var m = inst.prompt.match(/^Сколько будет 6 × (\d+)\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var b = parseInt(m[1], 10);
      ck(b >= 4 && b <= 9, "b вне 4..9: " + b);
      ckEq(answerNum(inst), 6 * b, "ответ");
      ckEq(inst.strategy, "double_from_3", "стратегия");
      w6Check(inst, 6, b);
    },
    "d-10": function (ex, inst) {
      var m = inst.prompt.match(/^У 6 уток по (\d+) (?:утёнок|утёнка|утят)\. Сколько всего утят\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var b = parseInt(m[1], 10);
      ck(b >= 2 && b <= 9, "b вне 2..9: " + b);
      ckEq(answerNum(inst), 6 * b, "ответ");
      w6Check(inst, 6, b);
    },
    "d-11": function (ex, inst) {
      var m = inst.prompt.match(/^Сколько будет (\d+) × (\d+)\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck((a === 9 && b >= 2 && b <= 10) || (b === 9 && a >= 2 && a <= 10), "нужен множитель 9");
      ckEq(answerNum(inst), a * b, "ответ");
      ckEq(inst.strategy, "ten_minus_n", "стратегия");
      ckEq(inst.visual.data.step, 9, "шаг W1");
    },
    "d-12": function (ex, inst) {
      var labels = optionLabels(inst);
      ckEq(labels.length, 4, "четыре равенства");
      ckEq(inst.prompt, "Найди все ошибочные равенства и отметь их.", "prompt");
      var wrongLabels = [], corr = correctLabels(inst);
      var seenB = {};
      for (var i = 0; i < labels.length; i++) {
        var e = parseEq(labels[i]);
        ck(e, "не равенство: " + labels[i]);
        ckEq(e.a, 9, "множитель 9");
        ck(e.b >= 2 && e.b <= 10, "второй множитель 2..10");
        ck(!seenB[e.b], "повтор столбика " + e.b);
        seenB[e.b] = true;
        if (e.shown !== e.value) wrongLabels.push(labels[i]);
      }
      ckEq(wrongLabels.length, 2, "ошибочных равенств ровно 2 из 4");
      ck(sameStringSet(corr, wrongLabels), "отмеченные равны ошибочным");
      ckEq(corr.length, 2, "два ошибочных отмечены");
      ckEq(inst.visual.data.step, 9, "шаг W1");
      ck(inst.visual.data.markers.indexOf(0) !== -1, "маркер 0 у W1");
    },
    "d-13": function (ex, inst) {
      var m = inst.prompt.match(/^Сколько будет (\d+) × (\d+)\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck((a === 7 && b >= 2 && b <= 10) || (b === 7 && a >= 2 && a <= 10), "нужен множитель 7");
      ckEq(answerNum(inst), a * b, "ответ");
      ckEq(inst.strategy, "five_plus_two", "стратегия");
      var other = a === 7 ? b : a;
      w6Check(inst, 7, other);
    },
    "d-14": function (ex, inst) {
      var m = inst.prompt.match(/^7 × (\d+) и (\d+) × (\d+)\. Какой знак поставить\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var b7 = parseInt(m[1], 10), a2 = parseInt(m[2], 10), b2 = parseInt(m[3], 10);
      ck(b7 >= 2 && b7 <= 9 && a2 >= 2 && a2 <= 9 && b2 >= 2 && b2 <= 9, "множители вне 2..9");
      var v1 = 7 * b7, v2 = a2 * b2;
      ck(v1 >= 1 && v1 <= 100 && v2 >= 1 && v2 <= 100, "значения вне 1..100");
      var sign = v1 > v2 ? ">" : (v1 < v2 ? "<" : "=");
      ckEq(answerLabel(inst), sign, "верный знак");
      ck(sameStringSet(optionLabels(inst), [">", "<", "="]), "три знака");
      ck(inst.visual && inst.visual.widget === "W1", "визуал W1");
      var vd = inst.visual.data;
      ck(vd.markers.indexOf(v1) !== -1 && vd.markers.indexOf(v2) !== -1, "маркеры W1");
      ckEq((vd.windowEnd - vd.windowStart) + 1, 10, "окно W1 из 10 чисел");
    },
    "d-15": function (ex, inst) {
      var m = inst.prompt.match(/^Сколько будет (\d+) × (\d+)\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      ck((a === 8 && b >= 2 && b <= 10) || (b === 8 && a >= 2 && a <= 10), "нужен множитель 8");
      ckEq(answerNum(inst), a * b, "ответ");
      ckEq(inst.strategy, "double_twice", "стратегия");
      var other = a === 8 ? b : a;
      w6Check(inst, 8, other);
    },
    "d-16": function (ex, inst) {
      var templates = [
        { text: "8 × ? = 40", m: 5, p: 40 },
        { text: "? × 8 = 56", m: 7, p: 56 },
        { text: "8 × ? = 24", m: 3, p: 24 },
        { text: "? × 8 = 64", m: 8, p: 64 }
      ];
      var found = null;
      for (var i = 0; i < templates.length; i++) {
        if (inst.prompt === templates[i].text + ". Какое число в окошке?") found = templates[i];
      }
      ck(found, "prompt не из R3: " + inst.prompt);
      ckEq(answerNum(inst), found.m, "ответ");
      ckEq(inst.visual.data.whole, found.p, "W4.whole");
      ckEq(inst.visual.data.known, 8, "W4.known");
    },
    "d-17": function (ex, inst) {
      ckEq(inst.skin, "table", "скин table");
      var mr = inst.prompt.match(/^Заполни строку на (\d+) в таблице Пифагора\.$/);
      var mc = inst.prompt.match(/^Заполни столбик на (\d+) в таблице Пифагора\.$/);
      ck(mr || mc, "формат prompt: " + inst.prompt);
      var isRow = !!mr;
      var base = parseInt(isRow ? mr[1] : mc[1], 10);
      ck(base >= 2 && base <= 9, "основание 2..9: " + base);
      ckEq(inst.slots.length, 8, "восемь клеток");
      var expectedLabels = [], expectedVals = [], cells = [];
      for (var b = 2; b <= 9; b++) {
        expectedLabels.push(isRow ? (base + " × " + b) : (b + " × " + base));
        expectedVals.push(isRow ? base * b : b * base);
        cells.push(isRow ? (base + ":" + b) : (b + ":" + base));
      }
      var labels = [], vals = [];
      for (var i = 0; i < inst.slots.length; i++) {
        ckEq(inst.slots[i].fixed, null, "все клетки пустые");
        ck(inst.slots[i].label, "нужен label над слотом");
        labels.push(inst.slots[i].label);
        vals.push(inst.slots[i].expected);
      }
      ck(sameStringSet(labels, expectedLabels), "подписи слотов: " + labels.join(" | "));
      ck(sameSorted(vals, expectedVals), "значения слотов");
      var d = inst.visual.data;
      ckEq(d.mode, "pythagoras", "режим W5");
      var mCells = d.missing.map(function (c) { return c.row + ":" + c.col; });
      ck(sameStringSet(mCells, cells), "missing-клетки");
      ckEq(d.highlight.length, 8, "highlight-клеток 8");
    },
    "d-18": function (ex, inst) {
      var labels = optionLabels(inst);
      ckEq(labels.length, 5, "пять вариантов");
      var pm = inst.prompt.match(/^Отметь все клетки таблицы с ответом (\d+)\.$/);
      ck(pm, "формат prompt: " + inst.prompt);
      var target = parseInt(pm[1], 10);
      ck([12, 16, 18, 20, 24, 28, 30, 36, 42, 48].indexOf(target) !== -1, "target вне пула: " + target);
      var corr = correctLabels(inst);
      ck(corr.length >= 2 && corr.length < labels.length, "верных 2..4: " + corr.length);
      for (var i = 0; i < labels.length; i++) {
        var e = parseExpr(labels[i]);
        ck(e, "вариант не пример");
        ck(e.a >= 2 && e.a <= 9 && e.b >= 2 && e.b <= 9, "множители вне 2..9: " + labels[i]);
        ckEq(e.value === target, corr.indexOf(labels[i]) !== -1, "соответствие " + target + " для " + labels[i]);
      }
      ckEq(inst.visual.data.mode, "pythagoras", "режим W5");
    },
    "d-19": function (ex, inst) {
      ckEq(inst.skin, "table", "скин table");
      var pm = inst.prompt.match(/^Заполни диагональ таблицы Пифагора: (\d+) × (\d+)…$/);
      ck(pm, "формат prompt: " + inst.prompt);
      var start = parseInt(pm[1], 10);
      ckEq(start, parseInt(pm[2], 10), "старт диагонали — квадрат");
      ck(start >= 2 && start <= 4, "старт вне 2..4: " + start);
      ck(inst.slots.length >= 6 && inst.slots.length <= 7, "6–7 клеток диагонали");
      var labels = [], vals = [];
      for (var i = 0; i < inst.slots.length; i++) {
        var n = start + i;
        ckEq(inst.slots[i].fixed, null, "все клетки пустые");
        ckEq(inst.slots[i].label, n + " × " + n, "подпись диагонали");
        ckEq(inst.slots[i].expected, n * n, "значение квадрата");
        labels.push(inst.slots[i].label);
        vals.push(inst.slots[i].expected);
      }
      var d = inst.visual.data;
      ckEq(d.mode, "pythagoras", "режим W5");
      ckEq(d.missing.length, inst.slots.length, "missing диагонали");
      ckEq(d.highlight.length, inst.slots.length, "highlight диагонали");
      for (i = 0; i < d.missing.length; i++) {
        ckEq(d.missing[i].row, d.missing[i].col, "диагональная клетка");
        ckEq(d.missing[i].row, start + i, "строка диагонали");
      }
    },
    "d-20": function (ex, inst) {
      ck(inst.left.length >= 4 && inst.left.length <= 6, "пар 4–6");
      var map = pairMapLabels(inst);
      var seenProducts = {};
      for (var i = 0; i < inst.left.length; i++) {
        var lab = inst.left[i].label;
        var e = parseExpr(lab);
        ck(e, "левый пример: " + lab);
        ck(e.a >= 2 && e.a <= 9 && e.b >= 2 && e.b <= 9, "множители вне 2..9: " + lab);
        ckEq(map[lab], String(e.value), "ответ пары для " + lab);
        ck(!seenProducts[e.value], "повтор произведения " + e.value);
        seenProducts[e.value] = true;
      }
      ckEq(inst.visual.data.mode, "pythagoras", "режим W5");
    },
    "d-21": function (ex, inst) {
      var m = inst.prompt.match(/^Продолжи лесенку: (\d+) × 2 = (\d+), (\d+) × 3 = (\d+), (\d+) × 4 = (\d+)…$/);
      ck(m, "формат prompt: " + inst.prompt);
      var base = parseInt(m[1], 10);
      ck(base === 4 || base === 6 || base === 7 || base === 8 || base === 9, "base вне {4,6,7,8,9}: " + base);
      ckEq(parseInt(m[3], 10), base, "base 2");
      ckEq(parseInt(m[5], 10), base, "base 3");
      ckEq(parseInt(m[2], 10), 2 * base, "2b");
      ckEq(parseInt(m[4], 10), 3 * base, "3b");
      ckEq(parseInt(m[6], 10), 4 * base, "4b");
      var L = inst.slots.length;
      ck(L === 5 || L === 6, "длина лесенки 5–6: " + L);
      var expected = [];
      for (var i = 0; i < L; i++) {
        var b = i + 2;
        ckEq(inst.slots[i].label, base + " × " + b, "подпись шага " + i);
        if (i < 3) {
          ckEq(inst.slots[i].fixed, base * b, "фиксированный шаг " + i);
          ckEq(inst.slots[i].expected, null, "фиксированный шаг не пустой");
        } else {
          ckEq(inst.slots[i].fixed, null, "пустой шаг " + i);
          ckEq(inst.slots[i].expected, base * b, "ожидаемый шаг " + i);
          expected.push(base * b);
        }
      }
      ckEq(inst.cards.length, L - 3, "карточек по числу пустых");
      ck(sameSorted(inst.cards.map(function (c) { return c.value; }), expected), "карточки лесенки");
      ckEq(inst.visual.data.step, base, "шаг W1");
    },
    "d-22": function (ex, inst) {
      ckEq(inst.prompt, "Расставь примеры по возрастанию ответов.", "prompt");
      ckEq(inst.slots.length, 4, "четыре слота");
      ckEq(inst.cards.length, 4, "четыре карточки");
      var expVals = [];
      var cardVals = [];
      for (var i = 0; i < 4; i++) {
        ckEq(inst.slots[i].fixed, null, "слот пустой");
        expVals.push(inst.slots[i].expected);
        ckEq(inst.slots[i].label, String(i + 1), "номер порядка");
      }
      for (var j = 1; j < 4; j++) ck(expVals[j] > expVals[j - 1], "expected не по возрастанию");
      for (i = 0; i < inst.cards.length; i++) {
        var c = inst.cards[i];
        var e = parseExpr(c.label);
        ck(e, "карточка не пример: " + c.label);
        ckEq(c.value, e.value, "значение карточки " + c.label);
        ck(e.a >= 2 && e.a <= 9 && e.b >= 2 && e.b <= 9, "множители вне 2..9");
        cardVals.push(c.value);
      }
      ck(sameSorted(cardVals, expVals), "values карточек = expected");
      ck(expVals[3] - expVals[0] <= 8, "разброс ответов > 8: " + expVals.join(","));
      var vd = inst.visual.data;
      ckEq(vd.step, 1, "шаг W1 = 1");
      ckEq((vd.windowEnd - vd.windowStart) + 1, 10, "окно W1 из 10 чисел");
      for (i = 0; i < expVals.length; i++) {
        ck(vd.markers.indexOf(expVals[i]) !== -1, "маркер " + expVals[i]);
        ck(expVals[i] >= vd.windowStart && expVals[i] <= vd.windowEnd, "значение " + expVals[i] + " вне окна W1");
      }
    },
    "d-23": function (ex, inst) {
      var labels = optionLabels(inst);
      ckEq(labels.length, 5, "пять вариантов");
      var pm = inst.prompt.match(/^Отметь все примеры с ответом (\d+)\.$/);
      ck(pm, "формат prompt: " + inst.prompt);
      var target = parseInt(pm[1], 10);
      ck([8, 12, 16, 18, 24, 28, 36, 48, 54].indexOf(target) !== -1, "target вне пула: " + target);
      var corr = correctLabels(inst);
      ck(corr.length >= 2 && corr.length < labels.length, "верных 2..4: " + corr.length);
      for (var i = 0; i < labels.length; i++) {
        var e = parseExpr(labels[i]);
        ck(e, "вариант не пример");
        ck(e.a >= 2 && e.a <= 9 && e.b >= 2 && e.b <= 9, "множители вне 2..9: " + labels[i]);
        ckEq(e.value === target, corr.indexOf(labels[i]) !== -1, "соответствие " + target + " для " + labels[i]);
      }
      ckEq(inst.visual.data.mode, "pythagoras", "режим W5");
    },
    "d-24": function (ex, inst) {
      var stories = [
        { prompt: "8 грядок по 7 морковок. Сколько морковок?", a: 8, b: 7, ans: 56 },
        { prompt: "9 коробок по 6 яиц. Сколько яиц?", a: 9, b: 6, ans: 54 },
        { prompt: "7 дней по 3 ведра воды. Сколько вёдер воды?", a: 7, b: 3, ans: 21 }
      ];
      var found = null;
      for (var i = 0; i < stories.length; i++) if (stories[i].prompt === inst.prompt) found = stories[i];
      ck(found, "prompt не из R3: " + inst.prompt);
      ckEq(answerNum(inst), found.ans, "ответ задачи");
      w6Check(inst, found.a, found.b);
    },
    "d-25": function (ex, inst) {
      var m = inst.prompt.match(/^Помоги Герасиму: (\d+) × (\d+) = \?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var list = [[9, 7], [8, 4], [6, 8], [7, 6], [9, 9]];
      var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      var ok = false;
      for (var i = 0; i < list.length; i++) if (list[i][0] === a && list[i][1] === b) ok = true;
      ck(ok, "пример не из R3: " + a + " × " + b);
      ckEq(answerNum(inst), a * b, "ответ");
      ckEq(inst.options.length, 3, "3 варианта по R3");
      ckEq(inst.visual.data.mode, "pythagoras", "режим W5");
    }
  };

  function finite(v) {
    return typeof v === "number" && isFinite(v);
  }

  // ============================================================
  // 1. Реестр упражнений
  // ============================================================
  reg("M2-контент: 50 упражнений — id c-01…d-25, нумерация, поля, уровни и режимы по R3", function () {
    var exs = getExercises();
    eq(exs.length, 50, "всего упражнений");
    var byId = C.multById || {};
    var expectedIds = [];
    ["c", "d"].forEach(function (sec) {
      for (var n = 1; n <= 25; n++) expectedIds.push(sec + "-" + (n < 10 ? "0" + n : String(n)));
    });
    var idsSeen = {}, i;
    for (i = 0; i < exs.length; i++) {
      var ex = exs[i];
      eq(ex.id, expectedIds[i], "порядок и уникальность id");
      assert(!idsSeen[ex.id], "повтор id " + ex.id);
      idsSeen[ex.id] = true;
      assert(byId[ex.id] === ex, "multById не ссылается на " + ex.id);
      var parts = ex.id.split("-");
      eq(ex.section, parts[0], ex.id + ": section");
      eq(ex.number, parseInt(parts[1], 10), ex.id + ": number");
      assert(ex.number >= 1 && ex.number <= 25, ex.id + ": номер вне 1..25");
      checkInt(ex.level, ex.id + ": level");
      assert(ex.level >= 1 && ex.level <= 5, ex.id + ": level вне 1..5");
      checkStr(ex.title, ex.id + ": title");
      checkStr(ex.subtopic, ex.id + ": subtopic");
      assert(["choice", "sequence", "pairs", "multi"].indexOf(ex.mode) !== -1, ex.id + ": mode " + ex.mode);
      assert(["A", "B", "C", "D"].indexOf(ex.engine) !== -1, ex.id + ": engine " + ex.engine);
      assert(["choice", "bubbles", "pairs", "train", "road", "bridge", "garden", "feeding", "table", "board"].indexOf(ex.skin) !== -1, ex.id + ": skin " + ex.skin);
      assert(ex.widget === null || ["W1", "W2", "W4", "W5", "W6"].indexOf(ex.widget) !== -1, ex.id + ": widget " + ex.widget);
      eq(typeof ex.generate, "function", ex.id + ": generate не функция");
      if (ex.mode === "choice") {
        assert(["choice", "bubbles", "road", "garden", "feeding"].indexOf(ex.skin) !== -1, ex.id + ": скин не для choice");
        assert(["A", "B", "D"].indexOf(ex.engine) !== -1, ex.id + ": engine не для choice");
      } else if (ex.mode === "sequence") {
        assert(["train", "road", "bridge", "table"].indexOf(ex.skin) !== -1, ex.id + ": скин не для sequence");
        eq(ex.engine, "C", ex.id + ": engine sequence");
      } else if (ex.mode === "pairs") {
        eq(ex.skin, "pairs", ex.id + ": скин pairs");
        eq(ex.engine, "A", ex.id + ": engine pairs");
      } else if (ex.mode === "multi") {
        assert(["choice", "bubbles", "board"].indexOf(ex.skin) !== -1, ex.id + ": скин не для multi");
        eq(ex.engine, "A", ex.id + ": engine multi");
      }
    }
    eq(Object.keys(byId).length, 50, "multById: 50 ключей");
    // уровни по R3 после FIX
    var histC = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    var histD = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    var prevC = 0, prevD = 0;
    for (i = 0; i < exs.length; i++) {
      if (exs[i].section === "c") {
        histC[exs[i].level]++;
        assert(exs[i].level >= prevC, "уровни «в» немонотонны: " + exs[i].id);
        prevC = exs[i].level;
      } else {
        histD[exs[i].level]++;
        assert(exs[i].level >= prevD, "уровни «г» немонотонны: " + exs[i].id);
        prevD = exs[i].level;
      }
    }
    eq(JSON.stringify(histC), JSON.stringify({ 1: 3, 2: 8, 3: 4, 4: 9, 5: 1 }), "уровни раздела в");
    eq(JSON.stringify(histD), JSON.stringify({ 1: 4, 2: 4, 3: 4, 4: 10, 5: 3 }), "уровни раздела г");
    // ключевые режимы и скины
    var multiIds = ["c-06", "c-19", "c-25", "d-12", "d-18", "d-23"];
    var pairsIds = ["c-02", "c-17", "d-06", "d-20"];
    var seqTableIds = ["d-17", "d-19"];
    var seqIds = ["c-11", "d-17", "d-19", "d-21", "d-22"];
    for (i = 0; i < exs.length; i++) {
      var id = exs[i].id;
      if (multiIds.indexOf(id) !== -1) eq(exs[i].mode, "multi", id + ": режим multi");
      else if (pairsIds.indexOf(id) !== -1) eq(exs[i].mode, "pairs", id + ": режим pairs");
      else if (seqIds.indexOf(id) !== -1) eq(exs[i].mode, "sequence", id + ": режим sequence");
      else eq(exs[i].mode, "choice", id + ": режим choice");
      if (seqTableIds.indexOf(id) !== -1) eq(exs[i].skin, "table", id + ": скин table");
      if (id === "d-21" || id === "d-22") eq(exs[i].skin, "train", id + ": скин train");
    }
    // стратегии
    eq(byId["c-15"].strategy, "doubling", "c-15.strategy");
    eq(byId["c-16"].strategy, "double_twice", "c-16.strategy");
    eq(byId["d-05"].strategy, "double_twice", "d-05.strategy");
    eq(byId["d-09"].strategy, "double_from_3", "d-09.strategy");
    eq(byId["d-11"].strategy, "ten_minus_n", "d-11.strategy");
    eq(byId["d-13"].strategy, "five_plus_two", "d-13.strategy");
    eq(byId["d-15"].strategy, "double_twice", "d-15.strategy");
    // регистрация в F.Content при наличии core
    if (typeof C.getExercisesBySection === "function") {
      var cs = C.getExercisesBySection("c");
      var ds = C.getExercisesBySection("d");
      eq(cs.length, 25, "в F.Content зарегистрировано c: 25");
      eq(ds.length, 25, "в F.Content зарегистрировано d: 25");
      if (typeof C.getExercise === "function") {
        assert(C.getExercise("c-01") === byId["c-01"], "C.getExercise(c-01)");
        assert(C.getExercise("d-25") === byId["d-25"], "C.getExercise(d-25)");
      }
    }
  });

  // ============================================================
  // 2. Главный прогон 50 × 200
  // ============================================================
  reg("M2-контент: 50×200 генераций — поля, prompt ≤12 слов, один вопрос, виджеты, режимы, ровно один верный набор", function () {
    var exs = getExercises();
    var errors = [];
    var total = 0;
    function note(id, seed, msg) {
      if (errors.length < 25) errors.push(id + " (seed " + seed + "): " + msg);
    }
    for (var ei = 0; ei < exs.length; ei++) {
      var ex = exs[ei];
      for (var s = 1; s <= SEEDS; s++) {
        total++;
        var inst;
        try {
          inst = ex.generate(makeRng(seedFor(ei, s)));
        } catch (e) {
          note(ex.id, s, "generate бросил: " + (e && e.message ? e.message : String(e)));
          continue;
        }
        try {
          validateInstance(ex, inst);
        } catch (e2) {
          note(ex.id, s, e2 && e2.message ? e2.message : String(e2));
        }
      }
    }
    eq(total, 10000, "число прогонов");
    if (errors.length) throw new Error("Нарушений: " + errors.join(" | "));
  });

  // ============================================================
  // 3. Независимая арифметика 50 × 200
  // ============================================================
  reg("M2-контент: независимая арифметика в/г (25+25)×200 — примеры, ответы, виджеты сходятся с R3", function () {
    var exs = getExercises();
    var errors = [];
    var checked = 0;
    for (var ei = 0; ei < exs.length; ei++) {
      var ex = exs[ei];
      var fn = VERIFY[ex.id];
      if (!fn) { errors.push(ex.id + ": нет проверяющего"); continue; }
      checked++;
      for (var s = 1; s <= SEEDS; s++) {
        var inst;
        try {
          inst = ex.generate(makeRng(seedFor(ei + 5000, s)));
        } catch (e) {
          if (errors.length < 20) errors.push(ex.id + " seed " + s + ": generate: " + e.message);
          continue;
        }
        try {
          fn(ex, inst);
        } catch (e2) {
          if (errors.length < 20) errors.push(ex.id + " seed " + s + ": " + e2.message);
        }
      }
    }
    eq(checked, 50, "проверяющих для 50 упражнений");
    if (errors.length) throw new Error("Нарушений: " + errors.join(" | "));
  });

  // ============================================================
  // 4. Безопасность: нет деления, отрицательных, ×0/×1, >100
  // ============================================================
  reg("M2-контент: нет деления/дробей/отрицательных/×0/×1, произведения ≤100, ответ 1..100 (50×100)", function () {
    var exs = getExercises();
    var errors = [];
    for (var ei = 0; ei < exs.length; ei++) {
      var ex = exs[ei];
      for (var s = 1; s <= 100; s++) {
        var inst;
        try {
          inst = ex.generate(makeRng(seedFor(ei + 9000, s)));
        } catch (e) {
          if (errors.length < 15) errors.push(ex.id + ": generate: " + e.message);
          continue;
        }
        var safety;
        try {
          safety = checkNumericSafety(ex, inst);
        } catch (e2) {
          safety = [e2.message];
        }
        for (var j = 0; j < safety.length && errors.length < 15; j++) errors.push(ex.id + ": " + safety[j]);
      }
    }
    if (errors.length) throw new Error("Нарушений: " + errors.join(" | "));
  });

  // ============================================================
  // 5. Полный перебор в-4 (c-04)
  // ============================================================
  reg("M2-контент: в-4 (c-04) — полный перебор (a,k), дистракторы различны, k × a запрещён", function () {
    var ex = getById("c-04");
    ck(ex, "нет c-04");
    // Независимый перебор всех допустимых пар по R3
    var expectedPairs = {};
    var a, k;
    for (a = 2; a <= 5; a++) {
      for (k = 2; k <= 4; k++) {
        if (k === a || a + k === a * k) continue;
        var vals = [a * k, a + k, a * a];
        ck(vals[0] !== vals[1] && vals[0] !== vals[2] && vals[1] !== vals[2], "коллизия значений в паре (" + a + "," + k + ")");
        ck(a + " × " + k !== a + " + " + k && a + " × " + k !== a + " × " + a && a + " + " + k !== a + " × " + a, "коллизия записей в паре (" + a + "," + k + ")");
        ck([a + " × " + k, a + " + " + k, a + " × " + a].indexOf(k + " × " + a) === -1, "k × a совпал с одним из вариантов");
        expectedPairs[a + "," + k] = true;
      }
    }
    ckEq(Object.keys(expectedPairs).length, 9, "число допустимых пар (a,k)");
    var seen = {};
    for (var s = 1; s <= 2000; s++) {
      var inst = ex.generate(makeRng(4242 + s * 7919));
      var m = inst.prompt.match(/^((?:\d+)(?: \+ \d+)+) — по (\d+) взяли (\d+) раза\. Выбери запись короче\.$/);
      ck(m, "формат prompt: " + inst.prompt);
      var aa = parseInt(m[2], 10), kk = parseInt(m[3], 10);
      var key = aa + "," + kk;
      ck(!!expectedPairs[key], "недопустимая пара (" + key + ")");
      seen[key] = true;
      ckEq(answerLabel(inst), aa + " × " + kk, "верный вариант");
      ck(sameStringSet(optionLabels(inst), [aa + " × " + kk, aa + " + " + kk, aa + " × " + aa]), "набор вариантов");
      ck(optionLabels(inst).indexOf(kk + " × " + aa) === -1, "k × a не должен даваться");
    }
    for (var key2 in expectedPairs) {
      if (Object.prototype.hasOwnProperty.call(expectedPairs, key2)) ck(seen[key2], "пара (" + key2 + ") не встретилась за 2000 seed");
    }
  });

  // ============================================================
  // 6. Полный перебор в-5 (c-05)
  // ============================================================
  reg("M2-контент: в-5 (c-05) — полный перебор 6 пар (a,k), все 4 варианта различны по записи и значению", function () {
    var ex = getById("c-05");
    ck(ex, "нет c-05");
    var rep = function (v, cnt) { var arr = []; for (var q = 0; q < cnt; q++) arr.push(v); return arr; };
    var expected = {};
    var a, k;
    for (a = 3; a <= 5; a++) {
      for (k = 3; k <= 4; k++) {
        var correct = rep(a, k).join(" + ");
        var d;
        if (k !== a) {
          d = [rep(k, 2).join(" + "), rep(a, 2).join(" + "), [a, k].join(" + ")];
        } else {
          d = [rep(a, k - 1).join(" + "), rep(a, k + 1).join(" + "), [k, k + 1].join(" + ")];
        }
        var all = [correct].concat(d);
        ckEq(new Set(all).size, 4, "записи совпадают в паре (" + a + "," + k + "): " + all.join(" | "));
        var values = all.map(function (l) { var p = parseAdd(l); ck(p, "не сумма: " + l); return p.value; });
        ckEq(new Set(values).size, 4, "значения совпадают в паре (" + a + "," + k + "): " + values.join(", "));
        ckEq(values[0], a * k, "значение верной суммы");
        ckEq(parseAdd(correct).terms.length, k, "слагаемых в верной сумме");
        for (var i = 1; i < all.length; i++) ck(parseAdd(all[i]).terms.length !== k, "дистрактор совпал по числу слагаемых: " + all[i]);
        expected[a + "," + k] = all;
      }
    }
    ckEq(Object.keys(expected).length, 6, "6 пар (a,k)");
    var seen = {};
    for (var s = 1; s <= 2000; s++) {
      var inst = ex.generate(makeRng(9001 + s * 6151));
      var m = inst.prompt.match(/^(\d+) × (\d+) — по (\d+) взяли (\d+) раза\. Какая сумма подходит\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var key = m[1] + "," + m[2];
      ck(!!expected[key], "недопустимая пара (" + key + ")");
      seen[key] = true;
      ck(sameStringSet(optionLabels(inst), expected[key]), "набор вариантов для (" + key + "): " + optionLabels(inst).join(" | "));
      ckEq(optionLabels(inst).length, 4, "4 варианта");
    }
    for (var key2 in expected) {
      if (Object.prototype.hasOwnProperty.call(expected, key2)) ck(seen[key2], "пара (" + key2 + ") не встретилась за 2000 seed");
    }
  });

  // ============================================================
  // 7. Порядок открытия: до 4 уровня нет ×7/×8
  // ============================================================
  reg("M2-контент: порядок открытия — на уровнях 1–3 нет фактов ×7/×8 (7×7, 7×8, 8×7, 8×8)", function () {
    var exs = getExercises();
    var errors = [];
    var lowCount = 0;
    for (var ei = 0; ei < exs.length; ei++) {
      var ex = exs[ei];
      if (ex.level >= 4) continue;
      lowCount++;
      if (ex.section === "d") {
        // столбики ×7 и ×8 открываются только в г-13 и г-15 (уровень 4)
        ck(!/на 7|на 8|семёр|восьм/.test(ex.subtopic), ex.id + ": подтема уровня " + ex.level + " упоминает ×7/×8: " + ex.subtopic);
      }
      for (var s = 1; s <= SEEDS; s++) {
        var inst = ex.generate(makeRng(seedFor(ei + 300, s)));
        var strings = instanceStrings(inst, true);
        for (var i = 0; i < strings.length; i++) {
          var exprs = mulExpressions(strings[i]);
          for (var j = 0; j < exprs.length; j++) {
            var l = exprs[j].left, r = exprs[j].right;
            if (/^\d+$/.test(l) && /^\d+$/.test(r)) {
              var lv = parseInt(l, 10), rv = parseInt(r, 10);
              var lowCol = (lv === 7 || lv === 8) && (rv === 7 || rv === 8);
              if (lowCol && errors.length < 20) {
                errors.push(ex.id + " (уровень " + ex.level + ") seed " + s + ": факт " + lv + " × " + rv + " в «" + strings[i] + "»");
              }
            }
          }
        }
      }
    }
    ck(lowCount >= 10, "мало упражнений уровня 1–3: " + lowCount);
    var d13 = getById("d-13"), d15 = getById("d-15");
    ckEq(d13.level, 4, "г-13 (×7) — уровень 4");
    ckEq(d15.level, 4, "г-15 (×8) — уровень 4");
    if (errors.length) throw new Error("Нарушения порядка открытия: " + errors.join(" | "));
  });

  // ============================================================
  // 8. г-12 ровно 2 ошибки из 4
  // ============================================================
  reg("M2-контент: г-12 — ровно 2 ошибочных равенства из 4, отмечены именно они", function () {
    var ex = getById("d-12");
    ck(ex, "нет d-12");
    for (var s = 1; s <= SEEDS; s++) {
      var inst = ex.generate(makeRng(seedFor(112, s)));
      ckEq(inst.mode, "multi", "режим multi");
      ckEq(inst.options.length, 4, "4 варианта");
      var corr = {};
      for (var i = 0; i < inst.correctIds.length; i++) corr[inst.correctIds[i]] = true;
      var wrongCount = 0, markedCount = 0;
      for (i = 0; i < inst.options.length; i++) {
        var o = inst.options[i];
        var e = parseEq(o.label);
        ck(e, "не равенство: " + o.label);
        ck(e.a === 9 && e.b >= 2 && e.b <= 10, "столбик на 9: " + o.label);
        var isWrong = e.shown !== e.value;
        if (isWrong) wrongCount++;
        if (corr[o.id]) {
          markedCount++;
          ck(isWrong, "отмечено верное равенство: " + o.label);
        } else {
          ck(!isWrong, "ошибочное равенство не отмечено: " + o.label);
        }
      }
      ckEq(wrongCount, 2, "ошибочных ровно 2 из 4");
      ckEq(markedCount, 2, "отмечено 2");
    }
  });

  // ============================================================
  // 9. в-25 и г-23: ≥2 верных и ≥1 неверный
  // ============================================================
  reg("M2-контент: в-25 и г-23 — минимум 2 верных и минимум 1 неверный среди 5–6 вариантов", function () {
    ["c-25", "d-23"].forEach(function (id) {
      var ex = getById(id);
      ck(ex, "нет " + id);
      for (var s = 1; s <= SEEDS; s++) {
        var inst = ex.generate(makeRng(seedFor(1234, s)));
        ckEq(inst.mode, "multi", id + ": режим multi");
        ck(inst.options.length >= 5 && inst.options.length <= 6, id + ": 5–6 вариантов");
        ck(inst.correctIds.length >= 2, id + ": минимум 2 верных");
        ck(inst.correctIds.length < inst.options.length, id + ": есть неверный");
        var tm = String(inst.prompt).match(/ответ[а-я]* (\d+)/);
        ck(tm, id + ": target в prompt: " + inst.prompt);
        var targetVal = parseInt(tm[1], 10);
        ck(targetVal >= 1 && targetVal <= 100, id + ": target " + targetVal);
        var corrSet = {};
        for (var i = 0; i < inst.correctIds.length; i++) corrSet[inst.correctIds[i]] = true;
        var ok = 0, bad = 0;
        for (i = 0; i < inst.options.length; i++) {
          var e = parseExpr(inst.options[i].label);
          ck(e, id + ": вариант не пример: " + inst.options[i].label);
          var is36 = e.value === targetVal;
          if (is36) {
            ok++;
            ck(corrSet[inst.options[i].id], id + ": верный пример " + inst.options[i].label + " не отмечен");
          } else {
            bad++;
            ck(!corrSet[inst.options[i].id], id + ": неверный пример " + inst.options[i].label + " отмечен");
          }
        }
        ck(ok >= 2, id + ": верных примеров < 2");
        ck(bad >= 1, id + ": неверных примеров < 1");
        ckEq(ok, inst.correctIds.length, id + ": число отмеченных = числу верных");
      }
    });
  });

  // ============================================================
  // 10. Детерминизм и разнообразие
  // ============================================================
  reg("M2-контент: детерминизм generate(rng) от seed и разнообразие вариантов", function () {
    var exs = getExercises();
    for (var ei = 0; ei < exs.length; ei++) {
      var ex = exs[ei];
      var uniq = {};
      var uniqCount = 0;
      for (var s = 1; s <= 60; s++) {
        var seed = seedFor(ei + 777, s);
        var a = JSON.stringify(ex.generate(makeRng(seed)));
        var b = JSON.stringify(ex.generate(makeRng(seed)));
        ckEq(a, b, ex.id + ": недетерминизм на seed " + seed);
        if (!uniq[a]) { uniq[a] = true; uniqCount++; }
      }
      ck(uniqCount >= 2, ex.id + ": за 60 seed получился только один вариант");
    }
  });

  // ============================================================
  // 11. Кодировка
  // ============================================================
  reg("M2-контент: кодировка — нет иероглифов и символа замены в текстах 50×20 генераций", function () {
    var exs = getExercises();
    var bad = /[\u3000-\u9FFF\uAC00-\uD7AF\uFFFD]/;
    var errors = [];
    for (var ei = 0; ei < exs.length; ei++) {
      for (var s = 1; s <= 20; s++) {
        var inst = exs[ei].generate(makeRng(seedFor(ei + 404, s)));
        var strings = instanceStrings(inst, true);
        for (var i = 0; i < strings.length; i++) {
          if (bad.test(String(strings[i]))) {
            if (errors.length < 10) errors.push(exs[ei].id + ": " + strings[i]);
          }
        }
      }
    }
    if (errors.length) throw new Error("Битые символы: " + errors.join(" | "));
  });
})();
