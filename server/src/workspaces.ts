import { Types } from 'mongoose';
import {
  canChangeRole,
  canDeactivate,
  canManageMembers,
  makeJoinCode,
  normalizeJoinCode,
  normalizePeruPhone,
  PROSPECTS_SCOPE,
  statusAfterJoin,
  type JoinPolicy,
  type WorkspaceMemberStatus,
  type WorkspaceRole,
} from '@lilachat/shared';
import { InvitationModel, UserModel } from './models.js';
import { ChatModel, ReceiptModel } from './chatModels.js';
import { SharedChannelModel } from './sharedChannelModel.js';
import { WorkspaceMemberModel, WorkspaceModel, type Workspace, type WorkspaceMember } from './workspaceModels.js';
import { leaveWorkspaceChats, restoreToWorkspaceChats, suspendFromWorkspaceChats } from './workspaceChats.js';
import { membershipExtras } from './workspaceInfo.js';
import { toAbsoluteMediaUrl } from './mediaClient.js';
import { noticeMembersChanged, noticeSpacesChanged } from './workspaceNotices.js';
import { notifyJoinRequest } from './joinRequestPush.js';
import { ensureGeneralChannel, welcomeToGeneral } from './workspaceGeneral.js';
import { BotInstallationModel } from './bots/botModels.js';

/** A refusal with its HTTP status; the routes turn it into the response. */
export class WorkspaceError extends Error {
  constructor(readonly status: 400 | 403 | 404 | 409, message: string) {
    super(message);
  }
}

const CODE_ATTEMPTS = 5;
const NAME_MAX = 60;
const NOT_FOUND = 'Ese espacio no existe o no estás en él.';
export const ONLY_ADMINS = 'Solo un admin del espacio puede hacer eso.';

export const cleanText = (value: unknown, max: number): string | undefined => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined);
const isRole = (value: unknown): value is WorkspaceRole => value === 'owner' || value === 'admin' || value === 'member' || value === 'guest';
const asPolicy = (value: unknown): JoinPolicy | undefined => (value === 'open' || value === 'approval' ? value : undefined);
const asId = (value: string): Types.ObjectId => {
  if (!Types.ObjectId.isValid(value)) throw new WorkspaceError(404, NOT_FOUND);
  return new Types.ObjectId(value);
};

async function uniqueCode(name: string): Promise<string> {
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt += 1) {
    const code = makeJoinCode(name);
    if (!(await WorkspaceModel.exists({ joinCode: code }))) return code;
  }
  throw new WorkspaceError(409, 'No se pudo generar un código. Prueba de nuevo.');
}

export function toClientWorkspace(workspace: Workspace, member: Pick<WorkspaceMember, 'role' | 'status' | 'hidden'>) {
  return {
    id: String(workspace._id),
    name: workspace.name,
    rubro: workspace.rubro,
    logoUrl: workspace.logoUrl ? toAbsoluteMediaUrl(workspace.logoUrl) : undefined,
    cameraLogoUrl: workspace.cameraLogoUrl ? toAbsoluteMediaUrl(workspace.cameraLogoUrl) : undefined,
    joinPolicy: workspace.joinPolicy,
    role: member.role,
    status: member.status,
    // The code is for those who can invite; a member asks an admin.
    ...(canManageMembers(member.role) ? { joinCode: workspace.joinCode, taskNotices: workspace.taskNotices === true, lilaChat: workspace.lilaChat === true } : {}),
    // Hidden here, he only reads: the clients keep it out of the switcher (José 13/11, `hiddenMembers.ts`).
    ...(member.hidden ? { incognito: true } : {}),
  };
}

export async function createWorkspace(ownerId: Types.ObjectId, input: { name?: unknown; rubro?: unknown; joinPolicy?: unknown }) {
  const name = cleanText(input.name, NAME_MAX);
  if (!name) throw new WorkspaceError(400, 'Ponle un nombre al espacio.');
  const owner = await UserModel.findById(ownerId).select('phone').lean();
  if (!owner) throw new WorkspaceError(404, 'No encontramos tu cuenta.');
  const workspace = await WorkspaceModel.create({ name, rubro: cleanText(input.rubro, 40), ownerId, joinCode: await uniqueCode(name), joinPolicy: asPolicy(input.joinPolicy) ?? 'approval' });
  const member = await WorkspaceMemberModel.create({ workspaceId: workspace._id, userId: ownerId, phone: owner.phone, role: 'owner', status: 'active', joinedAt: new Date() });
  await ensureGeneralChannel(workspace._id);
  return toClientWorkspace(workspace.toObject(), member);
}

async function workspaceByCode(code: unknown): Promise<Workspace> {
  const normalized = typeof code === 'string' ? normalizeJoinCode(code) : null;
  const workspace = normalized ? await WorkspaceModel.findOne({ joinCode: normalized, deletedAt: { $exists: false } }).lean<Workspace | null>() : null;
  if (!workspace) throw new WorkspaceError(404, 'Ese código no es de ningún espacio.');
  return workspace;
}

export async function previewByCode(code: unknown) {
  const workspace = await workspaceByCode(code);
  const members = await WorkspaceMemberModel.countDocuments({ workspaceId: workspace._id, status: 'active', hidden: { $ne: true } });
  return { id: String(workspace._id), name: workspace.name, rubro: workspace.rubro, logoUrl: workspace.logoUrl ? toAbsoluteMediaUrl(workspace.logoUrl) : undefined, members, joinPolicy: workspace.joinPolicy };
}

export async function joinByCode(userId: Types.ObjectId, code: unknown): Promise<{ workspaceId: string; status: WorkspaceMemberStatus }> {
  const workspace = await workspaceByCode(code);
  const user = await UserModel.findById(userId).select('phone').lean();
  if (!user) throw new WorkspaceError(404, 'No encontramos tu cuenta.');
  const existing = await WorkspaceMemberModel.findOne({ workspaceId: workspace._id, phone: user.phone }).lean<WorkspaceMember | null>();
  if (existing?.status === 'deactivated') throw new WorkspaceError(403, 'Un admin desactivó tu acceso a este espacio.');
  if (existing?.status === 'invited') {
    await WorkspaceMemberModel.updateOne({ _id: existing._id }, { $set: { userId, status: 'active', joinedAt: new Date() } });
    await welcomeToGeneral(workspace._id, userId);
    return { workspaceId: String(workspace._id), status: 'active' };
  }
  if (existing) return { workspaceId: String(workspace._id), status: existing.status };
  const status = statusAfterJoin(workspace.joinPolicy);
  await WorkspaceMemberModel.create({ workspaceId: workspace._id, userId, phone: user.phone, role: 'member', status, ...(status === 'active' ? { joinedAt: new Date() } : {}) });
  // A request waits: its admins see «Solicitudes» at once.
  if (status === 'pending') {
    noticeSpacesChanged(await adminIdsOf(workspace._id));
    // Not awaited: a push that fails or is slow never holds the request.
    void notifyJoinRequest({ workspaceId: workspace._id, userId });
  }
  else await welcomeToGeneral(workspace._id, userId);
  return { workspaceId: String(workspace._id), status };
}

/**
 * What the switcher lists. A space where I am hidden is not in it (José 13/11: «Ver incógnitos» is a
 * setting of the superadmin, not a row of the switcher): I enter it from Ajustes, and `enterId`
 * (the space open now) brings it back for as long as it is the open one.
 */
export async function myWorkspaces(userId: Types.ObjectId, enterId?: unknown) {
  const entering = typeof enterId === 'string' && Types.ObjectId.isValid(enterId) ? enterId : '';
  return listSpaces(userId, (member) => !member.hidden || (member.status === 'active' && String(member.workspaceId) === entering));
}

/** The spaces where I am hidden: the superadmin's «Ver incógnitos». */
export async function incognitoWorkspaces(userId: Types.ObjectId) {
  return listSpaces(userId, (member) => member.hidden === true && member.status === 'active');
}

type MembershipRow = Pick<WorkspaceMember, 'workspaceId' | 'role' | 'status' | 'addedBy' | 'hidden'>;

async function listSpaces(userId: Types.ObjectId, keep: (member: MembershipRow) => boolean) {
  const found = await WorkspaceMemberModel.find({ userId, status: { $in: ['active', 'pending', 'deactivated'] } }).select('workspaceId role status addedBy hidden').lean<MembershipRow[]>();
  const memberships = found.filter(keep);
  const ids = memberships.map((m) => m.workspaceId);
  const [workspaces, counts, unread, extras, dali] = await Promise.all([WorkspaceModel.find({ _id: { $in: ids }, deletedAt: { $exists: false } }).lean<Workspace[]>(), activeMembersOf(ids), unreadChatsOf(userId, ids), membershipExtras(userId, memberships), daliSpacesAmong(ids)]);
  const byId = new Map(workspaces.map((w) => [String(w._id), w]));
  return memberships.flatMap((m) => {
    const workspace = byId.get(String(m.workspaceId));
    const key = String(m.workspaceId);
    // A hidden member is not counted, not even by himself (José 13/11, `hiddenMembers.ts`).
    return workspace ? [{ ...toClientWorkspace(workspace, m), members: counts.get(key) ?? 0, unreadChats: m.status === 'active' ? (unread.get(key) ?? 0) : 0, ...extras.get(key), ...(dali.has(key) ? { prospects: true } : {}) }] : [];
  });
}

/** The Dali spaces (an app with `prospects:write` installed): their clients draw Bandeja · Embudo · Panel · Revisión. One query for all. */
async function daliSpacesAmong(workspaceIds: Types.ObjectId[]): Promise<Set<string>> {
  const found = await BotInstallationModel.find({ workspaceId: { $in: workspaceIds }, grantedScopes: PROSPECTS_SCOPE, revokedAt: { $exists: false } }).select('workspaceId').lean();
  return new Set(found.map((one) => String(one.workspaceId)));
}

/** «48 miembros» on the space switcher (design `e1-06`): the active ones, in one aggregation for all my spaces. */
async function activeMembersOf(workspaceIds: Types.ObjectId[]): Promise<Map<string, number>> {
  const rows = await WorkspaceMemberModel.aggregate<{ _id: Types.ObjectId; count: number }>([{ $match: { workspaceId: { $in: workspaceIds }, status: 'active', hidden: { $ne: true } } }, { $group: { _id: '$workspaceId', count: { $sum: 1 } } }]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

/** The switcher's badge: how many of my chats in each space have something I have not read (like WhatsApp counts chats, not messages). */
async function unreadChatsOf(userId: Types.ObjectId, workspaceIds: Types.ObjectId[]): Promise<Map<string, number>> {
  // José 11/11: a channel shared into a space counts there too, so nobody has to switch to see it.
  const shares = await SharedChannelModel.find({ workspaceId: { $in: workspaceIds }, status: 'active' }).select('chatId workspaceId').lean();
  const scope = shares.length ? { $or: [{ workspaceId: { $in: workspaceIds } }, { _id: { $in: shares.map((share) => share.chatId) } }] } : { workspaceId: { $in: workspaceIds } };
  const chats = await ChatModel.find({ ...scope, 'members.userId': userId, lastSeq: { $gt: 0 } }).select('workspaceId lastSeq lastMainSeq quietSeq').lean();
  if (chats.length === 0) return new Map();
  const receipts = await ReceiptModel.find({ userId, chatId: { $in: chats.map((chat) => chat._id) } }).select('chatId readSeq').lean();
  const readSeq = new Map(receipts.map((receipt) => [String(receipt.chatId), receipt.readSeq]));
  const mine = new Set(workspaceIds.map(String));
  const unread = new Map<string, number>();
  const count = (spaceId: string) => unread.set(spaceId, (unread.get(spaceId) ?? 0) + 1);
  for (const chat of chats) {
    // A thread reply alone does not light the space (pending 108).
    if ((chat.lastMainSeq ?? chat.lastSeq) <= Math.max(readSeq.get(String(chat._id)) ?? 0, chat.quietSeq ?? 0)) continue;
    if (chat.workspaceId && mine.has(String(chat.workspaceId))) count(String(chat.workspaceId));
    for (const share of shares) if (share.chatId.equals(chat._id)) count(String(share.workspaceId));
  }
  return unread;
}

async function adminIdsOf(workspaceId: Types.ObjectId): Promise<Types.ObjectId[]> {
  return activeIdsOf(workspaceId, { role: { $in: ['owner', 'admin'] } });
}

/** Who is active in the space (and matches `filter`); a pending request is nobody yet. */
export async function activeIdsOf(workspaceId: Types.ObjectId, filter: Record<string, unknown> = {}): Promise<Types.ObjectId[]> {
  const members = await WorkspaceMemberModel.find({ workspaceId, status: 'active', ...filter }).select('userId').lean();
  return members.flatMap((member) => (member.userId ? [member.userId] : []));
}

/** The person's ACTIVE membership in the space, or a 404 that says nothing about the space. */
export async function actorIn(workspaceId: string, userId: Types.ObjectId): Promise<WorkspaceMember> {
  const id = asId(workspaceId);
  const [member, deleted] = await Promise.all([
    WorkspaceMemberModel.findOne({ workspaceId: id, userId, status: 'active' }).lean<WorkspaceMember | null>(),
    // A deleted space answers like one that never existed (José 10/11).
    WorkspaceModel.exists({ _id: id, deletedAt: { $exists: true } }),
  ]);
  if (!member || deleted) throw new WorkspaceError(404, NOT_FOUND);
  return member;
}

async function toClientMembers(members: WorkspaceMember[]) {
  const users = await UserModel.find({ _id: { $in: members.flatMap((m) => (m.userId ? [m.userId] : [])) } }).select('name avatarUrl').lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));
  return members.map((m) => {
    const user = m.userId ? byId.get(String(m.userId)) : undefined;
    // The photo is kept relative and served absolute, like every media (`messageView.ts`).
    return { id: String(m._id), userId: m.userId ? String(m.userId) : undefined, name: user?.name, avatarUrl: user?.avatarUrl ? toAbsoluteMediaUrl(user.avatarUrl) : undefined, phone: m.phone, role: m.role, status: m.status, title: m.title, area: m.area, joinedAt: m.joinedAt, requestedAt: m.createdAt };
  });
}

export async function listMembers(workspaceId: string, userId: Types.ObjectId, status: unknown) {
  const actor = await actorIn(workspaceId, userId);
  // `all` (22/10): «Miembros y roles» gets its four lists in one request instead of four.
  const wanted: WorkspaceMemberStatus[] = status === 'all' ? ['active', 'pending', 'invited', 'deactivated'] : [status === 'pending' || status === 'invited' || status === 'deactivated' ? status : 'active'];
  if (wanted.some((one) => one !== 'active') && !canManageMembers(actor.role)) throw new WorkspaceError(403, ONLY_ADMINS);
  const members = await WorkspaceMemberModel.find({ workspaceId: actor.workspaceId, status: { $in: wanted } }).sort({ createdAt: 1 }).lean<WorkspaceMember[]>();
  // A hidden member is in nobody's directory, his own included (José 13/11, `hiddenMembers.ts`).
  return toClientMembers(members.filter((member) => member.hidden !== true));
}

export async function addByPhone(workspaceId: string, actorId: Types.ObjectId, input: { phone?: unknown; title?: unknown; area?: unknown }) {
  const actor = await actorIn(workspaceId, actorId);
  if (!canManageMembers(actor.role)) throw new WorkspaceError(403, ONLY_ADMINS);
  const phone = normalizePeruPhone(input.phone);
  if (!phone) throw new WorkspaceError(400, 'Ese número no parece un celular de Perú.');
  const user = await UserModel.findOne({ phone }).select('_id').lean();
  const fields = { title: cleanText(input.title, 60), area: cleanText(input.area, 40) };
  const member = await WorkspaceMemberModel.findOneAndUpdate(
    { workspaceId: actor.workspaceId, phone },
    { $setOnInsert: { role: 'member', addedBy: actorId, status: user ? 'active' : 'invited', ...(user ? { userId: user._id, joinedAt: new Date() } : {}) }, $set: Object.fromEntries(Object.entries(fields).filter(([, v]) => v)) },
    { upsert: true, returnDocument: 'after' }
  ).lean<WorkspaceMember>();
  // Without an account they could not sign up: the space invites them to Lilachat too.
  if (!user) await InvitationModel.updateOne({ phone }, { $setOnInsert: { phone, status: 'invited' } }, { upsert: true });
  else {
    // Idempotent: someone already in #general is not announced again, and a deactivated one stays out.
    if (member.status === 'active') await welcomeToGeneral(actor.workspaceId, user._id);
    noticeSpacesChanged([user._id]);
  }
  return (await toClientMembers([member]))[0]!;
}

function checkMemberChange(actor: WorkspaceMember, target: WorkspaceMember, change: { status?: unknown; role?: unknown }): void {
  if (!canManageMembers(actor.role)) throw new WorkspaceError(403, ONLY_ADMINS);
  if (change.status === 'deactivated' && !canDeactivate({ actor: actor.role, target: target.role })) throw new WorkspaceError(403, 'No puedes desactivar a esa persona.');
  if (change.status === 'active' && target.status === 'deactivated' && !canDeactivate({ actor: actor.role, target: target.role })) throw new WorkspaceError(403, ONLY_ADMINS);
  if (change.role !== undefined && (!isRole(change.role) || !canChangeRole({ actor: actor.role, target: target.role, to: change.role }))) throw new WorkspaceError(403, 'No puedes darle ese rol.');
}

export async function updateMember(workspaceId: string, actorId: Types.ObjectId, memberId: string, change: { status?: unknown; role?: unknown; title?: unknown; area?: unknown }) {
  const actor = await actorIn(workspaceId, actorId);
  const target = await WorkspaceMemberModel.findOne({ _id: asId(memberId), workspaceId: actor.workspaceId }).lean<WorkspaceMember | null>();
  if (!target) throw new WorkspaceError(404, 'Esa persona no está en el espacio.');
  checkMemberChange(actor, target, change);
  const set: Partial<WorkspaceMember> = {};
  if (change.status === 'active' || change.status === 'deactivated') set.status = change.status;
  if (change.status === 'active' && target.status !== 'active') set.joinedAt = new Date();
  if (isRole(change.role)) set.role = change.role;
  const title = cleanText(change.title, 60);
  const area = cleanText(change.area, 40);
  if (title) set.title = title;
  if (area) set.area = area;
  const updated = await WorkspaceMemberModel.findOneAndUpdate({ _id: target._id }, { $set: set }, { returnDocument: 'after' }).lean<WorkspaceMember>();
  if (!updated) throw new WorkspaceError(404, 'Esa persona no está en el espacio.');
  if (target.userId && set.status === 'deactivated') await suspendFromWorkspaceChats(actor.workspaceId, target.userId);
  if (target.userId && set.status === 'active' && target.status === 'deactivated') await restoreToWorkspaceChats(actor.workspaceId, target.userId);
  // Approved (or an invitation taken): into #general; a reactivation already got its chats back above.
  if (target.userId && set.status === 'active' && (target.status === 'pending' || target.status === 'invited')) await welcomeToGeneral(actor.workspaceId, target.userId);
  // An answered request leaves the other admins' «Solicitudes» too (José 16/12).
  noticeSpacesChanged([target.userId, ...(target.status === 'pending' ? await adminIdsOf(actor.workspaceId) : [])]);
  void noticeMembersChanged(actor.workspaceId).catch(() => undefined);
  return (await toClientMembers([updated]))[0]!;
}

/** «Rechazar» a request (design `e1-11`): it was never in, so it goes away instead of landing in «Desactivados». */
export async function rejectRequest(workspaceId: string, actorId: Types.ObjectId, memberId: string): Promise<void> {
  const actor = await actorIn(workspaceId, actorId);
  if (!canManageMembers(actor.role)) throw new WorkspaceError(403, ONLY_ADMINS);
  const target = await WorkspaceMemberModel.findOne({ _id: asId(memberId), workspaceId: actor.workspaceId }).select('status userId').lean();
  if (!target) throw new WorkspaceError(404, 'Esa persona no está en el espacio.');
  if (target.status !== 'pending') throw new WorkspaceError(409, 'Solo se rechaza una solicitud; a un miembro se le desactiva.');
  await WorkspaceMemberModel.deleteOne({ _id: target._id, status: 'pending' });
  noticeSpacesChanged([target.userId, ...(await adminIdsOf(actor.workspaceId))]);
}

export async function updateWorkspace(workspaceId: string, actorId: Types.ObjectId, change: { name?: unknown; rubro?: unknown; joinPolicy?: unknown; newCode?: unknown; taskNotices?: unknown; lilaChat?: unknown }) {
  const actor = await actorIn(workspaceId, actorId);
  if (!canManageMembers(actor.role)) throw new WorkspaceError(403, ONLY_ADMINS);
  const current = await WorkspaceModel.findById(actor.workspaceId).lean<Workspace | null>();
  if (!current) throw new WorkspaceError(404, NOT_FOUND);
  const set: Partial<Workspace> = {};
  const name = cleanText(change.name, NAME_MAX);
  if (name) set.name = name;
  const rubro = cleanText(change.rubro, 40);
  if (rubro) set.rubro = rubro;
  const policy = asPolicy(change.joinPolicy);
  if (policy) set.joinPolicy = policy;
  if (typeof change.taskNotices === 'boolean') set.taskNotices = change.taskNotices;
  if (typeof change.lilaChat === 'boolean') set.lilaChat = change.lilaChat;
  if (change.newCode === true) set.joinCode = await uniqueCode(name ?? current.name);
  const updated = await WorkspaceModel.findOneAndUpdate({ _id: current._id }, { $set: set }, { returnDocument: 'after' }).lean<Workspace>();
  if (!updated) throw new WorkspaceError(404, NOT_FOUND);
  // A new name reaches every member's rail live (deuda §85: they saw it only after reopening).
  noticeSpacesChanged(await activeIdsOf(updated._id));
  return toClientWorkspace(updated, actor);
}

/** Only those who manage the space change its logo: checked BEFORE uploading the image. */
export async function logoEditor(workspaceId: string, actorId: Types.ObjectId): Promise<WorkspaceMember> {
  const actor = await actorIn(workspaceId, actorId);
  if (!canManageMembers(actor.role)) throw new WorkspaceError(403, ONLY_ADMINS);
  return actor;
}

/** Which logo: the space's (rail, avatar) or the camera stamp's (José 27/11). */
export type LogoField = 'logoUrl' | 'cameraLogoUrl';

/** Sets the logo (a relative URL) or takes it away (`null`): the initials, or for the camera the space's logo, come back. */
export async function setWorkspaceLogo(workspaceId: string, actorId: Types.ObjectId, url: string | null, field: LogoField = 'logoUrl') {
  const actor = await logoEditor(workspaceId, actorId);
  const updated = await WorkspaceModel.findOneAndUpdate({ _id: actor.workspaceId }, url ? { $set: { [field]: url } } : { $unset: { [field]: 1 } }, { returnDocument: 'after' }).lean<Workspace>();
  if (!updated) throw new WorkspaceError(404, NOT_FOUND);
  noticeSpacesChanged(await activeIdsOf(updated._id));
  return toClientWorkspace(updated, actor);
}

export async function leaveWorkspace(workspaceId: string, userId: Types.ObjectId): Promise<void> {
  // A request still waiting for approval is withdrawn («Cancelar solicitud», design `e1-03`): it never had chats.
  const pending = await WorkspaceMemberModel.findOneAndDelete({ workspaceId: asId(workspaceId), userId, status: 'pending' }).lean();
  if (pending) return noticeSpacesChanged(await adminIdsOf(pending.workspaceId));
  const member = await actorIn(workspaceId, userId);
  if (member.role === 'owner') throw new WorkspaceError(409, 'Eres el dueño: pásale el espacio a otra persona antes de salir.');
  await WorkspaceMemberModel.deleteOne({ _id: member._id });
  await leaveWorkspaceChats(member.workspaceId, userId);
  void noticeMembersChanged(member.workspaceId).catch(() => undefined);
}

/** A phone added to spaces before it had an account joins them when it signs up. */
export async function claimPhoneInvites(userId: Types.ObjectId, phone: string): Promise<number> {
  const invited = await WorkspaceMemberModel.find({ phone, status: 'invited' }).select('workspaceId').lean();
  const result = await WorkspaceMemberModel.updateMany({ phone, status: 'invited' }, { $set: { userId, status: 'active', joinedAt: new Date() } });
  for (const member of invited) await welcomeToGeneral(member.workspaceId, userId);
  return result.modifiedCount;
}
