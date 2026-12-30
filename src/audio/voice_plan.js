/* F.VoicePlan — речевой планировщик «Фермы Герасима» (M7-VOICE).
 * Превращает текст задания/подсказки в план озвучки: числительные словами с падежами,
 * знаки (×, −, +, =, ?, →, <, >) — словами, предложные падежи — по правилам,
 * текстовые куски — по банку фрагментов (ключи манифеста FERMA_VOICE).
 * Ничего не бросает: при отсутствии клипа токен получает key=null и пропускается при игре.
 */
(function (w) {
  "use strict";

  var F = w.Ferma = w.Ferma || {};

  var VERSION = "m7-voice-1";
  var ORDINALS = ["nom", "gen", "dat", "ins"]; // порядок падежей в таблицах
  var MARK_OPEN = "\uE000";
  var MARK_CLOSE = "\uE001";
  var MARK_BASE = 0xE100;

  // 0 nom, 1 gen, 2 dat, 3 ins
  var BASE = {
    0: ["ноль", "нуля", "нулю", "нулём"],
    1: ["один", "одного", "одному", "одним"],
    2: ["два", "двух", "двум", "двумя"],
    3: ["три", "трёх", "трём", "тремя"],
    4: ["четыре", "четырёх", "четырём", "четырьмя"],
    5: ["пять", "пяти", "пяти", "пятью"],
    6: ["шесть", "шести", "шести", "шестью"],
    7: ["семь", "семи", "семи", "семью"],
    8: ["восемь", "восьми", "восьми", "восемью"],
    9: ["девять", "девяти", "девяти", "девятью"],
    10: ["десять", "десяти", "десяти", "десятью"],
    11: ["одиннадцать", "одиннадцати", "одиннадцати", "одиннадцатью"],
    12: ["двенадцать", "двенадцати", "двенадцати", "двенадцатью"],
    13: ["тринадцать", "тринадцати", "тринадцати", "тринадцатью"],
    14: ["четырнадцать", "четырнадцати", "четырнадцати", "четырнадцатью"],
    15: ["пятнадцать", "пятнадцати", "пятнадцати", "пятнадцатью"],
    16: ["шестнадцать", "шестнадцати", "шестнадцати", "шестнадцатью"],
    17: ["семнадцать", "семнадцати", "семнадцати", "семнадцатью"],
    18: ["восемнадцать", "восемнадцати", "восемнадцати", "восемнадцатью"],
    19: ["девятнадцать", "девятнадцати", "девятнадцати", "девятнадцатью"],
    20: ["двадцать", "двадцати", "двадцати", "двадцатью"],
    30: ["тридцать", "тридцати", "тридцати", "тридцатью"],
    40: ["сорок", "сорока", "сорока", "сорока"],
    50: ["пятьдесят", "пятидесяти", "пятидесяти", "пятьюдесятью"],
    60: ["шестьдесят", "шестидесяти", "шестидесяти", "шестьюдесятью"],
    70: ["семьдесят", "семидесяти", "семидесяти", "семьюдесятью"],
    80: ["восемьдесят", "восьмидесяти", "восьмидесяти", "восемьюдесятью"],
    90: ["девяносто", "девяноста", "девяноста", "девяноста"],
    100: ["сто", "ста", "ста", "ста"]
  };

  function caseIndex(c) {
    for (var i = 0; i < ORDINALS.length; i++) if (ORDINALS[i] === c) return i;
    return 0;
  }

  function femWord(n) {
    if (n === 1) return "одна";
    if (n === 2) return "две";
    if (n > 20 && n < 100 && n % 10 === 1) return BASE[Math.floor(n / 10) * 10][0] + " одна";
    if (n > 20 && n < 100 && n % 10 === 2) return BASE[Math.floor(n / 10) * 10][0] + " две";
    return null;
  }

  function neutWord(n) {
    if (n === 1) return "одно";
    if (n > 20 && n < 100 && n % 10 === 1) return BASE[Math.floor(n / 10) * 10][0] + " одно";
    return null;
  }

  function numberWords(n, c) {
    n = Math.floor(Number(n));
    if (!isFinite(n) || n < 0 || n > 100) return "";
    c = c || "nom";
    if (c === "fem") {
      var fw = femWord(n);
      if (fw) return fw;
      c = "nom";
    } else if (c === "neut") {
      var nw = neutWord(n);
      if (nw) return nw;
      c = "nom";
    }
    var ci = caseIndex(c);
    if (n <= 20) return BASE[n][ci];
    if (n === 100) return BASE[100][ci];
    if (n % 10 === 0) return BASE[n][ci];
    var tens = Math.floor(n / 10) * 10;
    return BASE[tens][ci] + " " + BASE[n % 10][ci];
  }

  function pluralRu(n, one, few, many) {
    var n10 = Math.abs(n) % 10;
    var n100 = Math.abs(n) % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
    return many;
  }

  function mk(n, c) {
    n = Math.floor(Number(n));
    if (!isFinite(n) || n < 0 || n > 100) return String(n);
    return MARK_OPEN + String.fromCharCode(MARK_BASE + n) + (c || "nom") + MARK_CLOSE;
  }

  function prepCase(word, c, flags) {
    var re = new RegExp("(^|[^А-Яа-яЁё])(" + word + ")\\s+(\\d+)", flags || "gi");
    return {
      re: re,
      fn: function (m, pre, w, d) {
        return pre + w + " " + mk(+d, c);
      }
    };
  }

  var RULES = [
    // латинское «n» в подсказках умножения
    { re: /одного\s+n\b/gi, fn: function () { return "одного числа"; } },
    { re: /(^|[^A-Za-zА-Яа-яЁё])n(?![A-Za-zА-Яа-яЁё])/g, fn: function (m, pre) { return pre + "число"; } },

    // согласование яблок / груш / фруктов (частые формулировки задач)
    { re: /(\d+)\s+яблок(?![А-Яа-яЁё])/g, fn: function (m, d) {
      var n = +d;
      if (n % 10 === 1 && n % 100 !== 11) return mk(n, "neut") + " яблоко";
      if (n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14)) return mk(n, "nom") + " яблока";
      return mk(n, "nom") + " яблок";
    } },
    { re: /(\d+)\s+груш(?![А-Яа-яЁё])/g, fn: function (m, d) {
      var n = +d;
      if (n % 10 === 1 && n % 100 !== 11) return mk(n, "fem") + " груша";
      if (n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14)) {
        return mk(n, n % 10 === 2 ? "fem" : "nom") + " груши";
      }
      return mk(n, "nom") + " груш";
    } },
    { re: /(\d+)\s+фруктов(?![А-Яа-яЁё])/g, fn: function (m, d) {
      var n = +d;
      if (n % 10 === 1 && n % 100 !== 11) return mk(n, "nom") + " фрукт";
      if (n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14)) return mk(n, "nom") + " фрукта";
      return mk(n, "nom") + " фруктов";
    } },
    { re: /(\d+)\s+десятк(?:а|ов)?(?![А-Яа-яЁё])/g, fn: function (m, d) {
      var n = +d;
      if (n % 10 === 1 && n % 100 !== 11) return mk(n, "nom") + " десяток";
      if (n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14)) return mk(n, "nom") + " десятка";
      return mk(n, "nom") + " десятков";
    } },
    { re: /(\d+)\s+единиц(?:а|ы)?(?![А-Яа-яЁё])/g, fn: function (m, d) {
      var n = +d;
      if (n % 10 === 1 && n % 100 !== 11) return mk(n, "fem") + " единица";
      if (n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14)) {
        return mk(n, n % 10 === 2 ? "fem" : "nom") + " единицы";
      }
      return mk(n, "nom") + " единиц";
    } },
    { re: /(\d+)\s+клетк(?:а|и|ок)?(?![А-Яа-яЁё])/g, fn: function (m, d) {
      var n = +d;
      if (n % 10 === 1 && n % 100 !== 11) return mk(n, "fem") + " клетка";
      if (n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14)) {
        return mk(n, n % 10 === 2 ? "fem" : "nom") + " клетки";
      }
      return mk(n, "nom") + " клеток";
    } },
    { re: /(\d+)\s+ряд(?:а|ов)?(?![А-Яа-яЁё])/g, fn: function (m, d) {
      var n = +d;
      if (n % 10 === 1 && n % 100 !== 11) return mk(n, "nom") + " ряд";
      if (n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14)) return mk(n, "nom") + " ряда";
      return mk(n, "nom") + " рядов";
    } },
    { re: /(\d+)\s+столбик(?:а|ов)?(?![А-Яа-яЁё])/g, fn: function (m, d) {
      var n = +d;
      if (n % 10 === 1 && n % 100 !== 11) return mk(n, "nom") + " столбик";
      if (n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14)) return mk(n, "nom") + " столбика";
      return mk(n, "nom") + " столбиков";
    } },
    { re: /(\d+)\s+раз(?:а)?(?![А-Яа-яЁё])/g, fn: function (m, d) {
      return mk(+d, "nom") + " " + pluralRu(+d, "раз", "раза", "раз");
    } },

    // «В числе 21 1 единица» (если ещё осталось)
    { re: /В числе (\d+) 1 (единица|десяток)/g, fn: function (m, a, unit) {
      return "В числе " + mk(+a, "gen") + (unit === "единица" ? " одна единица" : " один десяток");
    } },

    // «В 2 корзины положили…»
    { re: /(^|[^А-Яа-яЁё])([Вв])\s+(\d+)\s+корзин[аы]?(?=\s+положили)/g, fn: function (m, pre, w, d) {
      var n = +d;
      var word = n === 1 ? "одну" : (n === 2 ? mk(2, "fem") : mk(n, "nom"));
      var noun = n % 10 === 1 && n % 100 !== 11 ? "корзину"
        : (n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? "корзины" : "корзин");
      return pre + w + " " + word + " " + noun;
    } },

    // предложный падеж после «в … мешках/корзинах/столбцах/…» и «на … грядках»
    { re: /(^|[^А-Яа-яЁё])([Вв])\s+(\d+)\s+(мешках|корзинах|столбцах|секциях|рядах|группах)/g, fn: function (m, pre, w, d, noun) {
      return pre + w + " " + mk(+d, "gen") + " " + noun;
    } },
    { re: /(^|[^А-Яа-яЁё])([Нн]а)\s+(\d+)\s+(грядках|грядке|полках|тарелках)/g, fn: function (m, pre, w, d, noun) {
      return pre + w + " " + mk(+d, "gen") + " " + noun;
    } },

    // «Пчёлка сидит на 2.»
    { re: /сидит на (\d+)(?=[.!?])/gi, fn: function (m, d) {
      return "сидит на числе " + mk(+d, "nom");
    } },

    // «Какое число на 1 шага позже 62?»
    { re: /на (\d+)\s+шаг[а-яё]*\s+(позже|раньше)\s+(\d+)/gi, fn: function (m, d, word, to) {
      var n = +d;
      return "на " + mk(n, "nom") + " " + pluralRu(n, "шаг", "шага", "шагов") + " " + word + " " + mk(+to, "gen");
    } },

    // «слагаемых 4», «повтор 3», «Умножаем 10 × 6», «остаются 1»
    { re: /слагаемых\s+(\d+)/gi, fn: function (m, d) {
      return "слагаемых по " + mk(+d, "nom");
    } },
    { re: /повтор\s+(\d+)/gi, fn: function (m, d) {
      return "повторение числа " + mk(+d, "nom");
    } },
    { re: /остаются\s+1(?=[.!])/gi, fn: function () { return "остаются прежними"; } },
    { re: /Умножаем\s+(\d+)\s*×\s*(\d+)/gi, fn: function (m, a, b) {
      return "Умножаем " + mk(+a, "nom") + " на " + mk(+b, "nom");
    } },

    // сравнения «18 меньше 20», «16 больше 15»
    { re: /(\d+)\s+меньше\s+(\d+)/gi, fn: function (m, a, b) {
      return mk(+a, "nom") + " меньше " + mk(+b, "gen");
    } },
    { re: /(\d+)\s+больше\s+(\d+)/gi, fn: function (m, a, b) {
      return mk(+a, "nom") + " больше " + mk(+b, "gen");
    } },

    // «знак =», «часть = целое», «Оба равны 10»
    { re: /знак\s*=/gi, fn: function (m) {
      return (m.charAt(0) === "З" ? "Знак" : "знак") + " равенства";
    } },
    { re: /часть\s*=\s*целое/gi, fn: function (m) {
      return (m.charAt(0) === "Ч" ? "Часть" : "часть") + " равна целому";
    } },
    { re: /равны\s+(\d+)/gi, fn: function (m, d) {
      return "равны " + mk(+d, "dat");
    } },

    // уравнения: «= ?», «= 5 дес.», «= 5»
    { re: /=\s*\?/g, fn: function () { return ". Сколько получится?"; } },
    { re: /=\s*(\d+)\s*дес\./g, fn: function (m, d) {
      var n = +d;
      return " равно " + mk(n, "dat") + " " + (n % 10 === 1 && n % 100 !== 11 ? "десятку" : "десяткам");
    } },
    { re: /=\s*(\d+)\s*ед\./g, fn: function (m, d) {
      var n = +d;
      return " равно " + mk(n, "dat") + " " + (n % 10 === 1 && n % 100 !== 11 ? "единице" : "единицам");
    } },
    { re: /=\s*(\d+)/g, fn: function (m, d) {
      return " равно " + mk(+d, "dat") + " ";
    } },

    // сокращения «дес.», «ед.»
    { re: /(\d+)\s*дес\./g, fn: function (m, d) {
      var n = +d;
      if (n === 1) return mk(1, "nom") + " десяток";
      return mk(n, "nom") + " " + pluralRu(n, "десяток", "десятка", "десятков");
    } },
    { re: /(\d+)\s*ед\./g, fn: function (m, d) {
      var n = +d;
      if (n === 1) return "одна единица";
      return mk(n, "nom") + " " + pluralRu(n, "единица", "единицы", "единиц");
    } },

    // предложные падежи
    prepCase("не\\s+хватает", "gen"),
    prepCase("числ[еа]", "gen"),
    prepCase("от", "gen"),
    prepCase("к", "dat"),
    prepCase("до", "gen"),
    prepCase("после", "gen"),
    prepCase("перед", "ins"),
    prepCase("за", "ins"),
    prepCase("из", "gen"),
    prepCase("с", "gen"),
    prepCase("у", "gen"),
    prepCase("равно", "dat"),

    // «2 группы», «2 утки», «72 утки», «21 утка» — женский род перед существительным
    { re: /(^|[^А-Яа-яЁё\d])(\d+)\s+([А-Яа-яЁё]+)/g, fn: function (m, pre, d, word) {
      var n = +d;
      var lw = word.toLowerCase();
      if (lw === "и" || lw === "или" || lw === "ли" || lw === "они" || lw === "дес" || lw === "ед") return m;
      if (/ли$/.test(lw) && lw !== "детали") return m;
      if (n === 2 || (n > 20 && n < 100 && n % 10 === 2 && n % 100 !== 12)) {
        if (/[ыи]$/.test(lw)) return pre + mk(n, "fem") + " " + word;
        return m;
      }
      if (n === 1 || (n > 20 && n < 100 && n % 10 === 1 && n % 100 !== 11)) {
        var femSing = /[ая]$/.test(lw) || /^(лошадь|деталь|морковь|постель|медаль|площадь|тетрадь|дверь|мышь|ночь|дочь|печь|речь|вещь|помощь|тень|степь|цепь|ель|пыль|соль|роль|боль)$/.test(lw);
        if (!femSing) return m;
        if (/(шага|дня|часа|года|раза|ряда|класса|месяца|десятка|яблока|утёнка|цыплёнка|котёнка|щенка)$/.test(lw)) return m;
        return pre + mk(n, "fem") + " " + word;
      }
      return m;
    } },

    // знак-пропуск «?»
    { re: /(^|[\s,:(])\?(?=$|[\s,.)])/g, fn: function (m, pre) { return pre + "неизвестное число"; } },

    // символы действий
    { re: /→/g, fn: function () { return ", получится "; } },
    { re: /×/g, fn: function () { return " умножить на "; } },
    { re: /−/g, fn: function () { return " минус "; } },
    { re: /\+/g, fn: function () { return " плюс "; } },
    { re: /</g, fn: function () { return " меньше "; } },
    { re: />/g, fn: function () { return " больше "; } },

    // оставшиеся числа — именительный падеж
    { re: /(\d+)/g, fn: function (m, d) {
      var n = +d;
      if (n >= 0 && n <= 100) return mk(n, "nom");
      return m;
    } }
  ];

  function normalize(text) {
    var s = String(text == null ? "" : text);
    s = s.replace(/\u00a0/g, " ");
    for (var i = 0; i < RULES.length; i++) {
      s = s.replace(RULES[i].re, RULES[i].fn);
    }
    s = s.replace(/[ \t]+/g, " ");
    s = s.replace(/\s+([,.:;!?…])/g, "$1");
    s = s.replace(/\.{2,}/g, ".");
    s = s.replace(/\s+—\s+/g, " — ");
    return s.trim();
  }

  function pushText(out, t) {
    t = String(t).replace(/\s+/g, " ").trim();
    if (t) out.push({ kind: "text", text: t });
  }

  function pieces(text) {
    var raw = normalize(text);
    var out = [];
    var re = /\uE000([\uE100-\uE164])([a-z]+)\uE001/g;
    var last = 0;
    var m;
    while ((m = re.exec(raw))) {
      if (m.index > last) pushText(out, raw.slice(last, m.index));
      var n = m[1].charCodeAt(0) - MARK_BASE;
      var c = m[2];
      out.push({ kind: "num", n: n, "case": c, text: numberWords(n, c) });
      last = re.lastIndex;
    }
    if (last < raw.length) pushText(out, raw.slice(last));
    return out;
  }

  function joinSpoken(ps) {
    var s = "";
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      var word = p.kind === "num" ? numberWords(p.n, p["case"]) : p.text;
      if (!word) continue;
      if (!s) s = word;
      else if (/^[,.:;!?…)]/.test(word)) s += word;
      else if (/[(\[]$/.test(s)) s += word;
      else s += " " + word;
    }
    return s.replace(/\s+/g, " ").trim();
  }

  function spoken(text) {
    return joinSpoken(pieces(text));
  }

  // ---------- индекс манифеста ----------

  var cache = { manifest: null, numIndex: null, textIndex: null, dict: null, byFirst: null };
  var MAX_LEN = 0;

  var PUNCT_RE = /^[,.:;!?…—\-–()]+$/;

  function buildIndex(data) {
    var man = data && data.manifest && typeof data.manifest === "object" ? data.manifest : null;
    if (!man) return null;
    if (cache.manifest === man && cache.numIndex) return cache;
    var numIndex = {};
    var textIndex = {};
    var chunks = [];
    var clips = data.clips && typeof data.clips === "object" ? data.clips : {};
    for (var k in man) {
      if (!Object.prototype.hasOwnProperty.call(man, k)) continue;
      var e = man[k];
      if (!e || !Object.prototype.hasOwnProperty.call(clips, k)) continue;
      if (e.kind === "num" && typeof e.n === "number" && e["case"]) {
        if (!Object.prototype.hasOwnProperty.call(numIndex, e.n + "_" + e["case"])) {
          numIndex[e.n + "_" + e["case"]] = k;
        }
      }
      if (typeof e.text === "string" && e.text && !Object.prototype.hasOwnProperty.call(textIndex, e.text)) {
        textIndex[e.text] = k;
      }
      if (e.kind === "chunk" && typeof e.text === "string" && e.text && !PUNCT_RE.test(e.text)) {
        chunks.push(e.text);
      }
    }
    chunks.sort(function (a, b) { return b.length - a.length; });
    var byFirst = {};
    MAX_LEN = 0;
    for (var i = 0; i < chunks.length; i++) {
      var t = chunks[i];
      var ch = t.charAt(0);
      if (!byFirst[ch]) byFirst[ch] = [];
      byFirst[ch].push(t);
      if (t.length > MAX_LEN) MAX_LEN = t.length;
    }
    cache.manifest = man;
    cache.numIndex = numIndex;
    cache.textIndex = textIndex;
    cache.dict = chunks;
    cache.byFirst = byFirst;
    return cache;
  }

  function segmentChunk(text, idx) {
    var out = [];
    if (idx && Object.prototype.hasOwnProperty.call(idx.textIndex, text)) {
      out.push({ kind: "chunk", text: text, key: idx.textIndex[text] });
      return out;
    }
    var pos = 0;
    var len = text.length;
    var firstMap = idx ? idx.byFirst : null;
    while (pos < len) {
      while (pos < len && /\s/.test(text.charAt(pos))) pos++;
      if (pos >= len) break;
      var cands = firstMap ? (firstMap[text.charAt(pos)] || null) : null;
      var found = null;
      if (cands) {
        for (var i = 0; i < cands.length; i++) {
          var c = cands[i];
          if (text.substr(pos, c.length) === c) { found = c; break; }
        }
      }
      if (found) {
        out.push({ kind: "chunk", text: found, key: idx.textIndex[found] });
        pos += found.length;
      } else {
        while (pos < len && !/\s/.test(text.charAt(pos))) pos++;
      }
    }
    return out;
  }

  function plan(text, data) {
    var ps = pieces(text);
    var who = data || (typeof w !== "undefined" ? w.FERMA_VOICE : null);
    var idx = who ? buildIndex(who) : null;
    var tokens = [];
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      if (p.kind === "num") {
        var key = null;
        if (idx) {
          var nk = p.n + "_" + p["case"];
          if (Object.prototype.hasOwnProperty.call(idx.numIndex, nk)) key = idx.numIndex[nk];
          else if (Object.prototype.hasOwnProperty.call(idx.textIndex, p.text)) key = idx.textIndex[p.text];
        }
        tokens.push({ kind: "num", n: p.n, "case": p["case"], text: p.text, key: key });
      } else {
        if (!/[А-Яа-яЁёA-Za-z]/.test(p.text)) continue;
        if (/^[,…,.:;!?\-—()]+$/.test(p.text)) continue;
        var segs = segmentChunk(p.text, idx);
        for (var s = 0; s < segs.length; s++) tokens.push(segs[s]);
      }
    }
    var missing = 0;
    var totalLen = 0;
    var matchedLen = 0;
    for (var t = 0; t < tokens.length; t++) {
      var tk = tokens[t];
      var tkLen = String(tk.text || "").replace(/[^А-Яа-яЁёA-Za-z0-9]/g, "").length;
      totalLen += tkLen;
      if (tk.key) matchedLen += tkLen;
      else missing++;
    }
    return {
      source: String(text == null ? "" : text),
      tokens: tokens,
      spoken: joinSpoken(ps),
      missing: missing,
      count: tokens.length,
      coverage: totalLen ? matchedLen / totalLen : 0
    };
  }

  function listNumEntries() {
    var out = [];
    var cases = ["nom", "gen", "dat", "ins"];
    var n, i;
    for (n = 0; n <= 100; n++) {
      for (i = 0; i < cases.length; i++) {
        out.push({ n: n, "case": cases[i], text: numberWords(n, cases[i]) });
      }
    }
    var extrasFem = [1, 2, 21, 22, 31, 32, 41, 42, 51, 52, 61, 62, 71, 72, 81, 82, 91, 92];
    for (i = 0; i < extrasFem.length; i++) {
      out.push({ n: extrasFem[i], "case": "fem", text: femWord(extrasFem[i]) });
    }
    var extrasNeut = [1, 21, 31, 41, 51, 61, 71, 81, 91];
    for (i = 0; i < extrasNeut.length; i++) {
      out.push({ n: extrasNeut[i], "case": "neut", text: neutWord(extrasNeut[i]) });
    }
    return out;
  }

  F.VoicePlan = {
    version: VERSION,
    numberWords: numberWords,
    normalize: normalize,
    pieces: pieces,
    spoken: spoken,
    plan: plan,
    listNumEntries: listNumEntries,
    ORDINALS: ORDINALS
  };
})(window);
