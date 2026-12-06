import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StickerLinkJobView } from '@lilachat/shared';
import LinkStickerDialog from './LinkStickerDialog';
import { cancelStickerLink, cutStickerLinkClip, readStickerLink, startStickerLink } from './stickersApi';

vi.mock('./stickersApi', () => ({ startStickerLink: vi.fn(), readStickerLink: vi.fn(), cancelStickerLink: vi.fn(async () => ({ ok: true, data: undefined })), cutStickerLinkClip: vi.fn() }));
vi.mock('./useStickers', () => ({ useStickers: () => ({ saveVideo: vi.fn(), voiceDoor: null, send: vi.fn(async () => true) }) }));
vi.mock('./CreateStickerFromVideo', () => ({ CreateStickerFromVideo: (props: { initialClip?: File }) => <div data-testid="editor-con-clip">{props.initialClip?.name}</div> }));

const preview = { videoUrl: '/api/sticker-links/a1b2c3d4e5f6a1b2c3d4e5f6/preview.mp4?t=signed', framesUrl: '/api/sticker-links/a1b2c3d4e5f6a1b2c3d4e5f6/frames/{n}.jpg?t=signed', durationMs: 167_000, width: 640, height: 360, offsetMs: 0, totalMs: 167_000, hasAudio: true };
const job = (over: Partial<StickerLinkJobView> = {}): StickerLinkJobView => ({ id: 'a1b2c3d4e5f6a1b2c3d4e5f6', stage: 'fetching', percent: 62, site: 'youtube', title: 'Vaciado de losa con bomba', author: 'Obras Lima', thumbnail: null, totalMs: 167_000, error: null, preview: null, ...over });
const started = (view: StickerLinkJobView) => vi.mocked(startStickerLink).mockResolvedValue({ ok: true, data: { job: view } });

function open(url = 'https://youtu.be/q69xmwAffro?t=42') {
  const onClose = vi.fn();
  const view = render(<LinkStickerDialog jwt="jwt" me="me" chatId="6b10c56ad91a50091af8707d" chatName="Obra Av. Colonial" url={url} onClose={onClose} />);
  return { onClose, ...view };
}

/** José 06/12: a sticker from a link on the web (mobile designs sl-04 and sl-07 in a dialog). */
describe('LinkStickerDialog', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    vi.mocked(readStickerLink).mockResolvedValue({ ok: true, data: { job: job() } });
  });
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('«Preparando»: the video\'s card and the three steps, the preview with its %', async () => {
    // Arrange
    started(job());
    // Act
    open();
    // Assert
    expect(await screen.findByText('Obras Lima · 2:47')).toBeInTheDocument();
    expect(screen.getByTestId('paso-sticker-enlace-traer')).toHaveTextContent('62 %');
    expect(screen.getByTestId('paso-sticker-enlace-miniaturas')).toHaveTextContent('Pendiente');
    expect(screen.getByTestId('cancelar-sticker-enlace')).toHaveTextContent('Cancelar');
  });

  it('closing while it prepares cancels the job on the server', async () => {
    started(job());
    const { unmount } = open();
    await screen.findByText('Obras Lima · 2:47');
    unmount();
    expect(cancelStickerLink).toHaveBeenCalledWith('jwt', 'a1b2c3d4e5f6a1b2c3d4e5f6');
  });

  it('a failure is ONE inline line in the same dialog', async () => {
    started(job({ stage: 'failed', error: { code: 'login', message: 'Esta red pide iniciar sesión para ver el video.' } }));
    open('https://www.instagram.com/reel/C1a2B3c4D5e/');
    expect(await screen.findByTestId('error-sticker-enlace')).toHaveTextContent('Esta red pide iniciar sesión para ver el video.');
    expect(screen.getByTestId('cancelar-sticker-enlace')).toHaveTextContent('Cerrar');
  });

  it('a refusal of the server (no yt-dlp) is the same line', async () => {
    vi.mocked(startStickerLink).mockResolvedValue({ ok: false, status: 503, message: 'El servidor todavía no puede bajar videos.' });
    open();
    expect(await screen.findByTestId('error-sticker-enlace')).toHaveTextContent('El servidor todavía no puede bajar videos.');
  });

  it('ready: «Recortar» plays the signed preview from the link\'s t=, 6 s at most', async () => {
    started(job({ stage: 'ready', percent: 100, preview }));
    open();
    await screen.findByTestId('recortar-sticker-enlace');
    // The dialog lives at the end of the body (`Overlay`).
    expect(document.querySelector('[data-testid="vista-sticker-enlace"] video')?.getAttribute('src')).toBe(preview.videoUrl);
    expect(screen.getByTestId('tiempo-inicio-sticker-enlace')).toHaveTextContent('0:42,0');
    expect(screen.getByTestId('tiempo-fin-sticker-enlace')).toHaveTextContent('0:48,0');
    expect(screen.getByTestId('largo-sticker-enlace')).toHaveTextContent('6 s · máx. 6 s');
  });

  it('±0,1 s moves each edge by a tenth and never past 6 s', async () => {
    started(job({ stage: 'ready', percent: 100, preview }));
    open();
    await screen.findByTestId('recortar-sticker-enlace');
    fireEvent.click(screen.getByTestId('fin-mas-sticker-enlace'));
    expect(screen.getByTestId('tiempo-fin-sticker-enlace')).toHaveTextContent('0:48,0');
    fireEvent.click(screen.getByTestId('inicio-mas-sticker-enlace'));
    fireEvent.click(screen.getByTestId('fin-menos-sticker-enlace'));
    expect(screen.getByTestId('tiempo-inicio-sticker-enlace')).toHaveTextContent('0:42,1');
    expect(screen.getByTestId('tiempo-fin-sticker-enlace')).toHaveTextContent('0:47,9');
    expect(screen.getByTestId('largo-sticker-enlace')).toHaveTextContent('5,8 s · máx. 6 s');
  });

  it('«Siguiente» asks the server for the clip and opens the clip editor with it', async () => {
    started(job({ stage: 'ready', percent: 100, preview }));
    vi.mocked(cutStickerLinkClip).mockResolvedValue({ ok: true, file: new File(['mp4'], 'sticker-enlace.mp4', { type: 'video/mp4' }) });
    open();
    await screen.findByTestId('recortar-sticker-enlace');
    fireEvent.click(screen.getByTestId('encuadre-completo'));
    fireEvent.click(screen.getByTestId('siguiente-sticker-enlace'));
    expect(await screen.findByTestId('editor-con-clip')).toHaveTextContent('sticker-enlace.mp4');
    expect(cutStickerLinkClip).toHaveBeenCalledWith('jwt', 'a1b2c3d4e5f6a1b2c3d4e5f6', { startMs: 42_000, endMs: 48_000, frame: 'full', cropX: 0.5 });
  });

  it('a clip the server could not cut stays in «Recortar» with its line', async () => {
    started(job({ stage: 'ready', percent: 100, preview }));
    vi.mocked(cutStickerLinkClip).mockResolvedValue({ ok: false, message: 'No se pudo traer el video. Prueba de nuevo.' });
    open();
    await screen.findByTestId('recortar-sticker-enlace');
    fireEvent.click(screen.getByTestId('siguiente-sticker-enlace'));
    await waitFor(() => expect(screen.getByTestId('aviso-sticker-enlace')).toHaveTextContent('No se pudo traer el video. Prueba de nuevo.'));
  });
});
