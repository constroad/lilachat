import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { requestsNoticeTag } from '@lilachat/shared';
import { previewHiddenFor } from './pushPreview.js';
import { pushPlainNotice } from './pushService.js';
import { UserModel } from './models.js';
import { WorkspaceMemberModel, WorkspaceModel } from './workspaceModels.js';

/** Asking, withdrawing and asking again does not fill the admins' phones: one notice per person and space in this time. */
export const REQUEST_NOTICE_GAP_S = 24 * 3600;

/** `_id` is `<space>:<person>`: unique without an index of its own, which the vault does not create by itself (`db.ts`). One small row per pair. */
type JoinRequestNotice = { _id: string; at: Date };
const noticeSchema = new Schema<JoinRequestNotice>({ _id: { type: String, required: true }, at: { type: Date, required: true } });
export const JoinRequestNoticeModel: Model<JoinRequestNotice> =
  (mongoose.models.JoinRequestNotice as Model<JoinRequestNotice>) ?? mongoose.model<JoinRequestNotice>('JoinRequestNotice', noticeSchema);

const DUPLICATE_KEY = 11000;

/** Whether this request may ring: the first of the person in the space since the gap. Two at once: only one wins. */
async function claimNotice(workspaceId: Types.ObjectId, userId: Types.ObjectId, now: Date): Promise<boolean> {
  const oldEnough = new Date(now.getTime() - REQUEST_NOTICE_GAP_S * 1000);
  try {
    // Matches only an old one; a recent one makes the upsert collide with its own `_id`.
    await JoinRequestNoticeModel.updateOne({ _id: `${String(workspaceId)}:${String(userId)}`, at: { $lte: oldEnough } }, { $set: { at: now } }, { upsert: true });
    return true;
  } catch (error) {
    if ((error as { code?: number }).code === DUPLICATE_KEY) return false;
    throw error;
  }
}

/**
 * «Ana Torres quiere unirse» to the owners and admins of the space, on their phones and
 * browsers (José 16/12: «que les llegue la notificación en la app y la web»). No phone number
 * nor email in it. A hidden member is not told. Never throws: the request is already saved.
 */
export async function notifyJoinRequest(request: { workspaceId: Types.ObjectId; userId: Types.ObjectId }, now: Date = new Date()): Promise<void> {
  try {
    const [space, person, admins] = await Promise.all([
      WorkspaceModel.findById(request.workspaceId).select('name').lean(),
      UserModel.findById(request.userId).select('name').lean(),
      WorkspaceMemberModel.find({ workspaceId: request.workspaceId, status: 'active', role: { $in: ['owner', 'admin'] }, hidden: { $ne: true }, userId: { $exists: true, $ne: request.userId } }).select('userId').lean(),
    ]);
    if (!space || admins.length === 0 || !(await claimNotice(request.workspaceId, request.userId, now))) return;
    const ids = admins.map((admin) => String(admin.userId));
    const veiled = await previewHiddenFor(ids);
    const data = { chatId: '', seq: 0, tipo: 'solicitud' as const, workspaceId: String(request.workspaceId) };
    await Promise.all([
      pushPlainNotice(ids.filter((id) => !veiled.has(id)), { title: space.name, body: `${person?.name?.trim() || 'Alguien'} quiere unirse` }, data, requestsNoticeTag(data.workspaceId)),
      pushPlainNotice(ids.filter((id) => veiled.has(id)), { title: space.name, body: 'Solicitud nueva' }, data, requestsNoticeTag(data.workspaceId)),
    ]);
  } catch (error) {
    console.error('[push] join request notice failed:', error instanceof Error ? error.message : error);
  }
}
