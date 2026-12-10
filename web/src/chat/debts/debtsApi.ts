import type { Debt, DebtCurrency, DebtDirection, DebtMovementKind, DebtPlan } from '@lilachat/shared';
import { api, type ApiResult } from '../../api';

/**
 * Personal debts (José 10/12, `specs/DEUDAS-PERSONALES.spec.md` §3), under
 * `/api/debts`. Every answer brings the whole debt, so nothing is added up here.
 */
export type DebtAnswer = { debt: Debt };
export type NewDebt = { clientKey: string; person: string; direction: DebtDirection; currency: DebtCurrency; cents: number; day: string; note?: string; plan?: DebtPlan; remind: boolean };
export type NewMovement = { clientKey: string; kind: DebtMovementKind; cents: number; day: string; note?: string; proofSeqs?: readonly number[] };
export type MovementEdit = { cents: number; day: string; note: string };
/** `plan: null` takes the monthly plan away. */
export type DebtChange = { plan?: DebtPlan | null; remind?: boolean };

const debtPath = (id: string) => `/debts/${encodeURIComponent(id)}`;
const movementPath = (id: string, movementId: string) => `${debtPath(id)}/movements/${encodeURIComponent(movementId)}`;

export const fetchDebts = (jwt: string): Promise<ApiResult<{ debts: Debt[] }>> => api<{ debts: Debt[] }>('/debts', { jwt });

export const fetchDebt = (jwt: string, id: string): Promise<ApiResult<DebtAnswer>> => api<DebtAnswer>(debtPath(id), { jwt });

/** Asking twice with the same `clientKey` leaves one debt. */
export const createDebt = (jwt: string, debt: NewDebt): Promise<ApiResult<DebtAnswer>> => api<DebtAnswer>('/debts', { jwt, method: 'POST', body: debt });

export const updateDebt = (jwt: string, id: string, change: DebtChange): Promise<ApiResult<DebtAnswer>> => api<DebtAnswer>(debtPath(id), { jwt, method: 'PATCH', body: change });

/** Asking twice with the same `clientKey` leaves one movement. */
export const addMovement = (jwt: string, id: string, movement: NewMovement): Promise<ApiResult<DebtAnswer>> => api<DebtAnswer>(`${debtPath(id)}/movements`, { jwt, method: 'POST', body: movement });

export const editMovement = (jwt: string, id: string, movementId: string, edit: MovementEdit): Promise<ApiResult<DebtAnswer>> => api<DebtAnswer>(movementPath(id, movementId), { jwt, method: 'PATCH', body: edit });

export const deleteMovement = (jwt: string, id: string, movementId: string): Promise<ApiResult<DebtAnswer>> => api<DebtAnswer>(movementPath(id, movementId), { jwt, method: 'DELETE' });
