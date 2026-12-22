import { formFields } from './appForms.js';
import type { FormValues } from './appForms.js';
import { placedActionRow, serviceValuesOf, type FormSubmitOutcome, type ShortcutRow, type ShortcutValues } from './appActions.js';
import type { CommandGroup, EphemeralAnswer } from './botCommands.js';
import { LedgerDesk, type LedgerPorts, type LedgerRun, type LedgerTurn } from './ledgerDesk.js';
import { isOfflineRun } from './formSends.js';
import { LEDGER_ACTIONS, SERVICE_EXPENSE_ACTION } from './ledgerForm.js';
import type { LedgerKind, LedgerLine } from './ledgerTalk.js';
import type { FormPhotoUpload } from './reportQueue.js';
import type { PhotoProposal } from './stepSession.js';
import type { LilaAnswer, TalkPorts } from './talkWithLila.js';

/** How long Portal's form may take to come, by the request or by the socket. */
const LATE_FORM_MS = 20_000;
const FORM_POLL_MS = 60;
/** An action that did not run paints its failed line on the next render. */
const REFUSAL_PAINT_MS = 1500;

/** What the chat of «Cuenta» needs of the answers of a place (`useAppAnswers` on the web and in the app). `F` is a photo as the platform holds it. */
export type LedgerAnswers<F> = {
  answers: readonly EphemeralAnswer[];
  runAction: (row: ShortcutRow, values?: ShortcutValues) => Promise<boolean>;
  uploadPhoto: (commandId: string, file: F) => Promise<FormPhotoUpload>;
  readPhoto: (commandId: string, fileId: string) => Promise<PhotoProposal>;
  submitForm: (answer: EphemeralAnswer, values: FormValues) => Promise<FormSubmitOutcome>;
  showForm: (commandId: string | null) => void;
  dismiss: (commandId: string) => void;
};
export type LedgerRows = Partial<Record<LedgerKind, ShortcutRow>>;
/** The rows of the payment and of the expense that this person may run from the space. */
export const ledgerRowsOf = (groups: readonly CommandGroup[]): LedgerRows => ({ payment: placedActionRow(groups, LEDGER_ACTIONS.payment), expense: placedActionRow(groups, SERVICE_EXPENSE_ACTION) ?? placedActionRow(groups, LEDGER_ACTIONS.expense) });
/** Whether this person may run any of the two: without one the chat is not drawn. */
export const hasLedgerAction = (rows: LedgerRows | null): boolean => Boolean(rows?.payment || rows?.expense);
/** What the desk reads each time it acts: the screen changes it on every render, the desk lives longer. */
export type LedgerLive<F> = { rows: LedgerRows | null; answers: LedgerAnswers<F>; onSaved: () => void };

/** The form Portal answered for the action just run: at once, or a moment later by the socket; or why it did not come. */
async function formAfter<F>(live: { current: LedgerLive<F> }, before: ReadonlySet<string>, waitMs: number): Promise<EphemeralAnswer | { refused: string; commandId: string } | null> {
  const since = Date.now();
  while (Date.now() - since < waitMs) {
    const fresh = live.current.answers.answers.filter((answer) => !before.has(answer.commandId) && answer.state !== 'pending');
    const form = fresh.find((answer) => answer.state === 'form');
    if (form) return form;
    const failed = fresh.find((answer) => answer.state === 'failed');
    if (failed) return { refused: failed.message ?? '', commandId: failed.commandId };
    await new Promise((resolve) => setTimeout(resolve, FORM_POLL_MS));
  }
  return null;
}

/** The open form of one answer as the desk uses it. */
function runOf<F>(live: { current: LedgerLive<F> }, answer: EphemeralAnswer): LedgerRun<F> | null {
  const form = answer.response?.form;
  if (!form) return null;
  const id = answer.commandId;
  return {
    fields: formFields(form),
    upload: (file) => live.current.answers.uploadPhoto(id, file),
    read: async (fileId) => {
      const proposal = await live.current.answers.readPhoto(id, fileId);
      return proposal?.kind === 'voucher' ? proposal.voucher : null;
    },
    submit: async (values) => {
      const sent = await live.current.answers.submitForm(answer, values);
      // Portal's confirmation stays as a card in the chat: a dialog over it would cover the conversation (and the voice).
      if (sent.done) live.current.answers.showForm(null);
      return sent.done ? { done: true, ...(sent.kept ? { kept: true as const } : {}) } : { done: false, errors: sent.errors, ...(sent.message ? { message: sent.message } : {}) };
    },
    showForm: () => live.current.answers.showForm(id),
    close: () => live.current.answers.dismiss(id),
    ...(isOfflineRun(id) ? { away: true } : {}),
  };
}

/**
 * The desk of «Cuenta» over the answers of a place: the form of one kind is run as the payment's button runs it (so a form
 * that also works without signal still does), with the service filled in. Its dialog is not opened: it is only used, and
 * opens when Obrix cannot fill it.
 */
export function ledgerDeskOf<F>(live: { current: LedgerLive<F> }, serviceId: string): LedgerDesk<F> {
  const open = async (kind: LedgerKind): Promise<LedgerRun<F> | null> => {
    const { rows, answers } = live.current;
    const row = rows?.[kind];
    if (!row) return null;
    const before = new Set(answers.answers.map((answer) => answer.commandId));
    const ran = await answers.runAction(row, serviceValuesOf(serviceId));
    // Not run: its failed line («Sin señal…») comes with the next paint.
    const answer = await formAfter(live, before, ran ? LATE_FORM_MS : REFUSAL_PAINT_MS);
    if (ran) live.current.answers.showForm(null);
    if (answer && 'refused' in answer) {
      // Obrix says it in the thread: the failed line does not stay under it.
      live.current.answers.dismiss(answer.commandId);
      if (answer.refused) throw new Error(answer.refused);
      return null;
    }
    return answer ? runOf(live, answer) : null;
  };
  const ports: LedgerPorts<F> = { now: () => new Date(), serviceId, open, saved: () => live.current.onSaved() };
  return new LedgerDesk<F>(ports);
}

/** What a turn of the desk says, as the conversation with Obrix takes it: her words, and the last line she says aloud. */
export const ledgerAnswerOf = (turn: LedgerTurn): LilaAnswer => {
  const last = turn.said.at(-1);
  return { commandId: '', text: turn.said.map((line) => line.text).join(' '), ...(last?.line ? { line: last.line } : {}) };
};

/**
 * The ports of the open microphone of «Cuenta»: what is heard goes to the desk, what Obrix answers is read aloud by `say`
 * (nothing to read: it is already done), and `closing` remembers that the person closed the conversation («eso es todo»).
 */
export function ledgerTalkPorts<N, F>(desk: LedgerDesk<F>, hear: TalkPorts<N>['hear'], say: (line: LedgerLine) => Promise<boolean>, closing: { current: boolean }): TalkPorts<N> {
  return {
    hear,
    ask: async (text) => {
      const turn = await desk.hear(text);
      closing.current = closing.current || turn.close;
      return ledgerAnswerOf(turn);
    },
    speak: (answer) => (answer.line ? say(answer.line) : Promise.resolve(true)),
    share: async () => false,
  };
}

type Hooks = {
  useEffect: (effect: () => void | (() => void), deps: readonly unknown[]) => void;
  useState: <T>(initial: T) => [T, (next: T) => void];
};

/** The same hooks in the app and the web: the rows this person may run from the space, and the seconds a task has taken. */
export function ledgerHooks(react: Hooks, spaceCommands: (jwt: string, spaceId: string, place: 'space') => Promise<{ ok: true; data: { groups?: readonly CommandGroup[] } } | { ok: false }>) {
  return {
    /** Read once when the chat opens. */
    useLedgerRows(jwt: string, spaceId: string): LedgerRows | null {
      const [rows, setRows] = react.useState<LedgerRows | null>(null);
      react.useEffect(() => {
        let alive = true;
        void spaceCommands(jwt, spaceId, 'space').then((result) => {
          if (alive) setRows(ledgerRowsOf(result.ok ? (result.data.groups ?? []) : []));
        });
        return () => {
          alive = false;
        };
      }, [jwt, spaceId]);
      return rows;
    },
    useSeconds(active: boolean): number {
      const [seconds, setSeconds] = react.useState(0);
      react.useEffect(() => {
        if (!active) return setSeconds(0);
        const since = Date.now();
        const timer = setInterval(() => setSeconds(Math.floor((Date.now() - since) / 1000)), 500);
        return () => clearInterval(timer);
      }, [active]);
      return seconds;
    },
  };
}
