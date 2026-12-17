import type { PlantPace } from './unitMoments.js';
import { tankColorOf } from './tankColor.js';
import { plantCompanyOf, dispatchFileOf, plantOrderOf, type DispatchFile, type PlantCompany, type PlantOrder, type Production, type QueueCompany } from './plantDispatch.js';

/** The rest of the plant's page (prototype `lab`, `tanques`, `fin`): laboratory photos, tanks and production. PURE. */
type Raw = Record<string, unknown>;
const record = (value: unknown): Raw => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {});
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const amount = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const present = <T>(value: T | null): value is T => value !== null;

/* Laboratory */
export type LabFile = Omit<DispatchFile, 'thermometer'>;
export type LabOrder = PlantOrder & { files: LabFile[] };
export type LabDay = { day: string; companies: (PlantCompany & { canWrite: boolean })[]; orders: LabOrder[] };

function labOrderOf(raw: unknown): LabOrder | null {
  const order = plantOrderOf(raw);
  const files = record(raw).archivos;
  return order ? { ...order, files: Array.isArray(files) ? files.map(dispatchFileOf).filter(present).map(({ thermometer: _unused, ...file }) => file) : [] } : null;
}

export function labDayOf(raw: unknown): LabDay | null {
  const { fecha, empresas, pedidos } = record(raw);
  if (!text(fecha) || !Array.isArray(empresas) || !Array.isArray(pedidos)) return null;
  const companies = empresas.flatMap((one) => {
    const company = plantCompanyOf(one);
    return company ? [{ ...company, canWrite: record(one).puedeEscribir === true }] : [];
  });
  return { day: text(fecha), companies, orders: pedidos.map(labOrderOf).filter(present) };
}

/** One photo can belong to several orders of the day (Portal takes up to 20). */
export const LAB_ORDERS_MAX = 20;
export const toggleOrder = (chosen: readonly string[], orderId: string): string[] => {
  if (chosen.includes(orderId)) return chosen.filter((id) => id !== orderId);
  return chosen.length < LAB_ORDERS_MAX ? [...chosen, orderId] : [...chosen];
};
/** Only the orders of the companies where the person may write. */
export const labOrdersToFill = (lab: LabDay): LabOrder[] => lab.orders.filter((order) => lab.companies.some((company) => company.id === order.companyId && company.canWrite));

/* Tanks */
export type Tank = { id: string; name: string; capacityGal: number | null; levelCm: number | null; gallons: number | null; usableGal: number | null; /** Only asphalt does; unknown while Portal does not say what the tank holds, and then it is offered. */ takesAdditive: boolean; /** Its own, from Portal; null: the theme's. */ color: string | null };
export type TankAdditive = { gallons: number; additiveKg: number };

/** Portal's `contentType` of an asphalt tank. */
const ASPHALT = 'pen';
export function tanksOf(raw: unknown): Tank[] | null {
  const { tanques } = record(raw);
  if (!Array.isArray(tanques)) return null;
  return tanques.map(record).flatMap((tank) =>
    text(tank.id) && text(tank.nombre)
      ? [{ id: text(tank.id), name: text(tank.nombre), capacityGal: amount(tank.capacidadGal), levelCm: amount(tank.nivelCm), gallons: amount(tank.galones), usableGal: amount(tank.utilizablesGal), takesAdditive: !text(tank.contenido) || text(tank.contenido) === ASPHALT, color: tankColorOf(tank.color) }]
      : []
  );
}

export function tankAdditiveOf(raw: unknown): TankAdditive | null {
  const [gallons, additiveKg] = [amount(record(raw).galones), amount(record(raw).aditivoKg)];
  return gallons !== null && additiveKg !== null ? { gallons, additiveKg } : null;
}

const PERCENT = 100;
/** How full it is drawn; null without its capacity. */
export const tankFullness = (tank: Tank): number | null => (tank.capacityGal && tank.gallons !== null ? Math.min(PERCENT, Math.max(0, Math.round((tank.gallons / tank.capacityGal) * PERCENT))) : null);
const LEVEL_MAX_CM = 1000;
export function typedLevel(written: string): number | null {
  const value = written.trim() ? Number(written.trim().replace(',', '.')) : Number.NaN;
  return Number.isFinite(value) && value >= 0 && value <= LEVEL_MAX_CM ? value : null;
}
const THOUSANDS = /\B(?=(\d{3})+(?!\d))/g;
/** «5 400 gal»: by hand, because every phone formats numbers its own way. */
export const gallonsLine = (gallons: number): string => `${String(Math.round(gallons)).replace(THOUSANDS, ' ')} gal`;

/* Hours and days, always the plant's (Lima has no daylight saving). */
const LIMA_OFFSET_MS = -5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DAY = 10;
const ISO_MINUTE = 16;
const limaIso = (at: number): string => new Date(at + LIMA_OFFSET_MS).toISOString();
export const limaTime = (iso: string): string => (Number.isNaN(Date.parse(iso)) ? '' : limaIso(Date.parse(iso)).slice(ISO_DAY + 1, ISO_MINUTE));
export const limaDay = (now: number): string => limaIso(now).slice(0, ISO_DAY);

/** Today and the days before it: what the plant looks at (prototype `fecha`). */
export function queueDays(now: number, count: number): { day: string; label: string }[] {
  return Array.from({ length: count }, (_, back) => {
    const day = limaDay(now - back * DAY_MS);
    const [, month, date] = day.split('-');
    return { day, label: back === 0 ? 'Hoy' : back === 1 ? 'Ayer' : `${date}/${month}` };
  });
}

/* A laboratory photo travels and waits like any other, but for several orders at once instead of for a unit. */
const LAB_TARGET = 'lab:';
export const labTarget = (orderIds: readonly string[]): string => `${LAB_TARGET}${orderIds.join(',')}`;
export const labOrdersOf = (target: string): string[] | null => (target.startsWith(LAB_TARGET) ? target.slice(LAB_TARGET.length).split(',').filter(Boolean) : null);

/* Production */
const PRODUCTION_LABEL: Record<Production['state'], string> = { idle: 'Producción sin iniciar', running: 'Producción en marcha', ended: 'Producción terminada' };
/**
 * How a company's production stands, and what the person may do now (José 17/12): a truck on the move means it began, whoever told it,
 * so «Comenzar» goes; «Terminar» waits for the last one to leave. */
export function productionView({ production, canWrite }: QueueCompany, today: boolean, pace: PlantPace): { title: string; detail: string; running: boolean; canStart: boolean; canEnd: boolean } {
  const { since, by } = production;
  const state = production.state === 'idle' && pace.moving ? 'running' : production.state;
  const known = [since ? `${state === 'ended' ? 'A' : 'Desde'} las ${limaTime(since)}` : '', by ?? ''].filter(Boolean).join(' · ');
  const open = canWrite && today;
  const waiting = state === 'idle' ? 'Foto y aviso al grupo de planta' : state === 'running' && !pace.allOut ? 'Se termina al salir la última unidad' : '';
  return { title: PRODUCTION_LABEL[state], detail: known || waiting, running: state === 'running', canStart: open && state === 'idle', canEnd: open && state === 'running' && pace.allOut };
}
const PRODUCTION_REPEATED: Record<string, string> = { ya_iniciado: 'La producción ya estaba iniciada. No se avisó otra vez.', ya_terminado: 'La producción ya estaba terminada. No se avisó otra vez.' };
export const productionNotice = (code: string | undefined): string => (code && PRODUCTION_REPEATED[code]) || 'Aviso enviado al grupo de planta.';
export const additiveNotice = (code: string | undefined): string => (code === 'ya_avisado' ? 'Ya se había avisado este nivel.' : 'Aviso enviado al grupo de planta.');
export const additiveLine = ({ gallons, additiveKg }: TankAdditive): string => `${gallonsLine(gallons)} · ${additiveKg} kg de aditivo`;
