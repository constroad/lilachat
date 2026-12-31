import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MapMoreMenu } from './MapMoreMenu';

/** José 09/11: the actions were piled up; the rest goes under «Más», and the legend folds. */
describe('«Más» over the work map', () => {
  it('opens its list, runs the one picked and closes', () => {
    // Arrange
    const onPick = vi.fn();
    render(<MapMoreMenu pageUrl="https://portal/x" onPick={onPick} draws edits admin className="" />);
    // Act
    fireEvent.click(screen.getByTestId('mapa-mas'));
    fireEvent.click(screen.getByTestId('mapa-trabajos-abrir'));
    // Assert
    expect(onPick).toHaveBeenCalledWith('works');
    expect(screen.queryByTestId('mapa-mas-menu')).toBeNull();
  });

  it('José 31/12: on a phone the ⋮ sits in the map overlay that lets taps through to the map; its list takes the taps itself', () => {
    // The phone's web: «Bajar mapa para usar sin señal» drew over the map, and the tap went to the map under it.
    render(<div className="pointer-events-none"><MapMoreMenu pageUrl="https://portal/x" onPick={vi.fn()} draws edits admin round offline className="pointer-events-auto" /></div>);
    fireEvent.click(screen.getByRole('button', { name: 'Más opciones del mapa' }));
    expect(screen.getByTestId('mapa-mas-menu')).toHaveClass('pointer-events-auto');
  });

  it('who only looks gets export and Portal; Escape and a click outside close it', () => {
    render(<div><span data-testid="fuera">x</span><MapMoreMenu pageUrl="https://portal/x" onPick={vi.fn()} draws={false} edits={false} admin={false} className="" /></div>);
    fireEvent.click(screen.getByTestId('mapa-mas'));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Exportar', 'Abrir en Portal']);
    expect(screen.getByTestId('mapa-abrir')).toHaveAttribute('target', '_blank');
    act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(screen.queryByTestId('mapa-mas-menu')).toBeNull();
    fireEvent.click(screen.getByTestId('mapa-mas'));
    fireEvent.pointerDown(screen.getByTestId('fuera'));
    expect(screen.queryByTestId('mapa-mas-menu')).toBeNull();
  });

  it('José 20/11 (design mapa-v2): «Compartir avance» and «Pantalla completa» first, from a round ⋮', () => {
    // Arrange
    const onPick = vi.fn();
    render(<MapMoreMenu pageUrl="https://portal/x" onPick={onPick} draws={false} edits={false} admin={false} share screen="open" round className="" />);
    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Más opciones del mapa' }));
    // Assert
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Compartir avance', 'Pantalla completa', 'Exportar', 'Abrir en Portal']);
    fireEvent.click(screen.getByTestId('mapa-pantalla-completa'));
    expect(onPick).toHaveBeenCalledWith('screen');
  });
});
