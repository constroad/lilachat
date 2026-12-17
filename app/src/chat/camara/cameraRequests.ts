import { useSyncExternalStore } from 'react';
import { cameraAllowed, type CameraAsk, type CapturedShot } from './FormCamera';

export type { CameraAsk, CapturedShot } from './FormCamera';
type Pending = { id: number; ask: CameraAsk; finish: (shot: CapturedShot | null) => void };

let pending: Pending | null = null;
let asked = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

/**
 * The APK's camera from anywhere (José 12/11: «usar ahora la nueva cámara en toda la apk»): whoever needs a shot asks
 * and waits for it. Null when the person closes it, and always with `burst`, whose shots were given one by one;
 * 'denied' without the permission.
 */
export async function openCamera(ask: CameraAsk): Promise<CapturedShot | null | 'denied'> {
  if (!(await cameraAllowed())) return 'denied';
  pending?.finish(null);
  return new Promise((resolve) => {
    const mine: Pending = {
      id: (asked += 1),
      ask,
      finish: (shot) => {
        // A late close of one already gone must not take down the next.
        if (pending !== mine) return;
        pending = null;
        tell();
        resolve(shot);
      },
    };
    pending = mine;
    tell();
  });
}

const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));

export const useCameraAsk = (): Pending | null => useSyncExternalStore(subscribe, () => pending);

/** What the camera is asked right now; for tests. */
export const pendingForTest = (): Pending | null => pending;
