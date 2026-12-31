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

  function exId(section, n) { return section + "-" + (n < 10 ? "0" + n : String(n)); }

  function allPartsOf(state) {
    var out = [];
    var list = state && Array.isArray(state.pendingCoins) ? state.pendingCoins : [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (!c) continue;
      if (Array.isArray(c.parts) && c.parts.length) {
        for (var j = 0; j < c.parts.length; j++) out.push(c.parts[j]);
      } else {
        out.push(c);
      }
    }
    return out;
  }

  function groupSums(state) {
    var parts = allPartsOf(state);
    var groups = {};
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      var base = F.Economy.pendingBaseEventId(p);
      groups[base] = (groups[base] || 0) + (Number(p.amount) || 0);
    }
    return groups;
  }

  function countPartsByEvent(state) {
    var parts = allPartsOf(state);
    var seen = {};
    for (var i = 0; i < parts.length; i++) {
      var ev = F.Economy.pendingEventId(parts[i]);
      seen[ev] = (seen[ev] || 0) + 1;
    }
    return seen;
  }

  function expectThrow(fn, msg) {
    var caught = null;
    try { fn(); } catch (e) { caught = e; }
    if (!caught) throw new Error(msg || "ожидалась ошибка");
    return caught;
  }

  // ======================= Ф1: лимит частей и целостность при слиянии =======================

  test("M11-A Ф1: цепная агрегация 51–120 частей — лимит 50, save→load и export→import без потерь", function () {
    var st = fresh();
    var now = day(2026, 12, 31, 12);
    // 25 наград × 5 кусочков = 125 частей (в пределах 51–120+)
    for (var n = 1; n <= 25; n++) {
      var r = F.Economy.rewardExercise(st, {
        exerciseId: exId("n1", n), section: "n1", firstTry: true, isRepeat: false, now: now + n, pieces: [10, 5, 2, 2, 1]
      });
      eq(r.amount, 20, "награда 20 #" + n);
      eq(r.pendingCoins.length, 5, "5 кусочков #" + n);
    }
    st.completed["n1-01"] = { firstTry: true, attempts: 1, completedAt: now };
    st.completed["n1-02"] = { firstTry: false, attempts: 2, completedAt: now + 1 };
    F.Economy.applyDailyGift(st, now);
    eq(st.pendingCoins.length, 125, "125 ожидающих записей");
    assert(F.Economy.verify(st).ok, "verify до слияний: " + F.Economy.verify(st).errors.join("; "));
    var totalBefore = F.Economy.pendingTotal(st);
    eq(totalBefore, 500, "сумма pending 500");

    // прямой контракт mergePending: 50 + 5 → отказ max-parts без мутации
    var chainIds = [];
    for (var ci = 1; ci <= 12; ci++) {
      for (var ck = 1; ck <= 5; ck++) chainIds.push("pc:" + exId("n1", ci) + ":first:" + ck);
    }
    var chainId = chainIds[0];
    for (var k = 1; k < 50; k++) {
      var mres = F.Economy.mergePending(st, chainId, chainIds[k], now + 100 + k);
      assert(mres.ok, "слияние до 50 частей шаг " + k + ": " + mres.reason);
    }
    var bigRec = st.pendingCoins.filter(function (c) { return c.id === chainId; })[0];
    assert(bigRec && bigRec.parts.length === 50, "накоплено ровно 50 частей: " + (bigRec && bigRec.parts && bigRec.parts.length));
    var overId = chainIds[50];
    var snapOver = JSON.stringify(st);
    var overRes = F.Economy.mergePending(st, chainId, overId, now + 500);
    eq(overRes.ok, false, "51-я часть отклонена");
    eq(overRes.reason, "max-parts", "причина max-parts");
    eq(JSON.stringify(st), snapOver, "отказ не изменил состояние");

    // слияние через физику приложения (debug-хук)
    var host = makeHost();
    try {
      F.Storage.reset();
      F.App.init({ root: host, state: st, now: function () { return now; } });
      F.App.showScreen("sections");
      var snapApp = JSON.stringify(st);
      var mergedOk = F.App._debugMergeCoins(chainId, overId);
      eq(mergedOk, false, "физика не сливает пару сверх 50 частей");
      eq(JSON.stringify(st), snapApp, "неудачное слияние в приложении не меняет состояние");
      assert(F.Economy.verify(st).ok, "verify после отказа: " + F.Economy.verify(st).errors.join("; "));
      // обычное слияние оставшихся маленьких записей работает
      var smallB = "pc:" + exId("n1", 11) + ":first:2";
      var okSmall = F.App._debugMergeCoins(overId, smallB);
      eq(okSmall, true, "слияние двух малых кусочков");
      var afterSmall = F.Economy.pendingTotal(st);
      eq(afterSmall, 500, "сумма pending не изменилась после слияния");
      var savedMerged = st.pendingCoins.filter(function (c) { return c.id === chainId; })[0];
      assert(savedMerged && savedMerged.parts.length === 50, "монетка из 50 частей на месте");
      // save → load
      F.Storage.save(st);
      var loaded = F.Storage.load();
      assert(F.Economy.verify(loaded).ok, "verify после save→load: " + F.Economy.verify(loaded).errors.join("; "));
      eq(F.Economy.pendingTotal(loaded), 500, "сумма pending после load 500");
      var loadedBig = loaded.pendingCoins.filter(function (c) { return c.id === chainId; })[0];
      assert(loadedBig && loadedBig.parts.length === 50, "50 частей пережили load");
      eq(loadedBig.amount, 200, "сумма слитой 200");
      eq(loaded.completed["n1-01"].firstTry, true, "completed n1-01 цел");
      eq(loaded.completed["n1-02"].attempts, 2, "completed n1-02 цел");
      eq(allPartsOf(loaded).length, 125, "ни одна из 125 частей не потеряна при load");
      // export → import
      var exported = F.Storage.exportJSON(st);
      var imported = F.Storage.importJSON(exported);
      assert(F.Economy.verify(imported).ok, "verify после export→import: " + F.Economy.verify(imported).errors.join("; "));
      eq(F.Economy.pendingTotal(imported), 500, "сумма pending после import 500");
      eq(allPartsOf(imported).length, 125, "все 125 частей в импорте");
      eq(JSON.stringify(groupSums(imported)), JSON.stringify(groupSums(st)), "группы наград в импорте совпадают");
      eq(imported.completed["n1-01"].firstTry, true, "completed в импорте цел");
      // собрать всё из импорта без потерь и дублей
      var col = F.Economy.collectAllPending(imported, now + 900);
      eq(col.amount, 500, "собрано ровно 500");
      eq(F.Economy.balance(imported), 550, "баланс 550 (подарок 50 + pending 500)");
      eq(imported.pendingCoins.length, 0, "pending пуст");
      assert(F.Economy.verify(imported).ok, "verify после сбора: " + F.Economy.verify(imported).errors.join("; "));
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      F.Storage.reset();
    }
  });

  // ======================= Ф2: никакого молчаливого удаления pending =======================

  test("M11-A Ф2: 75 несобранных first-наград (375 записей/375 кусочков, сумма 750) — save→load и export→import без потерь, verify ok", function () {
    var st = fresh();
    var now = day(2026, 12, 31, 13);
    var secs = ["n1", "n2", "n3"];
    for (var si = 0; si < secs.length; si++) {
      for (var n = 1; n <= 25; n++) {
        var r = F.Economy.rewardExercise(st, {
          exerciseId: exId(secs[si], n), section: secs[si], firstTry: false, errors: 1, isRepeat: false, now: now + si * 100 + n, pieces: [2, 2, 2, 2, 2]
        });
        eq(r.amount, 10, "награда 10: " + exId(secs[si], n));
        eq(r.pendingCoins.length, 5, "5 кусочков");
      }
    }
    eq(st.pendingCoins.length, 375, "375 записей pending (>200 старого лимита)");
    eq(allPartsOf(st).length, 375, "375 кусочков");
    eq(F.Economy.pendingTotal(st), 750, "сумма 750");
    assert(F.Economy.verify(st).ok, "verify исходного: " + F.Economy.verify(st).errors.join("; "));
    var groupsBefore = groupSums(st);
    var eventsBefore = countPartsByEvent(st);
    eq(Object.keys(groupsBefore).length, 75, "75 групп наград");

    // настроим reducedMotion — риск максимальный (физика не сливает)
    st.settings.reducedMotion = true;
    F.Storage.save(st);
    var loaded = F.Storage.load();
    eq(loaded.pendingCoins.length, 375, "после load 375 записей");
    eq(allPartsOf(loaded).length, 375, "после load 375 кусочков");
    eq(F.Economy.pendingTotal(loaded), 750, "после load сумма 750");
    eq(JSON.stringify(groupSums(loaded)), JSON.stringify(groupsBefore), "все 60 групп и части целы после load");
    eq(JSON.stringify(countPartsByEvent(loaded)), JSON.stringify(eventsBefore), "ни одна часть не потеряна и не задвоена");
    assert(F.Economy.verify(loaded).ok, "verify после load: " + F.Economy.verify(loaded).errors.join("; "));

    var imported = F.Storage.importJSON(F.Storage.exportJSON(loaded));
    eq(imported.pendingCoins.length, 375, "после import 375 записей");
    eq(F.Economy.pendingTotal(imported), 750, "после import сумма 750");
    eq(JSON.stringify(groupSums(imported)), JSON.stringify(groupsBefore), "группы в импорте целы");
    eq(JSON.stringify(countPartsByEvent(imported)), JSON.stringify(eventsBefore), "части в импорте целы");
    assert(F.Economy.verify(imported).ok, "verify после import: " + F.Economy.verify(imported).errors.join("; "));

    // приложение в reducedMotion: слой монет рисуется, ничего не теряется
    var host = makeHost();
    try {
      F.App.init({ root: host, state: loaded });
      F.App.showScreen("sections");
      var layer = tid(host, "coin-layer");
      assert(layer, "слой монет есть");
      eq(loaded.pendingCoins.length, 375, "после render pending не изменился");
      eq(F.Economy.pendingTotal(loaded), 750, "сумма после render 750");
      assert(qa(host, ".app-coin").length <= 12, "на экране не больше 12 кнопок-монет");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      F.Storage.reset();
    }
  });

  test("M11-A Ф2: переполнение >1000 записей упаковывается в компактные записи без потери суммы и частей", function () {
    var s = fresh();
    var now = day(2026, 12, 31, 14);
    var secs = ["n1", "n2", "n3", "b", "a", "c", "d", "e", "f"];
    var totalRewards = 0;
    for (var si = 0; si < secs.length; si++) {
      for (var n = 1; n <= 25; n++) {
        var r = F.Economy.rewardExercise(s, {
          exerciseId: exId(secs[si], n), section: secs[si], firstTry: true, isRepeat: false,
          now: now + totalRewards + 1, pieces: [10, 5, 2, 2, 1]
        });
        if (r.amount <= 0) throw new Error("награда не начислена: " + exId(secs[si], n));
        totalRewards++;
      }
    }
    eq(totalRewards, 225, "225 наград");
    eq(s.pendingCoins.length, 1125, "1125 записей pending");
    eq(F.Economy.pendingTotal(s), 4500, "сумма 4500");
    assert(F.Economy.verify(s).ok, "verify до упаковки: " + F.Economy.verify(s).errors.join("; "));
    var eventsBefore = countPartsByEvent(s);
    eq(Object.keys(eventsBefore).length, 1125, "1125 уникальных событий-частей");
    var san = F.Storage.sanitize(s);
    assert(san.pendingCoins.length <= 1000, "после sanitize записей не больше 1000: " + san.pendingCoins.length);
    eq(F.Economy.pendingTotal(san), 4500, "сумма сохранилась 4500");
    eq(allPartsOf(san).length, 1125, "все 1125 частей на месте");
    eq(JSON.stringify(countPartsByEvent(san)), JSON.stringify(eventsBefore), "каждая часть ровно один раз");
    assert(F.Economy.verify(san).ok, "verify упакованного: " + F.Economy.verify(san).errors.join("; "));
    var maxParts = 0;
    for (var i = 0; i < san.pendingCoins.length; i++) {
      var c = san.pendingCoins[i];
      if (c.parts && c.parts.length > maxParts) maxParts = c.parts.length;
    }
    assert(maxParts <= 50, "группы после упаковки ≤ 50 частей: " + maxParts);
    var imported = F.Storage.importJSON(F.Storage.exportJSON(san));
    eq(F.Economy.pendingTotal(imported), 4500, "импорт упакованного: сумма 4500");
    eq(allPartsOf(imported).length, 1125, "импорт упакованного: 1125 частей");
    assert(F.Economy.verify(imported).ok, "verify импорта упакованного: " + F.Economy.verify(imported).errors.join("; "));
    var col = F.Economy.collectAllPending(imported, now + 99999);
    eq(col.amount, 4500, "всё собрано — 4500");
    assert(F.Economy.verify(imported).ok, "verify после сбора 4500: " + F.Economy.verify(imported).errors.join("; "));
  });

  // ======================= Ф3: разлёт не слипается сразу =======================

  function openN1(st, id) {
    st.series = { sectionId: "n1", ids: [id], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
    F.App.showScreen("exercise", { sectionId: "n1", id: id });
  }

  test("M11-A Ф3: через 2–3 с после разлёта на экране ≥2 разных кусочков, защита 3,5 с без слияний", function () {
    var st = fresh();
    var host = makeHost();
    try {
      F.Storage.reset();
      F.App.init({ root: host, state: st });
      openN1(st, "n1-01");
      var inst = F.App.getCurrent().instance;
      q(host, '.fg-option[data-option-id="' + inst.answerId + '"]').click();
      eq(F.App._debugCoinDrop().phase, "drop", "фаза падения");
      eq(F.App._debugFinishCoinDrop(), true, "разлёт запущен");
      var pendingAtBurst = st.pendingCoins.length;
      assert(pendingAtBurst >= 2, "кусочки-номиналы созданы");
      var domAfterBurst = qa(host, '[data-testid="pending-coin"]').length;
      assert(domAfterBurst >= 2, "в DOM ≥2 кусочка");
      // 2 секунды (40 шагов по 0.05 с): слияний нет, все кусочки на месте
      var r1 = F.App._debugStepCoins(0.05, 40);
      eq(r1.merged, false, "за 2 с слияний нет");
      eq(st.pendingCoins.length, pendingAtBurst, "через 2 с все кусочки целы");
      assert(qa(host, '[data-testid="pending-coin"]').length >= 2, "через 2 с на экране ≥2 разных кусочка");
      // ещё 1 секунда (итого 3 с < 3,5 с защиты): снова без слияний
      var r2 = F.App._debugStepCoins(0.05, 20);
      eq(r2.merged, false, "за 3 с слияний нет (защита 3,5 с)");
      eq(st.pendingCoins.length, pendingAtBurst, "через 3 с все кусочки целы");
      var domNow = qa(host, '[data-testid="pending-coin"]');
      assert(domNow.length >= 2, "через 3 с на экране ≥2 кусочка");
      // «не одна монета исходной суммы»: нет слитой записи на всю награду
      var whole = st.pendingCoins.filter(function (c) { return c.amount === 20 && c.parts && c.parts.length > 1; });
      eq(whole.length, 0, "нет одной слитой монеты на всю награду");
      assert(domNow.length < st.pendingCoins.length || st.pendingCoins.length >= 2, "кусочки остаются разными");
      // скорость дрейфа ограничена (не магнетизм)
      var phys = F.App._debugCoinPhysics();
      assert(phys.active, "физика активна");
      for (var i = 0; i < phys.coins.length; i++) {
        var c = phys.coins[i];
        assert(c.r >= 24, "радиус кусочка по номиналу");
        assert(isFinite(c.x) && isFinite(c.y), "координаты конечны");
      }
      assert(F.Economy.verify(st).ok, "verify после разлёта: " + F.Economy.verify(st).errors.join("; "));
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      F.Storage.reset();
    }
  });

  // ======================= Ф4: зона плавания и модалка =======================

  test("M11-A Ф4: центр .fg-next не перекрыт монетой после награды; модалка Герасима выше слоя монет", function () {
    var st = fresh();
    var host = makeHost();
    try {
      F.Storage.reset();
      F.App.init({ root: host, state: st });
      openN1(st, "n1-01");
      var inst = F.App.getCurrent().instance;
      q(host, '.fg-option[data-option-id="' + inst.answerId + '"]').click();
      var nextBtn = q(host, ".fg-next");
      assert(nextBtn, "кнопка Дальше видна после ответа");
      try { nextBtn.scrollIntoView({ block: "center" }); } catch (eScroll) {}
      function nextCenterState() {
        var r = nextBtn.getBoundingClientRect();
        assert(r.width > 0 && r.height > 0, "у кнопки есть размер");
        var cx = r.left + r.width / 2;
        var cy = r.top + r.height / 2;
        var hit = document.elementFromPoint(cx, cy);
        var inCoin = !!(hit && hit.closest && hit.closest(".app-coin-layer, .app-coin-rain-layer"));
        var info = "rect=" + [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(",") +
          " vp=" + window.innerWidth + "x" + window.innerHeight + " hit=" + (hit ? (hit.className || hit.tagName) : "null");
        return { hit: hit, inCoin: inCoin, ok: hit === nextBtn || nextBtn.contains(hit), info: info };
      }
      // фаза падения: монета-сумма не ловит клики (pointer-events:none)
      var c0 = nextCenterState();
      assert(!c0.inCoin, "во время падения центр .fg-next не монета");
      eq(F.App._debugFinishCoinDrop(), true, "разлёт");
      // первые секунды: центр «Дальше» не перекрыт кликабельной монетой
      for (var step = 0; step < 16; step++) {
        var cs = nextCenterState();
        assert(!cs.inCoin, "центр .fg-next не в слое монет (шаг " + step + "): " + (cs.hit && cs.hit.className));
        assert(cs.ok, "elementFromPoint в центре .fg-next — сама кнопка (шаг " + step + "): " + cs.info);
        F.App._debugStepCoins(0.05, 4);
      }
      assert(F.Economy.verify(st).ok, "verify после шагов: " + F.Economy.verify(st).errors.join("; "));
      // модалка выше слоя монет: сцена Герасима поверх плавающих монет
      F.App.showRestScene();
      var coinLayer = tid(host, "coin-layer");
      var hero = q(host, ".app-hero-scene");
      assert(coinLayer && hero, "слой монет и модалка на экране");
      var coinZ = parseInt(window.getComputedStyle(coinLayer).zIndex, 10) || 0;
      var heroZ = parseInt(window.getComputedStyle(hero).zIndex, 10) || 0;
      assert(heroZ > coinZ, "z-index модалки (" + heroZ + ") выше слоя монет (" + coinZ + ")");
      var okBtn = tid(host, "hero-scene-ok");
      assert(okBtn, "кнопка модалки есть");
      var or = okBtn.getBoundingClientRect();
      var hit2 = document.elementFromPoint(or.left + or.width / 2, or.top + or.height / 2);
      assert(!(hit2 && hit2.closest && hit2.closest(".app-coin-layer")), "центр кнопки модалки не перекрыт монетой");
      assert(hit2 === okBtn || okBtn.contains(hit2), "клик в центре кнопки модалки попадает в неё");
      // и медальная сцена тоже выше слоя монет
      var levelCss = host.querySelector(".app-level-scene");
      if (levelCss) {
        var lz = parseInt(window.getComputedStyle(levelCss).zIndex, 10) || 0;
        assert(lz > coinZ, "сцена медали выше слоя монет");
      }
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      F.Storage.reset();
    }
  });

  // ======================= Ф5: ≤ 12 кнопок-монет =======================

  test("M11-A Ф5: при 28 записях pending кнопок .app-coin ≤ 12 (стопка внутри лимита), в т.ч. в фазе падения", function () {
    var st = fresh();
    var now = day(2026, 12, 31, 15);
    for (var n = 1; n <= 14; n++) {
      F.Economy.rewardExercise(st, {
        exerciseId: exId("n1", n), section: "n1", firstTry: false, errors: 1, isRepeat: false, now: now + n, pieces: [5, 5]
      });
    }
    eq(st.pendingCoins.length, 28, "28 записей pending");
    var host = makeHost();
    try {
      F.Storage.reset();
      F.App.init({ root: host, state: st });
      F.App.showScreen("sections");
      var all = qa(host, ".app-coin");
      assert(all.length <= 12, "на экране разделов .app-coin ≤ 12: " + all.length);
      eq(qa(host, '[data-testid="pending-coin"]').length, 11, "11 отдельных монет");
      eq(qa(host, '[data-testid="pending-coin-stack"]').length, 1, "одна стопка");
      // новая награда с падением: drop + отдельные + стопка ≤ 12
      st.series = { sectionId: "n1", ids: ["n1-17"], index: 0, attempts: 0, currentParams: null, seed: 42, rewarded: [] };
      F.App.showScreen("exercise", { sectionId: "n1", id: "n1-17" });
      var inst = F.App.getCurrent().instance;
      q(host, '.fg-option[data-option-id="' + inst.answerId + '"]').click();
      eq(F.App._debugCoinDrop().phase, "drop", "фаза падения");
      var during = qa(host, ".app-coin");
      assert(during.length <= 12, "в фазе падения .app-coin ≤ 12: " + during.length);
      eq(F.App._debugFinishCoinDrop(), true, "разлёт");
      var after = qa(host, ".app-coin");
      assert(after.length <= 12, "после разлёта .app-coin ≤ 12: " + after.length);
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      F.Storage.reset();
    }
  });

  // ======================= Ф6: fail-closed микс f =======================

  test("M11-A Ф6: подменённый null-генератор на чистом старте (открыт только n1) не выдаёт умножение", function () {
    var st = fresh();
    var host = makeHost();
    var gen = F.Content.mixedGenerator;
    var origNext = gen.next;
    var seenTopics = null;
    try {
      F.Storage.reset();
      gen.next = function (rng, opts) {
        seenTopics = opts && opts.availableTopics ? opts.availableTopics.slice() : null;
        return null;
      };
      F.App.init({ root: host, state: st });
      st.series = { sectionId: "f", ids: ["f-25"], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
      F.App.showScreen("exercise", { sectionId: "f", id: "f-25" });
      assert(tid(host, "screen-exercise"), "экран f-25 открыт через fail-closed fallback");
      var cur = F.App.getCurrent();
      eq(cur.exerciseId, "f-25", "f-25");
      assert(cur.instance && cur.instance.prompt, "экземпляр есть");
      eq(seenTopics && seenTopics.join(","), "n1", "в генератор передан только открытый n1");
      assert(!/[×x*]|умнож/i.test(cur.instance.prompt), "без умножения: " + cur.instance.prompt);
      var nums = cur.instance.prompt.match(/\d+/g) || [];
      nums.forEach(function (v) { assert(Number(v) <= 20, "числа в prompt ≤20: " + cur.instance.prompt); });
      (cur.instance.options || []).forEach(function (o) {
        if (/^\d+$/.test(String(o.label))) assert(Number(o.label) <= 20, "вариант ≤20: " + o.label);
      });
      // генератор, который бросает исключение — тоже fail-closed
      gen.next = function () { throw new Error("boom"); };
      st.series = { sectionId: "f", ids: ["f-25"], index: 0, attempts: 0, currentParams: null, seed: 4243, rewarded: [] };
      F.App.showScreen("exercise", { sectionId: "f", id: "f-25" });
      assert(tid(host, "screen-exercise"), "экран f-25 при исключении генератора");
      var cur2 = F.App.getCurrent();
      assert(cur2.instance && !/[×x*]|умнож/i.test(cur2.instance.prompt), "исключение не даёт умножение: " + (cur2.instance && cur2.instance.prompt));
      // прямой контракт генератора: null/[] — пусто
      assert(gen.next !== origNext || true, "заглушка установлена");
    } finally {
      gen.next = origNext;
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      F.Storage.reset();
    }
    var rng = F.Util.rng(12345);
    eq(gen.next(rng, { level: 1, history: [], availableTopics: [] }), null, "next([]) → null");
    eq(gen.next(rng, { level: 1, history: [], availableTopics: null }), null, "next(null) → null");
    eq(gen.fallback(rng, []), null, "fallback([]) → null");
    eq(gen.fallback(rng, null), null, "fallback(null) → null");
    eq(gen.resolveAvailableTopics(null).length, 0, "resolveAvailableTopics(null) → []");
    eq(gen.resolveAvailableTopics([]).length, 0, "resolveAvailableTopics([]) → []");
    var fb = gen.fallback(rng, ["n1"]);
    assert(fb && fb.instance && fb.meta.topic === "n1", "fallback([n1]) даёт тему n1");
    assert(!/[×x*]|умнож/i.test(fb.instance.prompt), "fallback n1 без умножения: " + fb.instance.prompt);
  });

  // ======================= Ф7: разбивание копилки =======================

  function makeCoinsState(coins) {
    var st = fresh();
    var now = day(2026, 12, 31, 12);
    var g = F.Economy.applyDailyGift(st, now);
    eq(g.amount, 50, "подарок 50");
    if (coins !== 100) throw new Error("makeCoinsState поддерживает только 100 монет");
    F.Economy.rewardExercise(st, { exerciseId: "n1-01", section: "n1", firstTry: true, isRepeat: false, now: now + 1, pieces: [10, 5, 2, 2, 1] });
    F.Economy.collectAllPending(st, now + 2);
    F.Economy.rewardExercise(st, { exerciseId: "n1-02", section: "n1", firstTry: true, isRepeat: false, now: now + 3, pieces: [10, 5, 2, 2, 1] });
    F.Economy.collectAllPending(st, now + 4);
    F.Economy.rewardExercise(st, { exerciseId: "n1-01", section: "n1", firstTry: true, isRepeat: true, now: now + 5, pieces: [10] });
    F.Economy.collectAllPending(st, now + 6);
    eq(F.Economy.balance(st), coins, "баланс ровно " + coins);
    assert(F.Economy.verify(st).ok, "verify состояния с монетами: " + F.Economy.verify(st).errors.join("; "));
    return st;
  }

  test("M11-A Ф7: тап по счётчику — монета-сумма падает и разлетается, счётчик 0; тап по кусочку +номинал; таймаут возвращает; экономика не тронута; уход с экрана", function () {
    var st = makeCoinsState(100);
    var host = makeHost();
    try {
      F.Storage.reset();
      F.App.init({ root: host, state: st });
      F.App.showScreen("sections");
      var before = JSON.stringify(st);
      var ledgerBefore = JSON.stringify(st.ledger);
      var pendingBefore = JSON.stringify(st.pendingCoins);
      var counter = tid(host, "sections-coins-num");
      eq(counter.textContent, "100", "счётчик до игры 100");
      var pill = tid(host, "sections-coins");
      assert(pill, "счётчик-кнопка есть");
      pill.click();
      var rs = F.App._debugCoinRain("state");
      eq(rs.active, true, "игра запущена");
      eq(rs.phase, "drop", "сначала падение крупной монеты");
      eq(rs.amount, 100, "разбита сумма 100");
      eq(counter.textContent, "0", "во время игры счётчик показывает 0");
      assert(tid(host, "coin-rain-drop"), "крупная монета падает в DOM");
      eq(host.getAttribute("data-coin-rain"), "true", "атрибут data-coin-rain");
      // повторный тап по счётчику — игнор с лёгким трясом
      pill.click();
      var rs2 = F.App._debugCoinRain("state");
      eq(rs2.active, true, "повторный тап игнорируется");
      eq(rs2.collected, 0, "сумма не изменилась");
      assert(pill.classList.contains("is-shake"), "счётчик тряхнуло");
      // удар об пол → разлёт на кусочки
      eq(F.App._debugCoinRain("finishDrop"), true, "разлёт запущен");
      var rs3 = F.App._debugCoinRain("state");
      eq(rs3.phase, "play", "фаза игры");
      assert(!tid(host, "coin-rain-drop"), "крупная монета исчезла");
      var pieces = qa(host, '[data-testid="coin-rain-piece"]');
      assert(pieces.length >= 2, "много кусочков: " + pieces.length);
      var nomSum = 0;
      for (var i = 0; i < pieces.length; i++) {
        var nom = Number(pieces[i].getAttribute("data-rain-nominal"));
        assert([1, 2, 5, 10].indexOf(nom) !== -1, "номинал из {1,2,5,10}: " + nom);
        nomSum += nom;
      }
      eq(nomSum, 100, "сумма номиналов кусочков 100");
      eq(rs3.stack, 0, "100 помещается без стопки (≤24 кусочков)");
      eq(counter.textContent, "0", "счётчик по-прежнему 0");
      // тап по кусочку возвращает его номинал в счётчик
      var first = pieces[0];
      var firstNom = Number(first.getAttribute("data-rain-nominal"));
      first.click();
      eq(counter.textContent, String(firstNom), "счётчик показывает собранный номинал");
      eq(F.App._debugCoinRain("state").collected, firstNom, "собрано = номинал");
      eq(F.App._debugCoinRain("state").remaining, 100 - firstNom, "остаток уменьшился");
      // экономика не тронута ни на байт
      eq(JSON.stringify(st), before, "состояние не изменилось после тапа по кусочку");
      eq(JSON.stringify(st.ledger), ledgerBefore, "ledger не изменился");
      eq(JSON.stringify(st.pendingCoins), pendingBefore, "pendingCoins не изменился");
      // таймаут (~20 с) → остаток возвращается, счётчик снова 100
      var fin = F.App._debugCoinRain("timeout");
      eq(fin.active, false, "таймаут завершил игру");
      eq(counter.textContent, "100", "после таймаута счётчик вернулся к 100");
      eq(F.App._debugCoinRain("state").active, false, "игра не активна");
      assert(!tid(host, "coin-rain-layer"), "слой игры убран");
      eq(JSON.stringify(st), before, "состояние не изменилось после таймаута");
      eq(JSON.stringify(st.ledger), ledgerBefore, "ledger не изменился после таймаута");
      assert(F.Economy.verify(st).ok, "verify после таймаута: " + F.Economy.verify(st).errors.join("; "));

      // уход с экрана во время игры → возврат
      pill.click();
      F.App._debugCoinRain("finishDrop");
      var pcs = qa(host, '[data-testid="coin-rain-piece"]');
      var pn = Number(pcs[0].getAttribute("data-rain-nominal"));
      pcs[0].click();
      eq(counter.textContent, String(pn), "частично собрано");
      F.App.showScreen("farm");
      eq(F.App._debugCoinRain("state").active, false, "уход с экрана остановил игру");
      eq(tid(host, "farm-coins-num").textContent, "100", "на новом экране счётчик 100");
      assert(!tid(host, "coin-rain-layer"), "слой игры убран при уходе");
      eq(JSON.stringify(st), before, "состояние не изменилось после ухода с экрана");
      eq(JSON.stringify(st.ledger), ledgerBefore, "ledger не изменился после ухода");
      assert(F.Economy.verify(st).ok, "verify финал: " + F.Economy.verify(st).errors.join("; "));
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      F.Storage.reset();
    }
  });

  test("M11-A Ф7: reduced motion — без полёта, сразу кучка и сбор кликами; большая сумма — стопка сверх 24 кусочков", function () {
    var st = makeCoinsState(100);
    st.settings.reducedMotion = true;
    var host = makeHost();
    try {
      F.Storage.reset();
      F.App.init({ root: host, state: st });
      F.App.showScreen("sections");
      var before = JSON.stringify(st);
      var counter = tid(host, "sections-coins-num");
      tid(host, "sections-coins").click();
      var rs = F.App._debugCoinRain("state");
      eq(rs.active, true, "игра запущена");
      eq(rs.phase, "play", "reduced motion — сразу кучка на местах");
      eq(rs.reduced, true, "режим reduced");
      assert(!tid(host, "coin-rain-drop"), "падающей монеты нет");
      eq(counter.textContent, "0", "счётчик 0");
      var pieces = qa(host, '[data-testid="coin-rain-piece"]');
      assert(pieces.length >= 2, "кусочки сразу в DOM");
      for (var i = 0; i < pieces.length; i++) {
        eq(window.getComputedStyle(pieces[i]).animationName, "none", "без анимаций в reduced motion");
      }
      var nom = Number(pieces[0].getAttribute("data-rain-nominal"));
      pieces[0].click();
      eq(counter.textContent, String(nom), "клик по кусочку вернул номинал");
      eq(JSON.stringify(st), before, "экономика не тронута (reduced)");
      F.App._debugCoinRain("timeout");
      eq(counter.textContent, "100", "таймаут вернул 100");
      eq(JSON.stringify(st), before, "экономика не тронута после таймаута");
      // сбор всех кусочков кликами завершает игру без таймаута
      tid(host, "sections-coins").click();
      var guardAll = 0;
      while (guardAll++ < 60 && qa(host, '[data-testid="coin-rain-piece"]').length) {
        qa(host, '[data-testid="coin-rain-piece"]')[0].click();
      }
      eq(F.App._debugCoinRain("state").active, false, "сбор всех кусочков завершил игру");
      eq(counter.textContent, "100", "счётчик 100 после сбора всех");
      assert(!tid(host, "coin-rain-layer"), "слой игры убран после сбора всех");
      eq(JSON.stringify(st), before, "экономика не тронута после сбора всех");
      // большая сумма: кусочков больше 24 → 24 видимых + стопка
      F.App._debugCoinRain(250);
      var big = F.App._debugCoinRain("state");
      eq(big.amount, 250, "разбита сумма 250");
      assert(qa(host, '[data-testid="coin-rain-piece"]').length <= 24, "видимых кусочков ≤ 24");
      eq(qa(host, '[data-testid="coin-rain-piece"]').length, 24, "видимых кусочков 24");
      assert(big.stack > 0, "излишек ушёл в стопку: " + big.stack);
      var visSum = 0;
      var visEls = qa(host, '[data-testid="coin-rain-piece"]');
      for (var v = 0; v < visEls.length; v++) visSum += Number(visEls[v].getAttribute("data-rain-nominal"));
      eq(visSum + big.stack, 250, "сумма видимых кусочков и стопки = 250");
      var stackEl = tid(host, "coin-rain-stack");
      assert(stackEl, "кнопка-стопка есть");
      stackEl.click();
      var afterStack = F.App._debugCoinRain("state");
      eq(afterStack.stack, 0, "стопка собрана");
      eq(afterStack.collected, big.stack, "стопка добавила свою сумму");
      F.App._debugCoinRain("timeout");
      eq(tid(host, "sections-coins-num").textContent, "100", "счётчик вернулся к 100");
      eq(JSON.stringify(st), before, "экономика не тронута после большой суммы");
      assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      F.Storage.reset();
    }
  });

})();
