/**
 * Whether typing here raises a keyboard that takes half the screen: a phone or a tablet. There a focus the person
 * did not ask for covers what they were looking at (José 16/12, the web installed on his phone).
 */
export const hasTouchKeyboard = (): boolean => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;
