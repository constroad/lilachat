import { callDirection, type CallHistoryEntry } from './callHistory.js';
import { callJoinState } from './scheduledCall.js';
import type { AgendaEvent } from './tiposDeAgenda.js';

/** The filters of «Llamadas» on the phone and the web (José 16/12, prototype `callsList`). PURE. */
export type CallFilter = 'all' | 'missed' | 'scheduled';

/** The past calls the filter shows; a line that is no call is never one. Missed: the ones I did not answer. */
export function filterCalls(calls: readonly CallHistoryEntry[], filter: CallFilter): CallHistoryEntry[] {
  if (filter === 'scheduled') return [];
  return calls.filter((line) => {
    const direction = callDirection(line);
    return direction !== null && (filter === 'all' || direction === 'missed');
  });
}

/** The scheduled calls (calendar events with `call`) still ahead or open to join, the soonest first. */
export function upcomingCalls(events: readonly AgendaEvent[], now: number): AgendaEvent[] {
  return events
    .filter((event) => event.call && callJoinState(event.startsAt, now, event.endsAt) !== 'over')
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}
