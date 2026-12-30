#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Сборка проморолика «Ферма Герасима» (M5-A).

Концепция «ускоренный прогресс»: от пустой фермы до максимальной.
Только реальные кадры игры (index.html в Chrome headless через CDP,
viewport 1080x1920 CSS-пикселей, deviceScaleFactor 1), реальные аудиофайлы
игры (голос Герасима Silero eugene + собака Пират CC0).

Запуск:
  python tools/build_promo.py               # полная сборка (захват + монтаж + 720p + контакт-лист)
  python tools/build_promo.py --from-capture  # монтаж из сохранённого захвата promo/_tmp/cap
  python tools/build_promo.py --capture-only  # только захват сцен
  python tools/build_promo.py --preview       # быстрый черновик 540x960 15 fps
"""
import base64
import functools
import http.server
import json
import math
import os
import re
import shutil
import socket
import socketserver
import struct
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
SR = 48000  # частота микса

FONT_BOLD = r"C:\Windows\Fonts\segoeuib.ttf"
FONT_REG = r"C:\Windows\Fonts\segoeui.ttf"


def log(msg):
    print(msg, flush=True)


# ----------------------------------------------------------------------------
# ffmpeg из imageio-ffmpeg
# ----------------------------------------------------------------------------

def ffmpeg_exe():
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def run(cmd, **kw):
    return subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **kw)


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

        self.port = free_port()
        self.httpd = socketserver.ThreadingTCPServer(("127.0.0.1", self.port), Q)
        self.httpd.daemon_threads = True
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

    def wait_js(self, expr, timeout=25, interval=0.08):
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
        raise TimeoutError("wait_js: " + expr[:120] + (" err=" + str(err) if err else ""))

    def shot(self, path, fmt="png", quality=92):
        params = {"format": fmt}
        if fmt == "jpeg":
            params["quality"] = quality
        r = self.send("Page.captureScreenshot", params, timeout=60)
        with open(path, "wb") as f:
            f.write(base64.b64decode(r["data"]))

    def mouse_click(self, x, y, hold=0.08):
        self.send("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y, "button": "none"})
        time.sleep(0.04)
        self.send("Input.dispatchMouseEvent", {"type": "mousePressed", "x": x, "y": y, "button": "left", "clickCount": 1})
        time.sleep(hold)
        self.send("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": x, "y": y, "button": "left", "clickCount": 1})

    def click_selector(self, sel, hold=0.08):
        js = ("(function(){var e=document.querySelector(%s); if(!e) return null;"
              "var r=e.getBoundingClientRect();"
              "return JSON.stringify({x:r.left+r.width/2, y:r.top+r.height/2, w:r.width, h:r.height,"
              "vis: r.width>0&&r.height>0});})()") % json.dumps(sel)
        r = self.evaluate(js)
        if not r:
            raise RuntimeError("элемент не найден: " + sel)
        o = json.loads(r)
        if not o["vis"]:
            raise RuntimeError("элемент не виден: " + sel)
        self.mouse_click(o["x"], o["y"], hold)
        return o

    def close(self):
        self._closed = True
        try:
            self.ws.close()
        except Exception:
            pass


class Browser:
    def __init__(self, url, width=W, height=H):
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
            "deviceScaleFactor": 1, "mobile": False,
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
  if (!O || O.keep) {
    return JSON.stringify({coins: F.Economy.balance(F.App.getState()), kept: true});
  }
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
      attempts: 0, currentParams: null, seed: 4242, rewarded: []
    };
  } else if (O.targetId) {
    st.series = {
      sectionId: O.targetId.split('-')[0], ids: [O.targetId], index: 0,
      attempts: 0, currentParams: null, seed: 4242, rewarded: []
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
    cdp.wait_js("document.readyState === 'complete' && window.Ferma && Ferma.App && Ferma.App.getState()", timeout=30)
    time.sleep(0.35)
    if dismiss_greeting:
        cdp.evaluate("(function(){var x=document.querySelector('[data-testid=\"hero-scene-ok\"]'); if(x){x.click(); return 1;} return 0;})()")
        time.sleep(0.25)
    # звук в захвате не нужен; на кадры не влияет
    cdp.evaluate("(function(){try{ if(window.Ferma && Ferma.Audio && Ferma.Audio.mute) Ferma.Audio.mute(true); }catch(e){} return 1;})()")


def answer_id(cdp):
    return cdp.evaluate("(function(){var c=Ferma.App.getCurrent(); return (c && c.instance) ? c.instance.answerId : '';})()")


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
        self.active = False

    def _on_frame(self, p):
        if not self.active:
            return
        md = p.get("metadata", {})
        raw = base64.b64decode(p.get("data", ""))
        idx = len(self.frames)
        fn = "f_%05d.jpg" % idx
        with open(os.path.join(self.dir, fn), "wb") as f:
            f.write(raw)
        self.frames.append((time.time(), fn))
        self.cdp.send_async("Page.screencastFrameAck", {"sessionId": p.get("sessionId")})

    def mark(self, name):
        self.marks[name] = time.time()

    def __enter__(self):
        self.active = True
        self.cdp.on("Page.screencastFrame", self._on_frame)
        self.cdp.send("Page.startScreencast", {
            "format": "jpeg", "quality": 86, "maxWidth": W, "maxHeight": H, "everyNthFrame": 1,
        })
        return self

    def __exit__(self, *a):
        time.sleep(0.15)
        try:
            self.cdp.send("Page.stopScreencast")
        except Exception:
            pass
        self.active = False
        time.sleep(0.1)
        meta = {
            "marks": self.marks,
            "frames": [t for (t, _) in self.frames],
            "files": [f for (_, f) in self.frames],
        }
        with open(os.path.join(self.dir, "meta.json"), "w", encoding="utf-8") as f:
            json.dump(meta, f)
        log("  сцена %-14s кадров %4d, длительность %.2f с" % (
            self.name, len(self.frames),
            (self.frames[-1][0] - self.frames[0][0]) if len(self.frames) > 1 else 0))


def open_exercise(cdp, ex_id):
    sec = ex_id.split("-")[0]
    cdp.evaluate("Ferma.App.showScreen('exercise',{sectionId:%s, id:%s}); 1" % (json.dumps(sec), json.dumps(ex_id)))


def scene_title(cdp, url):
    fresh_page(cdp, url, dismiss_greeting=False)
    time.sleep(1.0)
    cdp.shot(os.path.join(CAP, "title.png"))


def scene_ex_a(cdp, url):
    fresh_page(cdp, url)
    prep_state(cdp, {"keep": True})
    cdp.evaluate("(function(){var st=Ferma.App.getState(); st.series={sectionId:'a', ids:['a-01','a-02'], index:0, attempts:0, currentParams:null, seed:4242, rewarded:[]}; Ferma.Storage.save(st); return 1;})()")
    time.sleep(0.4)
    with SceneRecorder(cdp, "ex_a") as rec:
        open_exercise(cdp, "a-01")
        rec.mark("q1")
        time.sleep(2.4)
        a1 = answer_id(cdp)
        rec.mark("click1")
        cdp.click_selector('.fg-option[data-option-id="%s"]' % a1)
        time.sleep(1.7)
        rec.mark("next1")
        cdp.click_selector(".fg-next")
        time.sleep(1.8)
        rec.mark("q2")
        a2 = answer_id(cdp)
        rec.mark("click2")
        cdp.click_selector('.fg-option[data-option-id="%s"]' % a2)
        time.sleep(1.35)
        rec.mark("coin1")
        cdp.click_selector('.app-coin[data-coin-id="pc:a-01:first"]')
        time.sleep(1.05)
        rec.mark("coin2")
        cdp.click_selector('.app-coin[data-coin-id="pc:a-02:first"]')
        time.sleep(0.9)


def scene_shop(cdp, url):
    fresh_page(cdp, url)
    prep_state(cdp, {"giftDays": 1, "fullSecs": ["a"]})
    cdp.evaluate("Ferma.App.showScreen('shop', {from:'farm'}); 1")
    time.sleep(0.9)
    with SceneRecorder(cdp, "shop") as rec:
        rec.mark("home")
        time.sleep(0.7)
        rec.mark("hen_click")
        cdp.click_selector('[data-testid="shop-buy-hen"]')
        time.sleep(0.45)
        rec.mark("hen_modal")
        time.sleep(1.25)
        rec.mark("hen_ok")
        cdp.click_selector('[data-testid="hero-scene-ok"]')
        time.sleep(0.55)
        cdp.click_selector('[data-testid="shop-delivery-skip"]')
        time.sleep(0.4)
        rec.mark("chick_click")
        cdp.click_selector('[data-testid="shop-buy-chick"]')
        time.sleep(0.45)
        rec.mark("chick_modal")
        time.sleep(1.2)
        rec.mark("chick_ok")
        cdp.click_selector('[data-testid="hero-scene-ok"]')
        time.sleep(0.55)
        cdp.click_selector('[data-testid="shop-delivery-skip"]')
        time.sleep(0.35)
        rec.mark("coop")
        cdp.evaluate("Ferma.App.showScreen('zone', {zoneId:'coop'}); 1")
        time.sleep(1.8)


def scene_farm_stills(cdp, url):
    fresh_page(cdp, url)
    prep_state(cdp, {"keep": True})
    cdp.evaluate("Ferma.App.showScreen('farm'); 1")
    time.sleep(1.0)
    cdp.shot(os.path.join(CAP, "farm_fresh.png"))
    prep_state(cdp, {"giftDays": 1, "fullSecs": ["a"]})
    cdp.evaluate("Ferma.App.showScreen('farm'); 1")
    time.sleep(1.0)
    cdp.shot(os.path.join(CAP, "farm_after_a.png"))
    prep_state(cdp, {"giftDays": 150, "fullSecs": ["a", "b", "c", "d", "e", "f"], "max": True})
    cdp.evaluate("Ferma.App.showScreen('farm'); 1")
    time.sleep(1.2)
    cdp.shot(os.path.join(CAP, "farm_max.png"))
    cdp.evaluate("Ferma.App.showScreen('sections'); 1")
    time.sleep(1.0)
    cdp.shot(os.path.join(CAP, "sections_max.png"))


def scene_cut(cdp, url, name, opts, ex_id):
    fresh_page(cdp, url)
    o = dict(opts)
    o["targetId"] = ex_id
    prep_state(cdp, o)
    with SceneRecorder(cdp, name) as rec:
        open_exercise(cdp, ex_id)
        rec.mark("q")
        time.sleep(2.1)
        ans = answer_id(cdp)
        rec.mark("click")
        cdp.click_selector('.fg-option[data-option-id="%s"]' % ans)
        time.sleep(1.7)


def scene_care(cdp, url):
    fresh_page(cdp, url)
    prep_state(cdp, {"giftDays": 1, "fullSecs": ["a"], "owned": ["hen", "chick"], "care": {"chick": 2}})
    cdp.evaluate("Ferma.App.showScreen('zone', {zoneId:'coop'}); 1")
    time.sleep(0.9)
    with SceneRecorder(cdp, "care") as rec:
        rec.mark("zone")
        cdp.evaluate("Ferma.App.openCare('coop'); 1")
        time.sleep(0.95)
        rec.mark("panel")
        time.sleep(0.95)
        rec.mark("fed")
        cdp.click_selector('[data-testid="care-feed-quick"]')
        time.sleep(0.35)
        rec.mark("modal")
        time.sleep(1.75)
        rec.mark("ok")
        cdp.click_selector('[data-testid="hero-scene-ok"]')
        time.sleep(0.9)


def scene_album(cdp, url):
    fresh_page(cdp, url)
    prep_state(cdp, {"giftDays": 150, "fullSecs": ["a", "b", "c", "d", "e", "f"], "max": True})
    cdp.evaluate("Ferma.App.showScreen('album'); 1")
    time.sleep(0.9)
    with SceneRecorder(cdp, "album") as rec:
        rec.mark("top")
        time.sleep(0.35)
        # плавная прокрутка альбома средствами страницы (rAF)
        cdp.evaluate("""(function(){
          window.__promoScroll = function(to, ms){
            var t0 = performance.now();
            function step(now){
              var k = Math.min(1, (now - t0) / ms);
              var e = k < 0.5 ? 2*k*k : 1 - Math.pow(-2*k + 2, 2) / 2;
              window.scrollTo(0, Math.round(to * e));
              if (k < 1) requestAnimationFrame(step);
            }
            requestAnimationFrame(step);
          };
          window.__promoScroll(980, 2300);
          return 1;
        })()""")
        time.sleep(2.5)


def scene_zone_max(cdp, url, name, zone):
    fresh_page(cdp, url)
    prep_state(cdp, {"giftDays": 150, "fullSecs": ["a", "b", "c", "d", "e", "f"], "max": True})
    cdp.evaluate("Ferma.App.showScreen('zone', {zoneId:%s}); 1" % json.dumps(zone))
    time.sleep(0.9)
    with SceneRecorder(cdp, name) as rec:
        rec.mark("start")
        time.sleep(3.4)


def scene_prize(cdp, url):
    fresh_page(cdp, url)
    prep_state(cdp, {"giftDays": 150, "fullSecs": ["a", "b", "c", "d", "e", "f"], "max": True})
    cdp.evaluate("Ferma.App.showScreen('prize', {sectionId:'a'}); 1")
    time.sleep(1.6)
    cdp.shot(os.path.join(CAP, "prize.png"))


CAPTURE_PLAN = [
    ("title", lambda cdp, url: scene_title(cdp, url)),
    ("ex_a", lambda cdp, url: scene_ex_a(cdp, url)),
    ("shop", lambda cdp, url: scene_shop(cdp, url)),
    ("farm_stills", lambda cdp, url: scene_farm_stills(cdp, url)),
    ("cut_b", lambda cdp, url: scene_cut(cdp, url, "cut_b", {"giftDays": 20, "fullSecs": ["a"], "partialSec": "b", "partialCount": 6}, "b-07")),
    ("cut_c", lambda cdp, url: scene_cut(cdp, url, "cut_c", {"giftDays": 20, "fullSecs": ["a", "b"], "partialSec": "c", "partialCount": 0}, "c-01")),
    ("cut_d", lambda cdp, url: scene_cut(cdp, url, "cut_d", {"giftDays": 20, "fullSecs": ["a", "b", "c"], "partialSec": "d", "partialCount": 0}, "d-01")),
    ("cut_e", lambda cdp, url: scene_cut(cdp, url, "cut_e", {"giftDays": 20, "fullSecs": ["a", "b", "c", "d"], "partialSec": "e", "partialCount": 0}, "e-04")),
    ("cut_f", lambda cdp, url: scene_cut(cdp, url, "cut_f", {"giftDays": 20, "fullSecs": ["a", "b", "c", "d", "e"], "partialSec": "f", "partialCount": 0}, "f-01")),
    ("care", lambda cdp, url: scene_care(cdp, url)),
    ("album", lambda cdp, url: scene_album(cdp, url)),
    ("zone_coop_max", lambda cdp, url: scene_zone_max(cdp, url, "zone_coop_max", "coop")),
    ("zone_pond_max", lambda cdp, url: scene_zone_max(cdp, url, "zone_pond_max", "pond")),
    ("zone_cowshed_max", lambda cdp, url: scene_zone_max(cdp, url, "zone_cowshed_max", "cowshed")),
    ("prize", lambda cdp, url: scene_prize(cdp, url)),
]


def capture_all(only=None):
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

STILL_SCENES = ["title", "farm_fresh", "farm_after_a", "farm_max", "prize", "sections_max"]


def load_scene(name):
    """Кадры сцены: список (t_сек_от_первого_кадра, путь). Для стоп-кадра — один кадр."""
    still = os.path.join(CAP, name + ".png")
    if name in STILL_SCENES and os.path.exists(still):
        return {"frames": [(0.0, still)], "times": [0.0], "marks": {}, "still": True}
    d = os.path.join(CAP, name)
    with open(os.path.join(d, "meta.json"), encoding="utf-8") as f:
        meta = json.load(f)
    t0 = meta["frames"][0]
    frames = [(t - t0, os.path.join(d, fn)) for t, fn in zip(meta["frames"], meta["files"])]
    marks = {k: (v - t0) for k, v in meta["marks"].items()}
    return {"frames": frames, "times": [t for t, _ in frames], "marks": marks, "still": False}


_scene_cache = {}


def scene(name):
    if name not in _scene_cache:
        _scene_cache[name] = load_scene(name)
    return _scene_cache[name]


def S(name, mark, off=0.0):
    return scene(name)["marks"][mark] + off


# ----------------------------------------------------------------------------
# Таймлайн (сценарий по решению владельца, п.13)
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

    # 1. Титул поверх меню и сцены героя
    add("title", "title", 0.0, 4.15, [
        (0.0, 540, 640, 1.20), (4.15, 540, 745, 1.34)])

    # 2. Задание «а»: вопрос -> верный ответ -> сбор монеток +2 (два задания подряд)
    a0 = S("ex_a", "click1", -1.80)
    a1 = 9.86
    add("ex_a", "ex_a", a0, a1, [
        (a0, 540, 930, 1.0),
        (S("ex_a", "click1"), 540, 905, 1.02),
        (S("ex_a", "coin1") - 0.6, 540, 900, 1.02),
        (a1, 540, 890, 1.02)])

    # 3. Магазин: покупка курочки и цыплёнка (сцена покупки + доставка)
    add("shop_a", "shop", 0.0, S("shop", "hen_ok", 0.55), [
        (0.0, 540, 650, 1.06),
        (S("shop", "hen_click"), 540, 675, 1.09),
        (S("shop", "hen_modal"), 540, 700, 1.24),
        (S("shop", "hen_ok", 0.55), 540, 700, 1.26)])
    add("shop_b", "shop", S("shop", "chick_click", -0.25), S("shop", "chick_ok", 0.50), [
        (S("shop", "chick_click", -0.25), 540, 700, 1.24),
        (S("shop", "chick_ok", 0.50), 540, 700, 1.27)])

    # 4. Ферма на старте -> после раздела «а» -> курятник с новыми питомцами
    add("farm_fresh", "farm_fresh", 0.0, 1.50, [
        (0.0, 540, 960, 1.0), (1.50, 540, 950, 1.025)])
    add("farm_after", "farm_after_a", 0.0, 1.40, [
        (0.0, 540, 955, 1.0), (1.40, 540, 945, 1.03)])
    add("coop_after", "shop", S("shop", "coop", -0.02), S("shop", "coop", 1.50), [
        (S("shop", "coop", -0.02), 540, 480, 1.18),
        (S("shop", "coop", 1.50), 540, 490, 1.22)])

    # 5. Нарезка успешных решений: разделы «б»..«е»
    for scn, dur in (("cut_b", 2.30), ("cut_c", 2.30), ("cut_d", 2.30), ("cut_e", 2.30), ("cut_f", 2.60)):
        c0 = S(scn, "click", -1.05)
        add(scn, scn, c0, c0 + dur, [
            (c0, 540, 930, 1.0),
            (S(scn, "click"), 540, 905, 1.02),
            (c0 + dur, 540, 890, 1.02)])

    # 6. Уход: 3-е кормление -> новая карточка, трюк, аксессуар, рост
    add("care", "care", S("care", "panel", -0.40), S("care", "ok", 0.37), [
        (S("care", "panel", -0.40), 540, 900, 1.04),
        (S("care", "fed"), 540, 880, 1.08),
        (S("care", "modal"), 540, 850, 1.10),
        (S("care", "ok", 0.37), 540, 840, 1.10)])

    # 7. Альбом: 17 видов животных
    add("album", "album", 0.02, 2.62, [
        (0.02, 540, 960, 1.0), (2.62, 540, 940, 1.03)])

    # 8. Ферма на максимуме: все 13 зон, крупные планы
    add("farm_max", "farm_max", 0.0, 2.80, [
        (0.0, 540, 960, 1.02), (2.80, 540, 900, 1.12)])
    for zs, scn in (("zone_coop", "zone_coop_max"), ("zone_pond", "zone_pond_max"), ("zone_cowshed", "zone_cowshed_max")):
        z0 = S(scn, "start", 0.05)
        add(zs, scn, z0, z0 + 1.55, [
            (z0, 540, 941, 1.12), (z0 + 1.55, 540, 904, 1.17)])

    # 9. Приз раздела
    add("prize", "prize", 0.0, 2.10, [
        (0.0, 540, 960, 1.0),
        (0.55, 540, 945, 1.03),
        (1.25, 540, 900, 1.16),
        (2.10, 540, 895, 1.19)])

    # 10. Финальный кадр: максимальная ферма + финальный титр
    add("final", "farm_max", 0.0, 5.60, [
        (0.0, 540, 900, 1.14), (5.60, 540, 960, 1.0)])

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
    """cues: список (kind, clip, t_final)."""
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
            # обрезка по концу ролика — мягкое затухание
            fcut = min(int(0.25 * SR), m)
            part[m - fcut:] *= np.linspace(1.0, 0.0, fcut, dtype=np.float32)[:, None]
        mix[start:start + m] += part
    # общие фейды начала и конца
    fin = int(0.12 * SR)
    mix[:fin] *= np.linspace(0.0, 1.0, fin, dtype=np.float32)[:, None]
    fout = int(0.90 * SR)
    mix[n - fout:] *= np.linspace(1.0, 0.0, fout, dtype=np.float32)[:, None]

    pre_wav = out_wav + ".pre.wav"
    write_wav(pre_wav, mix)
    lufs0, tp0 = measure_loudness(pre_wav)
    ff = ffmpeg_exe()
    p = subprocess.run([ff, "-y", "-v", "error", "-i", pre_wav,
                        "-af", "loudnorm=I=-14.8:TP=-1.6:LRA=9",
                        "-ar", str(SR), "-ac", "2", out_wav],
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if p.returncode != 0:
        raise RuntimeError("loudnorm: " + p.stderr.decode("utf-8", "replace")[:400])
    lufs2, tp2 = measure_loudness(out_wav)
    try:
        os.remove(pre_wav)
    except OSError:
        pass
    log("  аудио: до мастера I=%.1f LUFS, пик %.1f dBFS; после мастера I=%.1f LUFS, true peak %.1f dBFS" % (
        lufs0 if lufs0 is not None else 0.0, tp0 if tp0 is not None else 0.0,
        lufs2 if lufs2 is not None else 0.0, tp2 if tp2 is not None else 0.0))
    return {"lufs": lufs2, "true_peak": tp2}


def build_cues(segs):
    cues = []

    def c(kind, clip, sid, scene_t, off=0.0):
        cues.append((kind, clip, final_t(segs, sid, scene_t) + off))

    # 1. Титул: приветствие Герасима и радостный лай
    c("voice", "greeting_first", "title", 0.0, 0.45)
    c("dog", "bark_happy_2", "title", 0.0, 3.38)

    # 2. Задание «а» и монетки
    c("voice", "short_choose_answer", "ex_a", seg_by_id(segs, "ex_a")["src0"], 0.15)
    c("voice", "correct_1", "ex_a", S("ex_a", "click1"), 0.10)
    c("voice", "short_otlichno", "ex_a", S("ex_a", "click2"), 0.10)
    c("voice", "short_collect_coins", "ex_a", S("ex_a", "click2"), 0.95)
    c("dog", "yap_1", "ex_a", S("ex_a", "coin1"), 0.02)
    c("dog", "yap_2", "ex_a", S("ex_a", "coin2"), 0.02)

    # 3. Магазин: покупки
    c("voice", "purchase_1", "shop_a", S("shop", "hen_click"), 0.10)
    c("voice", "purchase_2", "shop_b", S("shop", "chick_click"), 0.08)
    c("dog", "yap_1", "shop_b", S("shop", "chick_ok"), 0.08)

    # 4. Ферма растёт
    c("dog", "bark_happy_2", "farm_fresh", 0.0, 0.12)
    c("dog", "bark_happy_3", "farm_after", 0.0, 0.08)
    c("dog", "yap_2", "coop_after", S("shop", "coop", -0.02), 0.45)

    # 5. Нарезка «б»..«е»
    c("voice", "short_molodets", "cut_b", S("cut_b", "click"), 0.10)
    c("dog", "yap_1", "cut_b", S("cut_b", "click"), 0.75)
    c("voice", "short_otlichno", "cut_c", S("cut_c", "click"), 0.10)
    c("dog", "bark_happy_1", "cut_c", S("cut_c", "click"), 0.85)
    c("voice", "short_umnitsa", "cut_d", S("cut_d", "click"), 0.10)
    c("dog", "yap_2", "cut_d", S("cut_d", "click"), 0.80)
    c("voice", "short_verno", "cut_e", S("cut_e", "click"), 0.10)
    c("dog", "bark_happy_2", "cut_e", S("cut_e", "click"), 0.75)
    c("voice", "correct_2", "cut_f", S("cut_f", "click"), 0.10)

    # 6. Уход и 3-й корм
    c("voice", "short_feed_question", "care", seg_by_id(segs, "care")["src0"], 0.28)
    c("voice", "feeding_2", "care", S("care", "fed"), 0.18)
    c("dog", "bark_happy_1", "care", S("care", "ok"), 0.05)

    # 7. Альбом
    c("voice", "correct_3", "album", 0.12)
    c("dog", "bark_happy_1", "album", 2.10)

    # 8. Ферма на максимуме
    c("voice", "correct_4", "farm_max", 0.12)
    c("dog", "bark_happy_1", "zone_coop", seg_by_id(segs, "zone_coop")["src0"], 0.30)
    c("dog", "whine_happy_1", "zone_pond", seg_by_id(segs, "zone_pond")["src0"], 0.30)
    c("dog", "yap_1", "zone_pond", seg_by_id(segs, "zone_pond")["src0"], 1.08)
    c("dog", "bark_happy_3", "zone_cowshed", seg_by_id(segs, "zone_cowshed")["src0"], 0.10)

    # 9. Приз раздела
    c("voice", "section_done_1", "prize", 0.12)

    # 10. Финал
    c("voice", "section_done_2", "final", 0.0, 0.62)
    c("dog", "bark_happy_3", "final", 0.0, 2.55)
    c("dog", "bark_happy_2", "final", 0.0, 4.35)

    cues.sort(key=lambda x: x[2])
    return cues


# ----------------------------------------------------------------------------
# Титры и подписи (Pillow, только текст поверх реальных кадров)
# ----------------------------------------------------------------------------

def _font(path, size):
    from PIL import ImageFont
    return ImageFont.truetype(path, size)


def _text_w(draw, text, font, stroke=0):
    box = draw.textbbox((0, 0), text, font=font, anchor="mm", stroke_width=stroke)
    return box[2] - box[0]


def _scrim_overlay(s, y0, y1, a_max, color=(32, 20, 10)):
    import numpy as np
    from PIL import Image
    Wp, Hp = int(W * s), int(H * s)
    yy = np.arange(Hp, dtype=np.float32)
    k = np.clip((yy - y0 * s) / max(1.0, (y1 - y0) * s), 0.0, 1.0)
    alpha = (a_max * k).astype(np.uint8)
    arr = np.zeros((Hp, Wp, 4), dtype=np.uint8)
    arr[:, :, 0] = color[0]
    arr[:, :, 1] = color[1]
    arr[:, :, 2] = color[2]
    arr[:, :, 3] = alpha[:, None]
    return Image.fromarray(arr, "RGBA")


def draw_caption(text, s=1.0, y_text=1772):
    from PIL import Image, ImageDraw
    Wp, Hp = int(W * s), int(H * s)
    img = _scrim_overlay(s, 1490, 1915, 200)
    d = ImageDraw.Draw(img)
    size = int(56 * s)
    font = _font(FONT_BOLD, size)
    max_w = int(1000 * s)
    while _text_w(d, text, font, 6) > max_w and size > int(30 * s):
        size -= int(2 * s) or 1
        font = _font(FONT_BOLD, size)
    y = int(y_text * s)
    d.text((Wp // 2, y + int(4 * s)), text, font=font, fill=(20, 12, 4, 170), anchor="mm", stroke_width=int(6 * s), stroke_fill=(20, 12, 4, 170))
    d.text((Wp // 2, y), text, font=font, fill=(255, 250, 240, 255), anchor="mm", stroke_width=int(6 * s), stroke_fill=(58, 36, 16, 255))
    return img


def draw_title(s=1.0):
    from PIL import ImageDraw
    Wp = int(W * s)
    img = _scrim_overlay(s, 1250, 1920, 150)
    d = ImageDraw.Draw(img)
    f1 = _font(FONT_BOLD, int(116 * s))
    title = "Ферма Герасима"
    ty = int(1435 * s)
    d.text((Wp // 2, ty + int(6 * s)), title, font=f1, fill=(30, 18, 8, 160), anchor="mm", stroke_width=int(10 * s), stroke_fill=(30, 18, 8, 160))
    d.text((Wp // 2, ty), title, font=f1, fill=(255, 247, 228, 255), anchor="mm", stroke_width=int(10 * s), stroke_fill=(92, 54, 20, 255))
    sub = "Учимся считать, играя"
    f2 = _font(FONT_BOLD, int(52 * s))
    tw = _text_w(d, sub, f2, 0)
    pw = tw + int(96 * s)
    ph = int(104 * s)
    py = int(1580 * s)
    box = [(Wp - pw) // 2, py - ph // 2, (Wp + pw) // 2, py + ph // 2]
    d.rounded_rectangle([box[0], box[1] + int(6 * s), box[2], box[3] + int(6 * s)], radius=ph // 2, fill=(20, 40, 12, 120))
    d.rounded_rectangle(box, radius=ph // 2, fill=(84, 158, 54, 255), outline=(255, 250, 235, 255), width=int(5 * s))
    d.text((Wp // 2, py), sub, font=f2, fill=(255, 255, 250, 255), anchor="mm")
    return img


def draw_final(s=1.0):
    from PIL import ImageDraw
    Wp = int(W * s)
    img = _scrim_overlay(s, 980, 1920, 236)
    d = ImageDraw.Draw(img)
    f1 = _font(FONT_BOLD, int(112 * s))
    title = "Ферма Герасима"
    ty = int(1430 * s)
    d.text((Wp // 2, ty + int(6 * s)), title, font=f1, fill=(15, 9, 4, 170), anchor="mm", stroke_width=int(10 * s), stroke_fill=(15, 9, 4, 170))
    d.text((Wp // 2, ty), title, font=f1, fill=(255, 247, 228, 255), anchor="mm", stroke_width=int(10 * s), stroke_fill=(92, 54, 20, 255))
    sub = "Считаем, играя!"
    f2 = _font(FONT_BOLD, int(64 * s))
    tw = _text_w(d, sub, f2, 0)
    pw = tw + int(110 * s)
    ph = int(122 * s)
    py = int(1580 * s)
    box = [(Wp - pw) // 2, py - ph // 2, (Wp + pw) // 2, py + ph // 2]
    d.rounded_rectangle([box[0], box[1] + int(6 * s), box[2], box[3] + int(6 * s)], radius=ph // 2, fill=(20, 40, 12, 130))
    d.rounded_rectangle(box, radius=ph // 2, fill=(240, 176, 44, 255), outline=(255, 252, 240, 255), width=int(5 * s))
    d.text((Wp // 2, py), sub, font=f2, fill=(70, 40, 12, 255), anchor="mm")
    # значок возраста 6+
    r = int(78 * s)
    cx, cy = Wp // 2, int(1778 * s)
    d.ellipse([cx - r, cy - r + int(5 * s), cx + r, cy + r + int(5 * s)], fill=(15, 9, 4, 150))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(84, 158, 54, 255), outline=(255, 252, 240, 255), width=int(6 * s))
    f3 = _font(FONT_BOLD, int(76 * s))
    d.text((cx, cy - int(2 * s)), "6+", font=f3, fill=(255, 252, 240, 255), anchor="mm")
    return img


def build_overlays(segs, s, ov_dir):
    """Рисует PNG титров/подписей и возвращает список {path, t_in, t_out, fi, fo}."""
    os.makedirs(ov_dir, exist_ok=True)
    items = []

    def save(name, img):
        p = os.path.join(ov_dir, name + ".png")
        img.save(p)
        return p

    def add(name, img, t_in, t_out, fi=0.22, fo=0.22):
        items.append({"name": name, "path": save(name, img), "t_in": t_in, "t_out": t_out, "fi": fi, "fo": fo})

    seg = lambda sid: seg_by_id(segs, sid)

    # титул и финал
    add("o_title", draw_title(s), seg("title")["t0"] + 0.28, seg("title")["t0"] + seg("title")["dur"] - 0.05, 0.45, 0.3)
    add("o_final", draw_final(s), seg("final")["t0"] + 0.35, seg("final")["t0"] + seg("final")["dur"] - 0.02, 0.5, 0.04)

    def cap(name, text, sid, t_in, t_out):
        add(name, draw_caption(text, s), t_in, t_out, 0.18, 0.18)

    ex = seg("ex_a")
    cap("c_a1", "Раздел «а»: порядковый счёт", "ex_a", ex["t0"] + 0.15, final_t(segs, "ex_a", S("ex_a", "click1")) - 0.12)
    cap("c_a2", "Верно! Ловим монетки +2", "ex_a", final_t(segs, "ex_a", S("ex_a", "click2")) + 0.55, ex["t0"] + ex["dur"] - 0.05)
    cap("c_shop", "Магазин: покупаем первых животных", "shop_a", seg("shop_a")["t0"] + 0.12, seg("shop_b")["t0"] + seg("shop_b")["dur"] - 0.05)
    cap("c_fresh", "Старт: дом, колодец и загон с Ромашкой", "farm_fresh", seg("farm_fresh")["t0"] + 0.08, seg("farm_fresh")["t0"] + seg("farm_fresh")["dur"] - 0.04)
    cap("c_after", "Раздел «а» пройден — открылись новые зоны", "farm_after", seg("farm_after")["t0"] + 0.08, seg("farm_after")["t0"] + seg("farm_after")["dur"] - 0.04)
    cap("c_b", "Раздел «б»: устный счёт до 20", "cut_b", seg("cut_b")["t0"] + 0.1, seg("cut_b")["t0"] + seg("cut_b")["dur"] - 0.04)
    cap("c_c", "Раздел «в»: умножение", "cut_c", seg("cut_c")["t0"] + 0.1, seg("cut_c")["t0"] + seg("cut_c")["dur"] - 0.04)
    cap("c_d", "Раздел «г»: таблица умножения", "cut_d", seg("cut_d")["t0"] + 0.1, seg("cut_d")["t0"] + seg("cut_d")["dur"] - 0.04)
    cap("c_e", "Раздел «д»: счёт до 100", "cut_e", seg("cut_e")["t0"] + 0.1, seg("cut_e")["t0"] + seg("cut_e")["dur"] - 0.04)
    cap("c_f", "Раздел «е»: примерчики-микс", "cut_f", seg("cut_f")["t0"] + 0.1, seg("cut_f")["t0"] + seg("cut_f")["dur"] - 0.04)
    cap("c_care", "Каждый 3-й корм — новая карточка и трюк", "care", seg("care")["t0"] + 0.1, seg("care")["t0"] + seg("care")["dur"] - 0.04)
    cap("c_album", "Альбом: 17 видов животных", "album", seg("album")["t0"] + 0.1, seg("album")["t0"] + seg("album")["dur"] - 0.04)
    cap("c_max", "Ферма на максимуме: 13 зон, 116 покупок", "farm_max", seg("farm_max")["t0"] + 0.1, seg("farm_max")["t0"] + seg("farm_max")["dur"] - 0.04)
    cap("c_prize", "Приз раздела ждёт на ферме!", "prize", seg("prize")["t0"] + 0.12, seg("prize")["t0"] + seg("prize")["dur"] - 0.04)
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


def render_scene_frame(scn, src_t, cam, out_size):
    """Берёт реальный кадр игры (ближайший предыдущий) и применяет зум/пан."""
    from PIL import Image
    sc = scene(scn)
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
    img = Image.open(sc["frames"][idx][1])
    img.load()
    cx, cy, zoom = cam
    cw = W / zoom
    chh = H / zoom
    left = min(max(cx - cw / 2.0, 0.0), W - cw)
    top = min(max(cy - chh / 2.0, 0.0), H - chh)
    box = (int(round(left)), int(round(top)), int(round(left + cw)), int(round(top + chh)))
    if box[2] - box[0] < 4:
        box = (0, 0, W, H)
    if box == (0, 0, W, H) and out_size == (W, H):
        return img.convert("RGB")
    return img.crop(box).resize(out_size, Image.BICUBIC)


_overlay_img_cache = {}


def paste_overlay(base, path, k):
    """Накладывает RGBA-титр с прозрачностью k (0..1)."""
    from PIL import Image
    if path not in _overlay_img_cache:
        ov = Image.open(path)
        ov.load()
        _overlay_img_cache[path] = ov.convert("RGBA")
    ov = _overlay_img_cache[path]
    if k >= 0.999:
        base.paste(ov, (0, 0), ov)
        return
    lut = [int(v * k) for v in range(256)]
    r, g, b, a = ov.split()
    a2 = a.point(lut)
    faded = Image.merge("RGBA", (r, g, b, a2))
    base.paste(faded, (0, 0), faded)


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
    for i in range(n_frames):
        t = i / float(fps)
        while seg_i < len(segs) - 1 and t >= segs[seg_i]["t0"] + segs[seg_i]["dur"]:
            seg_i += 1
        sg = segs[seg_i]
        st = sg["src0"] + (t - sg["t0"])
        cam = cam_at(sg, st)
        frame = render_scene_frame(sg["scene"], st, cam, out_size).convert("RGB")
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
    # громкость аудиодорожки
    p2 = subprocess.run([ff, "-hide_banner", "-nostats", "-i", path, "-af", "volumedetect", "-vn", "-f", "null", "-"],
                        stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    t2 = p2.stderr.decode("utf-8", "replace")
    mv = re.search(r"mean_volume:\s+(-?[\d.]+)\s+dB", t2)
    mx = re.search(r"max_volume:\s+(-?[\d.]+)\s+dB", t2)
    return {"lines": lines, "mean_volume": float(mv.group(1)) if mv else None, "max_volume": float(mx.group(1)) if mx else None}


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
    picks = [
        ("Титул", seg_by_id(segs, "title"), 0.55),
        ("Задание «а»", seg_by_id(segs, "ex_a"), -1.2),
        ("Верно!", seg_by_id(segs, "ex_a"), -0.25),
        ("Монетки +2", seg_by_id(segs, "ex_a"), 4.35),
        ("Покупка 1", seg_by_id(segs, "shop_a"), S("shop", "hen_modal") - seg_by_id(segs, "shop_a")["src0"] + 0.2),
        ("Покупка 2", seg_by_id(segs, "shop_b"), 1.2),
        ("Старт фермы", seg_by_id(segs, "farm_fresh"), 0.8),
        ("Зоны открыты", seg_by_id(segs, "farm_after"), 0.7),
        ("Курятник", seg_by_id(segs, "coop_after"), 0.75),
        ("«б» до 20", seg_by_id(segs, "cut_b"), 1.5),
        ("«в» умножение", seg_by_id(segs, "cut_c"), 1.5),
        ("«г» таблица", seg_by_id(segs, "cut_d"), 1.5),
        ("«д» до 100", seg_by_id(segs, "cut_e"), 1.5),
        ("«е» микс", seg_by_id(segs, "cut_f"), 1.55),
        ("Кормление", seg_by_id(segs, "care"), 2.6),
        ("Альбом", seg_by_id(segs, "album"), 1.4),
        ("Ферма-максимум", seg_by_id(segs, "farm_max"), 1.5),
        ("Пруд", seg_by_id(segs, "zone_pond"), 0.8),
        ("Приз", seg_by_id(segs, "prize"), 1.1),
        ("Финал", seg_by_id(segs, "final"), 4.6),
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
    for i, (label, sg, rel) in enumerate(picks):
        tt = sg["t0"] + rel if rel >= 0 else sg["t0"] + 1.05
        if label == "Задание «а»":
            tt = final_t(segs, "ex_a", S("ex_a", "click1")) - 0.5
        if label == "Верно!":
            tt = final_t(segs, "ex_a", S("ex_a", "click1")) + 0.75
        if label == "Монетки +2":
            tt = final_t(segs, "ex_a", S("ex_a", "coin1")) - 0.35
        if label == "Покупка 1":
            tt = final_t(segs, "shop_a", S("shop", "hen_modal")) + 0.25
        if tt < 0:
            tt = 0.0
        if tt > total_duration(segs) - 0.05:
            tt = total_duration(segs) - 0.05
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


# ----------------------------------------------------------------------------
# Точка входа
# ----------------------------------------------------------------------------

def montage(preview=False, sheet_only=False):
    global W, H, FPS
    os.makedirs(TMP, exist_ok=True)
    os.makedirs(OV, exist_ok=True)
    segs = build_timeline()
    total = total_duration(segs)
    log("Таймлайн:")
    for s in segs:
        log("  %-12s %6.2f–%6.2f (%4.2f с)  сцена %s [%.2f..%.2f]" % (s["id"], s["t0"], s["t0"] + s["dur"], s["dur"], s["scene"], s["src0"], s["src1"]))
    log("Итого: %.2f с" % total)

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
                  out1080, "veryfast" if preview else "medium", 27 if preview else 21.5)
    if preview:
        log("Черновик готов: " + out1080)
        return

    log("720p из 1080p...")
    make_720(out1080, out720)
    log("Контакт-лист...")
    make_contact_sheet(out1080, segs, os.path.join(PROMO, "storyboard_sheet.jpg"))

    res = {"total": total, "audio": mix_info, "files": {}}
    for p in (out1080, out720):
        info = ffmpeg_streams(p)
        info["size_bytes"] = os.path.getsize(p)
        res["files"][os.path.basename(p)] = info
        log(os.path.basename(p) + ": %.2f МБ" % (os.path.getsize(p) / 1048576.0))
        for ln in info["lines"]:
            log("  " + ln)
        log("  mean_volume=%s dB, max_volume=%s dB" % (info["mean_volume"], info["max_volume"]))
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
    if need_capture or not os.path.exists(os.path.join(CAP, "ex_a", "meta.json")):
        capture_all(only)
    montage(preview="--preview" in args)


if __name__ == "__main__":
    main()
