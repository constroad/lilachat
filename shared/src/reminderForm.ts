import { valorInicial } from './cuando.js';
import type { Recurrence } from './events.js';
import { DEFAULT_ADVANCE } from './reminderAdvance.js';
import { anchorRepeatRule, type RepeatRule } from './repeatRule.js';
import type { AgendaReminder } from './tiposDeAgenda.js';

/** The form of a reminder, the same on the app and the web (16/12): what it starts with and what it sends. Pure. */
export type ReminderFormDraft = { title: string; note: string; startsAt: Date; recurrence: Recurrence; repeat?: RepeatRule; advance: number[]; location: string; /** Counts only while it rings once (`showsDeleteAfter`). */ deleteAfter: boolean };

/** José 17/12: a new one goes away after ringing unless told otherwise; an older one keeps what it had, off. */
const deleteAfterOf = (reminder: AgendaReminder | undefined): boolean => (reminder ? reminder.deleteAfter === true : true);

/** The switch «Eliminar después de sonar» is only for what rings once. */
export const showsDeleteAfter = (draft: Pick<ReminderFormDraft, 'recurrence'>): boolean => draft.recurrence === 'once';

/** What that switch says, the same in the app and the web. */
export const DELETE_AFTER_TEXT = { title: 'Eliminar después de sonar', detail: 'Se borra una hora después' } as const;

export const reminderDraftOf = (reminder: AgendaReminder | undefined, now: Date): ReminderFormDraft => ({
  title: reminder?.title ?? '',
  note: reminder?.note ?? '',
  startsAt: valorInicial(reminder?.startsAt, now),
  recurrence: reminder?.recurrence ?? 'once',
  repeat: reminder?.repeat,
  // José 25/10: a new one starts with «15 min antes»; an edited one shows what it has.
  advance: reminder ? (reminder.advance ?? []) : [...DEFAULT_ADVANCE],
  location: reminder?.location ?? '',
  deleteAfter: deleteAfterOf(reminder),
});

export const reminderBody = (draft: ReminderFormDraft) => ({
  title: draft.title.trim(),
  note: draft.note.trim(),
  startsAt: draft.startsAt.toISOString(),
  recurrence: draft.recurrence,
  location: draft.location.trim(),
  advance: draft.advance,
  deleteAfter: showsDeleteAfter(draft) && draft.deleteAfter,
  // Once never repeats; an empty rule clears the stored one when editing.
  repeat: draft.recurrence === 'once' ? {} : (anchorRepeatRule(draft.recurrence, draft.repeat, draft.startsAt) ?? {}),
});

const WRITTEN = ['title', 'note', 'location'] as const;

/** Something written, or the switch moved, would be lost by leaving. */
export const reminderChanged = (draft: ReminderFormDraft, reminder?: AgendaReminder): boolean =>
  (showsDeleteAfter(draft) && draft.deleteAfter !== deleteAfterOf(reminder)) ||
  WRITTEN.some((field) => (reminder ? draft[field] !== (reminder[field] ?? '') : Boolean(draft[field].trim())));
