import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { PhotoMarkup } from '@lilachat/shared';

const rendered = vi.hoisted(() => ({ markup: null as PhotoMarkup | null }));
vi.mock('./paintMarkup', () => ({
  paintStrokes: vi.fn(),
  renderEditedPhoto: vi.fn(async (file: File, markup: PhotoMarkup) => {
    rendered.markup = markup;
    return new File(['edited'], 'foto-editada.jpg', { type: 'image/jpeg' });
  }),
}));
import PhotoEditorWeb from './PhotoEditorWeb';

/** José 17/12: tapping a picked photo opens an editor to cut it and draw lines on it before sending. */
const STAGE = { width: 400, height: 300 };
const photo = new File(['jpeg'], 'obra.jpg', { type: 'image/jpeg' });

/** jsdom has no PointerEvent nor layout: a mouse event with the pointer's data, on a stage of a known size. */
function pointer(type: string, clientX: number, clientY: number) {
  const event = new MouseEvent(type, { bubbles: true, clientX, clientY });
  Object.assign(event, { pointerId: 1, pointerType: 'touch' });
  fireEvent(screen.getByTestId('editor-foto-escenario'), event);
}
function open() {
  const calls = { onCancel: vi.fn(), onDone: vi.fn() };
  render(<PhotoEditorWeb file={photo} {...calls} />);
  const image = screen.getByTestId('editor-foto-imagen');
  Object.defineProperty(image, 'naturalWidth', { value: 800 });
  Object.defineProperty(image, 'naturalHeight', { value: 600 });
  fireEvent.load(image);
  return calls;
}
const finish = async () => {
  await act(async () => {
    fireEvent.click(screen.getByTestId('editor-foto-listo'));
  });
};

beforeEach(() => {
  rendered.markup = null;
  URL.createObjectURL = vi.fn(() => 'blob:photo');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(STAGE.width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(STAGE.height);
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as unknown as HTMLCanvasElement['getContext'];
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the photo editor of the web', () => {
  it('a finger draws a line in the chosen color, and «Listo» hands the edited photo', async () => {
    // Arrange
    const { onDone } = open();
    fireEvent.click(screen.getByTestId('editor-foto-color-1'));
    // Act
    pointer('pointerdown', 100, 100);
    pointer('pointermove', 150, 120);
    pointer('pointermove', 200, 150);
    pointer('pointerup', 200, 150);
    await finish();
    // Assert
    expect(rendered.markup?.strokes).toHaveLength(1);
    expect(rendered.markup?.strokes[0]!.points).toHaveLength(3);
    expect(rendered.markup?.strokes[0]!.color).toBe(screen.getByTestId('editor-foto-color-1').dataset.color);
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ name: 'foto-editada.jpg' }));
  });

  it('«Deshacer» takes the last line away; with none it cannot be pressed', () => {
    // Arrange
    open();
    expect(screen.getByTestId('editor-foto-deshacer')).toBeDisabled();
    pointer('pointerdown', 100, 100);
    pointer('pointerup', 100, 100);
    // Act
    fireEvent.click(screen.getByTestId('editor-foto-deshacer'));
    // Assert
    expect(screen.getByTestId('editor-foto-deshacer')).toBeDisabled();
  });

  it('«Recortar» moves a corner and the cut goes with the photo', async () => {
    // Arrange
    open();
    fireEvent.click(screen.getByTestId('editor-foto-recortar'));
    const frame = screen.getByTestId('editor-foto-marco');
    const left = parseFloat(frame.style.left);
    const top = parseFloat(frame.style.top);
    // Act
    pointer('pointerdown', left + 2, top + 2);
    pointer('pointermove', left + 60, top + 50);
    pointer('pointerup', left + 60, top + 50);
    await finish();
    // Assert
    expect(rendered.markup?.crop.x).toBeGreaterThan(0.1);
    expect(rendered.markup?.crop.y).toBeGreaterThan(0.1);
    expect(rendered.markup?.strokes).toEqual([]);
  });

  it('in «Recortar» a finger does not draw', () => {
    // Arrange
    open();
    fireEvent.click(screen.getByTestId('editor-foto-recortar'));
    // Act
    pointer('pointerdown', 200, 150);
    pointer('pointermove', 210, 160);
    pointer('pointerup', 210, 160);
    fireEvent.click(screen.getByTestId('editor-foto-dibujar'));
    // Assert
    expect(screen.getByTestId('editor-foto-deshacer')).toBeDisabled();
  });

  it('the X closes it without touching the photo', () => {
    // Arrange
    const { onCancel, onDone } = open();
    // Act
    fireEvent.click(screen.getByTestId('editor-foto-cancelar'));
    // Assert
    expect(onCancel).toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });
});
