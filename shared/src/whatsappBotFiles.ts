import type { GalleryItem } from './botBlocks.js';
import type { BotCard } from './bots.js';
import { isBotFilePlace, WHATSAPP_CAPTION_MAX } from './clientWhatsapp.js';

/**
 * A bot's photo or video to the client's WhatsApp group, one at a time (José 25/12: tapping a photo offers the send,
 * with a message to edit per photo). A field observation's evidence lives in
 * the bot message's `files` (Constroad hosts, `validateBotFiles`), not as a chat photo, so a send names the message
 * and the file's place in it. PURE: server, app, web.
 */
const PLACE_LABEL = 'Ubicación';
const SENDABLE_MIME = /^(image\/(jpeg|png|webp|heic|heif|gif)|video\/)/i;

/** The photo or video at that place, if it is one that may go; null for anything else. */
export function botFileForwardable(files: readonly GalleryItem[] | null | undefined, place: number): GalleryItem | null {
  const file = isBotFilePlace(place) ? files?.[place] : undefined;
  return file && SENDABLE_MIME.test(file.mime) ? file : null;
}

export const botFileKind = (file: Pick<GalleryItem, 'mime'>): 'image' | 'video' => (file.mime.startsWith('video/') ? 'video' : 'image');

/** What the message for the group starts as: the observation and «Ubicación: …», for the admin to edit per photo. */
export function botFileCaption(card: Pick<BotCard, 'title' | 'fields'> | null | undefined): string {
  if (!card) return '';
  const place = card.fields.find((one) => one.label.trim().toLowerCase() === PLACE_LABEL.toLowerCase())?.value.trim();
  return [card.title.trim(), place ? `${PLACE_LABEL}: ${place}` : ''].filter(Boolean).join('\n').slice(0, WHATSAPP_CAPTION_MAX);
}
