import { describe, expect, it } from 'vitest';
import { billingOf, billingSummary, dueStatus, expensesTotal, moneyOf } from './serviceBilling.js';
import { detailTabs, expenseLine, longDayOf, serviceDetailOf } from './serviceDetail.js';

/** A service's collection (design f-05), as agentes answers it inside `client.service.requested` (shape closed with Portal e7d3ffd7). */
const raw = {
  total: 48380,
  is_credit: true,
  due_at: '2026-11-15',
  collected: 30000,
  pending: 18380,
  detraction_rate: 0.04,
  items: [
    { name: 'Mezcla asfáltica en caliente 200 m³', total: 38000, invoiced: true },
    { name: 'Transporte a obra', total: 6000, invoiced: false },
    { total: 1 },
  ],
  payments: [
    { date: '2026-10-20', amount: 30000, method: 'Transferencia', reference: 'OP-7781', voucher_url: 'https://lila.constroad.com/files/v1.jpg' },
    { date: 'ayer', amount: 5 },
    { date: '2026-10-21', amount: -3 },
  ],
};

/** 30/10/2026 at 23:30 in Lima is already the 31st in UTC. */
const LATE_IN_LIMA = new Date('2026-10-31T04:30:00.000Z');

describe('billingOf', () => {
  it('keeps what validates: positive amounts, a calendar day, https vouchers, named items', () => {
    expect(billingOf(raw)).toEqual({
      total: 48380,
      isCredit: true,
      dueAt: '2026-11-15',
      collected: 30000,
      pending: 18380,
      detractionRate: 0.04,
      items: [
        { name: 'Mezcla asfáltica en caliente 200 m³', total: 38000, invoiced: true },
        { name: 'Transporte a obra', total: 6000, invoiced: false },
      ],
      payments: [{ date: '2026-10-20', amount: 30000, method: 'Transferencia', reference: 'OP-7781', voucherUrl: 'https://lila.constroad.com/files/v1.jpg' }],
    });
  });

  it('CHANCAY: billing with no payment yet is still a billing; a due day only counts on credit', () => {
    expect(billingOf({ total: 142416.02, is_credit: false, due_at: '2026-11-15', collected: 0, pending: 142416.02, items: [], payments: [] })).toEqual({ total: 142416.02, isCredit: false, collected: 0, pending: 142416.02, items: [], payments: [] });
  });

  it('is null when it is not an object', () => {
    expect(billingOf(null)).toBeNull();
    expect(billingOf([])).toBeNull();
    expect(billingOf('x')).toBeNull();
  });
});

describe('billingSummary', () => {
  it('uses Portal’s pending; progress is collected over total', () => {
    expect(billingSummary(billingOf(raw)!)).toEqual({ pending: 18380, progress: 62, detraction: 1935.2, detractionPercent: 4, paidOff: false });
  });

  it('derives pending when it does not come; a rate in percent is the same rate', () => {
    expect(billingSummary(billingOf({ total: 1000, collected: 250, detraction_rate: 4 })!)).toEqual({ pending: 750, progress: 25, detraction: 40, detractionPercent: 4, paidOff: false });
  });

  it('paid off when nothing is pending; no total means nothing to derive', () => {
    expect(billingSummary(billingOf({ total: 500, collected: 500 })!)).toMatchObject({ pending: 0, progress: 100, paidOff: true });
    expect(billingSummary(billingOf({ total: 0, collected: 0 })!)).toEqual({ pending: 0, progress: 0, paidOff: true });
    expect(billingSummary(billingOf({ collected: 10 })!)).toEqual({ paidOff: false });
  });
});

describe('dueStatus', () => {
  it('counts calendar days in Lima, not UTC', () => {
    expect(dueStatus('2026-11-15', LATE_IN_LIMA)).toEqual({ label: 'en 16 días', tone: 'warn' });
    expect(dueStatus('2026-10-31', LATE_IN_LIMA)).toEqual({ label: 'vence mañana', tone: 'warn' });
    expect(dueStatus('2026-10-30', LATE_IN_LIMA)).toEqual({ label: 'vence hoy', tone: 'error' });
  });

  it('overdue reads how long ago', () => {
    expect(dueStatus('2026-10-29', LATE_IN_LIMA)).toEqual({ label: 'venció ayer', tone: 'error' });
    expect(dueStatus('2026-10-20', LATE_IN_LIMA)).toEqual({ label: 'venció hace 10 días', tone: 'error' });
  });
});

describe('moneyOf', () => {
  it('soles with two decimals', () => {
    expect(moneyOf(48380)).toBe('S/ 48,380.00');
    expect(moneyOf(1935.2)).toBe('S/ 1,935.20');
  });
});

describe('the detail carries it', () => {
  const detail = { service: { id: 's', name: 'CHANCAY' }, orders: [], dispatches: [], reports: [], quotes: [] };

  it('José 05/11: billing still parses, but it is never a tab of the service: it opens from «Cuenta»', () => {
    expect(detailTabs(serviceDetailOf({ ...detail, billing: raw })!).map((tab) => `${tab.label} ${tab.count}`)).toEqual(['Pedidos 0', 'Informes 0']);
    expect(serviceDetailOf({ ...detail, billing: raw })!.billing?.total).toBe(raw.total);
    expect(serviceDetailOf({ ...detail, billing: 'roto' })!.billing).toBeUndefined();
  });

  it('a due day reads with its year', () => {
    expect(longDayOf('2026-11-15')).toBe('15 nov 2026');
    expect(longDayOf('pronto')).toBe('pronto');
  });
});

/** José 18/12: a service lists its expenses beside its payments. Portal sends them in `billing.expenses` (a contract still to close with agentes). */
describe('the service\'s expenses', () => {
  const withExpenses = {
    ...raw,
    expenses: [
      { date: '2026-12-18', amount: 45, description: 'Peaje', status: 'pagado', by: 'Rosa Díaz' },
      { date: '2026-12-09', amount: 495.5, description: 'Petróleo de la camioneta', status: 'por_pagar', by: 'Mario Quispe', voucher_url: 'https://lila.constroad.com/files/g1.jpg' },
      { date: 'ayer', amount: 5, description: 'No cuenta' },
      { date: '2026-12-10', amount: 0, description: 'Sin monto' },
      { date: '2026-12-11', amount: 10 },
    ],
  };

  it('keeps the valid ones: a day, an amount and what it was', () => {
    expect(billingOf(withExpenses)!.expenses).toEqual([
      { date: '2026-12-18', amount: 45, description: 'Peaje', reimbursable: false, by: 'Rosa Díaz' },
      { date: '2026-12-09', amount: 495.5, description: 'Petróleo de la camioneta', reimbursable: true, by: 'Mario Quispe', voucherUrl: 'https://lila.constroad.com/files/g1.jpg' },
    ]);
  });

  it('«por pagar» or a reimbursable mark means to be returned to the person', () => {
    const one = (extra: object) => billingOf({ ...raw, expenses: [{ date: '2026-12-18', amount: 10, description: 'x', ...extra }] })!.expenses![0]!.reimbursable;
    expect(one({ status: 'por_pagar' })).toBe(true);
    expect(one({ reimbursable: true })).toBe(true);
    expect(one({ status: 'pagado' })).toBe(false);
    expect(one({})).toBe(false);
  });

  it('a billing that does not say its expenses has none to show; one that says «none» shows an empty list', () => {
    expect(billingOf(raw)!.expenses).toBeUndefined();
    expect(billingOf({ ...raw, expenses: [] })!.expenses).toEqual([]);
    expect(billingOf({ ...raw, expenses: 'x' })!.expenses).toBeUndefined();
  });

  it('adds them up, and a billing without expenses adds none', () => {
    expect(expensesTotal(billingOf(withExpenses)!)).toBe(540.5);
    expect(expensesTotal(billingOf(raw)!)).toBe(0);
  });

  it('the line says the day, who paid it and who registered it', () => {
    const now = new Date('2026-12-18T17:00:00Z');
    const [paid, returned] = billingOf(withExpenses)!.expenses!;
    expect(expenseLine(paid!, now)).toBe('18 dic · Pagado por la empresa · Registró Rosa Díaz');
    expect(expenseLine(returned!, now)).toBe('9 dic · Registró Mario Quispe');
    expect(expenseLine({ ...paid!, date: '2025-12-18', by: undefined }, now)).toBe('18 dic 2025 · Pagado por la empresa');
  });
});
