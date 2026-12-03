import { describe, expect, it } from 'vitest';
import { isPipWindow, wantsPip } from './pip';

// José 13/11: «al cambiar de ventana se cuelga la videollamada; debería minimizarse como WhatsApp».
describe('picture in picture of a call', () => {
  it('only an answered video call goes to the small window when the app is left', () => {
    expect(wantsPip({ fase: 'activa', desde: 1, entrante: true, conectadaEn: 2 }, true, false)).toBe(true);
    expect(wantsPip({ fase: 'activa', desde: 1, entrante: true, conectadaEn: 2 }, false, false)).toBe(false);
    expect(wantsPip({ fase: 'llamando', desde: 1, entrante: false }, true, false)).toBe(false);
    expect(wantsPip(null, true, false)).toBe(false);
  });

  // José 02/12: a file picker opened from the call's chat shrank the app and hid the call.
  it('a minimized call never goes to the small window, so a picker or viewer opened from a chat does not hide it', () => {
    expect(wantsPip({ fase: 'activa', desde: 1, entrante: true, conectadaEn: 2 }, true, true)).toBe(false);
  });

  it('the small window is the one far narrower than a phone', () => {
    expect(isPipWindow(411, 914)).toBe(false);
    expect(isPipWindow(914, 411)).toBe(false);
    expect(isPipWindow(180, 320)).toBe(true);
    expect(isPipWindow(0, 0)).toBe(false);
  });
});
