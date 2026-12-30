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
    var mode = instance.mode || "";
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

    var header = el("div", "fg-ex-header");
    var promptEl = el("div", "fg-prompt", instance.prompt || exercise.title || "");
    var controls = el("div", "fg-ex-controls");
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
    var celebrateText = el("div", "fg-celebrate-text");
    var celebrateCoin = el("div", "fg-celebrate-coin");
    var nextBtn = makeButton("fg-next", "Дальше", "Перейти дальше");
    celebrateBox.appendChild(celebrateText);
    celebrateBox.appendChild(celebrateCoin);
    celebrateBox.appendChild(nextBtn);

    root.appendChild(header);
    root.appendChild(feedback);
    root.appendChild(hintBox);
    root.appendChild(stage);
    root.appendChild(celebrateBox);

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

    function handleAnswer(res) {
      res = res || {};
      if (state.destroyed || state.finished || state.busy) return;
      state.busy = true;
      state.attempts++;

      if (res.correct) {
        state.finished = true;
        state.result = { firstTry: state.errors === 0, attempts: state.attempts };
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
          onComplete({ firstTry: state.result.firstTry, attempts: state.result.attempts });
        }
        return;
      }

      state.errors++;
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
    }

    function showCelebration(result) {
      celebrateText.textContent = result.firstTry ? "Молодец! С первой попытки!" : "Молодец! Ты справился!";
      celebrateCoin.textContent = result.firstTry ? "Первый раз — и сразу верно!" : "Ты справился!";
      celebrateBox.hidden = false;
      celebrateBox.classList.add("fg-celebrate-show");
    }

    repeatBtn.addEventListener("click", function () {
      if (state.destroyed) return;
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
      var result = state.result || { firstTry: state.errors === 0, attempts: state.attempts };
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

    if (mode === "choice" && F.Engines && F.Engines.choice) {
      engineApi = F.Engines.choice.mount({ root: stage, instance: engineInstance, onAnswer: handleAnswer });
    } else if (mode === "multi" && F.Engines && F.Engines.multi) {
      engineApi = F.Engines.multi.mount({ root: stage, instance: engineInstance, onAnswer: handleAnswer });
    } else if (mode === "sequence" && F.Engines && F.Engines.sequence) {
      engineApi = F.Engines.sequence.mount({ root: stage, instance: engineInstance, onAnswer: handleAnswer });
    } else if (mode === "pairs" && F.Engines && F.Engines.pairs) {
      engineApi = F.Engines.pairs.mount({ root: stage, instance: engineInstance, onAnswer: handleAnswer });
    } else {
      stage.appendChild(el("div", "fg-error", "Не удалось показать задание."));
    }

    say();

    function destroy() {
      if (state.destroyed) return;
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
