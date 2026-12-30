#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""M7-VOICE: сбор реальных текстов заданий, подсказок и фрагментов из генераторов.

Запуск:
  python tools/collect_voice_tasks.py [--seeds 5000] [--browser <chrome.exe>]

Открывает tools/voice_tasks_harness.html в Chrome/Edge headless, где загружены
настоящие генераторы src/content/* и речевой планировщик src/audio/voice_plan.js,
и записывает в voice/gerasim_tasks/:
  full_prompts.json  — единый список prompt-текстов упражнений с ≤20 вариантами;
  full_spoken.json   — {prompt: произносимый текст} (после нормализатора);
  chunks_prompts.json — статические фрагменты (из заданий chunked и подсказок);
  nums_prompts.json  — числительные 0–100 по падежам + формы fem/neut;
  collect_meta.json  — сводка (сколько упражнений/текстов/фрагментов).
Никаких путей voicekit/браузера не зашито: браузер берётся из --browser или
FERMA_BROWSER, иначе ищется Chrome/Edge в стандартных местах.
"""
import argparse
import functools
import html as html_lib
import http.server
import json
import os
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "voice" / "gerasim_tasks"
HARNESS = "tools/voice_tasks_harness.html"


def find_browser(cli=None):
    candidates = []
    if cli:
        candidates.append(cli)
    env = os.environ.get("FERMA_BROWSER")
    if env:
        candidates.append(env)
    candidates += [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ]
    for c in candidates:
        if c and Path(c).is_file():
            return c
    raise SystemExit("Не найден Chrome или Edge. Укажите --browser или переменную FERMA_BROWSER.")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):  # noqa: A003
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    ap = argparse.ArgumentParser(description="Сбор текстов озвучки M7-VOICE из генераторов")
    ap.add_argument("--seeds", type=int, default=5000, help="сколько seed на упражнение (по умолчанию 5000)")
    ap.add_argument("--browser", default=None, help="путь к Chrome/Edge (или FERMA_BROWSER)")
    args = ap.parse_args()

    handler = functools.partial(QuietHandler, directory=str(ROOT))
    socketserver.TCPServer.allow_reuse_address = True

    class Server(socketserver.ThreadingTCPServer):
        daemon_threads = True
        allow_reuse_address = True

    httpd = Server(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = "http://127.0.0.1:%d/%s?n=%d" % (port, HARNESS, args.seeds)
    tmp = tempfile.mkdtemp(prefix="ferma_m7_")
    try:
        cmd = [
            find_browser(args.browser),
            "--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run",
            "--disable-extensions", "--hide-scrollbars", "--disable-background-networking",
            "--user-data-dir=" + tmp, "--virtual-time-budget=300000", "--dump-dom", url,
        ]
        proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=900)
        dom = proc.stdout.decode("utf-8", errors="replace")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
        httpd.shutdown()

    i = dom.find("OKJSON:")
    if i < 0:
        j = dom.find("ERR:")
        raise SystemExit(("Ошибка сбора: " + dom[j:j + 3000]) if j >= 0 else "Ошибка сбора: нет ответа стенда")
    start = i + len("OKJSON:")
    end = dom.find("</pre>", start)
    data = json.loads(html_lib.unescape(dom[start:end]))

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "full_prompts.json").write_text(
        json.dumps(data["full_prompts"], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT / "full_spoken.json").write_text(
        json.dumps(data["full_spoken"], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT / "chunks_prompts.json").write_text(
        json.dumps(data["chunks"], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT / "nums_prompts.json").write_text(
        json.dumps(data["nums"], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT / "collect_meta.json").write_text(
        json.dumps(data["meta"], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    m = data["meta"]
    print("Сбор M7-VOICE готов:")
    print("  seed на упражнение: %d" % m["seeds"])
    print("  упражнений full/chunked: %d / %d" % (m["fullExercises"], m["chunkedExercises"]))
    print("  полных prompt (уникальных / вхождений): %d / %d" % (m["fullPromptsUnique"], m["fullPromptOccurrences"]))
    print("  фрагментов chunks: %d" % m["chunks"])
    print("  числительных nums: %d" % m["nums"])
    print("  файлы: %s" % OUT)
    return 0


if __name__ == "__main__":
    sys.exit(main())
