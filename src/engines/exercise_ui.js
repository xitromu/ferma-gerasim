(function (F) {
  "use strict";

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function makeButton(cls, text, ariaLabel) {
    var b = el("button", cls, text);
    b.type = "button";
    if (ariaLabel) b.setAttribute("aria-label", ariaLabel);
    return b;
  }

  F.ExerciseUI = F.ExerciseUI || {};

  F.ExerciseUI.create = function (opts) {
    opts = opts || {};
    var mount = opts.mount;
    if (typeof mount === "string") mount = document.querySelector(mount);
    var instance = opts.instance || {};
    var exercise = opts.exercise || {};
    var onComplete = typeof opts.onComplete === "function" ? opts.onComplete : function () {};
    var onExit = typeof opts.onExit === "function" ? opts.onExit : function () {};
    var onNext = typeof opts.onNext === "function" ? opts.onNext : null;
    var onWrong = typeof opts.onWrong === "function" ? opts.onWrong : null;
    var audio = opts.audio || null;
    var abacusEnabled = opts.abacus === true;
    var countAlongEnabled = opts.countAlong !== false;
    var mode = instance.mode || "";
    var COUNT_LABEL = "🔊 Вслух";
    var COUNT_DEFAULT_MS = 420;

    function widgetName() {
      var visual = instance.visual;
      if (!visual && instance.widget && typeof instance.widget === "object") visual = instance.widget;
      return visual && visual.widget ? String(visual.widget) : "";
    }
    var wName = widgetName();
    var countable = countAlongEnabled && (wName === "W2" || wName === "W3" || wName === "W6");
    var initialErrors = Number(opts.initialErrors);
    if (!isFinite(initialErrors) || initialErrors < 0) initialErrors = 0;
    initialErrors = Math.floor(initialErrors);

    var state = {
      errors: initialErrors,
      attempts: 0,
      finished: false,
      busy: false,
      destroyed: false,
      exited: false,
      nextUsed: false,
      wrongIds: [],
      result: null
    };

    var root = el("section", "fg-exercise");
    root.setAttribute("data-mode", mode);
    if (exercise.id) root.setAttribute("data-exercise-id", String(exercise.id));

    // M9-3: персонаж-маскот задания (F.Fun.themeFor) — декоративный, клики не ловит
    var theme = null;
    if (F.Fun && typeof F.Fun.themeFor === "function") {
      try { theme = F.Fun.themeFor(exercise, instance); } catch (eTheme) { theme = null; }
    }
    if (theme) {
      root.setAttribute("data-mascot", String(theme.mascot));
      root.setAttribute("data-mascot-anim", String(theme.anim));
    }
    var mascot = null;
    var mascotWrap = null;
    if (theme) {
      mascotWrap = el("span", "fg-mascot-wrap fg-mascot-pop");
      mascotWrap.setAttribute("aria-hidden", "true");
      mascot = el("img", "fg-mascot fg-mascot-anim-" + String(theme.anim || "bounce"));
      mascot.setAttribute("alt", "");
      mascot.setAttribute("aria-hidden", "true");
      mascot.setAttribute("data-char", String(theme.mascot));
      mascot.setAttribute("data-anim", String(theme.anim || "bounce"));
      var mascotSrc = (F.Fun && typeof F.Fun.assetSrc === "function") ? F.Fun.assetSrc(theme.mascot) : null;
      if (mascotSrc) mascot.setAttribute("src", mascotSrc);
      try { mascot.style.setProperty("--fg-accent", String(theme.accent || "#f4a261")); } catch (eAcc) {}
      mascotWrap.appendChild(mascot);
      // M11-C В13: тап по декоративному маскоту зеркалит его (по виду животного, не по экземпляру)
      var species = (F.Fun && typeof F.Fun.mascotSpecies === "function") ? F.Fun.mascotSpecies(theme.mascot) : "";
      var flippable = species && F.Fun && typeof F.Fun.mascotFlippable === "function" && F.Fun.mascotFlippable(theme.mascot);
      if (flippable) {
        mascotWrap.classList.add("fg-mascot-tappable");
        mascotWrap.setAttribute("data-testid", "fg-mascot");
        mascotWrap.setAttribute("data-species", species);
        var applyFacing = function (f) {
          if (f !== "left" && f !== "right") f = "right";
          mascotWrap.setAttribute("data-facing", f);
          mascot.setAttribute("data-facing", f);
          if (f === "left") mascotWrap.classList.add("is-flipped");
          else mascotWrap.classList.remove("is-flipped");
        };
        applyFacing((F.App && typeof F.App.getMascotFacing === "function") ? F.App.getMascotFacing(species) : "right");
        mascotWrap.addEventListener("click", function (ev) {
          try { ev.preventDefault(); } catch (ePre) {}
          if (!F.App || typeof F.App.toggleMascotFacing !== "function") return;
          applyFacing(F.App.toggleMascotFacing(species));
        });
      }
    }

    var header = el("div", "fg-ex-header");
    var promptEl = el("div", "fg-prompt", instance.prompt || exercise.title || "");
    var controls = el("div", "fg-ex-controls");
    var countBtn = null;
    if (countable) {
      countBtn = makeButton("fg-btn fg-count-along", COUNT_LABEL, "Посчитать вслух");
      countBtn.setAttribute("data-testid", "count-along-btn");
      countBtn.setAttribute("aria-pressed", "false");
      controls.appendChild(countBtn);
    }
    var abacusBtn = null;
    if (abacusEnabled) {
      abacusBtn = makeButton("fg-btn fg-abacus-btn", "Счёты", "Открыть счёты");
      abacusBtn.setAttribute("data-testid", "exercise-abacus-btn");
      controls.appendChild(abacusBtn);
    }
    var repeatBtn = makeButton("fg-btn fg-repeat", "Повтор", "Повторить вопрос");
    var backBtn = makeButton("fg-btn fg-back", "Назад", "Выйти из упражнения");
    controls.appendChild(repeatBtn);
    controls.appendChild(backBtn);
    header.appendChild(promptEl);
    header.appendChild(controls);

    var feedback = el("div", "fg-feedback");
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    feedback.hidden = true;

    var hintBox = el("div", "fg-hint");
    hintBox.hidden = true;
    var hintAfter2 = el("div", "fg-hint-after2");
    var stepsBox = el("ol", "fg-steps");
    hintBox.appendChild(hintAfter2);
    hintBox.appendChild(stepsBox);

    var stage = el("div", "fg-stage");

    var celebrateBox = el("div", "fg-celebrate");
    celebrateBox.hidden = true;
    celebrateBox.setAttribute("role", "status");
    var celebrateHead = el("div", "fg-celebrate-head");
    var celebrateText = el("div", "fg-celebrate-text");
    var celebrateCoin = el("div", "fg-celebrate-coin");
    celebrateHead.appendChild(celebrateText);
    celebrateHead.appendChild(celebrateCoin);
    var nextBtn = makeButton("fg-next", "Дальше", "Перейти дальше");
    var celebrateActions = el("div", "fg-celebrate-actions");
    celebrateActions.appendChild(nextBtn);
    celebrateBox.appendChild(celebrateHead);
    celebrateBox.appendChild(celebrateActions);

    root.appendChild(header);
    root.appendChild(feedback);
    root.appendChild(hintBox);
    root.appendChild(stage);
    root.appendChild(celebrateBox);
    if (mascotWrap) root.appendChild(mascotWrap);

    if (mount) mount.appendChild(root);

    var engineApi = null;
    var engineInstance = {};
    for (var k in instance) {
      if (Object.prototype.hasOwnProperty.call(instance, k)) engineInstance[k] = instance[k];
    }
    if (mode === "choice" || mode === "multi") engineInstance.prompt = "";

    function say() {
      if (!audio || typeof audio.say !== "function") return;
      try {
        audio.say(instance.speech || instance.prompt || "");
      } catch (e) {
        // мягкая ошибка озвучки не ломает упражнение
      }
    }

    function sayQueued(text) {
      if (!text || !audio || typeof audio.say !== "function") return;
      try {
        audio.say(String(text), { queue: true });
      } catch (e) {
        // мягкая ошибка озвучки не ломает упражнение
      }
    }

    // ---------- M7-VIS: счёт вслух (W2/W3/W6) ----------

    var countAlong = { timer: null, active: false, targets: [] };

    function stopVoiceChannel() {
      try {
        if (audio && typeof audio.stop === "function") { audio.stop(); return; }
      } catch (e) {}
      try {
        if (F.Audio && typeof F.Audio.stopVoice === "function") F.Audio.stopVoice();
      } catch (e2) {}
    }

    function speakNumber(n) {
      if (!audio || typeof audio.say !== "function") return;
      try { audio.say(String(n)); } catch (e) {}
    }

    // Шаг подсчёта: с голосовым банком — по длительности клипа числа, без него — 420 мс
    function countStepMs(n) {
      var ms = COUNT_DEFAULT_MS;
      try {
        var v = window.FERMA_VOICE;
        var entry = v && v.manifest ? v.manifest["nums/" + n + "_nom"] : null;
        if (entry && typeof entry.duration === "number" && entry.duration > 0) {
          ms = Math.round(entry.duration * 1000) + 140;
          if (ms < COUNT_DEFAULT_MS) ms = COUNT_DEFAULT_MS;
          if (ms > 950) ms = 950;
        }
      } catch (e) {}
      return ms;
    }

    function countTargets() {
      var out = [];
      if (wName === "W2") {
        var filled = root.querySelectorAll(".fg-w2-filled");
        for (var i = 0; i < filled.length; i++) out.push(filled[i]);
      } else if (wName === "W6") {
        var groups = root.querySelectorAll(".fg-w6-group");
        for (var g = 0; g < groups.length; g++) {
          if (groups[g].getAttribute("data-empty") === "true") continue;
          var items = groups[g].querySelectorAll(".fg-item, .fg-dot");
          for (var k = 0; k < items.length; k++) out.push(items[k]);
        }
      } else if (wName === "W3") {
        var on = root.querySelectorAll(".fg-bead-on:not(.fg-bead-crossed)");
        for (var j = 0; j < on.length; j++) out.push(on[j]);
      }
      return out;
    }

    function clearCountMarks() {
      var marks = root.querySelectorAll(".fg-count-current, .fg-counted");
      for (var i = 0; i < marks.length; i++) {
        marks[i].classList.remove("fg-count-current");
        marks[i].classList.remove("fg-counted");
      }
    }

    function setCountButton(active) {
      if (!countBtn) return;
      countBtn.textContent = active ? "⏹ Стоп" : COUNT_LABEL;
      countBtn.classList.toggle("fg-count-active", !!active);
      countBtn.setAttribute("aria-pressed", active ? "true" : "false");
    }

    function stopCountAlong() {
      if (countAlong.timer) {
        try { clearTimeout(countAlong.timer); } catch (e) {}
        countAlong.timer = null;
      }
      var was = countAlong.active;
      countAlong.active = false;
      countAlong.targets = [];
      if (was) {
        clearCountMarks();
        setCountButton(false);
      }
    }

    function startCountAlong() {
      stopCountAlong();
      var targets = countTargets();
      if (!targets.length) return;
      stopVoiceChannel();
      countAlong.active = true;
      countAlong.targets = targets;
      setCountButton(true);
      var i = 0;
      function step() {
        if (state.destroyed || !countAlong.active) return;
        if (i > 0 && targets[i - 1]) {
          targets[i - 1].classList.remove("fg-count-current");
          targets[i - 1].classList.add("fg-counted");
        }
        if (i >= targets.length) {
          countAlong.active = false;
          countAlong.targets = [];
          countAlong.timer = null;
          clearCountMarks();
          setCountButton(false);
          return;
        }
        targets[i].classList.add("fg-count-current");
        var num = i + 1;
        speakNumber(num);
        i++;
        countAlong.timer = setTimeout(step, countStepMs(num));
      }
      step();
    }

    if (countBtn) {
      countBtn.addEventListener("click", function () {
        if (state.destroyed) return;
        if (countAlong.active) {
          stopCountAlong();
          return;
        }
        startCountAlong();
      });
    }

    // ---------- M7-VIS: оверлей «Счёты» на экране упражнения ----------

    var abacusOverlay = null;
    var abacusApi = null;

    function closeAbacus() {
      if (abacusApi && typeof abacusApi.destroy === "function") {
        try { abacusApi.destroy(); } catch (e) {}
      }
      abacusApi = null;
      if (abacusOverlay && abacusOverlay.parentNode) abacusOverlay.parentNode.removeChild(abacusOverlay);
      abacusOverlay = null;
      stopVoiceChannel();
    }

    function openAbacus() {
      if (state.destroyed || abacusOverlay) return;
      stopCountAlong();
      var overlay = el("div", "fg-abacus-overlay");
      overlay.setAttribute("data-testid", "abacus-overlay");
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-label", "Счёты");
      var card = el("div", "fg-abacus-overlay-card");
      var head = el("div", "fg-abacus-overlay-head");
      head.appendChild(el("div", "fg-abacus-overlay-title", "Счёты"));
      var doneBtn = makeButton("fg-btn fg-abacus-close", "Готово", "Закрыть счёты");
      doneBtn.setAttribute("data-testid", "abacus-overlay-close");
      head.appendChild(doneBtn);
      var mountBox = el("div", "fg-abacus-overlay-mount");
      card.appendChild(head);
      card.appendChild(mountBox);
      overlay.appendChild(card);
      root.appendChild(overlay);
      abacusOverlay = overlay;
      if (F.Abacus && typeof F.Abacus.create === "function") {
        abacusApi = F.Abacus.create({
          mount: mountBox,
          testid: "exercise-abacus",
          onSpeakNumber: function (n) {
            if (!state.destroyed) speakNumber(n);
          }
        });
      }
      doneBtn.addEventListener("click", closeAbacus);
      overlay.addEventListener("click", function (ev) {
        if (ev && ev.target === overlay) closeAbacus();
      });
    }

    if (abacusBtn) {
      abacusBtn.addEventListener("click", function () {
        if (state.destroyed) return;
        openAbacus();
      });
    }

    var mascotAnimHandler = null;

    function mascotReact(cls) {
      if (!mascot) return;
      mascot.classList.remove("fg-mascot-joy", "fg-mascot-oops");
      try { void mascot.offsetWidth; } catch (e0) {}
      mascot.classList.add(cls);
      var reduced = false;
      try { reduced = window.getComputedStyle(mascot).animationName === "none"; } catch (eR) { reduced = false; }
      if (reduced) {
        // reduced motion: радость — только статичное свечение, oops не оставляем
        if (cls !== "fg-mascot-joy") mascot.classList.remove(cls);
        return;
      }
      if (mascotAnimHandler) {
        try { mascot.removeEventListener("animationend", mascotAnimHandler); } catch (e1) {}
        mascotAnimHandler = null;
      }
      mascotAnimHandler = function () {
        try { mascot.removeEventListener("animationend", mascotAnimHandler); } catch (e2) {}
        mascotAnimHandler = null;
        if (mascot) mascot.classList.remove("fg-mascot-joy", "fg-mascot-oops");
      };
      try { mascot.addEventListener("animationend", mascotAnimHandler); } catch (e3) {}
    }

    function handleAnswer(res) {
      res = res || {};
      if (state.destroyed || state.finished || state.busy) return;
      stopCountAlong();
      state.busy = true;
      state.attempts++;

      if (res.correct) {
        state.finished = true;
        state.result = { firstTry: state.errors === 0, attempts: state.attempts, errors: state.errors };
        mascotReact("fg-mascot-joy");
        try {
          if (engineApi && typeof engineApi.flashCorrect === "function") {
            if (mode === "multi") engineApi.flashCorrect();
            else if (res.optionId !== undefined) engineApi.flashCorrect(res.optionId);
            else if (instance.answerId !== undefined) engineApi.flashCorrect(instance.answerId);
          }
        } catch (e1) {}
        stage.classList.add("fg-locked");
        stage.classList.add("fg-stage-solved");
        feedback.hidden = true;
        showCelebration(state.result);
        state.busy = false;
        if (!state.destroyed) {
          onComplete({ firstTry: state.result.firstTry, attempts: state.result.attempts, errors: state.result.errors });
        }
        return;
      }

      state.errors++;
      mascotReact("fg-mascot-oops");
      if (onWrong) {
        try { onWrong(state.errors); } catch (eW) {}
      }
      if (mode === "choice") {
        if (res.optionId !== undefined) state.wrongIds.push(res.optionId);
        if (engineApi && typeof engineApi.applyWrong === "function") engineApi.applyWrong(res.optionId);
      } else if (mode === "multi") {
        var picked = Array.isArray(res.selectedIds) ? res.selectedIds : [];
        var trueIds = Array.isArray(instance.correctIds) ? instance.correctIds : [];
        for (var pi = 0; pi < picked.length; pi++) {
          if (trueIds.indexOf(picked[pi]) === -1 && state.wrongIds.indexOf(picked[pi]) === -1) {
            state.wrongIds.push(picked[pi]);
          }
        }
        if (engineApi && typeof engineApi.applyWrong === "function") engineApi.applyWrong(picked);
      } else {
        if (engineApi && typeof engineApi.applyWrong === "function") engineApi.applyWrong();
      }

      if (state.errors === 1) {
        setFeedback("Попробуем ещё раз");
      } else if (state.errors === 2) {
        setFeedback("Давай посмотрим вместе");
        showAfter2();
        if (mode === "choice" || mode === "multi") narrowOptions();
      } else {
        showStep(state.errors - 3);
        if (mode === "choice" && engineApi && typeof engineApi.disableOptions === "function") {
          engineApi.disableOptions([instance.answerId]);
        }
        if (mode === "multi" && engineApi && typeof engineApi.disableOptions === "function" && Array.isArray(instance.correctIds)) {
          engineApi.disableOptions(instance.correctIds);
        }
      }
      state.busy = false;
    }

    function setFeedback(text) {
      feedback.textContent = text;
      feedback.hidden = false;
    }

    function showAfter2() {
      var text = instance.hint && instance.hint.after2 ? String(instance.hint.after2) : "";
      if (!text) return;
      hintAfter2.textContent = text;
      hintBox.hidden = false;
      sayQueued(text);
    }

    function narrowOptions() {
      if (!engineApi || typeof engineApi.disableOptions !== "function") return;
      var options = Array.isArray(instance.options) ? instance.options : [];
      if (mode === "multi") {
        var correctIds = Array.isArray(instance.correctIds) ? instance.correctIds : [];
        var keepMulti = correctIds.slice();
        for (var j = 0; j < options.length; j++) {
          var om = options[j];
          if (keepMulti.indexOf(om.id) !== -1) continue;
          if (state.wrongIds.indexOf(om.id) === -1) {
            keepMulti.push(om.id);
            break;
          }
        }
        engineApi.disableOptions(keepMulti);
        return;
      }
      var keep = [instance.answerId];
      for (var i = 0; i < options.length; i++) {
        var o = options[i];
        if (o.id === instance.answerId) continue;
        if (state.wrongIds.indexOf(o.id) === -1) {
          keep.push(o.id);
          break;
        }
      }
      engineApi.disableOptions(keep);
    }

    function showStep(index) {
      var steps = (instance.hint && Array.isArray(instance.hint.steps)) ? instance.hint.steps : [];
      if (!steps.length) return;
      var wanted = Math.min(index, steps.length - 1);
      if (wanted < 0) wanted = 0;
      while (stepsBox.children.length <= wanted) {
        var li = el("li", "fg-step", steps[stepsBox.children.length]);
        stepsBox.appendChild(li);
      }
      for (var i = 0; i < stepsBox.children.length; i++) {
        stepsBox.children[i].classList.toggle("fg-step-current", i === stepsBox.children.length - 1);
      }
      hintBox.hidden = false;
      sayQueued(steps[wanted]);
    }

    function showCelebration(result) {
      var variant = null;
      if (F.Fun && typeof F.Fun.nextCelebration === "function") {
        try { variant = F.Fun.nextCelebration(String(exercise.id || "") + ":" + String(result.attempts)); } catch (eV) { variant = null; }
      }
      if (!variant) variant = { text: "Молодец!", subFirst: "Первый раз — и сразу верно!", subLater: "Ты справился!", cls: "fg-celebrate-v0", shape: "dot", dir: "up" };
      celebrateText.textContent = variant.text;
      celebrateCoin.textContent = result.firstTry ? variant.subFirst : variant.subLater;
      var oldSparks = celebrateBox.querySelectorAll(".fg-spark");
      for (var s = 0; s < oldSparks.length; s++) {
        if (oldSparks[s].parentNode) oldSparks[s].parentNode.removeChild(oldSparks[s]);
      }
      celebrateBox.className = "fg-celebrate " + String(variant.cls || "fg-celebrate-v0") + " fg-celebrate-show";
      celebrateBox.setAttribute("data-variant", String(variant.cls || "fg-celebrate-v0"));
      celebrateBox.setAttribute("data-spark-dir", String(variant.dir || "up"));
      for (var i = 0; i < 6; i++) {
        var sp = el("span", "fg-spark fg-spark-" + String(variant.shape || "dot") + " fg-spark-n" + i);
        sp.setAttribute("aria-hidden", "true");
        celebrateBox.appendChild(sp);
      }
      celebrateBox.hidden = false;
      root.classList.add("fg-solved");
    }

    repeatBtn.addEventListener("click", function () {
      if (state.destroyed) return;
      stopCountAlong();
      promptEl.classList.remove("fg-prompt-pulse");
      void promptEl.offsetWidth;
      promptEl.classList.add("fg-prompt-pulse");
      say();
    });

    backBtn.addEventListener("click", function () {
      if (state.destroyed || state.exited) return;
      state.exited = true;
      state.finished = true;
      destroy();
      onExit();
    });

    nextBtn.addEventListener("click", function () {
      if (state.nextUsed) return;
      state.nextUsed = true;
      var result = state.result || { firstTry: state.errors === 0, attempts: state.attempts, errors: state.errors };
      if (onNext) {
        onNext(result);
        return;
      }
      try {
        var ev;
        if (typeof window.CustomEvent === "function") {
          ev = new window.CustomEvent("ferma:next", { bubbles: true, detail: result });
        } else {
          ev = document.createEvent("CustomEvent");
          ev.initCustomEvent("ferma:next", true, false, result);
        }
        root.dispatchEvent(ev);
      } catch (e) {}
    });

    var mountOptsBase = { root: stage, instance: engineInstance, onAnswer: handleAnswer, theme: theme };
    if (mode === "choice" && F.Engines && F.Engines.choice) {
      engineApi = F.Engines.choice.mount(mountOptsBase);
    } else if (mode === "multi" && F.Engines && F.Engines.multi) {
      engineApi = F.Engines.multi.mount(mountOptsBase);
    } else if (mode === "sequence" && F.Engines && F.Engines.sequence) {
      engineApi = F.Engines.sequence.mount(mountOptsBase);
    } else if (mode === "pairs" && F.Engines && F.Engines.pairs) {
      engineApi = F.Engines.pairs.mount(mountOptsBase);
    } else {
      stage.appendChild(el("div", "fg-error", "Не удалось показать задание."));
    }

    say();

    function destroy() {
      if (state.destroyed) return;
      stopCountAlong();
      if (mascotAnimHandler && mascot) {
        try { mascot.removeEventListener("animationend", mascotAnimHandler); } catch (eM) {}
        mascotAnimHandler = null;
      }
      if (abacusOverlay) closeAbacus();
      state.destroyed = true;
      state.finished = true;
      if (engineApi && typeof engineApi.destroy === "function") {
        try { engineApi.destroy(); } catch (e) {}
      }
      engineApi = null;
      if (root.parentNode) root.parentNode.removeChild(root);
    }

    return { destroy: destroy };
  };
})(window.Ferma = window.Ferma || {});
