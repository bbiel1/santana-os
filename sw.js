/* Service worker do Santana OS — cache do app shell e uso offline básico. */

const VERSION = "santana-os-v1.1.0";
const SHELL_CACHE = `${VERSION}-shell`;
const RUNTIME_CACHE = `${VERSION}-runtime`;

const SHELL = [
  "./",
  "index.html",
  "login.html",
  "nova-os.html",
  "os.html",
  "clientes.html",
  "config.html",
  "offline.html",
  "manifest.webmanifest",
  "css/styles.css",
  "assets/logo.svg",
  "assets/logo-mark.svg",
  "assets/logo.png",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "assets/apple-touch-icon.png",
  "js/config.js",
  "js/utils.js",
  "js/logo-data.js",
  "js/store.js",
  "js/app.js",
  "js/plate.js",
  "js/pdf.js",
  "js/pages/login.js",
  "js/pages/dashboard.js",
  "js/pages/nova-os.js",
  "js/pages/os.js",
  "js/pages/clientes.js",
  "js/pages/config.js",
  "js/vendor/jspdf.umd.min.js",
  "js/vendor/supabase.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => {
        /* Se algum arquivo falhar, o app continua funcionando online. */
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE && key !== RUNTIME_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isSameOrigin(url) {
  return url.origin === self.location.origin;
}

async function networkFirst(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const shellPage = await caches.match("offline.html");
    if (shellPage) return shellPage;
    return new Response("Sem conexão com a internet.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

async function staleWhileRevalidate(request) {
  const cached = await caches.match(request);
  const network = fetch(request)
    .then(async (response) => {
      if (response && response.ok) {
        const cache = await caches.open(RUNTIME_CACHE);
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);
  return cached || network || fetch(request);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (!isSameOrigin(url)) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});
