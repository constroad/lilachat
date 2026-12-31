import { leerValorDeLlamada } from './registroDeLlamada.js';

/**
 * «Llamadas» in the web's rail (pending 38): the history is each chat's call
 * lines (`registroDeLlamada.ts`), newest first, read by the server from the
 * messages of my chats. Pure: the arrow and the label of each row.
 */
export type CallDirection = 'outgoing' | 'incoming' | 'missed' | 'unanswered';

/**
 * One row as `GET /api/calls/history` sends it: `mine` = I called. `title` is
 * the group's name or the other person's, and `phone` theirs: the client
 * prefers its own name for the chat (its phone book) and falls back to these,
 * since a just-linked web may not have its list yet.
 */
export type CallHistoryEntry = { chatId: string; seq: number; at: string; valor: string; mine: boolean; title: string | null; phone: string | null };

/**
 * The lines of a `GET /api/calls/history` answer, or `null` when it did not
 * bring its list (31/12: a 2xx without `calls` was kept as a page and took the
 * APK's «Llamadas» down). A client never keeps an answer this returns null for.
 */
export function callLinesOf(body: unknown): CallHistoryEntry[] | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const calls = (body as { calls?: unknown }).calls;
  return Array.isArray(calls) ? (calls as CallHistoryEntry[]) : null;
}

export function callDirection(line: { valor: string | undefined; mine: boolean }): CallDirection | null {
  const record = leerValorDeLlamada(line.valor);
  if (!record) return null;
  if (record.segundos === null) return line.mine ? 'unanswered' : 'missed';
  return line.mine ? 'outgoing' : 'incoming';
}

const DIRECTION_TEXT: Record<CallDirection, string> = { incoming: 'Entrante', outgoing: 'Saliente', missed: 'Perdida', unanswered: 'Sin respuesta' };
const MINUTE_S = 60;
const HOUR_S = 3600;

/** «42 s», «4 min», «1 h 5 min»: how long, at a glance. The chat's line keeps the exact clock. */
function lengthText(seconds: number): string {
  if (seconds < MINUTE_S) return `${seconds} s`;
  if (seconds < HOUR_S) return `${Math.floor(seconds / MINUTE_S)} min`;
  const minutes = Math.floor((seconds % HOUR_S) / MINUTE_S);
  return `${Math.floor(seconds / HOUR_S)} h${minutes ? ` ${minutes} min` : ''}`;
}

/** A call's line under its name: who called and how long, or what happened with it. */
export function callLineText(line: Pick<CallHistoryEntry, 'valor' | 'mine'>): string {
  const record = leerValorDeLlamada(line.valor);
  const direction = callDirection(line);
  if (!record || !direction) return '';
  if (record.segundos === null) return DIRECTION_TEXT[direction];
  if (record.personas) return `${record.video ? 'Videollamada' : 'Llamada grupal'} · ${record.personas} ${record.personas === 1 ? 'persona' : 'personas'}`;
  return `${DIRECTION_TEXT[direction]} · ${lengthText(record.segundos)}`;
}

/** Calling back a group opens its group call; a person has a phone in the server's line, a group never. */
export function isGroupCall(line: Pick<CallHistoryEntry, 'phone'>, knownKind?: string): boolean {
  return knownKind ? knownKind === 'group' : line.phone === null;
}
