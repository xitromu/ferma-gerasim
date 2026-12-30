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

  function eq(actual, expected, msg) {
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

  function withAssets(assets, fn) {
    var had = Object.prototype.hasOwnProperty.call(window, "FERMA_ASSETS");
    var old = window.FERMA_ASSETS;
    window.FERMA_ASSETS = assets || undefined;
    try {
      return fn();
    } finally {
      if (had) window.FERMA_ASSETS = old;
      else {
        try { delete window.FERMA_ASSETS; } catch (e) { window.FERMA_ASSETS = undefined; }
      }
    }
  }

  function fakeAssets() {
    var map = {};
    var key = "data:image/png;base64,iVBORw0KGgo=";
    var sprites = (F.Widgets && F.Widgets.ITEM_SPRITES) || {};
    for (var k in sprites) {
      if (Object.prototype.hasOwnProperty.call(sprites, k)) map[sprites[k]] = key;
    }
    return map;
  }

  function withSpeakSpy(fn) {
    var A = F.Audio;
    var had = !!A && Object.prototype.hasOwnProperty.call(A, "speak");
    var old = A ? A.speak : null;
    var calls = [];
    if (A) {
      A.speak = function (text, opts) {
        calls.push({ text: String(text), opts: opts || null });
        return { ok: true };
      };
    }
    try {
      fn(calls);
    } finally {
      if (A) {
        if (had) A.speak = old;
        else delete A.speak;
      }
    }
  }

  function withManualTimers(fn) {
    var origST = window.setTimeout;
    var origCT = window.clearTimeout;
    var pending = [];
    var nextId = 1;
    window.setTimeout = function (cb, ms) {
      var id = nextId++;
      pending.push({ id: id, cb: cb, ms: ms });
      return id;
    };
    window.clearTimeout = function (id) {
      for (var i = 0; i < pending.length; i++) {
        if (pending[i].id === id) {
          pending.splice(i, 1);
          return;
        }
      }
    };
    function flush(limit) {
      var guard = 0;
      var max = typeof limit === "number" ? limit : 200;
      while (pending.length && guard < max) {
        var t = pending.shift();
        guard++;
        t.cb();
      }
    }
    function runNext() {
      if (!pending.length) return false;
      var t = pending.shift();
      t.cb();
      return true;
    }
    try {
      fn(pending, flush, runNext);
    } finally {
      window.setTimeout = origST;
      window.clearTimeout = origCT;
    }
  }

  // ======================= M7-VIS: спрайты в виджетах =======================

  test("M7-VIS спрайты: W2/W4/W6 рисуют img из FERMA_ASSETS (aria-hidden), без ассетов — эмодзи-fallback", function () {
    var box = makeHost();
    try {
      var assets = fakeAssets();
      eq(assets["item/egg"], "data:image/png;base64,iVBORw0KGgo=", "в маппинге есть item/egg");
      eq(assets["animal/chick"], assets["item/egg"], "в маппинге есть animal/chick");
      eq(assets["animal/rabbit"], assets["item/egg"], "в маппинге есть animal/rabbit");
      eq(assets["item/duckling"], assets["item/egg"], "в маппинге есть item/duckling");

      withAssets(assets, function () {
        var api = F.Widgets.render(box, { widget: "W2", data: { left: 2, right: 1, item: "egg", showEmpty: true } });
        var imgs = qa(box, ".fg-w2-filled img.fg-sprite");
        eq(imgs.length, 3, "W2: три спрайта-яйца");
        eq(imgs[0].getAttribute("src"), assets["item/egg"], "W2: src спрайта из FERMA_ASSETS");
        eq(imgs[0].getAttribute("aria-hidden"), "true", "W2: img aria-hidden");
        eq(q(box, ".fg-w2-filled .fg-item").getAttribute("aria-hidden"), "true", "W2: обёртка aria-hidden");
        api.destroy();

        api = F.Widgets.render(box, { widget: "W4", data: { whole: 5, known: 2, unknown: true } });
        eq(qa(box, ".fg-w4-known img.fg-sprite").length, 2, "W4: два спрайта у известной части");
        eq(q(box, ".fg-w4-known").textContent, "2", "W4: число в известной части остаётся текстом");
        eq(q(box, ".fg-w4-unknown").textContent, "?", "W4: неизвестная часть — вопрос");
        api.destroy();

        api = F.Widgets.render(box, {
          widget: "W6",
          data: { columns: 3, groups: [{ count: 2, icon: "chick" }, { count: 0, icon: "plate" }, { count: 1, icon: "duckling" }] }
        });
        eq(qa(box, ".fg-w6-items img.fg-sprite").length, 4, "W6: 2 цыплёнка + 1 тарелка + 1 утёнок");
        assert(q(box, ".fg-w6-group[data-empty=\"true\"] img.fg-sprite"), "W6: пустая тарелка — один спрайт-тарелка");
        eq(q(box, ".fg-item-chick img.fg-sprite").getAttribute("aria-hidden"), "true", "W6: img aria-hidden");
        api.destroy();
      });

      withAssets(null, function () {
        var api = F.Widgets.render(box, { widget: "W2", data: { left: 1, right: 0, item: "egg", showEmpty: true } });
        eq(qa(box, ".fg-w2-filled img.fg-sprite").length, 0, "без ассетов img нет");
        eq(q(box, ".fg-w2-filled .fg-item").textContent, "🥚", "без ассетов — эмодзи-символ");
        api.destroy();

        api = F.Widgets.render(box, { widget: "W4", data: { whole: 4, known: 1, unknown: true } });
        eq(qa(box, ".fg-w4-known img.fg-sprite").length, 0, "W4 без ассетов без img");
        eq(qa(box, ".fg-w4-known .fg-w4-dot").length, 1, "W4 без ассетов — точки");
        eq(q(box, ".fg-w4-known").textContent, "1", "W4 без ассетов: число текстом");
        api.destroy();

        api = F.Widgets.render(box, { widget: "W6", data: { columns: 2, groups: [{ count: 1, icon: "chick" }] } });
        eq(qa(box, ".fg-w6-items img.fg-sprite").length, 0, "W6 без ассетов без img");
        eq(q(box, ".fg-item-chick").textContent, "🐤", "W6 без ассетов — эмодзи");
        api.destroy();
      });
    } finally {
      removeHost(box);
    }
  });

  test("M7-VIS контент: a-18, b-01, b-22 — утята и утки с иконкой duckling", function () {
    var C = F.Content;
    var e18 = C.getExercise("a-18");
    var i18 = e18.generate(F.Util.rng("m7vis:a-18"));
    assert(i18.visual.data.groups.every(function (g) { return g.icon === "duckling"; }), "a-18: все утята duckling");
    var greens = i18.visual.data.groups.filter(function (g) { return g.tone === "green"; });
    eq(greens.length, 1, "a-18: один зелёный утёнок");
    eq(greens[0].icon, "duckling", "a-18: зелёный — тоже duckling");

    var eB01 = C.getExercise("b-01");
    var iB01 = eB01.generate(F.Util.rng("m7vis:b-01"));
    eq(iB01.visual.widget, "W2", "b-01: W2");
    eq(iB01.visual.data.item, "duckling", "b-01: утята — duckling");

    var eB22 = C.getExercise("b-22");
    var iB22 = eB22.generate(F.Util.rng("m7vis:b-22"));
    eq(iB22.visual.widget, "W2", "b-22: W2");
    eq(iB22.visual.data.item, "duckling", "b-22: утки — duckling");
  });

  // ======================= M7-VIS: абак =======================

  test("M7-VIS абак: тап по бусине двигает бусины до неё, разбивка «5 и 2» / «10 и 4», сброс", function () {
    var box = makeHost();
    try {
      var spoke = [];
      var api = F.Abacus.create({
        mount: box,
        onSpeakNumber: function (n) { spoke.push(n); }
      });
      assert(api, "абак создан");
      eq(qa(box, ".fg-abacus-bead").length, 20, "20 бусин");
      eq(qa(box, ".fg-abacus-row").length, 2, "2 ряда");
      eq(q(box, ".fg-abacus-total").textContent, "Всего: 0", "старт — 0");
      eq(q(box, ".fg-abacus-split").textContent, "0 и 0 — это 0", "стартовая разбивка");
      eq(qa(box, ".fg-abacus-red").length, 10, "10 красных (по 5 в ряду)");
      eq(qa(box, ".fg-abacus-light").length, 10, "10 светлых (по 5 в ряду)");

      click(q(box, '.fg-abacus-bead[data-row="0"][data-index="7"]'), "7-я бусина верхнего ряда");
      eq(api.getTotal(), 7, "тап по 7-й → 7");
      eq(q(box, ".fg-abacus-total").textContent, "Всего: 7", "счётчик 7");
      eq(q(box, ".fg-abacus-split").textContent, "5 и 2 — это 7", "разбивка 5 и 2");
      eq(q(box, '.fg-abacus-row[data-row="0"]').getAttribute("data-count"), "7", "data-count верхнего ряда 7");
      eq(qa(box, '.fg-abacus-row[data-row="0"] .fg-abacus-on').length, 7, "7 бусин сдвинуты влево");
      eq(q(box, '.fg-abacus-bead[data-row="0"][data-index="7"]').getAttribute("aria-pressed"), "true", "7-я нажата");
      eq(q(box, '.fg-abacus-bead[data-row="0"][data-index="8"]').getAttribute("aria-pressed"), "false", "8-я не нажата");

      click(q(box, '.fg-abacus-bead[data-row="0"][data-index="7"]'), "повторный тап по 7-й");
      eq(api.getTotal(), 6, "повторный тап → 6 (обратно)");

      click(q(box, '.fg-abacus-bead[data-row="0"][data-index="10"]'), "10-я бусина");
      click(q(box, '.fg-abacus-bead[data-row="1"][data-index="4"]'), "4-я бусина нижнего ряда");
      eq(api.getTotal(), 14, "10 + 4 = 14");
      eq(q(box, ".fg-abacus-total").textContent, "Всего: 14", "счётчик 14");
      eq(q(box, ".fg-abacus-split").textContent, "10 и 4 — это 14", "разбивка 10 и 4");

      click(q(box, '[data-testid="abacus-reset"]'), "Сброс");
      eq(api.getTotal(), 0, "сброс → 0");
      eq(q(box, ".fg-abacus-total").textContent, "Всего: 0", "счётчик после сброса");
      eq(qa(box, ".fg-abacus-on").length, 0, "ни одной бусины слева");
      assert(spoke.indexOf(7) !== -1 && spoke.indexOf(14) !== -1 && spoke.indexOf(0) !== -1, "onSpeakNumber получал числа: " + JSON.stringify(spoke));

      api.destroy();
      eq(box.querySelector(".fg-abacus"), null, "destroy удалил абак");
    } finally {
      removeHost(box);
    }
  });

  test("M7-VIS абак: «Сосчитать вслух» подсвечивает бусины по одной и зовёт голос N раз, стоп по нажатию", function () {
    var box = makeHost();
    var abacus = null;
    try {
      withSpeakSpy(function (calls) {
        abacus = F.Abacus.create({ mount: box, onSpeakNumber: function () {} });
        click(q(box, '.fg-abacus-bead[data-row="0"][data-index="3"]'), "3-я бусина");
        click(q(box, '.fg-abacus-bead[data-row="1"][data-index="2"]'), "2-я бусина нижнего ряда");
        eq(abacus.getTotal(), 5, "3 + 2 = 5");

        withManualTimers(function (pending, flush) {
          click(q(box, '[data-testid="abacus-count"]'), "Сосчитать вслух");
          eq(calls.length, 1, "первое число произнесено сразу");
          eq(calls[0].text, "1", "голос: 1");
          eq(qa(box, ".fg-abacus-current").length, 1, "подсвечена одна бусина");
          flush();
          eq(calls.length, 5, "голос вызван 5 раз");
          eq(calls.map(function (c) { return c.text; }).join(","), "1,2,3,4,5", "числа 1..5 по порядку");
          eq(qa(box, ".fg-abacus-current").length, 0, "после счёта подсветка снята");
        });

        calls.length = 0;
        withManualTimers(function (pending, runNext) {
          click(q(box, '[data-testid="abacus-count"]'), "Сосчитать вслух ещё раз");
          eq(calls.length, 1, "снова с 1");
          eq(pending.length, 1, "таймер следующего шага запланирован");
          assert(pending[0].ms >= 420, "шаг не меньше 420 мс: " + pending[0].ms);
          click(q(box, '[data-testid="abacus-count"]'), "стоп");
          eq(qa(box, ".fg-abacus-current").length, 0, "стоп снял подсветку");
          eq(pending.length, 0, "таймер снят");
          eq(calls.length, 1, "после стопа новых чисел нет");
          runNext();
          eq(calls.length, 1, "остановленный счёт не возобновляется");
        });
      });
    } finally {
      if (abacus) { try { abacus.destroy(); } catch (e) {} }
      removeHost(box);
    }
  });

  // ======================= M7-VIS: счёт вслух на задании =======================

  function mountExercise(opts) {
    var host = makeHost();
    var said = [];
    var complete = [];
    var exitCount = 0;
    var instance = opts.instance;
    var api = F.ExerciseUI.create({
      mount: host,
      exercise: { id: opts.exerciseId || "t-vis" },
      instance: instance,
      abacus: opts.abacus === true,
      countAlong: opts.countAlong,
      audio: { say: function (t) { said.push(String(t)); } },
      onComplete: function (res) { complete.push(res); },
      onExit: function () { exitCount++; }
    });
    return {
      host: host,
      said: said,
      complete: complete,
      exit: function () { return exitCount; },
      api: api,
      root: host.querySelector(".fg-exercise")
    };
  }

  function choiceW2(left, right, item) {
    return {
      mode: "choice",
      skin: "choice",
      prompt: "Сколько всего?",
      speech: "Сколько всего?",
      options: [{ id: "o1", label: "4" }, { id: "o2", label: "5" }, { id: "o3", label: "6" }],
      answerId: "o2",
      visual: { widget: "W2", data: { left: left, right: right, item: item || "chick", showEmpty: true } },
      hint: { after2: "Посчитай по одному.", steps: ["Один.", "Два."] }
    };
  }

  test("M7-VIS счёт вслух W2: подсветка по одному, голос 1..N, стоп при нажатии и при ответе", function () {
    var rec = mountExercise({ instance: choiceW2(3, 2, "chick") });
    try {
      eq(rec.said.length, 1, "стартовая озвучка");
      var btn = q(rec.root, '[data-testid="count-along-btn"]');
      assert(btn, "кнопка «Посчитать вслух» есть");
      eq(qa(rec.root, ".fg-w2-filled").length, 5, "5 заполненных клеток");

      withManualTimers(function (pending, flush, runNext) {
        click(btn, "Посчитать вслух");
        eq(rec.said.length, 2, "первое число озвучено сразу");
        eq(rec.said[1], "1", "голос: 1");
        eq(qa(rec.root, ".fg-count-current").length, 1, "подсвечен ровно один предмет");
        var first = qa(rec.root, ".fg-w2-filled")[0];
        assert(first.classList.contains("fg-count-current"), "подсвечен первый заполненный предмет");
        runNext();
        eq(rec.said[2], "2", "голос: 2");
        assert(qa(rec.root, ".fg-w2-filled")[1].classList.contains("fg-count-current"), "подсвечен второй");
        eq(qa(rec.root, ".fg-count-current").length, 1, "подсветка только на одном");
        flush();
        eq(rec.said.slice(1).join(","), "1,2,3,4,5", "голос 1..5");
        eq(qa(rec.root, ".fg-count-current").length, 0, "после счёта подсветка снята");
        eq(btn.getAttribute("aria-pressed"), "false", "кнопка снова неактивна");
      });

      rec.said.length = 1;
      withManualTimers(function (pending) {
        click(btn, "Посчитать ещё раз");
        eq(rec.said.length, 2, "снова с 1");
        click(btn, "стоп");
        eq(qa(rec.root, ".fg-count-current").length, 0, "стоп снял подсветку");
        eq(pending.length, 0, "таймер снят");
        eq(rec.said.length, 2, "после стопа новых чисел нет");
      });

      rec.said.length = 1;
      withManualTimers(function (pending) {
        click(btn, "запуск перед ответом");
        eq(qa(rec.root, ".fg-count-current").length, 1, "счёт идёт");
        click(q(rec.root, '.fg-option[data-option-id="o2"]'), "верный ответ");
        eq(rec.complete.length, 1, "ответ принят");
        eq(qa(rec.root, ".fg-count-current").length, 0, "ответ остановил подсветку");
        eq(pending.length, 0, "таймер счёта снят ответом");
      });
    } finally {
      try { rec.api.destroy(); } catch (e) {}
      removeHost(rec.host);
    }
  });

  test("M7-VIS счёт вслух W6: все предметы групп, пустые тарелки не считаются", function () {
    var inst = {
      mode: "choice",
      skin: "choice",
      prompt: "Сколько предметов?",
      speech: "Сколько предметов?",
      options: [{ id: "o1", label: "3" }, { id: "o2", label: "4" }],
      answerId: "o1",
      visual: {
        widget: "W6",
        data: {
          columns: 3,
          groups: [
            { count: 2, icon: "apple" },
            { count: 0, icon: "plate" },
            { count: 1, icon: "duckling" }
          ]
        }
      }
    };
    var rec = mountExercise({ instance: inst });
    try {
      var btn = q(rec.root, '[data-testid="count-along-btn"]');
      assert(btn, "кнопка счёта есть для W6");
      withManualTimers(function (pending, flush) {
        click(btn, "Посчитать вслух");
        flush();
        eq(rec.said.slice(1).join(","), "1,2,3", "посчитаны 2 яблока и утёнок, пустая тарелка пропущена");
        eq(qa(rec.root, ".fg-count-current").length, 0, "подсветка снята");
      });
    } finally {
      try { rec.api.destroy(); } catch (e) {}
      removeHost(rec.host);
    }
  });

  test("M7-VIS счёт вслух W3: считаются только включённые бусины", function () {
    var inst = {
      mode: "choice",
      skin: "choice",
      prompt: "Сколько бусин?",
      speech: "Сколько бусин?",
      options: [{ id: "o1", label: "13" }, { id: "o2", label: "12" }],
      answerId: "o1",
      visual: { widget: "W3", data: { count: 3, highlight: [], crossed: [] } }
    };
    var rec = mountExercise({ instance: inst });
    try {
      var btn = q(rec.root, '[data-testid="count-along-btn"]');
      assert(btn, "кнопка счёта есть для W3");
      eq(qa(rec.root, ".fg-bead-on").length, 3, "3 включённые бусины");
      eq(qa(rec.root, ".fg-bead-off").length, 17, "17 выключенных бусин");
      withManualTimers(function (pending, flush) {
        click(btn, "Посчитать вслух");
        assert(qa(rec.root, ".fg-bead")[0].classList.contains("fg-count-current"), "первая включённая бусина подсвечена");
        flush();
        eq(rec.said.slice(1).join(","), "1,2,3", "голос 1..3 — только включённые бусины");
      });
    } finally {
      try { rec.api.destroy(); } catch (e) {}
      removeHost(rec.host);
    }
  });

  test("M7-VIS счёт вслух W3: зачёркнутые бусины не считаются и не подсвечиваются (b-14, f-03)", function () {
    // как b-14: count 13, crossed 1..8 → считаем остаток 5
    var inst = {
      mode: "choice",
      skin: "choice",
      prompt: "Сколько осталось?",
      speech: "Сколько осталось?",
      options: [{ id: "o1", label: "5" }, { id: "o2", label: "4" }],
      answerId: "o1",
      visual: { widget: "W3", data: { count: 13, highlight: [], crossed: [1, 2, 3, 4, 5, 6, 7, 8] } }
    };
    var rec = mountExercise({ instance: inst });
    try {
      eq(qa(rec.root, ".fg-bead-on").length, 13, "13 включённых бусин");
      eq(qa(rec.root, ".fg-bead-on.fg-bead-crossed").length, 8, "8 зачёркнутых среди включённых");
      var btn = q(rec.root, '[data-testid="count-along-btn"]');
      assert(btn, "кнопка счёта есть для W3");
      withManualTimers(function (pending, flush) {
        click(btn, "Посчитать вслух");
        var highlighted = [];
        var cur = q(rec.root, ".fg-count-current");
        assert(cur, "первая бусина подсвечена");
        for (var step = 0; step < 30; step++) {
          if (cur) {
            assert(!cur.classList.contains("fg-bead-crossed"), "подсветка не на зачёркнутой (шаг " + step + ")");
            highlighted.push(cur.getAttribute("data-index"));
          }
          if (!pending.length) break;
          var t = pending.shift();
          t.cb();
          cur = q(rec.root, ".fg-count-current");
        }
        eq(rec.said.slice(1).join(","), "1,2,3,4,5", "голос 1..5 — только незачёркнутые");
        eq(highlighted.join(","), "9,10,11,12,13", "подсвечены бусины 9..13");
        eq(qa(rec.root, ".fg-count-current").length, 0, "после счёта подсветка снята");
      });
    } finally {
      try { rec.api.destroy(); } catch (e) {}
      removeHost(rec.host);
    }

    // живой b-14: ассерт считает остаток a−b, а не вычитаемое b
    var exB14 = F.Content.getExercise("b-14");
    assert(exB14, "b-14 есть");
    var foundB14 = 0;
    for (var seed = 1; seed <= 30 && foundB14 < 3; seed++) {
      var ib = exB14.generate(F.Util.rng(seed));
      var vb = ib.visual && ib.visual.data ? ib.visual.data : null;
      if (!vb || ib.visual.widget !== "W3" || !(vb.crossed && vb.crossed.length)) continue;
      foundB14++;
      var recB = mountExercise({ instance: ib });
      try {
        eq(qa(recB.root, ".fg-bead-on").length, vb.count, "b-14#" + seed + ": включённых бусин " + vb.count);
        eq(qa(recB.root, ".fg-bead-on:not(.fg-bead-crossed)").length, vb.count - vb.crossed.length, "b-14#" + seed + ": незачёркнутый остаток");
        withManualTimers(function (pending) {
          click(q(recB.root, '[data-testid="count-along-btn"]'), "Посчитать вслух b-14");
          var highs = [];
          var c = q(recB.root, ".fg-count-current");
          for (var s = 0; s < 30; s++) {
            if (c) {
              assert(!c.classList.contains("fg-bead-crossed"), "b-14#" + seed + ": подсвечена зачёркнутая");
              highs.push(c.getAttribute("data-index"));
            }
            if (!pending.length) break;
            pending.shift().cb();
            c = q(recB.root, ".fg-count-current");
          }
          var remain = vb.count - vb.crossed.length;
          eq(recB.said.slice(1).length, remain, "b-14#" + seed + ": голос произносит 1.." + remain);
          eq(recB.said.slice(1).join(","), Array.apply(null, { length: remain }).map(function (_, k) { return String(k + 1); }).join(","), "b-14#" + seed + ": голос 1.." + remain);
          eq(highs.length, remain, "b-14#" + seed + ": подсвечено " + remain + " бусин");
        });
      } finally {
        try { recB.api.destroy(); } catch (eB) {}
        removeHost(recB.host);
      }
    }
    assert(foundB14 > 0, "найдены инстансы b-14 с зачёркнутыми бусинами");

    // живой f-03 (микс): вычитание из 11..19 с зачёркиванием — считает остаток
    var tplF03 = (F.Content.mixedTemplates || []).filter(function (tp) { return tp.id === "f-03"; })[0];
    assert(tplF03 && typeof tplF03.generate === "function", "шаблон f-03 есть");
    var foundF03 = 0;
    for (var sf = 1; sf <= 60 && foundF03 < 3; sf++) {
      var if03 = tplF03.generate(F.Util.rng(sf), { level: 1 });
      var vf = if03 && if03.visual && if03.visual.data ? if03.visual.data : null;
      if (!vf || if03.visual.widget !== "W3" || !(vf.crossed && vf.crossed.length)) continue;
      foundF03++;
      var recF = mountExercise({ instance: if03 });
      try {
        withManualTimers(function (pending) {
          click(q(recF.root, '[data-testid="count-along-btn"]'), "Посчитать вслух f-03");
          var c = q(recF.root, ".fg-count-current");
          var nHigh = 0;
          for (var s = 0; s < 30; s++) {
            if (c) {
              assert(!c.classList.contains("fg-bead-crossed"), "f-03#" + sf + ": подсвечена зачёркнутая");
              nHigh++;
            }
            if (!pending.length) break;
            pending.shift().cb();
            c = q(recF.root, ".fg-count-current");
          }
          var remain = vf.count - vf.crossed.length;
          eq(recF.said.slice(1).length, remain, "f-03#" + sf + ": голос 1.." + remain);
          eq(nHigh, remain, "f-03#" + sf + ": подсвечено " + remain);
        });
      } finally {
        try { recF.api.destroy(); } catch (eF) {}
        removeHost(recF.host);
      }
    }
    assert(foundF03 > 0, "найдены инстансы f-03 с зачёркнутыми бусинами");
  });

  test("M7-VIS «Посчитать вслух» скрыт при countAlong: false и в разделе «в» (умножение)", function () {
    var rec = mountExercise({ instance: choiceW2(2, 2, "egg"), countAlong: false });
    try {
      eq(q(rec.root, '[data-testid="count-along-btn"]'), null, "без флага countAlong кнопки счёта нет");
    } finally {
      try { rec.api.destroy(); } catch (e) {}
      removeHost(rec.host);
    }

    var host = makeHost();
    host.className = "fg-test-host app-test-host";
    var st = F.Storage.defaultState();
    try {
      F.App.init({ root: host, state: st });
      st.series = { sectionId: "a", ids: ["a-01"], index: 0, attempts: 0, currentParams: null, seed: 20261230, rewarded: [] };
      F.App.showScreen("exercise", {});
      assert(q(host, '[data-testid="count-along-btn"]'), "в разделе «а» кнопка «Посчитать вслух» есть");

      st.series = { sectionId: "c", ids: ["c-01"], index: 0, attempts: 0, currentParams: null, seed: 20261230, rewarded: [] };
      F.App.showScreen("exercise", {});
      assert(q(host, '[data-testid="screen-exercise"]'), "экран упражнения c-01");
      eq(q(host, '[data-testid="count-along-btn"]'), null, "в разделе «в» кнопки «Посчитать вслух» нет");
      assert(q(host, '[data-testid="exercise-abacus-btn"]') === null, "в разделе «в» кнопки «Счёты» тоже нет");
    } finally {
      try { F.App.destroy(); } catch (e2) {}
      removeHost(host);
      try { F.Storage.reset(); } catch (e3) {}
    }
  });

  // ======================= M7-VIS: кнопка «Счёты» на задании =======================

  test("M7-VIS ExerciseUI: «Счёты» открывают оверлей без перезапуска озвучки, «Готово» закрывает", function () {
    var rec = mountExercise({ instance: choiceW2(2, 2, "egg"), abacus: true });
    try {
      eq(rec.said.length, 1, "озвучка задания при старте");
      var btn = q(rec.root, '[data-testid="exercise-abacus-btn"]');
      assert(btn, "кнопка «Счёты» есть");
      click(btn, "Счёты");
      var overlay = q(rec.root, '[data-testid="abacus-overlay"]');
      assert(overlay, "оверлей абака открыт");
      assert(q(overlay, '[data-testid="exercise-abacus"]'), "абак внутри оверлея");
      eq(qa(overlay, ".fg-abacus-bead").length, 20, "20 бусин в оверлее");
      eq(rec.said.length, 1, "открытие абака не перезапускает озвучку задания");

      click(q(overlay, '.fg-abacus-bead[data-row="0"][data-index="7"]'), "7-я бусина");
      eq(q(overlay, ".fg-abacus-total").textContent, "Всего: 7", "абак в оверлее считает");
      eq(rec.said[rec.said.length - 1], "7", "тап по бусине озвучен числом");

      click(q(overlay, '[data-testid="abacus-overlay-close"]'), "Готово");
      eq(q(rec.root, '[data-testid="abacus-overlay"]'), null, "оверлей закрыт");
      eq(rec.exit(), 0, "упражнение не закрыто");
    } finally {
      try { rec.api.destroy(); } catch (e) {}
      removeHost(rec.host);
    }

    var rec2 = mountExercise({ instance: choiceW2(1, 1, "egg"), abacus: false });
    try {
      eq(q(rec2.root, '[data-testid="exercise-abacus-btn"]'), null, "без флага abacus кнопки «Счёты» нет");
    } finally {
      try { rec2.api.destroy(); } catch (e) {}
      removeHost(rec2.host);
    }
  });

  // ======================= M7-VIS: экран счётов и навигация =======================

  test("M7-VIS меню → «Считать на счётах» → экран абака с голосовой подсказкой → Назад", function () {
    var host = makeHost();
    host.className = "fg-test-host app-test-host";
    var st = F.Storage.defaultState();
    try {
      withSpeakSpy(function (calls) {
        F.App.init({ root: host, state: st });
        var menuBtn = q(host, '[data-testid="menu-abacus"]');
        assert(menuBtn, "кнопка «Считать на счётах» в меню");
        assert(menuBtn.textContent.toLowerCase().indexOf("считат") !== -1, "подпись кнопки про счёт: " + menuBtn.textContent);
        click(menuBtn, "Считать на счётах");
        assert(q(host, '[data-testid="screen-abacus"]'), "экран screen-abacus");
        var ab = q(host, '[data-testid="screen-abacus"] [data-testid="abacus"]');
        assert(ab, "абак на экране");
        eq(qa(ab, ".fg-abacus-bead").length, 20, "20 бусин");
        assert(calls.length >= 1 && calls[0].text === "Считай по одному, не перескакивай через число.", "голосовая подсказка Герасима: " + JSON.stringify(calls));
        click(q(ab, '.fg-abacus-bead[data-row="0"][data-index="5"]'), "5-я бусина");
        eq(q(ab, ".fg-abacus-total").textContent, "Всего: 5", "счёт на экране");
        eq(q(ab, ".fg-abacus-split").textContent, "5 и 0 — это 5", "разбивка 5 и 0");
        eq(calls[calls.length - 1].text, "5", "число озвучено голосом");
        click(q(host, '[data-testid="abacus-back-btn"]'), "Назад");
        assert(q(host, '[data-testid="screen-menu"]'), "возврат в меню");

        // задание из раздела «а»: кнопка «Счёты» открывает оверлей
        st.series = { sectionId: "a", ids: ["a-01"], index: 0, attempts: 0, currentParams: null, seed: 20261230, rewarded: [] };
        F.App.showScreen("exercise", {});
        assert(q(host, '[data-testid="screen-exercise"]'), "экран упражнения a-01");
        var exAb = q(host, '[data-testid="exercise-abacus-btn"]');
        assert(exAb, "кнопка «Счёты» на задании раздела а");
        click(exAb, "Счёты на задании");
        assert(q(host, '[data-testid="abacus-overlay"]'), "оверлей абака на задании");
        click(q(host, '[data-testid="abacus-overlay-close"]'), "Готово");
        eq(q(host, '[data-testid="abacus-overlay"]'), null, "оверлей закрыт");
      });
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      try { F.Storage.reset(); } catch (e2) {}
    }
  });

  // ======================= M7-VIS: размеры новых виджетов (десктоп) =======================

  test("M7-VIS размеры: W2 клетки ≥56px, W6 спрайты ≥44px, W3 бусины ≥36px, абак-бусины ≥40px (1280)", function () {
    if (!window.matchMedia || !window.matchMedia("(min-width: 1024px)").matches) return;
    var box = makeHost();
    var ab = null;
    try {
      var api = F.Widgets.render(box, { widget: "W2", data: { left: 7, right: 3, item: "chick", showEmpty: true } });
      var cell = q(box, ".fg-w2-cell").getBoundingClientRect();
      assert(cell.width >= 56 && cell.height >= 56, "W2 клетка ≥56px: " + cell.width + "×" + cell.height);
      api.destroy();

      api = F.Widgets.render(box, { widget: "W6", data: { columns: 3, groups: [{ count: 3, icon: "apple" }] } });
      var item = q(box, ".fg-w6-items .fg-item").getBoundingClientRect();
      assert(item.width >= 44 && item.height >= 44, "W6 предмет ≥44px: " + item.width + "×" + item.height);
      api.destroy();

      api = F.Widgets.render(box, { widget: "W3", data: { count: 12, highlight: [], crossed: [] } });
      var bead = q(box, ".fg-bead").getBoundingClientRect();
      assert(bead.width >= 36 && bead.height >= 36, "W3 бусина ≥36px: " + bead.width + "×" + bead.height);
      api.destroy();

      var abHost = document.createElement("div");
      abHost.style.width = "700px";
      box.appendChild(abHost);
      ab = F.Abacus.create({ mount: abHost, onSpeakNumber: function () {} });
      var b = q(abHost, ".fg-abacus-bead").getBoundingClientRect();
      assert(b.width >= 40 && b.height >= 40, "бусина абака ≥40px: " + b.width + "×" + b.height);
    } finally {
      if (ab) { try { ab.destroy(); } catch (e) {} }
      removeHost(box);
    }
  });
})();
