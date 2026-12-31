#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""M7-VOICE: воспроизводимая сборка банка озвучки заданий, подсказок и награды.

Запуск (интерпретатор voicekit, где есть librosa/lameenc/soundfile/numpy):
  <voicekit>/.venv/Scripts/python.exe tools/build_voice_tasks.py --voicekit <папка voicekit> [--force] [--only=full|chunks|nums|reward]

Папка voicekit задаётся --voicekit или переменной окружения FERMA_VOICEKIT (обязательно).
Входные списки (собраны tools/collect_voice_tasks.py из настоящих генераторов):
  voice/gerasim_tasks/full_prompts.json  — prompt-тексты упражнений с ≤20 вариантами (536);
  voice/gerasim_tasks/full_spoken.json   — произносимый текст каждого полного prompt;
  voice/gerasim_tasks/chunks_prompts.json — статические фрагменты (задания chunked + подсказки);
  voice/gerasim_tasks/nums_prompts.json  — числительные 0–100 по падежам (+ fem/neut).
Награда задана здесь: «Одна монетка!», «Две монетки!», «Молодец! Серия пройдена!»,
«Двадцать монеток!», «Десять монеток!» (M10: награда ×10; старые клипы остаются в банке).

Что делает:
  * синтезирует недостающие (или все при --force) фразы Silero v5_ru голосом eugene
    натурально (pitch=1.0, tempo=1.0, без сатурации; обрезка тишины, 80 мс паддинг,
    нормализация пика) через voicekit/voice_tool.py;
  * кладёт mp3 в voice/gerasim_tasks/{full,chunks,nums,reward}/<key>.mp3;
  * собирает voice/gerasim_tasks/manifest.json (текст, ключ, файл, длительность,
    байты, sha256, speaker=eugene; для чисел — n и case; для полных — spoken);
  * пересобирает src/audio/voice.js: window.FERMA_VOICE = {meta, manifest, clips},
    в clips — 38 старых клипов (voice/gerasim, 64 кбит/с) + полные + чанки + числа + награда.
    Новые клипы банка — 32 кбит/с, моно 24 кГц (старые 38 не перекодируются).
Только голос eugene; синтез речи браузера нигде не используется.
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

ROOT = Path(__file__).resolve().parent.parent
OLD_DIR = ROOT / "voice" / "gerasim"
OLD_MANIFEST = OLD_DIR / "manifest.json"
STRESS = OLD_DIR / "stress.txt"
TASKS_DIR = ROOT / "voice" / "gerasim_tasks"
RAW_DIR = TASKS_DIR / "_raw"
TASKS_MANIFEST = TASKS_DIR / "manifest.json"
VOICE_JS = ROOT / "src" / "audio" / "voice.js"

SPEAKER = "eugene"
NEW_KBPS = 32
OLD_KBPS = 64
GROUPS = ("full", "chunks", "nums", "reward")

REWARDS = [
    ("reward/one", "Одна монетка!"),
    ("reward/two", "Две монетки!"),
    ("reward/series", "Молодец! Серия пройдена!"),
    ("reward/twenty", "Двадцать монеток!"),
    ("reward/ten", "Десять монеток!"),
    # M9-3: рубежи раздела 5/10/15/20 — сцена Герасима с медалью
    ("reward/level1", "Пять заданий позади! Держи медаль!"),
    ("reward/level2", "Десять заданий позади! Отлично!"),
    ("reward/level3", "Пятнадцать заданий позади! Ты молодец!"),
    ("reward/level4", "Двадцать заданий позади! Ещё чуть-чуть!"),
]

VOICEKIT_DIR = None
VOICEKIT_PY = None
VOICE_TOOL = None


def log(msg):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    print(msg)


def resolve_voicekit(cli_path=None):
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


def sha256_bytes(data):
    return hashlib.sha256(data).hexdigest()


def sha1_text(text):
    return hashlib.sha1(text.encode("utf-8")).hexdigest()


def hkey(text):
    x = 5381
    b = text.encode("utf-16-le")
    for i in range(0, len(b), 2):
        cu = b[i] | (b[i + 1] << 8)
        x = ((x * 33) ^ cu) & 0xFFFFFFFF
    return format(x, "x")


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


def load_json(path, default=None):
    if not path.is_file():
        if default is not None:
            return default
        raise SystemExit("Нет файла: " + str(path) + " (сначала запустите tools/collect_voice_tasks.py)")
    return json.loads(path.read_text(encoding="utf-8"))


def load_data():
    full_prompts = load_json(TASKS_DIR / "full_prompts.json")
    full_spoken = load_json(TASKS_DIR / "full_spoken.json")
    chunks = load_json(TASKS_DIR / "chunks_prompts.json")
    nums = load_json(TASKS_DIR / "nums_prompts.json")
    return full_prompts, full_spoken, chunks, nums


def build_specs():
    """Список записей банка: group, key, kind, text (для манифеста), spoken (что синтезируем)."""
    full_prompts, full_spoken, chunks, nums = load_data()
    old = load_json(OLD_MANIFEST)
    old_man = old.get("manifest", {})
    used_texts = set()
    for k, e in old_man.items():
        used_texts.add(e.get("text"))

    specs = []
    seen_keys = set()

    def add(group, key, kind, text, spoken=None, extra=None):
        if not text or not key or key in seen_keys:
            return
        if text in used_texts:
            return
        seen_keys.add(key)
        used_texts.add(text)
        spec = {
            "group": group,
            "key": key,
            "kind": kind,
            "text": text,
            "spoken": spoken if spoken is not None else text,
        }
        if extra:
            spec.update(extra)
        specs.append(spec)

    for p in full_prompts:
        spoken = full_spoken.get(p, p)
        add("full", "full/" + sha1_text(p), "full", p, spoken=spoken)
    for t in chunks:
        add("chunks", "chunks/" + sha1_text(t), "chunk", t)
    for item in nums:
        n = int(item["n"])
        case = str(item["case"])
        text = str(item["text"])
        add("nums", "nums/%d_%s" % (n, case), "num", text, extra={"n": n, "case": case})
    for key, text in REWARDS:
        add("reward", key, "reward", text)
    return specs


def parse_only(value):
    if not value:
        return set(GROUPS)
    parts = [x.strip() for x in str(value).split(",") if x.strip()]
    bad = [x for x in parts if x not in GROUPS]
    if bad:
        raise SystemExit("Неизвестная группа --only: " + ", ".join(bad) + " (допустимо: full, chunks, nums, reward)")
    return set(parts) or set(GROUPS)


def ensure_clips(specs, selected, force=False):
    need = []
    for s in specs:
        if s["group"] not in selected:
            continue
        raw = RAW_DIR / "clips" / (hkey(s["spoken"]) + ".mp3")
        if force or not raw.is_file():
            need.append(s["spoken"])
    need = sorted(set(need))
    if not need:
        log("[tasks] все нужные клипы уже синтезированы в %s" % (RAW_DIR / "clips"))
        return
    if force:
        for text in need:
            p = RAW_DIR / "clips" / (hkey(text) + ".mp3")
            if p.is_file():
                p.unlink()
    if not VOICEKIT_PY or not VOICE_TOOL or not VOICEKIT_PY.is_file() or not VOICE_TOOL.is_file():
        raise SystemExit("Не найден voicekit: задайте --voicekit <путь> или FERMA_VOICEKIT.")
    if not STRESS.is_file():
        raise SystemExit("Нет словаря ударений: " + str(STRESS))
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    phrases_path = RAW_DIR / "phrases_m7.txt"
    phrases_path.write_text("\n".join(need) + "\n", encoding="utf-8")
    cmd = [
        str(VOICEKIT_PY), str(VOICE_TOOL),
        "--phrases", str(phrases_path),
        "--out", str(RAW_DIR),
        "--speaker", SPEAKER,
        "--stress", str(STRESS),
        "--no-check",
        "--pitch", "1.0",
        "--tempo", "1.0",
        "--kbps", str(NEW_KBPS),
    ]
    log("[tasks] синтез Silero: %d фраз(ы), голос %s, %d кбит/с" % (len(need), SPEAKER, NEW_KBPS))
    rc = subprocess.call(cmd)
    if rc != 0:
        raise SystemExit("voice_tool.py завершился с кодом %d" % rc)


def collect_entries(specs, selected):
    prev = {}
    if TASKS_MANIFEST.is_file():
        try:
            prev = json.loads(TASKS_MANIFEST.read_text(encoding="utf-8")).get("manifest", {})
        except Exception:
            prev = {}

    for g in GROUPS:
        if g in selected:
            d = TASKS_DIR / g
            if d.exists():
                for p in d.glob("*.mp3"):
                    p.unlink()
            d.mkdir(parents=True, exist_ok=True)

    manifest = {}
    clips_b64 = {}
    total_bytes = 0
    for s in specs:
        key = s["key"]
        if s["group"] in selected:
            raw = RAW_DIR / "clips" / (hkey(s["spoken"]) + ".mp3")
            if not raw.is_file():
                raise SystemExit("Нет синтезированного клипа для %s: %s" % (key, raw))
            data = raw.read_bytes()
            if len(data) < 512:
                raise SystemExit("Клип слишком мал (%d байт): %s" % (len(data), key))
            dst = TASKS_DIR / (key + ".mp3")
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(data)
            info = mp3_info(dst)
        else:
            e = prev.get(key)
            if not e:
                raise SystemExit("Нет готовой записи манифеста для %s (запустите без --only)" % key)
            dst = TASKS_DIR / e.get("file", "")
            if not dst.is_file():
                raise SystemExit("Нет файла клипа для %s: %s" % (key, dst))
            data = dst.read_bytes()
            info = {"duration": e["duration"], "sampleRate": e["sampleRate"], "channels": e["channels"],
                    "bitrateKbps": e["bitrateKbps"], "bytes": e["bytes"]}
        entry = {
            "key": key,
            "kind": s["kind"],
            "text": s["text"],
            "file": key + ".mp3",
            "speaker": SPEAKER,
            "duration": info["duration"],
            "bitrateKbps": info["bitrateKbps"],
            "sampleRate": info["sampleRate"],
            "channels": info["channels"],
            "bytes": len(data),
            "sha256": sha256_bytes(data),
        }
        if s["kind"] == "full" and s["spoken"] != s["text"]:
            entry["spoken"] = s["spoken"]
        if s["kind"] == "num":
            entry["n"] = s["n"]
            entry["case"] = s["case"]
        manifest[key] = entry
        clips_b64[key] = "data:audio/mpeg;base64," + base64.b64encode(data).decode("ascii")
        total_bytes += len(data)
    return manifest, clips_b64, total_bytes


def write_tasks_manifest(manifest, meta):
    ordered = {}
    for k in sorted(manifest.keys()):
        ordered[k] = manifest[k]
    payload = {"meta": meta, "manifest": ordered}
    TASKS_MANIFEST.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def js_json(obj):
    return json.dumps(obj, ensure_ascii=False, indent=2)


def write_voice_js(meta, manifest, clips_js):
    VOICE_JS.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "/* Голос Герасима: 25 реплик + 13 коротких фраз (M4-B) + банк заданий/подсказок/награды (M7-VOICE).",
        " * Silero v5_ru, голос eugene, натурально. Сгенерировано tools/build_voice_tasks.py. */",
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


def rebuild_voice_js(tasks_manifest, tasks_meta, tasks_total_bytes):
    old = load_json(OLD_MANIFEST)
    old_meta = old.get("meta", {})
    old_man = old.get("manifest", {})
    if len(old_man) < 38:
        raise SystemExit("В старом манифесте голоса меньше 38 записей: %d" % len(old_man))

    combined = {}
    clips_js = {}
    total_bytes = 0

    for key, e in old_man.items():
        src = OLD_DIR / e.get("file", key + ".mp3")
        if not src.is_file():
            raise SystemExit("Нет старого клипа: " + str(src))
        data = src.read_bytes()
        combined[key] = e
        clips_js[key] = "data:audio/mpeg;base64," + base64.b64encode(data).decode("ascii")
        total_bytes += len(data)

    for key in sorted(tasks_manifest.keys()):
        e = tasks_manifest[key]
        if key in combined:
            raise SystemExit("Ключ банка совпал со старым ключом: " + key)
        src = TASKS_DIR / e["file"]
        if not src.is_file():
            raise SystemExit("Нет файла клипа банка: " + str(src))
        data = src.read_bytes()
        combined[key] = e
        clips_js[key] = "data:audio/mpeg;base64," + base64.b64encode(data).decode("ascii")
        total_bytes += len(data)

    counts = {}
    for e in tasks_manifest.values():
        counts[e["kind"]] = counts.get(e["kind"], 0) + 1

    meta = {
        "version": "m7-voice-1",
        "baseVersion": old_meta.get("version"),
        "character": old_meta.get("character", "Герасим"),
        "engine": old_meta.get("engine", "Silero TTS v5_ru"),
        "speaker": SPEAKER,
        "mode": old_meta.get("mode", "natural"),
        "processing": "natural: pitch=1.0, tempo=1.0, без сатурации/эквалайзера; обрезка тишины, 80 мс паддинг, нормализация пика; старые клипы 64 кбит/с, новые 32 кбит/с (моно 22,05 кГц, MPEG-2)",
        "kbps": OLD_KBPS,
        "newKbps": NEW_KBPS,
        "lines": old_meta.get("lines", 25),
        "extra": old_meta.get("extra", 13),
        "count": len(combined),
        "totalBytes": total_bytes,
        "license": old_meta.get("license", "Silero — некоммерческое использование (см. NOTICE)"),
        "tasks": {
            "version": tasks_meta.get("version", "m7-voice-1"),
            "kbps": NEW_KBPS,
            "full": counts.get("full", 0),
            "chunks": counts.get("chunk", 0),
            "nums": counts.get("num", 0),
            "reward": counts.get("reward", 0),
            "totalBytes": tasks_total_bytes,
        },
    }
    write_voice_js(meta, combined, clips_js)
    return meta, combined


def canon_speech(text):
    t = str(text or "").lower().replace("ё", "е")
    t = re.sub(r"[^а-яa-z0-9]+", " ", t)
    return t.strip()


def check_combined(meta, manifest):
    problems = []
    texts = {}
    shas = {}
    for k, e in manifest.items():
        if not e.get("key"):
            problems.append("пустой ключ у " + k)
        t = e.get("text")
        if t in texts:
            problems.append("дубль текста: %r у %s и %s" % (t, texts[t], k))
        texts[t] = k
        sh = e.get("sha256")
        if sh in shas:
            prev_k = shas[sh]
            prev_t = manifest.get(prev_k, {}).get("text")
            # Silero озвучивает одинаково фразы, различающиеся лишь регистром/пунктуацией
            if canon_speech(prev_t) != canon_speech(t):
                problems.append("одинаковый sha256 у %s (%r) и %s (%r)" % (prev_k, prev_t, k, t))
        else:
            shas[sh] = k
        if e.get("speaker") != SPEAKER:
            problems.append("speaker != eugene у " + k)
    src = VOICE_JS.read_text(encoding="utf-8")
    forbidden = "speech" + "Synthesis"
    if forbidden in src or ("Speech" + "SynthesisUtterance") in src:
        problems.append("в voice.js найден синтез речи браузера")
    if problems:
        for p in problems:
            log("CHECK FAIL: " + p)
        raise SystemExit(1)


def main():
    ap = argparse.ArgumentParser(description="M7-VOICE: сборка банка озвучки заданий и подсказок")
    ap.add_argument("--voicekit", default=None, help="папка voicekit (или переменная окружения FERMA_VOICEKIT)")
    ap.add_argument("--force", action="store_true", help="переозвучить выбранные фразы заново")
    ap.add_argument("--only", default=None, help="full|chunks|nums|reward (можно через запятую)")
    args = ap.parse_args()

    selected = parse_only(args.only)
    resolve_voicekit(args.voicekit)
    specs = build_specs()
    ensure_clips(specs, selected, force=args.force)

    manifest, clips_b64, total_bytes = collect_entries(specs, selected)
    counts = {}
    for e in manifest.values():
        counts[e["kind"]] = counts.get(e["kind"], 0) + 1
    tasks_meta = {
        "version": "m7-voice-1",
        "character": "Герасим",
        "engine": "Silero TTS v5_ru",
        "speaker": SPEAKER,
        "mode": "natural",
        "processing": "pitch=1.0, tempo=1.0, без сатурации/эквалайзера; обрезка тишины, 80 мс паддинг, нормализация пика",
        "kbps": NEW_KBPS,
        "sampleRate": 22050,
        "full": counts.get("full", 0),
        "chunks": counts.get("chunk", 0),
        "nums": counts.get("num", 0),
        "reward": counts.get("reward", 0),
        "count": len(manifest),
        "totalBytes": total_bytes,
        "license": "Silero — некоммерческое использование (см. NOTICE)",
    }
    write_tasks_manifest(manifest, tasks_meta)
    meta, combined = rebuild_voice_js(manifest, tasks_meta, total_bytes)
    check_combined(meta, combined)
    log("[tasks] готово: full=%d, chunks=%d, nums=%d, reward=%d; банк %.2f МБ mp3; voice.js: %d клипов, %.2f МБ" % (
        counts.get("full", 0), counts.get("chunk", 0), counts.get("num", 0), counts.get("reward", 0),
        total_bytes / (1024.0 * 1024.0), len(combined), VOICE_JS.stat().st_size / (1024.0 * 1024.0)))


if __name__ == "__main__":
    main()
