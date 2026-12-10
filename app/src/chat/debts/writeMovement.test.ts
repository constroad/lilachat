import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Debt, DebtMovement } from '@lilachat/shared';
import * as api from './debtsApi';
import { debtEntry, forgetDebts } from './debtStore';
import { writeMovement } from './writeMovement';

vi.mock('./debtsApi', () => ({ addMovement: vi.fn(), editMovement: vi.fn() }));
const add = vi.mocked(api.addMovement);
const edit = vi.mocked(api.editMovement);

const loan: DebtMovement = { id: 'l', kind: 'loan', cents: 600_000, day: '2026-09-15', seq: 1 };
const opened: Debt = { id: 'd1', chatId: 'c1', person: 'Luis', direction: 'owe', currency: 'PEN', remind: false, movements: [loan] };
const movement = { clientKey: 'k1', kind: 'payment' as const, cents: 60_000, day: '2026-12-10', note: '' };
const answered = (...more: DebtMovement[]) => ({ ok: true as const, data: { debt: { ...opened, movements: [loan, ...more] } } });

beforeEach(() => {
  add.mockReset();
  edit.mockReset();
});
afterEach(forgetDebts);

describe('writeMovement', () => {
  it('keeps the debt it answered and gives the card of the new movement', async () => {
    add.mockResolvedValue(answered({ id: 'p', kind: 'payment', cents: 60_000, day: '2026-12-10', seq: 9 }));

    await expect(writeMovement('jwt', opened, movement)).resolves.toMatchObject({ ok: true, cardSeq: 9 });
    expect(debtEntry('d1').debt?.movements).toHaveLength(2);
    expect(edit).not.toHaveBeenCalled();
  });

  it('a retry whose first try had arrived ends with what the sheet says now', async () => {
    add.mockResolvedValue(answered({ id: 'p', kind: 'payment', cents: 60_000, day: '2026-12-10', seq: 9 }));
    edit.mockResolvedValue(answered({ id: 'p', kind: 'payment', cents: 50_000, day: '2026-12-10', seq: 9 }));

    const reply = await writeMovement('jwt', opened, { ...movement, cents: 50_000 });

    expect(edit).toHaveBeenCalledWith('jwt', 'd1', 'p', { cents: 50_000, day: '2026-12-10', note: '' });
    expect(reply).toMatchObject({ ok: true, cardSeq: 9 });
  });

  it('a refusal or no signal changes nothing', async () => {
    add.mockResolvedValue({ ok: false, message: 'Sin conexión.' });

    await expect(writeMovement('jwt', opened, movement)).resolves.toEqual({ ok: false, message: 'Sin conexión.' });
    expect(debtEntry('d1').debt).toBeUndefined();
  });
});
