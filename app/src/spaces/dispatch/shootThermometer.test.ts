import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DispatchDesk, DispatchPlace, ThermometerShot } from '@lilachat/shared';

const jsonCall = vi.fn();
vi.mock('./plantMemory', () => ({ offlinePlant: (_space: string, port: unknown) => port, plantsWaiting: async () => [] }));
vi.mock('../../auth/credentialStore', () => ({ loadCredential: async () => null }));
vi.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));
vi.mock('expo-file-system/legacy', () => ({ deleteAsync: async () => undefined, copyAsync: async () => undefined, cacheDirectory: 'file:///' }));
vi.mock('../../api/client', () => ({ BASE_URL: 'https://qa' }));
vi.mock('../../api/jsonCall', () => ({ jsonCall: (...args: unknown[]) => jsonCall(...args) }));
vi.mock('../../chat/shrinkPhoto', () => ({ shrinkPhotoFile: async (photo: object) => ({ ...photo, temporary: false }) }));
vi.mock('../../chat/subidaXhr', () => ({ subirPorXhr: async () => ({ tipo: 'respuesta', payload: { fileId: 'f1' } }) }));
vi.mock('../../chat/camara/cameraRequests', () => ({ openCamera: async () => ({ uri: 'file:///a.jpg', mime: 'image/jpeg' }) }));
vi.mock('../clients/useDriveUpload', () => ({}));
vi.mock('./uploadShelf', () => ({ uriOf: () => 'file:///a.jpg' }));

import { shootThermometer } from './dispatchApi';

const place = { jwt: 'qa', spaceId: 's1' } as DispatchPlace;
const shoot = async () => {
  const shots: ThermometerShot[] = [];
  await shootThermometer({ say: () => undefined } as unknown as DispatchDesk, place, (shot) => shots.push(shot));
  return shots[0]!;
};

describe('the thermometer read by agentes', () => {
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
