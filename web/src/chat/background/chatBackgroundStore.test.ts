import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => vi.fn());
vi.mock('../../api', () => ({ api }));
// Only the catalog: each test re-imports the store, and the whole shared barrel is slow under load.
vi.mock('@lilachat/shared', () => import('../../../../shared/src/chatBackgrounds'));

/** «Fondo del chat» on the web (José 15/12): the server keeps it, the browser remembers it for the first paint. */
async function freshStore() {
  vi.resetModules();
  return import('./chatBackgroundStore');
}

describe('chatBackgroundStore', () => {
  beforeEach(() => {
    localStorage.clear();
    api.mockReset();
  });

  it('starts on «Degradado», or on what this browser remembers', async () => {
    expect((await freshStore()).readChatBackground()).toBe('degradado');
    localStorage.setItem('lilachat.chatBackground', 'liso');
    expect((await freshStore()).readChatBackground()).toBe('liso');
  });

  it('a remembered id that left the catalog reads as the default', async () => {
    localStorage.setItem('lilachat.chatBackground', 'retirado');
    expect((await freshStore()).readChatBackground()).toBe('degradado');
  });

  it('adopts the server\'s choice and remembers it', async () => {
    // Arrange
    const store = await freshStore();
    api.mockResolvedValue({ ok: true, data: { id: 'arena' } });
    // Act
    await store.syncChatBackground('jwt');
    // Assert
    expect(api).toHaveBeenCalledWith('/me/chat-background', { jwt: 'jwt' });
    expect(store.readChatBackground()).toBe('arena');
    expect(localStorage.getItem('lilachat.chatBackground')).toBe('arena');
  });

  it('asks the server at most once a minute, and never without a session', async () => {
    const store = await freshStore();
    api.mockResolvedValue({ ok: true, data: { id: 'arena' } });
    await store.syncChatBackground('jwt');
    await store.syncChatBackground('jwt');
    await store.syncChatBackground('');
    expect(api).toHaveBeenCalledTimes(1);
  });

  it('a choice made while the server answered wins', async () => {
    // Arrange
    const store = await freshStore();
    let answer: (value: unknown) => void = () => undefined;
    api.mockReturnValueOnce(new Promise((resolve) => (answer = resolve))).mockResolvedValueOnce({ ok: true, data: { id: 'menta' } });
    // Act
    const sync = store.syncChatBackground('jwt');
    await store.chooseChatBackground('jwt', 'menta');
    answer({ ok: true, data: { id: 'puntos' } });
    await sync;
    // Assert
    expect(store.readChatBackground()).toBe('menta');
  });

  it('choosing applies at once, saves with PUT and, refused, goes back', async () => {
    // Arrange
    const store = await freshStore();
    api.mockResolvedValueOnce({ ok: true, data: { id: 'rosa' } }).mockResolvedValueOnce({ ok: false, status: 0, message: 'Sin conexión' });
    // Act
    const saved = await store.chooseChatBackground('jwt', 'rosa');
    const refused = store.chooseChatBackground('jwt', 'coral');
    const shownMeanwhile = store.readChatBackground();
    // Assert
    expect(saved).toBe(true);
    expect(api).toHaveBeenCalledWith('/me/chat-background', { jwt: 'jwt', method: 'PUT', body: { id: 'rosa' } });
    expect(shownMeanwhile).toBe('coral');
    expect(await refused).toBe(false);
    expect(store.readChatBackground()).toBe('rosa');
  });

  it('never applies nor sends an id outside the catalog', async () => {
    const store = await freshStore();
    expect(await store.chooseChatBackground('jwt', 'inventado')).toBe(false);
    expect(api).not.toHaveBeenCalled();
  });
});
