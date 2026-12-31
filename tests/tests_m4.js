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

  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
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

  function q(root, sel) { return root.querySelector(sel); }
  function qa(root, sel) { return root.querySelectorAll(sel); }
  function tid(root, id) { return root.querySelector('[data-testid="' + id + '"]'); }

  function click(node, msg) {
    assert(node, msg || "элемент для клика не найден");
    assert(!node.disabled, (msg || "элемент") + " выключен");
    node.click();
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
      try { F.Storage.reset(); } catch (e2) {}
    }
  }

  function baseState(opts) {
    opts = opts || {};
    var st = F.Storage.defaultState();
    var now = Date.now();
    if (opts.claimGift) F.Economy.applyDailyGift(st, now);
    if (opts.owned) {
      for (var k in opts.owned) {
        if (has(opts.owned, k)) st.owned[k] = opts.owned[k];
      }
    }
    if (opts.unlockedZones) st.unlockedZones = opts.unlockedZones.slice();
    if (opts.settings) {
      for (var sk in opts.settings) {
        if (has(opts.settings, sk)) st.settings[sk] = opts.settings[sk];
      }
    }
    return st;
  }

  function openExercise(state, id) {
    var sectionId = String(id).split("-")[0];
    state.series = { sectionId: sectionId, ids: [id], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
    F.App.showScreen("exercise", { sectionId: sectionId, id: id });
  }

  function answerCorrect(host) {
    var cur = F.App.getCurrent();
    var inst = cur && cur.instance;
    assert(inst && inst.mode === "choice", "ожидалось упражнение choice");
    var btn = q(host, '.fg-option[data-option-id="' + inst.answerId + '"]');
    assert(btn, "не найдена верная кнопка " + inst.answerId);
    click(btn, "верный вариант");
  }

  function answerWrong(host) {
    var cur = F.App.getCurrent();
    var inst = cur && cur.instance;
    assert(inst && inst.mode === "choice", "ожидалось упражнение choice");
    var opts = qa(host, ".fg-option");
    for (var i = 0; i < opts.length; i++) {
      var o = opts[i];
      if (o.disabled) continue;
      if (o.getAttribute("data-option-id") === inst.answerId) continue;
      o.click();
      return o.getAttribute("data-option-id");
    }
    throw new Error("нет доступного неверного варианта");
  }

  var TINY_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

  var ANIMAL_KEYS = {
    sheep_romashka: "pen/romashka",
    sheep_ram: "pen/ram",
    goat: "pen/goat",
    chick: "animal/chick",
    hen: "animal/hen",
    rooster: "animal/rooster",
    goldfish: "animal/goldfish",
    carp: "animal/carp",
    duck: "animal/duck",
    goose: "animal/goose",
    hamster: "animal/hamster",
    calf: "animal/calf",
    cow_zorka: "animal/cow_zorka",
    cow_nochka: "animal/cow_nochka",
    pony: "animal/pony",
    horse_raduga: "animal/horse_raduga",
    rabbit: "animal/rabbit"
  };

  function fakeAssets() {
    var a = {};
    Object.keys(ANIMAL_KEYS).forEach(function (id) { a[ANIMAL_KEYS[id]] = TINY_PNG; });
    a["ui/gerasim_hero"] = TINY_PNG;
    a["ui/gerasim_joy"] = TINY_PNG;
    return a;
  }

  function withAssets(fn) {
    var saved = window.FERMA_ASSETS;
    var was = has(window, "FERMA_ASSETS");
    window.FERMA_ASSETS = fakeAssets();
    try {
      return fn();
    } finally {
      try {
        if (was) window.FERMA_ASSETS = saved;
        else delete window.FERMA_ASSETS;
      } catch (e) {}
    }
  }

  function readLocal(rel) {
    try {
      var x = new XMLHttpRequest();
      x.open("GET", rel, false);
      x.send(null);
      if (x.status === 200 || x.status === 0) return x.responseText || "";
    } catch (e) {}
    return null;
  }

  var indexCache = null;
  function indexText() {
    if (indexCache == null) indexCache = readLocal("../index.html") || "";
    return indexCache;
  }

  function makeFakeAudio(log) {
    function FakeAudio() {
      this.src = "";
      this.currentTime = 0;
      this.volume = 1;
      this.listeners = {};
    }
    FakeAudio.prototype.play = function () {
      log.push({ op: "play", src: this.src });
      return { then: function (onOk) { if (typeof onOk === "function") onOk(); return this; } };
    };
    FakeAudio.prototype.pause = function () { log.push({ op: "pause", src: this.src }); };
    FakeAudio.prototype.addEventListener = function (name, fn) {
      this.listeners[name] = this.listeners[name] || [];
      this.listeners[name].push(fn);
    };
    FakeAudio.prototype.removeEventListener = function () {};
    return FakeAudio;
  }

  function makeFakeCtx() {
    return {
      state: "running",
      currentTime: 0,
      destination: {},
      resume: function () { return Promise.resolve(); },
      createOscillator: function () {
        return { type: "sine", frequency: { setValueAtTime: function () {} }, connect: function () {}, start: function () {}, stop: function () {} };
      },
      createGain: function () {
        return { gain: { setValueAtTime: function () {}, exponentialRampToValueAtTime: function () {} }, connect: function () {} };
      }
    };
  }

  function audioReset() {
    if (!F.Audio) return;
    F.Audio.setEnabled(null);
    F.Audio.setVoice(null);
    F.Audio.setSound(null);
    F.Audio.init({ audioFactory: null, contextFactory: null, getSettings: null });
    F.Audio.stopAll();
  }

  function installFakeAudio() {
    var log = [];
    var calls = { voice: [], dog: [], sfx: [], unlock: 0 };
    var Fake = makeFakeAudio(log);
    F.Audio.init({
      audioFactory: function () { return new Fake(); },
      contextFactory: function () { return makeFakeCtx(); }
    });
    var A = F.Audio;
    var orig = { playVoice: A.playVoice, playDog: A.playDog, playSfx: A.playSfx, unlock: A.unlock };
    A.playVoice = function (k, o) { calls.voice.push(String(k)); return orig.playVoice.call(A, k, o); };
    A.playDog = function (k, o) { calls.dog.push(String(k)); return orig.playDog.call(A, k, o); };
    A.playSfx = function (n, o) { calls.sfx.push(String(n)); return orig.playSfx.call(A, n, o); };
    A.unlock = function () { calls.unlock++; return orig.unlock.call(A); };
    return {
      log: log,
      calls: calls,
      lastVoice: function () { return calls.voice.length ? calls.voice[calls.voice.length - 1] : null; },
      lastDog: function () { return calls.dog.length ? calls.dog[calls.dog.length - 1] : null; },
      restore: function () {
        A.playVoice = orig.playVoice;
        A.playDog = orig.playDog;
        A.playSfx = orig.playSfx;
        A.unlock = orig.unlock;
        audioReset();
      }
    };
  }

  function installSpeechSpy() {
    var count = { speak: 0, cancel: 0 };
    var desc = null;
    var descU = null;
    try { desc = Object.getOwnPropertyDescriptor(window, "speechSynthesis"); } catch (e) { desc = null; }
    try { descU = Object.getOwnPropertyDescriptor(window, "SpeechSynthesisUtterance"); } catch (e0) { descU = null; }
    var spy = { speak: function () { count.speak++; }, cancel: function () { count.cancel++; }, getVoices: function () { return []; } };
    function SpyUtterance(t) { this.text = String(t); }
    try {
      Object.defineProperty(window, "speechSynthesis", { value: spy, configurable: true, writable: true });
      Object.defineProperty(window, "SpeechSynthesisUtterance", { value: SpyUtterance, configurable: true, writable: true });
    } catch (e1) {
      try { window.speechSynthesis = spy; window.SpeechSynthesisUtterance = SpyUtterance; } catch (e2) {}
    }
    return {
      count: count,
      restore: function () {
        try {
          if (desc) Object.defineProperty(window, "speechSynthesis", desc);
          else { try { delete window.speechSynthesis; } catch (e3) { window.speechSynthesis = undefined; } }
        } catch (e4) {}
        try {
          if (descU) Object.defineProperty(window, "SpeechSynthesisUtterance", descU);
          else { try { delete window.SpeechSynthesisUtterance; } catch (e5) { window.SpeechSynthesisUtterance = undefined; } }
        } catch (e6) {}
      }
    };
  }

  function isCorrectDog(key) {
    return /^(yap|bark_happy)_/.test(String(key || ""));
  }

  function isSoftDog(key) {
    return /^(sniff|sigh_soft)_/.test(String(key || ""));
  }

  // ======================= 1. Спрайты 17 животных =======================

  test("M4-D спрайты: все 17 животных имеют ключ спрайта и встроенный PNG-ассет", function () {
    var animals = F.Content.getCatalogList().filter(function (it) { return it && it.kind === "animal"; });
    eq(animals.length, 17, "17 животных");
    var index = indexText();
    assert(index.length > 1000000, "index.html прочитан (" + index.length + " символов)");
    var seenKeys = {};
    animals.forEach(function (a) {
      var key = F.Farm.animalSpriteKey(a.id);
      assert(key, "нет ключа спрайта у " + a.id);
      eq(key, ANIMAL_KEYS[a.id], "ключ спрайта " + a.id);
      assert(!seenKeys[key], "дубль ключа " + key);
      seenKeys[key] = true;
      eq(a.sprite, key, "catalog sprite совпадает с ключом животного: " + a.id);
    });
    eq(Object.keys(seenKeys).length, 17, "17 уникальных ключей спрайтов");
    Object.keys(ANIMAL_KEYS).forEach(function (id) {
      var key = ANIMAL_KEYS[id];
      var needle = '"' + key + '": "data:image/png;base64,iVBOR';
      assert(index.indexOf(needle) !== -1, "index.html: нет PNG-ассета " + key);
    });
    var animalKeys = Object.keys(ANIMAL_KEYS).filter(function (id) { return ANIMAL_KEYS[id].indexOf("animal/") === 0; });
    eq(animalKeys.length, 14, "14 новых animal/*");
    var zonesWithAnimals = 0;
    F.Farm.ZONES.forEach(function (z) {
      if (!z.animalIds || !z.animalIds.length) return;
      zonesWithAnimals++;
      z.animalIds.forEach(function (id) {
        assert(F.Farm.animalSpriteKey(id), "ключ спрайта для animalIds зоны " + z.id + ": " + id);
      });
    });
    eq(zonesWithAnimals, 7, "7 зон с животными: coop, pond, ambarn, cowshed, stable, garden, pen");
    // иконки улучшений и аксессуаров
    eq(typeof F.Farm.iconForUpgrade, "function", "F.Farm.iconForUpgrade");
    assert(F.Farm.iconForUpgrade("coop_perch", "coop") !== "✨", "иконка насеста своя");
    assert(F.Farm.iconForUpgrade("pond_bridge", "pond") !== F.Farm.iconForUpgrade("coop_perch", "coop"), "иконки улучшений различаются");
  });

  test("M4-D зона coop: owned hen рисуется спрайтом animal/hen; pond — до 12 + «ещё N»; pen не сломан", function () {
    var canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 600;
    canvas.style.display = "block";
    document.body.appendChild(canvas);
    try {
      var st = baseState({
        owned: { sheep_romashka: 1, sheep_ram: 1, goat: 1, hen: 1, chick: 2, coop_perch: 1, coop_lamp: 1 },
        unlockedZones: F.Farm.getZoneIds()
      });
      var view = F.Farm.createView({ canvas: canvas, state: st, assets: fakeAssets() });
      try {
        assert(view.enterZone("coop") === true, "coop открыт");
        view.draw();
        var dbg = view.getDebugState();
        assert(dbg.drawOrder.indexOf("sprites") !== -1, "зона рисует sprites");
        assert(dbg.drawOrder.indexOf("badges") !== -1, "зона рисует badges улучшений");
        eq(dbg.zoneSprites.total, 3, "в coop 3 головы (hen + 2 chick)");
        var henDrawn = null;
        dbg.zoneSprites.drawn.forEach(function (d) { if (d.itemId === "hen") henDrawn = d; });
        assert(henDrawn, "курочка среди нарисованных спрайтов");
        eq(henDrawn.key, "animal/hen", "ключ спрайта курочки");
        assert(henDrawn.src === true, "у курочки есть src ассета");
        var coopPoly = F.Farm.getZone("coop").roamArea;
        var henInst = dbg.instances.filter(function (it) { return it.itemId === "hen"; })[0];
        assert(henInst, "инстанс hen в placement");
        assert(F.Farm.PEN_MAP.isInPolygon({ x: henInst.x, y: henInst.y }, coopPoly), "курочка в roamArea курятника");

        // pen: старые спрайты pen/* на месте
        view.enterZone("pen");
        view.draw();
        var pendbg = view.getDebugState();
        assert(pendbg.drawOrder.indexOf("sprites") !== -1, "pen рисует sprites");
        eq(pendbg.zoneSprites.total, 3, "в загоне 3 головы");
        var rom = pendbg.zoneSprites.drawn.filter(function (d) { return d.itemId === "sheep_romashka"; })[0];
        assert(rom && rom.key === "pen/romashka", "Ромашка из pen/romashka");

        // pond: 17 животных -> 12 видимых + «ещё 5»
        var stPond = baseState({
          owned: { goldfish: 8, carp: 4, duck: 3, goose: 2 },
          unlockedZones: F.Farm.getZoneIds()
        });
        view.enterZone("pond");
        view.destroy();
        view = F.Farm.createView({ canvas: canvas, state: stPond, assets: fakeAssets() });
        assert(view.enterZone("pond") === true, "pond открыт");
        view.draw();
        var pdbg = view.getDebugState();
        eq(pdbg.zoneSprites.total, 17, "17 животных в pond");
        eq(pdbg.zoneSprites.visible, 12, "видимых 12");
        eq(pdbg.zoneSprites.hidden, 5, "ещё 5");
        eq(pdbg.zoneSprites.drawn.length, 12, "нарисовано 12 спрайтов");
        pdbg.zoneSprites.drawn.forEach(function (d) {
          assert(d.key && d.key.indexOf("animal/") === 0, "спрайт из animal/*: " + d.key);
          assert(d.src === true, "src спрайта есть: " + d.itemId);
        });
      } finally {
        try { view.destroy(); } catch (e) {}
      }
    } finally {
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    }
  });

  // ======================= 2. Магазин и альбом =======================

  test("M4-D магазин: 17 карточек животных показывают спрайты (не жетон), аксессуары — иконки", function () {
    withAssets(function () {
      var st = baseState({ claimGift: true });
      withApp({ state: st }, function (host) {
        F.App.showScreen("shop", { from: "farm" });
        var cards = qa(host, ".shop-card");
        eq(cards.length, 17, "17 карточек животных");
        Object.keys(ANIMAL_KEYS).forEach(function (id) {
          var card = tid(host, "shop-item-" + id);
          assert(card, "карточка " + id);
          var img = q(card, "img.shop-thumb");
          assert(img, "спрайт-картинка у " + id);
          eq(img.getAttribute("data-sprite"), ANIMAL_KEYS[id], "data-sprite у " + id);
          assert((img.getAttribute("src") || "").indexOf("data:image/png;base64,") === 0, "src data URI у " + id);
          assert(!q(card, ".shop-token"), "у " + id + " нет жетона-заглушки");
        });
        // аксессуары animal_* — иконки-эмодзи по категориям
        click(tid(host, "shop-cat-animal_upgrade"), "Для животных");
        var upCards = qa(host, ".shop-card");
        eq(upCards.length, 12, "12 аксессуаров");
        var glyphs = {};
        upCards.forEach(function (c) {
          var tok = q(c, ".shop-token");
          assert(tok, "иконка-жетон у аксессуара");
          var txt = tok.textContent.trim();
          assert(txt.length > 0 && txt !== "У", "иконка не буква У: " + txt);
          assert(!glyphs[txt], "иконки уникальны: " + txt);
          glyphs[txt] = true;
        });
        var bellCard = tid(host, "shop-item-animal_bell");
        eq(q(bellCard, ".shop-token").textContent.trim(), "🔔", "колокольчик — 🔔");
      });
    });
  });

  test("M4-D альбом: «Мои звери» показывают спрайты 17 животных, аксессуары — иконки", function () {
    withAssets(function () {
      var owned = {};
      F.Content.getCatalogList().forEach(function (it) {
        if (it && it.kind === "animal") owned[it.id] = 1;
      });
      owned.animal_bell = 1;
      owned.animal_hat = 1;
      var st = baseState({ claimGift: true, owned: owned });
      try { F.Care.ensure(st); F.Care.setAccessory(st, "hen", "animal_bell"); if (st.care && st.care.hen) st.care.hen.stage = 2; } catch (e) {}
      withApp({ state: st }, function (host) {
        F.App.showScreen("album");
        Object.keys(ANIMAL_KEYS).forEach(function (id) {
          var card = tid(host, "album-animal-" + id);
          assert(card, "карточка альбома " + id);
          var img = q(card, "img.album-thumb");
          assert(img, "спрайт в альбоме у " + id);
          eq(img.getAttribute("data-sprite"), ANIMAL_KEYS[id], "data-sprite альбома " + id);
          assert(!q(card, ".album-token"), "у " + id + " нет жетона-заглушки");
        });
        var henCard = tid(host, "album-animal-hen");
        var accBtn = tid(host, "album-accessory-hen-animal_bell");
        assert(accBtn, "кнопка аксессуара колокольчика");
        assert(accBtn.textContent.indexOf("🔔") !== -1, "иконка 🔔 на кнопке аксессуара: " + accBtn.textContent);
        var cur = tid(host, "album-accessory-current-hen");
        assert(cur && cur.textContent.indexOf("🔔") !== -1 && cur.textContent.indexOf("Колокольчик-медальон") !== -1, "надетый аксессуар с иконкой");
        var ownBell = tid(host, "album-owned-animal_bell");
        assert(ownBell && ownBell.textContent.indexOf("🔔") !== -1, "купленный аксессуар с иконкой в альбоме");
        var ownHat = tid(host, "album-owned-animal_hat");
        assert(ownHat && ownHat.textContent.indexOf("👒") !== -1, "шляпка с иконкой 👒");
        assert(henCard, "карточка hen на месте");
      });
    });
  });

  test("M4-D зона DOM: мини-спрайт у животного и иконка у улучшения", function () {
    withAssets(function () {
      var st = baseState({
        owned: { sheep_romashka: 1, hen: 1, coop_perch: 1, coop_lamp: 1 },
        unlockedZones: F.Farm.getZoneIds()
      });
      withApp({ state: st }, function (host) {
        F.App.showScreen("zone", { zoneId: "coop" });
        var badge = tid(host, "zone-animal-hen");
        assert(badge, "бейдж курочки в зоне");
        var img = q(badge, "img.farm-zone-badge-sprite");
        assert(img, "мини-спрайт курочки в DOM-бейдже");
        eq(img.getAttribute("data-sprite"), "animal/hen", "data-sprite мини-спрайта");
        assert(badge.textContent.indexOf("Курочка") !== -1, "имя курочки читаемо");
        var up = tid(host, "zone-upgrade-coop_perch");
        assert(up, "бейдж улучшения насеста");
        assert(up.getAttribute("data-icon"), "у насеста есть иконка");
        assert(q(up, ".farm-zone-badge-icon"), "иконка-эмодзи в бейдже");
        assert(up.textContent.indexOf("Насест-лесенка") !== -1, "название улучшения читаемо");
      });
    });
  });

  // ======================= 3. Аудио-интеграция =======================

  test("M4-D аудио: приветствие, верный ответ и серия — playVoice нужной ситуации, без speechSynthesis", function () {
    var speech = installSpeechSpy();
    var spies = installFakeAudio();
    try {
      var st = baseState({ claimGift: true });
      withApp({ state: st }, function (host) {
        // приветствие на меню
        eq(spies.lastVoice(), "greeting_first", "приветствие озвучено greeting_first");
        assert(isCorrectDog(spies.lastDog()), "Пират радостно встречает: " + spies.lastDog());
        assert(speech.count.speak === 0, "speechSynthesis не вызывается на приветствии");

        // верный ответ
        openExercise(st, "a-01");
        answerCorrect(host);
        eq(spies.lastVoice(), "correct_1", "верный ответ — correct_1");
        assert(/^correct_/.test(spies.lastVoice()), "голос верного ответа");
        assert(isCorrectDog(spies.lastDog()), "собака радуется верному ответу: " + spies.lastDog());
        assert(spies.calls.sfx.indexOf("correct") !== -1, "сигнал correct через F.Audio.playSfx");

        // серия из 3 первых попыток (a-01, a-02, a-04 — все choice)
        openExercise(st, "a-02");
        answerCorrect(host);
        openExercise(st, "a-04");
        answerCorrect(host);
        eq(spies.lastVoice(), "streak_3", "третья подряд — streak_3");
        assert(/^bark_happy_/.test(spies.lastDog()), "серия — Пират радостно лает: " + spies.lastDog());
        eq(speech.count.speak, 0, "speechSynthesis не вызывался ни разу");
      });
    } finally {
      spies.restore();
      speech.restore();
    }
  });

  test("M4-D аудио: ошибка — мягкие wrong_1/hint_1 и sniff/sigh_soft, без грустного визга", function () {
    var speech = installSpeechSpy();
    var spies = installFakeAudio();
    try {
      var st = baseState({ claimGift: true });
      withApp({ state: st }, function (host) {
        openExercise(st, "a-01");
        var beforeVoice = spies.calls.voice.length;
        var beforeDog = spies.calls.dog.length;
        answerWrong(host);
        eq(spies.lastVoice(), "wrong_1", "первая ошибка — wrong_1");
        assert(isSoftDog(spies.lastDog()), "ошибка — мягкий звук Пирата: " + spies.lastDog());
        assert(spies.calls.sfx.indexOf("soft") !== -1, "мягкий сигнал soft");
        assert(spies.calls.voice.slice(beforeVoice).every(function (k) { return /^(wrong_|hint_)/.test(k); }), "голоса ошибок только wrong/hint");
        assert(spies.calls.dog.slice(beforeDog).every(isSoftDog), "собака при ошибке только sniff/sigh_soft");
        assert(!spies.calls.dog.slice(beforeDog).some(function (k) { return /whine_happy/.test(k); }), "без whine_happy на ошибку");

        answerWrong(host);
        eq(spies.lastVoice(), "hint_1", "вторая ошибка — подсказка hint_1");
        assert(isSoftDog(spies.lastDog()), "подсказка — мягкий звук Пирата");
        eq(speech.count.speak, 0, "speechSynthesis не вызывался");
      });
    } finally {
      spies.restore();
      speech.restore();
    }
  });

  test("M4-D аудио: покупка, кормление, приз, сон и возвращение — свои клипы и звуки", function () {
    var spies = installFakeAudio();
    try {
      var st = baseState({ claimGift: true, completed: [] });
      st.settings = { sound: true, voice: true, reducedMotion: false, noDanger: false };
      withApp({ state: st }, function (host) {
        // покупка (лакомство, не животное -> без сцены героя)
        F.App.showScreen("shop", { from: "farm" });
        click(tid(host, "shop-cat-treat"), "Лакомства");
        click(tid(host, "shop-buy-treat_carrots"), "Купить морковки");
        assert(spies.calls.sfx.indexOf("buy") !== -1, "покупка — сигнал buy");
        eq(spies.lastVoice(), "purchase_1", "покупка — purchase_1");
        assert(/^bark_happy_/.test(spies.lastDog()), "покупка — Пират радуется: " + spies.lastDog());

        // кормление
        F.App.openCare("pen");
        eq(spies.lastVoice(), "feeding_1", "открытие ухода — feeding_1");
        click(tid(host, "care-feed-quick"), "Покормить");
        eq(spies.lastVoice(), "feeding_2", "кормление — feeding_2");
        eq(spies.lastDog(), "eat_1", "кормление — Пират ест (eat_1)");
        F.App.closeCare(false);

        // приз раздела
        F.App.showScreen("prize", { sectionId: "a" });
        assert(spies.calls.sfx.indexOf("prize") !== -1, "приз — сигнал prize");
        eq(spies.lastVoice(), "section_done_1", "приз — section_done_1");
        assert(/^bark_happy_/.test(spies.lastDog()), "приз — Пират лает: " + spies.lastDog());

        // сон
        F.App.showRestScene();
        eq(spies.lastVoice(), "sleep_1", "отдых — sleep_1");
        eq(spies.lastDog(), "yawn_1", "сон — Пират зевает");
        F.App.showRestScene();
        eq(spies.lastVoice(), "sleep_2", "второй отдых — sleep_2");
        eq(spies.lastDog(), "snore_1", "сон — Пират сопит/храпит");

        // возвращение на ферму из меню
        F.App.showScreen("menu");
        F.App.showScreen("farm");
        eq(spies.lastVoice(), "return_1", "возвращение — return_1");
        assert(/^bark_happy_/.test(spies.lastDog()), "возвращение — Пират лает");
      });
    } finally {
      spies.restore();
    }
  });

  test("M4-D аудио: настройки sound/voice управляют F.Audio и сохраняются; подписи обновлены", function () {
    var spies = installFakeAudio();
    try {
      var st = baseState({ claimGift: true });
      withApp({ state: st }, function (host) {
        F.App.showScreen("settings");
        var soundRow = tid(host, "set-sound");
        var voiceRow = tid(host, "set-voice");
        assert(soundRow && soundRow.closest(".settings-row").textContent.indexOf("Звуки фермы и Пирата") !== -1, "подпись «Звуки фермы и Пирата»");
        assert(voiceRow && voiceRow.closest(".settings-row").textContent.indexOf("Голос Герасима") !== -1, "подпись «Голос Герасима»");

        click(soundRow, "выключить звук");
        eq(st.settings.sound, false, "sound выключен");
        eq(F.Audio.getState().sound, false, "F.Audio.sound follow settings");
        eq(F.Audio.getState().currentDog, null, "выключение звука остановило Пирата");
        eq(F.Audio.playSfx("correct"), false, "playSfx молчит при sound=false");
        F.Audio.playDog("bark_happy_1");
        eq(F.Audio.getState().currentDog, null, "playDog пропускается при sound=false");

        click(voiceRow, "выключить голос");
        eq(st.settings.voice, false, "voice выключен");
        eq(F.Audio.getState().voice, false, "F.Audio.voice follow settings");
        eq(F.Audio.getState().currentVoice, null, "выключение голоса остановило реплику");
        F.Audio.playVoice("correct_1");
        eq(F.Audio.getState().currentVoice, null, "playVoice пропускается при voice=false");
        var loaded = F.Storage.load();
        eq(loaded.settings.sound, false, "sound сохранён");
        eq(loaded.settings.voice, false, "voice сохранён");

        // возвращаем звук (голос всё ещё выключен): верный ответ озвучивает только Пирата
        F.App.showScreen("settings");
        click(tid(host, "set-sound"), "включить звук обратно");
        eq(st.settings.sound, true, "sound снова включён");
        openExercise(st, "a-01");
        answerCorrect(host);
        eq(F.Audio.getState().currentVoice, null, "голос не играет при voice=false");
        assert(F.Audio.getState().currentDog !== null, "собака играет при sound=true");

        F.App.showScreen("settings");
        click(tid(host, "set-voice"), "включить голос");
        eq(st.settings.voice, true, "voice включён");
        eq(F.Audio.getState().voice, true, "F.Audio.voice снова true");
      });
    } finally {
      spies.restore();
    }
  });

  test("M4-D аудио: первый жест вызывает F.Audio.unlock; mute и headless без устройства не бросают", function () {
    var spies = installFakeAudio();
    try {
      var st = baseState({ claimGift: true });
      withApp({ state: st }, function () {
        var before = spies.calls.unlock;
        var ev;
        try {
          ev = new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId: 1, button: 0, isPrimary: true });
        } catch (e) {
          ev = document.createEvent("Event");
          ev.initEvent("pointerdown", true, true);
        }
        document.dispatchEvent(ev);
        eq(spies.calls.unlock, before + 1, "pointerdown вызывает F.Audio.unlock один раз");
        eq(F.Audio.getState().unlocked, true, "F.Audio разблокирован");
        document.dispatchEvent(ev);
        eq(spies.calls.unlock, before + 1, "повторный жест не вызывает unlock снова");
      });

      withApp({ state: baseState({ claimGift: true }) }, function () {
        var before2 = spies.calls.unlock;
        var kev = new KeyboardEvent("keydown", { key: "Enter", bubbles: true });
        document.dispatchEvent(kev);
        eq(spies.calls.unlock, before2 + 1, "keydown тоже разблокирует аудио");
      });

      // mute
      F.Audio.mute(true);
      eq(F.Audio.playSfx("correct"), false, "mute глушит сигналы");
      F.Audio.playVoice("correct_1");
      F.Audio.playDog("bark_happy_1");
      var muted = F.Audio.getState();
      eq(muted.enabled, false, "mute: enabled false");
      eq(muted.voice, false, "mute глушит голос");
      eq(muted.sound, false, "mute глушит собаку");
      eq(muted.currentVoice, null, "mute: голос не играет");
      eq(muted.currentDog, null, "mute: собака не играет");
      F.Audio.mute(false);
      eq(F.Audio.getState().enabled, true, "mute(false) возвращает звук");
    } finally {
      spies.restore();
    }
    // реальные фабрики в headless (без аудиоустройства) — без исключений
    audioReset();
    try {
      var r1 = F.Audio.unlock();
      assert(r1 === true || r1 === false, "unlock вернул boolean");
      var p1 = F.Audio.playVoice("greeting_first");
      var p2 = F.Audio.playDog("bark_happy_1");
      var p3 = F.Audio.speak("correct_1");
      F.Audio.playSfx("correct");
      F.Audio.playSfx("prize");
      F.Audio.speak("вопрос текстом, которого нет в озвучке");
      F.Audio.playDog("unknown_key");
      F.Audio.stopVoice();
      F.Audio.stopDog();
      F.Audio.stopAll();
      var stt = F.Audio.getState();
      assert(typeof stt.unlocked === "boolean", "getState после реального окружения");
      assert(p1 && typeof p1.then === "function", "playVoice возвращает promise-подобный объект");
      assert(p2 && typeof p2.then === "function", "playDog возвращает promise-подобный объект");
      assert(p3 && typeof p3.then === "function", "speak возвращает promise-подобный объект");
    } catch (e) {
      throw new Error("F.Audio бросил без аудиоустройства: " + (e && e.message ? e.message : e));
    } finally {
      audioReset();
    }
  });

  test("M4-D аудио: 38 старых клипов Герасима + банк M7-VOICE и 16 клипов Пирата доступны", function () {
    var V = window.FERMA_VOICE;
    var D = window.FERMA_DOG;
    assert(V && V.clips && V.manifest && V.meta, "FERMA_VOICE загружен");
    assert(D && D.clips && D.manifest && D.meta, "FERMA_DOG загружен");
    var vk = Object.keys(V.clips);
    assert(vk.length > 38, "клипов Герасима больше 38 (старые 38 + банк M7): " + vk.length);
    eq(V.meta.speaker, "eugene", "голос eugene");
    eq(V.meta.mode, "natural", "натуральный режим");
    vk.forEach(function (k) {
      assert(F.Audio.hasVoice(k), "F.Audio.hasVoice(" + k + ")");
    });
    var lines = 0;
    var shorts = 0;
    var bank = {};
    vk.forEach(function (k) {
      var kind = V.manifest[k].kind;
      if (kind === "line") lines++;
      else if (kind === "ui") shorts++;
      else bank[kind] = (bank[kind] || 0) + 1;
      eq(V.manifest[k].speaker, "eugene", "speaker " + k);
    });
    eq(lines, 25, "25 реплик");
    eq(shorts, 13, "13 коротких фраз");
    assert(bank.full > 0 && bank.chunk > 0 && bank.num > 0 && bank.reward > 0, "клипы банка M7-VOICE на месте: " + JSON.stringify(bank));
    ["reward/one", "reward/two", "reward/series", "nums/71_gen", "nums/7_nom", "nums/5_gen"].forEach(function (k) {
      assert(has(V.clips, k), "клип банка " + k);
    });
    ["short_molodets", "short_verno", "short_umnitsa", "short_otlichno", "short_try_again", "short_show_answer",
      "short_choose_answer", "short_feed_question", "short_later", "short_next", "short_back", "short_buy", "short_collect_coins"
    ].forEach(function (k) {
      assert(has(V.clips, k), "короткая фраза " + k);
    });

    var dk = Object.keys(D.clips);
    eq(dk.length, 16, "16 клипов Пирата");
    var cats = {};
    dk.forEach(function (k) {
      assert(F.Audio.hasDog(k), "F.Audio.hasDog(" + k + ")");
      var c = D.manifest[k].category;
      cats[c] = (cats[c] || 0) + 1;
    });
    var expectedCats = { bark_happy: 3, yap: 2, whine_happy: 2, sniff: 2, sigh_soft: 2, snore: 2, yawn: 1, eat: 1, paw: 1 };
    Object.keys(expectedCats).forEach(function (c) {
      eq(cats[c], expectedCats[c], "категория Пирата " + c);
      var keys = dk.filter(function (k) { return D.manifest[k].category === c; });
      eq(keys.length, expectedCats[c], "ключи категории " + c);
    });
    eq(Object.keys(cats).length, 9, "9 категорий Пирата");

    // исходники оболочки и аудио без синтеза речи браузера
    var appSrc = readLocal("../src/ui/app.js");
    assert(appSrc && appSrc.length > 1000, "app.js прочитан");
    ["speechSynthesis", "SpeechSynthesisUtterance"].forEach(function (bad) {
      assert(appSrc.indexOf(bad) < 0, "app.js: найден " + bad);
    });
    var idx = indexText();
    assert(idx.indexOf("speechSynthesis") < 0 && idx.indexOf("SpeechSynthesisUtterance") < 0, "index.html без синтеза речи браузера");
  });

  // ======================= 4. PWA и лицензии =======================

  test("M4-D офлайн: manifest, sw.js, регистрация только http/https, precache без внешних ссылок", function () {
    var manText = readLocal("../manifest.webmanifest");
    assert(manText, "manifest.webmanifest прочитан");
    var man = JSON.parse(manText);
    eq(man.name, "Ферма Герасима", "manifest.name");
    assert(man.short_name && man.short_name.length > 0, "short_name");
    eq(man.start_url, "./", "start_url");
    eq(man.scope, "./", "scope");
    eq(man.display, "fullscreen", "display");
    assert(man.background_color && man.theme_color, "цвета manifest");
    var iconSizes = {};
    (man.icons || []).forEach(function (ic) { iconSizes[ic.sizes] = ic.src; });
    assert(iconSizes["192x192"] && iconSizes["512x512"], "иконки 192 и 512");
    assert(iconSizes["192x192"].indexOf("assets/icons/icon-192.png") !== -1, "путь иконки 192");
    assert(iconSizes["512x512"].indexOf("assets/icons/icon-512.png") !== -1, "путь иконки 512");

    var sw = readLocal("../sw.js");
    assert(sw && sw.length > 500, "sw.js прочитан");
    assert(sw.indexOf("ferma-gerasim-") !== -1, "версионированный префикс кеша");
    assert(sw.indexOf('var CACHE_VERSION = "4.2.1"') !== -1, "версия кеша 4.2.1");
    ['"./"', '"./index.html"', '"./manifest.webmanifest"', '"./assets/icons/icon-192.png"', '"./assets/icons/icon-512.png"'].forEach(function (entry) {
      assert(sw.indexOf(entry) !== -1, "precache " + entry);
    });
    ["install", "activate", "fetch", "cache.addAll", "skipWaiting", "clients.claim", "caches.keys", "caches.delete", "navigate"].forEach(function (needle) {
      assert(sw.indexOf(needle) !== -1, "sw.js: " + needle);
    });
    assert(!/https?:\/\//.test(sw), "sw.js без внешних URL");
    assert(sw.indexOf("localStorage") < 0, "sw.js не трогает localStorage");
    var idx = indexText();
    assert(idx.indexOf('<link rel="manifest" href="manifest.webmanifest">') !== -1, "index: ссылка на manifest");
    assert(idx.indexOf('name="theme-color"') !== -1, "index: theme-color");
    assert(idx.indexOf('rel="apple-touch-icon"') !== -1, "index: apple-touch-icon");
    assert(idx.indexOf('navigator.serviceWorker.register("./sw.js")') !== -1, "index: регистрация sw.js");
    assert(idx.indexOf('http:" || proto === "https:"') !== -1, "index: регистрация только http/https");
    assert(!/<script[^>]+\bsrc\s*=/.test(idx), "index без внешних script src");
    assert(!/(?:src|href)\s*=\s*["']\s*https?:\/\//i.test(idx), "index без внешних src/href");
    assert(idx.indexOf("/* ===== src/audio/voice.js ===== */") !== -1, "index: модуль voice.js");
    assert(idx.indexOf("/* ===== src/audio/dog.js ===== */") !== -1, "index: модуль dog.js");
    assert(idx.indexOf("/* ===== src/audio/audio.js ===== */") !== -1, "index: модуль audio.js");
    assert(idx.indexOf("/* ===== src/audio/audio.js ===== */") < idx.indexOf("/* ===== src/ui/app.js ===== */"), "audio.js подключён до app.js");
  });

  test("M4-D лицензии: LICENSE (MIT), LICENSE-ASSETS (CC BY-NC-SA), NOTICE (Silero/Freesound/ImageGen), согласование SOURCES", function () {
    var lic = readLocal("../LICENSE");
    assert(lic && lic.length > 300, "LICENSE прочитан");
    assert(lic.indexOf("MIT License") !== -1, "LICENSE: MIT License");
    assert(lic.indexOf("Permission is hereby granted, free of charge") !== -1, "LICENSE: текст MIT");

    var assets = readLocal("../LICENSE-ASSETS");
    assert(assets && assets.length > 500, "LICENSE-ASSETS прочитан");
    ["CC BY-NC-SA 4.0", "Silero", "eugene", "CC0 1.0", "ImageGen", "snakers4/silero-models"].forEach(function (needle) {
      assert(assets.indexOf(needle) !== -1, "LICENSE-ASSETS: " + needle);
    });

    var notice = readLocal("../NOTICE");
    assert(notice && notice.length > 800, "NOTICE прочитан");
    ["Silero", "v5_ru", "eugene", "snakers4/silero-models", "Freesound", "CC0 1.0", "ImageGen", "Qwen", "30.12.2026"].forEach(function (needle) {
      assert(notice.indexOf(needle) !== -1, "NOTICE: " + needle);
    });
    var urls = notice.match(/https:\/\/freesound\.org\/people\/[A-Za-z0-9_]+\/sounds\/\d+\//g) || [];
    var uniq = {};
    urls.forEach(function (u) { uniq[u] = true; });
    eq(Object.keys(uniq).length, 16, "NOTICE: 16 уникальных файлов Freesound");

    var draft = readLocal("../voice/dog_ready/NOTICE.md");
    var sources = readLocal("../voice/dog/SOURCES.md");
    assert(draft && draft.length > 500, "voice/dog_ready/NOTICE.md прочитан");
    assert(sources && sources.length > 1000, "voice/dog/SOURCES.md прочитан");
    var draftUrls = draft.match(/https:\/\/freesound\.org\/people\/[A-Za-z0-9_]+\/sounds\/\d+\//g) || [];
    var draftUniq = {};
    draftUrls.forEach(function (u) { draftUniq[u] = true; });
    eq(Object.keys(draftUniq).length, 16, "черновик NOTICE: 16 ссылок");
    Object.keys(draftUniq).forEach(function (u) {
      assert(uniq[u], "ссылка черновика есть в итоговом NOTICE: " + u);
      assert(sources.indexOf(u) !== -1, "ссылка черновика есть в SOURCES.md: " + u);
    });
    assert(draft.indexOf("CC0 1.0") !== -1 && draft.indexOf("Silero") !== -1, "черновик NOTICE согласован");

    var readme = readLocal("../README.md");
    assert(readme && readme.length > 1000, "README.md прочитан");
    ["Ферма Герасима", "F.Audio", "офлайн", "manifest.webmanifest", "sw.js", "LICENSE", "build_voice_m4.py"].forEach(function (needle) {
      assert(readme.indexOf(needle) !== -1, "README: " + needle);
    });
    assert(readme.indexOf("speechSynthesis") < 0, "README: нет speechSynthesis");
  });

  // ======================= 5. Мелкие замечания ревью M4 (M4-F) =======================

  test("M4-F иконка тракторного прицепа: тематическая 🚛, не fallback ✨", function () {
    eq(F.Farm.UPGRADE_ICONS.trailer, "🚛", "в UPGRADE_ICONS есть категория trailer");
    eq(F.Farm.iconForUpgrade("tractor_trailer", "tractor"), "🚛", "«Прицеп» получает 🚛 в зоне tractor");
    eq(F.Farm.iconForUpgrade("tractor_trailer"), "🚛", "«Прицеп» получает 🚛 и без zoneId");
    assert(F.Farm.iconForUpgrade("tractor_trailer", "tractor") !== "✨", "не fallback декора");
    assert(F.Farm.upgradeIcon("trailer") !== F.Farm.upgradeIcon("decor"), "trailer не совпадает с decor");
  });

  test("M4-F аксессуары: попона 🧥 и ленточка 🧵 вместо клубка/памятной ленты, 12 иконок уникальны", function () {
    withAssets(function () {
      var st = baseState({ claimGift: true });
      withApp({ state: st }, function (host) {
        F.App.showScreen("shop", { from: "farm" });
        click(tid(host, "shop-cat-animal_upgrade"), "Для животных");
        var cards = qa(host, ".shop-card");
        eq(cards.length, 12, "12 аксессуаров");
        var blanket = tid(host, "shop-item-animal_blanket");
        var ribbon = tid(host, "shop-item-animal_ribbon");
        assert(blanket && ribbon, "карточки попоны и ленточки");
        eq(q(blanket, ".shop-token").textContent.trim(), "🧥", "попона — 🧥");
        eq(q(ribbon, ".shop-token").textContent.trim(), "🧵", "ленточка — 🧵");
        var seen = {};
        cards.forEach(function (c) {
          var txt = q(c, ".shop-token").textContent.trim();
          assert(txt !== "🧶" && txt !== "🎗️", "старые эмодзи убраны: " + txt);
          assert(!seen[txt], "иконка уникальна: " + txt);
          seen[txt] = true;
        });
        eq(Object.keys(seen).length, 12, "12 уникальных иконок");
      });
    });
  });

  test("M4-F покупка: модальная сцена и экран доставки — одна и та же реплика, цикл растёт один раз", function () {
    withAssets(function () {
      var st = baseState({ claimGift: true });
      st.ledger.push({ id: "gift:2026-01-01", type: "gift", amount: 50, ts: 1000, date: "2026-01-01" });
      st.ledger.push({ id: "gift:2026-01-02", type: "gift", amount: 50, ts: 2000, date: "2026-01-02" });
      st.coins = F.Economy.balance(st);
      withApp({ state: st }, function (host) {
        F.App.showScreen("shop", { from: "farm" });
        click(tid(host, "shop-cat-animal_upgrade"), "Для животных");
        function buyAndCheck(itemId, expectSituation, expectCycle) {
          click(tid(host, "shop-buy-" + itemId), "Купить " + itemId);
          var scene = tid(host, "hero-scene-purchase");
          assert(scene, "сцена покупки " + itemId);
          eq(scene.getAttribute("data-situation"), expectSituation, "ситуация модальной сцены " + itemId);
          var heroText = tid(host, "hero-scene-text").textContent;
          var deliveryHero = tid(host, "shop-delivery-hero");
          assert(deliveryHero, "реплика на экране доставки " + itemId);
          assert(deliveryHero.textContent.indexOf("Герасим: " + heroText) === 0,
            "текст под модалкой совпадает с модальной сценой: " + deliveryHero.textContent + " vs " + heroText);
          eq(F.App._purchaseCycle, expectCycle, "цикл покупок после " + itemId);
          click(tid(host, "hero-scene-ok"), "Закрыть сцену");
        }
        buyAndCheck("animal_ribbon", "purchase_1", 1);
        buyAndCheck("animal_bow", "purchase_2", 2);
      });
    });
  });

  test("M4-F спрайт животного у края roamArea не обрезается по X на узком экране 390×844", function () {
    var canvas = document.createElement("canvas");
    canvas.style.display = "block";
    canvas.style.width = "390px";
    canvas.style.height = "844px";
    document.body.appendChild(canvas);
    var view = null;
    try {
      var st = baseState({ owned: { chick: 1 }, unlockedZones: F.Farm.getZoneIds() });
      st.placement = { coop: { "chick#1": { itemId: "chick", x: 0.06, y: 0.74, slotId: null } } };
      view = F.Farm.createView({ canvas: canvas, state: st, assets: fakeAssets() });
      assert(view.enterZone("coop") === true, "coop открыт");
      view.draw();
      var dbg = view.getDebugState();
      eq(Math.round(dbg.size.w), 390, "ширина сцены 390");
      var ch = dbg.zoneSprites.drawn.filter(function (d) { return d.itemId === "chick"; })[0];
      assert(ch, "цыплёнок нарисован");
      assert(typeof ch.x === "number" && typeof ch.w === "number", "метрики спрайта в отладке");
      assert(ch.x >= -0.01, "левый край спрайта не за canvas: x=" + ch.x);
      assert(ch.x + ch.w <= 390.01, "правый край спрайта не за canvas: x+w=" + (ch.x + ch.w));
    } finally {
      if (view) { try { view.destroy(); } catch (e) {} }
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    }
  });

  test("M4-F пруд: стартовые позиции животных разнесены по двум рядам в воде, не у верхней кромки", function () {
    var st = baseState({ owned: { goldfish: 3, carp: 2, duck: 2, goose: 1 }, unlockedZones: F.Farm.getZoneIds() });
    F.Farm.Placement.sync(st, "pond");
    var insts = F.Farm.Placement.getInstances(st, "pond");
    var animals = insts.filter(function (i) { return i.kind === "animal"; });
    eq(animals.length, 8, "8 животных в пруду");
    var poly = F.Farm.getZone("pond").roamArea;
    var minY = 1, maxY = 0, minDist = Infinity;
    var rowYs = {};
    for (var i = 0; i < animals.length; i++) {
      var a = animals[i];
      assert(F.Farm.PEN_MAP.isInPolygon({ x: a.x, y: a.y }, poly), "животное в roamArea пруда: " + a.itemId);
      if (a.y < minY) minY = a.y;
      if (a.y > maxY) maxY = a.y;
      rowYs[Math.round(a.y * 100)] = true;
      for (var j = i + 1; j < animals.length; j++) {
        var dx = a.x - animals[j].x, dy = a.y - animals[j].y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < minDist) minDist = d;
      }
    }
    assert(minY >= 0.55, "верхний ряд не у кромки воды и ниже плашек: minY=" + minY);
    assert(maxY >= 0.85, "нижний ряд у нижней части воды: maxY=" + maxY);
    assert(Object.keys(rowYs).length >= 2, "два ряда по высоте: " + Object.keys(rowYs).join(","));
    assert(minDist >= 0.13, "спрайты не слиплись: minDist=" + minDist);
  });
})();
