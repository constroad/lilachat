import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { PdfViewer } from './PdfViewer';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const pdfResponse = () => new Response(new Blob(['%PDF-1.4'], { type: 'application/pdf' }), { status: 200 });

/** José 25/12: a Word or Excel opens inside Obrix, as the PDF the server makes of it. */
describe('PdfViewer · office documents', () => {
  it('asks for the converted PDF and says it is being prepared', async () => {
    // Arrange
    const fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
    vi.stubGlobal('fetch', fetchMock);
    // Act
    render(<PdfViewer jwt="t" chatId="c1" seq={4} office fileName="Informe.docx" downloadUrl="https://x/informe.docx" onClose={vi.fn()} />);
    // Assert
    expect(screen.getByTestId('visor-archivo-subtitulo')).toHaveTextContent('Preparando el documento…');
    expect(fetchMock).toHaveBeenCalledWith('/api/chats/c1/files/4/pdf', { headers: { Authorization: 'Bearer t' } });
  });

  it('waits while the server answers 202 and shows the PDF when it is ready', async () => {
    // Arrange
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:pdf'), revokeObjectURL: vi.fn() }));
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('{}', { status: 202, headers: { 'Retry-After': '0.01' } }))
      .mockResolvedValueOnce(pdfResponse());
    vi.stubGlobal('fetch', fetchMock);
    // Act
    render(<PdfViewer jwt="t" chatId="c1" seq={4} office fileName="Informe.docx" downloadUrl="https://x/informe.docx" onClose={vi.fn()} />);
    // Assert
    await waitFor(() => expect(screen.getByTestId('pdf-visor')).toHaveAttribute('data-src', 'blob:pdf'), { timeout: 3000 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('a document that could not be converted points to downloading it', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 422 })));
    // Act
    render(<PdfViewer jwt="t" chatId="c1" seq={4} office fileName="Informe.docx" downloadUrl="https://x/informe.docx" onClose={vi.fn()} />);
    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo preparar este documento para verlo aquí. Descárgalo para abrirlo.');
  });

  it('once converted, «Descargar» saves the PDF with the plan’s name and the original stays apart (José 29/12)', async () => {
    // Arrange
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:pdf'), revokeObjectURL: vi.fn() }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(pdfResponse()));
    // Act
    render(<PdfViewer jwt="t" chatId="c1" seq={4} office plan fileName="Planta típica.dwg" downloadUrl="https://x/media/plano" onClose={vi.fn()} />);
    // Assert
    await waitFor(() => expect(screen.getByTestId('pdf-descargar')).toHaveAttribute('href', 'blob:pdf'));
    expect(screen.getByTestId('pdf-descargar')).toHaveAttribute('download', 'Planta típica.pdf');
    expect(screen.getByTestId('pdf-descargar')).toHaveAttribute('aria-label', 'Descargar PDF');
    const original = screen.getByTestId('pdf-descargar-original');
    expect(original).toHaveAttribute('href', 'https://x/media/plano');
    expect(original).toHaveAttribute('download', 'Planta típica.dwg');
    expect(original).toHaveAttribute('aria-label', 'Descargar original (.dwg)');
  });

  it('a plan that could not be converted downloads only the original, and says so', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 422 })));
    // Act
    render(<PdfViewer jwt="t" chatId="c1" seq={4} office plan fileName="Planta típica.dwg" downloadUrl="https://x/media/plano" onClose={vi.fn()} />);
    // Assert
    await screen.findByRole('alert');
    expect(screen.getByTestId('pdf-descargar')).toHaveAttribute('href', 'https://x/media/plano');
    expect(screen.getByTestId('pdf-descargar')).toHaveAttribute('aria-label', 'Descargar original (.dwg)');
    expect(screen.queryByTestId('pdf-descargar-original')).not.toBeInTheDocument();
  });

  it('a chat’s own PDF downloads as itself, with no original', async () => {
    // Arrange
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:pdf'), revokeObjectURL: vi.fn() }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(pdfResponse()));
    // Act
    render(<PdfViewer jwt="t" chatId="c1" seq={4} fileName="Cotización.pdf" downloadUrl="https://x/media/cot" onClose={vi.fn()} />);
    // Assert
    await waitFor(() => expect(screen.getByTestId('pdf-visor')).toBeInTheDocument());
    expect(screen.getByTestId('pdf-descargar')).toHaveAttribute('href', 'https://x/media/cot');
    expect(screen.getByTestId('pdf-descargar')).toHaveAttribute('aria-label', 'Descargar');
    expect(screen.queryByTestId('pdf-descargar-original')).not.toBeInTheDocument();
  });
});
