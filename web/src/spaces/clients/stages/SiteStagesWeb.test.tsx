import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MapEditSend, ReportFormRequest } from '@lilachat/shared';

const sent: ReportFormRequest[] = [];
const portal = {
  etapas: [{ etapaId: 'a'.repeat(24), nombre: 'Etapa 1', largoM: 812, anchoM: 7.2, inicio: { lat: -11.5, lng: -77.1 }, fin: { lat: -11.6, lng: -77.2 }, partidas: [{ partidaId: 'p1', nombre: 'Imprimación', porcentaje: 0 }] }],
  sinTrazar: [],
};
const send = vi.fn<MapEditSend>(async (request) => {
  sent.push(request);
  return request.kind === 'work_stages' ? { ok: true, message: '', data: portal } : { ok: true, message: '' };
});
vi.mock('../workMap/workProgressSender', () => ({ mapEditSender: () => send }));

const { SiteStagesWeb } = await import('./SiteStagesWeb');
const where = { target: { jwt: 'j', spaceId: 's', clientId: 'c' }, chatId: 'chat', serviceId: '6aed0a1b2c3d4e5f60718293' };

function placeAt(accuracy: number) {
  const watchPosition = vi.fn((ok: PositionCallback) => {
    ok({ coords: { latitude: -11.55, longitude: -77.19, accuracy } } as GeolocationPosition);
    return 1;
  });
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition, clearWatch: vi.fn() } });
}

afterEach(() => {
  sent.length = 0;
  send.mockClear();
});

describe('SiteStagesWeb (José 23/12: stages from the field)', () => {
  it('a new stage asks for its start where the person stands, with the GPS margin on screen', async () => {
    placeAt(6.2);
    render(<SiteStagesWeb where={where} />);
    fireEvent.click(await screen.findByTestId('etapa-nueva'));
    expect(screen.getByTestId('etapa-nombre')).toHaveTextContent('Etapa 2');
    expect(screen.getByTestId('etapa-gps')).toHaveTextContent('Tu ubicación ±6 m');
    fireEvent.click(screen.getByTestId('etapa-accion'));
    await waitFor(() => expect(sent.find((one) => one.kind === 'work_stage_ends')).toMatchObject({ name: 'Etapa 2', start: { lat: -11.55, lng: -77.19, precision_m: 6 } }));
    expect(await screen.findByTestId('etapa-aviso')).toHaveTextContent('Inicio fijado');
  });

  it('a drawn stage marks a partida a quarter at a time', async () => {
    placeAt(5);
    render(<SiteStagesWeb where={where} />);
    fireEvent.click(await screen.findByTestId('etapa-fila-0'));
    expect(screen.getByTestId('etapa-accion')).toHaveTextContent('Marcar avance de la etapa');
    fireEvent.click(screen.getByTestId('etapa-accion'));
    fireEvent.click(screen.getByTestId('etapa-cantidad-50'));
    fireEvent.click(screen.getByTestId('etapa-guardar-avance'));
    await waitFor(() => expect(sent.find((one) => one.kind === 'work_stage_progress')).toMatchObject({ stage_id: 'a'.repeat(24), partida_id: 'p1', pct: 50 }));
  });
});
