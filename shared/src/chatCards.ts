import { formatEventWhen, nextOccurrence, type Recurrence } from './events.js';
import { repeatLabel, type RepeatRule } from './repeatRule.js';
import { ETIQUETA_DE_REPETICION } from './recordatorios.js';
import { votantesDeOpcion } from './encuestas.js';

/** What the cards of a chat say (José 16/12, prototype `echat`): the same words on the app and the web. PURE. */

type Agenda = ReadonlyMap<string, string>;

/** Who sent the card, when nothing around it says it: the name as the chat shows it. */
export type CardAuthor = { mine: boolean; name?: string };

/** «Encuesta de Ana Torres», «Tu encuesta»; in a row that already names them, «Encuesta». */
export function pollCardLabel(author?: CardAuthor): string {
  if (author?.mine) return 'Tu encuesta';
  return author?.name ? `Encuesta de ${author.name}` : 'Encuesta';
}

/** Under an option: who chose it or, when nobody is named, how many. */
export function pollOptionDetail(params: { votes: readonly string[]; people: Parameters<typeof votantesDeOpcion>[0]['personas']; me: string; agenda: Agenda; anonymous: boolean }): string {
  if (params.anonymous) return params.votes.length === 0 ? '' : params.votes.length === 1 ? '1 voto' : `${params.votes.length} votos`;
  return votantesDeOpcion({ votos: params.votes, personas: params.people, yo: params.me, agenda: params.agenda, anonima: false });
}

/** «Suena hoy, 10:00 a. m.», «Suena el 21 oct, 9:00 a. m.»; if it repeats, how: «Suena mañana, 7:00 a. m. · Diario». */
export function reminderCardLine(reminder: { startsAt: string; recurrence: Recurrence; repeat?: RepeatRule; active: boolean }, now: Date = new Date()): string {
  if (!reminder.active) return 'Apagado';
  const next = nextOccurrence({ startsAt: new Date(reminder.startsAt), recurrence: reminder.recurrence, rule: reminder.repeat, from: now });
  if (!next) return 'Ya pasó';
  const when = formatEventWhen(next, now);
  const line = /^\d/.test(when) ? `Suena el ${when}` : `Suena ${when.charAt(0).toLowerCase()}${when.slice(1)}`;
  return reminder.recurrence === 'once' ? line : `${line} · ${repeatLabel(reminder.recurrence, reminder.repeat, ETIQUETA_DE_REPETICION[reminder.recurrence])}`;
}

export const checklistCardLabel = (progress: { done: number; total: number }): string => (progress.total === 0 ? 'Checklist' : `Checklist, ${progress.done} de ${progress.total}`);
