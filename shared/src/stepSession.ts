import { formFields, initialValues, validateFormValues, type AppForm, type FormField, type FormValues } from './appForms.js';
import { draftValues, keptAfterRefresh } from './appFormOptions.js';
import type { FormSubmitOutcome } from './appActions.js';
import { withReading, type VoucherReading } from './photoReadings.js';
import { pdfProblem } from './formExtras.js';
import { cleanAmount, listsAreStale, type FormFileInfo, type ReadingPhase } from './stepAnswers.js';
import { answerStep, currentStep, goBack, openStep, openStepOfErrors, STEPS_START, stepErrorsOf, stepFormOf, stepsOf, type FormStep, type StepState } from './stepForms.js';

/** A photo or a file of the form; `fileId` is null while it goes up. */
export type StepShot = { key: string; uri: string; mime: string; name?: string; fileId: string | null };
/** What was just picked; `size` in bytes when the device says it. */
export type StepFile = Pick<StepShot, 'uri' | 'mime' | 'name'> & { size?: number };
export type PhotoProposal = { kind: 'voucher'; voucher: VoucherReading } | { kind: 'tape'; levelCm: number } | null;
type PhotoField = Extract<FormField, { kind: 'photo' }>;
type UploadReply = { ok: true; fileId: string } | { ok: false; message: string };
type Prepared = { values: FormValues } | { errors: Record<string, string> };

export type StepSessionState = StepState & {
  errors: Record<string, string>;
  /** What the whole form is told, by the button. */
  message: string;
  sending: boolean;
  shots: Readonly<Record<string, readonly StepShot[]>>;
  reading: ReadingPhase;
  /** The fields a reading left blank: «no se leyó». */
  missed: readonly string[];
  /** The voucher read is not in soles. */
  dollars: boolean;
  /** How the day goes is believed until the app refuses a mark: the person may have signed somewhere else. */
  trustsDay: boolean;
  /** The lists that depend on another answer. */
  lists: 'ready' | 'loading' | 'failed';
};

/** Uploading and a quick answer are not «Leyendo…». */
export const READING_SHOWN_AFTER_MS = 1200;
const SEND_FAILED = 'No se pudo enviar. Inténtalo de nuevo.';
const omit = <T>(record: Readonly<Record<string, T>>, names: readonly string[]): Record<string, T> => Object.fromEntries(Object.entries(record).filter(([name]) => !names.includes(name)));

/**
 * What one open form holds while it is filled, apart from the screen that draws it (José 16/12): turning the phone
 * mounts another screen, and an upload or a reading in course ends here all the same. The app and the web subscribe.
 */
export class StepSession {
  state: StepSessionState;
  fields: FormField[];
  steps: FormStep[];
  private offered: FormValues;
  private readonly listeners = new Set<() => void>();
  /** The last reading asked for: an older one, or one the person did not wait for, changes nothing. */
  private readingTurn = 0;
  private refreshTurn = 0;
  private shotCount = 0;

  constructor(public form: AppForm, private readonly now: () => Date = () => new Date(), values?: FormValues) {
    this.fields = formFields(form);
    this.steps = this.stepsNow();
    this.offered = initialValues(this.fields, now());
    this.state = { ...STEPS_START, values: { ...this.offered, ...values }, errors: {}, message: '', sending: false, shots: {}, reading: null, missed: [], dollars: false, trustsDay: true, lists: 'ready' };
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly snapshot = (): StepSessionState => this.state;

  private stepsNow(): FormStep[] {
    const preset = stepFormOf(this.form);
    return preset ? stepsOf(preset, this.fields) : [];
  }
  private update(next: Partial<StepSessionState>): void {
    this.state = { ...this.state, ...next };
    for (const listener of [...this.listeners]) listener();
  }

  current(): FormStep | null {
    return currentStep(this.steps, this.state);
  }

  /** A send that came back to be fixed: its answers and photos are in place, to be looked at from the review. */
  restore(values: FormValues, shots: Readonly<Record<string, Omit<StepShot, 'key' | 'fileId'>>>): void {
    const list = (value: unknown): StepShot[] => (Array.isArray(value) ? value : [value]).flatMap((id) => (typeof id === 'string' && shots[id] ? [{ ...shots[id], key: `shot-${(this.shotCount += 1)}`, fileId: id }] : []));
    const photos = this.fields.filter((field) => field.kind === 'photo').map((field) => [field.name, list(values[field.name])] as const);
    this.update({ values: { ...this.state.values, ...values }, shots: Object.fromEntries(photos), confirmed: this.steps.filter((step) => !step.waiting).map((step) => step.key) });
  }

  /** The app sent the form again: what was written stays while it is still offered. */
  setForm(form: AppForm): void {
    if (form === this.form) return;
    const before = this.offered;
    this.form = form;
    this.fields = formFields(form);
    this.steps = this.stepsNow();
    this.offered = initialValues(this.fields, this.now());
    this.update({ values: { ...this.offered, ...keptAfterRefresh(this.fields, this.state.values, before) }, lists: 'ready', trustsDay: true });
  }

  /** What is typed: nothing moves until it is confirmed. */
  type(values: FormValues): void {
    const names = Object.keys(values);
    this.stopReadingOf(names);
    this.update({ values: { ...this.state.values, ...values }, errors: omit(this.state.errors, names), missed: this.state.missed.filter((name) => !names.includes(name)), message: '' });
  }

  /** A tap that answers: it moves on by itself. */
  answer(step: FormStep, values: FormValues): void {
    const next = answerStep(this.steps, this.state, step, values);
    this.update({ ...next, errors: {}, message: '', ...(listsAreStale(this.fields, next.values) ? { lists: 'loading' as const } : {}) });
  }

  /** «Continuar»: with something missing it stays and says what. */
  confirm(step: FormStep): void {
    const values = step.look === 'card' ? this.withCleanAmount(step) : this.state.values;
    const errors = stepErrorsOf(step, values);
    if (Object.keys(errors).length) return this.update({ errors });
    this.answer(step, Object.fromEntries(step.fields.filter((field) => step.look !== 'target' || values[field.name]).map((field) => [field.name, values[field.name]])));
  }
  private withCleanAmount(step: FormStep): FormValues {
    const amount = step.fields.find((field) => field.kind === 'number');
    const typed = amount && this.state.values[amount.name];
    return amount && typeof typed === 'string' ? { ...this.state.values, [amount.name]: cleanAmount(typed) } : this.state.values;
  }

  open(key: string): void {
    this.update({ ...openStep(this.state, key), message: '' });
  }
  /** One question up; false from the first one: there is nowhere to go but out. */
  back(): boolean {
    const before = goBack(this.steps, this.state);
    if (before) this.update({ ...before, errors: {}, message: '' });
    return before !== null;
  }
  /** Something the person wrote or took: leaving asks first. */
  isTouched(): boolean {
    return this.state.confirmed.length > 0 || Object.values(this.state.shots).some((list) => list.length > 0) || Object.entries(this.state.values).some(([name, value]) => value !== undefined && value !== '' && value !== this.offered[name]);
  }

  /** The files taken here, by the id that travels in the form. */
  files(): Record<string, FormFileInfo> {
    return Object.fromEntries(Object.values(this.state.shots).flat().flatMap((shot) => (shot.fileId ? [[shot.fileId, { mime: shot.mime, ...(shot.name ? { name: shot.name } : {}) }]] : [])));
  }

  /** A photo goes up as soon as it is taken; the first one of a step that reads it proposes its answer. */
  async addShot(name: string, { size, ...file }: StepFile, upload: () => Promise<UploadReply>, read: (fileId: string) => Promise<PhotoProposal>): Promise<void> {
    const field = this.fields.find((one) => one.name === name);
    if (field?.kind !== 'photo') return;
    const problem = pdfProblem({ mime: file.mime, size });
    if (problem) return this.update({ errors: { ...this.state.errors, [name]: problem } });
    const kept = this.keptShots(field);
    const shot: StepShot = { ...file, key: `shot-${(this.shotCount += 1)}`, fileId: null };
    const step = this.steps.find((one) => one.fields.includes(field));
    const reads = kept.length === 0 && (step?.look === 'gauge' || step?.look === 'voucher');
    const turn = reads ? this.startReading() : this.readingTurn;
    this.update({ shots: { ...this.state.shots, [name]: [...kept, shot] }, errors: omit(this.state.errors, [name]), message: '' });
    const reply = await upload().catch((): UploadReply => ({ ok: false, message: 'No se pudo subir la foto.' }));
    const fileId = this.settleShot(field, shot.key, reply);
    if (fileId === null && reads && turn === this.readingTurn) this.update({ reading: null });
    if (fileId === null || !reads || !step) return;
    const proposal = turn === this.readingTurn ? await read(fileId).catch(() => null) : null;
    if (turn === this.readingTurn) this.propose(step, proposal);
  }
  /** A new photo joins the others, or takes the place of the only one. */
  private keptShots(field: PhotoField): readonly StepShot[] {
    return field.multiple ? (this.state.shots[field.name] ?? []) : [];
  }
  private startReading(): number {
    const turn = (this.readingTurn += 1);
    this.update({ reading: 'waiting', missed: [], dollars: false });
    // A reading that is off answers at once: nothing is announced for it.
    setTimeout(() => {
      if (turn === this.readingTurn && this.state.reading === 'waiting') this.update({ reading: 'reading' });
    }, READING_SHOWN_AFTER_MS);
    return turn;
  }
  /** What the person writes while the photo is read stays: the late reading no longer counts. */
  private stopReadingOf(names: readonly string[]): void {
    const { reading } = this.state;
    if (reading !== 'waiting' && reading !== 'reading') return;
    const step = this.steps.find((one) => one.look === 'gauge' && one.fields.some((field) => field.kind === 'number' && names.includes(field.name)));
    if (!step) return;
    this.readingTurn += 1;
    this.state = { ...this.state, reading: null };
  }
  /** The photo that went up gets its id; the one that did not leaves and says why. `null`: there is nothing to read. */
  private settleShot(field: PhotoField, key: string, reply: UploadReply): string | null {
    const shots = this.state.shots[field.name] ?? [];
    if (!shots.some((shot) => shot.key === key)) return null;
    if (reply.ok) {
      this.setShots(field.name, shots.map((shot) => (shot.key === key ? { ...shot, fileId: reply.fileId } : shot)), field.multiple);
      return reply.fileId;
    }
    this.setShots(field.name, shots.filter((shot) => shot.key !== key), field.multiple);
    this.update({ errors: { ...this.state.errors, [field.name]: reply.message } });
    return null;
  }
  private setShots(name: string, list: readonly StepShot[], multiple: boolean): void {
    const ids = list.flatMap((shot) => (shot.fileId ? [shot.fileId] : []));
    this.update({ shots: { ...this.state.shots, [name]: list }, values: { ...this.state.values, [name]: multiple ? (ids.length ? ids : undefined) : ids[0] } });
  }
  private propose(step: FormStep, proposal: PhotoProposal): void {
    if (step.look === 'gauge') {
      const level = step.fields.find((field) => field.kind === 'number');
      const read = proposal?.kind === 'tape' && level;
      return this.update({ reading: read ? 'read' : null, ...(read ? { values: { ...this.state.values, [level.name]: String(proposal.levelCm) } } : {}) });
    }
    const card = this.steps.find((one) => one.look === 'card');
    const filled = card && proposal?.kind === 'voucher' ? withReading(card, proposal.voucher) : null;
    this.update({ reading: filled ? 'read' : null, missed: filled?.missed ?? [], dollars: filled !== null && proposal?.kind === 'voucher' && proposal.voucher.dollars === true, ...(filled ? { values: { ...this.state.values, ...filled.values } } : {}) });
    this.answer(step, Object.fromEntries(step.fields.map((field) => [field.name, this.state.values[field.name]])));
    // What was just read is looked at, even when it had been confirmed with another voucher.
    if (card && filled) this.open(card.key);
  }
  /** «Escribirlo yo»: the reading goes on without anybody waiting for it. */
  skipReading(): void {
    this.readingTurn += 1;
    const step = this.current();
    // The voucher is already up: its data is written by hand. A dipstick stays on its question.
    if (step?.look === 'voucher' && step.fields.every((field) => this.state.values[field.name])) return this.propose(step, null);
    this.update({ reading: null });
  }
  removeShot(name: string, key: string): void {
    const field = this.fields.find((one) => one.name === name);
    const list = (this.state.shots[name] ?? []).filter((shot) => shot.key !== key);
    this.setShots(name, list, field?.kind === 'photo' && field.multiple);
    const step = this.steps.find((one) => one.fields.some((own) => own.name === name));
    const level = step?.look === 'gauge' && !list.length ? step.fields.find((own) => own.kind === 'number') : undefined;
    if (!list.length) this.readingTurn += 1;
    this.update({ ...(list.length ? {} : { reading: null }), ...(level ? { values: { ...this.state.values, [level.name]: undefined } } : {}), ...(step ? { editing: step.key } : {}) });
  }

  /** Asks the app for the lists of the answer just picked; without them, «failed» until it is asked again. */
  async refreshIfStale(refresh: ((draft: FormValues) => Promise<void>) | undefined): Promise<void> {
    if (!refresh || !listsAreStale(this.fields, this.state.values)) {
      if (this.state.lists !== 'ready') this.update({ lists: refresh ? 'ready' : 'failed' });
      return;
    }
    const turn = (this.refreshTurn += 1);
    this.update({ lists: 'loading' });
    await refresh(draftValues(this.fields, this.state.values)).catch(() => undefined);
    if (turn === this.refreshTurn && listsAreStale(this.fields, this.state.values)) this.update({ lists: 'failed' });
  }

  /** What the app refused, here or later by the socket. */
  refuse(errors: Record<string, string>, message = ''): void {
    this.update({ ...openStepOfErrors(this.steps, this.state, errors), errors: omit(errors, ['_']), message: errors._ ?? message, trustsDay: false });
  }

  async send(deps: { submit: (values: FormValues) => Promise<FormSubmitOutcome>; placeholders?: (values: FormValues) => FormValues; prepare?: (values: FormValues) => Promise<Prepared> }): Promise<boolean> {
    if (this.state.sending) return false;
    const checked = validateFormValues(this.fields, deps.placeholders?.(this.state.values) ?? this.state.values);
    if (!checked.ok) {
      this.refuse(checked.errors);
      return false;
    }
    this.update({ sending: true, message: '', errors: {} });
    try {
      const prepared = (await deps.prepare?.(this.state.values)) ?? { values: this.state.values };
      if ('errors' in prepared) {
        this.refuse(prepared.errors);
        return false;
      }
      const outcome = await deps.submit(prepared.values);
      if (!outcome.done && !outcome.waiting) this.refuse(outcome.errors, outcome.message ?? '');
      return outcome.done;
    } catch {
      this.update({ message: SEND_FAILED });
      return false;
    } finally {
      this.update({ sending: false });
    }
  }
}
