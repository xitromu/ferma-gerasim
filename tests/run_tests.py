#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Прогон всех тестов M1+M2+M3+M4 «Фермы Герасима» в Chrome/Edge headless.

Делает четыре вещи:
  1) проверяет детерминированную сборку index.html (два запуска tools/build.py -> одинаковый SHA-256);
  2) поднимает локальный http.server на свободном порту и запускает tests/test_runner.html;
  3) открывает собранный index.html по http:// и file:// и проверяет, что меню отрисовалось без ошибок.

Код возврата 0 — только если все тесты PASS и нет JS-исключений.
Внешние пакеты не нужны (только стандартная библиотека Python 3.11).
"""
import functools
import hashlib
import html as html_lib
import http.server
import os
import re
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "index.html"
BUILD = ROOT / "tools" / "build.py"

# M4-D: полный прогон M1+M2+M3+аудио+M4 (ядро 31, контент 17, движки 42, загон 31,
# mult 11, mixed 19, m2_catalog 40, m3_catalog 19, care 44, zones 43? — итог прежних 278
# + 13 тестов M4-B audio + 13 тестов M4-D интеграции + 5 тестов M4-F = 309;
# M5-F: +1 тест движка (bubbles с длинными подписями e-01) = 310;
# M7-VIS: +10 тестов = 320? — фактически 331 после M7-MAP/M7-VOICE/M7-VIS;
# M7-F: +5 тестов (W3 без зачёркнутых, countAlong в разделе «в», таймер подарка,
#        plan без data, составные числительные ж.р.) = 336;
# M8-B: +8 тестов (микс f по открытым разделам, непрерывные серии без экрана итога,
#        приз/care, слияние pending-монеток, физика/red motion, ANIMAL_SCALE, эмблема) = 352.
# M10: +6 тестов (разложение награды 10/20, сбор кусочков в любом порядке без потерь/дублей,
#        падение→удар→разлёт→плавание в DOM, reduced motion, слияния 5+5/2×5/5+2, масштаб ×10 и демо-сохранения) = 365.
# M9-2: +8 тестов раскладки (загон/зона/меню/разделы/магазин/альбом/задание/fallback) = 373.
# M9-3: +12 тестов (темы/маскоты 225, маскот в ExerciseUI, 225×1280 и 225×390 без переполнений,
#        Пират run/peek/reduced, счётчик/вероятность/приз, сцена Герасима+медали 5/10/15/20/25/повтор,
#        storage/альбом/меню, празднования, фишки движков, голос рубежей) = 385.
# M11-A: +9 тестов (лимит частей 50 и целостность pending, 300 записей/reduced motion, упаковка >1000,
#        слабый дрейф без магнетизма, зона плавания/модалка, ≤12 кнопок-монет, fail-closed микс,
#        разбивание копилки и reduced motion/стопка) = 394.
# M11-B: +17 тестов (награда в экране 225×2×4, компактная награда, тренажёры f-XX, содержательная
#        вариативность и A-B-A, пузырьки/визуальные схемы/маскоты d, обзор фермы 390×844,
#        подсветка ошибки пар ~700 мс, единый масштаб зверей --asc) = 411;
#        Б12 (+1 тест версии 1.2.0 в меню/настройках и связи с build.py/sw.js) = 412;
#        Б13 (+1 тест: без печатных ремарок Пирата, хуки в атрибутах) = 413.
# M11-C: +9 тестов (tests_m11_c.js: В1 порог/пауза/вероятность и тайминги Пирата;
#        В2 сцена Герасима на 4 разрешениях; В3 радостный пул и позитивные события;
#        tests_audio.js: радостный пул банка) = 422; В4 камео Герасима (+5 тестов
#        в tests_m11_c.js: порог/пропуск/разнос, реплика и тон, слой на 2 экранах,
#        модалка/reduced motion, живой ответ на рубеже 5 и 6-м) = 427; В5 ручной
#        drag-merge монеток и строки «a+b=c» (+7 тестов в tests_m11_c.js) = 434;
#        В5.1 drag-сбор на счётчик и первый тап (+5 тестов) = 439; В5.2 слияния
#        при столкновениях (обычные, дождь, дождь+pending) и антиспам (+4 теста) = 443;
#        В5.3 короткодействующая гравитация с массой (+6 тестов) = 449;
#        В6/В7/В8 картинки товаров, кормление, рост животных (+4 теста) = 453.
MIN_TESTS = 471
REQUIRED_TEST_MARKERS = [
    ("PASS  M2-контент:", "M2-контент"),
    ("PASS  M2-D:", "M2-D"),
    ("PASS  M3-B:", "M3-B каталог"),
    ("PASS  multi:", "движок multi"),
    ("PASS  Реестр: 25 + 25", "контент д/е"),
    ("PASS  Care:", "уход Care"),
    ("PASS  ZONES:", "зоны ZONES"),
    ("PASS  App M3:", "оболочка M3"),
    ("PASS  M3-F/M10:", "M3-F/M10 монетки-собиралки"),
    ("PASS  M3-ревью", "правки замечаний M3-ревью"),
    ("PASS  M4-B", "M4-B аудио и голос"),
    ("PASS  M4-D", "M4-D интеграция: спрайты, аудио, PWA, лицензии"),
    ("PASS  M7-VOICE", "M7-VOICE озвучка заданий, подсказок и награды"),
    ("PASS  App:", "оболочка App"),
    ("PASS  M9-2", "M9-2 раскладка"),
    ("PASS  M9-3", "M9-3 игровое чутьё"),
    ("PASS  M11-A", "M11-A правки ревью и копилка"),
    ("PASS  M11-B", "M11-B остаток ревью"),
    ("PASS  M11-C", "M11-C волна замечаний владельца"),
]


def find_browser() -> str:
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
    raise RuntimeError("Не найден Chrome или Edge. Укажите путь в переменной FERMA_BROWSER.")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):  # noqa: A003
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def start_server():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    socketserver.TCPServer.allow_reuse_address = True

    class Server(socketserver.ThreadingTCPServer):
        daemon_threads = True
        allow_reuse_address = True

    httpd = Server(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def dump_dom(browser: str, url: str, timeout: int = 300, window: str = None, virtual_time: int = None):
    tmp = tempfile.mkdtemp(prefix="ferma_chrome_")
    try:
        cmd = [
            browser,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--disable-extensions",
            "--hide-scrollbars",
            "--no-first-run",
            "--disable-background-networking",
            "--user-data-dir=" + tmp,
        ]
        if window:
            cmd.append("--window-size=" + window)
        if virtual_time:
            cmd.append("--virtual-time-budget=" + str(virtual_time))
        cmd += ["--dump-dom", url]
        proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=timeout)
        out = proc.stdout.decode("utf-8", errors="replace")
        err = proc.stderr.decode("utf-8", errors="replace")
        return out, proc.returncode, err
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run_build_once():
    proc = subprocess.run([sys.executable, str(BUILD)], cwd=str(ROOT), stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120)
    out = proc.stdout.decode("utf-8", errors="replace")
    err = proc.stderr.decode("utf-8", errors="replace")
    return proc.returncode, out, err


def parse_results(dom: str):
    m = re.search(r'<pre[^>]*id="results"[^>]*>', dom)
    if not m:
        return None
    tag = m.group(0)

    def attr(name):
        a = re.search(r'\b' + re.escape(name) + r'="([^"]*)"', tag)
        return a.group(1) if a else None

    start = m.end()
    end = dom.find("</pre>", start)
    body = dom[start:end] if end != -1 else ""
    body = html_lib.unescape(re.sub(r"<[^>]+>", "", body))
    return {
        "total": attr("data-total"),
        "pass": attr("data-pass"),
        "fail": attr("data-fail"),
        "js_errors": attr("data-js-errors"),
        "body": body,
    }


def check_build(problems):
    print("=== 1. Проверка сборки index.html ===")
    if not BUILD.is_file():
        problems.append("нет tools/build.py")
        return None
    try:
        rc1, out1, err1 = run_build_once()
        if rc1 != 0:
            problems.append("build.py (прогон 1) вернул код " + str(rc1) + ": " + (err1 or out1).strip()[:300])
            return None
        if not INDEX.is_file():
            problems.append("index.html не создан")
            return None
        h1 = sha256_file(INDEX)
        size1 = INDEX.stat().st_size
        rc2, out2, err2 = run_build_once()
        if rc2 != 0:
            problems.append("build.py (прогон 2) вернул код " + str(rc2) + ": " + (err2 or out2).strip()[:300])
            return None
        h2 = sha256_file(INDEX)
        size2 = INDEX.stat().st_size
        print("  Прогон 1: " + str(size1) + " байт, SHA-256 " + h1)
        print("  Прогон 2: " + str(size2) + " байт, SHA-256 " + h2)
        if h1 != h2 or size1 != size2:
            problems.append("сборка недетерминирована: SHA-256 прогонов различается")
        else:
            print("  Детерминированность: OK (SHA-256 совпал)")
    except subprocess.TimeoutExpired:
        problems.append("build.py не завершился за 120 с")
        return None
    except Exception as exc:  # noqa: BLE001
        problems.append("ошибка запуска build.py: " + str(exc))
        return None

    data = INDEX.read_bytes()
    text = data.decode("utf-8", errors="replace")
    checks = [
        ('<div id="app"', "корневой контейнер #app"),
        ("Ферма Герасима", "название игры"),
        ("window.FERMA_ASSETS", "встроенные ассеты"),
        ('"pen/background": "data:image/jpeg;base64,', "фон загона data URI"),
        ('"pen/romashka": "data:image/png;base64,', "спрайт Ромашки data URI"),
        ('"pen/feeder": "data:image/png;base64,', "спрайт кормушки data URI"),
        ('"pen/drinker": "data:image/png;base64,', "спрайт поилки data URI"),
        ('"pen/goat": "data:image/png;base64,', "спрайт козочки data URI"),
        ('"pen/ram": "data:image/png;base64,', "спрайт барашка data URI"),
        ('"animal/hen": "data:image/png;base64,', "спрайт курочки data URI"),
        ('"animal/goldfish": "data:image/png;base64,', "спрайт золотой рыбки data URI"),
        ('"animal/rabbit": "data:image/png;base64,', "спрайт кролика data URI"),
        ('"zone/pen/background": "data:image/jpeg;base64,', "фон зоны pen data URI"),
        ('"zone/coop/background": "data:image/jpeg;base64,', "фон зоны coop data URI"),
        ('"zone/apiary/background": "data:image/jpeg;base64,', "фон зоны apiary data URI"),
        ('"ui/gerasim_hero": "data:image/jpeg;base64,', "портрет Герасима data URI"),
        ('"ui/gerasim_joy": "data:image/jpeg;base64,', "портрет радости data URI"),
        ("/* ===== src/audio/voice.js ===== */", "модуль voice.js в сборке"),
        ("/* ===== src/audio/dog.js ===== */", "модуль dog.js в сборке"),
        ("/* ===== src/audio/audio.js ===== */", "модуль audio.js в сборке"),
        ('<link rel="manifest" href="manifest.webmanifest">', "ссылка на manifest.webmanifest"),
        ('<meta name="theme-color"', "meta theme-color"),
        ("/* ===== src/content/mult_exercises.js ===== */", "модуль mult_exercises.js в сборке"),
        ("/* ===== src/content/mental_mixed.js ===== */", "модуль mental_mixed.js в сборке"),
        ("/* ===== src/content/lines.js ===== */", "модуль lines.js в сборке"),
        ("/* ===== src/care/care.js ===== */", "модуль care.js в сборке"),
        ("/* ===== src/farm/zones.js ===== */", "модуль zones.js в сборке"),
        ("/* ===== src/styles/care.css ===== */", "стили care.css в сборке"),
        ("/* ===== src/engines/engine_multi.js ===== */", "модуль engine_multi.js в сборке"),
        ("window.Ferma", "пространство имён Ferma"),
        ("F.App", "оболочка App"),
    ]
    # все 13 фонов зон встроены
    for zid in ("home", "pen", "well", "coop", "field", "pond", "ambarn",
                "cowshed", "tractor", "stable", "doghouse", "garden", "apiary"):
        key = '"zone/' + zid + '/background": "data:image/jpeg;base64,'
        if key not in text:
            problems.append("index.html: нет фона зоны zone/" + zid + "/background")
    # все 14 новых спрайтов животных встроены
    for aid in ("chick", "hen", "rooster", "goldfish", "carp", "duck", "goose",
                "hamster", "calf", "cow_zorka", "cow_nochka", "pony", "horse_raduga", "rabbit"):
        key = '"animal/' + aid + '": "data:image/png;base64,iVBOR'
        if key not in text:
            problems.append("index.html: нет спрайта animal/" + aid)
    if "speechSynthesis" in text or "SpeechSynthesisUtterance" in text:
        problems.append("index.html: найден speechSynthesis (должен быть удалён)")
    for pwa_file, label in (("sw.js", "sw.js"), ("manifest.webmanifest", "manifest.webmanifest"),
                            ("assets/icons/icon-192.png", "icon-192"), ("assets/icons/icon-512.png", "icon-512")):
        if not (ROOT / pwa_file).is_file():
            problems.append("нет файла PWA в корне проекта: " + label)
    if len(data) > 40 * 1024 * 1024:
        problems.append("index.html больше 40 МиБ: " + str(len(data)) + " байт")
    for needle, label in checks:
        if needle not in text:
            problems.append("index.html: нет «" + label + "»")
    for bad in ("<!--FERMA_", "/*FERMA_ASSETS*/"):
        if bad in text:
            problems.append("index.html: остался маркер шаблона " + bad)
    ext_patterns = [
        (r'(?:src|href)\s*=\s*["\']\s*https?://', "внешняя ссылка src/href http(s)://"),
        (r"url\(\s*[\"']?\s*https?://", "внешний url(http...) в CSS"),
        (r"@import\s+", "CSS @import"),
        (r"<script[^>]+\bsrc\s*=", "внешний <script src=...>"),
        (r"<link[^>]+\bhref\s*=\s*[\"']\s*(?:https?:)?//", "внешний <link href=...>"),
        (r"mockups/", "упоминание mockups/"),
        (r"voice_demo/", "упоминание voice_demo/"),
    ]
    for pattern, label in ext_patterns:
        if re.search(pattern, text, re.I):
            problems.append("index.html: найдено запрещённое — " + label)
    if len(data) < 500_000:
        problems.append("index.html подозрительно мал: " + str(len(data)) + " байт (ассеты не встроены?)")
    print("  Размер index.html: " + str(len(data)) + " байт; внешних ссылок/запрещённых путей: "
          + ("нет" if not any("запрещённое" in p for p in problems) else "ЕСТЬ"))
    return h1


def check_index_in_browser(browser, port, problems):
    print("=== 3. Проверка index.html в браузере (http:// и file://) ===")
    urls = [
        ("http://", "http://127.0.0.1:" + str(port) + "/index.html"),
        ("file://", INDEX.resolve().as_uri()),
    ]
    for label, url in urls:
        try:
            dom, rc, err = dump_dom(browser, url, timeout=120, window="1280,720", virtual_time=2500)
        except subprocess.TimeoutExpired:
            problems.append("index.html (" + label + "): браузер не ответил за 120 с")
            continue
        except Exception as exc:  # noqa: BLE001
            problems.append("index.html (" + label + "): ошибка запуска браузера: " + str(exc))
            continue
        ok = True
        if 'data-testid="screen-menu"' not in dom:
            problems.append("index.html (" + label + "): экран меню не отрисовался")
            ok = False
        if "Ферма Герасима" not in dom:
            problems.append("index.html (" + label + "): нет названия игры в DOM")
            ok = False
        if 'data-testid="menu-continue"' not in dom:
            problems.append("index.html (" + label + "): нет кнопки Продолжить/Начать")
            ok = False
        if 'data-testid="boot-error"' in dom or 'data-testid="screen-error"' in dom:
            problems.append("index.html (" + label + "): показан экран ошибки запуска")
            ok = False
        if 'data-testid="hero-scene-greeting"' not in dom:
            problems.append("index.html (" + label + "): нет сцены приветствия героя")
            ok = False
        if "Uncaught" in err and "CONSOLE" in err:
            problems.append("index.html (" + label + "): JS-исключение в консоли браузера")
            ok = False
        print("  " + label + ": " + ("меню отрисовано, ошибок нет" if ok else "ПРОБЛЕМА"))


def run_offline_section(browser, problems):
    print("")
    tests_dir = str(Path(__file__).resolve().parent)
    if tests_dir not in sys.path:
        sys.path.insert(0, tests_dir)
    try:
        import test_offline
    except Exception as exc:  # noqa: BLE001
        problems.append("не удалось загрузить tests/test_offline.py: " + str(exc))
        return
    try:
        test_offline.run_offline_checks(browser, ROOT, problems)
    except Exception as exc:  # noqa: BLE001
        problems.append("офлайн-проверка упала: " + str(exc))


def main() -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa: BLE001
        pass
    problems = []
    browser = None
    try:
        browser = find_browser()
    except Exception as exc:  # noqa: BLE001
        problems.append(str(exc))

    print("Ферма Герасима — прогон тестов M1+M2+M3+M4")
    print("Проект: " + str(ROOT))
    print("Браузер: " + (browser or "не найден"))
    print("")

    digest = check_build(problems)
    print("")

    httpd = None
    results = None
    port = None
    if browser:
        try:
            httpd, port = start_server()
        except Exception as exc:  # noqa: BLE001
            problems.append("не удалось поднять локальный сервер: " + str(exc))

    if httpd and port and browser:
        print("=== 2. Тесты M1+M2+M3 (tests/test_runner.html) ===")
        url = "http://127.0.0.1:" + str(port) + "/tests/test_runner.html"
        print("  URL: " + url)
        t0 = time.time()
        try:
            dom, rc, err = dump_dom(browser, url, timeout=420, window="1280,720")
        except subprocess.TimeoutExpired:
            problems.append("test_runner.html: браузер не ответил за 420 с")
            dom = ""
        except Exception as exc:  # noqa: BLE001
            problems.append("test_runner.html: ошибка запуска браузера: " + str(exc))
            dom = ""
        elapsed = time.time() - t0
        results = parse_results(dom) if dom else None
        if not results:
            problems.append("test_runner.html: не найден <pre id=\"results\"> с результатами")
            if dom:
                print(dom[:1200])
        else:
            print(results["body"])
            print("")
            print("  Время прогона: " + ("%.1f" % elapsed) + " с")
            try:
                total = int(results["total"])
                passed = int(results["pass"])
                failed = int(results["fail"])
                js_errors = int(results["js_errors"])
            except (TypeError, ValueError):
                problems.append("test_runner.html: некорректные data-атрибуты результата")
                total = passed = failed = js_errors = -1
            if total <= 0:
                problems.append("test_runner.html: выполнено 0 тестов")
            elif total < MIN_TESTS:
                problems.append("test_runner.html: выполнено слишком мало тестов: " + str(total) + " (ожидается минимум " + str(MIN_TESTS) + ")")
            body_text = results["body"]
            for need_marker, need_label in REQUIRED_TEST_MARKERS:
                if need_marker not in body_text:
                    problems.append("test_runner.html: нет теста «" + need_label + "»")
            if failed != 0:
                problems.append("провалено тестов: " + str(failed))
            if js_errors != 0:
                problems.append("JS-исключений при прогоне тестов: " + str(js_errors))
            if passed != total and failed == 0:
                problems.append("pass (" + str(passed) + ") не равно total (" + str(total) + ")")

        print("")
        check_index_in_browser(browser, port, problems)
    elif not browser:
        print("=== 2–3. Пропуск браузерных проверок: браузер не найден ===")

    if httpd:
        try:
            httpd.shutdown()
            httpd.server_close()
        except Exception:  # noqa: BLE001
            pass

    print("")
    run_offline_section(browser, problems)

    print("")
    print("=== ИТОГ ===")
    if digest:
        print("index.html SHA-256: " + digest)
    if results:
        print("Тесты: total=" + str(results["total"]) + " pass=" + str(results["pass"])
              + " fail=" + str(results["fail"]) + " js_errors=" + str(results["js_errors"]))
    if problems:
        print("ПРОБЛЕМЫ (" + str(len(problems)) + "):")
        for p in problems:
            print("  - " + p)
        print("РЕЗУЛЬТАТ: FAIL")
        return 1
    print("РЕЗУЛЬТАТ: PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
