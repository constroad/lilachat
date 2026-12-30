import { describe, expect, it } from 'vitest';
import { isSiteMarkFormKind, siteMarkFormInputOf, siteMarkFormPrepared } from './siteMarkForms.js';

const SERVICE = '6aed0a1b2c3d4e5f60718293';
const ENTRY = '3f2a9c1e-8b7d-4c6e-9a5b-1d2e3f4a5b6c';

describe('marks dropped on the plan from the walk (Portal 701d820c)', () => {
  it('knows its kinds and no other', () => {
    expect(['work_mark', 'work_mark_move', 'work_mark_delete'].every(isSiteMarkFormKind)).toBe(true);
    expect(isSiteMarkFormKind('work_stage_ends')).toBe(false);
  });

  it('creates a mark where she stands: the entry key IS the mark id at Portal, the GPS spread stays on the phone', () => {
    const input = siteMarkFormInputOf({ kind: 'work_mark', type: 'giba', point: { lat: -11.55, lng: -77.19, precision_m: 6 }, note: ' frente al colegio ', entry_id: ENTRY });
    const ready = siteMarkFormPrepared(SERVICE, input!);
    expect(ready.form).toMatchObject({ id: 'crear_elemento_de_croquis', submitLabel: 'Guardar' });
    expect(ready.form.schema.properties).toEqual({});
    expect(ready.context).toEqual({ servicioId: SERVICE, tipo: 'giba', punto: { lat: -11.55, lng: -77.19 }, nota: 'frente al colegio', entradaId: ENTRY });
  });

  it('leaves out an empty note', () => {
    const ready = siteMarkFormPrepared(SERVICE, siteMarkFormInputOf({ kind: 'work_mark', type: 'poste', point: { lat: -11.5, lng: -77.1 }, note: '  ', entry_id: ENTRY })!);
    expect(ready.context).not.toHaveProperty('nota');
  });

  it('moves and deletes by the mark id', () => {
    expect(siteMarkFormPrepared(SERVICE, siteMarkFormInputOf({ kind: 'work_mark_move', mark_id: ENTRY, point: { lat: -11.6, lng: -77.2 } })!)).toMatchObject({ form: { id: 'mover_elemento_de_croquis' }, context: { servicioId: SERVICE, elementoId: ENTRY, punto: { lat: -11.6, lng: -77.2 } } });
    expect(siteMarkFormPrepared(SERVICE, siteMarkFormInputOf({ kind: 'work_mark_delete', mark_id: ENTRY })!)).toMatchObject({ form: { id: 'borrar_elemento_de_croquis', submitLabel: 'Quitar' }, context: { servicioId: SERVICE, elementoId: ENTRY } });
  });

  it('refuses what Portal would refuse, before the door', () => {
    const base = { kind: 'work_mark', type: 'giba', point: { lat: -11.5, lng: -77.1 }, entry_id: ENTRY };
    expect(siteMarkFormInputOf(base)).not.toBeNull();
    expect(siteMarkFormInputOf({ ...base, type: 'piscina' })).toBeNull();
    expect(siteMarkFormInputOf({ ...base, point: { lat: 91, lng: 0 } })).toBeNull();
    expect(siteMarkFormInputOf({ ...base, entry_id: 'k1' })).toBeNull();
    expect(siteMarkFormInputOf({ ...base, note: 'x'.repeat(121) })).toBeNull();
    expect(siteMarkFormInputOf({ ...base, type: 'otro' })).toBeNull();
    expect(siteMarkFormInputOf({ ...base, type: 'otro', note: 'grifo' })).not.toBeNull();
    expect(siteMarkFormInputOf({ kind: 'work_mark_move', mark_id: '', point: { lat: 1, lng: 2 } })).toBeNull();
    expect(siteMarkFormInputOf({ kind: 'work_mark_delete', mark_id: 'x'.repeat(80) })).toBeNull();
  });
});
