import { initialValues, validateFormValues, type FormField, type FormValues } from './appForms.js';
import type { LedgerDraft, LedgerKind } from './ledgerTalk.js';
import { cutAtWord } from './textCut.js';

/**
 * What was said in «Cuenta» as the answers of Portal's own form (José 18/12): the SAME forms that «Registrar pago»
 * and the expenses run, so Portal's rules and the app's validation stay where they were. Only what the form asks for
 * is filled, and a value the form does not accept is left empty for the person to see. PURE.
 */
export const LEDGER_ACTIONS: Readonly<Record<LedgerKind, string>> = { payment: 'registrar_pago', expense: 'registrar_gasto' };
/**
 * The expense of a service in its own Finanzas (the summary, the Liquidación and the «Gastos» of its page read it): preferred
 * for an expense said in the service's «Cuenta» (José 22/12). `registrar_gasto` lands on the expense module and stays as the fallback.
 */
export const SERVICE_EXPENSE_ACTION = 'registrar_gasto_de_servicio';

type Photos = { photoIds: readonly string[]; serviceId: string };
type Named<K extends FormField['kind']> = Extract<FormField, { kind: K }>;

const byName = (fields: readonly FormField[], name: string) => fields.find((field) => field.name === name);
/** The value only when the field is a choice that lists it. */
const choice = (fields: readonly FormField[], name: string, value: string): string | undefined => {
  const field = byName(fields, name) as Named<'choice'> | undefined;
  return field?.kind === 'choice' && field.options.some((option) => option.value === value) ? value : undefined;
};
const text = (fields: readonly FormField[], name: string, value: string | undefined): string | undefined => {
  const field = byName(fields, name) as Named<'text'> | undefined;
  if (field?.kind !== 'text' || !value) return undefined;
  return field.maxLength ? cutAtWord(value, field.maxLength) : value;
};
const amount = (fields: readonly FormField[], value: number | undefined): number | undefined => (byName(fields, 'monto')?.kind === 'number' ? value : undefined);
const day = (fields: readonly FormField[], value: string | undefined): string | undefined => {
  const field = byName(fields, 'fecha');
  return field?.kind === 'date' && field.mode === 'date' ? value : undefined;
};

/** The photo field of the form (`voucherUrl` in the payment, `fotos` in the expense): the file ids that went up. */
function photoValue(fields: readonly FormField[], ids: readonly string[]): [string, string[]] | null {
  const field = fields.find((one): one is Named<'photo'> => one.kind === 'photo');
  return field && ids.length ? [field.name, ids.slice(0, field.max)] : null;
}

/** The only option of a choice (a service with a single partida): never one picked among several. */
const onlyOption = (fields: readonly FormField[], name: string): string | undefined => {
  const field = byName(fields, name) as Named<'choice'> | undefined;
  return field?.kind === 'choice' && field.options.length === 1 ? field.options[0]!.value : undefined;
};

const defined = (entries: readonly (readonly [string, unknown])[]): FormValues => Object.fromEntries(entries.filter(([, value]) => value !== undefined));

export function ledgerValuesOf(fields: readonly FormField[], draft: LedgerDraft, photos: Photos, now: Date): FormValues {
  const common = [['monto', amount(fields, draft.amount)], ['fecha', day(fields, draft.date)], ['servicioId', choice(fields, 'servicioId', photos.serviceId)]] as const;
  const photo = photoValue(fields, photos.photoIds);
  const own = draft.kind === 'payment'
    ? [['metodo', text(fields, 'metodo', draft.method)], ['referencia', text(fields, 'referencia', draft.reference)], ['nota', text(fields, 'nota', draft.concept)]] as const
    : [['deQue', choice(fields, 'deQue', 'servicio')], ['estado', choice(fields, 'estado', draft.reimbursable ? 'por_pagar' : 'pagado')], ['descripcion', text(fields, 'descripcion', draft.concept)], ['partidaId', onlyOption(fields, 'partidaId')], ['metodo', text(fields, 'metodo', draft.method)], ['nota', text(fields, 'nota', draft.supplier)]] as const;
  return { ...initialValues(fields, now), ...defined([...common, ...own, ...(photo ? [photo] : [])]) };
}

/** What the form would refuse: the same words the form shows, by field; `{}` when it can go. */
export function ledgerProblemsOf(fields: readonly FormField[], values: FormValues): Record<string, string> {
  const checked = validateFormValues(fields, values);
  return checked.ok ? {} : checked.errors;
}
