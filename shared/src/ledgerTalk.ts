import { limaDayKey } from './birthdays.js';
import type { VoucherReading } from './photoReadings.js';
import { moneyOf } from './serviceBilling.js';
import { saidNo, saidYes } from './talkWithLila.js';

/**
 * Talking with Obrix inside a service's «Cuenta» (José 18/12): an advance of the client or an expense of the work,
 * said or written, with the voucher's photo. What is understood is a PROPOSAL the person confirms («¿Lo registro?»):
 * nothing is written until a spoken or tapped yes, and the writing itself is Portal's own form. PURE: the
 * microphone, the speaker, the photo and the form come from outside.
 */
export type LedgerKind = 'payment' | 'expense';
export type LedgerDraft = {
  kind?: LedgerKind;
  /** Soles. Never taken from a voucher in dollars. */
  amount?: number;
  date?: string;
  method?: string;
  reference?: string;
  /** The expense's description, or the payment's note. */
  concept?: string;
  /** An expense paid by the person, to be returned to them. */
  reimbursable?: boolean;
  hasVoucher: boolean;
  /** The voucher is not in soles: its amount must be said. */
  dollars: boolean;
};
export type LedgerAsk = 'kind' | 'voucher' | 'amount' | 'concept' | 'reimbursable' | 'fix';
export type LedgerPhase = 'idle' | 'collecting' | 'confirming' | 'saving' | 'saved';
export type LedgerState = { phase: LedgerPhase; draft: LedgerDraft; asked?: LedgerAsk };
export const NEW_LEDGER: LedgerState = { phase: 'idle', draft: { hasVoucher: false, dollars: false } };

const plain = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/* ---- what was said ---- */
const PAYMENT_WORDS = /\b(adelanto|adelantos|abono|abonos|deposito|depositos|pago del cliente|pago de cliente|un pago|el pago)\b/;
const EXPENSE_WORDS = /\b(gasto|gastos|compra|compre|compras|insumo|insumos|combustible|peaje|peajes|petroleo|gasolina|alquiler|viaticos|materiales|flete|almuerzo)\b/;
const NOT_RETURNED = /\b(no (es |son )?reembolsable|no reembols\w+|(la|lo|las|los) pago la empresa|pagado por la empresa|pago la empresa|de la empresa|caja chica)\b/;
const RETURNED = /\b(reembols\w+|(lo|la) pague yo|pague yo|de mi bolsillo|me (lo |la )?deben|por devolver|devolver\w*|devuelv\w+|puse yo|adelante yo)\b/;
/** Said to close: written the way `plain` leaves it (no accents, lowercase). */
export const LEDGER_CLOSE_WORDS = /(^| )(eso es todo|es todo|nada mas|ya esta|terminamos|hasta luego|chau|adios|cierra|apaga|nada por ahora)( |$)/;
const CANCEL_WORDS = /(^| )(cancela|cancelar|descarta|descartalo|olvidalo|borra|borralo)( |$)/;

const SEPARATORS = /[,;.:\n]+/;
const MONEY_MARKED = [/s\/\.?\s*([\d.,]+)/, /([\d.,]+)\s*(mil)?\s*soles?/];
const BARE_NUMBER = /^\D*([\d][\d.,]*)\D*$/;

/** «5,000.50», «5.000,50», «5000», «12,5»: the comma or dot that ends the number is the decimal one. */
export function moneyNumber(raw: string): number | undefined {
  const text = raw.replace(/[.,]+$/, '');
  if (!/^\d[\d.,]*$/.test(text)) return undefined;
  const last = Math.max(text.lastIndexOf(','), text.lastIndexOf('.'));
  const tail = last < 0 ? '' : text.slice(last + 1);
  const decimal = last >= 0 && (tail.length <= 2 || (/[.,]/.test(text.slice(0, last)) ? false : tail.length !== 3));
  const whole = decimal ? text.slice(0, last) : text;
  const value = Number(`${whole.replace(/[.,]/g, '')}${decimal ? `.${tail}` : ''}`);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

function amountOf(words: string, asked: LedgerAsk | undefined): number | undefined {
  for (const pattern of MONEY_MARKED) {
    const match = pattern.exec(words);
    const value = match ? moneyNumber(match[1]!) : undefined;
    if (value !== undefined) return match![2] === 'mil' ? value * 1000 : value;
  }
  return asked === 'amount' ? moneyNumber(BARE_NUMBER.exec(words)?.[1] ?? '') : undefined;
}

const addDays = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
function dayOf(words: string, now: Date): string | undefined {
  const today = limaDayKey(now);
  if (/\banteayer\b/.test(words)) return addDays(today, -2);
  if (/\bayer\b/.test(words)) return addDays(today, -1);
  return /\bhoy\b/.test(words) ? today : undefined;
}

/** What one says with the filler words and the figures out: nothing left means it only named the kind. */
const KIND_PREFIX = /^(es |son |un |una |el |la |registra(me|r)? |anota(me|r)? )*(gastos?|compras?|adelantos?|abonos?|depositos?|pagos?)( reembolsables?| no reembolsables?)?( del cliente| de cliente)?( de insumos?)?\s*(de |en |por )?/;
const LEFTOVERS = [/(?:s\/\.?\s*|\b)[\d.,]+\s*(mil)?\s*(soles?)?/g, /\b(de |del )?(hoy|ayer|anteayer)\b/g, NOT_RETURNED, RETURNED, /\b(lo |la )?(pago|pague|compre)( yo)?\b/g, /\b(la |lo )?(empresa)\b/g];

/** The part of a clause that says WHAT it was (not the kind, nor who paid, nor how much), as it was written. */
function conceptOf(clause: string): string | undefined {
  let words = plain(clause);
  const original = clause.trim();
  if (!words) return undefined;
  words = words.replace(KIND_PREFIX, '');
  const hadFigures = /^[\d.,]+\s*(mil)?\s*(soles?)?$/.test(words) || /^(s\/\.?\s*)[\d.,]+$/.test(words);
  const keepsDigits = /\d/.test(words) && !MONEY_MARKED.some((pattern) => pattern.test(words));
  if (!keepsDigits || hadFigures) for (const pattern of LEFTOVERS) words = words.replace(pattern, ' ');
  words = words.replace(/\b(de|del|en|por|para|la|el|lo|es|son|yo|mi|me)\b/g, (word, offset: number) => (offset === 0 || offset >= words.trimEnd().length - word.length ? ' ' : word)).replace(/\s+/g, ' ').trim();
  if (!words || /^(si|no|ok|listo|dale|gracias|hola|buenas|buenos dias|buenas tardes)$/.test(words)) return undefined;
  // Back to the words as written: from the first letter that survived.
  const start = plain(original).indexOf(words.split(' ')[0]!);
  const text = (start >= 0 ? original.slice(start) : words).replace(/\b(de |del )?(hoy|ayer|anteayer)\b/gi, '').replace(/\s+/g, ' ').replace(/[\s,;.:]+$/, '').trim();
  return text ? `${text.charAt(0).toLocaleUpperCase('es')}${text.slice(1)}` : undefined;
}

type Heard = Partial<Omit<LedgerDraft, 'hasVoucher' | 'dollars'>>;
const defined = (heard: Heard): Heard => Object.fromEntries(Object.entries(heard).filter(([, value]) => value !== undefined)) as Heard;

function kindOf(words: string): LedgerKind | undefined {
  const payment = PAYMENT_WORDS.test(words);
  if (payment && !/\b(gasto|gastos|compra|insumos?)\b/.test(words)) return 'payment';
  return EXPENSE_WORDS.test(words) ? 'expense' : payment ? 'payment' : undefined;
}

/** Who paid it: said, or answered when it was asked. */
function returnedOf(words: string, asked: LedgerAsk | undefined): boolean | undefined {
  if (NOT_RETURNED.test(words)) return false;
  if (RETURNED.test(words)) return true;
  if (asked !== 'reimbursable') return undefined;
  if (/(^| )(yo|mi|mio|mia|mis)( |$)|\btu\b/.test(words)) return true;
  return /\b(empresa|oficina|caja)\b/.test(words) ? false : undefined;
}

/** The concept: the longest of the clauses that say WHAT it was; asked for it, the whole answer is it. */
function conceptIn(text: string, accepts: boolean): string | undefined {
  if (!accepts) return undefined;
  return text.split(SEPARATORS).map(conceptOf).filter((clause): clause is string => Boolean(clause)).sort((a, b) => b.length - a.length)[0];
}

/** What one said, as a draft's parts. Nothing understood is `{}`: a value is never made up. */
export function ledgerHeardOf(text: string, now: Date, asked?: LedgerAsk, around?: LedgerKind): Heard {
  const words = plain(text);
  if (!words) return {};
  const kind = kindOf(words);
  const reimbursable = returnedOf(words, asked);
  const accepts = (kind !== undefined || around !== undefined || asked === 'concept') && asked !== 'reimbursable' && asked !== 'amount';
  return defined({ kind, amount: amountOf(words, asked), date: dayOf(words, now), reimbursable: kind === 'payment' ? undefined : reimbursable, concept: conceptIn(text, accepts) });
}

/* ---- the draft ---- */
export function withHeard(draft: LedgerDraft, heard: Heard): LedgerDraft {
  return { ...draft, ...heard };
}

/** The voucher's reading fills what was not said; what was said wins. A voucher in dollars never fills the soles. */
export function withVoucher(draft: LedgerDraft, reading: VoucherReading | null): LedgerDraft {
  const dollars = reading?.dollars === true;
  return {
    ...draft,
    hasVoucher: true,
    dollars,
    ...(draft.amount === undefined && reading?.amount !== undefined && !dollars ? { amount: reading.amount } : {}),
    ...(draft.date === undefined && reading?.date ? { date: reading.date } : {}),
    ...(draft.method === undefined && reading?.method ? { method: reading.method } : {}),
    ...(draft.reference === undefined && reading?.reference ? { reference: reading.reference } : {}),
  };
}

/** What is still missing, in the order it is asked; `null` when it can be confirmed. */
export function ledgerMissing(draft: LedgerDraft): Exclude<LedgerAsk, 'fix'> | null {
  if (!draft.kind) return 'kind';
  if (!draft.hasVoucher) return 'voucher';
  if (draft.amount === undefined) return 'amount';
  if (draft.kind === 'expense' && !draft.concept) return 'concept';
  if (draft.kind === 'expense' && draft.reimbursable === undefined) return 'reimbursable';
  return null;
}

/* ---- what Obrix says ---- */
export type LedgerLineId = 'hello' | 'askWhat' | 'askKind' | 'askVoucher' | 'askAmount' | 'askAmountSoles' | 'askConcept' | 'askReimbursable' | 'askFix' | 'confirm' | 'saved' | 'failed' | 'dropped' | 'bye' | 'noAction' | 'queued';
export type LedgerFacts = { kind?: LedgerKind; amount?: number; date?: string; method?: string; reference?: string; concept?: string; reimbursable?: boolean; message?: string };
/** A line is its id and the facts it names: the server builds what it says aloud from them, never from free text. */
export type LedgerLine = { id: LedgerLineId; facts?: LedgerFacts };

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DAY = /^\d{4}-(\d{2})-(\d{2})$/;
const spokenDay = (day: string): string => {
  const match = DAY.exec(day);
  return match ? `${Number(match[2])} de ${MONTHS[Number(match[1]) - 1] ?? ''}` : day;
};
const lowerFirst = (text: string) => `${text.charAt(0).toLocaleLowerCase('es')}${text.slice(1)}`;

function confirmText(facts: LedgerFacts, now: Date): string {
  const read = [
    facts.amount === undefined ? 'Leí el voucher' : `Leí ${moneyOf(facts.amount)}`,
    facts.date ? ` del ${spokenDay(facts.date)}` : '',
    facts.method ? `, ${facts.method.toLocaleLowerCase('es')}` : '',
    facts.reference && /^\d{1,12}$/.test(facts.reference) ? `, operación ${facts.reference.split('').join(' ')}` : '',
    '. ',
  ].join('');
  const note = facts.concept ? `: ${lowerFirst(facts.concept)}` : '';
  void now;
  const what = facts.kind === 'payment' ? `adelanto${note}` : `gasto ${facts.reimbursable ? 'reembolsable a tu nombre' : 'pagado por la empresa'}${note}`;
  return `${read}Lo registro como ${what}. ¿Lo registro?`;
}

const TEXT: Record<Exclude<LedgerLineId, 'confirm' | 'failed' | 'noAction'>, string> = {
  hello: 'Te escucho. Dime si es un adelanto o un gasto, y manda el voucher.',
  askWhat: 'No te escuché bien. Dime si es un adelanto del cliente o un gasto, y manda el voucher.',
  askKind: '¿Es un adelanto del cliente o un gasto del servicio?',
  askVoucher: 'Manda la foto del voucher y lo leo.',
  askAmount: '¿De cuánto es?',
  askAmountSoles: 'El voucher está en dólares. ¿Cuánto es en soles?',
  askConcept: '¿En qué se gastó?',
  askReimbursable: '¿Lo pagaste tú y hay que reembolsarte, o lo pagó la empresa?',
  askFix: '¿Qué corrijo?',
  saved: 'Listo, registrado. ¿Algo más?',
  queued: 'Sin señal: lo guardé y se registra cuando vuelva la conexión. ¿Algo más?',
  dropped: 'Descartado. ¿Qué registro?',
  bye: 'Perfecto. Cierro el micrófono.',
};

/** What the screen writes. */
export function ledgerLineText(line: LedgerLine, now: Date): string {
  if (line.id === 'confirm') return confirmText(line.facts ?? {}, now);
  if (line.id === 'noAction') return line.facts?.kind === 'expense' ? 'Los gastos no están activos en este espacio. Puedo registrar el adelanto del cliente.' : 'Registrar pagos no está activo para ti en este espacio.';
  if (line.id === 'failed') return line.facts?.message ? `No se pudo registrar: ${line.facts.message} Dime «sí» para intentarlo de nuevo.` : 'No se pudo registrar. Dime «sí» para intentarlo de nuevo.';
  return TEXT[line.id];
}

/** What the voice reads: the same, but a message that came from outside is never read aloud. */
export const ledgerSpeechText = (line: LedgerLine, now: Date): string => ledgerLineText(line.id === 'failed' ? { id: 'failed' } : line, now);

/* ---- the conversation ---- */
export type LedgerEvent = { t: 'heard'; text: string } | { t: 'voucher'; reading: VoucherReading | null } | { t: 'saved'; /** Kept on the phone: it goes out when the signal is back. */ kept?: true } | { t: 'failed'; message: string } | { t: 'unavailable'; kind: LedgerKind };
export type LedgerEffect = { t: 'say'; line: LedgerLine } | { t: 'submit'; draft: LedgerDraft } | { t: 'close' };

const factsOf = (draft: LedgerDraft): LedgerFacts => ({
  ...(draft.kind ? { kind: draft.kind } : {}),
  ...(draft.amount !== undefined ? { amount: draft.amount } : {}),
  ...(draft.date ? { date: draft.date } : {}),
  ...(draft.method ? { method: draft.method } : {}),
  ...(draft.reference ? { reference: draft.reference } : {}),
  ...(draft.concept ? { concept: draft.concept } : {}),
  ...(draft.reimbursable !== undefined ? { reimbursable: draft.reimbursable } : {}),
});
const say = (id: LedgerLineId, facts?: LedgerFacts): LedgerEffect => ({ t: 'say', line: facts ? { id, facts } : { id } });
const ASK_LINE: Record<Exclude<LedgerAsk, 'fix'>, LedgerLineId> = { kind: 'askKind', voucher: 'askVoucher', amount: 'askAmount', concept: 'askConcept', reimbursable: 'askReimbursable' };

/** After a change: ask what is missing, or ask to confirm. A payment without a day takes today's. */
function move(draft: LedgerDraft, now: Date): { state: LedgerState; effects: LedgerEffect[] } {
  const asked = ledgerMissing(draft);
  if (asked) return { state: { phase: 'collecting', draft, asked }, effects: [say(asked === 'amount' && draft.dollars ? 'askAmountSoles' : ASK_LINE[asked])] };
  const complete = { ...draft, date: draft.date ?? limaDayKey(now) };
  return { state: { phase: 'confirming', draft: complete }, effects: [say('confirm', factsOf(complete))] };
}

const hasData = (heard: Heard) => Object.keys(heard).length > 0;
const EXPLICIT_CONCEPT = /^(concepto|descripcion|nota)\b[:\s]+(.+)$/i;
type Step = { state: LedgerState; effects: LedgerEffect[] };

/** At the confirmation: only what is named changes (free words are no new concept unless said so); then yes, no, or ask again. */
function whileConfirming(state: LedgerState, text: string, heard: Heard, now: Date): Step {
  const explicit = EXPLICIT_CONCEPT.exec(text.trim());
  const { concept: _free, ...figures } = heard;
  const named = explicit ? { ...figures, concept: explicit[2]!.trim() } : figures;
  if (hasData(named)) return move(withHeard(state.draft, named), now);
  if (saidYes(text)) return { state: { ...state, phase: 'saving' }, effects: [{ t: 'submit', draft: state.draft }] };
  if (saidNo(text)) return { state: { phase: 'collecting', draft: state.draft, asked: 'fix' }, effects: [say('askFix')] };
  return { state, effects: [say('confirm', factsOf(state.draft))] };
}

/** Anywhere else: something understood goes into the draft; otherwise ask again, never guess. */
function whileCollecting(state: LedgerState, base: LedgerState, text: string, heard: Heard, now: Date): Step {
  const closing = saidLedgerClose(text) || (state.phase === 'saved' && saidNo(text) && !hasData(heard));
  if (closing) return { state: NEW_LEDGER, effects: [say('bye'), { t: 'close' }] };
  if (hasData(heard)) return move(withHeard(base.draft, heard), now);
  if (!base.draft.kind && !base.draft.hasVoucher) return { state: base, effects: [say('askWhat')] };
  if (state.asked === 'fix') return move(base.draft, now);
  const missing = ledgerMissing(base.draft);
  return { state: base, effects: [say(missing ? ASK_LINE[missing] : 'askKind')] };
}

/** One step: the event, the state it arrives in, and what to do about it. The state of a phase never moves by an event that is not its own. */
export function ledgerNext(state: LedgerState, event: LedgerEvent, now: Date): Step {
  const nothing = { state, effects: [] as LedgerEffect[] };
  if (event.t === 'saved') return state.phase === 'saving' ? { state: { phase: 'saved', draft: NEW_LEDGER.draft }, effects: [say(event.kept ? 'queued' : 'saved')] } : nothing;
  if (event.t === 'failed') return state.phase === 'saving' ? { state: { ...state, phase: 'confirming' }, effects: [say('failed', { message: event.message })] } : nothing;
  if (event.t === 'unavailable') {
    const { kind: _gone, ...rest } = state.draft;
    return { state: { phase: 'collecting', draft: rest as LedgerDraft, asked: 'kind' }, effects: [say('noAction', { kind: event.kind })] };
  }
  if (state.phase === 'saving') return nothing;
  const base = state.phase === 'saved' ? NEW_LEDGER : state;
  if (event.t === 'voucher') return move(withVoucher(base.draft, event.reading), now);
  const words = plain(event.text);
  if (!words) return nothing;
  if (CANCEL_WORDS.test(words)) return { state: NEW_LEDGER, effects: [say('dropped')] };
  const heard = ledgerHeardOf(event.text, now, base.asked, base.draft.kind);
  return state.phase === 'confirming' ? whileConfirming(state, event.text, heard, now) : whileCollecting(state, base, event.text, heard, now);
}

/** «Eso es todo», as one says it. */
export const saidLedgerClose = (text: string): boolean => LEDGER_CLOSE_WORDS.test(plain(text));

const LINE_IDS: readonly LedgerLineId[] = ['hello', 'askWhat', 'askKind', 'askVoucher', 'askAmount', 'askAmountSoles', 'askConcept', 'askReimbursable', 'askFix', 'confirm', 'saved', 'failed', 'dropped', 'bye', 'noAction', 'queued'];
const MAX_SOLES = 100_000_000;
const SAFE_WORDS = /^[\p{L}\p{N} .,\-/()%]{1,120}$/u;
const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const safeText = (value: unknown, max: number): string | undefined => (typeof value === 'string' && value.length <= max && SAFE_WORDS.test(value) ? value : undefined);

const FACT_PARSERS: { [K in keyof LedgerFacts]-?: (value: unknown) => LedgerFacts[K] | undefined } = {
  kind: (value) => (value === 'payment' || value === 'expense' ? value : undefined),
  amount: (value) => (typeof value === 'number' && Number.isFinite(value) && value > 0 && value < MAX_SOLES ? value : undefined),
  date: (value) => (typeof value === 'string' && DAY.test(value) ? value : undefined),
  method: (value) => safeText(value, 40),
  reference: (value) => (typeof value === 'string' && /^\d{1,12}$/.test(value) ? value : undefined),
  concept: (value) => safeText(value, 120),
  reimbursable: (value) => (typeof value === 'boolean' ? value : undefined),
  // What came from outside is never read aloud.
  message: () => undefined,
};

/**
 * A line that comes from outside (the phone asks the server to say it aloud): only its id and the facts it names, each
 * checked. What a free text said (`message`) is dropped: the voice never reads what the phone wrote. `null` when it is no line.
 */
export function ledgerLineOf(raw: unknown): LedgerLine | null {
  const input = record(raw);
  const id = LINE_IDS.find((one) => one === input.id);
  if (!id) return null;
  const given = record(input.facts);
  const facts = Object.fromEntries((Object.keys(FACT_PARSERS) as (keyof LedgerFacts)[]).flatMap((name) => {
    const value = FACT_PARSERS[name](given[name]);
    return value === undefined ? [] : [[name, value]];
  })) as LedgerFacts;
  return Object.keys(facts).length ? { id, facts } : { id };
}
