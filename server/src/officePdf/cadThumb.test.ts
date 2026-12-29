import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cadThumbOf as thumbAnswerOf, type PlanModel } from '@lilachat/shared';
import { cadThumbOf, planThumbSvg, THUMB_SIZE, type CadThumbDeps } from './cadThumb.js';
import type { OfficePdfOutcome } from './officePdfService.js';

/**
 * José 29/12 («se ve feo… con imagen rota»): the CAD card shows a picture of the real plan. The server draws it from
 * the plan model, on both papers, and says which AutoCAD wrote the file; a plan it cannot draw has no picture.
 */
const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const PALETTE = { dark: { paper: '#0b0b0c', ink: '#f4f4f5' }, light: { paper: '#ffffff', ink: '#111113' } };

const model = (): PlanModel => ({
  v: 1, space: 'model', units: 6, scale: 100, origin: [0, 0], fit: [0, 0, 1000, 400], bounds: [0, 0, 1000, 400],
  layers: [{ name: 'MUROS', color: '#ffffff', count: 1, on: true }, { name: 'MOBILIARIO', color: '#0000ff', count: 1, on: false }],
  strokes: [{ l: 0, c: '#ffffff', d: ['M0 0L1000 400'] }, { l: 1, c: '#0000ff', d: ['M0 400L1000 0'] }],
  fills: [{ l: 0, c: '#ff0000', d: ['M0 0h10v10z'], o: 0.3 }],
  texts: [], hits: [], snaps: [],
});

let cacheDir: string;
beforeEach(async () => {
  cacheDir = await mkdtemp(path.join(os.tmpdir(), 'cad-thumb-test-'));
});
afterEach(async () => rm(cacheDir, { recursive: true, force: true }));

describe('planThumbSvg', () => {
  it('draws the layers that are on, in the paper\'s inks, framed 16:10 around the plan', () => {
    // Act
    const light = planThumbSvg(model(), 'light', PALETTE.light);
    const dark = planThumbSvg(model(), 'dark', PALETTE.dark);
    // Assert
    expect(light).toContain(`width="${THUMB_SIZE.width}" height="${THUMB_SIZE.height}"`);
    expect(light).toContain('stroke="#111113"');
    expect(dark).toContain('stroke="#ffffff"');
    expect(light).not.toContain('M0 400L1000 0');
    expect(light).toContain('fill-opacity="0.3"');
    const [x, y, w, h] = /viewBox="([^"]+)"/.exec(light)![1]!.split(' ').map(Number);
    expect(w! / h!).toBeCloseTo(1.6, 5);
    expect(x).toBeLessThan(0);
    expect(y! + h!).toBeGreaterThan(400);
  });
});

describe('cadThumbOf', () => {
  const source = { url: '/media/chat/planta.dwg', fileName: 'Planta.dwg', sizeBytes: 900 };
  const depsOf = (plan: OfficePdfOutcome, bytes = Buffer.from('AC1032\u0000\u0000rest')): CadThumbDeps => ({ cacheDir, readSource: vi.fn(async () => bytes), plan: vi.fn(async () => plan), palette: PALETTE });

  it('a drawn plan gives two WebP pictures and its AutoCAD, kept for the next card', async () => {
    // Arrange
    const planPath = path.join(cacheDir, 'model.plan.json.gz');
    await writeFile(planPath, gzipSync(JSON.stringify(model())));
    const deps = depsOf({ ok: true, path: planPath });
    // Act
    const outcome = await cadThumbOf(source, deps);
    const again = await cadThumbOf(source, deps);
    // Assert
    expect(outcome.ok).toBe(true);
    const answer = thumbAnswerOf(JSON.parse(await readFile((outcome as { path: string }).path, 'utf8')));
    expect(answer?.version).toBe('AutoCAD 2018');
    const picture = Buffer.from(answer!.dark!.split(',')[1]!, 'base64');
    expect(await sharp(picture).metadata()).toEqual(expect.objectContaining({ format: 'webp', width: THUMB_SIZE.width, height: THUMB_SIZE.height }));
    expect(answer?.light).toMatch(/^data:image\/webp;base64,/);
    expect(again).toEqual(outcome);
    expect(deps.plan).toHaveBeenCalledTimes(1);
  });

  it('a plan the server cannot draw is a card without a picture, never a broken one', async () => {
    // Arrange
    const deps = depsOf({ ok: false, status: 422, message: 'No se pudo abrir este plano aquí. Ábrelo con otra app.' }, await readFile(path.join(FIXTURES, 'visor-entidades.dxf')));
    // Act
    const outcome = await cadThumbOf(source, deps);
    // Assert
    expect(outcome.ok).toBe(true);
    expect(JSON.parse(await readFile((outcome as { path: string }).path, 'utf8'))).toEqual({ version: 'AutoCAD 2018', dark: null, light: null });
  });

  it('a failure that may pass (too big, the file did not come) is said, and not kept', async () => {
    // Arrange
    const deps = depsOf({ ok: false, status: 502, message: 'No se pudo leer el documento.' });
    // Act
    const outcome = await cadThumbOf(source, deps);
    // Assert
    expect(outcome).toEqual({ ok: false, status: 502, message: 'No se pudo leer el documento.' });
  });
});
