import { describe, expect, it } from 'vitest';
import type { Debt, DebtMovement } from '@lilachat/shared';
import { countLabel, debtFigures, debtProofFile, dueLine, firstDueOf, movementOfCard, openDebtsFirstDue, planLine, reminderLine, settledDebtsOf } from './debtLabels';

const TODAY = '2026-12-10';
const loan = (cents: number, day = '2026-09-15'): DebtMovement => ({ id: 'l1', kind: 'loan', cents, day, seq: 1 });
const payment = (cents: number, day: string, seq: number): DebtMovement => ({ id: `p${seq}`, kind: 'payment', cents, day, seq });
const debtOf = (over: Partial<Debt>): Debt => ({ id: 'd1', chatId: 'c1', person: 'Luis', direction: 'owe', currency: 'PEN', remind: true, movements: [loan(600_000)], ...over });

describe('dueLine', () => {
  it('names the next payment, and says it when the day already passed', () => {
    expect(dueLine({ day: '2026-12-15', cents: 60_000, overdue: false }, 'PEN', TODAY)).toBe('Próximo: 15 dic · S/ 600.00');
    expect(dueLine({ day: '2026-12-05', cents: 60_000, overdue: true }, 'PEN', TODAY)).toBe('Venció el 5 dic · S/ 600.00');
    expect(dueLine({ day: '2027-01-15', cents: 60_000, overdue: false }, 'USD', TODAY)).toBe('Próximo: 15 ene 2027 · US$ 600.00');
  });
});

describe('debtFigures', () => {
  it('speaks from my side of the debt', () => {
    expect(debtFigures('owe')).toEqual({ lent: 'Me prestó', paid: 'Pagué', left: 'Me falta' });
    expect(debtFigures('owed')).toEqual({ lent: 'Le presté', paid: 'Me pagó', left: 'Falta' });
  });
});

describe('lists of debts', () => {
  const late = debtOf({ id: 'late', plan: { monthlyCents: 10_000, dueDay: 5 }, movements: [loan(100_000, '2026-11-01')] });
  const soon = debtOf({ id: 'soon', plan: { monthlyCents: 10_000, dueDay: 20 }, movements: [loan(100_000, '2026-12-01')] });
  const free = debtOf({ id: 'free' });
  const paid = debtOf({ id: 'paid', movements: [loan(5_000), payment(5_000, '2026-10-15', 2)] });
  const theirs = debtOf({ id: 'theirs', direction: 'owed' });

  it('puts the oldest due day first and the ones without a plan last', () => {
    const rows = openDebtsFirstDue([free, soon, paid, late, theirs], 'owe', TODAY);
    expect(rows.map((row) => row.debt.id)).toEqual(['late', 'soon', 'free']);
    expect(rows[0]?.summary.nextDue?.overdue).toBe(true);
  });

  it('keeps the settled ones of that side apart', () => {
    expect(settledDebtsOf([free, paid, theirs], 'owe', TODAY).map((row) => row.debt.id)).toEqual(['paid']);
    expect(settledDebtsOf([free, paid, theirs], 'owed', TODAY)).toEqual([]);
  });

  it('counts in singular and plural', () => {
    expect([countLabel(1), countLabel(2)]).toEqual(['1 deuda', '2 deudas']);
  });
});

describe('movementOfCard', () => {
  const debt = debtOf({ movements: [loan(600_000), payment(60_000, '2026-10-15', 7)] });

  it('finds the movement of that message with what was left after it', () => {
    expect(movementOfCard(debt, 7)).toMatchObject({ kind: 'payment', leftAfterCents: 540_000 });
  });

  it('is null when the movement was deleted', () => {
    expect(movementOfCard(debt, 99)).toBeNull();
  });
});

describe('reminder and plan lines', () => {
  it('says the day it rings, or that it does not', () => {
    expect(reminderLine({ plan: { monthlyCents: 1, dueDay: 15 }, remind: true })).toBe('Recordatorio: cada día 15, 9:00 a. m.');
    expect(reminderLine({ plan: { monthlyCents: 1, dueDay: 15 }, remind: false })).toBe('Recordatorio apagado');
    expect(reminderLine({ remind: true })).toBe('Recordatorio apagado');
  });

  it('says when it ends at that pace, and nothing while the numbers are missing', () => {
    expect(planLine({ direction: 'owe', loan: { cents: 600_000, day: '2026-09-15' }, plan: { monthlyCents: 60_000, dueDay: 15 }, today: TODAY })).toBe('Terminas en jul 2027');
    expect(planLine({ direction: 'owed', loan: { cents: 600_000, day: '2026-09-15' }, plan: { monthlyCents: 60_000, dueDay: 15 }, today: TODAY })).toBe('Termina en jul 2027');
    expect(firstDueOf({ monthlyCents: null, dueDay: 5 }, '2026-12-03')).toBe('2027-01-05');
    expect(firstDueOf({ monthlyCents: null, dueDay: 5, firstMonth: '2027-03' }, '2026-12-03')).toBe('2027-03-05');
    expect(firstDueOf({ monthlyCents: null, dueDay: null }, '2026-12-03')).toBe('');
    expect(planLine({ direction: 'owe', loan: { cents: null, day: '2026-09-15' }, plan: { monthlyCents: 60_000, dueDay: 15 }, today: TODAY })).toBeNull();
    expect(planLine({ direction: 'owe', loan: { cents: 600_000, day: '2026-09-15' }, plan: { monthlyCents: 60_000, dueDay: 40 }, today: TODAY })).toBeNull();
  });
});

describe('debtProofFile', () => {
  it('tells the viewer what it is even when the address has no extension', () => {
    expect(debtProofFile({ seq: 3, kind: 'image', name: 'yape.jpg', url: 'https://x/a' }, '10 dic')).toMatchObject({ url: 'https://x/a', name: 'yape.jpg', mime: 'image/jpeg', when: '10 dic' });
    expect(debtProofFile({ seq: 3, kind: 'video', name: 'v', url: 'https://x/a', thumbUrl: 'https://x/t' }, '10 dic')).toMatchObject({ mime: 'video/mp4', thumbUrl: 'https://x/t' });
    expect(debtProofFile({ seq: 3, kind: 'file', name: 'Transferencia.PDF', url: 'https://x/a' }, '10 dic').mime).toBe('application/pdf');
    expect(debtProofFile({ seq: 3, kind: 'file', name: 'cuenta.xlsx', url: 'https://x/a' }, '10 dic').mime).toBeUndefined();
  });
});
