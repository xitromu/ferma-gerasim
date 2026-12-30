(function (F) {
  "use strict";

  var CONJUNCTIONS = {
    "и": 1, "а": 1, "но": 1, "да": 1, "или": 1, "либо": 1,
    "что": 1, "чтобы": 1, "если": 1, "то": 1, "же": 1, "ведь": 1,
    "зато": 1, "причём": 1, "причем": 1, "также": 1
  };

  function hashStr(s) {
    s = String(s == null ? "" : s);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function rng(seed) {
    var a;
    if (typeof seed === "number" && isFinite(seed)) {
      a = seed >>> 0;
    } else if (typeof seed === "string") {
      a = hashStr(seed);
    } else {
      a = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    }
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rnd) {
    var copy = Array.isArray(arr) ? arr.slice() : [];
    var r = typeof rnd === "function" ? rnd : Math.random;
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function pick(arr, rnd) {
    if (!Array.isArray(arr) || arr.length === 0) return undefined;
    var r = typeof rnd === "function" ? rnd : Math.random;
    var idx = Math.floor(r() * arr.length);
    if (idx >= arr.length) idx = arr.length - 1;
    if (idx < 0) idx = 0;
    return arr[idx];
  }

  function clamp(n, a, b) {
    n = Number(n);
    if (!isFinite(n)) return a;
    if (n < a) return a;
    if (n > b) return b;
    return n;
  }

  function deepClone(o) {
    if (o === null || typeof o !== "object") return o;
    if (o instanceof Date) return new Date(o.getTime());
    if (Array.isArray(o)) {
      var arr = new Array(o.length);
      for (var i = 0; i < o.length; i++) arr[i] = deepClone(o[i]);
      return arr;
    }
    var res = {};
    for (var k in o) {
      if (Object.prototype.hasOwnProperty.call(o, k)) res[k] = deepClone(o[k]);
    }
    return res;
  }

  var uidCounter = 0;
  function uid(prefix) {
    uidCounter++;
    var p = prefix == null ? "" : String(prefix);
    var r = Math.floor(Math.random() * 0xffffffff).toString(36);
    return p + Date.now().toString(36) + "_" + uidCounter.toString(36) + "_" + r;
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toDate(now) {
    if (now == null) return new Date();
    if (now instanceof Date) return isNaN(now.getTime()) ? new Date() : now;
    if (typeof now === "number" && isFinite(now)) return new Date(now);
    if (typeof now === "string") {
      var d = new Date(now);
      return isNaN(d.getTime()) ? new Date() : d;
    }
    return new Date();
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function localDate(now) {
    var d = toDate(now);
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function wordCount(s) {
    var str = String(s == null ? "" : s);
    var tokens = str.match(/[0-9]+|[A-Za-zА-Яа-яЁё]+/g) || [];
    var count = 0;
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (/^[0-9]+$/.test(t)) {
        count++;
        continue;
      }
      if (CONJUNCTIONS[t.toLowerCase()]) continue;
      count++;
    }
    return count;
  }

  F.Util = {
    rng: rng,
    hashStr: hashStr,
    shuffle: shuffle,
    pick: pick,
    clamp: clamp,
    deepClone: deepClone,
    uid: uid,
    escapeHtml: escapeHtml,
    localDate: localDate,
    wordCount: wordCount
  };
})(window.Ferma = window.Ferma || {});
