import { answerOfOutcome, giveUpPending, giveUpWaiting, markWaiting, PENDING_GIVE_UP_MS, replaceAnswer, WRITE_GIVE_UP_MS, type CommandOutcome, type EphemeralAnswer } from './botCommands.js';
import type { FormSubmitOutcome } from './appActions.js';

/**
 * What happens to the answers only I see after each step (`useAppAnswers` of the
 * app and of the web): a form sent, a form brought again, and an app that never
 * answers. No React and no network here.
 */
type Answers = readonly EphemeralAnswer[];

/** Answered: it takes the form's place. Answered later by `/respond`: the form stays with «Enviando…» until then. */
export function answersAfterSubmit(list: Answers, sent: EphemeralAnswer, outcome: FormSubmitOutcome): EphemeralAnswer[] {
  if (!outcome.done) return outcome.waiting ? markWaiting(list, sent.commandId) : [...list];
  const label = sent.action ? { action: sent.action } : {};
  // The next form (the code after the destination) still belongs to the same card.
  const card = sent.context ? { context: sent.context } : {};
  return replaceAnswer(list, sent.commandId, outcome.answer ? { ...outcome.answer, ...label, ...card } : null);
}

/** The app answered with the next form: it opens on its own. */
export const openedFormAfter = (outcome: Extract<FormSubmitOutcome, { done: true }>): string | null => (outcome.answer?.state === 'form' ? outcome.answer.commandId : null);

/** A new period: the form the app sends back, dressed as the open one; null when it sent no form. */
export function refreshedForm(open: EphemeralAnswer, outcome: CommandOutcome): EphemeralAnswer | null {
  const next = answerOfOutcome(outcome, open.command);
  if (next?.state !== 'form') return null;
  return { ...next, ...(open.action ? { action: open.action } : {}), ...(open.avatarUrl ? { avatarUrl: open.avatarUrl } : {}) };
}

export type AnswerTimers = Map<string, ReturnType<typeof setTimeout>>;
type ChangeAnswers = (change: (list: EphemeralAnswer[]) => EphemeralAnswer[]) => void;
const WRITE = 'write:';
const SENDING = 'sending-';

/** «Working…» never stays forever (pending 103): past the wait it says the app did not answer. Called each time the answers change. */
export function syncAnswerTimers(timers: AnswerTimers, answers: Answers, change: ChangeAnswers): void {
  // A form that stopped waiting (answered, refused) loses its timer: sent again, it gets a fresh one.
  for (const [key, timer] of timers) {
    if (!key.startsWith(WRITE) || answers.some((entry) => entry.waiting && `${WRITE}${entry.commandId}` === key)) continue;
    clearTimeout(timer);
    timers.delete(key);
  }
  for (const entry of answers) {
    // A sent form (a write) gives up sooner, and says to check before sending again (consensus 24/10).
    const key = entry.waiting ? `${WRITE}${entry.commandId}` : entry.commandId;
    if ((entry.state !== 'pending' && !entry.waiting) || entry.commandId.startsWith(SENDING) || timers.has(key)) continue;
    const giveUp = entry.waiting ? giveUpWaiting : giveUpPending;
    timers.set(key, setTimeout(() => change((list) => giveUp(list, entry.commandId)), entry.waiting ? WRITE_GIVE_UP_MS : PENDING_GIVE_UP_MS));
  }
}

export function clearAnswerTimers(timers: AnswerTimers): void {
  for (const timer of timers.values()) clearTimeout(timer);
}
