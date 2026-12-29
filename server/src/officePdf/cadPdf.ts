import { execFile } from 'node:child_process';
import { readFile, rename, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { OFFICE_PDF_TEXT } from '@lilachat/shared';
import { CAD_DRAW_SCRIPT, CAD_SUMMARY_PREFIX, EMPTY_PLAN_EXIT } from './cadDrawScript.js';
import { cadPrintableHtml, readableOnWhite, svgPageOf } from './cadSvg.js';
import { chromePrintArgs, EngineError, findChrome, firstExecutable, runToFile, type EngineRun } from './pdfEngines.js';

/**
 * A CAD plan as a PDF (José 29/12: «si me envían un archivo cad, ¿puedo convertirlo en PDF?»). Only free tools,
 * none installed by Obrix:
 * - DWG → DXF with LibreDWG's `dwg2dxf` (GPL, `brew install libredwg`).
 * - DXF → SVG with ezdxf's drawing add-on (MIT, pure Python: `pip install ezdxf pillow`), the model space fitted to
 *   one A3 page, upright or sideways as the drawing is, on white.
 * - SVG → PDF with the machine's Chrome, as the office documents.
 * What the machine lacks is a clear refusal: «No se pudo convertir este plano. Descárgalo para verlo.» A broken plan
 * (José 29/12, a Civil 3D DWG) still prints: what cannot be drawn is left out and counted (`cadDrawScript.ts`).
 * Every failure logs its step and the end of that step's stderr.
 */
export type CadJob = { bytes: Buffer; extension: string; title: string; workDir: string; output: string };
export type CadFormat = 'dwg' | 'dxf';
export type CadStep = 'dwg2dxf' | 'draw' | 'chrome' | 'model';
/** What the draw left out or fixed, from its summary line: numbers only, nothing of the plan's content. */
export type CadDrawCounts = {
  entities: number;
  repaired: number;
  unrepaired: number;
  unmeasured: number;
  undrawn: number;
  strays: number;
  salvaged: number;
  space: 'model' | 'paper';
};
export class CadPdfError extends Error {}
export class CadStepError extends Error {
  constructor(readonly step: CadStep, message: string, readonly stderrTail: readonly string[]) {
    super(message);
  }
}

const DWG2DXF_CANDIDATES = ['/opt/homebrew/bin/dwg2dxf', '/usr/local/bin/dwg2dxf', '/usr/bin/dwg2dxf'];
/** The venv Torre makes for it first (`~/.obrix-cad`), then a system Python that has ezdxf. */
const PYTHON_CANDIDATES = [path.join(os.homedir(), '.obrix-cad/bin/python3'), '/opt/homebrew/bin/python3', '/usr/local/bin/python3', '/usr/bin/python3'];
const PROBE_TIMEOUT_MS = 15_000;
/**
 * One CAD step never holds the machine longer than this. Higher than a document's minute: ezdxf reads ~0.23 s per MB
 * of DXF (José's Civil 3D sheet was 92.8 MB), and a synthetic 200k-entity plan took 51 s to draw on an M4. The
 * viewer waits (202), and a conversion that outlasts it is still kept for the next open.
 */
export const CAD_ENGINE_TIMEOUT_MS = 240_000;
/** Every DWG starts with its version, `AC1009` (R12) to `AC1032` (2018+); anything else is read as a DXF. */
const DWG_HEADER = /^AC[0-9.]{4}$/;
const DWG_HEADER_LENGTH = 6;
const COUNT_FIELDS = ['entities', 'repaired', 'unrepaired', 'unmeasured', 'undrawn', 'strays', 'salvaged'] as const;

const hasEzdxf = (python: string): Promise<boolean> =>
  new Promise((resolve) => execFile(python, ['-I', '-c', 'import ezdxf.addons.drawing.svg'], { timeout: PROBE_TIMEOUT_MS }, (error) => resolve(!error)));

let pythonFound: Promise<string | null> | null = null;
/** The first Python that can draw a plan, looked up once per process (as LibreOffice is). */
export function findCadPython(): Promise<string | null> {
  pythonFound ??= (async () => {
    for (const candidate of PYTHON_CANDIDATES) {
      const runs = (await firstExecutable([candidate])) !== null;
      if (runs && (await hasEzdxf(candidate))) return candidate;
    }
    return null;
  })();
  return pythonFound;
}
export const findDwg2dxf = () => firstExecutable(DWG2DXF_CANDIDATES);

/** What the file is by its first bytes, not by its name: a DXF saved as `.dwg` happens. PURE. */
export const cadFormatOf = (bytes: Buffer): CadFormat =>
  DWG_HEADER.test(bytes.subarray(0, DWG_HEADER_LENGTH).toString('latin1')) ? 'dwg' : 'dxf';

const isCounts = (parsed: Record<string, unknown>): boolean =>
  COUNT_FIELDS.every((field) => typeof parsed[field] === 'number') && (parsed.space === 'model' || parsed.space === 'paper');

/** The draw's counts from its last summary line on stderr; none when it is missing or not what it should be. PURE. */
export function drawCountsOf(stderrTail: readonly string[]): CadDrawCounts | null {
  const summary = [...stderrTail].reverse().find((line) => line.startsWith(CAD_SUMMARY_PREFIX));
  if (!summary) return null;
  try {
    const parsed: unknown = JSON.parse(summary.slice(CAD_SUMMARY_PREFIX.length));
    if (typeof parsed !== 'object' || parsed === null || !isCounts(parsed as Record<string, unknown>)) return null;
    const fields = parsed as Record<string, unknown>;
    return { ...Object.fromEntries(COUNT_FIELDS.map((field) => [field, fields[field]])), space: fields.space } as CadDrawCounts;
  } catch {
    return null;
  }
}

/** One engine step; its failure keeps the step's name and the end of its stderr for the log. */
export async function runStep(step: CadStep, command: string, args: readonly string[], output: string): Promise<EngineRun> {
  try {
    return await runToFile(command, args, output, CAD_ENGINE_TIMEOUT_MS);
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'unknown';
    const message = (step === 'draw' || step === 'model') && reason === `the engine failed: ${EMPTY_PLAN_EXIT}` ? 'no layout has a drawing' : reason;
    throw new CadStepError(step, message, error instanceof EngineError ? error.stderrTail : []);
  }
}

/** LibreDWG stopped halfway but wrote a DXF: it is still drawn, and the log says why it may be incomplete. */
function logPartial(run: EngineRun): void {
  console.warn('[cad-pdf] dwg2dxf exited with', run.exitCode, '- drawing the DXF it wrote');
  for (const line of run.stderrTail) console.warn('[cad-pdf] dwg2dxf stderr:', line);
}

/** The plan as a DXF on disk: a DWG goes through `dwg2dxf` first (the PDF and the viewer's model both start here). */
export async function dxfOf(job: Pick<CadJob, 'bytes' | 'workDir'>): Promise<string> {
  const format = cadFormatOf(job.bytes);
  const inputPath = path.join(job.workDir, `plan.${format}`);
  await writeFile(inputPath, job.bytes);
  if (format === 'dxf') return inputPath;
  const dwg2dxf = await findDwg2dxf();
  if (!dwg2dxf) throw new CadPdfError('dwg2dxf is not installed');
  const dxfPath = path.join(job.workDir, 'plan-from-dwg.dxf');
  const run = await runStep('dwg2dxf', dwg2dxf, ['-y', '-o', dxfPath, inputPath], dxfPath);
  if (run.exitCode !== 0) logPartial(run);
  return dxfPath;
}

async function svgOf(dxfPath: string, workDir: string): Promise<{ svg: string; counts: CadDrawCounts | null }> {
  const python = await findCadPython();
  if (!python) throw new CadPdfError('ezdxf is not installed');
  const svgPath = path.join(workDir, 'plan.svg');
  const run = await runStep('draw', python, ['-I', '-c', CAD_DRAW_SCRIPT, dxfPath, svgPath], svgPath);
  return { svg: await readFile(svgPath, 'utf8'), counts: drawCountsOf(run.stderrTail) };
}

async function printSvg(chrome: string, job: CadJob, svg: string): Promise<void> {
  const page = svgPageOf(svg);
  if (!page) throw new CadPdfError('the drawing has no page size');
  const htmlPath = path.join(job.workDir, 'plan.html');
  await writeFile(htmlPath, cadPrintableHtml({ title: job.title, svg, page }));
  const pdfPath = path.join(job.workDir, 'plan.pdf');
  const run = await runStep('chrome', chrome, chromePrintArgs({ htmlPath, pdfPath, profileDir: path.join(job.workDir, 'profile') }), pdfPath);
  // A PDF Chrome left halfway (killed at the timeout) is never kept: the cache would serve it for a week.
  if (run.exitCode !== 0) throw new CadStepError('chrome', `the engine failed: ${run.exitCode ?? 'timeout'}`, run.stderrTail);
  await rename(pdfPath, job.output);
}

/** The step, the reason and the end of its stderr (paths already cut to file names): enough to know why. */
export function logFailure(extension: string, error: unknown, tag = '[cad-pdf]'): void {
  const step = error instanceof CadStepError ? error.step : 'setup';
  console.warn(`${tag} conversion failed:`, extension, `step=${step}`, error instanceof Error ? error.message : 'unknown');
  const tail = error instanceof CadStepError ? error.stderrTail : [];
  for (const line of tail) console.warn(`${tag} ${step} stderr:`, line);
}

/** The plan's PDF at `job.output`, and what the draw left out; any failure is the one message the person reads. */
export async function convertCad(job: CadJob): Promise<CadDrawCounts | null> {
  const started = Date.now();
  try {
    const chrome = await findChrome();
    if (!chrome) throw new CadPdfError('no Chrome to print');
    const { svg, counts } = await svgOf(await dxfOf(job), job.workDir);
    await printSvg(chrome, job, readableOnWhite(svg));
    console.info('[cad-pdf] converted:', job.extension, `${Date.now() - started} ms`, counts ? JSON.stringify(counts) : 'no counts');
    return counts;
  } catch (error) {
    logFailure(job.extension, error);
    throw new CadPdfError(OFFICE_PDF_TEXT.cadUnconvertible);
  }
}
