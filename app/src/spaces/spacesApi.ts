import type { AppLink, ChannelPerson, ChannelShare, ShareInvite, SpaceEmailInvite } from '@lilachat/shared';
import type { ActivityItem, ActivityType, ClientChannel, ClientWorkspace, ClientWorkspaceMember, JoinPolicy, SpaceInvitation, MediaLibraryItem, MediaLibraryType, SpaceApp, AvailableApp, SpaceAppDirectory, TopicRoute, AppChannel, AppItemRow, AppItemSetting, AppSchedules, ScheduleRow, WorkspaceMemberStatus, WorkspacePreview, WorkspaceRole } from '@lilachat/shared';
import type { ChatSharedPage, ChatSharedTab } from '@lilachat/shared';
import { BASE_URL, type ChatSummary } from '../api/client';
import { jsonCall } from '../api/jsonCall';
import { subirFotoRedonda } from '../chat/fotoDeGrupo';

/** The company spaces (E1) and their channels (E2), over `/api/workspaces` (§72). */
const url = (path: string) => `${BASE_URL}/api/workspaces${path}`;
const post = (body: Record<string, unknown>) => ({ method: 'POST', body: JSON.stringify(body) });

/** `openId`: the space open now, so a space where I am hidden comes back while I am in it (José 13/11). */
export const mySpaces = (jwt: string, openId?: string | null) => jsonCall<{ workspaces: ClientWorkspace[] }>(url(openId ? `?incognito=${encodeURIComponent(openId)}` : ''), jwt);
/** The superadmin's «Ver incógnitos»: the spaces where I am hidden, which the switcher does not list. */
export const incognitoSpaces = (jwt: string) => jsonCall<{ workspaces: ClientWorkspace[] }>(`${BASE_URL}/api/admin/incognito`, jwt);
/** Whether this account is the superadmin: 200 for him, 403 for anyone else. */
export const adminAccess = (jwt: string) => jsonCall<{ superadmin: boolean }>(`${BASE_URL}/api/admin`, jwt);
export const spaceInvitations = (jwt: string) => jsonCall<{ invitations: SpaceInvitation[] }>(url('/invitations'), jwt);
export const acceptSpaceInvitation = (jwt: string, invitationId: string) => jsonCall<{ workspaceId: string }>(url(`/invitations/${invitationId}/accept`), jwt, post({}));
export const previewSpace = (jwt: string, code: string) => jsonCall<WorkspacePreview>(url(`/preview/${encodeURIComponent(code)}`), jwt);
export const joinSpace = (jwt: string, code: string) => jsonCall<{ workspaceId: string; status: WorkspaceMemberStatus }>(url('/join'), jwt, post({ code }));
export const createSpace = (jwt: string, input: { name: string; rubro?: string; joinPolicy: JoinPolicy }) => jsonCall<{ workspace: ClientWorkspace }>(url(''), jwt, post(input));
export const addToSpace = (jwt: string, spaceId: string, phone: string) => jsonCall<{ member: { id: string; status: WorkspaceMemberStatus } }>(url(`/${spaceId}/members`), jwt, post({ phone }));
/** A company invites by email (22/10): `active` if a verified account owns it, otherwise `invited` until that email is verified. */
export const inviteToSpaceByEmail = (jwt: string, spaceId: string, email: string) => jsonCall<SpaceEmailInvite>(url(`/${spaceId}/invites`), jwt, post({ email }));

export const spaceChannels = (jwt: string, spaceId: string) => jsonCall<{ channels: ClientChannel[] }>(url(`/${spaceId}/channels`), jwt);
export const createChannel = (jwt: string, spaceId: string, input: { name: string; descripcion?: string; visibility: 'public' | 'private' }) => jsonCall<{ channel: ClientChannel }>(url(`/${spaceId}/channels`), jwt, post(input));
export const joinChannel = (jwt: string, spaceId: string, chatId: string) => jsonCall<{ channel: ClientChannel }>(url(`/${spaceId}/channels/${chatId}/join`), jwt, post({}));

/** José 11/11: channels shared with other spaces, like Slack Connect. */
export const channelShares = (jwt: string, spaceId: string, chatId: string) => jsonCall<{ shares: ChannelShare[] }>(url(`/${spaceId}/channels/${chatId}/shares`), jwt);
export const shareChannel = (jwt: string, spaceId: string, chatId: string, workspaceId: string) => jsonCall<{ shares: ChannelShare[] }>(url(`/${spaceId}/channels/${chatId}/shares`), jwt, post({ workspaceId }));
export const endChannelShare = (jwt: string, spaceId: string, chatId: string, workspaceId: string) => jsonCall<{ ok: true }>(url(`/${spaceId}/channels/${chatId}/shares/${workspaceId}`), jwt, { method: 'DELETE' });
export const shareInvites = (jwt: string, spaceId: string) => jsonCall<{ invites: ShareInvite[] }>(url(`/${spaceId}/share-invites`), jwt);
export const answerShareInvite = (jwt: string, spaceId: string, chatId: string, accept: boolean) => jsonCall<{ ok: true }>(url(`/${spaceId}/share-invites/${chatId}`), jwt, post({ accept }));
export const channelPeople = (jwt: string, spaceId: string, chatId: string) => jsonCall<{ people: ChannelPerson[] }>(url(`/${spaceId}/channels/${chatId}/people`), jwt);

/** The chats of a space; each one carries its space, so it opens in the Slack format. */
export async function spaceChats(jwt: string, spaceId: string) {
  const result = await jsonCall<{ chats: ChatSummary[]; activity?: { mentions: number; threads: number } }>(`${BASE_URL}/api/chats?workspace=${spaceId}`, jwt);
  if (!result.ok) return result;
  if (!Array.isArray(result.data.chats)) return { ok: false as const };
  return { ...result, data: { chats: result.data.chats.map((chat) => ({ ...chat, workspaceId: spaceId })), activity: result.data.activity } };
}
/** Leave a space, or withdraw a request still waiting («Cancelar solicitud», design `e1-03`). */
/** José 10/11: only the owner, with the space's name typed as confirmation. */
export const deleteSpace = (jwt: string, spaceId: string, confirmName: string) => jsonCall<{ ok: true }>(url(`/${spaceId}/delete`), jwt, post({ confirmName }));
export const leaveSpace = (jwt: string, spaceId: string) => jsonCall<Record<string, never>>(url(`/${spaceId}/leave`), jwt, post({}));

/** The people of a space (designs `e1-08`, `e1-10`, `e1-11`): active for everyone; pending and deactivated for admins. */
export const spaceMembers = (jwt: string, spaceId: string, status: 'active' | 'pending' | 'invited' | 'deactivated' | 'all' = 'active') =>
  jsonCall<{ members: ClientWorkspaceMember[] }>(url(`/${spaceId}/members?status=${status}`), jwt);
/** Approve (with area and title), change the role, deactivate or reactivate. */
export const changeMember = (jwt: string, spaceId: string, memberId: string, change: { status?: 'active' | 'deactivated'; role?: WorkspaceRole; title?: string; area?: string }) =>
  jsonCall<{ member: ClientWorkspaceMember }>(url(`/${spaceId}/members/${memberId}`), jwt, { method: 'PATCH', body: JSON.stringify(change) });
/** «Rechazar» a request: it goes away (design `e1-11`). */
export const rejectRequest = (jwt: string, spaceId: string, memberId: string) => jsonCall<Record<string, never>>(url(`/${spaceId}/members/${memberId}`), jwt, { method: 'DELETE' });
/** Withdraws an email invitation (22/10). */
export const revokeSpaceInvite = (jwt: string, spaceId: string, inviteId: string) => jsonCall<Record<string, never>>(url(`/${spaceId}/invites/${inviteId}`), jwt, { method: 'DELETE' });
/** «Ajustes del espacio» (design `e1-12`): name, trade, approval, and a new code. */
export const updateSpace = (jwt: string, spaceId: string, change: { name?: string; rubro?: string; joinPolicy?: JoinPolicy; newCode?: boolean; taskNotices?: boolean; lilaChat?: boolean }) =>
  jsonCall<{ workspace: ClientWorkspace }>(url(`/${spaceId}`), jwt, { method: 'PATCH', body: JSON.stringify(change) });
/** A 1:1 or a group INSIDE the space, among its active members (the server checks it). */
export const createSpaceChat = (jwt: string, spaceId: string, body: { kind: 'direct' | 'group'; memberIds: string[]; name?: string }) =>
  jsonCall<{ chatId: string }>(`${BASE_URL}/api/chats`, jwt, post({ ...body, workspaceId: spaceId }));

/** «Medios» (pending 38): photos, videos, documents or links of the personal chats, or of a space. */
export function mediaLibrary(jwt: string, params: { type: MediaLibraryType; spaceId?: string | null; before?: string; q?: string | null }) {
  const query = new URLSearchParams({ type: params.type, ...(params.spaceId ? { workspace: params.spaceId } : {}), ...(params.before ? { before: params.before } : {}), ...(params.q ? { q: params.q } : {}) });
  return jsonCall<{ items: MediaLibraryItem[]; hasMore: boolean }>(`${BASE_URL}/api/media/library?${query}`, jwt);
}

/** «Compartido en el chat» (José 12/12): one tab of one chat, paged from the server. */
export function chatShared(jwt: string, chatId: string, params: { tab: ChatSharedTab; before?: string }) {
  const query = new URLSearchParams({ tab: params.tab, ...(params.before ? { before: params.before } : {}) });
  return jsonCall<ChatSharedPage>(`${BASE_URL}/api/media/chat/${encodeURIComponent(chatId)}?${query}`, jwt);
}

/** A chat of the space by its id, to open it from outside its list (a link in «Medios»). */
export async function findSpaceChat(jwt: string, spaceId: string, chatId: string): Promise<ChatSummary | null> {
  const response = await spaceChats(jwt, spaceId);
  return response.ok ? (response.data.chats.find((chat) => chat.id === chatId) ?? null) : null;
}

/** «Menciones y actividad» (design e-19): one tab of a space, or only the counts for the list's chips. */
export function spaceActivity(jwt: string, spaceId: string, params: { type?: ActivityType; countsOnly?: boolean } = {}) {
  const query = new URLSearchParams({ workspace: spaceId, ...(params.type ? { type: params.type } : {}), ...(params.countsOnly ? { counts: '1' } : {}) });
  return jsonCall<{ items: ActivityItem[]; unread: { mentions: number; threads: number } }>(`${BASE_URL}/api/activity?${query}`, jwt);
}

/** The space's logo (design e1-12): uploaded like a group photo; taking it away brings the initials back. */
/** A photo picked on the phone, as the round-photo upload takes it. */
type PickedPhoto = Parameters<typeof subirFotoRedonda>[0]['foto'];

/** Which logo: the space's (`logo`) or the camera stamp's (`camera-logo`, José 27/11). */
export type SpaceLogoKind = 'logo' | 'camera-logo';

export async function uploadSpaceLogo(jwt: string, spaceId: string, photo: PickedPhoto, kind: SpaceLogoKind = 'logo'): Promise<{ ok: true; workspace: ClientWorkspace } | { ok: false; message: string }> {
  const sent = await subirFotoRedonda({ url: url(`/${spaceId}/${kind}`), jwt, foto: photo });
  if (!sent.ok) return { ok: false, message: sent.motivo };
  return { ok: true, workspace: sent.payload.workspace as ClientWorkspace };
}
export const removeSpaceLogo = (jwt: string, spaceId: string, kind: SpaceLogoKind = 'logo') => jsonCall<{ workspace: ClientWorkspace }>(url(`/${spaceId}/${kind}`), jwt, { method: 'DELETE' });
/** Integraciones (`specs/BOTS-API.spec.md`): the space's installed apps, and uninstalling one. */
export const spaceApps = (jwt: string, spaceId: string) => jsonCall<{ apps: SpaceApp[] }>(url(`/${spaceId}/apps`), jwt);
export const availableApps = (jwt: string, spaceId: string) => jsonCall<{ apps: AvailableApp[] }>(url(`/${spaceId}/available-apps`), jwt);
/** The «Apps» section (23/10): installed for everyone, to add for admins; and the 1:1 with an app's bot. */
export const appDirectory = (jwt: string, spaceId: string) => jsonCall<SpaceAppDirectory>(url(`/${spaceId}/app-directory`), jwt);
export const openAppChat = (jwt: string, spaceId: string, appId: string) => jsonCall<{ chatId: string; botUserId: string }>(url(`/${spaceId}/apps/${appId}/chat`), jwt, post({}));
export const uninstallApp = (jwt: string, spaceId: string, installationId: string) => jsonCall<Record<string, never>>(url(`/${spaceId}/apps/${installationId}`), jwt, { method: 'DELETE' });

/** «¿Dónde llega cada aviso?» (R160): the app's topics with their channel, and the space's channels to pick from. */
export type AppTopics = { topics: TopicRoute[]; channels: { id: string; name: string; private: boolean }[]; canEdit: boolean };
export const appTopics = (jwt: string, spaceId: string, appId: string) => jsonCall<AppTopics>(url(`/${spaceId}/apps/${appId}/topics`), jwt);
export const saveAppTopics = (jwt: string, spaceId: string, appId: string, channels: Record<string, string | null>) => jsonCall<AppTopics>(url(`/${spaceId}/apps/${appId}/topics`), jwt, { method: 'PUT', body: JSON.stringify({ channels }) });
export const testAppTopics = (jwt: string, spaceId: string, appId: string) => jsonCall<{ channels: number }>(url(`/${spaceId}/apps/${appId}/topics/test`), jwt, post({}));

/** «Conectado como … / Desconectar» (pending 59): MY account in this app, asked to the app each time. */
export const appLink = (jwt: string, spaceId: string, appId: string) => jsonCall<AppLink>(url(`/${spaceId}/apps/${appId}/link`), jwt);
export const unlinkApp = (jwt: string, spaceId: string, appId: string) => jsonCall<Record<string, never>>(url(`/${spaceId}/apps/${appId}/link`), jwt, { method: 'DELETE' });
/** «Aceptar permisos» (José, 30/10): an admin accepts what the manifest asks now, without reinstalling. */
export const acceptAppScopes = (jwt: string, spaceId: string, appId: string) => jsonCall<{ grantedScopes: string[] }>(url(`/${spaceId}/apps/${appId}/scopes`), jwt, { method: 'POST' });

/** «Comandos y acciones» (R160): where each command and action of the app works. */
export type AppItems = { items: AppItemRow[]; channels: { id: string; name: string; private: boolean }[]; canEdit: boolean };
/** «En qué canales está» an app (pending 99, design c-05); the switch uses the chat's members routes. */
export type AppChannels = { channels: AppChannel[]; botUserId: string; canEdit: boolean };
export const appChannels = (jwt: string, spaceId: string, appId: string) => jsonCall<AppChannels>(url(`/${spaceId}/apps/${appId}/channels`), jwt);
export const appItems = (jwt: string, spaceId: string, appId: string) => jsonCall<AppItems>(url(`/${spaceId}/apps/${appId}/items`), jwt);
export const saveAppItems = (jwt: string, spaceId: string, appId: string, items: Record<string, AppItemSetting>) => jsonCall<AppItems>(url(`/${spaceId}/apps/${appId}/items`), jwt, { method: 'PUT', body: JSON.stringify({ items }) });

/** «Horarios» (designs d-02, d-03): every member reads them; an admin programs, pauses or deletes. */
const schedulesUrl = (spaceId: string, appId: string) => url(`/${spaceId}/apps/${appId}/schedules`);
export const appSchedules = (jwt: string, spaceId: string, appId: string) => jsonCall<AppSchedules>(schedulesUrl(spaceId, appId), jwt);
export const createAppSchedule = (jwt: string, spaceId: string, appId: string, body: Record<string, unknown>) => jsonCall<{ schedule: ScheduleRow }>(schedulesUrl(spaceId, appId), jwt, { method: 'POST', body: JSON.stringify(body) });
export const setAppScheduleActive = (jwt: string, spaceId: string, appId: string, scheduleId: string, active: boolean) => jsonCall<{ ok: true }>(`${schedulesUrl(spaceId, appId)}/${scheduleId}`, jwt, { method: 'PATCH', body: JSON.stringify({ active }) });
export const deleteAppSchedule = (jwt: string, spaceId: string, appId: string, scheduleId: string) => jsonCall<{ ok: true }>(`${schedulesUrl(spaceId, appId)}/${scheduleId}`, jwt, { method: 'DELETE' });
