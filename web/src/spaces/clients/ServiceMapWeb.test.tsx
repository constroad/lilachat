import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChannelLinks, MapEditSend, MapPhoto, TraceUpload, UnitDischarge, WorkMap, WorkMapView } from '@lilachat/shared';
import { forgetWorkMaps, STREET_DEFINED_COLOR } from '@lilachat/shared';
import { ServiceMapWeb } from './ServiceMapWeb';
import type { ProgressSend } from './workMap/WorkMapDischarges';
import type { StreetSend } from './workMap/workProgressSender';
import type { StreetDeleteSend } from './workMap/StreetDelete';

const askServer = vi.hoisted(() => vi.fn());
vi.mock('../../api', async (original) => ({ ...(await original<typeof import('../../api')>()), api: askServer }));
/** The street under every tap of the fake map: 500 m east-west, named in the tiles around. */
const pineStreet = vi.hoisted(() => (named: boolean) => ({ properties: { class: 'minor', ...(named ? { name: 'Jr. Los Pinos' } : {}) }, geometry: { type: 'LineString', coordinates: [[-77, -12], [-77 + 500 / 108_766, -12]] } }));
/** A tap on the fake map goes 100 m further east each time, as when a street is drawn (o-02). */
const taps = vi.hoisted(() => ({ count: 0 }));
vi.mock('./workMap/WorkMapCanvas', () => ({
  default: (props: { view: WorkMapView; expanded: boolean; labels?: Array<{ label: string }>; bare?: Array<{ color: string; label?: { percentText?: string } }>; pins?: Array<{ id: string }>; stretches?: unknown[]; marks?: unknown[]; observations?: unknown[]; selected?: { kind: string; id: string } | null; focus?: { lat: number; lng: number } | null; onTap?: (point: { lat: number; lng: number }, roads: unknown) => void; onPin?: (id: string) => void }) => (
    <div data-testid="mapa-lienzo" data-done={props.view.done.length} data-planned={props.view.planned.map((line) => line.color).join(' ')} data-labels={props.labels?.map((one) => one.label).join(' ') ?? ''} data-base={props.bare?.map((line) => line.color).join(' ') ?? ''} data-percents={props.bare?.map((line) => line.label?.percentText ?? '').join(' ') ?? ''} data-expanded={props.expanded} data-pins={props.pins?.length ?? 0} data-stretches={props.stretches?.length ?? 0} data-marks={props.marks?.length ?? 0} data-observations={props.observations?.length ?? 0} data-selected={props.selected ? `${props.selected.kind}:${props.selected.id}` : ''} data-focus={props.focus ? `${props.focus.lat},${props.focus.lng}` : ''}>
      {props.onPin ? props.pins?.map((pin) => <button key={pin.id} type="button" data-testid={`lienzo-pin-${pin.id}`} onClick={() => props.onPin?.(pin.id)} />) : null}
      {props.onTap ? <button type="button" data-testid="mapa-tocar" onClick={() => { const point = { lat: -12, lng: -77 + (taps.count++ * 100) / 108_766 }; props.onTap?.(point, { underFinger: [pineStreet(false)], nearby: [pineStreet(true)], tap: point }); }} /> : null}
    </div>
  ),
}));

/** José 06/11 asked for the literal map of the work, with a full screen mode on the web. */
const serviceId = '6aedcc3a2f5e395dca260f16';
const target = { kind: 'service' as const, clientId: 'cli-1', serviceId };
const url = `https://constroad.com/public/test/service-report/${'a'.repeat(64)}`;
const linksWith = (map: ChannelLinks['map']): ChannelLinks => ({ can: () => true, open: vi.fn(), map });
const line = [{ lat: -12, lng: -77 }, { lat: -12, lng: -76.99 }];
const workMap: WorkMap = {
  streets: [{ id: 's1', name: 'Av. Los Olivos', line, lengthM: 1000 }, { id: 's2', name: 'Jr. Las Dalias', line, lengthM: 500 }],
  scopes: [
    { id: 'c1', streetId: 's1', fromM: 0, toM: 400, workIds: ['base', 'asfalto'], stageId: 'e1' },
    { id: 'c2', streetId: 's2', fromM: 0, toM: 200, workIds: ['base'], stageId: 'e2' },
  ],
  progress: [{ streetId: 's1', workId: 'base', fromM: 0, toM: 400, date: '2026-11-01', rework: false }],
  works: [{ id: 'base', name: 'Base', color: '#c08a1e' }, { id: 'asfalto', name: 'Asfaltado', color: '#111111' }],
  stages: [{ id: 'e1', name: 'Etapa 1' }, { id: 'e2', name: 'Etapa 2' }],
};
const showMap = (map: ChannelLinks['map'] = vi.fn(async () => ({ ok: true as const, url })), extra: { drawUrl?: string | null; discharges?: UnitDischarge[]; mapPhotos?: MapPhoto[]; send?: ProgressSend; drawStreet?: StreetSend; deleteStreet?: StreetDeleteSend; editMap?: MapEditSend; uploadTrace?: TraceUpload<File> } = {}) => render(<ServiceMapWeb jwt="jwt-1" links={linksWith(map)} target={target} title="Pavimentación Los Olivos" {...extra} />);

/** A spot on Av. Los Olivos, so many meters from its start (it runs east along -12). */
const METERS_PER_DEGREE_LNG = 111_195 * Math.cos((12 * Math.PI) / 180);
const onStreet = (meters: number, sideM = 0) => ({ lat: -12 + sideM / 111_195, lng: -77 + meters / METERS_PER_DEGREE_LNG });
const discharge = (dispatchId: string, plate: string, ...spots: Array<{ lat: number; lng: number }>): UnitDischarge => ({
  dispatchId, plate, m3: 15, arrivalAt: '2026-11-07T14:00:00.000Z',
  points: spots.map((spot, index) => ({ kind: index ? 'vacia' : 'ingreso', ...spot, precisionM: 6, at: '2026-11-07T14:00:00.000Z' })),
});
const discharges = [
  discharge('a', 'QAP-101', onStreet(10), onStreet(40)),
  discharge('b', 'QAP-102', onStreet(40), onStreet(70)),
  discharge('d', 'QAP-104', onStreet(50, 200)),
];

describe('ServiceMapWeb', () => {
  beforeEach(() => {
    forgetWorkMaps();
    askServer.mockReset();
    askServer.mockResolvedValue({ ok: true, data: { map: workMap } });
  });

  it('asks the map with the link of the service and draws it here', async () => {
    // Arrange
    const map = vi.fn(async () => ({ ok: true as const, url }));
    // Act
    showMap(map);
    // Assert
    expect(await screen.findByTestId('mapa-lienzo')).toBeInTheDocument();
    expect(map).toHaveBeenCalledWith(target);
    expect(askServer).toHaveBeenCalledWith('/service-work-map', { jwt: 'jwt-1', body: { link: url, serviceId } });
    // José 30/12: the head is the works' carousel with the first work picked; without widths it counts metres.
    expect(screen.getByTestId('mapa-tarjeta-base')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('mapa-tarjeta-base')).toHaveTextContent('67 %');
    expect(screen.getByTestId('mapa-tarjeta-base')).toHaveTextContent('400 de 600 m');
  });

  it('lists the streets under their stage, says where each stage is and where the map is cut (design o-01)', async () => {
    // Act
    showMap();

    // Assert
    const first = await screen.findByText('Etapa 1 · En ejecución');
    expect(first.closest('section')).toContainElement(screen.getByTestId('mapa-calle-s1'));
    expect(screen.getByText('Etapa 2 · Por iniciar').closest('section')).toContainElement(screen.getByTestId('mapa-calle-s2'));
    expect(screen.getByTestId('mapa-capa-hoja')).toContainElement(screen.getByTestId('mapa-carrusel'));
    expect(screen.getByTestId('mapa-tarjeta-base')).toHaveTextContent(/Base.*67 %/);
    expect(screen.getByTestId('mapa-corte-pie')).toHaveTextContent('Corte: Hasta hoy');
  });

  it('on a wide board the filters float over the map and the panel goes to its right', async () => {
    // Arrange
    let report: (width: number) => void = () => undefined;
    vi.stubGlobal('ResizeObserver', class {
      constructor(private readonly onResize: ResizeObserverCallback) {}
      // Only the board's own observer: the canvas observes too, and the last one used to win under load.
      private board = false;
      observe(target: Element) { if ((target as HTMLElement).dataset.testid !== 'mapa-servicio') return; this.board = true; report = (width) => this.onResize([{ contentRect: { width } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
      disconnect() { if (this.board) report = () => undefined; }
    });
    showMap();
    await screen.findByTestId('mapa-lienzo');

    // Act: under load the board may observe again after this; a real observer reports then too.
    await waitFor(() => {
      act(() => report(1200));
      expect(screen.getByTestId('mapa-servicio')).toHaveAttribute('data-wide', 'true');
    });

    // Assert
    expect(screen.getByTestId('mapa-herramientas')).toHaveTextContent('Capas');
    expect(screen.getByTestId('mapa-panel')).toHaveAttribute('data-open', 'true');
    act(() => report(600));
    expect(screen.getByTestId('mapa-servicio')).toHaveAttribute('data-wide', 'false');
    vi.unstubAllGlobals();
  });

  it('José 20/11 (design mapa-v2): «Compartir avance» and «Pantalla completa» live in «Más»', async () => {
    // Arrange
    showMap();
    await screen.findByTestId('mapa-lienzo');
    // Act
    fireEvent.click(screen.getByTestId('mapa-mas'));
    // Assert
    expect(screen.getAllByRole('menuitem').slice(0, 2).map((item) => item.textContent)).toEqual(['Compartir avance', 'Pantalla completa']);
    fireEvent.click(screen.getByTestId('mapa-compartir'));
    expect(screen.getByTestId('mapa-compartir-panel')).toBeInTheDocument();
    expect(screen.getByTestId('mapa-panel')).toHaveAttribute('data-open', 'true');
  });

  it('on a phone the map takes the board and «Capas» opens the panel as a sheet over it', async () => {
    // Arrange
    showMap(undefined, { editMap: vi.fn<MapEditSend>() });
    await screen.findByTestId('mapa-lienzo');
    // With layers the peek opens with the map; its ✕ folds it to the card's two actions (José 28/11 and 30/12).
    expect(screen.getByTestId('mapa-carrusel')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('mapa-hoja-cerrar'));
    expect(screen.queryByTestId('mapa-carrusel')).toBeNull();
    expect(screen.queryByTestId('mapa-hoja-cerrar')).toBeNull();
    expect(screen.getByTestId('mapa-recorrer')).toHaveTextContent('Recorrer obra');
    expect(screen.getByTestId('capa-registrar')).toHaveTextContent('Registrar avance');
    // The grip grows it back to the peek
    fireEvent.click(screen.getByTestId('mapa-hoja-asa'));
    expect(screen.getByTestId('mapa-carrusel')).toBeInTheDocument();
    // Act
    fireEvent.click(screen.getByTestId('mapa-capas-abrir'));
    // Assert
    expect(screen.getByTestId('mapa-capas')).toBeInTheDocument();
    expect(screen.getByTestId('mapa-capas-abrir')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('mapa-hoja-cerrar'));
    expect(screen.queryByTestId('mapa-capas')).toBeNull();
    expect(screen.getByTestId('capa-registrar')).toBeInTheDocument();
  });

  it('who only looks: the X folds the peek to «Recorrer obra», with no «Registrar avance» (José 30/12)', async () => {
    showMap();
    await screen.findByTestId('mapa-lienzo');
    fireEvent.click(screen.getByTestId('mapa-hoja-cerrar'));
    expect(screen.getByTestId('mapa-recorrer')).toBeInTheDocument();
    expect(screen.queryByTestId('capa-registrar')).toBeNull();
  });

  it('on a phone «Capas y leyenda» is closed until its floating button opens it, legend inside (José 28/11)', async () => {
    showMap();
    await screen.findByTestId('mapa-lienzo');
    expect(screen.queryByTestId('mapa-capas')).toBeNull();
    expect(screen.queryByTestId('mapa-leyenda')).toBeNull();
    expect(screen.queryByTestId('mapa-trabajo')).toBeNull();
    fireEvent.click(screen.getByTestId('mapa-capas-abrir'));
    expect(screen.getByTestId('mapa-capas')).toBeInTheDocument();
    expect(screen.getByTestId('mapa-leyenda')).toHaveTextContent('Base');
    expect(screen.getByTestId('mapa-leyenda')).toHaveTextContent('Pendiente de ejecución');
  });

  it('shows the progress up to the day chosen and keeps the work picked', async () => {
    // Arrange
    const twoDays: WorkMap = {
      ...workMap,
      progress: [
        { streetId: 's1', workId: 'base', fromM: 0, toM: 100, date: '2026-11-01', rework: false },
        { streetId: 's1', workId: 'base', fromM: 100, toM: 400, date: '2026-11-02', rework: false },
      ],
    };
    askServer.mockResolvedValue({ ok: true, data: { map: twoDays } });
    showMap();
    // Act
    fireEvent.click(await screen.findByTestId('mapa-capas-abrir'));
    fireEvent.click(screen.getByTestId('mapa-trabajo'));
    fireEvent.click(screen.getByTestId('mapa-trabajo-base'));
    fireEvent.change(screen.getByTestId('mapa-corte'), { target: { value: '2026-11-01' } });
    // Assert
    expect(screen.getByTestId('mapa-calle-s1')).toHaveTextContent('0+100');
    expect(screen.getByTestId('mapa-trabajo')).toHaveTextContent('Base');
    expect(within(screen.getByTestId('mapa-corte')).getByRole('option', { name: 'Hasta el 1 nov' })).toBeInTheDocument();
  });

  it('offers no cut with a single worked day, which would change nothing', async () => {
    // Act
    showMap();
    // Assert
    await screen.findByTestId('mapa-lienzo');
    expect(screen.queryByTestId('mapa-corte')).not.toBeInTheDocument();
  });

  it('keeps Portal one tap away, in its own tab', async () => {
    showMap();
    fireEvent.click(await screen.findByTestId('mapa-mas'));
    const open = screen.getByTestId('mapa-abrir');
    expect(open).toHaveAttribute('href', `${url}/service/${serviceId}?section=map`);
    expect(open).toHaveAttribute('target', '_blank');
  });

  it('ma01 (José 28/11): one row of chips, the layer peek with ONE action, the rest in «Más», the map by layer', async () => {
    // Arrange
    const editMap: MapEditSend = vi.fn();
    showMap(undefined, { editMap });
    const canvas = await screen.findByTestId('mapa-lienzo');
    // Assert: no second row of filters, no legend, no pills at the foot
    for (const gone of ['mapa-corte', 'mapa-trabajo', 'mapa-leyenda', 'mapa-capas', 'mapa-editar-croquis', 'mapa-modo-avance', 'mapa-registrar-avance']) expect(screen.queryByTestId(gone)).toBeNull();
    expect(screen.getByTestId('capa-registrar')).toHaveTextContent('Registrar avance');
    // The peek: the carousel and the two actions only; the grip grows it to the streets.
    expect(screen.queryByTestId('capa-calle-s1')).toBeNull();
    expect(screen.queryByTestId('capa-ver-calles')).toBeNull();
    fireEvent.click(screen.getByTestId('mapa-hoja-asa'));
    expect(screen.getByTestId('capa-calle-s1')).toBeInTheDocument();
    expect(screen.getByTestId('capa-leyenda')).toHaveTextContent(/Hecho.*Pendiente de ejecución/);
    // The map: what the layer still has to build in the bright orange with its %, every street a neutral base, no grey dashes.
    expect(canvas.dataset.planned?.split(' ').every((color) => color === STREET_DEFINED_COLOR)).toBe(true);
    // …and the layer percent inside the street label, no loose badge (José 01/12)
    expect(canvas.dataset.labels).toBe('');
    expect(canvas.dataset.percents).toContain('%');
    expect(canvas.dataset.base).toContain('#64748b');
    // «Más» keeps what left the foot of the map
    fireEvent.click(screen.getByTestId('mapa-mas'));
    expect(screen.getByTestId('mapa-modo-avance')).toHaveTextContent('Modo avance');
    expect(screen.getByTestId('mapa-editar-croquis')).toHaveTextContent('Editar croquis');
  });

  it('lists each street with how far it went', async () => {
    showMap();
    const row = await screen.findByTestId('mapa-calle-s1');
    expect(within(row).getByText('Av. Los Olivos')).toBeInTheDocument();
    expect(row).toHaveTextContent('Base completa');
    expect(screen.getByTestId('mapa-calle-s2')).toHaveTextContent('Sin avance');
  });

  it('the work select narrows the map, and every work stays to pick (José 09/11: a select, not chips)', async () => {
    showMap();
    fireEvent.click(await screen.findByTestId('mapa-capas-abrir'));
    fireEvent.click(screen.getByTestId('mapa-trabajo'));
    fireEvent.click(screen.getByTestId('mapa-trabajo-asfalto'));
    // The picked work is the active layer too (ma01): closing «Capas» folds the card; the grip shows it.
    fireEvent.click(screen.getByTestId('mapa-capas-abrir'));
    fireEvent.click(screen.getByTestId('mapa-hoja-asa'));
    expect(screen.getByTestId('mapa-tarjeta-asfalto')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('mapa-tarjeta-asfalto')).toHaveTextContent('0 de 400 m');
    fireEvent.click(screen.getByTestId('mapa-capas-abrir'));
    fireEvent.click(screen.getByTestId('mapa-trabajo'));
    expect(within(screen.getByTestId('mapa-trabajo-lista')).getAllByRole('option')).toHaveLength(3);
    fireEvent.click(screen.getByTestId('mapa-trabajo-todos'));
    fireEvent.click(screen.getByTestId('mapa-capas-abrir'));
    fireEvent.click(screen.getByTestId('mapa-hoja-asa'));
    fireEvent.click(screen.getByTestId('mapa-tarjeta-base'));
    expect(screen.getByTestId('mapa-tarjeta-base')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('mapa-tarjeta-base')).toHaveTextContent('400 de 600 m');
  });

  it('a stage narrows the streets', async () => {
    showMap();
    fireEvent.click(await screen.findByTestId('mapa-capas-abrir'));
    fireEvent.click(screen.getByTestId('capas-etapa-e2'));
    expect(screen.queryByTestId('mapa-calle-s1')).not.toBeInTheDocument();
    expect(screen.getByTestId('mapa-calle-s2')).toBeInTheDocument();
  });

  it('a stage that lacks the chosen work does not leave an empty map', async () => {
    showMap();
    fireEvent.click(await screen.findByTestId('mapa-capas-abrir'));
    fireEvent.click(screen.getByTestId('mapa-trabajo'));
    fireEvent.click(screen.getByTestId('mapa-trabajo-asfalto'));
    fireEvent.click(screen.getByTestId('capas-etapa-e2'));
    expect(screen.getByTestId('mapa-calle-s2')).toBeInTheDocument();
  });

  it('goes full screen and comes back with Escape', async () => {
    showMap();
    fireEvent.click(await screen.findByTestId('mapa-mas'));
    fireEvent.click(screen.getByTestId('mapa-pantalla-completa'));
    expect(screen.getByTestId('mapa-servicio')).toHaveAttribute('data-expanded', 'true');
    fireEvent.click(screen.getByTestId('mapa-mas'));
    expect(screen.getByTestId('mapa-pantalla-completa')).toHaveTextContent('Salir de pantalla completa');
    expect(await screen.findByTestId('mapa-lienzo')).toHaveAttribute('data-expanded', 'true');
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(screen.getByTestId('mapa-servicio')).toHaveAttribute('data-expanded', 'false');
  });

  it('exports what the map shows to Google Earth, named after the service (design o-12)', async () => {
    // Arrange
    const saved: Blob[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => { saved.push(blob); return 'blob:kmz'; });
    URL.revokeObjectURL = vi.fn();
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    showMap();
    await screen.findByTestId('mapa-lienzo');
    if (!screen.queryByTestId('capas-etapa-e1')) fireEvent.click(screen.getByTestId('mapa-capas-abrir'));
    fireEvent.click(screen.getByTestId('capas-etapa-e1'));
    // Act
    fireEvent.click(screen.getByTestId('mapa-mas'));
    fireEvent.click(screen.getByTestId('mapa-exportar'));
    fireEvent.click(screen.getByTestId('mapa-descargar-kmz'));
    // Assert
    expect(screen.getByTestId('mapa-exportar-alcance')).toHaveTextContent('Etapa 1 · Hasta hoy');
    expect(saved[0]?.type).toBe('application/vnd.google-earth.kmz');
    const link = clicked.mock.instances[0] as unknown as HTMLAnchorElement;
    expect(link.download).toMatch(/^pavimentacion-los-olivos-\d{4}-\d{2}-\d{2}\.kmz$/);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:kmz');
    clicked.mockRestore();
  });

  it('copies the link the client opens, and the panel closes', async () => {
    // Arrange
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    showMap();
    await screen.findByTestId('mapa-lienzo');
    fireEvent.click(screen.getByTestId('mapa-mas'));
    fireEvent.click(screen.getByTestId('mapa-exportar'));
    // Act
    fireEvent.click(screen.getByTestId('mapa-copiar-enlace-visor'));
    // Assert
    await waitFor(() => expect(screen.getByTestId('mapa-copiar-enlace-visor')).toHaveTextContent('Enlace copiado'));
    expect(writeText).toHaveBeenCalledWith(`${url}/service/${serviceId}?section=map`);
    fireEvent.click(screen.getByTestId('mapa-exportar-cerrar'));
    expect(screen.queryByTestId('mapa-exportar-panel')).not.toBeInTheDocument();
  });

  it('shows the progress the units suggest, with a pin per unit (design o-07)', async () => {
    // Act
    showMap(undefined, { discharges });
    // Assert
    const canvas = await screen.findByTestId('mapa-lienzo');
    // Under every work the plates stay off the map (José 09/11); the paving work brings them.
    expect(canvas).toHaveAttribute('data-pins', '0');
    fireEvent.click(screen.getByTestId('mapa-capas-abrir'));
    fireEvent.click(screen.getByTestId('mapa-trabajo'));
    fireEvent.click(screen.getByTestId('mapa-trabajo-asfalto'));
    expect(screen.getByTestId('avance-listas')).toHaveTextContent('2 de 3 unidades ubicadas');
    expect(within(screen.getByTestId('tramo-sugerido-s1')).getByText('+60 m')).toBeInTheDocument();
    expect(screen.getByTestId('avance-progresivas')).toHaveTextContent('0+010 a 0+070');
    expect(screen.getByTestId('descarga-d')).toHaveTextContent('Fuera de la obra');
    expect(canvas).toHaveAttribute('data-pins', '3');
    expect(canvas).toHaveAttribute('data-stretches', '1');
    // Until Portal's tool is on, nothing pretends to register.
    expect(screen.queryByTestId('avance-confirmar')).not.toBeInTheDocument();
  });

  it('picks the work, adjusts the stretch and confirms it with the units that did it', async () => {
    // Arrange
    const send = vi.fn<ProgressSend>(async () => ({ ok: true, message: 'Avance registrado.' }));
    showMap(undefined, { discharges, send });
    await screen.findByTestId('mapa-lienzo');
    // Act: two works on that street, so nothing goes until one is picked.
    fireEvent.click(screen.getByTestId('avance-confirmar'));
    const missing = screen.getByTestId('avance-respuesta').textContent;
    fireEvent.click(screen.getByTestId('avance-trabajo-asfalto'));
    fireEvent.click(screen.getByTestId('avance-ajustar'));
    fireEvent.change(screen.getByTestId('avance-hasta'), { target: { value: '65' } });
    fireEvent.click(screen.getByTestId('avance-confirmar'));
    // Assert
    expect(missing).toBe('Elige el trabajo que se hizo en el tramo.');
    await waitFor(() => expect(screen.getByTestId('avance-respuesta')).toHaveTextContent('Avance registrado.'));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toMatchObject({ servicioId: serviceId, calleId: 's1', etiquetaId: 'asfalto', desdeM: 10, hastaM: 65, despachoIds: ['a', 'b'] });
    expect(screen.getByTestId('avance-confirmar')).toHaveTextContent('Confirmar avance (55 m)');
  });

  it('every member sees the suggestion, not only an admin (José 07/11: «todos pueden crear y actualizar»)', async () => {
    showMap(undefined, { discharges });
    expect(await screen.findByTestId('avance-sugerido')).toBeInTheDocument();
  });


  it('a service without streets shows how to start and where to draw them, to everyone (design o-10)', async () => {
    // Arrange
    askServer.mockResolvedValue({ ok: true, data: { map: null } });
    const drawUrl = 'https://portal.constroad.com/admin/service-management/6aedcc3a0c104549fea4aa30?tab=mapa';
    // Act
    showMap(undefined, { drawUrl });
    // Assert
    const card = await screen.findByTestId('mapa-primera-calle');
    expect(card).toHaveTextContent('Todavía no hay calles');
    expect(card).toHaveTextContent('Dibuja las calles');
    expect(screen.getByTestId('mapa-dibujar-portal')).toHaveAttribute('href', drawUrl);
    expect(screen.queryByTestId('mapa-vacio')).not.toBeInTheDocument();
  });

  /** José 19/11 (El Almirante): Portal showed 33 drawings and Lilachat «Todavía no hay calles». */
  it('a service with drawings and no streets shows the map with them, not how to start', async () => {
    // Arrange
    const marks = [{ id: 'm1', type: 'giba', shape: { kind: 'symbol', at: { lat: -12.05, lng: -77.03 } } }];
    askServer.mockResolvedValue({ ok: true, data: { map: { streets: [], scopes: [], progress: [], works: [], stages: [], marks } } });
    // Act
    showMap();
    // Assert
    expect(await screen.findByTestId('mapa-lienzo')).toHaveAttribute('data-marks', '1');
    expect(screen.queryByTestId('mapa-primera-calle')).not.toBeInTheDocument();
  });

  /** José 19/11: a list of the drawings and observations beside the map; a tap flies there and opens its card. */
  it('lists the drawings by type and the observations, and a tap flies the map to one', async () => {
    // Arrange
    const marks = [{ id: 'm1', type: 'otro', note: 'Parche 12', shape: { kind: 'symbol', at: { lat: -12.05, lng: -77.03 } } }, { id: 'm2', type: 'giba', shape: { kind: 'symbol', at: { lat: -12.051, lng: -77.03 } } }];
    const observations = [{ id: 'o1', text: 'Fisura', status: 'open', photos: [], point: { lat: -12.06, lng: -77.04 } }, { id: 'o2', text: 'Sin lugar', status: 'resolved', photos: [] }];
    askServer.mockResolvedValue({ ok: true, data: { map: { streets: [], scopes: [], progress: [], works: [], stages: [], marks, observations } } });
    showMap();
    // Act
    fireEvent.click(await screen.findByTestId('mapa-dibujo-m1'));
    // Assert
    const canvas = screen.getByTestId('mapa-lienzo');
    expect(canvas).toHaveAttribute('data-observations', '2');
    expect(canvas).toHaveAttribute('data-selected', 'mark:m1');
    expect(canvas).toHaveAttribute('data-focus', '-12.05,-77.03');
    expect(within(screen.getByTestId('mapa-observaciones')).getAllByRole('button').map((row) => row.textContent)).toEqual([expect.stringContaining('Fisura'), expect.stringContaining('Sin lugar')]);
    fireEvent.click(screen.getByTestId('mapa-observacion-o2'));
    expect(screen.getByTestId('tarjeta-observation-o2')).toHaveTextContent('Levantada');
  });

  it('a service without streets can start from a KMZ or KML (audit 08/11)', async () => {
    askServer.mockResolvedValue({ ok: true, data: { map: null } });
    showMap(undefined, { editMap: vi.fn(), uploadTrace: vi.fn() });
    await screen.findByTestId('mapa-primera-calle');
    expect(screen.getByTestId('importar-trazado')).toBeInTheDocument();
  });

  it('without the Portal page there is no button that leads nowhere', async () => {
    askServer.mockResolvedValue({ ok: true, data: { map: null } });
    showMap(undefined, { drawUrl: null });
    expect(await screen.findByTestId('mapa-primera-calle')).toHaveTextContent('Todavía no hay calles');
    expect(screen.queryByTestId('mapa-dibujar-portal')).not.toBeInTheDocument();
  });

  it('a link that fails says so and can be tried again', async () => {
    const map = vi.fn().mockResolvedValueOnce({ ok: false, message: 'No se pudo abrir el mapa.' }).mockResolvedValueOnce({ ok: true, url });
    showMap(map);
    expect(await screen.findByTestId('mapa-fallo')).toHaveTextContent('No se pudo abrir el mapa.');
    fireEvent.click(screen.getByTestId('mapa-reintentar'));
    expect(await screen.findByTestId('mapa-lienzo')).toBeInTheDocument();
    expect(map).toHaveBeenCalledTimes(2);
  });

  it('when Portal does not answer it still offers its page', async () => {
    askServer.mockResolvedValue({ ok: false, status: 502, message: 'No se pudo cargar el mapa. Prueba de nuevo.' });
    showMap();
    expect(await screen.findByTestId('mapa-fallo')).toHaveTextContent('No se pudo cargar el mapa');
    expect(screen.getByTestId('mapa-abrir')).toHaveAttribute('href', `${url}/service/${serviceId}?section=map`);
    await waitFor(() => expect(askServer).toHaveBeenCalledTimes(1));
  });

  it('draws the first street: taps, name, length, and «Guardar calle» reloads the map (design o-02)', async () => {
    // Arrange
    askServer.mockResolvedValueOnce({ ok: true, data: { map: null } }).mockResolvedValue({ ok: true, data: { map: workMap } });
    const drawStreet = vi.fn<StreetSend>(async () => ({ ok: true, message: 'Calle guardada.' }));
    taps.count = 0;
    showMap(undefined, { drawStreet });
    fireEvent.click(await screen.findByTestId('mapa-dibujar-calle'));
    fireEvent.click(await screen.findByTestId('editor-modo-hand'));
    // Act
    fireEvent.click(await screen.findByTestId('mapa-tocar'));
    fireEvent.click(screen.getByTestId('editor-calle-guardar'));
    expect(screen.getByTestId('editor-calle-error')).toHaveTextContent('Toca el inicio y el fin');
    fireEvent.click(screen.getByTestId('mapa-tocar'));
    // «A mano» may take the tapped road's name (José 27/11): an emptied name still stops the save.
    fireEvent.change(screen.getByTestId('editor-calle-nombre'), { target: { value: '' } });
    fireEvent.click(screen.getByTestId('editor-calle-guardar'));
    expect(screen.getByTestId('editor-calle-error')).toHaveTextContent('Ponle nombre a la calle');
    fireEvent.change(screen.getByTestId('editor-calle-nombre'), { target: { value: 'Jr. Los Pinos' } });
    fireEvent.change(screen.getByTestId('editor-calle-ancho'), { target: { value: '6' } });
    // Assert
    expect(screen.getByTestId('editor-calle-largo')).toHaveTextContent('100 m');
    expect(screen.getByTestId('mapa-lienzo')).toHaveAttribute('data-stretches', '1');
    fireEvent.click(screen.getByTestId('editor-calle-guardar'));
    await waitFor(() => expect(drawStreet).toHaveBeenCalledTimes(1));
    const [draft, entryId] = drawStreet.mock.calls[0]!;
    expect(draft).toMatchObject({ name: 'Jr. Los Pinos', widthM: 6 });
    expect(draft.points).toHaveLength(2);
    expect(entryId).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByTestId('mapa-carrusel')).toBeInTheDocument();
    expect(screen.queryByTestId('editor-calle')).not.toBeInTheDocument();
    // The editor closed saying nothing (tutorial recording 08/11): the answer now stays over the map.
    expect(screen.getByTestId('mapa-aviso')).toHaveTextContent('Calle guardada.');
  });

  it('anyone deletes a street after confirming it, and the map is asked again (José 07/11)', async () => {
    // Arrange
    askServer.mockResolvedValue({ ok: true, data: { map: workMap } });
    const deleteStreet = vi.fn<StreetDeleteSend>(async () => ({ ok: true, message: 'Calle borrada. Un admin puede restaurarla.' }));
    showMap(undefined, { deleteStreet });
    const asked = askServer.mock.calls.length;
    // Act
    fireEvent.click(await screen.findByTestId('borrar-calle-s2'));
    // Assert
    expect(screen.getByTestId('confirmar-borrar-s2')).toHaveTextContent('¿Borrar «Jr. Las Dalias»?');
    expect(screen.getByTestId('confirmar-borrar-s2')).toHaveTextContent('Un admin puede restaurarla.');
    expect(deleteStreet).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('borrar-calle-si-s2'));
    await waitFor(() => expect(deleteStreet).toHaveBeenCalledWith('s2'));
    await waitFor(() => expect(askServer.mock.calls.length).toBeGreaterThan(asked));
  });

  it('a street with progress stays, with Portal\'s words under the question', async () => {
    askServer.mockResolvedValue({ ok: true, data: { map: workMap } });
    const deleteStreet = vi.fn<StreetDeleteSend>(async () => ({ ok: false, message: 'La calle tiene avance registrado.' }));
    showMap(undefined, { deleteStreet });
    fireEvent.click(await screen.findByTestId('borrar-calle-s1'));
    fireEvent.click(screen.getByTestId('borrar-calle-si-s1'));
    expect(await screen.findByRole('alert')).toHaveTextContent('La calle tiene avance registrado.');
    expect(screen.getByTestId('mapa-calle-s1')).toBeInTheDocument();
  });

  it('«Registrar avance» on the map asks which street and opens its form there (design o-01)', async () => {
    const editMap: MapEditSend = vi.fn();
    showMap(undefined, { editMap });
    // José 28/11 (ma01): ONE «Registrar avance de <capa>» in the layer's sheet; nothing at the foot.
    expect(screen.queryByTestId('mapa-registrar-avance')).toBeNull();
    fireEvent.click(await screen.findByTestId('capa-registrar'));
    expect(screen.getByTestId('avance-elegir-calle')).toHaveTextContent('¿En qué calle?');
    fireEvent.click(screen.getByTestId('avance-calle-s2'));
    expect(await screen.findByTestId('avance-manual')).toBeInTheDocument();
    expect(screen.queryByTestId('avance-elegir-calle')).toBeNull();
  });

  it('without the map tools there is no «Registrar avance»', async () => {
    showMap();
    await screen.findByTestId('mapa-servicio');
    expect(screen.queryByTestId('mapa-registrar-avance')).toBeNull();
    expect(screen.queryByTestId('capa-registrar')).toBeNull();
  });

  it('without a sender there is no delete button', async () => {
    askServer.mockResolvedValue({ ok: true, data: { map: workMap } });
    showMap();
    await screen.findByTestId('mapa-calle-s1');
    expect(screen.queryByTestId('borrar-calle-s1')).not.toBeInTheDocument();
  });

  it('«Tocar la calle»: a tap brings the street named, two more keep only the stretch of work (audit 07/11)', async () => {
    // Arrange
    askServer.mockResolvedValue({ ok: true, data: { map: workMap } });
    const drawStreet = vi.fn<StreetSend>(async () => ({ ok: true, message: 'Calle guardada.' }));
    taps.count = 1;
    showMap(undefined, { drawStreet });
    fireEvent.click(await screen.findByTestId('mapa-mas'));
    fireEvent.click(screen.getByTestId('mapa-nueva-calle'));
    // Act
    fireEvent.click(await screen.findByTestId('mapa-tocar'));
    // Assert
    expect(screen.getByTestId('editor-calle-nombre')).toHaveValue('Jr. Los Pinos');
    expect(screen.getByTestId('editor-calle-largo')).toHaveTextContent('500 m');
    expect(screen.getByTestId('editor-calle-ayuda')).toHaveTextContent('Arrastra los extremos para recortar');
    fireEvent.click(screen.getByTestId('mapa-tocar'));
    fireEvent.click(screen.getByTestId('mapa-tocar'));
    expect(screen.getByTestId('editor-calle-largo')).toHaveTextContent('100 m');
    expect(screen.getByTestId('editor-calle-extremos')).toHaveTextContent('Inicio 0+000 · Fin 0+100');
    expect(screen.queryByTestId('editor-calle-area')).toBeNull();
    fireEvent.change(screen.getByTestId('editor-calle-ancho'), { target: { value: '6' } });
    expect(screen.getByTestId('editor-calle-area')).toHaveTextContent('600 m²');
    fireEvent.click(screen.getByTestId('editor-calle-guardar'));
    await waitFor(() => expect(drawStreet).toHaveBeenCalledTimes(1));
    expect(drawStreet.mock.calls[0]![0]).toMatchObject({ name: 'Jr. Los Pinos', mode: 'street' });
  });

  it('«Deshacer» takes back a tap, and a refusal from Portal stays in the editor with its words', async () => {
    askServer.mockResolvedValue({ ok: true, data: { map: workMap } });
    const drawStreet = vi.fn<StreetSend>(async () => ({ ok: false, message: 'Ese trazo deja fuera un avance aprobado.' }));
    showMap(undefined, { drawStreet });
    fireEvent.click(await screen.findByTestId('mapa-mas'));
    fireEvent.click(screen.getByTestId('mapa-nueva-calle'));
    fireEvent.click(await screen.findByTestId('editor-modo-hand'));
    fireEvent.click(await screen.findByTestId('mapa-tocar'));
    fireEvent.click(screen.getByTestId('mapa-tocar'));
    fireEvent.click(screen.getByTestId('mapa-tocar'));
    fireEvent.click(screen.getByTestId('editor-calle-deshacer'));
    expect(screen.getByTestId('editor-calle-puntos')).toHaveTextContent('2 puntos');
    fireEvent.change(screen.getByTestId('editor-calle-nombre'), { target: { value: 'Calle Lima' } });
    fireEvent.click(screen.getByTestId('editor-calle-guardar'));
    expect(await screen.findByTestId('editor-calle-error')).toHaveTextContent('Ese trazo deja fuera un avance aprobado.');
    expect(screen.getByTestId('editor-calle')).toBeInTheDocument();
  });

  it('«Fotos» shows a marker per spot of the street, and a marker opens its photos (José 08/11)', async () => {
    const photo = (id: string, meters: number, plate?: string): MapPhoto => ({ id, ...onStreet(meters), at: '2026-11-07T14:00:00.000Z', kind: 'photo', url: `https://lila.test/${id}.jpg`, thumbnailUrl: `https://lila.test/${id}-t.jpg`, reportType: 'CTL-PIS', ...(plate ? { plate } : {}) });
    showMap(undefined, { mapPhotos: [photo('f1', 40, 'QAP-101'), photo('f2', 45), photo('f3', 300)] });
    fireEvent.click(await screen.findByTestId('mapa-capas-abrir'));
    fireEvent.click(screen.getByTestId('capa-fotos'));
    expect(screen.getByTestId('capa-fotos')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('mapa-lienzo').dataset.pins).toBe('2');
    fireEvent.click(screen.getByTestId('lienzo-pin-fotos-s1-43'));
    expect(await screen.findByTestId('visor-fotos')).toBeInTheDocument();
    expect(screen.getByTestId('visor-fotos')).toHaveTextContent('Control de pista · QAP-101 · Av. Los Olivos · 0+043');
  });

  it('without placed photos there is no «Fotos» switch', async () => {
    showMap();
    await screen.findByTestId('mapa-lienzo');
    expect(screen.queryByTestId('capa-fotos')).toBeNull();
  });
  it('«+ Etapa» opens the stages; the picked tramo has «Editar», and «+ Nuevo tramo» ends its list (José 30/12)', async () => {
    // Arrange
    // Etapa 1 holds both streets: the tramo select shows once it is picked (Portal's design).
    askServer.mockResolvedValue({ ok: true, data: { map: { ...workMap, scopes: workMap.scopes.map((scope) => ({ ...scope, stageId: 'e1' })) } } });
    const drawStreet = vi.fn<StreetSend>(async () => ({ ok: true, message: 'Tramo actualizado. Ya se ve así en el mapa.' }));
    showMap(undefined, { drawStreet, editMap: vi.fn<MapEditSend>() });
    await screen.findByTestId('mapa-lienzo');
    fireEvent.click(screen.getByTestId('capas-etapa-e1'));
    // Act: pick a tramo, then «Editar»
    expect(screen.queryByTestId('mapa-tramo-editar')).toBeNull();
    fireEvent.click(screen.getByTestId('mapa-tramo'));
    fireEvent.click(screen.getByTestId('mapa-tramo-s1'));
    fireEvent.click(screen.getByTestId('mapa-tramo-editar'));
    // Assert: the editor opens with the tramo as it is
    expect(await screen.findByTestId('editor-calle')).toHaveTextContent('Editar Av. Los Olivos');
    expect(screen.getByTestId('editor-calle-nombre')).toHaveValue('Av. Los Olivos');
    fireEvent.click(screen.getByTestId('editor-calle-guardar'));
    expect(screen.getByTestId('editor-calle-error')).toHaveTextContent('No cambiaste nada del tramo.');
    fireEvent.change(screen.getByTestId('editor-calle-nombre'), { target: { value: 'Av. Los Olivos Norte' } });
    fireEvent.click(screen.getByTestId('editor-calle-guardar'));
    await waitFor(() => expect(drawStreet).toHaveBeenCalledTimes(1));
    expect(drawStreet.mock.calls[0]![0]).toMatchObject({ name: 'Av. Los Olivos Norte', editing: { streetId: 's1', name: 'Av. Los Olivos' } });
    // Act: back on the board Etapa 1 is still picked; «+ Nuevo tramo» at the end of the list opens the editor empty
    fireEvent.click(await screen.findByTestId('mapa-tramo'));
    fireEvent.click(screen.getByTestId('mapa-tramo-nuevo'));
    expect(await screen.findByTestId('editor-calle-nombre')).toHaveValue('');
    // The stage picked over the map comes chosen (prototype: «+ Nuevo tramo en Etapa 1»)
    expect(screen.getByTestId('editor-calle-etapa')).toHaveValue('e1');
    fireEvent.click(screen.getByTestId('editor-calle-cancelar'));
    // Act: «+ Etapa»
    fireEvent.click(await screen.findByTestId('mapa-etapa-nueva'));
    // Assert: the stages' panel, where a stage is created, renamed or deleted
    expect(await screen.findByTestId('etapa-e1')).toBeInTheDocument();
  });
  it('«Editar mapa» puts the drawing tools in one bar: a giba where she taps, «Deshacer», and «Quitar» a street (José 30/12)', async () => {
    // Arrange
    taps.count = 0;
    const editMap = vi.fn<MapEditSend>(async () => ({ ok: true, message: 'Listo.' }));
    const deleteStreet = vi.fn<StreetDeleteSend>(async () => ({ ok: true, message: 'Calle borrada.' }));
    showMap(undefined, { editMap, deleteStreet });
    await screen.findByTestId('mapa-lienzo');
    // Act: «⋯» → «Editar mapa»
    fireEvent.click(screen.getByTestId('mapa-mas'));
    fireEvent.click(screen.getByTestId('mapa-editar'));
    // Assert: the bar replaces the map's own tools, with nothing in hand
    expect(screen.queryByTestId('mapa-mas')).toBeNull();
    expect(screen.getByTestId('mapa-editar-herramientas')).toHaveTextContent('GibaBuzónPosteBocacalleSardinelEtapaQuitar');
    expect(screen.getByTestId('mapa-editar-pista')).toHaveTextContent('Elige qué agregar o toca algo del mapa para verlo.');
    expect(screen.getByTestId('mapa-editar-deshacer')).toBeDisabled();
    // Act: a giba where she taps
    fireEvent.click(screen.getByTestId('mapa-herramienta-giba'));
    expect(screen.getByTestId('mapa-editar-pista')).toHaveTextContent('Toca el mapa donde está la giba, o usa tu punto azul.');
    fireEvent.click(screen.getByTestId('mapa-tocar'));
    // Assert
    // The board also reads its lists through the same door: the mark is the one write.
    await waitFor(() => expect(editMap.mock.calls.map(([request]) => request.kind)).toContain('work_mark'));
    const mark = editMap.mock.calls.find(([request]) => request.kind === 'work_mark')![0] as { kind: string; type: string; entry_id: string; point: { lat: number } };
    expect(mark).toMatchObject({ kind: 'work_mark', type: 'giba', point: { lat: -12 } });
    expect(screen.getByTestId('mapa-editar-aviso')).toHaveTextContent('Giba agregada · arriba puedes deshacer');
    // Act: «Deshacer» takes it off again
    fireEvent.click(screen.getByTestId('mapa-editar-deshacer'));
    await waitFor(() => expect(editMap.mock.calls.map(([request]) => request.kind)).toContain('work_mark_delete'));
    expect(editMap.mock.calls.find(([request]) => request.kind === 'work_mark_delete')![0]).toMatchObject({ mark_id: mark.entry_id });
    // Act: «Quitar» on Av. Los Olivos asks first
    fireEvent.click(screen.getByTestId('mapa-herramienta-quitar'));
    fireEvent.click(screen.getByTestId('mapa-tocar'));
    expect(screen.getByTestId('mapa-editar-quitar-pregunta')).toHaveTextContent('¿Quitar Av. Los Olivos del proyecto?');
    fireEvent.click(screen.getByTestId('mapa-editar-quitar-si'));
    await waitFor(() => expect(deleteStreet).toHaveBeenCalledWith('s1'));
    // Act: «Listo» gives the map its tools back
    fireEvent.click(screen.getByTestId('mapa-editar-listo'));
    expect(screen.queryByTestId('mapa-editar-herramientas')).toBeNull();
    expect(screen.getByTestId('mapa-mas')).toBeInTheDocument();
  });
});
