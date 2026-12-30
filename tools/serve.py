#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Локальный статический сервер для проверки index.html по HTTP (без внешних пакетов)."""
import argparse
import functools
import http.server
import socketserver
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):  # noqa: D401 — запрет кеша при проверках
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):  # тише в консоли
        pass


def main() -> int:
    parser = argparse.ArgumentParser(description="Локальный сервер «Фермы Герасима»")
    parser.add_argument("--port", type=int, default=8080)
    parser.add_argument("--dir", default=str(ROOT))
    args = parser.parse_args()
    handler = functools.partial(Handler, directory=args.dir)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(("127.0.0.1", args.port), handler) as httpd:
        print("Ферма Герасима: http://127.0.0.1:" + str(args.port) + "/index.html")
        print("Остановить: Ctrl+C")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
