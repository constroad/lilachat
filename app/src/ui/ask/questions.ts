import type { AlertButton, AlertOptions } from 'react-native';

/**
 * What the app asks or tells in a card of its own (José 16/12): the logic, with
 * no drawing. `Alert` (index) has React Native's signature; `AskHost` draws it.
 */
export type Question = { title: string; message?: string; buttons?: AlertButton[]; options?: AlertOptions };
export type AskedQuestion = Question & { id: number };

const CLOSE_LABEL = 'Entendido';
/** Two labels side by side fit in half a card up to this many letters. */
const SIDE_BY_SIDE_MAX = 15;

export const buttonsOf = (buttons: AlertButton[] | undefined): AlertButton[] => (buttons?.length ? buttons : [{ text: CLOSE_LABEL }]);

const isCancel = (button: AlertButton) => button.style === 'cancel';

/** Two short answers go side by side with «Cancelar» on the left; more, or longer, one per line with it at the end. */
export function layoutOf(buttons: AlertButton[]): { stacked: boolean; buttons: AlertButton[] } {
  const cancel = buttons.filter(isCancel);
  const actions = buttons.filter((button) => !isCancel(button));
  const stacked = buttons.length > 2 || (buttons.length === 2 && buttons.some((button) => (button.text ?? '').length > SIDE_BY_SIDE_MAX));
  return { stacked, buttons: stacked ? [...actions, ...cancel] : [...cancel, ...actions] };
}

/** A tap outside, or Back: the same as «Cancelar». A choice without one stays until it is made. */
export function answerOutside(question: Question): { closes: boolean; button: AlertButton | undefined } {
  const buttons = buttonsOf(question.buttons);
  const button = buttons.find(isCancel) ?? (buttons.length === 1 ? buttons[0] : undefined);
  return { closes: button !== undefined || question.options?.cancelable === true, button };
}

export function createQuestions() {
  let pending: AskedQuestion[] = [];
  let lastId = 0;
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((listener) => listener());
  return {
    /** The newest one, as Android's dialogs stacked. */
    current: (): AskedQuestion | null => pending[pending.length - 1] ?? null,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    ask: (question: Question) => {
      lastId += 1;
      pending = [...pending, { ...question, id: lastId }];
      tell();
    },
    answer: (id: number, button: AlertButton | undefined) => {
      if (!pending.some((question) => question.id === id)) return;
      pending = pending.filter((question) => question.id !== id);
      tell();
      button?.onPress?.();
    },
  };
}

export const questions = createQuestions();
