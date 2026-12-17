import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DispatchDesk, DispatchPlace, UploadAsked } from '@lilachat/shared';
import type { CameraAsk, CapturedShot } from '../../chat/camara/cameraRequests';

const openCamera = vi.fn();
const keepEvidence = vi.fn(async (_entry: unknown) => undefined);
const dropEvidence = vi.fn(async (_entry: unknown) => undefined);
const sendToDrive = vi.fn();
let copyLands: () => void = () => undefined;
vi.mock('./plantMemory', () => ({ offlinePlant: (_space: string, port: unknown) => port, plantsWaiting: async () => [] }));
vi.mock('../../auth/credentialStore', () => ({ loadCredential: async () => null }));
vi.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));
vi.mock('expo-file-system/legacy', () => ({}));
vi.mock('../../api/client', () => ({ BASE_URL: 'https://qa' }));
vi.mock('../../api/jsonCall', () => ({ jsonCall: vi.fn() }));
vi.mock('../../chat/shrinkPhoto', () => ({}));
vi.mock('../../chat/subidaXhr', () => ({}));
vi.mock('../../chat/camara/cameraRequests', () => ({ openCamera: (ask: unknown) => openCamera(ask) }));
vi.mock('../clients/useDriveUpload', () => ({ pickDriveFiles: async () => [], preparedShot: async (shot: CapturedShot) => ({ source: { uri: shot.uri, name: 'foto-1.jpeg' }, facts: { mime: 'image/jpeg' } }), sendToDrive: (...args: unknown[]) => sendToDrive(...args) }));
vi.mock('./uploadShelf', () => ({
  uriOf: (source: { shot: { uri: string } }) => source.shot.uri,
  isVideoSource: () => false,
  keptSource: (source: { shot: CapturedShot }) => new Promise((resolve) => (copyLands = () => resolve({ shot: { ...source.shot, uri: 'file:///kept.jpg' } }))),
  keepEvidence: (entry: unknown) => keepEvidence(entry),
  dropEvidence: (entry: unknown) => dropEvidence(entry),
}));

import { shootEvidence } from './dispatchApi';

const place = { jwt: 'qa', spaceId: 's1' } as DispatchPlace;
const shot: CapturedShot = { uri: 'file:///camera.jpg', mime: 'image/jpeg', stamp: { timemark: true, point: null, logo: false, takenAt: '2026-12-17T12:00:00.000Z' } };
const ticket = { mimeTypes: ['image/jpeg'], maxBytes: 10, maxSeconds: 60 } as Parameters<UploadAsked['send']>[0];

describe('the evidence camera that stays open (José 17/12)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('a shot is in the desk at once with the camera\'s own picture; its copy is what is kept, sent and deleted', async () => {
    // Arrange
    const asked: UploadAsked[] = [];
    const receipt = { sent: Promise.resolve(true), remove: vi.fn() };
    const desk = { uploadForBurst: (one: UploadAsked) => (asked.push(one), receipt), say: vi.fn() } as unknown as DispatchDesk;
    openCamera.mockImplementation(async (ask: CameraAsk) => (expect(ask.burst?.onShot(shot)).toBe(receipt), null));
    sendToDrive.mockResolvedValue({ status: 201, mediaId: 'm1' });
    // Act
    await shootEvidence(desk, place, 'arrival');
    const kept = asked[0]!.keep?.('u1', 'd1');
    const sent = asked[0]!.send(ticket, 'u1', vi.fn());
    const forgotten = asked[0]!.forget?.('u1');
    expect([asked[0]!.preview, keepEvidence.mock.calls.length]).toEqual(['file:///camera.jpg', 0]);
    copyLands();
    await Promise.all([kept, forgotten]);
    // Assert: Portal's id comes back, so it can be taken back later.
    expect(await sent).toEqual({ ok: true, fileId: 'm1' });
    expect(keepEvidence).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1', dispatchId: 'd1', moment: 'arrival', source: { shot: { ...shot, uri: 'file:///kept.jpg' } } }));
    expect(sendToDrive.mock.calls[0]![1]).toEqual({ uri: 'file:///kept.jpg', name: 'Ingreso-1.jpeg' });
    expect(dropEvidence).toHaveBeenCalledWith({ id: 'u1', source: { shot: { ...shot, uri: 'file:///kept.jpg' } } });
    expect(keepEvidence.mock.invocationCallOrder[0]!).toBeLessThan(dropEvidence.mock.invocationCallOrder[0]!);
  });

  it('without the permission it says so and takes nothing', async () => {
    const say = vi.fn();
    openCamera.mockResolvedValue('denied');
    await shootEvidence({ say } as unknown as DispatchDesk, place, 'exit');
    expect(say).toHaveBeenCalledWith({ message: 'Obrix necesita permiso para usar la cámara.', failed: true });
  });
});
