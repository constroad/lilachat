import type { BurstReceipt, StepFile, StepSession } from '@lilachat/shared';

type Add = Parameters<StepSession['addShot']>;

/** A shot of the camera that stays open, as one more photo of its step: how it went is what the session says of it. PURE. */
export function stepReceiptOf(session: StepSession, field: string, file: StepFile, upload: Add[2], read: Add[3]): BurstReceipt {
  const done = session.addShot(field, file, upload, read);
  const shots = () => session.snapshot().shots[field] ?? [];
  // The session draws it before it waits for anything, so the last one is this one.
  const key = shots().at(-1)?.key;
  const mine = () => shots().find((shot) => shot.key === key);
  return { sent: done.then(() => Boolean(mine()?.fileId)), remove: () => void (key && mine() && session.removeShot(field, key)) };
}
