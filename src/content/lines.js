(function (F) {
  "use strict";

  var C = F.Content = F.Content || {};

  // 25 реплик Герасима и поведение Пирата по R5 §6.3.
  var LINES = [
    { id: "greeting_first", situation: "greeting_first", text: "Здравствуй, дружок! Я Герасим, а это Пират.", pirat: "прыгает, виляет всем телом, подбегает, коротко «гав-гав!»" },
    { id: "greeting_morning", situation: "greeting_morning", text: "Доброе утро! Ферма уже проснулась, ждём тебя.", pirat: "потягивается на крыльце, зевает, потом машет хвостом" },
    { id: "greeting_return", situation: "greeting_return", text: "А вот и ты! Пират хвостом виляет — заждался.", pirat: "бежит навстречу, кружится, радостный «тяв-тяв!»" },
    { id: "correct_1", situation: "correct_1", text: "Верно! Раз, два — и готово!", pirat: "уши вверх, прыжок, радостный «тяв!», хвост-пропеллер" },
    { id: "correct_2", situation: "correct_2", text: "Молодец! Пират, дай лапу!", pirat: "садится, подаёт лапу, гордо поднимает морду" },
    { id: "correct_3", situation: "correct_3", text: "Ты считаешь, как настоящий фермер!", pirat: "совершает почётный круг вокруг Герасима, гавкает" },
    { id: "correct_4", situation: "correct_4", text: "Хорошо-то как! Прямо сердце радуется.", pirat: "прижимается к ноге Герасима, тихо счастливо сопит" },
    { id: "wrong_1", situation: "wrong_1", text: "Не спеши, дружок. Давай ещё разок.", pirat: "наклоняет голову набок, спокойно сопит, мягко виляет хвостом и садится рядом (без грустной позы)" },
    { id: "wrong_2", situation: "wrong_2", text: "Ничего страшного, подумаем вместе.", pirat: "спокойно сопит, садится рядом, смотрит на картинку вместе с ребёнком и мягко виляет хвостом" },
    { id: "wrong_3", situation: "wrong_3", text: "Почти получилось! Попробуй ещё.", pirat: "подпрыгивает-«подбадривает», короткий мягкий «гав!»" },
    { id: "streak_3", situation: "streak_3", text: "Вот это счёт! Три в ряд — как горошины!", pirat: "бегает по кругу за хвостом, радостный визг" },
    { id: "streak_5", situation: "streak_5", text: "Ух ты! Пират от радости лапы путает!", pirat: "падает на спину, дрыгает лапами, «тяв-тяв-тяв!»" },
    { id: "section_done_1", situation: "section_done_1", text: "Раздел пройден! Неси награду на ферму!", pirat: "приносит в зубах ленту-медаль, бежит к месту приза, лает" },
    { id: "section_done_2", situation: "section_done_2", text: "Ну, дружок, ты сегодня герой!", pirat: "встаёт на задние лапы, «танцует» с Герасимом" },
    { id: "purchase_1", situation: "purchase_1", text: "Новый друг на ферме! Здравствуй, малыш!", pirat: "замирает, принюхивается, радостный визг, «игривый поклон»" },
    { id: "purchase_2", situation: "purchase_2", text: "Пират, знакомься! Теперь у тебя есть друзья.", pirat: "обнюхивает новичка, лижет, бегает вокруг, приносит мяч" },
    { id: "purchase_3", situation: "purchase_3", text: "Места и угощенья хватит — добро пожаловать!", pirat: "вместе с новичком прыгает, сердечки, «гав-гав!»" },
    { id: "feeding_1", situation: "feeding_1", text: "Покормим наших — и они спасибо скажут.", pirat: "сидит терпеливо, облизывается, бьёт хвостом по полу" },
    { id: "feeding_2", situation: "feeding_2", text: "Смотри, как уплетает! На здоровье!", pirat: "после кормления получает своё угощение, ест, благодарно «тяв»" },
    { id: "return_1", situation: "return_1", text: "С возвращением! Мы тебя ждали, не тужили.", pirat: "выбегает из будки/с крыльца, прыгает, виляет" },
    { id: "return_2", situation: "return_2", text: "Заходи, самовар горячий, звери соскучились.", pirat: "кружится, приносит тапку/мяч, зовёт к дому" },
    { id: "hint_1", situation: "hint_1", text: "Не торопись, рассмотри картинку внимательно.", pirat: "ложится рядом, кладёт голову на лапы, спокойно слушает" },
    { id: "hint_2", situation: "hint_2", text: "Можно посчитать по пальцам или парами.", pirat: "поднимает уши, смотрит то на экран, то на ребёнка" },
    { id: "sleep_1", situation: "sleep_1", text: "На сегодня хватит. На ферме тихий вечер.", pirat: "сворачивается на крыльце, зевает, закрывает глаза" },
    { id: "sleep_2", situation: "sleep_2", text: "Спокойной ночи, дружок! Пират уже на крыльце сопит.", pirat: "тихо похрапывает, дёргает ухом и лапой во сне" }
  ];

  C.lines = LINES;

  C.getLines = function (situation) {
    if (situation == null || situation === "") return LINES.slice();
    var result = [];
    for (var i = 0; i < LINES.length; i++) {
      if (LINES[i].situation === situation) result.push(LINES[i]);
    }
    return result;
  };

  C.getLine = function (situation, rng) {
    var list = C.getLines(situation);
    if (!list.length) return null;
    var r;
    if (typeof rng === "function") r = rng;
    else if (rng != null) {
      if (F.Util && typeof F.Util.rng === "function") r = F.Util.rng(rng);
      else r = Math.random;
    } else r = Math.random;
    var idx = Math.floor(r() * list.length);
    if (!(idx >= 0)) idx = 0;
    if (idx >= list.length) idx = list.length - 1;
    return list[idx];
  };
})(window.Ferma = window.Ferma || {});
