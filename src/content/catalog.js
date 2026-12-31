(function (F) {
  "use strict";

  var C = F.Content = F.Content || {};

  var ZONES = [
    { id: "home", name: "Дом фермера", opensAfter: null, opensAfterLetter: null, startsOpen: true, grid: { c0: 0, r0: 9, c1: 3, r1: 12 }, desc: "Тёплый дом Герасима, Пирата и всей семьи." },
    { id: "pen", name: "Загон для скота", opensAfter: null, opensAfterLetter: null, startsOpen: true, grid: { c0: 7, r0: 10, c1: 11, r1: 13 }, desc: "Луг с овечкой Ромашкой, барашком Бубликом и козочкой Милой." },
    { id: "well", name: "Колодец", opensAfter: null, opensAfterLetter: null, startsOpen: true, grid: { c0: 4, r0: 10, c1: 6, r1: 12 }, desc: "Студёная вода для всей фермы." },
    { id: "coop", name: "Курятник", opensAfter: "n1", opensAfterLetter: "а", startsOpen: false, grid: { c0: 0, r0: 3, c1: 2, r1: 5 }, desc: "Цыплята, курочки, петушок и флюгер «Ветерок»." },
    { id: "field", name: "Поле с пугалом", opensAfter: "n1", opensAfterLetter: "а", startsOpen: false, grid: { c0: 3, r0: 3, c1: 6, r1: 6 }, desc: "Две стартовые грядки, плетень и старое пугало." },
    { id: "pond", name: "Прудик", opensAfter: "n2", opensAfterLetter: "б", startsOpen: false, grid: { c0: 7, r0: 3, c1: 11, r1: 6 }, desc: "Пруд с рыбками, уточками, гусями и лодочкой «Светлячок»." },
    { id: "ambarn", name: "Амбар", opensAfter: "n3", opensAfterLetter: "в", startsOpen: false, grid: { c0: 7, r0: 0, c1: 11, r1: 2 }, desc: "Зернохранилище и хомяк-кладовщик Федя." },
    { id: "cowshed", name: "Коровник", opensAfter: "n3", opensAfterLetter: "в", startsOpen: false, grid: { c0: 0, r0: 6, c1: 2, r1: 8 }, desc: "Коровы Зорька и Ночка, телёнок Рыжик." },
    { id: "tractor", name: "Сарай с трактором", opensAfter: "b", opensAfterLetter: "г", startsOpen: false, grid: { c0: 4, r0: 7, c1: 6, r1: 9 }, desc: "Старый добрый трактор «Силач»." },
    { id: "stable", name: "Конюшня", opensAfter: "a", opensAfterLetter: "д", startsOpen: false, grid: { c0: 8, r0: 7, c1: 11, r1: 9 }, desc: "Пони Пряник, лошадка Радуга и подкова «Умница»." },
    { id: "doghouse", name: "Будка Пирата", opensAfter: "a", opensAfterLetter: "д", startsOpen: false, grid: { c0: 1, r0: 13, c1: 3, r1: 15 }, desc: "Уголок Пирата: подстилка с табличкой и уют." },
    { id: "garden", name: "Сад", opensAfter: "c", opensAfterLetter: "е", startsOpen: false, grid: { c0: 0, r0: 0, c1: 2, r1: 2 }, desc: "Кролик Пушок, деревья и «Яблоня-сотня»." },
    { id: "apiary", name: "Пасека", opensAfter: "d", opensAfterLetter: "ж", startsOpen: false, grid: { c0: 3, r0: 0, c1: 5, r1: 2 }, desc: "Ульи, цветы и пчёлки-труженицы." }
  ];

  // Позиции каталога. opensAfter: "start" — открыто со старта зоны,
  // "first_animal" — лакомства и улучшения животных после первого животного (Ромашка уже на ферме),
  // буквы "a".."e" — после 25/25 соответствующего раздела.
  var ITEMS = [
    /* ---------- Животные: 17 позиций, 3850 монет, 50 голов с Ромашкой ---------- */
    { id: "sheep_romashka", name: "Овечка Ромашка", kind: "animal", price: 70, limit: 6, gifted: 1, zoneId: "pen", opensAfter: "start", rarity: "тёплая", sprite: "pen/romashka", desc: "Ласковая овечка. Одна уже живёт в загоне, всего овечек до 6." },
    { id: "sheep_ram", name: "Барашек Бублик", kind: "animal", price: 90, limit: 2, zoneId: "pen", opensAfter: "start", rarity: "тёплая", sprite: "pen/ram", desc: "Кудрявый барашек с колокольчиком." },
    { id: "goat", name: "Козочка Мила", kind: "animal", price: 80, limit: 4, zoneId: "pen", opensAfter: "start", rarity: "тёплая", sprite: "pen/goat", desc: "Бойкая козочка, любит травку и запрыгивает на пенёк." },
    { id: "chick", name: "Цыплёнок Пискун", kind: "animal", price: 40, limit: 3, zoneId: "coop", opensAfter: "n1", rarity: "обычная", sprite: "animal/chick", desc: "Жёлтый цыплёнок бегает цепочкой за курочкой." },
    { id: "hen", name: "Курочка Пеструшка", kind: "animal", price: 60, limit: 5, zoneId: "coop", opensAfter: "n1", rarity: "обычная", sprite: "animal/hen", desc: "Курочка Пеструшка клюёт зёрнышки во дворе." },
    { id: "rooster", name: "Петушок Голосистый", kind: "animal", price: 80, limit: 2, zoneId: "coop", opensAfter: "n1", rarity: "тёплая", sprite: "animal/rooster", desc: "Петушок кукарекает и машет крыльями на заборе." },
    { id: "goldfish", name: "Золотая рыбка", kind: "animal", price: 30, limit: 6, zoneId: "pond", opensAfter: "n2", rarity: "обычная", sprite: "animal/goldfish", desc: "Золотая рыбка выпрыгивает из пруда дугой." },
    { id: "carp", name: "Карп-полосатик", kind: "animal", price: 40, limit: 4, zoneId: "pond", opensAfter: "n2", rarity: "обычная", sprite: "animal/carp", desc: "Полосатый карп плавает у берега." },
    { id: "duck", name: "Уточка Кряква", kind: "animal", price: 70, limit: 3, zoneId: "pond", opensAfter: "n2", rarity: "тёплая", sprite: "animal/duck", desc: "Уточка Кряква водит утят по пруду." },
    { id: "goose", name: "Гусь Гоша", kind: "animal", price: 100, limit: 3, zoneId: "pond", opensAfter: "n2", rarity: "тёплая", sprite: "animal/goose", desc: "Гусь Гоша ныряет и отряхивается." },
    { id: "hamster", name: "Хомяк Федя", kind: "animal", price: 50, limit: 1, zoneId: "ambarn", opensAfter: "n3", rarity: "обычная", sprite: "animal/hamster", desc: "Хомяк-кладовщик набивает щёки зерном." },
    { id: "calf", name: "Телёнок Рыжик", kind: "animal", price: 120, limit: 2, zoneId: "cowshed", opensAfter: "n3", rarity: "тёплая", sprite: "animal/calf", desc: "Телёнок Рыжик прыгает вокруг мамы." },
    { id: "cow_zorka", name: "Корова Зорька", kind: "animal", price: 180, limit: 2, zoneId: "cowshed", opensAfter: "n3", rarity: "золотая", sprite: "animal/cow_zorka", desc: "Корова Зорька — большая пятнистая умница." },
    { id: "cow_nochka", name: "Корова Ночка", kind: "animal", price: 180, limit: 1, zoneId: "cowshed", opensAfter: "n3", rarity: "золотая", sprite: "animal/cow_nochka", desc: "Тёмная корова Ночка с белой звёздочкой." },
    { id: "pony", name: "Пони Пряник", kind: "animal", price: 150, limit: 2, zoneId: "stable", opensAfter: "a", rarity: "золотая", sprite: "animal/pony", desc: "Пони Пряник катает Пирата по кругу." },
    { id: "horse_raduga", name: "Лошадка Радуга", kind: "animal", price: 200, limit: 1, zoneId: "stable", opensAfter: "a", rarity: "золотая", sprite: "animal/horse_raduga", desc: "Лошадка Радуга скачет и бьёт копытцем." },
    { id: "rabbit", name: "Кролик Пушок", kind: "animal", price: 80, limit: 3, zoneId: "garden", opensAfter: "c", rarity: "тёплая", sprite: "animal/rabbit", desc: "Кролик Пушок шевелит ушами и грызёт морковку." },

    /* ---------- Улучшения: 70 позиций, 5090 монет ---------- */
    // Дом фермера — 5 позиций / 320 монет
    { id: "home_porch", name: "Крыльцо с перилами", kind: "upgrade", price: 60, limit: 1, zoneId: "home", opensAfter: "start", rarity: "обычная", sprite: null, desc: "Уютное крыльцо, где Герасим встречает гостей." },
    { id: "home_lantern", name: "Фонарь у двери", kind: "upgrade", price: 50, limit: 1, zoneId: "home", opensAfter: "start", rarity: "обычная", sprite: null, desc: "Тёплый фонарь светит у входной двери." },
    { id: "home_geranium", name: "Герань и половичок", kind: "upgrade", price: 50, limit: 1, zoneId: "home", opensAfter: "start", rarity: "обычная", sprite: null, desc: "Красная герань на окне и полосатый половичок." },
    { id: "home_birdhouse", name: "Скворечник", kind: "upgrade", price: 60, limit: 1, zoneId: "home", opensAfter: "start", rarity: "обычная", sprite: null, desc: "Деревянный домик для птиц на берёзе у дома." },
    { id: "home_swing", name: "Качели-скамейка", kind: "upgrade", price: 100, limit: 1, zoneId: "home", opensAfter: "start", rarity: "тёплая", sprite: null, desc: "Качели, которые тихонько скрипят на крыльце." },

    // Загон — 6 позиций / 440 монет
    { id: "feeder", name: "Ясли-кормушка", kind: "upgrade", price: 60, limit: 1, zoneId: "pen", opensAfter: "start", rarity: "обычная", sprite: "pen/feeder", desc: "Деревянная кормушка со свежими овощами." },
    { id: "drinker", name: "Поилка-корыто", kind: "upgrade", price: 60, limit: 1, zoneId: "pen", opensAfter: "start", rarity: "обычная", sprite: "pen/drinker", desc: "Поилка с чистой водой для зверят." },
    { id: "shelter", name: "Навес-домик для овец", kind: "upgrade", price: 100, limit: 1, zoneId: "pen", opensAfter: "start", rarity: "тёплая", sprite: null, desc: "Уютный навес, под которым сухо в любую погоду." },
    { id: "fence", name: "Резной заборчик", kind: "upgrade", price: 80, limit: 1, zoneId: "pen", opensAfter: "start", rarity: "тёплая", sprite: null, desc: "Красивый заборчик с резными дощечками." },
    { id: "hayloft", name: "Сеновал", kind: "upgrade", price: 100, limit: 1, zoneId: "pen", opensAfter: "start", rarity: "тёплая", sprite: null, desc: "Душистое сено для зимних лакомств." },
    { id: "bell", name: "Колокольчик на столбе", kind: "upgrade", price: 40, limit: 1, zoneId: "pen", opensAfter: "start", rarity: "обычная", sprite: null, desc: "Звонкий колокольчик на столбе у загона." },

    // Колодец — 5 позиций / 320 монет
    { id: "well_winch", name: "Ворот с ручкой", kind: "upgrade", price: 60, limit: 1, zoneId: "well", opensAfter: "start", rarity: "обычная", sprite: null, desc: "Ворот поднимает ведро с водой." },
    { id: "well_crane", name: "Журавль-колодец", kind: "upgrade", price: 100, limit: 1, zoneId: "well", opensAfter: "start", rarity: "тёплая", sprite: null, desc: "Старинный журавль качает головой от ветра." },
    { id: "well_roof", name: "Крыша-теремок", kind: "upgrade", price: 60, limit: 1, zoneId: "well", opensAfter: "start", rarity: "обычная", sprite: null, desc: "Резная крыша защищает колодец от дождя." },
    { id: "well_bucket", name: "Ведёрко и ковшик", kind: "upgrade", price: 50, limit: 1, zoneId: "well", opensAfter: "start", rarity: "обычная", sprite: null, desc: "Красивое ведёрко и ковшик для воды." },
    { id: "well_firefly", name: "Фонарь-светлячок", kind: "upgrade", price: 50, limit: 1, zoneId: "well", opensAfter: "start", rarity: "обычная", sprite: null, desc: "Фонарик у колодца светится вечером." },

    // Курятник — 5 позиций / 340 монет
    { id: "coop_perch", name: "Насест-лесенка", kind: "upgrade", price: 50, limit: 1, zoneId: "coop", opensAfter: "n1", rarity: "обычная", sprite: null, desc: "Лесенка-насест, где курочки спят рядком." },
    { id: "coop_feeder", name: "Кормушка и поилка", kind: "upgrade", price: 60, limit: 1, zoneId: "coop", opensAfter: "n1", rarity: "обычная", sprite: null, desc: "Удобная кормушка с зерном и чистая водичка." },
    { id: "coop_nest", name: "Гнездо с соломой", kind: "upgrade", price: 50, limit: 1, zoneId: "coop", opensAfter: "n1", rarity: "обычная", sprite: null, desc: "Мягкое гнездо, в котором появляется яичко." },
    { id: "coop_lamp", name: "Тёплая лампа", kind: "upgrade", price: 60, limit: 1, zoneId: "coop", opensAfter: "n1", rarity: "обычная", sprite: null, desc: "Лампа греет цыплят в прохладный вечер." },
    { id: "coop_tower", name: "Теремок-башенка", kind: "upgrade", price: 120, limit: 1, zoneId: "coop", opensAfter: "n1", rarity: "тёплая", sprite: null, desc: "Нарядная башенка украшает курятник." },

    // Поле с пугалом — 5 позиций / 280 монет
    { id: "field_scarecrow", name: "Новое пугало в шляпе (замена старого)", kind: "upgrade", price: 50, limit: 1, zoneId: "field", opensAfter: "n1", rarity: "обычная", sprite: null, desc: "Новое резное пугало в шляпе вместо старого." },
    { id: "field_carrot", name: "Грядка моркови", kind: "upgrade", price: 60, limit: 1, zoneId: "field", opensAfter: "n1", rarity: "обычная", sprite: null, desc: "Три ряда по четыре сочные морковки." },
    { id: "field_pumpkin", name: "Грядка тыквы", kind: "upgrade", price: 60, limit: 1, zoneId: "field", opensAfter: "n1", rarity: "обычная", sprite: null, desc: "Два ряда по пять больших тыкв." },
    { id: "field_sunflowers", name: "Подсолнухи", kind: "upgrade", price: 50, limit: 1, zoneId: "field", opensAfter: "n1", rarity: "обычная", sprite: null, desc: "Высокие подсолнухи поворачиваются к солнцу." },
    { id: "field_pinwheel", name: "Вертушка-флюгер", kind: "upgrade", price: 60, limit: 1, zoneId: "field", opensAfter: "n1", rarity: "обычная", sprite: null, desc: "Яркая вертушка крутится на ветру." },

    // Прудик — 6 позиций / 510 монет
    { id: "pond_bridge", name: "Мостик", kind: "upgrade", price: 80, limit: 1, zoneId: "pond", opensAfter: "n2", rarity: "тёплая", sprite: null, desc: "Деревянный мостик через пруд." },
    { id: "pond_reeds", name: "Камыши и лилии", kind: "upgrade", price: 60, limit: 1, zoneId: "pond", opensAfter: "n2", rarity: "обычная", sprite: null, desc: "Камыши и жёлтые лилии у берега." },
    { id: "pond_fountain", name: "Фонтанчик", kind: "upgrade", price: 100, limit: 1, zoneId: "pond", opensAfter: "n2", rarity: "тёплая", sprite: null, desc: "Фонтанчик весело брызгает серебристыми каплями." },
    { id: "pond_feeder", name: "Кормушка для уток", kind: "upgrade", price: 50, limit: 1, zoneId: "pond", opensAfter: "n2", rarity: "обычная", sprite: null, desc: "Кормушка у берега для уточек и гусей." },
    { id: "pond_boat", name: "Лодка-плоскодонка", kind: "upgrade", price: 100, limit: 1, zoneId: "pond", opensAfter: "n2", rarity: "тёплая", sprite: null, desc: "Лодка с вёслами для катания по пруду." },
    { id: "pond_gazebo", name: "Беседка у воды", kind: "upgrade", price: 120, limit: 1, zoneId: "pond", opensAfter: "n2", rarity: "тёплая", sprite: null, desc: "Тихая беседка у самой воды." },

    // Амбар — 5 позиций / 300 монет
    { id: "ambarn_shelves", name: "Полки и мешки", kind: "upgrade", price: 50, limit: 1, zoneId: "ambarn", opensAfter: "n3", rarity: "обычная", sprite: null, desc: "Полки с овсом, морковью и сеном, мешки у входа." },
    { id: "ambarn_chest", name: "Сундук с зерном", kind: "upgrade", price: 80, limit: 1, zoneId: "ambarn", opensAfter: "n3", rarity: "тёплая", sprite: null, desc: "Большой сундук, полный отборного зерна." },
    { id: "ambarn_lantern", name: "Фонарь", kind: "upgrade", price: 40, limit: 1, zoneId: "ambarn", opensAfter: "n3", rarity: "обычная", sprite: null, desc: "Фонарь освещает амбар в сумерках." },
    { id: "ambarn_stairs", name: "Лестница на сеновал", kind: "upgrade", price: 50, limit: 1, zoneId: "ambarn", opensAfter: "n3", rarity: "обычная", sprite: null, desc: "Крепкая лестница ведёт наверх к сену." },
    { id: "ambarn_scales", name: "Весы", kind: "upgrade", price: 80, limit: 1, zoneId: "ambarn", opensAfter: "n3", rarity: "тёплая", sprite: null, desc: "Весы качаются и звенят, показывая равные группы." },

    // Коровник — 5 позиций / 360 монет
    { id: "cowshed_manger", name: "Ясли-кормушка", kind: "upgrade", price: 80, limit: 1, zoneId: "cowshed", opensAfter: "n3", rarity: "тёплая", sprite: null, desc: "Просторные ясли со свежим сеном." },
    { id: "cowshed_drinker", name: "Поилка", kind: "upgrade", price: 60, limit: 1, zoneId: "cowshed", opensAfter: "n3", rarity: "обычная", sprite: null, desc: "Чистая вода для коров и телёнка." },
    { id: "cowshed_stall", name: "Стойло с окошком", kind: "upgrade", price: 80, limit: 1, zoneId: "cowshed", opensAfter: "n3", rarity: "тёплая", sprite: null, desc: "Светлое стойло с окошком на луг." },
    { id: "cowshed_propeller", name: "Пропеллер под потолком", kind: "upgrade", price: 80, limit: 1, zoneId: "cowshed", opensAfter: "n3", rarity: "тёплая", sprite: null, desc: "Пропеллер лениво вращается в жару." },
    { id: "cowshed_milk", name: "Молочный бидон и лампа", kind: "upgrade", price: 60, limit: 1, zoneId: "cowshed", opensAfter: "n3", rarity: "обычная", sprite: null, desc: "Бидон наполняется молоком, а лампа светит." },

    // Сарай с трактором — 6 позиций / 470 монет
    { id: "tractor_trailer", name: "Прицеп", kind: "upgrade", price: 100, limit: 1, zoneId: "tractor", opensAfter: "b", rarity: "тёплая", sprite: null, desc: "Прицеп, в котором подпрыгивают мешки." },
    { id: "tractor_headlights", name: "Новые фары", kind: "upgrade", price: 60, limit: 1, zoneId: "tractor", opensAfter: "b", rarity: "обычная", sprite: null, desc: "Яркие фары светят далеко вперёд." },
    { id: "tractor_wash", name: "Мойка для трактора", kind: "upgrade", price: 80, limit: 1, zoneId: "tractor", opensAfter: "b", rarity: "тёплая", sprite: null, desc: "Трактор «Силач» всегда блестит." },
    { id: "tractor_toolbox", name: "Ящик с инструментами", kind: "upgrade", price: 50, limit: 1, zoneId: "tractor", opensAfter: "b", rarity: "обычная", sprite: null, desc: "Гаечные ключи и отвёртки всегда под рукой." },
    { id: "tractor_bike", name: "Велосипед Герасима", kind: "upgrade", price: 80, limit: 1, zoneId: "tractor", opensAfter: "b", rarity: "тёплая", sprite: null, desc: "Старый велосипед у стены сарая." },
    { id: "tractor_coloring", name: "Раскраска «Солнышко»", kind: "upgrade", price: 100, limit: 1, zoneId: "tractor", opensAfter: "b", rarity: "тёплая", sprite: null, desc: "Весёлая раскраска на стене сарая." },

    // Конюшня — 6 позиций / 470 монет
    { id: "stable_stall", name: "Стойло с табличкой", kind: "upgrade", price: 80, limit: 1, zoneId: "stable", opensAfter: "a", rarity: "тёплая", sprite: null, desc: "Стойло с именной табличкой." },
    { id: "stable_feeder", name: "Кормушка и поилка", kind: "upgrade", price: 80, limit: 1, zoneId: "stable", opensAfter: "a", rarity: "тёплая", sprite: null, desc: "Ясли с овсом и ведро с водой." },
    { id: "stable_saddle", name: "Седло", kind: "upgrade", price: 100, limit: 1, zoneId: "stable", opensAfter: "a", rarity: "тёплая", sprite: null, desc: "Кожаное седло для прогулок верхом." },
    { id: "stable_carrotbox", name: "Ящик с морковью", kind: "upgrade", price: 50, limit: 1, zoneId: "stable", opensAfter: "a", rarity: "обычная", sprite: null, desc: "Хрустящая морковь для лошадок." },
    { id: "stable_gate", name: "Расписные ворота", kind: "upgrade", price: 100, limit: 1, zoneId: "stable", opensAfter: "a", rarity: "тёплая", sprite: null, desc: "Ворота с ярким узором на входе в конюшню." },
    { id: "stable_blanket", name: "Попона в клеточку", kind: "upgrade", price: 60, limit: 1, zoneId: "stable", opensAfter: "a", rarity: "обычная", sprite: null, desc: "Тёплая клетчатая попона для лошадки." },

    // Будка Пирата — 5 позиций / 370 монет
    { id: "doghouse_teremok", name: "Будка-теремок", kind: "upgrade", price: 100, limit: 1, zoneId: "doghouse", opensAfter: "a", rarity: "тёплая", sprite: null, desc: "Первая будка Пирата с сердечком на входе." },
    { id: "doghouse_rug", name: "Косточка-коврик", kind: "upgrade", price: 40, limit: 1, zoneId: "doghouse", opensAfter: "a", rarity: "обычная", sprite: null, desc: "Мягкий коврик в форме косточки." },
    { id: "doghouse_bowl", name: "Миска с именем", kind: "upgrade", price: 50, limit: 1, zoneId: "doghouse", opensAfter: "a", rarity: "обычная", sprite: null, desc: "Миска с надписью «Пират»." },
    { id: "doghouse_ball", name: "Любимый мяч", kind: "upgrade", price: 40, limit: 1, zoneId: "doghouse", opensAfter: "a", rarity: "обычная", sprite: null, desc: "Мяч, который Пират приносит к ногам." },
    { id: "doghouse_balcony", name: "Будка с балконом", kind: "upgrade", price: 140, limit: 1, zoneId: "doghouse", opensAfter: "a", rarity: "золотая", sprite: null, desc: "Нарядная будка с балконом вместо старой." },

    // Сад — 6 позиций / 490 монет
    { id: "garden_apple", name: "Яблоня «Антоновка»", kind: "upgrade", price: 80, limit: 1, zoneId: "garden", opensAfter: "c", rarity: "тёплая", sprite: null, desc: "Яблоня с румяными антоновскими яблоками." },
    { id: "garden_cherry", name: "Вишня", kind: "upgrade", price: 60, limit: 1, zoneId: "garden", opensAfter: "c", rarity: "обычная", sprite: null, desc: "Вишнёвое деревце в цвету." },
    { id: "garden_currants", name: "Кусты смородины", kind: "upgrade", price: 60, limit: 1, zoneId: "garden", opensAfter: "c", rarity: "обычная", sprite: null, desc: "Кусты с душистыми ягодами." },
    { id: "garden_greenhouse", name: "Теплица", kind: "upgrade", price: 150, limit: 1, zoneId: "garden", opensAfter: "c", rarity: "золотая", sprite: null, desc: "Стеклянная теплица для нежных ростков." },
    { id: "garden_bench", name: "Садовая скамейка", kind: "upgrade", price: 60, limit: 1, zoneId: "garden", opensAfter: "c", rarity: "обычная", sprite: null, desc: "Скамейка под яблоней для отдыха." },
    { id: "garden_nestsweing", name: "Качели-гнездо", kind: "upgrade", price: 80, limit: 1, zoneId: "garden", opensAfter: "c", rarity: "тёплая", sprite: null, desc: "Плетёные качели, похожие на гнездо." },

    // Пасека — 5 позиций / 420 монет
    { id: "apiary_hive2", name: "Второй улей", kind: "upgrade", price: 80, limit: 1, zoneId: "apiary", opensAfter: "d", rarity: "тёплая", sprite: null, desc: "Разноцветный улей для новых пчёлок." },
    { id: "apiary_hive3", name: "Третий улей", kind: "upgrade", price: 80, limit: 1, zoneId: "apiary", opensAfter: "d", rarity: "тёплая", sprite: null, desc: "Ещё один улей в тени цветов." },
    { id: "apiary_flowers", name: "Цветник-медонос", kind: "upgrade", price: 60, limit: 1, zoneId: "apiary", opensAfter: "d", rarity: "обычная", sprite: null, desc: "Яркий цветник, где пчёлки собирают нектар." },
    { id: "apiary_extractor", name: "Медогонка", kind: "upgrade", price: 80, limit: 1, zoneId: "apiary", opensAfter: "d", rarity: "тёплая", sprite: null, desc: "Медогонка крутится, и баночка наполняется мёдом." },
    { id: "apiary_keeper", name: "Домик пасечника", kind: "upgrade", price: 120, limit: 1, zoneId: "apiary", opensAfter: "d", rarity: "тёплая", sprite: null, desc: "Маленький домик с дымком из трубы." },

    /* ---------- Лакомства: 8 позиций, 350 монет (остаются на полочке) ---------- */
    { id: "treat_carrots", name: "Связка морковок", kind: "treat", price: 40, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/treat_carrots", desc: "Для кроликов, козочек, лошадок и пони." },
    { id: "treat_seeds", name: "Кулёк семечек", kind: "treat", price: 40, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/treat_seeds", desc: "Для курочек, цыплят, петушка, уточек и гусей." },
    { id: "treat_fishfood", name: "Рыбий корм", kind: "treat", price: 40, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/treat_fishfood", desc: "Для золотых рыбок и карпов." },
    { id: "treat_ringbread", name: "Баранки-сушки", kind: "treat", price: 40, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/treat_ringbread", desc: "Для овечек, барашка и козочек." },
    { id: "treat_apples", name: "Ведёрко яблок", kind: "treat", price: 50, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/treat_apples", desc: "Для коров, телёнка, лошадок и пони." },
    { id: "treat_cheesecrust", name: "Сырная горбушка", kind: "treat", price: 50, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/treat_cheesecrust", desc: "Для хомяка Феди и Пирата." },
    { id: "treat_bone", name: "Сахарная косточка", kind: "treat", price: 40, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/treat_bone", desc: "Любимое лакомство Пирата." },
    { id: "treat_gingerbread", name: "Медовые пряники", kind: "treat", price: 50, limit: 1, zoneId: "farm", opensAfter: "d", rarity: "обычная", sprite: "item/treat_gingerbread", desc: "Для всех животных и Пирата, после пасеки." },

    /* ---------- Декор: 9 позиций, 610 монет ---------- */
    { id: "decor_flags", name: "Флажки-гирлянда", kind: "decor", price: 60, limit: 1, zoneId: "home", opensAfter: "n1", rarity: "обычная", sprite: "item/decor_flags", desc: "Весёлые флажки украшают дом и ворота." },
    { id: "decor_meadow", name: "Ромашковая поляна", kind: "decor", price: 50, limit: 1, zoneId: "field", opensAfter: "n1", rarity: "обычная", sprite: "item/decor_meadow", desc: "Белые ромашки на свободных лугах." },
    { id: "decor_stump", name: "Пень-скамейка", kind: "decor", price: 40, limit: 1, zoneId: "field", opensAfter: "n1", rarity: "обычная", sprite: "item/decor_stump", desc: "Удобный пенёк-скамейка у поля и сада." },
    { id: "decor_flowercart", name: "Телега с цветами", kind: "decor", price: 80, limit: 1, zoneId: "home", opensAfter: "n2", rarity: "тёплая", sprite: "item/decor_flowercart", desc: "Старая телега с цветами у ворот." },
    { id: "decor_balloons", name: "Воздушные шарики", kind: "decor", price: 60, limit: 1, zoneId: "home", opensAfter: "n2", rarity: "обычная", sprite: "item/decor_balloons", desc: "Разноцветные шарики у дома." },
    { id: "decor_sundial", name: "Солнечные часы", kind: "decor", price: 80, limit: 1, zoneId: "well", opensAfter: "n3", rarity: "тёплая", sprite: "item/decor_sundial", desc: "Солнечные часы в центре двора." },
    { id: "decor_fireflies", name: "Ночные светлячки", kind: "decor", price: 80, limit: 1, zoneId: "pond", opensAfter: "n2", rarity: "тёплая", sprite: "item/decor_fireflies", desc: "Тёплые огоньки над прудом и садом." },
    { id: "decor_familyphoto", name: "Семейное фото Герасима и Пирата", kind: "decor", price: 60, limit: 1, zoneId: "home", opensAfter: "b", rarity: "обычная", sprite: "item/decor_familyphoto", desc: "Фото на крыльце и памятная карточка в альбоме." },
    { id: "decor_arch", name: "Праздничная арка", kind: "decor", price: 100, limit: 1, zoneId: "home", opensAfter: "a", rarity: "тёплая", sprite: "item/decor_arch", desc: "Нарядная арка над аллеей у ворот." },

    /* ---------- Для животных: 12 позиций, 680 монет (аксессуары и радости, не расходуются) ---------- */
    { id: "animal_bell", name: "Колокольчик-медальон", kind: "animal_upgrade", price: 60, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/animal_bell", desc: "Звонкий медальон-колокольчик: его можно надеть любимому животному." },
    { id: "animal_bow", name: "Бантик-бабочка", kind: "animal_upgrade", price: 50, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/animal_bow", desc: "Нарядный бантик-бабочка для именинника на ферме." },
    { id: "animal_blanket", name: "Тёплая попона", kind: "animal_upgrade", price: 80, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "тёплая", sprite: "item/animal_blanket", desc: "Мягкая тёплая попона согреет в прохладный вечер." },
    { id: "animal_hat", name: "Соломенная шляпка", kind: "animal_upgrade", price: 70, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "тёплая", sprite: "item/animal_hat", desc: "Соломенная шляпка с ленточкой — как у Герасима." },
    { id: "animal_scarf", name: "Шарф в клеточку", kind: "animal_upgrade", price: 50, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/animal_scarf", desc: "Уютный клетчатый шарф для зимних прогулок." },
    { id: "animal_lunch", name: "Сытный обед", kind: "animal_upgrade", price: 60, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/animal_lunch", desc: "Особое угощение к обеду: животные радуются от души." },
    { id: "animal_bedding", name: "Мягкая подстилка", kind: "animal_upgrade", price: 80, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "тёплая", sprite: "item/animal_bedding", desc: "Тёплая мягкая подстилка, на которой сладко спится." },
    { id: "animal_ball", name: "Мяч-игрушка", kind: "animal_upgrade", price: 50, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/animal_ball", desc: "Весёлый мяч для игр на лугу." },
    { id: "animal_brush", name: "Расчёска-щёточка", kind: "animal_upgrade", price: 40, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/animal_brush", desc: "Мягкая щёточка для гладкой шёрстки." },
    { id: "animal_cookie", name: "Пряник-лакомство", kind: "animal_upgrade", price: 40, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/animal_cookie", desc: "Румяный пряник-лакомство для особой радости." },
    { id: "animal_ribbon", name: "Ленточка-бантик", kind: "animal_upgrade", price: 40, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/animal_ribbon", desc: "Яркая ленточка-бантик для нарядного вида." },
    { id: "animal_raincoat", name: "Попона-дождевик", kind: "animal_upgrade", price: 60, limit: 1, zoneId: "farm", opensAfter: "first_animal", rarity: "обычная", sprite: "item/animal_raincoat", desc: "Лёгкий дождевик-попона: не страшен дождик." }
  ];

  // Витрина призов: 9 особых наград за разделы, не продаются.
  var PRIZES = [
    { id: "prize_veterok", name: "Петушок-флюгер «Ветерок»", sectionId: "n1", zoneId: "coop", rarity: "памятная", price: null, forSale: false, desc: "Крутится на крыше курятника и кукарекает." },
    { id: "prize_samovar", name: "Самовар с баранками", sectionId: "n2", zoneId: "home", rarity: "памятная", price: null, forSale: false, desc: "Золотой самовар на столе в доме и связка румяных баранок." },
    { id: "prize_skvorechnik", name: "Скворечник-теремок", sectionId: "n3", zoneId: "field", rarity: "памятная", price: null, forSale: false, desc: "Резной скворечник-теремок на шесте у поля, птицы поют." },
    { id: "prize_svetlyachok", name: "Лодочка-фонарщик «Светлячок»", sectionId: "b", zoneId: "pond", rarity: "памятная", price: null, forSale: false, desc: "Катает утят по пруду и зажигает фонарик вечером." },
    { id: "prize_podkova", name: "Золотая подкова «Умница»", sectionId: "a", zoneId: "stable", rarity: "памятная", price: null, forSale: false, desc: "Звенит на воротах конюшни, лошадки кланяются." },
    { id: "prize_garmon", name: "Гармонь-трёхрядка", sectionId: "c", zoneId: "home", rarity: "памятная", price: null, forSale: false, desc: "Стоит на крыльце дома: три ряда кнопок, звери пляшут." },
    { id: "prize_yablonya", name: "Яблоня-сотня", sectionId: "d", zoneId: "garden", rarity: "памятная", price: null, forSale: false, desc: "Десять веток по десять яблок: счёт десятками до 100." },
    { id: "prize_shar", name: "Воздушный шар «Герасим и Пират»", sectionId: "e", zoneId: "home", rarity: "памятная", price: null, forSale: false, desc: "Парит над фермой, Герасим машет, Пират лает." },
    { id: "prize_pryanik", name: "Пряничный домик", sectionId: "f", zoneId: "home", rarity: "памятная", price: null, forSale: false, desc: "Пряничный домик с глазурной крышей — награда за случайные примерчики." }
  ];

  var byId = {};
  for (var i = 0; i < ITEMS.length; i++) byId[ITEMS[i].id] = ITEMS[i];
  var zonesById = {};
  for (var j = 0; j < ZONES.length; j++) zonesById[ZONES[j].id] = ZONES[j];
  var prizesById = {};
  for (var k = 0; k < PRIZES.length; k++) prizesById[PRIZES[k].id] = PRIZES[k];

  C.catalog = {
    items: ITEMS,
    zones: ZONES,
    byId: byId,
    zonesById: zonesById,
    prizes: PRIZES,
    prizesById: prizesById
  };

  C.getZone = function (id) {
    return zonesById[id] || null;
  };

  C.getCatalogByZone = function (zoneId) {
    return ITEMS.filter(function (it) { return it.zoneId === zoneId; });
  };

  C.getPrizeById = function (id) {
    return prizesById[id] || null;
  };

  // Доступность товара с учётом открытых зон, разделов и первого животного.
  // Закрытые товары показываются силуэтом без цены и кнопки.
  C.isItemAvailable = function (state, itemOrId) {
    var item = typeof itemOrId === "string" ? byId[itemOrId] : itemOrId;
    if (!item || typeof item !== "object" || !state || typeof state !== "object") return false;
    if (item.zoneId && item.zoneId !== "farm") {
      var zones = Array.isArray(state.unlockedZones) ? state.unlockedZones : [];
      if (zones.indexOf(item.zoneId) === -1) {
        var z = zonesById[item.zoneId];
        if (!z || !z.startsOpen) return false;
      }
    }
    var after = item.opensAfter || "start";
    if (after === "start" && item.kind !== "animal_upgrade") return true;
    if (after === "start" && item.kind === "animal_upgrade") after = "first_animal";
    if (after === "first_animal") {
      var owned = state.owned && typeof state.owned === "object" ? state.owned : {};
      for (var a = 0; a < ITEMS.length; a++) {
        if (ITEMS[a].kind !== "animal") continue;
        var n = Number(owned[ITEMS[a].id]);
        if (isFinite(n) && n >= 1) return true;
      }
      return false;
    }
    if (!F.Progress || typeof F.Progress.isSectionUnlocked !== "function" || typeof F.Progress.countCompleted !== "function") return false;
    var meta = typeof C.getSection === "function" ? C.getSection(after) : null;
    if (meta && meta.available === false) return false;
    if (!F.Progress.isSectionUnlocked(state, after)) return false;
    var need = (meta && typeof meta.levelsCount === "number" && meta.levelsCount > 0) ? meta.levelsCount : 25;
    return F.Progress.countCompleted(state, after) >= need;
  };

  // Уровень зоны/постройки: стартовый 1 + купленные улучшения зоны (kind "upgrade").
  // Улучшения животных (kind "animal_upgrade") в уровень зон не входят.
  C.getZoneLevel = function (state, zoneId) {
    var owned = state && typeof state === "object" && state.owned && typeof state.owned === "object" ? state.owned : {};
    var total = 0;
    var bought = 0;
    for (var i = 0; i < ITEMS.length; i++) {
      var it = ITEMS[i];
      if (!it || it.kind !== "upgrade" || it.zoneId !== zoneId) continue;
      total++;
      var n = Number(owned[it.id]);
      if (isFinite(n) && n >= 1) bought++;
    }
    return { level: 1 + bought, max: 1 + total, owned: bought, total: total };
  };

  // Сводка каталога для проверок и витрины.
  C.getCatalogSummary = function () {
    var summary = {
      totalCount: ITEMS.length,
      totalSum: 0,
      totalHeads: 0,
      purchasableHeads: 0,
      byKind: {
        animal: { count: 0, sum: 0, heads: 0, purchasableHeads: 0 },
        upgrade: { count: 0, sum: 0, heads: 0, purchasableHeads: 0 },
        treat: { count: 0, sum: 0, heads: 0, purchasableHeads: 0 },
        decor: { count: 0, sum: 0, heads: 0, purchasableHeads: 0 },
        animal_upgrade: { count: 0, sum: 0, heads: 0, purchasableHeads: 0 }
      },
      byZone: {},
      prizes: PRIZES.length
    };
    for (var p = 0; p < ZONES.length; p++) {
      summary.byZone[ZONES[p].id] = { count: 0, sum: 0 };
    }
    for (var i = 0; i < ITEMS.length; i++) {
      var it = ITEMS[i];
      var purchasable = typeof it.limit === "number" ? Math.max(0, it.limit - (it.gifted || 0)) : 0;
      var cost = it.price * purchasable;
      summary.totalSum += cost;
      var kindBox = summary.byKind[it.kind];
      if (kindBox) {
        kindBox.count++;
        kindBox.sum += cost;
        if (it.kind === "animal") {
          kindBox.heads += it.limit;
          kindBox.purchasableHeads += purchasable;
        }
      }
      if (it.kind === "animal") {
        summary.totalHeads += it.limit;
        summary.purchasableHeads += purchasable;
      }
      var zoneKey = it.zoneId || "farm";
      if (!summary.byZone[zoneKey]) summary.byZone[zoneKey] = { count: 0, sum: 0 };
      summary.byZone[zoneKey].count++;
      summary.byZone[zoneKey].sum += cost;
    }
    return summary;
  };
})(window.Ferma = window.Ferma || {});
