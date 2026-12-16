/** The chat's header, the writing bar with its margins, and the least a card over the bar is worth: a row and a half. */
const HEADER = 64;
const BAR = 80;
const LEAST = 96;

/** How tall a card over the writing bar may be without going under the header; 0 when it would cover the field. PURE. */
export function overBarRoom(screen: { windowHeight: number; keyboardHeight: number; topInset: number }, wanted: number): number {
  const left = screen.windowHeight - screen.keyboardHeight - screen.topInset - HEADER - BAR;
  return left < LEAST ? 0 : Math.min(wanted, left);
}
