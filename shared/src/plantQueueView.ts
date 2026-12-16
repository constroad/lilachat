import { queueDays } from './plantExtras.js';
import type { PlantCompany, PlantDispatch, PlantOrder, PlantQueue, QueueCompany } from './plantDispatch.js';

/** What the day's queue shows (prototype `cola`): which rows, in what order, and how far each order is. PURE. */
export type QueueSegment = 'queue' | 'dispatched';

/** Whose dispatch it is, only when the plant works for more than one company (José 16/12): on every row and through the whole unit. */
export const showsCompany = (queue: { companies: readonly unknown[] }): boolean => queue.companies.length > 1;

const HEX_PAIRS = [1, 3, 5] as const;
const LUMA = [0.299, 0.587, 0.114] as const;
const LIGHT_FROM = 160;
/** White letters on a dark brand color, dark ones on a light one. */
export const letterOn = (color: string): 'light' | 'dark' => (HEX_PAIRS.reduce((sum, at, index) => sum + Number.parseInt(color.slice(at, at + 2), 16) * LUMA[index]!, 0) >= LIGHT_FROM ? 'dark' : 'light');

const isOut = (dispatch: PlantDispatch) => dispatch.state === 'dispatched';
const inCompany = (companyId: string | null) => (row: { company: PlantCompany }) => companyId === null || row.company.id === companyId;

export function queueCounts(queue: PlantQueue, companyId: string | null = null): { trips: number; waiting: number; dispatched: number } {
  const rows = queue.dispatches.filter(inCompany(companyId));
  const dispatched = rows.filter(isOut).length;
  return { trips: rows.length, waiting: rows.length - dispatched, dispatched };
}

/** The queue: what is being loaded first, then Portal's order. Dispatched: the last one out on top; one without its time, at the end. */
export function queueRows(queue: PlantQueue, segment: QueueSegment, companyId: string | null): PlantDispatch[] {
  const rows = queue.dispatches.filter(inCompany(companyId)).filter((row) => isOut(row) === (segment === 'dispatched'));
  if (segment === 'queue') return rows.sort((a, b) => Number(b.state === 'progress') - Number(a.state === 'progress'));
  const leftAt = (row: PlantDispatch) => (row.departedAt ? Date.parse(row.departedAt) || 0 : 0);
  return rows.sort((a, b) => leftAt(b) - leftAt(a));
}

export type CompanyChip = { id: string | null; label: string };
/** «Todas», then each company with its trips; none with a single company. */
export function companyChips(queue: PlantQueue): CompanyChip[] {
  if (!showsCompany(queue)) return [];
  return [{ id: null, label: 'Todas' }, ...queue.companies.map((company) => ({ id: company.id, label: `${company.name} · ${queueCounts(queue, company.id).trips}` }))];
}

export type PlantOrderProgress = PlantOrder & { company: QueueCompany | undefined; /** 0 to 100 for the bar; null when nobody said how much was ordered. */ percent: number | null };
const FULL = 100;
/** By cubic meters, never by trucks (José 03/09): what is missing the most goes first; more than ordered is shown as it is. */
export function orderProgress(queue: PlantQueue, companyId: string | null = null): PlantOrderProgress[] {
  const left = (order: PlantOrder) => (order.plannedM3 ? order.plannedM3 - order.dispatchedM3 : -Infinity);
  return queue.orders
    .filter((order) => companyId === null || order.companyId === companyId)
    .map((order) => ({ ...order, company: queue.companies.find((company) => company.id === order.companyId), percent: order.plannedM3 ? Math.min(FULL, Math.round((order.dispatchedM3 / order.plannedM3) * FULL)) : null }))
    .sort((a, b) => left(b) - left(a));
}

export type UnitMark = 'out' | 'this' | 'waiting';
/** The order's units of the day in a row, with this one marked (prototype `.seg7`). */
export function unitMarks(queue: PlantQueue, dispatch: PlantDispatch): { marks: UnitMark[]; line: string } {
  const others = queue.dispatches.filter((row) => row.orderId === dispatch.orderId && row.id !== dispatch.id);
  const out = others.filter(isOut).length;
  const waiting = others.length - out;
  const thisOut = isOut(dispatch);
  const marks: UnitMark[] = [...Array<UnitMark>(out).fill('out'), 'this', ...Array<UnitMark>(waiting).fill('waiting')];
  const dispatched = out + Number(thisOut);
  const parts = [`${dispatched} ${dispatched === 1 ? 'despachado' : 'despachados'}`, ...(thisOut ? [] : ['este viaje']), `${waiting} en espera`];
  return { marks, line: parts.join(', ') };
}

/** A write answers the row as it stands: it takes its place without reading the day again. */
export function withDispatch(queue: PlantQueue, updated: PlantDispatch): PlantQueue {
  const before = queue.dispatches.find((row) => row.id === updated.id);
  const delta = before ? (Number(isOut(updated)) - Number(isOut(before))) * updated.m3 : 0;
  return {
    ...queue,
    dispatches: queue.dispatches.map((row) => (row.id === updated.id ? { ...updated, files: updated.files ?? row.files } : row)),
    orders: delta ? queue.orders.map((order) => (order.id === updated.orderId ? { ...order, dispatchedM3: order.dispatchedM3 + delta } : order)) : queue.orders,
  };
}

/** Everything the day's list draws, the same in the app and the web. */
export function queueScreenOf(queue: PlantQueue, asked: { segment: QueueSegment; companyId: string | null; day: string; now: number; daysOffered: number }) {
  const rows = queueRows(queue, asked.segment, asked.companyId);
  return {
    several: showsCompany(queue),
    counts: queueCounts(queue, asked.companyId),
    going: rows.filter((row) => row.state === 'progress'),
    rest: rows.filter((row) => row.state !== 'progress'),
    emptyLine: rows.length ? null : asked.segment === 'queue' ? 'No queda nada en cola.' : 'Todavía no sale ninguna unidad.',
    dayLabel: queueDays(asked.now, asked.daysOffered).find((one) => one.day === asked.day)?.label ?? asked.day.split('-').reverse().slice(0, 2).join('/'),
  };
}
