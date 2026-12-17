import { describe, expect, it } from 'vitest';
import { companyA, companyB, rawQueue } from './plantDispatch.fixture.js';
import { gallonsLine, labDayOf, labOrdersToFill, LAB_ORDERS_MAX, limaDay, limaTime, queueDays, tankAdditiveOf, tankFullness, tanksOf, toggleOrder, typedLevel } from './plantExtras.js';

const file = { id: 'f1', nombre: 'Briqueta 1.jpg', tipo: 'foto', tomadaEl: '2026-12-16T13:02:00.000Z', url: 'https://x/a.jpg', miniaturaUrl: 'https://x/s.jpg', descargaUrl: 'https://x/d' };
const rawLab = { fecha: '2026-12-16', empresas: [{ ...companyA, puedeEscribir: true }, { ...companyB, puedeEscribir: false }], pedidos: rawQueue().pedidos.map((order) => ({ ...order, archivos: [file] })) };

describe('laboratory photos', () => {
  it('each order with its photos; only the ones the person may fill are offered', () => {
    const lab = labDayOf(rawLab)!;
    expect(lab.orders.map((order) => [order.id, order.files[0]!.name])).toEqual([['p1', 'Briqueta 1.jpg'], ['p2', 'Briqueta 1.jpg']]);
    expect(labOrdersToFill(lab).map((order) => order.id)).toEqual(['p1']);
    expect(labDayOf({ fecha: '2026-12-16' })).toBeNull();
  });

  it('one photo for several orders, up to what Portal takes', () => {
    expect(toggleOrder(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleOrder(['a', 'b'], 'a')).toEqual(['b']);
    const full = Array.from({ length: LAB_ORDERS_MAX }, (_, at) => String(at));
    expect(toggleOrder(full, 'one more')).toEqual(full);
  });
});

describe('tanks', () => {
  it('level, gallons and how full; what Portal did not say stays unsaid', () => {
    const [tank, bare] = tanksOf({ tanques: [{ id: 't', nombre: 'Tanque 1', capacidadGal: 9000, nivelCm: 112, galones: 5400, utilizablesGal: 4100 }, { id: 'u', nombre: 'Tanque 2' }] })!;
    expect([tankFullness(tank!), tankFullness(bare!), gallonsLine(tank!.gallons!)]).toEqual([60, null, '5 400 gal']);
    expect(tanksOf({})).toBeNull();
    expect(tankAdditiveOf({ nivelCm: 112, galones: 5400, aditivoKg: 16.64 })).toEqual({ gallons: 5400, additiveKg: 16.64 });
    expect(tankAdditiveOf({ galones: 5400 })).toBeNull();
    expect(['112', '112,5', '', '-1', 'x'].map(typedLevel)).toEqual([112, 112.5, null, null, null]);
  });
});

describe('which tanks take additive', () => {
  it('only the asphalt ones; while Portal does not say what a tank holds, it is offered as before', () => {
    const tanks = tanksOf({ tanques: ['pen', 'gasohol', 'petroleum', 'thermal_oil', 'other', undefined].map((contenido, at) => ({ id: String(at), nombre: 'T', contenido })) })!;
    expect(tanks.map((tank) => tank.takesAdditive)).toEqual([true, false, false, false, false, true]);
  });
});

describe('the plant\'s clock', () => {
  it('hours and days in Lima, also past midnight UTC', () => {
    expect([limaTime('2026-12-16T13:14:00.000Z'), limaTime('x'), limaDay(Date.parse('2026-12-17T03:00:00Z'))]).toEqual(['08:14', '', '2026-12-16']);
    expect(queueDays(Date.parse('2026-12-01T15:00:00Z'), 3)).toEqual([{ day: '2026-12-01', label: 'Hoy' }, { day: '2026-11-30', label: 'Ayer' }, { day: '2026-11-29', label: '29/11' }]);
  });
});
