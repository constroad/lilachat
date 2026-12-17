import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { TouchStage } from './TouchStage';

/** jsdom has no PointerEvent: a mouse event with the finger's data, as React reads it. */
const finger = (type: string, pointerId: number, clientX: number, clientY: number, pointerType = 'touch') => {
  const event = new MouseEvent(type, { bubbles: true, clientX, clientY });
  Object.assign(event, { pointerId, pointerType });
  fireEvent(screen.getByTestId('visor-escenario'), event);
};
function open(zooms = true) {
  const calls = { onMove: vi.fn(), onClose: vi.fn(), onTap: vi.fn() };
  render(<TouchStage at={1} total={3} zooms={zooms} root={createRef<HTMLDivElement>()} preview={() => null} {...calls}><i /></TouchStage>);
  return calls;
}
const photo = () => screen.getByTestId('visor-ampliable').style.transform;

describe('the stage of a photo', () => {
  it('two fingers opening zoom it', () => {
    open();
    finger('pointerdown', 1, -50, 0);
    finger('pointerdown', 2, 50, 0);
    finger('pointermove', 1, -100, 0);
    finger('pointermove', 2, 100, 0);
    expect(photo()).toContain('scale(2)');
  });
  it('a long drag down closes it', () => {
    const { onClose } = open();
    finger('pointerdown', 1, 0, 0);
    finger('pointermove', 1, 0, 300);
    finger('pointerup', 1, 0, 300);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('a swipe to the left brings the next one', async () => {
    const { onMove } = open();
    finger('pointerdown', 1, 300, 0);
    finger('pointermove', 1, 0, 2);
    finger('pointerup', 1, 0, 2);
    await act(() => new Promise((resolve) => setTimeout(resolve, 260)));
    expect(onMove).toHaveBeenCalledWith(2);
  });
  it('a video does not zoom, and a mouse does nothing', () => {
    const { onClose } = open(false);
    finger('pointerdown', 1, -50, 0);
    finger('pointerdown', 2, 50, 0);
    finger('pointermove', 2, 200, 0);
    expect(photo()).toBe('');
    finger('pointerdown', 7, 0, 0, 'mouse');
    finger('pointerup', 7, 0, 400, 'mouse');
    expect(onClose).not.toHaveBeenCalled();
  });
});
