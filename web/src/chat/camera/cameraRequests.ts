import { useSyncExternalStore } from 'react';
import type { BurstReceipt } from '@lilachat/shared';
import type { WebMeasure } from './MeasurePanel';
import { cameraEnvironment, liveCameraFits } from './shotStamp';

/** The camera stays open and hands over each shot at once; with `max`, the shutter rests when they are in. */
export type WebBurst = { max?: number; onShot: (file: File) => BurstReceipt };
export type WebCameraAsk = { title: string; /** What to aim at. */ hint?: string; /** The number this photo shows: read, corrected and saved without leaving the camera. */ measure?: WebMeasure; /** «Foto» / «Video» with this ceiling; `first` opens on «Video». */ video?: { maxSeconds: number; first?: boolean }; /** `false`: only what is shot now. */ gallery?: boolean; /** Several without closing (José 17/12); without it, one that is reviewed. */ burst?: WebBurst };
type Pending = WebCameraAsk & { /** A new ask is a new camera, never the one before with its shots. */ id: number; finish: (file: File | null) => void };

let pending: Pending | null = null;
let asked = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

/**
 * Lilachat's camera from anywhere in the web on a phone (José 12/11: the same camera everywhere):
 * a form's photo, an observation, «Registrar avance» and the Drive ask for a shot and wait for it.
 * The file comes back with its stamp beside it (`stampOfFile`); null when the person closes it.
 * With `burst` each shot was already handed over, so it always resolves null, once closed.
 */
export function openWebCamera(ask: WebCameraAsk): Promise<File | null> {
  pending?.finish(null);
  return new Promise((resolve) => {
    pending = {
      ...ask,
      id: (asked += 1),
      finish: (file) => {
        pending = null;
        tell();
        resolve(file);
      },
    };
    tell();
  });
}

const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));

export const useWebCameraAsk = (): Pending | null => useSyncExternalStore(subscribe, () => pending, () => null);

/** What a «Foto» or «Video» button holds: it opens the camera or the file picker, whichever fits. */
export type PickerHandle = { click: () => void };

/** Obrix's camera on a phone; the file picker on a computer, or where only a picture already taken makes sense. */
export function shootOrPick(ask: WebCameraAsk, field: { gallery?: boolean }, pickFile: () => void, onFile: (file: File) => void): void {
  if (!liveCameraFits(cameraEnvironment(), field)) return pickFile();
  void openWebCamera(ask).then((file) => file && onFile(file));
}

/** What the camera is asked right now; for tests. */
export const pendingForTest = (): Pending | null => pending;
