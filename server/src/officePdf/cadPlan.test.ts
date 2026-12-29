import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CAD_PLAN_TEXT, planModelOf, type PlanHit, type PlanModel } from '@lilachat/shared';
import { CadPdfError, findCadPython, findDwg2dxf } from './cadPdf.js';
import { convertCadPlan, type CadPlanJob } from './cadPlan.js';

/**
 * José 29/12: «si toco un elemento, ¿no tengo detalle de él?». A DWG or DXF becomes the plan model the viewer draws.
 * These run the real tools on the fixtures (`fixtures/make_cad_fixtures.py`); a machine without them skips them.
 */
const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const TIMEOUT_MS = 60_000;
const QUANT_STEPS = 1 << 20;
const [python, dwg2dxf] = await Promise.all([findCadPython(), findDwg2dxf()]);
const scaleEntities = Number(process.env.CAD_SCALE_ENTITIES ?? 0);

let workDir: string;
const jobOf = async (name: string, extension = 'dxf'): Promise<CadPlanJob> => ({ bytes: await readFile(path.join(FIXTURES, name)), extension, workDir, output: path.join(workDir, 'model.json.gz') });
const modelOf = async (job: CadPlanJob): Promise<PlanModel> => {
  const model = planModelOf(JSON.parse(gunzipSync(await readFile(job.output)).toString('utf8')));
  if (!model) throw new Error('not a plan model');
  return model;
};
const hitsOf = (model: PlanModel, kind: PlanHit['k']) => model.hits.filter((hit) => hit.k === kind);
const layerOf = (model: PlanModel, hit: PlanHit) => model.layers[hit.l]?.name;

beforeEach(async () => {
  workDir = await mkdtemp(path.join(os.tmpdir(), 'cad-plan-test-'));
});
afterEach(async () => rm(workDir, { recursive: true, force: true }));

describe.skipIf(!python)('convertCadPlan', () => {
  it('each entity the detail card knows comes with what it shows, in the file\'s units', async () => {
    // Arrange
    const job = await jobOf('visor-entidades.dxf');
    // Act
    await convertCadPlan(job);
    // Assert
    const model = await modelOf(job);
    expect(model.units).toBe(6);
    expect(hitsOf(model, 'line')[0]?.p).toEqual({ length: 12 });
    expect(hitsOf(model, 'polyline').map((hit) => hit.p)).toEqual([{ length: 42, vertices: 4, closed: true, area: 108 }, { length: 3.141593, vertices: 2, closed: false }]);
    expect(hitsOf(model, 'arc')[0]?.p).toEqual({ radius: 1.5, length: 2.356194, angle: 90 });
    expect(hitsOf(model, 'circle')[0]?.p).toEqual({ radius: 0.5, area: 0.7853982, length: 3.141593 });
    expect(hitsOf(model, 'text')[0]?.p).toEqual({ text: 'SALA COMEDOR', height: 0.3 });
    expect(hitsOf(model, 'mtext')[0]?.p.text).toBe('Dormitorio 1\nPiso de madera');
    expect(hitsOf(model, 'insert')[0]?.p).toEqual({ block: 'MESA', attribs: [['CODIGO', 'M-01']] });
    expect(hitsOf(model, 'dimension')[0]?.p).toEqual({ measurement: 12, dimension: 'linear' });
    expect(hitsOf(model, 'hatch').map((hit) => hit.p)).toEqual([{ area: 6, pattern: 'ANSI31', solid: false }, { area: 1, pattern: 'SOLID', solid: true }]);
    expect(hitsOf(model, 'leader')[0]?.p).toEqual({ text: 'Ver detalle A' });
    expect(hitsOf(model, 'point')[0]?.p).toEqual({ x: 5, y: 5 });
    expect(hitsOf(model, 'ellipse')[0]?.p.length).toBeCloseTo(4.8447, 3);
  }, TIMEOUT_MS);

  it('layers keep their name, color and count; one the file has off starts off, and is still drawn', async () => {
    // Arrange
    const job = await jobOf('visor-entidades.dxf');
    // Act
    await convertCadPlan(job);
    // Assert
    const model = await modelOf(job);
    const furniture = model.layers.findIndex((layer) => layer.name === 'MOBILIARIO');
    expect(model.layers[furniture]).toEqual({ name: 'MOBILIARIO', color: '#0000ff', count: 1, on: false });
    expect(model.layers.find((layer) => layer.name === 'EJES')).toEqual(expect.objectContaining({ color: '#ff0000', on: true }));
    expect(model.strokes.some((stroke) => stroke.l === furniture)).toBe(true);
    expect(model.texts.some((text) => text[6] === 'M-01')).toBe(true);
    expect(layerOf(model, hitsOf(model, 'insert')[0]!)).toBe('MOBILIARIO');
  }, TIMEOUT_MS);

  it('geometry is in plan integers, y down, inside the fit box; a pattern hatch is a light fill', async () => {
    // Arrange
    const job = await jobOf('visor-entidades.dxf');
    // Act
    await convertCadPlan(job);
    // Assert
    const model = await modelOf(job);
    expect(Math.max(model.fit[2] - model.fit[0], model.fit[3] - model.fit[1])).toBe(QUANT_STEPS);
    expect(model.strokes.every((stroke) => stroke.d.every((chunk) => /^M-?\d+[ -]\d+/.test(chunk)))).toBe(true);
    expect(model.fills.map((fill) => fill.o)).toEqual(expect.arrayContaining([0.3, 0.85]));
    expect(model.snaps.length % 2).toBe(0);
    expect(model.snaps.length).toBeGreaterThan(20);
    const line = hitsOf(model, 'line')[0]!;
    // (0, 0) → (12, 0): y down, so both ends share the bottom row of the drawing.
    expect(line.s?.[1]).toBe(line.s?.[3]);
    expect(line.s![2] - line.s![0]).toBe(Math.round(12 * model.scale));
  }, TIMEOUT_MS);

  it('José 29/12: labels LibreDWG mirrored millions of units away stay out of the model, as from the PDF', async () => {
    // Arrange
    const job = await jobOf('utm-etiquetas-espejo.dxf');
    // Act
    await convertCadPlan(job);
    // Assert
    const model = await modelOf(job);
    expect(model.hits.length).toBe(180);
    expect(model.bounds[3] - model.bounds[1]).toBeLessThan(2 * QUANT_STEPS);
  }, TIMEOUT_MS);

  it('broken references and a paper-space-only plan still give a model', async () => {
    // Arrange
    const broken = await jobOf('civil3d-referencias.dxf');
    const paper = await jobOf('solo-presentacion.dxf');
    // Act
    await convertCadPlan(broken);
    const brokenModel = await modelOf(broken);
    await convertCadPlan(paper);
    const paperModel = await modelOf(paper);
    // Assert
    expect(brokenModel.hits.length).toBeGreaterThan(4);
    expect(paperModel.space).toBe('paper');
    expect(paperModel.units).toBe(0);
  }, TIMEOUT_MS);

  it.skipIf(!dwg2dxf)('a DWG goes through LibreDWG first', async () => {
    // Arrange
    const job = await jobOf('plano-prueba.dwg', 'dwg');
    // Act
    await convertCadPlan(job);
    // Assert
    expect((await modelOf(job)).hits.length).toBeGreaterThan(5);
  }, TIMEOUT_MS);

  it('nothing to draw is the empty state; a file that is not a plan is the one clear message', async () => {
    // Arrange
    const empty = await jobOf('vacio.dxf');
    const junk = { ...(await jobOf('vacio.dxf')), bytes: Buffer.from('this is not a drawing') };
    // Act / Assert
    await expect(convertCadPlan(empty)).rejects.toEqual(new CadPdfError(CAD_PLAN_TEXT.empty));
    await expect(convertCadPlan(junk)).rejects.toEqual(new CadPdfError(CAD_PLAN_TEXT.unopenable));
  }, TIMEOUT_MS);
});

/** Opt-in (`CAD_SCALE_ENTITIES=35560 npx vitest run cadPlan`): a plan the size of José's, timed and weighed. */
describe.skipIf(!python || !scaleEntities)('convertCadPlan at scale', () => {
  it('a plan of thousands of entities gives a model within the CAD timeout', async () => {
    // Arrange
    await promisify(execFile)(python!, ['-I', path.join(FIXTURES, 'make_cad_fixtures.py'), workDir, String(scaleEntities)]);
    const job = { ...(await jobOf('vacio.dxf')), bytes: await readFile(path.join(workDir, 'escala.dxf')) };
    const started = Date.now();
    // Act
    const counts = await convertCadPlan(job);
    // Assert
    const zipped = (await stat(job.output)).size;
    const raw = gunzipSync(await readFile(job.output)).length;
    console.info(`[cad-plan-scale] ${scaleEntities} entities, ${(job.bytes.length / 1e6).toFixed(1)} MB DXF: ${Date.now() - started} ms, model ${(raw / 1e6).toFixed(1)} MB (${(zipped / 1e6).toFixed(2)} MB gzip)`, counts);
    expect(counts?.entities).toBe(scaleEntities);
  }, 600_000);
});
