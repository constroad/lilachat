import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createGunzip } from 'node:zlib';
import { Router, type Request, type Response } from 'express';
import { Types } from 'mongoose';
import { CAD_CARD_TEXT, CAD_PLAN_TEXT, isCadDocument, isOfficeDocument, OFFICE_PDF_TEXT, pdfNameOf } from '@lilachat/shared';
import { ChatModel, MessageModel, type Message } from './chatModels.js';
import type { MediaUploader } from './mediaClient.js';
import { defaultMediaUploader } from './localMediaUploader.js';
import { publishChatFile } from './mediaPublish.js';
import { headOf } from './mediaTus.js';
import { cadPlanOf, hasCachedPdf, hasCachedPlan, hasPlanThumb, officePdfOf, planThumbOf, type OfficePdfOutcome } from './officePdf/officePdfService.js';
import { asyncRoute, requireSession } from './requireSession.js';

/**
 * A chat's Word or Excel as a PDF (José 25/12), or its CAD plan (José 29/12), only for members of that chat:
 * - `GET /api/chats/:chatId/files/:seq/pdf` shows it (the APK's PDF viewer, the web's). While it converts it
 *   answers 202 with `Retry-After`, as Portal does for a quote: the viewer asks again by itself.
 * - `GET /api/chats/:chatId/files/:seq/plan` (José 29/12) gives a DWG's or DXF's plan model to the viewer, as
 *   gzipped JSON, with the same members-only check, limit, cache and 202.
 * - `POST` the same address posts the PDF in the chat, as a reply to the document, from whoever asked; never in a
 *   WhatsApp group's channel (409), where it would go to the client's group (José 29/12).
 * A secret chat never gets here: its files are sealed and the server cannot read them.
 */
const VIEW_WAIT_MS = 8000;
const RETRY_AFTER_S = '2';
const WINDOW_MS = 60_000;
const MAX_CONVERSIONS_PER_WINDOW = 10;
const MAX_CLIENT_KEY = 120;
const NOT_FOUND = 'Ese archivo no existe.';

type OfficeMessage = { chatId: string; seq: number; media: NonNullable<Message['media']>; hiloDe?: number; whatsappGroup: boolean };

const asked = new Map<string, number[]>();
/** Ten new conversions a minute per person; a copy already made does not count. */
function allowConversion(userId: string): boolean {
  const now = Date.now();
  const recent = (asked.get(userId) ?? []).filter((at) => now - at < WINDOW_MS);
  const fits = recent.length < MAX_CONVERSIONS_PER_WINDOW;
  if (fits) recent.push(now);
  asked.set(userId, recent);
  return fits;
}
export const resetOfficePdfLimits = (): void => asked.clear();

/** The document of that message, when the person is a member and it is an office document. */
async function officeMessageOf(req: Request): Promise<OfficeMessage | null> {
  const chatId = String(req.params.chatId);
  const seq = Number(req.params.seq);
  if (!Types.ObjectId.isValid(chatId) || !Number.isInteger(seq) || seq <= 0) return null;
  const chat = await ChatModel.findOne({ _id: chatId, 'members.userId': req.session!.userId }).select('encrypted whatsappId').lean<{ encrypted?: boolean; whatsappId?: string } | null>();
  if (!chat || chat.encrypted) return null;
  const message = await MessageModel.findOne({ chatId, seq, deletedAt: { $exists: false } }).select('media hiloDe').lean<Message | null>();
  const media = message?.media;
  if (!message || !media?.url || !isOfficeDocument(media)) return null;
  return { chatId, seq, media, whatsappGroup: Boolean(chat.whatsappId), ...(message.hiloDe ? { hiloDe: message.hiloDe } : {}) };
}

/** The file a PDF is made of: a chat message's, or one of the client's WhatsApp group (`clientWhatsappPdf.ts`). */
export type OfficePdfSource = { url: string; fileName?: string; mime?: string; sizeBytes?: number };
const sourceOf = (media: OfficeMessage['media']): OfficePdfSource => ({ url: media.url!, fileName: media.fileName, mime: media.mime, sizeBytes: media.sizeBytes });

/**
 * What is made of the file: its PDF, its plan model for the viewer, or its card's picture (José 29/12). The picture is
 * asked by every card on screen, not by a tap: it does not spend the person's conversions (`limited`), and still goes
 * through the one queue.
 */
type Product = 'pdf' | 'plan' | 'thumb';
const PRODUCTS = {
  pdf: { has: hasCachedPdf, make: officePdfOf, limited: true, preparing: OFFICE_PDF_TEXT.preparing, tooMany: 'Convertiste muchos documentos seguidos. Prueba en un minuto.' },
  plan: { has: hasCachedPlan, make: cadPlanOf, limited: true, preparing: CAD_PLAN_TEXT.preparing, tooMany: CAD_PLAN_TEXT.tooMany },
  thumb: { has: hasPlanThumb, make: planThumbOf, limited: false, preparing: CAD_CARD_TEXT.preparing, tooMany: CAD_PLAN_TEXT.tooMany },
} as const;

/**
 * The conversion, unless this person already started too many new ones this minute. Wrapped: an `async`
 * function returning the bare promise would wait for it, and the view could never answer 202.
 */
async function conversionFor(userId: string, source: OfficePdfSource, product: Product = 'pdf'): Promise<{ job: Promise<OfficePdfOutcome> } | null> {
  const { has, limited } = PRODUCTS[product];
  if (limited && !(await has(source.url)) && !allowConversion(userId)) return null;
  return { job: PRODUCTS[product].make(source) };
}

const tooMany = (res: Response, product: Product = 'pdf') => res.status(429).json({ message: PRODUCTS[product].tooMany });

/** The made file's path, or null once the answer went out: 429, 202 while it is still being made, or the failure. */
async function readyPathOf(res: Response, userId: string, source: OfficePdfSource, product: Product, viewWaitMs: number): Promise<string | null> {
  const conversion = await conversionFor(userId, source, product);
  if (!conversion) {
    tooMany(res, product);
    return null;
  }
  const outcome = await Promise.race([conversion.job, new Promise<null>((resolve) => setTimeout(() => resolve(null), viewWaitMs))]);
  if (!outcome) {
    res.setHeader('Retry-After', RETRY_AFTER_S);
    res.status(202).json({ message: PRODUCTS[product].preparing });
    return null;
  }
  if (outcome.ok) return outcome.path;
  res.status(outcome.status).json({ message: outcome.message });
  return null;
}

/**
 * Gives a plan's model to the viewer, with the same limit, cache and 202 for every place that offers it. The file is
 * kept gzipped and goes as it is; a client that does not take gzip gets it unpacked on the way.
 */
export async function sendCadPlan(res: Response, userId: string, source: OfficePdfSource, acceptsGzip: boolean, viewWaitMs = VIEW_WAIT_MS): Promise<void> {
  const ready = await readyPathOf(res, userId, source, 'plan', viewWaitMs);
  if (!ready) return;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.setHeader('Vary', 'Accept-Encoding');
  if (!acceptsGzip) return void createReadStream(ready).pipe(createGunzip()).pipe(res);
  res.setHeader('Content-Encoding', 'gzip');
  res.setHeader('Content-Length', String((await stat(ready)).size));
  createReadStream(ready).pipe(res);
}

/** Gives a plan card its picture and its AutoCAD (José 29/12), with the same cache and 202 as the plan. */
export async function sendCadThumb(res: Response, userId: string, source: OfficePdfSource, viewWaitMs = VIEW_WAIT_MS): Promise<void> {
  const ready = await readyPathOf(res, userId, source, 'thumb', viewWaitMs);
  if (!ready) return;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.setHeader('Content-Length', String((await stat(ready)).size));
  createReadStream(ready).pipe(res);
}

export const acceptsGzipOf = (req: Request): boolean => /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));

/** Shows the PDF of an office document or a plan, with the same limit, cache and 202 for every place that offers it. */
export async function sendOfficePdf(res: Response, userId: string, source: OfficePdfSource, viewWaitMs = VIEW_WAIT_MS): Promise<void> {
  const ready = await readyPathOf(res, userId, source, 'pdf', viewWaitMs);
  if (!ready) return;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(pdfNameOf(source.fileName))}`);
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.setHeader('Content-Length', String((await stat(ready)).size));
  createReadStream(ready).pipe(res);
}

async function showPlan(req: Request, res: Response, viewWaitMs: number): Promise<void> {
  const found = await officeMessageOf(req);
  if (!found || !isCadDocument(found.media)) return void res.status(404).json({ message: NOT_FOUND });
  await sendCadPlan(res, String(req.session!.userId), sourceOf(found.media), acceptsGzipOf(req), viewWaitMs);
}

async function showThumb(req: Request, res: Response, viewWaitMs: number): Promise<void> {
  const found = await officeMessageOf(req);
  if (!found || !isCadDocument(found.media)) return void res.status(404).json({ message: NOT_FOUND });
  await sendCadThumb(res, String(req.session!.userId), sourceOf(found.media), viewWaitMs);
}

async function showPdf(req: Request, res: Response, viewWaitMs: number): Promise<void> {
  const found = await officeMessageOf(req);
  if (!found) return void res.status(404).json({ message: NOT_FOUND });
  await sendOfficePdf(res, String(req.session!.userId), sourceOf(found.media), viewWaitMs);
}

async function postPdf(req: Request, res: Response, uploader: MediaUploader): Promise<void> {
  const clientKey = typeof req.body?.clientKey === 'string' ? req.body.clientKey.trim() : '';
  if (!clientKey || clientKey.length > MAX_CLIENT_KEY) return void res.status(400).json({ message: 'Faltan datos para convertir el documento.' });
  const found = await officeMessageOf(req);
  if (!found) return void res.status(404).json({ message: NOT_FOUND });
  // José 29/12: agentes sends what a person posts in a group's channel to the client's WhatsApp group.
  if (found.whatsappGroup) return void res.status(409).json({ message: OFFICE_PDF_TEXT.groupViewOnly });
  const conversion = await conversionFor(String(req.session!.userId), sourceOf(found.media));
  if (!conversion) return void tooMany(res);
  const outcome = await conversion.job;
  if (!outcome.ok) return void res.status(outcome.status).json({ message: outcome.message });
  const size = (await stat(outcome.path)).size;
  // In the document's thread when it was in one, and as its reply: the PDF sits under what it came from.
  const body = { chatId: found.chatId, clientKey, replyToSeq: found.seq, ...(found.hiloDe ? { hiloDe: found.hiloDe } : {}) };
  const file = { size, mimeType: 'application/pdf', fileName: pdfNameOf(found.media.fileName), head: () => headOf(outcome.path), source: { path: outcome.path } };
  const published = await publishChatFile({ body, userId: req.session!.userId, file, uploader });
  res.status(published.status).json(published.body);
}

/** `viewWaitMs`: how long a view waits for the conversion before answering 202 (shorter in the tests). */
export function buildOfficePdfRouter(uploader: MediaUploader = defaultMediaUploader(), viewWaitMs = VIEW_WAIT_MS): Router {
  const router = Router();
  router.get('/:chatId/files/:seq/pdf', requireSession, asyncRoute((req, res) => showPdf(req, res, viewWaitMs)));
  router.get('/:chatId/files/:seq/plan', requireSession, asyncRoute((req, res) => showPlan(req, res, viewWaitMs)));
  router.get('/:chatId/files/:seq/plan-thumb', requireSession, asyncRoute((req, res) => showThumb(req, res, viewWaitMs)));
  router.post('/:chatId/files/:seq/pdf', requireSession, asyncRoute((req, res) => postPdf(req, res, uploader)));
  return router;
}
