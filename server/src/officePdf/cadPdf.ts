import { execFile } from 'node:child_process';
import { readFile, rename, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { OFFICE_PDF_TEXT } from '@lilachat/shared';
import { cadPrintableHtml, readableOnWhite, svgPageOf } from './cadSvg.js';
import { chromePrintArgs, findChrome, firstExecutable, runToFile } from './pdfEngines.js';

/**
 * A CAD plan as a PDF (José 29/12: «si me envían un archivo cad, ¿puedo convertirlo en PDF?»). Only free tools,
 * none installed by Obrix:
 * - DWG → DXF with LibreDWG's `dwg2dxf` (GPL, `brew install libredwg`).
 * - DXF → SVG with ezdxf's drawing add-on (MIT, pure Python: `pip install ezdxf pillow`), the model space fitted to
 *   one A3 page, upright or sideways as the drawing is, on white.
 * - SVG → PDF with the machine's Chrome, as the office documents.
 * What the machine lacks is a clear refusal: «No se pudo convertir este plano. Descárgalo para verlo.»
 */
export type CadJob = { bytes: Buffer; extension: string; title: string; workDir: string; output: string };
export class CadPdfError extends Error {}

const DWG2DXF_CANDIDATES = ['/opt/homebrew/bin/dwg2dxf', '/usr/local/bin/dwg2dxf', '/usr/bin/dwg2dxf'];
/** The venv Torre makes for it first (`~/.obrix-cad`), then a system Python that has ezdxf. */
const PYTHON_CANDIDATES = [path.join(os.homedir(), '.obrix-cad/bin/python3'), '/opt/homebrew/bin/python3', '/usr/local/bin/python3', '/usr/bin/python3'];
const PROBE_TIMEOUT_MS = 15_000;
/** Exit code of the drawing script when the model space is empty. */
const EMPTY_PLAN_EXIT = 3;

/** Run isolated (`-I`): the plan is someone else's file, and nothing from its folder is imported. */
export const CAD_DRAW_SCRIPT = `
import sys
from ezdxf import recover, bbox
from ezdxf.addons.drawing import Frontend, RenderContext, svg, layout, config
doc, auditor = recover.readfile(sys.argv[1])
msp = doc.modelspace()
extents = bbox.extents(msp, fast=True)
if not extents.has_data:
    sys.exit(${EMPTY_PLAN_EXIT})
width, height = (420, 297) if extents.size.x >= extents.size.y else (297, 420)
backend = svg.SVGBackend()
settings = config.Configuration(background_policy=config.BackgroundPolicy.WHITE, color_policy=config.ColorPolicy.COLOR)
Frontend(RenderContext(doc), backend, config=settings).draw_layout(msp, finalize=True)
page = layout.Page(width, height, layout.Units.mm, margins=layout.Margins.all(10))
with open(sys.argv[2], "w", encoding="utf-8") as out:
    out.write(backend.get_string(page, settings=layout.Settings(fit_page=True)))
`;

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

/** The plan as a DXF on disk: a DWG goes through `dwg2dxf` first. */
async function dxfOf(job: CadJob): Promise<string> {
  const inputPath = path.join(job.workDir, `plan.${job.extension}`);
  await writeFile(inputPath, job.bytes);
  if (job.extension === 'dxf') return inputPath;
  const dwg2dxf = await findDwg2dxf();
  if (!dwg2dxf) throw new CadPdfError('dwg2dxf is not installed');
  const dxfPath = path.join(job.workDir, 'plan.dxf');
  await runToFile(dwg2dxf, ['-y', '-o', dxfPath, inputPath], dxfPath);
  return dxfPath;
}

async function svgOf(dxfPath: string, workDir: string): Promise<string> {
  const python = await findCadPython();
  if (!python) throw new CadPdfError('ezdxf is not installed');
  const svgPath = path.join(workDir, 'plan.svg');
  await runToFile(python, ['-I', '-c', CAD_DRAW_SCRIPT, dxfPath, svgPath], svgPath);
  return readFile(svgPath, 'utf8');
}

/** The plan's PDF at `job.output`; any failure is the one message the person reads. */
export async function convertCad(job: CadJob): Promise<void> {
  try {
    const chrome = await findChrome();
    if (!chrome) throw new CadPdfError('no Chrome to print');
    const svg = readableOnWhite(await svgOf(await dxfOf(job), job.workDir));
    const page = svgPageOf(svg);
    if (!page) throw new CadPdfError('the drawing has no page size');
    const htmlPath = path.join(job.workDir, 'plan.html');
    await writeFile(htmlPath, cadPrintableHtml({ title: job.title, svg, page }));
    const pdfPath = path.join(job.workDir, 'plan.pdf');
    await runToFile(chrome, chromePrintArgs({ htmlPath, pdfPath, profileDir: path.join(job.workDir, 'profile') }), pdfPath);
    await rename(pdfPath, job.output);
  } catch (error) {
    console.warn('[cad-pdf] conversion failed:', job.extension, error instanceof Error ? error.message : 'unknown');
    throw new CadPdfError(OFFICE_PDF_TEXT.cadUnconvertible);
  }
}
