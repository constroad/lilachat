import { describe, expect, it } from 'vitest';
import { chatOfficeDocs, chatPdfs, isPdf, pdfCacheName, pdfDownloadCodeOf, pdfFailureFrom, pdfFailureText, PDF_FAILURE_TEXT, pdfViewerFiles, whatsappGroupPdf } from './pdfSource';

const pdf = (seq: number, extra: object = {}) => ({ seq, at: `2026-10-22T1${seq}:00:00Z`, media: { url: `https://x/${seq}.pdf`, mime: 'application/pdf', fileName: `Plano ${seq}.pdf` }, ...extra });

describe('pdfSource', () => {
  it('lists the chat\'s PDFs newest first, without photos, deleted or pending ones', () => {
    // Arrange
    const messages = [pdf(1), { seq: 2, at: 'x', media: { url: 'https://x/2.jpg', mime: 'image/jpeg' } }, pdf(3, { deletedAt: '2026-10-22' }), pdf(4), pdf(-1), { seq: 5, at: 'x', media: { mime: 'application/pdf' } }];
    // Act
    const pdfs = chatPdfs(messages);
    // Assert
    expect(pdfs.map((one) => one.seq)).toEqual([4, 1]);
    expect(pdfs[0]).toEqual({ seq: 4, url: 'https://x/4.pdf', name: 'Plano 4.pdf', at: '2026-10-22T14:00:00Z', mime: 'application/pdf' });
  });

  it('a PDF without a name still has one', () => {
    // Act
    const [only] = chatPdfs([{ seq: 7, at: 'x', media: { url: 'https://x/7', mime: 'application/pdf', fileName: '  ' } }]);
    // Assert
    expect(only?.name).toBe('Documento PDF');
  });

  it('only the PDF mime opens in the viewer', () => {
    // Act / Assert
    expect(isPdf('application/pdf')).toBe(true);
    expect(isPdf('application/msword')).toBe(false);
    expect(isPdf(undefined)).toBe(false);
  });

  it('names the working copy by file, not by message: a seq repeats in every chat', () => {
    // Act
    const first = pdfCacheName('https://lila.constroad.com/files/a.pdf');
    // Assert
    expect(first).toMatch(/^pdf-view-[a-z0-9-]+\.pdf$/);
    expect(pdfCacheName('https://lila.constroad.com/files/a.pdf')).toBe(first);
    expect(pdfCacheName('https://lila.constroad.com/files/b.pdf')).not.toBe(first);
  });

  it('reads the renderer\'s codes and anything else as damaged', () => {
    // Act / Assert
    expect(pdfFailureFrom({ code: 'ERR_PDF_PROTECTED' })).toBe('protected');
    expect(pdfFailureFrom({ code: 'ERR_PDF_DOWNLOAD' })).toBe('download');
    expect(pdfFailureFrom(new Error('boom'))).toBe('damaged');
    expect(pdfFailureFrom(null)).toBe('damaged');
    expect(PDF_FAILURE_TEXT.protected).toContain('contraseña');
  });

  it('a Portal PDF that did not come says why (quote-pdf: 202 for too long, 401, 404/409); a 5xx is the download\'s', () => {
    // Act / Assert
    expect(pdfFailureFrom({ code: 'ERR_PDF_GENERATING' })).toBe('generating');
    expect(pdfFailureFrom({ code: 'ERR_PDF_EXPIRED' })).toBe('expired');
    expect(pdfFailureFrom({ code: 'ERR_PDF_MISSING' })).toBe('missing');
    expect(PDF_FAILURE_TEXT.generating).toContain('preparando');
    expect(pdfDownloadCodeOf('failed')).toBe('ERR_PDF_DOWNLOAD');
    expect(pdfDownloadCodeOf('missing')).toBe('ERR_PDF_MISSING');
    expect(pdfDownloadCodeOf('ready')).toBeNull();
  });

  it('a chat\'s Word and Excel open in the viewer as the server\'s PDF, with the session and the original kept', () => {
    // Arrange
    const messages = [
      { seq: 3, at: 'a', media: { url: 'https://x/m/informe.docx', mime: 'application/octet-stream', fileName: 'Informe%20final.docx' } },
      { seq: 4, at: 'b', media: { url: 'https://x/m/plano.pdf', mime: 'application/pdf', fileName: 'plano.pdf' } },
      { seq: 5, at: 'c', media: { url: 'https://x/m/metrado.xlsx', fileName: 'Metrado.xlsx' } },
      { seq: 6, at: 'd', deletedAt: 'x', media: { url: 'https://x/m/b.docx', fileName: 'b.docx' } },
      { seq: 7, at: 'e', media: { url: 'file:///data/secreto.docx', fileName: 'secreto.docx' } },
    ];
    // Act
    const docs = chatOfficeDocs(messages, { chatId: 'c1', jwt: 'jwt-1', baseUrl: 'https://obrix.test' });
    // Assert
    expect(docs.map((one) => one.seq)).toEqual([5, 3]);
    expect(docs[1]).toEqual({
      seq: 3, at: 'a', mime: 'application/pdf', kind: 'office',
      name: 'Informe final.docx',
      url: 'https://obrix.test/api/chats/c1/files/3/pdf',
      headers: { Authorization: 'Bearer jwt-1' },
      original: { url: 'https://x/m/informe.docx', mime: 'application/octet-stream', name: 'Informe final.docx' },
    });
  });

  it('an office document that could not be shown says to open it with another app', () => {
    // Act / Assert
    expect(pdfFailureText('damaged', 'office')).toMatch(/Ábrelo con otra app/);
    expect(pdfFailureText('download', 'office')).toMatch(/Ábrelo con otra app/);
    expect(pdfFailureText('generating', 'office')).toMatch(/sigue preparándose/);
    expect(pdfFailureText('protected', undefined)).toBe(PDF_FAILURE_TEXT.protected);
  });

  it('a CAD plan of the chat opens as its PDF too, marked as a plan (José 29/12)', () => {
    // Act
    const [plan] = chatOfficeDocs([{ seq: 8, at: 'f', media: { url: 'https://x/m/planta.dwg', mime: 'application/octet-stream', fileName: 'Planta.dwg' } }], { chatId: 'c1', jwt: 'j', baseUrl: 'https://obrix.test' });
    // Assert
    expect(plan).toEqual(expect.objectContaining({ kind: 'office', plan: true, url: 'https://obrix.test/api/chats/c1/files/8/pdf', name: 'Planta.dwg' }));
  });

  it('a plan that could not be drawn says to download it', () => {
    // Act / Assert
    expect(pdfFailureText('damaged', 'office', true)).toBe('No se pudo convertir este plano. Descárgalo para verlo.');
    expect(pdfFailureText('generating', 'office', true)).toMatch(/sigue preparándose/);
  });

  it('a plan or a Word the client\'s WhatsApp group sent opens as the tab\'s PDF, with the session and the original', () => {
    // Arrange
    const target = { jwt: 'jwt-2', spaceId: 's1', clientId: 'cli-copsac' };
    const message = { id: '65b2', at: '2026-12-29T15:00:00.000Z', kind: 'file', media: { url: 'https://obrix.test/media/wa/planta.dxf', mime: 'application/octet-stream', fileName: 'Planta.dxf' } };
    // Act
    const shown = whatsappGroupPdf(message, target, 'https://obrix.test');
    // Assert
    expect(shown).toEqual({
      seq: 1, at: '2026-12-29T15:00:00.000Z', mime: 'application/pdf', kind: 'office', plan: true,
      name: 'Planta.dxf',
      url: 'https://obrix.test/api/workspaces/s1/clients/cli-copsac/whatsapp/files/65b2/pdf',
      headers: { Authorization: 'Bearer jwt-2' },
      original: { url: 'https://obrix.test/media/wa/planta.dxf', mime: 'application/octet-stream', name: 'Planta.dxf' },
    });
  });

  it('a group\'s photo, PDF or file without address is not converted', () => {
    // Arrange
    const target = { jwt: 'j', spaceId: 's1', clientId: 'c' };
    // Act / Assert
    expect(whatsappGroupPdf({ id: 'a', at: 'x', kind: 'image', media: { url: 'https://x/f.jpg', mime: 'image/jpeg' } }, target, 'https://o')).toBeNull();
    expect(whatsappGroupPdf({ id: 'b', at: 'x', kind: 'file', media: { url: 'https://x/p.pdf', mime: 'application/pdf', fileName: 'p.pdf' } }, target, 'https://o')).toBeNull();
    expect(whatsappGroupPdf({ id: 'c', at: 'x', kind: 'file', media: { fileName: 'sin.dwg' } }, target, 'https://o')).toBeNull();
  });
});

/** José 29/12: «No puedo descargar como PDF luego de convertir a PDF». */
describe('pdfViewerFiles', () => {
  const plan = { seq: 9, at: '2026-12-29T10:00:00Z', media: { url: 'https://obrix/media/plano', mime: 'application/octet-stream', fileName: 'Planta típica.dwg' } };
  const office = chatOfficeDocs([plan], { chatId: 'c1', jwt: 'j', baseUrl: 'https://obrix' })[0]!;

  it('a converted plan hands the local PDF, named after the plan, once it is open', () => {
    // Act
    const files = pdfViewerFiles(office, { status: 'ready', uri: 'file:///cache/pdf-view-1.pdf' });
    // Assert
    expect(files.pdf).toEqual({ url: 'file:///cache/pdf-view-1.pdf', name: 'Planta típica.pdf', mime: 'application/pdf' });
    expect(files.original).toEqual({ url: 'https://obrix/media/plano', name: 'Planta típica.dwg', mime: 'application/octet-stream' });
    expect(files.notice).toBeNull();
  });

  it('never hands the server address with its session as the PDF to keep', () => {
    // Act
    const files = pdfViewerFiles(office, { status: 'loading' });
    // Assert
    expect(files.pdf).toBeNull();
    expect(files.notice).toMatch(/todavía se está preparando/);
  });

  it('a plan that could not be converted offers only the original, said so', () => {
    // Act
    const files = pdfViewerFiles(office, { status: 'failed' });
    // Assert
    expect(files.pdf).toBeNull();
    expect(files.original?.name).toBe('Planta típica.dwg');
    expect(files.notice).toBe('No se pudo convertir a PDF. Puedes usar el original.');
  });

  it('a PDF of the chat is itself, at any moment, with no original', () => {
    // Arrange
    const [own] = chatPdfs([pdf(4)]);
    // Act
    const files = pdfViewerFiles(own!, { status: 'loading' });
    // Assert
    expect(files).toEqual({ pdf: { url: 'https://x/4.pdf', name: 'Plano 4.pdf', mime: 'application/pdf' }, original: null, notice: null });
  });
});
