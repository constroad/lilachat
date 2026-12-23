import { describe, expect, it } from 'vitest';
import { isSiteStageFormKind, siteStageFormInputOf, siteStageFormPrepared } from './siteStageForms.js';

const SERVICE = '6aed0a1b2c3d4e5f60718293';
const STAGE = 'b'.repeat(24);
const ENTRY = '3f2a9c1e-8b7d-4c6e-9a5b-1d2e3f4a5b6c';

describe('work stages from the field (Portal 23/12)', () => {
  it('knows its kinds, and not the map stage of the brush', () => {
    expect(['work_stages', 'work_stage_ends', 'work_stage_progress'].every(isSiteStageFormKind)).toBe(true);
    expect(isSiteStageFormKind('work_stage')).toBe(false);
  });

  it('reads the list with the service of the door', () => {
    expect(siteStageFormPrepared(SERVICE, siteStageFormInputOf({ kind: 'work_stages' })!)).toMatchObject({ form: { id: 'etapas_de_obra' }, context: { servicioId: SERVICE } });
  });

  it('fixes one end with its GPS margin; the entry key never reaches Portal (its schema is strict)', () => {
    const input = siteStageFormInputOf({ kind: 'work_stage_ends', stage_id: STAGE, name: 'Etapa 2', end: { lat: -11.55, lng: -77.19, precision_m: 6 }, entry_id: ENTRY });
    const ready = siteStageFormPrepared(SERVICE, input!);
    expect(ready.form).toMatchObject({ id: 'fijar_extremos_de_etapa' });
    expect(ready.form.schema.properties).toEqual({});
    expect(ready.context).toEqual({ servicioId: SERVICE, etapaId: STAGE, fin: { lat: -11.55, lng: -77.19, precisionM: 6 } });
  });

  it('a stage born without signal goes by its name', () => {
    const ready = siteStageFormPrepared(SERVICE, siteStageFormInputOf({ kind: 'work_stage_ends', name: ' Etapa 4 ', start: { lat: -11.5, lng: -77.1 }, entry_id: ENTRY })!);
    expect(ready.context).toEqual({ servicioId: SERVICE, nombre: 'Etapa 4', inicio: { lat: -11.5, lng: -77.1 } });
  });

  it('refuses ends off the contract', () => {
    const base = { kind: 'work_stage_ends', name: 'Etapa 1', entry_id: ENTRY };
    expect(siteStageFormInputOf(base)).toBeNull();
    expect(siteStageFormInputOf({ ...base, start: { lat: 91, lng: 0 } })).toBeNull();
    expect(siteStageFormInputOf({ ...base, start: { lat: 1, lng: 2, precision_m: 900 } })).toBeNull();
    expect(siteStageFormInputOf({ ...base, start: { lat: 1, lng: 2 }, end: { lat: 1, lng: 3 } })).toBeNull();
    expect(siteStageFormInputOf({ ...base, name: '', start: { lat: 1, lng: 2 } })).toBeNull();
    expect(siteStageFormInputOf({ ...base, stage_id: 'x'.repeat(30), start: { lat: 1, lng: 2 } })).toBeNull();
  });

  it('marks a share of a partida on a day', () => {
    const ready = siteStageFormPrepared(SERVICE, siteStageFormInputOf({ kind: 'work_stage_progress', stage_id: STAGE, partida_id: 'p1', pct: 75, date: '2026-12-23', entry_id: ENTRY })!);
    expect(ready.form).toMatchObject({ id: 'marcar_avance_de_etapa' });
    expect(ready.context).toEqual({ servicioId: SERVICE, etapaId: STAGE, partidaId: 'p1', porcentaje: 75, fecha: '2026-12-23' });
  });

  it('refuses a share off the contract', () => {
    const base = { kind: 'work_stage_progress', stage_id: STAGE, partida_id: 'p1', pct: 50, date: '2026-12-23' };
    expect(siteStageFormInputOf({ ...base, pct: 0 })).toBeNull();
    expect(siteStageFormInputOf({ ...base, pct: 101 })).toBeNull();
    expect(siteStageFormInputOf({ ...base, date: '23/12/2026' })).toBeNull();
    expect(siteStageFormInputOf({ ...base, stage_id: '' })).toBeNull();
    expect(siteStageFormInputOf({ ...base, partida_id: '' })).toBeNull();
  });
});
