import { keepAskerLine, keepsLilaAnswer, lilaChatOn } from './lilaChat.js';
import { Types } from 'mongoose';
import { ASSISTANT_ALIAS, LILA_TALK_COMMAND, availableTo, canManageMembers, cardCommandsOf, COMMAND_LIMITS, DISPATCH_SHORTCUT, formLevelOf, isAckBody, itemSettingOf, mayUseItem, needsAdmin, parseSlashInput, PAYMENT_ACTION, rowIsForAnyone, SITE_VISIT_SHORTCUT, withoutKnownFields, shortcutValuesOf, validateCommandResponse, validateFormReply, type AppForm, type ShortcutAudience, type AppItemSetting, type BotCommand, type ItemPlace, type BotPost, type CommandGroup, type CommandNotice, type CommandOutcome, type CommandResponse, type CommandScope, type ShortcutValues, type WorkspaceRole, worksAt } from '@lilachat/shared';
import { ChatModel, MessageModel, type Chat, type Message } from '../chatModels.js';
import { activeInAny, spaceIdsWithAccess } from '../sharedChannels.js';
import { WorkspaceMemberModel } from '../workspaceModels.js';
import { callBotWebhook, isRestarting, recordLastDelivery, type WebhookReply } from './botEvents.js';
import { postBotMessage } from './botMessages.js';
import { announceAppChanged, announceLater } from './botAnnounce.js';
import { BotAppModel, BotCommandRunModel, BotInstallationModel, type BotApp, type BotCommandRun, type BotInstallation } from './botModels.js';
import { channelOf, personOf } from './botTriggers.js';
import { configureLateAnswers, settleLateAnswer } from './lateAnswers.js';
import { deliverScheduledAnswer } from './botScheduleDelivery.js';
import { isClientChat, placeConfirmedValues } from './botClients.js';
import { joinChannelEnabledByAdmin } from './commandChannelJoin.js';

/**
 * Slash commands (`specs/BOTS-API.spec.md` §c-bis), like Slack: the app
 * registers its list, a member of a space where it is installed sends
 * «/clima lurin», the app hears `command.invoked` ONCE and answers in the
 * response body (3 s) or later through `/respond` (15 min, up to 5 times).
 * An ephemeral answer is never stored: it goes back to the asker only.
 */
export type CommandError = { status: 400 | 403 | 404 | 409 | 410; error: string; message: string };
export type ChatOfCommand = Pick<Chat, '_id' | 'kind' | 'name' | 'channel' | 'workspaceId' | 'members'>;
export type Base = Pick<CommandOutcome, 'commandId' | 'appId' | 'appName'>;

const COMMAND_TTL_MS = 15 * 60_000;
const RESPONSES_PER_COMMAND = 5;
const RUN_ERROR_MAX = 300;
const FAILED_RUN_KEPT_MS = 7 * 24 * 3_600_000;
const isId = (value: unknown): value is string => typeof value === 'string' && Types.ObjectId.isValid(value);
const fail = (status: CommandError['status'], error: string, message: string): CommandError => ({ status, error, message });
let answerTimeoutMs = 3_000;
/** How long a command waits for the app's answer before it is «working…»; a schedule waits the same. */
export const commandAnswerTimeoutMs = (): number => answerTimeoutMs;
let notifyAsker: (userId: string, notice: CommandNotice) => void = () => undefined;

/** How long an answer in the webhook body is awaited (forms too, `botForms.ts`). */
export const commandAnswerTimeout = (): number => answerTimeoutMs;

/** The socket sets who hears a late ephemeral answer; tests shorten the wait. */
export function configureCommands(options: { answerTimeoutMs?: number; lateAnswerWaitMs?: number; notify?: (userId: string, notice: CommandNotice) => void }): void {
  if (options.answerTimeoutMs !== undefined) answerTimeoutMs = options.answerTimeoutMs;
  if (options.lateAnswerWaitMs !== undefined) configureLateAnswers({ waitMs: options.lateAnswerWaitMs });
  if (options.notify) notifyAsker = options.notify;
}

export const commandsToWire = (commands: readonly BotCommand[]) =>
  commands.map((entry) => ({ command: entry.command, description: entry.description, ...(entry.usageHint ? { usage_hint: entry.usageHint } : {}) }));

export async function registerCommands(installation: Pick<BotInstallation, 'appId'>, commands: BotCommand[]): Promise<BotCommand[]> {
  await BotAppModel.updateOne({ _id: installation.appId }, { $set: { commands } });
  announceLater(announceAppChanged(installation.appId));
  return commands;
}

export async function commandsOfApp(installation: Pick<BotInstallation, 'appId'>): Promise<BotCommand[]> {
  return (await BotAppModel.findById(installation.appId).select('commands').lean())?.commands ?? [];
}

export const isOwnChat = (chat: Pick<ChatOfCommand, 'kind' | 'members'> | null, installation: Pick<BotInstallation, 'botUserId'>) =>
  Boolean(chat && chat.kind === 'direct' && chat.members.some((member) => String(member.userId) === String(installation.botUserId)));

/**
 * Where an item is used (José, 28/10): the app's own 1:1 follows «direct», any
 * other chat its channels, and no chat is the space's ⚡. The 1:1 no longer
 * offers everything.
 */
export function itemPlaceOf(chat: Pick<ChatOfCommand, '_id' | 'kind' | 'members'> | null, installation: Pick<BotInstallation, 'botUserId'>, client = false): ItemPlace {
  if (!chat) return 'space';
  return isOwnChat(chat, installation) ? 'direct' : { chatId: String(chat._id), client };
}

/** On in some place: what a client without a place (before R160) is offered. */
const onSomewhere = (setting: AppItemSetting): boolean => setting.global || setting.direct || setting.channels !== 'none';

/**
 * The person's role for an app's permissions: theirs in `workspaceId`, the space that owns the chat and installed the
 * app. Active only in a space the channel is shared with (José 11/11, like Slack Connect), they still come in, as a
 * plain member: being an admin of the guest space gives nothing here (José 16/12). Without a chat (the space's ⚡),
 * only that space's own membership counts.
 */
async function activeMemberOf(chat: Pick<ChatOfCommand, '_id' | 'workspaceId' | 'channel'> | null, workspaceId: Types.ObjectId, userId: Types.ObjectId): Promise<{ role: WorkspaceRole; /** Only in a space it is shared with: the owner space's own screens (a technical visit) do not open for them. */ guest?: true } | null> {
  const own = await WorkspaceMemberModel.findOne({ workspaceId, userId, status: 'active' }).select('role').lean();
  if (own) return { role: own.role };
  return chat?.channel?.shared && (await activeInAny(await spaceIdsWithAccess(chat), userId)) ? { role: 'member', guest: true } : null;
}

type ChatOfMenu = Pick<ChatOfCommand, '_id' | 'kind' | 'members' | 'workspaceId' | 'channel'>;

/** The chat of the menu, if the person is in it and it is seen from that space: its owner's, or one the channel is shared with. */
async function chatSeenFrom(workspaceId: string, chatId: string, userId: Types.ObjectId): Promise<ChatOfMenu | null> {
  if (!isId(chatId)) return null;
  const chat = await ChatModel.findOne({ _id: chatId, 'members.userId': userId }).select('_id kind members.userId workspaceId channel').lean<ChatOfMenu | null>();
  return chat && (await spaceIdsWithAccess(chat)).some((id) => String(id) === workspaceId) ? chat : null;
}

/** What no guest opens: a technical visit, for who comes by a shared channel; the plant's dispatches and a payment, for a guest of the space too. */
const CLOSED_TO_GUESTS: ReadonlySet<string> = new Set([DISPATCH_SHORTCUT, PAYMENT_ACTION]);
const closedToGuest = (key: string, member: { role: WorkspaceRole; guest?: true }): boolean =>
  (key === SITE_VISIT_SHORTCUT && member.guest === true) || (CLOSED_TO_GUESTS.has(key) && (member.guest === true || member.role === 'guest'));

/** Said when the menu would not have offered it (agentes `COMANDOS-Y-HORARIOS.spec.md` §2.2). */
const notAllowedHere = (label: string): CommandError => fail(403, 'not_allowed_here', `No tienes permiso para usar ${label} aquí. Pídeselo a un admin del espacio.`);

/**
 * What the composer and the ⚡ offer in a space: each installed app with what
 * works at that place (José, 23/10: the admin enables each one per channel and
 * for the ⚡; 01/11: a client channel's buttons need no switch). Without a
 * place (clients before R160), everything. Null if not an active member.
 */
export async function commandGroupsOf(workspaceId: string, userId: Types.ObjectId, place?: 'space' | { chatId: string }): Promise<CommandGroup[] | null> {
  if (!isId(workspaceId)) return null;
  const inChat = place && place !== 'space' ? place : null;
  const chat = inChat ? await chatSeenFrom(workspaceId, inChat.chatId, userId) : null;
  if (inChat && !chat) return [];
  // A shared channel's apps are its owner's, also when the menu is asked from the guest's space (16/12).
  const ownerId = chat?.workspaceId ?? new Types.ObjectId(workspaceId);
  const [installations, member, clientChat] = await Promise.all([
    BotInstallationModel.find({ workspaceId: ownerId, revokedAt: { $exists: false } }).select('appId botUserId itemSettings itemsV2').lean(),
    activeMemberOf(chat, ownerId, userId),
    chat ? isClientChat(chat._id) : false,
  ]);
  if (!member) return null;
  const person = { userId: String(userId), spaceAdmin: canManageMembers(member.role) };
  const byApp = new Map(installations.map((one) => [String(one.appId), one]));
  const apps = await BotAppModel.find({ _id: { $in: installations.map((one) => one.appId) }, $or: [{ 'commands.0': { $exists: true } }, { 'shortcuts.0': { $exists: true } }] }).select('name avatarUrl commands shortcuts').sort({ name: 1 }).lean();
  return apps
    .map((app) => {
      const installation = byApp.get(String(app._id))!;
      const open = (kind: 'command' | 'shortcut', key: string, audience?: ShortcutAudience) => {
        const setting = itemSettingOf(installation.itemSettings, kind, key, !installation.itemsV2, audience);
        if (!place) return mayUseItem(setting, person) && onSomewhere(setting);
        return availableTo(kind, key, setting, place === 'space' ? 'space' : itemPlaceOf(chat, installation, clientChat), person);
      };
      const commands = (app.commands ?? []).filter((entry) => open('command', entry.command));
      const shortcuts = (app.shortcuts ?? []).filter((entry) => !closedToGuest(entry.key, member) && open('shortcut', entry.key, entry.audience));
      return { appId: String(app._id), appName: app.name, commands, ...(app.avatarUrl ? { avatarUrl: app.avatarUrl } : {}), shortcuts };
    })
    .filter((group) => group.commands.length > 0 || group.shortcuts.length > 0);
}

/** In a channel or group the app posts as itself; in its own 1:1 too; a 1:1 between people only gets the ephemeral answer. */
function inChannelTarget(chat: ChatOfCommand, installation: Pick<BotInstallation, 'botUserId'>, askerId: Types.ObjectId): BotPost['target'] | null {
  if (chat.kind === 'group') return { channelId: String(chat._id) };
  return chat.members.some((member) => String(member.userId) === String(installation.botUserId)) ? { userId: String(askerId) } : null;
}

type RunOfAnswer = Pick<BotCommandRun, '_id' | 'userId' | 'command' | 'responses' | 'formsLevel' | 'placeValues' | 'placeConfirmed' | 'trigger' | 'schedule'>;

/** Who asked, on top of an answer posted in a channel (José 18/12: «Enlace del cliente» arrived with no author). A schedule's post has no asker. */
async function askerOf(run: RunOfAnswer, target: BotPost['target']): Promise<Message['sharedBy'] | undefined> {
  if (!('channelId' in target) || run.schedule) return undefined;
  const person = await personOf(run.userId);
  return { userId: run.userId, name: person.name ?? 'Alguien', command: run.command, ...(run.trigger === 'command' ? {} : { shortcut: true as const }) };
}

/** The form the asker gets, without what the place knew; kept to check what is sent against it (`botForms.ts`). */
async function deliverForm(run: RunOfAnswer, response: CommandResponse & { form: AppForm }, base: Base): Promise<CommandOutcome> {
  // A Lilachat that cannot draw it is told so, instead of a sheet that breaks (28/10, lists).
  if (formLevelOf(response.form) > (run.formsLevel ?? 1)) return { ...base, outcome: 'failed', message: OUTDATED_FORM_MESSAGE };
  const { form, context } = withoutKnownFields(response.form, run.placeValues ?? {}, new Set(run.placeConfirmed));
  await BotCommandRunModel.updateOne({ _id: run._id }, { $set: { form, ...(Object.keys(context).length ? { context } : {}) } });
  return { ...base, outcome: 'form', response: { ...response, form } };
}

/** `chat` is null for the space's ⚡: an in_channel answer has nowhere to go and stays for the asker. */
export async function deliverResponse(installation: BotInstallation, run: RunOfAnswer, chat: ChatOfCommand | null, response: CommandResponse, base: Base): Promise<CommandOutcome> {
  if (response.responseType === 'form' && response.form) return deliverForm(run, { ...response, form: response.form }, base);
  const kept = keepsLilaAnswer(chat, run.command, installation.botUserId);
  const target = (response.responseType === 'in_channel' || kept) && chat ? inChannelTarget(chat, installation, run.userId) : null;
  if (target) {
    const posted = await postBotMessage(installation, { target, ...(response.text ? { text: response.text } : {}), ...(response.card ? { card: response.card } : {}), idempotencyKey: `cmd:${run._id}:${run.responses}` }, await askerOf(run, target));
    // In the 1:1 with Lila her answer stays as her message, and it can still be read aloud.
    if (kept && !('error' in posted)) await BotCommandRunModel.updateOne({ _id: run._id }, { $set: { answer: { ...(response.text ? { text: response.text } : {}), ...(response.card ? { card: response.card } : {}) } } });
    if (!('error' in posted)) return { ...base, outcome: 'posted', ...(kept ? { response } : {}) };
  }
  // Kept for «Enviar al canal»: only the asker saw it.
  await BotCommandRunModel.updateOne({ _id: run._id }, { $set: { answer: { ...(response.text ? { text: response.text } : {}), ...(response.card ? { card: response.card } : {}), ...(response.shareable === false ? { shareable: false } : {}), ...(response.proposal ? { proposal: response.proposal } : {}) } } });
  return { ...base, outcome: 'ephemeral', response: { ...response, responseType: 'ephemeral' } };
}

/** What the asker reads when the app was restarting (a deploy) even after the second try. */
export const restartingMessage = (appName: string): string => `${appName} se está actualizando: vuelve a intentarlo en unos segundos.`;

/** Kept on the run, not awaited: the installation's last delivery is overwritten by the next one. */
export function recordRunFailure(commandId: string, error: string): void {
  void BotCommandRunModel.updateOne({ _id: commandId }, { $set: { failure: { at: new Date(), error: error.slice(0, RUN_ERROR_MAX) } } }).catch((failure: unknown) => console.error('[bots] no se pudo guardar la falla del comando:', failure instanceof Error ? failure.message : failure));
}

/**
 * What the body of the webhook means for the asker, with Integraciones' health written once: a
 * timeout or an empty 200 is pending (not a failure), an error or a body that cannot be shown fails.
 */
export function judgeReply(reply: WebhookReply, command: string, installationId: Types.ObjectId, base: Base): CommandOutcome | { accepted: CommandResponse } {
  if (reply.error === 'timeout') return { ...base, outcome: 'pending' };
  const failed = (error: string, message = `${base.appName} no pudo responder.`): CommandOutcome => {
    recordLastDelivery(installationId, { ok: false, error });
    recordRunFailure(base.commandId, error);
    return { ...base, outcome: 'failed', message };
  };
  if (isRestarting(reply)) return failed(reply.error ?? 'Sin respuesta', restartingMessage(base.appName));
  if (reply.status === null || reply.status >= 400) return failed(reply.error ?? 'Sin respuesta');
  // An empty body, `{}` or a response_type alone: the answer comes by /respond.
  if (isAckBody(reply.body)) {
    recordLastDelivery(installationId, { ok: true });
    return { ...base, outcome: 'pending' };
  }
  const valid = validateCommandResponse(reply.body);
  if (!valid.ok) return failed(`Respuesta de /${command} inválida: ${reply.body === undefined ? 'no es JSON' : valid.message}`);
  recordLastDelivery(installationId, { ok: true });
  return { accepted: valid.response };
}

/** What the person did: typed a command, or tapped an action of the «+» (R160, design e-29). */
/** `fromCard`: a tap on a row or a button of a card the app posted in this chat; `anyone`: a row it opened to every member. */
type Trigger = { kind: 'command'; command: string; text: string; fromCard?: boolean; anyone?: boolean; /** Said aloud to Lila (José 17/12): the app proposes instead of posting. */ spoken?: true } | { kind: 'shortcut'; key: string; values?: ShortcutValues };

/** The app already chose this place by posting the card, so its row only asks who may use the command. */
const mayRun = (trigger: Trigger, name: string, setting: Parameters<typeof availableTo>[2], place: Parameters<typeof availableTo>[3], person: Parameters<typeof availableTo>[4]): boolean =>
  trigger.kind === 'command' && trigger.fromCard ? trigger.anyone === true || mayUseItem(setting, person) : availableTo(trigger.kind, name, setting, place, person);

/** What the settings cannot open: an action no guest has, or a payment that does not say yet what is paid, for who is not an admin. */
const isClosedTo = (trigger: Trigger, member: { role: WorkspaceRole; guest?: true }): boolean =>
  trigger.kind === 'shortcut' && ((CLOSED_TO_GUESTS.has(trigger.key) && closedToGuest(trigger.key, member)) || (needsAdmin(trigger.key, trigger.values) && !canManageMembers(member.role)));

/** The chat where it was used and its space, or the space alone (its ⚡); null if the person is not in it. */
async function placeOf(userId: Types.ObjectId, scope: CommandScope): Promise<{ chat: ChatOfCommand | null; workspaceId: Types.ObjectId } | null> {
  if ('chatId' in scope) {
    if (!isId(scope.chatId)) return null;
    const chat = await ChatModel.findOne({ _id: scope.chatId, 'members.userId': userId, workspaceId: { $exists: true } }).select('_id kind name channel workspaceId members.userId').lean<ChatOfCommand | null>();
    return chat?.workspaceId ? { chat, workspaceId: chat.workspaceId } : null;
  }
  if (!isId(scope.workspaceId) || !(await WorkspaceMemberModel.exists({ workspaceId: scope.workspaceId, userId, status: 'active' }))) return null;
  return { chat: null, workspaceId: new Types.ObjectId(scope.workspaceId) };
}

/** The run of one send of the phone: its id comes from the phone's key, so opening it again is the same run. */
export type KeyedRun = { id: Types.ObjectId; ttlMs?: number };
async function keyedRun(_id: Types.ObjectId, draft: Partial<BotCommandRun>): Promise<BotCommandRun> {
  const run = await BotCommandRunModel.findOneAndUpdate({ _id, userId: draft.userId }, { $set: { ...draft, keyed: true }, $setOnInsert: { responses: 0 } }, { upsert: true, returnDocument: 'after' }).lean();
  return run as BotCommandRun;
}

/** One use of a command or an action, with what the place it was tapped from knows. */
async function runOf(use: Pick<BotCommandRun, 'installationId' | 'userId' | 'command' | 'formsLevel' | 'chatId'> & { workspaceId: Types.ObjectId }, trigger: Trigger, keyed?: KeyedRun): Promise<BotCommandRun> {
  const placeValues = trigger.kind === 'shortcut' ? trigger.values : undefined;
  const known = placeValues ? { placeValues, placeConfirmed: use.chatId ? await placeConfirmedValues(use.workspaceId, use.chatId, placeValues) : [] } : {};
  const draft = { ...use, trigger: trigger.kind, ...(trigger.kind === 'command' && trigger.text ? { text: trigger.text } : {}), ...known, expiresAt: new Date(Date.now() + (keyed?.ttlMs ?? COMMAND_TTL_MS)) };
  return keyed ? keyedRun(keyed.id, draft) : (await BotCommandRunModel.create(draft)).toObject();
}

type Allowed = { place: NonNullable<Awaited<ReturnType<typeof placeOf>>>; app: { _id: Types.ObjectId; name: string; webhookUrl: string }; installation: BotInstallation; setting: ReturnType<typeof itemSettingOf>; /** As the app knows it: `/obrix` becomes `/lila` for an app that only declares the old name. */ trigger: Trigger };

/** `/obrix` is the assistant's command in Obrix (José 18/12); an app of agentes that still declares only `/lila` gets that. */
function withAssistantAlias(app: Pick<BotApp, 'commands'> | null, trigger: Trigger): Trigger {
  if (trigger.kind !== 'command' || trigger.command !== LILA_TALK_COMMAND) return trigger;
  const declares = (command: string) => Boolean(app?.commands?.some((entry) => entry.command === command));
  return !declares(LILA_TALK_COMMAND) && declares(ASSISTANT_ALIAS) ? { ...trigger, command: ASSISTANT_ALIAS } : trigger;
}
const nameOf = (trigger: Trigger): string => (trigger.kind === 'command' ? trigger.command : trigger.key);
const unknownItem = (trigger: Trigger) => fail(404, 'command_not_found', trigger.kind === 'command' ? `No hay un comando /${nameOf(trigger)} en este espacio.` : 'Esa acción ya no está en este espacio.');

/** What the app declares with that name. */
function declaredBy(app: Pick<BotApp, 'commands' | 'shortcuts'> | null, trigger: Trigger) {
  const name = nameOf(trigger);
  if (trigger.kind === 'command') return { shortcut: undefined, offered: Boolean(app?.commands?.some((entry) => entry.command === name)) };
  const shortcut = app?.shortcuts?.find((entry) => entry.key === name);
  return { shortcut, offered: Boolean(shortcut) };
}

/** The app, its installation and the place, when this person may use it there; or why not. */
async function allowedUse(userId: Types.ObjectId, scope: CommandScope, appId: unknown, asked: Trigger): Promise<Allowed | CommandError> {
  if (!isId(appId)) return unknownItem(asked);
  // In parallel where nothing depends on the other: each trip to the vault counts while the person waits.
  const [place, app] = await Promise.all([placeOf(userId, scope), BotAppModel.findById(appId).select('name commands shortcuts webhookUrl').lean()]);
  const trigger = withAssistantAlias(app, asked);
  const name = nameOf(trigger);
  if (!place) return 'chatId' in scope ? fail(404, 'chat_not_found', 'Ese chat no existe.') : fail(404, 'space_not_found', 'Ese espacio no existe.');
  const { shortcut, offered } = declaredBy(app, trigger);
  const installation = app && offered ? await BotInstallationModel.findOne({ appId: app._id, workspaceId: place.workspaceId, revokedAt: { $exists: false } }).lean() : null;
  if (!app || !installation) return unknownItem(trigger);
  const setting = itemSettingOf(installation.itemSettings, trigger.kind, name, !installation.itemsV2, shortcut?.audience);
  // Checked here, not only in the menu: an old client or a direct call skips the menu (§2.2).
  const [member, clientChat] = await Promise.all([activeMemberOf(place.chat, place.workspaceId, userId), place.chat ? isClientChat(place.chat._id) : false]);
  const may = member && !isClosedTo(trigger, member) && mayRun(trigger, name, setting, itemPlaceOf(place.chat, installation, clientChat), { userId: String(userId), spaceAdmin: canManageMembers(member.role) });
  return may ? { place, app, installation, setting, trigger } : notAllowedHere(shortcut ? `«${shortcut.name}»` : `/${name}`);
}

/** Talking to the assistant by voice costs: only in a space whose admin turned it on (José 18/12). Typed, it works as always. */
async function allowedWithVoice(userId: Types.ObjectId, scope: CommandScope, appId: unknown, asked: Trigger): Promise<Allowed | CommandError> {
  const allowed = await allowedUse(userId, scope, appId, asked);
  if ('error' in allowed || allowed.trigger.kind !== 'command' || !allowed.trigger.spoken) return allowed;
  return (await lilaChatOn(allowed.place.workspaceId)) ? allowed : fail(403, 'assistant_off', 'Hablar con Obrix no está activo en este espacio.');
}

async function invokeApp(userId: Types.ObjectId, scope: CommandScope, appId: unknown, asked: Trigger, formsLevel: number, keyed?: KeyedRun): Promise<CommandOutcome | CommandError> {
  const allowed = await allowedWithVoice(userId, scope, appId, asked);
  if ('error' in allowed) return allowed;
  const { place, app, installation, setting, trigger } = allowed;
  const name = nameOf(trigger);
  // A failed run stays a week: its `failure` is how a «no pudo responder» gets explained (23/10).
  void BotCommandRunModel.deleteMany({ $or: [{ expiresAt: { $lt: new Date() }, failure: { $exists: false } }, { expiresAt: { $lt: new Date(Date.now() - FAILED_RUN_KEPT_MS) } }] }).catch((error: unknown) => console.error('[bots] no se pudieron purgar comandos vencidos:', error instanceof Error ? error.message : error));
  const { chat } = place;
  // A private channel the admin named for this command lets the app in, so an in_channel answer lands there (18/11).
  if (chat && trigger.kind === 'command' && !trigger.fromCard) await joinChannelEnabledByAdmin(installation, chat._id, setting);
  const [run, user] = await Promise.all([runOf({ installationId: installation._id, ...(chat ? { chatId: chat._id } : {}), workspaceId: place.workspaceId, userId, command: name, formsLevel }, trigger, keyed), personOf(userId, installation.grantedScopes)]);
  if (trigger.kind === 'command' && chat && keepsLilaAnswer(chat, name, installation.botUserId)) await keepAskerLine(chat, userId, run._id, trigger.text);
  // Slack's global shortcuts carry no channel either.
  const common = { command_id: String(run._id), channel: chat ? channelOf(chat) : null, user };
  const reply = trigger.kind === 'command'
    ? await callBotWebhook({ ...installation, webhookUrl: app.webhookUrl }, 'command.invoked', { ...common, command: name, text: trigger.text, ...(trigger.spoken ? { spoken: true } : {}) }, answerTimeoutMs)
    : await callBotWebhook({ ...installation, webhookUrl: app.webhookUrl }, 'shortcut.invoked', { ...common, shortcut: name, ...(trigger.values ? { values: trigger.values } : {}) }, answerTimeoutMs);
  const base: Base = { commandId: String(run._id), appId: String(app._id), appName: app.name };
  const judged = judgeReply(reply, name, installation._id, base);
  if (!('accepted' in judged)) return judged;
  const [outcome] = await Promise.all([deliverResponse(installation, { ...run, responses: run.responses + 1 }, chat, judged.accepted, base), BotCommandRunModel.updateOne({ _id: run._id }, { $inc: { responses: 1 } })]);
  return outcome;
}

/** What the asker's Lilachat says it draws; an older one says nothing (1). */
const formsLevelOf = (raw: unknown): number => (typeof raw === 'number' && Number.isInteger(raw) && raw > 1 ? raw : 1);
export const OUTDATED_FORM_MESSAGE = 'Actualiza Obrix para llenar este formulario.';

export function invokeCommand(userId: Types.ObjectId, scope: CommandScope, input: { appId: unknown; command: unknown; text: unknown; forms?: unknown; spoken?: unknown }): Promise<CommandOutcome | CommandError> {
  const text = typeof input.text === 'string' ? input.text.trim().slice(0, COMMAND_LIMITS.input) : '';
  return invokeApp(userId, scope, input.appId, { kind: 'command', command: typeof input.command === 'string' ? input.command : '', text, ...(input.spoken === true ? { spoken: true as const } : {}) }, formsLevelOf(input.forms));
}

/**
 * A row of a card the app posted here (José, 05/11): the card falls in a channel
 * by its topic, where the command may be off. It runs exactly the line on the card.
 */
export async function invokeCardCommand(userId: Types.ObjectId, chatId: string, input: { seq: unknown; line: unknown; forms?: unknown }): Promise<CommandOutcome | CommandError> {
  const gone = () => fail(404, 'row_not_found', 'Esa fila ya no está en la tarjeta.');
  const seq = Number(input.seq);
  const line = typeof input.line === 'string' ? input.line : '';
  const parsed = parseSlashInput(line);
  if (!isId(chatId) || !Number.isInteger(seq) || !parsed) return gone();
  const [chat, message] = await Promise.all([
    ChatModel.findOne({ _id: chatId, 'members.userId': userId }).select('workspaceId').lean<Pick<Chat, 'workspaceId'> | null>(),
    MessageModel.findOne({ chatId, seq, deletedAt: { $exists: false } }).select('senderId card').lean<Pick<Message, 'senderId' | 'card'> | null>(),
  ]);
  if (!chat?.workspaceId || !message?.card || !cardCommandsOf(message.card).includes(line)) return gone();
  const installation = await BotInstallationModel.findOne({ workspaceId: chat.workspaceId, botUserId: message.senderId, revokedAt: { $exists: false } }).select('appId').lean();
  if (!installation) return gone();
  return invokeApp(userId, { chatId }, String(installation.appId), { kind: 'command', ...parsed, fromCard: true, anyone: rowIsForAnyone(message.card, line) }, formsLevelOf(input.forms));
}

/**
 * A row of an answer only the asker saw (José 15/11, #admin: a quote list
 * answered privately, and tapping a quote said the command was not of this
 * chat): it runs as the app's own row, like a stored card's, against the
 * answer the server kept, never against what the phone says.
 */
export async function invokeAnswerCommand(userId: Types.ObjectId, scope: CommandScope, commandId: string, input: { line: unknown; forms?: unknown }): Promise<CommandOutcome | CommandError> {
  const gone = () => fail(404, 'row_not_found', 'Esa fila ya no está en la respuesta.');
  const line = typeof input.line === 'string' ? input.line : '';
  const parsed = parseSlashInput(line);
  const where = 'chatId' in scope ? { chatId: scope.chatId } : { workspaceId: scope.workspaceId };
  if (!isId(commandId) || !isId(Object.values(where)[0]) || !parsed) return gone();
  const run = await BotCommandRunModel.findOne({ _id: commandId, userId, ...where }).select('installationId answer').lean();
  const card = run?.answer?.card as Parameters<typeof cardCommandsOf>[0] | undefined;
  if (!run || !card || !cardCommandsOf(card).includes(line)) return gone();
  const installation = await BotInstallationModel.findOne({ _id: run.installationId, revokedAt: { $exists: false } }).select('appId').lean();
  if (!installation) return gone();
  return invokeApp(userId, scope, String(installation.appId), { kind: 'command', ...parsed, fromCard: true }, formsLevelOf(input.forms));
}

/**
 * An action of the «+»: the app hears `shortcut.invoked` and answers like a command, usually with its form.
 * `values`: what the place it was tapped from already knows (agentes 31/10: the link of a client or an order).
 */
export async function invokeShortcut(userId: Types.ObjectId, scope: CommandScope, input: { appId: unknown; shortcut: unknown; forms?: unknown; values?: unknown }, keyed?: KeyedRun): Promise<CommandOutcome | CommandError> {
  const values = shortcutValuesOf(input.values);
  if (values === null) return fail(400, 'invalid_request', 'values va como un objeto de textos cortos, números o sí/no.');
  return invokeApp(userId, scope, input.appId, { kind: 'shortcut', key: typeof input.shortcut === 'string' ? input.shortcut : '', ...(values ? { values } : {}) }, formsLevelOf(input.forms), keyed);
}

/** The late answer: once per call, five at most, within 15 minutes of the command. */
export async function respondToCommand(installation: BotInstallation, commandId: string, raw: unknown): Promise<{ response_type: 'ephemeral' | 'in_channel' | 'form' } | CommandError> {
  if (!isId(commandId)) return fail(404, 'command_not_found', 'Ese comando no existe.');
  const formReply = validateFormReply(raw);
  if (formReply.ok && 'errors' in formReply) return respondWithErrors(installation, commandId, formReply.errors);
  const valid = validateCommandResponse(raw);
  if (!valid.ok) return fail(400, 'invalid_request', valid.message);
  const run = await BotCommandRunModel.findOneAndUpdate({ _id: commandId, installationId: installation._id, expiresAt: { $gt: new Date() }, $or: [{ responses: { $lt: RESPONSES_PER_COMMAND } }, { keyed: true }] }, { $inc: { responses: 1 } }, { returnDocument: 'after' }).lean();
  if (!run) {
    const existing = await BotCommandRunModel.findOne({ _id: commandId, installationId: installation._id }).select('expiresAt').lean();
    if (!existing) return fail(404, 'command_not_found', 'Ese comando no existe o es de otra app.');
    if (existing.expiresAt.getTime() <= Date.now()) return fail(410, 'command_expired', 'Pasaron más de 15 minutos: ese comando ya no se puede responder.');
    return fail(409, 'too_many_responses', `Un comando se responde hasta ${RESPONSES_PER_COMMAND} veces.`);
  }
  const [chat, app] = await Promise.all([
    run.chatId ? ChatModel.findById(run.chatId).select('_id kind name channel workspaceId members.userId').lean<ChatOfCommand | null>() : null,
    BotAppModel.findById(installation.appId).select('name').lean(),
  ]);
  if (run.chatId && !chat) return fail(404, 'chat_not_found', 'El chat de ese comando ya no existe.');
  // A schedule's late answer follows the schedule's rules: its chat, «solo si hay algo», errors to the creator (28/10).
  if (run.schedule) {
    const scheduled = await deliverScheduledAnswer(installation, { ...run, schedule: run.schedule }, chat, valid.response);
    return { response_type: scheduled === 'posted' ? 'in_channel' : 'ephemeral' };
  }
  const base: Base = { commandId, appId: String(installation.appId), appName: app?.name ?? 'App' };
  const outcome = await deliverResponse(installation, run, chat, valid.response, base);
  const where = chat ? { chatId: String(chat._id) } : { workspaceId: String(run.workspaceId ?? installation.workspaceId) };
  if (outcome.outcome === 'ephemeral' || outcome.outcome === 'form') notifyAsker(String(run.userId), { ...where, commandId, appId: base.appId, appName: base.appName, response: outcome.response! });
  // Posted in the channel: the asker's «working…» card must go away too (it stayed forever, 23/10).
  else notifyAsker(String(run.userId), { ...where, commandId, appId: base.appId, appName: base.appName, response: valid.response, posted: true });
  settleLateAnswer(commandId, outcome);
  return { response_type: outcome.outcome === 'posted' ? 'in_channel' : outcome.outcome === 'form' ? 'form' : 'ephemeral' };
}

/**
 * A late refusal of the sent form (agentes, 23/10: «Ya marcaste ingreso» came
 * after the 1.5 s and got a 400): the asker's form opens again with the errors,
 * while it is still open (sent and not yet answered).
 */
async function respondWithErrors(installation: BotInstallation, commandId: string, errors: Record<string, string>): Promise<{ response_type: 'form' } | CommandError> {
  const run = await BotCommandRunModel.findOne({ _id: commandId, installationId: installation._id, expiresAt: { $gt: new Date() }, form: { $exists: true } }).lean();
  if (!run?.form) return fail(409, 'form_closed', 'Ese formulario ya no está abierto: los errores van mientras la persona espera su respuesta.');
  const app = await BotAppModel.findById(installation.appId).select('name').lean();
  const where = run.chatId ? { chatId: String(run.chatId) } : { workspaceId: String(run.workspaceId ?? installation.workspaceId) };
  // Refused: opened again, its lists are asked again.
  await BotCommandRunModel.updateOne({ _id: run._id }, { $unset: { submittedAt: 1 } });
  notifyAsker(String(run.userId), { ...where, commandId, appId: String(installation.appId), appName: app?.name ?? 'App', response: { responseType: 'form', form: run.form }, errors });
  settleLateAnswer(commandId, { status: 422, errors });
  return { response_type: 'form' };
}

/**
 * «Enviar al canal» (José, 23/10): the answer only the asker saw goes to the
 * channel as the app's message, with «José usó /clima» on top. Once: a second tap
 * gets the same message back.
 */
export async function shareCommandAnswer(userId: Types.ObjectId, chatId: string, commandId: string): Promise<{ seq: number } | CommandError> {
  if (!isId(chatId) || !isId(commandId)) return fail(404, 'command_not_found', 'Ese comando no existe.');
  const run = await BotCommandRunModel.findOne({ _id: commandId, chatId, userId }).lean();
  if (!run) return fail(404, 'command_not_found', 'Ese comando no existe o no es tuyo.');
  if (run.expiresAt.getTime() <= Date.now()) return fail(410, 'command_expired', 'Pasaron más de 15 minutos: vuelve a usar el comando.');
  if (!run.answer) return fail(409, 'nothing_to_share', 'La app todavía no respondió.');
  if (run.answer.shareable === false) return fail(409, 'not_shareable', 'Esta respuesta no se comparte: es solo para ti.');
  const [chat, installation, person] = await Promise.all([
    ChatModel.findById(chatId).select('_id kind name channel workspaceId members.userId').lean<ChatOfCommand | null>(),
    BotInstallationModel.findOne({ _id: run.installationId, revokedAt: { $exists: false } }).lean(),
    personOf(userId),
  ]);
  if (!chat || chat.kind !== 'group') return fail(409, 'not_shareable', 'Solo se comparte en un canal o un grupo.');
  if (!installation) return fail(410, 'app_uninstalled', 'La app ya no está instalada en este espacio.');
  const card = run.answer.card as BotPost['card'] | undefined;
  const sharedBy = { userId, name: person.name ?? 'Alguien', command: run.command };
  const posted = await postBotMessage(installation, { target: { channelId: String(chat._id) }, ...(run.answer.text ? { text: run.answer.text } : {}), ...(card ? { card } : {}), idempotencyKey: `share:${run._id}` }, sharedBy);
  if ('error' in posted) return fail(409, 'not_shareable', 'La app no está en este canal.');
  return { seq: posted.message.seq };
}
