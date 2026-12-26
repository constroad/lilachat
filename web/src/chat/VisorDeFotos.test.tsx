import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PhotoViewer } from './VisorDeFotos';
import type { MensajeEnPantalla } from './types';

const photo = (mime: string): MensajeEnPantalla => ({ chatId: 'c1', seq: 9, clientKey: 'k9', senderId: 'u2', kind: 'image', at: '2026-10-22T12:00:00.000Z', media: { mediaId: 'm9', url: 'https://storage.test/a.gif', mime } }) as unknown as MensajeEnPantalla;

afterEach(cleanup);

/** Pending 37 (José, 22/10): a GIF of the chat becomes my animated sticker from the viewer. */
describe('VisorDeFotos', () => {
  it('a GIF offers «Convertir en sticker animado»', () => {
    const onMakeSticker = vi.fn();
    render(<PhotoViewer fotos={[photo('image/gif')]} indice={0} onCambiar={vi.fn()} onCerrar={vi.fn()} onMakeSticker={onMakeSticker} />);
    fireEvent.click(screen.getByTestId('visor-gif-a-sticker'));
    expect(onMakeSticker).toHaveBeenCalledWith(expect.objectContaining({ seq: 9 }));
  });

  it('José 25/12: «Descargar» saves the photo on screen with a name and kind, and the viewer stays', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Blob(['gif']), { status: 200 })));
    URL.createObjectURL = vi.fn(() => 'blob:obrix/9');
    URL.revokeObjectURL = vi.fn();
    const saved: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download);
    });
    render(<PhotoViewer fotos={[photo('image/gif')]} indice={0} onCambiar={vi.fn()} onCerrar={vi.fn()} />);
    // Act
    const followed = fireEvent.click(screen.getByTestId('visor-descargar'));
    // Assert
    expect(followed).toBe(false);
    await vi.waitFor(() => expect(saved).toEqual([expect.stringMatching(/^Obrix-2026-10-22-\d{4}\.gif$/)]));
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('a photo does not, and neither does a GIF in a secret chat (no handler)', () => {
    render(<PhotoViewer fotos={[photo('image/jpeg')]} indice={0} onCambiar={vi.fn()} onCerrar={vi.fn()} onMakeSticker={vi.fn()} />);
    expect(screen.queryByTestId('visor-gif-a-sticker')).toBeNull();
    cleanup();
    render(<PhotoViewer fotos={[photo('image/gif')]} indice={0} onCambiar={vi.fn()} onCerrar={vi.fn()} />);
    expect(screen.queryByTestId('visor-gif-a-sticker')).toBeNull();
  });

  it('José 06/12: «Reenviar» hands the photo on screen to the forward dialog; without a handler it is not offered', () => {
    // Arrange
    const onForward = vi.fn();
    render(<PhotoViewer fotos={[photo('image/jpeg')]} indice={0} onCambiar={vi.fn()} onCerrar={vi.fn()} onForward={onForward} />);
    // Act
    fireEvent.click(screen.getByTestId('visor-reenviar'));
    // Assert
    expect(onForward).toHaveBeenCalledWith(expect.objectContaining({ seq: 9 }));
    cleanup();
    render(<PhotoViewer fotos={[photo('video/mp4')]} indice={0} onCambiar={vi.fn()} onCerrar={vi.fn()} />);
    expect(screen.queryByTestId('visor-reenviar')).toBeNull();
  });
  it('One UI (José 15/12): «2 de 3» under the date, the strip rings the one in sight and a thumbnail jumps to it', () => {
    // Arrange
    const onMove = vi.fn();
    const photos = [7, 8, 9].map((seq) => ({ ...photo('image/jpeg'), seq, clientKey: `k${seq}` }) as MensajeEnPantalla);
    render(<PhotoViewer fotos={photos} indice={1} onCambiar={onMove} onCerrar={vi.fn()} />);
    // Act
    fireEvent.click(screen.getByTestId('visor-tira-9'));
    // Assert
    expect(screen.getByTestId('visor-posicion')).toHaveTextContent('2 de 3');
    expect(screen.getByTestId('visor-tira-8')).toHaveAttribute('aria-current', 'true');
    expect(onMove).toHaveBeenCalledWith(2);
  });

  it('a lone photo has no strip; a video brings the One UI controls instead of the browser\'s', () => {
    // Arrange / Act
    render(<PhotoViewer fotos={[photo('video/mp4')]} indice={0} onCambiar={vi.fn()} onCerrar={vi.fn()} />);
    // Assert
    expect(screen.queryByTestId('visor-tira')).toBeNull();
    expect(screen.getByTestId('visor-video')).not.toHaveAttribute('controls');
    expect(screen.getByTestId('visor-video-velocidad')).toHaveTextContent('1×');
    expect(screen.getByTestId('visor-posicion')).toHaveTextContent('Video');
  });

  it('José 17/12: the strip centres its thumbnail by itself; the viewer never scrolls and shows the next photo beside', () => {
    // Arrange
    // jsdom has no scrollIntoView: it is lent for this test only.
    const scrolled = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', { value: scrolled, configurable: true });
    const photos = [7, 8, 9].map((seq) => ({ ...photo('image/jpeg'), seq, clientKey: `k${seq}` }) as MensajeEnPantalla);
    // Act
    render(<PhotoViewer fotos={photos} indice={1} onCambiar={vi.fn()} onCerrar={vi.fn()} />);
    // Assert
    expect(scrolled).not.toHaveBeenCalled();
    expect(screen.getByTestId('visor-fotos').className).toContain('overflow-clip');
    expect(screen.getByTestId('visor-escenario').className).toContain('overflow-x-clip');
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });
});
