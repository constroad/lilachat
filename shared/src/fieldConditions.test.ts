import { describe, expect, it } from 'vitest';
import { formFields, type AppForm } from './appForms.js';
import { conditionKindsOf, conditionValues, shiftOf, weatherLabelOf, withKeptConditions, type FieldConditions, type KeptConditions } from './fieldConditions.js';

/**
 * José 12/11, on CTL-PIS «Información de control»: the shift and the weather should come by themselves
 * (at 7 am, morning; the weather of where the engineer stands), and the stretch is the street under the GPS.
 */
const controlForm = (extra: Record<string, unknown> = {}): AppForm => ({
  id: 'guardar_seccion_de_informe',
  title: 'Información de control',
  schema: {
    type: 'object',
    properties: {
      tramo: { type: 'string', title: 'Tramo', maxLength: 200 },
      frente: { type: 'string', title: 'Frente', maxLength: 200 },
      turno: { type: 'string', title: 'Turno', maxLength: 200 },
      clima: { type: 'string', title: 'Clima', maxLength: 200 },
      ...extra,
    },
    required: ['tramo'],
  },
});
const at = (hour: number) => new Date(2026, 10, 12, hour, 5);

describe('shiftOf', () => {
  it('reads the hour of the phone: morning from 5, afternoon from 12, night from 18', () => {
    expect([4, 5, 7, 11, 12, 17, 18, 23].map((hour) => shiftOf(at(hour)))).toEqual(['Noche', 'Mañana', 'Mañana', 'Mañana', 'Tarde', 'Tarde', 'Noche', 'Noche']);
  });
});

describe('weatherLabelOf', () => {
  it('says the sky in words with the temperature, and an unknown code only the temperature', () => {
    expect(weatherLabelOf(0, 24.6)).toBe('Despejado · 25 °C');
    expect(weatherLabelOf(3, 18)).toBe('Nublado · 18 °C');
    expect(weatherLabelOf(61)).toBe('Lluvia');
    expect(weatherLabelOf(45, 16.2)).toBe('Neblina · 16 °C');
    expect(weatherLabelOf(999, 20)).toBe('20 °C');
  });
});

describe('conditionValues', () => {
  it('finds turno, clima and tramo by name, or by the x-input the app declares', () => {
    // Act
    const byName = conditionKindsOf(formFields(controlForm()));
    const declared = conditionKindsOf(formFields(controlForm({ cuadrilla: { type: 'string', title: 'Turno de la cuadrilla', 'x-input': 'shift' } })));
    // Assert
    expect(byName).toEqual({ tramo: 'street', turno: 'shift', clima: 'weather' });
    expect(declared.cuadrilla).toBe('shift');
  });

  it('fills only the empty ones: the shift at once, the street and the weather when they arrive', () => {
    // Arrange
    const fields = formFields(controlForm());
    // Act
    const atOnce = conditionValues(fields, {}, { now: at(7), conditions: null });
    const arrived = conditionValues(fields, { tramo: 'Km 12+300' }, { now: at(7), conditions: { street: 'Av. Los Incas, Ate', weather: 'Nublado · 18 °C' } });
    // Assert
    expect(atOnce).toEqual({ turno: 'Mañana' });
    expect(arrived).toEqual({ turno: 'Mañana', clima: 'Nublado · 18 °C' });
  });

  it('a choice takes the option that names it, and none when nothing matches', () => {
    // Arrange
    const fields = formFields(controlForm({ turno: { type: 'string', title: 'Turno', enum: ['manana', 'tarde', 'noche'], 'x-labels': { manana: 'Mañana', tarde: 'Tarde', noche: 'Noche' } }, clima: { type: 'string', title: 'Clima', enum: ['Soleado', 'Lluvioso'] } }));
    // Act
    const filled = conditionValues(fields, {}, { now: at(14), conditions: { street: null, weather: 'Nublado · 18 °C' } });
    // Assert
    expect(filled).toEqual({ turno: 'tarde' });
  });
});

/**
 * José 13/11: «¿el informe de imprimación ya autocompleta datos obvios… como el de control de pista?».
 * Two more sources: the ambient temperature of the weather and the clock for the starting hour.
 */
describe('temperature and clock (CTL-IMP)', () => {
  const primeCoat = (): AppForm => ({
    id: 'guardar_tramo',
    title: 'Tramo',
    schema: {
      type: 'object',
      properties: {
        horaInicio: { type: 'string', format: 'time', title: 'Hora inicio', 'x-input': 'clock' },
        temperaturaAmbiente: { type: 'number', title: 'Ambiente', 'x-unit': '°C', 'x-input': 'temperature' },
        ubicacion: { type: 'string', title: 'Ubicación', 'x-input': 'place-street' },
      },
    },
  });

  it('the hour starts at the phone clock and the temperature comes with the weather, rounded', () => {
    // Arrange
    const fields = formFields(primeCoat());
    // Act
    const atOnce = conditionValues(fields, {}, { now: at(7), conditions: null });
    const arrived = conditionValues(fields, atOnce, { now: at(7), conditions: { street: 'Av. Los Incas, Ate', weather: 'Nublado · 18 °C' } });
    // Assert
    expect(atOnce).toEqual({ horaInicio: '07:05' });
    expect(arrived).toEqual({ temperaturaAmbiente: 18, ubicacion: 'Av. Los Incas, Ate' });
  });

  it('what the engineer typed stays, and a weather without degrees leaves the temperature empty', () => {
    // Arrange
    const fields = formFields(primeCoat());
    // Act
    const filled = conditionValues(fields, { horaInicio: '06:30', temperaturaAmbiente: 21 }, { now: at(7), conditions: { street: null, weather: 'Nublado' } });
    // Assert
    expect(filled).toEqual({});
    expect(conditionKindsOf(fields)).toEqual({ horaInicio: 'clock', temperaturaAmbiente: 'temperature', ubicacion: 'street' });
  });
});

/** lilachat 22/12: without signal the street and the weather come from the last reading the server answered. */
describe('withKeptConditions', () => {
  const site = { lat: -12.0464, lng: -77.0428, precision: 5 };
  const answered: FieldConditions = { street: 'Jr. Conchucos', weather: 'Nublado · 18 °C' };
  const memoryStore = () => {
    let kept: KeptConditions | null = null;
    return { read: async () => kept, write: async (next: KeptConditions) => void (kept = next), peek: () => kept };
  };

  it('keeps what the server answered and gives it back when the signal is gone', async () => {
    const store = memoryStore();
    let online = true;
    const ask = withKeptConditions(async () => (online ? answered : null), store, () => 1_000);
    expect(await ask(site)).toEqual(answered);
    online = false;
    expect(await ask({ ...site, lat: site.lat + 0.0005 })).toEqual(answered);
  });

  it('far from the kept reading only the weather holds, and an old one gives nothing', async () => {
    const store = memoryStore();
    await store.write({ lat: site.lat, lng: site.lng, at: 0, conditions: answered });
    const far = { ...site, lat: site.lat + 0.01 };
    expect(await withKeptConditions(async () => null, store, () => 1_000)(far)).toEqual({ street: null, weather: 'Nublado · 18 °C' });
    expect(await withKeptConditions(async () => null, store, () => 4 * 3_600_000)(site)).toBeNull();
  });

  it('a lookup that throws reads as no signal', async () => {
    const store = memoryStore();
    await store.write({ lat: site.lat, lng: site.lng, at: 0, conditions: answered });
    expect(await withKeptConditions(async () => { throw new TypeError('offline'); }, store, () => 1)(site)).toEqual(answered);
  });
});
