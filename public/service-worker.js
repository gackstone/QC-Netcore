const CACHE_VERSION = "qc-pos-v3";
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const PAGES_CACHE = `${CACHE_VERSION}-pages`;
const DATA_CACHE = `${CACHE_VERSION}-data`;

const ALL_CACHES = [SHELL_CACHE, STATIC_CACHE, PAGES_CACHE, DATA_CACHE];

const PRECACHE_URLS = [
  "/offline.html",
  "/manifest.webmanifest",
  "/apple-touch-icon.png",
  "/favicon.ico",
  "/logo.png",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png",
  "/icons/icon-maskable-512x512.png",
  "/icons/apple-touch-icon.png",
  "/icons/icon.svg",
];

// Install: precache the app shell
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          fetch(url, { cache: "reload" }).then((response) => {
            if (response.ok) {
              return cache.put(url, response);
            }
          })
        )
      );
    })
  );
});

// Activate: delete old caches and take control
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name.startsWith("qc-pos-") && !ALL_CACHES.includes(name))
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

// Message listener: handle skipWaiting and cache clearing on logout
self.addEventListener("message", (event) => {
  if (!event.data) return;

  if (event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }

  if (event.data.type === "CLEAR_PRIVATE_CACHE") {
    event.waitUntil(
      Promise.all([
        caches.delete(PAGES_CACHE),
        caches.delete(DATA_CACHE),
      ])
    );
  }
});

function isNeverCacheRequest(request, url) {
  // Never cache POST, PUT, DELETE, PATCH, or any non-GET request
  if (request.method !== "GET") {
    return true;
  }

  const pathname = url.pathname.toLowerCase();

  // Never cache auth pages, session endpoints, setup, checkout, payment, or API routes
  if (
    pathname.startsWith("/auth") ||
    pathname.includes("/auth/") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/verify-email") ||
    pathname.startsWith("/setup") ||
    pathname.includes("/checkout") ||
    pathname.includes("/payment") ||
    pathname.includes("/mpesa") ||
    pathname.includes("/payhero") ||
    pathname.includes("/stk-push") ||
    pathname.startsWith("/api/")
  ) {
    return true;
  }

  // Never cache Supabase auth, realtime, or RPC endpoints
  if (
    url.hostname.includes("supabase.co") &&
    !pathname.startsWith("/rest/v1/products") &&
    !pathname.startsWith("/rest/v1/categories") &&
    !pathname.startsWith("/storage/v1/object/public/")
  ) {
    return true;
  }

  return false;
}

function isProductOrCategoryEndpoint(request, url) {
  if (request.method !== "GET") return false;
  const pathname = url.pathname.toLowerCase();

  // Supabase REST GET endpoints for products & categories or app GET endpoints for products/categories
  if (
    pathname.startsWith("/rest/v1/products") ||
    pathname.startsWith("/rest/v1/categories") ||
    pathname === "/api/products" ||
    pathname === "/api/categories"
  ) {
    return true;
  }
  return false;
}

function isStaticAsset(request, url) {
  if (request.method !== "GET") return false;
  const pathname = url.pathname;

  // Next.js static bundles, fonts, icons, images, CSS, JS
  if (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/icons/") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/apple-touch-icon.png" ||
    /\.(?:css|js|mjs|woff2?|ttf|otf|eot|png|jpg|jpeg|gif|webp|svg|ico)$/i.test(pathname) ||
    url.hostname.includes("fonts.googleapis.com") ||
    url.hostname.includes("fonts.gstatic.com") ||
    (url.hostname.includes("supabase.co") && pathname.startsWith("/storage/v1/object/public/"))
  ) {
    return true;
  }
  return false;
}

// Fetch handler
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only handle http/https requests
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return;
  }

  // 1. Stale-While-Revalidate for product and category GET endpoints
  if (isProductOrCategoryEndpoint(request, url)) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const cachedResponse = await cache.match(request);
        const networkPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => null);

        if (cachedResponse) {
          return cachedResponse;
        }
        const netResp = await networkPromise;
        if (netResp) return netResp;
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      })
    );
    return;
  }

  // 2. NEVER cache auth, checkout, payment, or POST/PUT/DELETE requests
  if (isNeverCacheRequest(request, url)) {
    if (request.mode === "navigate") {
      event.respondWith(
        fetch(request).catch(async () => {
          const shellCache = await caches.open(SHELL_CACHE);
          const offlineFallback = await shellCache.match("/offline.html");
          return offlineFallback || Response.error();
        })
      );
    }
    return;
  }

  // 3. Cache-First for static assets (HTML shell files, CSS, JS, fonts, icons, public product images)
  if (isStaticAsset(request, url)) {
    event.respondWith(
      caches.match(request).then(async (cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        try {
          const networkResponse = await fetch(request);
          if (
            networkResponse &&
            (networkResponse.status === 200 || networkResponse.type === "opaque")
          ) {
            const cache = await caches.open(STATIC_CACHE);
            cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch (err) {
          return Response.error();
        }
      })
    );
    return;
  }

  // 4. Network-First with cache fallback for pages (HTML navigation and Next.js RSC page payloads)
  const isNavigation = request.mode === "navigate";
  const isRscPayload = request.headers.get("RSC") === "1";

  if (isNavigation || isRscPayload || request.headers.get("accept")?.includes("text/html")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PAGES_CACHE);
        try {
          const networkResponse = await fetch(request);
          // Only cache valid 200 responses that did not redirect to auth pages
          const responsePath = networkResponse.url ? new URL(networkResponse.url).pathname : "";
          const redirectedToAuth =
            networkResponse.redirected &&
            (responsePath.startsWith("/login") ||
              responsePath.startsWith("/signup") ||
              responsePath.startsWith("/forgot-password") ||
              responsePath.startsWith("/reset-password"));

          if (networkResponse.ok && !redirectedToAuth) {
            cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch (error) {
          const cachedPage = await cache.match(request);
          if (cachedPage) {
            return cachedPage;
          }
          if (isNavigation) {
            const shellCache = await caches.open(SHELL_CACHE);
            const cachedRoot = await shellCache.match(request);
            if (cachedRoot) return cachedRoot;
            const offlinePage = await shellCache.match("/offline.html");
            if (offlinePage) return offlinePage;
          }
          return Response.error();
        }
      })()
    );
  }
});
