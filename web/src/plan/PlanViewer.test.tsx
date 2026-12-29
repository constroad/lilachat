import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planModelOf, type PlanModel } from '@lilachat/shared';
import { PlanViewer, type PlanViewerActions, type PlanViewerLoad } from './PlanViewer';

/** José 29/12: «si toco un elemento, ¿no tengo detalle de él?». The viewer's states, layers and a tapped element. */
const CANVAS = { width: 800, height: 600 };
const header = { name: 'Planta típica.dwg', meta: 'Plano CAD · 19.7 KB · hoy 08:40', viewOnly: false };

function modelOf(): PlanModel {
  const model = planModelOf({
    v: 1, space: 'model', units: 6, scale: 100, origin: [0, 10], fit: [0, 0, 1000, 800], bounds: [0, 0, 1000, 800],
    layers: [{ name: 'MUROS', color: '#ffffff', count: 1, on: true }, { name: 'MOBILIARIO', color: '#0000ff', count: 0, on: false }],
    strokes: [{ l: 0, c: '#ffffff', d: ['M0 400L1000 400'] }],
    fills: [], texts: [],
    hits: [{ k: 'line', l: 0, b: [0, 400, 1000, 400], p: { length: 10 }, s: [0, 400, 1000, 400] }],
    snaps: [0, 400, 1000, 400],
  });
  if (!model) throw new Error('the test model is broken');
  return model;
}

type MockedActions = { [name in keyof PlanViewerActions]: ReturnType<typeof vi.fn<() => void>> };

function actionsOf(): MockedActions {
  return { close: vi.fn(), convert: vi.fn(), download: vi.fn(), outside: vi.fn(), retry: vi.fn() };
}

function show(load: PlanViewerLoad, actions = actionsOf()) {
  render(<PlanViewer header={header} load={load} actions={actions} toast={null} converting={false} outsideLabel="Abrir con otra app" />);
  return actions;
}

/** A tap as the canvas gets it: a pointer down and up at the same spot, on the canvas itself. */
function tapCanvas(x: number, y: number) {
  const canvas = screen.getByTestId('plano-lienzo');
  for (const type of ['pointerdown', 'pointerup']) {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    Object.assign(event, { pointerId: 1, pointerType: 'touch' });
    act(() => void canvas.dispatchEvent(event));
  }
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ ...CANVAS, x: 0, y: 0, top: 0, left: 0, right: CANVAS.width, bottom: CANVAS.height, toJSON: () => ({}) });
});
afterAll(() => vi.unstubAllGlobals());

describe('PlanViewer', () => {
  it('while the server prepares the plan, it says so under the file name', () => {
    // Act
    show({ state: 'loading', message: 'Preparando el plano…' });
    // Assert
    expect(screen.getByTestId('plano-nombre')).toHaveTextContent('Planta típica.dwg');
    expect(screen.getByTestId('plano-meta')).toHaveTextContent('Plano CAD · 19.7 KB');
    expect(screen.getByTestId('plano-cargando')).toHaveTextContent('Preparando el plano…');
  });

  it('a plan that cannot open offers to retry and to open it with another app', () => {
    // Arrange
    const actions = show({ state: 'failed', message: 'No se pudo abrir este plano aquí. Ábrelo con otra app.', canRetry: true });
    // Act
    fireEvent.click(screen.getByTestId('plano-reintentar'));
    fireEvent.click(screen.getByTestId('plano-abrir-afuera'));
    // Assert
    expect(screen.getByTestId('plano-error')).toHaveTextContent('No se pudo abrir este plano aquí');
    expect(actions.retry).toHaveBeenCalledOnce();
    expect(actions.outside).toHaveBeenCalledOnce();
  });

  it('an empty plan says so, with no retry', () => {
    // Act
    show({ state: 'empty', message: 'Este plano no tiene nada que dibujar.' });
    // Assert
    expect(screen.getByTestId('plano-vacio')).toHaveTextContent('Este plano no tiene nada que dibujar.');
    expect(screen.queryByTestId('plano-reintentar')).toBeNull();
  });

  it('the top bar converts, downloads and goes back', () => {
    // Arrange
    const actions = show({ state: 'ready', model: modelOf() });
    // Act
    fireEvent.click(screen.getByTestId('plano-convertir-pdf'));
    fireEvent.click(screen.getByTestId('plano-descargar'));
    fireEvent.click(screen.getByTestId('plano-volver'));
    // Assert
    expect([actions.convert, actions.download, actions.close].map((action) => action.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it('the layers start as the file has them, and one turns on with a tap', () => {
    // Arrange
    show({ state: 'ready', model: modelOf() });
    expect(screen.getByTestId('plano-capas-titulo')).toHaveTextContent('Capas · 1 de 2');
    // Act
    fireEvent.click(screen.getByTestId('plano-capa-1'));
    // Assert
    expect(screen.getByTestId('plano-capa-1')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('plano-capas-titulo')).toHaveTextContent('Capas · 2 de 2');
  });

  it('a tap on a line shows its detail; a tap on nothing closes it', () => {
    // Arrange
    show({ state: 'ready', model: modelOf() });
    // Act
    tapCanvas(CANVAS.width / 2, CANVAS.height / 2);
    // Assert
    expect(screen.getByTestId('plano-detalle-nombre')).toHaveTextContent('Línea');
    expect(screen.getByTestId('plano-detalle')).toHaveTextContent('MUROS');
    // Act
    tapCanvas(10, 20);
    // Assert
    expect(screen.getByTestId('plano-detalle-nombre')).toHaveTextContent('');
  });
});
