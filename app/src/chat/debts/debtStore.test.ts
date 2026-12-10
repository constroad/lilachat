import { afterEach, describe, expect, it, vi } from 'vitest';
import { avisarTarjeta, type Debt } from '@lilachat/shared';
import { debtEntry, forgetDebts, keepDebt, reloadDebt, watchDebt } from './debtStore';
import type { DebtReply } from './debtsApi';

const debtOf = (cents: number): Debt => ({ id: 'd1', chatId: 'c1', person: 'Luis', direction: 'owe', currency: 'PEN', remind: false, movements: [{ id: 'l', kind: 'loan', cents, day: '2026-09-15', seq: 1 }] });
const fine = (cents: number): DebtReply => ({ ok: true, data: { debt: debtOf(cents) } });
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(forgetDebts);

describe('one load per debt', () => {
  it('the summary and every card share one request', async () => {
    const read = vi.fn(async () => fine(100));
    const heard = vi.fn();
    const stops = [1, 2, 3].map(() => watchDebt('d1', read, heard));
    await settle();

    expect(read).toHaveBeenCalledTimes(1);
    expect(debtEntry('d1').debt).toEqual(debtOf(100));
    expect(heard).toHaveBeenCalled();
    stops.forEach((stop) => stop());
  });

  it('keeps the last value for a recycled cell, and reads again when nobody was looking', async () => {
    const read = vi.fn(async () => fine(100));
    watchDebt('d1', read, () => undefined)();
    await settle();
    expect(debtEntry('d1').debt).toEqual(debtOf(100));
    const stop = watchDebt('d1', read, () => undefined);

    expect(read).toHaveBeenCalledTimes(2);
    stop();
  });

  it('reads again when the server says it changed, only while someone looks', async () => {
    const read = vi.fn(async () => fine(100));
    const stop = watchDebt('d1', read, () => undefined);
    await settle();
    avisarTarjeta({ tipo: 'deuda', id: 'd1' });
    await settle();
    expect(read).toHaveBeenCalledTimes(2);
    stop();
    avisarTarjeta({ tipo: 'deuda', id: 'd1' });

    expect(read).toHaveBeenCalledTimes(2);
  });
});

describe('a write against a read on its way', () => {
  it('the old answer never covers what was just written', async () => {
    let release: (reply: DebtReply) => void = () => undefined;
    const read = vi.fn(() => new Promise<DebtReply>((resolve) => { release = resolve; }));
    const stop = watchDebt('d1', read, () => undefined);
    keepDebt(debtOf(500));
    const answerOld = release;
    answerOld(fine(100));
    await settle();

    expect(debtEntry('d1').debt).toEqual(debtOf(500));
    // It asks once more: the read that lost may have brought another device's change.
    expect(read).toHaveBeenCalledTimes(2);
    stop();
  });
});

describe('what went wrong', () => {
  it('a 404 is a debt that is gone', async () => {
    const stop = watchDebt('d1', async () => ({ ok: false, status: 404 }), () => undefined);
    await settle();
    expect(debtEntry('d1')).toEqual({ debt: null, failed: false });
    stop();
  });

  it('without signal it keeps what it had and says it failed; a retry heals it', async () => {
    keepDebt(debtOf(100));
    const stop = watchDebt('d1', async () => ({ ok: false, message: 'Sin conexión.' }), () => undefined);
    await settle();
    expect(debtEntry('d1')).toEqual({ debt: debtOf(100), failed: true });

    await reloadDebt('d1', async () => fine(200));
    expect(debtEntry('d1')).toEqual({ debt: debtOf(200), failed: false });
    stop();
  });
});
