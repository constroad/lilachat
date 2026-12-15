import { Link2 } from 'lucide-react';
import { formatChatTimestamp, resolveChatPreview } from '@lilachat/shared';
import { PendingMarker } from '../chat/queue/PendingMarker';
import { ChannelTile } from '../ui/ChannelTile';
import type { ChatSummary } from '../chat/types';

/** The last line of a channel, with the list's engine; a system notice says nothing useful there. */
function channelPreview(chat: ChatSummary): string {
  const last = chat.lastMessage;
  if (!chat.typingName && (!last || last.kind === 'system')) return '';
  return resolveChatPreview({ typing: Boolean(chat.typingName), lastBody: last?.body, lastKind: last?.kind, lastMime: last?.mime, eliminado: Boolean(last?.deletedAt), enHilo: last?.hiloDe !== undefined }).text;
}

/**
 * A channel in the space list (One UI redesign, José 15/12; before the short
 * «# name» row of `s-03`): its colored tile, the name (bold with something
 * new) and its time or count, and the last message under it.
 * `nested`: inside a shared block, indented under its header and without the link mark the header already shows.
 */
export function ChannelRow(props: { chat: ChatSummary; open: boolean; onOpen: () => void; nested?: boolean }) {
  const { chat } = props;
  const unread = chat.unread > 0;
  const linked = !props.nested && (chat.channel?.shared || chat.sharedFrom);
  const preview = channelPreview(chat);
  return (
    <button type="button" data-testid={`canal-fila-${chat.id}`} aria-current={props.open} onClick={props.onOpen} className={`flex min-h-[64px] w-full items-center gap-3 py-2.5 text-left ${props.nested ? 'pl-8 pr-4' : 'px-4'} ${props.open ? 'bg-surface shadow-sm dark:bg-primary/10 dark:shadow-none' : 'hover:bg-background'}`}>
      <ChannelTile name={chat.name} isPrivate={chat.channel?.visibility === 'private'} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className={`min-w-0 flex-1 truncate text-sm ${unread ? 'font-bold' : 'font-semibold'} ${props.open ? 'text-primary' : ''}`}>{chat.name}</span>
          {linked ? <Link2 size={13} aria-label="Compartido con otros espacios" className="shrink-0 text-on-surface-variant" /> : null}
          {chat.lastMessage ? <span className={`shrink-0 text-[11px] ${unread ? 'font-semibold text-primary' : 'text-on-surface-variant'}`}>{formatChatTimestamp(chat.lastMessage.at)}</span> : null}
        </span>
        <span className="mt-0.5 flex items-center gap-2">
          <span className={`min-w-0 flex-1 truncate text-[13px] ${chat.typingName ? 'italic text-primary' : 'text-on-surface-variant'}`}>{preview}</span>
          <PendingMarker chatId={chat.id} />
          {unread ? <span className="grid h-5 min-w-[20px] shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-on-primary">{chat.unread}</span> : null}
        </span>
      </span>
    </button>
  );
}
