import { Router } from 'express';
import { Types } from 'mongoose';
import { LILA_TALK_COMMAND } from '@lilachat/shared';
import { asyncRoute, requireSession } from '../requireSession.js';
import { WorkspaceMemberModel } from '../workspaceModels.js';
import { developerAppClientIds } from './botApps.js';
import { directWith } from './botMessages.js';
import { sendMessage } from '../chatService.js';
import { avisarMensajeNuevo } from '../reparto.js';
import { BotAppModel, BotInstallationModel } from './botModels.js';
import type { ChatOfCommand } from './botCommands.js';

/**
 * Each person's own chat with Lila (José 17/12: «sí, usa la Lila de Agentes»): the 1:1 with agentes' Lila app of the
 * space that is open, pinned at the top of the list. What is written there goes as `/lila`, one call each like a
 * typed one, and her answer stays in the chat. Without Lila in the space there is no such chat: never Obrix's own.
 */
export type LilaChat = { chatId: string; appId: string; botUserId: string };

export async function lilaChatOf(spaceId: string, userId: Types.ObjectId): Promise<LilaChat | null> {
  if (!Types.ObjectId.isValid(spaceId)) return null;
  const [member, lila] = await Promise.all([
    WorkspaceMemberModel.exists({ workspaceId: spaceId, userId, status: 'active' }),
    BotAppModel.findOne({ clientId: { $in: developerAppClientIds() } }).select('_id').lean(),
  ]);
  const installation = member && lila ? await BotInstallationModel.findOne({ workspaceId: spaceId, appId: lila._id, revokedAt: { $exists: false } }).select('workspaceId botUserId').lean() : null;
  if (!installation || !lila) return null;
  return { chatId: String(await directWith(installation, userId)), appId: String(lila._id), botUserId: String(installation.botUserId) };
}

/** A `/lila` in the person's 1:1 with Lila: her answer is kept there as her message, only they are in it. */
export const keepsLilaAnswer = (chat: ChatOfCommand | null, command: string, botUserId: Types.ObjectId): boolean =>
  command === LILA_TALK_COMMAND && chat?.kind === 'direct' && chat.members.length === 2 && chat.members.some((member) => String(member.userId) === String(botUserId));

/**
 * The asker's line in that chat, stored by the server as their message before she is asked: the client sends only
 * the command, so the app never hears it a second time as `message.created` (one call, José 17/12).
 */
export async function keepAskerLine(chat: ChatOfCommand, userId: Types.ObjectId, runId: Types.ObjectId, text: string): Promise<void> {
  if (!text) return;
  const result = await sendMessage({ chatId: String(chat._id), senderId: userId, clientKey: `lila:${String(runId)}`, kind: 'text', body: text });
  await avisarMensajeNuevo(result.message, result.members);
}

export function buildLilaChatRouter(): Router {
  const router = Router();
  router.get('/workspaces/:id/lila-chat', requireSession, asyncRoute(async (req, res) => {
    const chat = await lilaChatOf(req.params.id!, req.session!.userId);
    if (!chat) return void res.status(404).json({ message: 'Lila no está en este espacio.' });
    res.json(chat);
  }));
  return router;
}
