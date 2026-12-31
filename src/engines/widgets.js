(function (F) {
  "use strict";

  var ITEM_ICONS = {
    chick: "🐤",
    grain: "🌾",
    egg: "🥚",
    apple: "🍎",
    carrot: "🥕",
    coin: "◉",
    hare: "🐰",
    hare_hat: "🐰",
    plate: "🍽️",
    duckling: "🦆"
  };

  // M7-VIS: спрайты для счётных и групповых заданий (ключи window.FERMA_ASSETS)
  var ITEM_SPRITES = {
    chick: "animal/chick",
    grain: "item/grain",
    egg: "item/egg",
    apple: "item/apple",
    carrot: "item/carrot",
    coin: "item/coin",
    hare: "animal/rabbit",
    hare_hat: "animal/rabbit",
    plate: "item/plate",
    duckling: "item/duckling"
  };

  var W6_MAX_COLS = 8;

  function spriteSrc(name) {
    try {
      var assets = window.FERMA_ASSETS;
      if (!assets) return "";
      var key = ITEM_SPRITES[name];
      if (key && typeof assets[key] === "string" && assets[key]) return assets[key];
      if (typeof name === "string" && typeof assets[name] === "string" && assets[name]) return assets[name];
    } catch (e) {}
    return "";
  }

  function makeSpriteImg(src, cls) {
    var img = document.createElement("img");
    img.className = "fg-sprite" + (cls ? " " + cls : "");
    img.src = src;
    img.alt = "";
    img.setAttribute("aria-hidden", "true");
    img.setAttribute("draggable", "false");
    return img;
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function fmt(n) {
    return String(Math.round(Number(n) * 1e6) / 1e6);
  }

  function numList(arr) {
    if (!arr || !arr.length) return "нет";
    return arr.join(", ");
  }

  function clampInt(n, lo, hi) {
    n = Number(n);
    if (!isFinite(n)) n = lo;
    n = Math.round(n);
    if (n < lo) n = lo;
    if (n > hi) n = hi;
    return n;
  }

  // Счётный предмет: спрайт-картинка из FERMA_ASSETS, без ассета — прежний эмодзи-символ
  function makeItem(iconName, extraCls) {
    var cls = "fg-item fg-item-" + iconName + (extraCls ? " " + extraCls : "");
    var node = el("span", cls);
    node.setAttribute("aria-hidden", "true");
    var src = spriteSrc(iconName);
    if (src) {
      node.classList.add("fg-item-img");
      node.appendChild(makeSpriteImg(src, "fg-item-sprite"));
    } else {
      node.textContent = ITEM_ICONS[iconName] || "●";
    }
    return node;
  }

  // W1: лента-окно чисел с метками и подсветкой
  function renderW1(root, data) {
    data = data || {};
    var step = Number(data.step);
    if (!isFinite(step) || step <= 0) step = 1;
    var min = Number(data.min);
    var max = Number(data.max);
    var start = Number(data.windowStart);
    var end = Number(data.windowEnd);
    if (!isFinite(min)) min = isFinite(start) ? start : 0;
    if (!isFinite(max)) max = isFinite(end) ? end : min;
    if (!isFinite(start)) start = min;
    if (!isFinite(end)) end = start;
    var direction = data.direction === "back" ? "back" : "forward";
    var lo = start;
    var hi = end;
    if (lo > hi) {
      var tmp = lo;
      lo = hi;
      hi = tmp;
    }
    var markers = data.markers || [];
    var highlight = data.highlight || [];
    var count = Math.floor((hi - lo) / step + 1e-9) + 1;
    if (count < 1) count = 1;
    if (count > 24) count = 24;
    var firstNumber = direction === "back" ? hi : lo;
    var lastNumber = direction === "back" ? hi - (count - 1) * step : lo + (count - 1) * step;

    root.classList.add("fg-w1");
    root.setAttribute("data-direction", direction);
    root.setAttribute("role", "img");
    root.setAttribute("aria-label",
      "Числовая лента от " + fmt(min) + " до " + fmt(max) +
      ". Направление: " + (direction === "back" ? "← назад" : "→ вперёд") +
      ". Окно от " + fmt(firstNumber) + " до " + fmt(lastNumber) +
      ". Метки на числах: " + numList(markers) +
      ". Подсвечено: " + numList(highlight) + ".");

    root.appendChild(el("div", "fg-w1-direction", direction === "back" ? "Направление: ← назад" : "Направление: → вперёд"));

    if (max > min) {
      var overview = el("div", "fg-w1-overview");
      overview.setAttribute("aria-hidden", "true");
      var band = el("div", "fg-w1-window-band");
      var leftPct = ((lo - min) / (max - min)) * 100;
      var widthPct = ((hi - lo) / (max - min)) * 100;
      if (leftPct < 0) leftPct = 0;
      if (leftPct > 100) leftPct = 100;
      if (widthPct < 6) widthPct = 6;
      if (leftPct + widthPct > 100) widthPct = 100 - leftPct;
      band.style.left = leftPct + "%";
      band.style.width = widthPct + "%";
      overview.appendChild(band);
      root.appendChild(overview);
    }

    var strip = el("div", "fg-w1-strip");
    for (var i = 0; i < count; i++) {
      var n = Math.round((firstNumber + (direction === "back" ? -i : i) * step) * 1e6) / 1e6;
      var cell = el("div", "fg-w1-cell");
      cell.setAttribute("data-number", fmt(n));
      var num = el("span", "fg-w1-num", fmt(n));
      cell.appendChild(num);
      if (Math.abs(n % 10) < 1e-9) cell.classList.add("fg-w1-round");
      if (markers.indexOf(n) !== -1) {
        cell.classList.add("fg-w1-marker");
        var dot = el("span", "fg-w1-marker-dot", "●");
        dot.setAttribute("aria-hidden", "true");
        cell.appendChild(dot);
      }
      if (highlight.indexOf(n) !== -1) cell.classList.add("fg-w1-highlight");
      strip.appendChild(cell);
    }
    root.appendChild(strip);
  }

  // W2: две рамки 10+10
  function renderW2(root, data) {
    data = data || {};
    var left = clampInt(data.left, 0, 10);
    var right = clampInt(data.right, 0, 10);
    var item = typeof data.item === "string" && data.item ? data.item : "chick";
    var showEmpty = data.showEmpty !== false;

    root.classList.add("fg-w2");
    root.setAttribute("role", "img");
    root.setAttribute("aria-label", "Две рамки по десять клеток. В первой рамке " + left + ", во второй " + right + ".");

    var frames = [
      { name: "Первая рамка", count: left },
      { name: "Вторая рамка", count: right }
    ];
    var wrap = el("div", "fg-w2-frames");
    frames.forEach(function (f) {
      var frame = el("div", "fg-w2-frame");
      frame.setAttribute("data-count", String(f.count));
      frame.setAttribute("aria-label", f.name + ": " + f.count + " из 10");
      for (var i = 0; i < 10; i++) {
        var cell = el("div", "fg-w2-cell");
        if (i < f.count) {
          cell.classList.add("fg-w2-filled");
          cell.appendChild(makeItem(item, "fg-w2-item"));
        } else if (showEmpty) {
          cell.classList.add("fg-w2-empty");
        } else {
          cell.classList.add("fg-w2-blank");
        }
        frame.appendChild(cell);
      }
      wrap.appendChild(frame);
    });
    root.appendChild(wrap);
  }

  // W3: бусы-десятка, 20 бусин группами по 5
  function renderW3(root, data) {
    data = data || {};
    var count = clampInt(data.count, 0, 20);
    var highlight = data.highlight || [];
    var crossed = data.crossed || [];

    root.classList.add("fg-w3");
    root.setAttribute("role", "img");
    root.setAttribute("aria-label", "Бусы: " + count + " из 20. Подсвечено: " + numList(highlight) + ". Зачёркнуто: " + numList(crossed) + ".");

    var wrap = el("div", "fg-w3-beads");
    for (var g = 0; g < 4; g++) {
      var group = el("div", "fg-w3-group");
      group.setAttribute("data-group", String(g + 1));
      for (var k = 1; k <= 5; k++) {
        var idx = g * 5 + k;
        var bead = el("div", "fg-bead");
        bead.setAttribute("data-index", String(idx));
        bead.classList.add(idx <= count ? "fg-bead-on" : "fg-bead-off");
        if (highlight.indexOf(idx) !== -1) bead.classList.add("fg-bead-highlight");
        if (crossed.indexOf(idx) !== -1) {
          bead.classList.add("fg-bead-crossed");
          var cross = el("span", "fg-bead-cross", "✕");
          cross.setAttribute("aria-hidden", "true");
          bead.appendChild(cross);
        }
        group.appendChild(bead);
      }
      wrap.appendChild(group);
    }
    root.appendChild(wrap);
  }

  // W4: домик «целое — две части»
  function renderW4(root, data) {
    data = data || {};
    var whole = data.whole !== undefined && data.whole !== null ? data.whole : "?";
    var known = data.known !== undefined && data.known !== null ? data.known : "?";
    var unknown = data.unknown !== false;
    var item = typeof data.item === "string" && data.item ? data.item : "chick";

    root.classList.add("fg-w4");
    root.setAttribute("role", "img");
    root.setAttribute("aria-label", "Домик числа. Целое: " + whole + ". Известная часть: " + known + ". Неизвестная часть: " + (unknown ? "вопрос" : "пусто") + ".");

    var house = el("div", "fg-w4-house");
    var roof = el("div", "fg-w4-roof");
    roof.appendChild(el("span", "fg-w4-whole", whole));
    var body = el("div", "fg-w4-body");
    var knownPart = el("div", "fg-w4-part fg-w4-known");
    knownPart.appendChild(el("span", "fg-w4-num", known));
    var knownNum = Number(known);
    if (isFinite(knownNum) && knownNum >= 1) {
      var shown = Math.min(Math.round(knownNum), 20);
      var visual = el("span", "fg-w4-visual");
      visual.setAttribute("aria-hidden", "true");
      var src = spriteSrc(item);
      for (var vi = 0; vi < shown; vi++) {
        if (src) visual.appendChild(makeSpriteImg(src, "fg-w4-sprite"));
        else visual.appendChild(el("span", "fg-w4-dot"));
      }
      knownPart.appendChild(visual);
    }
    body.appendChild(knownPart);
    var unknownPart = el("div", "fg-w4-part fg-w4-unknown");
    unknownPart.appendChild(el("span", "fg-w4-unknown-mark", unknown ? "?" : ""));
    body.appendChild(unknownPart);
    house.appendChild(roof);
    house.appendChild(body);
    root.appendChild(house);
  }

  // W5: сотенный квадрат 10x10, missing показываются как «?»
  function renderW5(root, data) {
    data = data || {};
    if (data.mode === "pythagoras") {
      renderW5Pythagoras(root, data);
      return;
    }
    var missing = data.missing || [];
    var highlight = data.highlight || [];
    var missMap = {};
    var hiMap = {};
    var i;
    for (i = 0; i < missing.length; i++) {
      if (!missing[i]) continue;
      missMap[missing[i].row + ":" + missing[i].col] = missing[i];
    }
    for (i = 0; i < highlight.length; i++) {
      if (!highlight[i]) continue;
      hiMap[highlight[i].row + ":" + highlight[i].col] = true;
    }

    root.classList.add("fg-w5");
    root.setAttribute("role", "group");
    root.setAttribute("aria-label", "Сотенный квадрат десять на десять. Пропущено клеток: " + missing.length + ". Выделено клеток: " + highlight.length + ".");

    var grid = el("div", "fg-w5-grid");
    for (var r = 0; r < 10; r++) {
      for (var c = 0; c < 10; c++) {
        var key = r + ":" + c;
        var value = r * 10 + c + 1;
        var cell = el("div", "fg-w5-cell");
        cell.setAttribute("data-row", String(r));
        cell.setAttribute("data-col", String(c));
        if (missMap[key]) {
          cell.classList.add("fg-w5-missing");
          cell.textContent = "?";
          cell.setAttribute("data-value", String(missMap[key].value));
          cell.setAttribute("aria-label", "пропуск");
        } else {
          cell.textContent = String(value);
          cell.setAttribute("data-value", String(value));
        }
        if (hiMap[key]) cell.classList.add("fg-w5-highlight");
        grid.appendChild(cell);
      }
    }
    root.appendChild(grid);
  }

  // W5, режим таблицы Пифагора: заголовки 1–10 и произведения i*j
  function renderW5Pythagoras(root, data) {
    var missing = data.missing || [];
    var highlight = data.highlight || [];
    var missMap = {};
    var hiMap = {};
    var i;
    for (i = 0; i < missing.length; i++) {
      if (!missing[i]) continue;
      missMap[clampInt(missing[i].row, 1, 10) + ":" + clampInt(missing[i].col, 1, 10)] = true;
    }
    for (i = 0; i < highlight.length; i++) {
      if (!highlight[i]) continue;
      hiMap[clampInt(highlight[i].row, 1, 10) + ":" + clampInt(highlight[i].col, 1, 10)] = true;
    }

    root.classList.add("fg-w5", "fg-w5-pythagoras");
    root.setAttribute("role", "group");
    root.setAttribute("aria-label",
      "Таблица Пифагора десять на десять: строки и столбцы от 1 до 10, в клетках произведение. Пропущено клеток: " +
      missing.length + ". Выделено клеток: " + highlight.length + ".");

    var grid = el("div", "fg-w5-grid fg-w5-pyth-grid");
    var corner = el("div", "fg-w5-corner", "×");
    corner.setAttribute("aria-hidden", "true");
    grid.appendChild(corner);
    var c;
    for (c = 1; c <= 10; c++) {
      var colHead = el("div", "fg-w5-head fg-w5-head-col", c);
      colHead.setAttribute("data-col", String(c));
      grid.appendChild(colHead);
    }
    for (var r = 1; r <= 10; r++) {
      var rowHead = el("div", "fg-w5-head fg-w5-head-row", r);
      rowHead.setAttribute("data-row", String(r));
      grid.appendChild(rowHead);
      for (c = 1; c <= 10; c++) {
        var key = r + ":" + c;
        var value = r * c;
        var cell = el("div", "fg-w5-cell fg-w5-prod");
        cell.setAttribute("data-row", String(r));
        cell.setAttribute("data-col", String(c));
        if (missMap[key]) {
          cell.classList.add("fg-w5-missing");
          cell.textContent = "?";
          cell.setAttribute("data-value", String(value));
          cell.setAttribute("aria-label", "пропуск");
        } else {
          cell.textContent = String(value);
          cell.setAttribute("data-value", String(value));
        }
        if (hiMap[key]) cell.classList.add("fg-w5-highlight");
        grid.appendChild(cell);
      }
    }
    root.appendChild(grid);
  }

  // W6: группы предметов
  function renderW6(root, data) {
    data = data || {};
    var groups = data.groups || [];
    var cols = Number(data.columns);
    if (!isFinite(cols) || cols < 1) cols = Math.min(Math.max(groups.length, 1), 4);
    cols = Math.min(Math.floor(cols), W6_MAX_COLS);
    if (cols < 1) cols = 1;

    var counts = [];
    for (var g = 0; g < groups.length; g++) {
      counts.push(String(groups[g] && groups[g].count !== undefined ? groups[g].count : 0));
    }

    root.classList.add("fg-w6");
    root.setAttribute("role", "img");
    root.setAttribute("aria-label", "Группы предметов: " + groups.length + ". В группах: " + (counts.length ? counts.join(", ") : "пусто") + ".");

    var wrap = el("div", "fg-w6-groups");
    wrap.setAttribute("data-cols", String(cols));
    wrap.style.setProperty("--fg-w6-cols", String(cols));
    for (var i = 0; i < groups.length; i++) {
      var grp = groups[i] || {};
      var n = clampInt(grp.count, 0, 100);
      var tone = grp.tone === "green" ? "green" : "";
      var card = el("div", "fg-w6-group");
      card.setAttribute("data-count", String(n));
      if (tone) {
        card.classList.add("fg-w6-tone-" + tone);
        card.setAttribute("data-tone", tone);
      }
      var items = el("div", "fg-w6-items");
      var iconName = typeof grp.icon === "string" && grp.icon ? grp.icon : "";
      function addItem(extraCls, parent) {
        var box = parent || items;
        if (iconName) {
          var cls = tone ? "fg-tone-" + tone : "";
          if (extraCls) cls = cls ? cls + " " + extraCls : extraCls;
          box.appendChild(makeItem(iconName, cls));
        } else {
          var dcls = "fg-dot" + (tone ? " fg-tone-" + tone : "") + (extraCls ? " " + extraCls : "");
          var node = el("span", dcls);
          node.setAttribute("aria-hidden", "true");
          box.appendChild(node);
        }
      }
      if (Array.isArray(grp.terms) && grp.terms.length) {
        // группы-слагаемые (M11-B): каждая кучка отдельно, между ними «+»
        card.classList.add("fg-w6-terms");
        for (var ti = 0; ti < grp.terms.length; ti++) {
          if (ti > 0) {
            var plus = el("span", "fg-w6-plus", "+");
            plus.setAttribute("aria-hidden", "true");
            items.appendChild(plus);
          }
          var termN = clampInt(grp.terms[ti], 0, 20);
          var termBox = el("span", "fg-w6-term");
          termBox.setAttribute("data-term", String(termN));
          for (var tj = 0; tj < termN; tj++) addItem("", termBox);
          items.appendChild(termBox);
        }
      } else if (n === 0 && iconName === "plate") {
        addItem("fg-plate-empty");
        card.setAttribute("data-empty", "true");
      } else {
        for (var j = 0; j < n; j++) addItem("");
      }
      card.appendChild(items);
      if (grp.label !== undefined && grp.label !== null && grp.label !== "") {
        card.appendChild(el("div", "fg-w6-label", grp.label));
      }
      wrap.appendChild(card);
    }
    root.appendChild(wrap);
  }

  // W7: компактная схема условия (M11-B) — карточки-чипы с иконками-спрайтами и знаками
  function renderW7(root, data) {
    data = data || {};
    var items = Array.isArray(data.items) ? data.items : [];
    root.classList.add("fg-w7");
    var texts = [];
    var strip = el("div", "fg-w7-strip");
    for (var i = 0; i < items.length; i++) {
      var it = items[i] || {};
      if (it.kind === "op") {
        strip.appendChild(el("span", "fg-w7-op", String(it.text || "")));
        texts.push(String(it.text || ""));
        continue;
      }
      var chip = el("span", "fg-w7-chip" + (it.tone === "ask" ? " fg-w7-ask" : ""));
      if (it.icon) {
        var src = spriteSrc(it.icon);
        if (src) {
          var im = makeSpriteImg(src, "fg-w7-icon");
          chip.appendChild(im);
        }
      }
      chip.appendChild(el("span", "fg-w7-text", String(it.text == null ? "" : it.text)));
      strip.appendChild(chip);
      texts.push(String(it.text == null ? "" : it.text));
    }
    root.setAttribute("role", "img");
    root.setAttribute("aria-label", "Схема условия: " + texts.join(" ") + ".");
    root.appendChild(strip);
  }

  var RENDERERS = {
    W1: renderW1,
    W2: renderW2,
    W3: renderW3,
    W4: renderW4,
    W5: renderW5,
    W6: renderW6,
    W7: renderW7
  };

  F.Widgets = F.Widgets || {};
  F.Widgets.ITEM_SPRITES = ITEM_SPRITES;
  F.Widgets.render = function (container, visual) {
    if (!container || !visual) {
      return { destroy: function () {} };
    }
    var root = el("div", "fg-widget fg-widget-" + String(visual.widget || ""));
    container.appendChild(root);
    var fn = RENDERERS[visual.widget];
    if (fn) {
      fn(root, visual.data || {});
    }
    return {
      destroy: function () {
        if (root.parentNode) root.parentNode.removeChild(root);
      }
    };
  };
})(window.Ferma = window.Ferma || {});
