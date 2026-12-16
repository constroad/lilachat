import type { Contact } from './contacts.js';
import { MIN_POLL_OPTIONS } from './polls.js';

/** «Nueva encuesta» while it is written, the same on the app and the web. PURE. */
export type PollDraft = {
  question: string;
  /** By key, not by place: one can be taken out of the middle. */
  options: readonly { key: number; text: string }[];
  nextKey: number;
  allowMultiple: boolean;
  anonymous: boolean;
  people: readonly Contact[];
};

export type PollDraftChange =
  | { set: 'question'; text: string }
  | { set: 'option'; key: number; text: string }
  | { set: 'allowMultiple' | 'anonymous'; on: boolean }
  | { add: 'option' }
  | { remove: 'option'; key: number }
  | { toggle: Contact };

export const emptyPollDraft = (): PollDraft => ({
  question: '',
  options: Array.from({ length: MIN_POLL_OPTIONS }, (_, key) => ({ key, text: '' })),
  nextKey: MIN_POLL_OPTIONS,
  allowMultiple: false,
  anonymous: false,
  people: [],
});

export function changePollDraft(draft: PollDraft, change: PollDraftChange): PollDraft {
  if ('toggle' in change) {
    const { toggle: person } = change;
    const others = draft.people.filter((one) => one.id !== person.id);
    return { ...draft, people: others.length < draft.people.length ? others : [...draft.people, person] };
  }
  if ('add' in change) return { ...draft, options: [...draft.options, { key: draft.nextKey, text: '' }], nextKey: draft.nextKey + 1 };
  if ('remove' in change) return draft.options.length > MIN_POLL_OPTIONS ? { ...draft, options: draft.options.filter((option) => option.key !== change.key) } : draft;
  if (change.set === 'question') return { ...draft, question: change.text };
  if (change.set === 'option') return { ...draft, options: draft.options.map((option) => (option.key === change.key ? { ...option, text: change.text } : option)) };
  return { ...draft, [change.set]: change.on };
}

/** What the server gets: the texts trimmed, without the empty options. */
export const pollBody = (draft: PollDraft, chatId: string) => ({
  chatId,
  question: draft.question.trim(),
  options: draft.options.map((option) => option.text.trim()).filter(Boolean),
  allowMultiple: draft.allowMultiple,
  anonymous: draft.anonymous,
});

/** «Ana Torres», «Ana Torres y 2 más»; empty without anyone. */
export function pollPeopleLabel(people: readonly Contact[]): string {
  const [first, ...rest] = people;
  if (!first) return '';
  const name = first.name ?? first.phone;
  return rest.length > 0 ? `${name} y ${rest.length} más` : name;
}
