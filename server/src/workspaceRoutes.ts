import { answerShareInvite, channelPeople, endShare, listShareInvites, listShares, shareChannel } from './sharedChannels.js';
import { deleteWorkspace } from './workspaceDelete.js';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { Types } from 'mongoose';
import { asyncRoute, requireSession } from './requireSession.js';
import { crearLimiteDeIntentos } from './limiteDeIntentos.js';
import {
  addByPhone,
  createWorkspace,
  joinByCode,
  leaveWorkspace,
  listMembers,
  myWorkspaces,
  logoEditor,
  previewByCode,
  rejectRequest,
  setWorkspaceLogo,
  updateMember,
  updateWorkspace,
  WorkspaceError,
} from './workspaces.js';
import { createChannel, deleteChannel, joinChannel, listChannels } from './workspaceChannels.js';
import { acceptInvitation, emailInvitesOf, invitationsOf } from './workspaceEmailInvites.js';
import { type MediaUploader } from './mediaClient.js';
import { defaultMediaUploader } from './localMediaUploader.js';
import { multerDeAvatar, subirFotoRedonda } from './subirAvatar.js';
import multer from 'multer';
import { CUSTOM_EMOJI_MAX_BYTES, SITE_VISIT_SCREENS_READY } from '@lilachat/shared';
import { addCustomEmoji, listCustomEmojis, removeCustomEmoji } from './customEmojiCatalog.js';
import { clientRecords, listClients } from './bots/botClients.js';
import { clientAccount, clientReportEmbed, clientReportEmbedNew, clientReportPdf, clientServiceBilling, clientServiceDetail, clientServiceFiles } from './bots/clientFiles.js';
import { clientReportDraft, openReportForm } from './bots/clientReports.js';
import { saveToDrive } from './bots/driveSaves.js';
import { addPhotosToReport, removePhotosFromReport, reportPhotoTargets } from './bots/reportPhotoSaves.js';
import { clientWhatsapp, forwardToWhatsapp, writeToWhatsapp } from './bots/clientWhatsapp.js';
import { whatsappFilePdf, whatsappFilePlan, whatsappFileThumb } from './bots/clientWhatsappPdf.js';
import { saveUnloadOrder } from './bots/unloadOrder.js';
import { openVisitForm, siteVisitDraft, visitDoorOf } from './bots/siteVisitDoor.js';
import { dispatchDoorOf, runDispatchTool } from './bots/dispatchDoor.js';
import { receiveFormFile } from './bots/formFileUpload.js';
import { keepDispatchPhoto, readThermometer } from './bots/dispatchPhotos.js';
import { liftRestrictionsOfAdmin, listBillingViewers, listClientAccess, setBillingViewer, setClientAccess } from './bots/clientBillingViewers.js';

/** Tries of a code per person and minute: enough to fix a typo, not to guess codes. */
const CODE_TRIES_PER_MINUTE = 10;
const ONE_MINUTE_MS = 60_000;

export const me = (req: Request) => new Types.ObjectId(req.session!.userId);

/** A `WorkspaceError` becomes its status and message; anything else goes to Express. */
export function handled(handler: (req: Request, res: Response) => Promise<unknown>) {
  return asyncRoute(async (req: Request, res: Response, next: NextFunction) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (error instanceof WorkspaceError) return void res.status(error.status).json({ message: error.message });
      next(error);
    }
  });
}

/** Company spaces (E1, spec §66), mounted on `/api/workspaces`. */
export function buildWorkspaceRouter(uploader: MediaUploader = defaultMediaUploader()): Router {
  const router = Router();
  const codeTries = crearLimiteDeIntentos({ maximo: CODE_TRIES_PER_MINUTE, ventanaMs: ONE_MINUTE_MS });
  const limited = (req: Request, res: Response, next: NextFunction) =>
    codeTries.permitir(String(req.session!.userId)) ? next() : void res.status(429).json({ message: 'Demasiados intentos. Espera un minuto.' });
  router.use(requireSession);

  router.get('/', handled(async (req, res) => res.json({ workspaces: await myWorkspaces(me(req), req.query.incognito) })));
  router.post('/', handled(async (req, res) => res.status(201).json({ workspace: await createWorkspace(me(req), req.body ?? {}) })));
  router.get('/preview/:code', limited, handled(async (req, res) => res.json(await previewByCode(req.params.code))));
  router.post('/join', limited, handled(async (req, res) => res.json(await joinByCode(me(req), req.body?.code))));
  router.get('/invitations', handled(async (req, res) => res.json({ invitations: await invitationsOf(me(req)) })));
  router.post('/invitations/:id/accept', handled(async (req, res) => res.json(await acceptInvitation(req.params.id!, me(req)))));
  // The logo (design e1-12): an image, kept relative like every media and served absolute.
  // The camera stamp has its own (José 27/11: the round avatar in the app, the square one on the photos).
  for (const [path, field] of [['logo', 'logoUrl'], ['camera-logo', 'cameraLogoUrl']] as const) {
    router.post(`/:id/${path}`, multerDeAvatar.single('file'), handled(async (req, res) => {
      await logoEditor(req.params.id!, me(req));
      const upload = await subirFotoRedonda({ uploader, file: req.file, carpeta: `espacio-${req.params.id}`, nombrePorDefecto: 'logo.png', siNoEsImagen: 'El logo tiene que ser una imagen.' });
      if (!upload.ok) return res.status(upload.status).json({ message: upload.message });
      res.json({ workspace: await setWorkspaceLogo(req.params.id!, me(req), upload.url, field) });
    }));
    router.delete(`/:id/${path}`, handled(async (req, res) => res.json({ workspace: await setWorkspaceLogo(req.params.id!, me(req), null, field) })));
  }
  router.patch('/:id', handled(async (req, res) => res.json({ workspace: await updateWorkspace(req.params.id!, me(req), req.body ?? {}) })));
  // José 10/11: the owner deletes the space, typing its name.
  router.post('/:id/delete', handled(async (req, res) => {
    await deleteWorkspace(req.params.id!, me(req), req.body ?? {});
    res.json({ ok: true });
  }));
  router.post('/:id/leave', handled(async (req, res) => {
    await leaveWorkspace(req.params.id!, me(req));
    res.status(204).end();
  }));
  router.get('/:id/members', handled(async (req, res) => {
    const members = await listMembers(req.params.id!, me(req), req.query.status);
    // The emails waiting (22/10) sit next to the phones in «Invitados»; `listMembers` already checked the admin.
    const emails = req.query.status === 'invited' || req.query.status === 'all' ? await emailInvitesOf(new Types.ObjectId(req.params.id!)) : [];
    res.json({ members: [...members, ...emails] });
  }));
  // POST and DELETE `/:id/invites` live in `workspaceInviteRoutes.ts` (José 12/11: the email's sender is injected).
  router.post('/:id/members', handled(async (req, res) => res.status(201).json({ member: await addByPhone(req.params.id!, me(req), req.body ?? {}) })));
  router.delete('/:id/members/:memberId', handled(async (req, res) => {
    await rejectRequest(req.params.id!, me(req), req.params.memberId!);
    res.status(204).end();
  }));
  router.patch('/:id/members/:memberId', handled(async (req, res) => {
    const member = await updateMember(req.params.id!, me(req), req.params.memberId!, req.body ?? {});
    // José 30/10 night: an admin always sees every client channel whole.
    if (req.body?.role !== undefined) await liftRestrictionsOfAdmin(req.params.id!, req.params.memberId!);
    res.json({ member });
  }));
  router.get('/:id/clients', handled(async (req, res) => res.json({ clients: await listClients(req.params.id!, me(req)) })));
  router.get('/:id/clients/:clientId/records', handled(async (req, res) => {
    const found = await clientRecords(req.params.id!, req.params.clientId!, me(req));
    if ('error' in found) return res.status(found.status).json({ error: found.error, message: found.message });
    res.json(found);
  }));
  // Pending 121: the service's Drive on demand; a failure is still a 200 with «No se pudo traer el Drive» and the link.
  router.get('/:id/clients/:clientId/services/:serviceId/files', handled(async (req, res) => {
    const found = await clientServiceFiles(req.params.id!, req.params.clientId!, req.params.serviceId!, me(req));
    if ('error' in found) return res.status(found.status).json({ error: found.error, message: found.message });
    res.json(found.ok ? { files: found.files.files, drive_url: found.files.driveUrl, ...(found.files.folders ? { folders: found.files.folders } : {}) } : { error: 'drive_failed', message: found.message, drive_url: found.fallbackUrl });
  }));
  // José 30/10: the service's pedidos, despachos and informes on demand; a failure is a 200 with the message and Portal's link.
  router.get('/:id/clients/:clientId/services/:serviceId/detail', handled(async (req, res) => {
    const found = await clientServiceDetail(req.params.id!, req.params.clientId!, req.params.serviceId!, me(req));
    if ('error' in found) return res.status(found.status).json({ error: found.error, message: found.message });
    res.json(found.ok ? { detail: found.value } : { error: 'detail_failed', message: found.message, portal_url: found.fallbackUrl });
  }));
  // José 05/11: a service's collection opens from «Cuenta», only for whoever sees money.
  router.get('/:id/clients/:clientId/services/:serviceId/billing', handled(async (req, res) => {
    const found = await clientServiceBilling(req.params.id!, req.params.clientId!, req.params.serviceId!, me(req));
    if ('error' in found) return res.status(found.status).json({ error: found.error, message: found.message });
    res.json(found.ok ? { detail: found.value } : { error: 'billing_failed', message: found.message, portal_url: found.fallbackUrl });
  }));
  // agentes 30/10: a report's PDF, ready or generating; the app asks again after the wait.
  router.get('/:id/clients/:clientId/services/:serviceId/reports/:reportId/pdf', handled(async (req, res) => {
    const found = await clientReportPdf(req.params.id!, req.params.clientId!, req.params.serviceId!, req.params.reportId!, me(req), req.query.preview === '1');
    if ('error' in found) return res.status(found.status).json({ error: found.error, message: found.message });
    res.json(found.ok ? { pdf: found.value } : { error: 'report_pdf_failed', message: found.message });
  }));
  // Portal 11/11: its canvas editor framed on a wide window; the link carries its token in the fragment.
  router.get('/:id/clients/:clientId/services/:serviceId/reports/:reportId/embed', handled(async (req, res) => {
    const found = await clientReportEmbed(req.params.id!, req.params.clientId!, req.params.serviceId!, req.params.reportId!, me(req));
    if ('error' in found) return res.status(found.status).json({ error: found.error, message: found.message });
    res.json(found.ok ? { embed: found.value } : { error: 'report_embed_failed', message: found.message });
  }));
  // José 12/11: on the wide web a new report is born in Portal's editor, never in Lilachat's form.
  router.post('/:id/clients/:clientId/services/:serviceId/reports/embed', handled(async (req, res) => {
    const found = await clientReportEmbedNew(req.params.id!, req.params.clientId!, req.params.serviceId!, req.body, me(req));
    if ('error' in found) return res.status(found.status).json({ error: found.error, message: found.message });
    res.json(found.ok ? { embed: found.value } : { error: 'report_embed_failed', message: found.message });
  }));
  // José 05/11: a field report filled from the channel by sections (spec INFORMES-DESDE-LILACHAT). The document first…
  router.post('/:id/clients/:clientId/services/:serviceId/reports/draft', handled(async (req, res) => {
    const found = await clientReportDraft(req.params.id!, req.params.clientId!, req.params.serviceId!, me(req), req.body);
    if ('error' in found) return res.status(found.status).json({ error: found.error, message: found.message });
    res.json(found.ok ? { document: found.value } : { error: 'report_draft_failed', message: found.message });
  }));
  // …then each section, photo or «Publicar» is a form of the app, sent through the form routes.
  router.post('/:id/clients/:clientId/services/:serviceId/reports/forms', handled(async (req, res) => {
    const outcome = await openReportForm(req.params.id!, req.params.clientId!, req.params.serviceId!, me(req), req.body);
    if ('error' in outcome) return res.status(outcome.status).json({ error: outcome.error, message: outcome.message });
    res.json(outcome);
  }));
  // José 22/12: a photo, video or document of the client's channel kept in a service's Drive, or moved there.
  router.post('/:id/clients/:clientId/drive-saves', handled(async (req, res) => {
    const reply = await saveToDrive(req.params.id!, req.params.clientId!, me(req), req.body);
    res.status(reply.status).json(reply.body);
  }));
  // José 23/12: the client's WhatsApp group — the banner's Sí/No and the «WhatsApp» tab, admins write.
  // José 23/12: «Agregar al informe»: the service's drafts as the sheet lists them, then the chat's photos to one of them.
  router.get('/:id/clients/:clientId/services/:serviceId/report-photos', handled(async (req, res) => {
    const reply = await reportPhotoTargets(req.params.id!, req.params.clientId!, req.params.serviceId!, me(req));
    res.status(reply.status).json(reply.body);
  }));
  router.post('/:id/clients/:clientId/report-photos', handled(async (req, res) => {
    const reply = await addPhotosToReport(req.params.id!, req.params.clientId!, me(req), req.body);
    res.status(reply.status).json(reply.body);
  }));
  router.post('/:id/clients/:clientId/report-photos/remove', handled(async (req, res) => {
    const reply = await removePhotosFromReport(req.params.id!, req.params.clientId!, me(req), req.body);
    res.status(reply.status).json(reply.body);
  }));
  router.get('/:id/clients/:clientId/whatsapp', handled(async (req, res) => {
    const reply = await clientWhatsapp(req.params.id!, req.params.clientId!, me(req));
    res.status(reply.status).json(reply.body);
  }));
  // José 29/12: a Word, Excel or plan the client's group sent, seen as a PDF in the tab (only the tab's readers).
  router.get('/:id/clients/:clientId/whatsapp/files/:messageId/pdf', handled(whatsappFilePdf));
  router.get('/:id/clients/:clientId/whatsapp/files/:messageId/plan', handled(whatsappFilePlan));
  router.get('/:id/clients/:clientId/whatsapp/files/:messageId/plan-thumb', handled(whatsappFileThumb));
  router.post('/:id/clients/:clientId/whatsapp/forward', handled(async (req, res) => {
    const reply = await forwardToWhatsapp(req.params.id!, req.params.clientId!, me(req), req.body);
    res.status(reply.status).json(reply.body);
  }));
  router.post('/:id/clients/:clientId/whatsapp/messages', handled(async (req, res) => {
    const reply = await writeToWhatsapp(req.params.id!, req.params.clientId!, me(req), req.body);
    res.status(reply.status).json(reply.body);
  }));
  // José 20/11: the unloading order of a control de pista, kept here and shared by every device of the channel.
  router.put('/:id/clients/:clientId/services/:serviceId/reports/:reportId/unload-order', handled(async (req, res) => {
    const saved = await saveUnloadOrder(req.params.id!, req.params.clientId!, req.params.serviceId!, req.params.reportId!, me(req), req.body);
    if ('error' in saved) return res.status(saved.status).json({ error: saved.error, message: saved.message });
    res.json(saved);
  }));
  // José 13/11 (contract with agentes 14/11): a technical visit from its channel or the 1:1 with the app. The document…
  // Whether this chat is a visits door (the `visitas` topic's channel or the 1:1 with the app): no call to agentes.
  router.get('/:id/visits/door', handled(async (req, res) => {
    // José 14/11: the strip and its screen are not lv01–lv04 (the card in the reports channel). Hidden until rebuilt.
    res.json({ open: SITE_VISIT_SCREENS_READY && Boolean(await visitDoorOf(req.params.id!, req.query.chat_id, me(req))) });
  }));
  router.post('/:id/visits/draft', handled(async (req, res) => {
    const found = await siteVisitDraft(req.params.id!, me(req), req.body);
    if ('error' in found) return res.status(found.status).json({ error: found.error, message: found.message });
    res.json(found.ok ? { document: found.document, visits: found.visits } : { error: found.code ?? 'visit_draft_failed', message: found.message });
  }));
  // …then each section, point, photo ticket, «Terminar» or PDF is a form of the app, sent through the form routes.
  router.post('/:id/visits/forms', handled(async (req, res) => {
    const outcome = await openVisitForm(req.params.id!, me(req), req.body);
    if ('error' in outcome) return res.status(outcome.status).json({ error: outcome.error, message: outcome.message });
    res.json(outcome);
  }));
  // José 16/12: the plant's dispatches. Whether they are on here for this person, without asking agentes…
  router.get('/:id/dispatch/door', handled(async (req, res) => {
    res.json({ open: Boolean(await dispatchDoorOf(req.params.id!, req.query.chat_id, me(req))) });
  }));
  // …and each of Portal's tools, its permission checked again every time. A refusal is a 200 with its code.
  router.post('/:id/dispatch/tools', handled(async (req, res) => {
    const reply = await runDispatchTool(req.params.id!, me(req), req.body);
    if ('status' in reply) return res.status(reply.status).json({ error: reply.error, message: reply.message });
    res.set('Cache-Control', 'no-store').json(reply);
  }));
  // A photo that is not a unit's evidence: the one that starts the production, or the thermometer's to be read.
  router.post('/:id/dispatch/photo', receiveFormFile, handled(async (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'Falta la foto.' });
    const reply = await keepDispatchPhoto(req.params.id!, me(req), req.body, req.file);
    if ('status' in reply) return res.status(reply.status).json({ error: reply.error, message: reply.message });
    res.status(201).json(reply);
  }));
  // What the thermometer says: only a proposal, which the person confirms (agentes 16/12: 1 of 22 came wrong).
  router.post('/:id/dispatch/thermometer', handled(async (req, res) => {
    res.set('Cache-Control', 'no-store').json(await readThermometer(req.params.id!, me(req), req.body));
  }));
  // José 30/10 (design f-08): all the client's quotes and its orders on credit; a failure is a 200 with the message.
  router.get('/:id/clients/:clientId/account', handled(async (req, res) => {
    const found = await clientAccount(req.params.id!, req.params.clientId!, me(req));
    if ('error' in found) return res.status(found.status).json({ error: found.error, message: found.message });
    res.json(found.ok ? { account: found.value } : { error: 'account_failed', message: found.message, portal_url: found.fallbackUrl });
  }));
  // José 30/10: who else sees a client's collection, chosen by an admin per client channel.
  router.get('/:id/clients/:clientId/billing-viewers', handled(async (req, res) => res.json(await listBillingViewers(req.params.id!, req.params.clientId!, me(req)))));
  router.put('/:id/clients/:clientId/billing-viewers/:userId', handled(async (req, res) => res.json(await setBillingViewer(req.params.id!, req.params.clientId!, me(req), req.params.userId!, req.body ?? {}))));
  // José 30/10 night: who sees money and who only sees some tabs and stages of a client's channel.
  router.get('/:id/clients/:clientId/access', handled(async (req, res) => res.json(await listClientAccess(req.params.id!, req.params.clientId!, me(req)))));
  router.put('/:id/clients/:clientId/access/:userId', handled(async (req, res) => res.json(await setClientAccess(req.params.id!, req.params.clientId!, me(req), req.params.userId!, req.body ?? {}))));
  router.get('/:id/channels', handled(async (req, res) => res.json({ channels: await listChannels(req.params.id!, me(req)) })));
  router.post('/:id/channels', handled(async (req, res) => res.status(201).json({ channel: await createChannel(req.params.id!, me(req), req.body ?? {}) })));
  // Pending 19: the space's own emojis (designs c-06/c-07). Too big a file is a 400, not a 500.
  const emojiFile = multer({ storage: multer.memoryStorage(), limits: { fileSize: CUSTOM_EMOJI_MAX_BYTES } }).single('file');
  const emojiUpload = (req: Request, res: Response, next: NextFunction) =>
    emojiFile(req, res, (error: unknown) => {
      if (!error) return next();
      // Answered while the phone was still sending, the socket broke and it saw a network error instead of this.
      const refuse = () => void res.status(400).json({ message: 'La imagen tiene que ser PNG, WebP o GIF de hasta 256 KB.' });
      if (req.complete) return refuse();
      req.once('end', refuse);
      req.resume();
    });
  router.get('/:id/emojis', handled(async (req, res) => res.json({ emojis: await listCustomEmojis(req.params.id!, me(req)) })));
  router.post('/:id/emojis', emojiUpload, handled(async (req, res) => {
    res.status(201).json({ emoji: await addCustomEmoji({ workspaceId: req.params.id!, userId: me(req), name: req.body?.name, bytes: req.file?.buffer, uploader }) });
  }));
  router.delete('/:id/emojis/:emojiId', handled(async (req, res) => {
    await removeCustomEmoji(req.params.id!, me(req), req.params.emojiId!);
    res.status(204).end();
  }));
  // José 30/10: deleting a channel, for the space's admins.
  router.delete('/:id/channels/:chatId', handled(async (req, res) => {
    await deleteChannel(req.params.id!, me(req), req.params.chatId!);
    res.json({ ok: true });
  }));
  router.post('/:id/channels/:chatId/join', handled(async (req, res) => res.json({ channel: await joinChannel(req.params.id!, me(req), req.params.chatId!) })));
  // José 11/11: channels shared with other spaces, like Slack Connect (`sharedChannels.ts`).
  router.get('/:id/channels/:chatId/shares', handled(async (req, res) => res.json({ shares: await listShares(req.params.id!, me(req), req.params.chatId!) })));
  router.post('/:id/channels/:chatId/shares', handled(async (req, res) => res.status(201).json({ shares: await shareChannel(req.params.id!, me(req), req.params.chatId!, req.body?.workspaceId) })));
  router.delete('/:id/channels/:chatId/shares/:targetId', handled(async (req, res) => {
    await endShare(req.params.id!, me(req), req.params.chatId!, req.params.targetId!);
    res.json({ ok: true });
  }));
  router.get('/:id/channels/:chatId/people', handled(async (req, res) => res.json({ people: await channelPeople(req.params.id!, me(req), req.params.chatId!) })));
  router.get('/:id/share-invites', handled(async (req, res) => res.json({ invites: await listShareInvites(req.params.id!, me(req)) })));
  router.post('/:id/share-invites/:chatId', handled(async (req, res) => {
    await answerShareInvite(req.params.id!, me(req), req.params.chatId!, req.body?.accept === true);
    res.json({ ok: true });
  }));
  return router;
}
