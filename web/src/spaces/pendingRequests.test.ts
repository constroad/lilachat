import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { catchRequestsLink, clearRequestsNotice, peekPendingRequests, takePendingRequests } from './pendingRequests';

const SPACE = '6adccc2c5a210fa4025f6b5d';

describe('the notice of someone asking to come in (José 16/12)', () => {
  afterEach(() => {
    sessionStorage.clear();
    vi.unstubAllGlobals();
  });

  it('its link waits for the sign-in and is taken once; another address is not one', () => {
    const history = { replaceState: vi.fn() };
    expect(catchRequestsLink({ pathname: '/solicitudes/<script>' }, history)).toBeNull();
    expect(catchRequestsLink({ pathname: `/solicitudes/${SPACE}` }, history)).toBe(SPACE);
    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/');
    expect(peekPendingRequests()).toBe(SPACE);
    expect(takePendingRequests()).toBe(SPACE);
    expect(peekPendingRequests()).toBeNull();
  });

  it('answered, it leaves this browser; the chats\' notices stay', async () => {
    const notices = [{ tag: `solicitud:${SPACE}`, close: vi.fn() }, { tag: 'solicitud:other', close: vi.fn() }, { tag: SPACE, close: vi.fn() }];
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => ({ getNotifications: async () => notices }) } });
    await clearRequestsNotice([SPACE]);
    expect(notices.map((one) => one.close.mock.calls.length)).toEqual([1, 0, 0]);
  });

  it('the worker shows one per space and its tap opens that link', async () => {
    const handlers: Record<string, (event: Record<string, unknown>) => void> = {};
    const showNotification = vi.fn(async () => undefined);
    const openWindow = vi.fn(async () => undefined);
    const self = { addEventListener: (type: string, handler: (event: Record<string, unknown>) => void) => void (handlers[type] = handler), location: { origin: 'https://qa.test' }, registration: { showNotification }, clients: { matchAll: async () => [], openWindow } };
    new Function('self', 'caches', readFileSync(join(__dirname, '..', '..', 'public', 'sw.js'), 'utf8'))(self, {});
    const data = { chatId: '', seq: 0, tipo: 'solicitud', workspaceId: SPACE };
    handlers.push!({ data: { json: () => ({ title: 'Test', body: 'Ana quiere unirse', data }) }, waitUntil: () => undefined });
    expect(showNotification).toHaveBeenCalledWith('Test', expect.objectContaining({ tag: `solicitud:${SPACE}`, body: 'Ana quiere unirse' }));
    const waits: Promise<unknown>[] = [];
    handlers.notificationclick!({ notification: { close: vi.fn(), data }, waitUntil: (one: Promise<unknown>) => waits.push(one) });
    await Promise.all(waits);
    expect(openWindow).toHaveBeenCalledWith(`/solicitudes/${SPACE}`);
  });
});
