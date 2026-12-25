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
    await waitFor(() => expect(screen.getByTestId('pdf-visor')).toHaveAttribute('src', 'blob:pdf'), { timeout: 3000 });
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
});
