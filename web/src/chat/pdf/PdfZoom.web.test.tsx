import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { PdfJsDocument } from './pdfJs';

/** pdf.js itself cannot run in jsdom: the document is a stand-in whose pages never finish drawing. */
const drawnState: { value: PdfJsDocument } = { value: { status: 'loading' } };
vi.mock('./pdfJs', () => ({ usePdfJsDocument: () => drawnState.value }));

const { PdfViewer } = await import('../PdfViewer');

const fakeDocument = { getPage: () => new Promise(() => undefined) } as unknown as Extract<PdfJsDocument, { status: 'ready' }>['document'];
const pdfResponse = () => new Response(new Blob(['%PDF-1.4'], { type: 'application/pdf' }), { status: 200 });

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});

afterEach(() => {
  cleanup();
  drawnState.value = { status: 'loading' };
});

async function openPlan() {
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:plano'), revokeObjectURL: vi.fn() }));
  vi.stubGlobal('fetch', vi.fn(async () => pdfResponse()));
  render(<PdfViewer jwt="t" chatId="c1" seq={7} fileName="Plano vial.pdf" downloadUrl="https://x/plano.pdf" onClose={vi.fn()} />);
  await screen.findByTestId('pdf-visor');
}

describe('PdfViewer · zoom up to 1600 % (José 29/12: «solo zoom de 300, no logro ver bien el mapa»)', () => {
  it('draws the pages with pdf.js and goes past 300 % with «+», up to 1600 %', async () => {
    // Arrange
    drawnState.value = { status: 'ready', document: fakeDocument, pages: [{ width: 1191, height: 842 }] };
    await openPlan();
    // Act
    for (let tap = 0; tap < 6; tap += 1) fireEvent.click(screen.getByTestId('pdf-ampliar'));
    // Assert
    expect(screen.getByTestId('pdf-zoom')).toHaveTextContent('400 %');
    expect(screen.getByTestId('pdf-paginas')).toHaveAttribute('data-zoom', '4');
    for (let tap = 0; tap < 10; tap += 1) fireEvent.click(screen.getByTestId('pdf-ampliar'));
    expect(screen.getByTestId('pdf-zoom')).toHaveTextContent('1600 %');
    expect(screen.getByTestId('pdf-ampliar')).toBeDisabled();
  });

  it('«−» stops at 100 %, and a double click goes 100 → 200 → 100', async () => {
    // Arrange
    drawnState.value = { status: 'ready', document: fakeDocument, pages: [{ width: 595, height: 842 }] };
    await openPlan();
    // Act / Assert
    expect(screen.getByTestId('pdf-reducir')).toBeDisabled();
    fireEvent.doubleClick(screen.getByTestId('pdf-paginas'));
    expect(screen.getByTestId('pdf-zoom')).toHaveTextContent('200 %');
    fireEvent.doubleClick(screen.getByTestId('pdf-paginas'));
    expect(screen.getByTestId('pdf-zoom')).toHaveTextContent('100 %');
  });

  it('when pdf.js cannot open it, the browser’s own viewer shows it, without the zoom pill', async () => {
    // Arrange
    drawnState.value = { status: 'failed' };
    // Act
    await openPlan();
    // Assert
    await waitFor(() => expect(screen.getByTestId('pdf-visor-navegador')).toHaveAttribute('src', 'blob:plano'));
    expect(screen.queryByTestId('pdf-zoom')).toBeNull();
  });
});
