/**
 * Where the long-press menu (emojis and options) floats over a message
 * (José 14/12): drawn inside the list it pushed the conversation down and
 * back up. Above the bubble when it fits, below otherwise, never off the
 * screen. Pure: rectangles in window coordinates in, host coordinates out.
 */
export const MENU_GAP = 8;
export const MENU_MARGIN = 8;

export type Rect = { x: number; y: number; width: number; height: number };
export type MenuAlign = 'start' | 'end' | 'center';

export function menuPlacement(input: { bubble: Rect; host: Rect; menu: { width: number; height: number }; align: MenuAlign }): { left: number; top: number; above: boolean } {
  const { bubble, host, menu, align } = input;
  const bubbleLeft = bubble.x - host.x;
  const bubbleTop = bubble.y - host.y;
  const wantedLeft = align === 'end' ? bubbleLeft + bubble.width - menu.width : align === 'center' ? bubbleLeft + (bubble.width - menu.width) / 2 : bubbleLeft;
  const left = clamp(wantedLeft, MENU_MARGIN, host.width - menu.width - MENU_MARGIN);
  const aboveTop = bubbleTop - MENU_GAP - menu.height;
  const above = aboveTop >= MENU_MARGIN;
  const wantedTop = above ? aboveTop : bubbleTop + bubble.height + MENU_GAP;
  return { left, top: clamp(wantedTop, MENU_MARGIN, host.height - menu.height - MENU_MARGIN), above };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, Math.max(min, max)));
}

/**
 * The dimmed area: the list around the message, as up to four rectangles in
 * host coordinates (the message itself stays lit). Pure.
 */
export function dimAround(input: { list: Rect; bubble: Rect; host: Rect }): Rect[] {
  const { list, bubble, host } = input;
  const left = list.x - host.x;
  const top = list.y - host.y;
  const right = left + list.width;
  const bottom = top + list.height;
  const holeTop = clamp(bubble.y - host.y, top, bottom);
  const holeBottom = clamp(bubble.y - host.y + bubble.height, top, bottom);
  const holeLeft = clamp(bubble.x - host.x, left, right);
  const holeRight = clamp(bubble.x - host.x + bubble.width, left, right);
  const parts: Rect[] = [
    { x: left, y: top, width: list.width, height: holeTop - top },
    { x: left, y: holeBottom, width: list.width, height: bottom - holeBottom },
    { x: left, y: holeTop, width: holeLeft - left, height: holeBottom - holeTop },
    { x: holeRight, y: holeTop, width: right - holeRight, height: holeBottom - holeTop },
  ];
  return parts.filter((part) => part.width > 0 && part.height > 0);
}
