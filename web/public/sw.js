/**
 * El service worker de Lilachat Web (W4). Reglas:
 * 1. Lo sirve el server por `/service-worker` sin extensión ni caché; él pone la VERSION.
 * 2. Cache-first ONLY for `/assets/*` (hashed, they never change), `/stickers/*` (the packs; each version has its own cache)
 *    and the Drive's PDF previews `/media/drive-preview/*` (their own cache, kept across versions).
 *    The shell's scripts outside `/assets/` (theme, boot watchdog) keep their name: the network first, the kept one without signal.
 *    Lila's pictures (`https://lila.constroad.com/files/companies/*`, only `<img>`): their own bounded cache, so a Drive
 *    thumbnail or photo seen once shows without signal. Thumbnails cache first; photos the network first.
 *    Logging out deletes both Drive caches (`web/src/pwa/driveCaches.ts`).
 * 3. Navigation: the saved app at once, refreshed behind for the next opening (José 17/12: waiting for the network kept
 *    the phone's still icon up to 4 s, before the moving mark). Without a saved one, the network with a 4 s wait.
 * 4. La API y el socket NUNCA pasan por acá: los datos sin red viven en IndexedDB.
 * 5. La versión nueva espera hasta que la página pide `{ tipo: 'activar' }` («Recargar»).
 * 6. Los avisos push abren el chat; si la app ya está abierta, la enfocan.
 * 7. The work map's base map kept for the field (José 30/12): the page downloads the zone's tiles and fonts into
 *    `MAP_CACHE` («Bajar mapa para usar sin señal»); here they answer first. The TileJSON goes to the network first
 *    and, without signal, the kept one names the release that was stored.
 */
const VERSION = '__VERSION__';
const CACHE = `lilachat-${VERSION}`;
const SHELL = '/';
const ESPERA_DE_RED_MS = 4000;
/** Drive PDF previews (José 30/12): their own cache, not this version's, so a deploy does not drop them. */
const DRIVE_PREVIEWS_PATH = '/media/drive-preview/';
const DRIVE_PREVIEWS_CACHE = 'obrix-drive-previews';
const DRIVE_PREVIEWS_MAX = 400;
/** Lila's pictures (José 30/12): another origin, so before this they never went through the worker. */
const LILA_FILES = 'https://lila.constroad.com/files/companies/';
const DRIVE_PICTURES_CACHE = 'obrix-drive-pictures';
/** ~40 KB a thumbnail: a few MB in all; a photo of a megabyte at most, so the cache stays under 300 MB even full. */
const DRIVE_PICTURES_MAX = 300;
const DRIVE_PICTURE_MAX_BYTES = 1000000;
/** `/tema-inicial.js`, `/arranque.js`: one level, outside `/assets/`; never the worker itself. */
const isShellScript = (path) => /^\/[^/]+\.js$/.test(path) && path !== '/sw.js';
/** Same name as `offlineMapWeb.ts`; it does not start with `lilachat-`, so a new version keeps it. */
const MAP_CACHE = 'obrix-mapa-sin-senal';
const MAP_HOST = 'tiles.openfreemap.org';
const isTileJson = (url) => url.pathname === '/planet';

/**
 * E2E 12/11: a request waited 48 s for this worker to wake up, and the worker does nothing with it.
 * Static routing (Chrome 123+) sends the API and the socket straight to the network. A refused
 * route only warns: failing the install would keep the old version forever.
 */
const STRAIGHT_TO_NETWORK = [
  { condition: { urlPattern: '/api/*' }, source: 'network' },
  { condition: { urlPattern: '/socket.io/*' }, source: 'network' },
];

/** Al instalar: la app y los archivos que nombra, para que la primera vez sin red ya abra. */
self.addEventListener('install', (evento) => {
  if (typeof evento.addRoutes === 'function') evento.waitUntil(evento.addRoutes(STRAIGHT_TO_NETWORK).catch((error) => console.warn('[sw] static routes not set:', error)));
  evento.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const respuesta = await fetch(new Request(SHELL, { cache: 'reload' }));
      await cache.put(SHELL, respuesta.clone());
      const html = await respuesta.text();
      const files = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((found) => found[1]).filter((path) => path.startsWith('/assets/') || isShellScript(path));
      await cache.addAll(files);
    })()
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nombres) => Promise.all(nombres.filter((nombre) => nombre.startsWith('lilachat-') && nombre !== CACHE).map((nombre) => caches.delete(nombre))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (evento) => {
  if (evento.data?.tipo === 'activar') self.skipWaiting();
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;
  if (pedido.destination === 'image' && pedido.url.startsWith(LILA_FILES)) return evento.respondWith(keptLilaPicture(pedido));
  const url = new URL(pedido.url);
  if (url.hostname === MAP_HOST) return evento.respondWith(mapResource(pedido, url));
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io')) return;
  // The packs' stickers keep their name between versions: this version's cache brings them again on each deploy.
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/stickers/')) return evento.respondWith(primeroLaCache(pedido));
  if (isShellScript(url.pathname)) return evento.respondWith(networkThenKept(pedido));
  if (url.pathname.startsWith(DRIVE_PREVIEWS_PATH)) return evento.respondWith(keptDrivePreview(pedido));
  if (pedido.mode === 'navigate') evento.respondWith(savedAppFirst(pedido, evento));
});

/**
 * Page 1 of a Drive PDF (José 30/12): drawn once by the server and never changed under its link (a new version gets
 * another), so the kept one opens at once and without signal. Its own cache outlives the app's versions; the oldest
 * go when it passes the cap.
 */
async function keptDrivePreview(pedido) {
  const cache = await caches.open(DRIVE_PREVIEWS_CACHE);
  const kept = await cache.match(pedido);
  if (kept) return kept;
  const respuesta = await fetch(pedido);
  if (respuesta.ok) {
    await cache.put(pedido, respuesta.clone());
    await keepNewest(cache, DRIVE_PREVIEWS_MAX);
  }
  return respuesta;
}

/** A cache past its cap drops its oldest entries (the keys come in the order they were put). */
async function keepNewest(cache, max) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((key) => cache.delete(key)));
}

/**
 * A picture of lila (José 30/12, the Drive without signal). Asked again with CORS and without credentials (lila allows
 * every constroad.com origin): an opaque answer cannot be measured, and the browser counts it as megabytes. A thumbnail
 * never changes under its address, so the kept one answers first; a photo asks the network first and its copy answers
 * without signal. Whatever CORS refuses goes as the browser's own request, as before, and is not kept.
 */
async function keptLilaPicture(pedido) {
  const cache = await caches.open(DRIVE_PICTURES_CACHE);
  const thumb = pedido.url.includes('/.thumbs/');
  if (thumb) {
    const kept = await cache.match(pedido.url);
    if (kept) return kept;
  }
  try {
    const { respuesta, measured } = await lilaWithCors(pedido);
    if (measured && isKeepable(respuesta)) {
      await cache.put(pedido.url, respuesta.clone());
      await keepNewest(cache, DRIVE_PICTURES_MAX);
    }
    return respuesta;
  } catch (error) {
    const kept = thumb ? undefined : await cache.match(pedido.url);
    if (kept) return kept;
    throw error;
  }
}

/** The CORS answer (`measured`); a refusal or a server error goes as the page's own request, which is never kept. */
async function lilaWithCors(pedido) {
  try {
    const respuesta = await fetch(pedido.url, { mode: 'cors', credentials: 'omit' });
    if (respuesta.status < 500) return { respuesta, measured: true };
  } catch {
    // Refused by CORS, or no signal: the browser's own request says which.
  }
  return { respuesta: await fetch(pedido), measured: false };
}

/** Kept only when it is whole, measured, small and public: a protected original (`private, no-store`) never. */
function isKeepable(respuesta) {
  if (!respuesta.ok || respuesta.type === 'opaque') return false;
  if (/no-store|private/i.test(respuesta.headers.get('Cache-Control') || '')) return false;
  const size = Number(respuesta.headers.get('Content-Length'));
  return size > 0 && size <= DRIVE_PICTURE_MAX_BYTES;
}

/** A kept tile or font answers at once; the TileJSON tries the network first. Anything not kept goes to the network. */
async function mapResource(pedido, url) {
  const kept = await caches.open(MAP_CACHE).then((cache) => cache.match(pedido.url)).catch(() => undefined);
  if (!isTileJson(url)) return kept ?? fetch(pedido);
  try {
    return await fetch(pedido);
  } catch {
    return kept ?? Response.error();
  }
}

async function networkThenKept(pedido) {
  try {
    const respuesta = await fetch(pedido);
    if (respuesta.ok) (await caches.open(CACHE)).put(pedido, respuesta.clone());
    return respuesta;
  } catch {
    return (await caches.match(pedido)) ?? Response.error();
  }
}

async function primeroLaCache(pedido) {
  const guardada = await caches.match(pedido);
  if (guardada) return guardada;
  const respuesta = await fetch(pedido);
  if (respuesta.ok) (await caches.open(CACHE)).put(pedido, respuesta.clone());
  return respuesta;
}

/**
 * The saved app when there is one, and the network brings the newest for the next opening. The saved app and its
 * files came together, so it opens as it does without a signal; a new version still arrives by its own worker.
 */
async function savedAppFirst(pedido, evento) {
  const saved = await caches.match(SHELL);
  if (!saved) return primeroLaRed(pedido);
  evento.waitUntil(primeroLaRed(pedido).catch(() => undefined));
  return saved;
}

/** La red con tope de espera; si no contesta, la app guardada (toda ruta es la misma SPA). */
async function primeroLaRed(pedido) {
  try {
    const respuesta = await Promise.race([fetch(pedido), new Promise((_, rechazar) => setTimeout(() => rechazar(new Error('lenta')), ESPERA_DE_RED_MS))]);
    if (respuesta.ok) (await caches.open(CACHE)).put(SHELL, respuesta.clone());
    return respuesta;
  } catch {
    return (await caches.match(SHELL)) ?? Response.error();
  }
}

/** What replaces what. Requests to come in: one per space (José 16/12). The agenda: each reminder is its own. The rest: one per chat. */
function tagOf({ title, data }) {
  if (data?.tipo === 'solicitud') return `solicitud:${data.workspaceId}`;
  if (data?.tipo === 'agenda') return `agenda:${data.chatId}:${title}`;
  return data?.chatId || 'lilachat';
}

self.addEventListener('push', (evento) => {
  if (!evento.data) return;
  let payload = { title: 'Obrix', body: '' };
  try { payload = evento.data.json(); } catch { payload.body = evento.data.text(); }
  // Una notificación por chat: diez mensajes del mismo grupo reemplazan la anterior.
  evento.waitUntil(
    self.registration.showNotification(payload.title || 'Obrix', {
      body: payload.body || '',
      icon: '/icons/icon-192.png?v=3',
      // Android paints the badge by its transparency alone: the icon, with its tile, came out as a white square (José 17/12).
      badge: '/icons/badge-96.png',
      tag: tagOf(payload),
      data: payload.data || {},
    })
  );
});

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  // An incoming call only brings the tab forward: navigating would reload it and drop the call.
  const isCall = evento.notification.data?.call === true;
  const chatId = evento.notification.data?.chatId;
  const { tipo, workspaceId } = evento.notification.data || {};
  const url = tipo === 'solicitud' ? `/solicitudes/${workspaceId}` : chatId ? `/c/${chatId}` : tipo === 'agenda' ? '/agenda' : '/';
  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      const abierta = ventanas.find((ventana) => ventana.url.startsWith(self.location.origin));
      if (abierta) return isCall ? abierta.focus() : abierta.focus().then(() => abierta.navigate(url));
      return self.clients.openWindow(url);
    })
  );
});
