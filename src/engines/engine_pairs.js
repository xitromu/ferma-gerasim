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

      var cols = el("div", "fg-pairs-columns");
      var leftBox = el("div", "fg-pairs-col fg-pairs-left");
      leftBox.setAttribute("role", "group");
      leftBox.setAttribute("aria-label", "Левая колонка");
      var rightBox = el("div", "fg-pairs-col fg-pairs-right");
      rightBox.setAttribute("role", "group");
      rightBox.setAttribute("aria-label", "Правая колонка");

      var leftEls = {};
      var rightEls = {};

      left.forEach(function (item) {
        var b = el("button", "fg-pair-card fg-pair-left", item.label);
        b.type = "button";
        b.setAttribute("data-side", "left");
        b.setAttribute("data-id", String(item.id));
        b.addEventListener("click", function () { onLeftClick(item.id); });
        leftEls[item.id] = b;
        leftBox.appendChild(b);
      });

      right.forEach(function (item) {
        var b = el("button", "fg-pair-card fg-pair-right", item.label);
        b.type = "button";
        b.setAttribute("data-side", "right");
        b.setAttribute("data-id", String(item.id));
        b.addEventListener("click", function () { onRightClick(item.id); });
        rightEls[item.id] = b;
        rightBox.appendChild(b);
      });

      cols.appendChild(leftBox);
      cols.appendChild(rightBox);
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
      }

      function onLeftClick(leftId) {
        if (destroyed || state.awaiting) return;
        if (!leftEls[leftId] || state.matchedLeft[leftId]) return;
        clearWrong();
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
          render();
          onAnswer({ correct: false });
        }
      }

      function applyWrong() {
        if (destroyed) return;
        clearWrong();
        state.selectedLeft = null;
        state.awaiting = false;
        render();
      }

      render();

      return {
        destroy: function () {
          if (destroyed) return;
          destroyed = true;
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
