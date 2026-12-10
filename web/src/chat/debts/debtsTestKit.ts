import type { Debt } from '@lilachat/shared';

/** The debt of the designs: Luis lent S/ 6,000, two payments of S/ 600, an instalment of S/ 600 each 15th. */
export const debtOf = (extra: Partial<Debt> = {}): Debt => ({
  id: 'd1',
  chatId: 'n1',
  person: 'Luis (hermano)',
  direction: 'owe',
  currency: 'PEN',
  plan: { monthlyCents: 60_000, dueDay: 15 },
  remind: true,
  movements: [
    { id: 'm1', kind: 'loan', cents: 600_000, day: '2026-09-15', seq: 1, proofs: [{ seq: 2, kind: 'file', name: 'Transferencia.pdf', url: 'https://files.test/t.pdf' }] },
    { id: 'm2', kind: 'payment', cents: 60_000, day: '2026-10-15', seq: 3 },
    { id: 'm3', kind: 'payment', cents: 60_000, day: '2026-11-15', note: 'Yape', seq: 4, proofs: [{ seq: 5, kind: 'image', name: 'yape.jpg', url: 'https://files.test/y.jpg', thumbUrl: 'https://files.test/y-thumb.jpg' }] },
  ],
  ...extra,
});

export const settledDebt = (): Debt => debtOf({ movements: [...debtOf().movements, { id: 'm9', kind: 'payment', cents: 480_000, day: '2026-12-10', seq: 9 }] });

export const jsonResponse = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status });
