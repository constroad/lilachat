import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DispatchDesk, DispatchPlace, ThermometerShot } from '@lilachat/shared';
import type { CameraAsk } from '../../chat/camara/cameraRequests';

const jsonCall = vi.fn();
const openCamera = vi.fn();
vi.mock('./plantMemory', () => ({ offlinePlant: (_space: string, port: unknown) => port, plantsWaiting: async () => [] }));
vi.mock('../../auth/credentialStore', () => ({ loadCredential: async () => null }));
vi.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));
vi.mock('expo-file-system/legacy', () => ({ deleteAsync: async () => undefined, copyAsync: async () => undefined, cacheDirectory: 'file:///' }));
vi.mock('../../api/client', () => ({ BASE_URL: 'https://qa' }));
vi.mock('../../api/jsonCall', () => ({ jsonCall: (...args: unknown[]) => jsonCall(...args) }));
vi.mock('../../chat/shrinkPhoto', () => ({ shrinkPhotoFile: async (photo: object) => ({ ...photo, temporary: false }) }));
vi.mock('../../chat/subidaXhr', () => ({ subirPorXhr: async () => ({ tipo: 'respuesta', payload: { fileId: 'f1' } }) }));
vi.mock('../../chat/camara/cameraRequests', () => ({ openCamera: (ask: unknown) => openCamera(ask) }));
vi.mock('../clients/useDriveUpload', () => ({}));
vi.mock('./uploadShelf', () => ({ uriOf: () => 'file:///a.jpg' }));

import { measureTemperature } from './dispatchApi';

const place = { jwt: 'qa', spaceId: 's1' } as DispatchPlace;
const shoot = async () => {
  let read: ThermometerShot | null = null;
  openCamera.mockImplementation(async (ask: CameraAsk) => ((read = ask.measure!.read({ uri: 'file:///a.jpg', mime: 'image/jpeg', stamp: { timemark: true, point: null, logo: false, takenAt: '' } })), null));
  await measureTemperature({} as unknown as DispatchDesk, place, null);
  return read! as ThermometerShot;
};

describe('the thermometer read by agentes', () => {
  it('without the camera it says so, for the number to be written; over its photo nothing is read (José 17/12)', async () => {
    openCamera.mockResolvedValueOnce('denied').mockResolvedValueOnce(null);
    expect(await measureTemperature({} as unknown as DispatchDesk, place, 146)).toBe(false);
    expect(await measureTemperature({} as unknown as DispatchDesk, place, 146, 'https://x/t.jpg')).toBe(true);
    expect(openCamera.mock.calls.at(-1)![0].measure).toMatchObject({ saved: 146, picture: 'https://x/t.jpg' });
  });

  beforeEach(() => jsonCall.mockReset());
  it('one it could not read in time is asked once and does not turn the next photos off (16/12)', async () => {
    jsonCall.mockResolvedValueOnce({ ok: true, data: { temperature_c: null, reason: 'unavailable' } });
    expect((await (await shoot()).reading).value).toBeNull();
    expect(jsonCall).toHaveBeenCalledTimes(1);
    jsonCall.mockResolvedValueOnce({ ok: true, data: { temperature_c: 146, reason: null } });
    expect(await (await shoot()).reading).toEqual({ value: 146, message: '' });
    expect(jsonCall).toHaveBeenCalledTimes(2);
  });
});
