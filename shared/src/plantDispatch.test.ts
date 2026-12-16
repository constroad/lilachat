import { describe, expect, it } from 'vitest';
import { dispatchOptionsOf, plantDispatchOf, plantQueueOf, type PlantQueue } from './plantDispatch.js';
import { companyA, companyB, rawDispatch, rawQueue } from './plantDispatch.fixture.js';
import { letterOn, companyChips, orderProgress, queueCounts, queueRows, queueScreenOf, showsCompany, unitMarks, withDispatch } from './plantQueueView.js';

const queue = (over: Record<string, unknown> = {}): PlantQueue => plantQueueOf(rawQueue(over))!;
const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

describe('reading Portal\'s queue', () => {
  it('each dispatch says whose it is, and each company its production and whether the person may act', () => {
    const { companies, dispatches } = queue();
    expect(companies).toMatchObject([{ id: 'a', short: 'EA', color: '#111113', canWrite: true, tanks: true, production: { state: 'running', by: 'Operador de prueba' } }, { id: 'b', canWrite: false, production: { state: 'idle' } }]);
    expect(dispatches[1]).toMatchObject({ id: 'd1', company: { name: 'Empresa A' }, state: 'progress', truck: { plate: 'ABC-123', measured: true }, driver: { licenseEnd: '3766' }, lastUnit: true, files: null });
  });

  it('what is not a queue is not an empty day', () => {
    expect([null, {}, { fecha: '2026-12-16' }, 'x'].map(plantQueueOf)).toEqual([null, null, null, null]);
  });

  it('a row without company, with an unknown state or with an address that is not https is never half drawn', () => {
    expect(plantDispatchOf(rawDispatch({ empresa: null }))).toBeNull();
    expect(plantDispatchOf(rawDispatch({ estado: 'otro' }))).toBeNull();
    const file = { id: 'f1', nombre: 'Carga', tipo: 'foto', clase: 'termometro', tomadaEl: '2026-12-16T13:11:00.000Z', url: 'https://x/a.jpg', miniaturaUrl: 'https://x/a_s.jpg', descargaUrl: 'https://x/a?d' };
    expect(plantDispatchOf(rawDispatch({ archivos: [file, { ...file, id: 'f2', url: 'http://x/b.jpg' }] }))!.files).toMatchObject([{ id: 'f1', thermometer: true, thumbUrl: 'https://x/a_s.jpg' }]);
  });

  it('asked for one unit, its photos come beside it; an order nobody gave a plant says so', () => {
    const file = { id: 'f1', nombre: 'Carga', tipo: 'video', url: 'https://x/a.mp4' };
    const [only] = queue({ despachos: [rawDispatch({ sinSede: true })], archivos: [file] }).dispatches;
    expect(only).toMatchObject({ siteless: true, files: [{ id: 'f1', kind: 'video', thumbUrl: 'https://x/a.mp4' }] });
    expect(queue().dispatches[0]).toMatchObject({ siteless: false, files: null });
  });

  it('a color that is not one is dropped, and missing initials come from the name', () => {
    expect(plantDispatchOf(rawDispatch({ empresa: { id: 'a', nombre: 'Globo', color: 'red;' } }))!.company).toEqual({ id: 'a', name: 'Globo', short: 'GL' });
  });

  it('the options of a dispatch: a driver without id cannot be chosen', () => {
    const raw = { volquetes: [{ id: 't2', placa: 'XYZ-987', m3: null, cubicado: false }], choferes: [{ id: 'c1', nombre: 'Uno', licenciaFinal: '1', completo: false }, { nombre: 'Dos' }], plantas: [{ id: 'pl', nombre: 'Planta' }] };
    expect(dispatchOptionsOf(raw)).toEqual({ trucks: [{ id: 't2', plate: 'XYZ-987', m3: null, measured: false }], drivers: [{ id: 'c1', name: 'Uno', licenseEnd: '1', complete: false }], plants: [{ id: 'pl', name: 'Planta' }] });
    expect(dispatchOptionsOf({})).toBeNull();
  });
});

describe('the day\'s queue', () => {
  it('what is being loaded goes first; of the ones that left, the last one out on top', () => {
    expect(ids(queueRows(queue(), 'queue', null))).toEqual(['d1', 'd0', 'd4']);
    expect(ids(queueRows(queue(), 'dispatched', null))).toEqual(['d3', 'd2']);
    expect(ids(queueRows(queue(), 'queue', 'b'))).toEqual(['d4']);
    expect(queueCounts(queue())).toEqual({ trips: 5, waiting: 3, dispatched: 2 });
  });

  it('the company is drawn only when the plant works for more than one', () => {
    const single = queue({ empresas: [rawQueue().empresas[0]] });
    expect([showsCompany(queue()), showsCompany(single)]).toEqual([true, false]);
    expect(companyChips(single)).toEqual([]);
    expect(companyChips(queue()).map((chip) => chip.label)).toEqual(['Todas', `${companyA.nombre} · 4`, `${companyB.nombre} · 1`]);
  });

  it('a company\'s letters are read on its own color', () => {
    expect(['#111113', '#0f7a5c', '#ffe14d'].map(letterOn)).toEqual(['light', 'light', 'dark']);
  });

  it('progress by cubic meters: the one missing the most first, never over a full bar, and no bar without what was ordered', () => {
    const orders = rawQueue().pedidos;
    const progress = orderProgress(queue({ pedidos: [{ ...orders[1], despachadoM3: 66 }, { ...orders[0], id: 'p3', programadoM3: null }, orders[0]] }));
    expect(progress.map((order) => [order.id, order.percent, order.dispatchedM3])).toEqual([['p1', 60, 60], ['p2', 100, 66], ['p3', null, 60]]);
  });

  it('the units of the order, with this one marked', () => {
    const day = queue();
    expect(unitMarks(day, day.dispatches[1]!)).toEqual({ marks: ['out', 'out', 'this', 'waiting'], line: '2 despachados, este viaje, 1 en espera' });
    expect(unitMarks(day, day.dispatches[2]!).line).toBe('2 despachados, 2 en espera');
  });

  it('a unit that leaves takes its place and adds its cubic meters once', () => {
    const day = queue();
    const out = { ...day.dispatches[1]!, state: 'dispatched' as const };
    const after = withDispatch(day, out);
    expect(after.orders[0]!.dispatchedM3).toBe(75);
    expect(withDispatch(after, out).orders[0]!.dispatchedM3).toBe(75);
    expect(queueCounts(after).dispatched).toBe(3);
  });
});

describe('the day\'s list', () => {
  const asked = { companyId: null, day: '2026-12-16', now: Date.parse('2026-12-16T15:00:00Z'), daysOffered: 7 };
  it('what is being loaded goes apart and first; an empty side says which one it is', () => {
    const screen = queueScreenOf(queue(), { ...asked, segment: 'queue' });
    expect([ids(screen.going), screen.several, screen.emptyLine, screen.dayLabel]).toEqual([['d1'], true, null, 'Hoy']);
    expect(screen.rest.every((row) => row.state !== 'progress')).toBe(true);
    const none = queueScreenOf(queue({ despachos: [] }), { ...asked, segment: 'dispatched', day: '2026-11-03' });
    expect([none.emptyLine, none.dayLabel]).toEqual(['Todavía no sale ninguna unidad.', '03/11']);
  });
});
