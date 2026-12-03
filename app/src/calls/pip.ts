import type { CallState } from '@lilachat/shared';

/** A phone is at least ~320 dp on its short side; Android's PiP window is about half that. */
const PIP_SHORT_SIDE_MAX = 260;

/**
 * Leaving the app with the call's screen in front shrinks it to the small window, voice or video
 * (José 02/12: «si lo corregiste en video, aplica el mismo patrón»). In the small window the app
 * stays on screen, so the phone does not put it to sleep and cut the call, as it did with a voice
 * call when he opened another app. Minimized, the person is in a chat and may open a file picker
 * or viewer: Android counts that as leaving, shrank the whole app and sent it to the back when the
 * picker closed, and the call looked cut. PURE.
 */
export function wantsPip(state: CallState | null, minimized: boolean): boolean {
  return !minimized && state?.fase === 'activa';
}

/** Whether the window is Android's small PiP one (a zero size is a window not measured yet). PURE. */
export function isPipWindow(width: number, height: number): boolean {
  const shortSide = Math.min(width, height);
  return shortSide > 0 && shortSide < PIP_SHORT_SIDE_MAX;
}
