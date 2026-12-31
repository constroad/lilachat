import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WorkMapView } from '@lilachat/shared';

// jsdom draws no pictures: the mark glyphs decode theirs as the module loads.
vi.hoisted(() => {
  HTMLImageElement.prototype.decode = () => Promise.resolve();
});

// A browser that cannot give MapLibre a WebGL context: the Map constructor throws, as Chrome does then.
vi.mock('maplibre-gl/dist/maplibre-gl-csp', () => {
  class NoWebgl {
    constructor() {
      throw new Error('Failed to initialize WebGL');
    }
  }
  return { default: { setWorkerUrl: () => undefined, Map: NoWebgl, NavigationControl: class {}, GeolocateControl: class {}, Popup: class {}, Marker: class {}, LngLatBounds: class {} } };
});

import WorkMapCanvas from './WorkMapCanvas';

const view = { streets: [], done: [], planned: [], bounds: null } as unknown as WorkMapView;

describe('the work map in a browser with no WebGL (E2E 31/12: it took the whole app down)', () => {
  it('says the map cannot be drawn here, and the rest of the page stays', () => {
    render(<div><p>El resto del servicio</p><WorkMapCanvas view={view} expanded={false} /></div>);
    expect(screen.getByTestId('mapa-sin-webgl')).toHaveTextContent('Este navegador no puede dibujar el mapa');
    expect(screen.getByText('El resto del servicio')).toBeInTheDocument();
    expect(screen.queryByTestId('mapa-cargando')).toBeNull();
  });
});
