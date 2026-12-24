import { model, Schema, Types } from 'mongoose';
import {
  canManageMembers,
  formRunAnswer,
  isWhatsappForwardable,
  whatsappChoices,
  whatsappCounts,
  whatsappDefaultChoice,
  whatsappOffer,
  whatsappSendRequestOf,
  whatsappTextOf,
  WHATSAPP_ADMIN_ONLY,
  WHATSAPP_LOG_EVENT,
  WHATSAPP_PENDING_WINDOW_MS,
  whatsappPending,
  WHATSAPP_SEND_FAILED,
  type ClientService,
  type FormRunDeps,
  type WhatsappChoice,
  type WhatsappForward,
  type WhatsappGroup,
} from '@lilachat/shared';
import { ChatModel, MessageModel, type Message } from '../chatModels.js';
import { toClientMessages } from '../messageView.js';
import { readClientGroups, sameOwnerSpaces } from './clientWhatsappGroup.js';
import { UserModel } from '../models.js';
import { emitToMembers } from '../reparto.js';
import { actorIn } from '../workspaces.js';
import { ClientChannelModel } from './botClients.js';
import { signedMessageFileUrl } from './botFiles.js';
import { findAskedService, notFound, type AskedService } from './clientFiles.js';
import { createServiceRun } from './clientReports.js';
import { submitForm } from './botForms.js';
import { expectLateAnswer } from './lateAnswers.js';

/**
 * The client's WhatsApp group from its channel (José 23/12, prototype «Obrix fotos al grupo de WhatsApp»): «Ahora no»
 * leaves them waiting a week (`later`); the banner's «Enviar» sends the channel's photos, videos and
 * documents to the group through Portal (`enviar_archivos_al_grupo_del_cliente`), «No» only marks them; the «WhatsApp» tab lists
 * what went and lets an admin write to the group as the company's number (`enviar_mensaje_al_grupo_del_cliente`).
 * Portal resolves the group again from the run's service (only `servicioId` goes, never `clienteId`: Portal takes one) and
 * agentes and Portal refuse anyone but an admin: here is the first lock, not the only one.
 * The banner is worked out here from the channel's last hours, so the phone and the web only read `GET …/whatsapp`.
 */
export const WHATSAPP_FILES_TOOL = 'enviar_archivos_al_grupo_del_cliente';
export const WHATSAPP_TEXT_TOOL = 'enviar_mensaje_al_grupo_del_cliente';
const FORMS_LEVEL = 1;
const WHATSAPP_ALREADY_SENT = 'Ya se está enviando o ya está en el grupo: no se envía dos veces.';
/** Longer than the longest batch (20 files, 15 s each). */
const STALE_SENDING_MS = 10 * 60_000;
const LOG_LIMIT = 100;
const NOTHING: { type: 'object'; properties: Record<string, never> } = { type: 'object', properties: {} };

type ToolContext = Record<string, unknown>;
type Where = { workspaceId: string; clientId: string; userId: Types.ObjectId };
type Reply = { status: number; body: Record<string, unknown> };
type ForwardMessage = Pick<Message, '_id' | 'seq' | 'kind' | 'media' | 'deletedAt' | 'at' | 'senderId'> & { whatsappForward?: WhatsappForward };
type Client = { chatId: Types.ObjectId; whatsappGroup?: WhatsappGroup; services: ClientService[] };

/** A line of the tab: a text or the files that went, who sent them and how it went. */
export type ClientWhatsappEntry = {
  _id: Types.ObjectId;
  workspaceId: Types.ObjectId;
  clientId: string;
  kind: 'text' | 'files';
  text?: string;
  files: { seq: number; kind: string }[];
  groupKey: string;
  groupName: string;
  byId: Types.ObjectId;
  byName: string;
  status: 'sending' | 'sent' | 'failed';
  message?: string;
  at: Date;
};

const entrySchema = new Schema<ClientWhatsappEntry>({
  workspaceId: { type: Schema.Types.ObjectId, required: true },
  clientId: { type: String, required: true },
  kind: { type: String, enum: ['text', 'files'], required: true },
  text: { type: String },
  files: { type: [new Schema({ seq: Number, kind: String }, { _id: false })], default: [] },
  groupKey: { type: String, required: true },
  groupName: { type: String, required: true },
  byId: { type: Schema.Types.ObjectId, required: true },
  byName: { type: String, required: true },
  status: { type: String, enum: ['sending', 'sent', 'failed'], required: true },
  message: { type: String },
  at: { type: Date, required: true },
});
entrySchema.index({ workspaceId: 1, clientId: 1, at: -1 });
export const ClientWhatsappEntryModel = model<ClientWhatsappEntry>('ClientWhatsappEntry', entrySchema);

export type ClientWhatsappDeps = {
  /** A run of the client's app for that tool, as open / submit / notice (`formRunAnswer`). */
  runner: (asked: AskedService, where: Where & { serviceId: string }, tool: string, context: ToolContext) => FormRunDeps;
  emit: (members: readonly string[], event: string, frame: object) => void;
  now: () => Date;
  /** An address Portal can fetch the message's file from, for a while. */
  fileUrl: (messageId: Types.ObjectId) => string;
};

function serverRunner(asked: AskedService, where: Where & { serviceId: string }, tool: string, context: ToolContext): FormRunDeps {
  const chatId = String(asked.client.chatId);
  return {
    open: async () => {
      const run = await createServiceRun(asked, { ...where, formsLevel: FORMS_LEVEL }, { form: { id: tool, title: 'WhatsApp del cliente', submitLabel: 'Enviar', schema: NOTHING }, context: { servicioId: where.serviceId, ...context } as never });
      return 'error' in run ? { ok: false, message: run.message } : { ok: true, data: run };
    },
    submit: async (commandId) => {
      const sent = await submitForm(where.userId, { chatId }, commandId, {});
      if ('error' in sent) return { ok: false, status: sent.status, message: sent.message };
      if ('errors' in sent) return { ok: false, status: sent.status, errors: sent.errors };
      return { ok: true, outcome: sent };
    },
    notice: async (commandId) => {
      const late = await expectLateAnswer(commandId).within();
      return late && 'response' in late && late.response ? { commandId, appId: late.appId, appName: late.appName, response: late.response } : null;
    },
  };
}

let deps: ClientWhatsappDeps = { runner: serverRunner, emit: emitToMembers, now: () => new Date(), fileUrl: (id) => signedMessageFileUrl(id) };

/** Tests swap Portal. */
export function configureClientWhatsapp(overrides: Partial<ClientWhatsappDeps>): void {
  deps = { ...deps, ...overrides };
}

const refuse = (status: number, error: string, message: string): Reply => ({ status, body: { error, message } });
const forbidden = (): Reply => refuse(403, 'forbidden', WHATSAPP_ADMIN_ONLY);

/** The groups as the tab offers them: the client's state in the API's own words. */
function choicesOf(client: Client): WhatsappChoice[] {
  return whatsappChoices({ ...(client.whatsappGroup ? { whatsapp_group: client.whatsappGroup } : {}), services: client.services.map((one) => ({ id: one.id, name: one.name, status: one.status, ...(one.whatsappGroup ? { whatsapp_group: one.whatsappGroup } : {}) })) });
}

/** The service a send goes under: the choice's own, else one that uses the client's group (the one in course first). */
function serviceFor(client: Client, choice: WhatsappChoice): string {
  if (choice.serviceId) return choice.serviceId;
  const withoutOwn = client.services.filter((one) => !one.whatsappGroup);
  return (withoutOwn.find((one) => one.status === 'in_progress') ?? withoutOwn[0] ?? client.services[0])?.id ?? '';
}

async function clientOf(workspaceId: string, clientId: string): Promise<Client | null> {
  return ClientChannelModel.findOne({ workspaceId: new Types.ObjectId(workspaceId), clientId }).select('chatId whatsappGroup services').lean<Client | null>();
}

async function isAdmin(workspaceId: string, userId: Types.ObjectId): Promise<boolean> {
  return canManageMembers((await actorIn(workspaceId, userId)).role);
}

async function membersOf(chatId: Types.ObjectId): Promise<string[]> {
  const chat = await ChatModel.findById(chatId).select('members.userId').lean<{ members: { userId: Types.ObjectId }[] } | null>();
  return chat?.members.map((member) => String(member.userId)) ?? [];
}

async function botIdsAmong(ids: readonly Types.ObjectId[]): Promise<Set<string>> {
  const bots = await UserModel.find({ _id: { $in: ids }, app: { $exists: true } }).select('_id').lean();
  return new Set(bots.map((one) => String(one._id)));
}

async function recentMedia(chatId: Types.ObjectId, now: Date): Promise<(ForwardMessage & { bot: boolean })[]> {
  const found = await MessageModel.find({ chatId, at: { $gte: new Date(now.getTime() - WHATSAPP_PENDING_WINDOW_MS) }, kind: { $in: ['image', 'video', 'file'] } }).select('seq kind media deletedAt at senderId whatsappForward').lean<ForwardMessage[]>();
  const bots = await botIdsAmong([...new Set(found.map((one) => String(one.senderId)))].map((id) => new Types.ObjectId(id)));
  return found.map((one) => ({ ...one, bot: bots.has(String(one.senderId)) }));
}

const offerInput = (one: ForwardMessage & { bot: boolean }) => ({ seq: one.seq, kind: one.kind, at: new Date(one.at).toISOString(), deletedAt: one.deletedAt ? new Date(one.deletedAt).toISOString() : null, bot: one.bot, media: one.media ?? null, whatsappForward: one.whatsappForward ?? null });

function entryToWire(entry: ClientWhatsappEntry) {
  return { id: String(entry._id), kind: entry.kind, ...(entry.text ? { text: entry.text } : {}), files: entry.files.map((one) => ({ seq: one.seq, kind: one.kind })), group: entry.groupName, by: entry.byName, status: entry.status, ...(entry.message ? { message: entry.message } : {}), at: entry.at.toISOString() };
}

const tell = async (chatId: Types.ObjectId, clientId: string) => deps.emit(await membersOf(chatId), WHATSAPP_LOG_EVENT, { chatId: String(chatId), clientId });

/**
 * What the tab draws for what waits and what went (José 24/12): the chat only holds its last page, so these came out as
 * empty squares. Only what a thumbnail needs, with the chat page's absolute addresses (`toClientMessages`).
 */
async function thumbsOf(chatId: Types.ObjectId, seqs: readonly number[]) {
  const wanted = [...new Set(seqs)];
  if (!wanted.length) return [];
  const found = await MessageModel.find({ chatId, seq: { $in: wanted }, deletedAt: null }).select('chatId seq senderId clientKey kind media at deletedAt').sort({ seq: 1 }).lean<Message[]>();
  return toClientMessages(found);
}

/**
 * A message landed in a group's mirror (`target {whatsapp}`): every client channel of the same owner that uses that
 * group reads its tab again (José 24/12). The event carries no content; only an admin's GET gets any.
 */
export async function tellGroupReaders(mirrorSpaceId: Types.ObjectId, waId: string): Promise<void> {
  const spaces = await sameOwnerSpaces(mirrorSpaceId);
  const clients = await ClientChannelModel.find({ workspaceId: { $in: spaces }, $or: [{ 'whatsappGroup.id': waId }, { 'services.whatsappGroup.id': waId }] }).select('chatId clientId').lean<{ chatId: Types.ObjectId; clientId: string }[]>();
  for (const one of clients) await tell(one.chatId, one.clientId);
}

/** `GET /api/workspaces/:id/clients/:clientId/whatsapp`: the groups, the banner (for an admin) and what went. */
export async function clientWhatsapp(workspaceId: string, clientId: string, userId: Types.ObjectId): Promise<Reply> {
  const asked = await findAskedService(workspaceId, clientId, null, userId, 'drive');
  const client = asked && (await clientOf(workspaceId, clientId));
  if (!client) return { status: 404, body: { ...notFound() } };
  // José 23/12: «el tab de whatsapp solo lo ven los admin» — nothing of it reaches anyone else.
  if (!(await isAdmin(workspaceId, userId))) return forbidden();
  const choices = choicesOf(client);
  const now = deps.now();
  const recent = choices.length ? (await recentMedia(client.chatId, now)).map(offerInput) : [];
  const offer = whatsappOffer(recent, now.getTime());
  const pending = whatsappPending(recent, now.getTime());
  // The chip under each bubble: where it went, or that it waits.
  const marks = recent.flatMap((one) => (one.whatsappForward ? [{ seq: one.seq, status: one.whatsappForward.status, ...(one.whatsappForward.group ? { group: one.whatsappForward.group } : {}) }] : []));
  const log = await ClientWhatsappEntryModel.find({ workspaceId: new Types.ObjectId(workspaceId), clientId }).sort({ at: -1 }).limit(LOG_LIMIT).lean<ClientWhatsappEntry[]>();
  const group = await readClientGroups(new Types.ObjectId(workspaceId), choices);
  const thumbs = await thumbsOf(client.chatId, [...(pending?.seqs ?? []), ...log.flatMap((entry) => entry.files.map((one) => one.seq))]);
  const fallback = whatsappDefaultChoice({ ...(client.whatsappGroup ? { whatsapp_group: client.whatsappGroup } : {}), services: client.services.map((one) => ({ id: one.id, name: one.name, status: one.status, ...(one.whatsappGroup ? { whatsapp_group: one.whatsappGroup } : {}) })) });
  return { status: 200, body: { choices, default_key: fallback?.key ?? null, can_write: choices.length > 0, offer, pending, marks, log: log.reverse().map(entryToWire), thumbs, group } };
}

async function markForward(chatId: Types.ObjectId, seqs: readonly number[], mark: WhatsappForward): Promise<void> {
  await MessageModel.updateMany({ chatId, seq: { $in: seqs } }, { $set: { whatsappForward: mark } });
}

/** What may go: photos, videos and documents of THIS channel sent by a person; null if any is not. */
async function forwardable(chatId: Types.ObjectId, seqs: readonly number[]): Promise<ForwardMessage[] | null> {
  const found = await MessageModel.find({ chatId, seq: { $in: seqs } }).select('seq kind media deletedAt at senderId whatsappForward').lean<ForwardMessage[]>();
  const bots = await botIdsAmong(found.map((one) => one.senderId));
  const ok = found.length === seqs.length && found.every((one) => isWhatsappForwardable({ ...one, bot: bots.has(String(one.senderId)) }));
  return ok ? found.sort((a, b) => a.seq - b.seq) : null;
}

async function nameOf(userId: Types.ObjectId): Promise<string> {
  return (await UserModel.findById(userId).select('name').lean())?.name ?? 'Alguien';
}

/** What ties the photos and videos of one send into one WhatsApp album; one alone, or a document, has none. */
type Album = { id: string; fotos: number; videos: number };
type Delivery = { asked: AskedService; where: Where; client: Client; choice: WhatsappChoice; album?: Album };

function albumOf(entryId: Types.ObjectId, messages: readonly ForwardMessage[]): Album | undefined {
  const { photos, videos } = whatsappCounts(messages.map((one) => one.kind));
  return photos + videos < 2 ? undefined : { id: String(entryId), fotos: photos, videos };
}

const PORTAL_KIND: Record<string, string> = { image: 'foto', video: 'video', file: 'archivo' };

/** The file as Portal's tool takes it. A document always has a name: it is what the client reads in WhatsApp. */
function fileOf(one: ForwardMessage) {
  const nameless = one.media?.mime === 'application/pdf' ? 'archivo.pdf' : 'archivo';
  const name = one.media?.fileName || (one.kind === 'file' ? nameless : undefined);
  return { url: deps.fileUrl(one._id), tipo: PORTAL_KIND[one.kind] ?? 'archivo', ...(name ? { nombre: name } : {}) };
}

/** One file to the group: null when Portal says it went, else why not. */
async function sendFile({ asked, where, client, choice, album }: Delivery, one: ForwardMessage, caption?: string): Promise<string | null> {
  const answer = await formRunAnswer(deps.runner(asked, { ...where, serviceId: serviceFor(client, choice) }, WHATSAPP_FILES_TOOL, { archivos: [fileOf(one)], ...(caption ? { mensaje: caption } : {}), ...(album && one.kind !== 'file' ? { album } : {}) }), WHATSAPP_SEND_FAILED).catch((error: unknown) => {
    console.error('[client-whatsapp] envío fallido:', error instanceof Error ? error.message : error);
    return { message: WHATSAPP_SEND_FAILED };
  });
  return 'message' in answer ? answer.message : null;
}

/**
 * One run per file, in order: each photo keeps its own result, so a retry repeats only what did not go, and one run
 * never outlasts the 15 s agentes waits. The caption travels with the first file that goes, and every photo and video
 * names the same album, so the group sees them together (José 23/12).
 */
async function sendFiles(delivery: Delivery, messages: readonly ForwardMessage[], entryId: Types.ObjectId, caption?: string): Promise<void> {
  const { client, where, choice } = delivery;
  const reasons: string[] = [];
  let pendingCaption = caption;
  for (const one of messages) {
    const failed = await sendFile(delivery, one, pendingCaption);
    if (failed) reasons.push(failed);
    else pendingCaption = undefined;
    await markForward(client.chatId, [one.seq], { status: failed ? 'failed' : 'sent', by: String(where.userId), at: deps.now().toISOString(), group: choice.group.name, ...(failed ? { message: failed } : {}) });
    await tell(client.chatId, where.clientId);
  }
  const went = messages.length - reasons.length;
  const message = went && reasons.length ? `Salieron ${went} de ${messages.length}. ${reasons[0]}` : reasons[0];
  await ClientWhatsappEntryModel.updateOne({ _id: entryId }, { $set: { status: message ? 'failed' : 'sent', at: deps.now(), ...(message ? { message } : {}) } });
  await tell(client.chatId, where.clientId);
}

/** Already in the group, or on its way: a «sending» older than `STALE_SENDING_MS` was cut by a restart and may go again. */
const isGone = (mark: WhatsappForward | undefined, staleBefore: string): boolean => mark?.status === 'sent' || (mark?.status === 'sending' && mark.at > staleBefore);

/** `POST …/whatsapp/forward`: the banner's «Sí» (202, it goes after the answer) or «No» (200). */
export async function forwardToWhatsapp(workspaceId: string, clientId: string, userId: Types.ObjectId, raw: unknown): Promise<Reply> {
  const request = whatsappSendRequestOf(raw);
  if (!request) return refuse(400, 'invalid_request', 'Falta qué enviar al grupo y a cuál.');
  const asked = await findAskedService(workspaceId, clientId, null, userId, 'drive');
  const client = asked && (await clientOf(workspaceId, clientId));
  if (!asked || !client) return { status: 404, body: { ...notFound() } };
  if (!(await isAdmin(workspaceId, userId))) return forbidden();
  const messages = await forwardable(client.chatId, request.seqs);
  if (!messages) return refuse(400, 'not_forwardable', 'Al grupo van las fotos, los videos y los documentos que envió una persona en este canal.');
  const now = deps.now();
  if (request.answer !== 'send') {
    // «Ahora no» waits a week in the pill and the tab; «skip» lets it go for good.
    await markForward(client.chatId, request.seqs, { status: request.answer === 'later' ? 'later' : 'skipped', by: String(userId), at: now.toISOString() });
    await tell(client.chatId, clientId);
    return { status: 200, body: { ok: true } };
  }
  const choice = choicesOf(client).find((one) => one.key === request.groupKey && (!request.serviceId || one.serviceId === request.serviceId || !one.serviceId));
  if (!choice) return refuse(400, 'unknown_group', 'Ese grupo ya no es de este cliente.');
  const staleBefore = new Date(now.getTime() - STALE_SENDING_MS).toISOString();
  if (messages.some((one) => isGone(one.whatsappForward, staleBefore))) return refuse(409, 'already_sent', WHATSAPP_ALREADY_SENT);
  // Claimed in one write: only the seqs not already sending or sent; any other means a second «send» (two taps, two
  // tabs, a retry racing the first), which never posts twice.
  const claimed = await MessageModel.updateMany(
    { chatId: client.chatId, seq: { $in: request.seqs }, $nor: [{ 'whatsappForward.status': 'sent' }, { 'whatsappForward.status': 'sending', 'whatsappForward.at': { $gt: staleBefore } }] },
    { $set: { whatsappForward: { status: 'sending', by: String(userId), at: now.toISOString(), group: choice.group.name } } }
  );
  if (claimed.modifiedCount !== request.seqs.length) return refuse(409, 'already_sent', WHATSAPP_ALREADY_SENT);
  const entry = await ClientWhatsappEntryModel.create({ workspaceId: new Types.ObjectId(workspaceId), clientId, kind: 'files', ...(request.message ? { text: request.message } : {}), files: messages.map((one) => ({ seq: one.seq, kind: one.kind })), groupKey: choice.key, groupName: choice.group.name, byId: userId, byName: await nameOf(userId), status: 'sending', at: now });
  await tell(client.chatId, clientId);
  void sendFiles({ asked, where: { workspaceId, clientId, userId }, client, choice, album: albumOf(entry._id, messages) }, messages, entry._id, request.message).catch((error: unknown) => {
    console.error('[client-whatsapp] envío interrumpido:', error instanceof Error ? error.message : error);
  });
  return { status: 202, body: { ok: true } };
}

/** `POST …/whatsapp/messages`: an admin writes to the group as the company; answered once Portal says. */
export async function writeToWhatsapp(workspaceId: string, clientId: string, userId: Types.ObjectId, raw: unknown): Promise<Reply> {
  const request = whatsappTextOf(raw);
  if (!request) return refuse(400, 'invalid_request', 'Escribe el mensaje para el grupo.');
  const asked = await findAskedService(workspaceId, clientId, null, userId, 'drive');
  const client = asked && (await clientOf(workspaceId, clientId));
  if (!asked || !client) return { status: 404, body: { ...notFound() } };
  if (!(await isAdmin(workspaceId, userId))) return forbidden();
  const choice = choicesOf(client).find((one) => one.key === request.groupKey);
  if (!choice) return refuse(400, 'unknown_group', 'Ese grupo ya no es de este cliente.');
  const answer = await formRunAnswer(deps.runner(asked, { workspaceId, clientId, userId, serviceId: serviceFor(client, choice) }, WHATSAPP_TEXT_TOOL, { mensaje: request.text }), WHATSAPP_SEND_FAILED);
  if ('message' in answer) return refuse(502, 'not_sent', answer.message);
  const entry = await ClientWhatsappEntryModel.create({ workspaceId: new Types.ObjectId(workspaceId), clientId, kind: 'text', text: request.text, files: [], groupKey: choice.key, groupName: choice.group.name, byId: userId, byName: await nameOf(userId), status: 'sent', at: deps.now() });
  await tell(client.chatId, clientId);
  return { status: 200, body: { entry: entryToWire(entry.toObject()) } };
}
