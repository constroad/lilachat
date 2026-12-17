/**
 * The camera's glass (José 17/12, prototype `.gl`): translucent dark over the picture. Without blur: the app carries no
 * blur module, and adding one is a native change. Black and white over a photo are not theme colours.
 */
export const GLASS = 'bg-black/45';
/** Black to clear at the top and at the bottom, so the controls read over a bright site. */
export const CAMERA_TOP_SCRIM = 'linear-gradient(rgba(0, 0, 0, 0.47), rgba(0, 0, 0, 0))';
export const CAMERA_BOTTOM_SCRIM = 'linear-gradient(rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.6))';
/** A large system font grows the words, not past their buttons. */
export const FONT_GROWTH = 1.2;
/** The recording red of designs cam-04/cam-05. */
export const RECORD_RED = '#dc2626';
export const DARK_TEXT = '#111';
