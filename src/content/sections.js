(function (F) {
  "use strict";

  var C = F.Content = F.Content || {};

  var SECTIONS = [
    {
      id: "n1",
      letter: "а",
      title: "Порядковый счёт до 20",
      subtitle: "Прямой и обратный счёт, соседи, пропуски, шаг ±1",
      prize: { id: "prize_veterok", name: "Петушок-флюгер «Ветерок»", zone: "coop" },
      opensZones: ["coop", "field"],
      levelsCount: 25,
      available: true
    },
    {
      id: "n2",
      letter: "б",
      title: "Устный счёт до 10",
      subtitle: "Сложение и вычитание до 10, состав числа, дополнение",
      prize: { id: "prize_samovar", name: "Самовар с баранками", zone: "home" },
      opensZones: ["pond"],
      levelsCount: 25,
      available: true
    },
    {
      id: "n3",
      letter: "в",
      title: "Порядковый счёт до 40",
      subtitle: "Счёт до 40, десятки, пропуски, соседи, шаг ±10",
      prize: { id: "prize_skvorechnik", name: "Скворечник-теремок", zone: "field" },
      opensZones: ["ambarn", "cowshed"],
      levelsCount: 25,
      available: true
    },
    {
      id: "b",
      letter: "г",
      title: "Устный счёт до 20",
      subtitle: "Состав числа, десяток и единицы, переход через 10",
      prize: { id: "prize_svetlyachok", name: "Лодочка-фонарщик «Светлячок»", zone: "pond" },
      opensZones: ["tractor"],
      levelsCount: 25,
      available: true
    },
    {
      id: "a",
      letter: "д",
      title: "Порядковый счёт до 100 и обратно",
      subtitle: "Прямой и обратный порядок, пропуски, соседи, десятки",
      prize: { id: "prize_podkova", name: "Золотая подкова «Умница»", zone: "stable" },
      opensZones: ["stable", "doghouse"],
      levelsCount: 25,
      available: true
    },
    {
      id: "c",
      letter: "е",
      title: "Умножение — базовые упражнения",
      subtitle: "Равные группы, массивы, ×2/×5/×10",
      prize: { id: "prize_garmon", name: "Гармонь-трёхрядка", zone: "home" },
      opensZones: ["garden"],
      levelsCount: 25,
      available: true
    },
    {
      id: "d",
      letter: "ж",
      title: "Таблица умножения",
      subtitle: "Столбики, факты, сравнения, таблица Пифагора",
      prize: { id: "prize_yablonya", name: "Яблоня-сотня", zone: "garden" },
      opensZones: ["apiary"],
      levelsCount: 25,
      available: true
    },
    {
      id: "e",
      letter: "з",
      title: "Устный счёт до 100",
      subtitle: "Десятки и единицы, ±10, переход через десяток, задачи",
      prize: { id: "prize_shar", name: "Воздушный шар «Герасим и Пират»", zone: "home" },
      opensZones: [],
      levelsCount: 25,
      available: true
    },
    {
      id: "f",
      letter: "и",
      title: "Случайные примерчики",
      subtitle: "Примеры только из открытых разделов — всегда доступно",
      prize: { id: "prize_pryanik", name: "Пряничный домик", zone: "home" },
      opensZones: [],
      levelsCount: 25,
      available: true,
      alwaysAvailable: true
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
