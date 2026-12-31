import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapEditSend, WorkMapView } from '@lilachat/shared';
import { WalkMapWeb } from './WalkMapWeb';

/** Where the fake map says she is: null until the GPS has her. */
const gps = vi.hoisted(() => ({ fix: null as null | { point: { lat: number; lng: number }; accuracyM: number | null; headingDeg: number | null } }));
vi.mock('./WorkMapCanvas', () => ({
  default: (props: { followFirst?: boolean; expanded: boolean; foot?: (fix: typeof gps.fix) => unknown }) => (
    <div data-testid="mapa-lienzo" data-follow-first={String(props.followFirst)} data-expanded={String(props.expanded)}>{props.foot?.(gps.fix) as never}</div>
  ),
}));

const view = { streets: [], done: [], planned: [], bounds: null } as unknown as WorkMapView;
const walk = (send?: MapEditSend, onClose = vi.fn()) => render(<WalkMapWeb canvas={{ view, follow: [] }} offline={{ kind: 'ready', bytes: 1, at: '2026-12-30T10:00:00.000Z' }} send={send} onClose={onClose} />);

describe('«Recorrer obra» on the web (José 30/12)', () => {
  beforeEach(() => {
    gps.fix = { point: { lat: -11.5512, lng: -77.1934 }, accuracyM: 6.4, headingDeg: null };
  });

  it('is the whole window, already following her, with «Avance» to go back and the kept base map', async () => {
    const onClose = vi.fn();
    walk(undefined, onClose);
    const canvas = await screen.findByTestId('mapa-lienzo');
    expect(canvas.dataset.followFirst).toBe('true');
    expect(canvas.dataset.expanded).toBe('true');
    expect(screen.getByTestId('recorrido-titulo')).toHaveTextContent('Recorrido');
    expect(screen.getByTestId('recorrido-mapa-guardado')).toHaveTextContent('Mapa guardado');
    // Who only looks walks the plan, and has nothing to mark.
    expect(screen.queryByTestId('recorrido-marcar')).toBeNull();
    fireEvent.click(screen.getByTestId('recorrido-volver'));
    expect(onClose).toHaveBeenCalled();
  });

  it('«Marcar aquí» waits for the GPS', async () => {
    gps.fix = null;
    walk(vi.fn<MapEditSend>());
    const button = await screen.findByTestId('recorrido-marcar');
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('Esperando el GPS…');
  });

  it('drops a giba where she stood: the point, its spread and a phone key go to Portal; the plan says so', async () => {
    const send = vi.fn<MapEditSend>(async () => ({ ok: true, message: '' }));
    walk(send);
    fireEvent.click(await screen.findByTestId('recorrido-marcar'));
    expect(screen.getByTestId('marcar-donde')).toHaveTextContent('GPS ±6 m');
    expect(screen.getByTestId('marcar-guardar')).toBeDisabled();
    fireEvent.click(screen.getByTestId('marcar-tipo-giba'));
    fireEvent.change(screen.getByTestId('marcar-nota'), { target: { value: ' frente al colegio ' } });
    fireEvent.click(screen.getByTestId('marcar-guardar'));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    const [request] = send.mock.calls[0]!;
    expect(request).toMatchObject({ kind: 'work_mark', type: 'giba', point: { lat: -11.5512, lng: -77.1934, precision_m: 6 }, note: 'frente al colegio' });
    expect((request as { entry_id: string }).entry_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByTestId('recorrido-aviso')).toHaveTextContent('Giba marcada en el plano.');
    expect(screen.queryByTestId('marcar-hoja')).toBeNull();
  });

  it('«Otro» needs to say what it is, and a refusal of Portal stays on the sheet', async () => {
    const send = vi.fn<MapEditSend>(async () => ({ ok: false, message: 'El servicio ya tiene 60 elementos.' }));
    walk(send);
    fireEvent.click(await screen.findByTestId('recorrido-marcar'));
    fireEvent.click(screen.getByTestId('marcar-tipo-otro'));
    expect(screen.getByTestId('marcar-problema')).toHaveTextContent('Escribe qué es en la nota.');
    expect(screen.getByTestId('marcar-guardar')).toBeDisabled();
    fireEvent.change(screen.getByTestId('marcar-nota'), { target: { value: 'grifo contra incendios' } });
    fireEvent.click(screen.getByTestId('marcar-guardar'));
    expect(await screen.findByTestId('marcar-problema')).toHaveTextContent('El servicio ya tiene 60 elementos.');
    expect(screen.getByTestId('marcar-hoja')).toBeInTheDocument();
  });

  it('a GPS too spread out does not mark yet', async () => {
    gps.fix = { point: { lat: -11.55, lng: -77.19 }, accuracyM: 90, headingDeg: null };
    walk(vi.fn<MapEditSend>());
    fireEvent.click(await screen.findByTestId('recorrido-marcar'));
    fireEvent.click(screen.getByTestId('marcar-tipo-poste'));
    expect(screen.getByTestId('marcar-problema')).toHaveTextContent('±90 m');
    expect(screen.getByTestId('marcar-guardar')).toBeDisabled();
  });

  it('the open sheet follows her GPS: a closer fix lets her save, and the type she picked stays (APK E2E 30/12)', async () => {
    // Arrange: the first fix is the phone's last known one, ±90 m
    gps.fix = { point: { lat: -11.55, lng: -77.19 }, accuracyM: 90, headingDeg: null };
    const send = vi.fn<MapEditSend>(async () => ({ ok: true, message: 'Listo.' }));
    const shown = walk(send);
    fireEvent.click(await screen.findByTestId('recorrido-marcar'));
    fireEvent.click(screen.getByTestId('marcar-tipo-poste'));
    expect(screen.getByTestId('marcar-guardar')).toBeDisabled();
    // Act: the GPS settles where she stands
    gps.fix = { point: { lat: -11.5512, lng: -77.1934 }, accuracyM: 5, headingDeg: null };
    act(() => { shown.rerender(<WalkMapWeb canvas={{ view, follow: [] }} offline={{ kind: 'ready', bytes: 1, at: '2026-12-30T10:00:00.000Z' }} send={send} onClose={vi.fn()} />); });
    // Assert
    expect(screen.getByTestId('marcar-donde')).toHaveTextContent('±5 m');
    expect(screen.queryByTestId('marcar-problema')).toBeNull();
    fireEvent.click(screen.getByTestId('marcar-guardar'));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(send.mock.calls[0]![0]).toMatchObject({ type: 'poste', point: { lat: -11.5512, lng: -77.1934, precision_m: 5 } });
  });
});
