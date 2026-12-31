(function (F) {
  "use strict";

  // ============================================================
  // «Ферма Герасима» — оболочка M1: экраны, навигация, магазин,
  // настройки, «Взрослым», звук и озвучка-заглушка.
  // ============================================================

  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function make(tag, opts, children) {
    var node = document.createElement(tag);
    opts = opts || {};
    if (opts.cls) node.className = opts.cls;
    if (opts.text !== undefined && opts.text !== null) node.textContent = String(opts.text);
    if (opts.testid) node.setAttribute("data-testid", opts.testid);
    if (opts.attrs) {
      for (var k in opts.attrs) {
        if (!has(opts.attrs, k)) continue;
        var v = opts.attrs[k];
        if (v === false || v === null || v === undefined) continue;
        if (v === true) node.setAttribute(k, "");
        else node.setAttribute(k, String(v));
      }
    }
    if (opts.on) {
      for (var ev in opts.on) {
        if (has(opts.on, ev) && typeof opts.on[ev] === "function") node.addEventListener(ev, opts.on[ev]);
      }
    }
    if (children) appendAll(node, children);
    if (opts.children) appendAll(node, opts.children);
    return node;
  }

  function appendAll(node, children) {
    for (var i = 0; i < children.length; i++) {
      var c = children[i];
      if (c === null || c === undefined || c === false) continue;
      if (typeof c === "string") node.appendChild(document.createTextNode(c));
      else node.appendChild(c);
    }
  }

  function clear(node) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function btn(label, opts) {
    opts = opts || {};
    var attrs = { type: "button" };
    if (opts.attrs) {
      for (var k in opts.attrs) {
        if (has(opts.attrs, k)) attrs[k] = opts.attrs[k];
      }
    }
    return make("button", {
      cls: "app-btn" + (opts.cls ? " " + opts.cls : ""),
      testid: opts.testid,
      text: label,
      attrs: attrs,
      on: opts.on
    });
  }

  // ---------- звук и голос (M4-D): только F.Audio (Герасим, Пират, сигналы) ----------

  function audioApi() {
    try {
      if (F.Audio && typeof F.Audio === "object") return F.Audio;
    } catch (e) {}
    return null;
  }

  // M11-C В5.1: разблокировка аудио тем же жестом, что и сбор (unlock → collect в одном обработчике).
  function ensureAudioUnlocked() {
    try {
      var A = audioApi();
      if (!A || typeof A.unlock !== "function") return;
      var stt = typeof A.getState === "function" ? A.getState() : null;
      if (!stt || !stt.unlocked) A.unlock();
    } catch (e) {}
  }

  function playSound(name) {
    var A = audioApi();
    if (!A || typeof A.playSfx !== "function") return false;
    try { return !!A.playSfx(name); } catch (e) { return false; }
  }

  function speak(text, opts) {
    var A = audioApi();
    if (!A || typeof A.speak !== "function") return null;
    try { return A.speak(text, opts); } catch (e) { return null; }
  }

  function playVoiceKey(key) {
    var A = audioApi();
    if (!A || typeof A.playVoice !== "function") return null;
    try { return A.playVoice(key); } catch (e) { return null; }
  }

  function dogKeysByCategory(category) {
    var out = [];
    try {
      var D = window.FERMA_DOG;
      if (D && D.manifest && D.clips && typeof D.manifest === "object") {
        for (var k in D.manifest) {
          if (!has(D.manifest, k)) continue;
          var m = D.manifest[k];
          if (!m || m.category !== category || !has(D.clips, k)) continue;
          out.push(k);
        }
      }
    } catch (e) {}
    out.sort();
    return out;
  }

  var _dogCycle = {};

  // M11-C: радостные события Пирата — только короткие весёлые лаи (bark_happy/yap),
  // визг-скулёж whine_happy из показа Пирата убран совсем.
  var DOG_HAPPY_CATEGORIES = ["bark_happy", "yap"];

  F.Dog = {
    HAPPY_CATEGORIES: DOG_HAPPY_CATEGORIES,
    happyKeys: function () {
      var out = [];
      for (var i = 0; i < DOG_HAPPY_CATEGORIES.length; i++) {
        var ks = dogKeysByCategory(DOG_HAPPY_CATEGORIES[i]);
        for (var j = 0; j < ks.length; j++) out.push(ks[j]);
      }
      return out;
    },
    _debugPick: function (seed) {
      var keys = F.Dog.happyKeys();
      if (!keys.length) return null;
      var h = (F.Util && typeof F.Util.hashStr === "function") ? F.Util.hashStr(String(seed)) : 0;
      return keys[Math.abs(h) % keys.length];
    }
  };

  function playDogCategory(category, opts) {
    var A = audioApi();
    if (!A || typeof A.playDog !== "function") return null;
    var keys = dogKeysByCategory(category);
    if (!keys.length) {
      try { return A.playDog(category, opts); } catch (e) { return null; }
    }
    var idx = _dogCycle[category] || 0;
    _dogCycle[category] = (idx + 1) % keys.length;
    try { return A.playDog(keys[idx], opts); } catch (e2) { return null; }
  }

  function playVoiceSituation(situation) {
    if (!situation) return null;
    var key = String(situation);
    var ln = pickLine(key);
    if (ln && (ln.situation || ln.id)) key = ln.situation || ln.id;
    return playVoiceKey(key);
  }

  function dogCategoryForSituation(situation) {
    var s = String(situation || "");
    if (s.indexOf("greeting") === 0) return "bark_happy";
    if (s.indexOf("correct") === 0) {
      if (s === "correct_2" || s === "correct_4") return "bark_happy";
      return "yap";
    }
    if (s === "streak_3" || s === "streak_5") return "bark_happy";
    if (s.indexOf("section_done") === 0) return "bark_happy";
    if (s === "purchase_1" || s === "purchase_2") return "bark_happy";
    if (s === "purchase_3") return "yap";
    if (s === "feeding_1") return "sniff";
    if (s === "feeding_2") return "eat";
    if (s.indexOf("return") === 0) return "bark_happy";
    if (s.indexOf("wrong") === 0 || s.indexOf("hint") === 0) {
      return s.slice(-1) === "2" ? "sigh_soft" : "sniff";
    }
    if (s === "sleep_1") return "yawn";
    if (s === "sleep_2") return "snore";
    return null;
  }

  function playSituationAudio(situation) {
    if (!situation) return;
    playVoiceSituation(situation);
    var cat = dogCategoryForSituation(situation);
    if (cat) playDogCategory(cat);
  }

  // Разблокировка аудио первым жестом (pointerdown/keydown/click), один раз за запуск оболочки.
  function unbindAudioUnlock() {
    var b = App._audioListeners;
    if (!b) return;
    try {
      if (typeof document !== "undefined" && document.removeEventListener) {
        document.removeEventListener("pointerdown", b.pointer, true);
        document.removeEventListener("mousedown", b.pointer, true);
        document.removeEventListener("touchstart", b.pointer, true);
        document.removeEventListener("keydown", b.key, true);
        document.removeEventListener("click", b.pointer, true);
      }
    } catch (e) {}
    App._audioListeners = null;
  }

  function bindAudioUnlock() {
    unbindAudioUnlock();
    try {
      if (typeof document === "undefined" || !document.addEventListener) return;
      var fired = false;
      function onGesture() {
        if (fired) return;
        fired = true;
        try {
          var A = audioApi();
          if (A && typeof A.unlock === "function") A.unlock();
        } catch (e) {}
      }
      var onPointer = function () { onGesture(); };
      var onKey = function () { onGesture(); };
      App._audioListeners = { pointer: onPointer, key: onKey };
      document.addEventListener("pointerdown", onPointer, true);
      document.addEventListener("mousedown", onPointer, true);
      document.addEventListener("touchstart", onPointer, true);
      document.addEventListener("keydown", onKey, true);
      document.addEventListener("click", onPointer, true);
    } catch (e2) {}
  }

  // ---------- вспомогательные ----------

  function coins() {
    var st = App._state;
    if (!st) return 0;
    try {
      if (F.Economy && typeof F.Economy.balance === "function") return F.Economy.balance(st);
    } catch (e) {}
    return typeof st.coins === "number" && isFinite(st.coins) ? st.coins : 0;
  }

  function coinWord(n) {
    var v = Math.abs(Math.floor(Number(n) || 0));
    var m10 = v % 10;
    var m100 = v % 100;
    if (m10 === 1 && m100 !== 11) return "монетка";
    if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return "монетки";
    return "монеток";
  }

  function completedCount(state) {
    var n = 0;
    if (!state || !state.completed || typeof state.completed !== "object") return 0;
    for (var k in state.completed) {
      if (has(state.completed, k) && state.completed[k]) n++;
    }
    return n;
  }

  function hasSavedProgress(state) {
    if (!state) return false;
    if (completedCount(state) > 0) return true;
    if (state.owned && typeof state.owned === "object") {
      for (var k in state.owned) {
        if (!has(state.owned, k)) continue;
        if (k === "sheep_romashka") continue;
        if (Number(state.owned[k]) > 0) return true;
      }
    }
    if (Array.isArray(state.ledger)) {
      for (var i = 0; i < state.ledger.length; i++) {
        var ev = state.ledger[i];
        if (ev && ev.type && ev.type !== "gift") return true;
      }
    }
    return false;
  }

  function zoneInfo(id) {
    try {
      var cat = F.Content && F.Content.catalog;
      if (cat) {
        if (cat.zonesById && cat.zonesById[id]) return cat.zonesById[id];
        if (Array.isArray(cat.zones)) {
          for (var i = 0; i < cat.zones.length; i++) {
            if (cat.zones[i] && cat.zones[i].id === id) return cat.zones[i];
          }
        }
      }
      if (F.Content && typeof F.Content.getZone === "function") {
        var z = F.Content.getZone(id);
        if (z) return z;
      }
    } catch (e) {}
    return null;
  }

  function pennSprites() {
    try {
      if (F.Farm && F.Farm.PEN_MAP && F.Farm.PEN_MAP.sprites) return F.Farm.PEN_MAP.sprites;
    } catch (e) {}
    return {};
  }

  function hasPenSprite(itemId) {
    var sp = pennSprites();
    return !!(sp && has(sp, itemId) && sp[itemId]);
  }

  function spriteAsset(key) {
    try {
      if (key && window.FERMA_ASSETS && typeof window.FERMA_ASSETS[key] === "string") return window.FERMA_ASSETS[key];
    } catch (e) {}
    return null;
  }

  function catalogItems() {
    try {
      if (F.Content && typeof F.Content.getCatalogList === "function") {
        var list = F.Content.getCatalogList();
        if (Array.isArray(list)) return list;
      }
    } catch (e) {}
    return [];
  }

  function catalogPrizes() {
    try {
      var cat = F.Content && F.Content.catalog;
      if (cat && Array.isArray(cat.prizes)) return cat.prizes;
    } catch (e) {}
    return [];
  }

  function isItemAvailable(state, item) {
    try {
      if (F.Content && typeof F.Content.isItemAvailable === "function") return !!F.Content.isItemAvailable(state, item);
    } catch (e) {}
    return false;
  }

  function sectionLetterOf(id) {
    try {
      var meta = F.Progress.getSectionMeta(id);
      if (meta && meta.letter) return meta.letter;
    } catch (e) {}
    return id;
  }

  function sectionMetaOf(id) {
    try {
      if (F.Progress && typeof F.Progress.getSectionMeta === "function") return F.Progress.getSectionMeta(id);
    } catch (e) {}
    return null;
  }

  // Короткая причина, почему товар закрыт (силуэт без цены и без кнопки).
  function itemLockReason(state, item) {
    if (!item) return "Скоро";
    var after = item.opensAfter || "start";
    if (after !== "start" && after !== "first_animal") {
      var meta = sectionMetaOf(after);
      if (meta && meta.available === false) {
        return "Скоро — после раздела «" + sectionLetterOf(after) + "»";
      }
      return "Откроется после раздела «" + sectionLetterOf(after) + "»";
    }
    if (after === "first_animal") return "Нужно первое животное";
    if (item.zoneId && item.zoneId !== "farm") {
      var z = zoneInfo(item.zoneId);
      if (z && z.opensAfter) {
        var zm = sectionMetaOf(z.opensAfter);
        if (zm && zm.available === false) return "Скоро — после раздела «" + sectionLetterOf(z.opensAfter) + "»";
        return "Зона откроется после раздела «" + (z.opensAfterLetter || sectionLetterOf(z.opensAfter)) + "»";
      }
      return "Зона ещё закрыта";
    }
    return "Скоро";
  }

  function rarityClass(rarity) {
    var r = String(rarity || "");
    if (r.indexOf("золот") >= 0) return "rarity-zolot";
    if (r.indexOf("тёпл") >= 0 || r.indexOf("теп") >= 0) return "rarity-tepl";
    if (r.indexOf("памят") >= 0) return "rarity-pamyat";
    return "rarity-obych";
  }

  function kindCategory(kind) {
    if (kind === "animal") return "animal";
    if (kind === "treat") return "treat";
    if (kind === "decor") return "decor";
    if (kind === "animal_upgrade") return "animal_upgrade";
    return "upgrade";
  }

  var ANIMAL_UPGRADE_GLYPHS = {
    animal_bell: "🔔", animal_bow: "🎀", animal_blanket: "🧥", animal_hat: "👒",
    animal_scarf: "🧣", animal_lunch: "🍲", animal_bedding: "🛏️", animal_ball: "⚽",
    animal_brush: "🧹", animal_cookie: "🍪", animal_ribbon: "🧵", animal_raincoat: "☔"
  };

  function kindTokenLetter(kind, itemId) {
    if (kind === "animal") return "Ж";
    if (kind === "treat") return "Л";
    if (kind === "decor") return "Д";
    if (kind === "animal_upgrade") return ANIMAL_UPGRADE_GLYPHS[itemId] || "🐾";
    return "П";
  }

  // M4-D: ключ спрайта всех 17 животных (pen/* для загона, animal/<id> для остальных).
  function itemSpriteKey(item) {
    if (!item) return null;
    if (item.sprite) return item.sprite;
    if (item.kind !== "animal" || !item.id) return null;
    try {
      if (F.Farm && typeof F.Farm.animalSpriteKey === "function") return F.Farm.animalSpriteKey(item.id);
    } catch (e) {}
    return null;
  }

  // M11-C В8 (уточнение): стадии из движка ухода — care.stage 0/1/2 (Малыш/Подросток/Взрослый).
  // Сейвы без поля stage — взрослый (обратная совместимость).
  function animalStageValue(animalId, state) {
    try {
      if (careReady() && state && state.care && Object.prototype.hasOwnProperty.call(state.care, animalId)) {
        var raw = state.care[animalId];
        if (raw && typeof raw === "object" && Object.prototype.hasOwnProperty.call(raw, "stage")) {
          var s = Number(raw.stage);
          if (isFinite(s)) return Math.max(0, Math.min(2, Math.floor(s)));
        }
        return 2;
      }
    } catch (e) {}
    return 2;
  }

  function animalGrowthStage(animalId, state) {
    try {
      if (F.Farm && typeof F.Farm.animalStageName === "function") return F.Farm.animalStageName(animalStageValue(animalId, state));
    } catch (e) {}
    return "adult";
  }

  function animalSpriteKeyForState(item, state) {
    if (!item) return null;
    if (item.kind === "animal") {
      try {
        if (F.Farm && typeof F.Farm.animalSpriteKeyForStage === "function") {
          var k = F.Farm.animalSpriteKeyForStage(item.id, animalStageValue(item.id, state));
          if (k) return k;
        }
      } catch (e2) {}
    }
    return itemSpriteKey(item);
  }

  function animalShortPetName(animalId) {
    var full = animalShortName(animalId);
    var parts = String(full || "").trim().split(/\s+/);
    return parts.length ? parts[parts.length - 1] : String(animalId || "");
  }

  var CARE_FOOD_SPRITES = {
    grain: "item/grain", seeds: "item/treat_seeds", grass: "item/treat_seeds",
    carrot: "item/carrot", cabbage: "item/treat_carrots", hay: "item/treat_carrots",
    flakes: "item/treat_fishfood", worms: "item/treat_fishfood",
    bone: "item/treat_bone", cookie: "item/animal_cookie"
  };

  function careFoodSpriteKey(foodSel) {
    var k = CARE_FOOD_SPRITES[String(foodSel || "")];
    if (k && spriteAsset(k)) return k;
    if (spriteAsset("item/apple")) return "item/apple";
    return "item/grain";
  }

  function itemIconGlyph(item) {
    if (!item) return "";
    if (item.kind === "animal_upgrade") return ANIMAL_UPGRADE_GLYPHS[item.id] || "🐾";
    if (item.kind === "upgrade") {
      try {
        if (F.Farm && typeof F.Farm.iconForUpgrade === "function") return F.Farm.iconForUpgrade(item.id, item.zoneId) || "";
      } catch (e) {}
      return "";
    }
    if (item.kind === "treat") return "🍎";
    if (item.kind === "decor") return "✨";
    return "";
  }

  // ---------- герои и реплики (M3) ----------

  function pickLine(situation) {
    try {
      if (F.Content && typeof F.Content.getLine === "function") {
        var line = F.Content.getLine(situation);
        if (line && typeof line === "object" && line.text) return line;
      }
    } catch (e) {}
    return null;
  }

  function lineText(situation, fallback) {
    var ln = pickLine(situation);
    return ln && ln.text ? ln.text : (fallback || "");
  }

  var SITUATION_CYCLES = {
    correct: ["correct_1", "correct_2", "correct_3", "correct_4"],
    wrong: ["wrong_1", "wrong_2", "wrong_3"],
    purchase: ["purchase_1", "purchase_2", "purchase_3"],
    return: ["return_1", "return_2"],
    hint: ["hint_1", "hint_2"],
    sleep: ["sleep_1", "sleep_2"]
  };

  function closeHeroScene() {
    try {
      if (!App._root) return;
      var nodes = App._root.querySelectorAll(".app-hero-scene");
      for (var i = 0; i < nodes.length; i++) {
        if (nodes[i].parentNode) nodes[i].parentNode.removeChild(nodes[i]);
      }
    } catch (e) {}
  }

  // Сцена-модалка с портретом Герасима и Пиратом. Всегда закрывается кнопкой.
  function showHeroScene(opts) {
    opts = opts || {};
    if (!App._root) return null;
    closeHeroScene();
    var situation = opts.situation || "greeting_return";
    var line = pickLine(situation);
    var text = opts.text || (line && line.text) || "";
    var pirat = line && line.pirat ? line.pirat : "";
    var sceneAttrs = {
      role: "dialog",
      "aria-modal": "false",
      "aria-label": opts.title || "Герасим",
      "data-situation": situation
    };
    if (pirat) sceneAttrs["data-pirat-line"] = pirat;
    var scene = make("div", {
      cls: "app-hero-scene" + (opts.cls ? " " + opts.cls : ""),
      testid: opts.testid || "hero-scene",
      attrs: sceneAttrs
    });
    var card = make("div", { cls: "app-hero-card" });
    var portraitKey = opts.portrait === "joy" ? "ui/gerasim_joy" : "ui/gerasim_hero";
    var src = spriteAsset(portraitKey);
    if (src) {
      card.appendChild(make("img", {
        cls: "app-hero-portrait" + (opts.portrait === "joy" ? " is-joy" : ""),
        attrs: { src: src, alt: "Герасим и пёс Пират" }
      }));
    } else {
      card.appendChild(make("div", { cls: "app-hero-portrait app-hero-portrait-fallback", attrs: { "aria-hidden": "true" }, text: "Г" }));
    }
    var body = make("div", { cls: "app-hero-body" });
    if (opts.title) body.appendChild(make("div", { cls: "app-hero-name", testid: "hero-scene-title", text: opts.title }));
    body.appendChild(make("p", { cls: "app-hero-text", testid: "hero-scene-text", text: text }));
    if (opts.extra) body.appendChild(make("p", { cls: "app-hero-extra", testid: "hero-scene-extra", text: opts.extra }));
    var okBtn = make("button", {
      cls: "care-btn care-btn--primary app-hero-ok",
      testid: "hero-scene-ok",
      text: opts.buttonText || "Дальше",
      attrs: { type: "button" }
    });
    okBtn.addEventListener("click", function () {
      if (scene.parentNode) scene.parentNode.removeChild(scene);
      if (typeof opts.onClose === "function") {
        try { opts.onClose(); } catch (e) {}
      }
    });
    body.appendChild(okBtn);
    card.appendChild(body);
    scene.appendChild(card);
    scene.addEventListener("click", function (ev) {
      if (ev && ev.target === scene) {
        if (scene.parentNode) scene.parentNode.removeChild(scene);
        if (typeof opts.onClose === "function") {
          try { opts.onClose(); } catch (e) {}
        }
      }
    });
    App._root.appendChild(scene);
    if (!opts.silent) {
      try { playSituationAudio(situation); } catch (eA) {}
    }
    return scene;
  }

  // ============================================================
  // M9-3: сцена Герасима на рубеже 5/10/15/20 заданий раздела + медаль
  // ============================================================

  function showLevelScene(info, onClose) {
    info = info || {};
    if (!App._root) {
      if (typeof onClose === "function") { try { onClose(); } catch (e0) {} }
      return null;
    }
    closeHeroScene();
    var meta = sectionMetaOf(info.sectionId);
    var letter = meta && meta.letter ? meta.letter : String(info.sectionId || "");
    var medalName = (F.Fun && typeof F.Fun.medalName === "function") ? F.Fun.medalName(info.medal) : "";
    var lvl = (F.Fun && typeof F.Fun.levelByNumber === "function") ? F.Fun.levelByNumber(info.level) : null;
    var title = info.title || (lvl ? lvl.title : "Уровень пройден!");
    var line = info.line || (lvl ? lvl.line : "Уровень пройден!");
    var scene = make("div", {
      cls: "app-hero-scene app-level-scene",
      testid: "hero-scene-level",
      attrs: {
        role: "dialog",
        "aria-modal": "true",
        "aria-label": title,
        "data-medal": info.medal || "",
        "data-level": String(info.level || 0),
        "data-section": String(info.sectionId || "")
      }
    });
    var card = make("div", { cls: "app-hero-card app-level-card" });
    var portraits = make("div", { cls: "app-level-portraits" });
    var portraitWrap = make("div", { cls: "app-level-portrait-wrap" });
    var src = spriteAsset("ui/gerasim_joy");
    if (src) {
      portraitWrap.appendChild(make("img", { cls: "app-hero-portrait is-joy app-level-portrait", attrs: { src: src, alt: "Герасим радуется" } }));
    } else {
      portraitWrap.appendChild(make("div", { cls: "app-hero-portrait app-hero-portrait-fallback app-level-portrait", attrs: { "aria-hidden": "true" }, text: "Г" }));
    }
    var piratSrc = spriteAsset("char/pirat_peek");
    if (piratSrc) {
      portraitWrap.appendChild(make("img", { cls: "app-level-pirat", attrs: { src: piratSrc, alt: "", "data-char": "char/pirat_peek" } }));
    }
    portraits.appendChild(portraitWrap);
    card.appendChild(portraits);
    var body = make("div", { cls: "app-hero-body app-level-body" });
    body.appendChild(make("div", { cls: "app-hero-name app-level-title", testid: "hero-level-title", text: title }));
    var badge = make("div", { cls: "app-level-medal", testid: "hero-level-medal" });
    badge.appendChild(make("span", { cls: "app-level-medal-star", attrs: { "aria-hidden": "true" }, text: "★" }));
    badge.appendChild(make("span", { cls: "app-level-medal-name", testid: "hero-level-medal-name", text: medalName }));
    body.appendChild(badge);
    body.appendChild(make("p", { cls: "app-hero-text app-level-text", testid: "hero-level-text", text: line }));
    body.appendChild(make("p", { cls: "app-hero-extra", text: "Раздел «" + letter + "» · звёзд и медалей: " + (info.level || 0) + " из 4" }));
    var okBtn = make("button", {
      cls: "care-btn care-btn--primary app-hero-ok app-level-ok",
      testid: "hero-level-ok",
      text: "Дальше",
      attrs: { type: "button" }
    });
    function closeScene() {
      if (scene.parentNode) scene.parentNode.removeChild(scene);
      if (typeof onClose === "function") {
        try { onClose(); } catch (eC) {}
      }
    }
    okBtn.addEventListener("click", closeScene);
    body.appendChild(okBtn);
    card.appendChild(body);
    scene.appendChild(card);
    scene.addEventListener("click", function (ev) {
      if (ev && ev.target === scene) closeScene();
    });
    App._root.appendChild(scene);
    try {
      var vk = (F.Fun && typeof F.Fun.medalVoice === "function") ? F.Fun.medalVoice(info.medal) : "";
      if (vk) playVoiceKey(vk);
      playDogCategory("bark_happy", { volume: 0.5 });
    } catch (eA) {}
    return scene;
  }

  // ============================================================
  // M9-3: Пират в кадре (пробегает по нижней кромке или выглядывает)
  // ============================================================

  var PIRAT_GAPS = [2, 3];
  var PIRAT_RUN_MS = 3000;
  var PIRAT_PEEK_MS = 2400;
  var PIRAT_RUN_REDUCED_MS = 1800;
  var PIRAT_PEEK_REDUCED_MS = 2000;

  // M11-C В4: камео Герасима между делами — реже Пирата, через 6–9 верных ответов.
  var GERASIM_GAPS = [6, 7, 8, 9];
  var GERASIM_MS = 2800;
  var GERASIM_REDUCED_MS = 2400;
  var LIVE_GAP_ANSWERS = 2;
  var GERASIM_PHRASES = [
    { key: "short_molodets", text: "Молодец!" },
    { key: "short_otlichno", text: "Отлично!" },
    { key: "short_umnitsa", text: "Умница!" }
  ];

  function nextGerasimGap(shows) {
    var n = Math.abs(Math.floor(Number(shows) || 0));
    return GERASIM_GAPS[n % GERASIM_GAPS.length];
  }

  function nextPiratGap(shows) {
    var n = Math.abs(Math.floor(Number(shows) || 0));
    return PIRAT_GAPS[n % PIRAT_GAPS.length];
  }

  function removePiratLayer() {
    if (App._piratTimer) {
      try { clearTimeout(App._piratTimer); } catch (e0) {}
      App._piratTimer = null;
    }
    try {
      if (App._piratLayer && App._piratLayer.parentNode) App._piratLayer.parentNode.removeChild(App._piratLayer);
    } catch (e1) {}
    App._piratLayer = null;
  }

  function piratHost() {
    if (!App._root) return null;
    try {
      var scr = App._root.querySelector(".app-screen");
      if (scr) return scr;
    } catch (e) {}
    return App._root;
  }

  function showPirat(kind, opts) {
    if (!App._root) return null;
    var silent = !!(opts && opts.silent);
    var host = piratHost();
    if (!host) return null;
    removePiratLayer();
    var k = kind === "peek" ? "peek" : "run";
    var s = App._state && App._state.settings;
    var reduced = !!(s && s.reducedMotion);
    var seq = App._piratShows || 0;
    var layer = make("div", {
      cls: "app-pirat-layer " + (k === "run" ? "app-pirat-run" : "app-pirat-peek"),
      testid: "pirat-layer",
      attrs: {
        "aria-hidden": "true",
        "data-mode": k,
        "data-reduced": reduced ? "true" : "false",
        "data-dir": (seq % 2 === 0 ? "fwd" : "rev"),
        "data-side": (seq % 2 === 0 ? "right" : "left")
      }
    });
    var charKey = k === "run" ? "char/pirat_run" : "char/pirat_peek";
    var actor = make("div", { cls: "app-pirat-actor" + (reduced ? " is-reduced" : "") });
    var img = make("img", { cls: "app-pirat-sprite" + (reduced ? " is-reduced" : ""), attrs: { "data-char": charKey, alt: "" } });
    var src = spriteAsset(charKey);
    if (src) img.setAttribute("src", src);
    actor.appendChild(img);
    if (k === "run") actor.appendChild(make("span", { cls: "app-pirat-dust", attrs: { "aria-hidden": "true" } }));
    layer.appendChild(actor);
    host.appendChild(layer);
    var cat = silent ? "" : ((seq % 2 === 0) ? "yap" : "bark_happy");
    layer.setAttribute("data-sound", cat);
    App._piratLayer = layer;
    App._piratShows = seq + 1;
    App._piratLastAnswer = App._piratAnswers || 0;
    App._liveLastAnswer = App._piratLastAnswer;
    App._piratNextAt = (App._piratAnswers || 0) + nextPiratGap(App._piratShows);
    try { App._root.setAttribute("data-pirat", k); } catch (eD) {}
    if (cat) { try { playDogCategory(cat, { volume: 0.55 }); } catch (eS) {} }
    var dur = reduced ? (k === "run" ? PIRAT_RUN_REDUCED_MS : PIRAT_PEEK_REDUCED_MS) : (k === "run" ? PIRAT_RUN_MS : PIRAT_PEEK_MS);
    layer.setAttribute("data-duration", String(dur));
    App._piratTimer = setTimeout(function () {
      App._piratTimer = null;
      if (App._piratLayer === layer) removePiratLayer();
    }, dur);
    return layer;
  }

  function removeGerasimLayer() {
    if (App._gerasimTimer) {
      try { clearTimeout(App._gerasimTimer); } catch (e0) {}
      App._gerasimTimer = null;
    }
    try {
      if (App._gerasimLayer && App._gerasimLayer.parentNode) App._gerasimLayer.parentNode.removeChild(App._gerasimLayer);
    } catch (e1) {}
    App._gerasimLayer = null;
  }

  function showGerasim(kind, opts) {
    if (!App._root) return null;
    if (App._piratLayer) return null;
    try { if (App._root.querySelector(".app-hero-scene")) return null; } catch (eM) {}
    var silent = !!(opts && opts.silent);
    var host = piratHost();
    if (!host) return null;
    removeGerasimLayer();
    var k = kind === "side" ? "side" : "peek";
    var s = App._state && App._state.settings;
    var reduced = !!(s && s.reducedMotion);
    var seq = App._gerasimShows || 0;
    var phrase = GERASIM_PHRASES[seq % GERASIM_PHRASES.length];
    var layer = make("div", {
      cls: "app-gerasim-layer app-gerasim-" + k,
      testid: "gerasim-layer",
      attrs: {
        "aria-hidden": "true",
        "data-mode": k,
        "data-reduced": reduced ? "true" : "false",
        "data-side": (seq % 2 === 0 ? "right" : "left"),
        "data-phrase": phrase.key
      }
    });
    var actor = make("div", { cls: "app-gerasim-actor" + (reduced ? " is-reduced" : "") });
    var img = make("img", { cls: "app-gerasim-sprite" + (reduced ? " is-reduced" : ""), attrs: { "data-char": "ui/gerasim_joy", "data-phrase": phrase.key, alt: "" } });
    var src = spriteAsset("ui/gerasim_joy");
    if (src) img.setAttribute("src", src);
    actor.appendChild(img);
    layer.appendChild(actor);
    host.appendChild(layer);
    layer.setAttribute("data-sound", silent ? "" : phrase.key);
    App._gerasimLayer = layer;
    App._gerasimShows = seq + 1;
    App._gerasimLastAnswer = App._gerasimAnswers || 0;
    App._gerasimPhrase = phrase.key;
    App._gerasimPhraseText = phrase.text;
    App._liveLastAnswer = App._gerasimLastAnswer;
    App._gerasimNextAt = (App._gerasimAnswers || 0) + nextGerasimGap(App._gerasimShows);
    try { App._root.setAttribute("data-gerasim", k); } catch (eD) {}
    if (!silent) { try { speak(phrase.key, { volume: 0.7 }); } catch (eS) {} }
    var dur = reduced ? GERASIM_REDUCED_MS : GERASIM_MS;
    layer.setAttribute("data-duration", String(dur));
    App._gerasimTimer = setTimeout(function () {
      App._gerasimTimer = null;
      if (App._gerasimLayer === layer) removeGerasimLayer();
    }, dur);
    return layer;
  }

  function piratRoll(seedKey) {
    var h = (F.Util && typeof F.Util.hashStr === "function") ? F.Util.hashStr(String(seedKey)) : 0;
    return (h % 100) < 60;
  }

  function liveLast() {
    return (typeof App._liveLastAnswer === "number") ? App._liveLastAnswer : -99;
  }

  function maybePiratOnAnswer() {
    App._piratAnswers = (App._piratAnswers || 0) + 1;
    if (App._piratAnswers >= (App._piratNextAt || 2)) {
      if (App._gerasimLayer || (App._piratAnswers - liveLast()) < LIVE_GAP_ANSWERS) {
        App._piratNextAt = App._piratAnswers + 1;
        return;
      }
      var kind = ((App._piratShows || 0) % 2 === 0) ? "run" : "peek";
      showPirat(kind);
    }
  }

  function maybeGerasimOnAnswer(opts) {
    opts = opts || {};
    App._gerasimAnswers = (App._gerasimAnswers || 0) + 1;
    if (App._gerasimAnswers < (App._gerasimNextAt || 6)) return false;
    if (App._piratLayer) {
      App._gerasimSkips = (App._gerasimSkips || 0) + 1;
      App._gerasimNextAt = App._gerasimAnswers + 2;
      return false;
    }
    var milestone = !!(opts.milestone || App._pendingLevelScene || App._screen === "prize");
    if (milestone) {
      App._gerasimNextAt = App._gerasimAnswers + 1;
      return false;
    }
    try {
      if (App._root && App._root.querySelector(".app-hero-scene")) {
        App._gerasimNextAt = App._gerasimAnswers + 1;
        return false;
      }
    } catch (eM) {}
    if ((App._gerasimAnswers - liveLast()) < LIVE_GAP_ANSWERS) {
      App._gerasimNextAt = App._gerasimAnswers + 1;
      return false;
    }
    return !!showGerasim();
  }

  function maybePiratOnTask(exerciseId) {
    if (!App._root || !App._state) return false;
    if ((App._piratAnswers || 0) < 1) return false;
    if (App._piratLayer || App._gerasimLayer) return false;
    var last = (typeof App._piratLastAnswer === "number") ? App._piratLastAnswer : -99;
    if (((App._piratAnswers || 0) - last) < 1) return false;
    if (((App._piratAnswers || 0) - liveLast()) < LIVE_GAP_ANSWERS) return false;
    if (!piratRoll("task:" + String(exerciseId || "") + ":" + App._piratAnswers)) return false;
    showPirat(((App._piratAnswers || 0) % 2 === 0) ? "run" : "peek");
    return true;
  }

  function appendStreakStrip(mountBox, streak) {
    if (!mountBox) return;
    var cel = null;
    try { cel = mountBox.querySelector(".fg-celebrate"); } catch (e0) { cel = null; }
    if (!cel) return;
    var old = cel.querySelector(".fg-celebrate-streak");
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var n = Math.min(5, Math.max(0, Math.floor(Number(streak) || 0)));
    if (n < 2) return;
    var strip = make("div", {
      cls: "fg-celebrate-streak",
      testid: "celebrate-streak",
      attrs: { "data-streak": String(n), "aria-label": "Серия из " + n + " верных ответов" }
    });
    for (var i = 0; i < 5; i++) {
      strip.appendChild(make("span", { cls: "fg-streak-dot" + (i < n ? " is-on" : ""), attrs: { "aria-hidden": "true" } }));
    }
    cel.appendChild(strip);
  }

  // ---------- уход за животными (M3) ----------

  function careReady() {
    return !!(F.Care && typeof F.Care.feed === "function");
  }

  function ownedAnimalsInZone(state, zoneId) {
    var out = [];
    if (!state) return out;
    var list = (F.Care && Array.isArray(F.Care.ANIMALS)) ? F.Care.ANIMALS : [];
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (!a || a.zoneId !== zoneId) continue;
      var n = 0;
      try { n = F.Economy.ownedCount(state, a.id); } catch (e) { n = Number(state.owned && state.owned[a.id]) || 0; }
      if (n > 0) out.push(a);
    }
    return out;
  }

  function zoneLevelText(state, zoneId) {
    try {
      if (F.Content && typeof F.Content.getZoneLevel === "function") {
        var lv = F.Content.getZoneLevel(state, zoneId);
        if (lv) return "Уровень зоны " + lv.level + " из " + lv.max;
      }
    } catch (e) {}
    return "Уровень зоны 1 из 1";
  }

  function animalUpgradeName(id) {
    if (!id) return "";
    try {
      var list = F.Care && typeof F.Care.listAnimalUpgrades === "function" ? F.Care.listAnimalUpgrades() : [];
      for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].name;
    } catch (e) {}
    return id;
  }

  function animalHasTreat(state) {
    try {
      if (F.Economy.ownedCount(state, "animal_lunch") > 0) return "Сытный обед";
      if (F.Economy.ownedCount(state, "animal_cookie") > 0) return "Пряник-лакомство";
    } catch (e) {}
    return null;
  }

  // ---------- M11-C В9: кормление-«дразнилка» ----------

  var TEASE_DRAG_THRESHOLD = 9; // тот же порог, что у монет (В5)

  var TREAT_FOOD_CATEGORY = {
    treat_carrots: "veggies",
    treat_apples: "veggies",
    treat_ringbread: "veggies",
    treat_seeds: "grain",
    treat_cheesecrust: "grain",
    treat_fishfood: "fish",
    treat_bone: "bone",
    treat_gingerbread: "any"
  };

  function teaseAnimalIdsForTreat(state, zoneId, treatId) {
    var cat = TREAT_FOOD_CATEGORY[treatId] || "any";
    var animals = ownedAnimalsInZone(state, zoneId);
    if (cat === "any") return animals.map(function (a) { return a.id; });
    var out = [];
    for (var i = 0; i < animals.length; i++) {
      try {
        var f = F.Care.foodFor(animals[i].id);
        if (f && f.category === cat) out.push(animals[i].id);
      } catch (e) {}
    }
    return out;
  }

  function teaseTreatsForZone(state, zoneId) {
    var out = [];
    if (!careReady()) return out;
    var animals = ownedAnimalsInZone(state, zoneId);
    if (!animals.length) return out;
    var cats = {};
    for (var i = 0; i < animals.length; i++) {
      try {
        var f = F.Care.foodFor(animals[i].id);
        if (f && f.category) cats[f.category] = true;
      } catch (e) {}
    }
    var items = catalogItems();
    for (var k = 0; k < items.length; k++) {
      var it = items[k];
      if (!it || it.kind !== "treat" || !it.id) continue;
      var n = 0;
      try { n = F.Economy.ownedCount(state, it.id); } catch (e2) { n = 0; }
      if (n <= 0) continue;
      var cat = TREAT_FOOD_CATEGORY[it.id] || "any";
      if (cat !== "any" && !cats[cat]) continue;
      out.push(it);
    }
    return out;
  }

  function teaseEat(ev) {
    var state = App._state;
    if (!state || !careReady() || !ev || !ev.animalItemId) return null;
    F.Care.ensure(state);
    App._careNonce++;
    var eventId = "tease:" + ev.animalItemId + ":" + ev.treatItemId + ":" + Date.now() + ":" + App._careNonce;
    var res = null;
    try { res = F.Care.feed(state, ev.animalItemId, { eventId: eventId }); } catch (e) { res = null; }
    App._teaseLast = { ev: ev, res: res };
    if (!res || !res.ok) return res;
    try { F.Storage.save(state); } catch (e2) {}
    updateCoins();
    playSound("correct");
    if (res.grew) {
      var nm = animalShortPetName(ev.animalItemId);
      toast(res.stage === 1 ? nm + " подросла!" : nm + " выросла!");
    }
    if (res.milestone) {
      var extra = res.message;
      if (res.trickName) extra += " Трюк: «" + res.trickName + "».";
      if (res.accessoryUnlocked) extra += " Аксессуар: «" + animalUpgradeName(res.accessoryUnlocked) + "».";
      showHeroScene({
        situation: "feeding_2",
        portrait: "joy",
        title: "Новая карточка в альбоме!",
        text: lineText("feeding_2", "Смотри, как уплетает! На здоровье!"),
        extra: extra,
        buttonText: "Дальше",
        testid: "hero-scene-milestone"
      });
    } else {
      playSituationAudio("feeding_2");
    }
    return res;
  }

  // Полка лакомств в зоне: drag спрайта в точку зоны или «тап по иконке → тап по зоне».
  function bindTeaseShelf(scene, canvas, view, zoneId) {
    var state = App._state;
    if (!state || !view || typeof view.placeTeaseFood !== "function") return null;
    var treats = teaseTreatsForZone(state, zoneId);
    if (!treats.length) return null;
    var shelf = make("div", { cls: "zone-tease-shelf", testid: "tease-shelf", attrs: { "data-zone-id": zoneId } });
    shelf.appendChild(make("span", { cls: "zone-tease-label", text: "Полка лакомств" }));
    var hintEl = make("span", { cls: "zone-tease-hint", testid: "tease-hint", text: "Перетащи лакомство в луг — зверята сами дойдут." });
    var armed = null;
    var suppressClick = false;
    var defaultHint = "Перетащи лакомство в луг — зверята сами дойдут.";

    function disarm() {
      if (armed && armed.btn) armed.btn.classList.remove("is-armed");
      armed = null;
      hintEl.textContent = defaultHint;
    }

    function canvasPoint(clientX, clientY) {
      var r = null;
      try { r = canvas.getBoundingClientRect(); } catch (e) { return null; }
      if (!r || !r.width || !r.height) return null;
      if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return null;
      return { px: clientX - r.left, py: clientY - r.top };
    }

    function placeAt(px, py, it, key) {
      var hit = null;
      try { hit = view.animalHitAt(px, py); } catch (eH) {}
      var o = { itemId: it.id, foodKey: key };
      if (hit) {
        o.animalInstanceId = hit.instanceId;
      } else {
        var mp = view.screenToMap(px, py);
        o.x = mp.x;
        o.y = mp.y;
        var ids = teaseAnimalIdsForTreat(state, zoneId, it.id);
        if (ids.length) o.animalIds = ids;
      }
      var res = view.placeTeaseFood(o);
      if (res && res.ok) hintEl.textContent = hit ? it.name + " — прямо в мордочку, жуёт!" : "Положили: «" + it.name + "» — зверята заметили.";
      else if (res && res.reason === "limit") hintEl.textContent = "Уже разложено много лакомств.";
      else if (res && res.reason === "occupied") hintEl.textContent = "Там тесно — выбери свободное местечко.";
      return res;
    }

    treats.forEach(function (it) {
      var key = "item/" + it.id;
      var src = spriteAsset(key);
      var kids = [];
      if (src) kids.push(make("img", { cls: "tease-treat-img", attrs: { src: src, alt: "", "aria-hidden": "true", "data-sprite": key } }));
      else kids.push(make("span", { cls: "tease-treat-fallback", attrs: { "aria-hidden": "true" }, text: "🍎" }));
      kids.push(make("span", { cls: "tease-treat-name", text: it.name }));
      var btn = make("button", {
        cls: "tease-treat", testid: "tease-treat-" + it.id,
        attrs: { type: "button", "data-item-id": it.id }
      }, kids);
      shelf.appendChild(btn);

      btn.addEventListener("pointerdown", function (e) {
        if (e && e.button != null && e.button !== 0) return;
        var startX = e && isNumX(e.clientX) ? e.clientX : 0;
        var startY = e && isNumX(e.clientY) ? e.clientY : 0;
        var dragging = false;
        var ghost = null;
        function move(ev) {
          var cx = ev.clientX, cy = ev.clientY;
          if (!dragging) {
            var ddx = cx - startX, ddy = cy - startY;
            if (ddx * ddx + ddy * ddy < TEASE_DRAG_THRESHOLD * TEASE_DRAG_THRESHOLD) return;
            dragging = true;
            disarm();
            ghost = make("div", { cls: "tease-ghost", attrs: { "aria-hidden": "true", "data-item-id": it.id } });
            if (src) ghost.appendChild(make("img", { attrs: { src: src, alt: "" } }));
            document.body.appendChild(ghost);
          }
          ghost.style.left = cx + "px";
          ghost.style.top = cy + "px";
          var over = !!canvasPoint(cx, cy);
          try { scene.classList.toggle("is-tease-over", over); } catch (eT) {}
        }
        function cleanup() {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          window.removeEventListener("pointercancel", cancel);
          try { scene.classList.remove("is-tease-over"); } catch (eT2) {}
          if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
        }
        function up(ev) {
          cleanup();
          if (!dragging) return;
          suppressClick = true;
          setTimeout(function () { suppressClick = false; }, 350);
          var pt = canvasPoint(ev.clientX, ev.clientY);
          if (pt) placeAt(pt.px, pt.py, it, key);
        }
        function cancel() { cleanup(); }
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        window.addEventListener("pointercancel", cancel);
      });

      btn.addEventListener("click", function () {
        if (suppressClick) return;
        if (armed && armed.itemId === it.id) { disarm(); return; }
        disarm();
        armed = { itemId: it.id, key: key, btn: btn };
        btn.classList.add("is-armed");
        hintEl.textContent = "Тапни по зоне — туда положим «" + it.name + "».";
      });
    });

    shelf.appendChild(hintEl);
    canvas.addEventListener("pointerup", function (e) {
      if (!armed) return;
      var pt = canvasPoint(e.clientX, e.clientY);
      if (!pt) return;
      var it = null;
      try { it = F.Content.getCatalogById(armed.itemId); } catch (eC) {}
      var key = armed.key;
      disarm();
      if (it) placeAt(pt.px, pt.py, it, key);
    });
    return shelf;
  }

  function isNumX(v) { return typeof v === "number" && isFinite(v); }

  var MECH_ICONS = {
    tap_feed: "🍎",
    bring_feed: "🎒",
    pour_water: "🪣",
    harvest: "🥕",
    portion_trough: "🥣",
    feed_after_task: "📚",
    fullness_no_hunger: "🌤️",
    animals_thank: "💚",
    grow_gifts: "🎁",
    mini_pour_grain: "🌾",
    mini_fetch_water: "💧",
    mini_pull_carrot: "🥕"
  };

  var MECH_BADGES = {
    tap_feed: "быстро",
    bring_feed: "3 шага",
    pour_water: "3 шага",
    harvest: "3 шага",
    portion_trough: "3 шага",
    feed_after_task: "после задания",
    fullness_no_hunger: "без тревог",
    animals_thank: "реакция",
    grow_gifts: "рост",
    mini_pour_grain: "мини-игра",
    mini_fetch_water: "мини-игра",
    mini_pull_carrot: "мини-игра"
  };

  function isNodeConnected(node) {
    if (!node) return false;
    if (typeof node.isConnected === "boolean") return node.isConnected;
    return !!(document && document.documentElement && document.documentElement.contains(node));
  }

  function lastRepeatSection(state) {
    try {
      var sections = F.Progress && Array.isArray(F.Progress.SECTIONS) ? F.Progress.SECTIONS : [];
      for (var i = sections.length - 1; i >= 0; i--) {
        var sec = sections[i];
        if (!sec || ["a", "b", "c", "d", "e", "f"].indexOf(sec.id) === -1) continue;
        if (sec.available === false) continue;
        if (!F.Progress.isSectionUnlocked(state, sec.id)) continue;
        if (F.Progress.countCompleted(state, sec.id) > 0) return sec.id;
      }
    } catch (e) {}
    return null;
  }

  function completedIdsOfSection(state, sectionId) {
    var out = [];
    var seen = {};
    function add(id) {
      if (typeof id !== "string" || !id || seen[id]) return;
      if (!F.Progress.isCompleted(state, id)) return;
      seen[id] = true;
      out.push(id);
    }
    try {
      if (F.Content && typeof F.Content.getExercisesBySection === "function") {
        var list = F.Content.getExercisesBySection(sectionId);
        for (var i = 0; i < list.length; i++) if (list[i] && list[i].id) add(list[i].id);
      }
    } catch (e) {}
    if (!out.length && state && state.completed) {
      for (var id in state.completed) {
        if (!has(state.completed, id) || !state.completed[id]) continue;
        if (id.split("-")[0] === sectionId) add(id);
      }
    }
    return out;
  }

  function isRepeatSeries(state, series) {
    if (!series || !Array.isArray(series.ids) || !series.ids.length) return false;
    for (var i = 0; i < series.ids.length; i++) {
      if (!F.Progress.isCompleted(state, series.ids[i])) return false;
    }
    return true;
  }

  function coinRainActive() {
    return !!(coinRain && coinRain.active);
  }

  function coinRainRemaining() {
    if (!coinRainActive()) return 0;
    var rem = Math.floor(Number(coinRain.remaining) || 0);
    if (rem < 0) rem = 0;
    if (rem > coinRain.amount) rem = coinRain.amount;
    return rem;
  }

  function updateCoins() {
    var real = coins();
    var c = real;
    if (coinRainActive()) {
      c = Math.max(0, real - coinRainRemaining());
    }
    var p = pendingSum();
    if (!App._coinNodes) App._coinNodes = [];
    App._coinNodes = App._coinNodes.filter(function (n) { return n && n.parentNode; });
    for (var i = 0; i < App._coinNodes.length; i++) App._coinNodes[i].textContent = String(c);
    if (!App._pendingNodes) App._pendingNodes = [];
    App._pendingNodes = App._pendingNodes.filter(function (n) { return n && n.parentNode; });
    for (var j = 0; j < App._pendingNodes.length; j++) {
      App._pendingNodes[j].textContent = "+" + p;
      App._pendingNodes[j].hidden = p <= 0;
    }
    try {
      if (App._root) {
        App._root.setAttribute("data-coins", String(real));
        App._root.setAttribute("data-pending", String(p));
        App._root.setAttribute("data-coin-rain", coinRainActive() ? "true" : "false");
        App._root.setAttribute("data-coin-rain-remaining", String(coinRainRemaining()));
        if (App._root.querySelectorAll) {
          var pills = App._root.querySelectorAll(".app-coins");
          for (var k = 0; k < pills.length; k++) {
            if (pills[k].classList) pills[k].classList.toggle("is-raining", coinRainActive());
          }
        }
      }
    } catch (e) {}
  }

  function coinPill(testid) {
    var num = make("span", { cls: "app-coins-num", testid: testid + "-num", text: String(coins()) });
    App._coinNodes.push(num);
    var p = pendingSum();
    var pend = make("span", { cls: "app-coins-pending", testid: testid + "-pending", text: "+" + p, attrs: { title: "Собери монетки" } });
    if (p <= 0) pend.hidden = true;
    App._pendingNodes.push(pend);
    var pill = make("div", {
      cls: "app-coins",
      testid: testid,
      attrs: { role: "button", tabindex: "0", "aria-label": "Монетки" },
      on: {
        click: function () { startCoinRain(); },
        keydown: function (ev) {
          if (ev && (ev.key === "Enter" || ev.key === " ")) {
            if (typeof ev.preventDefault === "function") ev.preventDefault();
            startCoinRain();
          }
        }
      }
    }, [
      make("span", { cls: "app-coin-icon", attrs: { "aria-hidden": "true" } }),
      make("span", { cls: "app-coins-label", text: "Монетки" }),
      num,
      pend
    ]);
    return pill;
  }

  function topbar(opts) {
    opts = opts || {};
    var bar = make("header", { cls: "app-topbar" });
    var left = make("div", { cls: "app-topbar-left" });
    if (typeof opts.backFn === "function") {
      left.appendChild(make("button", {
        cls: "app-btn app-btn-back",
        testid: opts.backTestid || "back-btn",
        text: opts.backText || "Назад",
        attrs: { type: "button" },
        on: { click: opts.backFn }
      }));
    }
    bar.appendChild(left);
    bar.appendChild(make("div", { cls: "app-topbar-title", testid: opts.titleTestid, text: opts.title || "" }));
    var right = make("div", { cls: "app-topbar-right" });
    if (opts.coins !== false) right.appendChild(coinPill(opts.coinsTestid || "coins"));
    bar.appendChild(right);
    return bar;
  }

  function showMsg(box, text, isError) {
    if (!box) return;
    box.textContent = String(text);
    box.hidden = false;
    box.classList.toggle("is-error", !!isError);
    box.classList.toggle("is-ok", !isError);
  }

  function toast(text) {
    if (!App._root) return;
    try {
      var old = App._root.querySelector(".app-toast");
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var node = make("div", { cls: "app-toast", testid: "app-toast", text: String(text), attrs: { role: "status" } });
      App._root.appendChild(node);
      if (App._toastTimer) clearTimeout(App._toastTimer);
      App._toastTimer = setTimeout(function () {
        if (node.parentNode) node.parentNode.removeChild(node);
        App._toastTimer = null;
      }, 2600);
    } catch (e) {}
  }

  // ---------- монетки-собиралки (M3-F) ----------

  function pendingSum() {
    var st = App._state;
    if (!st) return 0;
    try {
      if (F.Economy && typeof F.Economy.pendingTotal === "function") return F.Economy.pendingTotal(st);
    } catch (e) {}
    if (!Array.isArray(st.pendingCoins)) return 0;
    var sum = 0;
    for (var i = 0; i < st.pendingCoins.length; i++) {
      var a = Number(st.pendingCoins[i] && st.pendingCoins[i].amount);
      if (isFinite(a)) sum += a;
    }
    return sum;
  }

  function coinHash(str) {
    try {
      if (F.Util && typeof F.Util.hashStr === "function") return F.Util.hashStr(String(str)) >>> 0;
    } catch (e) {}
    var h = 2166136261;
    var s = String(str);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h * 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function flyCoinAway(node, targetRect) {
    try {
      if (!node || !node.parentNode) return;
      var rect = node.getBoundingClientRect();
      var clone = node.cloneNode(true);
      clone.className = "app-coin app-coin-fly";
      clone.removeAttribute("data-testid");
      clone.disabled = true;
      clone.style.left = rect.left + "px";
      clone.style.top = rect.top + "px";
      clone.style.width = rect.width + "px";
      clone.style.height = rect.height + "px";
      clone.style.position = "fixed";
      clone.style.transform = "none";
      clone.style.animation = "none";
      var dx = 0, dy = 0;
      if (targetRect) {
        dx = (targetRect.left + targetRect.width / 2) - (rect.left + rect.width / 2);
        dy = (targetRect.top + targetRect.height / 2) - (rect.top + rect.height / 2);
      }
      clone.style.setProperty("--fly-x", dx.toFixed(1) + "px");
      clone.style.setProperty("--fly-y", dy.toFixed(1) + "px");
      if (node.parentNode) node.parentNode.removeChild(node);
      if (App._root) App._root.appendChild(clone);
      setTimeout(function () { if (clone.parentNode) clone.parentNode.removeChild(clone); }, 480);
    } catch (e) {}
  }

  function coinPartLimit() {
    try {
      if (F.Economy && typeof F.Economy.MAX_PARTS === "number" && F.Economy.MAX_PARTS > 0) return F.Economy.MAX_PARTS;
    } catch (e) {}
    return 50;
  }

  function coinPartsOf(entry) {
    if (entry && Array.isArray(entry.parts) && entry.parts.length) return entry.parts.length;
    return 1;
  }

  function pendingEntryById(state, id) {
    var list = state && Array.isArray(state.pendingCoins) ? state.pendingCoins : null;
    if (!list) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) return list[i];
    }
    return null;
  }

  function coinStateSnapshot(state) {
    try { return JSON.stringify(state); } catch (e) { return null; }
  }

  function coinStateRestore(state, snap) {
    if (!state || !snap) return;
    try {
      var copy = JSON.parse(snap);
      var k;
      for (k in state) {
        if (Object.prototype.hasOwnProperty.call(state, k)) delete state[k];
      }
      for (k in copy) {
        if (Object.prototype.hasOwnProperty.call(copy, k)) state[k] = copy[k];
      }
    } catch (e) {}
  }

  function coinStateVerifyOk(state) {
    try {
      if (F.Economy && typeof F.Economy.verify === "function") {
        var res = F.Economy.verify(state);
        return !!(res && res.ok);
      }
    } catch (e) {}
    return true;
  }

  // Никогда не сохранять невалидное состояние из монетного слоя: при ошибке откатываем снимок.
  function coinStateCommit(state, snap) {
    if (!coinStateVerifyOk(state)) {
      coinStateRestore(state, snap);
      return false;
    }
    try { F.Storage.save(state); } catch (e) {}
    return true;
  }

  function collectCoin(coinId, deferRender) {
    var state = App._state;
    if (!state || !coinId) return null;
    ensureAudioUnlocked();
    var layer = App._coinLayer;
    var nodes = [];
    if (layer) {
      var all = layer.querySelectorAll(".app-coin[data-coin-id]");
      for (var i = 0; i < all.length; i++) {
        if (all[i].getAttribute("data-coin-id") === coinId) nodes.push(all[i]);
      }
    }
    var target = null;
    try {
      var counterEl = App._root ? App._root.querySelector(".app-coins-num") : null;
      if (counterEl && typeof counterEl.getBoundingClientRect === "function") target = counterEl.getBoundingClientRect();
    } catch (e0) {}
    var snap = coinStateSnapshot(state);
    var res = null;
    try { res = F.Economy.collectPending(state, coinId, App._now()); } catch (e1) { res = null; }
    if (!res) { coinStateRestore(state, snap); return null; }
    if (res.ok && res.amount > 0) {
      if (!coinStateCommit(state, snap)) {
        renderCoinLayer();
        return null;
      }
      updateCoins();
      playSound("coin");
      try { if (App._root) App._root.setAttribute("data-last-collected", String(res.amount)); } catch (e3) {}
      try {
        var rl = App._root ? App._root.querySelector('[data-testid="exercise-reward-text"]') : null;
        if (rl && pendingSum() === 0 && rl.textContent.indexOf("нажми на монетку") !== -1) {
          rl.textContent = rl.textContent.replace(" — нажми на монетку!", " — собрано!");
        }
        var rb = App._root ? App._root.querySelector('[data-testid="exercise-reward-balance"]') : null;
        if (rb) rb.textContent = "В копилке: " + coins() + " " + coinWord(coins());
      } catch (e4) {}
    }
    for (var n = 0; n < nodes.length; n++) flyCoinAway(nodes[n], target);
    if (!deferRender) renderCoinLayer();
    return res;
  }

  var PIECE_RADIUS = { 1: 24, 2: 30, 5: 40, 10: 50 };
  var COIN_BASE_R = 29;
  var COIN_SAFE_TOP = 72;
  var COIN_SAFE_SIDE = 16;
  var COIN_SAFE_BOTTOM = 16;
  var COIN_DROP_MS = 760;
  var coinPhys = null;
  var coinBurst = null;
  var coinRain = null;

  // M11-C В5: ручное слияние перетаскиванием и пример «a+b=c».
  var COIN_DRAG_THRESHOLD = 9;
  var COIN_FORMULA_MS = 5000;
  var COIN_FORMULA_MAX = 4;
  var COIN_COLLISION_FORMULA_MAX = 2;
  var COIN_COLLISION_FORMULA_WINDOW_MS = 1000;

  // M11-C В5.3: короткодействующая гравитация рассыпанных монет (не дальнобойный магнит M11-A).
  // Сила пары ~ G * m1 * m2 / d^2 (m = номинал), мягко гаснет к нулю на границе зоны 2.4*(r1+r2);
  // масса же задаёт инерцию дрейфа: тяжёлые монеты «вялее» и слабее разгоняются.
  var COIN_GRAVITY_G = 80000;
  var COIN_GRAVITY_RANGE_MULT = 2.4;
  var COIN_GRAVITY_MAX_ACCEL = 32;
  var COIN_GRAVITY_DAMPING = 1.2;
  var COIN_GRAVITY_MIN_DIST_FACTOR = 0.9;
  var COIN_MASS_INERTIA_EXP = 0.35;
  var COIN_SEPARATION_RESTITUTION = 0.45;
  var COIN_SEPARATION_NUDGE = 12;
  var coinDrag = null;
  var coinFormulas = [];
  var coinFormulaSeq = 0;
  var coinClickSuppress = null;

  function pieceInfoOf(id) {
    if (typeof id !== "string") return null;
    var m = /^pc:([a-z][a-z0-9]*-\d{1,3}):(first|walk:\d+):(\d+)$/i.exec(id);
    if (!m) return null;
    return { groupBase: "pc:" + m[1] + ":" + m[2], piece: parseInt(m[3], 10) };
  }

  function entryGroupBase(entry) {
    if (!entry || typeof entry.id !== "string") return "";
    var pi = pieceInfoOf(entry.id);
    if (pi) return pi.groupBase;
    if (Array.isArray(entry.parts) && entry.parts.length) {
      var p = pieceInfoOf(entry.parts[0].id);
      if (p) return p.groupBase;
    }
    return "";
  }

  function viewportSize() {
    var w = 0, h = 0;
    try { w = window.innerWidth || 0; h = window.innerHeight || 0; } catch (e) {}
    if (!w) { try { w = (document.documentElement && document.documentElement.clientWidth) || 0; } catch (e2) {} }
    if (!h) { try { h = (document.documentElement && document.documentElement.clientHeight) || 0; } catch (e3) {} }
    if (!w) w = 1024;
    if (!h) h = 768;
    return { w: w, h: h };
  }

  function coinPhysicsEnabled() {
    var s = App._state && App._state.settings;
    if (s && s.reducedMotion) return false;
    try {
      if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
      }
    } catch (e) {}
    return typeof requestAnimationFrame === "function";
  }

  function coinIsMerged(entry) {
    return !!(entry && Array.isArray(entry.parts) && entry.parts.length > 1);
  }

  function coinIsPiece(entry) {
    return !!pieceInfoOf(entry && entry.id);
  }

  function coinRadiusForAmount(amount) {
    var a = Math.max(1, Math.floor(Number(amount) || 1));
    var scale = 1 + 0.17 * Math.max(0, a - 1);
    if (scale > 2.2) scale = 2.2;
    return Math.round(COIN_BASE_R * scale);
  }

  function coinRadiusFor(entry) {
    var amount = Math.max(1, Math.floor(Number(entry && entry.amount) || 1));
    if (coinIsPiece(entry)) {
      if (PIECE_RADIUS[amount]) return PIECE_RADIUS[amount];
      return coinRadiusForAmount(amount);
    }
    return coinRadiusForAmount(amount);
  }

  function rectOfEl(el) {
    if (!el) return null;
    try {
      if (el.hidden) return null;
      var r = el.getBoundingClientRect();
      if (!r || !(r.width > 0) || !(r.height > 0)) return null;
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    } catch (e) { return null; }
  }

  // M11-A: карточка задания и кнопка «Дальше»/плашка награды — вне зоны плавания монет.
  function coinObstacles() {
    var out = { card: null, hard: [] };
    if (!App._root) return out;
    try {
      var cr = rectOfEl(App._root.querySelector(".fg-exercise"));
      if (cr) out.card = cr;
      var sels = [".fg-next", ".app-reward"];
      for (var s = 0; s < sels.length; s++) {
        var els = App._root.querySelectorAll(sels[s]);
        for (var i = 0; i < els.length; i++) {
          var rr = rectOfEl(els[i]);
          if (rr) out.hard.push(rr);
        }
      }
    } catch (e) {}
    return out;
  }

  // Полосы плавания: слева/справа/снизу от карточки задания (если не помещаются — весь экран без кнопок).
  function coinBands(r, vp, obs) {
    var left = COIN_SAFE_SIDE + r;
    var right = vp.w - COIN_SAFE_SIDE - r;
    var top = COIN_SAFE_TOP + r;
    var bottom = vp.h - COIN_SAFE_BOTTOM - r;
    if (left > right) left = right = vp.w / 2;
    if (top > bottom) top = bottom = vp.h / 2;
    var full = { x0: left, x1: right, y0: top, y1: bottom, side: "full" };
    if (!obs || !obs.card) return [full];
    var gap = 2;
    var bands = [];
    var lx1 = obs.card.left - gap - r;
    if (lx1 >= left) bands.push({ x0: left, x1: lx1, y0: top, y1: bottom, side: "left" });
    var rx0 = obs.card.right + gap + r;
    if (rx0 <= right) bands.push({ x0: rx0, x1: right, y0: top, y1: bottom, side: "right" });
    var by0 = obs.card.bottom + gap + r;
    if (by0 <= bottom) bands.push({ x0: left, x1: right, y0: by0, y1: bottom, side: "bottom" });
    if (!bands.length) return [full];
    return bands;
  }

  function pickCoinBand(it, bands) {
    if (!bands || !bands.length) return { x0: it.x, x1: it.x, y0: it.y, y1: it.y, side: "full" };
    if (bands.length === 1) return bands[0];
    var best = bands[0], bestD = Infinity;
    for (var i = 0; i < bands.length; i++) {
      var b = bands[i];
      if (it.x >= b.x0 && it.x <= b.x1 && it.y >= b.y0 && it.y <= b.y1) return b;
      var dx = it.x < b.x0 ? b.x0 - it.x : (it.x > b.x1 ? it.x - b.x1 : 0);
      var dy = it.y < b.y0 ? b.y0 - it.y : (it.y > b.y1 ? it.y - b.y1 : 0);
      var d = dx + dy;
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  function pushCoinOutOfRect(it, rect, margin) {
    if (!rect) return false;
    var left = rect.left - it.r - margin;
    var right = rect.right + it.r + margin;
    var top = rect.top - it.r - margin;
    var bottom = rect.bottom + it.r + margin;
    if (it.x <= left || it.x >= right || it.y <= top || it.y >= bottom) return false;
    var dl = it.x - left, dr = right - it.x, dt = it.y - top, db = bottom - it.y;
    var m = Math.min(dl, dr, dt, db);
    if (m === dl) { it.x = left; if (it.vx > 0) it.vx = -it.vx; }
    else if (m === dr) { it.x = right; if (it.vx < 0) it.vx = -it.vx; }
    else if (m === dt) { it.y = top; if (it.vy > 0) it.vy = -it.vy; }
    else { it.y = bottom; if (it.vy < 0) it.vy = -it.vy; }
    return true;
  }

  function clampCoinToBounds(it, vp, obsIn) {
    var obs = obsIn || coinObstacles();
    var bands = coinBands(it.r, vp, obs);
    var b = pickCoinBand(it, bands);
    var minX = b.x0, maxX = b.x1, minY = b.y0, maxY = b.y1;
    if (maxX < minX) minX = maxX = (minX + maxX) / 2;
    if (maxY < minY) minY = maxY = (minY + maxY) / 2;
    function bound() {
      if (it.x <= minX) { it.x = minX; if (it.vx < 0) it.vx = -it.vx; }
      if (it.x >= maxX) { it.x = maxX; if (it.vx > 0) it.vx = -it.vx; }
      if (it.y <= minY) { it.y = minY; if (it.vy < 0) it.vy = -it.vy; }
      if (it.y >= maxY) { it.y = maxY; if (it.vy > 0) it.vy = -it.vy; }
    }
    bound();
    var blockers = [];
    if (obs && obs.card) blockers.push(obs.card);
    if (obs && obs.hard && obs.hard.length) {
      for (var bh = 0; bh < obs.hard.length; bh++) blockers.push(obs.hard[bh]);
    }
    if (blockers.length) {
      for (var pass = 0; pass < 3; pass++) {
        var moved = false;
        for (var h = 0; h < blockers.length; h++) {
          if (pushCoinOutOfRect(it, blockers[h], 6)) moved = true;
        }
        if (!moved) break;
        bound();
      }
    }
  }

  function applyCoinPositions() {
    if (!coinPhys || !coinPhys.items) return;
    for (var i = 0; i < coinPhys.items.length; i++) {
      var it = coinPhys.items[i];
      if (it.returning) continue;
      if (it.node && it.node.style) {
        it.node.style.left = it.x.toFixed(1) + "px";
        it.node.style.top = it.y.toFixed(1) + "px";
      }
    }
  }

  function stopCoinPhysics() {
    if (!coinPhys) return;
    coinPhys.running = false;
    if (coinPhys.raf != null && typeof cancelAnimationFrame === "function") {
      try { cancelAnimationFrame(coinPhys.raf); } catch (e) {}
    }
    coinPhys.raf = null;
  }

  function clearCoinBurst() {
    if (coinBurst && coinBurst.timer) {
      try { clearTimeout(coinBurst.timer); } catch (e) {}
    }
    coinBurst = null;
    try {
      if (App._coinLayer) {
        var drops = App._coinLayer.querySelectorAll('[data-testid="pending-coin-drop"]');
        for (var i = 0; i < drops.length; i++) {
          if (drops[i].parentNode) drops[i].parentNode.removeChild(drops[i]);
        }
      }
    } catch (e2) {}
  }

  function mergeCoinsAt(a, b, opts) {
    var state = App._state;
    if (!state || !a || !b || a === b) return false;
    if (a.coinId === b.coinId) return false;
    var recA = pendingEntryById(state, a.coinId);
    var recB = pendingEntryById(state, b.coinId);
    if (recA && recB && coinPartsOf(recA) + coinPartsOf(recB) > coinPartLimit()) return false;
    var amtA = recA ? Math.max(0, Math.floor(Number(recA.amount) || 0)) : Math.max(0, Math.floor(Number(a.amount) || 0));
    var amtB = recB ? Math.max(0, Math.floor(Number(recB.amount) || 0)) : Math.max(0, Math.floor(Number(b.amount) || 0));
    var snap = coinStateSnapshot(state);
    var res = null;
    try { res = F.Economy.mergePending(state, a.coinId, b.coinId, App._now()); } catch (e) { res = null; }
    if (!res || !res.ok) {
      if (!coinStateVerifyOk(state)) coinStateRestore(state, snap);
      return false;
    }
    if (!coinStateCommit(state, snap)) return false;
    updateCoins();
    var total = a.r + b.r;
    var mx = total > 0 ? (a.x * a.r + b.x * b.r) / total : a.x;
    var my = total > 0 ? (a.y * a.r + b.y * b.r) / total : a.y;
    renderCoinLayer({ mergeAt: { x: mx, y: my, id: res.id }, mergePuff: { x: mx, y: my } });
    try { if (App._root) App._root.setAttribute("data-last-merge", String(res.amount)); } catch (e3) {}
    if (opts && opts.formula) {
      var cVal = Math.floor(Number(res.amount) || (amtA + amtB));
      try { showCoinFormula(amtA, amtB, cVal, mx, my, { source: opts.source || "drag" }); } catch (eF) {}
    }
    return true;
  }

  // ---------- M11-C В5: строки-примеры «a+b=c» над местом слияния ----------

  function coinFormulaLayer() {
    if (!App._root) return null;
    var layer = App._coinFormulaLayer;
    if (!layer) {
      layer = make("div", { cls: "app-coin-formula-layer", testid: "coin-formula-layer", attrs: { "aria-live": "polite" } });
      App._coinFormulaLayer = layer;
    }
    if (layer.parentNode !== App._root) App._root.appendChild(layer);
    return layer;
  }

  function coinFormulaUpdateCount() {
    try {
      if (App._coinFormulaLayer) App._coinFormulaLayer.setAttribute("data-count", String(coinFormulas.length));
    } catch (e) {}
  }

  function removeCoinFormula(entry) {
    if (!entry) return;
    if (entry.timer) {
      try { clearTimeout(entry.timer); } catch (e) {}
      entry.timer = null;
    }
    try {
      if (entry.node && entry.node.parentNode) entry.node.parentNode.removeChild(entry.node);
    } catch (e2) {}
    var idx = coinFormulas.indexOf(entry);
    if (idx !== -1) coinFormulas.splice(idx, 1);
    entry.node = null;
    coinFormulaUpdateCount();
  }

  function clearCoinFormulas() {
    var list = coinFormulas.slice();
    for (var i = 0; i < list.length; i++) removeCoinFormula(list[i]);
    coinFormulas = [];
    coinFormulaUpdateCount();
  }

  function positionCoinFormula(node, mx, my) {
    var vp = viewportSize();
    var obs = coinObstacles();
    var w = Math.max(1, node.offsetWidth || 120);
    var h = Math.max(1, node.offsetHeight || 36);
    var gap = 4;
    var safe = 8;
    var minCx = safe + w / 2, maxCx = vp.w - safe - w / 2;
    var minCy = safe + h / 2, maxCy = vp.h - safe - h / 2;
    if (minCx > maxCx) minCx = maxCx = vp.w / 2;
    if (minCy > maxCy) minCy = maxCy = vp.h / 2;
    function clampC(cx, cy) {
      if (cx < minCx) cx = minCx;
      if (cx > maxCx) cx = maxCx;
      if (cy < minCy) cy = minCy;
      if (cy > maxCy) cy = maxCy;
      return { x: cx, y: cy };
    }
    var forbidden = [];
    if (obs && obs.card) forbidden.push(obs.card);
    if (obs && obs.hard) {
      for (var f = 0; f < obs.hard.length; f++) if (obs.hard[f]) forbidden.push(obs.hard[f]);
    }
    function overlaps(c) {
      var x0 = c.x - w / 2 - gap, x1 = c.x + w / 2 + gap;
      var y0 = c.y - h / 2 - gap, y1 = c.y + h / 2 + gap;
      for (var i = 0; i < forbidden.length; i++) {
        var r = forbidden[i];
        if (x0 < r.right && x1 > r.left && y0 < r.bottom && y1 > r.top) return true;
      }
      return false;
    }
    var desired = clampC(mx, my - 34);
    var cands = [desired, clampC(mx, my + 34), clampC(mx, my)];
    for (var i = 0; i < forbidden.length; i++) {
      var r = forbidden[i];
      cands.push(clampC(mx, r.top - h / 2 - gap));
      cands.push(clampC(mx, r.bottom + h / 2 + gap));
      cands.push(clampC(r.left - w / 2 - gap, my - 34));
      cands.push(clampC(r.right + w / 2 + gap, my - 34));
      cands.push(clampC(r.left - w / 2 - gap, my + 34));
      cands.push(clampC(r.right + w / 2 + gap, my + 34));
    }
    var best = desired, bestScore = Infinity;
    for (var c = 0; c < cands.length; c++) {
      var cand = cands[c];
      var score = (overlaps(cand) ? 100000 : 0) + Math.sqrt((cand.x - desired.x) * (cand.x - desired.x) + (cand.y - desired.y) * (cand.y - desired.y));
      if (score < bestScore) { bestScore = score; best = cand; }
    }
    var cx = best.x, cy = best.y;
    if (cx - w / 2 < 0) cx = w / 2;
    if (cx + w / 2 > vp.w) cx = vp.w - w / 2;
    if (cy - h / 2 < 0) cy = h / 2;
    if (cy + h / 2 > vp.h) cy = vp.h - h / 2;
    node.style.left = cx.toFixed(1) + "px";
    node.style.top = cy.toFixed(1) + "px";
    return { x: cx, y: cy, w: w, h: h };
  }

  function showCoinFormula(a, b, c, x, y, opts) {
    a = Math.max(1, Math.floor(Number(a) || 0));
    b = Math.max(1, Math.floor(Number(b) || 0));
    c = Math.max(1, Math.floor(Number(c) || (a + b)));
    var source = (opts && opts.source) ? String(opts.source) : "drag";
    var layer = coinFormulaLayer();
    if (!layer) return null;
    if (source === "collision") {
      // M11-C В5.2: в серии столкновений не больше 2 строк за секунду — старые вытесняются.
      var wall = Date.now();
      var recent = [];
      for (var ci = 0; ci < coinFormulas.length; ci++) {
        var cf = coinFormulas[ci];
        if (cf.source === "collision" && (wall - (cf.createdAt || 0)) < COIN_COLLISION_FORMULA_WINDOW_MS) recent.push(cf);
      }
      while (recent.length >= COIN_COLLISION_FORMULA_MAX) removeCoinFormula(recent.shift());
    }
    while (coinFormulas.length >= COIN_FORMULA_MAX) removeCoinFormula(coinFormulas[0]);
    var text = a + "+" + b + "=" + c;
    var id = ++coinFormulaSeq;
    var node = make("div", {
      cls: "app-coin-formula",
      testid: "coin-formula",
      text: text,
      attrs: {
        role: "status",
        "data-formula-id": String(id),
        "data-formula": text,
        "data-a": String(a),
        "data-b": String(b),
        "data-c": String(c),
        "data-formula-source": source
      }
    });
    layer.appendChild(node);
    var pos = positionCoinFormula(node, typeof x === "number" ? x : viewportSize().w / 2, typeof y === "number" ? y : viewportSize().h / 2);
    var entry = { id: id, node: node, a: a, b: b, c: c, text: text, source: source, createdAt: Date.now(), x: pos.x, y: pos.y, timer: null };
    try {
      node.addEventListener("animationend", function () {
        if (coinFormulas.indexOf(entry) !== -1) removeCoinFormula(entry);
      });
    } catch (eA) {}
    entry.timer = setTimeout(function () {
      entry.timer = null;
      if (coinFormulas.indexOf(entry) !== -1) removeCoinFormula(entry);
    }, COIN_FORMULA_MS + 200);
    coinFormulas.push(entry);
    coinFormulaUpdateCount();
    return entry;
  }

  function coinFormulaState() {
    var items = [];
    for (var i = 0; i < coinFormulas.length; i++) {
      var f = coinFormulas[i];
      items.push({
        id: f.id, a: f.a, b: f.b, c: f.c, text: f.text, source: f.source || "drag",
        left: f.node ? f.node.style.left : null,
        top: f.node ? f.node.style.top : null,
        timed: !!f.timer
      });
    }
    return {
      count: coinFormulas.length,
      max: COIN_FORMULA_MAX,
      duration: COIN_FORMULA_MS,
      items: items
    };
  }

  // ---------- M11-C В5: pointer-drag монеток (тап без движения = прежний сбор) ----------

  function coinNodeCenter(node) {
    var x = parseFloat(node && node.style ? node.style.left : "");
    var y = parseFloat(node && node.style ? node.style.top : "");
    if (isFinite(x) && isFinite(y)) return { x: x, y: y };
    try {
      var r = node.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    } catch (e) {
      return { x: 0, y: 0 };
    }
  }

  function coinDragDetach() {
    try {
      window.removeEventListener("pointermove", onCoinDragMove, true);
      window.removeEventListener("pointerup", onCoinDragUp, true);
      window.removeEventListener("pointercancel", onCoinDragCancel, true);
    } catch (e) {}
  }

  function coinDragClearHighlight(d) {
    if (d && d.targetEl && d.targetEl.classList) {
      try { d.targetEl.classList.remove("is-drag-target"); } catch (e) {}
    }
    if (d) d.targetEl = null;
  }

  function coinDragCancel() {
    var d = coinDrag;
    coinDrag = null;
    coinDragDetach();
    clearCoinCounterHighlight();
    if (!d) return;
    try { if (d.node && d.node.classList) { d.node.classList.remove("is-dragging"); d.node.classList.remove("is-drag-ready"); } } catch (e) {}
    coinDragClearHighlight(d);
    d.active = false;
    if (d.dragging) restoreDraggedCoin(d);
    else if (d.item) { d.item.dragging = false; d.item.held = false; }
  }

  function clearCoinClickSuppress() {
    if (!coinClickSuppress) return;
    try { window.removeEventListener("click", coinClickSuppress.handler, true); } catch (e) {}
    if (coinClickSuppress.timer) {
      try { clearTimeout(coinClickSuppress.timer); } catch (e1) {}
    }
    coinClickSuppress = null;
  }

  function suppressNextCoinClick() {
    try {
      clearCoinClickSuppress();
      var rec = { handler: null, timer: null };
      var handler = function (ev) {
        try { if (ev && ev.stopPropagation) ev.stopPropagation(); if (ev && ev.preventDefault) ev.preventDefault(); } catch (e) {}
        clearCoinClickSuppress();
      };
      rec.handler = handler;
      coinClickSuppress = rec;
      window.addEventListener("click", handler, true);
      rec.timer = setTimeout(function () { clearCoinClickSuppress(); }, 450);
    } catch (e3) {}
  }

  // M11-C В5.1: подсветка счётчика «Монетки N» при перетаскивании и плавный возврат монетки.
  var coinCounterHighlightEl = null;

  function coinCounterHit(x, y) {
    if (!App._root) return null;
    var pad = 8;
    var found = null;
    try {
      var els = App._root.querySelectorAll(".app-coins");
      for (var i = 0; i < els.length; i++) {
        var r = els[i].getBoundingClientRect ? els[i].getBoundingClientRect() : null;
        if (!r || !(r.width > 0) || !(r.height > 0)) continue;
        if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) {
          found = els[i];
          break;
        }
      }
    } catch (e) {}
    return found;
  }

  function setCoinCounterHighlight(el) {
    if (coinCounterHighlightEl === el) return;
    if (coinCounterHighlightEl && coinCounterHighlightEl.classList) {
      try { coinCounterHighlightEl.classList.remove("is-coin-drop-target"); } catch (e) {}
    }
    coinCounterHighlightEl = el || null;
    if (coinCounterHighlightEl && coinCounterHighlightEl.classList) {
      try { coinCounterHighlightEl.classList.add("is-coin-drop-target"); } catch (e2) {}
    }
  }

  function clearCoinCounterHighlight() {
    setCoinCounterHighlight(null);
  }

  function releaseCoinDragItem(d) {
    if (!d || !d.item) return;
    d.item.dragging = false;
    d.item.held = false;
  }

  function restoreDraggedCoin(d) {
    if (!d) return;
    var reduced = !!(App._state && App._state.settings && App._state.settings.reducedMotion);
    var item = d.item || null;
    if (item) {
      item.dragging = false;
      item.x = d.origX;
      item.y = d.origY;
      item.vx = 0;
      item.vy = 0;
      item.held = !reduced;
      item.returning = true;
    }
    var node = d.node;
    if (node && node.style) {
      if (!reduced && node.classList) {
        try { node.classList.add("is-returning"); } catch (eC) {}
        try { void node.offsetWidth; } catch (eRf) {}
      }
      try {
        node.style.left = d.origX.toFixed(1) + "px";
        node.style.top = d.origY.toFixed(1) + "px";
      } catch (eS) {}
      if (!reduced && node.classList) {
        setTimeout(function () {
          try { node.classList.remove("is-returning"); } catch (eT) {}
          if (item) { item.held = false; item.returning = false; }
        }, 340);
      } else if (item) {
        item.held = false;
        item.returning = false;
      }
    } else if (item) {
      item.held = false;
      item.returning = false;
    }
  }

  function findCoinDropTarget(d, x, y) {
    if (!d) return null;
    var i, best = null, bestD = Infinity;
    if (d.kind === "pending") {
      var layer = App._coinLayer;
      if (!layer) return null;
      var nodes = layer.querySelectorAll(".app-coin[data-coin-id]");
      for (i = 0; i < nodes.length; i++) {
        var nd = nodes[i];
        if (nd === d.node) continue;
        var c = coinNodeCenter(nd);
        var rr = parseFloat(nd.getAttribute("data-coin-radius") || "") || 24;
        var dx = c.x - x, dy = c.y - y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= rr + 10 && dist < bestD) {
          var item = null;
          if (coinPhys && coinPhys.items) {
            for (var j = 0; j < coinPhys.items.length; j++) {
              if (coinPhys.items[j] && coinPhys.items[j].node === nd) { item = coinPhys.items[j]; break; }
            }
          }
          best = {
            kind: "pending", node: nd, item: item,
            coinId: nd.getAttribute("data-coin-id"), r: rr,
            x: c.x, y: c.y,
            amount: Math.max(1, Math.floor(Number(nd.getAttribute("data-coin-amount")) || 1))
          };
          bestD = dist;
        }
      }
      return best;
    }
    if (d.kind === "rain") {
      var rain = coinRain;
      if (!rain || !rain.active) return null;
      var items = rain.items || [];
      for (i = 0; i < items.length; i++) {
        var it = items[i];
        if (!it || it.collected || it === d.item || it.dragging || !it.node) continue;
        var ddx = it.x - x, ddy = it.y - y;
        var distR = Math.sqrt(ddx * ddx + ddy * ddy);
        if (distR <= it.r + 10 && distR < bestD) {
          best = {
            kind: "rain", item: it, node: it.node, r: it.r, x: it.x, y: it.y,
            amount: Math.max(1, Math.floor(Number(it.nominal) || 1))
          };
          bestD = distR;
        }
      }
      return best;
    }
    return null;
  }

  function onCoinDragMove(ev) {
    var d = coinDrag;
    if (!d || !d.active) return;
    if (ev && ev.pointerId != null && d.pointerId != null && ev.pointerId !== d.pointerId) return;
    var px = ev && typeof ev.clientX === "number" ? ev.clientX : d.startX;
    var py = ev && typeof ev.clientY === "number" ? ev.clientY : d.startY;
    d.lastX = px; d.lastY = py;
    var dx = px - d.startX, dy = py - d.startY;
    if (!d.dragging && Math.sqrt(dx * dx + dy * dy) < COIN_DRAG_THRESHOLD) return;
    d.dragging = true;
    try { if (ev && ev.cancelable && ev.preventDefault) ev.preventDefault(); } catch (e) {}
    if (d.node && d.node.classList && !d.node.classList.contains("is-dragging")) d.node.classList.add("is-dragging");
    var vp = viewportSize();
    var cx = px, cy = py;
    if (cx < 4 + d.r) cx = 4 + d.r;
    if (cx > vp.w - 4 - d.r) cx = vp.w - 4 - d.r;
    if (cy < 4 + d.r) cy = 4 + d.r;
    if (cy > vp.h - 4 - d.r) cy = vp.h - 4 - d.r;
    d.curX = cx; d.curY = cy;
    try {
      if (d.node && d.node.style) {
        d.node.style.left = cx.toFixed(1) + "px";
        d.node.style.top = cy.toFixed(1) + "px";
      }
    } catch (eS) {}
    if (d.item) {
      d.item.dragging = true;
      d.item.x = cx;
      d.item.y = cy;
      d.item.vx = 0;
      d.item.vy = 0;
    }
    var counterEl = coinCounterHit(cx, cy);
    setCoinCounterHighlight(counterEl);
    d.counterEl = counterEl;
    d.overCounter = !!counterEl;
    var target = counterEl ? null : findCoinDropTarget(d, cx, cy);
    var targetEl = target ? target.node : null;
    if (d.targetEl !== targetEl) {
      coinDragClearHighlight(d);
      if (targetEl && targetEl.classList) {
        try { targetEl.classList.add("is-drag-target"); } catch (eT) {}
      }
      d.targetEl = targetEl;
    }
    d.target = target;
  }

  function onCoinDragUp(ev) {
    var d = coinDrag;
    if (!d || !d.active) return;
    if (ev && ev.pointerId != null && d.pointerId != null && ev.pointerId !== d.pointerId) return;
    var wasDragging = d.dragging;
    var px = ev && typeof ev.clientX === "number" ? ev.clientX : d.lastX;
    var py = ev && typeof ev.clientY === "number" ? ev.clientY : d.lastY;
    coinDrag = null;
    coinDragDetach();
    d.active = false;
    try { if (d.node && d.node.classList) { d.node.classList.remove("is-dragging"); d.node.classList.remove("is-drag-ready"); } } catch (e) {}
    coinDragClearHighlight(d);
    clearCoinCounterHighlight();
    if (!wasDragging) {
      // короткий тап: собираем сразу в этом же обработчике (unlock → collect), клик браузера гасим
      suppressNextCoinClick();
      ensureAudioUnlocked();
      releaseCoinDragItem(d);
      if (d.kind === "pending") {
        var resTap = null;
        try { resTap = collectCoin(d.info.coinId); } catch (eTap) { resTap = null; }
        if (resTap && resTap.ok && resTap.amount > 0) return;
        return;
      }
      if (d.kind === "rain") {
        try { collectRainPiece(d.item); } catch (eTapR) {}
        return;
      }
      return;
    }
    suppressNextCoinClick();
    var vp = viewportSize();
    var cx = px, cy = py;
    if (cx < 4 + d.r) cx = 4 + d.r;
    if (cx > vp.w - 4 - d.r) cx = vp.w - 4 - d.r;
    if (cy < 4 + d.r) cy = 4 + d.r;
    if (cy > vp.h - 4 - d.r) cy = vp.h - 4 - d.r;
    var counterEl = coinCounterHit(cx, cy);
    if (counterEl) {
      ensureAudioUnlocked();
      if (d.kind === "pending") {
        var coinId = d.info.coinId;
        releaseCoinDragItem(d);
        var resDrop = null;
        try { resDrop = collectCoin(coinId); } catch (eDrop) { resDrop = null; }
        if (resDrop && resDrop.ok && resDrop.amount > 0) return;
        restoreDraggedCoin(d);
        return;
      }
      if (d.kind === "rain") {
        var rainC = coinRain;
        if (rainC && rainC.active && d.item && !d.item.collected) {
          releaseCoinDragItem(d);
          var outR = null;
          try { outR = collectRainPiece(d.item); } catch (eDropR) { outR = null; }
          if (outR && outR.ok) return;
          restoreDraggedCoin(d);
          return;
        }
        restoreDraggedCoin(d);
        return;
      }
    }
    var target = findCoinDropTarget(d, cx, cy);
    if (!target) {
      restoreDraggedCoin(d);
      return;
    }
    if (d.kind === "pending") {
      var aItem = d.item || { coinId: d.info.coinId, r: d.r, x: cx, y: cy, node: d.node };
      releaseCoinDragItem(d);
      if (d.item) {
        d.item.x = cx;
        d.item.y = cy;
      }
      var bItem = target.item || { coinId: target.coinId, r: target.r, x: target.x, y: target.y, node: target.node };
      if (!bItem.coinId) bItem.coinId = target.coinId;
      var ok = false;
      try { ok = mergeCoinsAt(aItem, bItem, { formula: true }); } catch (eM) { ok = false; }
      if (!ok) {
        restoreDraggedCoin(d);
        return;
      }
      playSound("coin");
      return;
    }
    if (d.kind === "rain") {
      var rain = coinRain;
      if (!rain || !rain.active || !d.item || !target.item || target.item.collected) {
        restoreDraggedCoin(d);
        return;
      }
      releaseCoinDragItem(d);
      var a = Math.max(1, Math.floor(Number(d.item.nominal) || 0));
      var b = Math.max(1, Math.floor(Number(target.item.nominal) || 0));
      var c = a + b;
      var mx = (cx + target.x) / 2;
      var my = (cy + target.y) / 2;
      d.item.nominal = c;
      d.item.x = target.x;
      d.item.y = target.y;
      d.item.vx = 0;
      d.item.vy = 0;
      try {
        if (d.node) {
          d.node.style.left = target.x.toFixed(1) + "px";
          d.node.style.top = target.y.toFixed(1) + "px";
          d.node.setAttribute("data-rain-nominal", String(c));
          d.node.setAttribute("data-coin-amount", String(c));
          d.node.setAttribute("data-coin-nominal", String(c));
          d.node.setAttribute("aria-label", "Монетка " + c);
          var face = d.node.querySelector(".app-coin-face");
          if (face) face.textContent = String(c);
        }
      } catch (eN) {}
      target.item.collected = true;
      target.item.held = false;
      try { if (target.item.node && target.item.node.parentNode) target.item.node.parentNode.removeChild(target.item.node); } catch (eR) {}
      target.item.node = null;
      var left = [];
      for (var ri = 0; ri < rain.items.length; ri++) {
        if (rain.items[ri] && !rain.items[ri].collected) left.push(rain.items[ri]);
      }
      rain.items = left;
      showCoinFormula(a, b, c, mx, my);
      playSound("coin");
      return;
    }
    restoreDraggedCoin(d);
  }

  function onCoinDragCancel(ev) {
    if (coinDrag && ev && ev.pointerId != null && coinDrag.pointerId != null && ev.pointerId !== coinDrag.pointerId) return;
    var d = coinDrag;
    var wasDragging = !!(d && d.dragging);
    coinDragCancel();
    if (wasDragging) suppressNextCoinClick();
  }

  function bindCoinDrag(node, kind, info) {
    if (!node || !node.addEventListener) return;
    node.addEventListener("pointerdown", function (ev) {
      try {
        if (!ev) return;
        if (ev.pointerType === "mouse" && typeof ev.button === "number" && ev.button !== 0) return;
        if (coinDrag) return;
        ensureAudioUnlocked();
        var center = coinNodeCenter(node);
        var r = parseFloat(node.getAttribute("data-coin-radius") || "") || 24;
        var amount = Math.max(1, Math.floor(Number(node.getAttribute("data-coin-amount")) || 1));
        var item = null;
        if (kind === "pending") {
          if (coinPhys && coinPhys.items && info && info.coinId) {
            for (var i = 0; i < coinPhys.items.length; i++) {
              if (coinPhys.items[i] && coinPhys.items[i].coinId === info.coinId) { item = coinPhys.items[i]; break; }
            }
          }
        } else if (kind === "rain") {
          item = info && info.rainItem ? info.rainItem : null;
        }
        var d = {
          active: true, pointerId: ev.pointerId, kind: kind, node: node, info: info || {},
          item: item, startX: ev.clientX, startY: ev.clientY, lastX: ev.clientX, lastY: ev.clientY,
          origX: center.x, origY: center.y, curX: center.x, curY: center.y,
          r: r, amount: amount, dragging: false, target: null, targetEl: null, counterEl: null, overCounter: false
        };
        if (item) item.held = true; // M11-C В5.1: монетка замирает под пальцем — тап не промахивается
        clearCoinCounterHighlight();
        coinDrag = d;
        try { if (typeof node.setPointerCapture === "function" && ev.pointerId != null) node.setPointerCapture(ev.pointerId); } catch (eC) {}
        try { node.classList.add("is-drag-ready"); } catch (eCls) {}
        window.addEventListener("pointermove", onCoinDragMove, true);
        window.addEventListener("pointerup", onCoinDragUp, true);
        window.addEventListener("pointercancel", onCoinDragCancel, true);
      } catch (eP) {}
    });
  }

  // ---------- M11-C В5.3: короткодействующая гравитация и мягкое разделение ----------

  function coinNominalOf(it) {
    if (!it) return 1;
    var n = Number(it.nominal);
    if (!(n >= 1)) n = Number(it.mass);
    if (!(n >= 1)) n = Number(it.amount);
    if (!(n >= 1)) n = 1;
    return Math.max(1, Math.floor(n));
  }

  function coinInertiaOf(it) {
    return Math.pow(coinNominalOf(it), -COIN_MASS_INERTIA_EXP);
  }

  function coinGravityPair(ax, ay, ar, am, bx, by, br, bm) {
    var ma = Math.max(1, Number(am) || 1);
    var mb = Math.max(1, Number(bm) || 1);
    var sumR = (Number(ar) || 24) + (Number(br) || 24);
    var inner = sumR;
    var outer = sumR * COIN_GRAVITY_RANGE_MULT;
    var dx = Number(bx) - Number(ax);
    var dy = Number(by) - Number(ay);
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (!isFinite(dist) || dist >= outer || dist < 1e-6) {
      return { active: false, dist: dist, w: 0, accelA: 0, accelB: 0, ax: 0, ay: 0, inner: inner, outer: outer };
    }
    var w;
    if (dist <= inner) w = 1;
    else {
      var t = (dist - inner) / (outer - inner);
      if (t < 0) t = 0;
      if (t > 1) t = 1;
      var smooth = t * t * (3 - 2 * t);
      w = 1 - smooth;
    }
    var dEff = Math.max(dist, sumR * COIN_GRAVITY_MIN_DIST_FACTOR);
    var base = COIN_GRAVITY_G * w / (dEff * dEff);
    var aA = base * mb;
    var aB = base * ma;
    var maxA = Math.max(aA, aB);
    if (maxA > COIN_GRAVITY_MAX_ACCEL) {
      var sc = COIN_GRAVITY_MAX_ACCEL / maxA;
      aA *= sc;
      aB *= sc;
    }
    var ux = dx / dist, uy = dy / dist;
    return { active: true, dist: dist, w: w, accelA: aA, accelB: aB, ax: ux, ay: uy, inner: inner, outer: outer };
  }

  function coinGravityField(items) {
    if (!items || items.length < 2) return;
    var active = [];
    var i, j;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it) continue;
      it._gx = 0;
      it._gy = 0;
      it._gnear = false;
      if (it.collected || it.dragging || it.held || it.returning) continue;
      active.push(it);
    }
    for (i = 0; i < active.length; i++) {
      var a = active[i];
      var ma = coinNominalOf(a);
      for (j = i + 1; j < active.length; j++) {
        var b = active[j];
        var info = coinGravityPair(a.x, a.y, a.r, ma, b.x, b.y, b.r, coinNominalOf(b));
        if (!info.active) continue;
        a._gx += info.ax * info.accelA;
        a._gy += info.ay * info.accelA;
        b._gx -= info.ax * info.accelB;
        b._gy -= info.ay * info.accelB;
        a._gnear = true;
        b._gnear = true;
      }
    }
  }

  function separateCoinPair(a, b, vp, obs) {
    if (!a || !b) return;
    var dx = b.x - a.x, dy = b.y - a.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var sumR = (a.r || 24) + (b.r || 24);
    if (dist >= sumR) return;
    var nx, ny;
    if (dist < 0.001) { nx = 1; ny = 0; dist = 0.001; }
    else { nx = dx / dist; ny = dy / dist; }
    var overlap = sumR - dist;
    var ma = coinNominalOf(a), mb = coinNominalOf(b);
    var total = ma + mb;
    var wa = total > 0 ? mb / total : 0.5;
    var wb = total > 0 ? ma / total : 0.5;
    a.x -= nx * (overlap * wa + 0.02);
    a.y -= ny * (overlap * wa + 0.02);
    b.x += nx * (overlap * wb + 0.02);
    b.y += ny * (overlap * wb + 0.02);
    var rvx = b.vx - a.vx, rvy = b.vy - a.vy;
    var vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      var invA = 1 / ma, invB = 1 / mb;
      var jImp = -(1 + COIN_SEPARATION_RESTITUTION) * vn / (invA + invB);
      a.vx -= jImp * invA * nx;
      a.vy -= jImp * invA * ny;
      b.vx += jImp * invB * nx;
      b.vy += jImp * invB * ny;
    } else {
      var invA2 = 1 / ma, invB2 = 1 / mb;
      var jNudge = (COIN_SEPARATION_NUDGE * 0.5) / (invA2 + invB2);
      a.vx -= jNudge * invA2 * nx;
      a.vy -= jNudge * invA2 * ny;
      b.vx += jNudge * invB2 * nx;
      b.vy += jNudge * invB2 * ny;
    }
    if (vp && obs) {
      try {
        clampCoinToBounds(a, vp, obs);
        clampCoinToBounds(b, vp, obs);
      } catch (e) {}
    }
    try {
      if (a.node && a.node.style) {
        a.node.style.left = a.x.toFixed(1) + "px";
        a.node.style.top = a.y.toFixed(1) + "px";
      }
      if (b.node && b.node.style) {
        b.node.style.left = b.x.toFixed(1) + "px";
        b.node.style.top = b.y.toFixed(1) + "px";
      }
    } catch (e2) {}
  }

  // M11-A/В5.3: слабый дрейф + короткодействующая гравитация у близких монет; слияние при касании.
  function stepCoinPhysics(dt) {
    if (!coinPhys || !coinPhys.items || !coinPhys.items.length) return false;
    var vp = viewportSize();
    var obs = coinObstacles();
    var items = coinPhys.items;
    if (!(dt > 0)) return false;
    if (dt > 0.05) dt = 0.05;
    var i, j;
    coinGravityField(items);
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.dragging || it.held || it.returning) continue;
      it.age = (it.age || 0) + dt;
      var inertia = coinInertiaOf(it);
      if (!it.noDrift) {
        it.vx += Math.cos(it.phase + it.age * 0.35) * 18 * inertia * dt;
        it.vy += Math.sin(it.phase * 1.7 + it.age * 0.3) * 18 * inertia * dt;
      }
      if (it._gx || it._gy) {
        it.vx += it._gx * dt;
        it.vy += it._gy * dt;
      }
      if (it._gnear) {
        var gd = Math.exp(-COIN_GRAVITY_DAMPING * dt);
        it.vx *= gd;
        it.vy *= gd;
      }
      var sp = Math.sqrt(it.vx * it.vx + it.vy * it.vy);
      var maxSp = 62 * inertia;
      if (sp > maxSp) {
        var fr = Math.exp(-2.2 * dt);
        it.vx *= fr;
        it.vy *= fr;
      } else if (!it.noDrift) {
        var minSp = 22 * inertia;
        if (sp < minSp) {
          if (sp < 1) { it.vx = Math.cos(it.phase) * minSp; it.vy = Math.sin(it.phase) * minSp; }
          else {
            var f = (sp + (minSp - sp) * Math.min(1, dt * 2)) / sp;
            it.vx *= f;
            it.vy *= f;
          }
        }
      }
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      clampCoinToBounds(it, vp, obs);
    }
    var limit = coinPartLimit();
    for (i = 0; i < items.length; i++) {
      var ca = items[i];
      if (ca.dragging || ca.held || ca.returning) continue;
      if ((ca.age || 0) < 0) continue;
      for (j = i + 1; j < items.length; j++) {
        var cb = items[j];
        if (cb.dragging || cb.held || cb.returning) continue;
        if ((cb.age || 0) < 0) continue;
        var ddx = cb.x - ca.x;
        var ddy = cb.y - ca.y;
        var dist = Math.sqrt(ddx * ddx + ddy * ddy);
        if (dist > ca.r + cb.r) continue;
        if ((ca.parts || 1) + (cb.parts || 1) > limit) {
          if (!coinPhys.blocked) coinPhys.blocked = {};
          var pk = ca.key < cb.key ? (ca.key + "|" + cb.key) : (cb.key + "|" + ca.key);
          coinPhys.blocked[pk] = true;
          separateCoinPair(ca, cb, vp, obs);
          continue;
        }
        if (mergeCoinsAt(ca, cb, { formula: true, source: "collision" })) return true;
        separateCoinPair(ca, cb, vp, obs);
      }
    }
    return false;
  }

  function startCoinPhysics() {
    if (!coinPhys || !coinPhys.items || !coinPhys.items.length) return;
    if (coinPhys.raf != null) return;
    if (typeof requestAnimationFrame !== "function") return;
    coinPhys.lastTs = 0;
    coinPhys.running = true;
    var phys = coinPhys;
    var tick = function (ts) {
      if (!phys || phys !== coinPhys || !phys.running) return;
      var now = typeof ts === "number" ? ts : Date.now();
      var dt = phys.lastTs ? (now - phys.lastTs) / 1000 : 0.016;
      phys.lastTs = now;
      var merged = false;
      try { merged = stepCoinPhysics(dt); } catch (e) { merged = false; }
      if (merged) return; // mergeCoinsAt перерисовал слой и запустил новый цикл
      if (phys !== coinPhys || !phys.running) return;
      applyCoinPositions();
      phys.raf = requestAnimationFrame(tick);
    };
    coinPhys.raf = requestAnimationFrame(tick);
  }

  function dropCoinRadius(total) {
    var r = coinRadiusForAmount(total);
    if (r < 58) r = 58;
    if (r > 68) r = 68;
    return r;
  }

  function makeDropNode(total, vp) {
    var r = dropCoinRadius(total);
    var groundY = Math.max(COIN_SAFE_TOP + r, vp.h - COIN_SAFE_BOTTOM - r);
    var minX = COIN_SAFE_SIDE + r;
    var maxX = vp.w - COIN_SAFE_SIDE - r;
    if (maxX < minX) minX = maxX = vp.w / 2;
    var cx = Math.max(minX, Math.min(maxX, vp.w / 2));
    var node = make("div", {
      cls: "app-coin app-coin--drop app-coin--sum",
      testid: "pending-coin-drop",
      attrs: {
        role: "img",
        "aria-label": "Монетка +" + total,
        "data-coin-drop": "true",
        "data-coin-amount": String(total),
        "data-coin-radius": String(r)
      }
    }, [make("span", { cls: "app-coin-face", text: "+" + total })]);
    node.style.width = (r * 2) + "px";
    node.style.height = (r * 2) + "px";
    node.style.minWidth = (r * 2) + "px";
    node.style.minHeight = (r * 2) + "px";
    node.style.fontSize = Math.round(r * 0.74) + "px";
    node.style.left = cx.toFixed(1) + "px";
    node.style.top = groundY.toFixed(1) + "px";
    node.style.setProperty("--coin-drop-from", (-(groundY + r * 2 + 70)).toFixed(1) + "px");
    node.style.setProperty("--coin-drop-dur", (COIN_DROP_MS / 1000).toFixed(2) + "s");
    return { node: node, r: r, x: cx, y: groundY };
  }

  // Финал падения: монетка-сумма «лопается», кусочки разлетаются веером и плавают.
  function burstCoinDrop() {
    if (!coinBurst || coinBurst.phase !== "drop") return false;
    var b = coinBurst;
    if (b.timer) { try { clearTimeout(b.timer); } catch (e) {} }
    coinBurst = null;
    renderCoinLayer({ burstAt: { x: b.x, y: b.y, ids: b.ids.slice(), total: b.total } });
    try { if (App._root) App._root.setAttribute("data-coin-burst", String(b.total)); } catch (e3) {}
    return true;
  }

  function renderCoinLayer(opts) {
    opts = opts || {};
    var root = App._root;
    if (!root) return;
    var layer = App._coinLayer;
    if (!layer) {
      layer = make("div", { cls: "app-coin-layer", testid: "coin-layer", attrs: { id: "coin-layer", "aria-label": "Монетки-собиралки" } });
      App._coinLayer = layer;
    }
    if (layer.parentNode !== root) root.appendChild(layer);
    clearCoinBurst();
    stopCoinPhysics();
    clear(layer);
    var state = App._state;
    var pending = state && Array.isArray(state.pendingCoins) ? state.pendingCoins : [];
    layer.setAttribute("data-count", String(pending.length));
    if (!pending.length) {
      layer.hidden = true;
      coinPhys = null;
      layer.removeAttribute("data-coin-phase");
      layer.removeAttribute("data-drop-total");
      layer.removeAttribute("data-drop-group");
      return;
    }
    layer.hidden = false;
    var reduced = !coinPhysicsEnabled();
    var prevMap = (coinPhys && coinPhys.map) ? coinPhys.map : {};
    var nextMap = {};
    var items = [];
    var vp = viewportSize();
    var obsField = coinObstacles();
    var MAX_COINS = 12;
    var coinNo = 0;
    var lastTouched = -1;
    var spawnId = opts.spawnId || null;
    var mergeAt = opts.mergeAt || null;
    var burstAt = opts.burstAt || null;
    var skipGroupBase = opts.skipGroupBase || null;
    var spawnGroup = opts.spawnGroup || null;

    // M10: награда выпадает одной монетой-суммой, бьётся об пол и разлетается на кусочки.
    if (spawnGroup && spawnGroup.base && !reduced && !burstAt) {
      var hasGroupCoins = false;
      for (var gi = 0; gi < pending.length; gi++) {
        if (pending[gi] && entryGroupBase(pending[gi]) === spawnGroup.base) { hasGroupCoins = true; break; }
      }
      if (hasGroupCoins) {
        var innerOpts = {};
        for (var k0 in opts) {
          if (Object.prototype.hasOwnProperty.call(opts, k0) && k0 !== "spawnGroup") innerOpts[k0] = opts[k0];
        }
        innerOpts.skipGroupBase = spawnGroup.base;
        innerOpts.reserveDrop = true;
        renderCoinLayer(innerOpts);
        var total = Math.max(1, Math.floor(Number(spawnGroup.total) || 0));
        var drop = makeDropNode(total, vp);
        layer.appendChild(drop.node);
        var groupIds = [];
        for (var gj = 0; gj < pending.length; gj++) {
          if (pending[gj] && entryGroupBase(pending[gj]) === spawnGroup.base && pending[gj].id) groupIds.push(pending[gj].id);
        }
        coinBurst = {
          phase: "drop",
          base: spawnGroup.base,
          total: total,
          pieces: Array.isArray(spawnGroup.pieces) ? spawnGroup.pieces.slice() : [],
          ids: groupIds,
          x: drop.x, y: drop.y, r: drop.r,
          node: drop.node,
          timer: null
        };
        layer.setAttribute("data-coin-phase", "drop");
        layer.setAttribute("data-drop-total", String(total));
        layer.setAttribute("data-drop-group", spawnGroup.base);
        var burstRef = coinBurst;
        burstRef.timer = setTimeout(function () {
          if (coinBurst !== burstRef) return;
          burstCoinDrop();
        }, COIN_DROP_MS);
        return;
      }
    }

    // M11-A (ревью №11): слот стопки резервируется внутри общего лимита ≤ 12 кнопок .app-coin.
    var renderableCount = 0;
    for (var rc = 0; rc < pending.length; rc++) {
      var rce = pending[rc];
      if (!rce || !rce.id) continue;
      if (skipGroupBase && entryGroupBase(rce) === skipGroupBase) continue;
      renderableCount++;
    }
    var slotBudget = MAX_COINS - (opts.reserveDrop ? 1 : 0);
    var willStack = renderableCount > slotBudget;
    var maxIndividual = willStack ? Math.max(0, slotBudget - 1) : slotBudget;

    function addPhysicsItem(node, key, coinId, r, isNew, bAt, bInfo, partsCount, amount) {
      var nominal = Math.max(1, Math.floor(Number(amount) || 1));
      var it = { key: key, coinId: coinId, r: r, parts: partsCount || 1, nominal: nominal, mass: nominal, noDrift: false, node: node, x: 0, y: 0, vx: 0, vy: 0, phase: 0, wobFreq: 1, age: 0 };
      var prev = prevMap[key];
      var h = coinHash(key);
      var inertia = coinInertiaOf(it);
      it.phase = (h % 628) / 100;
      it.wobFreq = 0.7 + ((Math.floor(h / 628)) % 60) / 100;
      if (bAt && bInfo) {
        // M11-A: разлёт по слотам у краёв (в стороне/снизу от карточки задания), не веером поверх неё.
        var nn = Math.max(1, bInfo.count);
        var idx = bInfo.index;
        var bands = coinBands(r, vp, obsField);
        var band = bands[idx % bands.length];
        var frac = nn > 1 ? ((idx + 0.5) / nn) : 0.5;
        var h1 = (h % 1000) / 1000;
        var h2 = (Math.floor(h / 1000) % 1000) / 1000;
        if (band.side === "left" || band.side === "right") {
          it.x = band.x0 + h1 * (band.x1 - band.x0);
          it.y = band.y0 + frac * (band.y1 - band.y0);
        } else {
          it.x = band.x0 + frac * (band.x1 - band.x0);
          it.y = band.y0 + h2 * (band.y1 - band.y0);
        }
        var ang = it.phase;
        var speed = (90 + (h % 50)) * inertia;
        it.vx = Math.cos(ang) * speed;
        it.vy = Math.sin(ang) * speed - 20;
        // стартовая защита после разлёта: 3,5 с без слияний
        it.age = -3.5;
        node.classList.add("app-coin--burst");
      } else if (mergeAt && mergeAt.id === key) {
        it.x = mergeAt.x;
        it.y = mergeAt.y;
        var ang0 = ((Math.floor(h / 7) % 360) / 180) * Math.PI;
        it.vx = Math.cos(ang0) * 90 * inertia;
        it.vy = Math.sin(ang0) * 90 * inertia;
      } else if (prev) {
        it.x = prev.x;
        it.y = prev.y;
        it.vx = prev.vx;
        it.vy = prev.vy;
        it.age = prev.age || 0;
      } else {
        var bands0 = coinBands(r, vp, obsField);
        var band0 = bands0[(h % bands0.length)];
        var r1 = (h % 1000) / 1000;
        var r2 = (Math.floor(h / 1000) % 1000) / 1000;
        it.x = band0.x0 + r1 * (band0.x1 - band0.x0);
        it.y = band0.y0 + r2 * (band0.y1 - band0.y0);
        var ang2 = it.phase;
        var speed2 = (26 + (h % 22)) * inertia;
        it.vx = Math.cos(ang2) * speed2;
        it.vy = Math.sin(ang2) * speed2;
      }
      clampCoinToBounds(it, vp, obsField);
      nextMap[key] = it;
      items.push(it);
      node.classList.add("app-coin--drift");
      node.style.left = it.x.toFixed(1) + "px";
      node.style.top = it.y.toFixed(1) + "px";
      return it;
    }

    for (var i = 0; i < pending.length; i++) {
      (function (entry, entryIndex) {
        if (!entry || !entry.id) return;
        if (skipGroupBase && entryGroupBase(entry) === skipGroupBase) return;
        if (coinNo >= maxIndividual) return;
        lastTouched = entryIndex;
        var isNewEntry = !!(spawnId && entry.id === spawnId);
        var merged = coinIsMerged(entry);
        var piece = pieceInfoOf(entry.id);
        var isPiece = !!piece;
        var big = merged || !isPiece;
        var amount = Math.max(1, Math.floor(Number(entry.amount) || 1));
        var r = coinRadiusFor(entry);
        var label = big ? ("+" + amount) : String(amount);
        var cls = "app-coin " + (big
          ? ("app-coin--merged" + (merged ? "" : " app-coin--legacy"))
          : ("app-coin--piece app-coin--n" + amount));
        cls += " is-draggable";
        if (isNewEntry) cls += " is-new";
        var attrs = {
          type: "button",
          "aria-label": big ? ("Монетка +" + amount) : ("Монетка " + amount),
          "data-coin-id": entry.id,
          "data-coin-amount": String(amount),
          "data-coin-nominal": String(amount),
          "data-coin-kind": entry.isRepeat ? "walk" : "first",
          "data-coin-radius": String(r)
        };
        if (merged) attrs["data-coin-merged"] = "true";
        if (merged) attrs["data-coin-parts"] = String(entry.parts.length);
        if (!isPiece) attrs["data-coin-legacy"] = "true";
        if (piece) {
          attrs["data-coin-index"] = String(piece.piece);
          attrs["data-coin-group"] = piece.groupBase;
        }
        var node = make("button", {
          cls: cls,
          testid: "pending-coin",
          attrs: attrs,
          on: {
            click: function (ev) {
              if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
              collectCoin(entry.id);
            }
          }
        }, [make("span", { cls: "app-coin-face", attrs: { "aria-hidden": "true" }, text: label })]);
        bindCoinDrag(node, "pending", { coinId: entry.id });
        node.style.width = (r * 2) + "px";
        node.style.height = (r * 2) + "px";
        node.style.minWidth = (r * 2) + "px";
        node.style.minHeight = (r * 2) + "px";
        node.style.fontSize = Math.round(r * (big ? 0.74 : 0.62)) + "px";
        if (reduced) {
          var h0 = coinHash(entry.id);
          var sbands = coinBands(r, vp, obsField);
          var sb = sbands[coinNo % sbands.length];
          var jr1 = (h0 % 1000) / 1000;
          var jr2 = (Math.floor(h0 / 1000) % 1000) / 1000;
          var sItem = {
            x: sb.x0 + jr1 * (sb.x1 - sb.x0),
            y: sb.y0 + jr2 * (sb.y1 - sb.y0),
            r: r, vx: 0, vy: 0
          };
          clampCoinToBounds(sItem, vp, obsField);
          node.style.left = sItem.x.toFixed(1) + "px";
          node.style.top = sItem.y.toFixed(1) + "px";
          layer.appendChild(node);
        } else {
          layer.appendChild(node);
          var bInfo = null;
          if (burstAt && Array.isArray(burstAt.ids)) {
            var bIdx = burstAt.ids.indexOf(entry.id);
            if (bIdx !== -1) bInfo = { index: bIdx, count: burstAt.ids.length };
          }
          addPhysicsItem(node, entry.id, entry.id, r, isNewEntry, burstAt, bInfo, coinPartsOf(entry), amount);
        }
        coinNo++;
      })(pending[i], i);
    }
    var restEntries = pending.slice(lastTouched + 1);
    if (restEntries.length) {
      var restAmount = 0;
      var stackIds = [];
      for (var r2i = 0; r2i < restEntries.length; r2i++) {
        var re = restEntries[r2i];
        if (!re || !re.id) continue;
        if (skipGroupBase && entryGroupBase(re) === skipGroupBase) continue;
        restAmount += Math.floor(Number(re.amount) || 0);
        stackIds.push(re.id);
      }
      if (restAmount > 0) {
        var stack = make("button", {
          cls: "app-coin app-coin--stack",
          testid: "pending-coin-stack",
          text: "+" + restAmount,
          attrs: { type: "button", "aria-label": "Монетки +" + restAmount, "data-coin-count": String(restAmount) },
          on: {
            click: function (ev) {
              if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
              for (var s = 0; s < stackIds.length; s++) collectCoin(stackIds[s], true);
              renderCoinLayer();
            }
          }
        });
        var stackR = 30;
        var stBands = coinBands(stackR, vp, obsField);
        var stBand = stBands[stBands.length - 1];
        var stItem = {
          x: stBand.x0 + 0.5 * (stBand.x1 - stBand.x0),
          y: stBand.y0 + 0.75 * (stBand.y1 - stBand.y0),
          r: stackR, vx: 0, vy: 0
        };
        clampCoinToBounds(stItem, vp, obsField);
        stack.style.left = stItem.x.toFixed(1) + "px";
        stack.style.top = stItem.y.toFixed(1) + "px";
        layer.appendChild(stack);
      }
    }
    if (reduced) {
      layer.setAttribute("data-coin-phase", "static");
      coinPhys = null;
    } else {
      layer.setAttribute("data-coin-phase", burstAt ? "burst" : "float");
      coinPhys = { items: items, map: nextMap, raf: null, lastTs: 0, running: false, blocked: {} };
      var puffAt = opts.mergePuff || (burstAt ? { x: burstAt.x, y: burstAt.y } : null);
      if (puffAt) {
        try {
          var puff = make("div", { cls: "app-coin-puff", attrs: { "aria-hidden": "true" } });
          puff.style.left = puffAt.x.toFixed(1) + "px";
          puff.style.top = puffAt.y.toFixed(1) + "px";
          layer.appendChild(puff);
          setTimeout(function () { if (puff.parentNode) puff.parentNode.removeChild(puff); }, 600);
        } catch (ePuff) {}
      }
      startCoinPhysics();
    }
  }

  // ============================================================
  // M11-A (Ф7): «разбивание копилки» по тапу на счётчик монет — чистая игра,
  // state.coins/ledger/pendingCoins не меняются.
  // ============================================================

  var RAIN_CYCLE = [10, 5, 5, 2, 10, 5, 2, 1];
  var RAIN_VISIBLE_MAX = 24;
  var RAIN_DROP_MS = 800;
  var RAIN_DURATION_MS = 20000;
  var RAIN_RADIUS = { 1: 16, 2: 20, 5: 26, 10: 32 };

  function decomposeRainPieces(total) {
    var out = [];
    var rem = Math.max(0, Math.floor(Number(total) || 0));
    var i = 0;
    while (rem > 0 && i < 5000) {
      var d = RAIN_CYCLE[i % RAIN_CYCLE.length];
      if (d > rem) {
        if (rem >= 10) d = 10;
        else if (rem >= 5) d = 5;
        else if (rem >= 2) d = 2;
        else d = 1;
      }
      out.push(d);
      rem -= d;
      i++;
    }
    return out;
  }

  function rainDropRadius(total) {
    var r = Math.round(64 + Math.min(40, Math.sqrt(Math.max(0, Number(total) || 0))));
    if (r < 64) r = 64;
    if (r > 100) r = 100;
    return r;
  }

  function rainTimeout(fn, ms) {
    if (typeof setTimeout !== "function") return null;
    var id = setTimeout(function () {
      var rain = coinRain;
      if (rain && rain.timers) {
        var idx = rain.timers.indexOf(id);
        if (idx !== -1) rain.timers.splice(idx, 1);
      }
      try { fn(); } catch (e) {}
    }, ms);
    if (coinRain && coinRain.timers) coinRain.timers.push(id);
    return id;
  }

  function rainDebugState() {
    var rain = coinRain;
    var real = coins();
    return {
      active: !!(rain && rain.active),
      phase: rain ? rain.phase : null,
      amount: rain ? rain.amount : 0,
      collected: rain ? rain.collected : 0,
      remaining: rain ? rain.remaining : 0,
      reduced: rain ? !!rain.reduced : false,
      pieces: rain ? rain.pieces.length : 0,
      visible: rain ? rain.items.length : 0,
      stack: rain && rain.stack && !rain.stack.collected ? rain.stack.amount : 0,
      counter: Math.max(0, real - (rain && rain.active ? rain.remaining : 0))
    };
  }

  function rainCounterRect() {
    try {
      var el = App._root ? App._root.querySelector(".app-coins-num") : null;
      if (el && typeof el.getBoundingClientRect === "function") return el.getBoundingClientRect();
    } catch (e) {}
    return null;
  }

  function rainSparks(x, y) {
    var layer = App._rainLayer;
    if (!layer || !coinRain) return;
    try {
      var wrap = make("div", { cls: "app-coin-sparks", attrs: { "aria-hidden": "true" } });
      wrap.style.left = x.toFixed(1) + "px";
      wrap.style.top = y.toFixed(1) + "px";
      for (var i = 0; i < 7; i++) {
        var sp = make("span", { cls: "app-coin-spark" });
        var ang = (Math.PI * 2 * i) / 7 + (i % 2) * 0.3;
        sp.style.setProperty("--sx", Math.round(Math.cos(ang) * (26 + i * 4)) + "px");
        sp.style.setProperty("--sy", Math.round(Math.sin(ang) * (26 + i * 4)) + "px");
        wrap.appendChild(sp);
      }
      layer.appendChild(wrap);
      rainTimeout(function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 460);
    } catch (e) {}
  }

  function rainLayerEl() {
    if (!App._root) return null;
    var layer = App._rainLayer;
    if (!layer) {
      layer = make("div", { cls: "app-coin-rain-layer", testid: "coin-rain-layer", attrs: { "aria-label": "Разбитая копилка" } });
      App._rainLayer = layer;
    }
    if (layer.parentNode !== App._root) App._root.appendChild(layer);
    return layer;
  }

  function stopRainPhysics(rain) {
    if (!rain) return;
    rain.running = false;
    if (rain.raf != null && typeof cancelAnimationFrame === "function") {
      try { cancelAnimationFrame(rain.raf); } catch (e) {}
    }
    rain.raf = null;
  }

  function stopCoinRain() {
    var rain = coinRain;
    coinRain = null;
    if (rain) {
      rain.active = false;
      if (rain.timers && rain.timers.length) {
        for (var i = 0; i < rain.timers.length; i++) {
          try { clearTimeout(rain.timers[i]); } catch (e) {}
        }
        rain.timers = [];
      }
      stopRainPhysics(rain);
    }
    if (App._rainShakeTimer) {
      try { clearTimeout(App._rainShakeTimer); } catch (e2) {}
      App._rainShakeTimer = null;
    }
    try {
      if (App._rainLayer && App._rainLayer.parentNode) App._rainLayer.parentNode.removeChild(App._rainLayer);
    } catch (e3) {}
    App._rainLayer = null;
    try {
      if (App._root) {
        App._root.setAttribute("data-coin-rain", "false");
        App._root.setAttribute("data-coin-rain-remaining", "0");
        if (App._root.querySelectorAll) {
          var pills = App._root.querySelectorAll(".app-coins");
          for (var p = 0; p < pills.length; p++) {
            if (pills[p].classList) {
              pills[p].classList.remove("is-raining");
              pills[p].classList.remove("is-shake");
            }
          }
        }
      }
    } catch (e4) {}
  }

  function shakeCoinRainPill() {
    try {
      if (!App._root || !App._root.querySelectorAll) return;
      var pills = App._root.querySelectorAll(".app-coins");
      for (var i = 0; i < pills.length; i++) {
        if (pills[i].classList) {
          pills[i].classList.remove("is-shake");
          pills[i].classList.add("is-shake");
        }
      }
      if (App._rainShakeTimer) clearTimeout(App._rainShakeTimer);
      App._rainShakeTimer = setTimeout(function () {
        App._rainShakeTimer = null;
        try {
          if (!App._root || !App._root.querySelectorAll) return;
          var ps = App._root.querySelectorAll(".app-coins.is-shake");
          for (var j = 0; j < ps.length; j++) if (ps[j].classList) ps[j].classList.remove("is-shake");
        } catch (e) {}
      }, 380);
    } catch (e2) {}
  }

  function stepRainPhysics(rain, dt) {
    if (!rain || !rain.active || rain.reduced) return;
    if (!(dt > 0)) return;
    if (dt > 0.05) dt = 0.05;
    var vp = viewportSize();
    var obs = coinObstacles();
    var items = rain.items;
    coinGravityField(items);
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.collected || it.dragging || it.held || it.returning) continue;
      it.age += dt;
      var inertia = coinInertiaOf(it);
      if (!it.noDrift) {
        it.vx += Math.cos(it.phase + it.age * 0.35) * 16 * inertia * dt;
        it.vy += Math.sin(it.phase * 1.7 + it.age * 0.3) * 16 * inertia * dt;
      }
      if (it._gx || it._gy) {
        it.vx += it._gx * dt;
        it.vy += it._gy * dt;
      }
      if (it._gnear) {
        var gd = Math.exp(-COIN_GRAVITY_DAMPING * dt);
        it.vx *= gd;
        it.vy *= gd;
      }
      var sp = Math.sqrt(it.vx * it.vx + it.vy * it.vy);
      var maxSp = 46 * inertia;
      if (sp > maxSp) {
        var fr = Math.exp(-2.2 * dt);
        it.vx *= fr;
        it.vy *= fr;
      } else if (!it.noDrift) {
        var minSp = 16 * inertia;
        if (sp < minSp) {
          if (sp < 1) { it.vx = Math.cos(it.phase) * minSp; it.vy = Math.sin(it.phase) * minSp; }
          else {
            var f = (sp + (minSp - sp) * Math.min(1, dt * 2)) / sp;
            it.vx *= f;
            it.vy *= f;
          }
        }
      }
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      clampCoinToBounds(it, vp, obs);
      if (it.node && it.node.style) {
        it.node.style.left = it.x.toFixed(1) + "px";
        it.node.style.top = it.y.toFixed(1) + "px";
      }
    }
    // редкие слияния: при фактическом пересечении кусочки складываются в один (сумма сохраняется)
    for (var a = 0; a < items.length; a++) {
      var ia = items[a];
      if (!ia || ia.collected || ia.dragging || ia.held || ia.returning) continue;
      for (var b = a + 1; b < items.length; b++) {
        var ib = items[b];
        if (!ib || ib.collected || ib.dragging || ib.held || ib.returning) continue;
        var ddx = ib.x - ia.x;
        var ddy = ib.y - ia.y;
        var dist = Math.sqrt(ddx * ddx + ddy * ddy);
        if (dist > ia.r + ib.r) continue;
        var aNom = Math.max(1, Math.floor(Number(ia.nominal) || 0));
        var bNom = Math.max(1, Math.floor(Number(ib.nominal) || 0));
        var cNom = aNom + bNom;
        ia.nominal = cNom;
        if (ib.node && ib.node.parentNode) ib.node.parentNode.removeChild(ib.node);
        ib.node = null;
        ib.collected = true;
        var midX = (ia.x + ib.x) / 2;
        var midY = (ia.y + ib.y) / 2;
        if (ia.node) {
          ia.node.setAttribute("data-rain-nominal", String(ia.nominal));
          ia.node.setAttribute("data-coin-amount", String(ia.nominal));
          ia.node.setAttribute("data-coin-nominal", String(ia.nominal));
          ia.node.setAttribute("aria-label", "Монетка " + ia.nominal);
          var face = ia.node.querySelector(".app-coin-face");
          if (face) face.textContent = String(ia.nominal);
        }
        var rest = [];
        for (var r = 0; r < items.length; r++) {
          if (!items[r].collected) rest.push(items[r]);
        }
        rain.items = rest;
        rain.pieces = rest.slice();
        items = rest;
        try { showCoinFormula(aNom, bNom, cNom, midX, midY, { source: "collision" }); } catch (eF) {}
        b = items.length;
        a--;
        break;
      }
    }
    collideRainWithPending(rain);
  }

  // M11-C В5.2: столкновение кусочка дождя с обычной pending-монеткой.
  // Дождь — чистая игра, pending — реальная запись Economy; при контакте pending-монетка
  // собирается существующим collectCoin (verify-гейт, ledger), а её сумма честно переходит
  // в номинал кусочка дождя; amount/remaining игры растут на ту же сумму — счётчик и сумма
  // wealth не меняются (инвариант до/после).
  function collideRainWithPending(rain) {
    if (!rain || !rain.active || rain.reduced) return false;
    if (!coinPhys || !coinPhys.items || !coinPhys.items.length) return false;
    var state = App._state;
    if (!state) return false;
    var rainItems = rain.items || [];
    var snapshot = coinPhys.items.slice();
    var did = false;
    for (var i = 0; i < rainItems.length; i++) {
      var ri = rainItems[i];
      if (!ri || ri.collected || ri.dragging || ri.held || ri.returning) continue;
      for (var j = 0; j < snapshot.length; j++) {
        var cp = snapshot[j];
        if (!cp || cp.dragging || cp.held || cp.returning) continue;
        if ((cp.age || 0) < 0) continue;
        var rec = pendingEntryById(state, cp.coinId);
        if (!rec) continue;
        var dx = cp.x - ri.x, dy = cp.y - ri.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > (cp.r || 24) + (ri.r || 20)) continue;
        var pAmt = Math.max(0, Math.floor(Number(rec.amount) || 0));
        var rAmt = Math.max(1, Math.floor(Number(ri.nominal) || 0));
        if (pAmt <= 0) continue;
        var mx = (cp.x * (cp.r || 24) + ri.x * (ri.r || 20)) / Math.max(1, (cp.r || 24) + (ri.r || 20));
        var my = (cp.y * (cp.r || 24) + ri.y * (ri.r || 20)) / Math.max(1, (cp.r || 24) + (ri.r || 20));
        var res = null;
        try { res = collectCoin(cp.coinId); } catch (e) { res = null; }
        if (!res || !res.ok || !(res.amount > 0)) continue;
        var pVal = Math.floor(Number(res.amount) || pAmt);
        var newNom = rAmt + pVal;
        ri.nominal = newNom;
        ri.x = mx;
        ri.y = my;
        ri.vx = 0;
        ri.vy = 0;
        if (ri.node) {
          ri.node.setAttribute("data-rain-nominal", String(newNom));
          ri.node.setAttribute("data-coin-amount", String(newNom));
          ri.node.setAttribute("data-coin-nominal", String(newNom));
          ri.node.setAttribute("aria-label", "Монетка " + newNom);
          var face = ri.node.querySelector(".app-coin-face");
          if (face) face.textContent = String(newNom);
          try {
            ri.node.style.left = ri.x.toFixed(1) + "px";
            ri.node.style.top = ri.y.toFixed(1) + "px";
          } catch (eS) {}
        }
        rain.amount += pVal;
        rain.remaining += pVal;
        try { rainUpdateAttrs(rain); } catch (eU) {}
        try { updateCoins(); } catch (eC) {}
        try { showCoinFormula(pVal, rAmt, newNom, mx, my, { source: "collision" }); } catch (eF) {}
        did = true;
        break;
      }
    }
    return did;
  }

  function startRainPhysics(rain) {
    if (!rain || rain.reduced || rain.running) return;
    if (typeof requestAnimationFrame !== "function") return;
    rain.running = true;
    rain.lastTs = 0;
    function tick(ts) {
      if (!rain || coinRain !== rain || !rain.running || !rain.active) return;
      var now = typeof ts === "number" ? ts : Date.now();
      var dt = rain.lastTs ? (now - rain.lastTs) / 1000 : 0.016;
      rain.lastTs = now;
      try { stepRainPhysics(rain, dt); } catch (e) {}
      if (!rain || coinRain !== rain || !rain.running || !rain.active) return;
      rain.raf = requestAnimationFrame(tick);
    }
    rain.raf = requestAnimationFrame(tick);
  }

  function finishCoinRain(reason) {
    var rain = coinRain;
    var summary = {
      active: false,
      reason: reason || "done",
      amount: rain ? rain.amount : 0,
      collected: rain ? rain.collected : 0,
      remaining: rain ? rain.remaining : 0
    };
    stopCoinRain();
    updateCoins();
    return summary;
  }

  function rainReturnRest(reason) {
    var rain = coinRain;
    if (!rain || !rain.active) return null;
    var remaining = rain.remaining;
    if (!rain.reduced && remaining > 0) {
      var target = rainCounterRect();
      for (var i = 0; i < rain.items.length; i++) {
        var it = rain.items[i];
        if (it.collected || !it.node) continue;
        flyCoinAway(it.node, target);
        it.node = null;
      }
      if (rain.stack && !rain.stack.collected && rain.stack.node) {
        flyCoinAway(rain.stack.node, target);
        rain.stack.node = null;
      }
    }
    return finishCoinRain(reason || "timeout");
  }

  function rainUpdateAttrs(rain) {
    if (!rain || !rain.layer) return;
    rain.layer.setAttribute("data-rain-collected", String(rain.collected));
    rain.layer.setAttribute("data-rain-remaining", String(rain.remaining));
    rain.layer.setAttribute("data-coin-amount", String(rain.amount));
  }

  function collectRainPiece(item) {
    var rain = coinRain;
    if (!rain || !rain.active || !item || item.collected) return null;
    ensureAudioUnlocked();
    item.held = false;
    item.dragging = false;
    item.collected = true;
    rain.collected = Math.min(rain.amount, rain.collected + item.nominal);
    rain.remaining = Math.max(0, rain.amount - rain.collected);
    rainSparks(item.x, item.y);
    if (item.node && item.node.parentNode) item.node.parentNode.removeChild(item.node);
    item.node = null;
    var left = [];
    for (var i = 0; i < rain.items.length; i++) {
      if (!rain.items[i].collected) left.push(rain.items[i]);
    }
    rain.items = left;
    rain.pieces = left.slice();
    playSound("coin");
    rainUpdateAttrs(rain);
    updateCoins();
    var out = { ok: true, nominal: item.nominal, collected: rain.collected, remaining: rain.remaining };
    if (rain.remaining <= 0) finishCoinRain("all");
    return out;
  }

  function collectRainStack() {
    var rain = coinRain;
    if (!rain || !rain.active || !rain.stack || rain.stack.collected) return null;
    ensureAudioUnlocked();
    var st = rain.stack;
    st.collected = true;
    if (st.node && st.node.parentNode) st.node.parentNode.removeChild(st.node);
    rainSparks(st.x, st.y);
    st.node = null;
    rain.collected = Math.min(rain.amount, rain.collected + st.amount);
    rain.remaining = Math.max(0, rain.amount - rain.collected);
    playSound("coin");
    rainUpdateAttrs(rain);
    updateCoins();
    var out = { ok: true, nominal: st.amount, collected: rain.collected, remaining: rain.remaining };
    if (rain.remaining <= 0) finishCoinRain("all");
    return out;
  }

  function openRainPieces(rain) {
    if (!rain || coinRain !== rain || !rain.active) return;
    if (rain.dropTimer) {
      try { clearTimeout(rain.dropTimer); } catch (eDrop) {}
      rain.dropTimer = null;
    }
    if (rain.dropNode && rain.dropNode.parentNode) rain.dropNode.parentNode.removeChild(rain.dropNode);
    rain.dropNode = null;
    rain.phase = "play";
    var vp = viewportSize();
    var obs = coinObstacles();
    var all = decomposeRainPieces(rain.amount);
    var visibleCount = Math.min(RAIN_VISIBLE_MAX, all.length);
    var stackAmount = 0;
    for (var si = visibleCount; si < all.length; si++) stackAmount += all[si];
    rain.pieces = [];
    rain.items = [];
    var layer = rain.layer;
    var perBand = Math.max(1, Math.ceil(visibleCount / 3));
    for (var idx = 0; idx < visibleCount; idx++) {
      var nominal = all[idx];
      var r = RAIN_RADIUS[nominal] || 20;
      var h = coinHash("rain:" + rain.amount + ":" + idx + ":" + nominal);
      var bands = coinBands(r, vp, obs);
      var band = bands[idx % bands.length];
      var h1 = (h % 1000) / 1000;
      var h2 = (Math.floor(h / 1000) % 1000) / 1000;
      var frac = (Math.floor(idx / bands.length) + 0.5) / perBand;
      if (frac > 1) frac = 1;
      var x, y;
      if (band.side === "left" || band.side === "right") {
        x = band.x0 + h1 * (band.x1 - band.x0);
        y = band.y0 + frac * (band.y1 - band.y0);
      } else if (band.side === "bottom") {
        x = band.x0 + frac * (band.x1 - band.x0);
        y = band.y0 + h2 * (band.y1 - band.y0);
      } else {
        x = band.x0 + (((idx * 0.6180339 + h1 * 0.12) % 1)) * (band.x1 - band.x0);
        y = band.y0 + (((idx * 0.381966 + h2 * 0.12) % 1)) * (band.y1 - band.y0);
      }
      var item = {
        idx: idx, nominal: nominal, mass: nominal, r: r, x: x, y: y, vx: 0, vy: 0,
        phase: (h % 628) / 100,
        wobFreq: 0.7 + ((Math.floor(h / 628)) % 60) / 100,
        age: 0, collected: false, noDrift: false, node: null
      };
      if (!rain.reduced) {
        var rInertia = coinInertiaOf(item);
        item.vx = Math.cos(item.phase) * (18 + (h % 14)) * rInertia;
        item.vy = Math.sin(item.phase) * (18 + (h % 14)) * rInertia;
      }
      clampCoinToBounds(item, vp, obs);
      var node = make("button", {
        cls: "app-coin app-coin--rain app-coin--n" + nominal + " is-new is-draggable",
        testid: "coin-rain-piece",
        attrs: {
          type: "button",
          "aria-label": "Монетка " + nominal,
          "data-rain-nominal": String(nominal),
          "data-rain-index": String(idx),
          "data-coin-amount": String(nominal),
          "data-coin-nominal": String(nominal),
          "data-coin-radius": String(r)
        },
        on: {
          click: (function (it) {
            return function (ev) {
              if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
              collectRainPiece(it);
            };
          })(item)
        }
      }, [make("span", { cls: "app-coin-face", attrs: { "aria-hidden": "true" }, text: String(nominal) })]);
      node.style.width = (r * 2) + "px";
      node.style.height = (r * 2) + "px";
      node.style.minWidth = (r * 2) + "px";
      node.style.minHeight = (r * 2) + "px";
      node.style.fontSize = Math.round(r * 0.7) + "px";
      node.style.left = item.x.toFixed(1) + "px";
      node.style.top = item.y.toFixed(1) + "px";
      item.node = node;
      item.dragging = false;
      bindCoinDrag(node, "rain", { rainItem: item });
      layer.appendChild(node);
      rain.pieces.push(item);
      rain.items.push(item);
    }
    if (stackAmount > 0) {
      var stackNode = make("button", {
        cls: "app-coin app-coin--rain app-coin--rain-stack",
        testid: "coin-rain-stack",
        text: "+" + stackAmount,
        attrs: { type: "button", "aria-label": "Монетки +" + stackAmount, "data-rain-stack": String(stackAmount) },
        on: {
          click: function (ev) {
            if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
            collectRainStack();
          }
        }
      });
      var stackR = 28;
      var stBands = coinBands(stackR, vp, obs);
      var stBand = stBands[stBands.length - 1];
      var stItem = {
        x: stBand.x0 + 0.5 * (stBand.x1 - stBand.x0),
        y: stBand.y0 + 0.8 * (stBand.y1 - stBand.y0),
        r: stackR, vx: 0, vy: 0
      };
      clampCoinToBounds(stItem, vp, obs);
      stackNode.style.left = stItem.x.toFixed(1) + "px";
      stackNode.style.top = stItem.y.toFixed(1) + "px";
      layer.appendChild(stackNode);
      rain.stack = { amount: stackAmount, collected: false, node: stackNode, x: stItem.x, y: stItem.y };
    }
    layer.setAttribute("data-rain-phase", "play");
    rainUpdateAttrs(rain);
    rain.expireTimer = rainTimeout(function () {
      if (coinRain === rain) rainReturnRest("timeout");
    }, RAIN_DURATION_MS);
    if (!rain.reduced) startRainPhysics(rain);
    updateCoins();
  }

  function breakRainDrop() {
    var rain = coinRain;
    if (!rain || !rain.active || rain.phase !== "drop") return false;
    if (rain.dropTimer) {
      try { clearTimeout(rain.dropTimer); } catch (e) {}
      rain.dropTimer = null;
    }
    playSound("coin");
    openRainPieces(rain);
    try { if (App._root) App._root.setAttribute("data-coin-rain-burst", String(rain.amount)); } catch (e2) {}
    return true;
  }

  function startCoinRain(amountOpt) {
    if (!App._root) return null;
    if (coinRainActive()) {
      shakeCoinRainPill();
      return rainDebugState();
    }
    var real = coins();
    var amount = (typeof amountOpt === "number" && isFinite(amountOpt) && amountOpt > 0) ? Math.floor(amountOpt) : real;
    if (amount <= 0) return null;
    stopCoinRain();
    var vp = viewportSize();
    var reduced = !coinPhysicsEnabled();
    var layer = rainLayerEl();
    if (!layer) return null;
    clear(layer);
    var rain = {
      active: true, amount: amount, collected: 0, remaining: amount,
      phase: reduced ? "play" : "drop", reduced: reduced,
      layer: layer, timers: [], items: [], pieces: [], stack: null,
      raf: null, running: false, lastTs: 0, dropNode: null, dropTimer: null
    };
    coinRain = rain;
    layer.hidden = false;
    layer.setAttribute("data-rain-phase", rain.phase);
    rainUpdateAttrs(rain);
    if (!reduced) {
      var r = rainDropRadius(amount);
      var cx = vp.w / 2;
      var minX = COIN_SAFE_SIDE + r, maxX = vp.w - COIN_SAFE_SIDE - r;
      if (maxX < minX) minX = maxX = vp.w / 2;
      if (cx < minX) cx = minX;
      if (cx > maxX) cx = maxX;
      var groundY = vp.h - COIN_SAFE_BOTTOM - r;
      var minY = COIN_SAFE_TOP + r;
      if (groundY < minY) groundY = minY;
      var dropNode = make("div", {
        cls: "app-coin app-coin--drop app-coin--rain-drop",
        testid: "coin-rain-drop",
        attrs: {
          role: "img",
          "aria-label": "Копилка " + amount,
          "data-rain-drop": "true",
          "data-coin-amount": String(amount),
          "data-coin-radius": String(r)
        }
      }, [make("span", { cls: "app-coin-face", text: "+" + amount })]);
      dropNode.style.width = (r * 2) + "px";
      dropNode.style.height = (r * 2) + "px";
      dropNode.style.minWidth = (r * 2) + "px";
      dropNode.style.minHeight = (r * 2) + "px";
      dropNode.style.fontSize = Math.round(r * 0.62) + "px";
      dropNode.style.left = cx.toFixed(1) + "px";
      dropNode.style.top = groundY.toFixed(1) + "px";
      dropNode.style.setProperty("--coin-drop-from", (-(groundY + r * 2 + 70)).toFixed(1) + "px");
      dropNode.style.setProperty("--coin-drop-dur", (RAIN_DROP_MS / 1000).toFixed(2) + "s");
      layer.appendChild(dropNode);
      rain.dropNode = dropNode;
      rain.dropX = cx;
      rain.dropY = groundY;
      rain.dropR = r;
      playSound("buy");
      rain.dropTimer = rainTimeout(function () {
        rain.dropTimer = null;
        if (coinRain === rain) breakRainDrop();
      }, RAIN_DROP_MS);
    } else {
      openRainPieces(rain);
    }
    updateCoins();
    return rainDebugState();
  }

  function applyReducedMotionClass() {
    try {
      if (!App._root) return;
      var s = App._state && App._state.settings;
      App._root.classList.toggle("reduced-motion", !!(s && s.reducedMotion));
    } catch (e) {}
  }

  // ============================================================
  // Объект приложения
  // ============================================================

  var App = {
    _root: null,
    _state: null,
    _now: null,
    _screen: "menu",
    _current: null,
    _view: null,
    _exerciseApi: null,
    _coinNodes: [],
    _pendingGift: 0,
    _repeatCounter: 0,
    _toastTimer: null,
    _deliveryTimer: null,
    _greeted: false,
    _streak: 0,
    _correctCycle: 0,
    _purchaseCycle: 0,
    _care: null,
    _careNonce: 0,
    _careSuggestionLater: false,
    _mixedHistory: [],
    _lastInstanceSigs: {},
    _recentContentSigs: {},
    _recentSigsRestored: false,
    _prevScreen: null,
    _coinLayer: null,
    _pendingNodes: [],
    _returnCycle: 0,
    _audioListeners: null,
    _piratLayer: null,
    _piratTimer: null,
    _piratAnswers: 0,
    _piratNextAt: 2,
    _piratShows: 0,
    _piratLastAnswer: -99,
    _gerasimLayer: null,
    _gerasimTimer: null,
    _gerasimAnswers: 0,
    _gerasimNextAt: 6,
    _gerasimShows: 0,
    _gerasimLastAnswer: -99,
    _gerasimSkips: 0,
    _gerasimPhrase: null,
    _gerasimPhraseText: null,
    _liveLastAnswer: -99,
    _pendingLevelScene: null
  };

  App.init = function (opts) {
    opts = opts || {};
    App.cleanup();
    var root = opts.root || null;
    if (!root && typeof document !== "undefined") root = document.getElementById("app");
    if (!root && typeof document !== "undefined") {
      root = document.createElement("div");
      root.id = "app";
      document.body.appendChild(root);
    }
    App._root = root || null;
    App._current = null;
    App._coinNodes = [];
    App._pendingGift = 0;
    App._repeatCounter = 0;
    App._exerciseApi = null;
    App._abacus = null;
    App._view = null;
    App._greeted = false;
    App._streak = 0;
    App._correctCycle = 0;
    App._purchaseCycle = 0;
    App._care = null;
    App._careNonce = 0;
    App._carePoutCycle = 0;
    App._fsAsked = false;
    App._careSuggestionLater = false;
    App._mixedHistory = [];
    App._lastInstanceSigs = {};
    App._recentContentSigs = {};
    App._prevScreen = null;
    App._coinLayer = null;
    coinPhys = null;
    coinRain = null;
    App._rainLayer = null;
    App._pendingNodes = [];
    App._returnCycle = 0;
    App._piratLayer = null;
    App._piratTimer = null;
    App._piratAnswers = 0;
    App._piratNextAt = 2;
    App._piratShows = 0;
    App._piratLastAnswer = -99;
    App._gerasimLayer = null;
    App._gerasimTimer = null;
    App._gerasimAnswers = 0;
    App._gerasimNextAt = 6;
    App._gerasimShows = 0;
    App._gerasimLastAnswer = -99;
    App._gerasimSkips = 0;
    App._gerasimPhrase = null;
    App._gerasimPhraseText = null;
    App._liveLastAnswer = -99;
    App._pendingLevelScene = null;
    App._now = typeof opts.now === "function" ? opts.now : function () { return Date.now(); };
    var state = opts.state || null;
    if (!state) {
      if (opts.fresh) state = F.Storage.defaultState();
      else state = F.Storage.load();
    }
    if (state && !Array.isArray(state.pendingCoins)) state.pendingCoins = [];
    App._state = state;
    try {
      if (F.Farm && F.Farm.Placement && typeof F.Farm.Placement.sync === "function") F.Farm.Placement.sync(state);
    } catch (e) {}
    try {
      if (F.Care && typeof F.Care.ensure === "function") F.Care.ensure(state);
    } catch (eCare) {}
    try {
      var gift = F.Economy.applyDailyGift(state, App._now());
      if (gift && gift.amount > 0) {
        App._pendingGift = gift.amount;
        try { F.Storage.save(state); } catch (e2) {}
      }
    } catch (e3) {}
    applyReducedMotionClass();
    bindAudioUnlock();
    bindContextMenuGuard();
    App.showScreen(opts.screen || "menu");
    try { App._root.setAttribute("data-screen", App._screen); } catch (e4) {}
    return App;
  };

  // ============================================================
  // M11-C В12: подавление браузерных меню/панелей, мешающих игре
  // ============================================================

  function isGameFullscreen() {
    try { return !!(document.fullscreenElement || document.webkitFullscreenElement); } catch (e) { return false; }
  }

  function requestGameFullscreen() {
    try {
      var el = document.documentElement;
      if (isGameFullscreen()) return { ok: true, already: true };
      var fn = el.requestFullscreen || el.webkitRequestFullscreen;
      if (typeof fn !== "function") return { ok: false, reason: "unsupported" };
      var r = fn.call(el);
      // отказ (не из жеста/запрет браузера) — молча продолжаем в окне
      if (r && typeof r.then === "function") { r.then(function () {}, function () {}); }
      return { ok: true };
    } catch (e) { return { ok: false, reason: "error" }; }
  }

  function exitGameFullscreen() {
    try {
      var fn = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof fn !== "function") return { ok: false, reason: "unsupported" };
      var r = fn.call(document);
      if (r && typeof r.then === "function") { r.then(function () {}, function () {}); }
      return { ok: true };
    } catch (e) { return { ok: false, reason: "error" }; }
  }

  // Долгое нажатие на игровом слое не должно выкидывать «Открыть картинку/копировать».
  function onContextMenuGuard(ev) {
    try {
      var t = ev.target;
      if (t && typeof t.closest === "function" && t.closest("input,textarea,[contenteditable]")) return;
      ev.preventDefault();
    } catch (e) {}
  }

  function bindContextMenuGuard() {
    if (App._ctxGuard) return;
    try {
      document.addEventListener("contextmenu", onContextMenuGuard, false);
      App._ctxGuard = true;
    } catch (e) {}
  }

  function unbindContextMenuGuard() {
    if (!App._ctxGuard) return;
    try { document.removeEventListener("contextmenu", onContextMenuGuard, false); } catch (e) {}
    App._ctxGuard = null;
  }

  // M11-C В13: направление декоративных маскотов — чистый декор (state.mascotFacing),
  // на экономику/прогресс/ledger не влияет
  App.getMascotFacing = function (species) {
    try {
      var st = App._state;
      if (st && st.mascotFacing && st.mascotFacing[species] === "left") return "left";
    } catch (e) {}
    return "right";
  };

  App.toggleMascotFacing = function (species) {
    var st = App._state;
    if (!st || !species) return null;
    if (!st.mascotFacing || typeof st.mascotFacing !== "object") st.mascotFacing = {};
    var next = st.mascotFacing[species] === "left" ? "right" : "left";
    st.mascotFacing[species] = next;
    try { F.Storage.save(st); } catch (e) {}
    return next;
  };

  App._debugFullscreen = {
    request: requestGameFullscreen,
    exit: exitGameFullscreen,
    isOn: isGameFullscreen
  };

  App.cleanup = function () {
    if (App._exerciseApi && typeof App._exerciseApi.destroy === "function") {
      try { App._exerciseApi.destroy(); } catch (e) {}
    }
    App._exerciseApi = null;
    if (App._abacus && typeof App._abacus.destroy === "function") {
      try { App._abacus.destroy(); } catch (eA) {}
    }
    App._abacus = null;
    if (App._view && typeof App._view.destroy === "function") {
      try { App._view.destroy(); } catch (e2) {}
    }
    App._view = null;
    if (App._toastTimer) {
      try { clearTimeout(App._toastTimer); } catch (e3) {}
      App._toastTimer = null;
    }
    if (App._deliveryTimer) {
      try { clearTimeout(App._deliveryTimer); } catch (e4) {}
      App._deliveryTimer = null;
    }
    if (App._giftTimer) {
      try { clearTimeout(App._giftTimer); } catch (e5) {}
      App._giftTimer = null;
    }
    if (App._giftRemoveTimer) {
      try { clearTimeout(App._giftRemoveTimer); } catch (e6) {}
      App._giftRemoveTimer = null;
    }
    stopCoinPhysics();
    clearCoinBurst();
    coinPhys = null;
    stopCoinRain();
    App._rainLayer = null;
    coinDragCancel();
    clearCoinCounterHighlight();
    clearCoinClickSuppress();
    clearCoinFormulas();
    App._coinFormulaLayer = null;
    removePiratLayer();
    removeGerasimLayer();
    App._pendingLevelScene = null;
    App._care = null;
    App._coinNodes = [];
    App._pendingNodes = [];
    App._coinLayer = null;
    if (App._root) clear(App._root);
  };

  App.destroy = function () {
    App.cleanup();
    unbindContextMenuGuard();
    unbindAudioUnlock();
    App._root = null;
    App._state = null;
    App._current = null;
  };

  App.getState = function () {
    return App._state || null;
  };

  App.getCurrent = function () {
    return App._current || { screen: App._screen };
  };

  App.getView = function () {
    return App._view || null;
  };

  App.showScreen = function (name, params) {
    if (!App._root) {
      App.init({});
    }
    params = params || {};
    var prevScreen = App._screen;
    App.cleanup();
    var AStop = audioApi();
    if (AStop && typeof AStop.stopVoice === "function") {
      try { AStop.stopVoice(); } catch (eStop) {}
    }
    App._prevScreen = prevScreen;
    App._screen = name;
    App._current = { screen: name, params: params };
    var root = App._root;
    if (!root) return;
    try {
      if (name === "menu") App.renderMenu(root);
      else if (name === "farm") App.renderFarm(root, params);
      else if (name === "pen") App.renderPen(root, params);
      else if (name === "zone") App.renderZone(root, params);
      else if (name === "shop") App.renderShop(root, params);
      else if (name === "sections") App.renderSections(root, params);
      else if (name === "exercise") App.renderExercise(root, params);
      else if (name === "prize") App.renderPrize(root, params);
      else if (name === "album") App.renderAlbum(root, params);
      else if (name === "settings") App.renderSettings(root);
      else if (name === "adults") App.renderAdults(root);
      else if (name === "abacus") App.renderAbacus(root);
      else App.renderMenu(root);
    } catch (err) {
      try {
        var st = App._state;
        if (st) {
          if (!Array.isArray(st.diagnostics)) st.diagnostics = [];
          st.diagnostics = st.diagnostics.slice(-49);
          st.diagnostics.push({
            at: Date.now(),
            where: "app:" + name,
            message: String((err && err.message) || err).slice(0, 200)
          });
        }
      } catch (e2) {}
      try {
        root.appendChild(make("main", { cls: "app-screen", testid: "screen-error" }, [
          make("div", { cls: "app-card" }, [
            make("h2", { cls: "result-title", text: "Что-то пошло не так" }),
            make("p", { cls: "adults-note", text: "Попробуй открыть этот экран ещё раз." }),
            btn("В меню", { testid: "error-menu-btn", cls: "app-btn-primary", on: { click: function () { App.showScreen("menu"); } } })
          ])
        ]));
      } catch (e3) {}
    }
    try { root.setAttribute("data-screen", name); } catch (e4) {}
    applyReducedMotionClass();
    try { updateCoins(); } catch (e5) {}
    try { renderCoinLayer(); } catch (e6) {}
  };

  // ============================================================
  // Экран: меню
  // ============================================================

  // M9-2: тематическая подложка экрана задания по разделу (зоны фермы / луг)
  var EXERCISE_BG = {
    n1: ["zone/coop/background", "zone/field/background", "zone/pond/background"],
    n2: ["zone/garden/background", "zone/coop/background"],
    n3: ["zone/field/background", "zone/stable/background"],
    a: ["zone/field/background", "zone/tractor/background"],
    b: ["zone/pond/background", "zone/ambarn/background"],
    c: ["zone/garden/background", "zone/ambarn/background"],
    d: ["zone/tractor/background"],
    e: ["zone/apiary/background", "zone/home/background"],
    f: ["overview/meadow"]
  };

  function exerciseBgKey(sectionId, exId) {
    var list = EXERCISE_BG[sectionId] || null;
    if (!list || !list.length) return null;
    var s = String(exId || "");
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return list[h % list.length];
  }

  function makeBackdrop(cls, key) {
    var node = make("div", { cls: cls, attrs: { "aria-hidden": "true", "data-bg": key || "" } });
    var src = key ? spriteAsset(key) : null;
    if (src) node.style.backgroundImage = 'url("' + src + '")';
    return node;
  }

  function appVersion() {
    try {
      if (typeof window !== "undefined" && window.FERMA_VERSION) return String(window.FERMA_VERSION);
    } catch (eVer) {}
    return "";
  }

  App.renderMenu = function (root) {
    var state = App._state;
    var saved = hasSavedProgress(state);
    var screen = make("main", { cls: "app-screen app-menu", testid: "screen-menu" });
    screen.appendChild(makeBackdrop("menu-bg", "ui/gerasim_hero"));

    var panel = make("div", { cls: "menu-panel" });
    var hero = make("section", { cls: "menu-hero" });
    var emblem = make("div", { cls: "menu-emblem", attrs: { "aria-hidden": "true" } });
    var emblemSrc = spriteAsset("ui/gerasim_hero");
    if (emblemSrc) {
      emblem.appendChild(make("img", { cls: "menu-emblem-img", attrs: { src: emblemSrc, alt: "" } }));
    }
    hero.appendChild(emblem);
    var heroText = make("div", { cls: "menu-hero-text" });
    heroText.appendChild(make("h1", { cls: "menu-title", testid: "menu-title", text: "Ферма Герасима" }));
    heroText.appendChild(make("p", { cls: "menu-subtitle", text: "Герасим и пёс Пират ждут тебя на ферме" }));
    hero.appendChild(heroText);
    panel.appendChild(hero);

    var actions = make("div", { cls: "menu-actions" });
    actions.appendChild(btn(saved ? "Продолжить" : "Начать", {
      testid: "menu-continue",
      cls: "app-btn-primary app-btn-xl",
      on: { click: function () {
        // M11-C В12: первый тап в игре — пользовательский жест, пробуем полноэкранный режим
        if (!App._fsAsked) {
          App._fsAsked = true;
          requestGameFullscreen();
        }
        App.showScreen("farm");
      } }
    }));
    actions.appendChild(make("div", { cls: "menu-row" }, [
      btn("Ферма", { testid: "menu-farm", on: { click: function () { App.showScreen("farm"); } } }),
      btn("Задания", { testid: "menu-sections", on: { click: function () { App.showScreen("sections"); } } })
    ]));
    actions.appendChild(make("div", { cls: "menu-row" }, [
      btn("Считать на счётах", { testid: "menu-abacus", on: { click: function () { App.showScreen("abacus"); } } })
    ]));
    actions.appendChild(make("div", { cls: "menu-row" }, [
      btn("Альбом", { testid: "menu-album", on: { click: function () { App.showScreen("album"); } } }),
      btn("Настройки", { testid: "menu-settings", cls: "app-btn-soft", on: { click: function () { App.showScreen("settings"); } } })
    ]));
    actions.appendChild(make("div", { cls: "menu-row" }, [
      btn("Взрослым", { testid: "menu-adults", cls: "app-btn-soft", on: { click: function () { App.showScreen("adults"); } } }),
      btn("Отдохнуть", { testid: "menu-rest", cls: "app-btn-soft", on: { click: function () { App.showRestScene(); } } })
    ]));
    panel.appendChild(actions);

    var noteText = saved
      ? ("Монетки: " + coins() + " · пройдено заданий: " + completedCount(state) + (Array.isArray(state.medals) && state.medals.length ? " · медалей: " + state.medals.length : ""))
      : "Раздел «а» уже открыт — начни с него!";
    panel.appendChild(make("p", { cls: "menu-note", testid: "menu-note", text: noteText }));
    var menuVer = appVersion();
    panel.appendChild(make("p", {
      cls: "menu-version",
      testid: "menu-version",
      text: "Ферма Герасима · v" + (menuVer || "—")
    }));
    screen.appendChild(panel);
    root.appendChild(screen);

    if (!App._greeted) {
      App._greeted = true;
      var hour = 12;
      try { hour = new Date(App._now()).getHours(); } catch (e0) { hour = 12; }
      var situation = "greeting_first";
      if (saved) situation = (hour >= 5 && hour < 12) ? "greeting_morning" : "greeting_return";
      showHeroScene({
        situation: situation,
        portrait: "hero",
        title: "Герасим",
        buttonText: saved ? "Продолжить" : "Здравствуй!",
        testid: "hero-scene-greeting"
      });
    }
  };

  App.showRestScene = function () {
    var line = pickLine(App._restCycle ? "sleep_2" : "sleep_1");
    App._restCycle = !App._restCycle;
    showHeroScene({
      situation: line && line.situation ? line.situation : "sleep_1",
      portrait: "hero",
      title: "Тихий вечер",
      buttonText: "Отдохнуть",
      testid: "hero-scene-rest"
    });
  };

  // ============================================================
  // Экран: ферма (обзор)
  // ============================================================

  App.renderFarm = function (root, params) {
    var state = App._state;
    var screen = make("main", { cls: "app-screen app-farm", testid: "screen-farm" });
    screen.appendChild(topbar({
      title: "Ферма Герасима",
      backTestid: "farm-back-btn",
      backText: "Назад",
      backFn: function () { App.showScreen("menu"); },
      coinsTestid: "farm-coins"
    }));

    var stage = make("div", { cls: "farm-screen" });
    var scene = make("div", { cls: "farm-scene", testid: "farm-scene" });
    var wrap = make("div", { cls: "farm-canvas-wrap" });
    var canvas = make("canvas", {
      cls: "farm-canvas",
      testid: "farm-canvas",
      attrs: { width: "960", height: "640", "aria-label": "Карта фермы" }
    });
    wrap.appendChild(canvas);
    scene.appendChild(wrap);
    // подарок — компактная плашка поверх карты, высоту не занимает и сама скрывается через 4,2 с
    if (App._pendingGift > 0) {
      var g = App._pendingGift;
      App._pendingGift = 0;
      var giftNode = make("div", {
        cls: "app-gift app-gift-float",
        testid: "farm-daily-gift",
        attrs: { role: "status", title: "Подарок за сегодня: +" + g + " " + coinWord(g) },
        text: "Подарок: +" + g
      });
      scene.appendChild(giftNode);
      if (App._giftTimer) { try { clearTimeout(App._giftTimer); } catch (eGT) {} }
      App._giftTimer = setTimeout(function () {
        App._giftTimer = null;
        if (!giftNode.parentNode) return;
        giftNode.classList.add("app-gift-hide");
        App._giftRemoveTimer = setTimeout(function () {
          App._giftRemoveTimer = null;
          if (giftNode.parentNode) giftNode.parentNode.removeChild(giftNode);
        }, 650);
      }, 4200);
    }
    stage.appendChild(scene);

    var actions = make("div", { cls: "app-farm-actions" });
    actions.appendChild(make("button", {
      cls: "farm-btn farm-btn--done", testid: "farm-pen-btn", text: "Загон", attrs: { type: "button" },
      on: { click: function () { App.showScreen("pen"); } }
    }));
    actions.appendChild(make("button", {
      cls: "farm-btn", testid: "farm-sections-btn", text: "Задания", attrs: { type: "button" },
      on: { click: function () { App.showScreen("sections"); } }
    }));
    actions.appendChild(make("button", {
      cls: "farm-btn", testid: "farm-shop-btn", text: "Магазин", attrs: { type: "button" },
      on: { click: function () { App.showScreen("shop", { from: "farm" }); } }
    }));
    actions.appendChild(make("button", {
      cls: "farm-btn", testid: "farm-album-btn", text: "Альбом", attrs: { type: "button" },
      on: { click: function () { App.showScreen("album"); } }
    }));
    stage.appendChild(actions);
    screen.appendChild(stage);
    root.appendChild(screen);

    var view = null;
    try {
      if (F.Farm && typeof F.Farm.createView === "function") {
        view = F.Farm.createView({
          canvas: canvas,
          state: state,
          assets: window.FERMA_ASSETS || {},
          onStateChange: function () { updateCoins(); },
          onZoneOpen: function (zoneId) {
            if (zoneId === "pen") App.showScreen("pen");
            else App.showScreen("zone", { zoneId: zoneId });
          }
        });
        App._view = view;
        App._current.view = view;
      }
    } catch (err) {
      stage.appendChild(make("p", { cls: "app-error", text: "Не удалось показать карту фермы. Обнови страницу." }));
    }

    if (view) {
      // обработчик вида на pointerup зарегистрирован раньше, поэтому mode уже "pen"
      canvas.addEventListener("pointerup", function () {
        if (!App._view || App._view !== view) return;
        try {
          var dbg = view.getDebugState();
          if (dbg && dbg.mode === "pen") App.showScreen("pen");
        } catch (e) {}
      });
    }

    if (App._prevScreen === "menu" && hasSavedProgress(state) && F.Content && typeof F.Content.getLine === "function") {
      var rcycle = SITUATION_CYCLES.return;
      var ret = pickLine(rcycle[(App._returnCycle || 0) % rcycle.length]);
      App._returnCycle = (App._returnCycle || 0) + 1;
      if (ret && ret.text) {
        toast("Герасим: " + ret.text);
        playSituationAudio(ret.situation || rcycle[(App._returnCycle - 1) % rcycle.length]);
      }
    }
  };

  // ============================================================
  // Экран: загон
  // ============================================================

  App.renderPen = function (root, params) {
    params = params || {};
    var state = App._state;
    var screen = make("main", { cls: "app-screen app-pen", testid: "screen-pen" });
    screen.appendChild(topbar({
      title: "Загон · " + zoneLevelText(state, "pen"),
      titleTestid: "pen-level",
      backTestid: "pen-back-btn",
      backText: "Назад",
      backFn: function () { App.showScreen("farm"); },
      coinsTestid: "pen-coins"
    }));

    var stage = make("div", { cls: "farm-screen" });
    var scene = make("div", { cls: "farm-scene", testid: "pen-scene" });
    var wrap = make("div", { cls: "farm-canvas-wrap" });
    var canvas = make("canvas", {
      cls: "farm-canvas",
      testid: "pen-canvas",
      attrs: { width: "900", height: "600", "aria-label": "Загон для скота" }
    });
    wrap.appendChild(canvas);
    scene.appendChild(wrap);
    var hintEl = make("p", { cls: "farm-edit-hint", testid: "pen-edit-hint", text: "Нажми «Расставить», чтобы двигать зверят и предметы." });
    scene.appendChild(hintEl);
    stage.appendChild(scene);

    var editing = false;
    var view = null;

    var editBtn = make("button", {
      cls: "farm-btn farm-btn--done", testid: "pen-edit-btn", text: "Расставить", attrs: { type: "button" },
      on: { click: function () { setEditing(!editing); } }
    });
    var autoBtn = make("button", {
      cls: "farm-btn farm-btn--auto", testid: "pen-auto-btn", text: "Авто", attrs: { type: "button" },
      on: { click: function () { if (!view) return; if (!editing) setEditing(true); try { view.autoArrange(); } catch (e) {} updateOwned(); } }
    });
    var resetBtn = make("button", {
      cls: "farm-btn farm-btn--reset", testid: "pen-reset-btn", text: "Сброс", attrs: { type: "button" },
      on: { click: function () { if (!view) return; try { view.resetEdit(); } catch (e) {} updateOwned(); } }
    });
    var shopBtn = make("button", {
      cls: "farm-btn", testid: "pen-shop-btn", text: "Магазин", attrs: { type: "button" },
      on: { click: function () { App.showScreen("shop", { from: "pen" }); } }
    });
    var feedBtn = make("button", {
      cls: "farm-btn farm-btn--done", testid: "pen-feed-btn", text: "Покормить", attrs: { type: "button" },
      on: {
        click: function () {
          if (!ownedAnimalsInZone(state, "pen").length) { toast("В загоне пока нет питомцев."); return; }
          App.openCare("pen");
        }
      }
    });
    var panel = make("div", { cls: "farm-edit-panel", testid: "pen-edit-panel" }, [editBtn, autoBtn, resetBtn, shopBtn, feedBtn]);
    var ownedBox = make("section", { cls: "app-owned", testid: "pen-owned-panel" });
    stage.appendChild(ownedBox);
    stage.appendChild(panel);
    screen.appendChild(stage);
    root.appendChild(screen);

    function setEditing(on) {
      editing = !!on;
      editBtn.textContent = editing ? "Готово" : "Расставить";
      editBtn.classList.toggle("farm-btn--done", !editing);
      scene.classList.toggle("is-edit", editing);
      hintEl.textContent = editing
        ? "Двигай предметы пальцем или выбери предмет и тапни по месту."
        : "Нажми «Расставить», чтобы двигать зверят и предметы.";
      if (view) {
        try { view.setEdit(editing); } catch (e) {}
      }
      updateOwned();
    }

    function updateOwned() {
      clear(ownedBox);
      ownedBox.appendChild(make("h2", { cls: "app-owned-title", text: "Куплено в загоне" }));
      var items = catalogItems();
      var chips = make("ul", { cls: "farm-item-list app-owned-list" });
      var badges = make("div", { cls: "app-owned-badges" });
      var totalOwned = 0;
      for (var i = 0; i < items.length; i++) {
        var item = items[i];
        if (!item || !item.id) continue;
        if (item.zoneId !== "pen" && !hasPenSprite(item.id)) continue;
        var n = 0;
        try { n = F.Economy.ownedCount(state, item.id); } catch (e) { n = 0; }
        if (n <= 0) continue;
        totalOwned += n;
        if (hasPenSprite(item.id)) {
          for (var k = 1; k <= n; k++) {
            (function (instId, itemDef, number) {
              var label = itemDef.name + (itemDef.limit > 1 ? " №" + number : "");
              var chip = make("button", {
                cls: "farm-item-chip", testid: "pen-chip-" + instId, text: label, attrs: { type: "button" },
                on: {
                  click: function () {
                    if (view && editing) {
                      try { view.select(instId); } catch (e) {}
                      hintEl.textContent = "Предмет выбран. Тапни по месту в загоне или тяни его.";
                    } else {
                      toast("Нажми «Расставить», чтобы двигать: " + itemDef.name);
                    }
                  }
                }
              });
              chips.appendChild(make("li", {}, [chip]));
            })(item.id + "#" + k, item, k);
          }
        } else {
          var upIcon = "";
          try { if (F.Farm && typeof F.Farm.iconForUpgrade === "function") upIcon = F.Farm.iconForUpgrade(item.id, item.zoneId); } catch (eIcon) {}
          badges.appendChild(make("span", {
            cls: "app-badge app-badge-" + (item.kind || "upgrade"),
            testid: "pen-badge-" + item.id,
            text: (upIcon ? upIcon + " " : "") + item.name + " ×" + n
          }));
        }
      }
      if (!totalOwned) {
        ownedBox.appendChild(make("p", { cls: "app-owned-note", text: "В загоне пока пусто. Загляни в магазин за покупками!" }));
      } else {
        ownedBox.appendChild(chips);
        if (badges.childNodes.length) {
          ownedBox.appendChild(make("p", { cls: "app-owned-note", text: "Куплено, на карте появятся позже:" }));
          ownedBox.appendChild(badges);
        }
      }
    }

    try {
      if (F.Farm && typeof F.Farm.createView === "function") {
        view = F.Farm.createView({
          canvas: canvas,
          state: state,
          assets: window.FERMA_ASSETS || {},
          onStateChange: function () { updateCoins(); updateOwned(); },
          onTeaseEat: teaseEat,
          onTeaseChew: careChewSound
        });
        App._view = view;
        App._current.view = view;
        view.enterPen();
        try {
          var teaseShelf = bindTeaseShelf(scene, canvas, view, "pen");
          if (teaseShelf) stage.insertBefore(teaseShelf, ownedBox);
        } catch (eTease) {}
        if (params.edit) setEditing(true);
        else updateOwned();
      } else {
        updateOwned();
      }
    } catch (err) {
      stage.appendChild(make("p", { cls: "app-error", text: "Не удалось показать загон. Обнови страницу." }));
      updateOwned();
    }
  };

  // ============================================================
  // Экран: зона фермы (M3, все 13 зон)
  // ============================================================

  App.renderZone = function (root, params) {
    params = params || {};
    var state = App._state;
    var zoneId = params.zoneId || params.zone || "home";
    if (zoneId === "pen") { App.showScreen("pen", params); return; }
    var zone = null;
    try { if (F.Farm && typeof F.Farm.getZone === "function") zone = F.Farm.getZone(zoneId); } catch (e0) {}
    if (!zone) {
      toast("Зона не найдена");
      App.showScreen("farm");
      return;
    }
    var unlocked = Array.isArray(state.unlockedZones) && state.unlockedZones.indexOf(zoneId) >= 0;
    if (!unlocked) {
      toast("Зона «" + zone.name + "» ещё закрыта");
      App.showScreen("farm");
      return;
    }
    var levelText = zoneLevelText(state, zoneId);
    var screen = make("main", { cls: "app-screen app-zone", testid: "screen-zone", attrs: { "data-zone-id": zoneId } });
    screen.appendChild(topbar({
      title: "Зона фермы",
      titleTestid: "zone-top-title",
      backTestid: "zone-top-back",
      backText: "Назад",
      backFn: function () { App.showScreen("farm"); },
      coinsTestid: "zone-coins"
    }));

    var header = make("section", { cls: "app-zone-head", testid: "zone-header" });
    header.appendChild(make("h2", { cls: "farm-zone-title", testid: "zone-name", text: (zone.emoji ? zone.emoji + " " : "") + zone.name }));
    header.appendChild(make("div", { cls: "farm-zone-level", testid: "zone-level", text: levelText }));
    if (zone.subtitle) header.appendChild(make("p", { cls: "app-zone-sub", text: zone.subtitle }));

    var stage = make("div", { cls: "farm-screen app-zone-stage" });
    var scene = make("div", { cls: "farm-scene", testid: "zone-scene" });
    var wrap = make("div", { cls: "farm-canvas-wrap" });
    var canvas = make("canvas", {
      cls: "farm-canvas",
      testid: "zone-canvas",
      attrs: { width: "900", height: "600", "aria-label": zone.name }
    });
    wrap.appendChild(canvas);
    scene.appendChild(wrap);
    stage.appendChild(header);
    stage.appendChild(scene);
    var chipsRow = make("div", { cls: "app-zone-chips" });
    stage.appendChild(chipsRow);

    var ownedAnimalList = ownedAnimalsInZone(state, zoneId);
    var animalsBox = make("div", { cls: "app-zone-animals", testid: "zone-animals" });
    if (ownedAnimalList.length) {
      for (var ai = 0; ai < ownedAnimalList.length; ai++) {
        var a = ownedAnimalList[ai];
        var desc = "";
        try { desc = F.Care.describe(state, a.id); } catch (eD) { desc = ""; }
        var cnt = 0;
        try { cnt = F.Economy.ownedCount(state, a.id); } catch (eC) { cnt = 1; }
        var badgeChildren = [];
        var aDef = null;
        try { aDef = F.Content && typeof F.Content.getCatalogById === "function" ? F.Content.getCatalogById(a.id) : null; } catch (eAd) { aDef = null; }
        var aKeyState = animalSpriteKeyForState(aDef || { id: a.id, kind: "animal", sprite: null }, state);
        var aSprite = spriteAsset(aKeyState);
        if (aSprite) {
          var badgeAsc = 1;
          try { badgeAsc = F.Farm && typeof F.Farm.animalDisplayScale === "function" ? F.Farm.animalDisplayScale(a.id) : 1; } catch (eBasc) { badgeAsc = 1; }
          badgeChildren.push(make("img", {
            cls: "farm-zone-badge-sprite",
            attrs: { src: aSprite, alt: "", "aria-hidden": "true", "data-sprite": aKeyState || "", "data-stage": animalGrowthStage(a.id, state), style: "--asc:" + String(badgeAsc) }
          }));
        }
        badgeChildren.push(make("span", {
          cls: "farm-zone-badge-text",
          text: a.name + (cnt > 1 ? " ×" + cnt : "") + (desc ? " · " + desc : "")
        }));
        animalsBox.appendChild(make("span", {
          cls: "farm-zone-badge farm-zone-badge--animal",
          testid: "zone-animal-" + a.id,
          attrs: { "data-animal-id": a.id, "data-stage": animalGrowthStage(a.id, state) }
        }, badgeChildren));
      }
    } else {
      animalsBox.appendChild(make("p", { cls: "farm-zone-empty", testid: "zone-empty", text: "В этой зоне пока нет животных." }));
    }
    chipsRow.appendChild(animalsBox);

    var upgradesBox = make("div", { cls: "app-zone-upgrades", testid: "zone-upgrades" });
    var items = catalogItems();
    var upCount = 0;
    for (var ui = 0; ui < items.length; ui++) {
      var it = items[ui];
      if (!it || it.zoneId !== zoneId || it.kind !== "upgrade") continue;
      var un = 0;
      try { un = F.Economy.ownedCount(state, it.id); } catch (eU) { un = 0; }
      if (un <= 0) continue;
      upCount++;
      var upGlyph = itemIconGlyph(it);
      var upKids = [];
      if (upGlyph) upKids.push(make("span", { cls: "farm-zone-badge-icon", attrs: { "aria-hidden": "true" }, text: upGlyph }));
      upKids.push(make("span", { cls: "farm-zone-badge-text", text: it.name + (un > 1 ? " ×" + un : "") }));
      upgradesBox.appendChild(make("span", {
        cls: "farm-zone-badge farm-zone-badge--upgrade",
        testid: "zone-upgrade-" + it.id,
        attrs: { "data-upgrade-id": it.id, "data-icon": upGlyph || "" }
      }, upKids));
    }
    if (!upCount) {
      upgradesBox.appendChild(make("p", { cls: "farm-zone-empty", testid: "zone-upgrades-empty", text: "Улучшений в этой зоне пока нет." }));
    }
    chipsRow.appendChild(upgradesBox);

    var actions = make("div", { cls: "farm-zone-actions app-zone-actions", testid: "zone-actions" });
    if (ownedAnimalList.length) {
      actions.appendChild(make("button", {
        cls: "farm-btn farm-btn--done", testid: "zone-feed-btn", text: "Покормить", attrs: { type: "button" },
        on: { click: function () { App.openCare(zoneId); } }
      }));
    }
    actions.appendChild(make("button", {
      cls: "farm-btn", testid: "zone-shop-btn", text: "Магазин", attrs: { type: "button" },
      on: { click: function () { App.showScreen("shop", { from: "zone", zone: zoneId, fromZone: zoneId }); } }
    }));
    actions.appendChild(make("button", {
      cls: "farm-btn", testid: "zone-back-btn", text: "Назад", attrs: { type: "button" },
      on: { click: function () { App.showScreen("farm"); } }
    }));
    stage.appendChild(actions);
    screen.appendChild(stage);
    root.appendChild(screen);

    try {
      if (F.Farm && typeof F.Farm.createView === "function") {
        var view = F.Farm.createView({
          canvas: canvas,
          state: state,
          assets: window.FERMA_ASSETS || {},
          onStateChange: function () { updateCoins(); },
          onTeaseEat: teaseEat,
          onTeaseChew: careChewSound
        });
        App._view = view;
        App._current.view = view;
        view.enterZone(zoneId);
        try {
          var teaseShelfZ = bindTeaseShelf(scene, canvas, view, zoneId);
          if (teaseShelfZ) stage.insertBefore(teaseShelfZ, actions);
        } catch (eTeaseZ) {}
      }
    } catch (err) {
      stage.appendChild(make("p", { cls: "app-error", text: "Не удалось показать зону. Обнови страницу." }));
    }
  };

  // ============================================================
  // Панель «Покормить» и мини-игры (M3, F.Care)
  // ============================================================

  function openCare(zoneId) {
    if (!careReady()) { toast("Уход за животными скоро появится"); return null; }
    var state = App._state;
    if (!state) return null;
    F.Care.ensure(state);
    var animals = ownedAnimalsInZone(state, zoneId);
    if (!animals.length) { toast("В этой зоне пока нет питомцев."); return null; }
    var root = App._root;
    if (!root) return null;
    var old = root.querySelector(".care-overlay");
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var first = animals[0];
    var food = F.Care.foodFor(first.id);
    App._care = {
      zoneId: zoneId,
      animalId: first.id,
      foodSel: food && food.options.length ? food.options[0].id : null,
      mechId: null,
      mini: null,
      lastResult: null,
      pout: false,
      hint: "",
      busy: false,
      eating: null,
      grewActive: null,
      lastFoodSel: null
    };
    App._careSuggestionLater = false;
    var overlay = make("div", { cls: "care-overlay", testid: "care-overlay" });
    overlay.addEventListener("click", function (ev) {
      if (ev && ev.target === overlay) closeCare(false);
    });
    var panel = make("section", {
      cls: "care-panel care-modal",
      testid: "care-panel",
      attrs: { role: "dialog", "aria-label": "Покормить" }
    });
    overlay.appendChild(panel);
    root.appendChild(overlay);
    App._carePanel = panel;
    App._careOverlay = overlay;
    renderCare();
    playVoiceSituation("feeding_1");
    return App._care;
  }

  function careClearEatingTimers(cs) {
    if (!cs || !cs.eating) return;
    var timers = cs.eating.timers || [];
    for (var i = 0; i < timers.length; i++) {
      try { clearTimeout(timers[i]); } catch (e) {}
    }
    cs.eating.timers = [];
  }

  function closeCare(later) {
    var state = App._state;
    if (App._care) { careClearEatingTimers(App._care); careClearMiniTimers(App._care); }
    if (App._careOverlay && App._careOverlay.parentNode) App._careOverlay.parentNode.removeChild(App._careOverlay);
    App._careOverlay = null;
    App._carePanel = null;
    App._care = null;
    if (later) {
      var msg = "Потом покормим — питомцы сыты и просто соскучились.";
      try {
        if (F.Care && typeof F.Care.afterTaskSuggestion === "function" && state) {
          var sug = F.Care.afterTaskSuggestion(state, { taskCount: 3, every: 3, later: true });
          if (sug && sug.message) msg = sug.message;
        }
      } catch (e) {}
      toast(msg);
    }
  }

  function animalShortName(animalId) {
    try {
      var list = F.Care && Array.isArray(F.Care.ANIMALS) ? F.Care.ANIMALS : [];
      for (var i = 0; i < list.length; i++) if (list[i].id === animalId) return list[i].name;
    } catch (e) {}
    return animalId;
  }

  function happyFeedClass(cs) {
    return !!(cs && cs.lastResult && cs.lastResult.ok && !cs.lastResult.duplicate);
  }

  function renderCare() {
    var state = App._state;
    var cs = App._care;
    var panel = App._carePanel;
    if (!state || !cs || !panel || !careReady()) return;
    F.Care.ensure(state);
    var animals = ownedAnimalsInZone(state, cs.zoneId);
    if (!animals.length) { closeCare(false); return; }
    var hasSelected = false;
    for (var fa = 0; fa < animals.length; fa++) if (animals[fa].id === cs.animalId) hasSelected = true;
    if (!hasSelected) cs.animalId = animals[0].id;
    var zone = null;
    try { zone = F.Farm && F.Farm.getZone ? F.Farm.getZone(cs.zoneId) : null; } catch (eZ) {}
    var zoneName = zone ? zone.name : cs.zoneId;
    var rec = F.Care.getAnimal(state, cs.animalId);
    var info = F.Care.milestoneInfo(rec.feedings);
    if (cs.eating) { careClearEatingTimers(cs); cs.eating = null; }
    clear(panel);

    // шапка
    var head = make("div", { cls: "care-head" });
    var titleWrap = make("div", { cls: "care-title-wrap" });
    titleWrap.appendChild(make("h2", { cls: "care-title", testid: "care-title", text: "Покормить" }));
    titleWrap.appendChild(make("p", {
      cls: "care-subtitle",
      testid: "care-subtitle",
      text: "Зона «" + zoneName + "» · " + lineText("feeding_1", "Покормим наших — и они спасибо скажут.")
    }));
    head.appendChild(titleWrap);
    head.appendChild(make("button", {
      cls: "care-btn care-btn--later care-btn--small",
      testid: "care-close",
      text: "Позже",
      attrs: { type: "button" },
      on: { click: function () { closeCare(true); } }
    }));
    panel.appendChild(head);

    // M11-C В7/В8: сцена питомца — текущая стадия (детёныш/взрослый), еда у морды, жевание, сытый прыжок.
    var petStageRec = rec;
    var petStageState = animalGrowthStage(cs.animalId, state);
    var petStageVal = animalStageValue(cs.animalId, state);
    var petStageKey = animalSpriteKeyForState({ id: cs.animalId, kind: "animal", sprite: null }, state);
    var petStageImgSrc = spriteAsset(petStageKey);
    var petStage = make("div", {
      cls: "care-pet-stage",
      testid: "care-pet-stage",
      attrs: { "data-animal-id": cs.animalId, "data-stage": petStageState, "data-stage-value": String(petStageVal), "data-eating": "false" }
    });
    if (petStageImgSrc) {
      petStage.appendChild(make("img", {
        cls: "care-pet-sprite",
        testid: "care-pet-sprite",
        attrs: { src: petStageImgSrc, alt: "", "data-char": petStageKey || "", "data-stage": petStageState }
      }));
    } else {
      petStage.appendChild(make("div", { cls: "care-pet-sprite care-pet-fallback", attrs: { "aria-hidden": "true" }, text: "🐾" }));
    }
    panel.appendChild(petStage);
    if (cs.grewActive && cs.grewActive.animalId === cs.animalId) {
      panel.appendChild(make("div", {
        cls: "care-grew",
        testid: "care-grew",
        attrs: { "data-animal-id": cs.animalId, "data-grew": "true" }
      }, [
        make("span", { cls: "care-grow-stars", attrs: { "aria-hidden": "true" }, text: "✨" }),
        make("span", { cls: "care-grow-text", text: cs.grewActive.text })
      ]));
    }

    // список животных зоны
    var listBox = make("div", { cls: "care-animal-list", testid: "care-animals" });
    for (var ai = 0; ai < animals.length; ai++) {
      (function (a) {
        var aRec = F.Care.getAnimal(state, a.id);
        var aInfo = F.Care.milestoneInfo(aRec.feedings);
        var selected = a.id === cs.animalId;
        var card = make("article", {
          cls: "care-animal-card" + (selected ? " is-selected" : ""),
          testid: "care-animal-" + a.id,
          attrs: { "data-animal-id": a.id, "data-selected": selected ? "true" : "false" }
        });
        var row = make("div", { cls: "care-animal-row" });
        row.appendChild(make("h3", { cls: "care-animal-name", text: a.name }));
        row.appendChild(make("span", {
          cls: "care-stage" + (aRec.stage === 1 ? " care-stage--teen" : (aRec.stage === 2 ? " care-stage--adult" : "")),
          testid: "care-stage-" + a.id,
          text: F.Care.stageName(aRec.stage)
        }));
        if (aRec.accessory) {
          row.appendChild(make("span", {
            cls: "care-accessory",
            testid: "care-accessory-" + a.id,
            text: "Аксессуар: " + animalUpgradeName(aRec.accessory)
          }));
        }
        card.appendChild(row);
        card.appendChild(make("div", {
          cls: "care-animal-desc",
          testid: "care-desc-" + a.id,
          text: F.Care.describe(state, a.id)
        }));
        var prog = make("div", { cls: "care-progress" });
        var dots = make("span", { cls: "care-dots", testid: "care-dots-" + a.id });
        var doneDots = 3 - Math.max(0, Math.min(3, aInfo.remaining));
        for (var d = 0; d < 3; d++) dots.appendChild(make("span", { cls: "care-dot" + (d < doneDots ? " is-done" : "") }));
        prog.appendChild(dots);
        prog.appendChild(make("span", { cls: "care-progress-text", testid: "care-progress-" + a.id, text: aInfo.text }));
        card.appendChild(prog);

        var chips = make("div", { cls: "care-cards-row" });
        var cardCount = Math.max(3, aRec.cards);
        for (var ci = 1; ci <= cardCount; ci++) {
          var justNow = cs.lastResult && cs.lastResult.milestone && a.id === cs.animalId && ci === cs.lastResult.cards;
          chips.appendChild(make("span", {
            cls: "care-card-chip" + (aRec.cards >= ci ? " is-unlocked" : "") + (justNow ? " is-just" : ""),
            testid: "care-card-" + a.id + "-" + ci,
            text: "Карточка " + ci
          }));
        }
        var trickList = [
          { id: "trick_bell", name: "Колокольчик-трюк", need: 1 },
          { id: "trick_bow", name: "Бантик-трюк", need: 2 }
        ];
        for (var ti = 0; ti < trickList.length; ti++) {
          var tr = trickList[ti];
          chips.appendChild(make("span", {
            cls: "care-trick-badge" + (aRec.cards >= tr.need ? "" : " is-locked"),
            testid: "care-trick-" + a.id + "-" + tr.id,
            text: aRec.cards >= tr.need ? "Трюк: " + tr.name : "Трюк: " + tr.name + " (скоро)"
          }));
        }
        card.appendChild(chips);
        card.addEventListener("click", function () {
          if (cs.animalId === a.id) return;
          cs.animalId = a.id;
          var food = F.Care.foodFor(a.id);
          cs.foodSel = food && food.options.length ? food.options[0].id : null;
          cs.mechId = null;
          cs.mini = null;
          cs.lastResult = null;
          cs.pout = false;
          cs.hint = "";
          renderCare();
        });
        listBox.appendChild(card);
      })(animals[ai]);
    }
    panel.appendChild(listBox);

    // итог последнего кормления / награда
    var last = cs.lastResult;
    if (last && last.ok && !last.duplicate) {
      panel.appendChild(make("p", { cls: "care-thanks", testid: "care-thanks", text: last.message }));
      var treatName = animalHasTreat(state);
      if (treatName) {
        panel.appendChild(make("p", {
          cls: "care-thanks care-treat-note",
          testid: "care-treat-note",
          text: "Питомец особенно рад: " + treatName + "!"
        }));
      }
      var hearts = make("div", { cls: "care-hearts", testid: "care-hearts" });
      for (var h = 0; h < 3; h++) {
        (function () {
          var heart = make("button", { cls: "care-heart", text: "♥", attrs: { type: "button", "aria-label": "Сердечко" } });
          heart.addEventListener("click", function () { heart.classList.add("is-caught"); });
          hearts.appendChild(heart);
        })();
      }
      panel.appendChild(hearts);
      if (last.milestone) {
        var reward = make("div", { cls: "care-reward", testid: "care-reward" });
        var joySrc = spriteAsset("ui/gerasim_joy");
        if (joySrc) {
          reward.appendChild(make("img", { cls: "care-reward-portrait", attrs: { src: joySrc, alt: "Герасим радуется" } }));
        }
        reward.appendChild(make("p", { cls: "care-reward-title", testid: "care-reward-title", text: "Новая карточка в альбоме!" }));
        var rb = make("div", { cls: "care-reward-badges" });
        rb.appendChild(make("span", { cls: "care-card-chip is-unlocked", testid: "care-reward-card", text: "Карточка " + last.cards }));
        if (last.trickName) rb.appendChild(make("span", { cls: "care-trick-badge", testid: "care-reward-trick", text: "Трюк: " + last.trickName }));
        if (last.accessoryUnlocked) {
          rb.appendChild(make("span", {
            cls: "care-accessory",
            testid: "care-reward-accessory",
            text: "Аксессуар: " + animalUpgradeName(last.accessoryUnlocked)
          }));
        }
        reward.appendChild(rb);
        panel.appendChild(reward);
      }
    }

    if (cs.mechId) {
      renderCareMini(panel, cs, state);
      var miniActions = make("div", { cls: "care-actions", testid: "care-actions" });
      miniActions.appendChild(make("button", {
        cls: "care-btn care-btn--later",
        testid: "care-later",
        text: "Позже",
        attrs: { type: "button" },
        on: { click: function () { closeCare(true); } }
      }));
      panel.appendChild(miniActions);
      return;
    }

    // быстрое кормление (tap_feed)
    var feedBox = make("div", { cls: "care-feed-block", testid: "care-feed-block" });
    var food = F.Care.foodFor(cs.animalId);
    var foodRow = make("div", { cls: "care-food-row", testid: "care-food-row" });
    for (var fi = 0; fi < food.options.length; fi++) {
      (function (opt, idx) {
        var selected = cs.foodSel === opt.id;
        foodRow.appendChild(make("button", {
          cls: "care-food-option" + (selected ? " is-selected" : ""),
          testid: "care-food-" + opt.id,
          text: opt.label,
          attrs: { type: "button", "aria-pressed": selected ? "true" : "false" },
          on: {
            click: function () {
              cs.foodSel = opt.id;
              cs.pout = idx !== 0;
              if (idx !== 0) {
                cs.hint = CARE_POUT_HINT;
                carePoutSound();
              } else {
                cs.hint = "";
              }
              renderCare();
            }
          }
        }));
      })(food.options[fi], fi);
    }
    feedBox.appendChild(foodRow);
    if (cs.hint) {
      feedBox.appendChild(make("p", { cls: "care-mini-hint", testid: "care-hint", text: cs.hint }));
    }
    var targetRow = make("div", { cls: "care-mini-controls" });
    var happy = last && last.ok && !last.duplicate;
    var targetBtn = make("button", {
      cls: "care-animal-target" + (happy ? " is-happy" : "") + (cs.pout ? " is-pout" : ""),
      testid: "care-animal-target",
      text: (happy ? "Спасибо! " : "") + animalShortName(cs.animalId),
      attrs: { type: "button" },
      on: {
        click: function () {
          if (cs.pout) {
            cs.hint = CARE_POUT_HINT;
            carePoutSound();
            renderCare();
            return;
          }
          doCareFeed(cs.animalId, "tap_feed");
        }
      }
    });
    targetRow.appendChild(targetBtn);
    targetRow.appendChild(make("button", {
      cls: "care-btn care-btn--primary",
      testid: "care-feed-quick",
      text: "Покормить",
      attrs: { type: "button" },
      on: {
        click: function () {
          if (cs.pout) {
            cs.hint = CARE_POUT_HINT;
            carePoutSound();
            renderCare();
            return;
          }
          doCareFeed(cs.animalId, "tap_feed");
        }
      }
    }));
    feedBox.appendChild(targetRow);
    panel.appendChild(feedBox);

    // остальные механики ухода для этой зоны и животного
    var grid = make("div", { cls: "care-mech-grid", testid: "care-mech-grid" });
    var mechanics = F.Care.CATALOG.filter(function (m) {
      if (!m || m.id === "tap_feed") return false;
      if (m.kind === "state" || m.kind === "reaction") return false;
      if (Array.isArray(m.zones) && m.zones.indexOf(cs.zoneId) === -1) return false;
      if (Array.isArray(m.animals) && m.animals.indexOf(cs.animalId) === -1) return false;
      return true;
    });
    for (var mi = 0; mi < mechanics.length; mi++) {
      (function (m) {
        grid.appendChild(make("button", {
          cls: "care-mech-card care-mech-card--" + m.kind,
          testid: "care-mech-" + m.id,
          attrs: { type: "button", "data-mech-id": m.id },
          on: { click: function () { startCareMechanic(m); } }
        }, [
          (function () {
            var mk = MECH_SPRITES[m.id];
            if (mk && spriteAsset(mk)) return miniSprite(mk, "care-mech-icon care-mech-icon-img", "care-mech-icon-" + m.id);
            return make("span", { cls: "care-mech-icon", attrs: { "aria-hidden": "true" }, text: MECH_ICONS[m.id] || "•" });
          })(),
          make("span", { cls: "care-mech-title", text: m.name }),
          make("span", { cls: "care-mech-desc", text: m.desc }),
          make("span", { cls: "care-mech-badge", text: MECH_BADGES[m.id] || (m.minigame ? "мини-игра" : "шаги") })
        ]));
      })(mechanics[mi]);
    }
    panel.appendChild(grid);

    // справка: все 12 механик
    var det = make("details", { cls: "care-all-mechanics", testid: "care-all-mechanics" });
    det.appendChild(make("summary", { cls: "care-all-summary", text: "Все механики ухода (" + F.Care.CATALOG.length + ")" }));
    var allList = make("ul", { cls: "care-all-list", testid: "care-all-list" });
    for (var li = 0; li < F.Care.CATALOG.length; li++) {
      var lm = F.Care.CATALOG[li];
      allList.appendChild(make("li", { text: lm.name + " — " + lm.desc }));
    }
    det.appendChild(allList);
    panel.appendChild(det);

    var actions = make("div", { cls: "care-actions", testid: "care-actions" });
    actions.appendChild(make("button", {
      cls: "care-btn care-btn--later",
      testid: "care-later",
      text: "Позже",
      attrs: { type: "button" },
      on: { click: function () { closeCare(true); } }
    }));
    panel.appendChild(actions);
  }

  function startCareMechanic(m) {
    var cs = App._care;
    var state = App._state;
    if (!cs || !m || !state) return;
    cs.mechId = m.id;
    cs.pout = false;
    cs.hint = "";
    var rec = F.Care.getAnimal(state, cs.animalId);
    if (cs.miniTimers) careClearMiniTimers(cs);
    if (m.id === "mini_pour_grain") {
      cs.mini = { type: "grain", taps: 0, target: 5 + (rec.feedings % 4), eating: false, sweep: false };
    } else if (m.id === "mini_fetch_water") {
      cs.mini = { type: "water", filled: 0, target: 1 + (rec.feedings % 3), eating: false, rolling: false };
    } else if (m.id === "mini_pull_carrot") {
      cs.mini = { type: "carrot", pulled: 0, target: 2 + (rec.feedings % 3), eating: false };
    } else {
      cs.mini = { type: "step", step: 0, sack: null, eating: false, rolling: false, steps: Array.isArray(m.steps) && m.steps.length ? m.steps.slice() : ["Раз", "Два", "Готово"] };
    }
    renderCare();
  }

  // M11-C В10: живые мини-игры ухода — спрайты вместо эмодзи, анимации переноски/насыпания.
  var MINI_SACK_LABELS = ["Зерно", "Овощи", "Сено"];

  var MECH_SPRITES = {
    tap_feed: "item/apple",
    bring_feed: "prop/sack",
    pour_water: "prop/bucket",
    harvest: "item/carrot",
    portion_trough: "pen/feeder",
    mini_pour_grain: "item/grain",
    mini_fetch_water: "prop/bucket",
    mini_pull_carrot: "item/carrot"
  };

  function careClearMiniTimers(cs) {
    if (!cs || !cs.miniTimers) return;
    for (var i = 0; i < cs.miniTimers.length; i++) {
      try { clearTimeout(cs.miniTimers[i]); } catch (e) {}
    }
    cs.miniTimers = [];
  }

  function miniSprite(key, cls, testid, extraAttrs) {
    var src = spriteAsset(key);
    var attrs = { "data-sprite": key };
    if (extraAttrs) {
      for (var k in extraAttrs) {
        if (Object.prototype.hasOwnProperty.call(extraAttrs, k)) attrs[k] = extraAttrs[k];
      }
    }
    if (!src) return make("div", { cls: cls + " mini-prop-fallback", testid: testid || null, attrs: { "aria-hidden": "true" } });
    attrs.src = src;
    attrs.alt = "";
    attrs["aria-hidden"] = "true";
    return make("img", { cls: cls, testid: testid || null, attrs: attrs });
  }

  // Животное в сцене мини-игры: спрайт текущей стадии (В8), следит за едой, в конце жуёт (В7).
  function miniAnimalNode(cs, state) {
    var stageName = animalGrowthStage(cs.animalId, state);
    var key = animalSpriteKeyForState({ id: cs.animalId, kind: "animal", sprite: null }, state);
    var eating = !!(cs.mini && cs.mini.eating);
    var kids = [];
    kids.push(miniSprite(key, "mini-animal-img" + (eating ? " is-chewing" : ""), "mini-animal-img", { "data-stage": stageName }));
    if (eating) {
      var foodKey = careFoodSpriteKey(cs.lastFoodSel || cs.foodSel);
      kids.push(miniSprite(foodKey, "mini-animal-food", "mini-animal-food", { "data-food": foodKey }));
    }
    return make("div", {
      cls: "mini-animal" + (eating ? " is-eating" : " is-watching"),
      testid: "mini-animal",
      attrs: { "data-stage": stageName, "data-animal-id": cs.animalId, "aria-hidden": "true" }
    }, kids);
  }

  // Финал мини-игры: питомец жуёт прямо в сцене, затем кормление засчитывается.
  // reduced motion — без паузы: сразу кормление.
  // M11-C В11: «не тот корм» в уходе — реплика wrong_* из банка (ротация wrong_1→2→3)
  // + фыркающий принюхивающийся Пират (sniff). Два sniff подряд не делаем: клипы 2,3–2,8 с,
  // второй на 200 мс оборвал бы первый; «фыр-фыр» получается ротацией sniff_1/sniff_2 по повторам.
  var CARE_POUT_HINT = "Ой, не тот корм! Питомец фыркает — выбери любимое угощение.";

  function carePoutSound() {
    var cyc = SITUATION_CYCLES.wrong;
    App._carePoutCycle = (App._carePoutCycle || 0) + 1;
    playVoiceSituation(cyc[(App._carePoutCycle - 1) % cyc.length]);
    playDogCategory("sniff");
  }

  // M11-C В11: жевание в мини-играх и «дразнилке» — чавканье eat_1 из dog-банка.
  function careChewSound() {
    playDogCategory("eat");
  }

  function miniComplete(cs, mechId, flags) {
    if (!cs || !cs.mini) return;
    var state = App._state;
    var reduced = !!(state && state.settings && state.settings.reducedMotion);
    if (reduced) { doCareFeed(cs.animalId, mechId); return; }
    cs.mini.eating = true;
    careChewSound();
    if (flags && flags.rolling) cs.mini.rolling = true;
    renderCare();
    var t = setTimeout(function () {
      var cs2 = App._care;
      if (!cs2 || !cs2.mini || !cs2.mini.eating) return;
      cs2.mini.eating = false;
      doCareFeed(cs2.animalId, mechId);
    }, 1400);
    if (!cs.miniTimers) cs.miniTimers = [];
    cs.miniTimers.push(t);
  }

  function renderCareMini(panel, cs, state) {
    var m = F.Care.getMechanic(cs.mechId);
    var mini = cs.mini;
    if (!m || !mini) { cs.mechId = null; cs.mini = null; renderCare(); return; }
    var kind = mini.type === "step" ? "tap" : mini.type;
    var box = make("div", { cls: "care-mini care-mini--" + kind, testid: "care-mini", attrs: { "data-mech": m.id, "data-phase": mini.eating ? "eat" : "play" } });
    var head = make("div", { cls: "care-mini-head" });
    head.appendChild(make("h3", { cls: "care-mini-title", text: m.name }));
    head.appendChild(make("button", {
      cls: "care-btn care-btn--small",
      testid: "care-mini-cancel",
      text: "К списку",
      attrs: { type: "button" },
      on: { click: function () { careClearMiniTimers(cs); cs.mechId = null; cs.mini = null; renderCare(); } }
    }));
    box.appendChild(head);
    var hintText = "";
    var stage = make("div", { cls: "care-mini-stage care-mini-scene", testid: "care-mini-scene" });
    var controls = make("div", { cls: "care-mini-controls" });

    if (mini.type === "grain") {
      var level = mini.target;
      var taps = mini.taps;
      var grade = F.Care.miniPourGrainGrade(level, taps);
      hintText = grade.message;
      stage.appendChild(miniSprite("pen/feeder", "mini-trough", "mini-trough"));
      var pile = make("div", { cls: "mini-grain-pile", testid: "care-grain-pile" });
      var shown = Math.min(taps, level + 2);
      for (var g = 0; g < shown; g++) {
        var over = g >= level;
        var fly = !over && g === taps - 1 && !mini.eating && !mini.sweep;
        var cls = "mini-grain" + (over ? " is-spilled" : "") + (fly ? " is-flying" : "");
        pile.appendChild(miniSprite("item/grain", cls, "mini-grain-" + g, { style: "--gi:" + g }));
      }
      stage.appendChild(pile);
      stage.appendChild(miniSprite("prop/scoop", "mini-scoop" + (mini.sweep ? " is-sweeping" : ""), "mini-scoop"));
      stage.appendChild(miniAnimalNode(cs, state));
      controls.appendChild(make("button", {
        cls: "care-btn care-btn--primary",
        testid: "care-grain-tap",
        text: "Насыпать",
        attrs: { type: "button" },
        on: {
          click: function () {
            if (mini.eating) return;
            mini.sweep = false;
            mini.taps++;
            renderCare();
          }
        }
      }));
      if (taps > level) {
        controls.appendChild(make("button", {
          cls: "care-btn care-btn--primary",
          testid: "care-grain-remove",
          text: "Убрать лишку",
          attrs: { type: "button" },
          on: {
            click: function () {
              if (mini.eating) return;
              mini.taps = level;
              mini.sweep = true;
              renderCare();
            }
          }
        }));
      } else if (taps === level) {
        controls.appendChild(make("button", {
          cls: "care-btn care-btn--primary",
          testid: "care-grain-done",
          text: "В кормушку",
          attrs: { type: "button" },
          on: {
            click: function () {
              if (mini.taps !== level || mini.eating) return;
              miniComplete(cs, "mini_pour_grain");
            }
          }
        }));
      }
    } else if (mini.type === "water") {
      var wres = F.Care.miniFetchWater(mini.filled, mini.target);
      hintText = wres.message;
      var bw = make("div", { cls: "mini-bucket-wrap" + (mini.rolling ? " is-rolling" : ""), testid: "mini-bucket-wrap" });
      bw.appendChild(miniSprite("prop/bucket", "mini-bucket", "mini-bucket"));
      var lvl = Math.max(0, Math.min(1, mini.filled / Math.max(1, mini.target)));
      bw.appendChild(make("span", { cls: "mini-bucket-water", attrs: { style: "height:" + Math.round(lvl * 70) + "%", "data-level": String(mini.filled) } }));
      stage.appendChild(bw);
      stage.appendChild(miniSprite("pen/drinker", "mini-drinker", "mini-drinker"));
      stage.appendChild(miniAnimalNode(cs, state));
      controls.appendChild(make("button", {
        cls: "care-btn care-btn--primary",
        testid: "care-water-tap",
        text: mini.rolling ? "Несём к поилке…" : "Налить воду",
        attrs: { type: "button" },
        on: {
          click: function () {
            if (mini.rolling || mini.eating) return;
            mini.filled++;
            if (mini.filled >= mini.target) miniComplete(cs, "mini_fetch_water", { rolling: true });
            else renderCare();
          }
        }
      }));
    } else if (mini.type === "carrot") {
      var cres = F.Care.miniPullCarrot(mini.pulled, mini.target);
      hintText = cres.message;
      var bed = make("div", { cls: "mini-bed", testid: "mini-bed" });
      var rowBox = make("div", { cls: "care-carrot-row" });
      var totalCarrots = Math.max(mini.target, 4);
      for (var c = 0; c < totalCarrots; c++) {
        (function (idx) {
          var pulled = idx < mini.pulled;
          var just = pulled && idx === mini.pulled - 1 && !mini.eating;
          rowBox.appendChild(make("button", {
            cls: "care-carrot" + (pulled ? " is-pulled" : "") + (just ? " is-just" : ""),
            testid: "care-carrot-" + idx,
            attrs: { type: "button", disabled: pulled ? "disabled" : null, "aria-label": "Морковка " + (idx + 1) },
            on: {
              click: function () {
                if (pulled || mini.eating) return;
                mini.pulled++;
                if (mini.pulled >= mini.target) miniComplete(cs, "mini_pull_carrot");
                else renderCare();
              }
            }
          }, [
            miniSprite("item/carrot", "mini-carrot-img", "mini-carrot-img-" + idx)
          ]));
        })(c);
      }
      bed.appendChild(rowBox);
      stage.appendChild(bed);
      var basket = make("div", { cls: "mini-basket-wrap", testid: "care-carrot-basket-wrap" });
      basket.appendChild(miniSprite("prop/basket", "mini-basket", "mini-basket"));
      var inBasket = Math.min(mini.pulled, 6);
      for (var bi = 0; bi < inBasket; bi++) {
        basket.appendChild(miniSprite("item/carrot", "mini-basket-carrot", null, { style: "--bi:" + bi }));
      }
      basket.appendChild(make("span", { cls: "care-basket", testid: "care-carrot-basket", text: "Корзинка: " + mini.pulled + " из " + mini.target }));
      stage.appendChild(basket);
      stage.appendChild(miniAnimalNode(cs, state));
    } else {
      var step = mini.step;
      var steps = mini.steps;
      var stepIdx = Math.min(step, steps.length - 1);
      var isBring = m.id === "bring_feed";
      hintText = steps[stepIdx];
      if (isBring) {
        stage.appendChild(miniSprite("prop/barn", "mini-barn", "mini-barn"));
        if (step === 0 && !mini.eating) {
          var sackRow = make("div", { cls: "mini-sack-row", testid: "mini-sack-row" });
          for (var s = 0; s < MINI_SACK_LABELS.length; s++) {
            (function (idx) {
              sackRow.appendChild(make("button", {
                cls: "mini-sack-btn", testid: "mini-sack-" + idx,
                attrs: { type: "button", "aria-label": "Мешок: " + MINI_SACK_LABELS[idx] }
              }, [
                miniSprite("prop/sack", "mini-sack-img", "mini-sack-img-" + idx),
                make("span", { cls: "mini-sack-name", text: MINI_SACK_LABELS[idx] })
              ]));
            })(s);
          }
          stage.appendChild(sackRow);
          sackRow.addEventListener("click", function (ev) {
            var btn = ev.target && ev.target.closest ? ev.target.closest(".mini-sack-btn") : null;
            if (!btn || mini.step !== 0 || mini.eating) return;
            var sid = Number(btn.getAttribute("data-testid").replace("mini-sack-", ""));
            mini.sack = isFinite(sid) ? sid : 0;
            mini.step = 1;
            renderCare();
          });
        } else {
          stage.appendChild(miniSprite("prop/sack", "mini-sack-img is-carrying" + (step >= 2 ? " is-poured" : ""), "mini-carried-sack"));
        }
        stage.appendChild(miniSprite("pen/feeder", "mini-trough" + (step >= 2 ? " is-filling" : ""), "mini-trough"));
        if (step >= 2 && !mini.eating) {
          var pour = make("div", { cls: "mini-pour", testid: "mini-pour", attrs: { "aria-hidden": "true" } });
          for (var pg = 0; pg < 5; pg++) pour.appendChild(miniSprite("item/grain", "mini-pour-grain", null, { style: "--pg:" + pg }));
          stage.appendChild(pour);
        }
      } else {
        var propKeys = m.id === "pour_water" ? ["prop/bucket", "pen/drinker"] :
          m.id === "harvest" ? ["item/carrot", "prop/basket"] :
          m.id === "portion_trough" ? ["pen/feeder", "item/grain"] : ["prop/sack", "pen/feeder"];
        for (var pk = 0; pk < propKeys.length; pk++) {
          stage.appendChild(miniSprite(propKeys[pk], "mini-step-prop", "mini-step-prop-" + pk));
        }
      }
      stage.appendChild(miniAnimalNode(cs, state));
      stage.appendChild(make("p", { cls: "care-step-info", testid: "care-step-info", text: "Шаг " + (stepIdx + 1) + " из " + steps.length + ": " + steps[stepIdx] }));
      controls.appendChild(make("button", {
        cls: "care-btn care-btn--primary",
        testid: "care-step-tap",
        text: step + 1 >= steps.length ? "Готово — покормить" : "Дальше",
        attrs: { type: "button" },
        on: {
          click: function () {
            if (mini.eating) return;
            if (isBring && mini.step === 0 && mini.sack == null) mini.sack = 0;
            mini.step++;
            if (mini.step >= steps.length) miniComplete(cs, cs.mechId);
            else renderCare();
          }
        }
      }));
    }

    box.appendChild(make("p", { cls: "care-mini-hint", testid: "care-mini-hint", text: hintText }));
    box.appendChild(stage);
    box.appendChild(controls);
    panel.appendChild(box);
  }

  App._debugMiniState = function () {
    var cs = App._care;
    if (!cs || !cs.mini) return null;
    var box = App._carePanel ? App._carePanel.querySelector('[data-testid="care-mini"]') : null;
    var animal = box ? box.querySelector('[data-testid="mini-animal"]') : null;
    return {
      type: cs.mini.type,
      mechId: cs.mechId,
      target: cs.mini.target || 0,
      step: cs.mini.step || 0,
      sack: cs.mini.sack == null ? null : cs.mini.sack,
      taps: cs.mini.taps || 0,
      filled: cs.mini.filled || 0,
      pulled: cs.mini.pulled || 0,
      eating: !!cs.mini.eating,
      rolling: !!cs.mini.rolling,
      sweep: !!cs.mini.sweep,
      animalStage: animal ? animal.getAttribute("data-stage") : null,
      imgs: box ? box.querySelectorAll("img").length : 0,
      phase: box ? box.getAttribute("data-phase") : null
    };
  };

  App._debugFinishMiniEat = function () {
    var cs = App._care;
    if (!cs || !cs.mini) return null;
    careClearMiniTimers(cs);
    var mid = cs.mechId;
    cs.mini.eating = false;
    cs.mini.rolling = false;
    return doCareFeed(cs.animalId, mid);
  };

  function doCareFeed(animalId, mechId) {
    var state = App._state;
    var cs = App._care;
    if (!state || !careReady()) return null;
    if (cs && cs.busy) return null;
    if (cs) cs.busy = true;
    F.Care.ensure(state);
    var now = App._now();
    App._careNonce++;
    var eventId = "feed:" + animalId + ":" + now + ":" + App._careNonce;
    var res = null;
    try { res = F.Care.feed(state, animalId, { now: now, eventId: eventId }); } catch (e) { res = null; }
    if (res && res.ok) {
      try { F.Storage.save(state); } catch (e2) {}
      if (cs) {
        cs.lastResult = res;
        cs.mechId = null;
        cs.mini = null;
        cs.pout = false;
        cs.hint = "";
        cs.lastMech = mechId || null;
      }
      playSound("correct");
      if (res.milestone) {
        var extra = res.message;
        if (res.trickName) extra += " Трюк: «" + res.trickName + "».";
        if (res.accessoryUnlocked) extra += " Аксессуар: «" + animalUpgradeName(res.accessoryUnlocked) + "».";
        showHeroScene({
          situation: "feeding_2",
          portrait: "joy",
          title: "Новая карточка в альбоме!",
          text: lineText("feeding_2", "Смотри, как уплетает! На здоровье!"),
          extra: extra,
          buttonText: "Дальше",
          testid: "hero-scene-milestone"
        });
      } else {
        playSituationAudio("feeding_2");
      }
      if (cs) {
        cs.lastFoodSel = cs.foodSel;
        if (res.grew) {
          var shortName = animalShortPetName(animalId);
          var growText = res.stage === 1 ? shortName + " подросла!" : shortName + " выросла!";
          cs.grewActive = { animalId: animalId, name: shortName, text: growText };
        } else {
          cs.grewActive = null;
        }
      }
    }
    if (cs) cs.busy = false;
    updateCoins();
    renderCare();
    if (cs && res && res.ok) {
      try { startCareEating(cs, res); } catch (eEat) {}
    }
    return res;
  }

  // M11-C В7: анимация «животное ест» — еда у морды, 3 цикла жевания, затем еда исчезает и питомец радуется.
  // В reduced motion — без анимаций: сразу сытое состояние.
  function startCareEating(cs, res) {
    if (!cs || !App._carePanel) return;
    var stage = App._carePanel.querySelector('[data-testid="care-pet-stage"]');
    if (!stage) return;
    var reduced = !!(App._state && App._state.settings && App._state.settings.reducedMotion);
    var foodKey = careFoodSpriteKey(cs.lastFoodSel || cs.foodSel);
    var foodSrc = spriteAsset(foodKey);
    cs.eating = { active: true, animalId: cs.animalId, foodKey: foodKey, phase: "chew", timers: [] };
    if (reduced) {
      cs.eating.phase = "fed";
      cs.eating.active = false;
      try {
        stage.classList.remove("is-eating");
        stage.classList.add("is-fed", "is-happy");
        stage.setAttribute("data-eating", "false");
        stage.setAttribute("data-fed", "true");
      } catch (eR) {}
      return;
    }
    try {
      stage.classList.add("is-eating");
      stage.setAttribute("data-eating", "true");
      if (foodSrc) {
        stage.appendChild(make("img", {
          cls: "care-food-sprite",
          testid: "care-food-sprite",
          attrs: { src: foodSrc, alt: "", "aria-hidden": "true", "data-food": foodKey }
        }));
      }
      var t1 = setTimeout(function () {
        if (!cs.eating) return;
        cs.eating.phase = "fed";
        try {
          stage.classList.remove("is-eating");
          stage.classList.add("is-happy", "is-fed");
          stage.setAttribute("data-eating", "false");
          stage.setAttribute("data-fed", "true");
          var f = stage.querySelector(".care-food-sprite");
          if (f && f.parentNode) f.parentNode.removeChild(f);
        } catch (e1) {}
      }, 1250);
      var t2 = setTimeout(function () {
        if (cs.eating) { cs.eating.active = false; cs.eating.phase = "done"; }
      }, 1800);
      cs.eating.timers = [t1, t2];
    } catch (eS) {}
  }

  App._debugCareEating = function () {
    var cs = App._care;
    var stage = App._carePanel ? App._carePanel.querySelector('[data-testid="care-pet-stage"]') : null;
    return {
      active: !!(cs && cs.eating && cs.eating.active),
      phase: cs && cs.eating ? cs.eating.phase : null,
      food: cs && cs.eating ? cs.eating.foodKey : null,
      stageClass: stage ? String(stage.className || "") : "",
      hasFood: !!(stage && stage.querySelector(".care-food-sprite")),
      eatingAttr: stage ? stage.getAttribute("data-eating") : null,
      fedAttr: stage ? stage.getAttribute("data-fed") : null
    };
  };

  App._debugFinishEating = function () {
    var cs = App._care;
    if (!cs || !cs.eating) return App._debugCareEating();
    careClearEatingTimers(cs);
    cs.eating.phase = "done";
    cs.eating.active = false;
    var stage = App._carePanel ? App._carePanel.querySelector('[data-testid="care-pet-stage"]') : null;
    if (stage) {
      try {
        stage.classList.remove("is-eating");
        stage.classList.add("is-happy", "is-fed");
        stage.setAttribute("data-eating", "false");
        stage.setAttribute("data-fed", "true");
        var f = stage.querySelector(".care-food-sprite");
        if (f && f.parentNode) f.parentNode.removeChild(f);
      } catch (e) {}
    }
    return App._debugCareEating();
  };

  App.openCare = function (zoneId) { return openCare(zoneId); };
  App.closeCare = function (later) { closeCare(!!later); };
  App.renderZoneForTest = function (zoneId) { App.showScreen("zone", { zoneId: zoneId }); };

  // M11-C В9: отладочные хуки «дразнилки»
  App._debugTeaseState = function () {
    var v = App._view;
    return v && typeof v.getTeaseState === "function" ? v.getTeaseState() : null;
  };
  App._debugPlaceTease = function (x, y, itemId, opts) {
    var v = App._view;
    var state = App._state;
    if (!v || typeof v.placeTeaseFood !== "function" || !state) return null;
    var ds = null;
    try { ds = v.getDebugState(); } catch (e) {}
    var zid = ds && ds.zoneId ? ds.zoneId : "pen";
    var o = { itemId: String(itemId), foodKey: "item/" + String(itemId), x: x, y: y };
    if (opts && opts.animalInstanceId) o.animalInstanceId = opts.animalInstanceId;
    else {
      var ids = teaseAnimalIdsForTreat(state, zid, String(itemId));
      if (ids.length) o.animalIds = ids;
    }
    return v.placeTeaseFood(o);
  };
  App._debugStepTease = function (dt) {
    var v = App._view;
    return v && typeof v.stepTease === "function" ? v.stepTease(dt) : null;
  };
  App._debugFinishTease = function () {
    var v = App._view;
    return v && typeof v.finishTease === "function" ? v.finishTease() : null;
  };

  // ============================================================
  // Экран: магазин M2 (104 товара + витрина призов)
  // ============================================================

  App.buyItem = function (itemOrId, now) {
    var state = App._state;
    if (!state) return { ok: false, reason: "unknown" };
    var item = null;
    if (typeof itemOrId === "string") {
      try { item = F.Content.getCatalogById(itemOrId); } catch (e0) { item = null; }
    } else if (itemOrId && typeof itemOrId === "object") {
      item = itemOrId;
    }
    if (!item || typeof item.id !== "string" || !item.id || typeof item.price !== "number") {
      return { ok: false, reason: "unknown" };
    }
    // Закрытую зону/раздел и «Медовые пряники» до раздела «д» купить нельзя —
    // проверка ДО списания (Economy.buy зоны не проверяет).
    if (!isItemAvailable(state, item)) {
      return { ok: false, reason: "unavailable", itemId: item.id };
    }
    var before = 0;
    try { before = F.Economy.ownedCount(state, item.id); } catch (e1) { before = 0; }
    var res;
    try {
      res = F.Economy.buy(state, item, now != null ? now : App._now());
    } catch (e2) {
      res = { ok: false, reason: "unknown" };
    }
    if (!res || !res.ok) return res || { ok: false, reason: "unknown" };
    if (hasPenSprite(item.id)) {
      try { if (F.Farm && F.Farm.Placement) F.Farm.Placement.sync(state); } catch (e3) {}
    }
    try { F.Storage.save(state); } catch (e4) {}
    // M11-C В8 (уточнение): первое животное вида покупается Малышом (stage=0), кормления растят по стадиям care.
    if (item.kind === "animal" && careReady()) {
      try {
        F.Care.ensure(state);
        if (before === 0 || !state.care || !state.care[item.id]) {
          state.care[item.id] = { feedings: 0, stage: 0, cards: 0, accessory: null, lastFedAt: 0 };
        }
      } catch (eBaby) {}
    }
    try { F.Storage.save(state); } catch (e5) {}
    res.firstNewAnimal = item.kind === "animal" && before === 0;
    res.duration = res.firstNewAnimal ? 2400 : 1200;
    return res;
  };

  App.renderShop = function (root, params) {
    params = params || {};
    var state = App._state;
    var from = params.from === "pen" ? "pen" : (params.from === "zone" ? "zone" : "farm");
    var fromZone = params.fromZone || (from === "zone" ? params.zone : null);
    var goBack = function () {
      if (from === "pen") App.showScreen("pen");
      else if (from === "zone" && fromZone) App.showScreen("zone", { zoneId: fromZone });
      else App.showScreen("farm");
    };

    var CATS = [
      { id: "animal", label: "Животные", testid: "shop-cat-animal" },
      { id: "upgrade", label: "Постройки и улучшения", testid: "shop-cat-upgrade" },
      { id: "treat", label: "Лакомства", testid: "shop-cat-treat" },
      { id: "decor", label: "Декор", testid: "shop-cat-decor" },
      { id: "animal_upgrade", label: "Для животных", testid: "shop-cat-animal_upgrade" },
      { id: "prizes", label: "Призы", testid: "shop-cat-prizes" }
    ];

    var category = params.category || "animal";
    var validCat = false;
    for (var ci = 0; ci < CATS.length; ci++) if (CATS[ci].id === category) validCat = true;
    if (!validCat) category = "animal";
    var zoneFilter = params.zone || (from === "pen" ? "pen" : "all");

    var screen = make("main", { cls: "app-screen app-shop", testid: "screen-shop" });
    screen.appendChild(topbar({
      title: "Магазин",
      backTestid: "shop-back-btn",
      backText: "Назад",
      backFn: goBack,
      coinsTestid: "shop-coins"
    }));

    var deliveryBox = make("div", { cls: "app-delivery", testid: "shop-delivery" });
    deliveryBox.hidden = true;
    var msgBox = make("div", { cls: "app-msg", testid: "shop-msg", attrs: { role: "status" } });
    msgBox.hidden = true;
    var tabsBox = make("div", { cls: "shop-tabs", testid: "shop-categories", attrs: { role: "tablist", "aria-label": "Разделы магазина" } });
    var zonesBox = make("div", { cls: "shop-zones", testid: "shop-zones", attrs: { role: "group", "aria-label": "Фильтр по зонам" } });
    var countEl = make("div", { cls: "shop-count", testid: "shop-count" });
    var zoneLevelEl = make("div", { cls: "shop-zone-level", testid: "shop-zone-level" });
    zoneLevelEl.hidden = true;
    var grid = make("div", { cls: "shop-grid", testid: "shop-list" });
    var helper = make("div", { cls: "shop-helper", testid: "shop-helper" });
    var pendingBox = make("div", { cls: "shop-pending", testid: "shop-pending-hint" });
    pendingBox.hidden = true;

    screen.appendChild(deliveryBox);
    screen.appendChild(msgBox);
    screen.appendChild(tabsBox);
    screen.appendChild(zonesBox);
    screen.appendChild(countEl);
    screen.appendChild(zoneLevelEl);
    screen.appendChild(pendingBox);
    screen.appendChild(grid);
    screen.appendChild(helper);
    root.appendChild(screen);

    var allItems = catalogItems();
    var allPrizes = catalogPrizes();
    var buyBusy = false;

    function zoneOptionList(cat) {
      if (cat === "treat") {
        return [{ id: "all", name: "Все" }, { id: "farm", name: "Ферма (лакомства)" }];
      }
      if (cat === "animal_upgrade") {
        return [{ id: "all", name: "Все зоны" }, { id: "farm", name: "Для животных" }];
      }
      var out = [{ id: "all", name: "Все зоны" }];
      var zones = [];
      try {
        var catObj = F.Content && F.Content.catalog;
        if (catObj && Array.isArray(catObj.zones)) zones = catObj.zones;
      } catch (e0) {}
      for (var i = 0; i < zones.length; i++) {
        if (zones[i] && zones[i].id) out.push({ id: zones[i].id, name: zones[i].name || zones[i].id });
      }
      return out;
    }

    function zoneIsOpen(zoneId) {
      if (!zoneId || zoneId === "all" || zoneId === "farm") return true;
      if (Array.isArray(state.unlockedZones) && state.unlockedZones.indexOf(zoneId) >= 0) return true;
      var z = zoneInfo(zoneId);
      return !!(z && z.startsOpen);
    }

    function visibleItems() {
      if (category === "prizes") {
        if (zoneFilter === "all") return allPrizes.slice();
        return allPrizes.filter(function (p) { return p && p.zoneId === zoneFilter; });
      }
      return allItems.filter(function (it) {
        if (!it || !it.id) return false;
        if (kindCategory(it.kind) !== category) return false;
        if (zoneFilter === "all") return true;
        return it.zoneId === zoneFilter;
      });
    }

    function thumbNode(item, available) {
      var key = itemSpriteKey(item);
      var src = spriteAsset(key);
      if (src) {
        var imgCls = "shop-thumb" + (available ? "" : " is-silhouette");
        var imgAttrs = { src: src, alt: "", "aria-hidden": "true", "data-sprite": key || "", "data-stage": "adult" };
        var sc = 1;
        try { sc = F.Farm && typeof F.Farm.animalDisplayScale === "function" ? F.Farm.animalDisplayScale(item.id) : 1; } catch (eSc) { sc = 1; }
        imgAttrs.style = "--asc:" + String(sc);
        return make("img", { cls: imgCls, attrs: imgAttrs });
      }
      var tokenCls = "shop-token shop-token-" + (item.kind || "upgrade") + (item.kind === "animal_upgrade" ? " shop-token-glyph" : "") + (available ? "" : " is-silhouette");
      return make("div", { cls: tokenCls, attrs: { "aria-hidden": "true" }, text: kindTokenLetter(item.kind, item.id) });
    }

    function goSections() {
      App.showScreen("sections");
    }

    function collectAllFromShop() {
      var res = null;
      try { res = F.Economy.collectAllPending(state, App._now()); } catch (eAll) { res = null; }
      if (res && res.amount > 0) {
        try { F.Storage.save(state); } catch (eSave) {}
        updateCoins();
        playSound("coin");
        renderCoinLayer();
        refresh();
        return res;
      }
      refresh();
      return res;
    }

    function goRepeat() {
      var secId = lastRepeatSection(state);
      if (!secId) {
        toast("Пока нечего повторять — сначала пройди задания!");
        return;
      }
      App.startRepeat(secId);
    }

    function buildCard(item) {
      var available = isItemAvailable(state, item);
      var n = 0;
      try { n = F.Economy.ownedCount(state, item.id); } catch (e0) { n = 0; }
      var limit = typeof item.limit === "number" && item.limit > 0 ? item.limit : 1;
      var card = make("article", {
        cls: "shop-card " + rarityClass(item.rarity) + (available ? "" : " is-closed") + (n >= limit ? " is-owned" : ""),
        testid: "shop-item-" + item.id,
        attrs: {
          "data-item-id": item.id,
          "data-kind": item.kind || "upgrade",
          "data-zone": item.zoneId || "farm",
          "data-rarity": item.rarity || "",
          "data-available": available ? "true" : "false",
          "data-owned": String(n),
          "data-limit": String(limit)
        }
      });
      card.appendChild(thumbNode(item, available));
      card.appendChild(make("h3", { cls: "shop-name", text: item.name }));
      if (item.desc) card.appendChild(make("p", { cls: "shop-desc", text: item.desc }));
      if (item.rarity) card.appendChild(make("div", { cls: "shop-rarity", text: "Редкость: " + item.rarity }));

      var limitText;
      if (limit > 1) limitText = "Куплено " + n + " из " + limit;
      else limitText = n >= 1 ? "У вас есть" : "В наличии: 1";
      card.appendChild(make("div", { cls: "shop-limit", testid: "shop-limit-" + item.id, text: limitText }));

      if (!available) {
        card.appendChild(make("div", {
          cls: "shop-lock",
          testid: "shop-lock-" + item.id,
          text: itemLockReason(state, item)
        }));
        return card;
      }

      card.appendChild(make("div", { cls: "shop-price", testid: "shop-price-" + item.id, attrs: { "aria-label": "Цена: " + item.price + " " + coinWord(item.price) } }, [
        make("span", { cls: "shop-price-label", text: "Цена:" }),
        make("span", { cls: "shop-coin", attrs: { "aria-hidden": "true" } }),
        make("span", { cls: "shop-price-num", text: String(item.price) })
      ]));

      if (n >= limit) {
        card.appendChild(make("button", {
          cls: "app-btn shop-buy shop-buy-done",
          testid: "shop-buy-" + item.id,
          text: "Уже есть",
          attrs: { type: "button", disabled: "disabled" }
        }));
        return card;
      }

      var can = F.Economy.canBuy(state, item);
      if (!can.ok && can.reason === "coins") {
        var missing = typeof can.missing === "number" ? can.missing : Math.max(0, item.price - coins());
        var pendingNow = pendingSum();
        var missingText = "Ещё " + missing + " " + coinWord(missing);
        if (pendingNow > 0) missingText += " · Собери монетки: +" + pendingNow;
        card.appendChild(make("div", {
          cls: "shop-missing",
          testid: "shop-missing-" + item.id,
          text: missingText
        }));
        var missActions = [];
        if (pendingNow > 0) {
          missActions.push(btn("Собрать", { testid: "shop-missing-collect-" + item.id, cls: "app-btn-primary shop-missing-btn", on: { click: collectAllFromShop } }));
        }
        missActions.push(btn("К заданиям", { testid: "shop-missing-sections-" + item.id, cls: "app-btn-soft shop-missing-btn", on: { click: goSections } }));
        missActions.push(btn("Повтор", { testid: "shop-missing-repeat-" + item.id, cls: "app-btn-soft shop-missing-btn", on: { click: goRepeat } }));
        missActions.push(btn("Назад", { testid: "shop-missing-back-" + item.id, cls: "app-btn-soft shop-missing-btn", on: { click: goBack } }));
        card.appendChild(make("div", { cls: "shop-missing-actions" }, missActions));
        return card;
      }
      if (!can.ok && can.reason === "limit") {
        card.appendChild(make("button", {
          cls: "app-btn shop-buy shop-buy-done",
          testid: "shop-buy-" + item.id,
          text: "Уже есть",
          attrs: { type: "button", disabled: "disabled" }
        }));
        return card;
      }

      var buyBtn = make("button", {
        cls: "app-btn app-btn-primary shop-buy",
        testid: "shop-buy-" + item.id,
        text: "Купить за " + item.price,
        attrs: { type: "button" },
        on: { click: function () { buyItem(item, buyBtn); } }
      });
      card.appendChild(buyBtn);
      return card;
    }

    function buildPrizeCard(prize) {
      var got = Array.isArray(state.prizes) && state.prizes.indexOf(prize.id) >= 0;
      var card = make("article", {
        cls: "shop-card shop-card-prize rarity-pamyat" + (got ? " is-received" : " is-not-received"),
        testid: "shop-prize-" + prize.id,
        attrs: {
          "data-prize-id": prize.id,
          "data-kind": "prize",
          "data-zone": prize.zoneId || "",
          "data-received": got ? "true" : "false"
        }
      });
      card.appendChild(make("div", { cls: "shop-token shop-token-prize", attrs: { "aria-hidden": "true" }, text: "★" }));
      card.appendChild(make("h3", { cls: "shop-name", text: prize.name }));
      if (prize.desc) card.appendChild(make("p", { cls: "shop-desc", text: prize.desc }));
      var z = zoneInfo(prize.zoneId);
      var line = "Приз раздела «" + sectionLetterOf(prize.sectionId) + "»" + (z ? " · " + z.name : "");
      card.appendChild(make("div", { cls: "shop-limit", text: line }));
      card.appendChild(make("div", {
        cls: "shop-prize-status " + (got ? "is-received" : "is-not-received"),
        testid: "shop-prize-status-" + prize.id,
        text: got ? "Получен" : "Не получен"
      }));
      card.appendChild(make("div", { cls: "shop-prize-note", text: "Не продаётся — приз за раздел" }));
      return card;
    }

    function buildHelper() {
      clear(helper);
      if (category === "prizes") return;
      var list = visibleItems();
      var best = null;
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        if (!isItemAvailable(state, it)) continue;
        if (F.Economy.ownedCount(state, it.id) >= (it.limit || 1)) continue;
        if (!best || it.price < best.price) best = it;
      }
      if (best && coins() < best.price) {
        var pendingHelp = pendingSum();
        var helpText = "Не хватает монеток: ещё " + (best.price - coins()) + ". Загляни в задания — там монетки!";
        if (pendingHelp > 0) helpText = "Не хватает монеток: ещё " + (best.price - coins()) + " — Собери монетки: +" + pendingHelp + ".";
        helper.appendChild(make("p", {
          cls: "app-helper-text",
          testid: "shop-helper-missing",
          text: helpText
        }));
        var helpActions = [];
        if (pendingHelp > 0) helpActions.push(btn("Собрать", { testid: "shop-helper-collect", cls: "app-btn-primary", on: { click: collectAllFromShop } }));
        helpActions.push(btn("К заданиям", { testid: "shop-to-sections", on: { click: goSections } }));
        helpActions.push(btn("Повтор", { testid: "shop-repeat-helper", cls: "app-btn-soft", on: { click: goRepeat } }));
        helpActions.push(btn("Назад", { testid: "shop-back-helper", cls: "app-btn-soft", on: { click: goBack } }));
        helper.appendChild(make("div", { cls: "app-row app-row-center shop-helper-actions" }, helpActions));
      }
    }

    function refresh() {
      updateCoins();
      // вкладки категорий
      clear(tabsBox);
      for (var c = 0; c < CATS.length; c++) {
        (function (cat) {
          tabsBox.appendChild(make("button", {
            cls: "app-btn shop-tab" + (cat.id === category ? " is-active" : ""),
            testid: cat.testid,
            text: cat.label,
            attrs: { type: "button", role: "tab", "aria-selected": cat.id === category ? "true" : "false", "data-category": cat.id },
            on: {
              click: function () {
                category = cat.id;
                var opts = zoneOptionList(category);
                var okZone = false;
                for (var oi = 0; oi < opts.length; oi++) if (opts[oi].id === zoneFilter) okZone = true;
                if (!okZone) zoneFilter = "all";
                refresh();
              }
            }
          }));
        })(CATS[c]);
      }
      // фильтр зон
      clear(zonesBox);
      var zopts = zoneOptionList(category);
      for (var zi = 0; zi < zopts.length; zi++) {
        (function (zo) {
          var open = zoneIsOpen(zo.id);
          zonesBox.appendChild(make("button", {
            cls: "shop-zone-chip" + (zo.id === zoneFilter ? " is-active" : "") + (open ? "" : " is-closed-zone"),
            testid: "shop-zone-" + zo.id,
            text: zo.name,
            attrs: { type: "button", "aria-pressed": zo.id === zoneFilter ? "true" : "false", "data-zone": zo.id, "data-open": open ? "true" : "false" },
            on: { click: function () { zoneFilter = zo.id; refresh(); } }
          }));
        })(zopts[zi]);
      }
      // карточки
      clear(grid);
      var list = visibleItems();
      if (!list.length) {
        grid.appendChild(make("p", { cls: "shop-empty", testid: "shop-empty", text: "Здесь пока пусто." }));
      } else {
        for (var i = 0; i < list.length; i++) {
          if (category === "prizes") grid.appendChild(buildPrizeCard(list[i]));
          else grid.appendChild(buildCard(list[i]));
        }
      }
      var allCount = category === "prizes" ? allPrizes.length : allItems.length;
      countEl.textContent = "Показано " + list.length + " из " + allCount;
      if (zoneFilter && zoneFilter !== "all" && zoneFilter !== "farm") {
        var zl = null;
        try { zl = F.Content && typeof F.Content.getZone ? F.Content.getZone(zoneFilter) : null; } catch (eZ) {}
        var zname = zl && zl.name ? zl.name : zoneFilter;
        zoneLevelEl.textContent = zoneLevelText(state, zoneFilter) + " · " + zname;
        zoneLevelEl.hidden = false;
      } else {
        zoneLevelEl.hidden = true;
        zoneLevelEl.textContent = "";
      }
      buildHelper();
      clear(pendingBox);
      var pNow = pendingSum();
      if (pNow > 0) {
        pendingBox.hidden = false;
        pendingBox.appendChild(make("span", { cls: "shop-pending-text", testid: "shop-pending-text", text: "Собери монетки: +" + pNow }));
        pendingBox.appendChild(btn("Собрать", { testid: "shop-collect-pending", cls: "app-btn-primary shop-pending-btn", on: { click: collectAllFromShop } }));
      } else {
        pendingBox.hidden = true;
      }
    }

    function clearDeliveryTimer() {
      if (App._deliveryTimer) {
        try { clearTimeout(App._deliveryTimer); } catch (e0) {}
        App._deliveryTimer = null;
      }
    }

    function markDeliveryArrived() {
      clearDeliveryTimer();
      deliveryBox.setAttribute("data-arrived", "true");
      deliveryBox.classList.add("is-arrived");
      var st = deliveryBox.querySelector('[data-testid="shop-delivery-status"]');
      if (st) st.textContent = "Доставлено!";
    }

    function hideDelivery() {
      clearDeliveryTimer();
      deliveryBox.hidden = true;
      deliveryBox.classList.remove("is-arrived");
      deliveryBox.removeAttribute("data-duration");
      deliveryBox.removeAttribute("data-first");
      deliveryBox.removeAttribute("data-arrived");
      deliveryBox.style.removeProperty("--delivery-ms");
      clear(deliveryBox);
    }

    function showDelivery(item, res, opts) {
      opts = opts || {};
      hideDelivery();
      deliveryBox.hidden = false;
      var dur = res && res.duration ? res.duration : 1200;
      deliveryBox.setAttribute("data-duration", String(dur));
      deliveryBox.setAttribute("data-first", res && res.firstNewAnimal ? "true" : "false");
      deliveryBox.setAttribute("data-arrived", "false");
      deliveryBox.style.setProperty("--delivery-ms", dur + "ms");

      var scene = make("div", { cls: "app-delivery-scene", attrs: { "aria-hidden": "true" } });
      var road = make("div", { cls: "delivery-road" });
      var tractorSrc = spriteAsset("item/delivery_tractor");
      var crateSrc = spriteAsset("item/delivery_crate");
      var truck = make("div", { cls: "delivery-truck" + (tractorSrc ? " delivery-truck-img" : "") });
      if (tractorSrc) {
        var tractorImg = document.createElement("img");
        tractorImg.src = tractorSrc;
        tractorImg.alt = "";
        tractorImg.draggable = false;
        truck.appendChild(tractorImg);
      } else {
        truck.appendChild(make("div", { cls: "delivery-truck-body" }));
        truck.appendChild(make("div", { cls: "delivery-truck-cab" }));
        truck.appendChild(make("div", { cls: "delivery-wheel delivery-wheel-1" }));
        truck.appendChild(make("div", { cls: "delivery-wheel delivery-wheel-2" }));
      }
      road.appendChild(truck);
      var crate = make("div", { cls: "delivery-box" + (crateSrc ? " delivery-box-img" : "") });
      if (crateSrc) {
        var crateImg = document.createElement("img");
        crateImg.src = crateSrc;
        crateImg.alt = "";
        crateImg.draggable = false;
        crate.appendChild(crateImg);
      }
      road.appendChild(crate);
      scene.appendChild(road);
      deliveryBox.appendChild(scene);

      deliveryBox.appendChild(make("div", {
        cls: "app-delivery-title",
        testid: "shop-delivery-title",
        text: "Дзынь! Куплено: " + item.name
      }));
      if (res && res.firstNewAnimal) {
        deliveryBox.appendChild(make("div", {
          cls: "app-delivery-new",
          testid: "shop-delivery-new",
          text: "Новинка! Первый такой житель на ферме"
        }));
      }
      deliveryBox.appendChild(make("div", {
        cls: "app-delivery-status",
        testid: "shop-delivery-status",
        text: "Трактор везёт покупку…"
      }));

      var purchaseLine = null;
      var purchaseSituation = null;
      try {
        var pcycle = SITUATION_CYCLES.purchase;
        var psit = pcycle[App._purchaseCycle % pcycle.length];
        App._purchaseCycle++;
        purchaseSituation = psit;
        purchaseLine = pickLine(psit);
      } catch (ePL) {}
      if (purchaseLine && purchaseLine.text) {
        var deliveryHeroAttrs = {};
        if (purchaseLine.pirat) deliveryHeroAttrs["data-pirat-line"] = purchaseLine.pirat;
        deliveryBox.appendChild(make("p", {
          cls: "app-delivery-hero",
          testid: "shop-delivery-hero",
          attrs: deliveryHeroAttrs,
          text: "Герасим: " + purchaseLine.text
        }));
      }
      if (!opts.deferAudio && purchaseSituation) {
        playSituationAudio((purchaseLine && purchaseLine.situation) || purchaseSituation);
      }

      var placeLabel = hasPenSprite(item.id) ? "Расставить сейчас" : "На ферму";
      deliveryBox.appendChild(make("div", { cls: "app-row app-row-center app-delivery-actions" }, [
        btn(placeLabel, {
          testid: "shop-place-now",
          cls: "app-btn-primary",
          on: { click: function () { if (hasPenSprite(item.id)) App.showScreen("pen", { edit: true }); else App.showScreen("farm"); } }
        }),
        btn("Позже", { testid: "shop-place-later", cls: "app-btn-soft", on: { click: hideDelivery } }),
        btn("Пропустить", { testid: "shop-delivery-skip", cls: "app-btn-soft", on: { click: markDeliveryArrived } })
      ]));

      App._deliveryTimer = setTimeout(function () {
        App._deliveryTimer = null;
        if (!deliveryBox || deliveryBox.hidden) return;
        markDeliveryArrived();
      }, dur);
      return { line: purchaseLine, situation: purchaseSituation };
    }

    function buyItem(item, btnNode) {
      if (buyBusy) return { ok: false, reason: "busy" };
      if (btnNode && !isNodeConnected(btnNode)) return { ok: false, reason: "stale" };
      buyBusy = true;
      if (btnNode) btnNode.disabled = true;
      var res;
      try {
        res = App.buyItem(item, App._now());
      } finally {
        buyBusy = false;
      }
      if (!res || !res.ok) {
        var text = "Не получилось купить. Попробуй ещё раз.";
        if (res && res.reason === "coins") {
          text = "Ещё " + (res.missing || Math.max(0, item.price - coins())) + " " + coinWord(res.missing || Math.max(0, item.price - coins())) + " — загляни в задания.";
          if (pendingSum() > 0) text += " Собери монетки: +" + pendingSum() + ".";
        }
        else if (res && res.reason === "limit") text = "Такой уже есть.";
        else if (res && res.reason === "unavailable") text = "Этот товар пока закрыт: " + itemLockReason(state, item) + ".";
        showMsg(msgBox, text, true);
        refresh();
        return res || { ok: false };
      }
      playSound("buy");
      msgBox.hidden = true;
      refresh();
      var showScene = !!(res.firstNewAnimal || item.kind === "animal_upgrade");
      var delivery = showDelivery(item, res, { deferAudio: showScene });
      if (showScene) {
        var pl = (delivery && delivery.line) || pickLine("purchase_1");
        var sceneSituation = (delivery && delivery.situation) || (pl && pl.situation) || "purchase_1";
        showHeroScene({
          situation: sceneSituation,
          portrait: "joy",
          title: "Покупка: " + item.name,
          buttonText: "Дальше",
          testid: "hero-scene-purchase"
        });
      }
      return res;
    }

    refresh();
  };

  // ============================================================
  // Экран: счёты-тренажёр (M7-VIS)
  // ============================================================

  function abacusHintText() {
    return "Считай по одному, не перескакивай через число.";
  }

  App.renderAbacus = function (root) {
    var screen = make("main", { cls: "app-screen app-abacus", testid: "screen-abacus" });
    screen.appendChild(topbar({
      title: "Считать на счётах",
      backTestid: "abacus-back-btn",
      backText: "Назад",
      backFn: function () { App.showScreen("menu"); },
      coinsTestid: "abacus-coins"
    }));
    var card = make("section", { cls: "app-abacus-card" });
    card.appendChild(make("p", { cls: "app-abacus-lead", testid: "abacus-lead", text: "Нажимай на бусины — они переезжают влево. Внизу видно, сколько всего получилось." }));
    card.appendChild(make("p", { cls: "app-abacus-hint", testid: "abacus-hint", text: "Герасим: " + abacusHintText() }));
    var mount = make("div", { cls: "app-abacus-mount", testid: "abacus-mount" });
    card.appendChild(mount);
    screen.appendChild(card);
    root.appendChild(screen);
    if (F.Abacus && typeof F.Abacus.create === "function") {
      App._abacus = F.Abacus.create({
        mount: mount,
        onSpeakNumber: function (n) { speak(String(n)); }
      });
    }
    speak(abacusHintText());
  };

  // ============================================================
  // Экран: задания (разделы)
  // ============================================================

  App.renderSections = function (root) {
    var state = App._state;
    var screen = make("main", { cls: "app-screen app-sections", testid: "screen-sections" });
    screen.appendChild(topbar({
      title: "Задания",
      backTestid: "sections-back-btn",
      backText: "Назад",
      backFn: function () { App.showScreen("farm"); },
      coinsTestid: "sections-coins"
    }));

    var grid = make("div", { cls: "sections-grid", testid: "sections-grid" });
    var sections = (F.Progress && Array.isArray(F.Progress.SECTIONS)) ? F.Progress.SECTIONS : [];
    for (var i = 0; i < sections.length; i++) {
      (function (sec) {
        if (!sec || !sec.id) return;
        var available = sec.available !== false;
        var unlocked = false;
        try { unlocked = F.Progress.isSectionUnlocked(state, sec.id); } catch (e) { unlocked = false; }
        var open = available && unlocked;
        var count = F.Progress.countCompleted(state, sec.id);
        var total = sec.levelsCount || 25;
        var pct = F.Progress.progressPercent(state, sec.id);
        var card = make("article", {
          cls: "section-card " + (open ? "is-open" : "is-locked"),
          testid: "section-" + sec.id,
          attrs: { "data-section": sec.id, "data-unlocked": open ? "true" : "false" }
        });
        card.appendChild(make("div", { cls: "section-head" }, [
          make("div", { cls: "section-letter", attrs: { "aria-hidden": "true" }, text: String(sec.letter || sec.id).toUpperCase() }),
          make("div", { cls: "section-head-text" }, [
            make("h2", { cls: "section-title", text: sec.title }),
            make("p", { cls: "section-sub", text: sec.subtitle })
          ])
        ]));
        var bar = make("div", { cls: "section-bar", attrs: { role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(total), "aria-valuenow": String(count), "aria-label": "Пройдено " + count + " из " + total } });
        var fill = make("div", { cls: "section-bar-fill" });
        fill.style.width = pct + "%";
        bar.appendChild(fill);
        card.appendChild(bar);
        card.appendChild(make("div", { cls: "section-progress", testid: "section-progress-" + sec.id, text: "Пройдено " + count + " из " + total }));
        card.appendChild(make("div", { cls: "section-prize", text: "Приз: " + (sec.prize ? sec.prize.name : "—") }));

        var alreadyPrize = sec.prize && Array.isArray(state.prizes) && state.prizes.indexOf(sec.prize.id) >= 0;
        if (alreadyPrize && count >= total) {
          card.appendChild(make("div", { cls: "section-done", testid: "section-done-" + sec.id, text: "Раздел пройден! Приз получен." }));
        }

        if (!available) {
          card.appendChild(make("div", { cls: "section-lock", testid: "section-lock-" + sec.id, text: "Скоро" }));
          card.appendChild(make("button", {
            cls: "app-btn", testid: "section-start-" + sec.id, text: "Скоро",
            attrs: { type: "button", disabled: "disabled" }
          }));
        } else if (!unlocked) {
          var prevLetter = "а";
          for (var pi = 0; pi < sections.length; pi++) {
            if (sections[pi] && sections[pi].id === sec.id) {
              if (pi > 0 && sections[pi - 1]) prevLetter = String(sections[pi - 1].letter || sections[pi - 1].id);
              break;
            }
          }
          card.appendChild(make("div", { cls: "section-lock", testid: "section-lock-" + sec.id, text: "Закрыто: нужно 25 из 25 в разделе «" + prevLetter + "»" }));
          card.appendChild(make("button", {
            cls: "app-btn", testid: "section-start-" + sec.id, text: "Закрыто",
            attrs: { type: "button", disabled: "disabled" }
          }));
        } else {
          var draft = state.series && state.series.sectionId === sec.id && Array.isArray(state.series.ids) && state.series.index < state.series.ids.length;
          var label = count >= total ? "Повторить" : (draft || count > 0 ? "Продолжить" : "Начать");
          card.appendChild(make("button", {
            cls: "app-btn app-btn-primary",
            testid: "section-start-" + sec.id,
            text: label,
            attrs: { type: "button" },
            on: { click: function () { App.startSection(sec.id); } }
          }));
          if (count > 0 && count < total) {
            card.appendChild(make("button", {
              cls: "app-btn app-btn-soft",
              testid: "section-repeat-" + sec.id,
              text: "Повторить пройденное",
              attrs: { type: "button" },
              on: { click: function () { App.startRepeat(sec.id); } }
            }));
          }
        }
        grid.appendChild(card);
      })(sections[i]);
    }
    screen.appendChild(grid);
    root.appendChild(screen);
  };

  App.startSection = function (sectionId) {
    var state = App._state;
    if (!state) return false;
    App._careSuggestionLater = false;
    var meta = F.Progress.getSectionMeta(sectionId);
    if (!meta || meta.available === false) {
      toast("Этот раздел ещё скоро откроется");
      return false;
    }
    if (!F.Progress.isSectionUnlocked(state, sectionId)) {
      toast("Раздел ещё закрыт");
      return false;
    }
    var total = meta.levelsCount || 25;
    if (F.Progress.countCompleted(state, sectionId) >= total) {
      // раздел пройден полностью: «Повторить» запускает «Прогулку» по завершённым id (1/0, лимит 10/день)
      return App.startRepeat(sectionId);
    }
    var series = F.Progress.restoreSeries(state);
    if (!series || series.sectionId !== sectionId || series.index >= series.ids.length) {
      series = F.Progress.startSeries(state, sectionId, 4, App._now());
      try { F.Storage.save(state); } catch (e) {}
    }
    if (!series || !series.ids || !series.ids.length) {
      App.showScreen("prize", { sectionId: sectionId, alreadyDone: true });
      return true;
    }
    var idx = Math.min(series.index, series.ids.length - 1);
    App.showScreen("exercise", { sectionId: sectionId, id: series.ids[idx] });
    return true;
  };

  function freeRepeatSeries(state, sectionId) {
    var completed = completedIdsOfSection(state, sectionId);
    if (!completed.length) return null;
    App._repeatCounter++;
    var seed = (F.Util && typeof F.Util.hashStr === "function")
      ? F.Util.hashStr(sectionId + ":repeat:" + App._now() + ":" + App._repeatCounter)
      : ((App._now() + App._repeatCounter) >>> 0);
    var rnd = (F.Util && typeof F.Util.rng === "function") ? F.Util.rng(seed) : Math.random;
    var shuffled = (F.Util && typeof F.Util.shuffle === "function") ? F.Util.shuffle(completed, rnd) : completed.slice();
    var take = Math.min(4, shuffled.length);
    if (shuffled.length >= 3) take = Math.max(3, Math.min(6, take));
    var series = {
      sectionId: sectionId,
      ids: shuffled.slice(0, take),
      index: 0,
      attempts: 0,
      currentParams: null,
      seed: seed,
      rewarded: []
    };
    state.series = series;
    try { F.Storage.save(state); } catch (e) {}
    return series;
  }

  // Повтор («Прогулка»): серия из уже завершённых id раздела.
  // first:<id> не перезаписывается: F.Progress.completeExercise видит firstCompletion=false
  // и начисляет через F.Economy.rewardExercise isRepeat:true (1 с первой попытки, 0 иначе, лимит 10/день).
  App.startRepeat = function (sectionId) {
    var state = App._state;
    if (!state) return false;
    App._careSuggestionLater = false;
    var meta = F.Progress.getSectionMeta(sectionId);
    if (!meta || meta.available === false) {
      toast("Этот раздел ещё скоро откроется");
      return false;
    }
    if (!F.Progress.isSectionUnlocked(state, sectionId)) {
      toast("Раздел ещё закрыт");
      return false;
    }
    var completed = completedIdsOfSection(state, sectionId);
    if (!completed.length) {
      toast("Пока нечего повторять — сначала пройди задания!");
      return false;
    }
    var series = F.Progress.restoreSeries(state);
    var canContinue = !!(series && series.sectionId === sectionId &&
      Array.isArray(series.ids) && series.ids.length > 0 &&
      series.index < series.ids.length && isRepeatSeries(state, series));
    if (!canContinue) {
      series = freeRepeatSeries(state, sectionId);
    }
    var idx = Math.min(series.index, series.ids.length - 1);
    App.showScreen("exercise", { sectionId: sectionId, id: series.ids[idx], repeat: true });
    return true;
  };

  App.exitExercise = function () {
    if (App._exerciseApi && typeof App._exerciseApi.destroy === "function") {
      try { App._exerciseApi.destroy(); } catch (e) {}
    }
    App._exerciseApi = null;
    try { if (App._state) F.Storage.save(App._state); } catch (e2) {}
    App.showScreen("sections");
    return true;
  };

  App.advanceSeries = function () {
    var state = App._state;
    var cur = App._current || {};
    var last = cur.lastReward || null;
    if (last && last.sectionCompleted) {
      App.showScreen("prize", {
        sectionId: cur.sectionId,
        prize: last.prize,
        unlockedZones: last.unlockedZones || [],
        fresh: true
      });
      return;
    }
    var pendingScene = App._pendingLevelScene || null;
    App._pendingLevelScene = null;

    function proceed() {
      var series = F.Progress.restoreSeries(state);
      var wasRepeat = !!cur.repeat;
      if (series && series.index < series.ids.length) {
        try { F.Storage.save(state); } catch (e2) {}
        App.showScreen("exercise", { sectionId: series.sectionId, id: series.ids[series.index], repeat: wasRepeat });
        return;
      }
      // Батч из 4 заданий закончился, а раздел ещё не пройден: без остановок
      // и без предложения выйти — сразу следующая серия того же раздела.
      var sectionId = (series && series.sectionId) || cur.sectionId || "a";
      F.Progress.finishSeries(state);
      try { F.Storage.save(state); } catch (e3) {}
      if (wasRepeat) {
        var nextRepeat = freeRepeatSeries(state, sectionId);
        if (nextRepeat && nextRepeat.ids && nextRepeat.ids.length) {
          App.showScreen("exercise", { sectionId: sectionId, id: nextRepeat.ids[0], repeat: true });
        } else {
          App.showScreen("sections");
        }
        return;
      }
      var meta = F.Progress.getSectionMeta(sectionId);
      var total = (meta && meta.levelsCount) || 25;
      if (F.Progress.countCompleted(state, sectionId) >= total) {
        App.showScreen("prize", { sectionId: sectionId, alreadyDone: true });
        return;
      }
      var next = F.Progress.startSeries(state, sectionId, 4, App._now());
      if (!next || !next.ids || !next.ids.length) {
        App.showScreen("prize", { sectionId: sectionId, alreadyDone: true });
        return;
      }
      try { F.Storage.save(state); } catch (e4) {}
      App.showScreen("exercise", { sectionId: sectionId, id: next.ids[0] });
    }

    // M9-3: на рубеже 5/10/15/20 — сначала короткая сцена Герасима с медалью,
    // по кнопке «Дальше» — сразу следующее задание (непрерывный поток сохраняется).
    if (pendingScene) {
      showLevelScene(pendingScene, proceed);
      return;
    }
    proceed();
  };

  function mixedAvailableTopics(state) {
    try {
      var gen = F.Content && F.Content.mixedGenerator;
      if (!gen || typeof gen.resolveAvailableTopics !== "function") return [];
      var secs = Array.isArray(F.Content.sections) ? F.Content.sections : [];
      var unlocked = [];
      for (var i = 0; i < secs.length; i++) {
        if (secs[i] && secs[i].id && F.Progress.isSectionUnlocked(state, secs[i].id)) unlocked.push(secs[i].id);
      }
      var topics = gen.resolveAvailableTopics(unlocked);
      return Array.isArray(topics) ? topics : [];
    } catch (e) {
      return [];
    }
  }

  // Б2 (ревью №7): f-01…f-24 — конкретные тренажёры; f-25 «Полный микс» — случайный микс.
  function mixedTrainerId(exercise) {
    var id = exercise && exercise.id ? String(exercise.id) : "";
    return /^f-(0[1-9]|1[0-9]|2[0-4])$/.test(id) ? id : null;
  }

  function mixedTrainerTopics(trainerId) {
    try {
      var gen = F.Content && F.Content.mixedGenerator;
      var map = gen && gen.TOPIC_TEMPLATES;
      if (!map || !trainerId) return [];
      var out = [];
      for (var topic in map) {
        if (Object.prototype.hasOwnProperty.call(map, topic) && Array.isArray(map[topic]) && map[topic].indexOf(trainerId) !== -1) out.push(topic);
      }
      return out;
    } catch (e) {
      return [];
    }
  }

  // Любое задание раздела f — пример только из открытых разделов.
  // Учебные темы n1–n3 размечены на уровни 1–3, поэтому уровень микса ограничен 3.
  function generateMixedExercise(rnd, exercise, state) {
    var gen = F.Content && F.Content.mixedGenerator;
    if (!gen || typeof gen.next !== "function") return null;
    var topics = mixedAvailableTopics(state);
    if (!topics.length) return null;
    var dl = Number(exercise && exercise.defaultLevel);
    if (!isFinite(dl) || dl < 1) dl = 3;
    var level = Math.max(1, Math.min(3, Math.floor(dl)));
    var hist = Array.isArray(App._mixedHistory) ? App._mixedHistory.slice(-20) : [];
    var trainerId = mixedTrainerId(exercise);
    var passTopics = topics;
    var passTemplates = null;
    var trainerFallback = false;
    if (trainerId) {
      var tplTopics = mixedTrainerTopics(trainerId);
      var allowedTrainer = [];
      for (var ti = 0; ti < tplTopics.length; ti++) {
        if (topics.indexOf(tplTopics[ti]) !== -1) allowedTrainer.push(tplTopics[ti]);
      }
      if (allowedTrainer.length) {
        passTopics = allowedTrainer;
        passTemplates = [trainerId];
      } else {
        // тема тренажёра ещё закрыта — честный пример из открытых разделов того же уровня
        trainerFallback = true;
        passTopics = topics;
      }
    }
    for (var attempt = 0; attempt < 3; attempt++) {
      var res = null;
      try {
        res = gen.next(rnd, { level: level, history: hist, availableTopics: passTopics, templates: passTemplates });
      } catch (e) {
        res = null;
      }
      if (!res || !res.instance) continue;
      var meta = (res.meta && typeof res.meta === "object") ? res.meta : { signature: String(res.meta || "") };
      if (!meta.topic || passTopics.indexOf(meta.topic) === -1) continue;
      if (trainerId && !trainerFallback && meta.templateId !== trainerId) continue;
      if (trainerFallback) {
        meta.trainerFallback = true;
        meta.trainerTitle = exercise && exercise.title ? String(exercise.title) : "";
      }
      return { instance: res.instance, meta: meta };
    }
    return null;
  }

  // Fail-closed запасной вариант: простой шаблон только из открытых тем, без нефильтрованного exercise.generate.
  function generateMixedFallback(rnd, state) {
    try {
      var gen = F.Content && F.Content.mixedGenerator;
      if (!gen || typeof gen.fallback !== "function") return null;
      var topics = mixedAvailableTopics(state);
      if (!topics.length) return null;
      var fb = gen.fallback(rnd, topics);
      if (!fb || !fb.instance) return null;
      var meta = (fb.meta && typeof fb.meta === "object") ? fb.meta : null;
      if (!meta || !meta.topic || topics.indexOf(meta.topic) === -1) return null;
      return { instance: fb.instance, meta: meta };
    } catch (e) {
      return null;
    }
  }

  // M9-1: сигнатура видимого экземпляра для антиповтора (порядок вариантов/карточек
  // виден ребёнку, случайные id o1/c1/s1 не учитываются).
  App.instanceSignature = function (instance) {
    if (!instance || typeof instance !== "object") return "null";
    function visJson(inst) {
      var v = inst && inst.visual;
      if (!v) return "";
      if (v.data !== undefined) return JSON.stringify({ w: v.widget, d: v.data });
      return JSON.stringify(v);
    }
    var mode = instance.mode || "";
    var prompt = String(instance.prompt == null ? "" : instance.prompt);
    var speech = String(instance.speech == null ? "" : instance.speech);
    var hint = instance.hint && instance.hint.after2 != null ? String(instance.hint.after2) : "";
    var vis = visJson(instance);
    var skin = String(instance.skin || "");
    var opts = Array.isArray(instance.options) ? instance.options : [];
    var i, labs, ansIdx, corIds, corIdx;
    if (mode === "choice") {
      labs = [];
      ansIdx = -1;
      for (i = 0; i < opts.length; i++) {
        labs.push(String(opts[i].label));
        if (opts[i].id === instance.answerId) ansIdx = i;
      }
      return JSON.stringify(["choice", prompt, speech, labs.join("|"), ansIdx, vis, hint, skin]);
    }
    if (mode === "multi") {
      labs = [];
      corIdx = [];
      corIds = Array.isArray(instance.correctIds) ? instance.correctIds : [];
      for (i = 0; i < opts.length; i++) {
        labs.push(String(opts[i].label));
        if (corIds.indexOf(opts[i].id) !== -1) corIdx.push(i);
      }
      return JSON.stringify(["multi", prompt, speech, labs.join("|"), corIdx.join(","), vis, hint, skin]);
    }
    if (mode === "sequence") {
      var slots = Array.isArray(instance.slots) ? instance.slots : [];
      var sl = [];
      for (i = 0; i < slots.length; i++) {
        var s = slots[i];
        sl.push((s.fixed == null ? "?" : String(s.fixed)) + (s.expected != null ? "=" + String(s.expected) : "") + (s.label != null ? "[" + String(s.label) + "]" : ""));
      }
      var cards = Array.isArray(instance.cards) ? instance.cards : [];
      var cv = [];
      for (i = 0; i < cards.length; i++) cv.push(String(cards[i].value) + ":" + String(cards[i].label));
      return JSON.stringify(["seq", prompt, speech, sl.join(","), cv.join("|"), vis, hint, skin]);
    }
    if (mode === "pairs") {
      var left = Array.isArray(instance.left) ? instance.left : [];
      var right = Array.isArray(instance.right) ? instance.right : [];
      var ll = [], rr = [], lById = {}, rById = {}, pairLabs = [];
      for (i = 0; i < left.length; i++) { ll.push(String(left[i].label)); lById[left[i].id] = String(left[i].label); }
      for (i = 0; i < right.length; i++) { rr.push(String(right[i].label)); rById[right[i].id] = String(right[i].label); }
      var map = instance.pairs || {};
      for (var lk in map) {
        if (Object.prototype.hasOwnProperty.call(map, lk)) pairLabs.push(String(lById[lk]) + "=" + String(rById[map[lk]]));
      }
      pairLabs.sort();
      return JSON.stringify(["pairs", prompt, speech, ll.join("|"), rr.join("|"), pairLabs.join("|"), vis, hint, skin]);
    }
    return JSON.stringify([mode, prompt, vis]);
  };

  // Б3 (ревью №9): содержательная сигнатура — нормализованный набор условия
  // без порядка вариантов/карточек/столбцов (перестановка кнопок не считается новизной).
  var CONTENT_SIG_KEY = "ferma.recentContentSigs.v1";
  var CONTENT_SIG_KEEP = 4;

  function restoreRecentContentSigs() {}
  function persistRecentContentSigs() {}

  App._resetContentHistory = function () {
    App._recentContentSigs = {};
  };

  App.contentSignature = function (instance) {
    if (!instance || typeof instance !== "object") return "null";
    var mode = instance.mode || "";
    var prompt = String(instance.prompt == null ? "" : instance.prompt).replace(/\s+/g, " ").trim();
    var opts = Array.isArray(instance.options) ? instance.options : [];
    var i, key;
    if (mode === "choice") {
      var labs = [];
      var correctLab = "";
      for (i = 0; i < opts.length; i++) {
        labs.push(String(opts[i].label));
        if (opts[i].id === instance.answerId) correctLab = String(opts[i].label);
      }
      labs.sort();
      return JSON.stringify(["choice", prompt, labs.join("|"), correctLab]);
    }
    if (mode === "multi") {
      var mItems = [];
      var corIds = Array.isArray(instance.correctIds) ? instance.correctIds : [];
      for (i = 0; i < opts.length; i++) {
        mItems.push(String(opts[i].label) + (corIds.indexOf(opts[i].id) !== -1 ? "=1" : "=0"));
      }
      mItems.sort();
      return JSON.stringify(["multi", prompt, mItems.join("|")]);
    }
    if (mode === "sequence") {
      var slots = Array.isArray(instance.slots) ? instance.slots : [];
      var sl = [];
      for (i = 0; i < slots.length; i++) {
        var st = slots[i];
        sl.push((st.fixed == null ? "?" : String(st.fixed)) + (st.expected != null ? "=" + String(st.expected) : "") + (st.label != null ? "[" + String(st.label) + "]" : ""));
      }
      var cards = Array.isArray(instance.cards) ? instance.cards : [];
      var cv = [];
      for (i = 0; i < cards.length; i++) cv.push(String(cards[i].value) + ":" + String(cards[i].label == null ? "" : cards[i].label));
      cv.sort();
      return JSON.stringify(["seq", prompt, sl.join(","), cv.join("|")]);
    }
    if (mode === "pairs") {
      var left = Array.isArray(instance.left) ? instance.left : [];
      var right = Array.isArray(instance.right) ? instance.right : [];
      var lById = {}, rById = {}, map = instance.pairs || {};
      for (i = 0; i < left.length; i++) lById[left[i].id] = String(left[i].label);
      for (i = 0; i < right.length; i++) rById[right[i].id] = String(right[i].label);
      var pairLabs = [];
      for (var lk in map) {
        if (Object.prototype.hasOwnProperty.call(map, lk)) pairLabs.push(String(lById[lk]) + "=" + String(rById[map[lk]]));
      }
      pairLabs.sort();
      return JSON.stringify(["pairs", prompt, pairLabs.join("|")]);
    }
    return JSON.stringify([mode, prompt]);
  };

  App.substantiveSignature = App.contentSignature;
  App.CONTENT_SIG_KEEP = CONTENT_SIG_KEEP;

  // ============================================================
  // Экран: упражнение
  // ============================================================

  App.renderExercise = function (root, params) {
    params = params || {};
    var state = App._state;
    var series = F.Progress.restoreSeries(state);
    if (!series || !series.ids || !series.ids.length || series.index >= series.ids.length) {
      App.showScreen("sections");
      return;
    }
    var sectionId = series.sectionId;
    var id = series.ids[series.index];
    var exercise = null;
    try { exercise = F.Content.getExercise(id); } catch (e) {}
    if (!exercise || typeof exercise.generate !== "function") {
      var errScreen = make("main", { cls: "app-screen app-exercise", testid: "screen-exercise" });
      errScreen.appendChild(topbar({
        title: "Задание",
        backTestid: "exercise-top-back",
        backText: "Назад",
        backFn: function () { App.exitExercise(); },
        coinsTestid: "exercise-coins"
      }));
      errScreen.appendChild(make("div", { cls: "app-card" }, [
        make("p", { cls: "adults-note", text: "Не удалось найти задание. Вернись к списку заданий." })
      ]));
      root.appendChild(errScreen);
      return;
    }

    var meta = F.Progress.getSectionMeta(sectionId);
    var count = F.Progress.countCompleted(state, sectionId);
    var total = (meta && meta.levelsCount) || 25;

    var attemptNo = 1;
    var comp = state.completed && state.completed[id];
    if (comp && typeof comp.attempts === "number" && comp.attempts >= 0) attemptNo = comp.attempts + 1;
    var seedStr = String(id) + ":" + String(series.seed) + ":" + String(attemptNo);
    var rnd = (F.Util && typeof F.Util.rng === "function") ? F.Util.rng(seedStr) : Math.random;
    var instance = null;
    var pendingMixedMeta = null;
    var isMixed = (sectionId === "f" || exercise.section === "f" || /^f-\d+$/.test(String(exercise.id))) &&
      F.Content && F.Content.mixedGenerator && typeof F.Content.mixedGenerator.next === "function";
    function buildInstance(rndFn) {
      var inst = null, meta = null;
      if (isMixed) {
        var mixed = generateMixedExercise(rndFn, exercise, state);
        if (mixed && mixed.instance) {
          inst = mixed.instance;
          meta = mixed.meta;
        } else {
          var fb = generateMixedFallback(rndFn, state);
          if (fb && fb.instance) {
            inst = fb.instance;
            meta = fb.meta;
          }
        }
      } else {
        try { inst = exercise.generate(rndFn); } catch (e2) { inst = null; }
      }
      return { instance: inst, meta: meta };
    }
    if (!App._lastInstanceSigs || typeof App._lastInstanceSigs !== "object") App._lastInstanceSigs = {};
    if (!App._recentContentSigs || typeof App._recentContentSigs !== "object") App._recentContentSigs = {};
    restoreRecentContentSigs();
    var lastSig = App._lastInstanceSigs[id] || null;
    var recentContent = Array.isArray(App._recentContentSigs[id]) ? App._recentContentSigs[id].slice(-CONTENT_SIG_KEEP) : [];
    var chosenSig = null;
    var chosenContentSig = null;
    var bestFallback = null;
    for (var genTry = 0; genTry < 24; genTry++) {
      var rndTry = (genTry === 0) ? rnd
        : ((F.Util && typeof F.Util.rng === "function") ? F.Util.rng(seedStr + "#" + genTry) : Math.random);
      var built = buildInstance(rndTry);
      if (!built.instance) continue;
      if (!bestFallback) bestFallback = built;
      var visSig = App.instanceSignature(built.instance);
      var conSig = App.contentSignature(built.instance);
      if (recentContent.indexOf(conSig) !== -1) continue;
      if (visSig === lastSig && genTry < 12) continue;
      instance = built.instance;
      pendingMixedMeta = built.meta;
      chosenSig = visSig;
      chosenContentSig = conSig;
      break;
    }
    if (!instance && bestFallback) {
      var fbInst = bestFallback.instance;
      var fbCon = App.contentSignature(fbInst);
      // если все варианты уже были в истории — берём первый допустимый
      instance = fbInst;
      pendingMixedMeta = bestFallback.meta;
      chosenSig = App.instanceSignature(fbInst);
      chosenContentSig = fbCon;
    }
    if (!instance) {
      App.showScreen("sections");
      return;
    }
    App._lastInstanceSigs[id] = chosenSig || App.instanceSignature(instance);
    if (chosenContentSig && recentContent.indexOf(chosenContentSig) === -1) {
      recentContent.push(chosenContentSig);
      if (recentContent.length > CONTENT_SIG_KEEP) recentContent = recentContent.slice(-CONTENT_SIG_KEEP);
      App._recentContentSigs[id] = recentContent;
      persistRecentContentSigs();
    }

    var screen = make("main", { cls: "app-screen app-exercise", testid: "screen-exercise" });
    screen.appendChild(makeBackdrop("app-exercise-bg", exerciseBgKey(sectionId, id)));
    screen.appendChild(topbar({
      title: "Раздел «" + (meta && meta.letter ? meta.letter : sectionId) + "» · шаг " + (series.index + 1) + " из " + series.ids.length + " · пройдено " + count + " из " + total,
      backTestid: "exercise-top-back",
      backText: "Назад",
      backFn: function () { App.exitExercise(); },
      coinsTestid: "exercise-coins"
    }));
    var mountBox = make("div", { cls: "app-exercise-mount", testid: "exercise-mount" });
    var heroSoft = make("div", { cls: "app-hero-soft", testid: "exercise-hero-soft", attrs: { role: "status" } });
    heroSoft.hidden = true;
    var rewardBox = make("div", { cls: "app-reward", testid: "exercise-reward" });
    rewardBox.hidden = true;
    if (pendingMixedMeta && pendingMixedMeta.trainerFallback) {
      screen.appendChild(make("div", {
        cls: "app-topic-note",
        testid: "exercise-topic-note",
        attrs: { "data-trainer": "fallback" },
        text: "Тренажёр «" + (pendingMixedMeta.trainerTitle || exercise.title || "") + "» откроется позже — пока пример из открытых разделов."
      }));
    }
    screen.appendChild(mountBox);
    screen.appendChild(heroSoft);
    root.appendChild(screen);

    App._current.exerciseId = id;
    App._current.exercise = exercise;
    App._current.instance = instance;
    App._current.sectionId = sectionId;
    App._current.series = series;
    App._current.repeat = !!params.repeat || isRepeatSeries(state, series);
    App._current.mixedMeta = pendingMixedMeta;
    App._current.lastReward = null;
    try { screen.setAttribute("data-repeat", App._current.repeat ? "true" : "false"); } catch (eRep) {}

    var finished = false;

    var startAttempts = (series && typeof series.attempts === "number" && series.attempts > 0) ? Math.floor(series.attempts) : 0;
    var api = F.ExerciseUI.create({
      mount: mountBox,
      exercise: exercise,
      instance: instance,
      abacus: sectionId !== "c",
      countAlong: sectionId !== "c",
      initialErrors: startAttempts,
      onWrong: function (errors) {
        try {
          var nErr = Math.max(0, Number(errors) || 0);
          if (state.series && typeof state.series === "object") state.series.attempts = nErr;
          if (series && typeof series === "object") series.attempts = nErr;
          F.Storage.save(state);
          App._streak = 0;
          if (nErr > 0) {
            var wcycle = SITUATION_CYCLES.wrong;
            var wsit = wcycle[(nErr - 1) % wcycle.length];
            var wline = pickLine(wsit);
            var softText = "";
            if (wline && wline.text) softText = "Герасим: " + wline.text;
            var hline = null;
            var hsit = null;
            if (nErr >= 2) {
              var hcycle = SITUATION_CYCLES.hint;
              hsit = hcycle[(nErr - 2) % hcycle.length];
              hline = pickLine(hsit);
              if (hline && hline.text) softText += " Подсказка: " + hline.text;
            }
            if (softText) {
              heroSoft.textContent = softText;
              if (wline && wline.pirat) heroSoft.setAttribute("data-pirat-line", wline.pirat);
              else heroSoft.removeAttribute("data-pirat-line");
              heroSoft.hidden = false;
            }
            playSound("soft");
            if (nErr >= 2 && hline) playSituationAudio(hline.situation || hsit);
            else if (wline) playSituationAudio(wline.situation || wsit);
            else playDogCategory(nErr % 2 === 0 ? "sigh_soft" : "sniff");
          }
        } catch (eW) {}
      },
      audio: {
        say: function (text, opts) {
          var s = App._state && App._state.settings;
          if (s && s.voice === false) return;
          speak(text, opts);
        }
      },
      onComplete: function (res) {
        if (finished) return;
        finished = true;
        res = res || {};
        var out;
        try {
          var resErrors = (typeof res.errors === "number" && isFinite(res.errors) && res.errors >= 0)
            ? Math.floor(res.errors)
            : (res.firstTry ? 0 : 1);
          out = F.Progress.completeExercise(state, id, !!res.firstTry, App._now(), resErrors);
        } catch (err) {
          out = { amount: 0, firstCompletion: false, sectionCompleted: false, prize: null, unlockedZones: [] };
        }
        // M9-3: медаль рубежа 5/10/15/20 (один раз на уровень; 25-е — приз раздела как раньше)
        var earnedLevel = null;
        try {
          if (F.Fun && typeof F.Fun.levelForCount === "function" && F.Progress && typeof F.Progress.countCompleted === "function") {
            var doneCount = F.Progress.countCompleted(state, sectionId);
            var lvl = F.Fun.levelForCount(doneCount);
            if (lvl) {
              if (!Array.isArray(state.medals)) state.medals = [];
              var medalId = F.Fun.medalId(sectionId, lvl.level);
              if (state.medals.indexOf(medalId) === -1) {
                state.medals.push(medalId);
                earnedLevel = {
                  sectionId: sectionId,
                  level: lvl.level,
                  medal: medalId,
                  title: lvl.title,
                  line: lvl.line,
                  fresh: true
                };
                App._pendingLevelScene = earnedLevel;
              }
            }
          }
        } catch (eMed) {}
        try { F.Storage.save(state); } catch (e) {}
        updateCoins();
        if (out && Array.isArray(out.pendingCoins) && out.pendingCoins.length) {
          var pcFirstId = out.pendingCoins[0].id;
          var pcGroupBase = pcFirstId.replace(/:\d+$/, "");
          try {
            renderCoinLayer({
              spawnGroup: { base: pcGroupBase, total: out.amount, pieces: out.pieces || [], ids: out.pendingCoins.map(function (c) { return c.id; }) },
              spawnId: out.pendingCoin ? out.pendingCoin.id : null
            });
          } catch (eCoin) {}
        } else if (out && out.pendingCoin) {
          try { renderCoinLayer({ spawnId: out.pendingCoin.id }); } catch (eCoin2) {}
        }
        App._current.lastReward = out;
        App._current.finishedResult = res;

        try { screen.classList.add("is-solved"); } catch (eSol) {}
        clear(rewardBox);
        rewardBox.hidden = false;
        var celActions = mountBox.querySelector(".fg-celebrate-actions");
        if (celActions) {
          var celNext = celActions.querySelector(".fg-next");
          if (celNext) celActions.insertBefore(rewardBox, celNext);
          else celActions.appendChild(rewardBox);
        } else {
          screen.appendChild(rewardBox);
        }
        var amountText;
        if (out.amount > 0) amountText = "+" + out.amount + " " + coinWord(out.amount);
        else amountText = "0 монеток";
        if (!out.amount && !out.firstCompletion) amountText = "0 монеток — это повтор";
        else if (!out.amount && out.firstCompletion && out.errors >= 2) amountText = "0 монеток — были ошибки, в другой раз получится больше!";
        var rewardLineText = amountText;
        if (out.amount > 0) rewardLineText += " — нажми на монетку!";
        rewardBox.appendChild(make("div", { cls: "app-reward-line", testid: "exercise-reward-text", text: rewardLineText }));
        rewardBox.appendChild(make("div", { cls: "app-reward-balance", testid: "exercise-reward-balance", text: "В копилке: " + coins() + " " + coinWord(coins()) }));
        if (out.sectionCompleted) {
          var ptext = out.prize ? ("Раздел пройден! Приз: " + out.prize.name) : "Раздел пройден!";
          if (out.unlockedZones && out.unlockedZones.length) ptext += " Открылись новые зоны!";
          rewardBox.appendChild(make("div", { cls: "app-reward-prize", testid: "exercise-prize-note", text: ptext }));
        }
        if (heroSoft) heroSoft.hidden = true;
        if (pendingMixedMeta && pendingMixedMeta.signature) {
          if (!Array.isArray(App._mixedHistory)) App._mixedHistory = [];
          App._mixedHistory.push(pendingMixedMeta);
          if (App._mixedHistory.length > 20) App._mixedHistory = App._mixedHistory.slice(-20);
        }
        if (res.firstTry) App._streak = (App._streak || 0) + 1;
        else App._streak = 0;
        try { appendStreakStrip(mountBox, App._streak); } catch (eStrip) {}
        try { maybePiratOnAnswer(); } catch (ePirat) {}
        try { maybeGerasimOnAnswer({ milestone: !!(App._pendingLevelScene || (out && out.sectionCompleted)) }); } catch (eGer) {}
        var ccycle = SITUATION_CYCLES.correct;
        var csit = ccycle[App._correctCycle % ccycle.length];
        App._correctCycle++;
        var cline = pickLine(csit);
        if (cline && cline.text) {
          rewardBox.setAttribute("data-hero-line", "Герасим: " + cline.text);
          rewardBox.setAttribute("data-pirat-line", cline.pirat ? String(cline.pirat) : "");
        }
        var streakSit = null;
        var sline = null;
        if (App._streak === 3 || App._streak === 5) {
          streakSit = App._streak === 3 ? "streak_3" : "streak_5";
          sline = pickLine(streakSit);
          if (sline && sline.text) {
            rewardBox.setAttribute("data-streak-line", "Герасим: " + sline.text);
            rewardBox.setAttribute("data-streak-pirat-line", sline.pirat ? String(sline.pirat) : "");
          }
        }
        playSound("correct");
        if (sline) playSituationAudio(sline.situation || streakSit);
        else if (cline) playSituationAudio(cline.situation || csit);
        if (out && out.amount >= 20) speak("Двадцать монеток!", { queue: true });
        else if (out && out.amount >= 10) speak("Десять монеток!", { queue: true });
      },
      onExit: function () {
        App._exerciseApi = null;
        try { F.Storage.save(state); } catch (e) {}
        App.showScreen("sections");
      },
      onNext: function () {
        App.advanceSeries();
      }
    });
    App._exerciseApi = api;
    try { maybePiratOnTask(id); } catch (ePT) {}
  };

  // «Покормим?» после пройденного раздела — на экране приза, а не между заданиями.
  function appendCareSuggestion(card, taskCount) {
    var state = App._state;
    if (!careReady() || typeof F.Care.afterTaskSuggestion !== "function") return false;
    var suggestion = null;
    try {
      suggestion = F.Care.afterTaskSuggestion(state, { taskCount: taskCount, every: 3, later: !!App._careSuggestionLater });
    } catch (eSug) { suggestion = null; }
    if (!suggestion || !suggestion.show) return false;
    playVoiceKey("short_feed_question");
    var sugBox = make("div", { cls: "care-suggestion", testid: "care-suggestion" });
    sugBox.appendChild(make("p", { cls: "care-suggestion-text", testid: "care-suggestion-text", text: suggestion.message || "Покормим? Питомцы будут рады!" }));
    var sugActions = make("div", { cls: "care-actions" });
    sugActions.appendChild(make("button", {
      cls: "care-btn care-btn--primary care-btn--small",
      testid: "care-suggestion-feed",
      text: "Покормить",
      attrs: { type: "button" },
      on: {
        click: function () {
          var targetAnimal = suggestion.animalId || (suggestion.animals && suggestion.animals[0]);
          var zoneId = "pen";
          try {
            var listA = F.Care.ANIMALS || [];
            for (var qa = 0; qa < listA.length; qa++) if (listA[qa].id === targetAnimal) zoneId = listA[qa].zoneId;
          } catch (eZA) {}
          App.openCare(zoneId);
        }
      }
    }));
    sugActions.appendChild(make("button", {
      cls: "care-btn care-btn--later care-btn--small",
      testid: "care-suggestion-later",
      text: "Позже",
      attrs: { type: "button" },
      on: {
        click: function () {
          App._careSuggestionLater = true;
          sugBox.hidden = true;
          var msg = "Потом покормим — питомцы сыты и просто соскучились.";
          try {
            var laterRes = F.Care.afterTaskSuggestion(state, { taskCount: taskCount, every: 3, later: true });
            if (laterRes && laterRes.message) msg = laterRes.message;
          } catch (eL) {}
          toast(msg);
        }
      }
    }));
    sugBox.appendChild(sugActions);
    card.appendChild(sugBox);
    return true;
  }

  // Курс пройден, когда пройдены все линейные разделы (n1…e); раздел f («Случайные примерчики»)
  // всегда доступен и курс не блокирует.
  function isCourseComplete(state) {
    var secs = Array.isArray(F.Content.sections) ? F.Content.sections : [];
    var linear = 0;
    for (var i = 0; i < secs.length; i++) {
      var s = secs[i];
      if (!s || !s.id || s.alwaysAvailable === true || s.available === false) continue;
      linear++;
      var need = (typeof s.levelsCount === "number" && s.levelsCount > 0) ? s.levelsCount : 25;
      if (F.Progress.countCompleted(state, s.id) < need) return { done: false, total: 0 };
    }
    if (!linear) return { done: false, total: 0 };
    var total = 0;
    for (var j = 0; j < secs.length; j++) {
      var sj = secs[j];
      if (!sj || !sj.id || sj.alwaysAvailable === true || sj.available === false) continue;
      total += (typeof sj.levelsCount === "number" && sj.levelsCount > 0) ? sj.levelsCount : 25;
    }
    return { done: true, total: total };
  }

  // ============================================================
  // Экран: приз раздела
  // ============================================================

  App.renderPrize = function (root, params) {
    params = params || {};
    var state = App._state;
    App._careSuggestionLater = false;
    var sectionId = params.sectionId || "a";
    var meta = F.Progress.getSectionMeta(sectionId) || {};
    var prize = params.prize || meta.prize || F.Progress.getPrize(sectionId) || { name: "Приз раздела" };
    var zones = [];
    if (Array.isArray(params.unlockedZones) && params.unlockedZones.length) {
      zones = params.unlockedZones.slice();
    } else if (Array.isArray(meta.opensZones)) {
      for (var i = 0; i < meta.opensZones.length; i++) {
        if (Array.isArray(state.unlockedZones) && state.unlockedZones.indexOf(meta.opensZones[i]) >= 0) zones.push(meta.opensZones[i]);
      }
    }

    var screen = make("main", { cls: "app-screen app-prize", testid: "screen-prize" });
    screen.appendChild(makeBackdrop("prize-bg", "ui/gerasim_joy"));
    screen.appendChild(topbar({
      title: "Приз раздела",
      backTestid: "prize-back-btn",
      backText: "Назад",
      backFn: function () { App.showScreen("sections"); },
      coinsTestid: "prize-coins"
    }));

    var card = make("section", { cls: "app-card prize-card" });
    card.appendChild(make("div", { cls: "prize-medal", attrs: { "aria-hidden": "true" }, text: "★" }));
    var courseInfo = isCourseComplete(state);
    var isCourseDone = courseInfo.done;
    var titleText = isCourseDone
      ? "Курс пройден!"
      : ((params.alreadyDone && !params.fresh)
        ? ("Раздел «" + (meta.letter || sectionId) + "» уже пройден!")
        : "Раздел пройден! Твой приз:");
    card.appendChild(make("h2", { cls: "prize-title", testid: "prize-title", text: titleText }));
    if (isCourseDone) {
      card.appendChild(make("p", { cls: "prize-course-done", testid: "prize-course-done", text: "Все " + courseInfo.total + " заданий курса позади! Герасим и Пират гордятся тобой." }));
    }
    card.appendChild(make("div", { cls: "prize-name", testid: "prize-name", text: prize.name }));
    if (prize.zone) {
      var z = zoneInfo(prize.zone);
      card.appendChild(make("p", { cls: "prize-note", text: "Приз ждёт на ферме: " + (z ? z.name : prize.zone) }));
    }
    if (zones.length) {
      var names = [];
      for (var j = 0; j < zones.length; j++) {
        var zi = zoneInfo(zones[j]);
        names.push(zi ? zi.name : zones[j]);
      }
      card.appendChild(make("p", { cls: "prize-zones", testid: "prize-zones", text: "Открылись новые зоны: " + names.join(", ") }));
    }
    appendCareSuggestion(card, (meta && meta.levelsCount) || 25);
    card.appendChild(make("div", { cls: "app-row app-row-center" }, [
      btn("К заданиям", { testid: "prize-sections-btn", on: { click: function () { App.showScreen("sections"); } } }),
      btn("На ферму", { testid: "prize-farm-btn", cls: "app-btn-primary", on: { click: function () { App.showScreen("farm"); } } }),
      btn("В альбом", { testid: "prize-album-btn", cls: "app-btn-soft", on: { click: function () { App.showScreen("album"); } } })
    ]));
    screen.appendChild(card);
    root.appendChild(screen);
    playSound("prize");
    showHeroScene({
      situation: isCourseDone ? "section_done_2" : "section_done_1",
      portrait: "joy",
      title: isCourseDone ? "Курс пройден!" : "Приз: " + prize.name,
      buttonText: "Дальше",
      testid: "hero-scene-prize"
    });
    try { showPirat("peek", { silent: true }); } catch (ePiratPrize) {}
  };

  // ============================================================
  // Экран: альбом (звери, призы, покупки) — заготовка M2
  // ============================================================

  App.renderAlbum = function (root) {
    var state = App._state;
    try { if (careReady() && typeof F.Care.ensure === "function") F.Care.ensure(state); } catch (e0c) {}
    var screen = make("main", { cls: "app-screen app-album", testid: "screen-album" });
    screen.appendChild(topbar({
      title: "Альбом",
      backTestid: "album-back-btn",
      backText: "Назад",
      backFn: function () { App.showScreen("farm"); },
      coinsTestid: "album-coins"
    }));

    var items = catalogItems();

    // --- звери ---
    var animalsBox = make("section", { cls: "app-card album-section", testid: "album-animals" });
    animalsBox.appendChild(make("h2", { cls: "album-title", text: "Мои звери" }));
    var animalsGrid = make("div", { cls: "album-grid" });
    var animalsCount = 0;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || it.kind !== "animal") continue;
      var n = 0;
      try { n = F.Economy.ownedCount(state, it.id); } catch (e0) { n = 0; }
      if (n <= 0) continue;
      animalsCount++;
      var albumStage = animalGrowthStage(it.id, state);
      var card = make("article", {
        cls: "album-card album-animal " + rarityClass(it.rarity),
        testid: "album-animal-" + it.id,
        attrs: { "data-item-id": it.id, "data-owned": String(n), "data-limit": String(it.limit || 1), "data-stage": albumStage }
      });
      var topRow = make("div", { cls: "album-animal-top" });
      var infoCol = make("div", { cls: "album-animal-info" });
      var albumKey = animalSpriteKeyForState(it, state);
      var src = spriteAsset(albumKey);
      if (src) {
        var albAttrs = { src: src, alt: "", "data-sprite": albumKey || "", "data-stage": albumStage };
        var asc = 1;
        try { asc = F.Farm && typeof F.Farm.animalDisplayScale === "function" ? F.Farm.animalDisplayScale(it.id) : 1; } catch (eAsc) { asc = 1; }
        albAttrs.style = "--asc:" + String(asc);
        topRow.appendChild(make("img", { cls: "album-thumb", attrs: albAttrs }));
      } else {
        topRow.appendChild(make("div", { cls: "album-token shop-token-animal", attrs: { "aria-hidden": "true" }, text: kindTokenLetter("animal") }));
      }
      infoCol.appendChild(make("div", { cls: "album-name", text: it.name }));
      var cntText = typeof it.limit === "number" && it.limit > 1
        ? ("×" + n + " · куплено " + n + " из " + it.limit)
        : ("×" + n);
      infoCol.appendChild(make("div", { cls: "album-count", testid: "album-animal-count-" + it.id, text: cntText }));
      if (careReady()) {
        var rec = F.Care.getAnimal(state, it.id);
        var stageText = F.Care.stageName(rec.stage);
        var stageRow = make("div", { cls: "album-care-row" });
        stageRow.appendChild(make("span", {
          cls: "care-stage" + (rec.stage === 1 ? " care-stage--teen" : (rec.stage === 2 ? " care-stage--adult" : " care-stage--baby")),
          testid: "album-animal-stage-" + it.id,
          text: "Стадия: " + stageText
        }));
        if (rec.accessory) {
          var accGlyph = ANIMAL_UPGRADE_GLYPHS[rec.accessory] || "🐾";
          stageRow.appendChild(make("span", {
            cls: "care-accessory",
            testid: "album-accessory-current-" + it.id,
            text: accGlyph + " " + animalUpgradeName(rec.accessory)
          }));
        }
        infoCol.appendChild(stageRow);
        infoCol.appendChild(make("div", {
          cls: "album-care-desc",
          testid: "album-animal-desc-" + it.id,
          text: F.Care.describe(state, it.id)
        }));
      }
      topRow.appendChild(infoCol);
      card.appendChild(topRow);
      if (careReady()) {
        var rec2 = F.Care.getAnimal(state, it.id);
        var cardChips = make("div", { cls: "care-cards-row album-care-chips" });
        var maxCards = Math.max(3, rec2.cards);
        for (var ch = 1; ch <= maxCards; ch++) {
          cardChips.appendChild(make("span", {
            cls: "care-card-chip" + (rec2.cards >= ch ? " is-unlocked" : ""),
            testid: "album-card-" + it.id + "-" + ch,
            text: "Карточка " + ch
          }));
        }
        var tricks = [
          { id: "trick_bell", name: "Колокольчик-трюк", need: 1 },
          { id: "trick_bow", name: "Бантик-трюк", need: 2 }
        ];
        for (var tr = 0; tr < tricks.length; tr++) {
          var td = tricks[tr];
          cardChips.appendChild(make("span", {
            cls: "care-trick-badge" + (rec2.cards >= td.need ? "" : " is-locked"),
            testid: "album-trick-" + it.id + "-" + td.id,
            text: rec2.cards >= td.need ? td.name : td.name + " (скоро)"
          }));
        }
        card.appendChild(cardChips);
        var rec = rec2;

        var ownedAccessories = [];
        try {
          var ups = F.Care.listAnimalUpgrades();
          for (var ua = 0; ua < ups.length; ua++) {
            if (!ups[ua].accessory) continue;
            var ownCount = 0;
            try { ownCount = F.Economy.ownedCount(state, ups[ua].id); } catch (eOC) { ownCount = 0; }
            if (ownCount > 0) ownedAccessories.push(ups[ua]);
          }
        } catch (eUps) {}
        if (ownedAccessories.length) {
          var accRow = make("div", { cls: "album-accessory-row" });
          for (var ac = 0; ac < ownedAccessories.length; ac++) {
            (function (upg, animalId) {
              var isOn = rec.accessory === upg.id;
              var upgGlyph = ANIMAL_UPGRADE_GLYPHS[upg.id] || "🐾";
              accRow.appendChild(make("button", {
                cls: "app-btn app-btn-soft album-accessory-btn" + (isOn ? " is-active" : ""),
                testid: "album-accessory-" + animalId + "-" + upg.id,
                text: (isOn ? "Снять: " : "Надеть: ") + upgGlyph + " " + upg.name,
                attrs: { type: "button", "aria-pressed": isOn ? "true" : "false" },
                on: {
                  click: function () {
                    var resA = F.Care.setAccessory(state, animalId, isOn ? null : upg.id);
                    if (resA && resA.ok) {
                      try { F.Storage.save(state); } catch (eSave) {}
                      toast(isOn ? "Аксессуар снят" : "Надето: " + upg.name);
                      App.showScreen("album");
                    } else {
                      toast("Этот аксессуар ещё не куплен");
                    }
                  }
                }
              }));
            })(ownedAccessories[ac], it.id);
          }
          card.appendChild(accRow);
        }
      }
      animalsGrid.appendChild(card);
    }
    if (!animalsCount) {
      animalsBox.appendChild(make("p", { cls: "adults-note", text: "Пока в альбоме нет зверей." }));
    } else {
      animalsBox.appendChild(animalsGrid);
    }
    screen.appendChild(animalsBox);

    // --- призы (6 карточек) ---
    var prizesBox = make("section", { cls: "app-card album-section", testid: "album-prizes" });
    prizesBox.appendChild(make("h2", { cls: "album-title", text: "Призы" }));
    var prizesGrid = make("div", { cls: "album-grid album-prizes-grid" });
    var prizes = catalogPrizes();
    for (var p = 0; p < prizes.length; p++) {
      (function (pr) {
        if (!pr || !pr.id) return;
        var got = Array.isArray(state.prizes) && state.prizes.indexOf(pr.id) >= 0;
        var pcard = make("article", {
          cls: "album-prize rarity-pamyat " + (got ? "is-received" : "is-not-received"),
          testid: "album-prize-" + pr.id,
          attrs: { "data-prize-id": pr.id, "data-received": got ? "true" : "false" }
        });
        pcard.appendChild(make("div", { cls: "album-medal", attrs: { "aria-hidden": "true" }, text: "★" }));
        pcard.appendChild(make("div", { cls: "album-name", text: pr.name }));
        var z = zoneInfo(pr.zoneId);
        pcard.appendChild(make("div", { cls: "album-prize-where", text: "Раздел «" + sectionLetterOf(pr.sectionId) + "»" + (z ? " · " + z.name : "") }));
        pcard.appendChild(make("div", {
          cls: "album-prize-status " + (got ? "is-received" : "is-not-received"),
          testid: "album-prize-status-" + pr.id,
          text: got ? "Получен" : "Не получен"
        }));
        prizesGrid.appendChild(pcard);
      })(prizes[p]);
    }
    prizesBox.appendChild(prizesGrid);
    screen.appendChild(prizesBox);

    // --- медали и звёзды рубежей 5/10/15/20 (M9-3) ---
    var medalsBox = make("section", { cls: "app-card album-section", testid: "album-medals" });
    medalsBox.appendChild(make("h2", { cls: "album-title", text: "Медали и звёзды" }));
    var medalList = (F.Fun && typeof F.Fun.cleanMedals === "function")
      ? F.Fun.cleanMedals(state.medals)
      : (Array.isArray(state.medals) ? state.medals.slice() : []);
    if (!medalList.length) {
      medalsBox.appendChild(make("p", { cls: "adults-note", testid: "album-medals-empty", text: "Пока нет медалей" }));
    } else {
      var medalGrid = make("div", { cls: "album-medals-grid" });
      for (var mi = 0; mi < medalList.length; mi++) {
        (function (mid) {
          var parts = (F.Fun && F.Fun.parseMedal) ? F.Fun.parseMedal(mid) : null;
          if (!parts) return;
          var mName = (F.Fun && F.Fun.medalName) ? F.Fun.medalName(mid) : mid;
          var mCard = make("article", {
            cls: "album-medal-card" + (parts.level % 2 === 0 ? " is-star" : " is-medal"),
            testid: "album-medal-" + mid.replace(":", "-"),
            attrs: { "data-medal": mid, "data-level": String(parts.level), "data-section": parts.sectionId }
          });
          mCard.appendChild(make("div", { cls: "album-medal-badge", attrs: { "aria-hidden": "true" }, text: "★" }));
          var mInfo = make("div", { cls: "album-medal-info" });
          mInfo.appendChild(make("div", { cls: "album-medal-name", text: mName }));
          mInfo.appendChild(make("div", { cls: "album-medal-where", text: "Раздел «" + sectionLetterOf(parts.sectionId) + "» · уровень " + parts.level }));
          mCard.appendChild(mInfo);
          medalGrid.appendChild(mCard);
        })(medalList[mi]);
      }
      medalsBox.appendChild(medalGrid);
    }
    screen.appendChild(medalsBox);

    // --- покупки (не-звери) ---
    var ownedBox = make("section", { cls: "app-card album-section", testid: "album-owned" });
    ownedBox.appendChild(make("h2", { cls: "album-title", text: "Куплено для фермы" }));
    var ownedWrap = make("div", { cls: "app-owned-badges album-owned-list" });
    var ownedOther = 0;
    for (var j = 0; j < items.length; j++) {
      var oit = items[j];
      if (!oit || !oit.id || oit.kind === "animal") continue;
      var on = 0;
      try { on = F.Economy.ownedCount(state, oit.id); } catch (e1) { on = 0; }
      if (on <= 0) continue;
      ownedOther++;
      var ownGlyph = itemIconGlyph(oit);
      ownedWrap.appendChild(make("span", {
        cls: "app-badge app-badge-" + (oit.kind || "upgrade"),
        testid: "album-owned-" + oit.id,
        text: (ownGlyph ? ownGlyph + " " : "") + oit.name + " ×" + on
      }));
    }
    if (!ownedOther) {
      ownedBox.appendChild(make("p", { cls: "adults-note", text: "Купленные постройки, лакомства и декор появятся здесь." }));
    } else {
      ownedBox.appendChild(ownedWrap);
    }
    screen.appendChild(ownedBox);

    root.appendChild(screen);
  };

  // ============================================================
  // Экран: настройки
  // ============================================================

  App.renderSettings = function (root) {
    var state = App._state;
    if (!state.settings || typeof state.settings !== "object") {
      state.settings = { sound: true, voice: true, reducedMotion: false, noDanger: false };
    }
    var s = state.settings;
    var screen = make("main", { cls: "app-screen app-settings", testid: "screen-settings" });
    screen.appendChild(topbar({
      title: "Настройки",
      backTestid: "settings-back-btn",
      backText: "Назад",
      backFn: function () { App.showScreen("menu"); },
      coins: false
    }));

    var list = make("section", { cls: "settings-list" });

    function toggleRow(key, testid, title, note) {
      if (typeof s[key] !== "boolean") s[key] = false;
      var row = make("div", { cls: "settings-row" });
      row.appendChild(make("div", { cls: "settings-info" }, [
        make("div", { cls: "settings-name", text: title }),
        make("div", { cls: "settings-note", text: note })
      ]));
      var label = make("span", { cls: "app-switch-text", text: s[key] ? "Вкл" : "Выкл" });
      var knob = make("span", { cls: "app-switch-knob", attrs: { "aria-hidden": "true" } });
      var sw = make("button", {
        cls: "app-switch" + (s[key] ? " is-on" : ""),
        testid: testid,
        attrs: { type: "button", role: "switch", "aria-checked": s[key] ? "true" : "false", "aria-label": title }
      }, [knob, label]);
      sw.addEventListener("click", function () {
        s[key] = !s[key];
        sw.setAttribute("aria-checked", s[key] ? "true" : "false");
        sw.classList.toggle("is-on", !!s[key]);
        label.textContent = s[key] ? "Вкл" : "Выкл";
        applyReducedMotionClass();
        try { F.Storage.save(state); } catch (e) {}
        var A = audioApi();
        if (key === "sound") {
          if (s.sound) {
            playSound("correct");
            playDogCategory("bark_happy");
          } else if (A && typeof A.stopDog === "function") {
            try { A.stopDog(); } catch (eS) {}
          }
        } else if (key === "voice") {
          if (s.voice) playVoiceKey("short_verno");
          else if (A && typeof A.stopVoice === "function") {
            try { A.stopVoice(); } catch (eV) {}
          }
        }
      });
      row.appendChild(sw);
      list.appendChild(row);
    }

    toggleRow("sound", "set-sound", "Звуки фермы и Пирата", "Мягкие сигналы, лай и сопение Пирата");
    toggleRow("voice", "set-voice", "Голос Герасима", "Реплики и похвала голосом Герасима");

    // M11-C В12: полноэкранный режим — не настройка-флаг (браузер требует жест),
    // а кнопка-действие; состояние подписываем по факту фулскрина
    (function () {
      var row = make("div", { cls: "settings-row" });
      row.appendChild(make("div", { cls: "settings-info" }, [
        make("div", { cls: "settings-name", text: "На весь экран" }),
        make("div", { cls: "settings-note", text: "Браузерные панели прячутся; выход — Esc или кнопка снова" })
      ]));
      var fsBtn = make("button", {
        cls: "app-btn app-btn-soft",
        testid: "settings-fullscreen",
        text: isGameFullscreen() ? "Обычный экран" : "На весь экран",
        attrs: { type: "button" },
        on: {
          click: function () {
            if (isGameFullscreen()) exitGameFullscreen();
            else requestGameFullscreen();
            setTimeout(function () {
              try { fsBtn.textContent = isGameFullscreen() ? "Обычный экран" : "На весь экран"; } catch (e) {}
            }, 300);
          }
        }
      });
      row.appendChild(fsBtn);
      list.appendChild(row);
    })();
    toggleRow("reducedMotion", "set-motion", "Меньше движения", "Животные стоят на месте, анимации короче");
    toggleRow("noDanger", "set-danger", "Без опасностей", "Спокойный режим без пугающих сцен");

    var settingsVer = appVersion();
    var verRow = make("div", { cls: "settings-row settings-row-version", testid: "settings-version" });
    verRow.appendChild(make("div", { cls: "settings-info" }, [
      make("div", { cls: "settings-name", testid: "settings-version-text", text: "Версия: " + (settingsVer || "—") }),
      make("div", { cls: "settings-note", text: "Ферма Герасима" })
    ]));
    list.appendChild(verRow);

    screen.appendChild(list);
    screen.appendChild(make("p", { cls: "settings-hint", text: "Настройки сохраняются сразу." }));
    root.appendChild(screen);
  };

  // ============================================================
  // Экран: «Взрослым»
  // ============================================================

  App.renderAdults = function (root) {
    var screen = make("main", { cls: "app-screen app-adults", testid: "screen-adults" });
    screen.appendChild(topbar({
      title: "Взрослым",
      backTestid: "adults-back-btn",
      backText: "Назад",
      backFn: function () { App.showScreen("menu"); },
      coins: false
    }));

    var msgBox = make("div", { cls: "app-msg", testid: "adults-msg", attrs: { role: "status" } });
    msgBox.hidden = true;

    var expArea = make("textarea", {
      cls: "adults-text",
      testid: "adults-export-text",
      attrs: { readonly: "readonly", rows: "6", "aria-label": "Текст экспорта сохранения" }
    });
    try { expArea.value = F.Storage.exportJSON(App._state); } catch (e) {}

    function copyText(text) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          var p = navigator.clipboard.writeText(text);
          if (p && typeof p.then === "function") {
            p.then(function () {
              showMsg(msgBox, "Сохранение скопировано в буфер обмена.", false);
            }, function () {
              fallbackCopy(text);
            });
          } else {
            showMsg(msgBox, "Сохранение скопировано.", false);
          }
          return;
        }
      } catch (e) {}
      fallbackCopy(text);
    }

    function fallbackCopy(text) {
      try {
        expArea.focus();
        expArea.select();
        var ok = false;
        if (typeof document.execCommand === "function") ok = document.execCommand("copy");
        showMsg(msgBox, ok ? "Сохранение скопировано." : "Текст уже в поле выше — его можно выделить и скопировать вручную.", false);
      } catch (e2) {
        showMsg(msgBox, "Текст уже в поле выше — его можно выделить и скопировать вручную.", false);
      }
    }

    function downloadJSON(text) {
      try {
        if (typeof Blob !== "function" || !window.URL || typeof window.URL.createObjectURL !== "function") {
          showMsg(msgBox, "Скачивание не поддерживается в этом браузере. Скопируй текст из поля выше.", true);
          return;
        }
        var blob = new Blob([text], { type: "application/json" });
        var url = window.URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = "ferma-gerasima-save.json";
        a.style.display = "none";
        document.body.appendChild(a);
        try { a.click(); } catch (e1) {}
        document.body.removeChild(a);
        setTimeout(function () {
          try { window.URL.revokeObjectURL(url); } catch (e2) {}
        }, 2000);
        showMsg(msgBox, "Файл сохранения скачивается.", false);
      } catch (e) {
        showMsg(msgBox, "Не получилось скачать файл. Скопируй текст из поля выше.", true);
      }
    }

    function importText(text) {
      try {
        var next = F.Storage.importJSON(String(text == null ? "" : text));
        App._state = next;
        if (!Array.isArray(next.pendingCoins)) next.pendingCoins = [];
        try { if (F.Farm && F.Farm.Placement) F.Farm.Placement.sync(next); } catch (e1) {}
        try { F.Storage.save(next); } catch (e2) {}
        updateCoins();
        renderCoinLayer();
        showMsg(msgBox, "Сохранение загружено! Монетки: " + F.Economy.balance(next) + ".", false);
        try { expArea.value = F.Storage.exportJSON(next); } catch (e3) {}
        return true;
      } catch (err) {
        showMsg(msgBox, "Не получилось загрузить сохранение: " + ((err && err.message) ? err.message : "неизвестная ошибка."), true);
        return false;
      }
    }

    // --- экспорт ---
    var exp = make("section", { cls: "app-card adults-card" });
    exp.appendChild(make("h2", { cls: "adults-title", text: "Экспорт сохранения" }));
    exp.appendChild(make("p", { cls: "adults-note", text: "Копия прогресса без имени и личных данных. Сохрани её, чтобы перенести игру." }));
    exp.appendChild(expArea);
    exp.appendChild(make("div", { cls: "app-row" }, [
      btn("Копировать", { testid: "adults-export-copy", on: { click: function () { copyText(expArea.value); } } }),
      btn("Скачать файл", { testid: "adults-export-download", cls: "app-btn-soft", on: { click: function () { downloadJSON(expArea.value); } } })
    ]));
    screen.appendChild(exp);

    // --- импорт ---
    var impArea = make("textarea", {
      cls: "adults-text",
      testid: "adults-import-text",
      attrs: { rows: "5", "aria-label": "Текст для импорта" }
    });
    var fileInput = make("input", {
      cls: "adults-file",
      testid: "adults-import-file",
      attrs: { type: "file", accept: ".json,application/json,text/plain" }
    });
    fileInput.addEventListener("change", function () {
      try {
        var f = fileInput.files && fileInput.files[0];
        if (!f) return;
        if (typeof FileReader !== "function") {
          showMsg(msgBox, "Чтение файла не поддерживается. Вставь текст сохранения в поле ниже.", true);
          return;
        }
        var reader = new FileReader();
        reader.onload = function () {
          impArea.value = String(reader.result || "");
          showMsg(msgBox, "Файл прочитан — нажми «Импортировать».", false);
        };
        reader.onerror = function () {
          showMsg(msgBox, "Не удалось прочитать файл. Попробуй ещё раз.", true);
        };
        reader.readAsText(f);
      } catch (e) {
        showMsg(msgBox, "Не удалось прочитать файл. Попробуй ещё раз.", true);
      }
    });
    var imp = make("section", { cls: "app-card adults-card" });
    imp.appendChild(make("h2", { cls: "adults-title", text: "Импорт сохранения" }));
    imp.appendChild(make("p", { cls: "adults-note", text: "Вставь текст сохранения ниже или выбери файл. Текущий прогресс заменится." }));
    imp.appendChild(impArea);
    imp.appendChild(fileInput);
    imp.appendChild(make("div", { cls: "app-row" }, [
      btn("Импортировать", { testid: "adults-import-btn", cls: "app-btn-primary", on: { click: function () { importText(impArea.value); } } })
    ]));
    screen.appendChild(imp);

    // --- сброс (двойное подтверждение) ---
    var resetBox = make("div", { cls: "adults-reset", testid: "adults-reset-box" });
    function renderResetStep(step) {
      clear(resetBox);
      if (step === 0) {
        resetBox.appendChild(btn("Сбросить прогресс", { testid: "adults-reset-btn", cls: "app-btn-danger", on: { click: function () { renderResetStep(1); } } }));
      } else if (step === 1) {
        resetBox.appendChild(make("p", { cls: "adults-confirm-text", testid: "adults-reset-q1", text: "Точно сбросить весь прогресс? Монетки, задания и покупки исчезнут." }));
        resetBox.appendChild(make("div", { cls: "app-row" }, [
          btn("Да, сбросить", { testid: "adults-reset-confirm1", cls: "app-btn-danger", on: { click: function () { renderResetStep(2); } } }),
          btn("Отмена", { testid: "adults-reset-cancel1", cls: "app-btn-soft", on: { click: function () { renderResetStep(0); } } })
        ]));
      } else {
        resetBox.appendChild(make("p", { cls: "adults-confirm-text", testid: "adults-reset-q2", text: "Последний вопрос: удалить сохранение навсегда? Отменить будет нельзя." }));
        resetBox.appendChild(make("div", { cls: "app-row" }, [
          btn("Да, удалить навсегда", { testid: "adults-reset-confirm2", cls: "app-btn-danger", on: { click: function () { doReset(); } } }),
          btn("Отмена", { testid: "adults-reset-cancel2", cls: "app-btn-soft", on: { click: function () { renderResetStep(0); } } })
        ]));
      }
    }
    function doReset() {
      try {
        var fresh = F.Storage.reset();
        App._state = fresh;
        try { if (F.Farm && F.Farm.Placement) F.Farm.Placement.sync(fresh); } catch (e1) {}
        try { F.Storage.save(fresh); } catch (e2) {}
        updateCoins();
        renderCoinLayer();
        showMsg(msgBox, "Прогресс сброшен. Можно начинать заново!", false);
        try { expArea.value = F.Storage.exportJSON(fresh); } catch (e3) {}
        renderResetStep(0);
      } catch (e) {
        showMsg(msgBox, "Не получилось сбросить. Попробуй ещё раз.", true);
      }
    }
    var rst = make("section", { cls: "app-card adults-card adults-danger" });
    rst.appendChild(make("h2", { cls: "adults-title", text: "Сброс прогресса" }));
    rst.appendChild(make("p", { cls: "adults-note", text: "Сначала можно сохранить копию. Сброс удалит монетки, задания и покупки." }));
    rst.appendChild(resetBox);
    screen.appendChild(rst);

    screen.appendChild(msgBox);
    root.appendChild(screen);
    renderResetStep(0);
  };

  App._debugMergeCoins = function (idA, idB) {
    if (!coinPhys || !coinPhys.items) return false;
    var a = null;
    for (var i = 0; i < coinPhys.items.length; i++) {
      if (coinPhys.items[i].coinId === idA || coinPhys.items[i].key === idA) { a = coinPhys.items[i]; break; }
    }
    if (!a) return false;
    var b = { key: idB, coinId: idB, r: COIN_BASE_R, x: a.x + 8, y: a.y + 8 };
    return mergeCoinsAt(a, b);
  };

  App._debugCoinRain = function (arg) {
    if (arg === "state") return rainDebugState();
    if (arg === "timeout") return rainReturnRest("timeout");
    if (arg === "finishDrop") return breakRainDrop();
    if (arg === "stop") { stopCoinRain(); updateCoins(); return rainDebugState(); }
    return startCoinRain(typeof arg === "number" ? arg : undefined);
  };

  App._debugCoinPhysics = function () {
    var list = [];
    if (coinPhys && coinPhys.items) {
      for (var i = 0; i < coinPhys.items.length; i++) {
        var it = coinPhys.items[i];
        list.push({ key: it.key, coinId: it.coinId, x: it.x, y: it.y, r: it.r, nominal: coinNominalOf(it), vx: it.vx, vy: it.vy, noDrift: !!it.noDrift });
      }
    }
    return { active: !!(coinPhys && coinPhys.running), coins: list };
  };

  App._debugGravityPair = function (opts) {
    opts = opts || {};
    var info = coinGravityPair(
      Number(opts.x1) || 0, Number(opts.y1) || 0, Number(opts.r1) || 24, Number(opts.m1) || 1,
      Number(opts.x2) || 0, Number(opts.y2) || 0, Number(opts.r2) || 24, Number(opts.m2) || 1
    );
    return info;
  };

  App._debugGravityConstants = function () {
    return {
      G: COIN_GRAVITY_G,
      rangeMult: COIN_GRAVITY_RANGE_MULT,
      maxAccel: COIN_GRAVITY_MAX_ACCEL,
      damping: COIN_GRAVITY_DAMPING,
      minDistFactor: COIN_GRAVITY_MIN_DIST_FACTOR,
      inertiaExp: COIN_MASS_INERTIA_EXP,
      restitution: COIN_SEPARATION_RESTITUTION,
      nudge: COIN_SEPARATION_NUDGE
    };
  };

  App._debugPlaceCoin = function (idOrKey, x, y, opts) {
    if (!coinPhys || !coinPhys.items) return false;
    opts = opts || {};
    for (var i = 0; i < coinPhys.items.length; i++) {
      var it = coinPhys.items[i];
      if (!it) continue;
      if (it.coinId === idOrKey || it.key === idOrKey) {
        it.x = Number(x);
        it.y = Number(y);
        it.vx = typeof opts.vx === "number" ? opts.vx : 0;
        it.vy = typeof opts.vy === "number" ? opts.vy : 0;
        if (opts.noDrift) it.noDrift = true;
        if (it.node && it.node.style) {
          it.node.style.left = it.x.toFixed(1) + "px";
          it.node.style.top = it.y.toFixed(1) + "px";
        }
        return true;
      }
    }
    return false;
  };

  App._debugPlaceRain = function (index, x, y, opts) {
    var rain = coinRain;
    if (!rain || !rain.active || !rain.items || !rain.items.length) return false;
    opts = opts || {};
    var idx = Math.max(0, Math.min(rain.items.length - 1, Math.floor(Number(index) || 0)));
    var it = rain.items[idx];
    if (!it || it.collected) return false;
    it.x = Number(x);
    it.y = Number(y);
    it.vx = typeof opts.vx === "number" ? opts.vx : 0;
    it.vy = typeof opts.vy === "number" ? opts.vy : 0;
    if (opts.noDrift) it.noDrift = true;
    if (it.node && it.node.style) {
      it.node.style.left = it.x.toFixed(1) + "px";
      it.node.style.top = it.y.toFixed(1) + "px";
    }
    return true;
  };

  App._debugStepRain = function (dt, steps) {
    var n = Math.max(1, Math.floor(Number(steps) || 1));
    var step = Number(dt) > 0 ? Number(dt) : 0.05;
    var merged = false;
    var rain = coinRain;
    if (!rain) return rainDebugState();
    for (var i = 0; i < n; i++) {
      var before = rain.items ? rain.items.length : 0;
      try { stepRainPhysics(rain, step); } catch (e) {}
      if (coinRain !== rain) break;
      if (rain.items && rain.items.length < before) merged = true;
    }
    var out = rainDebugState();
    out.merged = merged;
    return out;
  };

  App._debugPausePhysics = function () {
    try { stopCoinPhysics(); } catch (e) {}
    try { if (coinRain) stopRainPhysics(coinRain); } catch (e2) {}
    try { applyCoinPositions(); } catch (e3) {}
    return true;
  };

  App._debugStepCoins = function (dt, steps) {
    var n = Math.max(1, Math.floor(Number(steps) || 1));
    var step = Number(dt) > 0 ? Number(dt) : 0.05;
    var merged = false;
    for (var i = 0; i < n; i++) {
      merged = stepCoinPhysics(step);
      if (merged) break;
    }
    if (!merged) applyCoinPositions();
    return { merged: merged };
  };

  // M10: состояние падения/разлёта — куда нажать в тестах, чтобы не ждать таймер.
  App._debugFinishCoinDrop = function () {
    return burstCoinDrop();
  };

  App._debugCoinDrop = function () {
    var layer = App._coinLayer;
    var dropEl = layer ? layer.querySelector('[data-testid="pending-coin-drop"]') : null;
    var pieceEls = layer ? layer.querySelectorAll('[data-testid="pending-coin"]') : [];
    var st = App._state;
    return {
      phase: layer ? (layer.getAttribute("data-coin-phase") || "none") : "none",
      dropping: !!(coinBurst && coinBurst.phase === "drop"),
      dropVisible: !!dropEl,
      dropText: dropEl && dropEl.querySelector(".app-coin-face") ? dropEl.querySelector(".app-coin-face").textContent : null,
      dropTotal: layer ? Number(layer.getAttribute("data-drop-total") || 0) : 0,
      dropGroup: layer ? (layer.getAttribute("data-drop-group") || null) : null,
      pieceCount: pieceEls.length,
      pendingCount: st && Array.isArray(st.pendingCoins) ? st.pendingCoins.length : 0
    };
  };

  // M11-C В5: debug-хук строки-примера — состояние | 'show' a,b,c,x,y | 'expire' (завершить все)
  App._debugCoinFormula = function (mode, a, b, c, x, y) {
    if (mode === "show" || mode === "add") {
      var va = typeof a === "number" ? a : 1;
      var vb = typeof b === "number" ? b : 1;
      var vc = typeof c === "number" ? c : (va + vb);
      var vp = viewportSize();
      var entry = showCoinFormula(va, vb, vc, typeof x === "number" ? x : vp.w / 2, typeof y === "number" ? y : vp.h / 2);
      var st = coinFormulaState();
      st.shown = entry ? { id: entry.id, text: entry.text, x: entry.x, y: entry.y } : null;
      return st;
    }
    if (mode === "expire" || mode === "finish" || mode === "clear") {
      clearCoinFormulas();
      return coinFormulaState();
    }
    if (mode === "state") return coinFormulaState();
    return coinFormulaState();
  };

  App._debugCoinDragState = function () {
    var d = coinDrag;
    return {
      active: !!d,
      dragging: !!(d && d.dragging),
      held: !!(d && d.item && d.item.held),
      kind: d ? d.kind : null,
      coinId: d && d.info ? (d.info.coinId || null) : null,
      target: d && d.target ? d.target.coinId || null : null,
      overCounter: !!(d && d.overCounter),
      counterHighlight: !!(coinCounterHighlightEl && coinCounterHighlightEl.classList && coinCounterHighlightEl.classList.contains("is-coin-drop-target")),
      formulas: coinFormulaState()
    };
  };

  // M9-3: debug-хук Пирата — 'run' | 'peek' | 'clear' | 'tick' | состояние
  App._debugPirat = function (mode) {
    if (mode === "clear" || mode === "off") {
      removePiratLayer();
      return App._debugPiratState();
    }
    if (mode === "run" || mode === "peek") {
      showPirat(mode);
      return App._debugPiratState();
    }
    if (mode === "tick") {
      maybePiratOnAnswer();
      return App._debugPiratState();
    }
    return App._debugPiratState();
  };

  App._debugPiratState = function () {
    var layer = App._piratLayer;
    var out = {
      present: !!(layer && layer.parentNode),
      mode: layer ? layer.getAttribute("data-mode") : null,
      char: null,
      sound: layer ? layer.getAttribute("data-sound") : null,
      reduced: layer ? layer.getAttribute("data-reduced") === "true" : false,
      shows: App._piratShows || 0,
      answers: App._piratAnswers || 0,
      nextAt: App._piratNextAt || 0,
      lastAnswer: App._piratLastAnswer,
      activeTimer: !!App._piratTimer,
      duration: layer ? Number(layer.getAttribute("data-duration") || 0) : 0,
      roll: null
    };
    if (layer) {
      var im = layer.querySelector(".app-pirat-sprite");
      if (im) out.char = im.getAttribute("data-char");
    }
    return out;
  };

  App._debugPiratSet = function (opts) {
    opts = opts || {};
    if (typeof opts.answers === "number") App._piratAnswers = opts.answers;
    if (typeof opts.nextAt === "number") App._piratNextAt = opts.nextAt;
    if (typeof opts.shows === "number") App._piratShows = opts.shows;
    if (typeof opts.lastAnswer === "number") App._piratLastAnswer = opts.lastAnswer;
    return App._debugPiratState();
  };

  App._debugPiratRoll = function (seedKey) {
    return piratRoll(seedKey);
  };

  // M11-C В4: debug-хуки камео Герасима — 'show'/'peek'/'side' | 'clear' | 'tick' | состояние
  App._debugGerasim = function (kind) {
    if (kind === "clear" || kind === "off") {
      removeGerasimLayer();
      return App._debugGerasimState();
    }
    if (kind === "tick") {
      maybeGerasimOnAnswer();
      return App._debugGerasimState();
    }
    if (kind === "side") {
      showGerasim("side");
      return App._debugGerasimState();
    }
    if (kind === "peek" || kind === "show" || kind === undefined) {
      showGerasim("peek");
      return App._debugGerasimState();
    }
    return App._debugGerasimState();
  };

  App._debugGerasimState = function () {
    var layer = App._gerasimLayer;
    var out = {
      present: !!(layer && layer.parentNode),
      mode: layer ? layer.getAttribute("data-mode") : null,
      char: null,
      phrase: layer ? layer.getAttribute("data-sound") : (App._gerasimPhrase || null),
      phraseText: App._gerasimPhraseText || null,
      reduced: layer ? layer.getAttribute("data-reduced") === "true" : false,
      shows: App._gerasimShows || 0,
      answers: App._gerasimAnswers || 0,
      nextAt: App._gerasimNextAt || 0,
      lastAnswer: App._gerasimLastAnswer,
      skips: App._gerasimSkips || 0,
      activeTimer: !!App._gerasimTimer,
      duration: layer ? Number(layer.getAttribute("data-duration") || 0) : 0,
      liveLastAnswer: liveLast()
    };
    if (layer) {
      var im = layer.querySelector(".app-gerasim-sprite");
      if (im) out.char = im.getAttribute("data-char");
    }
    return out;
  };

  App._debugGerasimSet = function (opts) {
    opts = opts || {};
    if (typeof opts.answers === "number") App._gerasimAnswers = opts.answers;
    if (typeof opts.nextAt === "number") App._gerasimNextAt = opts.nextAt;
    if (typeof opts.shows === "number") App._gerasimShows = opts.shows;
    if (typeof opts.lastAnswer === "number") App._gerasimLastAnswer = opts.lastAnswer;
    if (typeof opts.skips === "number") App._gerasimSkips = opts.skips;
    if (typeof opts.liveLast === "number") App._liveLastAnswer = opts.liveLast;
    return App._debugGerasimState();
  };

  F.App = App;
})(window.Ferma = window.Ferma || {});
