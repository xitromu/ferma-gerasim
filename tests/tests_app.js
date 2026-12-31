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

  function removeHost(d) {
    if (d && d.parentNode) d.parentNode.removeChild(d);
  }

  function q(root, sel) {
    return root.querySelector(sel);
  }

  function tid(root, id) {
    return root.querySelector('[data-testid="' + id + '"]');
  }

  function click(node, msg) {
    assert(node, msg || "элемент для клика не найден");
    assert(!node.disabled, (msg || "элемент") + " выключен");
    node.click();
  }

  function firePointerOn(canvas, type, clientX, clientY, pointerId) {
    var ev;
    if (typeof PointerEvent === "function") {
      ev = new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: clientX,
        clientY: clientY,
        pointerId: pointerId || 1,
        button: 0,
        buttons: type === "pointerup" || type === "pointercancel" ? 0 : 1,
        isPrimary: true,
        pointerType: "mouse"
      });
    } else {
      ev = document.createEvent("Event");
      ev.initEvent(type, true, true);
      ev.clientX = clientX;
      ev.clientY = clientY;
      ev.pointerId = pointerId || 1;
      ev.button = 0;
    }
    canvas.dispatchEvent(ev);
  }

  function baseState(opts) {
    opts = opts || {};
    var st = F.Storage.defaultState();
    var now = Date.now();
    if (opts.claimGift) {
      F.Economy.applyDailyGift(st, now);
      st.daily.giftDate = F.Util.localDate(now);
      st.daily.giftAmount = 50;
    }
    if (Array.isArray(opts.completed)) {
      var bySec = {};
      for (var i0 = 0; i0 < opts.completed.length; i0++) {
        var cid = opts.completed[i0];
        var sec0 = String(cid).split("-")[0];
        if (!bySec[sec0]) bySec[sec0] = [];
        bySec[sec0].push(cid);
      }
      var chain = ["n1", "n2", "n3", "b", "a", "c", "d", "e", "f"];
      var seeded = {};
      function seedRaw(sec) {
        if (seeded[sec]) return;
        seeded[sec] = true;
        var meta = F.Progress.getSectionMeta(sec);
        for (var k = 1; k <= 25; k++) {
          var idk = sec + "-" + pad2(k);
          if (!F.Progress.isCompleted(st, idk)) st.completed[idk] = { firstTry: true, attempts: 1, completedAt: now };
        }
        if (meta) {
          if (meta.prize && st.prizes.indexOf(meta.prize.id) === -1) st.prizes.push(meta.prize.id);
          if (Array.isArray(meta.opensZones)) {
            for (var zi = 0; zi < meta.opensZones.length; zi++) {
              if (st.unlockedZones.indexOf(meta.opensZones[zi]) === -1) st.unlockedZones.push(meta.opensZones[zi]);
            }
          }
        }
      }
      for (var ci = 0; ci < chain.length; ci++) {
        var sec = chain[ci];
        if (!bySec[sec]) continue;
        if (sec !== "f") {
          for (var pi = 0; pi < ci; pi++) {
            if (!bySec[chain[pi]]) seedRaw(chain[pi]);
          }
        }
        for (var qi = 0; qi < bySec[sec].length; qi++) {
          F.Progress.completeExercise(st, bySec[sec][qi], true, now);
        }
      }
      if (F.Economy && typeof F.Economy.collectAllPending === "function") F.Economy.collectAllPending(st, now);
    }
    return st;
  }

  function withApp(opts, fn) {
    opts = opts || {};
    var host = makeHost();
    opts.root = host;
    try {
      F.App.init(opts);
      return fn(host);
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
    }
  }

  function answerCorrect(host, instance) {
    answerCorrectRaw(host, instance);
    // M10: награда сначала падает одной монетой-суммой — в тестах доводим разлёт сразу
    if (F.App && typeof F.App._debugFinishCoinDrop === "function") {
      try { F.App._debugFinishCoinDrop(); } catch (eDrop) {}
    }
  }

  function answerCorrectRaw(host, instance) {
    var mode = instance.mode;
    if (mode === "choice") {
      var btn = q(host, '.fg-option[data-option-id="' + instance.answerId + '"]');
      assert(btn, "не найдена кнопка верного варианта " + instance.answerId);
      click(btn, "кнопка верного варианта");
      return;
    }
    if (mode === "sequence") {
      var used = {};
      for (var i = 0; i < instance.slots.length; i++) {
        var s = instance.slots[i];
        if (s.fixed !== null && s.fixed !== undefined) continue;
        var card = null;
        for (var c = 0; c < instance.cards.length; c++) {
          var cc = instance.cards[c];
          if (!used[cc.id] && cc.value === s.expected) { card = cc; break; }
        }
        assert(card, "не найдена карточка для слота " + s.id + " (ожидалось " + s.expected + ")");
        used[card.id] = true;
        var cardEl = q(host, '.fg-card[data-card-id="' + card.id + '"]');
        click(cardEl, "карточка " + card.id);
        var slotEl = q(host, '.fg-slot[data-slot-id="' + s.id + '"]');
        click(slotEl, "слот " + s.id);
      }
      return;
    }
    if (mode === "pairs") {
      for (var l = 0; l < instance.left.length; l++) {
        var leftId = instance.left[l].id;
        var rightId = instance.pairs[leftId];
        assert(rightId, "нет пары для " + leftId);
        click(q(host, '.fg-pair-card[data-side="left"][data-id="' + leftId + '"]'), "левая карточка " + leftId);
        click(q(host, '.fg-pair-card[data-side="right"][data-id="' + rightId + '"]'), "правая карточка " + rightId);
      }
      return;
    }
    if (mode === "multi") {
      var ids = Array.isArray(instance.correctIds) ? instance.correctIds : [];
      assert(ids.length > 0, "у multi есть correctIds");
      ids.forEach(function (id) {
        var opt = q(host, '.fg-multi-option[data-option-id="' + id + '"]');
        assert(opt, "не найден вариант multi " + id);
        click(opt, "вариант multi " + id);
      });
      var check = q(host, ".fg-multi-check");
      assert(check, "кнопка Проверить");
      click(check, "Проверить");
      return;
    }
    throw new Error("неизвестный режим упражнения: " + mode);
  }

  function countFirstEvents(state, id) {
    var seen = {};
    (state.ledger || []).forEach(function (ev) {
      if (ev && ev.type === "first" && ev.exerciseId === id) {
        seen[String(ev.id).replace(/#\d+$/, "")] = true;
      }
    });
    return Object.keys(seen).length;
  }

  function completedIds(n) {
    var out = [];
    for (var i = 1; i <= n; i++) out.push("a-" + (i < 10 ? "0" + i : String(i)));
    return out;
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function sectionIds(sec, n) {
    if (n == null) n = 25;
    var out = [];
    for (var i = 1; i <= n; i++) out.push(sec + "-" + pad2(i));
    return out;
  }

  function sectionsCompleted(specs) {
    var out = [];
    specs.forEach(function (pair) {
      out = out.concat(sectionIds(pair[0], pair[1]));
    });
    return out;
  }

  function openExercise(st, sectionId, exerciseId) {
    st.series = {
      sectionId: sectionId,
      ids: [exerciseId],
      index: 0,
      attempts: 0,
      currentParams: null,
      seed: 4242,
      rewarded: []
    };
    F.App.showScreen("exercise", { sectionId: sectionId, id: exerciseId });
  }

  function st0() {
    return F.Storage.defaultState();
  }

  function countBuyEvents(state, itemId) {
    var n = 0;
    (state.ledger || []).forEach(function (ev) {
      if (ev && ev.type === "buy" && ev.itemId === itemId) n++;
    });
    return n;
  }

  function findInstance(state, instanceId) {
    return F.Farm.Placement.getInstances(state).filter(function (it) { return it.instanceId === instanceId; })[0] || null;
  }

  // ======================= Тесты =======================

  test("App: каталог M2 и API оболочки загружены", function () {
    assert(F.App && typeof F.App.init === "function", "F.App.init");
    assert(typeof F.App.showScreen === "function", "F.App.showScreen");
    assert(typeof F.App.getState === "function", "F.App.getState");
    assert(typeof F.App.getCurrent === "function", "F.App.getCurrent");
    assert(typeof F.App.buyItem === "function", "F.App.buyItem");
    var cat = F.Content.catalog;
    assert(cat && Array.isArray(cat.items), "F.Content.catalog.items");
    eq(cat.zones.length, 13, "13 зон");
    var zoneIds = ["home", "pen", "well", "coop", "field", "pond", "ambarn", "cowshed", "tractor", "stable", "doghouse", "garden", "apiary"];
    var haveZones = {};
    cat.zones.forEach(function (z) { haveZones[z.id] = true; assert(z.name, "название зоны " + z.id); });
    zoneIds.forEach(function (id) { assert(haveZones[id], "зона " + id); });
    eq(F.Content.getCatalogList().length, 116, "116 товаров M3");
    eq(F.Content.getCatalogList().length, cat.items.length, "getCatalogList = 116");
    eq(F.Content.getCatalogSummary().totalSum, 10580, "сумма каталога 10580 монет");
    assert(F.Content.getCatalogById("animal_bell") && F.Content.getCatalogById("animal_bell").kind === "animal_upgrade", "animal_bell — улучшение животного");
    assert(F.Content.getCatalogById("animal_cookie") && F.Content.getCatalogById("animal_cookie").price === 40, "animal_cookie 40 монет");
    assert(typeof F.Content.getZoneLevel === "function", "F.Content.getZoneLevel");
    assert(F.Content.getZoneLevel(st0(), "pen").level === 1, "уровень зоны стартует с 1");
    assert(F.Content.lines && F.Content.lines.length === 25, "25 реплик Герасима");
    assert(F.Content.mentalExercises && F.Content.mentalExercises.length === 25, "25 упражнений раздела д");
    assert(F.Content.mixedTemplates && F.Content.mixedTemplates.length === 25, "25 шаблонов раздела е");
    assert(F.Content.getExercise("e-01") && typeof F.Content.getExercise("e-01").generate === "function", "e-01 зарегистрировано");
    assert(F.Content.getExercise("f-01") && typeof F.Content.getExercise("f-01").generate === "function", "f-01 зарегистрировано");
    assert(F.Care && F.Care.CATALOG && F.Care.CATALOG.length === 12, "F.Care 12 механик");
    assert(F.Farm.ZONES && F.Farm.ZONES.length === 13, "13 зон в F.Farm.ZONES");
    var expected = {
      sheep_romashka: [70, 6], sheep_ram: [90, 2], goat: [80, 4],
      feeder: [60, 1], drinker: [60, 1], shelter: [100, 1], fence: [80, 1], hayloft: [100, 1], bell: [40, 1]
    };
    Object.keys(expected).forEach(function (id) {
      var it = F.Content.getCatalogById(id);
      eq(it.id, id, "товар " + id);
      eq(it.price, expected[id][0], "цена " + id);
      eq(it.limit, expected[id][1], "лимит " + id);
      eq(it.zoneId, "pen", "зона " + id);
    });
    eq(F.Content.getCatalogById("feeder").kind, "upgrade", "кормушка — улучшение");
    assert(F.Content.getCatalogById("feeder").sprite === "pen/feeder", "спрайт кормушки");
    assert(F.Content.getCatalogById("drinker").sprite === "pen/drinker", "спрайт поилки");
    assert(F.Content.getCatalogById("sheep_romashka").sprite === "pen/romashka", "спрайт Ромашки");
    assert(F.Content.getCatalogById("sheep_ram").sprite === "pen/ram", "спрайт барашка");
    assert(F.Content.getCatalogById("goat").sprite === "pen/goat", "спрайт козочки");
    eq(F.Content.getCatalogByZone("pen").length, 9, "загон: 9 товаров");
    assert(cat.prizes && cat.prizes.length === 9, "9 призов в каталоге");
    assert(F.Content.getExercise("c-01") && typeof F.Content.getExercise("c-01").generate === "function", "c-01 зарегистрировано");
    assert(F.Content.getExercise("d-25") && typeof F.Content.getExercise("d-25").generate === "function", "d-25 зарегистрировано");
  });

  test("App.init: меню рендерится на подставном root, подарок +50 начислен", function () {
    var st = F.Storage.defaultState();
    withApp({ state: st }, function (host) {
      assert(tid(host, "screen-menu"), "экран меню");
      assert(tid(host, "menu-title").textContent.indexOf("Ферма Герасима") !== -1, "название игры");
      assert(tid(host, "menu-continue"), "кнопка Продолжить/Начать");
      eq(tid(host, "menu-continue").textContent, "Начать", "свежий старт — Начать");
      assert(tid(host, "menu-farm"), "кнопка Ферма");
      assert(tid(host, "menu-sections"), "кнопка Задания");
      assert(tid(host, "menu-settings"), "кнопка Настройки");
      assert(tid(host, "menu-adults"), "кнопка Взрослым");
      eq(F.App.getState(), st, "состояние то же");
      eq(F.App.getCurrent().screen, "menu", "текущий экран");
      eq(st.coins, 50, "ежедневный подарок 50");
      assert(st.ledger.some(function (ev) { return ev && ev.type === "gift" && ev.amount === 50; }), "событие подарка");
      click(tid(host, "menu-continue"), "Продолжить/Начать");
      assert(tid(host, "screen-farm"), "экран фермы");
      var gift = tid(host, "farm-daily-gift");
      assert(gift && gift.textContent.indexOf("+50") !== -1, "мягкое сообщение о подарке");
    });
  });

  test("App: плашка «Подарок: +50» сама скрывается через ~4 с (fade) и убирается с карты", function () {
    var st = F.Storage.defaultState();
    var origST = window.setTimeout, origCT = window.clearTimeout;
    var timers = [], nextId = 1;
    window.setTimeout = function (cb, ms) {
      var id = nextId++;
      timers.push({ id: id, cb: cb, ms: ms });
      return id;
    };
    window.clearTimeout = function (id) {
      for (var i = 0; i < timers.length; i++) if (timers[i].id === id) { timers.splice(i, 1); return; }
    };
    var host = makeHost();
    try {
      F.App.init({ root: host, state: st });
      click(tid(host, "menu-continue"), "Продолжить/Начать");
      var gift = tid(host, "farm-daily-gift");
      assert(gift && gift.textContent.indexOf("+50") !== -1, "плашка подарка при входе на ферму");
      var giftTimer = timers.filter(function (t) { return t.ms >= 4000 && t.ms <= 5000; })[0];
      assert(giftTimer, "поставлен таймер автоскрытия 4–5 с");
      timers.splice(timers.indexOf(giftTimer), 1);
      var before = timers.length;
      giftTimer.cb();
      assert(gift.classList.contains("app-gift-hide"), "плавное скрытие: класс app-gift-hide");
      var rmTimer = timers.filter(function (t) { return t.ms > 0 && t.ms <= 1000; })[0];
      assert(rmTimer, "поставлен таймер удаления плашки после fade");
      timers.splice(timers.indexOf(rmTimer), 1);
      rmTimer.cb();
      eq(tid(host, "farm-daily-gift"), null, "плашка удалена с карты");
      eq(timers.length, before, "лишних таймеров не осталось");
    } finally {
      try { F.App.destroy(); } catch (e0) {}
      window.setTimeout = origST;
      window.clearTimeout = origCT;
      removeHost(host);
    }
  });

  test("App: меню → ферма → загон → магазин → назад", function () {
    var st = baseState({ claimGift: true });
    withApp({ state: st }, function (host) {
      click(tid(host, "menu-farm"), "Ферма");
      assert(tid(host, "screen-farm"), "экран фермы");
      assert(tid(host, "farm-canvas"), "canvas обзора");
      assert(tid(host, "farm-pen-btn"), "кнопка Загон");
      assert(tid(host, "farm-sections-btn"), "кнопка Задания");
      assert(tid(host, "farm-shop-btn"), "кнопка Магазин");
      eq(tid(host, "farm-coins-num").textContent, "50", "счётчик монет на ферме");

      click(tid(host, "farm-pen-btn"), "Загон");
      assert(tid(host, "screen-pen"), "экран загона");
      assert(tid(host, "pen-canvas"), "canvas загона");
      assert(tid(host, "pen-edit-btn"), "кнопка Расставить");
      eq(tid(host, "pen-edit-btn").textContent, "Расставить", "подпись кнопки редактирования");
      assert(tid(host, "pen-auto-btn"), "кнопка Авто");
      assert(tid(host, "pen-reset-btn"), "кнопка Сброс");
      assert(tid(host, "pen-shop-btn"), "кнопка Магазин");
      assert(tid(host, "pen-back-btn"), "кнопка Назад");
      assert(tid(host, "pen-owned-panel"), "панель Куплено в загоне");
      assert(F.App.getView(), "canvas-вид создан");

      click(tid(host, "pen-edit-btn"), "Расставить");
      eq(tid(host, "pen-edit-btn").textContent, "Готово", "режим расстановки включён");
      assert(F.App.getView().getDebugState().edit === true, "edit в debugState");
      click(tid(host, "pen-edit-btn"), "Готово");
      eq(tid(host, "pen-edit-btn").textContent, "Расставить", "режим расстановки выключен");
      assert(F.App.getView().getDebugState().edit === false, "edit выключен");

      click(tid(host, "pen-auto-btn"), "Авто");
      assert(F.App.getView().getDebugState().edit === true, "Авто включает расстановку");

      click(tid(host, "pen-shop-btn"), "Магазин из загона");
      assert(tid(host, "screen-shop"), "экран магазина");
      click(tid(host, "shop-back-btn"), "Назад из магазина");
      assert(tid(host, "screen-pen"), "возврат в загон");

      click(tid(host, "pen-back-btn"), "Назад из загона");
      assert(tid(host, "screen-farm"), "возврат на ферму");
      click(tid(host, "farm-back-btn"), "Назад в меню");
      assert(tid(host, "screen-menu"), "возврат в меню");
    });
  });

  test("App: задания — n1 открыт, n2..e закрыты по цепочке, f открыт всегда; 9 разделов", function () {
    var st = baseState({ claimGift: true });
    withApp({ state: st }, function (host) {
      click(tid(host, "menu-sections"), "Задания");
      assert(tid(host, "screen-sections"), "экран заданий");
      var n1 = tid(host, "section-n1");
      assert(n1 && n1.getAttribute("data-unlocked") === "true", "раздел n1 открыт");
      assert(!tid(host, "section-start-n1").disabled, "кнопка старта n1 активна");
      assert(tid(host, "section-progress-n1").textContent.indexOf("0 из 25") !== -1, "прогресс n1 0 из 25");
      assert(n1.textContent.indexOf("Ветерок") !== -1, "приз раздела n1");
      var n2 = tid(host, "section-n2");
      assert(n2 && n2.getAttribute("data-unlocked") === "false", "раздел n2 закрыт");
      assert(tid(host, "section-start-n2").disabled, "кнопка старта n2 выключена");
      assert(tid(host, "section-lock-n2").textContent.indexOf("Закрыт") !== -1, "подпись «Закрыто» у n2");
      assert(tid(host, "section-lock-n2").textContent.indexOf("«а»") !== -1, "n2 закрыт до 25/25 раздела «а»");
      eq(host.querySelectorAll(".section-card").length, 9, "9 разделов курса");
      var locks = [["n3", "«б»"], ["b", "«в»"], ["a", "«г»"], ["c", "«д»"], ["d", "«е»"], ["e", "«ж»"]];
      locks.forEach(function (pr) {
        var card = tid(host, "section-" + pr[0]);
        assert(card && card.getAttribute("data-unlocked") === "false", "раздел " + pr[0] + " закрыт");
        assert(tid(host, "section-start-" + pr[0]).disabled, "кнопка " + pr[0] + " выключена");
        var lock = tid(host, "section-lock-" + pr[0]);
        assert(lock && lock.textContent.indexOf("Закрыт") !== -1 && lock.textContent.indexOf(pr[1]) !== -1, pr[0] + ": " + (lock && lock.textContent));
      });
      assert(n2.textContent.indexOf("Самовар") !== -1, "приз раздела n2");
      assert(tid(host, "section-c").textContent.indexOf("Гармонь") !== -1, "приз раздела c");
      assert(tid(host, "section-e").textContent.indexOf("Воздушный шар") !== -1, "приз раздела e");
      var f = tid(host, "section-f");
      assert(f && f.getAttribute("data-unlocked") === "true", "раздел f открыт всегда");
      assert(!tid(host, "section-start-f").disabled, "кнопка f активна");
      assert(f.textContent.indexOf("Пряничный домик") !== -1, "приз раздела f");
      assert(f.textContent.indexOf("открытых разделов") !== -1, "подзаголовок f");
      eq(F.App.startSection("n2"), false, "старт закрытого раздела n2 отклонён");
      eq(F.App.startSection("n3"), false, "старт закрытого раздела n3 отклонён");
      eq(F.App.startSection("c"), false, "старт закрытого раздела c отклонён");
      assert(tid(host, "screen-sections"), "остались на экране заданий");
    });
  });

  test("App: старт серии a даёт 3–6 разных незавершённых id; повторный вход продолжает серию", function () {
    var st = baseState({ claimGift: true, completed: ["a-01", "a-02"] });
    withApp({ state: st }, function (host) {
      F.App.showScreen("sections");
      click(tid(host, "section-start-a"), "Начать раздел a");
      assert(tid(host, "screen-exercise"), "экран упражнения");
      var series = st.series;
      assert(series && series.sectionId === "a", "черновик серии a");
      assert(series.ids.length >= 3 && series.ids.length <= 6, "размер серии 3–6: " + series.ids.length);
      var seen = {};
      series.ids.forEach(function (id) {
        assert(!seen[id], "id без дублей: " + id);
        seen[id] = true;
        assert(!st.completed[id], "id ещё не завершён: " + id);
        assert(id !== "a-01" && id !== "a-02", "уже завершённые id не берутся");
      });
      var cur = F.App.getCurrent();
      eq(cur.screen, "exercise", "текущий экран exercise");
      eq(cur.exerciseId, series.ids[0], "текущее задание — первое в серии");
      assert(cur.instance && cur.instance.prompt, "instance сгенерирован");
      var ex = q(host, ".fg-exercise");
      assert(ex, "ExerciseUI смонтирован");
      eq(ex.getAttribute("data-exercise-id"), cur.exerciseId, "data-exercise-id");
      var coinsBefore = st.coins;
      click(tid(host, "exercise-top-back"), "Назад из упражнения");
      assert(tid(host, "screen-sections"), "возврат к заданиям");
      var restored = F.Progress.restoreSeries(st);
      assert(restored && restored.index === 0, "черновик сохранён");
      click(tid(host, "section-start-a"), "Продолжить раздел a");
      var cur2 = F.App.getCurrent();
      eq(cur2.exerciseId, cur.exerciseId, "та же позиция серии после возврата");
      eq(st.coins, coinsBefore, "возврат не начисляет монеты");
    });
  });

  test("App: верный ответ не начисляет сразу — кусочки монеток ждут сбора; сбор даёт +20; дубля нет", function () {
    var st = baseState({ claimGift: true });
    var id = null;
    withApp({ state: st }, function (host) {
      F.App.showScreen("sections");
      click(tid(host, "section-start-n1"), "Начать раздел n1");
      var cur = F.App.getCurrent();
      id = cur.exerciseId;
      var coinsBefore = F.Economy.balance(st);
      answerCorrect(host, cur.instance);
      assert(st.completed[id], "completed отмечен");
      eq(st.completed[id].firstTry, true, "firstTry");
      eq(F.Economy.balance(st), coinsBefore, "баланс не изменился до сбора");
      eq(st.coins, coinsBefore, "копилка без pending");
      eq(countFirstEvents(st, id), 0, "first-событие ещё не в журнале");
      assert(st.pendingCoins.length >= 2, "pending-кусочки созданы");
      eq(F.Economy.pendingTotal(st), 20, "сумма pending 20");
      var pieces = st.pendingCoins.map(function (c) { return c.amount; });
      eq(pieces.reduce(function (a, b) { return a + b; }, 0), 20, "номиналы кусочков в сумме 20");
      pieces.forEach(function (n) { assert([1, 2, 5, 10].indexOf(n) !== -1, "номинал кусочка из {1,2,5,10}: " + n); });
      var pc = st.pendingCoins[0];
      eq(pc.id, "pc:" + id + ":first:1", "id первого кусочка");
      eq(pc.firstTry, true, "pending.firstTry");
      eq(pc.isRepeat, false, "pending.isRepeat");
      var reward = tid(host, "exercise-reward-text");
      assert(reward && reward.textContent.indexOf("+20 монеток") !== -1, "показана награда +20 монеток: " + (reward && reward.textContent));
      assert(reward.textContent.indexOf("монетку") !== -1, "подсказка нажать на монетку: " + reward.textContent);
      assert(tid(host, "exercise-reward-balance").textContent.indexOf(String(coinsBefore)) !== -1, "копилка в награде не выросла");
      var domCoins = host.querySelectorAll('[data-testid="pending-coin"]');
      eq(domCoins.length, st.pendingCoins.length, "все кусочки плавают в DOM");
      var coin = q(host, '[data-testid="pending-coin"]');
      assert(coin, "монетка плавает в DOM");
      var firstNominal = Number(coin.getAttribute("data-coin-nominal"));
      assert([1, 2, 5, 10].indexOf(firstNominal) !== -1, "номинал на монетке из {1,2,5,10}: " + firstNominal);
      eq(coin.getAttribute("aria-label"), "Монетка " + firstNominal, "aria-label монетки-номинала");
      eq(coin.getAttribute("data-coin-id"), pc.id, "data-coin-id совпадает с pending");
      eq(coin.querySelector(".app-coin-face").textContent, String(firstNominal), "на монетке написано число-номинал");
      eq(tid(host, "exercise-coins-pending").textContent, "+20", "бейдж +20 у счётчика");
      assert(q(host, ".fg-next") && !q(host, ".fg-next").disabled, "Дальше доступна сразу");
      assert(F.Economy.verify(st).ok, "verify с pending ok: " + F.Economy.verify(st).errors.join("; "));
      var loaded1 = F.Storage.load();
      eq(loaded1.pendingCoins.length, st.pendingCoins.length, "pending сохранён до сбора");
      eq(loaded1.coins, coinsBefore, "баланс в сохранении без pending");

      // клик по одной монетке даёт только её номинал, остальные остаются
      coin.click();
      eq(F.Economy.balance(st), coinsBefore + firstNominal, "клик по кусочку начислил ровно его номинал");
      eq(st.pendingCoins.length, domCoins.length - 1, "остальные кусочки остались");
      collectAllCoins(host);
      eq(F.Economy.balance(st), coinsBefore + 20, "после сбора всех кусочков — +20");
      eq(st.pendingCoins.length, 0, "pending пуст");
      eq(countFirstEvents(st, id), 1, "одно первопроходное событие-группа");
      var firstEvs = st.ledger.filter(function (e) { return e && e.exerciseId === id && e.type === "first"; });
      eq(firstEvs.length, pieces.length, "по событию на кусочек");
      eq(firstEvs.reduce(function (a, e) { return a + e.amount; }, 0), 20, "сумма событий 20");
      firstEvs.forEach(function (e) { assert(/^first:/.test(e.id) && /#\d+$/.test(e.id), "id события-кусочка: " + e.id); });
      eq(tid(host, "exercise-coins-num").textContent, String(coinsBefore + 20), "счётчик обновился");
      eq(tid(host, "exercise-coins-pending").hidden, true, "бейдж скрыт после сбора");
      var ghost = F.Economy.collectPending(st, "pc:" + id + ":first:1", Date.now());
      eq(ghost.amount || 0, 0, "повторный сбор не даёт монет");
      eq(countFirstEvents(st, id), 1, "дубля в журнале нет");
      eq(F.Economy.balance(st), coinsBefore + 20, "баланс не вырос повторно");
      assert(F.Economy.verify(st).ok, "verify после сбора: " + F.Economy.verify(st).errors.join("; "));
      var loaded = F.Storage.load();
      assert(loaded.completed[id], "сохранение записано");
      eq(loaded.coins, coinsBefore + 20, "баланс в сохранении");
      eq(loaded.pendingCoins.length, 0, "pending сохранён пустым");

      // повтор уже оплаченной позиции серии — без второй выплаты
      var coinsAfterFirst = F.Economy.balance(st);
      st.series = { sectionId: "a", ids: [id], index: 0, attempts: 0, currentParams: null, seed: 1, rewarded: [id] };
      F.Storage.save(st);
      F.App.showScreen("exercise", { sectionId: "a", id: id });
      var cur2 = F.App.getCurrent();
      eq(cur2.exerciseId, id, "повторная позиция");
      answerCorrect(host, cur2.instance);
      eq(F.Economy.balance(st), coinsAfterFirst, "повтор не начислил монеты");
      eq(st.pendingCoins.length, 0, "повтор не создал монетку");
      eq(countFirstEvents(st, id), 1, "первопроходное событие по-прежнему одно");
      eq(st.completed[id].attempts, 2, "число попыток увеличено");
      var reward2 = tid(host, "exercise-reward-text");
      assert(reward2 && reward2.textContent.indexOf("0 монеток") !== -1, "показана нулевая награда за повтор");
    });
    assert(id, "id упражнения определён");
  });

  test("App: 25/25 раздела a выдаёт приз и открывает зоны, раздел c становится доступен", function () {
    var st = baseState({ claimGift: true, completed: completedIds(24) });
    eq(F.Progress.countCompleted(st, "a"), 24, "24 из 25 до теста");
    withApp({ state: st }, function (host) {
      F.App.showScreen("sections");
      click(tid(host, "section-start-a"), "Продолжить раздел a");
      assert(tid(host, "screen-exercise"), "экран упражнения");
      var cur = F.App.getCurrent();
      eq(cur.exerciseId, "a-25", "осталось a-25");
      answerCorrect(host, cur.instance);
      eq(F.Progress.countCompleted(st, "a"), 25, "25 из 25");
      assert(st.prizes.indexOf("prize_podkova") !== -1, "приз раздела a выдан");
      assert(st.unlockedZones.indexOf("stable") !== -1, "зона stable открыта");
      assert(st.unlockedZones.indexOf("doghouse") !== -1, "зона doghouse открыта");
      var note = tid(host, "exercise-prize-note");
      assert(note && note.textContent.indexOf("Умница") !== -1, "сообщение о призе в упражнении");
      click(q(host, ".fg-next"), "Дальше");
      assert(tid(host, "screen-prize"), "экран приза");
      assert(tid(host, "prize-name").textContent.indexOf("Умница") !== -1, "название приза");
      var zonesText = tid(host, "prize-zones");
      assert(zonesText && zonesText.textContent.indexOf("Конюшня") !== -1 && zonesText.textContent.indexOf("Будка") !== -1, "перечислены открытые зоны");
      click(tid(host, "prize-sections-btn"), "К заданиям");
      assert(tid(host, "section-c").getAttribute("data-unlocked") === "true", "раздел c открылся");
      assert(!tid(host, "section-start-c").disabled, "кнопка c активна");
      assert(tid(host, "section-done-a"), "отметка о пройденном разделе a");
      eq(F.Progress.isSectionUnlocked(st, "c"), true, "Progress: c открыт");
    });
  });

  test("App: покупка кормушки списывает 60, синхронизирует загон; при нехватке — «Ещё N монеток»", function () {
    var st = baseState({ claimGift: true, completed: ["a-01", "a-02"] });
    eq(F.Economy.balance(st), 90, "старт с 90 монетами");
    withApp({ state: st }, function (host) {
      F.App.showScreen("shop", { from: "pen" });
      assert(tid(host, "screen-shop"), "экран магазина");
      // из загона по умолчанию открыта категория «Животные» с фильтром зоны pen
      eq(host.querySelectorAll(".shop-card").length, 3, "3 животных загона");
      ["sheep_romashka", "sheep_ram", "goat"].forEach(function (id) {
        assert(tid(host, "shop-item-" + id), "карточка " + id);
      });
      click(tid(host, "shop-cat-upgrade"), "Постройки и улучшения");
      eq(host.querySelectorAll(".shop-card").length, 6, "6 улучшений загона");
      var feederCard = tid(host, "shop-item-feeder");
      assert(feederCard && feederCard.textContent.indexOf("Ясли-кормушка") !== -1, "название R5 FIX «Ясли-кормушка»");
      assert(tid(host, "shop-price-feeder").textContent.indexOf("60") !== -1, "цена кормушки на монетке");
      eq(feederCard.getAttribute("data-rarity"), "обычная", "редкость кормушки");
      click(tid(host, "shop-buy-feeder"), "Купить кормушку");
      eq(F.Economy.ownedCount(st, "feeder"), 1, "кормушка в собственности");
      eq(F.Economy.balance(st), 30, "списано 60 монет");
      assert(st.ledger.some(function (ev) { return ev && ev.type === "buy" && ev.itemId === "feeder" && ev.amount === -60; }), "покупка в журнале");
      var insts = F.Farm.Placement.getInstances(st);
      var feederInst = insts.filter(function (it) { return it.itemId === "feeder"; })[0];
      assert(feederInst, "кормушка добавлена в загон");
      assert(feederInst.slotId === "feeder_1" || feederInst.slotId === "feeder_2", "кормушка на якоре: " + feederInst.slotId);
      eq(F.Storage.load().owned.feeder, 1, "покупка сохранена");
      var delivery = tid(host, "shop-delivery");
      assert(delivery && !delivery.hidden, "подсказка доставки видна");
      assert(delivery.getAttribute("data-duration") === "1200", "доставка не-животного 1,2 с");
      assert(tid(host, "shop-delivery-title").textContent.indexOf("Дзынь") !== -1, "Дзынь");
      assert(tid(host, "shop-place-now"), "Расставить сейчас");
      assert(tid(host, "shop-place-later"), "Позже");
      var buyAgain = tid(host, "shop-buy-feeder");
      assert(buyAgain && buyAgain.disabled, "после покупки лимит 1 — кнопка выключена");
      assert(buyAgain.textContent.indexOf("Уже есть") !== -1, "подпись «Уже есть»");

      // нехватка на Ромашку (70 > 30)
      click(tid(host, "shop-cat-animal"), "Животные");
      assert(!tid(host, "shop-buy-sheep_romashka"), "кнопки Купить нет при нехватке");
      var miss = tid(host, "shop-missing-sheep_romashka");
      assert(miss && miss.textContent.indexOf("Ещё 40 монеток") !== -1, "Ещё 40 монеток: " + (miss && miss.textContent));
      var romCard = tid(host, "shop-item-sheep_romashka");
      ["shop-missing-sections-sheep_romashka", "shop-missing-repeat-sheep_romashka", "shop-missing-back-sheep_romashka"].forEach(function (bid) {
        var mb = tid(host, bid);
        assert(mb && romCard && romCard.contains(mb), "кнопка помощи прямо в карточке нехватки: " + bid);
        assert(mb && !mb.disabled, "кнопка помощи активна: " + bid);
      });
      assert(tid(host, "shop-limit-sheep_romashka").textContent.indexOf("1 из 6") !== -1, "лимит Ромашки 1 из 6");
      assert(tid(host, "shop-helper-missing"), "подсказка о нехватке");
      assert(tid(host, "shop-to-sections"), "кнопка К заданиям");
      assert(tid(host, "shop-repeat-helper"), "кнопка Повтор (прогулка)");
      assert(tid(host, "shop-back-helper"), "кнопка Назад в подсказке");
      eq(F.Economy.buy(st, F.Content.getCatalogById("sheep_romashka"), Date.now()).missing, 40, "canBuy: не хватает 40");

      click(tid(host, "shop-place-now"), "Расставить сейчас");
      assert(tid(host, "screen-pen"), "переход в загон");
      assert(tid(host, "pen-edit-btn").textContent === "Готово", "загон сразу в режиме расстановки");
      assert(tid(host, "pen-owned-panel").textContent.indexOf("Ясли-кормушка") !== -1, "кормушка в панели «Куплено в загоне»");
      assert(tid(host, "pen-owned-panel").textContent.indexOf("Ромашка") !== -1, "Ромашка в панели");
    });
  });

  test("App: настройки сохраняют звук/голос/движение/опасности", function () {
    var st = baseState({ claimGift: true });
    withApp({ state: st }, function (host) {
      click(tid(host, "menu-settings"), "Настройки");
      assert(tid(host, "screen-settings"), "экран настроек");
      var sound = tid(host, "set-sound");
      click(sound, "Звук");
      eq(st.settings.sound, false, "звук выключен");
      eq(sound.getAttribute("aria-checked"), "false", "aria-checked звука");
      var motion = tid(host, "set-motion");
      click(motion, "Меньше движения");
      eq(st.settings.reducedMotion, true, "движение уменьшено");
      assert(host.classList.contains("reduced-motion"), "класс reduced-motion на корне");
      var voice = tid(host, "set-voice");
      click(voice, "Голос");
      eq(st.settings.voice, false, "голос выключен");
      var danger = tid(host, "set-danger");
      click(danger, "Без опасностей");
      eq(st.settings.noDanger, true, "опасности выключены");
      var loaded = F.Storage.load();
      eq(loaded.settings.sound, false, "звук сохранён");
      eq(loaded.settings.voice, false, "голос сохранён");
      eq(loaded.settings.reducedMotion, true, "движение сохранено");
      eq(loaded.settings.noDanger, true, "опасности сохранены");
      click(tid(host, "settings-back-btn"), "Назад из настроек");
      assert(tid(host, "screen-menu"), "возврат в меню");
    });
  });

  test("App: «Взрослым» — экспорт, импорт и сброс с двойным подтверждением не бросают", function () {
    var st = baseState({ claimGift: true, completed: ["a-01"] });
    withApp({ state: st }, function (host) {
      click(tid(host, "menu-adults"), "Взрослым");
      assert(tid(host, "screen-adults"), "экран взрослым");
      var expArea = tid(host, "adults-export-text");
      assert(expArea && expArea.value.length > 20, "экспорт заполнен");
      var parsed = JSON.parse(expArea.value);
      eq(parsed.schemaVersion, 1, "версия схемы в экспорте");
      assert(parsed.completed["a-01"], "прогресс в экспорте");
      click(tid(host, "adults-export-copy"), "Копировать");
      assert(tid(host, "adults-export-download"), "кнопка скачивания есть");

      // корректный импорт
      var impArea = tid(host, "adults-import-text");
      impArea.value = expArea.value;
      click(tid(host, "adults-import-btn"), "Импортировать");
      var msg = tid(host, "adults-msg");
      assert(!msg.hidden && msg.textContent.indexOf("загружено") !== -1, "сообщение об успешном импорте: " + msg.textContent);
      assert(F.App.getState().completed["a-01"], "состояние после импорта содержит прогресс");

      // некорректный импорт — русская ошибка, состояние не меняется
      impArea.value = "{ это не json";
      click(tid(host, "adults-import-btn"), "Импортировать мусор");
      assert(!msg.hidden && msg.textContent.indexOf("Не получилось загрузить сохранение") !== -1, "ошибка импорта по-русски");
      assert(F.App.getState().completed["a-01"], "состояние не изменилось после ошибки");

      // сброс: двойное подтверждение
      click(tid(host, "adults-reset-btn"), "Сбросить прогресс");
      assert(tid(host, "adults-reset-q1"), "первый вопрос подтверждения");
      click(tid(host, "adults-reset-confirm1"), "Да, сбросить");
      assert(tid(host, "adults-reset-q2"), "второй вопрос подтверждения");
      click(tid(host, "adults-reset-confirm2"), "Да, удалить навсегда");
      var after = F.App.getState();
      eq(after.coins, 0, "баланс после сброса");
      eq(Object.keys(after.completed).length, 0, "завершения после сброса");
      eq(after.prizes.length, 0, "призы после сброса");
      assert(msg.textContent.indexOf("Прогресс сброшен") !== -1, "сообщение о сбросе");
      var loaded = F.Storage.load();
      eq(loaded.coins, 0, "сохранение очищено");
      eq(Object.keys(loaded.completed).length, 0, "прогресс в сохранении очищен");
    });
  });

  test("App: перезапуск сохраняет прогресс, монеты и покупку кормушки", function () {
    F.Storage.reset();
    var host1 = makeHost();
    var id = null;
    var host2 = null;
    try {
      F.App.init({ root: host1 });
      var st1 = F.App.getState();
      eq(F.Economy.balance(st1), 50, "подарок при первом запуске");
      F.App.showScreen("sections");
      click(tid(host1, "section-start-n1"), "Начать раздел n1");
      var cur = F.App.getCurrent();
      id = cur.exerciseId;
      answerCorrect(host1, cur.instance);
      eq(F.Economy.balance(st1), 50, "до сбора — только подарок");
      collectAllCoins(host1);
      eq(F.Economy.balance(st1), 70, "подарок 50 + ответ 20");
      click(q(host1, ".fg-next"), "Дальше");
      assert(tid(host1, "screen-exercise"), "следующее задание серии");
      F.App.exitExercise();
      assert(tid(host1, "screen-sections"), "возврат к заданиям");

      F.App.showScreen("shop", { from: "pen" });
      click(tid(host1, "shop-cat-upgrade"), "Постройки и улучшения");
      click(tid(host1, "shop-buy-feeder"), "Купить кормушку");
      eq(F.Economy.balance(F.App.getState()), 10, "70 − 60 = 10 монет");
      eq(F.Economy.ownedCount(F.App.getState(), "feeder"), 1, "кормушка куплена");
      F.App.destroy();
      removeHost(host1);
      host1 = null;

      host2 = makeHost();
      F.App.init({ root: host2 });
      var st2 = F.App.getState();
      assert(st2.completed[id], "завершение сохранилось после перезапуска");
      eq(F.Economy.balance(st2), 10, "баланс сохранился");
      eq(F.Economy.ownedCount(st2, "feeder"), 1, "собственность сохранилась");
      var insts = F.Farm.Placement.getInstances(st2);
      assert(insts.some(function (it) { return it.itemId === "feeder"; }), "кормушка стоит в загоне после перезапуска");
      eq(F.App.getCurrent().screen, "menu", "старт с меню");
      assert(tid(host2, "menu-continue").textContent === "Продолжить", "кнопка Продолжить при сохранённом прогрессе");
      assert(tid(host2, "menu-note").textContent.indexOf("Монетки: 10") !== -1, "монеты на меню");
      eq(F.Economy.balance(st2), 10, "повторный запуск в тот же день не даёт второй подарок");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      if (host1) removeHost(host1);
      if (host2) removeHost(host2);
      F.Storage.reset();
    }
  });

  test("App: «Повторить» после 25/25 запускает серию завершённых id, +10 за первую попытку, first не дублируется", function () {
    var st = baseState({ claimGift: true, completed: completedIds(25) });
    eq(F.Progress.countCompleted(st, "a"), 25, "25 из 25 до повтора");
    var coinsBefore = F.Economy.balance(st);
    withApp({ state: st }, function (host) {
      F.App.showScreen("sections");
      var repeatBtn = tid(host, "section-start-a");
      eq(repeatBtn.textContent, "Повторить", "кнопка пройденного раздела — «Повторить»");
      click(repeatBtn, "Повторить");
      assert(tid(host, "screen-exercise"), "экран упражнения, а не приза");
      assert(!tid(host, "screen-prize"), "экран приза не показан");
      var cur = F.App.getCurrent();
      eq(cur.screen, "exercise", "текущий экран exercise");
      assert(cur.repeat === true, "признак повтора");
      var series = st.series;
      assert(series && series.sectionId === "a", "серия раздела a");
      assert(series.ids.length >= 3 && series.ids.length <= 6, "размер серии 3–6: " + series.ids.length);
      var seen = {};
      series.ids.forEach(function (id) {
        assert(!seen[id], "id без дублей: " + id);
        seen[id] = true;
        assert(F.Progress.isCompleted(st, id), "id серии завершён: " + id);
      });
      eq(cur.exerciseId, series.ids[0], "первый id серии");
      var id = cur.exerciseId;
      var firstBefore = countFirstEvents(st, id);
      eq(firstBefore, 1, "первое событие уже было");
      answerCorrect(host, cur.instance);
      eq(F.Economy.balance(st), coinsBefore, "до сбора баланс не изменился");
      assert(st.pendingCoins.length >= 2, "pending повтора создан кусочками");
      eq(st.pendingCoins[0].id, "pc:" + id + ":walk:" + st.pendingCoins[0].createdAt + ":1", "id первого кусочка повтора");
      eq(F.Economy.pendingTotal(st), 10, "pending повтора +10");
      var walkCoin = q(host, '[data-testid="pending-coin"]');
      assert(walkCoin, "монетка повтора в DOM");
      var walkNominal = Number(walkCoin.getAttribute("data-coin-nominal"));
      eq(walkCoin.getAttribute("aria-label"), "Монетка " + walkNominal, "номинал кусочка повтора");
      var walkPieces = st.pendingCoins.length;
      collectAllCoins(host);
      eq(F.Economy.balance(st), coinsBefore + 10, "повтор с первой попытки даёт +10");
      eq(countFirstEvents(st, id), firstBefore, "first:<id> не дублируется");
      eq(countFirstEvents(st, id), 1, "first-событие одно");
      var walk = st.ledger.filter(function (ev) { return ev && ev.type === "walk" && ev.exerciseId === id; });
      eq(walk.length, walkPieces, "walk-события повтора по числу кусочков");
      eq(walk.reduce(function (a, e) { return a + e.amount; }, 0), 10, "walk в сумме 10");
      eq(st.completed[id].attempts, 2, "число попыток увеличено");
      eq(st.completed[id].firstTry, true, "firstTry записи не перезаписан");
      assert(tid(host, "exercise-reward-text").textContent.indexOf("+10") !== -1, "показана награда +10");
      assert(!tid(host, "exercise-prize-note"), "сообщения о призе нет");
      click(q(host, ".fg-next"), "Дальше");
      assert(tid(host, "screen-exercise"), "следующее задание повтора");
      assert(!tid(host, "screen-prize"), "приз не показан");
      eq(st.series.index, 1, "серия продвинулась");
      click(tid(host, "exercise-top-back"), "Назад");
      assert(tid(host, "screen-sections"), "возврат к заданиям");
      click(tid(host, "section-start-a"), "Повторить снова");
      eq(F.App.getCurrent().screen, "exercise", "снова упражнение");
      eq(F.App.getCurrent().series.index, 1, "серия повтора продолжена");
      eq(F.App.getCurrent().exerciseId, st.series.ids[1], "следующая позиция серии");
    });
  });

  test("App: повтор при частичном прогрессе и дневной лимит 100 монет на повторы", function () {
    var st = baseState({ claimGift: true, completed: ["a-01", "a-02", "a-03"] });
    withApp({ state: st }, function (host) {
      F.App.showScreen("sections");
      eq(tid(host, "section-start-a").textContent, "Продолжить", "при частичном прогрессе основная кнопка — Продолжить");
      var repBtn = tid(host, "section-repeat-a");
      assert(repBtn, "кнопка «Повторить пройденное» при частичном прогрессе");
      click(repBtn, "Повторить пройденное");
      assert(tid(host, "screen-exercise"), "экран упражнения");
      var cur = F.App.getCurrent();
      assert(cur.repeat === true, "признак повтора");
      eq(st.series.ids.length, 3, "серия из 3 завершённых");
      st.series.ids.forEach(function (id) {
        assert(["a-01", "a-02", "a-03"].indexOf(id) !== -1, "только завершённые id: " + id);
      });
      var coins1 = F.Economy.balance(st);
      answerCorrect(host, cur.instance);
      eq(F.Economy.pendingTotal(st), 10, "повтор ждёт сбора (10)");
      collectAllCoins(host);
      eq(F.Economy.balance(st), coins1 + 10, "первый повтор в день даёт +10");

      var base = Date.now() + 1000;
      var added = 0;
      for (var i = 0; i < 20 && added < 90; i++) {
        var r = F.Economy.rewardExercise(st, { exerciseId: "a-01", section: "a", firstTry: true, isRepeat: true, now: base + i * 1000 });
        added += r.amount;
        if (r.pendingCoins.length) F.Economy.collectAllPending(st, base + i * 1000);
      }
      eq(added, 90, "добрали дневной лимит повторов до 100");
      assert(F.Economy.verify(st).ok, "verify после повторов: " + F.Economy.verify(st).errors.join("; "));
      var coins2 = F.Economy.balance(st);
      click(q(host, ".fg-next"), "Дальше");
      assert(tid(host, "screen-exercise"), "второе задание повтора");
      var cur2 = F.App.getCurrent();
      var id2 = cur2.exerciseId;
      var first2 = countFirstEvents(st, id2);
      answerCorrect(host, cur2.instance);
      eq(F.Economy.balance(st), coins2, "при дневном лимите повтор даёт 0");
      eq(st.pendingCoins.length, 0, "при лимите монетка не создаётся");
      eq(countFirstEvents(st, id2), first2, "first-событие не дублируется");
      assert(tid(host, "exercise-reward-text").textContent.indexOf("0 монеток") !== -1, "показано 0 монеток");
    });
  });

  test("App: на упражнении одна кнопка «Назад» и нейтральная плашка праздника без суммы", function () {
    var st = baseState({ claimGift: true });
    withApp({ state: st }, function (host) {
      F.App.showScreen("sections");
      click(tid(host, "section-start-n1"), "Начать раздел n1");
      var cur = F.App.getCurrent();
      var innerBack = q(host, ".fg-exercise .fg-back");
      assert(innerBack, "внутренняя кнопка движка есть в DOM");
      assert(window.getComputedStyle(innerBack).display === "none", "внутренняя «Назад» скрыта оболочкой");
      var topBack = tid(host, "exercise-top-back");
      assert(topBack, "верхняя кнопка «Назад»");
      assert(window.getComputedStyle(topBack).display !== "none", "верхняя «Назад» видна");
      answerCorrect(host, cur.instance);
      var coinEl = q(host, ".fg-celebrate .fg-celebrate-coin");
      assert(coinEl, "плашка праздника на месте");
      assert(!/Награда|монет/i.test(coinEl.textContent), "в плашке движка нет суммы награды: " + coinEl.textContent);
      var rewardText = tid(host, "exercise-reward-text");
      assert(rewardText && rewardText.textContent.indexOf("+20") !== -1, "фактическую награду показывает оболочка");
    });
  });

  test("App: загон — подписи якорей рисуются поверх спрайтов в режиме расстановки", function () {
    var st = baseState({ claimGift: true });
    withApp({ state: st }, function (host) {
      F.App.showScreen("pen", { edit: true });
      assert(tid(host, "screen-pen"), "экран загона");
      var view = F.App.getView();
      assert(view, "canvas-вид создан");
      view.draw();
      var dbg = view.getDebugState();
      assert(dbg.edit === true, "режим расстановки включён");
      var order = dbg.drawOrder || [];
      var si = order.indexOf("sprites");
      var ai = order.indexOf("anchors");
      assert(si !== -1 && ai !== -1, "в порядке отрисовки есть спрайты и якоря: " + JSON.stringify(order));
      assert(ai > si, "якоря и подписи рисуются после спрайтов (поверх): " + JSON.stringify(order));

      F.App.showScreen("pen");
      var view2 = F.App.getView();
      view2.draw();
      var order2 = view2.getDebugState().drawOrder || [];
      assert(order2.indexOf("sprites") !== -1, "спрайты рисуются");
      assert(order2.indexOf("anchors") === -1, "без расстановки якоря не рисуются");

      var map = F.Farm.PEN_MAP;
      var start = map.sprites.sheep_romashka.start;
      assert(map.isInPolygon(start, map.roamArea), "старт Ромашки внутри roamArea");
    });
  });

  test("App: экран фермы — карта ≥ 2/3 площади на 1280×720 и 390×844, без прокрутки, тап по загону работает", function () {
    var sizes = [[1280, 720, "app-farm-probe"], [390, 844, "app-farm-probe-tall"]];
    var style = document.createElement("style");
    style.textContent = ".app-farm-probe .app-farm { height: 720px !important; } .app-farm-probe-tall .app-farm { height: 844px !important; }";
    document.head.appendChild(style);
    try {
      sizes.forEach(function (spec) {
        var W = spec[0], H = spec[1], cls = spec[2];
        var host = makeHost();
        host.classList.add(cls);
        host.style.width = W + "px";
        host.style.height = H + "px";
        host.style.overflow = "hidden";
        try {
          var st = baseState({ claimGift: true });
          F.App.init({ root: host, state: st });
          F.App.showScreen("farm");
          var screen = tid(host, "screen-farm");
          var scene = tid(host, "farm-scene");
          var canvas = tid(host, "farm-canvas");
          assert(screen && scene && canvas, "элементы экрана фермы");
          var sRect = screen.getBoundingClientRect();
          var sceneRect = scene.getBoundingClientRect();
          eq(Math.round(sRect.width), W, "ширина экрана фермы " + W);
          eq(Math.round(sRect.height), H, "высота экрана фермы " + H);
          var share = (sceneRect.width * sceneRect.height) / (W * H);
          assert(share >= 2 / 3, "карта ≥ 2/3 площади " + W + "×" + H + ": " + share.toFixed(3));
          var cRect = canvas.getBoundingClientRect();
          assert(cRect.width >= sceneRect.width - 8, "canvas по ширине заполняет сцену");
          assert(cRect.height >= sceneRect.height - 8, "canvas по высоте заполняет сцену");
          assert(screen.scrollHeight <= screen.clientHeight + 1, "нет вертикальной прокрутки (" + W + "×" + H + "): " + screen.scrollHeight + " vs " + screen.clientHeight);
          assert(screen.scrollWidth <= screen.clientWidth + 1, "нет горизонтальной прокрутки (" + W + "×" + H + "): " + screen.scrollWidth + " vs " + screen.clientWidth);

          var topbar = q(host, ".app-topbar");
          var actions = q(host, ".app-farm-actions");
          var tbRect = topbar.getBoundingClientRect();
          var actRect = actions.getBoundingClientRect();
          assert(tbRect.height <= 58, "верхняя панель не выше ~56 px: " + tbRect.height);
          assert(sceneRect.top >= tbRect.bottom - 1, "карта под шапкой");
          assert(share >= 0.85, "карта ≥ 0.85 площади (M9-2): " + share.toFixed(3));
          assert(actRect.top >= sceneRect.top + sceneRect.height * 0.8, "кнопки — плавающая панель у нижнего края карты: " + actRect.top + " vs " + sceneRect.top);
          assert(sceneRect.bottom >= actRect.bottom - 1, "карта уходит под плавающие кнопки до края экрана");
          assert(actRect.bottom <= sRect.bottom + 1, "кнопки внизу в пределах экрана");

          ["farm-pen-btn", "farm-sections-btn", "farm-shop-btn"].forEach(function (id) {
            var b = tid(host, id);
            assert(b, "кнопка " + id);
            var r = b.getBoundingClientRect();
            assert(r.height >= 55.5, id + ": высота ≥ 56 px: " + r.height);
            assert(r.width >= 55.5, id + ": ширина ≥ 56 px: " + r.width);
            assert(r.bottom <= sRect.bottom + 1, id + " целиком в экране");
            assert(r.right <= sRect.right + 1 && r.left >= sRect.left - 1, id + " не вылезает по горизонтали");
          });

          // тап по загону в новой геометрии (загон c7..11, r10..13; сетка 12×16 с безопасным отступом)
          var OL = F.App.getView().getDebugState().overview;
          var px = cRect.left + 9.5 * OL.cellW;
          var py = cRect.top + 12.5 * OL.cellH;
          firePointerOn(canvas, "pointerdown", px, py, 101);
          firePointerOn(canvas, "pointerup", px, py, 101);
          eq(F.App.getCurrent().screen, "pen", "тап по загону открывает загон (" + W + "×" + H + ")");
          assert(tid(host, "screen-pen"), "экран загона показан");
        } finally {
          try { F.App.destroy(); } catch (e) {}
          removeHost(host);
        }
      });
    } finally {
      if (style.parentNode) style.parentNode.removeChild(style);
    }
  });

  // ======================= M2-E: разделы в/г, multi, Пифагор =======================

  test("App: старт серии «в» после 25/25 «б» и решение choice через UI", function () {
    var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25]]) });
    eq(F.Progress.countCompleted(st, "b"), 25, "b 25/25");
    withApp({ state: st }, function (host) {
      F.App.showScreen("sections");
      var c = tid(host, "section-c");
      assert(c && c.getAttribute("data-unlocked") === "true", "раздел c открыт после 25/25 b");
      eq(tid(host, "section-start-c").textContent, "Начать", "кнопка раздела c — Начать");
      assert(!tid(host, "section-start-c").disabled, "кнопка c активна");
      var d = tid(host, "section-d");
      assert(d && d.getAttribute("data-unlocked") === "false", "d ещё закрыт до 25/25 c");
      var coinsBefore = F.Economy.balance(st);
      click(tid(host, "section-start-c"), "Начать раздел c");
      assert(tid(host, "screen-exercise"), "экран упражнения c");
      var cur = F.App.getCurrent();
      eq(cur.screen, "exercise", "текущий экран exercise");
      var series = st.series;
      assert(series && series.sectionId === "c", "серия раздела c");
      assert(series.ids.length >= 3 && series.ids.length <= 6, "серия 3–6 разных id: " + series.ids.length);
      series.ids.forEach(function (id) {
        assert(/^c-(0[1-9]|1[0-9]|2[0-5])$/.test(id), "id раздела c: " + id);
        assert(!st.completed[id], "id ещё не завершён: " + id);
      });
      eq(cur.exerciseId, series.ids[0], "первое задание серии");
      eq(cur.repeat, false, "обычная серия, не повтор");
      var id = cur.exerciseId;
      assert(cur.instance && cur.instance.prompt, "instance сгенерирован");
      answerCorrect(host, cur.instance);
      assert(st.completed[id], "упражнение c отмечено завершённым");
      eq(st.completed[id].firstTry, true, "firstTry true");
      eq(F.Economy.balance(st), coinsBefore, "до сбора баланс не изменился");
      assert(st.pendingCoins.length >= 2, "кусочки ждут сбора");
      eq(F.Economy.pendingTotal(st), 20, "награда 20 ждёт сбора");
      collectAllCoins(host);
      eq(F.Economy.balance(st), coinsBefore + 20, "награда +20 за первое прохождение");
      eq(countFirstEvents(st, id), 1, "одно first-событие");
      var reward = tid(host, "exercise-reward-text");
      assert(reward && reward.textContent.indexOf("+20") !== -1, "награда +20 показана");
      var loaded = F.Storage.load();
      assert(loaded.completed[id], "завершение c сохранено");
      click(q(host, ".fg-next"), "Дальше");
      assert(tid(host, "screen-exercise"), "переход к следующему заданию");
    });
  });

  test("App: упражнение multi (в-25) — отметить несколько, «Проверить», +20 с первой попытки", function () {
    var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25]]) });
    withApp({ state: st }, function (host) {
      openExercise(st, "c", "c-25");
      assert(tid(host, "screen-exercise"), "экран упражнения");
      var cur = F.App.getCurrent();
      eq(cur.exerciseId, "c-25", "упражнение c-25");
      var inst = cur.instance;
      eq(inst.mode, "multi", "режим multi");
      assert(inst.correctIds.length >= 2 && inst.correctIds.length < inst.options.length, "верных 2..n-1");
      assert(q(host, ".fg-multi"), "движок multi смонтирован");
      eq(host.querySelectorAll(".fg-multi-option").length, inst.options.length, "все варианты на экране");
      var check = q(host, ".fg-multi-check");
      assert(check && check.disabled, "Проверить неактивна без выбора");
      var coinsBefore = F.Economy.balance(st);
      var firstCorrect = q(host, '.fg-multi-option[data-option-id="' + inst.correctIds[0] + '"]');
      click(firstCorrect, "верный вариант");
      assert(!check.disabled, "Проверить активна после выбора");
      assert(!st.completed["c-25"], "тап по варианту не завершает упражнение");
      inst.correctIds.slice(1).forEach(function (id) {
        click(q(host, '.fg-multi-option[data-option-id="' + id + '"]'), "верный вариант " + id);
      });
      click(check, "Проверить");
      if (F.App && typeof F.App._debugFinishCoinDrop === "function") F.App._debugFinishCoinDrop();
      assert(st.completed["c-25"], "c-25 завершено");
      eq(st.completed["c-25"].firstTry, true, "firstTry true при 0 ошибок");
      eq(F.Economy.balance(st), coinsBefore, "до сбора без изменений");
      assert(st.pendingCoins.length >= 2, "pending создан кусочками");
      collectAllCoins(host);
      eq(F.Economy.balance(st), coinsBefore + 20, "+20 за 0 ошибок");
      eq(countFirstEvents(st, "c-25"), 1, "одно first-событие");
      assert(tid(host, "exercise-reward-text").textContent.indexOf("+20") !== -1, "показано +20");
      check.click();
      eq(F.Economy.balance(st), coinsBefore + 20, "повторный клик не начисляет");
      eq(countFirstEvents(st, "c-25"), 1, "событие по-прежнему одно");
    });
  });

  test("App: multi после ошибки даёт +10; d-23 с таблицей Пифагора W5", function () {
    var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25], ["c", 25]]) });
    withApp({ state: st }, function (host) {
      openExercise(st, "d", "d-23");
      var cur = F.App.getCurrent();
      eq(cur.exerciseId, "d-23", "упражнение d-23");
      var inst = cur.instance;
      eq(inst.mode, "multi", "d-23 multi");
      eq(host.querySelectorAll(".fg-w5-prod").length, 100, "100 клеток таблицы Пифагора");
      eq(host.querySelectorAll(".fg-w5-head").length, 20, "20 заголовков 1–10");
      var w5 = q(host, ".fg-w5");
      assert(w5 && /Пифагор/i.test(w5.getAttribute("aria-label") || ""), "aria-label таблицы Пифагора");
      var coinsBefore = F.Economy.balance(st);
      var wrongOpt = inst.options.filter(function (o) { return inst.correctIds.indexOf(o.id) < 0; })[0];
      click(q(host, '.fg-multi-option[data-option-id="' + wrongOpt.id + '"]'), "неверный вариант");
      click(q(host, ".fg-multi-check"), "Проверить неверный набор");
      assert(!st.completed["d-23"], "после ошибки не завершено");
      eq(F.Economy.balance(st), coinsBefore, "ошибка не начисляет");
      var fb = q(host, ".fg-feedback");
      assert(fb && !fb.hidden && fb.textContent.indexOf("Попробуем ещё раз") !== -1, "мягкая обратная связь");
      var wrongEl = q(host, '.fg-multi-option[data-option-id="' + wrongOpt.id + '"]');
      assert(wrongEl.classList.contains("fg-wrong") && wrongEl.disabled, "неверный вариант погашен и отключён");
      answerCorrect(host, inst);
      assert(st.completed["d-23"], "d-23 завершено после ошибки");
      eq(st.completed["d-23"].firstTry, false, "firstTry false после ошибки");
      eq(F.Economy.balance(st), coinsBefore, "до сбора +0");
      assert(st.pendingCoins.length >= 2, "pending после ошибки создан кусочками");
      eq(F.Economy.pendingTotal(st), 10, "pending +10");
      var afterErrCoin = q(host, '[data-testid="pending-coin"]');
      assert(afterErrCoin, "монетка после ошибки в DOM");
      var errNominal = Number(afterErrCoin.getAttribute("data-coin-nominal"));
      eq(afterErrCoin.getAttribute("aria-label"), "Монетка " + errNominal, "номинал кусочка после ошибки");
      collectAllCoins(host);
      eq(F.Economy.balance(st), coinsBefore + 10, "после ошибки награда +10");
      assert(tid(host, "exercise-reward-text").textContent.indexOf("+10") !== -1, "показано +10");
      eq(countFirstEvents(st, "d-23"), 1, "одно first-событие");
    });
  });

  test("App: таблица Пифагора d-17 и d-19 — sequence skin table, решаются через UI", function () {
    var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25], ["c", 25]]) });
    withApp({ state: st }, function (host) {
      openExercise(st, "d", "d-17");
      var cur = F.App.getCurrent();
      var inst = cur.instance;
      eq(inst.mode, "sequence", "d-17 sequence");
      eq(inst.skin, "table", "скин table");
      assert(q(host, ".fg-sequence.fg-skin-table"), "класс fg-skin-table");
      assert(host.querySelectorAll(".fg-seq-cell").length >= 3, "клетки sequence");
      assert(host.querySelectorAll(".fg-slot-label").length >= 1, "подписи слотов");
      var w5 = q(host, ".fg-w5");
      assert(w5 && /Пифагор/i.test(w5.getAttribute("aria-label") || ""), "опора — таблица Пифагора");
      eq(host.querySelectorAll(".fg-w5-prod").length, 100, "100 клеток W5");
      assert(host.querySelectorAll(".fg-w5-missing").length >= 1, "есть пропуски «?» в таблице");
      var coinsBefore = F.Economy.balance(st);
      answerCorrect(host, inst);
      assert(st.completed["d-17"], "d-17 завершено");
      eq(F.Economy.balance(st), coinsBefore, "до сбора +0");
      collectAllCoins(host);
      eq(F.Economy.balance(st), coinsBefore + 20, "+20 за d-17");

      openExercise(st, "d", "d-19");
      var cur2 = F.App.getCurrent();
      eq(cur2.instance.mode, "sequence", "d-19 sequence");
      eq(cur2.instance.skin, "table", "d-19 table");
      assert(q(host, ".fg-sequence.fg-skin-table"), "таблица у d-19");
      eq(host.querySelectorAll(".fg-w5-prod").length, 100, "W5 Пифагор у d-19");
      var coins2 = F.Economy.balance(st);
      answerCorrect(host, cur2.instance);
      assert(st.completed["d-19"], "d-19 завершено");
      eq(F.Economy.balance(st), coins2, "до сбора d-19 +0");
      collectAllCoins(host);
      eq(F.Economy.balance(st), coins2 + 20, "+20 за d-19");
    });
  });

  test("App: 25/25 раздела «в» — приз «Гармонь-трёхрядка», сад, открытие «г»", function () {
    var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25], ["c", 24]]) });
    eq(F.Progress.countCompleted(st, "c"), 24, "24 из 25 до теста");
    withApp({ state: st }, function (host) {
      F.App.showScreen("sections");
      eq(tid(host, "section-progress-c").textContent.indexOf("24 из 25") !== -1, true, "прогресс c 24 из 25");
      click(tid(host, "section-start-c"), "Продолжить раздел c");
      assert(tid(host, "screen-exercise"), "экран упражнения");
      var cur = F.App.getCurrent();
      eq(cur.exerciseId, "c-25", "осталось c-25");
      answerCorrect(host, cur.instance);
      eq(F.Progress.countCompleted(st, "c"), 25, "25 из 25 c");
      assert(st.prizes.indexOf("prize_garmon") !== -1, "приз c выдан");
      assert(st.unlockedZones.indexOf("garden") !== -1, "зона garden открыта (приз c)");
      var note = tid(host, "exercise-prize-note");
      assert(note && note.textContent.indexOf("Гармонь") !== -1, "сообщение о призе в упражнении");
      click(q(host, ".fg-next"), "Дальше");
      assert(tid(host, "screen-prize"), "экран приза");
      assert(tid(host, "prize-name").textContent.indexOf("Гармонь-трёхрядка") !== -1, "название приза c");
      var zonesText = tid(host, "prize-zones");
      assert(zonesText && zonesText.textContent.indexOf("Сад") !== -1, "открытые зоны c перечислены");
      assert(tid(host, "prize-album-btn"), "кнопка В альбом на экране приза");
      assert(tid(host, "prize-farm-btn"), "кнопка На ферму");
      click(tid(host, "prize-sections-btn"), "К заданиям");
      assert(tid(host, "section-d").getAttribute("data-unlocked") === "true", "раздел d открылся после 25/25 c");
      assert(!tid(host, "section-start-d").disabled, "кнопка d активна");
      assert(tid(host, "section-done-c"), "отметка о пройденном разделе c");
      eq(tid(host, "section-lock-e").textContent.indexOf("«ж»") !== -1, true, "e закрыт до 25/25 «ж»");
      assert(tid(host, "section-f").getAttribute("data-unlocked") === "true", "f открыт всегда");
      eq(F.App.startSection("e"), false, "e ещё закрыт до 25/25 d");
    });
  });

  test("App: 25/25 раздела «г» — Яблоня-сотня, пасека; открывается «д», f открыт всегда", function () {
    var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25], ["c", 25], ["d", 24]]) });
    withApp({ state: st }, function (host) {
      F.App.showScreen("sections");
      assert(tid(host, "section-d").getAttribute("data-unlocked") === "true", "d открыт после c");
      click(tid(host, "section-start-d"), "Продолжить раздел d");
      assert(tid(host, "screen-exercise"), "экран упражнения d");
      var cur = F.App.getCurrent();
      eq(cur.exerciseId, "d-25", "осталось d-25");
      answerCorrect(host, cur.instance);
      eq(F.Progress.countCompleted(st, "d"), 25, "25 из 25 d");
      assert(st.prizes.indexOf("prize_yablonya") !== -1, "приз d выдан");
      assert(st.unlockedZones.indexOf("apiary") !== -1, "зона apiary открыта");
      assert(tid(host, "exercise-prize-note").textContent.indexOf("Яблоня-сотня") !== -1, "сообщение о призе d");
      click(q(host, ".fg-next"), "Дальше");
      assert(tid(host, "screen-prize"), "экран приза d");
      assert(tid(host, "prize-name").textContent.indexOf("Яблоня-сотня") !== -1, "название приза d");
      var zonesText = tid(host, "prize-zones");
      assert(zonesText && zonesText.textContent.indexOf("Пасека") !== -1, "открытые зоны d перечислены");
      click(tid(host, "prize-sections-btn"), "К заданиям");
      var eCard = tid(host, "section-e");
      assert(eCard && eCard.getAttribute("data-unlocked") === "true", "раздел e (д) открылся после 25/25 d");
      assert(!tid(host, "section-start-e").disabled, "кнопка e активна");
      assert(tid(host, "section-start-e").textContent === "Начать", "кнопка e — Начать");
      var fCard = tid(host, "section-f");
      assert(fCard && fCard.getAttribute("data-unlocked") === "true", "раздел f открыт всегда");
      assert(!tid(host, "section-start-f").disabled, "кнопка f активна");
    });
  });

  // ======================= M2-E: полный магазин, доставка, загон, альбом =======================

  test("App: магазин M3 — категории 116, «Для животных», витрина призов, фильтр зон, закрытые товары", function () {
    var st = baseState({ claimGift: true });
    eq(F.Economy.balance(st), 50, "старт с 50 монетками");
    withApp({ state: st }, function (host) {
      F.App.showScreen("shop", { from: "farm" });
      var labels = { animal: "Животные", upgrade: "Постройки и улучшения", treat: "Лакомства", decor: "Декор", animal_upgrade: "Для животных", prizes: "Призы" };
      Object.keys(labels).forEach(function (key) {
        var tab = tid(host, "shop-cat-" + key);
        assert(tab, "вкладка " + key);
        eq(tab.textContent, labels[key], "подпись вкладки " + key);
      });
      // по умолчанию — «Животные», все зоны
      eq(host.querySelectorAll(".shop-card").length, 17, "17 животных в каталоге");
      var chick = tid(host, "shop-item-chick");
      assert(chick && chick.getAttribute("data-available") === "false", "цыплёнок закрыт до раздела a");
      assert(chick.classList.contains("is-closed"), "закрытая карточка — силуэт");
      assert(!tid(host, "shop-buy-chick"), "у закрытого товара нет кнопки покупки");
      assert(!tid(host, "shop-price-chick"), "у закрытого товара нет цены");
      assert(tid(host, "shop-lock-chick").textContent.indexOf("«а»") !== -1, "причина: раздел «а»");
      var rabbit = tid(host, "shop-item-rabbit");
      assert(rabbit.getAttribute("data-available") === "false", "кролик закрыт до раздела е");
      assert(tid(host, "shop-lock-rabbit").textContent.indexOf("«е»") !== -1, "кролик откроется после раздела «е»");
      assert(tid(host, "shop-lock-rabbit").textContent.indexOf("Скоро") === -1, "без «Скоро»");
      // доступные товары загона
      var goat = tid(host, "shop-item-goat");
      assert(goat.getAttribute("data-available") === "true", "козочка доступна со старта");
      assert(tid(host, "shop-price-goat").textContent.indexOf("80") !== -1, "цена козочки на монетке");
      assert(tid(host, "shop-missing-goat").textContent.indexOf("Ещё 30 монеток") !== -1, "не хватает 30 на козочку");
      assert(!tid(host, "shop-buy-goat"), "при нехватке нет кнопки покупки");
      assert(tid(host, "shop-missing-sheep_romashka").textContent.indexOf("Ещё 20 монеток") !== -1, "не хватает 20 на Ромашку");
      // фильтр зон
      click(tid(host, "shop-zone-pen"), "Зона pen");
      eq(host.querySelectorAll(".shop-card").length, 3, "в зоне pen 3 животных");
      click(tid(host, "shop-zone-coop"), "Зона coop");
      eq(host.querySelectorAll(".shop-card").length, 3, "в зоне coop 3 животных");
      click(tid(host, "shop-zone-all"), "Все зоны");
      eq(host.querySelectorAll(".shop-card").length, 17, "снова 17 животных");
      // постройки
      click(tid(host, "shop-cat-upgrade"), "Постройки и улучшения");
      eq(host.querySelectorAll(".shop-card").length, 70, "70 улучшений");
      // лакомства
      click(tid(host, "shop-cat-treat"), "Лакомства");
      eq(host.querySelectorAll(".shop-card").length, 8, "8 лакомств");
      assert(tid(host, "shop-zone-farm"), "фильтр лакомств — farm");
      assert(!tid(host, "shop-zone-pen"), "у лакомств нет зоны pen");
      var ginger = tid(host, "shop-item-treat_gingerbread");
      assert(ginger.getAttribute("data-available") === "false", "Медовые пряники закрыты до раздела ж");
      assert(!tid(host, "shop-buy-treat_gingerbread"), "Медовые пряники нельзя купить до раздела ж");
      assert(tid(host, "shop-lock-treat_gingerbread").textContent.indexOf("«ж»") !== -1, "причина: после раздела ж");
      var carrots = tid(host, "shop-item-treat_carrots");
      assert(carrots.getAttribute("data-available") === "true", "морковки доступны (Ромашка есть)");
      eq(tid(host, "shop-buy-treat_carrots").textContent, "Купить за 40", "кнопка покупки лакомства");
      // декор
      click(tid(host, "shop-cat-decor"), "Декор");
      eq(host.querySelectorAll(".shop-card").length, 9, "9 декора");
      // для животных (M3)
      click(tid(host, "shop-cat-animal_upgrade"), "Для животных");
      eq(host.querySelectorAll(".shop-card").length, 12, "12 товаров для животных");
      assert(tid(host, "shop-zone-farm"), "фильтр «Для животных» — farm");
      assert(!tid(host, "shop-zone-pen"), "у «Для животных» нет зон");
      var bell = tid(host, "shop-item-animal_bell");
      assert(bell && bell.getAttribute("data-available") === "true", "колокольчик доступен (Ромашка есть)");
      assert(tid(host, "shop-price-animal_bell").textContent.indexOf("60") !== -1, "цена колокольчика 60");
      assert(tid(host, "shop-missing-animal_bell").textContent.indexOf("Ещё 10 монеток") !== -1, "на колокольчик не хватает 10 монеток");
      // призы
      click(tid(host, "shop-cat-prizes"), "Призы");
      eq(host.querySelectorAll(".shop-card-prize").length, 9, "витрина 9 призов");
      eq(host.querySelectorAll(".shop-buy").length, 0, "призы не продаются — кнопок покупки нет");
      eq(tid(host, "shop-prize-status-prize_veterok").textContent, "Не получен", "приз a не получен");
      var hasNotSale = false;
      var prizeCards = host.querySelectorAll(".shop-card-prize");
      for (var pi = 0; pi < prizeCards.length; pi++) {
        if (prizeCards[pi].textContent.indexOf("Не продаётся") !== -1) hasNotSale = true;
      }
      assert(hasNotSale, "подпись «Не продаётся» у призов");
      // 17 + 70 + 8 + 9 + 12 = 116
      eq(17 + 70 + 8 + 9 + 12, F.Content.getCatalogList().length, "категории дают 116 позиций");
      // прямой вызов покупки закрытого товара отклоняется до списания
      var bal = F.Economy.balance(st);
      var r0 = F.App.buyItem("treat_gingerbread");
      eq(r0.ok, false, "Медовые пряники нельзя купить до раздела ж");
      eq(r0.reason, "unavailable", "причина unavailable");
      var r1 = F.App.buyItem("cow_zorka");
      eq(r1.ok, false, "корова закрытой зоны не покупается");
      var r2 = F.App.buyItem("rabbit");
      eq(r2.ok, false, "кролик закрытого раздела не покупается");
      eq(F.Economy.balance(st), bal, "баланс не изменился");
      eq(F.Economy.ownedCount(st, "treat_gingerbread"), 0, "пряники не куплены");
      eq(countBuyEvents(st, "treat_gingerbread"), 0, "события покупки нет");
      // кнопки помощи — прямо в карточке нехватки, видны без прокрутки до конца списка
      click(tid(host, "shop-cat-animal"), "Животные");
      var romCard = tid(host, "shop-item-sheep_romashka");
      var cardGo = tid(host, "shop-missing-sections-sheep_romashka");
      assert(cardGo && romCard && romCard.contains(cardGo), "«К заданиям» прямо в карточке нехватки");
      var cardRep = tid(host, "shop-missing-repeat-sheep_romashka");
      var cardBack = tid(host, "shop-missing-back-sheep_romashka");
      assert(cardRep && romCard.contains(cardRep), "«Повтор» в карточке нехватки");
      assert(cardBack && romCard.contains(cardBack), "«Назад» в карточке нехватки");
      assert(cardGo.getBoundingClientRect().height >= 55.5, "кнопка помощи в карточке ≥56 px: " + cardGo.getBoundingClientRect().height);
      click(cardBack, "Назад из карточки нехватки");
      assert(tid(host, "screen-farm"), "«Назад» в карточке возвращает на ферму");
    });
  });

  test("App: витрина призов отмечает полученный приз", function () {
    var st = baseState({ claimGift: true, completed: sectionIds("a", 25) });
    assert(st.prizes.indexOf("prize_veterok") !== -1, "Ветерок получен за раздел n1");
    assert(st.prizes.indexOf("prize_podkova") !== -1, "Подкова получена за раздел a");
    withApp({ state: st }, function (host) {
      F.App.showScreen("shop", { from: "farm" });
      click(tid(host, "shop-cat-prizes"), "Призы");
      var pv = tid(host, "shop-prize-prize_veterok");
      eq(pv.getAttribute("data-received"), "true", "Ветерок отмечен полученным");
      eq(tid(host, "shop-prize-status-prize_veterok").textContent, "Получен", "статус Получен");
      var ps = tid(host, "shop-prize-prize_garmon");
      eq(ps.getAttribute("data-received"), "false", "Гармонь не получена");
      eq(tid(host, "shop-prize-status-prize_garmon").textContent, "Не получен", "статус Не получен");
      assert(pv.classList.contains("is-received"), "класс полученного приза");
    });
  });

  test("App: покупка козочки и барашка — доставка 2,4/1,2 с, загон, двойной тап, сохранение", function () {
    var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25]]) });
    eq(F.Economy.balance(st), 1050, "1050 монет (подарок 50 + разделы a, b по 500)");
    withApp({ state: st }, function (host) {
      F.App.showScreen("shop", { from: "pen" });
      eq(host.querySelectorAll(".shop-card").length, 3, "3 животных загона");
      var goatCard = tid(host, "shop-item-goat");
      assert(goatCard.classList.contains("rarity-tepl"), "рамка редкости «тёплая» у козочки");
      var goatBtn = tid(host, "shop-buy-goat");
      assert(goatBtn && goatBtn.getBoundingClientRect().height >= 63.5, "кнопка «Купить» не ниже 64 px: " + (goatBtn && goatBtn.getBoundingClientRect().height));
      var b0 = F.Economy.balance(st);
      click(goatBtn, "Купить козочку");
      eq(F.Economy.ownedCount(st, "goat"), 1, "козочка в собственности");
      eq(F.Economy.balance(st), b0 - 80, "списано 80 монет");
      eq(countBuyEvents(st, "goat"), 1, "одно событие покупки goat");
      eq(F.Storage.load().owned.goat, 1, "собственность записана ДО анимации");
      var delivery = tid(host, "shop-delivery");
      assert(delivery && !delivery.hidden, "сцена доставки видна");
      eq(delivery.getAttribute("data-duration"), "2400", "первый новый вид животного — 2,4 с");
      eq(delivery.getAttribute("data-first"), "true", "признак первой покупки вида");
      assert(tid(host, "shop-delivery-title").textContent.indexOf("Козочка Мила") !== -1, "название покупки в доставке");
      assert(tid(host, "shop-delivery-new") && tid(host, "shop-delivery-new").textContent.indexOf("Новинка") !== -1, "бейдж Новинка");
      eq(tid(host, "shop-place-now").textContent, "Расставить сейчас", "кнопка Расставить сейчас");
      assert(tid(host, "shop-place-later"), "Позже");
      assert(tid(host, "shop-delivery-skip"), "Пропустить");
      var g1 = findInstance(st, "goat#1");
      assert(g1, "козочка сразу создала инстанс в загоне");
      var map = F.Farm.PEN_MAP;
      assert(map.isInPolygon({ x: g1.x, y: g1.y }, map.roamArea), "козочка в roamArea");
      var rom = findInstance(st, "sheep_romashka#1");
      assert(Math.hypot(g1.x - rom.x, g1.y - rom.y) > 0.1, "старт козочки не пересекается с Ромашкой");
      assert(F.Storage.load().placement.pen["goat#1"], "позиция козочки сохранена");
      click(tid(host, "shop-delivery-skip"), "Пропустить доставку");
      eq(delivery.getAttribute("data-arrived"), "true", "доставка помечена прибывшей");
      eq(tid(host, "shop-delivery-status").textContent, "Доставлено!", "статус Доставлено");

      // вторая козочка — короткая сцена 1,2 с, различаемые копии #1/#2
      click(tid(host, "shop-buy-goat"), "Купить вторую козочку");
      eq(F.Economy.ownedCount(st, "goat"), 2, "две козочки");
      eq(F.Economy.balance(st), b0 - 160, "списано ещё 80");
      eq(tid(host, "shop-delivery").getAttribute("data-duration"), "1200", "повтор вида — 1,2 с");
      eq(tid(host, "shop-delivery").getAttribute("data-first"), "false", "не первая покупка вида");
      assert(!tid(host, "shop-delivery-new"), "бейджа Новинка нет при повторе");
      var g2 = findInstance(st, "goat#2");
      assert(g2, "вторая козочка — отдельный инстанс goat#2");
      assert(Math.hypot(g2.x - g1.x, g2.y - g1.y) > 0.05, "козочки #1 и #2 не на одном месте");
      assert(map.isInPolygon({ x: g2.x, y: g2.y }, map.roamArea), "goat#2 в roamArea");
      assert(F.Storage.load().placement.pen["goat#2"], "goat#2 сохранена");

      // барашек: двойной тап по «Купить» не списывает дважды
      var bBeforeRam = F.Economy.balance(st);
      var ramBtn = tid(host, "shop-buy-sheep_ram");
      assert(ramBtn && !ramBtn.disabled, "кнопка покупки барашка активна");
      ramBtn.click();
      ramBtn.click();
      eq(F.Economy.ownedCount(st, "sheep_ram"), 1, "барашек куплен один раз (двойной тап)");
      eq(countBuyEvents(st, "sheep_ram"), 1, "одно событие покупки барашка");
      eq(F.Economy.balance(st), bBeforeRam - 90, "списано 90 один раз");
      eq(F.Storage.load().owned.sheep_ram, 1, "барашек сохранён");
      eq(tid(host, "shop-delivery").getAttribute("data-duration"), "2400", "первый барашек — 2,4 с");
      assert(tid(host, "shop-delivery-title").textContent.indexOf("Барашек Бублик") !== -1, "название барашка");
      var r1 = findInstance(st, "sheep_ram#1");
      assert(r1 && map.isInPolygon({ x: r1.x, y: r1.y }, map.roamArea), "барашек в roamArea");
      assert(Math.hypot(r1.x - rom.x, r1.y - rom.y) > 0.1, "барашек не на месте Ромашки");
      assert(Math.hypot(r1.x - g1.x, r1.y - g1.y) > 0.1, "барашек не на месте козочки");
      assert(F.Economy.verify(st).ok, "verify после покупок: " + F.Economy.verify(st).errors.join("; "));

      // «Расставить сейчас» → загон в режиме расстановки, все на месте
      click(tid(host, "shop-place-now"), "Расставить сейчас");
      assert(tid(host, "screen-pen"), "переход в загон");
      assert(tid(host, "pen-edit-btn").textContent === "Готово", "загон сразу в режиме расстановки");
      var panel = tid(host, "pen-owned-panel");
      assert(panel.textContent.indexOf("Козочка Мила") !== -1, "панель показывает козочку");
      assert(panel.textContent.indexOf("Барашек Бублик") !== -1, "панель показывает барашка");
      assert(tid(host, "pen-chip-goat#1") && tid(host, "pen-chip-goat#2"), "чипы козочек #1 и #2 различимы");
      assert(tid(host, "pen-chip-sheep_ram#1"), "чип барашка");
      assert(tid(host, "pen-chip-sheep_romashka#1"), "чип Ромашки");
      var dbg = F.App.getView().getDebugState();
      var ids = dbg.instances.map(function (it) { return it.instanceId; });
      ["sheep_romashka#1", "goat#1", "goat#2", "sheep_ram#1"].forEach(function (id) {
        assert(ids.indexOf(id) !== -1, "в загоне есть " + id + ": " + ids.join(", "));
      });
    });
  });

  test("App: перезапуск сохраняет купленную козочку в загоне", function () {
    F.Storage.reset();
    var host1 = makeHost();
    var host2 = null;
    try {
      var st0 = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25]]) });
      F.Storage.save(st0);
      F.App.init({ root: host1 });
      eq(F.Economy.balance(F.App.getState()), 1050, "1050 монет после загрузки");
      F.App.showScreen("shop", { from: "pen" });
      click(tid(host1, "shop-buy-goat"), "Купить козочку");
      eq(F.App.getState().owned.goat, 1, "козочка куплена");
      click(tid(host1, "shop-place-now"), "Расставить сейчас");
      assert(tid(host1, "screen-pen"), "загон открыт");
      F.App.destroy();
      removeHost(host1);
      host1 = null;

      host2 = makeHost();
      F.App.init({ root: host2 });
      var st2 = F.App.getState();
      eq(F.Economy.ownedCount(st2, "goat"), 1, "козочка сохранилась");
      assert(findInstance(st2, "goat#1"), "козочка в загоне после перезапуска");
      assert(st2.placement.pen["goat#1"], "позиция goat#1 в сохранении");
      eq(F.Economy.balance(st2), 970, "баланс сохранился");
      F.App.showScreen("pen");
      assert(tid(host2, "pen-owned-panel").textContent.indexOf("Козочка Мила") !== -1, "панель загона показывает козочку");
      assert(tid(host2, "pen-chip-goat#1"), "чип козочки после перезапуска");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      if (host1) removeHost(host1);
      if (host2) removeHost(host2);
      F.Storage.reset();
    }
  });

  test("App: покупка без спрайта (цыплёнок) и альбом — звери, 6 призов, покупки", function () {
    var st = baseState({ claimGift: true, completed: sectionIds("a", 25) });
    withApp({ state: st }, function (host) {
      F.App.showScreen("shop", { from: "farm" });
      click(tid(host, "shop-cat-animal"), "Животные");
      click(tid(host, "shop-zone-coop"), "Зона coop");
      assert(tid(host, "shop-item-chick"), "цыплёнок виден");
      eq(tid(host, "shop-item-chick").getAttribute("data-available"), "true", "курятник открыт после раздела a");
      click(tid(host, "shop-buy-chick"), "Купить цыплёнка");
      eq(F.Economy.ownedCount(st, "chick"), 1, "цыплёнок куплен");
      eq(F.Economy.balance(st), 510, "списано 40 (550 − 40)");
      eq(tid(host, "shop-delivery").getAttribute("data-duration"), "2400", "первый новый вид животного — 2,4 с");
      eq(tid(host, "shop-place-now").textContent, "На ферму", "для не-загонного — На ферму");
      assert(!F.Farm.Placement.getInstances(st).some(function (it) { return it.itemId === "chick"; }), "цыплёнок не создаёт инстанс загона");
      eq(F.Storage.load().owned.chick, 1, "покупка сохранена");
      // лимит 3
      assert(F.App.buyItem("chick").ok, "второй цыплёнок");
      assert(F.App.buyItem("chick").ok, "третий цыплёнок");
      eq(F.Economy.ownedCount(st, "chick"), 3, "лимит 3 достигнут");
      var r = F.App.buyItem("chick");
      eq(r.ok, false, "сверх лимита нельзя");
      eq(r.reason, "limit", "причина limit");
      eq(F.Economy.ownedCount(st, "chick"), 3, "лимит не превышен");
      var rf = F.App.buyItem("feeder");
      assert(rf.ok, "кормушка куплена");
      eq(rf.duration, 1200, "не-животное — 1,2 с");

      // альбом
      F.App.showScreen("album");
      assert(tid(host, "screen-album"), "экран альбома");
      assert(tid(host, "album-animal-sheep_romashka"), "Ромашка в альбоме");
      assert(tid(host, "album-animal-chick"), "цыплёнок в альбоме");
      assert(tid(host, "album-animal-count-chick").textContent.indexOf("3") !== -1, "количество цыплят 3");
      eq(host.querySelectorAll(".album-prize").length, 9, "9 карточек призов");
      var prizeEls = host.querySelectorAll(".album-prize");
      if (window.matchMedia && window.matchMedia("(min-width: 1024px)").matches) {
        var rows = {};
        for (var pe = 0; pe < prizeEls.length; pe++) rows[Math.round(prizeEls[pe].getBoundingClientRect().top)] = true;
        assert(Object.keys(rows).length <= 2, "на десктопе 9 призов умещаются в 1–2 ряда: " + Object.keys(rows).length);
        var albumRect = tid(host, "screen-album").getBoundingClientRect();
        var lastPrizeBottom = prizeEls[prizeEls.length - 1].getBoundingClientRect().bottom;
        assert(lastPrizeBottom - albumRect.top <= 900, "альбом с 9 призами помещается: " + (lastPrizeBottom - albumRect.top));
      }
      eq(tid(host, "album-prize-prize_veterok").getAttribute("data-received"), "true", "Ветерок получен");
      assert(tid(host, "album-prize-status-prize_veterok").textContent.indexOf("Получен") !== -1, "статус Получен");
      eq(tid(host, "album-prize-prize_garmon").getAttribute("data-received"), "false", "Гармонь не получена");
      assert(tid(host, "album-prize-status-prize_garmon").textContent.indexOf("Не получен") !== -1, "статус Не получен");
      assert(tid(host, "album-owned-feeder").textContent.indexOf("Ясли-кормушка") !== -1, "покупка в списке альбома");
      click(tid(host, "album-back-btn"), "Назад из альбома");
      assert(tid(host, "screen-farm"), "альбом возвращает на ферму");
      assert(tid(host, "farm-album-btn"), "кнопка Альбом на ферме");
      F.App.showScreen("prize", { sectionId: "a" });
      assert(tid(host, "screen-prize"), "экран приза");
      click(tid(host, "prize-album-btn"), "В альбом");
      assert(tid(host, "screen-album"), "экран приза ведёт в альбом");
      F.App.showScreen("menu");
      assert(tid(host, "menu-album"), "кнопка Альбом в меню");
      click(tid(host, "menu-album"), "Альбом из меню");
      assert(tid(host, "screen-album"), "альбом открывается из меню");
    });
  });

  test("App: экраны M2 на 390×844 без горизонтальной прокрутки", function () {
    var host = makeHost();
    host.style.width = "390px";
    host.style.height = "844px";
    host.style.overflow = "hidden";
    try {
      var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25], ["c", 25]]) });
      F.App.init({ root: host, state: st });
      function checkScreen(name) {
        var screen = host.querySelector(".app-screen");
        assert(screen, name + ": экран есть");
        assert(screen.scrollWidth <= screen.clientWidth + 1, name + ": scrollWidth " + screen.scrollWidth + " > clientWidth " + screen.clientWidth);
        assert(host.scrollWidth <= 391, name + ": host scrollWidth " + host.scrollWidth);
      }
      F.App.showScreen("sections"); checkScreen("sections");
      F.App.showScreen("shop", { from: "farm" }); checkScreen("shop-animal");
      click(tid(host, "shop-cat-upgrade"), "upgrade"); checkScreen("shop-upgrade");
      click(tid(host, "shop-cat-treat"), "treat"); checkScreen("shop-treat");
      click(tid(host, "shop-cat-prizes"), "prizes"); checkScreen("shop-prizes");
      openExercise(st, "d", "d-23"); checkScreen("exercise-multi");
      F.App.showScreen("album"); checkScreen("album");
      F.App.showScreen("prize", { sectionId: "c" }); checkScreen("prize");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
    }
  });

  // ======================= M2-ревью №1, №2 =======================

  test("App: ошибка позиции сохраняется в series.attempts и после перезагрузки даёт +10", function () {
    F.Storage.reset();
    var host1 = makeHost();
    var host2 = null;
    try {
      var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25]]) });
      st.series = { sectionId: "c", ids: ["c-25"], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
      F.Storage.save(st);
      F.App.init({ root: host1 });
      F.App.startSection("c");
      assert(tid(host1, "screen-exercise"), "экран упражнения до перезагрузки");
      var cur = F.App.getCurrent();
      eq(cur.exerciseId, "c-25", "позиция c-25");
      var inst = cur.instance;
      eq(inst.mode, "multi", "режим multi");
      var wrongOpt = inst.options.filter(function (o) { return inst.correctIds.indexOf(o.id) < 0; })[0];
      click(q(host1, '.fg-multi-option[data-option-id="' + wrongOpt.id + '"]'), "неверный вариант");
      click(q(host1, ".fg-multi-check"), "Проверить неверный набор");
      var saved1 = F.Storage.load();
      eq(saved1.series.attempts, 1, "series.attempts сохранён после ошибки");
      assert(!saved1.completed["c-25"], "c-25 ещё не завершено");
      var balAfterWrong = F.Economy.balance(F.App.getState());
      eq(balAfterWrong, 1050, "баланс не изменился после ошибки");
      // эмуляция перезагрузки: новое приложение читает то же сохранение
      F.App.destroy();
      removeHost(host1);
      host1 = null;
      host2 = makeHost();
      F.App.init({ root: host2 });
      F.App.startSection("c");
      assert(tid(host2, "screen-exercise"), "серия восстановлена после перезагрузки");
      var cur2 = F.App.getCurrent();
      eq(cur2.exerciseId, "c-25", "та же позиция c-25 после перезагрузки");
      eq(cur2.series.attempts, 1, "attempts восстановлен из сохранения");
      eq(cur2.instance.mode, "multi", "multi после восстановления");
      answerCorrect(host2, cur2.instance);
      var st2 = F.App.getState();
      assert(st2.completed["c-25"], "c-25 завершено после восстановления");
      eq(st2.completed["c-25"].firstTry, false, "firstTry=false: ошибка была до перезагрузки");
      eq(F.Economy.balance(st2), balAfterWrong, "до сбора +0");
      assert(st2.pendingCoins.length >= 2, "pending создан после восстановления кусочками");
      eq(F.Economy.pendingTotal(st2), 10, "pending +10");
      var c25Pieces = st2.pendingCoins.length;
      collectAllCoins(host2);
      eq(F.Economy.balance(st2), balAfterWrong + 10, "награда +10, а не +20");
      eq(countFirstEvents(st2, "c-25"), 1, "одно first-событие");
      var firstEv = st2.ledger.filter(function (ev) { return ev && ev.type === "first" && ev.exerciseId === "c-25"; });
      eq(firstEv.length, c25Pieces, "first-события по числу кусочков");
      eq(firstEv.reduce(function (a, e) { return a + e.amount; }, 0), 10, "в журнале +10 суммой");
      assert(tid(host2, "exercise-reward-text").textContent.indexOf("+10") !== -1, "показано +10");
      eq(st2.series.index, 1, "серия продвинулась");
      eq(st2.series.attempts, 0, "attempts сброшен после завершения");
      assert(F.Economy.verify(st2).ok, "verify: " + F.Economy.verify(st2).errors.join("; "));
    } finally {
      try { F.App.destroy(); } catch (e) {}
      if (host1) removeHost(host1);
      if (host2) removeHost(host2);
      F.Storage.reset();
    }
  });

  test("App: d-17 и d-19 на 1280×720 помещаются целиком (таблица, слоты, карточки)", function () {
    if (!window.matchMedia || !window.matchMedia("(min-width: 1024px)").matches) return;
    var host = makeHost();
    host.style.width = "1280px";
    host.style.height = "720px";
    host.style.overflow = "hidden";
    try {
      var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25], ["c", 25]]) });
      F.App.init({ root: host, state: st });
      ["d-17", "d-19"].forEach(function (id) {
        openExercise(st, "d", id);
        assert(tid(host, "screen-exercise"), id + ": экран упражнения");
        var screen = host.querySelector(".app-screen");
        var slots = host.querySelector(".fg-seq-slots");
        var cards = host.querySelector(".fg-seq-cards");
        var grid = host.querySelector(".fg-w5-grid");
        assert(slots && cards && grid, id + ": таблица, слоты и карточки есть");
        var sRect = screen.getBoundingClientRect();
        var slotRect = slots.getBoundingClientRect();
        var cRect = cards.getBoundingClientRect();
        var gRect = grid.getBoundingClientRect();
        assert(Math.abs(sRect.top - host.getBoundingClientRect().top) <= 1, id + ": экран с начала контейнера");
        assert(sRect.height <= 720.5, id + ": экран упражнения ≤ 720 px: " + sRect.height);
        assert(cRect.bottom - sRect.top <= 720, id + ": карточки целиком в 720 px: " + (cRect.bottom - sRect.top));
        assert(slotRect.bottom <= cRect.top + 1, id + ": слоты над карточками");
        assert(gRect.width <= 380.5, id + ": таблица Пифагора компактная (≤380 px): " + gRect.width);
      });
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
    }
  });

  // ======================= M3-E: разделы д/е, зоны, уход, альбом, герои =======================

  test("App M3: 150 позиций курса доступны, e/f решаются через UI (choice, W5)", function () {
    var all = ["a", "b", "c", "d", "e", "f"];
    var total = 0;
    all.forEach(function (sec) {
      var list = F.Content.getExercisesBySection(sec);
      eq(list.length, 25, "раздел " + sec + ": 25 упражнений");
      total += list.length;
      list.forEach(function (ex) {
        assert(typeof ex.generate === "function", ex.id + ": generate");
        var inst = ex.generate(F.Util.rng("m3-check:" + ex.id));
        assert(inst && inst.prompt, ex.id + ": инстанс с prompt");
        assert(["choice", "sequence", "pairs", "multi"].indexOf(inst.mode) !== -1, ex.id + ": режим " + inst.mode);
      });
    });
    eq(total, 150, "всего 150 позиций");

    // раздел «д» (e) после 25/25 «г»: e-01 с W5 решается через UI
    var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25], ["c", 25], ["d", 25]]) });
    withApp({ state: st }, function (host) {
      F.App.showScreen("sections");
      assert(tid(host, "section-e").getAttribute("data-unlocked") === "true", "e открыт после d");
      openExercise(st, "e", "e-01");
      assert(tid(host, "screen-exercise"), "экран e-01");
      var cur = F.App.getCurrent();
      eq(cur.exercise.section, "e", "e-01 из раздела e");
      eq(cur.instance.mode, "choice", "e-01 — choice");
      assert(q(host, ".fg-w5-grid") || q(host, ".fg-widget"), "виджет W5/опора на экране");
      var bal = F.Economy.balance(st);
      answerCorrect(host, cur.instance);
      assert(st.completed["e-01"], "e-01 завершено через UI");
      eq(F.Economy.balance(st), bal, "до сбора +0");
      collectAllCoins(host);
      eq(F.Economy.balance(st), bal + 20, "+20 за e-01");
      var rewardHook = tid(host, "exercise-reward");
      assert(rewardHook && rewardHook.getAttribute("data-hero-line"), "реплика Герасима на верный ответ (data-hero-line)");

      // раздел «е» (f): f-01 и f-25 (полный микс) решаются через UI
      var st2 = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25], ["c", 25], ["d", 25], ["e", 25]]) });
      withApp({ state: st2 }, function (host2) {
        F.App.showScreen("sections");
        assert(tid(host2, "section-f").getAttribute("data-unlocked") === "true", "f открыт после e");
        openExercise(st2, "f", "f-01");
        var cf1 = F.App.getCurrent();
        assert(tid(host2, "screen-exercise"), "экран f-01");
        eq(cf1.exercise.section, "f", "f-01 из раздела f");
        eq(cf1.instance.mode, "choice", "f-01 — choice");
        answerCorrect(host2, cf1.instance);
        assert(st2.completed["f-01"], "f-01 завершено через UI");

        openExercise(st2, "f", "f-25");
        var cf25 = F.App.getCurrent();
        eq(cf25.exerciseId, "f-25", "f-25 полный микс");
        assert(["choice", "sequence", "pairs", "multi"].indexOf(cf25.instance.mode) !== -1, "f-25: поддерживаемый режим " + cf25.instance.mode);
        answerCorrect(host2, cf25.instance);
        assert(st2.completed["f-25"], "f-25 завершено через UI");
        assert(Array.isArray(F.App._mixedHistory) && F.App._mixedHistory.length >= 1, "f-25 записал сигнатуру в историю антиповтора");
        var hm = F.App._mixedHistory[F.App._mixedHistory.length - 1];
        assert(hm && typeof hm === "object", "история антиповтора хранит объект meta, а не строку");
        assert(typeof hm.signature === "string" && hm.signature.length > 0, "meta.signature сохранена");
      });
    });
  });

  test("App M3: 25/25 раздела e — шар «Герасим и Пират», новых зон нет", function () {
    var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25], ["c", 25], ["d", 25], ["e", 24]]) });
    var zonesBefore = st.unlockedZones.length;
    withApp({ state: st }, function (host) {
      F.App.showScreen("sections");
      assert(tid(host, "section-progress-e").textContent.indexOf("24 из 25") !== -1, "e 24 из 25");
      click(tid(host, "section-start-e"), "Продолжить раздел e");
      assert(tid(host, "screen-exercise"), "экран упражнения e");
      var cur = F.App.getCurrent();
      eq(cur.exerciseId, "e-25", "осталось e-25");
      answerCorrect(host, cur.instance);
      eq(F.Progress.countCompleted(st, "e"), 25, "25 из 25 e");
      assert(st.prizes.indexOf("prize_shar") !== -1, "приз e — Воздушный шар");
      eq(st.unlockedZones.length, zonesBefore, "новых зон после e нет");
      assert(tid(host, "exercise-prize-note").textContent.indexOf("Воздушный шар") !== -1, "сообщение о призе e");
      click(q(host, ".fg-next"), "Дальше");
      assert(tid(host, "screen-prize"), "экран приза e");
      assert(tid(host, "hero-scene-prize"), "сцена героя на призе");
      click(tid(host, "hero-scene-ok"), "Закрыть сцену приза");
      assert(!tid(host, "hero-scene-prize"), "сцена закрылась");
      assert(tid(host, "prize-name").textContent.indexOf("Воздушный шар") !== -1, "название приза e");
      assert(!tid(host, "prize-zones"), "новых зон у e нет");
      click(tid(host, "prize-sections-btn"), "К заданиям");
      assert(tid(host, "section-f").getAttribute("data-unlocked") === "true", "раздел f доступен");
      assert(tid(host, "section-done-e"), "отметка о пройденном разделе e");
      F.App.showScreen("zone", { zoneId: "garden" });
      assert(tid(host, "screen-zone"), "экран зоны garden открывается");
      F.App.showScreen("zone", { zoneId: "apiary" });
      assert(tid(host, "screen-zone"), "экран зоны apiary открывается");
    });
  });

  test("App M3: 25/25 раздела f — Пряничный домик, экран «Курс пройден!», новых зон нет", function () {
    var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25], ["c", 25], ["d", 25], ["e", 25], ["f", 24]]) });
    var zonesBefore = st.unlockedZones.length;
    withApp({ state: st }, function (host) {
      F.App.showScreen("sections");
      click(tid(host, "section-start-f"), "Продолжить раздел f");
      assert(tid(host, "screen-exercise"), "экран упражнения f");
      var cur = F.App.getCurrent();
      eq(cur.exerciseId, "f-25", "осталось f-25");
      answerCorrect(host, cur.instance);
      eq(F.Progress.countCompleted(st, "f"), 25, "25 из 25 f");
      assert(st.prizes.indexOf("prize_pryanik") !== -1, "приз f — Пряничный домик");
      eq(st.unlockedZones.length, zonesBefore, "новых зон после f нет");
      click(q(host, ".fg-next"), "Дальше");
      assert(tid(host, "screen-prize"), "экран приза f");
      assert(tid(host, "prize-title").textContent.indexOf("Курс пройден!") !== -1, "экран «Курс пройден!»");
      assert(tid(host, "prize-course-done"), "подпись о курсе пройдена");
      assert(tid(host, "prize-name").textContent.indexOf("Пряничный домик") !== -1, "название приза f");
      assert(!tid(host, "prize-zones"), "новых зон у f нет");
    });
  });

  test("App M3: зоны — 13 зон рисуются, coop открывается кликом в обзоре, уровень, бейджи, магазин зоны", function () {
    var st = baseState({ claimGift: true, completed: sectionIds("a", 25) });
    st.owned.chick = 1;
    st.owned.coop_perch = 1;
    withApp({ state: st }, function (host) {
      // обзор 1280×720: клик по открытому coop
      var style = document.createElement("style");
      style.textContent = ".app-farm-probe-m3 .app-farm { height: 720px !important; }";
      document.head.appendChild(style);
      host.classList.add("app-farm-probe-m3");
      host.style.width = "1280px";
      host.style.height = "720px";
      try {
        F.App.showScreen("farm");
        var canvas = tid(host, "farm-canvas");
        var cRect = canvas.getBoundingClientRect();
        var px = cRect.left + (1.5 / 12) * cRect.width;
        var py = cRect.top + (4.5 / 16) * cRect.height;
        firePointerOn(canvas, "pointerdown", px, py, 201);
        firePointerOn(canvas, "pointerup", px, py, 201);
        eq(F.App.getCurrent().screen, "zone", "клик по coop открывает экран зоны");
        eq(F.App.getCurrent().params.zoneId, "coop", "зона coop");
      } finally {
        host.classList.remove("app-farm-probe-m3");
        if (style.parentNode) style.parentNode.removeChild(style);
      }
      assert(tid(host, "screen-zone"), "экран зоны показан");
      assert(tid(host, "zone-name").textContent.indexOf("Курятник") !== -1, "название зоны coop");
      var lvl = tid(host, "zone-level").textContent;
      assert(lvl.indexOf("Уровень зоны 2 из 6") !== -1, "уровень зоны coop 2 из 6: " + lvl);
      assert(tid(host, "zone-animal-chick"), "купленный цыплёнок в зоне");
      assert(tid(host, "zone-upgrade-coop_perch"), "купленное улучшение в зоне");
      assert(tid(host, "zone-canvas"), "canvas зоны");
      assert(tid(host, "zone-feed-btn"), "кнопка Покормить есть (цыплёнок куплен)");
      click(tid(host, "zone-shop-btn"), "Магазин зоны");
      assert(tid(host, "screen-shop"), "магазин открыт из зоны");
      assert(tid(host, "shop-zone-coop"), "фильтр зоны coop активен");
      var sl = tid(host, "shop-zone-level");
      assert(sl && !sl.hidden && sl.textContent.indexOf("Уровень зоны 2 из 6") !== -1, "уровень зоны в магазине: " + (sl && sl.textContent));
      click(tid(host, "shop-back-btn"), "Назад из магазина зоны");
      assert(tid(host, "screen-zone"), "возврат в зону coop");
      click(tid(host, "zone-back-btn"), "Назад из зоны");
      assert(tid(host, "screen-farm"), "возврат на ферму");

      // закрытая зона не открывается
      var closedHost = makeHost();
      try {
        var stClosed = baseState({ claimGift: true });
        F.App.init({ root: closedHost, state: stClosed });
        F.App.showScreen("zone", { zoneId: "coop" });
        assert(!tid(closedHost, "screen-zone"), "закрытая зона coop не открывается");
        assert(tid(closedHost, "screen-farm"), "остались на ферме");
      } finally {
        try { F.App.destroy(); } catch (eC) {}
        removeHost(closedHost);
      }
    });

    // все 13 зон открываются и рисуются
    var allZones = ["home", "well", "coop", "field", "pond", "ambarn", "cowshed", "tractor", "stable", "doghouse", "garden", "apiary"];
    var stAll = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25], ["c", 25], ["d", 25], ["e", 25], ["f", 25]]) });
    withApp({ state: stAll }, function (host) {
      eq(F.Farm.ZONES.length, 13, "13 зон в Farm.ZONES");
      F.App.showScreen("pen");
      assert(tid(host, "pen-level") && tid(host, "pen-level").textContent.indexOf("Уровень зоны 1 из 7") !== -1, "уровень загона в шапке");
      assert(tid(host, "pen-feed-btn") && tid(host, "pen-auto-btn") && tid(host, "pen-reset-btn") && tid(host, "pen-shop-btn"), "кнопки загона + Покормить");
      allZones.forEach(function (zid) {
        F.App.showScreen("zone", { zoneId: zid });
        assert(tid(host, "screen-zone"), "зона " + zid + " открывается");
        assert(tid(host, "zone-canvas"), "canvas зоны " + zid);
      });
    });
  });

  test("App M3: уход через UI — 3 кормления, стадия, карточка, трюк, аксессуар; монеты 0; «Позже»; перезагрузка", function () {
    F.Storage.reset();
    var host1 = makeHost();
    var host2 = null;
    try {
      var st = baseState({ claimGift: true });
      eq(F.Economy.balance(st), 50, "50 монет на старте");
      F.Storage.save(st);
      F.App.init({ root: host1 });
      var live = F.App.getState();
      var coinsBefore = F.Economy.balance(live);
      eq(coinsBefore, 50, "баланс 50");
      F.App.showScreen("pen");
      assert(tid(host1, "pen-feed-btn"), "кнопка Покормить в загоне");
      click(tid(host1, "pen-feed-btn"), "Покормить");
      assert(tid(host1, "care-panel"), "панель заботы открыта");
      assert(tid(host1, "care-animal-sheep_romashka"), "Ромашка в списке животных загона");
      assert(tid(host1, "care-desc-sheep_romashka").textContent.indexOf("Малыш") !== -1, "описание: Малыш");
      eq(host1.querySelectorAll('[data-testid="care-all-list"] li').length, 12, "в справке все 12 механик");
      assert(tid(host1, "care-progress-sheep_romashka").textContent.indexOf("Ещё 3 кормления") !== -1, "прогресс до карточки");

      // кормление 1: быстрый тап
      click(tid(host1, "care-feed-quick"), "Покормить (tap_feed)");
      eq(live.care.sheep_romashka.feedings, 1, "1-е кормление");
      eq(live.care.sheep_romashka.stage, 0, "стадия 0");
      eq(F.Economy.balance(live), coinsBefore, "монеты не изменились за кормление");
      assert(tid(host1, "care-thanks").textContent.indexOf("Спасибо") !== -1, "доброе сообщение");
      assert(tid(host1, "care-hearts"), "сердечки");
      assert(!tid(host1, "care-reward"), "рубежа ещё нет");

      // кормление 2: мини-игра «Собери морковку»
      click(tid(host1, "care-mech-mini_pull_carrot"), "Мини-игра морковка");
      assert(tid(host1, "care-mini"), "мини-игра открыта");
      assert(tid(host1, "care-mini-hint"), "подсказка мини-игры");
      var target = 2 + (1 % 3);
      for (var c = 0; c < target; c++) click(tid(host1, "care-carrot-" + c), "Морковка " + c);
      F.App._debugFinishMiniEat();
      eq(live.care.sheep_romashka.feedings, 2, "2-е кормление мини-игрой");
      eq(F.Economy.balance(live), coinsBefore, "монеты не изменились (мини-игра)");
      assert(!tid(host1, "care-mini"), "мини-игра закрылась после кормления");

      // кормление 3: рубеж — карточка, стадия 1, трюк, аксессуар
      click(tid(host1, "care-feed-quick"), "Покормить 3-й раз");
      eq(live.care.sheep_romashka.feedings, 3, "3-е кормление");
      eq(live.care.sheep_romashka.stage, 1, "стадия 1");
      eq(live.care.sheep_romashka.cards, 1, "1 карточка");
      eq(F.Economy.balance(live), coinsBefore, "монеты не изменились за 3-е кормление");
      assert(tid(host1, "hero-scene-milestone"), "сцена радости на рубеже");
      click(tid(host1, "hero-scene-ok"), "Закрыть сцену");
      assert(tid(host1, "care-reward"), "награда рубежа показана");
      assert(tid(host1, "care-reward-card").textContent.indexOf("Карточка 1") !== -1, "новая карточка");
      assert(tid(host1, "care-reward-trick").textContent.indexOf("Колокольчик-трюк") !== -1, "новый трюк");
      assert(tid(host1, "care-reward-accessory").textContent.indexOf("Колокольчик-медальон") !== -1, "аксессуар animal_bell");
      assert(tid(host1, "care-thanks").textContent.indexOf("Новая карточка") !== -1, "поздравление");
      assert(tid(host1, "care-card-sheep_romashka-1").classList.contains("is-unlocked"), "карточка 1 открыта");
      assert(tid(host1, "care-stage-sheep_romashka").textContent === "Подросток", "стадия Подросток");
      assert(tid(host1, "care-progress-sheep_romashka").textContent.indexOf("Ещё 3 кормления") !== -1, "прогресс до следующей карточки");

      // «Позже» всегда доступно и ничего не ломает
      click(tid(host1, "care-later"), "Позже");
      assert(!tid(host1, "care-panel"), "панель закрыта по Позже");
      eq(live.care.sheep_romashka.feedings, 3, "Позже не меняет кормления");
      assert(!live.care.sheep_romashka.debt, "Позже не создаёт долг");
      eq(F.Economy.balance(live), coinsBefore, "Позже не меняет монеты");

      // повторное открытие показывает прогресс
      click(tid(host1, "pen-feed-btn"), "Покормить снова");
      assert(tid(host1, "care-stage-sheep_romashka").textContent === "Подросток", "прогресс сохранён в панели");
      assert(tid(host1, "care-desc-sheep_romashka").textContent.indexOf("Подросток") !== -1, "описание с подростком");
      click(tid(host1, "care-close"), "Позже (крестик)");
      assert(!tid(host1, "care-panel"), "панель закрыта");

      // перезагрузка сохраняет care
      F.App.destroy();
      removeHost(host1);
      host1 = null;
      host2 = makeHost();
      F.App.init({ root: host2 });
      var st2 = F.App.getState();
      eq(st2.care.sheep_romashka.feedings, 3, "care сохранился после перезагрузки");
      eq(st2.care.sheep_romashka.stage, 1, "стадия сохранилась");
      F.App.showScreen("pen");
      click(tid(host2, "pen-feed-btn"), "Покормить после перезагрузки");
      assert(tid(host2, "care-stage-sheep_romashka").textContent === "Подросток", "панель показывает стадию после перезагрузки");
      click(tid(host2, "care-later"), "Позже");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      if (host1) removeHost(host1);
      if (host2) removeHost(host2);
      F.Storage.reset();
    }
  });

  test("App M3: мини-игры зерно/вода/шаги и предложение покормить на экране приза", function () {
    var st = baseState({ claimGift: true, completed: sectionIds("a", 25) });
    st.owned.chick = 1;
    st.owned.hen = 1;
    withApp({ state: st }, function (host) {
      // зерно (coop): 5–8 тапов до риски
      F.App.showScreen("zone", { zoneId: "coop" });
      click(tid(host, "zone-feed-btn"), "Покормить в курятнике");
      assert(tid(host, "care-animal-chick"), "цыплёнок в панели");
      assert(tid(host, "care-mech-mini_pour_grain"), "механика зерна доступна в coop");
      click(tid(host, "care-mech-mini_pour_grain"), "Насыпь зерно");
      var grainTarget = 5 + (0 % 4);
      for (var g = 0; g < grainTarget - 1; g++) click(tid(host, "care-grain-tap"), "Зерно " + g);
      assert(!tid(host, "care-grain-done"), "пока не до риски — кнопки «В кормушку» нет");
      click(tid(host, "care-grain-tap"), "Зерно до риски");
      assert(tid(host, "care-grain-done"), "до риски появилась кнопка «В кормушку»");
      click(tid(host, "care-grain-done"), "В кормушку");
      F.App._debugFinishMiniEat();
      eq(st.care.chick.feedings, 1, "зерно докормило: 1 кормление");
      assert(!tid(host, "care-mini"), "мини-игра зерно закрылась после кормления");
      // пересып: кнопка «Убрать лишку» достижима и возвращает к риске
      click(tid(host, "care-mech-mini_pour_grain"), "Насыпь зерно снова");
      var grainTarget2 = 5 + (1 % 4);
      for (var g2 = 0; g2 < grainTarget2 + 1; g2++) click(tid(host, "care-grain-tap"), "Зерно " + g2);
      assert(tid(host, "care-grain-remove"), "пересып: кнопка «Убрать лишку» появилась");
      assert(!tid(host, "care-grain-done"), "при пересыпе нет кнопки «В кормушку»");
      click(tid(host, "care-grain-remove"), "Убрать лишку");
      assert(!tid(host, "care-grain-remove"), "лишка убрана");
      assert(tid(host, "care-grain-done"), "после уборки снова можно в кормушку");
      click(tid(host, "care-mini-cancel"), "К списку");
      assert(!tid(host, "care-mini"), "мини-игра закрыта без кормления");
      eq(st.care.chick.feedings, 1, "пересып и уборка не меняют счётчик");
      // шаги: принести корм из амбара (3 тапа)
      click(tid(host, "care-mech-bring_feed"), "Принести корм");
      assert(tid(host, "care-step-info"), "шаг механики виден");
      for (var s = 0; s < 3; s++) click(tid(host, "care-step-tap"), "Шаг " + s);
      F.App._debugFinishMiniEat();
      eq(st.care.chick.feedings, 2, "пошаговая механика докормила");
      click(tid(host, "care-later"), "Позже");

      // вода (garden): 1–3 ведра
      st.owned.rabbit = 1;
      st.unlockedZones.push("garden");
      F.App.showScreen("zone", { zoneId: "garden" });
      click(tid(host, "zone-feed-btn"), "Покормить в саду");
      assert(tid(host, "care-mech-mini_fetch_water"), "механика воды доступна в garden");
      click(tid(host, "care-mech-mini_fetch_water"), "Набери воды");
      var waterTarget = 1 + (0 % 3);
      for (var w = 0; w < waterTarget; w++) click(tid(host, "care-water-tap"), "Ведро " + w);
      F.App._debugFinishMiniEat();
      eq(st.care.rabbit.feedings, 1, "вода докормила кролика");
      click(tid(host, "care-later"), "Позже");

      // предложение покормить — только на экране приза раздела (не между заданиями)
      st.care.sheep_romashka = { feedings: 0, stage: 0, cards: 0, accessory: null, lastFedAt: 0 };
      F.App.showScreen("prize", { sectionId: "a", fresh: true });
      assert(tid(host, "screen-prize"), "экран приза");
      assert(tid(host, "care-suggestion"), "предложение покормить на экране приза");
      assert(tid(host, "care-suggestion-text").textContent.indexOf("Покормим") !== -1, "текст предложения");
      click(tid(host, "care-suggestion-later"), "Позже в предложении");
      assert(tid(host, "care-suggestion").hidden, "предложение скрыто по Позже");
      eq(st.care.sheep_romashka.feedings, 0, "Позже не создаёт долг");
      // новый приз — предложение снова доступно, кнопка открывает панель ухода
      F.App.showScreen("prize", { sectionId: "n1", fresh: true });
      assert(tid(host, "care-suggestion"), "предложение на следующем призе");
      click(tid(host, "care-suggestion-feed"), "Покормить из предложения");
      assert(tid(host, "care-panel"), "панель открылась из предложения на призе");
      click(tid(host, "care-later"), "Позже");
      // нет животных — предложения нет
      var stNoAnimals = baseState({ claimGift: true });
      stNoAnimals.owned = {};
      withApp({ state: stNoAnimals }, function (hostNA) {
        F.App.showScreen("prize", { sectionId: "a", fresh: true });
        assert(tid(hostNA, "screen-prize"), "приз без животных");
        assert(!tid(hostNA, "care-suggestion"), "без животных предложения нет");
      });
    });
  });

  test("App M3: магазин «Для животных» — покупка, уровень зон не растёт, аксессуар в альбоме, лакомство", function () {
    var st = baseState({ claimGift: true, completed: sectionIds("a", 25) });
    eq(F.Economy.balance(st), 550, "550 монет");
    withApp({ state: st }, function (host) {
      F.App.showScreen("shop", { from: "farm" });
      click(tid(host, "shop-cat-animal_upgrade"), "Для животных");
      eq(host.querySelectorAll(".shop-card").length, 12, "12 товаров для животных");
      var penLevelBefore = F.Content.getZoneLevel(st, "pen").level;
      var bal0 = F.Economy.balance(st);
      click(tid(host, "shop-buy-animal_bell"), "Купить колокольчик");
      eq(st.owned.animal_bell, 1, "колокольчик куплен");
      eq(F.Economy.balance(st), bal0 - 60, "списано 60");
      eq(F.Content.getZoneLevel(st, "pen").level, penLevelBefore, "покупка animal_bell не поднимает уровень зоны");
      assert(tid(host, "hero-scene-purchase"), "сцена покупки с героем");
      click(tid(host, "hero-scene-ok"), "Закрыть сцену покупки");
      // лакомство
      click(tid(host, "shop-buy-animal_cookie"), "Купить пряник-лакомство");
      eq(st.owned.animal_cookie, 1, "пряник куплен");
      var balAfter = F.Economy.balance(st);

      // альбом: надеть/снять аксессуар
      F.App.showScreen("album");
      assert(tid(host, "album-animal-sheep_romashka"), "Ромашка в альбоме");
      assert(tid(host, "album-animal-stage-sheep_romashka").textContent.indexOf("Малыш") !== -1, "стадия в альбоме");
      assert(tid(host, "album-animal-desc-sheep_romashka").textContent.indexOf("карточки") !== -1, "описание в альбоме");
      assert(tid(host, "album-card-sheep_romashka-1"), "чип карточки в альбоме");
      assert(tid(host, "album-trick-sheep_romashka-trick_bell"), "бейдж трюка в альбоме");
      var btn = tid(host, "album-accessory-sheep_romashka-animal_bell");
      assert(btn && btn.textContent.indexOf("Надеть") !== -1, "кнопка надеть купленный аксессуар");
      click(btn, "Надеть колокольчик");
      eq(st.care.sheep_romashka.accessory, "animal_bell", "аксессуар надет");
      eq(F.Economy.balance(st), balAfter, "аксессуар не меняет монеты");
      assert(tid(host, "album-accessory-current-sheep_romashka").textContent.indexOf("Колокольчик-медальон") !== -1, "аксессуар виден в альбоме");
      var btn2 = tid(host, "album-accessory-sheep_romashka-animal_bell");
      assert(btn2 && btn2.textContent.indexOf("Снять") !== -1, "кнопка снять");
      click(btn2, "Снять колокольчик");
      eq(st.care.sheep_romashka.accessory, null, "аксессуар снят");
      // нельзя надеть некупленный
      var bad = F.Care.setAccessory(st, "sheep_romashka", "animal_hat");
      eq(bad.ok, false, "некупленный аксессуар не надевается");
      eq(bad.reason, "not_owned", "причина not_owned");
      assert(!tid(host, "album-accessory-sheep_romashka-animal_hat"), "кнопки некупленного аксессуара нет");
      // 6 призов в один ряд на 1280 (если десктоп)
      var prizeEls = host.querySelectorAll(".album-prize");
      eq(prizeEls.length, 9, "9 призов в альбоме");
      if (window.matchMedia && window.matchMedia("(min-width: 1024px)").matches) {
        var tops = {};
        for (var pe = 0; pe < prizeEls.length; pe++) tops[Math.round(prizeEls[pe].getBoundingClientRect().top)] = true;
        assert(Object.keys(tops).length <= 2, "9 призов в 1–2 ряда на десктопе: " + Object.keys(tops).length);
      }

      // кормление с лакомством: особая реакция, лакомство не расходуется, монеты 0
      F.App.showScreen("pen");
      var cBefore = F.Economy.balance(st);
      click(tid(host, "pen-feed-btn"), "Покормить");
      click(tid(host, "care-feed-quick"), "Покормить с лакомством");
      assert(tid(host, "care-treat-note"), "особая реакция на лакомство");
      assert(tid(host, "care-treat-note").textContent.indexOf("Пряник-лакомство") !== -1, "пряник в реакции");
      eq(st.owned.animal_cookie, 1, "лакомство не расходуется");
      eq(F.Economy.balance(st), cBefore, "монеты за уход не меняются");
      click(tid(host, "care-later"), "Позже");
    });
  });

  test("App M3: герои и реплики — 25 реплик, приветствие, ошибка без грусти, серия 3, сон", function () {
    eq(F.Content.lines.length, 25, "25 реплик");
    var sits = {};
    F.Content.lines.forEach(function (l) {
      assert(l.id && l.situation && l.text && l.pirat, "реплика полная: " + l.id);
      sits[l.situation] = true;
    });
    ["greeting_first", "greeting_return", "correct_1", "wrong_1", "streak_3", "streak_5", "section_done_1", "purchase_1", "feeding_1", "return_1", "hint_1", "sleep_1"].forEach(function (s) {
      assert(sits[s], "ситуация " + s);
    });
    var st = baseState({ claimGift: true });
    withApp({ state: st }, function (host) {
      // приветствие на меню (сцена с кнопкой)
      assert(tid(host, "hero-scene-greeting"), "сцена приветствия на меню");
      var gs = tid(host, "hero-scene-greeting");
      assert(gs.getAttribute("data-situation") === "greeting_first", "первое приветствие");
      assert(tid(host, "hero-scene-text").textContent.length > 5, "текст приветствия");
      assert((gs.getAttribute("data-pirat-line") || "").length > 3, "ремарка Пирата — в атрибуте data-pirat-line");
      assert(gs.textContent.indexOf("прыгает, виляет") === -1 && gs.textContent.indexOf("Пират:") === -1, "ремарка Пирата не печатается текстом");
      click(tid(host, "hero-scene-ok"), "Закрыть приветствие");
      assert(!tid(host, "hero-scene-greeting"), "сцена закрыта");

      // сон/отдых
      click(tid(host, "menu-rest"), "Отдохнуть");
      assert(tid(host, "hero-scene-rest"), "сцена отдыха");
      assert(tid(host, "hero-scene-text").textContent.length > 5, "текст сна");
      click(tid(host, "hero-scene-ok"), "Закрыть отдых");

      // ошибка: мягкая реплика без грусти + Пират спокоен
      openExercise(st, "n1", "n1-01");
      var cur = F.App.getCurrent();
      var inst = cur.instance;
      var wrongId = null;
      if (inst.mode === "choice") {
        for (var oi = 0; oi < inst.options.length; oi++) if (inst.options[oi].id !== inst.answerId) { wrongId = inst.options[oi].id; break; }
        click(q(host, '.fg-option[data-option-id="' + wrongId + '"]'), "Неверный ответ");
      }
      var soft = tid(host, "exercise-hero-soft");
      assert(soft && !soft.hidden, "мягкая реплика на ошибку");
      assert(soft.textContent.indexOf("Герасим:") !== -1, "реплика Герасима на ошибку");
      assert(soft.textContent.indexOf("Пират") === -1, "ремарки Пирата нет в видимом тексте");
      assert((soft.getAttribute("data-pirat-line") || "").length > 0, "ремарка Пирата — в атрибуте data-pirat-line");
      assert(!/груст|плохо|неправильно/i.test(soft.textContent), "без упрёков");

      // 3 верных подряд — серия 3
      var st2 = baseState({ claimGift: true });
      withApp({ state: st2 }, function (h2) {
        ["a-01", "a-02", "a-03"].forEach(function (id, idx) {
          openExercise(st2, "a", id);
          var c = F.App.getCurrent();
          answerCorrect(h2, c.instance);
          if (idx === 0) {
            var rewardBox0 = tid(h2, "exercise-reward");
            var lineAttr = rewardBox0 ? rewardBox0.getAttribute("data-hero-line") : "";
            assert(lineAttr && lineAttr.indexOf("Герасим:") !== -1, "реплика на верный ответ (data-hero-line): " + lineAttr);
            assert(rewardBox0.textContent.indexOf("Пират") === -1, "ремарки Пирата нет в награде");
          }
          if (idx === 2) {
            var rewardBox2 = tid(h2, "exercise-reward");
            var streakAttr = rewardBox2 ? rewardBox2.getAttribute("data-streak-line") : "";
            assert(streakAttr && streakAttr.indexOf("Три в ряд") !== -1, "реплика серии 3 (data-streak-line): " + streakAttr);
            assert(rewardBox2.textContent.indexOf("Пират") === -1, "ремарки Пирата нет в награде серии");
          }
        });
      });

      // сохранённый прогресс — приветствие возвращения/утра
      var st3 = baseState({ claimGift: true, completed: ["a-01"] });
      withApp({ state: st3 }, function (h3) {
        var g = tid(h3, "hero-scene-greeting");
        assert(g, "приветствие при возвращении");
        assert(["greeting_return", "greeting_morning"].indexOf(g.getAttribute("data-situation")) !== -1, "ситуация возвращения: " + g.getAttribute("data-situation"));
      });
    });
  });

  test("App M3: экраны M3 на 390×844 без горизонтальной прокрутки", function () {
    var host = makeHost();
    host.style.width = "390px";
    host.style.height = "844px";
    host.style.overflow = "hidden";
    try {
      var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25], ["c", 25], ["d", 25], ["e", 25], ["f", 25]]) });
      st.owned.chick = 1;
      st.owned.coop_perch = 1;
      st.owned.animal_bell = 1;
      F.App.init({ root: host, state: st });
      function checkScreen(name) {
        var screen = host.querySelector(".app-screen");
        assert(screen, name + ": экран есть");
        assert(screen.scrollWidth <= screen.clientWidth + 1, name + ": scrollWidth " + screen.scrollWidth + " > clientWidth " + screen.clientWidth);
        assert(host.scrollWidth <= 391, name + ": host scrollWidth " + host.scrollWidth);
      }
      F.App.showScreen("sections"); checkScreen("sections-6");
      F.App.showScreen("shop", { from: "farm" }); checkScreen("shop-animal");
      click(tid(host, "shop-cat-animal_upgrade"), "animal_upgrade"); checkScreen("shop-animal_upgrade");
      F.App.showScreen("zone", { zoneId: "coop" }); checkScreen("zone-coop");
      F.App.showScreen("album"); checkScreen("album-m3");
      F.App.showScreen("prize", { sectionId: "f" }); checkScreen("prize-course");
      openExercise(st, "e", "e-01"); checkScreen("exercise-e");
      F.App.showScreen("pen");
      click(tid(host, "pen-feed-btn"), "Покормить");
      assert(tid(host, "care-panel"), "панель ухода на 390");
      var panel = tid(host, "care-panel");
      assert(panel.scrollWidth <= panel.clientWidth + 1, "care-panel без горизонтальной прокрутки: " + panel.scrollWidth + " vs " + panel.clientWidth);
      click(tid(host, "care-mech-mini_pull_carrot"), "Мини-игра морковка");
      assert(tid(host, "care-mini"), "мини-игра на 390");
      assert(panel.scrollWidth <= panel.clientWidth + 1, "мини-игра без горизонтальной прокрутки");
      click(tid(host, "care-later"), "Позже");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
    }
  });

  // ======================= M3-F: монетки-собиралки и правки ревью =======================

  function collectAllCoins(host) {
    var guard = 0;
    while (guard++ < 80) {
      var coin = q(host, '[data-testid="pending-coin"], [data-testid="pending-coin-stack"]');
      if (!coin) break;
      coin.click();
    }
  }

  function expectThrow(fn, pattern, msg) {
    var caught = null;
    try { fn(); } catch (e) { caught = e; }
    if (!caught) throw new Error((msg || "Ожидалась ошибка") + ": ошибка не возникла");
    if (pattern && !pattern.test(String(caught.message))) {
      throw new Error((msg || "") + ": сообщение не подходит: " + caught.message);
    }
    return caught;
  }

  test("M3-F/M10: pending-монетки ядра — кусочки, идемпотентность, лимиты 100/500/4500 с pending, verify, sanitize, импорт", function () {
    function freshCore() { return F.Storage.defaultState(); }
    function day(y, m, d, h) { return new Date(y, m - 1, d, h == null ? 12 : h, 0, 0, 0).getTime(); }
    var s = freshCore();
    var now = day(2026, 12, 30, 10);

    // награда идёт в pending кусочками, не в баланс
    var r1 = F.Economy.rewardExercise(s, { exerciseId: "a-01", section: "a", firstTry: true, isRepeat: false, now: now });
    eq(r1.amount, 20, "первая награда 20");
    assert(r1.pieces.length >= 2, "награда разбита на 2+ кусочка");
    eq(r1.pieces.reduce(function (a, b) { return a + b; }, 0), 20, "сумма номиналов 20");
    eq(F.Economy.pendingTotal(s), 20, "pendingTotal 20");
    eq(F.Economy.balance(s), 0, "pending не входит в баланс");
    eq(s.ledger.length, 0, "журнал пуст до сбора");
    var c1 = F.Economy.collectPending(s, r1.pendingCoin.id, now + 1);
    assert(c1.ok, "сбор первого кусочка прошёл");
    eq(c1.amount, r1.pieces[0], "первый клик дал ровно номинал кусочка");
    eq(s.pendingCoins.length, r1.pieces.length - 1, "остальные кусочки плавают");
    var c1b = F.Economy.collectPending(s, r1.pendingCoin.id, now + 2);
    eq(c1b.amount, 0, "повторный клик по собранному кусочку не дублирует");
    var rest = F.Economy.collectAllPending(s, now + 3);
    eq(rest.amount, 20 - r1.pieces[0], "остаток собран");
    eq(F.Economy.balance(s), 20, "в копилке ровно 20");
    eq(s.pendingCoins.length, 0, "pending пуст");
    eq(s.ledger.length, r1.pieces.length, "по событию на кусочек");
    assert(F.Economy.verify(s).ok, "verify ok: " + F.Economy.verify(s).errors.join("; "));

    // повтор 10/0: ошибка — 0 и без pending; с первой — pending walk и лимит 100 учитывает pending
    var zero = F.Economy.rewardExercise(s, { exerciseId: "a-01", section: "a", firstTry: false, isRepeat: true, now: now + 3 });
    eq(zero.amount, 0, "повтор с ошибкой — 0");
    eq(s.pendingCoins.length, 0, "нулевой повтор не создаёт pending");
    var pendMade = 0;
    for (var i = 0; i < 12; i++) {
      var rr = F.Economy.rewardExercise(s, { exerciseId: "a-02", section: "a", firstTry: true, isRepeat: true, now: now + 100 + i * 1000 });
      if (rr.pendingCoin) pendMade++;
      if (i < 10) eq(rr.amount, 10, "повтор " + (i + 1) + " ждёт в pending (10)");
      else eq(rr.amount, 0, "лимит 100/день считается с pending (№" + (i + 1) + ")");
    }
    eq(pendMade, 10, "создано 10 pending-повторов — дневной лимит занят");
    eq(F.Economy.pendingTotal(s), 100, "pending 100");
    eq(F.Economy.balance(s), 20, "баланс только по собранному");
    assert(F.Economy.verify(s).ok, "verify с pending-повторами: " + F.Economy.verify(s).errors.join("; "));
    // собрали один кусочек — лимит всё ещё занят остальными
    var p0 = s.pendingCoins[0];
    var p0amt = p0.amount;
    F.Economy.collectPending(s, p0.id, now + 20000);
    eq(F.Economy.balance(s), 20 + p0amt, "собран ещё один кусочек");
    var stillCapped = F.Economy.rewardExercise(s, { exerciseId: "a-02", section: "a", firstTry: true, isRepeat: true, now: now + 22000 });
    eq(stillCapped.amount, 0, "остаток лимита занят pending");
    var all = F.Economy.collectAllPending(s, now + 23000);
    eq(all.amount, 100 - p0amt, "собраны оставшиеся кусочки");
    eq(s.pendingCoins.length, 0, "pending пуст");
    eq(F.Economy.balance(s), 120, "20 + 100 = 120");
    eq(s.daily.walkEarned, 100, "дневной счётчик 100");
    assert(F.Economy.verify(s).ok, "verify после сбора: " + F.Economy.verify(s).errors.join("; "));

    // лимит раздела 500 с невыбранными pending
    var s2 = freshCore();
    var made = 0;
    for (var n = 1; n <= 25; n++) {
      var id = "a-" + (n < 10 ? "0" + n : String(n));
      var r = F.Economy.rewardExercise(s2, { exerciseId: id, section: "a", firstTry: true, isRepeat: false, now: now });
      made += r.amount;
    }
    eq(made, 500, "раздел даёт 500 в pending");
    eq(F.Economy.balance(s2), 0, "баланс 0 без сбора");
    var extra = F.Economy.rewardExercise(s2, { exerciseId: "a-26", section: "a", firstTry: true, isRepeat: false, now: now });
    eq(extra.amount, 0, "сверх 500 с pending не платит");
    assert(F.Economy.verify(s2).ok, "verify с 500 pending: " + F.Economy.verify(s2).errors.join("; "));
    F.Economy.collectAllPending(s2, now);
    eq(F.Economy.balance(s2), 500, "собрано 500");
    assert(F.Economy.verify(s2).ok, "verify после сбора 500");

    // export/import с pending-кусочками и старое сохранение без pendingCoins
    var s3 = freshCore();
    var r3 = F.Economy.rewardExercise(s3, { exerciseId: "a-03", section: "a", firstTry: false, isRepeat: false, now: now });
    eq(r3.amount, 10, "pending +10 (ошибка)");
    var pieceCount = s3.pendingCoins.length;
    assert(pieceCount >= 2, "10 разбито на кусочки");
    var text = F.Storage.exportJSON(s3);
    var imp = F.Storage.importJSON(text);
    eq(imp.pendingCoins.length, pieceCount, "pending-кусочки импортированы");
    eq(F.Economy.pendingTotal(imp), 10, "сумма pending сохранена (10)");
    eq(imp.coins, 0, "pending не стал балансом");
    var impCollect = F.Economy.collectAllPending(imp, now + 5);
    eq(impCollect.amount, 10, "сбор после импорта");
    eq(F.Economy.balance(imp), 10, "баланс 10");
    assert(F.Economy.verify(imp).ok, "verify импорта: " + F.Economy.verify(imp).errors.join("; "));
    var oldObj = JSON.parse(F.Storage.exportJSON(s3));
    delete oldObj.pendingCoins;
    var oldImp = F.Storage.importJSON(JSON.stringify(oldObj));
    assert(Array.isArray(oldImp.pendingCoins) && oldImp.pendingCoins.length === 0, "старое сохранение без pendingCoins загружается (pending пуст)");

    // старое сохранение с одиночной pending-монеткой (без разложения) работает как одна монетка
    var legacyPend = freshCore();
    legacyPend.pendingCoins = [{ id: "pc:a-05:first", exerciseId: "a-05", section: "a", amount: 2, firstTry: true, isRepeat: false, createdAt: now }];
    assert(F.Economy.verify(legacyPend).ok, "legacy pending проходит verify: " + F.Economy.verify(legacyPend).errors.join("; "));
    var legacyImp = F.Storage.importJSON(F.Storage.exportJSON(legacyPend));
    eq(legacyImp.pendingCoins.length, 1, "legacy pending импортирован");
    var lc = F.Economy.collectPending(legacyImp, "pc:a-05:first", now + 1);
    eq(lc.amount, 2, "legacy монетка собирается целиком");
    eq(lc.event.id, "first:a-05", "id legacy события без #");
    assert(F.Economy.verify(legacyImp).ok, "verify после legacy сбора");

    // строгая проверка импорта
    var good = JSON.parse(F.Storage.exportJSON(s3));
    var badId = F.Util.deepClone(good); badId.pendingCoins[0].id = "pc:a-03:firstx";
    expectThrow(function () { F.Storage.importJSON(JSON.stringify(badId)); }, /идентификатор|id/i, "некорректный id pending");
    var badNominal = F.Util.deepClone(good); badNominal.pendingCoins[0].amount = 3;
    expectThrow(function () { F.Storage.importJSON(JSON.stringify(badNominal)); }, /номинал/i, "номинал не из {1,2,5,10}");
    var badIdx = F.Util.deepClone(good); badIdx.pendingCoins[0].id = "pc:a-03:first:9";
    expectThrow(function () { F.Storage.importJSON(JSON.stringify(badIdx)); }, /номер|id/i, "номер кусочка вне 1–6");
    var badAmt2 = F.Util.deepClone(good); badAmt2.pendingCoins[0].amount = 0;
    expectThrow(function () { F.Storage.importJSON(JSON.stringify(badAmt2)); }, /номинал|некорректн/i, "нулевая сумма pending");
    var dupPc = F.Util.deepClone(good); dupPc.pendingCoins.push(F.Util.deepClone(dupPc.pendingCoins[0]));
    expectThrow(function () { F.Storage.importJSON(JSON.stringify(dupPc)); }, /повторяется/i, "дубль pending");
    var badEx = F.Util.deepClone(good); badEx.pendingCoins[0].exerciseId = "a-99";
    expectThrow(function () { F.Storage.importJSON(JSON.stringify(badEx)); }, /неизвестное упражнение|id/i, "неизвестное упражнение pending");
    var badType = F.Util.deepClone(good); badType.pendingCoins = "нет";
    expectThrow(function () { F.Storage.importJSON(JSON.stringify(badType)); }, /ожидающих монеток/i, "pending не массив");
    var legacyBig = F.Util.deepClone(good);
    legacyBig.pendingCoins = [{ id: "pc:a-03:first", exerciseId: "a-03", section: "a", amount: 50, firstTry: false, isRepeat: false, createdAt: now }];
    expectThrow(function () { F.Storage.importJSON(JSON.stringify(legacyBig)); }, /от 1 до 10|диапазон/i, "legacy сумма firstTry=false > 10");
    var overlap = F.Util.deepClone(good);
    overlap.pendingCoins = [{ id: "pc:a-03:first:1", exerciseId: "a-03", section: "a", amount: 5, firstTry: true, isRepeat: false, createdAt: now }];
    overlap.ledger = [{ id: "first:a-03#1", type: "first", amount: 5, ts: now, date: "2026-12-30", exerciseId: "a-03", section: "a", firstTry: true }];
    overlap.coins = 5;
    expectThrow(function () { F.Storage.importJSON(JSON.stringify(overlap)); }, /уже есть в журнале/i, "пересечение pending и ledger");
    // verify ловит pending сверх лимита раздела и пересечение с журналом
    var overCap = freshCore();
    for (var k = 1; k <= 25; k++) {
      overCap.ledger.push({ id: "first:a-" + pad2(k), type: "first", amount: 20, ts: now, date: "2026-12-30", exerciseId: "a-" + pad2(k), section: "a", firstTry: true });
    }
    overCap.coins = 500;
    overCap.pendingCoins = [{ id: "pc:a-01:first", exerciseId: "a-01", section: "a", amount: 20, firstTry: true, isRepeat: false, createdAt: now }];
    var overV = F.Economy.verify(overCap);
    assert(!overV.ok, "verify ловит нарушение с pending");
    assert(overV.errors.join(" ").indexOf("500") !== -1, "есть сообщение о лимите 500 с pending: " + overV.errors.join("; "));
    assert(overV.errors.join(" ").indexOf("уже собрана") !== -1, "есть сообщение о собранной монетке: " + overV.errors.join("; "));

    // verify ловит превышение награды-группы (сумма кусочков > 20)
    var overGroup = freshCore();
    overGroup.ledger = [
      { id: "first:a-01#1", type: "first", amount: 10, ts: now, date: "2026-12-30", exerciseId: "a-01", section: "a", firstTry: true },
      { id: "first:a-01#2", type: "first", amount: 10, ts: now, date: "2026-12-30", exerciseId: "a-01", section: "a", firstTry: true },
      { id: "first:a-01#3", type: "first", amount: 10, ts: now, date: "2026-12-30", exerciseId: "a-01", section: "a", firstTry: true }
    ];
    overGroup.coins = 30;
    var ogv = F.Economy.verify(overGroup);
    assert(!ogv.ok, "verify ловит сумму кусочков больше награды 20");
    assert(ogv.errors.join(" ").indexOf("больше допустимой") !== -1, "сообщение о превышении награды: " + ogv.errors.join("; "));

    // sanitize чистит мусор pending
    var dirty = F.Storage.defaultState();
    dirty.ledger = [{ id: "first:a-01", type: "first", amount: 2, ts: now, date: "2026-12-30", exerciseId: "a-01", section: "a", firstTry: true }];
    dirty.coins = 2;
    dirty.pendingCoins = [
      null,
      { id: "плохой", exerciseId: "a-02", section: "a", amount: 20, firstTry: true, isRepeat: false, createdAt: now },
      { id: "pc:a-01:first", exerciseId: "a-01", section: "a", amount: 20, firstTry: true, isRepeat: false, createdAt: now },
      { id: "pc:a-02:first", exerciseId: "a-02", section: "a", amount: 50, firstTry: true, isRepeat: false, createdAt: now },
      { id: "pc:a-03:first:1", exerciseId: "a-03", section: "a", amount: 5, firstTry: true, isRepeat: false, createdAt: now },
      { id: "pc:a-03:first:2", exerciseId: "a-03", section: "a", amount: 3, firstTry: true, isRepeat: false, createdAt: now },
      { id: "pc:a-04:first", exerciseId: "a-04", section: "a", amount: 20, firstTry: true, isRepeat: false, createdAt: now }
    ];
    var clean = F.Storage.sanitize(dirty);
    eq(clean.pendingCoins.length, 3, "остались 3 корректные записи");
    var byId = {};
    clean.pendingCoins.forEach(function (pc) { byId[pc.id] = pc; });
    assert(!byId["pc:a-01:first"], "собранная в журнале отброшена");
    eq(byId["pc:a-02:first"].amount, 20, "завышенная сумма ограничена 20");
    eq(byId["pc:a-03:first:1"].amount, 5, "корректный кусочек сохранён");
    assert(!byId["pc:a-03:first:2"], "кусочек с недопустимым номиналом 3 отброшен");
    assert(byId["pc:a-04:first"], "корректная pending сохранена");
    assert(F.Economy.verify(clean).ok, "verify после sanitize: " + F.Economy.verify(clean).errors.join("; "));
  });

  test("M3-F/M10: кусочки монеток плавают после «Дальше», на ферме, в магазине и меню; собираются кликом", function () {
    var st = baseState({ claimGift: true });
    withApp({ state: st }, function (host) {
      openExercise(st, "n1", "n1-01");
      var cur = F.App.getCurrent();
      var bal = F.Economy.balance(st);
      answerCorrect(host, cur.instance);
      var domCoins = host.querySelectorAll('[data-testid="pending-coin"]');
      assert(domCoins.length >= 2, "кусочки монеток появились после верного ответа");
      eq(domCoins[0].getAttribute("data-coin-id"), "pc:n1-01:first:1", "id первого кусочка");
      eq(domCoins[0].getAttribute("data-coin-group"), "pc:n1-01:first", "группа кусочка");
      var pieceCount = domCoins.length;
      // уходим «Дальше» с невыбранными монетками: без экрана итога серии — сразу следующее задание
      click(q(host, ".fg-next"), "Дальше");
      assert(tid(host, "screen-exercise"), "сразу следующее задание, без экрана выхода");
      assert(!tid(host, "screen-series-result"), "экрана итога серии нет");
      var coin2 = q(host, '[data-testid="pending-coin"]');
      assert(coin2, "монетки остались на следующем экране");
      eq(coin2.getAttribute("data-coin-id"), "pc:n1-01:first:1", "та же монетка");
      eq(host.querySelectorAll('[data-testid="pending-coin"]').length, pieceCount, "все кусочки на месте");
      eq(F.Economy.balance(st), bal, "баланс всё ещё без награды");
      eq(F.Economy.pendingTotal(st), 20, "награда 20 по-прежнему ждёт в pending");
      // ферма, магазин, меню — монетки плавают везде
      F.App.showScreen("farm");
      assert(q(host, '[data-testid="pending-coin"]'), "монетки на ферме");
      F.App.showScreen("shop", { from: "farm" });
      assert(q(host, '[data-testid="pending-coin"]'), "монетки в магазине");
      F.App.showScreen("menu");
      var coinMenu = q(host, '[data-testid="pending-coin"]');
      assert(coinMenu, "монетка в меню");
      assert(F.Economy.verify(st).ok, "verify с pending: " + F.Economy.verify(st).errors.join("; "));
      collectAllCoins(host);
      eq(F.Economy.balance(st), bal + 20, "сбор всех кусочков в меню дал +20");
      eq(st.pendingCoins.length, 0, "pending пуст");
      eq(host.getAttribute("data-pending"), "0", "бейдж pending сброшен");
      assert(!q(host, '[data-testid="pending-coin"]'), "монеток в DOM не осталось");
      eq(countFirstEvents(st, "n1-01"), 1, "first:n1-01 в журнале");
    });
  });

  test("M3-F/M10: перезагрузка восстанавливает кусочки из сохранения; сбор даёт +20; verify ok", function () {
    F.Storage.reset();
    var host1 = makeHost();
    var host2 = null;
    try {
      F.App.init({ root: host1 });
      F.App.showScreen("sections");
      click(tid(host1, "section-start-n1"), "Начать раздел n1");
      var cur = F.App.getCurrent();
      var id = cur.exerciseId;
      answerCorrect(host1, cur.instance);
      var beforeCount = F.App.getState().pendingCoins.length;
      assert(beforeCount >= 2, "кусочки до перезагрузки");
      assert(q(host1, '[data-testid="pending-coin"]'), "монетки до перезагрузки");
      var saved = F.Storage.load();
      eq(saved.pendingCoins.length, beforeCount, "pending-кусочки в сохранении");
      eq(saved.pendingCoins[0].id, "pc:" + id + ":first:1", "id первого кусочка в сохранении");
      eq(saved.coins, 50, "баланс в сохранении — только подарок");
      F.App.destroy();
      removeHost(host1);
      host1 = null;

      host2 = makeHost();
      F.App.init({ root: host2 });
      var st2 = F.App.getState();
      eq(st2.pendingCoins.length, beforeCount, "pending восстановлен после перезагрузки");
      var coin = q(host2, '[data-testid="pending-coin"]');
      assert(coin, "монетка плавает после перезагрузки (меню)");
      eq(coin.getAttribute("data-coin-id"), "pc:" + id + ":first:1", "та же монетка");
      eq(tid(host2, "menu-note").textContent.indexOf("Монетки: 50") !== -1, true, "счётчик в меню без pending");
      var firstNominal = Number(coin.getAttribute("data-coin-nominal"));
      coin.click();
      eq(F.Economy.balance(st2), 50 + firstNominal, "клик дал номинал одного кусочка");
      assert(st2.pendingCoins.length >= 1, "остальные кусочки остались");
      collectAllCoins(host2);
      eq(F.Economy.balance(st2), 70, "сбор всех кусочков дал +20 (50 + 20)");
      eq(st2.pendingCoins.length, 0, "pending пуст");
      eq(countFirstEvents(st2, id), 1, "first-событие одно");
      assert(F.Economy.verify(st2).ok, "verify после сбора: " + F.Economy.verify(st2).errors.join("; "));
      var loaded2 = F.Storage.load();
      eq(loaded2.coins, 70, "собранное сохранено");
      eq(loaded2.pendingCoins.length, 0, "пустой pending сохранён");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      if (host1) removeHost(host1);
      if (host2) removeHost(host2);
      F.Storage.reset();
    }
  });

  test("M3-F/M10: два упражнения подряд без сбора — кусочки двух наград; собираются по клику", function () {
    var st = baseState({ claimGift: true });
    withApp({ state: st }, function (host) {
      var bal = F.Economy.balance(st);
      openExercise(st, "n1", "n1-01");
      answerCorrect(host, F.App.getCurrent().instance);
      var piecesA = st.pendingCoins.length;
      openExercise(st, "n1", "n1-02");
      answerCorrect(host, F.App.getCurrent().instance);
      var totalPieces = st.pendingCoins.length;
      assert(totalPieces > piecesA, "вторая награда добавила кусочки");
      eq(F.Economy.pendingTotal(st), 40, "суммарно 40 ждут");
      eq(F.Economy.balance(st), bal, "баланс не изменился");
      var coins = host.querySelectorAll('[data-testid="pending-coin"], [data-testid="pending-coin-stack"]');
      assert(coins.length >= 1, "монетки в DOM");
      var firstCoin = q(host, '[data-testid="pending-coin"]');
      assert(firstCoin, "первый кусочек в DOM");
      var firstId = firstCoin.getAttribute("data-coin-id");
      assert(/^pc:n1-0[12]:first:\d+$/.test(firstId), "id кусочка из первой или второй награды: " + firstId);
      var nominal = Number(firstCoin.getAttribute("data-coin-nominal"));
      firstCoin.click();
      eq(F.Economy.balance(st), bal + nominal, "клик по кусочку дал его номинал");
      eq(st.pendingCoins.length, totalPieces - 1, "остальные кусочки на месте");
      collectAllCoins(host);
      eq(F.Economy.balance(st), bal + 40, "собраны обе награды по 20");
      eq(st.pendingCoins.length, 0, "pending пуст");
      assert(!q(host, '[data-testid="pending-coin"]'), "монеток нет");
      eq(countFirstEvents(st, "n1-01"), 1, "first:n1-01");
      eq(countFirstEvents(st, "n1-02"), 1, "first:n1-02");
      assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
    });
  });

  test("M3-F/M10: магазин — нехватка с pending: подсказка «Собери монетки» и кнопка «Собрать», потом покупка", function () {
    var st = baseState({ claimGift: true });
    withApp({ state: st }, function (host) {
      openExercise(st, "n1", "n1-01");
      answerCorrect(host, F.App.getCurrent().instance);
      eq(F.Economy.pendingTotal(st), 20, "pending 20");
      eq(F.Economy.balance(st), 50, "баланс 50");
      F.App.showScreen("shop", { from: "pen" });
      click(tid(host, "shop-cat-upgrade"), "Постройки");
      var miss = tid(host, "shop-missing-feeder");
      assert(miss, "нехватка на кормушку (60 > 50)");
      assert(miss.textContent.indexOf("Ещё 10 монеток") !== -1, "не хватает 10: " + miss.textContent);
      assert(miss.textContent.indexOf("Собери монетки: +20") !== -1, "подсказка собрать: " + miss.textContent);
      var hint = tid(host, "shop-pending-hint");
      assert(hint && !hint.hidden, "баннер «Собери монетки» виден");
      assert(tid(host, "shop-pending-text").textContent.indexOf("+20") !== -1, "баннер +20");
      assert(tid(host, "shop-missing-collect-feeder"), "кнопка Собрать в карточке нехватки");
      assert(tid(host, "shop-collect-pending"), "кнопка Собрать в баннере");
      click(tid(host, "shop-collect-pending"), "Собрать");
      eq(F.Economy.balance(st), 70, "баланс 70 после сбора");
      eq(F.Economy.pendingTotal(st), 0, "pending пуст");
      assert(tid(host, "shop-pending-hint").hidden, "баннер скрылся");
      var buy = tid(host, "shop-buy-feeder");
      assert(buy && !buy.disabled, "после сбора кормушку можно купить");
      click(buy, "Купить кормушку");
      eq(F.Economy.ownedCount(st, "feeder"), 1, "кормушка куплена");
      eq(F.Economy.balance(st), 10, "70 − 60 = 10");
      assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
    });
  });

  test("M3-F/M10: reduced motion — кусочки сразу статичны (без падения/полёта), но кликабельны", function () {
    var st = baseState({ claimGift: true });
    st.settings.reducedMotion = true;
    withApp({ state: st }, function (host) {
      assert(host.classList.contains("reduced-motion"), "класс reduced-motion на корне");
      openExercise(st, "n1", "n1-01");
      answerCorrect(host, F.App.getCurrent().instance);
      var drop = F.App._debugCoinDrop();
      eq(drop.phase, "static", "сразу статичная раскладка номиналов");
      eq(drop.dropVisible, false, "падающей монеты-суммы нет");
      var coins = host.querySelectorAll('[data-testid="pending-coin"]');
      assert(coins.length >= 2, "кусочки есть сразу");
      for (var i = 0; i < coins.length; i++) {
        var cs = window.getComputedStyle(coins[i]);
        eq(cs.animationName, "none", "анимация отключена в reduced motion");
      }
      var bal = F.Economy.balance(st);
      var nominal = Number(coins[0].getAttribute("data-coin-nominal"));
      coins[0].click();
      eq(F.Economy.balance(st), bal + nominal, "кусочек кликабелен и собран");
      collectAllCoins(host);
      eq(F.Economy.balance(st), bal + 20, "все кусочки собраны (+20)");
      eq(st.pendingCoins.length, 0, "pending пуст");
    });
  });

  test("M3-F/M10: «Взрослым» — экспорт/импорт сохраняет pending-кусочки и восстанавливает слой", function () {
    var st = baseState({ claimGift: true });
    withApp({ state: st }, function (host) {
      openExercise(st, "n1", "n1-01");
      answerCorrect(host, F.App.getCurrent().instance);
      var pieceCount = st.pendingCoins.length;
      assert(pieceCount >= 2, "pending создан кусочками");
      F.App.showScreen("adults");
      var expArea = tid(host, "adults-export-text");
      var parsed = JSON.parse(expArea.value);
      eq(parsed.pendingCoins.length, pieceCount, "кусочки в экспорте");
      eq(parsed.pendingCoins[0].id, "pc:n1-01:first:1", "id кусочка в экспорте");
      eq(parsed.coins, 50, "баланс в экспорте без pending");
      // собираем монетки, затем импортируем экспорт обратно — pending вернулся
      collectAllCoins(host);
      eq(F.Economy.balance(F.App.getState()), 70, "собрано +20");
      var impArea = tid(host, "adults-import-text");
      impArea.value = expArea.value;
      click(tid(host, "adults-import-btn"), "Импортировать");
      var msg = tid(host, "adults-msg");
      assert(!msg.hidden && msg.textContent.indexOf("загружено") !== -1, "импорт прошёл: " + msg.textContent);
      var stAfter = F.App.getState();
      eq(stAfter.pendingCoins.length, pieceCount, "кусочки восстановлены импортом");
      eq(F.Economy.balance(stAfter), 50, "баланс импортирован без pending");
      var coin = q(host, '[data-testid="pending-coin"]');
      assert(coin, "слой монеток показан после импорта");
      collectAllCoins(host);
      eq(F.Economy.balance(stAfter), 70, "сбор после импорта +20");
      assert(F.Economy.verify(stAfter).ok, "verify после импорта и сбора: " + F.Economy.verify(stAfter).errors.join("; "));
    });
  });

  test("M3-ревью №1: «Полный микс» f-25 передаёт в генератор объекты meta и обновляет историю антиповтора", function () {
    var st = baseState({ claimGift: true, completed: sectionsCompleted([["a", 25], ["b", 25], ["c", 25], ["d", 25], ["e", 25]]) });
    var origNext = F.Content.mixedGenerator.next;
    var calls = [];
    F.Content.mixedGenerator.next = function (rng, opts) {
      var hist = (opts && Array.isArray(opts.history)) ? opts.history : [];
      calls.push({
        len: hist.length,
        allObjects: hist.every(function (h) { return h && typeof h === "object" && typeof h.signature === "string"; }),
        copy: hist.slice()
      });
      var res = origNext.apply(this, arguments);
      calls[calls.length - 1].signature = res && res.meta ? res.meta.signature : null;
      return res;
    };
    try {
      withApp({ state: st }, function (host) {
        for (var i = 0; i < 3; i++) {
          openExercise(st, "f", "f-25");
          var cur = F.App.getCurrent();
          eq(cur.exerciseId, "f-25", "f-25 открыт");
          answerCorrect(host, cur.instance);
        }
        eq(calls.length, 3, "генератор вызван 3 раза");
        eq(calls[0].len, 0, "первый вызов — пустая история");
        eq(calls[1].len, 1, "во второй истории 1 запись");
        eq(calls[2].len, 2, "в третьей — 2 записи");
        assert(calls[1].allObjects, "история передаётся объектами meta, а не строками");
        assert(calls[0].signature, "meta.signature получена");
        eq(calls[1].copy[0].signature, calls[0].signature, "в истории именно meta предыдущего задания");
        assert(typeof calls[1].copy[0].answer === "string" || typeof calls[1].copy[0].answer === "number" || calls[1].copy[0].answer !== undefined, "в meta есть ответ для окна антиповтора");
        eq(F.App._mixedHistory.length, 3, "_mixedHistory пополняется");
        F.App._mixedHistory.forEach(function (h) {
          assert(h && typeof h === "object" && typeof h.signature === "string", "элемент истории — объект meta с signature");
        });
      });
    } finally {
      F.Content.mixedGenerator.next = origNext;
    }
  });

  test("M3-ревью №2: зона — один заголовок с уровнем в DOM-панели, шапка не перекрывает топбар", function () {
    var st = baseState({ claimGift: true, completed: sectionIds("a", 25) });
    st.owned.chick = 1;
    st.owned.coop_perch = 1;
    withApp({ state: st }, function (host) {
      host.style.width = "1280px";
      host.style.height = "720px";
      var style = document.createElement("style");
      style.textContent = ".app-zone-probe .app-screen { height: 720px; }";
      document.head.appendChild(style);
      try {
        F.App.showScreen("zone", { zoneId: "coop" });
        var topbar = q(host, ".app-topbar");
        var header = tid(host, "zone-header");
        var canvas = tid(host, "zone-canvas");
        assert(topbar && header && canvas, "топбар, шапка и canvas зоны");
        var tbRect = topbar.getBoundingClientRect();
        var hRect = header.getBoundingClientRect();
        assert(hRect.top >= tbRect.bottom - 1, "шапка зоны под топбаром, не поверх: " + hRect.top + " vs " + tbRect.bottom);
        assert(Math.abs(hRect.width - 1280) < 600, "шапка в пределах экрана");
        eq(window.getComputedStyle(header).position, "static", "шапка в потоке, не absolute");
        eq(host.querySelectorAll(".farm-zone-title").length, 1, "ровно один заголовок зоны в DOM");
        eq(host.querySelectorAll(".farm-zone-level").length, 1, "ровно один уровень зоны в DOM");
        assert(tid(host, "zone-name").textContent.indexOf("Курятник") !== -1, "название в шапке");
        assert(tid(host, "zone-level").textContent.indexOf("Уровень зоны 2 из 6") !== -1, "уровень в шапке");
        eq(tid(host, "zone-top-title").textContent, "Зона фермы", "топбар не дублирует название зоны");
        assert(header.compareDocumentPosition(canvas) & Node.DOCUMENT_POSITION_FOLLOWING, "шапка перед canvas в DOM-панели зоны");
        var backBtn = tid(host, "zone-top-back");
        var bRect = backBtn.getBoundingClientRect();
        var hit = document.elementFromPoint(bRect.left + bRect.width / 2, bRect.top + bRect.height / 2);
        assert(hit === backBtn || backBtn.contains(hit), "верхняя кнопка Назад не перекрыта шапкой");
      } finally {
        if (style.parentNode) style.parentNode.removeChild(style);
      }
    });
  });

  test("M3-ревью №3: панель «Покормить» на десктопе 1280×720 не обрезает карточки механик", function () {
    if (!window.matchMedia || !window.matchMedia("(min-width: 1000px)").matches) return;
    var st = baseState({ claimGift: true });
    withApp({ state: st }, function (host) {
      F.App.showScreen("pen");
      click(tid(host, "pen-feed-btn"), "Покормить");
      var panel = tid(host, "care-panel");
      assert(panel, "панель открыта");
      var pRect = panel.getBoundingClientRect();
      assert(pRect.height <= 700, "панель умещается в 720-е окно (≤ 700 px): " + pRect.height);
      var cards = panel.querySelectorAll(".care-mech-card");
      assert(cards.length >= 4, "карточки механик есть: " + cards.length);
      for (var i = 0; i < cards.length; i++) {
        var r = cards[i].getBoundingClientRect();
        assert(r.bottom <= pRect.bottom + 1, "карточка механики целиком в панели: " + r.bottom + " vs " + pRect.bottom);
      }
      assert(panel.scrollHeight <= panel.clientHeight + 1, "панель без внутренней обрезки: " + panel.scrollHeight + " vs " + panel.clientHeight);
      var actions = panel.querySelector(".care-actions");
      assert(actions && actions.getBoundingClientRect().bottom <= pRect.bottom + 1, "кнопка «Позже» в панели видна");
    });
  });

  test("M3-ревью №4: возвращение на ферму чередует return_1 и return_2", function () {
    var st = baseState({ claimGift: true, completed: ["a-01"] });
    var l1 = F.Content.getLine("return_1");
    var l2 = F.Content.getLine("return_2");
    assert(l1 && l2 && l1.text && l2.text, "обе реплики возвращения есть");
    withApp({ state: st }, function (host) {
      F.App.showScreen("farm");
      var t1 = tid(host, "app-toast");
      assert(t1 && t1.textContent.indexOf(l1.text) !== -1, "первое возвращение — return_1: " + (t1 && t1.textContent));
      F.App.showScreen("menu");
      F.App.showScreen("farm");
      var t2 = tid(host, "app-toast");
      assert(t2 && t2.textContent.indexOf(l2.text) !== -1, "второе возвращение — return_2: " + (t2 && t2.textContent));
      F.App.showScreen("menu");
      F.App.showScreen("farm");
      var t3 = tid(host, "app-toast");
      assert(t3 && t3.textContent.indexOf(l1.text) !== -1, "третье возвращение — снова return_1");
    });
  });

  test("M3-ревью №7: у 12 товаров «Для животных» разные жетоны-иконки", function () {
    var st = baseState({ claimGift: true });
    withApp({ state: st }, function (host) {
      F.App.showScreen("shop", { from: "farm" });
      click(tid(host, "shop-cat-animal_upgrade"), "Для животных");
      var cards = host.querySelectorAll(".shop-card");
      eq(cards.length, 12, "12 карточек");
      var seen = {};
      var tokens = [];
      for (var i = 0; i < cards.length; i++) {
        var tok = cards[i].querySelector(".shop-token");
        assert(tok, "жетон у карточки " + i);
        var txt = tok.textContent.trim();
        assert(txt.length > 0, "жетон не пустой");
        assert(txt !== "У", "жетон не одинаковая буква У");
        assert(!seen[txt], "жетон уникален: " + txt);
        seen[txt] = true;
        tokens.push(txt);
      }
      eq(tokens.length, 12, "12 уникальных жетонов");
    });
  });

  // ======================= M8-B: микс f, непрерывные серии, слияние монеток =======================

  var TINY_PNG_B = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

  test("M8-B: раздел f открыт с чистого старта и даёт только задания n1 (до 20); после n2/n3 темы расширяются", function () {
    var gen = F.Content.mixedGenerator;
    var origNext = gen.next;
    var lastOpts = null;
    var lastMeta = null;
    gen.next = function (rng, opts) {
      lastOpts = opts || {};
      var res = origNext.apply(this, arguments);
      lastMeta = res && res.meta ? res.meta : null;
      return res;
    };
    try {
      var stClean = baseState({ claimGift: true });
      withApp({ state: stClean }, function (host) {
        F.App.showScreen("sections");
        var f = tid(host, "section-f");
        assert(f && f.getAttribute("data-unlocked") === "true", "f открыт с чистого старта");
        assert(!tid(host, "section-lock-f"), "у f нет замка");
        assert(f.textContent.indexOf("Закрыт") === -1, "f не пишет про закрытие");
        assert(!tid(host, "section-start-f").disabled, "кнопка f активна");
        click(tid(host, "section-start-f"), "Начать f");
        assert(tid(host, "screen-exercise"), "экран упражнения f");
        var cur = F.App.getCurrent();
        assert(/^f-\d+$/.test(cur.exerciseId), "id из раздела f: " + cur.exerciseId);
        eq(cur.instance.mode, "choice", "микс — choice");
        assert(Array.isArray(lastOpts.availableTopics), "availableTopics передан");
        eq(lastOpts.availableTopics.join(","), "n1", "открыт только n1");
        assert(lastMeta && lastMeta.topic === "n1", "тема задания n1");
        assert(/^m-n1-/.test(String(lastMeta.templateId)), "шаблон m-n1-*: " + lastMeta.templateId);
        assert(!/[×x*]|умнож/i.test(cur.instance.prompt), "без умножения: " + cur.instance.prompt);
        var nums = cur.instance.prompt.match(/\d+/g) || [];
        nums.forEach(function (n) { assert(Number(n) <= 20, "числа в prompt ≤20: " + cur.instance.prompt); });
        (cur.instance.options || []).forEach(function (o) {
          if (/^\d+$/.test(String(o.label))) assert(Number(o.label) <= 20, "вариант ≤20: " + o.label);
        });
        // даже f-09 (уровень 5 в шаблоне) при открытом только n1 даёт задание n1
        stClean.series = { sectionId: "f", ids: ["f-09"], index: 0, attempts: 0, currentParams: null, seed: 777, rewarded: [] };
        F.App.showScreen("exercise", { sectionId: "f", id: "f-09" });
        assert(tid(host, "screen-exercise"), "f-09 открыт");
        eq(F.App.getCurrent().exerciseId, "f-09", "f-09");
        assert(lastMeta && lastMeta.topic === "n1", "f-09 при открытом только n1 — тема n1: " + (lastMeta && lastMeta.topic));
      });

      var stN2 = baseState({ claimGift: true, completed: sectionIds("n1", 25) });
      withApp({ state: stN2 }, function (host) {
        var topics = {};
        for (var k = 0; k < 40; k++) {
          var id = "f-25";
          stN2.series = { sectionId: "f", ids: [id], index: 0, attempts: 0, currentParams: null, seed: 2000 + k, rewarded: [] };
          F.App.showScreen("exercise", { sectionId: "f", id: id });
          assert(tid(host, "screen-exercise"), "f-задание открыто: " + id);
          assert(lastOpts && Array.isArray(lastOpts.availableTopics), "availableTopics передан");
          var wantTopics = ["n1", "n2"];
          eq(lastOpts.availableTopics.join(","), wantTopics.join(","), "после n1 доступны n1 и n2");
          assert(lastMeta && wantTopics.indexOf(lastMeta.topic) !== -1, "тема только из открытых: " + (lastMeta && lastMeta.topic));
          topics[lastMeta.topic] = true;
          assert(/^m-n[12]-/.test(String(lastMeta.templateId)), "шаблон из m-n1/m-n2: " + lastMeta.templateId);
        }
        assert(topics.n2, "в миксе появились задания n2");
        assert(topics.n1, "задания n1 тоже встречаются");
      });

      var stN3 = baseState({ claimGift: true, completed: sectionIds("n3", 25) });
      withApp({ state: stN3 }, function (host) {
        var topics3 = {};
        for (var k3 = 0; k3 < 40; k3++) {
          var id3 = "f-25";
          stN3.series = { sectionId: "f", ids: [id3], index: 0, attempts: 0, currentParams: null, seed: 3000 + k3, rewarded: [] };
          F.App.showScreen("exercise", { sectionId: "f", id: id3 });
          eq(lastOpts.availableTopics.join(","), "n1,n2,n3,b", "после n3 открыты n1..n3 и следующий раздел b");
          assert(lastMeta && ["n1", "n2", "n3", "b"].indexOf(lastMeta.topic) !== -1, "тема только из открытых: " + (lastMeta && lastMeta.topic));
          topics3[lastMeta.topic] = true;
        }
        assert(topics3.n3, "в миксе появились задания n3");
        assert(topics3.n1 || topics3.n2, "прежние темы тоже встречаются");
      });
    } finally {
      gen.next = origNext;
    }
  });

  test("M8-B: после 4-го задания сразу следующая серия (без экрана итога и «Покормим?») — до приза", function () {
    var st = baseState({ claimGift: true });
    withApp({ state: st }, function (host) {
      F.App.showScreen("sections");
      click(tid(host, "section-start-n1"), "Начать раздел n1");
      assert(tid(host, "screen-exercise"), "экран упражнения");
      eq(st.series.ids.length, 4, "серия из 4");
      var firstBatch = st.series.ids.slice();
      for (var step = 0; step < 4; step++) {
        var cur = F.App.getCurrent();
        var title = q(host, ".app-topbar-title") ? q(host, ".app-topbar-title").textContent : "";
        assert(title.indexOf("шаг " + (step + 1) + " из 4") !== -1, "шаг " + (step + 1) + " из 4: " + title);
        assert(title.indexOf("пройдено " + step + " из 25") !== -1, "пройдено " + step + " из 25: " + title);
        answerCorrect(host, cur.instance);
        assert(!tid(host, "screen-series-result"), "нет экрана итога серии");
        assert(!tid(host, "care-suggestion"), "нет предложения покормить между заданиями");
        click(q(host, ".fg-next"), "Дальше");
        assert(tid(host, "screen-exercise"), "сразу следующее задание после шага " + (step + 1));
        assert(!tid(host, "screen-series-result"), "экран серии не показан");
        assert(!tid(host, "screen-prize"), "приза ещё нет");
        assert(!tid(host, "care-suggestion"), "нет предложения покормить после 4-го задания");
      }
      eq(F.Progress.countCompleted(st, "n1"), 4, "4 задания пройдено");
      eq(st.series.index, 0, "новая серия с начала");
      eq(st.series.ids.length, 4, "новая серия из 4");
      st.series.ids.forEach(function (id) {
        assert(!st.completed[id], "в новой серии только нерешённые: " + id);
      });
      var cur5 = F.App.getCurrent();
      eq(cur5.exerciseId, st.series.ids[0], "5-е задание — первое новой серии");
      eq(cur5.repeat, false, "не повтор");
      var title5 = q(host, ".app-topbar-title").textContent;
      assert(title5.indexOf("шаг 1 из 4") !== -1, "счётчик шагов новой серии: " + title5);
      assert(title5.indexOf("пройдено 4 из 25") !== -1, "счётчик пройденного: " + title5);
      st.series.ids.forEach(function (id) {
        assert(firstBatch.indexOf(id) === -1, "новая серия не повторяет пройденные: " + id);
      });
      assert(F.Economy.verify(st).ok, "verify ok: " + F.Economy.verify(st).errors.join("; "));
    });
  });

  test("M8-B: повтор идёт без остановок; 25/25 f даёт приз; «Курс пройден!» — по всем линейным разделам", function () {
    // повтор: после 4-го задания сразу новая серия повтора
    var stR = baseState({ claimGift: true, completed: sectionIds("a", 25) });
    withApp({ state: stR }, function (host) {
      F.App.showScreen("sections");
      click(tid(host, "section-start-a"), "Повторить раздел a");
      assert(tid(host, "screen-exercise"), "экран повтора");
      eq(F.App.getCurrent().repeat, true, "признак повтора");
      var ids1 = stR.series.ids.slice();
      eq(ids1.length, 4, "серия повтора из 4");
      for (var r = 0; r < 4; r++) {
        var cur = F.App.getCurrent();
        answerCorrect(host, cur.instance);
        click(q(host, ".fg-next"), "Дальше (повтор " + (r + 1) + ")");
        assert(tid(host, "screen-exercise"), "повтор продолжается без остановок: шаг " + (r + 1));
        assert(!tid(host, "screen-series-result"), "экрана итога серии нет и в повторе");
        assert(!tid(host, "care-suggestion"), "предложения покормить нет и в повторе");
        assert(!tid(host, "screen-prize"), "приза в повторе нет");
      }
      eq(F.App.getCurrent().repeat, true, "новая серия повтора");
      eq(stR.series.index, 0, "новая серия повтора с начала");
      assert(stR.series.ids.length >= 3 && stR.series.ids.length <= 4, "размер новой серии повтора: " + stR.series.ids.length);
      eq(countFirstEvents(stR, "a-01"), 1, "first-события повторов не дублируются");
      assert(F.Economy.verify(stR).ok, "verify повтора: " + F.Economy.verify(stR).errors.join("; "));
    });

    // f: 25/25 — приз; пока линейные не пройдены, это не «Курс пройден!»
    var stF = baseState({ claimGift: true, completed: sectionIds("f", 24) });
    withApp({ state: stF }, function (host) {
      F.App.showScreen("sections");
      click(tid(host, "section-start-f"), "Продолжить f");
      var curF = F.App.getCurrent();
      eq(curF.exerciseId, "f-25", "осталось f-25");
      answerCorrect(host, curF.instance);
      eq(F.Progress.countCompleted(stF, "f"), 25, "25 из 25 f");
      click(q(host, ".fg-next"), "Дальше");
      assert(tid(host, "screen-prize"), "экран приза f");
      assert(!tid(host, "screen-series-result"), "без экрана серии");
      assert(tid(host, "prize-name").textContent.indexOf("Пряничный домик") !== -1, "приз f — Пряничный домик");
      assert(tid(host, "prize-title").textContent.indexOf("Курс пройден!") === -1, "f не делает курс пройденным до линейных");
      assert(tid(host, "care-suggestion"), "на призе есть «Покормим?»");
      assert(F.Economy.verify(stF).ok, "verify f: " + F.Economy.verify(stF).errors.join("; "));
    });

    // все линейные n1…e пройдены, f не пройден — курс пройден, f не блокирует
    var linear = [["n1", 25], ["n2", 25], ["n3", 25], ["b", 25], ["a", 25], ["c", 25], ["d", 25], ["e", 25]];
    var stLin = baseState({ claimGift: true, completed: sectionsCompleted(linear) });
    eq(F.Progress.countCompleted(stLin, "f"), 0, "f не пройден");
    withApp({ state: stLin }, function (host) {
      F.App.showScreen("prize", { sectionId: "e", fresh: true });
      assert(tid(host, "prize-title").textContent.indexOf("Курс пройден!") !== -1, "линейные пройдены — «Курс пройден!»");
      assert(tid(host, "prize-course-done").textContent.indexOf("200") !== -1, "200 заданий курса: " + tid(host, "prize-course-done").textContent);
    });
  });

  test("M8-B/M10: Economy.mergePending и collectPending — слияние кусочков (10+10=20, 5+2=7), цепочка, лимиты 100/500, verify, sanitize, импорт", function () {
    function freshCore() { return F.Storage.defaultState(); }
    function day(y, m, d, h) { return new Date(y, m - 1, d, h == null ? 12 : h, 0, 0, 0).getTime(); }
    function countEv(st, id) {
      var n = 0;
      (st.ledger || []).forEach(function (e) { if (e && e.id === id) n++; });
      return n;
    }
    var now = day(2026, 12, 31, 10);

    // 10 + 10 = 20 (кусочки одной награды)
    var s = freshCore();
    var r1 = F.Economy.rewardExercise(s, { exerciseId: "n1-01", section: "n1", firstTry: true, isRepeat: false, now: now, pieces: [10, 10] });
    eq(r1.amount, 20, "награда 20");
    eq(s.pendingCoins.length, 2, "две pending-записи-кусочка");
    eq(s.pendingCoins[0].id, "pc:n1-01:first:1", "id кусочка 1");
    eq(s.pendingCoins[1].id, "pc:n1-01:first:2", "id кусочка 2");
    eq(s.pendingCoins[0].amount, 10, "номинал 10");
    var m1 = F.Economy.mergePending(s, "pc:n1-01:first:1", "pc:n1-01:first:2", now + 1000);
    assert(m1.ok, "слияние прошло");
    eq(m1.amount, 20, "10+10=20");
    eq(m1.id, "pc:n1-01:first:1", "id объединённой = id первого кусочка");
    eq(s.pendingCoins.length, 1, "одна запись");
    eq(s.pendingCoins[0].amount, 20, "сумма 20");
    eq(s.pendingCoins[0].parts.length, 2, "две части");
    eq(F.Economy.pendingTotal(s), 20, "pendingTotal 20");
    eq(F.Economy.balance(s), 0, "баланс 0 до клика");
    assert(F.Economy.verify(s).ok, "verify после слияния: " + F.Economy.verify(s).errors.join("; "));
    var mAgain = F.Economy.mergePending(s, "pc:n1-01:first:1", "pc:n1-01:first:2", now + 1500);
    eq(mAgain.ok, false, "повторное слияние тех же монеток отклонено");
    eq(s.pendingCoins[0].amount, 20, "сумма не задвоилась");
    eq(F.Economy.mergePending(s, "pc:n1-01:first:1", "pc:n1-01:first:1", now + 1600).ok, false, "слияние монетки сама с собой отклонено");
    var col = F.Economy.collectPending(s, m1.id, now + 2000);
    assert(col.ok, "сбор объединённой прошёл");
    eq(col.amount, 20, "сбор +20 одним кликом");
    eq(s.pendingCoins.length, 0, "pending пуст");
    eq(F.Economy.balance(s), 20, "баланс 20");
    eq(countEv(s, "first:n1-01#1"), 1, "событие кусочка #1 одно");
    eq(countEv(s, "first:n1-01#2"), 1, "событие кусочка #2 одно");
    eq(s.ledger.length, 2, "два события в журнале");
    eq(s.ledger[0].amount + s.ledger[1].amount, 20, "сумма событий 20");
    var col2 = F.Economy.collectPending(s, m1.id, now + 3000);
    eq(col2.amount, 0, "повторный сбор не дублирует");
    eq(F.Economy.balance(s), 20, "баланс не вырос");
    eq(s.ledger.length, 2, "журнал не вырос");
    assert(F.Economy.verify(s).ok, "verify после сбора: " + F.Economy.verify(s).errors.join("; "));
    var dupFirst = F.Economy.rewardExercise(s, { exerciseId: "n1-01", section: "n1", firstTry: true, isRepeat: false, now: now + 4000 });
    eq(dupFirst.amount, 0, "повторное начисление first не платит");
    eq(s.pendingCoins.length, 0, "pending не создан");

    // 5+2=7 (кусочки из разных наград) и цепочка 5+2+10=17
    var s2 = freshCore();
    var a1 = F.Economy.rewardExercise(s2, { exerciseId: "a-01", section: "a", firstTry: false, errors: 1, isRepeat: false, now: now, pieces: [5, 2, 2, 1] });
    var a2 = F.Economy.rewardExercise(s2, { exerciseId: "a-02", section: "a", firstTry: true, errors: 0, isRepeat: false, now: now, pieces: [10, 10] });
    eq(a1.amount, 10, "a-01 10 за ошибку");
    eq(a2.amount, 20, "a-02 20 с первой");
    var mA = F.Economy.mergePending(s2, "pc:a-01:first:1", "pc:a-01:first:2", now + 10);
    eq(mA.ok, true, "слияние 5+2");
    eq(mA.amount, 7, "5+2=7");
    eq(s2.pendingCoins.filter(function (c) { return c.id === mA.id; })[0].parts.length, 2, "две части после 5+2");
    assert(F.Economy.verify(s2).ok, "verify 5+2: " + F.Economy.verify(s2).errors.join("; "));
    var mB = F.Economy.mergePending(s2, mA.id, "pc:a-02:first:1", now + 20);
    eq(mB.ok, true, "слияние цепочки 7+10");
    eq(mB.amount, 17, "цепочка 5+2+10=17");
    var mergedRec = s2.pendingCoins.filter(function (c) { return c.id === mB.id; })[0];
    eq(mergedRec.parts.length, 3, "3 части");
    eq(mergedRec.parts[0].isRepeat, false, "часть firstTry=false сохранена");
    eq(mergedRec.parts[0].amount, 5, "сумма части 1 сохранена");
    assert(F.Economy.verify(s2).ok, "verify цепочки: " + F.Economy.verify(s2).errors.join("; "));
    // rewardExercise не создаёт дубль для упражнения, уже лежащего в parts
    var dupInParts = F.Economy.rewardExercise(s2, { exerciseId: "a-01", section: "a", firstTry: false, isRepeat: false, now: now + 35 });
    eq(dupInParts.amount, 0, "first из parts не дублируется");
    // экспорт/импорт сохраняет объединённую монетку
    var imp = F.Storage.importJSON(F.Storage.exportJSON(s2));
    var impMerged = imp.pendingCoins.filter(function (c) { return c.id === mB.id; })[0];
    assert(impMerged, "импорт: объединённая запись на месте");
    eq(impMerged.amount, 17, "импорт: сумма 17");
    eq(impMerged.parts.length, 3, "импорт: 3 части");
    assert(F.Economy.verify(imp).ok, "verify импорта: " + F.Economy.verify(imp).errors.join("; "));
    var colC = F.Economy.collectPending(imp, mB.id, now + 50);
    eq(colC.amount, 17, "сбор объединённой после импорта +17");
    eq(countEv(imp, "first:a-01#1"), 1, "событие a-01#1");
    eq(countEv(imp, "first:a-02#1"), 1, "событие a-02#1");
    assert(F.Economy.verify(imp).ok, "verify после сбора импорта: " + F.Economy.verify(imp).errors.join("; "));

    // sanitize: часть, уже собранная в журнале, отбрасывается; сумма пересчитана
    var s3 = freshCore();
    F.Economy.rewardExercise(s3, { exerciseId: "a-01", section: "a", firstTry: true, isRepeat: false, now: now, pieces: [10, 10] });
    F.Economy.mergePending(s3, "pc:a-01:first:1", "pc:a-01:first:2", now + 1);
    s3.ledger.push({ id: "first:a-01#1", type: "first", amount: 10, ts: now, date: F.Util.localDate(now), exerciseId: "a-01", section: "a", firstTry: true });
    s3.coins = 10;
    var san = F.Storage.sanitize(s3);
    eq(san.pendingCoins.length, 1, "sanitize: одна запись");
    eq(san.pendingCoins[0].amount, 10, "sanitize: осталась сумма 10");
    eq(san.pendingCoins[0].parts.length, 1, "sanitize: одна часть");
    eq(san.pendingCoins[0].parts[0].id, "pc:a-01:first:2", "sanitize: осталась часть #2");
    assert(F.Economy.verify(san).ok, "verify sanitize: " + F.Economy.verify(san).errors.join("; "));

    // строгий импорт объединённой
    var s4 = freshCore();
    F.Economy.rewardExercise(s4, { exerciseId: "a-01", section: "a", firstTry: true, isRepeat: false, now: now, pieces: [10, 10] });
    F.Economy.mergePending(s4, "pc:a-01:first:1", "pc:a-01:first:2", now + 1);
    var goodText = F.Storage.exportJSON(s4);
    var badSum = JSON.parse(goodText);
    badSum.pendingCoins[0].amount = 25;
    expectThrow(function () { F.Storage.importJSON(JSON.stringify(badSum)); }, /частями/i, "сумма не совпадает с частями");
    var badPartAmt = JSON.parse(goodText);
    badPartAmt.pendingCoins[0].parts[1].amount = 7;
    expectThrow(function () { F.Storage.importJSON(JSON.stringify(badPartAmt)); }, /номинал/i, "часть с недопустимым номиналом");
    var badHead = JSON.parse(goodText);
    badHead.pendingCoins[0].id = "pc:a-01:first:2";
    expectThrow(function () { F.Storage.importJSON(JSON.stringify(badHead)); }, /первой частью|повторяется/i, "база не совпадает с первой частью");
    var badNoParts = JSON.parse(goodText);
    badNoParts.pendingCoins[0].parts = [];
    expectThrow(function () { F.Storage.importJSON(JSON.stringify(badNoParts)); }, /без частей/i, "пустые части отклонены");
    var badMix = JSON.parse(goodText);
    badMix.pendingCoins = [{ id: "pc:a-01:first", exerciseId: "a-01", section: "a", amount: 20, firstTry: true, isRepeat: false, createdAt: now }];
    badMix.ledger = [{ id: "first:a-01#1", type: "first", amount: 10, ts: now, date: F.Util.localDate(now), exerciseId: "a-01", section: "a", firstTry: true }];
    badMix.coins = 10;
    expectThrow(function () { F.Storage.importJSON(JSON.stringify(badMix)); }, /смешивает|уже есть/i, "смешение старой и новой разбивки отклонено");

    // walk: 10 повторов по 10 = 100 в pending; 11-й сверх лимита 100/день
    var sw = freshCore();
    var walkIds = [];
    for (var w = 0; w < 10; w++) {
      var rw = F.Economy.rewardExercise(sw, { exerciseId: "a-01", section: "a", firstTry: true, isRepeat: true, now: now + w * 1000, pieces: [5, 5] });
      eq(rw.amount, 10, "walk " + (w + 1) + " создан (10)");
      walkIds.push(rw.id);
    }
    eq(F.Economy.pendingTotal(sw), 100, "pending walk 100");
    var extraWalk = F.Economy.rewardExercise(sw, { exerciseId: "a-02", section: "a", firstTry: true, isRepeat: true, now: now + 50000 });
    eq(extraWalk.amount, 0, "11-й повтор сверх лимита 100/день");
    assert(F.Economy.verify(sw).ok, "verify walk pending: " + F.Economy.verify(sw).errors.join("; "));
    var colW = F.Economy.collectAllPending(sw, now + 60000);
    eq(colW.amount, 100, "сбор всех walk-кусочков +100");
    eq(sw.daily.walkEarned, 100, "дневной счётчик 100");
    eq(F.Economy.balance(sw), 100, "баланс 100");
    eq(sw.ledger.filter(function (e) { return e && e.type === "walk"; }).length, 20, "20 walk-событий (10 наград × 2 кусочка)");
    assert(F.Economy.verify(sw).ok, "verify walk collected: " + F.Economy.verify(sw).errors.join("; "));

    // first: 25×20=500 в pending; лимит раздела 500 держится, сверх не платит
    var sf = freshCore();
    var chainId = null;
    for (var n = 1; n <= 25; n++) {
      var idn = "a-" + pad2(n);
      var rf = F.Economy.rewardExercise(sf, { exerciseId: idn, section: "a", firstTry: true, isRepeat: false, now: now, pieces: [10, 10] });
      eq(rf.amount, 20, "first " + idn + " +20");
      for (var pcIdx = 0; pcIdx < rf.pendingCoins.length; pcIdx++) {
        if (!chainId) chainId = rf.pendingCoins[pcIdx].id;
        else {
          var mf = F.Economy.mergePending(sf, chainId, rf.pendingCoins[pcIdx].id, now + n);
          assert(mf.ok, "слияние first " + n + "." + (pcIdx + 1));
          chainId = mf.id;
        }
      }
    }
    eq(sf.pendingCoins.length, 1, "25 наград — одна объединённая");
    eq(sf.pendingCoins[0].amount, 500, "объединённая +500");
    eq(sf.pendingCoins[0].parts.length, 50, "50 частей-кусочков");
    var overF = F.Economy.rewardExercise(sf, { exerciseId: "a-26", section: "a", firstTry: true, isRepeat: false, now: now });
    eq(overF.amount, 0, "сверх 500 с объединённой не платит");
    assert(F.Economy.verify(sf).ok, "verify first merged: " + F.Economy.verify(sf).errors.join("; "));
    var colF = F.Economy.collectPending(sf, chainId, now + 100);
    eq(colF.amount, 500, "сбор объединённой first +500");
    eq(F.Economy.balance(sf), 500, "баланс 500");
    eq(sf.ledger.filter(function (e) { return e && e.type === "first"; }).length, 50, "50 first-событий-кусочков");
    assert(F.Economy.verify(sf).ok, "verify first collected: " + F.Economy.verify(sf).errors.join("; "));
  });

  test("M8-B/M10: монетки плавают и сливаются в приложении — 10+10 → «+20», клик +20, перезагрузка, физика встречи", function () {
    F.Storage.reset();
    var host1 = makeHost();
    var host2 = null;
    try {
      var st = baseState({ claimGift: true });
      F.Economy.rewardExercise(st, { exerciseId: "n1-01", section: "n1", firstTry: true, isRepeat: false, now: Date.now(), pieces: [10, 10] });
      F.Storage.save(st);
      F.App.init({ root: host1 });
      var live = F.App.getState();
      F.App.showScreen("sections");
      eq(live.pendingCoins.length, 2, "две pending-записи-кусочка");
      var domCoins0 = host1.querySelectorAll('[data-testid="pending-coin"]');
      eq(domCoins0.length, 2, "две монетки в DOM");
      eq(domCoins0[0].querySelector(".app-coin-face").textContent, "10", "на кусочке написано 10");
      var phys = F.App._debugCoinPhysics();
      assert(phys.active, "физика плавания запущена");
      eq(phys.coins.length, 2, "две монетки в физике");
      phys.coins.forEach(function (c) {
        assert(c.r >= 50, "радиус номинала 10 — 50 px: " + c.r);
        assert(c.x > 0 && c.y > 0, "монетка в пределах экрана: " + c.x + "," + c.y);
      });
      var merged = F.App._debugMergeCoins("pc:n1-01:first:1", "pc:n1-01:first:2");
      eq(merged, true, "слияние при встрече прошло");
      eq(live.pendingCoins.length, 1, "в state одна запись");
      eq(live.pendingCoins[0].amount, 20, "сумма 20");
      eq(live.pendingCoins[0].parts.length, 2, "две части");
      var domCoins = host1.querySelectorAll('[data-testid="pending-coin"]');
      eq(domCoins.length, 1, "в DOM одна монетка");
      eq(domCoins[0].querySelector(".app-coin-face").textContent, "+20", "на монетке «+20»");
      eq(domCoins[0].getAttribute("aria-label"), "Монетка +20", "aria-label «+20»");
      eq(domCoins[0].getAttribute("data-coin-merged"), "true", "признак объединённой");
      assert(Number(domCoins[0].getAttribute("data-coin-radius")) > 50, "объединённая крупнее кусочка 10");
      eq(host1.getAttribute("data-pending"), "20", "бейдж ожидающих +20 у счётчика");
      assert(F.Economy.verify(live).ok, "verify после слияния: " + F.Economy.verify(live).errors.join("; "));
      var saved = F.Storage.load();
      eq(saved.pendingCoins.length, 1, "объединённая сохранена");
      eq(saved.pendingCoins[0].amount, 20, "в сохранении сумма 20");
      eq(saved.pendingCoins[0].parts.length, 2, "в сохранении 2 части");
      // перезагрузка восстанавливает объединённую монетку
      F.App.destroy();
      removeHost(host1);
      host1 = null;
      host2 = makeHost();
      F.App.init({ root: host2 });
      var live2 = F.App.getState();
      eq(live2.pendingCoins.length, 1, "после перезагрузки одна объединённая");
      eq(live2.pendingCoins[0].amount, 20, "после перезагрузки сумма 20");
      var coin2 = q(host2, '[data-testid="pending-coin"]');
      assert(coin2, "монетка плавает после перезагрузки");
      assert(coin2.classList.contains("app-coin--merged"), "класс объединённой");
      eq(coin2.querySelector(".app-coin-face").textContent, "+20", "«+20» после перезагрузки");
      var balBefore = F.Economy.balance(live2);
      coin2.click();
      eq(F.Economy.balance(live2), balBefore + 20, "клик собрал +20");
      eq(live2.pendingCoins.length, 0, "pending пуст");
      eq(countFirstEvents(live2, "n1-01"), 1, "first:n1-01 одна группа");
      eq(live2.ledger.filter(function (e) { return e && e.type === "first" && e.exerciseId === "n1-01"; }).length, 2, "два события-кусочка");
      assert(!q(host2, '[data-testid="pending-coin"]'), "монеток в DOM не осталось");
      assert(F.Economy.verify(live2).ok, "verify после клика: " + F.Economy.verify(live2).errors.join("; "));
    } finally {
      try { F.App.destroy(); } catch (e) {}
      if (host1) removeHost(host1);
      if (host2) removeHost(host2);
      F.Storage.reset();
    }
  });

  test("M8-B/M10/M11-A: физика монеток — слабый дрейф без магнетизма, слияние при встрече; reduced motion — без движения и слияния", function () {
    var st = baseState({ claimGift: true });
    withApp({ state: st }, function (host) {
      F.Economy.rewardExercise(st, { exerciseId: "n1-01", section: "n1", firstTry: false, errors: 1, isRepeat: false, now: Date.now(), pieces: [5, 5] });
      F.Economy.rewardExercise(st, { exerciseId: "n1-02", section: "n1", firstTry: false, errors: 1, isRepeat: false, now: Date.now() + 1, pieces: [5, 5] });
      F.App.showScreen("sections");
      eq(st.pendingCoins.length, 4, "четыре кусочка ждут");
      var met = false;
      for (var k = 0; k < 4 && !met; k++) {
        var res = F.App._debugStepCoins(0.05, 5);
        met = !!(res && res.merged);
      }
      eq(met, false, "за первую секунду слабого дрейфа кусочки не слипаются сами");
      eq(st.pendingCoins.length, 4, "все четыре кусочка целы");
      assert(F.App._debugCoinPhysics().active, "физика активна");
      var mergedOk = F.App._debugMergeCoins("pc:n1-01:first:1", "pc:n1-02:first:1");
      eq(mergedOk, true, "слияние при фактической встрече");
      eq(st.pendingCoins.length, 3, "стало меньше записей: " + st.pendingCoins.length);
      var mergedRec = st.pendingCoins.filter(function (c) { return c.parts && c.parts.length > 1; })[0];
      assert(mergedRec, "есть объединённая монетка");
      eq(mergedRec.amount, 10, "5+5=10");
      eq(mergedRec.parts.length, 2, "две части");
      var coin = q(host, '[data-testid="pending-coin"][data-coin-merged="true"]');
      assert(coin && coin.querySelector(".app-coin-face").textContent === "+10", "в DOM «+10»");
      assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
    });

    var stR = baseState({ claimGift: true });
    stR.settings.reducedMotion = true;
    withApp({ state: stR }, function (host) {
      F.Economy.rewardExercise(stR, { exerciseId: "n1-01", section: "n1", firstTry: false, errors: 1, isRepeat: false, now: Date.now(), pieces: [5, 5] });
      F.Economy.rewardExercise(stR, { exerciseId: "n1-02", section: "n1", firstTry: false, errors: 1, isRepeat: false, now: Date.now() + 1, pieces: [5, 5] });
      F.App.showScreen("sections");
      eq(stR.pendingCoins.length, 4, "четыре кусочка");
      var phys = F.App._debugCoinPhysics();
      eq(phys.active, false, "в reduced motion физика выключена");
      eq(phys.coins.length, 0, "монетки статичны");
      eq(F.App._debugMergeCoins("pc:n1-01:first:1", "pc:n1-02:first:1"), false, "слияние в reduced motion не запускается");
      eq(F.App._debugStepCoins(0.05, 200).merged, false, "шаги физики ничего не сливают");
      eq(stR.pendingCoins.length, 4, "все кусочки на месте");
      var coins = host.querySelectorAll('[data-testid="pending-coin"]');
      eq(coins.length, 4, "четыре монетки в DOM");
      for (var i = 0; i < coins.length; i++) {
        eq(window.getComputedStyle(coins[i]).animationName, "none", "без анимации в reduced motion");
      }
      var bal = F.Economy.balance(stR);
      var nominal = Number(coins[0].getAttribute("data-coin-nominal"));
      coins[0].click();
      eq(F.Economy.balance(stR), bal + nominal, "монетка кликабельна");
      assert(F.Economy.verify(stR).ok, "verify reduced: " + F.Economy.verify(stR).errors.join("; "));
    });
  });

  test("M8-B: ANIMAL_SCALE — цыплёнок меньше курицы и петуха (масштаб и спрайты в зоне coop)", function () {
    var S = F.Farm.animalDisplayScale;
    assert(typeof S === "function", "animalDisplayScale есть");
    assert(S("chick") < S("hen"), "цыплёнок меньше курицы: " + S("chick") + " < " + S("hen"));
    assert(S("hen") < S("rooster"), "курица меньше петуха: " + S("hen") + " < " + S("rooster"));
    assert(S("chick") < S("rooster"), "цыплёнок меньше петуха");
    eq(S("unknown_animal_xyz"), 1, "неизвестное животное — масштаб 1");
    eq(F.Farm.ANIMAL_SCALE.chick, 0.55, "ANIMAL_SCALE.chick");
    var assets = { "animal/chick": TINY_PNG_B, "animal/hen": TINY_PNG_B, "animal/rooster": TINY_PNG_B };
    var canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 600;
    canvas.style.width = "900px";
    canvas.style.height = "600px";
    canvas.style.display = "block";
    document.body.appendChild(canvas);
    try {
      var st = baseState({ claimGift: true });
      st.owned = { sheep_romashka: 1, chick: 1, hen: 1, rooster: 1 };
      st.unlockedZones = F.Farm.getZoneIds();
      var view = F.Farm.createView({ canvas: canvas, state: st, assets: assets });
      try {
        assert(view.enterZone("coop") === true, "coop открыт");
        view.draw();
        var dbg = view.getDebugState();
        var by = {};
        dbg.zoneSprites.drawn.forEach(function (d) { by[d.itemId] = d; });
        assert(by.chick && by.hen && by.rooster, "в coop нарисованы цыплёнок, курица и петух");
        assert(by.chick.w > 0 && by.hen.w > 0 && by.rooster.w > 0, "размеры спрайтов измерены");
        assert(by.chick.w < by.hen.w, "спрайт цыплёнка меньше курицы: " + by.chick.w + " < " + by.hen.w);
        assert(by.hen.w <= by.rooster.w, "спрайт курицы не крупнее петуха: " + by.hen.w + " vs " + by.rooster.w);
        assert(by.chick.h < by.hen.h, "высота цыплёнка меньше курицы: " + by.chick.h + " < " + by.hen.h);
      } finally {
        try { view.destroy(); } catch (eD) {}
      }
    } finally {
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    }
  });

  test("M8-B: эмблема меню — портрет героев ui/gerasim_hero внутри .menu-emblem", function () {
    var saved = window.FERMA_ASSETS;
    var had = Object.prototype.hasOwnProperty.call(window, "FERMA_ASSETS");
    window.FERMA_ASSETS = { "ui/gerasim_hero": TINY_PNG_B };
    var host = makeHost();
    try {
      F.App.init({ root: host, state: baseState({ claimGift: true }) });
      assert(tid(host, "screen-menu"), "экран меню");
      var emb = q(host, ".menu-emblem");
      assert(emb, "эмблема .menu-emblem");
      var img = emb.querySelector("img.menu-emblem-img");
      assert(img, "img.menu-emblem-img внутри эмблемы");
      eq(img.getAttribute("src"), TINY_PNG_B, "src — ассет ui/gerasim_hero");
      eq(img.getAttribute("alt"), "", "декоративный alt");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      try {
        if (had) window.FERMA_ASSETS = saved;
        else delete window.FERMA_ASSETS;
      } catch (e2) {}
    }
  });

})();
