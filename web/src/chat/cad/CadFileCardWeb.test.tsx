import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CadFileCardWeb, type CadCardPdf } from './CadFileCardWeb';

/** José 29/12 («se ve feo… con imagen rota»): the CAD card, prototype `cad-card`. Never a broken image. */
const PICTURE = 'data:image/webp;base64,AAAA';
const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Retry-After': '0' } }));

function show(pdf: CadCardPdf | null, onView = vi.fn(), mine = false) {
  render(<CadFileCardWeb testId="k1" name="Planta y perfil · Tramo 2.dwg" extension="dwg" sizeBytes={15_309_209} thumbPath="/api/chats/c1/files/4/plan-thumb" jwt="jwt" pdf={pdf} actions={[{ id: 'descargar', label: 'Descargar original (.dwg)', icon: null, onSelect: vi.fn() }]} onView={onView} mine={mine} />);
  return onView;
}

afterEach(() => vi.unstubAllGlobals());

describe('CadFileCardWeb', () => {
  it('shows the plan\'s picture with its AutoCAD, and «Ver plano» opens the viewer', async () => {
    // Arrange
    const fetchMock = reply(200, { version: 'AutoCAD 2018', dark: PICTURE, light: PICTURE });
    vi.stubGlobal('fetch', fetchMock);
    const onView = show({ label: 'Convertir a PDF', busy: false, onPress: vi.fn() });
    // Act
    const picture = await screen.findByTestId('plano-tarjeta-vista');
    fireEvent.click(screen.getByTestId('plano-tarjeta-ver-k1'));
    fireEvent.click(screen.getByTestId('plano-tarjeta-abrir-k1'));
    // Assert
    expect(picture).toHaveAttribute('src', PICTURE);
    expect(screen.getByTestId('plano-tarjeta-meta-k1')).toHaveTextContent('Plano CAD · 15 MB · AutoCAD 2018');
    expect(onView).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledWith('/api/chats/c1/files/4/plan-thumb', { headers: { Authorization: 'Bearer jwt' } });
  });

  it('while the server draws it, says so; a plan it cannot draw is the clean tile, not a broken image', async () => {
    // Arrange
    vi.stubGlobal('fetch', reply(200, { version: null, dark: null, light: null }));
    show(null);
    // Act
    const tile = await screen.findByTestId('plano-tarjeta-sin-vista');
    // Assert
    expect(tile).toHaveTextContent('Plano CAD · toca para verlo');
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByTestId('plano-tarjeta-pdf-k1')).toBeNull();
  });

  it('a failing server ends in the tile too', async () => {
    // Arrange
    vi.stubGlobal('fetch', reply(500, { message: 'x' }));
    show(null);
    // Act / Assert
    expect(await screen.findByTestId('plano-tarjeta-sin-vista')).toBeInTheDocument();
  });

  it('where nothing may be posted, the PDF is «Ver como PDF» with its note; converting says so', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));
    const onPress = vi.fn();
    show({ label: 'Ver como PDF', busy: false, note: 'El PDF solo se ve aquí: no se envía al grupo.', onPress });
    // Act
    fireEvent.click(screen.getByTestId('plano-tarjeta-pdf-k1'));
    // Assert
    expect(screen.getByTestId('plano-tarjeta-preparando')).toHaveTextContent('Preparando vista previa…');
    expect(screen.getByTestId('plano-tarjeta-pdf-k1')).toHaveTextContent('Ver como PDF');
    expect(screen.getByText('El PDF solo se ve aquí: no se envía al grupo.')).toBeInTheDocument();
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('in my bubble the PDF, «⋯» and the file\'s tile wear my bubble\'s ink, as the APK\'s card (One UI, José 30/12)', () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));
    // Act
    show({ label: 'Convertir a PDF', busy: false, onPress: vi.fn() }, vi.fn(), true);
    // Assert
    for (const id of ['plano-tarjeta-pdf-k1', 'plano-tarjeta-mas-k1']) {
      expect(screen.getByTestId(id)).toHaveClass('bg-on-burbuja-propia/15', 'text-on-burbuja-propia');
      expect(screen.getByTestId(id)).not.toHaveClass('bg-surface-variant');
    }
    expect(screen.getByTestId('plano-tarjeta-extension-k1')).toHaveClass('text-on-burbuja-propia');
    expect(screen.getByTestId('plano-tarjeta-extension-k1')).not.toHaveClass('text-primary');
  });

  it('in someone else\'s bubble or the WhatsApp tab they wear that bubble\'s ink and the tile keeps the accent', () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));
    // Act
    show({ label: 'Ver como PDF', busy: false, onPress: vi.fn() });
    // Assert
    for (const id of ['plano-tarjeta-pdf-k1', 'plano-tarjeta-mas-k1']) {
      expect(screen.getByTestId(id)).toHaveClass('bg-on-burbuja-ajena/[0.08]', 'text-on-burbuja-ajena');
    }
    expect(screen.getByTestId('plano-tarjeta-extension-k1')).toHaveClass('bg-primary/10', 'text-primary');
  });
});
