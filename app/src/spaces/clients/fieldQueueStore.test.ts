import { describe, expect, it, vi } from 'vitest';

/**
 * José 31/12: «Recorrer obra» froze on his phone. Every screen of the map reads the field queue with
 * `useSyncExternalStore`; while the disk has not answered, a NEW empty list on each read re-renders it without end.
 */
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: () => new Promise(() => undefined), setItem: async () => undefined } }));
vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: 'doc/' }));
vi.mock('../../auth/credentialStore', () => ({ loadCredential: async () => null }));
vi.mock('../../chat/socketClient', () => ({ getSocket: () => ({ connected: false }), alConectar: () => undefined }));
vi.mock('../../ui/reportarError', () => ({ reportarError: () => undefined }));

describe('fieldQueueNow before the disk answers', () => {
  it('gives the same empty list every time', async () => {
    const { fieldQueueNow } = await import('./fieldQueueStore');
    expect(fieldQueueNow()).toEqual([]);
    expect(fieldQueueNow()).toBe(fieldQueueNow());
  });
});
