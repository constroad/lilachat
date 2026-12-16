import type { FormField } from './appForms.js';

/**
 * How the day of each person goes, beside the options of a signing (`x-status`, Inframaq's `estado_para_marcar` through
 * agentes, 16/12). Never in channels, groups or for guests: the app leaves it out, and then there are only names. PURE.
 */
export const MARK_WORDS = ['ingreso', 'refrigerio', 'retorno', 'salida'] as const;
export type MarkWord = (typeof MARK_WORDS)[number];
export type DayStatus = { marks: Partial<Record<MarkWord, string>>; next: MarkWord; /** An open shift that started the day before. */ sinceYesterday?: string };
type ChoiceField = Extract<FormField, { kind: 'choice' }>;

const CLOCK = /^\d{1,2}:\d{2}$/;
const recordOf = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {});
const hourOf = (raw: unknown): string => (typeof raw === 'string' && CLOCK.test(raw) ? raw.replace(/^0/, '') : '');
const isMark = (raw: unknown): raw is MarkWord => (MARK_WORDS as readonly unknown[]).includes(raw);

function dayStatusOf(raw: unknown): DayStatus | null {
  const { marcas, siguiente, turnoAbierto } = recordOf(raw);
  if (!isMark(siguiente)) return null;
  const marks = Object.fromEntries(MARK_WORDS.flatMap((word) => (hourOf(recordOf(marcas)[word]) ? [[word, hourOf(recordOf(marcas)[word])]] : [])));
  const shift = recordOf(turnoAbierto);
  return { marks, next: siguiente, ...(shift.deAyer === true && hourOf(shift.desde) ? { sinceYesterday: hourOf(shift.desde) } : {}) };
}

/** `x-status` of the field of who signs; a person whose state makes no sense is just a name. */
export function dayStatusesOf(raw: unknown): { status?: Record<string, DayStatus> } {
  const entries = Object.entries(recordOf(raw)).flatMap(([id, value]) => {
    const status = dayStatusOf(value);
    return status ? [[id, status] as const] : [];
  });
  return entries.length ? { status: Object.fromEntries(entries) } : {};
}

export const dayStatusFor = (signer: ChoiceField | null | undefined, person: unknown): DayStatus | undefined => (typeof person === 'string' ? signer?.status?.[person] : undefined);

/** The marks with the day known: only the next one can be signed (Inframaq refuses any other), already picked. */
export function withDayStatus(mark: ChoiceField, status: DayStatus | undefined): ChoiceField {
  if (!status || !mark.options.some((option) => option.value === status.next)) return mark;
  const signed = MARK_WORDS.flatMap((word) => (status.marks[word] ? [{ value: word, time: status.marks[word] }] : []));
  return { ...mark, initial: status.next, options: mark.options.map((option) => (option.value === status.next ? option : { ...option, disabled: true })), signed };
}

/** «Entró a las 7:02», under the name; empty without the state. */
export function dayLine(status: DayStatus | undefined): string {
  if (!status) return '';
  const { marks, next, sinceYesterday } = status;
  if (sinceYesterday) return `Entró ayer a las ${sinceYesterday}`;
  if (next === 'ingreso') return marks.salida ? `Salió a las ${marks.salida}` : 'Sin firmar hoy';
  if (next === 'retorno' && marks.refrigerio) return `En refrigerio desde las ${marks.refrigerio}`;
  return marks.ingreso ? `Entró a las ${marks.ingreso}` : '';
}

export const openShiftNote = (status: DayStatus | undefined): string => (status?.sinceYesterday ? `Tu turno empezó ayer a las ${status.sinceYesterday}.` : '');
