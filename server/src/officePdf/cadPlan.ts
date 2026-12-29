import { rename } from 'node:fs/promises';
import path from 'node:path';
import { CAD_PLAN_TEXT } from '@lilachat/shared';
import { CAD_PLAN_SCRIPT } from './cadPlanScript.js';
import { CadPdfError, CadStepError, drawCountsOf, dxfOf, findCadPython, logFailure, runStep, type CadDrawCounts } from './cadPdf.js';

/**
 * A DWG or DXF as the plan model the viewer draws (José 29/12: «si toco un elemento, ¿no tengo detalle de él?»):
 * the same DWG → DXF step as the PDF, then `CAD_PLAN_SCRIPT` writes the gzipped JSON. No Chrome: the phone or the
 * browser draws it. Any failure is the one message the person reads (or «no tiene nada que dibujar» for an empty
 * plan), and the log says which step and why.
 */
export type CadPlanJob = { bytes: Buffer; extension: string; workDir: string; output: string };

const MODEL_FILE = 'plan.json.gz';
const NOTHING_DRAWN = 'no layout has a drawing';

export async function convertCadPlan(job: CadPlanJob): Promise<CadDrawCounts | null> {
  const started = Date.now();
  try {
    const python = await findCadPython();
    if (!python) throw new CadPdfError('ezdxf is not installed');
    const dxfPath = await dxfOf(job);
    const modelPath = path.join(job.workDir, MODEL_FILE);
    const run = await runStep('model', python, ['-I', '-c', CAD_PLAN_SCRIPT, dxfPath, modelPath], modelPath);
    // A model the script left halfway (killed at the timeout) is never kept: the cache would serve it for a week.
    if (run.exitCode !== 0) throw new CadPdfError(`the model step failed: ${run.exitCode ?? 'timeout'}`);
    await rename(modelPath, job.output);
    const counts = drawCountsOf(run.stderrTail);
    console.info('[cad-plan] made:', job.extension, `${Date.now() - started} ms`, counts ? JSON.stringify(counts) : 'no counts');
    return counts;
  } catch (error) {
    logFailure(job.extension, error, '[cad-plan]');
    // A plan with nothing to draw is the viewer's empty state, not an error.
    const empty = error instanceof CadStepError && error.message === NOTHING_DRAWN;
    throw new CadPdfError(empty ? CAD_PLAN_TEXT.empty : CAD_PLAN_TEXT.unopenable);
  }
}
