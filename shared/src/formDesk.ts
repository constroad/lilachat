import type { CommandOutcome, CommandResponse, CommandScope, EphemeralAnswer } from './botCommands.js';
import { formSubmitOutcome, type FormSubmitOutcome, type FormSubmitReply, type ShortcutRow, type ShortcutValues } from './appActions.js';
import { formFields, type FormValues } from './appForms.js';
import type { FieldJob, FieldJobFile } from './fieldQueue.js';
import type { FormPhotoUpload } from './reportQueue.js';
import { copyIsOld, copyOfPrepared, datedFields, formCopyKey, gotNoAnswer, isLocalPhoto, KEPT_LINE, localPhotoId, localPhotosOf, newFormJob, NO_COPY_LINE, offlineRunId, openedCopy, placedCopy, placedCopyKey, variantKey, willPass, withPhotoIds, worksOffline, type FormSend, type PhotoFields, type PreparedForm, type SavedForm, type WireReply } from './formSends.js';

/**
 * The open forms that also work without signal (José 17/12). Each one is born with the key of its send; its photos
 * are on disk before they go up; and what the person sends is written in the queue BEFORE it leaves, so a page that
 * dies halfway loses nothing and sends nothing twice. A wifi that connects and does not answer counts as no signal.
 * No React, no disk and no network here: the app and the web give them.
 */
export type FormVault<F> = {
  readCopy: (key: string) => Promise<SavedForm | null>;
  writeCopy: (key: string, copy: SavedForm) => Promise<void>;
  /** On disk and lighter, ready to send later. */
  keepFile: (file: F) => Promise<FieldJobFile>;
  dropFiles: (files: readonly FieldJobFile[]) => Promise<void>;
};
export type FormWire = {
  online: () => boolean;
  open: (scope: CommandScope, row: ShortcutRow, values: ShortcutValues | undefined, sendKey: string, limitMs?: number) => Promise<WireReply<CommandOutcome>>;
  refresh: (scope: CommandScope, commandId: string, draft: FormValues, limitMs: number) => Promise<WireReply<CommandOutcome>>;
  upload: (scope: CommandScope, commandId: string, file: FieldJobFile, fields: PhotoFields) => Promise<FormPhotoUpload>;
  submit: (scope: CommandScope, commandId: string, values: FormValues) => Promise<FormSubmitReply>;
  /** Several forms of one app with their lists, only to keep them; `null` when nobody answered. */
  prepare: (scope: CommandScope, appId: string, shortcuts: readonly string[]) => Promise<readonly PreparedForm[] | null>;
};
export type FormQueue = {
  /** Resolves once it is on disk. */
  add: (job: FieldJob) => Promise<void>;
  /** The open form did not get its answer: the queue takes it now, or in a while. */
  release: (key: string, afterMs?: number) => Promise<void>;
  /** Sent or refused in front of the person; its files are the desk's to delete. */
  drop: (key: string) => Promise<void>;
};
export type FormDeskDeps<F> = { vault: FormVault<F>; wire: FormWire; queue: FormQueue; newKey: () => string; now?: () => number; wait?: (ms: number) => Promise<void> };

/** With a copy at hand nobody waits longer for a form. */
export const OPEN_LIMIT_MS = 6000;
const REFRESH_LIMIT_MS = 8000;
/** A photo that is still going up after this does not hold the person: it is on disk. */
const PHOTO_WAIT_MS = 5000;
const READ_WAIT_MS = 12_000;
const SEND_PHOTO_WAIT_MS = 10_000;
/** While the form sends by itself the queue keeps its hands off. */
const HELD_MS = 60_000;
const CHECK_AGAIN_MS = 15_000;
const SAVING_LINE = 'Guardado en el teléfono. Se está enviando solo.';

type Shot = { file: FieldJobFile; fields: PhotoFields; upload: Promise<FormPhotoUpload> | null };
type Open = { sendKey: string; scope: CommandScope; row: ShortcutRow; placeValues?: ShortcutValues; copyKey: string; offline: boolean; shots: Map<string, Shot>; queued: boolean; /** It is being corrected: it was done when it was done. */ doneAt?: string };
type Asked = { scope: CommandScope; row: ShortcutRow; sendKey: string; values?: ShortcutValues };

const NO_FORM = { done: false as const, errors: {}, message: 'Ese formulario ya se cerró. Ábrelo de nuevo.' };
const GATEWAY_DOWN = 502;
const MS_PER_S = 1000;
const outcomeOf = (row: ShortcutRow, commandId: string, response: CommandResponse): CommandOutcome => ({ commandId, appId: row.appId, appName: row.appName, outcome: 'form', response });
const formIn = (data: CommandOutcome): CommandResponse | null => (data.outcome === 'form' && data.response?.form ? data.response : null);
const refusedByServer = (reply: FormPhotoUpload): boolean => !reply.ok && !gotNoAnswer(reply) && !willPass(reply);
/** The server is not there: no network, a wifi that does not answer, or it is restarting. */
const isAway = (reply: { status?: number }): boolean => gotNoAnswer(reply) || (reply.status ?? 0) >= GATEWAY_DOWN;
const keptOutcome = (answer: EphemeralAnswer, text: string): FormSubmitOutcome => ({ done: true, kept: true, answer: { commandId: answer.commandId, appName: answer.appName, command: answer.command, state: 'answered', response: { responseType: 'ephemeral', text, shareable: false } } });
const sendRowOf = ({ kind, appId, appName, key, name, avatarUrl }: ShortcutRow): FormSend['row'] => ({ kind, appId, appName, key, name, ...(avatarUrl ? { avatarUrl } : {}) });
/** What the person hears when the send did not end in front of them, and when the queue looks at it. `null`: it ended. */
function leftBehind(reply: FormSubmitReply): { text: string; afterMs: number } | null {
  if (reply.ok) return reply.outcome.outcome === 'pending' || reply.outcome.outcome === 'failed' ? { text: SAVING_LINE, afterMs: CHECK_AGAIN_MS } : null;
  if (gotNoAnswer(reply)) return { text: KEPT_LINE, afterMs: 0 };
  return willPass(reply) ? { text: SAVING_LINE, afterMs: (reply.retryAfterS ?? 0) * MS_PER_S } : null;
}

export class FormDesk<F> {
  private readonly forms = new Map<string, Open>();
  /** Asked, and the app answers later by the socket. */
  private readonly late = new Map<string, Asked>();
  private readonly asking = new Set<string>();
  private readonly now: () => number;
  private readonly wait: (ms: number) => Promise<void>;

  constructor(private readonly deps: FormDeskDeps<F>) {
    this.now = deps.now ?? Date.now;
    this.wait = deps.wait ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  readonly handles = (commandId: string): boolean => this.forms.has(commandId);
  private within<T>(task: Promise<T>, ms: number): Promise<T | null> {
    return Promise.race([task, this.wait(ms).then(() => null)]);
  }
  private readCopy(key: string): Promise<SavedForm | null> {
    return this.deps.vault.readCopy(key).catch(() => null);
  }
  private writeCopy(key: string, copy: SavedForm): Promise<void> {
    return this.deps.vault.writeCopy(key, copy).catch(() => undefined);
  }
  private keepForm(commandId: string, { scope, row, sendKey, values }: Asked, offline: boolean): Open {
    const form: Open = { sendKey, scope, row, ...(values ? { placeValues: values } : {}), copyKey: formCopyKey(scope, row), offline, shots: new Map(), queued: false };
    this.forms.set(commandId, form);
    return form;
  }

  /** The form with network, or its copy when there is none or it takes too long. */
  async open(scope: CommandScope, row: ShortcutRow, values?: ShortcutValues): Promise<WireReply<CommandOutcome>> {
    const { wire, newKey } = this.deps;
    const asked: Asked = { scope, row, sendKey: newKey(), ...(values ? { values } : {}) };
    // Opened from a place that fills part of it, the copy is the same form without what the place answers (`placedCopy`).
    const placed = values ? await this.readCopy(placedCopyKey(scope, row, values)) : null;
    const copy = placed ?? (await this.readCopy(formCopyKey(scope, row)));
    if (copy && !wire.online()) return this.openCopy(asked, copy);
    const reply = await wire.open(scope, row, values, asked.sendKey, copy ? OPEN_LIMIT_MS : undefined);
    if (reply.ok) return this.opened(asked, reply.data, copy);
    if (copy && isAway(reply)) return this.openCopy(asked, copy);
    return gotNoAnswer(reply) ? { ...reply, message: NO_COPY_LINE } : reply;
  }
  private openCopy(asked: Asked, copy: SavedForm): WireReply<CommandOutcome> {
    const commandId = offlineRunId(asked.sendKey);
    this.keepForm(commandId, asked, true);
    return { ok: true, data: outcomeOf(asked.row, commandId, placedCopy(copy, asked.values, this.now())) };
  }
  private async opened(asked: Asked, data: CommandOutcome, before: SavedForm | null): Promise<WireReply<CommandOutcome>> {
    const response = formIn(data);
    if (data.outcome === 'pending') this.late.set(data.commandId, asked);
    if (response) {
      this.keepForm(data.commandId, asked, false);
      await this.renewCopy(asked, response, before);
    }
    return { ok: true, data };
  }
  /** The new copy keeps the lists of each company already saved. */
  private async renewCopy({ scope, row, values }: Asked, response: CommandResponse, before: SavedForm | null): Promise<void> {
    // From a place, the form as that place opens it: without what it answers, and with its own lists.
    if (values) await this.writeCopy(placedCopyKey(scope, row, values), { savedAt: this.now(), appId: row.appId, appName: row.appName, response, variants: {} });
    else await this.writeCopy(formCopyKey(scope, row), { savedAt: this.now(), appId: row.appId, appName: row.appName, response, variants: before?.variants ?? {} });
  }

  /** The app answered later, by the socket: the form belongs to the action that asked for it, with its key. */
  async adopt(commandId: string, response: CommandResponse): Promise<void> {
    const asked = this.late.get(commandId);
    if (!asked || !response.form || this.forms.has(commandId)) return;
    this.late.delete(commandId);
    this.keepForm(commandId, asked, false);
    await this.renewCopy(asked, response, await this.readCopy(formCopyKey(asked.scope, asked.row)));
  }

  /** The lists of the answer just picked: from the app, or the ones saved for that same answer. `null`: there are none. */
  async refresh(answer: EphemeralAnswer, draft: FormValues): Promise<CommandOutcome | null> {
    const form = this.forms.get(answer.commandId);
    if (!form || !answer.response?.form) return null;
    const key = variantKey(formFields(answer.response.form), draft);
    const asked = form.offline || !this.deps.wire.online() ? 'away' : await this.askAgain(form, answer.commandId, draft, key);
    return asked === 'away' ? this.savedVariant(form, answer.commandId, key) : asked;
  }
  private async askAgain(form: Open, commandId: string, draft: FormValues, key: string | null): Promise<CommandOutcome | null | 'away'> {
    const reply = await this.deps.wire.refresh(form.scope, commandId, draft, REFRESH_LIMIT_MS);
    if (!reply.ok) return isAway(reply) || willPass(reply) ? 'away' : null;
    const response = formIn(reply.data);
    if (response && key && !form.placeValues) {
      const copy = await this.readCopy(form.copyKey);
      if (copy) await this.writeCopy(form.copyKey, { ...copy, variants: { ...copy.variants, [key]: response } });
    }
    return reply.data;
  }
  private async savedVariant(form: Open, commandId: string, key: string | null): Promise<CommandOutcome | null> {
    const copy = key ? await this.readCopy(form.copyKey) : null;
    const saved = copy?.variants[key ?? ''];
    return copy && saved ? outcomeOf(form.row, commandId, openedCopy(copy, saved, this.now())) : null;
  }

  /** On disk first; it goes up meanwhile. Only what the server refuses (too heavy, not a photo) comes back to the person. */
  async keepPhoto(commandId: string, file: F, fields: PhotoFields): Promise<FormPhotoUpload> {
    const form = this.forms.get(commandId);
    if (!form) return { ok: false, message: 'Ese formulario ya se cerró.' };
    const { vault, wire } = this.deps;
    const taken = datedFields(fields, new Date(this.now()).toISOString());
    const shot: Shot = { file: await vault.keepFile(file), fields: taken, upload: null };
    const id = localPhotoId(shot.file.key);
    form.shots.set(id, shot);
    if (form.offline || !wire.online()) return { ok: true, fileId: id };
    shot.upload = wire.upload(form.scope, commandId, shot.file, shot.fields).catch((): FormPhotoUpload => ({ ok: false, message: '' }));
    const early = await this.within(shot.upload, PHOTO_WAIT_MS);
    if (!early || !refusedByServer(early)) return { ok: true, fileId: id };
    form.shots.delete(id);
    await vault.dropFiles([shot.file]);
    return early;
  }

  /** The server's id of a photo, once it is up: to read what it says. `null`: it did not go up in time. */
  async uploadedId(commandId: string, id: string): Promise<string | null> {
    if (!isLocalPhoto(id)) return id;
    const upload = this.forms.get(commandId)?.shots.get(id)?.upload;
    const reply = upload ? await this.within(upload, READ_WAIT_MS) : null;
    return reply?.ok ? reply.fileId : null;
  }
  /** Every photo of these values up, by its server id; `null` when one is still only on the phone. */
  private async sentPhotos(form: Open, ids: readonly string[]): Promise<Record<string, string> | null> {
    if (form.offline || !this.deps.wire.online()) return null;
    const all = Promise.all(ids.map(async (id) => [id, await (form.shots.get(id)?.upload ?? null)] as const));
    const replies = await this.within(all, SEND_PHOTO_WAIT_MS);
    if (!replies || replies.some(([, reply]) => !reply?.ok)) return null;
    return Object.fromEntries(replies.map(([id, reply]) => [id, (reply as { fileId: string }).fileId]));
  }

  /** The tap on «Registrar». */
  async submit(answer: EphemeralAnswer, values: FormValues): Promise<FormSubmitOutcome> {
    const form = this.forms.get(answer.commandId);
    const formId = answer.response?.form?.id;
    if (!form || !formId) return NO_FORM;
    const ids = localPhotosOf(values);
    await this.deps.queue.add(this.jobOf(form, formId, values, ids));
    form.queued = true;
    const photoIds = await this.sentPhotos(form, ids);
    const reply: FormSubmitReply = photoIds ? await this.deps.wire.submit(form.scope, answer.commandId, withPhotoIds(values, photoIds)) : { ok: false };
    const left = leftBehind(reply);
    if (left) {
      await this.leave(answer.commandId, form, ids, left.afterMs);
      return keptOutcome(answer, left.text);
    }
    await this.deps.queue.drop(form.sendKey);
    form.queued = false;
    const outcome = formSubmitOutcome(reply, answer.command);
    if (outcome.done) await this.close(answer.commandId);
    return outcome;
  }
  private jobOf(form: Open, formId: string, values: FormValues, ids: readonly string[]): FieldJob {
    const shots = ids.flatMap((id) => form.shots.get(id) ?? []);
    const send: FormSend = { scope: form.scope, row: sendRowOf(form.row), formId, values, ...(form.placeValues ? { placeValues: form.placeValues } : {}), doneAt: form.doneAt ?? new Date(this.now()).toISOString(), photos: Object.fromEntries(shots.map((shot) => [shot.file.key, shot.fields])) };
    return newFormJob(form.sendKey, send, shots.map((shot) => shot.file), this.now(), HELD_MS);
  }
  /** The queue finishes it; the photos taken and then removed go. */
  private async leave(commandId: string, form: Open, ids: readonly string[], afterMs: number): Promise<void> {
    await this.deps.queue.release(form.sendKey, afterMs);
    this.forms.delete(commandId);
    await this.deps.vault.dropFiles([...form.shots].filter(([id]) => !ids.includes(id)).map(([, shot]) => shot.file));
  }

  /** The form left the screen: what it did not send is deleted. */
  async close(commandId: string): Promise<void> {
    const form = this.forms.get(commandId);
    if (!form || form.queued) return;
    this.forms.delete(commandId);
    await this.deps.vault.dropFiles([...form.shots.values()].map((shot) => shot.file));
  }

  /** A refused send back on its form, with what was written and its photos: «Corregir». */
  async reopen(job: FieldJob): Promise<{ answer: EphemeralAnswer; values: FormValues; files: Record<string, FieldJobFile> } | null> {
    const { scope, row, values, doneAt, photos, placeValues } = job.payload as FormSend;
    const copy = await this.readCopy(formCopyKey(scope, row));
    if (!copy?.response.form) return null;
    const key = variantKey(formFields(copy.response.form), values);
    const response = (key && copy.variants[key]) || copy.response;
    const commandId = offlineRunId(job.key);
    const form = this.keepForm(commandId, { scope, row, sendKey: job.key, ...(placeValues ? { values: placeValues } : {}) }, true);
    job.files.forEach((file) => form.shots.set(localPhotoId(file.key), { file, fields: photos[file.key] ?? {}, upload: null }));
    form.queued = true;
    form.doneAt = doneAt;
    const answer: EphemeralAnswer = { commandId, appName: row.appName, command: '', action: row.name, ...(row.avatarUrl ? { avatarUrl: row.avatarUrl } : {}), row, state: 'form', response, ...(job.refusal ? { errors: { _: job.refusal } } : {}) };
    return { answer, values, files: Object.fromEntries(job.files.map((file) => [localPhotoId(file.key), file])) };
  }

  /** With network, the forms this place offers stay on the phone; asked again once the copy is old. Never throws. */
  async prepare(scope: CommandScope, rows: readonly ShortcutRow[]): Promise<void> {
    if (!this.deps.wire.online()) return;
    const old: ShortcutRow[] = [];
    for (const row of rows.filter(worksOffline)) {
      const key = formCopyKey(scope, row);
      if (this.asking.has(key) || !copyIsOld(await this.readCopy(key), this.now())) continue;
      this.asking.add(key);
      old.push(row);
    }
    for (const appId of new Set(old.map((row) => row.appId))) await this.prepareApp(scope, appId, old.filter((row) => row.appId === appId));
  }
  private async prepareApp(scope: CommandScope, appId: string, rows: readonly ShortcutRow[]): Promise<void> {
    const prepared = await this.deps.wire.prepare(scope, appId, rows.map((row) => row.key)).catch(() => null);
    for (const one of prepared ?? []) {
      const row = rows.find((candidate) => candidate.key === one.shortcut);
      if (!row || !one.response.form) continue;
      const key = formCopyKey(scope, row);
      await this.writeCopy(key, copyOfPrepared(row, one, await this.readCopy(key), this.now()));
      this.asking.delete(key);
    }
    // Nobody answered: the next time this place is opened asks again.
    if (!prepared) rows.forEach((row) => this.asking.delete(formCopyKey(scope, row)));
  }
}
