import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { isOfficeDocument } from '@lilachat/shared';
import { sendOfficePdf } from '../officePdfRoutes.js';
import { whatsappReader } from './clientWhatsapp.js';
import { mirrorFileOf } from './clientWhatsappGroup.js';

/**
 * `GET /api/workspaces/:id/clients/:clientId/whatsapp/files/:messageId/pdf` (José 29/12: a CAD file sent in the client
 * channel's WhatsApp tab should convert to PDF as in any chat). The PDF of a Word, Excel or plan the client's
 * WhatsApp group sent, to SEE it in the tab's viewer. The reader passes the tab's own check (an admin of the channel's
 * space; the group mirrored in a space of the same owner) and is never made a member of the mirror. Nothing is
 * posted: not in the mirror, not in the group and not in the channel, where the rest of the team does not read the
 * group. Same limit, cache and 202 as a chat's document (`sendOfficePdf`).
 */
const NOT_FOUND = 'Ese archivo no existe.';

export async function whatsappFilePdf(req: Request, res: Response): Promise<void> {
  const workspaceId = String(req.params.id);
  if (!Types.ObjectId.isValid(workspaceId)) return void res.status(404).json({ message: NOT_FOUND });
  const userId = new Types.ObjectId(req.session!.userId);
  const reader = await whatsappReader(workspaceId, String(req.params.clientId), userId);
  if ('refused' in reader) return void res.status(reader.refused.status).json(reader.refused.body);
  const media = await mirrorFileOf(new Types.ObjectId(workspaceId), reader.choices, String(req.params.messageId));
  if (!media?.url || !isOfficeDocument(media)) return void res.status(404).json({ message: NOT_FOUND });
  await sendOfficePdf(res, String(userId), { url: media.url, fileName: media.fileName, mime: media.mime, sizeBytes: media.sizeBytes });
}
