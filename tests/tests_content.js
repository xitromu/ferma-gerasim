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

  // локальный детерминированный ГПСЧ для тестов (не зависит от F.Util)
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
    return ((s + 1) * 2654435761 + (ei + 1) * 40503 + 12345) >>> 0;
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

  function promptInts(p) {
    return (String(p).match(/\d+/g) || []).map(Number);
  }

  function slotValue(s) {
    return (s.fixed !== null && s.fixed !== undefined) ? s.fixed : s.expected;
  }

  function slotValues(inst) {
    return inst.slots.map(slotValue);
  }

  function expectedList(inst) {
    var out = [];
    for (var i = 0; i < inst.slots.length; i++) {
      var s = inst.slots[i];
      if (s.expected !== null && s.expected !== undefined) out.push(s.expected);
    }
    return out;
  }

  function cardList(inst) {
    return inst.cards.map(function (c) { return c.value; });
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

  // ============================================================
  // Валидация widget W1–W6
  // ============================================================
  function validateWidget(ex, visual) {
    if (ex.widget === null) {
      assert(visual === null || visual === undefined, ex.id + ": visual должен быть null при widget=null");
      return;
    }
    assert(visual && typeof visual === "object", ex.id + ": visual отсутствует");
    assert(visual.widget === ex.widget, ex.id + ": виджет " + visual.widget + " не совпадает с " + ex.widget);
    var d = visual.data;
    assert(d && typeof d === "object", ex.id + ": нет data виджета");
    var isB = ex.section === "b";
    var i;
    if (ex.widget === "W1") {
      ["min", "max", "step", "windowStart", "windowEnd"].forEach(function (k) {
        checkInt(d[k], ex.id + ": W1." + k);
      });
      assert(d.step > 0, ex.id + ": W1.step <= 0");
      assert(d.min < d.max, ex.id + ": W1 min >= max");
      assert(inRange(d.windowStart, d.min, d.max) && inRange(d.windowEnd, d.min, d.max), ex.id + ": W1 окно вне ленты");
      assert(d.windowStart <= d.windowEnd, ex.id + ": W1 окно перевёрнуто");
      assert((d.windowEnd - d.windowStart) % d.step === 0, ex.id + ": W1 окно не кратно шагу");
      assert((d.windowStart - d.min) % d.step === 0, ex.id + ": W1 окно не выровнено по шагу ленты");
      var count = (d.windowEnd - d.windowStart) / d.step + 1;
      assert(count >= 10 && count <= 12, ex.id + ": W1 окно из " + count + " чисел, нужно 10–12");
      if (isB) assert(d.min >= 1 && d.max <= 20, ex.id + ": W1 раздела б вне 1..20");
      else assert(d.min >= 0 && d.max <= 100, ex.id + ": W1 раздела а вне 0..100");
      ["markers", "highlight"].forEach(function (k) {
        assert(Array.isArray(d[k]), ex.id + ": W1." + k + " не массив");
        for (var j = 0; j < d[k].length; j++) {
          var n = d[k][j];
          checkInt(n, ex.id + ": W1." + k);
          assert(n >= d.windowStart && n <= d.windowEnd, ex.id + ": W1." + k + " " + n + " вне окна");
          assert((n - d.windowStart) % d.step === 0, ex.id + ": W1." + k + " " + n + " не на шаге ленты");
          assert(n >= d.min && n <= d.max, ex.id + ": W1." + k + " вне ленты");
        }
      });
      if (d.direction !== undefined) {
        assert(d.direction === "forward" || d.direction === "back", ex.id + ": W1.direction=" + d.direction);
      }
    } else if (ex.widget === "W2") {
      checkInt(d.left, ex.id + ": W2.left");
      checkInt(d.right, ex.id + ": W2.right");
      assert(d.left >= 0 && d.left <= 10 && d.right >= 0 && d.right <= 10, ex.id + ": W2 рамки вне 0..10");
      assert(["chick", "duckling", "grain", "egg", "apple", "carrot", "coin"].indexOf(d.item) !== -1, ex.id + ": W2.item=" + d.item);
      assert(typeof d.showEmpty === "boolean", ex.id + ": W2.showEmpty не boolean");
    } else if (ex.widget === "W3") {
      checkInt(d.count, ex.id + ": W3.count");
      assert(d.count >= 0 && d.count <= 20, ex.id + ": W3.count вне 0..20");
      ["highlight", "crossed"].forEach(function (k) {
        assert(Array.isArray(d[k]), ex.id + ": W3." + k + " не массив");
        for (var j = 0; j < d[k].length; j++) {
          checkInt(d[k][j], ex.id + ": W3." + k);
          assert(d[k][j] >= 1 && d[k][j] <= 20, ex.id + ": W3." + k + " вне 1..20");
        }
      });
    } else if (ex.widget === "W4") {
      checkInt(d.whole, ex.id + ": W4.whole");
      checkInt(d.known, ex.id + ": W4.known");
      assert(d.unknown === true, ex.id + ": W4.unknown должен быть true");
      assert(d.whole > d.known && d.known >= 1, ex.id + ": W4 whole/known некорректны");
      if (isB) assert(d.whole <= 20, ex.id + ": W4.whole раздела б > 20");
    } else if (ex.widget === "W5") {
      assert(Array.isArray(d.missing) && Array.isArray(d.highlight), ex.id + ": W5 массивы отсутствуют");
      for (i = 0; i < d.missing.length; i++) {
        var m = d.missing[i];
        checkInt(m.row, ex.id + ": W5.missing.row");
        checkInt(m.col, ex.id + ": W5.missing.col");
        assert(m.row >= 0 && m.row <= 9 && m.col >= 0 && m.col <= 9, ex.id + ": W5.missing вне 0..9");
        assert(m.value === m.row * 10 + m.col + 1, ex.id + ": W5.missing.value не совпадает с клеткой");
      }
      for (i = 0; i < d.highlight.length; i++) {
        var h = d.highlight[i];
        checkInt(h.row, ex.id + ": W5.highlight.row");
        checkInt(h.col, ex.id + ": W5.highlight.col");
        assert(h.row >= 0 && h.row <= 9 && h.col >= 0 && h.col <= 9, ex.id + ": W5.highlight вне 0..9");
      }
    } else if (ex.widget === "W6") {
      assert(Array.isArray(d.groups) && d.groups.length >= 1, ex.id + ": W6.groups пуст");
      for (i = 0; i < d.groups.length; i++) {
        var grp = d.groups[i];
        checkInt(grp.count, ex.id + ": W6.count");
        assert(grp.count >= 0 && grp.count <= 20, ex.id + ": W6.count вне 0..20");
        if (grp.label !== undefined) assert(typeof grp.label === "string", ex.id + ": W6.label не строка");
        if (grp.icon !== undefined) assert(typeof grp.icon === "string", ex.id + ": W6.icon не строка");
        if (grp.tone !== undefined) assert(typeof grp.tone === "string" && grp.tone.length > 0, ex.id + ": W6.tone не строка");
      }
      if (d.columns !== undefined) {
        checkInt(d.columns, ex.id + ": W6.columns");
        assert(d.columns >= 1, ex.id + ": W6.columns < 1");
      }
    } else if (ex.widget === "W7" || (visual && visual.widget === "W7")) {
      assert(Array.isArray(d.items) && d.items.length >= 1, ex.id + ": W7.items пуст");
      for (i = 0; i < d.items.length; i++) {
        var it = d.items[i];
        assert(it && typeof it === "object", ex.id + ": W7 item");
        assert(typeof it.text === "string" && it.text.length > 0, ex.id + ": W7 item.text");
        if (it.kind === "op") continue;
        assert(it.kind === "chip" || it.kind === undefined, ex.id + ": W7 kind");
        if (it.icon !== undefined && it.icon !== null) {
          assert(["chick", "grain", "egg", "apple", "carrot", "coin", "duckling", "plate", "hare", "hare_hat"].indexOf(it.icon) !== -1, ex.id + ": W7.icon=" + it.icon);
        }
      }
    } else {
      throw new Error(ex.id + ": неизвестный виджет " + ex.widget);
    }
  }

  // ============================================================
  // Валидация режимов
  // ============================================================
  function expectedOptionCount(ex) {
    if (ex.id === "a-01" || ex.id === "a-02") return 4;
    if (ex.id === "a-04" || ex.id === "b-17" || ex.id === "b-25") return 3;
    return ex.level <= 2 ? 3 : 4;
  }

  function validateChoice(ex, inst) {
    var want = expectedOptionCount(ex);
    assert(Array.isArray(inst.options) && inst.options.length === want,
      ex.id + ": вариантов " + (inst.options && inst.options.length) + ", ожидалось " + want);
    var ids = {}, labels = {}, vals = {}, correctCount = 0;
    var isCmp = ex.id === "b-17" || ex.id === "b-25";
    var maxV = ex.section === "b" ? 20 : 100;
    for (var i = 0; i < inst.options.length; i++) {
      var o = inst.options[i];
      assert(o && typeof o.id === "string" && o.id.length > 0, ex.id + ": у варианта нет id");
      assert(!ids[o.id], ex.id + ": повтор id варианта " + o.id);
      ids[o.id] = true;
      assert(typeof o.label === "string" && o.label.length > 0, ex.id + ": пустой label варианта");
      assert(!labels[o.label], ex.id + ": повтор записи варианта " + o.label);
      labels[o.label] = true;
      if (isCmp) {
        assert(o.label === "одинаково" || /[0-9]/.test(o.label), ex.id + ": непонятная запись сравнения " + o.label);
      } else {
        assert(/^\d+$/.test(o.label), ex.id + ": вариант не число: " + o.label);
        var v = parseInt(o.label, 10);
        assert(v >= 1 && v <= maxV, ex.id + ": вариант " + v + " вне 1.." + maxV);
        assert(!vals[v], ex.id + ": повтор значения варианта " + v);
        vals[v] = true;
      }
      if (o.id === inst.answerId) correctCount++;
    }
    assert(correctCount === 1, ex.id + ": answerId не найден ровно у одного варианта");
    if (!isCmp) {
      // ревью Kimi №2: стартовая опора не должна подсвечивать правильный ответ
      var correct = answerNum(inst);
      var v = inst.visual;
      if (v && v.widget === "W1") {
        assert(v.data.highlight.indexOf(correct) === -1, ex.id + ": стартовый highlight W1 содержит правильный ответ " + correct);
      } else if (v && v.widget === "W5") {
        for (var h = 0; h < v.data.highlight.length; h++) {
          var cellVal = v.data.highlight[h].row * 10 + v.data.highlight[h].col + 1;
          assert(cellVal !== correct, ex.id + ": стартовый highlight W5 содержит правильный ответ " + correct + " (клетка " + cellVal + ")");
        }
      }
    }
  }

  function validateSequence(ex, inst) {
    assert(Array.isArray(inst.slots) && inst.slots.length >= 2, ex.id + ": слотов < 2");
    assert(Array.isArray(inst.cards), ex.id + ": нет cards");
    var slotIds = {}, empty = [], expected = [];
    var hi = ex.section === "b" ? 20 : 100;
    for (var i = 0; i < inst.slots.length; i++) {
      var s = inst.slots[i];
      assert(s && typeof s.id === "string" && !slotIds[s.id], ex.id + ": id слота повторяется или пуст");
      slotIds[s.id] = true;
      var hasFixed = s.fixed !== null && s.fixed !== undefined;
      var hasExp = s.expected !== null && s.expected !== undefined;
      assert(hasFixed !== hasExp, ex.id + ": слот " + s.id + " должен иметь ровно одно из fixed/expected");
      if (hasFixed) {
        checkInt(s.fixed, ex.id + ": fixed");
        assert(inRange(s.fixed, 1, hi), ex.id + ": fixed " + s.fixed + " вне 1.." + hi);
      }
      if (hasExp) {
        checkInt(s.expected, ex.id + ": expected");
        assert(inRange(s.expected, 1, hi), ex.id + ": expected " + s.expected + " вне 1.." + hi);
        empty.push(s.id);
        expected.push(s.expected);
      }
    }
    assert(empty.length >= 1, ex.id + ": нет пустых слотов");
    assert(inst.cards.length === empty.length, ex.id + ": карточек " + inst.cards.length + ", пустых слотов " + empty.length);
    var cardIds = {}, cardsVals = [];
    for (var j = 0; j < inst.cards.length; j++) {
      var c = inst.cards[j];
      assert(c && typeof c.id === "string" && !cardIds[c.id], ex.id + ": id карточки повторяется или пуст");
      cardIds[c.id] = true;
      checkInt(c.value, ex.id + ": value карточки");
      assert(c.label === String(c.value), ex.id + ": label карточки не совпадает со значением");
      assert(inRange(c.value, 1, hi), ex.id + ": карточка " + c.value + " вне 1.." + hi);
      cardsVals.push(c.value);
    }
    assert(sameSorted(cardsVals, expected), ex.id + ": карточки " + JSON.stringify(cardsVals) + " не равны ожидаемым " + JSON.stringify(expected));
  }

  function validatePairs(ex, inst) {
    assert(Array.isArray(inst.left) && inst.left.length >= 2, ex.id + ": left мало");
    assert(Array.isArray(inst.right) && inst.right.length === inst.left.length, ex.id + ": right длины не совпадают");
    var leftIds = {}, rightIds = {}, leftLabels = {}, rightLabels = {}, i;
    for (i = 0; i < inst.left.length; i++) {
      var l = inst.left[i];
      assert(l && typeof l.id === "string" && !leftIds[l.id], ex.id + ": id left повторяется или пуст");
      leftIds[l.id] = true;
      assert(typeof l.label === "string" && l.label.length > 0, ex.id + ": пустой label левой карточки");
      assert(!leftLabels[l.label], ex.id + ": левые подписи не уникальны: " + l.label);
      leftLabels[l.label] = true;
    }
    for (i = 0; i < inst.right.length; i++) {
      var r = inst.right[i];
      assert(r && typeof r.id === "string" && !rightIds[r.id], ex.id + ": id right повторяется или пуст");
      rightIds[r.id] = true;
      assert(typeof r.label === "string" && /^\d+$/.test(r.label), ex.id + ": label right не число: " + r.label);
      assert(!rightLabels[r.label], ex.id + ": правые не уникальны по значению");
      rightLabels[r.label] = true;
      assert(inRange(parseInt(r.label, 10), 1, 100), ex.id + ": правое значение вне 1..100");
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
    assert(keyCount === inst.left.length, ex.id + ": не все левые имеют пару (" + keyCount + " из " + inst.left.length + ")");
  }

  function validateInstance(ex, inst) {
    assert(inst && typeof inst === "object", ex.id + ": generate вернул не объект");
    checkStr(inst.prompt, ex.id + ": prompt пуст");
    var wc = strictWordCount(inst.prompt);
    assert(wc <= 12, ex.id + ": prompt из " + wc + " слов (лимит 12): " + inst.prompt);
    if (F.Util && typeof F.Util.wordCount === "function") {
      assert(F.Util.wordCount(inst.prompt) <= 12, ex.id + ": F.Util.wordCount=" + F.Util.wordCount(inst.prompt) + ": " + inst.prompt);
    }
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
    else throw new Error(ex.id + ": неизвестный режим " + inst.mode);
    if (ex.strategy) eq(inst.strategy, ex.strategy, ex.id + ": strategy инстанса");
  }

  // ============================================================
  // Независимые проверки арифметики
  // ============================================================
  function rowArithmetic(inst, first, step, len, gapCount, gapFrom, gapTo) {
    var vals = slotValues(inst);
    ckEq(vals.length, len, "длина ряда");
    for (var i = 0; i < len; i++) ckEq(vals[i], first + i * step, "член ряда " + i);
    var gaps = 0;
    for (i = 0; i < len; i++) {
      var isEmpty = inst.slots[i].expected !== null && inst.slots[i].expected !== undefined;
      if (isEmpty) {
        gaps++;
        ck(i >= gapFrom && i <= gapTo, "пропуск на недопустимой позиции " + i);
      }
    }
    ckEq(gaps, gapCount, "число пропусков");
  }

  function verifyA23Arith(inst) {
    var m = inst.prompt.match(/^С (\d+): (.+)\. Назови все остановки!$/);
    ck(m, "формат prompt: " + inst.prompt);
    var n = Number(m[1]);
    ck(n >= 10 && n <= 90 && n % 10 === 0, "старт вне круглых 10..90: " + n);
    var parts = m[2].split(", ");
    ckEq(parts.length, 4, "число шагов");
    var signs = [];
    parts.forEach(function (p) {
      ck(p === "+1" || p === "−1", "шаг не ±1: " + p);
      signs.push(p === "+1" ? 1 : -1);
    });
    var changes = 0;
    for (var i = 1; i < 4; i++) if (signs[i] !== signs[i - 1]) changes++;
    ckEq(changes, 1, "смен направления (по R2 ровно одна)");
    var stops = [], cur = n;
    for (i = 0; i < 4; i++) {
      cur += signs[i];
      ck(cur >= 1 && cur <= 100, "остановка вне 1..100: " + cur);
      stops.push(cur);
    }
    ckEq(inst.slots.length, 5, "слотов (старт + 4 остановки)");
    ckEq(inst.slots[0].fixed, n, "старт в первом слоте");
    for (i = 1; i <= 4; i++) {
      ck(inst.slots[i].fixed === null, "слот " + i + " должен быть пустым");
      ckEq(inst.slots[i].expected, stops[i - 1], "остановка " + i);
    }
    ckEq(inst.cards.length, 4, "карточек");
    ck(sameSorted(cardList(inst), stops), "карточки не совпадают с остановками");
    var d = inst.visual.data;
    ck(d.markers.indexOf(n) !== -1, "старт не отмечен на ленте");
    stops.forEach(function (s) { ck(d.highlight.indexOf(s) !== -1, "остановка " + s + " не подсвечена на ленте"); });
  }

  function verifyA25Arith(inst) {
    var m = inst.prompt.match(/Качели у сотни! Какие числа пропущены\?/);
    ck(m, "формат prompt: " + inst.prompt);
    var vals = slotValues(inst);
    var len = vals.length;
    ck(len === 4 || len === 5, "длина ряда 4–5: " + len);
    var emptyIdx = [];
    for (var i = 0; i < len; i++) {
      if (inst.slots[i].expected !== null && inst.slots[i].expected !== undefined) emptyIdx.push(i);
    }
    ckEq(emptyIdx.length, 2, "ровно два пропуска");
    emptyIdx.forEach(function (idx) { ck(idx >= 1 && idx <= len - 2, "пропуск не внутренний: индекс " + idx); });
    var seen = {};
    vals.forEach(function (v) {
      ck(v >= 90 && v <= 100, "значение вне 90..100: " + v);
      ck(!seen[v], "повтор числа в ряду: " + v);
      seen[v] = true;
    });
    var up = vals[0] < vals[len - 1];
    if (up) {
      ck(vals[len - 1] === 100, "вариант «вверх» должен закончиться сотней");
      ck(vals[0] === 96 || vals[0] === 97, "старт «вверх» должен быть 96 или 97");
      for (i = 1; i < len; i++) ckEq(vals[i], vals[i - 1] + 1, "шаг +1");
    } else {
      ck(vals[0] === 100, "вариант «вниз» должен начаться со 100");
      ck(vals[len - 1] === 96 || vals[len - 1] === 97, "конец «вниз» должен быть 96 или 97");
      for (i = 1; i < len; i++) ckEq(vals[i], vals[i - 1] - 1, "шаг −1");
    }
    ckEq(inst.cards.length, 2, "ровно две карточки");
    var cardVals25 = cardList(inst);
    var exp25 = expectedList(inst);
    ck(sameSorted(cardVals25, exp25), "карточки равны пропускам");
  }

  function parseChainPrompt(prompt) {
    var m = String(prompt).match(/^(\d+(?:\s*[+−]\s*\d+)+)\./);
    ck(m, "не разобрал цепочку: " + prompt);
    var parts = m[1].split(/\s*([+−])\s*/);
    var nums = [Number(parts[0])], ops = [];
    for (var i = 1; i < parts.length; i += 2) {
      ops.push(parts[i] === "+" ? 1 : -1);
      nums.push(Number(parts[i + 1]));
    }
    return { nums: nums, ops: ops };
  }

  function verifyChainArith(inst, steps, startMin, startMax) {
    var ch = parseChainPrompt(inst.prompt);
    ckEq(ch.nums.length, steps + 1, "чисел в цепочке (должно быть действий + 1)");
    ckEq(ch.ops.length, steps, "действий в цепочке");
    ck(ch.nums[0] >= startMin && ch.nums[0] <= startMax, "старт вне " + startMin + ".." + startMax + ": " + ch.nums[0]);
    for (var i = 1; i < ch.nums.length; i++) {
      ck(ch.nums[i] >= 1 && ch.nums[i] <= 9, "операнд вне 1..9: " + ch.nums[i]);
    }
    var chain = [ch.nums[0]], cur = ch.nums[0], crossings = 0;
    for (var j = 0; j < ch.ops.length; j++) {
      var next = cur + ch.ops[j] * ch.nums[j + 1];
      ck(next >= 1 && next <= 20, "промежуточное вне 1..20: " + next);
      if (ch.ops[j] === -1) ck(cur > ch.nums[j + 1], "вычитание не из большего");
      if ((cur <= 10 && next > 10) || (cur >= 10 && next < 10)) crossings++;
      chain.push(next);
      cur = next;
    }
    ck(crossings >= 1, "нет перехода через 10");
    ckEq(inst.mode, "sequence", "режим цепочки");
    ckEq(inst.slots.length, chain.length, "слотов под цепочку");
    ckEq(inst.slots[0].fixed, chain[0], "первый слот — старт");
    for (var k = 1; k < chain.length; k++) {
      ckEq(inst.slots[k].expected, chain[k], "остановка " + k);
    }
    ckEq(inst.cards.length, steps, "карточек-остановок");
    ck(sameSorted(cardList(inst), chain.slice(1)), "карточки не совпадают с остановками");
    return chain;
  }

  var VERIFY_A = {
    "a-01": function (ex, inst) {
      var d = inst.visual.data;
      ck(d.left >= 1 && d.left <= 10 && d.right === 0, "W2: цыплята вне 1..10");
      ckEq(answerNum(inst), d.left, "ответ не равен числу цыплят");
    },
    "a-02": function (ex, inst) {
      var d = inst.visual.data;
      ck(d.left === 10 && d.right >= 1 && d.right <= 10, "W2: не 10 + u");
      ckEq(answerNum(inst), 10 + d.right, "10 + u");
    },
    "a-03": function (ex, inst) {
      var vals = slotValues(inst);
      ckEq(vals.length, 20, "длина поезда");
      for (var i = 0; i < vals.length; i++) ckEq(vals[i], i + 1, "вагон " + (i + 1));
      var exp = expectedList(inst);
      ckEq(exp.length, 4, "пропусков");
      exp.forEach(function (v) { ck(v >= 3 && v <= 18, "пропуск вне позиций 3–18: " + v); });
    },
    "a-04": function (ex, inst) {
      var m = inst.prompt.match(/проползла (\d+)\./);
      ck(m, "нет числа в prompt: " + inst.prompt);
      var n = Number(m[1]);
      ck(n >= 11 && n <= 19, "n вне 11..19: " + n);
      ckEq(answerNum(inst), n + 1, "n + 1");
    },
    "a-05": function (ex, inst) {
      var vals = slotValues(inst);
      ckEq(vals.length, 8, "окно из 8 чисел");
      var s = vals[0];
      ck(s >= 1 && s <= 43, "s вне 1..43: " + s);
      for (var i = 0; i < 8; i++) ckEq(vals[i], s + i, "шаг +1");
      var gaps = 0;
      for (i = 0; i < 8; i++) {
        if (inst.slots[i].expected !== null && inst.slots[i].expected !== undefined) {
          gaps++;
          ck(i >= 1 && i <= 6, "пропуск на краю ряда: индекс " + i);
        }
      }
      ckEq(gaps, 2, "пропусков");
    },
    "a-06": function (ex, inst) {
      var m = inst.prompt.match(/в (\d+) мешках/);
      ck(m, "нет k: " + inst.prompt);
      var k = Number(m[1]);
      ck(k >= 2 && k <= 10, "k вне 2..10: " + k);
      ckEq(answerNum(inst), 10 * k, "10k");
      var d = inst.visual.data;
      ck(d.highlight.length === 1 && d.highlight[0] === 10, "подсвечен стартовый десяток 10, а не ответ");
      ck(d.highlight.indexOf(10 * k) === -1, "ответ 10k не должен быть подсвечен");
    },
    "a-07": function (ex, inst) {
      var miss = inst.visual.data.missing;
      ckEq(miss.length, 3, "3 дырки");
      var rows = {};
      miss.forEach(function (m) { ck(!rows[m.row], "две дырки в одной строке"); rows[m.row] = true; });
      var sortedCells = miss.slice().sort(function (x, y) { return x.row - y.row; });
      var leftByLabel = {}, rightVal = {};
      inst.left.forEach(function (l) { leftByLabel[l.id] = l.label; });
      inst.right.forEach(function (r) { rightVal[r.id] = Number(r.label); });
      function partnerVal(label) {
        for (var lid in leftByLabel) {
          if (Object.prototype.hasOwnProperty.call(leftByLabel, lid) && leftByLabel[lid] === label) {
            return rightVal[inst.pairs[lid]];
          }
        }
        return null;
      }
      ckEq(partnerVal("Верхняя дырка"), sortedCells[0].value, "верхняя дырка");
      ckEq(partnerVal("Средняя дырка"), sortedCells[1].value, "средняя дырка");
      ckEq(partnerVal("Нижняя дырка"), sortedCells[2].value, "нижняя дырка");
    },
    "a-08": function (ex, inst) { rowArithmetic(inst, 10, -1, 10, 2, 1, 8); },
    "a-09": function (ex, inst) {
      var m = inst.prompt.match(/Свечки гаснут: (\d+), (\d+)…/);
      ck(m, "нет окна в prompt: " + inst.prompt);
      var k = Number(m[1]);
      ckEq(Number(m[2]), k - 1, "второе число окна");
      ck(k >= 6 && k <= 20, "k вне 6..20: " + k);
      rowArithmetic(inst, k, -1, 6, 2, 1, 4);
    },
    "a-10": function (ex, inst) { rowArithmetic(inst, 100, -10, 10, 2, 1, 8); },
    "a-11": function (ex, inst) {
      var m = inst.prompt.match(/^(\d+), (\d+), … Какие числа пропущены\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var s = Number(m[1]);
      ckEq(Number(m[2]), s - 1, "s − 1");
      ck(s >= 12 && s <= 92 && s % 10 === 2, "s вне {12..92}: " + s);
      rowArithmetic(inst, s, -1, 5, 2, 2, 3);
      var exp11 = expectedList(inst);
      ckEq(exp11[0], s - 2, "пропуск s − 2");
      ckEq(exp11[1], s - 3, "пропуск s − 3");
      ck((s - 2) % 10 === 0, "пропуск не круглый");
    },
    "a-12": function (ex, inst) {
      var vals = slotValues(inst);
      ckEq(vals.length, 6, "длина ряда");
      ckEq(vals[0], 100, "первое 100");
      ckEq(vals[5], 95, "последнее 95");
      for (var i = 0; i < 6; i++) ckEq(vals[i], 100 - i, "шаг −1");
      var exp = expectedList(inst);
      ckEq(exp.length, 2, "2 пропуска");
      exp.forEach(function (v) { ck(v === 96 || v === 97 || v === 98 || v === 99, "пропуск не из {96..99}: " + v); });
      ck(exp[0] !== exp[1], "пропуски совпали");
      for (i = 0; i < 6; i++) {
        if (inst.slots[i].expected !== null && inst.slots[i].expected !== undefined) ck(i >= 1 && i <= 4, "пропуск вне {99..96}");
      }
    },
    "a-13": function (ex, inst) {
      var m = inst.prompt.match(/сидит на (\d+)\. Перелетела на один (вперёд|назад)\./);
      ck(m, "формат prompt: " + inst.prompt);
      var n = Number(m[1]);
      if (m[2] === "вперёд") {
        ck(n >= 1 && n <= 19, "n вне 1..19 для +1: " + n);
        ckEq(answerNum(inst), n + 1, "n + 1");
      } else {
        ck(n >= 2 && n <= 20, "n вне 2..20 для −1: " + n);
        ckEq(answerNum(inst), n - 1, "n − 1");
      }
    },
    "a-14": function (ex, inst) {
      var m = inst.prompt.match(/^(\d+), (\d+)… Что после (\d+)\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = Number(m[3]);
      ckEq(Number(m[2]), n, "второе число");
      ckEq(Number(m[1]), n - 1, "первое число");
      ck(n >= 9 && n <= 89 && n % 10 === 9, "n не вида ...9 в 9..89: " + n);
      ckEq(answerNum(inst), n + 1, "n + 1");
      ck((n + 1) % 10 === 0, "ответ не круглый");
    },
    "a-15": function (ex, inst) {
      ckEq(inst.slots.length, 3, "3 слота");
      var n = inst.slots[1].fixed;
      ck(n >= 2 && n <= 99, "n вне 2..99: " + n);
      var vals = slotValues(inst);
      ckEq(vals[0], n - 1, "сосед слева");
      ckEq(vals[2], n + 1, "сосед справа");
      ckEq(expectedList(inst).length, 2, "2 пустых слота");
    },
    "a-16": function (ex, inst) {
      ckEq(inst.left.length, 5, "5 пар");
      ckEq(inst.right.length, 5, "5 правых");
      var rightVal = {};
      inst.right.forEach(function (r) { rightVal[r.id] = Number(r.label); });
      var seenP = {}, seenV = {};
      inst.left.forEach(function (l) {
        var m = l.label.match(/^(\d+) (десяток|десятка|десятков)$/);
        ck(m, "формат левой карточки: " + l.label);
        var p = Number(m[1]);
        ck(p >= 1 && p <= 10 && !seenP[p], "p вне 1..10 или повтор: " + p);
        seenP[p] = true;
        var v = rightVal[inst.pairs[l.id]];
        ck(v !== undefined && !seenV[v], "правая сторона пары отсутствует или повторяется");
        seenV[v] = true;
        ckEq(v, 10 * p, "десятки → круглое число");
      });
    },
    "a-17": function (ex, inst) {
      var m = inst.prompt.match(/Какое число больше: (\d+) или (\d+)\?/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = Number(m[1]), b = Number(m[2]);
      ck(a >= 1 && a <= 100 && b >= 1 && b <= 100, "числа вне 1..100");
      ck(a !== b && Math.abs(a - b) >= 2, "пара a,b: " + a + ", " + b);
      ckEq(answerNum(inst), Math.max(a, b), "ответ не большее число");
      ckEq(inst.options.length, 4, "4 варианта");
      inst.options.forEach(function (o) {
        var v = Number(o.label);
        ck(v >= 1 && v <= 100, "вариант вне 1..100: " + v);
      });
    },
    "a-18": function (ex, inst) {
      var d = inst.visual.data;
      var groups = d.groups;
      var m = groups.length;
      ck(m >= 5 && m <= 7, "m вне 5..7: " + m);
      ckEq(d.columns, m, "columns = m (один ряд)");
      var target = -1;
      groups.forEach(function (g, i) {
        ckEq(g.count, 1, "в группе 1 утёнок");
        ckEq(g.icon, "duckling", "иконка утёнка: " + g.icon);
        ck(g.label === undefined, "подпись не должна выдавать позицию: " + g.label);
        if (g.tone === "green") {
          ck(target === -1, "зелёных утят больше одного");
          target = i;
        } else {
          ck(g.tone === undefined, "лишний tone у группы " + (i + 1) + ": " + g.tone);
        }
      });
      ck(target >= 0, "нет зелёного утёнка");
      ckEq(answerNum(inst), target + 1, "номер зелёного");
    },
    "a-19": function (ex, inst) {
      var m2 = inst.prompt.match(/Он (\S+) с конца\./);
      ck(m2, "формат prompt: " + inst.prompt);
      var map = { "второй": 2, "третий": 3, "четвёртый": 4, "пятый": 5, "шестой": 6, "седьмой": 7 };
      var k = map[m2[1]];
      ck(k, "незнакомое слово: " + m2[1]);
      var d = inst.visual.data;
      var groups = d.groups;
      var m = groups.length;
      ck(m >= 5 && m <= 8, "m вне 5..8: " + m);
      ckEq(d.columns, m, "columns = m (один ряд)");
      ck(k >= 2 && k <= m - 1, "k вне 2..m−1: " + k + " при m=" + m);
      var target = -1;
      groups.forEach(function (g, i) {
        ckEq(g.count, 1, "в группе 1 заяц");
        ck(g.label === undefined, "подпись не должна выдавать позицию: " + g.label);
        ck(g.tone === undefined, "лишний tone у группы " + (i + 1) + ": " + g.tone);
        if (g.icon === "hare_hat") {
          ck(target === -1, "зайцев в шапке больше одного");
          target = i;
        } else {
          ckEq(g.icon, "hare", "иконка зайца: " + g.icon);
        }
      });
      ck(target >= 0, "нет зайца в шапке");
      ckEq(target + 1, m - k + 1, "позиция с начала");
      ckEq(answerNum(inst), m - k + 1, "ответ");
    },
    "a-20": function (ex, inst) {
      var m = inst.prompt.match(/Перед (\d+) кто и после (\d+) кто\?/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = Number(m[1]);
      ckEq(Number(m[2]), n, "числа в prompt");
      ck(n >= 10 && n <= 90 && n % 10 === 0, "круглое вне 10..90: " + n);
      ckEq(inst.slots.length, 3, "3 слота");
      ckEq(inst.slots[1].fixed, n, "центр — круглое");
      ckEq(slotValues(inst)[0], n - 1, "слева");
      ckEq(slotValues(inst)[2], n + 1, "справа");
    },
    "a-21": function (ex, inst) {
      var m = inst.prompt.match(/^(\d+), (\d+), … (\d+)\. Какие числа пропущены\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var s = Number(m[1]);
      ckEq(Number(m[2]), s + 1, "s + 1");
      ckEq(Number(m[3]), s + 4, "s + 4");
      ck(s >= 8 && s <= 88 && s % 10 === 8, "s вне {8..88}: " + s);
      rowArithmetic(inst, s, 1, 5, 2, 2, 3);
      var exp21 = expectedList(inst);
      ckEq(exp21[0], s + 2, "пропуск s + 2");
      ckEq(exp21[1], s + 3, "пропуск s + 3");
      ck((s + 2) % 10 === 0, "пропуск не круглый");
    },
    "a-22": function (ex, inst) {
      var vals = slotValues(inst);
      ckEq(vals.length, 10, "10 слотов");
      for (var i = 0; i < 10; i++) ckEq(vals[i], 2 * (i + 1), "шаг 2");
      var exp = expectedList(inst);
      ckEq(exp.length, 3, "3 пропуска");
      exp.forEach(function (v) { ck(v >= 4 && v <= 20 && v % 2 === 0, "пропуск не чётный из 4..20: " + v); });
      ckEq(inst.slots[0].fixed, 2, "первый слот не пустой");
    },
    "a-23": function (ex, inst) { verifyA23Arith(inst); },
    "a-24": function (ex, inst) {
      var m = inst.prompt.match(/^Какая карточка лишняя: ([\d, ]+)\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var row = m[1].split(",").map(function (t) { return Number(t.trim()); });
      ckEq(row.length, 6, "6 карточек");
      var sFound = null;
      for (var idx = 0; idx < row.length; idx++) {
        var s = row[idx];
        if (s % 10 !== 0 || s < 10 || s > 90) continue;
        var matched = 0;
        for (var j = 0; j < row.length; j++) if (row[j] >= s && row[j] <= s + 5) matched++;
        if (matched === 5) { sFound = s; break; }
      }
      ck(sFound !== null, "ряд не распознан: " + row.join(", "));
      var alien = null;
      for (var q = 0; q < row.length; q++) if (row[q] < sFound || row[q] > sFound + 5) alien = row[q];
      ck(alien !== null, "нет лишней карточки");
      ckEq(alien, sFound <= 80 ? sFound + 12 : sFound - 8, "лишняя карточка");
      ckEq(row[2], alien, "лишняя должна быть на 3-м месте");
      ckEq(answerNum(inst), alien, "ответ");
    },
    "a-25": function (ex, inst) { verifyA25Arith(inst); }
  };

  var VERIFY_B = {
    "b-01": function (ex, inst) {
      var m = inst.prompt.match(/^На одной грядке (\d+) [а-яё]+, на другой (\d+)\. Сколько всего\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = Number(m[1]), b = Number(m[2]);
      ck(a >= 2 && a <= 6, "a вне 2..6: " + a);
      ck(b >= 1 && b <= 10 - a, "b вне 1..(10−a): " + b);
      ckEq(answerNum(inst), a + b, "a + b");
      ck(a + b >= 1 && a + b <= 10, "сумма вне 1..10: " + (a + b));
      ckEq(inst.visual.data.left, a, "W2.left");
      ckEq(inst.visual.data.right, b, "W2.right");
      ckEq(inst.visual.data.item, "duckling", "W2.item: утята — duckling");
    },
    "b-02": function (ex, inst) {
      var m = inst.prompt.match(/^У Пирата было (\d+) [а-яё]+, (\d+) он закопал\. Сколько осталось\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = Number(m[1]), b = Number(m[2]);
      ck(a >= 2 && a <= 10, "a вне 2..10: " + a);
      ck(b >= 1 && b <= a - 1, "b вне 1..(a−1): " + b);
      ckEq(answerNum(inst), a - b, "a − b");
      ck(a - b >= 1 && a - b <= 20, "разность вне 1..20: " + (a - b));
    },
    "b-03": function (ex, inst) {
      var m = inst.prompt.match(/^В домике (\d+) (?:цыплёнка|цыплят)\. (\d+) (?:вышел|вышли) погулять\. Сколько осталось в домике\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var mm = inst.prompt.match(/^В домике \d+ (цыплёнка|цыплят)\./);
      ck(mm && (Number(m[1]) <= 4 ? mm[1] === "цыплёнка" : mm[1] === "цыплят"), "согласование «N цыплёнок»: " + inst.prompt);
      var n = Number(m[1]), p = Number(m[2]);
      ck(n >= 3 && n <= 6, "n вне 3..6: " + n);
      ck(p >= 1 && p <= n - 1, "p вне 1..(n−1): " + p);
      ckEq(answerNum(inst), n - p, "n − p");
      ckEq(inst.visual.data.whole, n, "W4.whole");
      ckEq(inst.visual.data.known, p, "W4.known");
    },
    "b-04": function (ex, inst) {
      var m = inst.prompt.match(/^В домике (\d+)\. В одном окошке (\d+)\. Кто в другом\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = Number(m[1]), p = Number(m[2]);
      ck(n >= 7 && n <= 10, "n вне 7..10: " + n);
      ck(p >= 1 && p <= n - 1, "p вне 1..(n−1): " + p);
      ckEq(answerNum(inst), n - p, "n − p");
      ckEq(inst.visual.data.whole, n, "W4.whole");
      ckEq(inst.visual.data.known, p, "W4.known");
    },
    "b-05": function (ex, inst) {
      var m = inst.prompt.match(/^В рамке (\d+) зёрнышек\. Сколько клеточек пустых\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var p = Number(m[1]);
      ck(p >= 1 && p <= 9, "p вне 1..9: " + p);
      ckEq(answerNum(inst), 10 - p, "10 − p");
      ckEq(inst.visual.data.left, p, "W2.left");
    },
    "b-06": function (ex, inst) {
      var m = inst.prompt.match(/^Десять цыплят и ещё (\d+)\. Сколько всего\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var k = Number(m[1]);
      ck(k >= 1 && k <= 9, "k вне 1..9: " + k);
      ckEq(answerNum(inst), 10 + k, "10 + k");
      ckEq(inst.visual.data.left, 10, "W2.left");
      ckEq(inst.visual.data.right, k, "W2.right");
    },
    "b-07": function (ex, inst) {
      var m = inst.prompt.match(/^Было (\d+) яиц, 10 убрали в корзинку\. Сколько осталось\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = Number(m[1]);
      ck(a >= 11 && a <= 20, "a вне 11..20: " + a);
      ckEq(answerNum(inst), a - 10, "a − 10");
      ck(a - 10 >= 1 && a - 10 <= 9, "хвостик вне 1..9: " + (a - 10));
    },
    "b-08": function (ex, inst) {
      var m = inst.prompt.match(/^На ветке (\d+) [а-яё]+\. (?:Прилетела|Прилетели) ещё (\d+)\. Сколько стало\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = Number(m[1]), k = Number(m[2]);
      ck(k >= 1 && k <= 3, "k вне 1..3: " + k);
      ck(a >= 10, "a < 10: " + a);
      ck(a + k <= 20, "сумма > 20: " + (a + k));
      ck(a + k >= 1, "сумма < 0");
      ck((a % 10) + k <= 9, "переход через десяток в b-08: " + a + " + " + k);
      ckEq(answerNum(inst), a + k, "a + k");
    },
    "b-09": function (ex, inst) {
      var m = inst.prompt.match(/^Было (\d+) яблок, упало (\d+)\. Сколько осталось\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = Number(m[1]), k = Number(m[2]);
      ck(k >= 1 && k <= 3, "k вне 1..3: " + k);
      ck(a >= 10 + k && a <= 19, "a вне (10+k)..19: " + a + " при k=" + k);
      ck((a % 10) >= k, "заём из десятка в b-09: " + a + " − " + k);
      ckEq(answerNum(inst), a - k, "a − k");
      ck(a - k >= 10 && a - k <= 20, "разность вне 10..20: " + (a - k));
    },
    "b-10": function (ex, inst) {
      var m = inst.prompt.match(/^(\d+) [а-яё]+ и (\d+)\. Сначала добавь до 10, потом остаток$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = Number(m[1]), b = Number(m[2]);
      ck(a >= 6 && a <= 9, "a вне 6..9: " + a);
      ck(b >= 11 - a && b <= 9, "b вне (11−a)..9: " + b + " при a=" + a);
      ckEq(answerNum(inst), a + b, "a + b");
      ck(a + b >= 11 && a + b <= 18, "сумма вне 11..18: " + (a + b));
    },
    "b-11": function (ex, inst) {
      var m = inst.prompt.match(/^9 \+ (\d+): добери до 10 единичкой, потом прибавь остаток$/);
      ck(m, "формат prompt: " + inst.prompt);
      var b = Number(m[1]);
      ck(b >= 2 && b <= 9, "b вне 2..9: " + b);
      ckEq(answerNum(inst), 9 + b, "9 + b");
      ck(9 + b <= 20, "сумма > 20");
    },
    "b-12": function (ex, inst) {
      var m = inst.prompt.match(/^(\d+) − (\d+): сначала отними до десятка, потом остальное$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = Number(m[1]), b = Number(m[2]), u = a - 10;
      ck(u >= 1 && u <= 8, "u вне 1..8: " + u);
      ck(b >= u + 1 && b <= 9, "b вне (u+1)..9: " + b + " при u=" + u);
      ckEq(answerNum(inst), a - b, "a − b");
      ckEq(answerNum(inst), 10 - (b - u), "a − b = 10 − (b − u)");
      ck(a - b >= 1 && a - b <= 9, "разность вне 1..9: " + (a - b));
    },
    "b-13": function (ex, inst) {
      var m = inst.prompt.match(/^20 − (\d+): два десятка, развяжи один и отними$/);
      ck(m, "формат prompt: " + inst.prompt);
      var b = Number(m[1]);
      ck(b >= 2 && b <= 9, "b вне 2..9: " + b);
      ckEq(answerNum(inst), 20 - b, "20 − b");
      ck(20 - b >= 11 && 20 - b <= 18, "разность вне 11..18: " + (20 - b));
    },
    "b-14": function (ex, inst) {
      var m = inst.prompt.match(/^(\d+) − (\d+): вычти (\d+) из десятка, а потом верни хвостик$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = Number(m[1]), b = Number(m[2]), b2 = Number(m[3]), u = a - 10;
      ckEq(b2, b, "повтор вычитаемого");
      ck(u >= 1 && u <= 8, "u вне 1..8: " + u);
      ck(b >= u + 1 && b <= 9, "b вне (u+1)..9: " + b + " при u=" + u);
      ckEq(answerNum(inst), a - b, "a − b");
      ckEq(answerNum(inst), (10 - b) + u, "(10 − b) + u");
    },
    "b-15": function (ex, inst) {
      var m = inst.prompt.match(/^На двух тарелках по (\d+) [а-яё]+\. Сколько всего\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = Number(m[1]);
      ck(a >= 2 && a <= 9, "a вне 2..9: " + a);
      ckEq(answerNum(inst), 2 * a, "2a");
      ck(2 * a >= 4 && 2 * a <= 18, "удвоение вне 4..18: " + (2 * a));
      ckEq(inst.visual.data.left, a, "W2.left");
      ckEq(inst.visual.data.right, a, "W2.right");
    },
    "b-16": function (ex, inst) {
      var m = inst.prompt.match(/^(\d+) [а-яё]+ на две тарелки поровну\. Сколько на каждой\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var n = Number(m[1]);
      ck([4, 6, 8, 10, 12, 14, 16, 18].indexOf(n) !== -1, "n не чётное из 4..18: " + n);
      ckEq(answerNum(inst), n / 2, "n / 2");
      ck(n % 2 === 0, "n не чётное");
      // ревью Kimi №4: общая куча и две пустые тарелки, ответ не выдан
      var d = inst.visual.data;
      ckEq(d.columns, 3, "columns = 3");
      ckEq(d.groups.length, 3, "3 группы: куча и две тарелки");
      ckEq(d.groups[0].count, n, "в куче n яблок");
      ckEq(d.groups[0].icon, "apple", "иконка кучи");
      ckEq(d.groups[0].label, "всего", "подпись кучи");
      ckEq(d.groups[1].count, 0, "тарелка 1 пустая");
      ckEq(d.groups[1].icon, "plate", "иконка тарелки 1");
      ckEq(d.groups[1].label, "тарелка 1", "подпись тарелки 1");
      ckEq(d.groups[2].count, 0, "тарелка 2 пустая");
      ckEq(d.groups[2].icon, "plate", "иконка тарелки 2");
      ckEq(d.groups[2].label, "тарелка 2", "подпись тарелки 2");
    },
    "b-17": function (ex, inst) {
      var m = inst.prompt.match(/^(.+) и (.+): одинаково или где-то больше\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var le = m[1], re = m[2];
      var table = [
        { le: "6 + 7", re: "8 + 5", lv: 13, rv: 13 },
        { le: "13 − 4", re: "12 − 3", lv: 9, rv: 9 },
        { le: "9 + 4", re: "7 + 7", lv: 13, rv: 14 },
        { le: "5 + 6", re: "12 − 1", lv: 11, rv: 11 },
        { le: "8 + 9", re: "9 + 9", lv: 17, rv: 18 },
        { le: "15 − 6", re: "7 + 2", lv: 9, rv: 9 },
        { le: "6 + 6", re: "9 + 4", lv: 12, rv: 13 }
      ];
      var pair = null;
      table.forEach(function (p) { if (p.le === le && p.re === re) pair = p; });
      ck(pair, "пара не из фиксированной таблицы R2: " + le + " / " + re);
      var expected = pair.lv > pair.rv ? le + " больше" : (pair.rv > pair.lv ? re + " больше" : "одинаково");
      ckEq(inst.options.length, 3, "3 исхода сравнения");
      ckEq(answerLabel(inst), expected, "ответ сравнения");
      // арифметика выражений
      function exprVal(expr) {
        var p = expr.split(/\s*[+−]\s*/);
        var x = Number(p[0]), y = Number(p[1]);
        return expr.indexOf("+") !== -1 ? x + y : x - y;
      }
      ckEq(exprVal(le), pair.lv, "значение левого выражения");
      ckEq(exprVal(re), pair.rv, "значение правого выражения");
    },
    "b-18": function (ex, inst) {
      var m1 = inst.prompt.match(/^(\d+) \+ \? = (\d+)\. Кто спрятался в окошке\?$/);
      var m2 = inst.prompt.match(/^\? \+ (\d+) = (\d+)\. Кто спрятался в окошке\?$/);
      ck(m1 || m2, "формат prompt: " + inst.prompt);
      var s = Number(m1 ? m1[2] : m2[2]);
      var known = Number(m1 ? m1[1] : m2[1]);
      var c = s - known;
      ck(s >= 11 && s <= 18, "s вне 11..18: " + s);
      if (m1) {
        ck(known >= 5 && known <= 9, "a вне 5..9: " + known);
        ck(c >= 2 && c <= 9, "p вне 2..9: " + c);
      } else {
        ck(known >= 2 && known <= 9, "p вне 2..9: " + known);
        ck(c >= 5 && c <= 9, "a вне 5..9: " + c);
      }
      ckEq(answerNum(inst), c, "s − known");
      ckEq(inst.visual.data.whole, s, "W4.whole");
      ckEq(inst.visual.data.known, known, "W4.known");
    },
    "b-19": function (ex, inst) {
      var m = inst.prompt.match(/^\? − (\d+) = (\d+)\. Какое число было\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var b = Number(m[1]), c = Number(m[2]);
      ck(b >= 2 && b <= 9, "b вне 2..9: " + b);
      ck(c >= 2 && c <= 9, "c вне 2..9: " + c);
      ckEq(answerNum(inst), b + c, "b + c");
      ck(b + c >= 1 && b + c <= 20, "целое вне 1..20: " + (b + c));
    },
    "b-20": function (ex, inst) {
      verifyChainArith(inst, 3, 1, 9);
      ck(inst.prompt.indexOf(". Считай по шагам") !== -1, "формулировка b-20: " + inst.prompt);
    },
    "b-21": function (ex, inst) {
      var chain = verifyChainArith(inst, 4, 3, 19);
      ck(inst.prompt.indexOf(". Шагай по дорожке!") !== -1, "формулировка b-21: " + inst.prompt);
      ckEq(inst.slots.length, 5, "5 чисел цепочки (старт + 4 остановки)");
      ckEq(chain.length, 5, "чисел в разобранной цепочке");
    },
    "b-22": function (ex, inst) {
      var m = inst.prompt.match(/^На пруду плавали (\d+) уток, приплыли ещё (\d+)\. Сколько стало\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = Number(m[1]), b = Number(m[2]);
      ck(a >= 6 && a <= 9, "a вне 6..9: " + a);
      ck(b >= 11 - a && b <= 9, "b вне (11−a)..9: " + b + " при a=" + a);
      ckEq(answerNum(inst), a + b, "a + b");
      ck(a + b >= 11 && a + b <= 18, "сумма вне 11..18: " + (a + b));
      ckEq(inst.visual.data.item, "duckling", "W2.item: утки — duckling");
    },
    "b-23": function (ex, inst) {
      var m = inst.prompt.match(/^В лукошке (\d+) яиц, (\d+) переложили в корзинку\. Сколько осталось\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = Number(m[1]), b = Number(m[2]), u = a - 10;
      ck(u >= 1 && u <= 6, "u вне 1..6: " + u);
      ck(b >= u + 1 && b <= 9, "b вне (u+1)..9: " + b + " при u=" + u);
      ckEq(answerNum(inst), a - b, "a − b");
      ck(a - b >= 1 && a - b <= 9, "разность вне 1..9: " + (a - b));
    },
    "b-24": function (ex, inst) {
      var m = inst.prompt.match(/^(\d+) \+ (\d+) \+ (\d+)\. Сложи три кучки$/);
      ck(m, "формат prompt: " + inst.prompt);
      var a = Number(m[1]), b = Number(m[2]), c = Number(m[3]);
      ck(a >= 1 && a <= 8 && b >= 1 && b <= 8 && c >= 1 && c <= 8, "слагаемые вне 1..8: " + a + "," + b + "," + c);
      ckEq(answerNum(inst), a + b + c, "a + b + c");
      ck(a + b + c <= 20, "сумма > 20: " + (a + b + c));
    },
    "b-25": function (ex, inst) {
      var m = inst.prompt.match(/^Что тяжелее: (.+) или (.+)\?$/);
      ck(m, "формат prompt: " + inst.prompt);
      var le = m[1], re = m[2];
      var table = [
        { le: "7 + 5", re: "14 − 3", lv: 12, rv: 11 },
        { le: "6 + 8", re: "9 + 5", lv: 14, rv: 14 },
        { le: "8 + 6", re: "15 − 8", lv: 14, rv: 7 },
        { le: "9 + 6", re: "13 − 2", lv: 15, rv: 11 },
        { le: "7 + 8", re: "9 + 7", lv: 15, rv: 16 },
        { le: "6 + 7", re: "14 − 1", lv: 13, rv: 13 }
      ];
      var pair = null;
      table.forEach(function (p) { if (p.le === le && p.re === re) pair = p; });
      ck(pair, "пара не из фиксированной таблицы R2: " + le + " / " + re);
      var expected = pair.lv > pair.rv ? le : (pair.rv > pair.lv ? re : "одинаково");
      ckEq(inst.options.length, 3, "3 исхода сравнения");
      ckEq(answerLabel(inst), expected, "ответ сравнения");
      function exprVal(expr) {
        var p = expr.split(/\s*[+−]\s*/);
        var x = Number(p[0]), y = Number(p[1]);
        return expr.indexOf("+") !== -1 ? x + y : x - y;
      }
      ckEq(exprVal(le), pair.lv, "значение левого выражения");
      ckEq(exprVal(re), pair.rv, "значение правого выражения");
      ck(pair.lv >= 1 && pair.lv <= 20 && pair.rv >= 1 && pair.rv <= 20, "значения вне 1..20");
    }
  };

  // ============================================================
  // 1. Разделы
  // ============================================================
  reg("Контент: 9 разделов — id, буквы, призы, зоны, доступность, getSection", function () {
    var sections = C.sections;
    assert(Array.isArray(sections), "F.Content.sections не массив");
    eq(sections.length, 9, "число разделов");
    var expected = [
      { id: "n1", letter: "а", prizeName: "Петушок-флюгер «Ветерок»", zone: "coop", zones: ["coop", "field"], available: true },
      { id: "n2", letter: "б", prizeName: "Самовар с баранками", zone: "home", zones: ["pond"], available: true },
      { id: "n3", letter: "в", prizeName: "Скворечник-теремок", zone: "field", zones: ["ambarn", "cowshed"], available: true },
      { id: "b", letter: "г", prizeName: "Лодочка-фонарщик «Светлячок»", zone: "pond", zones: ["tractor"], available: true },
      { id: "a", letter: "д", prizeName: "Золотая подкова «Умница»", zone: "stable", zones: ["stable", "doghouse"], available: true },
      { id: "c", letter: "е", prizeName: "Гармонь-трёхрядка", zone: "home", zones: ["garden"], available: true },
      { id: "d", letter: "ж", prizeName: "Яблоня-сотня", zone: "garden", zones: ["apiary"], available: true },
      { id: "e", letter: "з", prizeName: "Воздушный шар «Герасим и Пират»", zone: "home", zones: [], available: true },
      { id: "f", letter: "и", prizeName: "Пряничный домик", zone: "home", zones: [], available: true }
    ];
    var prizeIds = {};
    for (var i = 0; i < expected.length; i++) {
      var exp = expected[i];
      var sec = sections[i];
      eq(sec.id, exp.id, "id раздела " + i);
      eq(sec.letter, exp.letter, "буква раздела " + exp.id);
      checkStr(sec.title, "title раздела " + exp.id);
      checkStr(sec.subtitle, "subtitle раздела " + exp.id);
      eq(sec.levelsCount, 25, "levelsCount раздела " + exp.id);
      eq(sec.available, exp.available, "available раздела " + exp.id);
      if (exp.id === "f") { eq(sec.alwaysAvailable, true, "f.alwaysAvailable"); assert(sec.subtitle.indexOf("открытых разделов") !== -1, "подзаголовок f"); }
      else assert(!sec.alwaysAvailable, "alwaysAvailable только у f: " + exp.id);
      assert(Array.isArray(sec.opensZones), "opensZones раздела " + exp.id);
      eq(JSON.stringify(sec.opensZones), JSON.stringify(exp.zones), "opensZones раздела " + exp.id);
      assert(sec.prize && typeof sec.prize === "object", "prize раздела " + exp.id);
      checkStr(sec.prize.id, "prize.id раздела " + exp.id);
      eq(sec.prize.name, exp.prizeName, "название приза раздела " + exp.id);
      eq(sec.prize.zone, exp.zone, "zone приза раздела " + exp.id);
      assert(!prizeIds[sec.prize.id], "повтор prize.id " + sec.prize.id);
      prizeIds[sec.prize.id] = true;
    }
    assert(typeof C.getSection === "function", "нет F.Content.getSection");
    for (i = 0; i < sections.length; i++) {
      assert(C.getSection(sections[i].id) === sections[i], "getSection(" + sections[i].id + ")");
    }
    eq(C.getSection("z"), null, "getSection неизвестного id");
    eq(C.getSection(""), null, "getSection пустого id");
  });

  // ============================================================
  // 2. Реестр упражнений
  // ============================================================
  reg("Контент: 50 упражнений — id a-01…b-25, нумерация, поля, уровни и режимы по R2", function () {
    var exs = C.abExercises || [];
    eq(exs.length, 50, "всего упражнений");
    var byId = C.abById || {};
    var expectedIds = [];
    ["a", "b"].forEach(function (sec) {
      for (var n = 1; n <= 25; n++) expectedIds.push(sec + "-" + (n < 10 ? "0" + n : String(n)));
    });
    var idsSeen = {};
    var i;
    for (i = 0; i < exs.length; i++) {
      var ex = exs[i];
      eq(ex.id, expectedIds[i], "порядок и уникальность id");
      assert(!idsSeen[ex.id], "повтор id " + ex.id);
      idsSeen[ex.id] = true;
      assert(byId[ex.id] === ex, "abById не ссылается на " + ex.id);
      var parts = ex.id.split("-");
      eq(ex.section, parts[0], ex.id + ": section");
      eq(ex.number, parseInt(parts[1], 10), ex.id + ": number");
      assert(ex.number >= 1 && ex.number <= 25, ex.id + ": номер вне 1..25");
      checkInt(ex.level, ex.id + ": level");
      assert(ex.level >= 1 && ex.level <= 5, ex.id + ": level вне 1..5");
      checkStr(ex.title, ex.id + ": title");
      checkStr(ex.subtopic, ex.id + ": subtopic");
      assert(["choice", "sequence", "pairs"].indexOf(ex.mode) !== -1, ex.id + ": mode " + ex.mode);
      assert(["A", "B", "C", "D"].indexOf(ex.engine) !== -1, ex.id + ": engine " + ex.engine);
      assert(["choice", "bubbles", "road", "train", "bridge", "garden", "feeding", "pairs"].indexOf(ex.skin) !== -1, ex.id + ": skin " + ex.skin);
      assert(ex.widget === null || ["W1", "W2", "W3", "W4", "W5", "W6"].indexOf(ex.widget) !== -1, ex.id + ": widget " + ex.widget);
      eq(typeof ex.generate, "function", ex.id + ": generate не функция");
      if (ex.mode === "choice") {
        assert(["choice", "bubbles", "road", "garden", "feeding"].indexOf(ex.skin) !== -1, ex.id + ": скин не для режима choice");
        assert(["A", "B", "D"].indexOf(ex.engine) !== -1, ex.id + ": engine не для режима choice");
      } else if (ex.mode === "sequence") {
        assert(["train", "road", "bridge"].indexOf(ex.skin) !== -1, ex.id + ": скин не для режима sequence");
        eq(ex.engine, "C", ex.id + ": engine режима sequence");
      } else if (ex.mode === "pairs") {
        eq(ex.skin, "pairs", ex.id + ": скин режима pairs");
        eq(ex.engine, "A", ex.id + ": engine режима pairs");
      }
    }
    eq(Object.keys(byId).length, 50, "abById: 50 ключей");
    // стратегии только у b-12 и b-14
    eq(byId["b-12"].strategy, "subtract_parts", "b-12.strategy");
    eq(byId["b-14"].strategy, "subtract_from_ten", "b-14.strategy");
    for (i = 0; i < exs.length; i++) {
      if (exs[i].id !== "b-12" && exs[i].id !== "b-14") {
        assert(exs[i].strategy === undefined || exs[i].strategy === null, exs[i].id + ": лишний strategy");
      }
    }
    // уровни по R2 (п. 2.3)
    var histA = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    var histB = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (i = 0; i < exs.length; i++) {
      if (exs[i].section === "a") histA[exs[i].level]++;
      else histB[exs[i].level]++;
    }
    eq(JSON.stringify(histA), JSON.stringify({ 1: 4, 2: 10, 3: 8, 4: 2, 5: 1 }), "уровни раздела а по R2");
    eq(JSON.stringify(histB), JSON.stringify({ 1: 4, 2: 6, 3: 11, 4: 3, 5: 1 }), "уровни раздела б по R2");
    // режимы по R2 и решению оркестратора
    var seqIds = ["a-03", "a-05", "a-08", "a-09", "a-10", "a-11", "a-12", "a-15", "a-20", "a-21", "a-22", "a-23", "a-25", "b-20", "b-21"];
    var pairIds = ["a-07", "a-16"];
    for (i = 0; i < exs.length; i++) {
      var id = exs[i].id;
      var want = pairIds.indexOf(id) !== -1 ? "pairs" : (seqIds.indexOf(id) !== -1 ? "sequence" : "choice");
      eq(exs[i].mode, want, id + ": режим по R2");
    }
    // ключевые названия из R2
    eq(byId["a-01"].title, "Цыплята в рамке");
    eq(byId["a-23"].title, "Цепочка плюс-минус");
    eq(byId["a-25"].title, "Качели у сотни");
    eq(byId["b-12"].title, "Разложи и вычти");
    eq(byId["b-14"].title, "Забери из десятка");
    eq(byId["b-20"].title, "Цепочка из трёх");
    eq(byId["b-21"].title, "Дорожка из четырёх");
  });

  // ============================================================
  // 3. Главный прогон 50 × 200
  // ============================================================
  reg("Контент: 50×200 генераций — поля, prompt ≤12 слов, виджеты W1–W6, режимы, один верный ответ", function () {
    var exs = C.abExercises || [];
    var errors = [];
    var seenPos = {};
    function note(id, seed, msg) {
      if (errors.length < 25) errors.push(id + " (seed " + seed + "): " + msg);
    }
    var total = 0;
    for (var ei = 0; ei < exs.length; ei++) {
      var ex = exs[ei];
      for (var s = 1; s <= SEEDS; s++) {
        var inst;
        total++;
        try {
          inst = ex.generate(makeRng(seedFor(ei, s)));
        } catch (e) {
          note(ex.id, s, "generate бросил: " + (e && e.message ? e.message : String(e)));
          continue;
        }
        try {
          validateInstance(ex, inst);
          if (inst.mode === "choice") {
            if (!seenPos[ex.id]) seenPos[ex.id] = {};
            for (var p = 0; p < inst.options.length; p++) {
              if (inst.options[p].id === inst.answerId) {
                seenPos[ex.id][p] = (seenPos[ex.id][p] || 0) + 1;
              }
            }
          }
        } catch (e2) {
          note(ex.id, s, e2 && e2.message ? e2.message : String(e2));
        }
      }
    }
    eq(total, 10000, "число прогонов");
    for (var k = 0; k < exs.length; k++) {
      var ex2 = exs[k];
      if (ex2.mode !== "choice" || !seenPos[ex2.id]) continue;
      var wantPos = expectedOptionCount(ex2);
      for (var pos = 0; pos < wantPos; pos++) {
        if (!seenPos[ex2.id][pos]) {
          note(ex2.id, 0, "верный ответ ни разу не встал на позицию " + (pos + 1) + " из " + wantPos);
        }
      }
    }
    if (errors.length) throw new Error("Нарушений: " + errors.join(" | "));
  });

  // ============================================================
  // 4. Арифметика раздела а
  // ============================================================
  reg("Контент: независимая арифметика а (25×200) — шаблоны, ряды, пропуски сходятся", function () {
    var exs = (C.abExercises || []).filter(function (ex) { return ex.section === "a"; });
    eq(exs.length, 25, "в разделе а 25 упражнений");
    var errors = [];
    for (var ei = 0; ei < exs.length; ei++) {
      var ex = exs[ei];
      var fn = VERIFY_A[ex.id];
      if (!fn) { errors.push(ex.id + ": нет проверяющего"); continue; }
      for (var s = 1; s <= SEEDS; s++) {
        var inst;
        try {
          inst = ex.generate(makeRng(seedFor(ei + 1000, s)));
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
    eq(Object.keys(VERIFY_A).length, 25, "проверяющих для раздела а");
    if (errors.length) throw new Error("Нарушений: " + errors.join(" | "));
  });

  // ============================================================
  // 5. Арифметика раздела б
  // ============================================================
  reg("Контент: независимая арифметика б (25×200) — всё в 0..20, ответ 1..20, без отрицательных и деления", function () {
    var exs = (C.abExercises || []).filter(function (ex) { return ex.section === "b"; });
    eq(exs.length, 25, "в разделе б 25 упражнений");
    var errors = [];
    for (var ei = 0; ei < exs.length; ei++) {
      var ex = exs[ei];
      var fn = VERIFY_B[ex.id];
      if (!fn) { errors.push(ex.id + ": нет проверяющего"); continue; }
      for (var s = 1; s <= SEEDS; s++) {
        var inst;
        try {
          inst = ex.generate(makeRng(seedFor(ei + 2000, s)));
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
    eq(Object.keys(VERIFY_B).length, 25, "проверяющих для раздела б");
    if (errors.length) throw new Error("Нарушений: " + errors.join(" | "));
  });

  // ============================================================
  // 6. b-12 / b-14 — стратегии
  // ============================================================
  reg("Контент: b-12 и b-14 — стратегии subtract_parts и subtract_from_ten, разные подсказки и опоры", function () {
    var e12 = (C.abById || {})["b-12"];
    var e14 = (C.abById || {})["b-14"];
    assert(e12 && e14, "нет b-12 или b-14");
    eq(e12.strategy, "subtract_parts", "b-12.strategy");
    eq(e14.strategy, "subtract_from_ten", "b-14.strategy");
    eq(e12.mode, "choice", "b-12.mode");
    eq(e14.mode, "choice", "b-14.mode");
    var seenA12 = {}, seenA14 = {};
    for (var s = 1; s <= SEEDS; s++) {
      var i12 = e12.generate(makeRng(seedFor(12, s)));
      var i14 = e14.generate(makeRng(seedFor(14, s)));
      eq(i12.strategy, "subtract_parts", "инстанс b-12.strategy");
      eq(i14.strategy, "subtract_from_ten", "инстанс b-14.strategy");
      // b-12: вычитание по частям
      var m12 = i12.prompt.match(/^(\d+) − (\d+): сначала отними до десятка, потом остальное$/);
      ck(m12, "b-12: формат prompt: " + i12.prompt);
      var a12 = Number(m12[1]), b12 = Number(m12[2]), u12 = a12 - 10;
      ck(u12 >= 1 && u12 <= 8, "b-12: u вне 1..8: " + u12);
      ck(b12 >= u12 + 1 && b12 <= 9, "b-12: b вне (u+1)..9: " + b12 + " при u=" + u12);
      ckEq(answerNum(i12), a12 - b12, "b-12: ответ a − b");
      ckEq(answerNum(i12), 10 - (b12 - u12), "b-12: ответ = (a − u) − (b − u)");
      seenA12[a12] = true;
      ck(/до десятка/.test(i12.hint.after2), "b-12: after2 не про вычитание до десятка: " + i12.hint.after2);
      ck(i12.hint.steps.indexOf(a12 + " − " + u12 + " = 10.") !== -1, "b-12: нет шага «" + a12 + " − " + u12 + " = 10.»");
      ck(i12.hint.steps.indexOf("10 − " + (b12 - u12) + " = " + (a12 - b12) + ".") !== -1, "b-12: нет шага «10 − остаток»");
      ck(i12.hint.steps.indexOf(b12 + " — это " + u12 + " и " + (b12 - u12) + ".") !== -1, "b-12: нет разложения вычитаемого");
      ck(i12.hint.steps.length === 3, "b-12: 3 шага");
      ck(i12.visual && i12.visual.widget === "W1", "b-12: опора W1");
      ck(i12.visual.data.markers.indexOf(a12) !== -1 && i12.visual.data.markers.indexOf(10) !== -1, "b-12: W1 без меток a и 10");
      // b-14: вычитание из десятка
      var m14 = i14.prompt.match(/^(\d+) − (\d+): вычти (\d+) из десятка, а потом верни хвостик$/);
      ck(m14, "b-14: формат prompt: " + i14.prompt);
      var a14 = Number(m14[1]), b14 = Number(m14[2]), u14 = a14 - 10;
      ckEq(Number(m14[3]), b14, "b-14: число в формулировке");
      ck(u14 >= 1 && u14 <= 8, "b-14: u вне 1..8: " + u14);
      ck(b14 >= u14 + 1 && b14 <= 9, "b-14: b вне (u+1)..9: " + b14 + " при u=" + u14);
      ckEq(answerNum(i14), a14 - b14, "b-14: ответ a − b");
      ckEq(answerNum(i14), (10 - b14) + u14, "b-14: ответ = (10 − b) + u");
      seenA14[a14] = true;
      ck(/из десятка/.test(i14.hint.after2) && /хвостик/.test(i14.hint.after2), "b-14: after2 не про вычитание из десятка с хвостиком: " + i14.hint.after2);
      ck(i14.hint.steps[0] === "10 − " + b14 + " = " + (10 - b14) + ".", "b-14: первый шаг не 10 − b: " + i14.hint.steps[0]);
      ck(i14.hint.steps.indexOf((10 - b14) + " + " + u14 + " = " + (a14 - b14) + ".") !== -1, "b-14: нет шага (10 − b) + u");
      ck(i14.hint.steps.length === 3, "b-14: 3 шага");
      ck(i14.visual && i14.visual.widget === "W3", "b-14: опора W3");
      ckEq(i14.visual.data.count, a14, "b-14: W3.count");
      ckEq(i14.visual.data.crossed.length, b14, "b-14: зачёркнуто b бусин");
      ck(i14.visual.data.highlight.indexOf(1) !== -1 && i14.visual.data.highlight.indexOf(10) !== -1, "b-14: десяток не подсвечен");
      // различаются стратегия, подсказки и опора при одном seed
      ck(i12.hint.after2 !== i14.hint.after2, "after2 совпали у b-12 и b-14");
      ck(i12.hint.steps[0] !== i14.hint.steps[0], "первые шаги совпали у b-12 и b-14");
      ck(i12.visual.widget !== i14.visual.widget, "опоры совпали у b-12 и b-14");
    }
    for (var a = 11; a <= 18; a++) {
      ck(seenA12[a], "b-12: a=" + a + " не встретилось за 200 прогонов");
      ck(seenA14[a], "b-14: a=" + a + " не встретилось за 200 прогонов");
    }
  });

  // ============================================================
  // 7. b-20 / b-21 — цепочки
  // ============================================================
  reg("Контент: b-20 — 3 действия (4 числа), b-21 — 4 действия (5 чисел), переход через 10", function () {
    var e20 = (C.abById || {})["b-20"];
    var e21 = (C.abById || {})["b-21"];
    assert(e20 && e21, "нет b-20 или b-21");
    eq(e20.mode, "sequence", "b-20.mode");
    eq(e21.mode, "sequence", "b-21.mode");
    var bothCrossed = { b20: 0, b21: 0 };
    for (var s = 1; s <= SEEDS; s++) {
      var i20 = e20.generate(makeRng(seedFor(20, s)));
      var c20 = verifyChainArith(i20, 3, 1, 9);
      ck(i20.prompt.indexOf(". Считай по шагам") !== -1, "b-20: формулировка: " + i20.prompt);
      ckEq(i20.slots.length, 4, "b-20: 4 числа (старт + 3 остановки)");
      ckEq(i20.cards.length, 3, "b-20: 3 карточки");
      ckEq(i20.visual.data.highlight[0], c20[c20.length - 1], "b-20: фишка на финише");
      bothCrossed.b20++;
      var i21 = e21.generate(makeRng(seedFor(21, s)));
      var c21 = verifyChainArith(i21, 4, 3, 19);
      ck(i21.prompt.indexOf(". Шагай по дорожке!") !== -1, "b-21: формулировка: " + i21.prompt);
      ckEq(i21.slots.length, 5, "b-21: 5 чисел (старт + 4 остановки)");
      ckEq(i21.cards.length, 4, "b-21: 4 карточки");
      ckEq(i21.visual.data.highlight[0], c21[c21.length - 1], "b-21: фишка на финише");
      bothCrossed.b21++;
    }
    eq(bothCrossed.b20, SEEDS, "прогонов b-20");
    eq(bothCrossed.b21, SEEDS, "прогонов b-21");
  });

  // ============================================================
  // 8. a-25
  // ============================================================
  reg("Контент: a-25 — два пропуска на ряд, числа без дублей, качели у сотни", function () {
    var ex = (C.abById || {})["a-25"];
    assert(ex, "нет a-25");
    eq(ex.mode, "sequence", "a-25.mode");
    eq(ex.level, 4, "a-25.level");
    var sawUp = false, sawDown = false, sawLen4 = false, sawLen5 = false;
    for (var s = 1; s <= SEEDS; s++) {
      var inst = ex.generate(makeRng(seedFor(25, s)));
      verifyA25Arith(inst);
      var vals = slotValues(inst);
      if (vals[0] < vals[vals.length - 1]) sawUp = true; else sawDown = true;
      if (vals.length === 4) sawLen4 = true;
      if (vals.length === 5) sawLen5 = true;
    }
    ck(sawUp && sawDown, "не встретились оба варианта («вверх» и «вниз»)");
    ck(sawLen4 && sawLen5, "не встретились ряды из 4 и из 5 клеток");
  });

  // ============================================================
  // 9. a-23
  // ============================================================
  reg("Контент: a-23 — четыре остановки по шагам, смена направления ровно одна", function () {
    var ex = (C.abById || {})["a-23"];
    assert(ex, "нет a-23");
    eq(ex.mode, "sequence", "a-23.mode");
    eq(ex.level, 5, "a-23.level");
    var starts = {};
    for (var s = 1; s <= SEEDS; s++) {
      var inst = ex.generate(makeRng(seedFor(23, s)));
      verifyA23Arith(inst);
      starts[inst.slots[0].fixed] = true;
    }
    var countStarts = Object.keys(starts).length;
    ck(countStarts >= 5, "стартов слишком мало: " + countStarts);
  });

  // ============================================================
  // 10. A1 — края
  // ============================================================
  reg("Контент: A1 — правило дистракторов, края n = 1 и n = 10", function () {
    var ex = (C.abById || {})["a-01"];
    assert(ex, "нет a-01");
    var seen = {};
    for (var s = 1; s <= 800; s++) {
      var inst = ex.generate(makeRng(seedFor(101, s)));
      var n = inst.visual.data.left;
      seen[n] = true;
      eq(inst.options.length, 4, "n=" + n + ": 4 варианта");
      var expected = [n];
      var list = [n - 1, n + 1, n - 2, n + 2, n - 3, n + 3, n - 4, n + 4];
      for (var i = 0; i < list.length && expected.length < 4; i++) {
        var c = list[i];
        if (c >= 1 && c <= 10 && expected.indexOf(c) === -1) expected.push(c);
      }
      var got = sortedNums(inst.options.map(function (o) { return Number(o.label); }));
      eq(JSON.stringify(got), JSON.stringify(sortedNums(expected)), "n=" + n + ": набор вариантов");
      if (n === 1) eq(JSON.stringify(got), JSON.stringify([1, 2, 3, 4]), "край n=1");
      if (n === 10) eq(JSON.stringify(got), JSON.stringify([7, 8, 9, 10]), "край n=10");
      eq(answerNum(inst), n, "n=" + n + ": верный ответ");
    }
    for (var k = 1; k <= 10; k++) assert(seen[k], "число n=" + k + " не встретилось за 800 прогонов");
  });

  // ============================================================
  // 11. Число вариантов особых карточек
  // ============================================================
  reg("Контент: A1/A2 — 4 варианта, A4 — 3 варианта, B17/B25 — 3 исхода сравнения", function () {
    var byId = C.abById || {};
    for (var s = 1; s <= SEEDS; s++) {
      var i1 = byId["a-01"].generate(makeRng(seedFor(1, s)));
      eq(i1.options.length, 4, "a-01: 4 варианта");
      var i2 = byId["a-02"].generate(makeRng(seedFor(2, s)));
      eq(i2.options.length, 4, "a-02: 4 варианта");
      var d2 = i2.visual.data;
      var n2 = 10 + d2.right;
      var exp2 = sortedNums([n2, n2 - 1, n2 - 10, n2 === 20 ? 18 : n2 + 1]);
      var got2 = sortedNums(i2.options.map(function (o) { return Number(o.label); }));
      eq(JSON.stringify(got2), JSON.stringify(exp2), "a-02: n=" + n2 + " набор вариантов");
      eq(answerNum(i2), n2, "a-02: ответ 10 + u");
      var i4 = byId["a-04"].generate(makeRng(seedFor(4, s)));
      eq(i4.options.length, 3, "a-04: 3 варианта");
      var i17 = byId["b-17"].generate(makeRng(seedFor(17, s)));
      eq(i17.options.length, 3, "b-17: 3 исхода");
      var i25 = byId["b-25"].generate(makeRng(seedFor(25, s)));
      eq(i25.options.length, 3, "b-25: 3 исхода");
    }
    // общий для b-17/b-25 набор исходов: ровно один «одинаково»
    for (s = 1; s <= 50; s++) {
      var j17 = byId["b-17"].generate(makeRng(seedFor(117, s)));
      var eqCount = j17.options.filter(function (o) { return o.label === "одинаково"; }).length;
      eq(eqCount, 1, "b-17: ровно один вариант «одинаково»");
      var j25 = byId["b-25"].generate(makeRng(seedFor(125, s)));
      var eqCount25 = j25.options.filter(function (o) { return o.label === "одинаково"; }).length;
      eq(eqCount25, 1, "b-25: ровно один вариант «одинаково»");
    }
  });

  // ============================================================
  // 12. Детерминированность и разнообразие
  // ============================================================
  reg("Контент: детерминированность generate(rng) от seed и разнообразие вариантов", function () {
    var exs = C.abExercises || [];
    for (var ei = 0; ei < exs.length; ei++) {
      var ex = exs[ei];
      var distinct = {};
      for (var s = 1; s <= 60; s++) {
        var r1 = makeRng(seedFor(ei + 500, s));
        var r2 = makeRng(seedFor(ei + 500, s));
        var a = ex.generate(r1);
        var b = ex.generate(r2);
        eq(JSON.stringify(a), JSON.stringify(b), ex.id + ": seed " + s + " дал разные вопросы");
        distinct[JSON.stringify(a)] = true;
        // остаток rng после generate должен совпадать
        eq(r1(), r2(), ex.id + ": generate потребил разное число чисел rng");
      }
      var nDistinct = Object.keys(distinct).length;
      ck(nDistinct >= 3, ex.id + ": за 60 seed только " + nDistinct + " различных вопросов");
    }
  });

  // ============================================================
  // 13. Кодировка и текст
  // ============================================================
  reg("Контент: кодировка — нет иероглифов и символа замены в текстах 50×20 генераций", function () {
    var CJK = /[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/;
    var exs = C.abExercises || [];
    var meta = JSON.stringify(C.sections) + JSON.stringify(exs.map(function (ex) {
      return { id: ex.id, title: ex.title, subtopic: ex.subtopic };
    }));
    assert(meta.indexOf("\ufffd") === -1, "U+FFFD в метаданных");
    assert(!CJK.test(meta), "CJK в метаданных");
    for (var ei = 0; ei < exs.length; ei++) {
      for (var s = 1; s <= 20; s++) {
        var inst = exs[ei].generate(makeRng(seedFor(ei + 9000, s)));
        var txt = JSON.stringify(inst);
        assert(txt.indexOf("\ufffd") === -1, exs[ei].id + ": U+FFFD в тексте вопроса");
        assert(!CJK.test(txt), exs[ei].id + ": CJK в тексте вопроса");
      }
    }
  });

  // ============================================================
  // 14. Ревью Kimi №2: стартовый highlight не выдаёт правильный ответ
  // ============================================================
  reg("Контент: ревью №2 — стартовый highlight не содержит правильный ответ (choice, W1/W5)", function () {
    var exs = (C.abExercises || []).filter(function (ex) { return ex.mode === "choice"; });
    eq(exs.length, 33, "числовых choice-упражнений (10 в «а» + 25 в «б» минус 2 сравнения)");
    var fixedIds = ["a-04", "a-06", "a-13", "a-14", "b-08", "b-09", "b-12", "b-19"];
    var found = {};
    for (var ei = 0; ei < exs.length; ei++) {
      var ex = exs[ei];
      var isCmp = ex.id === "b-17" || ex.id === "b-25";
      if (isCmp) {
        for (var c = 1; c <= SEEDS; c++) {
          var ic = ex.generate(makeRng(seedFor(ei + 3000, c)));
          ck(ic.visual && ic.visual.widget === "W1", ex.id + ": ожидался W1");
          ckEq(ic.visual.data.highlight.length, 0, ex.id + ": highlight сравнения должен быть пуст");
        }
        continue;
      }
      var sawHighlight = 0;
      for (var s = 1; s <= SEEDS; s++) {
        var inst = ex.generate(makeRng(seedFor(ei + 3000, s)));
        var v = inst.visual;
        var hl = null;
        if (v && v.widget === "W1") hl = v.data.highlight;
        else if (v && v.widget === "W5") {
          hl = v.data.highlight.map(function (h) { return h.row * 10 + h.col + 1; });
        }
        if (!hl) continue;
        var correct = answerNum(inst);
        ck(hl.indexOf(correct) === -1, ex.id + " seed " + s + ": стартовый highlight содержит правильный ответ " + correct);
        if (hl.length) sawHighlight++;
        if (fixedIds.indexOf(ex.id) !== -1) {
          found[ex.id] = true;
          ckEq(v.widget, "W1", ex.id + ": опора W1");
          if (ex.id === "b-12") ck(hl.length === 1 && hl[0] === 10, "b-12: подсвечена граница десятка 10, а не ответ");
          if (ex.id === "a-06") ck(hl.length === 1 && hl[0] === 10, "a-06: подсвечен первый десяток 10");
          if (ex.id === "a-13" || ex.id === "a-14" || ex.id === "b-08" || ex.id === "b-09") {
            ck(hl.length === 1 && v.data.markers.indexOf(hl[0]) !== -1, ex.id + ": подсвечен маркер старта");
          }
          if (ex.id === "b-19") {
            ckEq(hl.length, 1, "b-19: одна подсветка");
            ckEq(hl[0], v.data.markers[1], "b-19: подсвечено известное число");
          }
          if (ex.id === "a-04") ckEq(hl.length, 0, "a-04: пустой highlight");
        }
      }
      if (ex.id === "a-17" || ex.id === "a-24") ckEq(sawHighlight, 0, ex.id + ": highlight должен быть пуст");
    }
    fixedIds.forEach(function (id) { ck(found[id], "не проверено упражнение " + id); });
  });

  // ============================================================
  // 15. Ревью Kimi №3: a-18/a-19 — различаемая фигура без подписи, один ряд
  // ============================================================
  reg("Контент: ревью №3 — a-18/a-19: tone green / hare_hat без label, один ряд columns = m", function () {
    var byId = C.abById || {};
    var e18 = byId["a-18"], e19 = byId["a-19"];
    assert(e18 && e19, "нет a-18 или a-19");
    var pos18 = {}, m18 = {}, pos19 = {}, m19 = {};
    for (var s = 1; s <= SEEDS; s++) {
      var i18 = e18.generate(makeRng(seedFor(618, s)));
      VERIFY_A["a-18"](e18, i18);
      var g18 = i18.visual.data.groups;
      m18[g18.length] = true;
      for (var a = 0; a < g18.length; a++) if (g18[a].tone === "green") pos18[a + 1] = true;
      ck(g18.every(function (g) { return g.label === undefined && g.count === 1 && g.icon === "duckling"; }), "a-18: все утята одинаковые duckling без подписей");
      var greens = g18.filter(function (g) { return g.tone === "green"; });
      ckEq(greens.length, 1, "a-18: ровно один зелёный (tone)");
      ckEq(i18.visual.data.columns, g18.length, "a-18: columns = m");
      // в JSON нет строки «зелёный» как подписи
      ck(JSON.stringify(i18.visual.data).indexOf("label") === -1, "a-18: в группах не должно быть label");

      var i19 = e19.generate(makeRng(seedFor(619, s)));
      VERIFY_A["a-19"](e19, i19);
      var g19 = i19.visual.data.groups;
      m19[g19.length] = true;
      for (var b = 0; b < g19.length; b++) if (g19[b].icon === "hare_hat") pos19[b + 1] = true;
      var hats = g19.filter(function (g) { return g.icon === "hare_hat"; });
      ckEq(hats.length, 1, "a-19: ровно один hare_hat");
      ck(g19.every(function (g) { return g.label === undefined; }), "a-19: в группах не должно быть label");
      ckEq(i19.visual.data.columns, g19.length, "a-19: columns = m");
      ck(JSON.stringify(i19.visual.data).indexOf("label") === -1, "a-19: в группах не должно быть label");
    }
    for (var p = 1; p <= 7; p++) assert(pos18[p], "a-18: позиция " + p + " ни разу не была зелёной");
    // по R2 k = 2..m−1, поэтому позиция с начала p = m − k + 1 лежит в 2..7
    for (var q = 2; q <= 7; q++) assert(pos19[q], "a-19: позиция " + q + " ни разу не была в шапке");
    ck(!pos19[1] && !pos19[8], "a-19: крайние позиции не должны быть целевыми (k = 2..m−1)");
    ck(m18[7], "a-18: не встретилось m=7 (перенос ряда недопустим, columns = m)");
    ck(m19[8], "a-19: не встретилось m=8 (перенос ряда недопустим, columns = m)");
  });

  // ============================================================
  // 16. Ревью Kimi №4: b-16 — общая куча и две пустые тарелки
  // ============================================================
  reg("Контент: ревью №4 — b-16: общая куча и две пустые тарелки, ответ не выдан", function () {
    var ex = (C.abById || {})["b-16"];
    assert(ex, "нет b-16");
    var ns = {};
    for (var s = 1; s <= SEEDS; s++) {
      var inst = ex.generate(makeRng(seedFor(616, s)));
      VERIFY_B["b-16"](ex, inst);
      var d = inst.visual.data;
      ns[d.groups[0].count] = true;
      ck(d.groups[0].count > 0, "в куче должно быть n > 0 яблок");
      ckEq(d.groups[1].count, 0, "первая тарелка пустая");
      ckEq(d.groups[2].count, 0, "вторая тарелка пустая");
      ckEq(d.columns, 3, "columns = 3");
      // ни одна группа не выдаёт n/2
      d.groups.forEach(function (g) { ck(g.count !== inst.visual.data.groups[0].count / 2, "ответ n/2 не должен быть показан группой"); });
    }
    [4, 6, 8, 10, 12, 14, 16, 18].forEach(function (n) { ck(ns[n], "b-16: n=" + n + " не встретилось"); });
  });

  // ============================================================
  // 17. Ревью Kimi №5: W1.direction на обратном счёте
  // ============================================================
  reg("Контент: ревью №5 — W1.direction: «back» на обратном счёте, «forward»/нет на прямом", function () {
    var byId = C.abById || {};
    var backIds = ["a-08", "a-09", "a-10", "a-11", "a-12"];
    for (var bi = 0; bi < backIds.length; bi++) {
      var ex = byId[backIds[bi]];
      ck(ex, "нет " + backIds[bi]);
      for (var s = 1; s <= SEEDS; s++) {
        var inst = ex.generate(makeRng(seedFor(400 + bi, s)));
        ckEq(inst.visual.widget, "W1", backIds[bi] + ": опора W1");
        ckEq(inst.visual.data.direction, "back", backIds[bi] + ": direction");
      }
    }
    var ex25 = byId["a-25"];
    ck(ex25, "нет a-25");
    var sawUp = false, sawDown = false;
    for (var s2 = 1; s2 <= SEEDS; s2++) {
      var i25 = ex25.generate(makeRng(seedFor(425, s2)));
      var vals = slotValues(i25);
      var down = vals[0] > vals[vals.length - 1];
      if (down) {
        sawDown = true;
        ckEq(i25.visual.data.direction, "back", "a-25 «вниз»: direction");
      } else {
        sawUp = true;
        ck(i25.visual.data.direction === "forward" || i25.visual.data.direction === undefined, "a-25 «вверх»: direction не back");
      }
    }
    ck(sawUp && sawDown, "a-25: нужны оба варианта («вверх» и «вниз»)");
    // все остальные W1 — только forward или без поля
    var exs = C.abExercises || [];
    var backSet = backIds.concat(["a-25"]);
    for (var ei = 0; ei < exs.length; ei++) {
      var ex2 = exs[ei];
      if (backSet.indexOf(ex2.id) !== -1) continue;
      for (var s3 = 1; s3 <= 60; s3++) {
        var inst2 = ex2.generate(makeRng(seedFor(ei + 600, s3)));
        if (inst2.visual && inst2.visual.widget === "W1") {
          var dir = inst2.visual.data.direction;
          ck(dir === undefined || dir === "forward", ex2.id + ": неожиданное направление W1: " + dir);
        }
      }
    }
  });

  // ============================================================
  // 18. Новые ранние разделы n1/n2/n3 — 75 упражнений
  // ============================================================
  reg("Контент: ранние разделы n1/n2/n3 — 75 упражнений, id, регистрация, поля", function () {
    var exs = C.earlyExercises || [];
    eq(exs.length, 75, "всего ранних упражнений");
    var byId = C.earlyById || {};
    var maxBy = { n1: 20, n2: 10, n3: 40 };
    var expectedIds = [];
    ["n1", "n2", "n3"].forEach(function (sec) {
      for (var n = 1; n <= 25; n++) expectedIds.push(sec + "-" + (n < 10 ? "0" + n : String(n)));
    });
    var seen = {};
    for (var i = 0; i < exs.length; i++) {
      var ex = exs[i];
      eq(ex.id, expectedIds[i], "порядок/уникальность id " + ex.id);
      assert(!seen[ex.id], "повтор id " + ex.id);
      seen[ex.id] = true;
      assert(byId[ex.id] === ex, "earlyById ссылается на " + ex.id);
      var parts = ex.id.split("-");
      eq(ex.section, parts[0], ex.id + ": section");
      eq(ex.number, parseInt(parts[1], 10), ex.id + ": number");
      assert(ex.number >= 1 && ex.number <= 25, ex.id + ": number вне 1..25");
      checkInt(ex.level, ex.id + ": level");
      assert(ex.level >= 1 && ex.level <= 5, ex.id + ": level вне 1..5");
      checkStr(ex.title, ex.id + ": title");
      checkStr(ex.subtopic, ex.id + ": subtopic");
      assert(["choice", "sequence"].indexOf(ex.mode) !== -1, ex.id + ": mode " + ex.mode);
      assert(["A", "B", "C", "D"].indexOf(ex.engine) !== -1, ex.id + ": engine");
      assert(ex.widget === null || ["W1", "W2", "W3", "W4", "W5", "W6"].indexOf(ex.widget) !== -1, ex.id + ": widget");
      eq(typeof ex.generate, "function", ex.id + ": generate");
      if (ex.mode === "choice") {
        assert(["choice", "bubbles", "road", "garden", "feeding"].indexOf(ex.skin) !== -1, ex.id + ": skin choice");
        assert(["A", "B", "D"].indexOf(ex.engine) !== -1, ex.id + ": engine choice");
      } else {
        assert(["train", "road", "bridge"].indexOf(ex.skin) !== -1, ex.id + ": skin sequence");
        eq(ex.engine, "C", ex.id + ": engine sequence");
      }
      if (typeof C.getExercise === "function") {
        eq(C.getExercise(ex.id), ex, "getExercise(" + ex.id + ")");
      }
      if (typeof C.getExercisesBySection === "function") {
        // проверяем один раз на раздел ниже
      }
    }
    eq(Object.keys(byId).length, 75, "earlyById: 75 ключей");
    eq(C.getExercisesBySection("n1").length, 25, "регистрация n1");
    eq(C.getExercisesBySection("n2").length, 25, "регистрация n2");
    eq(C.getExercisesBySection("n3").length, 25, "регистрация n3");
  });

  reg("Контент: ранние n1/n2/n3 × 200 генераций — диапазоны, виджеты, дистракторы, подсказки, кодировка", function () {
    var exs = C.earlyExercises || [];
    var MAX = { n1: 20, n2: 10, n3: 40 };
    var errors = [];
    function note(id, seed, msg) { if (errors.length < 25) errors.push(id + " (" + seed + "): " + msg); }
    var CJK = /[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/;
    for (var ei = 0; ei < exs.length; ei++) {
      var ex = exs[ei];
      var max = MAX[ex.section];
      var distinct = {};
      for (var s2 = 1; s2 <= SEEDS; s2++) {
        var inst;
        try { inst = ex.generate(makeRng(seedFor(ei + 40, s2))); } catch (e) { note(ex.id, s2, "throw " + (e && e.message)); break; }
        var txt = JSON.stringify(inst);
        if (txt.indexOf("\ufffd") !== -1 || CJK.test(txt)) { note(ex.id, s2, "кодировка"); break; }
        if (s2 <= 60) {
          distinct[txt] = true;
          try {
            checkStr(inst.prompt, "prompt");
            var wc = strictWordCount(inst.prompt);
            if (wc > 12) throw new Error("prompt из " + wc + " слов: " + inst.prompt);
            if (F.Util && F.Util.wordCount(inst.prompt) > 12) throw new Error("F.Util.wordCount > 12");
            if (/[/÷]/.test(inst.prompt)) throw new Error("деление в prompt");
            checkStr(inst.speech, "speech");
            eq(inst.mode, ex.mode, "mode инстанса");
            eq(inst.skin, ex.skin, "skin инстанса");
            if (!inst.hint || typeof inst.hint.after2 !== "string" || !inst.hint.after2) throw new Error("hint.after2");
            if (!Array.isArray(inst.hint.steps) || !inst.hint.steps.length) throw new Error("hint.steps");
            for (var hs = 0; hs < inst.hint.steps.length; hs++) checkStr(inst.hint.steps[hs], "шаг подсказки");
            var v = inst.visual;
            if (ex.widget === null) {
              if (v !== null && v !== undefined) throw new Error("visual должен быть null");
            } else {
              if (!v || v.widget !== ex.widget) throw new Error("виджет не совпал");
              var d = v.data;
              if (v.widget === "W1") {
                var cnt = (d.windowEnd - d.windowStart) / d.step + 1;
                if (!(d.windowStart >= d.min && d.windowEnd <= d.max && d.windowStart <= d.windowEnd && cnt >= 10 && cnt <= 12 && (d.windowEnd - d.windowStart) % d.step === 0 && (d.windowStart - d.min) % d.step === 0)) throw new Error("W1 окно " + JSON.stringify(d));
                var all = d.markers.concat(d.highlight);
                for (var q = 0; q < all.length; q++) {
                  if (all[q] < d.windowStart || all[q] > d.windowEnd || (all[q] - d.windowStart) % d.step !== 0) throw new Error("W1 метка " + all[q] + " вне окна " + JSON.stringify(d));
                }
                if (v.widget === "W1" && ex.mode === "choice") {
                  var ansVal = answerNum(inst);
                  if (d.highlight.indexOf(ansVal) !== -1) throw new Error("W1 highlight раскрывает ответ " + ansVal);
                }
              } else if (v.widget === "W2") {
                checkInt(d.left, "W2.left"); checkInt(d.right, "W2.right");
                if (!(d.left >= 0 && d.left <= 10 && d.right >= 0 && d.right <= 10)) throw new Error("W2 вне 0..10");
                if (["chick", "duckling", "grain", "egg", "apple", "carrot", "coin"].indexOf(d.item) === -1) throw new Error("W2.item " + d.item);
              } else if (v.widget === "W3") {
                checkInt(d.count, "W3.count");
                if (!(d.count >= 0 && d.count <= 20)) throw new Error("W3.count");
                for (var w3i = 0; w3i < d.highlight.length; w3i++) if (!(d.highlight[w3i] >= 1 && d.highlight[w3i] <= 20)) throw new Error("W3.highlight");
                for (var w3j = 0; w3j < d.crossed.length; w3j++) if (!(d.crossed[w3j] >= 1 && d.crossed[w3j] <= 20)) throw new Error("W3.crossed");
              } else if (v.widget === "W4") {
                checkInt(d.whole, "W4.whole"); checkInt(d.known, "W4.known");
                if (!(d.unknown === true && d.whole > d.known && d.known >= 1 && d.whole <= max)) throw new Error("W4 " + JSON.stringify(d));
              } else if (v.widget === "W6") {
                if (!Array.isArray(d.groups) || !d.groups.length) throw new Error("W6.groups");
                for (var gi = 0; gi < d.groups.length; gi++) {
                  if (!(d.groups[gi].count >= 0 && d.groups[gi].count <= 20)) throw new Error("W6.count");
                }
              }
            }
            if (inst.mode === "choice") {
              if (!Array.isArray(inst.options) || (inst.options.length !== 3 && inst.options.length !== 4)) throw new Error("вариантов " + (inst.options && inst.options.length));
              var ids = {}, labels = {}, correctCount = 0;
              for (var oi = 0; oi < inst.options.length; oi++) {
                var o = inst.options[oi];
                if (!o || typeof o.id !== "string" || ids[o.id]) throw new Error("id варианта");
                ids[o.id] = true;
                if (typeof o.label !== "string" || !/^\d+$/.test(o.label)) throw new Error("label не число: " + o.label);
                var val = parseInt(o.label, 10);
                if (val < 1 || val > max) throw new Error("вариант " + val + " вне 1.." + max);
                if (labels[o.label]) throw new Error("повтор варианта " + o.label);
                labels[o.label] = true;
                if (o.id === inst.answerId) correctCount++;
              }
              if (correctCount !== 1) throw new Error("answerId найден " + correctCount + " раз");
            } else if (inst.mode === "sequence") {
              if (!Array.isArray(inst.slots) || inst.slots.length < 2) throw new Error("слотов мало");
              if (!Array.isArray(inst.cards)) throw new Error("нет cards");
              var slotIds = {}, expected = [];
              for (var si = 0; si < inst.slots.length; si++) {
                var sl = inst.slots[si];
                if (!sl || typeof sl.id !== "string" || slotIds[sl.id]) throw new Error("id слота");
                slotIds[sl.id] = true;
                var hasF = sl.fixed !== null && sl.fixed !== undefined;
                var hasE = sl.expected !== null && sl.expected !== undefined;
                if (hasF === hasE) throw new Error("слот должен иметь fixed или expected");
                var sv = hasF ? sl.fixed : sl.expected;
                checkInt(sv, "значение слота");
                if (sv < 1 || sv > max) throw new Error("слот " + sv + " вне 1.." + max);
                if (hasE) expected.push(sv);
              }
              if (inst.cards.length !== expected.length) throw new Error("карточек " + inst.cards.length + ", пустых слотов " + expected.length);
              var cardIds = {}, cardVals = [];
              for (var ci = 0; ci < inst.cards.length; ci++) {
                var c = inst.cards[ci];
                if (!c || typeof c.id !== "string" || cardIds[c.id]) throw new Error("id карточки");
                cardIds[c.id] = true;
                checkInt(c.value, "value карточки");
                if (c.label !== String(c.value)) throw new Error("label карточки");
                if (c.value < 1 || c.value > max) throw new Error("карточка " + c.value + " вне 1.." + max);
                cardVals.push(c.value);
              }
              if (!sameSorted(cardVals, expected)) throw new Error("карточки не равны ожидаемым");
            } else {
              throw new Error("неизвестный режим " + inst.mode);
            }
          } catch (e2) { note(ex.id, s2, e2 && e2.message ? e2.message : String(e2)); break; }
        }
        if (errors.length && errors[errors.length - 1].indexOf(ex.id + " ") === 0) break;
      }
      var nd = Object.keys(distinct).length;
      if (!errors.length || errors[errors.length - 1].indexOf(ex.id + " ") !== 0) {
        if (nd < 3) note(ex.id, 0, "за 60 seed только " + nd + " различных вопросов");
      }
    }
    if (errors.length) throw new Error("Нарушений: " + errors.join(" | "));
  });

  reg("Контент: ранние n1/n2/n3 — детерминизм генераторов от seed", function () {
    var exs = C.earlyExercises || [];
    for (var ei = 0; ei < exs.length; ei++) {
      var ex = exs[ei];
      for (var s = 1; s <= 20; s++) {
        var r1 = makeRng(seedFor(ei + 700, s));
        var r2 = makeRng(seedFor(ei + 700, s));
        var a = ex.generate(r1);
        var b = ex.generate(r2);
        eq(JSON.stringify(a), JSON.stringify(b), ex.id + ": seed " + s + " дал разные вопросы");
        eq(r1(), r2(), ex.id + ": generate потребил разное число чисел rng");
      }
    }
  });

  reg("Контент: ранние n1/n2/n3 — в выборках есть ответы-края и разные типы", function () {
    var exs = C.earlyExercises || {};
    var byId = C.earlyById || {};
    // n1: край 1 и 20 в «число после/перед»
    var seen = {};
    for (var s = 1; s <= 400; s++) {
      var i1 = byId["n1-07"].generate(makeRng(seedFor(801, s)));
      seen[answerNum(i1)] = true;
    }
    assert(seen[20], "n1-07: не встретился ответ 20");
    seen = {};
    for (s = 1; s <= 400; s++) {
      var i2 = byId["n1-08"].generate(makeRng(seedFor(802, s)));
      seen[answerNum(i2)] = true;
    }
    assert(seen[1], "n1-08: не встретился ответ 1");
    // n3: край 40
    seen = {};
    for (s = 1; s <= 500; s++) {
      var i3 = byId["n3-01"].generate(makeRng(seedFor(803, s)));
      var vals = slotValues(i3);
      for (var k = 0; k < vals.length; k++) seen[vals[k]] = true;
    }
    assert(seen[40], "n3-01: не встретилось число 40");
    // n2: все ответы в 1..10
    for (var t = 1; t <= 25; t++) {
      var ex = byId["n2-" + (t < 10 ? "0" + t : String(t))];
      for (s = 1; s <= 30; s++) {
        var in2 = ex.generate(makeRng(seedFor(810 + t, s)));
        if (in2.mode === "choice") {
          var an = answerNum(in2);
          assert(an >= 1 && an <= 10, ex.id + ": ответ " + an + " вне 1..10");
        }
      }
    }
  });

})();
