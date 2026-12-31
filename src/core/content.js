(function (F) {
  "use strict";

  var C = F.Content = F.Content || {};

  var FALLBACK_SECTIONS = [
    {
      id: "n1", letter: "а", title: "Порядковый счёт до 20",
      subtitle: "Прямой и обратный счёт, соседи, пропуски, шаг ±1",
      prize: { id: "prize_veterok", name: "Петушок-флюгер «Ветерок»", zone: "coop" },
      opensZones: ["coop", "field"], levelsCount: 25, available: true
    },
    {
      id: "n2", letter: "б", title: "Устный счёт до 10",
      subtitle: "Сложение и вычитание до 10, состав числа, дополнение",
      prize: { id: "prize_samovar", name: "Самовар с баранками", zone: "home" },
      opensZones: ["pond"], levelsCount: 25, available: true
    },
    {
      id: "n3", letter: "в", title: "Порядковый счёт до 40",
      subtitle: "Счёт до 40, десятки, пропуски, соседи, шаг ±10",
      prize: { id: "prize_skvorechnik", name: "Скворечник-теремок", zone: "field" },
      opensZones: ["ambarn", "cowshed"], levelsCount: 25, available: true
    },
    {
      id: "b", letter: "г", title: "Устный счёт до 20",
      subtitle: "Состав числа, десяток и единицы, переход через 10",
      prize: { id: "prize_svetlyachok", name: "Лодочка-фонарщик «Светлячок»", zone: "pond" },
      opensZones: ["tractor"], levelsCount: 25, available: true
    },
    {
      id: "a", letter: "д", title: "Порядковый счёт до 100 и обратно",
      subtitle: "Прямой и обратный порядок, пропуски, соседи, десятки",
      prize: { id: "prize_podkova", name: "Золотая подкова «Умница»", zone: "stable" },
      opensZones: ["stable", "doghouse"], levelsCount: 25, available: true
    },
    {
      id: "c", letter: "е", title: "Умножение — базовые упражнения",
      subtitle: "Равные группы, массивы, ×2/×5/×10",
      prize: { id: "prize_garmon", name: "Гармонь-трёхрядка", zone: "home" },
      opensZones: ["garden"], levelsCount: 25, available: true
    },
    {
      id: "d", letter: "ж", title: "Таблица умножения",
      subtitle: "Столбики, факты, сравнения, таблица Пифагора",
      prize: { id: "prize_yablonya", name: "Яблоня-сотня", zone: "garden" },
      opensZones: ["apiary"], levelsCount: 25, available: true
    },
    {
      id: "e", letter: "з", title: "Устный счёт до 100",
      subtitle: "Десятки и единицы, ±10, переход через десяток, задачи",
      prize: { id: "prize_shar", name: "Воздушный шар «Герасим и Пират»", zone: "home" },
      opensZones: [], levelsCount: 25, available: true
    },
    {
      id: "f", letter: "и", title: "Случайные примерчики",
      subtitle: "Примеры только из открытых разделов — всегда доступно",
      prize: { id: "prize_pryanik", name: "Пряничный домик", zone: "home" },
      opensZones: [], levelsCount: 25, available: true, alwaysAvailable: true
    }
  ];

  if (!(Array.isArray(C.sections) && C.sections.length)) {
    var customSections = null;
    Object.defineProperty(C, "sections", {
      configurable: true,
      enumerable: true,
      get: function () { return customSections || FALLBACK_SECTIONS; },
      set: function (value) {
        if (Array.isArray(value) && value.length) customSections = value;
      }
    });
  }

  function getSections() {
    return Array.isArray(C.sections) ? C.sections : [];
  }

  if (typeof C.getSection !== "function") {
    C.getSection = function (id) {
      var list = getSections();
      for (var i = 0; i < list.length; i++) {
        if (list[i] && list[i].id === id) return list[i];
      }
      return null;
    };
  }

  function ensureRegistry() {
    if (!C._exercisesBySection || typeof C._exercisesBySection !== "object" || Array.isArray(C._exercisesBySection)) {
      C._exercisesBySection = {};
    }
    if (!C._exercisesById || typeof C._exercisesById !== "object" || Array.isArray(C._exercisesById)) {
      C._exercisesById = {};
    }
    return C._exercisesBySection;
  }

  C.registerExercises = function (sectionId, list) {
    if (Array.isArray(sectionId)) {
      list = sectionId;
      sectionId = null;
    }
    if (!Array.isArray(list)) return 0;
    var bySection = ensureRegistry();
    var added = 0;
    for (var i = 0; i < list.length; i++) {
      var ex = list[i];
      if (!ex || typeof ex !== "object" || typeof ex.id !== "string" || !ex.id) continue;
      if (C._exercisesById[ex.id]) continue;
      var sec = (typeof ex.section === "string" && ex.section) ? ex.section
        : (typeof sectionId === "string" && sectionId ? sectionId : ex.id.split("-")[0]);
      ex.section = sec;
      C._exercisesById[ex.id] = ex;
      if (!Array.isArray(bySection[sec])) bySection[sec] = [];
      bySection[sec].push(ex);
      added++;
    }
    return added;
  };

  C.getExercise = function (id) {
    if (typeof id !== "string" || !id) return null;
    ensureRegistry();
    if (C._exercisesById[id]) return C._exercisesById[id];
    if (C.abById && typeof C.abById === "object" && C.abById[id]) return C.abById[id];
    if (Array.isArray(C.abExercises)) {
      for (var i = 0; i < C.abExercises.length; i++) {
        if (C.abExercises[i] && C.abExercises[i].id === id) return C.abExercises[i];
      }
    }
    return null;
  };

  C.getExercisesBySection = function (sectionId) {
    var result = [];
    var seen = {};
    var bySection = ensureRegistry();
    var own = Array.isArray(bySection[sectionId]) ? bySection[sectionId] : [];
    var i;
    for (i = 0; i < own.length; i++) {
      if (own[i] && typeof own[i].id === "string" && !seen[own[i].id]) {
        seen[own[i].id] = true;
        result.push(own[i]);
      }
    }
    if (Array.isArray(C.abExercises)) {
      for (i = 0; i < C.abExercises.length; i++) {
        var ex = C.abExercises[i];
        if (!ex || typeof ex.id !== "string" || seen[ex.id]) continue;
        if (ex.section === sectionId) {
          seen[ex.id] = true;
          result.push(ex);
        }
      }
    }
    return result;
  };

  function findCatalogItem(id) {
    if (typeof id !== "string" || !id) return null;
    if (C.catalogById && typeof C.catalogById === "object" && C.catalogById[id]) return C.catalogById[id];
    var cat = C.catalog;
    if (Array.isArray(cat)) {
      for (var i = 0; i < cat.length; i++) {
        if (cat[i] && cat[i].id === id) return cat[i];
      }
      return null;
    }
    if (cat && typeof cat === "object") {
      if (Array.isArray(cat.items)) {
        for (var j = 0; j < cat.items.length; j++) {
          if (cat.items[j] && cat.items[j].id === id) return cat.items[j];
        }
        return null;
      }
      if (cat[id] && typeof cat[id] === "object") return cat[id];
    }
    return null;
  }

  if (typeof C.getCatalogById !== "function") {
    C.getCatalogById = function (id) {
      var found = findCatalogItem(id);
      return found || {};
    };
  }

  if (typeof C.getCatalogList !== "function") {
    C.getCatalogList = function () {
      if (C.catalogById && typeof C.catalogById === "object") {
        var out = [];
        for (var k in C.catalogById) {
          if (Object.prototype.hasOwnProperty.call(C.catalogById, k)) out.push(C.catalogById[k]);
        }
        if (out.length) return out;
      }
      var cat = C.catalog;
      if (Array.isArray(cat)) return cat.slice();
      if (cat && typeof cat === "object") {
        if (Array.isArray(cat.items)) return cat.items.slice();
        var list = [];
        for (var id in cat) {
          if (Object.prototype.hasOwnProperty.call(cat, id)) list.push(cat[id]);
        }
        return list;
      }
      return [];
    };
  }
})(window.Ferma = window.Ferma || {});
