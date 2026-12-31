/* Service worker «Фермы Герасима» (M4-D): офлайн-кеш и безопасное обновление.
 * index.html самодостаточен (стили, код, голос, спрайты внутри),
 * поэтому обязательный офлайн-пакет — это страница, manifest и иконки.
 * Сохранение игры в браузере service worker не читает и не изменяет.
 */
"use strict";

var CACHE_PREFIX = "ferma-gerasim-";
/* Версия кеша релиза M11-C; соответствует версии игры 1.2.1 из tools/build.py (window.FERMA_VERSION). */
var CACHE_VERSION = "4.2.1";
var CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;

var PRECACHE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // addAll отклоняется при любой ошибке: неполный пакет не активируется
      return cache.addAll(PRECACHE).then(function () {
        return self.skipWaiting();
      });
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      var stale = [];
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        if (key !== CACHE_NAME && key.indexOf(CACHE_PREFIX) === 0) stale.push(key);
      }
      return Promise.all(stale.map(function (key) {
        return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function isSameOrigin(url) {
  try {
    return new URL(url, self.location.href).origin === self.location.origin;
  } catch (err) {
    return false;
  }
}

function putInCache(requestOrUrl, response) {
  if (!response || !response.ok) return null;
  try {
    var copy = response.clone();
    return caches.open(CACHE_NAME).then(function (cache) {
      return cache.put(requestOrUrl, copy);
    }).catch(function () {});
  } catch (err) { return null; }
}

// Продлевает жизнь service worker на время асинхронной записи в кеш (если событие это поддерживает).
function waitForCache(event, promise) {
  if (promise && event && typeof event.waitUntil === "function") {
    try { event.waitUntil(promise); } catch (err) {}
  }
  return promise;
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (!request || request.method !== "GET") return;
  if (!isSameOrigin(request.url)) return;

  if (request.mode === "navigate") {
    // Страница: сначала сеть, при недоступности — последняя версия из кеша.
    event.respondWith(
      fetch(request).then(function (response) {
        waitForCache(event, putInCache("./index.html", response));
        return response;
      }).catch(function () {
        return caches.match("./index.html").then(function (cached) {
          if (cached) return cached;
          return caches.match("./");
        }).then(function (cached) {
          if (cached) return cached;
          return new Response(
            "<!DOCTYPE html><html lang=\"ru\"><head><meta charset=\"utf-8\"><title>Ферма Герасима</title></head>" +
            "<body><p>Нет сети, а сохранённой страницы пока нет. Открой игру при интернете один раз — потом она заработает офлайн.</p></body></html>",
            { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
          );
        });
      })
    );
    return;
  }

  // Остальные GET: сначала кеш текущей версии, затем сеть с сохранением ответа.
  event.respondWith(
    caches.match(request).then(function (cached) {
      if (cached) return cached;
      return fetch(request).then(function (response) {
        if (response && response.ok && isSameOrigin(request.url)) {
          putInCache(request, response);
        }
        return response;
      });
    })
  );
});
