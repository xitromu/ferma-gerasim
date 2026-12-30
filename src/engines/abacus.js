/* F.Abacus — интерактивные счёты-рамка (rekenrek, M7-VIS).
 * Два ряда по 10 бусин: 5 красных + 5 светлых в каждом ряду (опора на 5 и 10).
 * Тап по бусине сдвигает к левой границе все бусины до неё включительно (и обратно).
 * Под рамкой — «Всего: N» и разбивка «5 и 2 — это 7» / «10 и 4 — это 14».
 */
(function (F) {
  "use strict";

  var COUNT_LABEL = "🔊 Сосчитать вслух";
  var DEFAULT_STEP_MS = 420;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function splitText(n) {
    n = Math.max(0, Math.min(20, Math.round(Number(n) || 0)));
    if (n <= 10) {
      var a = Math.min(n, 5);
      return a + " и " + (n - a) + " — это " + n;
    }
    return "10 и " + (n - 10) + " — это " + n;
  }

  function voiceSpeak(text) {
    try {
      if (F.Audio && typeof F.Audio.speak === "function") F.Audio.speak(String(text));
    } catch (e) {}
  }

  function voiceStop() {
    try {
      if (F.Audio && typeof F.Audio.stopVoice === "function") F.Audio.stopVoice();
    } catch (e) {}
  }

  // Шаг подсчёта подстраивается под длительность клипа числа (чтобы слово не обрывалось)
  function countStepMs(n) {
    var ms = DEFAULT_STEP_MS;
    try {
      var v = window.FERMA_VOICE;
      var entry = v && v.manifest ? v.manifest["nums/" + n + "_nom"] : null;
      if (entry && typeof entry.duration === "number" && entry.duration > 0) {
        ms = Math.round(entry.duration * 1000) + 140;
        if (ms < DEFAULT_STEP_MS) ms = DEFAULT_STEP_MS;
        if (ms > 950) ms = 950;
      }
    } catch (e) {}
    return ms;
  }

  F.Abacus = {
    create: function (opts) {
      opts = opts || {};
      var mount = opts.mount;
      if (typeof mount === "string") mount = document.querySelector(mount);
      if (!mount) return null;
      var onSpeakNumber = typeof opts.onSpeakNumber === "function" ? opts.onSpeakNumber : null;
      var state = { rows: [0, 0], destroyed: false };

      var root = el("div", "fg-abacus");
      root.setAttribute("data-testid", opts.testid || "abacus");

      var frame = el("div", "fg-abacus-frame");
      var rowEls = [];
      var beadEls = [[], []];
      var r;
      var i;

      function tapBead(rowIdx, idx) {
        if (state.destroyed) return;
        stopCount();
        var cur = state.rows[rowIdx];
        var next = idx <= cur ? idx - 1 : idx;
        if (next < 0) next = 0;
        if (next > 10) next = 10;
        state.rows[rowIdx] = next;
        renderRows();
        var total = totalCount();
        if (onSpeakNumber) {
          try { onSpeakNumber(total); } catch (e) {}
        } else {
          voiceSpeak(total);
        }
      }

      for (r = 0; r < 2; r++) {
        var row = el("div", "fg-abacus-row");
        row.setAttribute("data-row", String(r));
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", r === 0 ? "Верхний ряд, десять бусин" : "Нижний ряд, десять бусин");
        for (i = 1; i <= 10; i++) {
          (function (rowIdx, idx) {
            var isRed = idx <= 5;
            var b = el("button", "fg-abacus-bead " + (isRed ? "fg-abacus-red" : "fg-abacus-light"));
            b.type = "button";
            b.style.setProperty("--slot", String(idx - 1));
            b.setAttribute("data-row", String(rowIdx));
            b.setAttribute("data-index", String(idx));
            b.setAttribute("aria-label", "Бусина " + idx + (isRed ? ", красная" : ", светлая"));
            b.setAttribute("aria-pressed", "false");
            b.addEventListener("click", function () { tapBead(rowIdx, idx); });
            row.appendChild(b);
            beadEls[rowIdx].push(b);
          })(r, i);
        }
        frame.appendChild(row);
        rowEls.push(row);
      }
      root.appendChild(frame);

      var readout = el("div", "fg-abacus-readout");
      var totalEl = el("div", "fg-abacus-total", "Всего: 0");
      totalEl.setAttribute("data-testid", "abacus-total");
      totalEl.setAttribute("aria-live", "polite");
      var splitEl = el("div", "fg-abacus-split", splitText(0));
      splitEl.setAttribute("data-testid", "abacus-split");
      readout.appendChild(totalEl);
      readout.appendChild(splitEl);
      root.appendChild(readout);

      var actions = el("div", "fg-abacus-actions");
      var resetBtn = el("button", "fg-btn fg-abacus-reset", "Сброс");
      resetBtn.type = "button";
      resetBtn.setAttribute("data-testid", "abacus-reset");
      resetBtn.setAttribute("aria-label", "Сбросить счёты");
      var countBtn = el("button", "fg-btn fg-abacus-count", COUNT_LABEL);
      countBtn.type = "button";
      countBtn.setAttribute("data-testid", "abacus-count");
      countBtn.setAttribute("aria-label", "Сосчитать вслух");
      countBtn.setAttribute("aria-pressed", "false");
      actions.appendChild(resetBtn);
      actions.appendChild(countBtn);
      root.appendChild(actions);

      mount.appendChild(root);

      var countState = { timer: null, active: false, list: [] };

      function totalCount() {
        return state.rows[0] + state.rows[1];
      }

      function setCountButton(active) {
        countBtn.textContent = active ? "⏹ Стоп" : COUNT_LABEL;
        countBtn.classList.toggle("fg-abacus-count-active", !!active);
        countBtn.setAttribute("aria-pressed", active ? "true" : "false");
      }

      function clearCountMarks() {
        var marks = root.querySelectorAll(".fg-abacus-current, .fg-abacus-counted");
        for (var m = 0; m < marks.length; m++) {
          marks[m].classList.remove("fg-abacus-current");
          marks[m].classList.remove("fg-abacus-counted");
        }
      }

      function stopCount() {
        if (countState.timer) {
          try { clearTimeout(countState.timer); } catch (e) {}
          countState.timer = null;
        }
        var was = countState.active;
        countState.active = false;
        countState.list = [];
        if (was) {
          clearCountMarks();
          setCountButton(false);
        }
      }

      function activeBeadList() {
        var out = [];
        for (var rr = 0; rr < 2; rr++) {
          for (var j = 0; j < state.rows[rr]; j++) out.push(beadEls[rr][j]);
        }
        return out;
      }

      function countAloud() {
        stopCount();
        voiceStop();
        var list = activeBeadList();
        if (!list.length) return;
        countState.active = true;
        countState.list = list;
        setCountButton(true);
        var idx = 0;
        function step() {
          if (state.destroyed || !countState.active) return;
          if (idx > 0 && list[idx - 1]) {
            list[idx - 1].classList.remove("fg-abacus-current");
            list[idx - 1].classList.add("fg-abacus-counted");
          }
          if (idx >= list.length) {
            countState.active = false;
            countState.list = [];
            countState.timer = null;
            clearCountMarks();
            setCountButton(false);
            return;
          }
          list[idx].classList.add("fg-abacus-current");
          var num = idx + 1;
          voiceSpeak(num);
          idx++;
          countState.timer = setTimeout(step, countStepMs(num));
        }
        step();
      }

      resetBtn.addEventListener("click", function () {
        if (state.destroyed) return;
        stopCount();
        state.rows = [0, 0];
        renderRows();
        if (onSpeakNumber) {
          try { onSpeakNumber(0); } catch (e) {}
        }
      });

      countBtn.addEventListener("click", function () {
        if (state.destroyed) return;
        if (countState.active) {
          stopCount();
          voiceStop();
          return;
        }
        countAloud();
      });

      function renderRows() {
        for (var rr = 0; rr < 2; rr++) {
          var c = state.rows[rr];
          rowEls[rr].setAttribute("data-count", String(c));
          for (var j = 0; j < 10; j++) {
            var b = beadEls[rr][j];
            var on = j < c;
            b.classList.toggle("fg-abacus-on", on);
            b.classList.toggle("fg-abacus-off", !on);
            b.setAttribute("aria-pressed", on ? "true" : "false");
          }
        }
        var total = totalCount();
        totalEl.textContent = "Всего: " + total;
        totalEl.setAttribute("data-total", String(total));
        splitEl.textContent = splitText(total);
      }

      function layout() {
        if (state.destroyed) return;
        var avail = 0;
        try { avail = root.clientWidth || mount.clientWidth || 0; } catch (e) {}
        if (!avail) avail = 360;
        var narrow = avail <= 400 || (typeof window !== "undefined" && window.innerWidth && window.innerWidth <= 480);
        var framePad = narrow ? 3 : 8;
        var frameBorder = narrow ? 3 : 5;
        var gap = narrow ? 8 : 14;
        var maxBead = narrow ? 36 : 44;
        var inner = avail - 2 * framePad - 2 * frameBorder - 2;
        var bead = Math.floor((inner - gap) / 10);
        if (bead > maxBead) bead = maxBead;
        if (bead < 24) bead = 24;
        root.style.setProperty("--fg-abacus-bead", bead + "px");
        root.style.setProperty("--fg-abacus-gap", gap + "px");
        root.style.setProperty("--fg-abacus-pad", framePad + "px");
        root.style.setProperty("--fg-abacus-border", frameBorder + "px");
        var trackW = 10 * bead + gap;
        for (var rr = 0; rr < 2; rr++) {
          rowEls[rr].style.width = trackW + "px";
          rowEls[rr].style.height = bead + "px";
        }
      }

      var resizeHandler = function () { layout(); };
      if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
        window.addEventListener("resize", resizeHandler);
      }

      layout();
      renderRows();

      function destroy() {
        if (state.destroyed) return;
        stopCount();
        state.destroyed = true;
        if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
          window.removeEventListener("resize", resizeHandler);
        }
        if (root.parentNode) root.parentNode.removeChild(root);
      }

      return {
        root: root,
        destroy: destroy,
        getTotal: totalCount,
        getRows: function () { return state.rows.slice(); },
        reset: function () {
          if (state.destroyed) return;
          stopCount();
          state.rows = [0, 0];
          renderRows();
        },
        countAloud: countAloud,
        stopCount: stopCount
      };
    }
  };
})(window.Ferma = window.Ferma || {});
