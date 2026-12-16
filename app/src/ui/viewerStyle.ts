/**
 * The One UI viewer's pieces (José 15/12, prototype `out_o9/v5` `.vtop` `.vb`
 * `.vthumbs`): literal class strings, so NativeWind sees them, and the two
 * scrims over the photo. Black over a photo is not a theme colour: the
 * viewer is black in light and dark alike.
 */

/** Prototype `.vb`: a round 40 button; it shrinks a little under the finger. */
export const VIEWER_BUTTON_CLASS = 'h-10 w-10 shrink-0 items-center justify-center rounded-full active:scale-90 active:bg-white/10';
/** The same button on the PDF's light bar. */
export const VIEWER_LIGHT_BUTTON_CLASS = 'h-10 w-10 shrink-0 items-center justify-center rounded-full active:scale-90 active:bg-outline/15';
/** Prototype `.vtop`: black to clear, so the author reads over any photo. */
export const TOP_SCRIM = 'linear-gradient(rgba(0, 0, 0, 0.8), rgba(0, 0, 0, 0))';
/** Under the strip and the video controls: clear to black. */
export const BOTTOM_SCRIM = 'linear-gradient(rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.75))';
/** Prototype `.vthumbs span`: 44 × 44, radius 12. */
export const THUMB_SIZE = 44;
