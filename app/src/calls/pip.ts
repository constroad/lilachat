import type { CallState } from '@lilachat/shared';

/** A phone is at least ~320 dp on its short side; Android's PiP window is about half that. */
const PIP_SHORT_SIDE_MAX = 260;

/**
 * Leaving the app goes to the small window only in an answered video call with its screen in
 * front (as WhatsApp). Minimized, the person is in a chat and may open a file picker or viewer:
 * Android counts that as leaving, shrank the whole app and sent it to the back when the picker
 * closed, and the call looked cut (José 02/12). PURE.
 */
export function wantsPip(state: CallState | null, video: boolean, minimized: boolean): boolean {
  return video && !minimized && state?.fase === 'activa';
}

/** Whether the window is Android's small PiP one (a zero size is a window not measured yet). PURE. */
export function isPipWindow(width: number, height: number): boolean {
  const shortSide = Math.min(width, height);
  return shortSide > 0 && shortSide < PIP_SHORT_SIDE_MAX;
}
