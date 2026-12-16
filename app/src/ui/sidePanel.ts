import { createContext, useContext } from 'react';

/**
 * Whether a chat is drawn beside the list (One UI batch 3: tablet, turned
 * phone, wide screens) or alone on the stack. PURE decision + its context.
 * Beside the list there is nothing to go back to: the prototype has no arrow
 * there. Alone (an upright phone, or a chat pushed on the stack even on a
 * tablet, like one opened from a notification) the arrow stays.
 */
export const InSidePanelContext = createContext(false);
export const useInSidePanel = () => useContext(InSidePanelContext);

export function chatHeaderShowsBack(inSidePanel: boolean): boolean {
  return !inSidePanel;
}
