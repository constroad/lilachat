import { Types } from 'mongoose';
import { CATEGORY_ACTION_DENIED, categoriesAllowedIn, categoryActionAllowed, cleanLinkUrl, linkPlatformOf, MAX_LINK_CATEGORIES, primerEnlace, type LinkCard, type LinkCategory } from '@lilachat/shared';
import { ChatModel, MessageModel, type Chat, type Message } from './chatModels.js';
import { buildLinkClassifier, type LinkClassifier } from './linkClassifier.js';
import { readLinkCard } from './linkReader.js';
import { emitToMembers } from './reparto.js';

/**
 * Links saved in a chat, sorted by category (José, 18/11; since 30/11 any
 * notes chat, 1:1 or channel: `chatCategories.ts` in shared). When the
 * chat's switch is on, every message with a link gets a card (`linkReader`)
 * and Lila's category (`linkClassifier`), whatever door it came through: the
 * phone's «Compartir», a paste or a forward — José shares from the network,
 * picks the chat and sends, and it sorts itself. Runs after the message is
 * delivered, in a small queue: the chat never waits for the network or the model.
 */
type Deps = {
  readCard: (url: string) => Promise<LinkCard>;
  classifier: LinkClassifier;
  emit: (members: readonly string[], event: string, frame: object) => void;
};

let deps: Deps = { readCard: (url) => readLinkCard(url), classifier: buildLinkClassifier(), emit: emitToMembers };

export function configureLinkSorting(overrides: Partial<Deps>): void {
  deps = { ...deps, ...overrides };
}

const MAX_PARALLEL = 2;
/** A chat that receives a flood of links (a mass forward) stops costing calls for the day. */
const MAX_CLASSIFICATIONS_PER_DAY = 300;
const BACKFILL_LIMIT = 1000;

const waiting: (() => Promise<void>)[] = [];
let running = 0;
let idle: (() => void)[] = [];

function pump(): void {
  while (running < MAX_PARALLEL && waiting.length > 0) {
    const job = waiting.shift()!;
    running += 1;
    void job()
      .catch((error) => console.error('[links] job failed:', (error as Error)?.message ?? error))
      .finally(() => {
        running -= 1;
        pump();
      });
  }
  if (running === 0 && waiting.length === 0) {
    for (const resolve of idle) resolve();
    idle = [];
  }
}

function enqueue(job: () => Promise<void>): void {
  waiting.push(job);
  pump();
}

/** For tests and the backfill CLI: resolves once the queue is empty. */
export function drainLinkSorting(): Promise<void> {
  if (running === 0 && waiting.length === 0) return Promise.resolve();
  return new Promise((resolve) => idle.push(resolve));
}

/** Called for every new message (`avisarMensajeNuevo`): cheap when it has no link. */
export function queueLinkSorting(message: Pick<Message, 'chatId' | 'seq' | 'body' | 'envelope'>): void {
  if (message.envelope || !primerEnlace(message.body)) return;
  enqueue(() => sortLinkMessage(String(message.chatId), message.seq));
}

type SortingChat = Pick<Chat, '_id' | 'members' | 'linkSorting'>;

const categoriesOf = (chat: SortingChat): LinkCategory[] => (chat.linkSorting?.categories ?? []).map((category) => ({ id: String(category._id), name: category.name }));
const membersOf = (chat: SortingChat) => chat.members.map((member) => String(member.userId));

async function sortingChat(chatId: string): Promise<SortingChat | null> {
  const chat = await ChatModel.findOne({ _id: chatId, 'linkSorting.enabled': true }).select('kind channel encrypted linkSorting members.userId').lean<SortingChat & Pick<Chat, 'kind' | 'channel' | 'encrypted'> | null>();
  return chat && categoriesAllowedIn(chat) ? chat : null;
}

const classifiedToday = new Map<string, { day: string; count: number }>();

function underDailyCap(chatId: string): boolean {
  const day = new Date().toISOString().slice(0, 10);
  const today = classifiedToday.get(chatId);
  const count = today?.day === day ? today.count : 0;
  classifiedToday.set(chatId, { day, count: count + 1 });
  return count < MAX_CLASSIFICATIONS_PER_DAY;
}

/** A category Lila proposed, unless the chat already has the maximum. Returns its id. */
async function addLilaCategory(chatId: string, name: string): Promise<string | null> {
  const updated = await ChatModel.findOneAndUpdate(
    { _id: chatId, [`linkSorting.categories.${MAX_LINK_CATEGORIES - 1}`]: { $exists: false } },
    { $push: { 'linkSorting.categories': { name, by: 'lila' } } },
    { returnDocument: 'after', projection: { 'linkSorting.categories': 1 } }
  ).lean<SortingChat | null>();
  const created = updated?.linkSorting?.categories.at(-1);
  return created ? String(created._id) : null;
}

type Placement = Pick<LinkCard, 'categoryId' | 'categoryBy'>;

/** A person's choice stays; otherwise Lila picks, or proposes a new one when none fits. */
async function placeLink(chat: SortingChat, card: LinkCard, previous: LinkCard | undefined): Promise<Placement> {
  if (previous?.categoryBy === 'user') return { categoryId: previous.categoryId ?? null, categoryBy: 'user' };
  if (card.status !== 'ready' || !underDailyCap(String(chat._id))) return { categoryId: null };
  const answer = await deps.classifier.classify(card, categoriesOf(chat), membersOf(chat));
  if (!answer.ok) return { categoryId: null };
  if (answer.categoryId) return { categoryId: answer.categoryId, categoryBy: 'lila' };
  const created = answer.newCategory ? await addLilaCategory(String(chat._id), answer.newCategory) : null;
  return created ? { categoryId: created, categoryBy: 'lila' } : { categoryId: null };
}

async function storeLink(chat: SortingChat, seq: number, link: LinkCard): Promise<void> {
  await MessageModel.updateOne({ chatId: chat._id, seq }, { $set: { link } });
  deps.emit(membersOf(chat), 'msg.link', { chatId: String(chat._id), seq, link });
}

/** Read the card and place it: a new message, or `force` for «Reintentar» on an unreadable one. */
export async function sortLinkMessage(chatId: string, seq: number, options: { force?: boolean } = {}): Promise<void> {
  const chat = await sortingChat(chatId);
  if (!chat) return;
  const message = await MessageModel.findOne({ chatId, seq, deletedAt: { $exists: false } }).select('body link').lean<Pick<Message, 'body' | 'link'> | null>();
  const url = primerEnlace(message?.body);
  // A retried send is announced twice: the first pass already stored its card. A `pending` one is still unread.
  if (!message || !url || (message.link && message.link.status !== 'pending' && !options.force)) return;
  const card = await deps.readCard(url);
  const fresh = (await sortingChat(chatId)) ?? chat;
  await storeLink(fresh, seq, { ...card, ...(await placeLink(fresh, card, message.link)) });
}

/** A message whose text has a link: plain text, a bare link drawn as a preview, a forward or a share. */
const LINK_IN_BODY = /https?:\/\/|www\./;

type LinkMessage = Pick<Message, 'seq' | 'body' | 'link'>;
/** `all` re-sorts every link (switching it on); `pending` only those still unread (a backfill a restart cut). */
type BackfillScope = 'all' | 'pending';

/** The chat's newest link messages, as many as the view lists. */
function linkMessagesOf(chatId: string): Promise<LinkMessage[]> {
  return MessageModel.find({ chatId, deletedAt: { $exists: false }, body: LINK_IN_BODY })
    .sort({ seq: -1 })
    .limit(BACKFILL_LIMIT)
    .select('seq body link')
    .lean<LinkMessage[]>()
    .exec();
}

/** «Lila lo está leyendo…», «Sin categoría»: what the view shows before the network answers. */
function pendingCardOf(url: string): LinkCard {
  const clean = cleanLinkUrl(url);
  return { url: clean, ...linkPlatformOf(clean), status: 'pending', categoryId: null };
}

/**
 * Every link of the chat without a card gets a pending one, at once and without
 * the network (José 30/11: the view stayed empty until the backfill had read
 * them all). The person can already move them. Returns how many it stored.
 */
async function storePendingCards(chatId: string): Promise<number> {
  const id = new Types.ObjectId(chatId);
  const writes = (await linkMessagesOf(chatId)).flatMap((message) => {
    const url = message.link ? null : primerEnlace(message.body);
    return url ? [{ updateOne: { filter: { chatId: id, seq: message.seq, link: { $exists: false } }, update: { $set: { link: pendingCardOf(url) } } } }] : [];
  });
  if (writes.length > 0) await MessageModel.bulkWrite(writes, { ordered: false });
  return writes.length;
}

/** The card as stored now: a person may have moved it while Lila was reading. */
async function currentLinkOf(chatId: string, seq: number): Promise<LinkCard | undefined> {
  return (await MessageModel.findOne({ chatId, seq }).select('link').lean<Pick<Message, 'link'> | null>())?.link;
}

/** The read card, in the category it already has (none, or a person's choice). */
async function storeRead(chat: SortingChat, seq: number, card: LinkCard): Promise<void> {
  const current = await currentLinkOf(String(chat._id), seq);
  await storeLink(chat, seq, { ...card, categoryId: current?.categoryId ?? null, ...(current?.categoryBy ? { categoryBy: current.categoryBy } : {}) });
}

async function storePlaced(chat: SortingChat, seq: number, card: LinkCard): Promise<void> {
  await storeLink(chat, seq, { ...card, ...(await placeLink(chat, card, await currentLinkOf(String(chat._id), seq))) });
}

type ReadLink = { seq: number; card: LinkCard };

/**
 * Reads each card and stores it as soon as it is read, newest first. With
 * categories already there it places each one right away; without them it
 * only stores the cards, which Lila needs all together to propose categories.
 */
async function readAndStore(chatId: string, scope: BackfillScope, placeNow: boolean): Promise<ReadLink[] | null> {
  const messages = (await linkMessagesOf(chatId)).filter((message) => scope === 'all' || !message.link || message.link.status === 'pending');
  const read: ReadLink[] = [];
  for (const message of messages) {
    const url = primerEnlace(message.body);
    if (!url) continue;
    const card = await deps.readCard(url);
    const chat = await sortingChat(chatId);
    if (!chat) return null;
    await (placeNow ? storePlaced(chat, message.seq, card) : storeRead(chat, message.seq, card));
    read.push({ seq: message.seq, card });
  }
  return read;
}

/**
 * Switching it on sorts what the chat already has (up to `BACKFILL_LIMIT`).
 * Every link is listed from the first second (`storePendingCards`); a link
 * that cannot be classified (no Lila installation, the model fails) stays
 * «Sin categoría», never hidden. One job, so the backfill does not flood the model.
 */
async function backfill(chatId: string, scope: BackfillScope): Promise<void> {
  const start = await sortingChat(chatId);
  if (!start) return;
  const placeNow = categoriesOf(start).length > 0;
  const read = await readAndStore(chatId, scope, placeNow);
  if (!read || placeNow) return;
  let chat = await sortingChat(chatId);
  if (chat && categoriesOf(chat).length === 0) chat = await proposeCategories(chat, read.map((one) => one.card));
  for (const one of read) {
    chat = await sortingChat(chatId);
    if (!chat) return;
    await storePlaced(chat, one.seq, one.card);
  }
}

/** Chats with a backfill waiting or running: opening the view twice does not read everything twice. */
const backfilling = new Set<string>();

function queueBackfill(chatId: string, scope: BackfillScope): void {
  if (backfilling.has(chatId)) return;
  backfilling.add(chatId);
  enqueue(() => backfill(chatId, scope).finally(() => backfilling.delete(chatId)));
}

/** Chats already swept by this process: the sweep scans the chat's messages, so it runs once per chat after a start. */
const swept = new Set<string>();

/**
 * Opening the view of a chat with the switch on: a link still without its card
 * (a backfill a restart cut — the queue lives in memory — or a message the
 * queue had not reached) is listed now, and the reading resumes. Once per chat
 * per process: after that, new links come through `queueLinkSorting`. The
 * caller already checked the member.
 */
export async function resumeLinkSorting(chatId: string): Promise<void> {
  if (swept.has(chatId) || !(await sortingChat(chatId))) return;
  swept.add(chatId);
  await storePendingCards(chatId);
  if (await MessageModel.exists({ chatId, 'link.status': 'pending', deletedAt: { $exists: false } })) queueBackfill(chatId, 'pending');
}

async function proposeCategories(chat: SortingChat, cards: LinkCard[]): Promise<SortingChat | null> {
  const ready = cards.filter((card) => card.status === 'ready');
  if (ready.length === 0) return chat;
  const answer = await deps.classifier.propose(ready, membersOf(chat));
  if (!answer.ok || answer.names.length === 0) return chat;
  const categories = answer.names.slice(0, MAX_LINK_CATEGORIES).map((name) => ({ name, by: 'lila' as const }));
  await ChatModel.updateOne({ _id: chat._id }, { $set: { 'linkSorting.categories': categories } });
  return sortingChat(String(chat._id));
}

const cleanSeed = (seed: readonly string[] | undefined) =>
  [...new Set((seed ?? []).map((name) => String(name).replace(/\s+/g, ' ').trim()).filter((name) => name && name.length <= 40))].slice(0, MAX_LINK_CATEGORIES);

export type SwitchResult = { ok: true; members: string[] } | { ok: false; status: 403 | 404 | 409; message: string };

/** The chat's switch (José's decision, 18/11: off by default, per chat; 30/11: in a channel, its admins). `seed`: the first categories. */
export async function setLinkSorting(params: { chatId: string; userId: Types.ObjectId; enabled: boolean; seed?: readonly string[] }): Promise<SwitchResult> {
  const chat = await ChatModel.findOne({ _id: params.chatId, 'members.userId': params.userId }).select('kind channel encrypted linkSorting members.userId members.role').lean<Chat | null>();
  if (!chat) return { ok: false, status: 404, message: 'No encontramos ese chat.' };
  if (!categoriesAllowedIn(chat)) return { ok: false, status: 409, message: 'Las categorías van en un chat de notas, un chat de a dos o un canal, y nunca en un chat secreto.' };
  const role = chat.members.find((member) => String(member.userId) === String(params.userId))?.role;
  if (!categoryActionAllowed({ chat, role, action: 'toggle' })) return { ok: false, status: 403, message: CATEGORY_ACTION_DENIED.toggle };
  const seed = cleanSeed(params.seed);
  const categories = chat.linkSorting?.categories?.length ? chat.linkSorting.categories : seed.map((name) => ({ name, by: 'user' as const }));
  await ChatModel.updateOne({ _id: chat._id }, { $set: { linkSorting: { enabled: params.enabled, categories } } });
  if (params.enabled) {
    // Before answering: the route's `chat.links.changed` makes the screens read them already listed.
    await storePendingCards(params.chatId);
    swept.add(params.chatId);
    queueBackfill(params.chatId, 'all');
  }
  return { ok: true, members: membersOf(chat) };
}
