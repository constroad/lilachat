import { isAlbumId } from './albums.js';
import { BLOCK_LIMITS } from './botBlocks.js';
import { isOfficeDocument } from './officeDocs.js';

/**
 * The client's WhatsApp group from its channel (José 23/12): after photos or videos land in a client's channel an
 * admin is asked, on a banner that stays until someone answers, whether they go to the client's group too; a
 * «WhatsApp» tab, only when the client or a service has a group in Portal, shows what went and lets an admin write
 * to the group as the company's number (lila-app). The group is the service's in Portal, else the client's, never the
 * company's admin group (Portal decides; agentes passes `whatsapp_group {id, name}`). All of it is only for the space's
 * admins (José 23/12: «el tab de whatsapp solo lo ven los admin»). Reading the group comes later.
 * PURE: server, app, web.
 */
export type WhatsappGroup = { id: string; name: string };
/** One group to send to: a service's own one (with its service) or the client's. */
export type WhatsappChoice = { key: string; group: WhatsappGroup; serviceId?: string; label: string };
/** `later`: «Ahora no» — it waits a week in the pill and the tab, and can go any time (José 23/12). */
export type WhatsappForwardStatus = 'sending' | 'sent' | 'later' | 'skipped' | 'failed';
/** What happened to a photo or video of the channel with the group, on the message. */
export type WhatsappForward = { status: WhatsappForwardStatus; by: string; at: string; group?: string; message?: string };
/** How many of each kind go: `files` are PDFs and other documents (José 23/12). */
export type WhatsappCounts = { photos: number; videos: number; files: number };
/** What the banner asks about: these messages, how many of each. */
export type WhatsappOffer = { seqs: number[] } & WhatsappCounts & { sending?: true; failed?: string };
export type WhatsappAnswer = 'send' | 'later' | 'skip';
/** What waits after «Ahora no», and the mark of each recent photo or video (its bubble's chip). */
export type WhatsappPending = { seqs: number[] } & WhatsappCounts;
export type WhatsappMark = { seq: number; status: WhatsappForwardStatus; group?: string };
export type WhatsappSendRequest = { seqs: number[]; answer: WhatsappAnswer; groupKey?: string; serviceId?: string; /** Optional text that goes with the files (José 23/12). */ message?: string; /** One photo or video of a bot message, by its place in `files` (José 25/12, `whatsappBotFiles.ts`). */ file?: number };
export type WhatsappTextRequest = { text: string; groupKey: string; serviceId?: string };

/** Only what was posted in the last hours is offered: an old photo never asks again (and the banner starts empty). */
export const WHATSAPP_OFFER_WINDOW_MS = 12 * 3_600_000;
/** What «Ahora no» left waits this long in the pill and the tab; after it, only the message's menu sends it. */
export const WHATSAPP_PENDING_WINDOW_MS = 7 * 86_400_000;
/** After «Enviar», this long to undo before anything leaves (prototype 23/12). */
export const WHATSAPP_UNDO_MS = 5000;
export const WHATSAPP_SEND_MAX = 20;
export const WHATSAPP_TEXT_MAX = 4096;
/** The optional text that goes with the files, as Portal takes it. */
export const WHATSAPP_CAPTION_MAX = 1000;
export const WHATSAPP_SEND_FAILED = 'No se pudo enviar al grupo de WhatsApp. Prueba otra vez.';
export const WHATSAPP_ADMIN_ONLY = 'Solo un admin del espacio escribe al grupo como la empresa.';
export const WHATSAPP_CLIENT_GROUP_LABEL = 'Grupo del cliente';
export const WHATSAPP_FORWARD_EVENT = 'msg.whatsappForward';
export const WHATSAPP_LOG_EVENT = 'client.whatsapp';

/**
 * A message written in the client's WhatsApp group, as the GET brings it (José 24/12: «muéstralo solo para admins»).
 * It comes from the group's mirror that agentes keeps in a space of the same owner (`PUT /api/bots/whatsapp/:waId`).
 */
export type WhatsappGroupMedia = { mediaId?: string; url?: string; thumbUrl?: string; mime?: string; fileName?: string; sizeBytes?: number; width?: number; height?: number; durationMs?: number };
/** `groupKey`: the group's id; `own`: written by the company's line itself (`whatsappEchoes.ts`). */
export type WhatsappGroupMessage = { id: string; group: string; groupKey?: string; at: string; author: string | null; phone?: string; own?: true; kind: string; text?: string; media?: WhatsappGroupMedia };
/** Who wrote in the group lately, newest first. */
export type WhatsappGroupPerson = { name: string; phone?: string };
export type WhatsappGroupView = { messages: WhatsappGroupMessage[]; people: WhatsappGroupPerson[] };

/** What one sent from Obrix (a line of the log) and what the group wrote, in one timeline, oldest first. */
export type WhatsappTimelineItem<E> = { side: 'mine'; at: string; entry: E } | { side: 'group'; at: string; message: WhatsappGroupMessage };

export function whatsappTimeline<E extends { at: string }>(log: readonly E[], group: WhatsappGroupView | null | undefined): WhatsappTimelineItem<E>[] {
  const mine = log.map((entry) => ({ side: 'mine' as const, at: entry.at, entry }));
  const theirs = (group?.messages ?? []).map((message) => ({ side: 'group' as const, at: message.at, message }));
  return [...mine, ...theirs].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** Who wrote a group message when agentes did not name them. */
export const WHATSAPP_SOMEONE = 'Alguien del grupo';
const GROUP_FILE_KINDS: Record<string, string | null> = { image: 'image/jpeg', video: 'video/mp4', file: null };
const UNKNOWN_MIME = 'application/octet-stream';
/** A group message's file as the chat's viewer opens it (`ViewableFile` of fileViewer), with the message it came from. */
export type WhatsappGroupFile = { id: string; file: { url: string; name: string; mime?: string; thumbUrl?: string; when: string } };

/**
 * The group's photos, videos and documents, in order, for the chat's viewer (José 25/12: tapping a video of OBRA
 * AUCALLAMA handed its address to another app and the APK restarted). A photo or video the mirror brings without its
 * mime type takes one from its kind, so it still opens in the viewer and never outside the app.
 */
export function whatsappGroupFiles(messages: readonly WhatsappGroupMessage[]): WhatsappGroupFile[] {
  return messages.flatMap((message) => {
    const url = message.media?.url;
    if (!url || !(message.kind in GROUP_FILE_KINDS)) return [];
    const own = message.media?.mime && message.media.mime !== UNKNOWN_MIME ? message.media.mime : undefined;
    const mime = own ?? GROUP_FILE_KINDS[message.kind] ?? undefined;
    const name = message.kind === 'file' && message.media?.fileName ? message.media.fileName : (message.author ?? WHATSAPP_SOMEONE);
    return [{ id: message.id, file: { url, name, ...(mime ? { mime } : {}), ...(message.media?.thumbUrl ? { thumbUrl: message.media.thumbUrl } : {}), when: message.at } }];
  });
}

/** A Word, Excel or CAD plan the group sent, that the tab shows as its PDF (José 29/12, `whatsappFilePdfPath`). */
export const isWhatsappConvertible = (message: Pick<WhatsappGroupMessage, 'kind' | 'media'>): boolean =>
  message.kind === 'file' && Boolean(message.media?.url) && isOfficeDocument(message.media ?? {});

/** The people who wrote, from the newest message back, once each (by phone, else by name). */
export function whatsappGroupPeople(messages: readonly Pick<WhatsappGroupMessage, 'author' | 'phone' | 'at'>[]): WhatsappGroupPerson[] {
  const seen = new Set<string>();
  const people: WhatsappGroupPerson[] = [];
  for (const one of [...messages].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))) {
    if (!one.author) continue;
    const key = one.phone || one.author;
    if (seen.has(key)) continue;
    seen.add(key);
    people.push({ name: one.author, ...(one.phone ? { phone: one.phone } : {}) });
  }
  return people;
}

/** «Escriben: Ana, Luis y 3 más»: under the group's name in the tab. */
export function whatsappPeopleLine(people: readonly WhatsappGroupPerson[]): string {
  if (!people.length) return '';
  const names = people.slice(0, 2).map((one) => one.name);
  const rest = people.length - names.length;
  return `Escriben: ${names.join(', ')}${rest > 0 ? ` y ${rest} más` : ''}`;
}

/** The group header's line: whether what they write there reaches the tab. */
export const whatsappHeaderLine = (reads: boolean): string => (reads ? 'Grupo de WhatsApp del cliente · lo que escriben ahí llega aquí' : 'Grupo de WhatsApp del cliente · aquí queda lo que Obrix le envía');

const GROUP_JID = /^[A-Za-z0-9._:-]{1,100}@g\.us$/;
const NAME_MAX = 120;
const STATUSES: readonly WhatsappForwardStatus[] = ['sending', 'sent', 'later', 'skipped', 'failed'];
const OPEN: readonly string[] = ['pending', 'in_progress'];

const record = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {});
const trimmed = (raw: unknown, max: number): string => (typeof raw === 'string' ? raw.trim().slice(0, max) : '');

/** A group as agentes sends it; null for a person's chat, a missing name or anything else. */
export function whatsappGroupOf(raw: unknown): WhatsappGroup | null {
  const body = record(raw);
  const id = trimmed(body.id, 120);
  const name = trimmed(body.name, NAME_MAX);
  return GROUP_JID.test(id) && name ? { id, name } : null;
}

type GroupedService = { id: string; name: string; status: string; whatsapp_group?: WhatsappGroup };
type GroupedClient = { whatsapp_group?: WhatsappGroup; services: readonly GroupedService[] };

/** Where an open service's own group goes first, then the client's for the rest; each group once. */
export function whatsappChoices(client: GroupedClient): WhatsappChoice[] {
  const choices: WhatsappChoice[] = [];
  const add = (choice: WhatsappChoice) => {
    if (!choices.some((one) => one.key === choice.key)) choices.push(choice);
  };
  client.services.filter((one) => OPEN.includes(one.status) && one.whatsapp_group).forEach((one) => add({ key: one.whatsapp_group!.id, group: one.whatsapp_group!, serviceId: one.id, label: one.name }));
  if (client.whatsapp_group) add({ key: client.whatsapp_group.id, group: client.whatsapp_group, label: WHATSAPP_CLIENT_GROUP_LABEL });
  return choices;
}

/** The group of the service in course (its own, else the client's), else the client's, else the first. */
export function whatsappDefaultChoice(client: GroupedClient): WhatsappChoice | null {
  const choices = whatsappChoices(client);
  const working = client.services.find((one) => one.status === 'in_progress');
  const key = working?.whatsapp_group?.id ?? client.whatsapp_group?.id;
  return choices.find((one) => one.key === key) ?? choices[0] ?? null;
}

export const hasWhatsappGroup = (client: GroupedClient): boolean => whatsappChoices(client).length > 0;

type SendableMedia = { mediaId?: string; mime?: string; animated?: boolean; fileName?: string };
export type WhatsappSendable = { kind?: string; deletedAt?: string | Date | null; bot?: boolean; media?: SendableMedia | null };
type OfferMessage = WhatsappSendable & { seq: number; at: string; whatsappForward?: WhatsappForward | null };

/** Pages and programs, which a client should never receive from the company. */
const BLOCKED_MIME = /^(text\/html|application\/xhtml\+xml|image\/svg\+xml|text\/javascript|application\/(javascript|x-msdownload|x-msdos-program|x-msi|x-sh|x-apple-diskimage|java-archive|vnd\.android\.package-archive|vnd\.microsoft\.portable-executable))\b/i;
const BLOCKED_NAME = /\.(html?|xhtml|shtml|svgz?|m?js|exe|msi|bat|cmd|com|scr|ps1|vbs|sh|apk|jar|dmg|pkg)$/i;

/** A photo, a video or a document of a person: what can go to the group. The one rule of server, web and APK. */
export function isWhatsappForwardable(message: WhatsappSendable): boolean {
  const media = message.media;
  if (message.deletedAt || message.bot || !media?.mediaId || media.animated) return false;
  if (message.kind === 'image') return Boolean(media.mime?.startsWith('image/'));
  if (message.kind === 'video') return Boolean(media.mime?.startsWith('video/'));
  return message.kind === 'file' && !BLOCKED_MIME.test(media.mime ?? '') && !BLOCKED_NAME.test(media.fileName ?? '');
}

/** How many of each kind; a message not loaded counts as a photo. */
export function whatsappCounts(kinds: readonly (string | undefined)[]): WhatsappCounts {
  const videos = kinds.filter((one) => one === 'video').length;
  const files = kinds.filter((one) => one === 'file').length;
  return { photos: kinds.length - videos - files, videos, files };
}

const some = (count: number, one: string): string | null => (count ? `${count} ${one}${count === 1 ? '' : 's'}` : null);
/** «2 fotos · 1 video · 1 archivo». */
export const whatsappCountsLine = ({ photos, videos, files }: WhatsappCounts): string => [some(photos, 'foto'), some(videos, 'video'), some(files, 'archivo')].filter(Boolean).join(' · ');

/** What a document's tile says: «PDF», «XLSX», else «Archivo». */
export function whatsappFileTag(media: { fileName?: string; mime?: string } | null | undefined): string {
  const extension = /\.([a-z0-9]{2,5})$/i.exec(media?.fileName?.trim() ?? '')?.[1];
  if (extension) return extension.toUpperCase();
  return media?.mime === 'application/pdf' ? 'PDF' : 'Archivo';
}

const ANSWERS: readonly (WhatsappForwardStatus | undefined)[] = ['sent', 'later', 'skipped'];
const answered = (message: OfferMessage): boolean => ANSWERS.includes(message.whatsappForward?.status);
const countOf = (messages: readonly OfferMessage[]) => ({ seqs: messages.map((one) => one.seq), ...whatsappCounts(messages.map((one) => one.kind)) });

/** The photos and videos posted after the last answer and in the last hours; null when there is nothing to ask. */
export function whatsappOffer(messages: readonly OfferMessage[], now: number): WhatsappOffer | null {
  const sorted = [...messages].sort((a, b) => a.seq - b.seq);
  const lastAnswer = sorted.reduce((last, one) => (answered(one) ? one.seq : last), -1);
  const asked = sorted.filter((one) => one.seq > lastAnswer && one.kind !== 'file' && isWhatsappForwardable(one) && !answered(one) && now - Date.parse(one.at) <= WHATSAPP_OFFER_WINDOW_MS).slice(-WHATSAPP_SEND_MAX);
  if (!asked.length) return null;
  const failed = [...asked].reverse().find((one) => one.whatsappForward?.status === 'failed')?.whatsappForward?.message;
  const sending = asked.some((one) => one.whatsappForward?.status === 'sending');
  return { ...countOf(asked), ...(sending ? { sending: true as const } : {}), ...(!sending && failed ? { failed } : {}) };
}

/** What «Ahora no» left this week, oldest first; null when nothing waits. */
export function whatsappPending(messages: readonly OfferMessage[], now: number): WhatsappPending | null {
  const waiting = [...messages].sort((a, b) => a.seq - b.seq).filter((one) => isWhatsappForwardable(one) && one.whatsappForward?.status === 'later' && now - Date.parse(one.at) <= WHATSAPP_PENDING_WINDOW_MS);
  return waiting.length ? countOf(waiting) : null;
}

/**
 * The chat's messages plus the GET's `thumbs` it has not loaded, oldest first (José 24/12). The tab and the send
 * sheet drew their thumbnails from the chat's loaded page only, so a photo of hours ago (what waits, what went) was
 * an empty grey square. What the chat has wins: it is the freshest copy.
 */
export function withWhatsappThumbs<T extends { seq: number }>(messages: readonly T[], thumbs: readonly T[] | null | undefined): readonly T[] {
  if (!thumbs?.length) return messages;
  const loaded = new Set(messages.map((one) => one.seq));
  const missing = thumbs.filter((one) => !loaded.has(one.seq));
  return missing.length ? [...messages, ...missing].sort((a, b) => a.seq - b.seq) : messages;
}

/** The chat's messages plus an open thread's root and replies (José 25/12): «Enviar al grupo» from a thread finds them, their album and thumbnails. */
export function withThreadMessages<T extends { seq: number }>(messages: readonly T[], root: T | null | undefined, replies: readonly T[] | undefined): readonly T[] {
  const thread = [...(root ? [root] : []), ...(replies ?? [])].filter((one) => one.seq > 0);
  return withWhatsappThumbs(messages, thread);
}

/**
 * «Enviar de nuevo» on a failed send of a person's files in the tab (José 24/12): what of it has not reached the group
 * nor is on its way; nothing for a text, a send that went, or one whose photos all went since. A bot's photo (a file
 * with its place, `file`) has no photo of its own in the chat: it goes again by `whatsappBotFileRetry`.
 */
export function whatsappRetrySeqs(entry: { kind: string; status: string; files: readonly { seq: number; file?: number }[] }, marks: readonly WhatsappMark[]): number[] {
  if (entry.kind !== 'files' || entry.status !== 'failed' || entry.files.some((one) => one.file !== undefined)) return [];
  const gone = new Set(marks.filter((one) => one.status === 'sent' || one.status === 'sending').map((one) => one.seq));
  return entry.files.map((one) => one.seq).filter((seq) => !gone.has(seq));
}

/** «4 sin enviar al grupo»: the pill, the tab's card and the bubble's chip. */
export const whatsappPendingLine = (count: number): string => `${count} sin enviar al grupo`;
export const whatsappWaitingChip = 'Sin enviar al grupo';
export const whatsappSentChip = (groupName: string): string => `En el grupo · ${groupName}`;

function whatGoes({ photos, videos, files }: WhatsappCounts): string {
  const total = photos + videos + files;
  if (total === 1) return photos ? 'esta foto' : videos ? 'este video' : 'este archivo';
  if (photos === total) return `estas ${total} fotos`;
  return videos === total ? `estos ${total} videos` : `estos ${total} archivos`;
}

export const whatsappOfferQuestion = (counts: WhatsappCounts, groupName: string): string => `¿Enviamos ${whatGoes(counts)} al grupo de WhatsApp con el cliente «${groupName}»?`;
export const whatsappSentLine = (count: number, groupName: string): string => `${count === 1 ? 'Enviado' : `${count} enviados`} al grupo «${groupName}»`;

/** A file's place in a bot message (`whatsappBotFiles.ts`): 0 up to the gallery's limit. */
export const isBotFilePlace = (raw: unknown): raw is number => Number.isInteger(raw) && (raw as number) >= 0 && (raw as number) < BLOCK_LIMITS.gallery;

const keyOf = (raw: unknown): string | undefined => {
  const key = trimmed(raw, 120);
  return GROUP_JID.test(key) ? key : undefined;
};
const serviceOf = (raw: unknown): string | undefined => trimmed(raw, 64) || undefined;

/** The banner's answer: those messages (each once, oldest first, up to 20) and, to send, the group. */
export function whatsappSendRequestOf(raw: unknown): WhatsappSendRequest | null {
  const body = record(raw);
  const seqs = Array.isArray(body.seqs) ? [...new Set(body.seqs.filter((one): one is number => Number.isInteger(one) && one > 0))].sort((a, b) => a - b) : [];
  if (!seqs.length || seqs.length > WHATSAPP_SEND_MAX || (body.answer !== 'send' && body.answer !== 'later' && body.answer !== 'skip')) return null;
  if (body.answer !== 'send') return body.file === undefined ? { seqs, answer: body.answer } : null;
  const groupKey = keyOf(body.groupKey);
  const serviceId = serviceOf(body.serviceId);
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!groupKey || message.length > WHATSAPP_CAPTION_MAX) return null;
  // A bot's photo goes one at a time: one message, one place in its files.
  if (body.file !== undefined && (!isBotFilePlace(body.file) || seqs.length !== 1)) return null;
  const file = body.file as number | undefined;
  return { seqs, answer: 'send', groupKey, ...(serviceId ? { serviceId } : {}), ...(message ? { message } : {}), ...(file !== undefined ? { file } : {}) };
}

/** A message for the group, as an admin wrote it in the tab. */
export function whatsappTextOf(raw: unknown): WhatsappTextRequest | null {
  const body = record(raw);
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  const groupKey = keyOf(body.groupKey);
  const serviceId = serviceOf(body.serviceId);
  return text && text.length <= WHATSAPP_TEXT_MAX && groupKey ? { text, groupKey, ...(serviceId ? { serviceId } : {}) } : null;
}

/**
 * A file sent from the tab's own composer (José 24/12: the tab could not attach nor take photos). It goes up
 * through the chat's file queue like any photo of the channel, carrying this; once the last file of its batch is
 * up, the server sends the whole batch to that group, as «Enviar al grupo» of the photo's menu does.
 */
export type WhatsappUpload = { groupKey: string; serviceId?: string; batch: string; total: number };

/** The batch of one send from the tab: every file names it and how many go. */
export const whatsappUploadOfChoice = (choice: Pick<WhatsappChoice, 'key' | 'serviceId'>, total: number, batch: string): WhatsappUpload => ({ groupKey: choice.key, ...(choice.serviceId ? { serviceId: choice.serviceId } : {}), batch, total });

/** What each of `count` files sent together carries: one batch per 20 (Portal's most per send), in order. */
export function whatsappUploadsFor(choice: Pick<WhatsappChoice, 'key' | 'serviceId'>, count: number, newBatch: () => string): WhatsappUpload[] {
  const uploads: WhatsappUpload[] = [];
  for (let start = 0; start < count; start += WHATSAPP_SEND_MAX) {
    const size = Math.min(WHATSAPP_SEND_MAX, count - start);
    const batch = whatsappUploadOfChoice(choice, size, newBatch());
    for (let index = 0; index < size; index += 1) uploads.push(batch);
  }
  return uploads;
}

/** The same, as the strings of a multipart or JSON upload body. */
export function whatsappUploadFields(upload: WhatsappUpload): Record<string, string> {
  return { waGroupKey: upload.groupKey, ...(upload.serviceId ? { waServiceId: upload.serviceId } : {}), waBatch: upload.batch, waTotal: String(upload.total) };
}

/** What an upload body says about the group; null when it says nothing or anything is off. */
export function whatsappUploadOf(raw: unknown): WhatsappUpload | null {
  const body = record(raw);
  const groupKey = keyOf(body.waGroupKey);
  const total = Number(body.waTotal);
  if (!groupKey || !isAlbumId(body.waBatch) || !Number.isInteger(total) || total < 1 || total > WHATSAPP_SEND_MAX) return null;
  const serviceId = serviceOf(body.waServiceId);
  return { groupKey, ...(serviceId ? { serviceId } : {}), batch: body.waBatch, total };
}

/** The line of the tab for a batch: each file's own caption, once each, in order; none when no file had one. */
export function whatsappBatchText(captions: readonly (string | undefined)[]): string | undefined {
  const lines = [...new Set(captions.map((one) => one?.trim() ?? '').filter(Boolean))];
  return lines.length ? lines.join('\n').slice(0, WHATSAPP_TEXT_MAX) : undefined;
}

/**
 * The message a send to the group starts with, the one rule of every entry point (José 26/12: «Enviar por WhatsApp»
 * from the chat and «Enviar de nuevo» left the photo's text out): the texts of what goes, each once, in order, clipped
 * to a caption. Empty when none has text. The admin can still edit or clear it before «Enviar».
 */
export const whatsappCaptionOf = (texts: readonly (string | null | undefined)[]): string => whatsappBatchText(texts.map((one) => one ?? undefined))?.slice(0, WHATSAPP_CAPTION_MAX) ?? '';

/** The message of these messages, by their seqs and in the chat's order. */
export function whatsappCaptionOfSeqs(seqs: readonly number[], messages: readonly { seq: number; body?: string | null }[]): string {
  const chosen = new Set(seqs);
  return whatsappCaptionOf([...messages].filter((one) => chosen.has(one.seq)).sort((a, b) => a.seq - b.seq).map((one) => one.body));
}

/** What is still going up from the tab, one group per batch in the order it was sent (the tab draws each as one bubble). */
export function whatsappOutgoing<T extends { whatsapp?: WhatsappUpload }>(queue: readonly T[]): { batch: string; total: number; items: T[] }[] {
  const batches = new Map<string, { batch: string; total: number; items: T[] }>();
  for (const one of queue) {
    if (!one.whatsapp) continue;
    const found = batches.get(one.whatsapp.batch) ?? { batch: one.whatsapp.batch, total: one.whatsapp.total, items: [] };
    found.items.push(one);
    batches.set(one.whatsapp.batch, found);
  }
  return [...batches.values()];
}

export function whatsappForwardOf(raw: unknown): WhatsappForward | null {
  const body = record(raw);
  const status = body.status as WhatsappForwardStatus;
  if (!STATUSES.includes(status) || typeof body.by !== 'string' || typeof body.at !== 'string') return null;
  const group = trimmed(body.group, NAME_MAX);
  const message = trimmed(body.message, 300);
  return { status, by: body.by, at: body.at, ...(group ? { group } : {}), ...(message ? { message } : {}) };
}
