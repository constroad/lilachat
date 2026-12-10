import { describe, expect, it } from 'vitest';
import type { Debt, DebtMovement } from '@lilachat/shared';
import { addProofFiles, afterMovementLine, amountFontSize, amountText, canBeProof, checkNewDebt, createdMovement, dateOfDay, dayChoiceLabel, dayOfDate, quickAmounts, sheetTexts, startingCents, typedAmount } from './debtForm';

const loan: DebtMovement = { id: 'l1', kind: 'loan', cents: 600_000, day: '2026-09-15', seq: 1 };
const paid: DebtMovement = { id: 'p1', kind: 'payment', cents: 180_000, day: '2026-10-15', seq: 2 };
const debt: Debt = { id: 'd1', chatId: 'c1', person: 'Luis (hermano)', direction: 'owe', currency: 'PEN', plan: { monthlyCents: 60_000, dueDay: 15 }, remind: true, movements: [loan, paid] };
const file = (uri: string) => ({ uri, fileName: `${uri}.jpg`, mimeType: 'image/jpeg', sizeBytes: 10 });

describe('the amount being typed', () => {
  it('writes cents as the field shows them, whatever the currency', () => {
    expect([amountText(60_000), amountText(12_500_000_0)]).toEqual(['600.00', '1,250,000.00']);
  });

  it('keeps only digits and separators', () => {
    expect(typedAmount('S/ 1,200.50 soles')).toBe('1,200.50');
  });

  it('shrinks a long amount so it fits in a 360 dp phone', () => {
    expect(amountFontSize('600.00')).toBe(40);
    expect(amountFontSize('125,000.00')).toBeLessThan(40);
    expect(amountFontSize('100,000,000.00')).toBeGreaterThanOrEqual(22);
  });
});

describe('quick amounts', () => {
  it('offers the instalment and everything', () => {
    expect(quickAmounts(debt, '2026-12-10')).toEqual([
      { id: 'instalment', label: 'Cuota S/ 600.00', cents: 60_000 },
      { id: 'all', label: 'Todo S/ 4,200.00', cents: 420_000 },
    ]);
    expect(startingCents(debt, '2026-12-10')).toBe(60_000);
  });

  it('only offers everything without a plan, or when the last instalment is all that is left', () => {
    expect(quickAmounts({ ...debt, plan: undefined }, '2026-12-10').map((one) => one.id)).toEqual(['all']);
    expect(startingCents({ ...debt, plan: undefined }, '2026-12-10')).toBe(420_000);
    const nearlyPaid = { ...debt, movements: [loan, { ...paid, cents: 560_000 }] };
    expect(quickAmounts(nearlyPaid, '2026-12-10').map((one) => one.id)).toEqual(['all']);
  });
});

describe('afterMovementLine', () => {
  it('says what is left after the payment', () => {
    expect(afterMovementLine(debt, { kind: 'payment', cents: 60_000 })).toBe('Después de este pago te faltan S/ 3,600.00');
    expect(afterMovementLine({ ...debt, direction: 'owed' }, { kind: 'payment', cents: 420_000 })).toBe('Después de este pago le faltan S/ 0.00');
    expect(afterMovementLine(debt, { kind: 'loan', cents: 100_000 })).toBe('Después de este préstamo te faltan S/ 5,200.00');
  });

  it('says nothing for an amount that is missing or too big', () => {
    expect(afterMovementLine(debt, { kind: 'payment', cents: null })).toBeNull();
    expect(afterMovementLine(debt, { kind: 'payment', cents: 420_001 })).toBeNull();
  });
});

describe('days', () => {
  it('goes to a local date and back without moving a day', () => {
    for (const day of ['2026-01-01', '2026-12-31', '2028-02-29']) expect(dayOfDate(dateOfDay(day))).toBe(day);
  });

  it('says «Hoy» only for today', () => {
    expect(dayChoiceLabel('2026-12-10', '2026-12-10')).toBe('Hoy, 10 dic');
    expect(dayChoiceLabel('2026-11-15', '2026-12-10')).toBe('15 nov');
  });
});

describe('createdMovement', () => {
  const draft = { kind: 'payment' as const, cents: 60_000, day: '2026-12-10', note: 'Yape' };

  it('is the one the sheet did not know', () => {
    const fresh = { ...draft, id: 'new', seq: 9 };
    expect(createdMovement({ ...debt, movements: [loan, paid, fresh] }, new Set(['l1', 'p1']), draft)).toEqual(fresh);
  });

  it('does not take another device’s movement written meanwhile', () => {
    const other = { id: 'other', kind: 'payment' as const, cents: 1_000, day: '2026-12-10', seq: 8 };
    const fresh = { ...draft, id: 'new', seq: 9 };
    expect(createdMovement({ ...debt, movements: [loan, fresh, other] }, new Set(['l1']), draft)?.id).toBe('new');
  });

  it('is undefined when there is none', () => {
    expect(createdMovement(debt, new Set(['l1', 'p1']), draft)).toBeUndefined();
  });
});

describe('proofs', () => {
  it('adds without repeating and stops at the limit, counting the files of the chat', () => {
    expect(addProofFiles([file('a')], [file('a'), file('b')], 0).map((one) => one.uri)).toEqual(['a', 'b']);
    expect(addProofFiles([], [file('a'), file('b'), file('c')], 8)).toHaveLength(2);
  });

  it('a message can be a proof only when it is a file already in the chat', () => {
    const media = { url: 'https://x/a' };
    expect(canBeProof({ kind: 'image', media })).toBe(true);
    expect(canBeProof({ kind: 'file', media })).toBe(true);
    expect(canBeProof({ kind: 'text' })).toBe(false);
    expect(canBeProof({ kind: 'audio', media })).toBe(false);
    expect(canBeProof({ kind: 'image', media, deletedAt: '2026-12-10' })).toBe(false);
    expect(canBeProof({ kind: 'image', media: {} })).toBe(false);
  });
});

describe('sheetTexts', () => {
  it('speaks from my side', () => {
    expect(sheetTexts(debt, 'payment', false)).toEqual({ title: 'Registrar pago', subtitle: 'A Luis (hermano) · te faltan S/ 4,200.00', save: 'Guardar pago' });
    expect(sheetTexts({ ...debt, direction: 'owed' }, 'payment', false).subtitle).toBe('De Luis (hermano) · le faltan S/ 4,200.00');
    expect(sheetTexts(debt, 'loan', false)).toMatchObject({ title: 'Me prestó más', save: 'Guardar préstamo' });
    expect(sheetTexts({ ...debt, direction: 'owed' }, 'loan', false).title).toBe('Le presté más');
    expect(sheetTexts(debt, 'loan', true)).toMatchObject({ title: 'Corregir préstamo', save: 'Guardar cambios' });
    expect(sheetTexts(debt, 'payment', true).title).toBe('Corregir pago');
  });
});

describe('checkNewDebt', () => {
  const draft = { person: 'Luis', currency: 'PEN' as const, cents: 600_000, day: '2026-09-15', note: '', plan: { monthlyCents: 60_000, dueDay: 15 } };

  it('lets a complete one through, with or without a plan', () => {
    expect(checkNewDebt(draft)).toEqual({});
    expect(checkNewDebt({ ...draft, plan: null })).toEqual({});
  });

  it('puts each problem on its own field', () => {
    expect(checkNewDebt({ ...draft, person: '  ', cents: null, plan: { monthlyCents: null, dueDay: 15 } })).toEqual({ person: 'Escribe con quién es la deuda.', amount: 'Escribe cuánto.', plan: 'Escribe la cuota de cada mes.' });
    expect(checkNewDebt({ ...draft, plan: { monthlyCents: 1_000, dueDay: 32 } })).toEqual({ plan: 'Elige un día del 1 al 31.' });
    expect(checkNewDebt({ ...draft, day: '' })).toEqual({ day: 'Elige la fecha.' });
  });
});
