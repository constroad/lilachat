import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildApp } from './app.js';
import { canonicalRedirect } from './canonicalHost.js';

const page = { method: 'GET', host: 'lilachat.constroad.com', url: '/c/abc?x=1', accept: 'text/html,application/xhtml+xml' };

/**
 * Obrix lives at obrix.constroad.com (José 15/12/2026). lilachat.constroad.com stays as an alias:
 * a person opening it lands on the new address, while installed APKs, the OTA and bots keep
 * calling the API on the old one.
 */
describe('canonicalRedirect', () => {
  it('a page opened on the old address goes to the same path on obrix', () => {
    expect(canonicalRedirect(page)).toBe('https://obrix.constroad.com/c/abc?x=1');
  });

  it('shared links keep working: an invitation, a call or a legal page land on obrix', () => {
    for (const url of ['/unirse/ABC', '/llamada/t0k', '/privacidad', '/borrar-cuenta', '/login/callback?d=a%40b.pe&c=1']) {
      expect(canonicalRedirect({ ...page, url })).toBe(`https://obrix.constroad.com${url}`);
    }
  });

  it('never the API, the socket, the OTA, App Links or the service worker: installed apps call them on the old host', () => {
    for (const url of ['/api/chats', '/api/ota/manifest', '/socket.io/?EIO=4', '/.well-known/assetlinks.json', '/sw.js', '/service-worker']) {
      expect(canonicalRedirect({ ...page, url })).toBeNull();
    }
  });

  it('only a person’s page: not an image, a script or a POST', () => {
    expect(canonicalRedirect({ ...page, accept: 'image/webp,*/*' })).toBeNull();
    expect(canonicalRedirect({ ...page, accept: undefined })).toBeNull();
    expect(canonicalRedirect({ ...page, method: 'POST' })).toBeNull();
  });

  it('already on obrix, or on another host (localhost, tests): nothing', () => {
    expect(canonicalRedirect({ ...page, host: 'obrix.constroad.com' })).toBeNull();
    expect(canonicalRedirect({ ...page, host: 'localhost:4003' })).toBeNull();
  });
});

describe('the app on the old host', () => {
  it('redirects a page and answers the API in place', async () => {
    const app = buildApp({});
    const pageResponse = await request(app).get('/unirse/ABC').set('Host', 'lilachat.constroad.com').set('Accept', 'text/html').expect(302);
    expect(pageResponse.headers.location).toBe('https://obrix.constroad.com/unirse/ABC');
    await request(app).get('/.well-known/assetlinks.json').set('Host', 'lilachat.constroad.com').set('Accept', 'text/html').expect(200);
  });
});
