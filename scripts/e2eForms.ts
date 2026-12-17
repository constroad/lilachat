/**
 * The forms by steps of the local E2E (José 16/12): `E2E_FORMS=today|next npx tsx scripts/e2e-dali.ts` installs the four
 * approved actions, and one that keeps its sheet, and answers them as agentes does. `today`: what the products publish
 * now. `next`: the state of the day, the projects with their dates, the PDF and the reading of a photo. The mode changes
 * without restarting: `GET :hook/forms?mode=next`. Everybody and everything here is made up.
 */
type Values = Record<string, unknown>;
type Row = { const: string; title: string } & Record<string, unknown>;
export type FormsMode = 'today' | 'next';
let mode: FormsMode | null = process.env.E2E_FORMS === 'next' ? 'next' : process.env.E2E_FORMS ? 'today' : null;
export const setFormsMode = (next: string | null): void => void (mode = next === 'next' ? 'next' : 'today');

/** A payment whose service the place already knows; its form comes late (`GET :hook/known-payment`). */
export const KNOWN_PAYMENT = 'qa_pago_desde_cobranza';
export const KNOWN_SERVICE = '6ad95d52d225a79c08000301';
export const knownPaymentForm = () => payment({});

const shortcut = (key: string, name: string) => ({ key, name, description: name });
/** The payment has its button in a client's channel and never the ⚡: these two open the same form, empty or from a service. */
export const FORM_SHORTCUTS = mode ? [shortcut('registrar_asistencia', 'Asistencia'), shortcut('registrar_recepcion_material', 'Ingreso de material'), shortcut('registrar_pago', 'Registrar pago'), shortcut('registrar_medida_tanque', 'Medir tanque'), shortcut('registrar_horometro', 'Registrar horómetro'), shortcut('registrar_gasto', 'Registrar un gasto'), shortcut('registrar_movimiento_material', 'Mover material'), shortcut('qa_pago', 'Registrar pago'), shortcut('qa_pago_del_servicio', 'Pago del servicio'), shortcut(KNOWN_PAYMENT, 'Pago desde la Cobranza')] : [];

const id = (n: number) => `6ad95d52d225a79c0800${String(n).padStart(4, '0')}`;
const rows = (from: number, titles: string[]): Row[] => titles.map((title, index) => ({ const: id(from + index), title }));
const photos = (title: string) => ({ type: 'array', items: { type: 'string', format: 'uri' }, minItems: 1, maxItems: 6, title, 'x-input': 'photo' });
const form = (key: string, title: string, properties: Values, required: string[], text?: string) => ({ response_type: 'form', ...(text ? { text } : {}), form: { id: key, title, submit_label: title, schema: { type: 'object', properties, required } }, shareable: false });

const PEOPLE = ['Andrés Quispe', 'Beto Ramos', 'Carlos Soto', 'Diego Paredes', 'Elena Flores', 'Fredy Huamán', 'Gloria Mena', 'Hugo Salcedo', 'Iván Torres'];
const day = (marcas: Values, siguiente: string, more: Values = {}) => ({ marcas, siguiente, firmaRefrigerio: !('refrigerio' in marcas), turnosCerradosHoy: 0, ...more });
const since = (desde: string, deAyer = false) => ({ turnoAbierto: { desde, fecha: deAyer ? '2026-12-15' : '2026-12-16', deAyer } });
/** As agentes sends it beside the options, from Inframaq's `estado_para_marcar`. The last one comes without it. */
const STATUS = [day({}, 'ingreso'), day({ ingreso: '07:02' }, 'refrigerio', since('07:02')), day({ ingreso: '06:55', refrigerio: '12:30', retorno: '13:15' }, 'salida', since('06:55')), day({ ingreso: '19:00' }, 'salida', since('19:00', true)), day({}, 'ingreso'), day({ ingreso: '07:00', salida: '17:30' }, 'ingreso', { turnosCerradosHoy: 1 }), day({ ingreso: '07:10', refrigerio: '12:40' }, 'retorno', since('07:10')), day({}, 'ingreso')];
const ACTIONS = { ingreso: 'Ingreso', refrigerio: 'Salida a refrigerio', retorno: 'Retorno de refrigerio', salida: 'Salida' };

function attendance() {
  const status = Object.fromEntries(STATUS.map((value, index) => [id(100 + index), value]));
  return form('registrar_asistencia', 'Marcar asistencia', {
    empleadoId: { type: 'string', title: 'Tu nombre', oneOf: rows(100, PEOPLE), ...(mode === 'next' ? { 'x-status': status } : {}) },
    accion: { type: 'string', enum: Object.keys(ACTIONS), 'x-labels': ACTIONS, title: 'Marca' },
    ubicacion: { type: 'object', title: 'Ubicación', 'x-input': 'location' },
    foto: { type: 'string', format: 'uri', title: 'Foto', 'x-input': 'photo' },
    actividades: { type: 'string', maxLength: 300, title: 'Actividades', 'x-visible-if': { accion: ['salida'] } },
  }, ['empleadoId', 'accion', 'ubicacion', 'foto']);
}

const MATERIALS = [['Arena zarandeada', 'Piedra chancada 1/2"', 'Confitillo', 'Filler'], ['Arena chancada', 'Piedra chancada 3/4"']];
function material(values: Values) {
  const owner = [id(200), id(201)].indexOf(String(values.duenoId ?? ''));
  const required = ['duenoId', ...(owner >= 0 ? ['materialId', 'transportistaId', 'canteraId'] : []), 'fletero', 'm3', 'fotos'];
  return form('registrar_recepcion_material', 'Registrar un ingreso de material', {
    duenoId: { type: 'string', title: '¿De quién es?', maxLength: 64, oneOf: rows(200, ['Constroad QA', 'Globofast QA']), 'x-refresh': true, ...(owner >= 0 ? { default: values.duenoId } : {}) },
    ...(owner >= 0 ? {
      materialId: { type: 'string', title: 'Material', oneOf: rows(210 + owner * 10, MATERIALS[owner]!) },
      transportistaId: { type: 'string', title: 'Transportista', oneOf: rows(240, ['Transportes Ríos QA', 'Volquetes del Norte QA', 'Carga Segura QA']) },
      canteraId: { type: 'string', title: 'Cantera', oneOf: rows(250, ['Cantera San Martín QA', 'Cantera Río Seco QA', 'Cantera La Gloria QA']) },
    } : {}),
    fletero: { type: 'string', title: 'Fletero o placa', minLength: 1, maxLength: 60, 'x-width': 'half' },
    m3: { type: 'number', title: 'Cubos', exclusiveMinimum: 0, maximum: 500, 'x-unit': 'm³', 'x-width': 'half' },
    fotos: photos('Fotos de la carga'),
    fecha: { type: 'string', format: 'date', title: 'Fecha de ingreso', 'x-width': 'half' },
    nota: { type: 'string', title: 'Observación', maxLength: 300 },
  }, required);
}

const SERVICES: [string, string, string | null, string | null][] = [['Parchado Av. Miraflores QA', 'Constructora Andina QA', '2026-10-05', '2026-10-12'], ['Mantenimiento Av. Los Olivos QA', 'Constructora Andina QA', '2026-12-02', '2026-12-18'], ['Jr. Las Palmas, cuadras 4 a 9 QA', 'Vías del Sur QA', '2026-11-24', null], ['Losa deportiva QA', 'Vías del Sur QA', null, null]];
const PROJECTS: [string, string | null, string | null][] = [['Mejoramiento Huachipa QA', '2026-09-01', '2026-11-30'], ['Planta nueva Lurín QA', '2026-11-10', null]];
function payment(values: Values) {
  const knows = mode === 'next';
  const services = rows(300, SERVICES.map(([title]) => title)).map((row, index) => (knows ? { ...row, description: SERVICES[index]![1], 'x-start': SERVICES[index]![2], 'x-end': SERVICES[index]![3] } : row));
  const projects = rows(320, PROJECTS.map(([title]) => title)).map((row, index) => ({ ...row, 'x-start': PROJECTS[index]![1], 'x-end': PROJECTS[index]![2] }));
  return form('registrar_pago', 'Registrar un pago de un servicio', {
    servicioId: { type: 'string', title: 'Servicio', maxLength: 24, oneOf: services, ...(values.servicioId ? { default: values.servicioId } : {}) },
    ...(knows ? { proyectoId: { type: 'string', title: 'Proyecto', maxLength: 24, oneOf: projects } } : {}),
    fecha: { type: 'string', format: 'date', title: 'Fecha del pago' },
    monto: { type: 'number', title: 'Monto (S/)', exclusiveMinimum: 0, maximum: 10_000_000 },
    metodo: { type: 'string', title: 'Método', maxLength: 60 },
    referencia: { type: 'string', title: 'N.º de operación', maxLength: 60 },
    nota: { type: 'string', title: 'Nota', maxLength: 300 },
    voucherUrl: { type: 'string', format: 'uri', title: 'Voucher', 'x-input': 'photo', 'x-gallery': true, ...(knows ? { 'x-accept': ['image', 'pdf'] } : {}) },
  }, [...(knows ? [] : ['servicioId']), 'fecha', 'monto', 'voucherUrl']);
}

const TANKS: [string, string, number][] = [['Tanque 1 QA', 'Asfalto PEN 60/70. Ayer 138 cm', 0.62], ['Tanque 2 QA', 'Petróleo. Ayer 64 cm', 0.35], ['Tanque 3 QA', 'Emulsión. Ayer 90 cm', 0.48]];
const tank = () => form('registrar_medida_tanque', 'Registrar una medida de tanque', {
  tanqueId: { type: 'string', title: 'Tanque', oneOf: rows(400, TANKS.map(([title]) => title)).map((row, index) => (mode === 'next' ? { ...row, description: TANKS[index]![1], 'x-level': TANKS[index]![2] } : row)) },
  evento: { type: 'string', enum: ['medida', 'recarga', 'ajuste'], title: 'Evento', 'x-labels': { medida: 'Medida', recarga: 'Recarga', ajuste: 'Ajuste' } },
  nivelCm: { type: 'number', title: 'Nivel', minimum: 0, maximum: 2000, 'x-unit': 'cm' },
  fotos: photos('Fotos de la wincha'),
  nota: { type: 'string', title: 'Observación', minLength: 1, maxLength: 300 },
  medidoEn: { type: 'string', format: 'date-time', title: 'Fecha y hora' },
}, ['tanqueId', 'evento', 'nivelCm', 'fotos', 'nota']);

/** One that was not approved: it keeps its sheet. */
const hourMeter = () => form('registrar_horometro', 'Registrar horómetro', { equipoId: { type: 'string', title: 'Equipo', oneOf: rows(500, ['Planta QA', 'Cargador QA']) }, lectura: { type: 'number', title: 'Horómetro', minimum: 0, 'x-unit': 'h' }, fecha: { type: 'string', format: 'date', title: 'Día de la lectura' }, nota: { type: 'string', maxLength: 300, title: 'Nota' } }, ['equipoId', 'lectura']);

/** Not by steps either: its services and projects open the searchable list, with their dates (José 16/12). */
function expense() {
  const dated = (from: number, list: [string, string | null, string | null][]) => rows(from, list.map(([title]) => title)).map((row, index) => (mode === 'next' ? { ...row, 'x-start': list[index]![1], 'x-end': list[index]![2] } : row));
  const services: [string, string | null, string | null][] = [...SERVICES.map(([title, , start, end]): [string, string | null, string | null] => [title, start, end]), ...Array.from({ length: 8 }, (_, index): [string, string | null, string | null] => [`Mantenimiento de la carretera central, tramo ${index + 1} QA`, `2026-0${index + 1}-10`, `2026-0${index + 1}-25`])];
  return form('registrar_gasto', 'Registrar un gasto', { servicioId: { type: 'string', title: 'Servicio', oneOf: dated(300, services) }, proyectoId: { type: 'string', title: 'Proyecto', oneOf: dated(320, PROJECTS) }, monto: { type: 'number', title: 'Monto', exclusiveMinimum: 0 } }, ['servicioId', 'monto']);
}

/** As Portal publishes it (17/12): no date, so its hour is the one of `done_at`. */
const MOVES = { ingreso: 'Ingreso', salida: 'Salida', ajuste: 'Ajuste por conteo' };
const movement = () => form('registrar_movimiento_material', 'Registrar un movimiento de material', {
  materialId: { type: 'string', title: 'Material', oneOf: rows(210, MATERIALS[0]!) },
  tipo: { type: 'string', enum: Object.keys(MOVES), title: 'Tipo', 'x-labels': MOVES },
  cantidad: { type: 'number', title: 'Cantidad', exclusiveMinimum: 0, maximum: 100_000 },
  nota: { type: 'string', title: 'Observación', maxLength: 300 },
}, ['materialId', 'tipo', 'cantidad']);

const FORMS: Record<string, (values: Values) => Record<string, unknown>> = { registrar_asistencia: attendance, registrar_recepcion_material: material, registrar_pago: payment, registrar_medida_tanque: tank, registrar_horometro: hourMeter, registrar_gasto: expense, registrar_movimiento_material: movement, qa_pago: payment, qa_pago_del_servicio: () => payment({ servicioId: id(301) }) };
const MAX_CM = 300;

/** A voucher as agentes answers it (16/12): `GET :hook/voucher-reply?as=partial` picks the next ones. */
const NOTHING_READ = { amount: null, currency: null, date: null, method: null, operation: null, reason: null };
const VOUCHERS: Record<string, Record<string, unknown>> = {
  usual: { ...NOTHING_READ, amount: 4500, currency: 'PEN', date: '2026-12-16', method: 'transferencia' },
  whole: { ...NOTHING_READ, amount: 4500.5, currency: 'PEN', date: '2026-12-15', method: 'Yape', operation: '0738346' },
  partial: { ...NOTHING_READ, amount: 1, currency: 'PEN', date: '2026-12-16' },
  dollars: { ...NOTHING_READ, amount: 1200, currency: 'USD', date: '2026-12-16', method: 'transferencia' },
  nothing: { ...NOTHING_READ, reason: 'unreadable' },
};
let voucher = VOUCHERS.usual!;
export const pickVoucher = (name: string): boolean => {
  voucher = VOUCHERS[name] ?? voucher;
  return name in VOUCHERS;
};

type EventData = { shortcut?: string; shortcuts?: string[]; form_id?: string; kind?: string; values?: Values };
/** Null when the event is not one of these. */
export function formsAnswer(type: string | undefined, data: EventData | undefined): Record<string, unknown> | null {
  if (!mode || !data) return null;
  if (type === 'shortcut.invoked') return FORMS[data.shortcut ?? '']?.(data.values ?? {}) ?? null;
  // What the phone keeps for when there is no signal (José 17/12): each form, and the material's with each company.
  if (type === 'forms.prefetch') return { forms: (data.shortcuts ?? []).filter((key) => FORMS[key]).map((key) => ({ shortcut: key, ...FORMS[key]!({}), ...(key === 'registrar_recepcion_material' ? { variants: [200, 201].map((owner) => ({ values: { duenoId: id(owner) }, ...material({ duenoId: id(owner) }) })) } : {}) })) };
  if (type === 'photo.read.requested') {
    if (mode === 'today') return data.kind === 'voucher' ? { ...NOTHING_READ, reason: 'unavailable' } : { level_cm: null, reason: 'unavailable' };
    return data.kind === 'voucher' ? voucher : { level_cm: 112, reason: null };
  }
  if (type !== 'form.submitted' || !FORMS[data.form_id ?? '']) return null;
  if (Number(data.values?.nivelCm) > MAX_CM) return { errors: { nivelCm: `Pasa del alto del tanque: ${MAX_CM} cm.` } };
  return { response_type: 'ephemeral', text: 'Guardado en la prueba local.', shareable: false };
}
/** How long the product takes: long enough to see each wait. */
export const formsDelayMs = (raw: string): number => (!mode ? 0 : raw.includes('photo.read.requested') ? (mode === 'next' ? 2500 : 0) : raw.includes('shortcut.invoked') ? 700 : 0);
