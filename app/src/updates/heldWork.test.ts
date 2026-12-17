import { describe, expect, it } from 'vitest';
import { openOverlay } from '../ui/overlays';
import { holdWork, workAtRisk } from './heldWork';

describe('what a reload would drop', () => {
  it('counts the photos or voice note held and the sheets open, each until it is let go', () => {
    const letGo = holdWork();
    const close = openOverlay();
    expect(workAtRisk()).toBe(2);
    letGo();
    letGo();
    expect(workAtRisk()).toBe(1);
    close();
    expect(workAtRisk()).toBe(0);
  });
});
