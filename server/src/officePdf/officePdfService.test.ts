import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { CAD_PLAN_TEXT, OFFICE_CONVERT_MAX_BYTES, OFFICE_PDF_TEXT } from '@lilachat/shared';
import { createHash } from 'node:crypto';
import { cachedPdfPath, cachedPlanPath, cadPlanOf, convertDocument, convertPlanDocument, hasCachedPlan, PDF_CACHE_VERSION, PLAN_CACHE_VERSION, OFFICE_FAILURE, OfficePdfError, officePdfOf, type ConvertJob, type OfficePdfDeps } from './officePdfService.js';
import { findChrome, findSoffice } from './pdfEngines.js';

let cacheDir: string;
const docx = { url: '/media/chat/a/informe.docx', fileName: 'Informe.docx', mime: 'application/octet-stream', sizeBytes: 2048 };
const fakePdf = async (job: ConvertJob) => writeFile(job.output, '%PDF-1.4 fake');
const depsWith = (overrides: Partial<OfficePdfDeps> = {}): OfficePdfDeps => ({ cacheDir, readSource: async () => Buffer.from('docx bytes'), convert: vi.fn(fakePdf), ...overrides });

beforeEach(async () => {
  cacheDir = await mkdtemp(path.join(os.tmpdir(), 'office-pdf-test-'));
});
afterEach(async () => rm(cacheDir, { recursive: true, force: true }));

describe('officePdfOf', () => {
  it('converts a Word document once and hands the kept copy after that', async () => {
    // Arrange
    const deps = depsWith();
    // Act
    const first = await officePdfOf(docx, deps);
    const second = await officePdfOf(docx, deps);
    // Assert
    expect(first.ok && second.ok && first.path === second.path).toBe(true);
    expect(deps.convert).toHaveBeenCalledTimes(1);
    expect(vi.mocked(deps.convert).mock.calls[0]?.[0]).toEqual(expect.objectContaining({ extension: 'docx', title: 'Informe' }));
  });

  it('a copy made by an older engine is not served again (José 29/12: a plan kept as three dots)', async () => {
    // Arrange: where the copies lived before the cache had a version.
    const unversioned = path.join(cacheDir, `${createHash('sha256').update(docx.url).digest('hex').slice(0, 40)}.pdf`);
    await writeFile(unversioned, '%PDF-1.4 dotted plan');
    const deps = depsWith();
    // Act
    const outcome = await officePdfOf(docx, deps);
    // Assert
    expect(cachedPdfPath(cacheDir, docx.url)).not.toBe(unversioned);
    expect(PDF_CACHE_VERSION).toBe('cad-4');
    expect(outcome.ok && (await readFile(outcome.path, 'utf8'))).toBe('%PDF-1.4 fake');
    expect(deps.convert).toHaveBeenCalledTimes(1);
  });

  it('two people opening it at once share one conversion', async () => {
    // Arrange
    const deps = depsWith();
    // Act
    const [one, two] = await Promise.all([officePdfOf(docx, deps), officePdfOf(docx, deps)]);
    // Assert
    expect(one).toEqual(two);
    expect(deps.convert).toHaveBeenCalledTimes(1);
  });

  it('refuses what is not an office document and what is too heavy, before reading anything', async () => {
    // Arrange
    const deps = depsWith({ readSource: vi.fn() });
    // Act
    const photo = await officePdfOf({ url: '/media/x.jpg', fileName: 'x.jpg', mime: 'image/jpeg' }, deps);
    const heavy = await officePdfOf({ ...docx, sizeBytes: OFFICE_CONVERT_MAX_BYTES + 1 }, deps);
    // Assert
    expect(photo).toEqual({ ok: false, status: 415, message: OFFICE_FAILURE.notOffice });
    expect(heavy).toEqual(expect.objectContaining({ ok: false, status: 413 }));
    expect(deps.readSource).not.toHaveBeenCalled();
  });

  it('says so when the document cannot be brought', async () => {
    // Act
    const outcome = await officePdfOf(docx, depsWith({ readSource: async () => null }));
    // Assert
    expect(outcome).toEqual({ ok: false, status: 502, message: OFFICE_FAILURE.source });
  });

  it('a damaged document is a clear refusal, and the next ask tries again', async () => {
    // Arrange
    const convert = vi.fn<(job: ConvertJob) => Promise<void>>().mockRejectedValueOnce(new Error('bad zip')).mockImplementation(fakePdf);
    const deps = depsWith({ convert });
    // Act
    const failed = await officePdfOf(docx, deps);
    const retried = await officePdfOf(docx, deps);
    // Assert
    expect(failed).toEqual({ ok: false, status: 422, message: OFFICE_FAILURE.failed });
    expect(retried.ok).toBe(true);
  });

  it('passes on the engine\'s own answer', async () => {
    // Act
    const outcome = await officePdfOf({ ...docx, url: '/media/old.doc', fileName: 'viejo.doc' }, depsWith({ convert: async () => { throw new OfficePdfError(422, OFFICE_FAILURE.needsOffice); } }));
    // Assert
    expect(outcome).toEqual({ ok: false, status: 422, message: OFFICE_FAILURE.needsOffice });
  });
});

describe('convertDocument with a CAD plan (José 29/12)', () => {
  it('a plan that cannot be drawn is a 422 with the plan\'s own message, never LibreOffice\'s', async () => {
    // Arrange
    const workDir = await mkdtemp(path.join(os.tmpdir(), 'cad-work-'));
    const plan: ConvertJob = { bytes: Buffer.from('not a dwg'), extension: 'dwg', title: 'Planta', workDir, output: path.join(cacheDir, 'plan.pdf') };
    // Act
    const refused = await convertDocument(plan).catch((error: unknown) => error);
    // Assert
    expect(refused).toBeInstanceOf(OfficePdfError);
    expect(refused).toEqual(expect.objectContaining({ status: 422, message: OFFICE_PDF_TEXT.cadUnconvertible }));
    await rm(workDir, { recursive: true, force: true });
  }, 60_000);
});

/** The real engines of this machine; skipped where there is no Chrome (the CI runner). */
const chrome = await findChrome();
const soffice = await findSoffice();
describe.skipIf(!chrome || soffice)('convertDocument with the machine\'s Chrome', () => {
  const job = async (extension: string, bytes: Buffer): Promise<ConvertJob> => ({ bytes, extension, title: 'Prueba', workDir: await mkdtemp(path.join(os.tmpdir(), 'office-work-')), output: path.join(cacheDir, `out-${extension}.pdf`) });

  it('prints a CSV as a PDF', async () => {
    // Arrange
    const csv = await job('csv', Buffer.from('Partida,Monto\nBase granular,120.5\n'));
    // Act
    await convertDocument(csv);
    // Assert
    expect((await readFile(csv.output)).subarray(0, 5).toString()).toBe('%PDF-');
  }, 70_000);

  it('a .doc without LibreOffice is refused, not guessed', async () => {
    // Act / Assert
    await expect(convertDocument(await job('doc', Buffer.from('x')))).rejects.toThrow(OFFICE_FAILURE.needsOffice);
  });

  it('a damaged xlsx fails', async () => {
    // Act / Assert
    await expect(convertDocument(await job('xlsx', Buffer.from('x')))).rejects.toThrow();
  });

  it('prints a Word document', async () => {
    // Arrange
    const zip = new JSZip();
    zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    zip.file('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    zip.file('word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hola</w:t></w:r></w:p></w:body></w:document>');
    const word = await job('docx', await zip.generateAsync({ type: 'nodebuffer' }));
    // Act
    await convertDocument(word);
    // Assert
    expect((await readFile(word.output)).subarray(0, 5).toString()).toBe('%PDF-');
  }, 70_000);
});

describe('cadPlanOf (José 29/12)', () => {
  const plan = { url: '/media/chat/a/planta.dwg', fileName: 'Planta típica.dwg', mime: 'application/octet-stream', sizeBytes: 20154 };
  const fakeModel = async (job: ConvertJob) => writeFile(job.output, 'model');

  it('makes the model once and keeps it apart from the PDF of the same file', async () => {
    // Arrange
    const deps = depsWith({ convert: vi.fn(fakeModel) });
    // Act
    const first = await cadPlanOf(plan, deps);
    const second = await cadPlanOf(plan, deps);
    // Assert
    expect(first.ok && second.ok && first.path === second.path).toBe(true);
    expect(first.ok && first.path).toBe(cachedPlanPath(cacheDir, plan.url));
    expect(cachedPlanPath(cacheDir, plan.url)).not.toBe(cachedPdfPath(cacheDir, plan.url));
    expect(PLAN_CACHE_VERSION).toBe('plan-2');
    expect(deps.convert).toHaveBeenCalledTimes(1);
    expect(await hasCachedPlan(plan.url, deps)).toBe(true);
  });

  it('only a DWG or DXF, never past the size limit, before reading anything', async () => {
    // Arrange
    const deps = depsWith({ readSource: vi.fn() });
    // Act
    const word = await cadPlanOf(docx, deps);
    const heavy = await cadPlanOf({ ...plan, sizeBytes: OFFICE_CONVERT_MAX_BYTES + 1 }, deps);
    // Assert
    expect(word).toEqual({ ok: false, status: 415, message: CAD_PLAN_TEXT.notCad });
    expect(heavy.ok ? 0 : heavy.status).toBe(413);
    expect(deps.readSource).not.toHaveBeenCalled();
  });

  it('a plan that cannot be read is the message the person reads, and no copy is kept', async () => {
    // Arrange
    const deps = depsWith({ readSource: async () => Buffer.from('not a plan') });
    // Act
    const outcome = await cadPlanOf(plan, { ...deps, convert: convertPlanDocument });
    // Assert
    expect(outcome).toEqual({ ok: false, status: 422, message: CAD_PLAN_TEXT.unopenable });
    expect(await hasCachedPlan(plan.url, deps)).toBe(false);
  }, 60_000);
});
