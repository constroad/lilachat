import { describe, expect, it } from 'vitest';
import { PUSH_TOKEN_RESEND_MS, notificationPermissionStep, onePerSession, pushStatusLine, pushTokenSendDue, type SentPushToken } from './pushTokenSend';

const NOW = 1_800_000_000_000;
const SENT: SentPushToken = { token: 'token-a', jwt: 'jwt-a', at: NOW };

describe('pushTokenSendDue', () => {
  it('sends when nothing was sent in this run of the app', () => {
    expect(pushTokenSendDue(null, 'token-a', 'jwt-a', NOW)).toBe(true);
  });

  it('does not send the same token again on each return to the app', () => {
    expect(pushTokenSendDue(SENT, 'token-a', 'jwt-a', NOW + PUSH_TOKEN_RESEND_MS - 1)).toBe(false);
  });

  it('sends at once when Firebase rotated the token', () => {
    expect(pushTokenSendDue(SENT, 'token-b', 'jwt-a', NOW + 1)).toBe(true);
  });

  it('sends at once for another session', () => {
    expect(pushTokenSendDue(SENT, 'token-a', 'jwt-b', NOW + 1)).toBe(true);
  });

  it('sends again once the wait is over, so a row the server lost comes back', () => {
    expect(pushTokenSendDue(SENT, 'token-a', 'jwt-a', NOW + PUSH_TOKEN_RESEND_MS)).toBe(true);
  });
});

describe('pushStatusLine', () => {
  it('says it has not tried yet', () => {
    expect(pushStatusLine(null, NOW)).toBe('Avisos: sin registrar todavía');
  });

  it('says how long ago the token reached the server', () => {
    expect(pushStatusLine({ kind: 'sent', at: NOW - 5 * 60_000 }, NOW)).toBe('Avisos: registrados hace 5 min');
  });

  it('says the permission is off', () => {
    expect(pushStatusLine({ kind: 'denied', at: NOW, canAskAgain: true }, NOW)).toBe('Avisos: sin permiso en este teléfono');
  });

  it('says the server refused it, with the code', () => {
    expect(pushStatusLine({ kind: 'refused', at: NOW, status: 401 }, NOW)).toBe('Avisos: el server no aceptó el registro (401)');
  });

  it('says it could not reach the server', () => {
    expect(pushStatusLine({ kind: 'failed', at: NOW }, NOW)).toBe('Avisos: no se pudo registrar');
  });
});

// Nikole, Jensen, José Leopoldo, José Pachas (22/12): every Android sign-in of a new person since 09/11 had no token.
// The app asked once, queued behind the contacts dialog, and wrote «asked» before the dialog was even shown: one «no»,
// or a dialog Android dropped, left the phone mute for good. Android itself now decides when to stop asking.
describe('notificationPermissionStep', () => {
  it('registers right away, without a dialog, when the permission is already there', () => {
    expect(notificationPermissionStep({ granted: true, canAskAgain: true })).toBe('use');
    expect(notificationPermissionStep({ granted: true, canAskAgain: false })).toBe('use');
  });

  it('asks again on a later start while Android still shows its dialog', () => {
    expect(notificationPermissionStep({ granted: false, canAskAgain: true })).toBe('ask');
  });

  it('stops once Android no longer shows it: only the settings turn it on (the band says so)', () => {
    expect(notificationPermissionStep({ granted: false, canAskAgain: false })).toBe('none');
  });
});

// E2E 22/12: one registration at a time reused the first call's stored JWT; the server said 401 and the renewed
// session never retried, so even a phone with the permission stayed without a token.
describe('onePerSession', () => {
  it('a second call with the same session waits for the one running instead of asking twice', async () => {
    const calls: string[] = [];
    let finish: () => void = () => undefined;
    const register = onePerSession((jwt) => new Promise<string>((resolve) => { calls.push(jwt); finish = () => resolve(jwt); }));
    const first = register('jwt-a');
    const second = register('jwt-a');
    await new Promise((resolve) => setTimeout(resolve, 0));
    finish();
    expect(await first).toBe('jwt-a');
    expect(await second).toBe('jwt-a');
    expect(calls).toEqual(['jwt-a']);
  });

  it('a renewed session runs again once the stale one ends', async () => {
    const calls: string[] = [];
    const register = onePerSession(async (jwt) => { calls.push(jwt); return jwt; });
    const stale = register('jwt-stored');
    const renewed = register('jwt-renewed');
    expect(await stale).toBe('jwt-stored');
    expect(await renewed).toBe('jwt-renewed');
    expect(calls).toEqual(['jwt-stored', 'jwt-renewed']);
  });

  it('runs again on a later return, once nothing is running', async () => {
    const calls: string[] = [];
    const register = onePerSession(async (jwt) => { calls.push(jwt); return jwt; });
    await register('jwt-a');
    await register('jwt-a');
    expect(calls).toEqual(['jwt-a', 'jwt-a']);
  });
});
