(function (F) {
  "use strict";

  F.Engines = F.Engines || {};

  var SKINS = { train: 1, road: 1, bridge: 1, chain: 1, table: 1 };

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  F.Engines.sequence = {
    mount: function (opts) {
      opts = opts || {};
      var root = opts.root;
      var instance = opts.instance || {};
      var onAnswer = typeof opts.onAnswer === "function" ? opts.onAnswer : function () {};
      var skin = SKINS[instance.skin] ? instance.skin : "train";
      var destroyed = false;

      root.classList.add("fg-engine", "fg-sequence", "fg-skin-" + skin);
      root.setAttribute("data-skin", skin);

      var widget = null;
      if (instance.visual && F.Widgets && typeof F.Widgets.render === "function") {
        var wbox = el("div", "fg-widget-box");
        root.appendChild(wbox);
        widget = F.Widgets.render(wbox, instance.visual);
      }

      var slots = (Array.isArray(instance.slots) ? instance.slots : []).map(function (s) {
        return {
          id: s.id,
          fixed: s.fixed === undefined ? null : s.fixed,
          expected: s.expected === undefined ? null : s.expected,
          label: s.label !== undefined && s.label !== null ? String(s.label) : ""
        };
      });
      var cards = (Array.isArray(instance.cards) ? instance.cards : []).map(function (c) {
        return {
          id: c.id,
          label: c.label !== undefined && c.label !== null ? String(c.label) : String(c.value),
          value: c.value
        };
      });

      var cardById = {};
      var slotById = {};
      cards.forEach(function (c) { cardById[c.id] = c; });
      slots.forEach(function (s) { slotById[s.id] = s; });

      var state = {
        selectedCard: null,
        placed: {},
        awaiting: false
      };

      function isCardPlaced(cardId) {
        for (var sid in state.placed) {
          if (Object.prototype.hasOwnProperty.call(state.placed, sid) && state.placed[sid] === cardId) return true;
        }
        return false;
      }

      var slotsBox = el("div", "fg-seq-slots");
      slotsBox.setAttribute("role", "group");
      slotsBox.setAttribute("aria-label", "Ряд чисел");

      var slotEls = {};
      slots.forEach(function (s, index) {
        var cellWrap = el("div", "fg-seq-cell");
        if (s.label) {
          var labelEl = el("div", "fg-slot-label", s.label);
          labelEl.setAttribute("aria-hidden", "true");
          cellWrap.appendChild(labelEl);
        }
        var slot;
        if (s.fixed !== null) {
          slot = el("div", "fg-slot fg-slot-fixed", s.fixed);
          slot.setAttribute("data-slot-id", String(s.id));
          slot.setAttribute("aria-label", "Число " + s.fixed);
        } else {
          slot = el("button", "fg-slot fg-slot-empty", "?");
          slot.type = "button";
          slot.setAttribute("data-slot-id", String(s.id));
          slot.setAttribute("aria-label", "Пустой слот " + (index + 1));
          (function (slotId) {
            slot.addEventListener("click", function () { onSlotClick(slotId); });
          })(s.id);
        }
        slotEls[s.id] = slot;
        cellWrap.appendChild(slot);
        slotsBox.appendChild(cellWrap);
      });

      var tray = el("div", "fg-seq-cards");
      tray.setAttribute("role", "group");
      tray.setAttribute("aria-label", "Карточки");

      var cardEls = {};
      cards.forEach(function (c) {
        var b = el("button", "fg-card", c.label);
        b.type = "button";
        b.setAttribute("data-card-id", String(c.id));
        b.setAttribute("aria-label", "Карточка " + c.label);
        (function (cardId) {
          b.addEventListener("click", function () { onCardClick(cardId); });
        })(c.id);
        cardEls[c.id] = b;
      });

      root.appendChild(slotsBox);
      root.appendChild(tray);

      // M9-3: персонаж-бегунок на дорожке (едет/прыгает к заполненному слоту)
      var theme = opts.theme || null;
      var runner = null;
      if (F.Fun) {
        runner = el("img", "fg-seq-runner");
        runner.setAttribute("alt", "");
        runner.setAttribute("aria-hidden", "true");
        var runnerKey = (theme && theme.mascot) ? String(theme.mascot) : "animal/chick";
        runner.setAttribute("data-char", runnerKey);
        var runnerSrc = (typeof F.Fun.assetSrc === "function") ? F.Fun.assetSrc(runnerKey) : null;
        if (runnerSrc) runner.setAttribute("src", runnerSrc);
        slotsBox.appendChild(runner);
      }

      function updateRunner() {
        if (!runner) return;
        var placedCount = 0;
        var targetCell = null;
        var firstEmpty = null;
        for (var ri = 0; ri < slots.length; ri++) {
          var rs = slots[ri];
          if (rs.fixed !== null) continue;
          var cell = slotEls[rs.id] ? slotEls[rs.id].parentNode : null;
          if (state.placed[rs.id]) {
            placedCount++;
            targetCell = cell;
          } else if (!firstEmpty) {
            firstEmpty = cell;
          }
        }
        slotsBox.setAttribute("data-seq-progress", String(placedCount));
        runner.setAttribute("data-progress", String(placedCount));
        if (placedCount === 0) {
          runner.style.left = "8px";
          return;
        }
        if (!targetCell) targetCell = firstEmpty || (slots.length && slotEls[slots[0].id] ? slotEls[slots[0].id].parentNode : null);
        if (targetCell && typeof targetCell.offsetLeft === "number") {
          var left = targetCell.offsetLeft + targetCell.offsetWidth / 2;
          runner.style.left = Math.round(left) + "px";
        }
      }

      function render() {
        var index;
        for (var si = 0; si < slots.length; si++) {
          var s = slots[si];
          if (s.fixed !== null) continue;
          var elSlot = slotEls[s.id];
          var cid = state.placed[s.id];
          if (cid && cardById[cid]) {
            elSlot.textContent = cardById[cid].label;
            elSlot.classList.add("fg-slot-filled");
            elSlot.setAttribute("aria-label", "Слот " + (si + 1) + ": " + cardById[cid].label + ". Нажми, чтобы вернуть карточку.");
          } else {
            elSlot.textContent = "?";
            elSlot.classList.remove("fg-slot-filled");
            elSlot.setAttribute("aria-label", "Пустой слот " + (si + 1));
          }
        }
        while (tray.firstChild) tray.removeChild(tray.firstChild);
        cards.forEach(function (c) {
          var b = cardEls[c.id];
          if (isCardPlaced(c.id)) {
            b.classList.remove("fg-card-selected");
            return;
          }
          if (state.selectedCard === c.id) b.classList.add("fg-card-selected");
          else b.classList.remove("fg-card-selected");
          tray.appendChild(b);
        });
        updateRunner();
      }

      function onCardClick(cardId) {
        if (destroyed || state.awaiting) return;
        if (!cardById[cardId]) return;
        if (isCardPlaced(cardId)) return;
        state.selectedCard = state.selectedCard === cardId ? null : cardId;
        render();
      }

      function onSlotClick(slotId) {
        if (destroyed || state.awaiting) return;
        var s = slotById[slotId];
        if (!s || s.fixed !== null) return;
        var elSlot = slotEls[slotId];
        if (state.placed[slotId]) {
          delete state.placed[slotId];
          elSlot.classList.remove("fg-wrong");
          state.selectedCard = null;
          render();
          return;
        }
        if (!state.selectedCard) return;
        state.placed[slotId] = state.selectedCard;
        state.selectedCard = null;
        elSlot.classList.remove("fg-wrong");
        render();
        checkComplete();
      }

      function checkComplete() {
        for (var i = 0; i < slots.length; i++) {
          var s = slots[i];
          if (s.fixed === null && !state.placed[s.id]) return;
        }
        var values = [];
        var correct = true;
        slots.forEach(function (s) {
          if (s.fixed !== null) {
            values.push(s.fixed);
          } else {
            var c = cardById[state.placed[s.id]];
            var v = c ? c.value : null;
            values.push(v);
            if (v !== s.expected) correct = false;
          }
        });
        state.awaiting = true;
        onAnswer({ values: values, correct: correct });
      }

      function applyWrong() {
        if (destroyed) return;
        slots.forEach(function (s) {
          if (s.fixed !== null) return;
          var cid = state.placed[s.id];
          if (!cid) return;
          var c = cardById[cid];
          if (!c || c.value !== s.expected) {
            delete state.placed[s.id];
            slotEls[s.id].classList.add("fg-wrong");
          }
        });
        state.selectedCard = null;
        state.awaiting = false;
        render();
      }

      render();

      return {
        destroy: function () {
          if (destroyed) return;
          destroyed = true;
          if (widget && typeof widget.destroy === "function") widget.destroy();
          root.classList.remove("fg-engine", "fg-sequence", "fg-skin-" + skin);
          root.removeAttribute("data-skin");
          while (root.firstChild) root.removeChild(root.firstChild);
        },
        applyWrong: applyWrong
      };
    }
  };
})(window.Ferma = window.Ferma || {});
