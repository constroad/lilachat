import { afterEach, describe, expect, it, vi } from 'vitest';
import { convertToPdf } from './officePdfApi';

afterEach(() => vi.unstubAllGlobals());

/** José 25/12: «Convertir a PDF» under a Word or Excel posts the PDF in the same chat. */
describe('convertToPdf', () => {
  it('asks the server to post the PDF of that message, with the tap\'s key', async () => {
    // Arrange
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ message: { seq: 9 } }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    // Act
    const outcome = await convertToPdf({ jwt: 'jwt', chatId: 'c1', seq: 4, clientKey: 'office-pdf-4-x' });
    // Assert
    expect(outcome).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/api\/chats\/c1\/files\/4\/pdf$/);
    expect(init).toEqual(expect.objectContaining({ method: 'POST', body: JSON.stringify({ clientKey: 'office-pdf-4-x' }) }));
  });

  it('says the server\'s reason when it could not convert', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ message: 'Este formato todavía no se puede convertir en Obrix. Ábrelo con otra app.' }), { status: 422 })));
    // Act
    const outcome = await convertToPdf({ jwt: 'jwt', chatId: 'c1', seq: 4, clientKey: 'k' });
    // Assert
    expect(outcome).toEqual({ ok: false, message: 'Este formato todavía no se puede convertir en Obrix. Ábrelo con otra app.' });
  });

  it('without network it says so', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    // Act
    const outcome = await convertToPdf({ jwt: 'jwt', chatId: 'c1', seq: 4, clientKey: 'k' });
    // Assert
    expect(outcome).toEqual({ ok: false, message: 'Sin conexión. Inténtalo de nuevo.' });
  });
});
