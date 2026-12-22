import { validateFormSpec, type AppForm } from './appForms.js';
import type { ShortcutRow } from './appActions.js';
import { isStepForm } from './stepForms.js';
import { validateBotCard, type BotCard, type CardContext } from './bots.js';
import { driveUploadOf, type DriveUpload } from './driveUpload.js';

/**
 * Slash commands of the apps (`specs/BOTS-API.spec.md` §c), like Slack: an
 * app registers its list with `PUT /api/bots/commands`, the composer suggests
 * them grouped by app when the line starts with «/», and the answer comes back
 * only to the asker (ephemeral) or to the whole chat (in_channel). PURE: the
 * server validates with this and the app and the web suggest with it.
 * The wire is snake_case; what comes out is camelCase.
 */
/**
 * `schedulable` (a read command; forms never) and `shareable: false` (amounts:
 * a schedule only in the creator's 1:1) come in the manifest (agentes, 28/10,
 * COMANDOS-Y-HORARIOS §3.2); only meaningful values are kept.
 */
export type BotCommand = { command: string; description: string; usageHint?: string; schedulable?: true; shareable?: false };
/** An action of the composer's «+» (R160, design e-29): tapping it is like a command without typing it. */
/** Who the app suggests for its shortcut, until the space's admin chooses; it never turns it on (José, 04/11). */
export const SHORTCUT_AUDIENCES = ['everyone', 'admins'] as const;
export type ShortcutAudience = (typeof SHORTCUT_AUDIENCES)[number];
export type AppShortcut = { key: string; name: string; description?: string; audience?: ShortcutAudience; /** The manifest's `kind: 'link'` (agentes 16/12): it answers a page, so a browser gets its tab ready on the tap. Not called `kind` here: installed apps use that name for «action or command». */ link?: true };
/** A page to open by itself, apart from the card older apps draw (agentes 16/12). Its address is never stored. */
export type OpenPage = { url: string; expiresAt?: string };
export type CommandGroup = { appId: string; appName: string; commands: BotCommand[]; avatarUrl?: string; shortcuts?: AppShortcut[] };
/** `form` (R160): the answer is a form only the asker sees; sending it is their confirmation. */
export type CommandResponseType = 'ephemeral' | 'in_channel' | 'form';
/** `shareable: false` (agentes, 23/10: debts, payments, payroll): no «Enviar al canal». */
/** `nothingToReport` (schedules, agentes 28/10): the report still comes, and a schedule «solo si hay algo» posts nothing. */
export type CommandResponse = { responseType: CommandResponseType; text?: string; card?: BotCard; form?: AppForm; shareable?: false; nothingToReport?: true; /** Never stored: `deliverResponse` keeps only the text and the card. */ upload?: DriveUpload; /** The app's structured answer as it came (agentes 07/11: Portal's `structuredContent`); never stored. */ data?: Record<string, unknown>; open?: OpenPage; /** Built but not posted (José 17/12, said aloud): it goes to the channel only after a yes, with «Enviar al canal». */ proposal?: { line: string } };

/** `data`: characters of the JSON an app may attach to an answer (agentes 07/11, the map's deleted list). */
export const COMMAND_LIMITS = { commands: 25, name: 32, description: 100, usageHint: 60, text: 4000, input: 2000, data: 64_000 };
const COMMAND_NAME = /^[a-z][a-z0-9_-]+$/;
const OPEN_URL = /^https:\/\/[^\s]+$/i;
const OPEN_URL_MAX = 2000;

const line = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});

function validateCommand(raw: unknown): { ok: true; command: BotCommand } | { ok: false; message: string } {
  const entry = record(raw);
  const name = typeof entry.command === 'string' ? entry.command : '';
  if (!COMMAND_NAME.test(name) || name.length > COMMAND_LIMITS.name) {
    return { ok: false, message: `«${name}» no sirve: el comando va en minúsculas, sin «/» ni espacios, de 2 a ${COMMAND_LIMITS.name} (a-z, 0-9, - o _).` };
  }
  const description = line(entry.description, COMMAND_LIMITS.description);
  if (!description) return { ok: false, message: `«/${name}» necesita una descripción.` };
  const usageHint = line(entry.usage_hint, COMMAND_LIMITS.usageHint);
  return { ok: true, command: { command: name, description, ...(usageHint ? { usageHint } : {}), ...(entry.schedulable === true ? { schedulable: true as const } : {}), ...(entry.shareable === false ? { shareable: false as const } : {}) } };
}

/** The body of `PUT /api/bots/commands`: the whole list, which replaces the app's previous one. */
export function validateBotCommands(raw: unknown): { ok: true; commands: BotCommand[] } | { ok: false; message: string } {
  const list = record(raw).commands;
  if (!Array.isArray(list)) return { ok: false, message: 'Falta «commands»: la lista de comandos de la app.' };
  if (list.length > COMMAND_LIMITS.commands) return { ok: false, message: `Una app registra hasta ${COMMAND_LIMITS.commands} comandos.` };
  const commands: BotCommand[] = [];
  for (const entry of list) {
    const checked = validateCommand(entry);
    if (!checked.ok) return checked;
    if (commands.some((other) => other.command === checked.command.command)) return { ok: false, message: `El comando «/${checked.command.command}» está repetido.` };
    commands.push(checked.command);
  }
  return { ok: true, commands };
}

/** A plain object small enough to pass to the phone; anything else is dropped, not refused. */
function dataOf(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return JSON.stringify(raw).length <= COMMAND_LIMITS.data ? (raw as Record<string, unknown>) : null;
}

/** `open: { url, expires_at | null }`: an https page, checked as the card's link is. */
function openPageOf(raw: unknown): OpenPage | null {
  const { url, expires_at: expiresAt } = record(raw);
  const dated = typeof expiresAt === 'string' && !Number.isNaN(Date.parse(expiresAt));
  if (typeof url !== 'string' || !OPEN_URL.test(url) || url.length > OPEN_URL_MAX || (expiresAt !== undefined && expiresAt !== null && !dated)) return null;
  return { url, ...(dated ? { expiresAt } : {}) };
}

/** What the app answers to `command.invoked`, in the webhook body or later through `/respond`. */
export function validateCommandResponse(raw: unknown): { ok: true; response: CommandResponse } | { ok: false; message: string } {
  const body = record(raw);
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, COMMAND_LIMITS.text) : '';
  if (body.response_type === 'form') {
    const form = validateFormSpec(body.form);
    // The text goes above the form: why it is asked (agentes, 23/10: «Inframaq no te reconoce todavía»).
    return form.ok ? { ok: true, response: { responseType: 'form', form: form.form, ...(text ? { text } : {}) } } : form;
  }
  const responseType: CommandResponseType = body.response_type === 'in_channel' ? 'in_channel' : 'ephemeral';
  let card: BotCard | undefined;
  if (body.card !== undefined) {
    const checked = validateBotCard(body.card);
    if (!checked.ok) return checked;
    card = checked.card;
  }
  if (!text && !card) return { ok: false, message: 'La respuesta lleva «text» o «card».' };
  const upload = body.upload === undefined ? null : driveUploadOf(body.upload);
  if (body.upload !== undefined && !upload) return { ok: false, message: 'La respuesta lleva un «upload» inválido.' };
  const open = body.open === undefined || body.open === null ? null : openPageOf(body.open);
  if (body.open && !open) return { ok: false, message: 'La respuesta lleva un «open» inválido: { url: https, expires_at: ISO o null }.' };
  const data = dataOf(body.data);
  const proposalLine = responseType === 'ephemeral' ? line(record(body.proposal).line, COMMAND_LIMITS.description) : '';
  return { ok: true, response: { responseType, ...(proposalLine ? { proposal: { line: proposalLine } } : {}), ...(text ? { text } : {}), ...(card ? { card } : {}), ...(upload ? { upload } : {}), ...(data ? { data } : {}), ...(open ? { open } : {}), ...(body.shareable === false ? { shareable: false as const } : {}), ...(body.nothing_to_report === true ? { nothingToReport: true as const } : {}) } };
}

/**
 * A body that only acknowledges (`{}`, or a response_type alone) means «I answer
 * by `/respond`», like an empty 200: the person sees «working…», never «no pudo
 * responder» (José, 23/10: red for a few seconds, then the good answer arrived).
 */
export function isAckBody(raw: unknown): boolean {
  if (raw === null) return true;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const body = raw as Record<string, unknown>;
  return body.response_type !== 'form' && !['text', 'card', 'form', 'errors'].some((key) => key in body && body[key] !== undefined && body[key] !== null && body[key] !== '');
}

/**
 * What the app answers to `form.submitted`: a normal answer (the form closes)
 * or `{ errors }`, a message per field and `"_"` for the whole form (it stays
 * open with them, agentes 23/10).
 */
export type FormReplyErrors = { ok: true; errors: Record<string, string>; /** `rate_limited`: agentes' «too many calls» (06/11), the caller waits `retryAfterS` instead of refusing. `submit_in_progress`: the same form is still being saved (16/12), not an error. `unavailable`: nothing was saved, the same form goes again later; `unconfirmed`: nobody knows whether it was saved (17/12). */ code?: FormReplyCode; retryAfterS?: number };

export type FormReplyCode = 'rate_limited' | 'submit_in_progress' | 'unavailable' | 'unconfirmed';
const REPLY_CODES: readonly unknown[] = ['rate_limited', 'submit_in_progress', 'unavailable', 'unconfirmed'];
/** The codes agentes sends beside the errors, with `retry_after_s`; any other one stays a plain error. */
function replyCodeOf(raw: Record<string, unknown>): Pick<FormReplyErrors, 'code' | 'retryAfterS'> {
  if (!REPLY_CODES.includes(raw.code)) return {};
  const seconds = typeof raw.retry_after_s === 'number' && Number.isFinite(raw.retry_after_s) && raw.retry_after_s > 0 ? Math.ceil(raw.retry_after_s) : undefined;
  return { code: raw.code as FormReplyCode, ...(seconds ? { retryAfterS: seconds } : {}) };
}

export function validateFormReply(raw: unknown): FormReplyErrors | { ok: true; response: CommandResponse } | { ok: false; message: string } {
  const errors = record(record(raw).errors);
  const messages = Object.fromEntries(Object.entries(errors).flatMap(([field, message]) => (typeof message === 'string' && message.trim() ? [[field, line(message, COMMAND_LIMITS.description * 2)]] : [])));
  if (Object.keys(messages).length) return { ok: true, errors: messages, ...replyCodeOf(record(raw)) };
  const valid = validateCommandResponse(raw);
  return valid.ok ? { ok: true, response: valid.response } : valid;
}

/** «/clima lurin» → the command and the rest of the line; anything else is a normal message. */
export function parseSlashInput(input: string): { command: string; text: string } | null {
  const match = /^\/([a-zA-Z][a-zA-Z0-9_-]*)(?:\s+([\s\S]*))?$/.exec(input.trim());
  const [, name, rest] = match ?? [];
  if (!name) return null;
  return { command: name.toLowerCase(), text: (rest ?? '').trim() };
}

/**
 * On top of an app's answer in a channel, who asked for it (José, 23/10, like Slack's «usó /giphy»; 18/12 every
 * answer to a person's command or action, not only a shared one): a typed command names itself, an action of the «+» says «Pedido por».
 */
export const sharedByLine = (sharedBy: { name: string; command: string; shortcut?: boolean }): string => (sharedBy.shortcut ? `Pedido por ${sharedBy.name}` : `${sharedBy.name} usó /${sharedBy.command}`);

/** The app whose command this line is, with what goes after it; null when no app of the space has it. */
export function commandOf(groups: readonly CommandGroup[], input: string): { appId: string; command: string; text: string } | null {
  const parsed = parseSlashInput(input);
  const has = (command: string) => groups.find((one) => one.commands.some((entry) => entry.command === command));
  // `/obrix` reaches an app that still declares only `/lila`: the server hands it the old name (José 18/12).
  const group = parsed ? (has(parsed.command) ?? (parsed.command === 'obrix' ? has('lila') : undefined)) : undefined;
  return parsed && group ? { appId: group.appId, ...parsed } : null;
}

const SUGGESTED_COMMANDS = 4;

/**
 * A «/kardex» no app of this chat has (pending 102, E2E 23/10: it went to the
 * chat as text): it is not sent, and the person reads which ones there are.
 */
export function unknownCommandMessage(command: string, groups: readonly CommandGroup[]): string {
  const offered = [...new Set(groups.flatMap((group) => group.commands.map((entry) => `/${entry.command}`)))];
  if (!offered.length) return `/${command} no es un comando de este chat: aquí ninguna app tiene comandos.`;
  const shown = offered.slice(0, SUGGESTED_COMMANDS).join(', ');
  return `/${command} no es un comando de este chat. Prueba ${shown}${offered.length > SUGGESTED_COMMANDS ? '…' : '.'}`;
}

/** While the name is being typed («/cl»), the part to suggest for; null once there is a space or no slash. */
export function slashQuery(input: string): string | null {
  const match = /^\/([a-zA-Z0-9_-]*)$/.exec(input);
  return match ? (match[1] ?? '').toLowerCase() : null;
}

/** The suggestions, still grouped by app: the ones that start with the query first, then the ones that contain it. */
export function matchCommands(groups: readonly CommandGroup[], query: string): CommandGroup[] {
  const wanted = query.toLowerCase();
  // `/lila` is the silent alias of `/obrix` (José 18/12): listed only to who is typing it.
  const renamed = (group: CommandGroup): CommandGroup => {
    if (wanted.startsWith('li') || !group.commands.some((entry) => entry.command === 'lila')) return group;
    const hasNew = group.commands.some((entry) => entry.command === 'obrix');
    return { ...group, commands: hasNew ? group.commands.filter((entry) => entry.command !== 'lila') : group.commands.map((entry) => (entry.command === 'lila' ? { ...entry, command: 'obrix' } : entry)) };
  };
  const visible = groups.map(renamed);
  if (!wanted) return visible.filter((group) => group.commands.length > 0);
  return visible
    .map((group) => {
      const starts = group.commands.filter((entry) => entry.command.startsWith(wanted));
      const contains = group.commands.filter((entry) => !entry.command.startsWith(wanted) && entry.command.includes(wanted));
      return { ...group, commands: [...starts, ...contains] };
    })
    .filter((group) => group.commands.length > 0);
}

/** What the composer gets back after sending a command (`POST /api/chats/:id/commands`). */
export type CommandOutcome = {
  commandId: string;
  appId: string;
  appName: string;
  outcome: 'ephemeral' | 'posted' | 'pending' | 'failed' | 'form';
  response?: CommandResponse;
  message?: string;
};

/** A late answer that only the asker sees, over the socket (`command.response`). */
/** `workspaceId` instead of `chatId`: it was used from the space's ⚡, outside any chat (José, 23/10). */
export type CommandNotice = { chatId?: string; workspaceId?: string; commandId: string; appId: string; appName: string; response: CommandResponse; /** The late answer went to the channel as the app's message: the «working…» card just goes away. */ posted?: true; /** The app refused the sent form late: it opens again with these, field by field. */ errors?: Record<string, string> };
/** Where a command or an action was used: a chat of the space, or the space itself (its ⚡). */
export type CommandScope = { chatId: string } | { workspaceId: string };
/** The API path of a scope: `/api/chats/<id>` or `/api/workspaces/<id>`. */
export const commandScopePath = (scope: CommandScope): string => ('chatId' in scope ? `/api/chats/${scope.chatId}` : `/api/workspaces/${scope.workspaceId}`);

/**
 * The answers only the asker sees, on top of the composer (never stored).
 * A late answer to the same command replaces the previous one; the oldest
 * goes away beyond `EPHEMERAL_KEPT`.
 */
export type EphemeralAnswer = {
  commandId: string;
  appName: string;
  command: string;
  /** The name of the action of the ⚡ or the «+» it came from (R160), shown instead of «/command». */
  action?: string;
  /** `form`: the app asked for a form (`response.form`), drawn as a sheet or a dialog. */
  state: 'pending' | 'answered' | 'failed' | 'form';
  response?: CommandResponse;
  message?: string;
  /** What the app refused in the sent form (by `/respond`), shown under each field when it opens again. */
  errors?: Record<string, string>;
  /** The form was sent and the app answers later: its sheet stays open with «Enviando…». */
  waiting?: true;
  /** The app's logo (pending 101): its answers and forms show it instead of the generic robot. */
  avatarUrl?: string;
  /** The card whose button opened this form: the form shows it above its fields (design gst-02). */
  context?: CardContext;
  /** The card's button or row I just tapped (José 16/12): an answer that is only a file opens in the viewer (`tappedFile`). `at` names the tap. */
  fileTap?: FileTap;
  /** The action of the ⚡ it came from: the closing screen asks for it again («Firma otra persona»). */
  row?: ShortcutRow;
  /** A form by steps the app already took: its page stays with «Asistencia firmada» until the person leaves it (José 16/12). */
  finished?: { text?: string; /** It did not go yet: it is on the phone and leaves with the network (17/12). */ kept?: true };
  /** When it was asked (ms): a still-pending answer counts the real seconds (`waitLine`, José 17/12). */
  since?: number;
};
export type FileTap = { at: number; /** The button said it opens a PDF: the viewer opens before the answer. */ promised: boolean; /** An action of the ⚡: an answer that is only a page opens it (`pageAnswer`, José 16/12). */ page?: true };
export const EPHEMERAL_KEPT = 3;

/** A card with a link already says it (agentes 14/11: «Informe listo» with «Abrir PDF»): the text is its backup address. */
export const answerTextShown = (response: CommandResponse | undefined): boolean => Boolean(response?.text) && !response?.card?.link;

export function answerOfOutcome(outcome: CommandOutcome, command: string): EphemeralAnswer | null {
  if (outcome.outcome === 'posted') return null;
  const base = { commandId: outcome.commandId, appName: outcome.appName, command };
  if (outcome.outcome === 'ephemeral' && outcome.response) return { ...base, state: 'answered', response: outcome.response };
  if (outcome.outcome === 'form' && outcome.response?.form) return { ...base, state: 'form', response: outcome.response };
  if (outcome.outcome === 'failed') return { ...base, state: 'failed', message: outcome.message ?? `${outcome.appName} no pudo responder.` };
  return { ...base, state: 'pending' };
}

export function withAnswer(list: readonly EphemeralAnswer[], answer: EphemeralAnswer): EphemeralAnswer[] {
  const rest = list.filter((entry) => entry.commandId !== answer.commandId);
  return [...rest, answer].slice(-EPHEMERAL_KEPT);
}

/**
 * The card shown the moment a command leaves (José, 23/10: no feedback while
 * the app thinks), swapped in place for what the server said; null (posted in
 * the channel) just takes it away.
 */
export function replaceAnswer(list: readonly EphemeralAnswer[], placeholderId: string, answer: EphemeralAnswer | null): EphemeralAnswer[] {
  // The socket can bring the app's late answer before its own request returns: a weaker state does not replace it.
  const settled = answer && (answer.state === 'pending' || answer.state === 'failed') && list.some((entry) => entry.commandId === answer.commandId && (entry.state === 'answered' || entry.state === 'form'));
  const index = list.findIndex((entry) => entry.commandId === placeholderId);
  // The tap goes with its answer; read from the list, so one that lands after leaving the chat carries none.
  const tap = list[index]?.fileTap ? { fileTap: list[index]!.fileTap } : {};
  if (settled) return list.filter((entry) => entry.commandId !== placeholderId).map((entry) => (entry.commandId === answer.commandId && !entry.command ? { ...entry, ...tap, command: answer.command, ...(answer.action ? { action: answer.action } : {}) } : entry));
  // The logo the placeholder knew stays with the answer that replaces it.
  const logo = list[index]?.avatarUrl;
  // A pending answer keeps counting from when it was asked, not from when the server said it is working.
  const since = answer?.state === 'pending' && list[index]?.since !== undefined ? { since: list[index]!.since } : {};
  const withLogo = answer ? { ...answer, ...tap, ...since, ...(logo && !answer.avatarUrl ? { avatarUrl: logo } : {}) } : null;
  if (index < 0) return withLogo ? withAnswer(list, withLogo) : [...list];
  const rest = list.filter((entry, at) => at !== index && entry.commandId !== withLogo?.commandId);
  if (!withLogo) return rest;
  return [...rest.slice(0, index), withLogo, ...rest.slice(index)].slice(-EPHEMERAL_KEPT);
}

/** A form's sheet is keyed by this: the next form of the same command (account code after destination) mounts fresh. */
export const formKeyOf = (answer: Pick<EphemeralAnswer, 'commandId' | 'response'>): string => `${answer.commandId}:${answer.response?.form?.id ?? ''}`;

/** Whether what the app answered fits the closing screen: a card or another form is shown as always. */
export const closesOnItsPage = (form: Pick<EphemeralAnswer, 'state' | 'response'>, reply: CommandResponse | undefined): boolean => form.state === 'form' && isStepForm(form.response?.form) && !reply?.card && !reply?.form;

/** The app took the form: its page says so, with the app's line. */
export const finishForm = (list: readonly EphemeralAnswer[], commandId: string, reply: CommandResponse | undefined, kept = false): EphemeralAnswer[] =>
  list.map((entry) => {
    if (entry.commandId !== commandId) return entry;
    const { waiting: _waiting, errors: _errors, ...form } = entry;
    return { ...form, finished: { ...(reply?.text ? { text: reply.text } : {}), ...(kept ? { kept: true as const } : {}) } };
  });

/** A notice from the socket: it answers its pending command, or arrives on its own if that one was dismissed. */
export function withNotice(list: readonly EphemeralAnswer[], notice: CommandNotice): EphemeralAnswer[] {
  if (notice.posted && !list.some((entry) => entry.commandId === notice.commandId && entry.waiting && isStepForm(entry.response?.form))) return list.filter((entry) => entry.commandId !== notice.commandId);
  const known = list.find((entry) => entry.commandId === notice.commandId);
  if (known?.waiting && closesOnItsPage(known, notice.response) && !notice.errors) return finishForm(list, known.commandId, notice.response);
  return withAnswer(list, { commandId: notice.commandId, appName: notice.appName, command: known?.command ?? '', ...(known?.action ? { action: known.action } : {}), ...(known?.avatarUrl ? { avatarUrl: known.avatarUrl } : {}), ...(known?.fileTap ? { fileTap: known.fileTap } : {}), state: notice.response.form ? 'form' : 'answered', response: notice.response, ...(notice.errors ? { errors: notice.errors } : {}) });
}

/** The placeholder a command carries until its request returns its id. */
const SENDING = 'sending-';

/**
 * Where a late answer shows. A chat has one place, so it takes any of its own,
 * even a dismissed one. The space has several (the ⚡, the clients' picker, a
 * service's buttons): each takes only what it started, or what arrives while
 * one is still being sent, since the answer can beat its own request (#80).
 */
/** The commands a queue sent on its own (the field report's saves and photos): their late answers are the queue's, not the chat's. */
const quiet = new Set<string>();
/** Enough for a long day in the field; the oldest go first. */
const QUIET_KEPT = 500;
export function keepQuiet(commandId: string): void {
  quiet.add(commandId);
  if (quiet.size > QUIET_KEPT) quiet.delete(quiet.values().next().value as string);
}

export function noticeIsFor(list: readonly EphemeralAnswer[], notice: CommandNotice, scope: CommandScope): boolean {
  if (quiet.has(notice.commandId)) return false;
  if ('chatId' in scope) return notice.chatId === scope.chatId;
  if (notice.chatId || notice.workspaceId !== scope.workspaceId) return false;
  return list.some((entry) => entry.commandId === notice.commandId || entry.commandId.startsWith(SENDING));
}

/** A command still «working…» after this long gave up (pending 103: agentes never answered and the card stayed forever). */
export const PENDING_GIVE_UP_MS = 45_000;

/** The still-pending answer of that command becomes a failure the person can retry; anything else stays. */
export function giveUpPending(list: readonly EphemeralAnswer[], commandId: string): EphemeralAnswer[] {
  return list.map((entry) => (entry.commandId === commandId && entry.state === 'pending' ? { ...entry, state: 'failed', message: `${entry.appName} no respondió a tiempo. Vuelve a intentarlo.` } : entry));
}

/** A sent form (a WRITE) still unanswered after this long is not retried: the person checks first (consensus 24/10). */
export const WRITE_GIVE_UP_MS = 30_000;

/** The sent form waits for the app: «Enviando…» on its button; old errors go away. */
export function markWaiting(list: readonly EphemeralAnswer[], commandId: string): EphemeralAnswer[] {
  return list.map((entry) => (entry.commandId === commandId ? { ...entry, waiting: true as const, errors: undefined } : entry));
}

/** Still waiting after `WRITE_GIVE_UP_MS`: never a silent retry of a write, the person checks before sending again. */
export function giveUpWaiting(list: readonly EphemeralAnswer[], commandId: string): EphemeralAnswer[] {
  return list.map((entry) => (entry.commandId === commandId && entry.state === 'form' && entry.waiting ? { commandId: entry.commandId, appName: entry.appName, command: entry.command, ...(entry.action ? { action: entry.action } : {}), ...(entry.avatarUrl ? { avatarUrl: entry.avatarUrl } : {}), state: 'failed' as const, message: `No se pudo confirmar «${entry.response?.form?.title ?? 'el formulario'}»: revisa antes de volver a enviarlo.` } : entry));
}
