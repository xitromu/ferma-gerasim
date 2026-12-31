(function () {
  "use strict";

  var F = window.Ferma = window.Ferma || {};
  var T = window.FermaTests = window.FermaTests || [];

  function test(name, fn) { T.push({ name: name, fn: fn }); }
  function assert(cond, msg) { if (!cond) throw new Error(msg || "условие не выполнено"); }
  function eq(a, b, msg) { if (a !== b) throw new Error((msg || "сравнение") + ": ожидалось " + JSON.stringify(b) + ", получено " + JSON.stringify(a)); }
  function q(root, sel) { return root.querySelector(sel); }
  function qa(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function tid(root, id) { return root.querySelector('[data-testid="' + id + '"]'); }
  function click(node, msg) { assert(node, msg || "элемент для клика не найден"); node.click(); }
  function rect(el) { return el.getBoundingClientRect(); }
  function intersects(a, b) {
    return a && b && a.width > 0 && a.height > 0 && b.width > 0 && b.height > 0 &&
      a.left < b.right - 0.5 && a.right > b.left + 0.5 &&
      a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
  }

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

  function forceHost(W, H, cls) {
    var clsName = cls || ("m93-force-" + W + "x" + H);
    var css = "." + clsName + " .app-screen { height: " + H + "px !important; min-height: " + H + "px !important; }";
    var style = addStyle(css);
    var host = makeHost(clsName);
    host.style.width = W + "px";
    host.style.height = H + "px";
    host.style.overflow = "hidden";
    return { host: host, style: style };
  }

  function baseState(extra) {
    var st = F.Storage.defaultState();
    st.daily = { giftDate: F.Util.localDate(Date.now()), giftAmount: 50, walkDate: "", walkEarned: 0 };
    st.ledger.push({ id: "gift:" + st.daily.giftDate, type: "gift", amount: 50, ts: Date.now(), date: st.daily.giftDate });
    st.coins = 50;
    st.unlockedZones = ["home", "pen", "well", "coop", "field", "pond", "ambarn",
      "cowshed", "tractor", "stable", "doghouse", "garden", "apiary"];
    st.owned = st.owned || {};
    if (extra) {
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) st[k] = extra[k];
      }
    }
    return st;
  }

  function pad2(n) { return n < 10 ? "0" + n : String(n); }
  var SECTIONS = ["n1", "n2", "n3", "b", "a", "c", "d", "e", "f"];

  function fillCompleted(st, sectionId, nums, now) {
    if (!st.completed || typeof st.completed !== "object") st.completed = {};
    var ts = now || Date.now();
    for (var i = 0; i < nums.length; i++) {
      st.completed[sectionId + "-" + pad2(nums[i])] = { firstTry: true, attempts: 1, completedAt: ts };
    }
  }

  function openExercise(st, sectionId, id, extra) {
    st.series = { sectionId: sectionId, ids: [id], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
    if (extra) {
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) st.series[k] = extra[k];
      }
    }
    F.App.showScreen("exercise", { sectionId: sectionId, id: id, repeat: !!(extra && extra.repeat) });
  }

  // Верный ответ для любого движка (логика ответа не менялась)
  function answerCorrectRaw(host, instance) {
    var mode = instance.mode;
    if (mode === "choice") {
      click(q(host, '.fg-option[data-option-id="' + instance.answerId + '"]'), "правильный вариант");
      return;
    }
    if (mode === "multi") {
      var ids = Array.isArray(instance.correctIds) ? instance.correctIds : [];
      ids.forEach(function (id) { click(q(host, '.fg-option[data-option-id="' + id + '"]'), "вариант multi " + id); });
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

  function answerCorrect(host, instance) {
    answerCorrectRaw(host, instance);
    if (F.App && typeof F.App._debugFinishCoinDrop === "function") {
      try { F.App._debugFinishCoinDrop(); } catch (e) {}
    }
  }

  function mountChoiceUI(host, exercise, instance, extraOpts) {
    var rec = { complete: [], wrong: [], root: null, api: null };
    if (!instance) instance = {
      mode: "choice",
      prompt: "Сколько будет 2 + 2?",
      options: [{ id: "o1", label: "3" }, { id: "o2", label: "4" }, { id: "o3", label: "5" }],
      answerId: "o2",
      hint: { after2: "Посчитай по пальцам." }
    };
    rec.root = host;
    var opts = {
      mount: host,
      exercise: exercise || { id: "test-01", title: "Тест", section: "a" },
      instance: instance,
      onComplete: function (r) { rec.complete.push(r); },
      onWrong: function (n) { rec.wrong.push(n); }
    };
    if (extraOpts) for (var k in extraOpts) if (Object.prototype.hasOwnProperty.call(extraOpts, k)) opts[k] = extraOpts[k];
    rec.api = F.ExerciseUI.create(opts);
    return rec;
  }

  // ======================= 1. Темы и персонажи =======================

  test("M9-3 темы: themeFor для всех 225 — существующий ассет; ключевые слова → персонажи; пул детерминирован", function () {
    assert(F.Fun && typeof F.Fun.themeFor === "function", "F.Fun.themeFor есть");
    withAssets(MOCK_ASSETS, function () {
      var exs = [];
      for (var si = 0; si < SECTIONS.length; si++) {
        for (var n = 1; n <= 25; n++) {
          var id = SECTIONS[si] + "-" + pad2(n);
          var ex = F.Content.getExercise(id);
          if (ex) exs.push(ex);
        }
      }
      eq(exs.length, 225, "всего упражнений");
      var byChar = {};
      var bad = [];
      for (var i = 0; i < exs.length; i++) {
        var ex = exs[i];
        var inst = null;
        try { inst = ex.generate(F.Util.rng(1)); } catch (e) { inst = null; }
        var th = F.Fun.themeFor(ex, inst || {});
        assert(th && typeof th === "object", ex.id + ": тема объект");
        if (typeof th.mascot !== "string" || !MOCK_ASSETS[th.mascot]) bad.push(ex.id + ": " + th.mascot);
        if (typeof th.anim !== "string" || !F.Fun.ANIMS[th.anim]) bad.push(ex.id + ": anim " + th.anim);
        if (typeof th.accent !== "string" || !/^#[0-9a-f]{6}$/i.test(th.accent)) bad.push(ex.id + ": accent " + th.accent);
        byChar[th.mascot] = (byChar[th.mascot] || 0) + 1;
        var th2 = F.Fun.themeFor(ex, inst || {});
        if (th2.mascot !== th.mascot || th2.anim !== th.anim || th2.accent !== th.accent) bad.push(ex.id + ": нестабильно");
      }
      if (bad.length) throw new Error("Плохие темы: " + bad.slice(0, 10).join(" | "));
      // ключевые персонажи реально встречаются в 225 заданиях
      ["char/train", "char/frog", "char/rocket", "char/candle", "char/bee", "char/caterpillar", "char/pirat_peek", "item/egg", "item/apple", "animal/chick"].forEach(function (key) {
        assert(byChar[key] >= 1, "в 225 заданиях есть персонаж " + key + ": " + (byChar[key] || 0));
      });
      assert(Object.keys(byChar).length >= 15, "разнообразие персонажей: " + Object.keys(byChar).length);

      function expect(title, mascot, anim, prompt) {
        var th = F.Fun.themeFor({ id: "x-01", title: title }, { prompt: prompt || "" });
        eq(th.mascot, mascot, "«" + title + "» → " + mascot);
        if (anim) eq(th.anim, anim, "анимация «" + title + "»");
      }
      expect("Поезд 1–10", "char/train", "drive");
      expect("Гусеница зовёт дальше", "char/caterpillar", "crawl");
      expect("Ракета взлетает", "char/rocket", "fly");
      expect("Свечки задуваем", "char/candle", "flicker");
      expect("Лягушка прыгает назад", "char/frog", "hop");
      expect("Пчёлка плюс-минус один", "char/bee", "fly");
      expect("Костик и косточки", "char/pirat_peek", "wiggle");
      expect("Утята уплыли", "item/duckling", "swim");
      expect("Утки и утята", "item/duckling", "swim");
      expect("История про 6 уток", "animal/duck", "swim");
      expect("Цыплята в рамке", "animal/chick", "bounce");
      expect("Яйца в двух рамках", "item/egg", "bounce");
      expect("Яблоки в корзинке", "item/apple", "bounce");
      expect("Зёрнышки в двух кормушках", "item/grain", "bounce");
      expect("Ушки кроликов", "animal/rabbit", "hop");
      expect("Овечки по бокам", "pen/romashka", "bounce");
      expect("Дырявый сотенный квадрат", "item/coin", "bounce");
      expect("Строка таблицы Пифагора", "item/coin", "bounce");
      expect("Грядки по десять", "item/carrot", "wiggle");
      expect("Задача", "item/carrot", "wiggle", "На каждой грядке 10 морковок. Сколько морковок?");
      // пул: детерминированный, но разный для разных id
      var poolSeen = {};
      for (var p = 1; p <= 60; p++) {
        var a = F.Fun.themeFor({ id: "zz-" + pad2(p), title: "Число после" }, {});
        var b = F.Fun.themeFor({ id: "zz-" + pad2(p), title: "Число после" }, {});
        eq(a.mascot, b.mascot, "пул детерминирован по id");
        assert(MOCK_ASSETS[a.mascot], "пул даёт существующий ассет: " + a.mascot);
        poolSeen[a.mascot] = true;
      }
      assert(Object.keys(poolSeen).length >= 5, "пул разнообразен: " + Object.keys(poolSeen).length);
    });
  });

  // ======================= 2. Маскот в ExerciseUI =======================

  test("M9-3 маскот: img.fg-mascot data-char/класс анимации/pop, joy и мягкий oops, reduced motion", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var ex = F.Content.getExercise("a-01");
        var inst = ex.generate(F.Util.rng(7));
        var rec = mountChoiceUI(host, ex, inst);
        var img = q(host, "img.fg-mascot");
        assert(img, "маскот-картинка есть");
        eq(img.getAttribute("data-char"), "animal/chick", "a-01 «Цыплята в рамке» → animal/chick");
        assert(img.classList.contains("fg-mascot-anim-bounce"), "класс анимации bounce");
        assert(img.getAttribute("src") && img.getAttribute("src").indexOf("data:image/png") === 0, "src из FERMA_ASSETS");
        assert(q(host, ".fg-mascot-wrap.fg-mascot-pop"), "pop при появлении");
        eq(window.getComputedStyle(img).pointerEvents, "none", "маскот не ловит клики");
        eq(q(host, ".fg-exercise").getAttribute("data-mascot"), "animal/chick", "data-mascot на карточке");
        // ошибка → мягкий oops
        var wrongs = inst.options.filter(function (o) { return o.id !== inst.answerId; });
        click(q(host, '.fg-option[data-option-id="' + wrongs[0].id + '"]'), "неверный вариант");
        assert(img.classList.contains("fg-mascot-oops"), "oops-класс при ошибке");
        assert(!img.classList.contains("fg-mascot-joy"), "радости при ошибке нет");
        // верный → joy
        click(q(host, '.fg-option[data-option-id="' + inst.answerId + '"]'), "верный вариант");
        assert(img.classList.contains("fg-mascot-joy"), "радость при верном ответе");
        assert(!q(host, ".fg-next").disabled, "«Дальше» доступна сразу");
        rec.api.destroy();
        removeHost(host);

        // разные персонажи по заданиям
        var cases = [["n1-03", "char/train", "fg-mascot-anim-drive"], ["a-11", "char/frog", "fg-mascot-anim-hop"],
          ["a-08", "char/rocket", "fg-mascot-anim-fly"], ["a-09", "char/candle", "fg-mascot-anim-flicker"],
          ["a-04", "char/caterpillar", "fg-mascot-anim-crawl"]];
        for (var i = 0; i < cases.length; i++) {
          var h2 = makeHost();
          try {
            var ex2 = F.Content.getExercise(cases[i][0]);
            var inst2 = ex2.generate(F.Util.rng(3));
            var rec2 = mountChoiceUI(h2, ex2, inst2);
            var im2 = q(h2, "img.fg-mascot");
            eq(im2.getAttribute("data-char"), cases[i][1], cases[i][0] + ": персонаж");
            assert(im2.classList.contains(cases[i][2]), cases[i][0] + ": класс " + cases[i][2]);
            rec2.api.destroy();
          } finally { removeHost(h2); }
        }

        // reduced motion: анимации маскота выключены
        var h3 = makeHost("reduced-motion");
        try {
          var rec3 = mountChoiceUI(h3, F.Content.getExercise("a-01"), F.Content.getExercise("a-01").generate(F.Util.rng(5)));
          var im3 = q(h3, "img.fg-mascot");
          eq(window.getComputedStyle(im3).animationName, "none", "reduced motion: маскот статичен");
          eq(window.getComputedStyle(q(h3, ".fg-mascot-wrap")).animationName, "none", "reduced motion: без pop");
          click(q(h3, '.fg-option[data-option-id="o2"]'), "верный ответ");
          eq(window.getComputedStyle(im3).animationName, "none", "reduced motion: joy без анимации");
          rec3.api.destroy();
        } finally { removeHost(h3); }
      } finally {
        removeHost(host);
      }
    });
  });

  // ======================= 3. Все 225 заданий: вписывание и маскот =======================

  function sweepAllExercises(W, H) {
    var fh = forceHost(W, H);
    var host = fh.host;
    host.classList.add("m93-noanim");
    var noAnim = addStyle(".m93-noanim, .m93-noanim *, .m93-noanim *::before, .m93-noanim *::after { animation: none !important; transition: none !important; }");
    var problems = [];
    try {
      var st = baseState({});
      st.settings.sound = false;
      st.settings.voice = false;
      F.App.init({ root: host, state: st });
      try {
        var hRect = rect(host);
        for (var si = 0; si < SECTIONS.length; si++) {
          for (var n = 1; n <= 25; n++) {
            var id = SECTIONS[si] + "-" + pad2(n);
            st.series = { sectionId: SECTIONS[si], ids: [id], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
            F.App.showScreen("exercise", { sectionId: SECTIONS[si], id: id });
            var screen = tid(host, "screen-exercise");
            if (!screen) { problems.push(id + ": нет экрана"); continue; }
            if (screen.scrollWidth > screen.clientWidth + 1) problems.push(id + ": гор. прокрутка " + screen.scrollWidth + ">" + screen.clientWidth);
            if (screen.scrollHeight > screen.clientHeight + 1) problems.push(id + ": верт. прокрутка " + screen.scrollHeight + ">" + screen.clientHeight);
            var sRect = rect(screen);
            var card = q(host, ".fg-exercise");
            if (!card) { problems.push(id + ": нет карточки"); continue; }
            var cRect = rect(card);
            if (cRect.bottom > hRect.top + H + 1) problems.push(id + ": карточка ниже экрана " + Math.round(cRect.bottom - hRect.top) + ">" + H);
            if (cRect.left < hRect.left - 1 || cRect.right > hRect.right + 1) problems.push(id + ": карточка шире экрана");
            // маскот
            var img = q(host, "img.fg-mascot");
            if (!img) { problems.push(id + ": нет маскота"); continue; }
            var ch = img.getAttribute("data-char");
            if (!ch || !MOCK_ASSETS[ch]) problems.push(id + ": маскот-ассет " + ch);
            if (!/(^|\s)fg-mascot-anim-/.test(img.className)) problems.push(id + ": нет класса анимации");
            var mRect = rect(img);
            if (mRect.width < 40 || mRect.height < 40) problems.push(id + ": маскот мелкий " + Math.round(mRect.width) + "×" + Math.round(mRect.height));
            if (mRect.left < hRect.left - 1 || mRect.right > hRect.right + 1 || mRect.top < hRect.top - 1 || mRect.bottom > hRect.top + H + 1) {
              problems.push(id + ": маскот вне экрана");
            }
            // пересечения маскота с промптом/вариантами/кнопками
            var targets = [q(host, ".fg-prompt"), q(host, ".fg-ex-controls"), q(host, ".fg-options"),
              q(host, ".fg-multi-actions"), q(host, ".fg-widget-box")];
            var stage = q(host, ".fg-stage");
            if (stage) {
              var stageBtns = qa(stage, "button");
              for (var b = 0; b < stageBtns.length; b++) {
                if (rect(stageBtns[b]).width > 0) targets.push(stageBtns[b]);
              }
            }
            for (var t = 0; t < targets.length; t++) {
              if (targets[t] && intersects(mRect, rect(targets[t]))) {
                problems.push(id + ": маскот перекрывает " + (targets[t].className || targets[t].tagName));
                break;
              }
            }
            if (problems.length >= 12) break;
          }
          if (problems.length >= 12) break;
        }
      } finally {
        try { F.App.destroy(); } catch (e) {}
      }
    } finally {
      removeHost(host);
      removeStyle(fh.style);
      removeStyle(noAnim);
    }
    return problems;
  }

  test("M9-3 все 225 заданий на 1280×720: 0 переполнений, маскот есть и не перекрывает промпт/варианты/кнопки", function () {
    var problems = sweepAllExercises(1280, 720);
    if (problems.length) throw new Error("Проблемы 1280×720: " + problems.slice(0, 8).join(" | "));
  });

  test("M9-3 все 225 заданий на 390×844: 0 переполнений, маскот есть и не перекрывает промпт/варианты/кнопки", function () {
    var problems = sweepAllExercises(390, 844);
    if (problems.length) throw new Error("Проблемы 390×844: " + problems.slice(0, 8).join(" | "));
  });

  // ======================= 4. Пират в кадре =======================

  test("M9-3 Пират: debug-хук run/peek — спрайт, pointer-events none, z-index ниже карточки, звук, не перекрывает задание", function () {
    withAssets(MOCK_ASSETS, function () {
      var fh = forceHost(1280, 720);
      var host = fh.host;
      var dogCalls = [];
      var origPlayDog = F.Audio.playDog;
      F.Audio.playDog = function (k, o) { dogCalls.push({ k: k, o: o }); return { ok: true, key: k }; };
      try {
        var st = baseState({});
        st.settings.sound = true;
        st.settings.voice = false;
        F.App.init({ root: host, state: st });
        openExercise(st, "n1", "n1-03");
        var H0 = rect(host);
        // run
        var stRun = F.App._debugPirat("run");
        assert(stRun.present, "слой Пирата показан (run)");
        eq(stRun.mode, "run", "режим run");
        eq(stRun.char, "char/pirat_run", "спрайт char/pirat_run");
        assert(stRun.duration >= 2800 && stRun.duration <= 3200, "бег Пирата 2,8–3,2 с: " + stRun.duration);
        var layer = tid(host, "pirat-layer");
        assert(layer && layer.classList.contains("app-pirat-run"), "класс .app-pirat-run");
        var actorRun = q(layer, ".app-pirat-actor");
        var animRun = parseFloat(window.getComputedStyle(actorRun).animationDuration);
        assert(animRun >= 2.8 && animRun <= 3.2, "CSS-анимация бега ~3 с: " + animRun);
        var img = q(layer, ".app-pirat-sprite");
        assert(img && img.getAttribute("data-char") === "char/pirat_run", "img data-char");
        eq(window.getComputedStyle(layer).pointerEvents, "none", "слой не ловит клики");
        eq(window.getComputedStyle(img).pointerEvents, "none", "спрайт не ловит клики");
        var layerZ = parseInt(window.getComputedStyle(layer).zIndex, 10) || 0;
        var mountEl = q(host, ".app-exercise-mount");
        var mountZ = parseInt(window.getComputedStyle(mountEl).zIndex, 10) || 0;
        assert(layerZ < mountZ, "z-index Пирата ниже карточки задания: " + layerZ + " < " + mountZ);
        var lRect = rect(layer);
        var cardRect = rect(q(host, ".fg-exercise"));
        assert(!intersects(lRect, cardRect), "нижняя полоса Пирата не пересекает карточку задания");
        assert(lRect.top >= H0.top + 720 - 70 - 1, "слой в нижней полосе экрана");
        // не перекрывает промпт/варианты
        [".fg-prompt", ".fg-option", ".fg-next"].forEach(function (sel) {
          var el = q(host, sel);
          if (el) assert(!intersects(lRect, rect(el)), "Пират не пересекает " + sel);
        });
        // звук — собачий клип категории yap/bark_happy, тише и отдельный канал
        assert(dogCalls.length >= 1, "playDog вызван");
        var lastCall = dogCalls[dogCalls.length - 1];
        var dm = window.FERMA_DOG && window.FERMA_DOG.manifest ? window.FERMA_DOG.manifest[lastCall.k] : null;
        assert(dm && (dm.category === "yap" || dm.category === "bark_happy"), "лай одобрительный (yap/bark_happy): " + lastCall.k + " / " + (dm && dm.category));
        assert(F.Dog && Array.isArray(F.Dog.HAPPY_CATEGORIES) && F.Dog.HAPPY_CATEGORIES.indexOf(dm.category) !== -1, "категория из радостного пула Ferma.Dog");
        assert(lastCall.o && typeof lastCall.o.volume === "number" && lastCall.o.volume <= 0.6, "лай тише (volume ≤ 0.6)");
        eq(layer.getAttribute("data-sound"), dm.category, "data-sound совпадает с категорией");
        // клик в точке спрайта не попадает в слой
        var probeEl = document.elementFromPoint(H0.left + 40, H0.top + 720 - 30);
        assert(!probeEl || (probeEl !== layer && probeEl !== img && !layer.contains(probeEl)), "elementFromPoint не возвращает слой Пирата");

        // peek
        var stPeek = F.App._debugPirat("peek");
        assert(stPeek.present, "слой Пирата показан (peek)");
        eq(stPeek.mode, "peek", "режим peek");
        eq(stPeek.char, "char/pirat_peek", "спрайт char/pirat_peek");
        assert(stPeek.duration >= 2200 && stPeek.duration <= 2600, "выглядывание 2,2–2,6 с: " + stPeek.duration);
        var layer2 = tid(host, "pirat-layer");
        assert(layer2 && layer2.classList.contains("app-pirat-peek"), "класс .app-pirat-peek");
        var actorPeek = q(layer2, ".app-pirat-actor");
        var animPeek = parseFloat(window.getComputedStyle(actorPeek).animationDuration);
        assert(animPeek >= 2.2 && animPeek <= 2.6, "CSS-анимация выглядывания ~2,4 с: " + animPeek);
        eq(window.getComputedStyle(layer2).pointerEvents, "none", "peek не ловит клики");
        assert(dogCalls.length >= 2, "лай при peek");
        // clear
        var stOff = F.App._debugPirat("clear");
        assert(!stOff.present && !tid(host, "pirat-layer"), "clear убирает Пирата");

        // reduced motion: без беговой анимации, статично у края
        st.settings.reducedMotion = true;
        try { host.classList.add("reduced-motion"); } catch (eR) {}
        var stRed = F.App._debugPirat("run");
        assert(stRed.present && stRed.reduced === true, "reduced motion: слой показан статично");
        var actor = q(host, ".app-pirat-run .app-pirat-actor");
        assert(actor && actor.classList.contains("is-reduced"), "актёр помечен is-reduced");
        eq(window.getComputedStyle(actor).animationName, "none", "reduced motion: бег отключён");
        var stRedPeek = F.App._debugPirat("peek");
        var actorP = q(host, ".app-pirat-peek .app-pirat-actor");
        eq(window.getComputedStyle(actorP).animationName, "none", "reduced motion: peek без анимации");
        F.App._debugPirat("clear");
      } finally {
        F.Audio.playDog = origPlayDog;
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
        removeStyle(fh.style);
      }
    });
  });

  test("M9-3 Пират: счётчик 2–3 верных ответов, вероятность 55–65% на новом задании (детерминированно), после приза", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState({});
        st.settings.voice = false;
        st.settings.sound = false;
        F.App.init({ root: host, state: st });
        // порог: 2-й верный ответ → Пират
        F.App._debugPiratSet({ answers: 1, nextAt: 2, shows: 0, lastAnswer: -99 });
        openExercise(st, "n1", "n1-01");
        var inst = F.App.getCurrent().instance;
        answerCorrect(host, inst);
        var ps = F.App._debugPiratState();
        assert(ps.present, "после 2-го верного ответа Пират появился");
        eq(ps.mode, "run", "первый показ — пробегает");
        eq(ps.shows, 1, "счётчик показов 1");
        eq(ps.answers, 2, "счётчик ответов 2");
        assert(ps.nextAt >= 2 + 2 && ps.nextAt <= 2 + 3, "следующий порог через 2–3 ответа: " + ps.nextAt);
        F.App._debugPirat("clear");
        // второй порог (следующий раз — «выглядывает»)
        F.App._debugPiratSet({ answers: 5, nextAt: 6, shows: 1, lastAnswer: 5 });
        openExercise(st, "n1", "n1-02");
        answerCorrect(host, F.App.getCurrent().instance);
        var ps2 = F.App._debugPiratState();
        assert(ps2.present && ps2.mode === "peek", "второй показ — выглядывает");
        F.App._debugPirat("clear");

        // вероятность на новом задании: детерминированная, ~60%
        var hits = 0;
        for (var i = 0; i < 200; i++) {
          var r1 = F.App._debugPiratRoll("task:n1-01:" + i);
          var r2 = F.App._debugPiratRoll("task:n1-01:" + i);
          eq(r1, r2, "roll детерминирован");
          if (r1) hits++;
        }
        assert(hits >= 105 && hits <= 135, "доля срабатываний ~55–65%: " + hits + "/200");
        // фактическое срабатывание по хэшу при фиксированном счётчике
        var trueId = null, falseId = null;
        for (var n = 1; n <= 25 && (!trueId || !falseId); n++) {
          var id = "n1-" + pad2(n);
          if (F.App._debugPiratRoll("task:" + id + ":10")) { if (!trueId) trueId = id; }
          else if (!falseId) falseId = id;
        }
        assert(trueId && falseId, "есть id с попаданием и без");
        F.App._debugPiratSet({ answers: 10, nextAt: 99, shows: 0, lastAnswer: 0 });
        openExercise(st, "n1", falseId);
        assert(!F.App._debugPiratState().present, "для непопавшего id Пират не выходит");
        F.App._debugPiratSet({ answers: 10, nextAt: 99, shows: 0, lastAnswer: 0 });
        openExercise(st, "n1", trueId);
        assert(F.App._debugPiratState().present, "для попавшего id Пират выходит (вероятность на новом задании)");
        F.App._debugPirat("clear");

        // после приза
        F.App.showScreen("prize", { sectionId: "a" });
        var psPrize = F.App._debugPiratState();
        assert(psPrize.present && psPrize.mode === "peek", "после приза Пират выглядывает");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  // ======================= 5. Герасим между уровнями + медали =======================

  function medalCase(beforeCount, sectionId, targetId, nextId, opts) {
    opts = opts || {};
    var host = makeHost();
    var st = baseState({});
    st.settings.voice = false;
    st.settings.sound = false;
    if (opts.medals) st.medals = opts.medals.slice();
    if (beforeCount > 0) {
      var nums = [];
      for (var i = 1; i <= beforeCount; i++) nums.push(i);
      fillCompleted(st, sectionId, nums);
    }
    try {
      F.App.init({ root: host, state: st });
      st.series = { sectionId: sectionId, ids: nextId ? [targetId, nextId] : [targetId], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
      F.App.showScreen("exercise", { sectionId: sectionId, id: targetId });
      var inst = F.App.getCurrent().instance;
      answerCorrect(host, inst);
      return { host: host, st: st };
    } catch (e) {
      try { F.App.destroy(); } catch (e2) {}
      removeHost(host);
      throw e;
    }
  }

  test("M9-3 Герасим/медали: 5-е задание — сцена и «n1:1», после сцены сразу следующее; 4-е и 6-е — без сцены", function () {
    withAssets(MOCK_ASSETS, function () {
      // 5-е
      var res = medalCase(4, "n1", "n1-05", "n1-06");
      var host = res.host, st = res.st;
      var voiceCalls = [];
      var origPlayVoice = F.Audio.playVoice;
      F.Audio.playVoice = function (k, o) { voiceCalls.push(k); return { ok: true, key: k }; };
      try {
        assert(st.medals.indexOf("n1:1") !== -1, "медаль n1:1 в state.medals после 5-го");
        assert(!tid(host, "hero-scene-level"), "сцена не раньше кнопки «Дальше»");
        click(q(host, ".fg-next"), "Дальше");
        var scene = tid(host, "hero-scene-level");
        assert(scene, "сцена Герасима на рубеже 5");
        eq(scene.getAttribute("data-medal"), "n1:1", "data-medal=n1:1");
        assert(q(host, ".app-hero-portrait.is-joy"), "портрет Герасима (радость)");
        assert(tid(host, "hero-level-title").textContent.indexOf("Пять заданий") !== -1, "заголовок «Пять заданий позади!»: " + tid(host, "hero-level-title").textContent);
        eq(tid(host, "hero-level-medal-name").textContent, "Медаль «Первые пять»", "название медали");
        assert(tid(host, "hero-level-text").textContent.length > 5, "тёплые слова есть");
        assert(q(host, "img[data-char='char/pirat_peek']"), "Пират в сцене");
        assert(voiceCalls.indexOf("reward/level1") !== -1, "озвучка рубежа reward/level1: " + voiceCalls.join(","));
        // после сцены — сразу следующее задание
        click(tid(host, "hero-level-ok"), "Дальше в сцене");
        assert(!tid(host, "hero-scene-level"), "сцена закрылась");
        var cur = F.App.getCurrent();
        eq(cur.screen, "exercise", "снова экран задания");
        eq(cur.exerciseId, "n1-06", "следующее задание n1-06");
        assert(tid(host, "screen-exercise"), "экран следующего задания отрисован");
        eq(st.medals.filter(function (x) { return x === "n1:1"; }).length, 1, "медаль без дублей");
      } finally {
        F.Audio.playVoice = origPlayVoice;
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }

      // 4-е: сцены нет
      var r4 = medalCase(3, "n1", "n1-04", "n1-05");
      try {
        assert(r4.st.medals.length === 0, "после 4-го медалей нет");
        click(q(r4.host, ".fg-next"), "Дальше");
        assert(!tid(r4.host, "hero-scene-level"), "после 4-го сцены нет");
        eq(F.App.getCurrent().exerciseId, "n1-05", "сразу следующее задание");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(r4.host);
      }

      // 6-е: сцены нет, медаль не дублируется
      var r6 = medalCase(5, "n1", "n1-06", "n1-07", { medals: ["n1:1"] });
      try {
        assert(r6.st.medals.join(",") === "n1:1", "после 6-го медали не изменились");
        click(q(r6.host, ".fg-next"), "Дальше");
        assert(!tid(r6.host, "hero-scene-level"), "после 6-го сцены нет");
        eq(F.App.getCurrent().exerciseId, "n1-07", "сразу следующее задание");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(r6.host);
      }
    });
  });

  test("M9-3 Герасим/медали: 10/15/20 — «n1:2»/«n1:3»/«n1:4»; 25-е — приз без медали 5; повтор не дублирует", function () {
    withAssets(MOCK_ASSETS, function () {
      var levels = [
        { before: 9, target: "n1-10", next: "n1-11", medal: "n1:2", name: "Звезда уровня 2", title: "Десять заданий" },
        { before: 14, target: "n1-15", next: "n1-16", medal: "n1:3", name: "Медаль «Пятнадцать побед»", title: "Пятнадцать заданий" },
        { before: 19, target: "n1-20", next: "n1-21", medal: "n1:4", name: "Звезда уровня 4", title: "Двадцать заданий" }
      ];
      for (var i = 0; i < levels.length; i++) {
        var lv = levels[i];
        var r = medalCase(lv.before, "n1", lv.target, lv.next, { medals: [] });
        try {
          assert(r.st.medals.indexOf(lv.medal) !== -1, lv.target + ": медаль " + lv.medal);
          click(q(r.host, ".fg-next"), "Дальше");
          var sc = tid(r.host, "hero-scene-level");
          assert(sc, lv.target + ": сцена Герасима");
          assert(tid(r.host, "hero-level-title").textContent.indexOf(lv.title) !== -1, lv.target + ": заголовок " + lv.title);
          eq(tid(r.host, "hero-level-medal-name").textContent, lv.name, lv.target + ": имя медали");
          click(tid(r.host, "hero-level-ok"), "Закрыть сцену");
          eq(F.App.getCurrent().exerciseId, lv.next, lv.target + ": после сцены следующее задание");
        } finally {
          try { F.App.destroy(); } catch (e) {}
          removeHost(r.host);
        }
      }

      // 25-е: приз-экран, без «n1:5» и без сцены уровня
      var host = makeHost();
      var st = baseState({});
      st.settings.voice = false; st.settings.sound = false;
      fillCompleted(st, "n1", (function () { var a = []; for (var k = 1; k <= 24; k++) a.push(k); return a; })());
      try {
        F.App.init({ root: host, state: st });
        st.series = { sectionId: "n1", ids: ["n1-25"], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
        F.App.showScreen("exercise", { sectionId: "n1", id: "n1-25" });
        answerCorrect(host, F.App.getCurrent().instance);
        click(q(host, ".fg-next"), "Дальше");
        assert(tid(host, "screen-prize"), "после 25-го — экран приза");
        assert(!tid(host, "hero-scene-level"), "сцены уровня на 25-м нет");
        assert(st.medals.indexOf("n1:5") === -1, "медали n1:5 нет (25-е — приз раздела)");
        assert(st.prizes.indexOf("prize_veterok") !== -1, "приз раздела выдан как раньше");
        assert(F.Economy.verify(st).ok, "verify после 25-го: " + F.Economy.verify(st).errors.join("; "));
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }

      // повтор уже полученной медали не дублирует и не показывает сцену
      var host2 = makeHost();
      var st2 = baseState({});
      st2.settings.voice = false; st2.settings.sound = false;
      fillCompleted(st2, "n1", [1, 2, 3, 4, 5]);
      st2.medals = ["n1:1"];
      var coinsBefore = st2.coins;
      var ledgerBefore = st2.ledger.length;
      var pendBefore = st2.pendingCoins.length;
      try {
        F.App.init({ root: host2, state: st2 });
        st2.series = { sectionId: "n1", ids: ["n1-05"], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
        F.App.showScreen("exercise", { sectionId: "n1", id: "n1-05", repeat: true });
        answerCorrect(host2, F.App.getCurrent().instance);
        eq(st2.medals.filter(function (x) { return x === "n1:1"; }).length, 1, "медаль не задвоилась");
        click(q(host2, ".fg-next"), "Дальше");
        assert(!tid(host2, "hero-scene-level"), "на повторе сцены уровня нет");
        eq(st2.medals.length, 1, "медалей по-прежнему 1");
        assert(st2.pendingCoins.length > pendBefore, "повтор начисляется как раньше (pending-кусочки)");
        assert(st2.ledger.length >= ledgerBefore, "журнал не пострадал");
        eq(st2.coins, coinsBefore, "монеты не изменились до сбора");
        assert(st2.pendingCoins.length >= 2, "повтор дал кусочки награды");
        assert(F.Economy.verify(st2).ok, "verify после повтора");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host2);
      }
    });
  });

  test("M9-3 медали: sanitize/import/export, мусор отбрасывается, старые сохранения без medals, альбом и меню", function () {
    var st = F.Storage.defaultState();
    assert(Array.isArray(st.medals) && st.medals.length === 0, "defaultState: medals пуст");
    // sanitize
    var dirty = F.Storage.defaultState();
    dirty.medals = ["n1:1", "bad", 42, "n1:1", "zz:2", "n1:5", "n1:0", "a:2", null, { x: 1 }, "n1:4"];
    var cleaned = F.Storage.sanitize(dirty);
    eq(cleaned.medals.join(","), "n1:1,a:2,n1:4", "sanitize: известные разделы, уровни 1..4, без дублей и мусора");
    var noMedals = F.Storage.defaultState();
    delete noMedals.medals;
    eq(F.Storage.sanitize(noMedals).medals.length, 0, "старое состояние без medals → []");
    // export/import roundtrip
    var s2 = baseState({});
    s2.medals = ["n1:1", "a:2"];
    var json = F.Storage.exportJSON(s2);
    assert(json.indexOf('"medals"') !== -1 && json.indexOf("n1:1") !== -1, "export содержит medals");
    var imp = F.Storage.importJSON(json);
    eq(imp.medals.join(","), "n1:1,a:2", "import сохранил medals");
    assert(F.Economy.verify(imp).ok, "verify импорта с медалями");
    eq(imp.coins, s2.coins, "монеты не изменились");
    // старый файл без medals
    var oldObj = JSON.parse(json);
    delete oldObj.medals;
    var impOld = F.Storage.importJSON(JSON.stringify(oldObj));
    eq(impOld.medals.length, 0, "старое сохранение без medals импортируется → []");
    // мусор в medals при импорте отбрасывается
    var junkObj = JSON.parse(json);
    junkObj.medals = ["n1:1", "мусор", 7, "zz:9", "n1:1", "n1:3"];
    var impJunk = F.Storage.importJSON(JSON.stringify(junkObj));
    eq(impJunk.medals.join(","), "n1:1,n1:3", "import отбрасывает мусор в medals");
    // не-массив medals — понятная русская ошибка
    var badObj = JSON.parse(json);
    badObj.medals = "n1:1";
    var threw = false;
    try { F.Storage.importJSON(JSON.stringify(badObj)); } catch (eB) { threw = true; assert(/медал/i.test(eB.message), "русская ошибка про медали: " + eB.message); }
    assert(threw, "не-массив medals отклоняется");

    // альбом: пусто и с медалями
    var host = makeHost();
    try {
      var stEmpty = baseState({});
      F.App.init({ root: host, state: stEmpty });
      F.App.showScreen("album");
      assert(tid(host, "album-medals"), "блок медалей в альбоме");
      assert(tid(host, "album-medals-empty") && tid(host, "album-medals-empty").textContent.indexOf("Пока нет медалей") !== -1, "пусто — «Пока нет медалей»");
      F.App.destroy();
      var stM = baseState({ medals: ["n1:1", "n1:2", "a:4"] });
      fillCompleted(stM, "n1", [1, 2, 3, 4, 5]);
      F.App.init({ root: host, state: stM });
      F.App.showScreen("album");
      assert(tid(host, "album-medal-n1-1"), "карточка медали n1:1");
      assert(tid(host, "album-medal-a-4"), "карточка медали a:4");
      var card = tid(host, "album-medal-n1-1");
      assert(card.textContent.indexOf("Медаль «Первые пять»") !== -1, "название медали в альбоме");
      assert(card.textContent.indexOf("Раздел «а»") !== -1, "раздел на карточке");
      eq(stM.medals.length, 3, "альбом не меняет state.medals");
      F.App.showScreen("menu");
      assert(tid(host, "menu-note").textContent.indexOf("медалей: 3") !== -1, "счётчик медалей в статистике меню: " + tid(host, "menu-note").textContent);
      assert(tid(host, "menu-note").textContent.indexOf("Монетки:") !== -1, "статистика монет сохранена");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
    }
  });

  // ======================= 6. Разнообразие празднования =======================

  test("M9-3 празднование: ≥3 варианта текста за 20 верных ответов, искры/анимация ≤1 c, полоса серии, reduced motion", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var texts = {};
        var variants = {};
        for (var i = 0; i < 20; i++) {
          var box = makeHost();
          try {
            var rec = mountChoiceUI(box);
            click(q(box, '.fg-option[data-option-id="o2"]'), "верный ответ");
            var cel = q(box, ".fg-celebrate");
            assert(cel && !cel.hidden, "праздник показан");
            var txt = q(box, ".fg-celebrate-text").textContent;
            texts[txt] = (texts[txt] || 0) + 1;
            variants[cel.getAttribute("data-variant")] = true;
            assert(qa(cel, ".fg-spark").length === 6, "искры-конфетти есть");
            assert(q(box, ".fg-celebrate-coin").textContent.length > 3, "подпись праздника");
            assert(!/Награда|монет/i.test(q(box, ".fg-celebrate-coin").textContent), "в плашке движка нет суммы награды");
            assert(q(box, ".fg-next") && !q(box, ".fg-next").disabled, "«Дальше» доступна сразу");
            var dur = parseFloat(window.getComputedStyle(q(box, ".fg-spark")).animationDuration) || 0;
            assert(dur > 0 && dur <= 1, "искры ≤1 c: " + dur);
            var celDur = parseFloat(window.getComputedStyle(cel).animationDuration) || 0;
            assert(celDur <= 1, "праздник ≤1 c: " + celDur);
            rec.api.destroy();
          } finally { removeHost(box); }
        }
        var distinct = Object.keys(texts);
        assert(distinct.length >= 3, "не менее 3 вариантов текста за 20 ответов: " + distinct.join(" | "));
        assert(Object.keys(variants).length >= 3, "не менее 3 визуальных вариантов: " + Object.keys(variants).join(","));
        ["Молодец!", "Верно!", "Ух ты!", "Здорово!"].forEach(function (t) {
          assert(texts[t] >= 1, "встречается вариант «" + t + "»: " + JSON.stringify(texts));
        });

        // серия из 3: полоса серии и существующая streak-реплика
        var h2 = makeHost();
        var st = baseState({});
        st.settings.voice = false; st.settings.sound = false;
        try {
          F.App.init({ root: h2, state: st });
          st.series = { sectionId: "n1", ids: ["n1-01", "n1-02", "n1-03"], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
          F.App.showScreen("exercise", { sectionId: "n1", id: "n1-01" });
          answerCorrect(h2, F.App.getCurrent().instance);
          eq(AppStreak(), 1, "серия 1");
          click(q(h2, ".fg-next"), "Дальше");
          answerCorrect(h2, F.App.getCurrent().instance);
          eq(AppStreak(), 2, "серия 2");
          click(q(h2, ".fg-next"), "Дальше");
          answerCorrect(h2, F.App.getCurrent().instance);
          eq(AppStreak(), 3, "серия 3");
          var strip = tid(h2, "celebrate-streak");
          assert(strip && strip.getAttribute("data-streak") === "3", "полоса серии 3");
          assert(qa(strip, ".fg-streak-dot.is-on").length === 3, "3 заполненные точки");
          var streakHook = tid(h2, "exercise-reward");
          assert(streakHook && streakHook.getAttribute("data-streak-line"), "существующая streak-реплика показана (data-streak-line)");
        } finally {
          try { F.App.destroy(); } catch (e) {}
          removeHost(h2);
        }

        // reduced motion: без анимаций, праздник статичен
        var h3 = makeHost("reduced-motion");
        try {
          var rec3 = mountChoiceUI(h3);
          click(q(h3, '.fg-option[data-option-id="o2"]'), "верный ответ");
          var cel3 = q(h3, ".fg-celebrate");
          assert(cel3 && !cel3.hidden, "reduced motion: праздник есть");
          eq(window.getComputedStyle(cel3).animationName, "none", "reduced motion: без анимации плашки");
          eq(window.getComputedStyle(q(h3, ".fg-spark")).display, "none", "reduced motion: искры скрыты");
          assert(!q(h3, ".fg-next").disabled, "reduced motion: «Дальше» доступна");
          rec3.api.destroy();
        } finally { removeHost(h3); }
      } finally {
        removeHost(host);
      }
    });
  });

  function AppStreak() {
    try { return F.App._streak || 0; } catch (e) { return 0; }
  }

  // ======================= 7. Фишки движков =======================

  test("M9-3 фишки: bubbles лопает, choice-токены, корзина multi, бегунок sequence, линии и иконки pairs", function () {
    withAssets(MOCK_ASSETS, function () {
      // choice bubbles
      var h1 = makeHost();
      try {
        var bubblesInst = {
          mode: "choice", skin: "bubbles", prompt: "Выбери 4",
          options: [{ id: "o1", label: "3" }, { id: "o2", label: "4" }, { id: "o3", label: "5" }], answerId: "o2"
        };
        var rec1 = mountChoiceUI(h1, { id: "x-01", title: "Пузырьки" }, bubblesInst);
        var b1 = q(h1, '.fg-option[data-option-id="o1"]');
        eq(b1.getAttribute("data-fun-mech"), "bubble", "пузырь помечен");
        click(b1, "клик по пузырю");
        assert(b1.classList.contains("fg-bubble-pop"), "пузырь лопает при клике");
        rec1.api.destroy();
      } finally { removeHost(h1); }

      // choice other — токены
      var h2 = makeHost();
      try {
        var tokenInst = {
          mode: "choice", skin: "choice", prompt: "Выбери 2",
          options: [{ id: "o1", label: "1" }, { id: "o2", label: "2" }, { id: "o3", label: "3" }], answerId: "o2"
        };
        var rec2 = mountChoiceUI(h2, { id: "x-02", title: "Токены" }, tokenInst);
        var b2 = q(h2, '.fg-option[data-option-id="o1"]');
        eq(b2.getAttribute("data-fun-mech"), "token", "токен помечен");
        assert(b2.classList.contains("fg-token"), "класс крупной кнопки-токена");
        click(b2, "клик по токену");
        assert(b2.classList.contains("fg-token-press"), "токен нажимается");
        rec2.api.destroy();
      } finally { removeHost(h2); }

      // multi — корзина
      var h3 = makeHost();
      try {
        var multiInst = {
          mode: "multi", skin: "choice", prompt: "Выбери чётные",
          options: [{ id: "o1", label: "2" }, { id: "o2", label: "3" }, { id: "o3", label: "4" }],
          correctIds: ["o1", "o3"]
        };
        var rec3 = mountChoiceUI(h3, { id: "x-03", title: "Корзина" }, multiInst);
        var basket = tid(h3, "multi-basket");
        assert(basket, "корзина есть");
        eq(basket.getAttribute("data-count"), "0", "корзина пуста");
        click(q(h3, '.fg-option[data-option-id="o1"]'), "выбрать 2");
        eq(basket.getAttribute("data-count"), "1", "в корзине 1");
        assert(basket.textContent.indexOf("1") !== -1, "текст корзины обновлён");
        click(q(h3, '.fg-option[data-option-id="o3"]'), "выбрать 4");
        eq(basket.getAttribute("data-count"), "2", "в корзине 2");
        click(q(h3, ".fg-multi-check"), "Проверить");
        assert(basket.classList.contains("fg-basket-full"), "верная корзина подсвечена");
        assert(rec3.complete.length === 1 && rec3.complete[0].firstTry === true, "логика ответа multi прежняя");
        rec3.api.destroy();
      } finally { removeHost(h3); }

      // sequence — бегунок на дорожке
      var h4 = makeHost();
      try {
        var exSeq = F.Content.getExercise("n1-03");
        var instSeq = exSeq.generate(F.Util.rng(11));
        var rec4 = mountChoiceUI(h4, exSeq, instSeq);
        var runner = q(h4, ".fg-seq-runner");
        assert(runner, "бегунок на дорожке есть");
        eq(runner.getAttribute("data-char"), "char/train", "бегунок — паровозик темы («Поезд» → char/train)");
        eq(runner.getAttribute("data-progress"), "0", "старт: прогресс 0");
        var left0 = runner.style.left;
        // ставим первую карточку в первый пустой слот
        var slot = null, expected = null;
        for (var i = 0; i < instSeq.slots.length; i++) {
          if (instSeq.slots[i].fixed === null) { slot = instSeq.slots[i]; break; }
        }
        var card = null;
        for (var c = 0; c < instSeq.cards.length; c++) {
          if (instSeq.cards[c].value === slot.expected) { card = instSeq.cards[c]; break; }
        }
        click(q(h4, '.fg-card[data-card-id="' + card.id + '"]'), "карточка");
        click(q(h4, '.fg-slot[data-slot-id="' + slot.id + '"]'), "слот");
        eq(runner.getAttribute("data-progress"), "1", "прогресс 1");
        assert(runner.style.left && runner.style.left !== left0, "бегунок сдвинулся по дорожке");
        assert(q(h4, ".fg-seq-slots").getAttribute("data-seq-progress") === "1", "data-seq-progress");
        rec4.api.destroy();
      } finally { removeHost(h4); }

      // pairs — иконки + линии
      var h5 = makeHost();
      try {
        var exPairs = F.Content.getExercise("d-20");
        var instPairs = exPairs.generate(F.Util.rng(5));
        var rec5 = mountChoiceUI(h5, exPairs, instPairs);
        var icons = qa(h5, ".fg-pair-icon");
        var cards = qa(h5, ".fg-pair-card");
        assert(icons.length === cards.length && icons.length >= 4, "у каждой карточки пары есть иконка: " + icons.length + "/" + cards.length);
        assert(q(h5, ".fg-pairs-lines"), "слой соединительных линий есть");
        var lid = instPairs.left[0].id;
        var rid = instPairs.pairs[lid];
        click(q(h5, '.fg-pair-card[data-side="left"][data-id="' + lid + '"]'), "левая");
        click(q(h5, '.fg-pair-card[data-side="right"][data-id="' + rid + '"]'), "правая");
        var lines = qa(h5, ".fg-pair-line");
        assert(lines.length === 1, "соединительная линия нарисована для верной пары: " + lines.length);
        rec5.api.destroy();
      } finally { removeHost(h5); }
    });
  });

  // ======================= 8. Голос рубежей =======================

  test("M9-3 голос: новые фразы рубежей в банке (только eugene), счётчики обновлены", function () {
    var V = window.FERMA_VOICE;
    assert(V && V.manifest && V.clips, "FERMA_VOICE есть");
    var expected = {
      "reward/level1": "Пять заданий позади! Держи медаль!",
      "reward/level2": "Десять заданий позади! Отлично!",
      "reward/level3": "Пятнадцать заданий позади! Ты молодец!",
      "reward/level4": "Двадцать заданий позади! Ещё чуть-чуть!"
    };
    var rewardCount = 0;
    for (var k in V.manifest) {
      if (!Object.prototype.hasOwnProperty.call(V.manifest, k)) continue;
      var e = V.manifest[k];
      eq(e.speaker, "eugene", "speaker " + k);
      if (e.kind === "reward") rewardCount++;
    }
    eq(rewardCount, 9, "reward-клипов 9 (5 прежних + 4 рубежа)");
    eq(V.meta.tasks.reward, 9, "meta.tasks.reward = 9");
    for (var key in expected) {
      if (!Object.prototype.hasOwnProperty.call(expected, key)) continue;
      var entry = V.manifest[key];
      assert(entry, "клип " + key);
      eq(entry.kind, "reward", key + ": kind reward");
      eq(entry.speaker, "eugene", key + ": голос eugene");
      eq(entry.text, expected[key], key + ": текст");
      assert(typeof V.clips[key] === "string" && V.clips[key].indexOf("data:audio/mpeg;base64,") === 0, key + ": data URI");
      assert(typeof entry.sha256 === "string" && entry.sha256.length === 64, key + ": sha256");
      assert(F.Audio && typeof F.Audio.hasVoice === "function" && F.Audio.hasVoice(expected[key]), "hasVoice по тексту " + key);
    }
    // F.Fun указывает на те же ключи
    eq(F.Fun.medalVoice("n1:1"), "reward/level1", "n1:1 → reward/level1");
    eq(F.Fun.medalVoice("n1:4"), "reward/level4", "n1:4 → reward/level4");
  });
})();
