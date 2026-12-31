(function (F) {
  "use strict";

  F.Engines = F.Engines || {};

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  F.Engines.pairs = {
    mount: function (opts) {
      opts = opts || {};
      var root = opts.root;
      var instance = opts.instance || {};
      var onAnswer = typeof opts.onAnswer === "function" ? opts.onAnswer : function () {};
      var left = Array.isArray(instance.left) ? instance.left : [];
      var right = Array.isArray(instance.right) ? instance.right : [];
      var pairs = instance.pairs || {};
      var destroyed = false;

      root.classList.add("fg-engine", "fg-pairs");
      if (instance.skin) root.classList.add("fg-skin-" + instance.skin);

      var widget = null;
      if (instance.visual && F.Widgets && typeof F.Widgets.render === "function") {
        var wbox = el("div", "fg-widget-box");
        root.appendChild(wbox);
        widget = F.Widgets.render(wbox, instance.visual);
      }

      var state = {
        selectedLeft: null,
        matchedLeft: {},
        matchedRight: {},
        awaiting: false
      };
      var WRONG_HOLD_MS = 700;
      var wrongTimer = null;

      function clearWrongNow() {
        if (wrongTimer) {
          try { clearTimeout(wrongTimer); } catch (eWt) {}
          wrongTimer = null;
        }
        clearWrong();
      }

      function scheduleWrongClear() {
        if (destroyed) return;
        if (wrongTimer) {
          try { clearTimeout(wrongTimer); } catch (eWt2) {}
        }
        wrongTimer = setTimeout(function () {
          wrongTimer = null;
          if (destroyed) return;
          clearWrong();
          state.selectedLeft = null;
          state.awaiting = false;
          render();
        }, WRONG_HOLD_MS);
      }

      var cols = el("div", "fg-pairs-columns");
      var leftBox = el("div", "fg-pairs-col fg-pairs-left");
      leftBox.setAttribute("role", "group");
      leftBox.setAttribute("aria-label", "Левая колонка");
      var rightBox = el("div", "fg-pairs-col fg-pairs-right");
      rightBox.setAttribute("role", "group");
      rightBox.setAttribute("aria-label", "Правая колонка");

      // M9-3: пары с иконками и соединительными линиями (только визуал)
      var theme = opts.theme || null;
      var iconKey = (theme && theme.mascot) ? String(theme.mascot) : "animal/chick";
      var iconSrc = (F.Fun && typeof F.Fun.assetSrc === "function") ? F.Fun.assetSrc(iconKey) : null;
      function makePairIcon() {
        var ic = el("span", "fg-pair-icon");
        ic.setAttribute("aria-hidden", "true");
        if (iconSrc) {
          var im = el("img", "fg-pair-icon-img");
          im.setAttribute("alt", "");
          im.setAttribute("src", iconSrc);
          ic.appendChild(im);
        }
        return ic;
      }

      var svgNS = "http://www.w3.org/2000/svg";
      var linesSvg = document.createElementNS(svgNS, "svg");
      linesSvg.setAttribute("class", "fg-pairs-lines");
      linesSvg.setAttribute("aria-hidden", "true");

      var leftEls = {};
      var rightEls = {};

      left.forEach(function (item) {
        var b = el("button", "fg-pair-card fg-pair-left");
        b.type = "button";
        b.setAttribute("data-side", "left");
        b.setAttribute("data-id", String(item.id));
        b.appendChild(makePairIcon());
        b.appendChild(document.createTextNode(String(item.label)));
        b.addEventListener("click", function () { onLeftClick(item.id); });
        leftEls[item.id] = b;
        leftBox.appendChild(b);
      });

      right.forEach(function (item) {
        var b = el("button", "fg-pair-card fg-pair-right");
        b.type = "button";
        b.setAttribute("data-side", "right");
        b.setAttribute("data-id", String(item.id));
        b.appendChild(makePairIcon());
        b.appendChild(document.createTextNode(String(item.label)));
        b.addEventListener("click", function () { onRightClick(item.id); });
        rightEls[item.id] = b;
        rightBox.appendChild(b);
      });

      cols.appendChild(leftBox);
      cols.appendChild(rightBox);
      cols.appendChild(linesSvg);
      root.appendChild(cols);

      function clearWrong() {
        left.forEach(function (item) {
          var b = leftEls[item.id];
          if (b) b.classList.remove("fg-wrong");
        });
        right.forEach(function (item) {
          var b = rightEls[item.id];
          if (b) b.classList.remove("fg-wrong");
        });
      }

      function drawLines() {
        if (destroyed || !linesSvg) return;
        while (linesSvg.firstChild) linesSvg.removeChild(linesSvg.firstChild);
        var box;
        try { box = cols.getBoundingClientRect(); } catch (e0) { return; }
        if (!box || !box.width || !box.height) return;
        linesSvg.setAttribute("viewBox", "0 0 " + box.width.toFixed(1) + " " + box.height.toFixed(1));
        for (var li = 0; li < left.length; li++) {
          var lid = left[li].id;
          if (!state.matchedLeft[lid]) continue;
          var rid = pairs[lid];
          var lEl = leftEls[lid], rEl = rightEls[rid];
          if (!lEl || !rEl) continue;
          var lr, rr;
          try { lr = lEl.getBoundingClientRect(); rr = rEl.getBoundingClientRect(); } catch (e1) { continue; }
          if (!lr.width || !rr.width) continue;
          var x1 = lr.right - box.left;
          var y1 = lr.top + lr.height / 2 - box.top;
          var x2 = rr.left - box.left;
          var y2 = rr.top + rr.height / 2 - box.top;
          var line = document.createElementNS(svgNS, "line");
          line.setAttribute("class", "fg-pair-line");
          line.setAttribute("x1", x1.toFixed(1));
          line.setAttribute("y1", y1.toFixed(1));
          line.setAttribute("x2", x2.toFixed(1));
          line.setAttribute("y2", y2.toFixed(1));
          linesSvg.appendChild(line);
        }
      }

      function onResize() { drawLines(); }
      if (typeof window !== "undefined" && window.addEventListener) {
        try { window.addEventListener("resize", onResize); } catch (eR) {}
      }

      function render() {
        left.forEach(function (item) {
          var b = leftEls[item.id];
          if (!b) return;
          var matched = !!state.matchedLeft[item.id];
          b.classList.toggle("fg-paired", matched);
          b.classList.toggle("fg-selected", !matched && state.selectedLeft === item.id);
          b.disabled = matched || destroyed;
          b.setAttribute("aria-pressed", state.selectedLeft === item.id ? "true" : "false");
        });
        right.forEach(function (item) {
          var b = rightEls[item.id];
          if (!b) return;
          var matched = !!state.matchedRight[item.id];
          b.classList.toggle("fg-paired", matched);
          b.disabled = matched || destroyed;
        });
        drawLines();
      }

      function onLeftClick(leftId) {
        if (destroyed || state.awaiting) return;
        if (!leftEls[leftId] || state.matchedLeft[leftId]) return;
        state.selectedLeft = state.selectedLeft === leftId ? null : leftId;
        render();
      }

      function onRightClick(rightId) {
        if (destroyed || state.awaiting) return;
        if (!rightEls[rightId] || state.matchedRight[rightId]) return;
        if (!state.selectedLeft) return;
        var leftId = state.selectedLeft;
        if (pairs[leftId] === rightId) {
          state.matchedLeft[leftId] = true;
          state.matchedRight[rightId] = true;
          state.selectedLeft = null;
          clearWrong();
          render();
          var allMatched = left.length > 0 && left.every(function (item) { return !!state.matchedLeft[item.id]; });
          if (allMatched) {
            state.awaiting = true;
            onAnswer({ correct: true });
          }
        } else {
          if (leftEls[leftId]) leftEls[leftId].classList.add("fg-wrong");
          if (rightEls[rightId]) rightEls[rightId].classList.add("fg-wrong");
          state.selectedLeft = null;
          state.awaiting = true;
          render();
          scheduleWrongClear();
          onAnswer({ correct: false });
        }
      }

      // Подсветка fg-wrong держится ~700 мс (ребёнок успевает увидеть ошибку);
      // на это время клики по карточкам игнорируются, затем состояние сбрасывается.
      function applyWrong() {
        if (destroyed) return;
        state.selectedLeft = null;
        state.awaiting = true;
        render();
        if (!wrongTimer) scheduleWrongClear();
      }

      render();

      return {
        destroy: function () {
          if (destroyed) return;
          destroyed = true;
          if (wrongTimer) {
            try { clearTimeout(wrongTimer); } catch (eWt3) {}
            wrongTimer = null;
          }
          if (typeof window !== "undefined" && window.removeEventListener) {
            try { window.removeEventListener("resize", onResize); } catch (eR) {}
          }
          if (widget && typeof widget.destroy === "function") widget.destroy();
          root.classList.remove("fg-engine", "fg-pairs");
          if (instance.skin) root.classList.remove("fg-skin-" + instance.skin);
          while (root.firstChild) root.removeChild(root.firstChild);
        },
        applyWrong: applyWrong
      };
    }
  };
})(window.Ferma = window.Ferma || {});
