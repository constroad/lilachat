import { Types } from 'mongoose';
import { checkDebtMovement, checkDebtPlan, checkDebtRemoval, debtChatName, debtMovementText, debtPersonName, MAX_DEBT_PERSON, MAX_DEBT_PROOFS, normalizarNombreDeGrupo, type Debt, type DebtCurrency, type DebtDirection, type DebtMovementKind, type DebtPlan } from '@lilachat/shared';
import { ChatModel, MessageModel } from './chatModels.js';
import { DebtModel, type DebtMovementEntry, type DebtRecord } from './debtModel.js';
import { filesAmong } from './debtProofs.js';
import { syncDebtReminder } from './debtReminder.js';
import { debtRowOf, debtViewOf, movementsOf } from './debtView.js';
import { publicarEnElChat } from './publicarEnElChat.js';
import { avisarCambioDeTarjeta } from './avisoDeTarjeta.js';
import { avisarCambioDeChat, notifyEdited } from './reparto.js';

/** A debt is mine alone: someone else's is simply not there (404). */
export type DebtResult = { ok: true; debt: Debt } | { ok: false; status: 400 | 404 | 409; message: string };
type Refusal = Extract<DebtResult, { ok: false }>;

const GONE: Refusal = { ok: false, status: 404, message: 'Esa deuda ya no está.' };
const bad = (message: string): Refusal => ({ ok: false, status: 400, message });
/** Two phones of the same person writing at once: the second reads again and retries this many times. */
const WRITE_TRIES = 4;

export type MovementInput = { clientKey: string; kind: DebtMovementKind; cents: number; day: string; note?: string; proofSeqs?: number[] };
export type DebtInput = { clientKey: string; person: string; direction: DebtDirection; currency: DebtCurrency; cents: number; day: string; note?: string; plan?: DebtPlan; remind: boolean };

/** My debt, only while its chat is still mine: deleting the notes chat deletes the debt from every screen. */
async function mine(userId: Types.ObjectId, filter: Record<string, unknown>): Promise<DebtRecord | null> {
  const debt = await DebtModel.findOne({ ...filter, ownerId: userId, deletedAt: null }).lean<DebtRecord | null>();
  return debt && (await ChatModel.exists({ _id: debt.chatId, 'members.userId': userId })) ? debt : null;
}

const byId = (userId: Types.ObjectId, id: string) => (Types.ObjectId.isValid(id) ? mine(userId, { _id: id }) : Promise.resolve(null));

export async function listDebts(userId: Types.ObjectId): Promise<Debt[]> {
  const debts = await DebtModel.find({ ownerId: userId, deletedAt: null }).sort({ createdAt: -1 }).lean<DebtRecord[]>();
  const open = await ChatModel.find({ _id: { $in: debts.map((debt) => debt.chatId) }, 'members.userId': userId }).select('_id').lean();
  const alive = new Set(open.map((chat) => String(chat._id)));
  return debts.filter((debt) => alive.has(String(debt.chatId))).map(debtRowOf);
}

export async function readDebt(userId: Types.ObjectId, id: string): Promise<DebtResult> {
  const debt = await byId(userId, id);
  return debt ? { ok: true, debt: await debtViewOf(debt) } : GONE;
}

/** The movement's card in the chat; asking twice leaves one (`publicarEnElChat` is idempotent by the ref, so each movement has its own key). */
async function ensureCard(debt: DebtRecord, movement: DebtMovementEntry): Promise<void> {
  const seq = await publicarEnElChat({ chatId: String(debt.chatId), autor: debt.ownerId, ref: { tipo: 'deuda', id: String(debt._id) }, texto: debtMovementText(debt, movement), clave: String(movement._id) });
  await DebtModel.updateOne({ _id: debt._id, 'movements._id': movement._id }, { $set: { 'movements.$.seq': seq } });
}

/**
 * The text of the cards already sent, after a rename or a corrected amount: a
 * quote, the chat list and the search show it (José 11/12: the chat said «Carin»
 * and the quote of the receipt still «Deuda carin te prestó»).
 */
async function refreshCardTexts(debt: DebtRecord): Promise<void> {
  const textBySeq = new Map(debt.movements.flatMap((one) => (one.seq ? [[one.seq, debtMovementText(debt, one)] as const] : [])));
  const cards = await MessageModel.find({ chatId: debt.chatId, seq: { $in: [...textBySeq.keys()] }, deletedAt: null }).select('seq body').lean();
  const stale = cards.filter((card) => card.body !== textBySeq.get(card.seq));
  if (!stale.length) return;
  await MessageModel.bulkWrite(stale.map((card) => ({ updateOne: { filter: { _id: card._id }, update: { $set: { body: textBySeq.get(card.seq) } } } })));
  for (const card of stale) notifyEdited([String(debt.ownerId)], { chatId: String(debt.chatId), seq: card.seq, body: textBySeq.get(card.seq) });
}

/** After a change: its card, its reminder and my other devices. What fails is logged; the movement is already saved. */
async function settle(userId: Types.ObjectId, id: Types.ObjectId): Promise<DebtResult> {
  const debt = await DebtModel.findById(id).lean<DebtRecord | null>();
  if (!debt) return GONE;
  try {
    // One at a time on purpose: the cards go in the chat in order, and only the new movement still lacks its own.
    for (const movement of debt.movements.filter((one) => !one.seq)) await ensureCard(debt, movement); // gates-allow: n+1 at most one movement has no card yet
    await refreshCardTexts(debt);
    await syncDebtReminder(debt);
  } catch (error) {
    console.error('[debts] saved, but its card or reminder failed:', error instanceof Error ? error.message : error);
  }
  void avisarCambioDeTarjeta({ chatId: debt.chatId, tipo: 'deuda', id });
  return readDebt(userId, String(id));
}

function personProblem(person: string): string | null {
  if (!person) return 'Escribe con quién es la deuda.';
  return [...person].length > MAX_DEBT_PERSON ? `El nombre puede tener hasta ${MAX_DEBT_PERSON} letras.` : null;
}

export async function createDebt(userId: Types.ObjectId, input: DebtInput): Promise<DebtResult> {
  const person = debtPersonName(input.person);
  const problem = personProblem(person);
  if (problem) return bad(problem);
  const loan = checkDebtMovement({ movements: [], currency: input.currency, next: { kind: 'loan', cents: input.cents, day: input.day, note: input.note } });
  if (!loan.ok) return bad(loan.message);
  const plan = input.plan ? checkDebtPlan(input.plan) : null;
  if (plan && !plan.ok) return bad(plan.message);

  const repeated = await DebtModel.findOne({ ownerId: userId, clientKey: input.clientKey }).select('_id').lean();
  if (repeated) return settle(userId, repeated._id);

  const debtId = new Types.ObjectId();
  const name = normalizarNombreDeGrupo(debtChatName({ person, direction: input.direction }));
  const chat = await ChatModel.create({ kind: 'notas', encrypted: false, name: name.ok ? name.nombre : 'Deuda', debtId, members: [{ userId, role: 'admin' }], lastSeq: 0 });
  await DebtModel.create({
    _id: debtId,
    ownerId: userId,
    chatId: chat._id,
    clientKey: input.clientKey,
    person,
    direction: input.direction,
    currency: input.currency,
    ...(input.plan ? { plan: input.plan } : {}),
    remind: Boolean(input.plan) && input.remind,
    movements: [{ kind: 'loan', cents: input.cents, day: input.day, ...(input.note ? { note: input.note } : {}), clientKey: input.clientKey }],
  });
  const result = await settle(userId, debtId);
  avisarCambioDeChat(String(userId), String(chat._id));
  return result;
}

/** `null` removes the plan. An app from before the chosen month sends a plan without it: what was chosen stays. */
function planAfter(current: DebtPlan | undefined, next: DebtPlan | null | undefined): DebtPlan | undefined {
  if (next === undefined) return current;
  if (next === null) return undefined;
  return current?.firstMonth ? { firstMonth: current.firstMonth, ...next } : next;
}

export async function updateDebt(userId: Types.ObjectId, id: string, change: { person?: string; plan?: DebtPlan | null; remind?: boolean }): Promise<DebtResult> {
  const debt = await byId(userId, id);
  if (!debt) return GONE;
  const person = change.person === undefined ? debt.person : debtPersonName(change.person);
  const problem = personProblem(person);
  if (problem) return bad(problem);
  const plan = planAfter(debt.plan, change.plan);
  const checked = plan ? checkDebtPlan(plan) : null;
  if (checked && !checked.ok) return bad(checked.message);
  const remind = Boolean(plan) && (change.remind ?? debt.remind);
  await DebtModel.updateOne({ _id: debt._id }, { $set: { person, remind, ...(plan ? { plan } : {}) }, ...(plan ? {} : { $unset: { plan: 1 } }) });
  if (person !== debt.person) {
    const name = normalizarNombreDeGrupo(debtChatName({ person, direction: debt.direction }));
    if (name.ok) await ChatModel.updateOne({ _id: debt.chatId }, { $set: { name: name.nombre } });
    avisarCambioDeChat(String(userId), String(debt.chatId));
  }
  return settle(userId, debt._id);
}

/** The pencil of a debt's chat renames who the debt is with, so its cards, its reminder and the chat say the same. */
export async function renameDebtOfChat(userId: Types.ObjectId, id: string, typed: string): Promise<{ ok: true; name: string } | { ok: false; message: string }> {
  const result = await updateDebt(userId, id, { person: typed });
  return result.ok ? { ok: true, name: debtChatName(result.debt) } : { ok: false, message: result.message };
}

/**
 * Read, check, write only if the movements are still the ones that were read
 * (`__v`): two payments at once can never pay more than what is left.
 */
async function changeMovements(userId: Types.ObjectId, id: string, edit: (debt: DebtRecord) => Promise<DebtMovementEntry[] | Refusal | 'done'>): Promise<DebtResult> {
  for (let attempt = 0; attempt < WRITE_TRIES; attempt += 1) {
    const debt = (await byId(userId, id)) as (DebtRecord & { __v?: number }) | null;
    if (!debt) return GONE;
    const next = await edit(debt);
    if (next === 'done') return settle(userId, debt._id);
    if (!Array.isArray(next)) return next;
    const written = await DebtModel.updateOne({ _id: debt._id, __v: debt.__v ?? 0 }, { $set: { movements: next }, $inc: { __v: 1 } }); // gates-allow: n+1 an optimistic retry, at most WRITE_TRIES, only when another write won
    if (written.modifiedCount) return settle(userId, debt._id);
  }
  return { ok: false, status: 409, message: 'La deuda cambió en otro equipo. Inténtalo otra vez.' };
}

export function addMovement(userId: Types.ObjectId, id: string, input: MovementInput): Promise<DebtResult> {
  return changeMovements(userId, id, async (debt) => {
    if (debt.movements.some((one) => one.clientKey === input.clientKey)) return 'done';
    const checked = checkDebtMovement({ movements: movementsOf(debt), currency: debt.currency, next: input });
    if (!checked.ok) return bad(checked.message);
    const proofSeqs = await filesAmong(debt.chatId, (input.proofSeqs ?? []).slice(0, MAX_DEBT_PROOFS));
    const { kind, cents, day, note, clientKey } = input;
    return [...debt.movements, { _id: new Types.ObjectId(), kind, cents, day, clientKey, ...(note ? { note } : {}), ...(proofSeqs.length ? { proofSeqs } : {}) }];
  });
}

export function editMovement(userId: Types.ObjectId, id: string, movementId: string, change: { cents: number; day: string; note?: string }): Promise<DebtResult> {
  return changeMovements(userId, id, async (debt) => {
    const current = debt.movements.find((one) => String(one._id) === movementId);
    if (!current) return { ok: false, status: 404, message: 'Ese movimiento ya no está.' };
    const checked = checkDebtMovement({ movements: movementsOf(debt), currency: debt.currency, next: { kind: current.kind, ...change }, replacingId: movementId });
    if (!checked.ok) return bad(checked.message);
    return debt.movements.map((one) => (one === current ? { ...one, cents: change.cents, day: change.day, note: change.note || undefined } : one));
  });
}

/** Its card stays in the chat as «Movimiento borrado»: the conversation keeps its history. */
export function removeMovement(userId: Types.ObjectId, id: string, movementId: string): Promise<DebtResult> {
  return changeMovements(userId, id, async (debt) => {
    if (!debt.movements.some((one) => String(one._id) === movementId)) return 'done';
    const checked = checkDebtRemoval(movementsOf(debt), movementId);
    if (!checked.ok) return bad(checked.message);
    return debt.movements.filter((one) => String(one._id) !== movementId);
  });
}
