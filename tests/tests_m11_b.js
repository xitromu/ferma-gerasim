(function () {
  "use strict";

  var F = window.Ferma = window.Ferma || {};
  var C = F.Content || {};
  var T = window.FermaTests = window.FermaTests || [];

  function test(name, fn) { T.push({ name: name, fn: fn }); }
  function assert(cond, msg) { if (!cond) throw new Error(msg || "условие не выполнено"); }
  function eq(a, b, msg) { if (a !== b) throw new Error((msg || "сравнение") + ": ожидалось " + JSON.stringify(b) + ", получено " + JSON.stringify(a)); }
  function q(root, sel) { return root.querySelector(sel); }
  function qa(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function tid(root, id) { return root.querySelector('[data-testid="' + id + '"]'); }
  function click(node, msg) { assert(node, msg || "элемент для клика не найден"); node.click(); }

  var TINY_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  var ASSET_KEYS = [
    "char/pirat_run", "char/pirat_peek", "char/train", "char/frog", "char/bee", "char/caterpillar", "char/rocket", "char/candle",
    "animal/chick", "animal/hen", "animal/rooster", "animal/goldfish", "animal/carp", "animal/duck", "animal/goose",
    "animal/hamster", "animal/calf", "animal/cow_zorka", "animal/cow_nochka", "animal/pony", "animal/horse_raduga", "animal/rabbit",
    "item/egg", "item/apple", "item/carrot", "item/grain", "item/coin", "item/plate", "item/duckling", "item/delivery_tractor", "item/delivery_crate",
    "pen/romashka", "pen/goat", "pen/ram", "pen/feeder", "pen/drinker", "ui/gerasim_joy", "ui/gerasim_hero"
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

  function makeHost(cls, W, H) {
    var d = document.createElement("div");
    d.className = "fg-test-host app-test-host" + (cls ? " " + cls : "");
    if (W && H) {
      d.style.position = "absolute";
      d.style.left = "0";
      d.style.top = "0";
      d.style.width = W + "px";
      d.style.height = H + "px";
      d.style.overflow = "visible";
    }
    document.body.appendChild(d);
    return d;
  }
  function removeHost(d) { if (d && d.parentNode) d.parentNode.removeChild(d); }

  function pad2(n) { return n < 10 ? "0" + n : String(n); }
  var SECTIONS = ["n1", "n2", "n3", "b", "a", "c", "d", "e", "f"];

  function baseState(extra) {
    var st = F.Storage.defaultState();
    st.settings.sound = false;
    st.settings.voice = false;
    st.unlockedZones = ["home", "pen", "well", "coop", "field", "pond", "ambarn",
      "cowshed", "tractor", "stable", "doghouse", "garden", "apiary"];
    st.owned = st.owned || {};
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) st[k] = extra[k];
    return st;
  }

  function completeSections(st, ids) {
    var ts = 1700000000000;
    if (!st.completed) st.completed = {};
    for (var i = 0; i < ids.length; i++) {
      for (var n = 1; n <= 25; n++) {
        st.completed[ids[i] + "-" + pad2(n)] = { firstTry: true, attempts: 1, completedAt: ts++ };
      }
    }
  }

  function stateForExercise(si, k, seed) {
    var st = baseState({ reducedMotion: true });
    st.settings.reducedMotion = true;
    st.completed = {};
    completeSections(st, SECTIONS.slice(0, si));
    var ts = 1700000000000 + si * 1000;
    if (!st.completed) st.completed = {};
    for (var m = 1; m < k; m++) {
      st.completed[SECTIONS[si] + "-" + pad2(m)] = { firstTry: true, attempts: 1, completedAt: ts++ };
    }
    st.series = { sectionId: SECTIONS[si], ids: [SECTIONS[si] + "-" + pad2(k)], index: 0, attempts: 0, currentParams: null, seed: seed || 4242, rewarded: [] };
    return st;
  }

  function answerCorrect(host, instance) {
    var mode = instance.mode;
    if (mode === "choice") {
      click(q(host, '.fg-option[data-option-id="' + instance.answerId + '"]'), "верный вариант");
      return;
    }
    if (mode === "multi") {
      (instance.correctIds || []).forEach(function (id) {
        click(q(host, '.fg-option[data-option-id="' + id + '"]'), "верный вариант multi " + id);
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
        click(q(host, '.fg-pair-card[data-side="left"][data-id="' + lid + '"]'), "левая пара " + lid);
        click(q(host, '.fg-pair-card[data-side="right"][data-id="' + rid + '"]'), "правая пара " + rid);
      }
      return;
    }
    throw new Error("неизвестный режим " + mode);
  }

  function withFakeTimers(fn) {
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
    try { return fn(timers); }
    finally { window.setTimeout = origST; window.clearTimeout = origCT; }
  }

  // ======================= Б1: раскладка после верного ответа =======================

  function sweepSolved(W, H) {
    var problems = [];
    var host = makeHost("m11b-b1-" + W + "x" + H, W, H);
    withAssets(MOCK_ASSETS, function () {
      try {
        for (var si = 0; si < SECTIONS.length; si++) {
          for (var k = 1; k <= 25; k++) {
            var id = SECTIONS[si] + "-" + pad2(k);
            var seeds = [4242, 777];
            for (var sIdx = 0; sIdx < seeds.length; sIdx++) {
              var st = stateForExercise(si, k, seeds[sIdx]);
              F.App.destroy();
              F.App.init({ root: host, state: st });
              F.App.showScreen("exercise", { sectionId: SECTIONS[si], id: id });
              var cur = F.App.getCurrent();
              if (!cur || cur.exerciseId !== id) { problems.push(id + ": не открылось"); continue; }
              answerCorrect(host, cur.instance);
              var card = q(host, ".fg-exercise");
              var reward = tid(host, "exercise-reward");
              var next = q(host, ".fg-next");
              if (!card || !reward || !next) { problems.push(id + ": нет карточки/награды/кнопки"); continue; }
              var limit = (W === 1280 && H === 720) ? Math.min(window.innerHeight, H) : H;
              var cr = card.getBoundingClientRect();
              var rr = reward.getBoundingClientRect();
              var nr = next.getBoundingClientRect();
              var tag = id + " @" + W + "x" + H + " seed " + seeds[sIdx];
              if (cr.bottom > limit + 0.5) problems.push(tag + ": карточка bottom " + Math.round(cr.bottom) + " > " + limit);
              if (rr.bottom > limit + 0.5) problems.push(tag + ": награда bottom " + Math.round(rr.bottom) + " > " + limit);
              if (nr.bottom > limit + 0.5) problems.push(tag + ": Дальше bottom " + Math.round(nr.bottom) + " > " + limit);
              var ds = document.documentElement.scrollHeight;
              var docLimit = Math.max(window.innerHeight, H) + 1;
              if (ds > docLimit) problems.push(tag + ": документ scrollHeight " + ds + " > " + docLimit);
              if (W === 1280 && H === 720 && cr.bottom > window.innerHeight + 0.5) problems.push(tag + ": карточка ниже innerHeight");
              if (problems.length >= 12) break;
            }
            if (problems.length >= 12) break;
          }
          if (problems.length >= 12) break;
        }
      } finally {
        try { F.App.destroy(); } catch (e) {}
      }
    });
    removeHost(host);
    return problems;
  }

  test("M11-B Б1: все 225 заданий × 2 seed на 1280×720 после верного ответа — карточка, награда и «Дальше» в экране", function () {
    var p = sweepSolved(1280, 720);
    if (p.length) throw new Error(p.slice(0, 6).join(" | "));
  });

  test("M11-B Б1: все 225 заданий × 2 seed на 1024×768 после верного ответа — без переполнения", function () {
    var p = sweepSolved(1024, 768);
    if (p.length) throw new Error(p.slice(0, 6).join(" | "));
  });

  test("M11-B Б1: все 225 заданий × 2 seed на 390×844 после верного ответа — без переполнения", function () {
    var p = sweepSolved(390, 844);
    if (p.length) throw new Error(p.slice(0, 6).join(" | "));
  });

  test("M11-B Б1: все 225 заданий × 2 seed на 768×1024 после верного ответа — без переполнения", function () {
    var p = sweepSolved(768, 1024);
    if (p.length) throw new Error(p.slice(0, 6).join(" | "));
  });

  test("M11-B Б1: компактная награда внутри карточки (одна строка на десктопе, не дублирует похвалу)", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost("m11b-b1-compact", 1280, 720);
      var st = stateForExercise(0, 1, 4242);
      try {
        F.App.init({ root: host, state: st });
        F.App.showScreen("exercise", { sectionId: "n1", id: "n1-01" });
        answerCorrect(host, F.App.getCurrent().instance);
        var card = q(host, ".fg-exercise");
        var reward = tid(host, "exercise-reward");
        var next = q(host, ".fg-next");
        assert(card && reward && next, "элементы на месте");
        assert(card.contains(reward), "награда внутри карточки");
        assert(card.contains(next), "кнопка «Дальше» внутри карточки");
        var acts = q(card, ".fg-celebrate-actions");
        assert(acts && acts.contains(reward) && acts.contains(next), "награда и «Дальше» в одном ряду действий");
        var rr = reward.getBoundingClientRect();
        var nr = next.getBoundingClientRect();
        assert(Math.abs((rr.top + rr.bottom) / 2 - (nr.top + nr.bottom) / 2) <= rr.height, "на десктопе награда и кнопка в одной строке");
        var coinEl = q(card, ".fg-celebrate .fg-celebrate-coin");
        assert(coinEl && !/Награда|монет/i.test(coinEl.textContent), "похвала не дублирует сумму награды");
        assert(tid(host, "exercise-reward-text"), "итоговая строка награды есть");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  // ======================= Б2: f-XX — конкретный тренажёр =======================

  test("M11-B Б2: f-16 «Удвоение» при открытом разделе c выдаёт удвоение, а не случайный микс", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState();
        st.completed = {};
        completeSections(st, ["n1", "n2", "n3", "b", "a"]);
        F.App.init({ root: host, state: st });
        st.series = { sectionId: "f", ids: ["f-16"], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
        F.App.showScreen("exercise", { sectionId: "f", id: "f-16" });
        var cur = F.App.getCurrent();
        assert(cur && cur.instance, "f-16 открылся");
        assert(cur.mixedMeta && cur.mixedMeta.templateId === "f-16", "использован шаблон f-16: " + (cur.mixedMeta && cur.mixedMeta.templateId));
        var p = String(cur.instance.prompt);
        assert(/^(Удвой |2 × |\? × 2 = )/.test(p), "промпт — удвоение: " + p);
        assert(cur.mixedMeta.topic === "c", "тема c: " + cur.mixedMeta.topic);
        assert(!tid(host, "exercise-topic-note"), "подписи о закрытой теме нет");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-B Б2: f-16 при закрытом разделе c — честная подпись и пример из открытых тем без умножения", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState();
        F.App.init({ root: host, state: st });
        st.series = { sectionId: "f", ids: ["f-16"], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
        F.App.showScreen("exercise", { sectionId: "f", id: "f-16" });
        var cur = F.App.getCurrent();
        assert(cur && cur.instance, "f-16 открылся");
        assert(cur.mixedMeta && cur.mixedMeta.trainerFallback === true, "отмечен fallback тренажёра");
        var note = tid(host, "exercise-topic-note");
        assert(note && note.textContent.indexOf("Тренажёр") !== -1 && note.textContent.indexOf("откроется позже") !== -1, "честная подпись видна: " + (note && note.textContent));
        var p = String(cur.instance.prompt);
        assert(!/[×x*]|умнож/i.test(p), "без умножения: " + p);
        assert(cur.mixedMeta.topic === "n1", "тема из открытых (n1): " + cur.mixedMeta.topic);
        (p.match(/\d+/g) || []).forEach(function (n) { assert(Number(n) <= 20, "число ≤20: " + p); });
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-B Б2: f-25 «Полный микс» остаётся случайным миксом по открытым разделам", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState();
        st.completed = {};
        completeSections(st, ["n1", "n2", "n3", "b", "a", "c"]);
        F.App.init({ root: host, state: st });
        var seen = {};
        for (var i = 0; i < 8; i++) {
          st.series = { sectionId: "f", ids: ["f-25"], index: 0, attempts: 0, currentParams: null, seed: 900 + i, rewarded: [] };
          F.App.showScreen("exercise", { sectionId: "f", id: "f-25" });
          var cur = F.App.getCurrent();
          assert(cur && cur.mixedMeta, "f-25 открылся");
          assert(!cur.mixedMeta.trainerFallback, "f-25 не fallback тренажёра");
          seen[cur.mixedMeta.templateId] = true;
        }
        assert(Object.keys(seen).length >= 2, "f-25 выдаёт разные шаблоны: " + Object.keys(seen).join(","));
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  // ======================= Б3: содержательная новизна и A-B-A =======================

  test("M11-B Б3: d-18, d-23, c-25, c-12, c-02, c-22, d-14, a-12 — ≥5 содержательно разных наборов", function () {
    var ids = ["d-18", "d-23", "c-25", "c-12", "c-02", "c-22", "d-14", "a-12"];
    var errors = [];
    for (var i = 0; i < ids.length; i++) {
      var ex = C.getExercise(ids[i]);
      assert(ex, "есть упражнение " + ids[i]);
      var uniq = {};
      var minEx = null;
      for (var s = 1; s <= 80; s++) {
        var inst = ex.generate(F.Util.rng(s));
        var sig = F.App.contentSignature(inst);
        uniq[sig] = true;
        if (!minEx) minEx = inst;
      }
      var n = Object.keys(uniq).length;
      if (n < 5) errors.push(ids[i] + ": " + n + " условий");
    }
    if (errors.length) throw new Error("Мало содержательных условий: " + errors.join(" | "));
  });

  test("M11-B Б3: A-B-A заблокирован — три показа подряд не повторяют условие (история 4 сигнатур)", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState();
        st.completed = {};
        completeSections(st, ["n1", "n2", "n3", "b", "a"]);
        F.App.init({ root: host, state: st });
        var sigs = [];
        for (var i = 0; i < 5; i++) {
          st.series = { sectionId: "c", ids: ["c-02"], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
          F.App.showScreen("exercise", { sectionId: "c", id: "c-02" });
          var cur = F.App.getCurrent();
          assert(cur && cur.exerciseId === "c-02", "c-02 открыт");
          sigs.push(F.App.contentSignature(cur.instance));
        }
        assert(sigs[1] !== sigs[0], "второй показ отличается от первого");
        assert(sigs[2] !== sigs[0], "A-B-A: третий не равен первому");
        assert(sigs[2] !== sigs[1], "третий не равен второму");
        assert(sigs[3] !== sigs[0] && sigs[3] !== sigs[1] && sigs[3] !== sigs[2], "четвёртый новый");
        var hist = F.App._recentContentSigs["c-02"] || [];
        assert(hist.length <= 4, "история не длиннее 4: " + hist.length);
        assert(hist.length >= 3, "история хранит несколько сигнатур: " + hist.length);
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-B Б3: за пределы истории (5-й показ) повтор допустим, но подряд не повторяется", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState();
        st.completed = {};
        completeSections(st, ["n1", "n2", "n3", "b", "a"]);
        F.App.init({ root: host, state: st });
        var prev = null;
        for (var i = 0; i < 6; i++) {
          st.series = { sectionId: "c", ids: ["c-02"], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
          F.App.showScreen("exercise", { sectionId: "c", id: "c-02" });
          var cur = F.App.getCurrent();
          var sig = F.App.contentSignature(cur.instance);
          if (prev !== null) assert(sig !== prev, "подряд одинаковое условие на шаге " + i);
          prev = sig;
        }
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  // ======================= Б4: визуальные опоры и маскоты =======================

  test("M11-B Б4: «пузырьк» в промпте ⇒ движок рисует .fg-bubble; c-06 без несуществующих пузырьков", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      var bubbleIds = [];
      try {
        var st = baseState();
        st.completed = {};
        completeSections(st, ["n1", "n2", "n3", "b", "a", "c", "d", "e"]);
        F.App.init({ root: host, state: st });
        for (var si = 0; si < SECTIONS.length; si++) {
          for (var k = 1; k <= 25; k++) {
            var id = SECTIONS[si] + "-" + pad2(k);
            var ex = C.getExercise(id);
            if (!ex) continue;
            for (var s = 1; s <= 3; s++) {
              var inst = null;
              try { inst = ex.generate(F.Util.rng(s * 31 + k)); } catch (e) { inst = null; }
              if (!inst) continue;
              if (/пузыр/i.test(String(inst.prompt))) {
                if (bubbleIds.indexOf(id) === -1) bubbleIds.push(id);
              }
              if (id === "c-06") break;
            }
          }
        }
        assert(bubbleIds.length >= 4, "пузырьковые задания найдены: " + bubbleIds.join(","));
        // каждое задание с «пузырьк» в промпте рисует .fg-bubble
        for (var bi = 0; bi < bubbleIds.length && bi < 6; bi++) {
          var bid = bubbleIds[bi];
          st.series = { sectionId: bid.split("-")[0], ids: [bid], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
          F.App.showScreen("exercise", { sectionId: bid.split("-")[0], id: bid });
          var cur = F.App.getCurrent();
          assert(/пузыр/i.test(cur.instance.prompt), bid + ": промпт с пузырьком");
          assert(host.querySelectorAll(".fg-bubble").length >= 3, bid + ": нарисованы .fg-bubble");
        }
        // c-06: без слова «пузырьк», реальные группы спрайтов
        st.series = { sectionId: "c", ids: ["c-06"], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
        F.App.showScreen("exercise", { sectionId: "c", id: "c-06" });
        var c06 = F.App.getCurrent();
        assert(!/пузырьк/i.test(c06.instance.prompt), "c-06 без пузырьков в промпте: " + c06.instance.prompt);
        assert(c06.instance.visual && c06.instance.visual.widget === "W6", "c-06: визуальные группы W6");
        assert(host.querySelectorAll(".fg-w6-term").length >= 8, "c-06: группы-слагаемые на экране");
        assert(host.querySelectorAll(".fg-w6-term .fg-item-img").length >= 8, "c-06: спрайты предметов в группах");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-B Б4: e-19, e-25, f-12, f-24 — компактная визуальная схема W7; предметная опора", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState();
        st.completed = {};
        completeSections(st, ["n1", "n2", "n3", "b", "a", "c", "d"]);
        F.App.init({ root: host, state: st });
        var cases = [["e", "e-19", "?"], ["e", "e-25", "?"], ["f", "f-12", "?"], ["f", "f-24", null]];
        for (var i = 0; i < cases.length; i++) {
          var sec = cases[i][0], id = cases[i][1];
          st.series = { sectionId: sec, ids: [id], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
          F.App.showScreen("exercise", { sectionId: sec, id: id });
          var cur = F.App.getCurrent();
          assert(cur && cur.instance, id + " открыт");
          assert(cur.instance.visual && cur.instance.visual.widget === "W7", id + ": visual W7: " + (cur.instance.visual && cur.instance.visual.widget));
          var w7 = q(host, ".fg-w7");
          assert(w7, id + ": схема W7 на экране");
          var chips = qa(w7, ".fg-w7-chip");
          if (id === "e-25") {
            assert(chips.length >= 3, "e-25: карточки условия");
            assert(w7.querySelectorAll(".fg-w7-icon").length >= 1, "e-25: спрайт яблока в схеме");
            assert(w7.querySelectorAll(".fg-w7-op").length >= 3, "e-25: знаки действий");
          } else if (id === "f-24") {
            assert(chips.length === 4, "f-24: 4 карточки-выражения");
          } else {
            assert(chips.length === 2, id + ": две карточки-выражения");
            assert(w7.querySelectorAll(".fg-w7-op").length === 1, id + ": знак вопроса между выражениями");
          }
        }
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

  test("M11-B Б4: маскоты раздела d — табличные/счётные, без утёнка/гуся/рыбки", function () {
    withAssets(MOCK_ASSETS, function () {
      var forbidden = ["item/duckling", "animal/duck", "animal/goose", "animal/goldfish", "animal/carp"];
      var bad = [];
      for (var k = 1; k <= 25; k++) {
        var id = "d-" + pad2(k);
        var ex = C.getExercise(id);
        assert(ex, "есть " + id);
        for (var s = 1; s <= 5; s++) {
          var inst = ex.generate(F.Util.rng(s));
          var th = F.Fun.themeFor(ex, inst);
          if (th.key && th.key.indexOf("pool:") === 0 && forbidden.indexOf(th.mascot) !== -1) bad.push(id + ": пул " + th.mascot);
          if (!MOCK_ASSETS[th.mascot]) bad.push(id + ": нет ассета " + th.mascot);
        }
      }
      if (bad.length) throw new Error("Неподходящие маскоты d: " + bad.slice(0, 8).join(" | "));
      var th20 = F.Fun.themeFor({ id: "d-20", section: "d", title: "Пары по столбикам" }, {});
      assert(th20.mascot !== "item/duckling", "d-20 без утёнка: " + th20.mascot);
      var pools = F.Fun.poolForSection("d");
      assert(pools.length >= 5, "тематический пул d");
      pools.forEach(function (p) { assert(forbidden.indexOf(p.mascot) === -1, "пул d без " + p.mascot); });
    });
  });

  // ======================= Б6: обзор фермы и панель кнопок =======================

  test("M11-B Б6: обзор фермы 390×844 — плашки нижних зон выше панели кнопок (bandBottom ≤ navTop)", function () {
    var style = document.createElement("style");
    style.textContent = ".m11b-farm390 .app-farm { height: 844px !important; }";
    document.head.appendChild(style);
    var host = makeHost("m11b-farm390", 390, 844);
    host.style.overflow = "hidden";
    try {
      var st = baseState();
      F.App.init({ root: host, state: st });
      F.App.showScreen("farm");
      var view = F.App.getView();
      assert(view, "вид фермы");
      var dbg = view.getDebugState();
      var OL = dbg.overview;
      var cards = OL.cards || [];
      assert(cards.length === 13, "13 карточек зон: " + cards.length);
      assert(OL.safeBottom > 0, "безопасный отступ снизу задан: " + OL.safeBottom);
      assert(OL.gridH < OL.h, "сетка короче canvas: " + OL.gridH + " < " + OL.h);
      var canvas = tid(host, "farm-canvas");
      var nav = q(host, ".app-farm-actions");
      assert(canvas && nav, "canvas и панель кнопок");
      var cr = canvas.getBoundingClientRect();
      var nr = nav.getBoundingClientRect();
      assert(nr.height > 0, "панель нарисована");
      var bad = [];
      cards.forEach(function (c) {
        var bandBottom = cr.top + c.bandY + c.bandH;
        if (bandBottom > nr.top + 0.5) bad.push(c.id + ": " + Math.round(bandBottom) + " > " + Math.round(nr.top));
      });
      if (bad.length) throw new Error("Плашки под панелью: " + bad.slice(0, 5).join(" | "));
      var dog = cards.filter(function (c) { return c.id === "doghouse"; })[0];
      assert(dog, "карточка doghouse");
      assert(cr.top + dog.bandY + dog.bandH <= nr.top + 0.5, "«Будка Пирата» видна над панелью");
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      if (style.parentNode) style.parentNode.removeChild(style);
    }
  });

  // ======================= Б7: подсветка ошибки в парах =======================

  test("M11-B Б7: неверная пара — .fg-wrong видна сразу и снимается через ~700 мс, клики на время игнорируются", function () {
    var host = makeHost();
    withFakeTimers(function (timers) {
      try {
        var root = document.createElement("div");
        host.appendChild(root);
        var instance = {
          mode: "pairs", skin: "pairs", prompt: "Соедини пары",
          left: [{ id: "l1", label: "2 + 2" }, { id: "l2", label: "3 + 3" }],
          right: [{ id: "r1", label: "4" }, { id: "r2", label: "6" }],
          pairs: { l1: "r1", l2: "r2" }
        };
        var answers = [];
        F.Engines.pairs.mount({ root: root, instance: instance, onAnswer: function (r) { answers.push(r); } });
        click(q(root, '.fg-pair-left[data-id="l1"]'), "левая");
        click(q(root, '.fg-pair-right[data-id="r2"]'), "неверная правая");
        eq(answers.length, 1, "ошибка сообщена");
        eq(answers[0].correct, false, "пара неверная");
        var wrongEls = qa(root, ".fg-pair-card.fg-wrong");
        eq(wrongEls.length, 2, "подсветка сразу видна на двух карточках");
        click(q(root, '.fg-pair-left[data-id="l1"]'), "повторный клик во время подсветки");
        assert(!q(root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-selected"), "повторный клик по тем же карточкам игнорируется");
        var hold = timers.filter(function (t) { return t.ms >= 600 && t.ms <= 800; })[0];
        assert(hold, "таймер ~700 мс поставлен");
        timers.splice(timers.indexOf(hold), 1);
        hold.cb();
        eq(qa(root, ".fg-pair-card.fg-wrong").length, 0, "подсветка исчезла после таймера");
        click(q(root, '.fg-pair-left[data-id="l1"]'), "левая снова");
        assert(q(root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-selected"), "после снятия подсветки клики работают");
      } finally {
        removeHost(host);
      }
    });
  });

  // ======================= Б8: единый масштаб зверей --asc =======================

  function makePng(w, h) {
    var cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    var ctx = cv.getContext("2d");
    ctx.fillStyle = "#e8b04a"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#6b4a20"; ctx.fillRect(0, 0, Math.max(1, w / 2), Math.max(1, h / 2));
    return cv.toDataURL("image/png");
  }

  test("M11-B Б8: альбом, магазин и бейдж зоны — единый --asc (цыплёнок < курица < петух) на непустых PNG", function () {
    // не квадратные «спрайты» с разными пропорциями
    var assets = {
      "animal/chick": makePng(48, 26),
      "animal/hen": makePng(40, 46),
      "animal/rooster": makePng(44, 52),
      "ui/gerasim_joy": TINY_PNG,
      "ui/gerasim_hero": TINY_PNG
    };
    withAssets(assets, function () {
      var host = makeHost();
      try {
        var st = baseState({ owned: { chick: 1, hen: 1, rooster: 1 } });
        // M11-C В8 (уточнение): спрайты по стадии движка; птицы «старого сейва» — взрослые
        st.care = {
          chick: { feedings: 6, stage: 2, cards: 2, accessory: null, lastFedAt: 0 },
          hen: { feedings: 6, stage: 2, cards: 2, accessory: null, lastFedAt: 0 },
          rooster: { feedings: 6, stage: 2, cards: 2, accessory: null, lastFedAt: 0 }
        };
        F.App.init({ root: host, state: st });
        // Альбом
        F.App.showScreen("album");
        var aChick = q(tid(host, "album-animal-chick"), ".album-thumb");
        var aHen = q(tid(host, "album-animal-hen"), ".album-thumb");
        var aRooster = q(tid(host, "album-animal-rooster"), ".album-thumb");
        assert(aChick && aHen && aRooster, "альбом: спрайты есть");
        var hc = aChick.getBoundingClientRect().height, hh = aHen.getBoundingClientRect().height, hr = aRooster.getBoundingClientRect().height;
        assert(hc < hh && hh < hr, "альбом: цыплёнок < курица < петух (" + hc.toFixed(1) + ", " + hh.toFixed(1) + ", " + hr.toFixed(1) + ")");
        assert(Math.abs(hc - 52 * 0.55) <= 1, "альбом: цыплёнок 52×0.55 = " + hc);
        assert(Math.abs(hr - 52) <= 1, "альбом: петух 52×1 = " + hr);
        // Магазин
        F.App.showScreen("shop", { category: "animal" });
        var sChick = q(tid(host, "shop-item-chick"), ".shop-thumb");
        var sHen = q(tid(host, "shop-item-hen"), ".shop-thumb");
        var sRooster = q(tid(host, "shop-item-rooster"), ".shop-thumb");
        assert(sChick && sHen && sRooster, "магазин: спрайты есть");
        var sc = sChick.getBoundingClientRect().height, sh = sHen.getBoundingClientRect().height, sr = sRooster.getBoundingClientRect().height;
        assert(sc < sh && sh < sr, "магазин: цыплёнок < курица < петух (" + sc.toFixed(1) + ", " + sh.toFixed(1) + ", " + sr.toFixed(1) + ")");
        assert(Math.abs(sc - 84 * 0.55) <= 1, "магазин: цыплёнок 84×0.55 = " + sc);
        assert(Math.abs(sr - 84) <= 1, "магазин: петух 84×1 = " + sr);
        // Бейджи зоны
        F.App.showScreen("zone", { zoneId: "coop" });
        var bChick = q(tid(host, "zone-animal-chick"), ".farm-zone-badge-sprite");
        var bHen = q(tid(host, "zone-animal-hen"), ".farm-zone-badge-sprite");
        var bRooster = q(tid(host, "zone-animal-rooster"), ".farm-zone-badge-sprite");
        assert(bChick && bHen && bRooster, "бейджи зоны: спрайты есть");
        var bc = bChick.getBoundingClientRect().height, bh = bHen.getBoundingClientRect().height, br = bRooster.getBoundingClientRect().height;
        assert(bc < bh && bh < br, "бейджи зоны: цыплёнок < курица < петух (" + bc.toFixed(1) + ", " + bh.toFixed(1) + ", " + br.toFixed(1) + ")");
        assert(Math.abs(br - 22) <= 1, "бейдж: петух 22×1 = " + br);
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });


  // ======================= Б12: версия игры =======================

  function readLocalText(rel) {
    try {
      var x = new XMLHttpRequest();
      x.open("GET", rel, false);
      x.send(null);
      if (x.status === 200 || x.status === 0) return x.responseText || "";
    } catch (e) {}
    return "";
  }

  test("M11-B Б12: версия 1.2.1 — единый источник в build.py, видна в меню и настройках, связана с CACHE_VERSION", function () {
    var buildSrc = readLocalText("../tools/build.py");
    assert(buildSrc.length > 100, "tools/build.py прочитан");
    var bm = buildSrc.match(/^VERSION\s*=\s*"([^"]+)"/m);
    assert(bm, "в build.py есть константа VERSION");
    var bver = bm[1];
    eq(bver, "1.2.1", "версия релиза M11-C");
    var idx = readLocalText("../index.html");
    assert(idx.length > 1000000, "index.html прочитан");
    var im = idx.match(/window\.FERMA_VERSION\s*=\s*"([^"]+)"/);
    assert(im, "index.html содержит window.FERMA_VERSION");
    eq(im[1], bver, "window.FERMA_VERSION совпадает с VERSION из build.py");
    var sw = readLocalText("../sw.js");
    var cm = sw.match(/var CACHE_VERSION = "([^"]+)"/);
    assert(cm, "sw.js содержит CACHE_VERSION");
    eq(cm[1], "4.2.1", "CACHE_VERSION релиза M11-C");
    assert(sw.indexOf("1.2.1") !== -1 && sw.indexOf("tools/build.py") !== -1, "sw.js фиксирует связь кеша с версией игры");
    var off = readLocalText("../tests/test_offline.py");
    assert(off.indexOf('SW_BASE_VERSION = "4.2.1"') !== -1, "test_offline SW_BASE_VERSION синхронизирован с CACHE_VERSION");

    var had = Object.prototype.hasOwnProperty.call(window, "FERMA_VERSION");
    var oldVer = window.FERMA_VERSION;
    window.FERMA_VERSION = bver;
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost("m11b-b12", 390, 844);
      try {
        var st = baseState();
        F.App.init({ root: host, state: st });
        var mv = tid(host, "menu-version");
        assert(mv, "в меню есть строка версии");
        assert(mv.textContent.indexOf(bver) !== -1 && mv.textContent.indexOf("Ферма Герасима") !== -1, "меню показывает версию: " + mv.textContent);
        var panel = q(host, ".menu-panel");
        var pr = panel.getBoundingClientRect();
        assert(pr.top >= -1 && pr.bottom <= 845, "панель меню с версией в экране 390×844: " + pr.top + ".." + pr.bottom);
        var screen = tid(host, "screen-menu");
        assert(screen.scrollHeight <= 845, "меню без вертикальной прокрутки: " + screen.scrollHeight);
        assert(screen.scrollWidth <= 391, "меню без горизонтальной прокрутки");
        click(tid(host, "menu-settings"), "Настройки");
        assert(tid(host, "screen-settings"), "экран настроек");
        var sv = tid(host, "settings-version");
        assert(sv, "в настройках есть строка версии");
        assert(sv.textContent.indexOf("Версия: " + bver) !== -1, "настройки показывают «Версия: " + bver + "»: " + sv.textContent);
        assert(sv.closest(".settings-list"), "строка версии внутри списка настроек");
        var ss = tid(host, "screen-settings");
        assert(ss.scrollWidth <= ss.clientWidth + 1, "настройки без горизонтальной прокрутки");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
    if (had) window.FERMA_VERSION = oldVer;
    else { try { delete window.FERMA_VERSION; } catch (e2) { window.FERMA_VERSION = undefined; } }
  });


  // ======================= Б13: без печатных ремарок Пирата =======================

  test("M11-B Б13: в награде и на экранах нет печатных ремарок «Пират радуется…», хуки — в атрибутах", function () {
    withAssets(MOCK_ASSETS, function () {
      var host = makeHost();
      try {
        var st = baseState();
        st.completed = {};
        completeSections(st, ["n1", "n2", "n3", "b", "a", "c"]);
        F.App.init({ root: host, state: st });
        // приветствие: ремарка Пирата не печатается, только атрибут
        var greeting = q(host, '[data-testid="hero-scene-greeting"]');
        assert(greeting, "сцена приветствия");
        assert((greeting.getAttribute("data-pirat-line") || "").length > 3, "ремарка Пирата в data-pirat-line");
        assert(!/Пират:|прыгает, виляет|радуется/i.test(greeting.textContent), "в сцене приветствия нет печатной ремарки: " + greeting.textContent);
        click(tid(host, "hero-scene-ok"), "Закрыть приветствие");
        // верный ответ: награда без видимого текста реплик, хуки в атрибутах
        var stN = stateForExercise(0, 1, 4242);
        F.App.destroy();
        F.App.init({ root: host, state: stN });
        F.App.showScreen("exercise", { sectionId: "n1", id: "n1-01" });
        answerCorrect(host, F.App.getCurrent().instance);
        var reward = tid(host, "exercise-reward");
        assert(reward, "панель награды");
        assert(!/Пират/i.test(reward.textContent), "в .app-reward нет видимого текста про Пирата: " + reward.textContent);
        assert(reward.textContent.indexOf("Пират радуется") === -1, "в .app-reward нет «Пират радуется»");
        var heroAttr = reward.getAttribute("data-hero-line") || "";
        assert(heroAttr.indexOf("Герасим:") === 0 && heroAttr.length > 12, "data-hero-line награды: " + heroAttr);
        assert((reward.getAttribute("data-pirat-line") || "").length > 3, "data-pirat-line награды");
        assert(!tid(host, "hero-correct-line"), "отдельной видимой строки hero-correct-line больше нет");
        assert(!tid(host, "hero-streak-line"), "отдельной видимой строки hero-streak-line больше нет");
        // неверный ответ: мягкая реплика Герасима без ремарки Пирата
        var stW = stateForExercise(0, 2, 4242);
        F.App.destroy();
        F.App.init({ root: host, state: stW });
        F.App.showScreen("exercise", { sectionId: "n1", id: "n1-02" });
        var curW = F.App.getCurrent();
        var wrongOpt = curW.instance.options.filter(function (o) { return o.id !== curW.instance.answerId; })[0];
        click(q(host, '.fg-option[data-option-id="' + wrongOpt.id + '"]'), "неверный ответ");
        var soft = tid(host, "exercise-hero-soft");
        assert(soft && !soft.hidden, "мягкая реплика на ошибку");
        assert(soft.textContent.indexOf("Герасим:") !== -1, "реплика Герасима на ошибку");
        assert(soft.textContent.indexOf("Пират") === -1, "ремарки Пирата нет в мягкой реплике: " + soft.textContent);
        assert((soft.getAttribute("data-pirat-line") || "").length > 0, "ремарка Пирата в data-pirat-line");
        // серия из 3: streak-хук в атрибуте, без видимого текста
        var st3 = baseState();
        F.App.destroy();
        F.App.init({ root: host, state: st3 });
        st3.series = { sectionId: "n1", ids: ["n1-01", "n1-02", "n1-03"], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
        F.App.showScreen("exercise", { sectionId: "n1", id: "n1-01" });
        answerCorrect(host, F.App.getCurrent().instance);
        click(q(host, ".fg-next"), "Дальше 1");
        answerCorrect(host, F.App.getCurrent().instance);
        click(q(host, ".fg-next"), "Дальше 2");
        answerCorrect(host, F.App.getCurrent().instance);
        var reward3 = tid(host, "exercise-reward");
        var streakAttr = reward3.getAttribute("data-streak-line") || "";
        assert(streakAttr.indexOf("Три в ряд") !== -1, "data-streak-line серии 3: " + streakAttr);
        assert(!/Пират/i.test(reward3.textContent), "в награде серии нет ремарки Пирата");
      } finally {
        try { F.App.destroy(); } catch (e) {}
        removeHost(host);
      }
    });
  });

})();
