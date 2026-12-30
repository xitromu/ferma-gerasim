#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""M4-B: воспроизводимая сборка голоса Герасима и клипов Пирата.

Запуск (интерпретатор voicekit, где есть librosa/lameenc/soundfile/numpy):
  <voicekit>/.venv/Scripts/python.exe tools/build_voice_m4.py voice   [--force] [--voicekit <папка voicekit>]
  <voicekit>/.venv/Scripts/python.exe tools/build_voice_m4.py dog
  <voicekit>/.venv/Scripts/python.exe tools/build_voice_m4.py all
  <voicekit>/.venv/Scripts/python.exe tools/build_voice_m4.py check

Папка voicekit (где лежат voice_tool.py и .venv) задаётся параметром --voicekit <путь>
или переменной окружения FERMA_VOICEKIT; для режимов voice/all она обязательна.

Что делает:
  voice — берёт 25 реплик из src/content/lines.js + короткие фразы, синтезирует
          Silero v5_ru голосом eugene НАТУРАЛЬНО (pitch=1.0, tempo=1.0, без сатурации/эквалайзера;
          только обрезка тишины, 80 мс паддинг, нормализация пика) через voicekit/voice_tool.py,
          кладёт mp3 в voice/gerasim/<key>.mp3 + manifest.json и собирает src/audio/voice.js
          (window.FERMA_VOICE = {meta, manifest, clips: data URI}).
  dog   — из voice/dog/*.mp3 (CC0, Freesound, см. voice/dog/SOURCES.md) нарезает 16 клипов
          по категориям, убирает DC, делает плавные края, выравнивает громкость (RMS-цель),
          кодирует mono 44.1 кГц MP3 64 кбит/с без смены тона; кладёт в voice/dog_ready/
          + manifest.json + NOTICE.md и собирает src/audio/dog.js (window.FERMA_DOG).
  check — сверяет манифесты, файлы, lines.js и сгенерированные js.

Голос: модель Silero (некоммерческая лицензия), см. docs/reports/M4_B.md и NOTICE.
"""
import argparse
import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
LINES_JS = ROOT / "src" / "content" / "lines.js"
VOICE_DIR = ROOT / "voice" / "gerasim"
VOICE_RAW = VOICE_DIR / "_raw"
VOICE_MANIFEST = VOICE_DIR / "manifest.json"
VOICE_JS = ROOT / "src" / "audio" / "voice.js"
DOG_SRC = ROOT / "voice" / "dog"
DOG_DIR = ROOT / "voice" / "dog_ready"
DOG_MANIFEST = DOG_DIR / "manifest.json"
DOG_JS = ROOT / "src" / "audio" / "dog.js"

VOICEKIT_DIR = None
VOICEKIT_PY = None
VOICE_TOOL = None


def resolve_voicekit(cli_path=None):
    """Находит voicekit по --voicekit или FERMA_VOICEKIT; без явного пути — понятная ошибка."""
    global VOICEKIT_DIR, VOICEKIT_PY, VOICE_TOOL
    base = cli_path or os.environ.get("FERMA_VOICEKIT")
    if not base:
        raise SystemExit(
            "Не задана папка voicekit: укажите --voicekit <путь> или переменную окружения "
            "FERMA_VOICEKIT (ожидается <путь>/voice_tool.py и <путь>/.venv с librosa/lameenc/soundfile)."
        )
    VOICEKIT_DIR = Path(base).expanduser()
    VOICEKIT_PY = VOICEKIT_DIR / ".venv" / "Scripts" / "python.exe"
    if not VOICEKIT_PY.is_file():
        VOICEKIT_PY = VOICEKIT_DIR / ".venv" / "bin" / "python"
    VOICE_TOOL = VOICEKIT_DIR / "voice_tool.py"
    if not VOICEKIT_PY.is_file() or not VOICE_TOOL.is_file():
        raise SystemExit(
            "Не найден voicekit в " + str(VOICEKIT_DIR) + ": нужны " + str(VOICEKIT_PY)
            + " и " + str(VOICE_TOOL) + "."
        )

SPEAKER = "eugene"
VOICE_KBPS = 64

# Короткие служебные фразы (сверх 25 реплик). Тексты не должны дублировать реплики.
EXTRA_PHRASES = [
    ("short_molodets", "Молодец!"),
    ("short_verno", "Верно!"),
    ("short_umnitsa", "Умница!"),
    ("short_otlichno", "Отлично!"),
    ("short_try_again", "Попробуем ещё раз"),
    ("short_show_answer", "Покажи ответ"),
    ("short_choose_answer", "Выбери правильный ответ"),
    ("short_feed_question", "Покормим?"),
    ("short_later", "Позже"),
    ("short_next", "Дальше"),
    ("short_back", "Назад"),
    ("short_buy", "Купить"),
    ("short_collect_coins", "Собрать монетки"),
]

# Источники собачьих сэмплов (Freesound, CC0 1.0) — совпадает с voice/dog/SOURCES.md (M4-A).
DOG_SOURCES = {
    "bark_happy_1.mp3": ("kwahmah_02", "https://freesound.org/people/kwahmah_02/sounds/277058/",
                         "https://cdn.freesound.org/previews/277/277058_4486188-hq.mp3"),
    "bark_happy_2.mp3": ("haulaway", "https://freesound.org/people/haulaway/sounds/630648/",
                         "https://cdn.freesound.org/previews/630/630648_7228277-hq.mp3"),
    "bark_happy_3.mp3": ("AntumDeluge", "https://freesound.org/people/AntumDeluge/sounds/583142/",
                         "https://cdn.freesound.org/previews/583/583142_3403708-hq.mp3"),
    "yap_1.mp3": ("SecureSubset", "https://freesound.org/people/SecureSubset/sounds/800278/",
                  "https://cdn.freesound.org/previews/800/800278_16752880-hq.mp3"),
    "yap_4.mp3": ("Wdomino", "https://freesound.org/people/Wdomino/sounds/517131/",
                  "https://cdn.freesound.org/previews/517/517131_5026978-hq.mp3"),
    "whine_happy_1.mp3": ("AustinXYZ", "https://freesound.org/people/AustinXYZ/sounds/350593/",
                          "https://cdn.freesound.org/previews/350/350593_6433555-hq.mp3"),
    "whine_happy_2.mp3": ("qubodup", "https://freesound.org/people/qubodup/sounds/827539/",
                          "https://cdn.freesound.org/previews/827/827539_71257-hq.mp3"),
    "sniff_1.mp3": ("jedg", "https://freesound.org/people/jedg/sounds/505821/",
                    "https://cdn.freesound.org/previews/505/505821_4024739-hq.mp3"),
    "sniff_2.mp3": ("binxa", "https://freesound.org/people/binxa/sounds/595826/",
                    "https://cdn.freesound.org/previews/595/595826_9109192-hq.mp3"),
    "sigh_soft_1.mp3": ("Joao_Janz", "https://freesound.org/people/Joao_Janz/sounds/483695/",
                        "https://cdn.freesound.org/previews/483/483695_9961300-hq.mp3"),
    "sigh_soft_2.mp3": ("Caap", "https://freesound.org/people/Caap/sounds/427172/",
                        "https://cdn.freesound.org/previews/427/427172_8343580-hq.mp3"),
    "snore_1.mp3": ("Filmscore", "https://freesound.org/people/Filmscore/sounds/516872/",
                    "https://cdn.freesound.org/previews/516/516872_843915-hq.mp3"),
    "snore_2.mp3": ("nielstii", "https://freesound.org/people/nielstii/sounds/346319/",
                    "https://cdn.freesound.org/previews/346/346319_6290213-hq.mp3"),
    "yawn_1.mp3": ("qubodup", "https://freesound.org/people/qubodup/sounds/827660/",
                   "https://cdn.freesound.org/previews/827/827660_71257-hq.mp3"),
    "eat_2.mp3": ("swordofkings128", "https://freesound.org/people/swordofkings128/sounds/423489/",
                  "https://cdn.freesound.org/previews/423/423489_7586736-hq.mp3"),
    "paw_2.mp3": ("Caitlin_100", "https://freesound.org/people/Caitlin_100/sounds/384403/",
                  "https://cdn.freesound.org/previews/384/384403_5407590-hq.mp3"),
}

# key, sourceFile, category, start, end, target_rms_db, description
DOG_SPECS = [
    ("bark_happy_1", "bark_happy_1.mp3", "bark_happy", 0.00, 0.30, -18.0, "одиночный чистый радостный гав"),
    ("bark_happy_2", "bark_happy_2.mp3", "bark_happy", 0.50, 1.08, -18.0, "одиночный гав небольшой собаки"),
    ("bark_happy_3", "bark_happy_3.mp3", "bark_happy", 0.00, 1.35, -18.0, "три весёлых гавка «щенка»"),
    ("yap_1", "yap_1.mp3", "yap", 0.00, 0.38, -18.0, "короткий «тяв»"),
    ("yap_2", "yap_4.mp3", "yap", 0.04, 0.56, -18.0, "небольшой «гав» (нормализован из тихого исходника)"),
    ("whine_happy_1", "whine_happy_1.mp3", "whine_happy", 0.00, 0.72, -19.0, "радостный щенячий визг"),
    ("whine_happy_2", "whine_happy_2.mp3", "whine_happy", 0.10, 2.40, -19.0, "радостный визг-приветствие"),
    ("sniff_1", "sniff_1.mp3", "sniff", 1.70, 3.90, -24.0, "долматинец принюхивается (фрагмент)"),
    ("sniff_2", "sniff_2.mp3", "sniff", 0.20, 2.90, -24.0, "принюхивание у микрофона (фрагмент)"),
    ("sigh_soft_1", "sigh_soft_1.mp3", "sigh_soft", 0.06, 0.66, -23.0, "тихий спокойный выдох"),
    ("sigh_soft_2", "sigh_soft_2.mp3", "sigh_soft", 0.20, 0.98, -23.0, "мягкий вздох щенка"),
    ("snore_1", "snore_1.mp3", "snore", 10.10, 13.70, -24.0, "храп во сне (фрагмент)"),
    ("snore_2", "snore_2.mp3", "snore", 0.30, 3.20, -24.0, "сопение-храп во сне (фрагмент)"),
    ("yawn_1", "yawn_1.mp3", "yawn", 0.00, 1.10, -20.0, "зевок утром"),
    ("eat_1", "eat_2.mp3", "eat", 0.05, 2.65, -22.0, "чавканье и облизывание (фрагмент)"),
    ("paw_1", "paw_2.mp3", "paw", 0.00, 2.00, -24.0, "шаги лап по полу (фрагмент)"),
]

CATEGORY_ORDER = ["bark_happy", "yap", "whine_happy", "sniff", "sigh_soft", "snore", "yawn", "eat", "paw"]


def log(msg):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    print(msg)


def sha256_bytes(data):
    return hashlib.sha256(data).hexdigest()


def hkey(text):
    x = 5381
    b = text.encode("utf-16-le")
    for i in range(0, len(b), 2):
        cu = b[i] | (b[i + 1] << 8)
        x = ((x * 33) ^ cu) & 0xFFFFFFFF
    return format(x, "x")


def parse_lines():
    src = LINES_JS.read_text(encoding="utf-8")
    pat = re.compile(r'\{\s*id:\s*"([^"]+)",\s*situation:\s*"([^"]+)",\s*text:\s*"([^"]+)"')
    rows = pat.findall(src)
    if len(rows) != 25:
        raise SystemExit("Ожидалось 25 реплик в lines.js, найдено: %d" % len(rows))
    return rows


def voice_phrase_list():
    """[(key, text, kind, id, situation)] — 25 реплик + короткие фразы."""
    items = []
    seen_ids = set()
    seen_texts = {}
    for lid, situation, text in parse_lines():
        if lid != situation:
            raise SystemExit("id != situation у реплики: %s / %s" % (lid, situation))
        if lid in seen_ids:
            raise SystemExit("Дублируется id реплики: " + lid)
        if text in seen_texts:
            raise SystemExit("Дублируется текст: %s (%s и %s)" % (text, seen_texts[text], lid))
        seen_ids.add(lid)
        seen_texts[text] = lid
        items.append((lid, text, "line", lid, situation))
    for key, text in EXTRA_PHRASES:
        if key in seen_ids:
            raise SystemExit("Дублируется ключ: " + key)
        if text in seen_texts:
            raise SystemExit("Текст короткой фразы уже есть в репликах: %s (%s)" % (text, seen_texts[text]))
        seen_ids.add(key)
        seen_texts[text] = key
        items.append((key, text, "ui", None, None))
    return items


def mp3_info(path):
    import soundfile as sf
    info = sf.info(str(path))
    duration = float(info.frames) / float(info.samplerate)
    size = path.stat().st_size
    kbps = int(round(size * 8.0 / duration / 1000.0)) if duration > 0 else 0
    return {
        "duration": round(duration, 3),
        "sampleRate": int(info.samplerate),
        "channels": int(info.channels),
        "bitrateKbps": kbps,
        "bytes": size,
    }


def build_voice(force=False):
    items = voice_phrase_list()
    stress = VOICE_DIR / "stress.txt"
    if not stress.is_file():
        raise SystemExit("Нет словаря ударений: " + str(stress))
    VOICE_RAW.mkdir(parents=True, exist_ok=True)
    clips_dir = VOICE_RAW / "clips"
    if force and clips_dir.exists():
        shutil.rmtree(clips_dir)
    phrases_path = VOICE_RAW / "phrases.txt"
    phrases_path.write_text("\n".join(t for _, t, _, _, _ in items) + "\n", encoding="utf-8")

    missing = [text for _, text, _, _, _ in items if not (clips_dir / (hkey(text) + ".mp3")).is_file()]
    if missing:
        if not VOICEKIT_PY or not VOICE_TOOL or not VOICEKIT_PY.is_file() or not VOICE_TOOL.is_file():
            raise SystemExit(
                "Не найден voicekit: задайте --voicekit <путь> или FERMA_VOICEKIT "
                "(ожидается <путь>/voice_tool.py и <путь>/.venv)."
            )
        cmd = [
            str(VOICEKIT_PY), str(VOICE_TOOL),
            "--phrases", str(phrases_path),
            "--out", str(VOICE_RAW),
            "--speaker", SPEAKER,
            "--stress", str(stress),
            "--no-check",
            "--pitch", "1.0",
            "--tempo", "1.0",
            "--kbps", str(VOICE_KBPS),
        ]
        log("[voice] синтез Silero: " + " ".join(cmd))
        rc = subprocess.call(cmd)
        if rc != 0:
            raise SystemExit("voice_tool.py завершился с кодом %d" % rc)
    else:
        log("[voice] все клипы уже в %s (для переозвучки --force)" % clips_dir)

    for p in VOICE_DIR.glob("*.mp3"):
        p.unlink()

    manifest = {}
    clips_js = {}
    total_bytes = 0
    for key, text, kind, lid, situation in items:
        src = clips_dir / (hkey(text) + ".mp3")
        if not src.is_file():
            raise SystemExit("Нет клипа для %s: %s" % (key, src))
        data = src.read_bytes()
        if len(data) < 1024:
            raise SystemExit("Клип слишком мал (%d байт): %s" % (len(data), key))
        dst = VOICE_DIR / (key + ".mp3")
        dst.write_bytes(data)
        info = mp3_info(dst)
        total_bytes += len(data)
        entry = {
            "key": key,
            "kind": kind,
            "text": text,
            "file": key + ".mp3",
            "speaker": SPEAKER,
            "duration": info["duration"],
            "bitrateKbps": info["bitrateKbps"],
            "sampleRate": info["sampleRate"],
            "channels": info["channels"],
            "bytes": info["bytes"],
            "sha256": sha256_bytes(data),
        }
        if kind == "line":
            entry["id"] = lid
            entry["situation"] = situation
        manifest[key] = entry
        clips_js[key] = "data:audio/mpeg;base64," + base64.b64encode(data).decode("ascii")

    meta = {
        "version": "m4b-1",
        "character": "Герасим",
        "engine": "Silero TTS v5_ru",
        "speaker": SPEAKER,
        "mode": "natural",
        "processing": "pitch=1.0, tempo=1.0, без сатурации/эквалайзера; обрезка тишины, 80 мс паддинг, нормализация пика 0.89",
        "kbps": VOICE_KBPS,
        "lines": 25,
        "extra": len(EXTRA_PHRASES),
        "count": len(manifest),
        "totalBytes": total_bytes,
        "license": "Silero — некоммерческое использование (см. NOTICE)",
    }
    VOICE_MANIFEST.write_text(json.dumps({"meta": meta, "manifest": manifest}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    write_voice_js(meta, manifest, clips_js)
    log("[voice] готово: %d клипов, %.1f КБ mp3, manifest=%s, js=%s" % (
        len(manifest), total_bytes / 1024.0, VOICE_MANIFEST.name, VOICE_JS.name))


def js_json(obj):
    return json.dumps(obj, ensure_ascii=False, indent=2)


def write_voice_js(meta, manifest, clips_js):
    VOICE_JS.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "/* Голос Герасима (M4-B): Silero v5_ru eugene, натурально. Сгенерировано tools/build_voice_m4.py voice. */",
        "(function (w) {",
        '  "use strict";',
        "  w.FERMA_VOICE = {",
        "    meta: " + js_json(meta).replace("\n", "\n    ") + ",",
        "    manifest: " + js_json(manifest).replace("\n", "\n    ") + ",",
        "    clips: {",
    ]
    keys = list(clips_js.keys())
    for i, k in enumerate(keys):
        tail = "," if i < len(keys) - 1 else ""
        lines.append("      " + json.dumps(k, ensure_ascii=False) + ": " + json.dumps(clips_js[k]) + tail)
    lines += ["    }", "  };", "})(window);", ""]
    VOICE_JS.write_text("\n".join(lines), encoding="utf-8")


# ---------------------------------------------------------------- Пират

def encode_mp3_mono(y, sr, kbps=64):
    import lameenc
    enc = lameenc.Encoder()
    enc.set_bit_rate(kbps)
    enc.set_in_sample_rate(sr)
    enc.set_channels(1)
    enc.set_quality(2)
    pcm = (np.clip(y, -1.0, 1.0) * 32767.0).astype("<i2").tobytes()
    return enc.encode(pcm) + enc.flush()


def build_dog():
    import librosa
    import soundfile as sf

    DOG_DIR.mkdir(parents=True, exist_ok=True)
    for p in DOG_DIR.glob("*.mp3"):
        p.unlink()

    SR = 44100
    manifest = {}
    clips_js = {}
    total_bytes = 0
    for key, source_file, category, start, end, target_db, desc in DOG_SPECS:
        src_path = DOG_SRC / source_file
        if not src_path.is_file():
            raise SystemExit("Нет исходника: " + str(src_path))
        if source_file not in DOG_SOURCES:
            raise SystemExit("Нет метаданных источника для " + source_file)
        author, source_url, preview_url = DOG_SOURCES[source_file]
        y, sr = sf.read(str(src_path), always_2d=False)
        if y.ndim > 1:
            y = y.mean(axis=1)
        y = y.astype(np.float32)
        dur_src = len(y) / float(sr)
        if end is None or end > dur_src:
            end = dur_src
        a = max(0, int(round(start * sr)))
        b = min(len(y), int(round(end * sr)))
        seg = y[a:b].copy()
        if sr != SR:
            seg = librosa.resample(seg, orig_sr=sr, target_sr=SR).astype(np.float32)
        seg = seg - float(np.mean(seg))
        # плавные края (20/40 мс), без изменения тона
        fi = min(len(seg), int(0.020 * SR))
        fo = min(len(seg), int(0.040 * SR))
        if fi > 0:
            seg[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32) ** 2
        if fo > 0:
            seg[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32) ** 2
        # только выравнивание громкости: RMS к цели, пик <= 0.92
        rms = float(np.sqrt(np.mean(seg ** 2))) + 1e-9
        gain = (10.0 ** (target_db / 20.0)) / rms
        seg = seg * gain
        peak = float(np.max(np.abs(seg))) + 1e-9
        if peak > 0.92:
            seg = seg * (0.92 / peak)
        peak_after = float(np.max(np.abs(seg)))
        rms_after = float(np.sqrt(np.mean(seg ** 2)))
        mp3 = encode_mp3_mono(seg, SR, VOICE_KBPS)
        if len(mp3) < 1024:
            raise SystemExit("Клип слишком мал: " + key)
        dst = DOG_DIR / (key + ".mp3")
        dst.write_bytes(mp3)
        info = mp3_info(dst)
        total_bytes += len(mp3)
        manifest[key] = {
            "key": key,
            "category": category,
            "description": desc,
            "file": key + ".mp3",
            "sourceFile": source_file,
            "sourceUrl": source_url,
            "previewUrl": preview_url,
            "author": author,
            "license": "CC0 1.0",
            "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
            "trim": {"start": round(start, 2), "end": round(end, 2)},
            "duration": info["duration"],
            "bitrateKbps": info["bitrateKbps"],
            "sampleRate": info["sampleRate"],
            "channels": info["channels"],
            "bytes": info["bytes"],
            "sha256": sha256_bytes(mp3),
            "rmsDb": round(20.0 * np.log10(rms_after + 1e-9), 1),
            "peakDb": round(20.0 * np.log10(peak_after + 1e-9), 1),
        }
        clips_js[key] = "data:audio/mpeg;base64," + base64.b64encode(mp3).decode("ascii")

    cats = {}
    for e in manifest.values():
        cats[e["category"]] = cats.get(e["category"], 0) + 1
    meta = {
        "version": "m4b-1",
        "character": "Пират",
        "count": len(manifest),
        "categories": {c: cats.get(c, 0) for c in CATEGORY_ORDER},
        "kbps": VOICE_KBPS,
        "sampleRate": 44100,
        "totalBytes": total_bytes,
        "license": "CC0 1.0 (Freesound, см. voice/dog_ready/NOTICE.md)",
        "processing": "фрагмент, DC-фильтр, плавные края, RMS-нормализация; без смены тона/питча",
    }
    DOG_MANIFEST.write_text(json.dumps({"meta": meta, "manifest": manifest}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    write_dog_js(meta, manifest, clips_js)
    write_dog_notice(manifest)
    log("[dog] готово: %d клипов, %.1f КБ mp3, категории %s" % (len(manifest), total_bytes / 1024.0, meta["categories"]))


def write_dog_js(meta, manifest, clips_js):
    DOG_JS.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "/* Звуки Пирата (M4-B): CC0 1.0 (Freesound), см. voice/dog_ready/NOTICE.md. Сгенерировано tools/build_voice_m4.py dog. */",
        "(function (w) {",
        '  "use strict";',
        "  w.FERMA_DOG = {",
        "    meta: " + js_json(meta).replace("\n", "\n    ") + ",",
        "    manifest: " + js_json(manifest).replace("\n", "\n    ") + ",",
        "    clips: {",
    ]
    keys = list(clips_js.keys())
    for i, k in enumerate(keys):
        tail = "," if i < len(keys) - 1 else ""
        lines.append("      " + json.dumps(k) + ": " + json.dumps(clips_js[k]) + tail)
    lines += ["    }", "  };", "})(window);", ""]
    DOG_JS.write_text("\n".join(lines), encoding="utf-8")


def write_dog_notice(manifest):
    rows = []
    for key in sorted(manifest, key=lambda k: (CATEGORY_ORDER.index(manifest[k]["category"]), k)):
        e = manifest[key]
        rows.append("| %s | %s | %s | %s | CC0 1.0 | %s | %s–%s с |" % (
            key + ".mp3", e["category"], e["sourceFile"], e["author"], e["sourceUrl"],
            e["trim"]["start"], e["trim"]["end"]))
    text = """# NOTICE (черновик) — звуки Пирата, M4-B

Проект: **GAMES / Ферма Герасима**. Обработано: 30.12.2026 из 23 CC0-файлов M4-A (`voice/dog/`, Freesound).

Все использованные ниже звуки — **Freesound, Creative Commons CC0 1.0**
(https://creativecommons.org/publicdomain/zero/1.0/): можно копировать, резать, изменять и использовать
в любых целях без разрешения автора и без обязательной атрибуции. Атрибуция приведена из уважения к авторам.
Исходные MP3 — HQ-превью Freesound (~128 кбит/с, публичный CDN), скачаны 30.12.2026 (см. `voice/dog/SOURCES.md`).

Обработка M4-B (`tools/build_voice_m4.py dog`): выбранный фрагмент, удаление DC, плавные края 20/40 мс,
выравнивание громкости (RMS-цель по категории, пик ≤ 0.92), mono 44.1 кГц MP3 64 кбит/с.
Тон, питч и темп не менялись; человеческой речи нет — только собачьи звуки.

| готовый файл | категория | исходник | автор | лицензия | страница | фрагмент |
|---|---|---|---|---|---|---|
%s

Итого: **16 клипов** (16 исходных файлов из 23; остальные 7 — запас/дубли категорий, не использованы).
Для итогового NOTICE проекта (M4-D) скопировать таблицу и строку про Silero:
Silero TTS v5_ru (голос eugene) — некоммерческая лицензия модели, см. https://github.com/snakers4/silero-models .
""" % "\n".join(rows)
    (DOG_DIR / "NOTICE.md").write_text(text, encoding="utf-8")


# ---------------------------------------------------------------- проверка

def check_all():
    items = voice_phrase_list()
    problems = []
    if not VOICE_MANIFEST.is_file():
        problems.append("нет voice/gerasim/manifest.json")
    else:
        vm = json.loads(VOICE_MANIFEST.read_text(encoding="utf-8"))
        man = vm.get("manifest", {})
        for key, text, kind, _, _ in items:
            e = man.get(key)
            if not e:
                problems.append("voice: нет записи " + key)
                continue
            if e.get("text") != text:
                problems.append("voice: текст не совпадает у " + key)
            p = VOICE_DIR / e.get("file", "")
            if not p.is_file():
                problems.append("voice: нет файла " + str(p))
            elif sha256_bytes(p.read_bytes()) != e.get("sha256"):
                problems.append("voice: sha256 не совпадает у " + key)
            if e.get("speaker") != SPEAKER:
                problems.append("voice: speaker != eugene у " + key)
    if not DOG_MANIFEST.is_file():
        problems.append("нет voice/dog_ready/manifest.json")
    else:
        dm = json.loads(DOG_MANIFEST.read_text(encoding="utf-8"))
        man = dm.get("manifest", {})
        if not (15 <= len(man) <= 20):
            problems.append("dog: клипов %d (нужно 15–20)" % len(man))
        cats = {}
        for key, e in man.items():
            cats[e.get("category")] = cats.get(e.get("category"), 0) + 1
            for field in ("sourceFile", "sourceUrl", "author", "license", "file"):
                if not e.get(field):
                    problems.append("dog: пустое поле %s у %s" % (field, key))
            if e.get("license") != "CC0 1.0":
                problems.append("dog: лицензия не CC0 у " + key)
            if not (DOG_SRC / e.get("sourceFile", "")).is_file():
                problems.append("dog: нет исходника " + str(e.get("sourceFile")))
            p = DOG_DIR / e.get("file", "")
            if not p.is_file():
                problems.append("dog: нет файла " + str(p))
            elif sha256_bytes(p.read_bytes()) != e.get("sha256"):
                problems.append("dog: sha256 не совпадает у " + key)
        for c in CATEGORY_ORDER:
            if c not in cats:
                problems.append("dog: нет категории " + c)
    forbidden = "speech" + "Synthesis"
    for js in (VOICE_JS, DOG_JS, ROOT / "src" / "audio" / "audio.js"):
        if not js.is_file():
            problems.append("нет " + str(js))
        elif forbidden in js.read_text(encoding="utf-8"):
            problems.append(js.name + ": найдена ссылка на синтез речи браузера")
    if problems:
        for p in problems:
            log("CHECK FAIL: " + p)
        raise SystemExit(1)
    log("CHECK OK: голос %d фраз, собака %d клипов" % (len(items), len(json.loads(DOG_MANIFEST.read_text(encoding="utf-8"))["manifest"])))


def main():
    ap = argparse.ArgumentParser(description="M4-B сборка голоса Герасима и звуков Пирата")
    ap.add_argument("mode", choices=["voice", "dog", "all", "check"])
    ap.add_argument("--force", action="store_true", help="переозвучить все фразы заново")
    ap.add_argument("--voicekit", default=None, help="папка voicekit (или переменная окружения FERMA_VOICEKIT)")
    args = ap.parse_args()
    if args.mode in ("voice", "all"):
        resolve_voicekit(args.voicekit)
        build_voice(force=args.force)
    if args.mode in ("dog", "all"):
        build_dog()
    if args.mode in ("check", "all"):
        check_all()


if __name__ == "__main__":
    main()
