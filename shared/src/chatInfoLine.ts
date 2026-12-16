import { groupSubtitle, membersHeading, type ChatDetailKind } from './chatDetailTabs.js';
import { formatPhoneDisplay } from './phone.js';

/** The line under the name in the chat info (prototype `info`): «Canal de CONSTROAD · 12 miembros». */
export function chatInfoLine(chat: { kind: ChatDetailKind; channel: boolean; members: number; spaceName?: string; phone?: string | null }): string {
  if (chat.kind === 'notas') return 'Solo tú lo ves';
  if (chat.kind === 'direct') return formatPhoneDisplay(chat.phone ?? '');
  if (!chat.channel) return groupSubtitle(chat.members);
  return `${chat.spaceName ? `Canal de ${chat.spaceName}` : 'Canal'} · ${membersHeading(chat.members)}`;
}

export const leaveLabel = (channel: boolean): string => (channel ? 'Salir del canal' : 'Salir del grupo');
