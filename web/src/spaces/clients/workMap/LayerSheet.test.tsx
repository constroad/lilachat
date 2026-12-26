import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { activeLayerOf, boardTramosOf, workMapOf, type ByApproveList, type WorkMap } from '@lilachat/shared';
import { LayerSheet } from './LayerSheet';
import { LayerChips } from './LayerChips';

/** Design ma01 on the web: the active layer's sheet and the strip of layers. */
const line = [{ lat: -12, lng: -77 }, { lat: -12, lng: -76.997 }];
const TODAY = '2026-11-28';
const map: WorkMap = workMapOf({
  workStreets: {
    streets: [{ _id: 's1', name: 'Jr. Progreso', geometry: line, lengthM: 284, widthM: 6 }, { _id: 's2', name: 'Jr. Monje', geometry: line, lengthM: 223 }],
    scopes: [{ _id: 'c1', streetId: 's1', fromM: 0, toM: 284, tagIds: ['imp'], partidaIds: [] }, { _id: 'c2', streetId: 's2', fromM: 0, toM: 223, tagIds: ['car'], partidaIds: [] }],
    progress: [{ streetId: 's1', tagId: 'imp', fromM: 0, toM: 120, date: '2026-11-27' }],
    tags: [{ _id: 'imp', name: 'Imprimación', color: '#d97706', order: 1 }, { _id: 'car', name: 'Carpeta asfáltica 2"', color: '#2563eb', order: 2 }],
    stages: [],
  },
})!;
const list: ByApproveList = { total: 1, items: [{ id: 'a2', state: 'pendiente', date: TODAY, streetId: 's1', fromM: 120, toM: 166, workId: 'imp', quantity: 46, author: 'Juan', own: true, rejectNote: null }] };

describe('LayerSheet', () => {
  it('shows the layer figure, its streets and the latest line, with nothing waiting for approval', () => {
    // Arrange
    const layer = activeLayerOf(map, list, null, TODAY);
    const onRecord = vi.fn();
    // Act
    render(<LayerSheet summary={layer.summary!} latest={layer.latest} onRecord={onRecord} />);
    fireEvent.click(screen.getByTestId('capa-registrar'));
    // Assert
    expect(screen.getByTestId('mapa-avance').textContent).toContain('720 de 1\u202F704 m²');
    expect(screen.getByTestId('mapa-avance').textContent).toContain('42 %');
    expect(screen.getByTestId('capa-calle-s1')).toBeTruthy();
    expect(screen.queryByTestId('capa-por-aprobar')).toBeNull();
    expect(screen.getByTestId('capa-ultimo').textContent).toBe('Último: hoy · Jr. Progreso +46 m');
    expect(screen.getByText('Registrar avance de Imprimación')).toBeTruthy();
    expect(onRecord).toHaveBeenCalledOnce();
  });

  it('says it is in metres when the street has no width, and has no button without a way to record', () => {
    // Arrange
    const layer = activeLayerOf(map, null, 'car', TODAY);
    // Act
    render(<LayerSheet summary={layer.summary!} latest={layer.latest} />);
    // Assert
    expect(screen.getByTestId('capa-sin-ancho').textContent).toBe('En metros: 1 calle sin ancho');
    expect(screen.queryByTestId('capa-registrar')).toBeNull();
    expect(screen.queryByTestId('capa-ultimo')).toBeNull();
  });
});

describe('LayerSheet · tramos (José 26/12, pm-04/pm-05)', () => {
  const tramoLine = [{ lat: -11.56, lng: -77.24 }, { lat: -11.56, lng: -77.2336 }];
  const joined = [tramoLine[1]!, { lat: -11.5682, lng: -77.2336 }];
  const roads: WorkMap = workMapOf({
    workStreets: {
      streets: [{ _id: 't1', name: 'Tramo 1', geometry: tramoLine, lengthM: 702, widthM: 6 }, { _id: 't2', name: 'Tramo 2', geometry: joined, lengthM: 911, widthM: 6 }],
      scopes: [{ _id: 'c1', streetId: 't1', fromM: 0, toM: 702, tagIds: ['imp'], partidaIds: [] }, { _id: 'c2', streetId: 't2', fromM: 0, toM: 911, tagIds: ['imp'], partidaIds: [] }],
      progress: [{ streetId: 't1', tagId: 'imp', fromM: 0, toM: 702, date: '2026-12-20' }],
      tags: [{ _id: 'imp', name: 'Imprimación asfáltica', color: '#d97706', order: 1 }],
      stages: [],
    },
  })!;
  const sheetOf = (pickedId: string | null) => {
    const layer = activeLayerOf(roads, null, null, TODAY);
    const board = boardTramosOf(roads.streets, ['t1', 't2'], layer.summary!.streets, pickedId);
    const handlers = { onPick: vi.fn(), onBack: vi.fn(), onRecord: vi.fn() };
    render(<LayerSheet summary={layer.summary!} latest={layer.latest} tramos={{ rows: board.rows, picked: board.picked, ...handlers }} />);
    return handlers;
  };

  it('lists «Tramos · 2» with where each starts and ends, chained, and its percent; a click picks it', () => {
    // Arrange / Act
    const { onPick } = sheetOf(null);
    fireEvent.click(screen.getByTestId('capa-calle-t2'));
    // Assert
    expect(screen.getByTestId('capa-tramos')).toHaveTextContent('Tramos · 2');
    expect(screen.getByTestId('capa-calle-t1')).toHaveTextContent('Tramo 10+000 → 0+702 · 702 m100 %');
    expect(screen.getByTestId('capa-calle-t2')).toHaveTextContent('Tramo 20+702 → 1+613 · 911 m0 %');
    expect(onPick).toHaveBeenCalledWith('t2');
  });

  it('the picked tramo shows «Inicio → Fin», its length, the other tramo and «Registrar avance en Tramo 2»', () => {
    // Arrange / Act
    const { onBack, onRecord, onPick } = sheetOf('t2');
    fireEvent.click(screen.getByTestId('tramo-registrar'));
    fireEvent.click(screen.getByTestId('tramo-otro-1'));
    fireEvent.click(screen.getByTestId('tramo-volver'));
    // Assert
    expect(screen.getByTestId('tramo-inicio-fin')).toHaveTextContent('Inicio0+702Fin1+613');
    expect(screen.getByTestId('tramo-elegido')).toHaveTextContent('Largo911 m');
    expect(screen.getByTestId('tramo-registrar')).toHaveTextContent('Registrar avance en Tramo 2');
    expect(onRecord.mock.calls[0]![0]).toMatchObject({ streetId: 't2' });
    expect(onPick).toHaveBeenCalledWith('t1');
    expect(onBack).toHaveBeenCalledOnce();
  });
});

describe('LayerChips', () => {
  it('shows names (a long one cut with «…» so its % stays whole, José 28/11) with their percent and picks a layer', () => {
    // Arrange
    const onPick = vi.fn();
    const { chips } = activeLayerOf(map, null, null, TODAY);
    // Act
    render(<LayerChips testPrefix="mapa-capa" chips={chips} onPick={onPick} />);
    fireEvent.click(screen.getByTestId('mapa-capa-car'));
    // Assert
    expect(screen.getByTestId('mapa-capa-car').textContent).toBe('Carpeta asfál… 0 %');
    expect(screen.getByTestId('mapa-capa-car')).toHaveAttribute('aria-label', 'Carpeta asfáltica 2" 0 %');
    expect(screen.getByTestId('mapa-capa-imp').getAttribute('aria-pressed')).toBe('true');
    expect(onPick).toHaveBeenCalledWith('car');
    expect(screen.queryByTestId('avance-trabajo-nuevo')).toBeNull();
  });

  it('draws nothing without layers on the map', () => {
    // Act
    const { container } = render(<LayerChips testPrefix="mapa-capa" chips={[]} onPick={vi.fn()} />);
    // Assert
    expect(container.innerHTML).toBe('');
  });
});
