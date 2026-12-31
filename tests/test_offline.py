#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Офлайн/PWA-проверка «Фермы Герасима» (M4-D).

1) Статические проверки: manifest.webmanifest, sw.js, index.html (ссылки, регистрация SW,
   отсутствие внешних адресов и speechSynthesis), согласованность NOTICE и SOURCES.
2) Реальный прогон в Chrome headless через CDP (websocket-client):
   - сайт по http://127.0.0.1:PORT, service worker установлен, index.html в Cache Storage;
   - сохранение игры в localStorage;
   - сервер выключается, страница перезагружается — меню рисуется из кеша, сохранение на месте;
   - обновление: новая версия sw.js + новый index.html -> старый кеш удалён, новый активен,
     localStorage-сохранение не стёрто, страница обновлена.
Запуск: python tests/test_offline.py [--static-only]
"""
import functools
import http.server
import json
import os
import re
import shutil
import socketserver
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "index.html"
MANIFEST = ROOT / "manifest.webmanifest"
SW = ROOT / "sw.js"
ICONS = ROOT / "assets" / "icons"
NOTICE = ROOT / "voice" / "dog_ready" / "NOTICE.md"
SOURCES = ROOT / "voice" / "dog" / "SOURCES.md"

CACHE_PREFIX = "ferma-gerasim-"
SW_BASE_VERSION = "4.2.1"
PRECACHE_EXPECTED = [
    "./",
    "./index.html",
    "./manifest.webmanifest",
    "./assets/icons/icon-192.png",
    "./assets/icons/icon-512.png",
]


def find_browser():
    candidates = []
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
    return None


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):  # noqa: A003
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def start_server(directory):
    handler = functools.partial(QuietHandler, directory=str(directory))

    class Server(socketserver.ThreadingTCPServer):
        daemon_threads = True
        allow_reuse_address = True

        def handle_error(self, request, client_address):
            exc = sys.exc_info()[1]
            if isinstance(exc, (ConnectionResetError, ConnectionAbortedError, BrokenPipeError)):
                return
            super().handle_error(request, client_address)

    httpd = Server(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def stop_server(httpd):
    try:
        httpd.shutdown()
    except Exception:  # noqa: BLE001
        pass
    try:
        httpd.server_close()
    except Exception:  # noqa: BLE001
        pass


def png_size(path):
    try:
        data = path.read_bytes()[:24]
        if data[:8] != b"\x89PNG\r\n\x1a\n":
            return None
        return struct.unpack(">II", data[16:24])
    except Exception:  # noqa: BLE001
        return None


def check_notice_sources(problems):
    if not NOTICE.is_file() or not SOURCES.is_file():
        problems.append("офлайн: нет voice/dog_ready/NOTICE.md или voice/dog/SOURCES.md")
        return
    notice = NOTICE.read_text(encoding="utf-8", errors="replace")
    sources = SOURCES.read_text(encoding="utf-8", errors="replace")
    urls = re.findall(r"https://freesound\.org/people/[A-Za-z0-9_]+/sounds/\d+/", notice)
    if len(set(urls)) != 16:
        problems.append("офлайн: в NOTICE.md ожидались 16 уникальных ссылок Freesound, найдено " + str(len(set(urls))))
    missing = [u for u in set(urls) if u not in sources]
    if missing:
        problems.append("офлайн: ссылки NOTICE отсутствуют в SOURCES.md: " + ", ".join(sorted(missing)[:3]))
    authors = set()
    for line in notice.splitlines():
        if line.startswith("| ") and "CC0 1.0" in line:
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if len(cells) >= 4:
                authors.add(cells[3])
    if len(authors) < 12:
        problems.append("офлайн: в NOTICE.md подозрительно мало авторов: " + str(len(authors)))



def check_license_assets(problems, root=ROOT):
    """M11-B (ревью №8): LICENSE-ASSETS покрывает все ассеты сборки и число клипов банка."""
    root = Path(root)
    lic_path = root / "LICENSE-ASSETS"
    build_path = root / "tools" / "build.py"
    if not lic_path.is_file():
        problems.append("офлайн: нет LICENSE-ASSETS")
        return
    if not build_path.is_file():
        problems.append("офлайн: нет tools/build.py")
        return
    lic = lic_path.read_text(encoding="utf-8", errors="replace")
    try:
        import importlib.util
        spec = importlib.util.spec_from_file_location("ferma_build_offline", str(build_path))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        assets = list(mod.ASSETS)
    except Exception as exc:  # noqa: BLE001
        problems.append("офлайн: не удалось прочитать ASSETS из tools/build.py: " + str(exc))
        return
    missing = [rel for _key, rel, _mime in assets if rel not in lic]
    if missing:
        problems.append("LICENSE-ASSETS: не упомянуты ассеты сборки: " + ", ".join(missing[:6]) + (" (+%d)" % (len(missing) - 6) if len(missing) > 6 else ""))
    tasks_manifest = root / "voice" / "gerasim_tasks" / "manifest.json"
    base_manifest = root / "voice" / "gerasim" / "manifest.json"
    try:
        tasks = json.loads(tasks_manifest.read_text(encoding="utf-8"))
        base = json.loads(base_manifest.read_text(encoding="utf-8"))
        n_tasks = len(tasks.get("manifest") or {})
        n_base = len(base.get("manifest") or {})
    except Exception as exc:  # noqa: BLE001
        problems.append("офлайн: не удалось прочитать манифесты голоса: " + str(exc))
        return
    if n_tasks <= 0:
        problems.append("voice/gerasim_tasks/manifest.json пуст")
        return
    if ("(" + str(n_tasks) + " клипов") not in lic:
        problems.append("LICENSE-ASSETS: число клипов банка заданий не совпадает с manifest.json (" + str(n_tasks) + ")")
    if ("всего " + str(n_tasks + n_base) + " клипов") not in lic:
        problems.append("LICENSE-ASSETS: общее число клипов не совпадает с манифестами (" + str(n_tasks + n_base) + ")")
    if "225 упражнений" not in lic:
        problems.append("LICENSE-ASSETS: не указано 225 упражнений")


def static_checks(problems, root=ROOT):
    root = Path(root)
    manifest_path = root / "manifest.webmanifest"
    sw_path = root / "sw.js"
    index_path = root / "index.html"

    for p, label in ((manifest_path, "manifest.webmanifest"), (sw_path, "sw.js"), (index_path, "index.html")):
        if not p.is_file():
            problems.append("офлайн: нет файла " + label + " в корне проекта")

    if manifest_path.is_file():
        try:
            man = json.loads(manifest_path.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            problems.append("офлайн: manifest.webmanifest не разбирается как JSON: " + str(exc))
            man = {}
        if man:
            if man.get("name") != "Ферма Герасима":
                problems.append("manifest: name должен быть «Ферма Герасима»")
            for key in ("short_name", "start_url", "scope", "display", "background_color", "theme_color"):
                if not man.get(key):
                    problems.append("manifest: нет поля " + key)
            if man.get("start_url") != "./" or man.get("scope") != "./":
                problems.append("manifest: start_url и scope должны быть ./")
            if man.get("display") != "fullscreen":
                problems.append("manifest: display должен быть fullscreen")
            icons = man.get("icons") or []
            sizes = {}
            for ic in icons:
                sizes[str(ic.get("sizes"))] = ic.get("src")
            for size, w in (("192x192", 192), ("512x512", 512)):
                src = sizes.get(size)
                if not src:
                    problems.append("manifest: нет иконки " + size)
                    continue
                icon_path = root / src
                if not icon_path.is_file():
                    problems.append("manifest: файл иконки не найден: " + src)
                    continue
                dims = png_size(icon_path)
                if dims != (w, w):
                    problems.append("manifest: иконка " + src + " имеет размер " + str(dims) + ", ожидалось " + str((w, w)))

    if sw_path.is_file():
        sw = sw_path.read_text(encoding="utf-8", errors="replace")
        if CACHE_PREFIX not in sw:
            problems.append("sw.js: нет версионированного имени кеша " + CACHE_PREFIX + "...")
        if 'var CACHE_VERSION = "' + SW_BASE_VERSION + '"' not in sw:
            problems.append("sw.js: нет базовой версии кеша " + SW_BASE_VERSION)
        for entry in PRECACHE_EXPECTED:
            if ('"' + entry + '"') not in sw:
                problems.append("sw.js: нет precache-записи " + entry)
        for needle, label in (
            ('addEventListener("install"', "install"),
            ('addEventListener("activate"', "activate"),
            ('addEventListener("fetch"', "fetch"),
            ("cache.addAll", "addAll (неполный пакет не активируется)"),
            ("skipWaiting", "skipWaiting"),
            ("clients.claim", "clients.claim"),
            ("caches.keys", "caches.keys"),
            ("caches.delete", "caches.delete"),
            ("request.mode === \"navigate\"", "network-first для навигации"),
            ("caches.match(\"./index.html\")", "fallback на index.html"),
            ("waitForCache(event, putInCache(\"./index.html\", response))", "запись навигации удерживается event.waitUntil"),
        ):
            if needle not in sw:
                problems.append("sw.js: нет " + label + " (" + needle + ")")
        if re.search(r"https?://", sw):
            problems.append("sw.js: найдена внешняя ссылка (должен быть только локальный кеш)")
        if "localStorage" in sw:
            problems.append("sw.js: не должен обращаться к localStorage (сохранение не перехватывается)")

    if index_path.is_file():
        html = index_path.read_text(encoding="utf-8", errors="replace")
        for needle, label in (
            ('<link rel="manifest" href="manifest.webmanifest">', "ссылка на manifest"),
            ('<meta name="theme-color"', "meta theme-color"),
            ('rel="apple-touch-icon"', "apple-touch-icon"),
            ("assets/icons/icon-192.png", "иконка 192 в разметке"),
            ('proto === "http:" || proto === "https:"', "регистрация SW только на http/https"),
            ('navigator.serviceWorker.register("./sw.js")', "регистрация sw.js"),
        ):
            if needle not in html:
                problems.append("index.html: нет " + label)
        if "speechSynthesis" in html or "SpeechSynthesisUtterance" in html:
            problems.append("index.html: найден speechSynthesis (должен быть удалён)")
        if re.search(r'(?:src|href)\s*=\s*["\']\s*https?://', html, re.I):
            problems.append("index.html: найдена внешняя ссылка src/href")
        if re.search(r"<script[^>]+\bsrc\s*=", html, re.I):
            problems.append("index.html: найден внешний <script src=...>")
    check_notice_sources(problems)
    check_license_assets(problems, root)


# ---------- CDP ----------

def free_port():
    import socket
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def http_json(url, timeout=5):
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(url, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


class CDP:
    def __init__(self, ws_url):
        import websocket  # websocket-client
        self._ws_mod = websocket
        self.ws = websocket.create_connection(
            ws_url, timeout=30, suppress_origin=True,
            http_proxy_host=None, http_proxy_port=None,
        )
        self._id = 0

    def close(self):
        try:
            self.ws.close()
        except Exception:  # noqa: BLE001
            pass

    def send(self, method, params=None, timeout=30):
        self._id += 1
        mid = self._id
        self.ws.send(json.dumps({"id": mid, "method": method, "params": params or {}}))
        deadline = time.time() + timeout
        while time.time() < deadline:
            raw = self.ws.recv()
            if not raw:
                raise RuntimeError("CDP: пустой ответ на " + method)
            msg = json.loads(raw)
            if msg.get("id") == mid:
                if "error" in msg:
                    raise RuntimeError("CDP " + method + ": " + json.dumps(msg["error"], ensure_ascii=False))
                return msg.get("result", {})
        raise TimeoutError("CDP: таймаут " + method)

    def evaluate(self, expr, await_promise=True, timeout=30):
        res = self.send("Runtime.evaluate", {
            "expression": expr,
            "awaitPromise": await_promise,
            "returnByValue": True,
        }, timeout=timeout)
        if "exceptionDetails" in res:
            raise RuntimeError("JS-исключение: " + json.dumps(res["exceptionDetails"], ensure_ascii=False)[:600])
        return res.get("result", {}).get("value")

    def wait_js(self, expr, timeout=20, interval=0.25):
        deadline = time.time() + timeout
        last_err = None
        while time.time() < deadline:
            try:
                val = self.evaluate(expr)
                if val:
                    return val
                last_err = None
            except Exception as exc:  # noqa: BLE001
                last_err = str(exc)
            time.sleep(interval)
        raise TimeoutError("не дождались условия за " + str(timeout) + " с" + (": " + last_err if last_err else ""))


class BrowserSession:
    def __init__(self, browser, url, width=1280, height=720):
        self.browser = browser
        self.tmp = tempfile.mkdtemp(prefix="ferma_m4_chrome_")
        self.debug_port = free_port()
        self.proc = None
        self.cdp = None
        self.url = url
        self.width = width
        self.height = height

    def __enter__(self):
        cmd = [
            self.browser,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--disable-extensions",
            "--no-first-run",
            "--disable-background-networking",
            "--disable-features=Translate,MediaRouter",
            "--user-data-dir=" + self.tmp,
            "--remote-debugging-port=" + str(self.debug_port),
            "--remote-allow-origins=*",
            "--window-size=" + str(self.width) + "," + str(self.height),
            self.url,
        ]
        self.proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        deadline = time.time() + 30
        ws_url = None
        while time.time() < deadline:
            if self.proc.poll() is not None:
                raise RuntimeError("Chrome завершился раньше времени (код " + str(self.proc.returncode) + ")")
            try:
                targets = http_json("http://127.0.0.1:" + str(self.debug_port) + "/json/list")
                for t in targets:
                    if t.get("type") == "page" and t.get("webSocketDebuggerUrl"):
                        ws_url = t["webSocketDebuggerUrl"]
                        break
                if ws_url:
                    break
            except Exception:  # noqa: BLE001
                pass
            time.sleep(0.2)
        if not ws_url:
            raise RuntimeError("не удалось подключиться к Chrome DevTools")
        self.cdp = CDP(ws_url)
        try:
            self.cdp.send("Runtime.enable")
            self.cdp.send("Page.enable")
        except Exception:  # noqa: BLE001
            pass
        return self

    def __exit__(self, exc_type, exc, tb):
        try:
            if self.cdp:
                self.cdp.close()
        except Exception:  # noqa: BLE001
            pass
        try:
            if self.proc and self.proc.poll() is None:
                self.proc.terminate()
                try:
                    self.proc.wait(timeout=8)
                except Exception:  # noqa: BLE001
                    self.proc.kill()
        except Exception:  # noqa: BLE001
            pass
        shutil.rmtree(self.tmp, ignore_errors=True)


SW_STATE_JS = r"""
(async () => {
  if (!('serviceWorker' in navigator)) return { ok: false, reason: 'no-service-worker' };
  const reg = await navigator.serviceWorker.ready;
  const keys = await caches.keys();
  const found = [];
  for (const k of keys) {
    if (k.indexOf('ferma-gerasim-') !== 0) continue;
    const c = await caches.open(k);
    const idx = await c.match('./index.html');
    const man = await c.match('./manifest.webmanifest');
    found.push({ name: k, index: !!idx, manifest: !!man });
  }
  return {
    ok: !!reg.active,
    state: reg.active ? reg.active.state : null,
    controller: !!navigator.serviceWorker.controller,
    keys: keys,
    caches: found
  };
})()
"""


def save_state_js(expected_coins=5):
    return r"""
(() => {
  const F = window.Ferma;
  const st = F.Storage.defaultState();
  const now = Date.now();
  F.Economy.applyDailyGift(st, now);
  st.owned.hen = 1;
  st.settings.voice = false;
  F.Progress.completeExercise(st, 'n1-01', true, now);
  F.Storage.save(st);
  const loaded = F.Storage.load();
  const raw = window.localStorage.getItem('ferma_gerasim_save_v1');
  const pending = (loaded && Array.isArray(loaded.pendingCoins)) ? loaded.pendingCoins : [];
  const pSum = F.Economy.pendingTotal(loaded);
  const ver = F.Economy.verify(loaded);
  return {
    saved: !!raw,
    coins: loaded.coins,
    hen: loaded.owned ? loaded.owned.hen : null,
    voice: loaded.settings.voice,
    completedA01: !!(loaded.completed && loaded.completed['n1-01']),
    pendingCount: pending.length,
    pendingId: pending.length ? pending[0].id : null,
    pendingAmount: pending.length ? pending[0].amount : null,
    pendingSum: pSum,
    verifyOk: !!(ver && ver.ok),
    ok: loaded.coins === %d && loaded.owned && loaded.owned.hen === 1 && loaded.settings.voice === false &&
        pending.length >= 2 && pending[0].id === 'pc:n1-01:first:1' && pSum === 20 &&
        !!(loaded.completed && loaded.completed['n1-01']) && !!(ver && ver.ok)
  };
})()
""" % expected_coins


def check_offline_live(browser, root, problems):
    httpd = None
    try:
        httpd, port = start_server(root)
        url = "http://127.0.0.1:" + str(port) + "/index.html"
        with BrowserSession(browser, url) as sess:
            cdp = sess.cdp
            cdp.wait_js("!!(window.Ferma && window.Ferma.App && document.querySelector('[data-testid=\"screen-menu\"]'))", 25)
            sw = cdp.wait_js(
                "(" + SW_STATE_JS + ").then(r => (r.ok && r.controller && r.caches.some(c => c.index) && r.caches.some(c => c.manifest)) ? r : null)",
                20)
            if not sw or not sw.get("ok"):
                problems.append("офлайн: service worker не активировался или кеш неполный: " + json.dumps(sw, ensure_ascii=False))
                return
            cache_names = [c["name"] for c in sw["caches"]]
            if not any(n.startswith(CACHE_PREFIX) for n in cache_names):
                problems.append("офлайн: нет кеша с префиксом " + CACHE_PREFIX)
            saved = cdp.evaluate(save_state_js(50))
            if not saved or not saved.get("saved") or not saved.get("ok"):
                problems.append("офлайн: не удалось сохранить состояние в localStorage: " + json.dumps(saved, ensure_ascii=False))
                return

            # Сервер выключаем по-настоящему: сеть для страницы недоступна.
            stop_server(httpd)
            httpd = None
            time.sleep(0.4)

            cdp.evaluate("window.__beforeReload = 1; true")
            try:
                cdp.send("Page.reload", {"ignoreCache": False})
            except Exception:  # noqa: BLE001
                pass
            try:
                cdp.wait_js(
                    "(window.__beforeReload === undefined) && !!document.querySelector('[data-testid=\"screen-menu\"]') && document.title === 'Ферма Герасима'",
                    25)
            except Exception as exc:  # noqa: BLE001
                dom = ""
                try:
                    dom = str(cdp.evaluate("document.documentElement.outerHTML.slice(0, 600)"))[:600]
                except Exception:  # noqa: BLE001
                    pass
                problems.append("офлайн: после выключения сервера страница не открылась из кеша: " + str(exc) + " | " + dom)
                return
            info = cdp.evaluate(r"""
(() => {
  const F = window.Ferma;
  const loaded = F && F.Storage ? F.Storage.load() : null;
  return {
    title: document.title,
    menu: !!document.querySelector('[data-testid="screen-menu"]'),
    bootError: !!document.querySelector('[data-testid="boot-error"]'),
    screenError: !!document.querySelector('[data-testid="screen-error"]'),
    controller: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
    rawSaved: !!window.localStorage.getItem('ferma_gerasim_save_v1'),
    coins: loaded ? loaded.coins : null,
    hen: loaded && loaded.owned ? loaded.owned.hen : null,
    voice: loaded ? loaded.settings.voice : null,
    pendingCount: loaded && Array.isArray(loaded.pendingCoins) ? loaded.pendingCoins.length : null,
    pendingAmount: loaded && loaded.pendingCoins && loaded.pendingCoins.length ? loaded.pendingCoins[0].amount : null,
    pendingSum: loaded && F && F.Economy ? F.Economy.pendingTotal(loaded) : null,
    verifyOk: loaded && F && F.Economy ? !!(F.Economy.verify(loaded) && F.Economy.verify(loaded).ok) : false
  };
})()
""")
            if not info or not info.get("menu") or info.get("bootError") or info.get("screenError"):
                problems.append("офлайн: после перезагрузки без сети меню не отрисовано: " + json.dumps(info, ensure_ascii=False))
            elif (not info.get("rawSaved") or info.get("coins") != 50 or info.get("hen") != 1
                  or info.get("voice") is not False
                  or info.get("pendingCount") < 2
                  or info.get("pendingSum") != 20 or not info.get("verifyOk")):
                problems.append("офлайн: сохранение в localStorage пропало после перезагрузки: " + json.dumps(info, ensure_ascii=False))
            else:
                print("  офлайн: кеш " + ", ".join(cache_names) + "; перезагрузка без сервера — меню из кеша, сохранение (50 монет, курочка, голос выкл, pending-кусочки +20) на месте")

            fetch_probe = cdp.evaluate(r"""
(async () => {
  try {
    const r = await fetch('./manifest.webmanifest?probe=' + Date.now(), { cache: 'no-store' });
    return 'ok:' + r.status;
  } catch (e) {
    return 'failed';
  }
})()
""")
            if fetch_probe == "ok:200":
                problems.append("офлайн: сервер всё ещё отвечает после остановки (проверка недостоверна)")
    except Exception as exc:  # noqa: BLE001
        problems.append("офлайн-прогон не удался: " + str(exc))
    finally:
        if httpd:
            stop_server(httpd)


def make_sw_variant(text, version, extra_comment=""):
    out = text.replace('var CACHE_VERSION = "' + SW_BASE_VERSION + '";', 'var CACHE_VERSION = "' + version + '";')
    if extra_comment:
        out = out + "\n/* " + extra_comment + " */\n"
    return out


def check_update_live(browser, root, problems):
    tmp = tempfile.mkdtemp(prefix="ferma_m4_upd_")
    httpd = None
    try:
        (Path(tmp) / "assets" / "icons").mkdir(parents=True, exist_ok=True)
        shutil.copy2(root / "index.html", Path(tmp) / "index.html")
        shutil.copy2(root / "manifest.webmanifest", Path(tmp) / "manifest.webmanifest")
        for name in ("icon-192.png", "icon-512.png"):
            shutil.copy2(root / "assets" / "icons" / name, Path(tmp) / "assets" / "icons" / name)
        sw_text = (root / "sw.js").read_text(encoding="utf-8")
        (Path(tmp) / "sw.js").write_text(make_sw_variant(sw_text, "test-v1", "v1"), encoding="utf-8")

        httpd, port = start_server(tmp)
        url = "http://127.0.0.1:" + str(port) + "/index.html"
        with BrowserSession(browser, url) as sess:
            cdp = sess.cdp
            cdp.wait_js("!!(window.Ferma && window.Ferma.App && document.querySelector('[data-testid=\"screen-menu\"]'))", 25)
            sw1 = cdp.wait_js(
                "(" + SW_STATE_JS + ").then(r => (r.ok && r.controller && r.caches.some(c => c.name === 'ferma-gerasim-test-v1' && c.index)) ? r : null)",
                20)
            if not sw1:
                problems.append("обновление: первый SW (test-v1) не активировался")
                return
            saved = cdp.evaluate(save_state_js(50))
            if not saved or not saved.get("ok"):
                problems.append("обновление: не удалось сохранить состояние до обновления: " + json.dumps(saved, ensure_ascii=False))
                return

            # Новая версия: другой sw.js (версия кеша + содержимое) и обновлённый index.html.
            (Path(tmp) / "sw.js").write_text(make_sw_variant(sw_text, "test-v2", "v2 update content"), encoding="utf-8")
            idx = (Path(tmp) / "index.html").read_text(encoding="utf-8")
            idx = idx.replace("</body>", "<!-- M4 update v2 -->\n</body>")
            (Path(tmp) / "index.html").write_text(idx, encoding="utf-8")

            cdp.evaluate(r"""
(async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  if (reg) await reg.update();
  return true;
})()
""")
            switched = cdp.wait_js(
                "(" + SW_STATE_JS + ").then(r => (r.caches.some(c => c.name === 'ferma-gerasim-test-v2' && c.index) && !r.caches.some(c => c.name === 'ferma-gerasim-test-v1')) ? r : null)",
                25)
            if not switched:
                st = cdp.evaluate("(" + SW_STATE_JS + ")")
                problems.append("обновление: новый SW (test-v2) не активировался / старый кеш не удалён: " + json.dumps(st, ensure_ascii=False))
                return

            cdp.evaluate("window.__beforeReload = 1; true")
            try:
                cdp.send("Page.reload", {"ignoreCache": False})
            except Exception:  # noqa: BLE001
                pass
            cdp.wait_js(
                "(window.__beforeReload === undefined) && !!document.querySelector('[data-testid=\"screen-menu\"]') && document.documentElement.outerHTML.indexOf('M4 update v2') >= 0",
                25)
            info = cdp.evaluate(r"""
(() => {
  const F = window.Ferma;
  const loaded = F && F.Storage ? F.Storage.load() : null;
  return {
    menu: !!document.querySelector('[data-testid="screen-menu"]'),
    updated: document.documentElement.outerHTML.indexOf('M4 update v2') >= 0,
    rawSaved: !!window.localStorage.getItem('ferma_gerasim_save_v1'),
    coins: loaded ? loaded.coins : null,
    hen: loaded && loaded.owned ? loaded.owned.hen : null,
    voice: loaded ? loaded.settings.voice : null,
    pendingCount: loaded && Array.isArray(loaded.pendingCoins) ? loaded.pendingCoins.length : null,
    pendingAmount: loaded && loaded.pendingCoins && loaded.pendingCoins.length ? loaded.pendingCoins[0].amount : null,
    pendingSum: loaded && F && F.Economy ? F.Economy.pendingTotal(loaded) : null,
    verifyOk: loaded && F && F.Economy ? !!(F.Economy.verify(loaded) && F.Economy.verify(loaded).ok) : false
  };
})()
""")
            keys_now = cdp.evaluate("caches.keys()")
            if not info or not info.get("menu") or not info.get("updated"):
                problems.append("обновление: после активации нового SW страница не обновилась: " + json.dumps(info, ensure_ascii=False))
            elif (not info.get("rawSaved") or info.get("coins") != 50 or info.get("hen") != 1
                  or info.get("voice") is not False
                  or info.get("pendingCount") < 2
                  or info.get("pendingSum") != 20 or not info.get("verifyOk")):
                problems.append("обновление: localStorage-сохранение потеряно: " + json.dumps(info, ensure_ascii=False))
            elif any(k == "ferma-gerasim-test-v1" for k in (keys_now or [])):
                problems.append("обновление: старый кеш test-v1 остался: " + json.dumps(keys_now, ensure_ascii=False))
            else:
                print("  обновление: кеш test-v1 заменён на test-v2, страница v2 открылась, сохранение (50 монет, курочка, голос выкл, pending-кусочки +20) на месте")
    except Exception as exc:  # noqa: BLE001
        problems.append("проверка обновления не удалась: " + str(exc))
    finally:
        if httpd:
            stop_server(httpd)
        shutil.rmtree(tmp, ignore_errors=True)


def run_offline_checks(browser=None, root=ROOT, problems=None):
    """Статические проверки + реальный офлайн/обновление в Chrome (если доступны)."""
    if root is None:
        root = ROOT
    if problems is None:
        problems = []
    print("=== Офлайн/PWA (M4-D) ===")
    static_checks(problems, root)
    print("  статические проверки manifest/sw/index/лицензий: " + ("OK" if not problems else "есть замечания"))
    if not browser:
        print("  браузер не найден — офлайн-прогон пропущен")
        return problems
    try:
        import websocket  # noqa: F401
    except Exception:  # noqa: BLE001
        print("  websocket-client не установлен — реальный CDP-прогон пропущен (только статические проверки)")
        return problems
    check_offline_live(browser, root, problems)
    check_update_live(browser, root, problems)
    return problems


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa: BLE001
        pass
    problems = []
    static_only = "--static-only" in sys.argv
    browser = None if static_only else find_browser()
    run_offline_checks(browser, ROOT, problems)
    print("=== ИТОГ ОФЛАЙН ===")
    if problems:
        for p in problems:
            print("  - " + p)
        print("РЕЗУЛЬТАТ: FAIL")
        return 1
    print("РЕЗУЛЬТАТ: PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
