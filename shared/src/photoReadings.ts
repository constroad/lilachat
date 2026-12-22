import { validateFormValues, type FormValues } from './appForms.js';
import { normalizeFormDate } from './formDates.js';
import type { FormStep } from './stepForms.js';
import type { StepLook } from './stepFormPresets.js';

/**
 * What agentes reads from a photo of a form (`photo.read.requested`, 16/12): always a proposal the person confirms or
 * corrects. What did not come, or does not fit, is nothing: a value is never made up. PURE.
 */
export type ReadingKind = 'voucher' | 'tape';
/** Every photo agentes reads: a dispatch's thermometer too, from its own screen. */
export type PhotoReadKind = ReadingKind | 'thermometer' | 'expense';
export type VoucherReading = { amount?: number; date?: string; method?: string; reference?: string; /** What an expense's receipt says was bought. */ description?: string; /** Who sold it and the document's number, as the receipt prints them. */ supplier?: string; /** The amount is not in soles: it is never put in a field of soles. */ dollars?: true };

/** What the photo of a step shows; `null` when nothing is read from it. */
export const readingKindOf = (look: StepLook | undefined): ReadingKind | null => (look === 'voucher' ? 'voucher' : look === 'gauge' ? 'tape' : null);

const SOLES = 'PEN';
const recordOf = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {});
const wordOf = (raw: unknown): string => (typeof raw === 'string' ? raw.trim() : '');
/** «transferencia» is written as a person would: «Transferencia». */
const writtenWord = (raw: unknown): string => `${wordOf(raw).charAt(0).toLocaleUpperCase('es')}${wordOf(raw).slice(1)}`;
const isPositive = (raw: unknown): raw is number => typeof raw === 'number' && Number.isFinite(raw) && raw > 0;

/** `{ amount, currency, date, method, operation, reason }`: each one or `null`. */
export function voucherReadingOf(raw: unknown): VoucherReading | null {
  const { amount, currency, date, method, operation } = recordOf(raw);
  const day = normalizeFormDate(date, 'date');
  const dollars = wordOf(currency) !== '' && wordOf(currency) !== SOLES;
  const reading: VoucherReading = {
    ...(isPositive(amount) && !dollars ? { amount } : {}),
    ...(dollars ? { dollars } : {}),
    ...(day ? { date: day } : {}),
    ...(wordOf(method) ? { method: writtenWord(method) } : {}),
    ...(wordOf(operation) ? { reference: wordOf(operation) } : {}),
  };
  return Object.keys(reading).length ? reading : null;
}

const DESCRIPTION_MAX = 60;
/** What the form takes in a description: the marks a receipt prints between words («·», «|») are spaces. */
const describedAs = (raw: unknown): string => wordOf(raw).replace(/[^\p{L}\p{N} .,\-/()%]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, DESCRIPTION_MAX).trim();

/**
 * `{ amount, currency, date, payee, document, description, reason }` of an expense's receipt (invoice, boleta, ticket;
 * agentes `kind: 'expense'`, 18/12): its total with taxes, the day it was issued and what was bought. The reading of a
 * voucher cannot do it: it reads payments RECEIVED and says an invoice is not one.
 */
export function expenseReadingOf(raw: unknown): VoucherReading | null {
  const { amount, currency, date, description, payee, document } = recordOf(raw);
  const day = normalizeFormDate(date, 'date');
  const dollars = wordOf(currency) !== '' && wordOf(currency) !== SOLES;
  const bought = describedAs(description);
  const seller = [describedAs(payee), describedAs(document)].filter(Boolean).join(' · ');
  const reading: VoucherReading = {
    ...(isPositive(amount) && !dollars ? { amount } : {}),
    ...(dollars ? { dollars } : {}),
    ...(day ? { date: day } : {}),
    ...(bought ? { description: bought } : {}),
    ...(seller ? { supplier: seller } : {}),
  };
  return Object.keys(reading).length ? reading : null;
}

/** Two readings of one photo: the first wins in what it read, the second fills the rest. Soles never come from a reading of another currency. */
export function mergeReadings(first: VoucherReading | null, second: VoucherReading | null): VoucherReading | null {
  if (!first || !second) return first ?? second;
  const firstSaysMoney = first.amount !== undefined || first.dollars === true;
  const money = firstSaysMoney ? { amount: first.amount, dollars: first.dollars } : { amount: second.amount, dollars: second.dollars };
  const merged = Object.fromEntries(Object.entries({ ...second, ...first, ...money }).filter(([, value]) => value !== undefined));
  return merged as VoucherReading;
}

export function tapeReadingOf(raw: unknown, limits: { min?: number; max?: number }): number | null {
  const level = recordOf(raw).level_cm;
  if (typeof level !== 'number' || !Number.isFinite(level)) return null;
  return level >= (limits.min ?? 0) && level <= (limits.max ?? Infinity) ? level : null;
}

/** The words of a field of the card: what was not read is said, and why a dollar amount is not there. */
export function cardLabel(label: string, name: string, state: { missed: readonly string[]; dollars: boolean }): string {
  if (!state.missed.includes(name)) return label;
  return state.dollars && VOUCHER_FIELDS[name] === 'amount' ? `${label} en soles · el voucher está en dólares` : `${label} · no se leyó`;
}

/** Which part of a voucher fills each field of the payment. */
const VOUCHER_FIELDS: Readonly<Record<string, Exclude<keyof VoucherReading, 'dollars'>>> = { monto: 'amount', fecha: 'date', metodo: 'method', referencia: 'reference' };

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
