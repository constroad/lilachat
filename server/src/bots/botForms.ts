import mongoose, { Types, type Model } from 'mongoose';
import { ACTION_KEY, FORM_PHOTO_MAX_BYTES, formFields, isAckBody, isDraftSubmit, photoHourLines, photoStampLines, submitChosen, timemarkOf, trueImageMime, validateFormReply, validateFormValues, type AppForm, type CommandOutcome, type CommandResponse, type CommandScope, type FormReplyCode, type FormField, type FormValues, type GeoPoint, type ShotLabel, type ZonePhotoLayer } from '@lilachat/shared';
import { ChatModel, MessageModel } from '../chatModels.js';
import { readMediaBytes, type UploadOutcome } from '../mediaClient.js';
import { defaultMediaUploader } from '../localMediaUploader.js';
import { callBotWebhook, isRestarting, recordLastDelivery } from './botEvents.js';
import { expectLateAnswer } from './lateAnswers.js';
import { commandAnswerTimeout, deliverResponse, recordRunFailure, restartingMessage, type Base, type ChatOfCommand, type CommandError } from './botCommands.js';
import { BotAppModel, BotCommandRunModel, BotInstallationModel, type BotCommandRun } from './botModels.js';
import { channelOf, personOf } from './botTriggers.js';
import { shrinkPhotoBuffer } from '../photoShrink.js';
import { pdfPagePhoto } from '../pdfThumbnail.js';
import { stampPhoto, stampTimemark } from './photoStamp.js';
import { spaceStampLogo } from './spaceStampLogo.js';
import { placeNameOf } from '../placeName.js';
import { placeOfShot } from './stampAsked.js';
import { signedFormFileUrl, verifyFileToken } from './botFiles.js';
import { readMessageThumbnail } from './botFileThumbnails.js';
import { photosAmong, placeOfStamp, signPhotoValues, type PhotoPlace, type PhotoSigner } from './formPhotoPlaces.js';

/**
 * App forms (R160, `specs/BOTS-API.spec.md` §c-ter; José, 23/10: mark
 * attendance with a selfie and the GPS, register material, measure a tank).
 * The app answered a command with a form; the person's photo goes to Lilachat
 * first and the app gets a signed address valid 15 minutes, on one fixed host
 * (Inframaq allows only that host, against SSRF). Sending the form is the
 * person's confirmation: the app hears `form.submitted`.
 */
export type FormFile = { _id: Types.ObjectId; runId: Types.ObjectId; userId: Types.ObjectId; url: string; mime: string; size: number; createdAt: Date } & PhotoPlace;
const fileSchema = new mongoose.Schema<FormFile>(
  {
    runId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, required: true },
    url: { type: String, required: true },
    mime: { type: String, required: true },
    size: { type: Number, required: true },
    // Where and when it was taken (José 13/11): the app places it on the report's sketch.
    point: { lat: Number, lng: Number, precision: Number },
    takenAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
// The record goes after a day; the address only lives 15 minutes anyway.
fileSchema.index({ createdAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });
export const FormFileModel: Model<FormFile> = (mongoose.models.FormFile as Model<FormFile>) ?? mongoose.model<FormFile>('FormFile', fileSchema);

/** The photos a form takes (agentes: JPEG, PNG, WEBP or HEIC, up to 10 MB). */
export const FORM_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];
const PDF_TYPE = 'application/pdf';
const PDF_HEAD = '%PDF-';
/** A PDF only where the form says it takes one (`x-accept`: a payment's voucher), and only when its bytes are one. */
const isPdfBytes = (buffer: Buffer): boolean => buffer.subarray(0, PDF_HEAD.length).toString('latin1') === PDF_HEAD;
const isFormPdf = (form: AppForm, file: { mimetype: string; buffer: Buffer }): boolean =>
  file.mimetype === PDF_TYPE && isPdfBytes(file.buffer) && formFields(form).some((field) => field.kind === 'photo' && field.pdf);
const isId = (value: unknown): value is string => typeof value === 'string' && Types.ObjectId.isValid(value);
const fail = (status: CommandError['status'] | 422, error: string, message: string) => ({ status, error, message });

type Upload = (params: { chatId: string; fileName: string; mimeType: string; bytes: Buffer }) => Promise<UploadOutcome>;
let upload: Upload = (params) => defaultMediaUploader().upload({ ...params, kind: params.mimeType === PDF_TYPE ? 'file' : 'image' });
let read: (url: string) => Promise<Buffer | null> = readMediaBytes;
let pagePhoto: (bytes: Buffer) => Promise<Buffer | null> = pdfPagePhoto;

/** Tests keep the photos in memory, and draw a PDF's page without pdf.js. */
export function configureFormFiles(deps: { upload?: Upload; read?: (url: string) => Promise<Buffer | null>; pagePhoto?: (bytes: Buffer) => Promise<Buffer | null> }): void {
  if (deps.upload) upload = deps.upload;
  if (deps.read) read = deps.read;
  if (deps.pagePhoto) pagePhoto = deps.pagePhoto;
}

/** The file behind a signed address (`botFiles.ts`): a form's photo, a chat file not deleted since or a chat PDF's page 1; 404 for a bad one, 410 once it expired. */
export async function readSignedFile(token: string): Promise<{ bytes: Buffer; mime: string } | { status: 404 | 410 }> {
  const signed = verifyFileToken(token);
  if ('status' in signed) return signed;
  if (signed.kind === 'thumbnail') return (await readMessageThumbnail(signed.id, read)) ?? { status: 404 };
  const file = signed.kind === 'form'
    ? await FormFileModel.findById(signed.id).select('url mime').lean()
    : (await MessageModel.findOne({ _id: signed.id, deletedAt: { $exists: false } }).select('media').lean())?.media;
  const bytes = file?.url ? await read(file.url) : null;
  // Served with the type of its bytes: files stored before 14/11 can carry a wrong image label.
  return file && bytes ? { bytes, mime: trueImageMime(file.mime ?? 'application/octet-stream', bytes) } : { status: 404 };
}

/** The asker's open form, or why not: in its chat, or in the space when it came from the ⚡. */
export async function openRun(userId: Types.ObjectId, scope: CommandScope, commandId: string) {
  const where = 'chatId' in scope ? (isId(scope.chatId) ? { chatId: scope.chatId } : null) : isId(scope.workspaceId) ? { workspaceId: scope.workspaceId, chatId: { $exists: false } } : null;
  if (!where || !isId(commandId)) return fail(404, 'command_not_found', 'Ese formulario no existe.');
  const run = await BotCommandRunModel.findOne({ _id: commandId, userId, ...where }).lean();
  if (!run) return fail(404, 'command_not_found', 'Ese formulario no existe o no es tuyo.');
  if (run.expiresAt.getTime() <= Date.now()) return fail(410, 'command_expired', 'Pasaron más de 15 minutos: vuelve a abrir el formulario.');
  if (!run.form) return fail(409, 'no_form', 'Ese comando no pidió un formulario.');
  return run;
}

/** A signing brings the place the form has; a camera photo only asks for the hour (José 06/11: tank and materials). */
export type PhotoStampAsked = { location?: GeoPoint; hourOnly?: true; /** A photo of the gallery: its own date, not the upload's. */ takenAt?: Date; /** The phone geocoder's address for a camera shot (José 18/11). */ place?: string; /** The report camera's Timemark-like stamp (José 12/11), with the space's logo when asked. */ timemark?: { logo: boolean; /** An AR zone's photo: each side's meters (José 15/11). */ labels?: ShotLabel[]; panel?: string[]; /** José 22/12: the zone as a layer (outline always, meters outside, coordinates), with its switches. */ zone?: ZonePhotoLayer } };

async function stampLinesOf({ location, hourOnly, takenAt }: PhotoStampAsked): Promise<readonly string[]> {
  const at = takenAt ?? new Date();
  if (hourOnly || (takenAt && !location)) return photoHourLines({ at });
  const place = location ? await placeNameOf(location) : null;
  return photoStampLines({ at, ...(location ? { location } : {}), place });
}

/** The space a form's photo belongs to: the ⚡'s own, or the one of the chat it was opened in. */
type SpaceOfRun = () => Promise<Types.ObjectId | undefined>;
const spaceOfRun = (run: { workspaceId?: Types.ObjectId | null; chatId?: Types.ObjectId | null }): SpaceOfRun => async () =>
  run.workspaceId ?? (run.chatId ? ((await ChatModel.findById(run.chatId).select('workspaceId').lean())?.workspaceId ?? undefined) : undefined);

/** The camera's stamp with the server's hour: what the camera showed live, the logo only when its chip was on. */
async function burnTimemark(bytes: Buffer, stamp: PhotoStampAsked, spaceOf: SpaceOfRun) {
  const place = await placeOfShot(stamp);
  const logo = stamp.timemark?.logo ? await spaceStampLogo(await spaceOf()) : null;
  return stampTimemark(bytes, timemarkOf({ at: stamp.takenAt ?? new Date(), point: stamp.location ?? null, place }), logo);
}

/** The server burns ITS hour into the photo (pending 94); a photo it cannot read goes as it came. */
async function stamped(file: { originalname: string; mimetype: string; buffer: Buffer }, stamp: PhotoStampAsked, spaceOf: SpaceOfRun = async () => undefined): Promise<{ fileName: string; mimeType: string; bytes: Buffer }> {
  try {
    const photo = stamp.timemark ? await burnTimemark(file.buffer, stamp, spaceOf) : await stampPhoto(file.buffer, await stampLinesOf(stamp));
    console.log(`[forms] foto sellada ${photo.log}`);
    return { fileName: file.originalname.replace(/\.\w+$/, '') + '.jpg', mimeType: photo.mimeType, bytes: photo.bytes };
  } catch (error) {
    console.error('[bots] no se pudo sellar la foto, va sin sello:', error instanceof Error ? error.message : error);
    return { fileName: file.originalname, mimeType: file.mimetype, bytes: file.buffer };
  }
}

const HEIC = /^image\/hei[cf]$/;

/**
 * Portal's standard (28/10): a photo of 1 MB or more goes through the ladder,
 * a lighter one as it came. A HEIC always turns JPEG: Portal and Drive do not
 * show it. A file sharp cannot read goes as it came, the photo is not lost.
 */
async function shrunk(file: { originalname: string; mimetype: string; buffer: Buffer }): Promise<{ fileName: string; mimeType: string; bytes: Buffer }> {
  const photo = await shrinkPhotoBuffer({ bytes: file.buffer, mimeType: file.mimetype, fileName: file.originalname }, { force: HEIC.test(file.mimetype) });
  if (!photo) {
    console.log(`[forms] foto de ${Math.round(file.buffer.length / 1024)} KB, va como llegó`);
    return { fileName: file.originalname, mimeType: file.mimetype, bytes: file.buffer };
  }
  console.log(`[forms] foto ${photo.log}`);
  return { fileName: photo.fileName, mimeType: photo.mimeType, bytes: photo.bytes };
}

/** The address of where the person stands, for the camera of an open form. */
export async function formPlace(userId: Types.ObjectId, scope: CommandScope, commandId: string, point: GeoPoint) {
  const run = await openRun(userId, scope, commandId);
  if ('error' in run) return run;
  return { place: await placeNameOf(point) };
}

/**
 * A report photo goes on to Portal, which stamps it unless the run says Lilachat did (`selloLilachat`,
 * only on the tool that declares it). Burning ours too would put two stamps on it (José 12/11).
 */
export function portalStampsIt(context: Record<string, unknown> | undefined, stamp: PhotoStampAsked | undefined): boolean {
  return Boolean(stamp?.timemark && context?.informeId && context.selloLilachat !== true);
}

type PhotoFile = { originalname: string; mimetype: string; size: number; buffer: Buffer };
/** A photo an app reads by its signed address: a form's, or another screen's (`owner`: what it belongs to; `folder`: the chat or the space). `pdf`: a checked PDF, kept as it came. */
export async function keepSignedPhoto(userId: Types.ObjectId, place: { owner: Types.ObjectId; folder: string; spaceOf: SpaceOfRun }, file: PhotoFile, { pdf = false, ...stamps }: { pdf?: boolean; burn?: PhotoStampAsked; taken?: PhotoStampAsked }): Promise<{ fileId: string } | ReturnType<typeof fail>> {
  if ((!pdf && !FORM_PHOTO_TYPES.includes(file.mimetype)) || file.size > FORM_PHOTO_MAX_BYTES) return fail(400, 'invalid_photo', 'La foto va en JPEG, PNG, WEBP o HEIC, hasta 10 MB.');
  const photo = pdf ? { fileName: file.originalname, mimeType: PDF_TYPE, bytes: file.buffer } : stamps.burn ? await stamped(file, stamps.burn, place.spaceOf) : await shrunk(file);
  const uploaded = await upload({ chatId: place.folder, ...photo });
  if (!uploaded.ok) return fail(409, 'upload_failed', 'No se pudo guardar la foto. Inténtalo de nuevo.');
  const stored = await FormFileModel.create({ runId: place.owner, userId, url: uploaded.media.url, mime: photo.mimeType, size: photo.bytes.length, ...placeOfStamp(stamps.taken) });
  return { fileId: String(stored._id) };
}

/**
 * A PDF voucher where the form takes only photos (Portal's expense; José 22/12: «el voucher en foto o archivo pdf»): the
 * photo of its first page, which the app reads and keeps like any other. One that does not open stays as it came, and is refused.
 */
async function asFormFile(form: AppForm, file: PhotoFile): Promise<PhotoFile> {
  if (file.mimetype !== PDF_TYPE || !isPdfBytes(file.buffer) || isFormPdf(form, file)) return file;
  const page = await pagePhoto(file.buffer);
  return page ? { originalname: `${file.originalname.replace(/\.pdf$/i, '')}.jpg`, mimetype: 'image/jpeg', size: page.length, buffer: page } : file;
}

export async function storeFormPhoto(userId: Types.ObjectId, scope: CommandScope, commandId: string, sent: PhotoFile, stamp?: PhotoStampAsked): Promise<{ fileId: string } | ReturnType<typeof fail>> {
  const run = await openRun(userId, scope, commandId);
  if ('error' in run) return run;
  const burn = portalStampsIt(run.context, stamp) ? undefined : stamp;
  const file = await asFormFile(run.form!, sent);
  // The media folder is the chat's, or the space's for the ⚡.
  return keepSignedPhoto(userId, { owner: run._id, folder: String(run.chatId ?? run.workspaceId), spaceOf: spaceOfRun(run) }, file, { pdf: isFormPdf(run.form!, file), ...(burn ? { burn } : {}), ...(stamp ? { taken: stamp } : {}) });
}

type SignedRun = Pick<BotCommandRun, '_id' | 'photosSignedAt' | 'keyed'>;
/** Under the 15 minutes the address lives, with time left for the app to download. */
const SIGNED_REUSE_MS = 8 * 60_000;

/**
 * When the photos of this form were first signed. A resend signs with the same instant, so the
 * address does not change: the app saves once per command AND values, and a new address was a
 * second expense (16/12). The run lasts as long as the address, so it never expires before it.
 */
async function photosSignedAt(run: SignedRun): Promise<number> {
  const at = run.photosSignedAt?.getTime();
  // A send of the queue can go hours later: the app would get a dead address. Its write is known by the run, not by the photo.
  const stale = run.keyed === true && at !== undefined && Date.now() - at > SIGNED_REUSE_MS;
  if (at !== undefined && !stale) return at;
  const _id = run._id;
  if (stale) await BotCommandRunModel.updateOne({ _id }, { $unset: { photosSignedAt: 1 } });
  await BotCommandRunModel.updateOne({ _id, photosSignedAt: { $exists: false } }, { $set: { photosSignedAt: new Date() } });
  const signed = await BotCommandRunModel.findById(_id).select('photosSignedAt').lean();
  return (signed?.photosSignedAt ?? new Date()).getTime();
}

/**
 * A photo field carries the id of a photo of THIS form; it goes to the app as
 * its signed address, and where and when it was taken apart (José 13/11). One
 * read for all the form's files.
 */
async function withSignedPhotos(run: SignedRun, fields: readonly FormField[], raw: Record<string, unknown>) {
  const files = await FormFileModel.find({ runId: run._id }).select('_id point takenAt').lean();
  const signedAt = files.length ? await photosSignedAt(run) : 0;
  const byId = new Map(files.map((file) => [String(file._id), file]));
  const sign: PhotoSigner = (fileId) => {
    const file = isId(fileId) ? byId.get(fileId) : undefined;
    return file ? { url: signedFormFileUrl(String(file._id), signedAt), ...(file.point?.lat !== undefined ? { point: file.point } : {}), ...(file.takenAt ? { takenAt: file.takenAt } : {}) } : null;
  };
  return signPhotoValues(fields, raw, sign);
}

/** 429: agentes' «too many calls» (06/11), with its code and the seconds to wait, so the report queue waits instead of refusing. */
export type FormOutcome = CommandOutcome | { status: 422 | 429; errors: Record<string, string>; code?: FormReplyCode; retryAfterS?: number };
type OpenRun = Exclude<Awaited<ReturnType<typeof openRun>>, ReturnType<typeof fail>>;

/** Who a form talks to: the installation, its chat, the asker as the app sees them; 410 once the app is gone. */
export async function formParty(run: OpenRun, commandId: string) {
  const [installation, chat] = await Promise.all([
    BotInstallationModel.findOne({ _id: run.installationId, revokedAt: { $exists: false } }).lean(),
    run.chatId ? ChatModel.findById(run.chatId).select('_id kind name channel workspaceId members.userId').lean<ChatOfCommand | null>() : null,
  ]);
  const user = await personOf(run.userId, installation?.grantedScopes);
  const app = installation ? await BotAppModel.findById(installation.appId).select('name webhookUrl').lean() : null;
  if (!installation || !app || (run.chatId && !chat)) return fail(410, 'app_uninstalled', 'La app ya no está instalada en este espacio.');
  const base: Base = { commandId, appId: String(app._id), appName: app.name };
  return { installation, chat, user, app, base };
}

/** `photos` beside `values` only when a photo is still among the answers (an app that does not read it sees nothing new). */
const photosOf = (photos: ReturnType<typeof photosAmong>, values: FormValues) => {
  const sent = photosAmong(photos, values);
  return sent.length ? { photos: sent } : {};
};

/** Agentes knows a `command_id` for 30 days from its first try (17/12); past them a resend would write again. */
export const KEYED_SEND_TTL_MS = 29 * 24 * 60 * 60_000;
const CLOSE_FORM = { $inc: { responses: 1 }, $set: { formAnswered: true }, $unset: { form: 1 } } as const;

/** The reply of a sent form got lost and the person tapped again (16/12): the app already saved it, so it is not called twice. */
export async function answeredBefore(userId: Types.ObjectId, commandId: string): Promise<FormOutcome | null> {
  const run = await BotCommandRunModel.findOne({ _id: commandId, userId, formAnswered: true, form: { $exists: false } }).lean();
  const party = run ? await formParty(run, commandId) : null;
  if (!run || !party || 'error' in party) return null;
  return run.answer ? { ...party.base, outcome: 'ephemeral', response: { responseType: 'ephemeral', ...run.answer } as CommandResponse } : { ...party.base, outcome: 'posted' };
}

const RESENDS = 3;
const RESEND_WAIT_S = { min: 1, max: 5 };
const MS_PER_S = 1000;
let pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Tests do not wait between the sends of a form still being saved. */
export function configureForms(deps: { pause: (ms: number) => Promise<void> }): void {
  pause = deps.pause;
}

/** Seconds to wait when the app says the same form is still being saved; null when it says anything else. */
function stillSavingFor(reply: Awaited<ReturnType<typeof callBotWebhook>>): number | null {
  const judged = reply.status !== null && reply.status < 400 ? validateFormReply(reply.body) : null;
  if (!judged?.ok || !('errors' in judged) || judged.code !== 'submit_in_progress') return null;
  return Math.min(RESEND_WAIT_S.max, Math.max(RESEND_WAIT_S.min, judged.retryAfterS ?? RESEND_WAIT_S.min));
}

/**
 * The same form is still being saved by an earlier send (agentes 16/12): the very same event goes
 * again and brings the first result. Safe because the app writes once per command and values.
 */
async function sendUntilSaved(send: () => ReturnType<typeof callBotWebhook>): ReturnType<typeof callBotWebhook> {
  let reply = await send();
  for (let resend = 0; resend < RESENDS; resend += 1) {
    const seconds = stillSavingFor(reply);
    if (seconds === null) return reply;
    await pause(seconds * MS_PER_S);
    reply = await send();
  }
  return reply;
}

/** From here the app may have it: the phone can ask again with its key for as long as agentes remembers it. */
async function noteSubmit(run: Pick<BotCommandRun, '_id' | 'keyed'>): Promise<void> {
  if (run.keyed) await BotCommandRunModel.updateOne({ _id: run._id }, { $set: { submittedAt: new Date(), expiresAt: new Date(Date.now() + KEYED_SEND_TTL_MS) } });
}

/** Who and where of a field report's section or a visit's write, beside the answers. */
const servedOf = (run: OpenRun) => (run.service ? { client_id: run.service.clientId, service_id: run.service.serviceId } : run.visit ? { channel_id: run.visit.channelId, place: run.visit.place } : {});

export async function submitForm(userId: Types.ObjectId, scope: CommandScope, commandId: string, raw: unknown, doneAt: string | null = null): Promise<FormOutcome | ReturnType<typeof fail>> {
  const run = await openRun(userId, scope, commandId);
  if ('error' in run) return (run.error === 'no_form' ? await answeredBefore(userId, commandId) : null) ?? run;
  const fields = formFields(run.form!);
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const { values, photos } = await withSignedPhotos(run, fields, input);
  // The button pressed (agentes 13/11): only one the form declared; none or another is the first, the strict one. A draft saves what is filled.
  const action = submitChosen(run.form!.submits, input[ACTION_KEY]);
  // A signing takes the place of NOW (José, 24/10): a reading the phone kept is refused.
  const checked = validateFormValues(fields, values, { requireFresh: true, draft: isDraftSubmit(action) });
  if (!checked.ok) return { status: 422, errors: checked.errors };
  const party = await formParty(run, commandId);
  if ('error' in party) return party;
  const { installation, chat, user, app, base } = party;
  // Open before calling the app: its late answer can land before the webhook returns.
  const late = expectLateAnswer(commandId);
  try {
    // A field report's section (05/11): the server's context rides with the answers, and the checked service beside them.
    const values = { ...(checked.values as FormValues), ...(run.context ?? {}), ...(action ? { [ACTION_KEY]: action.id } : {}) };
    const event = { form_id: run.form!.id, command_id: commandId, values, ...photosOf(photos, values), ...servedOf(run), channel: chat ? channelOf(chat) : null, user, ...(doneAt ? { done_at: doneAt } : {}) };
    await noteSubmit(run);
    const reply = await sendUntilSaved(() => callBotWebhook({ ...installation, webhookUrl: app.webhookUrl }, 'form.submitted', event, commandAnswerTimeout()));
    const outcome = await answerOf(reply, { installation, run, chat, base });
    return 'outcome' in outcome && outcome.outcome === 'pending' ? ((await late.within()) ?? outcome) : outcome;
  } finally {
    late.cancel();
  }
}

/** The app already showed the result, in the card that opened this form (agentes, 05/11): `text` is only for servers before this. */
const reportsNothing = (reply: Awaited<ReturnType<typeof callBotWebhook>>) => reply.status !== null && reply.status < 400 && (reply.body as { nothing_to_report?: unknown } | null)?.nothing_to_report === true;

/** What the app said: its errors keep the form open; a slow or empty answer leaves it «enviando» until `/respond`. */
async function answerOf(reply: Awaited<ReturnType<typeof callBotWebhook>>, ctx: { installation: Parameters<typeof deliverResponse>[0]; run: Parameters<typeof deliverResponse>[1]; chat: ChatOfCommand | null; base: Base }): Promise<FormOutcome> {
  if (reportsNothing(reply)) {
    recordLastDelivery(ctx.installation._id, { ok: true });
    await BotCommandRunModel.updateOne({ _id: ctx.run._id }, CLOSE_FORM);
    return { ...ctx.base, outcome: 'posted' };
  }
  // A timeout, or a body that only acknowledges: the answer comes by /respond.
  if (reply.error === 'timeout' || (reply.status !== null && reply.status < 400 && isAckBody(reply.body))) return { ...ctx.base, outcome: 'pending' };
  const judged = reply.status !== null && reply.status < 400 ? validateFormReply(reply.body) : { ok: false as const, message: reply.error ?? 'Sin respuesta' };
  recordLastDelivery(ctx.installation._id, judged.ok ? { ok: true } : { ok: false, error: `form.submitted: ${judged.message}` });
  if (!judged.ok) {
    recordRunFailure(ctx.base.commandId, `form.submitted: ${judged.message}`);
    return { ...ctx.base, outcome: 'failed', message: isRestarting(reply) ? restartingMessage(ctx.base.appName) : `${ctx.base.appName} no pudo responder.` };
  }
  // Still being saved after the tries: «Enviando…», and after a while «revisa antes de volver a enviarlo»; nobody says it failed.
  if ('errors' in judged && judged.code === 'submit_in_progress') return { ...ctx.base, outcome: 'pending' };
  if ('errors' in judged) {
    // Refused for sure: opened again, its lists are asked again.
    if (judged.code !== 'unconfirmed') await BotCommandRunModel.updateOne({ _id: ctx.run._id }, { $unset: { submittedAt: 1 } });
    return { status: judged.code === 'rate_limited' ? 429 : 422, errors: judged.errors, ...(judged.code ? { code: judged.code } : {}), ...(judged.retryAfterS ? { retryAfterS: judged.retryAfterS } : {}) };
  }
  await BotCommandRunModel.updateOne({ _id: ctx.run._id }, CLOSE_FORM);
  return deliverResponse(ctx.installation, ctx.run, ctx.chat, judged.response, ctx.base);
}
