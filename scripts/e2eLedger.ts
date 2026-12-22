/**
 * «Cuenta» of a service with Obrix in the local E2E (José 18/12): `E2E_LEDGER=1 E2E_VOICE=1 E2E_LILA_CHAT=1 npx tsx
 * scripts/e2e-dali.ts` puts a client's channel with one service to collect, and answers as Portal does: the account and
 * the collection (they change with each payment), `registrar_pago` and `registrar_gasto` as forms with the service
 * filled in, the reading of a voucher, and what is registered. `GET :hook/ledger` lists what was registered;
 * `GET :hook/ledger?voucher=none|usual|dollars` picks what the next voucher «says». Everybody and everything is made up.
 */
type Raw = Record<string, unknown>;
type Post = (path: string, body: unknown, method?: string) => Promise<unknown>;

export const LEDGER_ON = process.env.E2E_LEDGER === '1';
export const LEDGER_CLIENT = '64b7f0c2a1b2c3d4e5f60801';
export const LEDGER_SERVICE = '64b7f0c2a1b2c3d4e5f60818';
const SERVICE_NAME = 'Asfaltado Av. Los Álamos QA';
/** Three services of the client, given oldest first: the app lists them newest first with their day (José 18/12). */
const OTHER_SERVICES = [
  { id: '64b7f0c2a1b2c3d4e5f60820', name: 'Sellado de juntas Av. Faucett QA', started_at: '2026-03-14', total: 9800 },
  { id: '64b7f0c2a1b2c3d4e5f60819', name: 'Bacheo Jr. Las Palmeras QA', started_at: '2026-10-28', total: 12600 },
];
const MAIN_STARTED = '2026-12-10';
/** An expense that was already there, so «Gastos» is never empty before the test registers its own. */
const SEED_EXPENSE = { date: '2026-12-17', amount: 45, description: 'Peaje', status: 'pagado', by: 'Rosa Díaz' };
const TOTAL = 48_000;
const NOTHING = { amount: null, currency: null, date: null, method: null, operation: null, reason: null };
const VOUCHERS: Record<string, Raw> = {
  usual: { ...NOTHING, amount: 5000, currency: 'PEN', date: '2026-12-18', method: 'transferencia', operation: '004512' },
  dollars: { ...NOTHING, amount: 1200, currency: 'USD', date: '2026-12-18', method: 'transferencia' },
  none: { ...NOTHING, reason: 'unreadable' },
  /** The fuel invoice José photographed on 18/12: the payment reader says it is no payment; the receipt reader reads it. */
  invoice: { ...NOTHING, reason: 'not_voucher' },
};
const INVOICE: Raw = { amount: 371.69, currency: 'PEN', date: '2026-12-17', payee: 'OPERGESAC', document: 'F002-0008916', description: 'Diesel B5 S50 · 17.393 GLL', reason: null };
let voucher = VOUCHERS.usual!;
let invoiceOn = false;
/** `?prefetch=off`: as in production, where nobody answers `forms.prefetch` yet. */
let prefetchOn = true;

type Entry = { kind: 'payment' | 'expense'; values: Raw; at: string };
const entries: Entry[] = [];
const collected = (): number => entries.filter((one) => one.kind === 'payment').reduce((sum, one) => sum + Number(one.values.monto ?? 0), 0);

const shortcut = (key: string, name: string) => ({ key, name, description: name });
export const LEDGER_SHORTCUTS = LEDGER_ON ? [shortcut('registrar_pago', 'Registrar pago'), shortcut('registrar_gasto', 'Registrar un gasto'), shortcut('registrar_gasto_de_servicio', 'Gasto servicio')] : [];

const service = { const: LEDGER_SERVICE, title: SERVICE_NAME };
const photo = (title: string, extra: Raw) => ({ type: 'array', items: { type: 'string', format: 'uri' }, title, 'x-input': 'photo', ...extra });
const form = (key: string, title: string, properties: Raw, required: string[]) => ({ response_type: 'form', form: { id: key, title, submit_label: title, schema: { type: 'object', properties, required } }, shareable: false });

/** As Portal publishes them (agentes 18/12): the payment takes one voucher, the expense a list of photos. */
const payment = (values: Raw) => form('registrar_pago', 'Registrar un pago de un servicio', {
  servicioId: { type: 'string', title: 'Servicio', oneOf: [service], ...(values.servicioId ? { default: values.servicioId } : {}) },
  fecha: { type: 'string', format: 'date', title: 'Fecha del pago' },
  monto: { type: 'number', title: 'Monto (S/)', exclusiveMinimum: 0, maximum: 10_000_000 },
  metodo: { type: 'string', title: 'Método', maxLength: 60 },
  referencia: { type: 'string', title: 'N.º de operación', maxLength: 60 },
  nota: { type: 'string', title: 'Nota', maxLength: 300 },
  voucherUrl: photo('Voucher', { minItems: 1, maxItems: 1, 'x-gallery': true, 'x-accept': ['image', 'pdf'] }),
}, ['servicioId', 'fecha', 'monto', 'voucherUrl']);
const expense = (values: Raw) => form('registrar_gasto', 'Registrar un gasto', {
  deQue: { type: 'string', enum: ['proyecto', 'servicio'], title: 'De qué', 'x-labels': { proyecto: 'Proyecto', servicio: 'Servicio' } },
  estado: { type: 'string', enum: ['pagado', 'por_pagar'], title: 'Estado', 'x-labels': { pagado: 'Pagado', por_pagar: 'Por pagar (reembolsable)' } },
  servicioId: { type: 'string', title: 'Servicio', oneOf: [service], ...(values.servicioId ? { default: values.servicioId } : {}) },
  monto: { type: 'number', title: 'Monto', exclusiveMinimum: 0 },
  fecha: { type: 'string', format: 'date', title: 'Fecha' },
  descripcion: { type: 'string', title: 'Descripción', maxLength: 120 },
  fotos: photo('Comprobante', { minItems: 1, maxItems: 6, 'x-gallery': true }),
  nota: { type: 'string', title: 'Nota', maxLength: 300 },
}, ['deQue', 'servicioId', 'monto', 'descripcion', 'fotos']);

/** The expense of the service's own Finanzas (agentes 05/11): partida, how it was paid, the supplier in the note. */
const serviceExpense = (values: Raw) => form('registrar_gasto_de_servicio', 'Registrar un gasto de un servicio', {
  servicioId: { type: 'string', title: 'Servicio', oneOf: [service], ...(values.servicioId ? { default: values.servicioId } : {}) },
  partidaId: { type: 'string', title: 'Partida', oneOf: [{ const: 'partida-combustible', title: 'Combustible' }] },
  monto: { type: 'number', title: 'Monto', exclusiveMinimum: 0 },
  fecha: { type: 'string', format: 'date', title: 'Fecha' },
  descripcion: { type: 'string', title: 'Descripción', maxLength: 120 },
  estado: { type: 'string', enum: ['pagado', 'por_pagar'], title: 'Estado', 'x-labels': { pagado: 'Pagado', por_pagar: 'Por pagar' } },
  metodo: { type: 'string', title: 'Medio de pago', maxLength: 60 },
  referencia: { type: 'string', title: 'N.º de operación', maxLength: 60 },
  fotos: photo('Comprobante', { minItems: 1, maxItems: 6, 'x-gallery': true }),
  nota: { type: 'string', title: 'Nota', maxLength: 120 },
}, ['servicioId', 'monto', 'descripcion', 'fotos']);

const money = (value: unknown) => `S/ ${Number(value).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;

function submitted(data: Raw): Raw {
  const values = (data.values ?? {}) as Raw;
  const kind = data.form_id === 'registrar_pago' ? 'payment' : 'expense';
  if (!(Number(values.monto) > 0)) return { errors: { monto: 'El monto debe ser mayor que cero.' } };
  entries.push({ kind, values, at: new Date().toISOString() });
  const what = kind === 'payment' ? `Pago registrado: ${money(values.monto)}` : `Gasto registrado: ${money(values.monto)}${values.estado === 'por_pagar' ? ' (por pagar)' : ''}`;
  return { response_type: 'ephemeral', text: `${what} · ${SERVICE_NAME}`, shareable: false };
}

const billing = () => ({ total: TOTAL, is_credit: false, collected: collected(), pending: TOTAL - collected(), items: [{ name: 'Asfaltado en caliente', total: TOTAL, invoiced: false }], payments: entries.filter((one) => one.kind === 'payment').map((one) => ({ date: String(one.values.fecha ?? '2026-12-18'), amount: Number(one.values.monto), method: one.values.metodo, reference: one.values.referencia })), expenses: [...entries.filter((one) => one.kind === 'expense').map((one) => ({ date: String(one.values.fecha ?? '2026-12-18'), amount: Number(one.values.monto), description: String(one.values.descripcion ?? 'Gasto'), status: one.values.estado, by: 'QA' })).reverse(), SEED_EXPENSE] });

const isLedgerForm = (id: unknown): boolean => id === 'registrar_pago' || id === 'registrar_gasto' || id === 'registrar_gasto_de_servicio';
const formOf = (data: Raw): Raw | null => {
  const values = (data.values ?? {}) as Raw;
  if (data.shortcut === 'registrar_pago') return payment(values);
  if (data.shortcut === 'registrar_gasto_de_servicio') return serviceExpense(values);
  return data.shortcut === 'registrar_gasto' ? expense(values) : null;
};

/** The answer to an event of «Cuenta», or null when the event is not one of them. */
export function ledgerAnswer(type: string | undefined, data: Raw | undefined): Raw | null {
  if (!LEDGER_ON || !data) return null;
  switch (type) {
    case 'client.account.requested': return { client: { id: LEDGER_CLIENT, name: 'CLIENTE QA-CUENTA' }, services: [...OTHER_SERVICES.map((one) => ({ id: one.id, name: one.name, total: one.total, collected: one.total, pending: 0, is_credit: false })), { id: LEDGER_SERVICE, name: SERVICE_NAME, total: TOTAL, collected: collected(), pending: TOTAL - collected(), is_credit: false }], quotes: [], credit_orders: [], pending: TOTAL - collected(), totals: { services: 3, quotes: 0, credit_orders: 0 } };
    case 'client.service.requested': return { service: { id: LEDGER_SERVICE, name: SERVICE_NAME, status: 'in_progress' }, orders: [], dispatches: [], reports: [], billing: billing() };
    case 'shortcut.invoked': return formOf(data);
    // The copies the phone keeps for «Cuenta» without signal (José 22/12), as Portal answers them.
    case 'forms.prefetch': return { forms: (prefetchOn && Array.isArray(data.shortcuts) ? data.shortcuts : []).flatMap((shortcut) => { const answer = formOf({ shortcut }); return answer ? [{ shortcut, form: answer.form }] : []; }) };
    case 'photo.read.requested': return data.kind === 'voucher' ? voucher : data.kind === 'expense' ? (invoiceOn ? INVOICE : { ...NOTHING, reason: 'not_receipt' }) : { level_cm: null, reason: 'unavailable' };
    case 'form.submitted': return isLedgerForm(data.form_id) ? submitted(data) : null;
    default: return null;
  }
}

/** How long Portal takes: long enough to see the «trabajando» line. */
export const ledgerDelayMs = (raw: string): number => (!LEDGER_ON ? 0 : raw.includes('photo.read.requested') ? 1800 : raw.includes('shortcut.invoked') ? 600 : 0);

/** `GET /ledger`: what was registered; `?voucher=` picks what the next voucher says; `?prefetch=off` answers no form copies. */
export function ledgerSwitches(search: URLSearchParams): { entries: Entry[]; collected: number } {
  const prefetch = search.get('prefetch');
  if (prefetch) prefetchOn = prefetch !== 'off';
  const next = search.get('voucher');
  if (next && VOUCHERS[next]) {
    voucher = VOUCHERS[next]!;
    invoiceOn = next === 'invoice';
  }
  return { entries, collected: collected() };
}

/** The client's channel as Portal opens it: the QA admin is inside and sees money. */
export async function seedLedgerClient(post: Post): Promise<void> {
  if (!LEDGER_ON) return;
  await post(`/bots/clients/${LEDGER_CLIENT}`, { name: 'CLIENTE QA-CUENTA', last_activity_at: new Date().toISOString(), last_order_at: null, services: [...OTHER_SERVICES.map((one) => ({ id: one.id, name: one.name, status: 'in_progress', started_at: one.started_at })), { id: LEDGER_SERVICE, name: SERVICE_NAME, status: 'in_progress', started_at: MAIN_STARTED }] }, 'PUT');
}
