import { tamanoDeBurbuja } from '@lilachat/shared';
import { miniaturaDe } from './filasDelChat';
import type { ChatMessage, PendingMessage } from './useChat';

/** A row of the conversation: confirmed by the server, or still on its way. */
export type Row = ChatMessage | PendingMessage;

export const isPending = (row: Row): row is PendingMessage => 'pending' in row && row.pending === true;

/** A file and not something to look at: photos and videos show; a PDF, an Excel or a zip go as a card. */
export const isFileMime = (mime?: string): boolean => {
  const type = mime ?? '';
  return type !== '' && !type.startsWith('image/') && !type.startsWith('video/');
};

/** A voice note: it plays right here. */
export const isVoiceMime = (mime?: string): boolean => (mime ?? '').startsWith('audio/');

/** A photo or video with its real shape (FL9); without dimensions, the square. */
export const photoStyle = (media: { width?: number; height?: number }) => {
  const { ancho, alto } = tamanoDeBurbuja(media);
  return { width: ancho, height: alto };
};

/** What the flat row draws: every message but the lines of the chat itself (notices, winks, nudges), which keep their own. */
export function drawsAsFlatRow(row: Row): boolean {
  if (isPending(row)) return true;
  return row.kind !== 'system' && !drawsAsFunLine(row);
}

/**
 * A nudge or a wink draws as its own line, and a poll or event as its card,
 * only while it exists: deleted for everyone it reads as a deleted message,
 * like any other (22/10: QA Ana's deleted winks kept their cards).
 */
export const drawsAsFunLine = (row: Row): boolean => !isPending(row) && !row.deletedAt && (row.kind === 'zumbido' || row.kind === 'guino');

export const drawsAsCard = (row: Row): boolean => !isPending(row) && !row.deletedAt && Boolean(row.ref);

/** A bot's card is a block of its own: it keeps its header and groups with no neighbour (José, 24/10). */
export const hasBotCard = (row: Row): boolean => !isPending(row) && !row.deletedAt && Boolean(row.card);

/** A shared location (pending 11) draws as its map card in the bubble AND the flat row; its `body` is only «Ubicación». */
export const sharedLocationOf = (row: Row): ChatMessage['location'] => {
  // A queued place (José 18/12) is a card already, with its clock.
  if (isPending(row)) return row.location;
  return row.kind === 'location' && !row.deletedAt ? row.location : undefined;
};

/** A shared contact (pending 9), the same way. */
export const sharedContactOf = (row: Row): ChatMessage['contact'] => (!isPending(row) && row.kind === 'contact' && !row.deletedAt ? row.contact : undefined);

/** A photo or video seen in the bubble (not a file card, not deleted): the hour goes ON the picture. */
export function isVisiblePhoto(row: Row): boolean {
  if (isPending(row)) return Boolean(row.mediaUri) && !isFileMime(row.mediaMime);
  return Boolean(row.media && miniaturaDe(row.media)) && !isFileMime(row.media?.mime) && !row.deletedAt;
}
