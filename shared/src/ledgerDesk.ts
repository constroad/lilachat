import type { FormField, FormValues } from './appForms.js';
import { ledgerCardOf, type LedgerCard } from './ledgerCard.js';
import { ledgerProblemsOf, ledgerValuesOf } from './ledgerForm.js';
import { ledgerLineText, ledgerNext, NEW_LEDGER, type LedgerDraft, type LedgerEffect, type LedgerEvent, type LedgerKind, type LedgerLine, type LedgerPhase, type LedgerState } from './ledgerTalk.js';
import type { VoucherReading } from './photoReadings.js';

/**
 * «Cuenta» of a service with Obrix (José 18/12), the part between what is said and Portal's own forms: it opens the
 * form of the payment or of the expense with the service filled in, sends the voucher to it, asks what it says, and
 * writes only after a yes, with the form's own validation. The same on the web and in the app: the screen, the
 * camera, the microphone and the network come as ports. `F` is a file as the platform holds it.
 */
export type LedgerUpload = { ok: true; fileId: string } | { ok: false; message: string };
export type LedgerSubmit = { done: true; /** Kept on the phone: there is no signal. */ kept?: true } | { done: false; errors: Record<string, string>; message?: string };
/** One open form of Portal's action, for one kind. */
export type LedgerRun<F> = {
  fields: readonly FormField[];
  upload: (file: F) => Promise<LedgerUpload>;
  /** What the voucher says; `null` when it cannot be read (off, slow, unreadable): it is typed or said. */
  read: (fileId: string) => Promise<VoucherReading | null>;
  submit: (values: FormValues) => Promise<LedgerSubmit>;
  /** The real form, for what Obrix cannot fill. */
  showForm: () => void;
  /** Dismisses the form and what it left on screen. */
  close: () => void;
  /** Its copy on the phone, opened without signal: what is sent waits for the signal. */
  away?: boolean;
};
export type LedgerPorts<F> = {
  now: () => Date;
  /** The service of this screen: it is never asked. */
  serviceId: string;
  /** The form of that kind with the service filled in; `null` where the action is off or that person may not run it. */
  open: (kind: LedgerKind) => Promise<LedgerRun<F> | null>;
  /** After a registration: the screen asks its figures again. */
  saved: () => void;
};

export type LedgerLineView = { key: number; /** When it was said, in ms: the thread's time under a card. */ at: number; who: 'me' | 'obrix' | 'note'; text: string; /** What Obrix said, for her voice. */ line?: LedgerLine; /** The picture of a voucher sent. */ thumb?: string; /** The name of a PDF sent: it has no picture. */ doc?: string; /** What was written, as a card of the thread (not read aloud). */ card?: LedgerCard };
export type LedgerView = { lines: readonly LedgerLineView[]; phase: LedgerPhase; draft: LedgerDraft; /** Something is going up, being read or being saved. */ busy: boolean };
/** What a turn left: what Obrix said (to read aloud) and whether the person closed the conversation. */
export type LedgerTurn = { said: LedgerLineView[]; close: boolean };

const CONNECTION_LOST = 'Sin conexión. Revisa tu internet.';
const NO_FORM = 'No se pudo abrir el formulario.';
const AWAY_VOUCHER = 'Sin señal: la foto queda en el teléfono y se envía al volver la señal.';
const firstOf = (errors: Record<string, string>): string => Object.values(errors)[0] ?? '';

type Opened<F> = { run: LedgerRun<F>; fileId?: string };

export class LedgerDesk<F> {
  private view: LedgerView = { lines: [], phase: NEW_LEDGER.phase, draft: NEW_LEDGER.draft, busy: false };
  private state: LedgerState = NEW_LEDGER;
  private nextKey = 0;
  private file: F | null = null;
  private readonly runs = new Map<LedgerKind, Opened<F>>();
  private tail: Promise<unknown> = Promise.resolve();
  private readonly listeners = new Set<() => void>();

  constructor(private readonly ports: LedgerPorts<F>) {}

  subscribe = (listener: () => void): (() => void) => (this.listeners.add(listener), () => void this.listeners.delete(listener));
  now = (): LedgerView => this.view;
  private emit(change: Partial<LedgerView>): void {
    this.view = { ...this.view, ...change };
    this.listeners.forEach((listener) => listener());
  }
  private push(line: Omit<LedgerLineView, 'key' | 'at'>): LedgerLineView {
    const added = { key: this.nextKey++, at: this.ports.now().getTime(), ...line };
    this.emit({ lines: [...this.view.lines, added] });
    return added;
  }
  /** One thing at a time: a voucher read and a phrase said at once never cross. */
  private queue<T>(work: () => Promise<T>): Promise<T> {
    const next = this.tail.then(work, work);
    this.tail = next.catch(() => undefined);
    return next;
  }

  /** What was said or written. */
  hear(text: string): Promise<LedgerTurn> {
    return this.queue(async () => {
      this.push({ who: 'me', text });
      return this.apply({ t: 'heard', text });
    });
  }

  /** A voucher's photo: it goes up, it is read, and what it says is confirmed. `thumb` is how the screen draws it. */
  attach(file: F, thumb?: string): Promise<LedgerTurn> {
    return this.queue(async () => {
      this.push({ who: 'me', text: 'Voucher', ...(thumb ? { thumb } : {}) });
      this.emit({ busy: true });
      try {
        return await this.readVoucher(file);
      } finally {
        this.emit({ busy: false });
      }
    });
  }

  /**
   * One message, as a chat sends it (José 18/12, «mejor como un chat normal»): what was written or said and the photo go
   * together, the photo is read knowing what was said, and Obrix answers once.
   */
  send(message: { text?: string; file?: F; thumb?: string; doc?: string }): Promise<LedgerTurn> {
    const text = message.text?.trim() ?? '';
    const file = message.file;
    if (file === undefined) return text ? this.hear(text) : Promise.resolve({ said: [], close: false });
    return this.queue(async () => {
      this.push({ who: 'me', text: text || 'Voucher', ...(message.thumb ? { thumb: message.thumb } : {}), ...(message.doc ? { doc: message.doc } : {}) });
      const before = text ? await this.heardQuietly(text) : null;
      if (before) return before;
      this.emit({ busy: true });
      try {
        return await this.readVoucher(file);
      } finally {
        this.emit({ busy: false });
      }
    });
  }

  /** The words of a message with a photo: only the draft changes, the answer is the photo's. A yes or a goodbye still acts. */
  private async heardQuietly(text: string): Promise<LedgerTurn | null> {
    const step = ledgerNext(this.state, { t: 'heard', text }, this.ports.now());
    if (step.effects.some((effect) => effect.t !== 'say')) return this.apply({ t: 'heard', text });
    this.state = step.state;
    this.emit({ phase: step.state.phase, draft: step.state.draft });
    return null;
  }

  /** Leaves: the forms it opened are dismissed. */
  close(): void {
    this.runs.forEach(({ run }) => run.close());
    this.runs.clear();
    this.file = null;
  }

  /** The form of that kind; `null` where it is off; a message when it could not open (no signal and no copy on the phone). */
  private async ensure(kind: LedgerKind): Promise<Opened<F> | string | null> {
    const known = this.runs.get(kind);
    if (known) return known;
    const run = await this.ports.open(kind).catch((error: unknown) => (error instanceof Error && error.message ? error.message : null));
    if (!run || typeof run === 'string') return run;
    const opened = { run };
    this.runs.set(kind, opened);
    return opened;
  }

  /**
   * The voucher is read in the form of the kind it is for. While that is not known, in the expense's, which reads an invoice
   * and a transfer alike (José 18/12: read in the payment's, a fuel invoice gave nothing); where expenses are off, in the payment's.
   */
  private async readVoucher(file: F): Promise<LedgerTurn> {
    const kind = this.state.draft.kind ?? 'expense';
    const opened = (await this.ensure(kind)) ?? (this.state.draft.kind ? null : await this.ensure('payment'));
    if (typeof opened === 'string') return this.noted(opened);
    if (!opened) return this.apply({ t: 'unavailable', kind });
    const up = await opened.run.upload(file).catch((): LedgerUpload => ({ ok: false, message: CONNECTION_LOST }));
    if (!up.ok) return this.noted(up.message);
    this.file = file;
    opened.fileId = up.fileId;
    // Without signal the photo stays on the phone and nobody reads it: the amount is said, and it all leaves with the signal.
    if (opened.run.away) this.push({ who: 'note', text: AWAY_VOUCHER });
    const reading = opened.run.away ? null : await opened.run.read(up.fileId).catch(() => null);
    return this.apply({ t: 'voucher', reading });
  }

  /** Writes what the draft says, with the form's own rules; a refusal keeps everything for another «sí». */
  private async submit(draft: LedgerDraft): Promise<LedgerTurn> {
    const kind = draft.kind!;
    this.emit({ busy: true });
    try {
      const opened = await this.ensure(kind);
      if (!opened || typeof opened === 'string') return this.apply({ t: 'failed', message: opened || NO_FORM });
      const up = await this.voucherIn(opened);
      if (up) return this.apply({ t: 'failed', message: up });
      const values = ledgerValuesOf(opened.run.fields, draft, { photoIds: opened.fileId ? [opened.fileId] : [], serviceId: this.ports.serviceId }, this.ports.now());
      const problems = ledgerProblemsOf(opened.run.fields, values);
      if (Object.keys(problems).length) {
        opened.run.showForm();
        return this.apply({ t: 'failed', message: `${firstOf(problems)} Complétalo en el formulario.` });
      }
      const outcome = await opened.run.submit(values);
      if (outcome.done) return this.finish(kind, draft, outcome.kept);
      this.forget(kind);
      return this.apply({ t: 'failed', message: outcome.message || firstOf(outcome.errors) || 'Portal no lo aceptó.' });
    } catch {
      this.forget(kind);
      return this.apply({ t: 'failed', message: CONNECTION_LOST });
    } finally {
      this.emit({ busy: false });
    }
  }

  /** The voucher goes up to THIS form when it was read in the other one; a message when it cannot. */
  private async voucherIn(opened: Opened<F>): Promise<string | null> {
    if (opened.fileId !== undefined || this.file === null) return null;
    const up = await opened.run.upload(this.file).catch((): LedgerUpload => ({ ok: false, message: CONNECTION_LOST }));
    if (up.ok) opened.fileId = up.fileId;
    return up.ok ? null : up.message;
  }

  /** Written: its form already answered with Portal's card, which stays on screen; any other form left open goes. */
  private async finish(kind: LedgerKind, draft: LedgerDraft, kept?: true): Promise<LedgerTurn> {
    this.runs.delete(kind);
    this.close();
    this.ports.saved();
    const card = ledgerCardOf(draft, this.ports.now(), kept);
    if (card) this.push({ who: 'obrix', text: `${card.title} ${card.amount}`, card });
    return this.apply({ t: 'saved', ...(kept ? { kept } : {}) });
  }

  /** A line of the screen, not of Obrix: nothing is said aloud and the draft stays. */
  private noted(text: string): LedgerTurn {
    this.push({ who: 'note', text });
    return { said: [], close: false };
  }

  /** A form that was refused or lost is not used again: the next try opens another. */
  private forget(kind: LedgerKind): void {
    this.runs.get(kind)?.run.close();
    this.runs.delete(kind);
  }

  private async apply(event: LedgerEvent): Promise<LedgerTurn> {
    const step = ledgerNext(this.state, event, this.ports.now());
    this.state = step.state;
    this.emit({ phase: step.state.phase, draft: step.state.draft });
    // Dropped, or none left to be sent: the forms and the photo go.
    if (step.state.phase === 'idle') this.close();
    return this.run(step.effects);
  }

  private async run(effects: readonly LedgerEffect[]): Promise<LedgerTurn> {
    const turn: LedgerTurn = { said: [], close: false };
    for (const effect of effects) {
      if (effect.t === 'say') turn.said.push(this.push({ who: 'obrix', text: ledgerLineText(effect.line), line: effect.line }));
      if (effect.t === 'close') turn.close = true;
      if (effect.t === 'submit') {
        const written = await this.submit(effect.draft);
        turn.said.push(...written.said);
        turn.close = turn.close || written.close;
      }
    }
    return turn;
  }
}
