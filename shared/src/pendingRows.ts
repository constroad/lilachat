import { formatClock } from './chatDisplay.js';
import { formatEventWhen, type Rsvp } from './events.js';
import type { lineaDePendientes } from './pendientes.js';
import { ETIQUETA_DE_REPETICION } from './recordatorios.js';
import { repeatLabel } from './repeatRule.js';
import type { AgendaReminder } from './tiposDeAgenda.js';

/** What the rows of «Pendientes» and the detail of an event say (prototype `out_o9/v9`, 16/12), on the app and the web. Pure. */
/** Where a row of «Pendientes» is listed. */
export type PendingSection = ReturnType<typeof lineaDePendientes>[number]['clave'] | 'apagados';

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
/** «3:00 p. m.» in its hour and its half of the day; Intl separates them with a no-break space. */
const CLOCK = /^(\S+)\s(.+)$/;

/** «3:00 a 4:00 p. m.», or «11:00 a. m. a 1:00 p. m.» when the half of the day changes. */
function clockRange(start: Date, end: Date): string {
  const from = CLOCK.exec(formatClock(start));
  const to = CLOCK.exec(formatClock(end));
  return `${from && to && from[2] === to[2] ? from[1] : formatClock(start)} a ${formatClock(end)}`;
}

/** When an event is: «Hoy, 3:00 a 4:00 p. m.». `dayless`: under a heading that already says the day. */
export function eventHours(event: { startsAt: string; endsAt?: string }, options: { now: Date; dayless?: boolean }): string {
  const start = new Date(event.startsAt);
  const end = event.endsAt ? new Date(event.endsAt) : null;
  const when = formatEventWhen(start, options.now);
  const day = options.dayless ? '' : when.slice(0, when.lastIndexOf(', ') + 2);
  if (!end || !(end > start)) return `${day}${formatClock(start)}`;
  return `${day}${sameDay(start, end) ? clockRange(start, end) : `${formatClock(start)} a ${formatEventWhen(end, options.now).toLowerCase()}`}`;
}

/** When a reminder rings (or rang), by the section it is listed in. */
export function reminderMoment(reminder: AgendaReminder, when: Date, section: PendingSection, now: Date): string {
  const moment = formatEventWhen(when, now);
  if (section === 'vencidos') return `Sonó ${moment.toLowerCase()}`;
  const repeats = reminder.recurrence !== 'once';
  // Turned off, the date of one that repeats is the one it stayed on: only its hour means something.
  const dayless = section === 'hoy' || section === 'manana' || (section === 'apagados' && repeats);
  const label = repeats ? `${repeatLabel(reminder.recurrence, reminder.repeat, ETIQUETA_DE_REPETICION[reminder.recurrence])}, ` : '';
  return `${label}${dayless ? formatClock(when) : moment}`;
}

/** Who goes, at a glance: the first ones, and whether there is more to open. */
const SHOWN_GOING = 2;
/** The faces of the guests in their row; the rest, «+3». */
export const GUESTS_IN_SIGHT = 4;

export function attendeesView(groups: readonly { clave: Rsvp | 'pending'; titulo: string; nombres: string[] }[]): { going: number; shown: string[]; invited: number; hasMore: boolean } {
  const names = groups.find((group) => group.clave === 'yes')?.nombres ?? [];
  const invited = groups.reduce((total, group) => total + group.nombres.length, 0);
  const shown = names.slice(0, SHOWN_GOING);
  return { going: names.length, shown, invited, hasMore: invited > shown.length };
}

export const invitedText = (count: number): string => (count === 1 ? '1 convocado' : `${count} convocados`);
