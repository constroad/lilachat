import { threadLaneOf } from './threadLanes.js';
import { cutAtWord } from './textCut.js';
import { uploadIdsOf, type BotUploadRef } from './botUploads.js';
import { normalizePeruPhone } from './phone.js';
import { TOPIC_KEY } from './noticeTopics.js';
import { validateChecklist } from './checklists.js';
import { cleanSharedLocation, type SharedLocation } from './sharedLocation.js';
import { cleanSharedContact } from './sharedContact.js';
import { BLOCK_LIMITS, commandLineOf, upToWord, validateBotBlocks, validateBotFiles, type BotBlock, type GalleryItem } from './botBlocks.js';
export { validateBotFiles };
import type { BotCommand } from './botCommands.js';
import type { AppCategory } from './botManifest.js';
import { PROSPECT_ID } from './prospects.js';

/**
 * What a bot (Lila, through agentes) sends to `POST /api/bots/messages`
 * (`specs/BOTS-API.spec.md` §b): a text, a card with up to three actions, or
 * a checklist whose tasks name their person by phone, to a channel or to a
 * 1:1 with a member. PURE: the server validates with this and nothing else.
 * The wire is snake_case; what comes out is the server's camelCase.
 */
export type CardTone = 'ok' | 'warn' | 'error' | 'info' | 'neutral';
export type CardActionStyle = 'primary' | 'secondary' | 'danger';
/** `command`: the button runs that line for whoever taps it, instead of reaching the bot as `button.click`. */
/** `open`: a client-side jump instead of a line or a `button.click` (agentes, 20/11: open the service without leaving Lilachat). The client is the card's own channel, never repeated here. */
/** `quote-embed` (José via agentes 20/11): opens a quote's editor framed in Portal, like a report's. */
export type CardOpen = { route: 'service'; serviceId: string } | { route: 'quote-embed'; quoteId: string };
export type CardAction = { id: string; label: string; style: CardActionStyle; value: string; command?: string; open?: CardOpen };
/** The bar on top of a card (Stitch a10): the space's brand, or a tone (a corrected one, warn). */
export type CardAccent = 'brand' | CardTone;
export type BotCard = {
  kicker?: string;
  title: string;
  status?: { label: string; tone: CardTone };
  fields: { label: string; value: string }[];
  /** `style: 'button'`: the solid footer button («Ver consumo ›») instead of a text link. */
  link?: { label: string; url: string; style?: 'button'; /** A file the viewer shows (José 13/11): «Ver PDF» opens in Lilachat. */ mime?: string };
  accent?: CardAccent;
  /** A muted line under the title («Consorcio Lomas»). */
  subtitle?: string;
  /** A tap on the card's body opens it; its buttons and command rows keep their own tap. */
  url?: string;
  /** A muted line left of the button («Registró Wilson Zamora · 9:28»). */
  footer?: string;
  actions?: CardAction[];
  /** The kit (§118.4): what the card draws, its detail for the sheet, and when its data was taken. */
  blocks?: BotBlock[];
  detail?: { title: string; blocks: BotBlock[] };
  updatedAt?: string;
};
export type BotChecklist = { title: string; othersCanMark: boolean; items: { text: string; /** The app's name for this task: it comes back in `checklist.item.toggled`. */ key?: string; assigneePhone?: string; dueAt?: string }[] };
const TASK_KEY_MAX = 60;
/** `topic` (R160): the channel the space's admin picked for that topic of the app. */
/** `client` (pending 21, §157): the channel of that client, created by `PUT /api/bots/clients/:id`. */
/** `whatsapp` (fase 1, agentes 20/11): the channel of a WhatsApp group, created by `PUT /api/bots/whatsapp/:waId`. */
export type BotTarget = { channelId: string } | { topic: string } | { userPhone: string } | { userId: string } | { client: string } | { prospect: string } | { whatsapp: string };
/** What a message to a client is about, so the «Servicios» tab can show it under its service. */
/** `visitId`: a technical visit's card (agentes 14/11), drawn as lv01 and opened by its id. */
export type BotClientRef = { kind: string; serviceId?: string; recordId?: string; visitId?: string };
/** `mentionUserIds` (agentes, 20/11): the bot wants these people tagged in `text`. A name is prepended per valid id by whoever sends the message (the server knows the channel's members); an id no longer in the channel is dropped, never refused. */
/** `asContact` (Dali, §c-prospectos; whatsapp fase 1, agentes 20/11): a prospect has one fixed identity on its channel (`name`/`phone` absent here, read from the channel). A WhatsApp group has many possible senders, so for a `whatsapp` target `name` (and optionally `phone`) rides on EACH post instead. */
export type BotAsContact = { name?: string; phone?: string; sentAt?: string };
/** A WhatsApp vCard, forwarded as its own message (agentes 23/11): the server matches `phone` to a Lilachat user. */
export type BotContact = { name: string; phone: string };
/** An app pins ITS message for some hours (José 17/12); it goes by itself. */
export type BotPin = { hours: number };
export type BotPost = { target: BotTarget; text?: string; card?: BotCard; /** Photos and videos drawn as a person's album (José via agentes 09/11). */ files?: GalleryItem[]; /** Files of `POST /api/bots/files` (José 17/11): each one its own message, a document as a file card; an audio may carry its length and waveform (José 27/11). */ uploads?: BotUploadRef[]; checklist?: BotChecklist; /** A WhatsApp location, forwarded as its own message (agentes 23/11). */ location?: SharedLocation; contact?: BotContact; threadOf?: number; /** Its lane inside that thread (José 23/12, `threadLanes.ts`). */ threadLane?: string; clientRef?: BotClientRef; mentionUserIds?: string[]; asContact?: BotAsContact; /** It stays pinned in the chat that long (José 17/12). */ pin?: BotPin; idempotencyKey: string };
export type BotPostError = { ok: false; error: 'invalid_request'; message: string };

export const BOT_LIMITS = { text: 4000, idempotencyKey: 120, fields: 12, actions: 3, /** lv01: Marcar punto, Entrevista, Foto suelta, Terminar and the croquis (agentes 14/11). */ visitActions: 5, actionValue: 2000, kicker: 60, title: 120, subtitle: 120, footer: 120, status: 24, label: 40, value: 120, linkLabel: 40, actionLabel: 24, actionId: 40, url: 500, mentionUserIds: 10 };
const ACCENTS: readonly CardAccent[] = ['brand', 'ok', 'warn', 'error', 'info', 'neutral'];
const TONES: readonly CardTone[] = ['ok', 'warn', 'error', 'info', 'neutral'];
const STYLES: readonly CardActionStyle[] = ['primary', 'secondary', 'danger'];
const ACTION_ID = /^[a-z0-9_-]+$/;
const SERVICE_ID = /^[a-f0-9]{24}$/i;

/** `open: { route: 'service', service_id }` or `{ route: 'quote-embed', quote_id }` on the wire; anything else is dropped, not refused. */
function cardOpenOf(raw: unknown): CardOpen | undefined {
  const open = record(raw);
  if (open.route === 'service') {
    const serviceId = typeof open.service_id === 'string' ? open.service_id : '';
    return SERVICE_ID.test(serviceId) ? { route: 'service', serviceId } : undefined;
  }
  if (open.route === 'quote-embed') {
    const quoteId = typeof open.quote_id === 'string' ? open.quote_id : '';
    return SERVICE_ID.test(quoteId) ? { route: 'quote-embed', quoteId } : undefined;
  }
  return undefined;
}

const line = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});
const refuse = (message: string): BotPostError => ({ ok: false, error: 'invalid_request', message });

function validateActions(raw: unknown, max: number): { ok: true; actions: CardAction[] } | { ok: false; message: string } {
  const list = Array.isArray(raw) ? raw : [];
  if (list.length > max) return { ok: false, message: `La tarjeta lleva hasta ${max} acciones.` };
  const actions: CardAction[] = [];
  for (const item of list) {
    const action = record(item);
    const id = typeof action.id === 'string' ? action.id : '';
    if (!ACTION_ID.test(id) || id.length > BOT_LIMITS.actionId) return { ok: false, message: 'El id de una acción va con a-z, 0-9, guion o guion bajo, hasta 40.' };
    if (actions.some((other) => other.id === id)) return { ok: false, message: `La acción «${id}» está repetida.` };
    const label = line(action.label, BOT_LIMITS.actionLabel);
    if (!label) return { ok: false, message: 'Cada acción necesita una etiqueta.' };
    const value = typeof action.value === 'string' ? action.value : '';
    if (value.length > BOT_LIMITS.actionValue) return { ok: false, message: `El valor de una acción lleva hasta ${BOT_LIMITS.actionValue} caracteres.` };
    const style = STYLES.includes(action.style as CardActionStyle) ? (action.style as CardActionStyle) : 'secondary';
    const command = commandLineOf(action.command);
    const open = cardOpenOf(action.open);
    actions.push({ id, label, style, value, ...(command ? { command } : {}), ...(open ? { open } : {}) });
  }
  return { ok: true, actions };
}

type CardDesign = Pick<BotCard, 'accent' | 'subtitle' | 'url' | 'footer'>;

/** What Stitch a10 added to a card: bar, subtitle, the card as a link and its footer. */
function cardDesignOf(card: Record<string, unknown>): { ok: true; design: CardDesign } | { ok: false; message: string } {
  const url = line(card.url, BOT_LIMITS.url);
  if (url && !url.startsWith('https://')) return { ok: false, message: 'El enlace de la tarjeta debe empezar con https://.' };
  const subtitle = upToWord(card.subtitle, BOT_LIMITS.subtitle);
  const footer = upToWord(card.footer, BOT_LIMITS.footer);
  const accent = ACCENTS.find((one) => one === card.accent);
  return { ok: true, design: { ...(accent ? { accent } : {}), ...(subtitle ? { subtitle } : {}), ...(url ? { url } : {}), ...(footer ? { footer } : {}) } };
}

/** The mimes a card link may say, the ones the viewer shows; anything else stays a page. */
const VIEWABLE_LINK_MIME = /^(application\/pdf|image\/[a-z0-9.+-]+|video\/[a-z0-9.+-]+)$/;
const linkMimeOf = (mime: unknown): { mime?: string } => (typeof mime === 'string' && VIEWABLE_LINK_MIME.test(mime) ? { mime } : {});

export function validateBotCard(raw: unknown): { ok: true; card: BotCard } | { ok: false; message: string } {
  const card = record(raw);
  const title = line(card.title, BOT_LIMITS.title);
  if (!title) return { ok: false, message: 'La tarjeta necesita un título.' };
  const rawFields = Array.isArray(card.fields) ? card.fields : [];
  if (rawFields.length > BOT_LIMITS.fields) return { ok: false, message: `La tarjeta lleva hasta ${BOT_LIMITS.fields} campos.` };
  const fields = rawFields.map((field) => ({ label: line(record(field).label, BOT_LIMITS.label), value: line(record(field).value, BOT_LIMITS.value) })).filter((field) => field.label && field.value);
  const status = record(card.status);
  const statusLabel = line(status.label, BOT_LIMITS.status);
  if (statusLabel && status.tone !== undefined && !TONES.includes(status.tone as CardTone)) return { ok: false, message: `El tono del estado es uno de: ${TONES.join(', ')}.` };
  const link = record(card.link);
  const url = line(link.url, BOT_LIMITS.url);
  if (url && !url.startsWith('https://')) return { ok: false, message: 'El enlace de la tarjeta debe empezar con https://.' };
  const actions = validateActions(card.actions, BOT_LIMITS.actions);
  if (!actions.ok) return actions;
  const design = cardDesignOf(card);
  if (!design.ok) return design;
  const kicker = line(card.kicker, BOT_LIMITS.kicker);
  const blocks = validateBotBlocks(card.blocks, BLOCK_LIMITS.cardBlocks);
  if (!blocks.ok) return blocks;
  const rawDetail = record(card.detail);
  const detailBlocks = validateBotBlocks(rawDetail.blocks, BLOCK_LIMITS.detailBlocks);
  if (!detailBlocks.ok) return detailBlocks;
  const updatedAt = typeof card.updated_at === 'string' && !Number.isNaN(Date.parse(card.updated_at)) ? new Date(card.updated_at).toISOString() : undefined;
  const kept: BotCard = {
    ...(kicker ? { kicker } : {}),
    title,
    ...(statusLabel ? { status: { label: statusLabel, tone: (status.tone as CardTone | undefined) ?? 'neutral' } } : {}),
    fields,
    ...design.design,
    ...(url ? { link: { label: cutAtWord(line(link.label, BOT_LIMITS.text), BOT_LIMITS.linkLabel) || 'Abrir', url, ...(link.style === 'button' ? { style: 'button' as const } : {}), ...linkMimeOf(link.mime) } } : {}),
    ...(actions.actions.length ? { actions: actions.actions } : {}),
    ...(blocks.blocks.length ? { blocks: blocks.blocks } : {}),
    ...(detailBlocks.blocks.length ? { detail: { title: line(rawDetail.title, BOT_LIMITS.title) || title, blocks: detailBlocks.blocks } } : {}),
    ...(updatedAt ? { updatedAt } : {}),
  };
  // A card is a glance, not a report: a heavy one goes as a link (§118.2).
  if (JSON.stringify(kept).length > BLOCK_LIMITS.cardBytes) return { ok: false, message: `La tarjeta pesa más de ${BLOCK_LIMITS.cardBytes / 1000} KB: manda el reporte como enlace.` };
  return { ok: true, card: kept };
}

/** One task as the wire sends it; a phone that is not from Peru refuses the whole checklist. */
function botChecklistItem(raw: unknown): BotChecklist['items'][number] | BotPostError {
  const item = record(raw);
  const phone = typeof item.assignee_phone === 'string' && item.assignee_phone.trim() ? item.assignee_phone : undefined;
  const assigneePhone = phone ? normalizePeruPhone(phone) : undefined;
  if (phone && !assigneePhone) return refuse(`El responsable «${phone}» no es un celular de Perú.`);
  const due = typeof item.due_at === 'string' && !Number.isNaN(Date.parse(item.due_at)) ? new Date(item.due_at).toISOString() : undefined;
  const key = typeof item.key === 'string' && item.key.trim() ? item.key.trim().slice(0, TASK_KEY_MAX) : undefined;
  return { text: String(item.text ?? ''), ...(key ? { key } : {}), ...(assigneePhone ? { assigneePhone } : {}), ...(due ? { dueAt: due } : {}) };
}

export function validateBotChecklist(raw: unknown): { ok: true; checklist: BotChecklist } | BotPostError {
  const checklist = record(raw);
  const items: BotChecklist['items'] = [];
  for (const rawItem of Array.isArray(checklist.items) ? checklist.items : []) {
    const item = botChecklistItem(rawItem);
    if ('ok' in item) return item;
    items.push(item);
  }
  const valid = validateChecklist({ title: String(checklist.title ?? ''), items: items.map((item) => item.text) });
  if (!valid.ok) return refuse(valid.message);
  // The texts as the checklist keeps them (trimmed, empty ones out), with their person and date.
  const kept = items.filter((item) => item.text.trim()).map((item, index) => ({ ...item, text: valid.items[index]! }));
  return { ok: true, checklist: { title: valid.title, othersCanMark: checklist.others_can_mark === true, items: kept } };
}

export const CLIENT_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** A WhatsApp jid: `…@g.us` (group), `…@s.whatsapp.net` or `…@lid` (1:1 — not used yet, fase 1 is groups only). */
export const WHATSAPP_ID = /^[A-Za-z0-9._:-]{1,100}@(g\.us|s\.whatsapp\.net|lid)$/;
const CLIENT_KIND = /^[a-z_]{1,32}\.[a-z_]{1,32}$/;
const VISIT_REF = /^[a-f0-9]{24}$/i;

/** `kind` + `refs` of a post, or of a bot's edit (agentes 14/11: an old visit card gains its refs on PATCH). */
export function clientRefOf(body: Record<string, unknown>): BotClientRef | null {
  if (typeof body.kind !== 'string' || !CLIENT_KIND.test(body.kind)) return null;
  const refs = record(body.refs);
  const serviceId = typeof refs.service_id === 'string' && CLIENT_ID.test(refs.service_id) ? refs.service_id : undefined;
  const recordId = typeof refs.record_id === 'string' && CLIENT_ID.test(refs.record_id) ? refs.record_id : undefined;
  const visitId = typeof refs.visit_id === 'string' && VISIT_REF.test(refs.visit_id) ? refs.visit_id : undefined;
  return { kind: body.kind, ...(serviceId ? { serviceId } : {}), ...(recordId ? { recordId } : {}), ...(visitId ? { visitId } : {}) };
}

const PIN_HOURS = { min: 1, max: 72 };

/** `pin` of a post or an edit: `{ hours }` from 1 to 72 pins, `null` unpins, absent says nothing. */
export function botPinOf(raw: unknown): { ok: true; pin?: BotPin | null } | BotPostError {
  if (raw === undefined) return { ok: true };
  if (raw === null) return { ok: true, pin: null };
  const { hours } = record(raw);
  if (typeof hours !== 'number' || !(hours >= PIN_HOURS.min && hours <= PIN_HOURS.max)) return refuse(`pin va como { "hours": ${PIN_HOURS.min} a ${PIN_HOURS.max} } o null.`);
  return { ok: true, pin: { hours } };
}

/** The `pin` of a post: only a group or a channel shows an app's pin, never a 1:1. `null` has nothing to unpin yet. */
function postPinOf(raw: unknown, target: BotTarget): { ok: true; pin?: BotPin } | BotPostError {
  const asked = botPinOf(raw);
  if (!asked.ok) return asked;
  if (!asked.pin) return { ok: true };
  if ('userPhone' in target || 'userId' in target) return refuse('pin solo vale en un canal o grupo, no en un 1:1.');
  return { ok: true, pin: asked.pin };
}

const WHATSAPP_NAME_MAX = 120;
const isoDateOk = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value));

/** `as_contact` for a prospect (§c-prospectos): its identity is fixed on the channel, only `sent_at` rides here. */
function prospectAsContactOf(body: Record<string, unknown>): { ok: true; asContact?: BotAsContact } | BotPostError {
  if (body.as_contact !== true) return refuse('as_contact va como true para un prospecto.');
  if (body.sent_at === undefined) return { ok: true, asContact: {} };
  if (!isoDateOk(body.sent_at)) return refuse('sent_at va como fecha ISO.');
  return { ok: true, asContact: { sentAt: body.sent_at } };
}

/** `as_contact` for a WhatsApp group (fase 1): no fixed identity on the channel — many senders, so each POST carries its own. */
function whatsappAsContactOf(body: Record<string, unknown>): { ok: true; asContact?: BotAsContact } | BotPostError {
  const contact = record(body.as_contact);
  const name = line(contact.name, WHATSAPP_NAME_MAX);
  if (!name) return refuse('as_contact de whatsapp lleva { name }, obligatorio.');
  const phone = typeof contact.phone === 'string' && contact.phone.trim() ? contact.phone.trim() : undefined;
  if (contact.sent_at !== undefined && !isoDateOk(contact.sent_at)) return refuse('sent_at va como fecha ISO.');
  return { ok: true, asContact: { name, ...(phone ? { phone } : {}), ...(isoDateOk(contact.sent_at) ? { sentAt: contact.sent_at } : {}) } };
}

/** `as_contact`: the prospect's own words, carried by the bot (Dali, §c-prospectos), or who wrote a WhatsApp message (fase 1). */
function asContactOf(body: Record<string, unknown>, target: BotTarget): { ok: true; asContact?: BotAsContact } | BotPostError {
  if (body.as_contact === undefined) return { ok: true };
  if (!('prospect' in target) && !('whatsapp' in target)) return refuse('as_contact solo vale con destino prospect o whatsapp.');
  if (body.card !== undefined || body.checklist !== undefined) return refuse('Un mensaje del contacto lleva text o files, nunca card ni checklist.');
  return 'prospect' in target ? prospectAsContactOf(body) : whatsappAsContactOf(body);
}

function validateTarget(body: Record<string, unknown>): { ok: true; target: BotTarget } | BotPostError {
  const channelId = typeof body.channel_id === 'string' && body.channel_id ? body.channel_id : undefined;
  const topic = body.topic === undefined ? undefined : String(body.topic);
  const user = body.user === undefined ? undefined : record(body.user);
  const client = body.client === undefined ? undefined : String(body.client);
  const prospect = body.prospect === undefined ? undefined : String(body.prospect);
  const whatsapp = body.whatsapp === undefined ? undefined : String(body.whatsapp);
  if ([channelId, topic, user, client, prospect, whatsapp].filter((one) => one !== undefined).length !== 1) return refuse('Indica un destino: channel_id, topic, user, client, prospect o whatsapp, uno solo.');
  if (channelId) return { ok: true, target: { channelId } };
  if (whatsapp !== undefined) return WHATSAPP_ID.test(whatsapp) ? { ok: true, target: { whatsapp } } : refuse('whatsapp es el jid del chat o grupo de WhatsApp.');
  if (prospect !== undefined) return PROSPECT_ID.test(prospect) ? { ok: true, target: { prospect } } : refuse('prospect es el id del prospecto (letras, números, :, _ o -, hasta 120).');
  if (client !== undefined) return CLIENT_ID.test(client) ? { ok: true, target: { client } } : refuse('client es el id del cliente (letras, números, _ o -, hasta 64).');
  if (topic !== undefined) return TOPIC_KEY.test(topic) ? { ok: true, target: { topic } } : refuse('topic va en minúsculas (a-z, 0-9, _ o -), como en el manifiesto.');
  if (typeof user!.id === 'string' && user!.id) return { ok: true, target: { userId: user!.id } };
  const phone = normalizePeruPhone(user!.phone);
  return phone ? { ok: true, target: { userPhone: phone } } : refuse('user lleva { id } o { phone } con un celular de Perú.');
}

/** A visit card carries the five buttons of lv01 (agentes 14/11): POST with `refs.visit_id`, or the PATCH of one. */
export function validateVisitCard(raw: unknown): ReturnType<typeof validateBotCard> {
  const card = record(raw);
  const actions = validateActions(card.actions, BOT_LIMITS.visitActions);
  if (!actions.ok) return actions;
  const kept = validateBotCard({ ...card, actions: [] });
  return kept.ok && actions.actions.length ? { ok: true, card: { ...kept.card, actions: actions.actions } } : kept;
}

const validatePostCard = (body: Record<string, unknown>): ReturnType<typeof validateBotCard> => (body.kind !== undefined && clientRefOf(body)?.visitId ? validateVisitCard(body.card) : validateBotCard(body.card));

export function validateBotPost(raw: unknown): { ok: true; post: BotPost } | BotPostError {
  const body = record(raw);
  const target = validateTarget(body);
  if (!target.ok) return target;
  const idempotencyKey = typeof body.idempotency_key === 'string' ? body.idempotency_key.trim() : '';
  if (!idempotencyKey || idempotencyKey.length > BOT_LIMITS.idempotencyKey) return refuse(`idempotency_key es obligatorio, hasta ${BOT_LIMITS.idempotencyKey}.`);
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (text.length > BOT_LIMITS.text) return refuse(`El texto es demasiado largo (máximo ${BOT_LIMITS.text}).`);
  const contact = asContactOf(body, target.target);
  if (!contact.ok) return contact;
  const pin = postPinOf(body.pin, target.target);
  if (!pin.ok) return pin;
  const post: BotPost = { target: target.target, ...(text ? { text } : {}), idempotencyKey, ...(contact.asContact ? { asContact: contact.asContact } : {}), ...(pin.pin ? { pin: pin.pin } : {}) };
  if (body.card !== undefined) {
    const card = validatePostCard(body);
    if (!card.ok) return refuse(card.message);
    post.card = card.card;
  }
  const uploads = uploadIdsOf(body.files);
  if (uploads && !uploads.ok) return refuse(uploads.message);
  if (uploads) post.uploads = uploads.refs;
  else if (body.files !== undefined) {
    const files = validateBotFiles(body.files);
    if (!files.ok) return refuse(files.message);
    post.files = files.files;
  }
  if (body.checklist !== undefined) {
    const checklist = validateBotChecklist(body.checklist);
    if (!checklist.ok) return checklist;
    post.checklist = checklist.checklist;
  }
  if (body.location !== undefined) {
    const raw = record(body.location);
    const cleaned = cleanSharedLocation({ lat: raw.lat, lng: raw.lng, name: raw.name, address: raw.address });
    if (!cleaned.ok) return refuse(cleaned.message);
    post.location = cleaned.location;
  }
  if (body.contact !== undefined) {
    const raw = record(body.contact);
    const cleaned = cleanSharedContact({ name: raw.name, phone: raw.phone });
    if (!cleaned.ok) return refuse(cleaned.message);
    post.contact = { name: cleaned.name, phone: cleaned.phone };
  }
  if (Number.isInteger(body.thread_of) && Number(body.thread_of) > 0) post.threadOf = Number(body.thread_of);
  if (body.thread_lane !== undefined) {
    const lane = threadLaneOf(body.thread_lane);
    if (!lane || !post.threadOf) return refuse('thread_lane va con thread_of y es una palabra corta en minúsculas («planta», «obra»).');
    post.threadLane = lane;
  }
  const mentionUserIds = (Array.isArray(body.mention_user_ids) ? body.mention_user_ids : [])
    .filter((one): one is string => typeof one === 'string' && one.length > 0 && one.length <= 64)
    .slice(0, BOT_LIMITS.mentionUserIds);
  if (mentionUserIds.length) post.mentionUserIds = mentionUserIds;
  if (body.kind !== undefined) {
    const clientRef = clientRefOf(body);
    if (!clientRef) return refuse('kind va como «order.created» (minúsculas, con un punto) y refs como { service_id?, record_id? }.');
    post.clientRef = clientRef;
  }
  if (!post.text && !post.card && !post.files && !post.uploads && !post.checklist && !post.location && !post.contact) return refuse('Manda un texto, una tarjeta, archivos, una ubicación, un contacto o un checklist.');
  return { ok: true, post };
}

/** What a bot's message draws: its card, its album, or both, the card first (José 25/12: a field observation and its photos). */
export type BotMessageParts<Card, File> = { card?: Card; files?: readonly File[] };

/** The card and album a bot's message draws, or null when it has neither (or it was deleted) and reads as text. */
export function botMessageParts<Card, File>(message: { card?: Card | null; files?: readonly File[] | null; deletedAt?: unknown }): BotMessageParts<Card, File> | null {
  if (message.deletedAt) return null;
  const files = message.files?.length ? message.files : undefined;
  if (!message.card && !files) return null;
  return { ...(message.card ? { card: message.card } : {}), ...(files ? { files } : {}) };
}

/** What the chat list and the notice say of a message of files: «2 fotos y 1 video». */
export function botFilesSummary(files: readonly Pick<GalleryItem, 'mime'>[]): string {
  const videos = files.filter((one) => one.mime.startsWith('video/')).length;
  const photos = files.length - videos;
  const parts = [photos ? `${photos} ${photos === 1 ? 'foto' : 'fotos'}` : '', videos ? `${videos} ${videos === 1 ? 'video' : 'videos'}` : ''].filter(Boolean);
  return parts.join(' y ');
}

/** What the chat list, the notification and the search read of a card. */
/** From four buttons on, two by two (Stitch lv01: the visit's card). */
const GRID_ACTIONS = 4;
/**
 * How a card lays out its buttons (Stitch gst-01): one primary with secondaries stacks, the primary
 * across the card and the others as text under it («Completar gasto» / «Descartar»). Choices of the
 * same weight, or a danger one, stay side by side.
 */
export function cardActionLayout(actions: readonly Pick<CardAction, 'style'>[]): 'stacked' | 'row' | 'grid' {
  if (actions.length >= GRID_ACTIONS) return 'grid';
  const primaries = actions.filter((action) => action.style === 'primary').length;
  const secondaries = actions.filter((action) => action.style === 'secondary').length;
  return primaries === 1 && secondaries > 0 && primaries + secondaries === actions.length ? 'stacked' : 'row';
}

/**
 * What a form shows above its fields about the card it was opened from (design gst-02: the voucher's
 * figure, the shop, what was read). Only what a person needs to remember while correcting.
 */
export type CardContext = { kicker?: string; /** «S/ 500.00», when the title starts with an amount. */ figure?: string; title: string; status?: { label: string; tone: CardTone }; fields: { label: string; value: string }[] };

/** «S/ 500.00 · Ferretería El Constructor»: a money amount, then what it was for. */
const FIGURE_TITLE = /^((?:S\/|US\$|\$|USD|PEN)\s?\d[\d.,]*)\s+·\s+(.+)$/;
const CONTEXT_FIELDS = 4;

export function cardContextOf(card: Pick<BotCard, 'kicker' | 'title' | 'status' | 'fields'>): CardContext | null {
  const full = card.title.trim();
  if (!full) return null;
  const match = FIGURE_TITLE.exec(full);
  return {
    ...(card.kicker ? { kicker: card.kicker } : {}),
    ...(match ? { figure: match[1]! } : {}),
    title: match ? match[2]! : full,
    ...(card.status ? { status: card.status } : {}),
    fields: card.fields.slice(0, CONTEXT_FIELDS),
  };
}

export const botCardSummary = (card: Pick<BotCard, 'title' | 'status'>): string => [card.title, card.status?.label].filter(Boolean).join(' · ');

/**
 * A channel of the space and whether the app is in it (pending 99, design c-05):
 * the switch takes it out or puts it back through the chat's members routes,
 * so `canChange` says what those routes would allow me.
 */
export type AppChannel = { id: string; name: string; description?: string; private: boolean; inChannel: boolean; canChange: boolean };

/** An app an admin can install from Integraciones (`GET /api/workspaces/:id/available-apps`), its address already pointing at the space. */
export type AvailableApp = { id: string; name: string; avatarUrl?: string; installUrl: string; installed: boolean };
/**
 * An app in a space's directory (design e-24, like Slack's): what it is, and,
 * when installed, who installed it, where it is active and its bot. The install
 * address goes only to admins and only while it is not installed.
 */
export type DirectoryApp = {
  appId: string;
  /** Public: agentes' return address after installing names the app by it. */
  clientId: string;
  name: string;
  avatarUrl?: string;
  description?: string;
  features: string[];
  developer?: string;
  category?: AppCategory;
  commands: BotCommand[];
  installUrl?: string;
  /** What it asks to see beyond the basics, in words (pending 95): «Ver el correo de quien la usa…». */
  asks?: string[];
  installation?: { installationId: string; botUserId: string; installedBy: string | null; installedAt: string; channels: number; directs: number; /** Asked by a newer manifest and not accepted yet: the detail offers «Reinstalar». */ newPermissions?: string[] };
};
export type SpaceAppDirectory = { apps: DirectoryApp[]; canInstall: boolean };

/** An app installed in a space, as Integraciones lists it (`GET /api/workspaces/:id/apps`). */
export type SpaceApp = { id: string; /** The app itself (the directory's `appId`), to open its detail. */ appId: string; name: string; avatarUrl?: string; installedBy: string | null; installedAt: string; lastDelivery?: { at: string; ok: boolean; error?: string } };

/** «Instalada por José · 21 oct.»: who installed it and when. */
export function appInstalledLine(app: Pick<SpaceApp, 'installedBy' | 'installedAt'>): string {
  const day = new Date(app.installedAt).toLocaleDateString('es-PE', { day: 'numeric', month: 'short', timeZone: 'America/Lima' });
  return app.installedBy ? `Instalada por ${app.installedBy} · ${day}` : `Instalada el ${day}`;
}

/** If the last event did not reach the app, say it: an app that stopped hearing is the first thing to check. */
export function appDeliveryWarning(app: Pick<SpaceApp, 'lastDelivery'>): string | null {
  if (!app.lastDelivery || app.lastDelivery.ok) return null;
  return `El último aviso a la app falló${app.lastDelivery.error ? ` (${app.lastDelivery.error})` : ''}. Se reintenta solo.`;
}
