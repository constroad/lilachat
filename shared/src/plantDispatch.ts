/**
 * The plant's dispatches inside Obrix (José 16/12/2026; contract: Portal
 * `specs/DISPATCH-OBRIX.spec.md` §3, prototype `out_o9/v12`). Portal keeps the
 * data and agentes carries it; here the answer is read into what the screens
 * draw. PURE. What does not come in the answer is never made up: a row that
 * cannot be read is left out.
 */

/** The ⚡ action that opens the screen, and the permission for every read and write. */
export const DISPATCH_SHORTCUT = 'cola_de_despachos';

export type PlantCompany = { id: string; name: string; short: string; /** Its brand's color, from Portal; absent when it is not one. */ color?: string };
export type Production = { state: 'idle' | 'running' | 'ended'; since?: string; by?: string };
export type QueueCompany = PlantCompany & { production: Production; tanks: boolean; /** False: the person only looks; no action is drawn. */ canWrite: boolean };
export type PlantOrder = { id: string; companyId: string; client: string; site: string; mix: string; plannedM3: number | null; dispatchedM3: number };
export type DispatchState = 'pending' | 'progress' | 'dispatched';
export type DispatchTruck = { id: string; plate: string; m3: number | null; measured: boolean };
export type DispatchDriver = { name: string; licenseEnd: string; complete: boolean };
export type DispatchFile = { id: string; name: string; kind: 'photo' | 'video'; thermometer: boolean; takenAt?: string; url: string; thumbUrl: string; downloadUrl: string };
export type MissingField = { field: string; text: string };
export type PlantDispatch = {
  id: string;
  orderId: string;
  company: PlantCompany;
  client: string;
  site: string;
  mix: string;
  unit: number | null;
  state: DispatchState;
  m3: number;
  plant: { id: string; name: string } | null;
  /** Nobody said yet which plant the order leaves from: it may be another's, and the row says so. */
  siteless: boolean;
  truck: DispatchTruck | null;
  driver: DispatchDriver | null;
  temperature: number | null;
  temperatureSource: 'photo' | 'manual' | null;
  evidenceCount: number;
  /** How to load the hopper («menos 0.42 bachadas»). */
  instruction: string;
  departedAt: string | null;
  voucher: string | null;
  missing: MissingField[];
  lastUnit: boolean;
  /** Only when one dispatch was asked for. */
  files: DispatchFile[] | null;
};
export type PlantQueue = { day: string; companies: QueueCompany[]; orders: PlantOrder[]; dispatches: PlantDispatch[] };

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {});
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const amount = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const present = <T>(value: T | null): value is T => value !== null;
const httpsOf = (value: unknown): string => (text(value).startsWith('https://') ? text(value) : '');

const COLOR = /^#[0-9a-f]{6}$/i;
const SHORT_LENGTH = 2;
export function plantCompanyOf(raw: unknown): PlantCompany | null {
  const { id, nombre, siglas, color } = record(raw);
  if (!text(id) || !text(nombre)) return null;
  const short = text(siglas) || text(nombre).slice(0, SHORT_LENGTH).toUpperCase();
  return { id: text(id), name: text(nombre), short, ...(COLOR.test(text(color)) ? { color: text(color) } : {}) };
}

const PRODUCTION_STATES: Record<string, Production['state']> = { sin_iniciar: 'idle', en_marcha: 'running', terminada: 'ended' };
function productionOf(raw: unknown): Production {
  const { estado, desde, por } = record(raw);
  return { state: PRODUCTION_STATES[text(estado)] ?? 'idle', ...(text(desde) ? { since: text(desde) } : {}), ...(text(por) ? { by: text(por) } : {}) };
}

function queueCompanyOf(raw: unknown): QueueCompany | null {
  const company = plantCompanyOf(raw);
  const { produccion, tanques, puedeEscribir } = record(raw);
  return company ? { ...company, production: productionOf(produccion), tanks: tanques === true, canWrite: puedeEscribir === true } : null;
}

export function plantOrderOf(raw: unknown): PlantOrder | null {
  const { id, empresaId, cliente, obra, diseno, programadoM3, despachadoM3 } = record(raw);
  if (!text(id) || !text(empresaId)) return null;
  return { id: text(id), companyId: text(empresaId), client: text(cliente), site: text(obra), mix: text(diseno), plannedM3: amount(programadoM3), dispatchedM3: amount(despachadoM3) ?? 0 };
}

export function dispatchFileOf(raw: unknown): DispatchFile | null {
  const { id, nombre, tipo, clase, tomadaEl, url, miniaturaUrl, descargaUrl } = record(raw);
  const address = httpsOf(url);
  if (!text(id) || !address) return null;
  return { id: text(id), name: text(nombre), kind: tipo === 'video' ? 'video' : 'photo', thermometer: clase === 'termometro', ...(text(tomadaEl) ? { takenAt: text(tomadaEl) } : {}), url: address, thumbUrl: httpsOf(miniaturaUrl) || address, downloadUrl: httpsOf(descargaUrl) || address };
}

export function dispatchTruckOf(raw: unknown): DispatchTruck | null {
  const { id, placa, m3, cubicado } = record(raw);
  return text(id) && text(placa) ? { id: text(id), plate: text(placa), m3: amount(m3), measured: cubicado === true } : null;
}

export function dispatchDriverOf(raw: unknown): DispatchDriver | null {
  const { nombre, licenciaFinal, completo } = record(raw);
  return text(nombre) ? { name: text(nombre), licenseEnd: text(licenciaFinal), complete: completo === true } : null;
}

const namedOf = (raw: unknown): { id: string; name: string } | null => {
  const { id, nombre } = record(raw);
  return text(id) && text(nombre) ? { id: text(id), name: text(nombre) } : null;
};

export const missingFieldsOf = (raw: unknown): MissingField[] => list(raw).map(record).flatMap(({ campo, texto }) => (text(texto) ? [{ field: text(campo), text: text(texto) }] : []));

const STATES: Record<string, DispatchState> = { pendiente: 'pending', progreso: 'progress', despachado: 'dispatched' };
const SOURCES: Record<string, 'photo' | 'manual'> = { foto: 'photo', manual: 'manual' };

const filesOf = (raw: unknown): DispatchFile[] | null => (Array.isArray(raw) ? raw.map(dispatchFileOf).filter(present) : null);

/** One row of the queue, or what a write answers as `despacho`. */
export function plantDispatchOf(raw: unknown): PlantDispatch | null {
  const row = record(raw);
  const company = plantCompanyOf(row.empresa);
  const state = STATES[text(row.estado)];
  if (!text(row.id) || !company || !state) return null;
  return {
    id: text(row.id),
    orderId: text(row.pedidoId),
    company,
    client: text(row.cliente),
    site: text(row.obra),
    mix: text(row.diseno),
    unit: amount(row.unidad),
    state,
    m3: amount(row.m3) ?? 0,
    plant: namedOf(row.planta),
    siteless: row.sinSede === true,
    truck: dispatchTruckOf(row.volquete),
    driver: dispatchDriverOf(row.chofer),
    temperature: amount(row.temperatura),
    temperatureSource: SOURCES[text(row.temperaturaOrigen)] ?? null,
    evidenceCount: amount(row.evidencias) ?? 0,
    instruction: text(row.instruccion),
    departedAt: text(row.salida) || null,
    voucher: text(row.vale) || null,
    missing: missingFieldsOf(row.falta),
    lastUnit: record(row.alTerminar).ultimaUnidad === true,
    files: filesOf(row.archivos),
  };
}

/** Null when it is not a queue: the screen says it could not be read instead of showing an empty day. */
export function plantQueueOf(raw: unknown): PlantQueue | null {
  const body = record(raw);
  if (!text(body.fecha) || !Array.isArray(body.empresas) || !Array.isArray(body.despachos)) return null;
  const dispatches = body.despachos.map(plantDispatchOf).filter(present);
  // Asked for one unit, its photos come beside its row.
  const files = dispatches.length === 1 ? filesOf(body.archivos) : null;
  return {
    day: text(body.fecha),
    companies: body.empresas.map(queueCompanyOf).filter(present),
    orders: list(body.pedidos).map(plantOrderOf).filter(present),
    dispatches: files ? dispatches.map((row) => ({ ...row, files })) : dispatches,
  };
}

export type DispatchOptions = { trucks: DispatchTruck[]; drivers: (DispatchDriver & { id: string })[]; plants: { id: string; name: string }[] };
/** `opciones_de_despacho`: the fleet, the drivers and the plants of that dispatch's company. */
export function dispatchOptionsOf(raw: unknown): DispatchOptions | null {
  const body = record(raw);
  if (!Array.isArray(body.volquetes) || !Array.isArray(body.choferes)) return null;
  const drivers = body.choferes.flatMap((one) => {
    const driver = dispatchDriverOf(one);
    const id = text(record(one).id);
    return driver && id ? [{ ...driver, id }] : [];
  });
  return { trucks: body.volquetes.map(dispatchTruckOf).filter(present), drivers, plants: list(body.plantas).map(namedOf).filter(present) };
}
