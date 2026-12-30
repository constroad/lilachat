import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { workCarouselOf, workMapOf, type WorkMap } from '@lilachat/shared';
import { CardActions, WorkCarousel } from './WorkCarousel';

/** José 30/12 («no es intuitivo cambiar entre partidas»): the works slide in the card under the map. */
const line = [{ lat: -12, lng: -77 }, { lat: -12, lng: -76.997 }];
const map: WorkMap = workMapOf({
  workStreets: {
    streets: [{ _id: 's1', name: 'Tramo 1', geometry: line, lengthM: 300, widthM: 6 }],
    scopes: [{ _id: 'c1', streetId: 's1', fromM: 0, toM: 300, tagIds: ['imp', 'car'], partidaIds: [] }],
    progress: [{ streetId: 's1', tagId: 'imp', fromM: 0, toM: 150, date: '2026-12-29' }],
    tags: [{ _id: 'imp', name: 'Imprimación', color: '#2563eb', order: 1 }, { _id: 'car', name: 'Carpeta asfáltica', color: '#16a34a', order: 2 }],
    stages: [],
  },
})!;

describe('WorkCarousel', () => {
  it('on a phone says which work of how many and the arrow picks the next one', () => {
    // Arrange
    const onPick = vi.fn();
    render(<WorkCarousel cards={workCarouselOf(map, null, 'imp')} onPick={onPick} wide={false} />);
    // Act
    fireEvent.click(screen.getByTestId('mapa-carrusel-siguiente'));
    // Assert
    expect(screen.getByTestId('mapa-carrusel-titulo').textContent).toBe('Trabajo 1 de 2 · desliza para cambiar');
    expect(screen.getByTestId('mapa-tarjeta-imp').textContent).toContain('50 %');
    expect(onPick).toHaveBeenCalledWith('car');
    expect((screen.getByTestId('mapa-carrusel-anterior') as HTMLButtonElement).disabled).toBe(true);
  });

  it('beside the map it is a list without arrows, and a click picks', () => {
    // Arrange
    const onPick = vi.fn();
    render(<WorkCarousel cards={workCarouselOf(map, null, 'imp')} onPick={onPick} wide />);
    // Act
    fireEvent.click(screen.getByTestId('mapa-tarjeta-car'));
    // Assert
    expect(screen.queryByTestId('mapa-carrusel-siguiente')).toBeNull();
    expect(onPick).toHaveBeenCalledWith('car');
  });
});

describe('CardActions', () => {
  it('«Recorrer obra» and «Registrar avance» each do their own', () => {
    // Arrange
    const onField = vi.fn();
    const onRecord = vi.fn();
    render(<CardActions onField={onField} onRecord={onRecord} />);
    // Act
    fireEvent.click(screen.getByTestId('mapa-recorrer'));
    fireEvent.click(screen.getByTestId('capa-registrar'));
    // Assert
    expect(onField).toHaveBeenCalledOnce();
    expect(onRecord).toHaveBeenCalledOnce();
  });
});
