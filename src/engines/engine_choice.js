(function (F) {
  "use strict";

  F.Engines = F.Engines || {};

  var SKINS = { choice: 1, bubbles: 1, garden: 1, feeding: 1, road: 1 };

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  F.Engines.choice = {
    mount: function (opts) {
      opts = opts || {};
      var root = opts.root;
      var instance = opts.instance || {};
      var onAnswer = typeof opts.onAnswer === "function" ? opts.onAnswer : function () {};
      var skin = SKINS[instance.skin] ? instance.skin : "choice";
      var options = Array.isArray(instance.options) ? instance.options : [];
      var destroyed = false;

      var SKIN_LONG = { bubbles: 1 };
      var hasLongLabels = options.some(function (o) {
        return String(o && o.label != null ? o.label : "").length > 4;
      });
      var longBubbles = !!(SKIN_LONG[skin] && hasLongLabels);

      root.classList.add("fg-engine", "fg-choice", "fg-skin-" + skin);
      if (longBubbles) root.classList.add("fg-bubbles-long");
      root.setAttribute("data-skin", skin);

      var widget = null;
      if (instance.visual && F.Widgets && typeof F.Widgets.render === "function") {
        var wbox = el("div", "fg-widget-box");
        root.appendChild(wbox);
        widget = F.Widgets.render(wbox, instance.visual);
      }

      if (instance.prompt) {
        var promptEl = el("div", "fg-choice-prompt", instance.prompt);
        root.appendChild(promptEl);
      }

      var list = el("div", "fg-options");
      list.setAttribute("role", "group");
      list.setAttribute("aria-label", "Варианты ответа");
      root.appendChild(list);

      var buttons = [];

      options.forEach(function (opt) {
        var b = el("button", "fg-option" + (skin !== "bubbles" ? " fg-token" : " fg-bubble-btn fg-bubble"), opt.label);
        b.type = "button";
        b.setAttribute("data-option-id", String(opt.id));
        b.setAttribute("aria-label", "Ответ " + opt.label);
        if (skin !== "bubbles") b.setAttribute("data-fun-mech", "token");
        else b.setAttribute("data-fun-mech", "bubble");
        b.addEventListener("click", function () {
          if (destroyed) return;
          if (b.disabled) return;
          if (b.classList.contains("fg-wrong") || b.classList.contains("fg-disabled") || b.classList.contains("fg-correct")) return;
          // M9-3: пузырь «лопает» при клике (только визуал, логика ответа прежняя)
          b.classList.remove("fg-bubble-pop", "fg-token-press");
          try { void b.offsetWidth; } catch (e0) {}
          b.classList.add(skin === "bubbles" ? "fg-bubble-pop" : "fg-token-press");
          onAnswer({ optionId: opt.id, correct: opt.id === instance.answerId });
        });
        buttons.push({ id: opt.id, el: b });
        list.appendChild(b);
      });

      function findButton(optionId) {
        for (var i = 0; i < buttons.length; i++) {
          if (buttons[i].id === optionId) return buttons[i].el;
        }
        return null;
      }

      var api = {
        destroy: function () {
          if (destroyed) return;
          destroyed = true;
          if (widget && typeof widget.destroy === "function") widget.destroy();
          root.classList.remove("fg-engine", "fg-choice", "fg-skin-" + skin, "fg-bubbles-long");
          root.removeAttribute("data-skin");
          while (root.firstChild) root.removeChild(root.firstChild);
        },
        applyWrong: function (optionId) {
          if (destroyed) return;
          var b = findButton(optionId);
          if (!b) return;
          b.classList.add("fg-wrong");
          b.disabled = true;
          b.setAttribute("aria-disabled", "true");
        },
        disableOptions: function (exceptIds) {
          if (destroyed) return;
          var keep = Array.isArray(exceptIds) ? exceptIds : [];
          buttons.forEach(function (o) {
            if (keep.indexOf(o.id) === -1) {
              if (!o.el.classList.contains("fg-wrong")) o.el.classList.add("fg-disabled");
              o.el.disabled = true;
              o.el.setAttribute("aria-disabled", "true");
            }
          });
        },
        flashCorrect: function (optionId) {
          if (destroyed) return;
          buttons.forEach(function (o) {
            if (o.id === optionId) {
              o.el.classList.add("fg-correct");
              o.el.classList.remove("fg-wrong", "fg-disabled");
            } else if (!o.el.classList.contains("fg-wrong")) {
              o.el.classList.add("fg-disabled");
            }
            o.el.disabled = true;
            o.el.setAttribute("aria-disabled", "true");
          });
        }
      };

      return api;
    }
  };
})(window.Ferma = window.Ferma || {});
