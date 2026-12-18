import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { formFields, LEDGER_ACTIONS, LedgerDesk, placedActionRow, serviceValuesOf, type EphemeralAnswer, type LedgerKind, type LedgerPorts, type LedgerRun, type ShortcutRow } from '@lilachat/shared';
import { spaceCommands } from '../../../chat/commands/commandsApi';
import { useAppAnswers } from '../../../chat/commands/useAppAnswers';

/** How long Portal's form may take to come, by the request or by the socket. */
const LATE_FORM_MS = 20_000;
const FORM_POLL_MS = 60;

type Rows = Partial<Record<LedgerKind, ShortcutRow>>;

/** The rows of the payment and of the expense this person may run from the space; read once when the chat opens. */
function useLedgerRows(jwt: string, spaceId: string): Rows | null {
  const [rows, setRows] = useState<Rows | null>(null);
  useEffect(() => {
    let alive = true;
    void spaceCommands(jwt, spaceId, 'space').then((result) => {
      if (!alive) return;
      const groups = result.ok ? (result.data.groups ?? []) : [];
      setRows({ payment: placedActionRow(groups, LEDGER_ACTIONS.payment), expense: placedActionRow(groups, LEDGER_ACTIONS.expense) });
    });
    return () => {
      alive = false;
    };
  }, [jwt, spaceId]);
  return rows;
}

export type LedgerChatProps = { jwt: string; spaceId: string; serviceId: string; /** After a registration: the figures are asked again. */ onSaved: () => void };

/**
 * Obrix in a service's «Cuenta» on the web (José 18/12): the desk of `@lilachat/shared` with Portal's own forms behind it.
 * The forms run from the space, so their answers are private («Solo tú lo ves»), as the payment's button always was.
 */
export function useLedgerChat({ jwt, spaceId, serviceId, onSaved }: LedgerChatProps) {
  const rows = useLedgerRows(jwt, spaceId);
  const scope = useMemo(() => ({ workspaceId: spaceId }), [spaceId]);
  const answers = useAppAnswers({ jwt, scope });
  // The desk holds one set of ports for its whole life; these always point at the latest.
  const latest = useRef({ rows, answers, onSaved });
  latest.current = { rows, answers, onSaved };

  const desk = useMemo(() => {
    /** The form Portal answered for the action just run: at once, or a moment later by the socket. */
    const formAfter = async (before: ReadonlySet<string>): Promise<EphemeralAnswer | null> => {
      const since = Date.now();
      while (Date.now() - since < LATE_FORM_MS) {
        const fresh = latest.current.answers.answers.filter((answer) => !before.has(answer.commandId) && answer.state !== 'pending');
        const form = fresh.find((answer) => answer.state === 'form');
        if (form) return form;
        if (fresh.some((answer) => answer.state === 'failed')) return null;
        await new Promise((resolve) => setTimeout(resolve, FORM_POLL_MS));
      }
      return null;
    };
    const runOf = (answer: EphemeralAnswer): LedgerRun<File> | null => {
      const form = answer.response?.form;
      if (!form) return null;
      const id = answer.commandId;
      return {
        fields: formFields(form),
        upload: async (file) => latest.current.answers.uploadPhoto(id, file),
        read: async (fileId) => {
          const proposal = await latest.current.answers.readPhoto(id, fileId);
          return proposal?.kind === 'voucher' ? proposal.voucher : null;
        },
        submit: async (values) => {
          const sent = await latest.current.answers.submitForm(answer, values);
          return sent.done ? { done: true, ...(sent.kept ? { kept: true as const } : {}) } : { done: false, errors: sent.errors, ...(sent.message ? { message: sent.message } : {}) };
        },
        showForm: () => latest.current.answers.showForm(id),
        close: () => latest.current.answers.dismiss(id),
      };
    };
    /**
     * The form of one kind with the service filled in, run as the payment's button runs it (so a form that also works
     * without signal still does). Its dialog is not opened: it is only used, and opens when Obrix cannot fill it.
     */
    const open = async (kind: LedgerKind): Promise<LedgerRun<File> | null> => {
      const { rows: known, answers: mine } = latest.current;
      const row = known?.[kind];
      if (!row) return null;
      const before = new Set(mine.answers.map((answer) => answer.commandId));
      if (!(await mine.runAction(row, serviceValuesOf(serviceId)))) return null;
      const answer = await formAfter(before);
      latest.current.answers.showForm(null);
      return answer ? runOf(answer) : null;
    };
    const ports: LedgerPorts<File> = { now: () => new Date(), serviceId, open, saved: () => latest.current.onSaved() };
    return new LedgerDesk<File>(ports);
  }, [serviceId]);

  // Leaving the screen, or changing service: what was left open goes.
  useEffect(() => () => desk.close(), [desk]);
  const view = useSyncExternalStore(desk.subscribe, desk.now);
  // Portal's own cards (the payment registered, who did it); the open forms are not drawn here.
  const cards = answers.answers.filter((answer) => answer.state !== 'form' && answer.state !== 'pending');
  return { desk, view, rows, answers, cards };
}

/** Whether this person may run any of the two: without one the chat is not drawn. */
export const hasAction = (rows: Rows | null): boolean => Boolean(rows?.payment || rows?.expense);
