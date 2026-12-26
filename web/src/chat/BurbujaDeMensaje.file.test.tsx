import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BurbujaDeMensaje } from './BurbujaDeMensaje';
import { ConversacionContext, type ContextoDeLaConversacion } from './contextoDeLaConversacion';
import type { ChatSummary, MensajeEnPantalla } from './types';

/** José 17/11: a KML sent to a chat opened as text in another tab and could not be downloaded. */
const chat: ChatSummary = { id: 'c1', kind: 'group', name: 'Obra', memberIds: ['yo', 'ana'], lastSeq: 9, unread: 0, lastMessage: null, othersReadSeq: 0, othersDeliveredSeq: 0 };
const URL_KML = 'https://lilachat.constroad.com/media/apps/lilachat/6ade7935c6013f4b0dbc8f86/file-2026-11-17T22-27-19-653Z_b4ee483b3d179be4.kml';

function draw(fileName: string, extra: Partial<NonNullable<MensajeEnPantalla['media']>> = {}, more: Partial<ContextoDeLaConversacion> = {}) {
  const context: ContextoDeLaConversacion = { yo: 'yo', jwt: 'j', chat, detalle: null, nombres: new Map([['ana', 'Ana']]), citado: () => undefined, onAccion: vi.fn(), onVerFoto: vi.fn(), puedeFijar: false, fijados: new Set(), flat: false, ...more };
  const message: MensajeEnPantalla = { chatId: 'c1', seq: 7, senderId: 'ana', clientKey: 'k7', kind: 'text', at: new Date().toISOString(), media: { url: URL_KML, mime: 'application/octet-stream', fileName, ...extra } };
  render(
    <ConversacionContext.Provider value={context}>
      <BurbujaDeMensaje mensaje={message} mio={false} agrupado={false} ultimoDelGrupo conAutor chat={chat} flat={false} onReintentar={vi.fn()} onDescartar={vi.fn()} />
    </ConversacionContext.Provider>
  );
}

describe('a file in a message', () => {
  it('downloads with the name it was sent with, not the storage name', () => {
    // Act
    draw('METRADOS 161126.kml');
    // Assert
    const link = screen.getByTestId('archivo-k7');
    expect(link.getAttribute('href')).toBe(`${URL_KML}?download=METRADOS%20161126.kml`);
    expect(link.getAttribute('download')).toBe('METRADOS 161126.kml');
    expect(link.textContent).toContain('METRADOS 161126.kml');
  });

  it('shows and saves an escaped name decoded', () => {
    // Act
    draw('Planilla%20de%20avance.xlsx');
    // Assert
    expect(screen.getByTestId('archivo-k7').getAttribute('download')).toBe('Planilla de avance.xlsx');
  });

  it('a PDF shows its first page and «páginas · size · PDF», never as a photo (José 17/11)', () => {
    // Act
    draw('Cotizacion-103.pdf', { mime: 'application/pdf', thumbUrl: 'https://lilachat.constroad.com/media/thumbs/abc.jpg', pages: 1, sizeBytes: 255 * 1024 });
    // Assert
    expect(screen.queryByTestId('foto-k7')).toBeNull();
    expect(screen.getByTestId('pdf-k7-pagina').getAttribute('src')).toBe('https://lilachat.constroad.com/media/thumbs/abc.jpg');
    expect(screen.getByTestId('pdf-k7').textContent).toContain('1 página · 255 KB · PDF');
    expect(screen.getByTestId('pdf-k7').getAttribute('href')).toBe(`${URL_KML}?download=Cotizacion-103.pdf`);
  });

  it('an older PDF without its page still gets the card', () => {
    // Act
    draw('viejo.pdf', { mime: 'application/pdf', sizeBytes: 900 });
    // Assert
    expect(screen.queryByTestId('pdf-k7-pagina')).toBeNull();
    expect(screen.getByTestId('pdf-k7').textContent).toContain('900 B · PDF');
  });

  it('a Word opens in the chat\'s viewer and still downloads with its name (José 25/12)', () => {
    // Arrange
    const openViewer = vi.fn();
    // Act
    draw('Informe%20final.docx', { sizeBytes: 12 * 1024 }, { onVerPdf: openViewer });
    screen.getByTestId('documento-k7').click();
    // Assert
    expect(openViewer).toHaveBeenCalledWith(expect.objectContaining({ seq: 7 }));
    expect(screen.getByTestId('documento-k7').textContent).toContain('Informe final.docx');
    expect(screen.getByTestId('documento-k7').textContent).toContain('DOCX · 12 KB');
    expect(screen.getByTestId('archivo-k7').getAttribute('download')).toBe('Informe final.docx');
  });

  it('a KML is no office document: it stays a download', () => {
    // Act
    draw('METRADOS.kml', {}, { onVerPdf: vi.fn() });
    // Assert
    expect(screen.queryByTestId('documento-k7')).toBeNull();
    expect(screen.getByTestId('archivo-k7')).toBeInTheDocument();
  });
});

/** José 25/12: «Descargar» opened the file in the browser instead of saving it; the tap saves it and stays. */
describe('tapping a file in a message', () => {
  it('saves it with its own name without leaving the chat', async () => {
    const clicks: { href: string; download: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push({ href: this.href, download: this.download });
    });
    draw('Informe_rendimiento_Aucallama.docx');

    const link = screen.getByTestId('archivo-k7');
    const followed = fireEvent.click(link);

    expect(followed).toBe(false);
    expect(link.getAttribute('target')).toBeNull();
    await vi.waitFor(() => expect(clicks).toEqual([{ href: `${URL_KML}?download=Informe_rendimiento_Aucallama.docx`, download: 'Informe_rendimiento_Aucallama.docx' }]));
    vi.restoreAllMocks();
  });
});
