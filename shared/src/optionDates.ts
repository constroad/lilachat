import type { ChoiceOption } from './appFormOptions.js';

/** When a service or a project starts and ends, as days (`2026-12-02`); empty when the product says it has none. */
export type OptionDates = { start?: string; end?: string };

const DAY = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/;

/** `x-start` / `x-end` of an option. `undefined`: the product does not send dates at all, so nothing is said of them. */
export function optionDatesOf(raw: Record<string, unknown>): OptionDates | undefined {
  if (!('x-start' in raw) && !('x-end' in raw)) return undefined;
  const dayOf = (value: unknown) => (typeof value === 'string' && DAY.test(value) ? value.slice(0, 'AAAA-MM-DD'.length) : undefined);
  const start = dayOf(raw['x-start']);
  const end = dayOf(raw['x-end']);
  return { ...(start ? { start } : {}), ...(end ? { end } : {}) };
}

const written = (day: string): string => day.split('-').reverse().join('/');

/** «02/12/2026 al 18/12/2026», «Desde el 24/11/2026» or «Sin fechas» (José 16/12). */
export function optionDatesLine(option: Pick<ChoiceOption, 'dates'>): string {
  const { start, end } = option.dates ?? {};
  if (start && end) return start === end ? written(start) : `${written(start)} al ${written(end)}`;
  if (start) return `Desde el ${written(start)}`;
  return end ? `Hasta el ${written(end)}` : 'Sin fechas';
}

/** Whether the list says its dates: with one option that brings them, the rest say «Sin fechas». */
export const showsDates = (options: readonly Pick<ChoiceOption, 'dates'>[]): boolean => options.some((option) => option.dates !== undefined);

/** The options as a list offers them: by date when they bring one, else as the product sent them. */
export const inListOrder = (options: readonly ChoiceOption[]): ChoiceOption[] => (showsDates(options) ? newestFirst(options) : [...options]);

const dayToSort = (option: Pick<ChoiceOption, 'dates'>): string => option.dates?.start ?? option.dates?.end ?? '';

/** The newest first and the undated last; the product's order breaks the ties. */
export const newestFirst = (options: readonly ChoiceOption[]): ChoiceOption[] =>
  [...options].sort((one, other) => {
    const [first, second] = [dayToSort(one), dayToSort(other)];
    return first === second ? 0 : first < second ? 1 : -1;
  });
