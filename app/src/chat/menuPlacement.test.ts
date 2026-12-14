import { describe, expect, it } from 'vitest';
import { dimAround, MENU_GAP, MENU_MARGIN, menuPlacement } from './menuPlacement';

const host = { x: 0, y: 0, width: 360, height: 700 };
const menu = { width: 300, height: 52 };

describe('menuPlacement', () => {
  it('sits above the bubble, aligned to its right edge when it is mine', () => {
    // Arrange
    const bubble = { x: 200, y: 400, width: 150, height: 40 };
    // Act
    const place = menuPlacement({ bubble, host, menu, align: 'end' });
    // Assert
    expect(place.top).toBe(400 - MENU_GAP - 52);
    expect(place.left).toBe(350 - 300);
    expect(place.above).toBe(true);
  });

  it('aligns to the left edge of someone else’s bubble', () => {
    const place = menuPlacement({ bubble: { x: 48, y: 400, width: 120, height: 40 }, host, menu, align: 'start' });
    expect(place.left).toBe(48);
  });

  it('centers over a notice', () => {
    const place = menuPlacement({ bubble: { x: 80, y: 400, width: 200, height: 30 }, host, menu, align: 'center' });
    expect(place.left).toBe(30);
  });

  it('goes below when there is no room above', () => {
    const place = menuPlacement({ bubble: { x: 48, y: 20, width: 120, height: 40 }, host, menu, align: 'start' });
    expect(place.above).toBe(false);
    expect(place.top).toBe(20 + 40 + MENU_GAP);
  });

  it('never leaves the screen sideways', () => {
    const place = menuPlacement({ bubble: { x: 300, y: 400, width: 50, height: 40 }, host, menu, align: 'start' });
    expect(place.left).toBe(360 - 300 - MENU_MARGIN);
    const wide = menuPlacement({ bubble: { x: 0, y: 400, width: 50, height: 40 }, host, menu, align: 'end' });
    expect(wide.left).toBe(MENU_MARGIN);
  });

  it('a bubble taller than the screen keeps the menu inside it', () => {
    const place = menuPlacement({ bubble: { x: 10, y: 10, width: 300, height: 900 }, host, menu, align: 'start' });
    expect(place.top).toBeGreaterThanOrEqual(MENU_MARGIN);
    expect(place.top + menu.height).toBeLessThanOrEqual(host.height - MENU_MARGIN);
  });

  it('works in the host’s own coordinates (a tablet pane starts to the right)', () => {
    const pane = { x: 400, y: 30, width: 360, height: 700 };
    const place = menuPlacement({ bubble: { x: 448, y: 430, width: 120, height: 40 }, host: pane, menu, align: 'start' });
    expect(place.left).toBe(48);
    expect(place.top).toBe(400 - MENU_GAP - 52);
  });
});

describe('dimAround', () => {
  const list = { x: 0, y: 100, width: 360, height: 500 };

  it('dims the list around the message in four parts', () => {
    // Arrange: a bubble in the middle of the list.
    const bubble = { x: 200, y: 300, width: 150, height: 40 };
    // Act
    const parts = dimAround({ list, bubble, host });
    // Assert: above, below, left and right of the bubble, covering the list minus the bubble.
    expect(parts).toHaveLength(4);
    const area = parts.reduce((sum, part) => sum + part.width * part.height, 0);
    expect(area).toBe(360 * 500 - 150 * 40);
    expect(parts[0]).toEqual({ x: 0, y: 100, width: 360, height: 200 });
  });

  it('never dims outside the list (the header stays lit)', () => {
    const parts = dimAround({ list, bubble: { x: 10, y: 60, width: 340, height: 80 }, host });
    for (const part of parts) {
      expect(part.y).toBeGreaterThanOrEqual(100);
      expect(part.y + part.height).toBeLessThanOrEqual(600);
    }
  });

  it('a bubble as wide as the list leaves only above and below', () => {
    expect(dimAround({ list, bubble: { x: 0, y: 300, width: 360, height: 40 }, host })).toHaveLength(2);
  });
});
