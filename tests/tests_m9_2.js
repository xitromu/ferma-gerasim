(function () {
  "use strict";

  var F = window.Ferma = window.Ferma || {};
  var T = window.FermaTests = window.FermaTests || [];

  function test(name, fn) { T.push({ name: name, fn: fn }); }
  function assert(cond, msg) { if (!cond) throw new Error(msg || "условие не выполнено"); }
  function eq(a, b, msg) { if (a !== b) throw new Error((msg || "сравнение") + ": ожидалось " + JSON.stringify(b) + ", получено " + JSON.stringify(a)); }
  function near(a, b, d, msg) { if (Math.abs(a - b) > d) throw new Error((msg || "близко") + ": " + a + " vs " + b + " (±" + d + ")"); }
  function q(root, sel) { return root.querySelector(sel); }
  function qa(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function tid(root, id) { return root.querySelector('[data-testid="' + id + '"]'); }
  function click(node, msg) { assert(node, msg || "элемент для клика не найден"); node.click(); }

  var TINY_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

  function makeHost(cls) {
    var d = document.createElement("div");
    d.className = "fg-test-host app-test-host" + (cls ? " " + cls : "");
    document.body.appendChild(d);
    return d;
  }
  function removeHost(d) { if (d && d.parentNode) d.parentNode.removeChild(d); }

  function forceHost(W, H) {
    var cls = "m92-force-" + W + "x" + H;
    var css = "." + cls + " .app-screen { height: " + H + "px !important; min-height: " + H + "px !important; }";
    var style = addStyle(css);
    var host = makeHost(cls);
    host.style.width = W + "px";
    host.style.height = H + "px";
    host.style.overflow = "hidden";
    return { host: host, style: style };
  }

  function addStyle(css) {
    var s = document.createElement("style");
    s.textContent = css;
    document.head.appendChild(s);
    return s;
  }

  function baseState(extra) {
    var st = F.Storage.defaultState();
    st.daily = { giftDate: F.Util.localDate(Date.now()), giftAmount: 50, walkDate: "", walkEarned: 0 };
    st.ledger.push({ id: "gift:" + st.daily.giftDate, type: "gift", amount: 50, ts: Date.now(), date: st.daily.giftDate });
    st.coins = 50;
    st.unlockedZones = ["home", "pen", "well", "coop", "field", "pond", "ambarn",
      "cowshed", "tractor", "stable", "doghouse", "garden", "apiary"];
    st.owned = st.owned || {};
    if (extra && extra.owned) for (var k in extra.owned) if (Object.prototype.hasOwnProperty.call(extra.owned, k)) st.owned[k] = extra.owned[k];
    return st;
  }

  function withAssets(assets, fn) {
    var had = Object.prototype.hasOwnProperty.call(window, "FERMA_ASSETS");
    var old = window.FERMA_ASSETS;
    window.FERMA_ASSETS = assets || undefined;
    try { return fn(); }
    finally {
      if (had) window.FERMA_ASSETS = old;
      else { try { delete window.FERMA_ASSETS; } catch (e) { window.FERMA_ASSETS = undefined; } }
    }
  }

  function openExercise(st, sec, id) {
    st.series = { sectionId: sec, ids: [id], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
    F.App.showScreen("exercise", { sectionId: sec, id: id });
  }

  function rect(el) { return el.getBoundingClientRect(); }
  function colCount(els) {
    var lefts = {};
    for (var i = 0; i < els.length; i++) {
      var r = els[i].getBoundingClientRect();
      if (r.width > 0) lefts[Math.round(r.left)] = true;
    }
    return Object.keys(lefts).length;
  }

  // ---------- Загон: сцена-хозяин, компактная панель ----------

  test("M9-2 загон: сцена заполняет экран (≥95%), топбар-оверлей ≤58, кнопки компактные и в экране (1280×720)", function () {
    var st = baseState({ owned: { sheep_romashka: 1, goat: 1, feeder: 1 } });
    var fh = forceHost(1280, 720);
    var host = fh.host;
    try {
      F.App.init({ root: host, state: st });
      F.App.showScreen("pen");
      var H0 = rect(host);
      var screen = tid(host, "screen-pen");
      var scene = tid(host, "pen-scene");
      var canvas = tid(host, "pen-canvas");
      var topbar = q(host, ".app-topbar");
      var sRect = rect(screen), scRect = rect(scene), cRect = rect(canvas), tbRect = rect(topbar);
      assert(Math.round(sRect.width) === 1280 && Math.round(sRect.height) === 720, "экран 1280×720: " + sRect.width + "×" + sRect.height);
      var share = (scRect.width * scRect.height) / (1280 * 720);
      assert(share >= 0.95, "сцена ≥ 95% площади экрана: " + share.toFixed(3));
      assert(cRect.width >= scRect.width - 2 && cRect.height >= scRect.height - 2, "canvas заполняет сцену");
      assert(tbRect.height <= 58, "топбар ≤ 58 px: " + tbRect.height);
      assert(tbRect.top <= H0.top + 2 && tbRect.width >= 1200, "топбар-оверлей поверх сцены во всю ширину");
      assert(scRect.top <= tbRect.bottom, "сцена уходит под топбар");
      assert(screen.scrollWidth <= screen.clientWidth + 1, "нет горизонтальной прокрутки");
      assert(screen.scrollHeight <= screen.clientHeight + 1, "нет вертикальной прокрутки");

      var ids = ["pen-edit-btn", "pen-auto-btn", "pen-reset-btn", "pen-shop-btn", "pen-feed-btn"];
      var panel = tid(host, "pen-edit-panel");
      var pRect = rect(panel);
      for (var i = 0; i < ids.length; i++) {
        var b = tid(host, ids[i]);
        assert(b, "кнопка " + ids[i]);
        var r = rect(b);
        assert(r.height >= 55.5 && r.height <= 66, ids[i] + ": высота 56–66 px: " + r.height);
        assert(r.bottom <= H0.top + 720 && r.top >= H0.top + 600, ids[i] + ": в нижней плавающей панели");
      }
      assert(pRect.width <= 760, "панель компактная, по тексту (≤760 px): " + pRect.width);
      assert(pRect.bottom <= H0.top + 720 && pRect.top >= H0.top + 620, "панель у нижнего края экрана");

      var owned = tid(host, "pen-owned-panel");
      var oRect = rect(owned);
      assert(oRect.height <= 62, "лента «Куплено в загоне» тонкая (≤62 px): " + oRect.height);
      assert(oRect.bottom <= pRect.top + 1, "лента над панелью кнопок");
      var hint = tid(host, "pen-edit-hint");
      var hRect = rect(hint);
      assert(hRect.bottom <= oRect.top + 1, "подсказка-чип над лентой");
      assert(hRect.top >= scRect.top && hRect.bottom <= scRect.bottom, "подсказка внутри сцены");
      assert(tid(host, "pen-chip-sheep_romashka#1"), "чип Ромашки в ленте");
      var view = F.App.getView();
      var dbg = view.getDebugState();
      near(dbg.viewRect.w, cRect.width, 1.5, "мир загона растянут на всю ширину canvas");
      near(dbg.viewRect.h, cRect.height, 1.5, "мир загона растянут на всю высоту canvas");
      // крупные звери: спрайт овцы ~120–180 px по высоте на 1280×720 (масштаб от canvas)
      var sheepH = Math.min(cRect.height * 0.25, cRect.width * 0.24);
      assert(sheepH >= 120 && sheepH <= 180, "овца крупная (~120–180 px): " + sheepH);
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      if (fh.style.parentNode) fh.style.parentNode.removeChild(fh.style);
    }
  });

  test("M9-2 загон 390×844: без прокрутки, панель 2 ряда ≤370, всё в экране", function () {
    var fh = forceHost(390, 844);
    var host = fh.host;
    try {
      var H0 = rect(host);
      var st = baseState({ owned: { sheep_romashka: 1, goat: 1, sheep_ram: 1, feeder: 1 } });
      F.App.init({ root: host, state: st });
      F.App.showScreen("pen");
      var screen = tid(host, "screen-pen");
      var scene = tid(host, "pen-scene");
      var sRect = rect(screen), scRect = rect(scene);
      assert(Math.round(sRect.width) === 390, "ширина 390");
      assert(scRect.height >= 844 - 2, "сцена на всю высоту: " + scRect.height);
      assert(screen.scrollWidth <= 391 && screen.scrollHeight <= 845, "без прокрутки");
      assert(host.scrollWidth <= 391, "хост без горизонтальной прокрутки");
      var panel = tid(host, "pen-edit-panel");
      var pRect = rect(panel);
      assert(pRect.left >= H0.left - 1 && pRect.right <= H0.right + 1, "панель в пределах 390: " + pRect.left + ".." + pRect.right);
      assert(pRect.bottom <= H0.top + 844 && pRect.height <= 140, "панель внизу, не выше 140 px");
      var ids = ["pen-edit-btn", "pen-auto-btn", "pen-reset-btn", "pen-shop-btn", "pen-feed-btn"];
      for (var i = 0; i < ids.length; i++) {
        var r = rect(tid(host, ids[i]));
        assert(r.height >= 48, ids[i] + ": ≥48 px на телефоне: " + r.height);
        assert(r.left >= H0.left - 1 && r.right <= H0.right + 1, ids[i] + ": в экране");
        assert(r.bottom <= H0.top + 844, ids[i] + ": в экране по высоте");
      }
      var owned = tid(host, "pen-owned-panel");
      var oRect = rect(owned);
      assert(oRect.height <= 62, "лента «Куплено» тонкая: " + oRect.height);
      assert(oRect.bottom <= pRect.top + 1, "лента над панелью");
      assert(oRect.right <= H0.right + 1, "лента в пределах экрана: " + oRect.right);
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      if (fh.style.parentNode) fh.style.parentNode.removeChild(fh.style);
    }
  });

  // ---------- Зона: полноэкранная иллюстрация ----------

  test("M9-2 зона: сцена во весь экран, шапка под топбаром (static), панель компактная (1280×720 и 390×844)", function () {
    var sizes = [[1280, 720], [390, 844]];
    sizes.forEach(function (spec) {
      var W = spec[0], H = spec[1];
      var fh = forceHost(W, H);
      var host = fh.host;
      try {
        var H0 = rect(host);
        var st = baseState({ owned: { hen: 1, chick: 2, coop_perch: 1, coop_lamp: 1 } });
        F.App.init({ root: host, state: st });
        F.App.showScreen("zone", { zoneId: "coop" });
        var screen = tid(host, "screen-zone");
        var scene = tid(host, "zone-scene");
        var canvas = tid(host, "zone-canvas");
        var header = tid(host, "zone-header");
        var topbar = q(host, ".app-topbar");
        var sRect = rect(screen), scRect = rect(scene), cRect = rect(canvas), hRect = rect(header), tbRect = rect(topbar);
        var share = (scRect.width * scRect.height) / (W * H);
        assert(share >= 0.95, "сцена зоны " + W + "×" + H + " ≥ 95%: " + share.toFixed(3));
        assert(cRect.width >= scRect.width - 2 && cRect.height >= scRect.height - 2, "canvas заполняет сцену зоны");
        assert(tbRect.height <= 58, "топбар ≤ 58 px: " + tbRect.height);
        assert(hRect.top >= tbRect.bottom - 1, "шапка зоны под топбаром");
        eq(window.getComputedStyle(header).position, "static", "шапка в потоке");
        assert(screen.scrollWidth <= screen.clientWidth + 1, "нет горизонтальной прокрутки " + W);
        assert(screen.scrollHeight <= screen.clientHeight + 1, "нет вертикальной прокрутки " + W);
        assert(tid(host, "zone-name").textContent.indexOf("Курятник") !== -1, "название зоны в шапке");
        assert(tid(host, "zone-level").textContent.indexOf("Уровень зоны") !== -1, "уровень в шапке");
        assert(tid(host, "zone-animal-hen"), "чип животного в ленте");
        assert(tid(host, "zone-upgrade-coop_perch"), "чип улучшения в ленте");
        var actions = tid(host, "zone-actions");
        var aRect = rect(actions);
        assert(aRect.bottom <= H0.top + H && aRect.top >= H0.top + H - 110, "панель кнопок зоны у нижнего края: " + aRect.top + ".." + aRect.bottom);
        var btns = qa(actions, "button");
        assert(btns.length >= 2, "кнопки зоны есть");
        btns.forEach(function (b) {
          var r = rect(b);
          assert(r.height >= 48, "кнопка зоны ≥48 px: " + b.textContent + " " + r.height);
          assert(r.left >= H0.left - 1 && r.right <= H0.right + 1, "кнопка зоны в экране: " + b.textContent);
        });
        var chips = q(host, ".app-zone-chips");
        var chRect = rect(chips);
        assert(chRect.top >= hRect.bottom - 1, "лента чипов под шапкой");
        assert(chRect.right <= H0.right + 1, "лента чипов не шире экрана");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
        if (fh.style.parentNode) fh.style.parentNode.removeChild(fh.style);
      }
    });
  });

  // ---------- Меню: живописный фон и компактная панель ----------

  test("M9-2 меню: фон-иллюстрация на весь экран, компактная панель 2 колонки, без прокрутки (1280×720 и 390×844)", function () {
    var assets = { "ui/gerasim_hero": TINY_PNG };
    withAssets(assets, function () {
      var sizes = [[1280, 720], [390, 844]];
      sizes.forEach(function (spec) {
        var W = spec[0], H = spec[1];
        var fh = forceHost(W, H);
        var host = fh.host;
        try {
          var H0 = rect(host);
          F.App.init({ root: host, state: baseState({}) });
          var screen = tid(host, "screen-menu");
          assert(screen, "экран меню");
          var bg = q(host, ".menu-bg");
          assert(bg, "фон-слой меню");
          assert(bg.style.backgroundImage.indexOf(TINY_PNG) !== -1, "фон меню — иллюстрация из FERMA_ASSETS");
          var bgR = rect(bg);
          assert(bgR.width >= W - 1 && bgR.height >= H - 1, "фон на весь экран " + W + "×" + H + ": " + bgR.width + "×" + bgR.height);
          var panel = q(host, ".menu-panel");
          var pR = rect(panel);
          assert(pR.top >= H0.top - 1 && pR.bottom <= H0.top + H + 1, "панель в экране: " + pR.top + ".." + pR.bottom);
          assert(pR.width <= Math.min(620, W), "панель компактная: " + pR.width);
          assert(screen.scrollHeight <= H + 1, "нет прокрутки меню " + W + ": " + screen.scrollHeight);
          assert(screen.scrollWidth <= W + 1, "нет горизонтальной прокрутки меню " + W);
          var cont = tid(host, "menu-continue");
          var cR = rect(cont);
          assert(cR.height >= 56 && cR.width >= pR.width - 60, "Продолжить/Начать — широкая primary");
          ["menu-farm", "menu-sections", "menu-album", "menu-settings", "menu-adults", "menu-rest", "menu-abacus"].forEach(function (id) {
            var b = tid(host, id);
            assert(b, "кнопка " + id);
            var r = rect(b);
            assert(r.height >= 52, id + ": высота ≥52 px: " + r.height);
            assert(r.bottom <= H0.top + H && r.left >= H0.left - 1 && r.right <= H0.right + 1, id + ": в экране");
          });
          var farmR = rect(tid(host, "menu-farm"));
          var secR = rect(tid(host, "menu-sections"));
          assert(Math.abs(farmR.top - secR.top) <= 1, "Ферма и Задания в одной строке (2 колонки)");
          assert(Math.abs(farmR.width - secR.width) <= 2, "колонки равной ширины");
          assert(tid(host, "menu-title").textContent.indexOf("Ферма Герасима") !== -1, "название");
          assert(q(host, ".menu-emblem img.menu-emblem-img"), "эмблема-портрет");
          assert(tid(host, "menu-note").textContent.length > 4, "статистика мелко внизу");
        } finally {
          try { F.App.destroy(); } catch (e) {}
          removeHost(host);
          if (fh.style.parentNode) fh.style.parentNode.removeChild(fh.style);
        }
      });
    });
  });

  // ---------- Разделы: плотная сетка 3 / 2 колонки ----------

  test("M9-2 разделы: 3 колонки на 1280 (все 9 карточек в экране), 2 колонки на 390", function () {
    var st = baseState({});
    var host = makeHost();
    host.style.width = "1280px";
    host.style.height = "720px";
    host.style.overflow = "hidden";
    try {
      F.App.init({ root: host, state: st });
      F.App.showScreen("sections");
      var cards = qa(host, ".section-card");
      eq(cards.length, 9, "9 карточек разделов");
      var cols = colCount(cards);
      eq(cols, 3, "3 колонки на 1280");
      var maxB = 0;
      cards.forEach(function (c) { var r = rect(c); if (r.bottom > maxB) maxB = r.bottom; });
      assert(maxB <= rect(host).top + 720.5, "все 9 карточек в экране 720 px: " + Math.round(maxB - rect(host).top));
      var screen = tid(host, "screen-sections");
      assert(screen.scrollWidth <= screen.clientWidth + 1, "нет горизонтальной прокрутки");
      var sb = tid(host, "section-start-a");
      assert(rect(sb).height >= 48, "кнопка раздела ≥48 px");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
    }
    var host2 = makeHost();
    host2.style.width = "390px";
    host2.style.height = "844px";
    host2.style.overflow = "hidden";
    try {
      F.App.init({ root: host2, state: st });
      F.App.showScreen("sections");
      var cards2 = qa(host2, ".section-card");
      eq(colCount(cards2), 2, "2 колонки на 390");
      var screen2 = tid(host2, "screen-sections");
      assert(screen2.scrollWidth <= screen2.clientWidth + 1, "390: нет горизонтальной прокрутки");
      assert(host2.scrollWidth <= 391, "хост 390 без горизонтальной прокрутки");
      assert(cards2[0].getBoundingClientRect().width >= 150, "карточка на 390 не уже 150 px");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host2);
    }
  });

  // ---------- Магазин и альбом: плотные сетки ----------

  test("M9-2 магазин: 4–5 колонок на 1280, 2 на 390, покупка ≥64; альбом плотный", function () {
    var st = baseState({ owned: { sheep_romashka: 1, goat: 1, hen: 1, chick: 1 } });
    var host = makeHost();
    host.style.width = "1280px";
    host.style.height = "720px";
    host.style.overflow = "hidden";
    try {
      F.App.init({ root: host, state: st });
      F.App.showScreen("shop", { from: "farm" });
      var cards = qa(host, ".shop-card");
      assert(cards.length >= 6, "карточки магазина есть");
      var cols = colCount(cards.slice(0, 10));
      assert(cols >= 4 && cols <= 5, "4–5 колонок магазина на 1280: " + cols);
      click(tid(host, "shop-cat-upgrade"), "Постройки и улучшения");
      var buy = tid(host, "shop-buy-bell");
      assert(buy && rect(buy).height >= 63.5, "кнопка Купить ≥64 px: " + (buy && rect(buy).height));
      click(tid(host, "shop-cat-animal"), "Животные");
      var screen = tid(host, "screen-shop");
      assert(screen.scrollWidth <= screen.clientWidth + 1, "магазин без горизонтальной прокрутки");
      var tabH = rect(tid(host, "shop-cat-animal")).height;
      assert(tabH <= 52, "вкладки-чипы компактные (≤52 px): " + tabH);

      F.App.showScreen("album");
      var agrid = q(host, ".album-grid:not(.album-prizes-grid)");
      assert(agrid, "сетка зверей в альбоме");
      var aCols = window.getComputedStyle(agrid).gridTemplateColumns.split(" ").length;
      assert(aCols >= 4, "альбом: ≥4 колонок зверей на 1280: " + aCols);
      var prizes = qa(host, ".album-prize");
      var tops = {};
      prizes.forEach(function (p) { tops[Math.round(p.getBoundingClientRect().top)] = true; });
      assert(Object.keys(tops).length <= 2, "9 призов в 1–2 ряда: " + Object.keys(tops).length);
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
    }
    var host2 = makeHost();
    host2.style.width = "390px";
    host2.style.height = "844px";
    host2.style.overflow = "hidden";
    try {
      F.App.init({ root: host2, state: st });
      F.App.showScreen("shop", { from: "farm" });
      var cols2 = colCount(qa(host2, ".shop-card").slice(0, 6));
      eq(cols2, 2, "2 колонки магазина на 390");
      var screen2 = tid(host2, "screen-shop");
      assert(screen2.scrollWidth <= screen2.clientWidth + 1, "магазин 390 без горизонтальной прокрутки");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host2);
    }
  });

  // ---------- Задание: иллюстрированная подложка, крупная карточка, чипы ----------

  test("M9-2 задание: фон-иллюстрация по разделу, крупная карточка, чипы управления 48–52, D1 в экране", function () {
    var assets = {
      "zone/coop/background": TINY_PNG, "zone/field/background": TINY_PNG, "zone/pond/background": TINY_PNG,
      "zone/tractor/background": TINY_PNG, "zone/garden/background": TINY_PNG, "overview/meadow": TINY_PNG,
      "ui/gerasim_joy": TINY_PNG
    };
    withAssets(assets, function () {
      var fh = forceHost(1280, 720);
      var host = fh.host;
      try {
        var H0 = rect(host);
        var st = baseState({});
        F.App.init({ root: host, state: st });
        openExercise(st, "n1", "n1-01");
        var screen = tid(host, "screen-exercise");
        var bg = q(host, ".app-exercise-bg");
        assert(bg, "слой фона задания");
        var bgKey = bg.getAttribute("data-bg");
        assert(/^zone\/(coop|field|pond)\/background$/.test(bgKey), "тема фона n1 — зона фермы: " + bgKey);
        assert(bg.style.backgroundImage.indexOf(TINY_PNG) !== -1, "фон задания — иллюстрация из FERMA_ASSETS");
        var bgR = rect(bg);
        assert(bgR.width >= 1279 && bgR.height >= 719, "фон задания на весь экран: " + bgR.width + "×" + bgR.height);
        var topbar = q(host, ".app-topbar");
        var tbR = rect(topbar);
        assert(tbR.height <= 58 && tbR.top <= H0.top + 2, "тонкий топбар-оверлей поверх фона: " + tbR.height);
        var card = q(host, ".fg-exercise");
        var cR = rect(card);
        assert(cR.top >= tbR.bottom - 1, "карточка задания под топбаром");
        var cardTop = cR.top - H0.top, cardBottom = cR.bottom - H0.top;
        assert(cardTop < 200 && cardBottom > 520, "карточка крупная и по центру: " + Math.round(cardTop) + ".." + Math.round(cardBottom));
        assert(cR.width >= 900, "карточка задания широкая: " + cR.width);
        var style = window.getComputedStyle(card);
        assert(style.backgroundColor !== "rgba(0, 0, 0, 0)" && style.backgroundColor !== "transparent", "у карточки есть подложка");
        var prompt = q(host, ".fg-prompt");
        assert(parseFloat(window.getComputedStyle(prompt).fontSize) >= 28, "промпт крупный (≥28 px): " + window.getComputedStyle(prompt).fontSize);
        var controls = qa(host, ".fg-ex-controls .fg-btn").filter(function (b) { return rect(b).height > 0; });
        assert(controls.length >= 2, "чипы управления есть");
        controls.forEach(function (b) {
          var r = rect(b);
          assert(r.height >= 44 && r.height <= 56, "чип " + b.textContent.trim() + " 44–56 px: " + r.height);
        });
        var opt = q(host, ".fg-option");
        assert(opt && rect(opt).height >= 64, "вариант ответа ≥64 px: " + (opt && rect(opt).height));
        assert(rect(opt).height >= 70, "вариант ответа крупный (≥70 px на 1280): " + rect(opt).height);
        assert(screen.scrollHeight <= 720 && screen.scrollWidth <= 1280, "экран задания без прокрутки");

        // D1-контроль d-20: таблица Пифагора и все пары в экране
        openExercise(st, "d", "d-20");
        var scr2 = tid(host, "screen-exercise");
        assert(scr2 && scr2.scrollHeight <= 720, "d-20 без вертикальной прокрутки: " + (scr2 && scr2.scrollHeight));
        var cards = qa(host, ".fg-pair-card");
        assert(cards.length >= 6, "пары d-20 на месте");
        cards.forEach(function (c) {
          var r = rect(c);
          assert(r.bottom <= H0.top + 720, "карточка пары в экране: " + r.bottom);
        });
        var grid = q(host, ".fg-w5-grid");
        assert(grid && rect(grid).width <= 380.5, "таблица Пифагора компактная");
        var bg2 = q(host, ".app-exercise-bg");
        eq(bg2.getAttribute("data-bg"), "zone/tractor/background", "тема фона раздела d — трактор");

        // приз: фон-иллюстрация и крупная медаль
        F.App.showScreen("prize", { sectionId: "a" });
        click(tid(host, "hero-scene-ok"), "Закрыть сцену приза");
        var pbg = q(host, ".prize-bg");
        assert(pbg && pbg.style.backgroundImage.indexOf(TINY_PNG) !== -1, "фон приза — иллюстрация");
        var medal = q(host, ".prize-medal");
        assert(medal && rect(medal).height >= 100, "медаль приза крупная: " + (medal && rect(medal).height));
        var pcard = q(host, ".prize-card");
        assert(rect(pcard).bottom <= H0.top + 720, "карточка приза в экране");
        ["prize-sections-btn", "prize-farm-btn", "prize-album-btn"].forEach(function (id) {
          assert(rect(tid(host, id)).height >= 55.5, id + " ≥56 px");
        });
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
        if (fh.style.parentNode) fh.style.parentNode.removeChild(fh.style);
      }
    });
  });

  test("M9-2 задание: без ассетов фон-слой остаётся (fallback), экран рисуется без ошибок", function () {
    withAssets(undefined, function () {
      var host = makeHost();
      host.style.width = "390px";
      host.style.height = "844px";
      host.style.overflow = "hidden";
      try {
        var st = baseState({});
        F.App.init({ root: host, state: st });
        openExercise(st, "n1", "n1-01");
        var bg = q(host, ".app-exercise-bg");
        assert(bg, "слой фона есть и без ассетов");
        eq(bg.style.backgroundImage, "", "без ассета background-image пуст — работает градиентный fallback");
        var screen = tid(host, "screen-exercise");
        assert(screen, "экран задания");
        assert(screen.scrollWidth <= 391, "390: без горизонтальной прокрутки: " + screen.scrollWidth);
        assert(screen.scrollHeight <= 845, "390: без вертикальной прокрутки: " + screen.scrollHeight);
        var H0 = rect(host);
        var controls = qa(host, ".fg-ex-controls .fg-btn").filter(function (b) { return rect(b).height > 0; });
        assert(controls.length >= 2, "видимые чипы управления");
        controls.forEach(function (b) {
          var r = rect(b);
          assert(r.height >= 44 && r.height <= 56, "чип на 390: " + b.textContent.trim() + " " + r.height);
          assert(r.left >= H0.left - 1 && r.right <= H0.right + 1, "чип в экране 390");
        });
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });
})();
