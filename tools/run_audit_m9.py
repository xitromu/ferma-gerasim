#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""M9-1: прогон аудита 225 упражнений (tools/audit_m9.html) в Chrome headless.

Пишет сырой JSON в docs/reports/M9_1_audit.json (временный файл отчёта) и печатает сводку.
"""
import argparse
import functools
import html as html_lib
import http.server
import json
import os
import re
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "reports" / "M9_1_audit.json"


def find_browser():
    candidates = [os.environ.get("FERMA_BROWSER", "")]
    candidates += [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    ]
    for c in candidates:
        if c and Path(c).is_file():
            return c
    raise SystemExit("Не найден Chrome/Edge")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rule", type=int, default=200)
    ap.add_argument("--var", type=int, default=200)
    ap.add_argument("--short", type=int, default=50)
    args = ap.parse_args()

    handler = functools.partial(QuietHandler, directory=str(ROOT))
    socketserver.TCPServer.allow_reuse_address = True

    class Server(socketserver.ThreadingTCPServer):
        daemon_threads = True
        allow_reuse_address = True

    httpd = Server(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = "http://127.0.0.1:%d/tools/audit_m9.html?rule=%d&var=%d&short=%d" % (port, args.rule, args.var, args.short)
    tmp = tempfile.mkdtemp(prefix="ferma_audit_")
    try:
        cmd = [find_browser(), "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-extensions",
               "--no-first-run", "--disable-background-networking", "--user-data-dir=" + tmp,
               "--virtual-time-budget=60000", "--dump-dom", url]
        proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=600)
        dom = proc.stdout.decode("utf-8", errors="replace")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
        httpd.shutdown()

    m = re.search(r'<pre[^>]*id="out"[^>]*>', dom)
    if not m:
        raise SystemExit("Нет #out в DOM")
    start = m.end()
    end = dom.find("</pre>", start)
    body = html_lib.unescape(re.sub(r"<[^>]+>", "", dom[start:end] if end != -1 else "")).strip()
    if body.startswith("ERR") or body == "RUNNING":
        raise SystemExit("Аудит не выполнен: " + body[:2000])
    data = json.loads(body)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print("summary:", json.dumps(data["summary"], ensure_ascii=False))
    print("missing:", data["missingIds"])
    print("violations (%d):" % len(data["violationIds"]))
    for row in data["exercises"]:
        if row["violation"]:
            print("  %s [%s] %s :: %s" % (row["id"], row["varMode"], row["title"], "; ".join(row["ruleProblems"])))
    print("lowVar (<5 uniq50) (%d):" % len(data["lowVarIds"]))
    for row in data["exercises"]:
        if row["uniq50"] < 5:
            print("  %s [%s] %s :: uniq50=%d uniq200=%d" % (row["id"], row["varMode"], row["title"], row["uniq50"], row["uniq200"]))
    print("dupCard labels (не ошибка, просто информация) (%d): %s" % (len(data.get("dupCardIds") or []), ", ".join(data.get("dupCardIds") or [])))
    print("written:", OUT)
    bad = bool(data.get("missingIds")) or bool(data.get("violationIds")) or bool(data.get("lowVarIds"))
    if bad:
        print("АУДИТ НЕ ПРОЙДЕН: missing=%d violations=%d lowVar=%d" % (
            len(data.get("missingIds") or []), len(data.get("violationIds") or []), len(data.get("lowVarIds") or [])))
        return 1
    print("АУДИТ ПРОЙДЕН: нарушений нет, низкой вариативности нет")
    return 0


if __name__ == "__main__":
    sys.exit(main())
