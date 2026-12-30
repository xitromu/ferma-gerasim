(function (F) {
  "use strict";

  var C = F.Content = F.Content || {};

  var SECTIONS = [
    {
      id: "a",
      letter: "а",
      title: "Порядковый счёт до 100 и обратно",
      subtitle: "Прямой и обратный порядок, пропуски, соседи, десятки",
      prize: { id: "prize_veterok", name: "Петушок-флюгер «Ветерок»", zone: "coop" },
      opensZones: ["coop", "field"],
      levelsCount: 25,
      available: true
    },
    {
      id: "b",
      letter: "б",
      title: "Устный счёт до 20",
      subtitle: "Состав числа, десяток и единицы, переход через 10",
      prize: { id: "prize_svetlyachok", name: "Лодочка-фонарщик «Светлячок»", zone: "pond" },
      opensZones: ["pond", "ambarn"],
      levelsCount: 25,
      available: true
    },
    {
      id: "c",
      letter: "в",
      title: "Умножение — базовые упражнения",
      subtitle: "Равные группы, массивы, ×2/×5/×10",
      prize: { id: "prize_garmon", name: "Гармонь-трёхрядка", zone: "home" },
      opensZones: ["cowshed", "tractor"],
      levelsCount: 25,
      available: true
    },
    {
      id: "d",
      letter: "г",
      title: "Таблица умножения",
      subtitle: "Столбики, факты, сравнения, таблица Пифагора",
      prize: { id: "prize_podkova", name: "Золотая подкова «Умница»", zone: "stable" },
      opensZones: ["stable", "doghouse"],
      levelsCount: 25,
      available: true
    },
    {
      id: "e",
      letter: "д",
      title: "Устный счёт до 100",
      subtitle: "Десятки и единицы, ±10, переход через десяток, задачи",
      prize: { id: "prize_yablonya", name: "Яблоня-сотня", zone: "garden" },
      opensZones: ["garden", "apiary"],
      levelsCount: 25,
      available: true
    },
    {
      id: "f",
      letter: "е",
      title: "Случайные примерчики",
      subtitle: "25 шаблонов по темам а–д и общий генератор",
      prize: { id: "prize_shar", name: "Воздушный шар «Герасим и Пират»", zone: "home" },
      opensZones: [],
      levelsCount: 25,
      available: true
    }
  ];

  C.sections = SECTIONS;

  C.getSection = function (id) {
    for (var i = 0; i < SECTIONS.length; i++) {
      if (SECTIONS[i].id === id) return SECTIONS[i];
    }
    return null;
  };
})(window.Ferma = window.Ferma || {});
