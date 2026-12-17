import { beforeEach, describe, expect, it, vi } from 'vitest';
import { archivosDelChat, cancelFile, encolarArchivo } from './colaDeArchivos';

/** 17/12: the × on a video being made light left the file behind it waiting until the next reconnection. */
const phone = vi.hoisted(() => ({ uploads: [] as string[] }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined } }));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: 'doc/', readDirectoryAsync: async () => [], makeDirectoryAsync: async () => undefined, copyAsync: async () => undefined, moveAsync: async () => undefined, deleteAsync: async () => undefined }));
vi.mock('expo-file-system', () => ({ File: class {} }));
vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));
vi.mock('../auth/credentialStore', () => ({ loadCredential: async () => ({ jwt: 'jwt' }) }));
vi.mock('../ui/reportarError', () => ({ reportarError: (_where: string, error: unknown) => { throw error; } }));
vi.mock('../crypto/sealedFiles', () => ({ sealFile: vi.fn() }));
vi.mock('./secretMediaFiles', () => ({ rememberOpened: vi.fn() }));
vi.mock('./socketClient', () => ({ alConectar: () => undefined }));
vi.mock('./shrinkPhoto', () => ({ shrinkPhotoFile: async () => null }));
vi.mock('./resumableUploads', () => ({ forgetAllResumableUploads: async () => undefined, phoneResumeStore: { forget: async () => undefined } }));
vi.mock('./mediaUpload', () => ({ uploadMedia: async ({ fileName }: { fileName: string }) => { phone.uploads.push(fileName); return { ok: true, seq: 1, url: '/media/x' }; } }));
vi.mock('./lighterVideo', () => ({
  canShrinkVideo: ({ sizeBytes }: { sizeBytes: number }) => sizeBytes > 1_000,
  makeLighterVideo: (_video: object, _onShare: object, stop: AbortSignal) => new Promise((resolve) => stop.addEventListener('abort', () => resolve(null))),
}));

const video = (fileName: string, sizeBytes: number) => ({ chatId: 'c1', uri: `pick/${fileName}`, fileName, mimeType: 'video/mp4', sizeBytes });

describe('cancelFile', () => {
  beforeEach(() => {
    phone.uploads = [];
  });

  it('lets the next file go when the one being made light is called off', async () => {
    void encolarArchivo(video('heavy.mp4', 5_000));
    await encolarArchivo(video('small.mp4', 10));
    await vi.waitFor(() => expect(archivosDelChat('c1')[0]?.archivo.lightening).toBe(true));
    expect(phone.uploads).toEqual([]);

    await cancelFile(archivosDelChat('c1')[0]!.archivo.clientKey);

    await vi.waitFor(() => expect(phone.uploads).toEqual(['small.mp4']));
    expect(archivosDelChat('c1')).toEqual([]);
  });
});
