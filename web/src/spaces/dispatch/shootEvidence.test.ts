import { afterEach, expect, it, vi } from 'vitest';
import type { DispatchDesk } from '@lilachat/shared';
import { pendingForTest } from '../../chat/camera/cameraRequests';
import { shootEvidence } from './evidenceCamera';

afterEach(() => {
  pendingForTest()?.finish(null);
  vi.unstubAllGlobals();
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
});

// José 17/12: the camera stays open and each shot goes up by itself.
it('on a phone each shot goes to the desk at once, with the camera still open', () => {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn() } });
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }));
  URL.createObjectURL = vi.fn(() => 'blob:x');
  const receipt = { sent: Promise.resolve(true), remove: vi.fn() };
  const uploadForBurst = vi.fn(() => receipt);
  shootEvidence({ uploadForBurst } as unknown as DispatchDesk, { jwt: 'j', spaceId: 's' }, 'arrival');
  const burst = pendingForTest()!.burst!;
  expect(burst.max).toBeUndefined();
  expect(burst.onShot(new File(['x'], 'a.jpg', { type: 'image/jpeg' }))).toBe(receipt);
  burst.onShot(new File(['x'], 'b.mp4', { type: 'video/mp4' }));
  expect(uploadForBurst.mock.calls).toMatchObject([[{ kind: 'photo', thermometer: false, moment: 'arrival' }], [{ kind: 'video' }]]);
  expect(pendingForTest()).not.toBeNull();
});
