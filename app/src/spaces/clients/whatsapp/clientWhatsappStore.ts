import { botFileKind, whatsappCaptionOfSeqs, isWhatsappForwardable, readableFileName, WHATSAPP_SEND_FAILED, WHATSAPP_UNDO_MS, whatsappCounts, whatsappCountsLine, whatsappPendingLine, whatsappRetryOf, whatsappSentChip, whatsappWaitingChip, withAlbumMates, type WhatsappAnswer, type WhatsappChoice, type WhatsappCounts, type WhatsappMark, type WhatsappOffer, type WhatsappGroupView, type WhatsappPending, type WhatsappRetry, type WhatsappSendable, type WhatsappSendRequest, type GalleryItem } from '@lilachat/shared';
import { BASE_URL } from '../../../api/client';
import { jsonCall } from '../../../api/jsonCall';
import type { ChatMessage } from '../../../chat/useChat';

/**
 * The client's WhatsApp group on the phone (José 23/12), as on the web: what `GET …/clients/:clientId/whatsapp`
 * says — the groups, what waits, each photo's mark, what went — and what an admin sends by hand (the send sheet's
 * photos and a message for the group). The server says the rest by the socket (`client.whatsapp`).
 * Only a space admin gets a view: any other answer (403) is no view, and nothing of this is drawn.
 */
/** A file that went; `file` and `thumbUrl` for a bot's photo or video (José 25/12). */
export type WhatsappLogFile = { seq: number; kind: string; file?: number; thumbUrl?: string };
export type WhatsappLogEntry = { id: string; kind: 'text' | 'files'; text?: string; files: WhatsappLogFile[]; group: string; /** Its group's key; a server before 25/12 does not send it. */ groupKey?: string; by: string; status: 'sending' | 'sent' | 'failed'; message?: string; at: string };
export type ClientWhatsappView = { choices: WhatsappChoice[]; default_key: string | null; can_write: boolean; offer: WhatsappOffer | null; pending: WhatsappPending | null; marks: WhatsappMark[]; log: WhatsappLogEntry[]; /** The photos of what waits and what went, for chats that have not loaded them (José 24/12). */ thumbs?: ChatMessage[]; /** What the client's group wrote, from its mirror (José 24/12); null when it is not read. */ group?: WhatsappGroupView | null };
export type WhatsappTarget = { jwt: string; spaceId: string; clientId: string };

const pathOf = (target: WhatsappTarget) => `${BASE_URL}/api/workspaces/${target.spaceId}/clients/${target.clientId}/whatsapp`;

/** The chosen group, else the server's default, else the first; undefined when there is none. */
export function choiceOf(view: Pick<ClientWhatsappView, 'choices' | 'default_key'>, key: string | null): WhatsappChoice | undefined {
  return view.choices.find((one) => one.key === key) ?? view.choices.find((one) => one.key === view.default_key) ?? view.choices[0];
}

/** Where a send goes: the group and, for a service's own one, its service. */
export const groupOf = (choice: WhatsappChoice): { groupKey: string; serviceId?: string } => ({ groupKey: choice.key, ...(choice.serviceId ? { serviceId: choice.serviceId } : {}) });

/** One answer for some photos: `send` carries the group and the optional message; `later` and `skip`, only the photos. */
export function forwardBody(seqs: readonly number[], answer: WhatsappAnswer, choice?: WhatsappChoice, message?: string): WhatsappSendRequest {
  const sorted = [...seqs].sort((a, b) => a - b);
  if (answer !== 'send' || !choice) return { seqs: sorted, answer };
  const text = message?.trim() ?? '';
  return { seqs: sorted, answer, ...groupOf(choice), ...(text ? { message: text } : {}) };
}

/** A bot's photo or video picked for the group (José 25/12): its message, its place in `files`, and the message it starts with. */
export type BotFilePick = { seq: number; place: number; file: GalleryItem; caption: string };

/** «Enviar» of one bot photo: one message, one place, the group and the message as the admin left it. */
export function botFileSendRequest(pick: Omit<BotFilePick, 'caption'>, choice: WhatsappChoice, message: string): WhatsappSendRequest {
  const text = message.trim();
  return { seqs: [pick.seq], answer: 'send', ...groupOf(choice), ...(text ? { message: text } : {}), file: pick.place };
}

type ThumbOf = { seq: number; kind: string; media?: { url?: string; thumbUrl?: string; mime?: string } };

/** The sheet's thumbnail of a bot photo: the file itself. */
export const botFileThumb = ({ seq, file }: Omit<BotFilePick, 'caption'>): ThumbOf => ({ seq, kind: botFileKind(file), media: { url: file.url, ...(file.thumbUrl ? { thumbUrl: file.thumbUrl } : {}), mime: file.mime } });

/** What the tab draws for a file that went: a bot photo from its own picture, a person's from the chat. */
export function logThumbOf<T extends { seq: number }>(one: WhatsappLogFile, bySeq: ReadonlyMap<number, T>): T | ThumbOf {
  if (one.thumbUrl) return { seq: one.seq, kind: one.kind, media: { thumbUrl: one.thumbUrl } };
  return bySeq.get(one.seq) ?? { seq: one.seq, kind: one.kind };
}

/** «Enviar N» once the undo window ended: only the picked ones go, with the message; the ones left out stay as they were. */
export function sheetSendRequest(ask: readonly number[], picked: ReadonlySet<number>, choice: WhatsappChoice, message: string): WhatsappSendRequest | null {
  const chosen = ask.filter((seq) => picked.has(seq));
  return chosen.length ? forwardBody(chosen, 'send', choice, message) : null;
}

/**
 * The send sheet's photos (José 23/12: no banner any more): only what an admin opened by hand — the message's
 * «Enviar al grupo» or the tab's card. The server's `offer` and `pending` never open anything on their own.
 */
export function whatsappSheetSeqs(view: Pick<ClientWhatsappView, 'choices'> | null, opened: readonly number[] | null): number[] | null {
  return view?.choices.length && opened?.length ? [...opened] : null;
}

type MediaMessage = WhatsappSendable & { seq: number; kind: string; media?: { thumbUrl?: string; url?: string } | null };

/** The selection bar offers «Enviar al grupo de WhatsApp» only when everything chosen can go: photos, videos and documents. */
export const whatsappActionOffered = (messages: readonly MediaMessage[]): boolean => messages.length > 0 && messages.every(isWhatsappForwardable);

/** The chat's own messages for a set, oldest first (the sheet's thumbnails); what is not loaded is left out. */
export function askItems<T extends MediaMessage>(seqs: readonly number[], messages: readonly T[]): T[] {
  const wanted = new Set(seqs);
  return messages.filter((one) => wanted.has(one.seq) && one.media).sort((a, b) => a.seq - b.seq);
}

/** How many of each kind are picked; one not loaded counts as a photo. */
export function pickedCounts(seqs: readonly number[], messages: readonly MediaMessage[]): WhatsappCounts {
  const kinds = new Map(messages.map((one) => [one.seq, one.kind]));
  return whatsappCounts(seqs.map((seq) => kinds.get(seq)));
}

/** What a thumbnail is, for a screen reader: a document with its name. */
export function tileLabel(message: MediaMessage): string {
  if (message.kind === 'file') return `Archivo: ${readableFileName(message.media?.fileName)}`;
  return message.kind === 'video' ? 'Video' : 'Foto';
}

const GONE: readonly string[] = ['sent', 'sending'];

/** What «Enviar al grupo» opens the sheet with: the whole album of what was chosen, less what went (or is going). */
export const sheetSeqsFor = (selected: readonly number[], messages: Parameters<typeof withAlbumMates>[1], marks: readonly WhatsappMark[]): number[] => unsentSeqs(withAlbumMates(selected, messages), marks);

/** What of a set has not gone to the group yet (nor is going). */
export function unsentSeqs(seqs: readonly number[], marks: readonly WhatsappMark[]): number[] {
  const gone = new Set(marks.filter((one) => GONE.includes(one.status)).map((one) => one.seq));
  return seqs.filter((seq) => !gone.has(seq));
}

export type MarkChip = { kind: 'sent' | 'later'; text: string };

/** The chips under a photo or an album: «En el grupo · X» / «3 en el grupo · X» and «Sin enviar al grupo» / «3 sin enviar al grupo». */
export function markChips(seqs: readonly number[], marks: ReadonlyMap<number, WhatsappMark>, fallbackGroup: string): MarkChip[] {
  const own = seqs.map((seq) => marks.get(seq)).filter((one): one is WhatsappMark => Boolean(one));
  const sent = own.filter((one) => one.status === 'sent');
  const later = own.filter((one) => one.status === 'later');
  const group = sent.at(-1)?.group ?? fallbackGroup;
  const album = seqs.length > 1;
  const chips: MarkChip[] = [];
  if (sent.length) chips.push({ kind: 'sent', text: album ? `${sent.length} en el grupo · ${group}` : whatsappSentChip(group) });
  if (later.length) chips.push({ kind: 'later', text: album ? whatsappPendingLine(later.length) : whatsappWaitingChip });
  return chips;
}

/**
 * «Enviar N»: nothing leaves for `ms`. `cancel` («Deshacer») stops it and says whether it was in time; `flush` (the sheet
 * closed) sends it right away (José 25/12: closing the sheet in those 5 s lost the send without a word).
 */
export function startUndoWindow(onCommit: () => void, ms: number = WHATSAPP_UNDO_MS): { cancel: () => boolean; flush: () => boolean } {
  let settled = false;
  const settle = (): boolean => {
    if (settled) return false;
    settled = true;
    clearTimeout(timer);
    return true;
  };
  const timer = setTimeout(() => {
    if (settle()) onCommit();
  }, ms);
  return {
    cancel: settle,
    flush: () => {
      if (!settle()) return false;
      onCommit();
      return true;
    },
  };
}

type FailedReply = { ok: false; status?: number; error?: string; message?: string };

/** What a refused or failed send leaves in the phone's error report: status and code, never the message nor the group. */
export function whatsappRefusalLine(reply: FailedReply, body: WhatsappSendRequest): string {
  const place = body.file !== undefined ? ` file=${body.file}` : '';
  return reply.status ? `forward refused: ${reply.status} ${reply.error ?? 'unknown'}${place}` : `forward failed: no_connection${place}`;
}

type SendHandlers = { onPosting: () => void; onResult: (failed: string | null) => void; /** The refusal's line, for the error report. */ onReport?: (line: string) => void };

/** «Enviar N» in the sheet: nothing is posted for `ms` (or until the sheet closes); `onResult` gets the refusal or null. */
export function sendAfterUndo(target: WhatsappTarget, body: WhatsappSendRequest, handlers: SendHandlers, ms: number = WHATSAPP_UNDO_MS): { cancel: () => boolean; flush: () => boolean } {
  return startUndoWindow(() => {
    handlers.onPosting();
    void forwardToWhatsapp(target, body, handlers.onReport).then(handlers.onResult);
  }, ms);
}

/** The newest photo, video or document of the chat: when it changes the view is read again. */
export function lastMediaSeqOf(messages: readonly { seq: number; kind: string }[]): number {
  return messages.reduce((last, one) => (['image', 'video', 'file'].includes(one.kind) ? Math.max(last, one.seq) : last), 0);
}

/** «1 foto · 2 videos · 1 archivo». */
export const filesLine = (entry: Pick<WhatsappLogEntry, 'files'>): string => whatsappCountsLine(whatsappCounts(entry.files.map((one) => one.kind)));

const TIME = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** «José · 23 dic, 10:00 a. m.» under an entry of the tab. */
export const entryMeta = (entry: Pick<WhatsappLogEntry, 'by' | 'at'>): string => `${entry.by} · ${TIME.format(new Date(entry.at))}`;
/** «24 dic., 9:12 a. m.»: when the group wrote it. */
export const whatsappTimeOf = (at: string): string => TIME.format(new Date(at));

/** The sheet's main button: «Enviar N», or «Reintentar» after a failure. */
export const sendLabel = (count: number, problem: string | null | undefined): string => (problem ? 'Reintentar' : `Enviar ${count}`);

export async function loadClientWhatsapp(target: WhatsappTarget): Promise<ClientWhatsappView | null> {
  const reply = await jsonCall<ClientWhatsappView>(pathOf(target), target.jwt);
  if (!reply.ok) return null;
  return { ...reply.data, pending: reply.data.pending ?? null, marks: reply.data.marks ?? [], thumbs: reply.data.thumbs ?? [] };
}

/** One answer for some photos; null when it went, else what to show. */
export async function forwardToWhatsapp(target: WhatsappTarget, body: WhatsappSendRequest, onReport?: (line: string) => void): Promise<string | null> {
  const reply = await jsonCall(`${pathOf(target)}/forward`, target.jwt, { method: 'POST', body: JSON.stringify(body) });
  if (reply.ok) return null;
  onReport?.(whatsappRefusalLine(reply, body));
  return reply.message ?? WHATSAPP_SEND_FAILED;
}

/** «Enviar de nuevo» of a failed line (José 25/12): what of it can go again, and how; null when nothing can. */
export const retryOfEntry = (entry: WhatsappLogEntry, view: Pick<ClientWhatsappView, 'log' | 'choices' | 'marks'>): WhatsappRetry | null => whatsappRetryOf(entry, view);

/**
 * The message the send sheet opens with (José 26/12): a retry's, else the chosen photos' own texts (the long-press
 * «Enviar por WhatsApp» opened it empty and «Primer volquete» never reached the group); none when nothing has text.
 */
export const sheetCaptionFor = (seqs: readonly number[], message: string | undefined, messages: readonly { seq: number; body?: string | null }[]): string | undefined => message || whatsappCaptionOfSeqs(seqs, messages) || undefined;

/** The send sheet with these photos and, from a retry, the message of the line that failed (José 26/12). */
export type OpenWhatsappSheet = (seqs: number[], message?: string) => void;

/** A person's photos open the sheet with what did not go and its message; a bot's photo posts its send again. Null when it went, else what to show. */
export async function runWhatsappRetry(target: WhatsappTarget, retry: WhatsappRetry, openSheet: OpenWhatsappSheet, onReport?: (line: string) => void): Promise<string | null> {
  if (retry.kind === 'post') return forwardToWhatsapp(target, retry.body, onReport);
  if (retry.message) openSheet(retry.seqs, retry.message);
  else openSheet(retry.seqs);
  return null;
}

/** A message for the group, written by an admin; null when it was sent. */
export async function writeToWhatsapp(target: WhatsappTarget, body: { text: string; groupKey: string; serviceId?: string }): Promise<string | null> {
  const reply = await jsonCall(`${pathOf(target)}/messages`, target.jwt, { method: 'POST', body: JSON.stringify(body) });
  return reply.ok ? null : (reply.message ?? WHATSAPP_SEND_FAILED);
}
