import { describe, expect, it } from 'vitest';
import { plantDispatchOf, plantQueueOf, type DispatchFile } from './plantDispatch.js';
import { rawDispatch, rawQueue } from './plantDispatch.fixture.js';
import { productionView } from './plantExtras.js';
import type { PendingUpload } from './dispatchDesk.js';
import { momentOfFile, momentsLeftLine, nameInMoment, paceOf, productionToDo, renamedInMoment, slotsOf } from './unitMoments.js';

const file = (id: string, name: string, thermometer = false): DispatchFile => ({ id, name, kind: 'photo', thermometer, url: 'u', thumbUrl: 't', downloadUrl: 'd' });
const upload = (over: Partial<PendingUpload>): PendingUpload => ({ id: 'u1', dispatchId: 'd1', kind: 'photo', thermometer: false, preview: 'p', ratio: 0, ...over });
const unitWith = (files: DispatchFile[] | null) => ({ ...plantDispatchOf(rawDispatch({ falta: [] }))!, files });

describe('a truck\'s photos, each in its moment', () => {
  it('the moment goes in the name Portal keeps, and comes back from it', () => {
    expect(nameInMoment('foto-123.jpeg', 'arrival')).toBe('Ingreso-123.jpeg');
    expect(nameInMoment('IMG_9.jpg', 'exit')).toBe('Salida-IMG_9.jpg');
    expect(nameInMoment('foto-123.jpeg')).toBe('foto-123.jpeg');
    expect(momentOfFile(file('a', nameInMoment(`${'x'.repeat(200)}.jpg`, 'arrival')))).toBe('arrival');
    expect(momentOfFile(file('a', nameInMoment('Salida-norte.jpg')))).toBe('other');
    expect([file('a', 'Ingreso-1.jpg'), file('b', 'x.jpg', true), file('c', 'Salida-1.mp4'), file('d', 'Carga')].map(momentOfFile)).toEqual(['arrival', 'temperature', 'exit', 'other']);
  });

  it('a file renamed by hand stays in its place', () => {
    expect(renamedInMoment(file('a', 'Ingreso-1.jpg'), 'Tolva vacía')).toBe('Ingreso-Tolva vacía');
    expect(renamedInMoment(file('a', 'Ingreso-1.jpg'), 'Ingreso-dos')).toBe('Ingreso-dos');
    expect(renamedInMoment(file('a', 'Carga'), 'Otra')).toBe('Otra');
    expect(renamedInMoment(file('a', 't.jpg', true), 'Termómetro')).toBe('Termómetro');
  });

  it('four places: what landed keeps its spot in the whole list, and what goes up is in its own', () => {
    const slots = slotsOf([file('a', 'Carga'), file('b', 'Ingreso-1.jpg')], [upload({ moment: 'exit' }), upload({ id: 'u2', thermometer: true })]);
    expect(slots.map((slot) => [slot.title, slot.files.map(({ at }) => at), slot.uploads.map((one) => one.id)])).toEqual([['Ingreso', [1], []], ['Temperatura', [], ['u2']], ['Salida', [], ['u1']], ['Galería', [0], []]]);
  });

  it('says which are left and never asks for the first one, which Portal does', () => {
    expect(momentsLeftLine(unitWith([]), [])).toBeNull();
    expect(momentsLeftLine(unitWith(null), [])).toBeNull();
    // It cannot leave yet, or it already left: only what is missing.
    expect(momentsLeftLine({ ...unitWith([file('a', 'Ingreso-1.jpg'), file('b', 't', true)]), state: 'dispatched' }, [])).toBe('Falta la foto de salida.');
    expect(momentsLeftLine(unitWith([file('a', 'Carga')]), [])).toBe('Falta la foto de ingreso, temperatura y salida. Puedes terminar igual.');
    expect(momentsLeftLine(unitWith([file('a', 'Ingreso-1.jpg'), file('b', 't', true)]), [upload({ dispatchId: 'another', moment: 'exit' })])).toBe('Falta la foto de salida. Puedes terminar igual.');
    expect(momentsLeftLine(unitWith([file('a', 'Ingreso-1.jpg'), file('b', 't', true)]), [upload({ moment: 'exit' })])).toBeNull();
  });
});

describe('the production follows the trucks (José 17/12)', () => {
  const queue = (states: string[], produccion: object = { estado: 'sin_iniciar' }) => plantQueueOf(rawQueue({ empresas: [{ ...rawQueue().empresas[0], produccion }], despachos: states.map((estado, index) => rawDispatch({ id: `d${index}`, estado })) }))!;
  const viewOf = (states: string[], produccion?: object) => {
    const day = queue(states, produccion);
    const { canStart, canEnd, title } = productionView(day.companies[0]!, true, paceOf(day, 'a'));
    return [title, canStart, canEnd];
  };
  it('takes a row only when there is something to do', () => {
    const rows = (states: string[]) => productionToDo(queue(states), true).length;
    expect([rows(['pendiente']), rows(['progreso', 'pendiente']), rows(['despachado'])]).toEqual([1, 0, 1]);
  });

  it('starts only with no truck moving, and ends only with the last one out', () => {
    expect(viewOf(['pendiente'])).toEqual(['Producción sin iniciar', true, false]);
    expect(viewOf(['progreso', 'pendiente'])).toEqual(['Producción en marcha', false, false]);
    expect(viewOf(['despachado', 'pendiente'], { estado: 'en_marcha' })).toEqual(['Producción en marcha', false, false]);
    expect(viewOf(['despachado', 'despachado'])).toEqual(['Producción en marcha', false, true]);
    expect(viewOf(['despachado'], { estado: 'terminada' })).toEqual(['Producción terminada', false, false]);
  });
});
