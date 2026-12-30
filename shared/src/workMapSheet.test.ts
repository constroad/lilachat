import { describe, expect, it } from 'vitest';
import { MAP_MIN_BESIDE_PANEL_PX, SIDE_PANEL_PX, sidePanelFits } from './workMapSheet.js';

/**
 * E2E 30/12 (tablet portrait with the chat list on the left): the side panel took the whole map, 400 dp of 415,
 * and the stage chips were under it. The panel goes beside the map only when the BOARD has room for both.
 */
describe('sidePanelFits', () => {
  it('a wide board keeps the map beside the panel', () => {
    expect(sidePanelFits(796)).toBe(true);
    expect(sidePanelFits(SIDE_PANEL_PX + MAP_MIN_BESIDE_PANEL_PX)).toBe(true);
  });
  it('a narrow board (tablet portrait beside the chats, a phone) gets the sheet over the map', () => {
    expect(sidePanelFits(415)).toBe(false);
    expect(sidePanelFits(SIDE_PANEL_PX + MAP_MIN_BESIDE_PANEL_PX - 1)).toBe(false);
    expect(sidePanelFits(0)).toBe(false);
  });
});
