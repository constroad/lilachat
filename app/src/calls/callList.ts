import { filterCalls, upcomingCalls, type AgendaEvent, type CallFilter, type CallHistoryEntry } from '@lilachat/shared';
import type { CardListSection } from '../ui/cardList';

/** What the «Llamadas» tab lists (José 16/12, prototype `callsList`). PURE: the filter, each line's words and the sections. */
export type CallRow = { type: 'call'; line: CallHistoryEntry } | { type: 'scheduled'; event: AgendaEvent };

export function callSections(params: { calls: readonly CallHistoryEntry[]; scheduled: readonly AgendaEvent[]; filter: CallFilter; now: number }): CardListSection<CallRow>[] {
  const { calls, scheduled, filter, now } = params;
  const upcoming = filter === 'missed' ? [] : upcomingCalls(scheduled, now);
  return [
    { key: 'recent', title: null, rows: filterCalls(calls, filter).map((line) => ({ type: 'call' as const, line })) },
    { key: 'scheduled', title: filter === 'all' ? 'Programadas' : null, rows: upcoming.map((event) => ({ type: 'scheduled' as const, event })) },
  ];
}

export const callRowKey = (row: CallRow): string => (row.type === 'call' ? `${row.line.chatId}-${row.line.seq}` : row.event.id);
