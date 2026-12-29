import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { isCadDocument, isOfficeDocument } from '@lilachat/shared';
import { acceptsGzipOf, sendCadPlan, sendCadThumb, sendOfficePdf, type OfficePdfSource } from '../officePdfRoutes.js';
import { whatsappReader } from './clientWhatsapp.js';
import { mirrorFileOf } from './clientWhatsappGroup.js';

/**
 * `GET /api/workspaces/:id/clients/:clientId/whatsapp/files/:messageId/pdf` (José 29/12: a CAD file sent in the client
 * channel's WhatsApp tab should convert to PDF as in any chat). The PDF of a Word, Excel or plan the client's
 * WhatsApp group sent, to SEE it in the tab's viewer. The reader passes the tab's own check (an admin of the channel's
 * space; the group mirrored in a space of the same owner) and is never made a member of the mirror. Nothing is
 * posted: not in the mirror, not in the group and not in the channel, where the rest of the team does not read the
 * group. Same limit, cache and 202 as a chat's document (`sendOfficePdf`).
 * `…/plan-thumb` (José 29/12) gives the card's picture and AutoCAD, with the same check (`sendCadThumb`).
 * `…/plan` (José 29/12) gives a DWG's or DXF's plan model to the tab's plan viewer, with the same check (`sendCadPlan`).
 */
const NOT_FOUND = 'Ese archivo no existe.';

/** The group's file behind the tab's check, or null once a refusal went out. */
async function groupFileOf(req: Request, res: Response, accepts: (media: { mime?: string; fileName?: string }) => boolean): Promise<{ userId: string; source: OfficePdfSource } | null> {
  const workspaceId = String(req.params.id);
  if (!Types.ObjectId.isValid(workspaceId)) {
    res.status(404).json({ message: NOT_FOUND });
    return null;
  }
  const userId = new Types.ObjectId(req.session!.userId);
  const reader = await whatsappReader(workspaceId, String(req.params.clientId), userId);
  if ('refused' in reader) {
    res.status(reader.refused.status).json(reader.refused.body);
    return null;
  }
  const media = await mirrorFileOf(new Types.ObjectId(workspaceId), reader.choices, String(req.params.messageId));
  if (!media?.url || !accepts(media)) {
    res.status(404).json({ message: NOT_FOUND });
    return null;
  }
  return { userId: String(userId), source: { url: media.url, fileName: media.fileName, mime: media.mime, sizeBytes: media.sizeBytes } };
}

export async function whatsappFilePdf(req: Request, res: Response): Promise<void> {
  const found = await groupFileOf(req, res, isOfficeDocument);
  if (found) await sendOfficePdf(res, found.userId, found.source);
}

export async function whatsappFilePlan(req: Request, res: Response): Promise<void> {
  const found = await groupFileOf(req, res, isCadDocument);
  if (found) await sendCadPlan(res, found.userId, found.source, acceptsGzipOf(req));
}

export async function whatsappFileThumb(req: Request, res: Response): Promise<void> {
  const found = await groupFileOf(req, res, isCadDocument);
  if (found) await sendCadThumb(res, found.userId, found.source);
}
