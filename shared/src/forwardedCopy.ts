import type { BotCard } from './bots.js';
import type { BotBlock, GalleryItem } from './botBlocks.js';
import type { MessageRef } from './enElChat.js';

/**
 * What a forwarded copy carries (José 13/12: a card forwarded to another channel arrived as bare text,
 * without «Reenviado»). PURE: the server builds the copy from it and the clients ask it whether a message
 * can be forwarded. Files and cards go by reference: the same `mediaId`, URLs and payload, never re-uploaded.
 */
type ForwardMedia = { mediaId: string; album?: string } & Record<string, unknown>;
type ForwardLocation = { lat: number; lng: number; accuracy?: number; name?: string; address?: string; liveUntil?: unknown; endedAt?: unknown; updatedAt?: unknown };
type ForwardContact<UserId> = { name: string; phone: string; userId?: UserId };

/** `Kind`: the message kinds of whoever asks (the server's union, or a client's `string`). */
export type ForwardSource<Media extends ForwardMedia = ForwardMedia, UserId = unknown, Kind extends string = string> = {
  kind: Kind;
  body?: string;
  media?: Media;
  card?: BotCard;
  files?: GalleryItem[];
  ref?: MessageRef;
  location?: ForwardLocation;
  contact?: ForwardContact<UserId>;
  wink?: string;
  envelope?: unknown;
  deletedAt?: unknown;
};

export type ForwardedCopy<Media extends ForwardMedia = ForwardMedia, UserId = unknown, Kind extends string = string> = {
  kind: Kind | 'text' | 'location' | 'contact';
  body?: string;
  media?: Media;
  card?: BotCard;
  files?: GalleryItem[];
  location?: Pick<ForwardLocation, 'lat' | 'lng' | 'accuracy' | 'name' | 'address'>;
  contact?: ForwardContact<UserId>;
};

/** Said under a card whose buttons were left behind: they call the app of the original chat. */
export const FORWARDED_CARD_NOTE = 'Sus botones funcionan solo en el chat original.';

/** A poll, event, reminder, checklist or debt lives in its chat: its members answer it there. */
const REF_FALLBACK: Record<MessageRef['tipo'], { label: string; note: string }> = {
  encuesta: { label: 'Encuesta', note: 'Se vota en el chat donde se creó.' },
  evento: { label: 'Evento', note: 'Se confirma en el chat donde se creó.' },
  recordatorio: { label: 'Recordatorio', note: 'Suena en el chat donde se creó.' },
  checklist: { label: 'Lista', note: 'Se marca en el chat donde se creó.' },
  deuda: { label: 'Deuda', note: 'El detalle está en el chat de la deuda.' },
};

/** Nothing to copy: no content, a fun line or a notice of the group. */
const NOT_FORWARDED: readonly string[] = ['zumbido', 'guino', 'system'];

/** The copy of a message for another chat, or `null` when it cannot be forwarded. */
export function forwardedCopyOf<Media extends ForwardMedia, UserId, Kind extends string>(source: ForwardSource<Media, UserId, Kind>): ForwardedCopy<Media, UserId, Kind> | null {
  if (source.envelope || source.deletedAt || NOT_FORWARDED.includes(source.kind)) return null;
  const body = source.body?.trim() ? source.body : undefined;
  if (source.ref) return refAsText(source.ref, body);
  if (source.kind === 'location') return locationCopy(source.location, body);
  if (source.kind === 'contact' && source.contact) return { kind: 'contact', ...(body ? { body } : {}), contact: source.contact };
  return contentCopy(source, body);
}

/** Text, files, an app's card or album: the same content, by reference. */
function contentCopy<Media extends ForwardMedia, UserId, Kind extends string>(source: ForwardSource<Media, UserId, Kind>, body: string | undefined): ForwardedCopy<Media, UserId, Kind> | null {
  const copy: ForwardedCopy<Media, UserId, Kind> = { kind: source.kind };
  if (body) copy.body = body;
  if (source.media) copy.media = source.media;
  if (source.card) copy.card = cardWithoutCallbacks(source.card);
  if (source.files?.length) copy.files = source.files;
  return copy.body || copy.media || copy.card || copy.files ? copy : null;
}

export const isForwardable = (source: ForwardSource): boolean => forwardedCopyOf(source) !== null;

function refAsText(ref: MessageRef, body: string | undefined): ForwardedCopy<never, never, never> {
  const fallback = REF_FALLBACK[ref.tipo];
  return { kind: 'text', body: `${body ?? fallback.label}\n${fallback.note}` };
}

/** A live location goes as its last point: the copy must not keep moving with the original. */
function locationCopy(location: ForwardLocation | undefined, body: string | undefined): ForwardedCopy<never, never, never> | null {
  if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) return null;
  const { lat, lng, accuracy, name, address } = location;
  const point = { lat, lng, ...(accuracy !== undefined ? { accuracy } : {}), ...(name ? { name } : {}), ...(address ? { address } : {}) };
  return { kind: 'location', ...(body ? { body } : {}), location: point };
}

/**
 * Buttons and command rows call back the app installed in the ORIGINAL chat (and a report opens with its
 * space's permissions): the copy shows the same data, without them, and says so.
 */
function cardWithoutCallbacks(card: BotCard): BotCard {
  const { actions, ...rest } = card;
  const blocks = card.blocks?.map(blockWithoutCommands);
  const removed = Boolean(actions?.length) || hasCommands(card.blocks) || hasCommands(card.detail?.blocks);
  const note: BotBlock = { type: 'text', text: FORWARDED_CARD_NOTE, tone: 'neutral' };
  return {
    ...rest,
    ...(blocks || removed ? { blocks: [...(blocks ?? []), ...(removed ? [note] : [])] } : {}),
    ...(card.detail ? { detail: { ...card.detail, blocks: card.detail.blocks.map(blockWithoutCommands) } } : {}),
  };
}

const hasCommands = (blocks: readonly BotBlock[] | undefined): boolean => Boolean(blocks?.some((block) => block.type === 'rows' && block.rows.some((row) => row.command)));

function blockWithoutCommands(block: BotBlock): BotBlock {
  if (block.type !== 'rows') return block;
  return { ...block, rows: block.rows.map(({ command: _command, anyone: _anyone, ...row }) => row) };
}
