import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => ({ getItem: vi.fn(), setItem: vi.fn() }));
const api = vi.hoisted(() => ({ readChatBackground: vi.fn(), saveChatBackground: vi.fn() }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: storage }));
vi.mock('../api/client', () => api);
// Only the catalog: each test re-imports the store, and the whole shared barrel made that take seconds under load.
vi.mock('@lilachat/shared', () => import('../../../shared/src/chatBackgrounds'));

/** «Fondo del chat» (José 15/12): kept on the server, remembered on the phone so the chat opens with it. */
async function freshModule() {
  vi.resetModules();
  return import('./chatBackground');
}

describe('the chat background on the phone', () => {
  beforeEach(() => {
    storage.getItem.mockReset().mockResolvedValue(null);
    storage.setItem.mockReset().mockResolvedValue(undefined);
    api.readChatBackground.mockReset();
    api.saveChatBackground.mockReset();
  });

  it('starts on «Degradado» and adopts what the server keeps', async () => {
    // Arrange
    const background = await freshModule();
    api.readChatBackground.mockResolvedValue({ ok: true, data: { id: 'topografico' } });
    // Act
    const before = background.chatBackgroundStore.get();
    await background.syncChatBackground('jwt');
    // Assert
    expect(before).toBe('degradado');
    expect(background.chatBackgroundStore.get()).toBe('topografico');
  });

  it('a stored id that left the catalog reads as the default', async () => {
    storage.getItem.mockResolvedValue('retirado');
    const background = await freshModule();
    await expect(background.chatBackgroundStore.ready()).resolves.toBe('degradado');
  });

  it('without signal it keeps the one it remembers', async () => {
    // Arrange
    storage.getItem.mockResolvedValue('liso');
    const background = await freshModule();
    await background.chatBackgroundStore.ready();
    api.readChatBackground.mockResolvedValue({ ok: false, status: 'network' });
    // Act
    await background.syncChatBackground('jwt');
    // Assert
    expect(background.chatBackgroundStore.get()).toBe('liso');
  });

  it('a choice made while the server answered wins over the older answer', async () => {
    // Arrange
    const background = await freshModule();
    let answer: (value: unknown) => void = () => undefined;
    api.readChatBackground.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    api.saveChatBackground.mockResolvedValue({ ok: true, data: { id: 'menta' } });
    // Act
    const sync = background.syncChatBackground('jwt');
    await background.chooseChatBackground('jwt', 'menta');
    answer({ ok: true, data: { id: 'puntos' } });
    await sync;
    // Assert
    expect(background.chatBackgroundStore.get()).toBe('menta');
  });

  it('choosing applies at once and saves it on the server', async () => {
    const background = await freshModule();
    api.saveChatBackground.mockResolvedValue({ ok: true, data: { id: 'arena' } });
    const saving = background.chooseChatBackground('jwt', 'arena');
    expect(background.chatBackgroundStore.get()).toBe('arena');
    await expect(saving).resolves.toBe(true);
    expect(api.saveChatBackground).toHaveBeenCalledWith('jwt', 'arena');
  });

  it('a choice the server refused goes back to the previous one', async () => {
    const background = await freshModule();
    api.saveChatBackground.mockResolvedValue({ ok: false, status: 'network' });
    await expect(background.chooseChatBackground('jwt', 'rosa')).resolves.toBe(false);
    expect(background.chatBackgroundStore.get()).toBe('degradado');
  });

  it('a refused choice does not undo a newer one', async () => {
    // Arrange
    const background = await freshModule();
    let refuse: (value: unknown) => void = () => undefined;
    api.saveChatBackground.mockReturnValueOnce(new Promise((resolve) => (refuse = resolve))).mockResolvedValueOnce({ ok: true, data: { id: 'cielo' } });
    // Act
    const first = background.chooseChatBackground('jwt', 'rosa');
    await background.chooseChatBackground('jwt', 'cielo');
    refuse({ ok: false, status: 500 });
    await first;
    // Assert
    expect(background.chatBackgroundStore.get()).toBe('cielo');
  });

  it('an id outside the catalog is never applied nor sent', async () => {
    const background = await freshModule();
    await expect(background.chooseChatBackground('jwt', 'inventado')).resolves.toBe(false);
    expect(api.saveChatBackground).not.toHaveBeenCalled();
    expect(background.chatBackgroundStore.get()).toBe('degradado');
  });
});
