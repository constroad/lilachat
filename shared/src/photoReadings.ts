import { validateFormValues, type FormValues } from './appForms.js';
import { normalizeFormDate } from './formDates.js';
import type { FormStep } from './stepForms.js';
import type { StepLook } from './stepFormPresets.js';

/**
 * What agentes reads from a photo of a form (`photo.read.requested`, 16/12): always a proposal the person confirms or
 * corrects. What did not come, or does not fit, is nothing: a value is never made up. PURE.
 */
export const READING_KINDS = ['voucher', 'dipstick'] as const;
export type ReadingKind = (typeof READING_KINDS)[number];
export type VoucherReading = { amount?: number; date?: string; method?: string; reference?: string };

/** What the photo of a step shows; `null` when nothing is read from it. */
export const readingKindOf = (look: StepLook | undefined): ReadingKind | null => (look === 'voucher' ? 'voucher' : look === 'gauge' ? 'dipstick' : null);

const recordOf = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {});
const wordOf = (raw: unknown): string => (typeof raw === 'string' ? raw.trim() : '');
const isPositive = (raw: unknown): raw is number => typeof raw === 'number' && Number.isFinite(raw) && raw > 0;

export function voucherReadingOf(raw: unknown): VoucherReading | null {
  const { amount, date, method, reference } = recordOf(raw);
  const day = normalizeFormDate(date, 'date');
  const reading: VoucherReading = {
    ...(isPositive(amount) ? { amount } : {}),
    ...(day ? { date: day } : {}),
    ...(wordOf(method) ? { method: wordOf(method) } : {}),
    ...(wordOf(reference) ? { reference: wordOf(reference) } : {}),
  };
  return Object.keys(reading).length ? reading : null;
}

export function dipstickReadingOf(raw: unknown, limits: { min?: number; max?: number }): number | null {
  const level = recordOf(raw).level_cm;
  if (typeof level !== 'number' || !Number.isFinite(level)) return null;
  return level >= (limits.min ?? 0) && level <= (limits.max ?? Infinity) ? level : null;
}

/** Which part of a voucher fills each field of the payment. */
const VOUCHER_FIELDS: Readonly<Record<string, keyof VoucherReading>> = { monto: 'amount', fecha: 'date', metodo: 'method', referencia: 'reference' };

/**
 * The card after a voucher was read: each field with what it says, blank when it was not read (today's date too: the
 * payment may be from another day), and which ones to mark.
 */
export function withReading(card: FormStep, reading: VoucherReading): { values: FormValues; missed: string[] } {
  const filled = card.fields.map((field) => {
    const part = VOUCHER_FIELDS[field.name];
    const text = part && reading[part] !== undefined ? String(reading[part]) : '';
    return [field.name, text && validateFormValues([field], { [field.name]: text }).ok ? text : ''] as const;
  });
  return { values: Object.fromEntries(filled), missed: filled.filter(([, text]) => !text).map(([name]) => name) };
}
