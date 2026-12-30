import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { cadThumbOf, hasCachedThumb, tokenPalette, type CadThumbDeps, type ThumbPalette } from './cadThumb.js';
import { CAD_PLAN_TEXT, convertsWithoutOffice, isCadExtension, OFFICE_CONVERT_MAX_BYTES, officeExtensionOf, officeFamilyOf, officeSizeProblem, readableFileName } from '@lilachat/shared';
import { CadPdfError, convertCad } from './cadPdf.js';
import { convertCadPlan } from './cadPlan.js';
import { toAbsoluteMediaUrl } from '../mediaClient.js';
import { readOwnMedia } from '../mediaDisk.js';
import { docxBodyHtml, printableHtml, sheetsHtml } from './officeHtml.js';
import { chromePrintArgs, findChrome, findSoffice, runToFile, sofficeArgs, sofficeOutputOf } from './pdfEngines.js';
import { csvRows, SHEET_LIMITS, xlsxSheets, type SheetTable } from './sheetRows.js';

/**
 * A chat's Word or Excel as a PDF (José 25/12), made once and kept: the viewer and «Convertir a PDF» ask for the
 * same file, and a second person opening it gets the copy. One conversion at a time on the machine (8 GB, it
 * serves everyone); two asks for the same file share the one in flight.
 */
export type OfficeSource = { url: string; fileName?: string; mime?: string; sizeBytes?: number };
export type OfficePdfOutcome = { ok: true; path: string } | { ok: false; status: number; message: string };
export type ConvertJob = { bytes: Buffer; extension: string; title: string; workDir: string; output: string };
export type OfficePdfDeps = { cacheDir: string; readSource: (url: string) => Promise<Buffer | null>; convert: (job: ConvertJob) => Promise<void> };

const SOURCE_TIMEOUT_MS = 30_000;
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const REPLACEMENT_CHAR = '\uFFFD';

export const OFFICE_FAILURE = {
  notOffice: 'Ese archivo no es un documento que se pueda convertir.',
  needsOffice: 'Este formato todavía no se puede convertir en Obrix. Ábrelo con otra app.',
  noEngine: 'El servidor no puede convertir documentos ahora. Inténtalo más tarde.',
  source: 'No se pudo traer el documento. Inténtalo de nuevo.',
  failed: 'No se pudo convertir este documento. Ábrelo con otra app.',
} as const;

export class OfficePdfError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Our own file from the disk; one of lila's comes over the network, never past the size limit. */
async function readSourceBytes(url: string): Promise<Buffer | null> {
  const own = await readOwnMedia(url);
  if (own) return own;
  const response = await fetch(toAbsoluteMediaUrl(url), { signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS) }).catch(() => null);
  if (!response?.ok || Number(response.headers.get('content-length') ?? 0) > OFFICE_CONVERT_MAX_BYTES) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  return bytes.length > OFFICE_CONVERT_MAX_BYTES ? null : bytes;
}

/** A CSV from Excel in Spanish is often Windows-1252: it is read as Latin-1 when UTF-8 does not fit. */
function csvText(bytes: Buffer): string {
  const utf8 = bytes.toString('utf8');
  return utf8.includes(REPLACEMENT_CHAR) ? bytes.toString('latin1') : utf8.replace(/^\uFEFF/, '');
}

async function sheetsOf(job: ConvertJob): Promise<SheetTable[]> {
  if (job.extension !== 'csv') return xlsxSheets(job.bytes);
  const rows = csvRows(csvText(job.bytes));
  return [{ name: job.title, rows: rows.slice(0, SHEET_LIMITS.maxRows).map((row) => row.slice(0, SHEET_LIMITS.maxColumns)), totalRows: rows.length }];
}

async function printWithChrome(job: ConvertJob): Promise<void> {
  const chrome = await findChrome();
  if (!chrome) throw new OfficePdfError(503, OFFICE_FAILURE.noEngine);
  const word = officeFamilyOf(job.extension) === 'word';
  const body = word ? await docxBodyHtml(job.bytes) : sheetsHtml(await sheetsOf(job));
  const htmlPath = path.join(job.workDir, 'document.html');
  await writeFile(htmlPath, printableHtml({ title: job.title, body, landscape: !word }));
  const pdfPath = path.join(job.workDir, 'document.pdf');
  await runToFile(chrome, chromePrintArgs({ htmlPath, pdfPath, profileDir: path.join(job.workDir, 'profile') }), pdfPath);
  await rename(pdfPath, job.output);
}

async function printWithSoffice(soffice: string, job: ConvertJob): Promise<void> {
  const inputPath = path.join(job.workDir, `document.${job.extension}`);
  const outDir = path.join(job.workDir, 'out');
  await writeFile(inputPath, job.bytes);
  await mkdir(outDir);
  const made = sofficeOutputOf(inputPath, outDir);
  await runToFile(soffice, sofficeArgs({ inputPath, outDir, profileDir: path.join(job.workDir, 'lo') }), made);
  await rename(made, job.output);
}

/** A plan has its own engines (José 29/12); its failure is already the message the person reads. */
async function printCad(job: ConvertJob): Promise<void> {
  try {
    await convertCad(job);
  } catch (error) {
    if (error instanceof CadPdfError) throw new OfficePdfError(422, error.message);
    throw error;
  }
}

/**
 * A CAD plan through `cadPdf.ts`; the rest with LibreOffice when the machine has it (every format, closest to the
 * original), else Chrome for docx, xlsx and csv.
 */
export async function convertDocument(job: ConvertJob): Promise<void> {
  if (isCadExtension(job.extension)) return printCad(job);
  const soffice = await findSoffice();
  if (soffice) return printWithSoffice(soffice, job);
  if (!convertsWithoutOffice(job.extension)) throw new OfficePdfError(422, OFFICE_FAILURE.needsOffice);
  return printWithChrome(job);
}

/** A plan's model for the viewer (José 29/12); its failure is already the message the person reads. */
export async function convertPlanDocument(job: ConvertJob): Promise<void> {
  try {
    await convertCadPlan(job);
  } catch (error) {
    if (error instanceof CadPdfError) throw new OfficePdfError(422, error.message);
    throw error;
  }
}

const CACHE_DIR = path.join(os.tmpdir(), 'obrix-office-pdf');
const defaultDeps: OfficePdfDeps = { cacheDir: CACHE_DIR, readSource: readSourceBytes, convert: convertDocument };
const defaultPlanDeps: OfficePdfDeps = { cacheDir: CACHE_DIR, readSource: readSourceBytes, convert: convertPlanDocument };

let queueTail: Promise<unknown> = Promise.resolve();
/** One conversion at a time, PDFs and plan models alike: Chrome, LibreOffice or ezdxf take hundreds of MB. */
function oneAtATime<T>(task: () => Promise<T>): Promise<T> {
  const run = queueTail.then(task, task);
  queueTail = run.catch(() => undefined);
  return run;
}

const inFlight = new Map<string, Promise<OfficePdfOutcome>>();
/**
 * Bumped when a converter starts drawing differently: a copy made before is never served again, it is made anew (José
 * 29/12: a plan kept as three dots). Old copies go with the week's cleanup.
 */
export const PDF_CACHE_VERSION = 'cad-5';
export const cachedPdfPath = (cacheDir: string, url: string): string =>
  path.join(cacheDir, `${createHash('sha256').update(`${PDF_CACHE_VERSION}:${url}`).digest('hex').slice(0, 40)}.pdf`);
/** Bumped when the plan model changes shape or content (its own key: a new model never makes a PDF again). */
export const PLAN_CACHE_VERSION = 'plan-3';
export const cachedPlanPath = (cacheDir: string, url: string): string =>
  path.join(cacheDir, `${createHash('sha256').update(`${PLAN_CACHE_VERSION}:${url}`).digest('hex').slice(0, 40)}.plan.json.gz`);

/** Copies not asked for in a week go: the cache lives in the system's temporary folder, not the media disk. */
async function forgetOldCopies(cacheDir: string): Promise<void> {
  const names = await readdir(cacheDir).catch(() => [] as string[]);
  const now = Date.now();
  await Promise.all(names.map(async (name) => {
    const file = path.join(cacheDir, name);
    const facts = await stat(file).catch(() => null);
    if (facts && now - facts.mtimeMs > KEEP_MS) await rm(file, { force: true });
  }));
}

async function makeCopy(source: OfficeSource, extension: string, target: string, deps: OfficePdfDeps): Promise<OfficePdfOutcome> {
  const bytes = await deps.readSource(source.url);
  if (!bytes) return { ok: false, status: 502, message: OFFICE_FAILURE.source };
  await mkdir(deps.cacheDir, { recursive: true });
  const workDir = await mkdtemp(path.join(os.tmpdir(), 'obrix-convert-'));
  const title = readableFileName(source.fileName).replace(/\.[^.]+$/, '') || 'Documento';
  try {
    await deps.convert({ bytes, extension, title, workDir, output: target });
    void forgetOldCopies(deps.cacheDir);
    return { ok: true, path: target };
  } catch (error) {
    if (error instanceof OfficePdfError) return { ok: false, status: error.status, message: error.message };
    console.warn('[office-pdf] conversion failed:', extension, error instanceof Error ? error.message : 'unknown');
    return { ok: false, status: 422, message: OFFICE_FAILURE.failed };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

/** The kept copy at `target`, the conversion already running, or a new one in the queue. */
async function copyOf(source: OfficeSource, extension: string, target: string, deps: OfficePdfDeps): Promise<OfficePdfOutcome> {
  const tooBig = officeSizeProblem(source.sizeBytes);
  if (tooBig) return { ok: false, status: 413, message: tooBig };
  if (await stat(target).then((facts) => facts.size > 0, () => false)) return { ok: true, path: target };
  const running = inFlight.get(target);
  if (running) return running;
  const job = oneAtATime(() => makeCopy(source, extension, target, deps)).finally(() => inFlight.delete(target));
  inFlight.set(target, job);
  return job;
}

/** The PDF of a chat's document. */
export async function officePdfOf(source: OfficeSource, deps: OfficePdfDeps = defaultDeps): Promise<OfficePdfOutcome> {
  const extension = officeExtensionOf(source);
  if (!extension) return { ok: false, status: 415, message: OFFICE_FAILURE.notOffice };
  return copyOf(source, extension, cachedPdfPath(deps.cacheDir, source.url), deps);
}

/** The plan model of a DWG or DXF (José 29/12), with the same limits, queue and week-long copy as its PDF. */
export async function cadPlanOf(source: OfficeSource, deps: OfficePdfDeps = defaultPlanDeps): Promise<OfficePdfOutcome> {
  const extension = officeExtensionOf(source);
  if (!extension || !isCadExtension(extension)) return { ok: false, status: 415, message: CAD_PLAN_TEXT.notCad };
  return copyOf(source, extension, cachedPlanPath(deps.cacheDir, source.url), deps);
}

/** Whether the copy is already made, without starting anything (a cache hit costs no conversion slot). */
export const hasCachedPdf = (url: string, deps: Pick<OfficePdfDeps, 'cacheDir'> = defaultDeps): Promise<boolean> =>
  stat(cachedPdfPath(deps.cacheDir, url)).then((facts) => facts.size > 0, () => false);

/** Whether the plan model is already made (a cache hit costs no conversion slot). */
export const hasCachedPlan = (url: string, deps: Pick<OfficePdfDeps, 'cacheDir'> = defaultPlanDeps): Promise<boolean> =>
  stat(cachedPlanPath(deps.cacheDir, url)).then((facts) => facts.size > 0, () => false);

let palette: ThumbPalette | null = null;
const thumbDeps = (): CadThumbDeps => ({ cacheDir: CACHE_DIR, readSource: readSourceBytes, plan: (source) => cadPlanOf(source), palette: (palette ??= tokenPalette()) });

/** The picture and AutoCAD of a DWG's or DXF's card (José 29/12): made from its plan model, kept a week. */
export async function planThumbOf(source: OfficeSource): Promise<OfficePdfOutcome> {
  const extension = officeExtensionOf(source);
  if (!extension || !isCadExtension(extension)) return { ok: false, status: 415, message: CAD_PLAN_TEXT.notCad };
  return cadThumbOf(source, thumbDeps());
}

/** Whether the card's picture is already made. */
export const hasPlanThumb = (url: string): Promise<boolean> => hasCachedThumb(url, CACHE_DIR);
