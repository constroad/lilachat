import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MapEditSend, WorkMap } from '@lilachat/shared';
import { useBrush, WorkLayers } from './WorkLayers';
import { StageEndsSlot, useStageEndsExit } from '../stages/stageEndsSlot';

/** Stands for the GPS stage list: like it, it shows the one way back the sheet hands it. */
function GpsList() {
  const exit = useStageEndsExit();
  return <div data-testid="etapas-obra">{exit ? <button type="button" data-testid="etapas-gps-volver" onClick={exit}>Volver</button> : null}</div>;
}

/** o-04 «Etapas» and o-05 «Trabajos» (audit 08/11 item 2): cards, and the brush that paints streets. */
const line = [{ lat: -12, lng: -77 }, { lat: -12, lng: -76.998 }];
const map: WorkMap = {
  streets: [{ id: 's1', name: 'Av. Los Incas', line, lengthM: 218, widthM: 6 }, { id: 's2', name: 'Calle Tacna', line: [{ lat: -12.01, lng: -77 }, { lat: -12.01, lng: -76.998 }], lengthM: 218 }],
  scopes: [{ id: 'c1', streetId: 's1', fromM: 0, toM: 218, workIds: ['base'], stageId: 'e1' }],
  progress: [{ streetId: 's1', workId: 'base', fromM: 0, toM: 109, date: '2026-11-12', rework: false }],
  works: [{ id: 'base', name: 'Base', color: '#d97706' }],
  stages: [{ id: 'e1', name: 'Etapa 1' }],
};
const ok: MapEditSend = async () => ({ ok: true, message: 'ok' });

describe('WorkLayers', () => {
  it('shows each stage with its figures, the streets without one, and arms the brush', () => {
    // Arrange
    const onBrush = vi.fn();
    render(<WorkLayers map={map} kind="stages" send={ok} brush={null} onBrush={onBrush} onNewLayer={vi.fn()} onClose={vi.fn()} />);
    // Assert
    expect(screen.getByTestId('etapa-e1')).toHaveTextContent('Etapa 1');
    expect(screen.getByTestId('etapa-e1')).toHaveTextContent('50 %');
    expect(screen.getByTestId('etapa-e1')).toHaveTextContent('1 calle · 218 m · 1 308 m²');
    expect(screen.getByTestId('etapa-e1')).toHaveTextContent('Jornada del 12 nov');
    expect(screen.getByTestId('etapas-sin-etapa')).toHaveTextContent('Calle Tacna');
    // Act
    fireEvent.click(screen.getByTestId('etapa-brocha-e1'));
    // Assert
    expect(onBrush).toHaveBeenCalledWith({ kind: 'stage', id: 'e1' });
  });

  it('opens the GPS start and end of a stage inside the map\'s «Etapas», and goes back to the cards (José 23/12: no tab of its own)', () => {
    // Arrange
    render(<StageEndsSlot.Provider value={<GpsList />}><WorkLayers map={map} kind="stages" send={ok} brush={null} onBrush={vi.fn()} onNewLayer={vi.fn()} onClose={vi.fn()} /></StageEndsSlot.Provider>);
    // Act
    fireEvent.click(screen.getByTestId('etapas-gps-abrir'));
    // Assert
    expect(screen.getByTestId('etapas-obra')).toBeInTheDocument();
    expect(screen.queryByTestId('etapa-e1')).toBeNull();
    // Act
    fireEvent.click(screen.getByTestId('etapas-gps-volver'));
    // Assert
    expect(screen.getByTestId('etapa-e1')).toBeInTheDocument();
  });

  it('shows no GPS button in «Trabajos» nor without a service to fix it on', () => {
    render(<StageEndsSlot.Provider value={<p>GPS</p>}><WorkLayers map={map} kind="works" send={ok} brush={null} onBrush={vi.fn()} onNewLayer={vi.fn()} onClose={vi.fn()} /></StageEndsSlot.Provider>);
    expect(screen.queryByTestId('etapas-gps-abrir')).toBeNull();
  });

  it('numbers the works and paints one with the brush', () => {
    const onBrush = vi.fn();
    render(<WorkLayers map={map} kind="works" send={ok} brush={{ kind: 'work', id: 'base' }} onBrush={onBrush} onNewLayer={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByTestId('trabajo-fila-base')).toHaveTextContent('1');
    expect(screen.getByTestId('trabajo-fila-base')).toHaveTextContent('1 calle · 218 m');
    expect(screen.getByText('Una calle sin un trabajo no cuenta como pendiente.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('trabajo-brocha-base'));
    expect(onBrush).toHaveBeenCalledWith(null);
  });

  it('renames a stage and deletes a work after asking; Portal\'s refusal stays under it (Portal c1c35c58)', async () => {
    // Arrange
    const send = vi.fn<MapEditSend>(async (request) => (request.kind === 'work_tag_delete' ? { ok: false, message: 'Ese trabajo tiene avance registrado.' } : { ok: true, message: 'ok' }));
    const { unmount } = render(<WorkLayers map={map} kind="stages" send={send} brush={null} onBrush={vi.fn()} onNewLayer={vi.fn()} onClose={vi.fn()} />);
    // Act
    fireEvent.click(screen.getByTestId('renombrar-etapa-e1'));
    fireEvent.change(screen.getByTestId('nombre-etapa-e1'), { target: { value: 'Frente Norte' } });
    fireEvent.click(screen.getByTestId('guardar-etapa-e1'));
    // Assert
    await waitFor(() => expect(send).toHaveBeenCalledWith({ kind: 'work_stage_edit', stage_id: 'e1', name: 'Frente Norte', forms: expect.any(Number) }, expect.any(Function)));
    await waitFor(() => expect(screen.queryByTestId('nombre-etapa-e1')).toBeNull());
    unmount();
    render(<WorkLayers map={map} kind="works" send={send} brush={null} onBrush={vi.fn()} onNewLayer={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByTestId('borrar-trabajo-base'));
    expect(screen.getByTestId('trabajo-fila-base')).toHaveTextContent('¿Borrar el trabajo «Base»?');
    fireEvent.click(screen.getByTestId('borrar-si-trabajo-base'));
    expect(await screen.findByTestId('error-trabajo-base')).toHaveTextContent('Ese trabajo tiene avance registrado.');
  });

  it('a contract item is not renamed nor deleted from the map', () => {
    const withItem: WorkMap = { ...map, works: [...map.works, { id: 'p1', name: 'Bacheo', color: '#0d9488', partida: true }] };
    render(<WorkLayers map={withItem} kind="works" send={ok} brush={null} onBrush={vi.fn()} onNewLayer={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByTestId('renombrar-trabajo-base')).toBeTruthy();
    expect(screen.queryByTestId('renombrar-trabajo-p1')).toBeNull();
  });

  it('creates a stage right there', async () => {
    const send = vi.fn<MapEditSend>(ok);
    render(<WorkLayers map={map} kind="stages" send={send} brush={null} onBrush={vi.fn()} onNewLayer={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByTestId('etapa-nueva'));
    fireEvent.change(screen.getByTestId('etapa-nombre'), { target: { value: 'Etapa 2' } });
    fireEvent.click(screen.getByTestId('etapa-crear'));
    await waitFor(() => expect(send).toHaveBeenCalledWith({ kind: 'work_stage', name: 'Etapa 2', forms: expect.any(Number) }, expect.any(Function)));
  });
});

describe('useBrush', () => {
  it('a tap on a street sends its stretches; «Deshacer» puts them back', async () => {
    // Arrange
    const send = vi.fn<MapEditSend>(ok);
    const { result, rerender } = renderHook(({ current }) => useBrush(current, send), { initialProps: { current: map } });
    act(() => result.current.setBrush({ kind: 'work', id: 'base' }));
    // Act
    await act(() => result.current.tap({ lat: -12.01, lng: -76.999 }));
    // Assert
    expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'work_scope', street_id: 's2', tag_ids: ['base'], from_m: 0, to_m: 218 }), expect.any(Function));
    rerender({ current: { ...map, scopes: [...map.scopes, { id: 'c2', streetId: 's2', fromM: 0, toM: 218, workIds: ['base'] }] } });
    await act(() => result.current.undo());
    expect(send).toHaveBeenLastCalledWith({ kind: 'work_scope_delete', scope_id: 'c2', forms: expect.any(Number) }, expect.any(Function));
    expect(result.current.canUndo).toBe(false);
  });

  it('paints the street at once and counts the saves behind it', async () => {
    // Arrange
    let answer: (value: { ok: true; message: string }) => void = () => undefined;
    const send = vi.fn<MapEditSend>(() => new Promise((resolve) => { answer = resolve; }));
    const { result } = renderHook(() => useBrush(map, send));
    act(() => result.current.setBrush({ kind: 'work', id: 'base' }));
    // Act
    act(() => { result.current.tap({ lat: -12.01, lng: -76.999 }); });
    // Assert
    expect(result.current.lines.map((one) => one.streetId)).toEqual(['s1', 's2']);
    expect(result.current.label).toBe('1 calle · guardando…');
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    await act(async () => { answer({ ok: true, message: 'ok' }); });
    await waitFor(() => expect(result.current.label).toBe('1 calle guardada'));
  });

  it('the last work of a stretch is not removed: Portal refuses an empty stretch', async () => {
    const send = vi.fn<MapEditSend>(ok);
    const unstaged: WorkMap = { ...map, scopes: [{ id: 'c1', streetId: 's1', fromM: 0, toM: 218, workIds: ['base'] }] };
    const { result } = renderHook(() => useBrush(unstaged, send));
    act(() => result.current.setBrush({ kind: 'work', id: 'base' }));
    await act(() => result.current.tap({ lat: -12, lng: -76.999 }));
    expect(result.current.error).toBe('Es lo único que tiene esta calle. Para quitarlo, borra el tramo en «Ver tramos».');
    expect(send).not.toHaveBeenCalled();
  });

  it('a tap off the work says so and sends nothing', async () => {
    const send = vi.fn<MapEditSend>(ok);
    const { result } = renderHook(() => useBrush(map, send));
    act(() => result.current.setBrush({ kind: 'work', id: 'base' }));
    await act(() => result.current.tap({ lat: -12.5, lng: -76.999 }));
    expect(result.current.error).toBe('Toca sobre una calle de la obra.');
    expect(send).not.toHaveBeenCalled();
  });
});
