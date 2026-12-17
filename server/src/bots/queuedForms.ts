import { createHash } from 'node:crypto';
import { Types } from 'mongoose';
import { OFFLINE_FORMS, draftValues, formFields, pointFieldTime, validateCommandResponse, type CommandOutcome, type CommandScope, type FormValues, type PreparedForm } from '@lilachat/shared';
import { ChatModel } from '../chatModels.js';
import { commandGroupsOf, invokeShortcut, type ChatOfCommand, type CommandError, type KeyedRun } from './botCommands.js';
import { callBotWebhook, type WebhookReply } from './botEvents.js';
import { refreshForm } from './botFormLive.js';
import { answeredBefore, KEYED_SEND_TTL_MS, type FormOutcome } from './botForms.js';
import { BotAppModel, BotCommandRunModel, BotInstallationModel, type BotCommandRun } from './botModels.js';
import { channelOf, personOf } from './botTriggers.js';
import { expectLateAnswer } from './lateAnswers.js';

/**
 * The forms the phone fills without signal (José 17/12). Each send has the phone's own key, and its run's `_id` comes
 * from it: however many times it is opened and sent, it is one run, one `command_id` for the app, and one record.
 */
const SEND_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID_HEX = 24;

/** By person too: another one with the same key is another run. */
const sendRunId = (userId: Types.ObjectId, key: string): Types.ObjectId => new Types.ObjectId(createHash('sha256').update(`${userId}:${key.toLowerCase()}`).digest('hex').slice(0, ID_HEX));

/** An action opened now: its key lets the phone finish it later if the signal goes. An older client sends none. */
export const keyedRunOf = (userId: Types.ObjectId, key: unknown): KeyedRun | undefined => (typeof key === 'string' && SEND_KEY.test(key) ? { id: sendRunId(userId, key) } : undefined);

/**
 * When it was really done. The phone says its hour of then and its hour of now, and only the time between them counts:
 * a phone with a wrong clock moves nothing.
 */
export function doneAtOf(body: unknown, nowMs: number): string | null {
  const { done_at: doneAt, sent_at: sentAt } = (body ?? {}) as { done_at?: unknown; sent_at?: unknown };
  if (typeof doneAt !== 'string' || typeof sentAt !== 'string') return null;
  const ago = Date.parse(sentAt) - Date.parse(doneAt);
  return Number.isFinite(ago) ? pointFieldTime(new Date(nowMs - Math.max(0, ago)).toISOString(), nowMs) : null;
}

type QueuedOpen = (FormOutcome & { answered?: true }) | CommandError | { status: number; error: string; message: string };
const formOf = (run: Pick<BotCommandRun, '_id' | 'form'>, names: { appId: string; appName: string }): CommandOutcome => ({ commandId: String(run._id), ...names, outcome: 'form', response: { responseType: 'form', form: run.form! } });

/** The run of a kept send, ready to take its photos and its answers, or what the app already said of it. */
export async function openQueuedForm(userId: Types.ObjectId, scope: CommandScope, body: Record<string, unknown>): Promise<QueuedOpen> {
  const keyed = keyedRunOf(userId, body.send_key);
  if (!keyed) return { status: 400, error: 'invalid_request', message: 'Falta la clave del envío.' };
  const commandId = String(keyed.id);
  const run = await BotCommandRunModel.findOne({ _id: keyed.id, userId }).lean();
  if (run?.formAnswered) {
    const said = await answeredBefore(userId, commandId);
    return { ...(said && 'outcome' in said ? said : { commandId, appId: '', appName: '', outcome: 'posted' as const }), answered: true };
  }
  // The app may have it already: asked again, its lists may no longer offer what that very send used.
  if (run?.submittedAt && run.form) return formOf(run, { appId: String(body.app_id ?? ''), appName: '' });
  const late = expectLateAnswer(commandId);
  try {
    const now = await invokeShortcut(userId, scope, { appId: body.app_id, shortcut: body.shortcut, forms: body.forms, values: body.values }, { ...keyed, ttlMs: KEYED_SEND_TTL_MS });
    const opened = 'outcome' in now && now.outcome === 'pending' ? ((await late.within()) ?? now) : now;
    if (!('outcome' in opened) || opened.outcome !== 'form' || !opened.response?.form) return opened;
    return await reloaded(userId, scope, opened, body.draft);
  } finally {
    late.cancel();
  }
}

/** A form that reloads with an answer (`x-refresh`) only has its other fields once it is asked with that answer. */
async function reloaded(userId: Types.ObjectId, scope: CommandScope, opened: CommandOutcome, raw: unknown): Promise<QueuedOpen> {
  const fields = formFields(opened.response!.form!);
  const draft = draftValues(fields, raw && typeof raw === 'object' ? (raw as FormValues) : {});
  const reloads = fields.some((field) => field.refresh && draft[field.name] !== undefined && draft[field.name] !== '');
  return reloads ? refreshForm(userId, scope, opened.commandId, raw) : opened;
}

const COPIES_TIMEOUT_MS = 20_000;
const MAX_VARIANTS = 20;
const listOf = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter((one): one is Record<string, unknown> => Boolean(one) && typeof one === 'object') : []);

/** Only what the app answers as a form, checked like any other. */
function preparedOf(raw: Record<string, unknown>, asked: ReadonlySet<string>): PreparedForm[] {
  const shortcut = typeof raw.shortcut === 'string' && asked.has(raw.shortcut) ? raw.shortcut : null;
  const read = (one: Record<string, unknown>) => {
    const checked = validateCommandResponse({ response_type: 'form', form: one.form, text: one.text });
    return checked.ok && checked.response.form ? checked.response : null;
  };
  const response = shortcut ? read(raw) : null;
  if (!shortcut || !response) return [];
  const variants = listOf(raw.variants).slice(0, MAX_VARIANTS).flatMap((one) => {
    const reply = read(one);
    return reply && one.values && typeof one.values === 'object' ? [{ values: one.values as FormValues, response: reply }] : [];
  });
  return [{ shortcut, response, variants }];
}

type CopyPlace = { workspaceId: string; chat: ChatOfCommand | null };
async function placeOfCopies(userId: Types.ObjectId, scope: CommandScope): Promise<CopyPlace | null> {
  if ('workspaceId' in scope) return Types.ObjectId.isValid(scope.workspaceId) ? { workspaceId: scope.workspaceId, chat: null } : null;
  const chat = Types.ObjectId.isValid(scope.chatId) ? await ChatModel.findOne({ _id: scope.chatId, 'members.userId': userId }).select('_id kind name channel workspaceId members.userId').lean<ChatOfCommand | null>() : null;
  return chat?.workspaceId ? { workspaceId: String(chat.workspaceId), chat } : null;
}

/** Of what the phone asks, what works without signal and this person may use in this place. */
async function allowedCopies(userId: Types.ObjectId, { workspaceId, chat }: CopyPlace, appId: string, raw: unknown): Promise<Set<string>> {
  const groups = (await commandGroupsOf(workspaceId, userId, chat ? { chatId: String(chat._id) } : 'space')) ?? [];
  const offered = new Set(groups.find((group) => group.appId === appId)?.shortcuts?.map((one) => one.key));
  return new Set((Array.isArray(raw) ? raw : []).filter((key): key is string => OFFLINE_FORMS.has(key) && offered.has(key)));
}

/** The forms this person may use here, with their lists, for the phone to keep (`forms.prefetch`). Nothing opens: there is no run. */
export async function formCopiesOf(userId: Types.ObjectId, scope: CommandScope, body: Record<string, unknown>): Promise<PreparedForm[]> {
  const appId = typeof body.app_id === 'string' && Types.ObjectId.isValid(body.app_id) ? body.app_id : null;
  const place = appId ? await placeOfCopies(userId, scope) : null;
  const asked = appId && place ? await allowedCopies(userId, place, appId, body.shortcuts) : new Set<string>();
  if (!appId || !place || !asked.size) return [];
  const [installation, app] = await Promise.all([BotInstallationModel.findOne({ appId, workspaceId: place.workspaceId, revokedAt: { $exists: false } }).lean(), BotAppModel.findById(appId).select('webhookUrl').lean()]);
  if (!installation || !app) return [];
  const data = { user: await personOf(userId, installation.grantedScopes), channel: place.chat ? channelOf(place.chat) : null, shortcuts: [...asked] };
  const reply = await callBotWebhook({ ...installation, webhookUrl: app.webhookUrl }, 'forms.prefetch', data, COPIES_TIMEOUT_MS);
  return formsIn(reply).flatMap((one) => preparedOf(one, asked));
}
const formsIn = (reply: WebhookReply) => (reply.status !== null && reply.status < 400 ? listOf((reply.body as { forms?: unknown } | null)?.forms) : []);
