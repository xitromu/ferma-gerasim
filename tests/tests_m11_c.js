(function () {
  "use strict";

  var F = window.Ferma = window.Ferma || {};
  var T = window.FermaTests = window.FermaTests || [];

  function test(name, fn) { T.push({ name: name, fn: fn }); }
  function assert(cond, msg) { if (!cond) throw new Error(msg || "условие не выполнено"); }
  function eq(a, b, msg) { if (a !== b) throw new Error((msg || "сравнение") + ": ожидалось " + JSON.stringify(b) + ", получено " + JSON.stringify(a)); }
  function deepEq(a, b, msg) { eq(JSON.stringify(a), JSON.stringify(b), msg || "глубокое сравнение"); }
  function q(root, sel) { return root.querySelector(sel); }
  function qa(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function tid(root, id) { return root.querySelector('[data-testid="' + id + '"]'); }
  function click(node, msg) { assert(node, msg || "элемент для клика не найден"); node.click(); }
  function rect(el) { return el.getBoundingClientRect(); }

  var TINY_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  var ASSET_KEYS = [
    "char/pirat_run", "char/pirat_peek", "char/train", "char/frog", "char/bee", "char/caterpillar", "char/rocket", "char/candle",
    "animal/chick", "animal/hen", "animal/rooster", "animal/goldfish", "animal/carp", "animal/duck", "animal/goose",
    "animal/hamster", "animal/calf", "animal/cow_zorka", "animal/cow_nochka", "animal/pony", "animal/horse_raduga", "animal/rabbit",
    "item/egg", "item/apple", "item/carrot", "item/grain", "item/coin", "item/plate", "item/duckling", "item/delivery_tractor", "item/delivery_crate",
    "pen/romashka", "pen/goat", "pen/ram", "ui/gerasim_joy", "ui/gerasim_hero"
  ];
  var MOCK_ASSETS = {};
  ASSET_KEYS.forEach(function (k) { MOCK_ASSETS[k] = TINY_PNG; });

  function withAssets(assets, fn) {
    var had = Object.prototype.hasOwnProperty.call(window, "FERMA_ASSETS");
    var old = window.FERMA_ASSETS;
    window.FERMA_ASSETS = assets;
    try { return fn(); }
    finally {
      if (had) window.FERMA_ASSETS = old;
      else { try { delete window.FERMA_ASSETS; } catch (e) { window.FERMA_ASSETS = undefined; } }
    }
  }

  function makeHost(cls) {
    var d = document.createElement("div");
    d.className = "fg-test-host app-test-host" + (cls ? " " + cls : "");
    document.body.appendChild(d);
    return d;
  }
  function removeHost(d) { if (d && d.parentNode) d.parentNode.removeChild(d); }

  function addStyle(css) {
    var s = document.createElement("style");
    s.textContent = css;
    document.head.appendChild(s);
    return s;
  }
  function removeStyle(s) { if (s && s.parentNode) s.parentNode.removeChild(s); }

  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  function baseState(extra) {
    var st = F.Storage.defaultState();
    st.settings.sound = false;
    st.settings.voice = false;
    st.unlockedZones = ["home", "pen", "well", "coop", "field", "pond", "ambarn",
      "cowshed", "tractor", "stable", "doghouse", "garden", "apiary"];
    st.owned = st.owned || {};
    st.completed = {};
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) st[k] = extra[k];
    return st;
  }

  function fillCompleted(st, sectionId, nums) {
    if (!st.completed || typeof st.completed !== "object") st.completed = {};
    var ts = 1700000000000;
    for (var i = 0; i < nums.length; i++) {
      st.completed[sectionId + "-" + pad2(nums[i])] = { firstTry: true, attempts: 1, completedAt: ts++ };
    }
  }

  function answerCorrect(host, instance) {
    var mode = instance.mode;
    if (mode === "choice") {
      click(q(host, '.fg-option[data-option-id="' + instance.answerId + '"]'), "правильный вариант");
      return;
    }
    if (mode === "multi") {
      (instance.correctIds || []).forEach(function (id) {
        click(q(host, '.fg-option[data-option-id="' + id + '"]'), "вариант multi " + id);
      });
      click(q(host, ".fg-multi-check"), "Проверить");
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
        assert(card, "карточка для слота " + s.id);
        used[card.id] = true;
        click(q(host, '.fg-card[data-card-id="' + card.id + '"]'), "карточка");
        click(q(host, '.fg-slot[data-slot-id="' + s.id + '"]'), "слот");
      }
      return;
    }
    if (mode === "pairs") {
      for (var l = 0; l < instance.left.length; l++) {
        var lid = instance.left[l].id;
        var rid = instance.pairs[lid];
        click(q(host, '.fg-pair-card[data-side="left"][data-id="' + lid + '"]'), "левая");
        click(q(host, '.fg-pair-card[data-side="right"][data-id="' + rid + '"]'), "правая");
      }
      return;
    }
    throw new Error("неизвестный режим " + mode);
  }

  function openExercise(st, id) {
    var sec = id.split("-")[0];
    st.series = { sectionId: sec, ids: [id], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
    F.App.showScreen("exercise", { sectionId: sec, id: id });
  }

  function isHappyKey(k) {
    var D = window.FERMA_DOG && window.FERMA_DOG.manifest ? window.FERMA_DOG.manifest[k] : null;
    if (D) return D.category === "bark_happy" || D.category === "yap";
    return /^(bark_happy|yap)_/.test(String(k || ""));
  }

  function allHappy(keys, ctx) {
    for (var i = 0; i < keys.length; i++) {
      assert(isHappyKey(keys[i]), ctx + ": не радостный клип " + keys[i]);
    }
  }

  // ======================= В1: Пират чаще =======================

  test("M11-C В1: Пират чаще — порог 2–3 ответа, пауза 1 ответ, вероятность ~60%", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        F.App.init({ root: host, state: st });
        // старт: следующий показ на 2-м верном ответе
        var s0 = F.App._debugPiratState();
        eq(s0.nextAt, 2, "первый порог — 2-й верный ответ");
        F.App._debugPirat("tick");
        var s1 = F.App._debugPiratState();
        assert(!s1.present && s1.answers === 1, "после 1-го ответа Пират ещё не выходит");
        F.App._debugPirat("tick");
        var s2 = F.App._debugPiratState();
        assert(s2.present && s2.mode === "run", "после 2-го ответа Пират выходит (бег)");
        eq(s2.shows, 1, "показ 1");
        assert(s2.nextAt >= 4 && s2.nextAt <= 5, "следующий порог через 2–3 ответа: " + s2.nextAt);
        F.App._debugPirat("clear");

        // вероятность на новом задании: детерминированно, ~60%
        var hits = 0;
        for (var i = 0; i < 300; i++) {
          var r1 = F.App._debugPiratRoll("task:n1-05:" + i);
          var r2 = F.App._debugPiratRoll("task:n1-05:" + i);
          eq(r1, r2, "roll детерминирован");
          if (r1) hits++;
        }
        assert(hits >= 155 && hits <= 205, "доля срабатываний ~55–65%: " + hits + "/300");

        // пауза 1 ответ: сразу после показа (answers-lastAnswer = 0) на новом задании не выходит; через 1 ответ — выходит
        function findIdWithRoll(at) {
          for (var n = 1; n <= 25; n++) {
            var id = "n1-" + pad2(n);
            if (F.App._debugPiratRoll("task:" + id + ":" + at)) return id;
          }
          return null;
        }
        var id5 = findIdWithRoll(5);
        var id6 = findIdWithRoll(6);
        assert(id5 && id6, "найдены id для проверки паузы");
        F.App._debugPiratSet({ answers: 5, nextAt: 99, shows: 0, lastAnswer: 5 });
        openExercise(st, id5);
        assert(!F.App._debugPiratState().present, "в том же ответе, что и показ (пауза 0), Пират не выходит повторно");
        F.App._debugPirat("clear");
        F.App._debugPiratSet({ answers: 6, nextAt: 99, shows: 0, lastAnswer: 5 });
        openExercise(st, id6);
        assert(F.App._debugPiratState().present, "через 1 ответ Пират может выйти на новом задании");
        F.App._debugPirat("clear");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В1: тайминги Пирата — бег ~3 с, выглядывание ~2,4 с с паузой «посмотрел»", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      var calls = [];
      var origPlayDog = F.Audio.playDog;
      F.Audio.playDog = function (k, o) { calls.push(k); return { ok: true, key: k }; };
      try {
        var st = baseState({});
        st.settings.sound = true;
        F.App.init({ root: host, state: st });
        F.App._debugPirat("run");
        var run = F.App._debugPiratState();
        assert(run.duration >= 2800 && run.duration <= 3200, "таймер бега 2,8–3,2 с: " + run.duration);
        var runActor = q(host, ".app-pirat-run .app-pirat-actor");
        var runDur = parseFloat(window.getComputedStyle(runActor).animationDuration);
        assert(runDur >= 2.8 && runDur <= 3.2, "CSS бега ~3 с: " + runDur);
        eq(window.getComputedStyle(runActor).animationName, "app-pirat-run-fwd", "анимация бега");
        F.App._debugPirat("peek");
        var peek = F.App._debugPiratState();
        assert(peek.duration >= 2200 && peek.duration <= 2600, "таймер выглядывания 2,2–2,6 с: " + peek.duration);
        var peekActor = q(host, ".app-pirat-peek .app-pirat-actor");
        var peekDur = parseFloat(window.getComputedStyle(peekActor).animationDuration);
        assert(peekDur >= 2.2 && peekDur <= 2.6, "CSS выглядывания ~2,4 с: " + peekDur);
        eq(window.getComputedStyle(peekActor).animationName, "app-pirat-peek-up", "анимация выглядывания");
        allHappy(calls, "лай Пирата");

        // keyframes выглядывания: подъём, удержание «посмотрел» (несколько кадров), уход
        var kf = null;
        for (var si = 0; si < document.styleSheets.length && !kf; si++) {
          var rules = null;
          try { rules = document.styleSheets[si].cssRules; } catch (e0) { rules = null; }
          if (!rules) continue;
          for (var ri = 0; ri < rules.length; ri++) {
            var r = rules[ri];
            if (r && r.type === 7 && r.name === "app-pirat-peek-up") { kf = r; break; }
          }
        }
        assert(kf, "keyframes app-pirat-peek-up найдены");
        assert(kf.cssRules.length >= 5, "в keyframes есть удержание/пауза «посмотрел»: кадров " + kf.cssRules.length);
        var txt = kf.cssText;
        assert(txt.indexOf("46%") !== -1 && txt.indexOf("78%") !== -1 && txt.indexOf("88%") !== -1, "кадры удержания и паузы перед уходом: " + txt);

        // reduced motion: без анимации, но слой виден заметное время
        st.settings.reducedMotion = true;
        try { host.classList.add("reduced-motion"); } catch (e1) {}
        F.App._debugPirat("run");
        var redRun = F.App._debugPiratState();
        assert(redRun.present && redRun.reduced === true, "reduced motion: слой показан");
        assert(redRun.duration >= 1000 && redRun.duration <= 2500, "reduced motion: бег виден 1–2,5 с: " + redRun.duration);
        eq(window.getComputedStyle(q(host, ".app-pirat-run .app-pirat-actor")).animationName, "none", "reduced motion: без анимации");
        F.App._debugPirat("clear");
      } finally {
        F.Audio.playDog = origPlayDog;
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  // ======================= В2: сцена Герасима крупнее =======================

  function levelSceneSweep(W, H) {
    var cls = "m11c-level-" + W + "x" + H;
    var style = addStyle("." + cls + " { position: absolute; left: 0; top: 0; width: " + W + "px; height: " + H + "px; overflow: hidden; } ." + cls + " .app-level-scene { position: absolute; }");
    var host = makeHost(cls);
    try {
      var st = baseState({});
      fillCompleted(st, "n1", [1, 2, 3, 4]);
      st.series = { sectionId: "n1", ids: ["n1-05", "n1-06"], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
      F.App.init({ root: host, state: st });
      F.App.showScreen("exercise", { sectionId: "n1", id: "n1-05" });
      answerCorrect(host, F.App.getCurrent().instance);
      click(q(host, ".fg-next"), "Дальше");
      var scene = tid(host, "hero-scene-level");
      assert(scene, "сцена Герасима на рубеже 5");
      var card = q(scene, ".app-level-card");
      var port = q(scene, ".app-level-portrait");
      var pirat = q(scene, "img[data-char='char/pirat_peek']");
      var star = q(scene, ".app-level-medal-star");
      var title = tid(host, "hero-level-title");
      var text = tid(host, "hero-level-text");
      var mname = tid(host, "hero-level-medal-name");
      assert(card && port && pirat && star && title && text && mname, "все элементы сцены на месте");
      var sr = rect(scene), cr = rect(card), pr = rect(port), rr = rect(pirat);
      var metrics = {
        scene: sr, card: cr, portrait: pr, pirat: rr,
        starW: parseFloat(window.getComputedStyle(star).width),
        starH: parseFloat(window.getComputedStyle(star).height),
        titlePx: parseFloat(window.getComputedStyle(title).fontSize),
        textPx: parseFloat(window.getComputedStyle(text).fontSize),
        mnamePx: parseFloat(window.getComputedStyle(mname).fontSize),
        scrollW: scene.scrollWidth, scrollH: scene.scrollHeight
      };
      // ничего не вылезает за экран и за сцену
      assert(cr.left >= -0.5 && cr.top >= -0.5, "карточка не вылезает влево/вверх: " + cr.left + "," + cr.top);
      assert(cr.right <= W + 0.5 && cr.bottom <= H + 0.5, "карточка в экране " + W + "×" + H + ": " + cr.right + "," + cr.bottom);
      assert(sr.width === W && sr.height === H, "сцена заполняет экран " + W + "×" + H + ": " + sr.width + "×" + sr.height);
      assert(scene.scrollWidth <= W + 1, "нет горизонтального переполнения: " + scene.scrollWidth + " > " + W);
      assert(scene.scrollHeight <= H + 1, "нет вертикального переполнения: " + scene.scrollHeight + " > " + H);
      assert(rr.left >= cr.left - 2 && rr.right <= cr.right + 2 && rr.bottom <= cr.bottom + 2, "Пират внутри карточки");
      // портрет крупный и ~45–55% высоты карточки
      var ratio = pr.height / cr.height;
      metrics.ratio = Math.round(ratio * 1000) / 1000;
      metrics.cardWShare = Math.round((cr.width / W) * 1000) / 1000;
      return metrics;
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      removeStyle(style);
    }
  }

  function assertDesktopLevelScene(W, H) {
    withAssets(MOCK_ASSETS, function () {
      var m = levelSceneSweep(W, H);
      assert(m.cardWShare >= 0.5 && m.cardWShare <= 0.62, "карточка ~60% ширины на " + W + "×" + H + ": " + m.cardWShare);
      assert(m.portrait.height >= 240, "портрет на десктопе ≥240 px: " + m.portrait.height);
      assert(m.ratio >= 0.45 && m.ratio <= 0.55, "портрет 45–55% высоты карточки: " + m.ratio);
      assert(m.starW >= 72 && m.starH >= 72, "медаль-звезда крупнее (было 56): " + m.starW + "×" + m.starH);
      assert(m.titlePx >= 28, "заголовок читаемый: " + m.titlePx);
      assert(m.textPx >= 18, "текст сцены читаемый: " + m.textPx);
      assert(m.mnamePx >= 20, "название медали читаемое: " + m.mnamePx);
      assert(m.pirat.width >= 100, "Пират в сцене крупнее: " + m.pirat.width);
    });
  }

  test("M11-C В2: сцена Герасима 1280×720 — карточка ~60%, портрет ≥240 и 45–55% высоты", function () {
    assertDesktopLevelScene(1280, 720);
  });

  test("M11-C В2: сцена Герасима 1024×768 — карточка ~60%, портрет ≥240 и 45–55% высоты", function () {
    assertDesktopLevelScene(1024, 768);
  });

  test("M11-C В2: сцена Герасима 768×1024 — крупный портрет, всё в экране", function () {
    withAssets(MOCK_ASSETS, function () {
      var m = levelSceneSweep(768, 1024);
      assert(m.cardWShare >= 0.58 && m.cardWShare <= 1.0, "карточка широкая в вертикальном экране: " + m.cardWShare);
      assert(m.portrait.width >= 240 && m.portrait.height >= 240, "портрет крупный на 768×1024: " + m.portrait.width + "×" + m.portrait.height);
      assert(m.starW >= 60, "медаль крупнее: " + m.starW);
      assert(m.textPx >= 16, "текст читаемый: " + m.textPx);
    });
  });

  test("M11-C В2: сцена Герасима 390×844 — карточка ~92%, портрет ≥180, ничего не вылезает", function () {
    withAssets(MOCK_ASSETS, function () {
      var m = levelSceneSweep(390, 844);
      assert(m.cardWShare >= 0.89 && m.cardWShare <= 0.95, "карточка ~92% ширины на мобильном: " + m.cardWShare);
      assert(m.portrait.width >= 180 && m.portrait.height >= 180, "портрет на мобильном ≥180 px: " + m.portrait.width + "×" + m.portrait.height);
      assert(m.ratio >= 0.45 && m.ratio <= 0.55, "портрет 45–55% высоты карточки: " + m.ratio);
      assert(m.starW >= 60, "медаль крупнее (было 56): " + m.starW);
      assert(m.titlePx >= 24, "заголовок читаемый: " + m.titlePx);
      assert(m.textPx >= 16, "текст читаемый: " + m.textPx);
      assert(m.pirat.width >= 80, "Пират в сцене крупнее (было 66): " + m.pirat.width);
    });
  });

  // ======================= В3: Пират только радуется =======================

  test("M11-C В3: радостный пул Ferma.Dog — только bark_happy/yap, _debugPick детерминирован", function () {
    var D = F.Dog;
    assert(D && Array.isArray(D.HAPPY_CATEGORIES), "Ferma.Dog.HAPPY_CATEGORIES");
    eq(D.HAPPY_CATEGORIES.join(","), "bark_happy,yap", "радостные категории");
    var keys = D.happyKeys();
    keys.sort();
    eq(keys.join(","), "bark_happy_1,bark_happy_2,bark_happy_3,yap_1,yap_2", "радостный пул из 5 клипов");
    for (var i = 0; i < keys.length; i++) {
      var m = window.FERMA_DOG.manifest[keys[i]];
      assert(m && (m.category === "bark_happy" || m.category === "yap"), "клип пула радостный: " + keys[i]);
      assert(m.duration <= 1.5, "клип пула короткий: " + keys[i] + " " + m.duration);
    }
    var seen = {};
    for (var s = 0; s < 60; s++) {
      var a = D._debugPick("seed:" + s);
      var b = D._debugPick("seed:" + s);
      eq(a, b, "_debugPick детерминирован");
      assert(keys.indexOf(a) !== -1, "_debugPick только из радостного пула: " + a);
      seen[a] = true;
    }
    var seenKeys = Object.keys(seen);
    assert(seenKeys.length >= 4, "_debugPick покрывает пул: " + seenKeys.join(","));
    var hasBark = seenKeys.some(function (k) { return k.indexOf("bark_happy_") === 0; });
    var hasYap = seenKeys.some(function (k) { return k.indexOf("yap_") === 0; });
    assert(hasBark && hasYap, "в выдаче есть и bark_happy, и yap");
    // в коде оболочки whine_happy не выбирается ни в одной ситуации
    var appSrc = "";
    try {
      var x = new XMLHttpRequest();
      x.open("GET", "../src/ui/app.js", false);
      x.send(null);
      appSrc = x.responseText || "";
    } catch (e) {}
    assert(appSrc.length > 1000, "app.js прочитан");
    assert(appSrc.indexOf('"whine_happy"') === -1 && appSrc.indexOf("'whine_happy'") === -1, "app.js не выбирает whine_happy");
  });

  test("M11-C В3: позитивные события играют только радостные лаи, whine_happy не звучит", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      var calls = [];
      var origPlayDog = F.Audio.playDog;
      var origPlayVoice = F.Audio.playVoice;
      F.Audio.playDog = function (k, o) { calls.push(String(k)); return { ok: true, key: k }; };
      F.Audio.playVoice = function (k) { return { ok: true, key: k }; };
      function since(n) { return calls.slice(n); }
      try {
        var st = baseState({});
        st.settings.sound = true;
        st.settings.voice = false;
        st.ledger = [{ id: "gift:m11c", type: "gift", amount: 5000, ts: 1700000000000, date: F.Util.localDate(Date.now()) }];
        st.coins = 5000;
        F.App.init({ root: host, state: st });
        // закрыть приветствие, если открыто
        var greetOk = tid(host, "hero-scene-ok");
        if (greetOk) greetOk.click();

        // верные ответы: все 4 реплики correct_1..4 + серия 3
        for (var i = 1; i <= 4; i++) {
          var before = calls.length;
          openExercise(st, "n1-" + pad2(i));
          answerCorrect(host, F.App.getCurrent().instance);
          var got = since(before);
          assert(got.length >= 1, "верный ответ " + i + " озвучен собакой");
          allHappy(got, "верный ответ " + i);
        }
        // серия 3 (streak_3) на 3-м подряд firstTry
        var beforeStreak = calls.length;
        openExercise(st, "n1-06");
        answerCorrect(host, F.App.getCurrent().instance);
        allHappy(since(beforeStreak), "серия/ответ");
        F.App._debugPirat("clear");

        // покупка (purchase_1)
        var beforeBuy = calls.length;
        F.App.showScreen("shop", { from: "farm" });
        click(tid(host, "shop-cat-treat"), "Лакомства");
        click(tid(host, "shop-buy-treat_carrots"), "Купить морковки");
        var buyCalls = since(beforeBuy);
        assert(buyCalls.length >= 1, "покупка озвучена собакой");
        allHappy(buyCalls, "покупка");

        // приз раздела (section_done_1)
        var beforePrize = calls.length;
        F.App.showScreen("prize", { sectionId: "a" });
        var prizeCalls = since(beforePrize);
        assert(prizeCalls.length >= 1, "приз озвучен собакой");
        allHappy(prizeCalls, "приз раздела");
        F.App._debugPirat("clear");

        // показ Пирата (run/peek) — только радостные лаи
        var beforeShow = calls.length;
        F.App._debugPirat("run");
        F.App._debugPirat("peek");
        var showCalls = since(beforeShow);
        assert(showCalls.length >= 2, "показ Пирата озвучен");
        allHappy(showCalls, "показ Пирата");
        F.App._debugPirat("clear");

        // ошибка — мягкие sniff/sigh_soft, не whine_happy
        var beforeWrong = calls.length;
        openExercise(st, "n1-07");
        var inst = F.App.getCurrent().instance;
        if (inst.mode === "choice") {
          var wrong = inst.options.filter(function (o) { return o.id !== inst.answerId; })[0];
          click(q(host, '.fg-option[data-option-id="' + wrong.id + '"]'), "неверный ответ");
        }
        var wc = since(beforeWrong);
        assert(wc.length >= 1, "ошибка озвучена собакой");
        for (var w = 0; w < wc.length; w++) {
          assert(!/whine_happy/.test(wc[w]), "на ошибке нет whine_happy: " + wc[w]);
          assert(/^(sniff|sigh_soft)_/.test(wc[w]), "на ошибке мягкий клип: " + wc[w]);
        }

        // ни один вызов за тест не был скулежом
        for (var all = 0; all < calls.length; all++) {
          assert(!/whine_happy|paw_/.test(calls[all]), "скучёж/шаги убраны из позитивных событий: " + calls[all]);
        }
      } finally {
        F.Audio.playDog = origPlayDog;
        F.Audio.playVoice = origPlayVoice;
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  // ======================= В4: камео Герасима между делами =======================

  function forceBox(W, H) {
    var cls = "m11c-box-" + W + "x" + H;
    var style = addStyle("." + cls + " { position: absolute; left: 0; top: 0; width: " + W + "px; height: " + H + "px; overflow: hidden; } ." + cls + " .app-screen { height: " + H + "px !important; min-height: " + H + "px !important; }");
    var host = makeHost(cls);
    return { host: host, style: style };
  }

  test("M11-C В4: камео Герасима — порог 6–9 ответов, пропуск очереди при Пирате, общий разнос ≥2 ответов", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        F.App.init({ root: host, state: st });
        openExercise(st, "n1-01");
        var g0 = F.App._debugGerasimState();
        eq(g0.nextAt, 6, "первый порог — 6-й верный ответ");
        eq(g0.present, false, "сразу Герасима нет");
        for (var i = 0; i < 5; i++) F.App._debugGerasim("tick");
        var g5 = F.App._debugGerasimState();
        assert(!g5.present && g5.answers === 5, "до 6-го ответа Герасим не выходит: " + g5.answers);
        F.App._debugGerasim("tick");
        var g6 = F.App._debugGerasimState();
        assert(g6.present && g6.mode === "peek", "после 6-го ответа Герасим выглядывает");
        eq(g6.shows, 1, "показ 1");
        eq(g6.char, "ui/gerasim_joy", "портрет ui/gerasim_joy");
        assert(g6.nextAt >= 6 + 6 && g6.nextAt <= 6 + 9, "следующий порог через 6–9 ответов: " + g6.nextAt);
        assert(g6.duration >= 2500 && g6.duration <= 3000, "держится ~2,5–3 с: " + g6.duration);
        F.App._debugGerasim("clear");

        // если показан Пират — Герасим пропускает очередь и переносится
        F.App._debugGerasimSet({ answers: 5, nextAt: 6, shows: 1, lastAnswer: 5, skips: 0, liveLast: -99 });
        F.App._debugPiratSet({ answers: 0, nextAt: 99, shows: 0, lastAnswer: 0 });
        F.App._debugPirat("run");
        F.App._debugGerasim("tick");
        var gs = F.App._debugGerasimState();
        assert(!gs.present, "при показанном Пирате Герасим не выходит");
        eq(gs.skips, 1, "пропуск очереди засчитан");
        eq(gs.nextAt, 8, "очередь перенесена на 2 ответа: " + gs.nextAt);
        eq(gs.answers, 6, "счётчик ответов 6");
        F.App._debugPirat("clear");

        // общий разнос: после появления Герасима Пират на 1-м ответе ждёт, на 2-м выходит
        F.App._debugGerasimSet({ answers: 8, nextAt: 8, shows: 1, lastAnswer: 6, liveLast: -99 });
        F.App._debugPiratSet({ answers: 8, nextAt: 9, shows: 0, lastAnswer: 8 });
        F.App._debugGerasim("tick");
        var shown = F.App._debugGerasimState();
        assert(shown.present, "Герасим показан на 9-м ответе");
        eq(shown.liveLastAnswer, 9, "общий счётчик появлений = 9");
        F.App._debugGerasim("clear"); // Герасим уже ушёл, остаётся общий разнос по счётчику
        F.App._debugPirat("tick");
        var p1 = F.App._debugPiratState();
        assert(!p1.present, "Пират не выходит через 1 ответ после Герасима");
        eq(p1.nextAt, 10, "Пират перенесён: " + p1.nextAt);
        F.App._debugPirat("tick");
        var p1b = F.App._debugPiratState();
        assert(!p1b.present, "через 1 ответ (после переноса) Пират ещё ждёт: " + p1b.answers);
        eq(p1b.nextAt, 11, "Пират перенесён ещё раз: " + p1b.nextAt);
        F.App._debugPirat("tick");
        var p2 = F.App._debugPiratState();
        assert(p2.present, "через 2 ответа после Герасима Пират выходит");
        F.App._debugPirat("clear");
        F.App._debugGerasim("clear");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В4: реплика Герасима — F.Audio.speak, чередование 3 тёплых фраз из банка, тихий тон", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      var spoken = [];
      var origSpeak = F.Audio.speak;
      F.Audio.speak = function (k, o) { spoken.push({ k: String(k), o: o || {} }); return { ok: true, key: k }; };
      try {
        var st = baseState({});
        st.settings.voice = true;
        F.App.init({ root: host, state: st });
        openExercise(st, "n1-01");
        var expected = [
          { key: "short_molodets", text: "Молодец!" },
          { key: "short_otlichno", text: "Отлично!" },
          { key: "short_umnitsa", text: "Умница!" }
        ];
        for (var i = 0; i < 3; i++) {
          var before = spoken.length;
          F.App._debugGerasim("peek");
          var g = F.App._debugGerasimState();
          assert(g.present, "Герасим показан (итерация " + i + ")");
          eq(g.phrase, expected[i].key, "фраза " + i + " чередуется: " + g.phrase);
          eq(g.phraseText, expected[i].text, "текст фразы " + i);
          var got = spoken.slice(before);
          assert(got.length >= 1, "F.Audio.speak вызван для реплики " + i);
          eq(got[got.length - 1].k, expected[i].key, "в speak передан ключ клипа " + expected[i].key);
          assert(typeof got[got.length - 1].o.volume === "number" && got[got.length - 1].o.volume > 0 && got[got.length - 1].o.volume <= 0.8, "тихий тон (volume ≤ 0.8): " + got[got.length - 1].o.volume);
          assert(F.Audio.hasVoice(expected[i].key), "клип есть в банке: " + expected[i].key);
          var vm = window.FERMA_VOICE.manifest[expected[i].key];
          eq(vm.speaker, "eugene", "голос Герасима (eugene): " + expected[i].key);
          assert(vm.duration <= 1.5, "короткая реплика: " + expected[i].key + " " + vm.duration);
          F.App._debugGerasim("clear");
        }
        var actor = q(host, ".app-gerasim-actor");
        // отдельный показ для проверки CSS-длительности
        F.App._debugGerasim("peek");
        var actor2 = q(host, ".app-gerasim-actor");
        var dur = parseFloat(window.getComputedStyle(actor2).animationDuration);
        assert(dur >= 2.5 && dur <= 3.0, "CSS камео 2,5–3 с: " + dur);
        F.App._debugGerasim("clear");
      } finally {
        F.Audio.speak = origSpeak;
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В4: слой камео — pointer-events none, z-index ниже карточки, не перекрывает задание (1280×720 и 390×844)", function () {
    withAssets(MOCK_ASSETS, function () {
      var sizes = [[1280, 720], [390, 844]];
      for (var si = 0; si < sizes.length; si++) {
        var W = sizes[si][0], H = sizes[si][1];
        var box = forceBox(W, H);
        var host = box.host;
        try {
          var st = baseState({});
          F.App.init({ root: host, state: st });
          openExercise(st, "n1-01");
          var g = F.App._debugGerasim("peek");
          assert(g.present, "слой Герасима показан на " + W + "×" + H);
          var layer = tid(host, "gerasim-layer");
          assert(layer && layer.classList.contains("app-gerasim-peek"), "класс .app-gerasim-peek");
          var img = q(layer, ".app-gerasim-sprite");
          assert(img && img.getAttribute("data-char") === "ui/gerasim_joy", "спрайт ui/gerasim_joy");
          eq(window.getComputedStyle(layer).pointerEvents, "none", "слой не ловит клики");
          eq(window.getComputedStyle(img).pointerEvents, "none", "портрет не ловит клики");
          var layerZ = parseInt(window.getComputedStyle(layer).zIndex, 10) || 0;
          var mountZ = parseInt(window.getComputedStyle(q(host, ".app-exercise-mount")).zIndex, 10) || 0;
          assert(layerZ < mountZ, "z-index камео ниже карточки: " + layerZ + " < " + mountZ);
          var lr = rect(layer);
          var card = q(host, ".fg-exercise");
          assert(card, "карточка задания есть");
          var cr = rect(card);
          assert(!(lr.width > 0 && cr.width > 0 && lr.left < cr.right - 0.5 && lr.right > cr.left + 0.5 && lr.top < cr.bottom - 0.5 && lr.bottom > cr.top + 0.5), "камео не пересекает карточку задания " + W + "×" + H + ": " + lr.top + " vs " + cr.bottom);
          [".fg-prompt", ".fg-option", ".fg-next"].forEach(function (sel) {
            var el = q(host, sel);
            if (!el) return;
            var er = rect(el);
            var hit = lr.width > 0 && er.width > 0 && lr.left < er.right - 0.5 && lr.right > er.left + 0.5 && lr.top < er.bottom - 0.5 && lr.bottom > er.top + 0.5;
            assert(!hit, "камео не пересекает " + sel + " на " + W + "×" + H);
          });
          var probe = document.elementFromPoint(rect(host).left + 20, rect(host).top + H - 20);
          assert(!probe || (probe !== layer && probe !== img && !layer.contains(probe)), "elementFromPoint не возвращает слой Герасима");
          F.App._debugGerasim("clear");
        } finally {
          try { F.App.destroy(); } catch (e) {}
          removeHost(host);
          removeStyle(box.style);
        }
      }
    });
  });

  test("M11-C В4: не показывается поверх модалки (приз/сцена), reduced motion статичен и озвучен", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      var spoken = [];
      var origSpeak = F.Audio.speak;
      F.Audio.speak = function (k, o) { spoken.push(String(k)); return { ok: true, key: k }; };
      try {
        var st = baseState({});
        st.settings.voice = true;
        st.settings.reducedMotion = true;
        F.App.init({ root: host, state: st });
        openExercise(st, "n1-01");

        // reduced motion: статично у края, анимации нет, озвучка та же
        var before = spoken.length;
        var g = F.App._debugGerasim("peek");
        assert(g.present && g.reduced === true, "reduced motion: камео показано");
        eq(g.phrase, "short_molodets", "reduced motion: реплика та же");
        assert(spoken.slice(before).indexOf("short_molodets") !== -1, "reduced motion: F.Audio.speak вызван");
        var actor = q(host, ".app-gerasim-actor");
        assert(actor && actor.classList.contains("is-reduced"), "актёр помечен is-reduced");
        eq(window.getComputedStyle(actor).animationName, "none", "reduced motion: анимации нет");
        assert(g.duration >= 1000 && g.duration <= 3000, "reduced motion: держится заметное время: " + g.duration);
        F.App._debugGerasim("clear");

        // поверх модалки (экран приза с .app-hero-scene) камео не появляется
        F.App.showScreen("prize", { sectionId: "a" });
        assert(q(host, ".app-hero-scene"), "модалка приза открыта");
        F.App._debugGerasim("clear");
        var over = F.App._debugGerasim("peek");
        assert(!over.present && !tid(host, "gerasim-layer"), "поверх модалки Герасим не показан");
        // и триггер в этот момент пропускает очередь до следующего ответа
        F.App._debugGerasimSet({ answers: 5, nextAt: 6, shows: 0, lastAnswer: -99, liveLast: -99 });
        F.App._debugGerasim("tick");
        var gt = F.App._debugGerasimState();
        assert(!gt.present, "в момент модалки/приза триггер не показывает Герасима");
        assert(gt.nextAt >= 7, "очередь перенесена на следующий ответ/позже: " + gt.nextAt);
      } finally {
        F.Audio.speak = origSpeak;
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В4: живой ответ — на рубеже 5 (сцена уровня) камео молчит, на 6-м ответе приходит и говорит", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      var spoken = [];
      var origSpeak = F.Audio.speak;
      var origPlayDog = F.Audio.playDog;
      F.Audio.speak = function (k, o) { spoken.push(String(k)); return { ok: true, key: k }; };
      F.Audio.playDog = function (k) { return { ok: true, key: k }; };
      try {
        var st = baseState({});
        st.settings.voice = true;
        fillCompleted(st, "n1", [1, 2, 3, 4]);
        st.series = { sectionId: "n1", ids: ["n1-05", "n1-06"], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
        F.App.init({ root: host, state: st });
        F.App.showScreen("exercise", { sectionId: "n1", id: "n1-05" });
        F.App._debugPiratSet({ answers: 4, nextAt: 99, shows: 0, lastAnswer: 4 });
        F.App._debugGerasimSet({ answers: 4, nextAt: 5, shows: 0, lastAnswer: 4, liveLast: -99 });
        // 5-й ответ: рубеж медали — Герасим-камео не выходит
        answerCorrect(host, F.App.getCurrent().instance);
        var g5 = F.App._debugGerasimState();
        assert(!g5.present, "на рубеже 5 камео не выходит");
        eq(g5.answers, 5, "ответ 5 учтён");
        eq(g5.nextAt, 6, "очередь перенесена на 6-й ответ: " + g5.nextAt);
        // сцена уровня
        click(q(host, ".fg-next"), "Дальше");
        assert(tid(host, "hero-scene-level"), "сцена уровня открылась");
        assert(!tid(host, "gerasim-layer"), "в сцене уровня нет слоя камео");
        click(tid(host, "hero-level-ok"), "Закрыть сцену уровня");
        eq(F.App.getCurrent().exerciseId, "n1-06", "открылось n1-06");
        // 6-й ответ: камео приходит и озвучивает тёплую реплику
        var before = spoken.length;
        F.App._debugPiratSet({ answers: 5, nextAt: 99, shows: 0, lastAnswer: 5 });
        answerCorrect(host, F.App.getCurrent().instance);
        var g6 = F.App._debugGerasimState();
        assert(g6.present, "на 6-м ответе Герасим приходит");
        eq(g6.char, "ui/gerasim_joy", "портрет ui/gerasim_joy");
        var got = spoken.slice(before);
        assert(got.some(function (k) { return k === "short_molodets" || k === "short_otlichno" || k === "short_umnitsa"; }), "реплика камео озвучена: " + got.join(","));
        F.App._debugGerasim("clear");
      } finally {
        F.Audio.speak = origSpeak;
        F.Audio.playDog = origPlayDog;
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  // ======================= В5: ручное слияние монеток перетаскиванием =======================

  function pev(type, x, y, extra) {
    var o = { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: "mouse", button: 0 };
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) o[k] = extra[k];
    try { return new PointerEvent(type, o); } catch (e) {
      var ev = document.createEvent("Event");
      ev.initEvent(type, true, true);
      ev.clientX = x; ev.clientY = y; ev.pointerId = o.pointerId;
      return ev;
    }
  }

  function coinCenter(node) {
    var x = parseFloat(node && node.style ? node.style.left : "");
    var y = parseFloat(node && node.style ? node.style.top : "");
    if (isFinite(x) && isFinite(y)) return { x: x, y: y };
    var r = node.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function rewardOnes(st, exId, now) {
    return F.Economy.rewardExercise(st, {
      exerciseId: exId, section: "a", firstTry: true, errors: 0, isRepeat: false,
      now: now, pieces: [10, 5, 2, 1, 1, 1]
    });
  }

  function dragNodeToNode(nodeA, nodeB, opts, onHold) {
    var a = coinCenter(nodeA), b = coinCenter(nodeB);
    var ex = opts || {};
    nodeA.dispatchEvent(pev("pointerdown", a.x, a.y, ex));
    window.dispatchEvent(pev("pointermove", a.x + 3, a.y, ex));
    var movedSmall = nodeA.classList.contains("is-dragging");
    window.dispatchEvent(pev("pointermove", b.x, b.y, ex));
    var info = {
      movedSmall: movedSmall,
      dragging: nodeA.classList.contains("is-dragging"),
      targetHighlight: nodeB.classList.contains("is-drag-target"),
      a: a, b: b
    };
    if (typeof onHold === "function") onHold(info);
    window.dispatchEvent(pev("pointerup", b.x, b.y, ex));
    return info;
  }

  function pendingNodeByAmount(host, amount) {
    var list = qa(host, '[data-testid="pending-coin"]');
    for (var i = 0; i < list.length; i++) {
      if (Number(list[i].getAttribute("data-coin-amount")) === amount) return list[i];
    }
    return null;
  }

  function buildBigAndTwoState(bigParts) {
    var st = baseState({});
    var now = 1700000000000;
    var ones = [];
    var idx = 0;
    var needOnes = bigParts + 2 + (bigParts === 48 ? 1 : 0);
    var guard = 0;
    while (ones.length < needOnes && guard++ < 40) {
      idx++;
      var r = rewardOnes(st, "a-" + pad2(idx), now + idx);
      assert(r && r.pendingCoins && r.pendingCoins.length, "награда " + idx);
      for (var i = 0; i < r.pendingCoins.length; i++) {
        var c = r.pendingCoins[i];
        if (c.amount === 1) ones.push(c.id);
        else F.Economy.collectPending(st, c.id, now + 5000 + i);
      }
    }
    assert(ones.length >= needOnes, "набрано 1-монеток: " + ones.length + " из " + needOnes);
    var bigId = ones[0];
    for (var k = 1; k < bigParts; k++) {
      var mr = F.Economy.mergePending(st, bigId, ones[k], now + 6000 + k);
      assert(mr && mr.ok, "сборка большой монетки " + k + ": " + (mr && mr.reason));
      bigId = mr.id;
    }
    var rest = ones.slice(bigParts, bigParts + 2);
    if (bigParts === 48) F.Economy.collectPending(st, ones[bigParts + 2], now + 7000);
    var mr2 = F.Economy.mergePending(st, rest[0], rest[1], now + 7001);
    assert(mr2 && mr2.ok, "сборка 2-частной: " + (mr2 && mr2.reason));
    var big = st.pendingCoins.filter(function (c) { return c.id === bigId; })[0];
    var two = st.pendingCoins.filter(function (c) { return c.id === mr2.id; })[0];
    assert(big && big.amount === bigParts && big.parts.length === bigParts, "большая монетка " + bigParts + " частей");
    assert(two && two.amount === 2 && two.parts.length === 2, "монетка из 2 частей");
    eq(st.pendingCoins.length, 2, "осталось 2 монетки");
    assert(F.Economy.verify(st).ok, "verify сборки: " + F.Economy.verify(st).errors.join("; "));
    return st;
  }

  test("M11-C В5: drag двух 1-монеток → 2 и «1+1=2», сумма экономики инвариантна, verify ok", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        rewardOnes(st, "a-01", 1700000000000);
        eq(st.pendingCoins.length, 6, "6 кусочков награды");
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var pendingBefore = st.pendingCoins.length;
        var totalBefore = F.Economy.pendingTotal(st);
        var balBefore = F.Economy.balance(st);
        var ledgerBefore = JSON.stringify(st.ledger);
        var ones = qa(host, '[data-testid="pending-coin"]').filter(function (n) {
          return Number(n.getAttribute("data-coin-amount")) === 1;
        });
        eq(ones.length, 3, "три монетки по 1 в DOM");
        var info = dragNodeToNode(ones[0], ones[1], null, function (held) {
          assert(held.dragging, "во время удержания монетка в drag");
          eq(st.pendingCoins.length, pendingBefore, "во время drag экономика ещё не слита");
          eq(F.App._debugCoinDragState().dragging, true, "debug: drag активен во время удержания");
        });
        assert(!info.movedSmall, "до порога 9 px не drag");
        assert(info.dragging, "выше порога — drag");
        assert(info.targetHighlight, "цель подсвечена во время drag");

        eq(st.pendingCoins.length, pendingBefore - 1, "после drop две монетки слились в одну");
        var merged = st.pendingCoins.filter(function (c) { return c.amount === 2 && c.parts && c.parts.length === 2; })[0];
        assert(merged, "в экономике одна монетка 2 из двух частей по 1");
        eq(F.Economy.pendingTotal(st), totalBefore, "сумма ожидающих до и после строго равна: " + totalBefore);
        eq(F.Economy.balance(st), balBefore, "баланс не изменился");
        eq(JSON.stringify(st.ledger), ledgerBefore, "ledger не изменился");
        assert(F.Economy.verify(st).ok, "verify после drag: " + F.Economy.verify(st).errors.join("; "));

        var f = tid(host, "coin-formula");
        assert(f, "строка-пример показана");
        eq(f.textContent, "1+1=2", "текст примера «1+1=2»");
        eq(f.getAttribute("data-a"), "1", "data-a=1");
        eq(f.getAttribute("data-b"), "1", "data-b=1");
        eq(f.getAttribute("data-c"), "2", "data-c=2");
        eq(window.getComputedStyle(f).pointerEvents, "none", "строка не ловит клики");
        var fs = F.App._debugCoinFormula("state");
        eq(fs.count, 1, "одна строка в состоянии");
        eq(fs.items[0].text, "1+1=2", "состояние строки");
        eq(F.App._debugCoinDragState().active, false, "drag завершён");
        var mergedNode = q(host, '[data-testid="pending-coin"][data-coin-merged="true"]');
        assert(mergedNode && Number(mergedNode.getAttribute("data-coin-amount")) === 2 && mergedNode.querySelector(".app-coin-face").textContent === "+2", "новая монетка +2 на экране");
        document.body.click(); // снять подавление следующего клика
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5: тап без движения собирает; малое движение — не drag; бросок мимо возвращает без примера; клик после drag подавлен", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        rewardOnes(st, "a-01", 1700000000000);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var node = pendingNodeByAmount(host, 1);
        assert(node, "монетка 1 на экране");
        var c = coinCenter(node);
        var balBefore = F.Economy.balance(st);
        var countBefore = st.pendingCoins.length;

        // тап с дрожанием 4 px (< 9 px) — не drag, затем обычный click собирает
        node.dispatchEvent(pev("pointerdown", c.x, c.y, { pointerType: "touch" }));
        window.dispatchEvent(pev("pointermove", c.x + 4, c.y + 1, { pointerType: "touch" }));
        assert(!node.classList.contains("is-dragging"), "движение 4 px не считается drag");
        window.dispatchEvent(pev("pointerup", c.x + 4, c.y + 1, { pointerType: "touch" }));
        assert(!tid(host, "coin-formula"), "примера нет");
        node.click();
        eq(st.pendingCoins.length, countBefore - 1, "тап без движения собрал монетку");
        eq(F.Economy.balance(st), balBefore + 1, "баланс вырос на 1");
        assert(F.Economy.verify(st).ok, "verify после тапа");

        // drag в пустое место — монетка возвращается, примера нет
        var node2 = qa(host, '[data-testid="pending-coin"]')[0];
        assert(node2, "осталась монетка");
        var amt2 = Number(node2.getAttribute("data-coin-amount"));
        var c2 = coinCenter(node2);
        var origLeft = node2.style.left, origTop = node2.style.top;
        var pend2 = st.pendingCoins.length;
        node2.dispatchEvent(pev("pointerdown", c2.x, c2.y));
        window.dispatchEvent(pev("pointermove", 10, 10));
        assert(node2.classList.contains("is-dragging"), "drag начался");
        window.dispatchEvent(pev("pointerup", 10, 10));
        eq(st.pendingCoins.length, pend2, "бросок мимо не меняет экономику");
        assert(!tid(host, "coin-formula"), "при броске мимо пример не показывается");
        assert(Math.abs(parseFloat(node2.style.left) - parseFloat(origLeft)) < 0.15 && Math.abs(parseFloat(node2.style.top) - parseFloat(origTop)) < 0.15, "монетка вернулась на место: " + node2.style.left + "," + node2.style.top);
        // сразу после drag click подавлен
        node2.click();
        eq(st.pendingCoins.length, pend2, "случайный click после drag не собирает монетку");
        // следующий обычный тап снова работает
        node2.click();
        eq(st.pendingCoins.length, pend2 - 1, "следующий тап собрал монетку");
        eq(F.Economy.balance(st), balBefore + 1 + amt2, "баланс вырос на номинал");
        assert(F.Economy.verify(st).ok, "verify итог: " + F.Economy.verify(st).errors.join("; "));
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5: MAX_PARTS=50 — drag 49+2 откатывается без примера, 48+2 сливается в 50 частей", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = buildBigAndTwoState(49);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var bigNode = pendingNodeByAmount(host, 49);
        var twoNode = pendingNodeByAmount(host, 2);
        assert(bigNode && twoNode, "обе монетки в DOM (49 и 2)");
        var totalBefore = F.Economy.pendingTotal(st);
        var balBefore = F.Economy.balance(st);
        var ledgerBefore = JSON.stringify(st.ledger);
        var origLeft = bigNode.style.left, origTop = bigNode.style.top;
        dragNodeToNode(bigNode, twoNode);
        eq(st.pendingCoins.length, 2, "свыше 50 частей не сливается");
        eq(F.Economy.pendingTotal(st), totalBefore, "сумма инвариантна: " + totalBefore);
        eq(F.Economy.balance(st), balBefore, "баланс не изменился");
        eq(JSON.stringify(st.ledger), ledgerBefore, "ledger не изменился");
        assert(!tid(host, "coin-formula"), "примера при отказе нет");
        assert(Math.abs(parseFloat(bigNode.style.left) - parseFloat(origLeft)) < 0.15 && Math.abs(parseFloat(bigNode.style.top) - parseFloat(origTop)) < 0.15, "монетка 49 вернулась на место");
        assert(F.Economy.verify(st).ok, "verify после отказа: " + F.Economy.verify(st).errors.join("; "));
        document.body.click();
        F.App.destroy();
        removeHost(host);

        var st2 = buildBigAndTwoState(48);
        var host2 = makeHost();
        try {
          F.App.init({ root: host2, state: st2 });
          F.App.showScreen("sections");
          var big2 = pendingNodeByAmount(host2, 48);
          var two2 = pendingNodeByAmount(host2, 2);
          assert(big2 && two2, "монетки 48 и 2 в DOM");
          var total2 = F.Economy.pendingTotal(st2);
          var bal2 = F.Economy.balance(st2);
          var ledger2 = JSON.stringify(st2.ledger);
          dragNodeToNode(big2, two2);
          eq(st2.pendingCoins.length, 1, "48+2 слились в одну");
          eq(st2.pendingCoins[0].amount, 50, "сумма 50");
          eq(st2.pendingCoins[0].parts.length, 50, "ровно 50 частей (лимит MAX_PARTS)");
          eq(F.Economy.pendingTotal(st2), total2, "сумма инвариантна: " + total2);
          eq(F.Economy.balance(st2), bal2, "баланс не изменился");
          eq(JSON.stringify(st2.ledger), ledger2, "ledger не изменился");
          assert(F.Economy.verify(st2).ok, "verify после 50: " + F.Economy.verify(st2).errors.join("; "));
          var f2 = tid(host2, "coin-formula");
          assert(f2 && f2.textContent === "48+2=50", "пример «48+2=50»: " + (f2 && f2.textContent));
          var mergedNode = pendingNodeByAmount(host2, 50);
          assert(mergedNode && mergedNode.getAttribute("data-coin-merged") === "true", "монетка +50 на экране");
          document.body.click();
        } finally {
          try { F.App.destroy(); } catch (e2) {}
          removeHost(host2);
        }
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5: серия drag-слияний 6 монеток по 1 — сумма и verify целы, строк-примеров не больше 4 (старые вытесняются)", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        rewardOnes(st, "a-01", 1700000000000);
        rewardOnes(st, "a-02", 1700000000001);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var totalBefore = F.Economy.pendingTotal(st);
        var balBefore = F.Economy.balance(st);
        var ledgerBefore = JSON.stringify(st.ledger);
        eq(qa(host, '[data-testid="pending-coin"]').filter(function (n) { return n.getAttribute("data-coin-amount") === "1"; }).length, 6, "шесть монеток по 1");
        for (var round = 0; round < 5; round++) {
          var merged = q(host, '[data-testid="pending-coin"][data-coin-merged="true"]');
          var target = pendingNodeByAmount(host, 1);
          assert(target, "цель 1 на раунде " + round);
          if (!merged) {
            var ones = qa(host, '[data-testid="pending-coin"]').filter(function (n) { return n.getAttribute("data-coin-amount") === "1"; });
            merged = ones.find(function (n) { return n !== target; });
          }
          assert(merged && merged !== target, "исходная монетка на раунде " + round);
          dragNodeToNode(merged, target);
          eq(st.pendingCoins.length, 12 - round - 1, "слияний выполнено: " + (round + 1));
        }
        var big = st.pendingCoins.filter(function (c) { return c.amount === 6; })[0];
        assert(big && big.parts && big.parts.length === 6, "итоговая монетка 6 из 6 частей");
        eq(F.Economy.pendingTotal(st), totalBefore, "сумма инвариантна: " + totalBefore);
        eq(F.Economy.balance(st), balBefore, "баланс не изменился");
        eq(JSON.stringify(st.ledger), ledgerBefore, "ledger не изменился");
        assert(F.Economy.verify(st).ok, "verify серии: " + F.Economy.verify(st).errors.join("; "));
        var fs = F.App._debugCoinFormula("state");
        eq(fs.count, 4, "одновременных строк не больше 4: " + fs.count);
        eq(fs.items.length, 4, "4 активные строки");
        assert(fs.items.every(function (it) { return it.a >= 2 || it.b === 1; }), "старые строки вытеснены новыми");
        var texts = fs.items.map(function (it) { return it.text; });
        assert(texts.indexOf("1+1=2") === -1, "первая строка «1+1=2» вытеснена: " + texts.join(","));
        assert(texts[texts.length - 1] === "5+1=6", "последняя строка «5+1=6»: " + texts.join(","));
        document.body.click();
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5: строка-пример — растворение ~5 с, reduced motion, лимит 4, очистка по animationend/таймауту", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        F.App._debugCoinFormula("show", 2, 3, 5, 400, 400);
        var f = tid(host, "coin-formula");
        assert(f, "строка «2+3=5» показана");
        eq(f.textContent, "2+3=5", "текст строки");
        eq(window.getComputedStyle(f).pointerEvents, "none", "строка не ловит клики");
        var an = window.getComputedStyle(f).animationName;
        eq(an, "app-coin-formula-fade", "CSS-анимация растворения: " + an);
        var dur = parseFloat(window.getComputedStyle(f).animationDuration);
        assert(dur >= 4.5 && dur <= 5.5, "растворение 4,5–5,5 с: " + dur);
        var layer = tid(host, "coin-formula-layer");
        assert(layer, "слой строк-примеров есть");
        eq(window.getComputedStyle(layer).pointerEvents, "none", "слой примеров не ловит клики");
        var lz = parseInt(window.getComputedStyle(layer).zIndex, 10) || 0;
        assert(lz < 140, "слой примеров ниже модалок (140): " + lz);
        var fs0 = F.App._debugCoinFormula("state");
        eq(fs0.count, 1, "одна строка");
        eq(fs0.duration, 5000, "таймер 5 с");
        eq(fs0.items[0].timed, true, "таймер очистки запланирован");
        // animationend убирает узел (и таймер чистится)
        try { f.dispatchEvent(new Event("animationend", { bubbles: true })); } catch (eA) { f.dispatchEvent(new Event("animationend")); }
        assert(!tid(host, "coin-formula"), "после animationend строка удалена");
        eq(F.App._debugCoinFormula("state").count, 0, "состояние пусто");

        // лимит 4: пятая строка вытесняет первую
        for (var i = 1; i <= 5; i++) F.App._debugCoinFormula("show", i, 1, i + 1, 300, 300);
        var fs = F.App._debugCoinFormula("state");
        eq(fs.count, 4, "не больше 4 строк одновременно: " + fs.count);
        eq(fs.max, 4, "лимит 4");
        var nodes = qa(host, '[data-testid="coin-formula"]');
        eq(nodes.length, 4, "4 узла строк в DOM");
        eq(nodes[0].getAttribute("data-formula"), "2+1=3", "самая старая осталась со 2-й: " + nodes[0].getAttribute("data-formula"));
        eq(nodes[3].getAttribute("data-formula"), "5+1=6", "последняя строка 5+1=6");
        eq(tid(host, "coin-formula-layer").getAttribute("data-count"), "4", "data-count=4");
        // завершение всех строк (как по таймауту)
        F.App._debugCoinFormula("expire");
        eq(F.App._debugCoinFormula("state").count, 0, "expire очистил строки");
        eq(qa(host, '[data-testid="coin-formula"]').length, 0, "DOM без строк");
        F.App.destroy();
        removeHost(host);

        // reduced motion: без всплытия — просто гаснет за 5 с
        var stR = baseState({});
        stR.settings.reducedMotion = true;
        var hostR = makeHost();
        try {
          F.App.init({ root: hostR, state: stR });
          F.App.showScreen("sections");
          F.App._debugCoinFormula("show", 2, 3, 5, 300, 300);
          var fr = tid(hostR, "coin-formula");
          assert(fr, "reduced motion: строка показана");
          eq(window.getComputedStyle(fr).animationName, "app-coin-formula-fade-reduced", "reduced motion: анимация без всплытия");
          var dr = parseFloat(window.getComputedStyle(fr).animationDuration);
          assert(dr >= 4.5 && dr <= 5.5, "reduced motion: исчезает за 5 с: " + dr);
          eq(window.getComputedStyle(fr).pointerEvents, "none", "reduced motion: не ловит клики");
          F.App._debugCoinFormula("expire");
        } finally {
          try { F.App.destroy(); } catch (eR) {}
          removeHost(hostR);
        }
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5: строка-пример не вылезает за экран и не залезает на карточку на 4 разрешениях", function () {
    withAssets(MOCK_ASSETS, function () {
      var sizes = [[1280, 720], [1024, 768], [768, 1024], [390, 844]];
      var descW = Object.getOwnPropertyDescriptor(window, "innerWidth");
      var descH = Object.getOwnPropertyDescriptor(window, "innerHeight");
      for (var si = 0; si < sizes.length; si++) {
        var W = sizes[si][0], H = sizes[si][1];
        var box = forceBox(W, H);
        var host = box.host;
        try {
          Object.defineProperty(window, "innerWidth", { value: W, configurable: true, writable: true });
          Object.defineProperty(window, "innerHeight", { value: H, configurable: true, writable: true });
          var st = baseState({});
          F.App.init({ root: host, state: st });
          openExercise(st, "n1-01");
          F.App._debugCoinFormula("expire");
          var cardRect = q(host, ".fg-exercise").getBoundingClientRect();
          var pts = [
            { x: cardRect.left + 12, y: cardRect.top + 20 },
            { x: cardRect.right - 12, y: cardRect.bottom - 10 },
            { x: 6, y: 6 },
            { x: W - 6, y: H - 6 }
          ];
          for (var pi = 0; pi < pts.length; pi++) {
            F.App._debugCoinFormula("expire");
            F.App._debugCoinFormula("show", 16, 4, 20, pts[pi].x, pts[pi].y);
            var f = tid(host, "coin-formula");
            assert(f, "строка показана на " + W + "×" + H);
            eq(f.textContent, "16+4=20", "текст примера");
            eq(window.getComputedStyle(f).pointerEvents, "none", "строка не ловит клики");
            var cx = parseFloat(f.style.left), cy = parseFloat(f.style.top);
            var w = f.offsetWidth, h = f.offsetHeight;
            var x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
            assert(x0 >= -0.5 && y0 >= -0.5 && x1 <= W + 0.5 && y1 <= H + 0.5, "строка в экране " + W + "×" + H + " (точка " + pi + "): " + [x0, y0, x1, y1].map(function (v) { return Math.round(v); }).join(","));
            var cr = q(host, ".fg-exercise").getBoundingClientRect();
            var hitCard = x0 < cr.right - 0.5 && x1 > cr.left + 0.5 && y0 < cr.bottom - 0.5 && y1 > cr.top + 0.5;
            assert(!hitCard, "строка не на карточке " + W + "×" + H + " (точка " + pi + ")");
          }
          F.App._debugCoinFormula("expire");
        } finally {
          try { F.App.destroy(); } catch (e) {}
          removeHost(host);
          removeStyle(box.style);
          if (descW) { try { Object.defineProperty(window, "innerWidth", descW); } catch (eW) {} }
          else { try { delete window.innerWidth; } catch (eW2) {} }
          if (descH) { try { Object.defineProperty(window, "innerHeight", descH); } catch (eH) {} }
          else { try { delete window.innerHeight; } catch (eH2) {} }
        }
      }
    });
  });

  test("M11-C В5: drag кусочков копилки-дождя — слияние с примером, сумма и экономика не тронуты", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        var now = new Date(2026, 11, 31, 12, 0, 0, 0).getTime();
        F.Economy.applyDailyGift(st, now);
        st.coins = F.Economy.balance(st);
        assert(st.coins >= 50, "есть монеты для дождя: " + st.coins);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var beforeState = JSON.stringify(st);
        var rainAmount = 50;
        F.App._debugCoinRain(rainAmount);
        F.App._debugCoinRain("finishDrop");
        var rs = F.App._debugCoinRain("state");
        eq(rs.phase, "play", "дождь в игре");
        var pieces = qa(host, '[data-testid="coin-rain-piece"]');
        assert(pieces.length >= 2, "кусочки в DOM: " + pieces.length);
        var sumNominals = 0;
        for (var i = 0; i < pieces.length; i++) sumNominals += Number(pieces[i].getAttribute("data-rain-nominal"));
        eq(sumNominals, rainAmount, "сумма номиналов кусочков = " + rainAmount);
        var pA = pieces[0], pB = pieces[1];
        var aNom = Number(pA.getAttribute("data-rain-nominal"));
        var bNom = Number(pB.getAttribute("data-rain-nominal"));
        var info = dragNodeToNode(pA, pB);
        assert(info.dragging, "кусочек в дожде перетаскивается");
        var f = tid(host, "coin-formula");
        assert(f, "пример после слияния кусочков дождя");
        eq(f.textContent, aNom + "+" + bNom + "=" + (aNom + bNom), "пример честный: " + f.textContent);
        var rs2 = F.App._debugCoinRain("state");
        eq(rs2.remaining, rainAmount, "несобранная сумма не изменилась");
        eq(rs2.collected, 0, "собрано 0");
        var leftPieces = qa(host, '[data-testid="coin-rain-piece"]');
        eq(leftPieces.length, pieces.length - 1, "два кусочка стали одним");
        var sumAfter = 0;
        for (var j = 0; j < leftPieces.length; j++) sumAfter += Number(leftPieces[j].getAttribute("data-rain-nominal"));
        eq(sumAfter, rainAmount, "сумма оставшихся кусочков прежняя");
        eq(JSON.stringify(st), beforeState, "экономика не тронута дождём и drag-слиянием");
        assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
        F.App._debugCoinRain("stop");
        document.body.click();
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  // ======================= В5.1: drag-сбор на счётчик и первый тап =======================

  function dragNodeToPoint(nodeA, x, y, opts, onHold) {
    var a = coinCenter(nodeA);
    var ex = opts || {};
    nodeA.dispatchEvent(pev("pointerdown", a.x, a.y, ex));
    window.dispatchEvent(pev("pointermove", a.x + 3, a.y, ex));
    window.dispatchEvent(pev("pointermove", x, y, ex));
    var info = { dragging: nodeA.classList.contains("is-dragging"), a: a, x: x, y: y };
    if (typeof onHold === "function") onHold(info);
    window.dispatchEvent(pev("pointerup", x, y, ex));
    return info;
  }

  function counterPoint(host) {
    var pill = q(host, ".app-coins");
    assert(pill, "счётчик «Монетки» найден");
    var r = pill.getBoundingClientRect();
    assert(r.width > 0 && r.height > 0, "счётчик виден");
    return { pill: pill, x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function emptyDropPoint(host) {
    var w = window.innerWidth || 1280, h = window.innerHeight || 720;
    var pills = qa(host, ".app-coins");
    var nodes = qa(host, '[data-testid="pending-coin"], [data-testid="coin-rain-piece"]');
    var cands = [[w - 30, h - 30], [30, h - 130], [w - 30, h - 130], [w / 2, h - 30], [30, 120]];
    for (var ci = 0; ci < cands.length; ci++) {
      var x = cands[ci][0], y = cands[ci][1];
      var bad = false;
      for (var pi = 0; pi < pills.length; pi++) {
        var pr = pills[pi].getBoundingClientRect();
        if (pr.width > 0 && x >= pr.left - 30 && x <= pr.right + 30 && y >= pr.top - 30 && y <= pr.bottom + 30) { bad = true; break; }
      }
      if (bad) continue;
      for (var i = 0; i < nodes.length && !bad; i++) {
        var c = coinCenter(nodes[i]);
        if (Math.hypot(c.x - x, c.y - y) < 110) bad = true;
      }
      if (!bad) return { x: x, y: y };
    }
    return { x: w - 30, y: h - 30 };
  }

  function setViewport(w, h) {
    var descW = Object.getOwnPropertyDescriptor(window, "innerWidth");
    var descH = Object.getOwnPropertyDescriptor(window, "innerHeight");
    Object.defineProperty(window, "innerWidth", { value: w, configurable: true, writable: true });
    Object.defineProperty(window, "innerHeight", { value: h, configurable: true, writable: true });
    return function restore() {
      if (descW) { try { Object.defineProperty(window, "innerWidth", descW); } catch (e) {} }
      else { try { delete window.innerWidth; } catch (e1) {} }
      if (descH) { try { Object.defineProperty(window, "innerHeight", descH); } catch (e2) {} }
      else { try { delete window.innerHeight; } catch (e3) {} }
    };
  }

  test("M11-C В5.1: drag на счётчик собирает ровно один раз, подсветка счётчика, сумма инвариантна", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        rewardOnes(st, "a-01", 1700000000000);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var cp = counterPoint(host);
        var node = pendingNodeByAmount(host, 1);
        assert(node, "монетка 1 на экране");
        var pendingBefore = st.pendingCoins.length;
        var totalBefore = F.Economy.pendingTotal(st);
        var balBefore = F.Economy.balance(st);
        var ledgerBefore = JSON.stringify(st.ledger);
        var info = dragNodeToPoint(node, cp.x, cp.y, null, function () {
          assert(cp.pill.classList.contains("is-coin-drop-target"), "счётчик подсвечен, пока держат монетку");
          var ds = F.App._debugCoinDragState();
          eq(ds.overCounter, true, "debug: над счётчиком");
          eq(ds.counterHighlight, true, "debug: подсветка счётчика");
          eq(st.pendingCoins.length, pendingBefore, "до отпускания ещё не собрано");
        });
        assert(info.dragging, "drag начался");
        assert(!cp.pill.classList.contains("is-coin-drop-target"), "после отпускания подсветка снята");
        eq(st.pendingCoins.length, pendingBefore - 1, "монетка забрана один раз");
        eq(F.Economy.pendingTotal(st), totalBefore - 1, "pending уменьшился ровно на 1");
        eq(F.Economy.balance(st), balBefore + 1, "баланс вырос ровно на 1 (без двойного начисления)");
        eq(F.Economy.balance(st) + F.Economy.pendingTotal(st), balBefore + totalBefore, "сумма до и после строго равна");
        var added = st.ledger.slice(JSON.parse(ledgerBefore).length);
        eq(added.length, 1, "в ledger одно новое событие");
        eq(added[0].amount, 1, "событие на 1");
        assert(F.Economy.verify(st).ok, "verify после drag-сбора: " + F.Economy.verify(st).errors.join("; "));
        assert(!tid(host, "coin-formula"), "при drag на счётчик пример не показывается");
        try { node.click(); } catch (e0) {}
        eq(F.Economy.balance(st), balBefore + 1, "повторный клик по старой монетке не начисляет дважды");
        assert(F.Economy.verify(st).ok, "verify после повтора: " + F.Economy.verify(st).errors.join("; "));
        document.body.click();
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5.1: подсветка счётчика появляется/исчезает; отпускание мимо — плавный возврат и не собрано", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        rewardOnes(st, "a-01", 1700000000000);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var cp = counterPoint(host);
        var node = pendingNodeByAmount(host, 1);
        assert(node, "монетка 1 на экране");
        var c0 = coinCenter(node);
        var origLeft = node.style.left, origTop = node.style.top;
        var pendingBefore = st.pendingCoins.length;
        var balBefore = F.Economy.balance(st);
        var empty = emptyDropPoint(host);
        node.dispatchEvent(pev("pointerdown", c0.x, c0.y));
        window.dispatchEvent(pev("pointermove", cp.x, cp.y));
        assert(node.classList.contains("is-dragging"), "drag активен");
        assert(cp.pill.classList.contains("is-coin-drop-target"), "над счётчиком подсветка появилась");
        window.dispatchEvent(pev("pointermove", empty.x, empty.y));
        assert(!cp.pill.classList.contains("is-coin-drop-target"), "ушли со счётчика — подсветка исчезла");
        eq(F.App._debugCoinDragState().counterHighlight, false, "debug: подсветки нет");
        window.dispatchEvent(pev("pointermove", cp.x, cp.y));
        assert(cp.pill.classList.contains("is-coin-drop-target"), "вернулись на счётчик — подсветка снова появилась");
        window.dispatchEvent(pev("pointermove", empty.x, empty.y));
        assert(!cp.pill.classList.contains("is-coin-drop-target"), "снова ушел — подсветка исчезла");
        window.dispatchEvent(pev("pointerup", empty.x, empty.y));
        assert(!cp.pill.classList.contains("is-coin-drop-target"), "после отпускания мимо подсветки нет");
        eq(st.pendingCoins.length, pendingBefore, "монетка не собрана");
        eq(F.Economy.balance(st), balBefore, "баланс не изменился");
        assert(!tid(host, "coin-formula"), "примера нет");
        assert(node.classList.contains("is-returning"), "запущена плавная анимация возврата");
        assert(Math.abs(parseFloat(node.style.left) - parseFloat(origLeft)) < 0.15 && Math.abs(parseFloat(node.style.top) - parseFloat(origTop)) < 0.15, "монетка вернулась на своё место");
        var cs = window.getComputedStyle(node);
        assert(/left/.test(cs.transitionProperty) || cs.transitionProperty.indexOf("all") !== -1, "CSS-переход возврата задан: " + cs.transitionProperty);
        assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
        document.body.click();
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5.1: одиночный тап собирает с первого касания (unlock и collect одним жестом, монетка замирает под пальцем)", function () {
    withAssets(MOCK_ASSETS, function () {
      var origUnlock = F.Audio.unlock;
      var unlockCalls = 0;
      F.Audio.unlock = function () { unlockCalls++; return origUnlock.apply(F.Audio, arguments); };
      var host = makeHost();
      try {
        var st = baseState({});
        rewardOnes(st, "a-01", 1700000000000);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var unlockBefore = unlockCalls;
        var node = pendingNodeByAmount(host, 1);
        assert(node, "монетка 1 на экране");
        var c = coinCenter(node);
        var balBefore = F.Economy.balance(st);
        var pendingBefore = st.pendingCoins.length;
        var physBefore = F.App._debugCoinPhysics().coins.filter(function (x) { return x.coinId === node.getAttribute("data-coin-id"); })[0];
        // первый жест после init: pointerdown (unlock) + pointerup (замирание + сбор) + click
        node.dispatchEvent(pev("pointerdown", c.x, c.y, { pointerType: "touch" }));
        assert(unlockCalls > unlockBefore, "unlock вызван на том же pointerdown");
        eq(F.App._debugCoinDragState().held, true, "монетка удерживается под пальцем (дрейф заморожен)");
        // пока палец держит — дрейф не уводит монетку
        F.App._debugStepCoins(0.05, 8);
        var physHeld = F.App._debugCoinPhysics().coins.filter(function (x) { return x.coinId === node.getAttribute("data-coin-id"); })[0];
        if (physBefore && physHeld) {
          assert(Math.abs(physHeld.x - physBefore.x) < 0.001 && Math.abs(physHeld.y - physBefore.y) < 0.001, "дрейф остановлен под пальцем");
        }
        assert(!node.classList.contains("is-dragging"), "движения не было — не drag");
        window.dispatchEvent(pev("pointerup", c.x, c.y, { pointerType: "touch" }));
        eq(st.pendingCoins.length, pendingBefore - 1, "одиночный тап собрал монетку с первого касания");
        eq(F.Economy.balance(st), balBefore + 1, "начислено ровно 1");
        // браузерный click после pointerup гасится — двойного начисления нет
        try { node.click(); } catch (eC) {}
        eq(F.Economy.balance(st), balBefore + 1, "click после pointerup не начисляет второй раз");
        assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
        document.body.click();
        F.App.destroy();
        removeHost(host);

        // второй сценарий: pointerdown + click без pointerup — тоже сбор с первого касания
        var host2 = makeHost();
        try {
          var st2 = baseState({});
          rewardOnes(st2, "a-02", 1700000000001);
          F.App.init({ root: host2, state: st2 });
          F.App.showScreen("sections");
          var node2 = pendingNodeByAmount(host2, 1);
          var c2 = coinCenter(node2);
          var bal2 = F.Economy.balance(st2);
          var pend2 = st2.pendingCoins.length;
          var unlock2 = unlockCalls;
          node2.dispatchEvent(pev("pointerdown", c2.x, c2.y, { pointerType: "touch" }));
          assert(unlockCalls > unlock2, "unlock на первом pointerdown");
          node2.click();
          eq(st2.pendingCoins.length, pend2 - 1, "pointerdown + click одним жестом собрал монетку");
          eq(F.Economy.balance(st2), bal2 + 1, "начислено ровно 1");
          assert(F.Economy.verify(st2).ok, "verify 2: " + F.Economy.verify(st2).errors.join("; "));
          document.body.click();
        } finally {
          try { F.App.destroy(); } catch (e2) {}
          removeHost(host2);
        }
      } finally {
        F.Audio.unlock = origUnlock;
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5.1: 390×844 drag пальцем (touch) — на счётчик собирает, монетка-на-монетку сливается", function () {
    withAssets(MOCK_ASSETS, function () {
      var restoreVp = setViewport(390, 844);
      var box = forceBox(390, 844);
      var host = box.host;
      try {
        var st = baseState({});
        rewardOnes(st, "a-01", 1700000000000);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var cp = counterPoint(host);
        var node = pendingNodeByAmount(host, 1);
        assert(node, "монетка 1 на экране 390×844");
        var balBefore = F.Economy.balance(st);
        var totalBefore = F.Economy.pendingTotal(st);
        var cntBefore = st.pendingCoins.length;
        var touch = { pointerType: "touch" };
        var info = dragNodeToPoint(node, cp.x, cp.y, touch, function () {
          assert(cp.pill.classList.contains("is-coin-drop-target"), "touch: подсветка счётчика при удержании над ним");
        });
        assert(info.dragging, "touch: drag работает");
        assert(!cp.pill.classList.contains("is-coin-drop-target"), "touch: подсветка снята после отпускания");
        eq(st.pendingCoins.length, cntBefore - 1, "touch: монетка собрана на счётчик");
        eq(F.Economy.balance(st), balBefore + 1, "touch: баланс вырос на 1");
        eq(F.Economy.balance(st) + F.Economy.pendingTotal(st), balBefore + totalBefore, "touch: сумма инвариантна");
        assert(!tid(host, "coin-formula"), "touch: при сборе на счётчик примера нет");
        assert(F.Economy.verify(st).ok, "verify touch-сбор: " + F.Economy.verify(st).errors.join("; "));
        document.body.click();

        // touch drag монетка-на-монетку: слияние с примером (В5 не сломано)
        var ones = qa(host, '[data-testid="pending-coin"]').filter(function (n) { return n.getAttribute("data-coin-amount") === "1"; });
        eq(ones.length, 2, "осталось две монетки по 1");
        var total2 = F.Economy.pendingTotal(st);
        dragNodeToNode(ones[0], ones[1], touch);
        var f = tid(host, "coin-formula");
        assert(f && f.textContent === "1+1=2", "touch: слияние двух 1 даёт «1+1=2»: " + (f && f.textContent));
        eq(F.Economy.pendingTotal(st), total2, "touch: сумма инвариантна при слиянии");
        assert(F.Economy.verify(st).ok, "verify touch-слияние: " + F.Economy.verify(st).errors.join("; "));
        document.body.click();
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
        removeStyle(box.style);
        restoreVp();
      }
    });
  });

  test("M11-C В5.1: drag кусочка копилки-дождя на счётчик — забор через collectRainPiece, подсветка, экономика не тронута", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        var now = new Date(2026, 11, 31, 12, 0, 0, 0).getTime();
        F.Economy.applyDailyGift(st, now);
        st.coins = F.Economy.balance(st);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var beforeState = JSON.stringify(st);
        F.App._debugCoinRain(50);
        F.App._debugCoinRain("finishDrop");
        var cp = counterPoint(host);
        var pieces = qa(host, '[data-testid="coin-rain-piece"]');
        assert(pieces.length >= 1, "кусочки дождя в DOM");
        var p = pieces[0];
        var nominal = Number(p.getAttribute("data-rain-nominal"));
        var rsBefore = F.App._debugCoinRain("state");
        var info = dragNodeToPoint(p, cp.x, cp.y, null, function () {
          assert(cp.pill.classList.contains("is-coin-drop-target"), "дождь: счётчик подсвечен над ним");
        });
        assert(info.dragging, "дождь: кусочек перетаскивается");
        assert(!cp.pill.classList.contains("is-coin-drop-target"), "дождь: подсветка снята");
        var rs = F.App._debugCoinRain("state");
        eq(rs.collected, rsBefore.collected + nominal, "дождь: засчитан ровно один номинал " + nominal);
        eq(rs.remaining, rsBefore.remaining - nominal, "дождь: остаток уменьшился ровно на номинал");
        eq(rsBefore.collected + rsBefore.remaining, rs.collected + rs.remaining, "дождь: сумма игры инвариантна");
        eq(JSON.stringify(st), beforeState, "экономика/сохранение не тронуты");
        assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
        F.App._debugCoinRain("stop");
        document.body.click();
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  // ======================= В5.2: столкновения-слияния с примерами =======================

  function buildOnesState(count) {
    var st = baseState({});
    var now = 1700000000000;
    var ones = [];
    var idx = 0;
    var guard = 0;
    while (ones.length < count && guard++ < 25) {
      idx++;
      var r = rewardOnes(st, "a-" + pad2(idx), now + idx);
      assert(r && r.pendingCoins && r.pendingCoins.length, "награда " + idx);
      for (var i = 0; i < r.pendingCoins.length; i++) {
        var c = r.pendingCoins[i];
        if (c.amount === 1) ones.push(c.id);
        else F.Economy.collectPending(st, c.id, now + 2000 + i);
      }
    }
    assert(ones.length >= count, "набрано 1-монеток: " + ones.length + " из " + count);
    for (var x = count; x < ones.length; x++) F.Economy.collectPending(st, ones[x], now + 9000 + x);
    return st;
  }

  test("M11-C В5.2: столкновение обычных монет — пример «a+b=c», MAX_PARTS=50 соблюдается (48+2 → 50, 49+2 отказ)", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = buildBigAndTwoState(48);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var big = st.pendingCoins.filter(function (c) { return c.amount === 48; })[0];
        var two = st.pendingCoins.filter(function (c) { return c.amount === 2; })[0];
        var totalBefore = F.Economy.pendingTotal(st);
        var balBefore = F.Economy.balance(st);
        var ledgerBefore = JSON.stringify(st.ledger);
        assert(F.App._debugPlaceCoin(big.id, 400, 400), "48-монетка размещена");
        assert(F.App._debugPlaceCoin(two.id, 400, 400), "2-монетка размещена");
        var step = F.App._debugStepCoins(0.05, 1);
        eq(step.merged, true, "столкновение слило 48+2");
        eq(st.pendingCoins.length, 1, "одна монетка после столкновения");
        eq(st.pendingCoins[0].amount, 50, "сумма 50");
        eq(st.pendingCoins[0].parts.length, 50, "ровно 50 частей");
        eq(F.Economy.pendingTotal(st), totalBefore, "сумма инвариантна");
        eq(F.Economy.balance(st), balBefore, "баланс не изменился");
        eq(JSON.stringify(st.ledger), ledgerBefore, "ledger не изменился");
        assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
        var f = tid(host, "coin-formula");
        assert(f, "пример при столкновении показан");
        assert(/^(48\+2|2\+48)=50$/.test(f.textContent), "пример честный: " + f.textContent);
        eq(f.getAttribute("data-c"), "50", "data-c=50");
        eq(f.getAttribute("data-formula-source"), "collision", "источник — столкновение");
        eq(window.getComputedStyle(f).pointerEvents, "none", "пример не ловит клики");
        F.App.destroy();
        removeHost(host);

        var host2 = makeHost();
        try {
          var st2 = buildBigAndTwoState(49);
          F.App.init({ root: host2, state: st2 });
          F.App.showScreen("sections");
          var big2 = st2.pendingCoins.filter(function (c) { return c.amount === 49; })[0];
          var two2 = st2.pendingCoins.filter(function (c) { return c.amount === 2; })[0];
          var total2 = F.Economy.pendingTotal(st2);
          assert(F.App._debugPlaceCoin(big2.id, 400, 400), "49 размещена");
          assert(F.App._debugPlaceCoin(two2.id, 400, 400), "2 размещена");
          var step2 = F.App._debugStepCoins(0.05, 1);
          eq(step2.merged, false, "49+2 (51 часть) не сливается");
          eq(st2.pendingCoins.length, 2, "обе монетки целы");
          eq(F.Economy.pendingTotal(st2), total2, "сумма инвариантна при отказе");
          assert(!tid(host2, "coin-formula"), "при отказе пример не показан");
          assert(F.Economy.verify(st2).ok, "verify после отказа: " + F.Economy.verify(st2).errors.join("; "));
        } finally {
          try { F.App.destroy(); } catch (e2) {}
          removeHost(host2);
        }
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5.2: серия столкновений обычных монет — переходы 1+1=2, 2+2=4 и суммы, пример не спамит (≤2)", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = buildOnesState(6);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var totalBefore = F.Economy.pendingTotal(st);
        var balBefore = F.Economy.balance(st);
        var ledgerBefore = JSON.stringify(st.ledger);
        eq(F.Economy.pendingTotal(st), 6, "шесть единичных монеток");
        function collideTwo(x, y) {
          var phys = F.App._debugCoinPhysics().coins;
          assert(phys.length >= 2, "есть две монетки для столкновения");
          assert(F.App._debugPlaceCoin(phys[0].coinId, x, y), "первая размещена");
          assert(F.App._debugPlaceCoin(phys[1].coinId, x, y), "вторая размещена");
          return F.App._debugStepCoins(0.05, 1);
        }
        // 1+1=2
        var s1 = collideTwo(400, 400);
        eq(s1.merged, true, "1+1 слились");
        var merged2 = st.pendingCoins.filter(function (c) { return c.amount === 2; })[0];
        assert(merged2 && merged2.parts.length === 2, "1+1 → 2 из двух частей");
        var f2 = tid(host, "coin-formula");
        assert(f2 && f2.textContent === "1+1=2", "пример «1+1=2»: " + (f2 && f2.textContent));
        // ещё 4 слияния: 2+1, 3+1, 4+1, 5+1 — за секунду строк не больше 2
        for (var round = 0; round < 4; round++) {
          var beforeCnt = st.pendingCoins.length;
          var sr = collideTwo(500, 400);
          eq(sr.merged, true, "слияние в раунде " + round);
          eq(st.pendingCoins.length, beforeCnt - 1, "монеток стало меньше");
        }
        var big = st.pendingCoins.filter(function (c) { return c.amount === 6; })[0];
        assert(big && big.parts.length === 6, "итог 1+1+1+1+1+1 = 6 из 6 частей");
        eq(F.Economy.pendingTotal(st), totalBefore, "сумма инвариантна: " + totalBefore);
        eq(F.Economy.balance(st), balBefore, "баланс не изменился");
        eq(JSON.stringify(st.ledger), ledgerBefore, "ledger не изменился");
        assert(F.Economy.verify(st).ok, "verify серии столкновений: " + F.Economy.verify(st).errors.join("; "));
        var fs = F.App._debugCoinFormula("state");
        assert(fs.count >= 1 && fs.count <= 2, "примеров при столкновениях не больше 2 за секунду: " + fs.count);
        for (var fi = 0; fi < fs.items.length; fi++) {
          eq(fs.items[fi].source, "collision", "строка от столкновения");
          assert(/^\d+\+\d+=\d+$/.test(fs.items[fi].text), "формат примера: " + fs.items[fi].text);
        }
        var texts = fs.items.map(function (it) { return it.text; });
        assert(texts.some(function (t) { return t === "5+1=6" || t === "1+5=6"; }), "последний пример 5+1=6: " + texts.join(","));
        F.App.destroy();
        removeHost(host);

        // 2+2=4: две пары 1+1, затем столкновение двух двоек
        var host2 = makeHost();
        try {
          var st2 = buildOnesState(4);
          F.App.init({ root: host2, state: st2 });
          F.App.showScreen("sections");
          function collidePairOf(amount, x, y) {
            var phys = F.App._debugCoinPhysics().coins;
            var byId = {};
            for (var ci = 0; ci < st2.pendingCoins.length; ci++) byId[st2.pendingCoins[ci].id] = st2.pendingCoins[ci].amount;
            var picks = phys.filter(function (c) { return byId[c.coinId] === amount; });
            assert(picks.length >= 2, "есть две монетки по " + amount + ": " + picks.length);
            F.App._debugPlaceCoin(picks[0].coinId, x, y);
            F.App._debugPlaceCoin(picks[1].coinId, x, y);
            return F.App._debugStepCoins(0.05, 1);
          }
          eq(collidePairOf(1, 250, 400).merged, true, "первая пара 1+1");
          eq(collidePairOf(1, 750, 400).merged, true, "вторая пара 1+1");
          var twos = st2.pendingCoins.filter(function (c) { return c.amount === 2; });
          eq(twos.length, 2, "две монетки по 2 (стало: " + st2.pendingCoins.map(function (c) { return c.amount + "/" + (c.parts ? c.parts.length : 1); }).join(",") + ")");
          eq(collidePairOf(2, 500, 600).merged, true, "2+2 слились");
          eq(st2.pendingCoins.length, 1, "одна монетка");
          eq(st2.pendingCoins[0].amount, 4, "2+2=4 по правилам Economy (сумма частей)");
          eq(st2.pendingCoins[0].parts.length, 4, "четыре части");
          assert(F.Economy.verify(st2).ok, "verify 2+2: " + F.Economy.verify(st2).errors.join("; "));
          var f4 = qa(host2, '[data-testid="coin-formula"]').map(function (n) { return n.textContent; });
          assert(f4.indexOf("2+2=4") !== -1, "пример «2+2=4» показан: " + f4.join(","));
        } finally {
          try { F.App.destroy(); } catch (e2) {}
          removeHost(host2);
        }
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5.2: столкновения кусочков дождя — сумма инвариантна, пример без спама, сбор результата и возврат остатка", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        var now = new Date(2026, 11, 31, 12, 0, 0, 0).getTime();
        F.Economy.applyDailyGift(st, now);
        F.Economy.balance(st);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var beforeState = JSON.stringify(st);
        F.App._debugCoinRain(50);
        F.App._debugCoinRain("finishDrop");
        var rs0 = F.App._debugCoinRain("state");
        eq(rs0.amount, 50, "дождь на 50");
        var startNodes = qa(host, '[data-testid="coin-rain-piece"]');
        var startCount = startNodes.length;
        assert(startCount >= 4, "достаточно кусочков: " + startCount);
        // прогоняем физику дождя: столкновения-слияния
        var rs1 = F.App._debugStepRain(0.05, 300);
        eq(rs1.active, true, "дождь ещё активен");
        assert(rs1.visible < startCount, "кусочки слились при столкновениях: " + startCount + " → " + rs1.visible);
        eq(rs1.remaining, 50, "несобранная сумма не изменилась");
        eq(rs1.collected, 0, "собрано 0");
        var nodes1 = qa(host, '[data-testid="coin-rain-piece"]');
        var sum1 = 0;
        for (var i = 0; i < nodes1.length; i++) {
          var nom1 = Number(nodes1[i].getAttribute("data-rain-nominal"));
          assert(nom1 >= 1, "номинал кусочка положительный");
          sum1 += nom1;
        }
        eq(sum1, 50, "сумма номиналов кусочков после столкновений = 50");
        var fs1 = F.App._debugCoinFormula("state");
        assert(fs1.count >= 1 && fs1.count <= 2, "примеры при столкновениях дождя не спамят: " + fs1.count);
        for (var fi = 0; fi < fs1.items.length; fi++) {
          assert(/^\d+\+\d+=\d+$/.test(fs1.items[fi].text), "формат примера дождя: " + fs1.items[fi].text);
          var parts = fs1.items[fi].text.split("=");
          var sumAB = fs1.items[fi].a + fs1.items[fi].b;
          eq(String(sumAB), parts[1], "пример честный: " + fs1.items[fi].text);
        }
        eq(JSON.stringify(st), beforeState, "экономика/ledger не тронуты столкновениями дождя");
        assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));

        // сбор кусочка-результата слияния (клик) — обычный сбор
        var pick = nodes1[0];
        var nom = Number(pick.getAttribute("data-rain-nominal"));
        pick.click();
        var rs2 = F.App._debugCoinRain("state");
        eq(rs2.collected, nom, "собранный результат слияния засчитан: " + nom);
        eq(rs2.remaining, 50 - nom, "остаток уменьшился на номинал");
        eq(tid(host, "sections-coins-num").textContent, String(nom), "счётчик показывает собранное");
        var nodes2 = qa(host, '[data-testid="coin-rain-piece"]');
        var sum2 = 0;
        for (var j = 0; j < nodes2.length; j++) sum2 += Number(nodes2[j].getAttribute("data-rain-nominal"));
        eq(sum2, rs2.remaining, "сумма оставшихся кусочков равна остатку возврата");
        // возврат несобранного после слияний
        var fin = F.App._debugCoinRain("timeout");
        eq(fin.active, false, "таймаут завершил игру");
        eq(fin.collected, nom, "прогресс сбора не потерян после слияний");
        eq(fin.remaining, 50 - nom, "возвращено ровно несобранное: " + fin.remaining);
        eq(tid(host, "sections-coins-num").textContent, "50", "счётчик вернулся к реальному балансу");
        eq(JSON.stringify(st), beforeState, "экономика не тронута после возврата");
        assert(F.Economy.verify(st).ok, "verify финал: " + F.Economy.verify(st).errors.join("; "));
        F.App._debugCoinFormula("expire");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5.2: дождь + обычная монетка — честное слияние через Economy, сумма wealth инвариантна, verify ok", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        var now = 1700000000000;
        rewardOnes(st, "a-01", now);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var balBefore = F.Economy.balance(st);
        var pendingBefore = F.Economy.pendingTotal(st);
        assert(pendingBefore >= 20, "pending на месте: " + pendingBefore);
        assert(balBefore > 0, "есть баланс для дождя: " + balBefore);
        var coin5 = st.pendingCoins.filter(function (c) { return c.amount === 5; })[0];
        assert(coin5, "pending-монетка 5 есть");
        // дождь на 10 (один кусочек) — без rain-rain столкновений
        F.App._debugCoinRain(10);
        F.App._debugCoinRain("finishDrop");
        var rs0 = F.App._debugCoinRain("state");
        eq(rs0.visible, 1, "один кусочек дождя 10");
        var counterBefore = tid(host, "sections-coins-num").textContent;
        assert(F.App._debugPlaceCoin(coin5.id, 400, 400), "pending-монетка 5 размещена");
        assert(F.App._debugPlaceRain(0, 400, 400), "кусочек дождя 10 размещён в точке контакта");
        var counted = 0;
        F.App._debugStepRain(0.001, 1);
        var rs1 = F.App._debugCoinRain("state");
        var balAfter = F.Economy.balance(st);
        var pendingAfter = F.Economy.pendingTotal(st);
        eq(balAfter, balBefore + 5, "pending-монетка 5 собрана в баланс через Economy");
        eq(pendingAfter, pendingBefore - 5, "pending уменьшился на 5");
        eq(balAfter + pendingAfter, balBefore + pendingBefore, "сумма wealth инвариантна: " + (balBefore + pendingBefore));
        eq(st.pendingCoins.length, 5, "pending-записей стало 5");
        eq(rs1.visible, 1, "кусочек дождя остался один");
        eq(rs1.amount, 15, "amount дождя вырос на 5: " + rs1.amount);
        eq(rs1.remaining, 15, "remaining дождя вырос на 5: " + rs1.remaining);
        eq(rs1.collected, 0, "collected не изменился");
        var piece = q(host, '[data-testid="coin-rain-piece"]');
        assert(piece && piece.getAttribute("data-rain-nominal") === "15" && piece.querySelector(".app-coin-face").textContent === "15", "кусочек дождя стал 15 в DOM");
        eq(tid(host, "sections-coins-num").textContent, counterBefore, "отображаемый счётчик не прыгнул");
        var f = tid(host, "coin-formula");
        assert(f && f.textContent === "5+10=15", "пример «5+10=15»: " + (f && f.textContent));
        eq(f.getAttribute("data-formula-source"), "collision", "пример от столкновения");
        assert(F.Economy.verify(st).ok, "verify после cross-слияния: " + F.Economy.verify(st).errors.join("; "));
        // возврат остатка дождя после cross-слияния
        var fin = F.App._debugCoinRain("timeout");
        eq(fin.active, false, "дождь завершён");
        eq(tid(host, "sections-coins-num").textContent, String(balAfter), "счётчик показывает реальный баланс");
        eq(F.Economy.balance(st), balAfter, "баланс не изменился таймаутом");
        eq(F.Economy.pendingTotal(st), pendingAfter, "pending не изменился таймаутом");
        assert(F.Economy.verify(st).ok, "verify финал: " + F.Economy.verify(st).errors.join("; "));
        F.App._debugCoinFormula("expire");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  // ======================= В5.3: короткодействующая гравитация =======================

  test("M11-C В5.3: гравитация короткодействующая — >3 радиусов ноль, на 1,5 радиусах есть, плавный спад к границе", function () {
    var C = F.App._debugGravityConstants();
    assert(C.G > 0 && C.G < 1e6, "G задана: " + C.G);
    assert(C.rangeMult >= 2 && C.rangeMult <= 3, "радиус действия 2–3 суммы радиусов: " + C.rangeMult);
    assert(C.maxAccel > 0 && C.maxAccel <= 60, "слабое ограничение ускорения: " + C.maxAccel);
    assert(C.damping > 0, "демпфирование задано: " + C.damping);
    assert(C.inertiaExp > 0, "инерция по массе задана: " + C.inertiaExp);
    var sumR = 48; // 1-монетки r=24
    var far = F.App._debugGravityPair({ x1: 0, y1: 0, r1: 24, m1: 1, x2: sumR * 3.2, y2: 0, r2: 24, m2: 1 });
    eq(far.active, false, "дальше 3 радиусов притяжения нет");
    eq(far.accelA, 0, "далеко ускорение A = 0");
    eq(far.accelB, 0, "далеко ускорение B = 0");
    var far3 = F.App._debugGravityPair({ x1: 0, y1: 0, r1: 24, m1: 1, x2: sumR * 3, y2: 0, r2: 24, m2: 1 });
    eq(far3.active, false, "ровно 3 радиуса (выше 2.4) — всё ещё ноль");
    var justOut = F.App._debugGravityPair({ x1: 0, y1: 0, r1: 24, m1: 1, x2: sumR * C.rangeMult + 0.5, y2: 0, r2: 24, m2: 1 });
    eq(justOut.active, false, "за внешней границей зоны — ноль");
    var mid = F.App._debugGravityPair({ x1: 0, y1: 0, r1: 24, m1: 1, x2: sumR * 1.5, y2: 0, r2: 24, m2: 1 });
    eq(mid.active, true, "на 1,5 радиусах зона активна");
    assert(mid.w > 0.4 && mid.w < 0.95, "плавный вес в середине зоны: " + mid.w);
    assert(mid.accelA > 3 && mid.accelA < C.maxAccel, "ускорение на 1,5 радиусах порядка единиц–десятков: " + mid.accelA);
    eq(mid.accelA, mid.accelB, "равные массы — равные ускорения");
    var contact = F.App._debugGravityPair({ x1: 0, y1: 0, r1: 24, m1: 1, x2: sumR, y2: 0, r2: 24, m2: 1 });
    assert(contact.accelA > mid.accelA, "у касания тянет сильнее, чем на 1,5 радиусах");
    var nearEdge = F.App._debugGravityPair({ x1: 0, y1: 0, r1: 24, m1: 1, x2: sumR * C.rangeMult - 1, y2: 0, r2: 24, m2: 1 });
    assert(nearEdge.active && nearEdge.w < 0.03, "у границы вес плавно стремится к нулю: " + nearEdge.w);
    assert(nearEdge.accelA < mid.accelA * 0.1, "у границы ускорение почти ноль");
  });

  test("M11-C В5.3: на ~1,5 радиусах монеты сближаются за разумное время и сливаются через Economy", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = buildOnesState(2);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        eq(st.pendingCoins.length, 2, "две 1-монетки");
        var a = st.pendingCoins[0].id, b = st.pendingCoins[1].id;
        var sumR = 48;
        assert(F.App._debugPlaceCoin(a, 500, 360, { noDrift: true }), "первая размещена");
        assert(F.App._debugPlaceCoin(b, 500 + sumR * 1.5, 360, { noDrift: true }), "вторая на 1,5 радиусах");
        var startDist = sumR * 1.5;
        var mergedAt = -1;
        for (var step = 1; step <= 100; step++) {
          var res = F.App._debugStepCoins(0.05, 1);
          if (res.merged) { mergedAt = step; break; }
        }
        assert(mergedAt > 0, "гравитация сблизила и слила монетки");
        var tSec = mergedAt * 0.05;
        assert(tSec >= 0.25 && tSec <= 2.6, "сближение с 1,5 радиусов заняло разумное время (~0,5–2 с): " + tSec.toFixed(2) + " с");
        eq(st.pendingCoins.length, 1, "две монетки стали одной");
        eq(st.pendingCoins[0].amount, 2, "1+1=2");
        eq(st.pendingCoins[0].parts.length, 2, "две части");
        eq(F.Economy.pendingTotal(st), 2, "сумма инвариантна");
        assert(F.Economy.verify(st).ok, "verify после слияния: " + F.Economy.verify(st).errors.join("; "));
        var f = tid(host, "coin-formula");
        assert(f && f.textContent === "1+1=2", "пример «1+1=2» при столкновении по гравитации: " + (f && f.textContent));
        assert(startDist > sumR, "старт вне касания");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5.3: масса/инерция — 10 тянет сильнее, у 1 ускорение больше, тяжёлая монета вялее", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        // чистая пара: 10 и 1 на 1,5 суммы радиусов
        var r10 = 50, r1 = 24;
        var d = (r10 + r1) * 1.5;
        var pair = F.App._debugGravityPair({ x1: 0, y1: 0, r1: r10, m1: 10, x2: d, y2: 0, r2: r1, m2: 1 });
        eq(pair.active, true, "пара 10+1 в зоне");
        assert(pair.accelB > pair.accelA, "у лёгкой 1 ускорение больше: " + pair.accelA + " vs " + pair.accelB);
        assert(pair.accelB > pair.accelA * 3, "10 тянет 1 заметно сильнее, чем 1 тянет 10: " + pair.accelB + " / " + pair.accelA);
        var heavyPair = F.App._debugGravityPair({ x1: 0, y1: 0, r1: r10, m1: 10, x2: (r10 + r10) * 1.5, y2: 0, r2: r10, m2: 10 });
        var lightPair = F.App._debugGravityPair({ x1: 0, y1: 0, r1: r1, m1: 1, x2: (r1 + r1) * 1.5, y2: 0, r2: r1, m2: 1 });
        assert(heavyPair.active && lightPair.active, "обе пары в зоне");
        assert(heavyPair.accelA > lightPair.accelA, "чем больше сумма, тем сильнее притяжение: 10+10 " + heavyPair.accelA + " > 1+1 " + lightPair.accelA);

        var st = baseState({});
        rewardOnes(st, "a-01", 1700000000000);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var ids = {};
        for (var i = 0; i < st.pendingCoins.length; i++) ids[st.pendingCoins[i].amount] = st.pendingCoins[i].id;
        var phys0 = F.App._debugCoinPhysics().coins;
        var c10init = phys0.filter(function (c) { return c.coinId === ids[10]; })[0];
        var c1init = phys0.filter(function (c) { return c.coinId === ids[1]; })[0];
        assert(c10init && c1init, "монетки 10 и 1 в физике");
        eq(c10init.nominal, 10, "номинал 10 у тяжёлой");
        var sp10 = Math.sqrt(c10init.vx * c10init.vx + c10init.vy * c10init.vy);
        var sp1 = Math.sqrt(c1init.vx * c1init.vx + c1init.vy * c1init.vy);
        assert(sp10 < sp1, "тяжёлая монетка дрейфует вялее лёгкой: v10=" + sp10.toFixed(1) + " < v1=" + sp1.toFixed(1));
        // изолируем пару 10 и 1: остальные — по углам далеко
        var corners = [[60, 120], [1220, 120], [60, 640], [1220, 640]];
        var ci = 0;
        for (var k = 0; k < st.pendingCoins.length; k++) {
          var id = st.pendingCoins[k].id;
          if (id === ids[10] || id === ids[1]) continue;
          var cp = corners[ci % corners.length];
          ci++;
          F.App._debugPlaceCoin(id, cp[0], cp[1], { noDrift: true });
        }
        F.App._debugPlaceCoin(ids[10], 400, 360, { noDrift: true });
        F.App._debugPlaceCoin(ids[1], 400 + d, 360, { noDrift: true });
        var rstep = F.App._debugStepCoins(0.05, 1);
        eq(rstep.merged, false, "на 1,5 радиусах касания ещё нет");
        var phys = F.App._debugCoinPhysics().coins;
        var c10 = phys.filter(function (c) { return c.coinId === ids[10]; })[0];
        var c1 = phys.filter(function (c) { return c.coinId === ids[1]; })[0];
        assert(c10 && c1, "обе монетки на месте");
        assert(c1.vx < 0, "лёгкая 1 тянется к 10 (влево): " + c1.vx);
        assert(c10.vx > 0, "тяжёлая 10 тянется к 1 слабо (вправо): " + c10.vx);
        assert(Math.abs(c1.vx) > Math.abs(c10.vx) * 2, "у лёгкой 1 скорость/ускорение от тяжёлой заметно больше: " + c1.vx + " vs " + c10.vx);
        assert(Math.abs(c1.vx) < 5 && Math.abs(c10.vx) < 5, "сила слабая (за 0,05 с Δv единицы px/с): " + c1.vx + "," + c10.vx);
        assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5.3: несмешиваемая пара не залипает — мягко расходится, импульс/энергия ограничены", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = buildBigAndTwoState(49);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var big = st.pendingCoins.filter(function (c) { return c.amount === 49; })[0];
        var two = st.pendingCoins.filter(function (c) { return c.amount === 2; })[0];
        var totalBefore = F.Economy.pendingTotal(st);
        assert(F.App._debugPlaceCoin(big.id, 400, 360, { noDrift: true }), "49 размещена");
        assert(F.App._debugPlaceCoin(two.id, 400, 360, { noDrift: true }), "2 поверх неё");
        var maxSpeed = 0;
        var maxMomentum = 0;
        for (var step = 0; step < 120; step++) {
          var res = F.App._debugStepCoins(0.05, 1);
          eq(res.merged, false, "49+2 (51 часть) не сливаются на шаге " + step);
          var phys = F.App._debugCoinPhysics().coins;
          var ca = phys.filter(function (c) { return c.coinId === big.id; })[0];
          var cb = phys.filter(function (c) { return c.coinId === two.id; })[0];
          assert(ca && cb, "обе монетки целы");
          var sa = Math.sqrt(ca.vx * ca.vx + ca.vy * ca.vy);
          var sb = Math.sqrt(cb.vx * cb.vx + cb.vy * cb.vy);
          if (sa > maxSpeed) maxSpeed = sa;
          if (sb > maxSpeed) maxSpeed = sb;
          var px = 49 * ca.vx + 2 * cb.vx;
          var py = 49 * ca.vy + 2 * cb.vy;
          var pm = Math.sqrt(px * px + py * py);
          if (pm > maxMomentum) maxMomentum = pm;
        }
        eq(st.pendingCoins.length, 2, "пара не слилась");
        eq(F.Economy.pendingTotal(st), totalBefore, "сумма инвариантна: " + totalBefore);
        assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
        assert(maxSpeed < 150, "скорости ограничены (нет саморазгона): " + maxSpeed.toFixed(1));
        assert(maxMomentum < 1, "суммарный импульс не разбегается (равные противоположные силы): " + maxMomentum.toFixed(4));
        var physEnd = F.App._debugCoinPhysics().coins;
        var ea = physEnd.filter(function (c) { return c.coinId === big.id; })[0];
        var eb = physEnd.filter(function (c) { return c.coinId === two.id; })[0];
        var dist = Math.hypot(ea.x - eb.x, ea.y - eb.y);
        var sumR = ea.r + eb.r;
        assert(dist >= sumR * 0.85 && dist <= sumR * 3, "пара мягко разошлась, а не слиплась в точку: dist=" + dist.toFixed(1) + ", sumR=" + sumR);
        eq(tid(host, "coin-formula"), null, "при отказе слияния примера нет");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5.3: зоны и карточка в приоритете над гравитацией; reduced motion — гравитации нет", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = buildOnesState(2);
        F.App.init({ root: host, state: st });
        openExercise(st, "n1-01");
        var card = q(host, ".fg-exercise");
        assert(card, "карточка задания есть");
        var cr = card.getBoundingClientRect();
        var ids = st.pendingCoins.map(function (c) { return c.id; });
        eq(ids.length, 2, "две 1-монетки (r=24, помещаются в полосы)");
        // ставим монетки прямо в центр карточки и рядом — гравитация/физика обязаны увести их в полосы
        F.App._debugPlaceCoin(ids[0], cr.left + cr.width / 2, cr.top + cr.height / 2, { noDrift: true });
        F.App._debugPlaceCoin(ids[1], cr.left + cr.width / 2 + 60, cr.top + cr.height / 2, { noDrift: true });
        for (var step = 0; step < 60; step++) F.App._debugStepCoins(0.05, 1);
        var vp = { w: window.innerWidth, h: window.innerHeight };
        var phys = F.App._debugCoinPhysics().coins;
        assert(phys.length >= 1, "монетки в физике (после сближения могли слиться): " + phys.length);
        for (var i = 0; i < phys.length; i++) {
          var c = phys[i];
          assert(c.x - c.r >= -1 && c.x + c.r <= vp.w + 1 && c.y - c.r >= -1 && c.y + c.r <= vp.h + 1, "монетка в экране: " + JSON.stringify({ x: c.x, y: c.y, r: c.r }));
          var nx = Math.max(cr.left, Math.min(c.x, cr.right));
          var ny = Math.max(cr.top, Math.min(c.y, cr.bottom));
          var dCard = Math.hypot(c.x - nx, c.y - ny);
          assert(dCard >= c.r - 1, "монетка не на карточке задания: d=" + dCard.toFixed(1) + " r=" + c.r);
        }
        assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
        F.App.destroy();
        removeHost(host);

        var hostR = makeHost();
        try {
          var stR = baseState({});
          stR.settings.reducedMotion = true;
          rewardOnes(stR, "a-01", 1700000000001);
          F.App.init({ root: hostR, state: stR });
          F.App.showScreen("sections");
          var nodes = qa(hostR, '[data-testid="pending-coin"]');
          assert(nodes.length >= 2, "монетки в reduced motion");
          var before = nodes.map(function (n) { return n.style.left + "|" + n.style.top; });
          var resR = F.App._debugStepCoins(0.05, 30);
          eq(resR.merged, false, "reduced motion: слияний нет");
          eq(F.App._debugCoinPhysics().active, false, "reduced motion: физика выключена");
          eq(F.App._debugCoinPhysics().coins.length, 0, "reduced motion: гравитации нет");
          var after = nodes.map(function (n) { return n.style.left + "|" + n.style.top; });
          eq(after.join(";"), before.join(";"), "reduced motion: позиции не изменились");
          assert(F.Economy.verify(stR).ok, "verify reduced: " + F.Economy.verify(stR).errors.join("; "));
        } finally {
          try { F.App.destroy(); } catch (eR) {}
          removeHost(hostR);
        }
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В5.3: гравитация действует и на кусочки дождя — сближение, слияние, сумма/прогресс целы", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        var now = new Date(2026, 11, 31, 12, 0, 0, 0).getTime();
        F.Economy.applyDailyGift(st, now);
        F.Economy.balance(st);
        F.App.init({ root: host, state: st });
        F.App.showScreen("sections");
        var beforeState = JSON.stringify(st);
        F.App._debugCoinRain(50);
        F.App._debugCoinRain("finishDrop");
        var rs0 = F.App._debugCoinRain("state");
        var pieces = qa(host, '[data-testid="coin-rain-piece"]');
        eq(pieces.length, rs0.visible, "кусочки дождя в DOM");
        // выбираем два кусочка по 5 (r=26) и изолируем остальные по углам
        var fives = [];
        for (var i = 0; i < pieces.length; i++) {
          if (pieces[i].getAttribute("data-rain-nominal") === "5") fives.push(Number(pieces[i].getAttribute("data-rain-index")));
        }
        assert(fives.length >= 2, "есть два кусочка по 5: " + fives.length);
        var idxA = fives[0], idxB = fives[1];
        var used = {};
        used[idxA] = true; used[idxB] = true;
        var corners = [[40, 110], [1240, 110], [40, 650], [1240, 650], [640, 90], [640, 660], [200, 660]];
        var ci = 0;
        for (var k = 0; k < pieces.length; k++) {
          var idx = Number(pieces[k].getAttribute("data-rain-index"));
          if (used[idx]) continue;
          var cp = corners[ci % corners.length];
          ci++;
          F.App._debugPlaceRain(idx, cp[0], cp[1], { noDrift: true });
        }
        var sumR = 26 + 26;
        var sep0 = sumR * 1.5;
        assert(F.App._debugPlaceRain(idxA, 500, 360, { noDrift: true }), "кусочек A размещён");
        assert(F.App._debugPlaceRain(idxB, 500 + sep0, 360, { noDrift: true }), "кусочек B на 1,5 радиусах");
        var mergedStep = -1;
        for (var step = 1; step <= 100; step++) {
          var rstep = F.App._debugStepRain(0.05, 1);
          if (rstep.merged) { mergedStep = step; break; }
        }
        assert(mergedStep > 0, "кусочки дождя сблизились гравитацией и слились");
        var tSec = mergedStep * 0.05;
        assert(tSec >= 0.25 && tSec <= 2.6, "слияние кусочков дождя за разумное время: " + tSec.toFixed(2) + " с");
        var rs = F.App._debugCoinRain("state");
        assert(rs.visible < rs0.visible, "видимых кусочков стало меньше: " + rs0.visible + " → " + rs.visible);
        eq(rs.remaining, 50, "несобранная сумма не изменилась");
        eq(rs.collected, 0, "собрано 0");
        var nodes = qa(host, '[data-testid="coin-rain-piece"]');
        var sum = 0;
        for (var n = 0; n < nodes.length; n++) sum += Number(nodes[n].getAttribute("data-rain-nominal"));
        eq(sum, 50, "сумма номиналов кусочков = 50");
        eq(JSON.stringify(st), beforeState, "экономика/ledger не тронуты гравитацией дождя");
        assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
        F.App._debugCoinRain("stop");
        F.App._debugCoinFormula("expire");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  // ======================= В6/В7/В8: картинки товаров, кормление, рост =======================

  function readLocalText(rel) {
    try {
      var x = new XMLHttpRequest();
      x.open("GET", rel, false);
      x.send(null);
      if (x.status === 200 || x.status === 0) return x.responseText || "";
    } catch (e) {}
    return "";
  }

  var V6_ITEM_KEYS = [
    "item/treat_carrots", "item/treat_seeds", "item/treat_fishfood", "item/treat_ringbread",
    "item/treat_apples", "item/treat_cheesecrust", "item/treat_bone", "item/treat_gingerbread",
    "item/decor_flags", "item/decor_meadow", "item/decor_stump", "item/decor_flowercart",
    "item/decor_balloons", "item/decor_sundial", "item/decor_fireflies", "item/decor_familyphoto", "item/decor_arch",
    "item/animal_bell", "item/animal_bow", "item/animal_blanket", "item/animal_hat", "item/animal_scarf",
    "item/animal_lunch", "item/animal_bedding", "item/animal_ball", "item/animal_brush",
    "item/animal_cookie", "item/animal_ribbon", "item/animal_raincoat"
  ];
  var V8_BABY_KEYS = [
    "baby/sheep_romashka", "baby/sheep_ram", "baby/goat", "baby/chick", "baby/hen", "baby/rooster",
    "baby/goldfish", "baby/carp", "baby/duck", "baby/goose", "baby/hamster", "baby/calf",
    "baby/cow_zorka", "baby/cow_nochka", "baby/pony", "baby/horse_raduga", "baby/rabbit"
  ];
  var V8_JUVENILE_KEYS = [
    "juvenile/sheep_romashka", "juvenile/sheep_ram", "juvenile/goat", "juvenile/chick", "juvenile/hen", "juvenile/rooster",
    "juvenile/goldfish", "juvenile/carp", "juvenile/duck", "juvenile/goose", "juvenile/hamster", "juvenile/calf",
    "juvenile/cow_zorka", "juvenile/cow_nochka", "juvenile/pony", "juvenile/horse_raduga", "juvenile/rabbit"
  ];
  var V10_PROP_KEYS = ["prop/sack", "prop/scoop", "prop/bucket", "prop/barn", "prop/basket", "pen/feeder", "pen/drinker"];
  var V61_KEYS = ["item/field_scarecrow"];
  var V6_V8_MOCK = {};
  ASSET_KEYS.concat(V6_ITEM_KEYS, V8_BABY_KEYS, V8_JUVENILE_KEYS, V10_PROP_KEYS, V61_KEYS).forEach(function (k) { V6_V8_MOCK[k] = TINY_PNG; });

  function richState() {
    var st = baseState({});
    var now = new Date(2026, 11, 31, 12, 0, 0, 0).getTime();
    F.Economy.applyDailyGift(st, now);
    ["a-01", "a-02", "a-03"].forEach(function (ex, i) {
      F.Economy.rewardExercise(st, {
        exerciseId: ex, section: "a", firstTry: true, isRepeat: false,
        now: now + 1 + i, pieces: [10, 5, 2, 1, 1, 1]
      });
      F.Economy.collectAllPending(st, now + 10 + i);
    });
    F.Economy.balance(st);
    st.completed = {};
    assert(F.Economy.verify(st).ok, "richState verify: " + F.Economy.verify(st).errors.join("; "));
    return st;
  }

  test("M11-C В6: картинки товаров магазина (treat/decor/animal_upgrade) — img вместо буквы, силуэт для закрытых, ассеты в index", function () {
    var idx = readLocalText("../index.html");
    assert(idx.length > 1000000, "index.html прочитан");
    V6_ITEM_KEYS.forEach(function (key) {
      assert(idx.indexOf('"' + key + '": "data:image/png;base64,') !== -1, "index: ассет " + key);
    });
    V8_BABY_KEYS.forEach(function (key) {
      assert(idx.indexOf('"' + key + '": "data:image/png;base64,') !== -1, "index: ассет " + key);
    });
    V8_JUVENILE_KEYS.forEach(function (key) {
      assert(idx.indexOf('"' + key + '": "data:image/png;base64,') !== -1, "index: ассет " + key);
    });
    V10_PROP_KEYS.forEach(function (key) {
      assert(idx.indexOf('"' + key + '": "data:image/png;base64,') !== -1, "index: ассет " + key);
    });
    V61_KEYS.forEach(function (key) {
      assert(idx.indexOf('"' + key + '": "data:image/png;base64,') !== -1, "index: ассет " + key);
    });
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = richState();
        F.App.init({ root: host, state: st });
        F.App.showScreen("shop", { category: "treat", from: "farm" });
        function cardThumb(id) {
          var card = tid(host, "shop-item-" + id);
          assert(card, "карточка " + id);
          return { card: card, img: q(card, "img.shop-thumb"), token: q(card, ".shop-token") };
        }
        var tc = cardThumb("treat_carrots");
        assert(tc.img && tc.img.getAttribute("data-sprite") === "item/treat_carrots", "лакомство: img item/treat_carrots");
        assert(!tc.token, "лакомство: буквы-заглушки нет");
        assert(!tc.img.classList.contains("is-silhouette"), "доступное лакомство — цветное");
        var tg = cardThumb("treat_gingerbread");
        assert(tg.img && tg.img.getAttribute("data-sprite") === "item/treat_gingerbread", "закрытое лакомство: img есть");
        assert(tg.img.classList.contains("is-silhouette"), "недоступное лакомство — силуэт сохранён");
        assert(!tg.token, "закрытое лакомство: без буквы");
        F.App.showScreen("shop", { category: "decor", from: "farm" });
        var df = cardThumb("decor_flags");
        assert(df.img && df.img.getAttribute("data-sprite") === "item/decor_flags" && !df.token, "декор: img item/decor_flags без буквы");
        F.App.showScreen("shop", { category: "animal_upgrade", from: "farm" });
        var ab = cardThumb("animal_bell");
        assert(ab.img && ab.img.getAttribute("data-sprite") === "item/animal_bell" && !ab.token, "для животных: img item/animal_bell");
        F.App.showScreen("shop", { category: "animal", from: "farm" });
        var chickCard = cardThumb("chick");
        assert(chickCard.img && chickCard.img.getAttribute("data-sprite") === "animal/chick", "животные: img animal/chick");
        eq(chickCard.img.getAttribute("data-stage"), "adult", "в магазине животное — взрослая картинка");
        var ramCard = cardThumb("sheep_ram");
        assert(ramCard.img && ramCard.img.getAttribute("data-sprite") === "pen/ram", "барашек: img pen/ram");
        assert(!ramCard.token, "барашек: без буквы");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В8 (уточнение): покупка stage=0 → Малыш, 3 кормления → Подросток (juvenile), 6 → Взрослый; сейв без записи care → взрослый", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = richState();
        var now = 1700000000000;
        F.App.init({ root: host, state: st });
        var balBefore = F.Economy.balance(st);
        var buy = F.App.buyItem("sheep_ram", now);
        eq(buy.ok, true, "покупка барашка");
        eq(F.Economy.ownedCount(st, "sheep_ram"), 1, "барашек куплен");
        eq(st.care.sheep_ram.stage, 0, "купленный барашек — стадия 0 (Малыш)");
        assert(!Object.prototype.hasOwnProperty.call(st.care.sheep_ram, "growth"), "поле growth убрано из контракта");
        var balAfterBuy = F.Economy.balance(st);
        eq(balAfterBuy, balBefore - 90, "списана цена 90");
        F.App.showScreen("album");
        var albumCard = tid(host, "album-animal-sheep_ram");
        assert(albumCard, "карточка в альбоме");
        eq(albumCard.getAttribute("data-stage"), "baby", "в альбоме стадия baby");
        var thumb = q(albumCard, ".album-thumb");
        assert(thumb && thumb.getAttribute("data-sprite") === "baby/sheep_ram" && thumb.getAttribute("data-stage") === "baby", "картинка детёныша в альбоме: " + (thumb && thumb.getAttribute("data-sprite")));
        assert(tid(host, "album-animal-stage-sheep_ram").textContent.indexOf("Малыш") !== -1, "подпись стадии Малыш");
        // 2 кормления — ещё Малыш
        var ledgerBeforeFeed = JSON.stringify(st.ledger);
        var coinsBeforeFeed = F.Economy.balance(st);
        for (var i = 1; i <= 2; i++) {
          var r = F.Care.feed(st, "sheep_ram", { eventId: "grow-" + i, now: now + i });
          eq(r.ok, true, "кормление " + i);
          eq(r.grew, false, "после " + i + " кормлений рост ещё не наступил");
          eq(r.stage, 0, "стадия 0 после " + i);
          eq(r.coinsAdded, 0, "монет за кормление нет");
        }
        eq(st.care.sheep_ram.feedings, 2, "2 кормления");
        // 3-е кормление — рубеж: Подросток
        var r3 = F.Care.feed(st, "sheep_ram", { eventId: "grow-3", now: now + 3 });
        eq(r3.ok, true, "3-е кормление");
        eq(r3.grew, true, "на 3-м кормлении подросла");
        eq(r3.stageUp, 1, "stageUp=1");
        eq(r3.stage, 1, "стадия 1");
        eq(st.care.sheep_ram.stage, 1, "в state stage=1");
        F.App.showScreen("album");
        var albumCardT = tid(host, "album-animal-sheep_ram");
        eq(albumCardT.getAttribute("data-stage"), "juvenile", "в альбоме стадия juvenile");
        var thumbT = q(albumCardT, ".album-thumb");
        assert(thumbT && thumbT.getAttribute("data-sprite") === "juvenile/sheep_ram", "картинка подростка juvenile/sheep_ram");
        assert(tid(host, "album-animal-stage-sheep_ram").textContent.indexOf("Подросток") !== -1, "подпись стадии Подросток");
        // ещё 3 кормления — Взрослый (итого 6)
        for (var j = 4; j <= 5; j++) {
          var rr = F.Care.feed(st, "sheep_ram", { eventId: "grow-" + j, now: now + j });
          eq(rr.grew, false, "на " + j + "-м рост не наступил");
        }
        var r6 = F.Care.feed(st, "sheep_ram", { eventId: "grow-6", now: now + 6 });
        eq(r6.grew, true, "на 6-м кормлении выросла");
        eq(r6.stage, 2, "стадия 2");
        eq(r6.coinsAdded, 0, "бонусных монет нет");
        eq(F.Economy.balance(st), coinsBeforeFeed, "экономика не изменилась кормлениями");
        eq(JSON.stringify(st.ledger), ledgerBeforeFeed, "ledger не изменился кормлениями");
        assert(F.Economy.verify(st).ok, "verify после роста: " + F.Economy.verify(st).errors.join("; "));
        F.App.showScreen("album");
        var albumCard2 = tid(host, "album-animal-sheep_ram");
        eq(albumCard2.getAttribute("data-stage"), "adult", "в альбоме стадия adult");
        var thumb2 = q(albumCard2, ".album-thumb");
        assert(thumb2 && thumb2.getAttribute("data-sprite") === "pen/ram", "картинка сменилась на взрослую pen/ram");
        assert(tid(host, "album-animal-stage-sheep_ram").textContent.indexOf("Взрослый") !== -1, "подпись взрослой стадии");
        F.App.destroy();
        removeHost(host);

        // миграция: старый сейв без записи care (владелец куплен до ухода) = взрослый
        var oldState = richState();
        oldState.owned.sheep_ram = 1;
        delete oldState.care;
        var host2 = makeHost();
        try {
          F.App.init({ root: host2, state: oldState });
          F.App.showScreen("album");
          var amc = tid(host2, "album-animal-sheep_ram");
          eq(amc.getAttribute("data-stage"), "adult", "старый сейв показывает взрослого");
          assert(q(amc, ".album-thumb").getAttribute("data-sprite") === "pen/ram", "старый сейв: взрослая картинка");
        } finally {
          try { F.App.destroy(); } catch (e2) {}
          removeHost(host2);
        }
        // запись без поля stage после sanitize/import не ломает сейв
        var recNoStage = richState();
        recNoStage.owned.sheep_ram = 1;
        recNoStage.care = { sheep_ram: { feedings: 2, cards: 0, accessory: null, lastFedAt: 0 } };
        var san = F.Storage.sanitize(recNoStage);
        eq(san.care.sheep_ram.feedings, 2, "sanitize старого сейва: feedings на месте");
        assert(!Object.prototype.hasOwnProperty.call(san.care.sheep_ram, "growth"), "growth полностью удалён после sanitize");
        assert(F.Care.stageName(1) === "Подросток", "имя стадии 1");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В7: кормление — еда у морды, жевание 3 цикла, сытый питомец; reduced motion без анимаций", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = richState();
        st.care = { sheep_romashka: { feedings: 6, stage: 2, cards: 2, accessory: null, lastFedAt: 0 } };
        F.App.init({ root: host, state: st });
        F.App.showScreen("pen");
        F.App.openCare("pen");
        var stageEl = tid(host, "care-pet-stage");
        assert(stageEl, "сцена питомца в панели кормления");
        var petImg = tid(host, "care-pet-sprite");
        assert(petImg, "спрайт питомца в панели");
        eq(petImg.getAttribute("data-stage"), "adult", "взрослая овечка (стадия движка 2)");
        var feedBefore = F.Care.getAnimal(st, "sheep_romashka").feedings;
        click(tid(host, "care-feed-quick"), "Покормить");
        eq(F.Care.getAnimal(st, "sheep_romashka").feedings, feedBefore + 1, "кормление засчитано");
        var eat = F.App._debugCareEating();
        eq(eat.active, true, "анимация еды активна");
        eq(eat.phase, "chew", "фаза жевания");
        eq(eat.hasFood, true, "спрайт еды у морды");
        assert(eat.stageClass.indexOf("is-eating") !== -1, "класс is-eating: " + eat.stageClass);
        eq(eat.eatingAttr, "true", "data-eating=true");
        stageEl = tid(host, "care-pet-stage");
        petImg = tid(host, "care-pet-sprite");
        var foodNode = q(stageEl, ".care-food-sprite");
        assert(foodNode && foodNode.getAttribute("data-food"), "еда — спрайт из банка: " + (foodNode && foodNode.getAttribute("data-food")));
        var csSprite = window.getComputedStyle(petImg);
        eq(csSprite.animationName, "care-chew", "CSS-жевание на спрайте");
        eq(parseFloat(csSprite.animationDuration).toFixed(1), "0.4", "цикл жевания 0.4 с");
        eq(csSprite.animationIterationCount, "3", "2–3 цикла жевания");
        eq(window.getComputedStyle(foodNode).animationName, "care-food-bite", "еда исчезает по CSS");
        var fin = F.App._debugFinishEating();
        eq(fin.phase, "done", "завершение еды");
        eq(fin.hasFood, false, "еда исчезла");
        assert(fin.stageClass.indexOf("is-happy") !== -1 && fin.stageClass.indexOf("is-fed") !== -1, "сытый довольный питомец: " + fin.stageClass);
        eq(fin.fedAttr, "true", "data-fed=true");
        eq(st.coins, F.Economy.balance(st), "кормление не меняет экономику");
        assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
        F.App.closeCare(false);
        F.App.destroy();
        removeHost(host);

        // reduced motion: без анимаций, только смена состояния
        var stR = richState();
        stR.settings.reducedMotion = true;
        var hostR = makeHost();
        try {
          F.App.init({ root: hostR, state: stR });
          F.App.showScreen("pen");
          F.App.openCare("pen");
          var stageR = tid(hostR, "care-pet-stage");
          click(tid(hostR, "care-feed-quick"), "Покормить (reduced)");
          var eatR = F.App._debugCareEating();
          eq(eatR.active, false, "reduced motion: таймеров/анимации еды нет");
          eq(eatR.phase, "fed", "reduced motion: сразу сытое состояние");
          eq(eatR.hasFood, false, "reduced motion: еда не показывается");
          assert(eatR.stageClass.indexOf("is-fed") !== -1 && eatR.stageClass.indexOf("is-happy") !== -1, "reduced motion: классы сытого состояния: " + eatR.stageClass);
          var imgR = tid(hostR, "care-pet-sprite");
          eq(window.getComputedStyle(imgR).animationName, "none", "reduced motion: без анимаций");
          assert(stageR, "сцена на месте");
          F.App.closeCare(false);
        } finally {
          try { F.App.destroy(); } catch (eR) {}
          removeHost(hostR);
        }
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В8: момент роста в панели ухода — «вырос!», вспышка/звёздочки, картинка детёныша меняется на взрослую", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = richState();
        st.care = { sheep_romashka: { feedings: 4, stage: 1, cards: 1, accessory: null, lastFedAt: 0 } };
        F.App.init({ root: host, state: st });
        F.App.showScreen("pen");
        F.App.openCare("pen");
        var babyImg = tid(host, "care-pet-sprite");
        eq(babyImg.getAttribute("data-stage"), "juvenile", "на стадии 1 — подросток");
        eq(babyImg.getAttribute("data-char"), "juvenile/sheep_romashka", "картинка подростка juvenile/sheep_romashka");
        var coinsBefore = F.Economy.balance(st);
        var ledgerBefore = JSON.stringify(st.ledger);
        click(tid(host, "care-feed-quick"), "Покормить (5-е)");
        eq(st.care.sheep_romashka.feedings, 5, "5 кормлений");
        eq(st.care.sheep_romashka.stage, 1, "на 5-м кормлении стадия ещё 1");
        eq(tid(host, "care-pet-sprite").getAttribute("data-stage"), "juvenile", "спрайт ещё подростковый");
        F.App._debugFinishEating();
        click(tid(host, "care-feed-quick"), "Покормить (6-е)");
        eq(st.care.sheep_romashka.feedings, 6, "6 кормлений");
        eq(st.care.sheep_romashka.stage, 2, "выросла до взрослой стадии");
        var okBtn = tid(host, "hero-scene-milestone");
        if (okBtn) click(tid(host, "hero-scene-ok"), "Закрыть сцену рубежа");
        var growBanner = tid(host, "care-grew");
        assert(growBanner, "строчка события роста показана");
        assert(/выросла!/.test(growBanner.textContent) && /Ромашка/.test(growBanner.textContent), "текст «Ромашка выросла!»: " + growBanner.textContent);
        assert(q(growBanner, ".care-grow-stars"), "звёздочки события роста");
        var adultImg = tid(host, "care-pet-sprite");
        eq(adultImg.getAttribute("data-stage"), "adult", "после роста — взрослая картинка");
        eq(adultImg.getAttribute("data-char"), "pen/romashka", "картинка сменилась на pen/romashka");
        eq(F.Economy.balance(st), coinsBefore, "рост не даёт и не тратит монет");
        eq(JSON.stringify(st.ledger), ledgerBefore, "ledger не изменился");
        assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
        F.App._debugFinishEating();
        F.App.closeCare(false);
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  // ======================= В9: кормление-«дразнилка» =======================

  function teasePenState() {
    var st = richState();
    st.owned.treat_carrots = 1;
    return st;
  }

  function feedingsTotal(st, ids) {
    var sum = 0;
    for (var i = 0; i < ids.length; i++) {
      try { sum += F.Care.getAnimal(st, ids[i]).feedings; } catch (e) {}
    }
    return sum;
  }

  function stepUntilEaten(app, maxSteps) {
    var t = 0;
    for (var i = 0; i < maxSteps; i++) {
      var s = app._debugStepTease(0.1);
      t += 0.1;
      if (!s) return { t: t, state: null };
      var f = s.foods[0];
      if (!f) return { t: t, state: s, done: true };
      if (f.consumed || f.state === "gone") return { t: t, state: s, done: true };
    }
    return { t: t, state: app._debugTeaseState(), done: false };
  }

  test("M11-C В9: полка лакомств в загоне — img, тап взводит, тап по зоне кладёт порцию; не подходящее лакомство не показывается", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = teasePenState();
        st.owned.treat_fishfood = 1; // рыбий корм овечке не подходит
        F.App.init({ root: host, state: st });
        F.App.showScreen("pen");
        var shelf = tid(host, "tease-shelf");
        assert(shelf, "полка лакомств есть в загоне");
        var btn = tid(host, "tease-treat-treat_carrots");
        assert(btn, "морковка на полке");
        var img = q(btn, "img");
        assert(img && img.getAttribute("data-sprite") === "item/treat_carrots", "картинка item/treat_carrots");
        assert(!tid(host, "tease-treat-treat_fishfood"), "рыбий корм не показан овцам");
        // тап взводит, повторный тап снимает
        btn.click();
        assert(btn.classList.contains("is-armed"), "тап взвёл лакомство");
        var hintEl = tid(host, "tease-hint");
        assert(/Тапни по зоне/.test(hintEl.textContent), "подсказка про тап: " + hintEl.textContent);
        btn.click();
        assert(!btn.classList.contains("is-armed"), "повторный тап снял");
        // взвели и тапнули по canvas — порция легла
        btn.click();
        var canvas = tid(host, "pen-canvas");
        var r = rect(canvas);
        canvas.dispatchEvent(pev("pointerup", r.left + r.width * 0.75, r.top + r.height * 0.55));
        var ts = F.App._debugTeaseState();
        assert(ts && ts.foods.length === 1, "тап по зоне положил порцию");
        var f = ts.foods[0];
        eq(f.itemId, "treat_carrots", "это морковка");
        assert(f.walkers.length >= 1, "ближайшее животное заметило еду");
        eq(f.walkers[0].phase, "walk", "фаза — походка");
        assert(!btn.classList.contains("is-armed"), "после постановки лакомство снято с взвода");
      } finally {
        try { F.App._view && F.App._view.clearTease(); } catch (eC) {}
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В9: drag морковки в дальнюю точку — животное идёт 3–6 с, доходит, жуёт; кормление засчитано ровно один раз", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = teasePenState();
        F.App.init({ root: host, state: st });
        F.App.showScreen("pen");
        var btn = tid(host, "tease-treat-treat_carrots");
        var canvas = tid(host, "pen-canvas");
        var r = rect(canvas);
        var br = rect(btn);
        var a = { x: br.left + br.width / 2, y: br.top + br.height / 2 };
        var bx = r.left + r.width * 0.82, by = r.top + r.height * 0.78;
        btn.dispatchEvent(pev("pointerdown", a.x, a.y));
        window.dispatchEvent(pev("pointermove", a.x + 3, a.y));
        assert(!tid(host, "tease-shelf").querySelector(".tease-treat.is-armed"), "до порога — не drag и не взвод");
        window.dispatchEvent(pev("pointermove", bx, by));
        assert(document.querySelector(".tease-ghost"), "призрак лакомства следует за пальцем");
        assert(canvas.closest(".farm-scene").classList.contains("is-tease-over"), "зона подсвечена под пальцем");
        window.dispatchEvent(pev("pointerup", bx, by));
        var ts = F.App._debugTeaseState();
        assert(ts && ts.foods.length === 1, "после drop порция в зоне");
        var f = ts.foods[0];
        assert(f.inside, "порция внутри луга");
        assert(f.walkers.length >= 1, "животное пошло к еде");
        var before = feedingsTotal(st, ["sheep_romashka", "sheep_ram", "goat"]);
        var res = stepUntilEaten(F.App, 90);
        assert(res.done, "дошёл и съел за отведённое время");
        assert(res.t >= 2.5 && res.t <= 6.2, "походка через зону ~3–6 с, получилось " + res.t.toFixed(1));
        var after = feedingsTotal(st, ["sheep_romashka", "sheep_ram", "goat"]);
        eq(after, before + 1, "кормление засчитано ровно один раз");
        eq(F.Care.getAnimal(st, "sheep_romashka").feedings, F.Care.getAnimal(st, "sheep_romashka").feedings, "после еды кормление учтено");
        assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
        var last = F.App._teaseLast;
        assert(last && last.res && last.res.ok, "колбэк съедания прошёл");
        eq(last.ev.treatItemId, "treat_carrots", "лакомство в событии");
        eq(last.ev.animalItemId, "sheep_romashka", "съела ближайшая овечка");
      } finally {
        try { F.App._view && F.App._view.clearTease(); } catch (eC) {}
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В9: одна порция — съедает один, второй уходит ни с чем; экономика цела", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = teasePenState();
        st.owned.sheep_ram = 1;
        st.owned.goat = 1;
        F.App.init({ root: host, state: st });
        F.App.showScreen("pen");
        var ids = ["sheep_romashka", "sheep_ram", "goat"];
        var before = feedingsTotal(st, ids);
        var place = F.App._debugPlaceTease(0.72, 0.46, "treat_carrots");
        assert(place && place.ok, "порция положена");
        var ts = F.App._debugTeaseState();
        eq(ts.foods[0].walkers.length, 3, "за морковкой идут все трое (не больше 3)");
        var res = stepUntilEaten(F.App, 120);
        assert(res.done, "первый дошёл и съел");
        var after = feedingsTotal(st, ids);
        eq(after, before + 1, "ровно одно кормление на одну порцию");
        // остальные — уходят ни с чем (фаза leave), потом освобождаются
        var leftPhases = [];
        for (var i = 0; i < 120; i++) {
          var s = F.App._debugStepTease(0.1);
          var f = s.foods[0];
          if (!f) break;
          f.walkers.forEach(function (w) { if (w.phase === "leave") leftPhases.push(w.instanceId); });
        }
        assert(leftPhases.length >= 1, "второй ушёл ни с чем");
        var fin = F.App._debugTeaseState();
        eq(fin.foods.length, 0, "порция исчезла после съедания");
        assert(F.Economy.verify(st).ok, "verify: " + F.Economy.verify(st).errors.join("; "));
        eq(feedingsTotal(st, ids), before + 1, "повторно не накормилось");
      } finally {
        try { F.App._view && F.App._view.clearTease(); } catch (eC) {}
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В9: лакомство прямо на животном — съедает сразу, без походки", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = teasePenState();
        F.App.init({ root: host, state: st });
        F.App.showScreen("pen");
        var before = F.Care.getAnimal(st, "sheep_romashka").feedings;
        var place = F.App._debugPlaceTease(0.5, 0.6, "treat_carrots", { animalInstanceId: "sheep_romashka#1" });
        assert(place && place.ok && place.immediate, "положено прямо на овечку");
        var ts = F.App._debugTeaseState();
        var f = ts.foods[0];
        eq(f.state, "eating", "жевание началось сразу");
        eq(f.fast, true, "быстрый путь");
        eq(f.walkers[0].phase, "eating", "без походки");
        for (var i = 0; i < 12; i++) F.App._debugStepTease(0.1);
        eq(F.Care.getAnimal(st, "sheep_romashka").feedings, before + 1, "накормлено сразу");
        assert(F.Economy.verify(st).ok, "verify ok");
      } finally {
        try { F.App._view && F.App._view.clearTease(); } catch (eC) {}
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В9: границы — drop за лугом клампится внутрь, животное не выходит за roam", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = teasePenState();
        F.App.init({ root: host, state: st });
        F.App.showScreen("pen");
        var place = F.App._debugPlaceTease(0.98, 0.03, "treat_carrots");
        assert(place && place.ok, "порция принята");
        var ts = F.App._debugTeaseState();
        assert(ts.foods[0].inside, "порция клампнута внутрь луга");
        var out = 0;
        for (var i = 0; i < 90; i++) {
          var s = F.App._debugStepTease(0.1);
          if (!s.foods.length) break;
          s.foods[0].walkers.forEach(function (w) { if (w.phase === "walk" && !w.inside) out++; });
        }
        eq(out, 0, "ни одного шага за пределы зоны");
      } finally {
        try { F.App._view && F.App._view.clearTease(); } catch (eC) {}
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В9: препятствие — кормушка на пути, курица обходит её и доходит", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = teasePenState();
        st.owned.treat_seeds = 1;
        st.owned.hen = 1;
        st.owned.coop_feeder = 1;
        st.placement = st.placement || {};
        st.placement.coop = { "hen#1": { itemId: "hen", x: 0.10, y: 0.86, slotId: null } };
        F.App.init({ root: host, state: st });
        F.App.showScreen("zone", { zoneId: "coop" });
        var place = F.App._debugPlaceTease(0.50, 0.86, "treat_seeds");
        assert(place && place.ok, "порция в курятнике");
        var ts = F.App._debugTeaseState();
        var feedObs = null;
        ts.obstacles.forEach(function (o) { if (Math.abs(o.x - 0.22) < 0.02 && Math.abs(o.y - 0.78) < 0.02) feedObs = o; });
        assert(feedObs, "кормушка — препятствие на пути");
        var minD = Infinity;
        var done = false;
        for (var i = 0; i < 120; i++) {
          var s = F.App._debugStepTease(0.1);
          var f = s.foods[0];
          if (!f) { done = true; break; }
          f.walkers.forEach(function (w) {
            if (w.x == null) return;
            var d = Math.sqrt((w.x - 0.22) * (w.x - 0.22) + (w.y - 0.78) * (w.y - 0.78));
            if (d < minD) minD = d;
          });
        }
        assert(done, "дошла до корма");
        assert(minD > 0.085, "не прошла сквозь кормушку, мин. дистанция " + minD.toFixed(3));
        eq(F.Care.getAnimal(st, "hen").feedings, 1, "курица покормлена");
      } finally {
        try { F.App._view && F.App._view.clearTease(); } catch (eC) {}
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В9: reduced motion — без походки: оказывается у еды, короткое жевание, кормление один раз", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = teasePenState();
        st.settings.reducedMotion = true;
        F.App.init({ root: host, state: st });
        F.App.showScreen("pen");
        var before = F.Care.getAnimal(st, "sheep_romashka").feedings;
        var place = F.App._debugPlaceTease(0.16, 0.70, "treat_carrots");
        assert(place && place.ok && place.reduced, "reduced: порция принята без походки");
        var ts = F.App._debugTeaseState();
        var f = ts.foods[0];
        eq(f.state, "eating", "сразу жует");
        eq(f.walkers[0].phase, "eating", "фазы walk нет");
        var w = f.walkers[0];
        assert(Math.abs(w.x - f.x) < 0.02 && Math.abs(w.y - f.y) < 0.02, "оказалось у еды без пути");
        var fin = F.App._debugFinishTease();
        eq(fin.foods.length, 0, "порция съедена");
        eq(F.Care.getAnimal(st, "sheep_romashka").feedings, before + 1, "кормление засчитано");
        assert(F.Economy.verify(st).ok, "verify ok");
      } finally {
        try { F.App._view && F.App._view.clearTease(); } catch (eC) {}
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В9: лимит порций — третья отказана; clearTease освобождает животных", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = teasePenState();
        F.App.init({ root: host, state: st });
        F.App.showScreen("pen");
        var p1 = F.App._debugPlaceTease(0.20, 0.70, "treat_carrots");
        var p2 = F.App._debugPlaceTease(0.66, 0.46, "treat_carrots");
        assert(p1 && p1.ok && p2 && p2.ok, "две порции положены");
        var p3 = F.App._debugPlaceTease(0.5, 0.5, "treat_carrots");
        eq(p3.ok, false, "третья отказана");
        eq(p3.reason, "limit", "причина — лимит");
        var ts = F.App._debugTeaseState();
        eq(ts.foods.length, 2, "две активные порции");
        F.App._view.clearTease();
        var ts2 = F.App._debugTeaseState();
        eq(ts2.foods.length, 0, "после очистки порций нет");
        var p4 = F.App._debugPlaceTease(0.3, 0.66, "treat_carrots");
        assert(p4 && p4.ok, "после очистки можно снова");
        F.App._view.clearTease();
        assert(F.Economy.verify(st).ok, "verify ok");
      } finally {
        try { F.App._view && F.App._view.clearTease(); } catch (eC) {}
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });
  // ======================= В10: мини-игры ухода со спрайтами =======================

  test("M11-C В10: «Принести корм» — амбар и три мешка-sprite, тап по мешку двигает шаг, животное в сцене, эмодзи нет", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = richState();
        F.App.init({ root: host, state: st });
        F.App.showScreen("pen");
        F.App.openCare("pen");
        click(tid(host, "care-mech-bring_feed"), "Принести корм");
        var box = tid(host, "care-mini");
        assert(box, "мини-игра открыта");
        var barn = tid(host, "mini-barn");
        assert(barn && barn.tagName === "IMG" && barn.getAttribute("data-sprite") === "prop/barn", "амбар — спрайт prop/barn");
        for (var s = 0; s < 3; s++) {
          var sackBtn = tid(host, "mini-sack-" + s);
          assert(sackBtn, "кнопка мешка " + s);
          var sackImg = sackBtn.querySelector('img[data-sprite="prop/sack"]');
          assert(sackImg, "мешок " + s + " — картинка, не кружок");
        }
        var animal = tid(host, "mini-animal");
        assert(animal, "животное в сцене мини-игры");
        assert(["baby", "juvenile", "adult"].indexOf(animal.getAttribute("data-stage")) !== -1, "data-stage стадии: " + animal.getAttribute("data-stage"));
        assert(animal.classList.contains("is-watching"), "животное следит за кормом");
        var animalImg = tid(host, "mini-animal-img");
        assert(animalImg && animalImg.tagName === "IMG", "спрайт животного в сцене");
        assert(box.textContent.indexOf("🥕") === -1 && box.textContent.indexOf("⚪") === -1, "эмодзи-площадок в мини-игре нет");
        assert(box.querySelectorAll("img").length >= 6, "в сцене минимум 6 спрайтов");
        // тап по мешку — шаг двигается без «Дальше»
        click(tid(host, "mini-sack-1"), "Мешок: Овощи");
        var ms = F.App._debugMiniState();
        eq(ms.sack, 1, "выбран мешок 1");
        eq(ms.step, 1, "шаг сдвинут тапом по мешку");
        assert(!tid(host, "mini-sack-row"), "ряд мешков исчез после выбора");
        var carried = tid(host, "mini-carried-sack");
        assert(carried && carried.tagName === "IMG" && carried.classList.contains("is-carrying"), "мешок несут к кормушке");
        // досматриваем шаги до анимации еды
        var guard = 0;
        while (guard++ < 4) {
          var msNow = F.App._debugMiniState();
          if (msNow.eating) break;
          click(tid(host, "care-step-tap"), "Дальше " + guard);
        }
        var ms2 = F.App._debugMiniState();
        eq(ms2.eating, true, "после последнего шага — еда в сцене");
        assert(tid(host, "mini-animal").classList.contains("is-eating"), "животное жуёт в сцене");
        assert(tid(host, "mini-animal-food"), "еда у морды в мини-сцене");
        var feedBefore = F.Care.getAnimal(st, "sheep_romashka").feedings;
        F.App._debugFinishMiniEat();
        eq(F.Care.getAnimal(st, "sheep_romashka").feedings, feedBefore + 1, "кормление засчитано после жевания");
        assert(!tid(host, "care-mini"), "мини-игра закрыта");
        assert(F.Economy.verify(st).ok, "verify ok");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В10: зерно — кормушка и совок-sprite, горка растёт зернами, пересып просыпается вбок, «убрать лишку» заметает", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = richState();
        st.owned.chick = 1;
        F.App.init({ root: host, state: st });
        F.App.showScreen("zone", { zoneId: "coop" });
        click(tid(host, "zone-feed-btn"), "Покормить в курятнике");
        click(tid(host, "care-mech-mini_pour_grain"), "Насыпь зерно");
        var trough = tid(host, "mini-trough");
        assert(trough && trough.tagName === "IMG" && trough.getAttribute("data-sprite") === "pen/feeder", "кормушка — спрайт pen/feeder");
        var scoop = tid(host, "mini-scoop");
        assert(scoop && scoop.tagName === "IMG" && scoop.getAttribute("data-sprite") === "prop/scoop", "совок — спрайт prop/scoop");
        click(tid(host, "care-grain-tap"), "Зерно 1");
        var pile = tid(host, "care-grain-pile");
        var grainImgs = pile.querySelectorAll('img[data-sprite="item/grain"]');
        eq(grainImgs.length, 1, "горка — зерно-спрайт, не серый кружок");
        assert(grainImgs[0].classList.contains("is-flying"), "последнее зерно летит в кормушку");
        var ms = F.App._debugMiniState();
        for (var g = 1; g < ms.target; g++) click(tid(host, "care-grain-tap"), "Зерно " + (g + 1));
        ms = F.App._debugMiniState();
        eq(ms.taps, ms.target, "насыпано до риски");
        assert(tid(host, "care-grain-done"), "появилась кнопка «В кормушку»");
        click(tid(host, "care-grain-tap"), "Пересып");
        assert(tid(host, "care-grain-remove"), "пересып: есть «Убрать лишку»");
        var spilled = tid(host, "care-grain-pile").querySelectorAll("img.is-spilled");
        assert(spilled.length >= 1, "лишнее зерно просыпалось вбок (is-spilled)");
        click(tid(host, "care-grain-remove"), "Убрать лишку");
        assert(tid(host, "mini-scoop").classList.contains("is-sweeping"), "совок заметает лишку");
        click(tid(host, "care-grain-done"), "В кормушку");
        eq(F.App._debugMiniState().eating, true, "цыплёнок жуёт в сцене");
        var feedBefore = F.Care.getAnimal(st, "chick").feedings;
        F.App._debugFinishMiniEat();
        eq(F.Care.getAnimal(st, "chick").feedings, feedBefore + 1, "кормление засчитано");
        assert(F.Economy.verify(st).ok, "verify ok");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В10: вода и морковка — ведро/поилка/грядка/корзинка спрайтами; уровень растёт; морковка из грядки в корзинку", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = richState();
        st.owned.rabbit = 1;
        F.App.init({ root: host, state: st });
        // вода
        F.App.showScreen("zone", { zoneId: "garden" });
        click(tid(host, "zone-feed-btn"), "Покормить в саду");
        click(tid(host, "care-mech-mini_fetch_water"), "Набери воды");
        var bucket = tid(host, "mini-bucket");
        assert(bucket && bucket.tagName === "IMG" && bucket.getAttribute("data-sprite") === "prop/bucket", "ведро — спрайт prop/bucket");
        var drinker = tid(host, "mini-drinker");
        assert(drinker && drinker.tagName === "IMG" && drinker.getAttribute("data-sprite") === "pen/drinker", "поилка — спрайт pen/drinker");
        var waterEl = host.querySelector('[data-testid="mini-bucket-wrap"] .mini-bucket-water');
        assert(waterEl, "слой воды в ведре есть");
        var msW = F.App._debugMiniState();
        for (var w = 0; w < msW.target - 1; w++) {
          click(tid(host, "care-water-tap"), "Ведро " + (w + 1));
          var lvlNow = Number(host.querySelector('[data-testid="mini-bucket-wrap"] .mini-bucket-water').getAttribute("data-level"));
          eq(lvlNow, w + 1, "уровень воды растёт с анимацией");
        }
        click(tid(host, "care-water-tap"), "Ведро до конца");
        var msW2 = F.App._debugMiniState();
        eq(msW2.eating, true, "после набора кролик жуёт");
        eq(msW2.rolling, true, "ведро катится к поилке");
        assert(tid(host, "mini-bucket-wrap").classList.contains("is-rolling"), "класс is-rolling на ведре");
        var feedBefore = F.Care.getAnimal(st, "rabbit").feedings;
        F.App._debugFinishMiniEat();
        eq(F.Care.getAnimal(st, "rabbit").feedings, feedBefore + 1, "вода докормила кролика");
        // морковка
        F.App.showScreen("pen");
        F.App.openCare("pen");
        click(tid(host, "care-mech-mini_pull_carrot"), "Собери морковку");
        var box = tid(host, "care-mini");
        assert(box.textContent.indexOf("🥕") === -1, "эмодзи морковки в мини-игре нет");
        var bed = tid(host, "mini-bed");
        assert(bed, "грядка в сцене");
        var c0 = tid(host, "mini-carrot-img-0");
        assert(c0 && c0.tagName === "IMG" && c0.getAttribute("data-sprite") === "item/carrot", "морковка торчит из грядки спрайтом");
        var msC = F.App._debugMiniState();
        for (var c = 0; c < msC.target; c++) click(tid(host, "care-carrot-" + c), "Морковка " + c);
        var basket = tid(host, "mini-basket");
        assert(basket && basket.tagName === "IMG" && basket.getAttribute("data-sprite") === "prop/basket", "корзинка — спрайт prop/basket");
        var inBasket = tid(host, "care-carrot-basket-wrap").querySelectorAll('img[data-sprite="item/carrot"]');
        assert(inBasket.length >= 1, "морковки летят в корзинку");
        eq(F.App._debugMiniState().eating, true, "пекарня съедена в сцене: жёванье");
        var feedBeforeR = F.Care.getAnimal(st, "sheep_romashka").feedings;
        F.App._debugFinishMiniEat();
        eq(F.Care.getAnimal(st, "sheep_romashka").feedings, feedBeforeR + 1, "морковка докормила");
        assert(F.Economy.verify(st).ok, "verify ok");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В10: reduced motion — финальное действие сразу кормит, без анимаций и ожидалок", function () {
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = richState();
        st.settings.reducedMotion = true;
        F.App.init({ root: host, state: st });
        F.App.showScreen("pen");
        F.App.openCare("pen");
        click(tid(host, "care-mech-mini_pull_carrot"), "Собери морковку");
        var ms = F.App._debugMiniState();
        var feedBefore = F.Care.getAnimal(st, "sheep_romashka").feedings;
        for (var c = 0; c < ms.target; c++) click(tid(host, "care-carrot-" + c), "Морковка " + c);
        eq(F.Care.getAnimal(st, "sheep_romashka").feedings, feedBefore + 1, "reduced: кормление сразу, без фазы еды");
        eq(F.App._debugMiniState(), null, "reduced: мини-игра закрыта сразу");
        assert(F.Economy.verify(st).ok, "verify ok");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });
  // ======================= В11: озвучка «не тот корм», фырканье и чавканье =======================

  test("M11-C В11: не тот корм — wrong_1 + sniff, верный — без wrong, повтор — wrong_2; жевание в мини-игре и дразнилке — eat", function () {
    withAssets(V6_V8_MOCK, function () {
      var A = F.Audio;
      var oV = A.playVoice, oD = A.playDog;
      var voice = [], dog = [];
      A.playVoice = function (k) { voice.push(String(k)); return { ok: true, key: k }; };
      A.playDog = function (k) { dog.push(String(k)); return { ok: true, key: k }; };
      var host = makeHost();
      try {
        var st = richState();
        F.App.init({ root: host, state: st });
        F.App.showScreen("pen");
        F.App.openCare("pen");
        var foodBtns = host.querySelectorAll('[data-testid^="care-food-"]');
        assert(foodBtns.length >= 2, "в панели есть выбор корма");
        var fav = foodBtns[0], wrongBtn = foodBtns[foodBtns.length - 1];
        // неверный корм — wrong_1 + sniff
        voice.length = 0; dog.length = 0;
        click(wrongBtn, "Не тот корм");
        eq(voice[0], "wrong_1", "первый неверный корм — реплика wrong_1");
        assert(dog.length >= 1 && dog[0].indexOf("sniff") === 0, "фырк — sniff-звук Пирата: " + dog.join(","));
        assert(tid(host, "care-hint").textContent.indexOf("не тот корм") !== -1, "текст-подсказка остался");
        // верный корм — новых wrong нет
        voice.length = 0;
        click(fav, "Любимый корм");
        for (var i = 0; i < voice.length; i++) assert(voice[i].indexOf("wrong") !== 0, "верный корм не играет wrong: " + voice[i]);
        // повторный неверный — следующий из цикла
        voice.length = 0; dog.length = 0;
        click(fav, "Сначала верный (сброс pout)");
        click(wrongBtn, "Снова не тот корм");
        eq(voice[0], "wrong_2", "второй неверный корм — wrong_2 (ротация цикла)");
        assert(dog.length >= 1 && dog[0].indexOf("sniff") === 0, "фырк снова: " + dog.join(","));
        // жевание в мини-игре — eat
        F.App.closeCare(false);
        F.App.openCare("pen");
        voice.length = 0; dog.length = 0;
        click(tid(host, "care-mech-mini_pull_carrot"), "Собери морковку");
        var ms = F.App._debugMiniState();
        for (var c = 0; c < ms.target; c++) { var b = tid(host, "care-carrot-" + c); if (b) click(b, "Морковка " + c); }
        eq(F.App._debugMiniState().eating, true, "мини-игра в фазе еды");
        assert(dog.some(function (k) { return k.indexOf("eat") === 0; }), "чавканье eat-* при жевании в мини-игре: " + dog.join(","));
        F.App._debugFinishMiniEat();
        F.App.closeCare(false);
        // дразнилка — eat при подходе к еде
        var stT = teasePenState();
        F.App.destroy();
        F.App.init({ root: host, state: stT });
        F.App.showScreen("pen");
        voice.length = 0; dog.length = 0;
        var place = F.App._debugPlaceTease(0.17, 0.45, "treat_carrots");
        assert(place && place.ok, "порция положена");
        var got = false;
        for (var s = 0; s < 80 && !got; s++) {
          var ts = F.App._debugStepTease(0.1);
          got = ts.foods[0] && ts.foods[0].state === "eating";
        }
        assert(got, "животное дошло и жуёт");
        assert(dog.some(function (k) { return k.indexOf("eat") === 0; }), "чавканье eat-* при жевании в дразнилке: " + dog.join(","));
        F.App._debugFinishTease();
        assert(F.Economy.verify(stT).ok, "verify ok");
      } finally {
        A.playVoice = oV; A.playDog = oD;
        try { F.App._view && F.App._view.clearTease(); } catch (eC) {}
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });
  // ======================= В6.1: купленные улучшения рисуются в зоне спрайтом =======================

  function syncImageMode() {
    var Orig = window.Image;
    window.Image = function () {
      // canvas как источник drawImage: onload срабатывает синхронно на присваивании src
      var cv = document.createElement("canvas");
      cv.width = 64; cv.height = 64;
      var c2 = cv.getContext("2d");
      c2.fillStyle = "#c98a3d";
      c2.fillRect(8, 8, 48, 48);
      cv.naturalWidth = 64; cv.naturalHeight = 64;
      cv.onload = null; cv.onerror = null;
      var _src = "";
      Object.defineProperty(cv, "src", {
        get: function () { return _src; },
        set: function (v) {
          _src = v;
          if (cv.onload) { try { cv.onload(); } catch (e) {} }
        }
      });
      return cv;
    };
    return function restore() { window.Image = Orig; };
  }

  test("M11-C В6.1: купленное пугало рисуется в поле спрайтом item/field_scarecrow, текстовая плашка-двойник убрана; без спрайита — прежняя плашка", function () {
    withAssets(V6_V8_MOCK, function () {
      var restoreImg = syncImageMode();
      var host = makeHost();
      try {
        var st = richState();
        var nums25 = [];
        for (var q = 1; q <= 25; q++) nums25.push(q);
        fillCompleted(st, "n1", nums25);
        F.App.init({ root: host, state: st });
        var now = 1700000000000;
        var buy = F.App.buyItem("field_scarecrow", now);
        eq(buy.ok, true, "пугало куплено: " + (buy && buy.reason));
        F.App.showScreen("zone", { zoneId: "field" });
        var view = F.App._view;
        assert(view, "вью зоны создано");
        var pd = view.getZonePropDebug();
        eq(pd.drawn.field_scarecrow, 1, "пугало отрисовано спрайтом в зоне");
        var r = null;
        for (var i = 0; i < pd.rects.length; i++) if (pd.rects[i].key === "item/field_scarecrow") r = pd.rects[i];
        assert(r && r.w > 20 && r.h > 30, "rect спрайита задан: " + JSON.stringify(r));
        assert(pd.order.indexOf("props") !== -1, "props в порядке отрисовки");
        // одна покупка = одна строка в DOM-списке
        eq(host.querySelectorAll('[data-testid="zone-upgrade-field_scarecrow"]').length, 1, "одна плашка в списке купленных");
        // спрайт внутри canvas (rect'ы вью — локальные координаты canvas в CSS px)
        var canvas = tid(host, "zone-canvas");
        var cr = canvas.getBoundingClientRect();
        assert(r.x >= -1 && r.x + r.w <= cr.width + 1 && r.y >= -1 && r.y + r.h <= cr.height + 1, "спрайт вписан в canvas: " + JSON.stringify(r) + " vs " + cr.width + "x" + cr.height);
        var shopBtn = tid(host, "zone-shop-btn");
        var sr = shopBtn.getBoundingClientRect();
        var abs = { x: cr.left + r.x, y: cr.top + r.y, w: r.w, h: r.h };
        var overlap = abs.x < sr.right && abs.x + abs.w > sr.left && abs.y < sr.bottom && abs.y + abs.h > sr.top;
        assert(!overlap, "спрайт не перекрывает кнопку «Магазин»");
        // безкартинкиное улучшение поля — по-прежнему текстовая плашка (не спрайт)
        var buy2 = F.App.buyItem("field_carrot", now + 1);
        eq(buy2.ok, true, "грядка куплена");
        F.App.showScreen("zone", { zoneId: "field" });
        view = F.App._view;
        view.draw();
        var pd2 = view.getZonePropDebug();
        assert(!pd2.drawn.field_carrot, "без спрайита поле-улучшение не рисуется картинкой");
        eq(host.querySelectorAll('[data-testid="zone-upgrade-field_carrot"]').length, 1, "грядка — одна строка в списке");
        assert(F.Economy.verify(st).ok, "verify ok");
      } finally {
        restoreImg();
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В6.1: 390×844 — спрайты покупок вписаны в canvas и не перекрывают «Магазин»/«Назад»", function () {
    withAssets(V6_V8_MOCK, function () {
      var restoreImg = syncImageMode();
      var box = forceBox(390, 844);
      var host = box.host;
      try {
        var st = richState();
        var nums25b = [];
        for (var q2 = 1; q2 <= 25; q2++) nums25b.push(q2);
        fillCompleted(st, "n1", nums25b);
        F.App.init({ root: host, state: st });
        var now = 1700000000000;
        eq(F.App.buyItem("field_scarecrow", now).ok, true, "пугало куплено");
        eq(F.App.buyItem("decor_flags", now + 1).ok, true, "флаги куплены");
        st.unlockedZones.indexOf("field") === -1 ? st.unlockedZones.push("field") : 0;
        F.App.showScreen("zone", { zoneId: "field" });
        var view = F.App._view;
        var pd = view.getZonePropDebug();
        assert(pd.drawn.field_scarecrow >= 1, "пугало нарисовано на 390");
        var canvas = tid(host, "zone-canvas");
        var cr = canvas.getBoundingClientRect();
        var btns = [tid(host, "zone-shop-btn"), tid(host, "zone-top-back")].filter(Boolean);
        assert(btns.length === 2, "кнопки «Магазин» и «Назад» на месте");
        for (var i = 0; i < pd.rects.length; i++) {
          var r = pd.rects[i];
          assert(r.x >= -1 && r.x + r.w <= cr.width + 1 && r.y >= -1 && r.y + r.h <= cr.height + 1,
            "спрайт " + r.key + " вписан в canvas на 390×844: " + JSON.stringify(r) + " vs " + cr.width + "x" + cr.height);
          for (var b = 0; b < btns.length; b++) {
            var br = btns[b].getBoundingClientRect();
            var absR = { x: cr.left + r.x, y: cr.top + r.y, w: r.w, h: r.h };
            var hit = absR.x < br.right && absR.x + absR.w > br.left && absR.y < br.bottom && absR.y + absR.h > br.top;
            assert(!hit, "спрайт " + r.key + " не наезжает на " + (btns[b].textContent || "кнопку"));
          }
        }
      } finally {
        restoreImg();
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
        try { box.style.parentNode.removeChild(box.style); } catch (e2) {}
      }
    });
  });
  // ======================= В12: подавление браузерных меню/панелей =======================

  test("M11-C В12: манифест fullscreen, overscroll none/contain, long-press guard, фулскрин-хук без API, кнопка в настройках", function () {
    var manText = readLocalText("../manifest.webmanifest");
    var man = JSON.parse(manText);
    eq(man.display, "fullscreen", "manifest: display=fullscreen");
    eq(man.orientation, "any", "manifest: orientation остался any");
    var idx = readLocalText("../index.html");
    assert(idx.indexOf("overscroll-behavior: none") !== -1, "index: overscroll-behavior: none");
    assert(idx.indexOf("overscroll-behavior: contain") !== -1, "index: overscroll-behavior: contain у экранов");
    assert(idx.indexOf("viewport-fit=cover") !== -1, "index: viewport-fit=cover");
    assert(idx.indexOf("env(safe-area-inset-bottom)") !== -1 && idx.indexOf("env(safe-area-inset-top)") !== -1, "index: safe-area insets");
    assert(idx.indexOf("-webkit-touch-callout: none") !== -1, "index: touch-callout none");
    assert(idx.indexOf("-webkit-user-drag: none") !== -1, "index: user-drag none");
    withAssets(V6_V8_MOCK, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        F.App.init({ root: host, state: st });
        eq(window.getComputedStyle(document.documentElement).overscrollBehavior, "none", "computed: html overscroll none");
        F.App.showScreen("menu");
        // фулскрин-хук в headless без поддержки/без отказа не роняет игру
        var fs = F.App._debugFullscreen.request();
        assert(fs && typeof fs.ok === "boolean", "фулскрин-хук вернул результат без исключения");
        eq(F.App._debugFullscreen.isOn(), false, "без API фулскрина нет");
        F.App._debugFullscreen.exit();
        // долгое нажатие: contextmenu на игровом слое предотвращён
        var ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
        host.dispatchEvent(ev);
        eq(ev.defaultPrevented, true, "contextmenu на игровом слое defaultPrevented");
        var evB = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
        document.body.dispatchEvent(evB);
        eq(evB.defaultPrevented, true, "contextmenu на body defaultPrevented");
        // настройка: кнопка «На весь экран» есть и клик не падает
        F.App.showScreen("settings");
        var fsBtn = tid(host, "settings-fullscreen");
        assert(fsBtn && /экран/i.test(fsBtn.textContent), "кнопка «На весь экран» в настройках");
        click(fsBtn, "На весь экран");
        // фулскрин не хранится как принудительная настройка
        assert(!Object.prototype.hasOwnProperty.call(F.App.getState().settings, "fullscreen"), "настройка не пишется в сейв");
        // первый тап «Начать/Продолжить» не падает без API и открывает ферму
        F.App.showScreen("menu");
        click(tid(host, "menu-continue"), "Продолжить");
        assert(tid(host, "screen-farm"), "после тапа ферма открыта");
        assert(F.Economy.verify(F.App.getState()).ok, "verify ok");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });
  // ======================= В13: зеркальные декоративные маскоты =======================

  test("M11-C В13: тап по маскоту карточки зеркалит (facing=left), повтор — обратно; состояние в сейве; битый санитизируется; Пират не зеркалится", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        F.App.init({ root: host, state: st });
        openExercise(st, "n1-01");
        var wrap = tid(host, "fg-mascot");
        assert(wrap, "маскот карточки доступен (data-testid=fg-mascot)");
        var species = wrap.getAttribute("data-species");
        assert(species && species.length > 0, "вид маскота проставлен: " + species);
        eq(wrap.getAttribute("data-facing"), "right", "по умолчанию смотрит вправо");
        eq(wrap.classList.contains("is-flipped"), false, "без флипа класс is-flipped отсутствует");
        var idxHtml = readLocalText("../index.html");
        assert(idxHtml.indexOf(".fg-mascot-wrap.is-flipped") !== -1 && idxHtml.indexOf("scaleX(-1)") !== -1, "index: правило .is-flipped scaleX(-1) вшито");
        assert(idxHtml.indexOf("transition: transform 0.3s") !== -1, "index: переход переворота 0.3s");
        // тап — зеркалим
        click(wrap, "Тап по маскоту");
        eq(wrap.getAttribute("data-facing"), "left", "после тапа facing=left");
        eq(wrap.classList.contains("is-flipped"), true, "класс is-flipped проставлен (scaleX(-1) из CSS)");
        eq(F.App.getState().mascotFacing[species], "left", "направление в state");
        // повторный тап — обратно
        click(wrap, "Снова тап");
        eq(wrap.getAttribute("data-facing"), "right", "повторный тап возвращает");
        eq(F.App.getState().mascotFacing[species], "right", "state обновлён");
        // детерминированность выбора вида
        var th1 = F.Fun.themeFor({ id: "n1-01", section: "n1" }, { prompt: "x" });
        var th2 = F.Fun.themeFor({ id: "n1-01", section: "n1" }, { prompt: "x" });
        eq(th1.mascot, th2.mascot, "тот же маскот при том же задании");
        eq(F.Fun.mascotFlippable("char/pirat_peek"), false, "Пират не зеркалится");
        eq(F.Fun.mascotSpecies("animal/rabbit"), "rabbit", "вид = последний сегмент ключа");
        // переживает сохранение/загрузку
        F.App.toggleMascotFacing("rabbit");
        F.Storage.save(st);
        var loaded = F.Storage.load();
        eq(loaded.mascotFacing.rabbit, "left", "mascotFacing переживает save/load");
        // битый mascotFacing санитизируется без падения
        var dirtyObj = { rabbit: 5, "3": ["left"], train: "left" };
        dirtyObj["x".repeat(40)] = "right";
        var dirty = F.Storage.sanitize({ mascotFacing: dirtyObj });
        deepEq(dirty.mascotFacing, { train: "left" }, "битые значения отсеяны");
        var goodObj = JSON.parse(F.Storage.exportJSON(F.App.getState()));
        goodObj.mascotFacing = [1, 2, 3];
        var dirtyImport = F.Storage.importJSON(JSON.stringify(goodObj));
        deepEq(dirtyImport.mascotFacing, {}, "массив вместо объекта в импорте → {} без падения");
        assert(F.Economy.verify(F.App.getState()).ok, "verify ok (декор не влияет на экономику)");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-C В13: 390×844 — тап по маскоту не натыкается на кнопки ответа, зеркало работает", function () {
    withAssets(MOCK_ASSETS, function () {
      var box = forceBox(390, 844);
      var host = box.host;
      try {
        var st = baseState({});
        F.App.init({ root: host, state: st });
        openExercise(st, "n1-01");
        var wrap = tid(host, "fg-mascot");
        assert(wrap, "маскот есть на 390");
        var wr = wrap.getBoundingClientRect();
        assert(wr.width > 20 && wr.height > 20, "маскот нажимаем: " + wr.width + "x" + wr.height);
        var targets = qa(host, ".fg-option, .fg-btn, .fg-card, [data-testid=\"exercise-check\"]");
        for (var i = 0; i < targets.length; i++) {
          var r = targets[i].getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          var hit = wr.left < r.right && wr.right > r.left && wr.top < r.bottom && wr.bottom > r.top;
          assert(!hit, "маскот не перекрывает " + (targets[i].className || targets[i].getAttribute("data-testid")) + " на 390×844");
        }
        click(wrap, "Тап по маскоту на 390");
        eq(wrap.getAttribute("data-facing"), "left", "зеркалирование работает на 390");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
        try { box.style.parentNode.removeChild(box.style); } catch (e2) {}
      }
    });
  });
})();
