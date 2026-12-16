import type { RequestHandler } from 'express';
import { APP_WEB_URL, LEGACY_APP_HOSTS } from '@lilachat/shared';

/**
 * Obrix lives at obrix.constroad.com (José 15/12/2026); lilachat.constroad.com stays as an alias.
 * A person opening a page on the old address lands on the same path on the new one, while the
 * API, the socket, the OTA, App Links and the service worker answer in place: installed APKs
 * before 0.1.195, bots and the OTA keep calling the old host.
 *
 * 302, not 301: a permanent redirect is cached by every browser and could not be undone.
 */
const KEEP_IN_PLACE = ['/api/', '/socket.io', '/.well-known/', '/sw.js', '/service-worker'];

export type PageRequest = { method: string; host: string | undefined; url: string; accept: string | undefined };

export function canonicalRedirect(request: PageRequest): string | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const host = (request.host ?? '').toLowerCase().split(':')[0] ?? '';
  if (!(LEGACY_APP_HOSTS as readonly string[]).includes(host)) return null;
  if (KEEP_IN_PLACE.some((prefix) => request.url.startsWith(prefix))) return null;
  if (!(request.accept ?? '').includes('text/html')) return null;
  return `${APP_WEB_URL}${request.url}`;
}

export function canonicalHostRedirect(): RequestHandler {
  return (req, res, next) => {
    const target = canonicalRedirect({ method: req.method, host: req.headers.host, url: req.originalUrl, accept: req.headers.accept });
    if (target) return res.redirect(302, target);
    next();
  };
}
