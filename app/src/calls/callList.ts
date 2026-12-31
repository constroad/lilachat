import { filterCalls, upcomingCalls, type AgendaEvent, type CallFilter, type CallHistoryEntry } from '@lilachat/shared';
import type { CardListSection } from '../ui/cardList';
import type { CallsPage } from '../spaces/spaceCache';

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

const emptyPage = (): CallsPage => ({ calls: [], scheduled: [] });

/**
 * A kept page as the screen can draw it (31/12: a copy with `scheduled` and no
 * `calls` crashed the tab three times in 7 s). A missing list draws empty and
 * `whole: false` tells the screen to ask again; `null` is nothing kept yet.
 */
export function drawableCallsPage(value: unknown): { page: CallsPage; whole: boolean } | null {
  if (value === undefined) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { page: emptyPage(), whole: false };
  const { calls, scheduled } = value as Partial<Record<keyof CallsPage, unknown>>;
  const whole = Array.isArray(calls) && Array.isArray(scheduled);
  if (whole) return { page: value as CallsPage, whole };
  return { page: { calls: Array.isArray(calls) ? calls : [], scheduled: Array.isArray(scheduled) ? scheduled : [] }, whole };
}

/** What an answer without its list brought instead, for the report: its shape, never its content. */
export function answerShape(body: unknown): string {
  if (body === null) return 'null';
  if (typeof body !== 'object') return typeof body;
  if (Array.isArray(body)) return 'array';
  const keys = Object.entries(body).map(([key, value]) => (value === null ? `${key} (null)` : key));
  return keys.length ? `keys: ${keys.join(', ')}` : 'empty object';
}
