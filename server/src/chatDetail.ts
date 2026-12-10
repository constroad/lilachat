import { Types } from 'mongoose';
import { categoriesAllowedIn, categoriesOn, memberPermissionsOf, muteStateOf, notificationLevel } from '@lilachat/shared';
import { ChatModel, type Chat } from './chatModels.js';
import { spaceIdsWithAccess, viewingSpacesOf } from './sharedChannels.js';
import { UserModel } from './models.js';
import { toAbsoluteMediaUrl } from './mediaClient.js';
import { WorkspaceMemberModel, WorkspaceModel } from './workspaceModels.js';
import { hiddenInChat, hiddenMembersOf, isIncognitoIn } from './hiddenMembers.js';
import { GENERAL_CHANNEL } from './workspaceGeneral.js';

/** Pending 17: my own routines in this chat, only for me; nothing when there are none. */
function routinesOf(mine: { quietHours?: unknown; contactNote?: unknown } | undefined) {
  if (!mine?.quietHours && !mine?.contactNote) return {};
  return { routines: { ...(mine.quietHours ? { quietHours: mine.quietHours } : {}), ...(mine.contactNote ? { contactNote: mine.contactNote } : {}) } };
}

/**
 * A conversation's detail: who is in it and with what role (`GET
 * /api/chats/:chatId/detail`).
 *
 * It exists for the design's «Chat Detail» screen
 * (`design/stitch/info-grupo-alpha.png`). `GET /api/chats` gives the
 * `memberIds` but not the names, so the screen had nothing to draw the list
 * with.
 *
 * **It returns each member's phone** for the same reason as the chat summary:
 * the server only knows the name each person set, and the one that matters —
 * the one in YOUR address book — can only be resolved by the phone. It leaks
 * nothing new: these are people you already share a conversation with.
 */
/**
 * The space a shared channel's detail is looked at from (local E2E 11/11: seen
 * from the receiving space, the owner's roles showed and nobody's pill did). It
 * counts only when the channel reaches it; otherwise, the channel's own space.
 */
async function lookingFrom(chat: Pick<Chat, '_id' | 'workspaceId' | 'channel'>, viewing?: string): Promise<Types.ObjectId | undefined> {
  if (!viewing || !chat.channel?.shared || !Types.ObjectId.isValid(viewing)) return chat.workspaceId ?? undefined;
  return (await spaceIdsWithAccess(chat)).find((id) => String(id) === viewing) ?? chat.workspaceId ?? undefined;
}

/** Each member's space in a shared channel, with its name: the one looked from for whoever is in it. */
async function homesOf(chat: Pick<Chat, '_id' | 'workspaceId' | 'channel'>, userIds: string[], from: { id?: Types.ObjectId; members: ReadonlySet<string> }): Promise<Map<string, { id: string; name: string }>> {
  const viewing = await viewingSpacesOf(chat, userIds);
  if (from.id) for (const userId of from.members) viewing.set(userId, String(from.id));
  const spaces = await WorkspaceModel.find({ _id: { $in: [...new Set(viewing.values())] } }).select('name').lean();
  const names = new Map(spaces.map((space) => [String(space._id), space.name]));
  return new Map([...viewing].flatMap(([userId, spaceId]) => (names.has(spaceId) ? [[userId, { id: spaceId, name: names.get(spaceId)! }] as const] : [])));
}

/**
 * The space side of the detail. In a company space the pill says the job title
 * and the space role (design s-01), not the chat's; in a shared channel each
 * person also carries the space they come from (José 11/11).
 */
async function spaceSideOf(chat: Pick<Chat, '_id' | 'workspaceId' | 'channel'>, ids: Types.ObjectId[], viewerId: string, viewingSpaceId?: string) {
  const from = await lookingFrom(chat, viewingSpaceId);
  const rows = from ? await WorkspaceMemberModel.find({ workspaceId: from, userId: { $in: ids } }).select('userId title role status hidden').lean() : [];
  // Hidden in the space looked from (José in Globofast, which receives Inframaq's channels): there he
  // carries his other space and no role, never «Globofast · Dueño» (`hiddenMembers.ts`).
  const spaceMembers = rows.filter((member) => member.hidden !== true || String(member.userId) === viewerId);
  const spaceMemberById = new Map(spaceMembers.map((member) => [String(member.userId), member]));
  const activeHere = new Set(spaceMembers.filter((member) => member.status === 'active').map((member) => String(member.userId)));
  const homes = chat.channel?.shared ? await homesOf(chat, ids.map(String), { id: from, members: activeHere }) : null;
  return { spaceMemberById, homes };
}

export async function chatDetail(chatId: string, userId: Types.ObjectId, viewingSpaceId?: string) {
  // Membership first: without it, the gap between «does not exist» and «not
  // allowed» would let anyone probe for other people's chats.
  if (!Types.ObjectId.isValid(chatId)) return null;
  const chat = await ChatModel.findOne({ _id: chatId, 'members.userId': userId }).lean();
  if (!chat) return null;
  // A hidden member of the space is not among the people the others see (`hiddenMembers.ts`).
  const [hiddenBySpace, people] = await Promise.all([
    hiddenMembersOf([chat.workspaceId]),
    UserModel.find({ _id: { $in: chat.members.map((m) => m.userId) } })
      .select('name phone avatarUrl app')
      .lean<{ _id: unknown; name?: string; phone: string; avatarUrl?: string; app?: unknown }[]>(),
  ]);
  const hidden = hiddenInChat(hiddenBySpace, chat, String(userId));
  const shownMembers = chat.members.filter((m) => !hidden.has(String(m.userId)));
  const ids = shownMembers.map((m) => m.userId);
  const personById = new Map(people.map((person) => [String(person._id), person]));
  const { spaceMemberById, homes } = await spaceSideOf(chat, ids, String(userId), viewingSpaceId);
  // In a 1:1 the photo IS the other person's profile photo (FL9), as in the list.
  const other = chat.kind === 'direct' ? people.find((person) => String(person._id) !== String(userId)) : undefined;
  const photo = chat.avatarUrl ?? other?.avatarUrl;
  return {
    id: String(chat._id),
    kind: chat.kind,
    name: chat.name,
    descripcion: chat.descripcion,
    funAllowed: chat.funAllowed === true,
    // Pending 8: what the members may do; the screen shows it to everyone and lets admins change it.
    ...(chat.kind === 'group' ? { memberPermissions: memberPermissionsOf(chat.memberPermissions) } : {}),
    birthdaysOn: chat.birthdaysOn === true,
    // José 30/11: the «Categorías» switch of the settings (`chatCategories.ts` in shared).
    ...(categoriesOn(chat.linkSorting) && categoriesAllowedIn(chat) ? { linksSorted: true } : {}),
    ...(chat.debtId ? { debtId: String(chat.debtId) } : {}),
    // Pending 9: only whoever blocked learns it; the other side sees a normal 1:1.
    ...routinesOf(chat.members.find((m) => String(m.userId) === String(userId))),
    ...(chat.kind === 'direct' ? { blockedByMe: (chat.blockedBy ?? []).some((id) => String(id) === String(userId)) } : {}),
    encrypted: chat.encrypted === true,
    // José 13/11: hidden in this chat's space, he only reads (`hiddenMembers.ts`).
    ...(isIncognitoIn(hiddenBySpace, chat.workspaceId, String(userId)) ? { incognito: true } : {}),
    // R31/10-B6: the chat's timer; 0 = off.
    disappearSeconds: chat.disappearSeconds ?? 0,
    // Pending 93: a channel's admins change who finds it; #general is always public.
    ...(chat.channel ? { channel: { visibility: chat.channel.visibility, general: chat.name === GENERAL_CHANNEL, ...(chat.channel.shared ? { shared: true } : {}), ...(chat.workspaceId ? { workspaceId: String(chat.workspaceId) } : {}) } } : {}),
    // MY mute (it is per person): the detail's switch shows it as it is,
    // instead of always starting off.
    // R31/10: muted only while it holds, with its end («Silenciado hasta…»).
    ...muteStateOf(chat.members.find((m) => String(m.userId) === String(userId))),
    avisos: notificationLevel(chat.members.find((m) => String(m.userId) === String(userId)) ?? {}),
    avatarUrl: photo ? toAbsoluteMediaUrl(photo) : undefined,
    members: shownMembers.map((m) => {
      const person = personById.get(String(m.userId));
      const inSpace = spaceMemberById.get(String(m.userId));
      return {
        id: String(m.userId),
        name: person?.name ?? null,
        // An installed app (Lila) has no phone to show: its `phone` is an internal key. Its pill says «App».
        phone: person?.app ? null : (person?.phone ?? null),
        ...(person?.app ? { app: true } : {}),
        // Each person's photo (FL13d): the detail and the group's bubbles.
        avatarUrl: person?.avatarUrl ? toAbsoluteMediaUrl(person.avatarUrl) : undefined,
        role: m.role ?? 'member',
        esYo: String(m.userId) === String(userId),
        ...(inSpace ? { spaceRole: inSpace.role, ...(inSpace.title ? { title: inSpace.title } : {}) } : {}),
        ...(homes?.get(String(m.userId)) ? { space: homes.get(String(m.userId)) } : {}),
      };
    }),
  };
}
