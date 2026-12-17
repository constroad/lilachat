import { useRef, useState } from 'react';
import { addShot, dropShot, settleShot, type BurstReceipt, type BurstShot } from '@lilachat/shared';
import { reportarError } from '../../ui/reportarError';
import { isVideo, type Burst, type TakenMedia } from './cameraTypes';

/** The shots of a camera that stays open: each goes to who asked as it is taken, and says how it went. */
export function useBurst(burst: Burst<TakenMedia> | undefined) {
  const [shots, setShots] = useState<BurstShot[]>([]);
  const receipts = useRef(new Map<string, BurstReceipt>());
  const add = (taken: TakenMedia) => {
    if (!burst) return;
    const key = `toma-${receipts.current.size + 1}`;
    const receipt = burst.onShot(taken);
    receipts.current.set(key, receipt);
    setShots((before) => addShot(before, { key, uri: taken.uri, video: isVideo(taken) }));
    const settle = (sent: boolean | 'kept') => setShots((before) => settleShot(before, key, sent));
    receipt.sent.then(settle, (error: unknown) => {
      reportarError('Camera.burst', error);
      settle(false);
    });
  };
  const remove = (key: string) => {
    receipts.current.get(key)?.remove?.();
    setShots((before) => dropShot(before, key));
  };
  return { on: burst !== undefined, max: burst?.max, shots, add, remove, canRemove: (key: string) => receipts.current.get(key)?.remove !== undefined };
}
export type BurstSession = ReturnType<typeof useBurst>;
