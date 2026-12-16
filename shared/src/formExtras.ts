/** Extras of a form's fields, read apart from `appForms.ts`. PURE. */

/** A mark signed already: «Ingreso, 6:55». `date` because a night shift starts the day before. */
export type SignedMark = { value: string; time: string; date?: string };

export const takesPdf = (accept: unknown): boolean => Array.isArray(accept) && accept.includes('pdf');

const CLOCK = /^\d{1,2}:\d{2}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** `x-marks: [{ value, time, date }]`; anything else is left out. */
export function marksOf(raw: unknown): { marks?: SignedMark[] } {
  if (!Array.isArray(raw)) return {};
  const marks = raw.flatMap((entry): SignedMark[] => {
    const { value, time, date } = (entry ?? {}) as Record<string, unknown>;
    if (typeof value !== 'string' || typeof time !== 'string' || !CLOCK.test(time)) return [];
    return [{ value, time: time.replace(/^0/, ''), ...(typeof date === 'string' && DAY.test(date) ? { date } : {}) }];
  });
  return marks.length ? { marks } : {};
}
