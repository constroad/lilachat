import type { ContactNote, MemberPermissions, NotificationLevel, QuietHours } from '@lilachat/shared';
import type { Miembro } from './ParticipantesDelGrupo';

/** What `GET /api/chats/:id/detail` says of a chat, as its info screen reads it. */
export type ChatDetail = {
  id: string;
  kind: 'direct' | 'group' | 'notas';
  name?: string;
  /** A group's or a note's description (20/10). */
  descripcion?: string;
  avatarUrl?: string;
  encrypted: boolean;
  /** Whether I muted this chat (FL8). */
  muted?: boolean;
  mutedUntil?: string;
  disappearSeconds?: number;
  /** E3b: todo / menciones / nada; a server without it leaves only `muted`. */
  avisos?: NotificationLevel;
  /** Nudges and winks in a group, switched on by an admin (21/10). */
  funAllowed?: boolean;
  /** What the members may do (pending 8). */
  memberPermissions?: MemberPermissions;
  /** Pending 9: in a 1:1, whether I blocked the other one. Pending 17: my own routines here. */
  blockedByMe?: boolean;
  routines?: { quietHours?: QuietHours; contactNote?: ContactNote };
  birthdaysOn?: boolean;
  /** José 30/11: «Categorías» on. */
  linksSorted?: boolean;
  /** A channel (pending 93): who finds it, and whether it is #general. */
  channel?: { visibility: 'public' | 'private'; general: boolean; /** José 11/11: shared with other spaces, and its owner space. */ shared?: boolean; workspaceId?: string };
  members: Miembro[];
};
