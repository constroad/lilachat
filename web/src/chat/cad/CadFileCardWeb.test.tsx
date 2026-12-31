import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CadFileCardWeb, type CadCardPdf } from './CadFileCardWeb';

/** José 29/12 («se ve feo… con imagen rota»): the CAD card, design A (30/12, prototype `cad-card-v2`). Never a broken image. */
const PICTURE = 'data:image/webp;base64,AAAA';
const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Retry-After': '0' } }));

function show(pdf: CadCardPdf | null, onView = vi.fn(), mine = false, onDownload = vi.fn()) {
  render(<CadFileCardWeb testId="k1" name="Planta y perfil · Tramo 2.dwg" extension="dwg" sizeBytes={15_309_209} thumbPath="/api/chats/c1/files/4/plan-thumb" jwt="jwt" pdf={pdf} actions={[{ id: 'descargar', label: 'Descargar original (.dwg)', icon: null, onSelect: onDownload }]} onView={onView} mine={mine} time={<time data-testid="hora-k1">10:39 p. m.</time>} />);
  return onView;
}
const pending = () => vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));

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
    expect(screen.getByTestId('plano-tarjeta-meta-k1')).toHaveTextContent('15 MB · AutoCAD 2018');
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
    expect(tile).toHaveTextContent('Vista previa no disponible');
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

  it('while the server draws it, says so; converting shows «Convirtiendo…» and takes no second press', () => {
    // Arrange
    pending();
    const onPress = vi.fn();
    show({ label: 'Convirtiendo…', busy: true, onPress });
    // Act
    fireEvent.click(screen.getByTestId('plano-tarjeta-pdf-k1'));
    // Assert
    expect(screen.getByTestId('plano-tarjeta-preparando')).toHaveTextContent('Preparando vista previa…');
    expect(screen.getByTestId('plano-tarjeta-pdf-k1')).toHaveTextContent('Convirtiendo…');
    expect(screen.getByTestId('plano-tarjeta-pdf-k1')).toBeDisabled();
    expect(onPress).not.toHaveBeenCalled();
  });

  it('the file\'s row carries the message\'s time; the WhatsApp tab\'s «Ver como PDF» only opens it', () => {
    // Arrange
    pending();
    const onPress = vi.fn();
    show({ label: 'Ver como PDF', busy: false, onPress });
    // Act
    fireEvent.click(screen.getByTestId('plano-tarjeta-pdf-k1'));
    // Assert
    expect(screen.getByTestId('plano-tarjeta-fila-k1')).toContainElement(screen.getByTestId('hora-k1'));
    expect(screen.getByTestId('plano-tarjeta-pdf-k1')).toHaveTextContent('Ver como PDF');
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('a right click on the card opens «Más opciones»; the chevron only shows on hover or focus where there is a mouse', () => {
    // Arrange
    pending();
    const onDownload = vi.fn();
    show({ label: 'Convertir a PDF', busy: false, onPress: vi.fn() }, vi.fn(), false, onDownload);
    // Act
    fireEvent.contextMenu(screen.getByTestId('plano-tarjeta-k1'));
    fireEvent.click(screen.getByTestId('plano-tarjeta-descargar'));
    // Assert
    expect(onDownload).toHaveBeenCalledOnce();
    expect(screen.getByTestId('plano-tarjeta-mas-k1')).toHaveAccessibleName('Más opciones');
    expect(screen.getByTestId('plano-tarjeta-mas-k1').className).toContain('[@media(hover:hover)_and_(pointer:fine)]:opacity-0');
  });

  it('in my bubble «Ver plano», the hairlines and the glyph wear my bubble\'s ink, as the APK\'s card (design A)', () => {
    // Arrange
    pending();
    // Act
    show({ label: 'Convertir a PDF', busy: false, onPress: vi.fn() }, vi.fn(), true);
    // Assert
    expect(screen.getByTestId('plano-tarjeta-ver-k1')).toHaveClass('text-on-burbuja-propia');
    expect(screen.getByTestId('plano-tarjeta-acciones-k1')).toHaveClass('border-on-burbuja-propia/15');
    expect(screen.getByTestId('plano-tarjeta-extension-k1')).toHaveClass('text-on-burbuja-propia/70');
    expect(screen.getByTestId('plano-tarjeta-ver-k1')).not.toHaveClass('text-primary');
  });

  it('in someone else\'s bubble or the WhatsApp tab «Ver plano» takes the accent and the hairlines the outline', () => {
    // Arrange
    pending();
    // Act
    show({ label: 'Ver como PDF', busy: false, onPress: vi.fn() });
    // Assert
    expect(screen.getByTestId('plano-tarjeta-ver-k1')).toHaveClass('text-primary');
    expect(screen.getByTestId('plano-tarjeta-acciones-k1')).toHaveClass('border-outline/20');
    expect(screen.getByTestId('plano-tarjeta-pdf-k1')).toHaveClass('text-on-burbuja-ajena');
  });
});
