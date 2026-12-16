import { describe, expect, it } from 'vitest';
import { checkDebtMovement, checkDebtPlan, checkDebtRemoval, debtAfterLine, debtChatName, debtDayChoice, debtDayLabel, debtDueLine, debtFirstDue, debtFormSubtitle, debtLongDay, debtPersonName, debtPlanLine, debtMoney, debtMovementText, debtReminderHint, debtReminderTitle, debtRingAt, debtStatement, debtSummary, debtTimeline, debtTotals, isDebtDay, parseDebtMoney, type Debt, type DebtMovement } from './debts.js';

const TODAY = '2026-12-10';
const loan = (cents: number, day = '2026-09-15', id = 'l1'): DebtMovement => ({ id, kind: 'loan', cents, day });
const payment = (cents: number, day: string, id = day): DebtMovement => ({ id, kind: 'payment', cents, day });
const luis = (over: Partial<Debt> = {}): Debt => ({
  id: 'd1', chatId: 'c1', person: 'Luis', direction: 'owe', currency: 'PEN', remind: true,
  plan: { monthlyCents: 600_00, dueDay: 15 },
  movements: [loan(6000_00), payment(600_00, '2026-10-15'), payment(600_00, '2026-11-15'), payment(600_00, '2026-12-10')],
  ...over,
});

describe('debtMoney and parseDebtMoney', () => {
  it('writes soles and dollars with thousands and two decimals', () => {
    expect(debtMoney(4200_00)).toBe('S/ 4,200.00');
    expect(debtMoney(1234567_05, 'USD')).toBe('US$ 1,234,567.05');
    expect(debtMoney(9)).toBe('S/ 0.09');
  });

  it.each([['600', 600_00], ['1,200', 1200_00], ['1.200', 1200_00], ['1200.5', 1200_50], ['1.200,50', 1200_50], ['1,200.50', 1200_50], ['S/ 600', 600_00], ['US$ 20', 20_00], ['0.5', 50]])('reads «%s»', (text, cents) => {
    expect(parseDebtMoney(text)).toBe(cents);
  });

  it.each(['', '0', '-5', 'abc', '1.2345', '99999999999999', '.', '12a'])('refuses «%s»', (text) => {
    expect(parseDebtMoney(text)).toBeNull();
  });
});

describe('isDebtDay', () => {
  it('only real days', () => {
    expect(isDebtDay('2028-02-29')).toBe(true);
    expect(isDebtDay('2026-02-29')).toBe(false);
    expect(isDebtDay('2026-13-01')).toBe(false);
    expect(isDebtDay('15/09/2026')).toBe(false);
    expect(isDebtDay(undefined)).toBe(false);
  });
});

describe('debtSummary', () => {
  it('says what is left, the next instalment and when it ends', () => {
    expect(debtSummary(luis(), TODAY)).toEqual({
      lentCents: 6000_00, paidCents: 1800_00, leftCents: 4200_00, percent: 30, settled: false,
      nextDue: { day: '2027-01-15', cents: 600_00, overdue: false }, endsOn: '2027-07-15',
    });
  });

  it('a half payment leaves the other half of that instalment', () => {
    const debt = luis({ movements: [loan(6000_00), payment(900_00, '2026-10-15')] });
    expect(debtSummary(debt, '2026-11-01').nextDue).toEqual({ day: '2026-11-15', cents: 300_00, overdue: false });
  });

  it('an instalment not paid is overdue from the next day on', () => {
    const debt = luis({ movements: [loan(6000_00)] });
    expect(debtSummary(debt, '2026-10-15').nextDue?.overdue).toBe(false);
    expect(debtSummary(debt, '2026-10-16').nextDue).toEqual({ day: '2026-10-15', cents: 600_00, overdue: true });
  });

  it('the last instalment is only what is left', () => {
    const debt = luis({ movements: [loan(1000_00), payment(600_00, '2026-10-15')] });
    expect(debtSummary(debt, TODAY).nextDue?.cents).toBe(400_00);
  });

  it('a due day 31 falls on the last day of short months', () => {
    const debt = luis({ plan: { monthlyCents: 100_00, dueDay: 31 }, movements: [loan(500_00, '2027-01-31')] });
    expect(debtSummary(debt, '2027-02-01').nextDue?.day).toBe('2027-02-28');
  });

  it('the first instalment is the month after the loan, never days after it (José 11/12: lent 3 Dec, overdue 5 Dec)', () => {
    const debt = luis({ plan: { monthlyCents: 3500_00, dueDay: 5 }, movements: [loan(21452_00, '2026-12-03')] });
    expect(debtSummary(debt, '2026-12-11')).toMatchObject({ nextDue: { day: '2027-01-05', cents: 3500_00, overdue: false }, endsOn: '2027-07-05' });
  });

  it('starts in the month that was chosen, and the rest follow it', () => {
    const plan = { monthlyCents: 600_00, dueDay: 15, firstMonth: '2027-03' };
    const debt = luis({ plan, movements: [loan(1800_00, '2026-12-01'), payment(600_00, TODAY)] });
    expect(debtSummary(debt, TODAY)).toMatchObject({ nextDue: { day: '2027-04-15' }, endsOn: '2027-05-15' });
    expect(debtFirstDue({ dueDay: 15, firstMonth: '2026-12' }, '2026-12-01')).toBe('2026-12-15');
    expect(debtFirstDue({ dueDay: 31, firstMonth: '2027-02' }, '2026-12-01')).toBe('2027-02-28');
  });

  it('a chosen month left behind by a corrected loan does not count', () => {
    expect(debtFirstDue({ dueDay: 5, firstMonth: '2026-12' }, '2026-12-20')).toBe('2027-01-05');
  });

  it('paid in full: no next instalment; one cent left is never 100 %', () => {
    const paid = debtSummary(luis({ movements: [loan(100_00), payment(100_00, '2026-10-01')] }), TODAY);
    expect(paid).toEqual({ lentCents: 100_00, paidCents: 100_00, leftCents: 0, percent: 100, settled: true });
    expect(debtSummary(luis({ movements: [loan(100_00), payment(99_99, '2026-10-01')] }), TODAY).percent).toBe(99);
  });

  it('without a plan there is no next instalment, and an empty debt is not settled', () => {
    expect(debtSummary(luis({ plan: undefined }), TODAY).nextDue).toBeUndefined();
    expect(debtSummary(luis({ movements: [] }), TODAY).settled).toBe(false);
  });
});

describe('debtTimeline', () => {
  it('goes newest first with what was left after each one', () => {
    expect(debtTimeline(luis().movements).map((row) => [row.day, row.leftAfterCents])).toEqual([
      ['2026-12-10', 4200_00], ['2026-11-15', 4800_00], ['2026-10-15', 5400_00], ['2026-09-15', 6000_00],
    ]);
  });

  it('a payment written before its loan of the same day still comes after it', () => {
    const rows = debtTimeline([payment(10_00, '2026-09-15', 'p'), loan(50_00)]);
    expect(rows.map((row) => [row.id, row.leftAfterCents])).toEqual([['p', 40_00], ['l1', 50_00]]);
  });

  it('a second loan of the same day says what was owed when it was written, not before the payment', () => {
    const rows = debtTimeline([loan(6000_00), payment(650_00, '2026-09-15', 'p'), loan(50, '2026-09-15', 'l2')]);
    expect(rows.map((row) => [row.id, row.leftAfterCents])).toEqual([['l2', 5350_50], ['p', 5350_00], ['l1', 6000_00]]);
  });

  it('a payment that does not fit yet waits for the loan of its day, and the ones that fit do not', () => {
    const rows = debtTimeline([loan(100_00), payment(40_00, '2026-09-15', 'fits'), payment(90_00, '2026-09-15', 'waits'), loan(50_00, '2026-09-15', 'l2')]);
    expect(rows.map((row) => [row.id, row.leftAfterCents])).toEqual([['waits', 20_00], ['l2', 110_00], ['fits', 60_00], ['l1', 100_00]]);
  });
});

describe('checks', () => {
  const movements = [loan(1000_00), payment(400_00, '2026-10-15', 'p1')];
  const check = (next: Partial<DebtMovement>, replacingId?: string) => checkDebtMovement({ movements, currency: 'PEN', next: { kind: 'payment', cents: 100_00, day: TODAY, ...next }, replacingId });

  it('accepts up to what is left and says how much that is', () => {
    expect(check({ cents: 600_00 })).toEqual({ ok: true });
    expect(check({ cents: 600_01 })).toEqual({ ok: false, message: 'Es más de lo que falta: S/ 600.00.' });
  });

  it('correcting a payment does not count it twice', () => {
    expect(check({ cents: 1000_00 }, 'p1')).toEqual({ ok: true });
  });

  it('a loan cannot be corrected below what was paid', () => {
    expect(check({ kind: 'loan', cents: 300_00 }, 'l1')).toEqual({ ok: false, message: 'Los pagos ya suman más que ese préstamo.' });
  });

  it('refuses no amount, a bad day and a long note', () => {
    expect(check({ cents: 0 }).ok).toBe(false);
    expect(check({ cents: 1.5 }).ok).toBe(false);
    expect(check({ day: '2026-02-31' }).ok).toBe(false);
    expect(check({ note: 'x'.repeat(281) }).ok).toBe(false);
  });

  it('removes a payment but not the only loan', () => {
    expect(checkDebtRemoval(movements, 'p1')).toEqual({ ok: true });
    expect(checkDebtRemoval(movements, 'l1').ok).toBe(false);
    expect(checkDebtRemoval([loan(100_00), loan(500_00, '2026-10-01', 'l2'), payment(300_00, TODAY)], 'l2').ok).toBe(false);
  });

  it('checks the plan', () => {
    expect(checkDebtPlan({ monthlyCents: 600_00, dueDay: 31 })).toEqual({ ok: true });
    expect(checkDebtPlan({ monthlyCents: 0, dueDay: 15 }).ok).toBe(false);
    expect(checkDebtPlan({ monthlyCents: 600_00, dueDay: 32 }).ok).toBe(false);
    expect(checkDebtPlan({ monthlyCents: 600_00, dueDay: 5, firstMonth: '2027-01' }).ok).toBe(true);
    expect(checkDebtPlan({ monthlyCents: 600_00, dueDay: 5, firstMonth: '2027-13' })).toEqual({ ok: false, message: 'Elige la fecha de la primera cuota.' });
  });
});

describe('debtRingAt', () => {
  const now = new Date('2026-12-10T20:00:00Z');
  it('rings at 9:00 in Lima on the next instalment', () => {
    expect(debtRingAt(luis(), now, TODAY)?.toISOString()).toBe('2027-01-15T14:00:00.000Z');
  });

  it('with an overdue instalment it rings on the next due day, not in the past', () => {
    expect(debtRingAt(luis({ movements: [loan(6000_00)] }), now, TODAY)?.toISOString()).toBe('2026-12-15T14:00:00.000Z');
  });

  it('keeps day 31 after a short month', () => {
    const debt = luis({ plan: { monthlyCents: 100_00, dueDay: 31 }, movements: [loan(500_00, '2027-01-31')] });
    expect(debtRingAt(debt, new Date('2027-03-01T00:00:00Z'), '2027-02-28')?.toISOString()).toBe('2027-03-31T14:00:00.000Z');
  });

  it('is silent when off, without a plan or paid', () => {
    expect(debtRingAt(luis({ remind: false }), now, TODAY)).toBeNull();
    expect(debtRingAt(luis({ plan: undefined }), now, TODAY)).toBeNull();
    expect(debtRingAt(luis({ movements: [loan(100_00), payment(100_00, TODAY)] }), now, TODAY)).toBeNull();
  });
});

describe('texts', () => {
  it('speaks from my side in both directions', () => {
    expect(debtMovementText(luis(), { kind: 'loan', cents: 6000_00 })).toBe('Luis te prestó S/ 6,000.00');
    expect(debtMovementText(luis(), { kind: 'payment', cents: 600_00 })).toBe('Pagaste S/ 600.00');
    const owed = luis({ direction: 'owed' });
    expect(debtMovementText(owed, { kind: 'loan', cents: 50_00 })).toBe('Le prestaste a Luis S/ 50.00');
    expect(debtMovementText(owed, { kind: 'payment', cents: 50_00 })).toBe('Luis te pagó S/ 50.00');
    expect(debtChatName(luis())).toBe('Deuda con Luis');
    expect(debtChatName(owed)).toBe('Me debe Luis');
    expect(debtReminderTitle(luis(), 600_00)).toBe('Pagar S/ 600.00 a Luis');
    expect(debtReminderTitle(owed, 600_00)).toBe('Cobrar S/ 600.00 a Luis');
  });

  it('shows the year only when it is another one', () => {
    expect(debtDayLabel('2026-12-05', TODAY)).toBe('5 dic');
    expect(debtDayLabel('2027-01-15', TODAY)).toBe('15 ene 2027');
  });

  it('a form and the list say the day in words', () => {
    expect([debtLongDay('2026-12-05', TODAY), debtLongDay('2027-01-15', TODAY)]).toEqual(['5 de diciembre', '15 de enero de 2027']);
    expect([debtDayChoice(TODAY, TODAY), debtDayChoice('2026-11-15', TODAY), debtDayChoice('', TODAY)]).toEqual(['Hoy', '15 de noviembre', 'Elige la fecha']);
    expect(debtDueLine({ day: '2026-12-30', cents: 350_00, overdue: false }, 'PEN', TODAY)).toBe('Próximo pago: 30 de diciembre, S/ 350.00');
    expect(debtDueLine({ day: '2026-12-05', cents: 350_00, overdue: true }, 'PEN', TODAY)).toBe('Venció el 5 de diciembre');
  });

  it('a plan says how many instalments and when it ends, or what is missing', () => {
    const plan = { monthlyCents: 600_00, dueDay: 15 };
    const lent = [loan(6000_00)];
    expect(debtPlanLine(lent, plan, TODAY)).toBe('10 cuotas. Termina el 15 de julio de 2027.');
    expect(debtPlanLine([...lent, payment(600_00, TODAY)], plan, TODAY)).toBe('10 cuotas. Termina el 15 de julio de 2027.');
    expect(debtPlanLine(lent, { ...plan, monthlyCents: 6000_00 }, TODAY)).toBe('1 cuota. Termina el 15 de octubre.');
    expect(debtPlanLine([], { ...plan, monthlyCents: 0 }, TODAY)).toBe('Escribe el monto y la cuota para ver cuándo termina.');
    expect(debtPlanLine(lent, { ...plan, monthlyCents: 0 }, TODAY)).toBe('Escribe la cuota para ver cuándo termina.');
    expect(debtPlanLine([], plan, TODAY)).toBe('Escribe el monto para ver cuándo termina.');
    expect(debtPlanLine(lent, { ...plan, dueDay: 40 }, TODAY)).toBe('Elige el día de pago para ver cuándo termina.');
  });

  it('a movement being written says who it is with and what it will leave', () => {
    const owed = luis({ direction: 'owed' });
    expect(debtFormSubtitle(luis(), 'payment')).toBe('A Luis · me falta S/ 4,200.00');
    expect(debtFormSubtitle(luis(), 'loan')).toBe('De Luis · me falta S/ 4,200.00');
    expect(debtFormSubtitle(owed, 'payment')).toBe('De Luis · le falta S/ 4,200.00');
    expect(debtAfterLine(luis(), 'payment', 3600_00)).toBe('Después de este pago te faltarán S/ 3,600.00');
    expect(debtAfterLine(luis(), 'payment', 0)).toBe('Con este pago terminas la deuda');
    expect(debtAfterLine(owed, 'payment', 0)).toBe('Con este pago termina la deuda');
    expect(debtAfterLine(owed, 'loan', 5200_00)).toBe('Con esto le faltarán S/ 5,200.00');
    expect([debtReminderHint(15), debtReminderHint(null)]).toEqual(['Un aviso el día 15 de cada mes, 9:00 a. m.', 'Un aviso cada mes, 9:00 a. m.']);
  });

  it('the copied statement adds up', () => {
    expect(debtStatement(luis(), TODAY)).toBe(['Deuda con Luis', 'Préstamo: S/ 6,000.00', 'Pagado: S/ 1,800.00', 'Falta: S/ 4,200.00', '', '15 sep · Préstamo S/ 6,000.00 · queda S/ 6,000.00', '15 oct · Pago S/ 600.00 · queda S/ 5,400.00', '15 nov · Pago S/ 600.00 · queda S/ 4,800.00', '10 dic · Pago S/ 600.00 · queda S/ 4,200.00'].join('\n'));
  });

  it('totals never mix currencies nor count what is paid', () => {
    const carla = luis({ id: 'd2', movements: [loan(1000_00), payment(150_00, TODAY)] });
    const dollars = luis({ id: 'd3', currency: 'USD', movements: [loan(50_00)] });
    const paid = luis({ id: 'd4', movements: [loan(10_00), payment(10_00, TODAY)] });
    expect(debtTotals([luis(), carla, dollars, paid], 'owe', TODAY)).toEqual([{ currency: 'PEN', leftCents: 5050_00, count: 2 }, { currency: 'USD', leftCents: 50_00, count: 1 }]);
    expect(debtTotals([luis()], 'owed', TODAY)).toEqual([]);
  });
});

describe('debtPersonName', () => {
  it.each([['Deuda carin', 'carin'], ['deuda con  Luis (hermano)', 'Luis (hermano)'], ['Deudas de Ana', 'Ana'], ['  Luis ', 'Luis'], ['Deuda', 'Deuda'], ['Deudora SAC', 'Deudora SAC'], ['Deuda Deyvis', 'Deyvis'], ['Deuda con Deuda Carin', 'Carin'], ['Me debe Ana', 'Ana']])('«%s» is with «%s»', (typed, person) => {
    expect(debtPersonName(typed)).toBe(person);
  });
});
