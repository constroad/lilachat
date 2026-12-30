import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OFFICE_PDF_TEXT } from '@lilachat/shared';
import { CadPdfError, convertCad, findCadPython, findDwg2dxf, type CadJob } from './cadPdf.js';
import { CAD_READ_SCRIPT } from './cadReadScript.js';
import { findChrome } from './pdfEngines.js';

/**
 * José 29/12: his Civil 3D DWG did not convert, and «asume todos los posibles errores comunes de un archivo CAD».
 * Each fixture in `fixtures/` (made by `make_cad_fixtures.py`) carries one family of real-world faults; every one
 * must still give the PDF, and what was left out is counted. A machine without the tools skips what it cannot run.
 */
const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const A3_LANDSCAPE_PT = /MediaBox \[0 0 1191\.\d+ 841\.\d+\]/;
const A3_PORTRAIT_PT = /MediaBox \[0 0 841\.\d+ 1191\.\d+\]/;
const CONVERT_TIMEOUT_MS = 60_000;
const HEAVY_PLAN_BUDGET_MS = 5_000;
const CUT_SHARE = 0.82;
const UTF8_BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const [python, dwg2dxf, chrome] = await Promise.all([findCadPython(), findDwg2dxf(), findChrome()]);
const canDraw = Boolean(python && chrome);
const scaleEntities = Number(process.env.CAD_SCALE_ENTITIES ?? 0);
/** The fit box the PDF and the viewer use, and how many entities it leaves out, straight from the shared Python. */
const FIT_PROBE = String.raw`
doc = read_plan(sys.argv[1])
repair_references(doc)
space, boxes = first_drawn_layout(doc)
extents, strays = plan_extents(boxes)
print(json.dumps({"box": [extents.extmin.x, extents.extmin.y, extents.extmax.x, extents.extmax.y], "strays": len(strays)}))
`;
type Fit = { box: [number, number, number, number]; strays: number };
const fitOf = async (name: string): Promise<Fit> => {
  const { stdout } = await promisify(execFile)(python!, ['-I', '-c', CAD_READ_SCRIPT + FIT_PROBE, path.join(FIXTURES, name)]);
  return JSON.parse(stdout) as Fit;
};
const LOT_SHEET_WIDTH = 11_550;
// The four MTEXT and INSERT 441 away on the left stay (labels that close are the plan's); they cost under 8%.
const NEAR_LABELS_ALLOWANCE = 0.08;

let workDir: string;
const jobOf = async (name: string, extension = 'dxf'): Promise<CadJob> => ({
  bytes: await readFile(path.join(FIXTURES, name)),
  extension,
  title: 'Plano',
  workDir,
  output: path.join(workDir, 'out.pdf'),
});
const pdfOf = async (job: CadJob) => (await readFile(job.output)).toString('latin1');
const warningsOf = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map((call) => call.map(String).join(' '));

beforeEach(async () => {
  workDir = await mkdtemp(path.join(os.tmpdir(), 'cad-edge-test-'));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(workDir, { recursive: true, force: true });
});

describe.skipIf(!canDraw)('convertCad with broken plans', () => {
  it('a DSTYLE override that LibreDWG left pointing at an XRECORD is dropped, and missing tables fall back', async () => {
    // Arrange: José's fault (a LEADER and a DIMENSION), a missing layer, linetype, text style and dimstyle.
    const job = await jobOf('civil3d-referencias.dxf');
    // Act
    const counts = await convertCad(job);
    // Assert
    expect(await pdfOf(job)).toMatch(A3_LANDSCAPE_PT);
    expect(counts?.repaired).toBeGreaterThanOrEqual(2);
    expect(counts?.undrawn).toBe(0);
  }, CONVERT_TIMEOUT_MS);

  it('Civil 3D objects and proxies only their own program draws are skipped, the rest is drawn', async () => {
    // Arrange
    const job = await jobOf('objetos-civil3d.dxf');
    // Act
    const counts = await convertCad(job);
    // Assert
    expect(await pdfOf(job)).toMatch(A3_LANDSCAPE_PT);
    expect(counts?.entities).toBeGreaterThanOrEqual(3);
  }, CONVERT_TIMEOUT_MS);

  it.each([
    ['missing SHX, bigfont and TTF fonts, with Chinese, Arabic, Cyrillic and Greek text', 'fuentes.dxf'],
    ['an XREF whose file did not come with the plan', 'xref-ausente.dxf'],
    ['an invalid SPLINE inside a block and a one-point LEADER', 'entidades-rotas.dxf'],
    ['an old R12 plan in Windows-1252', 'r12-cp1252.dxf'],
    ['a binary DXF', 'binario.dxf'],
  ])('%s still prints', async (_fault, name) => {
    // Arrange
    const job = await jobOf(name);
    // Act
    await convertCad(job);
    // Assert
    expect(await pdfOf(job)).toMatch(A3_LANDSCAPE_PT);
  }, CONVERT_TIMEOUT_MS);

  it('an empty model space prints the paper space layout that has the drawing', async () => {
    // Arrange
    const job = await jobOf('solo-presentacion.dxf');
    // Act
    const counts = await convertCad(job);
    // Assert
    expect(await pdfOf(job)).toMatch(A3_LANDSCAPE_PT);
    expect(counts?.space).toBe('paper');
  }, CONVERT_TIMEOUT_MS);

  it('a stray line far away and lines on frozen, off or invisible layers do not shrink the plan to a dot', async () => {
    // Arrange: the plan is tall; each of those lines alone would make the page sideways.
    const job = await jobOf('lejanas-y-ocultas.dxf');
    // Act
    const counts = await convertCad(job);
    // Assert
    expect(await pdfOf(job)).toMatch(A3_PORTRAIT_PT);
    expect(counts?.strays).toBe(1);
  }, CONVERT_TIMEOUT_MS);

  it('José 29/12: labels LibreDWG mirrored millions of units away do not leave the UTM plan as dots', async () => {
    // Arrange: a wide plan near (266k, 8.72M), and 675 MTEXT and INSERT copies near y -8.7M and -17.4M.
    const job = await jobOf('utm-etiquetas-espejo.dxf');
    // Act
    const counts = await convertCad(job);
    // Assert
    expect(await pdfOf(job)).toMatch(A3_LANDSCAPE_PT);
    expect(counts?.strays).toBe(675);
  }, CONVERT_TIMEOUT_MS);

  it('José 29/12: two lone marks far to the sides do not shrink a plan view and its profile', async () => {
    // Arrange: plan and profile 10,000 wide with a gap between them; one mark 5,000 left, one 5,000 right.
    const job = await jobOf('marcas-sueltas.dxf');
    // Act
    const counts = await convertCad(job);
    // Assert
    expect(await pdfOf(job)).toMatch(A3_LANDSCAPE_PT);
    expect(counts?.strays).toBe(2);
  }, CONVERT_TIMEOUT_MS);

  it('solids, a dense hatch, 3D faces, a mesh and a spline print quickly (the hatch as a fill)', async () => {
    // Arrange
    const job = await jobOf('geometria-pesada.dxf');
    const started = Date.now();
    // Act
    await convertCad(job);
    // Assert
    expect(await pdfOf(job)).toMatch(A3_LANDSCAPE_PT);
    expect(Date.now() - started).toBeLessThan(HEAVY_PLAN_BUDGET_MS);
  }, CONVERT_TIMEOUT_MS);

  it('a DXF that ezdxf refuses (an XDATA list that never closes) is read again without XDATA', async () => {
    // Arrange
    const job = await jobOf('xdata-rota.dxf');
    // Act
    const counts = await convertCad(job);
    // Assert
    expect(await pdfOf(job)).toMatch(A3_LANDSCAPE_PT);
    expect(counts?.salvaged).toBe(1);
  }, CONVERT_TIMEOUT_MS);

  it('a DXF cut in the middle of its entities (a dwg2dxf that died) prints what it has', async () => {
    // Arrange
    const whole = await jobOf('plano-prueba.dxf');
    const job = { ...whole, bytes: whole.bytes.subarray(0, Math.floor(whole.bytes.length * CUT_SHARE)) };
    // Act
    const counts = await convertCad(job);
    // Assert
    expect(await pdfOf(job)).toMatch(/^%PDF/);
    expect(counts?.salvaged).toBe(1);
  }, CONVERT_TIMEOUT_MS);

  it('a DXF with a byte order mark prints', async () => {
    // Arrange
    const plain = await jobOf('plano-prueba.dxf');
    const job = { ...plain, bytes: Buffer.concat([UTF8_BOM, plain.bytes]) };
    // Act
    await convertCad(job);
    // Assert
    expect(await pdfOf(job)).toMatch(A3_LANDSCAPE_PT);
  }, CONVERT_TIMEOUT_MS);

  it('a DXF named .dwg is read as the DXF it is', async () => {
    // Arrange
    const job = await jobOf('plano-prueba.dxf', 'dwg');
    // Act
    await convertCad(job);
    // Assert
    expect(await pdfOf(job)).toMatch(A3_LANDSCAPE_PT);
  }, CONVERT_TIMEOUT_MS);

  it.skipIf(!dwg2dxf)('a DWG named .dxf goes through LibreDWG as the DWG it is', async () => {
    // Arrange
    const job = await jobOf('plano-prueba.dwg', 'dxf');
    // Act
    await convertCad(job);
    // Assert
    expect(await pdfOf(job)).toMatch(A3_LANDSCAPE_PT);
  }, CONVERT_TIMEOUT_MS);
});

describe.skipIf(!python)('the fit box of a plan with marks around it', () => {
  it('José 30/12: two lot lines and two dimension stubs 26% of the width to the right are left out', async () => {
    // Arrange: a sheet 11,550 wide (610 entities); C-PROP-LOTS strays 3,003 to the right, MTEXT/INSERT 441 to the left.
    // Act
    const fit = await fitOf('lotes-lejanos.dxf');
    // Assert
    const [minX, minY, maxX, maxY] = fit.box;
    expect(fit.strays).toBe(4);
    expect(maxX).toBeCloseTo(LOT_SHEET_WIDTH, 0);
    expect(minX).toBeGreaterThan(-LOT_SHEET_WIDTH * NEAR_LABELS_ALLOWANCE);
    expect([minY, maxY]).toEqual([0, 8000]);
  }, CONVERT_TIMEOUT_MS);

  it('José 30/12, his real DWG: the lone lot lines go too when mirrored labels far away stretch the drawing', async () => {
    // Arrange: the same sheet at UTM (259,146; 8,720,000) and 600 MTEXT/INSERT mirrored across x −259k…−556k and
    // y −8.7M…−17.4M, spread too wide for a gap to split them off.
    const east = 259_146;
    // Act
    const fit = await fitOf('utm-lotes-y-espejos.dxf');
    // Assert
    const [minX, minY, maxX, maxY] = fit.box;
    expect(fit.strays).toBe(604);
    expect(maxX).toBeCloseTo(east + LOT_SHEET_WIDTH, 0);
    expect(minX).toBeGreaterThan(east - LOT_SHEET_WIDTH * NEAR_LABELS_ALLOWANCE);
    expect([minY, maxY]).toEqual([8_720_000, 8_728_000]);
  }, CONVERT_TIMEOUT_MS);

  it('a title block drawn beside the plan as one INSERT, 200 units clear, stays in the fit', async () => {
    // Arrange: its center lies 17% of the plan's width away, but it nearly touches the plan.
    // Act
    const fit = await fitOf('cajetin-al-lado.dxf');
    // Assert
    expect(fit).toEqual({ box: [0, 0, 13_200, 7000], strays: 0 });
  }, CONVERT_TIMEOUT_MS);

  it('a profile 21% of the width beside its plan stays: it has too many entities to be a stray', async () => {
    // Arrange: plan and profile of 42 entities each; one lone mark far to each side.
    // Act
    const fit = await fitOf('marcas-sueltas.dxf');
    // Assert
    expect(fit.strays).toBe(2);
    expect([fit.box[0], fit.box[2]]).toEqual([0, 10_000]);
  }, CONVERT_TIMEOUT_MS);
});

describe.skipIf(!canDraw)('convertCad with files that are not plans', () => {
  it.skipIf(!dwg2dxf)('a DWG that LibreDWG cannot open (encrypted or damaged) is the clear message, logged as dwg2dxf', async () => {
    // Arrange
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const job = { ...(await jobOf('plano-prueba.dwg', 'dwg')), bytes: Buffer.concat([Buffer.from('AC1032'), Buffer.alloc(4096, 0x5a)]) };
    // Act / Assert
    await expect(convertCad(job)).rejects.toEqual(new CadPdfError(OFFICE_PDF_TEXT.cadUnconvertible));
    expect(warningsOf(warn).some((line) => line.includes('step=dwg2dxf'))).toBe(true);
  }, CONVERT_TIMEOUT_MS);

  it('a failed draw logs its step and the end of its stderr, without folders', async () => {
    // Arrange
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const brokenBinary = Buffer.concat([Buffer.from('AutoCAD Binary DXF\r\n\x1a\x00', 'latin1'), Buffer.alloc(512, 0xff)]);
    const job = { ...(await jobOf('plano-prueba.dxf')), bytes: brokenBinary };
    // Act
    await expect(convertCad(job)).rejects.toEqual(new CadPdfError(OFFICE_PDF_TEXT.cadUnconvertible));
    // Assert
    const lines = warningsOf(warn);
    expect(lines.some((line) => line.includes('step=draw'))).toBe(true);
    expect(lines.some((line) => line.includes('draw stderr:') && line.includes('Error'))).toBe(true);
    expect(lines.join('\n')).not.toContain(workDir);
    expect(lines.join('\n')).not.toContain(os.homedir());
  }, CONVERT_TIMEOUT_MS);
});

/** Opt-in (`CAD_SCALE_ENTITIES=35560 npx vitest run cadPdfEdgeCases`): a plan the size of José's, timed. */
describe.skipIf(!canDraw || !scaleEntities)('convertCad at scale', () => {
  it('a plan of thousands of entities prints within the CAD timeout', async () => {
    // Arrange
    await promisify(execFile)(python!, ['-I', path.join(FIXTURES, 'make_cad_fixtures.py'), workDir, String(scaleEntities)]);
    const job = { ...(await jobOf('plano-prueba.dxf')), bytes: await readFile(path.join(workDir, 'escala.dxf')) };
    const started = Date.now();
    // Act
    const counts = await convertCad(job);
    // Assert
    console.info(`[cad-scale] ${scaleEntities} entities, ${(job.bytes.length / 1e6).toFixed(1)} MB DXF: ${Date.now() - started} ms`, counts);
    expect(counts?.entities).toBe(scaleEntities);
  }, 600_000);
});
