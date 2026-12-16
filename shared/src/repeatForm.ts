import type { Recurrence } from './events.js';
import { limaMonthDay, limaWeekday, type RepeatRule } from './repeatRule.js';

/** What «Repetir» does on each tap, the same on the app and the web. Pure. */
export const RECURRENCES: readonly Recurrence[] = ['once', 'daily', 'weekly', 'monthly'];
/** Monday first, as the week is read in Peru; the value is `Date.getDay`. */
export const REPEAT_WEEK: readonly { day: number; letter: string; name: string }[] = [
  { day: 1, letter: 'L', name: 'lunes' },
  { day: 2, letter: 'M', name: 'martes' },
  { day: 3, letter: 'M', name: 'miércoles' },
  { day: 4, letter: 'J', name: 'jueves' },
  { day: 5, letter: 'V', name: 'viernes' },
  { day: 6, letter: 'S', name: 'sábado' },
  { day: 0, letter: 'D', name: 'domingo' },
];
/** «Cada 1 semana», «Cada 2 semanas». */
export const REPEAT_UNIT: Partial<Record<Recurrence, readonly [string, string]>> = { daily: ['día', 'días'], weekly: ['semana', 'semanas'], monthly: ['mes', 'meses'] };
const MAX_EVERY = 99;
const MONDAY = 1;

export function chooseRecurrence(next: Recurrence, rule: RepeatRule | undefined, startsAt: Date): RepeatRule | undefined {
  const valid = !Number.isNaN(startsAt.getTime());
  if (next === 'weekly') return { weekdays: rule?.weekdays?.length ? rule.weekdays : [valid ? limaWeekday(startsAt) : MONDAY] };
  if (next === 'monthly') return { monthDay: rule?.monthDay ?? 'same', ...(valid ? { day: limaMonthDay(startsAt) } : {}) };
  return undefined;
}

/** `null` when it would leave the week without days: it would never ring. */
export function toggleRepeatDay(rule: RepeatRule | undefined, day: number): RepeatRule | null {
  const days = rule?.weekdays ?? [];
  const next = days.includes(day) ? days.filter((one) => one !== day) : [...days, day];
  return next.length > 0 ? { ...rule, weekdays: next } : null;
}

export const withEvery = (rule: RepeatRule | undefined, every: number): RepeatRule => ({ ...rule, every: Math.min(MAX_EVERY, Math.max(1, every)) });
