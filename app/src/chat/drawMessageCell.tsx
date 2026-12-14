import { memo, useCallback, useMemo, useSyncExternalStore, type ComponentProps, type ReactElement } from 'react';
import { View } from 'react-native';
import { memberBadge, prospectAuthorView, type MemberPill } from '@lilachat/shared';
import { DivisorNoLeidos } from './useDivisorNoLeidos';
import { DaySeparator, isPending, MessageRow, type Row } from './MessageRow';
import { ChipDeHilo } from './ChipDeHilo';
import { PastillaDeReacciones } from './reacciones/PastillaDeReacciones';
import type { ChatMessage } from './useChat';
import { FLAT_INDENT, FlatMessageRow } from './FlatMessageRow';
import { drawsAsFlatRow } from './rowKinds';
import { StickerPair } from './stickers/StickerMessage';
import type { MessageCell } from './messageCells';
import { chosenAmong, type SelectionStore } from './selectionStore';
import { anchorKey, useAnchorRef } from './messageAnchors';

type RowProps = ComponentProps<typeof MessageRow>;

/** What every cell reads from the chat: one object until one of these changes, so a send does not ask for every cell again (F4, 03/11). */
export type CellDrawContext = {
  chatId: string;
  myUserId: string;
  jwt: string;
  encrypted: boolean;
  isGroup: boolean;
  /** The Slack layout (design `s-01`). */
  flat: boolean;
  names: ReadonlyMap<string, string>;
  photos: ReadonlyMap<string, string>;
  /** Each member's role: the pill next to the name in the Slack format. */
  roles: ReadonlyMap<string, MemberPill>;
  /** The long-press selection, read per cell (José 14/12): choosing one message no longer redraws every row. */
  selection: SelectionStore;
  highlighted: number | null;
  searched: number | null | undefined;
  starred: ReadonlySet<number>;
  onOpenMedia: RowProps['onVerImagen'];
  onSelect: RowProps['onSeleccionar'];
  onReply: RowProps['onResponder'];
  onFailed: RowProps['onFallido'];
  onGoToQuote: RowProps['onTocarCita'];
  onOpenThread: (seq: number) => void;
  onReact: (seq: number, emoji: string | null) => void;
  onMoreEmojis: (seq: number) => void;
  onShowReactions: (seq: number) => void;
  onGreet?: () => void;
  onShowPerson?: (userId: string) => void;
};

type Placement = { centered: boolean; flatRow: boolean; indent: number | undefined; senderId: string };

/** What a cell draws from the selection: only its own messages' state. */
type DrawnCell = CellDrawContext & { chosen: ReadonlySet<number>; selecting: boolean };

const seqsOfCell = (cell: MessageCell): number[] => (cell.pair ? cell.pair.map((one) => one.seq) : isPending(cell.row) ? [] : [cell.row.seq]);

/**
 * One cell of the conversation: the day chip, the unread divider, the bubble
 * (or pair, or flat row) and what hangs below it. A component and not a plain
 * function since 14/12: it subscribes to the selection itself, so a cell
 * redraws only when its own messages are chosen or the selection mode turns
 * on or off. The emoji bar is no longer here: it floats (`MessageMenuOverlay`).
 */
export const MessageCellView = memo(function MessageCellView({ cell, chat }: { cell: MessageCell; chat: CellDrawContext }) {
  const seqs = useMemo(() => seqsOfCell(cell), [cell]);
  const { subscribe, get } = chat.selection;
  const selecting = useSyncExternalStore(subscribe, () => get().size > 0);
  const chosenKey = useSyncExternalStore(subscribe, () => chosenAmong(get(), seqs));
  const chosen = useMemo(() => new Set(chosenKey ? chosenKey.split(',').map(Number) : []), [chosenKey]);
  const firstRef = useAnchorRef('cell', seqs[0] === undefined ? null : anchorKey(chat.chatId, seqs[0]));
  const secondRef = useAnchorRef('cell', seqs[1] === undefined ? null : anchorKey(chat.chatId, seqs[1]));
  const cellRef = useCallback((view: View | null) => (firstRef(view), secondRef(view)), [firstRef, secondRef]);
  // The rest of an album or a pair is in its first cell; a notice deleted for everyone is not drawn.
  if (cell.hidden) return <></>;
  const drawn: DrawnCell = { ...chat, chosen, selecting };
  const placement = placementOf(cell.row, drawn);
  return (
    <View ref={cellRef} collapsable={false}>
      {cell.dayLabel ? <DaySeparator label={cell.dayLabel} /> : null}
      {cell.unreadCount !== undefined ? <DivisorNoLeidos cantidad={cell.unreadCount} /> : null}
      {drawBody(cell, drawn, placement)}
      {drawBelow(cell, drawn, placement)}
    </View>
  );
});

function placementOf(row: Row, chat: CellDrawContext): Placement {
  // A highlighted notice sits in the middle: so do its bar, reactions and thread chip (21/10).
  const centered = !isPending(row) && row.kind === 'system';
  const flatRow = chat.flat && drawsAsFlatRow(row);
  return { centered, flatRow, indent: flatRow ? FLAT_INDENT : undefined, senderId: isPending(row) ? chat.myUserId : String(row.senderId) };
}

const isChosen = (seq: number, chat: DrawnCell): boolean => chat.chosen.has(seq) || seq === chat.highlighted || seq === chat.searched;

function drawBody(cell: MessageCell, chat: DrawnCell, placement: Placement): ReactElement {
  if (cell.pair) return drawPair(cell, cell.pair, chat, placement);
  return placement.flatRow ? drawFlatRow(cell, chat, placement) : drawBubble(cell, chat);
}

function drawPair(cell: MessageCell, pair: readonly [ChatMessage, ChatMessage], chat: DrawnCell, placement: Placement): ReactElement {
  const { senderId } = placement;
  return (
    <StickerPair
      items={pair}
      mine={cell.mine}
      jwt={chat.jwt}
      delivery={(seq) => cell.pairDelivery?.[seq === pair[1].seq ? 1 : 0] ?? 'sent'}
      starred={(seq) => chat.starred.has(seq)}
      selected={(seq) => isChosen(seq, chat)}
      author={chat.isGroup && !cell.mine ? { name: chat.names.get(senderId) ?? '', photo: chat.photos.get(senderId) } : undefined}
      onSelect={chat.onSelect}
      selecting={chat.selecting}
    />
  );
}

function drawFlatRow(cell: MessageCell, chat: DrawnCell, placement: Placement): ReactElement {
  const { row } = cell;
  const { senderId } = placement;
  // A Dali prospect (16/11): their name and the WhatsApp pill, not the bot that delivered their words.
  const prospect = isPending(row) ? null : prospectAuthorView(row);
  return (
    <FlatMessageRow
      item={row}
      previous={cell.previous}
      myUserId={chat.myUserId}
      jwt={chat.jwt}
      linkPreview={!chat.encrypted}
      names={chat.names}
      everyName={chat.names}
      delivery={cell.delivery}
      authorName={prospect?.name ?? chat.names.get(senderId)}
      authorPhoto={prospect ? undefined : chat.photos.get(senderId)}
      badge={prospect ? prospect.badge : memberBadge({ ...chat.roles.get(senderId), isMe: cell.mine })}
      authorIsApp={!prospect && chat.roles.get(senderId)?.role === 'app'}
      quoted={cell.quoted}
      selected={!isPending(row) && isChosen(row.seq, chat)}
      selecting={chat.selecting}
      starred={!isPending(row) && chat.starred.has(row.seq)}
      onOpenMedia={chat.onOpenMedia}
      onSelect={chat.onSelect}
      onReply={chat.onReply}
      onFailed={chat.onFailed}
      onGoToQuote={chat.onGoToQuote}
      onOpenThread={chat.onOpenThread}
      onShowPerson={chat.onShowPerson}
    />
  );
}

function drawBubble(cell: MessageCell, chat: DrawnCell): ReactElement {
  const { row } = cell;
  const author = isPending(row) ? undefined : String(row.senderId);
  const prospect = isPending(row) ? null : prospectAuthorView(row);
  return (
    <MessageRow
      item={row}
      previous={cell.previous}
      next={cell.next}
      myUserId={chat.myUserId}
      jwt={chat.jwt}
      conVistaPrevia={!chat.encrypted}
      nombres={chat.isGroup ? chat.names : undefined}
      everyName={chat.names}
      entrega={cell.delivery}
      esGrupo={chat.isGroup}
      nombreAutor={prospect?.name ?? (author === undefined ? undefined : chat.names.get(author))}
      insignia={prospect?.badge}
      fotoAutor={author === undefined || prospect ? undefined : chat.photos.get(author)}
      onGreet={cell.greets ? chat.onGreet : undefined}
      onVerImagen={chat.onOpenMedia}
      onSeleccionar={chat.onSelect}
      enSeleccion={chat.selecting}
      onResponder={chat.onReply}
      citado={cell.quoted}
      seleccionado={!isPending(row) && isChosen(row.seq, chat)}
      onFallido={chat.onFailed}
      onTocarCita={chat.onGoToQuote}
      onAbrirHilo={chat.onOpenThread}
      destacado={!isPending(row) && chat.starred.has(row.seq)}
      album={cell.album}
      onShowPerson={chat.onShowPerson}
    />
  );
}

/** The reactions pill and the thread chip, under a confirmed message that was not deleted. */
function drawBelow(cell: MessageCell, chat: DrawnCell, placement: Placement): ReactElement | null {
  const { row } = cell;
  if (isPending(row) || row.deletedAt) return null;
  const withAvatar = chat.isGroup && !cell.mine;
  return (
    <>
      {row.reacciones?.length ? (
        <PastillaDeReacciones id={String(row.seq)} reacciones={row.reacciones} yo={chat.myUserId} mia={cell.mine} conAvatar={withAvatar} centered={placement.centered} indent={placement.indent} seq={row.seq} onTocar={chat.onShowReactions} />
      ) : null}
      {row.hilo && row.hilo.respuestas > 0 ? (
        <ChipDeHilo
          seq={row.seq}
          bubbleKey={`${row.chatId}:${row.seq}`}
          hilo={row.hilo}
          mia={cell.mine}
          conAvatar={withAvatar}
          centered={placement.centered}
          indent={placement.indent}
          nombres={chat.names}
          fotos={chat.photos}
          nuevas={cell.threadHasNew}
          onAbrir={chat.onOpenThread}
        />
      ) : null}
    </>
  );
}
