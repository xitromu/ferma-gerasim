(function () {
  "use strict";

  var F = window.Ferma = window.Ferma || {};
  var C = F.Content || {};
  var T = window.FermaTests = window.FermaTests || [];

  function test(name, fn) { T.push({ name: name, fn: fn }); }

  function assert(cond, msg) {
    if (!cond) throw new Error(msg || "условие не выполнено");
  }

  function eq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error((msg || "сравнение") + ": ожидалось " + JSON.stringify(expected) + ", получено " + JSON.stringify(actual));
    }
  }

  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  var SECTIONS = ["n1", "n2", "n3", "b", "a", "c", "d", "e", "f"];

  function allExercises() {
    var out = [];
    for (var si = 0; si < SECTIONS.length; si++) {
      for (var n = 1; n <= 25; n++) {
        var id = SECTIONS[si] + "-" + pad2(n);
        var ex = C.getExercise(id);
        if (ex) out.push(ex);
      }
    }
    return out;
  }

  // Видимая сигнатура экземпляра (порядок вариантов/карточек и позиция верного
  // учитываются, случайные id o1/c1/s1 — нет). Совпадает с App.instanceSignature.
  function signature(inst) {
    return F.App && typeof F.App.instanceSignature === "function"
      ? F.App.instanceSignature(inst)
      : JSON.stringify(inst);
  }

  // M11-B (ревью №9): содержательная сигнатура — условие без учёта перестановок.
  function contentSignature(inst) {
    return F.App && typeof F.App.contentSignature === "function"
      ? F.App.contentSignature(inst)
      : signature(inst);
  }

  function labelOf(inst, oid) {
    var opts = Array.isArray(inst.options) ? inst.options : [];
    for (var i = 0; i < opts.length; i++) if (opts[i] && opts[i].id === oid) return String(opts[i].label);
    return null;
  }

  // Правила «можно ошибиться» (M9-1): возвращает список проблем экземпляра.
  function ruleProblems(inst) {
    var problems = [];
    if (!inst || typeof inst !== "object") return ["нет экземпляра"];
    if (typeof inst.prompt !== "string" || !inst.prompt.replace(/\s+/g, "")) problems.push("пустой prompt");
    var mode = inst.mode || "";
    var i;
    if (mode === "choice") {
      var opts = Array.isArray(inst.options) ? inst.options : [];
      if (opts.length < 2) problems.push("choice: вариантов " + opts.length);
      var seen = {}, corr = 0, wrong = 0;
      for (i = 0; i < opts.length; i++) {
        var o = opts[i];
        if (!o || o.id == null) { problems.push("choice: вариант без id"); continue; }
        var lab = String(o.label);
        if (seen[lab]) problems.push("choice: повтор подписи " + lab);
        seen[lab] = true;
        if (o.id === inst.answerId) corr++; else wrong++;
      }
      if (corr !== 1) problems.push("choice: верных " + corr);
      if (wrong < 1) problems.push("choice: нет неверных");
      if (opts.length >= 2 && opts.length < 3) problems.push("choice: меньше 3 вариантов");
    } else if (mode === "multi") {
      var mo = Array.isArray(inst.options) ? inst.options : [];
      var corIds = Array.isArray(inst.correctIds) ? inst.correctIds : [];
      if (mo.length < 2) problems.push("multi: вариантов " + mo.length);
      if (!corIds.length) problems.push("multi: нет верных");
      var idsOk = {}, labelsSeen = {}, trueCount = 0, falseCount = 0;
      for (i = 0; i < mo.length; i++) {
        var ml = String(mo[i].label);
        if (labelsSeen[ml]) problems.push("multi: повтор подписи " + ml);
        labelsSeen[ml] = true;
        if (corIds.indexOf(mo[i].id) !== -1) trueCount++; else falseCount++;
      }
      for (i = 0; i < corIds.length; i++) {
        if (idsOk[corIds[i]]) problems.push("multi: повтор correctIds");
        idsOk[corIds[i]] = true;
        if (labelOf(inst, corIds[i]) === null) problems.push("multi: correctId не в options");
      }
      if (trueCount < 1) problems.push("multi: верных в options " + trueCount);
      if (falseCount < 1) problems.push("multi: нет неверных вариантов");
    } else if (mode === "sequence") {
      var slots = Array.isArray(inst.slots) ? inst.slots : [];
      var cards = Array.isArray(inst.cards) ? inst.cards : [];
      var empties = 0, expected = [];
      for (i = 0; i < slots.length; i++) {
        if (slots[i].fixed == null) {
          empties++;
          if (slots[i].expected != null) expected.push(slots[i].expected);
        }
      }
      if (empties < 2) problems.push("sequence: пустых слотов " + empties);
      if (cards.length < 2) problems.push("sequence: карточек " + cards.length);
      if (empties > 0 && cards.length < empties) problems.push("sequence: карточек меньше пропусков");
      var cardVals = {};
      for (i = 0; i < cards.length; i++) cardVals[String(cards[i].value)] = true;
      for (i = 0; i < expected.length; i++) {
        if (!cardVals[String(expected[i])]) problems.push("sequence: нет карточки для " + expected[i]);
      }
    } else if (mode === "pairs") {
      var left = Array.isArray(inst.left) ? inst.left : [];
      var right = Array.isArray(inst.right) ? inst.right : [];
      var pairs = inst.pairs || {};
      var lSet = {}, rSet = {};
      for (i = 0; i < left.length; i++) lSet[left[i].id] = true;
      for (i = 0; i < right.length; i++) rSet[right[i].id] = true;
      var pCount = 0, usedR = {};
      for (var pk in pairs) {
        if (!Object.prototype.hasOwnProperty.call(pairs, pk)) continue;
        pCount++;
        if (!lSet[pk]) problems.push("pairs: левый id не в left");
        if (!rSet[pairs[pk]]) problems.push("pairs: правый id не в right");
        if (usedR[pairs[pk]]) problems.push("pairs: правый id в двух парах");
        usedR[pairs[pk]] = true;
      }
      if (left.length < 2) problems.push("pairs: слева " + left.length);
      if (right.length < 2) problems.push("pairs: справа " + right.length);
      if (pCount < 2) problems.push("pairs: пар " + pCount);
      if (pCount !== left.length || pCount !== right.length) problems.push("pairs: число пар не совпадает с колонками");
    } else {
      problems.push("неизвестный режим " + mode);
    }
    return problems;
  }

  test("M9-1 аудит: 225 упражнений × 200 seed — есть возможность ошибиться (choice/multi/sequence/pairs)", function () {
    var exs = allExercises();
    eq(exs.length, 225, "всего упражнений");
    var errors = [];
    for (var ei = 0; ei < exs.length && errors.length < 25; ei++) {
      var ex = exs[ei];
      var bad = {};
      for (var s = 1; s <= 200; s++) {
        var inst = null;
        try { inst = ex.generate(F.Util.rng(s)); } catch (e) { inst = null; }
        if (!inst) { bad["исключение/null"] = (bad["исключение/null"] || 0) + 1; continue; }
        var pr = ruleProblems(inst);
        for (var p = 0; p < pr.length; p++) bad[pr[p]] = (bad[pr[p]] || 0) + 1;
      }
      for (var k in bad) {
        if (Object.prototype.hasOwnProperty.call(bad, k)) {
          errors.push(ex.id + ": " + k + " (" + bad[k] + ")");
          break;
        }
      }
    }
    if (errors.length) throw new Error("Нарушения «единственного выбора»: " + errors.join(" | "));
  });

  test("M9-1 вариативность: 225 упражнений × 50 seed — ≥5 разных УСЛОВИЙ (содержательно, не перестановки)", function () {
    var exs = allExercises();
    eq(exs.length, 225, "всего упражнений");
    var errors = [];
    var minUniq = 999, minId = "";
    for (var ei = 0; ei < exs.length; ei++) {
      var ex = exs[ei];
      var uniq = {};
      var visUniq = {};
      for (var s = 1; s <= 50; s++) {
        var inst = ex.generate(F.Util.rng(s));
        uniq[contentSignature(inst)] = true;
        visUniq[signature(inst)] = true;
      }
      var nUniq = Object.keys(uniq).length;
      var nVis = Object.keys(visUniq).length;
      if (nUniq < minUniq) { minUniq = nUniq; minId = ex.id; }
      var need = 5;
      if (nUniq < need) errors.push(ex.id + ": " + nUniq + " разных условий за 50 seed (видимых " + nVis + ", нужно ≥" + need + ")");
    }
    if (errors.length) throw new Error("Мало вариативности условий: " + errors.join(" | "));
    assert(minUniq >= 5, "минимум разных условий: " + minUniq + " (" + minId + ")");
  });

  // ======================= Новая шкала награды =======================

  test("M9-1/M10 награда: Economy — 0 ошибок +20, 1 ошибка +10, 2+ ошибок 0 без pending/ledger, повтор 10/0, разлёт на кусочки", function () {
    var s = F.Storage.defaultState();
    var now = Date.now();
    var r0 = F.Economy.rewardExercise(s, { exerciseId: "a-01", section: "a", firstTry: true, errors: 0, isRepeat: false, now: now });
    eq(r0.amount, 20, "0 ошибок → +20");
    assert(r0.pendingCoin && r0.pendingCoin.amount === r0.pieces[0], "pending-кусочки созданы");
    eq(F.Economy.pendingTotal(s), 20, "сумма кусочков 20");
    assert(r0.pieces.length >= 2 && r0.pieces.reduce(function (a, b) { return a + b; }, 0) === 20, "разлёт 20 на 2+ кусочка");
    var r1 = F.Economy.rewardExercise(s, { exerciseId: "a-02", section: "a", firstTry: false, errors: 1, isRepeat: false, now: now });
    eq(r1.amount, 10, "1 ошибка → +10");
    assert(r1.pendingCoin && r1.pendingCoins.length >= 2, "pending +10 кусочками");
    eq(F.Economy.pendingTotal(s), 30, "всего ждёт 30");
    var r2 = F.Economy.rewardExercise(s, { exerciseId: "a-03", section: "a", firstTry: false, errors: 2, isRepeat: false, now: now });
    eq(r2.amount, 0, "2 ошибки → 0");
    eq(r2.pendingCoin, null, "2 ошибки: pending не создаётся");
    assert(r2.zeroByMistakes === true, "пометка zeroByMistakes");
    var r3 = F.Economy.rewardExercise(s, { exerciseId: "a-04", section: "a", firstTry: false, errors: 3, isRepeat: false, now: now });
    eq(r3.amount, 0, "3 ошибки → 0");
    var pendEx = {};
    s.pendingCoins.forEach(function (c) { pendEx[c.exerciseId] = true; });
    eq(pendEx["a-03"], undefined, "a-03 нет в pending");
    eq(pendEx["a-04"], undefined, "a-04 нет в pending");
    eq(Object.keys(pendEx).sort().join(","), "a-01,a-02", "только a-01 и a-02 в pending");
    eq(s.ledger.length, 0, "ledger пуст до сбора");
    // обратная совместимость: без errors — firstTry?0:1
    var s2 = F.Storage.defaultState();
    var l0 = F.Economy.rewardExercise(s2, { exerciseId: "a-05", section: "a", firstTry: true, isRepeat: false, now: now });
    eq(l0.amount, 20, "legacy firstTry=true без errors → +20");
    var l1 = F.Economy.rewardExercise(s2, { exerciseId: "a-06", section: "a", firstTry: false, isRepeat: false, now: now });
    eq(l1.amount, 10, "legacy firstTry=false без errors → +10");
    // повтор («Прогулка»): 10 с первой попытки, 0 при ошибке
    var s3 = F.Storage.defaultState();
    var w0 = F.Economy.rewardExercise(s3, { exerciseId: "a-01", section: "a", firstTry: true, errors: 0, isRepeat: true, now: now });
    eq(w0.amount, 10, "повтор 0 ошибок → +10");
    assert(w0.pieces.reduce(function (a, b) { return a + b; }, 0) === 10, "повтор разбит на кусочки с суммой 10");
    var w1 = F.Economy.rewardExercise(s3, { exerciseId: "a-02", section: "a", firstTry: false, errors: 1, isRepeat: true, now: now + 1 });
    eq(w1.amount, 0, "повтор 1 ошибка → 0");
    var w2 = F.Economy.rewardExercise(s3, { exerciseId: "a-03", section: "a", firstTry: false, errors: 2, isRepeat: true, now: now + 2 });
    eq(w2.amount, 0, "повтор 2 ошибки → 0");
    eq(F.Economy.pendingTotal(s3), 10, "в pending только повтор без ошибок (10)");
  });

  test("M9-1 награда: Progress — 2+ ошибок: completed, 0 монет, прогресс/приз идут; повтор 1/0; идемпотентность", function () {
    var now = Date.now();
    var st = F.Storage.defaultState();
    var out = F.Progress.completeExercise(st, "n1-01", false, now, 2);
    assert(out.ok, "completeExercise ok");
    assert(F.Progress.isCompleted(st, "n1-01"), "completed отмечен при 2 ошибках");
    eq(st.completed["n1-01"].firstTry, false, "firstTry=false");
    eq(out.amount, 0, "2 ошибки → 0 монет");
    eq(out.pendingCoin, null, "pending не создан");
    eq(st.pendingCoins.length, 0, "pendingCoins пуст");
    eq(st.ledger.length, 0, "ledger пуст");
    eq(F.Economy.balance(st), 0, "баланс 0");
    // идемпотентность/повтор: та же запись с 2 ошибками — снова 0
    var out2 = F.Progress.completeExercise(st, "n1-01", false, now + 1, 2);
    assert(out2.ok && !out2.firstCompletion, "второе прохождение — repeat");
    eq(out2.amount, 0, "repeat с ошибками → 0");
    eq(st.pendingCoins.length, 0, "pending по-прежнему пуст");
    eq(st.ledger.length, 0, "ledger по-прежнему пуст");
    eq(st.completed["n1-01"].attempts, 2, "attempts вырос");
    // повтор без ошибок → 10 монеток (walk)
    var out3 = F.Progress.completeExercise(st, "n1-01", true, now + 2, 0);
    eq(out3.amount, 10, "повтор с первой попытки → +10");
    assert(out3.pendingCoin && out3.pendingCoins.length >= 2 && out3.pendingCoin.isRepeat === true, "walk pending кусочками на 10");
    eq(F.Economy.pendingTotal(st), 10, "сумма кусочков повтора 10");
    // раздел можно закрыть с перебором: приз и зоны начисляются, монет 0
    var st2 = F.Storage.defaultState();
    var last = null;
    for (var n = 1; n <= 25; n++) {
      var id = "n1-" + pad2(n);
      last = F.Progress.completeExercise(st2, id, false, now + n * 10, 2);
      eq(last.ok, true, id + ": ok");
      assert(F.Progress.isCompleted(st2, id), id + ": completed");
      eq(last.amount, 0, id + ": 0 монет");
    }
    eq(last.sectionCompleted, true, "раздел n1 закрыт с перебором");
    assert(last.prize && last.prize.id === "prize_veterok", "приз раздела выдан");
    assert(last.unlockedZones.indexOf("coop") !== -1 && last.unlockedZones.indexOf("field") !== -1, "зоны открыты");
    eq(st2.pendingCoins.length, 0, "pending пуст после 25 заданий с перебором");
    eq(st2.ledger.length, 0, "ledger пуст после 25 заданий с перебором");
    eq(F.Economy.balance(st2), 0, "баланс 0");
    assert(F.Progress.isSectionUnlocked(st2, "n2"), "следующий раздел открыт");
    assert(F.Economy.verify(st2).ok, "verify ok");
  });

  test("M9-1 награда: ExerciseUI передаёт errors в onComplete; App показывает 0 монет при переборе", function () {
    // напрямую ExerciseUI: 2 ошибки → errors:2, firstTry:false
    var host = document.createElement("div");
    host.className = "fg-test-host";
    document.body.appendChild(host);
    try {
      var inst = C.getExercise("n1-01").generate(F.Util.rng(7));
      var rec = null;
      F.ExerciseUI.create({
        mount: host,
        exercise: C.getExercise("n1-01"),
        instance: inst,
        onComplete: function (r) { rec = r; }
      });
      var wrongs = inst.options.filter(function (o) { return o.id !== inst.answerId; });
      host.querySelector('.fg-option[data-option-id="' + wrongs[0].id + '"]').click();
      host.querySelector('.fg-option[data-option-id="' + wrongs[1].id + '"]').click();
      host.querySelector('.fg-option[data-option-id="' + inst.answerId + '"]').click();
      assert(rec, "onComplete вызван");
      eq(rec.errors, 2, "errors=2");
      eq(rec.firstTry, false, "firstTry=false");
      eq(rec.attempts, 3, "attempts=3");
    } finally {
      if (host.parentNode) host.parentNode.removeChild(host);
    }
    // App: 2 ошибки → 0 монет, completed, прогресс; повтор без ошибок → +1
    var st = F.Storage.defaultState();
    var appHost = document.createElement("div");
    appHost.className = "fg-test-host app-test-host";
    document.body.appendChild(appHost);
    try {
      F.App.init({ root: appHost, state: st });
      function openN(id, seed) {
        st.series = { sectionId: "n1", ids: [id], index: 0, attempts: 0, currentParams: null, seed: seed || 4242, rewarded: [] };
        F.App.showScreen("exercise", { sectionId: "n1", id: id });
      }
      openN("n1-01");
      var cur = F.App.getCurrent();
      var i1 = cur.instance;
      assert(F.App._lastInstanceSigs["n1-01"] === signature(i1), "App._lastInstanceSigs записана");
      var balBefore = F.Economy.balance(st);
      var ledgerBefore = st.ledger.length;
      var wrong1 = i1.options.filter(function (o) { return o.id !== i1.answerId; });
      appHost.querySelector('.fg-option[data-option-id="' + wrong1[0].id + '"]').click();
      appHost.querySelector('.fg-option[data-option-id="' + wrong1[1].id + '"]').click();
      appHost.querySelector('.fg-option[data-option-id="' + i1.answerId + '"]').click();
      assert(F.Progress.isCompleted(st, "n1-01"), "n1-01 завершено с 2 ошибками");
      eq(st.completed["n1-01"].firstTry, false, "firstTry=false");
      eq(st.pendingCoins.length, 0, "монетка не создана при переборе");
      eq(st.ledger.length, ledgerBefore, "в ledger ничего не добавлено");
      eq(F.Economy.balance(st), balBefore, "баланс не изменился");
      var rtext = appHost.querySelector('[data-testid="exercise-reward-text"]');
      assert(rtext && rtext.textContent.indexOf("0 монеток") !== -1, "показано 0 монеток: " + (rtext && rtext.textContent));
      assert(appHost.querySelector('[data-testid="pending-coin"]') === null, "летающей монетки нет");
      assert(F.App.getCurrent().lastReward && F.App.getCurrent().lastReward.zeroByMistakes === true, "lastReward.zeroByMistakes");
      // повтор (уже completed): без ошибок → repeat +1, экземпляр другой (антиповтор)
      openN("n1-01");
      var i2 = F.App.getCurrent().instance;
      assert(signature(i2) !== signature(i1), "повторное открытие дало другой экземпляр");
      assert(signature(i2) === F.App._lastInstanceSigs["n1-01"], "App._lastInstanceSigs обновлена");
      appHost.querySelector('.fg-option[data-option-id="' + i2.answerId + '"]').click();
      assert(st.pendingCoins.length >= 2, "повтор без ошибок создал pending-кусочки");
      eq(F.Economy.pendingTotal(st), 10, "повтор без ошибок +10");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      if (appHost.parentNode) appHost.parentNode.removeChild(appHost);
    }
  });

  test("M9-1/M10 награда: App — одна ошибка даёт +10 (реальное errors), две — 0", function () {
    var st = F.Storage.defaultState();
    var host = document.createElement("div");
    host.className = "fg-test-host app-test-host";
    document.body.appendChild(host);
    try {
      F.App.init({ root: host, state: st });
      st.series = { sectionId: "n1", ids: ["n1-02"], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
      F.App.showScreen("exercise", { sectionId: "n1", id: "n1-02" });
      var inst = F.App.getCurrent().instance;
      var wrongs = inst.options.filter(function (o) { return o.id !== inst.answerId; });
      host.querySelector('.fg-option[data-option-id="' + wrongs[0].id + '"]').click();
      host.querySelector('.fg-option[data-option-id="' + inst.answerId + '"]').click();
      assert(F.Progress.isCompleted(st, "n1-02"), "n1-02 завершено с 1 ошибкой");
      eq(st.completed["n1-02"].firstTry, false, "firstTry=false");
      assert(st.pendingCoins.length >= 2, "pending создан кусочками");
      eq(F.Economy.pendingTotal(st), 10, "одна ошибка → +10");
      eq(st.pendingCoins[0].firstTry, false, "firstTry=false в pending");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      if (host.parentNode) host.parentNode.removeChild(host);
    }
  });

  test("M9-1 антиповтор: два подряд открытия одного упражнения дают разные экземпляры (n1-01, f-25, c-02)", function () {
    var st = F.Storage.defaultState();
    var host = document.createElement("div");
    host.className = "fg-test-host app-test-host";
    document.body.appendChild(host);
    try {
      F.App.init({ root: host, state: st });
      var ids = [["n1", "n1-01"], ["c", "c-02"], ["f", "f-25"]];
      for (var k = 0; k < ids.length; k++) {
        var sec = ids[k][0];
        var id = ids[k][1];
        st.series = { sectionId: sec, ids: [id], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
        F.App.showScreen("exercise", { sectionId: sec, id: id });
        var curA = F.App.getCurrent();
        eq(curA.exerciseId, id, id + ": открылось");
        var sigA = signature(curA.instance);
        eq(F.App._lastInstanceSigs[id], sigA, id + ": подпись сохранена");
        st.series = { sectionId: sec, ids: [id], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
        F.App.showScreen("exercise", { sectionId: sec, id: id });
        var curB = F.App.getCurrent();
        eq(curB.exerciseId, id, id + ": то же упражнение");
        var sigB = signature(curB.instance);
        assert(sigB !== sigA, id + ": второе открытие дало тот же экземпляр");
        eq(F.App._lastInstanceSigs[id], sigB, id + ": подпись обновлена");
        var contentA = contentSignature(curA.instance);
        var contentB = contentSignature(curB.instance);
        st.series = { sectionId: sec, ids: [id], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
        F.App.showScreen("exercise", { sectionId: sec, id: id });
        var curC = F.App.getCurrent();
        var contentC = contentSignature(curC.instance);
        assert(contentC !== contentA, id + ": A-B-A не блокируется (третий показ равен первому по условию)");
        assert(contentC !== contentB, id + ": третий показ повторяет второй");
      }
    } finally {
      try { F.App.destroy(); } catch (e) {}
      if (host.parentNode) host.parentNode.removeChild(host);
    }
  });

})();
