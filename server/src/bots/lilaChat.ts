import { Router } from 'express';
import { Types } from 'mongoose';
import { ASSISTANT_ALIAS, isAssistantCommand, LILA_TALK_COMMAND } from '@lilachat/shared';
import { asyncRoute, requireSession } from '../requireSession.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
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

/**
 * The app that is Lila in this space: of its live installations, the ones answering `/lila` that are agentes' own
 * developer app or an app it created (`ownerAppId`, like Inframaq's or Portal's, 18/12). The developer app wins;
 * among the created ones, the oldest installation, then the lowest id: the same chat every time. Never Obrix's own Lila.
 */
async function lilaInstallationOf(spaceId: string): Promise<{ appId: Types.ObjectId; installation: { workspaceId: Types.ObjectId; botUserId: Types.ObjectId } } | null> {
  const [installations, developers] = await Promise.all([
    BotInstallationModel.find({ workspaceId: spaceId, revokedAt: { $exists: false } }).select('appId workspaceId botUserId createdAt').sort({ createdAt: 1, _id: 1 }).lean(),
    BotAppModel.find({ clientId: { $in: developerAppClientIds() } }).select('_id').lean(),
  ]);
  if (!installations.length || !developers.length) return null;
  const developerIds = developers.map((app) => app._id);
  const apps = await BotAppModel.find({ _id: { $in: installations.map((entry) => entry.appId) }, 'commands.command': { $in: [LILA_TALK_COMMAND, ASSISTANT_ALIAS] }, $or: [{ _id: { $in: developerIds } }, { ownerAppId: { $in: developerIds } }] }).select('_id').lean();
  const lilas = new Set(apps.map((app) => String(app._id)));
  const isDeveloper = (appId: Types.ObjectId) => developerIds.some((id) => String(id) === String(appId));
  const chosen = installations.find((entry) => lilas.has(String(entry.appId)) && isDeveloper(entry.appId)) ?? installations.find((entry) => lilas.has(String(entry.appId)));
  return chosen ? { appId: chosen.appId, installation: chosen } : null;
}

/** The space's switch (José 18/12): the assistant costs and nobody pays yet, so only where an admin turned it on. */
export async function lilaChatOn(spaceId: string | Types.ObjectId): Promise<boolean> {
  return Boolean(await WorkspaceModel.exists({ _id: spaceId, lilaChat: true }));
}

export async function lilaChatOf(spaceId: string, userId: Types.ObjectId): Promise<LilaChat | null> {
  if (!Types.ObjectId.isValid(spaceId)) return null;
  const [member, on, lila] = await Promise.all([WorkspaceMemberModel.exists({ workspaceId: spaceId, userId, status: 'active' }), lilaChatOn(spaceId), lilaInstallationOf(spaceId)]);
  if (!member || !on || !lila) return null;
  return { chatId: String(await directWith(lila.installation, userId)), appId: String(lila.appId), botUserId: String(lila.installation.botUserId) };
}

/** A `/lila` in the person's 1:1 with Lila: her answer is kept there as her message, only they are in it. */
export const keepsLilaAnswer = (chat: ChatOfCommand | null, command: string, botUserId: Types.ObjectId): boolean =>
  isAssistantCommand(command) && chat?.kind === 'direct' && chat.members.length === 2 && chat.members.some((member) => String(member.userId) === String(botUserId));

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
    if (!chat) return void res.status(404).json({ message: 'Obrix no está activo en este espacio.' });
    res.json(chat);
  }));
  return router;
}
