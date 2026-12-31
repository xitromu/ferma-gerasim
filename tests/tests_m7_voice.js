(function () {
  "use strict";

  var F = window.Ferma = window.Ferma || {};
  var T = window.FermaTests = window.FermaTests || [];

  function test(name, fn) { T.push({ name: name, fn: fn }); }

  function assert(cond, msg) {
    if (!cond) throw new Error(msg || "условие не выполнено");
  }

  function eq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error((msg || "сравнение") + ": ожидалось " + JSON.stringify(expected) + ", получено " + JSON.stringify(actual));
    }
  }

  function has(obj, key) {
    return !!obj && Object.prototype.hasOwnProperty.call(obj, key);
  }

  function keys(obj) {
    var out = [];
    for (var k in obj) if (has(obj, k)) out.push(k);
    return out;
  }

  function makeFakeAudio(log) {
    function FakeAudio() {
      this.src = "";
      this.currentTime = 0;
      this.volume = 1;
      this.paused = true;
      this.listeners = {};
    }
    FakeAudio.prototype.play = function () {
      this.paused = false;
      log.push({ op: "play", src: this.src });
      return { then: function (onOk) { if (typeof onOk === "function") onOk(); return this; } };
    };
    FakeAudio.prototype.pause = function () {
      this.paused = true;
      log.push({ op: "pause", src: this.src });
    };
    FakeAudio.prototype.addEventListener = function (name, fn) {
      this.listeners[name] = this.listeners[name] || [];
      this.listeners[name].push(fn);
    };
    FakeAudio.prototype.removeEventListener = function (name, fn) {
      var arr = this.listeners[name] || [];
      var out = [];
      for (var i = 0; i < arr.length; i++) if (arr[i] !== fn) out.push(arr[i]);
      this.listeners[name] = out;
    };
    FakeAudio.prototype.fire = function (name) {
      var arr = (this.listeners[name] || []).slice();
      for (var i = 0; i < arr.length; i++) arr[i]();
    };
    return FakeAudio;
  }

  function audioReset() {
    if (!F.Audio) return;
    F.Audio.setEnabled(null);
    F.Audio.setVoice(null);
    F.Audio.setSound(null);
    F.Audio.stopAll();
    F.Audio.init({ audioFactory: null, contextFactory: null, getSettings: null });
  }

  function withFakeAudio(fn) {
    var log = [];
    var created = [];
    var Fake = makeFakeAudio(log);
    audioReset();
    F.Audio.init({
      audioFactory: function () { var el = new Fake(); created.push(el); return el; },
      contextFactory: function () { return null; },
      getSettings: function () { return { sound: true, voice: true }; }
    });
    try {
      return fn({ log: log, created: created, voiceEl: function () { return created[0]; } });
    } finally {
      audioReset();
    }
  }

  function makeHost(cls) {
    var d = document.createElement("div");
    d.className = cls || "fg-test-host";
    document.body.appendChild(d);
    return d;
  }

  function removeHost(d) {
    if (d && d.parentNode) d.parentNode.removeChild(d);
  }

  function q(root, sel) { return root.querySelector(sel); }
  function qa(root, sel) { return root.querySelectorAll(sel); }

  function planClips(plan, V) {
    var out = [];
    for (var i = 0; i < plan.tokens.length; i++) {
      var tk = plan.tokens[i];
      if (tk && tk.key && has(V.clips, tk.key)) out.push(tk.key);
    }
    return out;
  }

  // ======================= 1. Банк =======================

  test("M7-VOICE банк: клипы full/chunks/nums/reward, только eugene, manifest/clips согласованы", function () {
    var V = window.FERMA_VOICE;
    assert(V && V.meta && V.manifest && V.clips, "FERMA_VOICE неполный");
    assert(V.meta.tasks && typeof V.meta.tasks === "object", "meta.tasks есть");
    eq(V.meta.speaker, "eugene", "голос в meta");
    eq(V.meta.tasks.kbps, 32, "битрейт банка в meta");
    var counts = {};
    for (var mk in V.manifest) {
      if (!has(V.manifest, mk)) continue;
      var e = V.manifest[mk];
      eq(e.speaker, "eugene", "speaker " + mk);
      assert(has(V.clips, mk), "клип для " + mk);
      assert(V.clips[mk].indexOf("data:audio/mpeg;base64,") === 0, "data URI " + mk);
      counts[e.kind] = (counts[e.kind] || 0) + 1;
    }
    eq(counts.line, 25, "25 старых реплик");
    eq(counts.ui, 13, "13 старых коротких фраз");
    assert(counts.full >= 581, "полных клипов: " + counts.full);
    assert(counts.chunk >= 1064, "клипов-фрагментов: " + counts.chunk);
    assert(counts.num >= 364, "числительных: " + counts.num);
    eq(counts.reward, 9, "9 клипов награды (3 старых + 2 M10 + 4 рубежа M9-3)");
    eq(V.meta.tasks.full, counts.full, "meta.tasks.full");
    eq(V.meta.tasks.chunks, counts.chunk, "meta.tasks.chunks");
    eq(V.meta.tasks.nums, counts.num, "meta.tasks.nums");
    eq(V.meta.tasks.reward, counts.reward, "meta.tasks.reward");
    eq(V.manifest["reward/one"].text, "Одна монетка!", "текст reward/one");
    eq(V.manifest["reward/two"].text, "Две монетки!", "текст reward/two");
    eq(V.manifest["reward/series"].text, "Молодец! Серия пройдена!", "текст reward/series");
    eq(V.manifest["reward/twenty"].text, "Двадцать монеток!", "текст reward/twenty");
    eq(V.manifest["reward/ten"].text, "Десять монеток!", "текст reward/ten");
    eq(V.manifest["reward/level1"].text, "Пять заданий позади! Держи медаль!", "текст reward/level1");
    eq(V.manifest["reward/level2"].text, "Десять заданий позади! Отлично!", "текст reward/level2");
    eq(V.manifest["reward/level3"].text, "Пятнадцать заданий позади! Ты молодец!", "текст reward/level3");
    eq(V.manifest["reward/level4"].text, "Двадцать заданий позади! Ещё чуть-чуть!", "текст reward/level4");
    ["Одна монетка!", "Две монетки!", "Молодец! Серия пройдена!", "Двадцать монеток!", "Десять монеток!",
      "Пять заданий позади! Держи медаль!", "Десять заданий позади! Отлично!",
      "Пятнадцать заданий позади! Ты молодец!", "Двадцать заданий позади! Ещё чуть-чуть!"].forEach(function (t) {
      assert(F.Audio.speak && F.Audio.hasVoice(t), "hasVoice по тексту награды: " + t);
    });
  });

  // ======================= 2. speak: статичное упражнение =======================

  test("M7-VOICE speak: статичное упражнение a-01 — играет полный клип prompt", function () {
    var V = window.FERMA_VOICE;
    var ex = F.Content.getExercise("a-01");
    assert(ex && typeof ex.generate === "function", "a-01 есть");
    var inst = ex.generate(F.Util.rng(1));
    var prompt = inst.prompt || inst.speech;
    eq(prompt, "Сколько цыплят вылупилось? Посчитай и покажи число", "prompt a-01");
    withFakeAudio(function (ctx) {
      var res = F.Audio.speak(prompt);
      assert(res && typeof res.then === "function", "speak возвращает Promise");
      var stt = F.Audio.getState();
      assert(/^full\//.test(String(stt.playingVoice)), "играет полный клип: " + stt.playingVoice);
      var m = V.manifest[stt.playingVoice];
      assert(m && m.kind === "full" && m.text === prompt, "клип соответствует prompt");
      eq(stt.queueLen, 1, "в очереди 1 клип");
      eq(stt.speaking, true, "speaking=true");
      assert(ctx.log.length >= 1 && ctx.log[ctx.log.length - 1].op === "play", "Audio.play вызван");
      ctx.voiceEl().fire("ended");
      eq(F.Audio.getState().queueLen, 0, "после ended очередь пуста");
      eq(F.Audio.getState().speaking, false, "speaking=false");
    });
  });

  // ======================= 3. Покрытие chunked-планов =======================

  test("M7-VOICE план: chunked b-20/e-05/f-01 — все токены покрыты клипами (задания и подсказки)", function () {
    var V = window.FERMA_VOICE;
    var VP = F.VoicePlan;
    assert(VP && typeof VP.plan === "function", "F.VoicePlan загружен");
    var checked = 0;
    function checkText(text, tag) {
      var plan = VP.plan(text, V);
      assert(plan.tokens.length > 0, tag + ": пустой план для " + text);
      eq(plan.missing, 0, tag + ": пропуски в плане для «" + text + "»: " + plan.missing + " / " + plan.tokens.length);
      assert(plan.coverage >= 0.999, tag + ": покрытие " + plan.coverage + " у «" + text + "»");
      for (var i = 0; i < plan.tokens.length; i++) {
        var tk = plan.tokens[i];
        assert(tk.key && has(V.clips, tk.key), tag + ": нет клипа для токена " + JSON.stringify(tk) + " в «" + text + "»");
        assert(tk.text && tk.text.length > 0, tag + ": пустой текст токена");
        assert(!/[0-9×−+=→<>]/.test(tk.text), tag + ": сырые цифры/символы в токене «" + tk.text + "»");
        assert(!/(^|\s)\?(?=\s|$)/.test(tk.text), tag + ": сырой знак ? в токене «" + tk.text + "»");
        if (tk.kind === "num") {
          assert(V.manifest[tk.key].kind === "num", tag + ": num-токен ведёт на " + V.manifest[tk.key].kind);
          eq(V.manifest[tk.key].text, tk.text, tag + ": текст числа совпадает с манифестом");
        }
      }
      checked++;
      return plan;
    }
    ["b-20", "e-05", "f-01"].forEach(function (id) {
      var ex = F.Content.getExercise(id);
      assert(ex, "упражнение " + id);
      for (var seed = 1; seed <= 20; seed++) {
        var inst = ex.generate(F.Util.rng(seed));
        checkText(inst.prompt, id + "#" + seed);
        if (seed <= 5) {
          if (inst.hint && inst.hint.after2) checkText(String(inst.hint.after2), id + "#" + seed + ":after2");
          if (inst.hint && Array.isArray(inst.hint.steps)) {
            for (var s = 0; s < inst.hint.steps.length; s++) checkText(String(inst.hint.steps[s]), id + "#" + seed + ":step" + s);
          }
        }
      }
    });
    var exA = F.Content.getExercise("a-01");
    for (var seedA = 1; seedA <= 3; seedA++) {
      var instA = exA.generate(F.Util.rng(seedA));
      if (instA.hint && instA.hint.after2) checkText(String(instA.hint.after2), "a-01#" + seedA + ":after2");
      if (instA.hint && Array.isArray(instA.hint.steps)) {
        for (var s2 = 0; s2 < instA.hint.steps.length; s2++) checkText(String(instA.hint.steps[s2]), "a-01#" + seedA + ":step" + s2);
      }
    }
    assert(checked >= 120, "проверено планов: " + checked);
  });

  // ======================= 4. Падежи, числа, символы =======================

  test("M7-VOICE падежи и нормализация: «От 71 отнять 10» → «семидесяти одного» и «десять»", function () {
    var V = window.FERMA_VOICE;
    var VP = F.VoicePlan;
    eq(VP.numberWords(71, "gen"), "семидесяти одного", "71 gen");
    eq(VP.numberWords(5, "dat"), "пяти", "5 dat");
    eq(VP.numberWords(21, "gen"), "двадцати одного", "21 gen");
    eq(VP.numberWords(100, "ins"), "ста", "100 ins");
    eq(VP.numberWords(1, "fem"), "одна", "1 fem");
    eq(VP.numberWords(2, "fem"), "две", "2 fem");
    eq(VP.numberWords(21, "neut"), "двадцать одно", "21 neut");

    var plan = VP.plan("От 71 отнять 10. Сколько останется?", V);
    eq(plan.spoken, "От семидесяти одного отнять десять. Сколько останется?", "spoken «От 71 отнять 10»");
    eq(plan.missing, 0, "все токены покрыты");
    var texts = plan.tokens.map(function (t) { return t.text; });
    assert(texts.indexOf("семидесяти одного") >= 0, "в плане есть «семидесяти одного»");
    assert(texts.indexOf("десять") >= 0, "в плане есть «десять»");
    var num71 = plan.tokens.filter(function (t) { return t.kind === "num" && t.n === 71; })[0];
    assert(num71 && num71["case"] === "gen", "71 в родительном падеже");
    assert(num71.key && has(V.clips, num71.key), "клип для 71 gen");

    var plan2 = VP.plan("? − 7 = 5. Какое число было?", V);
    eq(plan2.spoken, "неизвестное число минус семь равно пяти. Какое число было?", "spoken «? − 7 = 5»");
    eq(plan2.missing, 0, "покрытие «? − 7 = 5»");
    var fiveDat = plan2.tokens.filter(function (t) { return t.kind === "num" && t.n === 5; })[0];
    assert(fiveDat && fiveDat["case"] === "dat" && fiveDat.text === "пяти", "5 — дательный «пяти»");
    assert(fiveDat.key && has(V.clips, fiveDat.key), "клип для 5 dat (алиас по тексту «пяти»)");

    var plan3 = VP.plan("Лопни пузырёк: 6 × 2 = ?", V);
    eq(plan3.spoken, "Лопни пузырёк: шесть умножить на два. Сколько получится?", "spoken «6 × 2 = ?»");
    eq(plan3.missing, 0, "покрытие «6 × 2 = ?»");

    var plan4 = VP.plan("С 15: +1, +1, −1, −1. Назови все остановки!", V);
    eq(plan4.spoken, "С пятнадцати: плюс один, плюс один, минус один, минус один. Назови все остановки!", "spoken «С 15:»");
    eq(plan4.missing, 0, "покрытие «С 15:»");

    var plan5 = VP.plan("Какое число больше: 79 или 97?", V);
    assert(plan5.spoken.indexOf("семьдесят девять или девяносто семь") >= 0, "spoken сравнения: " + plan5.spoken);
    eq(plan5.missing, 0, "покрытие сравнения");

    var plan6 = VP.plan("В 2 корзины положили по 5 яблок. Что подходит?", V);
    assert(plan6.spoken.indexOf("В две корзины положили по пять яблок") >= 0, "женский род «две корзины»: " + plan6.spoken);
    eq(plan6.missing, 0, "покрытие «В 2 корзины»");

    var plan7 = VP.plan("35: 3 дес., 5 ед.. 58: 5 дес., 8 ед..", V);
    assert(plan7.spoken.indexOf("три десятка, пять единиц") >= 0, "дес./ед. словами: " + plan7.spoken);
    assert(!/[0-9×−+=→<>]/.test(plan7.spoken), "не осталось сырых символов");
  });

  test("M7-VOICE план без data: plan(text) использует window.FERMA_VOICE (локальная var w не перекрывает window)", function () {
    var V = window.FERMA_VOICE;
    var VP = F.VoicePlan;
    var p = VP.plan("от 5");
    var pData = VP.plan("от 5", V);
    eq(p.spoken, "от пяти", "spoken «от 5»");
    assert(p.tokens.length >= 1, "есть токены");
    p.tokens.forEach(function (tk) {
      assert(tk.key && has(V.clips, tk.key), "ключ токена «" + tk.text + "»: " + JSON.stringify(tk));
    });
    var num = p.tokens.filter(function (t) { return t.kind === "num"; })[0];
    assert(num && num.key === "nums/5_gen", "число 5 gen → nums/5_gen: " + (num && num.key));
    eq(p.missing, 0, "missing=0");
    eq(JSON.stringify(p.tokens), JSON.stringify(pData.tokens), "plan без data совпадает с plan(text, FERMA_VOICE)");
  });

  test("M7-VOICE числительные ж.р.: «72 утки» → «семьдесят две утки», «21 утка» → «двадцать одна утка»", function () {
    var V = window.FERMA_VOICE;
    var VP = F.VoicePlan;
    eq(VP.numberWords(72, "fem"), "семьдесят две", "72 fem");
    eq(VP.numberWords(21, "fem"), "двадцать одна", "21 fem");
    eq(VP.numberWords(92, "fem"), "девяносто две", "92 fem");
    eq(VP.numberWords(12, "nom"), "двенадцать", "12 nom");

    var p1 = VP.plan("На пруду плавали 72 утки. Уплыли 50. Сколько осталось?", V);
    eq(p1.spoken, "На пруду плавали семьдесят две утки. Уплыли пятьдесят. Сколько осталось?", "spoken e-23 «72 утки»");
    eq(p1.missing, 0, "план «72 утки» покрыт клипами");
    var n72 = p1.tokens.filter(function (t) { return t.kind === "num" && t.n === 72; })[0];
    assert(n72 && n72["case"] === "fem" && n72.text === "семьдесят две", "72 — fem: " + JSON.stringify(n72));
    assert(n72.key && has(V.clips, n72.key) && V.manifest[n72.key].text === "семьдесят две", "клип 72 fem: " + n72.key);

    var p2 = VP.plan("21 утка и 22 грядки", V);
    eq(p2.spoken, "двадцать одна утка и двадцать две грядки", "spoken «21 утка и 22 грядки»");
    var n21 = p2.tokens.filter(function (t) { return t.kind === "num" && t.n === 21; })[0];
    var n22 = p2.tokens.filter(function (t) { return t.kind === "num" && t.n === 22; })[0];
    assert(n21 && n21["case"] === "fem" && n21.key === "nums/21_fem" && has(V.clips, n21.key), "21 fem клип");
    assert(n22 && n22["case"] === "fem" && n22.key === "nums/22_fem" && has(V.clips, n22.key), "22 fem клип");

    eq(VP.plan("22 корзины, 31 тарелка, 2 утки", V).spoken, "двадцать две корзины, тридцать одна тарелка, две утки", "ж.р. 22/31/2");
    eq(VP.plan("22 шага и 21 шаг", V).spoken, "двадцать два шага и двадцать один шаг", "муж. «шаг» не становится ж.р.");
    eq(VP.plan("22 яблок и 21 яблок", V).spoken, "двадцать два яблока и двадцать одно яблоко", "яблоки — ср.р.");

    // живой e-23: составные числа перед ж.р.-существительными в задачах
    var ex = F.Content.getExercise("e-23");
    assert(ex && typeof ex.generate === "function", "e-23 есть");
    var femFew = 0, femOne = 0, checked = 0;
    var nouns = "утки|курицы|коровы|овцы|лошади|морковки|детали|утка|курица|корова|овца|лошадь|морковка|деталь";
    for (var seed = 1; seed <= 300; seed++) {
      var inst = ex.generate(F.Util.rng(seed));
      var m = String(inst.prompt).match(new RegExp("^.*? (\\d+) (" + nouns + ")\\."));
      if (!m) continue;
      var a = parseInt(m[1], 10), noun = m[2];
      var last = a % 10, last2 = a % 100;
      var isFew = last === 2 && last2 !== 12;
      var isOne = last === 1 && last2 !== 11;
      if (!isFew && !isOne) continue;
      var plan2 = VP.plan(inst.prompt, V);
      var expect = VP.numberWords(a, "fem") + " " + noun;
      assert(plan2.spoken.indexOf(expect) >= 0, "e-23#" + seed + ": ожидалось «" + expect + "» в «" + plan2.spoken + "»");
      eq(plan2.missing, 0, "e-23#" + seed + ": missing=0");
      var tk = plan2.tokens.filter(function (t) { return t.kind === "num" && t.n === a; })[0];
      assert(tk && tk["case"] === "fem" && tk.key && tk.text === VP.numberWords(a, "fem"),
        "e-23#" + seed + ": число " + a + " — fem-клип: " + JSON.stringify(tk));
      checked++;
      if (isFew) femFew++; else femOne++;
    }
    assert(checked >= 6 && femFew >= 3 && femOne >= 1, "e-23 проверено fem-примеров: " + checked + " (few " + femFew + ", one " + femOne + ")");
  });

  // ======================= 5. Очередь воспроизведения =======================

  test("M7-VOICE очередь: план играет клипы последовательно, ended → следующий, в конце тишина", function () {
    var V = window.FERMA_VOICE;
    var text = "От 71 отнять 10. Сколько останется?";
    var plan = F.VoicePlan.plan(text, V);
    var expectKeys = planClips(plan, V);
    assert(expectKeys.length >= 4, "в плане несколько клипов: " + expectKeys.length);
    withFakeAudio(function (ctx) {
      var res = F.Audio.speak(text);
      assert(res && typeof res.then === "function", "speak Promise");
      var st0 = F.Audio.getState();
      eq(st0.playingVoice, expectKeys[0], "первый клип плана");
      eq(st0.queueLen, expectKeys.length, "длина очереди = числу клипов");
      eq(st0.speaking, true, "speaking=true");
      var el = ctx.voiceEl();
      for (var i = 1; i < expectKeys.length; i++) {
        el.fire("ended");
        var stt = F.Audio.getState();
        eq(stt.playingVoice, expectKeys[i], "следующий клип " + i);
        eq(stt.queueLen, expectKeys.length - i, "остаток очереди " + i);
        eq(el.src, V.clips[expectKeys[i]], "src следующего клипа " + i);
      }
      el.fire("ended");
      var stEnd = F.Audio.getState();
      eq(stEnd.playingVoice, null, "после последнего клипа ничего не играет");
      eq(stEnd.queueLen, 0, "очередь пуста");
      eq(stEnd.speaking, false, "speaking=false");
    });
  });

  test("M7-VOICE очередь: стоп/новый вызов/выключение голоса очищают очередь; ошибки не бросают", function () {
    var V = window.FERMA_VOICE;
    var text = "От 71 отнять 10. Сколько останется?";
    withFakeAudio(function (ctx) {
      F.Audio.speak(text);
      assert(F.Audio.getState().queueLen >= 2, "очередь набрана");
      var playsBefore = ctx.log.filter(function (x) { return x.op === "play"; }).length;
      F.Audio.stopVoice();
      eq(F.Audio.getState().queueLen, 0, "stopVoice очищает очередь");
      eq(F.Audio.getState().speaking, false, "speaking=false после stopVoice");
      ctx.voiceEl().fire("ended");
      eq(ctx.log.filter(function (x) { return x.op === "play"; }).length, playsBefore, "после остановки ended не запускает следующий клип");

      F.Audio.speak(text);
      F.Audio.playVoice("correct_1");
      eq(F.Audio.getState().playingVoice, "correct_1", "новый вызов заменяет план");
      eq(F.Audio.getState().queueLen, 1, "очередь нового вызова из 1 клипа");

      F.Audio.speak(text);
      F.Audio.setVoice(false);
      eq(F.Audio.getState().queueLen, 0, "выключение голоса очищает очередь");
      eq(F.Audio.getState().speaking, false, "speaking=false при выключенном голосе");
      eq(F.Audio.getState().playingVoice, null, "голос остановлен");
      F.Audio.setVoice(true);

      // пропуск клипа токена: если клипа числа нет — играет остальное, не бросает
      var savedClip = V.clips["nums/71_gen"];
      assert(savedClip, "клип nums/71_gen на месте");
      delete V.clips["nums/71_gen"];
      try {
        var planPartial = F.VoicePlan.plan(text, V);
        var knownKeys = [];
        for (var t2 = 0; t2 < planPartial.tokens.length; t2++) {
          var tk2 = planPartial.tokens[t2];
          if (tk2.key && has(V.clips, tk2.key)) knownKeys.push(tk2.key);
        }
        assert(knownKeys.length >= 2, "известные клипы плана остались: " + knownKeys.length);
        assert(knownKeys.indexOf("nums/71_gen") === -1, "отсутствующий клип не попал в список");
        var resP = F.Audio.speak(text);
        assert(resP && typeof resP.then === "function", "speak с пропуском возвращает Promise");
        eq(F.Audio.getState().playingVoice, knownKeys[0], "играет первый известный клип");
        eq(F.Audio.getState().queueLen, knownKeys.length, "в очереди только известные клипы");
        var playSeq = [];
        for (var k = 0; k < knownKeys.length - 1; k++) {
          ctx.voiceEl().fire("ended");
          playSeq.push(F.Audio.getState().playingVoice);
        }
        for (var k2 = 0; k2 < playSeq.length; k2++) eq(playSeq[k2], knownKeys[k2 + 1], "последовательность с пропуском " + k2);
        ctx.voiceEl().fire("ended");
        eq(F.Audio.getState().queueLen, 0, "после последнего известного клипа очередь пуста");
      } finally {
        V.clips["nums/71_gen"] = savedClip;
      }
      F.Audio.stopVoice();
    });

    // Audio-фабрика бросает — speak не бросает
    audioReset();
    F.Audio.init({ audioFactory: function () { throw new Error("boom"); }, contextFactory: function () { throw new Error("boom"); } });
    try {
      assert(F.Audio.speak(text), "speak не бросил при сломанном Audio");
      assert(F.Audio.speak(text), "повторный speak не бросил");
      var stt = F.Audio.getState();
      assert(typeof stt.queueLen === "number" && typeof stt.speaking === "boolean", "getState: queueLen/speaking");
      eq(stt.queueLen, 0, "при сломанном Audio очередь пуста");
    } finally {
      audioReset();
    }
  });

  // ======================= 6. Подсказки =======================

  test("M7-VOICE подсказки: ExerciseUI озвучивает hint.after2 со 2-й ошибки и шаг с 3-й (в очередь)", function () {
    audioReset();
    var host = makeHost("fg-test-host");
    var said = [];
    var inst = {
      prompt: "Сколько будет два плюс два?",
      speech: "Сколько будет два плюс два?",
      mode: "choice",
      skin: "choice",
      options: [{ id: "o1", label: "3" }, { id: "o2", label: "4" }, { id: "o3", label: "5" }, { id: "o4", label: "6" }],
      answerId: "o2",
      hint: { after2: "Посмотри на пальцы.", steps: ["Два и ещё два.", "Четыре."] }
    };
    var api = F.ExerciseUI.create({
      mount: host,
      exercise: { id: "t-m7" },
      instance: inst,
      audio: { say: function (text, opts) { said.push({ text: String(text), opts: opts || null }); } },
      onComplete: function () {},
      onExit: function () {}
    });
    try {
      eq(said.length, 1, "озвучка при старте");
      eq(said[0].text, "Сколько будет два плюс два?", "текст стартовой озвучки");
      assert(!said[0].opts || said[0].opts.queue !== true, "стартовая озвучка не в очередь");

      var w1 = q(host, '.fg-option[data-option-id="o1"]');
      w1.click();
      eq(said.length, 1, "после 1-й ошибки подсказка ещё не звучит");

      var w2 = q(host, '.fg-option[data-option-id="o3"]');
      w2.click();
      eq(said.length, 2, "после 2-й ошибки подсказка озвучена");
      eq(said[1].text, "Посмотри на пальцы.", "текст hint.after2");
      assert(said[1].opts && said[1].opts.queue === true, "after2 ставится в очередь (после реплики Герасима)");

      var wrongLeft = Array.prototype.slice.call(qa(host, ".fg-option")).filter(function (b) {
        return !b.disabled && b.getAttribute("data-option-id") !== "o2";
      });
      assert(wrongLeft.length > 0, "есть доступный неверный вариант для 3-й ошибки");
      wrongLeft[0].click();
      eq(said.length, 3, "после 3-й ошибки озвучен шаг");
      eq(said[2].text, "Два и ещё два.", "текст первого шага");
      assert(said[2].opts && said[2].opts.queue === true, "шаг ставится в очередь");
    } finally {
      try { api.destroy(); } catch (e) {}
      removeHost(host);
    }
  });

  // ======================= 7. Награда =======================

  function m7BaseState() {
    var st = F.Storage.defaultState();
    st.settings = { sound: true, voice: true, reducedMotion: false, noDanger: false };
    return st;
  }

  function m7OpenExercise(state, id) {
    var sectionId = String(id).split("-")[0];
    state.series = { sectionId: sectionId, ids: [id], index: 0, attempts: 0, currentParams: null, seed: 4242, rewarded: [] };
    F.App.showScreen("exercise", { sectionId: sectionId, id: id });
  }

  function m7Answer(state, host, correct) {
    var cur = F.App.getCurrent();
    var inst = cur && cur.instance;
    assert(inst && inst.mode === "choice", "нужно choice-упражнение");
    if (correct) {
      var btn = q(host, '.fg-option[data-option-id="' + inst.answerId + '"]');
      assert(btn, "кнопка верного ответа");
      btn.click();
      return;
    }
    var opts = qa(host, ".fg-option");
    for (var i = 0; i < opts.length; i++) {
      if (opts[i].disabled) continue;
      if (opts[i].getAttribute("data-option-id") === inst.answerId) continue;
      opts[i].click();
      return;
    }
    throw new Error("нет неверного варианта");
  }

  function withM7App(state, fn) {
    var host = makeHost("fg-test-host app-test-host");
    try {
      F.App.init({ root: host, state: state });
      return fn(host);
    } finally {
      try { F.App.destroy(); } catch (e) {}
      removeHost(host);
      try { F.Storage.reset(); } catch (e2) {}
    }
  }

  test("M7-VOICE/M10 награда: после похвалы звучит «Двадцать монеток!» / «Десять монеток!», при 0 — только похвала", function () {
    var V = window.FERMA_VOICE;
    // 20 монеток: первое прохождение с первой попытки
    withFakeAudio(function (ctx) {
      var st = m7BaseState();
      withM7App(st, function (host) {
        m7OpenExercise(st, "n1-01");
        m7Answer(st, host, true);
        var stt = F.Audio.getState();
        assert(/^correct_/.test(String(stt.playingVoice)), "сначала играет похвала: " + stt.playingVoice);
        eq(stt.queueLen, 2, "в очереди похвала + награда");
        eq(stt.speaking, true, "speaking=true");
        ctx.voiceEl().fire("ended");
        eq(F.Audio.getState().playingVoice, "reward/twenty", "после похвалы — «Двадцать монеток!»");
        eq(F.Audio.getState().queueLen, 1, "осталась одна награда");
        eq(ctx.voiceEl().src, V.clips["reward/twenty"], "src награды");
        ctx.voiceEl().fire("ended");
        eq(F.Audio.getState().queueLen, 0, "очередь опустела");
        eq(F.Audio.getState().speaking, false, "speaking=false");
        // смена экрана очищает очередь голоса
        F.Audio.speak("От 71 отнять 10. Сколько останется?");
        assert(F.Audio.getState().queueLen >= 2, "план набрал очередь перед сменой экрана");
        F.App.showScreen("sections");
        eq(F.Audio.getState().queueLen, 0, "смена экрана очищает очередь");
        eq(F.Audio.getState().speaking, false, "speaking=false после смены экрана");
      });
    });

    // 10 монеток: первое прохождение, но не с первой попытки
    withFakeAudio(function (ctx) {
      var st = m7BaseState();
      withM7App(st, function (host) {
        m7OpenExercise(st, "n1-01");
        m7Answer(st, host, false);
        m7Answer(st, host, true);
        var stt = F.Audio.getState();
        assert(/^correct_/.test(String(stt.playingVoice)), "похвала перед наградой (10 монеток): " + stt.playingVoice);
        eq(stt.queueLen, 2, "очередь похвала + 10 монеток");
        ctx.voiceEl().fire("ended");
        eq(F.Audio.getState().playingVoice, "reward/ten", "после похвалы — «Десять монеток!»");
        ctx.voiceEl().fire("ended");
        eq(F.Audio.getState().queueLen, 0, "очередь опустела (10 монеток)");
      });
    });

    // 0 монеток: повтор не с первой попытки — награда не звучит
    withFakeAudio(function (ctx) {
      var st = m7BaseState();
      st.completed["n1-01"] = { firstTry: true, attempts: 1, completedAt: Date.now() };
      withM7App(st, function (host) {
        m7OpenExercise(st, "n1-01");
        m7Answer(st, host, false);
        m7Answer(st, host, true);
        var stt = F.Audio.getState();
        assert(/^correct_/.test(String(stt.playingVoice)), "похвала есть при 0 монет (повтор): " + stt.playingVoice);
        eq(stt.queueLen, 1, "награды в очереди нет при 0 монет");
        ctx.voiceEl().fire("ended");
        eq(F.Audio.getState().queueLen, 0, "после похвалы тишина");
        eq(F.Audio.getState().playingVoice, null, "ничего не играет после похвалы");
      });
    });
  });

  // ======================= 8. Покрытие новых разделов n1/n2/n3 и шаблонов микса =======================

  test("M7-VOICE покрытие: n1/n2/n3 (75 упражнений) и 16 шаблонов m-* — промпты и подсказки озвучены", function () {
    var V = window.FERMA_VOICE;
    var VP = F.VoicePlan;
    assert(VP && typeof VP.plan === "function", "F.VoicePlan загружен");
    function checkText(text, tag) {
      var plan = VP.plan(text, V);
      assert(plan.tokens.length > 0, tag + ": пустой план для " + text);
      eq(plan.missing, 0, tag + ": пропуски в плане для «" + text + "»: " + plan.missing + " / " + plan.tokens.length);
      assert(plan.coverage >= 0.999, tag + ": покрытие " + plan.coverage + " у «" + text + "»");
      for (var i = 0; i < plan.tokens.length; i++) {
        var tk = plan.tokens[i];
        assert(tk.key && has(V.clips, tk.key), tag + ": нет клипа для токена " + JSON.stringify(tk) + " в «" + text + "»");
        assert(tk.text && tk.text.length > 0, tag + ": пустой текст токена");
        assert(!/[0-9×−+=→<>]/.test(tk.text), tag + ": сырые символы в токене «" + tk.text + "»");
      }
    }
    var exs = F.Content.earlyExercises || [];
    eq(exs.length, 75, "75 ранних упражнений");
    var checked = 0;
    for (var ei = 0; ei < exs.length; ei++) {
      var ex = exs[ei];
      for (var seed = 1; seed <= 12; seed++) {
        var inst = ex.generate(F.Util.rng(seed));
        checkText(inst.prompt, ex.id + "#" + seed);
        if (seed <= 3) {
          if (inst.hint && inst.hint.after2) checkText(String(inst.hint.after2), ex.id + "#" + seed + ":after2");
          if (inst.hint && Array.isArray(inst.hint.steps)) {
            for (var si = 0; si < inst.hint.steps.length; si++) checkText(String(inst.hint.steps[si]), ex.id + "#" + seed + ":step" + si);
          }
        }
      }
      checked++;
    }
    var extras = F.Content.mixedExtraTemplates || [];
    eq(extras.length, 16, "16 шаблонов m-*");
    for (var xi = 0; xi < extras.length; xi++) {
      var tp = extras[xi];
      for (var lv = 1; lv <= 3; lv++) {
        for (var s2 = 1; s2 <= 8; s2++) {
          var eInst = tp.generate(F.Util.rng(100 + lv * 10 + s2), { level: lv });
          checkText(eInst.prompt, tp.id + " L" + lv + "#" + s2);
          if (s2 <= 2) {
            if (eInst.hint && eInst.hint.after2) checkText(String(eInst.hint.after2), tp.id + ":after2");
            if (eInst.hint && Array.isArray(eInst.hint.steps)) {
              for (var sj = 0; sj < eInst.hint.steps.length; sj++) checkText(String(eInst.hint.steps[sj]), tp.id + ":step" + sj);
            }
          }
        }
      }
      checked++;
    }
    assert(checked >= 91, "проверено упражнений/шаблонов: " + checked);
  });
})();
