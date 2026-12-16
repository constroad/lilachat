import { formatClock } from './chatDisplay.js';
import { formatEventWhen, type AttendeeSummary, type Rsvp } from './events.js';
import { nombreDeContacto } from './nombreDeContacto.js';

/**
 * Lo que muestra el detalle de un evento (FL10, auditoría §46.3: quien no lo
 * creó no veía quiénes van ni en qué chat, y no había hora de fin). PURO.
 */
type Persona = { phone: string; name?: string };
type Agenda = ReadonlyMap<string, string>;

/** Si no se elige, un evento dura esto. */
const DURACION_POR_DEFECTO_MS = 2 * 3_600_000;

const nombrar = (id: string, personas: Readonly<Record<string, Persona>>, yo: string, agenda: Agenda) => {
  if (id === yo) return 'Tú';
  const persona = personas[id];
  return (persona && nombreDeContacto({ delServidor: persona.name, telefono: persona.phone, agenda })) || 'Alguien';
};

const mismoDia = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** «Hoy, 7:00 p. m. – 10:00 p. m.»; si termina otro día, el fin lleva su fecha. */
export function cuandoDelEvento(startsAt: string, endsAt: string | undefined, ahora: Date = new Date()): string {
  const inicio = new Date(startsAt);
  const desde = formatEventWhen(inicio, ahora);
  if (!endsAt) return desde;
  const fin = new Date(endsAt);
  if (Number.isNaN(fin.getTime()) || fin <= inicio) return desde;
  return `${desde} – ${mismoDia(inicio, fin) ? formatClock(fin) : formatEventWhen(fin, ahora)}`;
}

export function terminaPorDefecto(inicio: Date): Date {
  return new Date(inicio.getTime() + DURACION_POR_DEFECTO_MS);
}

/** Where an event lives and who made it, in two lines: «Familia» and «Lo creó Wilson»; invited from outside, only «Wilson te invitó». */
export function eventOrigin(params: {
  chat?: { kind: 'direct' | 'group'; name?: string; phone?: string };
  creatorId: string;
  invitedBy?: string;
  people: Readonly<Record<string, Persona>>;
  me: string;
  agenda: Agenda;
}): { chat: string; by: string } {
  const { chat, people, me, agenda } = params;
  if (!chat) return { chat: '', by: params.invitedBy ? `${nombrar(params.invitedBy, people, me, agenda)} te invitó` : '' };
  const name = chat.kind === 'direct' ? nombreDeContacto({ delServidor: chat.name, telefono: chat.phone, agenda }) : (chat.name ?? 'Grupo');
  return { chat: name ?? '', by: params.creatorId === me ? 'Lo creaste tú' : `Lo creó ${nombrar(params.creatorId, people, me, agenda)}` };
}

const GRUPOS: { clave: Rsvp | 'pending'; titulo: string }[] = [
  { clave: 'yes', titulo: 'Van' },
  { clave: 'maybe', titulo: 'Tal vez' },
  { clave: 'no', titulo: 'No van' },
  { clave: 'pending', titulo: 'Sin responder' },
];

/**
 * Who goes, by answer, with «Tú» first. Empty groups are left out;
 * with `includeEmpty` (the web detail, pending 10) Van, Tal vez and No van
 * always show, and «Sin responder» only with someone in it.
 */
export function asistentesPorRespuesta(params: {
  asistentes: readonly { userId: string; rsvp?: string }[];
  personas: Readonly<Record<string, Persona>>;
  yo: string;
  agenda: Agenda;
  includeEmpty?: boolean;
}): { clave: Rsvp | 'pending'; titulo: string; nombres: string[] }[] {
  return GRUPOS.map(({ clave, titulo }) => {
    const ids = params.asistentes.filter((a) => (a.rsvp ?? 'pending') === clave).map((a) => a.userId);
    const ordenados = ids.sort((a, b) => Number(b === params.yo) - Number(a === params.yo));
    return { clave, titulo, nombres: ordenados.map((id) => nombrar(id, params.personas, params.yo, params.agenda)) };
  }).filter((grupo) => grupo.nombres.length > 0 || (params.includeEmpty === true && grupo.clave !== 'pending'));
}

/**
 * Who goes, in one line (José 16/12: «8 van, 2 tal vez»), the same on the app and the web. What is zero
 * is left out: the event's detail lists every answer.
 */
export function resumenDeRsvp(summary: AttendeeSummary): string {
  const parts = [
    summary.yes > 0 ? (summary.yes === 1 ? '1 va' : `${summary.yes} van`) : '',
    summary.maybe > 0 ? `${summary.maybe} tal vez` : '',
    summary.no > 0 ? `${summary.no} no ${summary.no === 1 ? 'va' : 'van'}` : '',
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  return summary.pending > 0 ? `${summary.pending} sin responder` : 'Nadie respondió todavía';
}
