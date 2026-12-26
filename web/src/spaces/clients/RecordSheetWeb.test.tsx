import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { detailSheet, serviceDetailOf } from '@lilachat/shared';
import { RecordSheetWeb } from './RecordSheetWeb';

/** José 23/12: «cuando toco un despacho no veo el vale, la guía, el PDF de cubicaje» (prototype Planta, approved). */
afterEach(() => vi.unstubAllGlobals());
const LILA = 'https://lila.constroad.com/files';
const CERTIFICATE = 'https://www.constroad.com/public/cubicaje/certificado/tok';
const detailOf = (dispatch: Record<string, unknown>) =>
  serviceDetailOf({
    service: { id: 's', name: 'Aucallama' },
    orders: [{ id: 'o1', product: 'MAC-2', status_label: 'Despachado', tone: 'ok' }],
    reports: [],
    dispatches: [{ id: 'd7', order_id: 'o1', plate: 'CVB-567', driver: 'Juan Sánchez', at: '2026-12-22T13:40:00.000Z', arrived_at: '2026-12-22T15:35:00.000Z', quantity: 23.94, unit: 'm³', status_label: 'Entregado', tone: 'ok', ...dispatch }],
  })!;
const papers = { vale_url: `${LILA}/vale.pdf`, guide_url: `${LILA}/guia.jpg`, guide_mime: 'image/jpeg', guide_number: 'T001-9', certificate_url: CERTIFICATE, cubicage: { m3: 23.94, shape: 'Cóncavo', dimensions: [{ label: 'A1 Ancho', value: '2.4 m' }] } };
const renderSheet = (dispatch: Record<string, unknown>) => {
  const onOpenFile = vi.fn();
  const onClose = vi.fn();
  const view = render(<RecordSheetWeb sheet={detailSheet(detailOf(dispatch), 'dispatches', 'd7')!} onClose={onClose} onOpenFile={onOpenFile} />);
  return { onOpenFile, onClose, unmount: view.unmount };
};

describe('the dispatch sheet in One UI (prototype Planta, José 23/12)', () => {
  it('the head says «UNIDAD 1 · PLANTA» and the plate; under it «Salió · Llegó» in Lima and the state', () => {
    // Arrange / Act
    renderSheet(papers);
    // Assert
    expect(screen.getByTestId('ficha-cabecera')).toHaveTextContent('UNIDAD 1 · PLANTACVB-567');
    expect(screen.getByTestId('ficha-tiempos')).toHaveTextContent('Salió 08:40Llegó 10:35Entregado');
  });

  it('«Documentos · 3 de 3» lists the voucher, the guide and the certificate, each with its chip', () => {
    // Arrange / Act
    renderSheet(papers);
    // Assert
    const documents = screen.getByTestId('ficha-documentos');
    expect(documents).toHaveTextContent('Documentos · 3 de 3');
    expect(within(documents).getByTestId('papel-vale')).toHaveTextContent('Vale de despacho22 dic, 8:40 a. m.PDF');
    expect(within(documents).getByTestId('papel-guia')).toHaveTextContent('Guía de remisiónN.° T001-9Foto');
    expect(within(documents).getByTestId('papel-cubicaje')).toHaveTextContent('Certificado de cubicaje23.94 m³ · CóncavoWeb');
  });

  it('the voucher and the guide open in Obrix\'s viewer; the certificate, Portal\'s signed page, in a new tab', () => {
    // Arrange
    const opened = vi.fn();
    vi.stubGlobal('open', opened);
    const { onOpenFile } = renderSheet(papers);
    // Act
    fireEvent.click(screen.getByTestId('papel-vale'));
    fireEvent.click(screen.getByTestId('papel-guia'));
    fireEvent.click(screen.getByTestId('papel-cubicaje'));
    // Assert
    expect(onOpenFile.mock.calls.map(([file]) => file)).toEqual([
      { url: `${LILA}/vale.pdf`, name: 'Vale de despacho · CVB-567', mime: 'application/pdf', when: '2026-12-22T13:40:00.000Z' },
      { url: `${LILA}/guia.jpg`, name: 'Guía de remisión · CVB-567', mime: 'image/jpeg', when: '2026-12-22T13:40:00.000Z' },
    ]);
    expect(opened).toHaveBeenCalledWith(CERTIFICATE, '_blank', 'noopener');
  });

  it('a paper Portal does not have yet says «Aún no está», wears «Falta» and is no button', () => {
    // Arrange / Act
    renderSheet({ vale_url: `${LILA}/vale.pdf` });
    // Assert
    expect(screen.getByTestId('ficha-documentos')).toHaveTextContent('Documentos · 1 de 3');
    const guide = screen.getByTestId('papel-guia');
    expect(guide.tagName).not.toBe('BUTTON');
    expect(guide).toHaveTextContent('Guía de remisiónAún no estáFalta');
    expect(screen.queryByTestId('ver-cubicaje')).toBeNull();
  });

  it('«Ver cubicaje» unfolds the volume, the hopper and each measure under the certificate, and folds them again', () => {
    // Arrange
    renderSheet(papers);
    // Act
    fireEvent.click(screen.getByTestId('ver-cubicaje'));
    const tiles = screen.getByTestId('cubicaje-ficha').textContent;
    fireEvent.click(screen.getByTestId('ver-cubicaje'));
    // Assert
    expect(tiles).toBe('Volumen23.94 m³TolvaCóncavoA1 Ancho2.4 m');
    expect(screen.queryByTestId('cubicaje-ficha')).toBeNull();
    expect(screen.getByTestId('ver-cubicaje')).toHaveTextContent('Ver cubicaje');
  });

  it('the photos make a gallery that opens the viewer with all of them; «Datos» says Cantidad and Pedido', () => {
    // Arrange
    const pictures = [{ url: `${LILA}/p1.jpg`, mime: 'image/jpeg' }, { url: `${LILA}/v1.mp4`, mime: 'video/mp4' }];
    const { onOpenFile } = renderSheet({ ...papers, pictures });
    // Act
    fireEvent.click(screen.getByTestId('media-ficha-1'));
    // Assert
    expect(screen.getByTestId('ficha-fotos')).toHaveTextContent('Fotos y videos · 2');
    expect(onOpenFile.mock.calls[0]![0]).toMatchObject({ url: `${LILA}/v1.mp4` });
    expect(onOpenFile.mock.calls[0]![1]).toHaveLength(2);
    expect(screen.getByTestId('ficha-datos')).toHaveTextContent('Cantidad23.94 m³PedidoMAC-2');
  });

  it('with photos it is two columns from a tablet (papers and facts left, gallery right); without them, one', () => {
    // Arrange / Act
    const first = renderSheet({ ...papers, pictures: [{ url: `${LILA}/p1.jpg`, mime: 'image/jpeg' }] });
    const withPhotos = screen.getByRole('dialog').getAttribute('data-columns');
    first.unmount();
    renderSheet(papers);
    // Assert
    expect(withPhotos).toBe('2');
    expect(screen.getByRole('dialog').getAttribute('data-columns')).toBe('1');
  });

  it('José 26/12 (pm-02): the driver\'s card, before the papers, with his phone, license, «Llamar» and «WhatsApp»', () => {
    // Arrange / Act
    renderSheet({ ...papers, driver_phone: '987 654 321', driver_license: 'Q12345678 · A-IIIb' });
    // Assert
    const card = screen.getByTestId('ficha-chofer');
    expect(card).toHaveTextContent('JSJuan SánchezUnidad CVB-567Celular+51 987 654 321LicenciaQ12345678 · A-IIIb');
    expect(within(card).getByTestId('chofer-llamar')).toHaveAttribute('href', 'tel:+51987654321');
    expect(within(card).getByTestId('chofer-whatsapp')).toHaveAttribute('href', 'https://wa.me/51987654321');
    expect(card.compareDocumentPosition(screen.getByTestId('ficha-documentos')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByTestId('chofer-sin-telefono')).toBeNull();
  });

  it('José 26/12 (pm-03): without his phone the card says so and has no call buttons', () => {
    // Arrange / Act
    renderSheet({ ...papers, driver_license: 'Q87654321 · A-IIIc' });
    // Assert
    expect(screen.getByTestId('chofer-sin-telefono')).toHaveTextContent('Sin teléfono del choferAgrégalo en el despacho para poder llamarlo');
    expect(screen.queryByTestId('chofer-llamar')).toBeNull();
    expect(screen.queryByTestId('chofer-whatsapp')).toBeNull();
  });

  it('the copy button puts the phone on the clipboard and says «Copiado»', async () => {
    // Arrange
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    renderSheet({ ...papers, driver_phone: '987654321' });
    // Act
    fireEvent.click(screen.getByTestId('chofer-copiar'));
    // Assert
    expect(writeText).toHaveBeenCalledWith('+51 987 654 321');
    expect(await screen.findByRole('button', { name: 'Copiado' })).toBeInTheDocument();
  });

  it('closes by its button, by Escape and by a tap outside', () => {
    // Arrange
    const { onClose } = renderSheet(papers);
    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByTestId('ficha-fondo'));
    // Assert
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
