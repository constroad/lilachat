import type { GalleryItem } from './botBlocks.js';
import type { BotCard } from './bots.js';
import { isBotFilePlace, WHATSAPP_CAPTION_MAX, whatsappRetrySeqs, type WhatsappChoice, type WhatsappMark, type WhatsappSendRequest } from './clientWhatsapp.js';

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

/** A line of the tab's log, as much as a retry reads of it. */
type LoggedSend = { kind: string; status: string; text?: string; group: string; groupKey?: string; files: readonly { seq: number; file?: number }[] };
const GONE: readonly string[] = ['sent', 'sending'];

/** The bot photo of a line of the log: its message and its place; null for a person's photos or a text. */
function botPlaceOf(entry: LoggedSend): { seq: number; file: number } | null {
  const [one] = entry.files;
  return entry.kind === 'files' && entry.files.length === 1 && one && isBotFilePlace(one.file) ? { seq: one.seq, file: one.file } : null;
}

/** The group of that line: by its key, else (a server that does not send it) by its name; never another group. */
const choiceOfEntry = (entry: LoggedSend, choices: readonly WhatsappChoice[]): WhatsappChoice | undefined => (entry.groupKey ? choices.find((one) => one.key === entry.groupKey) : choices.find((one) => one.group.name === entry.group));

/**
 * «Enviar de nuevo» of a bot photo or video that failed (José 25/12: seq 431 stayed failed; the retry took the
 * person's path and found nothing): the same request as its send — that place of that message, its message, the same
 * group. Null once that place went or is going (each send of it is a line of the log, written with its
 * `whatsappFiles` mark), for any other line, or when the group is no longer the client's.
 */
export function whatsappBotFileRetry(entry: LoggedSend, log: readonly LoggedSend[], choices: readonly WhatsappChoice[]): WhatsappSendRequest | null {
  const place = entry.status === 'failed' ? botPlaceOf(entry) : null;
  if (!place) return null;
  const gone = log.some((other) => other !== entry && GONE.includes(other.status) && botPlaceOf(other)?.seq === place.seq && botPlaceOf(other)?.file === place.file);
  const choice = choiceOfEntry(entry, choices);
  if (gone || !choice) return null;
  const message = captionOf(entry);
  return { seqs: [place.seq], answer: 'send', groupKey: choice.key, ...(choice.serviceId ? { serviceId: choice.serviceId } : {}), ...(message ? { message } : {}), file: place.file };
}

/** The line's message as a caption: trimmed and clipped; empty when it had none. */
const captionOf = (entry: LoggedSend): string => entry.text?.trim().slice(0, WHATSAPP_CAPTION_MAX) ?? '';

/**
 * What «Enviar de nuevo» does: a person's photos open the send sheet with what did not go and the line's message
 * (José 26/12: the sheet opened empty and only the video reached the group); a bot's photo posts its send again.
 */
export type WhatsappRetry = { kind: 'sheet'; seqs: number[]; message?: string } | { kind: 'post'; body: WhatsappSendRequest };

/** «Enviar de nuevo» of a line of the tab, the one rule of web and APK; null when nothing of it can go again. */
export function whatsappRetryOf(entry: LoggedSend, view: { log: readonly LoggedSend[]; choices: readonly WhatsappChoice[]; marks: readonly WhatsappMark[] }): WhatsappRetry | null {
  const body = whatsappBotFileRetry(entry, view.log, view.choices);
  if (body) return { kind: 'post', body };
  const seqs = whatsappRetrySeqs(entry, view.marks);
  const message = captionOf(entry);
  return seqs.length ? { kind: 'sheet', seqs, ...(message ? { message } : {}) } : null;
}

/** Whether every file of a failed line reached the group since: a person's by its mark, a bot's by a later line that went. */
function wentSince(entry: LoggedSend, log: readonly LoggedSend[], marks: readonly WhatsappMark[]): boolean {
  if (entry.kind !== 'files' || entry.status !== 'failed' || !entry.files.length) return false;
  const place = botPlaceOf(entry);
  if (place) return log.some((other) => other !== entry && other.status === 'sent' && botPlaceOf(other)?.seq === place.seq && botPlaceOf(other)?.file === place.file);
  if (entry.files.some((one) => one.file !== undefined)) return false;
  const sent = new Set(marks.filter((one) => one.status === 'sent').map((one) => one.seq));
  return entry.files.every((one) => sent.has(one.seq));
}

/**
 * The tab's lines with a failed one whose files all went since (its «Enviar de nuevo», another send) read as sent,
 * without the refusal nor the button (José 26/12: the 08:03 line stayed red after its video reached the group).
 */
export function settledWhatsappLog<E extends LoggedSend & { message?: string }>(log: readonly E[], marks: readonly WhatsappMark[]): E[] {
  return log.map((entry) => {
    if (!wentSince(entry, log, marks)) return entry;
    const { message: _refusal, ...rest } = entry;
    return { ...rest, status: 'sent' } as E;
  });
}
