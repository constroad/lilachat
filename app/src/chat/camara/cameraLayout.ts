/**
 * Where the controls go over the full-bleed picture (José 17/12, prototype `prototipo-camara-one-ui`): at the bottom,
 * or in a column on the right when the phone is held sideways. PURE: the pieces draw with these same heights.
 */
export type Size = { width: number; height: number };
export type CameraLayout = { landscape: boolean; panelWidth: number; gap: number; chipWidth: number };
/** What each row of the panel takes, from top to bottom. */
export const ROW = { hint: 36, recent: 56, zoom: 46, shutter: 92, modes: 40, button: 56 } as const;
export type PanelRow = keyof typeof ROW;

const COLUMN = 264;
/** On a tablet the controls stay under the thumbs instead of going from edge to edge. */
const PANEL_MAX = 480;
const ROOMY_HEIGHT = 700;
const GAP = { roomy: 12, tight: 8 } as const;
const CHIP = { upright: 44, sideways: 38 } as const;
/** The title row and the chips under it. */
export const TOP_ROWS = 100;

export function cameraLayoutOf({ width, height }: Size): CameraLayout {
  const landscape = width > height;
  return { landscape, panelWidth: landscape ? COLUMN : Math.min(width, PANEL_MAX), gap: height < ROOMY_HEIGHT ? GAP.tight : GAP.roomy, chipWidth: landscape ? CHIP.sideways : CHIP.upright };
}

export const panelHeightOf = (layout: CameraLayout, rows: readonly PanelRow[]): number => rows.reduce((sum, row) => sum + ROW[row], 0) + layout.gap * Math.max(0, rows.length - 1);

export type Insets = { top: number; bottom: number; right: number };
/** The stamp's own rectangle: over the panel, or left of the column. Held upright the panel may be taller than the stamp leaves. */
export function stampFrameOf(size: Size, layout: CameraLayout, panelHeight: number, insets: Insets) {
  const right = layout.landscape ? layout.panelWidth + insets.right : 0;
  return { width: size.width - right, height: size.height, bottomInset: insets.bottom + (layout.landscape ? 0 : panelHeight), topInset: insets.top + TOP_ROWS, rightInset: right };
}
