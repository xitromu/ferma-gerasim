#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Детерминированная сборка «Фермы Герасима» в один index.html.

Маркеры шаблона src/index.template.html:
  <!--FERMA_CSS-->  — вставляются <style> с app.css, engines.css, farm.css, care.css;
  /*FERMA_ASSETS*/  — вставляется window.FERMA_ASSETS = {...} (data URI ассетов);
  <!--FERMA_JS-->   — вставляется <script> со всеми модулями в порядке контракта §0.
"""
import base64
import hashlib
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
TEMPLATE = SRC / "index.template.html"
OUT = ROOT / "index.html"

# Единый источник версии игры (M11-B / Б12).
# Релиз M11-C = версия 1.2.1; ей соответствует CACHE_VERSION = "4.2.1" в sw.js
# (связь проверяется тестом tests/tests_m11_b.js и tests/test_offline.py).
VERSION = "1.2.1"

CSS_FILES = [
    "styles/app.css",
    "styles/engines.css",
    "styles/farm.css",
    "styles/care.css",
]

JS_FILES = [
    "core/util.js",
    "core/storage.js",
    "core/economy.js",
    "core/progress.js",
    "core/content.js",
    "content/sections.js",
    "content/early_exercises.js",
    "content/ab_exercises.js",
    "content/mult_exercises.js",
    "content/mental_mixed.js",
    "content/catalog.js",
    "content/lines.js",
    "engines/widgets.js",
    "engines/abacus.js",
    "engines/fun.js",
    "engines/engine_choice.js",
    "engines/engine_multi.js",
    "engines/engine_sequence.js",
    "engines/engine_pairs.js",
    "engines/exercise_ui.js",
    "care/care.js",
    "farm/pen_map.js",
    "farm/zones.js",
    "farm/placement.js",
    "farm/farm_view.js",
    "audio/voice_plan.js",
    "audio/voice.js",
    "audio/dog.js",
    "audio/audio.js",
    "ui/app.js",
]

ZONE_IDS = [
    "home", "pen", "well", "coop", "field", "pond", "ambarn",
    "cowshed", "tractor", "stable", "doghouse", "garden", "apiary",
]

ANIMAL_IDS = [
    "chick", "hen", "rooster", "goldfish", "carp", "duck", "goose",
    "hamster", "calf", "cow_zorka", "cow_nochka", "pony", "horse_raduga", "rabbit",
]

ITEM_IDS = ["egg", "apple", "carrot", "grain", "coin", "plate", "duckling", "delivery_tractor", "delivery_crate"]
# M11-C В6: спрайты приоритетных товаров магазина (лакомства, декор, для животных).
ITEM_GEN_IDS = [
    "treat_carrots", "treat_seeds", "treat_fishfood", "treat_ringbread",
    "treat_apples", "treat_cheesecrust", "treat_bone", "treat_gingerbread",
    "decor_flags", "decor_meadow", "decor_stump", "decor_flowercart",
    "decor_balloons", "decor_sundial", "decor_fireflies", "decor_familyphoto", "decor_arch",
    "animal_bell", "animal_bow", "animal_blanket", "animal_hat", "animal_scarf",
    "animal_lunch", "animal_bedding", "animal_ball", "animal_brush",
    "animal_cookie", "animal_ribbon", "animal_raincoat",
    # M11-C В6.1: спрайт купленного апгрейда «Новое пугало в шляпе» для отрисовки в зоне
    "field_scarecrow",
]

CHAR_IDS = ["pirat_run", "pirat_peek", "train", "frog", "bee", "caterpillar", "rocket", "candle"]

ASSETS = [
    ("pen/background", "assets/zones/pen/pen_bg.jpg", "image/jpeg"),
    ("pen/romashka", "assets/zones/pen/romashka.png", "image/png"),
    ("pen/feeder", "assets/zones/pen/feeder.png", "image/png"),
    ("pen/drinker", "assets/zones/pen/drinker.png", "image/png"),
    ("pen/goat", "assets/zones/pen/goat.png", "image/png"),
    ("pen/ram", "assets/zones/pen/ram.png", "image/png"),
    ("ui/gerasim_hero", "assets/ui/gerasim_hero.jpg", "image/jpeg"),
    ("ui/gerasim_joy", "assets/ui/gerasim_joy.jpg", "image/jpeg"),
] + [
    ("animal/" + a, "assets/sprites/" + a + ".png", "image/png")
    for a in ANIMAL_IDS
] + [
    ("item/" + a, "assets/items/" + a + ".png", "image/png")
    for a in ITEM_IDS
] + [
    ("item/" + a, "assets/items/" + a + ".png", "image/png")
    for a in ITEM_GEN_IDS
] + [
    ("baby/" + a, "assets/baby/" + a + ".png", "image/png")
    for a in ["sheep_romashka", "sheep_ram", "goat"] + ANIMAL_IDS
] + [
    # M11-C В8 (уточнение): подростковые стадии — juvenile/<id>
    ("juvenile/" + a, "assets/juvenile/" + a + ".png", "image/png")
    for a in ["sheep_romashka", "sheep_ram", "goat"] + ANIMAL_IDS
] + [
    # M11-C В10: реквизит мини-игр ухода
    ("prop/" + p, "assets/props/" + p + ".png", "image/png")
    for p in ["sack", "scoop", "bucket", "barn", "basket"]
] + [
    ("char/" + a, "assets/chars/" + a + ".png", "image/png")
    for a in CHAR_IDS
] + [
    ("overview/meadow", "assets/overview/meadow.jpg", "image/jpeg"),
] + [
    (
        "zone/" + z + "/background",
        "assets/zones/" + z + ("/pen_bg.jpg" if z == "pen" else "/bg.jpg"),
        "image/jpeg",
    )
    for z in ZONE_IDS
]

MARK_CSS = "<!--FERMA_CSS-->"
MARK_JS = "<!--FERMA_JS-->"
MARK_ASSETS = "/*FERMA_ASSETS*/"


def read_text(path: Path) -> str:
    text = path.read_text(encoding="utf-8")
    if text.startswith("\ufeff"):
        text = text[1:]
    return text.replace("\r\n", "\n").replace("\r", "\n")


def build_css() -> str:
    parts = ["<style>"]
    for rel in CSS_FILES:
        path = SRC / rel
        if not path.is_file():
            raise FileNotFoundError("Не найден файл стилей: " + rel)
        css = read_text(path)
        if "</style" in css.lower():
            raise ValueError("В файле " + rel + " встречается </style>")
        parts.append("/* ===== src/" + rel + " ===== */")
        parts.append(css.rstrip("\n"))
    parts.append("</style>")
    return "\n".join(parts)


def build_assets_js() -> str:
    mapping = {}
    for key, rel, mime in ASSETS:
        path = ROOT / rel
        if not path.is_file():
            raise FileNotFoundError("Не найден ассет: " + rel)
        raw = path.read_bytes()
        b64 = base64.b64encode(raw).decode("ascii")
        mapping[key] = "data:" + mime + ";base64," + b64
    lines = ['window.FERMA_VERSION = "' + VERSION + '";', "window.FERMA_ASSETS = {"]
    keys = list(mapping.keys())
    for i, key in enumerate(keys):
        tail = "," if i < len(keys) - 1 else ""
        lines.append('  "' + key + '": "' + mapping[key] + '"' + tail)
    lines.append("};")
    return "\n".join(lines)


def build_js() -> str:
    parts = ["<script>"]
    for rel in JS_FILES:
        path = SRC / rel
        if not path.is_file():
            raise FileNotFoundError("Не найден модуль: " + rel)
        js = read_text(path)
        if "</script" in js.lower():
            raise ValueError("В модуле " + rel + " встречается </script>")
        parts.append("/* ===== src/" + rel + " ===== */")
        parts.append(js.rstrip("\n"))
    parts.append("</script>")
    return "\n".join(parts)


def build() -> bytes:
    if not TEMPLATE.is_file():
        raise FileNotFoundError("Не найден шаблон: src/index.template.html")
    template = read_text(TEMPLATE)
    for mark in (MARK_CSS, MARK_JS, MARK_ASSETS):
        if template.count(mark) != 1:
            raise ValueError("В шаблоне должен быть ровно один маркер " + mark + ", найдено: " + str(template.count(mark)))
    html = template
    html = html.replace(MARK_CSS, build_css())
    html = html.replace(MARK_ASSETS, build_assets_js())
    html = html.replace(MARK_JS, build_js())
    return html.encode("utf-8")


def main() -> int:
    try:
        data = build()
    except Exception as exc:  # noqa: BLE001 — сообщение в консоль и код 1
        sys.stderr.write("Ошибка сборки: " + str(exc) + "\n")
        return 1
    OUT.write_bytes(data)
    digest = hashlib.sha256(data).hexdigest()
    print("Сборка: index.html")
    print("Размер: " + str(len(data)) + " байт")
    print("SHA-256: " + digest)
    print("Модулей JS: " + str(len(JS_FILES)) + ", файлов CSS: " + str(len(CSS_FILES)) + ", ассетов: " + str(len(ASSETS)))
    print("Версия игры: " + VERSION)
    return 0


if __name__ == "__main__":
    sys.exit(main())
