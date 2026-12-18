import { describe, expect, it, vi } from 'vitest';
import { blankMarkup } from '@lilachat/shared';
import { paintStrokes, renderEditedPhoto } from './paintMarkup';

/** The edited photo of the web (José 17/12). */
describe('paintMarkup', () => {
  it('draws each line from its first point, with round ends', () => {
    // Arrange
    const context = { beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn() } as unknown as CanvasRenderingContext2D;
    // Act
    paintStrokes(context, [{ color: '#EF4444', width: 12, points: [{ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 5, y: 6 }] }, { color: '#FFFFFF', width: 4, points: [] }]);
    // Assert
    expect(context.lineCap).toBe('round');
    expect(context.moveTo).toHaveBeenCalledWith(1, 2);
    expect(context.lineTo).toHaveBeenCalledTimes(2);
    expect(context.stroke).toHaveBeenCalledTimes(1);
    expect(context.lineWidth).toBe(12);
  });

  it('untouched, the same file goes back without decoding it', async () => {
    // Arrange
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    const decode = vi.fn();
    vi.stubGlobal('createImageBitmap', decode);
    // Act
    const result = await renderEditedPhoto(file, blankMarkup());
    // Assert
    expect(result).toBe(file);
    expect(decode).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
