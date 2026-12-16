import { describe, expect, it, vi } from 'vitest';
import { formShotFiles, galleryIndexOf, galleryOf, mimeOf, openingOf, pdfReadinessOf, retryAfterMsOf, untilPdfReady, viewableLinkOf, viewerWhenOf } from './fileViewer.js';

/** José 30/10: Portal's files open in Lilachat's viewer, not in Portal. */
describe('fileViewer', () => {
  it('uses the mime when it says something; otherwise the extension of the link, without its query', () => {
    // Act / Assert
    expect(mimeOf({ url: 'https://lila.constroad.com/files/a', name: 'a', mime: 'image/png' })).toBe('image/png');
    expect(mimeOf({ url: 'https://lila.constroad.com/files/voucher.JPG?v=2', name: 'Comprobante', mime: 'application/octet-stream' })).toBe('image/jpeg');
    expect(mimeOf({ url: 'https://lila.constroad.com/files/guia.pdf', name: 'Guía' })).toBe('application/pdf');
    expect(mimeOf({ url: 'https://lila.constroad.com/files/obra.mp4', name: 'Video' })).toBe('video/mp4');
    expect(mimeOf({ url: 'https://lila.constroad.com/files/planilla', name: 'Planilla' })).toBe('application/octet-stream');
  });

  it('photos and videos open in the gallery, PDFs in the PDF viewer, the rest with another app', () => {
    // Act / Assert
    expect(openingOf('image/heic')).toBe('gallery');
    expect(openingOf('video/quicktime')).toBe('gallery');
    expect(openingOf('application/pdf')).toBe('pdf');
    expect(openingOf('application/vnd.ms-excel')).toBe('other');
  });

  it('the gallery is the photos and videos among the files, in their order', () => {
    // Arrange
    const files = [
      { url: 'https://x/1.jpg', name: '1' },
      { url: 'https://x/plano.pdf', name: 'Plano' },
      { url: 'https://x/2.mp4', name: '2' },
    ];
    // Act / Assert
    expect(galleryOf(files).map((file) => file.name)).toEqual(['1', '2']);
  });
});

/** The viewer's line under the photo: a dispatch's ISO departure reads as a day and an hour, a label stays as it came. */
describe('viewerWhenOf', () => {
  it('formats an ISO moment and keeps a ready label', () => {
    // Act / Assert
    expect(viewerWhenOf('2026-09-10T06:57:00.000Z')).toBe('10 set, 1:57 a. m.');
    expect(viewerWhenOf('CON-IAA · 2.4 MB · 14 set')).toBe('CON-IAA · 2.4 MB · 14 set');
  });
  it('nothing or an impossible date gives an empty line', () => {
    expect(viewerWhenOf(undefined)).toBe('');
    expect(viewerWhenOf('2026-99-99T00:00:00Z')).toBe('');
  });
});

describe('a Portal PDF that may still be generating (quote-pdf, Portal f09e3dc1)', () => {
  it('reads each answer: ready, generating, expired, missing or failed', () => {
    expect([200, 206].map(pdfReadinessOf)).toEqual(['ready', 'ready']);
    expect(pdfReadinessOf(202)).toBe('generating');
    expect(pdfReadinessOf(401)).toBe('expired');
    expect([404, 409].map(pdfReadinessOf)).toEqual(['missing', 'missing']);
    expect([500, 502, 0].map(pdfReadinessOf)).toEqual(['failed', 'failed', 'failed']);
  });

  it('waits what Portal says, 5 s without a header, 10 s at most', () => {
    expect(retryAfterMsOf('5')).toBe(5000);
    expect(retryAfterMsOf(null)).toBe(5000);
    expect(retryAfterMsOf('x')).toBe(5000);
    expect(retryAfterMsOf('120')).toBe(10_000);
  });

  it('asks again while it generates, waiting between tries, until it is ready', async () => {
    // Arrange
    const answers = [{ status: 202, retryAfter: '3' }, { status: 202, retryAfter: '3' }, { status: 206 }];
    const ask = vi.fn(async () => answers.shift()!);
    const wait = vi.fn(async () => undefined);
    // Act
    const verdict = await untilPdfReady(ask, wait);
    // Assert
    expect(verdict).toBe('ready');
    expect(ask).toHaveBeenCalledTimes(3);
    expect(wait.mock.calls).toEqual([[3000], [3000]]);
  });

  it('after its tries it is still «generating», and it stops at once on an expired or missing PDF', async () => {
    // Arrange
    const wait = vi.fn(async () => undefined);
    // Act
    const forever = await untilPdfReady(async () => ({ status: 202 }), wait, 3);
    const expired = await untilPdfReady(async () => ({ status: 401 }), wait);
    // Assert
    expect(forever).toBe('generating');
    expect(wait).toHaveBeenCalledTimes(2);
    expect(expired).toBe('expired');
  });
});

/** José 09/11: the map's viewer stayed on «1 de 8» when several photos shared one address. */
describe('galleryIndexOf, where the viewer opens', () => {
  const same = 'https://lila.constroad.com/files/a.jpg';
  const files = [{ url: same, name: 'a', mime: 'image/jpeg' }, { url: same, name: 'b', mime: 'image/jpeg' }, { url: 'https://lila.constroad.com/files/c.jpg', name: 'c', mime: 'image/jpeg' }];
  it('finds the tapped file itself, even when another shares its address', () => {
    expect(galleryIndexOf(files, files[1]!)).toBe(1);
  });
  it('falls back to the address, then to the first', () => {
    expect(galleryIndexOf(files, { url: 'https://lila.constroad.com/files/c.jpg', name: 'x' })).toBe(2);
    expect(galleryIndexOf(files, { url: 'https://nowhere/z.jpg', name: 'z' })).toBe(0);
  });
});

/** Wilson via José 09/11: the photos of a form open big, not only as a small thumbnail. */
describe('formShotFiles, the photos of a form for the viewer', () => {
  it('names each photo by its place in the list, as JPEG', () => {
    expect(formShotFiles(['blob:a', 'blob:b'], 'Fotos de la wincha')).toEqual([
      { url: 'blob:a', name: 'Fotos de la wincha · 1 de 2', mime: 'image/jpeg' },
      { url: 'blob:b', name: 'Fotos de la wincha · 2 de 2', mime: 'image/jpeg' },
    ]);
  });
  it('gives nothing for no photos', () => {
    expect(formShotFiles([], 'Fotos')).toEqual([]);
  });
});

/** José 13/11: «Ver PDF» of a quote card opened the browser; a card's file link opens in Lilachat's viewer. */
describe('viewableLinkOf', () => {
  it('a link to a PDF opens in the viewer, by its address or by the mime the app sends', () => {
    // Arrange
    const byAddress = { label: 'Ver PDF', url: 'https://lila.constroad.com/files/COT-SER-318.pdf' };
    const byMime = { label: 'Abrir PDF', url: 'https://portal.constroad.com/api/public/quote-pdf/318?token=t', mime: 'application/pdf' };
    // Act / Assert
    expect(viewableLinkOf(byAddress)).toEqual({ url: byAddress.url, name: 'Ver PDF' });
    expect(viewableLinkOf(byMime)).toEqual({ url: byMime.url, name: 'Abrir PDF', mime: 'application/pdf' });
  });
  it('a page is no file: it keeps opening outside, and no link is nothing', () => {
    expect(viewableLinkOf({ label: 'Abrir cubicaje', url: 'https://inframaq.constroad.com/cubicaje?t=abc' })).toBeNull();
    expect(viewableLinkOf(undefined)).toBeNull();
  });
});

/** José 15/12: a quote's «Ver PDF» took two taps; Portal's PDF routes carry no «.pdf» and fell to the browser, which got the 202. */
describe('Portal PDF routes without an extension', () => {
  const QUOTE_ID = '6754a1b2c3d4e5f6a7b8c9d0';
  const TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzY29wZSI6InNlcnZpY2UtcXVvdGUtcGRmIiwiY29tcGFueUlkIjoiNjVmMDAwMDAwMDAwMDAwMDAwMDAwMGExIiwicXVvdGVJZCI6IjY3NTRhMWIyYzNkNGU1ZjZhN2I4YzlkMCIsImV4cCI6MTc5NjAwMDAwMH0.Qm9ndXNTaWduYXR1cmVfLUFCQ2RlZjEyMw';
  const QUOTE_URL = `https://portal.constroad.com/api/public/quote-pdf/${QUOTE_ID}?token=${encodeURIComponent(TOKEN)}`;

  it('a quote\'s link is a PDF by its route, without a mime from the card', () => {
    // Act / Assert
    expect(mimeOf({ url: QUOTE_URL, name: 'Ver PDF' })).toBe('application/pdf');
    expect(viewableLinkOf({ label: 'Ver PDF', url: QUOTE_URL })).toEqual({ url: QUOTE_URL, name: 'Ver PDF' });
    expect(mimeOf({ url: QUOTE_URL, name: 'x', mime: 'application/octet-stream' })).toBe('application/pdf');
  });

  it('a route that ends in /pdf is a PDF: Portal\'s reports and valorizations', () => {
    // Arrange
    const report = `https://portal.constroad.com/api/public/client-report/${TOKEN}/${QUOTE_ID}/pdf`;
    const valorization = `https://portal.constroad.com/api/public/client-portal/services/${QUOTE_ID}/valorizations/6754a1b2c3d4e5f6a7b8c9d1/pdf?token=${TOKEN}`;
    // Act / Assert
    expect(viewableLinkOf({ label: 'Informe', url: report })).toEqual({ url: report, name: 'Informe' });
    expect(mimeOf({ url: valorization, name: 'Valorización' })).toBe('application/pdf');
  });

  it('an extension that says something else wins, and a bare /pdf on a host is no file', () => {
    expect(mimeOf({ url: 'https://lila.constroad.com/files/pdf/obra.jpg', name: 'Foto' })).toBe('image/jpeg');
    expect(viewableLinkOf({ label: 'Herramienta', url: 'https://tools.example.com/pdf' })).toBeNull();
    expect(viewableLinkOf({ label: 'Cotizar', url: 'https://portal.constroad.com/quote-pdf-tools' })).toBeNull();
  });

  it('«PDF» in the label alone does not make a page a file: it keeps opening outside', () => {
    expect(viewableLinkOf({ label: 'Ver PDF', url: 'https://portal.constroad.com/cotizaciones/318/imprimir.html' })).toBeNull();
    expect(viewableLinkOf({ label: 'Ver PDF', url: 'https://inframaq.constroad.com/cubicaje?t=abc' })).toBeNull();
  });
});
