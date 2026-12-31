import { describe, expect, it } from 'vitest';
import { mapLegendEntries, mapMoreItems, workChoiceLabel, workChoicesOf, isPavingWork, showsUnitPins } from './workMapMenu.js';

/** José 09/11: the actions were piled up; the rest goes under «Más», the works in a select, the legend folds. */
const view = { works: [{ id: 'w1', name: 'Base granular', color: '#a16207', percent: 100 }, { id: 'w2', name: 'Imprimación', color: '#2563eb', percent: 41.5 }] };

describe('«Más» on the work map', () => {
  it('an admin who edits sees every option, in the order of the work', () => {
    // Arrange / Act
    const items = mapMoreItems({ draws: true, edits: true, admin: true });
    // Assert
    expect(items.map((item) => item.key)).toEqual(['area', 'draw', 'stages', 'works', 'export', 'open', 'deleted']);
    expect(items.map((item) => item.label)).toEqual(['Marcar calles', 'Una sola calle', 'Etapas', 'Trabajos', 'Exportar', 'Abrir en Portal', 'Borrados']);
  });

  it('someone who only looks keeps export and open; «Borrados» needs both admin and editing', () => {
    expect(mapMoreItems({ draws: false, edits: false, admin: true }).map((item) => item.key)).toEqual(['export', 'open']);
    expect(mapMoreItems({ draws: true, edits: true, admin: false }).map((item) => item.key)).not.toContain('deleted');
  });
});

describe('«Editar mapa» (José 30/12, prototype «Mapa: Avance y Campo»)', () => {
  it('opens the drawing bar first among the field tools, only for who edits', () => {
    const keys = mapMoreItems({ draws: true, edits: true, admin: false, fieldTools: true, record: true }).map((item) => item.key);
    expect(keys.slice(0, 3)).toEqual(['edit', 'record', 'avance']);
    expect(mapMoreItems({ draws: false, edits: false, admin: false, fieldTools: true }).map((item) => item.key)).not.toContain('edit');
  });
});

describe('«Más» over the map (José 20/11, design mapa-v2)', () => {
  it('«Compartir avance» and «Pantalla completa» go first when the screen offers them', () => {
    // Arrange / Act
    const items = mapMoreItems({ draws: false, edits: false, admin: false, share: true, screen: 'open' });
    // Assert
    expect(items.map((item) => item.key)).toEqual(['share', 'screen', 'export', 'open']);
    expect(items.map((item) => item.label)).toEqual(['Compartir avance', 'Pantalla completa', 'Exportar', 'Abrir en Portal']);
  });

  it('inside the full screen it offers the way out; without them the list is as before', () => {
    expect(mapMoreItems({ draws: false, edits: false, admin: false, screen: 'close' }).find((item) => item.key === 'screen')?.label).toBe('Salir de pantalla completa');
    expect(mapMoreItems({ draws: true, edits: true, admin: true }).map((item) => item.key)).not.toContain('share');
    expect(mapMoreItems({ draws: true, edits: true, admin: true }).map((item) => item.key)).not.toContain('screen');
  });
});

describe('«Más» carries what left the foot of the map (José 28/11, ma01)', () => {
  it('«Modo avance» and «Editar croquis» for who edits; «Registrar avance» only when no layer sheet has it', () => {
    // Act
    const withSheet = mapMoreItems({ draws: true, edits: true, admin: false, share: true, fieldTools: true });
    const noLayers = mapMoreItems({ draws: true, edits: true, admin: false, fieldTools: true, record: true });
    // Assert
    expect(withSheet.map((item) => item.key).slice(0, 4)).toEqual(['share', 'edit', 'avance', 'croquis']);
    expect(noLayers.map((item) => item.label).slice(0, 4)).toEqual(['Editar mapa', 'Registrar avance', 'Modo avance', 'Editar croquis']);
    expect(mapMoreItems({ draws: false, edits: false, admin: false, fieldTools: true, record: true }).map((item) => item.key)).toEqual(['export', 'open']);
  });
});

describe('the work select', () => {
  it('«Todos los trabajos» first, then each work with its percent', () => {
    expect(workChoicesOf(view)).toEqual([
      { id: '', label: 'Todos los trabajos', color: null },
      { id: 'w1', label: 'Base granular · 100 %', color: '#a16207' },
      { id: 'w2', label: 'Imprimación · 41,5 %', color: '#2563eb' },
    ]);
  });

  it('names the chosen one; an unknown id falls back to all', () => {
    expect(workChoiceLabel(view, 'w2')).toBe('Imprimación · 41,5 %');
    expect(workChoiceLabel(view, undefined)).toBe('Todos los trabajos');
    expect(workChoiceLabel(view, 'gone')).toBe('Todos los trabajos');
  });
});

describe('the legend', () => {
  it('each work and the stretch still to build in the bright orange, never «Por aprobar» (José 28/11)', () => {
    // Act
    const entries = mapLegendEntries(view);
    // Assert
    expect(entries.map((entry) => entry.kind)).toEqual(['work', 'work', 'todo']);
    expect(entries[2]).toEqual({ key: 'todo', kind: 'todo', label: 'Pendiente de ejecución', color: '#FF6A00' });
    expect(entries.some((entry) => /aprobar/i.test(entry.label))).toBe(false);
  });

  it('streets drawn with no work yet show only the orange pending entry', () => {
    // Act
    const entries = mapLegendEntries({ works: [] }, 2);
    // Assert
    expect(entries).toEqual([{ key: 'todo', kind: 'todo', label: 'Pendiente de ejecución', color: '#FF6A00' }]);
  });

  it('no works and no streets: no legend', () => {
    expect(mapLegendEntries({ works: [] })).toEqual([]);
    expect(mapLegendEntries({ works: [] }, 0)).toEqual([]);
  });
});

/** José 09/11: the plates only under «Colocación de carpeta asfáltica», the work the Control de pista measures. */
describe('when the units of the Control de pista show', () => {
  const works = [{ id: 'w1', name: 'Imprimación', color: '#0ea5e9' }, { id: 'w2', name: 'Colocación de carpeta asfáltica', color: '#111827' }];
  it('shows them with the paving work chosen', () => {
    expect(showsUnitPins({ works }, { workId: 'w2' })).toBe(true);
  });
  it('hides them under every work or another work', () => {
    expect(showsUnitPins({ works }, {})).toBe(false);
    expect(showsUnitPins({ works }, { workId: 'w1' })).toBe(false);
    expect(showsUnitPins({ works: [], streets: [] }, {})).toBe(true);
    expect(showsUnitPins({ works, streets: [{}] }, {})).toBe(false);
  });
  it('reads the name without accents or case', () => {
    expect(isPavingWork({ name: 'CARPETA ASFALTICA 2"' })).toBe(true);
    expect(isPavingWork({ name: 'Asfaltado' })).toBe(true);
    expect(isPavingWork({ name: 'Asfalto QA' })).toBe(true);
    expect(isPavingWork({ name: 'Imprimación asfáltica' })).toBe(false);
    expect(isPavingWork({ name: 'Riego de liga asfáltico' })).toBe(false);
    expect(isPavingWork({ name: 'Bacheo' })).toBe(false);
  });
});

describe('mapMoreItems · offline', () => {
  it('«Bajar mapa para usar sin señal» comes right after the full screen, for everyone, where the map can keep it (José 30/12)', () => {
    // Act
    const items = mapMoreItems({ draws: false, edits: false, admin: false, share: true, screen: 'open', offline: true });
    // Assert
    expect(items.map((item) => item.key)).toEqual(['share', 'screen', 'offline', 'export', 'open']);
    expect(items.find((item) => item.key === 'offline')?.label).toBe('Bajar mapa para usar sin señal');
    expect(mapMoreItems({ draws: false, edits: false, admin: false }).map((item) => item.key)).not.toContain('offline');
  });
});
