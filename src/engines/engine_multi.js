(function (F) {
  "use strict";

  F.Engines = F.Engines || {};

  var SKINS = { choice: 1, bubbles: 1, board: 1 };

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  F.Engines.multi = {
    mount: function (opts) {
      opts = opts || {};
      var root = opts.root;
      var instance = opts.instance || {};
      var onAnswer = typeof opts.onAnswer === "function" ? opts.onAnswer : function () {};
      var skin = SKINS[instance.skin] ? instance.skin : "choice";
      var options = Array.isArray(instance.options) ? instance.options : [];
      var correctIds = Array.isArray(instance.correctIds) ? instance.correctIds.slice() : [];
      var correctMap = {};
      var i;
      for (i = 0; i < correctIds.length; i++) correctMap[correctIds[i]] = true;

      var destroyed = false;
      var state = {
        selected: {},
        awaiting: false
      };

      root.classList.add("fg-engine", "fg-multi", "fg-skin-" + skin);
      root.setAttribute("data-skin", skin);

      var widget = null;
      var visual = instance.visual;
      if (!visual && instance.widget && typeof instance.widget === "object") visual = instance.widget;
      if (visual && F.Widgets && typeof F.Widgets.render === "function") {
        var wbox = el("div", "fg-widget-box");
        root.appendChild(wbox);
        widget = F.Widgets.render(wbox, visual);
      }

      if (instance.prompt) {
        root.appendChild(el("div", "fg-multi-prompt", instance.prompt));
      }

      var list = el("div", "fg-options fg-multi-options");
      list.setAttribute("role", "group");
      list.setAttribute("aria-label", "Варианты ответа");
      root.appendChild(list);

      var buttons = [];

      options.forEach(function (opt) {
        var b = el("button", "fg-option fg-multi-option", opt.label);
        b.type = "button";
        b.setAttribute("data-option-id", String(opt.id));
        b.setAttribute("aria-pressed", "false");
        b.setAttribute("aria-label", "Вариант " + opt.label);
        b.addEventListener("click", function () {
          if (destroyed || state.awaiting) return;
          if (b.disabled) return;
          if (b.classList.contains("fg-wrong") || b.classList.contains("fg-disabled") || b.classList.contains("fg-correct")) return;
          var id = String(opt.id);
          if (state.selected[id]) {
            delete state.selected[id];
          } else {
            state.selected[id] = true;
          }
          b.classList.toggle("fg-selected", !!state.selected[id]);
          b.setAttribute("aria-pressed", state.selected[id] ? "true" : "false");
          if (state.selected[id]) {
            basket.classList.remove("fg-basket-bump");
            try { void basket.offsetWidth; } catch (eB) {}
            basket.classList.add("fg-basket-bump");
          }
          updateCheck();
        });
        buttons.push({ id: String(opt.id), el: b });
        list.appendChild(b);
      });

      var actions = el("div", "fg-multi-actions");
      // M9-3: корзина выбранных предметов в одной строке с «Проверить» (высоту не добавляет)
      var basket = el("div", "fg-basket");
      basket.setAttribute("data-testid", "multi-basket");
      basket.setAttribute("data-count", "0");
      var basketIcon = el("span", "fg-basket-icon", "🧺");
      basketIcon.setAttribute("aria-hidden", "true");
      var basketText = el("span", "fg-basket-text", "Корзина: 0");
      basket.appendChild(basketIcon);
      basket.appendChild(basketText);
      actions.appendChild(basket);
      var checkBtn = el("button", "fg-btn fg-multi-check", "Проверить");
      checkBtn.type = "button";
      checkBtn.setAttribute("aria-label", "Проверить ответ");
      checkBtn.disabled = true;
      checkBtn.setAttribute("aria-disabled", "true");
      actions.appendChild(checkBtn);
      root.appendChild(actions);

      function getSelected() {
        var out = [];
        for (var k = 0; k < buttons.length; k++) {
          if (state.selected[buttons[k].id]) out.push(buttons[k].id);
        }
        return out;
      }

      function sameSet(a, b) {
        var map = {};
        var n = 0;
        var j;
        for (j = 0; j < a.length; j++) {
          if (!map[a[j]]) {
            map[a[j]] = true;
            n++;
          }
        }
        var m = 0;
        for (j = 0; j < b.length; j++) {
          if (map[b[j]]) m++;
        }
        return n === m && n === b.length;
      }

      function updateCheck() {
        var nSel = getSelected().length;
        var none = nSel === 0;
        checkBtn.disabled = destroyed || state.awaiting || none;
        checkBtn.setAttribute("aria-disabled", checkBtn.disabled ? "true" : "false");
        basket.setAttribute("data-count", String(nSel));
        basketText.textContent = "Корзина: " + nSel;
        basket.classList.toggle("fg-basket-has", nSel > 0);
      }

      checkBtn.addEventListener("click", function () {
        if (destroyed || state.awaiting) return;
        if (checkBtn.disabled) return;
        var sel = getSelected();
        if (!sel.length) return;
        var correct = sameSet(sel, correctIds);
        state.awaiting = true;
        updateCheck();
        onAnswer({ selectedIds: sel, correct: correct });
      });

      function clearSelection() {
        if (destroyed) return;
        state.selected = {};
        state.awaiting = false;
        basket.classList.remove("fg-basket-full");
        buttons.forEach(function (o) {
          o.el.classList.remove("fg-selected");
          o.el.setAttribute("aria-pressed", "false");
        });
        updateCheck();
      }

      function applyWrong(selectedIds) {
        if (destroyed) return;
        var ids = Array.isArray(selectedIds) ? selectedIds : getSelected();
        var wrongMap = {};
        for (var w = 0; w < ids.length; w++) {
          if (!correctMap[ids[w]]) wrongMap[ids[w]] = true;
        }
        state.selected = {};
        state.awaiting = false;
        basket.classList.remove("fg-basket-full");
        buttons.forEach(function (o) {
          o.el.classList.remove("fg-selected");
          o.el.setAttribute("aria-pressed", "false");
          if (wrongMap[o.id]) {
            o.el.classList.add("fg-wrong");
            o.el.disabled = true;
            o.el.setAttribute("aria-disabled", "true");
          }
        });
        updateCheck();
      }

      function disableOptions(exceptIds) {
        if (destroyed) return;
        var keep = Array.isArray(exceptIds) ? exceptIds.map(String) : [];
        buttons.forEach(function (o) {
          if (keep.indexOf(o.id) === -1) {
            if (!o.el.classList.contains("fg-wrong")) o.el.classList.add("fg-disabled");
            o.el.disabled = true;
            o.el.setAttribute("aria-disabled", "true");
            if (state.selected[o.id]) {
              delete state.selected[o.id];
              o.el.classList.remove("fg-selected");
              o.el.setAttribute("aria-pressed", "false");
            }
          }
        });
        updateCheck();
      }

      function flashCorrect(optionId) {
        if (destroyed) return;
        var ids;
        if (Array.isArray(optionId)) ids = optionId.map(String);
        else if (optionId !== undefined && optionId !== null) ids = [String(optionId)];
        else ids = correctIds.map(String);
        state.awaiting = true;
        buttons.forEach(function (o) {
          o.el.classList.remove("fg-selected");
          o.el.setAttribute("aria-pressed", "false");
          if (ids.indexOf(o.id) !== -1) {
            o.el.classList.add("fg-correct");
            o.el.classList.remove("fg-wrong", "fg-disabled");
          } else if (!o.el.classList.contains("fg-wrong")) {
            o.el.classList.add("fg-disabled");
          }
          o.el.disabled = true;
          o.el.setAttribute("aria-disabled", "true");
        });
        basket.classList.add("fg-basket-full");
        updateCheck();
      }

      var api = {
        destroy: function () {
          if (destroyed) return;
          destroyed = true;
          if (widget && typeof widget.destroy === "function") widget.destroy();
          root.classList.remove("fg-engine", "fg-multi", "fg-skin-" + skin);
          root.removeAttribute("data-skin");
          while (root.firstChild) root.removeChild(root.firstChild);
        },
        applyWrong: applyWrong,
        disableOptions: disableOptions,
        flashCorrect: flashCorrect,
        clearSelection: clearSelection,
        getSelected: function () {
          return destroyed ? [] : getSelected();
        }
      };

      updateCheck();
      return api;
    }
  };
})(window.Ferma = window.Ferma || {});
