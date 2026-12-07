const CACHE_VERSION = '__SW_BUILD_VERSION__';
const CACHE_NAME = `frame-assessor-${CACHE_VERSION}`;
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon.png',
  '/icons/logo.jpg',
];

function isCacheableStaticPath(pathname) {
  if (APP_SHELL.includes(pathname)) return true;
  return pathname.startsWith('/assets/') || pathname.startsWith('/icons/');
}

function isHtmlResponse(response) {
  const ct = (response.headers.get('content-type') || '').toLowerCase();
  return ct.includes('text/html');
}

function contentTypeMatchesShellPath(pathname, response) {
  const ct = (response.headers.get('content-type') || '').toLowerCase();
  if (pathname === '/' || pathname === '/index.html') {
    return ct.includes('text/html');
  }
  if (pathname === '/manifest.webmanifest') {
    return ct.includes('json') || ct.includes('manifest');
  }
  if (pathname.startsWith('/icons/')) {
    return ct.startsWith('image/');
  }
  return !ct.includes('text/html');
}

async function isAccessLoginResponse(response) {
  if (response.url && response.url.toLowerCase().includes('cloudflareaccess.com')) {
    return true;
  }
  if (!isHtmlResponse(response)) return false;
  try {
    const body = await response.clone().text();
    const lower = body.toLowerCase();
    return (
      lower.includes('cloudflareaccess.com') ||
      lower.includes('cdn-cgi/access') ||
      lower.includes('cf-access')
    );
  } catch {
    return true;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await Promise.all(
          APP_SHELL.map(async (path) => {
            try {
              const res = await fetch(path, { cache: 'no-cache' });
              if (!res.ok || res.redirected) return;
              if (!contentTypeMatchesShellPath(path, res)) return;
              if (isHtmlResponse(res) && (await isAccessLoginResponse(res))) return;
              await cache.put(path, res);
            } catch {
              // Skip individual shell item if offline or blocked during install
            }
          })
        );
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  // Never cache URLs containing query strings
  if (url.search !== '') return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (
            response.ok &&
            !response.redirected &&
            isHtmlResponse(response) &&
            !(await isAccessLoginResponse(response))
          ) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy)));
          }
          return response;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  if (!isCacheableStaticPath(url.pathname)) return;

  event.respondWith(
    caches.match(url.pathname).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (
          response.ok &&
          !response.redirected &&
          response.type === 'basic' &&
          !isHtmlResponse(response)
        ) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(url.pathname, copy)));
        }
        return response;
      });
    })
  );
});
