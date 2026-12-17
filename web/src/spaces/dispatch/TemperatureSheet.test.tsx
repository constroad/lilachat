import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { plantDispatchOf, type DispatchDesk } from '@lilachat/shared';
import { rawDispatch } from '../../../../shared/src/plantDispatch.fixture';
import { TemperatureSheet } from './UnitSheets';

afterEach(cleanup);

/** A reading can be wrong (1 of 22, agentes 16/12): only a person saves a temperature. */
function opened(reading: Promise<{ value: number | null; message: string }>) {
  const temperature = vi.fn(async () => true);
  const shot = { preview: 'blob:x', reading, keep: () => undefined };
  render(<TemperatureSheet desk={{ state: { busy: null }, temperature } as unknown as DispatchDesk} dispatch={plantDispatchOf(rawDispatch())!} shot={shot} onAnother={() => undefined} onClose={() => undefined} />);
  return temperature;
}

describe('the temperature beside the thermometer\'s photo', () => {
  it('is proposed with the photo in sight, and saved only with the person\'s yes', async () => {
    const temperature = opened(Promise.resolve({ value: 146, message: '' }));
    expect(screen.getByTestId('guardar-temperatura')).toBeDisabled();
    await screen.findByText('Sí, 146 °C');
    expect(screen.getByTestId('foto-a-confirmar')).toBeVisible();
    expect(temperature).not.toHaveBeenCalled();
    await act(async () => void fireEvent.click(screen.getByTestId('guardar-temperatura')));
    expect(temperature).toHaveBeenCalledWith(146, 'photo');
  });

  it('what was written stays when the reading comes late, and it is the person\'s', async () => {
    let answer: (value: { value: number; message: string }) => void = () => undefined;
    const temperature = opened(new Promise((resolve) => (answer = resolve)));
    fireEvent.change(screen.getByTestId('temperatura'), { target: { value: '152' } });
    await act(async () => answer({ value: 146, message: '' }));
    expect(screen.getByTestId('temperatura')).toHaveValue('152');
    await act(async () => void fireEvent.click(screen.getByTestId('guardar-temperatura')));
    expect(temperature).toHaveBeenCalledWith(152, 'manual');
  });

  it('not read: it says so and the number is written right away', async () => {
    const temperature = opened(Promise.resolve({ value: null, message: 'Escribe el número que marca el termómetro.' }));
    await screen.findByText('Escribe el número que marca el termómetro.');
    fireEvent.change(screen.getByTestId('temperatura'), { target: { value: '150' } });
    await act(async () => void fireEvent.click(screen.getByTestId('guardar-temperatura')));
    expect(temperature).toHaveBeenCalledWith(150, 'manual');
  });
});
