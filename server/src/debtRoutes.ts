import { Router, type Response } from 'express';
import { Types } from 'mongoose';
import { MAX_DEBT_PROOFS, type DebtPlan } from '@lilachat/shared';
import { asyncRoute, requireSession } from './requireSession.js';
import { addMovement, createDebt, editMovement, listDebts, readDebt, removeMovement, updateDebt, type DebtResult } from './debtService.js';

/**
 * Personal debts (José 10/12), under `/api/debts`. Amounts go in whole cents
 * and days as «YYYY-MM-DD». Every answer brings the whole debt, so the screen
 * never adds up on its own.
 * - `GET /`: mine, without files. `GET /:id`: one, with each movement's proofs.
 * - `POST /` `{clientKey, person, direction, currency, cents, day, note?, plan?, remind}`.
 * - `PATCH /:id` `{person?, plan? (null removes it), remind?}`. A plan is
 *   `{monthlyCents, dueDay, firstMonth?}` (`debts.ts`).
 * - `POST /:id/movements` `{clientKey, kind, cents, day, note?, proofSeqs?}`;
 *   `PATCH` and `DELETE /:id/movements/:movementId`.
 */
const userOf = (req: { session?: { userId: Types.ObjectId | string } }) => new Types.ObjectId(String(req.session!.userId));
const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const numberOf = (value: unknown): number => (typeof value === 'number' ? value : NaN);
const MAX_KEY = 80;

const planOf = (value: unknown): DebtPlan | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const plan = value as Record<string, unknown>;
  return { monthlyCents: numberOf(plan.monthlyCents), dueDay: numberOf(plan.dueDay), ...(plan.firstMonth === undefined ? {} : { firstMonth: textOf(plan.firstMonth) }) };
};

function answer(res: Response, result: DebtResult, created = false): Response {
  return result.ok ? res.status(created ? 201 : 200).json({ debt: result.debt }) : res.status(result.status).json({ message: result.message });
}

export function buildDebtRouter(): Router {
  const router = Router();
  router.use(requireSession);

  router.get('/', asyncRoute(async (req, res) => res.json({ debts: await listDebts(userOf(req)) })));
  router.get('/:id', asyncRoute(async (req, res) => answer(res, await readDebt(userOf(req), String(req.params.id)))));

  router.post('/', asyncRoute(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const clientKey = textOf(body.clientKey).slice(0, MAX_KEY);
    if (!clientKey) return res.status(400).json({ message: 'Falta la clave del pedido.' });
    const result = await createDebt(userOf(req), {
      clientKey,
      person: textOf(body.person),
      direction: body.direction === 'owed' ? 'owed' : 'owe',
      currency: body.currency === 'USD' ? 'USD' : 'PEN',
      cents: numberOf(body.cents),
      day: textOf(body.day),
      note: textOf(body.note),
      plan: planOf(body.plan),
      remind: body.remind === true,
    });
    return answer(res, result, true);
  }));

  router.patch('/:id', asyncRoute(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    return answer(res, await updateDebt(userOf(req), String(req.params.id), {
      ...(typeof body.person === 'string' ? { person: body.person } : {}),
      ...('plan' in body ? { plan: planOf(body.plan) ?? null } : {}),
      ...(typeof body.remind === 'boolean' ? { remind: body.remind } : {}),
    }));
  }));

  router.post('/:id/movements', asyncRoute(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const clientKey = textOf(body.clientKey).slice(0, MAX_KEY);
    if (!clientKey) return res.status(400).json({ message: 'Falta la clave del pedido.' });
    const proofSeqs = (Array.isArray(body.proofSeqs) ? body.proofSeqs : []).filter((seq): seq is number => Number.isInteger(seq) && seq > 0).slice(0, MAX_DEBT_PROOFS);
    return answer(res, await addMovement(userOf(req), String(req.params.id), { clientKey, kind: body.kind === 'loan' ? 'loan' : 'payment', cents: numberOf(body.cents), day: textOf(body.day), note: textOf(body.note), proofSeqs }), true);
  }));

  router.patch('/:id/movements/:movementId', asyncRoute(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    return answer(res, await editMovement(userOf(req), String(req.params.id), String(req.params.movementId), { cents: numberOf(body.cents), day: textOf(body.day), note: textOf(body.note) }));
  }));

  router.delete('/:id/movements/:movementId', asyncRoute(async (req, res) => answer(res, await removeMovement(userOf(req), String(req.params.id), String(req.params.movementId)))));

  return router;
}
