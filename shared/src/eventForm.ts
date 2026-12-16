import { valorInicial } from './cuando.js';
import type { AgendaEvent } from './tiposDeAgenda.js';

/** The form of an event, the same on the app and the web (16/12): what it starts with, what is missing and what it sends. Pure. */
export type EventFormDraft = { title: string; description: string; location: string; startsAt: Date; endsAt: Date | null; remindGuests: boolean; guestsCanInvite: boolean };

export function eventDraftOf(event: AgendaEvent | undefined, now: Date): EventFormDraft {
  return {
    title: event?.title ?? '',
    description: event?.description ?? '',
    location: event?.location ?? '',
    startsAt: valorInicial(event?.startsAt, now),
    endsAt: event?.endsAt ? new Date(event.endsAt) : null,
    remindGuests: event?.remindGuests ?? true,
    guestsCanInvite: event?.guestsCanInvite ?? false,
  };
}

export function eventProblem(draft: EventFormDraft, now: Date): string | null {
  if (!draft.title.trim()) return 'Ponle un nombre al evento.';
  if (Number.isNaN(draft.startsAt.getTime())) return 'Elige cuándo es.';
  if (draft.startsAt.getTime() < now.getTime()) return 'Esa hora ya pasó. Elige una que venga.';
  // Written so an invalid end does not pass either.
  if (draft.endsAt && !(draft.endsAt.getTime() > draft.startsAt.getTime())) return 'La hora de fin tiene que ser después del inicio.';
  return null;
}

export const eventCreateBody = (draft: EventFormDraft, chatId: string) => ({
  chatId,
  title: draft.title.trim(),
  description: draft.description.trim() || undefined,
  location: draft.location.trim() || undefined,
  startsAt: draft.startsAt.toISOString(),
  endsAt: draft.endsAt?.toISOString(),
  remindGuests: draft.remindGuests,
  guestsCanInvite: draft.guestsCanInvite,
});

/** What is left empty travels empty: the server clears it. Guests are not edited here, they are the chat's members. */
export const eventEditBody = (draft: EventFormDraft) => ({
  title: draft.title.trim(),
  description: draft.description.trim(),
  location: draft.location.trim(),
  startsAt: draft.startsAt.toISOString(),
  endsAt: draft.endsAt?.toISOString() ?? '',
  remindGuests: draft.remindGuests,
});

const WRITTEN = ['title', 'description', 'location'] as const;

/** Something written would be lost by leaving. */
export const eventChanged = (draft: EventFormDraft, event?: AgendaEvent): boolean =>
  WRITTEN.some((field) => (event ? draft[field] !== (event[field] ?? '') : Boolean(draft[field].trim())));
