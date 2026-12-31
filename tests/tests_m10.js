(function () {
  "use strict";

  var F = window.Ferma = window.Ferma || {};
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

  function makeHost() {
    var d = document.createElement("div");
    d.className = "fg-test-host app-test-host";
    document.body.appendChild(d);
    return d;
  }

  function removeHost(d) { if (d && d.parentNode) d.parentNode.removeChild(d); }

  function q(root, sel) { return root.querySelector(sel); }
  function qa(root, sel) { return root.querySelectorAll(sel); }
  function tid(root, id) { return root.querySelector('[data-testid="' + id + '"]'); }

  function fresh() { return F.Storage.defaultState(); }
  function day(y, m, d, h) { return new Date(y, m - 1, d, h == null ? 12 : h, 0, 0, 0).getTime(); }

  function sum(arr) { var s = 0; for (var i = 0; i < arr.length; i++) s += arr[i]; return s; }

  // ======================= 1. Генератор разложения =======================

  test("M10 разложение награды: 10 и 20 — ≥5 разных способов, сумма == награде, номиналы ∈ {1,2,5,10}, 2–6 монеток", function () {
    assert(F.Economy && typeof F.Economy.decomposeReward === "function", "F.Economy.decomposeReward есть");
    [10, 20].forEach(function (amount) {
      var multisets = {};
      var ordered = {};
      for (var seed = 1; seed <= 400; seed++) {
        var pieces = F.Economy.decomposeReward(amount, seed);
        assert(Array.isArray(pieces), amount + ": массив");
        assert(pieces.length >= 2 && pieces.length <= 6, amount + ": 2–6 монеток, получено " + pieces.length + " (" + pieces.join(",") + ")");
        eq(sum(pieces), amount, amount + ": сумма номиналов равна награде");
        for (var i = 0; i < pieces.length; i++) {
          assert([1, 2, 5, 10].indexOf(pieces[i]) !== -1, amount + ": номинал из {1,2,5,10}: " + pieces[i]);
        }
        var sorted = pieces.slice().sort(function (a, b) { return a - b; }).join("+");
        multisets[sorted] = true;
        ordered[pieces.join(",")] = true;
      }
      var keys = Object.keys(multisets);
      assert(keys.length >= 5, amount + ": минимум 5 разных разложений, получено " + keys.length + ": " + keys.join(" | "));
      assert(Object.keys(ordered).length >= 5, amount + ": порядок монеток тоже случайный");
    });
    // детерминированность от seed
    var sameA = F.Economy.decomposeReward(20, 12345).join(",");
    var sameB = F.Economy.decomposeReward(20, 12345).join(",");
    eq(sameA, sameB, "один seed — одно разложение");
    // примеры из ТЗ представимы (сравниваем отсортированные наборы)
    function norm(p) {
      return String(p).split("+").map(Number).sort(function (a, b) { return a - b; }).join("+");
    }
    function canMake(p) {
      var want = norm(p);
      var seen = {};
      for (var s = 1; s <= 3000; s++) {
        seen[F.Economy.decomposeReward(20, s).map(function (x) { return x; }).sort(function (a, b) { return a - b; }).join("+")] = true;
      }
      return !!(want && seen[want]);
    }
    assert(canMake("10+10"), "20 распадается на 10+10");
    assert(canMake("5+5+5+5"), "20 распадается на 5+5+5+5");
    assert(canMake("10+5+5"), "20 распадается на 10+5+5");
    function canMake10(p) {
      var want = norm(p);
      var seen = {};
      for (var s = 1; s <= 3000; s++) {
        seen[F.Economy.decomposeReward(10, s).sort(function (a, b) { return a - b; }).join("+")] = true;
      }
      return !!(want && seen[want]);
    }
    assert(canMake10("5+5"), "10 распадается на 5+5");
    assert(canMake10("5+2+2+1"), "10 распадается на 5+2+2+1");
    assert(canMake10("2+2+2+2+2"), "10 распадается на 2+2+2+2+2");
  });

  // ======================= 2. Данные: кусочки, порядок сбора, идемпотентность =======================

  test("M10 pending-кусочки: разложение == награде, сбор в любом порядке без потерь и дублей, лимиты и verify", function () {
    var s = fresh();
    var now = day(2026, 12, 31, 12);
    var r = F.Economy.rewardExercise(s, { exerciseId: "a-01", section: "a", firstTry: true, isRepeat: false, now: now, seed: 777 });
    eq(r.amount, 20, "награда 20");
    assert(r.pieces.length >= 2 && sum(r.pieces) === 20, "pieces — разложение 20");
    eq(s.pendingCoins.length, r.pieces.length, "по записи на кусочек");
    for (var i = 0; i < r.pieces.length; i++) {
      var c = s.pendingCoins[i];
      eq(c.id, "pc:a-01:first:" + (i + 1), "id кусочка " + (i + 1));
      eq(c.amount, r.pieces[i], "номинал кусочка " + (i + 1) + " = разложению");
      eq(c.exerciseId, "a-01");
      eq(c.section, "a");
      eq(c.firstTry, true);
      eq(c.isRepeat, false);
      eq(c.createdAt, now);
    }
    assert(F.Economy.verify(s).ok, "verify с pending-кусочками: " + F.Economy.verify(s).errors.join("; "));
    // собираем в обратном порядке с частичными суммами и пересохранением
    var order = [];
    for (var k = s.pendingCoins.length - 1; k >= 0; k--) order.push(s.pendingCoins[k]);
    var bal = 0;
    for (var j = 0; j < order.length; j++) {
      var piece = order[j];
      var res = F.Economy.collectPending(s, piece.id, now + j * 10);
      assert(res.ok, "сбор кусочка " + piece.id);
      eq(res.amount, piece.amount, "собрано ровно номинал");
      bal += piece.amount;
      eq(F.Economy.balance(s), bal, "баланс растёт на номинал");
      eq(s.pendingCoins.length, order.length - j - 1, "остаток кусочков на месте");
      var dup = F.Economy.collectPending(s, piece.id, now + j * 10 + 1);
      eq(dup.amount || 0, 0, "повторный сбор кусочка не платит");
      assert(F.Economy.verify(s).ok, "verify после сбора " + (j + 1) + ": " + F.Economy.verify(s).errors.join("; "));
      if (j === 0 && order.length > 2) {
        // экспорт/импорт в середине сбора не теряет и не задваивает остаток
        var imp = F.Storage.importJSON(F.Storage.exportJSON(s));
        eq(imp.pendingCoins.length, s.pendingCoins.length, "импорт сохранил остаток кусочков");
        eq(F.Economy.pendingTotal(imp), 20 - bal, "сумма остатка в импорте верна");
        assert(F.Economy.verify(imp).ok, "verify импорта в середине сбора: " + F.Economy.verify(imp).errors.join("; "));
        var again = F.Economy.collectPending(imp, piece.id, now + 500);
        eq(again.amount || 0, 0, "собранный кусочек в импорте не собирается повторно");
        var restImp = F.Economy.collectAllPending(imp, now + 501);
        eq(F.Economy.balance(imp), 20, "импортированный остаток дособран до 20");
        eq(restImp.amount, 20 - bal, "дособрано ровно остаток");
      }
    }
    eq(F.Economy.balance(s), 20, "в копилке ровно награда 20");
    eq(s.pendingCoins.length, 0, "pending пуст");
    eq(s.ledger.length, r.pieces.length, "событий-кусочков столько же, сколько монеток");
    eq(sum(s.ledger.map(function (e) { return e.amount; })), 20, "сумма журнала = 20");
    var againReward = F.Economy.rewardExercise(s, { exerciseId: "a-01", section: "a", firstTry: true, isRepeat: false, now: now + 900 });
    eq(againReward.amount, 0, "повторное начисление first не платит");
    assert(F.Economy.verify(s).ok, "verify после сбора всех: " + F.Economy.verify(s).errors.join("; "));
    // неполный сбор: 1 ошибка → 10; собираем один кусочек и перезагружаем — остаток цел
    var r2 = F.Economy.rewardExercise(s, { exerciseId: "a-02", section: "a", firstTry: false, errors: 1, isRepeat: false, now: now + 1000, seed: 42 });
    eq(r2.amount, 10, "1 ошибка → 10");
    assert(r2.pieces.length >= 2 && sum(r2.pieces) === 10, "10 разбито на кусочки");
    var firstPiece = r2.pendingCoins[0];
    F.Economy.collectPending(s, firstPiece.id, now + 1001);
    F.Storage.save(s);
    var reloaded = F.Storage.load();
    eq(F.Economy.balance(reloaded), 20 + firstPiece.amount, "после перезагрузки баланс с первым кусочком");
    eq(F.Economy.pendingTotal(reloaded), 10 - firstPiece.amount, "остаток 10 ждёт после перезагрузки");
    var rest = F.Economy.collectAllPending(reloaded, now + 1002);
    eq(rest.amount, 10 - firstPiece.amount, "дособран остаток");
    eq(F.Economy.balance(reloaded), 30, "итого 30");
    assert(F.Economy.verify(reloaded).ok, "verify после перезагрузки: " + F.Economy.verify(reloaded).errors.join("; "));
    F.Storage.reset();
  });

  // ======================= 3. Визуал: падение → удар → разлёт → плавание =======================

  function openN1(st, id) {
    st.series = { sectionId: "n1", ids: [id], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
    F.App.showScreen("exercise", { sectionId: "n1", id: id });
  }

  test("M10 визуал: одна монета-сумма падает, бьётся и разлетается на номиналы; клик по одному даёт часть, сбор всех — 20", function () {
    var st = fresh();
    var host = makeHost();
    try {
      F.App.init({ root: host, state: st });
      openN1(st, "n1-01");
      var cur = F.App.getCurrent();
      var inst = cur.instance;
      var balBefore = F.Economy.balance(st);
      var correctBtn = q(host, '.fg-option[data-option-id="' + inst.answerId + '"]');
      assert(correctBtn, "кнопка верного ответа");
      correctBtn.click();
      // фаза падения: одна большая монета-сумма, кусочков на экране ещё нет
      var drop = F.App._debugCoinDrop();
      eq(drop.phase, "drop", "сначала фаза падения");
      eq(drop.dropping, true, "dropping=true");
      eq(drop.dropVisible, true, "монета-сумма видна");
      eq(drop.dropText, "+20", "на падающей монете написано +20");
      eq(drop.dropTotal, 20, "data-drop-total=20");
      eq(drop.dropGroup, "pc:n1-01:first", "группа награды");
      eq(drop.pieceCount, 0, "номиналов на экране ещё нет");
      var dropEl = tid(host, "pending-coin-drop");
      assert(dropEl, "DOM: монета-сумма");
      eq(dropEl.querySelector(".app-coin-face").textContent, "+20", "DOM: face +20");
      assert(qa(host, '[data-testid="pending-coin"]').length === 0, "DOM: кусочков ещё нет");
      var layer = tid(host, "coin-layer");
      eq(layer.getAttribute("data-coin-phase"), "drop", "слой в фазе drop");
      assert(st.pendingCoins.length >= 2, "данные-кусочки уже созданы (сохранение не ждёт анимации)");
      assert(F.Economy.verify(st).ok, "verify в фазе падения: " + F.Economy.verify(st).errors.join("; "));
      // разлёт
      var bursted = F.App._debugFinishCoinDrop();
      eq(bursted, true, "разлёт запущен");
      var after = F.App._debugCoinDrop();
      eq(after.phase, "burst", "фаза разлёта");
      eq(after.dropVisible, false, "монета-сумма исчезла");
      eq(after.pieceCount, st.pendingCoins.length, "появились все кусочки-номиналы");
      assert(after.pieceCount >= 2, "минимум 2 номинала");
      var pieceEls = qa(host, '[data-testid="pending-coin"]');
      eq(pieceEls.length, after.pieceCount, "DOM: кусочки");
      var domSum = 0;
      for (var i = 0; i < pieceEls.length; i++) {
        var nom = Number(pieceEls[i].getAttribute("data-coin-nominal"));
        assert([1, 2, 5, 10].indexOf(nom) !== -1, "номинал DOM из {1,2,5,10}: " + nom);
        eq(pieceEls[i].querySelector(".app-coin-face").textContent, String(nom), "на монетке-номинале число");
        assert(Number(pieceEls[i].getAttribute("data-coin-radius")) >= 24, "у кусочка задан радиус по номиналу");
        domSum += nom;
      }
      eq(domSum, 20, "сумма номиналов на экране 20");
      assert(F.App._debugCoinPhysics().active, "после разлёта монетки плавают (физика активна)");
      // клик по одной монетке — только её номинал
      var firstEl = pieceEls[0];
      var firstNom = Number(firstEl.getAttribute("data-coin-nominal"));
      firstEl.click();
      eq(F.Economy.balance(st), balBefore + firstNom, "клик по одному номиналу дал только его");
      eq(F.Economy.pendingTotal(st), 20 - firstNom, "остаток плавает");
      assert(qa(host, '[data-testid="pending-coin"]').length >= 1, "остальные монетки остались в DOM");
      // собираем остальные кликами
      var guard = 0;
      while (guard++ < 30 && q(host, '[data-testid="pending-coin"]')) {
        q(host, '[data-testid="pending-coin"]').click();
      }
      eq(F.Economy.balance(st), balBefore + 20, "после сбора всех — ровно 20");
      eq(st.pendingCoins.length, 0, "pending пуст");
      eq(qa(host, '[data-testid="pending-coin"]').length, 0, "DOM без монеток");
      var firstGroups = {};
      st.ledger.forEach(function (e) {
        if (e.type === "first" && e.exerciseId === "n1-01") firstGroups[String(e.id).replace(/#\d+$/, "")] = true;
      });
      eq(Object.keys(firstGroups).length, 1, "одна группа first:n1-01");
      assert(F.Economy.verify(st).ok, "verify после сбора: " + F.Economy.verify(st).errors.join("; "));
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
    }
  });

  test("M10 визуал: reduced motion — без падения и разлёта, номиналы сразу статично и кликабельны", function () {
    var st = fresh();
    st.settings.reducedMotion = true;
    var host = makeHost();
    try {
      F.App.init({ root: host, state: st });
      openN1(st, "n1-01");
      var inst = F.App.getCurrent().instance;
      q(host, '.fg-option[data-option-id="' + inst.answerId + '"]').click();
      var info = F.App._debugCoinDrop();
      eq(info.phase, "static", "сразу статичная фаза");
      eq(info.dropVisible, false, "падающей монеты нет");
      eq(info.pieceCount, st.pendingCoins.length, "номиналы сразу на экране");
      assert(info.pieceCount >= 2, "2+ номинала");
      var els = qa(host, '[data-testid="pending-coin"]');
      for (var i = 0; i < els.length; i++) {
        eq(window.getComputedStyle(els[i]).animationName, "none", "без анимации");
      }
      eq(F.App._debugCoinPhysics().active, false, "физика выключена");
      var bal0 = F.Economy.balance(st);
      var nom = Number(els[0].getAttribute("data-coin-nominal"));
      els[0].click();
      eq(F.Economy.balance(st), bal0 + nom, "клик по номиналу работает");
      assert(F.Economy.verify(st).ok, "verify reduced: " + F.Economy.verify(st).errors.join("; "));
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
    }
  });

  // ======================= 4. Слияния: 5+5→10, 2×5→10, 5+2→7 =======================

  test("M10 слияние: 5+5→10, 2+2+2+2+2→10, 5+2→7 — сумма и журнал без потерь", function () {
    // 5+5=10
    var s1 = fresh();
    var now = day(2026, 12, 31, 14);
    F.Economy.rewardExercise(s1, { exerciseId: "a-01", section: "a", firstTry: false, errors: 1, isRepeat: false, now: now, pieces: [5, 5] });
    var m1 = F.Economy.mergePending(s1, "pc:a-01:first:1", "pc:a-01:first:2", now + 1);
    assert(m1.ok, "слияние 5+5 прошло");
    eq(m1.amount, 10, "5+5=10");
    eq(s1.pendingCoins[0].parts.length, 2, "две части по 5");
    assert(F.Economy.verify(s1).ok, "verify 5+5: " + F.Economy.verify(s1).errors.join("; "));
    var c1 = F.Economy.collectPending(s1, m1.id, now + 2);
    eq(c1.amount, 10, "сбор слитой 10");
    eq(c1.events.length, 2, "два события по 5");
    eq(F.Economy.balance(s1), 10, "баланс 10");

    // 2+2+2+2+2=10 цепочкой
    var s2 = fresh();
    F.Economy.rewardExercise(s2, { exerciseId: "a-02", section: "a", firstTry: false, errors: 1, isRepeat: false, now: now, pieces: [2, 2, 2, 2, 2] });
    eq(s2.pendingCoins.length, 5, "пять монеток по 2");
    var chainId = "pc:a-02:first:1";
    for (var k = 2; k <= 5; k++) {
      var mk = F.Economy.mergePending(s2, chainId, "pc:a-02:first:" + k, now + k);
      assert(mk.ok, "слияние шага " + k);
      eq(mk.amount, 2 * k, "промежуточная сумма " + (2 * k));
      chainId = mk.id;
    }
    eq(s2.pendingCoins.length, 1, "одна монетка +10");
    eq(s2.pendingCoins[0].amount, 10, "2+2+2+2+2=10");
    eq(s2.pendingCoins[0].parts.length, 5, "пять частей");
    assert(F.Economy.verify(s2).ok, "verify 2×5: " + F.Economy.verify(s2).errors.join("; "));
    var c2 = F.Economy.collectPending(s2, chainId, now + 10);
    eq(c2.amount, 10, "сбор 10");
    eq(c2.events.length, 5, "пять событий по 2");
    eq(F.Economy.balance(s2), 10, "баланс 10");
    assert(F.Economy.verify(s2).ok, "verify после сбора: " + F.Economy.verify(s2).errors.join("; "));

    // 5+2=7
    var s3 = fresh();
    F.Economy.rewardExercise(s3, { exerciseId: "a-03", section: "a", firstTry: false, errors: 1, isRepeat: false, now: now, pieces: [5, 2, 2, 1] });
    var m3 = F.Economy.mergePending(s3, "pc:a-03:first:1", "pc:a-03:first:2", now + 20);
    assert(m3.ok, "слияние 5+2");
    eq(m3.amount, 7, "5+2=7");
    assert(F.Economy.verify(s3).ok, "verify 5+2: " + F.Economy.verify(s3).errors.join("; "));
    var c3 = F.Economy.collectPending(s3, m3.id, now + 21);
    eq(c3.amount, 7, "слитая 7 собрана");
    eq(F.Economy.balance(s3), 7, "баланс 7");
    eq(F.Economy.pendingTotal(s3), 3, "остаток 2+1 плавает");
    var rest3 = F.Economy.collectAllPending(s3, now + 22);
    eq(rest3.amount, 3, "дособран остаток 3");
    eq(F.Economy.balance(s3), 10, "итого 10 — вся награда");
    assert(F.Economy.verify(s3).ok, "verify финал: " + F.Economy.verify(s3).errors.join("; "));

    // DOM-вид слитой монетки: «+7» крупнее кусочка 5
    var host = makeHost();
    try {
      var st = fresh();
      F.Economy.rewardExercise(st, { exerciseId: "a-04", section: "a", firstTry: false, errors: 1, isRepeat: false, now: now, pieces: [5, 2, 2, 1] });
      F.App.init({ root: host, state: st });
      F.App.showScreen("sections");
      var mergedOk = F.App._debugMergeCoins("pc:a-04:first:1", "pc:a-04:first:2");
      eq(mergedOk, true, "слияние в приложении");
      var mergedEl = q(host, '[data-testid="pending-coin"][data-coin-merged="true"]');
      assert(mergedEl, "слитая монетка в DOM");
      eq(mergedEl.querySelector(".app-coin-face").textContent, "+7", "на слитой монетке «+7»");
      eq(mergedEl.getAttribute("aria-label"), "Монетка +7", "aria «+7»");
      assert(Number(mergedEl.getAttribute("data-coin-radius")) > 40, "слитая крупнее номинала 5 (r=40)");
      eq(host.getAttribute("data-pending"), "10", "бейдж ожидающих +10");
      var balDomBefore = F.Economy.balance(st);
      mergedEl.click();
      eq(F.Economy.balance(st), balDomBefore + 7, "клик по слитой собрал +7");
      eq(F.Economy.pendingTotal(st), 3, "остаток 3 плавает");
      assert(F.Economy.verify(st).ok, "verify DOM merged: " + F.Economy.verify(st).errors.join("; "));
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
    }
  });

  // ======================= 5. Масштаб ×10: лимиты, каталог, демо-сохранения =======================

  test("M10 масштаб ×10: константы 20/10/100/500/4500/50, каталог 116/10580/9 призов, демо-сохранения импортируются и verify ok", function () {
    eq(F.Economy.FIRST_TRY, 20, "0 ошибок → 20");
    eq(F.Economy.FIRST_OTHER, 10, "1 ошибка → 10");
    eq(F.Economy.REPEAT_FIRST_TRY, 10, "повтор → 10");
    eq(F.Economy.REPEAT_DAILY_LIMIT, 100, "лимит повторов 100/день");
    eq(F.Economy.SECTION_CAP, 500, "лимит раздела 500");
    eq(F.Economy.COURSE_CAP, 4500, "лимит курса 4500");
    eq(F.Economy.GIFT_AMOUNT, 50, "подарок 50");
    var cat = F.Content.getCatalogSummary();
    eq(cat.totalCount, 116, "116 товаров");
    eq(cat.totalSum, 10580, "каталог на 10580 монет");
    eq(cat.prizes, 9, "9 призов");
    eq(cat.byKind.animal.sum, 3850, "животные 3850");
    eq(cat.byKind.upgrade.sum, 5090, "улучшения 5090");
    eq(cat.byKind.treat.sum, 350, "лакомства 350");
    eq(cat.byKind.decor.sum, 610, "декор 610");
    eq(cat.byKind.animal_upgrade.sum, 680, "для животных 680");
    assert(F.Content.getCatalogById("sheep_romashka").price === 70, "Ромашка 70");
    assert(F.Content.getCatalogById("horse_raduga").price === 200, "Лошадка Радуга 200");
    // 9 разделов × 500 = 4500: микс f тоже оплачивается
    var s = fresh();
    var now = day(2026, 12, 31, 15);
    var secs = ["n1", "n2", "n3", "b", "a", "c", "d", "e", "f"];
    var total = 0;
    for (var si = 0; si < secs.length; si++) {
      var sumSec = 0;
      for (var n = 1; n <= 25; n++) {
        var r = F.Economy.rewardExercise(s, { exerciseId: secs[si] + "-" + (n < 10 ? "0" + n : String(n)), section: secs[si], firstTry: true, isRepeat: false, now: now });
        sumSec += r.amount;
        total += r.amount;
        F.Economy.collectAllPending(s, now);
      }
      eq(sumSec, 500, "раздел " + secs[si] + " = 500");
    }
    eq(total, 4500, "4500 за весь курс");
    eq(F.Economy.balance(s), 4500, "баланс 4500");
    assert(F.Economy.verify(s).ok, "verify курса: " + F.Economy.verify(s).errors.join("; "));

    // демо-сохранения (http): импорт, verify, ожидаемые балансы ×10
    if (typeof location !== "undefined" && /^https?:$/.test(location.protocol) && typeof XMLHttpRequest === "function") {
      var expected = [["../docs/demo_save_ab.json", 1050], ["../docs/demo_save_abc.json", 1550], ["../docs/demo_save_m5.json", 620]];
      for (var d = 0; d < expected.length; d++) {
        var xhr = new XMLHttpRequest();
        xhr.open("GET", expected[d][0], false);
        xhr.send(null);
        eq(xhr.status, 200, "демо-файл доступен: " + expected[d][0]);
        var imp = F.Storage.importJSON(xhr.responseText);
        eq(imp.coins, expected[d][1], "демо " + expected[d][0] + ": баланс " + expected[d][1]);
        eq(imp.pendingCoins.length, 0, "демо: pending пуст");
        assert(F.Economy.verify(imp).ok, "демо " + expected[d][0] + " проходит verify: " + F.Economy.verify(imp).errors.join("; "));
        imp.ledger.forEach(function (ev) {
          if (ev.type === "first") eq(ev.amount, 20, "демо first ×10 = 20");
          if (ev.type === "gift") eq(ev.amount, 50, "демо gift ×10 = 50");
          if (ev.type === "buy") assert(ev.amount < 0 && Math.abs(ev.amount) % 10 === 0, "демо покупка кратна 10: " + ev.amount);
        });
        var round = F.Storage.importJSON(F.Storage.exportJSON(imp));
        eq(round.coins, imp.coins, "демо экспорт/импорт roundtrip");
        assert(F.Economy.verify(round).ok, "демо roundtrip verify");
      }
    }
  });

})();
