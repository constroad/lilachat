import { describe, expect, it } from 'vitest';
import { planChunksOf, planHostMessageOf, planInjection, planPageMessageOf } from './planBridge.js';
import { isEmptyPlan, planModelOf } from './planModel.js';

/** José 29/12: the plan model the server makes, checked before it is drawn; and the APK ↔ page messages. */
const raw = () => ({
  v: 1,
  space: 'model',
  units: 6,
  scale: 100,
  origin: [0, 10],
  fit: [0, 0, 1000, 800],
  bounds: [0, 0, 1000, 800],
  layers: [{ name: 'MUROS', color: '#FFFFFF', count: 2, on: true }, { name: 'MOBILIARIO', color: 'blue', count: 1, on: false }],
  strokes: [{ l: 0, c: '#ffffff', d: ['M0 0l10 0'] }, { l: 9, c: '#ffffff', d: ['M0 0l1 1'] }, { l: 1, c: '#0000ff', d: [] }],
  fills: [{ l: 0, c: '#ff0000', d: ['M0 0l1 0l0 1z'], o: 7 }],
  texts: [[0, '#ffffff', 10, 20, 30, 0, 'SALA'], [0, '#ffffff', 'x', 20, 30, 0, 'roto']],
  hits: [
    { k: 'line', l: 0, b: [0, 0, 10, 0], p: { length: 4, junk: { a: 1 } }, s: [0, 0, 10, 0] },
    { k: 'insert', l: 1, b: [1, 1, 2, 2], p: { block: 'MESA', attribs: [['CODIGO', 'M-01'], ['roto']] } },
    { k: 'virus', l: 0, b: [0, 0, 1, 1], p: {} },
    { k: 'line', l: 5, b: [0, 0, 1, 1], p: {} },
  ],
  snaps: [0, 0, 10, 0, 7],
});

describe('planModelOf', () => {
  it('keeps what has the expected shape and drops the rest', () => {
    // Act
    const model = planModelOf(raw());
    // Assert
    expect(model?.layers).toEqual([{ name: 'MUROS', color: '#ffffff', count: 2, on: true }, { name: 'MOBILIARIO', color: '#ffffff', count: 1, on: false }]);
    expect(model?.strokes).toEqual([{ l: 0, c: '#ffffff', d: ['M0 0l10 0'] }]);
    expect(model?.fills[0]?.o).toBe(1);
    expect(model?.texts).toEqual([[0, '#ffffff', 10, 20, 30, 0, 'SALA']]);
    expect(model?.hits).toEqual([
      { k: 'line', l: 0, b: [0, 0, 10, 0], p: { length: 4 }, s: [0, 0, 10, 0] },
      { k: 'insert', l: 1, b: [1, 1, 2, 2], p: { block: 'MESA', attribs: [['CODIGO', 'M-01']] } },
    ]);
    expect(model?.snaps).toEqual([0, 0, 10, 0]);
  });

  it('refuses another version, a broken scale or fit, and a broken layer list', () => {
    // Act / Assert
    expect(planModelOf({ ...raw(), v: 2 })).toBeNull();
    expect(planModelOf({ ...raw(), scale: 0 })).toBeNull();
    expect(planModelOf({ ...raw(), fit: [0, 0, 1] })).toBeNull();
    expect(planModelOf({ ...raw(), layers: [{ color: '#ffffff' }] })).toBeNull();
    expect(planModelOf('nothing')).toBeNull();
  });

  it('a model with nothing to draw is empty', () => {
    // Act
    const model = planModelOf({ ...raw(), strokes: [], fills: [], texts: [] });
    // Assert
    expect(model && isEmptyPlan(model)).toBe(true);
    expect(isEmptyPlan(planModelOf(raw())!)).toBe(false);
  });
});

describe('plan bridge', () => {
  it('the page says only what it may say', () => {
    // Act / Assert
    expect(planPageMessageOf('{"type":"convert"}')).toEqual({ type: 'convert' });
    expect(planPageMessageOf('{"type":"convert","extra":1}')).toEqual({ type: 'convert' });
    expect(planPageMessageOf('{"type":"rm -rf"}')).toBeNull();
    expect(planPageMessageOf('not json')).toBeNull();
  });

  it('the host\'s messages are checked on the page', () => {
    // Act / Assert
    expect(planHostMessageOf(JSON.stringify({ type: 'header', header: { name: 'Planta.dwg', meta: 'Plano CAD', viewOnly: true } }))).toEqual({ type: 'header', header: { name: 'Planta.dwg', meta: 'Plano CAD', viewOnly: true } });
    expect(planHostMessageOf(JSON.stringify({ type: 'load', load: { state: 'failed', message: 'x', canRetry: true } }))).toEqual({ type: 'load', load: { state: 'failed', message: 'x', canRetry: true } });
    expect(planHostMessageOf(JSON.stringify({ type: 'theme', theme: { dark: true, top: 24 } }))).toBeNull();
    expect(planHostMessageOf(JSON.stringify({ type: 'load', load: { state: 'weird', message: 'x' } }))).toBeNull();
    expect(planHostMessageOf(JSON.stringify({ type: 'back' }))).toEqual({ type: 'back' });
  });

  it('the model goes in ordered pieces, and each injection hands one message as a string', () => {
    // Arrange
    const json = 'x'.repeat(10);
    // Act
    const chunks = planChunksOf(json, 4);
    const script = planInjection({ type: 'chunk', text: 'a"b\u2028' });
    // Assert
    expect(chunks).toEqual(['xxxx', 'xxxx', 'xx']);
    const handed: string[] = [];
    new Function('window', script)({ obrixPlan: { receive: (text: string) => handed.push(text) } });
    expect(planHostMessageOf(handed[0]!)).toEqual({ type: 'chunk', text: 'a"b\u2028' });
  });
});
