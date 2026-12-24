import { createHash } from 'node:crypto';
import { Types } from 'mongoose';
import {
  formRunAnswer,
  isReportPhotoable,
  readsFieldDocument,
  REPORT_COPY_EVENT,
  REPORT_PHOTO_FAILED,
  REPORT_PHOTO_NO_ID,
  REPORT_PHOTO_REMOVE_FAILED,
  REPORT_PHOTO_REMOVE_TOOL,
  REPORT_PHOTOS_MAX,
  reportCopyLabel,
  reportPhotoPlan,
  reportPhotoRemovalOf,
  reportPhotoRequestOf,
  reportPhotoTargetOf,
  reportPhotoTargetsOf,
  reportPhotoTramoProblem,
  reportTypeCodeOf,
  reportTypeLabel,
  isDraftStatus,
  type FieldDocument,
  type FormRunDeps,
  type ReportCopy,
  type ReportDocumentRead,
  type ReportPhotoRequest,
  type ReportPhotoTarget,
  type ServiceReport,
} from '@lilachat/shared';
import { ChatModel, MessageModel, type Message } from '../chatModels.js';
import { emitToMembers } from '../reparto.js';
import { signedMessageFileUrl } from './botFiles.js';
import { clientServiceDetail, findAskedService, notFound, type AskedService } from './clientFiles.js';
import { createServiceRun, readReportDocument } from './clientReports.js';
import { submitForm } from './botForms.js';
import { expectLateAnswer } from './lateAnswers.js';

/**
 * «Agregar al informe» (José 23/12, prototype «foto del chat al informe»): photos already in a client's channel go to
 * a row of one of the service's draft reports by the row's own photo tool (`agregar_foto_de_informe`, CTL-PIS's
 * `agregar_foto_adicional`, `agregar_foto_de_parte` with FRE-PAV's moment; Portal 23/12), one call per photo, with a link to OUR
 * file signed for 15 minutes, the message's hour and Obrix's stamp kept. The phone sends only the request (it can wait
 * in its queue without signal); the answer is a 202 and each photo's end reaches every member as `msg.reportCopy`.
 * «Quitar del informe» calls `quitar_foto_de_informe`; one taken out while it was still going is taken out of Portal
 * as soon as Portal answers it.
 */
const FORMS_LEVEL = 1;
const NOTHING: { type: 'object'; properties: Record<string, never> } = { type: 'object', properties: {} };

type Where = { workspaceId: string; clientId: string; userId: Types.ObjectId; serviceId: string };
type ToolContext = Record<string, unknown>;
type Reply = { status: number; body: Record<string, unknown> };
type PhotoMessage = Pick<Message, '_id' | 'seq' | 'kind' | 'media' | 'deletedAt' | 'at' | 'reportCopies'>;

export type ReportPhotoDeps = {
  /** A run of the client's app for that tool and service, as open / submit / notice (`formRunAnswer`). */
  runner: (asked: AskedService, where: Where, tool: string, context: ToolContext) => FormRunDeps;
  /** The service's reports, as its detail lists them. */
  reports: (where: Where) => Promise<ServiceReport[] | { message: string }>;
  /** A draft's document, fresh from Portal. */
  document: (where: Where, type: string, reportId: string) => Promise<FieldDocument | { message: string }>;
  emit: (members: readonly string[], event: string, frame: object) => void;
  now: () => Date;
  /** An address Portal can fetch the message's photo from, for a while. */
  fileUrl: (messageId: Types.ObjectId) => string;
};

function serverRunner(asked: AskedService, where: Where, tool: string, context: ToolContext): FormRunDeps {
  const chatId = String(asked.client.chatId);
  return {
    open: async () => {
      const run = await createServiceRun(asked, { ...where, formsLevel: FORMS_LEVEL }, { form: { id: tool, title: 'Informe del servicio', submitLabel: 'Agregar', schema: NOTHING }, context: { servicioId: where.serviceId, ...context } as never });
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

async function serviceReports(where: Where): Promise<ServiceReport[] | { message: string }> {
  const found = await clientServiceDetail(where.workspaceId, where.clientId, where.serviceId, where.userId);
  if ('error' in found) return { message: found.message };
  return found.ok ? found.value.reports : { message: found.message };
}

let deps: ReportPhotoDeps = {
  runner: serverRunner,
  reports: serviceReports,
  document: (where, type, reportId) => readReportDocument(where.workspaceId, where.clientId, where.serviceId, where.userId, type, reportId),
  emit: emitToMembers,
  now: () => new Date(),
  fileUrl: (id) => signedMessageFileUrl(id),
};

/** Tests swap Portal. */
export function configureReportPhotos(overrides: Partial<ReportPhotoDeps>): void {
  deps = { ...deps, ...overrides };
}

const refuse = (status: number, error: string, message: string): Reply => ({ status, body: { error, message } });
const readOf = (document: FieldDocument | { message: string }): ReportDocumentRead => ('message' in document ? { failed: document.message } : { document });

/** The draft's row read again from Portal: its document must still be this draft. */
async function readTarget(where: Where, report: Pick<ServiceReport, 'id' | 'title'> & { typeLabel?: string }, type: string): Promise<ReportPhotoTarget> {
  const document = await deps.document(where, type, report.id);
  if (!('message' in document) && document.id !== report.id) return reportPhotoTargetOf(report, { failed: 'Ese informe ya no está en borrador.' });
  return reportPhotoTargetOf(report, readOf(document));
}

/** `GET …/services/:serviceId/report-photos`: the service's drafts as the sheet lists them, each with its tramos and photos. */
export async function reportPhotoTargets(workspaceId: string, clientId: string, serviceId: string, userId: Types.ObjectId): Promise<Reply> {
  const where: Where = { workspaceId, clientId, userId, serviceId };
  if (!(await findAskedService(workspaceId, clientId, serviceId, userId, 'services'))) return { status: 404, body: { ...notFound() } };
  const reports = await deps.reports(where);
  if (!Array.isArray(reports)) return refuse(502, 'reports_failed', reports.message);
  const drafts = reports.filter((one) => isDraftStatus(one.status) && readsFieldDocument(reportTypeCodeOf(one)));
  const reads = await Promise.all(drafts.map(async (one) => [one.id, readOf(await deps.document(where, reportTypeCodeOf(one)!, one.id))] as const));
  return { status: 200, body: { targets: reportPhotoTargetsOf(reports, Object.fromEntries(reads)) } };
}

async function membersOf(chatId: Types.ObjectId): Promise<string[]> {
  const chat = await ChatModel.findById(chatId).select('members.userId').lean<{ members: { userId: Types.ObjectId }[] } | null>();
  return chat?.members.map((member) => String(member.userId)) ?? [];
}

const PROJECTION = 'seq reportCopies';
type Listed = Pick<Message, 'seq' | 'reportCopies'> | null;

function tell(chatId: Types.ObjectId, members: readonly string[], listed: Listed): void {
  if (listed) deps.emit(members, REPORT_COPY_EVENT, { chatId: String(chatId), seq: listed.seq, reportCopies: listed.reportCopies ?? [] });
}

/** Puts this place's copy on the message, replacing the one of the same report and tramo. */
async function putCopy(chatId: Types.ObjectId, members: readonly string[], seq: number, copy: ReportCopy): Promise<void> {
  await MessageModel.updateOne({ chatId, seq }, { $pull: { reportCopies: { reportId: copy.reportId, tramoId: copy.tramoId } } });
  tell(chatId, members, await MessageModel.findOneAndUpdate({ chatId, seq }, { $push: { reportCopies: copy } }, { returnDocument: 'after', projection: PROJECTION }).lean<Listed>());
}

/** The end of an add, only if its copy is still there: false when it was taken out meanwhile. */
async function settleCopy(chatId: Types.ObjectId, members: readonly string[], seq: number, copy: ReportCopy): Promise<boolean> {
  const listed = await MessageModel.findOneAndUpdate({ chatId, seq, reportCopies: { $elemMatch: { reportId: copy.reportId, tramoId: copy.tramoId } } }, { $set: { 'reportCopies.$': copy } }, { returnDocument: 'after', projection: PROJECTION }).lean<Listed>();
  tell(chatId, members, listed);
  return listed !== null;
}

async function dropCopy(chatId: Types.ObjectId, members: readonly string[], seq: number, reportId: string, tramoId: string): Promise<void> {
  tell(chatId, members, await MessageModel.findOneAndUpdate({ chatId, seq }, { $pull: { reportCopies: { reportId, tramoId } } }, { returnDocument: 'after', projection: PROJECTION }).lean<Listed>());
}

/** Portal tells a second send of the same photo to the same place by this key, and answers the same `fotoId`. */
const clientKeyOf = (chatId: Types.ObjectId, seq: number, reportId: string, tramoId: string): string => `chat-${createHash('sha256').update(`${String(chatId)}:${seq}:${reportId}:${tramoId}`).digest('hex').slice(0, 40)}`;

/** Each key the tool declares (agentes refuses the rest); `enviarAlGrupo` never goes from here, `tipoFoto` only with a moment. */
function photoContext(message: PhotoMessage, request: ReportPhotoRequest, target: ReportPhotoTarget, chatId: Types.ObjectId): ToolContext {
  return {
    ...(target.kinds && request.photoKind ? { tipoFoto: request.photoKind } : {}),
    informeId: request.reportId,
    tramoId: request.tramoId,
    foto: deps.fileUrl(message._id),
    at: new Date(message.at).toISOString(),
    clientKey: clientKeyOf(chatId, message.seq, request.reportId, request.tramoId),
    ...(request.description ? { descripcion: request.description } : {}),
    ...(message.media?.stamped ? { selloLilachat: true } : {}),
  };
}

async function callTool(asked: AskedService, where: Where, tool: string, context: ToolContext, failed: string): Promise<{ data: Record<string, unknown> } | { message: string }> {
  const answer = await formRunAnswer(deps.runner(asked, where, tool, context), failed).catch((error: unknown) => {
    console.error('[report-photos] llamada fallida:', error instanceof Error ? error.message : error);
    return { message: failed };
  });
  return 'message' in answer ? answer : { data: answer.response.data ?? {} };
}

const removeInPortal = async (asked: AskedService, where: Where, reportId: string, photoId: string): Promise<string | null> => {
  const answer = await callTool(asked, where, REPORT_PHOTO_REMOVE_TOOL, { informeId: reportId, fotoId: photoId }, REPORT_PHOTO_REMOVE_FAILED);
  return 'message' in answer ? answer.message : null;
};

type Batch = { asked: AskedService; where: Where; request: ReportPhotoRequest; target: ReportPhotoTarget; label: string; members: readonly string[] };

/** One photo to Portal; its copy says how it ended, and one taken out meanwhile is taken out of Portal too. */
async function addOne(batch: Batch, message: PhotoMessage): Promise<void> {
  const { asked, where, request, target, label, members } = batch;
  const chatId = asked.client.chatId;
  const answer = await callTool(asked, where, target.tool!, photoContext(message, request, target, chatId), REPORT_PHOTO_FAILED);
  const photoId = 'data' in answer && typeof answer.data.fotoId === 'string' ? answer.data.fotoId : undefined;
  const base: ReportCopy = { serviceId: request.serviceId, reportId: request.reportId, tramoId: request.tramoId, label, status: 'done', by: String(where.userId), at: deps.now().toISOString() };
  const copy: ReportCopy = 'message' in answer ? { ...base, status: 'failed', message: answer.message } : { ...base, ...(photoId ? { photoId } : {}) };
  const kept = await settleCopy(chatId, members, message.seq, copy);
  if (kept || copy.status === 'failed') return;
  // Taken out while it was going: out of Portal too, or, with no id to do it (E2E 24/12), the chip comes back so it never lies.
  const failed = photoId ? await removeInPortal(asked, where, request.reportId, photoId) : REPORT_PHOTO_NO_ID;
  if (failed) await putCopy(chatId, members, message.seq, copy);
}

/** The photos one after the other, in the order of the chat. Never throws: a failure is the copy's. */
async function addAll(batch: Batch, messages: readonly PhotoMessage[]): Promise<void> {
  for (const message of messages) {
    await addOne(batch, message).catch((error: unknown) => console.error('[report-photos] foto interrumpida:', error instanceof Error ? error.message : error));
  }
}

/** The photos asked for, each one a photo of THIS client's channel, in seq order; null if any is not. */
async function photoMessages(chatId: Types.ObjectId, seqs: readonly number[]): Promise<PhotoMessage[] | null> {
  const found = await MessageModel.find({ chatId, seq: { $in: seqs } }).select('seq kind media deletedAt at reportCopies').lean<PhotoMessage[]>();
  const ok = found.length === new Set(seqs).size && found.every((one) => isReportPhotoable(one));
  return ok ? found.sort((a, b) => a.seq - b.seq) : null;
}

/** The report checked again against Portal: still a draft that takes photos, the tramo its own. */
async function checkedTarget(where: Where, request: ReportPhotoRequest): Promise<ReportPhotoTarget | Reply> {
  const label = reportTypeLabel(request.type);
  const target = await readTarget(where, { id: request.reportId, title: label, typeLabel: label }, request.type);
  if (target.blocked) return refuse(409, 'report_closed', target.blocked);
  const problem = target.tool ? reportPhotoTramoProblem(target, request.tramoId, request.photoKind) : REPORT_PHOTO_FAILED;
  return problem ? refuse(409, 'unknown_tramo', problem) : target;
}

const roomLine = (target: ReportPhotoTarget, room: number) => `Este informe tiene ${target.photos} de ${REPORT_PHOTOS_MAX} fotos: caben ${room}.`;

/** `POST /api/workspaces/:id/clients/:clientId/report-photos`: those photos, to that report and tramo. */
export async function addPhotosToReport(workspaceId: string, clientId: string, userId: Types.ObjectId, raw: unknown): Promise<Reply> {
  const request = reportPhotoRequestOf(raw);
  if (!request) return refuse(400, 'invalid_request', 'Falta qué fotos agregar y a qué informe.');
  const asked = await findAskedService(workspaceId, clientId, request.serviceId, userId, 'services');
  if (!asked) return { status: 404, body: { ...notFound() } };
  const chatId = asked.client.chatId;
  const messages = await photoMessages(chatId, request.seqs);
  if (!messages) return refuse(400, 'not_photoable', 'Al informe van solo las fotos de este canal.');
  const where: Where = { workspaceId, clientId, userId, serviceId: request.serviceId };
  const target = await checkedTarget(where, request);
  if ('status' in target) return target;
  const now = deps.now();
  const plan = reportPhotoPlan({ target, tramoId: request.tramoId, photoKind: request.photoKind ?? null, items: messages, now: now.getTime() });
  if (plan.over) return refuse(409, 'report_full', roomLine(target, plan.room));
  const batch: Batch = { asked, where, request, target, label: reportCopyLabel(target, request.tramoId, request.photoKind), members: await membersOf(chatId) };
  const adds = messages.filter((one) => plan.fresh.includes(one.seq));
  for (const one of adds) await putCopy(chatId, batch.members, one.seq, { serviceId: request.serviceId, reportId: request.reportId, tramoId: request.tramoId, label: batch.label, status: 'saving', by: String(userId), at: now.toISOString() });
  void addAll(batch, adds);
  const copies = await MessageModel.find({ chatId, seq: { $in: request.seqs } }).select(PROJECTION).lean<Pick<Message, 'seq' | 'reportCopies'>[]>();
  return { status: adds.length ? 202 : 200, body: { copies: copies.map((one) => ({ seq: one.seq, reportCopies: one.reportCopies ?? [] })) } };
}

/** `POST …/report-photos/remove`: out of that report and tramo; one still going is taken out of Portal when it lands. */
export async function removePhotosFromReport(workspaceId: string, clientId: string, userId: Types.ObjectId, raw: unknown): Promise<Reply> {
  const removal = reportPhotoRemovalOf(raw);
  if (!removal) return refuse(400, 'invalid_request', 'Falta qué foto quitar y de qué informe.');
  const asked = await findAskedService(workspaceId, clientId, removal.serviceId, userId, 'services');
  if (!asked) return { status: 404, body: { ...notFound() } };
  const chatId = asked.client.chatId;
  const where: Where = { workspaceId, clientId, userId, serviceId: removal.serviceId };
  const members = await membersOf(chatId);
  const found = await MessageModel.find({ chatId, seq: { $in: removal.seqs } }).select(PROJECTION).lean<Pick<Message, 'seq' | 'reportCopies'>[]>();
  for (const message of found) {
    const copy = message.reportCopies?.find((one) => one.reportId === removal.reportId && one.tramoId === removal.tramoId);
    if (!copy) continue;
    // A done copy with no id (Portal's answer lost it, E2E 24/12) cannot leave Portal: refused, the chip stays.
    // Either refusal tells the bubbles again what they hold: the phone and the web already took the chip away.
    const kept = () => tell(chatId, members, { seq: message.seq, reportCopies: message.reportCopies ?? [] });
    if (copy.status === 'done' && !copy.photoId) return (kept(), refuse(409, 'no_photo_id', REPORT_PHOTO_NO_ID));
    const failed = copy.status === 'done' && copy.photoId ? await removeInPortal(asked, where, removal.reportId, copy.photoId) : null;
    if (failed) return (kept(), refuse(502, 'not_removed', failed));
    await dropCopy(chatId, members, message.seq, removal.reportId, removal.tramoId);
  }
  return { status: 200, body: { ok: true } };
}
