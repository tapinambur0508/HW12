var cacheName = "weatherPWA-v1";
var dataCacheName = "weatherData-v1";
var filesToCache = [
  "/",
  "/index.html",
  "/scripts/app.js",
  "/styles/main.css",
  "/manifest.json",
  "/images/clear.png",
  "/images/cloudy-scattered-showers.png",
  "/images/cloudy.png",
  "/images/fog.png",
  "/images/ic_add_white_24px.svg",
  "/images/ic_refresh_white_24px.svg",
  "/images/partly-cloudy.png",
  "/images/rain.png",
  "/images/scattered-showers.png",
  "/images/sleet.png",
  "/images/snow.png",
  "/images/thunderstorm.png",
  "/images/wind.png",
  "/images/icons/icon-128x128.png",
  "/images/icons/icon-144x144.png",
  "/images/icons/icon-152x152.png",
  "/images/icons/icon-192x192.png",
  "/images/icons/icon-256x256.png",
];

self.addEventListener("install", function (e) {
  console.log("[ServiceWorker] Install");
  e.waitUntil(
    caches.open(cacheName).then(function (cache) {
      console.log("[ServiceWorker] Caching app shell");
      return cache.addAll(filesToCache);
    }),
  );
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  console.log("[ServiceWorker] Activate");
  e.waitUntil(
    caches.keys().then(function (keyList) {
      return Promise.all(
        keyList.map(function (key) {
          if (key !== cacheName && key !== dataCacheName) {
            console.log("[ServiceWorker] Removing old cache", key);
            return caches.delete(key);
          }
        }),
      );
    }),
  );
  return self.clients.claim();
});

self.addEventListener("fetch", function (e) {
  console.log("[ServiceWorker] Fetch", e.request.url);
  var dataUrl = "https://query.yahooapis.com/v1/public/yql";
  if (e.request.url.indexOf(dataUrl) > -1) {
    // Cache-then-network strategy for data requests.
    e.respondWith(
      caches.open(dataCacheName).then(function (cache) {
        return fetch(e.request).then(function (response) {
          cache.put(e.request.url, response.clone());
          return response;
        });
      }),
    );
  } else {
    // Cache, falling back to the network for app shell files.
    e.respondWith(
      caches.match(e.request).then(function (response) {
        return response || fetch(e.request);
      }),
    );
  }
});
