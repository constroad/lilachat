import { Types } from 'mongoose';
import { DISPATCH_SHORTCUT, INCOGNITO_COMPOSER, isDispatchTool, isDispatchWrite } from '@lilachat/shared';
import { UserModel } from '../models.js';
import { WorkspaceMemberModel } from '../workspaceModels.js';
import type { CommandError } from './botCommands.js';
import { callBotWebhook, recordLastDelivery, type BotEventType, type WebhookReply } from './botEvents.js';
import { withProductionPhoto } from './dispatchPhotos.js';
import { doneAtOf } from './queuedForms.js';
import { itemDoorOf, type ItemDoor } from './itemDoor.js';

/**
 * The plant's dispatches (José 16/12; contract: Portal `specs/DISPATCH-OBRIX.spec.md` §3). The door is the app's
 * `cola_de_despachos` item, turned on by a space admin, checked again on EVERY read and write. Obrix carries the
 * tool and its arguments; agentes signs for the person and Portal decides companies, permissions and data.
 * Nothing is kept here.
 */
export const DISPATCH_EVENT: BotEventType = 'dispatch.requested';

/** Agentes cuts at 7 s and answers so; this only covers it not answering at all. */
const ASK_TIMEOUT_MS = 10_000;
/** Agentes takes 5 minutes at most: each call carries its own, just checked. */
const ACCESS_TTL_MS = 2 * 60_000;
const ARGS_MAX_BYTES = 4_000;
const HTTP_OK = 200;
const REQUEST_ID = /^[\w-]{8,64}$/;
const NO_ANSWER = { error: 'no_answer', message: 'Despachos no respondió.' };
const REFUSAL_KEYS = ['code', 'campo', 'falta', 'retry_after_s'] as const;

export type DispatchReply = { data: unknown; code?: string; repeated?: true } | ({ error: string; message: string } & Partial<Record<(typeof REFUSAL_KEYS)[number], unknown>>);

const fail = (status: CommandError['status'], error: string, message: string): CommandError => ({ status, error, message });
const notFound = () => fail(404, 'not_found', 'Los despachos no están encendidos aquí. Pídeselo a un admin del espacio.');
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const record = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {});

export const dispatchDoorOf = (workspaceId: string, chatId: unknown, userId: Types.ObjectId): Promise<ItemDoor | null> => itemDoorOf(DISPATCH_SHORTCUT, { workspaceId, chatId, userId, guests: false });

/** What the phone takes without signal: it carries the hour it was really done, beside the arguments (agreed with agentes 17/12). */
const WAITS_ON_PHONE: ReadonlySet<string> = new Set(['iniciar_despacho', 'preparar_despacho']);

type Asked = { tool: string; args: Record<string, unknown>; requestId: string };
function askedOf(body: Record<string, unknown>): Asked | CommandError {
  const { tool, request_id: requestId } = body;
  const args = body.args === undefined ? {} : body.args;
  if (!isDispatchTool(tool)) return fail(400, 'invalid_request', 'Esa acción de despachos no existe.');
  if (!isRecord(args) || Buffer.byteLength(JSON.stringify(args)) > ARGS_MAX_BYTES) return fail(400, 'invalid_request', 'Los datos del despacho no son válidos.');
  if (typeof requestId !== 'string' || !REQUEST_ID.test(requestId)) return fail(400, 'invalid_request', 'Falta la clave del envío.');
  return { tool, args, requestId };
}

/** Hidden in the space (incognito) the person only reads. */
async function mayWrite(workspaceId: string, userId: Types.ObjectId): Promise<boolean> {
  return !(await WorkspaceMemberModel.exists({ workspaceId, userId, status: 'active', hidden: true }));
}

/** What agentes answered, or a refusal of ours when it did not: never a queue that looks empty. */
function replyOf({ status, body }: WebhookReply): DispatchReply {
  const answer = record(body);
  if (typeof answer.error === 'string') {
    const kept = Object.fromEntries(REFUSAL_KEYS.flatMap((key) => (answer[key] === undefined ? [] : [[key, answer[key]]])));
    return { error: answer.error, message: typeof answer.message === 'string' ? answer.message : '', ...kept };
  }
  // Only `data` is a yes: a bare `{ ok: true }` is how a product answers what it does not know, and it is asked again.
  if (status !== HTTP_OK || !('data' in answer)) return NO_ANSWER;
  if (answer.repeated === true && !isRecord(answer.data)) return { data: null, repeated: true };
  if (!isRecord(answer.data)) return NO_ANSWER;
  return { data: answer.data, ...(typeof answer.code === 'string' ? { code: answer.code } : {}) };
}

/** Obrix's word that this person may, checked an instant ago; the phone never sees it and the body's signature covers it. */
const accessOf = (door: ItemDoor, userId: Types.ObjectId) => ({ shortcut: DISPATCH_SHORTCUT, user_id: String(userId), space_id: String(door.installation.workspaceId), expires_at: new Date(Date.now() + ACCESS_TTL_MS).toISOString() });

export async function runDispatchTool(workspaceId: string, userId: Types.ObjectId, input: unknown): Promise<DispatchReply | CommandError> {
  const body = record(input);
  const asked = askedOf(body);
  if ('status' in asked) return asked;
  const door = await dispatchDoorOf(workspaceId, body.chat_id, userId);
  if (!door) return notFound();
  if (isDispatchWrite(asked.tool) && !(await mayWrite(workspaceId, userId))) return fail(403, 'incognito', INCOGNITO_COMPOSER);
  const args = await withProductionPhoto(asked, door, userId);
  if ('status' in args) return args as CommandError;
  const user = await UserModel.findById(userId).select('name phone').lean();
  const doneAt = WAITS_ON_PHONE.has(asked.tool) ? doneAtOf(body, Date.now()) : null;
  const channel = door.chatId ? { channel_id: String(door.chatId), channel: { id: String(door.chatId), kind: door.chatKind } } : {};
  const reply = await callBotWebhook(
    { ...door.installation, webhookUrl: door.app.webhookUrl },
    DISPATCH_EVENT,
    {
      tool: asked.tool, args, request_id: asked.requestId, ...(doneAt ? { done_at: doneAt } : {}), access: accessOf(door, userId), place: door.place, ...channel,
      user: { id: String(userId), ...(user?.name ? { name: user.name } : {}), ...(user?.phone ? { phone: user.phone } : {}) },
    },
    ASK_TIMEOUT_MS
  );
  const answer = replyOf(reply);
  const silent = answer === NO_ANSWER;
  recordLastDelivery(door.installation._id, silent ? { ok: false, error: reply.error ?? `HTTP ${reply.status}` } : { ok: true });
  return answer;
}
