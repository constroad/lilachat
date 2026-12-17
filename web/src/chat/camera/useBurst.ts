import { useEffect, useRef, useState } from 'react';
import { addShot, dropShot, roomLeft, settleShot, type BurstReceipt, type BurstShot } from '@lilachat/shared';
import type { WebBurst } from './cameraRequests';

/**
 * The shots of a camera that stays open (José 17/12): each one goes to whoever asked at once and keeps its receipt.
 * Closing the camera only forgets the thumbnails: what is going up goes on.
 */
export function useBurst(burst: WebBurst | undefined) {
  const [shots, setShots] = useState<BurstShot[]>([]);
  const now = useRef<BurstShot[]>([]);
  const receipts = useRef(new Map<string, BurstReceipt>());
  const count = useRef(0);
  const change = (next: BurstShot[]) => setShots((now.current = next));
  useEffect(() => () => now.current.forEach((shot) => URL.revokeObjectURL(shot.uri)), []);

  const take = (file: File): void => {
    if (!burst || roomLeft(now.current, burst.max) === 0) return;
    const key = `shot-${(count.current += 1)}`;
    const receipt = burst.onShot(file);
    receipts.current.set(key, receipt);
    change(addShot(now.current, { key, uri: URL.createObjectURL(file), video: file.type.startsWith('video/') }));
    receipt.sent.catch(() => false).then((sent) => change(settleShot(now.current, key, sent)));
  };
  const remove = (key: string): void => {
    receipts.current.get(key)?.remove?.();
    receipts.current.delete(key);
    now.current.filter((shot) => shot.key === key).forEach((shot) => URL.revokeObjectURL(shot.uri));
    change(dropShot(now.current, key));
  };
  const canRemove = (key: string): boolean => receipts.current.get(key)?.remove !== undefined;
  return { shots, take, remove, canRemove, full: roomLeft(shots, burst?.max) === 0, /** The last one taken, not the one a removal left last. */ newest: `shot-${count.current}` };
}
export type Burst = ReturnType<typeof useBurst>;
