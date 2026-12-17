import { describe, expect, it } from 'vitest';
import { timemarkLayoutOf, zoomChipsFor } from '@lilachat/shared';
import { cameraLayoutOf, panelHeightOf, stampFrameOf, TOP_ROWS, type PanelRow } from './cameraLayout';

const INSETS = { top: 24, bottom: 24, right: 0 };
const BURST: PanelRow[] = ['hint', 'zoom', 'shutter', 'modes', 'button'];
const CHAT: PanelRow[] = ['recent', 'zoom', 'shutter', 'modes', 'button'];
/** The hour, the address and the coordinates, with their line heights. */
function stampHeight(width: number, height: number): number {
  const look = timemarkLayoutOf(width, height);
  return look.margin + look.hourSize * 1.2 + (look.lineSize + look.smallSize) * 1.35;
}

describe('the camera over a full-bleed picture (José 17/12)', () => {
  it.each([[360, 640], [412, 915], [800, 1280]])('held upright at %i×%i the stamp fits between the top rows and the controls', (width, height) => {
    const layout = cameraLayoutOf({ width, height });
    for (const rows of [BURST, CHAT]) {
      const frame = stampFrameOf({ width, height }, layout, panelHeightOf(layout, rows), INSETS);
      expect(height - frame.bottomInset - stampHeight(width, height)).toBeGreaterThan(INSETS.top + TOP_ROWS);
    }
    expect(layout.panelWidth).toBeLessThanOrEqual(width);
  });

  it.each([[640, 360], [915, 412], [1280, 800]])('sideways at %i×%i every control fits in the column, and the stamp stays left of it', (width, height) => {
    const layout = cameraLayoutOf({ width, height });
    expect(layout.landscape).toBe(true);
    expect(panelHeightOf(layout, BURST)).toBeLessThanOrEqual(height - INSETS.bottom);
    const frame = stampFrameOf({ width, height }, layout, panelHeightOf(layout, BURST), { ...INSETS, right: 48 });
    expect([frame.width + frame.rightInset, frame.rightInset, frame.bottomInset]).toEqual([width, layout.panelWidth + 48, INSETS.bottom]);
  });

  it.each([[360, 640], [640, 360]])('the zoom of a lens that reaches everything fits in one row at %i×%i', (width, height) => {
    const layout = cameraLayoutOf({ width, height });
    expect(zoomChipsFor({ min: 0.6, max: 10 }).length * layout.chipWidth).toBeLessThanOrEqual(layout.panelWidth - 24);
  });
});
