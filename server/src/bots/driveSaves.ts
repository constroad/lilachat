import { Types } from 'mongoose';
import {
  DRIVE_SAVE_FAILED,
  driveExtensionOf,
  driveFileNameOf,
  driveSaveRequestOf,
  formRunAnswer,
  isDriveSavable,
  isPortalUploadTicket,
  isStaleSaving,
  originalDriveName,
  sameDrivePlace,
  uploadToDrive,
  type CommandNotice,
  type DriveCopy,
  type DrivePlace,
  type DriveUpload,
  type DriveUploadDeps,
  type FormRunDeps,
  type FormSubmitReply,
} from '@lilachat/shared';
import { ChatModel, MessageModel, type Message } from '../chatModels.js';
import { readMediaBytes } from '../mediaClient.js';
import { emitToMembers } from '../reparto.js';
import { findAskedService, notFound, type AskedService } from './clientFiles.js';
import { createServiceRun } from './clientReports.js';
import { submitForm } from './botForms.js';
import { expectLateAnswer } from './lateAnswers.js';

/**
 * «Guardar en el Drive del servicio» (José 22/12, prototype «Obrix guardar en el Drive»): a photo, a video or a
 * document of a client's channel goes from OUR disk to Portal, server to server, so the phone sends nothing but the
 * request (and can queue it without signal). An upload runs after the answer (202): its progress reaches every member
 * as `msg.driveCopy`. A move only names the file in Portal (`mover_archivo_de_servicio`), so it is answered at once.
 */

export const DRIVE_UPLOAD_TOOL = 'subir_al_drive';
export const DRIVE_MOVE_TOOL = 'mover_archivo_de_servicio';
export const DRIVE_COPY_EVENT = 'msg.driveCopy';
const FORMS_LEVEL = 1;
const SEND_TIMEOUT_MS = 120_000;
const NOTHING: { type: 'object'; properties: Record<string, never> } = { type: 'object', properties: {} };

type Where = { workspaceId: string; clientId: string; userId: Types.ObjectId };
type ToolContext = Record<string, string>;
type FileToSend = { bytes: Buffer; mime: string; name: string };
type SendReply = { status?: number; message?: string; mediaId?: string };

export type DriveSaveDeps = {
  /** A run of the client's app for that tool and service, as open / submit / notice (`formRunAnswer`). */
  runner: (asked: AskedService, where: Where & { serviceId: string }, tool: string, context: ToolContext) => FormRunDeps;
  send: (upload: DriveUpload, file: FileToSend, clientUploadId: string) => Promise<SendReply>;
  read: (url: string) => Promise<Buffer | null>;
  emit: (members: readonly string[], event: string, frame: object) => void;
  now: () => Date;
};

type Reply = { status: number; body: Record<string, unknown> };
type SaveMessage = Pick<Message, 'seq' | 'kind' | 'media' | 'deletedAt' | 'at' | 'driveCopy'>;
/** `move`: it is already in a Drive (`from`), Portal only moves it; `upload`: it goes up from our disk; `same`: nothing to do. */
type Step = { message: SaveMessage; name: string; kind: 'move' | 'upload' | 'same'; from?: DriveCopy };

const refuse = (status: number, error: string, message: string): Reply => ({ status, body: { error, message } });

function serverRunner(asked: AskedService, where: Where & { serviceId: string }, tool: string, context: ToolContext): FormRunDeps {
  const chatId = String(asked.client.chatId);
  return {
    open: async () => {
      const run = await createServiceRun(asked, { ...where, formsLevel: FORMS_LEVEL }, { form: { id: tool, title: 'Drive del servicio', submitLabel: 'Guardar', schema: NOTHING }, context: { servicioId: where.serviceId, ...context } });
      return 'error' in run ? { ok: false, message: run.message } : { ok: true, data: run };
    },
    submit: async (commandId): Promise<FormSubmitReply> => {
      const sent = await submitForm(where.userId, { chatId }, commandId, {});
      if ('error' in sent) return { ok: false, status: sent.status, message: sent.message };
      if ('errors' in sent) return { ok: false, status: sent.status, errors: sent.errors };
      return { ok: true, outcome: sent };
    },
    // A ticket comes within seconds; past `submitForm`'s own wait, one more.
    notice: async (commandId): Promise<CommandNotice | null> => {
      const late = await expectLateAnswer(commandId).within();
      return late && 'response' in late && late.response ? { commandId, appId: late.appId, appName: late.appName, response: late.response } : null;
    },
  };
}

async function sendToTicket(upload: DriveUpload, file: FileToSend, clientUploadId: string): Promise<SendReply> {
  if (!isPortalUploadTicket(upload.url)) return { message: DRIVE_SAVE_FAILED };
  const form = new FormData();
  Object.entries(upload.fields).forEach(([name, value]) => form.append(name, value));
  form.append('clientUploadId', clientUploadId.slice(0, 64));
  form.append(upload.fileField, new Blob([new Uint8Array(file.bytes)], { type: file.mime }), file.name);
  const response = await fetch(upload.url, { method: 'POST', body: form, signal: AbortSignal.timeout(SEND_TIMEOUT_MS) }).catch(() => null);
  if (!response) return {};
  const json = (await response.json().catch(() => ({}))) as { mediaId?: unknown; message?: unknown };
  return { status: response.status, ...(typeof json.mediaId === 'string' ? { mediaId: json.mediaId } : {}), ...(typeof json.message === 'string' ? { message: json.message } : {}) };
}

let deps: DriveSaveDeps = { runner: serverRunner, send: sendToTicket, read: readMediaBytes, emit: emitToMembers, now: () => new Date() };

/** Tests swap Portal and the disk. */
export function configureDriveSaves(overrides: Partial<DriveSaveDeps>): void {
  deps = { ...deps, ...overrides };
}

const placeOf = (copy: DrivePlace): DrivePlace => ({ serviceId: copy.serviceId, folder: copy.folder });
const folderContextOf = (folder: readonly string[]): ToolContext => (folder.length ? { carpeta: folder.join('/') } : {});
const sentAtOf = (message: SaveMessage): string => new Date(message.at).toISOString();

/** The file as the Drive names it: the chosen name (or the camera-like one) with its extension. */
function fileNameOf(message: SaveMessage, name: string): string {
  const media = message.media ?? {};
  return driveFileNameOf(name, driveExtensionOf(media), originalDriveName(media, sentAtOf(message)));
}

/** What each message needs: nothing if it is there already (or on its way there), a move if it is in a Drive, an upload otherwise. */
function stepOf(message: SaveMessage, name: string, place: DrivePlace, now: Date): Step {
  const copy = message.driveCopy;
  const bare = name.trim() || originalDriveName(message.media ?? {}, sentAtOf(message));
  const here = copy && sameDrivePlace(placeOf(copy), place) && copy.name === bare;
  if (here && (copy.status === 'done' || (copy.status === 'saving' && !isStaleSaving(copy, now.getTime())))) return { message, name: bare, kind: 'same' };
  if (copy?.status === 'done' && copy.mediaId) return { message, name: bare, kind: 'move', from: copy };
  return { message, name: bare, kind: 'upload' };
}

async function storeCopy(chatId: Types.ObjectId, members: readonly string[], seq: number, copy: DriveCopy): Promise<void> {
  await MessageModel.updateOne({ chatId, seq }, { $set: { driveCopy: copy } });
  deps.emit(members, DRIVE_COPY_EVENT, { chatId: String(chatId), seq, driveCopy: copy });
}

/** Portal moves and renames the file; the old service's Drive must be the person's too. */
async function moveStep(step: Step, place: DrivePlace, where: Where): Promise<string | null> {
  const from = step.from!;
  const asked = await findAskedService(where.workspaceId, where.clientId, from.serviceId, where.userId, 'drive');
  if (!asked) return 'Ese archivo está en un servicio que ya no ves.';
  // A move always names its folder: without `carpeta` Portal keeps the old one, so the root is `''` (Portal 22/12).
  const context = { archivoId: from.mediaId!, servicioDestinoId: place.serviceId, nombre: fileNameOf(step.message, step.name), carpeta: place.folder.join('/') };
  const answer = await formRunAnswer(deps.runner(asked, { ...where, serviceId: from.serviceId }, DRIVE_MOVE_TOOL, context), DRIVE_SAVE_FAILED);
  return 'message' in answer ? answer.message : null;
}

async function uploadStep(step: Step, place: DrivePlace, asked: AskedService, where: Where): Promise<{ mediaId?: string } | { message: string }> {
  const { message } = step;
  const media = message.media!;
  const bytes = media.url ? await deps.read(media.url) : null;
  if (!bytes) return { message: 'No se encontró el archivo en el chat.' };
  const file: FileToSend = { bytes, mime: media.mime ?? 'application/octet-stream', name: fileNameOf(message, step.name) };
  const run = deps.runner(asked, { ...where, serviceId: place.serviceId }, DRIVE_UPLOAD_TOOL, folderContextOf(place.folder));
  const upload: DriveUploadDeps<FileToSend> = { ...run, send: (ticket, source, key) => deps.send(ticket, source, key) };
  const sent = await uploadToDrive(upload, { source: file, facts: { mime: file.mime, sizeBytes: bytes.length } }, `chat-${String(asked.client.chatId)}-${message.seq}`);
  if (!sent.ok) return { message: sent.message };
  return sent.mediaId ? { mediaId: sent.mediaId } : {};
}

async function membersOf(chatId: Types.ObjectId): Promise<string[]> {
  const chat = await ChatModel.findById(chatId).select('members.userId').lean<{ members: { userId: Types.ObjectId }[] } | null>();
  return chat?.members.map((member) => String(member.userId)) ?? [];
}

/** The uploads, one after the other, each said to the channel as it ends. Never throws: a failure is the copy's. */
async function runUploads(steps: readonly Step[], place: DrivePlace, asked: AskedService, where: Where, members: readonly string[]): Promise<void> {
  const chatId = asked.client.chatId;
  for (const step of steps) {
    const sent = await uploadStep(step, place, asked, where).catch((error: unknown) => {
      console.error('[drive-saves] subida fallida:', error instanceof Error ? error.message : error);
      return { message: DRIVE_SAVE_FAILED };
    });
    const base: DriveCopy = { ...place, name: step.name, status: 'done', by: String(where.userId), at: deps.now().toISOString() };
    await storeCopy(chatId, members, step.message.seq, 'message' in sent ? { ...base, status: 'failed', message: sent.message } : { ...base, ...sent });
  }
}

/** The messages asked for, each one a photo, a video or a document of THIS client's channel; null if any is not. */
async function savableMessages(chatId: Types.ObjectId, seqs: readonly number[]): Promise<SaveMessage[] | null> {
  const found = await MessageModel.find({ chatId, seq: { $in: seqs } }).select('seq kind media deletedAt at driveCopy').lean<SaveMessage[]>();
  const bySeq = new Map(found.map((message) => [message.seq, message]));
  const ordered = seqs.map((seq) => bySeq.get(seq));
  return ordered.every((message): message is SaveMessage => Boolean(message && isDriveSavable(message))) ? ordered : null;
}

/** Runs the moves now; a failed one keeps the file where it was and is said in the answer. */
async function runMoves(moves: readonly Step[], place: DrivePlace, where: Where, chatId: Types.ObjectId, members: readonly string[]): Promise<string | null> {
  for (const step of moves) {
    const failed = await moveStep(step, place, where);
    if (failed) return failed;
    await storeCopy(chatId, members, step.message.seq, { ...step.from!, ...place, name: step.name, status: 'done', by: String(where.userId), at: deps.now().toISOString() });
  }
  return null;
}

/** `POST /api/workspaces/:id/clients/:clientId/drive-saves`: those messages, to that service and folder, with those names. */
export async function saveToDrive(workspaceId: string, clientId: string, userId: Types.ObjectId, raw: unknown): Promise<Reply> {
  const request = driveSaveRequestOf(raw);
  if (!request) return refuse(400, 'invalid_request', 'Falta qué guardar y dónde.');
  const asked = await findAskedService(workspaceId, clientId, request.serviceId, userId, 'drive');
  if (!asked) return { status: 404, body: { ...notFound() } };
  const chatId = asked.client.chatId;
  const messages = await savableMessages(chatId, request.seqs);
  if (!messages) return refuse(400, 'not_savable', 'Ese mensaje ya no se puede guardar en el Drive.');
  const place: DrivePlace = { serviceId: request.serviceId, folder: request.folder };
  const now = deps.now();
  const steps = messages.map((message, index) => stepOf(message, request.names[index] ?? '', place, now));
  const where: Where = { workspaceId, clientId, userId };
  const members = await membersOf(chatId);
  const moveFailure = await runMoves(steps.filter((step) => step.kind === 'move'), place, where, chatId, members);
  if (moveFailure) return refuse(409, 'move_failed', moveFailure);
  const uploads = steps.filter((step) => step.kind === 'upload');
  for (const step of uploads) await storeCopy(chatId, members, step.message.seq, { ...place, name: step.name, status: 'saving', by: String(userId), at: now.toISOString() });
  void runUploads(uploads, place, asked, where, members);
  const copies = await MessageModel.find({ chatId, seq: { $in: request.seqs } }).select('seq driveCopy').lean<Pick<Message, 'seq' | 'driveCopy'>[]>();
  return { status: uploads.length ? 202 : 200, body: { copies: copies.map((one) => ({ seq: one.seq, driveCopy: one.driveCopy ?? null })) } };
}
