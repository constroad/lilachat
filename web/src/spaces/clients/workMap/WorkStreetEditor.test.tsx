import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STREET_LINK_TEXTS, type RoadProbe, type WorkMapView } from '@lilachat/shared';
import type { StreetSend } from './workProgressSender';
import { WorkStreetEditor } from './WorkStreetEditor';

type CanvasProps = { view: WorkMapView; focus?: { lat: number; lng: number } | null; frame?: unknown; pins?: unknown[]; handles?: Array<{ label: string }>; onTap?: (point: unknown, roads: unknown) => void; onHandleDrop?: (handle: 'start' | 'end', point: unknown) => void; probe?: RoadProbe | null };
vi.mock('./WorkMapCanvas', () => ({
  default: (props: CanvasProps) => (
    <div data-testid="mapa-lienzo" data-focus={props.focus ? `${props.focus.lat},${props.focus.lng}` : ''} data-pins={props.pins?.length ?? 0} data-handles={(props.handles ?? []).map((one) => one.label).join(',')} data-frame={props.frame ? JSON.stringify(props.frame) : ''}>
      <button type="button" data-testid="lienzo-tocar-calle" onClick={() => props.onTap?.(east(100), roadsAt(100))} />
      <button type="button" data-testid="lienzo-soltar-fin" onClick={() => props.onHandleDrop?.('end', east(400))} />
      <button type="button" data-testid="lienzo-leer-calles" data-probe={props.probe?.points.length ?? 0} onClick={() => props.probe?.onRoads(props.probe.points.map((point) => roadsAt((point.lng + 77) * M_PER_DEG_LNG)))} />
    </div>
  ),
}));

/** «Caminar con GPS» (design o-13, step 3, José 07/11) on the web. */
const M_PER_DEG_LNG = 111_195 * Math.cos((12 * Math.PI) / 180);
const east = (meters: number) => ({ lat: -12, lng: -77 + meters / M_PER_DEG_LNG });
const road = (name?: string) => ({ properties: { class: 'minor', ...(name ? { name } : {}) }, geometry: { type: 'LineString', coordinates: [[east(0).lng, -12], [east(500).lng, -12]] } });
const roadsAt = (meters: number) => ({ underFinger: [road()], nearby: [road('Jr. Los Pinos')], tap: east(meters) });
type Report = (position: { coords: { latitude: number; longitude: number; accuracy: number } }) => void;
let report: Report = () => undefined;
const clearWatch = vi.fn();

beforeEach(() => {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { watchPosition: vi.fn((success: Report) => { report = success; return 7; }), clearWatch },
  });
});
afterEach(() => clearWatch.mockClear());

const walkTo = (meters: number) => act(() => report({ coords: { latitude: -12, longitude: -77 + meters / M_PER_DEG_LNG, accuracy: 4 } }));

describe('WorkStreetEditor, walking with GPS', () => {
  it('walks the street and saves the walked line', async () => {
    // Arrange
    const send = vi.fn<StreetSend>(async () => ({ ok: true, message: 'Calle guardada.' }));
    render(<WorkStreetEditor title="Obra" map={null} send={send} onClose={vi.fn()} onSaved={vi.fn()} />);
    // Act
    fireEvent.click(screen.getByTestId('editor-modo-gps'));
    expect(screen.getByTestId('editor-calle-ayuda')).toHaveTextContent('Toca «Empezar» y camina por el eje de la calle.');
    fireEvent.click(screen.getByTestId('editor-gps-empezar'));
    walkTo(0);
    walkTo(60);
    walkTo(120);
    expect(screen.getByTestId('editor-calle-ayuda')).toHaveTextContent('Caminando · 120 m · GPS ±4 m');
    fireEvent.click(screen.getByTestId('editor-gps-terminar'));
    fireEvent.change(screen.getByTestId('editor-calle-nombre'), { target: { value: 'Jr. Caminado' } });
    fireEvent.click(screen.getByTestId('editor-calle-guardar'));
    // Assert
    expect(clearWatch).toHaveBeenCalledWith(7);
    expect(screen.getByTestId('editor-calle-largo')).toHaveTextContent('120 m');
    expect((await screen.findByTestId('mapa-lienzo')).dataset.pins).toBe('2');
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(send.mock.calls[0]![0]).toMatchObject({ name: 'Jr. Caminado', mode: 'gps' });
  });

  it('a typed length travels with the street (José 27/11)', async () => {
    // Arrange
    const send = vi.fn<StreetSend>(async () => ({ ok: true, message: 'Calle guardada.' }));
    render(<WorkStreetEditor title="Obra" map={null} send={send} onClose={vi.fn()} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByTestId('editor-modo-gps'));
    fireEvent.click(screen.getByTestId('editor-gps-empezar'));
    walkTo(0);
    walkTo(60);
    fireEvent.click(screen.getByTestId('editor-gps-terminar'));
    // Act
    fireEvent.change(screen.getByTestId('editor-calle-nombre'), { target: { value: 'Jr. Lima' } });
    fireEvent.change(screen.getByTestId('editor-calle-largo-escrito'), { target: { value: '7.25' } });
    fireEvent.click(screen.getByTestId('editor-calle-guardar'));
    // Assert
    expect(screen.getByTestId('editor-calle-largo')).toHaveTextContent('60 m');
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(send.mock.calls[0]![0]).toMatchObject({ name: 'Jr. Lima', lengthM: 7.25 });
  });

  it('«Deshacer» takes back the last stretch walked, not the whole walk (audit 08/11 item 12)', async () => {
    render(<WorkStreetEditor title="Obra" map={null} send={vi.fn()} onClose={vi.fn()} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByTestId('editor-modo-gps'));
    fireEvent.click(screen.getByTestId('editor-gps-empezar'));
    walkTo(0);
    walkTo(30);
    walkTo(60);
    expect((await screen.findByTestId('mapa-lienzo')).dataset.pins).toBe('3');
    fireEvent.click(screen.getByTestId('editor-calle-deshacer'));
    expect(screen.getByTestId('editor-calle-largo')).toHaveTextContent('30 m');
    expect(screen.getByTestId('editor-gps-terminar')).toBeTruthy();
  });

  it('«Pausa» stops drawing until «Seguir», and the hint says so', () => {
    render(<WorkStreetEditor title="Obra" map={null} send={vi.fn()} onClose={vi.fn()} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByTestId('editor-modo-gps'));
    fireEvent.click(screen.getByTestId('editor-gps-empezar'));
    walkTo(0);
    walkTo(40);
    fireEvent.click(screen.getByTestId('editor-gps-pausa'));
    walkTo(90);
    expect(screen.getByTestId('editor-calle-ayuda')).toHaveTextContent('En pausa · 40 m caminados.');
    expect(screen.getByTestId('editor-calle-largo')).toHaveTextContent('40 m');
    fireEvent.click(screen.getByTestId('editor-gps-seguir'));
    walkTo(100);
    expect(screen.getByTestId('editor-calle-largo')).toHaveTextContent('100 m');
  });

  it('a browser without location says so', () => {
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: undefined });
    render(<WorkStreetEditor title="Obra" map={null} send={vi.fn()} onClose={vi.fn()} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByTestId('editor-modo-gps'));
    fireEvent.click(screen.getByTestId('editor-gps-empezar'));
    expect(screen.getByTestId('editor-calle-ayuda')).toHaveTextContent('El navegador no deja usar tu ubicación');
  });
});

describe('WorkStreetEditor, what the audit of 08/11 found', () => {
  const walked = () => {
    fireEvent.click(screen.getByTestId('editor-modo-gps'));
    fireEvent.click(screen.getByTestId('editor-gps-empezar'));
    walkTo(0);
    walkTo(80);
    fireEvent.click(screen.getByTestId('editor-gps-terminar'));
  };

  it('switching the way to draw asks before erasing what was walked', () => {
    render(<WorkStreetEditor title="Obra" map={null} send={vi.fn()} onClose={vi.fn()} onSaved={vi.fn()} />);
    walked();
    fireEvent.click(screen.getByTestId('editor-modo-hand'));
    expect(screen.getByTestId('editor-calle-cambiar-modo')).toHaveTextContent('Cambiar de forma borra lo que marcaste (80 m). ¿Cambiar igual?');
    fireEvent.click(screen.getByTestId('editor-calle-cambiar-no'));
    expect(screen.getByTestId('editor-calle-largo')).toHaveTextContent('80 m');
    fireEvent.click(screen.getByTestId('editor-modo-hand'));
    fireEvent.click(screen.getByTestId('editor-calle-cambiar-si'));
    expect(screen.getByTestId('editor-calle-largo')).toHaveTextContent('0 m');
  });

  it('the stage is chosen with the street and travels with it', async () => {
    const send = vi.fn<StreetSend>(async () => ({ ok: true, message: 'Calle guardada.' }));
    const map = { streets: [], scopes: [], progress: [], works: [], stages: [{ id: 'e2', name: 'Etapa 2' }] };
    render(<WorkStreetEditor title="Obra" map={map} send={send} onClose={vi.fn()} onSaved={vi.fn()} />);
    walked();
    fireEvent.change(screen.getByTestId('editor-calle-nombre'), { target: { value: 'Psje. Sol' } });
    fireEvent.change(screen.getByTestId('editor-calle-etapa'), { target: { value: 'e2' } });
    fireEvent.click(screen.getByTestId('editor-calle-guardar'));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(send.mock.calls[0]![0]).toMatchObject({ name: 'Psje. Sol', stageId: 'e2' });
  });

  it('without stages there is no stage field', () => {
    render(<WorkStreetEditor title="Obra" map={null} send={vi.fn()} onClose={vi.fn()} onSaved={vi.fn()} />);
    expect(screen.queryByTestId('editor-calle-etapa')).toBeNull();
  });
});

describe('WorkStreetEditor, trimming the picked street (José 08/11)', () => {
  it('the ends of the street drag, and «−10 m» / «+10 m» fine-tune the end', async () => {
    render(<WorkStreetEditor title="Obra" map={null} send={vi.fn()} onClose={vi.fn()} onSaved={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('lienzo-tocar-calle'));
    expect(screen.getByTestId('mapa-lienzo').dataset.handles).toBe('0+000,0+500');
    expect(screen.getByTestId('mapa-lienzo').dataset.pins).toBe('0');
    // The whole street is framed, so both ends are on screen to drag (tutorial rehearsal 08/11).
    expect(JSON.parse(screen.getByTestId('mapa-lienzo').dataset.frame ?? 'null')).toEqual([[east(0).lng, -12], [east(500).lng, -12]]);
    // With a street drawn the search steps aside: on a phone the map had shrunk to a strip (APK E2E 08/11).
    expect(screen.queryByTestId('editor-buscar-lugar')).toBeNull();
    fireEvent.click(screen.getByTestId('lienzo-soltar-fin'));
    expect(screen.getByTestId('editor-calle-largo')).toHaveTextContent('400 m');
    expect(screen.getByTestId('mapa-lienzo').dataset.handles).toBe('0+000,0+400');
    fireEvent.click(screen.getByTestId('editor-fin-mas'));
    expect(screen.getByTestId('editor-calle-largo')).toHaveTextContent('410 m');
    fireEvent.click(screen.getByTestId('editor-inicio-mas'));
    expect(screen.getByTestId('editor-calle-largo')).toHaveTextContent('400 m');
  });

  it('without a street picked there is nothing to trim', () => {
    render(<WorkStreetEditor title="Obra" map={null} send={vi.fn()} onClose={vi.fn()} onSaved={vi.fn()} />);
    expect(screen.queryByTestId('editor-extremos')).toBeNull();
  });
});

describe('WorkStreetEditor, finding the place first (José 08/11)', () => {
  it('a pasted «lat,lng» takes the map there without asking the server', async () => {
    const findPlace = vi.fn();
    render(<WorkStreetEditor title="Obra" map={null} send={vi.fn()} onClose={vi.fn()} onSaved={vi.fn()} findPlace={findPlace} />);
    fireEvent.change(screen.getByTestId('editor-buscar-lugar'), { target: { value: '-12.0464, -77.0429' } });
    fireEvent.click(screen.getByTestId('editor-buscar-ir'));
    await waitFor(() => expect(screen.getByTestId('mapa-lienzo').dataset.focus).toBe('-12.0464,-77.0429'));
    expect(findPlace).not.toHaveBeenCalled();
  });

  it('a name lists what the server found, and a pick takes the map there', async () => {
    const findPlace = vi.fn(async () => ({ ok: true as const, results: [{ name: 'Plaza Dos de Mayo, Lima', lat: -12.0464, lng: -77.0429 }, { name: 'Dos de Mayo, Callao', lat: -12.06, lng: -77.14 }] }));
    render(<WorkStreetEditor title="Obra" map={null} send={vi.fn()} onClose={vi.fn()} onSaved={vi.fn()} findPlace={findPlace} />);
    fireEvent.change(screen.getByTestId('editor-buscar-lugar'), { target: { value: 'Plaza Dos de Mayo' } });
    fireEvent.submit(screen.getByTestId('editor-buscar'));
    fireEvent.click(await screen.findByTestId('editor-lugar-1'));
    expect(screen.getByTestId('mapa-lienzo').dataset.focus).toBe('-12.06,-77.14');
    expect(screen.queryByTestId('editor-lugar-0')).toBeNull();
  });

  it('nothing found says so under the box', async () => {
    const findPlace = vi.fn(async () => ({ ok: false as const, message: 'No encontramos ese lugar.' }));
    render(<WorkStreetEditor title="Obra" map={null} send={vi.fn()} onClose={vi.fn()} onSaved={vi.fn()} findPlace={findPlace} />);
    fireEvent.change(screen.getByTestId('editor-buscar-lugar'), { target: { value: 'Calle perdida' } });
    fireEvent.click(screen.getByTestId('editor-buscar-ir'));
    expect(await screen.findByTestId('editor-buscar-error')).toHaveTextContent('No encontramos ese lugar.');
  });
});

describe('«Pegar enlaces de Google Maps» (prototype «Nuevo tramo», José 30/12)', () => {
  const longLink = (meters: number) => `https://www.google.com/maps/@${east(meters).lat},${east(meters).lng},18z`;

  it('two links frame the map, and the roads under them give the map street between both', async () => {
    // Arrange
    const send = vi.fn<StreetSend>(async () => ({ ok: true, message: 'Calle guardada.' }));
    const ask = vi.fn(async () => ({ ok: true as const, results: [{ name: 'Fin', ...east(320) }] }));
    render(<WorkStreetEditor title="Obra" map={null} send={send} onClose={vi.fn()} onSaved={vi.fn()} findPlace={ask} />);
    // Act
    fireEvent.click(screen.getByTestId('editor-enlaces-abrir'));
    fireEvent.change(screen.getByTestId('editor-enlace-inicio'), { target: { value: longLink(100) } });
    fireEvent.change(screen.getByTestId('editor-enlace-fin'), { target: { value: 'https://maps.app.goo.gl/Fin123' } });
    fireEvent.click(screen.getByTestId('editor-enlaces-ubicar'));
    await waitFor(() => expect(screen.getByTestId('lienzo-leer-calles')).toHaveAttribute('data-probe', '2'));
    fireEvent.click(screen.getByTestId('lienzo-leer-calles'));
    // Assert
    expect(ask).toHaveBeenCalledWith('https://maps.app.goo.gl/Fin123');
    expect(screen.getByTestId('editor-enlaces-nota')).toHaveTextContent(STREET_LINK_TEXTS.followed);
    expect(screen.getByTestId('editor-calle-nombre')).toHaveValue('Jr. Los Pinos');
    expect(screen.queryByTestId('editor-enlaces')).toBeNull();
    expect(screen.getByTestId('mapa-lienzo').getAttribute('data-frame')).not.toBe('');
    fireEvent.change(screen.getByTestId('editor-calle-ancho'), { target: { value: '6' } });
    fireEvent.click(screen.getByTestId('editor-calle-guardar'));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(send.mock.calls[0]![0]).toMatchObject({ mode: 'street', name: 'Jr. Los Pinos' });
  });

  it('says which link is wrong, and two links on one spot', async () => {
    // Arrange
    render(<WorkStreetEditor title="Obra" map={null} send={vi.fn<StreetSend>()} onClose={vi.fn()} onSaved={vi.fn()} findPlace={vi.fn()} />);
    fireEvent.click(screen.getByTestId('editor-enlaces-abrir'));
    // Act
    fireEvent.change(screen.getByTestId('editor-enlace-inicio'), { target: { value: 'Jr. Lampa' } });
    fireEvent.change(screen.getByTestId('editor-enlace-fin'), { target: { value: longLink(320) } });
    fireEvent.click(screen.getByTestId('editor-enlaces-ubicar'));
    // Assert
    expect(await screen.findByTestId('editor-enlaces-problema')).toHaveTextContent(`Inicio: ${STREET_LINK_TEXTS.notALink}`);
    fireEvent.change(screen.getByTestId('editor-enlace-inicio'), { target: { value: longLink(320) } });
    fireEvent.click(screen.getByTestId('editor-enlaces-ubicar'));
    await waitFor(() => expect(screen.getByTestId('editor-enlaces-problema')).toHaveTextContent(STREET_LINK_TEXTS.samePoint));
    expect(screen.getByTestId('lienzo-leer-calles')).toHaveAttribute('data-probe', '0');
  });
});
