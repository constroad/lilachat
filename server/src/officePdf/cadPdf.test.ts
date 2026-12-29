import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OFFICE_PDF_TEXT } from '@lilachat/shared';
import { CadPdfError, convertCad, findCadPython, findDwg2dxf } from './cadPdf.js';
import { findChrome } from './pdfEngines.js';

/**
 * José 29/12: a DWG or DXF plan becomes a one-page PDF. These run the real tools on real files (a small floor plan
 * drawn with ezdxf and saved as DWG by LibreDWG); a machine without them skips what it cannot run.
 */
const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const A3_LANDSCAPE_PT = /MediaBox \[0 0 1191\.\d+ 841\.\d+\]/;
const [python, dwg2dxf, chrome] = await Promise.all([findCadPython(), findDwg2dxf(), findChrome()]);
const canDraw = Boolean(python && chrome);

let workDir: string;
const jobOf = async (name: string, extension: string) => ({ bytes: await readFile(path.join(FIXTURES, name)), extension, title: 'Planta', workDir, output: path.join(workDir, 'out.pdf') });
const pagesOf = (pdf: string) => (pdf.match(/\/Type\s*\/Page\b/g) ?? []).length;

beforeEach(async () => {
  workDir = await mkdtemp(path.join(os.tmpdir(), 'cad-pdf-test-'));
});
afterEach(async () => rm(workDir, { recursive: true, force: true }));

describe('convertCad', () => {
  it.skipIf(!canDraw)('draws a DXF plan on one A3 page, sideways because the plan is wider', async () => {
    // Arrange
    const job = await jobOf('plano-prueba.dxf', 'dxf');
    // Act
    await convertCad(job);
    // Assert
    const pdf = (await readFile(job.output)).toString('latin1');
    expect(pdf.startsWith('%PDF')).toBe(true);
    expect(pagesOf(pdf)).toBe(1);
    expect(pdf).toMatch(A3_LANDSCAPE_PT);
  }, 60_000);

  it.skipIf(!canDraw || !dwg2dxf)('a DWG goes through LibreDWG first and comes out the same', async () => {
    // Arrange
    const job = await jobOf('plano-prueba.dwg', 'dwg');
    // Act
    await convertCad(job);
    // Assert
    const pdf = (await readFile(job.output)).toString('latin1');
    expect(pagesOf(pdf)).toBe(1);
    expect(pdf).toMatch(A3_LANDSCAPE_PT);
  }, 60_000);

  it.skipIf(!canDraw)('a file that is not a plan is the one clear message', async () => {
    // Arrange
    const job = { ...(await jobOf('plano-prueba.dxf', 'dxf')), bytes: Buffer.from('this is not a drawing') };
    // Act / Assert
    await expect(convertCad(job)).rejects.toEqual(new CadPdfError(OFFICE_PDF_TEXT.cadUnconvertible));
  }, 60_000);
});
