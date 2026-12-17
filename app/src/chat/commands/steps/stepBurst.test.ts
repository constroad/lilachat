import { describe, expect, it, vi } from 'vitest';
import type { StepSession, StepShot } from '@lilachat/shared';
import { stepReceiptOf } from './stepBurst';

const FILE = { uri: 'file://a', mime: 'image/jpeg' };
/** The part of a session a shot touches: it draws it at once, then keeps it with its id or takes it out. */
function sessionOf(lands: () => Promise<string | null>) {
  let shots: StepShot[] = [{ ...FILE, key: 'before', fileId: 'f0' }];
  const removeShot = vi.fn((_name: string, key: string) => void (shots = shots.filter((one) => one.key !== key)));
  const addShot = async () => {
    const key = `shot-${shots.length}`;
    shots = [...shots, { ...FILE, key, fileId: null }];
    const fileId = await lands();
    shots = fileId ? shots.map((one) => (one.key === key ? { ...one, fileId } : one)) : shots.filter((one) => one.key !== key);
  };
  return { removeShot, session: { addShot, removeShot, snapshot: () => ({ shots: { fotos: shots } }) } as unknown as StepSession };
}

describe('a step\'s photos taken in a row (José 17/12)', () => {
  it('the receipt says it went up, and takes back that one and no other', async () => {
    const { session, removeShot } = sessionOf(async () => 'f1');
    const receipt = stepReceiptOf(session, 'fotos', FILE, vi.fn(), vi.fn());
    expect(await receipt.sent).toBe(true);
    receipt.remove?.();
    expect(removeShot.mock.calls).toEqual([['fotos', 'shot-1']]);
  });

  it('one the session took out could not go up: there is nothing left to take back', async () => {
    const { session, removeShot } = sessionOf(async () => null);
    const receipt = stepReceiptOf(session, 'fotos', FILE, vi.fn(), vi.fn());
    expect(await receipt.sent).toBe(false);
    receipt.remove?.();
    expect(removeShot).not.toHaveBeenCalled();
  });
});
