import { describe, expect, it } from 'vitest';
import { unitVideoInputOf, unitVideoPrepared } from './unitVideoForm.js';

/** José 30/11 (Portal 44525ae4): what the phone may send to `agregar_video_adicional`. */
const valid = { kind: 'unit_video', report_id: '6aed0a1b2c3d4e5f60718293', tramo_id: '6aed0a1b2c3d4e5f607182aa', video_id: '6aed0a1b2c3d4e5f607182bb', at: '2026-11-30T14:10:00.000Z' };

describe('the video a phone ties to a unit', () => {
  it('takes the report, the unit, the video and the hour', () => {
    expect(unitVideoInputOf(valid)).toEqual({ kind: 'unit_video', reportId: valid.report_id, tramoId: valid.tramo_id, videoId: valid.video_id, at: valid.at, description: '' });
  });

  it('takes the description trimmed, and no hour', () => {
    expect(unitVideoInputOf({ ...valid, at: undefined, descripcion: '  Rodillo ' })).toMatchObject({ at: null, description: 'Rodillo' });
  });

  it.each([
    ['no report', { report_id: '' }],
    ['a report id off the pattern', { report_id: 'r 1/..' }],
    ['no unit', { tramo_id: '' }],
    ['a unit id too long', { tramo_id: 'x'.repeat(65) }],
    ['no video', { video_id: '' }],
    ['a video id off the pattern', { video_id: '../x' }],
    ['an hour that is no date', { at: 'ayer' }],
    ['a description that is not text', { descripcion: 42 }],
    ['a description past 280 characters', { descripcion: 'd'.repeat(281) }],
  ])('refuses %s', (_case, change) => {
    expect(unitVideoInputOf({ ...valid, ...change })).toBeNull();
  });
});

describe('the form it opens', () => {
  it('has nothing to fill and forwards exactly the tool’s args, the service from the door', () => {
    // Arrange
    const input = unitVideoInputOf(valid)!;
    // Act
    const prepared = unitVideoPrepared('srv-318', input);
    // Assert
    expect(prepared.form).toMatchObject({ id: 'agregar_video_adicional', schema: { properties: {} } });
    expect(prepared.context).toEqual({ servicioId: 'srv-318', informeId: valid.report_id, tramoId: valid.tramo_id, videoId: valid.video_id, at: valid.at });
  });

  it('forwards the description only with text', () => {
    expect(unitVideoPrepared('srv-318', unitVideoInputOf({ ...valid, descripcion: 'Rodillo' })!).context).toMatchObject({ descripcion: 'Rodillo' });
    expect(unitVideoPrepared('srv-318', unitVideoInputOf({ ...valid, at: undefined })!).context).toEqual({ servicioId: 'srv-318', informeId: valid.report_id, tramoId: valid.tramo_id, videoId: valid.video_id });
  });
});
