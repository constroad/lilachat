import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { OfficePdfChipWeb, OfficePdfProviderWeb } from './OfficePdfChipWeb';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const draw = (onNotice = vi.fn(), enabled = true, viewOnly = false, onView = vi.fn()) =>
  render(
    <OfficePdfProviderWeb enabled={enabled} viewOnly={viewOnly} chatId="c1" jwt="t" onNotice={onNotice}>
      <OfficePdfChipWeb seq={4} onView={onView} />
    </OfficePdfProviderWeb>
  );

/** José 25/12: a chat's Word or Excel offers «Convertir a PDF» right there; the PDF comes back to the chat. */
describe('OfficePdfChipWeb', () => {
  it('asks the server to post the PDF, says it is converting and does not ask twice', async () => {
    // Arrange
    let answer: (response: Response) => void = () => undefined;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
    vi.stubGlobal('fetch', fetchMock);
    draw();
    // Act
    fireEvent.click(screen.getByTestId('convertir-pdf-4'));
    fireEvent.click(screen.getByTestId('convertir-pdf-4'));
    // Assert
    expect(screen.getByTestId('convertir-pdf-4')).toHaveTextContent('Convirtiendo a PDF…');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/chats/c1/files/4/pdf');
    expect(JSON.parse(String(init.body)).clientKey).toMatch(/^office-pdf-4-/);
    answer(new Response(JSON.stringify({ message: { seq: 9 } }), { status: 201 }));
    await waitFor(() => expect(screen.getByTestId('convertir-pdf-4')).toHaveTextContent('Convertir a PDF'));
  });

  it('tells why when the server could not convert it', async () => {
    // Arrange
    const onNotice = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ message: 'Este formato todavía no se puede convertir en Obrix. Ábrelo con otra app.' }), { status: 422 })));
    draw(onNotice);
    // Act
    fireEvent.click(screen.getByTestId('convertir-pdf-4'));
    // Assert
    await waitFor(() => expect(onNotice).toHaveBeenCalledWith('Este formato todavía no se puede convertir en Obrix. Ábrelo con otra app.'));
  });

  it('a secret chat offers nothing', () => {
    // Act
    draw(vi.fn(), false);
    // Assert
    expect(screen.queryByTestId('convertir-pdf-4')).toBeNull();
  });

  it('in a WhatsApp group\'s channel it opens the viewer and posts nothing (José 29/12: it would reach the group)', () => {
    // Arrange
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const onView = vi.fn();
    draw(vi.fn(), true, true, onView);
    // Act
    fireEvent.click(screen.getByTestId('convertir-pdf-4'));
    // Assert
    expect(onView).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId('convertir-pdf-4')).toHaveTextContent('Convertir a PDF');
  });
});
