import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { bootTraceLine, buildBootTraceRouter, createRateGate, slowRequestLine } from './bootTraceRoute.js';

/** José 17/12: a slow opening on his phone, and nothing in the log said where it waited. */
describe('the line of a slow opening', () => {
  it('keeps the known marks with the bundle and the flags, never a user', () => {
    expect(bootTraceLine({ marks: { 'renewal-ok': 1200.4, rows: 41000 }, standalone: true, build: '8f839a89aa', linked: false })).toBe('[web-boot] user=anon build=8f839a89 pwa=1 linked=0 renewal-ok:1200 rows:41000');
  });

  it('drops what it does not know, a text, a negative or an absurd time, and a build that is not a sha', () => {
    expect(bootTraceLine({ marks: { name: 'José', rows: -1, socket: 'x', 'list-fetched': 99_999_999 } })).toBeNull();
    expect(bootTraceLine(null)).toBeNull();
    expect(bootTraceLine({ marks: { rows: 9000 }, build: '<script>' })).toBe('[web-boot] user=anon build=? pwa=0 linked=0 rows:9000');
  });

  it('takes it without a session, refuses a body over 1 KB, and answers 204 always', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const app = express().use('/api/boot-trace', buildBootTraceRouter());
    await request(app).post('/api/boot-trace').send({ marks: { rows: 7000 } }).expect(204);
    await request(app).post('/api/boot-trace').send({ marks: { rows: 7000 }, filler: 'x'.repeat(2000) }).expect(413);
    expect(info.mock.calls.map((call) => call[0])).toEqual(['[web-boot] user=anon build=? pwa=0 linked=0 rows:7000']);
    info.mockRestore();
  });

  it('one IP leaves a few lines a minute, not a flood', () => {
    let now = 0;
    const allowed = createRateGate(2, 60_000, () => now);
    expect([allowed('a'), allowed('a'), allowed('a'), allowed('b')]).toEqual([true, true, false, true]);
    now = 60_000;
    expect(allowed('a')).toBe(true);
  });
});

describe('a slow renewal or chat list', () => {
  it('says only what was slow or failed, without ids', () => {
    expect(slowRequestLine({ method: 'GET', path: '/api/chats', status: 200, ms: 800, linked: false })).toBeNull();
    expect(slowRequestLine({ method: 'GET', path: '/api/chats', status: 200, ms: 2600, linked: false })).toBe('[slow] GET /api/chats 200 2600ms linked=0');
    expect(slowRequestLine({ method: 'POST', path: '/api/auth/session', status: 503, ms: 40, linked: true })).toBe('[slow] POST /api/auth/session 503 40ms linked=1');
  });
});
