(function () {
  "use strict";

  var F = window.Ferma || {};
  window.FermaTests = window.FermaTests || [];

  function reg(name, fn) {
    window.FermaTests.push({ name: name, fn: fn });
  }

  function assert(cond, msg) {
    if (!cond) throw new Error(msg || "Проверка не прошла");
  }

  function eq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error((msg ? msg + ": " : "") + "ожидалось " + JSON.stringify(expected) + ", получено " + JSON.stringify(actual));
    }
  }

  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function keys(obj) {
    var out = [];
    for (var k in obj) {
      if (has(obj, k)) out.push(k);
    }
    return out;
  }

  var MP3_PREFIX = "data:audio/mpeg;base64,";

  function decodeMp3(dataUri, label) {
    assert(typeof dataUri === "string", (label || "клип") + ": data URI не строка");
    assert(dataUri.indexOf(MP3_PREFIX) === 0, (label || "клип") + ": неверный префикс data:audio/mpeg;base64");
    var b64 = dataUri.slice(MP3_PREFIX.length);
    assert(b64.length > 0, (label || "клип") + ": пустой base64");
    assert(!/\s/.test(b64), (label || "клип") + ": пробелы в base64");
    var bin;
    try {
      bin = window.atob(b64);
    } catch (e) {
      throw new Error((label || "клип") + ": base64 не декодируется: " + e.message);
    }
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function assertMp3(bytes, label) {
    assert(bytes.length > 1024, (label || "клип") + ": размер " + bytes.length + " Б ≤ 1 КБ");
    var isId3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
    var isFrame = bytes[0] === 0xFF && (bytes[1] & 0xE0) === 0xE0;
    assert(isId3 || isFrame, (label || "клип") + ": нет сигнатуры MP3 (" + bytes[0] + "," + bytes[1] + ")");
  }

  function base64Bytes(dataUri) {
    var b64 = dataUri.slice(MP3_PREFIX.length);
    var pad = b64.charAt(b64.length - 1) === "=" ? (b64.charAt(b64.length - 2) === "=" ? 2 : 1) : 0;
    return Math.floor(b64.length * 3 / 4) - pad;
  }

  function readLocal(rel) {
    try {
      var x = new XMLHttpRequest();
      x.open("GET", rel, false);
      x.send(null);
      var text = x.responseText;
      if (text && text.length > 0 && (x.status === 200 || x.status === 0)) return text;
    } catch (e) {}
    return null;
  }

  function makeFakeAudio(log) {
    function FakeAudio() {
      this.src = "";
      this.currentTime = 0;
      this.volume = 1;
      this.listeners = {};
    }
    FakeAudio.prototype.play = function () {
      log.push({ op: "play", src: this.src });
      return { then: function (a, b) { if (typeof a === "function") a(); return this; } };
    };
    FakeAudio.prototype.pause = function () {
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
    return FakeAudio;
  }

  function audioReset() {
    if (!F.Audio) return;
    F.Audio.setEnabled(null);
    F.Audio.setVoice(null);
    F.Audio.setSound(null);
    F.Audio.init({ audioFactory: null, contextFactory: null, getSettings: null });
  }

  // ---------- голос: данные ----------

  reg("M4-B линии: 25 реплик, id/situation уникальны", function () {
    assert(F.Content && typeof F.Content.getLines === "function", "F.Content не загружен");
    var lines = F.Content.lines;
    assert(lines && lines.length === 25, "ожидалось 25 реплик, получено " + (lines ? lines.length : 0));
    var ids = {};
    var sits = {};
    var texts = {};
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      assert(ln && ln.id && ln.situation && ln.text, "реплика №" + (i + 1) + " неполная");
      assert(!has(ids, ln.id), "дубль id реплики: " + ln.id);
      assert(!has(sits, ln.situation), "дубль situation: " + ln.situation);
      assert(!has(texts, ln.text), "дубль текста реплики: " + ln.id);
      ids[ln.id] = true;
      sits[ln.situation] = true;
      texts[ln.text] = true;
    }
  });

  reg("M4-B голос: все 25 реплик озвучены ключом id=situation (eugene)", function () {
    var V = window.FERMA_VOICE;
    assert(V && V.clips && V.manifest, "window.FERMA_VOICE не загружен");
    var lines = F.Content.lines;
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      assert(has(V.clips, ln.id), "нет клипа для реплики " + ln.id);
      var m = V.manifest[ln.id];
      assert(m, "нет записи манифеста для " + ln.id);
      eq(m.text, ln.text, "текст манифеста " + ln.id);
      eq(m.situation, ln.situation, "situation манифеста " + ln.id);
      eq(m.id, ln.id, "id манифеста " + ln.id);
      eq(m.kind, "line", "kind " + ln.id);
      eq(m.speaker, "eugene", "голос " + ln.id);
      assert(V.clips[ln.id].indexOf(MP3_PREFIX) === 0, "клип " + ln.id + " не data:audio/mpeg;base64");
    }
    var extra = 0;
    for (var k in V.manifest) {
      if (has(V.manifest, k) && V.manifest[k].kind !== "line") extra++;
    }
    assert(extra >= 1, "ожидались короткие фразы сверх 25 реплик");
  });

  reg("M4-B голос: manifest/clips согласованы, ключи уникальны, eugene натуральный", function () {
    var V = window.FERMA_VOICE;
    assert(V && V.meta && V.manifest && V.clips, "FERMA_VOICE неполный");
    eq(V.meta.speaker, "eugene", "голос в meta");
    eq(V.meta.mode, "natural", "режим в meta");
    eq(V.meta.lines, 25, "число реплик в meta");
    eq(V.meta.count, keys(V.clips).length, "meta.count");
    var mk = keys(V.manifest).sort();
    var ck = keys(V.clips).sort();
    assert(mk.length === ck.length, "разное число ключей manifest/clips");
    for (var i = 0; i < mk.length; i++) {
      eq(mk[i], ck[i], "ключи manifest и clips не совпадают на позиции " + i);
      assert(mk[i].indexOf("+") < 0, "ключ с «+»: " + mk[i]);
    }
    var seenText = {};
    var seenHash = {};
    function canonSpeech(t) {
      return String(t || "").toLowerCase().replace(/ё/g, "е").replace(/[^а-яa-z0-9]+/g, " ").trim();
    }
    function baseKind(kind) { return kind === "line" || kind === "ui"; }
    var kindCounts = {};
    for (var k in V.manifest) {
      if (!has(V.manifest, k)) continue;
      var m = V.manifest[k];
      kindCounts[m.kind] = (kindCounts[m.kind] || 0) + 1;
      eq(m.key, k, "key в записи " + k);
      assert(m.text && m.text.length > 0, "пустой текст у " + k);
      if (baseKind(m.kind)) {
        assert(m.text.indexOf("+") < 0, "в тексте остался «+» у " + k);
      } else {
        // новые клипы банка: произносимый текст без сырых символов и цифр
        var spoken = m.spoken != null ? m.spoken : m.text;
        assert(!/[0-9+×−=→<>]/.test(spoken), "сырые символы/цифры в произносимом тексте у " + k + ": " + spoken);
      }
      assert(!has(seenText, m.text), "дубль текста в голосе: " + m.text);
      seenText[m.text] = true;
      eq(m.speaker, "eugene", "speaker у " + k);
      assert(m.duration > 0.2 && m.duration < 12, "длительность " + k + ": " + m.duration);
      if (baseKind(m.kind)) {
        assert(m.bitrateKbps >= 48 && m.bitrateKbps <= 96, "битрейт старого клипа " + k + ": " + m.bitrateKbps);
      } else {
        assert(m.bitrateKbps >= 24 && m.bitrateKbps <= 48, "битрейт клипа банка " + k + ": " + m.bitrateKbps);
      }
      assert(m.bytes > 1024, "размер " + k + ": " + m.bytes);
      assert(/^[0-9a-f]{64}$/.test(m.sha256), "sha256 у " + k);
      if (has(seenHash, m.sha256)) {
        // Silero одинаково озвучивает фразы, различающиеся лишь регистром/пунктуацией
        assert(canonSpeech(seenHash[m.sha256]) === canonSpeech(m.text), "одинаковый звук у разных фраз: " + k + " и " + seenHash[m.sha256]);
      } else {
        seenHash[m.sha256] = m.text;
      }
      eq(m.file, k + ".mp3", "файл у " + k);
    }
    assert(kindCounts.line === 25, "25 реплик в манифесте");
    assert(kindCounts.ui === 13, "13 коротких фраз в манифесте");
    assert(kindCounts.full > 0 && kindCounts.chunk > 0 && kindCounts.num > 0 && kindCounts.reward > 0, "банк M7-VOICE (full/chunk/num/reward) в манифесте");
  });

  reg("M4-B голос: все клипы — валидные MP3 data URI (>1 КБ)", function () {
    var V = window.FERMA_VOICE;
    var total = 0;
    var ks = keys(V.clips);
    for (var i = 0; i < ks.length; i++) {
      var bytes = decodeMp3(V.clips[ks[i]], "голос " + ks[i]);
      assertMp3(bytes, "голос " + ks[i]);
      total += bytes.length;
    }
    assert(total > 100 * 1024, "голос подозрительно мал: " + total);
    assert(total <= 18 * 1024 * 1024, "голос больше 18 МБ: " + total);
  });

  // ---------- Пират ----------

  reg("M4-B собака: 15–20 клипов, все категории покрыты", function () {
    var D = window.FERMA_DOG;
    assert(D && D.clips && D.manifest && D.meta, "window.FERMA_DOG не загружен");
    var ks = keys(D.clips);
    assert(ks.length >= 15 && ks.length <= 20, "клипов собаки " + ks.length + ", нужно 15–20");
    var cats = {};
    for (var i = 0; i < ks.length; i++) {
      var m = D.manifest[ks[i]];
      assert(m, "нет записи манифеста для " + ks[i]);
      assert(m.category, "нет категории у " + ks[i]);
      cats[m.category] = (cats[m.category] || 0) + 1;
    }
    assert(cats.bark_happy >= 2 && cats.bark_happy <= 3, "bark_happy: " + cats.bark_happy);
    assert(cats.yap >= 2, "yap: " + cats.yap);
    assert(cats.whine_happy >= 2, "whine_happy: " + cats.whine_happy);
    assert(cats.sniff >= 1 && cats.sniff <= 2, "sniff: " + cats.sniff);
    assert(cats.sigh_soft >= 1 && cats.sigh_soft <= 2, "sigh_soft: " + cats.sigh_soft);
    assert(cats.snore >= 1 && cats.snore <= 2, "snore: " + cats.snore);
    assert(cats.yawn >= 1, "yawn: " + cats.yawn);
    assert(cats.eat >= 1, "eat: " + cats.eat);
    assert(cats.paw >= 1, "paw: " + cats.paw);
    for (var c in D.meta.categories) {
      if (has(D.meta.categories, c)) eq(D.meta.categories[c], cats[c] || 0, "meta.categories." + c);
    }
  });

  reg("M11-C собака: радостный пул Пирата — только короткие лаи bark_happy/yap, без скулежа", function () {
    var D = window.FERMA_DOG;
    assert(D && D.manifest, "FERMA_DOG.manifest");
    var happy = [];
    for (var k in D.manifest) {
      if (!has(D.manifest, k)) continue;
      var m = D.manifest[k];
      if (m.category === "bark_happy" || m.category === "yap") happy.push(k);
      if (m.category === "bark_happy" || m.category === "yap") assert(m.duration <= 1.5, "радостный клип короткий " + k + ": " + m.duration);
    }
    happy.sort();
    eq(happy.join(","), "bark_happy_1,bark_happy_2,bark_happy_3,yap_1,yap_2", "радостный пул из 5 клипов");
    var F = window.Ferma;
    if (F && F.Dog && typeof F.Dog.happyKeys === "function") {
      eq(F.Dog.happyKeys().sort().join(","), happy.join(","), "Ferma.Dog.happyKeys совпадает с радостным пулом банка");
      eq(F.Dog.HAPPY_CATEGORIES.join(","), "bark_happy,yap", "Ferma.Dog.HAPPY_CATEGORIES");
    }
    for (var i = 0; i < happy.length; i++) assert(typeof D.clips[happy[i]] === "string" && D.clips[happy[i]].length > 200, "клип " + happy[i] + " в банке");
  });

  reg("M4-B собака: manifest с sourceFile/sourceUrl/author/CC0, обрезка 0.2–5.5 с", function () {
    var D = window.FERMA_DOG;
    var mk = keys(D.manifest).sort();
    var ck = keys(D.clips).sort();
    assert(mk.length === ck.length, "разное число ключей manifest/clips у собаки");
    for (var i = 0; i < mk.length; i++) eq(mk[i], ck[i], "ключи собаки на позиции " + i);
    var seenHash = {};
    for (var k in D.manifest) {
      if (!has(D.manifest, k)) continue;
      var m = D.manifest[k];
      eq(m.key, k, "key у " + k);
      assert(/\.mp3$/.test(m.sourceFile || ""), "sourceFile у " + k);
      assert(/^https:\/\/freesound\.org\/people\/.+/.test(m.sourceUrl || ""), "sourceUrl у " + k);
      assert(typeof m.author === "string" && m.author.length > 0, "author у " + k);
      eq(m.license, "CC0 1.0", "лицензия у " + k);
      assert(m.description && m.description.length > 0, "описание у " + k);
      assert(m.trim && m.trim.start >= 0 && m.trim.end > m.trim.start, "обрезка у " + k);
      assert(m.duration > 0.2 && m.duration <= 5.5, "длительность " + k + ": " + m.duration);
      assert(m.bitrateKbps >= 40 && m.bitrateKbps <= 96, "битрейт " + k + ": " + m.bitrateKbps);
      assert(m.bytes > 1024, "размер " + k + ": " + m.bytes);
      assert(/^[0-9a-f]{64}$/.test(m.sha256), "sha256 у " + k);
      assert(!has(seenHash, m.sha256), "одинаковый звук у " + k);
      seenHash[m.sha256] = true;
      eq(m.file, k + ".mp3", "файл у " + k);
    }
  });

  reg("M4-B собака: валидные MP3 data URI, размер ≤ 0.8 МБ", function () {
    var D = window.FERMA_DOG;
    var total = 0;
    var ks = keys(D.clips);
    for (var i = 0; i < ks.length; i++) {
      var bytes = decodeMp3(D.clips[ks[i]], "собака " + ks[i]);
      assertMp3(bytes, "собака " + ks[i]);
      eq(bytes.length, D.manifest[ks[i]].bytes, "bytes манифеста " + ks[i]);
      total += bytes.length;
    }
    assert(total <= 0.8 * 1024 * 1024, "собака больше 0.8 МБ: " + total);
  });

  reg("M4-B размеры: голос (старые 38 + банк M7/M8) ≤ 18 МБ, собака ≤ 0.8 МБ, всего ≤ 19 МБ", function () {
    var V = window.FERMA_VOICE;
    var D = window.FERMA_DOG;
    var vBytes = 0;
    var dBytes = 0;
    for (var k in V.clips) if (has(V.clips, k)) vBytes += base64Bytes(V.clips[k]);
    for (var k2 in D.clips) if (has(D.clips, k2)) dBytes += base64Bytes(D.clips[k2]);
    assert(vBytes > 10 * 1024 * 1024, "голос с банком подозрительно мал: " + vBytes);
    assert(vBytes <= 18 * 1024 * 1024, "голос " + vBytes + " Б > 18 МБ");
    assert(dBytes <= 0.8 * 1024 * 1024, "собака " + dBytes + " Б > 0.8 МБ");
    assert(vBytes + dBytes <= 19 * 1024 * 1024, "всего " + (vBytes + dBytes) + " Б > 19 МБ");
  });

  // ---------- F.Audio ----------

  reg("M4-B F.Audio: API на месте, исходники src/audio/* без синтеза речи браузера", function () {
    var A = F.Audio;
    assert(A && typeof A === "object", "F.Audio не загружен");
    var fns = ["init", "unlock", "playVoice", "speak", "playDog", "playSfx", "stopVoice", "stopDog", "stopAll",
      "setEnabled", "setVoice", "setSound", "mute", "getState", "hasVoice", "hasDog"];
    for (var i = 0; i < fns.length; i++) {
      eq(typeof A[fns[i]], "function", "F.Audio." + fns[i]);
    }
    var files = ["../src/audio/audio.js", "../src/audio/voice_plan.js", "../src/audio/voice.js", "../src/audio/dog.js"];
    var forbidden = ["speech" + "Synthesis", "Speech" + "SynthesisUtterance"];
    for (var f = 0; f < files.length; f++) {
      var src = readLocal(files[f]);
      assert(src !== null && src.length > 100, "не удалось прочитать " + files[f] + " (нужен http:// или Chrome с --allow-file-access-from-files)");
      for (var w = 0; w < forbidden.length; w++) {
        assert(src.indexOf(forbidden[w]) < 0, files[f] + ": найден " + forbidden[w]);
      }
    }
  });

  reg("M4-B F.Audio: подставное окружение — голос/собака/сигналы/стоп/mute без исключений", function () {
    var A = F.Audio;
    var log = [];
    var FakeAudio = makeFakeAudio(log);
    try {
      audioReset();
      A.init({ audioFactory: function () { return new FakeAudio(); }, getSettings: function () { return { sound: true, voice: true }; } });

      var r1 = A.playVoice("greeting_first");
      assert(r1 && typeof r1.then === "function", "playVoice должен вернуть Promise");
      eq(A.getState().playingVoice, "greeting_first", "playingVoice после playVoice");
      assert(log.length >= 1 && log[log.length - 1].op === "play", "Audio.play не вызван");
      assert(log[log.length - 1].src.indexOf(MP3_PREFIX) === 0, "в Audio.src не data URI голоса");

      var r2 = A.playVoice("wrong_1");
      assert(r2 && typeof r2.then === "function", "playVoice (2) Promise");
      eq(A.getState().playingVoice, "wrong_1", "новая реплика заменяет предыдущую");
      var pauses = 0;
      for (var i = 0; i < log.length; i++) if (log[i].op === "pause") pauses++;
      assert(pauses >= 1, "предыдущий голос не остановлен (pause)");

      var playedBefore = log.length;
      var r3 = A.playVoice("no_such_key_xyz");
      assert(r3 && typeof r3.then === "function", "неизвестный ключ: Promise");
      eq(A.getState().playingVoice, "wrong_1", "неизвестный ключ не меняет текущий голос");
      eq(log.length, playedBefore, "неизвестный ключ не запускает Audio.play");

      var r4 = A.playDog("bark_happy_1");
      assert(r4 && typeof r4.then === "function", "playDog Promise");
      eq(A.getState().playingDog, "bark_happy_1", "playingDog после playDog");
      A.playDog("no_such_dog");
      eq(A.getState().playingDog, "bark_happy_1", "неизвестный ключ собаки не ломает состояние");

      var sfx = ["correct", "soft", "coin", "buy", "prize", "unknown"];
      for (var s = 0; s < sfx.length; s++) {
        var ok = A.playSfx(sfx[s]);
        eq(typeof ok, "boolean", "playSfx(" + sfx[s] + ") результат");
      }

      A.speak("correct_1");
      eq(A.getState().playingVoice, "correct_1", "speak(key) — алиас playVoice");
      var byText = A.speak(F.Content.lines[3].text);
      assert(byText && typeof byText.then === "function", "speak(text) Promise");
      eq(A.getState().playingVoice, "correct_1", "speak по тексту находит тот же ключ");
      A.speak("такой фразы нет в игре");
      A.speak(null);

      A.stopVoice();
      eq(A.getState().playingVoice, null, "stopVoice очищает playingVoice");
      A.stopVoice();
      A.stopDog();
      eq(A.getState().playingDog, null, "stopDog очищает playingDog");
      A.stopAll();

      A.mute(true);
      eq(A.getState().enabled, false, "mute(true) выключает звук");
      var cnt = log.length;
      A.playVoice("greeting_first");
      A.playDog("bark_happy_1");
      eq(A.playSfx("correct"), false, "playSfx при mute");
      eq(log.length, cnt, "при mute ничего не проигрывается");
      A.mute(false);
      eq(A.getState().enabled, true, "mute(false) включает звук");

      A.setVoice(false);
      A.playVoice("greeting_first");
      A.playDog("yap_1");
      eq(A.getState().playingDog, "yap_1", "setVoice(false) не блокирует собаку");
      eq(A.getState().playingVoice, null, "setVoice(false) блокирует голос");
      A.setVoice(true);
      A.setSound(false);
      A.playVoice("greeting_first");
      eq(A.getState().playingVoice, "greeting_first", "setSound(false) не блокирует голос");
      A.playDog("yap_2");
      eq(A.getState().playingDog, null, "при sound=false собака остановлена и не запускается");
      eq(A.playSfx("correct"), false, "playSfx при sound=false");
      A.setSound(true);

      eq(typeof A.getState().voiceClips, "number", "getState.voiceClips");
      assert(A.getState().voiceClips >= 25, "getState.voiceClips");
      assert(A.getState().dogClips >= 15, "getState.dogClips");
      assert(A.hasVoice("greeting_first") === true, "hasVoice известный");
      assert(A.hasVoice("nope") === false, "hasVoice неизвестный");
      assert(A.hasDog("bark_happy_1") === true, "hasDog известный");
    } finally {
      audioReset();
    }
  });

  reg("M4-B F.Audio: голос не зовёт синтез речи браузера (подмена-шпион)", function () {
    var A = F.Audio;
    var w = window;
    var desc = null;
    var spy = {
      speak: function () { throw new Error("вызван синтез речи браузера"); },
      cancel: function () { throw new Error("вызван синтез речи браузера"); },
      getVoices: function () { throw new Error("вызван синтез речи браузера"); }
    };
    try {
      desc = Object.getOwnPropertyDescriptor(w, "speech" + "Synthesis");
    } catch (e) {}
    var replaced = false;
    try {
      if (!desc || desc.configurable) {
        try {
          Object.defineProperty(w, "speech" + "Synthesis", { value: spy, configurable: true });
          replaced = true;
        } catch (e1) {}
      }
    } catch (e2) {}
    var log = [];
    var FakeAudio = makeFakeAudio(log);
    try {
      audioReset();
      A.init({ audioFactory: function () { return new FakeAudio(); }, getSettings: function () { return { sound: true, voice: true }; } });
      A.playVoice("greeting_first");
      A.speak("correct_1");
      A.speak("Молодец!");
      A.playDog("bark_happy_1");
      A.playSfx("coin");
      A.unlock();
    } finally {
      audioReset();
      if (replaced) {
        try {
          if (desc) Object.defineProperty(w, "speech" + "Synthesis", desc);
          else delete w["speech" + "Synthesis"];
        } catch (e3) {}
      }
    }
  });

  reg("M4-B F.Audio: уважает settings.sound/voice из состояния игры", function () {
    var A = F.Audio;
    var log = [];
    var FakeAudio = makeFakeAudio(log);
    var settings = { sound: true, voice: true };
    try {
      audioReset();
      A.init({ audioFactory: function () { return new FakeAudio(); }, getSettings: function () { return settings; } });
      settings.voice = false;
      A.playVoice("greeting_first");
      eq(A.getState().playingVoice, null, "settings.voice=false блокирует голос");
      A.playDog("yap_1");
      eq(A.getState().playingDog, "yap_1", "settings.voice=false не блокирует собаку");
      settings.voice = true;
      settings.sound = false;
      A.playVoice("greeting_first");
      eq(A.getState().playingVoice, "greeting_first", "settings.sound=false не блокирует голос");
      A.stopDog();
      A.playDog("yap_2");
      eq(A.getState().playingDog, null, "settings.sound=false блокирует собаку");
      eq(A.playSfx("correct"), false, "settings.sound=false блокирует сигналы");
      settings.sound = true;
      A.playSfx("correct");
    } finally {
      audioReset();
    }
  });

  reg("M4-B F.Audio: враждебное окружение (Audio/AudioContext бросают, данных нет) — без исключений", function () {
    var A = F.Audio;
    var w = window;
    var savedVoice = w.FERMA_VOICE;
    var savedDog = w.FERMA_DOG;
    var savedAudio = w.Audio;
    var savedAC = w.AudioContext;
    var savedWAC = w.webkitAudioContext;
    try {
      audioReset();
      A.init({
        audioFactory: function () { throw new Error("boom-audio"); },
        contextFactory: function () { throw new Error("boom-ctx"); }
      });
      A.unlock();
      A.playVoice("greeting_first");
      A.playVoice("unknown");
      A.speak("correct_1");
      A.playDog("bark_happy_1");
      A.playDog("unknown");
      A.playSfx("correct");
      A.playSfx("prize");
      A.playSfx("nope");
      A.stopVoice();
      A.stopDog();
      A.stopAll();
      A.mute(true);
      A.playVoice("greeting_first");
      A.mute(false);
      A.getState();

      // данных нет вовсе
      try { w.FERMA_VOICE = undefined; w.FERMA_DOG = undefined; } catch (e0) {}
      A.init({ audioFactory: null, contextFactory: null });
      try { w.Audio = undefined; w.AudioContext = undefined; w.webkitAudioContext = undefined; } catch (e1) {}
      A.playVoice("greeting_first");
      A.playDog("bark_happy_1");
      A.speak("hello");
      A.playSfx("soft");
      A.unlock();
      A.stopVoice();
      A.getState();

      // Audio-конструктор бросает через стандартную фабрику
      try {
        w.Audio = function () { throw new Error("Audio boom"); };
        w.AudioContext = function () { throw new Error("AC boom"); };
      } catch (e2) {}
      A.playVoice("greeting_first");
      A.playDog("bark_happy_1");
      A.playSfx("buy");
      A.unlock();
    } finally {
      try { w.FERMA_VOICE = savedVoice; w.FERMA_DOG = savedDog; } catch (e3) {}
      try { w.Audio = savedAudio; w.AudioContext = savedAC; w.webkitAudioContext = savedWAC; } catch (e4) {}
      audioReset();
    }
  });
})();
