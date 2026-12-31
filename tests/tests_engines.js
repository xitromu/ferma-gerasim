(function () {
  "use strict";

  var F = window.Ferma = window.Ferma || {};
  var T = window.FermaTests = window.FermaTests || [];

  function test(name, fn) {
    T.push({ name: name, fn: fn });
  }

  function assert(cond, msg) {
    if (!cond) throw new Error(msg || "условие не выполнено");
  }

  function assertEq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error((msg || "сравнение") + ": ожидалось " + JSON.stringify(expected) + ", получено " + JSON.stringify(actual));
    }
  }

  function makeHost() {
    var d = document.createElement("div");
    d.className = "fg-test-host";
    document.body.appendChild(d);
    return d;
  }

  function removeHost(d) {
    if (d && d.parentNode) d.parentNode.removeChild(d);
  }

  function q(root, sel) {
    return root.querySelector(sel);
  }

  function qa(root, sel) {
    return Array.prototype.slice.call(root.querySelectorAll(sel));
  }

  function click(node, msg) {
    assert(node, msg || "элемент для клика не найден");
    node.click();
  }

  function opt(root, id) {
    return q(root, '.fg-option[data-option-id="' + id + '"]');
  }

  // ---------- Подставные instance по формам контракта ----------

  function choiceData(opts) {
    opts = opts || {};
    return {
      mode: "choice",
      skin: opts.skin || "choice",
      prompt: opts.prompt !== undefined ? opts.prompt : "Сколько будет 2 + 2?",
      speech: opts.speech !== undefined ? opts.speech : "Сколько будет два плюс два?",
      options: opts.options || [
        { id: "o1", label: "3" },
        { id: "o2", label: "4" },
        { id: "o3", label: "5" }
      ],
      answerId: opts.answerId || "o2",
      visual: opts.visual !== undefined ? opts.visual : { widget: "W2", data: { left: 2, right: 2, item: "apple", showEmpty: true } },
      hint: opts.hint || {
        after2: "Посчитай предметы в рамках.",
        steps: ["Сначала посчитай в первой рамке.", "Теперь добавь вторую рамку."]
      }
    };
  }

  function seqData(opts) {
    opts = opts || {};
    return {
      mode: "sequence",
      skin: opts.skin || "train",
      prompt: opts.prompt !== undefined ? opts.prompt : "Продолжи ряд: 10, ?, ?",
      speech: opts.speech !== undefined ? opts.speech : "Продолжи ряд чисел",
      slots: [
        { id: "s1", fixed: 10, expected: null },
        { id: "s2", fixed: null, expected: 11 },
        { id: "s3", fixed: null, expected: 12 }
      ],
      cards: [
        { id: "c1", label: "11", value: 11 },
        { id: "c2", label: "12", value: 12 }
      ],
      hint: {
        after2: "Посмотри на порядок чисел.",
        steps: ["После 10 идёт 11.", "Потом идёт 12."]
      }
    };
  }

  function pairsData() {
    return {
      mode: "pairs",
      skin: "pairs",
      prompt: "Соедини примеры с ответами.",
      speech: "Соедини примеры с ответами.",
      left: [
        { id: "l1", label: "2 + 3" },
        { id: "l2", label: "5 + 1" }
      ],
      right: [
        { id: "r1", label: "5" },
        { id: "r2", label: "6" }
      ],
      pairs: { l1: "r1", l2: "r2" },
      hint: {
        after2: "Посчитай каждый пример.",
        steps: ["Два плюс три — это пять.", "Пять плюс один — это шесть."]
      }
    };
  }

  function mountUI(instance, extra) {
    extra = extra || {};
    var host = makeHost();
    var rec = { host: host, complete: [], exit: 0, said: [], events: [], root: null, api: null };
    var audio = extra.audio !== undefined ? extra.audio : { say: function (t) { rec.said.push(t); } };
    host.addEventListener("ferma:next", function (ev) { rec.events.push(ev.detail); });
    rec.api = F.ExerciseUI.create({
      mount: host,
      exercise: { id: extra.exerciseId || "t-01", title: "Тест" },
      instance: instance,
      onComplete: function (res) { rec.complete.push(res); },
      onExit: function () { rec.exit++; },
      audio: audio
    });
    rec.root = host.querySelector(".fg-exercise");
    return rec;
  }

  // ======================= ВИДЖЕТЫ W1–W6 =======================

  test("widgets: W1 лента-окно чисел с метками и подсветкой", function () {
    var box = makeHost();
    try {
      var api = F.Widgets.render(box, {
        widget: "W1",
        data: { min: 0, max: 100, step: 1, windowStart: 40, windowEnd: 51, markers: [44, 50], highlight: [45, 46] }
      });
      assert(q(box, ".fg-widget-W1"), "корень W1");
      var cells = qa(box, ".fg-w1-cell");
      assertEq(cells.length, 12, "окно из 12 чисел");
      assertEq(cells[0].getAttribute("data-number"), "40", "первое число окна");
      assertEq(cells[11].getAttribute("data-number"), "51", "последнее число окна");
      assertEq(qa(box, ".fg-w1-marker").length, 2, "метки");
      assertEq(qa(box, ".fg-w1-highlight").length, 2, "подсветка");
      assertEq(qa(box, ".fg-w1-round").length, 2, "круглые 40 и 50");
      assert(q(box, ".fg-w1-direction"), "направление видно");
      assert(q(box, ".fg-w1-overview"), "обзор сотни");
      var aria = q(box, ".fg-widget").getAttribute("aria-label");
      assert(aria && aria.indexOf("40") !== -1 && aria.indexOf("51") !== -1, "aria-label содержит окно");
      api.destroy();
      assertEq(box.children.length, 0, "destroy удалил W1");
    } finally {
      removeHost(box);
    }
  });

  test("widgets: W2 рамка 10+10", function () {
    var box = makeHost();
    try {
      var api = F.Widgets.render(box, { widget: "W2", data: { left: 7, right: 3, item: "egg", showEmpty: true } });
      var frames = qa(box, ".fg-w2-frame");
      assertEq(frames.length, 2, "две рамки");
      assertEq(qa(frames[0], ".fg-item").length, 7, "в первой 7 предметов");
      assertEq(qa(frames[1], ".fg-item").length, 3, "во второй 3 предмета");
      assertEq(qa(box, ".fg-w2-cell").length, 20, "20 клеток");
      assertEq(qa(box, ".fg-w2-empty").length, 10, "10 пустых клеток видны");
      assertEq(frames[0].getAttribute("data-count"), "7");
      api.destroy();
      assertEq(box.children.length, 0, "destroy удалил W2");

      api = F.Widgets.render(box, { widget: "W2", data: { left: 0, right: 10, item: "grain", showEmpty: false } });
      assertEq(qa(box, ".fg-item").length, 10, "10 предметов во второй рамке");
      assertEq(qa(box, ".fg-w2-empty").length, 0, "пустые клетки скрыты");
      api.destroy();
    } finally {
      removeHost(box);
    }
  });

  test("widgets: W3 бусы-десятка 20 бусин группами по 5", function () {
    var box = makeHost();
    try {
      var api = F.Widgets.render(box, { widget: "W3", data: { count: 13, highlight: [14, 15], crossed: [16, 17] } });
      assertEq(qa(box, ".fg-bead").length, 20, "20 бусин");
      assertEq(qa(box, ".fg-w3-group").length, 4, "4 группы");
      assertEq(qa(box, ".fg-bead-on").length, 13, "заполнено 13");
      assertEq(qa(box, ".fg-bead-off").length, 7, "пустых 7");
      assertEq(qa(box, ".fg-bead-highlight").length, 2, "подсвечено 2");
      assertEq(qa(box, ".fg-bead-crossed").length, 2, "зачёркнуто 2");
      assert(q(box, '.fg-bead[data-index="13"]').classList.contains("fg-bead-on"), "13-я бусина надета");
      assert(q(box, '.fg-bead[data-index="14"]').classList.contains("fg-bead-off"), "14-я бусина пустая");
      assert(q(box, '.fg-bead[data-index="14"]').classList.contains("fg-bead-highlight"), "14-я подсвечена");
      api.destroy();
      assertEq(box.children.length, 0, "destroy удалил W3");
    } finally {
      removeHost(box);
    }
  });

  test("widgets: W4 домик «целое — две части»", function () {
    var box = makeHost();
    try {
      var api = F.Widgets.render(box, { widget: "W4", data: { whole: 10, known: 4, unknown: true } });
      assert(q(box, ".fg-w4-house"), "домик");
      assert(q(box, ".fg-w4-roof"), "крыша");
      assert(q(box, ".fg-w4-body"), "основание");
      assertEq(q(box, ".fg-w4-whole").textContent, "10", "целое");
      assertEq(q(box, ".fg-w4-known").textContent, "4", "известная часть");
      assertEq(q(box, ".fg-w4-unknown").textContent, "?", "неизвестная часть");
      api.destroy();
      assertEq(box.children.length, 0, "destroy удалил W4");
    } finally {
      removeHost(box);
    }
  });

  test("widgets: W5 сотенный квадрат 10x10", function () {
    var box = makeHost();
    try {
      var api = F.Widgets.render(box, {
        widget: "W5",
        data: {
          missing: [{ row: 0, col: 0, value: 1 }, { row: 9, col: 9, value: 100 }],
          highlight: [{ row: 2, col: 3 }]
        }
      });
      assertEq(qa(box, ".fg-w5-cell").length, 100, "100 клеток");
      assertEq(qa(box, ".fg-w5-missing").length, 2, "два пропуска");
      var m1 = q(box, '.fg-w5-cell[data-row="0"][data-col="0"]');
      var m2 = q(box, '.fg-w5-cell[data-row="9"][data-col="9"]');
      assertEq(m1.textContent, "?", "пропуск — вопросительный знак");
      assertEq(m2.textContent, "?", "второй пропуск — вопросительный знак");
      assertEq(m1.getAttribute("data-value"), "1", "значение первого пропуска");
      assertEq(m2.getAttribute("data-value"), "100", "значение второго пропуска");
      assertEq(q(box, '.fg-w5-cell[data-row="0"][data-col="1"]').textContent, "2", "обычная клетка");
      assertEq(q(box, '.fg-w5-cell[data-row="3"][data-col="3"]').textContent, "34", "число 34 на месте");
      assertEq(qa(box, ".fg-w5-highlight").length, 1, "одна подсветка");
      assert(q(box, '.fg-w5-cell[data-row="2"][data-col="3"]').classList.contains("fg-w5-highlight"), "подсвечена (2,3)");
      api.destroy();
      assertEq(box.children.length, 0, "destroy удалил W5");
    } finally {
      removeHost(box);
    }
  });

  test("widgets: W6 группы предметов", function () {
    var box = makeHost();
    try {
      var api = F.Widgets.render(box, {
        widget: "W6",
        data: { groups: [{ count: 3, label: "Яблоки" }, { count: 4 }, { count: 2 }], columns: 3 }
      });
      assertEq(qa(box, ".fg-w6-group").length, 3, "3 группы");
      assertEq(qa(box, ".fg-dot").length, 9, "3+4+2 точек");
      assertEq(qa(box, ".fg-w6-group")[0].getAttribute("data-count"), "3");
      assertEq(q(box, ".fg-w6-label").textContent, "Яблоки", "подпись группы");
      api.destroy();
      assertEq(box.children.length, 0, "destroy удалил W6");

      api = F.Widgets.render(box, { widget: "W6", data: { groups: [{ count: 2, icon: "apple" }, { count: 2, icon: "apple" }] } });
      assertEq(qa(box, ".fg-item").length, 4, "иконки предметов");
      api.destroy();
    } finally {
      removeHost(box);
    }
  });

  test("widgets: null и минимальные данные рендерятся без исключений", function () {
    var box = makeHost();
    try {
      var res = F.Widgets.render(box, null);
      assert(res && typeof res.destroy === "function", "render(null) возвращает destroy");
      assertEq(box.children.length, 0, "null ничего не рисует");
      ["W1", "W2", "W3", "W4", "W5", "W6"].forEach(function (w) {
        var api = F.Widgets.render(box, { widget: w, data: {} });
        assert(box.querySelector(".fg-widget-" + w), "минимальные данные " + w);
        api.destroy();
      });
      assertEq(box.children.length, 0, "destroy убрал все виджеты");
    } finally {
      removeHost(box);
    }
  });

  test("widgets: W1 direction back — убывающий порядок и подпись «← назад»", function () {
    var box = makeHost();
    try {
      var api = F.Widgets.render(box, {
        widget: "W1",
        data: { min: 1, max: 10, step: 1, windowStart: 10, windowEnd: 1, direction: "back", markers: [8], highlight: [7, 9] }
      });
      var cells = qa(box, ".fg-w1-cell");
      assertEq(cells.length, 10, "окно из 10 чисел");
      var nums = cells.map(function (c) { return Number(c.getAttribute("data-number")); });
      assertEq(nums.join(","), "10,9,8,7,6,5,4,3,2,1", "числа идут по убыванию");
      var cap = q(box, ".fg-w1-direction").textContent;
      assert(cap.indexOf("← назад") !== -1, "подпись «← назад»: " + cap);
      assert(cap.indexOf("→ вперёд") === -1, "нет подписи «→ вперёд»");
      assertEq(q(box, ".fg-widget").getAttribute("data-direction"), "back", "атрибут направления");
      assertEq(qa(box, ".fg-w1-marker").length, 1, "метка сохранена");
      assert(q(box, '.fg-w1-cell[data-number="8"]').classList.contains("fg-w1-marker"), "метка на 8");
      assertEq(qa(box, ".fg-w1-highlight").length, 2, "подсветка сохранена");
      assert(q(box, '.fg-w1-cell[data-number="7"]').classList.contains("fg-w1-highlight"), "подсветка на 7");
      assert(q(box, '.fg-w1-cell[data-number="10"]').classList.contains("fg-w1-round"), "круглое 10 выделено");
      var aria = q(box, ".fg-widget").getAttribute("aria-label");
      assert(aria.indexOf("назад") !== -1, "aria-label называет направление");
      api.destroy();

      api = F.Widgets.render(box, { widget: "W1", data: { min: 0, max: 100, step: 1, windowStart: 40, windowEnd: 51, markers: [], highlight: [] } });
      assertEq(qa(box, ".fg-w1-cell")[0].getAttribute("data-number"), "40", "без direction — вперёд");
      assertEq(q(box, ".fg-w1-direction").textContent, "Направление: → вперёд", "подпись по умолчанию");
      assertEq(q(box, ".fg-widget").getAttribute("data-direction"), "forward", "по умолчанию forward");
      api.destroy();

      api = F.Widgets.render(box, { widget: "W1", data: { min: 1, max: 100, step: 1, windowStart: 46, windowEnd: 55, direction: "back" } });
      var cells2 = qa(box, ".fg-w1-cell");
      assertEq(cells2.length, 10, "окно из 10 чисел при возрастающих границах");
      assertEq(cells2[0].getAttribute("data-number"), "55", "первое число — большее");
      assertEq(cells2[9].getAttribute("data-number"), "46", "последнее число — меньшее");
      api.destroy();
    } finally {
      removeHost(box);
    }
  });

  test("widgets: W6 columns 8 — один ряд, не режется до 6", function () {
    var box = makeHost();
    try {
      var groups = [];
      for (var i = 0; i < 8; i++) groups.push({ count: 1, icon: "hare" });
      var api = F.Widgets.render(box, { widget: "W6", data: { groups: groups, columns: 8 } });
      var wrap = q(box, ".fg-w6-groups");
      assertEq(wrap.getAttribute("data-cols"), "8", "колонок 8");
      assertEq(wrap.style.getPropertyValue("--fg-w6-cols"), "8", "CSS-переменная колонок 8");
      assertEq(qa(box, ".fg-w6-group").length, 8, "все 8 групп на месте");
      assertEq(qa(box, ".fg-item-hare").length, 8, "восемь зайцев");
      api.destroy();

      var many = [];
      for (var k = 0; k < 10; k++) many.push({ count: 1 });
      api = F.Widgets.render(box, { widget: "W6", data: { groups: many, columns: 10 } });
      assertEq(q(box, ".fg-w6-groups").getAttribute("data-cols"), "8", "больше 8 колонок не бывает");
      assertEq(qa(box, ".fg-w6-group").length, 10, "группы не теряются");
      api.destroy();

      api = F.Widgets.render(box, { widget: "W6", data: { groups: [], columns: 3 } });
      assertEq(qa(box, ".fg-w6-group").length, 0, "пустой список групп");
      assertEq(q(box, ".fg-w6-groups").getAttribute("data-cols"), "3", "columns:3 сохраняется");
      api.destroy();
    } finally {
      removeHost(box);
    }
  });

  test("widgets: W6 tone green, hare, hare_hat, plate(count 0)", function () {
    var box = makeHost();
    try {
      var api = F.Widgets.render(box, {
        widget: "W6",
        data: {
          columns: 3,
          groups: [
            { count: 1, icon: "chick" },
            { count: 1, icon: "chick", tone: "green" },
            { count: 1, icon: "hare" },
            { count: 1, icon: "hare_hat" },
            { count: 0, icon: "plate" },
            { count: 0, icon: "plate" }
          ]
        }
      });
      assertEq(qa(box, ".fg-item-chick").length, 2, "два цыплёнка");
      assertEq(qa(box, ".fg-tone-green").length, 1, "зелёный тон только у одной группы");
      assert(q(box, ".fg-item-chick.fg-tone-green"), "класс тона на предмете цыплёнка");
      assert(q(box, ".fg-w6-tone-green"), "класс тона на группе");
      assertEq(q(box, ".fg-w6-tone-green").getAttribute("data-tone"), "green", "data-tone=green");
      assertEq(qa(box, ".fg-item-hare").length, 1, "заяц без шапки");
      assertEq(qa(box, ".fg-item-hare_hat").length, 1, "заяц в шапке");
      assertEq(qa(box, ".fg-item-plate").length, 2, "две тарелки-заглушки");
      assertEq(qa(box, ".fg-plate-empty").length, 2, "тарелки приглушены как пустые");
      assertEq(qa(box, '.fg-w6-group[data-count="0"]').length, 2, "две пустые группы");
      assertEq(qa(box, '.fg-w6-group[data-count="0"][data-empty="true"]').length, 2, "data-empty у пустых тарелок");
      api.destroy();

      api = F.Widgets.render(box, { widget: "W6", data: { columns: 3, groups: [{ count: 3, icon: "plate" }] } });
      assertEq(qa(box, ".fg-item-plate").length, 3, "три тарелки с едой");
      assertEq(qa(box, ".fg-plate-empty").length, 0, "заглушек нет");
      api.destroy();

      api = F.Widgets.render(box, {
        widget: "W6",
        data: { columns: 3, groups: [{ count: 0, icon: "plate" }, { count: 0, icon: "plate" }, { count: 18, icon: "apple" }] }
      });
      assertEq(qa(box, ".fg-w6-group").length, 3, "три группы");
      assertEq(qa(box, ".fg-item-apple").length, 18, "18 яблок");
      assertEq(qa(box, ".fg-plate-empty").length, 2, "две пустые тарелки");
      assert(q(box, ".fg-widget").getAttribute("aria-label").indexOf("0, 0, 18") !== -1, "aria-подпись количеств");
      api.destroy();
    } finally {
      removeHost(box);
    }
  });

  // ======================= ДВИЖОК ВЫБОРА =======================

  test("choice: верный и неверный вариант", function () {
    var host = makeHost();
    try {
      var root = document.createElement("div");
      host.appendChild(root);
      var answers = [];
      var api = F.Engines.choice.mount({ root: root, instance: choiceData(), onAnswer: function (r) { answers.push(r); } });
      assert(root.classList.contains("fg-choice"), "класс движка");
      assert(q(root, ".fg-widget-W2"), "виджет отрисован");
      assertEq(q(root, ".fg-choice-prompt").textContent, "Сколько будет 2 + 2?", "prompt движка");
      assertEq(qa(root, ".fg-option").length, 3, "три варианта");

      click(opt(root, "o1"));
      assertEq(answers.length, 1, "неверный клик дал ответ");
      assertEq(answers[0].optionId, "o1");
      assertEq(answers[0].correct, false, "o1 неверный");
      click(opt(root, "o2"));
      assertEq(answers.length, 2, "верный клик дал ответ");
      assertEq(answers[1].optionId, "o2");
      assertEq(answers[1].correct, true, "o2 верный");
      api.destroy();
      assertEq(root.children.length, 0, "destroy очистил root");
      assert(!root.classList.contains("fg-engine"), "класс движка снят");
    } finally {
      removeHost(host);
    }
  });

  test("choice: applyWrong, disableOptions, flashCorrect, destroy", function () {
    var host = makeHost();
    try {
      var root = document.createElement("div");
      host.appendChild(root);
      var answers = [];
      var api = F.Engines.choice.mount({ root: root, instance: choiceData(), onAnswer: function (r) { answers.push(r); } });

      api.applyWrong("o1");
      var b1 = opt(root, "o1");
      assert(b1.classList.contains("fg-wrong"), "класс мягкой ошибки");
      assertEq(b1.disabled, true, "неверный вариант отключён");
      click(b1);
      assertEq(answers.length, 0, "по погашенному варианту клик игнорируется");

      api.disableOptions(["o2"]);
      assertEq(opt(root, "o2").disabled, false, "разрешённый вариант активен");
      assert(opt(root, "o3").classList.contains("fg-disabled"), "лишний вариант погашен");
      assertEq(opt(root, "o3").disabled, true, "лишний вариант отключён");

      api.flashCorrect("o2");
      assert(opt(root, "o2").classList.contains("fg-correct"), "верный подсвечен");
      assertEq(opt(root, "o2").disabled, true, "после верного ввод заблокирован");
      assertEq(opt(root, "o3").disabled, true, "остальные отключены");

      var b2 = opt(root, "o2");
      api.destroy();
      click(b2, "кнопка после destroy");
      assertEq(root.children.length, 0, "destroy очистил root");
      assertEq(answers.length, 0, "после destroy ответов нет");
    } finally {
      removeHost(host);
    }
  });

  test("choice: скины choice|bubbles|garden|feeding|road", function () {
    var host = makeHost();
    try {
      ["choice", "bubbles", "garden", "feeding", "road"].forEach(function (skin) {
        var root = document.createElement("div");
        host.appendChild(root);
        var api = F.Engines.choice.mount({ root: root, instance: choiceData({ skin: skin }), onAnswer: function () {} });
        assert(root.classList.contains("fg-choice"), "движок в скине " + skin);
        assert(root.classList.contains("fg-skin-" + skin), "класс скина " + skin);
        assertEq(qa(root, ".fg-option").length, 3, "варианты в скине " + skin);
        api.destroy();
        assert(!root.classList.contains("fg-choice"), "класс движка снят в скине " + skin);
        assertEq(root.children.length, 0, "destroy скина " + skin);
      });
      var root2 = document.createElement("div");
      host.appendChild(root2);
      var api2 = F.Engines.choice.mount({ root: root2, instance: choiceData({ visual: null }), onAnswer: function () {} });
      assertEq(q(root2, ".fg-widget"), null, "без visual виджета нет");
      api2.destroy();
    } finally {
      removeHost(host);
    }
  });

  test("choice: bubbles с длинными подписями (e-01) получает класс fg-bubbles-long", function () {
    var host = makeHost();
    try {
      var rootShort = document.createElement("div");
      host.appendChild(rootShort);
      var apiShort = F.Engines.choice.mount({ root: rootShort, instance: choiceData({ skin: "bubbles" }), onAnswer: function () {} });
      assert(rootShort.classList.contains("fg-skin-bubbles"), "короткие варианты — скин bubbles");
      assert(!rootShort.classList.contains("fg-bubbles-long"), "короткие числовые варианты остаются круглыми пузырями");
      apiShort.destroy();

      var longInst = choiceData({
        skin: "bubbles",
        options: [
          { id: "o1", label: "6 дес. 7 ед." },
          { id: "o2", label: "7 дес. 6 ед." },
          { id: "o3", label: "6 дес. 0 ед." },
          { id: "o4", label: "0 дес. 7 ед." }
        ],
        answerId: "o1"
      });
      var rootLong = document.createElement("div");
      host.appendChild(rootLong);
      var apiLong = F.Engines.choice.mount({ root: rootLong, instance: longInst, onAnswer: function () {} });
      assert(rootLong.classList.contains("fg-skin-bubbles"), "длинные варианты — по-прежнему скин bubbles");
      assert(rootLong.classList.contains("fg-bubbles-long"), "длинные варианты получают класс fg-bubbles-long");
      assertEq(qa(rootLong, ".fg-option").length, 4, "вариантов e-01");
      apiLong.destroy();
      assert(!rootLong.classList.contains("fg-choice"), "класс движка снят");
      assert(!rootLong.classList.contains("fg-bubbles-long"), "класс fg-bubbles-long снят при destroy");
      assertEq(rootLong.children.length, 0, "destroy очистил root");
    } finally {
      removeHost(host);
    }
  });

  // ======================= ДВИЖОК ПОСЛЕДОВАТЕЛЬНОСТИ =======================

  test("sequence: карточка → слот, возврат, верная сборка", function () {
    var host = makeHost();
    try {
      var root = document.createElement("div");
      host.appendChild(root);
      var answers = [];
      var api = F.Engines.sequence.mount({ root: root, instance: seqData(), onAnswer: function (r) { answers.push(r); } });
      assertEq(qa(root, ".fg-slot").length, 3, "три слота");
      assertEq(qa(root, ".fg-slot-fixed").length, 1, "один фиксированный слот");
      assertEq(q(root, ".fg-slot-fixed").textContent, "10", "фиксированное число 10");
      assertEq(qa(root, ".fg-card").length, 2, "две карточки в лотке");

      click(q(root, '.fg-slot[data-slot-id="s2"]'), "пустой слот s2");
      assertEq(answers.length, 0, "без выбранной карточки слот не заполняется");

      click(q(root, '.fg-card[data-card-id="c1"]'), "карточка 11");
      assert(q(root, '.fg-card[data-card-id="c1"]').classList.contains("fg-card-selected"), "карточка выбрана");
      click(q(root, '.fg-slot[data-slot-id="s2"]'), "слот s2");
      assertEq(q(root, '.fg-slot[data-slot-id="s2"]').textContent, "11", "карточка встала в слот");
      assertEq(qa(root, ".fg-card").length, 1, "карточка ушла из лотка");
      assertEq(answers.length, 0, "пока не все слоты заполнены, ответа нет");

      click(q(root, '.fg-slot[data-slot-id="s2"]'), "занятый слот s2");
      assertEq(q(root, '.fg-slot[data-slot-id="s2"]').textContent, "?", "слот снова пустой");
      assertEq(qa(root, ".fg-card").length, 2, "карточка вернулась в лоток");

      click(q(root, '.fg-card[data-card-id="c1"]'));
      click(q(root, '.fg-slot[data-slot-id="s2"]'));
      click(q(root, '.fg-card[data-card-id="c2"]'));
      click(q(root, '.fg-slot[data-slot-id="s3"]'));
      assertEq(answers.length, 1, "один ответ после заполнения");
      assertEq(answers[0].correct, true, "порядок верный");
      assertEq(answers[0].values.join(","), "10,11,12", "значения по порядку слотов");

      api.destroy();
      assertEq(root.children.length, 0, "destroy очистил root");
    } finally {
      removeHost(host);
    }
  });

  test("sequence: неверный порядок, applyWrong и повторная сборка", function () {
    var host = makeHost();
    try {
      var root = document.createElement("div");
      host.appendChild(root);
      var answers = [];
      var api = F.Engines.sequence.mount({ root: root, instance: seqData(), onAnswer: function (r) { answers.push(r); } });

      click(q(root, '.fg-card[data-card-id="c2"]'));
      click(q(root, '.fg-slot[data-slot-id="s2"]'));
      click(q(root, '.fg-card[data-card-id="c1"]'));
      click(q(root, '.fg-slot[data-slot-id="s3"]'));
      assertEq(answers.length, 1, "ответ при неверном порядке");
      assertEq(answers[0].correct, false, "порядок неверный");
      assertEq(answers[0].values.join(","), "10,12,11", "значения неверного порядка");

      api.applyWrong();
      assert(q(root, '.fg-slot[data-slot-id="s2"]').classList.contains("fg-wrong"), "неверный слот s2 подсвечен");
      assert(q(root, '.fg-slot[data-slot-id="s3"]').classList.contains("fg-wrong"), "неверный слот s3 подсвечен");
      assertEq(q(root, '.fg-slot[data-slot-id="s2"]').textContent, "?", "s2 очищен");
      assertEq(q(root, '.fg-slot[data-slot-id="s3"]').textContent, "?", "s3 очищен");
      assertEq(qa(root, ".fg-card").length, 2, "карточки вернулись в лоток");

      click(q(root, '.fg-card[data-card-id="c1"]'));
      click(q(root, '.fg-slot[data-slot-id="s2"]'));
      click(q(root, '.fg-card[data-card-id="c2"]'));
      click(q(root, '.fg-slot[data-slot-id="s3"]'));
      assertEq(answers.length, 2, "второй ответ");
      assertEq(answers[1].correct, true, "после возврата собрано верно");
      api.destroy();
    } finally {
      removeHost(host);
    }
  });

  test("sequence: скины train|road|bridge|chain", function () {
    var host = makeHost();
    try {
      ["train", "road", "bridge", "chain"].forEach(function (skin) {
        var root = document.createElement("div");
        host.appendChild(root);
        var api = F.Engines.sequence.mount({ root: root, instance: seqData({ skin: skin }), onAnswer: function () {} });
        assert(root.classList.contains("fg-sequence"), "движок в скине " + skin);
        assert(root.classList.contains("fg-skin-" + skin), "класс скина " + skin);
        assertEq(qa(root, ".fg-slot").length, 3, "слоты в скине " + skin);
        assertEq(qa(root, ".fg-card").length, 2, "карточки в скине " + skin);
        api.destroy();
        assertEq(root.children.length, 0, "destroy скина " + skin);
      });
    } finally {
      removeHost(host);
    }
  });

  // ======================= ДВИЖОК ПАР =======================

  test("pairs: неверная пара мягко сбрасывается, верная блокируется", function () {
    var host = makeHost();
    var origST = window.setTimeout, origCT = window.clearTimeout;
    var timers = [], nextId = 1;
    window.setTimeout = function (cb, ms) { var id = nextId++; timers.push({ id: id, cb: cb, ms: ms }); return id; };
    window.clearTimeout = function (id) { for (var i = 0; i < timers.length; i++) if (timers[i].id === id) { timers.splice(i, 1); return; } };
    try {
      var root = document.createElement("div");
      host.appendChild(root);
      var answers = [];
      var api = F.Engines.pairs.mount({ root: root, instance: pairsData(), onAnswer: function (r) { answers.push(r); } });
      assertEq(qa(root, ".fg-pair-left").length, 2, "две левые карточки");
      assertEq(qa(root, ".fg-pair-right").length, 2, "две правые карточки");

      click(q(root, '.fg-pair-right[data-id="r1"]'), "правая без выбора слева");
      assertEq(answers.length, 0, "правая без левой не даёт ответа");

      click(q(root, '.fg-pair-left[data-id="l1"]'));
      assert(q(root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-selected"), "левая выбрана");
      click(q(root, '.fg-pair-right[data-id="r2"]'));
      assertEq(answers.length, 1, "неверная пара сообщила об ошибке");
      assertEq(answers[0].correct, false, "пара неверная");
      assert(!q(root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-selected"), "выделение снято");
      assert(q(root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-wrong"), "M11-B: красная подсветка видна");
      assert(q(root, '.fg-pair-right[data-id="r2"]').classList.contains("fg-wrong"), "M11-B: правая тоже подсвечена");
      assert(!q(root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-paired"), "неверная пара не заблокирована");
      assert(!q(root, '.fg-pair-right[data-id="r2"]').classList.contains("fg-paired"), "правая не заблокирована");
      click(q(root, '.fg-pair-left[data-id="l1"]'));
      assert(!q(root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-selected"), "клик по тем же карточкам во время подсветки игнорируется");
      api.applyWrong();
      assert(q(root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-wrong"), "applyWrong не снимает подсветку синхронно");
      var hold = timers.filter(function (t) { return t.ms >= 600 && t.ms <= 800; })[0];
      assert(hold, "таймер снятия подсветки 600–800 мс");
      timers.splice(timers.indexOf(hold), 1);
      hold.cb();
      assert(!q(root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-wrong"), "подсветка снята по таймеру");
      assert(!q(root, '.fg-pair-right[data-id="r2"]').classList.contains("fg-wrong"), "правая подсветка снята");

      click(q(root, '.fg-pair-left[data-id="l1"]'));
      click(q(root, '.fg-pair-right[data-id="r1"]'));
      assert(q(root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-paired"), "верная пара l1-r1 заблокирована");
      assert(q(root, '.fg-pair-right[data-id="r1"]').classList.contains("fg-paired"));
      assertEq(q(root, '.fg-pair-left[data-id="l1"]').disabled, true, "l1 отключена");
      assertEq(answers.length, 1, "пока не все пары, correct:true не отправлен");

      click(q(root, '.fg-pair-left[data-id="l2"]'));
      click(q(root, '.fg-pair-right[data-id="r2"]'));
      assertEq(answers.length, 2, "все пары собраны");
      assertEq(answers[1].correct, true, "все пары верны");

      api.destroy();
      assertEq(root.children.length, 0, "destroy очистил root");
      assertEq(timers.length, 0, "destroy очистил таймер подсветки");
    } finally {
      window.setTimeout = origST;
      window.clearTimeout = origCT;
      removeHost(host);
    }
  });

  // ======================= ЭКРАН УПРАЖНЕНИЯ: ЛЕСТНИЦА =======================

  test("ExerciseUI: 0 ошибок → firstTry:true, attempts:1, праздник и блокировка", function () {
    var rec = mountUI(choiceData());
    try {
      assert(rec.root, "корень упражнения создан");
      assertEq(q(rec.root, ".fg-prompt").textContent, "Сколько будет 2 + 2?", "prompt на экране");
      assertEq(rec.said.length, 1, "озвучка вызвана");
      assertEq(rec.said[0], "Сколько будет два плюс два?", "текст озвучки");
      assert(q(rec.root, ".fg-widget-W2"), "виджет показан");

      click(opt(rec.root, "o2"));
      assertEq(rec.complete.length, 1, "onComplete ровно один раз");
      assertEq(rec.complete[0].firstTry, true, "firstTry:true");
      assertEq(rec.complete[0].attempts, 1, "attempts:1");
      assertEq(Object.keys(rec.complete[0]).sort().join(","), "attempts,errors,firstTry", "поля результата");

      var cel = q(rec.root, ".fg-celebrate");
      assert(cel && !cel.hidden, "праздник показан");
      assert(q(cel, ".fg-next"), "кнопка «Дальше» есть");
      assert(q(rec.root, ".fg-stage").classList.contains("fg-locked"), "ввод заблокирован");

      click(opt(rec.root, "o2"));
      click(opt(rec.root, "o3"));
      assertEq(rec.complete.length, 1, "после завершения onComplete не повторяется");

      click(q(rec.root, ".fg-next"));
      assertEq(rec.events.length, 1, "событие «Дальше» отправлено один раз");
      click(q(rec.root, ".fg-next"));
      assertEq(rec.events.length, 1, "двойной тап по «Дальше» не дублируется");
    } finally {
      removeHost(rec.host);
    }
  });

  test("ExerciseUI: 1 ошибка → «Попробуем ещё раз», вариант гаснет, firstTry:false", function () {
    var rec = mountUI(choiceData());
    try {
      click(opt(rec.root, "o1"));
      assertEq(rec.complete.length, 0, "после ошибки завершения нет");
      var fb = q(rec.root, ".fg-feedback");
      assert(fb && !fb.hidden, "сообщение показано");
      assert(fb.textContent.indexOf("Попробуем ещё раз") !== -1, "мягкая фраза после 1 ошибки");
      assert(opt(rec.root, "o1").classList.contains("fg-wrong"), "неверный вариант погашен");
      assertEq(opt(rec.root, "o1").disabled, true, "неверный вариант отключён");
      assertEq(opt(rec.root, "o2").disabled, false, "верный остался активным");
      assertEq(q(rec.root, ".fg-hint").hidden, true, "подсказки после 1 ошибки нет");
      assertEq(rec.complete.length, 0);

      click(opt(rec.root, "o2"));
      assertEq(rec.complete.length, 1, "onComplete один раз");
      assertEq(rec.complete[0].firstTry, false, "firstTry:false");
      assertEq(rec.complete[0].attempts, 2, "attempts:2");
    } finally {
      removeHost(rec.host);
    }
  });

  test("ExerciseUI: 2 ошибки → hint.after2 и сужение вариантов", function () {
    var data = choiceData({
      options: [
        { id: "o1", label: "3" },
        { id: "o2", label: "5" },
        { id: "o3", label: "4" },
        { id: "o4", label: "6" }
      ],
      answerId: "o3"
    });
    var rec = mountUI(data);
    try {
      click(opt(rec.root, "o1"));
      click(opt(rec.root, "o2"));
      assertEq(rec.complete.length, 0, "завершения нет");
      var hint = q(rec.root, ".fg-hint");
      assert(!hint.hidden, "подсказка показана");
      assertEq(q(rec.root, ".fg-hint-after2").textContent, "Посчитай предметы в рамках.", "текст after2");
      assert(q(rec.root, ".fg-feedback").textContent.indexOf("вместе") !== -1, "фраза «Давай посмотрим вместе»");
      assertEq(opt(rec.root, "o1").disabled, true, "первый неверный отключён");
      assertEq(opt(rec.root, "o2").disabled, true, "второй неверный отключён");
      assertEq(opt(rec.root, "o3").disabled, false, "верный вариант остался");
      assertEq(opt(rec.root, "o4").disabled, false, "один неверный вариант остался");
      assertEq(opt(rec.root, "o4").classList.contains("fg-disabled"), false, "неверный не погашен");

      click(opt(rec.root, "o3"));
      assertEq(rec.complete.length, 1, "onComplete один раз");
      assertEq(rec.complete[0].firstTry, false, "firstTry:false");
      assertEq(rec.complete[0].attempts, 3, "attempts:3");
    } finally {
      removeHost(rec.host);
    }
  });

  test("ExerciseUI: 3 ошибки → шаг подсказки, верный выбор делает ребёнок, firstTry:false", function () {
    var data = choiceData({
      options: [
        { id: "o1", label: "3" },
        { id: "o2", label: "5" },
        { id: "o3", label: "4" },
        { id: "o4", label: "6" }
      ],
      answerId: "o3"
    });
    var rec = mountUI(data);
    try {
      click(opt(rec.root, "o1"));
      click(opt(rec.root, "o2"));
      click(opt(rec.root, "o4"));
      assertEq(rec.complete.length, 0, "после 3 ошибок завершения ещё нет");
      var steps = qa(rec.root, ".fg-steps li");
      assertEq(steps.length, 1, "показан первый шаг");
      assertEq(steps[0].textContent, "Сначала посчитай в первой рамке.", "текст шага");
      assertEq(opt(rec.root, "o3").disabled, false, "верный вариант доступен ребёнку");
      assertEq(opt(rec.root, "o1").disabled, true);
      assertEq(opt(rec.root, "o2").disabled, true);
      assertEq(opt(rec.root, "o4").disabled, true);

      click(opt(rec.root, "o3"));
      assertEq(rec.complete.length, 1, "onComplete один раз");
      assertEq(rec.complete[0].firstTry, false, "после 3 ошибок firstTry:false");
      assertEq(rec.complete[0].attempts, 4, "attempts:4");
    } finally {
      removeHost(rec.host);
    }
  });

  test("ExerciseUI: 3+ ошибок в sequence → шаги по одному, карточки возвращаются", function () {
    var rec = mountUI(seqData());
    try {
      function placeWrong() {
        click(q(rec.root, '.fg-card[data-card-id="c2"]'));
        click(q(rec.root, '.fg-slot[data-slot-id="s2"]'));
        click(q(rec.root, '.fg-card[data-card-id="c1"]'));
        click(q(rec.root, '.fg-slot[data-slot-id="s3"]'));
      }
      placeWrong();
      assertEq(rec.complete.length, 0, "после 1 ошибки завершения нет");
      assert(q(rec.root, ".fg-feedback").textContent.indexOf("Попробуем ещё раз") !== -1, "мягкая фраза");
      assertEq(qa(rec.root, ".fg-card").length, 2, "карточки вернулись в лоток");
      assertEq(q(rec.root, '.fg-slot[data-slot-id="s2"]').textContent, "?", "слот s2 очищен");
      assertEq(q(rec.root, '.fg-slot[data-slot-id="s3"]').textContent, "?", "слот s3 очищен");
      assert(q(rec.root, '.fg-slot[data-slot-id="s2"]').classList.contains("fg-wrong"), "неверный слот подсвечен");

      placeWrong();
      assert(!q(rec.root, ".fg-hint").hidden, "после 2 ошибок показана подсказка");
      assertEq(qa(rec.root, ".fg-steps li").length, 0, "шагов после 2 ошибок нет");

      placeWrong();
      var steps = qa(rec.root, ".fg-steps li");
      assertEq(steps.length, 1, "после 3 ошибок — первый шаг");
      assertEq(steps[0].textContent, "После 10 идёт 11.", "текст первого шага");
      assertEq(rec.complete.length, 0, "завершения нет");

      placeWrong();
      steps = qa(rec.root, ".fg-steps li");
      assertEq(steps.length, 2, "после 4 ошибок — второй шаг");
      assertEq(steps[1].textContent, "Потом идёт 12.", "текст второго шага");
      assert(steps[1].classList.contains("fg-step-current"), "последний шаг выделен");
      assertEq(rec.complete.length, 0, "завершения всё ещё нет");

      click(q(rec.root, '.fg-card[data-card-id="c1"]'));
      click(q(rec.root, '.fg-slot[data-slot-id="s2"]'));
      click(q(rec.root, '.fg-card[data-card-id="c2"]'));
      click(q(rec.root, '.fg-slot[data-slot-id="s3"]'));
      assertEq(rec.complete.length, 1, "onComplete один раз");
      assertEq(rec.complete[0].firstTry, false, "firstTry:false");
      assertEq(rec.complete[0].attempts, 5, "attempts:5");
    } finally {
      removeHost(rec.host);
    }
  });

  test("ExerciseUI: двойной клик не вызывает onComplete дважды", function () {
    var rec = mountUI(choiceData());
    try {
      var b = opt(rec.root, "o2");
      b.click();
      b.click();
      b.click();
      assertEq(rec.complete.length, 1, "двойной/тройной клик по верному = один onComplete");
    } finally {
      removeHost(rec.host);
    }

    var rec2 = mountUI(choiceData());
    try {
      var w = opt(rec2.root, "o1");
      w.click();
      w.click();
      assertEq(rec2.complete.length, 0, "завершения нет");
      click(opt(rec2.root, "o2"));
      assertEq(rec2.complete.length, 1);
      assertEq(rec2.complete[0].attempts, 2, "двойной тап по неверному = одна попытка");
    } finally {
      removeHost(rec2.host);
    }
  });

  test("ExerciseUI: кнопка «Назад» вызывает onExit один раз", function () {
    var rec = mountUI(choiceData());
    try {
      var back = q(rec.root, ".fg-back");
      assert(back, "кнопка Назад есть");
      click(back);
      assertEq(rec.exit, 1, "onExit вызван один раз");
      assertEq(rec.host.querySelector(".fg-exercise"), null, "DOM упражнения удалён");
      click(back);
      assertEq(rec.exit, 1, "повторный клик не дублирует onExit");
      assertEq(rec.complete.length, 0, "onComplete не вызывался");
    } finally {
      removeHost(rec.host);
    }
  });

  test("ExerciseUI: «Повтор» озвучивает снова, ошибка audio не ломает экран", function () {
    var rec = mountUI(choiceData());
    try {
      assertEq(rec.said.length, 1, "озвучка при старте");
      click(q(rec.root, ".fg-repeat"), "кнопка Повтор");
      assertEq(rec.said.length, 2, "Повтор вызывает say ещё раз");
      assert(q(rec.root, ".fg-prompt").classList.contains("fg-prompt-pulse"), "вопрос подсвечен");
    } finally {
      removeHost(rec.host);
    }

    var host = makeHost();
    var thrown = false;
    try {
      var api = F.ExerciseUI.create({
        mount: host,
        exercise: { id: "t-audio" },
        instance: choiceData(),
        onComplete: function () {},
        onExit: function () {},
        audio: { say: function () { throw new Error("boom"); } }
      });
      assert(host.querySelector(".fg-exercise"), "упражнение создано несмотря на ошибку audio");
      api.destroy();
    } catch (e) {
      thrown = true;
    } finally {
      removeHost(host);
    }
    assert(!thrown, "ошибка audio.say не ломает упражнение");
  });

  test("ExerciseUI: пара «неверная → верная» для pairs", function () {
    var origST = window.setTimeout, origCT = window.clearTimeout;
    var timers = [], nextId = 1;
    window.setTimeout = function (cb, ms) { var id = nextId++; timers.push({ id: id, cb: cb, ms: ms }); return id; };
    window.clearTimeout = function (id) { for (var i = 0; i < timers.length; i++) if (timers[i].id === id) { timers.splice(i, 1); return; } };
    var rec = mountUI(pairsData());
    try {
      assertEq(qa(rec.root, ".fg-pair-card").length, 4, "четыре карточки");
      click(q(rec.root, '.fg-pair-left[data-id="l1"]'));
      assert(q(rec.root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-selected"), "левая выбрана");
      click(q(rec.root, '.fg-pair-right[data-id="r2"]'));
      assertEq(rec.complete.length, 0, "неверная пара не завершает упражнение");
      assert(q(rec.root, ".fg-feedback").textContent.indexOf("Попробуем ещё раз") !== -1, "мягкая фраза после ошибки");
      assert(!q(rec.root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-paired"), "неверная пара не заблокирована");
      assert(!q(rec.root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-selected"), "выделение снято");
      assert(q(rec.root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-wrong"), "M11-B: подсветка ошибки видна");
      var holdT = timers.filter(function (t) { return t.ms >= 600 && t.ms <= 800; })[0];
      assert(holdT, "таймер подсветки 600–800 мс");
      timers.splice(timers.indexOf(holdT), 1);
      holdT.cb();
      assert(!q(rec.root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-wrong"), "подсветка снята по таймеру");

      click(q(rec.root, '.fg-pair-left[data-id="l1"]'));
      click(q(rec.root, '.fg-pair-right[data-id="r1"]'));
      assert(q(rec.root, '.fg-pair-left[data-id="l1"]').classList.contains("fg-paired"), "верная пара заблокирована");
      assertEq(rec.complete.length, 0, "пока не все пары, завершения нет");

      click(q(rec.root, '.fg-pair-left[data-id="l2"]'));
      click(q(rec.root, '.fg-pair-right[data-id="r2"]'));
      assertEq(rec.complete.length, 1, "onComplete один раз");
      assertEq(rec.complete[0].firstTry, false, "firstTry:false после ошибки");
      assertEq(rec.complete[0].attempts, 2, "attempts:2");
      assert(q(rec.root, ".fg-celebrate") && !q(rec.root, ".fg-celebrate").hidden, "праздник показан");
    } finally {
      window.setTimeout = origST;
      window.clearTimeout = origCT;
      removeHost(rec.host);
    }
  });

  test("ExerciseUI: destroy убирает DOM и блокирует ответы", function () {
    var rec = mountUI(choiceData());
    try {
      var b = opt(rec.root, "o2");
      rec.api.destroy();
      assertEq(rec.host.querySelector(".fg-exercise"), null, "DOM удалён");
      click(b);
      assertEq(rec.complete.length, 0, "после destroy onComplete не вызывается");
    } finally {
      removeHost(rec.host);
    }
  });

  // ======================= M2-C: ДВИЖОК MULTI =======================

  function multiData(opts) {
    opts = opts || {};
    return {
      mode: "multi",
      skin: opts.skin || "choice",
      prompt: opts.prompt !== undefined ? opts.prompt : "Найди все примеры с ответом 36.",
      speech: opts.speech !== undefined ? opts.speech : "Найди все примеры с ответом тридцать шесть.",
      options: opts.options || [
        { id: "o1", label: "4×9" },
        { id: "o2", label: "6×6" },
        { id: "o3", label: "7×5" },
        { id: "o4", label: "8×4" }
      ],
      correctIds: opts.correctIds || ["o1", "o2"],
      visual: opts.visual !== undefined ? opts.visual : { widget: "W5", data: { mode: "pythagoras", highlight: [{ row: 4, col: 9 }] } },
      hint: opts.hint || {
        after2: "Вспомни таблицу умножения.",
        steps: ["Четыре умножить на девять — тридцать шесть.", "Шесть умножить на шесть — тоже тридцать шесть."]
      }
    };
  }

  function multiFiveData() {
    return multiData({
      options: [
        { id: "o1", label: "4×9" },
        { id: "o2", label: "6×6" },
        { id: "o3", label: "7×5" },
        { id: "o4", label: "8×4" },
        { id: "o5", label: "9×3" }
      ],
      correctIds: ["o1", "o2"]
    });
  }

  function mopt(root, id) {
    return q(root, '.fg-multi-option[data-option-id="' + id + '"]');
  }

  function mcheck(root) {
    return q(root, ".fg-multi-check");
  }

  function sortedIds(arr) {
    return arr.slice().sort().join(",");
  }

  if (F.Engines && F.Engines.multi) {
    test("multi: тап отмечает и снимает вариант, ответ не отправляется", function () {
      var host = makeHost();
      try {
        var root = document.createElement("div");
        host.appendChild(root);
        var answers = [];
        var api = F.Engines.multi.mount({ root: root, instance: multiData(), onAnswer: function (r) { answers.push(r); } });
        assert(root.classList.contains("fg-multi"), "класс движка multi");
        assert(root.classList.contains("fg-skin-choice"), "скин по умолчанию choice");
        assert(q(root, ".fg-widget-W5"), "виджет отрисован");
        assert(q(root, ".fg-w5-pythagoras"), "виджет в режиме таблицы Пифагора");
        assertEq(q(root, ".fg-multi-prompt").textContent, "Найди все примеры с ответом 36.", "prompt движка");
        assertEq(qa(root, ".fg-multi-option").length, 4, "четыре варианта");
        var btn = mcheck(root);
        assert(btn, "кнопка «Проверить» есть");
        assertEq(btn.disabled, true, "«Проверить» неактивна без выбора");
        assertEq(btn.textContent, "Проверить", "подпись кнопки");

        click(mopt(root, "o1"));
        assert(mopt(root, "o1").classList.contains("fg-selected"), "o1 отмечен");
        assertEq(mopt(root, "o1").getAttribute("aria-pressed"), "true", "aria-pressed у o1");
        assertEq(btn.disabled, false, "«Проверить» активна после выбора");
        click(mopt(root, "o2"));
        assert(mopt(root, "o2").classList.contains("fg-selected"), "o2 отмечен");
        assertEq(api.getSelected().join(","), "o1,o2", "выбраны двое");
        click(mopt(root, "o1"));
        assert(!mopt(root, "o1").classList.contains("fg-selected"), "повторный тап снял o1");
        assertEq(mopt(root, "o1").getAttribute("aria-pressed"), "false", "aria-pressed сброшен");
        assertEq(api.getSelected().join(","), "o2", "остался только o2");
        assertEq(answers.length, 0, "тапы по вариантам не отправляют ответ");

        api.destroy();
        assertEq(root.children.length, 0, "destroy очистил root");
        assert(!root.classList.contains("fg-multi"), "класс движка снят");
      } finally {
        removeHost(host);
      }
    });

    test("multi: неверный набор — лишний выбранный и защита от двойной проверки", function () {
      var host = makeHost();
      try {
        var root = document.createElement("div");
        host.appendChild(root);
        var answers = [];
        var api = F.Engines.multi.mount({ root: root, instance: multiData(), onAnswer: function (r) { answers.push(r); } });
        click(mopt(root, "o1"));
        click(mopt(root, "o2"));
        click(mopt(root, "o3"));
        click(mcheck(root));
        assertEq(answers.length, 1, "ответ отправлен один раз");
        assertEq(answers[0].correct, false, "лишний выбранный — неверно");
        assertEq(sortedIds(answers[0].selectedIds), "o1,o2,o3", "выбранные id переданы");
        assertEq(mcheck(root).disabled, true, "после проверки кнопка ждёт applyWrong");

        click(mcheck(root));
        click(mcheck(root));
        assertEq(answers.length, 1, "повторная «Проверить» игнорируется");
        click(mopt(root, "o4"));
        assert(!mopt(root, "o4").classList.contains("fg-selected"), "до applyWrong выбор не меняется");

        api.applyWrong(answers[0].selectedIds);
        click(mopt(root, "o4"));
        assert(mopt(root, "o4").classList.contains("fg-selected"), "после applyWrong выбор снова работает");
        api.destroy();
      } finally {
        removeHost(host);
      }
    });

    test("multi: неверный набор — пропущенный верный", function () {
      var host = makeHost();
      try {
        var root = document.createElement("div");
        host.appendChild(root);
        var answers = [];
        var api = F.Engines.multi.mount({ root: root, instance: multiData(), onAnswer: function (r) { answers.push(r); } });
        click(mopt(root, "o1"));
        click(mcheck(root));
        assertEq(answers.length, 1, "один onAnswer");
        assertEq(answers[0].correct, false, "пропущен верный — неверно");
        assertEq(answers[0].selectedIds.join(","), "o1", "выбран только o1");
        api.destroy();
      } finally {
        removeHost(host);
      }
    });

    test("multi: верный набор, порядок выбора не важен, двойной клик не дублирует", function () {
      var host = makeHost();
      try {
        var root = document.createElement("div");
        host.appendChild(root);
        var answers = [];
        var api = F.Engines.multi.mount({ root: root, instance: multiData(), onAnswer: function (r) { answers.push(r); } });
        click(mopt(root, "o2"));
        click(mopt(root, "o1"));
        click(mcheck(root));
        assertEq(answers.length, 1, "onAnswer один раз");
        assertEq(answers[0].correct, true, "верный набор");
        assertEq(sortedIds(answers[0].selectedIds), "o1,o2", "selectedIds — верное множество");
        assertEq(Object.keys(answers[0]).sort().join(","), "correct,selectedIds", "поля ответа");
        click(mcheck(root));
        click(mcheck(root));
        assertEq(answers.length, 1, "двойной тап по «Проверить» не дублирует onAnswer");
        api.destroy();
      } finally {
        removeHost(host);
      }
    });

    test("multi: applyWrong снимает выделение, неверный гаснет, верные остаются доступны", function () {
      var host = makeHost();
      try {
        var root = document.createElement("div");
        host.appendChild(root);
        var answers = [];
        var api = F.Engines.multi.mount({ root: root, instance: multiData(), onAnswer: function (r) { answers.push(r); } });
        click(mopt(root, "o1"));
        click(mopt(root, "o3"));
        click(mcheck(root));
        assertEq(answers.length, 1, "ошибка отправлена");
        assertEq(answers[0].correct, false, "набор неверен");
        api.applyWrong(answers[0].selectedIds);

        var o1 = mopt(root, "o1");
        var o2 = mopt(root, "o2");
        var o3 = mopt(root, "o3");
        assert(!o1.classList.contains("fg-selected"), "выделение с o1 снято");
        assert(!o3.classList.contains("fg-selected"), "выделение с o3 снято");
        assertEq(o1.getAttribute("aria-pressed"), "false", "aria-pressed сброшен");
        assert(o3.classList.contains("fg-wrong"), "o3 погашен");
        assertEq(o3.disabled, true, "o3 отключён");
        assert(!o1.classList.contains("fg-wrong"), "верный o1 не погашен");
        assertEq(o1.disabled, false, "верный o1 доступен");
        assertEq(o2.disabled, false, "верный o2 доступен");
        assertEq(mcheck(root).disabled, true, "без выбора «Проверить» неактивна");

        click(mopt(root, "o1"));
        click(mopt(root, "o2"));
        click(mcheck(root));
        assertEq(answers.length, 2, "второй ответ");
        assertEq(answers[1].correct, true, "после исправления верно");
        api.destroy();
      } finally {
        removeHost(host);
      }
    });

    test("multi: disableOptions, clearSelection, getSelected, flashCorrect, destroy", function () {
      var host = makeHost();
      try {
        var root = document.createElement("div");
        host.appendChild(root);
        var answers = [];
        var api = F.Engines.multi.mount({ root: root, instance: multiData(), onAnswer: function (r) { answers.push(r); } });
        click(mopt(root, "o2"));
        click(mopt(root, "o1"));
        assertEq(api.getSelected().join(","), "o1,o2", "getSelected в порядке вариантов");

        api.clearSelection();
        assertEq(api.getSelected().length, 0, "clearSelection снял выбор");
        assert(!mopt(root, "o1").classList.contains("fg-selected"), "класс выделения снят");
        assertEq(mopt(root, "o1").getAttribute("aria-pressed"), "false", "aria-pressed сброшен");
        assertEq(mcheck(root).disabled, true, "кнопка снова неактивна");

        click(mopt(root, "o1"));
        api.disableOptions(["o1", "o2"]);
        assertEq(mopt(root, "o3").disabled, true, "o3 отключён");
        assert(mopt(root, "o3").classList.contains("fg-disabled"), "o3 погашен классом");
        assertEq(mopt(root, "o4").disabled, true, "o4 отключён");
        assertEq(mopt(root, "o1").disabled, false, "o1 из списка остаётся");
        assertEq(mopt(root, "o2").disabled, false, "o2 из списка остаётся");

        api.disableOptions(["o2"]);
        assertEq(mopt(root, "o1").disabled, true, "o1 вне списка отключён");
        assertEq(api.getSelected().length, 0, "отключённый вариант снят с выбора");

        api.flashCorrect("o2");
        assert(mopt(root, "o2").classList.contains("fg-correct"), "o2 подсвечен как верный");
        assertEq(mopt(root, "o2").disabled, true, "после подсветки ввод закрыт");
        assertEq(mopt(root, "o1").disabled, true, "остальные отключены");

        var b2 = mopt(root, "o2");
        api.destroy();
        click(b2, "кнопка после destroy");
        assertEq(answers.length, 0, "после destroy ответов нет");
        assertEq(root.children.length, 0, "destroy очистил root");
      } finally {
        removeHost(host);
      }
    });

    test("multi: скины choice|bubbles|board и без виджета", function () {
      var host = makeHost();
      try {
        ["choice", "bubbles", "board"].forEach(function (skin) {
          var root = document.createElement("div");
          host.appendChild(root);
          var api = F.Engines.multi.mount({ root: root, instance: multiData({ skin: skin }), onAnswer: function () {} });
          assert(root.classList.contains("fg-multi"), "движок multi в скине " + skin);
          assert(root.classList.contains("fg-skin-" + skin), "класс скина " + skin);
          assertEq(qa(root, ".fg-multi-option").length, 4, "варианты в скине " + skin);
          assert(mcheck(root), "кнопка «Проверить» в скине " + skin);
          api.destroy();
          assertEq(root.children.length, 0, "destroy скина " + skin);
        });
        var root2 = document.createElement("div");
        host.appendChild(root2);
        var api2 = F.Engines.multi.mount({ root: root2, instance: multiData({ skin: "neznakomyj", visual: null }), onAnswer: function () {} });
        assert(root2.classList.contains("fg-skin-choice"), "неизвестный скин → choice");
        assertEq(q(root2, ".fg-widget"), null, "без visual виджета нет");
        api2.destroy();
      } finally {
        removeHost(host);
      }
    });

    test("ExerciseUI multi: 0 ошибок → onAnswer только по «Проверить», firstTry:true", function () {
      var rec = mountUI(multiData());
      try {
        assertEq(q(rec.root, ".fg-prompt").textContent, "Найди все примеры с ответом 36.", "prompt в шапке");
        assertEq(qa(rec.root, ".fg-prompt").length, 1, "prompt не дублируется");
        assert(q(rec.root, ".fg-multi"), "движок multi смонтирован");
        assertEq(qa(rec.root, ".fg-multi-check").length, 1, "одна кнопка «Проверить»");
        assertEq(qa(rec.root, ".fg-multi-option").length, 4, "четыре варианта");
        var check = mcheck(rec.root);
        assertEq(check.disabled, true, "«Проверить» неактивна в начале");

        click(mopt(rec.root, "o1"));
        click(mopt(rec.root, "o2"));
        assertEq(rec.complete.length, 0, "выбор без «Проверить» не завершает");
        assertEq(check.disabled, false, "после выбора «Проверить» активна");
        click(check);
        assertEq(rec.complete.length, 1, "onComplete ровно один раз");
        assertEq(rec.complete[0].firstTry, true, "firstTry:true");
        assertEq(rec.complete[0].attempts, 1, "attempts:1");
        assertEq(Object.keys(rec.complete[0]).sort().join(","), "attempts,errors,firstTry", "поля результата");
        assert(!q(rec.root, ".fg-celebrate").hidden, "праздник показан");
        assert(q(rec.root, ".fg-stage").classList.contains("fg-locked"), "ввод заблокирован");
        assert(mopt(rec.root, "o1").classList.contains("fg-correct"), "верный o1 подсвечен");
        assert(mopt(rec.root, "o2").classList.contains("fg-correct"), "верный o2 подсвечен");

        click(check);
        click(mopt(rec.root, "o3"));
        assertEq(rec.complete.length, 1, "повторная «Проверить» не дублирует onComplete");
        click(q(rec.root, ".fg-next"));
        assertEq(rec.events.length, 1, "«Дальше» отправляет событие один раз");
      } finally {
        removeHost(rec.host);
      }
    });

    test("ExerciseUI multi: 1 ошибка → «Попробуем ещё раз», выделение снято, firstTry:false", function () {
      var rec = mountUI(multiData());
      try {
        click(mopt(rec.root, "o1"));
        click(mopt(rec.root, "o3"));
        click(mcheck(rec.root));
        assertEq(rec.complete.length, 0, "после ошибки завершения нет");
        var fb = q(rec.root, ".fg-feedback");
        assert(fb && !fb.hidden, "сообщение показано");
        assert(fb.textContent.indexOf("Попробуем ещё раз") !== -1, "мягкая фраза после 1 ошибки");
        assert(mopt(rec.root, "o3").classList.contains("fg-wrong"), "неверный o3 погашен");
        assertEq(mopt(rec.root, "o3").disabled, true, "неверный o3 отключён");
        assert(!mopt(rec.root, "o1").classList.contains("fg-selected"), "выделение снято");
        assertEq(mopt(rec.root, "o1").disabled, false, "верный o1 снова доступен");
        assertEq(mopt(rec.root, "o2").disabled, false, "верный o2 доступен");
        assertEq(mopt(rec.root, "o4").disabled, false, "неверный o4 ещё доступен");
        assertEq(q(rec.root, ".fg-hint").hidden, true, "подсказки после 1 ошибки нет");
        assertEq(mcheck(rec.root).disabled, true, "без выбора кнопка неактивна");

        click(mopt(rec.root, "o1"));
        click(mopt(rec.root, "o2"));
        click(mcheck(rec.root));
        assertEq(rec.complete.length, 1, "onComplete один раз");
        assertEq(rec.complete[0].firstTry, false, "firstTry:false");
        assertEq(rec.complete[0].attempts, 2, "attempts:2");
      } finally {
        removeHost(rec.host);
      }
    });

    test("ExerciseUI multi: 2 ошибки → hint.after2 и сужение вариантов", function () {
      var rec = mountUI(multiFiveData());
      try {
        click(mopt(rec.root, "o3"));
        click(mcheck(rec.root));
        click(mopt(rec.root, "o4"));
        click(mcheck(rec.root));
        assertEq(rec.complete.length, 0, "завершения нет");
        var hint = q(rec.root, ".fg-hint");
        assert(!hint.hidden, "подсказка показана");
        assertEq(q(rec.root, ".fg-hint-after2").textContent, "Вспомни таблицу умножения.", "текст after2");
        assert(q(rec.root, ".fg-feedback").textContent.indexOf("вместе") !== -1, "фраза «Давай посмотрим вместе»");
        assertEq(mopt(rec.root, "o3").disabled, true, "первый неверный отключён");
        assertEq(mopt(rec.root, "o4").disabled, true, "второй неверный отключён");
        assertEq(mopt(rec.root, "o1").disabled, false, "верный o1 остался");
        assertEq(mopt(rec.root, "o2").disabled, false, "верный o2 остался");
        assertEq(mopt(rec.root, "o5").disabled, false, "один неверный o5 остался");
        assert(!mopt(rec.root, "o5").classList.contains("fg-disabled"), "o5 не погашен");
        assertEq(qa(rec.root, ".fg-steps li").length, 0, "шагов после 2 ошибок нет");

        click(mopt(rec.root, "o1"));
        click(mopt(rec.root, "o2"));
        click(mcheck(rec.root));
        assertEq(rec.complete.length, 1, "onComplete один раз");
        assertEq(rec.complete[0].firstTry, false, "firstTry:false");
        assertEq(rec.complete[0].attempts, 3, "attempts:3");
      } finally {
        removeHost(rec.host);
      }
    });

    test("ExerciseUI multi: 3 ошибки → шаг подсказки, верный выбор и проверка ребёнком", function () {
      var rec = mountUI(multiFiveData());
      try {
        click(mopt(rec.root, "o3"));
        click(mcheck(rec.root));
        click(mopt(rec.root, "o4"));
        click(mcheck(rec.root));
        click(mopt(rec.root, "o5"));
        click(mcheck(rec.root));
        assertEq(rec.complete.length, 0, "после 3 ошибок завершения ещё нет");
        var steps = qa(rec.root, ".fg-steps li");
        assertEq(steps.length, 1, "показан первый шаг");
        assertEq(steps[0].textContent, "Четыре умножить на девять — тридцать шесть.", "текст шага");
        assertEq(mopt(rec.root, "o1").disabled, false, "верный o1 доступен ребёнку");
        assertEq(mopt(rec.root, "o2").disabled, false, "верный o2 доступен ребёнку");
        assertEq(mopt(rec.root, "o3").disabled, true, "o3 отключён");
        assertEq(mopt(rec.root, "o4").disabled, true, "o4 отключён");
        assertEq(mopt(rec.root, "o5").disabled, true, "o5 отключён");

        click(mopt(rec.root, "o1"));
        click(mopt(rec.root, "o2"));
        assertEq(rec.complete.length, 0, "без «Проверить» не завершается");
        click(mcheck(rec.root));
        assertEq(rec.complete.length, 1, "onComplete один раз");
        assertEq(rec.complete[0].firstTry, false, "после 3 ошибок firstTry:false");
        assertEq(rec.complete[0].attempts, 4, "attempts:4");
      } finally {
        removeHost(rec.host);
      }
    });

    test("ExerciseUI multi: «Повтор» не сбрасывает выбор и не отправляет ответ", function () {
      var rec = mountUI(multiData());
      try {
        click(mopt(rec.root, "o1"));
        click(q(rec.root, ".fg-repeat"), "кнопка Повтор");
        assertEq(rec.said.length, 2, "Повтор озвучивает снова");
        assertEq(rec.complete.length, 0, "Повтор не завершает упражнение");
        assert(mopt(rec.root, "o1").classList.contains("fg-selected"), "выбор сохранён");
        assertEq(mcheck(rec.root).disabled, false, "«Проверить» остаётся активной");
        click(mopt(rec.root, "o2"));
        click(mcheck(rec.root));
        assertEq(rec.complete.length, 1, "onComplete один раз");
        assertEq(rec.complete[0].firstTry, true, "первая попытка засчитана");
        assertEq(rec.complete[0].attempts, 1, "attempts:1");
      } finally {
        removeHost(rec.host);
      }
    });
  }

  // ======================= M2-C: W5 PYTHAGORAS, SEQUENCE TABLE =======================

  test("widgets: W5 pythagoras — 100 клеток, заголовки 1–10, missing «?», highlight", function () {
    var box = makeHost();
    try {
      var api = F.Widgets.render(box, {
        widget: "W5",
        data: {
          mode: "pythagoras",
          missing: [{ row: 1, col: 1 }, { row: 10, col: 10 }],
          highlight: [{ row: 3, col: 4 }]
        }
      });
      assert(q(box, ".fg-w5-pythagoras"), "корень в режиме таблицы Пифагора");
      assert(q(box, ".fg-w5-pyth-grid"), "сетка 11 колонок");
      assertEq(qa(box, ".fg-w5-cell").length, 100, "100 клеток-произведений");
      assertEq(qa(box, ".fg-w5-prod").length, 100, "все клетки — произведения");
      assertEq(qa(box, ".fg-w5-head").length, 20, "20 заголовков (ряды и столбцы)");
      var colHeads = qa(box, ".fg-w5-head-col");
      var rowHeads = qa(box, ".fg-w5-head-row");
      assertEq(colHeads.length, 10, "10 заголовков столбцов");
      assertEq(rowHeads.length, 10, "10 заголовков строк");
      assertEq(colHeads[0].textContent, "1", "первый столбец — 1");
      assertEq(colHeads[9].textContent, "10", "десятый столбец — 10");
      assertEq(rowHeads[0].textContent, "1", "первая строка — 1");
      assertEq(rowHeads[9].textContent, "10", "десятая строка — 10");

      var cell = function (r, c) { return q(box, '.fg-w5-cell[data-row="' + r + '"][data-col="' + c + '"]'); };
      assertEq(cell(3, 4).textContent, "12", "3×4 = 12");
      assertEq(cell(7, 8).textContent, "56", "7×8 = 56");
      assertEq(cell(10, 10).getAttribute("data-col"), "10", "последняя клетка на месте");
      assertEq(cell(1, 1).textContent, "?", "missing (1,1) — «?»");
      assertEq(cell(1, 1).getAttribute("data-value"), "1", "значение пропуска (1,1)");
      assert(cell(1, 1).classList.contains("fg-w5-missing"), "класс пропуска (1,1)");
      assertEq(cell(10, 10).textContent, "?", "missing (10,10) — «?»");
      assertEq(cell(10, 10).getAttribute("data-value"), "100", "значение пропуска (10,10)");
      assertEq(qa(box, ".fg-w5-highlight").length, 1, "одна подсветка");
      assert(cell(3, 4).classList.contains("fg-w5-highlight"), "подсвечена (3,4)");
      assertEq(cell(3, 4).getAttribute("data-value"), "12", "data-value подсвеченной клетки");
      var aria = q(box, ".fg-widget").getAttribute("aria-label");
      assert(aria && aria.indexOf("Пифагор") !== -1, "aria-label называет таблицу Пифагора");
      assert(aria.indexOf("10") !== -1, "aria-label содержит размер 10");
      api.destroy();
      assertEq(box.children.length, 0, "destroy удалил таблицу Пифагора");

      api = F.Widgets.render(box, { widget: "W5", data: { missing: [{ row: 0, col: 0, value: 1 }] } });
      assert(!q(box, ".fg-w5-pythagoras"), "без mode — обычный сотенный квадрат");
      assertEq(qa(box, ".fg-w5-cell").length, 100, "сотенный квадрат: 100 клеток");
      assertEq(qa(box, ".fg-w5-head").length, 0, "без заголовков");
      assertEq(q(box, '.fg-w5-cell[data-row="0"][data-col="0"]').textContent, "?", "пропуск сотенного квадрата");
      api.destroy();
    } finally {
      removeHost(box);
    }
  });

  test("sequence: скин table — слоты как клетки таблицы, подписи над слотами", function () {
    var host = makeHost();
    try {
      var root = document.createElement("div");
      host.appendChild(root);
      var answers = [];
      var data = {
        mode: "sequence",
        skin: "table",
        prompt: "Заполни строку таблицы.",
        speech: "Заполни строку таблицы.",
        slots: [
          { id: "s1", fixed: null, expected: 12, label: "3×4" },
          { id: "s2", fixed: null, expected: 15, label: "3×5" },
          { id: "s3", fixed: null, expected: 18, label: "3×6" }
        ],
        cards: [
          { id: "c1", label: "15", value: 15 },
          { id: "c2", label: "18", value: 18 },
          { id: "c3", label: "12", value: 12 }
        ],
        hint: { after2: "Посмотри на строку 3.", steps: ["Трижды четыре — двенадцать.", "Трижды пять — пятнадцать."] }
      };
      var api = F.Engines.sequence.mount({ root: root, instance: data, onAnswer: function (r) { answers.push(r); } });
      assert(root.classList.contains("fg-sequence"), "движок sequence");
      assert(root.classList.contains("fg-skin-table"), "скин table");
      assertEq(qa(root, ".fg-seq-cell").length, 3, "три клетки-обёртки");
      assertEq(qa(root, ".fg-slot").length, 3, "три слота-клетки");
      assertEq(qa(root, ".fg-slot-label").length, 3, "три подписи над слотами");
      assertEq(qa(root, ".fg-slot-label")[0].textContent, "3×4", "подпись первой клетки");
      assertEq(qa(root, ".fg-card").length, 3, "три карточки в лотке");

      click(q(root, '.fg-card[data-card-id="c3"]'));
      click(q(root, '.fg-slot[data-slot-id="s1"]'));
      click(q(root, '.fg-card[data-card-id="c1"]'));
      click(q(root, '.fg-slot[data-slot-id="s2"]'));
      assertEq(answers.length, 0, "пока не всё заполнено, ответа нет");
      click(q(root, '.fg-card[data-card-id="c2"]'));
      click(q(root, '.fg-slot[data-slot-id="s3"]'));
      assertEq(answers.length, 1, "ответ после заполнения");
      assertEq(answers[0].correct, true, "строка таблицы верна");
      assertEq(answers[0].values.join(","), "12,15,18", "значения по клеткам");
      api.destroy();
      assertEq(root.children.length, 0, "destroy очистил root");
    } finally {
      removeHost(host);
    }
  });

  if (typeof location !== "undefined" && /self_C\.html$/.test(location.pathname)) {
    test("self_C: подключает engine_multi.js", function () {
      var scripts = document.getElementsByTagName("script");
      var found = false;
      for (var i = 0; i < scripts.length; i++) {
        var src = scripts[i].getAttribute("src") || "";
        if (src.indexOf("engine_multi.js") !== -1) found = true;
      }
      assert(found, "в self_C.html нет <script src=\"../src/engines/engine_multi.js\">");
      assert(F.Engines && F.Engines.multi && typeof F.Engines.multi.mount === "function", "F.Engines.multi загружен");
    });
  }
})();
