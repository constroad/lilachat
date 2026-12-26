import { describe, expect, it, vi } from 'vitest';
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: vi.fn() } }));
vi.mock('../agenda/agendaApi', () => ({ agendaGet: vi.fn() }));
import { nextPendingKeys } from './pendingInChats';

describe('nextPendingKeys', () => {
  const previous = { chatA: ['k1'] };

  it('takes the pending map of a good read', () => {
    const read = { ok: true, data: { pending: { chatB: ['k2'] } } };
    expect(nextPendingKeys(read, previous)).toEqual({ chatB: ['k2'] });
  });

  it('keeps the previous keys when an ok read has no pending', () => {
    expect(nextPendingKeys({ ok: true, data: {} }, previous)).toBe(previous);
    expect(nextPendingKeys({ ok: true }, previous)).toBe(previous);
  });

  it('keeps the previous keys on a failed read or a wrong shape', () => {
    expect(nextPendingKeys({ ok: false }, previous)).toBe(previous);
    expect(nextPendingKeys({ ok: true, data: { pending: ['x'] } }, previous)).toBe(previous);
  });
});
