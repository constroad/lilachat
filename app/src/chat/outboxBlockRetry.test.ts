import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BLOCKED_SEND_UNDELIVERED, type OutboxItem } from '@lilachat/shared';

/**
 * Aracely 24/12: José blocked her, her two messages were refused, he unblocked her, and the bubbles stayed
 * «No se envió» for good on her phone. What a block refused goes again on connect and when the chat changes.
 */
const phone = vi.hoisted(() => ({
  stored: null as string | null,
  blocked: true,
  sent: [] as string[],
  onConnect: [] as (() => void)[],
  onChatChanged: [] as ((chatId: string) => void)[],
}));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => phone.stored, setItem: async (_key: string, value: string) => void (phone.stored = value), removeItem: async () => undefined },
}));
vi.mock('./socketClient', () => ({
  alConectar: (listener: () => void) => void phone.onConnect.push(listener),
  onChatChanged: (listener: (chatId: string) => void) => void phone.onChatChanged.push(listener),
  sendActionOverSocket: vi.fn(),
  sendOverSocket: async (frame: { clientKey: string }) => {
    if (phone.blocked) return { status: 'rejected', httpStatus: 403, message: BLOCKED_SEND_UNDELIVERED };
    phone.sent.push(frame.clientKey);
    return { status: 'sent', seq: phone.sent.length };
  },
}));
vi.mock('./sendQueuedHttp', () => ({ sendQueuedHttp: vi.fn() }));
vi.mock('./reenviar/frecuenciasDeEnvio', () => ({ anotarEnvio: async () => undefined }));
vi.mock('../diagnostico/frameMonitor', () => ({ measureWork: () => undefined, timed: (_name: string, work: () => void) => work() }));

const queued = (clientKey: string, chatId = 'jose'): OutboxItem => ({ clientKey, chatId, kind: 'text', body: clientKey, queuedAt: '2026-12-19T20:47:00.000Z', attempts: 0 });

async function freshStore() {
  vi.resetModules();
  phone.onConnect = [];
  phone.onChatChanged = [];
  return import('./outboxStore');
}

describe('outbox after an unblock', () => {
  beforeEach(() => {
    phone.stored = null;
    phone.blocked = true;
    phone.sent = [];
  });

  it('a message the block refused goes once the chat changes, and only that chat is retried', async () => {
    // Arrange: refused while blocked
    const store = await freshStore();
    let items: OutboxItem[] = [];
    store.subscribeOutbox((next) => void (items = next));
    await store.queueMessage(queued('llegas'));
    await vi.waitFor(() => expect(items[0]?.fallo).toBe(BLOCKED_SEND_UNDELIVERED));
    // Act: José unblocks; another chat changing does nothing
    phone.blocked = false;
    for (const listener of phone.onChatChanged) listener('otro');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(phone.sent).toEqual([]);
    for (const listener of phone.onChatChanged) listener('jose');
    // Assert
    await vi.waitFor(() => expect(phone.sent).toEqual(['llegas']));
    expect(items).toEqual([]);
  });

  it('the bubbles already stuck on the phone go at the next connect', async () => {
    // Arrange: what Aracely's phone kept since 19/12
    phone.stored = JSON.stringify([{ ...queued('llegas'), fallo: BLOCKED_SEND_UNDELIVERED }, { ...queued('sesion'), fallo: BLOCKED_SEND_UNDELIVERED }]);
    phone.blocked = false;
    await freshStore();
    // Act
    for (const listener of phone.onConnect) listener();
    // Assert: in their order
    await vi.waitFor(() => expect(phone.sent).toEqual(['llegas', 'sesion']));
  });

  it('still blocked, it stays «No se envió» and is not sent', async () => {
    phone.stored = JSON.stringify([{ ...queued('llegas'), fallo: BLOCKED_SEND_UNDELIVERED }]);
    const store = await freshStore();
    let items: OutboxItem[] = [];
    store.subscribeOutbox((next) => void (items = next));

    for (const listener of phone.onConnect) listener();

    await vi.waitFor(() => expect(JSON.parse(phone.stored ?? '[]')[0]?.attempts).toBe(0));
    await vi.waitFor(() => expect(items[0]?.fallo).toBe(BLOCKED_SEND_UNDELIVERED));
    expect(phone.sent).toEqual([]);
  });
});
