import type { Debt, DebtCurrency, DebtDirection, DebtMovementKind, DebtPlan } from '@lilachat/shared';
import { jsonCall, type JsonResult } from '../../api/jsonCall';

/** Personal debts (spec DEUDAS-PERSONALES §3). Every write answers the whole debt; a refusal brings its `message`. */
const DEBTS_URL = `${process.env.EXPO_PUBLIC_API_URL ?? 'https://lilachat.constroad.com'}/api/debts`;

export type DebtReply = JsonResult<{ debt: Debt }>;
export type MovementValues = { cents: number; day: string; note: string };
/** `clientKey`: the same one on a retry, so nothing is written twice. */
export type NewMovement = MovementValues & { clientKey: string; kind: DebtMovementKind; proofSeqs?: readonly number[] };
export type NewDebt = MovementValues & { clientKey: string; person: string; direction: DebtDirection; currency: DebtCurrency; plan?: DebtPlan; remind: boolean };

const send = (route: string, jwt: string, method: 'POST' | 'PATCH' | 'DELETE', body?: object): Promise<DebtReply> =>
  jsonCall<{ debt: Debt }>(`${DEBTS_URL}${route}`, jwt, { method, ...(body ? { body: JSON.stringify(body) } : {}) });

export const listDebts = (jwt: string) => jsonCall<{ debts: Debt[] }>(DEBTS_URL, jwt);
export const readDebt = (jwt: string, id: string): Promise<DebtReply> => jsonCall<{ debt: Debt }>(`${DEBTS_URL}/${id}`, jwt);
export const createDebt = (jwt: string, debt: NewDebt) => send('', jwt, 'POST', debt);
export const updateDebt = (jwt: string, id: string, change: { plan?: DebtPlan | null; remind?: boolean }) => send(`/${id}`, jwt, 'PATCH', change);
export const addMovement = (jwt: string, id: string, movement: NewMovement) => send(`/${id}/movements`, jwt, 'POST', movement);
export const editMovement = (jwt: string, id: string, movementId: string, values: MovementValues) => send(`/${id}/movements/${movementId}`, jwt, 'PATCH', values);
export const removeMovement = (jwt: string, id: string, movementId: string) => send(`/${id}/movements/${movementId}`, jwt, 'DELETE');
