import { describe, expect, it, vi } from 'vitest';
import { DispatchDesk, noticeMs } from './dispatchDesk.js';
import { closePlantReport, saveTemperature, tankAdditive, tellAdditive, tellProduction, trucksByCompany } from './plantActions.js';
import { labOrdersOf, labTarget } from './plantExtras.js';
import { closingFor, temperatureDraft, temperatureRead, temperatureStepped, temperatureToSave, temperatureTyped } from './plantUnit.js';
import { rawQueue } from './plantDispatch.fixture.js';

type Raw = Record<string, unknown>;
const order = { id: 'p1', empresaId: 'a', cliente: 'Cliente', obra: 'Obra', diseno: 'MAC-2', programadoM3: 60, despachadoM3: 30 };
const company = { id: 'a', nombre: 'Empresa A', siglas: 'EA', color: '#111113', puedeEscribir: true };
const ticket = { url: 'https://portal.constroad.com/api/x', method: 'POST', fields: {}, fileField: 'file', expiresAt: '2026-12-16T13:00:00.000Z', maxBytes: 10, maxSeconds: 60, mimeTypes: ['image/jpeg'] };

function plant(answers: Record<string, unknown>) {
  const calls: { tool: string; args: Raw }[] = [];
  const all: Record<string, unknown> = { cola_de_despachos: { data: rawQueue() }, fotos_de_laboratorio: { data: { fecha: '2026-12-16', empresas: [company], pedidos: [{ ...order, archivos: [] }] } }, ...answers };
  const desk = new DispatchDesk({ send: async (tool, args) => (calls.push({ tool, args }), all[tool] ?? null), newId: () => 'n1', wait: async () => undefined }, '2026-12-16');
  return { desk, calls };
}

describe('the plant beside its units', () => {
  it("the thermometer's photo goes to Portal only with its number saved", async () => {
    const { desk } = plant({});
    const shot = { preview: 'p', reading: Promise.resolve({ value: 146, message: '' }), keep: vi.fn() };
    const temperature = vi.spyOn(desk, 'temperature').mockResolvedValueOnce(false).mockResolvedValue(true);
    expect(await saveTemperature(desk, temperatureDraft(null, 'photo'), shot)).toBe(false);
    expect(temperature).not.toHaveBeenCalled();
    const read = temperatureRead(temperatureDraft(null, 'photo'), 146);
    expect(await saveTemperature(desk, read, shot)).toBe(false);
    expect(shot.keep).not.toHaveBeenCalled();
    expect(await saveTemperature(desk, read, shot)).toBe(true);
    expect(temperature).toHaveBeenLastCalledWith(146, 'photo');
    expect(shot.keep).toHaveBeenCalledTimes(1);
  });

  it('starts with its photo, says it, and reads the day again; a second time nobody is told twice', async () => {
    const { desk, calls } = plant({ produccion_de_planta: { data: { produccion: {} }, code: 'ya_iniciado' } });
    expect(await tellProduction(desk, 'a', { start: true, photoId: 'f1' })).toBe(true);
    expect(calls.map((one) => one.tool)).toEqual(['produccion_de_planta', 'cola_de_despachos']);
    expect(calls[0]!.args).toEqual({ empresaId: 'a', accion: 'comenzar', fotoId: 'f1' });
    expect(desk.state.notice?.message).toContain('ya estaba iniciada');
  });

  it('without a plant group it says so and nothing is marked', async () => {
    const { desk, calls } = plant({ produccion_de_planta: { error: 'refused', code: 'sin_grupo', message: 'La empresa no tiene grupo de planta.' } });
    expect(await tellProduction(desk, 'a', { start: false })).toBe(false);
    expect([desk.state.notice, desk.state.busy, calls.length]).toEqual([{ message: 'Esta empresa no tiene un grupo de planta, así que no hay a quién avisar. Puedes seguir despachando.', failed: true }, null, 1]);
  });

  it('a tank\'s additive is calculated without writing and told apart', async () => {
    const { desk, calls } = plant({ aditivo_de_tanque: { data: { tanque: { id: 't', nombre: 'T' }, nivelCm: 112, galones: 5400, aditivoKg: 16.64 } }, avisar_aditivo_de_tanque: { data: {}, code: 'ya_avisado' } });
    expect(await tankAdditive(desk, 'a', 't', 112)).toEqual({ gallons: 5400, additiveKg: 16.64 });
    expect(calls.map((one) => one.tool)).toEqual(['aditivo_de_tanque']);
    expect(await tellAdditive(desk, 'a', 't', 112)).toBe(true);
    expect(desk.state.notice?.message).toBe('Ya se había avisado este nivel.');
  });

  it('an order without a plant report has nothing to close: it says so and the sheet goes; any other refusal keeps it', async () => {
    const without = plant({ cerrar_informe_de_planta: { error: 'refused', code: 'sin_informe', message: 'x' } });
    expect(await closePlantReport(without.desk, 'd1', { ...closingFor('Ana'), hadNotes: false }, 'Ana')).toBe(true);
    expect(without.desk.state.notice).toEqual({ message: 'Este pedido no tiene un informe de planta que cerrar. El despacho ya está terminado.' });
    const busy = plant({ cerrar_informe_de_planta: { error: 'refused', code: 'en_curso', message: 'Alguien está guardando ese informe.' } });
    expect(await closePlantReport(busy.desk, 'd1', { ...closingFor('Ana'), hadNotes: false }, 'Ana')).toBe(false);
    expect(busy.desk.state.notice?.failed).toBe(true);
  });

  it('the closing sends another responsible only when it was changed', async () => {
    const { desk, calls } = plant({ cerrar_informe_de_planta: { data: { informes: 1 } } });
    await closePlantReport(desk, 'd1', { ...closingFor('Ana'), hadNotes: false }, 'Ana');
    await closePlantReport(desk, 'd1', { responsible: 'Luis', hadNotes: true, notes: ' Lluvia ' }, 'Ana');
    expect(calls.map((one) => one.args)).toEqual([{ despachoId: 'd1' }, { despachoId: 'd1', responsable: 'Luis', observaciones: 'Lluvia' }]);
  });

  it('a laboratory photo goes to its orders with its own permission, and the laboratory is read again', async () => {
    const { desk, calls } = plant({ subir_foto_de_laboratorio: { data: { upload: ticket } } });
    const target = labTarget(['p1', 'p2']);
    expect([labOrdersOf(target), labOrdersOf('64f0')]).toEqual([['p1', 'p2'], null]);
    expect(await desk.upload({ kind: 'photo', thermometer: false, preview: 'x', send: vi.fn(async () => ({ ok: true })) }, target)).toBe(true);
    expect(calls).toMatchObject([{ tool: 'subir_foto_de_laboratorio', args: { pedidoIds: ['p1', 'p2'] } }, { tool: 'fotos_de_laboratorio' }]);
    expect([desk.state.uploads, desk.state.lab?.orders.length]).toEqual([[], 1]);
  });
});

describe('the temperature beside its photo', () => {
  it('starts empty, takes the reading, and it is the photo\'s only while nobody corrects it', () => {
    const empty = temperatureDraft(null, 'photo');
    expect(temperatureToSave(empty)).toBeNull();
    const read = temperatureRead(empty, 146);
    expect(temperatureToSave(read)).toEqual({ value: 146, source: 'photo' });
    expect(temperatureToSave(temperatureStepped(read, 1))).toEqual({ value: 147, source: 'manual' });
  });
  it('a late reading never steps on what was written; by hand it starts at the usual', () => {
    const written = temperatureTyped(temperatureDraft(null, 'photo'), '15');
    expect(temperatureRead(written, 146)).toEqual(written);
    expect(temperatureToSave(temperatureDraft(null, 'nothing'))).toEqual({ value: 140, source: 'manual' });
    expect(temperatureStepped(temperatureDraft(null, 'photo'), 1).typed).toBe('140');
  });

  it('a refusal stays on the screen longer than a plain yes', () => {
    expect(noticeMs({ message: 'x', failed: true })).toBeGreaterThan(noticeMs({ message: 'x' }));
  });

  it('the plates that match go under their company; one without any is not drawn', () => {
    const trucks = [{ id: '1', plate: 'ABC-123' }, { id: '2', plate: 'XYZ-987' }];
    const state = { queue: { companies: [{ id: 'a' }, { id: 'b' }] }, options: { a: { trucks } } } as unknown as Parameters<typeof trucksByCompany>[0];
    expect(trucksByCompany(state, 'xyz').map((group) => [group.company.id, group.trucks.map((one) => one.plate)])).toEqual([['a', ['XYZ-987']]]);
    expect(trucksByCompany({ queue: null, options: {} }, '')).toEqual([]);
  });
});
