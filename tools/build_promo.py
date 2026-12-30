#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Сборка проморолика «Ферма Герасима» (M7-PROMO).

Маркетинговый ролик по текущему UI: красивая иллюстрированная карта фермы (13 зон),
крупные задания с новыми спрайтами, интерактивные счёты и «Посчитать вслух»,
покупки, уход, альбом и ферма на максимуме.

Только реальные кадры игры (index.html в Chrome headless через CDP, мобильный
вьюпорт 432x768 CSS-пикселей с deviceScaleFactor 2.5 -> кадры 1080x1920, реальные
клики мышью Input.dispatchMouseEvent), только реальные аудиофайлы игры:
голос Герасима voice/gerasim/*.mp3 (38 клипов, Silero eugene) и собака Пират
voice/dog_ready/*.mp3 (CC0). Зум/пан, титры, подписи и «касания-волны» — при монтаже
(Pillow), по реальным кадрам.

Запуск:
  python tools/build_promo.py               # полная сборка (захват + монтаж + 720p + контакт-лист)
  python tools/build_promo.py --from-capture  # монтаж из сохранённого захвата promo/_tmp/cap
  python tools/build_promo.py --capture-only  # только захват сцен
  python tools/build_promo.py --preview       # быстрый черновик 540x960 15 fps
"""
import base64
import hashlib
import http.server
import json
import os
import re
import shutil
import socket
import socketserver
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
import wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROMO = os.path.join(ROOT, "promo")
TMP = os.path.join(PROMO, "_tmp")
CAP = os.path.join(TMP, "cap")
OV = os.path.join(TMP, "ov")
VOICE_DIR = os.path.join(ROOT, "voice", "gerasim")
DOG_DIR = os.path.join(ROOT, "voice", "dog_ready")
INDEX_HTML = os.path.join(ROOT, "index.html")

W, H, FPS = 1080, 1920, 30
CSS_W, CSS_H, DSF = 432, 768, 2.5  # 432*2.5=1080, 768*2.5=1920
SR = 48000  # частота микса

FONT_BOLD = r"C:\Windows\Fonts\segoeuib.ttf"
FONT_REG = r"C:\Windows\Fonts\segoeui.ttf"


def log(msg):
    print(msg, flush=True)


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


# ----------------------------------------------------------------------------
# ffmpeg из imageio-ffmpeg
# ----------------------------------------------------------------------------

def ffmpeg_exe():
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


# ----------------------------------------------------------------------------
# HTTP-сервер и CDP
# ----------------------------------------------------------------------------

def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def http_json(url, timeout=5):
    op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with op.open(url, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def find_chrome():
    cands = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ]
    for p in cands:
        if os.path.exists(p):
            return p
    raise RuntimeError("Chrome не найден")


class Server:
    def __init__(self, root):
        class Q(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *a, **k):
                super().__init__(*a, directory=root, **k)

            def log_message(self, *a):
                pass

        class QuietServer(socketserver.ThreadingTCPServer):
            daemon_threads = True

            def handle_error(self, request, client_address):
                pass

        self.port = free_port()
        self.httpd = QuietServer(("127.0.0.1", self.port), Q)
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def stop(self):
        self.httpd.shutdown()
        self.httpd.server_close()


class CDP:
    def __init__(self, ws_url):
        import websocket
        self.ws = websocket.create_connection(
            ws_url, timeout=60, suppress_origin=True,
            http_proxy_host=None, http_proxy_port=None,
        )
        self._id = 0
        self._lock = threading.Lock()
        self._send_lock = threading.Lock()
        self._pending = {}
        self._handlers = {}
        self._closed = False
        self._reader = threading.Thread(target=self._read_loop, daemon=True)
        self._reader.start()

    def _read_loop(self):
        while not self._closed:
            try:
                raw = self.ws.recv()
            except Exception:
                break
            if not raw:
                break
            try:
                msg = json.loads(raw)
            except Exception:
                continue
            if "id" in msg:
                ev = self._pending.get(msg["id"])
                if ev:
                    ev["resp"] = msg
                    ev["event"].set()
            elif "method" in msg:
                fn = self._handlers.get(msg["method"])
                if fn:
                    try:
                        fn(msg.get("params", {}))
                    except Exception as exc:  # noqa: BLE001
                        log("  [CDP] ошибка обработчика " + str(msg.get("method")) + ": " + str(exc))

    def on(self, method, fn):
        self._handlers[method] = fn

    def send_async(self, method, params=None):
        with self._lock:
            self._id += 1
            mid = self._id
        payload = json.dumps({"id": mid, "method": method, "params": params or {}})
        with self._send_lock:
            self.ws.send(payload)

    def send(self, method, params=None, timeout=60):
        with self._lock:
            self._id += 1
            mid = self._id
            ev = {"event": threading.Event()}
            self._pending[mid] = ev
        payload = json.dumps({"id": mid, "method": method, "params": params or {}})
        with self._send_lock:
            self.ws.send(payload)
        if not ev["event"].wait(timeout):
            self._pending.pop(mid, None)
            raise TimeoutError("CDP: таймаут " + method)
        self._pending.pop(mid, None)
        resp = ev["resp"]
        if "error" in resp:
            raise RuntimeError("CDP " + method + ": " + json.dumps(resp["error"], ensure_ascii=False))
        return resp.get("result", {})

    def evaluate(self, expr, await_promise=True, timeout=60):
        res = self.send("Runtime.evaluate", {
            "expression": expr,
            "awaitPromise": await_promise,
            "returnByValue": True,
        }, timeout=timeout)
        if "exceptionDetails" in res:
            raise RuntimeError("JS: " + json.dumps(res["exceptionDetails"], ensure_ascii=False)[:900])
        return res.get("result", {}).get("value")

    def wait_js(self, expr, timeout=25, interval=0.06):
        dl = time.time() + timeout
        err = None
        while time.time() < dl:
            try:
                v = self.evaluate(expr)
                if v:
                    return v
                err = None
            except Exception as exc:  # noqa: BLE001
                err = str(exc)
            time.sleep(interval)
        raise TimeoutError("wait_js: " + expr[:140] + (" err=" + str(err) if err else ""))

    def rect(self, sel):
        js = ("(function(){var e=document.querySelector(%s); if(!e) return null;"
              "var r=e.getBoundingClientRect();"
              "if(!(r.width>0&&r.height>0)) return null;"
              "return JSON.stringify({x:r.left+r.width/2, y:r.top+r.height/2, w:r.width, h:r.height,"
              "top:r.top, bottom:r.bottom});})()") % json.dumps(sel)
        r = self.evaluate(js)
        if not r:
            raise RuntimeError("элемент не найден/не виден: " + sel)
        return json.loads(r)

    def scroll_into_view(self, sel, inline="center", block="nearest", smooth=False):
        js = ("(function(){var e=document.querySelector(%s); if(!e) return 0;"
              "e.scrollIntoView({inline:%s, block:%s, behavior:%s}); return 1;})()") % (
            json.dumps(sel), json.dumps(inline), json.dumps(block),
            json.dumps("smooth" if smooth else "auto"))
        self.evaluate(js)

    def mouse_click(self, x, y, hold=0.09):
        self.send("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y, "button": "none"})
        time.sleep(0.03)
        self.send("Input.dispatchMouseEvent", {"type": "mousePressed", "x": x, "y": y, "button": "left", "clickCount": 1})
        time.sleep(hold)
        self.send("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": x, "y": y, "button": "left", "clickCount": 1})

    def shot(self, path, fmt="png", quality=92):
        params = {"format": fmt}
        if fmt == "jpeg":
            params["quality"] = quality
        r = self.send("Page.captureScreenshot", params, timeout=60)
        with open(path, "wb") as f:
            f.write(base64.b64decode(r["data"]))

    def close(self):
        self._closed = True
        try:
            self.ws.close()
        except Exception:
            pass


class Browser:
    def __init__(self, url, width=CSS_W, height=CSS_H):
        self.url = url
        self.width = width
        self.height = height
        self.tmp = tempfile.mkdtemp(prefix="fg_promo_chrome_")
        self.port = free_port()

    def __enter__(self):
        cmd = [
            find_chrome(), "--headless=new", "--disable-gpu", "--no-sandbox",
            "--disable-extensions", "--no-first-run", "--disable-background-networking",
            "--disable-features=Translate,MediaRouter", "--hide-scrollbars",
            "--autoplay-policy=no-user-gesture-required", "--mute-audio",
            "--force-device-scale-factor=%s" % DSF,
            "--user-data-dir=" + self.tmp,
            "--remote-debugging-port=" + str(self.port),
            "--remote-allow-origins=*",
            "--window-size=%d,%d" % (self.width, self.height),
            "about:blank",
        ]
        self.proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        dl = time.time() + 30
        ws = None
        while time.time() < dl:
            try:
                for t in http_json("http://127.0.0.1:%d/json/list" % self.port):
                    if t.get("type") == "page" and t.get("webSocketDebuggerUrl"):
                        ws = t["webSocketDebuggerUrl"]
                        break
                if ws:
                    break
            except Exception:
                pass
            time.sleep(0.2)
        if not ws:
            raise RuntimeError("не удалось подключиться к Chrome DevTools")
        self.cdp = CDP(ws)
        self.cdp.send("Runtime.enable")
        self.cdp.send("Page.enable")
        self.cdp.send("Emulation.setDeviceMetricsOverride", {
            "width": self.width, "height": self.height,
            "deviceScaleFactor": DSF, "mobile": True,
        })
        return self

    def __exit__(self, *a):
        try:
            self.cdp.close()
        except Exception:
            pass
        try:
            if self.proc.poll() is None:
                self.proc.terminate()
                try:
                    self.proc.wait(timeout=8)
                except Exception:
                    self.proc.kill()
        except Exception:
            pass
        shutil.rmtree(self.tmp, ignore_errors=True)


# ----------------------------------------------------------------------------
# Управление игрой из JavaScript
# ----------------------------------------------------------------------------

PREP_JS = r"""
(function(O){
  var F = window.Ferma;
  var now = Date.now(), day = 86400000;
  var st = F.Storage.defaultState();
  var ts0 = now - 200*day;
  for (var d = 0; d < (O.giftDays || 0); d++) {
    var ts = ts0 + d*day;
    var ds = F.Util.localDate(ts);
    st.ledger.push({id: 'gift:' + ds, type: 'gift', amount: 5, ts: ts, date: ds});
  }
  st.coins = 5*(O.giftDays || 0);
  st.daily = {giftDate: '', giftAmount: 0, walkDate: '', walkEarned: 0};
  function doSec(sec) {
    (F.Content.getExercisesBySection(sec) || []).forEach(function(ex){
      F.Progress.completeExercise(st, ex.id, true, now);
    });
  }
  (O.fullSecs || []).forEach(doSec);
  if (O.partialSec) {
    (F.Content.getExercisesBySection(O.partialSec) || []).slice(0, O.partialCount).forEach(function(ex){
      F.Progress.completeExercise(st, ex.id, true, now + 1);
    });
  }
  F.Economy.collectAllPending(st, now);
  (O.owned || []).forEach(function(id){
    var it = F.Content.getCatalogById(id);
    if (it) st.owned[id] = (st.owned[id] || 0) + 1;
  });
  if (O.max) {
    F.Content.getCatalogList().forEach(function(it){
      if (it.id === 'sheep_romashka') return;
      var lim = it.limit != null ? it.limit : 1;
      for (var n = 0; n < lim; n++) {
        var rr = F.Economy.buy(st, it, now);
        if (!rr.ok) break;
      }
    });
    F.Care.listOwnedAnimals(st).forEach(function(aid){
      F.Care.feed(st, aid, {portions: 9, now: now});
    });
    var owned = F.Care.listOwnedAnimals(st);
    var accs = ['animal_bell', 'animal_bow', 'animal_raincoat'];
    for (var ai = 0; ai < 3 && ai < owned.length; ai++) {
      try { F.Care.setAccessory(st, owned[ai], accs[ai]); } catch (eA) {}
    }
  }
  if (O.care) {
    Object.keys(O.care).forEach(function(aid){
      F.Care.feed(st, aid, {portions: O.care[aid], now: now - 5000});
    });
  }
  if (O.seriesIds) {
    st.series = {
      sectionId: O.seriesIds[0].split('-')[0], ids: O.seriesIds, index: 0,
      attempts: 0, currentParams: null, seed: O.seed || 4242, rewarded: []
    };
  }
  F.Storage.save(st);
  F.App._state = st;
  try { if (F.Farm && F.Farm.Placement && F.Farm.Placement.sync) F.Farm.Placement.sync(st); } catch (eP) {}
  return JSON.stringify({coins: F.Economy.balance(st), verify: F.Economy.verify(st).ok});
})
"""


def prep_state(cdp, opts):
    r = cdp.evaluate(PREP_JS + "(%s)" % json.dumps(opts))
    o = json.loads(r)
    if o.get("verify") is False:
        raise RuntimeError("состояние не прошло проверку Economy.verify: " + r)
    return o


def fresh_page(cdp, url, dismiss_greeting=True):
    cdp.send("Page.navigate", {"url": url})
    cdp.wait_js("document.readyState === 'complete' && window.Ferma && Ferma.App && Ferma.App.getState() "
                "&& !!document.querySelector('[data-testid=\"screen-menu\"]')", timeout=30)
    time.sleep(0.5)
    if dismiss_greeting:
        r = cdp.evaluate("(function(){var x=document.querySelector('[data-testid=\"hero-scene-ok\"]');"
                         "if(!x) return 0; var r=x.getBoundingClientRect();"
                         "if(!(r.width>0&&r.height>0)) return 0;"
                         "return JSON.stringify({x:r.left+r.width/2, y:r.top+r.height/2});})()")
        if r:
            o = json.loads(r)
            cdp.mouse_click(o["x"], o["y"])
            time.sleep(0.4)


def current_answer(cdp):
    return json.loads(cdp.evaluate(
        "(function(){var c=Ferma.App.getCurrent(); var i=c&&c.instance; if(!i) return '{}';"
        "return JSON.stringify({answerId:i.answerId, correctIds:i.correctIds||null});})()"))


def open_exercise(cdp, ex_id):
    sec = ex_id.split("-")[0]
    cdp.evaluate("Ferma.App.showScreen('exercise',{sectionId:%s, id:%s}); 1" % (
        json.dumps(sec), json.dumps(ex_id)))


# ----------------------------------------------------------------------------
# Захват сцен через Page.startScreencast
# ----------------------------------------------------------------------------

class SceneRecorder:
    def __init__(self, cdp, name):
        self.cdp = cdp
        self.name = name
        self.dir = os.path.join(CAP, name)
        shutil.rmtree(self.dir, ignore_errors=True)
        os.makedirs(self.dir)
        self.frames = []   # (clock, file)
        self.marks = {}
        self.taps = []     # [clock, x_dev, y_dev]
        self.active = False

    def _on_frame(self, p):
        if not self.active:
            return
        raw = base64.b64decode(p.get("data", ""))
        idx = len(self.frames)
        fn = "f_%05d.jpg" % idx
        with open(os.path.join(self.dir, fn), "wb") as f:
            f.write(raw)
        self.frames.append((time.time(), fn))
        self.cdp.send_async("Page.screencastFrameAck", {"sessionId": p.get("sessionId")})

    def mark(self, name):
        self.marks[name] = time.time()

    def tap(self, x_css, y_css):
        self.taps.append([time.time(), x_css * DSF, y_css * DSF])

    def __enter__(self):
        self.active = True
        self.cdp.on("Page.screencastFrame", self._on_frame)
        self.cdp.send("Page.startScreencast", {
            "format": "jpeg", "quality": 92, "maxWidth": W, "maxHeight": H, "everyNthFrame": 1,
        })
        time.sleep(0.28)
        return self

    def __exit__(self, *a):
        time.sleep(0.12)
        try:
            self.cdp.send("Page.stopScreencast")
        except Exception:
            pass
        self.active = False
        time.sleep(0.08)
        meta = {
            "marks": self.marks,
            "taps": self.taps,
            "frames": [t for (t, _) in self.frames],
            "files": [f for (_, f) in self.frames],
            "size": None,
        }
        if self.frames:
            try:
                from PIL import Image
                with Image.open(os.path.join(self.dir, self.frames[0][1])) as im:
                    meta["size"] = list(im.size)
            except Exception:
                pass
        with open(os.path.join(self.dir, "meta.json"), "w", encoding="utf-8") as f:
            json.dump(meta, f)
        log("  сцена %-12s кадров %4d, длительность %.2f с, размер %s" % (
            self.name, len(self.frames),
            (self.frames[-1][0] - self.frames[0][0]) if len(self.frames) > 1 else 0,
            meta.get("size")))


def click_mark(cdp, rec, sel, mark=None, hold=0.09):
    o = cdp.rect(sel)
    if mark:
        rec.mark(mark)
    rec.tap(o["x"], o["y"])
    cdp.mouse_click(o["x"], o["y"], hold)
    return o


def click_answer(cdp, rec, mark):
    info = current_answer(cdp)
    if info.get("correctIds"):
        for cid in info["correctIds"]:
            click_mark(cdp, rec, '.fg-option[data-option-id="%s"]' % cid, None)
            time.sleep(0.38)
        time.sleep(0.08)
        click_mark(cdp, rec, ".fg-multi-check", mark)
    else:
        click_mark(cdp, rec, '.fg-option[data-option-id="%s"]' % info["answerId"], mark)


def click_coin(cdp, rec, mark):
    js = ("(function(){var e=document.querySelector('.app-coin[data-coin-id]'); if(!e) return null;"
          "var r=e.getBoundingClientRect(); if(!(r.width>0&&r.height>0)) return null;"
          "return JSON.stringify({x:r.left+r.width/2, y:r.top+r.height/2, id:e.getAttribute('data-coin-id')});})()")
    o = json.loads(cdp.wait_js(js, timeout=3))
    if mark:
        rec.mark(mark)
    rec.tap(o["x"], o["y"])
    cdp.mouse_click(o["x"], o["y"])
    return o


# --- сцены ------------------------------------------------------------------

def scene_hook(cdp, url):
    """Меню + сцена приветствия Герасима и Пирата, затем реальный клик «Здравствуй!»."""
    fresh_page(cdp, url, dismiss_greeting=False)
    time.sleep(0.45)
    with SceneRecorder(cdp, "hook") as rec:
        rec.mark("start")
        time.sleep(2.35)
        click_mark(cdp, rec, '[data-testid="hero-scene-ok"]', "ok")
        time.sleep(1.95)
        rec.mark("end")


def scene_learn(cdp, url):
    """Задание a-01: крупные цыплята, «Посчитать вслух», верный ответ, монетка +2, оверлей «Счёты»."""
    fresh_page(cdp, url)
    prep_state(cdp, {"seriesIds": ["a-01"], "seed": 1})
    with SceneRecorder(cdp, "learn") as rec:
        open_exercise(cdp, "a-01")
        rec.mark("q")
        time.sleep(1.0)
        click_mark(cdp, rec, '[data-testid="count-along-btn"]', "count_on")
        time.sleep(1.65)
        click_mark(cdp, rec, '[data-testid="count-along-btn"]', "count_off")
        time.sleep(0.22)
        click_answer(cdp, rec, "click1")
        time.sleep(0.72)
        click_coin(cdp, rec, "coin")
        time.sleep(0.72)
        click_mark(cdp, rec, '[data-testid="exercise-abacus-btn"]', "ab_open")
        time.sleep(0.62)
        click_mark(cdp, rec, '.fg-abacus-overlay .fg-abacus-bead[data-row="0"][data-index="10"]', "bead")
        time.sleep(0.85)
        click_mark(cdp, rec, '[data-testid="exercise-abacus"] [data-testid="abacus-count"]', "ab_count")
        time.sleep(1.30)
        click_mark(cdp, rec, '[data-testid="exercise-abacus"] [data-testid="abacus-count"]', "ab_stop")
        time.sleep(0.30)
        click_mark(cdp, rec, '[data-testid="abacus-overlay-close"]', "done")
        time.sleep(0.45)
        rec.mark("end")


def scene_shop(cdp, url):
    """Магазин: фильтр «Курятник», покупка курочки и цыплёнка (сцены покупки и доставки)."""
    fresh_page(cdp, url)
    prep_state(cdp, {"giftDays": 1, "fullSecs": ["a"]})
    cdp.evaluate("Ferma.App.showScreen('shop', {from:'farm'}); 1")
    time.sleep(0.9)
    cdp.scroll_into_view('[data-testid="shop-zone-coop"]', "center", "nearest")
    time.sleep(0.75)
    with SceneRecorder(cdp, "shop") as rec:
        click_mark(cdp, rec, '[data-testid="shop-zone-coop"]', "chip")
        time.sleep(0.65)
        click_mark(cdp, rec, '[data-testid="shop-buy-hen"]', "hen")
        time.sleep(0.85)
        click_mark(cdp, rec, '[data-testid="hero-scene-ok"]', "hen_ok")
        time.sleep(0.55)
        click_mark(cdp, rec, '[data-testid="shop-delivery-skip"]', "hen_skip")
        time.sleep(0.22)
        click_mark(cdp, rec, '[data-testid="shop-place-later"]', "hen_later")
        time.sleep(0.35)
        click_mark(cdp, rec, '[data-testid="shop-buy-chick"]', "chick")
        time.sleep(0.85)
        click_mark(cdp, rec, '[data-testid="hero-scene-ok"]', "chick_ok")
        time.sleep(0.55)
        click_mark(cdp, rec, '[data-testid="shop-delivery-skip"]', "chick_skip")
        time.sleep(0.22)
        click_mark(cdp, rec, '[data-testid="shop-place-later"]', "chick_later")
        time.sleep(0.5)
        rec.mark("end")


def wait_overview(cdp, timeout=15):
    js = ("(function(){ var v=Ferma.App._view; if(!v) return null;"
          "try { var d=v.getDebugState(); var o=d&&d.overview;"
          "if(!o || !o.cards || o.cards.length!==13) return null;"
          "if(!o.meadowReady || o.zoneAssetsReady!==13) return null;"
          "if(!o.cards.every(function(c){return c.image;})) return null;"
          "return 1; } catch(e) { return null; } })()")
    return cdp.wait_js(js, timeout=timeout)


def clear_gift_plate(cdp):
    cdp.evaluate("(function(){ try { Ferma.App._pendingGift = 0; } catch(e){} "
                 "var all = document.querySelectorAll('.app-gift-float, .app-gift, .app-toast'); "
                 "for (var i=0;i<all.length;i++) all[i].remove(); return 1; })()")


def scene_farm_stills(cdp, url):
    """Карта фермы (иллюстрированная): старт, после раздела «а», максимум."""
    fresh_page(cdp, url)
    for name, opts, pause in (
        ("farm_start", {}, 0.7),
        ("farm_after_a", {"giftDays": 1, "fullSecs": ["a"]}, 0.7),
        ("farm_max", {"giftDays": 150, "fullSecs": ["a", "b", "c", "d", "e", "f"], "max": True}, 0.8),
    ):
        prep_state(cdp, opts)
        cdp.evaluate("Ferma.App.showScreen('farm'); 1")
        try:
            wait_overview(cdp)
        except Exception:
            log("  [maps] предупреждение: overview не подтвердил готовность (" + name + ")")
        time.sleep(0.3)
        clear_gift_plate(cdp)
        time.sleep(pause)
        clear_gift_plate(cdp)
        cdp.shot(os.path.join(CAP, name + ".png"))


def scene_cut(cdp, url, name, opts, ex_id, seed=1, pre=2.0, post=1.75):
    fresh_page(cdp, url)
    o = dict(opts)
    o["seriesIds"] = [ex_id]
    o["seed"] = seed
    prep_state(cdp, o)
    with SceneRecorder(cdp, name) as rec:
        open_exercise(cdp, ex_id)
        rec.mark("q")
        time.sleep(pre)
        click_answer(cdp, rec, "click")
        time.sleep(post)
        rec.mark("end")


def scene_care(cdp, url):
    """Уход: 3-й корм цыплёнка -> новая карточка в альбоме."""
    fresh_page(cdp, url)
    prep_state(cdp, {"giftDays": 1, "fullSecs": ["a"], "owned": ["hen", "chick"], "care": {"chick": 2}})
    cdp.evaluate("Ferma.App.showScreen('zone', {zoneId:'coop'}); 1")
    time.sleep(0.9)
    cdp.evaluate("Ferma.App.openCare('coop'); 1")
    time.sleep(1.0)
    with SceneRecorder(cdp, "care") as rec:
        rec.mark("start")
        cdp.scroll_into_view('[data-testid="care-feed-quick"]', "nearest", "center", smooth=True)
        time.sleep(0.75)
        click_mark(cdp, rec, '[data-testid="care-feed-quick"]', "fed")
        time.sleep(0.5)
        time.sleep(0.95)
        click_mark(cdp, rec, '[data-testid="hero-scene-ok"]', "ok")
        time.sleep(0.95)
        rec.mark("end")


def scene_album(cdp, url):
    fresh_page(cdp, url)
    prep_state(cdp, {"giftDays": 150, "fullSecs": ["a", "b", "c", "d", "e", "f"], "max": True})
    cdp.evaluate("Ferma.App.showScreen('album'); 1")
    time.sleep(1.25)
    with SceneRecorder(cdp, "album") as rec:
        rec.mark("start")
        cdp.evaluate("""(function(){
          var t0 = performance.now();
          function step(now){
            var k = Math.min(1, (now - t0) / 2000);
            var e = k < 0.5 ? 2*k*k : 1 - Math.pow(-2*k + 2, 2) / 2;
            window.scrollTo(0, Math.round(900 * e));
            if (k < 1) requestAnimationFrame(step);
          }
          requestAnimationFrame(step);
          return 1;
        })()""")
        time.sleep(2.15)
        rec.mark("end")


def scene_zone(cdp, url, name, zone):
    fresh_page(cdp, url)
    prep_state(cdp, {"giftDays": 150, "fullSecs": ["a", "b", "c", "d", "e", "f"], "max": True})
    cdp.evaluate("Ferma.App.showScreen('zone', {zoneId:%s}); 1" % json.dumps(zone))
    time.sleep(1.15)
    with SceneRecorder(cdp, name) as rec:
        rec.mark("start")
        time.sleep(1.75)
        rec.mark("end")


def scene_prize(cdp, url):
    fresh_page(cdp, url)
    prep_state(cdp, {"giftDays": 150, "fullSecs": ["a", "b", "c", "d", "e", "f"], "max": True})
    cdp.evaluate("Ferma.App.showScreen('prize', {sectionId:'a'}); 1")
    time.sleep(1.45)
    with SceneRecorder(cdp, "prize") as rec:
        rec.mark("start")
        time.sleep(0.95)
        click_mark(cdp, rec, '[data-testid="hero-scene-ok"]', "ok")
        time.sleep(1.85)
        rec.mark("end")


CAPTURE_PLAN = [
    ("hook", lambda cdp, url: scene_hook(cdp, url)),
    ("learn", lambda cdp, url: scene_learn(cdp, url)),
    ("shop", lambda cdp, url: scene_shop(cdp, url)),
    ("farm_maps", lambda cdp, url: scene_farm_stills(cdp, url)),
    ("cut_b", lambda cdp, url: scene_cut(cdp, url, "cut_b",
                                         {"giftDays": 20, "fullSecs": ["a"]}, "b-23", seed=1)),
    ("cut_c", lambda cdp, url: scene_cut(cdp, url, "cut_c",
                                         {"giftDays": 20, "fullSecs": ["a", "b"]}, "c-19", seed=1, pre=1.1, post=1.75)),
    ("cut_d", lambda cdp, url: scene_cut(cdp, url, "cut_d",
                                         {"giftDays": 20, "fullSecs": ["a", "b", "c"]}, "d-25", seed=1)),
    ("cut_e", lambda cdp, url: scene_cut(cdp, url, "cut_e",
                                         {"giftDays": 20, "fullSecs": ["a", "b", "c", "d"]}, "e-01", seed=1)),
    ("cut_f", lambda cdp, url: scene_cut(cdp, url, "cut_f",
                                         {"giftDays": 20, "fullSecs": ["a", "b", "c", "d", "e"]}, "f-08", seed=1, post=1.9)),
    ("care", lambda cdp, url: scene_care(cdp, url)),
    ("album", lambda cdp, url: scene_album(cdp, url)),
    ("zone_coop", lambda cdp, url: scene_zone(cdp, url, "zone_coop", "coop")),
    ("zone_pond", lambda cdp, url: scene_zone(cdp, url, "zone_pond", "pond")),
    ("zone_cowshed", lambda cdp, url: scene_zone(cdp, url, "zone_cowshed", "cowshed")),
    ("prize", lambda cdp, url: scene_prize(cdp, url)),
]


def capture_all(only=None):
    if os.path.exists(INDEX_HTML):
        log("index.html: %d байт, SHA-256 %s" % (os.path.getsize(INDEX_HTML), sha256_file(INDEX_HTML)))
    os.makedirs(CAP, exist_ok=True)
    if only is None:
        for n in os.listdir(CAP):
            p = os.path.join(CAP, n)
            if os.path.isdir(p):
                shutil.rmtree(p, ignore_errors=True)
            else:
                os.remove(p)
    srv = Server(ROOT)
    url = "http://127.0.0.1:%d/index.html" % srv.port
    try:
        with Browser(url) as b:
            cdp = b.cdp
            for name, fn in CAPTURE_PLAN:
                if only and name not in only:
                    continue
                log("Захват: " + name)
                fn(cdp, url)
    finally:
        srv.stop()
    log("Захват завершён: " + CAP)


# ----------------------------------------------------------------------------
# Загрузка захвата
# ----------------------------------------------------------------------------

STILL_SCENES = ["farm_start", "farm_after_a", "farm_max"]


def load_scene(name):
    """Кадры сцены: (t_сек_от_первого_кадра, путь); для стоп-кадра — один кадр."""
    still = os.path.join(CAP, name + ".png")
    if name in STILL_SCENES and os.path.exists(still):
        return {"frames": [(0.0, still)], "times": [0.0], "marks": {}, "taps": [], "still": True}
    d = os.path.join(CAP, name)
    with open(os.path.join(d, "meta.json"), encoding="utf-8") as f:
        meta = json.load(f)
    t0 = meta["frames"][0]
    frames = [(t - t0, os.path.join(d, fn)) for t, fn in zip(meta["frames"], meta["files"])]
    marks = {k: (v - t0) for k, v in meta["marks"].items()}
    taps = [(v[0] - t0, v[1], v[2]) for v in meta.get("taps", [])]
    return {"frames": frames, "times": [t for t, _ in frames], "marks": marks, "taps": taps, "still": False}


_scene_cache = {}


def scene(name):
    if name not in _scene_cache:
        _scene_cache[name] = load_scene(name)
    return _scene_cache[name]


def S(name, mark, off=0.0):
    return scene(name)["marks"][mark] + off


# ----------------------------------------------------------------------------
# Таймлайн (сценарий M7: хук -> счёт -> покупки и карта -> задания -> ферма-максимум -> финал)
# ----------------------------------------------------------------------------

def build_timeline():
    segs = []
    state = {"t": 0.0}

    def add(sid, scn, a, b, cam):
        dur = b - a
        seg = {"id": sid, "scene": scn, "src0": a, "src1": b, "t0": state["t"], "dur": dur, "cam": cam}
        segs.append(seg)
        state["t"] += dur
        return seg

    # 1. Хук: меню + приветствие Герасима и Пирата
    h_end = S("hook", "ok") + 1.72
    add("hook", "hook", 0.0, h_end, [(0.0, 540, 960, 1.0), (h_end, 540, 960, 1.03)])

    # 2. Учимся считать: a-01 крупно -> монетка +2 -> счёты
    l0 = S("learn", "q") - 0.30
    l1 = S("learn", "end")
    add("learn", "learn", l0, l1, [(l0, 540, 1035, 1.0), (l1, 540, 1035, 1.03)])

    # 3. Магазин: курочка и цыплёнок
    s0 = S("shop", "chip") - 0.42
    s1 = S("shop", "end")
    add("shop", "shop", s0, s1, [(s0, 540, 860, 1.0), (s1, 540, 860, 1.02)])

    # 4. Карта фермы: старт -> после раздела «а»
    add("farm_start", "farm_start", 0.0, 1.45, [(0.0, 540, 930, 1.0), (1.45, 540, 930, 1.02)])
    add("farm_after", "farm_after_a", 0.0, 1.70, [(0.0, 540, 930, 1.02), (1.70, 540, 930, 1.0)])

    # 5. Нарезка заданий: разделы «б»..«е»
    cuts = [
        ("cut_b", -1.05, 1.15),
        ("cut_c", -1.85, 1.20),
        ("cut_d", -1.05, 1.15),
        ("cut_e", -1.05, 1.15),
        ("cut_f", -1.05, 1.80),
    ]
    for scn, a_off, b_off in cuts:
        c = S(scn, "click")
        add(scn, scn, c + a_off, c + b_off, [
            (c + a_off, 540, 1035, 1.0), (c + b_off, 540, 1035, 1.03)])

    # 6. Уход: 3-й корм -> новая карточка
    c0 = S("care", "fed") - 0.50
    c1 = S("care", "ok") + 0.92
    add("care", "care", c0, c1, [(c0, 540, 800, 1.0), (c1, 540, 800, 1.025)])

    # 7. Альбом: 17 видов животных
    al0 = S("album", "start") + 0.02
    al1 = al0 + 2.20
    add("album", "album", al0, al1, [(al0, 540, 900, 1.0), (al1, 540, 900, 1.03)])

    # 8. Ферма на максимуме: все 13 зон + офферы
    add("farm_max", "farm_max", 0.0, 2.75, [(0.0, 540, 930, 1.0), (2.75, 540, 930, 1.02)])

    # 9. Крупные планы зон: курятник, пруд, коровник
    for zs, scn in (("zone_coop", "zone_coop"), ("zone_pond", "zone_pond"), ("zone_cowshed", "zone_cowshed")):
        z0 = S(scn, "start") + 0.02
        add(zs, scn, z0, z0 + 1.28, [(z0, 540, 900, 1.0), (z0 + 1.28, 540, 900, 1.025)])

    # 10. Приз раздела
    p0 = S("prize", "ok") - 0.62
    p1 = S("prize", "ok") + 1.98
    add("prize", "prize", p0, p1, [(p0, 540, 760, 1.0), (p1, 540, 760, 1.03)])

    # 11. Финал на максимальной ферме
    add("final", "farm_max", 0.0, 5.25, [(0.0, 540, 930, 1.04), (5.25, 540, 930, 1.0)])

    return segs


def seg_by_id(segs, sid):
    for s in segs:
        if s["id"] == sid:
            return s
    raise KeyError(sid)


def final_t(segs, sid, scene_t):
    s = seg_by_id(segs, sid)
    return s["t0"] + (scene_t - s["src0"])


def total_duration(segs):
    return segs[-1]["t0"] + segs[-1]["dur"]


# ----------------------------------------------------------------------------
# Звук: голос Герасима (Silero eugene) и Пират (CC0) — только файлы игры
# ----------------------------------------------------------------------------

def decode_clip(path):
    import numpy as np
    ff = ffmpeg_exe()
    p = subprocess.run([ff, "-v", "error", "-i", path, "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"],
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if p.returncode != 0 or not p.stdout:
        raise RuntimeError("не удалось декодировать " + path + ": " + p.stderr.decode("utf-8", "replace")[:200])
    return np.frombuffer(p.stdout, dtype=np.float32).reshape(-1, 2).astype(np.float32)


def trim_silence(x, thr=0.0035, pre=0.03, post=0.07):
    import numpy as np
    env = np.max(np.abs(x), axis=1)
    idx = np.where(env > thr)[0]
    if len(idx) == 0:
        return x
    a = max(0, int(idx[0] - pre * SR))
    b = min(len(x), int(idx[-1] + post * SR))
    return x[a:b].copy()


def active_rms(x, thr=0.006):
    import numpy as np
    env = np.max(np.abs(x), axis=1)
    mask = env > thr
    if not mask.any():
        return 0.0
    return float(np.sqrt(np.mean(x[mask] ** 2)))


_clip_cache = {}


def get_clip(kind, name):
    key = (kind, name)
    if key in _clip_cache:
        return _clip_cache[key].copy()
    import numpy as np
    path = os.path.join(VOICE_DIR if kind == "voice" else DOG_DIR, name + ".mp3")
    if not os.path.exists(path):
        raise RuntimeError("нет аудиофайла игры: " + path)
    x = trim_silence(decode_clip(path))
    rms = active_rms(x)
    peak = float(np.max(np.abs(x)))
    if kind == "voice":
        target_rms = 10 ** (-17.0 / 20.0)
        peak_lim = 10 ** (-1.5 / 20.0)
    else:
        target_rms = 10 ** (-25.8 / 20.0)
        peak_lim = 10 ** (-4.5 / 20.0)
    gain = target_rms / rms if rms > 1e-6 else 1.0
    if peak * gain > peak_lim:
        gain = peak_lim / peak
    x = x * gain
    _clip_cache[key] = x
    return x.copy()


def measure_loudness(wav_path):
    ff = ffmpeg_exe()
    p = subprocess.run([ff, "-hide_banner", "-nostats", "-i", wav_path, "-af", "ebur128=peak=true", "-f", "null", "-"],
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    txt = p.stderr.decode("utf-8", "replace")
    i_vals = re.findall(r"I:\s+(-?[\d.]+)\s+LUFS", txt)
    p_vals = re.findall(r"Peak:\s+(-?[\d.]+)\s+dBFS", txt)
    return (float(i_vals[-1]) if i_vals else None, float(p_vals[-1]) if p_vals else None)


def write_wav(path, mix):
    import numpy as np
    data = np.clip(mix, -1.0, 1.0)
    pcm = (data * 32767.0).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def build_audio(segs, cues, total, out_wav):
    """cues: список (kind, clip, t_final). Мастер: I ~ -16 LUFS, true peak <= -1.5 dBFS."""
    import numpy as np
    n = int(round(total * SR))
    mix = np.zeros((n, 2), dtype=np.float32)
    for kind, clip_name, t in cues:
        clip = get_clip(kind, clip_name)
        start = int(round(t * SR))
        if start < 0 or start >= n:
            continue
        m = min(len(clip), n - start)
        part = clip[:m].copy()
        fi = int(0.004 * SR)
        part[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)[:, None]
        fo = min(int(0.012 * SR), m)
        part[m - fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)[:, None]
        if m < len(clip):
            fcut = min(int(0.25 * SR), m)
            part[m - fcut:] *= np.linspace(1.0, 0.0, fcut, dtype=np.float32)[:, None]
        mix[start:start + m] += part
    fin = int(0.12 * SR)
    mix[:fin] *= np.linspace(0.0, 1.0, fin, dtype=np.float32)[:, None]
    fout = int(0.90 * SR)
    mix[n - fout:] *= np.linspace(1.0, 0.0, fout, dtype=np.float32)[:, None]

    pre_wav = out_wav + ".pre.wav"
    write_wav(pre_wav, mix)
    lufs0, tp0 = measure_loudness(pre_wav)
    ff = ffmpeg_exe()
    target_i = -15.0
    lufs2, tp2 = None, None
    for _ in range(4):
        p = subprocess.run([ff, "-y", "-v", "error", "-i", pre_wav,
                            "-af", "loudnorm=I=%.1f:TP=-2.4:LRA=9" % target_i,
                            "-ar", str(SR), "-ac", "2", out_wav],
                           stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        if p.returncode != 0:
            raise RuntimeError("loudnorm: " + p.stderr.decode("utf-8", "replace")[:400])
        lufs2, tp2 = measure_loudness(out_wav)
        if lufs2 is None:
            break
        diff = -16.0 - lufs2
        if abs(diff) <= 0.35:
            break
        target_i += diff
    try:
        os.remove(pre_wav)
    except OSError:
        pass
    log("  аудио: до мастера I=%.1f LUFS, пик %.1f dBFS; после мастера I=%.1f LUFS, true peak %.1f dBFS" % (
        lufs0 if lufs0 is not None else 0.0, tp0 if tp0 is not None else 0.0,
        lufs2 if lufs2 is not None else 0.0, tp2 if tp2 is not None else 0.0))
    return {"lufs": lufs2, "true_peak": tp2, "pre_lufs": lufs0, "pre_tp": tp0}


def build_cues(segs):
    cues = []

    def c(kind, clip, sid, scene_t, off=0.0):
        cues.append((kind, clip, final_t(segs, sid, scene_t) + off))

    # 1. Хук: приветствие Герасима и радостный лай
    c("voice", "greeting_first", "hook", 0.35)
    c("dog", "bark_happy_2", "hook", S("hook", "ok") + 0.72)

    # 2. Задание a-01: выбор ответа, "Верно!", монетка, счёты
    l = seg_by_id(segs, "learn")
    c("voice", "short_choose_answer", "learn", l["src0"] + 0.16)
    c("voice", "correct_1", "learn", S("learn", "click1") + 0.10)
    c("dog", "yap_1", "learn", S("learn", "coin") + 0.02)
    c("voice", "short_umnitsa", "learn", S("learn", "bead") + 0.12)
    c("dog", "bark_happy_2", "learn", S("learn", "done") + 0.08)

    # 3. Магазин: покупка курочки и цыплёнка
    c("voice", "purchase_1", "shop", S("shop", "hen") + 0.12)
    c("voice", "purchase_2", "shop", S("shop", "chick") + 0.05)
    c("dog", "yap_2", "shop", S("shop", "chick_later") + 0.33)

    # 4. Карта фермы растёт
    c("dog", "bark_happy_2", "farm_start", 0.12)
    c("dog", "bark_happy_3", "farm_after", 0.10)

    # 5. Нарезка заданий «б»..«е»
    c("voice", "short_molodets", "cut_b", S("cut_b", "click") + 0.10)
    c("dog", "yap_1", "cut_b", S("cut_b", "click") + 0.88)
    c("voice", "short_verno", "cut_c", S("cut_c", "click") + 0.10)
    c("dog", "bark_happy_1", "cut_c", S("cut_c", "click") + 0.82)
    c("voice", "short_umnitsa", "cut_d", S("cut_d", "click") + 0.10)
    c("dog", "yap_2", "cut_d", S("cut_d", "click") + 0.88)
    c("voice", "short_otlichno", "cut_e", S("cut_e", "click") + 0.10)
    c("dog", "bark_happy_2", "cut_e", S("cut_e", "click") + 0.88)
    c("voice", "correct_2", "cut_f", S("cut_f", "click") + 0.08)

    # 6. Уход: 3-й корм
    c("voice", "short_feed_question", "care", seg_by_id(segs, "care")["src0"] + 0.08)
    c("voice", "feeding_2", "care", S("care", "fed") + 0.26)

    # 7. Альбом
    c("voice", "correct_3", "album", seg_by_id(segs, "album")["src0"] + 0.08)

    # 8. Ферма на максимуме
    c("voice", "correct_4", "farm_max", 0.15)
    c("dog", "bark_happy_1", "farm_max", 2.55)

    # 9. Зоны
    c("dog", "whine_happy_1", "zone_pond", S("zone_pond", "start") + 0.20)
    c("dog", "yap_1", "zone_pond", S("zone_pond", "start") + 0.85)
    c("dog", "bark_happy_3", "zone_cowshed", S("zone_cowshed", "start") + 0.16)

    # 10. Приз раздела
    c("voice", "section_done_1", "prize", seg_by_id(segs, "prize")["src0"] + 0.12)
    c("dog", "bark_happy_2", "prize", S("prize", "ok") + 0.42)

    # 11. Финал
    c("voice", "section_done_2", "final", 0.55)
    c("dog", "bark_happy_3", "final", 2.45)
    c("dog", "bark_happy_2", "final", 4.15)

    cues.sort(key=lambda x: x[2])
    return cues


# ----------------------------------------------------------------------------
# Титры и подписи (Pillow, только текст/плашки поверх реальных кадров)
# ----------------------------------------------------------------------------

def _font(path, size):
    from PIL import ImageFont
    return ImageFont.truetype(path, max(6, int(size)))


def _text_w(draw, text, font, stroke=0):
    box = draw.textbbox((0, 0), text, font=font, anchor="mm", stroke_width=stroke)
    return box[2] - box[0]


def _scrim_overlay(s, y0, y1, a_max, color=(32, 20, 10)):
    import numpy as np
    from PIL import Image
    Wp, Hp = int(W * s), int(H * s)
    yy = np.arange(Hp, dtype=np.float32) / s
    k = np.clip((yy - y0) / max(1.0, (y1 - y0)), 0.0, 1.0)
    alpha = (a_max * k).astype(np.uint8)
    arr = np.zeros((Hp, Wp, 4), dtype=np.uint8)
    arr[:, :, 0] = color[0]
    arr[:, :, 1] = color[1]
    arr[:, :, 2] = color[2]
    arr[:, :, 3] = alpha[:, None]
    return Image.fromarray(arr, "RGBA")


def draw_chapter(text, s=1.0):
    """Глава-титр: тёмная плашка на месте верхнего бара (0..205) с градиентным сходом."""
    import numpy as np
    from PIL import Image, ImageDraw
    Wp, Hp = int(W * s), int(H * s)
    yy = np.arange(Hp, dtype=np.float32) / s
    aa = np.where(yy <= 205.0, 253.0, np.clip((300.0 - yy) / 95.0, 0.0, 1.0) * 253.0)
    arr = np.zeros((Hp, Wp, 4), dtype=np.uint8)
    arr[..., 0] = 46
    arr[..., 1] = 29
    arr[..., 2] = 13
    arr[..., 3] = aa.astype(np.uint8)[:, None]
    img = Image.fromarray(arr, "RGBA")
    d = ImageDraw.Draw(img)
    size = int(54 * s)
    font = _font(FONT_BOLD, size)
    max_w = int(1010 * s)
    while _text_w(d, text, font, int(5 * s)) > max_w and size > int(28 * s):
        size -= max(1, int(2 * s))
        font = _font(FONT_BOLD, size)
    y = int(100 * s)
    cx = Wp // 2
    d.text((cx, y + int(4 * s)), text, font=font, fill=(12, 7, 3, 180), anchor="mm",
           stroke_width=int(5 * s), stroke_fill=(12, 7, 3, 180))
    d.text((cx, y), text, font=font, fill=(255, 250, 240, 255), anchor="mm",
           stroke_width=int(5 * s), stroke_fill=(46, 29, 13, 255))
    lw = int(96 * s)
    ly = int((100 + 50) * s)
    d.rounded_rectangle([cx - lw, ly, cx + lw, ly + int(6 * s)], radius=int(3 * s), fill=(240, 176, 44, 255))
    return img


def draw_caption(text, s=1.0, y_text=1770):
    """Нижняя подпись: градиентная затемняющая подложка + крупный текст."""
    from PIL import ImageDraw
    Wp, Hp = int(W * s), int(H * s)
    img = _scrim_overlay(s, 1480, 1900, 208)
    d = ImageDraw.Draw(img)
    size = int(60 * s)
    font = _font(FONT_BOLD, size)
    max_w = int(1000 * s)
    while _text_w(d, text, font, int(6 * s)) > max_w and size > int(30 * s):
        size -= max(1, int(2 * s))
        font = _font(FONT_BOLD, size)
    y = int(y_text * s)
    d.text((Wp // 2, y + int(4 * s)), text, font=font, fill=(20, 12, 4, 180), anchor="mm",
           stroke_width=int(6 * s), stroke_fill=(20, 12, 4, 180))
    d.text((Wp // 2, y), text, font=font, fill=(255, 250, 240, 255), anchor="mm",
           stroke_width=int(6 * s), stroke_fill=(58, 36, 16, 255))
    return img


def _pill(d, cx, cy, text, font, bg, fg, s, pad_x=52, height=104, outline=(255, 250, 235)):
    tw = _text_w(d, text, font, 0)
    pw = tw + int(pad_x * 2 * s)
    ph = int(height * s)
    box = [cx - pw // 2, cy - ph // 2, cx + pw // 2, cy + ph // 2]
    d.rounded_rectangle([box[0], box[1] + int(7 * s), box[2], box[3] + int(7 * s)], radius=ph // 2, fill=(15, 9, 4, 110))
    d.rounded_rectangle(box, radius=ph // 2, fill=bg, outline=outline, width=int(5 * s))
    d.text((cx, cy - int(1 * s)), text, font=font, fill=fg, anchor="mm")
    return pw


def draw_title(s=1.0):
    """Хук: титул + оффер поверх низа экрана приветствия."""
    from PIL import ImageDraw
    Wp, Hp = int(W * s), int(H * s)
    img = _scrim_overlay(s, 800, 1090, 232, color=(30, 19, 9))
    d = ImageDraw.Draw(img)
    title = "Ферма Герасима"
    size = int(118 * s)
    font = _font(FONT_BOLD, size)
    while _text_w(d, title, font, int(10 * s)) > int(1010 * s) and size > int(70 * s):
        size -= max(1, int(2 * s))
        font = _font(FONT_BOLD, size)
    ty = int(1175 * s)
    d.text((Wp // 2, ty + int(7 * s)), title, font=font, fill=(15, 9, 4, 190), anchor="mm",
           stroke_width=int(10 * s), stroke_fill=(15, 9, 4, 190))
    d.text((Wp // 2, ty), title, font=font, fill=(255, 247, 228, 255), anchor="mm",
           stroke_width=int(10 * s), stroke_fill=(92, 54, 20, 255))
    f2 = _font(FONT_BOLD, int(54 * s))
    _pill(d, Wp // 2, int(1352 * s), "Учимся считать, играя! 6+", f2, (84, 158, 54), (255, 255, 250), s, pad_x=54, height=112)
    f3 = _font(FONT_BOLD, int(40 * s))
    sub = "Счёт до 100 · таблица умножения · 13 зон фермы"
    d.text((Wp // 2, int(1486 * s) + int(3 * s)), sub, font=f3, fill=(18, 10, 4, 160), anchor="mm",
           stroke_width=int(4 * s), stroke_fill=(18, 10, 4, 160))
    d.text((Wp // 2, int(1486 * s)), sub, font=f3, fill=(255, 246, 226, 245), anchor="mm",
           stroke_width=int(4 * s), stroke_fill=(58, 36, 16, 240))
    return img


def draw_offers(s=1.0):
    """Офферы-плашки 2x2 в нижней полосе (вместо кнопок фермы): 13 зон, 116 покупок и т.д."""
    from PIL import ImageDraw
    Wp, Hp = int(W * s), int(H * s)
    img = _scrim_overlay(s, 1585, 1690, 240, color=(34, 22, 10))
    d = ImageDraw.Draw(img)
    items = [
        ("13 зон фермы", (240, 176, 44), (70, 40, 12)),
        ("116 покупок", (84, 158, 54), (255, 255, 250)),
        ("17 видов животных", (84, 158, 54), (255, 255, 250)),
        ("Голос Герасима и Пират", (240, 176, 44), (70, 40, 12)),
    ]
    cols = [int(292 * s), int(788 * s)]
    rows = [int(1726 * s), int(1846 * s)]
    max_w = int(472 * s)
    for i, (text, bg, fg) in enumerate(items):
        cx = cols[i % 2]
        cy = rows[i // 2]
        size = int(42 * s)
        font = _font(FONT_BOLD, size)
        while _text_w(d, text, font, 0) + int(92 * s) > max_w and size > int(26 * s):
            size -= max(1, int(2 * s))
            font = _font(FONT_BOLD, size)
        _pill(d, cx, cy, text, font, bg, fg, s, pad_x=44, height=94)
    return img


def draw_final(s=1.0):
    from PIL import ImageDraw
    Wp, Hp = int(W * s), int(H * s)
    img = _scrim_overlay(s, 850, 1130, 236, color=(28, 18, 8))
    d = ImageDraw.Draw(img)
    title = "Ферма Герасима"
    size = int(112 * s)
    font = _font(FONT_BOLD, size)
    while _text_w(d, title, font, int(10 * s)) > int(1010 * s) and size > int(70 * s):
        size -= max(1, int(2 * s))
        font = _font(FONT_BOLD, size)
    ty = int(1318 * s)
    d.text((Wp // 2, ty + int(7 * s)), title, font=font, fill=(10, 6, 3, 190), anchor="mm",
           stroke_width=int(10 * s), stroke_fill=(10, 6, 3, 190))
    d.text((Wp // 2, ty), title, font=font, fill=(255, 247, 228, 255), anchor="mm",
           stroke_width=int(10 * s), stroke_fill=(92, 54, 20, 255))
    f2 = _font(FONT_BOLD, int(62 * s))
    _pill(d, Wp // 2, int(1478 * s), "Считаем, играя!", f2, (240, 176, 44), (70, 40, 12), s, pad_x=64, height=122)
    f3 = _font(FONT_BOLD, int(42 * s))
    _pill(d, Wp // 2, int(1622 * s), "В библиотеке детских игр", f3, (84, 158, 54), (255, 255, 250), s, pad_x=48, height=96)
    r = int(60 * s)
    cx, cy = Wp // 2, int(1762 * s)
    d.ellipse([cx - r, cy - r + int(5 * s), cx + r, cy + r + int(5 * s)], fill=(15, 9, 4, 150))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(84, 158, 54, 255), outline=(255, 252, 240, 255), width=int(6 * s))
    f4 = _font(FONT_BOLD, int(60 * s))
    d.text((cx, cy - int(2 * s)), "6+", font=f4, fill=(255, 252, 240, 255), anchor="mm")
    return img


def draw_fade(s=1.0, color=(28, 18, 9)):
    from PIL import Image
    return Image.new("RGBA", (int(W * s), int(H * s)), color + (255,))


def build_overlays(segs, s, ov_dir):
    """PNG титров/подписей: список {name, path, t_in, t_out, fi, fo}."""
    os.makedirs(ov_dir, exist_ok=True)
    items = []
    total = total_duration(segs)

    def save(name, img):
        p = os.path.join(ov_dir, name + ".png")
        img.save(p)
        return p

    def add(name, img, t_in, t_out, fi=0.22, fo=0.22):
        items.append({"name": name, "path": save(name, img), "t_in": t_in, "t_out": t_out, "fi": fi, "fo": fo})

    seg = lambda sid: seg_by_id(segs, sid)

    # общие фейды
    add("o_fadein", draw_fade(s), -0.02, 0.42, 0.001, 0.42)
    add("o_fadeout", draw_fade(s), total - 0.55, total + 0.05, 0.55, 0.001)

    # хук: титул + оффер; финал
    add("o_title", draw_title(s), 0.22, final_t(segs, "hook", S("hook", "ok")) - 0.06, 0.35, 0.22)
    add("o_final", draw_final(s), seg("final")["t0"] + 0.40, total - 0.30, 0.45, 0.25)

    # «главы» (верхняя плашка)
    def chap(name, text, sid, t_in, t_out, fi=0.16, fo=0.16):
        add(name, draw_chapter(text, s), t_in, t_out, fi, fo)

    # нижние подписи
    def cap(name, text, sid, t_in, t_out, fi=0.16, fo=0.16):
        add(name, draw_caption(text, s), t_in, t_out, fi, fo)

    # учимся считать (a-01)
    le = seg("learn")
    chap("ch_learn1", "Считаем цыплят — и показываем ответ", "learn",
         le["t0"] + 0.10, final_t(segs, "learn", S("learn", "click1")) - 0.04)
    chap("ch_learn2", "Верно! Монетка +2", "learn",
         final_t(segs, "learn", S("learn", "click1")) + 0.12, final_t(segs, "learn", S("learn", "ab_open")) + 0.08)
    chap("ch_learn3", "Считаем на счётах — учимся понимать число", "learn",
         final_t(segs, "learn", S("learn", "ab_open")) + 0.18, seg("learn")["t0"] + seg("learn")["dur"] - 0.04)

    # магазин (нижняя подпись: в кадре модалки покупки и доставки)
    cap("cp_shop", "Магазин: новые друзья на ферме", "shop",
        seg("shop")["t0"] + 0.10, seg("shop")["t0"] + seg("shop")["dur"] - 0.04)

    # карта фермы
    chap("ch_farm1", "Старт: дом, колодец и загон с Ромашкой", "farm_start",
         seg("farm_start")["t0"] + 0.08, seg("farm_start")["t0"] + seg("farm_start")["dur"] - 0.03)
    chap("ch_farm2", "Раздел «а» пройден — открылись Курятник и Поле!", "farm_after",
         seg("farm_after")["t0"] + 0.08, seg("farm_after")["t0"] + seg("farm_after")["dur"] - 0.03)

    # нарезка заданий
    for sid, text in (
        ("cut_b", "Раздел «б» · Счёт до 20"),
        ("cut_c", "Раздел «в» · Умножение"),
        ("cut_d", "Раздел «г» · Таблица умножения"),
        ("cut_e", "Раздел «д» · Счёт до 100"),
        ("cut_f", "Раздел «е» · Микс заданий"),
    ):
        chap("ch_" + sid, text, sid, seg(sid)["t0"] + 0.08, seg(sid)["t0"] + seg(sid)["dur"] - 0.03)

    # уход и альбом
    cap("cp_care", "Каждый 3-й корм — новая карточка и трюк", "care",
        seg("care")["t0"] + 0.10, seg("care")["t0"] + seg("care")["dur"] - 0.04)
    cap("cp_album", "Альбом: 17 видов животных", "album",
        seg("album")["t0"] + 0.10, seg("album")["t0"] + seg("album")["dur"] - 0.04)

    # ферма на максимуме + офферы
    chap("ch_max", "Ферма на максимуме", "farm_max",
         seg("farm_max")["t0"] + 0.08, seg("farm_max")["t0"] + seg("farm_max")["dur"] - 0.04)
    add("o_offers", draw_offers(s), seg("farm_max")["t0"] + 0.35, seg("farm_max")["t0"] + seg("farm_max")["dur"] - 0.02, 0.28, 0.08)

    # зоны
    chap("ch_coop", "Курятник: цыплята, курочки, петушки", "zone_coop",
         seg("zone_coop")["t0"] + 0.06, seg("zone_coop")["t0"] + seg("zone_coop")["dur"] - 0.03)
    chap("ch_pond", "Пруд: рыбки, утки и гуси", "zone_pond",
         seg("zone_pond")["t0"] + 0.06, seg("zone_pond")["t0"] + seg("zone_pond")["dur"] - 0.03)
    chap("ch_cowshed", "Коровник: коровы и телята", "zone_cowshed",
         seg("zone_cowshed")["t0"] + 0.06, seg("zone_cowshed")["t0"] + seg("zone_cowshed")["dur"] - 0.03)

    # приз
    cap("cp_prize", "Приз раздела ждёт на ферме!", "prize",
        seg("prize")["t0"] + 0.10, seg("prize")["t0"] + seg("prize")["dur"] - 0.04)

    return items


# ----------------------------------------------------------------------------
# Сборка видео (покадрово, Python -> ffmpeg)
# ----------------------------------------------------------------------------

def cam_at(seg, st):
    ks = seg["cam"]
    if st <= ks[0][0]:
        return ks[0][1], ks[0][2], ks[0][3]
    for i in range(len(ks) - 1):
        a, b = ks[i], ks[i + 1]
        if st <= b[0]:
            k = (st - a[0]) / (b[0] - a[0]) if b[0] > a[0] else 1.0
            k = k * k * (3 - 2 * k)
            return (a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k)
    return ks[-1][1], ks[-1][2], ks[-1][3]


def cam_box(cam):
    """Прямоугольник кропа в исходном кадре 1080x1920 по (cx, cy, zoom)."""
    cx, cy, zoom = cam
    cw = W / zoom
    chh = H / zoom
    left = min(max(cx - cw / 2.0, 0.0), W - cw)
    top = min(max(cy - chh / 2.0, 0.0), H - chh)
    return left, top, cw, chh


def _pick_frame(sc, src_t):
    times = sc["times"]
    idx = len(times) - 1
    lo, hi = 0, len(times) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if times[mid] <= src_t:
            idx = mid
            lo = mid + 1
        else:
            hi = mid - 1
    if src_t < times[0]:
        idx = 0
    return idx


def render_scene_frame(scn, src_t, cam, out_size):
    from PIL import Image
    sc = scene(scn)
    idx = _pick_frame(sc, src_t)
    img = Image.open(sc["frames"][idx][1])
    img.load()
    if img.size != (W, H):
        img = img.resize((W, H), Image.BICUBIC)
    left, top, cw, chh = cam_box(cam)
    box = (int(round(left)), int(round(top)), int(round(left + cw)), int(round(top + chh)))
    if box == (0, 0, W, H) and out_size == (W, H):
        return img.convert("RGB")
    return img.crop(box).resize(out_size, Image.BICUBIC)


_overlay_img_cache = {}
_tap_sprite_cache = {}


def tap_sprite():
    from PIL import Image, ImageDraw
    if "s" not in _tap_sprite_cache:
        size = 220
        img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        c = size // 2
        d.ellipse([c - 46, c - 46, c + 46, c + 46], fill=(255, 255, 255, 105))
        d.ellipse([c - 54, c - 54, c + 54, c + 54], outline=(255, 255, 255, 205), width=10)
        _tap_sprite_cache["s"] = img
    return _tap_sprite_cache["s"]


def paste_overlay(base, path, k):
    """Накладывает RGBA-титр с прозрачностью k (0..1)."""
    from PIL import Image
    if path not in _overlay_img_cache:
        ov = Image.open(path)
        ov.load()
        _overlay_img_cache[path] = ov.convert("RGBA")
    ov = _overlay_img_cache[path]
    if ov.size != base.size:
        ov = ov.resize(base.size, Image.BILINEAR)
    if k >= 0.999:
        base.paste(ov, (0, 0), ov)
        return
    lut = [int(v * k) for v in range(256)]
    r, g, b, a = ov.split()
    a2 = a.point(lut)
    faded = Image.merge("RGBA", (r, g, b, a2))
    base.paste(faded, (0, 0), faded)


def paste_tap(base, ox, oy, k, zoom, scale):
    """«Касание»: расходящееся белое кольцо; k — фаза 0..1, ox/oy — в пикселях кадра."""
    from PIL import Image
    f = 0.62 + 0.78 * k
    size = max(8, int(220 * f * zoom * scale))
    spr = tap_sprite().resize((size, size), Image.BILINEAR)
    alpha = max(0.0, 1.0 - k) ** 1.25 * 0.9
    if alpha <= 0.01:
        return
    lut = [int(v * alpha) for v in range(256)]
    r, g, b, a = spr.split()
    a2 = a.point(lut)
    faded = Image.merge("RGBA", (r, g, b, a2))
    base.paste(faded, (int(ox - size / 2), int(oy - size / 2)), faded)


def compose_video(segs, overlays, total, scale, fps, out_path, preset, crf):
    from PIL import Image
    Wp, Hp = int(round(W * scale)), int(round(H * scale))
    out_size = (Wp, Hp)
    ff = ffmpeg_exe()
    wav = os.path.join(TMP, "mix.wav")
    cmd = [
        ff, "-y", "-v", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "%dx%d" % (Wp, Hp), "-r", str(fps), "-i", "-",
        "-i", wav,
        "-c:v", "libx264", "-preset", preset, "-crf", str(crf),
        "-profile:v", "high", "-pix_fmt", "yuv420p", "-r", str(fps), "-g", str(fps * 2),
        "-c:a", "aac", "-b:a", "128k", "-ar", str(SR), "-ac", "2",
        "-movflags", "+faststart", "-shortest", out_path,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    n_frames = int(round(total * fps))
    seg_i = 0
    t_start = time.time()
    TAP_DUR = 0.40
    for i in range(n_frames):
        t = i / float(fps)
        while seg_i < len(segs) - 1 and t >= segs[seg_i]["t0"] + segs[seg_i]["dur"]:
            seg_i += 1
        sg = segs[seg_i]
        st = sg["src0"] + (t - sg["t0"])
        cam = cam_at(sg, st)
        frame = render_scene_frame(sg["scene"], st, cam, out_size).convert("RGB")
        # «касания» внутри этого сегмента
        sc = scene(sg["scene"])
        for (tt, sx, sy) in sc.get("taps", []):
            if not (sg["src0"] - 0.05 <= tt <= sg["src1"]):
                continue
            tf = sg["t0"] + (tt - sg["src0"])
            if t < tf - 0.01 or t > tf + TAP_DUR:
                continue
            k = max(0.0, min(1.0, (t - tf) / TAP_DUR))
            left, top, cw, chh = cam_box(cam)
            ox = (sx - left) * (Wp / cw)
            oy = (sy - top) * (Hp / chh)
            paste_tap(frame, ox, oy, k, cam[2], Wp / float(W))
        for ov in overlays:
            if ov["t_in"] <= t <= ov["t_out"]:
                fi = (t - ov["t_in"]) / ov["fi"] if ov["fi"] > 0 else 1.0
                fo = (ov["t_out"] - t) / ov["fo"] if ov["fo"] > 0 else 1.0
                k = max(0.0, min(1.0, fi, fo))
                if k > 0.003:
                    paste_overlay(frame, ov["path"], k)
        try:
            proc.stdin.write(frame.tobytes())
        except Exception as exc:  # noqa: BLE001
            err = proc.stderr.read().decode("utf-8", "replace")
            raise RuntimeError("ffmpeg упал на кадре %d: %s %s" % (i, exc, err[:500]))
        if (i + 1) % 300 == 0:
            log("  кадр %d/%d (%.0f с)" % (i + 1, n_frames, time.time() - t_start))
    proc.stdin.close()
    rc = proc.wait()
    err = proc.stderr.read().decode("utf-8", "replace")
    if rc != 0:
        raise RuntimeError("ffmpeg вернул код %d: %s" % (rc, err[:800]))


def ffmpeg_streams(path):
    ff = ffmpeg_exe()
    p = subprocess.run([ff, "-hide_banner", "-i", path], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    txt = p.stderr.decode("utf-8", "replace")
    lines = []
    for ln in txt.splitlines():
        s = ln.strip()
        if s.startswith("Duration:") or s.startswith("Stream #"):
            lines.append(s)
    p2 = subprocess.run([ff, "-hide_banner", "-nostats", "-i", path, "-af", "volumedetect", "-vn", "-f", "null", "-"],
                        stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    t2 = p2.stderr.decode("utf-8", "replace")
    mv = re.search(r"mean_volume:\s+(-?[\d.]+)\s+dB", t2)
    mx = re.search(r"max_volume:\s+(-?[\d.]+)\s+dB", t2)
    lufs, tp = measure_loudness(path)
    return {"lines": lines, "mean_volume": float(mv.group(1)) if mv else None,
            "max_volume": float(mx.group(1)) if mx else None, "lufs": lufs, "true_peak": tp}


def make_720(src1080, out720):
    ff = ffmpeg_exe()
    cmd = [
        ff, "-y", "-v", "error", "-i", src1080,
        "-vf", "scale=720:1280:flags=lanczos",
        "-c:v", "libx264", "-preset", "medium", "-crf", "20",
        "-profile:v", "high", "-level", "3.1", "-pix_fmt", "yuv420p",
        "-r", str(FPS), "-g", str(FPS * 2),
        "-c:a", "copy", "-movflags", "+faststart", out720,
    ]
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if p.returncode != 0:
        raise RuntimeError("720p: " + p.stderr.decode("utf-8", "replace")[:500])


def make_contact_sheet(video, segs, out_path):
    from PIL import Image, ImageDraw
    total = total_duration(segs)
    sg = lambda sid: seg_by_id(segs, sid)
    picks = [
        ("Хук: титул", sg("hook"), 1.15),
        ("Ответ +2", sg("learn"), final_t(segs, "learn", S("learn", "click1")) + 0.55 - sg("learn")["t0"]),
        ("Счёты: 5 и 5", sg("learn"), final_t(segs, "learn", S("learn", "bead")) + 0.55 - sg("learn")["t0"]),
        ("Магазин", sg("shop"), S("shop", "chip") + 0.25 - sg("shop")["src0"]),
        ("Новый друг", sg("shop"), S("shop", "hen") + 0.55 - sg("shop")["src0"]),
        ("Карта: старт", sg("farm_start"), 0.8),
        ("Карта: после «а»", sg("farm_after"), 0.9),
        ("«б» до 20", sg("cut_b"), 1.6),
        ("«в» умножение", sg("cut_c"), 1.9),
        ("«г» таблица", sg("cut_d"), 1.6),
        ("«д» до 100", sg("cut_e"), 1.6),
        ("«е» микс", sg("cut_f"), 1.6),
        ("Кормление", sg("care"), 1.45),
        ("Альбом", sg("album"), 1.1),
        ("Ферма-максимум", sg("farm_max"), 2.0),
        ("Курятник", sg("zone_coop"), 0.7),
        ("Пруд", sg("zone_pond"), 0.7),
        ("Коровник", sg("zone_cowshed"), 0.7),
        ("Приз", sg("prize"), 0.45),
        ("Финал", sg("final"), 3.9),
    ]
    tmp = os.path.join(TMP, "cs")
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp)
    ff = ffmpeg_exe()
    cols, rows = 5, 4
    cw, ch = 216, 384
    pad = 10
    lab_h = 34
    sheet_w = cols * cw + (cols + 1) * pad
    sheet_h = rows * (ch + lab_h) + (rows + 1) * pad
    sheet = Image.new("RGB", (sheet_w, sheet_h), (250, 246, 234))
    d = ImageDraw.Draw(sheet)
    font = _font(FONT_BOLD, 16)
    for i, (label, sgx, rel) in enumerate(picks):
        tt = sgx["t0"] + rel
        if tt < 0:
            tt = 0.0
        if tt > total - 0.05:
            tt = total - 0.05
        fpath = os.path.join(tmp, "p%02d.jpg" % i)
        subprocess.run([ff, "-y", "-v", "error", "-ss", "%.3f" % tt, "-i", video, "-frames:v", "1", "-q:v", "2", fpath], check=True)
        im = Image.open(fpath).convert("RGB").resize((cw, ch), Image.LANCZOS)
        c = i % cols
        r = i // cols
        x = pad + c * (cw + pad)
        y = pad + r * (ch + lab_h + pad)
        sheet.paste(im, (x, y))
        d.text((x + 4, y + ch + 7), "%s · %05.2f с" % (label, tt), font=font, fill=(60, 40, 16))
    sheet.save(out_path, quality=90)
    shutil.rmtree(tmp, ignore_errors=True)


def check_faststart(path):
    with open(path, "rb") as f:
        data = f.read(2 * 1024 * 1024)
    i_moov = data.find(b"moov")
    i_mdat = data.find(b"mdat")
    return i_moov != -1 and i_mdat != -1 and i_moov < i_mdat


# ----------------------------------------------------------------------------
# Точка входа
# ----------------------------------------------------------------------------

def montage(preview=False):
    global W, H, FPS
    os.makedirs(TMP, exist_ok=True)
    os.makedirs(OV, exist_ok=True)
    segs = build_timeline()
    total = total_duration(segs)
    log("Таймлайн:")
    for s in segs:
        log("  %-12s %6.2f–%6.2f (%4.2f с)  сцена %s [%.2f..%.2f]" % (
            s["id"], s["t0"], s["t0"] + s["dur"], s["dur"], s["scene"], s["src0"], s["src1"]))
    log("Итого: %.2f с" % total)
    if not (45.0 <= total <= 60.0):
        log("  ВНИМАНИЕ: длительность %.2f с вне диапазона 45–60 с" % total)

    scale = 0.5 if preview else 1.0
    fps = 15 if preview else FPS

    cues = build_cues(segs)
    overlays = build_overlays(segs, scale, OV if not preview else os.path.join(TMP, "ov_prev"))
    out1080 = os.path.join(TMP, "preview.mp4") if preview else os.path.join(PROMO, "ferma_gerasim_promo_1080x1920.mp4")
    out720 = os.path.join(PROMO, "ferma_gerasim_promo_720x1280.mp4")

    log("Аудио:")
    mix_info = build_audio(segs, cues, total, os.path.join(TMP, "mix.wav"))
    for kind, clip, t in cues:
        log("  %6.2f с  %-5s %s" % (t, kind, clip))

    log("Видео: %s (%dx%d, %d fps)" % (out1080, int(W * scale), int(H * scale), fps))
    compose_video(segs, overlays, total, scale, fps,
                  out1080, "veryfast" if preview else "medium", 27 if preview else 23.0)
    if preview:
        log("Черновик готов: " + out1080)
        return

    log("720p из 1080p...")
    make_720(out1080, out720)
    log("Контакт-лист...")
    sheet = os.path.join(PROMO, "storyboard_sheet.jpg")
    make_contact_sheet(out1080, segs, sheet)

    res = {"total": total, "audio": mix_info, "files": {}}
    for p in (out1080, out720, sheet):
        info = {"size_bytes": os.path.getsize(p), "sha256": sha256_file(p)}
        if p != sheet:
            info.update(ffmpeg_streams(p))
            info["faststart"] = check_faststart(p)
            log(os.path.basename(p) + ": %.2f МБ, SHA-256 %s, faststart=%s" % (
                info["size_bytes"] / 1048576.0, info["sha256"], info["faststart"]))
            for ln in info["lines"]:
                log("  " + ln)
            log("  mean_volume=%s dB, max_volume=%s dB, I=%s LUFS, TP=%s dBFS" % (
                info["mean_volume"], info["max_volume"], info["lufs"], info["true_peak"]))
        else:
            log(os.path.basename(p) + ": %d байт, SHA-256 %s" % (info["size_bytes"], info["sha256"]))
        res["files"][os.path.basename(p)] = info
    with open(os.path.join(TMP, "result.json"), "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, indent=2)
    log("Готово: %.2f с" % total)
    if "--keep-tmp" not in sys.argv:
        shutil.rmtree(TMP, ignore_errors=True)
        log("Временные файлы promo/_tmp удалены")


def main():
    args = sys.argv[1:]
    only = None
    for a in args:
        if a.startswith("--only="):
            only = a.split("=", 1)[1].split(",")
    need_capture = "--from-capture" not in args and "--preview" not in args
    if "--capture-only" in args:
        capture_all(only)
        return
    if need_capture or not os.path.exists(os.path.join(CAP, "hook", "meta.json")):
        capture_all(only)
    montage(preview="--preview" in args)


if __name__ == "__main__":
    main()
