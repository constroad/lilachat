import { valorInicial } from './cuando.js';
import type { Recurrence } from './events.js';
import { DEFAULT_ADVANCE } from './reminderAdvance.js';
import { anchorRepeatRule, type RepeatRule } from './repeatRule.js';
import type { AgendaReminder } from './tiposDeAgenda.js';

/** The form of a reminder, the same on the app and the web (16/12): what it starts with and what it sends. Pure. */
export type ReminderFormDraft = { title: string; note: string; startsAt: Date; recurrence: Recurrence; repeat?: RepeatRule; advance: number[]; location: string };

export const reminderDraftOf = (reminder: AgendaReminder | undefined, now: Date): ReminderFormDraft => ({
  title: reminder?.title ?? '',
  note: reminder?.note ?? '',
  startsAt: valorInicial(reminder?.startsAt, now),
  recurrence: reminder?.recurrence ?? 'once',
  repeat: reminder?.repeat,
  // José 25/10: a new one starts with «15 min antes»; an edited one shows what it has.
  advance: reminder ? (reminder.advance ?? []) : [...DEFAULT_ADVANCE],
  location: reminder?.location ?? '',
});

export const reminderBody = (draft: ReminderFormDraft) => ({
  title: draft.title.trim(),
  note: draft.note.trim(),
  startsAt: draft.startsAt.toISOString(),
  recurrence: draft.recurrence,
  location: draft.location.trim(),
  advance: draft.advance,
  // Once never repeats; an empty rule clears the stored one when editing.
  repeat: draft.recurrence === 'once' ? {} : (anchorRepeatRule(draft.recurrence, draft.repeat, draft.startsAt) ?? {}),
});

const WRITTEN = ['title', 'note', 'location'] as const;

/** Something written would be lost by leaving. */
export const reminderChanged = (draft: ReminderFormDraft, reminder?: AgendaReminder): boolean =>
  WRITTEN.some((field) => (reminder ? draft[field] !== (reminder[field] ?? '') : Boolean(draft[field].trim())));
