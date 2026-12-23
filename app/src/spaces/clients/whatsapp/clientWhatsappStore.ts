import { WHATSAPP_SEND_FAILED, WHATSAPP_UNDO_MS, whatsappPendingLine, whatsappSentChip, whatsappWaitingChip, withAlbumMates, type WhatsappAnswer, type WhatsappChoice, type WhatsappMark, type WhatsappOffer, type WhatsappPending, type WhatsappSendRequest } from '@lilachat/shared';
import { BASE_URL } from '../../../api/client';
import { jsonCall } from '../../../api/jsonCall';

/**
 * The client's WhatsApp group on the phone (José 23/12), as on the web: what `GET …/clients/:clientId/whatsapp`
 * says — the groups, what waits, each photo's mark, what went — and what an admin sends by hand (the send sheet's
 * photos and a message for the group). The server says the rest by the socket (`client.whatsapp`).
 * Only a space admin gets a view: any other answer (403) is no view, and nothing of this is drawn.
 */
export type WhatsappLogEntry = { id: string; kind: 'text' | 'files'; text?: string; files: { seq: number; kind: string }[]; group: string; by: string; status: 'sending' | 'sent' | 'failed'; message?: string; at: string };
export type ClientWhatsappView = { choices: WhatsappChoice[]; default_key: string | null; can_write: boolean; offer: WhatsappOffer | null; pending: WhatsappPending | null; marks: WhatsappMark[]; log: WhatsappLogEntry[] };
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

type MediaMessage = { seq: number; kind: string; deletedAt?: string | null; bot?: boolean; media?: { mediaId?: string; mime?: string; animated?: boolean; thumbUrl?: string; url?: string } | null };

/** A photo or video of a person (not a GIF, not a bot's): what can go to the group, as the server takes it. */
export function isWhatsappForwardable(message: MediaMessage): boolean {
  const media = message.media;
  if (message.deletedAt || message.bot || !media?.mediaId || media.animated) return false;
  if (message.kind === 'image') return Boolean(media.mime?.startsWith('image/'));
  return message.kind === 'video' && Boolean(media.mime?.startsWith('video/'));
}

/** The selection bar offers «Enviar al grupo de WhatsApp» only when everything chosen is a photo or a video. */
export const whatsappActionOffered = (messages: readonly MediaMessage[]): boolean => messages.length > 0 && messages.every(isWhatsappForwardable);

/** The chat's own messages for a set, oldest first (the sheet's thumbnails); what is not loaded is left out. */
export function askItems<T extends MediaMessage>(seqs: readonly number[], messages: readonly T[]): T[] {
  const wanted = new Set(seqs);
  return messages.filter((one) => wanted.has(one.seq) && one.media).sort((a, b) => a.seq - b.seq);
}

/** How many photos and videos are picked, for the question; a photo not loaded counts as a photo. */
export function pickedCounts(seqs: readonly number[], messages: readonly MediaMessage[]): { photos: number; videos: number } {
  const kinds = new Map(messages.map((one) => [one.seq, one.kind]));
  const videos = seqs.filter((seq) => kinds.get(seq) === 'video').length;
  return { photos: seqs.length - videos, videos };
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

/** «Enviar N»: nothing leaves for `ms`; `cancel` («Deshacer», or leaving the chat) stops it and says whether it was in time. */
export function startUndoWindow(onCommit: () => void, ms: number = WHATSAPP_UNDO_MS): { cancel: () => boolean } {
  let settled = false;
  const timer = setTimeout(() => {
    settled = true;
    onCommit();
  }, ms);
  return {
    cancel: () => {
      if (settled) return false;
      settled = true;
      clearTimeout(timer);
      return true;
    },
  };
}

/** «Enviar N» in the sheet: nothing is posted for `ms`; once it ends the photos go, and `onResult` gets the refusal or null. */
export function sendAfterUndo(target: WhatsappTarget, body: WhatsappSendRequest, handlers: { onPosting: () => void; onResult: (failed: string | null) => void }, ms: number = WHATSAPP_UNDO_MS): { cancel: () => boolean } {
  return startUndoWindow(() => {
    handlers.onPosting();
    void forwardToWhatsapp(target, body).then(handlers.onResult);
  }, ms);
}

/** The newest photo or video of the chat: when it changes the view is read again. */
export function lastMediaSeqOf(messages: readonly { seq: number; kind: string }[]): number {
  return messages.reduce((last, one) => (one.kind === 'image' || one.kind === 'video' ? Math.max(last, one.seq) : last), 0);
}

/** «1 foto · 2 videos». */
export function filesLine(entry: Pick<WhatsappLogEntry, 'files'>): string {
  const photos = entry.files.filter((one) => one.kind === 'image').length;
  return countsLine({ photos, videos: entry.files.length - photos });
}

/** «2 fotos», «1 foto · 1 video», «3 videos». */
export function countsLine({ photos, videos }: { photos: number; videos: number }): string {
  return [photos ? `${photos} ${photos === 1 ? 'foto' : 'fotos'}` : null, videos ? `${videos} ${videos === 1 ? 'video' : 'videos'}` : null].filter(Boolean).join(' · ');
}

const TIME = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** «José · 23 dic, 10:00 a. m.» under an entry of the tab. */
export const entryMeta = (entry: Pick<WhatsappLogEntry, 'by' | 'at'>): string => `${entry.by} · ${TIME.format(new Date(entry.at))}`;

/** The sheet's main button: «Enviar N», or «Reintentar» after a failure. */
export const sendLabel = (count: number, problem: string | null | undefined): string => (problem ? 'Reintentar' : `Enviar ${count}`);

export async function loadClientWhatsapp(target: WhatsappTarget): Promise<ClientWhatsappView | null> {
  const reply = await jsonCall<ClientWhatsappView>(pathOf(target), target.jwt);
  if (!reply.ok) return null;
  return { ...reply.data, pending: reply.data.pending ?? null, marks: reply.data.marks ?? [] };
}

/** One answer for some photos; null when it went, else what to show. */
export async function forwardToWhatsapp(target: WhatsappTarget, body: WhatsappSendRequest): Promise<string | null> {
  const reply = await jsonCall(`${pathOf(target)}/forward`, target.jwt, { method: 'POST', body: JSON.stringify(body) });
  return reply.ok ? null : (reply.message ?? WHATSAPP_SEND_FAILED);
}

/** A message for the group, written by an admin; null when it was sent. */
export async function writeToWhatsapp(target: WhatsappTarget, body: { text: string; groupKey: string; serviceId?: string }): Promise<string | null> {
  const reply = await jsonCall(`${pathOf(target)}/messages`, target.jwt, { method: 'POST', body: JSON.stringify(body) });
  return reply.ok ? null : (reply.message ?? WHATSAPP_SEND_FAILED);
}
