import { describe, expect, it } from 'vitest';
import { plantDispatchOf, type PlantDispatch } from './plantDispatch.js';
import { rawDispatch } from './plantDispatch.fixture.js';
import { canFinish, canOpenStep, canRemoveFile, closingFor, closingIsReady, unitStepNow, emergencyPlate, figureIsLong, finishLine, finishRows, licenseLine, loadOf, matchDrivers, matchTrucks, missingLine, newDriverProblem, recentTrucks, stepIsDone, temperatureReading, temperatureStep, typedTemperature, unitChecks, unitTitle, withRecentTruck } from './plantUnit.js';

const unit = (over: Record<string, unknown> = {}): PlantDispatch => plantDispatchOf(rawDispatch(over))!;
const ready = () => unit({ temperatura: 146, temperaturaOrigen: 'foto', evidencias: 3, falta: [] });
const truck = (id: string, plate: string) => ({ id, plate, m3: 15, measured: true });

describe('how a unit is named', () => {
  it('waiting or loading, by its load; already out, by its plate', () => {
    expect([unit(), unit({ estado: 'despachado' }), unit({ estado: 'despachado', volquete: null })].map(unitTitle)).toEqual(['15 m³ · MAC-2', 'ABC-123', '15 m³ · MAC-2']);
  });
});

describe('the thermometer\'s figure', () => {
  it('one with decimals is drawn smaller, so its last digit is not cut', () => {
    expect(['', '146', '148.5', '148,55'].map(figureIsLong)).toEqual([false, false, true, true]);
  });
});

describe('the three steps', () => {
  it('opens on what is missing, and a step opens only after the ones before it', () => {
    expect([unit({ volquete: null }), unit({ chofer: null }), unit({ chofer: { nombre: 'X', completo: false } }), unit()].map(unitStepNow)).toEqual([1, 2, 2, 3]);
    expect([1, 2, 3].map((step) => canOpenStep(unit({ chofer: null }), step as 1))).toEqual([true, true, false]);
  });

  it('only Portal says it can leave: nothing missing, and started', () => {
    expect(canFinish(unit())).toBe(false);
    expect(canFinish(ready())).toBe(true);
    expect(canFinish({ ...ready(), state: 'pending' })).toBe(false);
    expect([1, 2, 3].map((step) => stepIsDone(unit(), step as 1))).toEqual([true, true, false]);
    expect(missingLine(unit().missing)).toBe('Falta la temperatura de salida. Falta al menos una foto');
    expect(finishLine(unit(), 1)).toBe('Falta la temperatura de salida. Falta al menos una foto');
    expect(finishLine({ ...unit(), missing: [{ field: 'evidencia', text: 'Falta al menos una foto' }] }, 1)).toBe('Subiendo la primera foto…');
    expect([0, 1, 2].map((count) => finishLine(ready(), count))).toEqual(['Se genera el vale y se avisa al grupo', '1 archivo sigue subiendo solo', '2 archivos siguen subiendo solos']);
  });

  it('the checks and the last look say the same data', () => {
    expect(unitChecks(unit({ volquete: { id: 't', placa: 'T3K-456', m3: null, cubicado: false } })).map((row) => row.value)).toEqual(['T3K-456, sin cubicaje', 'Chofer de prueba', 'Falta', 'Falta']);
    expect(finishRows(ready()).map((row) => row.value)).toEqual(['ABC-123, 15.42 m³', 'Chofer de prueba', '15 m³ · MAC-2 · 146 °C', '3 archivos']);
    expect(loadOf({ m3: 15, mix: '' })).toBe('15 m³');
  });

  it('a measured truck shows two decimals at most (Test 22/12: «CVB-567, 24.207216000000003 m³»)', () => {
    expect(finishRows(unit({ volquete: { id: 't', placa: 'CVB-567', m3: 24.207216000000003, cubicado: true } }))[0]!.value).toBe('CVB-567, 24.21 m³');
    expect(loadOf({ m3: 24.5000001, mix: 'MAC-2' })).toBe('24.5 m³ · MAC-2');
  });
});

describe('temperature', () => {
  it('by hand: steps of one degree inside what a mix can be, and a typed comma', () => {
    expect([temperatureStep(140, 1), temperatureStep(200, 1), temperatureStep(80, -1)]).toEqual([141, 200, 80]);
    expect(['146', '146,5', '', 'abc', '20', '900'].map(typedTemperature)).toEqual([146, 146.5, null, null, null, null]);
  });

  it('from the photo it is a proposal; not read, it says why and asks for the number', () => {
    expect(temperatureReading({ temperature_c: 146, reason: null })).toEqual({ value: 146, message: '' });
    expect(temperatureReading({ temperature_c: null, reason: 'not_thermometer' }).message).toContain('No vemos el termómetro');
    expect(temperatureReading({ temperature_c: 14, reason: null }).value).toBeNull();
    expect(temperatureReading(null)).toEqual({ value: null, message: 'No pudimos leer el número. Escríbelo.' });
  });
});

describe('truck and driver', () => {
  const trucks = [truck('1', 'ABC-123'), truck('2', 'XYZ-987')];
  it('a plate is found with or without its dash; a whole one nobody has can enter by emergency', () => {
    expect(matchTrucks(trucks, 'bc1').map((one) => one.id)).toEqual(['1']);
    expect(matchTrucks(trucks, '')).toHaveLength(2);
    expect(['t3k456', 'T3K-45', 'abc 123'].map((typed) => emergencyPlate(trucks, typed))).toEqual(['T3K-456', null, null]);
  });

  it('the last three used, only while they are in the fleet', () => {
    expect(withRecentTruck(['2', '1', '9'], '1')).toEqual(['1', '2', '9']);
    expect(recentTrucks(trucks, ['9', '2']).map((one) => one.plate)).toEqual(['XYZ-987']);
  });

  it('a driver is found without accents or by the end of the license', () => {
    const drivers = [{ id: '1', name: 'Luis Huamán', licenseEnd: '3766', complete: true }, { id: '2', name: 'Beto', licenseEnd: '', complete: false }];
    expect(matchDrivers(drivers, 'huaman').map((one) => one.id)).toEqual(['1']);
    expect(matchDrivers(drivers, '766').map((one) => one.id)).toEqual(['1']);
    expect(drivers.map(licenseLine)).toEqual(['Licencia terminada en 3766', 'Sin licencia registrada']);
  });

  it('a new driver needs the three data, inside Portal\'s limits', () => {
    const driver = { name: 'Pedro Salas', license: 'Q41283766', phone: '949000000' };
    expect(newDriverProblem(driver)).toBeNull();
    expect(newDriverProblem({ ...driver, phone: ' ' })).toBe('Escribe el teléfono.');
    expect(newDriverProblem({ ...driver, license: 'Q'.repeat(21) })).toBe('Un dato es demasiado largo.');
  });
});

describe('evidence and closing', () => {
  const file = { id: 'f', name: '', kind: 'photo' as const, thermometer: false, url: 'https://x', thumbUrl: 'https://x', downloadUrl: 'https://x' };
  it('once it left, the last photo stays', () => {
    expect([canRemoveFile(unit(), [file]), canRemoveFile(unit({ estado: 'despachado' }), [file]), canRemoveFile(unit({ estado: 'despachado' }), [file, file])]).toEqual([true, false, true]);
  });

  it('the responsible is who operates; with notes, they have to be written', () => {
    const draft = closingFor('José Zamora');
    expect(draft.responsible).toBe('José Zamora');
    expect([draft, { ...draft, hadNotes: false }, { ...draft, hadNotes: true }, { ...draft, hadNotes: true, notes: 'Lluvia' }, { ...draft, hadNotes: false, responsible: '' }].map(closingIsReady)).toEqual([false, true, false, true, false]);
  });
});
