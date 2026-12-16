/**
 * The icons at the right of a chat's header (José 16/12: they were too far apart): 40 wide and with no air
 * between them, so each keeps its own 40 × 48 to touch and none overlaps the next. Literal, so NativeWind sees it.
 */
export const HEADER_ICON_CLASS = 'h-12 w-10 items-center justify-center';
export const HEADER_ICON_DP = 40;
export const HEADER_ICON_RIPPLE = (color: string) => ({ color, borderless: true, radius: HEADER_ICON_DP / 2 });
/** The group's air to the edge is 4 less than the row's: the last icon's drawing lines up with the cards below. */
export const HEADER_ICONS_CLASS = '-mr-1 shrink-0 flex-row items-center';
