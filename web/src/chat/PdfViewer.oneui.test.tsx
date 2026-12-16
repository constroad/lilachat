import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { PdfViewer } from './PdfViewer';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** One UI (José 15/12): while the PDF is on its way the light bar says so, over a page skeleton. */
describe('PdfViewer · One UI', () => {
  it('says «Abriendo el PDF…» under the name while the download has not answered', () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    // Act
    render(<PdfViewer jwt="t" chatId="c1" seq={4} fileName="Cotización COT-0000318.pdf" downloadUrl="https://x/f.pdf" subtitle="Hoy, 7:52" onClose={vi.fn()} />);
    // Assert
    expect(screen.getByTestId('visor-archivo-nombre')).toHaveTextContent('Cotización COT-0000318.pdf');
    expect(screen.getByTestId('visor-archivo-subtitulo')).toHaveTextContent('Abriendo el PDF…');
    expect(screen.getByTestId('pdf-cargando')).toBeInTheDocument();
  });
});
